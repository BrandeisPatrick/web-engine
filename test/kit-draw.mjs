// BuildingKit's drawing (world/BuildingKit.js, WindowSheet.js) without a GPU: what a pass's list holds is what a walk of
// every placement gives: each piece in range at its level's mesh, whose box is in the frustum, once; none of them left out,
// and with walls that hide, only pieces behind them are; the list follows the camera, a plan removed leaves it. The same for
// the window units of a cell.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BuildingKit, KitPlan, KIT_LEVELS, KIT_FAR } from '../src/world/BuildingKit.js';
import { WindowSheet, windowRuns } from '../src/world/WindowSheet.js';
import { OcclusionCuller } from '../src/render/Culling.js';

let seed = 5;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const geo = (w, h, d) => { const g = new THREE.BoxGeometry(w, h, d).translate(w / 2, h / 2, 0); const n = g.attributes.position.count; g.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(n), 1)); g.setAttribute('aSt', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); return g; };
const pieces = {}, names = ['win-a', 'trim', 'lamp', 'balcony'];
names.forEach((n, i) => { const near = geo(1 + i, 1, 0.4 + i * 0.3), mid = geo(1 + i, 1, 0.4), far = geo(1 + i, 1, 0.2); pieces[n] = { meta: { W: 1 + i, H: 1, out: i === 3 ? 1 : 0 }, unit: i === 0, levels: KIT_LEVELS.map((_, l) => (l === 0 ? near : l < 3 ? mid : i === 2 ? null : far)) }; });
const kit = { pieces, names, sheet: null, shops: null };
const gpu = { info: { render: { frame: 0 } }, initTexture() {}, copyTextureToTexture() {}, renderBufferDirect() {} };
const cam = new THREE.PerspectiveCamera(60, 1.5, 0.3, 3000), occ = new OcclusionCuller(); occ.attach(gpu, cam);
const walls = new THREE.Object3D(), W = [], plans = [], cells = [];
// blocks of buildings in a grid: pieces along their walls
for (let bx = -3; bx < 3; bx++) for (let bz = -3; bz < 3; bz++) {
  const plan = new KitPlan(), P = [], D = [];
  for (let q = 0; q < 4; q++) {
    const x = bx * 150 + (q & 1 ? 35 : -35) + 75, z = bz * 150 + (q & 2 ? 35 : -35) + 75, h = 25, R = [[x - h, z - h], [x + h, z - h], [x + h, z + h], [x - h, z + h]], H = 12 + rnd() * 40;
    R.forEach((a, i) => {
      const b = R[(i + 1) % 4], dx = (b[0] - a[0]) / 50, dz = (b[1] - a[1]) / 50, ox = dz, oz = -dx; W.push(a[0], a[1], b[0], b[1], -1, H);
      for (let s = 3; s < 48; s += 3) for (let y = 1; y < H - 3; y += 4) {
        const px = a[0] + dx * s, pz = a[1] + dz * s;
        plan.put(Math.floor(rnd() * 4), px, y, pz, ox, oz, rnd() * 0.5, rnd() * 0.5, 1, 1, rnd(), px, pz, 0, 0, 0);
        P.push(px, y, pz, 0.2); D.push(dx, dz, 1.5, 1.8);
      }
    });
  }
  plans.push(plan); cells.push({ P: new Float32Array(P), D: new Float32Array(D) });
}
walls.userData.occluders = new Float32Array(W); walls.updateMatrixWorld(); occ.add(walls);
const U = { uKitEye: { value: new THREE.Vector3() }, uKitMid: { value: 0 }, uKitUnit: { value: 0 } }, K = new BuildingKit({ kit, uniforms: U, renderer: gpu, occlusion: occ });
plans.forEach((p, i) => K.add(i, p));
// what the sheet was sent, by placement number (the test's own copy of it)
const S = K.sheet, sent = new Map(), set = S.set; S.set = function (first, d, n) { for (let i = 0; i < n; i++) sent.set(first + i, [d[i * 16], d[i * 16 + 1], d[i * 16 + 2]]); return set.call(this, first, d, n); };
const remove = S.remove; S.remove = function (first) { for (let i = first, e = first + S.parts.get(first / 256) * 256; i < e; i++) sent.delete(i); return remove.call(this, first); };
const f = new THREE.Frustum(), m4 = new THREE.Matrix4(), ball = new THREE.Sphere();
let drawn = 0, want = 0, out = 0;
const walk = (hidden) => {
  const T = K._list(cam, cam, false), ids = T.ids.texture.image.data, got = new Map();
  for (const m of K._all) { const at = ids[m.number]; for (let i = 0; i < T.count[m.number]; i++) { const id = ids[at + i]; assert.ok(!got.has(id), 'a piece twice'); got.set(id, m); } assert.ok(!T.count[m.number] || m.visible, 'a mesh with pieces is in the frame'); }
  f.setFromProjectionMatrix(m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); occ.ready(cam);
  const at = new Map([...sent].map(([id, p]) => [p.map((v) => v.toFixed(3)).join(), id])), e = U.uKitEye.value;
  drawn += got.size;
  for (const [key, { plan }] of K.plans) for (let i = 0; i < plan.n; i++) {
    const A = plan.a, o = i * 18, d = Math.hypot(A[o + 11] - e.x, A[o + 12] - e.z), id = at.get([A[o + 1], A[o + 2], A[o + 3]].map((v) => v.toFixed(3)).join());
    let l = KIT_LEVELS.findIndex((v) => d < v); if (d >= KIT_FAR) l = -1;
    const P = pieces[names[A[o]]]; if (l >= 0 && P.unit && d * d >= 50 * Math.abs((A[o + 11] - e.x) * A[o + 4] + (A[o + 12] - e.z) * A[o + 5])) l = -1;
    const g = l < 0 ? null : P.levels[l], m = g && K.meshes.get(g), has = id !== undefined && got.get(id);
    if (!m) { assert.ok(!has, `plan ${key}: a piece out of range drawn`); continue; }
    if (has) assert.equal(has, m, 'at its level');
    const mid = [A[o + 1] + A[o + 5] * P.meta.W / 2, A[o + 2] + 0.5, A[o + 3] - A[o + 4] * P.meta.W / 2]; ball.center.set(...mid); ball.radius = 0.1;
    if (!f.intersectsSphere(ball)) continue;
    want++;
    if (!has) { out++; assert.ok(hidden && occ.hidesSphere(...mid, 0.1), `plan ${key}: a piece in sight is left out`); }
  }
};
for (let s = 0; s < 30; s++) { // a drive with turns, then jumps
  if (s < 20) cam.position.set(-300 + s * 9, 2, 0.5); else cam.position.set(Math.floor(rnd() * 5 - 2) * 150, 2 + rnd() * 20, (rnd() - 0.5) * 700);
  cam.lookAt(cam.position.x + Math.cos(s * 0.3) * 10, cam.position.y + 0.5, cam.position.z + Math.sin(s * 0.3) * 10); cam.updateMatrixWorld();
  if (s === 25) { K.remove(14); plans[14] = null; }
  K.update(0, cam.position); occ.prepare(); gpu.info.render.frame++; walk(true);
}
occ.enabled = false; walk(false); occ.enabled = true;
assert.ok(out > want * 0.3 && drawn > 1000, `${drawn} drawn, ${out} of ${want} in the view hidden`);

