// CulledBatchedMesh (render/CulledBatch.js) draws what three's BatchedMesh draws: the same instances in the same order
// in every pass, through visibility changes, level swaps, moves, adds and deletes, for the view and shadow cameras,
// culled per instance or not; and a camera whose list did not change uploads nothing. TileBatch (world/MeshChunker.js)
// draws what the same tiles as separate meshes drew (below).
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

{ // the first upload sends whole arrays; a slot changed after it sends that slot, not every slot filled before it
  const G = ours.geometry, all = [...Object.values(G.attributes), G.index];
  for (const a of all) { assert.ok(a.updateRanges.length > 0); a.onUploadCallback(); assert.equal(a.updateRanges.length, 0); }
  ours.setGeometryAt(gours[1], geos[1]);
  const at = ours.getGeometryRangeAt(gours[1]);
  assert.deepEqual(G.attributes.position.updateRanges, [{ start: at.vertexStart * 3, count: at.reservedVertexCount * 3 }]);
  assert.deepEqual(G.index.updateRanges, [{ start: at.indexStart, count: at.reservedIndexCount }]);
}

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
// settled (nothing moves again): every instance three draws is drawn, at the level it has, and next to none besides (a
// sphere goes round every level the instance may take), with the matrices and colours gone from the heap once uploaded
ref.perObjectFrustumCulled = ours.perObjectFrustumCulled = true;
ours.setColorAt(ref._instanceInfo.findIndex((x) => x.active), new THREE.Color(0.5, 0.4, 0.3));
const twin = new CulledBatchedMesh(N, V, I), pair = [gours[0], gours[3]];
ours.settle((id) => (id % 2 ? pair : gours), twin);
{ // three's renderer reads `colorTexture` to tell whether a batch's program still fits: it must be the batch's own (null: none)
  const plain = new THREE.BatchedMesh(1, 8, 12);
  assert.equal(plain.colorTexture, null); assert.ok(ours._colorsTexture && ours.colorTexture === ours._colorsTexture);
}
assert.ok(twin._sph === ours._sph && twin._stale === ours._stale);
for (const t of [ours._matricesTexture, ours._colorsTexture]) { assert.ok(t.image.data.length > 0); t.onUpdate(); assert.equal(t.image.data.length, 0); }
assert.throws(() => ours.setMatrixAt(0, m), /settle/); assert.throws(() => ours.setColorAt(0, new THREE.Color()), /settle/); assert.throws(() => twin.setMatrixAt(0, m), /settle/);
let drawn = 0, spare = 0;
for (let step = 0; step < 120; step++) {
  view.position.set((rnd() - 0.5) * 300, 2 + rnd() * 30, (rnd() - 0.5) * 300); view.lookAt((rnd() - 0.5) * 300, 0, (rnd() - 0.5) * 300); view.updateMatrixWorld();
  for (let c = 0; c < 20; c++) {
    const id = Math.floor(rnd() * ref._instanceInfo.length);
    if (!ref._instanceInfo[id].active) continue;
    if (step % 2) { const on = rnd() < 0.7; both((x) => x.setVisibleAt(id, on)); } else { const g = id % 2 ? pair[c % 2] : c % geos.length; both((x) => x.setGeometryIdAt(id, g)); }
  }
  for (const cam of [view, sun]) {
    ref.onBeforeRender(null, null, cam, geo, ref.material); ours.onBeforeRender(null, null, cam, ours.geometry, ours.material);
    const at = new Map();
    for (let k = 0; k < ours._multiDrawCount; k++) at.set(ours._indirectTexture.image.data[k], [ours._multiDrawStarts[k], ours._multiDrawCounts[k]]);
    for (let k = 0; k < ref._multiDrawCount; k++) assert.deepEqual(at.get(ref._indirectTexture.image.data[k]), [ref._multiDrawStarts[k], ref._multiDrawCounts[k]], `settled, step ${step}`);
    drawn += ref._multiDrawCount; spare += at.size - ref._multiDrawCount;
  }
}
assert.ok(drawn > 1000 && spare < drawn * 0.05, `${spare} spare of ${drawn}`);
ours.dispose(); ref.dispose();
console.log(`culled-batch: ok (${phases * 120 * 4} passes against three's BatchedMesh, ${still} repeated passes uploaded nothing)`);

