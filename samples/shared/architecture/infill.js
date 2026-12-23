// City blocks: flat-roofed infill houses in render, brick and cedar, brick
// rows with a stoop to every door, and the four-flat buildings of the twenties.
import { FACADE } from '@vibe/engine/world';
import { clamp, floors } from './layout.js';
import { finish, dim, flags, chalk, foundation, iron, lamp } from './masonry.js';
import { door, sash, sconce, stairs } from './openings.js';
import { garden } from './gardens.js';
import { pick, chart } from './palettes.js';
import { shift, wall, mass, casing, skirt, posts, rail, parapet, garageDoor, garageLeaf } from './walls.js';

const steel = finish(0x2c3032),
  pale = finish(0xe9e7e0),
  glass = finish(0x4d6670);
const tiles = finish(0xa9563c, 13, -12);
const charcoal = garageLeaf(0x3d4245),
  frosted = garageLeaf(0x9fb1b8);

// Thin rods in a dark frame, for balconies and roof terraces.
function balcony(h, x0, x1, y, z) {
  const { g, light } = h;
  if (!g) return;
  const w = x1 - x0;
  g.box((x0 + x1) / 2, y + 0.94, z, w, 0.06, 0.07, steel, 'ftb');
  if (light) return;
  for (let k = 1; k < 6; k++) g.panel((x0 + x1) / 2, y + k * 0.16, z, w, 0.022, steel);
  const n = Math.max(1, Math.round(w / 1.3));
  for (let i = 0; i <= n; i++) g.box(x0 + (i * w) / n, y, z, 0.05, 0.96, 0.05, steel, 'flr');
}

