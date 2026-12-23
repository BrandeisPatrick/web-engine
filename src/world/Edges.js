// Edges: what a driver meets at the edge of a map with an outline (city.json v2 `charted`; ENGINE.md "A map that is
// not a square"). Every road that leaves the chart is closed where it meets the edge wall (the city kit's, `inset` m
// inside the outline) and drawn on, empty, a short way past it; between the roads a fence stands on the wall's line, so
// the wall is never invisible; past the outline the land goes on as a city's outskirts: a tree line just outside (the
// world's own trees), houses in rows along the runs and along a street grid carrying on the map's own (its quadrants'
// angles, MapWorld's context ring's), shops and car parks along the main roads near the outline, tree clumps in the
// yards there, thinning out to canopy; the ground under it all (with the verge) painted by the ground material
// (Shore.js uVergeOut: the grid's streets, lawns, car parks and tree canopy in clumps, more of it further out). A box
// map (no outline) gets none of it.
//
//   new MapWorld({ ..., verge: true, edges: { inset: 6, designed, thin: !desktop } })      world.edges after load
//   world.edges.spots      the work zones' drums for LooseProps (the car knocks them over)
//   world.edges.closures   [{ x, z, dx, dz, kind, by, road }]: each closed road (dx, dz: the way out of the chart)
//   world.edges.runs       [{ pts, hs, hw, base, out }]: the carriageways drawn on past the outline (out: from the outline)
//   world.edges.houses / shops / clumps   the land past it ([x, z, ...]; houses and shops [x, z, w, d, yaw, h, colour])
//   world.edges.counts     what was placed (MapWorld stats.edges)
//
// The rule, at each end of a road on the outline (docs/cities/atlanta.md section 4): on the wall's line, plastic
// road-works barriers across the paving with a ROAD CLOSED sign (a freeway: a concrete barrier), the carriageway drawn
// on past the outline (a street 60 m, a main road 140 to 200 m, a freeway 260 m); a service road ends at the fence (a
// gate). Traffic turns round just before the barrier; a one-way street out of the chart is cut back to where cars can
// leave it (its last junction).
// A one-way carriageway closed behind its traffic is left empty on to where traffic joins it (a merge).
// Designed ends (`designed`, the city's own file, e.g. samples/atlanta-drive/edges.json; positions in the bake frame;
// world.edges.designed[].result says what became of each barrier: placed, rule (the rule's closure is there), unplaced):
//   { at: [x, z], type: 'barrier', c?, road?, each? }
//       a barrier line across the road nearest `at` (of base class c, its name starting with `road`), at `at` or `each` m
//       both ways along it; the traffic is kept on the side away from the outline (with each: the side `at` is on). One
//       within 30 m of a rule's closure on the same road is left to the rule
//   { at, type: 'taper', from, c? }
//       a work zone on the carriageway nearest `at`: drums over `from` m moving every lane into the exit that leaves there,
//       arrow boards where it starts and halfway, ALL TRAFFIC MUST EXIT on both shoulders 40 and 220 m before it, drums
//       across the main line past the gore; its traffic all exits
//   { at, type: 'none' }        the road ends within 50 m are real ends: the fence across, nothing past
//   { at, type: 'run', len? }   the road ends within 50 m (not ramps) run on into the backdrop: no closure, the
//                               carriageway drawn `len` m on (1500; thin 800), its traffic with it
// Drawing: the barriers, the fence, signs and arrow boards are one mesh on a small canvas atlas (MapWorld tiles it); the
// houses, shops and clumps past the outline one InstancedMesh each per 1600 m cell; the carriageways past the closures
// go into the road mesh (RoadNetwork.ribbon); the tree line joins the world's trees (Props `plant`). Colliders: the
// barriers' (kind 6); the fence stands on the edge wall's face, which stops the car.
import * as THREE from 'three';
import { LOOSE_TYPES } from './LooseProps.js';
import { prep, samplePolyline, RBIT } from './RoadNetwork.js';
import { lineBoxes } from './Cutting.js';
import { createBlockMaterial } from './Shore.js';
import { mulberry32, hash2, pnoise, smoothstep, gridAngles, quadOf } from './geom.js';
import { edt2d } from './Water.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { computeBounds } from '../render/Bounds.js';
import { releaseArray } from '../render/Memory.js';
import { newCanvas, shrinkText } from './SignText.js';

const MODULE = 2;                                   // m: a piece along the wall's line
const RUN = { motorway: 260, trunk: 200, primary: 200, secondary: 140 }; // m drawn past the outline (other streets 60)
const ARTERIAL = new Set(['trunk', 'primary', 'secondary']); // main roads: shops line their runs
const DRIVABLE = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'road']);
const GRADE = 0.04;                                 // a raised end's carriageway down to the ground
const RANK = { fence: 0, works: 1, jersey: 2, open: 3 };
// the concrete barrier's section (the roadside kit's median-barrier, standard F shape): x across, y up
const JERSEY = [[-0.305, 0], [0.305, 0], [0.305, 0.076], [0.127, 0.33], [0.076, 0.813], [-0.076, 0.813], [-0.127, 0.33], [-0.305, 0.076]];
const CONCRETE = [0.62, 0.61, 0.58], GREY = [0.42, 0.42, 0.42], DARK = [0.12, 0.12, 0.12];
const kindOf = (st) => (st.base === 'service' ? 'fence' : st.base === 'motorway' ? 'jersey' : 'works');

const NONE = [], cellOf = (i, k) => i * 65536 + k; // a cell's key

export class Edges {
  /** @param {any} world MapWorld (net built, before its road surface is built) @param {{ inset?: number, designed?: any[], thin?: boolean, backdrop?: boolean }} [o] */
  constructor(world, { inset = 6, designed = [], thin = false, backdrop = true } = {}) {
    const off = world.offset || { x: 0, z: 0 };
    this.world = world; this.inset = inset; this.thin = thin; this.backdrop = backdrop;
    this.designed = (designed || []).map((d) => ({ ...d, x: d.at[0] - off.x, z: d.at[1] - off.z }));
    /** @type {any[]} */ this.closures = []; /** @type {any[]} */ this.runs = []; /** @type {any[]} */ this.spots = [];
    /** @type {number[][]} */ this.plant = []; this.pieces = []; this.signs = []; this.houses = []; this.shops = []; this.lots = []; this.clumps = [];
    this.counts = { closures: 0, designed: 0, unplaced: 0, runs: 0, runM: 0, fenceM: 0, barrierM: 0, signs: 0, drums: 0, trees: 0, houses: 0, shops: 0, clumps: 0, cut: 0 };
    this.group = new THREE.Group(); this.group.name = 'edges';
  }

