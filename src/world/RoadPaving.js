// RoadPaving: the road surface, built per tile of the map near the camera only (MapWorld's 'roads' streaming layer).
//
// What it holds: everything the road shader draws (RoadNetwork's road buffer, RoadBuf): the carriageways' ribbons
// with their markings and the decks' tops, the gores, a cutting's floor, the car parks and their rows of bays, the
// plazas, and the carriageways drawn on past a map's outline. Sidewalks, kerbs, structures, rails and tactile pads
// are not in it (their own buffers, chunked as static meshes).
// The plan registers every piece of it while the world loads (RoadNetwork.build, Cutting.cutMeshes,
// MapWorld._buildFlatAreas, Edges.plan), in the order they were once drawn into one buffer:
//   piece(tier, rank, hw) -> p      who keeps the ground where two pieces lie on each other (trim, below)
//   part(p, emit) -> g              a part of piece p drawn on its own: emit(B) draws it into a RoadBuf (a road's ribbon,
//                                   one gore, a block of a cutting's floor, a car park)
//   cover(g, x0, z0, x1, z1)        a box that holds some of what part g draws; every triangle it draws lies in one of
//                                   them (a ribbon covers its segments, so a long road is drawn only for the cells it passes)
// build(x0, z0, x1, z1) (a generator: it yields between parts and between runs of triangles, so a TileStreamer spreads
// a tile over frames; drain() runs one at once) draws every part that covers the box, then every other part that
// covers what those drew, cuts away what lies under a higher surface (trim) for the triangles whose centre is in the
// box (x0 <= x < x1, z0 <= z < z1): the box's own, with the corners they use (Float32) -> the RoadBuf, or null.
// A triangle's trim reads only the triangles over it, drawn for every box the same way and cut in one global order
// (part, then triangle), so a box's triangles are exactly what one build of the whole map makes there: tiles of any
// size meet without a seam, and a box that holds the whole map is the whole map's surface.
// buildAhead(box, pool, cell) draws a tile now and has it trimmed, and split for its TileBatch, in a worker: the tiles
// round the start, where only the drawing (it reads the roads, the ground, the car parks) has to be done in the page.
// keepDrawn(cells): while a load builds the tiles round the start one after another, what a part lying in several of
// them drew is kept and copied (a plaza or a car park across their edges was draped again for each); keepDrawn(0) ends it.
// One surface on each spot of road (docs/WORLD_STANDARD.md 1.7): where two road surfaces lie on each other at the
// same height, the one that keeps the ground draws there and the other is cut away under it (exactly, along the
// keeper's triangles), so the two never fight for the pixels: a side street stops at the main road's edge, a ramp at
// the freeway's, a driveway at the street's, a car park under all of them. The keeper: the higher tier (2 a road with
// markings, 1.5 a gore, 1 a road without markings: service road, alley, driveway, shared street; 0.6 and 0.5 a car
// park's aisles and bays, 0.3 a plaza, 0 a car park or a cutting's floor), then the higher class (RANK; a ramp below
// its class), then the wider, then the first registered (part, then triangle). Same height: within TRIM_DY at a corner
// of either (a deck's foot on a street, decks meeting at a junction on a bridge; a cutting's floor 6 cm under its
// freeway is left as it is). How: the keepers' triangles (a ribbon segment's two as one quad) in a grid, each cell
// highest first, so a triangle stops looking at the first lower one; a cheap test drops a keeper that is apart or not
// at its height; what is left of a cut triangle is welded into its outline and ear-clipped (as few triangles as the
// outline needs, TrimScratch); then the triangles and the corners still used are written into the typed arrays the
// mesh is built from, the new corners mixed from their triangle's.
import { buffersOf, releaseArray } from '../core/arrays.js';
import { splitTiles } from './tileSplit.js';

const TRIM_DY = 0.04; // m: two road surfaces closer than this are at one height
const EPS_P = 1e-6;   // m: two points closer than this are one, a point closer than this to an edge lies on it
const KEY_T = 4194304; // a triangle's place in the global order: its part * KEY_T + its index in the part
const SLICE_MS = 0.5;  // a build's work between two yields
const cellKey = (i, j) => (i + 32768) * 65536 + (j + 32768);

export class RoadPaving {
  /**
   * @param {{ cell?: number, newBuf: () => any }} o  cell: the index's grid (m; MapWorld: streaming.sector);
   *   newBuf: an empty RoadBuf (RoadNetwork's)
   */
  constructor({ cell = 256, newBuf }) {
    this.cell = cell;
    this.newBuf = newBuf;
    this.pieces = [];      // { tier, cls }: cls = tier, class, width (who keeps the ground; then the global order)
    this.parts = [];       // { p, emit }
    this.cells = new Map(); // cellKey -> [g, x0, z0, x1, z1, ...]: the parts covering the cell, their boxes in it
    this.box = { i0: Infinity, i1: -Infinity, j0: Infinity, j1: -Infinity }; // the cells in use
    this.trimmed = 0;      // triangles cut away by the builds so far
    this._pool = [];       // TrimScratch, one per build in flight
    this._seen = new Int32Array(0); this._stamp = 0;
    /** @type {{ several: Uint8Array, of: Map<number, any> } | null} keepDrawn's: the parts in several tiles, and what those drew */
    this._drawn = null;
  }

  /** A piece: who keeps the ground (tier, class rank, half width) -> its index. */
  piece(tier, rank = 0, hw = 0) {
    this.pieces.push({ tier, cls: tier * 1e12 + rank * 1e10 + Math.round(hw * 100) * 1e5 });
    return this.pieces.length - 1;
  }

  /** A part of piece p drawn on its own by emit(B) -> its index (cover it next). */
  part(p, emit) {
    this.parts.push({ p, emit });
    return this.parts.length - 1;
  }

