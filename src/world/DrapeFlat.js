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
  const vert = (x, z) => { surface.normalAt(x, z, nrm); const v = sink.vert(x, sampleLevel(l, x, z) + yOff, z, nrm); P[v] = [x, z]; return v; };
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
    for (const f of THREE.ShapeUtils.triangulateShape(ring.map((p) => new THREE.Vector2(p[0], p[1])), [])) tri(ids[f[0]], ids[f[1]], ids[f[2]]);
  };
  for (const [i, k, m, plane] of blocks) {
    const X0 = l.x0 + i * c, Z0 = l.z0 + k * c, X1 = X0 + m * c, Z1 = Z0 + m * c;
    const parts = plane ? [[[X0, Z0], [X1, Z0], [X1, Z1], [X0, Z1]]] : [[[X0, Z0], [X1, Z0], [X1, Z1]], [[X0, Z0], [X1, Z1], [X0, Z1]]]; // (the lattice's diagonal)
    for (const T of parts) for (const piece of pieces) {
      const ring = clipConvex(piece, T);
      if (Math.abs(areaOf(ring)) >= 1e-4) fill(cornered(ring, i, k, m));
    }
  }
  return tris;
}
