// Fittings that several of the roadside stores share. Local metres, +z to the
// road. b is the level seen from afar, b.close and b.fine are added near by.
import { metal, surface, lit, lamp, enamel, TAU } from '../model.js';

export const steel = metal(0x9da3a6), dark = metal(0x2b3033), pale = 0xe9e6dc, concrete = 0xb9b4a8;
export const glow = lit(0xfff3d8, 3, 0.55);
// Door and transom glass. It mirrors the sky, with some light from inside after dark.
export const pane = surface(0x4d5f64, 0.13, 0.42, 0.28);
export const white = surface(0xf3f1ea, 0.55, 0.06);
export const hex = c => parseInt(c.slice(1), 16);

// The same sign on both sides of a slab.
export function board(b, x, y, z, w, h, tile, frame = dark, night = 1.3, depth = 0.34) {
  b.box(x, y, z, w + 0.12, h + 0.12, depth, frame);
  for (const side of [0, Math.PI]) {
    const a = b.at(x, y, z, side);
    a.panel(0, 0, depth / 2 + 0.012, w, h, a.print(tile, night, 0.14));
  }
}

// A round shade over a table for two.
export function umbrella(b, x, z, color, r = 1.35) {
  const c = b.close;
  b.round(x, 2.36, z, r, 0.52, color, 8, 0.06, '');
  c.round(x, 1.25, z, 0.03, 2.5, dark, 6);
  c.round(x, 0.72, z, 0.42, 0.05, 0x5b4632, 8);
  b.round(x, 0.07, z, 0.26, 0.14, dark, 8);
  if (!b.desk) return;
  for (let i = 0; i < 3; i++) {
    const a = i * TAU / 3 + x, s = b.fine.at(x + Math.sin(a) * 0.86, 0, z + Math.cos(a) * 0.86, a);
    s.box(0, 0.46, 0, 0.42, 0.05, 0.42, 0x5b4632); s.box(0, 0.76, 0.2, 0.42, 0.42, 0.04, 0x5b4632);
    for (const u of [-0.17, 0.17]) s.box(u, 0.22, 0, 0.04, 0.44, 0.36, dark, 'frbl');
  }
}

// Steel bollards with a sleeve.
export function bollards(b, list, color = 0xe2b93b, h = 0.95) {
  for (const [x, z] of list) b.close.round(x, h / 2, z, 0.085, h, color, 8);
}

export function bin(b, x, z, color = 0x2f3a36) {
  const c = b.close;
  c.box(x, 0.48, z, 0.52, 0.96, 0.52, color, 'frbl'); c.box(x, 0.99, z, 0.58, 0.1, 0.58, dark);
  if (b.desk) b.fine.panel(x, 0.82, z + 0.265, 0.34, 0.13, 0x101314);
}

// A pole or a pair of legs with stacked cabinets. rows: [tile, height, night].
export function pylon(b, x, z, w, foot, rows, frame = dark, legs = 1) {
  let y = foot;
  for (const [tile, h, night] of [...rows].reverse()) {
    board(b, x, y + h / 2, z, w, h, tile, frame, night ?? 1.35, 0.42);
    y += h + 0.12;
  }
  for (const s of legs === 1 ? [0] : [-1, 1]) b.box(x + s * (w / 2 - 0.22), foot / 2, z, legs === 1 ? 0.42 : 0.3, foot, 0.32, frame, 'frbl');
  b.box(x, 0.17, z, w + 0.5, 0.34, 1, concrete, 'frblt');
  return y;
}

// A ground sign: a brick or timber base with one cabinet on it.
export function monument(b, x, z, w, h, tile, base, top = 1.9) {
  b.box(x, (top - h) / 2, z, w + 0.5, top - h, 0.62, base, 'frblt');
  board(b, x, top - h / 2 + 0.06, z, w, h, tile, enamel, 1.3, 0.4);
  b.box(x, top + 0.17, z, w + 0.5, 0.1, 0.66, dark, 'frbltu');
}