export const modern = {
  plan(m) {
    const { w, d, sign } = m,
      f = d / 2,
      n = floors(m),
      floor = 0.24,
      fh = 3.12;
    const inset = Math.min(1.5, d * 0.15),
      parking = w >= 8.6;
    const gw = parking ? Math.min(4.9, w * 0.42) : 0;
    // The upper box hangs over the garage. The door is in the open part beside it.
    const uw = clamp(w * 0.6, 4.1, 8.4),
      ux = sign * (w - uw) * 0.5,
      rest = w - uw;
    const entry = parking ? -sign * (w / 2 - rest * 0.5) : -sign * (w / 2 - Math.max(1.1, rest * 0.5));
    const garage = parking ? { x: ux + sign * Math.max(0, uw / 2 - gw / 2 - 0.55), w: gw + 0.2, z: f - inset } : null;
    return { f, n, floor, fh, inset, gw, uw, ux, rest, entry, garage, foot: f - inset + 0.98 + 0.61, front: f - inset };
  },
  draw(h, p) {
    const { b, g, m, c, light } = h,
      { f, n, floor, fh, inset, gw, uw, ux, rest, entry, garage, foot, front } = p;
    const { w, d, sign } = m,
      depth = d - inset,
      zc = front - depth / 2,
      T = chart(m);
    // Neighbouring volumes never share a finish.
    const base = c.red,
      box = c.boards === base ? pick(T.boards, m.seed >>> 5) : c.boards,
      top = pick(T.brick, (m.seed >>> 17) + 1);
    skirt(h, 0, zc, w, depth, floor);
    mass(h, 0, zc, w, depth, { y: floor, fh, faces: [1, 2, 3], sides: Math.max(2, Math.round(depth / 3.8)), sideLayer: FACADE.PUNCHED, paint: base });
    const low = shift(h, 0, front);
    low.b?.panel(0, floor - 0.02, 0, w, fh, base);
    if (garage) garageDoor(shift(low, garage.x, 0), 0, 0.04, gw, 2.45, m.seed & 0x40 ? frosted : charcoal, steel);
    else {
      const ww = Math.min(uw - 1, 3.4);
      low.b?.window(ux, floor + 0.1, 0.02, ww, fh * 0.86, base, 3, 0, FACADE.MODERN_RES);
      if (g) sash(low.g, ux, floor + 0.27, 0.02, ww * 0.92, fh * 0.74, steel, null, false, true);
    }
    // Timber lining and glass round the front door.
    const lined = Math.max(1.9, rest - 0.5);
    low.b?.panel(entry, floor, 0.015, lined, fh - 0.12, box);
    low.b?.window(entry + sign * Math.min(0.98, lined / 2 - 0.42), floor, 0.03, 0.8, fh * 0.86, box, 1, 0, FACADE.MODERN_RES);

    // The upper storeys. One box reaches forward to the plot line, the other keeps back behind a terrace.
    const y = floor + fh,
      tall = (n - 1) * fh,
      ud = d,
      uz = 0;
    mass(h, ux, uz, uw, ud, { y, fh, n: n - 1, faces: [0, 1, 2, 3], num: uw > 5.6 ? 2 : 1, layer: FACADE.MODERN_RES, sides: 3, sideLayer: FACADE.PUNCHED, paint: box, upper: box, side: box });
    b?.box(ux, y - 0.03, uz, uw, 0.05, ud, dim(steel, 1.3), 'u');
    parapet(h, ux, uz, uw, ud, y + tall, 0.55, box, steel);
    const back = depth - 1.7,
      rx = -sign * (w - rest) * 0.5,
      rz = zc - depth / 2 + back / 2,
      high = tall - 0.5;
    mass(h, rx, rz, rest, back, { y, fh: high, faces: sign > 0 ? [0, 2, 3] : [0, 1, 2], num: 1, layer: rest > 2.6 ? FACADE.MODERN_RES : FACADE.PUNCHED, sides: 2, sideLayer: FACADE.PUNCHED, paint: top });
    parapet(h, rx, rz, rest, back, y + high, 0.3, top, steel);
    b?.floor(rx, y + 0.02, front - (depth - back) / 2, rest, depth - back, flags);
    b?.box(rx, y - 0.12, front + 0.05, rest + 0.1, 0.32, 0.2, steel, 'ftu');
    // A steel frame round the big opening and a blade canopy over the way in.
    if (g) {
      const face = shift(h, ux, f);
      for (const s of [-1, 1]) face.g.box(s * (uw / 2 - 0.05), y - 0.05, 0.11, 0.1, tall + 0.6, 0.24, steel, 'flr');
      for (const v of [y - 0.05, y + tall + 0.46]) face.g.box(0, v, 0.11, uw, 0.1, 0.24, steel, 'ftu');
      if (n === 3) face.g.box(0, y + fh - 0.05, 0.06, uw - 0.2, 0.1, 0.12, steel, 'ftu');
      balcony(h, rx - rest / 2 + 0.05, rx + rest / 2 - 0.05, y + 0.18, front + 0.02);
    }
    b?.box(entry, floor + 2.56, front + 0.62, Math.min(rest + 0.1, 3.2), 0.13, 1.24, steel);
    if (garage) b?.box(ux - sign * (uw / 2 - 0.12), 0, f - 0.14, 0.14, y, 0.14, steel, 'flrb');
    if (!g) return;
    g.box(entry, floor + 2.53, front + 0.6, 0.9, 0.04, 0.12, lamp, 'fu');
    const x = entry - sign * 0.25;
    g.panel(x, floor, front + 0.045, 1.16, 2.42, steel);
    g.panel(x, floor + 0.03, front + 0.06, 1.02, 2.33, c.leaf, 0, 0, 1, 0.34);
    g.box(x - sign * 0.36, floor + 0.62, front + 0.12, 0.045, 1.15, 0.06, pale, 'flr');
    g.box(entry, -0.1, front + 0.5, Math.max(1.8, rest * 0.8), floor + 0.1, 0.98, flags, 'flrt');
    const run = stairs(g, entry, front + 0.98, 1.6, floor, flags);
    // Plant what the door and the garage leave of the front.
    const taken = [[entry - 1.15, entry + 1.15]];
    if (garage) taken.push([garage.x - garage.w / 2 - 0.2, garage.x + garage.w / 2 + 0.2]);
    taken.sort((p, q) => p[0] - q[0]);
    const beds = [];
    let from = -w / 2;
    for (const [l, r] of [...taken, [w / 2, w / 2]]) {
      if (l - from > 0.8) beds.push([from, l, front]);
      from = r;
    }
    garden(g, m, entry, Math.max(foot, front + 0.98 + run), 1.8, light, { garage, beds, plain: true });
  },
};

