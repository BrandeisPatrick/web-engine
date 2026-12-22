// A filling station: canopy with a lit fascia, islands with two dispensers
// each, the price sign at the road and the front of its small shop.
import { surface, metal, lit } from '../model.js';
import { LAYOUTS } from './layouts.js';
import { STORES } from './brands.js';
import { steel, dark, white, pane, glow, hex, board, pylon, bin, bollards, arrow } from './parts.js';

export function station(b, id, plan) {
  const L = LAYOUTS[plan], { canopy: C, islands } = L, [store] = L.shells;
  const [main, , accent] = STORES[id].colours.map(hex), brand = surface(main, 0.42, 0.12), strip = lit(accent, 2.2, 0.35);
  const top = C.y + 1.06, c = b.close;

  // Canopy: a band round four sides, soffit with flush lamps, roof.
  b.box(C.x, C.y + 0.53, C.z, C.w, 1.06, C.d, brand, 'frbl');
  b.box(C.x, C.y + 0.02, C.z, C.w - 0.02, 0.04, C.d - 0.02, surface(0xf3f1ea, 0.55, 0.06, 0.09), 'u');
  b.box(C.x, top - 0.08, C.z, C.w - 0.1, 0.04, C.d - 0.1, 0x8e908c, 't');
  b.box(C.x, C.y + 0.13, C.z, C.w + 0.07, 0.13, C.d + 0.07, strip, 'frblu');
  b.box(C.x, top - 0.03, C.z, C.w + 0.08, 0.09, C.d + 0.08, id === 'lodestar' ? white : strip, 'frbltu');
  for (const [side, across, out] of [[0, C.w, C.d / 2], [Math.PI, C.w, C.d / 2], [Math.PI / 2, C.d, C.w / 2], [-Math.PI / 2, C.d, C.w / 2]]) {
    const f = b.at(C.x, C.y + 0.6, C.z, side), w = Math.min(7.2, across * 0.5);
    f.panel(side ? 0 : -across / 2 + w / 2 + 0.7, 0, out + 0.045, w, w / 8, f.print(id, 2.1, 0.02));
  }
  const rows = C.d > 11 ? [-4.1, 0, 4.1] : [-2.6, 2.6];
  for (const x of islands) for (const s of [-1, 1]) for (const z of rows) b.box(C.x + x + s * 2.35, C.y - 0.012, C.z + z, 0.62, 0.035, 0.62, glow, 'u');

  for (const x of islands) {
    b.box(x, 0.1, C.z, 1.24, 0.2, 6.7, 0xc9c6bc, 'frblt');
    b.box(x, C.y / 2, C.z, 0.42, C.y, 0.42, white, 'frbl');
    c.box(x, 0.75, C.z, 0.5, 1.3, 0.5, brand, 'frblt');
    for (const s of [-1, 1]) {
      const p = b.at(x, 0.2, C.z + s * 1.95);
      p.box(0, 0.98, 0, 0.62, 1.96, 0.94, surface(0xdedfda, 0.42, 0.2), 'frblt');
      p.box(0, 2.14, 0, 0.66, 0.36, 1.02, brand, 'frbltu');
      // The dials face the cars on both sides of the island.
      for (const side of [-1, 1]) {
        const f = c.at(0, 0, 0).at(x, 0.2, C.z + s * 1.95, side * Math.PI / 2);
        f.panel(0, 1.12, 0.325, 0.86, 1.3, f.print('pump', 0.55, 0.05));
        f.panel(0, 2.14, 0.345, 0.94, 0.2, strip);
        if (!b.desk) continue;
        const n = b.fine.at(x, 0.2, C.z + s * 1.95, side * Math.PI / 2);
        for (const u of [-0.24, 0.24]) {
          n.beam([u, 1.34, 0.36], [u * 1.7, 0.42, 0.44], 0.035, 0x14181a);
          n.beam([u * 1.7, 0.42, 0.44], [u * 1.9, 1.02, 0.35], 0.035, 0x14181a);
          n.box(u, 1.28, 0.38, 0.09, 0.16, 0.12, u < 0 ? 0x24282b : 0x2d7d4a);
        }
      }
      bollards(b, [[x - 0.36, C.z + s * 3.1], [x + 0.36, C.z + s * 3.1]]);
    }
    bin(b, x, C.z + 0.62, main);
    if (b.desk) { b.fine.box(x + 0.42, 0.78, C.z - 0.6, 0.12, 0.5, 0.34, 0x3a78a8); b.fine.box(x, 1.62, C.z + 0.215, 0.36, 0.46, 0.02, white); }
    for (const s of [-1, 1]) arrow(b, x + s * 2.35, C.z + s * 5.4, s);
  }

  // Shop front. Walls, glass and roof are in the building batch.
  const front = store.z + store.d / 2, s = b.at(store.x, 0, front);
  s.box(0, 4.28, 0.14, store.w + 0.16, 0.92, 0.26, surface(0x7b1e22, 0.5, 0.08), 'frltu');
  s.panel(0, 4.28, 0.285, 4.6, 0.767, s.print('stopwell', 1.9, 0.02));
  s.box(0, 3.62, 0.75, store.w * 0.56, 0.12, 1.5, dark, 'frltu');
  s.close.box(0, 3.55, 0.75, store.w * 0.5, 0.03, 0.18, glow, 'u');
  const n = s.close, wide = store.w / 2;
  for (const x of [-0.62, 0.62]) { n.box(x, 1.2, 0.06, 1.16, 2.36, 0.05, dark, 'flrt'); n.panel(x, 1.24, 0.09, 1, 2.12, pane); n.box(x * 0.24, 1.15, 0.13, 0.05, 0.6, 0.07, steel); }
  n.panel(0, 2.66, 0.1, 1.9, 0.475, n.print('enter', 1.2, 0.1));
  n.box(wide - 2.1, 1.02, 0.55, 2.2, 1.9, 0.86, white, 'frlt');
  for (const u of [-0.55, 0.55]) n.panel(wide - 2.1 + u, 1.06, 0.99, 1.02, 1.5, n.print('ice', 0.5, 0.05));
  n.box(-wide + 1.7, 0.85, 0.5, 1.7, 1.6, 0.7, steel, 'frlt');
  if (b.desk) {
    const f = s.fine;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) f.round(-wide + 1.12 + i * 0.39, 0.42 + j * 0.74, 0.88, 0.16, 0.5, 0xe8e6df, 8, 0.13);
    for (const [i, t] of [[-1, 'poster-a'], [1, 'poster-b']]) f.panel(i * (wide * 0.44), 2.36, 0.11, 0.7, 1.05, f.print(t, 0.5));
  }
  const [ax, az] = L.air;
  c.box(ax, 0.85, az, 0.62, 1.7, 0.5, surface(0xd8d9d3, 0.5, 0.2), 'frblt'); c.box(ax, 1.42, az + 0.26, 0.5, 0.34, 0.02, strip, 'f');
  if (b.desk) b.fine.round(ax + 0.36, 0.95, az, 0.26, 0.1, 0x202426, 10);

  // Price sign on two legs, cabinet over cabinet.
  const [px, pz] = L.sign;
  pylon(b, px, pz, 2.5, 3.1, [[id + '-head', 1.25], ['prices', 1.86, 1.9], ['stopwell', 0.42]], metal(main, 0.4), 2);
}
