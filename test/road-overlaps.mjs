// One surface on each spot of road (docs/WORLD_STANDARD.md rule 1.7) on the four baked cities, built headless as their
// games build them: no place where two road surfaces lie on each other at the same height and at least one of them
// draws something of its own there (tools/road-overlaps.mjs: they fight for the pixels and the spot flashes), larger
// than LIMIT m2. The places a city keeps on purpose are listed in KEPT with the reason and printed, not judged; so is the
// plain asphalt that ribbons share in a junction box (the same colour both ways: the fight cannot be seen).
// One map with --city=<name> [--map=<city.json>] (npm run map:check). Also the short-split rule (MapData.mergeShortSplits)
// on a small map. And on each city the road plan let go of at the first update (RoadNetwork.dropPlan): every tile drawn
// again from what it keeps is the same to the bit, and the ground under the wheels reads the same.
// Run: node --import ./test/helpers/dom-shim.mjs test/road-overlaps.mjs
import { checkMapOverlaps, formatOverlaps } from '../tools/road-overlaps.mjs';
import { mergeShortSplits } from '../src/world/MapData.js';
import { mapCities } from './helpers/cities.mjs';
import { prepareAtlanta, ATL_ROADS } from '../samples/atlanta-drive/dress.js';
import { CHI_ROADS } from '../samples/chicago-drive/dress.js';

const CITIES = { // each with its game's bridge options (standard section 2): the decks' heights decide what lies under what
  atlanta: { prepare: prepareAtlanta, roads: { cut: ATL_ROADS.cut } },
  chicago: { roads: { bridgeRules: CHI_ROADS.bridgeRules, cut: CHI_ROADS.cut, bascule: CHI_ROADS.bascule } },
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

/** The plan let go of (MapWorld._dropLoadScratch): -> [tiles differing, of; ground reads differing, of]. */
function planDropped(world) {
  const tiles = [], P = [];
  world.group.traverse((m) => { if (m.isMesh && m.name === 'roads') tiles.push(m); });
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const e of world.net.list) for (let i = 0; i + 1 < e.pts.length; i++) { // on each road segment: its middle, its edge, past it
    const a = e.pts[i], b = e.pts[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, y = (e.hs ? e.hs[i] : 0) + 0.5;
    for (const off of [0, e.st.hw * 0.9, -e.st.hw - 1.5]) { const u = rnd(); P.push([a[0] + dx * u - (dz / L) * off, a[1] + dz * u + (dx / L) * off, y]); }
  }
  const B = world.bounds, out = { mu: 0, crr: 0, tag: '' };
  for (let i = 0; i < 20000; i++) P.push([B.minX + rnd() * (B.maxX - B.minX), B.minZ + rnd() * (B.maxZ - B.minZ), rnd() * 30]);
  const read = () => P.map(([x, z, y]) => [world.getGroundHeight(x, z), world.getGroundHeight(x, z, y, 0.35), world.carriagewayAt(x, z), world.surfaceAt(x, z, out).tag]);
  const before = read();
  world._dropLoadScratch();
  const after = read(), same = (a, b) => a && b && a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
  // (the roads are packed on a grid of 1/65536 m: a height or a share of the carriageway within 0.003 is the same)
  const alike = (a, b) => a.every((v, i) => Object.is(v, b[i]) || (typeof v === 'number' && Math.abs(v - b[i]) < 3e-3));
  const bad = tiles.filter((m) => {
    const t = m.userData.tile, Bf = world.net.paving.drain(t.minX, t.minZ, t.maxX, t.maxZ), g = Bf && world._roadMesh(Bf, t).geometry, h = m.geometry;
    return !g || !same(g.index.array, h.index.array) || Object.keys(h.attributes).some((k) => !same(g.attributes[k] && g.attributes[k].array, h.attributes[k].array));
  });
  return [bad.length, tiles.length, after.filter((v, i) => !alike(v, before[i])).length, P.length];
}

for (const k of ['info', 'log', 'warn']) if (k !== 'log') console[k] = () => {};
const log = console.log;
console.log = () => {};
for (const { city, file } of mapCities(Object.keys(CITIES))) {
  let dropped;
  const r = await checkMapOverlaps(file, { ...CITIES[city], after: (w) => { dropped = planDropped(w); } });
  const [bt, nt, bg, ng] = dropped;
  failures += bt || bg ? 1 : 0;
  log(`${bt || bg ? 'FAIL' : 'PASS'}  ${city}: the road plan let go of, ${nt - bt} of ${nt} tiles drawn again the same, ${ng - bg} of ${ng} ground reads the same`);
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
