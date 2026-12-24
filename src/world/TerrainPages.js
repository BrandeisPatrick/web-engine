// The ground of a large hilly map: GroundSurface's height field (Terrain.js) worked out a page at a time, on first use.
//
// GroundSurface fills its whole lattice at load. At 5 m a 20 x 18 km map is 15 million heights (60 MB and several
// seconds), most of them never read. Here a page (32 x 32 cells, 160 m) is worked out when something first asks for a
// height on it, from three layers in this order:
//   1. the terrain (Terrain.rawHeightAt);
//   2. the pads: level ground a site needs (a pond, a forecourt, a car park), met by a slope `blend` metres wide;
//   3. the ground roads' corridors, flattened to their smoothed centre lines as GroundSurface.applyCorridors does.
// A page is a pure function of those layers, so the least recently made ones are dropped past `maxPages` and worked out
// again if they are needed; corridors added to the ones before drop only the pages they reach. A load reads the ground of
// the whole map over and over (roads, sidewalks, trees, lanes), so it keeps up to 12,000 pages (50 MB: Atlanta reads
// 11,400; with 6,000 it made each 2.6 times, a second of its load); settle() leaves a drive the few around it. Everything
// that reads a GroundSurface (heightAt, topAt, normalAt, drapePolygon, a cutting) reads this one the same way. GroundLod.js
// draws it.
import { GroundSurface } from './Terrain.js';
import { clamp, pointInRing } from './geom.js';

export const PAGE = 32;           // cells along a page's side
const W = PAGE + 1;               // heights along it: the next page's first row and column too, so a cell is in one page
const SEG = 4;                    // numbers kept per corridor point: x, z, height, hold; segment i runs from point i to point i + 1
const HOLD = 400;                 // how much more a held corridor (a bridge's approach) counts than the roads beside it
export const HELD = 5;            // m its core reaches past its paving
const smooth01 = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** Items by the pages their boxes touch: items of page p are list[at[p]] .. list[at[p + 1] - 1]. */
export function pageIndex(count, n, boxOf) {
  const at = new Uint32Array(count + 1), box = [0, 0, 0, 0];
  const each = (fn) => { for (let i = 0; i < n; i++) { boxOf(i, box); for (let k = box[1]; k <= box[3]; k++) for (let j = box[0]; j <= box[2]; j++) fn(i, j, k); } };
  return { at, fill(px) {
    each((i, j, k) => { at[k * px + j + 1]++; });
    for (let p = 0; p < count; p++) at[p + 1] += at[p];
    const list = new Uint32Array(at[count]), next = at.slice(0, count);
    each((i, j, k) => { list[next[k * px + j]++] = i; });
    return { at, list }; // (without fill: its closure holds what boxOf read, the corridors as they were given)
  } };
}

export class PagedSurface extends GroundSurface {
  /**
   * @param {import('./Terrain.js').Terrain} terrain
   * @param {{ minX: number, minZ: number, maxX: number, maxZ: number }} box
   * @param {{ cell?: number, minHeight?: number, pads?: Array<{ p: number[][], y?: number, blend?: number }>, maxPages?: number }} [o]
   */
  constructor(terrain, box, { cell = 5, minHeight = 0, pads = [], maxPages = 12000 } = {}) {
    super(terrain, [], { minHeight });
    const S = PAGE * cell, x0 = Math.floor(box.minX / S) * S, z0 = Math.floor(box.minZ / S) * S;
    this.px = Math.ceil((box.maxX - x0) / S); this.pz = Math.ceil((box.maxZ - z0) / S);
    const nx = this.px * PAGE + 1, nz = this.pz * PAGE + 1;
    // the one level the other modules read (drapePolygon, Cutting): its heights by at(i, k) in place of an array
    this.level = { index: 0, cell, x0, z0, nx, nz, x1: x0 + (nx - 1) * cell, z1: z0 + (nz - 1) * cell, at: (i, k) => this.at(i, k) };
    this.levels = [this.level];
    this.cell = cell; this.paged = true; this.maxPages = maxPages;
    this.pages = new Array(this.px * this.pz).fill(null); this.order = []; this.made = 0;
    this.segs = new Float32Array(0); this.wide = new Float32Array(0); this.wideOf = new Uint16Array(0); this.segIndex = null; // (wide: core, blend of the corridors, wideOf[i]: segment i's)
    this._had = null; // while loading: the corridors packed so far ({ list, wide, widths, none: the points no segment runs from })
    this.setPads(pads);
  }

