// The Victorian end of town: shotgun rows, folk cottages in an L and the
// painted Queen Annes round Inman Park. All stand on piers above a dark crawl
// space, with tall windows, a deep porch and a steep roof.
import { FACADE } from '@vibe/engine/world';
import { clamp } from './layout.js';
import { finish, dim, foundation, flags, shade } from './masonry.js';
import { door, sconce, stairs } from './openings.js';
import { garden } from './gardens.js';
import { shift, wall, mass, casing, leanTo, posts, lace, rail, chimney, vent, bracket } from './walls.js';

const crawl = finish(0x3b342e);
const tread = finish(0x9b8f80);
const tall = FACADE.VICTORIAN;

// Brick piers in front of the shadow under the floor.
function piers(h, x, z, w, d, floor) {
  const { b, c } = h;
  if (!b) return;
  b.box(x, -0.22, z, w - 0.3, floor + 0.2, d - 0.3, crawl, 'flr');
  b.box(x, floor - 0.2, z, w + 0.06, 0.2, d + 0.06, c.trim, 'flr');
  const n = Math.max(2, Math.round(w / 2.3) + 1);
  for (let i = 0; i < n; i++) b.box(x + (i / (n - 1) - 0.5) * (w - 0.42), -0.22, z + d / 2 - 0.2, 0.42, floor + 0.03, 0.4, c.red, 'flr');
}

// Boards laid on the porch, with the edge and the way down to the walk.
function deck(h, x, z, w, d, floor) {
  h.b?.box(x, floor - 0.08, z, w + 0.12, 0.08, d + 0.1, tread, 'flrt');
}

// The lace in the peak of a street gable: a collar, a king post and two braces.
function peak(h, x, y, z, w, rise) {
  const { g, c, light } = h;
  if (!g) return;
  const at = 0.56,
    span = w * (1 - at) + 0.3,
    v = z + 0.3;
  g.box(x, y + rise * at, v, span, 0.1, 0.07, c.trim, 'fu');
  g.panel(x, y + rise * at, v + 0.036, 0.1, rise * (1 - at) + 0.12, c.trim);
  if (light) return;
  for (const s of [-1, 1]) {
    bracket(g, x + s * 0.05, y + rise * at - 0.01, v + 0.02, s, Math.min(0.55, span * 0.3), c.trim);
    for (const k of [0.36, 0.68]) g.panel(x + s * span * 0.5 * k, y + rise * at + 0.08, v + 0.02, 0.045, rise * (1 - at) * (1 - k), c.trim);
  }
}

