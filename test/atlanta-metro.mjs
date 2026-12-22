// The shipped compressed map, its surface connections and the two travel modes.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';
import { unpackMap } from '../src/world/MapPack.js';
import { clashes, denyList, denyTargets } from '../tools/checks/names.mjs';
import { RouteGuide, findPlace } from '../samples/atlanta-drive/metro/routes.js';

const map = path => readFileSync(new URL('../samples/public/atlanta/map/' + path, import.meta.url));
const core = JSON.parse(map('city.json'));
const delta = unpackMap(JSON.parse(gunzipSync(map('metro.json.gz'))));
const points = [...core.starts, ...delta.starts];
const guide = new RouteGuide([...core.roads, ...delta.roads]);

assert.equal(new Set(points.map(p => p.name)).size, points.length);
assert.equal(new Set(delta.starts.map(p => p.id)).size, delta.starts.length);
for (const p of points) {
  const id = p.id || p.name.toLowerCase().replaceAll(' ', '-');
  assert.equal(findPlace(points, id), p, 'route link ' + id);
}
assert.equal(findPlace(points, 'freedom-parkway').name, 'Freedom Parkway');
assert.equal(findPlace(points, 'stone').name, 'Stone Mountain');
for (const id of [null, '', 'unknown']) assert.equal(findPlace(points, id), undefined);
for (const name of ['Emory University', 'Emory Drive', 'Stone Mountain', 'Sandy Springs', 'Buford Highway',
  'Old Fourth Ward', 'Piedmont Park', 'Little Five Points', 'West End', 'Georgia Tech', 'Grant Park']) {
  assert.ok(points.some(p => p.name === name), 'missing stop ' + name);
}
for (const id of ['cobb', 'spaghetti', 'cascade', 'hapeville']) assert.ok(findPlace(points, id), 'missing stop ' + id);
// Links can also start on a freeway, in a lane and in its direction. These are no destinations.
assert.ok(delta.entries.length >= 2);
for (const { id, p: [x, z], h } of delta.entries) {
  assert.equal(findPlace(points, id), undefined);
  assert.ok(delta.roads.some(r => r.c === 'motorway' && r.p.some(([bx, bz], i) => {
    if (!i) return false;
    const [ax, az] = r.p[i - 1], l = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / l, dz = (bz - az) / l;
    const s = (x - ax) * dx + (z - az) * dz;
    return s >= 0 && s <= l && Math.abs((x - ax) * dz - (z - az) * dx) < 4 && -Math.sin(h) * dx - Math.cos(h) * dz > .99;
  })), 'freeway start ' + id);
}
// Exits stand where a ramp leaves the carriageway (x: the game has no ramp there), with street, place and route
// names only. The values of the downtown freeways are keyed by their place in city.json.
const targets = denyTargets(denyList());
const leaves = new Set([...core.roads, ...delta.roads].filter(r => r.c === 'motorway_link').map(r => r.p[0].join()));
assert.ok(delta.exits.length > 150);
for (const e of delta.exits) {
  assert.ok(e.x || leaves.has(e.p.join()), 'exit without a ramp ' + JSON.stringify(e));
  assert.ok(e.n || e.to || e.r);
  if (e.n) assert.match(e.n, /^\d+[A-Z]?(-\d+)?$/);
  for (const name of e.to || []) {
    if (/ (Road|Street|Avenue|Parkway|Drive|Boulevard|Highway|Freeway|Terrace|Place|Circle|Connector|Way)( North| South| East| West)?$/.test(name)) continue;
    assert.deepEqual(clashes(name, targets).filter(c => c.run === c.form), [], 'a business on an exit sign ' + name);
  }
  for (const r of e.r || []) assert.match(r, /^(I|US|GA)-\d+( Spur| Alternate| Connector| Loop)?( North| South| East| West)?$/);
}
for (const { i } of delta.core) assert.match(core.roads[i].c, /^motorway/);
for (const r of [...delta.roads, ...delta.core]) {
  if (r.ms) assert.ok(r.ms >= 15 && r.ms <= 70, 'speed limit ' + r.ms);
  if (r.tl) assert.match(r.tl, /^[ltr|]*$/);
}
for (const w of delta.walls) assert.ok('nwgj'.includes(w.k) && w.p.length > 1);
const ends = new Set(core.ends.map(e => e.p.join()));
const degrees = new Map();
for (const p of delta.joins) assert.ok(ends.has(p.join()), 'moved core connection ' + p);
for (const road of delta.roads) {
  for (const p of [road.p[0], road.p.at(-1)]) degrees.set(p.join(), (degrees.get(p.join()) || 0) + 1);
}
for (const [p, n] of degrees) assert.ok(n > 1 || ends.has(p), 'unconnected road ' + p);
const anchors = new Set(delta.joins.map(p => p.join()));
for (const p of anchors) assert.ok(degrees.has(p), 'missing approach ' + p);
// The old I-20 and I-75/85 stubs are now inside the city. Both directions must carry
// through to an actual junction instead of stopping at a former map boundary.
for (const e of core.ends.filter(e => e.c === 'motorway')) {
  assert.ok(anchors.has(e.p.join()), 'former freeway end is disconnected ' + e.p);
  const toward = core.roads.find(r => r.c === 'motorway' && r.p.at(-1).join() === e.p.join());
  assert.ok(delta.roads.some(r => r.c === 'motorway' && r.o && r.p.at(toward ? 0 : -1).join() === e.p.join()),
    'freeway direction at ' + e.p);
}
const boulevard = delta.roads.filter(r => r.c === 'motorway_link' && r.l === 1 &&
  r.p.some(([x, z]) => Math.abs(x - 2070) < 5 && Math.abs(z - 1915) < 100));
assert.equal(boulevard.length, 4, 'I-20 ramps to and from Boulevard');
assert.equal(boulevard.filter(r => r.destination === 'Boulevard Southeast').length, 2);
assert.ok(anchors.size > 100);
assert.ok(delta.parks.length > 10 && delta.water.length > 5);
assert.ok(delta.roads.some(r => r.bk?.includes(2)));

for (const streets of [false,true]) {
  let count = 0, freeways = 0;
  for (const target of points) {
    guide.select(target, streets);
    for (const start of points) {
      if (target === start) continue;
      const label = start.name + ' → ' + target.name;
      const r = guide.from(...start.p, start.h);
      assert.ok(r && r.distance > 0 && Number.isFinite(r.distance), label);
      assert.ok(Math.hypot(r.path.at(-1)[0] - target.p[0], r.path.at(-1)[1] - target.p[1]) < 9, label);
      if (r.freeway > 0) freeways++;
      if (streets) assert.equal(r.freeway, 0, label + ' takes a freeway');
      count++;
    }
  }
  if (!streets) assert.ok(freeways > 0, 'no routes use freeways');
  console.log('PASS', streets ? 'City streets' : 'Fastest', count, 'routes,', freeways, 'on freeways');
}

// A one-way loop cannot drive backwards, including a goal on the same block.
const round = new RouteGuide([{ c: 'tertiary', o: 1, p: [[0,0],[100,0],[100,100],[0,100],[0,0]] }]);
round.select({ p: [20,0] });
assert.equal(round.from(70,0).distance, 350);
assert.equal(round.from(10,0).distance, 10);
