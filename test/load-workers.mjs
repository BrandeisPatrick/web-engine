// The load's work off the main thread gives what the same code gives on it: core/WorkerPool.js (its queue, its workers
// at most so many, a failure rejecting what is open, `ready`), the jobs of world/load.worker.js on real threads
// (test/helpers/node-worker.mjs) against the page's own path: the painted texels, a merged mesh split into tiles
// (MeshChunker.splitAhead), a whole small map (the bare ground, the road tiles drawn here and cut there, the splits);
// and a map whose workers fail half way, or never start, is the same map. Also core/LoadJobs.js lateJob and spareJob, core/nextTask.js
// and core/arrays.js buffersOf.
// Run: node --import ./test/helpers/dom-shim.mjs test/load-workers.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { workerPool } from '../src/core/WorkerPool.js';
import { lateJob, spareJob, nextTask, clearGarbage } from '../src/core/index.js';
import { runLateJobs, runSpareJobs } from '../src/core/LoadJobs.js';
import { buffersOf } from '../src/core/arrays.js';
import { PAINT, paint } from '../src/render/painters.js';
import { packLayer } from '../src/render/pbrPack.js';
import { MapWorld } from '../src/world/index.js';
import { chunkMesh, splitAhead } from '../src/world/MeshChunker.js';
import { webWorkers } from './helpers/node-worker.mjs';

console.info = console.warn = () => {};
const later = (ms = 0) => new Promise((r) => setTimeout(r, ms));
let n = 0;
const done = (what) => { n++; console.log(`PASS  ${what}`); };

// ------------------------------------------------------------------ the pool, on workers that do as they are told
{
  assert.equal(workerPool(() => assert.fail(), 2), null, 'no Worker (Node): no pool');
  let made = [];
  class Fake { constructor() { made.push(this); this.got = []; } postMessage(m, t) { this.got.push([m, t]); } terminate() { this.gone = true; } answer(data) { this.onmessage({ data }); } }
  globalThis.Worker = Fake;
  assert.equal(workerPool(() => new Fake(), 0), null, 'none asked for: no pool');
  const pool = workerPool(() => new Fake(), 2), order = [], buf = new ArrayBuffer(8);
  const run = (m, t) => pool.run(m, t).then((r) => order.push(r));
  run('a', [buf]); assert.equal(made.length, 1, 'a worker per job');
  run('b'); run('c'); run('d');
  assert.equal(made.length, 2, 'at most two');
  assert.deepEqual(made.map((w) => w.got.length), [1, 1], 'one message at a time each');
  assert.equal(made[0].got[0][1][0], buf, 'the transfers go with it');
  made[1].answer('B'); assert.equal(made[1].got[1][0], 'c', 'the next in the queue to the one that is free');
  made[0].answer('A'); made[1].answer('C'); made[0].answer('D'); await later();
  assert.deepEqual(order, ['B', 'A', 'C', 'D']);
  pool.close(); assert.ok(made.every((w) => w.gone));
  await assert.rejects(pool.run('e'), /closed/);

  for (const [what, breaks, says] of [
    ['a job it cannot do', (w) => w.answer({ error: 'no such job' }), /no such job/], ['a module that does not load', (w) => w.onerror({ message: 'network' }), /network/], ['a message it cannot read', (w) => w.onmessageerror(), /unreadable/]]) {
    made = []; const p = workerPool(() => new Fake(), 1), open = [p.run(1), p.run(2)], seen = Promise.all(open.map((q) => assert.rejects(q, says)));
    breaks(made[0]); await seen; assert.ok(made[0].gone, `${what}: every open job rejected`);
    made[0].answer('late'); // (an answer after the end is nobody's)
  }
  const slow = workerPool(() => new Fake(), 1, { timeout: 5 });
  await assert.rejects(slow.run(1), /no answer within 0.005 s/); await assert.rejects(workerPool(() => new Fake(), 1).run(1, [], 7), /within 0.007 s/);
  const none = workerPool(() => { throw new Error('a policy'); }, 1);
  await assert.rejects(none.run(1), /a policy/);
  const never = workerPool(() => { throw new Error('a policy'); }, 2, { ahead: true });
  assert.equal(never.ready, false); await assert.rejects(never.run(1), /a policy/);

  made = []; const early = workerPool(() => new Fake(), 2, { ahead: true });
  assert.equal(made.length, 2, 'ahead: all of them now'); assert.equal(early.ready, false);
  made[0].answer('ready'); assert.equal(early.ready, false); made[1].answer('ready'); assert.equal(early.ready, true, 'ready once every one is');
  early.close(); assert.equal(early.ready, false);
  delete globalThis.Worker;
  done('WorkerPool: the queue, the workers at most, transfers, every failure rejects what is open, ready');
}

