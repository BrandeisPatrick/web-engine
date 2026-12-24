// The combined Atlanta driven for real, without a browser: the world as the game builds it on its hills, a road car on
// its physics, along the game's own route guide from Downtown to places at every edge of the map (or --to=a,b from
// --from=id). A route fails on a fall under the ground, a hit that stops the car, a way that leaves the road, or no
// arrival. A long check, beside test/atlanta-world.mjs; not in npm test.
//   node test/atlanta-drives.mjs [--from=downtown] [--to=emory,hapeville] [--city]   (--city: no freeways)
import './helpers/dom-shim.mjs';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { MapWorld, roadStyle } from '../src/world/index.js';
import { VehicleController, ROAD_CAR_SPEC } from '../src/physics/VehicleController.js';
import { decodeTerrain } from '../src/world/terrain-codec.js';
import { prepareAtlanta, ATL_ROADS } from '../samples/atlanta-drive/dress.js';
import { addCorridors } from '../samples/atlanta-drive/metro/index.js';
import { wayfinding } from '../samples/atlanta-drive/metro/places.js';
import { roadsideStores } from '../samples/atlanta-drive/metro/stores.js';
import { RouteGuide, findPlace } from '../samples/atlanta-drive/metro/routes.js';
import { readMetro } from '../samples/atlanta-drive/tools/maps.mjs';

for (const k of ['info', 'warn']) console[k] = () => {};
const args = Object.fromEntries(process.argv.slice(2).map(a => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? true]));
const file = name => readFileSync(new URL('../samples/public/atlanta/map/' + name, import.meta.url));
const metro = readMetro();
const map = prepareAtlanta(addCorridors(JSON.parse(file('city.json')), metro, wayfinding(metro, true), null, roadsideStores(JSON.parse(file('sites.json')).sites, true)));
const places = map.starts.map(s => ({ ...s, p: [...s.p] })), roads = structuredClone(map.roads);
const world = new MapWorld({ scene: new THREE.Scene(), renderer: null, physics: true, traffic: false, streaming: false,
  data: { map, farlandUrl: false, terrain: decodeTerrain(gunzipSync(file('terrain.bin.gz'))) }, terrain: { paged: true }, roads: ATL_ROADS, verge: true, ground: { walk: 'atlanta', lawn: true, lots: true }, edges: { inset: 6 } });
await world.load();
const { offset } = world, physics = world.physics || world.createPhysics();
console.log('world ready,', roads.length, 'roads,', world.stats.colliders, 'colliders');

