// drapeFlat: a flat map polygon draped on hilly ground with few triangles, for what lies well above the ground mesh
// (car parks and plazas, 4.5 and 8 cm up). drapePolygon (Terrain.js) follows the ground's lattice cell by cell; this
// takes blocks of up to 8 x 8 cells wherever the ground in the block is a plane to within `tol`, so the surface stays
// within 2 tol of the ground. Where even one cell is not a plane it is drawn as the lattice's own two triangles.
//
// No gaps: the blocks come from the ground alone (aligned to the lattice's own start), so two polygons that share a
// side, a bay row and its aisle, are cut at the same points of it; and where a block meets smaller ones, their corners
// on its side are corners of its outline too. Heights are read from the lattice at every corner.
import * as THREE from 'three';
import { clipConvex, sampleLevel } from './Terrain.js';

const BLOCK = 8; // cells a side, the largest block (a power of two)
const NEAR = 1e-6;
const areaOf = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return a / 2; };

/**
 * A polygon with holes as convex pieces (its triangles, joined while the piece stays convex): a piece cut by a block is
 * one convex ring, where a notched outline cut by it can fall apart into rings the clip would join along the block's side.
 */
function convexPieces(outer, holes) {
  const turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const convex = (ring) => { let s = 0; for (let i = 0; i < ring.length; i++) { const t = turn(ring[i], ring[(i + 1) % ring.length], ring[(i + 2) % ring.length]); if (Math.abs(t) < 1e-9) continue; if (s && Math.sign(t) !== s) return false; s = Math.sign(t); } return true; };
  if (!holes.length && outer.length < 6 && convex(outer)) return [outer];
  const all = outer.concat(...holes), flat = (r) => r.map((p) => new THREE.Vector2(p[0], p[1]));
  const faces = THREE.ShapeUtils.triangulateShape(flat(outer), holes.map(flat)).filter((f) => Math.abs(turn(all[f[0]], all[f[1]], all[f[2]])) > 1e-9)
    .map((f) => (turn(all[f[0]], all[f[1]], all[f[2]]) > 0 ? [f[0], f[1], f[2]] : [f[0], f[2], f[1]]));
  const side = new Map(), key = (a, b) => a * all.length + b; // a directed side -> its piece
  faces.forEach((f, n) => f.forEach((a, q) => side.set(key(a, f[(q + 1) % f.length]), n)));
  for (let n = 0; n < faces.length; n++) {
    for (let q = 0; faces[n] && q < faces[n].length; q++) {
      const f = faces[n], a = f[q], b = f[(q + 1) % f.length], m = side.get(key(b, a));
      if (m === undefined || m === n || !faces[m]) continue;
      const g = faces[m], o = g.indexOf(a), joined = [...f.slice(0, q + 1), ...g.slice(o + 1), ...g.slice(0, g.indexOf(b) > o ? 0 : o)].filter((v, i, l) => l.indexOf(v) === i);
      if (joined.length !== f.length + g.length - 2 || !convex(joined.map((v) => all[v]))) continue;
      faces[m] = null; faces[n] = joined; q = -1;
      joined.forEach((v, i) => side.set(key(v, joined[(i + 1) % joined.length]), n));
    }
  }
  return faces.filter(Boolean).map((f) => f.map((v) => all[v]));
}

const SMALL = 64, PREV = new Uint8Array(SMALL), NEXT = new Uint8Array(SMALL), EARS = new Uint8Array(3 * SMALL);
/**
 * A small ring's triangles as THREE.ShapeUtils.triangulateShape cuts them (earcut 3's first pass, the same tests in the
 * same order), without its objects: how many, their corners in EARS; -1 where that pass alone does not finish (or the
 * ring is large, or ends on its first point): ask it.
 */
