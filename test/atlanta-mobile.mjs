// node test/atlanta-mobile.mjs
import './helpers/dom-shim.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { unpackMap } from '../src/world/MapPack.js';
import { Charted } from '../src/world/MapData.js';
import { RoadNetwork } from '../src/world/RoadNetwork.js';
import { ColliderGrid, PagedRaster } from '../src/physics/spatial.js';
import { resolveQuality } from '../src/core/Quality.js';
import { atlantaQuality } from '../samples/atlanta-drive/mobile.js';
import { recoveryDrive } from '../samples/atlanta-drive/metro/recovery.js';
import { RouteGuide } from '../samples/atlanta-drive/metro/routes.js';

const phone = { userAgent: 'iPhone', maxTouchPoints: 5, coarse: true };
const mac = { userAgent: 'Macintosh', maxTouchPoints: 0, coarse: false, hardwareConcurrency: 10 };
const overrides = { mobile: { atl: {} }, desktop: { atl: {} } };
function choice(env, extra) {
  const q = resolveQuality({ env, overrides, search: '', contextLosses: 0, ...extra });
  atlantaQuality(q, overrides, env);
  return q;
}
assert.equal(choice(mac).settings.atl.compact, undefined);
assert.equal(choice({ ...mac, phone: true }).settings.atl.area.reach, 4200); // (?phone on a computer: an Android phone's area)
assert.equal(choice({ ...mac, maxTouchPoints: 5 }).settings.atl.regional, true);
assert.equal(choice({ ...mac, coarse: true }).settings.atl.regional, true);
assert.equal(choice({ ...mac, userAgent: 'Macintosh Chrome/149.0 Safari/537.36', coarse: true }).settings.atl.area.reach, 4200); // (not an iPad: Android's area)
assert.equal(choice(phone).settings.engine.maxPixelRatio, 1);
assert.equal(choice(phone).settings.atl.retry, false);
assert.equal(choice(phone, { search: '?quality=desktop' }).tier, 'desktop');
const retry = choice(phone, { crashed: true, search: '?quality=desktop' });
assert.equal(retry.tier, 'mobile');
assert.equal(retry.settings.atl.retry, true);
assert.equal(retry.settings.world.trafficHd, false);
assert.equal(choice(phone).settings.atl.retry, false);
// every phone builds an area round the car: Android's larger than iOS's, a retry's the smallest
const android = { ...phone, userAgent: 'Android' }, reach = (...a) => choice(...a).settings.atl.area.reach;
assert.equal(choice(android).settings.atl.regional, true);
assert.ok(reach(android) > reach(phone) && reach(phone) > reach(phone, { crashed: true }));
assert.equal(reach(android, { contextLosses: 1 }), reach(phone, { crashed: true }));
assert.equal(reach({ ...android, continuing: { small: false } }), reach(android)); // the next area is as large
assert.equal(reach({ ...android, continuing: { small: true } }), reach(phone)); // but not after a crash

// The outline's holes have opposite normals. Visiting either edge repeatedly
// must give exactly the original boxes, once, without expanding the other.
const chart = new Charted([[[-900,-900],[900,-900],[900,900],[-900,900]]],
  [[[510,520],[610,570],[510,620]]]);
const grid = new ColliderGrid(32).page(128, true);
chart.streamWalls(grid, 6);
grid.focus(0, 0, 150);
assert.equal(grid.count, 0);
const walls = chart.walls(6);
grid.focus(560, 570, 140);
assert.ok(grid.count > 0 && grid.count < walls.length);
const n = grid.count;
grid.focus(0, 0, 150);
grid.focus(560, 570, 140);
assert.equal(grid.count, n);
grid.focus(0, 0, 2000);
const asRow = b => [b.minX,b.minY,b.maxX,b.maxY,b.minZ,b.maxZ,b.nx,b.nz].join();
assert.deepEqual(grid.boxes.map(asRow).sort(), walls.map(b => b.join()).sort());

// Same crossing, pavement mask and kerb geometry whether built at once
// or streamed after the load-time road graph has been released.
function junction(walkCell, walk) {
  const roads = [[[0,-80],[0,0],[0,80]],[[-90,0],[0,0],[90,0]]].map(p => ({ p, c: 'secondary', x: [1], l: 2 }));
  const raster = new PagedRaster(-125, -125, 125, 125, 1);
  const net = new RoadNetwork({ roads, raster, walk, walkCell });
  net.prepare(); net.build();
  return net;
}
for (const detailed of [false, true]) {
  const full = junction(0, detailed), small = junction(32, detailed);
  assert.ok(full.cornerCount > 0 && full.walk.n > 0);
  assert.equal(small.walk.n, 0);
  assert.deepEqual(small.raster.pages, full.raster.pages);
  const tiles = [...small.walkTiles.values()];
  assert.ok(tiles.length > 1);
  small.dropPlan();
  for (let pass = 0; pass < 2; pass++) {
    let verts = 0, tactile = 0;
    for (const tile of tiles) {
      const build = small.walkMeshes(tile, undefined, detailed);
      let result;
      do { result = build.next(); } while (!result.done);
      for (const m of result.value) {
        if (m.name === 'tactile') tactile += m.geometry.attributes.position.count;
        else verts += m.geometry.attributes.position.count;
        m.geometry.dispose();
      }
    }
    assert.equal(verts, full.walk.n);
    assert.equal(tactile, full.tactile.n);
    assert.deepEqual(small.raster.pages, full.raster.pages);
  }
}

// Use the production input. A remote route must still reach Stone Mountain
// even though its scenery is outside the expressway's initial 3D region.
const file = name => readFileSync(new URL('../samples/public/atlanta/map/' + name, import.meta.url));
const city = JSON.parse(file('city.json')), metro = unpackMap(JSON.parse(gunzipSync(file('metro.json.gz'))));
const roads = [...city.roads, ...metro.roads];
const start = { x: 2946.38, z: -5341.98, heading: 1.8884 };
const stone = metro.starts.find(s => s.id === 'stone');
const dest = { ...stone, p: [stone.p[0] - start.x, stone.p[1] - start.z] };
let previous = Infinity;
for (const env of [[android], [phone], [phone, { crashed: true }]]) { // (chosen here: the choices share one atl object)
  const { settings: S } = choice(...env), area = recoveryDrive({ S }, null);
  const map = { roads, bounds: metro.bounds };
  const inside = area.configure(map, start);
  assert.ok(inside([start.x, start.z]) && !inside(stone.p));
  assert.ok(map.roads.length > 0 && map.roads.length < roads.length * (S.atl.area.crowd > 2600 ? .7 : 1 / 3));
  assert.ok(map.roads.length < previous);
  previous = map.roads.length;
  const inset = area.minimap({});
  assert.equal(inset.roads.length, roads.length);
  assert.equal(inset.roadClasses.length, roads.length);
  assert.equal(inset.roadLanes.length, roads.length);
  const guide = new RouteGuide(area.roads);
  guide.select(dest);
  assert.ok(guide.from(0, 0, start.heading, .05).distance > 5000);
}
console.log('PASS  Atlanta mobile quality, repeated visits, street geometry, route coverage and crash recovery');
