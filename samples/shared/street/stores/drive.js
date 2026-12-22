// The two drive-through buildings. Their walls, glazing and roofs come from the
// building kit. Lane, patio, boards, awnings and signs are here.
import { surface, metal, lit } from '../model.js';
import { LAYOUTS } from './layouts.js';
import { STORES } from './brands.js';
import { dark, steel, white, pane, glow, hex, board, umbrella, orderPoint, clearance, laneSign, arrow, bin, bollards, monument } from './parts.js';

function lane(b, L, menu, paint) {
  const { lane: l, shells: [s] } = L, left = s.x - s.w / 2;
  orderPoint(b, L.menu[0], L.menu[1], menu, paint);
  clearance(b.at(s.x + s.w / 2 - 0.6, 0, l.z, Math.PI / 2), 0, 0, 5, paint);
  laneSign(b, l.x - 2.9, -4.4, paint);
  for (const z of [l.window + 6, l.window - 7]) arrow(b, l.x, z, 1);
  // A kerb between the window and the lane, and the canopy over it.
  b.close.box(left - 0.42, 0.09, s.z, 0.5, 0.18, s.d - 1, 0xc9c6bc, 'frblt');
  b.box(left - 1.15, 3.1, l.window, 2.3, 0.2, 3.4, paint);
  b.close.box(left - 1.1, 2.985, l.window, 0.3, 0.03, 2.6, glow, 'u');
  const w = b.at(left, 0, l.window, -Math.PI / 2);
  w.box(0, 1.62, 0.16, 2, 1.5, 0.3, dark, 'frltu');
  w.close.panel(0, 1.66, 0.32, 1.72, 1.2, lit(0xf4c98a, 1.5, 0.2));
  w.close.box(0, 1.03, 0.36, 2.1, 0.07, 0.4, steel);
  if (b.desk) { w.fine.box(-0.02, 1.66, 0.34, 0.05, 1.2, 0.03, dark, 'f'); w.fine.panel(1.5, 1.6, 0.03, 0.62, 0.92, w.fine.print('poster-b', 0.6)); }
  bollards(b, [[left - 0.5, l.window + 2.3], [left - 0.5, l.window - 2.3]]);
}

function patio(b, L, color, fence) {
  const [x, z, w, d] = L.patio;
  for (const s of [-1, 1]) umbrella(b, L.shells[0].x + s * 2.7, -5.6, color);
  if (b.desk) umbrella(b, L.shells[0].x, -4.5, color, 1.2);
  // Low railing along the road, open at the middle.
  const c = b.close;
  for (const s of [-1, 1]) {
    const u = x + s * (w / 4 + 0.6), n = w / 2 - 1.2;
    c.box(u, 0.86, z + d / 2 - 0.15, n, 0.07, 0.07, fence); c.box(u, 0.2, z + d / 2 - 0.15, n, 0.05, 0.05, fence, 'frblt');
    for (let i = 0; i <= 3; i++) c.box(u + (i / 3 - 0.5) * n, 0.43, z + d / 2 - 0.15, 0.06, 0.86, 0.06, fence, 'frbl');
    if (b.desk) for (let i = 1; i < 12; i++) b.fine.panel(u + (i / 12 - 0.5) * n, 0.53, z + d / 2 - 0.12, 0.025, 0.62, fence);
  }
  bin(b, x + w / 2 - 0.5, z - d / 2 + 1.1);
}