// ------------------------------------------------------------------ the load's garbage
{
  const wait = async () => {}, real = globalThis.FinalizationRegistry; let made = 0, at = 3;
  globalThis.FinalizationRegistry = class { constructor(f) { this.f = f; } register() { told = this.f; } unregister() {} }; let told = null;
  const make = () => { if (++made === at) told(); return []; };
  assert.deepEqual(await clearGarbage({ make, wait }), { done: true, mb: 96 }); assert.equal(made, 3, 'stops once a collection ran');
  at = Infinity; made = 0; assert.deepEqual(await clearGarbage({ make, wait, max: 320 }), { done: false, mb: 320 }); assert.equal(made, 10, 'at most max');
  globalThis.FinalizationRegistry = undefined; assert.deepEqual(await clearGarbage({ make }), { done: false, mb: 0 });
  globalThis.FinalizationRegistry = real;
  done('clearGarbage: until a full collection ran, at most max MB, nothing without FinalizationRegistry');
}

// ------------------------------------------------------------------ late jobs, pauses, a message's buffers
{
  const ran = [];
  lateJob(() => ran.push(1)); lateJob(() => { throw new Error('one of them'); }); lateJob(() => ran.push(2));
  assert.deepEqual(ran, []); runLateJobs(); assert.deepEqual(ran, [1, 2]); runLateJobs(); assert.deepEqual(ran, [1, 2]);
  // in steps: again while fn returns true, no step once busy() is false; spare jobs after the late ones, and only while busy
  ran.length = 0; let left = 3, turns = 2; lateJob(() => { ran.push('late'); return --left > 0; }); spareJob(() => { ran.push('spare'); return ran.length < 6; });
  runLateJobs(() => turns-- > 0); assert.deepEqual(ran, ['late', 'late']); runLateJobs(); assert.deepEqual(ran, ['late', 'late', 'late']);
  turns = 1; runLateJobs(() => turns-- > 0); assert.equal(ran.length, 4); runSpareJobs(0); assert.equal(ran.length, 5); runSpareJobs(1000); assert.equal(ran.length, 6); runSpareJobs(1000); assert.equal(ran.length, 6);
  const order = []; await Promise.all([1, 2, 3].map((i) => nextTask().then(() => order.push(i)))); assert.deepEqual(order, [1, 2, 3]);
  const node = globalThis.setImmediate; globalThis.setImmediate = undefined; // (as in a browser, a message to itself)
  const { nextTask: web } = await import('../src/core/nextTask.js?web');
  const Channel = globalThis.MessageChannel, ports = []; globalThis.MessageChannel = class extends Channel { constructor() { super(); ports.push(this.port1, this.port2); } };
  order.length = 0; await Promise.all([1, 2, 3].map((i) => web().then(() => order.push(i)))); assert.deepEqual(order, [1, 2, 3]);
  for (const p of ports) p.close(); assert.equal(ports.length, 2);
  globalThis.setImmediate = node; globalThis.MessageChannel = Channel;
  const a = new Float32Array(4), b = new Uint8Array(a.buffer, 4, 4), c = new Uint16Array(3);
  assert.deepEqual(buffersOf({ a, in: { b, c, n: null }, list: [new Uint8Array(1)], s: 'x' }), [a.buffer, c.buffer]);
  done('lateJob once, in steps and past a failure, spareJob a few ms at a time, nextTask in order (Node and browser), buffersOf each buffer once');
}

