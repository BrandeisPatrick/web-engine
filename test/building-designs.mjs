// Building designs (src/world/BuildingDesign.js): every city's design file is well formed and each record takes a
// footprint of its map (tools/building-designs.mjs check: a re-bake that renames or moves a building fails here), none
// that a landmark model (samples/shared/city-landmarks.js) stands in for; a
// record changes only its own building's style and the style's random draws stay in number and order; a building
// without a record keeps exactly the style it drew; a record's look reaches the style.
// node test/building-designs.mjs
import fs from 'node:fs';
import { buildingStyle } from '../src/world/Buildings.js';
import { designFor } from '../src/world/BuildingDesign.js';
import { FACADE, PBR } from '../src/world/FacadeTextures.js';
import { hashStr, mulberry32 } from '../src/world/geom.js';
import { checkDesigns, cityDesigns, footprints } from '../tools/building-designs.mjs';
import { claimLandmarks } from '../samples/shared/city-landmarks.js';

let failures = 0;
const check = (name, ok, got = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${got !== '' ? `  (${got})` : ''}`); };
const pub = new URL('../samples/public/', import.meta.url);
const cities = fs.readdirSync(pub).filter((c) => fs.existsSync(new URL(`${c}/map/designs.json`, pub)));
check('Atlanta has a design file', cities.includes('atlanta'), cities.join(', '));
for (const city of cities) {
  const { map, designs } = cityDesigns(city), bad = checkDesigns(map, designs);
  check(`${city}: ${designs.records.length} records well formed, each on the map`, bad.length === 0, bad.slice(0, 3).join('; '));
  const models = new URL(`${city}/landmarks/landmarks.json`, pub);
  if (!fs.existsSync(models)) continue;
  claimLandmarks(map, JSON.parse(fs.readFileSync(models)));
  const both = footprints(map).filter((f) => f.b._lm && designFor(designs, f.n, f.c[0], f.c[1]));
  check(`${city}: no record on a building a landmark model stands in for`, both.length === 0, both.map((f) => f.n).join(', '));
}

// the style with and without the designs, for every Atlanta footprint, from MapWorld's seed (a downtown's rules)
const RULES = { oldProb: () => 0.3, victorianProb: () => 0.02, storeProb: { prewar: 0.8, other: 0.5, curtain: 0.4 } };
const { map, designs } = cityDesigns('atlanta');
let same = 0, kept = 0, designed = 0, draws = 0;
for (const f of footprints(map)) {
  const seed = () => mulberry32(((hashStr(f.n) * 1e9) ^ (f.i * 2654435761)) >>> 0), ctx = { xb: f.c[0], zb: f.c[1] };
  const r0 = seed(), r1 = seed(), s0 = buildingStyle(f.b, f.h, f.area, r0, ctx, RULES), s1 = buildingStyle(f.b, f.h, f.area, r1, ctx, { ...RULES, designs });
  if (r0() === r1()) draws++;
  if (designFor(designs, f.n, f.c[0], f.c[1])) designed++;
  else { kept++; if (JSON.stringify(s0) === JSON.stringify(s1)) same++; }
}
check('the style draws the same number of random values with or without a record', draws === footprints(map).length, `${draws} of ${footprints(map).length}`);
check('every building without a record keeps exactly its style', same === kept && kept > 1500, `${same} of ${kept}; ${designed} designed`);

const style = (name) => { const f = footprints(map).find((q) => q.n === name); return buildingStyle(f.b, f.h, f.area, mulberry32(1), { xb: f.c[0], zb: f.c[1] }, { ...RULES, designs }); };
const candler = style('Candler Building'), equitable = style('Equitable Building'), library = style('Atlanta Central Library');
check('the Candler Building: pre-war stone, paired windows, shops, a cornice', candler.prewar && candler.pbr === PBR.GRANITE && candler.win === FACADE.PAIR && candler.store && candler.cornice);
check('the Equitable Building: a dark curtain wall of its era (spandrel panels)', equitable.curtain && equitable.glassVariant === 2 && Math.max(...equitable.glassTint) < 40, equitable.glassTint);
check('the Central Library: concrete without windows', library.pbr === PBR.CONCRETE_ROUGH && library.win === -1 && !library.prewar);
const r = designs.records.find((q) => !q.n);
check('an unnamed record takes only the footprint within 6 m, a named one its parts within 150 m',
  designFor(designs, '', r.at[0] + 4, r.at[1]) === r && !designFor(designs, '', r.at[0] + 7, r.at[1]) && !!designFor(designs, 'Healey Building', 69, 523) && !designFor(designs, 'Healey Building', 300, 523));
process.exit(failures ? 1 : 0);
