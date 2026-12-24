// Generic spatial acceleration structures (no THREE, no DOM; runs in Node):
//   ColliderGrid  uniform-grid hash of axis-aligned boxes {minX,minY,maxX,maxY,minZ,maxZ,kind} + DDA ray traversal;
//                 page(size) keeps them per sector, packed, and focus(x, z) holds only the sectors near a point live
//   polygonToBoxes  footprint polygon (with holes) -> merged axis-aligned strips
//   SegmentHash   hash of 2D segments with payload (road/bridge surfaces, nearest-road queries); pack() -> the same
//                 hash for reading only, as numbers (PackedSegments: the ground roads under the wheels once loaded)
//   Raster        byte mask over a rectangle with polygon scanline fill
//   PagedRaster   the same cells (bytes, or heights) kept in square pages, allocated only where asked or written (a
//                 long thin map's box); pack() keeps the far byte pages run-length packed
//   MinHeap       binary min-heap keyed by number

import { releaseArray } from '../core/arrays.js';

const KEY_OFF = 2048;
/** Sort an array of numbers ascending in place (a scanline's crossings, most a few): Array.prototype.sort copies its array on every call. */
function sortShort(a) {
  if (a.length > 24) return a.sort((p, q) => p - q);
  for (let i = 1; i < a.length; i++) { const v = a[i]; let j = i - 1; while (j >= 0 && a[j] > v) { a[j + 1] = a[j]; j--; } a[j + 1] = v; }
  return a;
}
const cellKey = (i, k) => (i + KEY_OFF) * 4096 + (k + KEY_OFF);

const boxAt = (B, o, kind) => ({ minX: B[o], minY: B[o + 1], maxX: B[o + 2], maxY: B[o + 3], minZ: B[o + 4], maxZ: B[o + 5], kind, nx: B[o + 6], nz: B[o + 7] });
const sector = (room) => ({ n: 0, B: new Float64Array(8 * room), K: new Uint16Array(room), minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity, live: false, objs: null, stale: false, packed: false, from: -1 }); // (from: where its boxes start in the load's order while they are only there yet, ColliderGrid._make)
/** A list's boxes handed back (Atlanta's: 0.1 GB): nothing reads it any more. */
function releaseList(L) { if (!L) return; for (const a of L.B) releaseArray(a); for (const a of L.K) releaseArray(a); L.B = []; L.K = []; L.made.clear(); }

/** Sector s packed (packBoxes), its doubles handed back. */
function packSector(s, P) {
  if (s.packed || !s.n) return;
  const old = s.B, K = s.K.subarray(0, s.n), B = packBoxes(old, s.n);
  if (!B) return;
  s.B = B; s.K = P.kinds.length <= 256 ? Uint8Array.from(K) : K.slice(); s.packed = true;
  releaseArray(old);
}

// A sector's boxes packed: whole numbers of 1/1024 m (a number moves by at most half a millimetre, once: packed again it
// is the same; a face normal's of 2 ** -20). Neighbours in a sector are mostly pieces of one wall, one rail or one
// footprint, so a number is close to what the boxes before it say: the same again, one step on from the last two, the
// last box's other side, or as wide as the last. Each is kept as the best of three such guesses and how far off it is,
// in 0, 1, 2 or 3 bytes (a sector is 18 bits wide), or else as itself in 4. A box starts with its eight 4-bit codes
// (guess * 4 + bytes, RAW: itself), or one byte SAME when they are the box before's.
const RAW = 12, SAME = 0xff, GRID = 1024, FACE = 1048576, FAR = 2 ** 30;
/** Guess k of number j of the box at W[o] (minX, minY, maxX, maxY, minZ, maxZ, nx, nz; two boxes stand before it). */
function guess(W, o, j, k) {
  if (k === 0) return j === 5 ? W[o + 4] + (W[o + 2] - W[o]) : W[o + j - 8];
  if (k === 1) return 2 * W[o + j - 8] - W[o + j - 16];
  if (j < 2) return W[o + j - 6];
  if (j < 4) return W[o + j - 2] + (W[o + j - 8] - W[o + j - 10]);
  return j === 4 ? W[o - 3] : j === 5 ? W[o + 4] + (W[o - 3] - W[o - 4]) : 0;
}
/** @param {Float64Array} B  n boxes, 8 numbers each @returns {Uint8Array|null} null: a number too large for the grid (they stay as they are) */
function packBoxes(B, n) {
  const W = new Float64Array(8 * (n + 2)), out = new Uint8Array(n * 36), codes = new Uint8Array(4), last = new Uint8Array(4);
  for (let i = 0; i < 8 * n; i++) { const v = Math.round(B[i] * ((i & 7) < 6 ? GRID : FACE)); if (!(v < FAR && v > -FAR)) return null; W[i + 16] = v; }
  let at = 0;
  for (let i = 0, o = 16; i < n; i++, o += 8) {
    const head = at;
    at += 4;
    for (let j = 0; j < 8; j++) {
      const v = W[o + j];
      let code = RAW, off = v, size = 4;
      for (let k = 0; k < 3 && size; k++) {
        const d = v - guess(W, o, j, k), q = d === 0 ? 0 : d >= -128 && d < 128 ? 1 : d >= -32768 && d < 32768 ? 2 : d >= -8388608 && d < 8388608 ? 3 : 4;
        if (q < size) { size = q; code = 4 * k + q; off = d; }
      }
      for (let c = 0; c < size; c++) out[at++] = off >> 8 * c;
      if (j & 1) codes[j >> 1] |= code << 4; else codes[j >> 1] = code;
    }
    if (i && codes[0] === last[0] && codes[1] === last[1] && codes[2] === last[2] && codes[3] === last[3]) { out[head] = SAME; out.copyWithin(head + 1, head + 4, at); at -= 3; }
    else { out.set(codes, head); last.set(codes); }
  }
  return out.slice(0, at);
}
/** @param {Uint8Array} C  packBoxes' @returns {Float64Array} the n boxes */
function unpackBoxes(C, n) {
  const W = new Float64Array(8 * (n + 2)), codes = new Uint8Array(4);
  let at = 0;
  for (let i = 0, o = 16; i < n; i++, o += 8) {
    if (C[at] === SAME) at++; else for (let c = 0; c < 4; c++) codes[c] = C[at++];
    for (let j = 0; j < 8; j++) {
      const code = (j & 1 ? codes[j >> 1] >> 4 : codes[j >> 1] & 15);
      if (code === RAW) { W[o + j] = C[at] | C[at + 1] << 8 | C[at + 2] << 16 | C[at + 3] << 24; at += 4; continue; }
      const size = code & 3;
      const d = size === 0 ? 0 : size === 1 ? C[at] << 24 >> 24 : size === 2 ? (C[at] | C[at + 1] << 8) << 16 >> 16 : (C[at] | C[at + 1] << 8 | C[at + 2] << 16) << 8 >> 8;
      W[o + j] = guess(W, o, j, code >> 2) + d;
      at += size;
    }
  }
  const B = W.subarray(16);
  for (let i = 0; i < B.length; i++) B[i] /= (i & 7) < 6 ? GRID : FACE;
  return B;
}

const PART = 16384; // boxes in one part of a grid's list
/**
 * Uniform-grid spatial hash of axis-aligned boxes {minX,minY,maxX,maxY,minZ,maxZ,kind,nx,nz} (nx, nz: a wall piece's
 * face normal, else 0). The boxes are a list of numbers until something reads `boxes` (every one is an object from
 * then on); query() makes objects of the ones it returns, and indexes the list on its first call.
 *
 * Paging (a map larger than what is near the player): page(size) keeps every box in the sector (size x size m
 * squares) of its centre, packed (8 numbers and a kind each, about 70 bytes instead of about 400 as an indexed object;
 * after compact() about 13, packBoxes), and empties the live grid; focus(x, z, radius, keep) then holds live the
 * sectors whose boxes come within `radius` of (x, z), and lets go of those past radius + keep once they are as many
 * boxes as the rest (one rebuild of the live grid in place of many small ones). A box added after page() goes to its
 * sector, and live at once if the sector is. page(size, true) (a world about to load): every box live until the first
 * focus, so the load's queries and its readers of `boxes` (in the order added) see every box, and the first focus only
 * lets go of the far ones. `boxes`, `query` and `raycast` see the live boxes only. `epoch` grows when boxes leave: an
 * index into `boxes` kept from before is void (DynamicsWorld and its coupling re-adopt the grid then).
 */