  /** Plan everything and add the carriageways past the outline to the road surface (net.paving; after net.build). */
  plan() {
    const W = this.world, net = W.net, C = W.charted, I = this.inset, T = this.traffic = new Cuts(net);
    // ---- the ends: each end of a road on the outline, its way out of the chart
    const ends = [];
    for (const e of net.list) {
      if (e.st.minor || e.filler || e.pts.length < 2) continue;
      for (const last of [false, true]) {
        const P = e.pts, n = P.length, p = last ? P[n - 1] : P[0];
        if (C.has(p[0], p[1]) && C.edge(p[0], p[1], 3) >= 3) continue;
        const q = last ? P[n - 2] : P[1], L = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1;
        ends.push({ e, last, x: p[0], z: p[1], dx: (p[0] - q[0]) / L, dz: (p[1] - q[1]) / L, kind: kindOf(e.st), len: RUN[e.st.base] || 60 });
      }
    }
    for (const d of this.designed) if (d.type === 'none' || d.type === 'run') {
      for (const n of ends) if (!n.e.st.link && Math.hypot(n.x - d.x, n.z - d.z) < 50) { n.kind = d.type === 'none' ? 'fence' : 'open'; n.len = d.len || (this.thin ? 800 : 1500); this.counts.designed++; }
    }
    // a road's kind on the wall's line: its nearest end's (a road can be closed at one end and run on at the other)
    const endsOf = new Map();
    for (const n of ends) (endsOf.get(n.e.st) || endsOf.set(n.e.st, []).get(n.e.st)).push(n);
    const kindAt = (st, x, z) => { let k = kindOf(st), b = 40; for (const n of endsOf.get(st) || []) { const d = Math.hypot(n.x - x, n.z - z); if (d < b) { b = d; k = n.kind; } } return k; };
    // ---- the rule's closures: the sign where the road crosses the barrier line, traffic cut just before it (at a real
    // end or a service road's too: it ends at the fence)
    for (const n of ends) {
      if (n.kind === 'open') continue;
      const { e, last } = n;
      let d = -1;
      const inside = (s) => { const [x, z] = along(e, last, s); return C.has(x, z) && C.edge(x, z, I + 1) >= I + 0.35; };
      for (let s = 0; s < e.pp.L; s += 2) if (inside(s)) { d = s; break; }
      if (d < 0) continue; // the road runs along the outline: the barrier line closes it
      for (let a = Math.max(0, d - 2), k = 0; k < 6; k++) { const m = (a + d) / 2; if (inside(m)) d = m; else a = m; } // to 3 cm
      // traffic turns round before the barrier; a one-way street out of the chart is cut back to where cars can leave it
      const sc = last ? e.pp.L - d - 3 : d + 3;
      if (e.st.oneway && last) T.back(e, sc); else T.cut(e, sc, last);
      if (n.kind === 'fence') continue;
      const [x, z, tx, tz] = along(e, last, d), sx = last ? tx : -tx, sz = last ? tz : -tz;
      this.closures.push({ x, z, dx: sx, dz: sz, kind: n.kind, by: 'rule', road: e.name || e.st.cls, e, s: last ? e.pp.L - d : d });
      this.sign(e, last ? e.pp.L - d : d, -sx, -sz, 'closed');
    }
    // ---- designed barriers and work zones
    for (const d of this.designed) {
      if (d.type === 'barrier') {
        const want = { c: d.c, road: d.road, drive: true }, hit = nearest(net, d.x, d.z, 40, want);
        // (none there, or none `each` m along it, with a rule's closure near: the road ends at the outline before it)
        const ruled = (x, z, r) => this.closures.some((c) => c.by === 'rule' && Math.hypot(c.x - x, c.z - z) < r);
        const miss = (x, z, r) => { const k = ruled(x, z, r) ? 'rule' : 'unplaced'; d.result.push(k); if (k === 'unplaced') this.counts.unplaced++; };
        d.result = [];
        if (!hit) { miss(d.x, d.z, 120); continue; }
        // each: the road `each` m both ways from the point (the next way along it, if it is split there), closed away from it
        const [hx, hz, htx, htz] = samplePolyline(hit.e.pts, hit.e.pp, hit.s);
        const at = d.each ? [-1, 1].map((g) => {
          const px = hx + htx * g * d.each, pz = hz + htz * g * d.each, h = nearest(net, px, pz, 15, want) || nearest(net, px, pz, 15, { c: hit.e.st.base, drive: true });
          if (!h) return { px, pz };
          const [, , tx, tz] = samplePolyline(h.e.pts, h.e.pp, h.s);
          return { e: h.e, s: h.s, dir: Math.sign((px - hx) * tx + (pz - hz) * tz) || 1 };
        }) : [{ e: hit.e, s: hit.s, dir: outward(hit.e, C) }];
        for (const a of at) {
          if (!a.e) { miss(a.px, a.pz, 60); continue; }
          const { e, s, dir } = a;
          if (this.closures.some((c) => c.e === e && Math.abs(c.s - s) < 30)) { d.result.push('rule'); continue; }
          d.result.push('placed');
          const [x, z, tx, tz] = samplePolyline(e.pts, e.pp, s);
          this.closures.push({ x, z, dx: tx * dir, dz: tz * dir, kind: kindOf(e.st), by: 'designed', road: e.name || e.st.cls, e, s });
          this.across(e, s, dir);
          this.sign(e, s - dir * 0.3, -tx * dir, -tz * dir, 'closed');
          // a one-way carriageway: closed toward its travel, back to where cars can leave it; closed behind them, empty
          // on to where traffic joins it (a merge); a two-way street: turned round before the barrier
          if (!e.st.oneway) T.cut(e, s - dir * 2, dir > 0);
          else if (dir > 0) T.back(e, s - 2);
          else T.on(e, s);
          this.counts.designed++;
        }
      } else if (d.type === 'taper') {
        if (this.taper(d)) this.counts.designed++; else this.counts.unplaced++;
      }
    }
    // ---- the carriageways drawn on past the outline (pieces of the road surface, so its trim sees them)
    this.runAt = new Map(); // the runs' points by 64 m cell (the land past the outline keeps off them)
    for (const n of ends) if (n.kind !== 'fence' && !n.e.st.link) this.run(n);
    this.counts.cut = T.n;
    // ---- the pieces along the wall's line: the barrier on a road's paving (by the road's kind), else the fence
    const raster = W.raster;
    for (const { pts: R, s: sg } of C.inset(I)) for (let i = 0; i < R.length; i++) {
      const a = R[i], b = R[(i + 1) % R.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 0.3) continue;
      const tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L, nx = -sg * tz, nz = sg * tx, m = Math.max(1, Math.round(L / MODULE)), step = L / m;
      for (let k = 0; k < m; k++) {
        const x0 = a[0] + tx * step * k, z0 = a[1] + tz * step * k, x1 = x0 + tx * step, z1 = z0 + tz * step, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
        if (!this.backdrop && (cx < W.bounds.minX || cx > W.bounds.maxX || cz < W.bounds.minZ || cz > W.bounds.maxZ)) continue;
        let ground = null;
        net.segHash.forEachNear(cx, cz, 0.3, (s, t) => { if (!s.road || !s.road.st) return; const k2 = kindAt(s.road.st, cx, cz); if (!ground || RANK[k2] > RANK[ground.k]) ground = { k: k2, h: s.ha + (s.hb - s.ha) * t - 0.05 }; });
        const piece = (k2, y0, y1) => { this.pieces.push({ k: k2, x0, z0, x1, z1, y0, y1, nx, nz }); this.counts[k2 === 'fence' ? 'fenceM' : 'barrierM'] += step; };
        if (ground && ground.k !== 'fence') { if (ground.k !== 'open') piece(ground.k, ground.h, ground.h); }
        else if (!(raster && raster.any(cx, cz, 0.6, RBIT.BUILDING | RBIT.WATER))) piece('fence', net.gh(x0, z0), net.gh(x1, z1));
        net.deckHash.forEachNear(cx, cz, 0.3, (s, t) => {
          if (!s.road || !s.road.st || s.zone) return;
          const k2 = kindAt(s.road.st, cx, cz), h = s.ha + (s.hb - s.ha) * t - 0.05;
          if (k2 !== 'open' && h - net.gh(cx, cz) > 1.5) piece(k2 === 'fence' ? 'works' : k2, h, h);
        });
      }
    }
    this.counts.closures = this.closures.length;
    if (this.backdrop) this.land();
    return this;
  }

  /** A sign on posts beside / over a closure at arc s of e, its face toward (fx, fz). */
  sign(e, s, fx, fz, face) {
    const [x, z] = samplePolyline(e.pts, e.pp, Math.max(0, Math.min(e.pp.L, s)));
    this.signs.push({ x, z, y: heightOn(this.world.net, e, s), fx, fz, face });
    this.counts.signs++;
  }

  /** A barrier line across e at arc s (dir: +1 closes the way of increasing s). */
  across(e, s, dir) {
    const [x, z, tx, tz] = samplePolyline(e.pts, e.pp, s), y = heightOn(this.world.net, e, s);
    const l = (e.edge ? e.edge(s, -1) : e.st.hw) + 0.3, r = (e.edge ? e.edge(s, 1) : e.st.hw) + 0.3, rx = -tz, rz = tx; // right of the road
    const m = Math.max(1, Math.round((l + r) / MODULE)), step = (l + r) / m, k2 = kindOf(e.st);
    for (let k = 0; k < m; k++) {
      const u0 = -l + step * k, u1 = u0 + step;
      // the line's face toward the kept side: the pieces stand behind it
      this.pieces.push({ k: k2, x0: x + rx * u0, z0: z + rz * u0, x1: x + rx * u1, z1: z + rz * u1, y0: y, y1: y, nx: -tx * dir, nz: -tz * dir });
      this.counts.barrierM += step;
    }
  }