  init() {}
  finalize() {}
  _drop() { this.pages.fill(null); this.order.length = 0; }

  /** The page columns and rows a box touches, kept on the map. */
  _pageBox(minX, minZ, maxX, maxZ, out) {
    const L = this.level, S = PAGE * this.cell;
    out[0] = clamp(Math.floor((minX - L.x0) / S), 0, this.px - 1); out[2] = clamp(Math.floor((maxX - L.x0) / S), 0, this.px - 1);
    out[1] = clamp(Math.floor((minZ - L.z0) / S), 0, this.pz - 1); out[3] = clamp(Math.floor((maxZ - L.z0) / S), 0, this.pz - 1);
  }

  /** Level sites. A pad without a height takes the mean of the terrain along its outline. */
  setPads(pads) {
    this.pads = (pads || []).filter((q) => q && q.p && q.p.length > 2).map(({ p, y, blend = 14 }) => {
      const b = [Infinity, Infinity, -Infinity, -Infinity];
      let sum = 0, n = 0;
      for (let i = 0; i < p.length; i++) {
        const [ax, az] = p[i], [bx, bz] = p[(i + 1) % p.length], m = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 8));
        b[0] = Math.min(b[0], ax); b[1] = Math.min(b[1], az); b[2] = Math.max(b[2], ax); b[3] = Math.max(b[3], az);
        for (let j = 0; j < m; j++) { sum += this.terrain.rawHeightAt(ax + (bx - ax) * j / m, az + (bz - az) * j / m); n++; }
      }
      return { p, blend, y: Math.max(this.minHeight, y ?? sum / n), b, free: y == null }; // (free: the roads may move it, RoadNetwork.levelSites)
    });
    const P = this.pads;
    this.padIndex = P.length ? pageIndex(this.px * this.pz, P.length, (i, o) => { const { b, blend: r } = P[i]; this._pageBox(b[0] - r, b[1] - r, b[2] + r, b[3] + r, o); }).fill(this.px) : null;
    this._drop();
  }

  _padded(x, z, h, page) {
    const { at, list } = this.padIndex;
    for (let q = at[page]; q < at[page + 1]; q++) {
      const P = this.pads[list[q]], b = P.b, r = P.blend;
      if (x < b[0] - r || x > b[2] + r || z < b[1] - r || z > b[3] + r) continue;
      let w = 1;
      if (!pointInRing(x, z, P.p)) {
        let d2 = r * r;
        for (let i = 0; i < P.p.length; i++) {
          const [ax, az] = P.p[i], [bx, bz] = P.p[(i + 1) % P.p.length], dx = bx - ax, dz = bz - az;
          const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1), ex = ax + dx * t - x, ez = az + dz * t - z;
          d2 = Math.min(d2, ex * ex + ez * ez);
        }
        w = 1 - smooth01(Math.sqrt(d2) / r);
      }
      h += (P.y - h) * w;
    }
    return h;
  }

  _pageOf(x, z) {
    const L = this.level, S = PAGE * this.cell;
    return clamp(Math.floor((z - L.z0) / S), 0, this.pz - 1) * this.px + clamp(Math.floor((x - L.x0) / S), 0, this.px - 1);
  }

  /** The ground before the roads: terrain and pads (a road's profile is smoothed from it). */
  baseAt(x, z) {
    let h = this.terrain.rawHeightAt(x, z);
    if (this.padIndex) h = this._padded(x, z, h, this._pageOf(x, z));
    return h > this.minHeight ? h : this.minHeight;
  }

  /**
   * The ground roads (GroundSurface.applyCorridors' list), packed and indexed by page; hold: per point 0 to 1, the ground
   * there is this road's, whatever runs beside it. While loading a list is only added to (the roads, then the decks'
   * approaches too, then the same once more; a corridor stays as it was given): what is packed stays, and so do the pages
   * no new corridor reaches.
   */
  applyCorridors(list) {
    const had = this._had, more = !!had && had.list.length <= list.length && had.list.every((C, i) => C === list[i]), was = this.segIndex;
    if (more && had.list.length === list.length) return;
    const from = more ? had.list.length : 0, n0 = more ? this.wideOf.length : 0;
    let n = n0;
    for (let c = from; c < list.length; c++) n += list[c].pts.length;
    const G = new Float32Array(n * SEG), of = new Uint16Array(n), wide = more ? had.wide : [], widths = more ? had.widths : new Map(), none = new Uint8Array(n);
    if (more) { G.set(this.segs); of.set(this.wideOf); none.set(had.none); }
    this.segs = G; this.wideOf = of; n = n0;
    for (let c = from; c < list.length; c++) {
      const { pts, hs, core, blend, hold } = list[c], k = `${core},${blend}`; let w = widths.get(k);
      if (w === undefined) { widths.set(k, (w = wide.length / 2)); wide.push(core, blend); }
      for (let s = 0; s < pts.length; s++, n++) {
        const a = pts[s], b = pts[s + 1], o = SEG * n;
        G[o] = a[0]; G[o + 1] = a[1]; G[o + 2] = hs[s]; if (hold) G[o + 3] = hold[s];
        of[n] = w;
        if (!b || (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 < 1e-6) none[n] = 1; // (no segment from here: a corridor's end, a point twice)
      }
    }
    const D = this.wide = new Float32Array(wide); this._had = { list: list.slice(), wide, widths, none };
    const I = this.segIndex = pageIndex(this.px * this.pz, n, (i, o) => {
      if (none[i]) { o[0] = o[1] = 0; o[2] = o[3] = -1; return; }
      const q = i * SEG, r = D[2 * of[i]] + D[2 * of[i] + 1] + this.cell; // (a cell more: a page holds its neighbours' first row too)
      this._pageBox(Math.min(G[q], G[q + 4]) - r, Math.min(G[q + 1], G[q + 5]) - r, Math.max(G[q], G[q + 4]) + r, Math.max(G[q + 1], G[q + 5]) + r, o);
    }).fill(this.px);
    if (!more) this._drop();
    else this.order = this.order.filter((p) => I.at[p + 1] - I.at[p] === was.at[p + 1] - was.at[p] || (this.pages[p] = null));
  }

  /**
   * The ground as it is now in some boxes ([x0, z0, x1, z1]), to tell where the next applyCorridors moves it -> moved():
   * a function of a lattice in one of those boxes ({ x0, z0, cell }, its columns i .. i + w - 1 and rows k .. k + rows - 1)
   * that calls fn(n, before, after), topAt at the lattice's point n, wherever a corner of the ground's cell there has moved.
   */
  held(boxes) {
    const L = this.level, was = [], col = (x) => clamp(Math.floor((x - L.x0) / this.cell), 0, L.nx - 2), row = (z) => clamp(Math.floor((z - L.z0) / this.cell), 0, L.nz - 2);
    for (const [x0, z0, x1, z1] of boxes) for (let k = row(z0) >> 5; k <= row(z1) >> 5; k++) for (let j = col(x0) >> 5; j <= col(x1) >> 5; j++) was[k * this.px + j] ||= this.page(j, k);
    return () => {
      const cells = []; // page -> its cells with a moved corner (null: none)
      was.forEach((a, p) => {
        const b = this.page(p % this.px, Math.floor(p / this.px)); let C = null;
        if (a !== b) for (let k = 0, n = 0; k < PAGE; k++, n++) for (let i = 0; i < PAGE; i++, n++) if (a[n] !== b[n] || a[n + 1] !== b[n + 1] || a[n + W] !== b[n + W] || a[n + W + 1] !== b[n + W + 1]) (C ||= new Uint8Array(PAGE * PAGE))[k * PAGE + i] = 1;
        cells[p] = C;
      });
      return ({ x0, z0, cell }, i, k, w, rows, fn) => {
        const at = Int32Array.from({ length: w }, (_, c) => col(x0 + (i + c) * cell)), now = this.pages;
        for (let r = 0, n = 0; r < rows; r++) for (let z = z0 + (k + r) * cell, q = row(z), c = 0; c < w; c++, n++) {
          const C = cells[(q >> 5) * this.px + (at[c] >> 5)]; if (!C || !C[(q & 31) * PAGE + (at[c] & 31)]) continue;
          const x = x0 + (i + c) * cell; this.pages = was;
          const a = this.topAt(x, z); this.pages = now;
          fn(n, a, this.topAt(x, z));
        }
      };
    };
  }

  /** After a load: at most `keep` pages from here on, the latest made (a drive reads the ground round it, a load the whole map). */
  settle(keep) {
    this.maxPages = Math.min(this.maxPages, keep); this._had = null;
    for (const p of this.order.splice(0, Math.max(0, this.order.length - keep))) this.pages[p] = null;
  }

  /** The page of heights (pj, pk), worked out now if it is not kept. */
  page(pj, pk) {
    const p = pk * this.px + pj;
    return this.pages[p] || this._make(p, pj, pk);
  }

  _make(p, pj, pk) {
    const L = this.level, c = this.cell, h = new Float32Array(W * W);
    this.sample(L.x0 + pj * PAGE * c, L.z0 + pk * PAGE * c, c, W, h);
    if (this.order.length >= this.maxPages) this.pages[this.order.shift()] = null;
    this.order.push(p); this.pages[p] = h; this.made++;
    return h;
  }

  /**
   * The heights of n x n points `step` metres apart from (x0, z0), row by row into `h`: a page's, or a coarser lattice for
   * the far ground (which so makes no pages). Within a corridor's core a height is the mean of the roads near it, the
   * nearest counting most, so a side street meets a sloping one without pulling its lanes up; past the core it eases
   * back to the ground.
   */
  sample(x0, z0, step, n, h) {
    const w = (n - 1) * step, box = this._box || (this._box = [0, 0, 0, 0]), I = this.segIndex, P = this.padIndex, low = this.minHeight;
    this.terrain.fill(x0, z0, step, n, h);
    this._pageBox(x0, z0, x0 + w, z0 + w, box);
    const [j0, k0, j1, k1] = box, any = (X) => { for (let k = k0; k <= k1; k++) if (X.at[k * this.px + j1 + 1] > X.at[k * this.px + j0]) return true; return false; };
    if (P && any(P)) for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) { const x = x0 + i * step, z = z0 + k * step; h[k * n + i] = this._padded(x, z, h[k * n + i], this._pageOf(x, z)); }
    for (let j = n * n - 1; j >= 0; j--) if (h[j] < low) h[j] = low;
    if (!I || !any(I)) return h;
    const N2 = n * n, A = scratch(N2), sw = A[0].fill(0, 0, N2), sh = A[1].fill(0, 0, N2), mw = A[2].fill(0, 0, N2), G = this.segs, D = this.wide, one = j0 === j1 && k0 === k1;
    if (!one && (!this._seen || this._seen.length < G.length / SEG)) { this._seen = new Uint32Array(G.length / SEG); this._mark = 0; }
    const seen = this._seen, mark = one ? 0 : ++this._mark; // (a segment is on the list of every page it touches: counted once)
    for (let pk = k0; pk <= k1; pk++) for (let q = I.at[pk * this.px + j0], e = I.at[pk * this.px + j1 + 1]; q < e; q++) {
      const s = I.list[q];
      if (!one) { if (seen[s] === mark) continue; seen[s] = mark; }
      const o = s * SEG, w = 2 * this.wideOf[s], ax = G[o], az = G[o + 1], dx = G[o + 4] - ax, dz = G[o + 5] - az, ha = G[o + 2], dh = G[o + 6] - ha, core = D[w], blend = D[w + 1], ka = G[o + 3], dk = G[o + 7] - ka, R = core + blend, L2 = dx * dx + dz * dz;
      const i0 = Math.max(0, Math.ceil((Math.min(ax, ax + dx) - R - x0) / step)), i1 = Math.min(n - 1, Math.floor((Math.max(ax, ax + dx) + R - x0) / step));
      const r0 = Math.max(0, Math.ceil((Math.min(az, az + dz) - R - z0) / step)), r1 = Math.min(n - 1, Math.floor((Math.max(az, az + dz) + R - z0) / step));
      const R2 = R * R, held = ka > 0 || ka + dk > 0;
      for (let k = r0; k <= r1; k++) for (let z = z0 + k * step, across = (z - az) * dz, i = i0, j = k * n + i0; i <= i1; i++, j++) {
        const x = x0 + i * step;
        const t0 = ((x - ax) * dx + across) / L2, t = t0 < 0 ? 0 : t0 > 1 ? 1 : t0;
        const ex = ax + dx * t - x, ez = az + dz * t - z, d2 = ex * ex + ez * ez;
        if (d2 >= R2) continue;
        const d = Math.sqrt(d2), f = 1 - d / R;
        let v = f * f + 1e-4;
        if (held) { // (level across the road that holds it: the segment square to the point, not the ones before and after; beside another such road, the nearer paving's)
          const past = (t0 - t) * (t0 - t) * L2, e = d <= core - HELD ? 1 : 1 - (d - core + HELD) / (HELD + blend), e2 = e * e, e4 = e2 * e2;
          v *= 1 + (HOLD * (ka + dk * t) * e4 * e4) / (1 + past * past);
        }
        sw[j] += v; sh[j] += v * (ha + dh * t);
        if (mw[j] < 1) { const m = d <= core ? 1 : 1 - smooth01((d - core) / blend); if (m > mw[j]) mw[j] = m; } // (1 is the most)
      }
    }
    for (let j = 0; j < N2; j++) if (mw[j] > 0) { const y = h[j] + (sh[j] / sw[j] - h[j]) * mw[j]; h[j] = y > low ? y : low; }
    return h;
  }

  /** The height of lattice point (i, k). */
  at(i, k) {
    const L = this.level;
    i = clamp(i, 0, L.nx - 1); k = clamp(k, 0, L.nz - 1);
    const pj = Math.min(i >> 5, this.px - 1), pk = Math.min(k >> 5, this.pz - 1);
    return this.page(pj, pk)[(k - pk * PAGE) * W + i - pj * PAGE];
  }

  /** Height of the ground before any cutting: its two triangles per cell, as GroundLod draws them. */
  topAt(x, z) { const L = this.level; return this._top((x - L.x0) / this.cell, (z - L.z0) / this.cell); }
  /** topAt at (fx, fz) cells from the lattice's corner. */
  _top(fx, fz) {
    const L = this.level;
    const i = clamp(Math.floor(fx), 0, L.nx - 2), k = clamp(Math.floor(fz), 0, L.nz - 2), tx = clamp(fx - i, 0, 1), tz = clamp(fz - k, 0, 1);
    const h = this.page(i >> 5, k >> 5), r = (k & 31) * W + (i & 31), h00 = h[r], h11 = h[r + W + 1];
    return tx >= tz ? h00 + (h[r + 1] - h00) * tx + (h11 - h[r + 1]) * tz : h00 + (h11 - h[r + W]) * tx + (h[r + W] - h00) * tz;
  }

  heightAt(x, z) { return this.cut && this.cut.inside(x, z) ? this.cut.floorAt(x, z) : this.topAt(x, z); }
  levelAt() { return this.level; }

  /** GroundSurface's normal: the ground's four heights by their places on the lattice. */
  normalAt(x, z, out = [0, 1, 0]) {
    if (this.cut && this.cut.inside(x, z)) return super.normalAt(x, z, out);
    const L = this.level, e = this.cell, fx = (x - L.x0) / e, fz = (z - L.z0) / e;
    const dx = (this._top((x + e - L.x0) / e, fz) - this._top((x - e - L.x0) / e, fz)) / (2 * e);
    const dz = (this._top(fx, (z + e - L.z0) / e) - this._top(fx, (z - e - L.z0) / e)) / (2 * e);
    const l = Math.hypot(dx, 1, dz);
    out[0] = -dx / l; out[1] = 1 / l; out[2] = -dz / l;
    return out;
  }
}

let ROOM = null;
const scratch = (n) => (ROOM && ROOM[0].length >= n ? ROOM : (ROOM = [new Float64Array(n), new Float64Array(n), new Float64Array(n)]));
export { SEG as SEGMENT };
