// The number work of MeshChunker: which tile each triangle of a merged mesh goes to, and the tiles' vertices and
// indices. Plain typed arrays in and out and no three.js, so a Web Worker runs the same code (load.worker.js):
// Atlanta's sidewalks, 3.6 million triangles in 400 MB, are split while the main thread plans the traffic.
//   sortTiles(src, o)    -> the kept triangles in tile order (chunkGeometry's first half), or null: none is left
//   splitTiles(src, o)   -> all tiles one after another in one set of arrays, laid out as a TileBatch draws them, or null
//   gather(array, itemSize, ids, n)   the items `ids` of an array, in an array of its kind
// src: { attributes: { name: { array, itemSize } }, index: array | null, triClass: Uint8Array | null };
// o: MeshChunker.chunkGeometry's cell, bands, cellAt (a function: not to a worker), minTris, restCell; splitTiles also
// parts (m): each tile's triangles in squares of that size, one after another, so a view can draw some of a tile.
import { pointBounds, releaseArray } from '../core/arrays.js';

const REST = -1; // the key of the tile that takes the sparse ones

/** The tile size at (x, z): a function's, or data's a worker can be sent: bands { x, z, to: [[d, size], ...] }, size up to d m from (x, z) along the farther axis. */
function sizer({ cell = 256, cellAt = null, bands = null }) {
  if (cellAt) return cellAt;
  if (!bands) return () => cell;
  const { x: cx, z: cz, to } = bands;
  return (x, z) => { const d = Math.max(Math.abs(x - cx), Math.abs(z - cz)); for (const [m, s] of to) if (d < m) return s; return to[to.length - 1][1]; };
}

/**
 * @returns {{ keys: number[], start: Int32Array, order: Int32Array, nCls: number, perCls: Int32Array } | null}
 *   tile j holds the triangles order[start[j] .. start[j + 1]], those of class c (perCls[j * nCls + c] of them) in turn
 */