export const rowHouses = {
  skin: (m, c) => c.red,
  plan(m) {
    const { w, d } = m,
      f = d / 2,
      n = floors(m),
      units = clamp(Math.round(w / 5), 2, 5),
      uw = w / units;
    const floor = 0.92,
      inset = 1.35,
      fh = 2.92;
    // The path leads to the middle door. Every house has its own stoop.
    const k = Math.floor((units - 1) / 2),
      side = m.sign;
    const doorOf = i => (i + 0.5) * uw - w / 2 + side * uw * 0.24;
    return { f, n, units, uw, floor, inset, fh, side, doorOf, entry: doorOf(k), front: f - inset, foot: f - inset + 1 + Math.ceil(floor / 0.175) * 0.305 };
  },
  draw(h, p) {
    const { b, g, m, c, light } = h,
      { f, n, units, uw, floor, fh, side, doorOf, entry, front, foot } = p;
    const { w, d } = m,
      T = chart(m),
      depth = d - 1.35,
      zc = front - depth / 2,
      plain = T === chart({ tone: 8 });
    skirt(h, 0, zc, w, depth, floor);
    mass(h, 0, zc, w, depth, { y: floor, fh, n, faces: [1, 2, 3], sides: Math.max(2, Math.round(depth / 3.6)), rear: units * 2, paint: c.red });
    let low = null;
    for (let i = 0; i < units; i++) {
      const x = (i + 0.5) * uw - w / 2,
        key = (m.seed >>> (3 * i + 2)) & 7,
        brick = pick(T.brick, (m.seed >>> 17) + i * (1 + (m.seed & 1))),
        out = i % 2 ? 0.34 : 0,
        z = front + out,
        dx = doorOf(i);
      const face = shift(h, x, z);
      wall(face, { w: uw, y: floor, fh, n, num: 2, layer: plain ? FACADE.PUNCHED : FACADE.SMALL, panes: plain ? 0 : 2, paint: brick, trim: plain ? steel : c.trim, skip: (k, j, u) => !j && (u > 0) === side > 0 });
      if (out) for (const s of [-1, 1]) shift(h, x + (s * uw) / 2, front + out / 2, s > 0 ? 1 : 3).b?.panel(0, 0, 0, out, floor + n * fh + 0.6, brick);
      b?.panel(x, -0.2, z + 0.02, uw, floor + 0.2, dim(foundation, 0.9));
      // Tops alternate: a bracketed cornice, a plain coping, a slated mansard.
      const top = floor + n * fh;
      if (plain || key % 3 !== 2) {
        parapet({ ...h }, x, z - (depth + out) / 2, uw, depth + out, top, key % 3 ? 0.72 : 0.5, brick, plain ? steel : chalk);
        if (g && !plain) {
          g.box(x, top + 0.08, z + 0.14, uw - 0.06, 0.24, 0.3, c.trim, 'flrtu');
          if (!light) for (let k = 0; k < 7; k++) g.box(x + (k / 6 - 0.5) * (uw - 0.5), top - 0.2, z + 0.1, 0.1, 0.28, 0.2, c.trim, 'flru');
        }
      } else {
        const back = z - 1.15,
          y = top + 1.75,
          len = Math.hypot(1.35, 1.75);
        b?.poly([[x - uw / 2, top, z + 0.2], [x + uw / 2, top, z + 0.2], [x + uw / 2, y, back], [x - uw / 2, y, back]], [0, 1.35 / len, 1.75 / len], c.roof, [[0, 0], [uw, 0], [uw, len], [0, len]]);
        b?.box(x, top - 0.14, z + 0.1, uw, 0.15, 0.24, c.trim, 'fu');
        parapet(h, x, back - (depth + out - 1.15) / 2, uw, depth + out - 1.15, top, 1.75, brick, chalk, 0);
        for (const s of [-1, 1]) b?.at(x + (s * uw) / 2, 0, s > 0 ? 1 : 3).poly([[-s * (z + 0.2), top, 0], [-s * back, top, 0], [-s * back, y, 0]], [0, 0, 1], brick);
        b?.box(x, top + 0.22, z - 0.75, 1.2, 1.3, 1.1, c.trim, 'lrt');
        b?.window(x, top + 0.22, z - 0.2, 1.2, 1.3, c.trim, i, 4, FACADE.PUNCHED);
      }
      // Stoop, door and rails.
      b?.panel(dx, floor, z + 0.018, 1.2, 2.3, c.leaf, 0, 0, 1, 1);
      b?.box(dx, -0.2, z + 0.5, 1.7, floor + 0.2, 1, foundation, 'flr');
      if (!g) continue;
      const tint = { ...c, leaf: pick(T.leaf, (m.seed >>> 20) + i) };
      door(g, dx, floor, z, tint.leaf, plain ? steel : c.trim);
      g.floor(dx, floor, z + 0.5, 1.74, 1.04, flags);
      g.box(dx, floor + 2.42, z + 0.1, 1.5, 0.2, 0.32, plain ? steel : c.trim, 'flrtu');
      sconce(g, dx - side * 0.82, floor + 1.7, z);
      const run = stairs(g, dx, z + 1, 1.5, floor, flags);
      if (!light) for (const s of [-1, 1]) {
        g.box(dx + s * 0.8, floor, z + 0.98, 0.06, 0.92, 0.06, iron, 'flr');
        const flank = g.at(dx + s * 0.8, z + 1, s > 0 ? 1 : 3);
        flank.beam(0, floor + 0.9, -s * run, 0.95, 0, 0.055, iron);
      }
      if (i * 2 + 1 >= units && low === null) low = z + 1 + run;
      if (plain && !light && n > 2) balcony(h, x - uw * 0.4, x + uw * 0.4, floor + 2 * fh, z + 0.1);
    }
    if (g) garden(g, m, entry, Math.max(foot, low || 0), 1.7, light, { beds: Array.from({ length: units }, (_, i) => {
      const x = (i + 0.5) * uw - w / 2,
        a = doorOf(i);
      return side > 0 ? [x - uw / 2 + 0.1, a - 1, front + 0.3] : [a + 1, x + uw / 2 - 0.1, front + 0.3];
    }) });
  },
};

