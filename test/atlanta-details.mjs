// Atlanta assets in the two original spawn frames, including the mobile models. The DOM shim supplies a blank
// texture. Geometry, buffers, placements, illumination and collisions run exactly as in the game.
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import * as THREE from 'three';
import { buildTreeMeshes } from '@vibe/engine/world';
import { impostorBatches } from '../src/world/Vegetation.js';
import { visiblePrefix } from '../src/render/Culling.js';
import { releaseTextureData } from '../src/render/Memory.js';
import { streetDetails } from '../samples/atlanta-drive/details/index.js';
import { streetArt } from '../samples/shared/street/art.js';
import { makeStreetKit, gatehouse, rondelle, whitlock, fountain } from '../samples/shared/street-pieces.js';
import { streetObject } from '../samples/assets/street-glb.js';
import { storeDressing, shopSpace } from '../samples/atlanta-drive/details/shops.js';
import { parkEntry } from '../samples/atlanta-drive/details/park.js';
import { onLoop } from '../samples/atlanta-drive/details/curb.js';
import { dressedDeck, garageSpace } from '../samples/atlanta-drive/details/garage.js';

for (const [level, bytes] of [['hero', 293696], ['mid', 140576], ['far', 33944]]) {
  const size = statSync(new URL('../samples/public/vehicles/pickup-crew/' + level + '.glb', import.meta.url)).size;
  assert.ok(size <= bytes, 'The phone’s ' + level + ' pickup grew to ' + size);
}

assert.equal(storeDressing(279.2, 214.3, 22.6), false);
assert.equal(storeDressing(256.15, 191.2, 80.01), false);
assert.equal(storeDressing(256.15, 191.2, 13), true);
assert.equal(storeDressing(269, 213.76, 22.6), true);
assert.ok(shopSpace(277.06, 214.3, 0.32) && !shopSpace(273.4, 212.4, 0.32));
assert.ok(parkEntry(198.639, 467.354, 0.3) && !parkEntry(194.21, 477.4, 0.3));
assert.ok(onLoop(275, 116) && !onLoop(265, 718));
assert.equal(storeDressing(330.15, 108.65, 18.502), false);
assert.ok(shopSpace(330.16, 107.21, 0.3) && !shopSpace(330.16, 104.93, 0.3));
assert.ok(dressedDeck(416.65, 279.55, 53.901) && !dressedDeck(416.65, 279.55, 5.21));
assert.ok(garageSpace(415.68, 278.313, 0.4) && !garageSpace(413.71, 277.32, 0.42));

