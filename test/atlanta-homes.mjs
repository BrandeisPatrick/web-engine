// The real houses of Atlanta's intown neighbourhoods: the importer on hand-made outlines, then the shipped file on the map.
//   node --import ./test/helpers/dom-shim.mjs test/atlanta-homes.mjs
import './helpers/dom-shim.mjs';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { unpackMap } from '../src/world/MapPack.js';
import { roadStyle } from '@vibe/engine/world';
import { shape, turnedTo, area, UNIT } from '../tools/atlanta-metro/shape.mjs';
import { homes, gardens, queries, kind, downtown, AREAS, onMap as mapped, onGround as grounded } from '../tools/atlanta-metro/homes.mjs';
import { squeeze } from '../tools/atlanta-metro/terrain.mjs';
import { configure } from '../tools/bake-map.mjs';
import { GARDEN, REMOTE, charted, metres, ringOf, lotOf, addWings, onMap, onGround } from '../samples/atlanta-drive/metro/architecture/homes.js';
import { streets } from '../samples/atlanta-drive/metro/architecture/sites.js';
import { BoxIndex, boxOf } from '../samples/atlanta-drive/metro/architecture/lots.js';
import { compactPlots } from '../samples/atlanta-drive/metro/architecture/plots.js';
import { addCorridors } from '../samples/atlanta-drive/metro/index.js';
import { residencePlan } from '../samples/shared/architecture/residences.js';
import { gardenPaths } from '../samples/shared/architecture/gardens.js';
import { readMetro } from '../samples/atlanta-drive/tools/maps.mjs';

const maps = new URL('../samples/public/atlanta/map/', import.meta.url);
const read = name => { const b = readFileSync(new URL(name, maps)); return unpackMap(JSON.parse(b[0] === 31 ? gunzipSync(b) : b)); };
const near = (a, b, d, what) => assert.ok(Math.abs(a - b) <= d, `${what}: ${a}, not ${b}`);

// ---- an outline as a box and its wings
const L = [[-6, -9], [6, -9], [6, 5], [1, 5], [1, 8], [-6, 8]];
const turned = (ring, a, x, z) => ring.map(([u, v]) => [x + u * Math.cos(a) - v * Math.sin(a), z + u * Math.sin(a) + v * Math.cos(a)]);
for (const deg of [0, 17, 44, -30, 90, 133]) {
  const ring = turned(L, (deg * Math.PI) / 180, 3000, -2500), s = shape(ring);
  assert.ok(s.fit > 0.94, `an L at ${deg} degrees: ${s.fit}`);
  assert.equal(s.wings.length, 1);
  near(area(ringOf(s.box, s.wings)), area(ring), 6, 'its area');
}
// Two notches in opposite corners, a wing on each side: every outline comes back as itself.
const S = shape(turned([[-5, -8], [-1, -8], [-1, -12], [4, -12], [4, -8], [5, -8], [5, -2], [8, -2], [8, 3], [5, 3], [5, 9], [-5, 9]], 0.3, 50, 70));
assert.deepEqual(S.wings.map(w => w[0]).sort(), [1, 2]);
assert.ok(S.fit > 0.95);

