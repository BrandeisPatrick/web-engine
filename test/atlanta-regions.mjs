// The metro map cut for a phone (samples/atlanta-drive/tools/regions.mjs, metro/regions.js): nothing is
// lost or listed twice, and a start gets every lot of its area, by the same start the game chooses.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { unpackMap } from '../src/world/MapPack.js';
import { coarse, cutMetro } from '../samples/atlanta-drive/tools/regions.mjs';
import { LISTS, LOTS, RINGS, lotKey, nearMetro, startOf } from '../samples/atlanta-drive/metro/regions.js';
import { readMetro } from '../samples/atlanta-drive/tools/maps.mjs';

const at = f => readFileSync(new URL('../samples/public/atlanta/map/' + f, import.meta.url));
const read = () => readMetro(), metro = read(), city = JSON.parse(at('city.json'));
const files = cutMetro(read(), city), load = async url => unpackMap(JSON.parse(files.get(url.replace('.gz', ''))));
const sorted = rows => rows.map(r => r.join()).sort();

const roads = await load('roads.json');
for (const list of LISTS) {
  assert.ok(!(list in roads));
  const all = [];
  for (const key of roads.lots) for (const row of (await load(key + '.json'))[list]) { assert.equal(lotKey(row[0], row[1]), key); all.push(row); }
  assert.deepEqual(sorted(all), sorted(metro[list]), list);
}
for (const k of Object.keys(metro)) if (!LISTS.includes(k) && !RINGS.includes(k)) assert.deepEqual(roads[k], k === 'roads' ? metro[k].map(coarse) : metro[k], k);
metro.roads.forEach((r, i) => r.p.forEach((p, j) => assert.ok(Math.hypot(p[0] - roads.roads[i].p[j][0], p[1] - roads.roads[i].p[j][1]) <= (j && j < r.p.length - 1 ? 0.0708 : 0))));

const slim = JSON.parse(files.get('city.json'));
for (const k of ['roads', 'buildings', 'parks', 'parking', 'trees', 'ends', 'starts', 'water']) assert.deepEqual(slim[k], k === 'roads' ? city[k].map(coarse) : city[k], k);

const downtown = { x: 266.4, z: 118.01, heading: 3.1253 }, whole = gzipSync(JSON.stringify(metro)).length;
for (const [query, want] of [[{}, downtown], [{ id: 'emory' }, metro.starts.find(s => s.id === 'emory')], [{ id: city.starts[1].name.toLowerCase().replaceAll(' ', '-') }, city.starts[1]],
  [{ resume: { x: 5000, z: -900, heading: 1, y: 3 }, id: 'emory' }, { x: 5000, z: -900, heading: 1 }]]) {
  let bytes = 0, box;
  const near = await nearMetro('', { at: r => startOf(r, { spawn: downtown, ...query }), load: async url => { bytes += gzipSync(files.get(url.replace('.gz', '')), { level: 9 }).length; return load(url); },
    fit: p => { assert.deepEqual([p.x, p.z, p.heading], want.p ? [...want.p, want.h] : [want.x, want.z, want.heading]); return (box = { minX: p.x - 4200, maxX: p.x + 4200, minZ: p.z - 4200, maxZ: p.z + 4200 }); } });
  const inside = r => r[0] > box.minX && r[0] < box.maxX && r[1] > box.minZ && r[1] < box.maxZ;
  for (const list of LISTS) assert.deepEqual(sorted(near[list].filter(inside)), sorted(metro[list].filter(inside)), list);
  const rings = m => RINGS.map(k => m[k].filter(r => r.p.some(inside)).map(r => JSON.stringify(r)).sort());
  assert.deepEqual(rings(near), rings(metro));
  assert.ok(bytes < 700e3, `${bytes} of ${whole} bytes: 700 KB at most, as the whole map was held to`);
  console.log('PASS', query.id || (query.resume ? 'a drive that goes on' : 'downtown'), `${(bytes / 1024).toFixed(0)} KB, squares of ${LOTS} m`);
}
