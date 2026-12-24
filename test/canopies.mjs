// Open roofs (a filling station's canopy, a carport): the heights the map gives none for (MapData.js fitCanopies) and their
// posts (Buildings.js canopyPosts): on the ground, under the slab, inside the outline.
// Run: node --import ./test/helpers/dom-shim.mjs test/canopies.mjs
import fs from 'node:fs';
import { fitCanopies } from '../src/world/MapData.js';
import { BuildingBuilder } from '../src/world/Buildings.js';
import { bareGround } from '../src/world/BareGround.js';
import { pointInPoly, mulberry32 } from '../src/world/geom.js';

let failures = 0;
const check = (name, ok, note = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${note !== '' ? `   (${note})` : ''}`); };
const box = (x, z, w, d) => [[x, z], [x + w, z], [x + w, z + d], [x, z + d]];
const list = [
  { p: box(0, 0, 20, 10), h: 3.2, mh: 2.2, t: 'roof' }, { p: box(40, 0, 6, 5), h: 3.1, mh: 2.1, t: 'roof' }, { p: box(80, 0, 30, 5), h: 3.9, mh: 2.9, t: 'carport' },
  { p: box(120, 0, 20, 10), h: 6, mh: 5, t: 'roof' }, { p: box(160, 0, 20, 10), h: 4.2, t: 'roof' }, { p: box(200, 0, 20, 10), h: 4, mh: 3, t: 'yes' },
];
fitCanopies(list);
check('a wide roof: a filling station canopy', list[0].mh === 4.6 && list[0].h === 5.3);
check('a small one and a carport: thin, at a person\'s height and more', list.slice(1, 3).every((b) => b.mh >= 2.4 && b.mh <= 3 && b.h - b.mh === 0.25));
check('a height of the map\'s own, a roof on the ground and another building stay', list[3].h === 6 && list[3].mh === 5 && list[4].mh === undefined && list[5].h === 4 && list[5].mh === 3);
fitCanopies(list); check('done again nothing moves', list[0].mh === 4.6 && list[1].h - list[1].mh === 0.25);

/** The corners (x, y, z) a building's shell has under its slab. */
const under = (b) => {
  const B = new BuildingBuilder({}); B.add(b, mulberry32(3));
  const out = []; for (const G of B.base) for (let i = 0; i < G.n * 3; i += 3) if (G.pos[i + 1] < b.mh - 0.01) out.push([G.pos[i], G.pos[i + 1], G.pos[i + 2]]); return out;
};
for (const [name, b, most] of [['the canopy', list[0], 8], ['the shelter', list[1], 4], ['the carport', list[2], 12]]) {
  const V = under(b), feet = V.filter((v) => v[1] < 0), n = feet.length / 8;
  check(`${name} stands on posts`, n >= 4 && n <= most && Number.isInteger(n), `${n} posts`);
  check(`${name}: they stand inside its outline`, feet.every(([x, , z]) => pointInPoly(x, z, b.p)));
}
check('a station canopy stands on its deck', Math.min(...under({ ...list[0], mh: 10.6, h: 11.3, up: 6 }).map((v) => v[1])) === 6);
check('another raised building has none', !under({ p: box(0, 0, 20, 10), h: 12, mh: 5, t: 'bridge' }).length);
const paved = bareGround({ grid: { x0: -40, z0: -40, nx: 40, nz: 40, C: 4 }, bounds: { minX: -40, minZ: -40, maxX: 120, maxZ: 120 }, mapped: true, uses: [], covers: [], rails: [], outline: null, within: null, raster: null, bits: {}, aprons: [list[0].p] }).data;
check('concrete under a filling station, grass away from it', paved[11 * 40 + 12] === 255 && paved[25 * 40 + 30] === 0);
for (const city of ['atlanta', 'chicago', 'miami', 'nyc']) {
  const d = JSON.parse(fs.readFileSync(new URL(`../samples/public/${city}/map/city.json`, import.meta.url), 'utf8')), R = d.buildings.filter((b) => b && /^(roof|carport)$/.test(b.t || '') && b.mh > 0);
  fitCanopies(d.buildings);
  check(`${city}: no open roof lower than a person`, R.every((b) => b.mh >= 2.4 || b.h > 4.3 || Math.abs(b.h - b.mh - 1) > 0.06), `${R.length} on posts, ${R.filter((b) => b.mh === 4.6).length} wide`);
}
console.log(failures ? `${failures} failed` : 'all canopy checks passed');
process.exitCode = failures ? 1 : 0;
