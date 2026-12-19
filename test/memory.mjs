// render/Memory.js: opt-in release of CPU copies (static geometry arrays, data / compressed texture pixels) after upload.
import * as THREE from 'three';
import { releaseStaticGeometry, releaseTextureData, createMemoryTrim } from '../src/render/Memory.js';
import { SolidBuf, WALK } from '../src/world/RoadNetwork.js';
import { GeoBuf, TileBuildingBuilder, releaseTileBuffers } from '../src/world/Buildings.js';

let failed = 0, n = 0;
const check = (name, ok, got) => { n++; if (!ok) { failed++; console.log(`FAIL  ${name}`, got ?? ''); } else console.log(`PASS  ${name}`); };
const upload = (g) => { for (const k in g.attributes) g.attributes[k].onUploadCallback.call(g.attributes[k]); if (g.index) g.index.onUploadCallback.call(g.index); };

// Keep the first unuploaded tile alive while a second one uses the builder's
// scratch space. A completely filled buffer used to alias the first mesh.
{
  const tile = () => new TileBuildingBuilder({ minX: -50, minZ: -50, maxX: 50, maxZ: 50 }, {}, 'low');
  const point = (b, n) => b.v(n, 1, 0, 0, 1, 0, 0, 0, [0, 1, 0.5, 2], [150, 90, 70]);
  for (const size of [4095, 4096, 4097]) {
    releaseTileBuffers();
    const first = tile(), src = first.tileBase;
    for (let i = 0; i < size; i++) point(src, 17 + i);
    src.tri(0, 1, 2);
    const gen = first.meshes({ facade: new THREE.MeshBasicMaterial() });
    let done = gen.next();
    while (!done.done) done = gen.next();
    const g = done.value.base.geometry;
    const other = tile().tileBase;
    point(other, 291);
    check('building tile stays intact after reuse at ' + size + ' vertices',
      g.attributes.position.count === size && g.attributes.position.getX(0) === 17 &&
      g.attributes.position.array.buffer !== other.pos.buffer && g.index.getX(2) === 2);
    g.dispose(); done.value.base.material.dispose();
  }
  const raw = new GeoBuf(3);
  for (let i = 0; i < 3; i++) point(raw, i);
  raw.tri(0, 1, 2);
  const packed = raw.pack(), exact = GeoBuf.from(packed).geometry();
  check('worker output still transfers without a copy', exact.attributes.position.array === packed.pos && exact.index.array === packed.idx);
  const growing = new GeoBuf(0, 1);
  for (let i = 0; i < 3; i++) point(growing, i);
  growing.tri(0, 1, 2);
  check('independent capacities have room for a complete triangle', growing.n === 3 && growing.ni === 3 && growing.idx[2] === 2);
  const pooled = tile();
  const a = pooled.tileBase;
  for (let i = 0; i < 3; i++) point(a, i + 13);
  a.tri(0, 1, 2);
  const writer = pooled.meshes({ facade: new THREE.MeshBasicMaterial() });
  let step = writer.next();
  while (!step.done) step = writer.next();
  const built = step.value.base.geometry;
  check('releasing the idle pool drops only scratch storage', releaseTileBuffers() === 1 &&
    (!ArrayBuffer.prototype.transfer || !a.pos.byteLength) && built.attributes.position.getX(0) === 13 && built.index.getX(2) === 2);
}

