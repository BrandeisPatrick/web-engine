// Cuttings (docs/WORLD_STANDARD.md rule 2.1c). In a city that opts in (RoadNetwork `cut`, MapWorld `roads.cut`), a
// street whose bridge crosses a freeway stays level at street level and the freeway goes down under it: its surface
// CUT.depth below the street's and level from there along the whole main line, back to the ground at BRIDGE.grade
// only where the map's freeway meets a street or rises onto its own bridge, and down to the map's edge where it never
// does. The ramps follow it down from their street ends.
//
// planCut(net): the freeway's profile (a height per 5 m sample of every lowered way). cutSurface(net, plan): the
// ground opened over it, as a CutSurface (Terrain.js) the ground surface answers heights from: one floor from wall to
// wall under the carriageways and between them where they run closer than CUT.gap, as a lattice, and the outline (both
// worked out in PAGE m pages made only along the lowered ways: a freeway at an angle costs its length, not its box).
// cutMeshes(net, cut): the paved floor (a concrete apron), retaining walls and the parapet on their tops (concrete), the wall
// colliders (behind the face, within 0.15 m of it: lineBoxes), a street deck's slab and barriers at ground height and the
// colliders behind every street deck's barriers over the cutting (where the floor beside is more than BRIDGE.drop down;
// a deck less than 2 m over the floor has its barriers only, drawn here),
// and groundTiles() the open ground around it (MapWorld's flat ground mesh with the hole). With `net.cut === 'kit'` the
// walls and parapet are left to WallKit.js (placed from wallRuns()), so are a ground-height street deck's barriers, face
// and underside (`net.cutDecks`: where its barriers' colliders stand), and the concrete's downward faces over the
// cutting (raised decks' undersides) go to `net.cutConcrete` for it to draw in the kit's plain concrete. deckAt(): a
// deck over a point. pastEnd(seg, x, z): how far a point lies past a hashed road segment's ends (a road's paving stops
// at its last point; the hashes' round ends reach past it). outsideCut(cut, sink): a drape's sink that keeps only what
// lies outside the outline (MapWorld's land, ponds, parks, car parks and plazas: nothing draped inside the walls).
import { MinHeap, PagedRaster } from '../physics/spatial.js';
import { RBIT, prep } from './RoadNetwork.js';
import { profileAt } from './RoadMerges.js';
import { MedianFloor } from './MedianFloor.js';
import { clipConvex, sampleLevel } from './Terrain.js';
import { clamp, pointInPoly } from './geom.js';
import { BRIDGE, CUT } from './standard.js';

/** A freeway way of the map: motorway, its ramps, a trunk ramp, a one-way trunk the map calls an expressway (`ex`). */
export const isFreeway = (r) => /^motorway/.test(r.c) || r.c === 'trunk_link' || (r.c === 'trunk' && !!r.o && !!r.ex);

/** A freeway way that may go down into a cutting: the map's `up: 1` keeps one at the street's level or above it (a city's design). */
export const canLower = (r) => isFreeway(r) && !r.up;

/** [minX, minZ, maxX, maxZ] of a line's points, and whether (x, z) lies in such a box or within r of it. */
const boxOf = (P) => { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const [x, z] of P) { if (x < b[0]) b[0] = x; if (z < b[1]) b[1] = z; if (x > b[2]) b[2] = x; if (z > b[3]) b[3] = z; } return b; };
const inBox = (x, z, b, r) => x >= b[0] - r && x <= b[2] + r && z >= b[1] - r && z <= b[3] + r;

const STEP = 5;      // profile samples (m)
const MOUTH = 11;    // a way's own floor is written this far past where it comes up to the ground (m: STEP and a cell and a half each way)
const LOW = 0.02;    // a way is lowered where it runs this far below the ground
const GRADED = 0.6;  // on hills: a dip shallower than this is no cutting, the ground is graded down to the road (m)
const TILE = 100;    // the floor lattice's box is a whole number of these (m)
const PAGE = 128;    // the floor lattice's and the outline's pages (m): a quarter of the world raster's, on its grid
const BLOCK = 512;   // the outline's distances are worked out over blocks of pages this size (m), with a margin round each
const PIECE = 8;     // floor cells and wall pieces (m): the floor follows its lattice closely enough at this spacing
const STRAIGHT = 1;  // the outline's walls straightened to within this of the 1 m raster (m; its saw-tooth is 0.7)
const JOG = 1.5;     // a step in the outline joined into one line when that moves the wall out no more than this (m)

function subdiv(pts) {
  const out = [pts[0]], s = [0];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / STEP));
    for (let k = 1; k <= n; k++) { out.push(k === n ? b : [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); s.push(s[s.length - 1] + L / n); }
  }
  return { pts: out, s };
}

/**
 * The lowered freeway: which ways go down and how far. net.cutReq: [{ w, x, z, ext }] where a street's deck crosses
 * freeway way w (from the deck solve's probe). A building that spans a freeway (the map's min_height) is a crossing too.
 * -> { lowered: Map(way -> { R, pts, s, h }), short: [[x, z, metres]] (crossings left short of CUT.depth) }
 */