// ---- the importer on a street made up for it
configure({ lat: 33.7606, lon: -84.3905 });
const { elements } = JSON.parse(readFileSync(new URL('./fixtures/atlanta-homes.json', import.meta.url)));
const avenue = { c: 'residential', n: 'Amsterdam Avenue Northeast', p: [[2643.3, -3006.5], [3052.1, -3005.6]], w: 9, l: 2 };
const street = streets([avenue]), edge = roadStyle(avenue).hw + (roadStyle(avenue).sidewalk || 0);
const areas = queries({ lat: 33.7606, lon: -84.3905 }).map(q => q.box);
const found = homes(elements, { areas, solid: [], street, named: new Map([[avenue.n, street]]), index: new BoxIndex(), boxOf });
assert.deepEqual(found.left, { outside: 1, other: 2, shape: 0, standing: 0, neighbour: 1, road: 1, water: 0, site: 0 });
assert.equal(found.homes.length, 5);
assert.equal(found.garages.length, 2);
assert.ok(found.fits.every(f => f > 0.94));
const at = u => found.homes.find(h => Math.abs(h.row[0] * UNIT - 2740 - u) < 2);
assert.equal(at(0).wings.length, 1);
assert.equal(at(17).wings.length, 1);
assert.equal(at(34).row[5] / 2, 9); // two storeys and their roof, in half metres
const stepped = at(68); // stood on the pavement by a little: now behind it, by less than 3 m
for (const [x, z] of ringOf(stepped.row, stepped.wings)) assert.ok(street(x, z).dist > edge, 'a house on the pavement');
near(stepped.row[1] * UNIT, -3006.3 - 13.5, 3.3, 'the house that steps back');
// Something that is there already keeps its place, and a site is not reached into.
assert.deepEqual(found.fronts, { street: 1, across: 0, beside: 1, garage: 0, nearest: 3, turned: 0 });
// The gaps of the avenue are gardens, behind the walk and clear of the homes; none where a home stands.
{
  const index = new BoxIndex(), solid = found.homes.map(h => h.row).concat(found.garages.map(g => g.row || g)).map(row => index.add(boxOf(metres(row))));
  const yards = gardens([avenue], { areas, street, index });
  assert.ok(yards.length > 3, `${yards.length} gardens`);
  for (const [x, z, w] of yards) {
    const at = [x * UNIT, z * UNIT];
    assert.ok(w * UNIT > 8 && street(...at).dist > edge + 0.3, 'a garden on the pavement');
    assert.ok(solid.every(o => Math.abs(o.x - at[0]) > (w * UNIT) / 2 || Math.abs(o.z - at[1]) > 20), 'a garden before a home');
  }
}
const taken = homes(elements, { areas, solid: [boxOf([2740, -3026, 8, 8, 0])], street, index: new BoxIndex(), boxOf });
assert.equal(taken.left.standing, 1);
const ring = [[2750, -3030], [2752.5, -3030], [2752.5, -3000], [2750, -3000]];
assert.equal(homes(elements, { areas, solid: [], rings: [ring], street, index: new BoxIndex(), boxOf }).left.site, 1);
assert.equal(kind({ building: 'yes', shop: 'books' }, 150), '');
assert.equal(kind({ building: 'house' }, 30), 'garage');

// Every front looks at the avenue, south of the houses: the +v side.
for (const { row } of found.homes) near(((row[4] % 360) + 360) % 360, 0, 1, 'a front');
const sides = turnedTo({ box: [0, 0, 40, 60, 10], wings: [[1, 5, 25, 8], [0, 0, 12, 4]] }, 1);
assert.deepEqual(sides, { box: [0, 0, 60, 40, -80], wings: [[0, 35, 55, 8], [3, 0, 12, 4]] }); // along -v now
near(area(ringOf(sides.box, sides.wings)), area(ringOf([0, 0, 40, 60, 10], [[1, 5, 25, 8], [0, 0, 12, 4]])), 1e-6, 'turned');

// ---- the frame beyond the true scale is the terrain's and the streets'
for (const r of [100, 4250, 4400, 4540, 6000]) {
  near(Math.hypot(...onMap(r, 0)), squeeze(r), 1e-9, 'squeeze');
  near(onGround(...onMap(r * 0.6, r * 0.8))[0], r * 0.6, 1e-3, 'and back');
  for (const [f, g] of [[onMap, mapped], [onGround, grounded]]) near(f(r * 0.6, r * 0.8)[1], g(r * 0.6, r * 0.8)[1], 1e-3, 'the tool has the same frame');
}

// ---- wings from the street's side: the same corners, whichever way the front looks
const row = [400, 800, 48, 64, 20], wings = [[1, 4, 24, 10], [2, 8, 30, 16], [0, 30, 48, 8]];
for (const [q, w, d] of [[0, 12, 16], [1, 16, 12], [2, 12, 16], [3, 16, 12]]) {
  const m = lotOf(row), corners = ringOf(row, wings);
  for (let i = 0; i < q; i++) [m.nx, m.nz] = [m.nz, -m.nx];
  Object.assign(m, { w, d });
  addWings(m, row, wings);
  for (const s of m.wings) for (const t of [s.a, s.b]) {
    const [u, v] = [[t, m.d / 2 + s.out], [m.w / 2 + s.out, t], [t, -m.d / 2 - s.out], [-m.w / 2 - s.out, t]][s.side];
    const x = m.x + u * m.nz + v * m.nx, z = m.z - u * m.nx + v * m.nz;
    assert.ok(corners.some(([a, b]) => Math.hypot(a - x, b - z) < 1e-6), `turn ${q}: a wing's corner off the outline`);
  }
}