// Camera culling may skip a distant grove, never any corner of a tree
// billboard in view. Keep every placement, yaw, scale and color exactly once.
{
  const g = new THREE.InstancedBufferGeometry();
  g.instanceCount = 4;
  const attribute = values => new THREE.InstancedBufferAttribute(new Float32Array(values), 4);
  g.setAttribute('iPos', attribute([-2, 1, -4, 1, 201, 3, 21, 0, -68, 1, -27, 2, 132, 4, 8, 3]));
  g.setAttribute('iScl', attribute([1, 1, 0, 0, 1, 2, 0, 0, .5, 1.5, 0, 0, 1.5, 1, 0, 0]));
  g.setAttribute('aTint', attribute([1, .3, .5, 1, 2, .2, .6, 1, 3, .7, .6, 0, 4, .6, .6, 1]));
  const species = [{ cx: 1, cy: 11, cz: -2, r: 12 }];
  assert.equal(impostorBatches(g, species, 0)[0], g);
  const bins = impostorBatches(g, species, 100), found = [];
  assert.equal(bins.length, 3);
  for (const batch of bins) for (let i = 0; i < batch.instanceCount; i++) {
    const { iPos, iScl, aTint } = batch.attributes;
    const k = aTint.getX(i) - 1;
    found.push(k);
    for (const key of Object.keys(g.attributes)) {
      assert.deepEqual(batch.attributes[key].array.slice(i*4,i*4+4), g.attributes[key].array.slice(k*4,k*4+4));
    }
    const p = new THREE.Vector3().fromBufferAttribute(iPos, i);
    const centre = new THREE.Vector3(1, 11, -2).applyAxisAngle(new THREE.Vector3(0,1,0), iPos.getW(i))
      .multiply(new THREE.Vector3(iScl.getX(i), iScl.getY(i), iScl.getX(i))).add(p);
    for (let j = 0; j < 8; j++) for (const y of [-1,1]) {
      const a = j*Math.PI/4;
      const corner = centre.clone().add(new THREE.Vector3(12*iScl.getX(i)*Math.cos(a),y*12*iScl.getY(i),12*iScl.getX(i)*Math.sin(a)));
      assert.ok(batch.boundingSphere.containsPoint(corner));
      assert.ok(p.distanceTo(corner) <= batch.userData.reach);
    }
  }
  assert.deepEqual(found.sort(), [0,1,2,3]);
  const view = new THREE.OrthographicCamera(-5,5,5,-5,.1,150);
  const grove = new THREE.Mesh(g);
  grove.position.set(35, 0, -100);
  grove.updateMatrixWorld();
  view.position.x = 33;
  view.updateMatrixWorld();
  const pos = g.attributes.iPos.array;
  assert.equal(visiblePrefix(view, grove, pos, 4, 20), 1);
  // Only the crown is visible when the trunk is outside the image.
  view.position.x = 148;
  view.updateMatrixWorld();
  assert.equal(visiblePrefix(view, grove, pos, 4, 20), 4);
  view.position.x = -300;
  view.updateMatrixWorld();
  assert.equal(visiblePrefix(view, grove, pos, 4, 20), 0);
  assert.equal(visiblePrefix(new THREE.ArrayCamera([view]), grove, pos, 4, 20), 4);
}

// Two groves on opposite sides of the camera. Shadows and secondary views must retain both.
{
  const camera = new THREE.PerspectiveCamera(64, 1.64, 0.1, 440);
  const other = new THREE.PerspectiveCamera(), renderer = { getRenderTarget: () => null, info: { render: { frame: 0 } } };
  const points = [-115, -92, -71, 71, 92, 115].map(z => ({ kind: 'street', x: 0, z, s: 1 }));
  const trees = buildTreeMeshes(points, { view: camera, species: 'southeast' });
  const sample = (cam) => {
    const visible = [], m = new THREE.Matrix4();
    for (const mesh of trees.group.children) if (mesh.isInstancedMesh && mesh.visible) {
      const total = mesh.count;
      mesh.onBeforeRender(renderer, null, cam);
      for (let j = 0; j < mesh.count; j++) { mesh.getMatrixAt(j, m); visible.push(m.elements[14]); }
      mesh.onAfterRender();
      assert.equal(mesh.count, total, 'Full shadow count was not restored');
    }
    return visible.sort((a, b) => a - b);
  };
  trees.update(1, camera.position);
  assert.deepEqual(sample(camera), [-115, -92, -71]);
  assert.equal(sample(other).length, 6);
  camera.rotation.y = Math.PI; camera.updateMatrixWorld();
  assert.equal(sample(camera).length, 6, 'A turn after update must be conservative');
  trees.update(1, camera.position);
  assert.deepEqual(sample(camera), [71, 92, 115]);
  const cleared = buildTreeMeshes(points, { species: 'southeast', keep: (x, z) => z !== 71 });
  assert.equal(cleared.count, 5);
  assert.deepEqual(cleared.placements, points.filter(t => t.z !== 71));
  cleared.update(1, camera.position);
  // (with a view the trees' shadows come from meshes of their own, `-casters`: the same trees in another order)
  const transforms = (t, casters = false) => {
    const byZ = new Map();
    for (const m of t.group.children) if (m.isInstancedMesh && m.name.endsWith('-casters') === casters) for (let j = 0; j < m.count; j++) {
      const a = new THREE.Matrix4(); m.getMatrixAt(j, a);
      byZ.set(a.elements[14], [m.name.replace('-casters', ''), ...a.elements]);
    }
    return byZ;
  };
  const original = transforms(trees);
  for (const [z, row] of transforms(cleared)) assert.deepEqual(row, original.get(z));
  const cast = transforms(trees, true);
  assert.equal(cast.size, 6);
  for (const [z, row] of cast) assert.deepEqual(row, original.get(z), 'a caster stands where its tree does');
}

