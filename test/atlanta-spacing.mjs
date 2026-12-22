// A drive should pass buildings regularly on *both* sides. Counting lots
// would miss a regression that clustered them all in one dense patch.
import './helpers/dom-shim.mjs';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { unpackMap } from '../src/world/MapPack.js';
import assert from 'node:assert/strict';
import { SegmentHash } from '../src/physics/spatial.js';
import { signedArea } from '../src/world/geom.js';
import { prep, samplePolyline, roadStyle } from '../src/world/RoadNetwork.js';
import { addCorridors } from '../samples/atlanta-drive/metro/index.js';
import { wayfinding } from '../samples/atlanta-drive/metro/places.js';

const file = (name) => readFileSync(new URL('../samples/public/atlanta/map/' + name, import.meta.url));
const delta = unpackMap(JSON.parse(gunzipSync(file('metro.json.gz'))));
const city = JSON.parse(file('city.json'));
addCorridors(city, delta, wayfinding(delta, true));

const walls = new SegmentHash(32);
for (const { p, infill, edgeLot, mh, lod, t } of city.buildings) {
  if (!p || lod || mh > 2.2 || Math.abs(signedArea(p)) < 9) continue;
  for (let i = 0; i < p.length; i++) {
    const [ax, az] = p[i],
      [bx, bz] = p[(i + 1) % p.length];
    // Test the ends of walls too. By default, SegmentHash skips a segment
    // if the sample's nearest point on its supporting line lies past an end.
    walls.add({ ax, az, bx, bz, hw: 0, ext: Infinity, infill, edgeLot, type: t });
  }
}

// The map omits plots reserved for a landmark or its sightline. A shop
// must still have a real supporting wall, across its entire frontage.
assert.ok(delta.shopfronts.length > 900);
const missing = [];
for (const [x, z, angle, bays, span] of delta.shopfronts) {
  let found = false;
  walls.forEachNear(x, z, .02, ({ ax, az, bx, bz, type }) => {
    if (type !== 'retail' || Math.hypot((ax+bx)/2-x, (az+bz)/2-z) > .01) return;
    const a = angle * Math.PI / 180;
    if (Math.abs((ax-bx)*Math.cos(a) + (az-bz)*Math.sin(a)) >= bays * span) found = true;
  });
  if (!found) missing.push([x, z]);
}
assert.deepEqual(missing, []);

// At 5 m intervals intersect the street normal with actual footprint edges,
// up to 35 m beyond each curb. Count at most once per side per sample.
function section(road, path, s) {
  const { p } = road;
  const hw = roadStyle(road).hw;
  const [x, z] = samplePolyline(p, path, s);
  const [x0, z0] = samplePolyline(p, path, s - 1);
  const [x1, z1] = samplePolyline(p, path, s + 1);
  const length = Math.hypot(x1 - x0, z1 - z0);
  const dx = (x1 - x0) / length,
    dz = (z1 - z0) / length;
  let original = 0,
    previous = 0,
    complete = 0;
  walls.forEachNear(x, z, hw + 35, ({ ax, az, bx, bz, infill, edgeLot }) => {
    const a = (ax - x) * dx + (az - z) * dz,
      b = (bx - x) * dx + (bz - z) * dz;
    if (a * b > 0 || a === b) return;
    const t = a / (a - b);
    const offset = (az - z + t * (bz - az)) * dx - (ax - x + t * (bx - ax)) * dz;
    if (Math.abs(offset) < hw || Math.abs(offset) > hw + 35) return;
    const bit = offset < 0 ? 1 : 2;
    complete |= bit;
    if (!infill) original |= bit;
    if (!edgeLot) previous |= bit;
  });
  return { original, previous, complete };
}

const surface = new Set(['residential', 'primary', 'secondary', 'tertiary', 'unclassified', 'living_street', 'road']);
const samples = [];
for (const road of delta.roads) {
  if (road.b || !surface.has(road.c) || road.p.length < 2) continue;
  const path = prep(road.p);
  if (path.L < 5) continue;
  const row = [];
  for (let s = 2.5; s < path.L; s += 5) row.push(section(road, path, s));
  samples.push(row);
}

// Count long gaps within individual road records. Crossing an intersection
// or reaching the end of a road must not join unrelated empty stretches.
function measure(side, key, rows = samples) {
  let total = 0,
    hits = 0,
    gaps = 0;
  for (const row of rows) {
    let run = 0;
    for (const sample of row) {
      total++;
      if (sample[key] & side) {
        hits++;
        run = 0;
      } else {
        run++;
        if (run === 12) gaps += run;
        else if (run > 12) gaps++;
      }
    }
  }
  return { km: total * 0.005, coverage: hits / total, empty: gaps * 0.005 };
}

for (const side of [1, 2]) {
  const before = measure(side, 'original');
  const after = measure(side, 'complete');
  console.log('Street side', side, before, 'with infill', after);
  assert.ok(after.km > 450);
  assert.ok(after.coverage > 0.52);
  assert.ok(after.empty < 0.1 * after.km);
  assert.ok(after.empty < 0.25 * before.empty);
}

// Each divided motorway has its own line in the direction of travel.
// Sample the right of both carriageways, never the median. The old
// surface-street test missed the I-85 drive beside Buford Highway.
// Past 5.2 km from downtown the other freeways run through woods
// (tools/atlanta-metro/roadside.py wooded) and are left out. So is the
// shoulder beside a ramp: an interchange has no room for a building.
const built = /^(Northeast Expressway|Georgia 400|Stone Mountain Freeway)$/;
const ramps = new SegmentHash(32);
for (const { c, p } of delta.roads) {
  if (!c.endsWith('_link')) continue;
  for (let i = 0; i + 1 < p.length; i++) ramps.add({ ax: p[i][0], az: p[i][1], bx: p[i + 1][0], bz: p[i + 1][1], hw: 0, ext: Infinity });
}
function atRamp(p, path, s) {
  let near = false;
  ramps.forEachNear(...samplePolyline(p, path, s).slice(0, 2), 60, () => { near = true; });
  return near;
}
const freeway = [], northeast = [];
for (const r of delta.roads) {
  if (r.b || r.c !== 'motorway' || !r.o || r.p.length < 2) continue;
  const [x, z] = r.p[r.p.length >> 1];
  if (!built.test(r.n) && Math.hypot(x, z) > 5200) continue;
  const path = prep(r.p), row = [];
  for (let s = 2.5; s < path.L; s += 5) if (!atRamp(r.p, path, s)) row.push(section(r, path, s));
  if (!row.length) continue;
  freeway.push(row);
  if (r.n === 'Northeast Expressway') northeast.push(row);
}
for (const [key, rows] of [['Freeways', freeway], ['Northeast Expressway', northeast]]) {
  const before = measure(2, 'previous', rows), after = measure(2, 'complete', rows);
  console.log(key, 'outside shoulder', before, 'now', after);
  assert.ok(after.km > (rows === northeast ? 8 : 25));
  assert.ok(after.coverage > .65 && after.coverage > before.coverage);
  assert.ok(after.empty < before.empty * .2);
  assert.ok(after.empty < after.km * (rows === northeast ? .06 : .12));
}
