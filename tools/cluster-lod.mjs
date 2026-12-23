#!/usr/bin/env node
// Cluster LOD, the build step (render/ClusterLOD.js draws the result): one level of a .glb model (the node given, its
// children included) becomes a hierarchy of clusters chosen at run time by their error on the screen, in place of
// hand-made levels. Made at build time with meshoptimizer (clusterizer and simplifier):
//   1. the triangles are cut into clusters of about 128 (meshopt buildMeshlets on the welded mesh)
//   2. 4 to 8 neighbouring clusters (sharing the most corners) form a group; the group is simplified to about half its
//      triangles with every corner it shares with a triangle outside it locked, so its border never moves; the result
//      is cut into clusters again; repeat until one cluster is left or nothing simplifies any more (the roots)
//   3. every group keeps a bounding sphere (enclosing its children's) and an error in metres (the simplifier's,
//      at least its children's): monotone up the hierarchy, so the run-time rule "draw a cluster when its own group's
//      error projects under the threshold and its parent group's does not" gives one consistent cut with no cracks
// The simplifier sees the mesh welded by position and appearance class (the material, and for a face of one colour
// cell its uv), so material borders are seams it may shorten but never cross, while hard normals and uv splits do not
// stop it (the landmarks' flat-shaded faces split every corner: unwelded, nothing simplifies). A simplified triangle's
// corners take the original vertex of their class whose normal, uv and colour continue the input triangle it lies on,
// or a new vertex with those values extrapolated (linear uvs on walls stay exact). On an atlas of pictures (`--pictures`:
// shop windows, striped awnings side by side) an extrapolated uv would run into the next picture, so there a corner's uv
// is part of its class, and a mirrored face has corners of its own: a picture's edge is a seam.
// `--tessellate=N` first splits every triangle into four N times, edge midpoints moved onto the smooth surface the
// normals describe (Phong tessellation, alpha 0.75; hard and open edges stay straight): a denser model to prove the
// hierarchy draws detail where it shows.
//
// Output: <name>.clod.glb beside the input (or --out): one node <name> whose mesh has one primitive per material; each
// primitive's index buffer holds every level, cluster after cluster. Mesh extras `clusterLod`: { version, groups,
// clusters, materials (the primitive count), table (a bufferView), levels, triangles, rootError }; the table (4-byte
// words): groups G x [cx, cy, cz, r, error] f32, cluster spheres C x [cx, cy, cz, r] f32, cluster links C x [producing
// group, consuming group] i32 (-1: the original triangles / a root), index offsets M x (C + 1) u32 (material m's
// cluster c is indices [off[m][c], off[m][c + 1]) of primitive m). Meshopt-compressed (EXT_meshopt_compression,
// KHR_mesh_quantization): positions and uvs as floats with 14- and 12-bit mantissas (exponent filter; the landmarks'
// gltfpack files keep 13 and 11), normals octahedral in 8 bits, colours 8 bits; materials and textures as in the input.
//
//   node tools/cluster-lod.mjs <file.glb ...> [--node=name] [--out=file] [--tessellate=N] [--manifest=landmarks.json]
//     --node        the level to build from (default: the file's name, the landmarks' near level)
//     --manifest    a landmark set (landmarks.json): every landmark's near level, its `clusters` entry written (file,
//                   levels, clusters, triangles, root error, bytes, build ms); `--dense=id:N,...` those landmarks also
//                   as <id>-dense.clod.glb, tessellated N times first, in `dense`; a landmark with a `detail` node (a
//                   modelled fourth level: Atlanta's twin tower) has its dense file built from that, untessellated;
//                   `--thin=id:K,...` those landmarks' errors times K, so they keep their detail K times further off (a
//                   wheel's spokes, an open crown: the simplifier weighs a rod by its width and drops it whole)
//     --pictures    the materials that are an atlas of pictures, by name (default shops: Atlanta's shopping streets)
//                   A Blender bake of the set rewrites
//                   landmarks.json without these entries (the game then draws the three levels): run it again after
//                   one (`npm run landmarks:clusters` for Atlanta)
//   import { buildClusterLOD, readGlb, levelMesh } from './cluster-lod.mjs'   (test/cluster-lod.mjs)
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { MeshoptClusterizer, MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { isMain, parseArgs } from './cli.mjs';

const CLUSTER = 128, GROUP = 4, GROUP_MAX = 8, STUCK = 0.85, BIG = 3e38;
const COMP = { 5120: [Int8Array, 127], 5121: [Uint8Array, 255], 5122: [Int16Array, 32767], 5123: [Uint16Array, 65535], 5125: [Uint32Array, 1], 5126: [Float32Array, 1] };
const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const ready = () => Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready, MeshoptClusterizer.ready]);