export function planCut(net) {
  const top = (x, z) => (net.surface ? net.surface.baseAt(x, z) : 0), g = BRIDGE.grade, D = CUT.depth;
  // the main line's own bridges stay up (also one the deck solve put on the ground, with nothing it saw under it)
  const F = net.roads.filter((R) => !R.bridge && !R.st.minor && canLower(R.src) && !(R.src.b && !R.st.link));
  const inF = new Set(F), idx = new Map(), N = [];
  const node = (p) => {
    const k = net.nodeKey(p);
    let i = idx.get(k);
    if (i === undefined) { i = N.length; idx.set(k, i); N.push({ x: p[0], z: p[1], top: top(p[0], p[1]), adj: [], pin: net.isWater(p[0], p[1]), main: false, floor: Infinity }); }
    return i;
  };
  const byWay = new Map();
  for (const R of F) {
    const { pts, s } = subdiv(R.pts);
    Object.assign(R, { cpts: pts, cs: s, cn: pts.map(node) });
    (byWay.get(R.src) || byWay.set(R.src, []).get(R.src)).push(R);
    R.cn.forEach((i, j) => {
      const [f, la, ra] = R.prof ? profileAt(R, s[j]) : [0, 0, 0]; // the paved half-width with a merge's lane and taper
      N[i].hw = Math.max(N[i].hw || 0, R.st.hw + Math.max(la, ra, 0) + Math.abs(f));
      if (!R.st.link) N[i].main = true;
      if (R.src.sharedRamp) N[i].sharedRamp = true;
      if (j) { const L = s[j] - s[j - 1]; N[i].adj.push([R.cn[j - 1], L]); N[R.cn[j - 1]].adj.push([i, L]); }
    });
  }
  // how much deeper than CUT.depth the freeway lies under a street that slopes over it: the street's deck is a straight
  // line across, lower at one edge of the freeway than over its middle ((ux, uz) along the street; ext along the freeway)
  const sag = (q, ux, uz, ext) => {
    const run = (dx, dz) => Math.abs(top(q.x + dx * 20, q.z + dz * 20) - top(q.x - dx * 20, q.z - dz * 20)) / 40;
    q.under = Math.min(1.6, Math.max(q.under || 0, run(ux, uz) * (q.hw + 2) + run(-uz, ux) * ext * 0.7));
  };
  // the freeway stays on the ground where it meets a street (a footpath aside) or its own bridge (a ramp's bridge may
  // come down into the cutting)
  for (const Q of net.roads) {
    if (inF.has(Q) || Q.st.minor || (Q.bridge && Q.st.link)) continue;
    for (const p of Q.bridge && Q.dpts ? Q.dpts : Q.pts) { const i = idx.get(net.nodeKey(p)); if (i !== undefined) N[i].pin = true; }
  }
  // a street over it on the ground: one that crosses it with no junction near is a crossing like a deck's (the street
  // is carried over the cutting on a deck, bridgeOver); one it joins or runs along holds it up
  const joins = new Map(); // a street's way -> where it joins the freeway: [x, z, node]
  for (const Q of net.roads) if (!inF.has(Q)) for (const p of Q.pts) { const i = idx.get(net.nodeKey(p)); if (i !== undefined) (joins.get(Q.src) || joins.set(Q.src, []).get(Q.src)).push([p[0], p[1], i]); }
  // the freeway runs on past both sides of the street (within 40 m along it from node i)
  const through = (i0, sg) => {
    const dx = sg.bx - sg.ax, dz = sg.bz - sg.az, M = Math.hypot(dx, dz) || 1, seen = new Map([[i0, 0]]), st = [i0];
    let l = false, r = false;
    while (st.length) {
      const i = st.pop(), u = ((N[i].x - sg.ax) * -dz + (N[i].z - sg.az) * dx) / M;
      if (u < -sg.hw) l = true; else if (u > sg.hw) r = true;
      for (const [j, L] of N[i].adj) { const d = seen.get(i) + L; if (d <= 40 && !(seen.get(j) <= d)) { seen.set(j, d); st.push(j); } }
    }
    return l && r;
  };
  // (a street the main line's own bridge crosses beside the node is under that viaduct, not over a cutting)
  const segDist = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z); };
  const viaduct = net.roads.filter((R) => R.src.b && !R.st.link && isFreeway(R.src)).map((R) => ({ pts: R.pts, st: R.st, box: boxOf(R.pts) }));
  const under = (q, sg) => viaduct.some((V) => inBox(q.x, q.z, V.box, V.st.hw + sg.hw) && V.pts.some((p, k) => k && segDist(q.x, q.z, V.pts[k - 1], p) < V.st.hw + sg.hw && segDist(p[0], p[1], [sg.ax, sg.az], [sg.bx, sg.bz]) < V.st.hw + sg.hw + 20));
  // (a street the map's bridge carries over this very way near here is over it, however shallow the angle they cross at)
  const carried = new Map();
  for (const q of net.cutReq || []) if (q.by && q.by.b) (carried.get(q.w) || carried.set(q.w, []).get(q.w)).push(q);
  if (net.footStreets) for (const R of F) { const own = new Set(R.cn); R.cn.forEach((i, j) => {
    const q = N[i], a = R.cpts[Math.max(0, j - 1)], b = R.cpts[Math.min(R.cpts.length - 1, j + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    // (a ramp beside a street it runs along or joins, and a main line a street joins, stays up until its cutting would
    // clear the street's paving)
    const side = R.st.hw + CUT.margin;
    net.footStreets.forEachNear(q.x, q.z, side, (sg, t, lat) => {
      if (isFreeway(sg.road.src) || under(q, sg)) return;
      const dx = sg.bx - sg.ax, dz = sg.bz - sg.az, sin = Math.abs((b[0] - a[0]) * dz - (b[1] - a[1]) * dx) / (L * (Math.hypot(dx, dz) || 1));
      if (sin < 0.5 && Math.abs(lat) <= sg.hw && carried.get(R.src)?.some((c) => c.by === sg.road.src && Math.hypot(c.x - q.x, c.z - q.z) < c.ext * 3)) return;
      const near = !!joins.get(sg.road.src)?.some(([x, z, k]) => own.has(k) && Math.hypot(x - q.x, z - q.z) < sg.hw + 20);
      if (Math.abs(lat) > sg.hw + ((sin < 0.5 && R.st.link) || near ? side : 0)) return;
      if (sin < 0.5 || near || !through(i, sg)) q.pin = true; else { const M = Math.hypot(dx, dz) || 1; sag(q, dx / M, dz / M, sg.hw); }
    });
  }); }
  // floors: a street's deck over the way (its width and a little more), a building standing over it
  for (const q of net.cutReq || []) for (const R of byWay.get(q.w) || []) {
    let best = Infinity, sq = 0;
    for (let j = 0; j + 1 < R.cpts.length; j++) {
      const a = R.cpts[j], b = R.cpts[j + 1], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((q.x - a[0]) * dx + (q.z - a[1]) * dz) / L2)), d = Math.hypot(a[0] + dx * t - q.x, a[1] + dz * t - q.z);
      if (d < best) { best = d; sq = R.cs[j] + t * (R.cs[j + 1] - R.cs[j]); }
    }
    R.cn.forEach((i, j) => { if (Math.abs(R.cs[j] - sq) <= q.ext) sag(N[i], q.ux, q.uz, q.ext); });
  }
  const spans = net.buildingsIn.filter((b) => b && b.mh > 0 && Array.isArray(b.p) && b.p.length > 2).map((b) => ({ p: b.p, box: boxOf(b.p) }));
  const sq = (x, z) => (Math.floor(x / 64) + 32768) * 65536 + Math.floor(z / 64) + 32768, over = new Map(); // (the buildings by the 64 m squares their boxes touch)
  for (const b of spans) for (let x = Math.floor(b.box[0] / 64); x <= Math.floor(b.box[2] / 64); x++) for (let z = Math.floor(b.box[1] / 64); z <= Math.floor(b.box[3] / 64); z++) { const k = sq(x * 64, z * 64), l = over.get(k); if (l) l.push(b); else over.set(k, [b]); }
  for (const n of N) if (over.get(sq(n.x, n.z))?.some((b) => inBox(n.x, n.z, b.box, 0) && pointInPoly(n.x, n.z, b.p))) n.under ||= 0;
  const n = N.length;
  // two ramps that meet, where their pavings overlap (one joining the other at a shallow angle), are one floor: an edge
  // between their samples as long as the way between them along the ramp, so neither runs deeper beside the other than
  // its grade along allows (one height square across both pavings)
  const meet = new Map(); // a node -> the ramps through it
  for (const R of F) if (R.st.link) for (const i of R.cn) (meet.get(i) || meet.set(i, []).get(i)).push(R);
  for (const W of meet.values()) for (const A of W) for (const B of W) if (A !== B) A.cn.forEach((i, k) => {
    const p = N[i]; if (p.main) return;
    const a = A.cpts[Math.max(0, k - 1)], b = A.cpts[Math.min(A.cpts.length - 1, k + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    for (let c = 0; c < B.cn.length; c++) {
      const j = B.cn[c], q = N[j], w = p.hw + q.hw, far = w + 1e-3;
      if (q.main || i === j || Math.abs(p.x - q.x) > far || Math.abs(p.z - q.z) > far) continue;
      if (Math.hypot(p.x - q.x, p.z - q.z) < w && !p.adj.some(([e]) => e === j)) { const L = Math.abs(((q.x - p.x) * (b[0] - a[0]) + (q.z - p.z) * (b[1] - a[1])) / l); p.adj.push([j, L]); q.adj.push([i, L]); }
    }
  });
  // edges at their way's grade: the main line BRIDGE.grade, a ramp CUT.rampGrade
  // Near a forced viaduct the distance between a crossing and the next bridge can be
  // too short for the normal grade. Reserve the steeper approach for the main line there.
  const spansUp = net.roads.filter((r) => r.src.keepDeck).map((r) => r.pts[0]);
  if (spansUp.length) for (const q of N) if (q.main && spansUp.some(([x, z]) => Math.hypot(q.x - x, q.z - z) < 2 * D / g)) q.approach = true;
  // A ramp and the main line share pavement through the gore. Hold the
  // approach to the ramp grade there too. The crossing can rise for clearance.
  const gr = (i, j) => {
    if (!N[i].main || !N[j].main) return CUT.rampGrade;
    if (!N[i].approach || !N[j].approach) return g;
    return N[i].sharedRamp && N[j].sharedRamp ? CUT.rampGrade : 0.088;
  };
  // (the edges flat, their climb gr L worked out once: the edges of node i are from[i] .. from[i + 1] - 1)
  const from = new Uint32Array(n + 1); N.forEach((q, i) => { from[i + 1] = from[i] + q.adj.length; });
  const to = new Uint32Array(from[n]), climb = new Float64Array(from[n]);
  N.forEach((q, i) => q.adj.forEach(([j, L], e) => { to[from[i] + e] = j; climb[from[i] + e] = gr(i, j) * L; }));
  const relax = (h, fixed, sign = 1) => { // sign 1, min-plus: h[j] <= h[i] + gr L; sign -1: h[j] >= h[i] - gr L
    const heap = new MinHeap();
    for (let i = 0; i < n; i++) if (Number.isFinite(h[i])) heap.push(sign * h[i], i);
    while (heap.size) {
      const i = heap.pop();
      if (heap.lastKey > sign * h[i] + 1e-9) continue;
      for (let e = from[i], e1 = from[i + 1]; e < e1; e++) { const j = to[e], c = h[i] + sign * climb[e]; if (sign * c < sign * h[j] - 1e-6 && !fixed(j)) { h[j] = c; heap.push(sign * c, j); } }
    }
  };
  const hilly = net.hilly;
  // on hills: the main line's paving a ramp's sample lies on or beside -> [the share of the ramp's paving on it, the two
  // main samples it is between, the place between them]
  const by = hilly ? N.map((q) => (q.main ? null : beside(N, q))) : null;
  if (hilly) layOut(N, by, relax);
  for (const q of N) if (q.under !== undefined) q.floor = q.top - D - (hilly ? q.under : 0);
  const Fh = Float64Array.from(N, (q) => Math.min(q.top, q.floor));
  relax(Fh, (j) => N[j].pin);
  // a main line or a ramp with a floor on it stays down along its whole length, and comes up at its grade only where
  // the map says it returns to the ground: where it meets a street or rises onto its own bridge (a pin); never between
  // floors (a ramp under two street decks does not hump between them)
  const down = new Uint8Array(n), st = [];
  N.forEach((q, i) => { if (q.floor < Infinity && !q.pin) { down[i] = 1; st.push(i); } });
  while (st.length) { const i = st.pop(); for (const [j] of N[i].adj) if (N[j].main === N[i].main && !N[j].pin && !down[j]) { down[j] = 1; st.push(j); } }
  const Dx = new Float64Array(n).fill(Infinity), heap = new MinHeap(); // the climb (m) from the nearest pin
  N.forEach((q, i) => { if (q.pin) { Dx[i] = 0; heap.push(0, i); } });
  while (heap.size) {
    const i = heap.pop();
    if (heap.lastKey > Dx[i]) continue;
    for (const [j, L] of N[i].adj) { const d = Dx[i] + gr(i, j) * L; if (down[j] && (N[j].main === N[i].main || N[i].pin) && d < Dx[j]) { Dx[j] = d; heap.push(d, j); } }
  }
  const H = Float64Array.from(N, (q, i) => (down[i] ? Math.min(Fh[i], q.top - Math.min(D, Dx[i])) : Fh[i]));
  // nothing climbs steeper than its grade: up from every pin (a street junction, a bridge's foot) at that grade
  const lo = Float64Array.from(N, (q) => (q.pin ? q.top : -Infinity));
  relax(lo, () => false, -1);
  // the ramps: level with the main line at full depth while their pavings overlap (the gore: no step and no floor
  // between two heights) and their grade allows it, then down from it at their grade to their street ends
  const deep = N.flatMap((q, i) => (q.main && H[i] <= q.top - D + 0.05 ? [i] : []));
  if (hilly) N.forEach((q, i) => { // (the height of the paving beside it, not of the lowest within reach: the two slope together)
    if (q.pin || !by[i]) return;
    const [w, a, b, t] = by[i], v = H[a] + (H[b] - H[a]) * t;
    if (Math.max(H[a], H[b]) <= Math.max(N[a].top, N[b].top) - 0.5 && v >= lo[i] - 0.05) H[i] = H[i] > v ? v : H[i] + (v - H[i]) * w;
  });
  else N.forEach((q, i) => { if (!q.main && !q.pin) for (const m of deep) if (H[m] >= lo[i] - 0.05 && Math.hypot(N[m].x - q.x, N[m].z - q.z) < q.hw + N[m].hw) H[i] = Math.min(H[i], H[m]); });
  relax(H, (j) => N[j].pin || N[j].main);
  // the envelope from the pins wins; a crossing it leaves short of its depth lifts the street's deck over it by the rest (the deck solve)
  const short = [];
  N.forEach((q, i) => {
    if (lo[i] <= H[i]) return;
    H[i] = lo[i];
    if (H[i] > q.floor + 0.05) short.push([q.x, q.z, H[i] - q.floor]);
    // A short climb to a viaduct leaves some clearance to the street above. Rounding
    // must not pull the pavement back down to an unreachable floor at a single sample.
    if (net.viaduct || spansUp.length) q.floor = Math.max(q.floor, H[i]);
  });
  // vertical curves (standard 2.4): along each chain of samples (a main line through the splits where its ramps
  // leave, a ramp from the main line to its street) a parabola CUT.curve m long where two grades meet, never steeper
  // than either (vertical), then moved back onto its held samples (what a chain before it set: the main line before
  // its ramps, a ramp's gore vertices that share the main line's height) over a curve's length; never above the
  // ground or a crossing's floor
  const T = CUT.curve, ends = new Map(), mid = new Set();
  for (const R of F) R.cn.forEach((i, j) => { if (j && j < R.cn.length - 1) mid.add(i); else (ends.get(i) || ends.set(i, []).get(i)).push(R); });
  const on = (i, R) => { const e = ends.get(i); return e.length === 2 && !mid.has(i) && !!e[0].st.link === !!e[1].st.link && !(R.st.link && N[i].main) ? e.find((Q) => Q !== R) : null; };
  const used = new Set(), chains = [];
  for (const R0 of F) {
    if (used.has(R0)) continue;
    const parts = [[R0, true]];
    used.add(R0);
    for (const after of [false, true]) for (;;) { // the ways the chain runs on into, before its start and after its end
      const [R, f] = after ? parts[parts.length - 1] : parts[0], i = f === after ? R.cn[R.cn.length - 1] : R.cn[0], Q = on(i, R);
      if (!Q || used.has(Q)) break;
      used.add(Q);
      if (after) parts.push([Q, Q.cn[0] === i]); else parts.unshift([Q, Q.cn[Q.cn.length - 1] === i]);
    }
    const idx = [], s = [];
    for (const [R, f] of parts) for (let k = idx.length ? 1 : 0, m = R.cn.length; k < m; k++) {
      const j = f ? k : m - 1 - k;
      s.push(idx.length ? s[s.length - 1] + Math.abs(R.cs[j] - R.cs[f ? j - 1 : j + 1]) : 0); idx.push(R.cn[j]);
    }
    chains.push({ idx, s, link: !!R0.st.link });
  }
  const done = new Uint8Array(n);
  for (const { idx, s, link } of chains.sort((a, b) => a.link - b.link || b.s[b.s.length - 1] - a.s[a.s.length - 1])) {
    // a ramp's paving over another ramp's (where two merge or run side by side) is held as planned: rounded alone, the
    // two would part in height under one paving
    const own = new Set(idx), tie = idx.map((i) => !N[i].main && N[i].adj.some(([j, L]) => !own.has(j) && !N[j].main && L < N[i].hw + N[j].hw));
    const m = idx.length, P = idx.map((i) => H[i]), A = vertical(s, P, T);
    // held: a pin, a sample an earlier chain set or tied to, an end at the ground (the cutting's mouth: no step to the road on)
    const held = idx.flatMap((i, k) => (N[i].pin || done[i] || tie[k] || ((k === 0 || k === m - 1) && H[i] >= N[i].top - 0.01) ? [k] : []));
    const r = (q, d) => (H[idx[q]] - A[q]) * Math.max(0, 1 - d / T); // the curve moved back onto held sample q, d m away
    let h = 0;
    idx.forEach((i, k) => {
      while (h + 1 < held.length && held[h + 1] <= k) h++;
      const a = held[h], b = held[Math.min(h + 1, held.length - 1)];
      const v = !held.length ? 0 : a === b || k <= a ? r(a, Math.abs(s[k] - s[a])) : s[b] - s[a] <= 2 * T ? r(a, 0) + ((r(b, 0) - r(a, 0)) * (s[k] - s[a])) / (s[b] - s[a]) : r(a, s[k] - s[a]) + r(b, s[b] - s[k]);
      if (!N[i].pin && !done[i] && !tie[k]) H[i] = Math.min(N[i].top, N[i].floor, A[k] + v);
    });
    // moved back onto a held sample the curve comes out steeper than the grade beside it: the way stays up instead,
    // reaching its depth further on as a real one does past its curve, and a ramp climbing to a held sample comes
    // down toward it (never below its plan): no piece steeper than its grade or than before
    for (const dir of [1, -1]) for (let k = dir > 0 ? 1 : m - 2; k >= 0 && k < m; k += dir) {
      const i = idx[k], j = idx[k - dir], ds = Math.abs(s[k] - s[k - dir]);
      if (N[i].pin || done[i] || tie[k]) continue;
      const g = Math.max(gr(i, j), Math.abs(P[k] - P[k - dir]) / ds);
      H[i] = Math.min(N[i].top, N[i].floor, Math.max(H[i], H[j] - g * ds), link ? Math.max(P[k], H[j] + g * ds) : Infinity);
    }
    // A short climb to a forced viaduct can clip the vertical curve at the last
    // sample held down by the street overhead. The Dobbs approach went from 1%
    // to 11% in one joint and bottomed the pickup. Round that joint, carrying
    // the curve down far enough to keep the deck clearance, then blend back
    // over two curve lengths on each side. Leave pins and shared heights alone.
    if (!link && spansUp.length) {
      let eased;
      for (let k = 1; k + 1 < m; k++) {
        const i = idx[k], q = N[i];
        if (!q.approach || q.pin || done[i] || !Number.isFinite(q.floor)) continue;
        const grade = (j) => Math.abs((H[idx[j]] - H[i]) / (s[j] - s[k]));
        if (Math.max(grade(k - 1), grade(k + 1)) <= BRIDGE.maxGrade) continue;
        eased ||= vertical(s, idx.map((j) => H[j]), T);
        const drop = eased[k] - q.floor;
        if (drop <= 0) continue;
        for (let j = 0; j < m; j++) {
          const p = idx[j], t = Math.abs(s[j] - s[k]) / (2 * T);
          if (t >= 1 || done[p] || N[p].pin) continue;
          const weight = 1 - t * t * (3 - 2 * t);
          H[p] = Math.min(N[p].top, N[p].floor, H[p] + weight * (eased[j] - drop - H[p]));
        }
      }
    }
    for (const i of idx) done[i] = 1;
  }
  if (hilly) { // a stretch that dips less than this needs no walls: the ground is graded down to it
    const seen = new Uint8Array(n);
    for (let i0 = 0; i0 < n; i0++) {
      if (seen[i0] || H[i0] >= N[i0].top - 1e-6) continue;
      const run = [i0]; let deep = 0;
      seen[i0] = 1;
      for (let k = 0; k < run.length; k++) { const i = run[k]; deep = Math.max(deep, N[i].top - H[i]); for (const [j] of N[i].adj) if (!seen[j] && H[j] < N[j].top - 1e-6) { seen[j] = 1; run.push(j); } }
      if (deep < GRADED) for (const i of run) N[i].top = H[i];
    }
  }
  const lowered = new Map(), laid = new Map();
  for (const R of F) {
    const h = R.cn.map((i) => Math.min(H[i], N[i].top)), t = R.cn.map((i) => N[i].top);
    if (hilly) laid.set(R.src, { s: R.cs, h: t });
    if (h.some((v, j) => v < t[j] - LOW)) lowered.set(R.src, { R, pts: R.cpts, s: R.cs, h, top: t });
  }
  return { lowered, short, laid };
}

/** Where a ramp's sample q lies against the main line: see planCut; null when their pavings are more than 4 m apart. */
function beside(N, q) {
  let best = null, d0 = Infinity;
  const at = (a, b) => (a + 32768) * 65536 + b + 32768;
  N.grid ||= (() => { const G = new Map(); N.forEach((m, i) => { if (m.main) { const k = at(Math.floor(m.x / 32), Math.floor(m.z / 32)), l = G.get(k); if (l) l.push(i); else G.set(k, [i]); } }); return G; })();
  for (let a = Math.floor(q.x / 32) - 1, e = a + 2; a <= e; a++) for (let b = Math.floor(q.z / 32) - 1, f = b + 2; b <= f; b++) for (const m of N.grid.get(at(a, b)) || []) for (const [j] of N[m].adj) {
    const A = N[m], B = N[j];
    if (!B.main) continue;
    const dx = B.x - A.x, dz = B.z - A.z, t = Math.max(0, Math.min(1, ((q.x - A.x) * dx + (q.z - A.z) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(A.x + dx * t - q.x, A.z + dz * t - q.z) - A.hw;
    if (d < d0) { d0 = d; best = [m, j, t]; }
  }
  if (!best || d0 > q.hw + 4) return null;
  return [Math.max(0, Math.min(1, (q.hw + 4 - d0) / (q.hw + 4))), ...best]; // (its centre on the main line's paving: 1)
}

/**
 * The ground along the freeways as they are laid out on hills (N[i].top): evened out along the road and nowhere steeper
 * than its grade, but for the places that meet a street (pins), which keep the ground's height, and those under one; a
 * ramp beside the main line (by) lies level with it. The ground is graded to it (RoadNetwork.groundProfiles), so a road
 * out of its cutting is level with the ground beside it to the millimetre.
 */
function layOut(N, by, relax) {
  const n = N.length;
  const h = Float64Array.from(N, (q) => q.top), t = h.slice();
  // the samples that move, each with its neighbours' weights and their sum: the same in every pass
  const free = [], from = [0], to = [], share = [], sum = [];
  N.forEach((q, i) => {
    if (q.pin || q.under !== undefined || q.adj.length < 2) return;
    let w = 0;
    for (const [j, L] of q.adj) if (!q.main || N[j].main) { const v = 1 / Math.max(1, L); to.push(j); share.push(v); w += v; }
    if (w > 0) { free.push(i); sum.push(w); from.push(to.length); }
  });
  for (let pass = 0; pass < 24; pass++) {
    for (let k = 0; k < free.length; k++) {
      let s = 0; for (let e = from[k]; e < from[k + 1]; e++) s += share[e] * h[to[e]];
      t[free[k]] = (h[free[k]] + s / sum[k]) / 2;
    }
    for (let k = 0; k < free.length; k++) h[free[k]] = t[free[k]];
    if (pass % 4 === 3) N.forEach((q, i) => { if (by[i] && !q.pin) { const [w, a, b, u] = by[i]; h[i] += (h[a] + (h[b] - h[a]) * u - h[i]) * w; } });
  }
  const any = () => false, held = (sign) => { const e = Float64Array.from(N, (q) => (q.pin ? q.top : sign * Infinity)); relax(e, any, sign); return e; };
  const most = held(1), least = held(-1), under = h.slice(), over = h.slice(); // (what the pins allow; the grade's two envelopes)
  relax(under, any, 1); relax(over, any, -1);
  N.forEach((q, i) => { if (!q.pin) q.top = Math.min(most[i], Math.max(least[i], (under[i] + over[i]) / 2)); });
}

/**
 * Profile P at positions s (level past both ends) averaged over T m: where two grades meet, a parabola T m long that is
 * never steeper than either; a steady grade stays where it is.
 */
function vertical(s, P, T) {
  const n = s.length, I = [0];
  for (let k = 1; k < n; k++) I.push(I[k - 1] + ((P[k] + P[k - 1]) / 2) * (s[k] - s[k - 1]));
  const at = (x) => { // the integral of P from s[0] to x
    if (x <= s[0]) return (x - s[0]) * P[0];
    if (x >= s[n - 1]) return I[n - 1] + (x - s[n - 1]) * P[n - 1];
    let a = 0, b = n - 1;
    while (b - a > 1) { const m = (a + b) >> 1; if (s[m] <= x) a = m; else b = m; }
    const t = x - s[a];
    return I[a] + (t * (2 * P[a] + ((P[b] - P[a]) * t) / (s[b] - s[a]))) / 2;
  };
  return s.map((x) => (at(x + T / 2) - at(x - T / 2)) / T);
}

/**
 * Chamfer distance (3-4) in cells from every cell where `src` is set (into `d`, nx * nz long), row k worked out over its
 * cells lo[k] .. hi[k] only; the cells outside those hold `far`. Exact up to a distance whose every path from a set cell
 * stays inside the rows' ranges.
 */
function distance(src, nx, nz, d, lo, hi, far) {
  d.fill(far);
  for (let k = 0; k < nz; k++) for (let j = k * nx + lo[k], e = k * nx + hi[k]; j <= e; j++) d[j] = src[j] ? 0 : 1e9;
  const f = Math.fround; // (l: the cell just written, as d holds it)
  for (let k = 0; k < nz; k++) for (let i = lo[k], e = hi[k], j = k * nx + i, l = i ? d[j - 1] : 1e9; i <= e; i++, j++) {
    let v = d[j];
    if (v) {
      if (i && l + 1 < v) v = l + 1;
      if (k) { const u = j - nx; if (d[u] + 1 < v) v = d[u] + 1; if (i && d[u - 1] + 1.414 < v) v = d[u - 1] + 1.414; if (i < nx - 1 && d[u + 1] + 1.414 < v) v = d[u + 1] + 1.414; }
      d[j] = v;
    }
    l = f(v);
  }
  for (let k = nz - 1; k >= 0; k--) for (let i = hi[k], e = lo[k], j = k * nx + i, l = i < nx - 1 ? d[j + 1] : 1e9; i >= e; i--, j--) {
    let v = d[j];
    if (v) {
      if (i < nx - 1 && l + 1 < v) v = l + 1;
      if (k < nz - 1) { const u = j + nx; if (d[u] + 1 < v) v = d[u] + 1; if (i < nx - 1 && d[u + 1] + 1.414 < v) v = d[u + 1] + 1.414; if (i && d[u - 1] + 1.414 < v) v = d[u - 1] + 1.414; }
      d[j] = v;
    }
    l = f(v);
  }
}

/** The cells of a block within `reach` rows and columns of a set one of `src`, as a range lo[k] .. hi[k] per row (empty: lo > hi). -> false when none is set. */
function nearRows(src, nx, nz, reach, lo, hi) {
  const n = nx * nz, four = new Uint32Array(src.buffer, 0, Math.ceil(n / 4)); // (src from its buffer's start; four cells a look: most of a block is empty)
  let any = false;
  lo.fill(nx, 0, nz); hi.fill(-1, 0, nz);
  for (let a = 0, k = 0; ; a = (k + 1) * nx) {
    while (a < n && !src[a]) { a++; if (!(a & 3)) { let q = a >> 2; while (q < four.length && !four[q]) q++; a = 4 * q; } }
    if (a >= n) break;
    k = Math.floor(a / nx);
    let b = k * nx + nx - 1;
    while (!src[b]) b--;
    any = true;
    a = Math.max(0, a - k * nx - reach); b = Math.min(nx - 1, b - k * nx + reach);
    for (let q = Math.max(0, k - reach), e = Math.min(nz - 1, k + reach); q <= e; q++) { if (a < lo[q]) lo[q] = a; if (b > hi[q]) hi[q] = b; }
  }
  return any;
}

/**
 * A closed raster outline (the floor on each edge's right) as straight walls: Douglas-Peucker to tol; a short step
 * between two lines running on nearly parallel (the outline widening by a metre or two) joined into one line; each
 * line moved out to the outermost raster point it covers (the cutting never narrows: a wall stands no nearer a paving
 * than the raster put it), near-parallel neighbours as far as each other, then in (up to JOG) to where no point of it
 * is not free(x, z), if a move clears it (a street beside it stays off it; a street across it is not cleared by any
 * move: it goes over on a deck; a lowered way's own paving is free, where a ramp climbs out to the ground); the lines
 * meeting where they cross.
 */
function straighten(P, tol, free) {
  const n = P.length, Q = P.concat([P[0]]);
  let far = 0, fd = 0; for (let i = 1; i < n; i++) { const d = Math.hypot(P[i][0] - P[0][0], P[i][1] - P[0][1]); if (d > fd) { fd = d; far = i; } }
  const keep = new Uint8Array(n + 1), st = [[0, far], [far, n]];
  keep[0] = keep[far] = 1;
  while (st.length) {
    const [a, b] = st.pop(); let m = -1, md = tol;
    const ax = Q[a][0], az = Q[a][1], dx = Q[b][0] - ax, dz = Q[b][1] - az, L = Math.hypot(dx, dz) || 1;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((Q[i][0] - ax) * dz - (Q[i][1] - az) * dx) / L; if (d > md) { md = d; m = i; } }
    if (m >= 0) { keep[m] = 1; st.push([a, m], [m, b]); }
  }
  let K = [...keep.keys()].filter((i) => keep[i] && i < n);
  const dir = (i, j) => { const L = Math.hypot(P[j][0] - P[i][0], P[j][1] - P[i][1]) || 1; return [(P[j][0] - P[i][0]) / L, (P[j][1] - P[i][1]) / L, L]; };
  const out = (i, j) => { // how far the raster runs outside the chord i -> j
    const [dx, dz] = dir(i, j); let off = 0;
    for (let k = i; ; k = (k + 1) % n) { off = Math.max(off, (P[k][1] - P[i][1]) * dx - (P[k][0] - P[i][0]) * dz); if (k === j) break; }
    return off;
  };
  for (let again = true; again;) {
    again = false;
    for (let j = 0, m = K.length; j < m && m > 4; j++) {
      const a = K[(j + m - 1) % m], b = K[j], c = K[(j + 1) % m], e = K[(j + 2) % m], p = dir(a, b), q = dir(c, e);
      if (dir(b, c)[2] < 4 && p[0] * q[0] + p[1] * q[1] > 0.9 && out(a, e) <= JOG) { K = K.filter((k) => k !== b && k !== c); again = true; break; }
    }
  }
  const lines = K.map((i, j) => { const k = K[(j + 1) % K.length], [dx, dz] = dir(i, k); return { a: P[i], b: P[k], d: [dx, dz], o: [-dz, dx], off: out(i, k) }; });
  const par = (p, q) => Math.abs(p.d[0] * q.d[1] - p.d[1] * q.d[0]) < 0.2;
  for (let again = true; again;) {
    again = false;
    lines.forEach((q, j) => { const p = lines[(j + lines.length - 1) % lines.length]; if (par(p, q) && Math.abs(p.off - q.off) > 1e-6) { p.off = q.off = Math.max(p.off, q.off); again = true; } });
  }
  for (const q of lines) { // never over a street, sidewalk or building beside the cutting (moved in instead, up to JOG;
    // not for a street that crosses it, which no move clears: it goes over on a deck)
    const L = Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]), clear = (t) => { for (let s = 0; s <= L; s += 1) if (!free(q.a[0] + q.d[0] * s + q.o[0] * t, q.a[1] + q.d[1] * s + q.o[1] * t)) return false; return true; };
    for (let t = q.off; t >= -JOG; t -= 0.25) if (clear(t)) { q.off = t; break; }
  }
  for (const q of lines) { q.a = [q.a[0] + q.o[0] * q.off, q.a[1] + q.o[1] * q.off]; q.b = [q.b[0] + q.o[0] * q.off, q.b[1] + q.o[1] * q.off]; }
  return lines.map((q, j) => {
    const p = lines[(j + lines.length - 1) % lines.length], cr = p.d[0] * q.d[1] - p.d[1] * q.d[0], mid = [(p.b[0] + q.a[0]) / 2, (p.b[1] + q.a[1]) / 2];
    if (Math.abs(cr) < 0.1) return mid;
    const t = ((q.a[0] - p.a[0]) * q.d[1] - (q.a[1] - p.a[1]) * q.d[0]) / cr, X = [p.a[0] + p.d[0] * t, p.a[1] + p.d[1] * t];
    return Math.hypot(X[0] - p.b[0], X[1] - p.b[1]) < 4 ? X : mid;
  });
}

/**
 * The ground opened over the plan's lowered ways -> CutSurface data ({ level, z, at, xa, xb }) plus rings (the
 * outline, world [x, z]) and boxes; null when nothing is lowered.
 */
export function cutSurface(net, plan) {
  const L = [...plan.lowered.values()];
  if (!L.length) return null;
  const top = (x, z) => (net.surface ? net.surface.topAt(x, z) : 0), C = CUT.cell, reach = CUT.gap / 2 + 6;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const l of L) for (const p of l.pts) { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); minZ = Math.min(minZ, p[1]); maxZ = Math.max(maxZ, p[1]); }
  // the box on a grid laid from net.cutAt (MapWorld: a point fixed in the bake frame), not from the world's origin: the
  // cells stay put when the map grows or the world is built round another place
  const [ax, az] = net.cutAt || [0, 0];
  const x0 = ax + Math.floor((minX - reach - 40 - ax) / TILE) * TILE, z0 = az + Math.floor((minZ - reach - 40 - az) / TILE) * TILE;
  const x1 = ax + Math.ceil((maxX + reach + 40 - ax) / TILE) * TILE, z1 = az + Math.ceil((maxZ + reach + 40 - az) / TILE) * TILE;
  // floor lattice: under a lowered way's paving its own height (a main carriageway's where a ramp's overlaps it, then
  // the nearer centre line's), between pavings the nearest paving's: a step between two roads at different heights
  // falls between them, never in a lane. Along a segment the height runs between its mitres, as the road is drawn,
  // so it goes on round a bend without a jump where two segments meet.
  // It and the outline's 1 m cells are paged (PagedRaster: PAGE m pages on the world raster's page grid, a page made
  // where something is written), so their memory follows the lowered ways, not their box (a freeway at 45 degrees)
  const R = net.raster, paged = (res, o) => new PagedRaster(x0, z0, x1 + (res > 1 ? res : 0), z1 + (res > 1 ? res : 0), res, { page: PAGE / res, keep: false, ...o,
    pi: R ? Math.round((x0 - R.minX + R.pi) / res) : 0, pk: R ? Math.round((z0 - R.minZ + R.pk) / res) : 0 });
  const h = paged(C, { type: Float32Array }), street = paged(C, { type: Float32Array }), key = paged(C, { type: Float32Array, init: Infinity }), nx = h.w, nz = h.h; // (cell i, k: point x0 + i C, z0 + k C)
  // the outline, 1 m cells: the paved width and CUT.margin of every lowered way where it runs below the ground
  const A = paged(1), V = paged(1), mx = A.w, mz = A.h; // V: a lowered way's paving, down or not (2: down, or near enough to be its mouth)
  // a row's cells ia .. ib of page column p on: fn(page's number, its column and row, first cell, last cell, the page's index of cell 0)
  const runs = (P, k, ia, ib, fn) => {
    const q = ((k + P.pk) / P.page) | 0, rk = k - P.cz[q];
    for (let i = ia; i <= ib;) { const p = ((i + P.pi) / P.page) | 0, e = Math.min(ib, P.cx[p] + P.sw[p] - 1); fn(q * P.pw + p, p, q, i, e, rk * P.sw[p] - P.cx[p]); i = e + 1; }
  };
  // the outline's cells of a box, fn(k, ia, ib) a row: of the half planes [[ex, ez, least], ...] from point p, only those where e . (cell - p) >= least (and a cell more)
  const each = (cx0, cz0, cx1, cz1, ox, oz, fn, p, planes) => {
    for (let k = Math.max(0, Math.floor(cz0 - oz)); k <= Math.min(mz - 1, Math.ceil(cz1 - oz)); k++) {
      let xa = cx0, xb = cx1;
      for (const [ex, ez, least] of planes) {
        const v = least - (oz + k - p[1]) * ez;
        if (ex > 1e-9) xa = Math.max(xa, p[0] + v / ex); else if (ex < -1e-9) xb = Math.min(xb, p[0] + v / ex); else if (v > 1e-6) xb = -Infinity;
      }
      if (xb < xa - 1) continue;
      fn(k, Math.max(0, Math.floor(xa - ox)), Math.min(mx - 1, Math.ceil(xb - ox)));
    }
  };
  // a lowered way's end no other road goes on from (the map's edge, a ramp cut short) stays open past it; one the
  // carriageway goes on from at the ground (out of the cutting) ends there
  const ends = new Map(), ek = (p) => net.nodeKey(p); // a lowered way's end -> [the roads through it, the last one counted]
  for (const l of L) for (const p of [l.pts[0], l.pts[l.pts.length - 1]]) ends.set(ek(p), [0, null]);
  for (const R of net.roads) if (!R.st.minor) for (const p of R.pts) { const e = ends.get(ek(p)); if (e && e[1] !== R) { e[0]++; e[1] = R; } }
  const open = (p) => ends.get(ek(p))[0] === 1;
  // which segment each lattice point takes its height from (own, with key), its two ends as below and the heights there
  // (SEG numbers): the heights are worked out once every segment has been tried, not each time a nearer one is found
  const own = paged(C, { type: Int32Array }), ways = [], SEG = 12;
  for (const l of L) {
    const R = l.R, hw = R.st.hw, P = prep(l.pts).m, M = P.map(([p, q]) => { const k = Math.hypot(p, q); return [q / k, -p / k]; }); // along the road, square to each mitre
    // (only where the way is below the ground and a segment on, a mouth: a ramp's piece at street level beside the main
    // line is not its floor)
    const deep = l.pts.slice(1).map((b, j) => Math.min(l.h[j] - l.top[j], l.h[j + 1] - l.top[j + 1]) < -LOW);
    // (a mouth's cells reach STEP past the last deep one, over any number of short segments: its own paving there is
    // written too, or the floor would be the next way's, a storey below)
    const near = deep.map((d, j) => d || deep.some((e, k) => e && Math.max(l.s[k] - l.s[j + 1], l.s[j] - l.s[k + 1]) < MOUTH));
    for (let j = 0; j + 1 < l.pts.length; j++) {
      const a = l.pts[j], b = l.pts[j + 1], ha = l.h[j], hb = l.h[j + 1], ta = l.top[j], tb = l.top[j + 1], dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
      if (len < 1e-3) continue;
      const [fa, la, ra] = R.prof ? profileAt(R, l.s[j]) : [0, 0, 0], [fb, lb, rb] = R.prof ? profileAt(R, l.s[j + 1]) : [0, 0, 0];
      // a point's place on the segment: u across it, sa and sb along it from the mitre at each end (the segment's slab is
      // where both are positive: its neighbours' slabs meet it on the mitre, no gap on a bend's outside), t between them
      const [ma, na] = M[j], [mb, nb] = M[j + 1], [px, pz] = a, [qx, qz] = b;
      const m = R.st.link ? CUT.shoulder : CUT.margin, w = hw + Math.max(la, ra, lb, rb, 0) + Math.max(Math.abs(fa), Math.abs(fb)) + m;
      const wide = deep[j] || deep[j - 1] || deep[j + 1];
      if (near[j]) {
        const id = ways.length / SEG, on = R.st.link ? -1e3 : -2e3, df = fb - fa, dl = lb - la, dr = rb - ra;
        ways.push(px, pz, ma, na, mb, nb, qx, qz, ha, hb, ta, tb);
        const ia = Math.max(0, Math.floor((Math.min(a[0], b[0]) - reach - x0) / C)), ib = Math.min(nx - 1, Math.ceil((Math.max(a[0], b[0]) + reach - x0) / C));
        for (let k = Math.max(0, Math.floor((Math.min(a[1], b[1]) - reach - z0) / C)), k1 = Math.min(nz - 1, Math.ceil((Math.max(a[1], b[1]) + reach - z0) / C)); k <= k1; k++) {
          const z = z0 + k * C, uz = (z - pz) * dx, za = (z - pz) * na, zb = (qz - z) * nb;
          runs(key, k, ia, ib, (page, p, q, i0, i1, o) => {
            let K = key.pages[page], O = own.pages[page];
            for (let i = i0; i <= i1; i++) {
              const x = x0 + i * C, sa = (x - px) * ma + za, sb = (qx - x) * mb + zb, past = sa < sb ? (sa < 0 ? -sa : 0) : sb < 0 ? -sb : 0, had = K ? K[o + i] : Infinity;
              if (past > 0 && past >= had) continue; // (no nearer than that: most of what lies before and after the segment)
              const u = ((x - px) * -dz + uz) / len, t = sa <= 0 ? 0 : sb <= 0 ? 1 : sa / (sa + sb);
              const f = fa + df * t, lo = f - hw - (la + dl * t), hi = f + hw + (ra + dr * t);
              const side = Math.max(lo - u, u - hi, 0), e = side && past ? Math.hypot(side, past) : side + past, v = e > 0 ? e : on + Math.abs(u - f);
              if ((!wide && e > C * 1.5) || !(v < had)) continue;
              if (!K) { K = key.pages[page] = key.make(p, q); O = own.pages[page] = own.make(p, q); }
              K[o + i] = v; O[o + i] = id;
            }
          });
        }
      }
      const cx = [a[0] + P[j][0] * w, a[0] - P[j][0] * w, b[0] + P[j + 1][0] * w, b[0] - P[j + 1][0] * w], cz = [a[1] + P[j][1] * w, a[1] - P[j][1] * w, b[1] + P[j + 1][1] * w, b[1] - P[j + 1][1] * w];
      const strip = [[-dz / len, dx / len, -w - 1], [dz / len, -dx / len, -w - 1], [ma, na, -w - m - 2], [-mb, -nb, -w - m - 2 - (b[0] - a[0]) * mb - (b[1] - a[1]) * nb]]; // (where a cell can count: across the paving and along it)
      const offA = -1 - (j === 0 && open(a)) * w, offB = -1 - (j === l.pts.length - 2 && open(b)) * w, endA = -1 - (j === 0) * m, endB = -1 - (j === l.pts.length - 2) * m, mouth = near[j];
      each(Math.min(...cx) - w, Math.min(...cz) - w, Math.max(...cx) + w, Math.max(...cz) + w, x0 + 0.5, z0 + 0.5, (k, ia, ib) => {
        const z = z0 + k + 0.5, uz = (z - pz) * dx, za = (z - pz) * na, zb = (qz - z) * nb;
        runs(A, k, ia, ib, (page, p, q, i0, i1, o) => {
          let PA = A.pages[page], PV = V.pages[page];
          for (let i = i0; i <= i1; i++) {
            const x = x0 + i + 0.5, sa = (x - px) * ma + za, sb = (qx - x) * mb + zb;
            const off = sa < offA || sb < offB; // (a cell on: a narrower way going on)
            // (past an end a road goes on from, its paving for the margin: the carriageway going on at the ground, the mouth's
            // corner no wall is moved in across)
            if (off && (sa < endA || sb < endB)) continue;
            const u = ((x - px) * -dz + uz) / len, t = sa <= 0 ? 0 : sb <= 0 ? 1 : sa / (sa + sb);
            const f = fa + (fb - fa) * t, lo = f - hw - (la + (lb - la) * t) - m, hi = f + hw + (ra + (rb - ra) * t) + m;
            if (!off && u >= lo && u <= hi && ha + (hb - ha) * t < ta + (tb - ta) * t - LOW) (PA || (PA = A.pages[page] = A.make(p, q)))[o + i] = 1;
            if (u >= lo + m - 1 && u <= hi - m + 1 && (mouth || !(PV && PV[o + i]))) (PV || (PV = V.pages[page] = V.make(p, q)))[o + i] = mouth ? 2 : 1; // (and a cell beside it: no wall moved in onto its edge)
          }
        });
      }, a, strip);
    }
  }
  // the lattice's heights from each point's segment; its other points: the ground's height (on a page, and as sampleLevel
  // reads a point on no page)
  const page = (P, j, fn) => { const p = j % P.pw, q = (j - p) / P.pw; return fn(P.cx[p], P.cz[q], P.sw[p], P.rows(q), p, q); };
  const Y = Float64Array.from(ways);
  key.pages.forEach((K, j) => K && page(key, j, (i0, k0, w, rows, p, q) => {
    const pg = h.pages[j] = h.make(p, q), S = street.pages[j] = street.make(p, q), O = own.pages[j];
    for (let r = 0, n = 0; r < rows; r++) for (let c = 0; c < w; c++, n++) {
      const x = x0 + (i0 + c) * C, z = z0 + (k0 + r) * C;
      if (K[n] === Infinity) { S[n] = pg[n] = top(x, z); continue; }
      const o = O[n] * SEG, sa = (x - Y[o]) * Y[o + 2] + (z - Y[o + 1]) * Y[o + 3], sb = (Y[o + 6] - x) * Y[o + 4] + (Y[o + 7] - z) * Y[o + 5], t = sa <= 0 ? 0 : sb <= 0 ? 1 : sa / (sa + sb);
      pg[n] = Y[o + 8] + (Y[o + 9] - Y[o + 8]) * t; S[n] = Y[o + 10] + (Y[o + 11] - Y[o + 10]) * t;
    }
  }));
  const level = { x0, z0, cell: C, nx, nz, h, x1, z1 }, over = { ...level, h: street }; // (street: the ground the road beside is laid out on)
  const below = (x, z) => { // sampleLevel(level) < sampleLevel(over) - LOW, the place on the lattice found once where it lies within a page
    const fx = (x - x0) / C, fz = (z - z0) / C, i = clamp(Math.floor(fx), 0, nx - 2), k = clamp(Math.floor(fz), 0, nz - 2), p = ((i + h.pi) / h.page) | 0, q = ((k + h.pk) / h.page) | 0;
    const w = h.sw[p], a = i - h.cx[p], b = k - h.cz[q], P = h.pages[q * h.pw + p], S = street.pages[q * h.pw + p];
    if (!P || a + 1 >= w || b + 1 >= h.rows(q)) return sampleLevel(level, x, z, top) < sampleLevel(over, x, z, top) - LOW;
    const tx = clamp(fx - i, 0, 1), tz = clamp(fz - k, 0, 1), o = b * w + a, on = (H) => (tx >= tz ? H[o] + (H[o + 1] - H[o]) * tx + (H[o + w + 1] - H[o + 1]) * tz : H[o] + (H[o + w + 1] - H[o + w]) * tx + (H[o + w] - H[o]) * tz);
    return on(P) < on(S) - LOW;
  };
  // one floor between carriageways closer than CUT.gap (a closing of the outline), not over a street, a sidewalk or a
  // building beside them; nowhere the floor would not be below the ground. Block by block (B by B pages, the blocks with
  // a page with a way on it or beside it), the distances (distance()) over the block and H cells round it: exact up to
  // r there, which is all that is read
  const r = CUT.gap / 2, H = 2 * r + 2, B = BLOCK / PAGE, block = RBIT.ROAD | RBIT.SERVICE | RBIT.SIDEWALK | RBIT.BUILDING, M = paged(1), blocks = new Set();
  A.pages.forEach((pg, j) => (pg || V.pages[j]) && page(A, j, (i0, k0, w, n, p, q) => {
    for (let b = Math.max(0, q - 1); b <= Math.min(A.ph - 1, q + 1); b++) for (let c = Math.max(0, p - 1); c <= Math.min(A.pw - 1, p + 1); c++) blocks.add(Math.floor(b / B) * A.pw + Math.floor(c / B));
  }));
  // a mouth: a lowered way's own paving is open for a profile step (STEP) past where it goes below the ground, its floor
  // there the ground's height, so the road's straight pieces over the edge stay over the floor, never under the open
  // ground (bridgeOver carries no street over it: nothing is below the ground there)
  // (the distances matter up to r, and STEP: worked out within that of the block's paved cells)
  const N = (BLOCK + 2 * H) ** 2, buf = [new Uint8Array(N), new Uint8Array(N), new Uint8Array(N), new Float32Array(N), new Float32Array(N)]; // (one set for every block)
  const near = Math.ceil(Math.max(r, STEP)) + 1, lo = new Int32Array(BLOCK + 2 * H), hi = new Int32Array(BLOCK + 2 * H);
  for (const j of blocks) {
    const c = (j % A.pw) * B, b = Math.floor(j / A.pw) * B, i0 = A.cx[c], k0 = A.cz[b], i1 = c + B < A.pw ? A.cx[c + B] : mx, k1 = b + B < A.ph ? A.cz[b + B] : mz;
    const wi = Math.max(0, i0 - H), wk = Math.max(0, k0 - H), ww = Math.min(mx, i1 + H) - wi, wh = Math.min(mz, k1 + H) - wk, n = ww * wh;
    const [a, pave, out, d1, d2] = buf.map((t) => t.subarray(0, n)); // out: not within r of a way's cell (the closing's outside)
    A.rect(wi, wk, ww, wh, a);
    if (!nearRows(a, ww, wh, near, lo, hi)) continue;
    V.rect(wi, wk, ww, wh, pave); distance(a, ww, wh, d1, lo, hi, 1e9);
    out.fill(1);
    for (let k = 0; k < wh; k++) for (let q = k * ww + lo[k], e = k * ww + hi[k]; q <= e; q++) out[q] = d1[q] > r ? 1 : 0;
    distance(out, ww, wh, d2, lo, hi, 0);
    for (let k = k0; k < k1; k++) for (let i = Math.max(i0, wi + lo[k - wk]), e = Math.min(i1 - 1, wi + hi[k - wk]); i <= e; i++) {
      const q = (k - wk) * ww + i - wi, x = x0 + i + 0.5, z = z0 + k + 0.5, mouth = !a[q] && pave[q] > 1 && d1[q] <= STEP;
      if ((a[q] || mouth || (d2[q] > r && !(R && R.get(x, z) & block))) && (mouth || below(x, z))) M.set(i, k, 1);
    }
  }
  // no specks of either kind (a cell or two of floor, a pillar of ground): a part of fewer than `min` cells changes kind,
  // but ground that touches the box's edge. A part is followed until it is known to be large: `min` cells, a cell of a
  // part found large before (seen 1), or the ground off M's pages (all of it one part)
  const fill = (v, min) => {
    const seen = paged(1), comp = [];
    M.pages.forEach((pg, j) => pg && page(M, j, (i0, k0, w, rows) => {
      let S = seen.pages[j]; // (seen: M's pages)
      for (let r = 0, n0 = 0; r < rows; r++) for (let c0 = 0; c0 < w; c0++, n0++) {
        if (pg[n0] !== v || (S && S[n0])) continue;
        if (S && ((c0 > 0 && pg[n0 - 1] === v && S[n0 - 1] === 1) || (r > 0 && pg[n0 - w] === v && S[n0 - w] === 1))) { S[n0] = 1; continue; } // (beside a cell of a large part)
        const i = i0 + c0, k = k0 + r;
        comp.length = 0; comp.push(i, k); seen.set(i, k, 2);
        let big = false, edge = false;
        for (let c = 0; c < comp.length && !big; c += 2) {
          const ci = comp[c], ck = comp[c + 1];
          if (ci === 0 || ck === 0 || ci === mx - 1 || ck === mz - 1) edge = true;
          for (let d = 0; d < 4; d++) { // the four neighbours, left, right, up, down (no arrays: millions of cells)
            const pi = ci + (d === 0 ? -1 : d === 1 ? 1 : 0), pk = ck + (d === 2 ? -1 : d === 3 ? 1 : 0);
            if (pi < 0 || pk < 0 || pi >= mx || pk >= mz) continue;
            const mv = M.cell(pi, pk, -1), s = seen.cell(pi, pk);
            if (mv === -1) big = big || v === 0;
            else if (mv === v && s === 1) big = true;
            else if (mv === v && !s) { seen.set(pi, pk, 2); comp.push(pi, pk); }
          }
          if (comp.length >= 2 * min) big = true;
        }
        for (let c = 0; c < comp.length; c += 2) seen.set(comp[c], comp[c + 1], 1);
        S = seen.pages[j];
        if (!big && !(v === 0 && edge)) for (let c = 0; c < comp.length; c += 2) M.set(comp[c], comp[c + 1], 1 - v);
      }
    }));
  };
  fill(1, 40); fill(0, 40);
  // the outline: cell edges with the floor on their right, joined into rings, simplified (row by row over the box)
  const out = new Map(), vk = (i, k) => k * (mx + 1) + i, at = (i, k) => (i >= 0 && k >= 0 && i < mx && k < mz ? M.cell(i, k) : 0);
  const edge = (a, b) => { const l = out.get(a); if (l) l.push(b); else out.set(a, [b]); };
  for (let k = 0; k < mz; k++) for (let p = 0, q = ((k + M.pk) / M.page) | 0; p < M.pw; p++) {
    const pg = M.pages[q * M.pw + p], c = M.cx[p], o = (k - M.cz[q]) * M.sw[p] - c;
    if (!pg) continue;
    const w = M.sw[p], up = k > M.cz[q], down = k + 1 < M.cz[q] + M.rows(q); // (a neighbour on the page read from it)
    for (let i = c, j = o + c; i < c + w; i++, j++) {
      if (!pg[j]) continue;
      if (!(up ? pg[j - w] : at(i, k - 1))) edge(vk(i + 1, k), vk(i, k));
      if (!(down ? pg[j + w] : at(i, k + 1))) edge(vk(i, k + 1), vk(i + 1, k + 1));
      if (!(i > c ? pg[j - 1] : at(i - 1, k))) edge(vk(i, k), vk(i, k + 1));
      if (!(i + 1 < c + w ? pg[j + 1] : at(i + 1, k))) edge(vk(i + 1, k + 1), vk(i + 1, k));
    }
  }
  const xy = (v) => [v % (mx + 1), Math.floor(v / (mx + 1))], rings = [];
  for (const [s0] of out) {
    while (out.get(s0) && out.get(s0).length) {
      const loop = [s0]; let prev = null, cur = s0;
      for (;;) {
        const l = out.get(cur); if (!l || !l.length) break;
        let pick = 0;
        if (l.length > 1 && prev !== null) { // at a corner two cells touch: turn the same way every time (rings stay simple)
          const [px, pz] = xy(prev), [cx, cz] = xy(cur), ix = cx - px, iz = cz - pz;
          pick = l.findIndex((nb) => { const [bx, bz] = xy(nb); return ix * (bz - cz) - iz * (bx - cx) > 0; });
          if (pick < 0) pick = 0;
        }
        const nb = l.splice(pick, 1)[0];
        prev = cur; cur = nb;
        if (cur === s0) break;
        loop.push(cur);
      }
      if (loop.length < 4) continue;
      const ring = straighten(loop.map((v) => { const [i, k] = xy(v); return [x0 + i, z0 + k]; }), STRAIGHT, (x, z) => M.get(x, z) || V.get(x, z) || !(R && R.get(x, z) & block));
      if (ring.length >= 3) rings.push(ring);
    }
  }
  // bands: every ring vertex's z; per band the x of each edge crossing it at its top and bottom, sorted
  const E = [];
  for (const ring of rings) for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    if (a[1] !== b[1]) E.push(a[1] < b[1] ? [a[0], a[1], b[0], b[1]] : [b[0], b[1], a[0], a[1]]);
  }
  const zs = [...new Set(rings.flat().map((p) => p[1]))].sort((p, q) => p - q);
  E.sort((p, q) => p[1] - q[1]);
  const xa = [], xb = [], start = [0];
  let act = [], e = 0;
  for (let k = 0; k + 1 < zs.length; k++) {
    const za = zs[k], zb = zs[k + 1];
    while (e < E.length && E[e][1] <= za) act.push(E[e++]);
    act = act.filter((s) => s[3] > za);
    const row = act.filter((s) => s[3] >= zb).map((s) => { const xA = s[0] + (s[2] - s[0]) * (za - s[1]) / (s[3] - s[1]), xB = s[0] + (s[2] - s[0]) * (zb - s[1]) / (s[3] - s[1]); return [xA, xB]; });
    row.sort((p, q) => p[0] + p[1] - q[0] - q[1]);
    for (const [p, q] of row) { xa.push(p); xb.push(q); }
    start.push(xa.length);
  }
  plan.below = below; plan.street = street;
  return { level, z: Float64Array.from(zs), at: Int32Array.from(start), xa: Float64Array.from(xa), xb: Float64Array.from(xb), rings };
}

