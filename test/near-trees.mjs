// The trees and shrubs round the camera (world/Vegetation.js): the cells the near split walks (PointCells) give the set
// that a walk of the whole map gives, at random camera places, at cell corners, at the map's edge and outside it; and
// thinTo leaves out trees evenly, not the end of the list.
import assert from 'node:assert/strict';
import * as THREE from 'three';
// a page whose canvas draws nothing: the models and the split are the page's, the impostors are not baked (no WebGL)
const canvas = new Proxy({}, {
  get: (t, k) => {
    if (k in t) return t[k];
    if (k === 'getImageData') return (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
    return () => ({ addColorStop() {}, width: 1 });
  },
});
globalThis.document = { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => canvas }) };
const { buildTreeMeshes, impostorBatches, PointCells, thinned } = await import('../src/world/Vegetation.js');
const info = console.info; console.info = () => {};

let seed = 11;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const W = 5000, trees = [], shrubs = [];
for (let i = 0; i < 20000; i++) { // half of them in five woods
  const k = i % 10, [cx, cz, w] = k < 5 ? [k * 900 - 1800, k * 700 - 1500, 300] : [0, 0, W];
  trees.push({ x: cx + (rnd() - 0.5) * w, z: cz + (rnd() - 0.5) * w, s: 1, hue: rnd(), kind: 'osm' });
}
for (let i = 0; i < 3000; i++) shrubs.push([(rnd() - 0.5) * W, (rnd() - 0.5) * W, 'shrub', 1, 0]);
const place = ([x, z]) => `${Math.fround(x)},${Math.fround(z)}`;
const at = Array.from({ length: 12 }, () => [(rnd() - 0.5) * W, (rnd() - 0.5) * W]);
at.push([-1800, -1500], [trees[7].x, trees[7].z], [W / 2, W / 2], [W, 0], [3 * W, -3 * W]);

const V = buildTreeMeshes(trees, { max: trees.length, shrubs, impostorCell: 700 });
assert.equal(V.count, trees.length);
const drawn = (names) => V.group.children.filter((m) => m.isInstancedMesh && names(m.name)).flatMap((m) => {
  const e = m.instanceMatrix.array;
  return Array.from({ length: m.count }, (_, i) => place([e[i * 16 + 12], e[i * 16 + 14]]));
}).sort();
let most = 0;
for (const [x, z] of at) {
  V.update(0, new THREE.Vector3(x, 2, z));
  for (const [what, L, names, r] of [ // no bake: trees out to 420 m, shrubs to their 125 m; 35 m of travel more
    ['trees', trees.map((t) => [t.x, t.z]), (n) => n !== 'veg-shrub' && n !== 'veg-grass', 455],
    ['shrubs', shrubs, (n) => n === 'veg-shrub', 160],
  ]) {
    const all = L.filter((p) => (Math.fround(p[0]) - x) ** 2 + 4 + (Math.fround(p[1]) - z) ** 2 <= r * r).map(place).sort();
    assert.deepEqual(drawn(names), all, `${what} round ${x.toFixed(0)}, ${z.toFixed(0)}`);
    if (what === 'trees') most = Math.max(most, all.length);
  }
}
assert.ok(most > 1000 && most < trees.length / 2);
console.log(`PASS  the near set of the whole walk at ${at.length} places (up to ${most} of ${trees.length} trees)`);

const P = new Float32Array(trees.flatMap((t) => [t.x, 0, t.z])), C = new PointCells(P, 3, trees.length);
let seen = 0;
for (const [x, z] of at) for (let q = 0, m = C.near(x, z, 300); q < m; q++) seen += C.to[q] - C.from[q];
assert.ok(seen < at.length * trees.length / 8, 'few trees outside the radius looked at');
assert.equal(new Set(C.ids).size, trees.length);
assert.equal(new PointCells(new Float32Array(0), 3, 0).near(0, 0, 100), 0);
console.log(`PASS  ${Math.round(seen / at.length)} of ${trees.length} trees looked at a place`);

// plants already cell by cell: the far batches are parts of their arrays, no copies
const far = new THREE.InstancedBufferGeometry(), IP = new Float32Array([5, 0, 5, 0, 20, 1, 7, 0, 130, 0, 5, 0]);
far.setAttribute('iPos', new THREE.InstancedBufferAttribute(IP, 4));
far.setAttribute('iScl', new THREE.InstancedBufferAttribute(new Float32Array([1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0]), 4));
far.instanceCount = 3;
const parts = impostorBatches(far, [{ cx: 0, cy: 4, cz: 0, r: 5 }], 100).map((g) => g.attributes.iPos.array);
assert.deepEqual(parts.map((a) => [...a]), [[...IP.slice(0, 8)], [...IP.slice(8)]]);
assert.ok(parts.every((a) => a.buffer === IP.buffer));
console.log('PASS  far batches share the trees\' arrays');

const kept = thinned(trees, 5000), share = kept.length / trees.length;
assert.ok(Math.abs(kept.length - 5000) < 250);
assert.deepEqual(thinned(trees, 5000), kept);
assert.equal(thinned(trees, 30000), trees);
for (let k = 0; k < 10; k++) { // the same share of each wood, each part of the list and each strip of the map
  for (const [what, inPart] of [['wood', (t, i) => i % 10 === k], ['part of the list', (t, i) => Math.floor(i / 2000) === k], ['strip', (t) => Math.floor((t.x / W + 0.5) * 10) === k]]) {
    const part = trees.filter(inPart), s = part.filter((t) => kept.includes(t)).length / part.length;
    assert.ok(Math.abs(s - share) < 0.06, `${what} ${k}: ${s.toFixed(3)} kept of ${share.toFixed(3)}`);
  }
}
assert.ok(Math.abs(buildTreeMeshes(trees, { thinTo: 5000, max: trees.length }).count - kept.length) === 0);
console.log(`PASS  thinned to ${kept.length} of ${trees.length}, evenly`);
console.info = info;
console.log('All near-trees checks passed.');