export class ColliderGrid {
  constructor(cellSize = 32) {
    this.cell = cellSize;
    this.cells = new Map();
    this._stamp = new Uint32Array(1024);
    this._q = 0;
    this.epoch = 0;
    this._kinds = []; this._kindOf = new Map();
    /** @type {null|{ n: number, B: Float64Array[], K: Uint16Array[], made: Map<number, any> }} the boxes as numbers, PART a part, and the objects query() made of them */
    this._list = { n: 0, B: [], K: [], made: new Map() };
    /** @type {any[]|null} the live boxes; null: only the list yet */
    this._boxes = null;
    this._indexed = 0; // boxes of the list in the cells
    /** @type {null|{ size: number, sectors: Map<number, any>, kinds: any[], kindOf: Map<any, number>, fx: number, fz: number, stored: number, rebuilds: number, loading: boolean, fresh: boolean, packs: boolean, order: null|{ turn: Uint32Array, L: any }, loose: any[] }} */
    this.paged = null;
  }
  add(minX, minY, maxX, maxY, minZ, maxZ, kind = 0, nx = 0, nz = 0) {
    if (!(maxX > minX) || !(maxZ > minZ) || !(maxY > minY)) return -1;
    if (!(Number.isFinite(minX) && Number.isFinite(minY) && Number.isFinite(maxX) && Number.isFinite(maxY) && Number.isFinite(minZ) && Number.isFinite(maxZ))) return -1;
    const P = this.paged, L = this._list;
    let k = this._kindOf.get(kind);
    if (k === undefined) { k = this._kinds.length; this._kinds.push(kind); this._kindOf.set(kind, k); }
    if (L) {
      const p = Math.floor(L.n / PART), q = L.n % PART, o = 8 * q;
      if (!q) { L.B.push(new Float64Array(8 * PART)); L.K.push(new Uint16Array(PART)); }
      const B = L.B[p]; B[o] = minX; B[o + 1] = minY; B[o + 2] = maxX; B[o + 3] = maxY; B[o + 4] = minZ; B[o + 5] = maxZ; B[o + 6] = nx; B[o + 7] = nz;
      L.K[p][q] = k;
      if (P) { if (P.fresh) this._store(minX, minY, maxX, maxY, minZ, maxZ, k, nx, nz); else P.stored++; }
      if (this._boxes) { L.n++; this._indexed = L.n; return this._index({ minX, minY, maxX, maxY, minZ, maxZ, kind, nx, nz }, null); }
      return L.n++;
    }
    if (P) { // to its sector; live too if the sector is (the index then, else -1)
      const s = this._store(minX, minY, maxX, maxY, minZ, maxZ, k, nx, nz);
      return s.live ? this._index({ minX, minY, maxX, maxY, minZ, maxZ, kind, nx, nz }, s.objs) : -1;
    }
    return this._index({ minX, minY, maxX, maxY, minZ, maxZ, kind, nx, nz }, null);
  }
  /** Every box, live or paged out. */
  get count() { return this.paged ? this.paged.stored : this._list ? this._list.n : this._boxes.length; }
  /** The live boxes, in the order added (every one, of a grid not paged or still loading). */
  get boxes() {
    if (this._boxes) return this._boxes;
    const L = this._list, out = this._boxes = new Array(L.n);
    for (let i = 0; i < L.n; i++) out[i] = this._listed(i);
    this._reindex(L.n);
    L.made.clear();
    if (!this.paged) this._list = null; // (a paged grid's list is what its sectors are made from)
    return out;
  }
  /** Box i of the list as an object, the same one each time. */
  _listed(i) {
    const L = this._list; let b = L.made.get(i);
    if (!b) { const o = 8 * (i % PART), p = Math.floor(i / PART); b = boxAt(L.B[p], o, this._kinds[L.K[p][i % PART]]); if (!this._boxes) L.made.set(i, b); }
    return b;
  }
  /** fn(minX, minY, maxX, maxY, minZ, maxZ, kind) for every live box from index `from` on, no objects made. */
  scan(from, fn) {
    if (this._boxes) { for (let i = from; i < this._boxes.length; i++) { const b = this._boxes[i]; fn(b.minX, b.minY, b.maxX, b.maxY, b.minZ, b.maxZ, b.kind); } return; }
    const L = this._list;
    for (let i = from; i < L.n; i++) { const p = Math.floor(i / PART), o = 8 * (i % PART), B = L.B[p]; fn(B[o], B[o + 1], B[o + 2], B[o + 3], B[o + 4], B[o + 5], this._kinds[L.K[p][i % PART]]); }
  }
  /** The list's boxes up to n in the cells. */
  _reindex(n) {
    const L = this._list;
    for (let i = this._indexed; i < n; i++) { const o = 8 * (i % PART), B = L.B[Math.floor(i / PART)]; this._cell(i, B[o], B[o + 2], B[o + 4], B[o + 5]); }
    this._indexed = n;
  }
  _index(b, objs) {
    const idx = this._boxes.length;
    this._boxes.push(b);
    if (objs) objs.push(b);
    this._cell(idx, b.minX, b.maxX, b.minZ, b.maxZ);
    return idx;
  }
  /** Box idx in the cells it touches. */
  _cell(idx, minX, maxX, minZ, maxZ) {
    const c = this.cell;
    const i0 = Math.floor(minX / c), i1 = Math.floor(maxX / c), k0 = Math.floor(minZ / c), k1 = Math.floor(maxZ / c);
    for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) {
      const key = cellKey(i, k);
      let a = this.cells.get(key);
      if (!a) { a = []; this.cells.set(key, a); }
      a.push(idx);
    }
    if (this._stamp.length <= idx) {
      const s = new Uint32Array(this._stamp.length * 2); s.set(this._stamp); this._stamp = s;
    }
  }

  /**
   * Keep the boxes per sector of `size` m from here on (see the class); nothing is live until focus(), or with
   * `loading` every box until the first focus (the boxes already there stay as they are).
   */
  page(size = 256, loading = false) {
    if (this.paged) return this;
    const n = this.count;
    this.paged = { size, sectors: new Map(), kinds: this._kinds, kindOf: this._kindOf, fx: NaN, fz: NaN, stored: 0, rebuilds: 0, loading, fresh: false, packs: false, order: null, loose: [] };
    if (loading) {
      if (!this._list) { // (its boxes are objects: listed again)
        const old = this._boxes; this._list = { n: 0, B: [], K: [], made: new Map() }; this._boxes = null; this.cells = new Map(); this._indexed = 0;
        for (const b of old) this.add(b.minX, b.minY, b.maxX, b.maxY, b.minZ, b.maxZ, b.kind, b.nx, b.nz);
        this._boxes = old; this._reindex(old.length);
      }
      this.paged.stored = n;
      return this;
    }
    for (let i = 0; i < n; i++) { const b = this._boxes ? this._boxes[i] : this._listed(i); this._store(b.minX, b.minY, b.maxX, b.maxY, b.minZ, b.maxZ, this._kindOf.get(b.kind), b.nx, b.nz); }
    this._list = null; this._boxes = []; this.cells = new Map(); this.epoch++;
    this._trim();
    return this;
  }
  /** Defer large static features until the camera first reaches their bounds.
   * The normal sector store then owns their boxes, including later visits.
   * @param {{minX:number, maxX:number, minZ:number, maxZ:number}} bounds
   * @param {() => void} build
   */
  defer(bounds, build) {
    if (!this.paged) return build();
    (this._deferred ||= []).push({ bounds, build });
    this.paged.fx = NaN;
  }
  /** No room left over in the sectors' arrays. */
  _trim() {
    for (const s of this.paged.sectors.values()) {
      if (s.from >= 0) this._make(s);
      if (s.packed || s.n === s.K.length) continue;
      const old = s.B;
      s.B = old.slice(0, s.n * 8);
      s.K = s.K.slice(0, s.n);
      releaseArray(old);
    }
  }
  /** The end of a load: the list's boxes in their sectors (in the order their first boxes were added), each array the size it needs. */
  _sort() {
    const P = this.paged, L = this._list, of = new Uint32Array(L.n), list = [];
    P.loading = false; P.fresh = true; // (the list stays what is live until the first focus)
    for (let i = 0; i < L.n; i++) {
      const o = 8 * (i % PART), B = L.B[Math.floor(i / PART)], key = this._sectorKey(B[o], B[o + 2], B[o + 4], B[o + 5]);
      let s = P.sectors.get(key);
      if (!s) { P.sectors.set(key, (s = sector(0))); s.id = list.push(s) - 1; }
      of[i] = s.id; s.n++;
      if (B[o] < s.minX) s.minX = B[o]; if (B[o + 2] > s.maxX) s.maxX = B[o + 2]; if (B[o + 4] < s.minZ) s.minZ = B[o + 4]; if (B[o + 5] > s.maxZ) s.maxZ = B[o + 5];
    }
    const pack = P.packs, turn = pack ? new Uint32Array(L.n) : null; // (packed one sector at a time: no second copy of every box)
    if (!pack) for (const s of list) { s.B = new Float64Array(8 * s.n); s.K = new Uint16Array(s.n); s.n = 0; }
    else { // the boxes' order by sector: each sector's are made from it when it is asked for, or by packRest()
      const at = new Uint32Array(list.length + 1); for (const s of list) at[s.id + 1] = at[s.id] + s.n;
      const next = at.slice(); for (let i = 0; i < L.n; i++) turn[next[of[i]]++] = i;
      for (const s of list) s.from = at[s.id];
      P.order = { turn, L };
    }
    if (!pack) for (let i = 0; i < L.n; i++) this._put(list[of[i]], i, L);
    for (const s of list) delete s.id;
    releaseArray(of);
  }
  /** Sector s made from the load's list, and packed. */
  _make(s) {
    const P = this.paged, { turn, L } = P.order, n = s.n, a = s.from;
    s.from = -1; s.B = new Float64Array(8 * n); s.K = new Uint16Array(n); s.n = 0;
    for (let q = a; q < a + n; q++) this._put(s, turn[q], L);
    packSector(s, P);
  }
  /** Up to `max` boxes' sectors that are still only in the load's list made; true while there are more. */
  packRest(max = Infinity) {
    const P = this.paged;
    if (!P || !P.order) return false;
    let n = 0;
    for (const s of P.sectors.values()) if (s.from >= 0) { if (n >= max) return true; n += s.n; this._make(s); }
    const { turn, L } = P.order; P.order = null;
    releaseArray(turn); if (this._list !== L) releaseList(L); // (every box is in its sector now: handed back here, not left for a collection in play)
    return false;
  }
  /** Up to `max` of the sectors that boxes were added to since compact() packed again (focus() does one a call): most of them are never live. */
  _tidy(max = Infinity) {
    const L = this.paged.loose;
    for (let n = 0; n < max && L.length; n++) { const s = L.pop(); s.loose = false; packSector(s, this.paged); }
  }
  /** Box i of the list L appended to sector s. */
  _put(s, i, L) {
    const p = Math.floor(i / PART), q = i % PART, o = 8 * q, B = L.B[p], D = s.B, d = 8 * s.n;
    for (let j = 0; j < 8; j++) D[d + j] = B[o + j];
    s.K[s.n++] = L.K[p][q];
  }

  /**
   * Every sector's boxes packed (packBoxes: on a grid of 1/1024 m, about 13 bytes a box in place of 66), from here on also
   * those of a sector let go of. The live grid is untouched. Adding a box reopens just its sector for writing.
   * @param {(step: () => boolean) => void} [later]  at the end of a load: takes the work, to call while it returns true
   *   (core spareJob); a sector asked for before is made then
   */
  compact(later) {
    const P = this.paged;
    if (!P) return;
    P.packs = true;
    if (P.loading) { this._sort(); if (later) later(() => this.packRest(1)); else this.packRest(); return; }
    this.packRest();
    this._trim();
    for (const s of P.sectors.values()) packSector(s, P);
  }
  _sectorKey(minX, maxX, minZ, maxZ) { const S = this.paged.size; return cellKey(Math.floor((minX + maxX) / 2 / S), Math.floor((minZ + maxZ) / 2 / S)); }
  _store(minX, minY, maxX, maxY, minZ, maxZ, k, nx, nz) {
    const P = this.paged, key = this._sectorKey(minX, maxX, minZ, maxZ);
    let s = P.sectors.get(key);
    if (!s) P.sectors.set(key, (s = sector(64)));
    if (s.from >= 0) this._make(s);
    if (s.packed) { const n = s.n; s.B = unpackBoxes(s.B, n); s.K = Uint16Array.from(s.K); s.packed = false; }
    if (P.packs && !s.loose) { s.loose = true; P.loose.push(s); }
    if (s.n === s.K.length) {
      const old = s.B, B = new Float64Array(s.n * 16), K = new Uint16Array(s.K.length * 2);
      B.set(old); K.set(s.K);
      if (old.byteLength >= 16384) releaseArray(old);
      s.B = B; s.K = K;
    }
    const B = s.B, o = s.n * 8;
    B[o] = minX; B[o + 1] = minY; B[o + 2] = maxX; B[o + 3] = maxY; B[o + 4] = minZ; B[o + 5] = maxZ; B[o + 6] = nx; B[o + 7] = nz;
    s.K[s.n++] = k; P.stored++;
    if (minX < s.minX) s.minX = minX; if (maxX > s.maxX) s.maxX = maxX; if (minZ < s.minZ) s.minZ = minZ; if (maxZ > s.maxZ) s.maxZ = maxZ;
    return s;
  }
  /** Sector s live: its boxes as objects in the grid. */
  _open(s) {
    if (s.from >= 0) this._make(s);
    const B = s.packed ? unpackBoxes(s.B, s.n) : s.B;
    s.live = true; s.objs = [];
    for (let q = 0; q < s.n; q++) this._index(boxAt(B, 8 * q, this._kinds[s.K[q]]), s.objs);
  }
  /**
   * Hold live the sectors whose boxes come within `radius` of (x, z) (after page(); looked at again once the point
   * moved 16 m). Returns true when the live grid changed.
   */
  focus(x, z, radius = 320, keep = 160) {
    const P = this.paged;
    if (P && P.loose.length) this._tidy(1);
    if (!P || Math.abs(x - P.fx) + Math.abs(z - P.fz) < 16) return false; // (NaN at first: never less)
    P.fx = x; P.fz = z;
    if (P.loading) this._sort();
    const dist = (s) => Math.hypot(Math.max(s.minX - x, 0, x - s.maxX), Math.max(s.minZ - z, 0, z - s.maxZ));
    if (this._deferred?.length) {
      const jobs = this._deferred;
      let n = 0;
      for (const job of jobs) {
        if (dist(job.bounds) <= radius) job.build();
        else jobs[n++] = job;
      }
      jobs.length = n;
    }
    const first = P.fresh; // the first focus after a load: every box is live, the far sectors' let go of below
    P.fresh = false;
    let stale = 0, held = 0, changed = false;
    for (const s of P.sectors.values()) {
      const d = dist(s);
      if (!s.live && !first) {
        if (d > radius) continue;
        this._open(s); changed = true;
      }
      s.stale = d > radius + keep;
      if (s.stale) stale += s.n; else held += s.n;
    }
    const letGo = stale > Math.max(held, 4096);
    if (first && !letGo) { // a small map: all of it stays live, in the order added
      for (const s of P.sectors.values()) { s.live = true; s.objs = []; }
      for (const b of this.boxes) P.sectors.get(this._sectorKey(b.minX, b.maxX, b.minZ, b.maxZ)).objs.push(b);
    }
    if (first) { const L = this._list; this._list = null; if (!P.order) releaseList(L); } // (packRest's, else)
    if (letGo) { // let go of the far sectors: the live grid again from the sectors held
      this._boxes = []; this.cells = new Map(); this.epoch++; P.rebuilds++;
      // The initial placement pass visits the entire map. Future queries
      // only need stamps for the live sectors. Grow again via _index.
      if (this._stamp.length > 4 * Math.max(held, 4096)) {
        this._stamp = new Uint32Array(2 ** Math.ceil(Math.log2(Math.max(held * 2, 4096))));
      }
      for (const s of P.sectors.values()) {
        if (first) { if (!s.stale) this._open(s); continue; }
        if (!s.live) continue;
        if (s.stale) { s.live = false; s.objs = null; if (P.packs) packSector(s, P); continue; }
        const objs = s.objs; s.objs = [];
        for (const b of objs) this._index(b, s.objs);
      }
      changed = true;
    }
    return changed;
  }
  /** Boxes whose XZ footprint is within `radius` of (x,z). Returned objects are shared: do not mutate. */
  query(x, z, radius, out = []) {
    out.length = 0;
    if (!Number.isFinite(x) || !Number.isFinite(z)) return out;
    const r = Math.max(0, radius || 0);
    const c = this.cell;
    const i0 = Math.floor((x - r) / c), i1 = Math.floor((x + r) / c);
    const k0 = Math.floor((z - r) / c), k1 = Math.floor((z + r) / c);
    if ((i1 - i0 + 1) * (k1 - k0 + 1) > 4096) return out; // absurd radius guard
    if (!this._boxes && this._indexed < this._list.n) this._reindex(this._list.n);
    const q = ++this._q;
    if (q === 0xffffffff) { this._stamp.fill(0); this._q = 1; }
    const st = this._stamp, boxes = this._boxes, L = this._list;
    for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) {
      const a = this.cells.get(cellKey(i, k));
      if (!a) continue;
      for (let j = 0; j < a.length; j++) {
        const bi = a[j];
        if (st[bi] === this._q) continue;
        st[bi] = this._q;
        if (!boxes) { // only the list yet: an object for a box that is in the circle
          const B = L.B[Math.floor(bi / PART)], o = 8 * (bi % PART), dx = x < B[o] ? B[o] - x : x > B[o + 2] ? x - B[o + 2] : 0, dz = z < B[o + 4] ? B[o + 4] - z : z > B[o + 5] ? z - B[o + 5] : 0;
          if (dx * dx + dz * dz <= r * r) out.push(this._listed(bi));
          continue;
        }
        const b = boxes[bi];
        // circle vs rectangle in XZ
        const dx = x < b.minX ? b.minX - x : x > b.maxX ? x - b.maxX : 0;
        const dz = z < b.minZ ? b.minZ - z : z > b.maxZ ? z - b.maxZ : 0;
        if (dx * dx + dz * dz <= r * r) out.push(b);
      }
    }
    return out;
  }
  /**
   * Walk the grid cells crossed by the XZ projection of a ray, near to far (Amanatides-Woo DDA), calling
   * `visit(box, best)` once per box. `dx,dz` are the XZ components of the ray's 3D unit direction, so all
   * distances are along the 3D ray. `visit` returns a hit distance (or Infinity); traversal stops once the
   * next cell starts beyond the best hit. Returns the best hit distance (maxDist when nothing was hit).
   */
  raycast(ox, oz, dx, dz, maxDist, visit) {
    if (!Number.isFinite(ox) || !Number.isFinite(oz) || !(maxDist > 0)) return maxDist;
    const c = this.cell;
    let i = Math.floor(ox / c), k = Math.floor(oz / c);
    const si = dx > 1e-12 ? 1 : dx < -1e-12 ? -1 : 0, sk = dz > 1e-12 ? 1 : dz < -1e-12 ? -1 : 0;
    const tdi = si ? c / Math.abs(dx) : Infinity, tdk = sk ? c / Math.abs(dz) : Infinity;
    let tmi = si > 0 ? ((i + 1) * c - ox) / dx : si < 0 ? (i * c - ox) / dx : Infinity;
    let tmk = sk > 0 ? ((k + 1) * c - oz) / dz : sk < 0 ? (k * c - oz) / dz : Infinity;
    const q = ++this._q;
    if (q === 0xffffffff) { this._stamp.fill(0); this._q = 1; }
    const boxes = this.boxes, st = this._stamp, stamp = this._q; // (the stamps after the boxes: making them may grow it)
    let best = maxDist, tCell = 0;
    for (let guard = 0; guard < 8192 && tCell <= best; guard++) {
      const a = this.cells.get(cellKey(i, k));
      if (a) {
        for (let j = 0; j < a.length; j++) {
          const bi = a[j];
          if (st[bi] === stamp) continue;
          st[bi] = stamp;
          const t = visit(boxes[bi], best);
          if (t < best) best = t;
        }
      }
      if (tmi < tmk) { tCell = tmi; tmi += tdi; i += si; } else { tCell = tmk; tmk += tdk; k += sk; }
      if (tCell === Infinity) break;
    }
    return best;
  }
}