  /** A work zone moving every lane of the carriageway nearest d.at into the exit there (its traffic all exits). -> placed */
  taper(d) {
    const net = this.world.net, T = this.traffic, hit = nearest(net, d.x, d.z, 60, { c: d.c || 'motorway', road: d.road, drive: true, up: true });
    if (!hit) return false;
    const { e } = hit;
    let sx = hit.s, side = 1, best = 150;
    for (const l of net.list) {
      if (!l.st.link || l.pts.length < 2) continue;
      const p = l.pts[0], q = project(e, p[0], p[1]);
      if (q.d > 4 || Math.abs(q.s - hit.s) >= best) continue;
      best = Math.abs(q.s - hit.s); sx = q.s;
      const [, , tx, tz] = samplePolyline(e.pts, e.pp, sx), [lx, lz] = along(l, false, Math.min(25, l.pp.L));
      side = Math.sign((lx - p[0]) * -tz + (lz - p[1]) * tx) || 1;
    }
    // the carriageway back from the gore, through the ways that lead into e, far enough for the taper and its sign
    const from = d.from || 300, chain = [{ e, o: 0 }];
    for (let r = e, k = 0; k < 20 && sx - chain[0].o < from + 240 && (r = T.before(r)); k++) chain.unshift({ e: r, o: chain[0].o - r.pp.L });
    const loc = (S) => { let c = chain[0]; for (const q of chain) if (S >= q.o) c = q; return { e: c.e, s: Math.max(0, Math.min(c.e.pp.L, S - c.o)) }; };
    const S0 = Math.max(chain[0].o, sx - from), edge = (S, sd) => { const { e: r, s } = loc(S); return r.edge ? r.edge(s, sd) : r.st.hw; };
    const at = (S, u) => { const { e: r, s } = loc(S), [x, z, tx, tz] = samplePolyline(r.pts, r.pp, s); return { x: x - tz * u, z: z + tx * u, y: heightOn(net, r, s), yaw: Math.atan2(-tx, -tz), tx, tz }; };
    const drum = (S, u) => { const q = at(S, u); this.spots.push({ type: 'drum', x: q.x, z: q.z, yaw: q.yaw }); this.counts.drums++; };
    // from the far edge where it starts to the main line's edge at the gore (the edge of the way on past it: the exit
    // lane is not in it), then a line across that way 30 m on
    const next = T.after(e), sideN = (r, s, sd) => (r.edge ? r.edge(s, sd) : r.st.hw), uEnd = side * ((next ? sideN(next, 0, side) : edge(sx, side)) - 0.6);
    const line = (S) => { const f = (S - S0) / (sx - S0); return -side * (edge(S, -side) - 0.6) * (1 - f) + uEnd * f; };
    for (let n = Math.max(1, Math.round((sx - S0) / 6)), k = 0; k <= n; k++) drum(S0 + ((sx - S0) * k) / n, line(S0 + ((sx - S0) * k) / n));
    if (next) {
      const sg = Math.min(30, next.pp.L - 1), [x, z, tx, tz] = samplePolyline(next.pts, next.pp, sg);
      for (let u = -sideN(next, sg, -1) + 0.5; u <= sideN(next, sg, 1) - 0.5; u += 1.7) { this.spots.push({ type: 'drum', x: x - tz * u, z: z + tx * u, yaw: Math.atan2(-tx, -tz) }); this.counts.drums++; }
    }
    // arrow boards in the closed lanes where the taper starts and halfway along it; ALL TRAFFIC MUST EXIT on both
    // shoulders 40 and 220 m before it (on the exit's side over the shoulder, on the other on the median's barrier line)
    const sign = (q, face) => { this.signs.push({ x: q.x, z: q.z, y: q.y, fx: -q.tx, fz: -q.tz, face }); this.counts.signs++; };
    const arrow = side > 0 ? 'arrowR' : 'arrowL', Sm = (S0 + sx) / 2;
    sign(at(Math.max(chain[0].o, S0 - 12), -side * (edge(S0, -side) - 1.8)), arrow);
    sign(at(Sm, line(Sm) - side * 3), arrow);
    for (const S of [S0 - 40, S0 - 220]) if (S >= chain[0].o) for (const sd of [side, -side]) sign(at(S, sd * (edge(S, sd) + (sd === side ? -0.2 : 0.4))), 'exit');
    const q = at(sx, 0);
    this.closures.push({ x: q.x, z: q.z, dx: q.tx, dz: q.tz, kind: 'taper', by: 'designed', road: e.name || e.st.cls, e, s: sx });
    T.cut(e, sx, true); T.on(e, sx, true);
    return true;
  }

  /** The carriageway of an end drawn on past the outline (down to the ground from a deck), its traffic too for 'open'. */
  run(n) {
    const net = this.world.net, C = this.world.charted, { e, last } = n, st = e.st;
    const out = [[n.x, n.z]];
    for (let s = 10; s <= n.len + 1e-6; s += 10) { const x = n.x + n.dx * s, z = n.z + n.dz * s; if (C.has(x, z)) break; out.push([x, z]); }
    if (out.length < 2) return;
    const g = out.map((p) => net.gh(p[0], p[1])), h0 = e.bridge ? e.hs[last ? e.hs.length - 1 : 0] : null;
    const raised = h0 != null && h0 - g[0] > 0.3, hs = raised ? out.map((p, k) => Math.max(g[k], h0 - k * 10 * GRADE)) : null;
    const pts = last ? out : out.slice().reverse(), H = hs && (last ? hs : hs.slice().reverse()), pp = prep(pts);
    const s0 = last ? e.pp.L : -pp.L; pp.s = pp.s.map((v) => v + s0); // the markings' dashes carry on
    net.ribbonPart(st.markings ? 2 : 1, 0, pts, pp, H, st, []);
    // (the land keeps its margin off the line: shops along a main road, a freeway's verge, houses along a street)
    const id = this.runs.length, keep = Math.min(58, st.hw + (ARTERIAL.has(st.base) ? 44 : st.base === 'motorway' ? 24 : 22));
    this.runs.push({ pts, hs: H, g: last ? g : g.slice().reverse(), hw: st.hw, base: st.base, out });
    for (const p of out) { const k = cellOf(Math.floor(p[0] / 64), Math.floor(p[1] / 64)); (this.runAt.get(k) || this.runAt.set(k, []).get(k)).push([p[0], p[1], keep, id, st.hw]); }
    this.counts.runs++; this.counts.runM += (out.length - 1) * 10;
    if (n.kind === 'open' && DRIVABLE.has(st.base)) { // traffic drives on into the backdrop
      const P = e.tpts || e.pts, E = out.slice(1), HE = E.map((p, k) => (hs ? hs[k + 1] : g[k + 1]));
      e.tpts = last ? P.concat(E) : E.reverse().concat(P);
      if (e.bridge) { const Hh = e.ths || e.hs; e.ths = last ? Hh.concat(HE) : HE.reverse().concat(Hh); }
    }
  }

