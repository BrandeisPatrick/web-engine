// Stand-alone builders for the Asset library and other samples. Reuse the very same geometry,
// finishes and lettering as the pilot without constructing a city or fetching a map.
import { streetArt } from './street/art.js';
import { StreetModels, brass, trim, enamel, lamp, metal } from './street/model.js';
import { rondelle as hotelDetails } from './street/hotel.js';
import { whitlock as towerDetails } from './street/tower.js';
import { gatehouse as garageDetails } from './street/garage.js';
export { theatre } from './street/lyric.js';
export { bicycle } from './street/transit.js';
export { shop } from './street/shops.js';
export { bench, flowerBox, urn } from './street/fixtures.js';
export { dispenser, meter, basket, treeGuard } from './street/curb.js';
export { bookCart } from './street/displays.js';
export { patio, sandwichBoard } from './street/cafe.js';
export { lampPier, nameplate, notice, rail } from './street/park.js';
export { fountain } from './street/fountain.js';
export { roadside } from './street/stores/index.js';
import { storeArt } from './street/stores/art.js';
import { LAYOUTS, bays } from './street/stores/layouts.js';

// The city already supplies walls, slabs, doors and columns. Include those supports when
// making an independent storefront. These short sections never go into the map's batches.
export function rondelle(b) {
  const stone = 0xc6b499, bronze = metal(0x413831);
  b.box(0, 0.073, 1.40, 43.43, 0.146, 9.53, 0xbbae9c);
  b.box(0, 2.68, -3.166, 43.42, 5.37, 0.35, bronze);
  b.box(0, 5.72, -1.63, 43.44, 1.24, 3.45, stone);
  b.box(0, 6.322, -1.61, 43.55, 0.143, 3.62, bronze);
  for (const s of [-1, 1]) {
    for (const i of [0.5, 1.5, 2.5]) {
      const edge = i === 2.5;
      b.box(s * (8.68 * i - (edge ? 0.45 : 0)), 2.61, -1.481, edge ? 0.96 : 1.873, 5.2, 3.05, stone);
    }
    const post = b.at(s * 10, 0, 4.45);
    post.box(0, 2.62, 0, 0.591, 5.24, 0.591, bronze);
    post.box(0, 0.537, 0, 0.785, 0.866, 0.785, bronze);
    for (const y of [0.95, 4.91, 5.12]) post.box(0, y, 0, 0.859, 0.137, 0.859, brass);
  }
  b.box(0, 5.659, 2.593, 23.98, 0.741, 5.18, bronze);
  b.box(0, 6.044, 2.582, 24.121, 0.06, 5.297, brass);
  hotelDetails(b);
}

