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

// Static sectors have many adjacent wall strips. Their dictionary indices
// either repeat the previous box's coordinate or introduce the next entry.
// Two masks cover those cases. Keep the full 16 bits for other references,
// and the exact 64-bit coordinates (including signed zero) in the dictionary.
function packBoxIndices(indices) {
  const bytes = new Uint8Array(indices.byteLength);
  let used = 0, next = 0;
  for (let i = 0; i < indices.length; i += 8) {
    if (used + 18 >= bytes.length) return indices;
    const at = used;
    used += 2;
    for (let j = i, bit = 1; j < i + 8; j++, bit <<= 1) {
      const id = indices[j];
      if (id === next) { bytes[at] |= bit; next++; }
      else if (i && id === indices[j - 8]) bytes[at + 1] |= bit;
      else { bytes[used++] = id & 255; bytes[used++] = id >>> 8; }
    }
  }
  return bytes.slice(0, used);
}

// Only on sector entry or when reopening the sector to add a box.
function boxIndices(s) {
  const B = s.B;
  if (!(B instanceof Uint8Array)) return B;
  const out = new Uint16Array(s.n * 8);
  let at = 0, next = 0;
  for (let i = 0; i < out.length; i += 8) {
    const fresh = B[at++], same = B[at++];
    for (let j = i, bit = 1; j < i + 8; j++, bit <<= 1) {
      if (fresh & bit) out[j] = next++;
      else if (same & bit) out[j] = out[j - 8];
      else { out[j] = B[at] | (B[at + 1] << 8); at += 2; }
    }
  }
  return out;
}

/**
 * Uniform-grid spatial hash of axis-aligned boxes {minX,minY,maxX,maxY,minZ,maxZ,kind,nx,nz} (nx, nz: a wall piece's
 * face normal, else 0).
 *
 * Paging (a map larger than what is near the player): page(size) keeps every box in the sector (size x size m
 * squares) of its centre, packed (8 numbers and a kind each, about 70 bytes instead of about 400 as an indexed object),
 * and empties the live grid; focus(x, z, radius, keep) then holds live the sectors whose boxes come within `radius`
 * of (x, z), and lets go of those past radius + keep once they are as many boxes as the rest (one rebuild of the
 * live grid in place of many small ones). A box added after page() goes to its sector, and live at once if the
 * sector is. page(size, true) (a world about to load): every sector live until the first focus, so
 * the load's queries and its readers of `boxes` (in the order added) see every box, and the first focus only lets go
 * of the far ones. `boxes`, `query` and `raycast` see the live boxes only. `epoch` grows when boxes leave: an index
 * into `boxes` kept from before is void (DynamicsWorld and its coupling re-adopt the grid then).
 */