  /** Part g draws within this box (some of it: every triangle it draws lies in one of its boxes; a box per segment, or one for the whole part). */
  cover(g, x0, z0, x1, z1) {
    const C = this.cell, b = this.box, i0 = Math.floor(x0 / C), i1 = Math.floor(x1 / C), j0 = Math.floor(z0 / C), j1 = Math.floor(z1 / C);
    if (i0 < b.i0) b.i0 = i0; if (i1 > b.i1) b.i1 = i1; if (j0 < b.j0) b.j0 = j0; if (j1 > b.j1) b.j1 = j1;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const k = cellKey(i, j); let L = this.cells.get(k);
      if (!L) this.cells.set(k, (L = []));
      const n = L.length;
      if (n && L[n - 5] === g) { // the part's last box in this cell grows (a ribbon's next segment)
        if (x0 < L[n - 4]) L[n - 4] = x0; if (z0 < L[n - 3]) L[n - 3] = z0; if (x1 > L[n - 2]) L[n - 2] = x1; if (z1 > L[n - 1]) L[n - 1] = z1;
      } else L.push(g, x0, z0, x1, z1);
    }
  }

  /** The cells something covers, as [i, j] (the tiles to make: MapWorld). */
  cellList() {
    const out = [];
    for (const k of this.cells.keys()) out.push([Math.floor(k / 65536) - 32768, (k % 65536) - 32768]);
    return out;
  }

  /** Keep the drawn parts that lie in several tiles of `cells` x `cells` of the index's cells (the header); 0: let them go. */
  keepDrawn(cells) {
    this._drawn = null;
    if (!cells) return;
    const tileOf = new Float64Array(this.parts.length).fill(NaN), several = new Uint8Array(this.parts.length);
    for (const [k, L] of this.cells) {
      const t = cellKey(Math.floor((Math.floor(k / 65536) - 32768) / cells), Math.floor(((k % 65536) - 32768) / cells));
      for (let h = 0; h < L.length; h += 5) { const g = L[h]; if (tileOf[g] !== tileOf[g]) tileOf[g] = t; else if (tileOf[g] !== t) several[g] = 1; }
    }
    this._drawn = { several, of: new Map() };
  }

  /** The parts covering box (x0..x1, z0..z1, edges included) not stamped yet, into out (stamped). */
  _gather(x0, z0, x1, z1, out) {
    const C = this.cell, b = this.box, seen = this._seen, s = this._stamp;
    const i0 = Math.max(b.i0, Math.floor(x0 / C)), i1 = Math.min(b.i1, Math.floor(x1 / C)), j0 = Math.max(b.j0, Math.floor(z0 / C)), j1 = Math.min(b.j1, Math.floor(z1 / C));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const L = this.cells.get(cellKey(i, j)); if (!L) continue;
      for (let h = 0; h < L.length; h += 5) {
        const g = L[h];
        if (seen[g] === s || L[h + 1] > x1 || L[h + 3] < x0 || L[h + 2] > z1 || L[h + 4] < z0) continue;
        seen[g] = s; out.push(g);
      }
    }
  }

  /**
   * The road surface of the triangles whose centre is in [x0, x1) x [z0, z1) (see the header): a generator whose
   * return value is the RoadBuf (Float32 arrays, exactly the corners used) or null when the box has none.
   */
  * build(x0, z0, x1, z1) {
    let t0 = performance.now();
    const due = () => { const t = performance.now(); if (t - t0 < SLICE_MS) return false; t0 = t; return true; }; // time to yield
    const D = yield* this.draw(x0, z0, x1, z1, due);
    if (!D) return null;
    const K = this._pool.pop() || new TrimScratch();
    try {
      this.trimmed += yield* trim(D.B, D.runs, D.own, K, due);
    } finally { K.nn = 0; this._pool.push(K); }
    return D.B;
  }

  /**
   * build() at once, but for the drawing in a worker of `pool` (core/WorkerPool.js over load.worker.js): a promise of
   * { B, split }, the RoadBuf and its triangles in tiles of `cell` m (tileSplit.js splitTiles, parts: its parts), or of null.
   */
  async buildAhead({ minX, minZ, maxX, maxZ }, pool, cell, parts = 0) {
    const D = finish(this.draw(minX, minZ, maxX, maxZ, () => false));
    if (!D) return null;
    const { B, runs, own } = D, message = { job: 'pave', n: B.n, idx: Int32Array.from(B.idx), runs, own, cell, parts, attrs: B.attrs.map(([k, d, , name]) => [k, d, name]), arrays: Object.fromEntries(B.attrs.map(([k]) => [k, B[k]])) };
    const { idx, n, arrays, split, trimmed } = await pool.run(message, buffersOf(message));
    this.trimmed += trimmed;
    return { B: Object.assign(B, arrays, { idx, n, cap: n }), split };
  }

  /**
   * build()'s first half: { B, runs, own } or null when the box has no triangle: every part over the box drawn into the
   * RoadBuf B, those that only cover it after; runs: the parts in the order drawn ({ t0, t1, g, tier, cls }: triangles
   * t0 .. t1 - 1 of B), own[t]: whether triangle t is the box's.
   */
  * draw(x0, z0, x1, z1, due) {
    const B = this.newBuf(), runs = [];
    if (this._seen.length < this.parts.length) this._seen = new Int32Array(this.parts.length + 1024);
    const draw = (g) => {
      const t0 = B.idx.length / 3, P = this.pieces[this.parts[g].p], D = this._drawn, was = D && D.of.get(g);
      if (was) B.put(was);
      else { const n0 = B.n; this.parts[g].emit(B); if (D && D.several[g]) D.of.set(g, B.take(n0, 3 * t0)); }
      runs.push({ t0, t1: B.idx.length / 3, g, tier: P.tier, cls: P.cls });
    };
    // the parts over the box, in the global order (each whole: a ribbon's quads pair as in one buffer of the map)
    const first = []; this._stamp++; this._gather(x0, z0, x1, z1, first);
    first.sort((a, b) => a - b);
    for (const g of first) { draw(g); if (due()) yield; }
    // the box's own triangles (centre in the box) and what they cover
    const I = B.idx, P = B.pos, N = I.length / 3, own = new Uint8Array(N);
    let ux0 = Infinity, uz0 = Infinity, ux1 = -Infinity, uz1 = -Infinity, nOwn = 0;
    for (let k = 0; k < N; k++) {
      if ((k & 4095) === 4095 && due()) yield;
      const a = 3 * I[3 * k], b = 3 * I[3 * k + 1], c = 3 * I[3 * k + 2], x = (P[a] + P[b] + P[c]) / 3, z = (P[a + 2] + P[b + 2] + P[c + 2]) / 3;
      if (!(x >= x0 && x < x1 && z >= z0 && z < z1)) continue;
      own[k] = 1; nOwn++;
      for (const v of [a, b, c]) { if (P[v] < ux0) ux0 = P[v]; if (P[v] > ux1) ux1 = P[v]; if (P[v + 2] < uz0) uz0 = P[v + 2]; if (P[v + 2] > uz1) uz1 = P[v + 2]; }
    }
    if (!nOwn) { for (const [name] of B.attrs) releaseArray(B[name]); return null; }
    // every other part over them: cutters only (drawn whole, after; the cut order is the global one). A new stamp
    // (other builds may have run since), the parts drawn already stamped with it
    const more = [], seen = this._seen, s = ++this._stamp;
    for (const g of first) seen[g] = s;
    this._gather(ux0, uz0, ux1, uz1, more);
    more.sort((a, b) => a - b);
    for (const g of more) { draw(g); if (due()) yield; }
    return { B, runs, own };
  }

  /** Run build(...) at once (load without streaming, tools, tests) -> its RoadBuf or null. */
  drain(x0, z0, x1, z1) { return finish(this.build(x0, z0, x1, z1)); }
}

