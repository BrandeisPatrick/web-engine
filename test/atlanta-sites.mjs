// The roadside stores of the Atlanta map: map/sites.json against the maps as
// they are, and every store as both building passes and the street kit draw it.
// If a site is in the way after a map changed, run samples/atlanta-drive/tools/place-stores.mjs.
import './helpers/dom-shim.mjs';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { unpackMap } from '../src/world/MapPack.js';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { TileBuildingBuilder } from '../src/world/Buildings.js';
import { roadStyle } from '../src/world/RoadNetwork.js';
import { addCorridors } from '../samples/atlanta-drive/metro/index.js';
import { wayfinding } from '../samples/atlanta-drive/metro/places.js';
import { onBlock } from '../samples/atlanta-drive/metro/districts.js';
import { parkProfile } from '../samples/atlanta-drive/metro/park-road.js';
import { roadsideStores } from '../samples/atlanta-drive/metro/stores.js';
import { overlap, boxOf, BoxIndex } from '../samples/atlanta-drive/metro/architecture/lots.js';
import { LAYOUTS, bays } from '../samples/shared/street/stores/layouts.js';
import { STORES, FUEL } from '../samples/shared/street/stores/brands.js';
import { storeShell } from '../samples/shared/architecture/stores.js';

const file = name => readFileSync(new URL('../samples/public/atlanta/map/' + name, import.meta.url));
const read = () => [JSON.parse(file('city.json')), unpackMap(JSON.parse(gunzipSync(file('metro.json.gz'))))];
const { sites } = JSON.parse(file('sites.json'));
const again = 'run samples/atlanta-drive/tools/place-stores.mjs after a change of the map';

// ---- the file
const count = {};
for (const [k, brand, x, z, a, ...drives] of sites) {
  assert.ok(LAYOUTS[k] && STORES[brand], k + ' ' + brand);
  assert.equal(k.startsWith('fuel'), FUEL.includes(brand));
  assert.ok([x, z, a, ...drives].every(Number.isFinite) && drives.length === LAYOUTS[k].drives.length);
  const kind = k.split('-')[0];
  count[kind] = (count[kind] || 0) + 1;
}
for (const [kind, least] of Object.entries({ fuel: 40, coffee: 10, burger: 8, pharmacy: 8, grocery: 10, bigbox: 4 })) assert.ok(count[kind] >= least, kind + ' ' + count[kind]);
assert.equal(new Set(sites.filter(s => s[0].startsWith('fuel')).map(s => s[1])).size, FUEL.length);

// ---- on the map
const [city, delta] = read(), before = { roads: city.roads.length + delta.roads.length };
const places = wayfinding(delta, true), stores = roadsideStores(sites, true);
addCorridors(city, delta, places, null, stores);
const placed = stores.stores, shells = placed.reduce((n, s) => n + s.L.shells.length, 0);
assert.equal(placed.length, sites.length);
assert.equal(city.pads.filter(q => placed.some(s => s.ring === q.p)).length, sites.length, 'one level pad for each site'); // (a district's square has its own)
assert.equal(city.buildings.filter(b => b.store).length, shells);
assert.equal(city.roads.length, before.roads + placed.reduce((n, s) => n + s.L.drives.length, 0));

const index = new BoxIndex();
for (const b of city.buildings) if (b.metroPlot) index.add(boxOf(b.metroPlot));
for (const row of delta.shopfronts) {
  const [x, z, angle, n, span, depth] = row, turn = (-angle * Math.PI) / 180;
  index.add(boxOf([x + (Math.sin(turn) * depth) / 2, z + (Math.cos(turn) * depth) / 2, n * span, depth - 0.2, angle]));
}
// Distance from a segment to the site's rectangle, both in the site's frame.
const gap = ([ax, az], [bx, bz], x0, x1, z0, z1) => {
  let best = Infinity;
  const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 1.5));
  for (let i = 0; i <= steps; i++) {
    const x = ax + ((bx - ax) * i) / steps, z = az + ((bz - az) * i) / steps;
    best = Math.min(best, Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)));
  }
  return best;
};
const own = city.roads.slice(before.roads), streets = city.roads.slice(0, before.roads);
assert.ok(own.every(r => r.sv === 'driveway' && r.w >= 5));
for (const [i, s] of placed.entries()) {
  const { L, F } = s, name = sites[i].slice(0, 4).join(' ');
  assert.equal(index.near(s.box, 0.3).length, 0, name + ' stands on a lot; ' + again);
  for (const o of placed.slice(i + 1)) assert.ok(!overlap(s.box, o.box, 3), name);
  assert.ok(!places.occupies(s.x, s.z, 6) && !onBlock(s.x, s.z, 6), name);
  for (const r of streets) {
    if (!r.p.some(([x, z]) => Math.abs(x - s.x) < s.r + 260 && Math.abs(z - s.z) < s.r + 260)) continue;
    const st = roadStyle(parkProfile(r)), edge = st.hw + (st.sidewalk || 0);
    for (let k = 1; k < r.p.length; k++) {
      const a = F.local(...r.p[k - 1]), b = F.local(...r.p[k]);
      if (Math.min(a[0], b[0]) > L.w || Math.max(a[0], b[0]) < -L.w || Math.min(a[1], b[1]) > 40 || Math.max(a[1], b[1]) < -L.d - 40) continue;
      assert.ok(gap(a, b, -L.w / 2, L.w / 2, -L.d, 0) > edge - 0.3, name + ' is on ' + (r.n || r.c) + '; ' + again);
    }
  }
}
// The same again gives the same map, and a smaller region only whole sites.
const [city2, delta2] = read(), half = roadsideStores(sites, false);
const [fx, fz] = [placed[0].x, placed[0].z], near = ([x, z]) => Math.abs(x - fx) < 1500 && Math.abs(z - fz) < 1500;
addCorridors(city2, delta2, wayfinding(delta2, false), () => near, half);
assert.ok(half.stores.length > 0 && half.stores.length < placed.length);
assert.ok(half.stores.every(s => s.ring.every(near)));