// ------------------------------------------------------------------------------------------------------ reading
/** A .glb's JSON and its accessors as float arrays (meshopt-decoded, normalized values scaled back). */
export async function readGlb(buf) {
  await ready();
  const b = Buffer.from(buf.buffer || buf, buf.byteOffset || 0, buf.byteLength), jl = b.readUInt32LE(12);
  const json = JSON.parse(b.subarray(20, 20 + jl).toString()), bin = b.subarray(28 + jl, 28 + jl + b.readUInt32LE(20 + jl));
  const views = json.bufferViews.map((v) => {
    const m = v.extensions && v.extensions.EXT_meshopt_compression;
    if (!m) return bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength);
    const out = new Uint8Array(m.count * m.byteStride);
    MeshoptDecoder.decodeGltfBuffer(out, m.count, m.byteStride, bin.subarray(m.byteOffset || 0, (m.byteOffset || 0) + m.byteLength), m.mode, m.filter);
    return out;
  });
  const accessor = (i) => {
    const a = json.accessors[i], n = SIZE[a.type], [T, norm] = COMP[a.componentType], data = views[a.bufferView];
    const stride = json.bufferViews[a.bufferView].byteStride || n * T.BYTES_PER_ELEMENT, out = new Float32Array(a.count * n);
    for (let k = 0; k < a.count; k++) {
      const src = new T(data.buffer, data.byteOffset + (a.byteOffset || 0) + k * stride, n);
      for (let c = 0; c < n; c++) out[k * n + c] = a.normalized ? Math.max(src[c] / norm, -1) : src[c];
    }
    return out;
  };
  return { json, accessor };
}

/**
 * The triangles of one node and its children in the scene's frame, as wedges (original vertices): { pos, nor, uv,
 * col (rgba), mat (glTF material index) } flat arrays and tri (wedge triples).
 */
export function levelMesh({ json, accessor }, name) {
  const root = json.nodes.findIndex((n) => n.name === name);
  if (root < 0) throw new Error(`cluster-lod: no node '${name}'`);
  const parent = new Map();
  json.nodes.forEach((n, i) => (n.children || []).forEach((c) => parent.set(c, i)));
  const local = (n) => (n.matrix ? new THREE.Matrix4().fromArray(n.matrix) : new THREE.Matrix4().compose(new THREE.Vector3(...(n.translation || [0, 0, 0])),
    new THREE.Quaternion(...(n.rotation || [0, 0, 0, 1])), new THREE.Vector3(...(n.scale || [1, 1, 1]))));
  const world = (i) => (parent.has(i) ? world(parent.get(i)).multiply(local(json.nodes[i])) : local(json.nodes[i]));
  const W = { pos: [], nor: [], uv: [], col: [], mat: [] }, tri = [], v = new THREE.Vector3(), N = new THREE.Matrix3();
  const walk = (i) => {
    const node = json.nodes[i], M = world(i);
    N.getNormalMatrix(M);
    if (node.mesh != null) for (const p of json.meshes[node.mesh].primitives) {
      if ((p.mode ?? 4) !== 4) continue;
      const P = accessor(p.attributes.POSITION), n = P.length / 3, base = W.mat.length;
      const Nn = p.attributes.NORMAL != null ? accessor(p.attributes.NORMAL) : null, U = p.attributes.TEXCOORD_0 != null ? accessor(p.attributes.TEXCOORD_0) : null;
      const C = p.attributes.COLOR_0 != null ? accessor(p.attributes.COLOR_0) : null, cs = C ? C.length / n : 0;
      for (let k = 0; k < n; k++) {
        v.fromArray(P, k * 3).applyMatrix4(M); W.pos.push(v.x, v.y, v.z);
        if (Nn) v.fromArray(Nn, k * 3).applyMatrix3(N).normalize(); else v.set(0, 1, 0);
        W.nor.push(v.x, v.y, v.z);
        W.uv.push(U ? U[k * 2] : 0, U ? U[k * 2 + 1] : 0);
        W.col.push(C ? C[k * cs] : 1, C ? C[k * cs + 1] : 1, C ? C[k * cs + 2] : 1, cs === 4 ? C[k * cs + 3] : 1);
        W.mat.push(p.material ?? 0);
      }
      const I = p.indices != null ? accessor(p.indices) : Float32Array.from({ length: n }, (_, k) => k);
      for (const x of I) tri.push(base + x);
    }
    for (const c of node.children || []) walk(c);
  };
  walk(root);
  return { ...W, tri, extras: json.nodes[root].extras || {} };
}