// ------------------------------------------------------------------ one photo layer: rows up or down, the tint
{
  const S = 4, px = (f, up) => ({ d: Uint8Array.from({ length: S * S * 4 }, (_, i) => f(i >> 2, i & 3)), up });
  const A = new Uint8Array(S * S * 4 + 8), N = new Uint8Array(A.length);
  packLayer([px((i, c) => i * 4 + c, false), px((i, c) => 100 + i + c, true), null, px((i) => i, true)], S, false, A, N, 8);
  assert.deepEqual([...A.slice(8, 12)], [12 * 4, 12 * 4 + 1, 12 * 4 + 2, 0], 'a canvas row is flipped, AO in alpha');
  assert.deepEqual([...N.slice(8, 12)], [100, 101, 200, 255], 'a KTX2 row is not; no roughness: 200');
  packLayer([px(() => 50, true), px(() => 128, true), px(() => 90, true), null], S, true, A, N, 8);
  assert.deepEqual([...A.slice(8, 12)], [200, 200, 200, 255], 'tint: the mean to 200'); assert.equal(N[10], 90);
  done('pbrPack: rows, AO, roughness, the neutral mean');
}

// ------------------------------------------------------------------ the jobs on real threads
const used = webWorkers((url) => /\/load\.worker\.js/.test(url)), jobs = () => used.messages.splice(0).reduce((o, m) => { o[m.job] = (o[m.job] || 0) + 1; return o; }, {});
const make = async () => { const pool = workerPool(() => new Worker(new URL('../src/world/load.worker.js', import.meta.url)), 2, { ahead: true }); while (!pool.ready) await later(5); return pool; };
const same = (a, b, what) => { assert.equal(a.constructor, b.constructor, what); assert.equal(a.length, b.length, what); assert.ok(Buffer.from(a.buffer, a.byteOffset, a.byteLength).equals(Buffer.from(b.buffer, b.byteOffset, b.byteLength)), what); };
{
  const pool = await make();
  for (const name of Object.keys(PAINT)) same((await pool.run({ job: 'paint', name })).data, paint({ name }).data, name);
  await assert.rejects(pool.run({ job: 'nothing' }));
  done(`painted in a worker: ${Object.keys(PAINT).join(', ')}`);
}
{
  let seed = 5; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const merged = (tris, indexed) => { // a merged mesh: small quads all over, some flat, attributes of every width
    const V = indexed ? tris * 2 : tris * 3, g = new THREE.BufferGeometry(), P = new Float32Array(V * 3), C = new Uint8Array(V * 4), U = new Uint16Array(V * 2), I = [], K = new Uint8Array(tris);
    for (let v = 0; v < V; v += indexed ? 4 : 3) { const x = (rnd() - 0.5) * 3000, z = (rnd() - 0.5) * 2000, flat = rnd() < 0.05; for (let j = 0; j < (indexed ? 4 : 3); j++) { P.set(flat ? [x, 0, z] : [x + (j & 1) * 5, rnd() * 9, z + (j >> 1) * 7], 3 * (v + j)); C.set([v, j, 7, 255], 4 * (v + j)); U.set([v & 65535, j], 2 * (v + j)); } if (indexed) I.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); }
    for (let t = 0; t < tris; t++) K[t] = rnd() * 3;
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    if (indexed) g.setIndex(I);
    g.userData.triClass = K;
    return new THREE.Mesh(g, new THREE.MeshBasicMaterial());
  };
  const bands = { x: 100, z: -50, to: [[400, 160], [900, 320], [1e9, 640]] };
  for (const [what, indexed, o] of [['one size', true, { cell: 256 }], ['bands, sparse tiles together', true, { bands, minTris: 40 }], ['no index, sparse tiles by squares', false, { cell: 200, minTris: 30, restCell: 1000 }]]) {
    const mesh = merged(8000, indexed), twin = new THREE.Mesh(mesh.geometry.clone(), mesh.material), pool = await make(), split = await splitAhead(mesh, o, pool);
    pool.close();
    assert.equal(mesh.geometry.attributes.position.array.length, 0, 'its arrays went with the job');
    assert.ok(split && jobs().split === 1, 'split in the worker');
    const [a, b] = [chunkMesh(twin, { ...o, batch: true }), chunkMesh(mesh, { ...o, batch: true, split })];
    assert.ok(a.isTileBatch && a.instanceCount > 3, what);
    assert.equal(a.instanceCount, b.instanceCount, what);
    for (const k in a.geometry.attributes) same(a.geometry.attributes[k].array, b.geometry.attributes[k].array, `${what}: ${k}`);
    same(a.geometry.index.array, b.geometry.index.array, `${what}: index`);
    for (let i = 0; i < a.instanceCount; i++) {
      assert.deepEqual(a.getBoundingSphereAt(i, new THREE.Sphere()), b.getBoundingSphereAt(i, new THREE.Sphere()), what);
      assert.deepEqual(a.getGeometryRangeAt(i, {}), b.getGeometryRangeAt(i, {}), what);
      assert.deepEqual(a.tileProxy(i).userData, b.tileProxy(i).userData, what);
    }
  }
  assert.equal(splitAhead(merged(10, true), { cell: 256 }, null), null, 'no pool: null, chunkMesh splits it');
  done('a merged mesh split in a worker: the same tiles, indices, classes and bounds');
}