// The guide's way as points in the driver's lane: right of the centre line where both directions share it.
const styles = new Map();
for (const r of roads) for (let i = 1; i < r.p.length; i++) styles.set(r.p[i - 1].join() + '>' + r.p[i].join(), r);
const guide = new RouteGuide(roads);
function way(from, to) {
  guide.select(to, !!args.city);
  const r = guide.from(...from.p, from.h);
  if (!r) return null;
  const out = [];
  for (let i = 1; i < r.path.length; i++) {
    const a = r.path[i - 1], b = r.path[i], road = styles.get(a.join() + '>' + b.join()) || styles.get(b.join() + '>' + a.join());
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 0.3) continue;
    const st = road && roadStyle(road), side = !st || st.oneway ? 0 : st.laneW / 2;
    const nx = -(b[1] - a[1]) / l * side, nz = (b[0] - a[0]) / l * side;
    out.push([a[0] + nx - offset.x, a[1] + nz - offset.z], [b[0] + nx - offset.x, b[1] + nz - offset.z]);
  }
  // Even steps with the corners rounded a little, as a driver takes them.
  const even = [out[0]];
  for (const p of out.slice(1)) { const q = even.at(-1), l = Math.hypot(p[0] - q[0], p[1] - q[1]), n = Math.floor(l / 3); for (let k = 1; k <= n; k++) even.push([q[0] + (p[0] - q[0]) * k / n, q[1] + (p[1] - q[1]) * k / n]); }
  const path = even.map((_, i) => { let x = 0, z = 0, n = 0; for (let k = -2; k <= 2; k++) { const p = even[Math.min(even.length - 1, Math.max(0, i + k))]; x += p[0]; z += p[1]; n++; } return [x / n, z / n]; });
  return { path, km: r.distance / 1000, freeway: r.freeway / 1000 };
}
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const from = findPlace(places, args.from || 'downtown');
let failed = 0;
/** Known places, reported and not judged: [bake x, z, radius, what]. */
const KNOWN = [[-1170, -6203, 12, 'a pole of the first metro map on the 3 m inside of a hairpin of Northside Parkway']];
for (const id of (args.to || 'perimeter,doraville,stone,belvedere,gresham-park,lakewood,hapeville,college-park,cascade,bolton,cobb,mount-paran,marietta,smyrna,north-springs,dunwoody,norcross,lilburn,panola,forest-park,riverdale,airport,fulton').split(',')) {
  const to = findPlace(places, id), r = way(from, to);
  if (!r) { console.log('FAIL', id, 'no way there'); failed++; continue; }
  const car = new VehicleController(ROAD_CAR_SPEC), P = r.path, h0 = Math.atan2(-(P[3][0] - P[0][0]), -(P[3][1] - P[0][1]));
  car.reset(new THREE.Vector3(P[0][0], world.getGroundHeight(P[0][0], P[0][1]), P[0][1]), h0);
  let at = 0, t = 0, still = 0, off = 0, hits = [], falls = 0, last = 0; const knocks = new Set();
  const here = () => `${(car.position.x + offset.x).toFixed(0)},${(car.position.z + offset.z).toFixed(0)}`;
  const dt = 1 / 120, control = { throttle: 0, brake: 0, steer: 0, handbrake: false };
  let why = '';
  while (at < P.length - 4 && t < 2400) {
    const { x, y, z } = car.position, v = Math.abs(car.speed || 0);
    if (Math.round(t * 120) % 4 === 0) {
      let best = Infinity; for (let i = at; i < Math.min(P.length, at + 24); i++) { const d = Math.hypot(P[i][0] - x, P[i][1] - z); if (d < best) { best = d; at = i; } }
      if (best > off) { off = best; }
      if (best > 14) { why = `left the way by ${best.toFixed(0)} m at ${here()}`; break; }
      const ahead = P[Math.min(P.length - 1, at + Math.max(2, Math.round((2.5 + 0.45 * v) / 3)))];
      const err = wrap(Math.atan2(-(ahead[0] - x), -(ahead[1] - z)) - car.heading);
      // As fast as the bends within braking distance let it: 3 m/s2 sideways, 4 m/s2 of braking.
      let limit = 27;
      for (let k = 2; k < 34 && at + k + 2 < P.length; k++) {
        const a = P[at + k - 2], b = P[at + k], c = P[at + k + 2];
        const bend = Math.abs(wrap(Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]))) / 6;
        if (bend > 0.004) limit = Math.min(limit, Math.sqrt(Math.max(4.5, Math.sqrt(3 / bend)) ** 2 + 2 * 4 * Math.max(0, k * 3 - 6)));
      }
      control.throttle = v < limit ? 0.75 : 0; control.brake = v > limit + 1 ? 0.7 : 0;
      control.steer = Math.max(-1, Math.min(1, -2.2 * err));
      const ground = world.getGroundHeight(x, z, y, 0.35);
      if (y < ground - 1.2) { falls++; why = `fell under the ground at ${here()}`; break; }
    }
    car.step(dt, control, physics);
    if (last - Math.abs(car.speed) > 1.5) {
      const known = KNOWN.find(k => Math.hypot(car.position.x + offset.x - k[0], car.position.z + offset.z - k[1]) < k[2]);
      if (known) { knocks.add(known[3]); last = Math.abs(car.speed); continue; }
      const box = physics.queryStatic(car.position.x, car.position.z, 3).filter(b => b.maxY > car.position.y + 0.2 && b.minY < car.position.y + 1.4)[0];
      hits.push(`${here()} (${last.toFixed(0)} to ${Math.abs(car.speed).toFixed(0)} m/s${box ? `, a box ${(box.maxX - box.minX).toFixed(1)} x ${(box.maxZ - box.minZ).toFixed(1)}, ${(box.maxY - car.position.y).toFixed(1)} m high at ${((box.minX + box.maxX) / 2 + offset.x).toFixed(1)},${((box.minZ + box.maxZ) / 2 + offset.z).toFixed(1)}` : ''})`);
    }
    last = Math.abs(car.speed);
    still = last < 0.4 ? still + dt : 0;
    if (still > 6) { why = `stood still at ${here()}`; break; }
    t += dt;
  }
  if (!why && t >= 2400) why = `not there after 40 minutes, at ${here()}`;
  const ok = !why && !hits.length;
  if (!ok) failed++;
  console.log(ok ? 'PASS' : 'FAIL', `${from.name} to ${to.name}: ${r.km.toFixed(1)} km (${r.freeway.toFixed(1)} on freeways) in ${(t / 60).toFixed(1)} min, at most ${off.toFixed(1)} m off its line${why ? ', ' + why : ''}${hits.length ? `, ${hits.length} hits: ` + hits.slice(0, 5).join('; ') : ''}${knocks.size ? `, known: ${[...knocks].join('; ')}` : ''}`);
}
console.log(failed ? `${failed} routes failed` : 'All routes driven.');
process.exit(failed ? 1 : 0);