// TileBatch (world/MeshChunker.js chunkMesh batch): the tiles three would draw as separate tile meshes, in three's order
// (painterSortStable: clip-space depth of the sphere centre, then creation order), detail past class 0 only within
// detailFar of the view camera, tile order and the view's detail in a shadow pass, a tile hidden through its proxy, the
// view's tiles the occlusion culler hides behind its walls dropped as it skipped the tile meshes
const { chunkMesh, chunkGeometry, localizeMeshOrigin, shellRanges } = await import('../src/world/MeshChunker.js');
const { OcclusionCuller } = await import('../src/render/Culling.js');
const merged = () => {
  const parts = [];
  for (let i = 0; i < 400; i++) { const g = new THREE.BoxGeometry(2 + rnd() * 6, 0.3 + rnd() * 3, 2 + rnd() * 6).toNonIndexed(); g.translate((rnd() - 0.5) * 1600, rnd() * 4, (rnd() - 0.5) * 1600); parts.push(g); }
  const P = parts.flatMap((g) => [...g.attributes.position.array]), N = parts.flatMap((g) => [...g.attributes.normal.array]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setIndex([...Array(P.length / 3).keys()]);
  g.userData.triClass = Uint8Array.from({ length: P.length / 9 }, (_, t) => (t % 3 === 0 ? 1 : 0)); // a third of the triangles: detail
  return g;
};
const geoA = merged(), geoB = geoA.clone(); geoB.userData.triClass = geoA.userData.triClass;
const mat = new THREE.MeshStandardMaterial();
const tilesMesh = chunkMesh(new THREE.Mesh(geoA, mat), { cell: 200 }), batch = chunkMesh(new THREE.Mesh(geoB, mat), { cell: 200, batch: true });
assert.ok(batch.isTileBatch && tilesMesh.isGroup && batch.instanceCount === tilesMesh.children.length, 'the same tiles');
batch.detailFar = 160;
const scene = new THREE.Scene(); scene.add(tilesMesh);
const walls = new THREE.Mesh(new THREE.BufferGeometry(), mat), W = [];
for (let i = 0; i < 80; i++) { const x = (rnd() - 0.5) * 1400, z = (rnd() - 0.5) * 1400, a = rnd() * 6.3, l = 40 + rnd() * 200; W.push(x, z, x + Math.cos(a) * l, z + Math.sin(a) * l, 0, 20 + rnd() * 60); }
walls.userData.occluders = new Float32Array(W); scene.add(walls); scene.updateMatrixWorld(true);
const occ = new OcclusionCuller(), fakeRenderer = { info: { render: { frame: 0 } }, renderBufferDirect() {} };
occ.attach(fakeRenderer, view); occ.add(walls); batch.occlusion = occ;
let occluded = 0;
const fr = new THREE.Frustum(), pv = new THREE.Matrix4(), v4 = new THREE.Vector4(), eye = new THREE.Vector3();
for (let step = 0; step < 60; step++) {
  view.position.set((rnd() - 0.5) * 1200, 2 + rnd() * 80, (rnd() - 0.5) * 1200); view.far = 2000; view.updateProjectionMatrix();
  view.lookAt((rnd() - 0.5) * 1200, 0, (rnd() - 0.5) * 1200); view.updateMatrixWorld();
  const hide = Math.floor(rnd() * batch.instanceCount); batch.tileProxy(hide).visible = false;
  pv.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse); fr.setFromProjectionMatrix(pv);
  eye.setFromMatrixPosition(view.matrixWorld);
  fakeRenderer.info.render.frame++;
  const want = tilesMesh.children.map((m, i) => ({ m, i })).filter(({ m, i }) => i !== hide && fr.intersectsObject(m) && !(occ._hidden(view, m) && ++occluded))
    .map(({ m, i }) => ({ i, z: v4.copy(m.geometry.boundingSphere.center).applyMatrix4(m.matrixWorld).applyMatrix4(pv).z, cs: m.geometry.userData.classStarts, box: m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld), n: m.geometry.index.count }))
    .sort((a, b) => a.z - b.z || a.i - b.i);
  const count = (w) => (w.box.distanceToPoint(eye) > 160 ? w.cs[1] : w.n);
  batch.onBeforeRender(null, scene, view, batch.geometry, mat);
  assert.deepEqual([...batch._indirectTexture.image.data.slice(0, batch._multiDrawCount)], want.map((w) => w.i), `step ${step}: the view's tiles in three's order`);
  assert.deepEqual([...batch._multiDrawCounts.slice(0, batch._multiDrawCount)], want.map(count), `step ${step}: detail by distance`);
  batch.onBeforeShadow(null, batch, view, sun, batch.geometry, mat);
  pv.multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse); fr.setFromProjectionMatrix(pv);
  const lit = tilesMesh.children.map((m, i) => ({ m, i })).filter(({ m, i }) => i !== hide && fr.intersectsObject(m))
    .map(({ m, i }) => ({ i, cs: m.geometry.userData.classStarts, box: m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld), n: m.geometry.index.count }));
  assert.deepEqual([...batch._indirectTexture.image.data.slice(0, batch._multiDrawCount)], lit.map((w) => w.i), `step ${step}: the shadow's tiles in tile order`);
  assert.deepEqual([...batch._multiDrawCounts.slice(0, batch._multiDrawCount)], lit.map(count), `step ${step}: the shadow's detail by the view's distance`);
  batch.tileProxy(hide).visible = true;
}
assert.ok(occluded > 20, `the walls hid tiles (${occluded})`);
console.log(`culled-batch: TileBatch ok (${batch.instanceCount} tiles, 60 views and shadow passes as separate tile meshes, ${occluded} hidden behind walls)`);

