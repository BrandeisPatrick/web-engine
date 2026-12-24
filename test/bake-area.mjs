// The map builder's outlines (tools/bake-map.mjs --area, --add; docs/MAP_GUIDE.md "Shapes"), on a small made-up
// world served by a stand-in fetch (no network): the outline, the cut by it, the ends, the facilities, and that --add
// leaves every feature of the map it adds to as it was and goes on from its cut ways.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { bakeMap, outline, chartedEnds, withoutSea, onLand } from '../tools/bake-map.mjs';

let failures = 0;
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); };
const area = (r) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;

// ---- a made-up world in bake-frame metres (x east, z south) round LAT, LON
const LAT = 10, LON = 20, R = 6378137, DEG = Math.PI / 180;
const ll = ([x, z]) => ({ lat: LAT - z / (DEG * R), lon: LON + x / (DEG * R * Math.cos(LAT * DEG)) });
let id = 1;
const line = (a, b, step) => { const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); return Array.from({ length: n + 1 }, (_, i) => [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]); };
const way = (pts, tags) => ({ type: 'way', id: id++, tags, geometry: pts.map(ll) });
const node = (p, tags) => ({ type: 'node', id: id++, tags, ...ll(p) });
const box = (cx, cz, h) => [[cx - h, cz - h], [cx + h, cz - h], [cx + h, cz + h], [cx - h, cz + h], [cx - h, cz - h]];
const POOL = [
  way(line([0, 600], [0, -2000], 100), { highway: 'motorway', ref: 'X 1', oneway: 'yes', lanes: '2' }), // through the core, north up the corridor
  way(line([-700, 0], [900, 0], 50), { highway: 'residential', name: 'Main Street' }), // the core's cut at x 500 goes on into the circle
  way(line([-300, -1000], [300, -1000], 50), { highway: 'tertiary', name: 'Cross Street' }), // across the corridor: two ends
  // the core's edge (x 500) cuts Brook Street 0.3 m short of its junction with Short Street, in the circle
  { ...way([[300, 120], [400, 120], [500.3, 120], [600, 120], [700, 120]], { highway: 'residential', name: 'Brook Street' }), nodes: [9001, 9002, 9003, 9004, 9005] },
  { ...way([[500.3, 60], [500.3, 120]], { highway: 'residential', name: 'Short Street' }), nodes: [9006, 9003] },
  // Gap Street's junction stands 1.2 m inside the core's edge: the core's bake drops the piece from there to the edge
  { ...way([[300, 60], [498.8, 60]], { highway: 'tertiary', name: 'Gap Street' }), nodes: [9007, 9008] },
  { ...way([[498.8, 60], [640, 60]], { highway: 'tertiary', name: 'Gap Street' }), nodes: [9008, 9009] },
  // 320 m under a park: longer than the bake keeps, unless area.json's `covered` names it
  { ...way([[505, -60], [640, -60], [825, -60]], { highway: 'motorway', name: 'Shore Drive', tunnel: 'yes', layer: '-1' }), nodes: [9010, 9011, 9012] },
  way(box(-200, -200, 10), { building: 'yes' }), way(box(200, 250, 12), { building: 'yes' }),
  way(box(650, 100, 10), { building: 'yes' }), // in the circle, with a cafe in it
  way(box(30, -1200, 8), { building: 'yes' }), // in the corridor
  way(box(300, -1200, 8), { building: 'yes' }), // outside everything
  node([650, 100], { amenity: 'cafe', name: 'A Brand' }),
  node([700, -50], { amenity: 'bench' }),
  node([-20, -900], { highway: 'bus_stop', public_transport: 'platform', bus: 'yes' }),
  way(box(650, -150, 20), { amenity: 'school', name: 'Test School' }),
  node([10, -1100], { railway: 'station', subway: 'yes', name: 'Test Street' }),
  way([[20, -1150], [20, -1050]].map(([x, z]) => [x, z]), { railway: 'platform', subway: 'yes' }),
];
for (const e of POOL) { const g = e.type === 'node' ? [e] : e.geometry; e.bb = [Math.min(...g.map((p) => p.lat)), Math.min(...g.map((p) => p.lon)), Math.max(...g.map((p) => p.lat)), Math.max(...g.map((p) => p.lon))]; }
const queries = [];
globalThis.fetch = async (url, o) => { // Overpass: the pool's elements in any of the query's boxes that have a key it asks for
  const q = decodeURIComponent(o.body.slice(5)), bbs = [...q.matchAll(/\((-?[\d.]+),(-?[\d.]+),(-?[\d.]+),(-?[\d.]+)\)/g)].map((m) => m.slice(1).map(Number));
  queries.push(q);
  const els = POOL.filter((e) => Object.keys(e.tags).some((k) => q.includes(`["${k}"`)) && bbs.some(([s, w, n, ea]) => e.bb[0] <= n && e.bb[2] >= s && e.bb[1] <= ea && e.bb[3] >= w));
  return { ok: true, text: async () => JSON.stringify({ elements: els.map(({ bb, ...e }) => e) }) };
};

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bake-area-')), F = (n) => path.join(tmp, n);
fs.writeFileSync(F('area.json'), JSON.stringify({
  parts: [{ name: 'Core', kind: 'core' }, { name: 'Highway', kind: 'corridor', ref: 'X 1', line: [[0, -400], [0, -1500]], drive: 60, backdrop: 300 }, { name: 'East', kind: 'district', circle: [650, 0, 200] }],
  starts: [{ name: 'North', p: [0, -1300], h: 0 }],
}));
const base = { lat: LAT, lon: LON, size: 1000, outer: 3000, cache: F('cache') };
const read = (n) => JSON.parse(fs.readFileSync(F(n), 'utf8'));
const log = console.log, quiet = async (fn) => { console.log = () => {}; try { return await fn(); } finally { console.log = log; } };