// ---- window units
const mats = [new THREE.MeshBasicMaterial(), new THREE.MeshDepthMaterial()], Win = new WindowSheet({ renderer: gpu, occlusion: occ });
const cellMesh = ({ P, D }) => { const n = P.length / 4, g = new THREE.InstancedBufferGeometry(), at = (a, k) => new THREE.InstancedBufferAttribute(a, k); g.setIndex([0, 1, 2]); for (const [k, w] of [['position', 3], ['normal', 3], ['aOff', 2], ['aPart', 1]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(3 * w), w)); g.setAttribute('iP', at(P, 4)); g.setAttribute('iD', at(D, 4)); g.setAttribute('iF', at(new Float32Array(n * 4), 4)); g.setAttribute('iInfo', at(new Float32Array(n * 4), 4)); g.setAttribute('iTint', at(new Uint8Array(n * 3), 3)); g.instanceCount = n; const m = new THREE.Mesh(g, mats[0]); m.customDepthMaterial = mats[1]; m.name = 'building-windows'; return m; };
const near = cells.map((c, i) => { const g = new THREE.Group(), lod = new THREE.LOD(); g.add(cellMesh(c)); lod.addLevel(g, 0); assert.ok(Win.take(i, g, lod) && !g.children.length); return g; });
near[3].visible = false; // a cell showing its far level
Win.cells.get(3).c.lod.update = () => {};
for (let s = 0; s < 20; s++) {
  cam.position.set(-300 + s * 14, 2, 0.5); cam.lookAt(cam.position.x + Math.cos(s * 0.4) * 10, 3, Math.sin(s * 0.4) * 10); cam.updateMatrixWorld(); gpu.info.render.frame++; occ.prepare();
  const u = [...Win.sets.values()][0], ids = new Set(u.u.uList.value.image.data.subarray(0, u.mesh.geometry.instanceCount)); f.setFromProjectionMatrix(m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); occ.ready(cam);
  cells.forEach(({ P, D }, i) => { const { c } = Win.cells.get(i); for (let k = 0; k < c.n; k++) { const x = P[k * 4] + D[k * 4] * 0.75, y = P[k * 4 + 1] + 0.9, z = P[k * 4 + 2] + D[k * 4 + 1] * 0.75; ball.center.set(x, y, z); ball.radius = 0.1; const on = ids.has(c.first + k); if (i === 3) assert.ok(!on); else if (f.intersectsSphere(ball) && !on) assert.ok(occ.hidesSphere(x, y, z, 0.1), `view ${s}: a window in sight is left out`); } });
}
const runs = windowRuns(cells[0].P, cells[0].D, cells[0].P.length / 4); let k = 0; for (let r = 0; r < runs.length; r += 8) { assert.equal(runs[r + 6], k); k += runs[r + 7]; } assert.equal(k, cells[0].P.length / 4, 'the runs hold every unit');
Win.remove(3); assert.equal(Win.stats.cells, cells.length - 1);
console.log(`kit-draw: ok (${drawn} pieces drawn in 31 views, ${out} of ${want} in the frustum behind walls; ${Win.stats.units} window units)`);
