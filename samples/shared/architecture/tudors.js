// The brick cottages and Tudor houses of Druid Hills, Ansley Park and Morningside: steep nested gables over the street,
// a round-headed door in a gabled entry, a tapered chimney on the front and half-timbering where there is a second floor.
import { PBR } from '@vibe/engine/world';
import { clamp, floors, formIndex } from './layout.js';
import { finish, dim, flags, chalk } from './masonry.js';
import { sconce, stairs } from './openings.js';
import { garden } from './gardens.js';
import { shift, chimney, seen, courses } from './walls.js';
import { bay } from './flank.js';
import { gable, sideGable, front, attic, stone } from './carpentry.js';

const oak = finish(0x4b3526),
  render = [0xf3e6cb, 0xe9dcc3, 0xf6eedd].map(c => finish(c, PBR.STUCCO_B)),
  iron = finish(0x2d3030);

export const tudor = {
  skin: (m, c) => c.red,
  plan(m) {
    const { w, d, sign, seed } = m,
      n = floors(m),
      floor = 0.5 + ((seed >>> 11) & 1) * 0.16,
      fh = n > 1 ? 2.85 : 3,
      f = d / 2,
      out = clamp(d * 0.13, 1.1, 1.7),
      v = f - out,
      wing = clamp(w * (0.38 + ((seed >>> 5) & 3) * 0.025), 3.5, 5.8),
      wx = (sign * (w - wing)) / 2;
    // The entry laps the wing's inner edge; on a narrow front it stands a little into it.
    const hall = 2.55,
      entry = wx - sign * (wing / 2 + hall / 2 - 0.35);
    return { n, floor, fh, eave: floor + n * fh, f, v, out, wing, wx, hall, entry, foot: v + 0.95 + Math.ceil(floor / 0.175) * 0.305 };
  },
  draw(h, p) {
    const { b, g, m, c, light } = h,
      { n, floor, fh, eave, f, v, out, wing, wx, hall, entry } = p,
      { w, d, sign, seed, form } = m;
    const back = -d / 2,
      depth = v - back,
      mid = (v + back) / 2,
      half = form === formIndex.tudor || (seed & 0x300) === 0x300,
      plaster = render[(seed >>> 9) % 3],
      upper = half && n > 1 ? plaster : c.red,
      quoin = seed & 0x800 ? chalk : stone[(seed >>> 27) % 3];
    h = { ...h, c: { ...c, trim: half ? oak : c.trim, gable: half ? plaster : seed & 0x2000 ? plaster : c.red } };
    const look = { lights: 2, leaded: true };
    b?.box(0, -0.2, mid, w + 0.1, floor + 0.2, depth + 0.1, c.red, 'flrbt');
    b?.box(wx, -0.2, v + out / 2, wing + 0.1, floor + 0.2, out + 0.1, c.red, 'flrt');

    for (let j = 0; j < n; j++) {
      const y = floor + j * fh,
        wall = j ? upper : c.red;
      for (const s of [-1, 1]) {
        const k = Math.max(2, Math.round(depth / 3.8));
        const corner = seen(m, s > 0 ? 1 : 3),
          side = shift(h, (s * w) / 2, mid, s > 0 ? 1 : 3);
        front(corner ? side : { ...side, g: null, away: true }, -depth / 2, depth / 2, y, fh, wall,
          Array.from({ length: k }, (_, i) => ({ x: ((i + 0.5) / k - 0.5) * depth, n: (corner || (seed >>> (i + 2 * j + (s > 0 ? 4 : 8))) & 1 ? 2 : 1) + (corner && i === j ? 1 : 0), u: 0.84 })), { row: 1 + j, ...(corner && look) });
        if (corner && !j) bay(side, 0, y, fh, wall);
      }
      front(seen(m, 2) ? shift(h, 0, back, 2) : { ...shift(h, 0, back, 2), g: null, away: true }, -w / 2, w / 2, y, fh, wall, [{ x: -w * 0.25, n: 2 }, { x: w * 0.2, n: 2 }], { row: j });
      // The wall beside the wing, and the wing itself with its broad casement.
      const l = sign > 0 ? -w / 2 : -w / 2 + wing,
        r = l + w - wing,
        hall0 = j ? -9 : entry - sign * (hall / 2),
        far = -sign * (w / 2 - 0.3),
        a = j ? wx - sign * (wing / 2 + 0.3) : hall0 - sign * 0.2,
        stack = stackAt(m, p),
        rooms = stack === null ? [[a, far]] : [[a, stack + sign * 0.95], [stack - sign * 0.95, far]],
        holes = [];
      for (const [q, e] of rooms) {
        const room = (q - e) * sign;
        if (room > 1) holes.push({ x: (q + e) / 2, n: room > 3.1 ? 3 : room > 1.9 ? 2 : 1, u: 0.84 });
      }
      front(shift(h, 0, v), l, r, y, fh, wall, holes, { row: j, ...look });
      front(shift(h, wx, f), -wing / 2, wing / 2, y, fh, wall, [{ x: 0, n: j ? 2 : wing > 4.2 ? 4 : 3, u: 0.84 }], { row: j, ...look });
      for (const s of [-1, 1]) b?.at(wx + (s * wing) / 2, v + out / 2, s > 0 ? 1 : 3).panel(0, y, 0, out, fh, wall);
    }

    // The roofs stay tight to the walls. The wing is as steep as they come; its ridge may pass the main one's eave.
    const rise = clamp((depth / 2) * (n > 1 ? 0.78 : 0.9), 2.4, 4.4),
      high = clamp((wing / 2) * 1.32, 2.2, Math.min(3.9, rise + 0.3)),
      small = (hall / 2) * 1.42,
      ez = v + 0.95,
      ey = floor + 2.5;
    sideGable(h, { w, z0: back, z1: v, y: eave, rise, over: 0.34, rake: 0.22 });
    gable(h, { x: wx, z0: v - depth * 0.42, z1: f, span: wing, y: eave - 0.02, rise: high, over: 0.26, rake: 0.24, rear: false, back: 0 });
    if (half) timbers(h, wx, eave, f + 0.01, wing, high);
    else attic(h, wx, eave + 0.15, f, wing, high, 0);
    if (m.flank?.turn % 2) {
      // The gable end towards the other street of a corner has its frame too.
      const side = shift(h, (m.flank.turn > 1 ? -w : w) / 2, mid, m.flank.turn);
      if (half) timbers(side, 0, eave, 0.012, depth, rise);
      else attic(side, 0, eave + 0.15, 0, depth, rise, 1);
      if (!half || n < 2) courses(side, depth, floor, fh, n, { belt: quoin, corners: false });
      else if (g && !light) {
        const y = floor + fh,
          k = Math.round(depth / 1.25);
        for (const t of [y, y + fh - 0.16]) side.g.panel(0, t - 0.02, 0.02, depth, 0.18, oak);
        for (let i = 0; i <= k; i++) side.g.panel((i / k - 0.5) * (depth - 0.16), y, 0.018, 0.15, fh, oak);
      }
    }
    if (half && n > 1 && g && !light) {
      const y = floor + fh;
      for (const [x, q, z] of [[wx, wing, f], [-sign * (wing / 2), w - wing, v]]) {
        for (const t of [y, y + fh - 0.16]) g.panel(x, t - 0.02, z + 0.02, q, 0.18, oak);
        const k = Math.max(2, Math.round(q / 1.25));
        for (let i = 0; i <= k; i++) g.panel(x + (i / k - 0.5) * (q - 0.16), y, z + 0.018, 0.15, fh, oak);
      }
    }

    // The gabled entry with its round-headed door.
    b?.box(entry, -0.2, (v + ez) / 2, hall, ey + 0.2, ez - v, c.red, 'flr');
    gable({ ...h, c: { ...h.c, gable: seed & 0x4000 ? h.c.gable : c.red } }, { x: entry, z0: v - 0.3, z1: ez, span: hall, y: ey, rise: small, over: 0.2, rake: 0.16, rear: false, back: 0 });
    roundDoor(h, entry, floor, ez, quoin);

    const s = stackAt(m, p);
    if (s !== null) {
      const z = v + 0.3,
        top = eave + rise + 0.7;
      b?.box(s, -0.2, z, 1.55, floor + 2.5, 0.72, c.red, 'flrt');
      b?.box(s, floor + 2.25, z - 0.05, 1.2, 0.5, 0.62, c.red, 'flrt');
      chimney(h, s, z - 0.1, floor + 2.7, top, 0.86, 0.56, 2);
      if (g && !light) for (let i = 0; i < 9; i++) g.panel(s + ((((seed >>> i) & 7) - 3.5) * 1.15) / 7, floor + 0.1 + i * 0.27, z + 0.373, 0.3 + ((seed >>> (i + 7)) & 3) * 0.06, 0.2, quoin);
    } else if (m.flank?.turn % 2) {
      const x = (2 - m.flank.turn) * (w / 2 + 0.2),
        z = back + depth * 0.24;
      b?.box(x, -0.2, z, 0.62, floor + 2.9, 1.7, c.red);
      chimney(h, x, z, floor + 2.6, eave + rise + 0.7, 0.6, 1, 2);
    } else chimney(h, -sign * (w / 2 - 0.6), mid, eave, eave + rise + 0.8, 0.62, 0.95, 2);
    if (!g) return;
    sconce(g, entry + sign * -0.98, floor + 1.7, ez);
    g.box(entry, floor - 0.1, ez + 0.32, 2.1, 0.1, 0.7, flags, 'flrt');
    g.box(entry, -0.2, ez + 0.32, 2, floor + 0.1, 0.66, c.red, 'flr');
    const run = stairs(g, entry, ez + 0.66, 1.7, floor, flags),
      reach = ez + 0.66 + run;
    garden(g, m, entry, Math.max(reach, f + 0.1), 1.9, light, {
      beds: [[Math.min(wx - wing / 2, wx + wing / 2), Math.max(wx - wing / 2, wx + wing / 2), f], sign > 0 ? [-w / 2, entry - 1.45, v] : [entry + 1.45, w / 2, v]],
      plain: !!(seed & 0x10000),
    });
  },
};

