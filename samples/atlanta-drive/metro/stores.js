// Filling stations, drive-throughs and large stores along the main roads. Where
// they stand comes from map/sites.json (samples/atlanta-drive/tools/place-stores.mjs). Here a
// site takes the generic lots under it out of the map and adds its buildings,
// paving, driveways, planting and models. All of it is in the map's bake frame.
import { hash } from '../../shared/architecture/layout.js';
import { storeShell } from '../../shared/architecture/stores.js';
import { StreetModels } from '../../shared/street/model.js';
import { bays } from '../../shared/street/stores/layouts.js';
import { LAYOUTS, frame, roadside, storeArt } from '../../shared/street/stores/index.js';
import { overlap, boxOf } from './architecture/lots.js';

const tile = 128;
const key = (x, z) => Math.floor(x / tile) * 65536 + Math.floor(z / tile);
const LAWN = 1.2; // of grass kept round a site, clear of the lots beside it

// A row of sites.json: plan, brand, x, z, yaw in degrees, and for each driveway
// the distance from the site's front edge to the edge of the road.
export function placeStore([k, brand, x, z, a, ...reach]) {
  const L = LAYOUTS[k], F = frame({ p: [x, z], a }), [cx, cz] = F.at(0, -L.d / 2);
  return { k, brand, L, F, reach, x: cx, z: cz, seed: hash(x * 10, z * 10), r: Math.hypot(L.w, L.d) / 2,
    ring: F.box([0, -L.d / 2, L.w, L.d]), box: { x: cx, z: cz, w: L.w, d: L.d, ax: F.c, az: -F.s } };
}

// Lots, shop aprons and flower beds that a site replaces.
export function clearStores(delta, stores) {
  const grid = new Map();
  for (const s of stores) for (let i = Math.floor((s.x - s.r - 40) / tile); i <= Math.floor((s.x + s.r + 40) / tile); i++)
    for (let j = Math.floor((s.z - s.r - 40) / tile); j <= Math.floor((s.z + s.r + 40) / tile); j++) {
      const k = i * 65536 + j;
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(s);
    }
  const taken = [], gone = [];
  const hit = (b, pad) => grid.get(key(b.x, b.z))?.find(s => overlap(s.box, b, pad));
  for (const list of ['plots', 'infill', 'edgeLots']) if (delta[list]) delta[list] = delta[list].filter(row => {
    const b = boxOf(row), s = hit(b, LAWN);
    if (!s) return true;
    gone.push(b); taken.push({ list, row, store: s });
    return false;
  });
  // The shop fronts of a lot go with its wall.
  if (delta.shopfronts) delta.shopfronts = delta.shopfronts.filter(row => {
    const [x, z, angle, count, span, depth] = row, turn = -angle * Math.PI / 180;
    const b = boxOf([x + Math.sin(turn) * depth / 2, z + Math.cos(turn) * depth / 2, count * span, depth, angle]);
    const s = hit(b, 0.4), wall = !s && grid.has(key(x, z)) && gone.some(g => overlap(g, boxOf([x, z, count * span, 1.2, angle])));
    if (s || wall) taken.push({ list: 'shopfronts', row, store: s });
    return !s && !wall;
  });
  if (delta.vergeBeds) delta.vergeBeds = delta.vergeBeds.filter(([x, z]) => !grid.get(key(x, z))?.some(s => {
    const [u, v] = s.F.local(x, z);
    return Math.abs(u) < s.L.w / 2 + 2 && v > -s.L.d - 2 && v < 9;
  }));
  return taken;
}

export function layStores(map, stores) {
  map.pads ||= [];
  for (const s of stores) {
    const { L, F, seed, reach } = s, rnd = i => (hash(seed, i) >>> 4 & 1023) / 1024;
    map.pads.push({ p: s.ring });
    for (const [i, shell] of L.shells.entries()) {
      const [x, z] = F.at(shell.x, shell.z);
      map.buildings.push({ p: F.box([shell.x, shell.z, shell.w, shell.d]), h: shell.h, t: 'retail', m: 'brick',
        store: { id: shell.id, x, z, nx: F.s, nz: F.c, w: shell.w, d: shell.d, h: shell.h, seed: hash(seed, i) } });
    }
    const inside = (rects, u, v) => rects.some(([x, z, w, d]) => Math.abs(u - x) < w / 2 - 1 && Math.abs(v - z) < d / 2 - 2);
    for (const [i, lot] of L.lots.entries()) {
      const cars = [];
      for (const aisle of lot.aisles) for (const [k, [u, v, fx, fz]] of bays(aisle).entries()) {
        if (rnd(k + 90 * i + 7) > lot.fill || !inside(lot.rects, u, v) || L.corrals?.some(c => Math.hypot(c[0] - u, c[1] - v) < 1.6)) continue;
        // Most drive in head first.
        const way = rnd(k + 90 * i + 1007) < 0.8 ? 1 : -1;
        cars.push([...F.at(u, v), ...F.turn(fx * way, fz * way)]);
      }
      if (!i) for (const [k, [u, v, fx, fz, chance]] of L.cars.entries()) if (rnd(k + 2003) < chance) cars.push([...F.at(u, v), ...F.turn(fx, fz)]);
      // A stretch of aisle too short for a bay keeps the engine from adding its own rows.
      const aisles = lot.aisles.length ? lot.aisles : [[0, -6, 0.5, -6]];
      map.parking.push({ p: lot.ring.map(p => F.at(...p)), a: aisles.map(([x0, z0, x1, z1]) => [F.at(x0, z0), F.at(x1, z1)]), cars, open: true });
    }
    for (const walk of L.walks) map.plazas.push({ p: F.box(walk) });
    for (const [i, [x, w]] of L.drives.entries()) map.roads.push({ p: [F.at(x, reach[i] - 0.3), F.at(x, 0), F.at(x, -4)], c: 'service', sv: 'driveway', w });
    s.trees = L.trees.map(([u, v], i) => i % 3 ? [...F.at(u, v), 'garden'] : F.at(u, v));
    for (const t of s.trees) map.trees.push(t);
  }
}