// Props and trees keep out, but the trees of the site itself stay. Lawn is not paved.
for (const s of placed) {
  assert.ok(stores.covers(...s.F.at(0, -8)) && stores.clears(...s.F.at(0, 4)) && !stores.covers(...s.F.at(0, 6)));
  for (const [x, z] of s.trees) {
    assert.ok(!stores.clears(x, z), 'an own tree was cleared');
    const [u, v] = s.F.local(x, z);
    for (const lot of s.L.lots) for (const [a, b, w, d] of lot.rects) assert.ok(Math.abs(u - a) > w / 2 + 0.15 || Math.abs(v - b) > d / 2 + 0.15, sites[placed.indexOf(s)][0] + ' tree in the asphalt');
  }
}

// ---- plans: solids clear of the lanes' cars, bays inside the site
for (const [k, L] of Object.entries(LAYOUTS)) {
  const inside = ([x, z, w, d]) => Math.abs(x) + w / 2 <= L.w / 2 + 0.01 && z + d / 2 <= 0.01 && z - d / 2 >= -L.d - 0.01;
  for (const lot of L.lots) assert.ok(lot.rects.every(inside), k);
  assert.ok(L.shells.every(s => inside([s.x, s.z, s.w, s.d])) && L.walks.every(inside), k);
  for (const [x, z, fx, fz] of L.cars) for (const [a, b, w, d] of L.solids)
    assert.ok(Math.abs(x - a) > w + 0.9 * Math.abs(fz) + 2.2 * Math.abs(fx) || Math.abs(z - b) > d + 2.2 * Math.abs(fz) + 0.9 * Math.abs(fx), k + ' car against a fitting');
  for (const lot of L.lots) for (const aisle of lot.aisles) assert.ok(bays(aisle).length >= 4);
}

// ---- walls and roofs, as tiles stream them
const region = { minX: -90, minZ: -90, maxX: 90, maxZ: 90 }, cost = {};
for (const light of [false, true]) for (const [k, L] of Object.entries(LAYOUTS)) for (const [i, sh] of L.shells.entries()) {
  const store = { ...sh, nx: 0, nz: 1, seed: 7919 * (i + 3) };
  const p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [sh.x + (u * sh.w) / 2, sh.z + (v * sh.d) / 2]);
  const opts = { offset: { x: 0, z: 0 }, groundAt: () => 7, style: { modelFor: () => out => storeShell(out, light) } }, built = [];
  for (const mode of ['full', 'low', 'near']) {
    const writer = new TileBuildingBuilder(region, opts, mode);
    assert.ok(writer.add({ p, h: sh.h, t: 'retail', store }, () => 0.5), sh.id);
    built.push([writer.tileBase, [...writer.tileCells.values()][0].near]);
  }
  for (const part of [0, 1]) {
    const full = built[0][part], split = built[1 + part][part];
    assert.equal(full.tris, split.tris, sh.id);
    assert.deepEqual(full.pos.subarray(0, full.n * 3), split.pos.subarray(0, split.n * 3), sh.id);
    const y = Array.from({ length: full.n }, (_, j) => full.pos[j * 3 + 1]);
    assert.ok(y.every(v => Number.isFinite(v) && v > 6.7 && v < 7 + sh.h + 5), sh.id + ' height');
  }
  if (!light) cost[k] = (cost[k] || 0) + built[0][0].tris;
  assert.ok(built[0][0].tris < 420 && built[0][1].tris < 700, `${sh.id} ${built[0][0].tris} ${built[0][1].tris}`);
}

// ---- signs, canopies and fittings
const totals = {};
for (const desk of [true, false]) {
  const boxes = [], kit = roadsideStores(sites, desk);
  const group = kit.afterProps({ offset: { x: 100, z: 50 }, groundAt: x => 20 + x / 1000, colliders: { add: (...b) => boxes.push(b) } });
  assert.ok(group.children.length >= 1 && group.children.length <= 2, 'one batch, and one for glass');
  const at = new THREE.Matrix4(), heights = kit.stores.map(q => 20 + (q.x - 100) / 1000 + 0.045);
  for (const batch of group.children) for (let i = 0; i < batch.instanceCount; i++) {
    const y = batch.getMatrixAt(i, at).elements[13];
    assert.ok(heights.some(h => Math.abs(h - y) < 1e-3), 'a canopy, sign or pump is not on its site: ' + y);
  }
  for (const [x0, y0, x1, y1] of boxes) assert.ok(Math.abs(y0 - 20 - (x0 + x1) / 2000) < 1e-6 && y1 > y0 + 0.3, 'a solid is not on the ground');
  assert.ok(boxes.length > sites.length * 5 && boxes.length < sites.length * 60);
  totals[desk ? 'desk' : 'phone'] = group.children.reduce((n, m) => n + (m.geometry?.index?.count || 0) / 3, 0);
  const lights = [];
  kit.lights({ offset: { x: 0, z: 0 }, world: { clustered: desk }, groundAt: () => 9 }, lights);
  assert.ok(desk ? lights.length > sites.length && lights.every(l => l.y > 11) : !lights.length);
}
assert.ok(totals.phone < totals.desk);
console.log('PASS Atlanta roadside stores', placed.length, 'sites', JSON.stringify(count), 'shell triangles', JSON.stringify(cost), 'kit triangles', JSON.stringify(totals));
