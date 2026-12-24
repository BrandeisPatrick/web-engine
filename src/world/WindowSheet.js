// WindowSheet: the window units of every building cell near the camera as one mesh that draws only the units in sight.
// A streamed cell's near level brings an instanced mesh of its windows (Buildings.js WinBuf), and three drew all of a
// cell's units whenever a corner of the cell was in the view: a street showed some thousand triangles of a quarter of a
// million. MapWorld hands each cell's mesh over here instead: its units' numbers go into a sheet (render/InstanceSheet.js),
// in runs of neighbours on a wall, and each pass draws the runs in its frustum, the view also without those hidden
// behind the buildings in front or their own (MapWorld's OcclusionCuller). The picture is the same: the same units with
// the same shader, their attributes read from the sheet.
//
//   const W = new WindowSheet({ renderer, occlusion });  group.add(W.group)
//   W.take(key, near, lod)   the cell's windows (the child of its near group `near` named 'building-windows'), drawn while the
//                            near level of `lod` shows; false: not of the known kind, left where they are
//   W.remove(key)
//   per frame: W.update(dt)  (shop kinds named after a cell came: Signs.js, BuildingKit.nameShop)
import * as THREE from 'three';
import { viewPlanes, boxInPlanes, eightsOf, Pose } from '../render/Culling.js';
import { InstanceSheet, InstanceList, GLSL_SHEET } from '../render/InstanceSheet.js';

const TEXELS = 5, S = TEXELS * 4, KNOWN = ['iP', 'iD', 'iF', 'iInfo', 'iTint', 'iSk'], OWN = new Set(['position', 'normal', 'aOff', 'aPart', ...KNOWN]);
const RUN = 8, RUN_MAX = 32, RUN_LONG = 14, RUN_HIGH = 11; // floats a run (its box, first unit, units); units, metres along and up at most
const HOLD = 3; // seconds a cell's numbers stay here for a change of its shops' kinds

/** A window unit's numbers from the sheet in place of its attributes. */
export function sheetWindows(material, uniforms) {
  const prev = material.onBeforeCompile, key = material.customProgramCacheKey;
  material.onBeforeCompile = function (sh, r) {
    prev.call(this, sh, r);
    Object.assign(sh.uniforms, uniforms);
    // (an attribute may stand in a branch of the preprocessor: each says itself that it is there)
    const own = (n, code) => `#ifdef SHEET_${n}\n${code}\n#endif\n`;
    sh.vertexShader = sh.vertexShader.replace(/attribute (vec[34]) (iP|iD|iF|iInfo|iTint|iSk);/g, '\n#define SHEET_$2\n$1 $2;\n')
      .replace('void main() {', `${GLSL_SHEET(TEXELS)}
void main() {
{ int id = sheetId(gl_InstanceID); iP = sheetTexel(id, 0); iD = sheetTexel(id, 1); iInfo = sheetTexel(id, 3); vec4 t = sheetTexel(id, 4);
${own('iF', 'iF = sheetTexel(id, 2);')}${own('iTint', 'iTint = vec3(floor(t.x / 65536.0), mod(floor(t.x / 256.0), 256.0), mod(t.x, 256.0)) / 255.0;')}${own('iSk', 'iSk = vec4(t.yzw, 0.0);')}}`);
  };
  material.customProgramCacheKey = function () { return `${key.call(this)}|sheet`; };
  return material;
}

