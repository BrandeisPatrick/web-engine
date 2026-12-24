// Props' signal lenses with an occlusion culler (Props.occlude): the drawn copy holds every lens in the view that no wall
// hides, each once, in its colour now, and follows a colour change and the camera.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Props } from '../src/world/Props.js';
import { OcclusionCuller } from '../src/render/Culling.js';

let seed = 9;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const signals = [], n = 60 * 30, bulbs = new THREE.InstancedMesh(new THREE.CircleGeometry(0.1, 8), new THREE.MeshBasicMaterial(), n), m4 = new THREE.Matrix4(), c = new THREE.Color();
let k = 0;
for (let s = 0; s < 60; s++) {
  const x = Math.floor(rnd() * 12 - 6) * 120, z = Math.floor(rnd() * 12 - 6) * 120, sig = { heads: [], peds: [] };
  for (let h = 0; h < 8; h++) { const idx = []; for (let i = 0; i < 3; i++) { bulbs.setMatrixAt(k, m4.makeTranslation(x + (h & 1 ? 9 : -9), 5 + i * 0.33, z + (h & 2 ? 9 : -9) + h * 0.2)); bulbs.setColorAt(k, c.setRGB(k / n, 0, 1)); idx.push(k++); } sig.heads.push({ idx, group: h & 1 }); }
  for (let p = 0; p < 6; p++) { bulbs.setMatrixAt(k, m4.makeTranslation(x + p * 2 - 6, 2.7, z + 10)); bulbs.setColorAt(k, c.setRGB(k / n, 0, 1)); sig.peds.push({ idx: k++, group: 0 }); }
  signals.push(sig);
}
const P = Object.assign(Object.create(Props.prototype), { signals, bulbs, group: new THREE.Group(), lensReach: 0 });
const cam = new THREE.PerspectiveCamera(60, 1.5, 0.3, 3000), gpu = { info: { render: { frame: 0 } }, renderBufferDirect() {} }, occ = new OcclusionCuller(), walls = new THREE.Object3D(), W = [];
for (let i = -7; i < 7; i++) for (let j = -7; j < 7; j++) { const x = i * 120 + 60, z = j * 120 + 60, h = 45; for (const [a, b, d, e] of [[-h, -h, h, -h], [h, -h, h, h], [h, h, -h, h], [-h, h, -h, -h]]) W.push(x + a, z + b, x + d, z + e, -1, 30); }
walls.userData.occluders = new Float32Array(W); occ.attach(gpu, cam); occ.add(walls); P.occlude(occ);
assert.ok(!bulbs.visible && P.lensNear.parent === P.group && occ.lists.size === 1);
const f = new THREE.Frustum(), at = new THREE.Vector3(), ball = new THREE.Sphere(at, 0.1);
let inView = 0, drawn = 0;
for (let s = 0; s < 60; s++) {
  if (s < 30) cam.position.set(1 + s * 6, 1.6, 0.4); else cam.position.set(Math.floor(rnd() * 10 - 5) * 120 + 2, 1.6, (rnd() - 0.5) * 900);
  cam.lookAt(cam.position.x + Math.cos(s * 0.25) * 10, 3, cam.position.z + Math.sin(s * 0.25) * 10); cam.updateMatrixWorld(); gpu.info.render.frame++;
  occ.prepare();
  const i0 = Math.floor(rnd() * n); P._lens(i0, c.setRGB(0.5, rnd(), 0.25)); // a light changes
  const N = P.lensNear, A = N.instanceMatrix.array, C = N.instanceColor.array, B = bulbs.instanceMatrix.array, K = bulbs.instanceColor.array, on = new Map();
  for (let q = 0; q < N.count; q++) on.set(q, 0);
  f.setFromProjectionMatrix(m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); occ.ready(cam);
  for (let i = 0; i < n; i++) {
    const q = P._lensAt[i]; at.set(B[i * 16 + 12], B[i * 16 + 13], B[i * 16 + 14]);
    if (q >= 0) { assert.equal(on.get(q), 0, 'each once'); on.set(q, 1); assert.ok(A[q * 16 + 12] === B[i * 16 + 12] && A[q * 16 + 14] === B[i * 16 + 14] && C[q * 3] === K[i * 3] && C[q * 3 + 1] === K[i * 3 + 1], 'its place and colour'); }
    if (!f.intersectsSphere(ball)) continue;
    inView++;
    if (q < 0) assert.ok(occ.hidesSphere(at.x, at.y, at.z, 0.1), `view ${s}: a lens in sight is left out`);
  }
  assert.ok([...on.values()].every((v) => v === 1)); drawn += N.count;
}
assert.ok(drawn < inView * 0.8, `${drawn} drawn, ${inView} in the view`);
console.log(`lenses: ok (${drawn} drawn of ${inView} in the frustum in 60 views)`);
