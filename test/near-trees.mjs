// The trees and shrubs round the camera (world/Vegetation.js): the cells the near split walks (PointCells) give the set
// that a walk of the whole map gives, at random camera places, at cell corners, at the map's edge and outside it; and
// thinTo leaves out trees evenly, not the end of the list.
import assert from 'node:assert/strict';
import * as THREE from 'three';
// a page whose canvas draws nothing: the models and the split are the page's, the impostors are not baked (no WebGL)
const canvas = new Proxy({}, {
  get: (t, k) => {
    if (k in t) return t[k];
    if (k === 'getImageData') return (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
    return () => ({ addColorStop() {}, width: 1 });
  },
});
globalThis.document = { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => canvas }) };
const { buildTreeMeshes, impostorBatches, PointCells, thinned } = await import('../src/world/Vegetation.js');
const info = console.info; console.info = () => {};

let seed = 11;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const W = 5000, trees = [], shrubs = [];
for (let i = 0; i < 20000; i++) { // half of them in five woods
  const k = i % 10, [cx, cz, w] = k < 5 ? [k * 900 - 1800, k * 700 - 1500, 300] : [0, 0, W];
  trees.push({ x: cx + (rnd() - 0.5) * w, z: cz + (rnd() - 0.5) * w, s: 1, hue: rnd(), kind: 'osm' });
}
for (let i = 0; i < 3000; i++) shrubs.push([(rnd() - 0.5) * W, (rnd() - 0.5) * W, 'shrub', 1, 0]);
const place = ([x, z]) => `${Math.fround(x)},${Math.fround(z)}`;
const at = Array.from({ length: 12 }, () => [(rnd() - 0.5) * W, (rnd() - 0.5) * W]);
at.push([-1800, -1500], [trees[7].x, trees[7].z], [W / 2, W / 2], [W, 0], [3 * W, -3 * W]);

const V = buildTreeMeshes(trees, { max: trees.length, shrubs, impostorCell: 700 });
assert.equal(V.count, trees.length);
const drawn = (names) => V.group.children.filter((m) => m.isInstancedMesh && names(m.name)).flatMap((m) => {
  const e = m.instanceMatrix.array;
  return Array.from({ length: m.count }, (_, i) => place([e[i * 16 + 12], e[i * 16 + 14]]));
}).sort();
let most = 0;
for (const [x, z] of at) {
  V.update(0, new THREE.Vector3(x, 2, z));
  for (const [what, L, names, r] of [ // no bake: trees out to 420 m, shrubs to their 125 m; 35 m of travel more
    ['trees', trees.map((t) => [t.x, t.z]), (n) => n !== 'veg-shrub' && n !== 'veg-grass', 455],
    ['shrubs', shrubs, (n) => n === 'veg-shrub', 160],
  ]) {
    const all = L.filter((p) => (Math.fround(p[0]) - x) ** 2 + 4 + (Math.fround(p[1]) - z) ** 2 <= r * r).map(place).sort();
    assert.deepEqual(drawn(names), all, `${what} round ${x.toFixed(0)}, ${z.toFixed(0)}`);
    if (what === 'trees') most = Math.max(most, all.length);
  }
}
assert.ok(most > 1000 && most < trees.length / 2);
console.log(`PASS  the near set of the whole walk at ${at.length} places (up to ${most} of ${trees.length} trees)`);

const P = new Float32Array(trees.flatMap((t) => [t.x, 0, t.z])), C = new PointCells(P, 3, trees.length);
let seen = 0;
for (const [x, z] of at) for (let q = 0, m = C.near(x, z, 300); q < m; q++) seen += C.to[q] - C.from[q];
assert.ok(seen < at.length * trees.length / 8, 'few trees outside the radius looked at');
assert.equal(new Set(C.ids).size, trees.length);
assert.equal(new PointCells(new Float32Array(0), 3, 0).near(0, 0, 100), 0);
console.log(`PASS  ${Math.round(seen / at.length)} of ${trees.length} trees looked at a place`);

// plants already cell by cell: the far batches are parts of their arrays, no copies
const far = new THREE.InstancedBufferGeometry(), IP = new Float32Array([5, 0, 5, 0, 20, 1, 7, 0, 130, 0, 5, 0]);
far.setAttribute('iPos', new THREE.InstancedBufferAttribute(IP, 4));
far.setAttribute('iScl', new THREE.InstancedBufferAttribute(new Float32Array([1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0]), 4));
far.instanceCount = 3;
const parts = impostorBatches(far, [{ cx: 0, cy: 4, cz: 0, r: 5 }], 100).map((g) => g.attributes.iPos.array);
assert.deepEqual(parts.map((a) => [...a]), [[...IP.slice(0, 8)], [...IP.slice(8)]]);
assert.ok(parts.every((a) => a.buffer === IP.buffer));
console.log('PASS  far batches share the trees\' arrays');

const kept = thinned(trees, 5000), share = kept.length / trees.length;
assert.ok(Math.abs(kept.length - 5000) < 250);
assert.deepEqual(thinned(trees, 5000), kept);
assert.equal(thinned(trees, 30000), trees);
for (let k = 0; k < 10; k++) { // the same share of each wood, each part of the list and each strip of the map
  for (const [what, inPart] of [['wood', (t, i) => i % 10 === k], ['part of the list', (t, i) => Math.floor(i / 2000) === k], ['strip', (t) => Math.floor((t.x / W + 0.5) * 10) === k]]) {
    const part = trees.filter(inPart), s = part.filter((t) => kept.includes(t)).length / part.length;
    assert.ok(Math.abs(s - share) < 0.06, `${what} ${k}: ${s.toFixed(3)} kept of ${share.toFixed(3)}`);
  }
}
assert.ok(Math.abs(buildTreeMeshes(trees, { thinTo: 5000, max: trees.length }).count - kept.length) === 0);
console.log(`PASS  thinned to ${kept.length} of ${trees.length}, evenly`);
console.info = info;
console.log('All near-trees checks passed.');