/** A generator's return value, run at once. */
function finish(it) { for (;;) { const r = it.next(); if (r.done) return r.value; } }

/** buildAhead's part for the worker: a drawn tile trimmed and split. */
export function pave({ n, idx, runs, own, cell, parts, attrs, arrays }) {
  const B = { attrs, n, cap: n, idx: Array.from(idx), ...arrays };
  const trimmed = finish(trim(B, runs, own, new TrimScratch(), () => false)), index = Uint32Array.from(B.idx);
  const src = { attributes: Object.fromEntries(attrs.map(([k, d, name]) => [name, { array: B[k], itemSize: d }])), index, triClass: null };
  const split = cell ? splitTiles(src, { cell, parts }) : null;
  return { n: B.n, idx: index, arrays: Object.fromEntries(attrs.map(([k]) => [k, B[k]])), split, trimmed };
}

/**
 * Cut B's own triangles (own[t]) where a keeper lies over them (see the header), keep only those (whole or cut) and
 * the corners they use: B's arrays become Float32, exactly that long. runs: B's parts in the order drawn
 * ({ t0, t1, g, tier, cls }). A generator: it yields when due() says its slice is
 * spent, and returns how many triangles it cut.
 */
function* trim(B, runs, own, K, due) {
  const I = B.idx, P = B.pos, N = I.length / 3;
  const cls = new Float64Array(N), key = new Float64Array(N);
  for (const S of runs) for (let t = S.t0; t < S.t1; t++) { cls[t] = S.cls; key[t] = S.g * KEY_T + (t - S.t0); }
  // (helpers return booleans or write into typed arrays: a double returned from a call V8 does not inline is a new
  // heap object, millions of them here)
  const PL = new Float64Array(6); // triangle planes y = PL[o] + PL[o + 1] x + PL[o + 2] z
  const plane = (t, o) => {
    const a = I[3 * t], b = I[3 * t + 1], c = I[3 * t + 2], ax = P[3 * a], az = P[3 * a + 2], bx = P[3 * b] - ax, bz = P[3 * b + 2] - az, cx = P[3 * c] - ax, cz = P[3 * c + 2] - az;
    const d = bx * cz - bz * cx, ya = P[3 * a + 1];
    if (Math.abs(d) < 1e-9) { PL[o] = ya; PL[o + 1] = PL[o + 2] = 0; return; }
    const dyb = P[3 * b + 1] - ya, dyc = P[3 * c + 1] - ya, gx = (cz * dyb - bz * dyc) / d, gz = (bx * dyc - cx * dyb) / d;
    PL[o] = ya - gx * ax - gz * az; PL[o + 1] = gx; PL[o + 2] = gz;
  };
  // two triangles at one height: within TRIM_DY at a corner of either, or crossing between them (a cutting's floor
  // 6 cm under its road is not)
  const near = (t, u) => {
    plane(t, 0); plane(u, 3);
    let lo = Infinity, hi = -Infinity;
    for (let j = 0; j < 3; j++) {
      let v = I[3 * t + j], d = P[3 * v + 1] - (PL[3] + PL[4] * P[3 * v] + PL[5] * P[3 * v + 2]); if (d < lo) lo = d; if (d > hi) hi = d;
      v = I[3 * u + j]; d = PL[0] + PL[1] * P[3 * v] + PL[2] * P[3 * v + 2] - P[3 * v + 1]; if (d < lo) lo = d; if (d > hi) hi = d;
    }
    return lo < TRIM_DY && hi > -TRIM_DY;
  };
  // cutters: a ribbon's two triangles of one segment as one convex quad where they make one (fewer pieces), else
  // each triangle; quad[t] = 1 + 3 * (A's shared edge) + (t + 1's other corner)
  const same = (v, w) => v === w || Math.abs(P[3 * v] - P[3 * w]) < 1e-6 && Math.abs(P[3 * v + 2] - P[3 * w + 2]) < 1e-6;
  const quadCode = (t) => {
    let oi = -1, n = 0;
    for (let j = 0; j < 3; j++) { const v = I[3 * t + 3 + j]; if (!same(v, I[3 * t]) && !same(v, I[3 * t + 1]) && !same(v, I[3 * t + 2])) { oi = j; n++; } }
    if (n !== 1) return 0;
    for (let e = 0; e < 3; e++) {
      let m = 0; for (let j = 0; j < 3; j++) if (j !== oi && (same(I[3 * t + 3 + j], I[3 * t + e]) || same(I[3 * t + 3 + j], I[3 * t + (e + 1) % 3]))) m++;
      if (m < 2) continue;
      const q = [I[3 * t + e], I[3 * t + 3 + oi], I[3 * t + (e + 1) % 3], I[3 * t + (e + 2) % 3]];
      let sg = 0;
      for (let i = 0; i < 4; i++) {
        const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4];
        const x = (P[3 * b] - P[3 * a]) * (P[3 * c + 2] - P[3 * b + 2]) - (P[3 * b + 2] - P[3 * a + 2]) * (P[3 * c] - P[3 * b]);
        if (Math.abs(x) < 1e-9) continue; if (sg && Math.sign(x) !== sg) return 0; sg = Math.sign(x);
      }
      return 1 + 3 * e + oi;
    }
    return 0;
  };
  const quad = new Uint8Array(N), cut0 = new Int32Array(N); let nc = 0;
  let gx0 = Infinity, gz0 = Infinity, gx1 = -Infinity, gz1 = -Infinity;
  // (each loop's body is a function: V8 optimises a function called often, not the inner loop of a long one)
  const addCutter = (S, t) => {
    if (S.tier && t + 1 < S.t1) quad[t] = quadCode(t);
    cut0[nc++] = t;
    for (let j = 0; j < 3 + (quad[t] ? 3 : 0); j++) { const v = I[3 * t + j]; const x = P[3 * v], z = P[3 * v + 2]; if (x < gx0) gx0 = x; if (x > gx1) gx1 = x; if (z < gz0) gz0 = z; if (z > gz1) gz1 = z; }
    return quad[t] ? t + 1 : t;
  };
  for (const S of runs) { for (let t = S.t0; t < S.t1; t++) t = addCutter(S, t); if (due()) yield; }
  // the cutters' boxes in a grid of C m cells (counted, then filled); per cell the highest class in it
  const C = 8, NX = Math.floor((gx1 - gx0) / C) + 1, NZ = Math.floor((gz1 - gz0) / C) + 1;
  const box = new Float64Array(4 * nc), start = new Int32Array(NX * NZ + 1), top = new Float64Array(NX * NZ).fill(-Infinity);
  const count = (k) => {
    const t = cut0[k]; let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let j = 0; j < 3 + (quad[t] ? 3 : 0); j++) { const v = I[3 * t + j]; const x = P[3 * v], z = P[3 * v + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    box[4 * k] = x0; box[4 * k + 1] = z0; box[4 * k + 2] = x1; box[4 * k + 3] = z1;
    for (let i = Math.floor((x0 - gx0) / C); i <= Math.floor((x1 - gx0) / C); i++) for (let j = Math.floor((z0 - gz0) / C); j <= Math.floor((z1 - gz0) / C); j++) { const g = i * NZ + j; start[g + 1]++; if (cls[t] > top[g]) top[g] = cls[t]; }
  };
  for (let k = 0; k < nc; k++) { count(k); if ((k & 1023) === 1023 && due()) yield; }
  for (let g = 0; g < NX * NZ; g++) start[g + 1] += start[g];
  const cell = new Int32Array(start[NX * NZ]), fill = start.slice(0, NX * NZ);
  const place = (k) => { for (let i = Math.floor((box[4 * k] - gx0) / C); i <= Math.floor((box[4 * k + 2] - gx0) / C); i++) for (let j = Math.floor((box[4 * k + 1] - gz0) / C); j <= Math.floor((box[4 * k + 3] - gz0) / C); j++) cell[fill[i * NZ + j]++] = k; };
  for (let k = 0; k < nc; k++) { place(k); if ((k & 1023) === 1023 && due()) yield; }
  const above = (u, t) => cls[u] > cls[t] || (cls[u] === cls[t] && key[u] < key[t]); // u keeps the ground over t
  const sortCell = (g) => { // the keepers first (insertion: a cell holds few)
    for (let h = start[g] + 1; h < start[g + 1]; h++) { const k = cell[h], u = cut0[k]; let m = h; while (m > start[g] && above(u, cut0[cell[m - 1]])) { cell[m] = cell[m - 1]; m--; } cell[m] = k; }
  };
  for (let g = 0; g < NX * NZ; g++) { if (start[g + 1] - start[g] > 1) sortCell(g); if ((g & 1023) === 1023 && due()) yield; }
  const cq = new Float64Array(8); // a cutter's corners (x, z), up to four
  const cutterPoly = (k) => {
    const t = cut0[k], q = quad[t];
    if (!q) { for (let j = 0; j < 3; j++) { const v = I[3 * t + j]; cq[2 * j] = P[3 * v]; cq[2 * j + 1] = P[3 * v + 2]; } return 3; }
    const e = ((q - 1) / 3) | 0, oi = (q - 1) % 3;
    for (let j = 0; j < 4; j++) { const v = j === 1 ? I[3 * t + 3 + oi] : I[3 * t + (e + (j ? j - 1 : 0)) % 3]; cq[2 * j] = P[3 * v]; cq[2 * j + 1] = P[3 * v + 2]; }
    return 4;
  };
  // triangle (a, b, c) and the polygon in cq do not overlap: a line along an edge of one has the other on its far
  // side (within EPS_P: a neighbour sharing an edge is apart)
  const apart = (a, b, c, qn) => {
    const xa = P[3 * a], za = P[3 * a + 2], xb = P[3 * b], zb = P[3 * b + 2], xc = P[3 * c], zc = P[3 * c + 2];
    let o = 0; for (let i = 0; i < qn; i++) { const j = (i + 1) % qn; o += cq[2 * i] * cq[2 * j + 1] - cq[2 * j] * cq[2 * i + 1]; }
    o = Math.sign(o) || 1;
    for (let i = 0; i < qn; i++) { // the triangle outside an edge of the polygon
      const j = (i + 1) % qn, ax = cq[2 * i], az = cq[2 * i + 1], ex = cq[2 * j] - ax, ez = cq[2 * j + 1] - az, lim = EPS_P * Math.sqrt(ex * ex + ez * ez);
      if (o * (ex * (za - az) - ez * (xa - ax)) <= lim && o * (ex * (zb - az) - ez * (xb - ax)) <= lim && o * (ex * (zc - az) - ez * (xc - ax)) <= lim) return true;
    }
    const ot = Math.sign((xb - xa) * (zc - za) - (zb - za) * (xc - xa)) || 1;
    for (let e = 0; e < 3; e++) { // the polygon outside an edge of the triangle
      const ax = e === 0 ? xa : e === 1 ? xb : xc, az = e === 0 ? za : e === 1 ? zb : zc, ex = (e === 0 ? xb : e === 1 ? xc : xa) - ax, ez = (e === 0 ? zb : e === 1 ? zc : za) - az, lim = EPS_P * Math.sqrt(ex * ex + ez * ez);
      let all = true; for (let i = 0; i < qn && all; i++) all = ot * (ex * (cq[2 * i + 1] - az) - ez * (cq[2 * i] - ax)) <= lim;
      if (all) return true;
    }
    return false;
  };
  const stamp = new Int32Array(nc).fill(-1), drop = new Uint8Array(N);
  let cand = new Int32Array(64), trimmed = 0;
  const n0 = B.n;
  const trimOne = (t) => {
    const p = cls[t], a = I[3 * t], b = I[3 * t + 1], c = I[3 * t + 2];
    const x0 = Math.min(P[3 * a], P[3 * b], P[3 * c]), x1 = Math.max(P[3 * a], P[3 * b], P[3 * c]), z0 = Math.min(P[3 * a + 2], P[3 * b + 2], P[3 * c + 2]), z1 = Math.max(P[3 * a + 2], P[3 * b + 2], P[3 * c + 2]);
    const i0 = Math.floor((x0 - gx0) / C), i1 = Math.floor((x1 - gx0) / C), j0 = Math.floor((z0 - gz0) / C), j1 = Math.floor((z1 - gz0) / C);
    let any = false;
    for (let i = i0; i <= i1 && !any; i++) for (let j = j0; j <= j1; j++) if (top[i * NZ + j] >= p) { any = true; break; }
    if (!any) return; // nothing that could keep this ground lies near
    let n = 0;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (let h = start[i * NZ + j], e = start[i * NZ + j + 1]; h < e; h++) {
      const k = cell[h]; if (stamp[k] === t) continue; stamp[k] = t;
      const u = cut0[k];
      if (cls[u] < p) break; // the rest of the cell is lower
      // a keeper; on one ribbon over itself (a tight bend) the earlier piece keeps the ground
      if (!above(u, t) || (quad[u] && u + 1 === t)) continue;
      if (!(box[4 * k] < x1 && box[4 * k + 2] > x0 && box[4 * k + 1] < z1 && box[4 * k + 3] > z0)) continue;
      if (apart(a, b, c, cutterPoly(k)) || (!near(t, u) && !(quad[u] && near(t, u + 1)))) continue;
      if (n === cand.length) { const m = new Int32Array(2 * n); m.set(cand); cand = m; }
      cand[n++] = k;
    }
    if (!n) return;
    for (let h = 1; h < n; h++) { const k = cand[h], q = key[cut0[k]]; let m = h; while (m > 0 && key[cut0[cand[m - 1]]] > q) { cand[m] = cand[m - 1]; m--; } cand[m] = k; } // in the global order
    K.begin(P, a, b, c);
    for (let h = 0; h < n && K.alive(); h++) K.subtract(cq, cutterPoly(cand[h]));
    if (!K.hit) return;
    drop[t] = 1; trimmed++;
    K.emit(I, a, b, c, n0);
  };
  let done = 0;
  for (const S of runs) for (let t = S.t0; t < S.t1; t++) {
    if (!own[t]) { drop[t] = 1; continue; }
    trimOne(t);
    if ((++done & 7) === 0 && due()) yield;
  }
  // the triangles left, then only the corners they use, and the new corners mixed from their triangle's: straight
  // into Float32 arrays of exactly that length
  let w = 0; const n3 = I.length;
  for (let k = 0; k < n3; k += 3) if (k >= 3 * N || !drop[k / 3]) { I[w] = I[k]; I[w + 1] = I[k + 1]; I[w + 2] = I[k + 2]; w += 3; }
  I.length = w;
  const NV = K.nv, map = new Int32Array(n0 + K.nn / 6).fill(-1); let nv = 0;
  for (let k = 0; k < w; k++) map[I[k]] = 0;
  for (let v = 0; v < map.length; v++) if (map[v] === 0) map[v] = nv++;
  for (const [name, d] of B.attrs) {
    const A = B[name], F = new Float32Array(nv * d);
    for (let v = 0; v < n0;) { // kept corners in a row: one block
      if (map[v] < 0) { v++; continue; }
      let e = v + 1; while (e < n0 && map[e] === map[e - 1] + 1) e++;
      F.set(A.subarray(v * d, e * d), map[v] * d); v = e;
    }
    for (let v = n0; v < map.length; v++) {
      if (map[v] < 0) continue;
      const m = map[v], r = 6 * (v - n0), a = NV[r], b = NV[r + 1], c = NV[r + 2], w0 = NV[r + 3], w1 = NV[r + 4], w2 = NV[r + 5];
      for (let j = 0; j < d; j++) F[m * d + j] = w0 * A[a * d + j] + w1 * A[b * d + j] + w2 * A[c * d + j];
    }
    B[name] = F;
    releaseArray(A); // the grown buffer's array: handed back at once
    if (due()) yield;
  }
  for (let k = 0; k < w; k++) I[k] = map[I[k]];
  B.n = B.cap = nv;
  for (const a of [cls, key, quad, cut0, box, start, top, cell, fill, stamp, drop, map]) releaseArray(a); // a road tile's worth, every few seconds on a freeway
  return trimmed;
}

