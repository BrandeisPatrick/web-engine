// Exercise the map decorations in both coordinate frames. Invalid ColliderGrid
// bounds are silently ignored, so check every addition and the travelled lanes.
import './helpers/dom-shim.mjs';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ColliderGrid, SegmentHash } from '../src/physics/spatial.js';
import { meadow, plantStreets, pathMask } from '../samples/atlanta-drive/metro/landscape.js';
import { commercialFronts, paveShops } from '../samples/atlanta-drive/metro/commercial.js';
import { prepareMapData } from '../src/world/MapData.js';
import { Props } from '../src/world/Props.js';
import { buildTreeMeshes } from '../src/world/Vegetation.js';
import { roadStyle } from '../src/world/RoadNetwork.js';
import { districtFronts } from '../samples/atlanta-drive/metro/districts.js';
import { wayfinding } from '../samples/atlanta-drive/metro/places.js';

const map = new URL('../samples/public/atlanta/map/metro.json.gz', import.meta.url);
const { starts, roads, shopfronts, vergeBeds } = JSON.parse(gunzipSync(readFileSync(map)));
const shops = commercialFronts(shopfronts);
const flat = { parking: [], plazas: [], trees: [] };
paveShops(flat, shopfronts);
plantStreets(flat, { vergeBeds, roads: [] });
const stalls = flat.parking.flatMap(p => p.cars);
assert.equal(flat.plazas.length, shopfronts.length);
assert.ok(stalls.length > 0 && flat.trees.length > 0);
for (const [x, z] of stalls) assert.ok(shops.covers(x, z));

function obstacles([x, z], desk) {
  const grid = new ColliderGrid();
  const colliders = {
    add(...bounds) {
      assert.ok(grid.add(...bounds) >= 0, 'Invalid obstacle ' + bounds);
    },
  };
  const ctx = { offset: { x, z }, colliders };
  districtFronts({ put() {} }, ctx);
  const lights = [];
  shops.build({ put() {} }, { ...ctx, world: { clustered: desk } }, lights);
  assert.equal(lights.length, desk ? shopfronts.reduce((sum, f) => sum + f[3], 0) : 0);
  // Build the real parked fleet on a synthetic slope. Both origins
  // should produce the same stalls and the same collision slices.
  const data = structuredClone(flat);
  prepareMapData(data, { at: { x, z } });
  const gy = (a, b) => .007 * (a + x) - .004 * (b + z);
  const props = { data, net: { list: [] }, group: new THREE.Group(), colliders, gy, counts: {}, seed: 42 };
  Props.prototype.buildParkedCars.call(props);
  assert.equal(props.counts.parkedCars, stalls.length);
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < stalls.length; i++) {
    const [a, b, fx, fz] = stalls[i];
    props.parked.mesh.getMatrixAt(props.parked.ids[i], matrix);
    const p = new THREE.Vector3().setFromMatrixPosition(matrix);
    assert.ok(Math.hypot(p.x + x - a, p.z + z - b, p.y - gy(p.x, p.z) - .05) < .003);
    const forward = new THREE.Vector3(0, 0, -1).transformDirection(matrix);
    const expected = new THREE.Vector3(fx, .007 * fx - .004 * fz, fz).normalize();
    assert.ok(forward.distanceTo(expected) < .00001);
  }
  for (let i = 0; i < data.trees.length; i++) {
    const [a, b, type, scale, yaw] = data.trees[i];
    assert.ok(Math.hypot(a + x - flat.trees[i][0], b + z - flat.trees[i][1]) < 1e-6);
    assert.ok(type === 'shrub' && scale > 0 && Number.isFinite(yaw));
  }
  const places = wayfinding({ starts, roads }, desk);
  places.afterProps(ctx);
  const boxes = grid.boxes.map(b => [
    x + (b.maxX + b.minX) / 2, z + (b.maxZ + b.minZ) / 2,
    (b.maxX - b.minX) / 2, (b.maxZ - b.minZ) / 2,
  ]);
  for (const site of places.sites) {
    assert.ok(boxes.some(([a, c]) => Math.hypot(a - site.x, c - site.z) < 0.01), site.id);
  }
  assert.ok(boxes.length >= 360 + places.sites.length);
  assert.ok(boxes.every(([,,w,d]) => w < 6 && d < 6));
  return boxes;
}

const boxes = obstacles([265.6, 118], true);
const shifted = obstacles(starts.find(p => p.id === 'stone').p, false);
assert.equal(shifted.length, boxes.length);
assert.ok(shifted.every((b, i) => b.every((x, k) => Math.abs(x - boxes[i][k]) < 1e-6)));

