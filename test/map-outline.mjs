// A map that is not a square (city.json v2, MapData.js): the paged raster (physics/spatial.js PagedRaster) holds the
// same cells as Raster and allocates only the pages near the outline; the charted area (MapData Charted: has, edge,
// touches, walls); prepareMapData's v2 fields and a v1 map charted over its bounds; test/fixtures/map-outline.json
// built headless (pages, isCharted, the starts, the minimap's outline) and a car driven into its edge wall (straight,
// into the reflex corner, a glance). Run: node --import ./test/helpers/dom-shim.mjs test/map-outline.mjs
import fs from 'node:fs';
import * as THREE from 'three';
import { Raster, PagedRaster, VehicleController, ROAD_CAR_SPEC } from '../src/physics/index.js';
import { MapWorld, prepareMapData, outerBake, signedArea } from '../src/world/index.js';
import { BuildingHeights } from '../src/world/Buildings.js';

let failures = 0;
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail !== '' ? `  (${detail})` : ''}`); };
const fixture = () => JSON.parse(fs.readFileSync(new URL('./fixtures/map-outline.json', import.meta.url), 'utf8'));

// ---- the paged raster: Raster's cells, page by page (random polygons, every fill mode, a box not on whole metres)
{
  let seed = 7, bad = 0, n = 0, packs = 0, open = 0;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
  for (let t = 0; t < 12; t++) {
    const minX = -1460.5 + rnd() * 30, minZ = -900 + rnd() * 30, maxX = minX + 300 + rnd() * 1200, maxZ = minZ + 300 + rnd() * 900;
    const A = new Raster(minX, minZ, maxX, maxZ, 1), B = new PagedRaster(minX, minZ, maxX, maxZ, 1, { pi: Math.round(minX), pk: Math.round(minZ), page: t % 2 ? 512 : 100 });
    A.data.fill(64); B.fill(64);
    for (let p = 0; p < 40; p++) {
      const cx = minX + rnd() * (maxX - minX), cz = minZ + rnd() * (maxZ - minZ), r = 5 + rnd() * 300, k = 3 + Math.floor(rnd() * 6), ring = [];
      for (let j = 0; j < k; j++) { const a = (j / k) * 6.283 + rnd() * 0.5, rr = r * (0.4 + rnd()); ring.push([cx + Math.cos(a) * rr, cz + Math.sin(a) * rr]); }
      const bits = 1 << Math.floor(rnd() * 7), mode = ['or', 'clear', 'max', 'set'][Math.floor(rnd() * 4)];
      A.fillPolygon([ring], bits, mode); B.fillPolygon([ring], bits, mode);
    }
    if (t % 3 === 1) { const x = minX + rnd() * (maxX - minX), z = minZ + rnd() * (maxZ - minZ); packs += B.pack(x, z, 150); open += B.pages.filter(Boolean).length; } // the far pages packed, opened again as they are read below
    const line = new Uint8Array(A.w);
    for (let k = 0; k < A.h; k++) { B.row(k, line); for (let i = 0; i < A.w; i++) { n++; if (A.data[k * A.w + i] !== B.cell(i, k) || line[i] !== B.cell(i, k)) bad++; } }
    for (let q = 0; q < 1000; q++) {
      const x = minX - 5 + rnd() * (maxX - minX + 10), z = minZ - 5 + rnd() * (maxZ - minZ + 10), i = A.idx(x, z);
      if (A.get(x, z) !== B.get(x, z) || (i < 0 ? -1 : A.data[i]) !== B.at(x, z) || A.any(x, z, 3, 5) !== B.any(x, z, 3, 5)) bad++;
    }
  }
  check('PagedRaster: the same cells, rows and reads as Raster (12 boxes, 480 polygons, every fill mode, four with their far pages packed)', bad === 0 && packs > 0, `${bad} of ${n} cells and 12000 reads differ, ${packs} pages packed, ${open} left open`);
  const Q = new PagedRaster(0, 0, 2048, 2048, 1);
  Q.fillPolygon([[[100, 100], [1900, 300], [1000, 1900]]], 5);
  const raw = Q.bytes, sum = (R) => { let v = 0; for (let k = 0; k < R.h; k += 7) for (let i = 0; i < R.w; i += 3) v += R.cell(i, k) * ((i + k) % 13); return v; }, s0 = sum(Q);
  const [spawnPage, borrowed, owned] = Q.pages;
  const one = Q.pack(0, 0, 100, 1), all = one + Q.pack(0, 0, 100, Infinity, { release: true }), small = Q.bytes;
  check('PagedRaster.pack: a normal pack preserves borrowed views, trim releases only retired pages',
    spawnPage.byteLength === 512 * 512 && borrowed.byteLength === spawnPage.byteLength &&
    owned.byteLength === (ArrayBuffer.prototype.transfer ? 0 : spawnPage.byteLength));
  Q.set(2000, 2000, 9); // a write opens its page
  check('PagedRaster.pack: the far pages packed (one at a time with max), the same cells read, a write reopens its page', one === 1 && all === 15 && small < raw / 10 && Q.pages.filter(Boolean).length === 2 && Q.cell(2000, 2000) === 9 && (Q.set(2000, 2000, 0), sum(Q) === s0),
    `${one} + ${all - one} pages packed, ${raw} -> ${small} bytes`);
  const P = new PagedRaster(0, 0, 2048, 2048, 1, { keep: (x0, z0) => x0 < 512 && z0 < 512 });
  P.fillPolygon([[[-10, -10], [2100, -10], [2100, 2100], [-10, 2100]]], 3);
  check('PagedRaster: only the kept pages are allocated', P.pages.filter(Boolean).length === 1 && P.bytes === 512 * 512, `${P.pages.filter(Boolean).length} of ${P.pages.length} pages`);
  check('PagedRaster: an unallocated page reads 0 (get, row) and -1 (at), and drops writes', P.get(100, 100) === 3 && P.get(1000, 1000) === 0 && P.at(1000, 1000) === -1 && P.at(-5, 5) === -1 && !P.any(1000, 1000, 5, 3) && P.has(3) && P.row(100, new Uint8Array(2048).fill(9)).every((v, i) => v === (i < 512 ? 3 : 0)));
}

// Sparse building heights must give the dense raster's exact shadow samples,
// including a courtyard, overlaps and the unallocated gap between districts.
{
  const square = (x, z, d) => [[x,z],[x+d,z],[x+d,z+d],[x,z+d]];
  const fps = [
    { outer: square(0,0,94), holes: [square(40,40,30)], h: 4.6, mh: 0, base: 2.3 },
    { outer: square(75,50,18), holes: [], h: 12, mh: 0, base: -1.5 },
    { outer: square(1900,1400,20), holes: [], h: 3, mh: 0, base: -3.1 },
  ];
  const sparse = new BuildingHeights(fps), ref = new Raster(-2,-2,1922,1422,2);
  ref.data = new Int16Array(ref.data.length).fill(-32768);
  for (const f of fps) ref.fillPolygon([f.outer, ...f.holes], Math.round((f.h + f.base) * 10), 'max');
  let bad = 0;
  for (let k = 0; k < ref.data.length; k++) {
    const t = sparse.top((k % ref.w) * 2 - 1, Math.floor(k / ref.w) * 2 - 1);
    if (t !== (ref.data[k] === -32768 ? -Infinity : ref.data[k] / 10)) bad++;
  }
  check('Sparse building tops match the dense height field', !bad && sparse.R.bytes < ref.data.byteLength / 10);
}

// An outer corridor can loop back around unmapped ground. Both orientations of
// the inner ring give a fence inside the driveable land, facing away from the gap.
for (const reverse of [false, true]) {
  const hole = [[40, 40], [80, 40], [80, 80], [40, 80]];
  const d = { roads: [], bounds: { minX: 0, minZ: 0, maxX: 120, maxZ: 120 },
    charted: [[[0, 0], [120, 0], [120, 120], [0, 120]]], chartHoles: [reverse ? hole.reverse() : hole] };
  const c = prepareMapData(d, { at: { x: 10, z: 20 } }).charted;
  check('loop: gap moves with the spawn', !c.has(50, 40) && c.has(20, 40) && c.edge(20, 40) === 10);
  check('loop: a page entirely in a gap is skipped', !c.touches(34, 25, 60, 45) && c.touches(25, 25, 34, 35));
  check('loop: the wall faces the road on the left of the gap', c.walls(6).some(b =>
    Math.abs(b[0] - 24) < 1 && b[4] <= 40 && b[5] >= 40 && b[6] < -0.99));
}

// ---- prepareMapData: the v2 fields in the world frame; a v1 map is charted over its bounds
{
  const d = fixture(), r = prepareMapData(d, { at: { x: -420, z: -446 } }), C = r.charted;
  check('v2: the outline, ends and starts shifted to the world frame (spawn the origin)', d.starts[0].p[0] === 0 && d.starts[0].p[1] === 0 && d.ends[0].p[0] === 1220 && C.rings[0][0][0] === -380);
  check('v2: parts, ground and the outer box read', r.parts.length === 3 && r.ground === 'land' && r.outerBox.minX === -580 && r.outerBox.maxZ === 1446);
  check('the outline is counter-clockwise in x/z (signedArea > 0)', signedArea(fixture().charted[0]) > 0);
  // in the world frame: the L's missing corner is x > 320, z > 346
  const has = [C.has(0, 0), C.has(-300, 1000), C.has(1000, 0), !C.has(1000, 1000), !C.has(-500, 0), !C.has(400, 400)];
  check('v2: isCharted inside both arms, not in the missing corner or outside', has.every(Boolean), JSON.stringify(has));
  check('v2: the distance to the outline', Math.abs(C.edge(0, 0) - 354) < 1e-9 && Math.abs(C.edge(500, 500) - 154) < 1e-9 && C.edge(0, 0, 50) === 50, C.edge(0, 0).toFixed(2));
  check('v2: touches a box near the outline, not one past it', C.touches(1210, 0, 1300, 10) && !C.touches(1240, 0, 1300, 10) && C.touches(-300, -300, -200, -200) && !C.touches(500, 500, 900, 900));
  const W = C.walls(6), bad = W.filter((b) => { const x = (b[0] + b[2]) / 2, z = (b[4] + b[5]) / 2; const e = C.edge(x, z); return !C.has(x, z) || e < 5.2 || e > 8.6 || b[1] !== -20 || b[3] !== 40; /* 8.3 m at the reflex corner */ });
  const inward = W.every((b) => C.has((b[0] + b[2]) / 2 + b[6] * 20, (b[4] + b[5]) / 2 + b[7] * 20));
  // every point of the inset outline is behind a box: walk the L 6 m in and look for a box over each step
  let gaps = 0;
  const inset = [[-374, -348], [1214, -348], [1214, 340], [314, 340], [314, 1240], [-374, 1240]];
  for (let i = 0; i < inset.length; i++) {
    const a = inset[i], b = inset[(i + 1) % inset.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let s = 0; s <= L; s += 0.5) {
      const x = a[0] + ((b[0] - a[0]) * s) / L, z = a[1] + ((b[1] - a[1]) * s) / L;
      if (!W.some((q) => x >= q[0] - 0.35 && x <= q[2] + 0.35 && z >= q[4] - 0.35 && z <= q[5] + 0.35)) gaps++;
    }
  }
  check('v2: the edge wall runs 6 m inside the outline, every box inside it, faces inward', W.length > 2000 && !bad.length && inward, `${W.length} boxes, ${bad.length} off`);
  check('v2: the edge wall has no gap along the inset outline (reflex corner included)', gaps === 0, `${gaps} points uncovered`);
  const v1 = { bounds: { minX: -1400, maxX: 1400, minZ: -1400, maxZ: 1400 }, outer: 9000, roads: [{ p: [[-500, 0], [500, 0]], c: 'primary', l: 4 }] };
  const r1 = prepareMapData(v1, { at: { x: 0, z: 0 } });
  check('v1: charted over the bounds box, no charted field written', !('charted' in v1) && r1.charted.rings.length === 1 && r1.charted.has(1399, -1399) && !r1.charted.has(1401, 0) && r1.ground === 'land' && r1.starts.length === 0);
  check('outer: a number is a centred square, a box is itself', JSON.stringify(outerBake({ outer: 5000 })) === JSON.stringify({ minX: -2500, maxX: 2500, minZ: -2500, maxZ: 2500 }) && outerBake({ outer: { minX: 1, maxX: 2, minZ: 3, maxZ: 4 } }).maxZ === 4 && outerBake({}).maxX === 4500);
}

// ---- the fixture built headless: pages only near the outline, the ground query, the minimap's outline
{
  const log = console.log;
  for (const k of ['info', 'log']) console[k] = () => {};
  const world = new MapWorld({ scene: new THREE.Scene(), renderer: null, terrain: false, data: { map: fixture(), farlandUrl: false }, traffic: false, streaming: false, physics: true, spawn: { at: { x: -420, z: -446 } } });
  await world.load(() => {});
  console.log = log;
  const R = world.raster, alloc = R.pages.filter(Boolean).length;
  log(`fixture raster: ${R.w} x ${R.h} cells, ${alloc} of ${R.pages.length} pages, ${(R.bytes / 1e6).toFixed(2)} MB (dense ${(R.w * R.h / 1e6).toFixed(2)} MB)`);
  check('fixture: the pages in the missing corner are not allocated', alloc === 12 && R.pages.length === 16, `${alloc} of ${R.pages.length}`);
  check('fixture: road cells on the paged raster', (R.get(0, -4) & 1) !== 0 && R.get(800, 800) === 0, R.get(0, -4));
  check('fixture: isCharted, isLand everywhere (inland), the starts in the world frame', world.isCharted(0, 0) && !world.isCharted(800, 800) && world.isLand(800, 800) && world.starts[1].p[0] === -34 && world.ground === 'land');
  const mm = world.getMinimapData();
  check('fixture: the minimap data carry the outline', mm.charted && mm.charted[0].length === 6 && mm.roads.length >= 4);
  // the edge wall as the city kit adds it, and a car sent into it (bake frame starts: o is the world offset)
  const phys = world.physics, C = world.charted, o = world.offset;
  for (const b of C.walls(6)) phys.grid.add(b[0], b[1], b[2], b[3], b[4], b[5], 'edge', b[6], b[7]);
  const drives = [['east down Long Avenue', 740, -446, 1, 0, 30], ['into the reflex corner', -170, -170, 1, 1, 40], ['a glance along the north edge', -600, -786, 1, -0.18, 20]].map(([name, bx, bz, dx, dz, v]) => {
    const L = Math.hypot(dx, dz), car = new VehicleController(ROAD_CAR_SPEC);
    car.reset(new THREE.Vector3(bx - o.x, 0.5, bz - o.z), Math.atan2(-dx, -dz), phys);
    car.velocity.set((dx / L) * v, 0, (dz / L) * v);
    let near = Infinity, hit = 0;
    for (let t = 0; t < 3; t += 1 / 120) {
      car.step(1 / 120, { throttle: 0, brake: 0, steer: 0, handbrake: false }, phys);
      hit = Math.max(hit, car.impact);
      near = Math.min(near, C.has(car.position.x, car.position.z) ? C.edge(car.position.x, car.position.z) : -1);
    }
    return { name, near, hit };
  });
  // with land rings (a coastal v2 map): the filler ring is a band round the outline, not a disc round its box
  const coast = fixture();
  coast.land = [{ p: [[-3000, -3000], [3000, -3000], [3000, 3000], [-3000, 3000]] }];
  coast.ground = 'water';
  const w2 = new MapWorld({ scene: new THREE.Scene(), renderer: null, terrain: false, data: { map: coast, farlandUrl: false }, traffic: false, streaming: false, physics: false, spawn: { at: { x: -420, z: -446 } } });
  for (const k of ['info', 'log']) console[k] = () => {};
  await w2.load(() => {});
  console.log = log;
  const lots = w2.data.buildings.filter((b) => b.lod).map((b) => [b.p.reduce((a, q) => a + q[0] / 4, 0), b.p.reduce((a, q) => a + q[1] / 4, 0)]);
  const far = lots.map(([x, z]) => (w2.charted.has(x, z) ? -1 : w2.charted.edge(x, z)));
  check('v2 with land rings: the filler lots lie in a band round the outline (25 to 1000 m out, the missing corner too)', lots.length > 100 && Math.min(...far) > 25 && Math.max(...far) < 1100 && lots.some(([x, z]) => x > 400 && z > 400 && x < 1200 && z < 1200), `${lots.length} lots, ${Math.min(...far).toFixed(0)} to ${Math.max(...far).toFixed(0)} m out`);
  check('fixture: a car sent into the edge wall stays inside it (30 m/s straight, 40 m/s at the reflex corner, a 20 m/s glance)', drives.every((d) => d.near > 5 && d.hit > 0), drives.map((d) => `${d.name}: ${d.near.toFixed(2)} m from the outline at the closest, hit ${d.hit.toFixed(1)}`).join('; '));
}

if (failures) { process.stdout.write(`${failures} failed\n`); process.exit(1); }