// Where the front chimney stands, or null when there is no room for it between the entry and the corner.
function stackAt(m, p) {
  const inner = p.entry - m.sign * (p.hall / 2),
    room = m.w / 2 + m.sign * inner;
  return room > 3.4 && (m.seed >>> 21) & 3 ? inner - m.sign * (m.seed & 0x40 ? 1.15 : room - 1) : null;
}

function roundDoor(h, x, y, z, trim) {
  const { b, g, c, light } = h,
    r = 0.56,
    spring = y + 1.55,
    n = light ? 6 : 8,
    arc = (R, i) => [x + Math.cos((Math.PI * i) / n) * R, spring + Math.sin((Math.PI * i) / n) * R];
  b?.poly([[x - r, y, z + 0.02], [x + r, y, z + 0.02], ...Array.from({ length: n + 1 }, (_, i) => [...arc(r, i), z + 0.02])], [0, 0, 1], c.leaf,
    [[0, 0], [1, 0], ...Array.from({ length: n + 1 }, (_, i) => [0.5 + Math.cos((Math.PI * i) / n) / 2, 0.73 + 0.27 * Math.sin((Math.PI * i) / n)])]);
  if (!g) return;
  for (let i = 0; i < n; i++) {
    const [p, q, s, t] = [arc(r, i), arc(r, i + 1), arc(r + 0.24, i + 1), arc(r + 0.24, i)];
    g.poly([[...p, z + 0.06], [...q, z + 0.06], [...s, z + 0.06], [...t, z + 0.06]], [0, 0, 1], i & 1 ? trim : dim(trim, 0.88));
  }
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) g.panel(x + s * (r + (i & 1 ? 0.12 : 0.17)), y + i * 0.3875, z + 0.06, i & 1 ? 0.24 : 0.34, 0.375, i & 1 ? trim : dim(trim, 0.88));
  g.panel(x, y + 1.35, z + 0.03, 0.26, 0.34, iron);
  for (const v of [0.45, 1.3]) g.panel(x, y + v, z + 0.028, 2 * r - 0.1, 0.05, iron);
}

// The frame in a gable: sill, collar, studs and a pair of curved braces.
function timbers(h, x, y, z, w, rise) {
  const { g, light } = h;
  if (!g) return;
  const r = w / 2,
    k = rise / r;
  g.panel(x, y - 0.06, z, w, 0.2, oak);
  const collar = 0.46 * rise;
  g.panel(x, y + collar, z + 0.006, 2 * (r - collar / k), 0.17, oak);
  const n = Math.max(2, Math.round(r / 0.72));
  for (let i = -n + 1; i < n; i++) {
    const u = (i * r) / n;
    g.panel(x + u, y, z + 0.003, 0.14, rise - Math.abs(u) * k, oak);
  }
  if (light) return;
  for (const s of [-1, 1]) {
    const e = [[0.86, 0.1], [0.62, 0.17], [0.4, 0.3], [0.24, 0.46]].map(([a, t]) => [x + s * a * r, y + t * rise]);
    for (let i = 1; i < e.length; i++) g.beam(...(s > 0 ? [...e[i], ...e[i - 1]] : [...e[i - 1], ...e[i]]), z + 0.009, 0.14, oak);
  }
}