export const fourplex = {
  skin: (m, c) => c.red,
  plan(m) {
    const { w, d } = m,
      f = d / 2,
      floor = 0.7,
      fh = 3.15,
      inset = Math.min(2.2, d * 0.22),
      hall = clamp(w * 0.24, 2.6, 3.8);
    return { f, floor, fh, top: floor + 2 * fh, inset, hall, side: (w - hall) / 2, entry: 0, front: f - inset, foot: f - 0.42 + Math.ceil(floor / 0.175) * 0.305 };
  },
  draw(h, p) {
    const { b, g, m, c, light } = h,
      { f, floor, fh, top, inset, hall, side, front, foot } = p;
    const { w, d } = m,
      depth = d - inset,
      zc = front - depth / 2,
      cream = c.trim;
    skirt(h, 0, zc, w, depth, floor);
    mass(h, 0, zc, w, depth, { y: floor, fh, n: 2, faces: [1, 2, 3], sides: Math.max(3, Math.round(depth / 2.8)), num: Math.round(w / 3), layer: FACADE.SMALL, paint: c.red });
    parapet(h, 0, zc, w, depth, top, 0.75, c.red);
    // The stair hall comes forward between two stacks of porches.
    const hz = f - 0.42;
    b?.box(0, -0.2, hz - inset / 2 + 0.2, hall, floor + 0.2, inset - 0.4, foundation, 'flr');
    for (const s of [-1, 1]) shift(h, (s * hall) / 2, (hz + front) / 2, s > 0 ? 1 : 3).b?.panel(0, floor, 0, hz - front, 2 * fh + 0.75, c.red);
    const stair = shift(h, 0, hz);
    stair.b?.panel(0, floor, 0, hall, fh, c.red);
    stair.b?.window(0, floor + fh, 0, hall, fh, c.red, 2, 1, FACADE.SMALL, 3);
    casing(stair, 0, floor + fh, hall, fh, FACADE.SMALL, cream);
    b?.panel(0, top, hz, hall, 0.75, c.red);
    // A stepped parapet with a stone panel over the entrance.
    b?.box(0, top + 0.75, hz - 0.16, hall * 0.72, 0.42, 0.32, c.red, 'flrb');
    b?.box(0, top + 1.17, hz - 0.16, hall * 0.8, 0.1, 0.42, chalk, 'flrtu');
    b?.box(0, top + 0.72, hz - 0.13, hall + 0.12, 0.09, 0.38, chalk, 'flrt');
    b?.floor(0, top + 0.1, (hz + front) / 2, hall, hz - front, dim(foundation, 0.7));
    for (const s of [-1, 1]) {
      const x = s * (hall / 2 + side / 2),
        flats = shift(h, x, front),
        num = side > 4.4 ? 3 : 2,
        exit = s > 0 ? 0 : num - 1;
      wall(flats, { w: side, y: floor, fh, n: 2, num, layer: FACADE.SMALL, panes: 2, paint: c.red, trim: cream, skip: i => i === exit });
      const dx = (exit + 0.5) * (side / num) - side / 2;
      for (let j = 0; j < 2; j++) {
        const y = floor + j * fh;
        flats.b?.panel(dx, y, 0.018, 1.1, 2.24, c.leaf, 0, 0, 1, 1);
        // Slab, beam and a low brick front to each porch.
        b?.box(x, y - 0.22, f - inset / 2, side, 0.22, inset, j ? cream : foundation, j ? 'flrtu' : 'flrt');
        if (!j) b?.box(x, -0.2, f - inset / 2, side, floor, inset, foundation, 'flr');
        if (m.seed & 0x2000) b?.box(x, y, f - 0.2, side - 0.5, 0.82, 0.24, c.red, 'fbt');
        else rail(h, x - side / 2 + 0.3, x + side / 2 - 0.3, y, f - 0.2, cream);
        if (g && !light) {
          door(flats.g, dx, y, 0, c.leaf, cream);
          flats.g.box(dx, y + fh - 0.62, 0.9, 0.24, 0.22, 0.24, lamp);
        }
      }
      // Two-storey brick piers carry the roof.
      for (const u of [s * (hall / 2 + 0.24), s * (w / 2 - 0.24)]) {
        b?.box(u, -0.2, f - 0.24, 0.48, top - 0.1, 0.48, c.red, 'flrb');
        if (g) for (const v of [floor + 0.82, floor + fh + 0.82, top - 0.4]) g.box(u, v, f - 0.24, 0.6, 0.12, 0.6, chalk, 'flrtu');
      }
      b?.box(x, top - 0.3, f - inset / 2, side + 0.02, 0.34, inset + 0.08, cream, 'flrtu');
      // Clay tiles on the pent roof along the front.
      const e = f + 0.34,
        run = 0.95,
        up = 0.62,
        len = Math.hypot(run, up),
        l = x - side / 2,
        r = x + side / 2;
      b?.poly([[l, top, e], [r, top, e], [r, top + up, e - run], [l, top + up, e - run]], [0, run / len, up / len], tiles, [[0, 0], [side, 0], [side, len], [0, len]]);
      b?.box(x, top - 0.07, e - 0.2, side, 0.08, 0.42, cream, 'fu');
      shift(h, s * (w / 2), 0, s > 0 ? 1 : 3).b?.poly([[-s * e, top, 0], [-s * (e - run), top, 0], [-s * (e - run), top + up, 0]], [0, 0, 1], cream);
      b?.box(x, top, e - run - 0.1, side, up + 0.1, 0.2, c.red, 'b');
    }
    if (!g) return;
    door(g, 0, floor, hz, c.leaf, chalk, hall > 3.1);
    g.box(0, floor + 2.78, hz + 0.36, Math.min(2.4, hall - 0.3), 0.16, 0.72, chalk, 'flrtu');
    for (const s of [-1, 1]) {
      sconce(g, s * 1.12, floor + 1.8, hz);
      g.beam(s * 0.95, floor + 2.3, s * 0.95, floor + 2.78, hz + 0.4, 0.1, chalk);
    }
    const run = stairs(g, 0, hz + 0.02, Math.min(2.1, hall - 0.4), floor, flags);
    garden(g, m, 0, Math.max(foot, hz + run), 2.2, light, { beds: [[-w / 2, -hall / 2 - 0.1, f], [hall / 2 + 0.1, w / 2, f]] });
  },
};
