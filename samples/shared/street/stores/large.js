// Large stores behind a car park: the red discount house, the grocery with its
// row of small shops, and the corner pharmacy.
import { surface, metal, lit } from '../model.js';
import { LAYOUTS } from './layouts.js';
import { STORES, SERVICES } from './brands.js';
import { dark, steel, white, pane, glow, hex, board, pylon, monument, corral, cart, mast, bin, bollards, clearance } from './parts.js';

const doors = (b, x, pairs, frame) => {
  for (let i = 0; i < pairs; i++) {
    const u = x + (i - (pairs - 1) / 2) * 2.5;
    b.box(u, 1.3, 0.07, 2.36, 2.56, 0.1, frame, 'flrt');
    for (const s of [-1, 1]) b.panel(u + s * 0.56, 1.28, 0.13, 1, 2.3, pane);
    b.box(u, 1.28, 0.15, 0.07, 2.3, 0.05, frame, 'f');
  }
};

export function discount(b, plan) {
  const L = LAYOUTS[plan], [s] = L.shells, big = plan === 'bigbox', front = s.z + s.d / 2;
  const [red] = STORES.merriday.colours.map(hex), paint = surface(red, 0.42, 0.08), k = big ? 1 : 0.82;
  const f = b.at(L.door, 0, front + 0.2), w = 20 * k, h = s.h + 1.9;
  // A deep red frame round the entrance, taller than the store.
  for (const x of [-1, 1]) f.box(x * (w / 2 - 0.75), h / 2, 1.05, 1.5, h, 2.2, paint, 'frblt');
  f.box(0, h - 1.75, 1.05, w, 3.5, 2.2, paint, 'frbltu');
  f.box(0, 4.05, 0.06, w - 3, 8.1, 0.1, white, 'f');
  // Daylight over the doors, in a white grid.
  f.panel(0, 6.15, 0.125, w - 3.6, 2.5, pane);
  for (let i = 1; i < 8; i++) f.close.box((i / 8 - 0.5) * (w - 3.6), 6.15, 0.14, 0.1, 2.5, 0.07, white, 'flr');
  f.box(0, 3.3, 1.2, w - 3.1, 0.2, 2.2, white, 'ftu');
  f.close.box(0, 3.18, 1.2, w - 4, 0.04, 0.3, glow, 'u');
  f.panel(0, h - 1.75, 2.17, 11.2 * k, 2.8 * k, f.print('merriday', 2.1, 0.03));
  f.panel(0, 4.2, 0.13, w * 0.62, (w * 0.62) / 12.8, f.print('departments', 1, 0.1));
  doors(f.close, 0, 4, surface(0xe8e6df, 0.4, 0.2));
  // The mark again at the far end, and a red band along the top of the wall.
  const wall = b.at(s.x, 0, front);
  wall.panel(-s.w / 2 + 8 * k, s.h - 2.7 * k, 0.07, 3.7 * k, 3.7 * k, wall.print('pinwheel', 1.8, 0.18));
  wall.box(L.door / 2 - s.w / 4 - w / 4, s.h - 0.32, 0.05, s.w / 2 + L.door - w / 2, 0.5, 0.12, paint, 'fu');
  const right = s.w / 2 - L.door - w / 2;
  if (right > 1) wall.box(s.w / 2 - right / 2, s.h - 0.32, 0.05, right, 0.5, 0.12, paint, 'fu');
  // Red spheres keep cars off the walk.
  for (const [x, z] of L.stops) { b.round(x, 0.2, z, 0.3, 0.4, paint, 10, 0.41, ''); b.round(x, 0.6, z, 0.41, 0.4, paint, 10, 0.24, 't'); }
  for (const [x, z] of L.corrals) corral(b, x, z, paint);
  for (const [x, z] of L.masts || []) mast(b, x, z);
  for (const s of [-1, 1]) bin(b, L.door + s * (w / 2 + 1), front + 1.1, red);
  if (b.desk) for (let i = 0; i < 9; i++) cart(b.fine, L.door + w / 2 - 2.6, front + 0.95 + i * 0.27, paint);
  pylon(b, L.sign[0], L.sign[1], 3.2, 3.4, [['pinwheel', 3.2, 1.3], ['merriday', 0.8, 1.6]], white, 2);
}