// ------------------------------------------------------------------------------------------------------ tessellation
/** Split every triangle into four `levels` times; a smooth edge's midpoint moves onto the Phong surface (alpha 0.75). */
export function tessellate(m, levels) {
  for (let l = 0; l < levels; l++) {
    const { pos, nor } = m, pid = weld(m.pos, () => ''), edges = new Map(), key = (a, b) => (a < b ? `${a},${b}` : `${b},${a}`);
    // per position edge: the normals of its ends as each triangle on it sees them (smooth: one normal at each end)
    for (let t = 0; t < m.tri.length; t += 3) for (let k = 0; k < 3; k++) {
      const a = m.tri[t + k], b = m.tri[t + (k + 1) % 3], e = key(pid.of[a], pid.of[b]);
      let s = edges.get(e); if (!s) edges.set(e, s = { n: 0, ends: new Map() });
      s.n++;
      for (const w of [a, b]) { const p = pid.of[w], q = s.ends.get(p); if (q === undefined) s.ends.set(p, w); else if (!same(nor, q, w)) s.smooth = false; }
    }
    const mid = new Map(), at = new Map(), out = [];
    const middle = (a, b) => {
      const pk = key(pid.of[a], pid.of[b]), wk = key(a, b);
      if (mid.has(wk)) return mid.get(wk);
      if (!at.has(pk)) { // one position per position edge, so both sides of a seam split at the same point
        const s = edges.get(pk), p = [0, 1, 2].map((c) => (pos[a * 3 + c] + pos[b * 3 + c]) / 2);
        if (s.n > 1 && s.smooth !== false) {
          const q = [0, 0, 0];
          for (const w of [a, b]) { const d = (p[0] - pos[w * 3]) * nor[w * 3] + (p[1] - pos[w * 3 + 1]) * nor[w * 3 + 1] + (p[2] - pos[w * 3 + 2]) * nor[w * 3 + 2]; for (let c = 0; c < 3; c++) q[c] += (p[c] - d * nor[w * 3 + c]) / 2; }
          for (let c = 0; c < 3; c++) p[c] = 0.25 * p[c] + 0.75 * q[c];
        }
        at.set(pk, p);
      }
      const w = m.mat.length, n = [0, 1, 2].map((c) => nor[a * 3 + c] + nor[b * 3 + c]), l = Math.hypot(...n) || 1;
      m.pos.push(...at.get(pk)); m.nor.push(n[0] / l, n[1] / l, n[2] / l);
      m.uv.push((m.uv[a * 2] + m.uv[b * 2]) / 2, (m.uv[a * 2 + 1] + m.uv[b * 2 + 1]) / 2);
      for (let c = 0; c < 4; c++) m.col.push((m.col[a * 4 + c] + m.col[b * 4 + c]) / 2);
      m.mat.push(m.mat[a]); mid.set(wk, w);
      return w;
    };
    for (let t = 0; t < m.tri.length; t += 3) {
      const [a, b, c] = [m.tri[t], m.tri[t + 1], m.tri[t + 2]], ab = middle(a, b), bc = middle(b, c), ca = middle(c, a);
      out.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
    }
    m.tri = out;
  }
  return m;
}
const same = (nor, a, b) => Math.abs(nor[a * 3] - nor[b * 3]) + Math.abs(nor[a * 3 + 1] - nor[b * 3 + 1]) + Math.abs(nor[a * 3 + 2] - nor[b * 3 + 2]) < 1e-4;

/** Weld wedges by exact position and a class key: { of: wedge -> id, pos: Float32Array of the ids' positions, first }. */
function weld(pos, cls) {
  const ids = new Map(), of = new Uint32Array(pos.length / 3), P = [], first = [];
  for (let w = 0; w < of.length; w++) {
    const k = `${pos[w * 3]},${pos[w * 3 + 1]},${pos[w * 3 + 2]}|${cls(w)}`;
    let id = ids.get(k);
    if (id === undefined) { id = first.length; ids.set(k, id); P.push(pos[w * 3], pos[w * 3 + 1], pos[w * 3 + 2]); first.push(w); }
    of[w] = id;
  }
  return { of, pos: Float32Array.from(P), first };
}

// ------------------------------------------------------------------------------------------------------ spheres
function sphereOf(P, verts) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const v of verts) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], P[v * 3 + c]); hi[c] = Math.max(hi[c], P[v * 3 + c]); }
  const s = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2, 0];
  for (const v of verts) s[3] = Math.max(s[3], Math.hypot(P[v * 3] - s[0], P[v * 3 + 1] - s[1], P[v * 3 + 2] - s[2]));
  return s;
}
function mergeSpheres(list) {
  const s = list[0].slice(0, 4);
  for (const q of list.slice(1)) {
    const d = Math.hypot(q[0] - s[0], q[1] - s[1], q[2] - s[2]);
    if (d + q[3] <= s[3]) continue;
    if (d + s[3] <= q[3]) { s.splice(0, 4, q[0], q[1], q[2], q[3]); continue; }
    const r = (d + s[3] + q[3]) / 2, k = (r - s[3]) / d;
    for (let c = 0; c < 3; c++) s[c] += (q[c] - s[c]) * k;
    s[3] = r * (1 + 1e-6) + 1e-6;
  }
  return s;
}

// ------------------------------------------------------------------------------------------------------ the hierarchy
/**
 * Build the hierarchy of a mesh from levelMesh (wedges and triangles; changed in place: new wedges are appended).
 * Returns { mesh, tris: { w (wedge triples), v (welded triples) }, P (welded positions), posOf (welded -> position id),
 * groups: [{ sphere, error, level }], clusters: [{ tris, sphere, prod, cons, level }], levels, ms }. `thin` multiplies
 * the simplifier's errors (--thin); `pictures`: the material indices that are an atlas of pictures.
 */