/**
 * On hills the ground beside a road coming up out of its cutting is graded only once every road is known (after
 * GroundSurface.applyCorridors): bring the floor to it there, all the way at the mouth and less with depth down to
 * GRADED, so no step is left where the two meet.
 */
export function settleFloor(net) {
  const { surface, cutPlan } = net, S = cutPlan?.street;
  if (!S) return;
  cutPlan.street = cutPlan.below = null;
  if (!surface.cut || !cutPlan.laid.size) return;
  const { x0, z0, cell, h } = surface.cut.level;
  h.pages.forEach((pg, j) => {
    if (!pg) return;
    const p = j % h.pw, q = (j - p) / h.pw, i0 = h.cx[p], k0 = h.cz[q], w = h.sw[p], T = S.pages[j];
    for (let n = 0; n < pg.length; n++) {
      const t = 1 - (T[n] - pg[n]) / GRADED;
      if (t > 0) pg[n] += (surface.topAt(x0 + (i0 + n % w) * cell, z0 + (k0 + Math.floor(n / w)) * cell) - T[n]) * Math.min(1, t);
    }
  });
}

/**
 * The lattice's bank between two carriageways over a metre apart in height starts up to a cell inside the paving where they
 * run closer than two cells: there the paving keeps its own height to its edge (CutSurface.lines), the bank rising past it.
 */
