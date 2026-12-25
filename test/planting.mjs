// The plant sheets' trees and planting: every model finite and in its tile (world/VegModels.js, VegPlants.js), the rules
// that place hedges, beds and pit plants (Planting.js) and the grass blades that travel with the camera (LawnBlades.js).
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { getVegModels, SPECIES_SUBTROPICAL, SPECIES_NORTH } from '../src/world/VegModels.js';
import { SHEET_REGIONS, VEG_ATLAS_SIZE } from '../src/world/VegTextures.js';
import { placePlanting } from '../src/world/Planting.js';
import { LawnBlades } from '../src/world/LawnBlades.js';
import { RBIT } from '../src/world/RoadNetwork.js';

const rects = Object.values(SHEET_REGIONS), S = VEG_ATLAS_SIZE;
for (const [i, a] of rects.entries()) for (const b of rects.slice(i + 1)) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, 'two regions of the sheet overlap');
for (const [set, names] of [['subtropical', SPECIES_SUBTROPICAL], ['north', SPECIES_NORTH]]) {
  const M = getVegModels(set);
  assert.ok(names.length <= 8, 'the impostor shader has eight species');
  for (const [k, m] of Object.entries(M)) for (const [level, l] of [['far', m], ['hero', m.hero]]) {
    if (!l) { assert.ok(!names.includes(k), `${k} has no hero level`); continue; }
    const g = l.geo, uv = g.getAttribute('uv').array;
    for (const a of Object.keys(g.attributes)) assert.ok(g.attributes[a].array.every(Number.isFinite), `${set} ${k} ${level}: ${a} finite`);
    for (let i = 0; i < uv.length; i += 2) assert.ok(rects.some((r) => uv[i] * S >= r.x - 1 && uv[i] * S <= r.x + r.w + 1 && uv[i + 1] * S >= r.y - 1 && uv[i + 1] * S <= r.y + r.h + 1), `${set} ${k} ${level}: a corner outside every region`);
    assert.ok(l.tris <= (level === 'far' ? 720 : 6200), `${k} ${level}: ${l.tris} triangles`);
  }
  for (const k of names) assert.ok(M[k] && M[k].trunkR > 0, k);
}
console.log('PASS  the sets\' models: finite, inside the sheet\'s regions, within their triangles');

// a street along z = 0 (road |z| < 4, sidewalk to 6), a lawn north of it with a house and a path, a park south of it
const at = (x, z) => (Math.abs(z) < 4 ? RBIT.ROAD : Math.abs(z) < 6.5 ? RBIT.SIDEWALK : x > 10 && x < 40 && z < -10 && z > -20 ? RBIT.BUILDING : z > 7 ? RBIT.PARK | (x > 48 && x < 51 ? RBIT.SIDEWALK : 0) : 0);
const raster = { get: at, any: (x, z, r, b) => { for (let i = -r; i <= r + 1e-9; i += Math.max(0.2, r / 6)) for (let j = -r; j <= r + 1e-9; j += Math.max(0.2, r / 6)) if (at(x + i, z + j) & b) return true; return false; } };
const world = { raster, grassAt: (x, z) => (at(x, z) ? null : 'mown'), parks: Array.from({ length: 6 }, (_, i) => ({ k: 'park', p: [[i * 100, 7], [i * 100 + 90, 7], [i * 100 + 90, 60], [i * 100, 60]] })),
  buildings: [{ h: 6, p: [[10, -20], [10, -10], [40, -10], [40, -20]] }], trees: Array.from({ length: 40 }, (_, i) => ({ x: i * 9.3, z: 5.2, kind: 'street', ctx: { dx: 1, dz: 0 } })), planters: [[3, 5, 0.7]] };
const plants = placePlanting(world);
assert.deepEqual(placePlanting(world), plants, 'the same plants on every load');
const kinds = plants.reduce((o, p) => ((o[p[2]] = (o[p[2]] || 0) + 1), o), {});
assert.ok(kinds.hedge > 20 && kinds.clump > 20, JSON.stringify(kinds));
const planted = plants.filter((p) => !p[7]);
assert.ok(planted.every(([x, z]) => !(at(x, z) & (RBIT.ROAD | RBIT.BUILDING))), 'nothing on the road or in the house');
assert.ok(planted.filter(([, z]) => Math.abs(z) > 7).every(([x, z]) => !(at(x, z) & RBIT.SIDEWALK)), 'no hedge across the park\'s path');
assert.ok(placePlanting({ ...world, free: () => false }).every((p) => p[7]), 'a game\'s own say');
console.log(`PASS  planting by rule: ${JSON.stringify(kinds)}`);

