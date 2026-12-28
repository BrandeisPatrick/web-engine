// node test/atlanta-lightshow.mjs
import './helpers/dom-shim.mjs';
import assert from 'node:assert/strict';
import { readMetro } from '../samples/atlanta-drive/tools/maps.mjs';
import { showRoute, crossings } from '../samples/atlanta-drive/lightshow/route.js';
import { areaDrive } from '../samples/shared/travel/area.js';
import { illuminate } from '../samples/atlanta-drive/lightshow/lights.js';
import { Scene } from 'three';

const map = readMetro();
const { start, arches } = showRoute(map.roads);
assert.equal(arches.length, 27);
assert.deepEqual(arches.map(a => a.scene), ['gate', ...['candy', 'ice', 'peach', 'forest', 'aurora'].flatMap(s => Array(5).fill(s)), 'finale']);
assert.ok(Math.hypot(arches[0].x - 11505.43, arches[0].z + 2984.56) < .1);
assert.ok(Math.hypot(arches[26].x - 11836.85, arches[26].z + 2566.95) < .1);
for (let i = 1; i < arches.length; i++) {
  const a = arches[i], b = arches[i - 1];
  const chord = Math.hypot(a.x - b.x, a.z - b.z);
  assert.ok(chord > 22 && chord <= 590 / 26 + 1e-6);
}

// Even the recovery area must contain the whole approach and show inside the reload margin.
const stone = map.starts.find(s => s.id === 'stone');
const at = { x: stone.p[0], z: stone.p[1], heading: stone.h };
for (const retry of [false, true]) {
  const area = areaDrive({}, { key: 'atlantaDrive', saved: null, retry });
  area.configure({ roads: map.roads, bounds: map.bounds }, at);
  for (const p of [start, ...arches]) {
    assert.equal(area.jump({ p: [p.x - at.x, p.z - at.z] }), false);
  }
}

const rang = [];
const cross = crossings(arches, a => rang.push(a.index));
function pass(a, d, side = 1.65) {
  cross({ x: a.x + a.ux * d - a.uz * side, z: a.z + a.uz * d + a.ux * side });
}
for (const a of arches) {
  for (const d of [-10, -1, 0, .1, -.1, .1, 1, 10]) pass(a, d);
}
assert.deepEqual(rang, arches.map(a => a.index));
pass(arches[26], -1); // reverse after leaving
assert.deepEqual(rang.slice(27), [26]);
pass(arches[0], -1, 10);
pass(arches[0], 1, 10); // beside the gate
pass(arches[0], -12);
pass(arches[0], 12); // teleport
assert.equal(rang.length, 28);

const scene = new Scene();
const update = illuminate({ scene, world: { getGroundHeight: () => 0 } }, arches);
update(start, 1 / 30);
assert.equal(scene.children.length, 2);
assert.ok(scene.children[0].geometry.instanceCount > 4500);
for (const mesh of scene.children) {
  for (const attr of Object.values(mesh.geometry.attributes)) assert.ok(attr.array.every(Number.isFinite));
  assert.equal(mesh.material.uniforms.car.value.x, start.x);
}
console.log('PASS  Stone Mountain show, both phone areas, crossings and two light batches');