/** Decompose a polygon footprint (with holes) into axis-aligned boxes (scanline strips, merged). */
export function polygonToBoxes(outer, holes, strip = 1.5) {
  let minZ = Infinity, maxZ = -Infinity, minX = Infinity, maxX = -Infinity;
  for (const [x, z] of outer) { if (z < minZ) minZ = z; if (z > maxZ) maxZ = z; if (x < minX) minX = x; if (x > maxX) maxX = x; }
  if (!(maxZ > minZ) || !(maxX > minX)) return [];
  const rings = holes && holes.length ? [outer, ...holes] : [outer];
  // axis-aligned rectangle fast path
  if (outer.length === 4 && (!holes || !holes.length)) {
    let aligned = true;
    for (let i = 0; i < 4; i++) {
      const a = outer[i], b = outer[(i + 1) % 4];
      if (Math.abs(a[0] - b[0]) > 0.3 && Math.abs(a[1] - b[1]) > 0.3) { aligned = false; break; }
    }
    if (aligned) return [[minX, minZ, maxX, maxZ]];
  }
  const n = Math.max(1, Math.ceil((maxZ - minZ) / strip));
  const h = (maxZ - minZ) / n;
  const rows = [];
  const xs = [];
  for (let s = 0; s < n; s++) {
    const z0 = minZ + s * h, z1 = z0 + h;
    const intervals = scan(rings, z0 + h * 0.5, xs); // mid scanline: +-strip/2*slope error on slanted walls
    rows.push({ z0, z1, iv: intervals });
  }
  // merge vertically
  const out = [];
  let open = [];
  for (const row of rows) {
    const next = [];
    for (const iv of row.iv) {
      const m = open.find((o) => Math.abs(o[0] - iv[0]) < 0.35 && Math.abs(o[2] - iv[1]) < 0.35 && !o.used);
      if (m) { m.used = true; m[3] = row.z1; next.push(m); }
      else next.push(Object.assign([iv[0], row.z0, iv[1], row.z1], { used: true }));
    }
    for (const o of open) if (!o.used) out.push([o[0], o[1], o[2], o[3]]);
    for (const o of next) o.used = false;
    open = next;
  }
  for (const o of open) out.push([o[0], o[1], o[2], o[3]]);
  return out.filter((b) => b[2] - b[0] > 0.05 && b[3] - b[1] > 0.05);
}
function scan(rings, z, xs) {
  xs.length = 0;
  for (const r of rings) {
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const zi = r[i][1], zj = r[j][1];
      if ((zi > z) !== (zj > z)) xs.push(r[i][0] + ((z - zi) / (zj - zi)) * (r[j][0] - r[i][0]));
    }
  }
  sortShort(xs);
  const iv = [];
  for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1] - xs[i] > 0.05) iv.push([xs[i], xs[i + 1]]);
  return iv;
}

