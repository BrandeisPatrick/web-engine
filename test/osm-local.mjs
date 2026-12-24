// The map tools' answers from a file on disk (tools/osm-local.mjs, OSM_EXTRACT): the filters, the box, the refusal of
// what it cannot read; and an area added to a map with a coast (tools/bake-map.mjs --add) bakes that coast again over
// its larger outer square, the map's own roads and buildings as they were.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { localOverpass } from '../tools/osm-local.mjs';
import { bakeMap } from '../tools/bake-map.mjs';

let failures = 0;
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); };
const LAT = 10, LON = 20, R = 6378137, DEG = Math.PI / 180;
const ll = ([x, z]) => ({ lat: LAT - z / (DEG * R), lon: LON + x / (DEG * R * Math.cos(LAT * DEG)) });
const bbox = (x0, z0, x1, z1) => { const a = ll([x0, z1]), b = ll([x1, z0]); return [a.lat, a.lon, b.lat, b.lon].map((v) => v.toFixed(6)).join(','); };
let id = 1;
const way = (pts, tags) => ({ type: 'way', id: id++, tags, nodes: pts.map((p) => p.join()), geometry: pts.map(ll) });
const line = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]);
const box = (x, z, h) => [[x - h, z - h], [x + h, z - h], [x + h, z + h], [x - h, z + h], [x - h, z - h]];
const POOL = [
  way(line([-400, 0], [2400, 0], 28), { highway: 'residential', name: 'Main Street' }),
  way([[-5000, -300], [5000, -300]], { highway: 'primary', name: 'Long Road' }), // crosses a small box with no point in it
  way(line([3000, 9000], [3000, -9000], 40), { natural: 'coastline' }), // land west of it (on its left)
  way(box(0, 100, 10), { building: 'yes' }), way(box(1500, 100, 10), { building: 'yes', shop: 'books' }),
  { type: 'relation', id: id++, tags: { building: 'yes', type: 'multipolygon' }, members: [{ type: 'way', ref: 77, role: 'outer', geometry: box(1700, 200, 20).map(ll) }] },
  { type: 'node', id: id++, tags: { natural: 'tree' }, ...ll([50, 50]) },
];
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'osm-local-')), F = (n) => path.join(tmp, n), log = console.log, quiet = async (f) => { console.log = () => {}; try { return await f(); } finally { console.log = log; } };
try {
  fs.writeFileSync(F('x.ndjson.gz'), gzipSync(POOL.map((e) => JSON.stringify(e)).join('\n') + '\n'));
  const ask = async (q) => (await localOverpass(F('x.ndjson.gz'), q)).elements;
  const b = bbox(-100, -400, 100, 200), all = bbox(-9000, -9000, 9000, 9000);
  check('a box: the way with points in it, the one crossing it, not the far ones', (await ask(`(way["highway"](${b}););out body geom;`)).map((e) => e.tags.name).join() === 'Main Street,Long Road');
  check('=, !=, ~, !~ and a key alone, two filters together', (await ask(`(way["highway"="primary"](${all}););out body geom;`)).length === 1 && (await ask(`(way["highway"]["highway"!="primary"](${all}););out body geom;`)).length === 1
    && (await ask(`(way["highway"~"^(primary|residential)$"](${all}););out body geom;`)).length === 2 && (await ask(`(way["building"]["shop"!~"^(books)$"](${all}););out body geom;`)).length === 1);
  check('nwr, relations by a member way, a node, a union with nothing twice', (await ask(`(nwr["building"](${all});way["building"](${all});node["natural"="tree"](${all}););out body geom;`)).length === 4);
  let refused = 0; for (const q of [`(way["highway"](around:50,10,20););out body geom;`, `way["highway"](${b});out count;`]) await ask(q).catch(() => refused++);
  check('a query it cannot read is refused, not answered with nothing', refused === 2);
  const cli = spawnSync(process.execPath, [new URL('../tools/osm-local.mjs', import.meta.url).pathname, `--out=${F('answer.json')}`], { input: `(way["highway"](${b}););out body geom;`, env: { ...process.env, OSM_EXTRACT: F('x.ndjson.gz') } });
  check('the same from the command line', cli.status === 0 && JSON.parse(fs.readFileSync(F('answer.json'), 'utf8')).elements.length === 2, String(cli.stderr).slice(0, 200));

  process.env.OSM_EXTRACT = F('x.ndjson.gz');
  const base = { lat: LAT, lon: LON, cache: F('cache') };
  await quiet(() => bakeMap({ ...base, box: [-500, -500, 500, 500], outer: 7000, out: F('city.json') }));
  const was = JSON.parse(fs.readFileSync(F('city.json'), 'utf8'));
  fs.writeFileSync(F('area.json'), JSON.stringify({ parts: [{ name: 'Core', kind: 'core' }, { name: 'East', kind: 'district', ring: [[500, -500], [2600, -500], [2600, 500], [500, 500]] }] }));
  await quiet(() => bakeMap({ ...base, area: F('area.json'), add: F('city.json') }));
  const now = JSON.parse(fs.readFileSync(F('city.json'), 'utf8')), ext = (m) => m.land.flatMap((l) => l.p).reduce((o, [x, z]) => [Math.min(o[0], x), Math.max(o[1], x), Math.min(o[2], z), Math.max(o[3], z)], [9e9, -9e9, 9e9, -9e9]).map(Math.round).join();
  check('a box bake from the file: its coast over the outer square', ext(was) === '-3500,3000,-3500,3500', ext(was));
  check('--add past the outer square: the coast again over the larger one', now.outer === 7200 && ext(now) === '-3600,3000,-3600,3600', `${now.outer} ${ext(now)}`);
  check('--add: the map\'s own roads and buildings as they were, new ones after them', now.roads.length > was.roads.length && now.buildings.length > was.buildings.length
    && ['roads', 'buildings'].every((k) => JSON.stringify(now[k].slice(0, was[k].length)) === JSON.stringify(was[k])), `${was.roads.length} -> ${now.roads.length} roads, ${was.buildings.length} -> ${now.buildings.length} buildings`);
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
process.exit(failures ? 1 : 0);
