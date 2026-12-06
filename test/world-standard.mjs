// The world standard (docs/WORLD_STANDARD.md, src/world/standard.js) on every baked city: no drivable road narrower
// than MIN_PAVED paved (MIN_PAVED_TWO_WAY two-way), no ramp narrower than its standard section unless the bake fitted
// a width (`w`) to the buildings beside it, no car-park lane, and no building footprint reaching into a paved width
// by more than BUILDING.sliver (tools/fit-roads.mjs measures it). Freeway carriageways that still overlap a way beside
// them are printed, not judged.
import fs from 'node:fs';
import { roadStyle } from '../src/world/RoadNetwork.js';
import { BUILDING, LINK, MIN_PAVED, MIN_PAVED_TWO_WAY, NOT_A_ROAD, ROAD } from '../src/world/standard.js';
import { roadOverlaps, besideOverlaps } from '../tools/fit-roads.mjs';

let failures = 0;
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); };
// a ramp's standard paved width, straight from the table: lanes (one: its `solo` width) plus both shoulders
const rampW = (r) => { const S = ROAD[r.c] || LINK, n = r.l || S.lanes[r.o ? 1 : 0]; return n * (n === 1 ? S.solo : S.lane) + (r.o ? S.shoulder[0] : S.shoulder[1]) + S.shoulder[1]; };
const where = (r) => `${r.c}${r.n ? ' ' + r.n : ''} at ${r.p[0].map(Math.round)}`;

const p = [[0, 0], [100, 0]], one = roadStyle({ c: 'trunk', o: 1, p }), two = roadStyle({ c: 'trunk', p });
check('a one-way trunk is an expressway (shoulders, no sidewalk); a two-way trunk a main road (sidewalks, no shoulders)',
  one.sh.every((v, i) => Math.abs(v - ROAD.trunk.oneway.shoulder[i]) < 1e-9) && !one.sidewalk && !two.sh[0] && !two.sh[1] && two.sidewalk === ROAD.trunk.walk);

for (const city of ['atlanta', 'nyc', 'miami', 'chicago']) {
  const data = JSON.parse(fs.readFileSync(new URL(`../samples/public/${city}/map/city.json`, import.meta.url), 'utf8'));
  const roads = data.roads.filter((r) => r && Array.isArray(r.p) && r.p.length >= 2);
  const narrow = [], ramps = [];
  for (const r of roads) {
    const st = roadStyle(r);
    if (st.minor && !st.drivable) continue;
    if (2 * st.hw < (st.oneway || st.minor ? MIN_PAVED : MIN_PAVED_TWO_WAY) - 1e-6) narrow.push(r);
    if (st.link && !r.w && 2 * st.hw < rampW(r) - 1e-6) ramps.push(r);
  }
  check(`${city}: no drivable road narrower than ${MIN_PAVED} m paved (${MIN_PAVED_TWO_WAY} m two-way)`, !narrow.length, narrow.length ? `${narrow.length}: ${where(narrow[0])}` : `${roads.length} ways`);
  check(`${city}: no ramp narrower than its standard without a fitted width`, !ramps.length, ramps.length ? `${ramps.length}: ${where(ramps[0])}` : '');
  const park = roads.filter((r) => r.c === 'service' && NOT_A_ROAD.test(r.sv || ''));
  check(`${city}: no car-park lane is a road`, !park.length, park.length ? `${park.length}` : '');
  const over = roadOverlaps(data), deep = over.filter((o) => o.over > BUILDING.sliver + 1e-6);
  check(`${city}: no building reaches more than ${BUILDING.sliver} m into a paved width`, !deep.length,
    deep.length ? `${deep.length}: ${where(deep[0].r)} by ${deep[0].over.toFixed(2)} m` : `${over.length} slivers, largest ${Math.max(0, ...over.map((o) => o.over)).toFixed(2)} m`);
  const beside = besideOverlaps(data);
  console.log(`info  ${city}: ${beside.length} freeway carriageways overlap a way beside them (largest ${Math.max(0, ...beside.map((o) => o.over)).toFixed(2)} m)`);
}

console.log(failures ? `\n${failures} world-standard check(s) FAILED` : '\nAll world-standard checks passed.');
process.exit(failures ? 1 : 0);
