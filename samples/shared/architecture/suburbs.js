// Outside the old streetcar lines: the split-levels of the sixties, the brick
// fronts of the nineties with a garage towards the street, and the large
// symmetrical houses round Buckhead.
import { FACADE } from '@vibe/engine/world';
import { clamp } from './layout.js';
import { finish, dim, flags, chalk, foundation, stone, lamp, iron, brass } from './masonry.js';
import { door, sash, sconce, stairs } from './openings.js';
import { garden } from './gardens.js';
import { shift, wall, mass, casing, skirt, posts, rail, chimney, garageDoor, garageLeaf } from './walls.js';

const glass = finish(0x35454b);
const cream = garageLeaf(0xf1eadb),
  almond = garageLeaf(0xd9ccb2),
  white = garageLeaf(0xffffff),
  oak = garageLeaf(0x7d5a3c);

export const splitLevel = {
  skin: (m, c) => c.red,
  plan(m) {
    const { w, d, sign } = m,
      f = d / 2;
    const lw = clamp(w * 0.44, 4.9, 8.2),
      mw = w - lw,
      lx = (sign * (w - lw)) / 2,
      mx = (-sign * (w - mw)) / 2;
    const inset = Math.min(1.45, d * 0.15),
      floor = 1.05,
      gw = lw > 6.6 ? 4.7 : 2.7;
    const bay = Math.min(2.4, mw * 0.32),
      entry = sign * (w / 2 - lw - bay / 2);
    const garage = { x: lx + sign * (lw / 2 - gw / 2 - 0.5), w: gw + 0.3, z: f - 0.42 };
    return { f, lw, mw, lx, mx, inset, floor, gw, bay, entry, garage, foot: f - inset + 1.12 + Math.ceil(floor / 0.175) * 0.305 };
  },
  draw(h, p) {
    const { b, g, m, c, light } = h,
      { f, lw, mw, lx, mx, inset, floor, gw, bay, entry, garage, foot } = p;
    const { d, sign } = m,
      low = 2.5,
      up = 2.6,
      top = low + up,
      depth = d - inset,
      back = -d / 2;
    const front = f - inset,
      eave = floor + 2.66,
      jut = 0.42;
    // Bedrooms over the garage. The upper floor oversails the brick below.
    const bodyD = d - 1.1,
      lz = back + 0.7 + bodyD / 2,
      face = f - jut;
    skirt(h, lx, lz, lw, bodyD, 0.06);
    const gx = garage.x - lx;
    mass(h, lx, lz, lw, bodyD, { y: 0.02, fh: low - 0.02, num: 1, faces: [1, 2, 3], sides: 2, paint: c.red });
    const lower = shift(h, lx, lz + bodyD / 2);
    lower.b?.panel(0, 0.02, 0, lw, low - 0.02, c.red);
    garageDoor(shift(lower, gx, 0), 0, 0.02, gw, 2.12, pick3(m, [cream, almond, white]));
    const over = shift(h, lx, lz + bodyD / 2 + jut);
    wall(over, { w: lw, y: low, fh: up, num: lw > 6 ? 3 : 2, paint: c.boards, trim: c.trim, shut: m.seed & 0x200 ? c.shut : null });
    b?.box(lx, low - 0.02, lz + bodyD / 2 + jut / 2, lw, 0.14, jut, c.trim, 'fu');
    for (const s of [-1, 1]) shift(h, lx + (s * lw) / 2, lz, s > 0 ? 1 : 3).b?.panel((s > 0 ? -1 : 1) * (bodyD + jut) / 2, low, 0, jut, up, c.boards);
    mass(h, lx, lz, lw, bodyD, { y: low, fh: up, faces: [1, 2, 3], sides: 2, paint: c.boards });
    const pitch = 0.36 * h.steep,
      riseL = clamp((bodyD / 2) * pitch, 1.2, 2.3);
    const frontal = m.seed & 0x4000;
    if (frontal) b?.at(lx, lz + jut / 2, 1).roof(0, 0, bodyD + jut, lw, top, clamp((lw / 2) * pitch, 1, 1.9), c.boards, c.roof, c.trim, false, 0.5);
    else b?.roof(lx, lz + jut / 2, lw, bodyD + jut, top, riseL, c.boards, c.roof, c.trim, false, 0.5);
    // Living room, half a storey up, behind one wide picture window.
    const mz = front - depth / 2 + 0.2;
    skirt(h, mx, mz, mw, depth - 0.4, floor);
    b?.box(mx, -0.1, mz, mw + 0.02, floor + 0.1, depth - 0.38, c.red, 'flr');
    mass(h, mx, mz, mw, depth - 0.4, { y: floor, fh: 2.66, faces: [1, 2, 3], sides: 2, paint: c.red });
    const living = shift(h, mx, mz + (depth - 0.4) / 2),
      room = mw - bay,
      rx = (-sign * bay) / 2;
    living.b?.panel(entry - mx, floor, 0, bay, 2.66, c.red);
    wall(shift(living, rx, 0), { w: room, y: floor, fh: 2.66, num: 1, layer: room > 4 ? FACADE.MODERN_RES : FACADE.PAIR, paint: c.red, skip: () => room > 4.4 });
    if (room > 4.4) {
      // Solid brick each side of the glass, so the opening stays a window.
      const ww = Math.min(3.5, room - 1.4);
      living.b?.window(rx, floor + 0.3, 0.02, ww, 2.05, c.trim, 2, 1, FACADE.MODERN_RES);
      if (g) sash(living.g, rx, floor + 0.42, 0.02, ww * 0.92, 1.8, c.trim, c.shut, false, light);
    }
    b?.roof(mx, mz, mw + 0.02, depth - 0.4, eave, clamp((depth / 2) * pitch, 1.1, 2.2), c.boards, c.roof, c.trim, false, 0.55);
    chimney(h, mx - sign * (mw / 2 - 0.9), mz - 0.8, eave - 0.1, eave + 2.7, 1.15, 0.8);
    // Stoop between the two levels.
    const sz = mz + (depth - 0.4) / 2;
    b?.box(entry, -0.2, sz + 0.55, bay, floor + 0.2, 1.1, c.red, 'flrt');
    posts(h, [[entry - sign * (bay / 2 - 0.12), sz + 1]], floor, eave - 0.05, 'square');
    if (!g) return;
    g.box(entry, floor, sz + 0.55, bay + 0.08, 0.06, 1.16, flags, 'flrt');
    door(g, entry, floor + 0.06, sz, c.leaf, c.trim);
    sconce(g, entry - sign * 0.8, floor + 1.75, sz);
    const run = stairs(g, entry, sz + 1.12, Math.min(1.6, bay - 0.2), floor, flags);
    garden(g, m, entry, Math.max(foot, sz + 1.12 + run), 1.7, light, { garage, beds: [[mx - mw / 2, entry - bay / 2 - 0.1, sz], [entry + bay / 2 + 0.1, mx + mw / 2, sz]] });
  },
};
const pick3 = (m, a) => a[(m.seed >>> 6) % a.length];