export function roadsideStores(rows, desk) {
  let stores = rows.map(placeStore), bins = new Map(), models;
  const trees = new Set(), spot = (x, z) => Math.round(x * 2) + ':' + Math.round(z * 2);
  const near = (x, z) => bins.get(key(x, z)) || [];
  function index() {
    bins = new Map();
    for (const s of stores) {
      for (let i = Math.floor((s.x - s.r - 12) / tile); i <= Math.floor((s.x + s.r + 12) / tile); i++)
        for (let j = Math.floor((s.z - s.r - 12) / tile); j <= Math.floor((s.z + s.r + 12) / tile); j++) {
          const k = i * 65536 + j;
          if (!bins.has(k)) bins.set(k, []);
          bins.get(k).push(s);
        }
    }
  }
  index();
  return {
    name: 'metroStores',
    get stores() { return stores; },
    get boxes() { return stores.map(s => s.box); },
    // Before any other lot is laid out.
    clear(delta, inRegion) {
      if (inRegion) { stores = stores.filter(s => s.ring.every(inRegion)); index(); }
      return clearStores(delta, stores);
    },
    lay(map) {
      layStores(map, stores);
      for (const s of stores) for (const [x, z] of s.trees) trees.add(spot(x, z));
    },
    // The whole site, up to the public walk.
    covers: (x, z, r = 0) => near(x, z).some(s => {
      const [u, v] = s.F.local(x, z);
      return Math.abs(u) < s.L.w / 2 + r && v < r && v > -s.L.d - r;
    }),
    // Street trees keep off the front too, where they would hide the signs.
    clears: (x, z) => !trees.has(spot(x, z)) && near(x, z).some(s => {
      const [u, v] = s.F.local(x, z);
      return Math.abs(u) < s.L.w / 2 + 1.5 && v < 8 && v > -s.L.d - 1.5;
    }),
    // Only what is paved or built on. The rest of a site has grass.
    paves: (x, z, r = 0) => near(x, z).some(s => {
      const [u, v] = s.F.local(x, z), on = ([a, b, w, d]) => Math.abs(u - a) < w / 2 + r && Math.abs(v - b) < d / 2 + r;
      return s.L.lots.some(lot => lot.rects.some(on)) || s.L.walks.some(on) || s.L.shells.some(q => on([q.x, q.z, q.w, q.d])) ||
        s.L.drives.some(([a, w]) => Math.abs(u - a) < w / 2 + r && v > -5 && v < 12) || s.L.solids.some(([a, b, w, d]) => on([a, b, 2 * w, 2 * d]));
    }),
    shell: out => storeShell(out, !desk),
    lights({ offset, world, groundAt }, lights) {
      if (!world.clustered) return;
      for (const s of stores) for (const [u, y, v, range, power] of s.L.lights) {
        const [a, b] = s.F.at(u, v), x = a - offset.x, z = b - offset.z;
        lights.push({ x, z, y: groundAt(x, z) + y, range, power, cool: true });
      }
    },
    afterProps({ offset, colliders, groundAt }) {
      if (!stores.length) return null;
      models = new StreetModels(storeArt(desk), desk, offset, groundAt);
      for (const { k, brand, L, F, x: cx, z: cz } of stores) {
        const [x, z] = F.at(0, 0);
        // (on the site's level pad: its middle, for the front edge is where the pad meets the slope of the street)
        models.place(k + brand, x, models.ground(cx, cz) + 0.045, z, F.yaw, b => roadside(b, k, brand), L.w > 60 ? [420, 120, 46] : [300, 95, 40]);
        for (const [u, v, w, d, h] of L.solids) {
          // Boxes in the world's axes, so a long one is cut into short lengths.
          const n = Math.ceil(Math.max(w, d) / Math.max(0.5, Math.min(w, d))), size = Math.min(w, d) + 0.05;
          for (let i = 0; i < n; i++) {
            const t = n > 1 ? (2 * i / (n - 1) - 1) * (Math.max(w, d) - Math.min(w, d)) : 0;
            const [a, b] = F.at(u + (w >= d ? t : 0), v + (w >= d ? 0 : t)), px = a - offset.x, pz = b - offset.z, y = groundAt(px, pz);
            colliders.add(px - size, y, px + size, y + h, pz - size, pz + size, 1);
          }
        }
      }
      return models.build();
    },
    update(dt, p, darkness) { models?.update(p, darkness, dt); },
  };
}