// ---- the shipped file
const file = read('homes.json.gz'), city = read('city.json'), delta = readMetro();
assert.ok(readFileSync(new URL('homes.json.gz', maps)).length < 90000);
assert.match(file.source, /OpenStreetMap contributors, ODbL/);
assert.equal(file.wings.length, file.core.concat(file.homes).reduce((n, r) => n + r[r.length - 1], 0));
assert.equal(file.core.length, downtown(city).core.length, 'city.json was baked anew: run tools/atlanta-metro/homes.mjs again');
assert.equal(file.areas.length, AREAS.length);
const world = addCorridors(city, delta, null, null, null, file);
const real = world.buildings.filter(b => b.home && b.t !== GARDEN), taker = real.filter(b => b.metroPlot), houses = real.filter(b => b.t !== 'garage');
assert.ok(taker.length > 3900, `${taker.length} homes placed`);
assert.ok(houses.filter(b => b.atl).length > houses.length * 0.99);
// No invented house is left among them, but for gaps on the squeezed edge of the map.
const kept = world.buildings.filter(b => b.atl && !b.home && !b.atl.campus && b.metroPlot && delta.types[b.metroPlot[6]] === 'house' && charted(file, b.atl.x, b.atl.z) && charted(file, b.metroPlot[0] - 8, b.metroPlot[1] - 8) && charted(file, b.metroPlot[0] + 8, b.metroPlot[1] + 8));
assert.ok(kept.length < 160 && kept.every(b => Math.hypot(b.atl.x, b.atl.z) > 4240), `${kept.length} invented lots kept`);
// Clear of the carriageway and of each other, and the front to the street.
const roads = streets(world.roads), index = new BoxIndex();
const boxes = taker.map(b => index.add({ ...boxOf(metres(b.home.row)), b }));
for (const { atl: m } of kept) assert.equal(index.near({ x: m.x, z: m.z, w: m.w, d: m.d, ax: m.nz, az: -m.nx }, 0.5).length, 0, 'an invented house on a real one');
let faces = 0, fronts = 0, remote = 0;
for (const box of boxes) {
  const { b } = box;
  for (const [x, z] of b.p) { const n = roads(x, z); assert.ok(!n || n.dist > n.s.hw + n.s.walk + 0.2, `a house on a street at ${x} ${z}`); }
  assert.equal(index.near({ ...box, w: box.w - 1.2, d: box.d - 1.2 }, 0).filter(o => o.b !== b).length, 0, 'two houses in one place');
  const m = b.atl;
  if (!m || b.t === 'garage') continue;
  assert.ok(m.setback === REMOTE || m.setback >= 0);
  if (m.setback === REMOTE) remote++;
  const p = residencePlan(m);
  assert.ok(Math.abs(p.entry) < m.w / 2 && p.floor >= 0, 'a door off its house');
  for (const s of m.wings) if (!s.side) assert.ok(s.a > 1.1 || s.b < -1.1, 'a wing before the door');
  const n = roads(m.x, m.z);
  if (!n || n.dist > 32) continue;
  fronts++;
  if ((n.px - m.x) * m.nx + (n.pz - m.z) * m.nz > n.dist * 0.7) faces++;
}
// (The rest are corner houses with their door on the side street, which their address names.)
assert.ok(fronts > 1400 && faces > fronts * 0.86, `${faces} of ${fronts} fronts look at the nearest street`);
// A house that shows a street its side is dressed there, and nearly all of those have a front to another.
{
  let shown = 0, plain = 0, lost = 0;
  for (const b of houses) {
    const m = b.atl;
    if (!m || m.setback === REMOTE || !b.metroPlot) continue;
    const sees = (nx, nz, half) => {
      const n = roads(m.x + nx * (half + 8), m.z + nz * (half + 8)), out = n && (n.px - m.x) * nx + (n.pz - m.z) * nz;
      return n && out > half && out - half - n.s.hw - n.s.walk < 14 && Math.abs(nx * n.s.dz - nz * n.s.dx) > 0.75 && Math.abs((n.px - m.x) * nz - (n.pz - m.z) * nx) < 6;
    };
    const turns = [1, 3].filter(t => sees((2 - t) * m.nz, (t - 2) * m.nx, m.w / 2));
    if (!turns.length) continue;
    shown++;
    if (!m.flank) plain++;
    if (!sees(m.nx, m.nz, m.d / 2) && m.setback > 14) lost++;
  }
  assert.ok(shown > 60 && !plain, `${plain} of ${shown} sides to a street are plain`);
  assert.ok(lost < shown * 0.2, `${lost} of ${shown} have no front to a street`);
}
// The gardens stand clear of every building, walk to walk with nobody's house in them.
const hedges = world.buildings.filter(b => b.t === GARDEN), walls = new BoxIndex();
assert.ok(hedges.length > 400, `${hedges.length} gardens`);
const box = m => ({ x: m.x, z: m.z, w: m.w, d: m.d, ax: m.nz, az: -m.nx });
for (const b of world.buildings) if (b.t !== GARDEN && (b.home || b.atl)) walls.add(b.home ? boxOf(metres(b.home.row)) : box(b.atl));
for (const { atl: m } of hedges) assert.equal(walls.near(box(m), 0).length, 0, 'a hedge through a house');
// No walk and no drive leads through the house next door.
{
  const cells = new Map(), key = (x, z) => Math.floor(x / 20) * 65536 + Math.floor(z / 20);
  for (const b of world.buildings) {
    if (!b.p?.length || !charted(file, ...b.p[0])) continue;
    const xs = b.p.map((q) => q[0]), zs = b.p.map((q) => q[1]);
    for (let x = Math.min(...xs); x < Math.max(...xs) + 20; x += 20) for (let z = Math.min(...zs); z < Math.max(...zs) + 20; z += 20) { const k = key(x, z); if (!cells.has(k)) cells.set(k, new Set()); cells.get(k).add(b); }
  }
  const inside = (p, x, z) => { let s = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) s = !s; return s; };
  let paths = 0, through = 0;
  for (const b of world.buildings) {
    const m = b.atl;
    if (!b.home || !m || b.t === 'garage' || m.setback <= 0.8) continue;
    const { entry, foot } = residencePlan(m);
    gardenPaths(m, entry, foot ?? m.d / 2 + 1, (x, z, x1, z1, w) => {
      paths++;
      for (let i = 1, n = Math.ceil(Math.max(Math.abs(x1 - x), Math.abs(z1 - z))); i < n; i++) for (const o of [-w / 2, w / 2]) {
        const u = x + ((x1 - x) * i) / n + (x === x1 ? o : 0), v = z + ((z1 - z) * i) / n, X = m.x + u * m.nz + v * m.nx, Z = m.z - u * m.nx + v * m.nz;
        for (const q of cells.get(key(X, Z)) || []) if (q !== b && inside(q.p, X, Z)) { through++; return; }
      }
    });
  }
  assert.ok(paths > 2000 && through < 4, `${through} of ${paths} garden paths run into a building`);
}