export function buildClusterLOD(mesh, { thin = 1, pictures = [] } = {}) {
  const t0 = performance.now(), m = mesh, atlas = new Set(pictures), twin = new Map(), mirrored = new Set();
  // a picture beside its mirror image has the same uv at the edge they share: the mirrored one gets corners of its own
  for (let t = 0; atlas.size && t < m.tri.length; t += 3) {
    const [a, b, c] = [m.tri[t] * 2, m.tri[t + 1] * 2, m.tri[t + 2] * 2];
    if (!atlas.has(m.mat[m.tri[t]]) || (m.uv[b] - m.uv[a]) * (m.uv[c + 1] - m.uv[a + 1]) >= (m.uv[c] - m.uv[a]) * (m.uv[b + 1] - m.uv[a + 1])) continue;
    for (let k = 0; k < 3; k++) {
      const w = m.tri[t + k];
      if (!twin.has(w)) {
        twin.set(w, m.mat.length); mirrored.add(m.mat.length);
        for (const [arr, n] of [[m.pos, 3], [m.nor, 3], [m.uv, 2], [m.col, 4], [m.mat, 1]]) for (let i = 0; i < n; i++) arr.push(arr[w * n + i]);
      }
      m.tri[t + k] = twin.get(w);
    }
  }
  // appearance class of a wedge: its material, and the uv of a one-cell face (all corners one uv: a colour of the plain tile)
  const cell = new Map();
  for (let t = 0; t < m.tri.length; t += 3) {
    const [a, b, c] = [m.tri[t], m.tri[t + 1], m.tri[t + 2]];
    if (m.uv[a * 2] === m.uv[b * 2] && m.uv[a * 2] === m.uv[c * 2] && m.uv[a * 2 + 1] === m.uv[b * 2 + 1] && m.uv[a * 2 + 1] === m.uv[c * 2 + 1]) for (const w of [a, b, c]) cell.set(w, `${m.uv[a * 2]},${m.uv[a * 2 + 1]}`);
  }
  const pic = (w) => (atlas.has(m.mat[w]) ? `${mirrored.has(w) ? '-' : '+'}${m.uv[w * 2].toFixed(4)},${m.uv[w * 2 + 1].toFixed(4)}` : '');
  const V = weld(m.pos, (w) => `${m.mat[w]}/${cell.get(w) || pic(w)}`), P = V.pos, nv = V.first.length;
  const posOf = weld(P, () => '').of; // welded vertex -> position id (material seams share one)
  const TW = [], TV = []; // wedge and welded triples of every triangle, the original ones first
  for (let t = 0; t < m.tri.length; t += 3) {
    const v = [V.of[m.tri[t]], V.of[m.tri[t + 1]], V.of[m.tri[t + 2]]];
    if (posOf[v[0]] === posOf[v[1]] || posOf[v[1]] === posOf[v[2]] || posOf[v[2]] === posOf[v[0]]) continue; // degenerate
    TW.push(m.tri[t], m.tri[t + 1], m.tri[t + 2]); TV.push(...v);
  }
  const wedgesOf = Array.from({ length: nv }, () => []); // welded vertex -> its wedges (new ones appended)
  for (let w = 0; w < V.of.length; w++) wedgesOf[V.of[w]].push(w);
  const clusters = [], groups = [];

  // cut triangles into clusters of up to CLUSTER triangles (meshopt keeps them spatially tight)
  const split = (tris, prod, level) => {
    const local = new Map(), lp = [], idx = new Uint32Array(tris.length * 3);
    tris.forEach((t, i) => { for (let k = 0; k < 3; k++) { const v = TV[t * 3 + k]; let l = local.get(v); if (l === undefined) { l = lp.length; local.set(v, l); lp.push(v); } idx[i * 3 + k] = l; } });
    const LP = new Float32Array(lp.length * 3);
    lp.forEach((v, l) => LP.set(P.subarray(v * 3, v * 3 + 3), l * 3));
    const canon = (a, b, c) => (a < b && a < c ? `${a},${b},${c}` : b < c ? `${b},${c},${a}` : `${c},${a},${b}`);
    const byKey = new Map();
    tris.forEach((t, i) => { const k = canon(idx[i * 3], idx[i * 3 + 1], idx[i * 3 + 2]); (byKey.get(k) || byKey.set(k, []).get(k)).push(t); });
    const ml = MeshoptClusterizer.buildMeshlets(idx, LP, 3, 255, CLUSTER, 0), out = [];
    for (let i = 0; i < ml.meshletCount; i++) {
      const { vertices, triangles } = MeshoptClusterizer.extractMeshlet(ml, i), own = [];
      for (let k = 0; k < triangles.length; k += 3) own.push(byKey.get(canon(vertices[triangles[k]], vertices[triangles[k + 1]], vertices[triangles[k + 2]])).pop());
      const sphere = sphereOf(P, own.flatMap((t) => [TV[t * 3], TV[t * 3 + 1], TV[t * 3 + 2]]));
      out.push(clusters.length);
      clusters.push({ tris: own, sphere, prod, cons: -1, level });
    }
    return out;
  };
  const lodSphere = (c) => (c.prod < 0 ? [...c.sphere, 0] : [...groups[c.prod].sphere, groups[c.prod].error]);

  let current = split(Array.from({ length: TV.length / 3 }, (_, t) => t), -1, 0), level = 0;
  const use = new Uint32Array(nv), lock = new Uint8Array(nv);
  while (current.length > 1 && level < 40) {
    use.fill(0);
    for (const c of current) for (const t of clusters[c].tris) for (let k = 0; k < 3; k++) use[posOf[TV[t * 3 + k]]]++;
    const next = [];
    let progress = false;
    for (const group of partition(current)) {
      const tris = group.flatMap((c) => clusters[c].tris);
      // the group's own count of each position: fewer than the level's means a triangle outside touches it (locked)
      const mine = new Map(), local = new Map(), lp = [];
      for (const t of tris) for (let k = 0; k < 3; k++) { const v = TV[t * 3 + k], p = posOf[v]; mine.set(p, (mine.get(p) || 0) + 1); if (!local.has(v)) { local.set(v, lp.length); lp.push(v); } }
      const LP = new Float32Array(lp.length * 3), L = new Uint8Array(lp.length), idx = new Uint32Array(tris.length * 3);
      lp.forEach((v, l) => { LP.set(P.subarray(v * 3, v * 3 + 3), l * 3); L[l] = mine.get(posOf[v]) < use[posOf[v]] ? 1 : 0; });
      tris.forEach((t, i) => { for (let k = 0; k < 3; k++) idx[i * 3 + k] = local.get(TV[t * 3 + k]); });
      MeshoptSimplifier.useExperimentalFeatures = true;
      const [out, err] = MeshoptSimplifier.simplifyWithAttributes(idx, LP, 3, new Float32Array(lp.length), 1, [0], L, Math.floor(tris.length / 2) * 3, BIG, ['ErrorAbsolute']);
      if (out.length / 3 > STUCK * tris.length || !out.length) { next.push(...group); continue; } // stuck: these go up a level as they are
      progress = true;
      const kids = group.map((c) => lodSphere(clusters[c]));
      const g = groups.length;
      groups.push({ sphere: mergeSpheres(kids), error: Math.max(err * thin, ...kids.map((k) => k[4])), level: level + 1 });
      for (const c of group) clusters[c].cons = g;
      const made = [];
      for (let i = 0; i < out.length; i += 3) made.push(transfer(lp[out[i]], lp[out[i + 1]], lp[out[i + 2]], tris));
      next.push(...split(made, g, level + 1));
    }
    if (!progress) break;
    current = next; level++;
  }
  lock.fill(0);
  return { mesh: m, tris: { w: TW, v: TV }, P, posOf, groups, clusters, levels: level + 1, ms: performance.now() - t0 };

  // a simplified triangle's corners: the wedge of each corner's class that continues the input triangle it lies on
  function transfer(a, b, c, inputs) {
    const p = (v, k) => P[v * 3 + k], n = normal(p, a, b, c), ctr = [0, 1, 2].map((k) => (p(a, k) + p(b, k) + p(c, k)) / 3);
    let S = -1, best = Infinity;
    for (const t of inputs) {
      const tv = [TV[t * 3], TV[t * 3 + 1], TV[t * 3 + 2]];
      if (!tv.includes(a) && !tv.includes(b) && !tv.includes(c)) continue;
      const ns = normal(p, ...tv), d = Math.hypot(...[0, 1, 2].map((k) => (p(tv[0], k) + p(tv[1], k) + p(tv[2], k)) / 3 - ctr[k]));
      const s = (1 - (n[0] * ns[0] + n[1] * ns[1] + n[2] * ns[2])) * 1e3 + d;
      if (s < best) { best = s; S = t; }
    }
    const tw = [TW[S * 3], TW[S * 3 + 1], TW[S * 3 + 2]], tp = tw.map((w) => [m.pos[w * 3], m.pos[w * 3 + 1], m.pos[w * 3 + 2]]);
    const t = TW.length / 3;
    for (const v of [a, b, c]) TW.push(wedgeAt(v, bary(tp, [p(v, 0), p(v, 1), p(v, 2)]), tw));
    TV.push(a, b, c);
    return t;
  }
  function wedgeAt(v, [u0, u1, u2], tw) {
    const lerp = (arr, n, c) => u0 * arr[tw[0] * n + c] + u1 * arr[tw[1] * n + c] + u2 * arr[tw[2] * n + c];
    const nor = [0, 1, 2].map((c) => lerp(m.nor, 3, c)), l = Math.hypot(...nor) || 1;
    for (let c = 0; c < 3; c++) nor[c] /= l;
    const uv = [0, 1].map((c) => lerp(m.uv, 2, c)), col = [0, 1, 2, 3].map((c) => Math.min(1, Math.max(0, lerp(m.col, 4, c))));
    for (const w of wedgesOf[v]) {
      if (m.nor[w * 3] * nor[0] + m.nor[w * 3 + 1] * nor[1] + m.nor[w * 3 + 2] * nor[2] < 0.995) continue;
      if (Math.abs(m.uv[w * 2] - uv[0]) > 0.01 || Math.abs(m.uv[w * 2 + 1] - uv[1]) > 0.01) continue; // a hundredth of a tile
      if (col.some((x, c) => Math.abs(m.col[w * 4 + c] - x) > 3 / 255)) continue;
      return w;
    }
    const w = m.mat.length;
    m.pos.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); m.nor.push(...nor); m.uv.push(...uv); m.col.push(...col); m.mat.push(m.mat[tw[0]]);
    wedgesOf[v].push(w);
    return w;
  }

  // 4 to 8 clusters that share the most corners (by position), seeded in space order; a lone one joins its nearest
  function partition(ids) {
    const byPos = new Map(), at = new Map(ids.map((c, i) => [c, i])), n = ids.length;
    ids.forEach((c, i) => { const seen = new Set(); for (const t of clusters[c].tris) for (let k = 0; k < 3; k++) { const p = posOf[TV[t * 3 + k]]; if (seen.has(p)) continue; seen.add(p); (byPos.get(p) || byPos.set(p, []).get(p)).push(i); } });
    const adj = Array.from({ length: n }, () => new Map());
    for (const list of byPos.values()) for (const i of list) for (const j of list) if (i !== j) adj[i].set(j, (adj[i].get(j) || 0) + 1);
    const S = ids.map((c) => clusters[c].sphere), lo = [0, 1, 2].map((k) => Math.min(...S.map((s) => s[k]))), hi = [0, 1, 2].map((k) => Math.max(...S.map((s) => s[k])));
    const morton = (s) => { let code = 0; const q = [0, 1, 2].map((k) => Math.min(1023, Math.floor(((s[k] - lo[k]) / (hi[k] - lo[k] || 1)) * 1023))); for (let b = 9; b >= 0; b--) for (let k = 0; k < 3; k++) code = code * 2 + ((q[k] >> b) & 1); return code; };
    const order = ids.map((_, i) => i).sort((i, j) => morton(S[i]) - morton(S[j]));
    const of = new Int32Array(n).fill(-1), out = [];
    const dist = (i, j) => Math.hypot(S[i][0] - S[j][0], S[i][1] - S[j][1], S[i][2] - S[j][2]);
    for (const seed of order) {
      if (of[seed] >= 0) continue;
      const g = [seed]; of[seed] = out.length;
      while (g.length < GROUP) {
        let pick = -1, w = 0;
        for (const i of g) for (const [j, k] of adj[i]) if (of[j] < 0) { const s = k + (g.length > 1 ? 0 : 0); let total = s; for (const o of g) if (o !== i) total += adj[o].get(j) || 0; if (total > w || (total === w && pick >= 0 && dist(seed, j) < dist(seed, pick))) { w = total; pick = j; } }
        if (pick < 0) { // nothing touches the group: the nearest free cluster within a few radii
          let d = (S[seed][3] + 1) * 4;
          for (let j = 0; j < n; j++) if (of[j] < 0 && dist(seed, j) - S[j][3] < d) { d = dist(seed, j) - S[j][3]; pick = j; }
        }
        if (pick < 0) break;
        g.push(pick); of[pick] = out.length;
      }
      out.push(g);
    }
    // a group of one joins the neighbour group it shares most with, while that has room
    for (const [gi, g] of out.entries()) {
      if (g.length !== 1) continue;
      let to = -1, w = 0;
      for (const [j, k] of adj[g[0]]) if (of[j] !== gi && out[of[j]].length < GROUP_MAX && k > w) { w = k; to = of[j]; }
      if (to >= 0) { out[to].push(g[0]); of[g[0]] = to; out[gi] = []; }
    }
    return out.filter((g) => g.length).map((g) => g.map((i) => ids[i]));
  }
}
function normal(p, a, b, c) {
  const u = [0, 1, 2].map((k) => p(b, k) - p(a, k)), v = [0, 1, 2].map((k) => p(c, k) - p(a, k));
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1;
  return n.map((x) => x / l);
}
/** Barycentric weights of x on the plane of triangle tp (extrapolated outside it). */
function bary(tp, x) {
  const v0 = [0, 1, 2].map((k) => tp[1][k] - tp[0][k]), v1 = [0, 1, 2].map((k) => tp[2][k] - tp[0][k]), v2 = [0, 1, 2].map((k) => x[k] - tp[0][k]);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const d00 = dot(v0, v0), d01 = dot(v0, v1), d11 = dot(v1, v1), d20 = dot(v2, v0), d21 = dot(v2, v1), den = d00 * d11 - d01 * d01;
  if (Math.abs(den) < 1e-12) return [1, 0, 0];
  const v = (d11 * d20 - d01 * d21) / den, w = (d00 * d21 - d01 * d20) / den;
  return [1 - v - w, v, w];
}