export const suburban = {
  skin: (m, c) => c.red,
  plan(m) {
    const { w, d, sign } = m,
      f = d / 2,
      floor = 0.32,
      fh = 2.98,
      inset = Math.min(2.1, d * 0.2);
    const gw = clamp(w * 0.44, 4.9, 6.6),
      gx = sign * (w - gw) * 0.5,
      ew = clamp(w * 0.2, 2.1, 2.8);
    const entry = sign * (w / 2 - gw - ew / 2),
      sw = w - gw - ew,
      sx = -sign * (w - sw) * 0.5;
    const leaf = gw - 1.25,
      garage = { x: gx, w: leaf + 0.3, z: f };
    return { f, floor, fh, eave: floor + 2 * fh, inset, gw, gx, ew, sw, sx, entry, leaf, garage, foot: f - inset + 1.44 + 0.61 };
  },
  draw(h, p) {
    const { b, g, m, c, light } = h,
      { f, floor, fh, eave, inset, gw, gx, ew, sw, sx, entry, leaf, garage } = p;
    const { w, d, sign } = m,
      depth = d - inset,
      front = f - inset,
      zc = front - depth / 2;
    const side = m.seed & 0x40000 ? c.red : c.boards;
    skirt(h, 0, zc, w, depth, floor);
    mass(h, 0, zc, w, depth, { y: floor, fh, n: 2, faces: [1, 2, 3], sides: Math.max(2, Math.round(depth / 3.4)), paint: side });
    // Brick across the front. The bay at the free end steps out under its own gable.
    const step = 0.55,
      header = dim(c.red, 1.18);
    const reach = sw > 2.2 ? step : 0,
      endFace = shift(h, sx, front + reach);
    wall(endFace, { w: sw, y: floor, fh, n: 2, num: sw > 4.3 ? 2 : 1, panes: 3, paint: c.red, trim: c.trim, shut: sw / (sw > 4.3 ? 2 : 1) > 2.5 ? c.shut : null });
    if (reach) {
      skirt(h, sx, front + reach / 2, sw, reach, floor);
      for (const s of [-1, 1]) shift(h, sx + (s * sw) / 2, front + reach / 2, s > 0 ? 1 : 3).b?.panel(0, floor, 0, reach, 2 * fh, c.red);
    }
    if (g && !light) for (let j = 0; j < 2; j++) endFace.g.panel(0, floor + j * fh + fh * 0.9, 0.022, sw * 0.62, 0.22, header);
    // The two-storey entrance: a door, a fanlight and a tall window above it.
    const hall = shift(h, entry, front + 0.02);
    b?.panel(entry, floor, front + 0.02, ew, 2 * fh, c.red);
    b?.panel(sign * (w - gw - ew) * 0.5, floor + fh, front, gw + ew, fh, c.red);
    hall.b?.window(0, floor + fh - 0.05, 0.02, ew * 0.92, fh * 0.94, c.red, 3, 1, FACADE.SMALL, 3);
    casing(hall, 0, floor + fh - 0.05, ew * 0.92, fh * 0.94, FACADE.SMALL, c.trim);
    // The main roof, a hip with two nested gables on the street side.
    const pitch = 0.82 * h.steep,
      rise = clamp((depth / 2) * pitch, 2.4, 4.3);
    b?.roof(0, zc, w, depth, eave, rise, c.boards, c.roof, c.trim, true, 0.42);
    const gable = (x, width, z, y, face) => {
      const high = clamp((width / 2) * pitch * 1.12, 1.3, 3.1),
        long = z - zc;
      b?.at(x, z - long / 2, 1).roof(0, 0, long, width, y, high, face, c.roof, c.trim, false, 0.3);
      return high;
    };
    if (reach) {
      const high = gable(sx, sw, front + reach, eave - 0.03, m.seed & 0x80 ? c.boards : c.red);
      if (g && sw > 3) g.panel(sx, eave + high * 0.3, front + reach + 0.02, 0.5, high * 0.28, c.shut);
    }
    // A garage for two cars towards the street, with a bonus room in its roof.
    const wall0 = 2.95,
      gz = f - (inset + 1) / 2,
      long = inset + 1;
    skirt(h, gx, gz, gw, long, 0.05);
    for (const s of [-1, 1]) shift(h, gx + (s * gw) / 2, gz, s > 0 ? 1 : 3).b?.panel(0, 0.02, 0, long, wall0, c.red);
    b?.panel(gx, 0.02, f, gw, wall0 - 0.02, c.red);
    const dormer = gable(gx, gw, f, wall0, m.seed & 0x100 ? c.red : c.boards);
    const bonus = shift(h, gx, f + 0.012);
    bonus.b?.window(0, wall0 + 0.12, 0, 1.9, Math.min(2, dormer * 0.74), m.seed & 0x100 ? c.red : c.boards, 6, 2, FACADE.SMALL, 2);
    casing(bonus, 0, wall0 + 0.12, 1.9, Math.min(2, dormer * 0.74), FACADE.SMALL, c.trim);
    const paint = pick3(m, [cream, almond, white, oak]),
      port = shift(h, gx, f);
    if (m.seed & 0x800 && leaf > 4.6) for (const s of [-1, 1]) garageDoor(shift(port, s * (leaf / 4 + 0.12), 0), 0, 0.02, leaf / 2 - 0.26, 2.22, paint);
    else garageDoor(port, 0, 0.02, leaf, 2.22, paint);
    chimney(h, -sign * (w / 2 - 0.1), zc - depth * 0.12, -0.1, eave + rise * 0.85, 0.9, 1.4);
    // Pediment and two posts at the door.
    const pz = front + 0.72,
      head = floor + 2.62;
    b?.box(entry, -0.2, pz, ew - 0.1, floor + 0.18, 1.42, foundation, 'flr');
    b?.at(entry, pz, 1).roof(0, 0, 1.5, ew - 0.15, head, 0.78, c.trim, c.roof, c.trim, false, 0.12);
    posts(h, [-1, 1].map(s => [entry + s * (ew / 2 - 0.26), front + 1.28]), floor, head, 'square');
    if (!g) return;
    g.floor(entry, floor, pz, ew - 0.06, 1.48, flags);
    door(g, entry, floor, front + 0.02, c.leaf, c.trim);
    for (const s of [-1, 1]) sconce(g, gx + s * (leaf / 2 + 0.33), 1.75, f);
    if (!light) for (const s of [-1, 1]) for (let k = 0; k < 13; k++) {
      const len = k % 2 ? 0.26 : 0.4;
      g.panel(-sign * (w / 2) + (sign * len) / 2 * (s > 0 ? 1 : 0) + (s < 0 ? sign * (sw - len / 2) : 0), floor + k * 0.45, front + reach + 0.02, len, 0.42, dim(chalk, 0.94));
    }
    const run = stairs(g, entry, front + 1.44, ew - 0.3, floor, flags);
    garden(g, m, entry, front + 1.44 + run, 1.8, light, {
      garage,
      beds: [
        [sx - sw / 2, sx + sw / 2, front + reach],
      ],
    });
  },
};