// A street has top faces and separate near-only faces. The retaining wall
// kit takes some from both runs before the last triangles are appended.
{
  const b = new SolidBuf(), c = [1, 1, 1], base = [], detail = [], taken = [];
  function add(i) {
    b.tag(i % 2 ? WALK.face : WALK.strip);
    const a = b.v(i, 0, 0, 0, 1, 0, c), j = b.v(i + 1, 0, 0, 0, 1, 0, c), k = b.v(i, 0, 1, 0, 1, 0, c);
    b.tri(a, j, k);
    return [a, k, j];
  }
  for (let i = 0; i < 22000; i++) {
    const tri = add(i);
    if (i < 2) taken.push(...tri);
    else (i % 2 ? detail : base).push(...tri);
  }
  const same = (a, b) => a.length === b.length && a.every((n, i) => n === b[i]);
  check('cutting extracts both triangle classes in stable order', same(b.extractTriangles(a => a < 6), taken));
  base.push(...add(22000)); detail.push(...add(22001));
  const mesh = b.build(new THREE.MeshBasicMaterial()), g = mesh.geometry, data = g.userData;
  check('wide index preserves winding and all vertices through buffer growth', g.index.array instanceof Uint32Array && same(g.index.array, base.concat(detail)));
  check('kerb detail stays last with the exact class split', same(data.classStarts, [0, base.length, base.length + detail.length]) &&
    data.triClass.every((x, i) => x === +(i * 3 >= base.length)));
  const edit = b.idx;
  edit[0] = -1;
  check('reading back indices does not edit or detach the uploaded mesh', Array.isArray(edit) && g.index.getX(0) === base[0]);
  if (ArrayBuffer.prototype.transfer) {
    g.index.array.buffer.transfer(0);
    check('detail indices after mesh trimming can be inspected', b.idxD.length === 0);
  }
  const small = new SolidBuf();
  small.v(0, 0, 0, 0, 1, 0, c); small.v(1, 0, 0, 0, 1, 0, c); small.v(0, 0, 1, 0, 1, 0, c);
  small.tri(0, 1, 2);
  const arr = small.idx;
  small.tri(0, 2, 1);
  small.idxD = [2, 1, 0];
  const shape = small.build(mesh.material).geometry;
  check('direct edits and replacement index lists still build a narrow index', arr === small.idx && same(arr, [0, 2, 1, 0, 2, 1]) &&
    shape.index.array instanceof Uint16Array && same(shape.index.array, arr.concat(small.idxD)));
}