  /**
   * Past the outline, thinning out to `far` m: the tree line (Props `plant`); houses in rows along the streets, the runs'
   * and those of a grid that carries on the map's own (gridAngles; the ground paints its streets and the canopy,
   * Shore.js uVergeOut); shops with their car parks along the main roads' runs; tree clumps in the yards near the outline.
   */
  land() {
    const W = this.world, C = W.charted, B = W.bounds, rnd = mulberry32(6061), thin = this.thin, far = thin ? 700 : 1400;
    const D = this.out = field(C, B, far);
    // (x, z) r m off every run's carriageway (its points 10 m apart), with keep: off its margin (r + margin <= 64), but run id's
    const clear = (x, z, r, keep = false, id = -1) => {
      const i = Math.floor(x / 64), k = Math.floor(z / 64);
      for (let a = i - 1; a <= i + 1; a++) for (let b = k - 1; b <= k + 1; b++) for (const p of this.runAt.get(cellOf(a, b)) || NONE) if (p[3] !== id && Math.hypot(p[0] - x, p[1] - z) < r + (keep ? p[2] : p[4])) return false;
      return true;
    };
    // off the chart, more than OFF m from its outline (C.edge > OFF), and land; the outline's edges by 256 m cells, each
    // in every one it comes within OFF + 1 m of (asked at each tree of the line: all the edges every time took 0.1 s)
    const OFF = 9, sides = new Map(), Q = 256;
    for (const r of C.rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [ax, az] = r[j], [bx, bz] = r[i], e = [ax, az, bx - ax, bz - az], m = OFF + 1;
      for (let a = Math.floor((Math.min(ax, bx) - m) / Q); a <= Math.floor((Math.max(ax, bx) + m) / Q); a++) for (let b = Math.floor((Math.min(az, bz) - m) / Q); b <= Math.floor((Math.max(az, bz) + m) / Q); b++) { const k = cellOf(a, b), l = sides.get(k); if (l) l.push(e); else sides.set(k, [e]); }
    }
    const farOff = (x, z) => {
      let d2 = (OFF + 1) * (OFF + 1);
      for (const [ax, az, ex, ez] of sides.get(cellOf(Math.floor(x / Q), Math.floor(z / Q))) || NONE) {
        const L2 = ex * ex + ez * ez, t = L2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / L2)) : 0, px = ax + ex * t - x, pz = az + ez * t - z;
        if (px * px + pz * pz < d2) d2 = px * px + pz * pz;
      }
      return Math.sqrt(d2) > OFF;
    };
    const outside = (x, z) => !C.has(x, z) && farOff(x, z) && W.isLand(x, z);
    // the tree line: staggered rows 14, 26 and (not thin) 38 m out
    const gap = thin ? 12 : 9, rows = thin ? [[14, 0], [26, 0.5]] : [[14, 0], [26, 0.5], [38, 0.25]];
    for (const r of C.rings) for (let i = 0; i < r.length; i++) {
      const a = r[i], b = r[(i + 1) % r.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 1) continue;
      const tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L;
      for (const [row, ph] of rows) for (let s = gap * ph; s < L; s += gap * (0.8 + 0.4 * rnd())) {
        // outward: the side not charted (try both normals)
        const o = row + (rnd() - 0.5) * 5, px = a[0] + tx * s, pz = a[1] + tz * s;
        for (const sg of [1, -1]) {
          const x = px + tz * o * sg, z = pz - tx * o * sg;
          if (outside(x, z) && clear(x, z, 4)) { this.plant.push([x, z, 'wood']); break; }
        }
      }
    }
    // a house [x, z, w along its street, d, yaw, wall height, colour]; a share of the lots built: by district (dense and
    // sparse neighbourhoods), less of it further out; a clump [x, z, size, a, b]
    const t = (d) => smoothstep(250, far, d), near = thin ? 90 : 200;
    const share = (x, z, d) => Math.min(1, 0.4 + pnoise(x / 480, z / 480, 1 << 16) * 0.8) * (1 - 0.8 * t(d));
    const house = (x, z, yaw) => { const two = rnd() < 0.22; this.houses.push([x, z, 9 + rnd() * 4, 9 + rnd() * 3, yaw + (rnd() - 0.5) * 0.06, two ? 5.6 : 2.8 + rnd() * 0.5, Math.floor(rnd() * 8)]); };
    const clump = (x, z) => { if (D(x, z) > 30 && W.isLand(x, z)) this.clumps.push([x, z, 4.5 + rnd() * 2.5, rnd(), rnd()]); };
    // along the runs: shops on the main roads (their car parks in front), houses on the streets
    this.runs.forEach((R, id) => {
      const P = R.out, shops = ARTERIAL.has(R.base);
      if (R.base === 'motorway' || P.length < 3) return;
      const L = (P.length - 1) * 10, [ox, oz] = P[0], ux = (P[P.length - 1][0] - ox) / L, uz = (P[P.length - 1][1] - oz) / L, yaw = Math.atan2(-uz, ux);
      const at = (a, o, sd) => [ox + ux * a - uz * o * sd, oz + uz * a + ux * o * sd];
      for (const sd of [1, -1]) for (let s = 24; s < L; ) {
        const w = shops ? 20 + rnd() * 16 : 10 + rnd() * 3, dd = shops ? 16 + rnd() * 12 : 10, o = R.hw + (shops ? 12 : 9) + dd / 2, a = s + w / 2, [x, z] = at(a, o, sd);
        s += w + (shops ? 4 + rnd() * 10 : 8);
        if (D(x, z) < (shops ? 25 : 40) || !W.isLand(x, z) || !clear(x, z, dd / 2 + 2, true, id) || rnd() > (shops ? 0.85 : share(x, z, D(x, z)))) continue;
        if (!shops) { house(x, z, yaw); continue; }
        this.shops.push([x, z, w, dd, yaw, 4 + rnd() * 5, Math.floor(rnd() * 8)]);
        const lo = R.hw + 2, l1 = o + dd / 2 + 3; // the car park: from the road's edge to behind the shop
        this.lots.push([...at(a, (lo + l1) / 2, sd), w + 8, l1 - lo, yaw]);
      }
    });
    // the grid's blocks (MapWorld's context ring's: 128 x 92 m, centred on the lattice, a street between): a row of five
    // houses facing each long side, clumps in the yards behind them and on empty lots near the outline
    const fg = W._fillerGrid, cx = fg ? fg.cx : (B.minX + B.maxX) / 2, cz = fg ? fg.cz : (B.minZ + B.maxZ) / 2;
    const G = this.grid = { cx, cz, angles: fg ? fg.angles : gridAngles(W.data.roads, cx, cz), BW: fg ? fg.BW : 128, BH: fg ? fg.BH : 92 };
    const N = Math.ceil(Math.hypot(B.maxX - B.minX + 2 * far, B.maxZ - B.minZ + 2 * far) / 2 / Math.min(G.BW, G.BH)) + 1;
    for (let q = 0; q < 4; q++) {
      const th = G.angles[q], ux = Math.cos(th), uz = Math.sin(th), vx = -uz, vz = ux, yaw = Math.atan2(-uz, ux);
      const P = (bx, bz, a, c) => [bx + ux * a + vx * c, bz + uz * a + vz * c];
      for (let i = -N; i <= N; i++) for (let k = -N; k <= N; k++) {
        const bx = cx + ux * i * G.BW + vx * k * G.BH, bz = cz + uz * i * G.BW + vz * k * G.BH, d = D(bx, bz);
        if (d < 20 || d > far + 60 || quadOf(bx, bz, cx, cz) !== q) continue;
        const f = share(bx, bz, d);
        for (const c of [-1, 1]) for (let j = 0; j < 5; j++) {
          const [x, z] = P(bx, bz, (j - 2) * 24 + (rnd() - 0.5) * 3, c * (G.BH / 2 - 16)), dx = D(x, z);
          if (dx < 44 || !W.isLand(x, z) || quadOf(x, z, cx, cz) !== q || !clear(x, z, 7, true)) continue;
          if (rnd() < f) house(x, z, yaw); else if (dx < near && rnd() < 0.6) clump(x, z);
        }
        if (d < near) for (let j = 0; j < 4; j++) if (rnd() < 0.75) clump(...P(bx, bz, (j - 1.5) * 28 + (rnd() - 0.5) * 10, (j % 2 ? 7 : -7) + (rnd() - 0.5) * 6));
      }
    }
    Object.assign(this.counts, { houses: this.houses.length, shops: this.shops.length, clumps: this.clumps.length });
  }

  /** The meshes (the pieces, signs and runs' fill; the houses, shops and clumps), the barriers' colliders and the ground past
   *  the outline (after the verge). -> the group */
  build(colliders) {
    const net = this.world.net, B = new Buf(), atlas = typeof document === 'undefined' ? null : makeAtlas();
    const unitW = LOOSE_TYPES.barrier.geometry(), hw = LOOSE_TYPES.barrier.half;
    for (const p of this.pieces) {
      const L = Math.hypot(p.x1 - p.x0, p.z1 - p.z0), tx = (p.x1 - p.x0) / L, tz = (p.z1 - p.z0) / L;
      if (p.k === 'fence') { B.fence(p); continue; }
      const dep = p.k === 'jersey' ? 0.61 : 2 * hw[0], cx = (p.x0 + p.x1) / 2 + p.nx * (dep / 2 + 0.05), cz = (p.z0 + p.z1) / 2 + p.nz * (dep / 2 + 0.05), y = (p.y0 + p.y1) / 2;
      _m.compose(_v.set(cx, y + (p.k === 'jersey' ? 0 : hw[1]), cz), _q.setFromAxisAngle(_up, Math.atan2(tx, tz)), _s.set(1, 1, L / (p.k === 'jersey' ? 1 : 2 * hw[2])));
      if (p.k === 'jersey') B.extrude(JERSEY, _m, CONCRETE); else B.geo(unitW, _m);
      if (colliders) {
        const fx = p.nx * (dep + 0.05), fz = p.nz * (dep + 0.05), out = [];
        lineBoxes([p.x0 + fx, p.z0 + fz], [p.x1 + fx, p.z1 + fz], [p.nx, p.nz], () => [y - 0.2, y + (p.k === 'jersey' ? 0.81 : 0.9)], out);
        for (const b of out) colliders.add(b[0], b[1], b[2], b[3], b[4], b[5], 6, b[6], b[7]);
      }
    }
    for (const s of this.signs) B.sign(s);
    for (const r of this.runs) if (r.hs) B.fill(r, net);
    const mesh = B.mesh(atlas);
    if (mesh) { mesh.castShadow = !this.thin; this.group.add(mesh); }
    if (atlas && this.backdrop) { this.landMeshes(); this.ground(); }
    this.out = null;
    this.counts.tris = 0;
    this.group.traverse((o) => { if (o.isMesh) this.counts.tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); });
    return this.group;
  }

  /** The houses (gabled, walls in the instance's colour, the roof darker), the shops (boxes with windows: Shore's block
   *  material) and the clumps (three round crowns) on the ground. */
  landMeshes() {
    const net = this.world.net, box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    box.setIndex(Array.from(box.index.array).filter((_, i, a) => { const t = i - (i % 3); return ![0, 1, 2].every((k) => box.attributes.position.getY(a[t + k]) === 0); })); // no bottom
    const siding = [[0.42, 0.41, 0.38], [0.4, 0.34, 0.24], [0.3, 0.31, 0.32], [0.24, 0.3, 0.35], [0.33, 0.26, 0.17], [0.3, 0.12, 0.07], [0.28, 0.33, 0.25], [0.44, 0.36, 0.18]];
    const pal = [[0.62, 0.6, 0.55], [0.55, 0.36, 0.28], [0.7, 0.68, 0.62], [0.46, 0.44, 0.4], [0.58, 0.5, 0.4], [0.38, 0.4, 0.44], [0.66, 0.62, 0.52], [0.5, 0.3, 0.24]];
    const put = (list, geo, mat, cols, name, lift = 0) => this.cells(list, geo, mat, ([x, z, w, d, ang, h, ci]) => {
      _m.compose(_v.set(x, net.gh(x, z) - lift, z), _q.setFromAxisAngle(_up, ang), _s.set(w, h + lift, d));
      const k = cols[ci % cols.length], t = 0.85 + hash2(Math.round(x), Math.round(z)) * 0.3;
      _c.setRGB(k[0] * t, k[1] * t, k[2] * t);
    }, name);
    put(this.houses, houseGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 }), siding, 'edge-houses', 0.3);
    put(this.shops, box, this.blockMat = createBlockMaterial(), pal, 'edge-shops', 0.6);
    const green = [[0.08, 0.13, 0.05], [0.06, 0.11, 0.05], [0.1, 0.14, 0.055], [0.11, 0.13, 0.065]];
    this.cells(this.clumps, clumpGeometry(), new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 }), ([x, z, r, a, b]) => {
      _m.compose(_v.set(x, net.gh(x, z), z), _q.setFromAxisAngle(_up, a * 6.28), _s.set(r, r * (0.9 + 0.4 * b), r * (0.8 + 0.4 * a)));
      const k = green[Math.floor(b * green.length) % green.length], t = 0.8 + a * 0.45;
      _c.setRGB(k[0] * t, k[1] * t, k[2] * t);
    }, 'edge-clumps');
  }

  /**
   * The ground past the outline: marks the verge texture's texels there for the ground material (Shore.js uVergeOut:
   * g = b = 1, which no verge class has; a, the distance out / 400 m; r, a car park) and gives it the grid the houses
   * stand on (MapWorld's context ring's when it has one). Without a verge the ground is left as it is.
   */
  ground() {
    const W = this.world, V = W.verge, u = W.mat && W.mat.ground && W.mat.ground.userData.u;
    if (!V || !V.texture || !u || !u.uVergeOut) return;
    const C = W.charted, px = V.texture.image.data, { nx, nz, cell } = V, { x0, z0 } = V.rect, D = this.out;
    const xs = Float64Array.from({ length: nx }, (_, i) => x0 + (i + 0.5) * cell), row = D.rows(xs), out = new Float64Array(nx);
    for (let k = 0; k < nz; k++) {
      const z = z0 + (k + 0.5) * cell; row(z, out);
      for (let i = 0, o = k * nx * 4; i < nx; i++, o += 4) {
        const d = out[i];
        if (d === 0 || (d < 2 * FIELD && C.has(xs[i], z))) continue;
        px[o] = 0; px[o + 1] = px[o + 2] = 255; px[o + 3] = Math.min(255, Math.round((d * 255) / 400));
      }
    }
    for (const [x, z, w, d, yaw] of this.lots) { // the car parks: the texels in each rectangle
      const ux = Math.cos(yaw), uz = -Math.sin(yaw), R = Math.hypot(w, d) / 2;
      for (let k = Math.max(0, Math.floor((z - R - z0) / cell)); k <= Math.min(nz - 1, Math.floor((z + R - z0) / cell)); k++)
        for (let i = Math.max(0, Math.floor((x - R - x0) / cell)); i <= Math.min(nx - 1, Math.floor((x + R - x0) / cell)); i++) {
          const dx = x0 + (i + 0.5) * cell - x, dz = z0 + (k + 0.5) * cell - z, o = (k * nx + i) * 4;
          if (px[o + 1] === 255 && Math.abs(dx * ux + dz * uz) < w / 2 && Math.abs(-dx * uz + dz * ux) < d / 2) px[o] = 255;
        }
    }
    V.texture.needsUpdate = true;
    u.uVergeOut.value = 1;
    const G = this.grid;
    if (!W._fillerGrid) { u.uGrid.value.set(G.cx, G.cz, u.uGrid.value.z, 0); u.uAng.value.set(...G.angles); u.uBlock.value.x = G.BW; u.uBlock.value.y = G.BH; }
  }

  /** One InstancedMesh per 1600 m cell of list ([x, z, ...]; place(item) sets _m and _c), so a view draws the cells it sees. */
  cells(list, geo, mat, place, name) {
    const M = new Map();
    for (const it of list) { const k = `${Math.floor(it[0] / 1600)},${Math.floor(it[1] / 1600)}`; (M.get(k) || M.set(k, []).get(k)).push(it); }
    for (const l of M.values()) {
      const im = new THREE.InstancedMesh(geo, mat, l.length);
      l.forEach((it, i) => { place(it); im.setMatrixAt(i, _m); im.setColorAt(i, _c); });
      im.computeBoundingSphere(); im.castShadow = false; im.receiveShadow = true; im.name = name;
      this.group.add(im);
    }
  }

  /** MapWorld.trimMemory: what stands past the outline never moves, so its matrices and colours are read once, by their upload. */
  trim() {
    const drop = function () { this.array = new Float32Array(0); };
    for (const m of this.group.children) if (m.isInstancedMesh) { m.instanceMatrix.onUpload(drop); if (m.instanceColor) m.instanceColor.onUpload(drop); }
  }

  /** Per frame: the blocks' windows at night. */
  update(darkness = 0) { if (this.blockMat) this.blockMat.userData.u.uNight.value = darkness; }
}