// The lane marker, its order point and the bar that shows how high a car may be.
export function orderPoint(b, x, z, tile, paint) {
  b.box(x, 1.36, z, 2.5, 1.62, 0.24, paint, 'frblt');
  const a = b.at(x, 0, z, Math.PI);
  a.panel(0, 1.36, 0.132, 2.36, 1.48, a.print(tile, 2, 0.3));
  for (const s of [-1, 1]) b.close.box(x + s * 0.95, 0.27, z, 0.14, 0.55, 0.16, dark, 'frbl');
  b.close.box(x - 1.9, 0.72, z - 0.05, 0.34, 1.44, 0.3, paint, 'frblt');
  b.close.at(x - 1.9, 0, z, Math.PI).panel(0, 1.14, 0.21, 0.24, 0.3, lamp);
}
export function clearance(b, x, z, w, paint) {
  b.box(x - w / 2, 1.6, z, 0.16, 3.2, 0.16, paint, 'frblt');
  b.close.box(x - w / 2 + w * 0.42, 3.12, z, w * 0.84, 0.09, 0.09, paint);
  const s = b.close;
  for (const u of [0.24, 0.74]) s.box(x - w / 2 + w * u, 2.98, z, 0.025, 0.24, 0.025, dark, 'frbl');
  s.box(x - w / 2 + w * 0.49, 2.78, z, w * 0.6, 0.2, 0.08, 0xf2c230);
  s.panel(x - w / 2 + w * 0.49, 2.78, z + 0.045, w * 0.6, 0.2, s.print('clearance', 0.4));
  const back = s.at(x - w / 2 + w * 0.49, 2.78, z, Math.PI);
  back.panel(0, 0, 0.045, w * 0.6, 0.2, back.print('clearance', 0.4));
}
export function laneSign(b, x, z, paint) {
  b.close.box(x, 0.38, z, 0.12, 0.76, 0.12, dark, 'frbl');
  board(b.close, x, 1.02, z, 1.12, 0.56, 'drive', paint, 1.4, 0.16);
}

// Painted arrows and bars on the asphalt.
export function arrow(b, x, z, dir = 1, color = 0xe9e5d6) {
  const c = b.close;
  c.box(x, 0.062, z - dir * 0.5, 0.16, 0.012, 1.4, color, 't');
  c.face(dir > 0 ? [[x - 0.42, 0.069, z + 0.15], [x, 0.069, z + 1], [x + 0.42, 0.069, z + 0.15]] : [[x + 0.42, 0.069, z - 0.15], [x, 0.069, z - 1], [x - 0.42, 0.069, z - 0.15]], color);
}

// Two hoops, rails between them, and a row of nested carts on the desktop tier.
// It stands in a parking bay, so its long side runs across the site.
export function corral(at, px, pz, paint) {
  const b = at.at(px, 0, pz, Math.PI / 2), x = 0, z = 0, c = b.close;
  for (const s of [-1, 1]) {
    b.box(x + s * 0.95, 0.92, z, 0.06, 0.06, 4.7, steel, 'frblt');
    c.box(x + s * 0.95, 0.5, z, 0.05, 0.05, 4.7, steel, 'frblt');
    for (const v of [-2.3, 0, 2.3]) c.box(x + s * 0.95, 0.46, z + v, 0.06, 0.92, 0.06, steel, 'frbl');
  }
  b.box(x + 0.95, 1.35, z + 2.35, 0.07, 2.7, 0.07, steel, 'frbl');
  board(b, x + 0.95, 2.5, z + 2.35, 0.62, 1, 'return', paint, 0.3, 0.08);
  if (!b.desk) return;
  for (let i = 0; i < 6; i++) cart(b.fine, x, z - 1.6 + i * 0.4, paint);
}
export function cart(b, x, z, paint) {
  b.box(x, 0.74, z, 0.54, 0.36, 0.78, steel, 'frbl');
  b.box(x, 0.98, z + 0.43, 0.56, 0.055, 0.055, paint);
  b.box(x, 0.28, z, 0.5, 0.045, 0.74, steel, 'frblt');
  for (const s of [-1, 1]) b.box(x + s * 0.23, 0.5, z - 0.26, 0.035, 0.44, 0.035, steel, 'frbl');
}

// A lamp post for the smaller car parks. The engine lights the large ones.
export function mast(b, x, z) {
  b.round(x, 0.4, z, 0.3, 0.8, concrete, 8);
  b.box(x, 4.4, z, 0.13, 8, 0.13, dark, 'frbl');
  for (const s of [-1, 1]) {
    b.box(x + s * 0.62, 8.36, z, 1, 0.11, 0.34, dark, 'frblt');
    b.box(x + s * 0.66, 8.29, z, 0.8, 0.03, 0.28, glow, 'u');
  }
}
