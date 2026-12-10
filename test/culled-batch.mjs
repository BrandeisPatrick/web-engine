// CulledBatchedMesh (render/CulledBatch.js) draws what three's BatchedMesh draws: the same instances in the same order
// in every pass, through visibility changes, level swaps, moves, adds and deletes, for the view and shadow cameras,
// culled per instance or not; and a camera whose list did not change uploads nothing.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CulledBatchedMesh } from '../src/render/CulledBatch.js';

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const geos = [new THREE.BoxGeometry(1, 2, 1), new THREE.SphereGeometry(1.5, 8, 6), new THREE.CylinderGeometry(0.3, 0.3, 4, 6), new THREE.BoxGeometry(6, 0.5, 6)];
const N = 600, V = geos.reduce((s, g) => s + g.attributes.position.count, 0), I = geos.reduce((s, g) => s + g.index.count, 0);
const ref = new THREE.BatchedMesh(N, V, I), ours = new CulledBatchedMesh(N, V, I);
ref.sortObjects = false;
const gref = geos.map((g) => ref.addGeometry(g)), gours = geos.map((g) => ours.addGeometry(g));
assert.deepEqual(gref, gours);
const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
const place = (id) => { m.compose(p.set((rnd() - 0.5) * 400, rnd() * 20, (rnd() - 0.5) * 400), q.setFromEuler(e.set(0, rnd() * 6, 0)), s.setScalar(0.5 + rnd() * 2)); ref.setMatrixAt(id, m); ours.setMatrixAt(id, m); };
const both = (f) => [f(ref), f(ours)];
for (let i = 0; i < N - 50; i++) { const g = Math.floor(rnd() * geos.length), [a, b] = both((x) => x.addInstance(g)); assert.equal(a, b); place(a); }

const view = new THREE.PerspectiveCamera(60, 16 / 9, 0.5, 300);
const sun = new THREE.OrthographicCamera(-80, 80, 80, -80, 1, 600);
sun.position.set(100, 200, 50); sun.lookAt(0, 0, 0); sun.updateMatrixWorld(); sun.updateProjectionMatrix();
const geo = ref.geometry;
const pass = (cam, label) => {
  ref.onBeforeRender(null, null, cam, geo, ref.material);
  const before = ours._lists.get(ours.perObjectFrustumCulled ? cam : null), v0 = before && before.tex ? before.tex.version : -1;
  ours.onBeforeRender(null, null, cam, ours.geometry, ours.material);
  const n = ref._multiDrawCount;
  assert.equal(ours._multiDrawCount, n, `${label}: draw count`);
  for (let k = 0; k < n; k++) {
    assert.equal(ours._indirectTexture.image.data[k], ref._indirectTexture.image.data[k], `${label}: instance ${k}`);
    assert.equal(ours._multiDrawStarts[k], ref._multiDrawStarts[k], `${label}: start ${k}`);
    assert.equal(ours._multiDrawCounts[k], ref._multiDrawCounts[k], `${label}: count ${k}`);
  }
  return before && before.tex === ours._indirectTexture ? ours._indirectTexture.version - v0 : null;
};

let phases = 0, still = 0;
for (const culled of [true, false]) {
  ref.perObjectFrustumCulled = ours.perObjectFrustumCulled = culled;
  ref._visibilityChanged = true;
  for (let step = 0; step < 120; step++) {
    view.position.set((rnd() - 0.5) * 300, 2 + rnd() * 30, (rnd() - 0.5) * 300); view.lookAt((rnd() - 0.5) * 300, 0, (rnd() - 0.5) * 300); view.updateMatrixWorld();
    const r = rnd();
    for (let c = 0; c < 20; c++) {
      const id = Math.floor(rnd() * ref._instanceInfo.length);
      if (!ref._instanceInfo[id].active) continue;
      if (r < 0.4) { const on = rnd() < 0.6; both((x) => x.setVisibleAt(id, on)); }
      else if (r < 0.6) { const g = Math.floor(rnd() * geos.length); both((x) => x.setGeometryIdAt(id, g)); ref._visibilityChanged = true; } // (three's unculled list keeps the old level until a visibility change; ours does not)
      else if (r < 0.7) place(id);
    }
    if (r > 0.95) { const id = ref._instanceInfo.findIndex((x) => x.active); both((x) => x.deleteInstance(id)); }
    if (r > 0.9 && r <= 0.95 && ref.instanceCount < N) { const [a] = both((x) => x.addInstance(0)); place(a); }
    pass(view, `step ${step} view`); pass(sun, `step ${step} sun`);
    const again = pass(view, `step ${step} view again`), sunAgain = pass(sun, `step ${step} sun again`); // nothing changed since: no upload
    assert.equal(again, 0, 'an unchanged view list uploads nothing'); assert.equal(sunAgain, 0, 'an unchanged shadow list uploads nothing');
    still += 2;
  }
  phases++;
}
// the draw-list texture is as many rows as the list needs (a power of two), of three's width
const L = ours._lists.get(null);
assert.equal(L.tex.image.width, ours._ownIndirect.image.width);
assert.ok(L.tex.image.height <= ours._ownIndirect.image.height);
ours.dispose(); ref.dispose();
console.log(`culled-batch: ok (${phases * 120 * 4} passes against three's BatchedMesh, ${still} repeated passes uploaded nothing)`);