// ------------------------------------------------------------------ the land past the outline
const FIELD = 10; // m: the distance field's cell
/**
 * The distance (m) out of the chart over the box and `far` m round it, from a FIELD m grid (0 inside; the nearest inside
 * sample's distance, so up to about FIELD m short near the outline) -> (x, z) => m, bilinear (past the grid: its edge's
 * value plus the way out to the point).
 */
function field(C, B, far) {
  const G = FIELD, x0 = B.minX - far - 2 * G, z0 = B.minZ - far - 2 * G;
  const nx = Math.ceil((B.maxX - B.minX + 2 * far) / G) + 5, nz = Math.ceil((B.maxZ - B.minZ + 2 * far) / G) + 5, m = new Uint8Array(nx * nz);
  for (let k = 0; k < nz; k++) C.row(x0, G, nx, z0 + k * G, m, k * nx);
  const d = edt2d(m, nx, nz, 1);
  for (let i = 0; i < d.length; i++) d[i] = Math.sqrt(d[i]) * G;
  const at = (x, z) => {
    const fx = (x - x0) / G, fz = (z - z0) / G, i = Math.max(0, Math.min(nx - 2, Math.floor(fx))), k = Math.max(0, Math.min(nz - 2, Math.floor(fz)));
    const tx = Math.max(0, Math.min(1, fx - i)), tz = Math.max(0, Math.min(1, fz - k)), o = k * nx + i;
    const v = (d[o] * (1 - tx) + d[o + 1] * tx) * (1 - tz) + (d[o + nx] * (1 - tx) + d[o + nx + 1] * tx) * tz;
    return v + Math.hypot(Math.max(0, -fx, fx - nx + 1), Math.max(0, -fz, fz - nz + 1)) * G;
  };
  /** For points at the x's of `xs` on one z after another: (z, out) => out[c] = at(xs[c], z), 0 without the sum where all four samples are. */
  at.rows = (xs) => {
    const n = xs.length, I = new Int32Array(n), T = new Float64Array(n), P = new Float64Array(n);
    for (let c = 0; c < n; c++) { const fx = (xs[c] - x0) / G; I[c] = Math.max(0, Math.min(nx - 2, Math.floor(fx))); T[c] = Math.max(0, Math.min(1, fx - I[c])); P[c] = Math.max(0, -fx, fx - nx + 1); }
    return (z, out) => {
      const fz = (z - z0) / G, k = Math.max(0, Math.min(nz - 2, Math.floor(fz))), tz = Math.max(0, Math.min(1, fz - k)), pz = Math.max(0, -fz, fz - nz + 1), row = k * nx;
      for (let c = 0; c < n; c++) {
        const o = row + I[c], a = d[o], b = d[o + 1], e = d[o + nx], f = d[o + nx + 1], past = P[c] !== 0 || pz !== 0;
        if (a === 0 && b === 0 && e === 0 && f === 0) { out[c] = past ? Math.hypot(P[c], pz) * G : 0; continue; }
        const tx = T[c], v = (a * (1 - tx) + b * tx) * (1 - tz) + (e * (1 - tx) + f * tx) * tz;
        out[c] = past ? v + Math.hypot(P[c], pz) * G : v;
      }
      return out;
    };
  };
  return at;
}
/** A gabled house 1 x 1 on the ground (its ridge along x): walls 1 high in white (the instance's colour), the roof 0.48 over them, dark. */
function houseGeometry() {
  const p = [], c = [], Wc = [1, 1, 1], Rc = [0.32, 0.32, 0.32], x = 0.5, z = 0.5, X = 0.54, Z = 0.58, e = 0.97, r = 1.48;
  const tri = (a, b, d, col) => { p.push(...a, ...b, ...d); c.push(...col, ...col, ...col); };
  const quad = (a, b, d, f, col) => { tri(a, b, d, col); tri(a, d, f, col); };
  quad([-x, 0, z], [x, 0, z], [x, 1, z], [-x, 1, z], Wc); quad([x, 0, -z], [-x, 0, -z], [-x, 1, -z], [x, 1, -z], Wc);
  for (const s of [1, -1]) { quad([s * x, 0, s * z], [s * x, 0, -s * z], [s * x, 1, -s * z], [s * x, 1, s * z], Wc); tri([s * x, 1, s * z], [s * x, 1, -s * z], [s * x, r, 0], Wc); }
  quad([-X, e, Z], [X, e, Z], [X, r, 0], [-X, r, 0], Rc); quad([X, e, -Z], [-X, e, -Z], [-X, r, 0], [X, r, 0], Rc);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.computeVertexNormals();
  return g;
}
/** Three crowns grown together, about 2.6 across and 2.1 high at scale 1, from 0.1 over the ground; each 20 faces lit
 *  as a ball (its normals from its centre), so it reads round, not as a faceted rock. */