export function evenPaving(net) {
  const { surface, cutPlan: plan } = net, cut = surface.cut, M = new MedianFloor(), IN = 1.5, D = 2, G = 16, near = new Map(), ways = [];
  if (!cut) return;
  for (const { R, pts, s } of plan.lowered.values()) { // every D m of a way: its place, direction and paved edges
    const S = [], hw = R.st.hw, L = s[s.length - 1], n = Math.max(1, Math.round(L / D));
    for (let i = 0, j = 0; i <= n; i++) {
      const c = (L * i) / n; while (j + 2 < s.length && s[j + 1] < c) j++;
      const a = pts[j], b = pts[j + 1], l = s[j + 1] - s[j] || 1, t = (c - s[j]) / l, [f, eL, eR] = R.prof ? profileAt(R, c, i ? -1 : 1) : [0, 0, 0];
      const q = { S, x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l, lo: f - hw - eL, hi: f + hw + eR }, k = `${Math.floor(q.x / G)},${Math.floor(q.z / G)}`, g = near.get(k);
      S.push(q); if (g) g.push(q); else near.set(k, [q]);
    }
    ways.push(S);
  }
  const other = (S, x, z) => { // on another way's paving
    const i = Math.floor(x / G), k = Math.floor(z / G);
    for (let a = i - 2; a <= i + 2; a++) for (let b = k - 2; b <= k + 2; b++) for (const q of near.get(`${a},${b}`) || []) {
      const u = (z - q.z) * q.dx - (x - q.x) * q.dz;
      if (q.S !== S && Math.abs((x - q.x) * q.dx + (z - q.z) * q.dz) <= D && u > q.lo && u < q.hi) return true;
    }
    return false;
  };
  for (const S of ways) for (const side of [-1, 1]) {
    const n = S.length - 1, at = (q, u) => { const v = side > 0 ? q.hi + u : q.lo - u; return [q.x - q.dz * v, q.z + q.dx * v]; };
    const y = S.map((q) => cut.floorAt(...at(q, -2 * IN)));
    const off = S.map((q, i) => cut.inside(...at(q, -IN)) && Math.abs(cut.floorAt(...at(q, 3)) - y[i]) > 1 && Math.max(Math.abs(cut.floorAt(...at(q, -0.5)) - y[i]), Math.abs(cut.floorAt(...at(q, -1)) - y[i])) > LOW && ![-2 * IN, -IN, 0, 1.5].some((u) => other(S, ...at(q, u)))); // (not where another's paving begins at once: a gore)
    const use = S.map((q, i) => (off[i - 2] || off[i - 1] || off[i] || off[i + 1] || off[i + 2]) && cut.inside(...at(q, -IN)) && !other(S, ...at(q, 0)));
    for (let i = 0; i <= n; i++) if (use[i]) {
      const i0 = i; while (i < n && use[i + 1]) i++;
      const F = []; for (let k = i0; k <= i; k++) { const q = S[k]; F.push([...at(q, -IN), q.dz * side, -q.dx * side, y[k], y[k], IN, (k === i0 && i0) || (k === i && i < n) ? 0 : 1]); } // (at a way's end the next one goes on)
      M.add(F, 0.05);
    }
  }
  if (M.n) (cut.lines ||= []).push(M);
}