export function coffeeHouse(b) {
  const L = LAYOUTS.coffee, [s] = L.shells, front = s.z + s.d / 2;
  const [green, , copper] = STORES.pinekettle.colours.map(hex), paint = surface(green, 0.55, 0.12), wood = 0xa06a40;
  lane(b, L, 'menu-coffee', paint);
  patio(b, L, surface(green, 0.8), dark);
  // Timber entrance frame that stands in front of the gabled end.
  const f = b.at(s.x, 0, front);
  for (const x of [-1, 1]) { f.box(x * 3.05, 1.72, 1.05, 0.26, 3.44, 0.26, wood, 'frbl'); f.box(x * 3.05, 3.3, 0.5, 0.2, 0.24, 1.3, wood); }
  f.box(0, 3.52, 0.62, 6.7, 0.2, 1.7, paint, 'frbltu');
  f.close.box(0, 3.4, 0.62, 6.2, 0.03, 1.3, b.print('slats'), 'u');
  // The name stands on the front edge of the canopy, where a driver close by still sees it.
  f.box(0, 3.98, 1.36, 4.5, 0.76, 0.1, paint); f.panel(0, 3.98, 1.43, 4.3, 0.674, f.print('pinekettle', 1.9, 0.16));
  f.box(0, 5.72, 0.09, 1.66, 1.66, 0.12, copper, 'frltu'); f.panel(0, 5.72, 0.19, 1.5, 1.5, f.print('kettle', 1.7, 0.18));
  for (const x of [-0.55, 0.55]) { f.close.box(x, 1.18, 0.07, 1.02, 2.32, 0.06, paint, 'flrt'); f.close.panel(x, 1.32, 0.105, 0.78, 1.8, pane); f.close.box(x * 0.3, 1.12, 0.14, 0.04, 0.5, 0.06, copper); }
  for (const x of [-2.05, 2.05]) { f.close.box(x, 2.88, 0.2, 0.16, 0.34, 0.24, dark); f.close.box(x, 2.72, 0.2, 0.12, 0.04, 0.18, glow, 'fu'); }
  if (b.desk) for (const x of [-2.5, 2.5]) { b.fine.at(s.x + x, 0, front + 0.62).box(0, 0.26, 0, 1.1, 0.5, 0.42, wood); for (let i = 0; i < 4; i++) b.fine.round(s.x + x - 0.36 + i * 0.24, 0.66, front + 0.62, 0.17, 0.36, i % 2 ? 0x58793f : 0x6f9148, 6, 0.06); }
  // Side wall on the car park.
  const r = b.at(s.x + s.w / 2, 0, s.z, Math.PI / 2);
  r.panel(-2.6, 3.72, 0.1, 3.6, 0.5625, r.print('pinekettle', 1.6, 0.14));
  for (const x of [-4.4, -0.4, 3.6]) r.box(x, 3.02, 0.55, 3.1, 0.1, 1.1, paint);
  monument(b, L.sign[0], L.sign[1], 2.7, 2.5 * 0.92, 'kettle', surface(0x6f665b, 0.85), 3.3);
}

export function burgerStand(b) {
  const L = LAYOUTS.burger, [s] = L.shells, front = s.z + s.d / 2;
  const [amber, black, red] = STORES.smashline.colours.map(hex), paint = surface(black, 0.45, 0.2), bright = lit(amber, 2.2, 0.4);
  lane(b, L, 'menu-burger', paint);
  patio(b, L, surface(amber, 0.8), surface(red, 0.5, 0.2));
  // An amber blade rises through the corner and an eyebrow runs round three sides.
  const f = b.at(s.x, 0, front);
  f.box(-s.w / 2 + 1.5, 3.7, 0.05, 2.5, 7.4, 1.1, surface(amber, 0.5, 0.05), 'frblt');
  f.panel(-s.w / 2 + 1.5, 6.25, 0.65, 2.1, 1.785, f.print('smash', 1.9, 0.03));
  f.box(1.1, 3.16, 0.5, s.w - 2.2 + 0.4, 0.22, 1.3, surface(red, 0.45, 0.1));
  f.box(1.1, 3.03, 0.5, s.w - 2.2 + 0.2, 0.05, 1.12, bright, 'fu');
  f.panel(1.5, 4.12, 0.11, 5.2, 0.975, f.print('smashline', 2, 0.03));
  const r = b.at(s.x + s.w / 2, 0, s.z, Math.PI / 2);
  r.box(0, 3.16, 0.45, s.d, 0.22, 1, surface(red, 0.45, 0.1)); r.box(0, 3.03, 0.45, s.d - 0.2, 0.05, 0.86, bright, 'fu');
  r.panel(3.6, 4.1, 0.11, 4.8, 0.9, r.print('smashline', 1.8, 0.03));
  for (const x of [0.45, 1.55]) { f.close.box(x, 1.18, 0.07, 1.02, 2.32, 0.06, dark, 'flrt'); f.close.panel(x, 1.2, 0.105, 0.86, 2.08, pane); f.close.box(x + (x > 1 ? -0.34 : 0.34), 1.12, 0.14, 0.04, 0.6, 0.06, steel); }
  if (b.desk) f.fine.panel(3.6, 1.7, 0.09, 0.8, 1.2, f.fine.print('poster-b', 0.7));
  const [px, pz] = L.sign;
  b.box(px, 2.2, pz, 0.34, 4.4, 0.34, paint, 'frbl'); b.box(px, 0.15, pz, 1.2, 0.3, 1, 0xb9b4a8, 'frblt');
  board(b, px, 4.9, pz, 2.7, 2.295, 'smash', metal(red, 0.4), 1.8, 0.4);
  board(b, px, 3.32, pz, 2.1, 0.525, 'enter', dark, 1.2, 0.4);
}