export const shotgun = {
  plan(m) {
    const inset = Math.min(2.05, m.d * 0.22),
      floor = 0.56,
      w = Math.min(m.w, 8.8), // on a wider lot it still stands narrow, with yard on both sides
      twin = w >= 7.3;
    const bays = twin ? 4 : 2,
      bay = w / bays;
    // Two front doors side by side in the middle, or a single one off centre.
    return { w, floor, fh: 3.1, eave: 3.66, inset, twin, bays, bay, f: m.d / 2, entry: twin ? 0 : (m.sign * bay) / 2 };
  },
  draw(h, p) {
    const { b, g, m, c, light } = h,
      { w, floor, fh, eave, inset, f, twin, bays, bay, entry } = p;
    const depth = m.d - inset,
      front = f - inset,
      head = floor + 2.6;
    const isDoor = i => (twin ? i === 1 || i === 2 : (i === 1) === m.sign > 0);
    piers(h, 0, -inset / 2, w, depth, floor);
    mass(h, 0, -inset / 2, w, depth, {
      y: floor, fh, num: bays, sides: Math.max(2, Math.round(depth / 3.4)), layer: tall, paint: c.boards, trim: c.trim,
      skip: (turn, i) => !turn && isDoor(i),
    });
    const rise = clamp(w * 0.5 * (m.seed & 0x2000 ? 0.78 : 0.6), 1.7, 3.3);
    b?.at(0, -inset / 2, 1).roof(0, 0, depth, w, eave, rise, c.scales, c.roof, c.trim, false, 0.42);
    vent(h, 0, eave + rise * 0.22, front, 0.72, 0.95);
    peak(h, 0, eave, front, w, rise);
    chimney(h, -m.sign * w * 0.14, -depth * 0.2, eave + rise * 0.4, eave + rise + 0.75, 0.62, 0.62);
    // The porch roof is a separate low slope tucked under the gable.
    leanTo(h, 0, front, f, w, head, 0.42, { over: 0.12 });
    deck(h, 0, front + inset / 2, w, inset, floor);
    h.b?.box(0, -0.2, f - 0.22, w - 0.2, floor + 0.1, 0.1, crawl, 'f');
    for (const s of [-1, 1]) b?.box(s * (w / 2 - 0.24), -0.2, f - 0.22, 0.42, floor + 0.12, 0.42, c.red, 'flr');
    const n = twin ? 4 : 3,
      at = i => (i / (n - 1) - 0.5) * (w - 0.34),
      z = f - 0.16;
    posts(h, Array.from({ length: n }, (_, i) => [at(i), z]), floor, head, m.seed & 0x4000 ? 'turned' : 'square');
    if (!g) return;
    for (let i = 0; i + 1 < n; i++) {
      if (m.seed & 0x4000) lace(h, at(i), at(i + 1), head - 0.1, z + 0.04);
      const open = Math.min(Math.abs(at(i) - entry), Math.abs(at(i + 1) - entry)) < 1.2 || (at(i) < entry && at(i + 1) > entry);
      if (!open) rail(h, at(i) + 0.08, at(i + 1) - 0.08, floor, z);
    }
    for (let i = 0; i < bays; i++) if (isDoor(i)) door(g, (i + 0.5) * bay - w / 2, floor, front, c.leaf, c.trim);
    sconce(g, twin ? 0 : entry - m.sign * 0.9, floor + 1.78, front);
    const run = stairs(g, entry, f + 0.04, twin ? 1.9 : 1.35, floor, flags);
    const way = twin ? 1.2 : 0.95;
    garden(g, m, entry, f + run, 2 * way, light, { beds: [[-w / 2, entry - way, f], [entry + way, w / 2, f]] });
  },
};