/**
 * Every drivable road over the cutting that is not lowered is carried across on a deck: its map way is cut into
 * pieces at CUT.over m past the cutting's edge, those over it tagged bridge (the deck solve sets them at the road's
 * ground height and lifts them where a crossing is short). -> the new input list, or null when nothing crosses.
 */
export function bridgeOver(net, cut, plan) {
  const pieces = new Map(), open = (x, z) => cut.inside(x, z) && plan.below(x, z); // (not a mouth at the ground's height)
  for (const R of net.roads) {
    const r = R.src;
    if (R.bridge || R.st.minor || R.filler || canLower(r) || pieces.has(r)) continue;
    const P = r.p, hw = R.st.hw, over = [];
    if (P.every((b, i) => !i || cut.clear(Math.min(P[i - 1][0], b[0]) - hw, Math.min(P[i - 1][1], b[1]) - hw, Math.max(P[i - 1][0], b[0]) + hw, Math.max(P[i - 1][1], b[1]) + hw))) continue; // (nowhere near it: most roads)
    const [bx0, bz0, bx1, bz1] = boxOf(P), short = plan.short.filter(([x, z]) => inBox(x, z, [bx0, bz0, bx1, bz1], hw + 4)); // (the short crossings near it)
    let s0 = 0, lift = 0;
    for (let i = 0; i + 1 < P.length; i++) {
      const a = P[i], b = P[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / (L || 1), nz = (b[0] - a[0]) / (L || 1);
      for (let k = 0, m = Math.max(1, Math.ceil(L)); k <= m; k++) {
        const x = a[0] + (b[0] - a[0]) * k / m, z = a[1] + (b[1] - a[1]) * k / m;
        if (open(x, z) || open(x + nx * hw, z + nz * hw) || open(x - nx * hw, z - nz * hw)) over.push(s0 + L * k / m);
        for (const [qx, qz, dm] of short) if (dm > lift && Math.hypot(qx - x, qz - z) < hw + 3) lift = dm;
      }
      s0 += L;
    }
    if (!over.length) continue;
    // runs over the cutting, reaching CUT.over past it, and as far again as a deck lifted over a short crossing needs
    // to come down at the grade (to the way's end when that is nearer)
    const e = CUT.over + lift / BRIDGE.grade, runs = [];
    for (const s of over) { const l = runs[runs.length - 1]; if (l && s - l[1] <= 2 * e + 1) l[1] = s; else runs.push([s, s]); }
    const at = [0];
    for (const [u, v] of runs) at.push(u - e < 2 ? 0 : u - e, v + e > s0 - 2 ? s0 : v + e);
    at.push(s0);
    pieces.set(r, split(r, at));
  }
  return pieces.size ? net.input.flatMap((r) => pieces.get(r) || [r]) : null;
}

/** Way r cut at arc lengths at = [0, a1, b1, a2, b2, ..., L]: pieces [0, a1] ground, [a1, b1] deck, ... */
function split(r, at) {
  const P = r.p, xs = new Set(r.x || []), out = [];
  const cum = [0];
  for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  at = at.map((s) => cum.find((c) => Math.abs(c - s) < 0.5) ?? s); // a cut within 0.5 m of a vertex is at it (no stub segment)
  const pointAt = (s) => {
    let i = 0; while (i + 2 < P.length && cum[i + 1] < s) i++;
    const t = (s - cum[i]) / ((cum[i + 1] - cum[i]) || 1);
    return [P[i][0] + (P[i + 1][0] - P[i][0]) * t, P[i][1] + (P[i + 1][1] - P[i][1]) * t];
  };
  for (let k = 0; k + 1 < at.length; k++) {
    const a = at[k], b = at[k + 1];
    if (b - a < 0.5) continue;
    const p = [], x = [];
    const end = (s) => { const i = cum.findIndex((c) => Math.abs(c - s) < 1e-6); if (i >= 0) { if (xs.has(i)) x.push(p.length); p.push(P[i]); } else p.push(pointAt(s)); };
    end(a);
    for (let i = 0; i < P.length; i++) if (cum[i] > a + 1e-6 && cum[i] < b - 1e-6) { if (xs.has(i)) x.push(p.length); p.push(P[i]); }
    end(b);
    const deck = k % 2 === 1, q = { ...r, p, x, b: deck ? 1 : 0 };
    if (!deck) q.ly = 0;
    delete q.g;
    out.push(q);
  }
  return out;
}

/** The unit normal of outline edge a -> b, pointing into the cutting. */
function inward(cut, a, b) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L;
  return cut.inside((a[0] + b[0]) / 2 + nx * 0.3, (a[1] + b[1]) / 2 + nz * 0.3) ? [nx, nz] : [-nx, -nz];
}

