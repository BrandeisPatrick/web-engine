// The ground where the driver looks (docs/WORLD_STANDARD.md section 7), without a browser: a car park's layout on a
// plain lot (bay and aisle sizes, rows along the long side, every car facing its bay's head), then Atlanta and New York
// built as their demos build them: lots laid out with accessible bays and their hatched aisles, the walk mesh's
// attribute, the decals lifted with a polygon offset (rule 1.7), tree pits only in sidewalks, and the sidewalk drawn
// where the physics puts it: almost none of it stands at kerb height over a driveway the car drives at road height
// (before this check: Atlanta 11,514 m2, New York 1,333 m2); and the parked cars leave a lane to drive (standard 1 rule 8).
// Run: node --import ./test/helpers/dom-shim.mjs test/ground.mjs
import fs from 'node:fs';
import * as THREE from 'three';
import { MapWorld, layoutLot, RBIT, VEHICLE_SPECS } from '../src/world/index.js';
import { GROUND, PARK_CLEAR } from '../src/world/standard.js';

let failures = 0;
const check = (name, ok, got = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${got !== '' ? `  (${got})` : ''}`); };
const st = GROUND.stall, near = (a, b, e = 1e-3) => Math.abs(a - b) < e;

// ---- a 80 x 45 m lot turned 30 degrees
const c = Math.cos(0.52), s = Math.sin(0.52), rot = ([x, z]) => [x * c - z * s, x * s + z * c];
const ring = [[0, 0], [80, 0], [80, 45], [0, 45]].map(rot);
const L = layoutLot(ring, [], () => true);
check('a lot is laid out along its long side', L && near(Math.abs(L.u[0] * c + L.u[1] * s), 1), L && L.u.map((v) => v.toFixed(3)).join(','));
const M = 2 * st.d + st.aisle, rows = Math.floor(45 / M) * 2 + (45 % M >= st.d + st.aisle ? 1 : 0), n = Math.floor((80 - 2 * st.end) / st.w);
check('rows of bays on two-way aisles, cross aisles at the ends', L.stalls.length === rows * n, `${L.stalls.length} bays, ${rows} rows of ${n}`);
check('every bay lies in the lot', L.stalls.every((q) => q.ok));
const r0 = L.stalls.filter((q) => q.row === 0);
check('bays 2.7 m apart along a row', r0.every((q, i) => !i || near(Math.hypot(q.x - r0[i - 1].x, q.z - r0[i - 1].z), st.w)));
const head = (q) => [q.x - Math.sin(q.yaw) * st.d / 2, q.z - Math.cos(q.yaw) * st.d / 2];
const r1 = L.stalls.filter((q) => q.row === 1), h0 = head(r0[0]), h1 = head(r1[0]);
check('a module: two rows head to tail across one aisle', near(Math.hypot(h1[0] - h0[0], h1[1] - h0[1]), M, 0.01), Math.hypot(h1[0] - h0[0], h1[1] - h0[1]).toFixed(2));
check('a parked car faces its bay head', near(Math.hypot(...[0, 1].map((i) => head(r0[0])[i] - [r0[0].x, r0[0].z][i])), st.d / 2));
check('no rows in a lot too narrow for a row and its aisle', layoutLot([[0, 0], [25, 0], [25, 12], [0, 12]], [], () => true) === null);
check('no rows in a lot too short for four bays', layoutLot([[0, 0], [22, 0], [22, 20], [0, 20]], [], () => true) === null);

// ---- the two cities as their demos build them
for (const [city, walk] of [['atlanta', 'atlanta'], ['nyc', 'nyc']]) {
  const map = JSON.parse(fs.readFileSync(new URL(`../samples/public/${city}/map/city.json`, import.meta.url), 'utf8'));
  const world = new MapWorld({ scene: new THREE.Scene(), renderer: null, data: { map, farlandUrl: false }, terrain: false, traffic: false, streaming: false, physics: false, filler: false, spawn: city === 'nyc' ? { road: /^7th Avenue$/ } : undefined, ground: { walk, lawn: true, lots: true } });
  const log = console.log; console.log = console.info = console.warn = () => {};
  await world.load(() => {});
  console.log = log;
  const ok = world.lots.flatMap((l) => l.stalls.filter((q) => q.ok)), acc = ok.filter((q) => q.accessible);
  console.log(`-- ${city}: ${world.lots.length} of ${map.parking.length} car parks laid out, ${ok.length} bays, ${acc.length} accessible`);
  check(`${city}: car parks laid out in bays`, world.lots.length > 0 && ok.length > 0);
  check(`${city}: one accessible bay in 25 or more (at least one) in each lot of 10 bays`, world.lots.every((l) => { const k = l.stalls.filter((q) => q.ok); return k.length < 10 || k.filter((q) => q.accessible).length >= Math.max(1, Math.round(k.length / 25)); }));
  check(`${city}: each accessible bay has its hatched aisle beside it`, acc.every((q) => world.lots.some((l) => l.stalls.some((o) => o.aisle && o.row === q.row && o.k === q.k + 1 && Math.hypot(o.x - q.x, o.z - q.z) < st.w + 0.01))));
  const meshes = []; world.group.traverse((o) => { if (o.isMesh) meshes.push(o); });
  const walks = meshes.filter((o) => o.name === 'sidewalks'), decals = meshes.filter((o) => o.name === 'ground-decals');
  check(`${city}: the sidewalks carry the walk attribute`, walks.length > 0 && walks.every((o) => o.geometry.attributes.aWalk));
  check(`${city}: decals lifted with a polygon offset (rule 1.7)`, decals.length > 0 && decals.every((o) => o.material.polygonOffset && o.material.polygonOffsetFactor < 0));
  // up-facing walk surface: how much stands at kerb height over a driveway the physics drives at road height
  let top = 0, drive = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), nn = new THREE.Vector3();
  for (const o of walks) {
    const P = o.geometry.attributes.position, I = o.geometry.index; o.updateMatrixWorld(true);
    for (let t = 0; t < I.count; t += 3) {
      a.fromBufferAttribute(P, I.getX(t)).applyMatrix4(o.matrixWorld); b.fromBufferAttribute(P, I.getX(t + 1)).applyMatrix4(o.matrixWorld); d.fromBufferAttribute(P, I.getX(t + 2)).applyMatrix4(o.matrixWorld);
      nn.subVectors(b, a).cross(d.clone().sub(a)); const ar = nn.length() / 2;
      if (ar < 1e-4 || nn.y / (2 * ar) < 0.95) continue;
      top += ar;
      const x = (a.x + b.x + d.x) / 3, z = (a.z + b.z + d.z) / 3, y = (a.y + b.y + d.y) / 3;
      if (y > 0.14 && (world.raster.get(x, z) & (RBIT.ROAD | RBIT.SERVICE)) === RBIT.SERVICE && world.getGroundHeight(x, z) < 0.1) drive += ar;
    }
  }
  check(`${city}: sidewalk at kerb height over driveways at most 0.4 % of the walk`, drive <= 0.004 * top, `${Math.round(drive)} of ${Math.round(top)} m2`);
  // standard 1 rule 8: each parked car inside the parking lane of the nearest way, none on the left of a street with under PARK_CLEAR to drive
  const lineDist = (P, x, z) => Math.min(...P.slice(1).map(([bx, bz], k) => { const [ax, az] = P[k], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(ax + dx * t - x, az + dz * t - z); }));
  const PC = world.props.parked, lanes = world.net.list.filter((R) => R.st.parkW > 0 && !R.bridge && !R.filler);
  let parked = 0, outside = 0, left = 0, bulge = 0;
  const M = new THREE.Matrix4();
  for (let i = 0; i < PC.x.length; i++) {
    let best = null;
    const e = PC.mesh.getMatrixAt(PC.ids[i], M).elements, fl = Math.hypot(e[8], e[10]); // the car's axis: the way it parks on runs along it
    for (const R of lanes) for (let k = 0; k + 1 < R.pts.length; k++) {
      const [ax, az] = R.pts[k], dx = R.pts[k + 1][0] - ax, dz = R.pts[k + 1][1] - az, l = Math.hypot(dx, dz);
      const t = ((PC.x[i] - ax) * dx + (PC.z[i] - az) * dz) / (l * l), lat = ((PC.x[i] - ax) * dz - (PC.z[i] - az) * dx) / l;
      if (t >= 0 && t <= 1 && Math.abs(lat) <= R.st.hw && Math.abs(e[8] * dx + e[10] * dz) > 0.9 * fl * l && (!best || Math.abs(lat) < Math.abs(best.lat))) best = { R, lat, ax, az, dx, dz, l };
    }
    if (!best) continue;
    const { R, lat, ax, az, dx, dz, l } = best, w = VEHICLE_SPECS[PC.typeNames[PC.type[i]]].W / 2, st = R.st, lane = st.hw - st.parkW - 0.1;
    const latOf = (x, z) => ((x - ax) * dz - (z - az) * dx) / l;
    parked++;
    if (Math.abs(lat) - w < lane || Math.abs(lat) + w > st.hw + 0.1) outside++; // within 10 cm (where two ways meet)
    if (lat > 0 && st.lanes * st.laneW + st.sh[0] + st.sh[1] < PARK_CLEAR) left++; // lat > 0: left of the way's direction
    // its colliders too: AABB slices of a car at an angle to the axes that bulge past its side stand in the lane (West 39th Street)
    for (const b of world.colliders.query(PC.x[i], PC.z[i], 3)) {
      const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
      if (b.kind !== 4 || Math.abs(latOf(cx, cz) - lat) > 0.3 || Math.hypot(cx - PC.x[i], cz - PC.z[i]) > 2.5) continue; // a slice of this car
      if (Math.min(...[[b.minX, b.minZ], [b.maxX, b.minZ], [b.minX, b.maxZ], [b.maxX, b.maxZ]].map(([x, z]) => lineDist(R.pts, x, z))) < lane) bulge++; // from the way's line, bends included
    }
  }
  check(`${city}: parked cars and their colliders inside their parking lanes, none on the left of a one-lane street (standard 1 rule 8)`, parked > 0 && !outside && !left && !bulge, `${parked} cars, ${outside} outside, ${left} on the left, ${bulge} collider slices in the lane`);
}
console.log(failures ? `\n${failures} FAILED` : '\nall passed');
process.exit(failures ? 1 : 0);
