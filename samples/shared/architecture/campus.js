// Original Emory-inspired marble halls. The arcade is open from the street
// to the back wall, with real soffits and reveals on the arches.
import { FACADE, PBR } from '@vibe/engine/world';
import { local, finish, dim, flags, shade, stone, iron, lamp, brass } from './masonry.js';
import { arch, door, sash, stairs, sconce } from './openings.js';
import { shrub } from './gardens.js';
import { clamp } from './layout.js';

const marble = finish(0xffede3, PBR.STUCCO_A, -13);
const blush = finish(0xfce0cf, PBR.STUCCO_B, -13);
const course = finish(0xd9c8b4, PBR.STUCCO_A, -13);
const trim = finish(0xfff6e6);
const red = finish(0xd46a42, PBR.PLAIN, -12),
  sienna = finish(0xb85231, PBR.PLAIN, -12);
const oak = finish(0x633f2a, PBR.PLAIN, -15);
const bronze = finish(0x48483c);
const recessed = dim(course, 0.55);
const verde = finish(0x597468, PBR.METAL);

function tower(g, z, y) {
  g.box(0, y - 0.69, z, 4.38, 1.18, 4.38, course);
  g.box(0, y + 0.42, z, 4.79, 0.27, 4.79, trim);
  for (let k = 0; k < 4; k++) {
    const wall = g.at(0, z, k);
    wall.panel(0, y + 0.69, 1.91, 3.82, 2.61, marble);
    wall.panel(0, y + 1, 1.944, 1.78, 2, shade);
    for (let i = -1; i <= 1; i++) wall.panel(i * 0.68, y + 0.91, 1.989, 0.108, 2.13, trim);
    wall.panel(0, y + 2.93, 1.98, 2.27, 0.15, trim);
  }
  g.box(0, y + 3.2, z, 4.35, 0.21, 4.35, course);
  g.roof(0, z, 4.12, 4.12, y + 3.6, 1.89, course, verde, trim, true, 0.21);
  g.box(0, y + 5.42, z, 0.11, 1.23, 0.11, brass);
  g.box(0, y + 6.58, z, 0.24, 0.25, 0.24, brass);
}

// Dimension the two pilasters on a pair of adjacent openings as a single
// pier. The bands meet at the spring line of each arch.
function colonnade(b, g, m, p, light) {
  const { w, form } = m;
  const { bays, bay, f, floor, inset, lower } = p;
  const arcade = form === 0,
    pier = Math.min(0.83, bay * 0.225),
    depth = arcade ? 0.68 : 0.79;
  const band = 0.164,
    r = (bay - pier) / 2 - band,
    v = f - depth / 2;
  const lintel = lower - 0.3,
    spring = lintel - r - band - 0.24;
  for (let i = 0; i <= bays; i++) {
    const u = i * bay - w / 2;
    const width = !i || i === bays ? pier * 0.5 : pier;
    const x = u + (!i ? 0.25 : i === bays ? -0.25 : 0) * pier;
    const top = arcade ? spring : lintel;
    if (b) {
      b.box(x, floor, v, width, top - floor, depth, blush, 'flrb');
      b.box(x, floor, v, width + 0.21, 0.45, depth + 0.19, course);
      b.box(x, top - 0.18, v, width + 0.18, 0.19, depth + 0.15, trim);
      if (arcade) b.box(x, top, v, width, lintel - top, depth, marble, 'flrb');
    }
    if (g && !light) {
      g.box(x, floor + 0.42, v, width + 0.29, 0.14, depth + 0.27, trim);
      g.box(x, top - 0.33, v, width + 0.091, 0.17, depth + 0.087, stone);
      g.panel(x, floor + 0.62, f + 0.03, width * 0.63, top - floor - 1.07, stone);
    }
    if (i === bays) continue;
    const cx = u + bay / 2;
    if (arcade && b) {
      arch(b, cx, spring, f, r, depth, band, null, marble, trim, light ? 7 : 11);
      for (const s of [-1, 1])
        b.box(cx + s * (r + band * 0.5), floor, f - depth * 0.5, band, spring - floor, depth + 0.069, stone, 'flr');
    }
    if (g && Math.abs(cx) < bay * 1.51) {
      g.box(cx, lintel - 0.51, f - inset * 0.51, 0.048, 0.55, 0.048, iron, 'flrb');
      g.box(cx, lintel - 0.98, f - inset * 0.51, 0.269, 0.48, 0.269, lamp);
      for (const h of [-1.04, -0.51]) g.box(cx, lintel + h, f - inset * 0.51, 0.36, 0.068, 0.36, bronze);
    }
  }
  b?.box(0, lintel, f - inset * 0.5, w + 0.16, 0.39, inset + 0.47, stone, 'flrtu');
}