// A round shaft with its plinth and capital.
function column(h, x, z, y, tall, r) {
  const { b, g, c, light } = h,
    n = 8,
    half = r * Math.tan(Math.PI / n);
  if (b) for (let k = -2; k <= 2; k++) b.spin(x, z, (k * Math.PI) / 4).panel(0, y, r, 2 * half, tall, c.trim);
  if (b) for (const k of [3, 4, 5]) b.spin(x, z, (k * Math.PI) / 4).panel(0, y, r, 2 * half, tall, dim(c.trim, 0.86));
  b?.box(x, y, z, 2.6 * r, 0.24, 2.6 * r, c.trim, 'flrtb');
  b?.box(x, y + tall - 0.24, z, 2.5 * r, 0.24, 2.5 * r, c.trim, 'flrub');
  if (g && !light) for (const v of [0.26, tall - 0.42]) g.box(x, y + v, z, 2.22 * r, 0.09, 2.22 * r, c.trim, 'flrtu');
}

export const estate = {
  skin: (m, c) => c.red,
  plan(m) {
    const { w, d } = m,
      f = d / 2,
      floor = 0.62,
      fh = 3.34;
    const winged = w >= 18.6,
      cw = winged ? w * 0.64 : w,
      inset = Math.min(2.5, d * 0.23);
    const bays = Math.max(5, 2 * Math.round((cw / 2.7 - 1) / 2) + 1),
      bay = cw / bays;
    // Four full-height columns, or a one-storey porch with a balcony over it.
    const giant = (m.seed >>> 14) % 5 < 3,
      pw = giant ? 3 * bay + 0.5 : bay + 1.1;
    return { f, floor, fh, eave: floor + 2 * fh, winged, cw, inset, bays, bay, giant, pw, entry: 0, front: f - inset };
  },
  draw(h, p) {
    const { b, g, m, c, light } = h,
      { f, floor, fh, eave, winged, cw, inset, bays, bay, giant, pw, front } = p;
    const { w, d } = m,
      depth = d - inset,
      zc = front - depth / 2,
      mid = (bays - 1) / 2;
    skirt(h, 0, zc, cw + 0.1, depth + 0.1, floor, stone);
    mass(h, 0, zc, cw, depth, {
      y: floor, fh, n: 2, num: bays, sides: Math.max(2, Math.round(depth / 3)), panes: 3, paint: c.red, trim: c.trim, shut: c.shut,
      skip: (turn, i, j) => !turn && i === mid && (!j || !giant),
    });
    b?.panel(0, floor, front + 0.02, 1.9, 2.75, c.trim);
    b?.panel(0, floor, front + 0.035, 1.12, 2.3, c.leaf, 0, 0, 1, 1);
    if (!giant) {
      // French doors on to the balcony.
      b?.window(0, floor + fh, front + 0.02, bay * 0.98, fh * 0.97, c.red, 4, 3, FACADE.VICTORIAN);
      if (g) casing(shift(h, 0, front + 0.02), 0, floor + fh, bay * 0.98, fh * 0.97, FACADE.VICTORIAN, c.trim);
    }
    const rise = clamp((depth / 2) * 0.6 * h.steep, 2.4, 3.9);
    b?.box(0, eave - 0.5, zc, cw + 0.3, 0.36, depth + 0.3, c.trim, 'flrtu');
    b?.roof(0, zc, cw, depth, eave, rise, c.red, c.roof, c.trim, true, 0.46);
    for (const s of [-1, 1]) chimney(h, s * (cw / 2 - 0.75), zc - 0.2, eave - 0.1, eave + rise + 0.95, 0.85, 1.5);
    // Low wings, one of them a sun room.
    if (winged) for (const s of [-1, 1]) {
      const ww = (w - cw) / 2,
        x = s * (cw / 2 + ww / 2),
        wd = depth * 0.72,
        z = front - 0.9 - wd / 2,
        sun = s === m.sign;
      skirt(h, x, z, ww, wd, floor, stone);
      mass(h, x, z, ww, wd, { y: floor, fh: 3.1, num: Math.max(1, Math.round(ww / 2.4)), faces: s > 0 ? [0, 1, 2] : [0, 2, 3], layer: sun ? FACADE.CLASSIC : FACADE.SMALL, panes: sun ? 0 : 3,
        paint: sun ? c.trim : c.red, trim: sun ? null : c.trim, shut: sun ? null : c.shut });
      b?.box(x, floor + 3.1, z, ww + 0.2, 0.3, wd + 0.3, c.trim, s > 0 ? 'frtb' : 'fltb');
      rail(shift(h, x, z + wd / 2), -ww / 2 + 0.1, ww / 2 - 0.1, floor + 3.38, -0.05);
    }
    // Dormers in the front slope, between the chimneys.
    if (rise > 2.6) {
      const z = front - depth * 0.12,
        y = eave + (rise * (front - z + 0.46)) / (depth / 2 + 0.46) - 0.1,
        tall = Math.min(1.5, eave + rise - y - 0.5),
        long = ((depth / 2 + 0.46) * (tall + 0.4)) / rise;
      for (const k of giant ? [-1, 1] : [-1, 0, 1]) {
        const x = giant ? k * (pw / 2 + bay * 0.5) : k * bay * 1.5;
        if (Math.abs(x) > cw / 2 - rise * 0.7 - 0.6) continue;
        b?.box(x, y, z - long / 2, 1.3, tall, long, c.trim, 'lr');
        b?.window(x, y, z, 1.3, tall, c.trim, k + 5, 3, FACADE.PUNCHED);
        b?.at(x, z - long / 2, 1).roof(0, 0, long, 1.3, y + tall, 0.56, c.trim, c.roof, c.trim, false, 0.12);
      }
    }

    const z = f - inset / 2;
    b?.box(0, -0.2, z, pw + 0.5, floor + 0.2, inset, stone, 'flr');
    b?.floor(0, floor, z, pw + 0.55, inset + 0.05, flags);
    if (giant) {
      const head = eave - 0.62,
        r = 0.25;
      for (let i = 0; i < 4; i++) column(h, ((i - 1.5) * (pw - 0.7)) / 3, f - 0.42, floor, head - floor, r);
      b?.box(0, head, z + 0.05, pw + 0.2, 0.62, inset + 0.1, c.trim, 'flru');
      const high = clamp(pw * 0.18, 1.1, 1.9);
      b?.at(0, f - (inset + 2) / 2 + 0.1, 1).roof(0, 0, inset + 2, pw + 0.2, eave, high, c.trim, c.roof, c.trim, false, 0.2);
      if (g) {
        g.box(0, eave, f + 0.16, pw + 0.36, 0.12, 0.2, c.trim, 'fu');
        // An oval in the pediment and a lantern hung on a chain.
        for (let k = 0; k < 2; k++) g.panel(0, eave + high * 0.3 + k * 0.06, f + 0.12 + k * 0.012, 0.82 - k * 0.16, 0.5 - k * 0.12, k ? glass : c.trim);
        g.box(0, head - 1.75, z, 0.38, 0.62, 0.38, lamp);
        for (const y of [head - 1.8, head - 1.13]) g.box(0, y, z, 0.48, 0.07, 0.48, iron, 'flrtu');
        g.box(0, head - 1.1, z, 0.045, 1.1, 0.045, iron, 'flr');
        if (!light) {
          const n = Math.round(pw / 0.32);
          for (let i = 0; i < n; i++) g.box(((i + 0.5) / n - 0.5) * pw, eave - 0.16, f + 0.13, 0.15, 0.13, 0.12, c.trim, 'fu');
        }
      }
    } else {
      const head = floor + 2.95;
      for (const s of [-1, 1]) column(h, s * (pw / 2 - 0.3), f - 0.42, floor, head - floor, 0.17);
      b?.box(0, head, z, pw + 0.2, 0.36, inset, c.trim, 'flrtu');
      rail(h, -pw / 2, pw / 2, head + 0.34, f - 0.12);
      for (const s of [-1, 1]) rail(shift(h, (s * pw) / 2, z, s > 0 ? 1 : 3), -inset / 2, inset / 2 - 0.1, head + 0.34, 0);
    }
    if (!g) return;
    door(g, 0, floor, front + 0.02, c.leaf, c.trim);
    // Side lights and a transom make one wide, bright entrance.
    for (const s of [-1, 1]) g.panel(s * 0.79, floor + 0.55, front + 0.06, 0.2, 1.7, glass);
    g.panel(0, floor + 2.42, front + 0.06, 1.6, 0.24, glass);
    g.box(0, floor + 2.75, front + 0.09, 2.1, 0.16, 0.22, c.trim, 'flrt');
    for (const s of [-1, 1]) sconce(g, s * 1.2, floor + 1.85, front);
    if (!light) for (const s of [-1, 1]) for (let k = 0; k < 15; k++) {
      const len = k % 2 ? 0.3 : 0.46;
      g.panel(s * (cw / 2 - len / 2), floor + k * 0.41, front + 0.022, len, 0.39, dim(stone, 0.97));
    }
    if (!light) g.panel(0.3, floor + 1, front + 0.115, 0.06, 0.18, brass);
    const run = stairs(g, 0, f + 0.03, Math.min(pw - 0.4, 3.4), floor, flags);
    garden(g, m, 0, f + run, Math.min(pw, 3.4), light, { formal: true });
  },
};