// ------------------------------------------------------------------------------------------------------ writing
/**
 * The hierarchy as buffers per material: { mats (glTF material indices), prims: [{ mat, pos, nor, uv, col, index }],
 * table (Uint8Array), counts }. Clusters keep their order; each material's vertices are renumbered by first use.
 */
export function packClusterLOD(h) {
  const { mesh: m, tris, clusters, groups } = h, mats = [...new Set(clusters.flatMap((c) => c.tris.map((t) => m.mat[tris.w[t * 3]])))].sort((a, b) => a - b);
  const C = clusters.length, G = groups.length, M = mats.length;
  const table = new ArrayBuffer((G * 5 + C * 6 + M * (C + 1)) * 4);
  const gF = new Float32Array(table, 0, G * 5), cS = new Float32Array(table, G * 20, C * 4), cL = new Int32Array(table, G * 20 + C * 16, C * 2);
  const off = new Uint32Array(table, G * 20 + C * 24, M * (C + 1));
  groups.forEach((g, i) => gF.set([...g.sphere, g.error], i * 5));
  clusters.forEach((c, i) => { cS.set(c.sphere, i * 4); cL.set([c.prod, c.cons], i * 2); });
  const prims = mats.map((mat, mi) => {
    const remap = new Map(), index = [];
    clusters.forEach((c, ci) => {
      off[mi * (C + 1) + ci] = index.length;
      for (const t of c.tris) if (m.mat[tris.w[t * 3]] === mat) for (let k = 0; k < 3; k++) {
        const w = tris.w[t * 3 + k];
        if (!remap.has(w)) remap.set(w, remap.size);
        index.push(remap.get(w));
      }
    });
    off[mi * (C + 1) + C] = index.length;
    const n = remap.size, pos = new Float32Array(n * 3), nor = new Float32Array(n * 4), uv = new Float32Array(n * 2), col = new Uint8Array(n * 4);
    for (const [w, i] of remap) {
      for (let c = 0; c < 3; c++) { pos[i * 3 + c] = m.pos[w * 3 + c]; nor[i * 4 + c] = m.nor[w * 3 + c]; }
      for (let c = 0; c < 2; c++) uv[i * 2 + c] = m.uv[w * 2 + c];
      for (let c = 0; c < 4; c++) col[i * 4 + c] = Math.round(m.col[w * 4 + c] * 255);
    }
    return { mat, pos, nor, uv, col, index: n < 65536 ? Uint16Array.from(index) : Uint32Array.from(index) };
  });
  return { mats, prims, table: new Uint8Array(table), counts: { groups: G, clusters: C, materials: M } };
}