function hallWalls(b, g, m, p, light) {
  const { w, d } = m;
  const { bays, f, floor, inset, lower, rows, fh, wing, college } = p;
  const hall = m.form === 1 ? blush : marble,
    entry = !wing || !college;
  for (let side = 0; side < 4; side++) {
    const B = b?.at(0, 0, side),
      G = !side ? g : null;
    for (let j = 0; j <= rows; j++) {
      const h = !j ? lower - floor : fh;
      const proj = !j && !wing ? inset : 0;
      const span = side % 2 ? d - proj : w;
      const off = side === 1 ? proj / 2 : side === 3 ? -proj / 2 : 0;
      const z = side % 2 ? w / 2 : f - (!side ? proj : 0);
      const y = !j ? floor : lower + (j - 1) * fh;
      const count = !side ? bays : Math.max(2, Math.round(span / 3.44));
      const bay = span / count;
      const finish = j ? hall : proj ? recessed : course;
      for (let i = 0; i < count; i++) {
        const x = off + (i + 0.5) * bay - span / 2;
        const gate = !side && !j && entry && Math.abs(x) < 0.15;
        const pair = (m.form === 1 && j) || (wing && bay > 4);
        if (gate) {
          B?.panel(x, y, z, bay, h, finish);
          B?.panel(x, y, z + 0.017, 1.76, 2.64, oak, 0, 0, 1, 1);
          if (G) {
            door(G, x, y, z, oak, trim, true);
            if (h > 3.5) G.panel(x, y + 2.71, z + 0.048, 1.87, 0.53, bronze);
            for (const s of [-1, 1]) sconce(G, x + s * 1.26, y + 2.14, z);
          }
        } else {
          const panes = pair ? 0 : bay > 3.2 ? 3 : 2;
          B?.window(x, y, z, bay, h, finish, i + side * 7, j, pair ? FACADE.PAIR : FACADE.SMALL, panes);
          if (G) {
            const sill = y + h * (pair ? 0.18 : 0.22),
              height = h * (pair ? 0.68 : 0.62);
            sash(G, x, sill, z, bay * (pair ? 0.9 : 0.5), height, trim, null, true, light);
            if (pair) G.panel(x, sill, z + 0.073, 0.105, height, stone);
            if (!light && j === 1 && !pair) {
              G.box(x, sill + height + 0.17, z + 0.117, bay * 0.59 + 0.41, 0.102, 0.26, trim, 'flrt');
              G.box(x, sill + height - 0.13, z + 0.137, 0.259, 0.39, 0.31, stone, 'flrt');
            }
          }
        }
      }
    }
  }
  if (!wing) colonnade(b, g, m, p, light);
  if (g) {
    for (let i = 0; i <= bays; i++) {
      const x = (w - 0.58) * (i / bays - 0.5),
        y = wing ? floor : lower + 0.14,
        top = lower + rows * fh - 0.41;
      if (m.form === 1 && i && i < bays) continue;
      g.box(x, y, f + 0.11, 0.439, top - y, 0.267, stone, 'flr');
      for (const k of [y, top - 0.31]) g.box(x, k, f + 0.12, 0.66, 0.318, 0.32, trim, 'flrt');
    }
    if (entry) {
      const width = Math.min(w - 0.73, college ? 6.4 : 4.5);
      const run = stairs(g, 0, f + 0.051, width, floor, flags);
      for (const s of [-1, 1]) {
        const x = (s * (width + 0.46)) / 2;
        g.box(x, -0.1, f + run * 0.5, 0.46, floor + 0.42, run + 0.21, course);
        g.box(x, floor + 0.31, f + run * 0.5, 0.53, 0.127, run + 0.27, trim);
        if (college) {
          g.box(x, floor + 0.44, f + run - 0.15, 0.07, 1.55, 0.07, bronze);
          g.box(x, floor + 1.98, f + run - 0.15, 0.286, 0.358, 0.286, lamp);
          g.box(x, floor + 2.32, f + run - 0.15, 0.41, 0.086, 0.41, bronze);
        }
      }
      if (!college && m.setback > run && m.setback < 26)
        g.floor(0, 0.056, f + (run + m.setback) / 2, width * 0.65, m.setback - run, flags);
    }
    if (college || m.setback > 3.7) {
      const span = wing && college ? 1 : 5.1;
      const n = clamp(Math.round((w / 2 - span) / 2.74), 1, 6);
      for (const s of [-1, 1])
        for (let i = 0; i < n; i++) {
          const x = s * (span + ((i + 0.5) * (w / 2 - span)) / n);
          if (Math.abs(x) < w / 2 && Math.abs(x) >= span)
            shrub(g, x, f + 1.32, 2.61, 1.1 + (i % 3) * 0.17, m.seed + i, !light && i % 3 === 0);
        }
    }
  }
}

export function college({ building, base, near, offset }, light = false) {
  const m = building.atl,
    { w, d, form } = m;
  const b = local(base, m, offset),
    g = local(near, m, offset);
  const wing = form === 2,
    college = !!building.college;
  const bays = Math.max(3, Math.round((w / (wing ? 3.2 : 3.93) - 1) / 2) * 2 + 1);
  const inset = wing ? 0 : Math.min(d * 0.32, 2.31);
  const f = d / 2,
    floor = 0.84,
    lower = wing ? 4.76 : 5.89;
  const rows = clamp(Math.round((building.h - lower) / 3.84), 1, 6);
  const fh = clamp((building.h - lower) / rows, 3.41, 4.35);
  const eave = lower + rows * fh,
    rise = clamp(Math.min(d, w) * 0.167, 1.63, 3.67);
  if (b) {
    b.box(0, -0.18, 0, w + 0.12, floor + 0.18, d + 0.12, course, 'flrtb');
    b.box(0, lower - 0.19, 0, w + 0.49, 0.32, d + 0.57, trim);
    b.box(0, eave - 0.44, 0, w + 0.54, 0.37, d + 0.56, course);
    b.roof(0, 0, w, d, eave + 0.17, rise, marble, form === 1 ? sienna : red, trim, true, 0.6);
    if (college && form === 1) tower(b, 0, eave + rise);
  }
  if (g) {
    g.box(0, eave - 0.51, 0, w + 0.67, 0.134, d + 0.71, trim, 'flrb');
    if (!light) {
      const n = Math.round(w / 0.5);
      for (let i = 0; i < n; i++)
        g.box(((i + 0.5) * w) / n - w / 2, eave - 0.25, f + 0.4, 0.188, 0.22, 0.3, trim, 'flru');
    }
  }
  hallWalls(b, g, m, { bays, bay: w / bays, f, floor, inset, lower, rows, fh, wing, college }, light);
}
