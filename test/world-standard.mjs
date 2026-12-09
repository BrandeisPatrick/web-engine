// The world standard (docs/WORLD_STANDARD.md, src/world/standard.js) on every baked city: no drivable road narrower
// than MIN_PAVED paved (MIN_PAVED_TWO_WAY two-way), no ramp narrower than its standard section unless the bake fitted
// a width (`w`) to the buildings beside it, no car-park lane, and no building footprint reaching into a paved width
// by more than BUILDING.sliver (tools/fit-roads.mjs measures it), no freeway-class way paved narrower than its lanes at
// the standard lane width, and a freeway's main line continuous (every motorway end meets another road's end unless it
// is at the map's edge). Freeway carriageways that still overlap a way beside them are printed, not judged.
import { roadStyle } from '../src/world/RoadNetwork.js';
import { BRIDGE, BUILDING, FREEWAY, LINK, MIN_PAVED, MIN_PAVED_TWO_WAY, NOT_A_ROAD, ROAD } from '../src/world/standard.js';
import { roadOverlaps, besideOverlaps, fitRoads, lanesWidth } from '../tools/fit-roads.mjs';
import { ringRegion } from '../tools/bake-map.mjs';
import { mapCities } from './helpers/cities.mjs';

let failures = 0;
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); };
// a ramp's standard paved width, straight from the table: lanes (one: its `solo` width) plus both shoulders
const rampW = (r) => { const S = ROAD[r.c] || LINK, n = r.l || S.lanes[r.o ? 1 : 0]; return n * (n === 1 ? S.solo : S.lane) + (r.o ? S.shoulder[0] : S.shoulder[1]) + S.shoulder[1]; };
const where = (r) => `${r.c}${r.n ? ' ' + r.n : ''} at ${r.p[0].map(Math.round)}`;

const p = [[0, 0], [100, 0]], ex = roadStyle({ c: 'trunk', o: 1, ex: 1, p }), one = roadStyle({ c: 'trunk', o: 1, p }), two = roadStyle({ c: 'trunk', p });
const street = (s) => !s.sh[0] && !s.sh[1] && s.sidewalk === ROAD.trunk.walk;
check('a one-way trunk the map calls an expressway (ex) has shoulders and no sidewalk; any other trunk is a main road (sidewalks, no shoulders)',
  ex.sh.every((v, i) => Math.abs(v - ROAD.trunk.oneway.shoulder[i]) < 1e-9) && !ex.sidewalk && street(one) && street(two));

const station = { p: [[40, 3], [60, 3], [60, 30], [40, 30]], h: 17 }, fw = { p: [[0, 0], [100, 0]], c: 'motorway', l: 6, o: 1 };
fitRoads({ roads: [fw], buildings: [station] });
check('a freeway keeps its lanes under a building: the building is raised over it', fw.l === 6 && 2 * roadStyle(fw).hw >= lanesWidth(fw) && station.mh === BRIDGE.clear.road);

for (const { city, map: data } of mapCities(['atlanta', 'nyc', 'miami', 'chicago'])) { // one with --city= [--map=]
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
  const fw = roads.filter((r) => FREEWAY.test(r.c)), thin = fw.filter((r) => 2 * roadStyle(r).hw < lanesWidth(r) - 1e-6);
  check(`${city}: no freeway-class way paved narrower than its lanes`, !thin.length, thin.length ? `${thin.length}: ${where(thin[0])}` : `${fw.length} ways`);
  // a motorway's end meets another way's end: a freeway way, or the street it becomes; or it lies within BUILDING.edge
  // of the map's box or its charted outline (New York's Lincoln Tunnel Expressway dives into its tunnel 10 m inside the box)
  const B = data.bounds, m = BUILDING.edge, C = data.charted && ringRegion(data.charted);
  const edge = (q) => (C ? !C.inside(q[0], q[1]) || C.edges.dist(q[0], q[1], m) <= m : q[0] < B.minX + m || q[0] > B.maxX - m || q[1] < B.minZ + m || q[1] > B.maxZ - m);
  const ends = roads.filter((r) => !roadStyle(r).minor).flatMap((r) => [r.p[0], r.p[r.p.length - 1]]);
  const open = fw.filter((r) => r.c === 'motorway').flatMap((r) => [r.p[0], r.p[r.p.length - 1]])
    .filter((q) => !edge(q) && ends.filter((e) => Math.hypot(e[0] - q[0], e[1] - q[1]) <= 1).length < 2);
  check(`${city}: every motorway end meets another road or the map's edge`, !open.length, open.length ? `${open.length}: ${open.slice(0, 3).map((q) => q.map(Math.round)).join(' | ')}` : '');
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