// Sparse sidewalk tiles share a parent in their own neighborhood. Every
// original triangle keeps its coordinates and detail class.
{
  const g = new THREE.BufferGeometry();
  const xs = [-2000, -1950, 24, 25, 26, 27, 2040, 2090];
  g.setAttribute('position', new THREE.Float32BufferAttribute(xs.flatMap(x => [x,0,0, x,0,1, x+.5,1,0]), 3));
  g.userData.triClass = Uint8Array.from(xs, (_, i) => i % 2);
  const local = chunkGeometry(g, { cell: 32, minTris: 3, restCell: 400 });
  const seen = [];
  assert.equal(local.length, 3);
  for (const { geometry, tris } of local) {
    const a = geometry.attributes.position;
    assert.ok(geometry.boundingBox.max.x - geometry.boundingBox.min.x < 100);
    for (let j = 0; j < tris; j++) {
      const x = a.getX(geometry.index.getX(3 * j));
      assert.equal(xs.indexOf(x) % 2, Number(3 * j >= geometry.userData.classStarts[1]));
      seen.push(x);
    }
    geometry.dispose();
  }
  assert.deepEqual(seen.sort((a,b) => a-b), xs);

  // A building batch gets the same local origin as its source tile, even
  // if the world runs the origin pass again after attaching the tile.
  const shell = new THREE.Mesh(g, mat);
  shell.castShadow = true;
  shell.customDepthMaterial = new THREE.MeshDepthMaterial();
  localizeMeshOrigin(shell);
  const tiled = chunkMesh(shell, { cell: 64, batch: true });
  assert.deepEqual(tiled.geometry.userData.localOrigin, g.userData.localOrigin);
  localizeMeshOrigin(tiled);
  assert.ok(tiled.isTileBatch && tiled.castShadow && tiled.customDepthMaterial === shell.customDepthMaterial);
  assert.equal(tiled.position.x, (xs[0]+xs.at(-1)+.5)/2);
  const pos = tiled.geometry.attributes.position;
  assert.deepEqual(Array.from({length: pos.count/3}, (_, i) => pos.getX(i*3)+tiled.position.x).sort((a,b)=>a-b), xs);
  tiled.dispose();
  shell.customDepthMaterial.dispose();
}
console.log('culled-batch: local sidewalk groups and streamed building origins ok');