// The projected half-width of each box along the normal must leave the
// travelled lanes clear. Use an endpoint distance beyond the segment ends.
const lanes = new SegmentHash(32);
for (const r of roads) {
  const st = roadStyle(r), lane = st.lanes * st.laneW / 2;
  for (let j = 1; j < r.p.length; j++) {
    const [ax, az] = r.p[j - 1], [bx, bz] = r.p[j];
    lanes.add({ ax, az, bx, bz, hw: lane, ext: Infinity, name: r.n });
  }
}
for (const [x, z, w, d] of boxes.concat(flat.trees.map(([x,z]) => [x,z,1,1]))) {
  lanes.forEachNear(x, z, Math.hypot(w, d), ({ ax, az, bx, bz, hw, name }, t) => {
    const u = x - ax - t * (bx-ax), v = z - az - t * (bz-az), gap = Math.hypot(u,v);
    assert.ok(gap > hw + (w * Math.abs(u) + d * Math.abs(v)) / gap, name + ' blocked at ' + [x,z]);
  });
}
console.log('PASS', boxes.length, 'obstacles including', stalls.length, 'parked cars and', flat.trees.length, 'plants, two origins, lanes clear');

// A street can have planted beds without any other trees. Check visible
// instances, including the height on sloped ground and removal at distance.
const bed = buildTreeMeshes([], { shrubs: [[4, 6, 'shrub', 1.2, .7]], groundAt: (x,z) => .1*x + .1*z });
assert.equal(bed.count, 0);
const shrub = bed.group.getObjectByName('veg-shrub');
for (const x of [0, 5000, 0]) {
  bed.update(1, new THREE.Vector3(x, 0, 0));
  assert.equal(shrub.count, x ? 0 : 1);
  if (!x) assert.deepEqual(Array.from(shrub.instanceMatrix.array.slice(12,15)), [4, 1, 6]);
}

// A grass raster under a road and under a deck just touching down, as on I-20 at Windsor.
// Verify the actual instanced blades, including after a jump has replaced the tile cache.
for (const desk of [true, false]) {
  const ground = new SegmentHash(), deckHash = new SegmentHash();
  // The camera travels 59 m and the new planting reaches another 37 m.
  // Both road segments must extend beyond the entire visible patch.
  ground.add({ ax: -120, az: 0, bx: 120, bz: 0, hw: 4, ha: 0.05, hb: 0.05 });
  deckHash.add({ ax: 0, az: -120, bx: 0, bz: 120, hw: 5, ha: 0.15, hb: 0.05 });
  const group = new THREE.Group(), source = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial());
  source.name = 'veg-grass'; group.add(source);
  const bush=source.clone(); bush.name='veg-shrub'; group.add(bush);
  const w = {
    props: { trees: { group } }, net: { segHash: ground.pack() }, deckHash,
    verge: { grassAt: () => 'rough' }, raster: { get: () => 0, any: () => false },
  };
  let requested=0;
  const reserved={
    occupies(x,z,r){ requested++; return Math.abs(x-724) < r + 3; },
    inSightline(x,z){ return z < -151; },
  };
  const grass = meadow(desk,reserved);
  const mesh = grass.afterProps({ world: w, offset: { x: 712.6, z: -141.8 }, groundAt: () => 0 });
  const brush=group.getObjectByName('veg-understory');
  assert.ok(brush?.isInstancedMesh);
  const first=new Map();
  for (const x of [0, 59, -59, 0]) {
    grass.update(1 / 30, { x, z: 0 });
    for (const plants of [mesh,brush,group.getObjectByName('atlanta-verge'),group.getObjectByName('atlanta-flowers')]) {
      assert.ok(plants.count>0, plants.name+' remains on the verges');
      const a=plants.instanceMatrix.array;
      for (let i=0;i<plants.count;i++) {
        const u=a[i*16+12], v=a[i*16+14], width=Math.hypot(a[i*16],a[i*16+2]);
        assert.ok(Math.abs(u)>5+width-.001 && Math.abs(v)>4+width-.001, plants.name+' in a lane at '+[u,v]);
        if (plants===brush) {
          assert.ok(Math.abs(u+712.6-724)>=width+2.999);
          assert.ok(!reserved.inSightline(u+712.6,v-141.8));
        }
      }
      if (x===0) {
        const snapshot=a.slice(0,16*plants.count);
        if (first.has(plants)) assert.deepEqual(snapshot,first.get(plants),'same planting on return');
        else first.set(plants,snapshot);
      }
    }
  }
  assert.ok(requested>0);
}
console.log('PASS grass and undergrowth clear roads and low decks, keep entrance signs visible and return in place');

{
  // A central walk, its side drive and the shorter connector rotated
  // into two perpendicular streets. The reserved strips stop at the curb.
  const house={x:10,z:20,d:10,w:10,nx:0,nz:1,setback:11,skew:0,form:3,seed:9,sign:1};
  const paved=pathMask([house,{...house,x:50,z:30,nx:1,nz:0}]);
  for(const [u,v,covered] of [[0,9,true],[6.93,3,true],[4,6.765,true],[0,17,false],[4,11,false],[4,4,false]]){
    assert.equal(paved(10+u,20+v,.1),covered,'north-south path '+[u,v]);
    assert.equal(paved(50+v,30-u,.1),covered,'east-west path '+[u,v]);
  }
  console.log('PASS private paving keeps the extra planting out of paths and driveways');
}