/**
 * Working memory of trim, reused for every triangle (typed arrays, no garbage per cut): one triangle
 * (points x, z and their weights of its three corners) cut by convex polygons into convex pieces (Sutherland-Hodgman
 * half-planes), then the pieces welded into outlines (the edges two pieces share cancel) and triangulated again, so a
 * cut triangle becomes as few triangles as its outline needs. Falls back to the convex pieces where an outline is
 * not one clean loop or its triangles do not add up to the pieces' area. One per build in flight (RoadPaving._pool).
 */
class TrimScratch {
  constructor() {
    this.np = 0; this.X = new Float64Array(0); this.Z = this.X; this.W = this.X; this.growP(1024);
    const buf = () => ({ V: new Int32Array(8192), S: new Int32Array(2048), L: new Int32Array(2048), n: 0, top: 0 });
    this.cur = buf(); this.nxt = buf();
    this.R = new Int32Array(512); this.IN = new Int32Array(512); this.OUT = new Int32Array(512);
    this.E = new Int32Array(8192); this.TRI = new Int32Array(8192); this.LP = new Int32Array(4096); this.LO = new Int32Array(4096);
    this.hit = false; this.ar = 0.5; this.nv = new Float64Array(6 * 4096); this.nn = 0;
  }
  growP(n) {
    const g = (A, k) => { const B = new Float64Array(n * k); B.set(A); return B; };
    this.X = g(this.X, 1); this.Z = g(this.Z, 1); this.W = g(this.W, 3);
    this.rep = new Int32Array(n); this.used = new Uint8Array(n); this.next = new Int32Array(n); this.vmap = new Int32Array(n);
  }
  add(x, z, w0, w1, w2) {
    if (this.np === this.X.length) this.growP(2 * this.np);
    const i = this.np++; this.X[i] = x; this.Z[i] = z; this.W[3 * i] = w0; this.W[3 * i + 1] = w1; this.W[3 * i + 2] = w2;
    return i;
  }
  /** A new point at t along p-s (t passed in, not returned: a double crossing a call is a heap object). */
  mid(p, s, t) {
    if (this.np === this.X.length) this.growP(2 * this.np);
    const i = this.np++, X = this.X, Z = this.Z, W = this.W;
    X[i] = X[p] + (X[s] - X[p]) * t; Z[i] = Z[p] + (Z[s] - Z[p]) * t;
    for (let k = 0; k < 3; k++) W[3 * i + k] = W[3 * p + k] + (W[3 * s + k] - W[3 * p + k]) * t;
    return i;
  }
  push(buf, A, n, off = 0) {
    if (buf.n === buf.S.length) { const g = (X) => { const Y = new Int32Array(2 * X.length); Y.set(X); return Y; }; buf.S = g(buf.S); buf.L = g(buf.L); }
    while (buf.top + n > buf.V.length) { const Y = new Int32Array(2 * buf.V.length); Y.set(buf.V); buf.V = Y; }
    buf.S[buf.n] = buf.top; buf.L[buf.n++] = n; for (let i = 0; i < n; i++) buf.V[buf.top++] = A[off + i];
  }
  /** Signed area of polygon A[off..off+n] into this.ar (not returned: a double crossing a call is a heap object). */
  area(A, off, n) { const X = this.X, Z = this.Z; let s = 0; for (let i = 0; i < n; i++) { const p = A[off + i], q = A[off + (i + 1) % n]; s += X[p] * Z[q] - X[q] * Z[p]; } this.ar = s / 2; }
  big(A, n) { const X = this.X, Z = this.Z; let s = 0; for (let i = 0; i < n; i++) { const p = A[i], q = A[(i + 1) % n]; s += X[p] * Z[q] - X[q] * Z[p]; } return Math.abs(s) > 2e-4; } // area over 1e-4 m2
  /** Start on triangle (a, b, c) of positions P, as one counter-clockwise (x, z) piece. */
  begin(P, a, b, c) {
    this.np = 0; this.hit = false;
    this.add(P[3 * a], P[3 * a + 2], 1, 0, 0); this.add(P[3 * b], P[3 * b + 2], 0, 1, 0); this.add(P[3 * c], P[3 * c + 2], 0, 0, 1);
    const R = this.R; R[0] = 0; R[1] = 1; R[2] = 2; this.area(R, 0, 3); if (this.ar < 0) { R[1] = 2; R[2] = 1; }
    this.cur.n = 0; this.cur.top = 0; this.push(this.cur, R, 3);
  }
  alive() { return this.cur.n > 0; }
  /** Every piece minus convex polygon q (qn corners, x, z pairs). */
  subtract(q, qn) {
    let o = 0; for (let i = 0; i < qn; i++) { const j = (i + 1) % qn; o += q[2 * i] * q[2 * j + 1] - q[2 * j] * q[2 * i + 1]; }
    o = Math.sign(o) || 1;
    const cur = this.cur, nxt = this.nxt; nxt.n = 0; nxt.top = 0;
    for (let g = 0; g < cur.n; g++) if (!this.cutPiece(cur.V, cur.S[g], cur.L[g], q, qn, o, nxt)) this.push(nxt, cur.V, cur.L[g], cur.S[g]);
    this.cur = nxt; this.nxt = cur;
  }
  /** Piece (src[off..off+len]) minus q into dst: false when they do not overlap (dst unchanged). */
  cutPiece(src, off, len, q, qn, o, dst) {
    if (len + qn + 4 > this.R.length) { const n = 2 * (len + qn + 4); this.R = new Int32Array(n); this.IN = new Int32Array(n); this.OUT = new Int32Array(n); }
    let X = this.X, Z = this.Z, R = this.R, rn = len;
    for (let i = 0; i < len; i++) R[i] = src[off + i];
    const n0 = dst.n, t0 = dst.top;
    for (let e = 0; e < qn; e++) {
      const ax = q[2 * e], az = q[2 * e + 1], bx = q[2 * ((e + 1) % qn)], bz = q[2 * ((e + 1) % qn) + 1];
      const IN = this.IN, OUT = this.OUT; let ni = 0, no = 0;
      for (let i = 0; i < rn; i++) {
        const p = R[i], s = R[(i + 1) % rn];
        const fa = o * ((bx - ax) * (Z[p] - az) - (bz - az) * (X[p] - ax)), fb = o * ((bx - ax) * (Z[s] - az) - (bz - az) * (X[s] - ax));
        if (fa >= 0) IN[ni++] = p;
        if (fa <= 0) OUT[no++] = p;
        if ((fa > 0 && fb < 0) || (fa < 0 && fb > 0)) {
          const x = this.mid(p, s, fa / (fa - fb)); X = this.X; Z = this.Z;
          IN[ni++] = x; OUT[no++] = x;
        }
      }
      if (no > 2 && this.big(OUT, no)) this.push(dst, OUT, no);
      if (ni < 3 || !this.big(IN, ni)) { dst.n = n0; dst.top = t0; return false; } // nothing of the piece inside q
      this.IN = R; this.R = R = IN; rn = ni; // what is inside this edge goes on to the next
    }
    this.hit = true;
    return true; // what is left inside q is cut away
  }
  /**
   * Triangles of what is left into index list I, facing up (corners a, b, c of the cut triangle; a new corner gets
   * index n0 + its place in this.nv: its triangle's corners and weights, mixed when the mesh is written).
   */
  emit(I, a, b, c, n0) {
    const cur = this.cur; if (!cur.n) return;
    let nt = this.outline();
    if (nt < 0) { // the convex pieces as fans
      nt = 0;
      for (let g = 0; g < cur.n; g++) for (let i = 1; i + 1 < cur.L[g]; i++) this.tri(nt++, cur.V[cur.S[g]], cur.V[cur.S[g] + i], cur.V[cur.S[g] + i + 1]);
    }
    const vm = this.vmap, X = this.X, Z = this.Z, T = this.TRI; vm.fill(-1, 0, this.np);
    for (let i = 0; i < 3 * nt; i++) {
      const k = T[i]; if (vm[k] >= 0) continue;
      if (k < 3) { vm[k] = k === 0 ? a : k === 1 ? b : c; continue; }
      if (this.nn + 6 > this.nv.length) { const Y = new Float64Array(2 * this.nv.length); Y.set(this.nv); this.nv = Y; }
      vm[k] = n0 + this.nn / 6;
      this.nv[this.nn++] = a; this.nv[this.nn++] = b; this.nv[this.nn++] = c; this.nv[this.nn++] = this.W[3 * k]; this.nv[this.nn++] = this.W[3 * k + 1]; this.nv[this.nn++] = this.W[3 * k + 2];
    }
    for (let i = 0; i < nt; i++) { // as upTri
      const p = T[3 * i], q = T[3 * i + 1], r = T[3 * i + 2];
      if ((Z[q] - Z[p]) * (X[r] - X[p]) - (X[q] - X[p]) * (Z[r] - Z[p]) > 0) I.push(vm[p], vm[q], vm[r]); else I.push(vm[p], vm[r], vm[q]);
    }
  }
  tri(i, p, q, r) { if (3 * i + 3 > this.TRI.length) { const Y = new Int32Array(2 * this.TRI.length); Y.set(this.TRI); this.TRI = Y; } this.TRI[3 * i] = p; this.TRI[3 * i + 1] = q; this.TRI[3 * i + 2] = r; }
  /** The pieces' outline loops, ear-clipped into TRI: the triangle count, or -1 to fall back to the pieces. */
  outline() {
    const cur = this.cur, X = this.X, Z = this.Z, rep = this.rep, used = this.used, np = this.np;
    used.fill(0, 0, np);
    let area = 0;
    for (let g = 0; g < cur.n; g++) { this.area(cur.V, cur.S[g], cur.L[g]); area += this.ar; for (let i = 0; i < cur.L[g]; i++) used[cur.V[cur.S[g] + i]] = 1; }
    for (let k = 0; k < np; k++) { // one point for points at one place
      rep[k] = k; if (!used[k]) continue;
      for (let m = 0; m < k; m++) if (used[m] && rep[m] === m && Math.abs(X[k] - X[m]) < EPS_P && Math.abs(Z[k] - Z[m]) < EPS_P) { rep[k] = m; break; }
    }
    // the pieces' edges, split where another piece's corner lies on them, as from, to pairs
    let E = this.E, ne = 0;
    for (let g = 0; g < cur.n; g++) for (let i = 0, L = cur.L[g], s = cur.S[g]; i < L; i++) {
      const u0 = rep[cur.V[s + i]], v = rep[cur.V[s + (i + 1) % L]]; if (u0 === v) continue;
      const dx = X[v] - X[u0], dz = Z[v] - Z[u0], l2 = dx * dx + dz * dz;
      let u = u0, tc = 0;
      for (;;) { // the next corner lying on u0-v past u, until none
        let best = -1, bt = 1;
        for (let k = 0; k < np; k++) {
          if (!used[k] || rep[k] !== k || k === u0 || k === v) continue;
          const t = ((X[k] - X[u0]) * dx + (Z[k] - Z[u0]) * dz) / l2; if (t <= tc + 1e-12 || t >= bt) continue;
          const cx = (X[k] - X[u0]) * dz - (Z[k] - Z[u0]) * dx; if (cx * cx > EPS_P * EPS_P * l2) continue;
          best = k; bt = t;
        }
        if (best < 0) break;
        if (ne + 2 > E.length) { const Y = new Int32Array(2 * E.length); Y.set(E); this.E = E = Y; }
        E[ne++] = u; E[ne++] = best; u = best; tc = bt;
      }
      if (ne + 2 > E.length) { const Y = new Int32Array(2 * E.length); Y.set(E); this.E = E = Y; }
      E[ne++] = u; E[ne++] = v;
    }
    // an edge two pieces share (once each way) is inside: cancel it
    for (let i = 0; i < ne; i += 2) if (E[i] >= 0) for (let j = i + 2; j < ne; j += 2) if (E[j] === E[i + 1] && E[j + 1] === E[i]) { E[i] = E[j] = -1; break; }
    const nx = this.next; nx.fill(-1, 0, np);
    let left = 0;
    for (let i = 0; i < ne; i += 2) if (E[i] >= 0) { if (nx[E[i]] >= 0) return -1; nx[E[i]] = E[i + 1]; left++; } // a corner two loops touch at: fall back
    // the loops, straight-through corners dropped
    let LP = this.LP, nl = 0, nt = 0, sum = 0, nlo = 0;
    if (LP.length < left + 4) { this.LP = LP = new Int32Array(2 * left + 8); this.LO = new Int32Array(2 * left + 8); }
    const lo = this.LO;
    for (let i = 0; i < ne; i += 2) {
      if (E[i] < 0 || nx[E[i]] < 0) continue;
      const s0 = nl; let k = E[i], steps = 0;
      while (nx[k] >= 0) { LP[nl++] = k; const m = nx[k]; nx[k] = -1; k = m; if (++steps > left) return -1; }
      if (k !== E[i]) return -1; // not closed
      let n = nl - s0;
      for (let changed = true; changed && n >= 3;) {
        changed = false;
        for (let j = 0; j < n && n >= 3; j++) {
          const p = LP[s0 + (j + n - 1) % n], q = LP[s0 + j], r = LP[s0 + (j + 1) % n];
          const cr = (X[q] - X[p]) * (Z[r] - Z[p]) - (Z[q] - Z[p]) * (X[r] - X[p]), l2 = (X[r] - X[p]) ** 2 + (Z[r] - Z[p]) ** 2;
          if (cr * cr <= EPS_P * EPS_P * l2) { LP.copyWithin(s0 + j, s0 + j + 1, s0 + n); n--; j--; changed = true; }
        }
      }
      nl = s0 + n;
      if (n < 3) { nl = s0; continue; }
      this.area(LP, s0, n); if (this.ar < 0) return -1; // a hole: fall back to the pieces
      lo[nlo++] = s0; lo[nlo++] = n;
    }
    for (let h = 0; h < nlo; h += 2) { const r = this.clip(lo[h], lo[h + 1], nt); if (r < 0) return -1; nt = r; }
    const T = this.TRI;
    for (let i = 0; i < nt; i++) { const p = T[3 * i], q = T[3 * i + 1], r = T[3 * i + 2]; sum += ((X[q] - X[p]) * (Z[r] - Z[p]) - (Z[q] - Z[p]) * (X[r] - X[p])) / 2; }
    return Math.abs(sum - area) < 1e-4 + 1e-6 * area ? nt : -1;
  }
  /** Ear clipping of counter-clockwise loop LP[s..s+n] into TRI from nt: the new count, or -1. */
  clip(s, n, nt) {
    const LP = this.LP, X = this.X, Z = this.Z;
    const left = (p, q, r, e) => (X[q] - X[p]) * (Z[r] - Z[p]) - (Z[q] - Z[p]) * (X[r] - X[p]) > e; // r left of p-q by more than e
    while (n > 3) {
      let ok = false;
      for (let j = 0; j < n; j++) {
        const p = LP[s + (j + n - 1) % n], q = LP[s + j], r = LP[s + (j + 1) % n];
        if (!left(p, q, r, 1e-12)) continue;
        let inside = false;
        for (let m = 0; m < n && !inside; m++) {
          const k = LP[s + m]; if (k === p || k === q || k === r) continue;
          inside = left(p, q, k, -1e-12) && left(q, r, k, -1e-12) && left(r, p, k, -1e-12);
        }
        if (inside) continue;
        this.tri(nt++, p, q, r); LP.copyWithin(s + j, s + j + 1, s + n); n--; ok = true; break;
      }
      if (!ok) return -1;
    }
    this.tri(nt++, LP[s], LP[s + 1], LP[s + 2]);
    return nt;
  }
}