/** Hash of 2D line segments with payload; used for road/bridge surfaces and nearest-road queries. */
export class SegmentHash {
  constructor(cellSize = 16) {
    this.cell = cellSize;
    this.segs = []; // {ax,az,bx,bz,ha,hb,hw,road}
    this.cells = new Map();
    this.G = new Float64Array(6 * 64); // each segment's ax, az, bx, bz, hw, ext as added: what a query tests, off the objects
    this._stamp = new Uint32Array(1024);
    this._q = 0; // the query's stamp
    this._on = 0; // the queries under way (one asked from another's fn)
    this._ck = new Float64Array(256).fill(NaN); this._ca = new Array(256).fill(undefined); // the cells last read and their lists, by the low bits of i and k: queries come one after another along a road, over a few cells at a time
  }
  /** The segments of cell key k (undefined: none). */
  _cell(k) {
    const s = ((k >> 8) & 240) | (k & 15);
    if (this._ck[s] === k) return this._ca[s];
    this._ck[s] = k;
    return (this._ca[s] = this.cells.get(k));
  }
  add(seg) {
    const idx = this.segs.length, o = 6 * idx;
    this.segs.push(seg);
    if (o === this.G.length) { const old = this.G; this.G = new Float64Array(2 * o); this.G.set(old); }
    const G = this.G; G[o] = seg.ax; G[o + 1] = seg.az; G[o + 2] = seg.bx; G[o + 3] = seg.bz; G[o + 4] = seg.hw; G[o + 5] = seg.ext || 0;
    const c = this.cell, m = seg.hw + 1;
    const i0 = Math.floor((Math.min(seg.ax, seg.bx) - m) / c), i1 = Math.floor((Math.max(seg.ax, seg.bx) + m) / c);
    const k0 = Math.floor((Math.min(seg.az, seg.bz) - m) / c), k1 = Math.floor((Math.max(seg.az, seg.bz) + m) / c);
    for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) {
      const key = cellKey(i, k);
      let a = this.cells.get(key);
      if (!a) { a = []; this.cells.set(key, a); const s = ((key >> 8) & 240) | (key & 15); if (this._ck[s] === key) this._ca[s] = a; }
      a.push(idx);
    }
    if (this._stamp.length < this.segs.length) { const s = new Uint32Array(this._stamp.length * 2); s.set(this._stamp); this._stamp = s; }
    return idx;
  }
  /**
   * Calls fn(seg, t, lateralSigned, dist) for every segment whose ribbon (hw + pad) contains (x,z). Only the arguments fn
   * declares are passed (fn.length: a callback of (seg) or (seg, t) gets no doubles it would not read, each a new heap
   * number when the call is not inlined: tens of millions at a city's load).
   */
  forEachNear(x, z, pad, fn) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    const c = this.cell, G = this.G, st = this._stamp;
    const i0 = Math.floor((x - pad) / c), i1 = Math.floor((x + pad) / c);
    const k0 = Math.floor((z - pad) / c), k1 = Math.floor((z + pad) / c);
    const q = ++this._q;
    if (q === 0xffffffff) { st.fill(0); this._q = 1; }
    let one = i0 === i1 && k0 === k1 && this._on === 0; // (a cell lists a segment once, none to mark as seen)
    let want = -1; // (fn.length, read once a segment is near: a slow read, and most queries find none)
    this._on++;
    for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) {
      const a = this._cell(cellKey(i, k));
      if (a) for (let j = 0, n = a.length; j < n; j++) {
        const si = a[j], o = 6 * si;
        if (!one) { if (st[si] === this._q) continue; st[si] = this._q; }
        // nearSeg's test, here: most of a cell's segments fail it, and a call that is not inlined makes nine heap numbers
        const ax = G[o], az = G[o + 1], dx = G[o + 2] - ax, dz = G[o + 3] - az, r = G[o + 4] + pad, L2 = dx * dx + dz * dz, c = (x - ax) * -dz + (z - az) * dx;
        if (L2 < 1e-6 || c * c > r * r * L2 * SURE) continue;
        const L = Math.sqrt(L2), t = ((x - ax) * dx + (z - az) * dz) / L2, ext = G[o + 5] / L;
        if (t < -ext || t > 1 + ext) continue;
        const lat = c / L;
        if (Math.abs(lat) > r) continue;
        const s = this.segs[si];
        if (want < 0) want = fn.length;
        if (want < 2) fn(s);
        else { const u = t < 0 ? 0 : t > 1 ? 1 : t; if (want === 2) fn(s, u); else if (want === 3) fn(s, u, lat); else fn(s, u, lat, Math.hypot(x - (ax + dx * t), z - (az + dz * t))); }
        if (this._q !== q) one = false; // (fn asked this hash too: by the stamps from here on)
      }
    }
    this._on--;
  }
  /**
   * Whether fn(seg) is true for a segment that may be near a point of the box: every one forEachNear finds at a point in
   * it with this pad is asked, and some more. One look for a run of points where most find nothing.
   */
  someIn(x0, z0, x1, z1, pad, fn) {
    const c = this.cell, i1 = Math.floor((x1 + pad) / c), k0 = Math.floor((z0 - pad) / c), k1 = Math.floor((z1 + pad) / c);
    for (let i = Math.floor((x0 - pad) / c); i <= i1; i++) for (let k = k0; k <= k1; k++) {
      const a = this._cell(cellKey(i, k));
      if (a) for (let j = 0, n = a.length; j < n; j++) if (fn(this.segs[a[j]])) return true;
    }
    return false;
  }
  /**
   * For a run of points in the box: a (x, z, fn) that calls fn(seg) as forEachNear(x, z, 0, fn) does (in its order), of the
   * segments with keep(seg) only. A cell's segments are gone through once, not at every point.
   */
  along(x0, z0, x1, z1, keep) {
    const c = this.cell, G = this.G, kept = new Map();
    let last = NaN, list = null;
    return (x, z, fn) => {
      const key = cellKey(Math.floor(x / c), Math.floor(z / c));
      if (key !== last) {
        last = key; list = kept.get(key);
        if (!list) {
          kept.set(key, (list = []));
          for (const si of this._cell(key) || []) {
            const o = 6 * si, r = G[o + 4] + G[o + 5] + 1e-3;
            if (Math.max(G[o], G[o + 2]) + r < x0 || Math.min(G[o], G[o + 2]) - r > x1 || Math.max(G[o + 1], G[o + 3]) + r < z0 || Math.min(G[o + 1], G[o + 3]) - r > z1) continue;
            if (keep(this.segs[si])) list.push(si);
          }
        }
      }
      for (let j = 0; j < list.length; j++) { const si = list[j], o = 6 * si; nearSeg(this, si, G[o], G[o + 1], G[o + 2], G[o + 3], G[o + 4], G[o + 5], x, z, 0, fn); }
    };
  }
  /**
   * How far (x, z) lies inside the ribbon it is deepest in (m from its edge; negative: beside it, by up to `pad`), or
   * -Infinity where forEachNear finds none; the first ribbon it lies inside is enough (any value >= 0).
   */
  depthAt(x, z, pad) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return -Infinity;
    const c = this.cell, G = this.G, i1 = Math.floor((x + pad) / c), k0 = Math.floor((z - pad) / c), k1 = Math.floor((z + pad) / c);
    let best = -Infinity;
    for (let i = Math.floor((x - pad) / c); i <= i1; i++) for (let k = k0; k <= k1; k++) {
      const a = this._cell(cellKey(i, k));
      if (a) for (let j = 0, n = a.length; j < n; j++) {
        const o = 6 * a[j], e = depthIn(G[o], G[o + 1], G[o + 2], G[o + 3], G[o + 4], G[o + 5], x, z, pad);
        if (e > best) { best = e; if (e >= 0) return e; }
      }
    }
    return best;
  }
  /** forEachNear's segment si, as fn is given it. */
  _seg(si) { return this.segs[si]; }
  /**
   * The hash for reading only, as numbers (PackedSegments): each segment's ax, az, bx, bz, ha, hb, hw, ext, the cells
   * as sorted keys and their segments, in this hash's order (forEachNear visits the same segments in the same order).
   */
  pack() { return new PackedSegments(this); }
}

