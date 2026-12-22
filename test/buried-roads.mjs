// No road under the ground (docs/WORLD_STANDARD.md rule 2.1c) on the four baked cities, built headless as their games
// build them (tools/checks/buried-roads.mjs): along and across every drivable road, no ground, lawn, pond, car park or
// plaza drawn over its surface, and none standing over it just beside its edge with no wall or bank between. Before
// draped layers were cut along a cutting's outline, Atlanta had 138 places of the first. A known place (bake frame,
// within 10 m) is printed, not judged; each says why it is left. One map with --city=<name> [--map=<city.json>].
// Run: node --import ./test/helpers/dom-shim.mjs test/buried-roads.mjs
import { checkBuriedRoads, cityWorld, formatBuried } from '../tools/checks/buried-roads.mjs';
import { mapCities } from './helpers/cities.mjs';
import { onHills } from '../tools/checks/hills.mjs';

const KNOWN = {
  atlanta: [
    // drop 0.45 m: the ramp up to the Spring Techwood Connector, beside the end of the street's deck. Its 0.5 m wall
    // is drawn but has no collider: within 1.5 m of a deck a wall's collider stops at the deck's underside
    // (Cutting.js cutMeshes), 1.2 m under the street, which here is below the floor.
    [38.5, -569.9],
    // on the hills, drop 2 m in one sample: the wall between the Connector's two carriageways, 2 m apart in height by
    // Leonard Tate Street, ends a metre before the bank that takes over from it is level with the ground
    ...(onHills ? [[995.4, 954.4]] : []),
  ],
};

let failures = 0;
for (const k of ['info', 'warn']) console[k] = () => {};
const log = console.log;
console.log = () => {};
for (const { city, file } of mapCities(['atlanta', 'chicago', 'nyc', 'miami'])) {
  const r = await checkBuriedRoads(file, await cityWorld(city));
  log(formatBuried(city, r, 6));
  for (const kind of ['under', 'drop']) {
    const known = (p) => (KNOWN[city] || []).some(([x, z]) => Math.hypot(p.x - x, p.z - z) < 10), bad = r[kind].filter((p) => !known(p));
    if (bad.length) failures++;
    log(`${bad.length ? 'FAIL' : 'PASS'}  ${city}: ${kind === 'under' ? 'no ground drawn over a road' : 'no ground over a road beside its edge without a wall or bank'} (${bad.length} places, ${r[kind].length - bad.length} known)`);
  }
}
console.log = log;
if (failures) { console.log(`${failures} failed`); process.exit(1); }