// ------------------------------------------------------------------ a whole small map, loaded with workers and without
{
  // (made with a renderer in name only, so that the map streams as on a page; no texture files)
  globalThis.fetch = async () => new Response(null, { status: 404 });
  THREE.ImageLoader.prototype.load = (url, ok, progress, no) => { setTimeout(() => no(new Error(url))); return {}; };
  const map = JSON.parse(fs.readFileSync(new URL('./fixtures/map-outline.json', import.meta.url), 'utf8'));
  map.uses = [{ k: 'works', p: [[-700, -300], [-450, -300], [-450, -120], [-700, -120]] }, { k: 'yard', p: [[-400, 100], [-200, 100], [-200, 420], [-400, 420]] }]; // (gravel, a yard's trees; the rest open is vacant)
  const load = async (o) => {
    const w = new MapWorld({ scene: new THREE.Scene(), renderer: {}, terrain: false, data: { map: structuredClone(map), farlandUrl: false }, traffic: false, physics: false, verge: true, edges: true, spawn: { at: { x: -420, z: -446 } }, streaming: { radius: 300, spawnRadius: 200 }, ...o });
    w.renderer = null;
    await w.load();
    return w;
  };
  const parts = (w) => { // every mesh in scene order, the verge's class and trees, each road tile
    const out = [];
    w.group.updateMatrixWorld(true);
    w.group.traverse((m) => {
      const g = m.geometry, a = g ? Object.keys(g.attributes).sort().map((k) => [k, g.attributes[k].array]) : [];
      if (g && g.index) a.push(['index', g.index.array]);
      if (m.isInstancedMesh) a.push(['instances', m.instanceMatrix.array]);
      out.push([m.name || m.type, m.visible, m.count, m.instanceCount, m.matrixWorld.elements.join(), a]);
    });
    out.push(['verge', ...['data', 'grav', 'rough'].map((k) => ['', [[k, w.verge[k]]]]).flat(), JSON.stringify(w.verge.plant)]);
    return out;
  };
  const equal = (a, b, what) => {
    assert.equal(a.length, b.length, what);
    a.forEach((x, i) => x.forEach((v, j) => {
      if (Array.isArray(v)) v.forEach(([k, arr], h) => { assert.equal(k, b[i][j][h][0]); same(arr, b[i][j][h][1], `${what}: ${x[0]} ${k}`); });
      else assert.equal(v, b[i][j], `${what}: ${x[0]}`);
    }));
  };
  const plain = await load({ loadWorkers: 0 });
  assert.deepEqual(jobs(), {}, 'loadWorkers 0: no worker');
  assert.ok(plain.verge.plant.length > 100 && plain.verge.grav.some(Boolean), 'the bare ground has something to tell');
  const want = parts(plain), threads = await load({}), did = jobs();
  assert.ok(did.paint === 3 && did.ground === 1 && did.pave > 0 && did.split > 0, `every kind of job ran (${JSON.stringify(did)})`);
  assert.equal(threads.net.paving.trimmed, plain.net.paving.trimmed, 'as many triangles cut');
  equal(want, parts(threads), 'with workers');
  // a worker that dies at its first road tile
  const Real = globalThis.Worker;
  globalThis.Worker = class extends Real { postMessage(m, t) { if (m.job === 'pave') { structuredClone(m, { transfer: t }); this.onerror({ message: 'gone' }); } else super.postMessage(m, t); } };
  equal(want, parts(await load({})), 'a worker gone half way');
  globalThis.Worker = class { constructor() { throw new Error('a policy'); } };
  equal(want, parts(await load({})), 'no worker may start');
  globalThis.Worker = Real;
  done(`a small map with workers (${JSON.stringify(did)}), with one that dies and with none: the same map`);
}
used.stop();
console.log(`\nall ${n} passed`);
process.exit(0);