/** A meshopt-compressed .glb of the packed hierarchy, the materials (and their textures) copied from the source JSON. */
export function writeClusterGlb(src, name, packed, info) {
  const bins = [], views = [], accessors = [];
  let fallback = 0;
  const view = (raw, count, stride, mode, filter, target) => {
    const data = MeshoptEncoder.encodeGltfBuffer(raw, count, stride, mode);
    const at = bins.reduce((s, b) => s + b.length, 0);
    bins.push(data, new Uint8Array((4 - (data.length % 4)) % 4));
    views.push({ buffer: 1, byteOffset: fallback, byteLength: count * stride, ...(mode === 'ATTRIBUTES' ? { byteStride: stride } : {}), ...(target ? { target } : {}),
      extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: at, byteLength: data.length, byteStride: stride, mode, ...(filter ? { filter } : {}), count } } });
    fallback += Math.ceil((count * stride) / 4) * 4;
    return views.length - 1;
  };
  const acc = (a) => accessors.push(a) - 1;
  const primitives = packed.prims.map((p) => {
    const n = p.pos.length / 3, lo = [0, 1, 2].map((c) => Math.min(...p.pos.filter((_, i) => i % 3 === c))), hi = [0, 1, 2].map((c) => Math.max(...p.pos.filter((_, i) => i % 3 === c)));
    const ib = p.index.BYTES_PER_ELEMENT;
    return {
      material: p.mat,
      attributes: {
        POSITION: acc({ bufferView: view(MeshoptEncoder.encodeFilterExp(p.pos, n, 12, 14), n, 12, 'ATTRIBUTES', 'EXPONENTIAL', 34962), componentType: 5126, count: n, type: 'VEC3', min: lo, max: hi }),
        NORMAL: acc({ bufferView: view(MeshoptEncoder.encodeFilterOct(p.nor, n, 4, 8), n, 4, 'ATTRIBUTES', 'OCTAHEDRAL', 34962), componentType: 5120, normalized: true, count: n, type: 'VEC3' }),
        TEXCOORD_0: acc({ bufferView: view(MeshoptEncoder.encodeFilterExp(p.uv, n, 8, 12), n, 8, 'ATTRIBUTES', 'EXPONENTIAL', 34962), componentType: 5126, count: n, type: 'VEC2' }),
        COLOR_0: acc({ bufferView: view(p.col, n, 4, 'ATTRIBUTES', null, 34962), componentType: 5121, normalized: true, count: n, type: 'VEC4' }),
      },
      indices: acc({ bufferView: view(new Uint8Array(p.index.buffer), p.index.length, ib, 'TRIANGLES', null, 34963), componentType: ib === 2 ? 5123 : 5125, count: p.index.length, type: 'SCALAR' }),
    };
  });
  const table = view(packed.table, packed.table.length / 4, 4, 'ATTRIBUTES');
  const json = {
    asset: { version: '2.0', generator: 'web-engine tools/cluster-lod.mjs' },
    extensionsUsed: ['EXT_meshopt_compression', 'KHR_mesh_quantization'], extensionsRequired: ['EXT_meshopt_compression', 'KHR_mesh_quantization'],
    scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name, mesh: 0, extras: info.extras }],
    meshes: [{ name, primitives, extras: { clusterLod: { version: 1, ...packed.counts, table, ...info.lod } } }],
    materials: src.materials, textures: src.textures, images: src.images, samplers: src.samplers,
    accessors, bufferViews: views,
  };
  for (const k of ['textures', 'images', 'samplers']) if (!json[k]) delete json[k];
  const bin = Buffer.concat(bins);
  json.buffers = [{ byteLength: bin.length }, { byteLength: fallback, extensions: { EXT_meshopt_compression: { fallback: true } } }];
  const js = Buffer.from(JSON.stringify(json)), jpad = Buffer.alloc((4 - (js.length % 4)) % 4, 0x20);
  const head = Buffer.alloc(12), jh = Buffer.alloc(8), bh = Buffer.alloc(8);
  const total = 12 + 8 + js.length + jpad.length + 8 + bin.length;
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(total, 8);
  jh.writeUInt32LE(js.length + jpad.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
  bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, jh, js, jpad, bh, bin]);
}