// The camera can straddle a cell corner, teleport across the city or turn
// away from an off-screen shadow caster. Compare every submitted instance
// with the full-size buffers. The DOM shim exercises the 420 m fallback.
{
  const camera = new THREE.PerspectiveCamera(70, 1.7, .1, 2500);
  const bases = [-3524, -881, 0, 2643, 14000, 64 * 881];
  const points = bases.flatMap(t => Array.from({length: 320}, (_, i) => ({
    x: t + (i % 20 - 9.5) * 4, z: t + (Math.floor(i / 20) - 7.5) * 4, kind: 'park', ctx: { park: 'garden' },
  })));
  for (const x of [-440, -52, 52, 440]) points.push({ x, z: 0, kind: 'park', ctx: { park: 'garden' } });
  const options = { view: camera, species: 'southeast', hero: true, reach: 1 };
  const full = buildTreeMeshes(points, options), local = buildTreeMeshes(points, { ...options, impostorCell: 1400 });
  const instances = trees => trees.group.children.filter(m => m.isInstancedMesh);
  const size = trees => instances(trees).reduce((n, m) => n + m.instanceMatrix.count, 0);
  assert.ok(size(local) < size(full) * .6);
  assert.deepEqual(local.stats.species, full.stats.species);
  const renderer = { getRenderTarget: () => null, info: { render: { frame: 0 } } };
  const sun = new THREE.OrthographicCamera(-60, 60, 60, -60);
  // every instance's matrix and tint, the equals (the same distance across the sun) in any order: the local trees lie cell by cell
  const rows = (o, count) => Array.from({ length: count }, (_, i) => [...o.instanceMatrix.array.subarray(i * 16, i * 16 + 16), ...o.geometry.attributes.aTint.array.subarray(i * 4, i * 4 + 4)].join()).sort();
  const frustum = new THREE.Frustum(), pm = new THREE.Matrix4(), im = new THREE.Matrix4(), v = new THREE.Vector3();
  let out = 0;
  const leftOut = (mesh, all, cam) => {
    if (mesh.name.endsWith('-casters')) return assert.equal(mesh.count, 0, 'casters are in no view');
    frustum.setFromProjectionMatrix(pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const P = mesh.geometry.attributes.position;
    for (let k = mesh.count; k < all; k++, out++) {
      im.fromArray(mesh.instanceMatrix.array, k * 16);
      for (let j = 0; j < P.count; j += 11) assert.ok(!frustum.containsPoint(v.fromBufferAttribute(P, j).applyMatrix4(im)), `${mesh.name}: a tree in the view is left out`);
    }
  };
  for (const t of [...bases, 0]) for (const dx of [0, -1, 52, 440, -440, 0]) {
    camera.position.set(t + dx, 0, t);
    camera.rotation.y += Math.PI / 2;
    camera.updateMatrixWorld();
    sun.position.copy(camera.position); sun.updateMatrixWorld();
    for (const trees of [full, local]) trees.update(1, camera.position);
    for (const a of instances(full)) {
      const b = local.group.getObjectByName(a.name);
      assert.equal(b.count, a.count, a.name);
      assert.ok(b.instanceMatrix.count >= a.count && b.geometry.attributes.aTint.count >= a.count);
      assert.deepEqual(rows(b, a.count), rows(a, a.count));
      // the view leaves out trees at the end of the list, one more or less among equals: none of them has a point in it
      const all = a.count;
      for (const mesh of [a, b]) { mesh.onBeforeRender(renderer, null, camera); leftOut(mesh, all, camera); }
      for (const mesh of [a, b]) { mesh.onAfterRender(); mesh.onBeforeShadow(renderer, null, camera, sun); }
      assert.equal(b.count, a.count);
      for (const mesh of [a, b]) mesh.onAfterShadow();
    }
  }
  assert.ok(out > 1000, `${out} left out`);
  const atlas = instances(local)[0].material.map;
  const pixels = atlas.image.data;
  assert.ok(pixels.byteLength > 0);
  releaseTextureData(local.group);
  assert.ok(pixels.byteLength > 0, 'Tree pixels must survive until upload');
  atlas.onUpdate(atlas);
  assert.equal(atlas.image.data.byteLength, 0);
  if (pixels.buffer.transfer) assert.equal(pixels.byteLength, 0, 'The uploaded tree atlas can return its buffer');
  console.log('PASS  tree, grass and shrub buffers cover every camera and shadow caster', size(full), size(local));
}

for (const desk of [false, true]) {
  const art = streetArt(desk), tiles = Object.values(art.tiles);
  assert.equal(art.map.image.width, desk ? 2048 : 1024);
  assert.equal(art.map.image.height, desk ? 2304 : 1152);
  for (const [i, a] of tiles.entries()) {
    assert.ok(0 < a.u0 && a.u0 < a.u1 && a.u1 < 1 && 0 < a.v0 && a.v0 < a.v1 && a.v1 < 1);
    for (const b of tiles.slice(i + 1)) assert.ok(a.v1 <= b.v0 || a.v0 >= b.v1 || a.u1 <= b.u0 || a.u0 >= b.u1);
    assert.ok(a.u1 < 0.992 || a.v0 > 0.008, 'Unpainted materials need the white texel');
  }
  art.map.dispose();

  // Standalone models supply their own supports. Repeated placements share their geometry,
  // and a library viewer can return to full detail after drawing a distant view.
  const kit = makeStreetKit({ desktop: desk });
  const entries = [rondelle, whitlock, gatehouse, fountain, fountain];
  entries.forEach((build, i) => kit.put(build.name, i * 55, 0, 0, 0, build));
  const standalone = kit.build();
  assert.equal(kit.stats.models, 4);
  assert.equal(kit.stats.placements, 5);
  assert.equal(standalone.children.length, 2);
  kit.update({ x: 0, y: 1, z: 500 });
  assert.ok(kit.draws.every(d => !d.batch.getVisibleAt(d.id)));
  kit.update(null, 0.4, 1 / 30);
  assert.ok(kit.draws.every(d => d.batch.getVisibleAt(d.id)));
  assert.ok(Number.isFinite(kit.flow.value) && kit.flow.value > 0);
  const object = streetObject(kit, 'Preview');
  assert.ok(new THREE.Box3().setFromObject(object).max.x > 220, 'Export lost the repeated fountain');
  const materials = object.children.flatMap(m => m.material);
  assert.ok(materials.some(m => m.transparent) && materials.some(m => m.map && m.map.image.width < 1024));
  assert.ok(materials.some(m => m.metalness > 0.5) && materials.some(m => m.emissiveIntensity > 0));
  for (const m of object.children) {
    const g = m.geometry;
    assert.ok(g.index.array.every(i => i < g.attributes.position.count));
    assert.ok(g.attributes.uv.array.every(u => u >= 0 && u <= 1));
    assert.equal(g.groups.reduce((n, group) => n + group.count, 0), g.index.count);
    assert.ok(g.attributes.normal.array.every(Number.isFinite));
    g.dispose();
  }
  for (const m of materials) { m.map?.dispose(); m.dispose(); }
  for (const m of standalone.children) {
    m.computeBoundingBox();
    assert.ok(m.boundingBox.min.toArray().concat(m.boundingBox.max.toArray()).every(Number.isFinite));
    m.dispose(); m.material.dispose();
  }
  kit.art.map.dispose();

  const offset = desk ? { x: 943.6, z: 17.1 } : { x: 265.6, z: 118 };
  const staticBoxes = [], active = new Set(), hidden = [];
  const plugin = streetDetails({ desk, flag: () => false, lights: {
    max: 4, // force slot reuse between the hotel, the park and the cinema
    spot(i, ...args) { assert.ok(i < this.max && args.every(Number.isFinite)); active.add(i); },
    off(i) { active.delete(i); },
  } });
  const hill = (x, z) => 70 + .012 * (x + offset.x) + .009 * (z + offset.z); // the ground, the same from either start
  const world = {
    clustered: desk, net: { barriers: [], deckHash: { segs: [] }, piers: [], gh: hill }, data: { buildings: [] },
    props: { lampHeads: [], kit: desk, trees: { placements: [] }, hideFurniture: i => hidden.push(i),
      F: { types: new Map([['meter', [{ x: 265 - offset.x, z: 120 - offset.z, y: 0.17, yaw: 1 },
        { x: -offset.x, z: -offset.z, y: 0.17, yaw: 1 }]],
        ['bikeRack', [{ x: 274.58 - offset.x, z: 119.454 - offset.z, y: 0.17, yaw: 1.554 }]],
        ['shelter', [{ x: 179.294 - offset.x, z: 467.823 - offset.z, y: 0.17, yaw: 2.26 }]]]) } },
  };
  const group = plugin.afterProps({ world, offset, groundAt: hill, colliders: { add: (...box) => staticBoxes.push(box) } });
  assert.equal(group.children.length, 2);
  assert.deepEqual(hidden, [0, 2]);
  assert.equal(plugin.stats.shops, 8);
  assert.equal(plugin.stats.decks, 3);
  assert.ok(plugin.stats.parkedCars >= 90);
  assert.equal(plugin.stats.bikes, 3);
  assert.equal(plugin.stats.shelters, 1);
  if (!desk) {
    assert.ok(world.props.lampHeads.length >= 5);
    assert.ok(world.props.lampHeads.every(([, y, , gain]) => y > 6 || (gain > 0 && gain < 0.25)));
  }
  assert.ok(plugin.stats.models >= 15);
  for (const mesh of group.children) {
    assert.ok(mesh.isBatchedMesh);
    for (const { array } of Object.values(mesh.geometry.attributes)) assert.ok(array.every(Number.isFinite));
    const n = mesh.geometry.attributes.position.count;
    assert.ok(mesh.geometry.index.array.every(i => i < n));
  }
  for (const [minX, minY, maxX, maxY, minZ, maxZ] of staticBoxes) {
    assert.ok(minX < maxX && minY < maxY && minZ < maxZ);
    assert.ok(Math.abs(minY - hill((minX + maxX) / 2, (minZ + maxZ) / 2)) < 1.2, 'Furniture off the ground');
    if (minZ + offset.z < 230) assert.ok(minX + offset.x > 272 || maxX + offset.x < 262, 'Furniture in a travel lane');
  }
  const pos = { x: 265.6 - offset.x, y: 2, z: 118 - offset.z };
  plugin.update(1 / 30, pos, 0);
  assert.equal(active.size, 0);
  plugin.update(1 / 30, pos, 1);
  assert.equal(active.size > 0, desk);
  const open = group.children.map(m => Array.from({ length: m.instanceCount }, (_, i) => m.getVisibleAt(i)));
  assert.ok(open.every(v => v.some(Boolean) && v.some(a => !a)));
  for (const [x, z] of [[202, 469], [330, 104], [414, 278]]) {
    plugin.update(1 / 30, { x: x - offset.x, y: 2, z: z - offset.z }, 1);
    assert.equal(active.size, plugin.active);
    assert.equal(active.size > 0, desk);
    assert.ok(active.size <= 4);
  }
  plugin.update(1 / 30, { x: 4000, y: 5, z: 4000 }, 1);
  assert.equal(active.size, 0);
  for (const m of group.children) for (let i = 0; i < m.instanceCount; i++) assert.equal(m.getVisibleAt(i), false);
  plugin.update(1 / 30, pos, 1);
  for (const m of group.children) {
    assert.ok(Array.from({ length: m.instanceCount }, (_, i) => m.getVisibleAt(i)).some(Boolean));
    m.dispose(); m.material.dispose(); m.material.map?.dispose();
  }
  console.log(desk ? 'Desktop' : 'Mobile', plugin.stats.models, 'models in', group.children.length, 'batches');
}