const U = 1 / 65536, fine = (/** @type {number} */ v) => Math.round(v * 65536);
/**
 * A SegmentHash packed for reading (SegmentHash.pack): a road's segments as a line of points x, z, height (a segment
 * runs from its point to the next one, which the segment after it mostly starts from; whole numbers of 1/65536 m), its hw and ext by a number into
 * a short list (about 18 bytes a segment and 4 a cell it lies in, where an object and its cells' arrays take about
 * 250). forEachNear as SegmentHash's, fn given a view of the segment with ax, az, bx, bz, ha, hb, hw, ext: the same
 * object every call, read it, do not keep it.
 */
export class PackedSegments {
  /** @param {SegmentHash} H */
  constructor(H) {
    const n = H.segs.length, from = this.from = new Uint32Array(n), wide = this.wide = new Uint32Array(n), W = [], widths = new Map();
    let P = new Int32Array(3 * (n + 64)), m = 0, last = null;
    H.segs.forEach((s, i) => {
      if (P.length < m + 6) { const old = P; P = new Int32Array(2 * old.length); P.set(old); }
      if (!last || last.bx !== s.ax || last.bz !== s.az || last.hb !== s.ha) { P[m++] = fine(s.ax); P[m++] = fine(s.az); P[m++] = fine(s.ha); }
      from[i] = m - 3; P[m++] = fine(s.bx); P[m++] = fine(s.bz); P[m++] = fine(s.hb);
      last = s;
      const k = `${s.hw},${s.ext || 0}`; let w = widths.get(k);
      if (w === undefined) { widths.set(k, (w = W.length)); W.push(s.hw, s.ext || 0); }
      wide[i] = w;
    });
    this.P = P.slice(0, m); this.W = Float64Array.from(W);
    if (W.length <= 65536) this.wide = Uint16Array.from(wide);
    const keys = [...H.cells.keys()].sort((a, b) => a - b), at = this.at = new Int32Array(keys.length + 1);
    m = 0; for (const k of keys) m += H.cells.get(k).length;
    const ids = this.ids = new Int32Array(m);
    m = 0; keys.forEach((k, j) => { at[j] = m; for (const i of H.cells.get(k)) ids[m++] = i; });
    at[keys.length] = m;
    this.keys = Int32Array.from(keys);
    this.cell = H.cell; this.count = n;
    this._stamp = new Uint32Array(n); this._q = 0;
    this._v = { ax: 0, az: 0, bx: 0, bz: 0, ha: 0, hb: 0, hw: 0, ext: 0 };
  }
  /** Where cell key k is among the sorted keys, or -1. */
  _find(k) {
    const K = this.keys; let lo = 0, hi = K.length - 1;
    while (lo <= hi) { const mid = (lo + hi) >> 1, v = K[mid]; if (v < k) lo = mid + 1; else if (v > k) hi = mid - 1; else return mid; }
    return -1;
  }
  /** SegmentHash's _seg: the view, filled with segment si. */
  _seg(si) {
    const P = this.P, o = this.from[si], w = this.wide[si], v = this._v;
    v.ax = P[o] * U; v.az = P[o + 1] * U; v.bx = P[o + 3] * U; v.bz = P[o + 4] * U; v.ha = P[o + 2] * U; v.hb = P[o + 5] * U; v.hw = this.W[w]; v.ext = this.W[w + 1];
    return v;
  }
  /** SegmentHash.forEachNear on the packed segments (fn's seg: a view, see the class). */
  forEachNear(x, z, pad, fn) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    const c = this.cell, { P, W, from, wide, ids, at } = this, st = this._stamp;
    const i0 = Math.floor((x - pad) / c), i1 = Math.floor((x + pad) / c);
    const k0 = Math.floor((z - pad) / c), k1 = Math.floor((z + pad) / c);
    const q = ++this._q;
    if (q === 0xffffffff) { st.fill(0); this._q = 1; }
    for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) {
      const f = this._find(cellKey(i, k));
      if (f >= 0) for (let j = at[f], j1 = at[f + 1]; j < j1; j++) {
        const si = ids[j], o = from[si], w = wide[si];
        if (st[si] === this._q) continue;
        st[si] = this._q;
        nearSeg(this, si, P[o] * U, P[o + 1] * U, P[o + 3] * U, P[o + 4] * U, W[w], W[w + 1], x, z, pad, fn);
      }
    }
  }
  /** SegmentHash.depthAt on the packed segments. */
  depthAt(x, z, pad) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return -Infinity;
    const c = this.cell, { P, W, from, wide, ids, at } = this, i1 = Math.floor((x + pad) / c), k0 = Math.floor((z - pad) / c), k1 = Math.floor((z + pad) / c);
    let best = -Infinity;
    for (let i = Math.floor((x - pad) / c); i <= i1; i++) for (let k = k0; k <= k1; k++) {
      const f = this._find(cellKey(i, k));
      if (f >= 0) for (let j = at[f], j1 = at[f + 1]; j < j1; j++) {
        const o = from[ids[j]], w = wide[ids[j]], e = depthIn(P[o] * U, P[o + 1] * U, P[o + 3] * U, P[o + 4] * U, W[w], W[w + 1], x, z, pad);
        if (e > best) { best = e; if (e >= 0) return e; }
      }
    }
    return best;
  }
}