/**
 * The retaining walls as runs (what a wall kit places along): each run a polyline of [x, z, foot, top, nx, nz] in
 * PIECE m steps along the outline, foot the floor's height, top the ground's, (nx, nz) the face's normal into the
 * cutting for the step that starts there; a run ends where the wall is lower than 3 cm.
 */
export function wallRuns(cut, top) {
  const runs = [];
  for (const ring of cut.data.rings) {
    let run = null;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 1e-6) continue;
      const [nx, nz] = inward(cut, a, b), n = Math.max(1, Math.ceil(L / PIECE));
      const pt = (k) => { const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n; return [x, z, cut.floorAt(x, z), top(x, z), nx, nz]; };
      for (let k = 0; k < n; k++) {
        const p = pt(k), q = pt(k + 1);
        if (p[3] - p[2] < 0.03 && q[3] - q[2] < 0.03) { if (run) runs.push(run); run = null; continue; }
        if (!run) run = [p]; else run[run.length - 1] = p; // the step's own normal
        run.push(q);
      }
    }
    if (run) runs.push(run);
  }
  return runs;
}

/** A street's deck at street level over (x, z) (a ramp-foot zone of a deck is kept in segHash); top: the ground's height. */
export function deckAt(net, top, x, z) {
  let on = false;
  const f = (all) => (sg, t, lat) => { if ((all || sg.zone) && Math.abs(lat) <= sg.hw + 1.5 && Math.abs(sg.ha + (sg.hb - sg.ha) * t - top(x, z)) < 2) on = true; };
  net.deckHash.forEachNear(x, z, 1.5, f(true));
  net.segHash.forEachNear(x, z, 1.5, f(false));
  return on;
}

/**
 * A piece of an interstate's apron (FreewayBeds.js): its joints run along the nearest carriageway, it dips under a bed and
 * is left out well inside one, it meets a wall's foot, and where the floor bends (the bank between a carriageway and a ramp at another height) it is cut finer,
 * so no gap opens to the shoulder beside it. An edge gets its points by its own two ends alone: neighbours meet. A median
 * on a footing (beds.median) cuts it in two halves, each at its own height up to that line.
 */
function bentPiece(RB, cut, beds, n, X, Z) {
  const J = beds.apron(X(0), Z(0), X(n >> 1), Z(n >> 1)), at = new Map(), M = beds.median;
  let half = 0; // (the side of the median's line: +1, -1; 0 no line here)
  const y = (x, z) => beds.level(x, z, half); // (the floor, level up to the foot of a wall on it)
  const vert = (p, small) => { // (small: only a small triangle dips, a large one would tilt under the paving beside the bed)
    const k = `${p[0]},${p[1]},${small},${half}`; let id = at.get(k);
    if (id === undefined) { const [ac, s, wall] = J(p[0], p[1]); at.set(k, (id = RB.v(p[0], p[2] + beds.sink(p[0], p[1], wall, small), p[1], ac, s, 0, wall, 0, 0, -1, -1e5, 0, 1e5, 0, [0, 1, 0]))); }
    return id;
  };
  const OFF = 0.035;
  const between = (p, q, out) => { // the points an edge gets between its ends, in order
    if (p[0] > q[0] || (p[0] === q[0] && p[1] > q[1])) { const r = []; between(q, p, r); for (let i = r.length; i-- > 0;) out.push(r[i]); return; }
    if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 1.2) return;
    const on = (t) => y(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t), off = (t) => Math.abs(on(t) - p[2] - (q[2] - p[2]) * t);
    if (!(off(0.5) > OFF || off(0.25) > OFF || off(0.75) > OFF)) return;
    const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, on(0.5)]; between(p, m, out); out.push(m); between(m, q, out);
  };
  const rim = (p, q) => { // on the cutting's outline: straight, as the wall's foot over it is
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = -(q[1] - p[1]) / l * 0.06, nz = (q[0] - p[0]) / l * 0.06, x = (p[0] + q[0]) / 2, z = (p[1] + q[1]) / 2;
    return !cut.inside(x + nx, z + nz) || !cut.inside(x - nx, z - nz);
  };
  const tri = (a, b, c) => {
    const w = Math.max(a[0], b[0], c[0]) - Math.min(a[0], b[0], c[0]) < 2.5 && Math.max(a[1], b[1], c[1]) - Math.min(a[1], b[1], c[1]) < 2.5;
    const d = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]);
    if (Math.abs(d) < 1e-7 || beds.covers(a, b, c)) return;
    if (d > 0) RB.idx.push(vert(a, w), vert(b, w), vert(c, w)); else RB.idx.push(vert(a, w), vert(c, w), vert(b, w));
  };
  const fill = (P) => { // a convex piece with its outline's points
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, cx = 0, cz = 0;
    for (const q of P) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); cx += q[0] / P.length; cz += q[1] / P.length; }
    const c = [cx, cz, y(cx, cz)], ax = x1 - x0 > z1 - z0 ? 0 : 1, at0 = ax ? (z0 + z1) / 2 : (x0 + x1) / 2;
    let bent = false; for (const q of P) if (Math.abs(y((q[0] + cx) / 2, (q[1] + cz) / 2) - (q[2] + c[2]) / 2) > OFF) { bent = true; break; }
    if (!bent || Math.max(x1 - x0, z1 - z0) < 1.6) {
      if (P.length === 3) { tri(P[0], P[1], P[2]); return; }
      let k = -1; // a corner every other point can be reached from (flat pieces only: no middle point needed)
      if (!bent) for (let i = 0; i < P.length && k < 0; i++) {
        k = i; for (let j = 1; j + 1 < P.length; j++) { const a = P[i], b = P[(i + j) % P.length], e = P[(i + j + 1) % P.length], d = (b[1] - a[1]) * (e[0] - a[0]) - (b[0] - a[0]) * (e[1] - a[1]); if (Math.abs(d) < 0.02 || Math.abs(y((b[0] + a[0]) / 2, (b[1] + a[1]) / 2) - (a[2] + b[2]) / 2) > OFF) { k = -1; break; } }
      }
      if (k >= 0) for (let j = 1; j + 1 < P.length; j++) tri(P[k], P[(k + j) % P.length], P[(k + j + 1) % P.length]);
      else for (let i = 0; i < P.length; i++) tri(c, P[i], P[(i + 1) % P.length]);
      return;
    }
    const A = [], B = [], cutAt = []; // the halves on either side of the middle, each closed by the cut
    for (let i = 0; i < P.length; i++) {
      const p = P[i], q = P[(i + 1) % P.length], u = p[ax] - at0, w = q[ax] - at0;
      if (u <= 0) A.push(p); if (u >= 0) B.push(p);
      if (u === 0) cutAt.push(p);
      if (u * w < 0) { const t = u / (u - w), m = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]; m[ax] = at0; A.push(m); B.push(m); cutAt.push(m); }
    }
    if (cutAt.length !== 2 || A.length < 3 || B.length < 3) { for (let i = 0; i < P.length; i++) tri(c, P[i], P[(i + 1) % P.length]); return; }
    const mid = []; between(cutAt[0], cutAt[1], mid);
    for (const H of [A, B]) { // (the cut's points go in between its two ends)
      const i = H.indexOf(cutAt[0]), j = H.indexOf(cutAt[1]);
      if ((i + 1) % H.length === j) H.splice(i + 1, 0, ...mid); else H.splice(j + 1, 0, ...mid.slice().reverse());
      fill(H);
    }
  };
  const outline = Array.from({ length: n }, (_, i) => [X(i), Z(i)]), cutBy = M && medianCut(M, outline);
  for (const [side, P] of cutBy || [[0, outline]]) { half = side; draw(P.map(([x, z]) => [x, z, y(x, z)])); }
  function draw(V) {
  const n = V.length, E = V.map((p, i) => { const q = V[(i + 1) % n], r = []; if (!rim(p, q)) between(p, q, r); return r; });
  let turn = 0, convex = true; // (a tile clipped by a corner of the outline may not be)
  for (let i = 0; i < n; i++) { const a = V[i], b = V[(i + 1) % n], c = V[(i + 2) % n], t = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); if (Math.abs(t) > 1e-6) { if (t * turn < 0) convex = false; turn = t; } }
  if (convex) { fill(V.flatMap((p, i) => [p, ...E[i]])); return; }
  const across = (i) => { const r = []; between(V[0], V[i], r); return r; }; // the fan's own edges, from the first corner
  for (let i = 1; i + 1 < n; i++) fill([V[0], ...(i === 1 ? E[0] : across(i)), V[i], ...E[i], V[i + 1], ...(i + 2 === n ? E[n - 1] : across(i + 1).reverse())]);
  }
}

/** A convex floor piece ([x, z] corners) cut in two along the median's line M across it: [[side, corners], ...], or null. */
function medianCut(M, P) {
  const v = P.map(([x, z]) => M.side(x, z));
  if (v.some((q) => !(q === q)) || !v.some((q) => q > 0) || !v.some((q) => q < 0)) return null;
  const A = [], B = []; let n = 0;
  for (let i = 0; i < P.length; i++) {
    const j = (i + 1) % P.length, p = P[i], q = P[j];
    if (v[i] >= 0) A.push(p); if (v[i] <= 0) B.push(p);
    if (!(v[i] * v[j] < 0)) continue;
    let [a, b] = p[0] < q[0] || (p[0] === q[0] && p[1] < q[1]) ? [p, q] : [q, p]; const up = M.side(a[0], a[1]) > 0; // (the same point from the piece next to it)
    for (let k = 0; k < 14; k++) { const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (M.side(m[0], m[1]) > 0 === up) a = m; else b = m; }
    A.push(a); B.push(a); n++;
  }
  return n === 2 && A.length > 2 && B.length > 2 ? [[1, A], [-1, B]] : null;
}

