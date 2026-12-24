// Rail decks (docs/WORLD_STANDARD.md rule 2.1d; a city that opts in: MapWorld `roads.rail`, RoadNetwork `railDecks`).
// A track crosses a road, a cutting, water or a lower track on a deck instead of stopping short of it.
//
// railPlan(net): the tracks' heights. Every track (not one in the street) sampled every RAIL.step m into one graph,
// joined where pieces meet or where an end lies on another track. A sample needs its clear height (BRIDGE.clear) and
// the deck's depth (RAIL.depth) over a road under it (its highest under the deck) where the map puts the track over it
// (a bridge `b`, a track above the ground `ly`, a road under something `u`), over a cutting's floor (no lower than the
// street), over water, and over a lower track (that one's rails plus BRIDGE.clear.rail). The track climbs to its needs
// at RAIL.grade (a cone from each), never sags between two high points of one raised run (filled to the lower of them,
// looking past its end the way a train runs on, not back through a switch), and to a dead end it reaches still in the
// air (a portal `pt`: it goes under there, the map's edge, a terminus on its viaduct) holds the level of its nearest high
// point; a terminus on its viaduct's throat lies level across (a track at least at the height of a raised track of its
// kind beside it); a level crossing under a raised track becomes a need too. The passes repeat until no height changes.
//
// railDecks(net): the plan built. Under every raised stretch a deck: a railway's slab between through plate girders, a
// subway's box girder under a slab with parapets, widened to meet a raised track beside it at its height (no girder or
// parapet between them); piers where the ground under it is free (no carriageway within RAIL.margin, no sidewalk,
// building, water or track on the ground): at both ends of each free stretch and RAIL.pier m apart at most between (a
// railway's wall piers, a subway's column and cap); its sides down to the ground where its underside is under RAIL.low
// over it; a portal where a raised track goes under (one concrete block for the tracks that go in side by side, a
// mouth each), unless it runs into a building. All of it in the network's concrete buffer, colliders in net.piers and
// net.barriers (plan.boxes: the ones it added). The look: concrete, or with net.railDecks 'steel' a railway's girders
// black steel with stiffeners on a floor on cross beams. A canopy (a raised roof) over or beside a raised track rides its
// deck (plan.canopies: how many); a roof just past a terminus's buffer stops is its head house, a station building from
// the ground to its roof's height over the deck (plan.heads);
// net.railDeckHash: the decks (top ha / hb, half width hw) that props keep out from under. Returns the plan with each
// track's drawn points (draw: [{ r, pts, T, deck }], T the top of its bed at each point, deck per segment) for
// RoadNetwork.rails(), long: the spans longer than 2 RAIL.pier with no ground for a pier under them, and portals:
// [{ box, tracks, pull }] (box: the block's footprint out to the tracks' ends, pull: how far its back stands off them to clear the street).
import { SegmentHash, MinHeap } from '../physics/spatial.js';
import { BRIDGE, RAIL } from './standard.js';
import { RBIT, prep, subdivide, samplePolyline } from './RoadNetwork.js';
import { lineBoxes, pastEnd } from './Cutting.js';
import { pointInRing, lerp } from './geom.js';

const RISE = 0.3;   // a sample this far over the ground rides a deck (m)
const JOIN = 2;     // a track's end this near another track joins it (m)
const NEAR = 8;     // a raised track beside another within this, at its height (within 1 m), shares its deck (m)
const TRACK = 2.5;  // a track's half width on the ground: its ballast and a margin (m)
const HEAD = 6;     // a roof this far past a raised track's open end is its station's head house (m)
const BOX = 1.5;    // half the width of a subway's box girder (m); its slab 0.35 m thick
const REACH = Math.hypot(RAIL.deck + RAIL.girder[0], RAIL.step / 2); // a sample's deck: half its width, half a step along (m)
const COL = { deck: [0.62, 0.61, 0.58], under: [0.42, 0.41, 0.4], pier: [0.6, 0.59, 0.56], steel: [0.2, 0.2, 0.21], mouth: [0.03, 0.03, 0.035] };
// the steel look (net.railDecks 'steel', Chicago): a railway's girders black steel with stiffeners, its floor a steel
// plate FLOOR m over the underside on cross beams, its piers older concrete; a subway's and the portals keep COL
const STEEL = { ...COL, under: [0.15, 0.15, 0.15], pier: [0.5, 0.48, 0.44], steel: [0.12, 0.125, 0.125] };
const FLOOR = 0.45, BEAM = 2.4, STIFF = 1.8; // the floor's depth, the cross beams' and the stiffeners' spacing (m)

/** A track's deck depth (RAIL.depth by kind). */
export const railDepth = (r) => RAIL.depth[r.k === 'subway' ? 'subway' : 'rail'];