function clumpGeometry() {
  return mergeGeometries([[0, 1.1, 0, 1], [0.95, 0.9, 0.35, 0.75], [-0.6, 0.88, -0.75, 0.7]].map(([x, y, z, r]) => {
    const g = new THREE.IcosahedronGeometry(r, 0), P = g.attributes.position, N = g.attributes.normal;
    for (let i = 0; i < P.count; i++) N.setXYZ(i, P.getX(i) / r, P.getY(i) / r, P.getZ(i) / r);
    return g.translate(x, y, z);
  }));
}

// ------------------------------------------------------------------ road helpers
/** A point of e at arc d from its start (or from its end when `last`) -> [x, z, dirx, dirz] (dir along the road). */
function along(e, last, d) { return samplePolyline(e.pts, e.pp, Math.max(0, Math.min(e.pp.L, last ? e.pp.L - d : d))); }
/** The road surface's height under e at arc s (a deck's profile, else the ground). */
function heightOn(net, e, s) {
  if (!e.bridge || !e.hs) { const [x, z] = samplePolyline(e.pts, e.pp, s); return net.gh(x, z); }
  const S = e.pp.s; let i = 0; while (i < S.length - 2 && S[i + 1] < s) i++;
  const t = Math.max(0, Math.min(1, (s - S[i]) / (S[i + 1] - S[i] || 1)));
  return e.hs[i] + (e.hs[i + 1] - e.hs[i]) * t;
}
/** The nearest point of e's line to (x, z) -> { s, d } */
function project(e, x, z) {
  const P = e.pts; let best = Infinity, bs = 0;
  for (let i = 0; i + 1 < P.length; i++) {
    const ax = P[i][0], az = P[i][1], dx = P[i + 1][0] - ax, dz = P[i + 1][1] - az, L2 = dx * dx + dz * dz || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)), d = Math.hypot(ax + dx * t - x, az + dz * t - z);
    if (d < best) { best = d; bs = e.pp.s[i] + t * Math.sqrt(L2); }
  }
  return { s: bs, d: best };
}
/**
 * The road nearest (x, z) within max m -> { e, s, d }: of base class c and not a ramp when c is given, whose name holds
 * starts with `road` when given, only a drivable one (not a service road) with `drive`; with `up`, of the roads within 3 m of the
 * nearest the one with the longest way before the point (a carriageway split there: the way that leads to it)
 */
function nearest(net, x, z, max, { c = null, road = null, drive = false, up = false } = {}) {
  const all = [];
  for (const e of net.list) {
    if (e.st.minor || e.filler || e.pts.length < 2 || (c && (e.st.base !== c || e.st.link)) || (drive && !DRIVABLE.has(e.st.base))) continue;
    if (road && !(e.name || '').startsWith(road)) continue;
    const q = project(e, x, z);
    if (q.d < max) all.push({ e, ...q });
  }
  if (!all.length) return null;
  const d0 = Math.min(...all.map((h) => h.d));
  return all.filter((h) => h.d < d0 + (up ? 3 : 1e-9)).sort((a, b) => b.s - a.s)[0];
}
/** Which way along e leads out of the chart: +1 toward its end, -1 toward its start. */
function outward(e, C) {
  const P = e.pts, a = P[0], b = P[P.length - 1];
  const out = (p) => (C.has(p[0], p[1]) ? C.edge(p[0], p[1], 1e4) : -1);
  return out(b) <= out(a) ? 1 : -1;
}
/**
 * Traffic cut at the closures (TrafficSim.roadsFrom reads list[].tpts / ths): cut(e, s, head) keeps the head (start to
 * arc s) or the tail of a road's traffic line; drop(e) leaves a road out; back(e, s) a one-way road closed at s: its
 * traffic ends at the last junction before s, else the road is left out back to where another way leaves (a diverge);
 * on(e, s, head) a one-way road closed behind arc s: left out on to where a street or another way joins (a merge); head:
 * its traffic before s is kept (cut it there first).
 */
