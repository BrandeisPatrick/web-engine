// The shortcuts of the load give what the plain way gives: bounds read off the position array (render/Bounds.js) against
// three.js, a batch's bounds (render/CulledBatch.js) too; SegmentHash.depthAt, someIn and along (and depthAt packed) against
// forEachNear; PagedRaster.square against cell, fillPolygon of many edges against each cell's own crossings;
// CutSurface.clear against inside; the road parts kept between tiles (RoadPaving.keepDrawn) against drawing them again;
// the verge texture's filter against a plain 3 x 3 one; the landmarks' claims against a search of every record; and the
// cars standing while the traffic worker still builds its sim (Traffic.js).
// Run: node --import ./test/helpers/dom-shim.mjs test/load-shortcuts.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { PagedRaster, SegmentHash } from '../src/physics/spatial.js';
import { computeBounds } from '../src/render/Bounds.js';
import '../src/render/CulledBatch.js';
import { CutSurface } from '../src/world/Terrain.js';
import { pointInRing } from '../src/world/geom.js';
import { MapWorld } from '../src/world/index.js';
import { claimLandmarks } from '../samples/shared/city-landmarks.js';
import { webWorkers } from './helpers/node-worker.mjs';

console.info = console.warn = () => {};
let seed = 3, n = 0;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), at = (a, b) => a + (b - a) * rnd();
const done = (what) => { n++; console.log(`PASS  ${what}`); };

// ------------------------------------------------------------------ bounds
{
  const geo = (P, size = 3) => new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(P, size));
  const box = new THREE.BoxGeometry(1, 2, 3); box.morphAttributes.position = [box.attributes.position.clone().applyMatrix4(new THREE.Matrix4().makeTranslation(4, 0, 0))];
  const cases = [new THREE.TorusKnotGeometry(3, 1), geo(Float32Array.from({ length: 3000 }, () => at(-4000, 900))), geo(new Float32Array([5, -1, 2])), geo(new Float32Array(0)), geo(Float64Array.from({ length: 30 }, () => rnd())), box];
  for (const g of cases) {
    const three = g.clone(); three.computeBoundingBox(); three.computeBoundingSphere(); computeBounds(g);
    assert.deepEqual(g.boundingBox, three.boundingBox); assert.deepEqual(g.boundingSphere, three.boundingSphere);
  }
  const said = console.error; let says = 0; console.error = () => says++; // (three says so when a position is not a number)
  const bad = geo(new Float32Array([0, 0, 0, NaN, 1, 1])); computeBounds(bad); console.error = said;
  assert.ok(says > 0 && Number.isNaN(bad.boundingSphere.radius));
  done('computeBounds: three\'s boxes and spheres, to the bit');
  for (const flat of [false, true]) {
    const shapes = [new THREE.SphereGeometry(3, 20, 11), new THREE.BoxGeometry(1, 2, 3).translate(1e4, 3, -9e3), new THREE.TorusGeometry(2, 1).rotateX(0.7).scale(3, 0.01, 7)].map((g) => (flat ? g.toNonIndexed() : g));
    const B = new THREE.BatchedMesh(4, 20000, 40000), box = new THREE.Box3(), ball = new THREE.Sphere(); for (const g of shapes) B.addGeometry(g);
    shapes.forEach((g, i) => { g.computeBoundingBox(); g.computeBoundingSphere(); assert.deepEqual(B.getBoundingBoxAt(i, box), g.boundingBox); assert.deepEqual(B.getBoundingSphereAt(i, ball), g.boundingSphere); });
    assert.equal(B.getBoundingBoxAt(9, box), null);
  }
  done('a batch\'s bounds: each geometry\'s own');
}