/** Summary of a built hierarchy: triangles and clusters per level, the root error (m), the triangles at the roots. */
export function stats(h) {
  const per = [];
  for (const c of h.clusters) { const p = per[c.level] ||= { clusters: 0, triangles: 0, error: 0 }; p.clusters++; p.triangles += c.tris.length; if (c.prod >= 0) p.error = Math.max(p.error, h.groups[c.prod].error); }
  const roots = h.clusters.filter((c) => c.cons < 0);
  return {
    levels: per.map((p) => ({ ...p, error: Math.round(p.error * 1000) / 1000 })),
    triangles: { finest: per[0].triangles, all: h.clusters.reduce((s, c) => s + c.tris.length, 0), roots: roots.reduce((s, c) => s + c.tris.length, 0) },
    rootError: Math.round(Math.max(0, ...roots.map((c) => (c.prod >= 0 ? h.groups[c.prod].error : 0))) * 1000) / 1000,
  };
}

/** Read `file`, build the hierarchy of `node`, write the .clod.glb; resolves the stats with the bytes and the ms. */
export async function clusterFile(file, { node, out, tessellate: tess = 0, thin = 1, pictures = 'shops' } = {}) {
  const t0 = performance.now(), glb = await readGlb(fs.readFileSync(file)), name = node || path.basename(file, '.glb');
  const atlas = (glb.json.materials || []).flatMap((M, i) => (pictures.split(',').includes(M.name) ? [i] : []));
  const mesh = tessellate(levelMesh(glb, name), tess), h = buildClusterLOD(mesh, { thin, pictures: atlas }), s = stats(h);
  const bytes = writeClusterGlb(glb.json, name, packClusterLOD(h), { extras: mesh.extras, lod: { levels: h.levels, triangles: s.triangles, rootError: s.rootError } });
  const dest = out || file.replace(/\.glb$/, '.clod.glb');
  fs.writeFileSync(dest, bytes);
  return { file: path.basename(dest), ...s, groups: h.groups.length, clusters: h.clusters.length, bytes: bytes.length, ms: Math.round(performance.now() - t0) };
}