/** The tracks' profiles over net (RoadNetwork, built up to its rails): { tracks: [{ r, pts, pp, ids, T, g, depth }], nodes }. */
export function railPlan(net) {
  const nodes = [], at = new Map(), tracks = [];
  const node = (x, z, shared) => {
    const k = shared ? `${Math.round(x * 10)},${Math.round(z * 10)}` : null;
    if (k && at.has(k)) return at.get(k);
    nodes.push({ x, z, g: net.gh(x, z), top: net.top(x, z), need: -Infinity, cross: -Infinity, lower: null, adj: [] });
    if (k) at.set(k, nodes.length - 1);
    return nodes.length - 1;
  };
  const link = (a, b, tr) => { const d = Math.hypot(nodes[a].x - nodes[b].x, nodes[a].z - nodes[b].z); nodes[a].adj.push([b, d, tr]); nodes[b].adj.push([a, d, tr]); };
  for (const r of net.railIn) {
    if (!r || r.e || !Array.isArray(r.p)) continue;
    const P = r.p.filter((p) => p && isFinite(p[0]) && isFinite(p[1]));
    if (P.length < 2) continue;
    const pts = subdivide(P, RAIL.step).pts, n = pts.length;
    const tr = { r, pts, pp: prep(pts), ids: pts.map((p, i) => node(p[0], p[1], i === 0 || i === n - 1)), depth: railDepth(r), ly: r.ly || 0, joined: new Set() };
    for (let i = 0; i + 1 < n; i++) link(tr.ids[i], tr.ids[i + 1], tr);
    tracks.push(tr);
  }
  // the tracks' centre lines (hw: a track's width on the ground), and the joins: pieces that share an end, an end on another track
  const hash = new SegmentHash(16), ends = new Map();
  for (const tr of tracks) for (let i = 0; i + 1 < tr.pts.length; i++) hash.add({ ax: tr.pts[i][0], az: tr.pts[i][1], bx: tr.pts[i + 1][0], bz: tr.pts[i + 1][1], hw: TRACK, tr, i });
  for (const tr of tracks) for (const v of [tr.ids[0], tr.ids[tr.ids.length - 1]]) { if (!ends.has(v)) ends.set(v, new Set()); ends.get(v).add(tr); }
  for (const set of ends.values()) for (const a of set) for (const b of set) if (a !== b) a.joined.add(b);
  for (const tr of tracks) for (const v of [tr.ids[0], tr.ids[tr.ids.length - 1]]) {
    if (ends.get(v).size > 1) continue;
    let best = null;
    hash.forEachNear(nodes[v].x, nodes[v].z, 0, (sg, t, lat) => { if (sg.tr !== tr && Math.abs(lat) < JOIN && (!best || Math.abs(lat) < best.lat)) best = { sg, t, lat: Math.abs(lat) }; });
    if (!best) continue;
    link(v, best.sg.tr.ids[best.sg.i + (best.t < 0.5 ? 0 : 1)], null);
    tr.joined.add(best.sg.tr); best.sg.tr.joined.add(tr);
  }
  // what each sample stands over
  const cut = net.surface && net.surface.cut;
  for (const tr of tracks) {
    const over = !!tr.r.b || tr.ly > 0, D = tr.depth;
    for (const v of tr.ids) {
      const N = nodes[v], { x, z } = N;
      net.segHash.forEachNear(x, z, RAIL.deck + TRACK, (sg, t) => {
        if (pastEnd(sg, x, z) > 0.5) return;
        const dt = REACH / (Math.hypot(sg.bx - sg.ax, sg.bz - sg.az) || 1); // the road's highest under the deck: a ramp climbs under its width
        const need = Math.max(lerp(sg.ha, sg.hb, Math.max(0, t - dt)), lerp(sg.ha, sg.hb, Math.min(1, t + dt))) + (sg.road.st.base === 'service' ? BRIDGE.clear.service : BRIDGE.clear.road) + D;
        if (over || (sg.road.src || sg.road.r).u) N.need = Math.max(N.need, need); else N.cross = Math.max(N.cross, need);
      });
      if (cut && N.g < N.top - RISE) N.need = Math.max(N.need, N.top);
      if (net.isWater(x, z)) N.need = Math.max(N.need, N.g + BRIDGE.clear.road + D);
      hash.forEachNear(x, z, 0, (sg, t, lat) => {
        if (sg.tr.ly < tr.ly && !tr.joined.has(sg.tr) && Math.abs(lat) <= TRACK) (N.lower || (N.lower = [])).push([sg.tr.ids[sg.i], sg.tr.ids[sg.i + 1], t, D + 0.27 + BRIDGE.clear.rail]);
      });
    }
  }
  // a terminus on its viaduct (a bridge piece's dead end, not at a portal or the map's edge: LaSalle Street Station's buffer
  // stops) and every track joined to it lie level across: beside a raised track of its kind and layer (parallel, 1 to NEAR m
  // apart) a track stands at least at its height, so the throat comes down as one (no deck steps up beside its neighbour)
  const B = net.bounds, dead = (tr, e) => !nodes[tr.ids[e ? tr.ids.length - 1 : 0]].adj.some((a) => a[2] !== tr);
  const inMap = ([x, z]) => !B || (x > B.minX + 2 && x < B.maxX - 2 && z > B.minZ + 2 && z < B.maxZ - 2);
  const throat = new Set(), q = [];
  for (const tr of tracks) for (const e of [0, 1]) if ((tr.r.b || tr.ly > 0) && dead(tr, e) && !(tr.r.pt && tr.r.pt[e]) && inMap(tr.pts[e ? tr.pts.length - 1 : 0])) q.push(tr.ids[0]);
  while (q.length) { const v = q.pop(); if (!throat.has(v)) { throat.add(v); for (const [b] of nodes[v].adj) q.push(b); } }
  for (const tr of tracks) if (throat.has(tr.ids[0])) tr.ids.forEach((v, k) => {
    const N = nodes[v], a = tr.pts[Math.max(0, k - 1)], b = tr.pts[Math.min(tr.pts.length - 1, k + 1)];
    hash.forEachNear(N.x, N.z, NEAR, (sg, t, lat) => {
      const ex = sg.bx - sg.ax, ez = sg.bz - sg.az;
      if (sg.tr === tr || sg.tr.r.k !== tr.r.k || sg.tr.ly !== tr.ly || Math.abs(lat) < 1 || Math.abs(lat) > NEAR) return;
      if (Math.abs(ex * (b[0] - a[0]) + ez * (b[1] - a[1])) > 0.9 * Math.hypot(ex, ez) * Math.hypot(b[0] - a[0], b[1] - a[1])) (N.side || (N.side = [])).push([sg.tr.ids[sg.i], sg.tr.ids[sg.i + 1], t]);
    });
  });
  const n = nodes.length;
  let T = Float64Array.from(nodes, (N) => N.g);
  const crossed = new Uint8Array(n);
  for (let pass = 0; pass < 10; pass++) {
    // the cone: every need, a level crossing under a raised track, a lower track and a raised one beside in a throat at
    // their heights now; down at the grade
    const val = new Float64Array(n), heap = new MinHeap();
    for (let v = 0; v < n; v++) {
      const N = nodes[v];
      let h = Math.max(N.need, pass && T[v] > N.g + 0.05 ? T[v] : -Infinity, crossed[v] ? N.cross : -Infinity);
      if (N.lower) for (const [a, b, t, c] of N.lower) h = Math.max(h, lerp(T[a], T[b], t) + c);
      if (N.side) for (const [a, b, t] of N.side) { const y = lerp(T[a], T[b], t); if (y > nodes[a].g + RISE) h = Math.max(h, y); }
      val[v] = h;
      if (h > -Infinity) heap.push(-h, v);
    }
    while (heap.size) {
      const v = heap.pop(), h = -heap.lastKey;
      if (h < val[v] - 1e-9) continue;
      for (const [u, d] of nodes[v].adj) { const c = h - RAIL.grade * d; if (c > val[u] + 1e-9) { val[u] = c; heap.push(-c, u); } }
    }
    const T0 = Float64Array.from(nodes, (N, v) => Math.max(N.g, val[v])), up = (v) => T0[v] > nodes[v].g + 0.05;
    // past a raised run's end: the highest it reaches through the other tracks there; at a dead end still in the air (a
    // portal, the map's edge, a terminus on its viaduct) the level of its nearest high point (held there)
    const beyond = (tr, e) => {
      const v = tr.ids[e ? tr.ids.length - 1 : 0], N = nodes[v];
      if (!N.adj.some((a) => a[2] !== tr)) {
        if (T0[v] - N.g <= 0.5) return -Infinity; // (a dead end it comes down before: nothing)
        let h = T0[v];
        for (let a = v, prev = -1; ;) { // inward while it climbs, to a switch at most
          const on = nodes[a].adj.filter((q) => q[0] !== prev);
          if (on.length !== 1 || T0[on[0][0]] <= h + 1e-6) return h;
          prev = a; a = on[0][0]; h = T0[a];
        }
      }
      // on the way a train goes on: not back through a switch's other branch (through a ladder of crossovers that would
      // lead round to the high point it came from), a join to another track's middle taken either way
      const p = nodes[tr.ids[e ? tr.ids.length - 2 : 1]], seen = new Set(), q = [[v, N.x - p.x, N.z - p.z]];
      let h = -Infinity;
      while (q.length) {
        const [a, dx, dz] = q.pop();
        for (const [b, , t] of nodes[a].adj) {
          const ex = nodes[b].x - nodes[a].x, ez = nodes[b].z - nodes[a].z;
          if (t === tr || !up(b) || (t && ex * dx + ez * dz <= 0) || seen.has(a * n + b)) continue;
          seen.add(a * n + b); h = Math.max(h, T0[b]); q.push(t ? [b, ex, ez] : [b, dx, dz]);
        }
      }
      return h;
    };
    // no sag: each raised stretch of a track filled up to the lower of its highest points either side
    const Tn = Float64Array.from(T0);
    for (const tr of tracks) {
      const ids = tr.ids, m = ids.length;
      for (let i = 0; i < m;) {
        if (!up(ids[i])) { i++; continue; }
        let j = i; while (j + 1 < m && up(ids[j + 1])) j++;
        const pre = [];
        for (let k = i, h = i === 0 ? beyond(tr, 0) : -Infinity; k <= j; k++) pre.push(h = Math.max(h, T0[ids[k]]));
        for (let k = j, h = j === m - 1 ? beyond(tr, 1) : -Infinity; k >= i; k--) { h = Math.max(h, T0[ids[k]]); Tn[ids[k]] = Math.max(Tn[ids[k]], Math.min(pre[k - i], h)); }
        i = j + 1;
      }
    }
    let change = 0;
    for (let v = 0; v < n; v++) {
      change = Math.max(change, Math.abs(Tn[v] - T[v]));
      if (!crossed[v] && nodes[v].cross > -Infinity && Tn[v] > nodes[v].g + RISE) { crossed[v] = 1; change = 1; }
    }
    T = Tn;
    if (change < 0.01) break;
  }
  for (const tr of tracks) { tr.T = tr.ids.map((v) => T[v]); tr.g = tr.ids.map((v) => nodes[v].g); tr.dead = [0, tr.ids.length - 1].map((i) => !nodes[tr.ids[i]].adj.some((a) => a[2] !== tr)); }
  return { tracks, nodes, hash };
}