export const folkCottage = {
  plan(m) {
    const inset = Math.min(2.25, m.d * 0.27),
      wing = clamp(m.w * 0.42, 3, 5.4),
      floor = 0.6;
    const span = m.w - wing;
    const bays = Math.max(2, Math.round(span / 2.1)),
      bay = span / bays;
    // The door is next to the wing, in the elbow of the L.
    const entry = m.sign * (m.w / 2 - wing - bay / 2);
    return { floor, fh: 3.25, eave: 3.85, inset, wing, span, bays, bay, entry, f: m.d / 2 };
  },
  draw(h, p) {
    const { b, g, m, c, light } = h,
      { floor, fh, eave, inset, wing, span, bays, bay, f, entry } = p;
    const { w, sign } = m,
      depth = m.d - inset,
      front = f - inset,
      wx = sign * (w - wing) * 0.5,
      px = -sign * wing * 0.5;
    const pyramid = m.seed & 0x1000,
      head = floor + 2.68;
    piers(h, 0, -inset / 2, w, depth, floor);
    piers(h, wx, f - inset / 2, wing, inset, floor);
    mass(h, 0, -inset / 2, w, depth, { y: floor, fh, faces: [1, 2, 3], sides: Math.max(2, Math.round(depth / 3.2)), layer: tall, paint: c.boards });
    const doorBay = sign > 0 ? bays - 1 : 0;
    wall(shift(h, px, front), { w: span, y: floor, fh, num: bays, layer: tall, paint: c.boards, trim: c.trim, skip: i => i === doorBay });
    // Street face and returns of the wing.
    wall(shift(h, wx, f), { w: wing, y: floor, fh, num: wing > 3.9 ? 2 : 1, layer: wing > 3.9 ? tall : FACADE.PAIR, paint: c.boards, trim: c.trim });
    for (const s of [-1, 1]) shift(h, wx + (s * wing) / 2, f - inset / 2, s > 0 ? 1 : 3).b?.panel(0, floor, 0, inset, fh, c.boards);
    const pitch = 0.86 * h.steep,
      rise = clamp(Math.min(depth, w) * 0.5 * pitch, 2, 4.4);
    b?.roof(0, -inset / 2, w, depth, eave, rise, c.scales, c.roof, c.trim, !!pyramid, 0.36);
    const high = clamp(wing * 0.5 * pitch * 1.12, 1.7, Math.min(3.4, rise * 0.98)),
      long = inset + depth * 0.5;
    b?.at(wx, f - long / 2, 1).roof(0, 0, long, wing, eave - 0.04, high, c.scales, c.roof, c.trim, false, 0.34);
    vent(h, wx, eave + high * 0.2, f, 0.62, 0.8);
    peak(h, wx, eave - 0.04, f, wing, high);
    chimney(h, -sign * w * 0.12, -inset / 2 - 0.4, eave + rise * 0.55, eave + rise + 0.95, 0.7, 0.7);
    // Porch across the elbow. Its free end is hipped, the other dies into the wing.
    leanTo(h, px, front, f - 0.12, span, head, 0.5, { over: 0.14, [sign > 0 ? 'left' : 'right']: 'hip', [sign > 0 ? 'right' : 'left']: 'cut' });
    deck(h, px, front + inset / 2 - 0.05, span, inset - 0.1, floor);
    b?.box(px, -0.2, f - 0.3, span - 0.25, floor + 0.1, 0.1, crawl, 'f');
    b?.box(-sign * (w / 2 - 0.28), -0.2, f - 0.3, 0.42, floor + 0.12, 0.42, c.red, 'flr');
    const z = f - 0.26,
      n = span > 5.4 ? 4 : 3,
      far = -sign * (w / 2 - 0.16),
      near = sign * (w / 2 - wing - 0.14),
      at = i => far + ((near - far) * i) / (n - 1);
    posts(h, Array.from({ length: n }, (_, i) => [at(i), z]), floor, head, 'turned');
    if (!g) return;
    for (let i = 0; i + 1 < n; i++) {
      const l = Math.min(at(i), at(i + 1)),
        r = Math.max(at(i), at(i + 1));
      lace(h, l, r, head - 0.12, z + 0.04);
      if (!(l < entry + 0.95 && r > entry - 0.95)) rail(h, l + 0.08, r - 0.08, floor, z);
    }
    door(g, entry, floor, front, c.leaf, c.trim);
    sconce(g, entry - sign * 0.86, floor + 1.78, front);
    const run = stairs(g, entry, f - 0.05, 1.4, floor, flags);
    garden(g, m, entry, f + run - 0.05, 1.6, light);
  },
};

// A regular octagon with a window in each outer face and a tall conical cap.
function turret(h, x, z, r, y, fh, n, faces) {
  const { b, g, c } = h;
  const side = 2 * r * Math.tan(Math.PI / 8),
    top = y + n * fh,
    band = 0.62;
  for (const k of faces) {
    const a = (k * Math.PI) / 4;
    const f = { ...h, b: b?.spin(x, z, a), g: g?.spin(x, z, a) };
    for (const q of ['b', 'g']) if (f[q]) f[q] = f[q].at(0, r);
    for (let j = 0; j < n; j++) {
      f.b?.window(0, y + j * fh, 0, side, fh, j ? c.upper : c.boards, k + 11, j, tall, 0);
      if (g && k > -3 && k < 3) casing(f, 0, y + j * fh, side, fh, tall, c.trim);
    }
    f.b?.panel(0, top, 0, side, band, c.scales);
    f.g?.panel(0, top - 0.07, 0.03, side + 0.03, 0.12, c.trim);
    f.g?.panel(0, y + fh - 0.09, 0.03, side + 0.03, 0.15, c.trim);
  }
  if (!b) return;
  // Every slope of the cap shares the tip. The soffit closes the overhang.
  const e = r + 0.3,
    half = e * Math.tan(Math.PI / 8),
    rise = r * 1.95,
    len = Math.hypot(e, rise),
    v = top + band;
  for (let k = 0; k < 8; k++) {
    const f = b.spin(x, z, (k * Math.PI) / 4);
    f.poly([[-half, v, e], [half, v, e], [0, v + rise, 0]], [0, e / len, rise / len], c.roof, [
      [-half, 0],
      [half, 0],
      [0, len],
    ]);
    f.poly([[-half, v, e], [half, v, e], [0, v, 0]], [0, -1, 0], dim(c.trim, 0.7));
    f.panel(0, v - 0.1, e - 0.02, 2 * half, 0.12, c.trim);
  }
  b.box(x, v + rise - 0.1, z, 0.1, 0.85, 0.1, shade, 'flrb');
}