if (isMain(import.meta.url)) {
  const argv = process.argv.slice(2), files = argv.filter((a) => !a.startsWith('--'));
  const { opts, help } = parseArgs(argv.filter((a) => a.startsWith('--')), {
    node: { type: 'string', help: 'the node (level) to build from; default: the file name' },
    out: { type: 'string', help: 'output file; default: <file>.clod.glb' },
    tessellate: { type: 'number', def: 0, help: 'split every triangle into four this many times first (Phong-smoothed)' },
    manifest: { type: 'string', help: 'a landmarks.json: build every landmark of it and write its `clusters` entry' },
    dense: { type: 'string', help: 'with --manifest: id:N,... also <id>-dense.clod.glb, tessellated N times, in `dense`' },
    pictures: { type: 'string', def: 'shops', help: 'materials that are an atlas of pictures, by name, comma-separated' },
    thin: { type: 'string', help: 'with --manifest: id:K,... errors times K: thin members kept K times further off' },
  });
  if (help || (!files.length && !opts.manifest)) { console.log('usage: node tools/cluster-lod.mjs <file.glb ...> [--node=name] [--out=file] [--tessellate=N] [--manifest=landmarks.json [--dense=id:N,...] [--thin=id:K,...]]'); process.exit(help ? 0 : 1); }
  const row = (r) => console.log(`${r.file}: ${r.levels.length} levels, ${r.clusters} clusters, ${r.groups} groups, triangles ${r.triangles.finest} finest / ${r.triangles.roots} at the roots (error ${r.rootError} m) / ${r.triangles.all} in all, ${(r.bytes / 1024).toFixed(1)} KiB, ${r.ms} ms\n  per level: ${r.levels.map((l, i) => `${i}: ${l.clusters} cl ${l.triangles} tri ${l.error} m`).join(', ')}`);
  if (opts.manifest) { // every landmark's near level; its detail level, or for the --dense ones the near level tessellated, as <id>-dense
    const man = JSON.parse(fs.readFileSync(opts.manifest, 'utf8')), dir = path.dirname(opts.manifest);
    const table = (s) => Object.fromEntries((s || '').split(',').filter(Boolean).map((d) => d.split(':')).map(([id, n]) => [id, +n]));
    const dense = table(opts.dense), thins = table(opts.thin);
    for (const [id, L] of Object.entries(man.landmarks)) for (const [key, tess, suffix, node] of [['clusters', 0, '', L.nodes ? L.nodes.near : id],
      ...(L.detail ? [['dense', 0, '-dense', L.detail]] : dense[id] ? [['dense', dense[id], '-dense', L.nodes ? L.nodes.near : id]] : [])]) {
      const r = await clusterFile(path.join(dir, L.file), { node, tessellate: tess, thin: thins[id], pictures: opts.pictures, out: path.join(dir, `${id}${suffix}.clod.glb`) });
      L[key] = { file: r.file, ...(tess && { tessellate: tess }), ...(thins[id] && { thin: thins[id] }), levels: r.levels.length, clusters: r.clusters, triangles: r.triangles, rootError: r.rootError, bytes: r.bytes, ms: r.ms };
      row(r);
    }
    fs.writeFileSync(opts.manifest, `${JSON.stringify(man, null, 1)}\n`);
  } else for (const f of files) row(await clusterFile(f, opts));
}