export function grocery(b) {
  const L = LAYOUTS.grocery, [a, r] = L.shells, plum = hex(STORES.sweetgum.colours[0]), paint = surface(plum, 0.5, 0.08);
  const front = a.z + a.d / 2, f = b.at(a.x, 0, front), brick = 0x9d5a43, stone = 0xd9ccb0;
  // Gabled entrance on brick piers.
  for (const x of [-1, 1]) for (const u of [3.3, 7.6]) { f.box(x * u, 2.1, 2.5, 0.95, 4.2, 0.95, brick, 'frbl'); f.close.box(x * u, 4.05, 2.5, 1.15, 0.2, 1.15, stone); f.close.box(x * u, 0.4, 2.5, 1.12, 0.8, 1.12, stone, 'frblt'); }
  f.box(0, 5.5, 1.45, 17.2, 2.7, 3.1, surface(0xe9dfc6, 0.85), 'frblu');
  f.face([[-8.6, 6.6, 3.02], [8.6, 6.6, 3.02], [8.6, 6.85, 3.02], [0, 10, 3.02], [-8.6, 6.85, 3.02]], surface(0xe9dfc6, 0.85));
  f.face([[-9, 6.75, 3.3], [0, 10.05, 3.3], [0, 10.05, -4], [-9, 6.75, -4]].reverse(), 0x5c5a52);
  f.face([[0, 10.05, 3.3], [9, 6.75, 3.3], [9, 6.75, -4], [0, 10.05, -4]].reverse(), 0x5c5a52);
  f.panel(0, 5.9, 3.04, 10.4, 2.11, f.print('sweetgum', 2, 0.18));
  f.close.box(0, 4.1, 1.45, 16.6, 0.04, 0.35, glow, 'u');
  doors(f.close, 0, 3, surface(plum, 0.5, 0.2));
  for (const x of [-1, 1]) {
    f.panel(x * 17, 5, 0.07, 7, 1.42, f.print('market', 1.4, 0.12));
    f.box(x * 17, 3.6, 0.8, 13, 0.9, 1.6, b.print('awning'), 'f'); f.box(x * 17, 4.02, 0.8, 13, 0.06, 1.6, paint, 'frltu');
    f.close.box(x * 13.6, 0.55, 1.05, 4.2, 0.5, 1.3, 0x7d6047, 'frblt'); f.close.at(x * 13.6, 0, 1.2).face([[-2.1, 0.8, 0.5], [2.1, 0.8, 0.5], [2.1, 1.28, -0.55], [-2.1, 1.28, -0.55]], b.print('produce', 0.4));
  }
  // The row of small shops shares one arcade.
  const row = b.at(r.x, 0, r.z + r.d / 2), step = r.w / SERVICES.length;
  row.box(0, 3.35, 1.5, r.w, 0.24, 3, surface(0xe9dfc6, 0.85), 'frltu');
  for (let i = 0; i <= SERVICES.length; i++) row.box((i / SERVICES.length - 0.5) * (r.w - 0.6), 1.65, 2.6, 0.46, 3.3, 0.46, brick, 'frbl');
  SERVICES.forEach((name, i) => {
    const x = (i + 0.5) * step - r.w / 2;
    row.panel(x, 4.25, 0.08, 4.8, 0.9, row.print(name, 1.6, 0.14));
    row.close.box(x + 2.2, 1.2, 0.07, 1.06, 2.36, 0.07, dark, 'flrt'); row.close.panel(x + 2.2, 1.24, 0.11, 0.86, 2.1, pane);
    if (b.desk) row.fine.panel(x - 2.2, 1.9, 0.09, 0.7, 1.05, row.fine.print(['poster-c', 'poster-b'][i % 2], 0.5));
  });
  for (const [x, z] of L.corrals) corral(b, x, z, paint);
  for (const [x, z] of L.masts) mast(b, x, z);
  bin(b, a.x + 9.6, front + 1); bin(b, a.x - 9.6, front + 1);
  if (b.desk) for (let i = 0; i < 8; i++) cart(b.fine, a.x + 6.2, front + 0.8 + i * 0.27, paint);
  pylon(b, L.sign[0], L.sign[1], 4.2, 2.8, [['sweetgum', 0.86], ['LAUNDRY', 0.7], ['NAILS & SPA', 0.7], ['TAX HELP', 0.7], ['TAILOR', 0.7]], metal(0x4b3a34, 0.5), 2);
}

