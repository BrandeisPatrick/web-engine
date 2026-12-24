// The walls a building leaves out because a taller neighbour stands against them (world/Buildings.js, style.massing): only
// where one stands along the whole wall. A neighbour along most of a long wall once took all of it, and the rest was open to
// the alley beside (Chicago's Holden Court: 11 m of a 58 m wall; 355 walls in the four cities with over 5 m).
// Run: node test/party-walls.mjs
import { BuildingBuilder, BuildingHeights } from '../src/world/Buildings.js';
import { mulberry32 } from '../src/world/geom.js';

let failures = 0;
const check = (name, ok, note = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${note !== '' ? `  (${note})` : ''}`); };
const box = (x0, z0, x1, z1, h) => ({ p: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], h, t: 'office' });
/** Square metres of the wall drawn on the plane z = 0 of a 60 x 20 x 24 m building behind it (its wall looks at -Z), beside these neighbours. */
function wall(neighbours) {
  const list = [box(0, 0, 60, 20, 24), ...neighbours], at = { region: { minX: -50, maxX: 150, minZ: -80, maxZ: 80 } };
  const plan = new BuildingBuilder(at.region, { grid: false }), fps = list.map((b) => plan.footprint(b)), B = new BuildingBuilder(at.region, { baseGrid: [1, 1], detailGrid: [1, 1], nearDetail: false, streetAt: (x, z) => z > 20, style: { massing: true }, heights: new BuildingHeights(fps) });
  B.add(list[0], mulberry32(5));
  let area = 0;
  for (const g of [...B.base, ...B.cells.map((q) => q.far)]) for (let i = 0; i < g.ni; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => g.idx[i + k] * 3), P = g.pos;
    if ([a, b, c].every((v) => Math.abs(P[v + 2]) < 0.02 && P[v + 1] < 27)) area += Math.abs((P[b] - P[a]) * (P[c + 1] - P[a + 1]) - (P[c] - P[a]) * (P[b + 1] - P[a + 1])) / 2;
  }
  return Math.round(area);
}
const free = wall([]), all = wall([box(-5, -30, 65, 0, 40)]), most = wall([box(11, -30, 65, 0, 40)]), low = wall([box(-5, -30, 65, 0, 10)]);
check('a wall with nothing before it is drawn', free > 60 * 24 * 0.9, `${free} m2`);
check('a taller neighbour along all of it: no wall', all < 60, `${all} m2`);
check('a taller neighbour along most of it: the wall is there for the rest', most > 60 * 24 * 0.9, `${most} m2`);
check('a lower neighbour along all of it: the wall over its roof', low > 60 * 13 && low < 60 * 17, `${low} m2`);
console.log(failures ? `${failures} checks failed` : 'party walls ok');
process.exit(failures ? 1 : 0);