export function earsOf(r) {
  const n = r.length; if (n < 3 || n > SMALL || (r[0][0] === r[n - 1][0] && r[0][1] === r[n - 1][1])) return -1;
  let sum = 0; for (let i = 0, j = n - 1; i < n; j = i++) sum += (r[j][0] - r[i][0]) * (r[i][1] + r[j][1]);
  const on = sum > 0 ? 1 : n - 1; // (round the ring as it is, or the other way)
  for (let i = 0; i < n; i++) { NEXT[i] = (i + on) % n; PREV[i] = (i + n - on) % n; }
  let ear = sum > 0 ? n - 1 : 0, stop = ear, m = 0;
  while (PREV[ear] !== NEXT[ear]) {
    const p = PREV[ear], q = NEXT[ear];
    if (isEar(r, p, ear, q)) { EARS[m++] = p; EARS[m++] = ear; EARS[m++] = q; NEXT[p] = q; PREV[q] = p; ear = stop = NEXT[q]; continue; }
    ear = q; if (ear === stop) return -1;
  }
  return m / 3;
}
/** earcut's isEar. */
function isEar(r, a, b, c) {
  const ax = r[a][0], ay = r[a][1], bx = r[b][0], by = r[b][1], cx = r[c][0], cy = r[c][1];
  if ((by - ay) * (cx - bx) - (bx - ax) * (cy - by) >= 0) return false;
  const x0 = Math.min(ax, bx, cx), y0 = Math.min(ay, by, cy), x1 = Math.max(ax, bx, cx), y1 = Math.max(ay, by, cy);
  for (let p = NEXT[c]; p !== a; p = NEXT[p]) {
    const x = r[p][0], y = r[p][1];
    if (!(x >= x0 && x <= x1 && y >= y0 && y <= y1) || (ax === x && ay === y)) continue;
    if (!((cx - x) * (ay - y) >= (ax - x) * (cy - y) && (ax - x) * (by - y) >= (bx - x) * (ay - y) && (bx - x) * (cy - y) >= (cx - x) * (by - y))) continue;
    const u = r[PREV[p]], v = r[NEXT[p]];
    if ((y - u[1]) * (v[0] - x) - (x - u[0]) * (v[1] - y) >= 0) return false;
  }
  return true;
}

// The ground at the corners met last, by their exact place: x, z, height, normal. The blocks round a lattice point and the
// pieces on both sides of a cut meet in the same corners.
const MET = 1024, met = new Float64Array(6 * MET);

/** Whether the lattice's points of a block of m x m cells at (i, k) lie within tol of their best plane. */
function isPlane(at, i, k, m, tol) {
  const n = m + 1, c = m / 2; let sum = 0, su = 0, sv = 0, uu = 0;
  for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const h = at(i + a, k + b); sum += h; su += h * (a - c); sv += h * (b - c); uu += (a - c) * (a - c); }
  const mean = sum / (n * n), gu = su / uu, gv = sv / uu;
  for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) if (Math.abs(at(i + a, k + b) - mean - gu * (a - c) - gv * (b - c)) > tol) return false;
  return true;
}

/**
 * @param {any} surface a ground of one lattice level (TerrainPages.js)
 * @param {number[][]} outer ring [x, z]  @param {number[][][]} holes
 * @param {number} yOff added to the ground's height
 * @param {{ vert: (x: number, y: number, z: number, n: number[]) => number, tri: (a: number, b: number, c: number) => void }} sink as drapePolygon's
 * @param {number} [tol] m
 * @returns {number} triangles
 */
