// render/PartDraw.js: a mesh drawn by its parts draws, in every pass, each triangle in the frustum once, in the first
// draw or the multi-draw after it, keeps to a draw range set on its geometry, puts the range back, and leaves a batch
// or a mesh without parts alone. render/InstanceSheet.js: rows given and taken back; a list says when it changed.
// render/InstanceField.js: every instance in sight is in the list once, hidden ones are not.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { meshParts, installPartDraw } from '../src/render/PartDraw.js';
import { InstanceSheet, InstanceList } from '../src/render/InstanceSheet.js';
import { instanceField } from '../src/render/InstanceField.js';

let seed = 3;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const P = [], I = [];
for (let w = 0; w < 200; w++) { // walls of quads, one after another
  let x = (rnd() - 0.5) * 600, z = (rnd() - 0.5) * 600; const a = rnd() * 6.3;
  for (let q = 0; q < 30; q++) { const n = P.length / 3; for (const [s, y] of [[0, 0], [2, 0], [2, 4], [0, 4]]) P.push(x + Math.cos(a) * s, y, z + Math.sin(a) * s); I.push(n, n + 1, n + 2, n, n + 2, n + 3); x += Math.cos(a) * 2; z += Math.sin(a) * 2; }
}
const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
const parts = meshParts(g), at = Array.from({ length: parts.length / 8 }, (_, k) => [parts[k * 8 + 6], parts[k * 8 + 7]]);
let end = 0; for (const [i0, n] of at) { assert.equal(i0, end); end += n; } assert.equal(end, I.length, 'the parts cover the index, in order');
const calls = [], ext = { multiDrawElementsWEBGL: (mode, C, co, type, O, oo, n) => { for (let i = 0; i < n; i++) calls.push([O[oo + i] / 2, C[co + i]]); } };
const R = { info: { render: { frame: 0, calls: 0, triangles: 0 } }, getContext: () => ({ getExtension: () => ext, TRIANGLES: 4, UNSIGNED_SHORT: 1, UNSIGNED_INT: 2 }), renderBufferDirect(c, s, geo) { calls.push([geo.drawRange.start, geo.drawRange.count]); } };
const cam = new THREE.PerspectiveCamera(60, 1.5, 0.3, 500), sun = new THREE.OrthographicCamera(-60, 60, 60, -60, 1, 500), scene = new THREE.Scene(), f = new THREE.Frustum(), m4 = new THREE.Matrix4(), tri = new THREE.Box3(), v = new THREE.Vector3();
const undo = installPartDraw(R, cam), mat = new THREE.MeshBasicMaterial(), mesh = new THREE.Mesh(g, mat);
assert.ok(g.index.array instanceof Uint16Array); mesh.drawParts = parts; mesh.position.set(40, 1, -20); mesh.updateMatrixWorld();
let drawn = 0, all = 0;
for (let s = 0; s < 60; s++) {
  const c = s % 3 ? cam : sun; R.info.render.frame++;
  c.position.set((rnd() - 0.5) * 500, 2 + (c === sun ? 200 : 0), (rnd() - 0.5) * 500); c.lookAt((rnd() - 0.5) * 500, 0, (rnd() - 0.5) * 500); c.updateMatrixWorld();
  const limit = s % 4 === 1 ? 6000 : Infinity; g.setDrawRange(0, limit); calls.length = 0;
  R.renderBufferDirect(c, c === cam ? scene : null, g, mat, mesh, null);
  assert.deepEqual([g.drawRange.start, g.drawRange.count], [0, limit], 'the range as it was');
  const on = new Uint8Array(I.length / 3); for (const [i0, n] of calls) for (let t = i0 / 3; t < (i0 + n) / 3; t++) { assert.ok(!on[t] && t * 3 < limit); on[t] = 1; drawn++; }
  f.setFromProjectionMatrix(m4.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); all += I.length / 3;
  for (let t = 0; t < on.length; t++) { if (on[t] || t * 3 >= limit) continue; tri.makeEmpty(); for (let e = 0; e < 3; e++) tri.expandByPoint(v.fromArray(P, 3 * I[t * 3 + e]).add(mesh.position)); assert.ok(!f.intersectsBox(tri), `view ${s}: a triangle in sight is left out`); }
}
g.setDrawRange(0, Infinity);
for (const o of [new THREE.Mesh(g, mat), Object.assign(new THREE.Mesh(g, mat), { parts: { of: parts, at: [0] } })]) { calls.length = 0; R.renderBufferDirect(cam, scene, g, mat, o, null); assert.deepEqual(calls, [[0, Infinity]], 'without drawParts: as it is'); }
undo(); assert.ok(drawn < all * 0.5);