/** Build the plan's decks, piers and portals into net (see the header). */
export function railDecks(net) {
  const plan = railPlan(net), { tracks, hash } = plan, R = net.raster, nb = net.barriers.length, np = net.piers.length;
  const deckHash = net.railDeckHash = new SegmentHash(16);
  const upAt = (tr, i) => tr.T[i] - tr.g[i] > RISE;
  const deckSeg = (tr, i) => upAt(tr, i) || upAt(tr, i + 1);
  const side = (tr) => (tr.r.k === 'subway' ? RAIL.parapet[0] : RAIL.girder[0]);
  for (const tr of tracks) for (let i = 0; i + 1 < tr.pts.length; i++) if (deckSeg(tr, i)) {
    const [a, b] = [tr.pts[i], tr.pts[i + 1]];
    deckHash.add({ ax: a[0], az: a[1], bx: b[0], bz: b[1], ha: tr.T[i], hb: tr.T[i + 1], hw: RAIL.deck + side(tr) + 0.5, tr });
  }
  // portals: the raised ends that go under, beside each other (8 m) one block; the drawn tracks stop at its back
  const trim = new Map(), mouths = [];
  for (const tr of tracks) for (const e of [0, 1]) {
    const i = e ? tr.pts.length - 1 : 0;
    if (!(tr.r.pt && tr.r.pt[e]) || !tr.dead[e] || !(upAt(tr, i) || tr.r.k === 'subway')) continue; // a raised track's, a subway's
    const p = tr.pts[i], q = tr.pts[e ? i - 1 : 1], L = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, u = [(p[0] - q[0]) / L, (p[1] - q[1]) / L];
    if (R && R.any(p[0] + u[0] * 2, p[1] + u[1] * 2, 1.5, RBIT.BUILDING)) continue; // into a building: its wall closes the deck
    const g = mouths.find((m) => Math.hypot(m.p[0] - p[0], m.p[1] - p[1]) < NEAR && m.u[0] * u[0] + m.u[1] * u[1] > 0.9);
    if (g) g.ends.push({ tr, e, p }); else mouths.push({ p, u, ends: [{ tr, e, p }] });
  }
  plan.portals = mouths.map((M) => portal(net, M, trim)).filter(Boolean);
  // the drawn tracks: trimmed at a portal's back, T per point, deck per segment
  const draw = [];
  for (const tr of tracks) {
    const L = tr.pp.L, [c0, c1] = trim.get(tr) || [0, 0], s0 = c0, s1 = L - c1;
    if (s1 - s0 < 0.5) continue;
    const ss = [s0, ...tr.pp.s.filter((s) => s > s0 + 0.05 && s < s1 - 0.05), s1], pts = [], T = [], g = [], deck = [];
    for (const s of ss) { const [x, z, , , k, t] = samplePolyline(tr.pts, tr.pp, s); pts.push([x, z]); T.push(lerp(tr.T[k], tr.T[k + 1], t)); g.push(lerp(tr.g[k], tr.g[k + 1], t)); }
    for (let k = 0; k + 1 < ss.length; k++) deck.push(deckSeg(tr, samplePolyline(tr.pts, tr.pp, (ss[k] + ss[k + 1]) / 2)[4]));
    draw.push({ tr, r: tr.r, pts, T, g, deck, pp: prep(pts), open: [!c0 && tr.dead[0], !c1 && tr.dead[1]] });
  }
  // decks: a raised track beside at its height shares the deck (its edge halfway between, no girder or parapet there)
  for (const d of draw) {
    const { pts, pp, T } = d;
    d.w = pts.map((p, k) => {
      const m = pp.m[k], ml = Math.hypot(m[0], m[1]) || 1, nx = m[0] / ml, nz = m[1] / ml, w = [RAIL.deck, RAIL.deck], inner = [false, false];
      deckHash.forEachNear(p[0], p[1], NEAR, (sg, t) => {
        if (sg.tr === d.tr || Math.abs(lerp(sg.ha, sg.hb, t) - T[k]) > 1) return;
        const dx = sg.bx - sg.ax, dz = sg.bz - sg.az, l = Math.hypot(dx, dz) || 1;
        if (Math.abs(dx * pp.d[Math.min(k, pp.d.length - 1)][0] + dz * pp.d[Math.min(k, pp.d.length - 1)][1]) < 0.9 * l) return;
        const o = (sg.ax + dx * t - p[0]) * nx + (sg.az + dz * t - p[1]) * nz, s = o > 0 ? 1 : 0;
        if (Math.abs(o) > 1 && Math.abs(o) < NEAR && (!inner[s] || Math.abs(o) / 2 < w[s])) { w[s] = Math.abs(o) / 2; inner[s] = true; }
      });
      return { w, inner };
    });
    deckRun(net, d);
  }
  plan.long = []; plan.bents = [];
  for (const d of draw) piers(net, d, hash, plan);
  // a roof a terminus on its viaduct runs into (HEAD m past a raised track's open end, inside its ring: the concourse past
  // LaSalle Street Station's buffer stops) is the station's head house: its floor at the platforms' level, so it stands
  // from the ground, a station building, to its roof's height over the deck (plan.heads: how many)
  const heads = [];
  for (const d of draw) for (const e of [0, 1]) {
    const k = e ? d.pts.length - 1 : 0, p = d.pts[k], q = d.pts[e ? k - 1 : 1], L = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1;
    if (d.open[e] && d.T[k] - d.g[k] > RISE) heads.push([p[0] + ((p[0] - q[0]) / L) * HEAD, p[1] + ((p[1] - q[1]) / L) * HEAD, d.T[k] - d.g[k]]);
  }
  // a canopy (a raised roof, the map's `mh`) over or beside a raised track stands on its deck: a station's platforms ride
  // it (Chicago's LaSalle Street Station), so its underside and top rise by the deck's height there (the map's data)
  plan.canopies = 0; plan.heads = 0;
  for (const b of net.buildingsIn) {
    if (!b || b.t !== 'roof' || !(b.mh > 0) || !Array.isArray(b.p)) continue;
    const head = heads.filter(([x, z]) => pointInRing(x, z, b.p));
    if (head.length) {
      b.h += Math.max(...head.map((h) => h[2])); b.mh = 0; b.t = 'train_station'; plan.heads++;
      if (R) R.fillPolygon([b.p], RBIT.BUILDING);
      continue;
    }
    let lift = 0;
    for (const [x, z] of b.p) deckHash.forEachNear(x, z, 3, (sg, t) => { lift = Math.max(lift, lerp(sg.ha, sg.hb, t) - net.gh(x, z)); });
    if (lift > RISE) { b.mh += lift; b.h += lift; b.up = lift; plan.canopies++; } // (up: where its posts stand)
  }
  plan.draw = draw;
  plan.boxes = [...net.barriers.slice(nb), ...net.piers.slice(np)];
  return plan;
}