class Cuts {
  constructor(net) {
    this.n = 0; this.roads = net.list.filter((e) => !e.st.minor && DRIVABLE.has(e.st.base) && e.pts.length > 1);
  }
  /** The roads but e that start (end: that end) within 15 m of p: a ramp's end is set off its main line (RoadMerges) */
  near(p, end, e) { return this.roads.filter((n) => { const q = n.pts[end ? n.pts.length - 1 : 0]; return n !== e && Math.hypot(q[0] - p[0], q[1] - p[1]) < 15; }); }
  cut(e, s, head) {
    const P = e.tpts || e.pts, H = e.bridge ? e.ths || e.hs : null;
    if (!DRIVABLE.has(e.st.base) || P.length < 2) return;
    const [x, z] = samplePolyline(e.pts, e.pp, Math.max(0, Math.min(e.pp.L, s)));
    let best = Infinity, bi = 0, bt = 0;
    for (let i = 0; i + 1 < P.length; i++) {
      const dx = P[i + 1][0] - P[i][0], dz = P[i + 1][1] - P[i][1], L2 = dx * dx + dz * dz || 1e-9;
      const t = Math.max(0, Math.min(1, ((x - P[i][0]) * dx + (z - P[i][1]) * dz) / L2)), d = Math.hypot(P[i][0] + dx * t - x, P[i][1] + dz * t - z);
      if (d < best) { best = d; bi = i; bt = t; }
    }
    const q = [P[bi][0] + (P[bi + 1][0] - P[bi][0]) * bt, P[bi][1] + (P[bi + 1][1] - P[bi][1]) * bt], hq = H ? H[bi] + (H[bi + 1] - H[bi]) * bt : 0;
    const tp = head ? P.slice(0, bi + 1).concat([q]) : [q].concat(P.slice(bi + 1)), th = H && (head ? H.slice(0, bi + 1).concat([hq]) : [hq].concat(H.slice(bi + 1)));
    let L = 0; for (let i = 1; i < tp.length; i++) L += Math.hypot(tp[i][0] - tp[i - 1][0], tp[i][1] - tp[i - 1][1]);
    e.tpts = L > 1 ? tp : []; // nothing left: roadsFrom leaves it out
    if (H) e.ths = L > 1 ? th : [];
    this.n++;
  }
  drop(e) { if (DRIVABLE.has(e.st.base)) { e.tpts = []; if (e.bridge) e.ths = []; this.n++; } }
  back(e, s) {
    for (let k = 0; k < 40 && e; k++) {
      const j = (e.ints || []).filter((q) => q.s > 1 && q.s < s - 2);
      if (j.length) { this.cut(e, Math.max(...j.map((q) => q.s)), true); return; }
      const p = e.pts[0], others = this.near(p, false, e), ins = this.near(p, true, e);
      this.drop(e);
      if (others.length || ins.length !== 1) return; // cars leave at its start (or none come)
      e = ins[0]; s = e.pp.L;
    }
  }
  on(e, s, head = false) {
    const j = (e.ints || []).filter((q) => q.s > s + 2);
    if (j.length) { if (!head) this.cut(e, Math.min(...j.map((q) => q.s)), false); return; } // a street joins it there
    if (!head) this.drop(e);
    for (let k = 0; k < 40 && e; k++) {
      const p = e.pts[e.pts.length - 1], next = this.after(e);
      if (this.near(p, true, e).length || !next) return; // traffic joins here (or the way forks or ends)
      e = next; this.drop(e);
    }
  }
  /** The one-way carriageway that leads into e / on from e, if one does (not a ramp) */
  before(e) { return this.one(this.near(e.pts[0], true, e), e); }
  after(e) { return this.one(this.near(e.pts[e.pts.length - 1], false, e), e); }
  one(list, e) { const l = list.filter((n) => !n.st.link && n.st.oneway && n.st.base === e.st.base); return l.length === 1 ? l[0] : null; }
}

// ------------------------------------------------------------------ drawing
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _up = new THREE.Vector3(0, 1, 0);
// the atlas cells [u0, v0, u1, v1] (512 x 256, top at v = 0)
const CELL = { white: [392 / 512, 136 / 256, 400 / 512, 144 / 256], closed: [0, 0, 0.5, 0.5], exit: [0.5, 0, 1, 0.5], arrowR: [0, 0.5, 0.5, 1], fence: [0.5, 0.5, 0.75, 1] };
CELL.arrowL = [CELL.arrowR[2], CELL.arrowR[1], CELL.arrowR[0], CELL.arrowR[3]]; // mirrored
const WU = [(CELL.white[0] + CELL.white[2]) / 2, (CELL.white[1] + CELL.white[3]) / 2];

