// One surface on each spot of road (docs/WORLD_STANDARD.md rule 1.7) on the four baked cities, built headless as their
// games build them: no place where two road surfaces lie on each other at the same height and at least one of them
// draws something of its own there (tools/road-overlaps.mjs: they fight for the pixels and the spot flashes), larger
// than LIMIT m2. The places a city keeps on purpose are listed in KEPT with the reason and printed, not judged; so is the
// plain asphalt that ribbons share in a junction box (the same colour both ways: the fight cannot be seen).
// One map with --city=<name> [--map=<city.json>] (npm run map:check). Also the short-split rule (MapData.mergeShortSplits)
// on a small map. Run: node --import ./test/helpers/dom-shim.mjs test/road-overlaps.mjs
import { checkMapOverlaps, formatOverlaps } from '../tools/road-overlaps.mjs';
import { mergeShortSplits } from '../src/world/MapData.js';
import { mapCities } from './helpers/cities.mjs';
import { prepareAtlanta, ATL_ROADS } from '../samples/atlanta-drive/dress.js';
import { CHI_ROADS } from '../samples/chicago-drive/dress.js';

const CITIES = { // each with its game's bridge options (standard section 2): the decks' heights decide what lies under what
  atlanta: { prepare: prepareAtlanta, roads: { cut: ATL_ROADS.cut } },
  chicago: { roads: { bridgeRules: CHI_ROADS.bridgeRules, bascule: CHI_ROADS.bascule } },
  nyc: { roads: { bridgeRules: true } },
  miami: { roads: { bridgeRules: true } },
};
/** Largest overlap a city may have (m2): none (the checker drops places under 0.5 m2, OVERLAP.minArea). */
const LIMIT = 0;
/** Places kept on purpose: { city: [[x, z, reason]] } in the bake frame (a place within 3 m is matched). */
const KEPT = {};

let failures = 0;
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); };

// the rule on a small map: an eye of two one-way ways, 40 m long, 11 m apart, becomes one two-way way; a wide one stays
{
  const eye = (d) => [{ c: 'secondary', o: 1, l: 2, n: 'A', x: [0, 3], p: [[40, 0], [30, -d], [10, -d], [0, 0]] }, { c: 'secondary', o: 1, l: 2, n: 'A', x: [0, 3], p: [[0, 0], [10, d], [30, d], [40, 0]] }];
  const narrow = eye(5.5), wide = eye(14);
  const n1 = mergeShortSplits(narrow), n2 = mergeShortSplits(wide);
  check('a short split around a small island is one two-way road, its lanes added up', n1 === 1 && narrow.length === 1 && !narrow[0].o && narrow[0].l === 4 && Math.abs(narrow[0].p[2][1]) < 0.01);
  check('a split around an island wider than SPLIT.minIsland keeps both carriageways', n2 === 0 && wide.length === 2);
}

for (const k of ['info', 'log', 'warn']) if (k !== 'log') console[k] = () => {};
const log = console.log;
console.log = () => {};
for (const { city, file } of mapCities(Object.keys(CITIES))) {
  const r = await checkMapOverlaps(file, CITIES[city] || {});
  const kept = KEPT[city] || [], keptBy = (p) => kept.find(([x, z]) => Math.hypot(p.x - x, p.z - z) < 3);
  const big = r.visible.filter((p) => p.area > LIMIT);
  const bad = big.filter((p) => !keptBy(p));
  log(formatOverlaps(city, r, 0));
  for (const p of big.filter(keptBy)) log(`  kept: ${p.area} m2 at bake (${p.x}, ${p.z}): ${keptBy(p)[2]}`);
  failures += bad.length ? 1 : 0;
  log(`${bad.length ? 'FAIL' : 'PASS'}  ${city}: no two road surfaces on each other over ${LIMIT} m2 (${bad.length} places${bad.length ? ': ' + bad.slice(0, 8).map((p) => `${p.area} m2 ${p.kind} at (${p.x}, ${p.z})`).join('; ') : ''})`);
}
console.log = log;
if (failures) { console.log(`${failures} failed`); process.exit(1); }