// Packed for the game: the same houses out of a tenth of the memory.
const packed = world.buildings.slice(), offset = { x: 266.4, z: 118.01 };
compactPlots({ offset, data: { buildings: packed } });
world.buildings.forEach((b, i) => {
  if (!b.home || !b.metroPlot) return;
  const c = packed[i];
  assert.equal(c.p.length, b.p.length);
  c.p.forEach(([x, z], k) => { near(x + offset.x, b.p[k][0], 1e-6, 'a corner'); near(z + offset.z, b.p[k][1], 1e-6, 'a corner'); });
  if (!b.atl) return;
  for (const k of ['x', 'z', 'w', 'd', 'nx', 'nz', 'setback', 'skew']) near(c.atl[k], b.atl[k], 1e-6, k);
  for (const k of ['form', 'tone', 'campus', 'sign', 'seed']) assert.equal(c.atl[k], b.atl[k], k);
  assert.deepEqual([c.t, c.atl.wings, c.atl.drive, c.atl.tight || 0, c.atl.flank], [b.t, b.atl.wings, b.atl.drive, b.atl.tight || 0, b.atl.flank]);
});
console.log('PASS Atlanta real houses', houses.length, 'houses,', real.length - houses.length, 'garages,', file.wings.length, 'wings;', faces, 'of', fronts, 'fronts to the nearest street,', remote, 'inside the blocks');