/** hw less the distance of (x, z) from the segment's centre line, where nearSeg would call back; else -Infinity. */
function depthIn(ax, az, bx, bz, hw, e, x, z, pad) {
  const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz, c = (x - ax) * -dz + (z - az) * dx, r = hw + pad;
  if (L2 < 1e-6 || c * c > r * r * L2 * SURE) return -Infinity;
  const L = Math.sqrt(L2), t = ((x - ax) * dx + (z - az) * dz) / L2, ext = e / L, lat = Math.abs(c / L);
  return t < -ext || t > 1 + ext || lat > r ? -Infinity : hw - lat;
}

const SURE = 1 + 1e-9; // a squared distance past its limit by this much is past it whatever the rounding of the exact test
/**
 * forEachNear's test of one segment, si of H (a SegmentHash or PackedSegments): from (ax, az) to (bx, bz), half width
 * hw, its ribbon run on e m past each end. When (x, z) lies on that ribbon widened by pad, calls fn(H._seg(si), t,
 * lateralSigned, dist), only the arguments fn declares (SegmentHash.forEachNear).
 */
function nearSeg(H, si, ax, az, bx, bz, hw, e, x, z, pad, fn) {
  const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz, c = (x - ax) * -dz + (z - az) * dx;
  if (L2 < 1e-6 || c * c > (hw + pad) * (hw + pad) * L2 * SURE) return; // (most of a cell's: beside it, without a root)
  const L = Math.sqrt(L2);
  const t = ((x - ax) * dx + (z - az) * dz) / L2, ext = e / L;
  if (t < -ext || t > 1 + ext) return;
  const lat = c / L; // +ve to the right of a->b (x right, z down)
  if (Math.abs(lat) > hw + pad) return;
  const want = fn.length, s = H._seg(si);
  if (want < 2) fn(s);
  else if (want === 2) fn(s, t < 0 ? 0 : t > 1 ? 1 : t);
  else if (want === 3) fn(s, t < 0 ? 0 : t > 1 ? 1 : t, lat);
  else { const px = ax + dx * t, pz = az + dz * t; fn(s, t < 0 ? 0 : t > 1 ? 1 : t, lat, Math.hypot(x - px, z - pz)); }
}

/** Byte raster over a rectangle with polygon scanline fill (cell-centre sampling). */
export class Raster {
  constructor(minX, minZ, maxX, maxZ, res) {
    this.minX = minX; this.minZ = minZ; this.res = res;
    this.w = Math.max(1, Math.ceil((maxX - minX) / res));
    this.h = Math.max(1, Math.ceil((maxZ - minZ) / res));
    this.data = new Uint8Array(this.w * this.h);
  }
  idx(x, z) {
    const i = Math.floor((x - this.minX) / this.res), k = Math.floor((z - this.minZ) / this.res);
    if (i < 0 || k < 0 || i >= this.w || k >= this.h) return -1;
    return k * this.w + i;
  }
  get(x, z) { const i = this.idx(x, z); return i < 0 ? 0 : this.data[i]; }
  /** OR `bits` into every cell whose centre is inside the polygon (rings: outer + holes, even-odd); mode 'clear' clears
   * them, 'max' raises a cell to `bits` (a raster with other data, e.g. heights), anything else sets it. */
  fillPolygon(rings, bits, mode = 'or') {
    let minZ = Infinity, maxZ = -Infinity;
    for (const r of rings) for (const p of r) { if (p[1] < minZ) minZ = p[1]; if (p[1] > maxZ) maxZ = p[1]; }
    const k0 = Math.max(0, Math.floor((minZ - this.minZ) / this.res)), k1 = Math.min(this.h - 1, Math.ceil((maxZ - this.minZ) / this.res));
    const xs = [];
    for (let k = k0; k <= k1; k++) {
      const z = this.minZ + (k + 0.5) * this.res;
      xs.length = 0;
      for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const zi = r[i][1], zj = r[j][1];
        if ((zi > z) !== (zj > z)) xs.push(r[i][0] + ((z - zi) / (zj - zi)) * (r[j][0] - r[i][0]));
      }
      if (xs.length < 2) continue;
      sortShort(xs);
      const row = k * this.w;
      for (let q = 0; q + 1 < xs.length; q += 2) {
        const i0 = Math.max(0, Math.ceil((xs[q] - this.minX) / this.res - 0.5));
        const i1 = Math.min(this.w - 1, Math.floor((xs[q + 1] - this.minX) / this.res - 0.5));
        if (mode === 'or') for (let i = i0; i <= i1; i++) this.data[row + i] |= bits;
        else if (mode === 'clear') for (let i = i0; i <= i1; i++) this.data[row + i] &= ~bits;
        else if (mode === 'max') for (let i = i0; i <= i1; i++) { if (this.data[row + i] < bits) this.data[row + i] = bits; }
        else for (let i = i0; i <= i1; i++) this.data[row + i] = bits;
      }
    }
  }
  /** True if any cell within radius r of (x,z) has any of `bits`. */
  any(x, z, r, bits) {
    const i0 = Math.floor((x - r - this.minX) / this.res), i1 = Math.floor((x + r - this.minX) / this.res);
    const k0 = Math.floor((z - r - this.minZ) / this.res), k1 = Math.floor((z + r - this.minZ) / this.res);
    for (let k = Math.max(0, k0); k <= Math.min(this.h - 1, k1); k++)
      for (let i = Math.max(0, i0); i <= Math.min(this.w - 1, i1); i++) if (this.data[k * this.w + i] & bits) return true;
    return false;
  }
}