// ------------------------------------------------------------------ the segment hash's short questions
{
  const H = new SegmentHash(32), add = (k) => { for (let i = 0; i < k; i++) { const ax = at(-500, 500), az = at(-500, 500); H.add({ ax, az, bx: ax + at(-80, 80), bz: az + at(-80, 80), hw: at(1, 14), id: i, ...(rnd() < 0.3 ? { ext: at(0, 6) } : {}) }); } };
  const check = (Q, e = 1e-9) => { // (e: packed, a segment is on a grid of 1/65536 m)
    let inside = 0, some = 0;
    for (let q = 0; q < 4000; q++) {
      const x = at(-560, 560), z = at(-560, 560), pad = rnd() < 0.5 ? 0 : at(0, 20);
      let best = -Infinity; H.forEachNear(x, z, pad, (sg, t, lat) => { best = Math.max(best, sg.hw - Math.abs(lat)); });
      const d = Q.depthAt(x, z, pad);
      if (best >= 0) { inside++; assert.ok(d >= 0 && d <= best + e); } else if (best === -Infinity) assert.equal(d, -Infinity); else assert.ok(Math.abs(d - best) < e);
    }
    assert.ok(inside > 200);
    for (const [x, z] of [[NaN, 0], [0, Infinity]]) assert.equal(Q.depthAt(x, z, 1), -Infinity);
    for (let q = 0; q < 500; q++) {
      const x0 = at(-560, 560), z0 = at(-560, 560), x1 = x0 + at(0, 30), z1 = z0 + at(0, 30), want = Math.floor(at(0, 3));
      let near = false; for (let k = 0; k < 40; k++) H.forEachNear(at(x0, x1), at(z0, z1), 2, (sg) => { if (sg.id % 3 === want) near = true; });
      if (near) { some++; assert.ok(H.someIn(x0, z0, x1, z1, 2, (sg) => sg.id % 3 === want), 'every segment near a point of the box is asked'); }
      assert.equal(H.someIn(x0, z0, x1, z1, 2, () => false), false);
    }
    assert.ok(some > 50);
  };
  add(300); check(H);
  for (let q = 0; q < 200; q++) { // a run of points in a box
    const x0 = at(-500, 500), z0 = at(-500, 500), x1 = x0 + at(0, 60), z1 = z0 + at(0, 60), keep = (sg) => sg.id % 4 !== 1, near = H.along(x0, z0, x1, z1, keep);
    for (let k = 0; k <= 12; k++) {
      const x = x0 + ((x1 - x0) * k) / 12, z = z0 + ((z1 - z0) * k) / 12, a = [], b = [];
      H.forEachNear(x, z, 0, (sg, ...v) => { if (keep(sg)) a.push([sg.id, ...v]); }); near(x, z, (sg, ...v) => b.push([sg.id, ...v])); assert.deepEqual(b, a);
    }
  }
  // a segment added to the cell read last is seen by the next question
  const near = (x, z) => { let k = 0; H.forEachNear(x, z, 0, () => k++); return k; }, k0 = near(3000, 3000);
  H.add({ ax: 2990, az: 3000, bx: 3010, bz: 3000, hw: 4 }); assert.equal(near(3000, 3000), k0 + 1); assert.equal(H.depthAt(3000, 3001, 0), 3);
  add(100); check(H.pack(), 1e-3);
  done('SegmentHash.depthAt (packed too), someIn and along: what forEachNear finds; a segment added after a question is found');
}

// ------------------------------------------------------------------ four cells at once
{
  const Q = new PagedRaster(-70, 30, 930, 830, 1, { pi: -70, pk: 30, page: 100, keep: (x0) => x0 < 600 }), out = new Float64Array(4), N = -7;
  for (let i = 0; i < 20000; i++) Q.set(Math.floor(at(0, 1000)), Math.floor(at(0, 800)), Math.floor(at(1, 255)));
  Q.pack(0, 100, 150);
  let across = 0;
  for (let q = 0; q < 20000; q++) {
    const i = Math.floor(at(0, 999)), k = Math.floor(at(0, 799));
    if ((i - 69) % 100 === 0) across++;
    assert.deepEqual([...Q.square(i, k, out, N)], [Q.cell(i, k, N), Q.cell(i + 1, k, N), Q.cell(i, k + 1, N), Q.cell(i + 1, k + 1, N)]);
  }
  assert.ok(across > 50);
  done('PagedRaster.square: cell() four times, across pages, packed ones and none');
}