try {
  // ---- outline(): a square comes back as itself, counter-clockwise seen from above (signed area < 0 in x, z)
  const sq = outline([{ ring: [[0, 0], [100, 0], [100, 100], [0, 100]] }]);
  check('outline of a square: one ring, its area, counter-clockwise', sq.length === 1 && Math.abs(-area(sq[0]) - 10000) < 50 && area(sq[0]) < 0, `${sq.length} ring(s), area ${area(sq[0]).toFixed(0)}`);
  const two = outline([{ ring: [[0, 0], [100, 0], [100, 100], [0, 100]] }, { line: [[90, 50], [300, 50]], r: 10 }, { line: [[600, 0]], r: 50 }]);
  check('outline of a square joined to a corridor, and a circle apart: two rings', two.length === 2 && two.some((r) => Math.abs(-area(r) - Math.PI * 2500) < 120), `${two.length} rings, areas ${two.map((r) => (-area(r)).toFixed(0)).join(', ')}`);

  // ---- withoutSea(): a river mapped as an area outside the coast is the sea; a pond, and any water on a map without a coast, stay
  const shoreland = [{ p: [[0, 0], [100, 0], [100, 100], [0, 100]] }], river = { p: [[101, 0], [160, 0], [160, 100], [101, 100]] }, pond = { p: [[20, 20], [40, 20], [40, 40], [20, 40]] };
  check('withoutSea: the river off the coast out, the pond stays; without a coast both stay', withoutSea([river, pond], shoreland).length === 1 && withoutSea([river, pond], shoreland)[0] === pond && withoutSea([river, pond], []).length === 2);

  // ---- onLand(): a park over the shore is cut at it; one whose edge is the shore's own points, and one inland, stay whole
  const coast = [{ p: [[0, 0], [100, 0], [100, 40], [80, 50], [100, 60], [100, 100], [0, 100]] }], pier = { k: 'park', p: [[60, 20], [160, 20], [160, 80], [60, 80]] }, bank = { k: 'park', p: [[100, 0], [100, 40], [80, 50], [50, 0]] }, lawn = { k: 'park', p: [[10, 10], [40, 10], [40, 40], [10, 40]] };
  const cutPark = onLand([pier, bank, lawn], coast), A2 = (q) => Math.abs(q.p.reduce((s, p, i) => { const r = q.p[(i + 1) % q.p.length]; return s + p[0] * r[1] - r[0] * p[1]; }, 0)) / 2;
  check('onLand: a park over the shore cut at it, others whole, one on a pier too; none without a coast', cutPark.length === 3 && Math.abs(A2(cutPark[0]) - 2200) < 5 && cutPark[0].k === 'park' && cutPark[1] === bank && cutPark[2] === lawn && onLand([pier], [])[0] === pier && onLand([lawn], [{ p: [[200, 0], [300, 0], [300, 100]] }], [{ p: [[0, 0], [50, 0], [50, 50], [0, 50]] }])[0] === lawn, cutPark.map((q) => A2(q).toFixed(0)).join(', '));

  // ---- a box bake (v1), then the same with --area (v2)
  await quiet(() => bakeMap({ ...base, out: F('core.json') }));
  const core = read('core.json');
  check('a box bake writes v1, with no outline', core.v === 1 && !core.charted && core.roads.length > 0);
  await quiet(() => bakeMap({ ...base, area: F('area.json'), out: F('full.json') }));
  const full = read('full.json'), [ring] = full.charted;
  check('--area: v2, one charted ring, counter-clockwise, its box the bounds', full.v === 2 && full.charted.length === 1 && area(ring) < 0 && full.bounds.minZ <= -1559 && full.bounds.maxX >= 849);
  const motorway = full.roads.filter((r) => r.c === 'motorway'), main = full.roads.filter((r) => r.n === 'Main Street');
  const zMin = Math.min(...motorway.flatMap((r) => r.p.map((p) => p[1]))), xMax = Math.max(...main.flatMap((r) => r.p.map((p) => p[0])));
  check('the motorway runs up its corridor to the corridor\'s end (z -1560)', Math.abs(zMin + 1560) < 1, `z ${zMin}`);
  check('Main Street is cut where it leaves the circle (x 850)', Math.abs(xMax - 850) < 1, `x ${xMax}`);
  const cross = full.roads.filter((r) => r.n === 'Cross Street').flatMap((r) => r.p.map((p) => p[0]));
  check('Cross Street is cut at the corridor\'s drive width (x -60..60)', Math.abs(Math.min(...cross) + 60) < 1 && Math.abs(Math.max(...cross) - 60) < 1, `${Math.min(...cross)}..${Math.max(...cross)}`);
  const end = (x, z) => full.ends.find((e) => Math.hypot(e.p[0] - x, e.p[1] - z) < 1.5);
  const w = end(-60, -1000), e = end(60, -1000), n = end(0, -1560), m = end(850, 0);
  check('ends: Cross Street\'s two, facing out (west +pi/2, east -pi/2), with class and name', w && e && Math.abs(w.h - Math.PI / 2) < 0.01 && Math.abs(e.h + Math.PI / 2) < 0.01 && w.c === 'tertiary' && w.n === 'Cross Street', JSON.stringify([w, e]));
  check('ends: the motorway north (h 0) and Main Street east and west; no more', n && Math.abs(n.h) < 0.01 && m && end(-500, 0) && full.ends.length === 6, `${full.ends.length} ends`);
  const at = (x, z) => full.buildings.some((b) => Math.abs(b.p[0][0] - x) < 15 && Math.abs(b.p[0][1] - z) < 15);
  check('buildings: in the corridor and the circle kept, outside the outline left out', at(22, -1208) && at(640, 90) && !at(292, -1208));
  check('parts and starts written; ground land', full.parts.map((p) => p.name).join() === 'Core,Highway,East' && full.parts[1].ref === 'X 1' && full.starts[0].name === 'North' && full.ground === 'land');
  check('chartedEnds of the written map gives its ends again', JSON.stringify(chartedEnds(full)) === JSON.stringify(full.ends));

  check('a covered road longer than COVERED_RUN is left out', !full.roads.some((r) => r.n === 'Shore Drive'));
  fs.writeFileSync(F('covered.json'), JSON.stringify({ ...read('area.json'), covered: ['Shore Drive'] }));
  await quiet(() => bakeMap({ ...base, area: F('covered.json'), out: F('kept.json') }));
  const shore = read('kept.json').roads.filter((r) => r.n === 'Shore Drive');
  check('area.json `covered`: a road named there is kept whole, on the ground, marked under something', shore.length === 1 && shore[0].u === 1 && !shore[0].b && shore[0].p[0][0] === 505 && shore[0].p.at(-1)[0] === 825, JSON.stringify(shore));

  // ---- facilities (F1)
  const cafe = full.buildings.find((b) => b.f);
  check('facilities: the cafe goes to its building, the bench and the bus stop are points, no names on points', cafe && cafe.f.join() === 'cafe' && full.pois.length === 2 && full.pois.some((p) => p[2] === 'bench') && full.pois.some((p) => p[2] === 'bus_stop') && full.pois.every((p) => p.length === 3), JSON.stringify(full.pois));
  check('facilities: the school\'s ground, the station (subway, named), the platform line', full.grounds.length === 1 && full.grounds[0].k === 'school' && full.stations.length === 1 && full.stations[0].m === 'subway' && full.stations[0].n === 'Test Street' && full.platforms.length === 1 && full.platforms[0].p.length === 2 && !full.platforms[0].a);

  // ---- --add: the area's new parts onto the box bake
  fs.copyFileSync(F('core.json'), F('add.json'));
  await quiet(() => bakeMap({ ...base, area: F('area.json'), add: F('add.json') }));
  const add = read('add.json');
  const bi = core.roads.findIndex((r) => r.n === 'Brook Street'); // its cut end moves onto the junction (checked below)
  const same = ['buildings', 'roads', 'water', 'land', 'piers', 'parks', 'parking', 'plazas', 'rail', 'trees', 'signals', 'lamps']
    .every((k) => core[k].every((f, i) => (k === 'roads' && i === bi) || JSON.stringify(f) === JSON.stringify(add[k][i])));
  check('--add: every feature of the map is as it was, in its place, and its centre and generated time', same && JSON.stringify(core.center) === JSON.stringify(add.center) && core.generated === add.generated);
  const coreMain = core.roads.find((r) => r.n === 'Main Street'), cut = coreMain.p.at(-1)[0] > 0 ? coreMain.p.at(-1) : coreMain.p[0];
  const goes = add.roads.slice(core.roads.length).find((r) => r.n === 'Main Street');
  check('--add: Main Street goes on from the old cut point exactly', goes && [goes.p[0], goes.p.at(-1)].some((p) => p[0] === cut[0] && p[1] === cut[1]), `cut ${cut}, new ${goes && [goes.p[0], goes.p.at(-1)]}`);
  const cb = add.roads[bi], nb = add.roads.slice(core.roads.length).find((r) => r.n === 'Brook Street'), onJ = (p) => p[0] === 500.3 && p[1] === 120;
  check('--add: a way cut 0.3 m short of a junction now ends on it, the new piece starts there, both mark it', bi >= 0 && cb.p.length === core.roads[bi].p.length && onJ(cb.p.at(-1)) && (cb.x || []).includes(cb.p.length - 1) && nb && onJ(nb.p[0]) && (nb.x || []).every((k) => onJ(nb.p[k])) && (nb.x || []).includes(0), JSON.stringify([cb && cb.p.at(-1), cb && cb.x, nb && nb.p, nb && nb.x]));
  const gap = add.roads.filter((r) => r.n === 'Gap Street');
  check('--add: a street the map ends 1.2 m inside its edge goes on from that end', gap.length === 2 && JSON.stringify(gap[1].p[0]) === '[498.8,60]' && gap[1].p.at(-1)[0] === 640, JSON.stringify(gap.map((r) => r.p)));
  const mw = add.roads.slice(core.roads.length).filter((r) => r.c === 'motorway');
  check('--add: the motorway goes on from the core\'s edge to the corridor\'s end', mw.length === 1 && mw[0].p.some((p) => p[1] === -500) && Math.abs(Math.min(...mw[0].p.map((p) => p[1])) + 1560) < 1);
  check('--add: no end where the map\'s cut ways go on; the same ends as the fresh bake', !add.ends.some((q) => Math.hypot(q.p[0] - 500, q.p[1]) < 1.5 || Math.hypot(q.p[0], q.p[1] + 500) < 1.5) && add.ends.length === full.ends.length, `${add.ends.length} ends`);
  const keys = add.buildings.map((b) => JSON.stringify(b.p));
  check('--add: no building twice; the new ones those outside the core', new Set(keys).size === keys.length && add.buildings.length === full.buildings.length, `${add.buildings.length} vs ${full.buildings.length}`);
  check('--add: v2 fields for the whole', add.v === 2 && add.charted.length === 1 && Math.abs(area(add.charted[0]) - area(ring)) < 1 && add.parts.length === 3 && add.starts.length === 1 && add.bounds.minZ === full.bounds.minZ);
  const before = fs.readFileSync(F('add.json'), 'utf8'), asked = queries.length;
  await quiet(() => bakeMap({ ...base, area: F('area.json'), add: F('add.json') }));
  check('--add again: nothing left to add, nothing fetched, the file unchanged', fs.readFileSync(F('add.json'), 'utf8') === before && queries.length === asked);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
process.exit(failures ? 1 : 0);
