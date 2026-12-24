// InstanceField: thousands of equal things that stand still over a wide area (the far city's boxes, the houses past the
// map's edge, a shore's rocks, a railway's columns) as one draw of those in sight. Takes instanced meshes of one
// geometry and one material (a mesh per square of the map, or a single one over all of it), keeps their matrices and
// colours in a sheet (InstanceSheet.js) by squares of `cell` metres, and draws in each pass the squares in its frustum,
// the view also without those hidden behind buildings.
//
//   const F = instanceField(meshes, { renderer, occlusion, cell: 120 });   // the meshes leave their parent, F.mesh takes their place
//   F.show(mesh index, instance, on)      one of them hidden or shown again
// The material must not draw other instanced meshes, unless they are fields of their own too (each then has a copy): its
// vertex shader reads the sheet wherever it is instanced. No instance attributes but the matrix and the colour are carried
// over.
import * as THREE from 'three';
import { viewPlanes, boxInPlanes, Pose } from './Culling.js';
import { InstanceSheet, InstanceList, GLSL_SHEET } from './InstanceSheet.js';

const T = 4, C = 9; // texels an instance (its matrix's three rows, its colour); floats a square: its box, its first instance, instances, how many of them are hidden

/** `material`'s instance matrix and colour from a sheet, where it is drawn instanced. */
export function sheetInstances(material, uniforms) {
  const prev = material.onBeforeCompile, key = material.customProgramCacheKey;
  material.userData.beforeField = { hook: prev, key };
  material.onBeforeCompile = function (sh, r) {
    prev.call(this, sh, r);
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#ifdef USE_INSTANCING
mat4 sheetMatrix; vec3 sheetColor;
#define instanceMatrix sheetMatrix
#define instanceColor sheetColor
${GLSL_SHEET(T)}
#endif
#include <common>`).replace('void main() {', `void main() {
#ifdef USE_INSTANCING
{ int id = sheetId(gl_InstanceID); vec4 a = sheetTexel(id, 0), b = sheetTexel(id, 1), c = sheetTexel(id, 2);
  sheetMatrix = mat4(a.x, b.x, c.x, 0.0, a.y, b.y, c.y, 0.0, a.z, b.z, c.z, 0.0, a.w, b.w, c.w, 1.0); sheetColor = sheetTexel(id, 3).rgb; }
#endif`);
  };
  material.customProgramCacheKey = function () { return `${key.call(this)}|field`; };
  return material;
}

/** @param {THREE.InstancedMesh[]} meshes @param {{ renderer: THREE.WebGLRenderer, occlusion?: any, cell?: number }} o */
export function instanceField(meshes, { renderer, occlusion = null, cell = 120 }) {
  meshes = meshes.filter((m) => m.count > 0);
  return meshes.length ? new InstanceField(meshes, renderer, occlusion, cell) : null;
}

const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
const taken = new WeakSet();
/** A material for one field alone: the mesh's, or a copy of it where another field has that already (a change to the first is not seen by the copy). */
function own(material) {
  if (!taken.has(material)) { taken.add(material); return material; }
  const m = material.clone();
  m.onBeforeCompile = material.userData.beforeField.hook; m.customProgramCacheKey = material.userData.beforeField.key;
  taken.add(m);
  return m;
}
class InstanceField {
  constructor(meshes, renderer, occlusion, cell) {
    const m0 = meshes[0], geometry = m0.geometry, parent = m0.parent, n = meshes.reduce((s, m) => s + m.count, 0);
    this.occlusion = occlusion; this.lists = new Map(); this.stats = { instances: n, drawn: 0 };
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    // each instance's square, the squares by square of 8 x 8 of them
    const g = geometry.boundingBox, by = new Map(), box = new THREE.Box3(), M = new THREE.Matrix4();
    this.from = []; // a mesh's first place in `place`
    let k = 0;
    const src = new Uint32Array(n), of = new Uint16Array(n);
    meshes.forEach((m, j) => {
      this.from.push(k); m.updateMatrix();
      const A = m.instanceMatrix.array;
      for (let i = 0; i < m.count; i++, k++) {
        const x = Math.floor(A[i * 16 + 12] / cell), z = Math.floor(A[i * 16 + 14] / cell), key = `${x >> 3},${z >> 3},${x},${z}`;
        src[k] = i; of[k] = j;
        let s = by.get(key);
        if (!s) by.set(key, s = { x: x >> 3, z: z >> 3, ids: [], box: new THREE.Box3() });
        s.ids.push(k); s.box.union(box.copy(g).applyMatrix4(M.fromArray(A, i * 16)));
      }
    });
    const cells = [...by.values()].sort((a, b) => a.x - b.x || a.z - b.z), D = new Float32Array(n * T * 4), colours = meshes.some((m) => m.instanceColor);
    this.place = new Uint32Array(n); this.square = new Uint32Array(n);
    this.cells = new Float32Array(cells.length * C); this.blocks = []; // { box, from, to } squares of a block
    let at = 0, last = null;
    cells.forEach((s, c) => {
      const o = c * C, { min, max } = s.box;
      this.cells.set([min.x, min.y, min.z, max.x, max.y, max.z, at, s.ids.length, 0], o);
      if (!last || last.x !== s.x || last.z !== s.z) this.blocks.push(last = { x: s.x, z: s.z, from: c, to: c, all: new THREE.Box3() });
      last.to = c + 1; last.all.union(s.box);
      for (const id of s.ids) {
        const m = meshes[of[id]], A = m.instanceMatrix.array, i = src[id] * 16, q = at * T * 4, K = m.instanceColor && m.instanceColor.array;
        for (let r = 0; r < 3; r++) for (let e = 0; e < 4; e++) D[q + r * 4 + e] = A[i + e * 4 + r];
        for (let r = 0; r < 3; r++) D[q + 12 + r] = K ? K[src[id] * 3 + r] : 1;
        this.place[id] = at++; this.square[id] = c;
      }
    });
    this._seen = new Uint8Array(cells.length);
    for (const b of this.blocks) { const { min, max } = b.all; b.box = new Float32Array([min.x, min.y, min.z, max.x, max.y, max.z]); b.all = null; }
    this.off = new Uint8Array(n); // hidden, by place
    this.sheet = new InstanceSheet(renderer, { texels: T, rows: Math.ceil(n / 256) });
    this.first = this.sheet.add(D, n);
    this._mesh(m0, geometry, colours);
    this._ver = 0; this._pl = new Float64Array(24);
    if (occlusion) occlusion.lists.add(this);
    for (const q of meshes) if (q.parent) q.parent.remove(q);
    if (parent) parent.add(this.mesh);
  }