const EDGES = new Float64Array(4 * 256); // fillPolygon's edges
let CROSS = new Float64Array(256);         // and a row's crossings
/** The first m numbers of X ascending, in place. */
function sortFirst(X, m) {
  if (m > 24) { X.subarray(0, m).sort(); return; }
  for (let i = 1; i < m; i++) { const v = X[i]; let j = i - 1; while (j >= 0 && X[j] > v) { X[j + 1] = X[j]; j--; } X[j + 1] = v; }
}
/**
 * Raster's cells over the same box (same get, any, fillPolygon), stored in square pages of `page` cells allocated only
 * where `keep(x0, z0, x1, z1)` (a page's box) says (all without it): a long thin map's box is mostly empty. Cell i is in
 * page column floor((i + pi) / page) (row likewise with pk): with pi = the box's left edge in cells from a fixed origin,
 * the pages lie on a fixed grid whatever the box; the pages at the box's edges are cut to it (every page allocated:
 * Raster's bytes). An unallocated page reads 0 and drops writes; set(i, k, v) makes the page first; rect() copies a
 * rectangle of cells out at array speed. `type`: the pages' array (Uint8Array; Float32Array for heights), `init`: what
 * a new page holds. pack(x, z, radius): the byte pages farther than radius from (x, z) kept run-length packed (a
 * value and its run of up to 255 per pair: a city's raster about 13 times smaller, a long map's about 50), opened again
 * when a cell of theirs is read or written. Plain fields (pages: arrays or null; packed: null or, per page, its runs;
 * cx / cz the first cell of each page column / row, sw each column's width; kind an empty array of the pages' type): a
 * copy sent to a Worker works again with Object.assign(Object.create(PagedRaster.prototype), copy).
 */