/**
 * Floor (a piece of the road surface: net.paving), walls and parapets into net.solid; wall colliders [minX, minY, maxX, maxY, minZ, maxZ, nx, nz] (lineBoxes) -> returned.
 * cut: the CutSurface; top(x, z): the ground's height outside it.
 */
export function cutMeshes(net, cut, top) {
  const S = net.solid, wallC = [0.66, 0.64, 0.6], capC = [0.72, 0.7, 0.66], footC = [0.42, 0.41, 0.39];
  const boxes = [];
  // the floor is a concrete apron (the concrete, WORLD_STANDARD 6.1: not the dark asphalt of a car park it was), far
  // enough under the carriageways not to show through them at a distance
  // (the road surface, so RoadPaving cuts it away under the carriageways; mode -1: RoadMaterial's apron): one piece of
  // tier 0, a part per block of the paving's grid, each holding its tiles' polygons ([n, x, z, ...] runs)
  const V = net.paving, pc = V.piece(0), blocks = new Map();
  tiles(cut, cut.level, (poly, inside) => {
    if (!inside) return;
    const k = `${Math.floor(poly[0][0] / V.cell)},${Math.floor(poly[0][1] / V.cell)}`;
    let b = blocks.get(k); if (!b) blocks.set(k, (b = []));
    b.push(poly.length); for (const [x, z] of poly) b.push(x, z);
  }, PIECE, PIECE, true);
  for (const b of blocks.values()) {
    const F = Float64Array.from(b), g = V.part(pc, (RB) => {
      for (let o = 0; o < F.length; o += 1 + 2 * F[o]) {
        const n = F[o], X = (i) => F[o + 1 + 2 * i], Z = (i) => F[o + 2 + 2 * i], ids = [];
        if (cut.beds) { bentPiece(RB, cut, cut.beds, n, X, Z); continue; } // (not by the network: a tile streamed in later is drawn after RoadNetwork.dropPlan)
        for (let i = 0; i < n; i++) ids.push(RB.v(X(i), cut.floorAt(X(i), Z(i)) - 0.06, Z(i), 0, 0, 1, 0, 0, 0, -1, -1e5, 0, 1e5, 0, [0, 1, 0]));
        for (let i = 1; i + 1 < n; i++) {
          if ((Z(i) - Z(0)) * (X(i + 1) - X(0)) - (X(i) - X(0)) * (Z(i + 1) - Z(0)) > 0) RB.idx.push(ids[0], ids[i], ids[i + 1]); else RB.idx.push(ids[0], ids[i + 1], ids[i]);
        }
      }
    });
    for (let o = 0; o < F.length; o += 1 + 2 * F[o]) {
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (let i = 0; i < F[o]; i++) { const x = F[o + 1 + 2 * i], z = F[o + 2 + 2 * i]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
      V.cover(g, x0, z0, x1, z1);
    }
  }
  blocks.clear(); // (the parts' closures share this scope: they keep F)
  const [pw, ph] = CUT.parapet;
  const decked = (x, z) => deckAt(net, top, x, z);
  // a street's deck over the cutting: a collider behind each barrier; one at its ground height has no structure from
  // deckStructure (it builds a slab only 0.25 m over the ground it was solved on, before the cut): its slab, underside
  // and barriers here (BRIDGE.barrier, outside the paved width)
  const d = BRIDGE.depth.other, [bw, bh] = BRIDGE.barrier, deckC = [0.62, 0.61, 0.58], underC = [0.42, 0.41, 0.4], railC = [0.75, 0.74, 0.7];
  // the stretches [t0, t1] of a barrier's line a -> b that stand on no other road's paving at the deck's height: a
  // junction on the deck gets no barrier across it (a way that carries the same street on counts only well inside it;
  // a road's paving stops at its end)
  const clear = (R, a, b, y0, y1) => {
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, n = Math.max(1, Math.ceil(L / 0.5)), runs = [];
    let from = -1;
    for (let k = 0; k <= n; k++) {
      const t = k / n, x = a[0] + dx * t, z = a[1] + dz * t, y = y0 + (y1 - y0) * t;
      let on = false;
      const f = (sg, u, lat) => { if (sg.road !== R && pastEnd(sg, x, z) <= 0.5 && Math.abs(sg.ha + (sg.hb - sg.ha) * u - y) < 0.5 && (Math.abs(lat) < sg.hw - 0.5 || Math.abs((sg.bx - sg.ax) * dx + (sg.bz - sg.az) * dz) < 0.9 * L * Math.hypot(sg.bx - sg.ax, sg.bz - sg.az))) on = true; };
      net.deckHash.forEachNear(x, z, 0, f); net.segHash.forEachNear(x, z, 0, f);
      if (!on && from < 0) from = t; else if (on && from >= 0) { runs.push([from, (k - 1) / n]); from = -1; }
    }
    if (from >= 0) runs.push([from, 1]);
    return runs.filter(([t0, t1]) => t1 > t0);
  };
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  // a wall kit dresses these decks itself (WallKit.js planDeck): per deck its pieces over the cutting, each [L0, R0,
  // L1, R1, y0, y1, hw, rails] (the paved edges at both ends; rails: [a, b, ya, yb, [nx, nz]], a barrier's inner
  // line as its collider's, n out)
  const decks = net.cut === 'kit' ? (net.cutDecks = []) : null;
  for (const R of net.roads) {
    if (!R.bridge || !R.hs || !R.hg) continue;
    const free = isFreeway(R.src); // (a freeway's own deck: only where it comes down to the street's height over a cutting)
    const P = R.dpts || R.pts, hw = R.st.hw, ow = hw + bw, dk = [];
    const side = (i, w) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l * w, (b[0] - a[0]) / l * w]; };
    for (let i = 0; i + 1 < P.length; i++) {
      if (free && !(R.hs[i] - R.hg[i] < 0.25 && R.hs[i + 1] - R.hg[i + 1] < 0.25)) continue;
      const y0 = R.hs[i], y1 = R.hs[i + 1], E = free && R.edges && R.edges.length === P.length - 1 ? R.edges[i] : null;
      // (w off the middle line on side sg; with a merge's lane or taper there, as far past that edge)
      const at = (k, w, sg) => { const [x, z] = side(k, E ? w - hw + sg * E[(k > i ? 3 : 0) + (sg > 0 ? 1 : 0)] : w); return [P[k][0] + sg * x, P[k][1] + sg * z]; };
      // over the cutting: [t0, t1] along the piece where the ground just past each barrier is the cutting's (whole: its
      // middle is over it); a piece that reaches over it from past the wall gets its barriers from 1 m past the wall on
      const reach = [1, -1].map((sg) => {
        const a = at(i, ow + 0.5, sg), b = at(i + 1, ow + 0.5, sg), n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.25)), on = [];
        let drop = -Infinity;
        for (let k = 0; k <= n; k++) { const [x, z] = mix(a, b, k / n); if (cut.inside(x, z)) { on.push(k / n); drop = Math.max(drop, y0 + (y1 - y0) * k / n - cut.floorAt(x, z)); } }
        return on.length ? [on[0], on[on.length - 1], mix(a, b, (on[0] + on[on.length - 1]) / 2), drop] : null;
      });
      let mx = (P[i][0] + P[i + 1][0]) / 2, mz = (P[i][1] + P[i + 1][1]) / 2;
      const whole = cut.inside(mx, mz);
      if (!whole) { const q = reach.find(Boolean); if (!q) continue; [mx, mz] = q[2]; }
      const deep = Math.min(y0, y1) - cut.floorAt(mx, mz); // (less than 2 m over the floor: its barriers only, drawn here)
      if (Math.max(deep, ...reach.map((q) => (q ? q[3] : -Infinity))) <= BRIDGE.drop) continue;
      const flat = y0 - R.hg[i] < 0.25 && y1 - R.hg[i + 1] < 0.25, kit = decks && deep >= 2;
      if (flat && kit) dk.push([at(i, hw, 1), at(i, hw, -1), at(i + 1, hw, 1), at(i + 1, hw, -1), y0, y1, hw, []]);
      else if (flat && deep >= 2) S.quadP(...[[at(i, ow, 1), y0], [at(i + 1, ow, 1), y1], [at(i + 1, ow, -1), y1], [at(i, ow, -1), y0]].map(([[x, z], y]) => [x, y - d, z]), [0, -1, 0], underC);
      for (const [j, sg] of [[0, 1], [1, -1]]) {
        const [nx, nz] = side(i, sg), e0 = at(i, ow, sg), e1 = at(i + 1, ow, sg), m0 = at(i, hw, sg), m1 = at(i + 1, hw, sg);
        const L = Math.hypot(m1[0] - m0[0], m1[1] - m0[1]) || 1, r = reach[j], u0 = whole ? 0 : r ? Math.max(0, r[0] - 1 / L) : 1, u1 = whole ? 1 : r ? Math.min(1, r[1] + 1 / L) : 0;
        for (const [t0, t1] of clear(R, m0, m1, y0, y1).map(([a, b]) => [Math.max(a, u0), Math.min(b, u1)]).filter(([a, b]) => b > a)) {
          const o0 = mix(e0, e1, t0), o1 = mix(e0, e1, t1), n0 = mix(m0, m1, t0), n1 = mix(m0, m1, t1), ya = y0 + (y1 - y0) * t0, yb = y0 + (y1 - y0) * t1;
          const g = Math.abs(yb - ya) / (Math.hypot(n1[0] - n0[0], n1[1] - n0[1]) || 1); // the grade: a box (up to 2 m long) reaches its height at both its ends
          deckBoxes(n0, n1, [-nx, -nz], (x, z, t) => [ya + (yb - ya) * t - 0.3 - g, ya + (yb - ya) * t + 0.05 + BRIDGE.barrier[2] + g], boxes); // from just under the deck's surface (a ramp may pass close under it) to the barrier collider's top
          if (!flat) continue;
          if (kit) { dk[dk.length - 1][7].push([n0, n1, ya, yb, [nx, nz]]); continue; }
          S.quadP([o0[0], ya - d, o0[1]], [o1[0], yb - d, o1[1]], [o1[0], yb + bh, o1[1]], [o0[0], ya + bh, o0[1]], [nx, 0, nz], deckC);
          S.quadP([n0[0], ya + 0.02, n0[1]], [n1[0], yb + 0.02, n1[1]], [n1[0], yb + bh, n1[1]], [n0[0], ya + bh, n0[1]], [-nx, 0, -nz], railC);
          S.quadP([n0[0], ya + bh, n0[1]], [n1[0], yb + bh, n1[1]], [o1[0], yb + bh, o1[1]], [o0[0], ya + bh, o0[1]], [0, 1, 0], railC);
        }
      }
    }
    if (dk.length) decks.push(dk);
  }
  // the walls, run by run: face (into the cutting) up through the parapet; under a street's deck the wall stops at the
  // street, with no parapet across the street. A wall kit (net.cut 'kit', WallKit.js) draws them instead, and the other
  // concrete over the cutting (decks' faces and undersides, piers) moves to net.cutConcrete for it to draw in its own
  if (net.cut === 'kit') {
    const P = S.pos, N = S.nor;
    const inside = (j) => cut.inside(P[j * 3], P[j * 3 + 2]);
    const tri = S.extractTriangles((a, b, c) => N[a * 3 + 1] < 0.5 && (inside(a) || inside(b) || inside(c)));
    const C = net.cutConcrete = { pos: [], nor: [], col: [], idx: [] }, at = new Map(); // its own copy: the solid buffer is freed after load
    for (const j of tri) {
      if (!at.has(j)) { at.set(j, at.size); for (const [k, A] of [['pos', P], ['nor', N], ['col', S.col]]) C[k].push(A[j * 3], A[j * 3 + 1], A[j * 3 + 2]); }
      C.idx.push(at.get(j));
    }
  } else for (const run of wallRuns(cut, top)) for (let k = 0; k + 1 < run.length; k++) {
    const [px, pz, fp, tp, nx, nz] = run[k], [qx, qz, fq, tq] = run[k + 1];
    const rail = (tp - fp > 1 || tq - fq > 1) && !decked((px + qx) / 2, (pz + qz) / 2), hp = rail ? ph : 0;
    S.quadP([px, fp - 0.05, pz], [qx, fq - 0.05, qz], [qx, tq + hp, qz], [px, tp + hp, pz], [nx, 0, nz], wallC, footC);
    if (rail) {
      const ox = -nx * pw, oz = -nz * pw;
      S.quadP([px, tp + ph, pz], [qx, tq + ph, qz], [qx + ox, tq + ph, qz + oz], [px + ox, tp + ph, pz + oz], [0, 1, 0], capC);
      S.quadP([px + ox, tp, pz + oz], [qx + ox, tq, qz + oz], [qx + ox, tq + ph, qz + oz], [px + ox, tp + ph, pz + oz], [-nx, 0, -nz], wallC);
    }
  }
  // colliders where the wall stands higher than a kerb: behind its face, up through the parapet (under a street's deck
  // up to the deck)
  for (const ring of cut.data.rings) for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    // (split where a deck's margin begins or ends: a box half under it would leave a gap in the wall beside the deck)
    const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], m = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])), N = inward(cut, a, b);
    let from = a, was = decked(a[0], a[1]);
    for (let k = 1; k <= m; k++) {
      const on = decked(...at(k / m)), under = was;
      let to = k === m ? b : null;
      if (on !== was) { let u = (k - 1) / m, v = k / m; for (let q = 0; q < 6; q++) { const w = (u + v) / 2; if (decked(...at(w)) === was) u = w; else v = w; } to = at(v); was = on; k -= k === m ? 1 : 0; }
      if (!to) continue;
      lineBoxes(from, to, N, (x, z) => {
        const f = cut.floorAt(x, z), t = top(x, z);
        return t - f < 0.4 ? null : [f - 0.5, under ? t - CUT.depth + BRIDGE.clear.road : t + (t - f > 1 ? ph : 0.3)];
      }, boxes);
      from = to;
    }
  }
  return boxes;
}