export function sortTiles({ attributes, index: I, triClass: cls }, o = {}) {
  const P = attributes.position.array, nTri = Math.floor((I ? I.length : P.length / 3) / 3), sizeAt = sizer(o);
  // each triangle's tile, numbered as the tiles come up (-1: dropped), and each tile's key and count
  const tile = new Int32Array(nTri), tileKeys = [], tileN = [], tileOf = new Map();
  const keyAt = (x, z, s) => (s * 4096 + (Math.floor(x / s) + 2048)) * 4096 + (Math.floor(z / s) + 2048); // exact in a double for s < 2^20, |i|,|k| < 2048
  const number = (key) => { let j = tileOf.get(key); if (j === undefined) { tileOf.set(key, j = tileKeys.length); tileKeys.push(key); tileN.push(0); } return j; };
  let kept = 0, lastKey = NaN, last = -1; // merged runs: consecutive triangles are mostly in the same tile
  for (let t = 0, q = 0; t < nTri; t++, q += 3) {
    const a = I ? I[q] : q, b = I ? I[q + 1] : q + 1, c = I ? I[q + 2] : q + 2, a3 = a * 3, b3 = b * 3, c3 = c * 3;
    const ax = P[a3], ay = P[a3 + 1], az = P[a3 + 2], bx = P[b3], by = P[b3 + 1], bz = P[b3 + 2], cx = P[c3], cy = P[c3 + 1], cz = P[c3 + 2];
    if (a === b || b === c || a === c || (ax === bx && ay === by && az === bz && ax === cx && ay === cy && az === cz)) { tile[t] = -1; continue; }
    const x = (ax + bx + cx) / 3, z = (az + bz + cz) / 3, key = keyAt(x, z, sizeAt(x, z));
    if (key !== lastKey) { lastKey = key; last = number(key); }
    tile[t] = last; tileN[last]++;
    kept++;
  }
  if (!kept) { releaseArray(tile); return null; }
  const counts = new Map(tileKeys.map((k, j) => [k, tileN[j]]));
  // A city-wide rest tile can keep every sidewalk and bridge edge in
  // the shadow pass. Regroup the sparse parts into local tiles instead.
  if (o.minTris > 0 && o.restCell) {
    const sparse = tileN.map((n) => n < o.minTris), s = o.restCell;
    for (let j = 0; j < sparse.length; j++) if (sparse[j]) counts.delete(tileKeys[j]);
    for (let t = 0; t < nTri; t++) if (tile[t] >= 0 && sparse[tile[t]]) {
      const a = (I ? I[t * 3] : t * 3) * 3, key = keyAt(P[a], P[a + 2], s);
      tile[t] = number(key);
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  } else if (o.minTris > 0) {
    let rest = 0;
    for (const [k, n] of [...counts]) if (n < o.minTris) { counts.delete(k); rest += n; }
    if (rest) counts.set(REST, rest);
  }
  const keys = [...counts.keys()];
  const slot = new Map(keys.map((k, j) => [k, j])), place = Int32Array.from(tileKeys, (k) => slot.get(k) ?? slot.get(REST) ?? 0);
  // triangle lists per tile (stable order), class-major within each tile
  const start = new Int32Array(keys.length + 1);
  keys.forEach((k, j) => { start[j + 1] = start[j] + counts.get(k); });
  let nCls = 1; if (cls) for (let t = 0; t < cls.length; t++) if (cls[t] >= nCls) nCls = cls[t] + 1;
  const perCls = new Int32Array(keys.length * nCls), order = new Int32Array(kept); // each tile's triangles of each class, then where the next one goes
  for (let t = 0; t < nTri; t++) if (tile[t] >= 0) { tile[t] = place[tile[t]] * nCls + (cls ? cls[t] : 0); perCls[tile[t]]++; }
  const fill = new Int32Array(perCls.length);
  for (let j = 0; j < keys.length; j++) for (let c = 0, at = start[j]; c < nCls; c++) { fill[j * nCls + c] = at; at += perCls[j * nCls + c]; }
  for (let t = 0; t < nTri; t++) if (tile[t] >= 0) order[fill[tile[t]]++] = t;
  releaseArray(tile);
  return { keys, start, order, nCls, perCls };
}

const PART = 8;
/**
 * Each tile's triangles of a class (`S`: sortTiles') sorted by the `size` m square their middle is in, the order in a
 * square kept. @returns {{ of: Float32Array, at: Int32Array }} tile j's parts are at[j] .. at[j + 1] of `of`, 8 numbers
 *   each: its box (x0, y0, z0, x1, y1, z1), its first index in the tile, its indices
 */
function sortParts({ keys, start, order, nCls, perCls }, { attributes, index: I }, size) {
  const P = attributes.position.array, at = new Int32Array(keys.length + 1);
  let of = new Float32Array(PART * 4 * keys.length), n = 0;
  for (let j = 0; j < keys.length; j++) {
    for (let c = 0, t0 = start[j]; c < nCls; c++) {
      const t1 = t0 + perCls[j * nCls + c], squares = new Map();
      for (let q = t0; q < t1; q++) {
        const t = order[q] * 3, a = (I ? I[t] : t) * 3, b = (I ? I[t + 1] : t + 1) * 3, d = (I ? I[t + 2] : t + 2) * 3;
        const x = Math.floor((P[a] + P[b] + P[d]) / (3 * size)), z = Math.floor((P[a + 2] + P[b + 2] + P[d + 2]) / (3 * size)), key = (x + 1048576) * 2097152 + z + 1048576;
        let s = squares.get(key);
        if (!s) squares.set(key, s = { x, z, t: [] });
        s.t.push(order[q]);
      }
      let w = t0;
      for (const s of [...squares.values()].sort((a, b) => a.x - b.x || (a.x & 1 ? b.z - a.z : a.z - b.z))) { // (neighbours one after another)
        if ((n + 1) * PART > of.length) { const g = new Float32Array(2 * of.length); g.set(of); releaseArray(of); of = g; }
        let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
        const i0 = w;
        for (const tri of s.t) {
          order[w++] = tri;
          for (let e = 0; e < 3; e++) {
            const v = (I ? I[tri * 3 + e] : tri * 3 + e) * 3, x = P[v], y = P[v + 1], z = P[v + 2];
            if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
          }
        }
        of.set([x0, y0, z0, x1, y1, z1, (i0 - start[j]) * 3, (w - i0) * 3], PART * n++);
      }
      t0 = t1;
    }
    at[j + 1] = n;
  }
  return { of: of.slice(0, PART * n), at };
}

/** Tile key as chunkGeometry names it. */
export const tileName = (key) => (key === REST ? 'rest' : String(key));

/** The first index of each triangle class in tile j, one more for the end (geometry.userData.classStarts); null without classes. */
export function classStarts({ nCls, perCls }, cls, j) {
  if (!cls) return null;
  const cs = new Array(nCls + 1).fill(0);
  for (let c = 0; c < nCls; c++) cs[c + 1] = cs[c] + 3 * perCls[j * nCls + c];
  return cs;
}

/**
 * The tiles as one TileBatch holds them: each attribute's items tile after tile in one array, one index over them
 * (16 bits up to 65,535 vertices), and per tile where its part starts.
 * @returns {{ attributes: Record<string, any>, index: Uint32Array | Uint16Array, tiles: { v0: number, nv: number, i0: number, ni: number, key: string, bounds: number[] | null, classStarts: number[] | null }[] } | null}
 */
export function splitTiles(src, o = {}) {
  const S = sortTiles(src, o);
  if (!S) return null;
  const { keys, start, order } = S, I = src.index, nV = src.attributes.position.array.length / 3;
  const parts = o.parts > 0 ? sortParts(S, src, o.parts) : null;
  const remap = new Int32Array(nV), stamp = new Int32Array(nV).fill(-1);
  // the vertices each tile uses, counted first: the arrays are made once, at their size
  const at = new Int32Array(keys.length + 1);
  for (let j = 0; j < keys.length; j++) {
    let nv = 0;
    for (let q = start[j]; q < start[j + 1]; q++) for (let e = 0, t = order[q] * 3; e < 3; e++) { const v = I ? I[t + e] : t + e; if (stamp[v] !== j) { stamp[v] = j; nv++; } }
    at[j + 1] = at[j] + nv;
  }
  const V = at[keys.length], from = new Int32Array(V), index = V > 65535 ? new Uint32Array(order.length * 3) : new Uint16Array(order.length * 3);
  stamp.fill(-1);
  for (let j = 0, n = 0, w = 0; j < keys.length; j++) for (let q = start[j]; q < start[j + 1]; q++) for (let e = 0, t = order[q] * 3; e < 3; e++) {
    const v = I ? I[t + e] : t + e;
    if (stamp[v] !== j) { stamp[v] = j; remap[v] = n; from[n++] = v; }
    index[w++] = remap[v];
  }
  for (const a of [order, remap, stamp]) releaseArray(a);
  const attributes = {};
  for (const name in src.attributes) { const { array, itemSize } = src.attributes[name]; attributes[name] = gather(array, itemSize, from, V); }
  releaseArray(from);
  const P = attributes.position, plain = P instanceof Float32Array;
  return {
    attributes, index, parts,
    tiles: keys.map((k, j) => ({ v0: at[j], nv: at[j + 1] - at[j], i0: start[j] * 3, ni: (start[j + 1] - start[j]) * 3, key: tileName(k), bounds: plain ? pointBounds(P.subarray(at[j] * 3, at[j + 1] * 3)) : null, classStarts: classStarts(S, src.triClass, j) })),
  };
}

// Copied as raw bits, one loop per element width: a loop that saw every kind of typed array was several times slower.
const gather4 = (a, sz, ids, n, d) => { for (let v = 0, w = 0; v < n; v++) for (let s = ids[v] * sz, e = s + sz; s < e; s++) d[w++] = a[s]; };
const gather2 = (a, sz, ids, n, d) => { for (let v = 0, w = 0; v < n; v++) for (let s = ids[v] * sz, e = s + sz; s < e; s++) d[w++] = a[s]; };
const gather1 = (a, sz, ids, n, d) => { for (let v = 0, w = 0; v < n; v++) for (let s = ids[v] * sz, e = s + sz; s < e; s++) d[w++] = a[s]; };
export function gather(a, sz, ids, n) {
  const d = new a.constructor(n * sz), b = a.BYTES_PER_ELEMENT, as = (T, x) => new T(x.buffer, x.byteOffset, x.length);
  if (b === 4) gather4(as(Uint32Array, a), sz, ids, n, as(Uint32Array, d));
  else if (b === 2) gather2(as(Uint16Array, a), sz, ids, n, as(Uint16Array, d));
  else if (b === 1) gather1(as(Uint8Array, a), sz, ids, n, as(Uint8Array, d));
  else for (let v = 0; v < n; v++) for (let c = 0; c < sz; c++) d[v * sz + c] = a[ids[v] * sz + c];
  return d;
}