{
  const root = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial());
  const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), 4);
  const dyn = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial());
  dyn.geometry.attributes.position.setUsage(THREE.DynamicDrawUsage);
  const kept = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial()); kept.userData.keepCpu = true;
  root.add(box, inst, dyn, kept);
  const before = box.geometry.attributes.position.array.byteLength + box.geometry.attributes.normal.array.byteLength + box.geometry.attributes.uv.array.byteLength + box.geometry.index.array.byteLength;
  const instBytes = ['position', 'normal', 'uv'].reduce((a, k) => a + inst.geometry.attributes[k].array.byteLength, 0) + inst.geometry.index.array.byteLength;
  const bytes = releaseStaticGeometry(root);
  const dynRest = dyn.geometry.attributes.normal.array.byteLength + dyn.geometry.attributes.uv.array.byteLength + dyn.geometry.index.array.byteLength;
  check('bytes = the static mesh, the static attributes of the mixed one and the instanced shape', bytes === before + dynRest + instBytes, [bytes, before, dynRest, instBytes]);
  check('nothing is dropped before the upload', box.geometry.attributes.position.array.byteLength > 0);
  check('bounding volumes exist before the arrays go', !!box.geometry.boundingSphere && !!box.geometry.boundingBox && box.geometry.boundingSphere.radius > 1.7);
  upload(box.geometry); upload(dyn.geometry);
  check('after upload: arrays empty, count kept, same array type', box.geometry.attributes.position.array.byteLength === 0 && box.geometry.attributes.position.count === 24 && box.geometry.attributes.position.array instanceof Float32Array && box.geometry.index.array.byteLength === 0);
  check('dynamic attribute kept', dyn.geometry.attributes.position.array.byteLength > 0);
  check('keepCpu mesh untouched; the instanced shape waits for its upload', kept.geometry.attributes.position.array.byteLength > 0 && !kept.geometry.userData.cpuReleased && inst.geometry.attributes.position.array.byteLength > 0);
  inst.geometry.setAttribute('aBrake', new THREE.InstancedBufferAttribute(new Float32Array(4), 1)); upload(inst.geometry);
  check('instanced mesh: per-vertex arrays dropped after upload, instance matrices and per-instance attributes kept', inst.geometry.attributes.position.array.byteLength === 0 && inst.instanceMatrix.array.byteLength === 64 * 4 && inst.geometry.attributes.aBrake.array.byteLength === 16);
  check('a second sweep finds nothing new', releaseStaticGeometry(root) === 0);
  const bm = () => { const b = new THREE.BatchedMesh(1, 24, 36, new THREE.MeshBasicMaterial()); b.addInstance(b.addGeometry(new THREE.BoxGeometry(1, 1, 1))); return b; };
  const batch = bm(), done = bm(); done.geometry.userData.ownArrays = true; const rb = new THREE.Group(); rb.add(batch, done);
  releaseStaticGeometry(rb); upload(batch.geometry); upload(done.geometry);
  check('a BatchedMesh keeps its arrays unless finished (ownArrays: TileBatch, WallKit), which hands them back', batch.geometry.attributes.position.array.byteLength > 0 && done.geometry.attributes.position.array.byteLength === 0 && done.geometry.index.array.byteLength === 0);
  check('filter can keep a mesh', (() => { const r = new THREE.Group(); const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial()); r.add(m); return releaseStaticGeometry(r, { filter: () => false }) === 0 && !m.geometry.userData.cpuReleased; })());
}
{
  const big = new THREE.DataTexture(new Uint8Array(1024 * 512 * 4), 1024, 512), small = new THREE.DataTexture(new Uint8Array(64 * 64 * 4), 64, 64);
  const comp = new THREE.CompressedTexture([{ data: new Uint8Array(900000), width: 1024, height: 1024 }, { data: new Uint8Array(300000), width: 512, height: 512 }], 1024, 1024);
  const canvasLike = new THREE.Texture({ width: 4096, height: 4096 });
  const root = new THREE.Group();
  const m1 = new THREE.MeshStandardMaterial({ map: big, roughnessMap: small, normalMap: canvasLike });
  const m2 = new THREE.ShaderMaterial({ uniforms: { tA: { value: comp }, tB: { value: big } } });
  root.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m1), new THREE.Mesh(new THREE.PlaneGeometry(1, 1), [m2]));
  const bytes = releaseTextureData(root, null, { minBytes: 1e6 });
  check('bytes: the big data texture once and the compressed mip chain; small and image textures skipped', bytes === 1024 * 512 * 4 + 1200000, bytes);
  check('pixels stay until the upload', big.image.data.byteLength > 0 && comp.mipmaps[0].data.byteLength > 0);
  const shared = big.image.data.subarray(0, 16);
  big.onUpdate(big); comp.onUpdate(comp);
  check('the default trim preserves shared image views', shared.byteLength === 16);
  check('after upload: pixels and mips empty, size kept, hook cleared', big.image.data.byteLength === 0 && big.image.width === 1024 && comp.mipmaps[0].data.byteLength === 0 && comp.mipmaps[1].data.byteLength === 0 && big.onUpdate === null);
  check('small texture untouched', small.image.data.byteLength === 64 * 64 * 4 && !small.userData.cpuReleased);
  // an already-uploaded texture is released at once when the renderer knows it
  const t = new THREE.DataTexture(new Uint8Array(2e6), 1000, 500);
  t.userData.ownPixels = true;
  const owned = t.image.data;
  const r2 = new THREE.Group(); r2.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: t })));
  const fake = { properties: { get: (x) => (x === t ? { __webglTexture: {}, __version: t.version } : {}) } };
  releaseTextureData(r2, fake);
  check('already uploaded: released immediately', t.image.data.byteLength === 0);
  check('exclusive pixels handed back on browsers with transfer', owned.byteLength === (ArrayBuffer.prototype.transfer ? 0 : 2e6));
  // an existing onUpdate hook still runs
  const t2 = new THREE.DataTexture(new Uint8Array(2e6), 1000, 500); let ran = 0; t2.onUpdate = () => { ran++; };
  const r3 = new THREE.Group(); r3.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: t2 })));
  releaseTextureData(r3); t2.onUpdate(t2);
  check('a previous onUpdate hook is chained', ran === 1 && t2.image.data.byteLength === 0);
}
{
  const root = new THREE.Group();
  root.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial()));
  const trim = createMemoryTrim(root, { interval: 2 });
  const first = trim.releasedBytes;
  root.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial())); // a tile that streams in later
  trim.update(1); const mid = trim.releasedBytes; trim.update(1.1);
  check('createMemoryTrim: sweeps at once, then again every interval', first > 0 && mid === first && trim.releasedBytes === 2 * first, [first, mid, trim.releasedBytes]);
}
console.log(failed ? `${failed} of ${n} check(s) FAILED` : `all ${n} checks passed`);
process.exit(failed ? 1 : 0);