// ---- with a view and walls that hide (render/Culling.js): the draw has every tree in sight, none of the walls' far side
// at the end of its list; a shadow map has every tree whose shadow can fall in the view
{
  const { OcclusionCuller } = await import('../src/render/Culling.js');
  const cam = new THREE.PerspectiveCamera(60, 1.5, 0.3, 3000), sun = new THREE.OrthographicCamera(-420, 420, 420, -420, 1, 3000), r = { info: { render: { frame: 0 } }, renderBufferDirect() {}, getRenderTarget: () => null, getContext: () => ({}) };
  const occ = new OcclusionCuller(), walls = new THREE.Object3D(), W2 = [];
  for (let i = -8; i < 8; i++) for (let k = -8; k < 8; k++) { const x = i * 120, z = k * 120, h = 45; for (const [a, b, c, d] of [[-h, -h, h, -h], [h, -h, h, h], [h, h, -h, h], [-h, h, -h, -h]]) W2.push(x + a, z + b, x + c, z + d, -1, 40); }
  walls.userData.occluders = new Float32Array(W2); walls.updateMatrixWorld(); occ.attach(r, cam); occ.add(walls);
  const few = []; for (let i = 0; i < 6000; i++) few.push({ x: (rnd() - 0.5) * 1900, z: (rnd() - 0.5) * 1900, s: 1, hue: rnd(), kind: 'osm' });
  const T = buildTreeMeshes(few, { max: few.length, view: cam, occlusion: occ, impostorCell: 700 }), near = T.group.children.filter((m) => m.isInstancedMesh && m.count >= 0 && /^veg-/.test(m.name) && m.customDepthMaterial && !/casters$/.test(m.name)), cast = (m) => T.group.children.find((q) => q.name === `${m.name}-casters`);
  const f = new THREE.Frustum(), m4 = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Vector3(), L = new THREE.Vector3(0.7, 0.35, 0.4).normalize(), ball = new THREE.Sphere();
  let shown = 0, inView = 0, casts = 0, all = 0;
  for (let s = 0; s < 14; s++) {
    cam.position.set(Math.floor(rnd() * 12 - 6) * 120 + 60, 1.6, (rnd() - 0.5) * 1200); cam.lookAt(cam.position.x + (rnd() - 0.5) * 60, 3, cam.position.z + (s & 1 ? 100 : -100)); cam.updateMatrixWorld(); r.info.render.frame++;
    sun.position.copy(cam.position).addScaledVector(L, 900); sun.lookAt(cam.position); sun.updateMatrixWorld();
    for (let k = 0; k < 3; k++) { T.update(0, cam.position, 0, 0); for (const m of near.map(cast)) if (m && m.count) { m.onBeforeShadow(r, m, cam, sun, m.geometry, null, null); m.onAfterShadow(r, m, cam, sun, m.geometry, null, null); } } // (the first pass tells it the light)
    f.setFromProjectionMatrix(m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); occ.ready(cam);
    for (const m of near) {
      const n = m.count, M = m.instanceMatrix.array; m.onBeforeRender(r, null, cam); const v = m.count; m.onAfterRender(); assert.equal(m.count, n);
      const S = cast(m); let c = 0, MS = M;
      if (S) { assert.ok(!m.castShadow && S.castShadow); S.onBeforeShadow(r, S, cam, sun, S.geometry, null, null); c = S.count; S.onAfterShadow(r, S, cam, sun, S.geometry, null, null); MS = S.instanceMatrix.array; assert.equal(S.count, n); S.onBeforeRender(r, null, cam); assert.equal(S.count, 0, 'the casters are in no view'); S.onAfterRender(); }
      else c = n; // (shrubs)
      shown += v; casts += c; all += n;
      for (let i = 0; i < n; i++) {
        p.set(M[i * 16 + 12], M[i * 16 + 13] + 2.5, M[i * 16 + 14]); ball.set(p, 2);
        if (f.intersectsSphere(ball)) { inView++; if (i >= v) assert.ok(occ.hidesSphere(p.x, p.y, p.z, 2), `view ${s}: a tree in sight is left out`); }
        p.set(MS[i * 16 + 12], MS[i * 16 + 13] + 2.5, MS[i * 16 + 14]);
        const across = Math.abs((p.x - sun.position.x) * sun.matrixWorld.elements[0] + (p.z - sun.position.z) * sun.matrixWorld.elements[2]);
        if (i >= c && across < sun.right) for (let h = 0; h <= 40; h++) assert.ok(!f.containsPoint(q.copy(p).addScaledVector(L, -(h / 40) * 2.5 / L.y)), `view ${s}: a shadow in the view is left out`);
      }
    }
  }
  assert.ok(shown < inView && casts < all * 0.75, `${shown} drawn of ${inView} in the view, ${casts} cast of ${all}`);
  console.log(`near-trees: walls that hide ok (${shown} drawn of ${inView} trees in 14 views, ${casts} cast a shadow of ${all} near)`);
}