/**
 * Same box format as lineBoxes. A bridge rail has a known thickness and
 * the painted shoulder can be very narrow. Keep every box's projection
 * onto the face normal within the concrete. Use the actual edge direction
 * on tapers, where the road normal only determines the sign.
 */
export function deckBoxes(a, b, inward, y, out) {
  const x = b[0] - a[0], z = b[1] - a[1], L = Math.hypot(x, z);
  if (L < 1e-6) return;
  const sign = x * inward[1] - z * inward[0] < 0 ? -1 : 1;
  const nx = -sign * z / L, nz = sign * x / L, w = BRIDGE.barrier[0];
  // In the dominant travel axis the box length is u, across it v.
  // Projected thickness = minor * u + major * v. Leave at least
  // 30 cm on each axis and overlap consecutive boxes by 4 cm.
  const ax = Math.abs(nx), az = Math.abs(nz), major = Math.max(ax, az), minor = Math.min(ax, az);
  const min = 0.301, overlap = 0.04;
  const step = minor > 0 ? Math.min(2, (min - overlap) / minor, ((w - min * major) / minor - overlap) / major) : 2;
  const count = Math.ceil(L / step), u = Math.max(min, L / count * major + overlap), v = (w - minor * u) / major;
  const hx = (ax < az ? u : v) / 2, hz = (ax < az ? v : u) / 2;
  for (let k = 0; k < count; k++) {
    const t = (k + 0.5) / count, px = a[0] + x * t, pz = a[1] + z * t;
    const cx = px - nx * w / 2, cz = pz - nz * w / 2, h = y(px, pz, t);
    out.push([cx - hx, h[0], cx + hx, h[1], cz - hz, cz + hz, nx, nz]);
  }
}

/**
 * Collider boxes (axis-aligned, [minX, minY, maxX, maxY, minZ, maxZ, nx, nz]) behind a wall's face a -> b, n its unit
 * normal toward the road: short enough on a slant that none stands more than 0.15 m in front of the face, 0.4 m deep or
 * more. Each carries the face's normal, so a car is pushed off along it (collision.js obbVsAabb) and slides along a
 * slanted wall instead of catching on its boxes' corners. y(x, z, t) -> [y0, y1] at a point of the face (t along it),
 * or null for none there.
 */
export function lineBoxes(a, b, [nx, nz], y, out) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (L < 1e-6) return;
  const dx = Math.abs(b[0] - a[0]) / L, dz = Math.abs(b[1] - a[1]) / L, P = 0.2, C = 0.3, q = dx * dz; // P: half the depth, C: its centre behind the face
  const m = Math.ceil(L / Math.min(2, q > 1e-3 ? (C + 0.15 - P * (dx + dz)) / q : 2)), e = L / m / 2;
  for (let k = 0; k < m; k++) {
    const t = (k + 0.5) / m, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, h = y(x, z, t);
    if (h) out.push([x - nx * C - dx * e - P, h[0], x - nx * C + dx * e + P, h[1], z - nz * C - dz * e - P, z - nz * C + dz * e + P, nx, nz]);
  }
}

/** How far (x, z) lies past either end of a road segment of the network's hashes, along it (0 beside it). */
export function pastEnd(sg, x, z) {
  const dx = sg.bx - sg.ax, dz = sg.bz - sg.az, L = Math.hypot(dx, dz) || 1, u = ((x - sg.ax) * dx + (z - sg.az) * dz) / L;
  return Math.max(0, -u, u - L);
}

/** The outline's edges [a, b] that may touch a box, in the rings' order: from a grid of 64 m squares kept with the cut (a map's box takes them all). */
function edgesNear(cut, box) {
  const S = 64, G = cut.edgeGrid ||= (() => {
    const all = [], at = new Map();
    for (const ring of cut.data.rings) for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length], n = all.push([a, b]) - 1;
      for (let k = Math.floor(Math.min(a[1], b[1]) / S); k <= Math.floor(Math.max(a[1], b[1]) / S); k++)
        for (let j = Math.floor(Math.min(a[0], b[0]) / S); j <= Math.floor(Math.max(a[0], b[0]) / S); j++) { const q = k * 65536 + j; (at.get(q) || at.set(q, []).get(q)).push(n); }
    }
    return { all, at };
  })();
  // (a square more all round: a box may reach a cell of its own past x1 and z1)
  const w = Math.max(box.x1 - box.x0, box.z1 - box.z0), j0 = Math.floor((box.x0 - 1) / S), j1 = Math.floor((box.x0 + 2 * w + 1) / S), k0 = Math.floor((box.z0 - 1) / S), k1 = Math.floor((box.z0 + 2 * w + 1) / S);
  if ((j1 - j0 + 1) * (k1 - k0 + 1) > 256) return G.all;
  const ids = new Set();
  for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (const n of G.at.get(k * 65536 + j) || []) ids.add(n);
  return [...ids].sort((p, q) => p - q).map((n) => G.all[n]);
}

/**
 * The plane split along the outline, cell by cell over box (size m cells; inside the outline, the bands of each
 * cell's own vertices cut at `piece` m across): fn(convex polygon [[x, z]...], inside). floor: the caller wants the
 * pieces inside only (a cell wholly outside is passed over).
 */
export function tiles(cut, box, fn, size, piece = size, floor = false) {
  // the outline's edges bucketed by the cells their boxes touch
  const nx = Math.max(1, Math.ceil((box.x1 - box.x0 - 1e-6) / size)), B = new Map();
  for (const e of edgesNear(cut, box)) {
    const [a, b] = e;
    const i0 = Math.floor((Math.min(a[0], b[0]) - box.x0) / size), i1 = Math.floor((Math.max(a[0], b[0]) - box.x0) / size);
    const k0 = Math.floor((Math.min(a[1], b[1]) - box.z0) / size), k1 = Math.floor((Math.max(a[1], b[1]) - box.z0) / size);
    for (let k = Math.max(0, k0); k <= k1; k++) for (let j = Math.max(0, i0); j <= Math.min(nx - 1, i1); j++) { const q = k * nx + j; (B.get(q) || B.set(q, []).get(q)).push(e); }
  }
  const rows = new Uint8Array(Math.ceil((box.z1 - box.z0) / size) + 2); // whether an edge touches a cell of the row
  for (const q of B.keys()) rows[Math.floor(q / nx)] = 1;
  for (let tz = box.z0, k = 0; tz < box.z1 - 1e-6; tz += size, k++) for (let tx = box.x0, j = 0, open = false, side = false; tx < box.x1 - 1e-6; tx += size, j++) {
    // (open: the cell before had no edge in it either, so this one lies on the same side of the outline)
    const none = !(rows[k] && B.has(k * nx + j));
    if (none && !open) side = cut.inside(tx + size / 2, tz + size / 2);
    open = none;
    if (floor && none && !side) continue;
    const X0 = tx, X1 = tx + size, Z0 = tz, Z1 = tz + size;
    // ring edges clipped to the cell
    if (none) { fn([[X0, Z0], [X1, Z0], [X1, Z1], [X0, Z1]], side); continue; }
    const E = [], zs = new Set([Z0, Z1]);
    for (const [a, b] of B.get(k * nx + j)) {
      if (Math.max(a[0], b[0]) < X0 || Math.min(a[0], b[0]) > X1 || Math.max(a[1], b[1]) < Z0 || Math.min(a[1], b[1]) > Z1) continue;
      let t0 = 0, t1 = 1; const dx = b[0] - a[0], dz = b[1] - a[1];
      for (const [p, q] of [[-dx, a[0] - X0], [dx, X1 - a[0]], [-dz, a[1] - Z0], [dz, Z1 - a[1]]]) {
        if (Math.abs(p) < 1e-12) { if (q < 0) t0 = 2; continue; }
        const t = q / p; if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
      }
      if (t0 >= t1) continue;
      const A = [a[0] + dx * t0, a[1] + dz * t0], C = [a[0] + dx * t1, a[1] + dz * t1];
      zs.add(A[1]); zs.add(C[1]);
      if (A[1] !== C[1]) E.push(A[1] < C[1] ? [A[0], A[1], C[0], C[1]] : [C[0], C[1], A[0], A[1]]);
    }
    if (!E.length) { // wholly one or the other
      fn([[X0, Z0], [X1, Z0], [X1, Z1], [X0, Z1]], cut.inside(X0 + size / 2, Z0 + size / 2));
      continue;
    }
    const Z = [...zs].filter((z) => z >= Z0 && z <= Z1).sort((p, q) => p - q);
    for (let k = 0; k + 1 < Z.length; k++) {
      const za = Z[k], zb = Z[k + 1];
      if (zb - za < 1e-6) continue;
      const row = E.filter((s) => s[1] <= za + 1e-9 && s[3] >= zb - 1e-9).map((s) => [s[0] + (s[2] - s[0]) * (za - s[1]) / (s[3] - s[1]), s[0] + (s[2] - s[0]) * (zb - s[1]) / (s[3] - s[1])]);
      row.sort((p, q) => p[0] + p[1] - q[0] - q[1]);
      let inside = cut.inside(X0 + 1e-4, (za + zb) / 2);
      const xs = [[X0, X0], ...row, [X1, X1]];
      for (let j = 0; j + 1 < xs.length; j++, inside = !inside) {
        const [la, lb] = xs[j], [ra, rb] = xs[j + 1];
        if (ra - la < 1e-6 && rb - lb < 1e-6) continue;
        const trap = [[la, za], [ra, za], [rb, zb], [lb, zb]];
        if (!inside) { fn(trap, false); continue; }
        // the floor in `piece` m pieces (it follows the lattice)
        const n = Math.max(1, Math.ceil((zb - za) / piece));
        for (let s = 0; s < n; s++) {
          const z0 = za + (zb - za) * s / n, z1 = za + (zb - za) * (s + 1) / n, f = (u) => (u - za) / (zb - za);
          const q = [[la + (lb - la) * f(z0), z0], [ra + (rb - ra) * f(z0), z0], [ra + (rb - ra) * f(z1), z1], [la + (lb - la) * f(z1), z1]];
          const qx0 = Math.min(q[0][0], q[3][0]), qx1 = Math.max(q[1][0], q[2][0]);
          for (let gx = Math.floor(qx0 / piece) * piece; gx < qx1; gx += piece) {
            const c = clipConvex(q, [[gx, z0 - 1], [gx + piece, z0 - 1], [gx + piece, z1 + 1], [gx, z1 + 1]]);
            if (c.length >= 3) fn(c, true);
          }
        }
      }
    }
  }
}

/**
 * A drape's sink (Terrain.js drapePolygon: vert(x, y, z, n) -> id, tri(a, b, c)) that passes on to `s` only what lies
 * outside the outline (rule 2.1c: no ground, lawn or plaza inside the walls). A draped triangle is as large as the
 * ground lattice's cell (500 m on flat ground), so one the outline crosses is cut along it (tiles) and its pieces outside
 * are drawn, their corners on its plane; one wholly inside is dropped.
 */
export function outsideCut(cut, s) {
  const V = new Map(), Z = cut.z;
  const crosses = (x0, z0, x1, z1) => { // an edge of the outline in the box (its bands: each crossing's x over the box's z)
    if (!(z1 >= Z[0] && z0 < Z[Z.length - 1])) return false;
    for (let k = Math.max(0, cut.band(z0)); k + 1 < Z.length && Z[k] <= z1; k++) {
      const H = Z[k + 1] - Z[k], ta = (Math.max(z0, Z[k]) - Z[k]) / H, tb = (Math.min(z1, Z[k + 1]) - Z[k]) / H;
      for (let j = cut.at[k]; j < cut.at[k + 1]; j++) {
        const a = cut.xa[j] + (cut.xb[j] - cut.xa[j]) * ta, b = cut.xa[j] + (cut.xb[j] - cut.xa[j]) * tb;
        if (Math.max(a, b) >= x0 && Math.min(a, b) <= x1) return true;
      }
    }
    return false;
  };
  return {
    vert: (x, y, z, n) => { const i = s.vert(x, y, z, n); V.set(i, [x, y, z, n[0], n[1], n[2]]); return i; },
    tri: (a, b, c) => {
      const A = V.get(a), B = V.get(b), C = V.get(c), den = (B[2] - C[2]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[2] - C[2]);
      const x0 = Math.min(A[0], B[0], C[0]), z0 = Math.min(A[2], B[2], C[2]), size = Math.max(Math.max(A[0], B[0], C[0]) - x0, Math.max(A[2], B[2], C[2]) - z0);
      if (!crosses(x0, z0, x0 + size, z0 + size)) { if (!cut.inside((A[0] + B[0] + C[0]) / 3, (A[2] + B[2] + C[2]) / 3)) s.tri(a, b, c); return; }
      if (Math.abs(den) < 1e-12) return;
      const at = ([x, z]) => { // a point of the triangle, its corners' height and normal mixed
        const u = ((B[2] - C[2]) * (x - C[0]) + (C[0] - B[0]) * (z - C[2])) / den, v = ((C[2] - A[2]) * (x - C[0]) + (A[0] - C[0]) * (z - C[2])) / den;
        const m = (i) => u * A[i] + v * B[i] + (1 - u - v) * C[i], n = [m(3), m(4), m(5)], l = Math.hypot(...n) || 1;
        return s.vert(x, m(1), z, n.map((q) => q / l));
      };
      const T = [[A[0], A[2]], [B[0], B[2]], [C[0], C[2]]];
      tiles(cut, { x0, z0, x1: x0 + size, z1: z0 + size }, (P, inside) => {
        const Q = inside ? [] : clipConvex(T, P), id = Q.map(at); // (the triangle's own winding: clipConvex keeps it)
        for (let k = 1; k + 1 < id.length; k++) s.tri(id[0], id[k], id[k + 1]);
      }, size);
    },
  };
}