// ------------------------------------------------------------------ polygons of few and of many edges
{
  let inside = 0;
  for (let q = 0; q < 40; q++) {
    const res = [0.5, 1, 2][q % 3], R = new PagedRaster(-60, -50, 60, 50, res, { page: 32 });
    const ring = (m, r) => Array.from({ length: m }, (_, i) => { const a = (i / m) * 2 * Math.PI, s = r * at(0.4, 1.4), p = [Math.cos(a) * s, Math.sin(a) * s]; return rnd() < 0.3 ? p.map(Math.round) : p; });
    const rings = [ring(q % 2 ? 5 : 150, 50), ring(q % 2 ? 4 : 40, 12)]; R.fillPolygon(rings, 1, 'or', true);
    for (let k = 0; k < R.h; k++) {
      const z = R.minZ + (k + 0.5) * res, xs = []; // the row's crossings, of every edge
      for (const r of rings) r.forEach(([ax, az], i) => { const [bx, bz] = r[(i + r.length - 1) % r.length]; if (az > z !== bz > z) xs.push(ax + ((z - az) / (bz - az)) * (bx - ax)); });
      for (let i = 0; i < R.w; i++) {
        const x = R.minX + (i + 0.5) * res; if (xs.some((v) => Math.abs(v - x) < 1e-6)) continue; // (an edge through the cell's centre)
        const is = xs.filter((v) => v < x).length % 2; inside += is; assert.equal(R.cell(i, k, 0), is, `${q}: ${i},${k}`);
      }
    }
  }
  assert.ok(inside > 20000);
  done('PagedRaster.fillPolygon: the cells whose centres lie inside, few edges or many');
}

// ------------------------------------------------------------------ a cutting's outline by its squares
{
  // the outline as bands of z: a slanting strip 20 m wide, in two arms from z = 200 on
  const z = [0, 200, 500], xa = [100, 120, 160, 180, 300, 320], xb = [160, 180, 40, 60, 380, 400];
  const S = new CutSurface({ z, xa, xb, at: [0, 2, 6], level: { x0: 0, z0: 0, cell: 5, nx: 2, nz: 2, h: new PagedRaster(0, 0, 10, 10, 5, { type: Float32Array }) } }, () => 0);
  let clear = 0, open = 0;
  for (let q = 0; q < 3000; q++) {
    const x0 = at(-200, 600), z0 = at(-200, 700), x1 = x0 + at(0, 90), z1 = z0 + at(0, 90), is = S.clear(x0, z0, x1, z1);
    let any = false; for (let k = 0; k < 60 && !any; k++) any = S.inside(at(x0, x1), at(z0, z1));
    if (is) { clear++; assert.ok(!any, `clear, with something inside at ${x0},${z0}`); } else if (any) open++;
  }
  assert.ok(clear > 500 && open > 100, `${clear} clear, ${open} not`);
  done(`CutSurface.clear: nothing of a clear box lies inside (${clear} boxes)`);
}

// ------------------------------------------------------------------ the road tiles and the verge of a small map
{
  const map = JSON.parse(fs.readFileSync(new URL('./fixtures/map-outline.json', import.meta.url), 'utf8'));
  map.uses = [{ k: 'works', p: [[-700, -300], [-450, -300], [-450, -120], [-700, -120]] }, { k: 'yard', p: [[-400, 100], [-200, 100], [-200, 420], [-400, 420]] }]; // (gravel, a yard's trees; the rest open is vacant)
  const w = new MapWorld({ scene: new THREE.Scene(), renderer: null, terrain: false, data: { map, farlandUrl: false }, traffic: false, streaming: false, physics: false, verge: true, spawn: { at: { x: -420, z: -446 } } });
  await w.load();
  const V = w.net.paving, k = 4, size = k * V.cell, tiles = [...new Set(V.cellList().map(([i, j]) => `${Math.floor(i / k)},${Math.floor(j / k)}`))].map((t) => t.split(',').map(Number));
  const draw = () => tiles.map(([i, j]) => { const B = V.drain(i * size, j * size, (i + 1) * size, (j + 1) * size); return B && [B.n, B.idx, ...B.attrs.map(([a]) => B[a])]; });
  const plain = draw(); V.keepDrawn(k); const kept = draw(); assert.ok(V._drawn.of.size > 0, 'some parts lie in several tiles'); V.keepDrawn(0); assert.equal(V._drawn, null);
  assert.ok(tiles.length > 3 && plain.some(Boolean)); assert.deepEqual(kept, plain);
  done(`RoadPaving.keepDrawn: ${tiles.length} tiles, the same triangles as drawn anew`);

  const { texture, nx, nz } = w.verge, px = texture.image.data;
  ['data', 'grav', 'rough'].forEach((name, ch) => {
    const A = w.verge[name]; let some = 0;
    for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
      let sum = 0, of = 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const i = x + dx, j = z + dz, by = (2 - Math.abs(dx)) * (2 - Math.abs(dz)); if (i < 0 || j < 0 || i >= nx || j >= nz) continue; sum += by * A[j * nx + i]; of += by; }
      const v = px[4 * (z * nx + x) + ch]; if (v) some++;
      if (v !== Math.round(sum / of)) assert.fail(`${name} at ${x},${z}: ${v}, not ${sum / of}`);
    }
    assert.ok(some, name);
  });
  done(`the verge's texture: a 1-2-1 filter of its planes (${nx} x ${nz})`);
}