// ---- the sheet's rows
const sent = [], gpu = { info: { render: { frame: 0 } }, initTexture() {}, copyTextureToTexture: (s, t, r, p) => sent.push([s.image.width, s.image.height, p ? p.y : -1]) };
const S = new InstanceSheet(gpu, { texels: 2, rows: 4 }), put = (n) => S.add(new Float32Array(n * 8), n), a = put(300), b = put(10), c = put(256);
assert.deepEqual([a, b, c, S.rows], [0, 512, 768, 4]); assert.deepEqual(sent.slice(0, 2), [[512, 1, 0], [88, 1, 1]], 'whole rows, then the rest of one');
S.remove(b); assert.equal(put(200), 512, 'a row given back is used again'); assert.equal(put(256 * 6), 1024); assert.equal(S.rows, 16, 'grown when it is full');
for (const q of [...S.parts.keys()]) S.remove(q * 256); assert.deepEqual(S.free, [[0, 16]], 'all of it free again, in one stretch');
const L = new InstanceList(), v0 = () => L.texture.version, fill = (list) => { L.begin(); for (const i of list) L.push(i); L.end(); };
fill([4, 5, 6]); const w0 = v0(); fill([4, 5, 6]); assert.equal(v0(), w0, 'the same list: nothing to send'); fill([4, 6]); assert.ok(v0() > w0);
L.begin(); L.span(10, 3000); L.end(); assert.deepEqual([L.n, L.rows, L.texture.image.data[2999]], [3000, 4, 3009]);

// ---- a field
const box = new THREE.BoxGeometry(4, 6, 4), im = [700, 300].map((n) => new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial(), n)), pos = [];
im.forEach((m, j) => { for (let i = 0; i < m.count; i++) { const p = [(rnd() - 0.5) * 2000, 3, (rnd() - 0.5) * 2000]; pos.push(p); m.setMatrixAt(i, m4.makeTranslation(...p)); } });
const F = instanceField(im, { renderer: gpu, cell: 100 }), hidden = new Set([5, 710, 99]);
F.show(0, 5, false); F.show(1, 10, false); F.show(0, 99, false); F.show(0, 98, false); F.show(0, 98, true);
let seen = 0;
for (let s = 0; s < 40; s++) {
  cam.far = 900; cam.updateProjectionMatrix(); cam.position.set((rnd() - 0.5) * 1500, 2, (rnd() - 0.5) * 1500); cam.lookAt((rnd() - 0.5) * 1500, 0, (rnd() - 0.5) * 1500); cam.updateMatrixWorld();
  F.mesh.onBeforeRender(gpu, scene, cam);
  const ids = new Set(F.u.uList.value.image.data.subarray(0, F.mesh.count)); assert.equal(ids.size, F.mesh.count);
  f.setFromProjectionMatrix(m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  pos.forEach((p, i) => { const on = ids.has(F.first + F.place[i]); if (hidden.has(i)) assert.ok(!on, 'hidden'); else if (f.intersectsBox(tri.setFromCenterAndSize(v.fromArray(p), new THREE.Vector3(4, 6, 4)))) { assert.ok(on, 'in sight'); seen++; } });
  assert.ok(F.mesh.count < 700);
}
console.log(`part-draw: ok (${at.length} parts, ${Math.round(100 * drawn / all)} % of the triangles in 60 passes; the sheet's rows; a field of ${pos.length}, ${seen} in sight in 40 views)`);
