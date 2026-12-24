// PartDraw: a big static mesh drawn by its parts in sight. The mesh keeps its geometry, its material and its place in
// the scene; its triangles, in the order they were built (a building's walls one after another, a road tile's squares),
// are cut into stretches of neighbours with a box each, and each pass draws the stretches whose boxes are in its frustum,
// the view also without those hidden behind buildings. All of a mesh's stretches are two WebGL calls: three's own draw
// with the first of them, then the rest in one multi-draw with the state three just set.
//
//   mesh.drawParts = meshParts(mesh.geometry, { tris: 160, size: 24 });   // before its arrays are let go (render/Memory.js)
//   installPartDraw(renderer, camera, occlusion)                      // once: MapWorld
// A mesh may be moved, not turned or scaled. A draw range set on its geometry (a shadow pass that leaves the relief out)
// is kept to. Without an index, with several materials or in wireframe a mesh is drawn as it is.
import { viewPlanes } from './Culling.js';

const P = 8, GAP = 3 * 24; // floats a part: its box, its first index, its indices; indices drawn rather than skipped between two stretches

/**
 * The parts of an indexed geometry: consecutive triangles, up to `tris` of them, whose box stays under `size` metres along
 * x, y and z (a larger triangle is a part of its own).
 * @param {import('three').BufferGeometry} geometry
 * @returns {Float32Array|null} null: nothing to cut (no index, or a part or two)
 */
export function meshParts(geometry, { tris = 160, size = 24 } = {}) {
  const ix = geometry.index, pos = geometry.attributes.position;
  if (!ix || !pos || pos.isInterleavedBufferAttribute || pos.itemSize !== 3 || !(pos.array instanceof Float32Array)) return null;
  const I = ix.array, A = pos.array, n = ix.count, max = 3 * tris;
  if (!I.length || n < 3 * GAP) return null;
  let out = new Float32Array(P * Math.ceil(n / max * 3 + 4)), k = 0, i0 = 0;
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  const put = (end) => {
    if ((k + 1) * P > out.length) { const b = new Float32Array(2 * out.length); b.set(out); out = b; }
    const o = P * k++;
    out[o] = x0; out[o + 1] = y0; out[o + 2] = z0; out[o + 3] = x1; out[o + 4] = y1; out[o + 5] = z1; out[o + 6] = i0; out[o + 7] = end - i0;
  };
  for (let i = 0; i < n; i += 3) {
    const a = 3 * I[i], b = 3 * I[i + 1], c = 3 * I[i + 2], ax = A[a], ay = A[a + 1], az = A[a + 2], bx = A[b], by = A[b + 1], bz = A[b + 2], cx = A[c], cy = A[c + 1], cz = A[c + 2];
    const u0 = ax < bx ? (ax < cx ? ax : cx) : bx < cx ? bx : cx, u1 = ax > bx ? (ax > cx ? ax : cx) : bx > cx ? bx : cx;
    const v0 = ay < by ? (ay < cy ? ay : cy) : by < cy ? by : cy, v1 = ay > by ? (ay > cy ? ay : cy) : by > cy ? by : cy;
    const w0 = az < bz ? (az < cz ? az : cz) : bz < cz ? bz : cz, w1 = az > bz ? (az > cz ? az : cz) : bz > cz ? bz : cz;
    const X0 = u0 < x0 ? u0 : x0, X1 = u1 > x1 ? u1 : x1, Y0 = v0 < y0 ? v0 : y0, Y1 = v1 > y1 ? v1 : y1, Z0 = w0 < z0 ? w0 : z0, Z1 = w1 > z1 ? w1 : z1;
    if (i > i0 && (i - i0 >= max || X1 - X0 > size || Y1 - Y0 > size || Z1 - Z0 > size)) {
      put(i); i0 = i; x0 = u0; x1 = u1; y0 = v0; y1 = v1; z0 = w0; z1 = w1;
    } else { x0 = X0; x1 = X1; y0 = Y0; y1 = Y1; z0 = Z0; z1 = Z1; }
  }
  put(n);
  return k > 2 ? out.slice(0, k * P) : null;
}