/** One deck: its slab, girders or box and parapets, low walls, end faces and colliders (d: a drawn track). */
function deckRun(net, d) {
  const S = net.solid, { pts, pp, T, g, deck, w, r } = d, D = d.tr.depth, sub = r.k === 'subway', n = pts.length;
  const [gt, gh] = RAIL.girder, [pt, ph] = RAIL.parapet, steel = !sub && net.railDecks === 'steel', pal = steel ? STEEL : COL, fl = steel ? FLOOR : 0;
  // along segment k every `step` m of the track's length: fn(u), u the place along it (0 to 1)
  const every = (k, step, fn) => { const s0 = pp.s[k], l = pp.s[k + 1] - s0; for (let s = Math.ceil(s0 / step) * step; s < s0 + l; s += step) fn((s - s0) / (l || 1)); };
  const mix = (p, q, u) => [lerp(p[0], q[0], u), lerp(p[1], q[1], u)];
  const at = (k, o) => [pts[k][0] + pp.m[k][0] * o, pts[k][1] + pp.m[k][1] * o];
  const quad = (a, b, c, e, nrm, col) => S.quadP(a, b, c, e, nrm, col);
  const P3 = (p, y) => [p[0], y, p[1]];
  for (let k = 0; k + 1 < n; k++) {
    if (!deck[k]) continue;
    const a = k, b = k + 1, Ta = T[a], Tb = T[b], dx = pp.d[k][0], dz = pp.d[k][1], right = [-dz, 0, dx], left = [dz, 0, -dx];
    const L = (i) => -w[i].w[0], Rr = (i) => w[i].w[1];
    const la = Ta - D - g[a] < RAIL.low, lb = Tb - D - g[b] < RAIL.low, low = la || lb; // a wall at each end where it is low (not down past a cutting's edge)
    // the top and the underside (a subway: the slab's wings, the box under the track)
    quad(P3(at(a, L(a)), Ta), P3(at(b, L(b)), Tb), P3(at(b, Rr(b)), Tb), P3(at(a, Rr(a)), Ta), [0, 1, 0], pal.deck);
    if (sub) {
      quad(P3(at(a, L(a)), Ta - 0.35), P3(at(b, L(b)), Tb - 0.35), P3(at(b, -BOX), Tb - 0.35), P3(at(a, -BOX), Ta - 0.35), [0, -1, 0], pal.under);
      quad(P3(at(a, BOX), Ta - 0.35), P3(at(b, BOX), Tb - 0.35), P3(at(b, Rr(b)), Tb - 0.35), P3(at(a, Rr(a)), Ta - 0.35), [0, -1, 0], pal.under);
      quad(P3(at(a, -BOX), Ta - D), P3(at(b, -BOX), Tb - D), P3(at(b, BOX), Tb - D), P3(at(a, BOX), Ta - D), [0, -1, 0], pal.under);
      for (const sg of [-1, 1]) quad(P3(at(a, BOX * sg), Ta - D), P3(at(b, BOX * sg), Tb - D), P3(at(b, BOX * sg), Tb - 0.35), P3(at(a, BOX * sg), Ta - 0.35), sg > 0 ? right : left, pal.deck);
    } else quad(P3(at(a, L(a)), Ta - D + fl), P3(at(b, L(b)), Tb - D + fl), P3(at(b, Rr(b)), Tb - D + fl), P3(at(a, Rr(a)), Ta - D + fl), [0, -1, 0], pal.under);
    if (steel && !low) every(k, BEAM, (u) => { // the cross beams under the floor, girder to girder
      const l = lerp(L(a), L(b), u), rr = lerp(Rr(a), Rr(b), u), c = mix(at(a, (L(a) + Rr(a)) / 2), at(b, (L(b) + Rr(b)) / 2), u);
      S.box(c[0], lerp(Ta, Tb, u) - D, c[1], 0.3, fl, rr - l, Math.atan2(dz, dx), pal.steel);
    });
    // the outer sides: a railway's through girder, a subway's slab edge and parapet; down to the ground where it is low
    for (const sg of [-1, 1]) {
      const s = sg > 0 ? 1 : 0;
      if (w[a].inner[s] && w[b].inner[s]) continue;
      const nOut = sg > 0 ? right : left, nIn = sg > 0 ? left : right, ea = w[a].w[s] * sg, eb = w[b].w[s] * sg, t = sub ? 0 : gt, h = sub ? ph : gh;
      const oa = at(a, ea + t * sg), ob = at(b, eb + t * sg), ia = at(a, ea - (sub ? pt : 0) * sg), ib = at(b, eb - (sub ? pt : 0) * sg);
      const col = sub ? pal.deck : pal.steel;
      const ca = Ta - (sub ? 0.35 : D), cb = Tb - (sub ? 0.35 : D), ya = la ? g[a] - 0.3 : ca, yb = lb ? g[b] - 0.3 : cb;
      quad(P3(oa, ca), P3(ob, cb), P3(ob, Tb + h), P3(oa, Ta + h), nOut, col); // the outer face
      if (low) quad(P3(oa, ya), P3(ob, yb), P3(ob, cb), P3(oa, ca), nOut, pal.deck); // a wall down to the ground
      quad(P3(ia, Ta), P3(ib, Tb), P3(ib, Tb + h), P3(ia, Ta + h), nIn, col);  // the inner face over the deck
      quad(P3(ia, Ta + h), P3(ib, Tb + h), P3(ob, Tb + h), P3(oa, Ta + h), [0, 1, 0], col);
      if (!sub && !(la && lb)) quad(P3(at(a, ea), Ta - D), P3(at(b, eb), Tb - D), P3(ob, Tb - D), P3(oa, Ta - D), [0, -1, 0], col);
      if (steel) { // the inner face under the floor; the stiffeners on the outer face
        quad(P3(ia, Ta - D), P3(ib, Tb - D), P3(ib, Tb - D + fl), P3(ia, Ta - D + fl), nIn, col);
        every(k, STIFF, (u) => { const c = mix(oa, ob, u), y = lerp(ca, cb, u); S.box(c[0] + nOut[0] * 0.06, y, c[1] + nOut[2] * 0.06, 0.22, lerp(Ta, Tb, u) + h - y, 0.12, Math.atan2(dz, dx), col); });
      }
      const ba = la ? g[a] : Ta - D, bb = lb ? g[b] : Tb - D;
      lineBoxes(at(a, ea), at(b, eb), [nIn[0], nIn[2]], (x, z, u) => [lerp(ba, bb, u), lerp(Ta, Tb, u) + h], net.barriers);
    }
    // the slab's collider (a car on it stands on the bed; its box no lower than the slab's underside anywhere)
    const C = [at(a, L(a)), at(a, Rr(a)), at(b, L(b)), at(b, Rr(b))];
    if (!low) net.piers.push([Math.min(...C.map((c) => c[0])), Math.max(Ta, Tb) - D, Math.max(...C.map((c) => c[0])), Math.min(Ta, Tb) + 0.1, Math.min(...C.map((c) => c[1])), Math.max(...C.map((c) => c[1]))]);
  }
  // a dead end in the air (not at a portal, not into a building: d.open) closed by an end face
  for (const [e, k] of [[0, 0], [1, n - 1]]) {
    if (!d.open[e] || !deck[Math.min(k, n - 2)] || T[k] - g[k] < RISE) continue;
    if (net.raster && net.raster.any(pts[k][0], pts[k][1], 2, RBIT.BUILDING)) continue;
    const dd = pp.d[e ? n - 2 : 0], u = e ? [dd[0], 0, dd[1]] : [-dd[0], 0, -dd[1]], h = r.k === 'subway' ? RAIL.parapet[1] : RAIL.girder[1];
    const l = at(k, -w[k].w[0] - (sub ? 0 : RAIL.girder[0])), rr = at(k, w[k].w[1] + (sub ? 0 : RAIL.girder[0]));
    S.quadP(P3(l, T[k] - D), P3(rr, T[k] - D), P3(rr, T[k] + 0.12), P3(l, T[k] + 0.12), u, pal.deck);
    if (!sub) S.quadP(P3(l, T[k] + 0.12), P3(rr, T[k] + 0.12), P3(rr, T[k] + h), P3(l, T[k] + h), u, pal.steel);
  }
}

