// The verge and the exits (docs/WORLD_STANDARD.md section 6), checked without a browser by tools/verge-check.mjs on
// every baked city as its demo builds it: a driver on a freeway or ramp sees no bare base ground beside the road (more
// than TOL m of it within 25 m of the paving, over more than BARE of the line), every ramp edge is guided (rail, barrier,
// wall, kerb, other paving or a delineator post: unguided at most UNGUIDED of the edges and no stretch over RUN m), and
// every exit's nose has its impact barrels. New York's demo
// leaves the freeway kit out (`roadside: false`: 600 m of expressway at the map's edge, and the kit's 0.9 MB download),
// so its ramps' guidance is printed, not judged.
// Run: node --import ./test/helpers/dom-shim.mjs test/verge.mjs
import { vergeCheck } from '../tools/verge-check.mjs';

const BARE = 0.005, UNGUIDED = 0.05, RUN = 30;
const NOKIT = new Set(['nyc']); // the demos built without the freeway kit
let failures = 0;
const check = (name, ok, got = '', judged = true) => { if (!ok && judged) failures++; console.log(`${ok ? 'PASS' : judged ? 'FAIL' : 'SEEN'}  ${name}${got !== '' ? `  (${got})` : ''}`); };
for (const city of ['atlanta', 'chicago', 'nyc', 'miami']) {
  const r = await vergeCheck(new URL(`../samples/public/${city}/map/city.json`, import.meta.url).pathname, { city, kit: !NOKIT.has(city) });
  const j = true, g = !NOKIT.has(city), long = r.ramps.places.filter((p) => p.m > RUN);
  console.log(`-- ${city}: ${r.lineM} m of freeway and ramp line, ${r.ramps.edgeM} m of ramp edge, ${r.gores.exits} exits, ${r.islands} islands`);
  check(`${city}: bare ground beside at most ${BARE * 100} % of the line`, r.bareM <= BARE * r.lineM, `${r.bareM} m${r.places.length ? `; ${r.places.slice(0, 3).map((p) => `${p.m} m at ${p.x},${p.z}`).join('; ')}` : ''}`, j);
  check(`${city}: streets: no bare ground within 15 m`, r.streets.bareM <= BARE * r.streets.lineM, `${r.streets.bareM} of ${r.streets.lineM} m`, j);
  check(`${city}: ramp edges unguided at most ${UNGUIDED * 100} %`, r.ramps.unguidedM <= UNGUIDED * r.ramps.edgeM, `${r.ramps.unguidedM} m`, g);
  check(`${city}: no unguided stretch over ${RUN} m`, !long.length, long.slice(0, 3).map((p) => `${p.m} m ${p.side} ${p.from}..${p.to}`).join('; '), g);
  check(`${city}: every exit's nose has its barrels`, !r.gores.unprotected.length, r.gores.unprotected.join(' '), j);
}
console.log(failures ? `\n${failures} FAILED` : '\nall passed');
process.exit(failures ? 1 : 0);
