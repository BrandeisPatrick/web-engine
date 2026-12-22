// Flat roads (docs/WORLD_STANDARD.md rule 1.12) on the four baked cities, built headless as their games build them:
// along both wheel tracks of every lane of every drivable road, ground and deck, every 0.5 m (tools/road-smoothness.mjs),
// no step a wheel meets over LIMIT.step and no change of grade over a car length over LIMIT.grade. The places found and
// not fixed yet are listed in KNOWN with the reason and printed, not judged; in Atlanta's cutting a place is judged
// against CUT_LIMIT instead (two ramps' pavings side by side at different heights, a ramp leaving the main line at its
// gore: printed). Differences between the wheels and the mesh are reported. In Atlanta the two must be on the same
// level. A shoulder vertex at street height once removed a bridge over the Downtown Connector from the road mesh.
// Rule 1.13 too (bends in tools/road-smoothness.mjs): a main road's centre line (motorway to tertiary, a class with
// BENDS.km or more) bends over ALIGN.bend degrees in a metre at most BENDS.main times a km; the other classes and the
// notches (two ways' ends meeting on different lines) are printed. One map with --city=<name> [--map=<city.json>]
// (npm run map:check).
// Run: node --import ./test/helpers/dom-shim.mjs test/road-smoothness.mjs [--city=atlanta]
import { checkMapSmoothness, places, SMOOTH, bends } from '../tools/road-smoothness.mjs';
import { mapCities } from './helpers/cities.mjs';
import { onHills } from '../tools/checks/hills.mjs';
import { ALIGN } from '../src/world/standard.js';
import { prepareAtlanta, ATL_ROADS } from '../samples/atlanta-drive/dress.js';
import { CHI_ROADS } from '../samples/chicago-drive/dress.js';

const CITIES = { // each with its game's road options: the decks' heights and the cutting decide the surface
  atlanta: { prepare: prepareAtlanta, roads: { ...ATL_ROADS, viaduct: true, relief: true } },
  chicago: { roads: CHI_ROADS },
  nyc: { roads: { bridgeRules: true } },
  miami: { roads: { bridgeRules: true } },
};
/** Largest step a wheel meets (m) and change of grade over SMOOTH.car m (standard 1.12). */
const LIMIT = { step: 0.01, grade: 0.05 };
/**
 * Bends per km of a main road's centre line (rule 1.13): before the easing Chicago's tertiary roads had 5.5, Miami's
 * trunk roads 4.9, Atlanta's trunk and tertiary roads 4.1 and 3.7; after it at most 1.6 (Miami's trunk roads: corners
 * left as mapped beside a building).
 */
const BENDS = { main: 3, km: 1, classes: /^(motorway|trunk|primary|secondary|tertiary)$/ };
/**
 * On a city's real hills (--terrain): the ground is drawn on a 5 m lattice, so a street that climbs across it meets its
 * facets (1 to 2 cm, a change of grade every 5 m), and the real streets climb at 10 % onto level ones. Judged there
 * against these: the roads, and the service ways and driveways (step in m, change of grade over SMOOTH.car m).
 */
const HILL_LIMIT = { step: [0.03, 0.05], grade: [0.08, 0.12] };
/** Atlanta's cutting until its ramps' overlaps and gores are rounded (was not judged: 216 cm steps, 138 % changes of grade; then 7 cm, 10 %). */
const CUT_LIMIT = { step: 0.05, grade: 0.1 };
/**
 * Places found and not fixed yet: { city: { step|grade: [[x, z, reason]] } } in the bake frame (a place within 6 m is
 * matched). Two decks drawn over each other at different heights where a ramp leaves (the wheel rides the higher one,
 * then drops off its edge); a bend on a steep deck (the segments either side part off the centre); a kink where three
 * deck pieces meet (each piece's curve ends there); a sharp turn between two deck pieces; the outer corner of a service
 * drive's sharp bend (drawn past the paving the physics reads, which ends round).
 */