/**
 * A deck's piers: at both ends of each stretch of free ground under its span and RAIL.pier m apart at most between. A
 * railway's wall pier spans its deck; a subway's cap spans its deck and the deck it shares, its column under the track or
 * moved along the cap to free ground (one bent for two tracks side by side: plan.bents).
 */
function piers(net, d, hash, plan) {
  const { pts, pp, T, g, w, r } = d, D = d.tr.depth, sub = r.k === 'subway', R = net.raster, cut = net.surface && net.surface.cut;
  const L = pp.L, base = RBIT.ROAD | RBIT.SERVICE | RBIT.SIDEWALK | RBIT.BUILDING;
  const Tat = (P) => lerp(T[P[4]], T[P[4] + 1], P[5]), gAt = (P) => lerp(g[P[4]], g[P[4] + 1], P[5]);
  // the ground at (x, z) free for a pier under a deck at y
  const free = (x, z, y) => {
    if (net.isWater(x, z)) return false;
    if (R && R.any(x, z, 0.6, cut && cut.inside(x, z) ? RBIT.BUILDING : base)) return false;
    let hit = false;
    const f = (sg, t, lat) => { if (!hit && pastEnd(sg, x, z) <= 0.5 && Math.abs(lat) < sg.hw + RAIL.margin + 0.6 && lerp(sg.ha, sg.hb, t) < y - 2) hit = true; };
    net.segHash.forEachNear(x, z, RAIL.margin + 0.6, f); net.deckHash.forEachNear(x, z, RAIL.margin + 0.6, f);
    hash.forEachNear(x, z, 0.6, (sg, t, lat) => { if (!hit && sg.tr !== d.tr && Math.abs(lat) < TRACK + 0.6 && lerp(sg.tr.T[sg.i], sg.tr.T[sg.i + 1], t) < y - 2) hit = true; });
    return !hit;
  };
  // at arc s: the pier's frame and its column's offset (null: no free ground; undefined: no span, the deck low or on the ground)
  const site = (s) => {
    const P = samplePolyline(pts, pp, s);
    if (!d.deck[Math.min(P[4], d.deck.length - 1)] || Tat(P) - D - gAt(P) < RAIL.low) return { o: undefined };
    const k = Math.min(P[4] + (P[5] > 0.5 ? 1 : 0), pts.length - 1), m = pp.m[k], ml = Math.hypot(m[0], m[1]) || 1, nx = m[0] / ml, nz = m[1] / ml, y = Tat(P);
    const cap = sub ? [0, 1].map((i) => (w[k].inner[i] ? 2 * w[k].w[i] + RAIL.deck : w[k].w[i])) : w[k].w;
    const F = { P, y, nx, nz, cap, o: null }, at = (o) => free(P[0] + nx * o, P[1] + nz * o, y);
    if (!sub) { let ok = true; for (let o = -cap[0]; o <= cap[1] + 1e-6 && ok; o += 1) ok = at(o); if (ok) F.o = 0; return F; }
    for (let j = 0; j <= 2 * (cap[0] + cap[1]); j++) {
      const o = (j % 2 ? -1 : 1) * Math.ceil(j / 2);
      if (o > -cap[0] + 0.8 - 1e-6 && o < cap[1] - 0.8 + 1e-6 && at(o - 0.8) && at(o) && at(o + 0.8)) { F.o = o; break; }
    }
    return F;
  };
  // walk the deck a metre at a time: 2 free ground under its span, 1 a span over something, 0 no span
  const st = []; for (let s = 0; s <= L; s += 1) { const o = site(s).o; st.push(o === undefined ? 0 : o === null ? 1 : 2); }
  const at = [];
  for (let i = 0, open = -1; i <= st.length; i++) {
    const v = i < st.length ? st[i] : 0;
    if (v === 2 && open < 0) open = i;
    if (open >= 0 && v !== 2) {
      const a = open + 0.7, b = i - 1 - 0.7, n = b > a ? Math.ceil((b - a) / RAIL.pier) : 0;
      if (b < a) at.push((open + i - 1) / 2); else for (let j = 0; j <= n; j++) at.push(a + ((b - a) * j) / Math.max(1, n));
      open = -1;
    }
  }
  for (let i = 0, s0 = -1; i <= st.length; i++) { // spans over something longer than 2 RAIL.pier with no pier: listed
    const v = i < st.length ? st[i] : 0;
    if (v === 1 && s0 < 0) s0 = i;
    if (v !== 1 && s0 >= 0) { if (i - s0 > 2 * RAIL.pier) plan.long.push({ r, at: samplePolyline(pts, pp, (s0 + i) / 2).slice(0, 2), len: i - s0 }); s0 = -1; }
  }
  let last = -Infinity;
  for (const s of at) {
    if (s - last < 3.5) continue;
    const { P, y, nx, nz, cap, o } = site(s), [x, z, dx, dz] = P, ang = Math.atan2(dz, dx), gy = net.gh(x, z) - 0.3;
    if (o == null) continue;
    const off = (cap[1] - cap[0]) / 2, cx = x + nx * off, cz = z + nz * off;
    if (sub && plan.bents.some((b) => Math.hypot(b[0] - x, b[1] - z) < Math.max(b[2], 6))) continue; // the bent of the track beside
    last = s;
    if (!sub) {
      const across = cap[0] + cap[1] + 2 * RAIL.girder[0];
      net.solid.box(cx, gy, cz, 1.2, y - D - gy, across, ang, (net.railDecks === 'steel' ? STEEL : COL).pier);
      for (let q = -across / 2 + 0.6; q < across / 2; q += 1.2) { const px = cx + nx * q, pz = cz + nz * q; net.piers.push([px - 0.6, gy, px + 0.6, y - D, pz - 0.6, pz + 0.6]); }
    } else {
      const capY = y - D - 0.9, px = x + nx * o, pz = z + nz * o;
      net.solid.box(px, gy, pz, 1.6, capY - gy, 1.6, ang, COL.pier);
      net.solid.box(cx, capY, cz, 1.8, 0.9, cap[0] + cap[1], ang, COL.pier);
      net.piers.push([px - 0.8, gy, px + 0.8, capY, pz - 0.8, pz + 0.8]);
      plan.bents.push([cx, cz, (cap[0] + cap[1]) / 2]);
    }
  }
}

