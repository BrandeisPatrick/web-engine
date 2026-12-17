// Exercise the map decorations in both coordinate frames. Invalid ColliderGrid
// bounds are silently ignored, so check every addition and the travelled lanes.
import './helpers/dom-shim.mjs';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ColliderGrid, SegmentHash } from '../src/physics/spatial.js';
import { meadow } from '../samples/atlanta-drive/metro/landscape.js';
import { roadStyle } from '../src/world/RoadNetwork.js';
import { districtFronts } from '../samples/atlanta-drive/metro/districts.js';
import { wayfinding } from '../samples/atlanta-drive/metro/places.js';

const map = new URL('../samples/public/atlanta/map/metro.json.gz', import.meta.url);
const { starts, roads } = JSON.parse(gunzipSync(readFileSync(map)));

function obstacles([x, z], desk) {
  const grid = new ColliderGrid();
  const colliders = {
    add(...bounds) {
      assert.ok(grid.add(...bounds) >= 0, 'Invalid obstacle ' + bounds);
    },
  };
  const ctx = { offset: { x, z }, colliders };
  districtFronts({ put() {} }, ctx);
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
for (const r of roads) {
  const st = roadStyle(r), lane = st.lanes * st.laneW / 2;
  const xs = r.p.map(p => p[0]), zs = r.p.map(p => p[1]);
  const x0 = Math.min(...xs) - lane - 10, x1 = Math.max(...xs) + lane + 10;
  const z0 = Math.min(...zs) - lane - 10, z1 = Math.max(...zs) + lane + 10;
  for (const [x,z,w,d] of boxes) {
    if (x < x0 || x > x1 || z < z0 || z > z1) continue;
    for (let j = 1; j < r.p.length; j++) {
      const [a,b] = r.p[j - 1], [c,e] = r.p[j];
      const dx = c - a, dz = e - b, l = Math.hypot(dx, dz);
      const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (l * l)));
      const u = x - a - t * dx, v = z - b - t * dz, gap = Math.hypot(u,v);
      assert.ok(gap > lane + (w * Math.abs(u) + d * Math.abs(v)) / gap, r.n + ' blocked at ' + [x,z]);
    }
  }
}
console.log('PASS', boxes.length, 'district and park obstacles, two origins, lanes clear');

// A grass raster under a road and under a deck just touching down, as on I-20 at Windsor.
// Verify the actual instanced blades, including after a jump has replaced the tile cache.
for (const desk of [true, false]) {
  const ground = new SegmentHash(), deckHash = new SegmentHash();
  ground.add({ ax: -90, az: 0, bx: 90, bz: 0, hw: 4, ha: 0.05, hb: 0.05 });
  deckHash.add({ ax: 0, az: -90, bx: 0, bz: 90, hw: 5, ha: 0.15, hb: 0.05 });
  const group = new THREE.Group(), source = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial());
  source.name = 'veg-grass'; group.add(source);
  const w = {
    props: { trees: { group } }, net: { segHash: ground.pack() }, deckHash,
    verge: { grassAt: () => 'rough' }, raster: { get: () => 0, any: () => false },
  };
  const grass = meadow(desk);
  const mesh = grass.afterProps({ world: w, offset: { x: 712.6, z: -141.8 }, groundAt: () => 0 });
  for (const x of [0, 59, 0]) {
    grass.update(1 / 30, { x, z: 0 });
    assert.ok(mesh.count > 0, 'grass remains on the verges');
    for (let i = 0; i < mesh.count; i++) {
      const a = mesh.instanceMatrix.array, u = a[i * 16 + 12], v = a[i * 16 + 14];
      assert.ok(Math.abs(u) > 5 && Math.abs(v) > 4, 'grass in a lane at ' + [u, v]);
    }
  }
}
console.log('PASS grass stays off ground roads and low bridge decks at both quality levels');
