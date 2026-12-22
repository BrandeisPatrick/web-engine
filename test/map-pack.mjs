// MapPack: a map's number tables and road points come back exactly, whatever is in them, and the shipped metro map is
// packed (tools/pack-map.mjs was run after the last bake).
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { packMap, unpackMap } from '../src/world/MapPack.js';

const copy = (o) => JSON.parse(JSON.stringify(o)), trip = (m, o) => unpackMap(copy(packMap(copy(m), o)));
const rows = Array.from({ length: 300 }, (_, i) => [i * 3 - 400.5, Math.round(Math.sin(i) * 9000) / 100, i % 7, -(i % 3) * 0.125 || 0]);
const map = {
  v: 1, lots: rows, few: rows.slice(0, 3), uneven: [...rows, [1, 2]], named: rows.map((r) => [...r, 'a']), fine: rows.map((r) => [r[0] + 1 / 3]),
  parks: [{ p: [[1, 2], [3, 4]] }], rings: rows.map((r) => [[r[0], r[1]]]), none: [],
  roads: [{ n: 'A', p: [[1.5, 2], [-3.25, 1e4]], l: 4 }, { c: 'x', p: [[0, 0.1], [0.3, 0.7], [1, 1]] }, { p: [] }],
};
assert.deepEqual(trip(map), map);
assert.deepEqual(Object.keys(trip(map)), Object.keys(map));
assert.deepEqual(Object.keys(trip(map).roads[0]), ['n', 'p', 'l']);
assert.deepEqual(Object.keys(packMap(copy(map)).pack.tables), ['lots']); // the rest cannot come back exactly, or is short
assert.equal(unpackMap(map), map);
const tall = { ...map, roads: [{ p: [[1, 2, 3], [4, 5, 6]] }] }; // points with a height stay as they are
assert.deepEqual(trip(tall), tall); assert.equal(packMap(copy(tall)).pack.points, undefined);
assert.equal(packMap(packMap(copy(map))).pack.v, 1);
assert.throws(() => unpackMap({ pack: { v: 2, tables: {} } }), /version 2/);
console.log('PASS  tables and road points come back exactly; what cannot is left alone');

const metro = new URL('../samples/public/atlanta/map/metro.json.gz', import.meta.url);
if (existsSync(metro)) {
  const file = readFileSync(metro), raw = JSON.parse(gunzipSync(file));
  assert.ok(raw.pack, 'metro.json.gz is not packed: node tools/pack-map.mjs samples/public/atlanta/map/metro.json.gz');
  const m = unpackMap(raw), t0 = performance.now(); packMap(m);
  assert.ok(m.infill.length > 1e4 && m.infill[0].length === 7 && m.roads.every((r) => r.p.length > 1));
  assert.ok(file.length < 700e3, `metro.json.gz is ${file.length} bytes on the wire (700 KB at most)`);
  console.log(`PASS  the metro map: ${(file.length / 1e3).toFixed(0)} KB on the wire, ${m.roads.length} roads, ${m.infill.length} homes`);
}
console.log('All map-pack checks passed.');