/** A cell's runs: neighbours in the order they were built (along a wall), each with its box. @returns {Float32Array} */
export function windowRuns(P, D, n) {
  const out = [];
  let b = null;
  for (let i = 0; i < n; i++) {
    const o = i * 4, x = P[o], y = P[o + 1], z = P[o + 2], dx = D[o], dz = D[o + 1], w = D[o + 2], h = D[o + 3], d = Math.abs(P[o + 3]) + 0.1;
    // the unit: 0.15 m round the opening, from `depth` behind the face to 0.15 m in front ((dz, -dx): outward)
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let c = 0; c < 4; c++) {
      const s = c & 1 ? w + 0.15 : -0.15, e = c & 2 ? 0.15 : -d, px = x + dx * s + dz * e, pz = z + dz * s - dx * e;
      if (px < x0) x0 = px; if (px > x1) x1 = px; if (pz < z0) z0 = pz; if (pz > z1) z1 = pz;
    }
    const y0 = y - 0.15, y1 = y + h + 0.25;
    if (b && b.n < RUN_MAX && Math.hypot(Math.max(b.x1, x1) - Math.min(b.x0, x0), Math.max(b.z1, z1) - Math.min(b.z0, z0)) < Math.max(RUN_LONG, w + 1) && Math.max(b.y1, y1) - Math.min(b.y0, y0) < Math.max(RUN_HIGH, h + 1)) {
      b.x0 = Math.min(b.x0, x0); b.x1 = Math.max(b.x1, x1); b.y0 = Math.min(b.y0, y0); b.y1 = Math.max(b.y1, y1); b.z0 = Math.min(b.z0, z0); b.z1 = Math.max(b.z1, z1); b.n++;
    } else out.push(b = { x0, y0, z0, x1, y1, z1, at: i, n: 1 });
  }
  const R = new Float32Array(out.length * RUN);
  out.forEach((r, i) => R.set([r.x0, r.y0, r.z0, r.x1, r.y1, r.z1, r.at, r.n], i * RUN));
  return R;
}

export class WindowSheet {
  /** @param {{ renderer: THREE.WebGLRenderer, occlusion?: import('../render/Culling.js').OcclusionCuller|null }} o */
  constructor({ renderer, occlusion = null }) {
    this.renderer = renderer; this.occlusion = occlusion;
    this.group = new THREE.Group(); this.group.name = 'building-windows';
    /** One mesh a material (a city's look may draw its cells with one of its own). @type {Map<THREE.Material, any>} */
    this.sets = new Map();
    this.cells = new Map(); // key -> its set and cell
    this.stats = { cells: 0, units: 0, drawn: 0 };
    this._ver = 0; this._pl = new Float64Array(24); // _ver: the cells' changes
    if (occlusion) occlusion.lists.add(this);
  }

  _set(material, mesh) {
    let s = this.sets.get(material);
    if (s) return s;
    s = { sheet: new InstanceSheet(this.renderer, { texels: TEXELS }), cells: [], lists: new Map(), u: { uSheet: { value: null }, uList: { value: null } }, ud: { uSheet: { value: null }, uList: { value: null } }, mesh: null };
    sheetWindows(material, s.u);
    const depth = sheetWindows(mesh.customDepthMaterial, s.ud), src = mesh.geometry, g = new THREE.InstancedBufferGeometry();
    for (const k of ['position', 'normal', 'aOff', 'aPart']) g.setAttribute(k, src.attributes[k]);
    g.setIndex(src.index); g.instanceCount = 0;
    const m = s.mesh = new THREE.Mesh(g, material);
    m.name = 'building-windows'; m.customDepthMaterial = depth; m.castShadow = mesh.castShadow; m.receiveShadow = true; m.frustumCulled = false; m.matrixAutoUpdate = false;
    m.onBeforeRender = (r, scene, camera) => this._list(s, camera, s.u, camera);
    m.onBeforeShadow = (r, o, camera, shadow) => this._list(s, shadow, s.ud, camera);
    this.group.add(m); this.sets.set(material, s);
    return s;
  }