// A district can use either index order. Both orders must keep every
// visible triangle, also during the light's pass, including across the
// 16-bit index limit. Test the triangles against the original coordinates.
for (const wide of [false, true]) {
  const positions = new Float32Array(3 * (wide ? 66000 : 960));
  const indices = new Uint32Array(960);
  for (let i = 0; i < 320; i++) {
    const x = -1700 + Math.floor(i / 16) * 19, z = 650 + (i % 16) * 24;
    const j = i * 3 + (wide ? 65000 : 0);
    positions.set([x, 0, z, x + 17, 0, z + 1, x + 6, 5 + i % 26, z + 28], j * 3);
    indices.set([j, j + 1, j + 2], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  g.setIndex(new THREE.BufferAttribute(indices, 1));
  const shell = new THREE.Mesh(g, mat);
  shell.position.set(2000, 0, -1000); shell.rotation.y = .12; shell.updateMatrixWorld();
  const cam = new THREE.PerspectiveCamera(54, 1.7, .5, 500), light = new THREE.OrthographicCamera(-95, 95, 95, -95, 1, 800);
  const bounds = [];
  const p = new THREE.Vector3();
  for (let i = 0; i < indices.length; i += 3) {
    const box = new THREE.Box3();
    for (let j = 0; j < 3; j++) box.expandByPoint(p.fromArray(positions, indices[i + j] * 3));
    bounds.push(box);
  }
  const bytes = g.index.array.byteLength;
  shellRanges(shell, 40);
  assert.equal(shell.frustumCulled, false);
  assert.ok(g.index.array.byteLength <= bytes);
  assert.equal(g.index.count, indices.length * (wide ? 1 : 2));
  const original = new Set(indices);
  let alongZ = false;
  const check = c => {
    const pv = new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse).multiply(shell.matrixWorld);
    const fr = new THREE.Frustum().setFromProjectionMatrix(pv);
    const range = g.drawRange;
    if (range.start >= indices.length) alongZ = true;
    const slice = g.index.array.subarray(range.start, range.start + range.count), ids = new Set(slice);
    assert.equal(slice.length % 3, 0);
    assert.equal(ids.size, range.count);
    for (let i = 0; i < slice.length; i += 3) {
      assert.ok(original.has(slice[i]));
      assert.equal(slice[i + 1], slice[i] + 1);
      assert.equal(slice[i + 2], slice[i] + 2);
    }
    for (let i = 0; i < bounds.length; i++) if (fr.intersectsBox(bounds[i])) assert.ok(ids.has(indices[i * 3]));
    return range.count;
  };
  let skipped = 0;
  for (let k = 0; k < 45; k++) {
    const t = k * Math.PI * 2 / 45;
    cam.position.set(620 + Math.cos(t) * 180, 15, -80 + Math.sin(t) * 180);
    cam.lookAt(610, 20, -80); cam.updateMatrixWorld(true);
    light.position.set(620 + 150 * Math.cos(t), 180, -80 + 150 * Math.sin(t));
    light.lookAt(610, 0, -80); light.updateMatrixWorld(true);
    shell.onBeforeShadow(null, shell, cam, light);
    if (check(light) < indices.length) skipped++;
    shell.onAfterShadow();
    assert.equal(g.drawRange.count, indices.length);
    shell.onBeforeRender(null, null, cam);
    if (check(cam) < indices.length) skipped++;
    shell.onAfterRender();
    assert.equal(shell.frustumCulled, true);
    assert.equal(g.drawRange.count, indices.length);
  }
  assert.ok(skipped > 25);
  assert.equal(alongZ, !wide);
  shell.onBeforeRender(null, null, new THREE.ArrayCamera([cam]));
  assert.equal(g.drawRange.count, indices.length);
  g.dispose();
}
console.log('building ranges: all visible triangles retained in 180 view and shadow passes');

// A TileBatch with parts (chunkMesh `parts`): every triangle the view or a shadow camera can see is drawn once, the
// stretches lie in their tiles, a short gap is drawn, and far fewer triangles go out than with whole tiles.
{
  const g = merged(), P = g.attributes.position.array, b = chunkMesh(new THREE.Mesh(g, mat), { cell: 400, batch: true, parts: 64 });
  const P1 = b.geometry.attributes.position.array, I = b.geometry.index.array, tris = I.length / 3;
  assert.equal(tris, P.length / 9, 'every triangle kept'); assert.ok(b.parts.of.length / 8 > b.instanceCount * 2);
  b.updateMatrixWorld(); b.detailFar = 160; b.occlusion = occ;
  let drawn = 0, seen = 0, whole = 0;
  const pv2 = new THREE.Matrix4(), f2 = new THREE.Frustum(), tri = new THREE.Box3(), q = new THREE.Vector3();
  for (let step = 0; step < 40; step++) {
    view.position.set((rnd() - 0.5) * 1200, 2 + rnd() * 20, (rnd() - 0.5) * 1200); view.lookAt((rnd() - 0.5) * 1200, 0, (rnd() - 0.5) * 1200); view.updateMatrixWorld();
    fakeRenderer.info.render.frame++;
    for (const cam of [view, sun]) {
      if (cam === view) b.onBeforeRender(null, scene, cam, b.geometry, mat); else b.onBeforeShadow(null, b, view, sun, b.geometry, mat);
      const on = new Uint8Array(tris), bpe = I.BYTES_PER_ELEMENT, ids = b._indirectTexture.image.data;
      for (let k = 0; k < b._multiDrawCount; k++) {
        const inf = b._geometryInfo[ids[k]], s0 = b._multiDrawStarts[k] / bpe, n = b._multiDrawCounts[k];
        assert.ok(s0 >= inf.start && s0 + n <= inf.start + inf.count && n % 3 === 0);
        for (let t = s0 / 3; t < (s0 + n) / 3; t++) { assert.ok(!on[t], 'drawn once'); on[t] = 1; drawn++; }
      }
      f2.setFromProjectionMatrix(pv2.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); eye.setFromMatrixPosition(view.matrixWorld); occ.ready(view);
      for (let id = 0; id < b.instanceCount; id++) {
        const inf = b._geometryInfo[id], cs = b._cs1[id], far = b.boxes[id].distanceToPoint(eye) > 160;
        if (f2.intersectsBox(b.boxes[id])) whole += (far && cs >= 0 ? cs : inf.count) / 3;
        for (let t = inf.start / 3; t < (inf.start + inf.count) / 3; t++) {
          if (on[t] || (far && cs >= 0 && t * 3 - inf.start >= cs)) continue;
          tri.makeEmpty(); for (let c = 0; c < 3; c++) tri.expandByPoint(q.fromArray(P1, 3 * I[t * 3 + c]));
          if (f2.intersectsBox(tri) && !(cam === view && occ.hides(tri.min.x, tri.min.y, tri.min.z, tri.max.x, tri.max.y, tri.max.z))) assert.fail(`step ${step}: a triangle in sight is not drawn`);
        }
      }
      seen++;
    }
  }
  assert.ok(drawn < whole * 0.75, `${drawn} drawn, ${whole} in the tiles in view`);
  console.log(`culled-batch: parts ok (${b.parts.of.length / 8} parts of ${b.instanceCount} tiles, ${seen} passes, ${Math.round(100 * drawn / whole)} % of the triangles of the tiles in view)`);
}