{ // a map that wants more plants than there are: its buildings planted evenly from end to end, not the first of the list alone
  const row = Array.from({ length: 8000 }, (_, i) => ({ h: 6, p: [[i * 40, -20], [i * 40, -10], [i * 40 + 20, -10], [i * 40 + 20, -20]] }));
  const flat = { raster: { get: () => 0, any: (x, z, r, b) => !!(b & RBIT.ROAD) && r > 5 }, grassAt: () => 'mown', buildings: row, waters: [{ p: [[0, 50], [90, 50], [90, 90], [0, 90]] }] };
  const all = placePlanting(flat).length, some = placePlanting({ ...flat, max: Math.round(all / 3) }), half = 4000 * 40;
  const [a, b] = [some.filter(([x]) => x < half).length, some.filter(([x]) => x >= half).length];
  assert.ok(all > 3000 && some.length <= all / 3 + 1 && Math.min(a, b) > 0.8 * Math.max(a, b), `${a} and ${b} of ${all}`);
  assert.ok(some.some(([, z]) => z > 45), 'and the pond has its bank');
  console.log(`PASS  a third of the plants a row of buildings wants: ${a} in its first half, ${b} in its second`);
}

const kindAt = (x) => (x > 0 ? 1 : 0), blades = () => new LawnBlades({ kindAt, heightAt: (x, z) => x * 0.01 + z * 0.02 });
const list = (b, c) => { const a = b.mesh.geometry.getAttribute('aG').array, out = []; for (let i = 0; i < b.count; i++) if (!c || Math.hypot(a[i * 4] - c.x, a[i * 4 + 2] - c.z) < b.radius) out.push([...a.subarray(i * 4, i * 4 + 4)].join()); return out.sort(); };
const B = blades(), p = new THREE.Vector3(-20, 1, 0);
for (let i = 0; i <= 400; i++) { p.set(-20 + i * 0.12, 1, i * 0.05); B.update(p, 0); }
const F = blades(); F.update(p, 0, 1e9); while (B.at.busy) B.update(p, 0);
assert.equal(list(B, p).join('|') === list(F, p).join('|'), true, 'the blades after a drive are those of a fresh start there');
assert.ok(F.count > 2000 && F.count < 4000);
F.update(new THREE.Vector3(-40, 1, 0), 0, 1e9); assert.equal(F.count, 0); assert.equal(F.mesh.visible, false);
console.log('PASS  grass blades travel with the camera');
// a page whose canvas draws nothing: the near buffers of a large city hold all that stands round the camera, not the city
const canvas = new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === 'getImageData' ? (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }) : () => ({ addColorStop() {}, width: 1 })) });
globalThis.document = { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => canvas }) };
const { buildTreeMeshes } = await import('../src/world/Vegetation.js');
const info = console.info, warn = console.warn; console.info = console.warn = () => {};
let seed = 5; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), W = 6000, spot = () => [(rnd() - 0.5) * W, (rnd() - 0.5) * W];
const many = Array.from({ length: 20000 }, () => { const [x, z] = spot(); return { x, z, s: 1, hue: rnd(), kind: 'osm' }; });
const beds = Array.from({ length: 30000 }, (_, i) => { const [x, z] = i % 3 ? spot() : [900 + rnd() * 200, -700 + rnd() * 200]; return [x, z, ['hedge', 'clump', 'tuft'][i % 3], 1, 0, 0]; });
const V = buildTreeMeshes(many, { species: 'north', hero: true, leaves: {}, max: 20000, planting: beds }), meshes = V.group.children.filter((m) => m.isInstancedMesh);
console.info = info; console.warn = warn;
let held = 0; for (const m of meshes) held += m.instanceMatrix.count;
assert.ok(held < 30000, `${held} places in the near buffers for 50000 plants`);
for (const [x, z] of [[1000, -600], [0, 0], [2900, 2900], [-1500, 800]]) {
  V.update(0, new THREE.Vector3(x, 2, z));
  const near = (L, r) => L.filter((p) => Math.hypot(p[0] - x, p[1] - z, 2) <= r).length, of = (k) => meshes.filter((m) => m.name === `veg-${k}`).reduce((s, m) => s + m.count, 0);
  for (const m of meshes) assert.ok(m.count <= m.instanceMatrix.count, `${m.name}: ${m.count} of ${m.instanceMatrix.count}`);
  for (const k of ['hedge', 'clump']) assert.ok(of(k) >= near(beds.filter((b) => b[2] === k), 70), `${k} round ${x}, ${z}`);
}
console.log(`PASS  the near buffers hold ${held} places for ${many.length + beds.length} plants`);
console.log('All planting checks passed.');
