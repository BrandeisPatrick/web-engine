// Flat roads (docs/WORLD_STANDARD.md rule 1.12) on the four baked cities, built headless as their games build them:
// along both wheel tracks of every lane of every drivable road, ground and deck, every 0.5 m (tools/road-smoothness.mjs),
// no step a wheel meets over LIMIT.step and no change of grade over a car length over LIMIT.grade. The places found and
// not fixed yet are listed in KNOWN with the reason and printed, not judged; in Atlanta's cutting a place is judged
// against CUT_LIMIT instead (two ramps' pavings side by side at different heights, a ramp leaving the main line at its
// gore: printed). Where a wheel reads another height than the road drawn under it is printed (counts), not judged. One map with --city=<name> [--map=<city.json>] (npm run map:check).
// Run: node --import ./test/helpers/dom-shim.mjs test/road-smoothness.mjs
import { checkMapSmoothness, places, SMOOTH } from '../tools/road-smoothness.mjs';
import { mapCities } from './helpers/cities.mjs';
import { prepareAtlanta, ATL_ROADS } from '../samples/atlanta-drive/dress.js';
import { CHI_ROADS } from '../samples/chicago-drive/dress.js';

const CITIES = { // each with its game's road options: the decks' heights and the cutting decide the surface
  atlanta: { prepare: prepareAtlanta, roads: ATL_ROADS },
  chicago: { roads: CHI_ROADS },
  nyc: { roads: { bridgeRules: true } },
  miami: { roads: { bridgeRules: true } },
};
/** Largest step a wheel meets (m) and change of grade over SMOOTH.car m (standard 1.12). */
const LIMIT = { step: 0.01, grade: 0.05 };
/** Atlanta's cutting until its ramps' overlaps and gores are rounded (was not judged: 216 cm steps, 138 % changes of grade; then 7 cm, 10 %). */
const CUT_LIMIT = { step: 0.05, grade: 0.1 };
/**
 * Places found and not fixed yet: { city: { step|grade: [[x, z, reason]] } } in the bake frame (a place within 6 m is
 * matched). Two decks drawn over each other at different heights where a ramp leaves (the wheel rides the higher one,
 * then drops off its edge); a bend on a steep deck (the segments either side part off the centre); a kink where three
 * deck pieces meet (each piece's curve ends there); a sharp turn between two deck pieces; another deck's barrier
 * collider standing in a lane; the outer corner of a service drive's sharp bend (drawn past the paving the physics
 * reads, which ends round).
 */
const OVER = 'two decks drawn over each other where a ramp leaves', MEET = 'a kink where three deck pieces meet';
const BOX = 'a lower deck\'s barrier collider in the lane', STEEP = 'a bend on a 7 % deck: the segments either side part off the centre';
const BEND = 'the outer corner of a service drive\'s sharp bend, drawn past the paving the physics reads';
const TURN = 'a street deck turning 78 degrees into a narrower service deck: their square ends overlap at two heights (mitred, the wider end stood open beside the narrower)';
const KNOWN = {
  nyc: {
    step: [[-669.2, -161.7, STEEP], [-687, -157.2, OVER]],
    grade: [[-560.2, -119.1, MEET], [-563.3, -112.3, MEET], [-570.3, -101.1, MEET]],
  },
  chicago: {
    step: [[-700.9, 1420.8, TURN], [1209.2, -130.6, BOX], [1213.9, -134.4, BOX], [1195.1, -119.4, BOX], [1199.9, -123, BOX], [1186.3, -111.8, BOX], [1219.7, -139.1, BOX], [1294.2, -170.5, BOX], [1290.3, -164.7, OVER]],
    grade: [[-703.9, 1422.5, TURN]],
  },
  miami: {
    grade: [[-454, 448.3, MEET]],
  },
  atlanta: {
    step: [[1145.7, 548.6, OVER], [-292.1, 541.8, 'a garage ramp held level over a crossing up to where it comes down'],
      [-541.5, 1358.5, BEND], [-548.1, 1324.9, BEND], [-1177, -348, BEND], [-575.2, 1129, BEND]],
    grade: [[-293.7, 544.5, 'a garage ramp held level over a crossing up to where it comes down']],
  },
};

let failures = 0;
for (const k of ['info', 'log', 'warn']) if (k !== 'log') console[k] = () => {};
const log = console.log;
console.log = () => {};
for (const { city, file } of mapCities(Object.keys(CITIES))) {
  const r = await checkMapSmoothness(file, CITIES[city] || {});
  // (within 3 m of it: a hole in its outline is the cutting's too)
  const cut = r.world.net.surface && r.world.net.surface.cut, o = r.world.offset;
  const inCut = (p) => !!cut && [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]].some(([dx, dz]) => cut.inside(p.x + dx - o.x, p.z + dz - o.z));
  const km = (r.lines.reduce((a, l) => a + l.hP.length, 0) * SMOOTH.ds) / 1000;
  log(`${city}: ${r.lines.length} wheel tracks, ${km.toFixed(0)} km`);
  for (const kind of ['step', 'grade']) {
    const over = places(r.bumps[kind]).filter((p) => Math.abs(p.v) > LIMIT[kind]);
    const known = (p) => (KNOWN[city] || {})[kind]?.find(([x, z]) => Math.hypot(p.x - x, p.z - z) < 6);
    const loose = (p) => inCut(p) && Math.abs(p.v) <= CUT_LIMIT[kind], cut = over.filter((p) => !known(p) && loose(p)), kept = over.filter(known), bad = over.filter((p) => !known(p) && !loose(p));
    const unit = (p) => (kind === 'step' ? `${(p.v * 100).toFixed(1)} cm` : `${(p.v * 100).toFixed(1)} %`);
    for (const p of kept) log(`  known: ${unit(p)} ${p.name} at bake (${p.x}, ${p.z}): ${known(p)[2]}`);
    for (const [x, z, why] of (KNOWN[city] || {})[kind] || []) if (!kept.some((p) => Math.hypot(p.x - x, p.z - z) < 6)) log(`  no longer found (take it out of KNOWN): ${kind} at (${x}, ${z}): ${why}`);
    if (cut.length) log(`  in the cutting, under ${unit({ v: CUT_LIMIT[kind] })}: ${cut.length} places, worst ${cut.slice(0, 4).map((p) => `${unit(p)} at (${p.x}, ${p.z})`).join('; ')}`);
    failures += bad.length ? 1 : 0;
    const what = kind === 'step' ? `no step over ${LIMIT.step * 100} cm` : `no change of grade over ${LIMIT.grade * 100} % in ${SMOOTH.car} m`;
    log(`${bad.length ? 'FAIL' : 'PASS'}  ${city}: ${what} (${bad.length} places${bad.length ? ': ' + bad.slice(0, 8).map((p) => `${unit(p)} ${p.bridge ? 'deck' : 'ground'} ${p.name} at (${p.x}, ${p.z})`).join('; ') : ''})`);
  }
  const off = places(r.bumps.drawn).filter((p) => p.v !== null && Math.abs(p.v) > 0.05);
  log(`      ${city}: ${off.length} places where a wheel reads over 5 cm off the road drawn (not judged): ${off.slice(0, 4).map((p) => `${p.v.toFixed(2)} m at (${p.x}, ${p.z})`).join('; ')}`);
}
console.log = log;
if (failures) { console.log(`${failures} failed`); process.exit(1); }