export const queenAnne = {
  plan(m) {
    const { w, d, sign } = m,
      f = d / 2,
      floor = 0.76,
      fh = 3.12;
    const veranda = Math.min(2.35, d * 0.21),
      side = w > 11.2 ? 1.5 : 0.8;
    const bw = w - side,
      bx = (sign * side) / 2,
      front = f - veranda;
    const gw = bw * 0.4,
      gx = bx + (sign * (bw - gw)) / 2;
    const r = w > 11 ? 1.72 : 1.48,
      tx = bx - sign * (bw / 2 - r * 0.62),
      tz = front - r * 0.38;
    // Room for one bay between the turret and the gabled wing.
    const near = gx - (sign * gw) / 2,
      far = tx + sign * r * 0.92;
    return { floor, fh, eave: floor + 2 * fh, f, front, veranda, side, bw, bx, gw, gx, r, tx, tz, near, far, entry: (near + far) / 2 };
  },
  draw(h, p) {
    const { b, g, m, c, light } = h,
      { floor, fh, eave, f, front, veranda, side, bw, bx, gw, gx, r, tx, tz, near, far, entry } = p;
    const { sign, d } = m,
      depth = d - veranda,
      zc = front - depth / 2,
      out = 1.18;
    c.upper = m.seed & 0x8000 ? c.scales : c.boards;
    piers(h, bx, zc, bw, depth, floor);
    const both = { y: floor, fh, n: 2, layer: tall, paint: c.boards, upper: c.upper };
    mass(h, bx, zc, bw, depth, { ...both, faces: [1, 2, 3], sides: Math.max(2, Math.round(depth / 3.1)) });
    // The bay with the front door, from the turret to the wing. A little of it runs behind both.
    const span = Math.abs(near - far) + 0.5,
      entrance = shift(h, entry, front);
    wall(entrance, { ...both, w: span, num: 1, layer: span > 3.1 ? FACADE.PAIR : tall, trim: c.trim, skip: (i, j) => !j });
    b?.at(bx, front - 0.04).panel(0, floor, 0, bw - 0.1, 2 * fh, dim(c.boards, 0.92));
    // Two storeys of windows in the wing, carried on the porch line.
    const bay = shift(h, gx, front + out);
    wall(bay, { ...both, w: gw, num: gw > 3.7 ? 2 : 1, layer: gw > 3.7 ? tall : FACADE.PAIR, trim: c.trim });
    for (const s of [-1, 1]) {
      const v = shift(h, gx + (s * gw) / 2, front + out / 2, s > 0 ? 1 : 3).b;
      for (let j = 0; j < 2; j++) v?.panel(0, floor + j * fh, 0, out, fh, j ? c.upper : c.boards);
    }
    b?.box(gx, -0.22, front + out / 2, gw, floor + 0.2, out, c.red, 'flr');
    g?.box(gx, floor + fh - 0.1, front + out + 0.03, gw + 0.1, 0.18, 0.07, c.trim, 'ftu');

    const rise = clamp(Math.min(bw, depth) * 0.5 * 0.96, 3, 4.9);
    b?.roof(bx, zc, bw, depth, eave, rise, c.scales, c.roof, c.trim, true, 0.36);
    const high = clamp(gw * 0.62, 2.1, 3.3),
      long = out + depth * 0.45;
    b?.at(gx, front + out - long / 2, 1).roof(0, 0, long, gw, eave - 0.03, high, c.scales, c.roof, c.trim, false, 0.34);
    peak(h, gx, eave, front + out, gw, high);
    if (g) {
      const attic = shift(h, gx, front + out);
      attic.g.panel(0, eave + 0.32, 0.015, 0.95, 1.02, shade);
      casing({ ...attic, light: true }, 0, eave + 0.2, 1.75, 1.5, FACADE.SMALL, c.trim);
      attic.g?.panel(0, eave + 0.53, 0.02, 0.875, 0.93, c.shut);
    }
    chimney(h, gx - sign * gw * 0.35, zc - depth * 0.1, eave + rise * 0.35, eave + rise + 1.1, 0.8, 0.66);
    // Three facets of the turret are buried in the corner of the house.
    turret(h, tx, tz, r, floor, fh, 2, sign > 0 ? [-3, -2, -1, 0, 1] : [-1, 0, 1, 2, 3]);

    // The veranda follows the front, turns the corner below the turret and runs back along the side.
    const head = floor + 2.62,
      left = -sign * (m.w / 2) + sign * 0.12,
      right = gx - (sign * gw) / 2,
      wide = Math.abs(right - left),
      mid = (left + right) / 2,
      back = front - Math.min(3.4, depth * 0.42);
    const turnEnd = side > 1.2;
    leanTo(h, mid, front, f - 0.14, wide, head, 0.56, { over: 0.14, [sign > 0 ? 'left' : 'right']: turnEnd ? 'wrap' : 'hip', [sign > 0 ? 'right' : 'left']: 'cut', side: back });
    deck(h, mid, front + veranda / 2 - 0.1, wide, veranda - 0.1, floor);
    b?.box(mid, -0.2, f - 0.3, wide - 0.25, floor + 0.1, 0.1, crawl, 'f');
    if (turnEnd) {
      deck(h, left + (sign * side) / 2, (front + back) / 2, side, front - back, floor);
      b?.box(left + sign * 0.16, -0.2, (front + back) / 2, 0.1, floor + 0.1, front - back, crawl, 'lr');
    }
    const z = f - 0.28,
      n = Math.max(3, Math.round(wide / 2.3) + 1),
      at = i => left + sign * (0.14 + ((wide - 0.28) * i) / (n - 1)),
      list = Array.from({ length: n }, (_, i) => [at(i), z]);
    if (turnEnd) list.push([at(0), (front + back) / 2 + 0.4], [at(0), back + 0.1]);
    posts(h, list, floor, head, 'turned');
    if (b) for (let i = 0; i < n; i += 1) b.box(at(i), -0.2, z, 0.38, floor + 0.12, 0.38, c.red, 'flr');
    if (!g) return;
    for (let i = 0; i + 1 < n; i++) {
      const l = Math.min(at(i), at(i + 1)),
        e = Math.max(at(i), at(i + 1));
      lace(h, l, e, head - 0.12, z + 0.04);
      if (!(l < entry + 0.9 && e > entry - 0.9)) rail(h, l + 0.08, e - 0.08, floor, z);
    }
    if (turnEnd) {
      const flank = shift(h, at(0), (z + back) / 2, sign > 0 ? 3 : 1);
      rail(flank, -(z - back) / 2 + 0.1, (z - back) / 2 - 0.1, floor, 0);
    }
    door(g, entry, floor, front, c.leaf, c.trim);
    g.panel(entry, floor + 2.4, front + 0.05, 1.05, 0.34, c.trim);
    sconce(g, entry - sign * 0.82, floor + 1.8, front);
    const run = stairs(g, entry, f - 0.05, 1.7, floor, flags);
    garden(g, m, entry, f + run - 0.05, 1.9, light);
  },
};