let S = new Int32Array(256), C = new Int32Array(256); // the stretches: first index, indices
/**
 * The stretches of `parts` in a pass: { n, S, C } (S, C: shared arrays, till the next call). planes: viewPlanes';
 * tx, ty, tz: where the mesh stands; from, to: the indices to keep to; occ: an OcclusionCuller made ready for the view, or null.
 */
export function partStretches(parts, planes, tx, ty, tz, from = 0, to = Infinity, occ = null, out = { n: 0, S, C }, seen = null) {
  let n = 0, a = -1, b = -1;
  const E = eights(parts), lit = occ && seen ? E.lit : null;
  for (let o = 0, within = false; o < parts.length; o += P) {
    let i0 = parts[o + 6], i1 = i0 + parts[o + 7];
    if (i0 >= to) break;
    if ((o & 63) === 0) { // eight neighbours at once: none in the pass, or all of them inside its frustum
      within = false;
      if (o + 64 <= parts.length) {
        const g = o >> 6, e = g * 6, X0 = E[e] + tx, Y0 = E[e + 1] + ty, Z0 = E[e + 2] + tz, X1 = E[e + 3] + tx, Y1 = E[e + 4] + ty, Z1 = E[e + 5] + tz;
        let side = 2;
        for (let p = 0; p < 24; p += 4) {
          const u = planes[p], v = planes[p + 1], w = planes[p + 2], d = planes[p + 3];
          if (u * (u > 0 ? X1 : X0) + v * (v > 0 ? Y1 : Y0) + w * (w > 0 ? Z1 : Z0) + d < 0) { side = 0; break; }
          if (side === 2 && u * (u > 0 ? X0 : X1) + v * (v > 0 ? Y0 : Y1) + w * (w > 0 ? Z0 : Z1) + d < 0) side = 1;
        }
        if (!side || (lit && occ.asks(lit, g) && (lit[g] = +!occ.hides(X0 - 0.05, Y0 - 0.05, Z0 - 0.05, X1 + 0.05, Y1 + 0.05, Z1 + 0.05)) === 0)) { o += 56; continue; }
        within = side === 2;
      }
    }
    if (i1 <= from) continue;
    const x0 = parts[o] + tx, y0 = parts[o + 1] + ty, z0 = parts[o + 2] + tz, x1 = parts[o + 3] + tx, y1 = parts[o + 4] + ty, z1 = parts[o + 5] + tz;
    let inside = true;
    if (!within) for (let p = 0; p < 24; p += 4) { const u = planes[p], v = planes[p + 1], w = planes[p + 2]; if (u * (u > 0 ? x1 : x0) + v * (v > 0 ? y1 : y0) + w * (w > 0 ? z1 : z0) + planes[p + 3] < 0) { inside = false; break; } }
    if (!inside) continue;
    if (occ && (!seen || occ.asks(seen, o / P))) { if (occ.hides(x0 - 0.05, y0 - 0.05, z0 - 0.05, x1 + 0.05, y1 + 0.05, z1 + 0.05)) { if (seen) seen[o / P] = 0; continue; } if (seen) seen[o / P] = 1; }
    if (i0 < from) i0 = from; if (i1 > to) i1 = to;
    if (a >= 0 && i0 - b < GAP) { b = i1; continue; }
    if (a >= 0) { if (n === S.length) grow(); S[n] = a; C[n++] = b - a; }
    a = i0; b = i1;
  }
  if (a >= 0) { if (n === S.length) grow(); S[n] = a; C[n++] = b - a; }
  out.n = n; out.S = S; out.C = C;
  return out;
}
/** The boxes of each eight parts in turn (6 numbers each; lit: whether each showed when last asked), made once. */
const _eights = new WeakMap();
function eights(parts) {
  let E = _eights.get(parts);
  if (E) return E;
  const n = parts.length >> 6;
  E = new Float32Array(n * 6);
  for (let g = 0; g < n; g++) for (let c = 0; c < 3; c++) {
    let a = Infinity, b = -Infinity;
    for (let o = g * 64; o < g * 64 + 64; o += P) { if (parts[o + c] < a) a = parts[o + c]; if (parts[o + 3 + c] > b) b = parts[o + 3 + c]; }
    E[g * 6 + c] = a; E[g * 6 + 3 + c] = b;
  }
  E.lit = new Uint8Array(n);
  _eights.set(parts, E);
  return E;
}
function grow() { const s = new Int32Array(2 * S.length), c = new Int32Array(2 * C.length); s.set(S); c.set(C); S = s; C = c; }