/** The sign faces, the arrow board's lamps and the fence's boards on one canvas (generic text, no marks). */
function makeAtlas() {
  const cv = newCanvas(512, 256), g = cv.getContext('2d');
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const plate = (x, bg, lines) => {
    g.fillStyle = bg; g.fillRect(x, 0, 256, 128); g.strokeStyle = '#111'; g.lineWidth = 7; g.strokeRect(x + 8, 8, 240, 112);
    g.fillStyle = '#111'; lines.forEach((t, i) => shrinkText(g, t, x + 128, 64 + (i - (lines.length - 1) / 2) * 44, 216, 46));
  };
  plate(0, '#f2f1ea', ['ROAD', 'CLOSED']);
  plate(256, '#f08a12', ['ALL TRAFFIC', 'MUST EXIT']);
  // the arrow board: a bold arrow to the right in amber lamps on black (it reads as one shape from far off)
  g.fillStyle = '#0c0c0c'; g.fillRect(0, 128, 256, 128); g.fillStyle = '#ffb21e';
  g.beginPath(); g.moveTo(24, 178); g.lineTo(150, 178); g.lineTo(150, 146); g.lineTo(232, 192); g.lineTo(150, 238); g.lineTo(150, 206); g.lineTo(24, 206); g.closePath(); g.fill();
  g.fillStyle = 'rgba(12, 12, 12, 0.45)';
  for (let y = 136; y < 256; y += 9) for (let x = 4; x < 256; x += 9) g.fillRect(x, y, 2, 2); // the gaps between the lamps
  // the fence: weathered vertical boards between posts at the cell's edges, a rail near the top
  g.fillStyle = '#7d6650'; g.fillRect(256, 128, 128, 128);
  for (let x = 0; x < 128; x += 11) { g.fillStyle = `rgb(${120 + ((x * 37) % 23)}, ${98 + ((x * 53) % 17)}, ${76 + ((x * 29) % 13)})`; g.fillRect(256 + x, 128, 10, 128); }
  g.fillStyle = 'rgba(30, 22, 16, 0.55)'; g.fillRect(256, 128 + 16, 128, 5);
  g.fillStyle = '#5d4a39'; g.fillRect(256, 128, 6, 128); g.fillRect(256 + 122, 128, 6, 128);
  g.fillStyle = '#ffffff'; g.fillRect(384, 128, 32, 32);
  const t = new THREE.CanvasTexture(cv);
  t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/**
 * Non-indexed position / normal / colour / uv / glow arrays, built piece by piece: float32 arrays that double when full
 * (plain arrays grown by push lived through the load's young collections and left it as old garbage: Atlanta about 90 MB;
 * the old copy is handed back at once).
 */
class Buf {
  constructor() { this.nv = 0; this.p = new Float32Array(3072); this.n = new Float32Array(3072); this.c = new Float32Array(3072); this.u = new Float32Array(2048); this.g = new Float32Array(1024); }
  vert(x, y, z, n, c, u, v, glow = 0) {
    const i = this.nv++;
    if (i === this.g.length) for (const k of ['p', 'n', 'c', 'u', 'g']) { const A = new Float32Array(this[k].length * 2); A.set(this[k]); releaseArray(this[k]); this[k] = A; }
    const P = this.p, N = this.n, C = this.c;
    P[3 * i] = x; P[3 * i + 1] = y; P[3 * i + 2] = z; N[3 * i] = n[0]; N[3 * i + 1] = n[1]; N[3 * i + 2] = n[2]; C[3 * i] = c[0]; C[3 * i + 1] = c[1]; C[3 * i + 2] = c[2];
    this.u[2 * i] = u; this.u[2 * i + 1] = v; this.g[i] = glow;
  }
  /** A quad a b c d (counter-clockwise seen from its face) with uv corners from cell r. */
  quad(a, b, c, d, col, r = CELL.white, glow = 0) {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], l = Math.hypot(...n) || 1;
    const N = [n[0] / l, n[1] / l, n[2] / l], uv = [[r[0], r[3]], [r[2], r[3]], [r[2], r[1]], [r[0], r[1]]];
    for (const i of [0, 1, 2, 0, 2, 3]) { const q = [a, b, c, d][i]; this.vert(q[0], q[1], q[2], N, col, uv[i][0], uv[i][1], glow); }
  }
  tri(a, b, c, col) {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], l = Math.hypot(...n) || 1;
    for (const q of [a, b, c]) this.vert(q[0], q[1], q[2], [n[0] / l, n[1] / l, n[2] / l], col, WU[0], WU[1]);
  }
  /** A vertex-coloured, non-indexed geometry (LooseProps' pieces) placed by m. */
  geo(g, m) {
    const P = g.attributes.position, Nn = g.attributes.normal, C = g.attributes.color, nm = new THREE.Matrix3().getNormalMatrix(m);
    for (let i = 0; i < P.count; i++) {
      _v.fromBufferAttribute(P, i).applyMatrix4(m); const x = _v.x, y = _v.y, z = _v.z;
      _v.fromBufferAttribute(Nn, i).applyMatrix3(nm).normalize();
      this.vert(x, y, z, [_v.x, _v.y, _v.z], [C.getX(i), C.getY(i), C.getZ(i)], WU[0], WU[1]);
    }
  }
  /** A section (x across, y up) extruded along local z from -0.5 to 0.5, placed by m. */
  extrude(sec, m, col) {
    const w = (p, z) => new THREE.Vector3(p[0], p[1], z).applyMatrix4(m).toArray();
    for (let i = 0; i < sec.length; i++) {
      const a = sec[i], b = sec[(i + 1) % sec.length];
      if (a[1] === 0 && b[1] === 0) continue; // the bottom
      this.quad(w(a, -0.5), w(b, -0.5), w(b, 0.5), w(a, 0.5), col);
    }
    for (const z of [0.5, -0.5]) { const P = (z > 0 ? sec : sec.slice().reverse()).map((p) => w(p, z)); for (let i = 1; i + 1 < P.length; i++) this.tri(P[0], P[i], P[i + 1], col); }
  }
  /** A board fence on the wall's line (its face 0.06 m inward), both faces. */
  fence(p) {
    const o = 0.06, A = [p.x0 + p.nx * o, p.z0 + p.nz * o], Bq = [p.x1 + p.nx * o, p.z1 + p.nz * o], col = [1, 1, 1];
    const a0 = [A[0], p.y0 - 0.15, A[1]], b0 = [Bq[0], p.y1 - 0.15, Bq[1]], a1 = [A[0], p.y0 + 1.8, A[1]], b1 = [Bq[0], p.y1 + 1.8, Bq[1]];
    const inward = (p.x1 - p.x0) * p.nz - (p.z1 - p.z0) * p.nx > 0; // which winding faces the chart
    if (inward) { this.quad(a0, b0, b1, a1, col, CELL.fence); this.quad(b0, a0, a1, b1, [0.8, 0.8, 0.8], CELL.fence); }
    else { this.quad(b0, a0, a1, b1, col, CELL.fence); this.quad(a0, b0, b1, a1, [0.8, 0.8, 0.8], CELL.fence); }
  }
  /** A sign: a plate on two posts (ROAD CLOSED on a barrier, ALL TRAFFIC MUST EXIT on the shoulder), or an arrow board on its trailer. */
  sign(s) {
    const yaw = Math.atan2(s.fx, s.fz), arrow = /^arrow/.test(s.face), exit = s.face === 'exit';
    const [w, h, y0] = arrow ? [3.2, 1.6, 2.3] : exit ? [3.6, 1.8, 1.5] : [1.2, 0.6, 1.05]; // (the work zone's: a size that reads at 150 m)
    _m.compose(_v.set(s.x, s.y, s.z), _q.setFromAxisAngle(_up, yaw), _s.set(1, 1, 1));
    const P = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(_m).toArray();
    const box = (x0, x1, ya, yb, z0, z1, col) => {
      this.quad(P(x0, ya, z1), P(x1, ya, z1), P(x1, yb, z1), P(x0, yb, z1), col); this.quad(P(x1, ya, z0), P(x0, ya, z0), P(x0, yb, z0), P(x1, yb, z0), col);
      this.quad(P(x1, ya, z1), P(x1, ya, z0), P(x1, yb, z0), P(x1, yb, z1), col); this.quad(P(x0, ya, z0), P(x0, ya, z1), P(x0, yb, z1), P(x0, yb, z0), col);
      this.quad(P(x0, yb, z1), P(x1, yb, z1), P(x1, yb, z0), P(x0, yb, z0), col);
    };
    if (arrow) { box(-0.9, 0.9, 0.25, 0.75, -0.6, 0.6, [0.85, 0.5, 0.06]); box(-0.07, 0.07, 0.75, y0, -0.07, 0.07, DARK); }
    else for (const x of [-w * 0.38, w * 0.38]) box(x - 0.04, x + 0.04, 0, y0 + h - 0.05, -0.08, -0.02, GREY);
    box(-w / 2, w / 2, y0, y0 + h, 0, 0.04, arrow ? DARK : GREY); // the plate's back and sides
    this.quad(P(-w / 2, y0, 0.041), P(w / 2, y0, 0.041), P(w / 2, y0 + h, 0.041), P(-w / 2, y0 + h, 0.041), [1, 1, 1], CELL[s.face], arrow ? 1 : 0);
  }
  /** Concrete walls under a raised run from its edges down into the ground. */
  fill(r, net) {
    const { pts, hs, g, hw } = r;
    for (let i = 0; i + 1 < pts.length; i++) {
      if (hs[i] - g[i] < 0.05 && hs[i + 1] - g[i + 1] < 0.05) continue;
      const a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, rx = -(b[1] - a[1]) / L, rz = (b[0] - a[0]) / L;
      for (const sd of [1, -1]) {
        const o = sd * (hw + 0.1), pa = [a[0] + rx * o, a[1] + rz * o], pb = [b[0] + rx * o, b[1] + rz * o];
        const q = [[pa[0], net.gh(pa[0], pa[1]) - 0.3, pa[1]], [pb[0], net.gh(pb[0], pb[1]) - 0.3, pb[1]], [pb[0], hs[i + 1] + 0.05, pb[1]], [pa[0], hs[i] + 0.05, pa[1]]];
        if (sd > 0) this.quad(q[0], q[1], q[2], q[3], CONCRETE); else this.quad(q[1], q[0], q[3], q[2], CONCRETE);
      }
    }
  }
  /** One mesh of it all (null when empty; in Node: geometry only). */
  mesh(atlas) {
    const n = this.nv;
    if (!n) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p.subarray(0, 3 * n), 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.n.subarray(0, 3 * n), 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.c.subarray(0, 3 * n), 3)); g.setAttribute('uv', new THREE.BufferAttribute(this.u.subarray(0, 2 * n), 2));
    g.setAttribute('aGlow', new THREE.BufferAttribute(this.g.subarray(0, n), 1));
    computeBounds(g);
    const m = new THREE.MeshStandardMaterial({ map: atlas, vertexColors: true, roughness: 0.8, metalness: 0 });
    m.onBeforeCompile = (sh) => { // the arrow board's lamps glow (its black face stays black)
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow;\nvarying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow * 6.0;');
    };
    m.customProgramCacheKey = () => 'edges-2';
    const mesh = new THREE.Mesh(g, m);
    mesh.name = 'edge-closures'; mesh.receiveShadow = true;
    return mesh;
  }
}