export class ColliderGrid {
  constructor(cellSize = 32) {
    this.cell = cellSize;
    this.boxes = [];
    this.cells = new Map();
    this._stamp = new Uint32Array(1024);
    this._q = 0;
    this.epoch = 0;
    /** @type {null|{ size: number, sectors: Map<number, any>, kinds: any[], kindOf: Map<any, number>, fx: number, fz: number, stored: number, rebuilds: number }} */
    this.paged = null;
  }
  add(minX, minY, maxX, maxY, minZ, maxZ, kind = 0, nx = 0, nz = 0) {
    if (!(maxX > minX) || !(maxZ > minZ) || !(maxY > minY)) return -1;
    if (!(Number.isFinite(minX) && Number.isFinite(minY) && Number.isFinite(maxX) && Number.isFinite(maxY) && Number.isFinite(minZ) && Number.isFinite(maxZ))) return -1;
    if (this.paged) { // to its sector; live too if the sector is (the index then, else -1)
      const s = this._store(minX, minY, maxX, maxY, minZ, maxZ, kind, nx, nz);
      return s.live ? this._index({ minX, minY, maxX, maxY, minZ, maxZ, kind, nx, nz }, s.objs) : -1;
    }
    return this._index({ minX, minY, maxX, maxY, minZ, maxZ, kind, nx, nz }, null);
  }
  /** Every box, live or paged out. */
  get count() { return this.paged ? this.paged.stored : this.boxes.length; }
  _index(b, objs) {
    const idx = this.boxes.length, { minX, maxX, minZ, maxZ } = b;
    this.boxes.push(b);
    if (objs) objs.push(b);
    const c = this.cell;
    const i0 = Math.floor(minX / c), i1 = Math.floor(maxX / c), k0 = Math.floor(minZ / c), k1 = Math.floor(maxZ / c);
    for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) {
      const key = cellKey(i, k);
      let a = this.cells.get(key);
      if (!a) { a = []; this.cells.set(key, a); }
      a.push(idx);
    }
    if (this._stamp.length < this.boxes.length) {
      const s = new Uint32Array(this._stamp.length * 2); s.set(this._stamp); this._stamp = s;
    }
    return idx;
  }

  /**
   * Keep the boxes per sector of `size` m from here on (see the class); nothing is live until focus(), or with
   * `loading` every sector until the first focus (the boxes already there stay as they are).
   */
  page(size = 256, loading = false) {
    if (this.paged) return this;
    const old = this.boxes;
    this.paged = { size, sectors: new Map(), kinds: [], kindOf: new Map(), fx: NaN, fz: NaN, stored: 0, rebuilds: 0, loading };
    if (!loading) { this.boxes = []; this.cells = new Map(); this.epoch++; }
    for (const b of old) { const s = this._store(b.minX, b.minY, b.maxX, b.maxY, b.minZ, b.maxZ, b.kind, b.nx, b.nz); if (loading) s.objs.push(b); }
    if (!loading) this._trim();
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
      if (s.n === s.K.length) continue;
      const old = s.B;
      s.B = old.slice(0, s.n * 8);
      s.K = s.K.slice(0, s.n);
      releaseArray(old);
    }
  }

  /**
   * Index repeated box coordinates inside each static sector, preserving the exact doubles.
   * Adjacent wall sections share endpoints and most boxes share elevations and normals.
   * The live grid is untouched. Adding a box reopens just its sector for writing.
   */
  compact() {
    if (!this.paged) return;
    this._trim();
    for (const s of this.paged.sectors.values()) {
      if (s.values || s.n < 64) continue;
      const ids = new Map(), values = [], index = new Uint16Array(s.B.length);
      for (let i = 0; i < s.B.length; i++) {
        const value = s.B[i], key = Object.is(value, -0) ? '-0' : value;
        let id = ids.get(key);
        if (id === undefined) {
          id = values.length;
          ids.set(key, id);
          values.push(value);
          if (id > 65535) break;
        }
        index[i] = id;
      }
      if (values.length > 65536 || index.byteLength + values.length * 8 >= s.B.byteLength) continue;
      s.values = Float64Array.from(values);
      releaseArray(s.B); // the sector's private doubles are now in the dictionary
      s.B = packBoxIndices(index);
      if (this.paged.kinds.length <= 256) s.K = Uint8Array.from(s.K);
    }
  }
  _store(minX, minY, maxX, maxY, minZ, maxZ, kind, nx, nz) {
    const P = this.paged, i = Math.floor((minX + maxX) / 2 / P.size), j = Math.floor((minZ + maxZ) / 2 / P.size), key = cellKey(i, j);
    let s = P.sectors.get(key);
    if (!s) P.sectors.set(key, (s = { n: 0, B: new Float64Array(64 * 8), K: new Uint16Array(64), minX, maxX, minZ, maxZ, live: P.loading, objs: P.loading ? [] : null }));
    if (s.n === s.K.length) {
      const B = new Float64Array(s.n * 16), K = new Uint16Array(s.K.length * 2);
      if (s.values) {
        const indices = boxIndices(s);
        for (let i = 0; i < indices.length; i++) B[i] = s.values[indices[i]];
        s.values = null;
      } else B.set(s.B);
      K.set(s.K);
      if (s.B.byteLength >= 16384) releaseArray(s.B);
      s.B = B; s.K = K;
    }
    let k = P.kindOf.get(kind);
    if (k === undefined) { k = P.kinds.length; P.kinds.push(kind); P.kindOf.set(kind, k); }
    const B = s.B, o = s.n * 8;
    B[o] = minX; B[o + 1] = minY; B[o + 2] = maxX; B[o + 3] = maxY; B[o + 4] = minZ; B[o + 5] = maxZ; B[o + 6] = nx; B[o + 7] = nz;
    s.K[s.n++] = k; P.stored++;
    if (minX < s.minX) s.minX = minX; if (maxX > s.maxX) s.maxX = maxX; if (minZ < s.minZ) s.minZ = minZ; if (maxZ > s.maxZ) s.maxZ = maxZ;
    return s;
  }
  /**
   * Hold live the sectors whose boxes come within `radius` of (x, z) (after page(); looked at again once the point
   * moved 16 m). Returns true when the live grid changed.
   */
  focus(x, z, radius = 320, keep = 160) {
    const P = this.paged;
    if (!P || Math.abs(x - P.fx) + Math.abs(z - P.fz) < 16) return false; // (NaN at first: never less)
    P.fx = x; P.fz = z;
    if (P.loading) { P.loading = false; this._trim(); }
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
    let stale = 0, held = 0, changed = false;
    for (const s of P.sectors.values()) {
      const d = dist(s);
      if (!s.live) {
        if (d > radius) continue;
        s.live = true; s.objs = []; changed = true;
        const B = boxIndices(s), V = s.values;
        const read = V ? i => V[B[i]] : i => B[i];
        for (let q = 0, o = 0; q < s.n; q++, o += 8) {
          this._index({ minX: read(o), minY: read(o + 1), maxX: read(o + 2), maxY: read(o + 3), minZ: read(o + 4), maxZ: read(o + 5), kind: P.kinds[s.K[q]], nx: read(o + 6), nz: read(o + 7) }, s.objs);
        }
      }
      s.stale = d > radius + keep;
      if (s.stale) stale += s.n; else held += s.n;
    }
    if (stale > Math.max(held, 4096)) { // let go of the far sectors: the live grid again from the sectors held
      this.boxes = []; this.cells = new Map(); this.epoch++; P.rebuilds++;
      // The initial placement pass visits the entire map. Future queries
      // only need stamps for the live sectors. Grow again via _index.
      if (this._stamp.length > 4 * Math.max(held, 4096)) {
        this._stamp = new Uint32Array(2 ** Math.ceil(Math.log2(Math.max(held * 2, 4096))));
      }
      for (const s of P.sectors.values()) {
        if (!s.live) continue;
        if (s.stale) { s.live = false; s.objs = null; continue; }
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
    const q = ++this._q;
    if (q === 0xffffffff) { this._stamp.fill(0); this._q = 1; }
    const st = this._stamp, boxes = this.boxes;
    for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) {
      const a = this.cells.get(cellKey(i, k));
      if (!a) continue;
      for (let j = 0; j < a.length; j++) {
        const bi = a[j];
        if (st[bi] === this._q) continue;
        st[bi] = this._q;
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
    const st = this._stamp, boxes = this.boxes, stamp = this._q;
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
    this._stamp = new Uint32Array(1024);
    this._q = this._j0 = this._j1 = 0; // the query's stamp; _ids' range
  }
  add(seg) {
    const idx = this.segs.length;
    this.segs.push(seg);
    const c = this.cell, m = seg.hw + 1;
    const i0 = Math.floor((Math.min(seg.ax, seg.bx) - m) / c), i1 = Math.floor((Math.max(seg.ax, seg.bx) + m) / c);
    const k0 = Math.floor((Math.min(seg.az, seg.bz) - m) / c), k1 = Math.floor((Math.max(seg.az, seg.bz) + m) / c);
    for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) {
      const key = cellKey(i, k);
      let a = this.cells.get(key);
      if (!a) { a = []; this.cells.set(key, a); }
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
    const c = this.cell, S = this.S; // S: PackedSegments' numbers
    const i0 = Math.floor((x - pad) / c), i1 = Math.floor((x + pad) / c);
    const k0 = Math.floor((z - pad) / c), k1 = Math.floor((z + pad) / c);
    const q = ++this._q;
    if (q === 0xffffffff) { this._stamp.fill(0); this._q = 1; }
    for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) {
      const a = this._ids(cellKey(i, k));
      if (a) for (let j = this._j0, j1 = this._j1; j < j1; j++) {
        const si = a[j];
        if (this._stamp[si] === this._q) continue;
        this._stamp[si] = this._q;
        if (S) { const o = 8 * si; nearSeg(this, si, S[o], S[o + 1], S[o + 2], S[o + 3], S[o + 6], S[o + 7], x, z, pad, fn); }
        else { const s = this.segs[si]; nearSeg(this, si, s.ax, s.az, s.bx, s.bz, s.hw, s.ext || 0, x, z, pad, fn); }
      }
    }
  }
  /** forEachNear's cell: the ids of the segments in cell key k (from this._j0 to this._j1), or null. */
  _ids(k) { const a = this.cells.get(k); this._j0 = 0; this._j1 = a ? a.length : 0; return a; }
  /** forEachNear's segment si, as fn is given it. */
  _seg(si) { return this.segs[si]; }
  /**
   * The hash for reading only, as numbers (PackedSegments): each segment's ax, az, bx, bz, ha, hb, hw, ext, the cells
   * as sorted keys and their segments, in this hash's order (forEachNear visits the same segments in the same order).
   */
  pack() { return new PackedSegments(this); }
}

/**
 * A SegmentHash packed for reading (SegmentHash.pack): 8 numbers a segment (ax, az, bx, bz, ha, hb, hw, ext; about
 * 70 bytes and 4 a cell it lies in, where an object and its cells' arrays take about 250). forEachNear as
 * SegmentHash's, fn given a view of the segment with those 8 fields: the same object every call, read it, do not keep it.
 */
export class PackedSegments {
  /** @param {SegmentHash} H */
  constructor(H) {
    const n = H.segs.length, S = this.S = new Float64Array(8 * n);
    H.segs.forEach((s, i) => S.set([s.ax, s.az, s.bx, s.bz, s.ha, s.hb, s.hw, s.ext || 0], 8 * i));
    const keys = [...H.cells.keys()].sort((a, b) => a - b), at = this.at = new Int32Array(keys.length + 1);
    let m = 0; for (const k of keys) m += H.cells.get(k).length;
    const ids = this.ids = new Int32Array(m);
    m = 0; keys.forEach((k, j) => { at[j] = m; for (const i of H.cells.get(k)) ids[m++] = i; });
    at[keys.length] = m;
    this.keys = Int32Array.from(keys);
    this.cell = H.cell; this.count = n;
    this._stamp = new Uint32Array(n); this._q = this._j0 = this._j1 = 0;
    this._v = { ax: 0, az: 0, bx: 0, bz: 0, ha: 0, hb: 0, hw: 0, ext: 0 };
  }
  /** SegmentHash's _ids: a binary search of the sorted keys. */
  _ids(k) {
    const K = this.keys; let lo = 0, hi = K.length - 1;
    while (lo <= hi) { const mid = (lo + hi) >> 1, v = K[mid]; if (v < k) lo = mid + 1; else if (v > k) hi = mid - 1; else { this._j0 = this.at[mid]; this._j1 = this.at[mid + 1]; return this.ids; } }
    return null;
  }
  /** SegmentHash's _seg: the view, filled with segment si. */
  _seg(si) {
    const S = this.S, o = 8 * si, v = this._v;
    v.ax = S[o]; v.az = S[o + 1]; v.bx = S[o + 2]; v.bz = S[o + 3]; v.ha = S[o + 4]; v.hb = S[o + 5]; v.hw = S[o + 6]; v.ext = S[o + 7];
    return v;
  }
  /** SegmentHash.forEachNear (the same code), on the packed segments (fn's seg: a view, see the class). */
  forEachNear(x, z, pad, fn) { SegmentHash.prototype.forEachNear.call(this, x, z, pad, fn); }
}

/**
 * forEachNear's test of one segment, si of H (a SegmentHash or PackedSegments): from (ax, az) to (bx, bz), half width
 * hw, its ribbon run on e m past each end. When (x, z) lies on that ribbon widened by pad, calls fn(H._seg(si), t,
 * lateralSigned, dist), only the arguments fn declares (SegmentHash.forEachNear).
 */
function nearSeg(H, si, ax, az, bx, bz, hw, e, x, z, pad, fn) {
  const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
  if (L2 < 1e-6) return;
  const L = Math.sqrt(L2);
  const t = ((x - ax) * dx + (z - az) * dz) / L2, ext = e / L;
  if (t < -ext || t > 1 + ext) return;
  const lat = ((x - ax) * -dz + (z - az) * dx) / L; // +ve to the right of a->b (x right, z down)
  if (Math.abs(lat) > hw + pad) return;
  const want = fn.length, s = H._seg(si);
  if (want < 2) fn(s);
  else if (want === 2) fn(s, t < 0 ? 0 : t > 1 ? 1 : t);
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
    this.pages = []; this.packed = null;
    for (let q = 0; q < this.ph; q++) for (let p = 0; p < this.pw; p++) {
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
    let n = 0;
    for (let j = 0; j < this.pages.length && n < max; j++) {
      const pg = this.pages[j];
      if (!pg || !(pg instanceof Uint8Array)) continue;
      const p = j % this.pw, q = (j - p) / this.pw, x0 = this.minX + this.cx[p] * this.res, z0 = this.minZ + this.cz[q] * this.res;
      if (Math.hypot(Math.max(x0 - x, 0, x - x0 - this.sw[p] * this.res), Math.max(z0 - z, 0, z - z0 - this.rows(q) * this.res)) <= radius) continue;
      let runs = 0;
      for (let i = 0; i < pg.length; runs++) { const v = pg[i++]; for (let e = i + 254; i < pg.length && i < e && pg[i] === v;) i++; }
      const r = new Uint8Array(2 * runs);
      for (let i = 0, a = 0; i < pg.length; a += 2) { const v = pg[i], i0 = i++; for (let e = i0 + 255; i < pg.length && i < e && pg[i] === v;) i++; r[a] = v; r[a + 1] = i - i0; }
      (this.packed || (this.packed = []))[j] = r; this.pages[j] = null; n++;
      if (release) releaseArray(pg);
    }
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
    const xs = [], P = this.page;
    for (let k = k0; k <= k1; k++) {
      const z = this.minZ + (k + 0.5) * this.res;
      xs.length = 0;
      for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const zi = r[i][1], zj = r[j][1];
        if ((zi > z) !== (zj > z)) xs.push(r[i][0] + ((z - zi) / (zj - zi)) * (r[j][0] - r[i][0]));
      }
      if (xs.length < 2) continue;
      sortShort(xs);
      const q = ((k + this.pk) / P) | 0, row = q * this.pw, rk = k - this.cz[q];
      for (let s = 0; s + 1 < xs.length; s += 2) {
        const i0 = Math.max(0, Math.ceil((xs[s] - this.minX) / this.res - 0.5));
        const i1 = Math.min(this.w - 1, Math.floor((xs[s + 1] - this.minX) / this.res - 0.5));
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
    const i0 = Math.floor((x - r - this.minX) / this.res), i1 = Math.floor((x + r - this.minX) / this.res);
    const k0 = Math.floor((z - r - this.minZ) / this.res), k1 = Math.floor((z + r - this.minZ) / this.res);
    for (let k = Math.max(0, k0); k <= Math.min(this.h - 1, k1); k++)
      for (let i = Math.max(0, i0); i <= Math.min(this.w - 1, i1); i++) if (this.cell(i, k) & bits) return true;
    return false;
  }
}

/** Minimal binary min-heap keyed by number. */
export class MinHeap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  push(key, val) {
    const k = this.k, v = this.v; let i = k.length; k.push(key); v.push(val);
    while (i > 0) { const p = (i - 1) >> 1; if (k[p] <= k[i]) break; [k[p], k[i]] = [k[i], k[p]]; [v[p], v[i]] = [v[i], v[p]]; i = p; }
  }
  pop() {
    const k = this.k, v = this.v; const top = v[0], tk = k[0];
    const lk = k.pop(), lv = v.pop();
    if (k.length) {
      k[0] = lk; v[0] = lv; let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1; let m = i;
        if (l < k.length && k[l] < k[m]) m = l;
        if (r < k.length && k[r] < k[m]) m = r;
        if (m === i) break;
        [k[m], k[i]] = [k[i], k[m]]; [v[m], v[i]] = [v[i], v[m]]; i = m;
      }
    }
    this.lastKey = tk;
    return top;
  }
}