  /** The mesh drawn (made apart: its hooks, in the constructor's scope, would keep every array that was read there). */
  _mesh(m0, geometry, colours) {
    const u = this.u = { uSheet: { value: this.sheet.texture }, uList: { value: null } }, ud = this.ud = { uSheet: u.uSheet, uList: { value: null } };
    const m = this.mesh = new THREE.InstancedMesh(geometry, sheetInstances(own(m0.material), u), 1);
    if (colours) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3).fill(1), 3);
    m.name = m0.name; m.castShadow = m0.castShadow; m.receiveShadow = m0.receiveShadow; m.renderOrder = m0.renderOrder; m.layers.mask = m0.layers.mask;
    m.frustumCulled = false; m.matrixAutoUpdate = false; m.userData = m0.userData;
    if (m.castShadow) m.customDepthMaterial = sheetInstances(m0.customDepthMaterial || new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), ud);
    m.onBeforeRender = (r, scene, camera) => { m.count = this._list(camera, camera, u); };
    m.onBeforeShadow = (r, o, camera, shadow) => { m.count = this._list(shadow, camera, ud); };
  }

  /** Instance i of the j-th mesh given, hidden or shown. */
  show(j, i, on) {
    const id = this.from[j] + i, p = this.place[id];
    if (this.off[p] === +!on) return;
    this.off[p] = +!on; this.cells[this.square[id] * C + 8] += on ? -1 : 1; this._ver++;
  }

  /** The view's list ahead of the frame (OcclusionCuller.prepare). */
  prepare(renderer, camera) { if (!shown(this.mesh)) return; this.mesh.count = this._list(camera, camera, this.u); this.lists.get(camera).send(renderer); }

  _list(camera, view, u) {
    let L = this.lists.get(camera);
    if (!L) { if (this.lists.size > 15) { for (const l of this.lists.values()) l.dispose(); this.lists.clear(); } this.lists.set(camera, L = new InstanceList()); L.pose = new Pose(); L.ver = -1; }
    u.uList.value = L.texture;
    if (camera === view && L.ver === this._ver && L.pose.same(camera)) return L.n;
    L.ver = this._ver;
    const P = camera === view ? L.pose.set(camera, this._pl) : viewPlanes(camera), R = this.cells, off = this.off, occ = camera === view && this.occlusion && this.occlusion.ready(camera) ? this.occlusion : null;
    L.begin();
    for (const b of this.blocks) {
      const at = boxInPlanes(P, b.box, 0), B = b.box;
      if (!at || (occ && occ.hides(B[0], B[1], B[2], B[3], B[4], B[5]))) continue;
      for (let c = b.from, o = c * C; c < b.to; c++, o += C) {
        const n = R[o + 7], h = R[o + 8];
        if (h === n || (at === 1 && !boxInPlanes(P, R, o))) continue;
        if (occ && occ.asks(this._seen, c)) { if (occ.hides(R[o], R[o + 1], R[o + 2], R[o + 3], R[o + 4], R[o + 5])) { this._seen[c] = 0; continue; } this._seen[c] = 1; }
        if (!h) L.span(this.first + R[o + 6], n); else for (let i = R[o + 6], e = i + n; i < e; i++) if (!off[i]) L.push(this.first + i);
      }
    }
    L.end();
    u.uList.value = L.texture;
    if (camera === view) this.stats.drawn = L.n;
    return L.n;
  }
}