export function drapeFlat(surface, outer, holes, yOff, sink, tol = 0.015) {
  if (!outer || outer.length < 3) return 0;
  const l = surface.levels[0], c = l.cell, nx = l.nx, at = l.at || ((i, k) => l.h[k * nx + i]);
  const pieces = convexPieces(outer, (holes || []).filter((h) => h && h.length >= 3));
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [x, z] of outer) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  const i0 = Math.max(0, Math.floor((x0 - l.x0) / c)), i1 = Math.min(l.nx - 2, Math.floor((x1 - l.x0) / c));
  const k0 = Math.max(0, Math.floor((z0 - l.z0) / c)), k1 = Math.min(l.nz - 2, Math.floor((z1 - l.z0) / c));
  if (i0 > i1 || k0 > k1) return 0;

  // the blocks over the polygon's box: [i, k, size, plane], and every corner of one
  const blocks = [], corners = new Set();
  const split = (i, k, m) => {
    if (i > i1 || k > k1 || i + m <= i0 || k + m <= k0) return;
    const whole = i + m < l.nx && k + m < l.nz, plane = whole && isPlane(at, i, k, m, tol);
    if (!plane && m > 1) { const h = m / 2; split(i, k, h); split(i + h, k, h); split(i, k + h, h); split(i + h, k + h, h); return; }
    if (!whole) return;
    blocks.push([i, k, m, plane]);
    corners.add(k * nx + i); corners.add(k * nx + i + m); corners.add((k + m) * nx + i); corners.add((k + m) * nx + i + m);
  };
  // (the lattice past the box: a smaller block outside the polygon's box may meet a side only outside the polygon)
  for (let k = k0 - (k0 % BLOCK); k <= k1; k += BLOCK) for (let i = i0 - (i0 % BLOCK); i <= i1; i += BLOCK) split(i, k, BLOCK);

  const P = [], nrm = [0, 1, 0]; let tris = 0;
  met.fill(NaN);
  const vert = (x, z) => {
    const q = 6 * ((Math.imul((x * 64) | 0, 0x9e3779b1) ^ Math.imul((z * 64) | 0, 0x85ebca6b)) >>> 22);
    if (met[q] === x && met[q + 1] === z) { nrm[0] = met[q + 3]; nrm[1] = met[q + 4]; nrm[2] = met[q + 5]; }
    else { surface.normalAt(x, z, nrm); met[q] = x; met[q + 1] = z; met[q + 2] = sampleLevel(l, x, z); met[q + 3] = nrm[0]; met[q + 4] = nrm[1]; met[q + 5] = nrm[2]; }
    const v = sink.vert(x, met[q + 2] + yOff, z, nrm); P[v] = [x, z]; return v;
  };
  const tri = (a, b, d) => {
    const A = P[a], B = P[b], D = P[d], up = (B[1] - A[1]) * (D[0] - A[0]) - (B[0] - A[0]) * (D[1] - A[1]);
    if (Math.abs(up) < 1e-9) return;
    if (up > 0) sink.tri(a, b, d); else sink.tri(a, d, b);
    tris++;
  };
  /** A ring clipped to a block, with the smaller blocks' corners on the block's sides added to it. */
  const cornered = (ring, i, k, m) => {
    if (m === 1) return ring;
    const X0 = l.x0 + i * c, Z0 = l.z0 + k * c, X1 = X0 + m * c, Z1 = Z0 + m * c, out = [];
    for (let q = 0; q < ring.length; q++) {
      const a = ring[q], b = ring[(q + 1) % ring.length]; out.push(a);
      const side = (axis, v) => Math.abs(a[axis] - v) < NEAR && Math.abs(b[axis] - v) < NEAR;
      const run = side(0, X0) ? [1, i] : side(0, X1) ? [1, i + m] : side(1, Z0) ? [0, k] : side(1, Z1) ? [0, k + m] : null;
      if (!run) continue;
      const along = run[0], o = along ? l.z0 : l.x0, from = (a[along] - o) / c, to = (b[along] - o) / c, d = to > from ? 1 : -1;
      for (let g = d > 0 ? Math.floor(from + NEAR) + 1 : Math.ceil(from - NEAR) - 1; d > 0 ? g < to - NEAR : g > to + NEAR; g += d) {
        if (corners.has(along ? g * nx + run[1] : run[1] * nx + g)) out.push(along ? [a[0], o + g * c] : [o + g * c, a[1]]);
      }
    }
    return out;
  };
  const fill = (ring) => {
    const ids = ring.map((p) => vert(p[0], p[1]));
    if (ids.length === 3) { tri(ids[0], ids[1], ids[2]); return; }
    const n = earsOf(ring);
    if (n >= 0) { for (let q = 0; q < 3 * n; q += 3) tri(ids[EARS[q]], ids[EARS[q + 1]], ids[EARS[q + 2]]); return; }
    for (const f of THREE.ShapeUtils.triangulateShape(ring.map((p) => new THREE.Vector2(p[0], p[1])), [])) tri(ids[f[0]], ids[f[1]], ids[f[2]]);
  };
  const box = new Float64Array(4 * pieces.length); // each piece's, a hair larger: what misses a block is not cut by it
  pieces.forEach((p, q) => { const xs = p.map((v) => v[0]), zs = p.map((v) => v[1]); box[4 * q] = Math.min(...xs) - NEAR; box[4 * q + 1] = Math.min(...zs) - NEAR; box[4 * q + 2] = Math.max(...xs) + NEAR; box[4 * q + 3] = Math.max(...zs) + NEAR; });
  for (const [i, k, m, plane] of blocks) {
    const X0 = l.x0 + i * c, Z0 = l.z0 + k * c, X1 = X0 + m * c, Z1 = Z0 + m * c;
    const parts = plane ? [[[X0, Z0], [X1, Z0], [X1, Z1], [X0, Z1]]] : [[[X0, Z0], [X1, Z0], [X1, Z1]], [[X0, Z0], [X1, Z1], [X0, Z1]]]; // (the lattice's diagonal)
    for (const T of parts) for (let q = 0; q < pieces.length; q++) {
      if (box[4 * q] > X1 || box[4 * q + 2] < X0 || box[4 * q + 1] > Z1 || box[4 * q + 3] < Z0) continue;
      const ring = clipConvex(pieces[q], T);
      if (Math.abs(areaOf(ring)) >= 1e-4) fill(cornered(ring, i, k, m));
    }
  }
  return tris;
}