export function pharmacy(b) {
  const L = LAYOUTS.pharmacy, [s] = L.shells, front = s.z + s.d / 2, sage = hex(STORES.sagebrook.colours[0]), paint = surface(sage, 0.5, 0.06);
  // A square tower holds the corner entrance.
  const t = b.at(s.x + s.w / 2 - 4, 0, front - 3.4);
  t.box(0, 4.3, 0, 8.6, 8.6, 8.4, surface(0xcfc3a9, 0.85), 'frbl');
  t.box(0, 8.75, 0, 9.4, 0.34, 9.2, paint); t.box(0, 0.45, 0, 8.72, 0.9, 8.52, 0x8c6a55, 'frblt');
  for (const side of [0, Math.PI / 2]) {
    const f = t.at(0, 0, 0, side), z = side ? 4.32 : 4.22;
    f.panel(0, 6.9, z + 0.02, 7.2, 1.473, f.print('sagebrook', 1.9, 0.16));
    f.box(0, 3.35, z + 0.6, 6.6, 0.2, 1.3, paint); f.close.box(0, 3.23, z + 0.6, 6, 0.03, 0.2, glow, 'u');
    f.panel(0, 4.55, z + 0.02, 5.4, 1.5, pane);
    for (const x of [-1.8, 0, 1.8]) f.close.box(x, 4.55, z + 0.04, 0.09, 1.5, 0.06, dark, 'flr');
    doors(f.close.at(0, 0, z), 0, side ? 1 : 2, white);
  }
  const wall = b.at(s.x, 0, front);
  wall.panel(-5.5, 4.55, 0.07, 6.6, 1.2, wall.print('pharmacy', 1.7, 0.14));
  wall.box(-4.2, 3.2, 0.6, 21, 0.16, 1.2, paint);
  // Two lanes under a flat canopy for prescriptions.
  const left = s.x - s.w / 2;
  b.box(left - 4.2, 4.25, -33.6, 8.4, 0.62, 8, paint, 'frbltu'); b.box(left - 4.2, 3.93, -33.6, 8.2, 0.04, 7.8, white, 'u');
  for (const z of [-31, -36]) b.box(-21.7, 2, z, 0.46, 4, 0.46, 0x8c6a55, 'frbl');
  b.close.box(left - 4.2, 3.9, -33.6, 0.5, 0.03, 5, glow, 'u');
  const win = b.at(left, 0, -33.6, -Math.PI / 2);
  win.box(0, 1.65, 0.14, 2.2, 1.5, 0.26, dark, 'frltu'); win.close.panel(0, 1.68, 0.28, 1.9, 1.2, lit(0xd9efe0, 1.5, 0.25));
  win.panel(0, 3.2, 0.06, 4.2, 0.76, win.print('pharmacy', 1.6, 0.14));
  bollards(b, [[left - 0.5, -31.8], [left - 0.5, -35.4]]); bin(b, s.x + s.w / 2 - 9.4, front + 1);
  clearance(b, left - 2.3, -29.2, 3.6, paint);
  monument(b, L.sign[0], L.sign[1], 3.4, 0.6955, 'sagebrook', surface(0x8c6a55, 0.85), 2.1);
  board(b, L.sign[0], 2.7, L.sign[1], 3.4, 0.618, 'pharmacy', white, 1.4, 0.4);
}