// ------------------------------------------------------------------ the landmarks' claims
{
  const square = (x, z, d) => [[x, z], [x + d, z], [x + d, z + d], [x, z + d]], centre = (p) => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
  const buildings = Array.from({ length: 900 }, (_, i) => ({ p: square(at(-900, 900), at(-900, 900), at(5, 160)), h: 20, n: i % 9 ? undefined : `Tower ${i % 5}` }));
  buildings.push({ p: [[0, 0], [1, 1]] }, null);
  const manifest = { landmarks: Object.fromEntries([0, 1, 2, 3, 4].map((i) => [`l${i}`, { origin: [at(-400, 400), at(-400, 400)], footprint_radius: 400, replaces: { name: i % 2 ? `Tower ${i}` : [`Tower ${i}`, 'None'] }, ...(i === 2 && { site: { ring: square(-300, -300, 500), solid: [{ p: square(0, 0, 9), h: 5 }] } }) }])) };
  const want = structuredClone(buildings), B = want.filter((b) => b && b.p.length > 2); // every record against every ring
  for (const [id, L] of Object.entries(manifest.landmarks)) {
    const own = B.filter((b) => [].concat(L.replaces.name).includes(b.n) && Math.hypot(centre(b.p)[0] - L.origin[0], centre(b.p)[1] - L.origin[1]) <= L.footprint_radius), rings = own.map((o) => o.p).concat(L.site ? [L.site.ring] : []);
    for (const b of B) if (!b._lm && (own.includes(b) || rings.some((p) => pointInRing(...centre(b.p), p)))) b._lm = id;
  }
  const counts = claimLandmarks({ buildings }, manifest);
  assert.deepEqual(buildings.slice(0, want.length).map((b) => b && b._lm), want.map((b) => b && b._lm));
  for (const id in counts) assert.equal(counts[id], B.filter((b) => b._lm === id).length);
  assert.ok(Object.values(counts).every(Boolean), JSON.stringify(counts)); assert.equal(buildings.length, want.length + 1, 'the site\'s own building');
  done(`claimLandmarks: ${JSON.stringify(counts)}`);
}

// ------------------------------------------------------------------ the traffic while its worker still builds the sim
{
  const used = webWorkers((url) => /traffic\.worker/.test(url));
  const w = new MapWorld({ scene: new THREE.Scene(), renderer: null, forceProcedural: true, streaming: false, physics: false, traffic: { count: 40, worker: true } });
  await w.load();
  const T = w.traffic, where = () => Array.from(T.pp), before = where();
  assert.ok(T.worker && !T.snap && T.mode === 'main', 'the load does not wait for the worker');
  T.trimWorkerGraph(); assert.ok(!T._deferred, 'its graph stays until the worker has built its own');
  for (let i = 0; i < 5; i++) T.update(0.1, new THREE.Vector3());
  assert.deepEqual(where(), before, 'the cars stand where the sim starts them');
  await T.ready;
  assert.equal(T.mode, 'worker'); assert.ok(T.stats.worker.poseDiff < 1e-3); assert.ok(T._deferred, 'the graph let go then');
  await new Promise((r) => setTimeout(r)); assert.equal(w.stats.trafficSim, 'worker');
  for (let i = 0; i < 40 && T.perf.snapshots < 5; i++) { T.update(0.1, new THREE.Vector3()); await new Promise((r) => setTimeout(r, 20)); }
  T.update(0.1, new THREE.Vector3());
  assert.notDeepEqual(where(), before, 'and then they drive');
  T.dispose(); used.stop();
  done('Traffic: the cars stand until the worker is ready, then drive; a trim asked for meanwhile comes after');
}
console.log(`\nall ${n} passed`);
process.exit(0);