  take(key, near, lod) {
    const mesh = near.children.find((m) => m.name === 'building-windows');
    if (!mesh) return false;
    const A = mesh.geometry.attributes, n = mesh.geometry.instanceCount;
    for (const k in A) if (!OWN.has(k)) return false;
    if (!A.iP || !A.iP.array.length) return false;
    const P = A.iP.array, D = A.iD.array, F = A.iF.array, I = A.iInfo.array, T = A.iTint.array, K = A.iSk && A.iSk.array, d = new Float32Array(n * S);
    for (let i = 0, o = 0; i < n; i++, o += S) {
      const q = i * 4;
      for (let k = 0; k < 4; k++) { d[o + k] = P[q + k]; d[o + 4 + k] = D[q + k]; d[o + 8 + k] = F[q + k]; d[o + 12 + k] = I[q + k]; }
      d[o + 16] = T[i * 3] * 65536 + T[i * 3 + 1] * 256 + T[i * 3 + 2];
      if (K) { d[o + 17] = K[q]; d[o + 18] = K[q + 1]; d[o + 19] = K[q + 2]; }
    }
    const s = this._set(mesh.material, mesh), runs = windowRuns(P, D, n), box = new Float32Array([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
    for (let r = 0; r < runs.length; r += RUN) for (let k = 0; k < 3; k++) { box[k] = Math.min(box[k], runs[r + k]); box[3 + k] = Math.max(box[3 + k], runs[r + 3 + k]); }
    const c = { key, near, lod, n, runs, seen: new Uint8Array(runs.length / RUN), eights: eightsOf(runs, RUN), box, first: s.sheet.add(d, n), data: d, info: A.iInfo, version: A.iInfo.version, t: 0, d2: 0 };
    s.cells.push(c); this.cells.set(key, { s, c });
    near.remove(mesh); mesh.geometry.dispose();
    this.stats.cells++; this.stats.units += n; this._ver++;
    return true;
  }

  remove(key) {
    const e = this.cells.get(key);
    if (!e) return;
    this.cells.delete(key); e.s.cells.splice(e.s.cells.indexOf(e.c), 1); e.s.sheet.remove(e.c.first);
    this.stats.cells--; this.stats.units -= e.c.n; this._ver++;
  }

  update(dt) {
    for (const { s, c } of this.cells.values()) {
      if (!c.data) continue;
      if (c.info.version !== c.version) { // its shops were named
        c.version = c.info.version;
        const I = c.info.array, d = c.data;
        for (let i = 0; i < c.n; i++) for (let k = 0; k < 4; k++) d[i * S + 12 + k] = I[i * 4 + k];
        s.sheet.set(c.first, d, c.n);
      }
      if ((c.t += dt) > HOLD) { c.data = null; c.info.array = new Float32Array(0); }
    }
  }

  /** The view's list ahead of the frame (OcclusionCuller.prepare). */
  prepare(renderer, camera) {
    for (const s of this.sets.values()) {
      for (const c of s.cells) c.lod.update(camera);
      this._list(s, camera, s.u, camera); s.lists.get(camera).send(renderer);
    }
  }

  // the units a pass draws: `camera` its camera, `view` the one the frame is seen from
  _list(s, camera, u, view) {
    let L = s.lists.get(camera);
    if (!L) { if (s.lists.size > 15) { for (const l of s.lists.values()) l.dispose(); s.lists.clear(); } s.lists.set(camera, L = new InstanceList()); L.pose = new Pose(); L.ver = -1; }
    u.uSheet.value = s.sheet.texture; u.uList.value = L.texture; s.mesh.geometry.instanceCount = L.n;
    if (camera === view && L.ver === this._ver && L.pose.same(camera)) return;
    const occ = this.occlusion && camera === view && this.occlusion.ready(camera) ? this.occlusion : null, P = camera === view ? L.pose.set(camera, this._pl) : viewPlanes(camera), e = view.matrixWorld.elements;
    L.ver = this._ver;
    L.begin();
    for (const c of s.cells) { const b = c.box, x = Math.max(b[0] - e[12], 0, e[12] - b[3]), z = Math.max(b[2] - e[14], 0, e[14] - b[5]); c.d2 = x * x + z * z; }
    s.cells.sort((a, b) => a.d2 - b.d2); // near to far
    for (const c of s.cells) {
      if (!c.near.visible || !c.lod.visible) continue; // its far level shows
      const B = c.box, at = boxInPlanes(P, B, 0);
      if (!at || (occ && occ.hides(B[0], B[1], B[2], B[3], B[4], B[5]))) continue;
      for (let r = 0, R = c.runs, E = c.eights, EN = E.lit.length, inn = at; r < R.length; r += RUN) {
        if ((r & (8 * RUN - 1)) === 0) { // eight runs at once
          const g = r / (8 * RUN);
          inn = at;
          if (g < EN) { if (at === 1) inn = boxInPlanes(P, E.of, g * 6); if (!inn || (occ && occ.dark(E, g))) { r += 7 * RUN; continue; } }
        }
        if (inn === 1 && !boxInPlanes(P, R, r)) continue;
        if (occ && occ.asks(c.seen, r / RUN)) { if (occ.hides(R[r], R[r + 1], R[r + 2], R[r + 3], R[r + 4], R[r + 5])) { c.seen[r / RUN] = 0; continue; } c.seen[r / RUN] = 1; }
        L.span(c.first + R[r + 6], R[r + 7]);
      }
    }
    L.end();
    u.uList.value = L.texture; s.mesh.geometry.instanceCount = L.n;
    if (camera === view) this.stats.drawn = L.n;
  }
}