/** From here on `renderer` draws a mesh with `drawParts` by those in sight; occlusion's answers for `camera`'s passes. Returns what takes it out again. */
export function installPartDraw(renderer, camera, occlusion = null) {
  const own = renderer.renderBufferDirect, gl = renderer.getContext(), ext = gl.getExtension('WEBGL_multi_draw'), planes = new Float64Array(24), R = { n: 0, S, C };
  let cam = null, frame = -1, ranges = new Int32Array(256);
  const pv = new Float64Array(20);
  if (!ext) return () => {};
  const draw = renderer.renderBufferDirect = function (c, scene, geometry, material, object, group) {
    if (object.count === 0 && object.isInstancedMesh) return undefined; // (nothing of it in this pass: no program, no state)
    const parts = object.drawParts;
    if (!parts || group || !geometry.index || material.wireframe || c.isArrayCamera) return own.call(this, c, scene, geometry, material, object, group);
    const E = object.matrixWorld.elements, I = this.info, V = c.matrixWorldInverse.elements, Q = c.projectionMatrix.elements;
    let same = cam === c && frame === I.render.frame;
    for (let i = 0; i < 16 && same; i++) same = pv[i] === V[i];
    if (!same || pv[16] !== Q[0] || pv[17] !== Q[5] || pv[18] !== Q[8] || pv[19] !== Q[9]) { cam = c; frame = I.render.frame; pv.set(V); pv[16] = Q[0]; pv[17] = Q[5]; pv[18] = Q[8]; pv[19] = Q[9]; viewPlanes(c, planes); }
    const occ = occlusion && scene !== null && c === camera && material.depthTest && occlusion.ready(c) ? occlusion : null;
    const D = geometry.drawRange, d0 = D.start, d1 = D.count, r = partStretches(parts, planes, E[12], E[13], E[14], d0, d0 + d1, occ, R, occ ? object.partsSeen || (object.partsSeen = new Uint8Array(parts.length / P)) : null);
    if (!r.n) return undefined;
    D.start = r.S[0]; D.count = r.C[0];
    own.call(this, c, scene, geometry, material, object, group);
    D.start = d0; D.count = d1;
    const n = r.n - 1;
    if (!n) return undefined;
    // the others with the program, the vertex array and the state of the first
    const A = geometry.index.array, bytes = geometry.index.count && A.BYTES_PER_ELEMENT;
    if (ranges.length < 2 * n) ranges = new Int32Array(4 * n);
    let tris = 0;
    for (let i = 0; i < n; i++) { ranges[i] = r.C[i + 1]; ranges[n + i] = r.S[i + 1] * bytes; tris += r.C[i + 1] / 3; }
    ext.multiDrawElementsWEBGL(gl.TRIANGLES, ranges, 0, bytes === 2 ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT, ranges, n, n);
    I.render.calls++; I.render.triangles += tris;
    return undefined;
  };
  return () => { if (renderer.renderBufferDirect === draw) renderer.renderBufferDirect = own; };
}
