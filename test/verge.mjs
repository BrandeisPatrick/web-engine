// The verge and the exits (docs/WORLD_STANDARD.md section 6), checked without a browser by tools/verge-check.mjs on
// every baked city as its demo builds it: a driver on a freeway or ramp sees no bare base ground beside the road (more
// than TOL m of it within 25 m of the paving, over more than BARE of the line), every ramp edge is guided (rail, barrier,
// wall, kerb, other paving or a delineator post: unguided at most UNGUIDED of the edges and no stretch over RUN m), and
// every exit's nose has its impact barrels. New York's demo
// leaves the freeway kit out (`roadside: false`: 600 m of expressway at the map's edge, and the kit's 0.9 MB download),
// so its ramps' guidance is printed, not judged.
// Run: node --import ./test/helpers/dom-shim.mjs test/verge.mjs
import { bareGround } from '../src/world/BareGround.js';
import { RBIT } from '../src/world/RoadNetwork.js';
import { vergeCheck } from '../tools/verge-check.mjs';

const BARE = 0.005, UNGUIDED = 0.05, RUN = 30;
const NOKIT = new Set(['nyc']); // the demos built without the freeway kit
let failures = 0;
const check = (name, ok, got = '', judged = true) => { if (!ok && judged) failures++; console.log(`${ok ? 'PASS' : judged ? 'FAIL' : 'SEEN'}  ${name}${got !== '' ? `  (${got})` : ''}`); };
for (const city of ['atlanta', 'chicago', 'nyc', 'miami']) {
  const r = await vergeCheck(new URL(`../samples/public/${city}/map/city.json`, import.meta.url).pathname, { city, kit: !NOKIT.has(city) });
  const j = true, g = !NOKIT.has(city), long = r.ramps.places.filter((p) => p.m > RUN);
  // Trimmed games read the three binary masks from bits. Exercise direct queries before a
  // map tool asks for a whole byte plane, then verify every byte and a second trim.
  const v = r.world.verge;
  if (v) {
    const fields = ['data', 'grav', 'rough'];
    const planes = fields.map(key => v[key]);
    const samples = Array.from({ length: 400 }, (_, i) => [
      v.rect.x0 + ((i * 997) % (v.nx + 2) - 0.5) * v.cell,
      v.rect.z0 + ((i * 719) % (v.nz + 2) - 0.5) * v.cell,
    ]);
    const read = ([x, z]) => v.concreteAt(x, z) + '/' + v.grassAt(x, z);
    const expected = samples.map(read);
    v.pack();
    check(city + ': packed verge surface queries', samples.every((p, i) => read(p) === expected[i]));
    check(city + ': verge bit planes round-trip', fields.every((key, i) => {
      const restored = v[key];
      return restored.length === planes[i].length && restored.every((b, k) => b === planes[i][k]);
    }));
    v.pack();
    check(city + ': repacked verge surface queries', samples.every((p, i) => read(p) === expected[i]));
  }
  console.log(`-- ${city}: ${r.lineM} m of freeway and ramp line, ${r.ramps.edgeM} m of ramp edge, ${r.gores.exits} exits, ${r.islands} islands`);
  check(`${city}: bare ground beside at most ${BARE * 100} % of the line`, r.bareM <= BARE * r.lineM, `${r.bareM} m${r.places.length ? `; ${r.places.slice(0, 3).map((p) => `${p.m} m at ${p.x},${p.z}`).join('; ')}` : ''}`, j);
  check(`${city}: streets: no bare ground within 15 m`, r.streets.bareM <= BARE * r.streets.lineM, `${r.streets.bareM} of ${r.streets.lineM} m`, j);
  check(`${city}: ramp edges unguided at most ${UNGUIDED * 100} %`, r.ramps.unguidedM <= UNGUIDED * r.ramps.edgeM, `${r.ramps.unguidedM} m`, g);
  check(`${city}: no unguided stretch over ${RUN} m`, !long.length, long.slice(0, 3).map((p) => `${p.m} m ${p.side} ${p.from}..${p.to}`).join('; '), g);
  check(`${city}: every exit's nose has its barrels`, !r.gores.unprotected.length, r.gores.unprotected.join(' '), j);
  // no delineator post stands in front of a guardrail (within 1.6 m of a rail module's line): a rail guides that edge
  // already (one stood 1 m in front of the island rail's terminal at Atlanta's John Wesley Dobbs Avenue exit)
  const items = (r.world.roadside && r.world.roadside.plan && r.world.roadside.plan.items) || [], o = r.world.offset, meta = r.world.roadside ? r.world.roadside.kit.pieces : {};
  const rails = items.filter((it) => /^guardrail/.test(it.p)).map((it) => { const L = meta[it.p].meta.L * it.sz; return [it.x, it.z, it.x - Math.sin(it.yaw) * L, it.z - Math.cos(it.yaw) * L]; });
  const posts = items.filter((it) => it.p === 'delineator' && rails.some(([ax, az, bx, bz]) => { const ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((it.x - ax) * ex + (it.z - az) * ez) / (ex * ex + ez * ez || 1))); return Math.hypot(it.x - ax - ex * t, it.z - az - ez * t) < 1.6; }));
  check(`${city}: no delineator in front of a guardrail`, !posts.length, posts.slice(0, 3).map((it) => `${Math.round(it.x + o.x)},${Math.round(it.z + o.z)}`).join('; '), g);
}
// A dense row of houses: a paved block, or lawns where the houses have gardens; open country begins as far from both.
{
  const row = (bits) => {
    const w = 160, raster = { minX: 0, minZ: 0, w, h: w, res: 1, row(k, line) { line.fill(0); for (let i = 0; i < w; i++) if (k > 60 && k < 80 && i > 20 && i < 140 && i % 15 > 3) line[i] = bits; return line; } };
    const { data, rough } = bareGround({ grid: { x0: 0, z0: 0, nx: 40, nz: 40, C: 4 }, bounds: { minX: 0, minZ: 0, maxX: w, maxZ: w }, mapped: true, uses: [], covers: [], rails: [], outline: null, within: null, raster, bits: { building: RBIT.BUILDING, garden: RBIT.SETBACK, road: RBIT.ROAD | RBIT.SERVICE } });
    return { paved: data.filter(Boolean).length, rough: Array.from(rough).join('') };
  };
  const block = row(RBIT.BUILDING), homes = row(RBIT.BUILDING | RBIT.SETBACK);
  check('a dense block is paved, a row of houses with gardens is not', block.paved > 100 && homes.paved === 0, `${block.paved} and ${homes.paved} cells`);
  check('no rough land closer to the houses for it', block.rough === homes.rough && block.rough.includes('255'));
}
console.log(failures ? `\n${failures} FAILED` : '\nall passed');
process.exit(failures ? 1 : 0);