export class PagedRaster {
  constructor(minX, minZ, maxX, maxZ, res, { page = 512, pi = 0, pk = 0, keep = null, type = Uint8Array, init = 0 } = {}) {
    this.minX = minX; this.minZ = minZ; this.res = res; this.page = page;
    this.w = Math.max(1, Math.ceil((maxX - minX) / res));
    this.h = Math.max(1, Math.ceil((maxZ - minZ) / res));
    this.pi = ((pi % page) + page) % page; this.pk = ((pk % page) + page) % page;
    this.pw = Math.ceil((this.w + this.pi) / page); this.ph = Math.ceil((this.h + this.pk) / page);
    const first = (n, ph) => Array.from({ length: n }, (_, p) => Math.max(0, p * page - ph));
    this.cx = first(this.pw, this.pi); this.cz = first(this.ph, this.pk);
    this.sw = this.cx.map((c, p) => (p + 1 < this.pw ? this.cx[p + 1] : this.w) - c);
    this.kind = new type(0); this.init = init;
    this.pages = keep === false ? new Array(this.pw * this.ph).fill(null) : []; this.packed = null; // (keep false: no page yet)
    if (keep !== false) for (let q = 0; q < this.ph; q++) for (let p = 0; p < this.pw; p++) {
      const x0 = minX + this.cx[p] * res, z0 = minZ + this.cz[q] * res;
      this.pages.push(!keep || keep(x0, z0, x0 + this.sw[p] * res, z0 + this.rows(q) * res) ? this.make(p, q) : null);
    }
  }
  /** Rows of page row q. */
  rows(q) { return (q + 1 < this.ph ? this.cz[q + 1] : this.h) - this.cz[q]; }
  /** A new page for column p, row q. */
  make(p, q) { const a = new this.kind.constructor(this.sw[p] * this.rows(q)); return this.init ? a.fill(this.init) : a; }
  /** Bytes allocated (packed pages by their runs). */
  get bytes() { let n = 0; for (const p of this.pages) if (p) n += p.byteLength; for (const r of this.packed || []) if (r) n += r.byteLength; return n; }
  /** Page j opened if it is packed (null if it has none). */
  open(j) {
    const r = this.packed && this.packed[j];
    if (!r) return null;
    const p = j % this.pw, q = (j - p) / this.pw, pg = this.pages[j] = this.make(p, q);
    for (let a = 0, o = 0; a < r.length; a += 2) { pg.fill(r[a], o, o + r[a + 1]); o += r[a + 1]; }
    this.packed[j] = null;
    return pg;
  }
  /**
   * Byte pages whose box lies farther than `radius` from (x, z) packed (see the class), at most `max`; the pages packed.
   * A packed page opens again when a cell of it is read or written.
   * Set release only for a one-way trim when no reader retains a view of the raw pages.
   */
  pack(x, z, radius, max = Infinity, { release = false } = {}) {
    let n = 0, out = this._runs || null; // a page's runs while they are counted (kept from call to call while there are pages left)
    for (let j = 0; j < this.pages.length && n < max; j++) {
      const pg = this.pages[j];
      if (!pg || !(pg instanceof Uint8Array)) continue;
      const p = j % this.pw, q = (j - p) / this.pw, x0 = this.minX + this.cx[p] * this.res, z0 = this.minZ + this.cz[q] * this.res;
      if (Math.hypot(Math.max(x0 - x, 0, x - x0 - this.sw[p] * this.res), Math.max(z0 - z, 0, z - z0 - this.rows(q) * this.res)) <= radius) continue;
      const N = pg.length, words = new Uint32Array(pg.buffer, pg.byteOffset, N >> 2);
      if (!out || out.length < 2 * N) out = new Uint8Array(2 * N);
      let a = 0;
      for (let i = 0; i < N;) { // a run: at most 255 cells, read four at a time where they lie on a word
        const v = pg[i], four = v * 0x01010101, i0 = i++, e = Math.min(N, i0 + 255);
        while (i < e) { if (!(i & 3) && i + 4 <= e && words[i >> 2] === four) i += 4; else if (pg[i] === v) i++; else break; }
        out[a++] = v; out[a++] = i - i0;
      }
      (this.packed || (this.packed = []))[j] = out.slice(0, a); this.pages[j] = null; n++;
      if (release) releaseArray(pg);
    }
    this._runs = n === max ? out : null;
    if (out && !this._runs) releaseArray(out); // twice a page, a page a frame while the car moves
    return n;
  }
  /** Cell (i, k) of the box (integers inside it) set to v, its page made if it has none. */
  set(i, k, v) {
    const p = ((i + this.pi) / this.page) | 0, q = ((k + this.pk) / this.page) | 0, j = q * this.pw + p;
    (this.pages[j] || this.open(j) || (this.pages[j] = this.make(p, q)))[(k - this.cz[q]) * this.sw[p] + i - this.cx[p]] = v;
  }
  /** The value of cell (i, k) of the box (integers inside it), `none` on an unallocated page. */
  cell(i, k, none = 0) {
    const p = ((i + this.pi) / this.page) | 0, q = ((k + this.pk) / this.page) | 0, j = q * this.pw + p, pg = this.pages[j] || (this.packed && this.open(j));
    return pg ? pg[(k - this.cz[q]) * this.sw[p] + i - this.cx[p]] : none;
  }
  /** Cells (i, k), (i + 1, k), (i, k + 1), (i + 1, k + 1) into out, as cell() gives them, `none` on an unallocated page. */
  square(i, k, out, none = 0) {
    const p = ((i + this.pi) / this.page) | 0, q = ((k + this.pk) / this.page) | 0, sw = this.sw[p], a = i - this.cx[p], b = k - this.cz[q];
    if (a + 1 < sw && b + 1 < this.rows(q)) {
      const j = q * this.pw + p, pg = this.pages[j] || (this.packed && this.open(j)), o = b * sw + a;
      if (pg) { out[0] = pg[o]; out[1] = pg[o + 1]; out[2] = pg[o + sw]; out[3] = pg[o + sw + 1]; } else out[0] = out[1] = out[2] = out[3] = none;
    } else { out[0] = this.cell(i, k, none); out[1] = this.cell(i + 1, k, none); out[2] = this.cell(i, k + 1, none); out[3] = this.cell(i + 1, k + 1, none); }
    return out;
  }
  /** The byte at (x, z), -1 outside the box or on an unallocated page. */
  at(x, z) {
    const i = Math.floor((x - this.minX) / this.res), k = Math.floor((z - this.minZ) / this.res);
    return i < 0 || k < 0 || i >= this.w || k >= this.h ? -1 : this.cell(i, k, -1);
  }
  get(x, z) {
    const i = Math.floor((x - this.minX) / this.res), k = Math.floor((z - this.minZ) / this.res);
    return i < 0 || k < 0 || i >= this.w || k >= this.h ? 0 : this.cell(i, k);
  }
  /** Row k of the box into `out` (w bytes; 0 on unallocated pages): a scan of the whole box at array speed. */
  row(k, out) { return this.rect(0, k, this.w, 1, out); }
  /** Cells i0 .. i0 + w - 1 of rows k0 .. k0 + h - 1 (inside the box) into `out`, row by row (0 on unallocated pages). */
  rect(i0, k0, w, h, out) {
    for (let k = k0; k < k0 + h; k++) {
      const q = ((k + this.pk) / this.page) | 0, rk = k - this.cz[q], o = (k - k0) * w - i0;
      for (let p = ((i0 + this.pi) / this.page) | 0; p < this.pw && this.cx[p] < i0 + w; p++) {
        const pg = this.pages[q * this.pw + p] || this.open(q * this.pw + p), c = this.cx[p], a = Math.max(i0, c), b = Math.min(i0 + w, c + this.sw[p]), r = rk * this.sw[p] - c;
        if (pg) out.set(pg.subarray(r + a, r + b), o + a); else out.fill(0, o + a, o + b);
      }
    }
    return out;
  }
  /** Every allocated cell set to v. */
  fill(v) { for (let j = 0; j < this.pages.length; j++) { const p = this.pages[j] || this.open(j); if (p) p.fill(v); } }
  /** True if any cell has any of `bits`, every `step`th of each page read. */
  has(bits, step = 1) { for (let j = 0; j < this.pages.length; j++) { const p = this.pages[j] || this.open(j); if (p) for (let i = 0; i < p.length; i += step) if (p[i] & bits) return true; } return false; }
  /** Raster.fillPolygon on allocated pages. With allocate, also create pages under the filled spans. */
  fillPolygon(rings, bits, mode = 'or', allocate = false) {
    let minZ = Infinity, maxZ = -Infinity;
    for (const r of rings) for (const p of r) { if (p[1] < minZ) minZ = p[1]; if (p[1] > maxZ) maxZ = p[1]; }
    const k0 = Math.max(0, Math.floor((minZ - this.minZ) / this.res)), k1 = Math.min(this.h - 1, Math.ceil((maxZ - this.minZ) / this.res));
    const P = this.page;
    let n = 0;
    for (const r of rings) n += r.length;
    if (CROSS.length < n) CROSS = new Float64Array(2 * n);
    const X = CROSS;
    const E = n <= EDGES.length / 4 ? EDGES : new Float64Array(4 * n); // the edges, flat: each row reads them all
    n = 0;
    for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { E[n++] = r[i][1]; E[n++] = r[j][1]; E[n++] = r[i][0]; E[n++] = r[j][0] - r[i][0]; }
    // many edges: each on the list of the first row it can cross (a row early, for the rounding), on the live list from there
    // to its last (a row late). What a row takes of them is decided below as for few
    const many = n > 48 && k1 >= k0, from = many ? new Int32Array(k1 - k0 + 1).fill(-1) : null, next = many ? new Int32Array(n / 4) : null, till = many ? new Int32Array(n / 4) : null, live = [];
    if (many) for (let e = 0; e < n; e += 4) {
      const a = E[e], b = E[e + 1]; if (a === b) continue; // (crosses no row)
      const i = Math.max(k0, Math.floor((Math.min(a, b) - this.minZ) / this.res - 0.5) - 1); till[e / 4] = Math.ceil((Math.max(a, b) - this.minZ) / this.res - 0.5) + 1;
      if (i <= k1 && till[e / 4] >= k0) { next[e / 4] = from[i - k0]; from[i - k0] = e / 4; }
    }
    for (let k = k0; k <= k1; k++) {
      const z = this.minZ + (k + 0.5) * this.res;
      let m = 0;
      if (many) {
        for (let e = from[k - k0]; e >= 0; e = next[e]) live.push(4 * e);
        let l = 0;
        for (let j = 0; j < live.length; j++) {
          const e = live[j]; if (till[e >> 2] < k) continue;
          live[l++] = e;
          if ((E[e] > z) !== (E[e + 1] > z)) X[m++] = E[e + 2] + ((z - E[e]) / (E[e + 1] - E[e])) * E[e + 3];
        }
        live.length = l;
      } else for (let e = 0; e < n; e += 4) if ((E[e] > z) !== (E[e + 1] > z)) X[m++] = E[e + 2] + ((z - E[e]) / (E[e + 1] - E[e])) * E[e + 3];
      if (m < 2) continue;
      sortFirst(X, m);
      const q = ((k + this.pk) / P) | 0, row = q * this.pw, rk = k - this.cz[q];
      for (let s = 0; s + 1 < m; s += 2) {
        const i0 = Math.max(0, Math.ceil((X[s] - this.minX) / this.res - 0.5));
        const i1 = Math.min(this.w - 1, Math.floor((X[s + 1] - this.minX) / this.res - 0.5));
        for (let i = i0; i <= i1;) { // the span page by page
          const p = ((i + this.pi) / P) | 0, end = Math.min(i1, this.cx[p] + this.sw[p] - 1), o = rk * this.sw[p] - this.cx[p];
          let pg = this.pages[row + p] || this.open(row + p);
          if (!pg && allocate) pg = this.pages[row + p] = this.make(p, q);
          if (pg) {
            if (mode === 'or') for (let j = i; j <= end; j++) pg[o + j] |= bits;
            else if (mode === 'clear') for (let j = i; j <= end; j++) pg[o + j] &= ~bits;
            else if (mode === 'max') for (let j = i; j <= end; j++) { if (pg[o + j] < bits) pg[o + j] = bits; }
            else for (let j = i; j <= end; j++) pg[o + j] = bits;
          }
          i = end + 1;
        }
      }
    }
  }
  /** True if any cell within radius r of (x,z) has any of `bits`. */
  any(x, z, r, bits) {
    const i0 = Math.max(0, Math.floor((x - r - this.minX) / this.res)), i1 = Math.min(this.w - 1, Math.floor((x + r - this.minX) / this.res));
    const k0 = Math.max(0, Math.floor((z - r - this.minZ) / this.res)), k1 = Math.min(this.h - 1, Math.floor((z + r - this.minZ) / this.res));
    if (!(i0 <= i1 && k0 <= k1)) return false;
    const p = ((i0 + this.pi) / this.page) | 0, q = ((k0 + this.pk) / this.page) | 0;
    if (p !== (((i1 + this.pi) / this.page) | 0) || q !== (((k1 + this.pk) / this.page) | 0)) {
      for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) if (this.cell(i, k) & bits) return true;
      return false;
    }
    const pg = this.pages[q * this.pw + p] || this.open(q * this.pw + p), sw = this.sw[p]; // (nearly always: all on one page)
    if (pg) for (let k = k0; k <= k1; k++) for (let o = (k - this.cz[q]) * sw - this.cx[p], i = i0; i <= i1; i++) if (pg[o + i] & bits) return true;
    return false;
  }
}

/** Minimal binary min-heap keyed by number. */
export class MinHeap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  push(key, val) {
    const k = this.k, v = this.v; let i = k.length; k.push(key); v.push(val);
    while (i > 0) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; }
    k[i] = key; v[i] = val;
  }
  pop() {
    const k = this.k, v = this.v; const top = v[0], tk = k[0];
    const lk = k.pop(), lv = v.pop();
    const n = k.length;
    if (n) { // (the last one sinks from the top: the smaller child moves up into its place)
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1; let m = i, mk = lk;
        if (l < n && k[l] < mk) { m = l; mk = k[l]; }
        if (r < n && k[r] < mk) { m = r; mk = k[r]; }
        if (m === i) break;
        k[i] = mk; v[i] = v[m]; i = m;
      }
      k[i] = lk; v[i] = lv;
    }
    this.lastKey = tk;
    return top;
  }
}