const OVER = 'two decks drawn over each other where a ramp leaves', MEET = 'a kink where three deck pieces meet';
const STEEP = 'a bend on a 7 % deck: the segments either side part off the centre';
const BEND = 'the outer corner of a service drive\'s sharp bend, drawn past the paving the physics reads';
const TURN = 'a street deck turning 78 degrees into a narrower service deck: their square ends overlap at two heights (mitred, the wider end stood open beside the narrower)';
const KNOWN = {
  nyc: {
    step: [[-669.2, -161.7, STEEP], [-687, -157.2, OVER]],
    grade: [[-560.2, -119.1, MEET], [-563.3, -112.3, MEET], [-570.3, -101.1, MEET]],
  },
  chicago: {
    step: [[-700.9, 1420.8, TURN]],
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

/** The same on the hills. */
const JOG = 'an 8 m piece of the street\'s bridge over I-285 set 45 degrees across the pieces either side of it, as mapped, on a 6 % grade';
const FOOT = 'a street at 9 to 10 % coming onto a level one 5 m from a deck\'s end: the lattice rounds it over one cell';
const YARD = 'a driveway climbing off a street cut into the slope, 1 m in 7';
const DIP = (street) => `a lowest point of the Connector's floor, dug to clear ${street}: 5 to 6 % down, then as much up`;
const HILL_KNOWN = onHills ? {
  atlanta: {
    step: [[8126.3, -1132.8, JOG], [8132.6, -1136.8, JOG], [388.4, 422.1, BEND],
      [1014.7, 972.9, 'a wheel leaving the foot of Leonard Tate Street\'s deck for the ramp beside it']],
    grade: [[2.9, -2882.6, FOOT], [-18.6, -3475.4, FOOT], [-172.7, 716.6, 'a deck coming down at 10 % onto a street that climbs at 7 %'],
      [1075.9, 155.8, DIP('Ellis Street')], [1086.3, 151.9, DIP('Ellis Street')], [225.5, -734.2, DIP('Ted Turner Drive')], [219.7, -725.9, DIP('Ted Turner Drive')],
      [-77.3, -2914, DIP('14th Street')], [-87.3, -2913.9, DIP('14th Street')],
      [336, 1517.1, 'a service bridge 25 m long between two streets\' decks 1.3 m apart in height'], [23.2, -1775.9, YARD], [750.5, -2750.2, YARD]],
  },
} : {};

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
    const limit = (p) => (r.world.net.hilly ? HILL_LIMIT[kind][p.cls === 'service' ? 1 : 0] : LIMIT[kind]);
    const all = places(r.bumps[kind]), over = all.filter((p) => Math.abs(p.v) > limit(p));
    const known = (p) => [...((KNOWN[city] || {})[kind] || []), ...((HILL_KNOWN[city] || {})[kind] || [])].find(([x, z]) => Math.hypot(p.x - x, p.z - z) < 6);
    const loose = (p) => inCut(p) && Math.abs(p.v) <= CUT_LIMIT[kind], cut = over.filter((p) => !known(p) && loose(p)), kept = over.filter(known), bad = over.filter((p) => !known(p) && !loose(p));
    const unit = (p) => (kind === 'step' ? `${(p.v * 100).toFixed(1)} cm` : `${(p.v * 100).toFixed(1)} %`);
    for (const p of kept) log(`  known: ${unit(p)} ${p.name} at bake (${p.x}, ${p.z}): ${known(p)[2]}`);
    for (const [x, z, why] of ((onHills ? HILL_KNOWN : KNOWN)[city] || {})[kind] || []) if (!kept.some((p) => Math.hypot(p.x - x, p.z - z) < 6)) log(`  no longer found (take it out of KNOWN): ${kind} at (${x}, ${z}): ${why}`);
    if (cut.length) log(`  in the cutting, under ${unit({ v: CUT_LIMIT[kind] })}: ${cut.length} places, worst ${cut.slice(0, 4).map((p) => `${unit(p)} at (${p.x}, ${p.z})`).join('; ')}`);
    failures += bad.length ? 1 : 0;
    const most = r.world.net.hilly ? HILL_LIMIT[kind].map((v) => v * 100).join(' / ') : LIMIT[kind] * 100;
    const what = kind === 'step' ? `no step over ${most} cm` : `no change of grade over ${most} % in ${SMOOTH.car} m`;
    if (r.world.net.hilly) log(`      ${city}: over the flat cities' ${kind === 'step' ? `${LIMIT.step * 100} cm` : `${LIMIT.grade * 100} %`}: ${all.filter((p) => Math.abs(p.v) > LIMIT[kind]).length} places (not judged)`);
    log(`${bad.length ? 'FAIL' : 'PASS'}  ${city}: ${what} (${bad.length} places${bad.length ? ': ' + bad.slice(0, 8).map((p) => `${unit(p)} ${p.bridge ? 'deck' : 'ground'} ${p.name} at (${p.x}, ${p.z})`).join('; ') : ''})`);
  }
  const b = bends(r.world), per = ([g, G]) => `${g} ${(G.bends / G.km).toFixed(2)} (${G.km.toFixed(0)} km)`;
  const judged = ([g, G]) => BENDS.classes.test(g) && G.km >= BENDS.km, main = Object.entries(b.groups).filter(judged), over = main.filter(([, G]) => G.bends / G.km > BENDS.main);
  failures += over.length ? 1 : 0;
  log(`${over.length ? 'FAIL' : 'PASS'}  ${city}: main roads under ${BENDS.main} bends over ${ALIGN.bend} deg in a metre per km (${main.map(per).join(', ')})`);
  log(`      ${city}: the other classes: ${Object.entries(b.groups).filter((e) => !judged(e)).map(per).join(', ')}; ${b.notches.length} notches (not judged)`);
  if (city === 'atlanta') {
    // Check every sample before grouping. A nearby missing triangle must not hide a jump to another level.
    const wrongLevel = r.bumps.drawn.filter(p => p.v !== null && Math.abs(p.v) > SMOOTH.deckStep);
    failures += wrongLevel.length ? 1 : 0;
    const at = wrongLevel.slice(0, 4).map(p => `${p.name} at (${p.x}, ${p.z}) off by ${p.v.toFixed(2)} m`);
    log(`${wrongLevel.length ? 'FAIL' : 'PASS'}  ${city}: wheels within one deck step of the rendered road (${wrongLevel.length} samples over ${SMOOTH.deckStep} m) ${at.join(', ')}`.trim());
  }
  const off = places(r.bumps.drawn).filter((p) => p.v !== null && Math.abs(p.v) > 0.05);
  log(`      ${city}: ${off.length} places where a wheel reads over 5 cm off the road drawn (not judged): ${off.slice(0, 4).map((p) => `${p.v.toFixed(2)} m at (${p.x}, ${p.z})`).join('; ')}`);
}
console.log = log;
if (failures) { console.log(`${failures} failed`); process.exit(1); }