// A cross section through the Whitlock's ground storey. The gaps between piers are
// the recessed lobby, secondary entrances and gallery windows from the Blender mesh.
export function whitlock(b) {
  const stone = 0xb7896d, cap = 0xe2c09f, pane = metal(0x384452, 0.21);
  b.box(0, 0.088, -1.59, 51, 0.176, 12.82, 0xa9846d);
  b.box(0, 2.305, -7.78, 50.99, 4.61, 0.44, stone);
  b.box(0, 4.48, -5.56, 10.8, 0.17, 4.13, cap);
  b.box(0, 6.371, -5.61, 10.8, 3.958, 4.78, pane);
  for (let i = -4; i <= 4; i++) b.box(i * 1.08, 6.371, -3.193, 0.075, 3.96, 0.12, trim);
  for (const y of [4.41, 6.323, 8.32]) b.box(0, y, -3.16, 10.8, 0.107, 0.133, brass);
  b.box(0, 3.665, -2.53, 7.44, 0.28, 1.87, trim);
  b.box(0, 3.516, -2.53, 7.26, 0.032, 1.762, lamp);
  b.box(0, 0.753, -6.94, 3, 1.106, 1.244, 0x66452e);
  b.box(0, 1.262, -6.94, 3.1, 0.115, 1.49, cap);
  for (let i = -3; i <= 3; i++) b.box(i * 1.1, 2.299, -3.54, 0.079, 4.231, 0.117, trim);
  for (const y of [3.221, 4.345]) b.box(0, y, -3.53, 10.8, 0.07, 0.122, brass);
  for (const s of [-1, 1]) {
    for (const [x, w] of [[6.825, 2.85], [11.8, 2.3]]) {
      b.box(s * x, 4.17, -3.84, w, 8.34, 7.68, stone);
      for (const y of [0.47, 7.991]) b.box(s * x, y, 0, w + 0.12, 0.624, 0.389, cap);
      for (let i = 1; i < 10; i++) b.box(s * x, 0.736 + i * 0.707, 0, w, 0.029, 0.052, 0x946855);
    }
    b.box(s * 9.45, 4.155, -5.011, 2.4, 8.31, 5.273, stone);
    b.box(s * 9.45, 5.66, -1.21, 2.4, 5.306, 2.42, stone);
    for (const x of [8.31, 9.45, 10.59]) b.box(s * x, 1.609, -0.697, 0.072, 2.901, 0.131, trim);
    const w = s < 0 ? 12.6 : 10.5;
    const g = s < 0 ? b.at(-19.35, 0, 2.47, -0.004) : b.at(18.2, 0, 3.13, 0.002);
    g.box(0, 1.598, -5.184, w, 3.196, 5.807, stone);
    g.box(0, 3.672, -4, w, 1.344, 8, stone);
    g.box(0, 4.343, -4, w + 0.18, 0.221, 8.367, cap);
    for (const x of [-1, 0, 1]) g.box(x * (w * 0.365 + 0.75), 1.564, -1.17,
      Math.abs(x) ? w * 0.27 - 1.49 : w * 0.46 - 2.98, 3.128, 2.34, stone);
  }
  towerDetails(b);
}

export function gatehouse(b) {
  garageDetails(b);
  b.box(3.63, 4.391, -0.056, 0.259, 3.385, 0.228, enamel);
  b.close.beam([3.63, 3.625, 1.735], [3.63, 3.031, 0.258], 0.082, trim);
}

// The paving of a roadside store. In the city it belongs to the ground.
export function forecourt(b, name) {
  const L = LAYOUTS[name];
  b.box(0, -0.06, -L.d / 2 + 1, L.w + 2, 0.12, L.d + 4, 0x5f7041, 'frblt');
  for (const { rects, aisles } of L.lots) {
    for (const [x, z, w, d] of rects) b.box(x, 0.02, z, w, 0.04, d, 0x4b4d4d, 't');
    const inside = (u, v) => rects.some(([x, z, w, d]) => Math.abs(u - x) < w / 2 && Math.abs(v - z) < d / 2);
    for (const aisle of aisles) for (const [x, z, fx, fz] of bays(aisle)) {
      if (!inside(x, z)) continue;
      const c = b.at(x, 0.045, z, Math.atan2(fx, fz));
      for (const s of [-1, 1]) c.box(s * 1.35, 0, 0, 0.1, 0.01, 5.4, 0xdedbd0, 't');
    }
  }
  for (const [x, z, w, d] of L.walks) b.box(x, 0.07, z, w, 0.14, d, 0xc3bcae, 'frblt');
  for (const [x, w] of L.drives) b.box(x, 0.022, 0, w, 0.044, 5, 0x4b4d4d, 't');
}

/** The roadside stores share a sign atlas of their own. The use is the same as makeStreetKit. */
export function makeStoreKit({ desktop = true } = {}) {
  return new StreetModels(storeArt(desktop), desktop, { x: 0, z: 0 });
}

/**
 * Share one atlas and up to two draws across all placements. Call put(name,x,y,z,yaw,build)
 * for each instance, then build() once. A name denotes one geometry, including its arguments.
 * The returned group can be moved as a whole. For distance switching, give update() the camera
 * position in the group's local coordinates. Pass null to show all the detail.
 */
export function makeStreetKit({ desktop = true } = {}) {
  return new StreetModels(streetArt(desktop), desktop, { x: 0, z: 0 });
}