/** A portal block for the raised ends in M ({ p, u, ends: [{ tr, e, p }] }): clear of every road, sidewalk and building, a mouth for each track; its footprint (box, to the tracks' ends) or null. */
function portal(net, M, trim) {
  const S = net.solid, R = net.raster, [len, over] = RAIL.portal, u = M.u, nrm = [-u[1], u[0]];
  const proj = (p) => p[0] * u[0] + p[1] * u[1], lat = (p) => p[0] * nrm[0] + p[1] * nrm[1];
  const W = RAIL.deck + 1.5, ls = M.ends.map((e) => lat(e.p)), l0 = Math.min(...ls) - W, l1 = Math.max(...ls) + W, a0 = Math.max(...M.ends.map((e) => proj(e.p)));
  const pt = (a, l) => [u[0] * a + nrm[0] * l, u[1] * a + nrm[1] * l];
  const clear = (b) => {
    for (let a = b - len; a <= b + 1e-6; a += 2) for (let l = l0; l <= l1 + 1e-6; l += 2) {
      const [x, z] = pt(a, l);
      if (R && R.any(x, z, 0.5, RBIT.ROAD | RBIT.SERVICE | RBIT.SIDEWALK | RBIT.BUILDING)) return false;
      let hit = false; net.segHash.forEachNear(x, z, 0.5, () => { hit = true; });
      if (hit) return false;
    }
    return true;
  };
  let back = null;
  for (let pull = 0; pull <= 30 && back === null; pull += 2) if (clear(a0 - pull)) back = a0 - pull;
  if (back === null) return null;
  const face = back - len, top = Math.max(...M.ends.map(({ tr, e }) => tr.T[e ? tr.T.length - 1 : 0])) + over;
  const [cx, cz] = pt(back - len / 2, (l0 + l1) / 2), gy = net.gh(cx, cz) - 0.3, ang = Math.atan2(u[1], u[0]);
  S.box(cx, gy, cz, len, top - gy, l1 - l0, ang, COL.deck);
  S.box(cx, top - 0.1, cz, len + 0.6, 0.7, l1 - l0 + 0.6, ang, COL.under); // the coping
  for (let a = back - len + 1; a < back; a += 2) for (let l = l0 + 1; l < l1; l += 2) { const [x, z] = pt(a, l); net.piers.push([x - 1.2, gy, x + 1.2, top, z - 1.2, z + 1.2]); }
  for (const { tr, e, p } of M.ends) {
    // the track stops at the block's back; its mouth on the face, framed
    const inside = proj(p) - back, c = trim.get(tr) || [0, 0];
    if (inside > 0) { c[e] = inside; trim.set(tr, c); }
    const y = tr.T[e ? tr.T.length - 1 : 0], l = lat(p), hw = 2.1, mh = 4.8;
    const f = (dl, dy, out) => { const [x, z] = pt(face - out, l + dl); return [x, y + dy, z]; };
    S.quadP(f(-hw, -0.2, 0.02), f(hw, -0.2, 0.02), f(hw, mh, 0.02), f(-hw, mh, 0.02), [-u[0], 0, -u[1]], COL.mouth);
    for (const [dl, sx, sy, y0] of [[-hw - 0.3, 0.6, mh + 0.2, -0.2], [hw + 0.3, 0.6, mh + 0.2, -0.2], [0, 2 * hw + 1.2, 0.6, mh]]) {
      const [x, z] = pt(face - 0.2, l + dl);
      S.box(x, y + y0, z, 0.4, sy, sx, ang, COL.deck);
    }
  }
  return { box: [pt(face, l0), pt(a0, l0), pt(a0, l1), pt(face, l1)], tracks: M.ends.length, pull: a0 - back };
}
