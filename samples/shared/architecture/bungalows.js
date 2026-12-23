// The houses of the streetcar suburbs, 1905 to 1930: craftsman and brick bungalows and the narrow front-gable cottage.
// The real ones are narrow and deep, stand a flight of steps over the walk and differ from door to door in the way the
// roof turns: a porch gable beside the main one, one broad gable over all, a side gable with a dormer, a hip, a cross.
import { clamp } from './layout.js';
import { finish, dim, foundation, flags } from './masonry.js';
import { door, sconce, stairs } from './openings.js';
import { garden } from './gardens.js';
import { shift, chimney, seen, courses } from './walls.js';
import { bay } from './flank.js';
import { gable, sideGable, front, attic, supports, parapetOrRail, stone } from './carpentry.js';
import { part } from './parts.js';

const boards = finish(0x9b8f80);
const BRICK = 0,
  NARROW = 9;

// Which roofs fit the lot, by weight. A ridge along the street needs a house about as wide as it is deep.
function shape({ w, d, form, seed }) {
  const long = d > w * 1.32 || d > 14.5;
  const list =
    form === NARROW
      ? [['nested', w > 7.4 ? 3 : 0], ['broad', 4], ['hip', w > 7 ? 1 : 0]]
      : form === BRICK
        ? [['nested', 4], ['broad', 2], ['hip', 3], ['side', long ? 0 : 2], ['cross', long ? 0 : 2]]
        : [['nested', 4], ['broad', 2], ['hip', 0.6], ['side', long ? 0 : 4], ['cross', long ? 0 : 3]];
  let at = (((seed >>> 13) & 1023) / 1024) * list.reduce((n, r) => n + r[1], 0);
  for (const [id, k] of list) if ((at -= k) < 0) return id;
  return 'broad';
}

export const bungalow = {
  skin: ({ form, seed }, c) => (form === BRICK || (form === NARROW && !(seed & 0x300)) ? c.red : c.boards),
  plan(m) {
    const { w, d, sign, seed } = m,
      kind = shape(m),
      floor = 0.56 + ((seed >>> 11) % 3) * 0.12,
      fh = 2.95,
      f = d / 2,
      deep = clamp(d * 0.19, 1.9, 2.75),
      front = f - deep;
    // The porch: [centre, width]. The door stands at its inner end, or in the middle of a symmetrical front.
    const wing = kind === 'cross' ? clamp(w * 0.4, 3, 5) : 0;
    const wide =
      kind === 'nested' ? clamp(w * (0.56 + ((seed >>> 5) & 3) * 0.03), 4.2, 7.2) : kind === 'cross' ? w - wing : kind === 'hip' && seed & 64 ? clamp(w * 0.62, 4.6, 8) : w - 0.3;
    const x = (sign * (kind === 'cross' ? -wing : wide < w - 0.5 ? w - wide - 0.3 : 0)) / 2;
    const middle = wide > w - 0.5 && (kind === 'side' || seed & 32);
    const entry = middle ? 0 : x - sign * (wide / 2 - (kind === 'cross' ? wide - 1.1 : 1.15));
    return { kind, floor, fh, eave: floor + fh, f, front, deep, wing, porch: { x, w: wide }, entry, middle };
  },
  draw(h, p) {
    const { b, g, m, c, light } = h,
      { kind, floor, fh, eave, f, front: v, deep, wing, porch, entry } = p,
      { w, d, sign, seed, form } = m;
    const back = -d / 2,
      depth = v - back,
      mid = (v + back) / 2;
    const walls = bungalow.skin(m, c);
    const footing = seed & 0x4000000 ? stone[(seed >>> 27) % 3] : form === BRICK ? c.red : seed & 0x8000000 ? c.red : foundation;
    const piers = walls === c.red && seed & 0x10000000 ? c.red : seed & 0x20000000 ? stone[(seed >>> 9) % 3] : c.red;
    const pitch = (0.44 + ((seed >>> 22) & 3) * 0.045) * (h.steep / 0.84),
      over = 0.55 + ((seed >>> 24) & 1) * 0.15,
      clip = form === BRICK && seed & 0x80 ? 0.36 : 0,
      head = eave - 0.16;
    const style = ['battered', 'twin', 'column', 'battered', 'box', 'column', 'battered', 'tuscan'][(seed >>> 19) & 7];
    h = { ...h, c: { ...c, gable: walls === c.red && !(seed & 0x1000) ? c.scales : seed & 0x800 ? c.scales : c.boards } };

    // The body. Its sides have single and paired windows out of step, the street side has groups.
    b?.box(0, -0.2, mid, w + 0.1, floor + 0.2, depth + 0.1, footing, 'flrbt');
    for (const s of [-1, 1]) {
      const side = shift(h, (s * w) / 2, mid, s > 0 ? 1 : 3),
        n = Math.max(2, Math.round(depth / 3.6)),
        list = [];
      const corner = seen(m, s > 0 ? 1 : 3);
      for (let i = 0; i < n; i++) list.push({ x: -depth / 2 + ((i + 0.5) * depth) / n + (((seed >>> (i + (s > 0 ? 3 : 9))) & 3) - 1.5) * 0.3, n: ((seed >>> (i + (s > 0 ? 6 : 1))) & 1 ? 2 : 1) + (corner ? 1 : 0), u: 0.86 });
      front(corner ? side : { ...side, g: null, away: true }, -depth / 2, depth / 2, floor, fh, walls, list, { row: 1 });
      if (corner) {
        courses(side, depth, floor, fh, 1, { corners: walls !== c.red });
        bay(side, -s * depth * 0.22, floor, fh, walls);
      }
    }
    front(seen(m, 2) ? shift(h, 0, back, 2) : { ...shift(h, 0, back, 2), g: null, away: true }, -w / 2, w / 2, floor, fh, walls, [{ x: -w * 0.24, n: 2 }, { x: w * 0.22, n: 1 }]);
    const group = room => (room > 3.1 && form !== NARROW ? 3 : room > 2 ? 2 : 1),
      holes = [{ x: entry, door: true }],
      face = shift(h, 0, v);
    if (kind === 'cross') {
      const inner = (w - wing) / 2,
        a = -sign * (w / 2),
        room = inner * 2 - 2.2;
      if (room > 1) holes.push({ x: a + sign * (0.35 + room / 2), n: group(room) });
      // The wing comes forward to the line of the porch.
      front(face, sign > 0 ? -w / 2 : -w / 2 + wing, sign > 0 ? w / 2 - wing : w / 2, floor, fh, walls, holes);
      const x = (sign * (w - wing)) / 2;
      b?.box(x, -0.2, f - deep / 2, wing + 0.1, floor + 0.2, deep + 0.1, footing, 'flrt');
      front(shift(h, x, f), -wing / 2, wing / 2, floor, fh, walls, [{ x: 0, n: group(wing - 0.7), u: 0.98 }]);
      for (const s of [-1, 1]) front({ ...shift(h, x + (s * wing) / 2, f - deep / 2, s > 0 ? 1 : 3), g: null, away: true }, -deep / 2, deep / 2, floor, fh, walls, []);
    } else {
      for (const s of [-1, 1]) {
        const a = entry + s * 0.85,
          e = s * (w / 2 - 0.35),
          room = (e - a) * s;
        if (room > 1.15) holes.push({ x: (a + e) / 2, n: group(room), u: room > 4 ? 0.98 : 0.88 });
      }
      front(face, -w / 2, w / 2, floor, fh, walls, holes);
    }
    if (g && !light) for (const s of [-1, 1]) if (walls !== c.red) g.box(s * (w / 2 - 0.06), floor, v + 0.024, 0.13, fh - 0.1, 0.07, c.trim, 'flr');

    // Roofs. A gable over the street has rafters and braces to show, a long eave only its rafters.
    const near = { tails: depth * 0.45, braces: true },
      height = (span, k = 1) => clamp((span / 2) * pitch * k, 1.1, 3.9);
    let top = 0;
    if (kind === 'side' || kind === 'cross') {
      const z1 = kind === 'side' ? f - 0.2 : v,
        span = z1 - back,
        rise = height(span, 0.94);
      top = eave + rise;
      sideGable(h, { w, z0: back, z1, y: eave, rise, over: kind === 'side' ? 0.45 : over, tails: true, braces: true });
      if (m.flank?.turn % 2) attic(shift(h, (m.flank.turn > 1 ? -w : w) / 2, (z1 + back) / 2, m.flank.turn), 0, eave, 0, span, rise, seed >>> 5);
      if (kind === 'side') {
        b?.box(0, head - 0.1, f - 0.42, w - 0.2, 0.26, 0.26, c.trim, 'flrbu');
        dormer(h, { x: seed & 0x40 || w < 9.6 ? 0 : -sign * w * 0.16, w: w > 10.5 ? 3.7 : 2.6, y: eave, rise, half: span / 2, front: z1, shed: !!(seed & 0x2000) });
      } else {
        const x = (sign * (w - wing)) / 2,
          r = height(wing, 1.15);
        gable(h, { x, z0: mid, z1: f, span: wing, y: eave - 0.02, rise: r, over: over - 0.1, rear: false, back: 0, clip, tails: deep, braces: true });
        attic(h, x, eave, f, wing, r, seed >>> 3, { clip });
      }
    } else if (kind === 'hip') {
      const rise = height(Math.min(w, depth), 1.02);
      top = eave + rise;
      b?.roof(0, mid, w, depth, eave, rise, h.c.gable, c.roof, c.trim, true, over);
      if (g && !light)
        for (let i = 0, n = Math.floor(w / 0.62); i < n; i++) part(g, 'tail', (i - (n - 1) / 2) * 0.62, eave - 0.17, v, { trim: c.trim }, { sz: over / 0.5 });
      dormer(h, { x: 0, w: 2.7, y: eave, rise, half: depth / 2, front: v, over, shed: false });
    } else {
      const z1 = kind === 'broad' ? f - 0.12 : v,
        rise = height(w);
      top = eave + rise;
      gable(h, { z0: back, z1, span: w, y: eave, rise, over, clip, ...near });
      attic(h, 0, eave, z1, w, rise, seed >>> 3, { off: kind === 'nested' ? -sign * w * 0.15 : 0, clip });
      if (kind === 'broad') b?.box(0, head - 0.14, z1 - 0.13, w - 0.1, 0.32, 0.27, c.trim, 'flrbu');
    }

    // The porch: a floor on its own footing, supports, a rail or a low wall, and a roof of its own where the main one stops.
    const z = f - 0.34,
      l = porch.x - porch.w / 2,
      r = porch.x + porch.w / 2,
      own = kind === 'nested' || kind === 'hip' || kind === 'cross',
      beam = own ? head - 0.12 : head - 0.1;
    b?.box(porch.x, -0.19, f - deep / 2, porch.w, floor + 0.12, deep, footing === foundation ? c.red : footing, 'flr');
    b?.box(porch.x, floor - 0.07, f - deep / 2, porch.w + 0.1, 0.07, deep + 0.08, seed & 0x100000 ? flags : boards, 'flrt');
    if (own) {
      b?.box(porch.x, beam, z, porch.w, 0.24, 0.24, c.trim, 'fbu');
      if (kind === 'nested') {
        const rise = height(porch.w, 1.04);
        gable(h, { x: porch.x, z0: v - 0.6, z1: f - 0.2, span: porch.w - 0.1, y: eave - 0.12, rise, over: over - 0.08, back: 0, rear: false, clip, tails: deep, braces: true });
        attic(h, porch.x, eave - 0.12, f - 0.2, porch.w - 0.1, rise, seed >>> 7, { clip });
      } else if (kind === 'hip') b?.roof(porch.x, f - deep / 2 - 0.1, porch.w, deep + 0.2, eave - 0.14, 0.72, c.boards, c.roof, c.trim, true, over * 0.7);
      else {
        const rise = 0.62,
          hyp = Math.hypot(deep + 0.4, rise),
          a = l - 0.35 * (sign > 0 ? 1 : 0),
          e = r + 0.35 * (sign < 0 ? 1 : 0);
        b?.poly([[a, eave - 0.2, f + 0.3], [e, eave - 0.2, f + 0.3], [e, eave - 0.2 + rise, v - 0.1], [a, eave - 0.2 + rise, v - 0.1]], [0, (deep + 0.4) / hyp, rise / hyp], c.roof, [[a, 0], [e, 0], [e, hyp], [a, hyp]]);
        b?.box((a + e) / 2, eave - 0.34, f - deep / 2 + 0.12, e - a, 0.14, deep + 0.36, c.trim, 'flrbu');
      }
    }
    const count = Math.max(2, Math.round(porch.w / 3.4) + 1),
      at = i => l + 0.36 + ((porch.w - 0.72) * i) / (count - 1),
      open = 1.02,
      spots = [];
    for (let i = 0; i < count; i++) if (!i || i === count - 1 || Math.abs(at(i) - entry) > open + 0.2) spots.push(at(i));
    if (kind === 'cross') spots.splice(sign > 0 ? spots.length - 1 : 0, 1);
    supports(h, spots.map(x => [x, z]), floor, beam, style, piers);
    // Two short piers hold the steps where no support stands beside them.
    const walled = walls === c.red ? seed & 0x3000000 : (seed & 0x7000000) === 0x7000000,
      ends = [...spots, ...(kind === 'cross' ? [sign > 0 ? r + 0.2 : l - 0.2] : [])].sort((x, y) => x - y);
    for (let i = 1; i < ends.length; i++) {
      const a = ends[i - 1] + 0.26,
        e = ends[i] - 0.26;
      if (e < entry - open || a > entry + open) parapetOrRail(h, a, e, floor, z, walled, piers);
      else for (const [u, t] of [[a, entry - open], [entry + open, e]]) if (t - u > 0.5) parapetOrRail(h, u, t, floor, z, walled, piers);
    }
    for (const s of [-1, 1]) {
      const x = s < 0 ? l + 0.36 : r - 0.36;
      if (kind === 'cross' && s === sign) continue;
      parapetOrRail(shift(h, x, (v + z) / 2, s > 0 ? 1 : 3), -(z - v) / 2 + 0.1, (z - v) / 2 - 0.28, floor, 0, walled, piers);
    }

    // Against the side wall, with shoulders, or a short stack over the ridge.
    // On a corner it is the side street that gets it.
    const cx = (m.flank?.turn % 2 ? 2 - m.flank.turn : -sign) * (w / 2 + 0.2),
      cz = back + depth * (0.42 + ((seed >>> 15) & 3) * 0.09);
    if (m.flank?.turn % 2 || (kind !== 'side' && seed & 0x60)) {
      b?.box(cx, -0.2, cz, 0.62, 2.7, 1.5, c.red);
      if (!light) b?.box(cx, 2.4, cz, 0.62, 0.35, 1.16, c.red);
      chimney(h, cx, cz, 2.6, Math.max(eave + 1.5, top + 0.35), 0.6, 0.8);
    } else chimney(h, sign * w * 0.2, kind === 'side' ? mid : cz, eave, top + 0.75, 0.62, 0.62);

    if (!g) return;
    door(g, entry, floor, v, c.leaf, c.trim);
    sconce(g, entry + (entry > 0 ? -0.84 : 0.84), floor + 1.75, v);
    if (!light && porch.w > 4.6) {
      const free = entry > porch.x ? l + 1.35 : r - 1.35;
      if ((seed & 0xc00) === 0xc00) part(g, 'swing', free, beam + 0.05, v + 1.0, { trim: c.trim, iron: dim(c.trim, 0.3) }, { h: beam + 0.05 - floor });
      else if (seed & 0x400) for (const u of [-0.45, 0.45]) part(g, 'rocker', free + u, floor, v + 0.75, { trim: seed & 0x200 ? c.trim : c.leaf });
    }
    const wide = Math.min(porch.w - 0.4, 1.9);
    const run = stairs(g, entry, f + 0.04, wide, floor, flags);
    if (!light) for (const s of [-1, 1]) {
      const x = entry + s * (wide / 2 + 0.2);
      if (x > l && x < r) g.box(x, -0.2, f + 0.4, 0.34, floor + 0.18, 0.8, piers, 'flr'), g.box(x, floor - 0.02, f + 0.4, 0.42, 0.07, 0.88, flags, 'flrt');
    }
    garden(g, m, entry, f + run, 2.1, light);
  },
};

// A dormer on a street slope: its roof runs back into the main one. shed: one flat slope, else a small gable.
function dormer(h, { x, w, y, rise, half, front: z, over = 0.45, shed }) {
  const { b, c } = h,
    s = rise / half,
    foot = z - half * 0.26,
    base = y + (z - foot) * s,
    tall = Math.min(1.12, y + rise - base - (shed ? 0.42 : 0.2));
  if (!b || tall < 0.75) return;
  const n = w > 3.2 ? 3 : 2,
    u = (w - 0.3) / n,
    fh = tall / 0.86,
    deep = Math.min((tall + 0.1) / s, half);
  if (h.light) {
    b.window(x, base - 0.05, foot, w, tall + 0.05, h.c.gable, 2, 3, 0);
  } else b.panel(x, base - 0.05, foot, w, tall + 0.05, h.c.gable);
  if (!h.light) for (let i = 0; i < n; i++) b.window(x + (i - (n - 1) / 2) * u, base - 0.1 * fh, foot + 0.012, u, fh, h.c.gable, i + 2, 3, 0);
  for (const k of [-1, 1]) b.at(x + (k * w) / 2, foot, k > 0 ? 1 : 3).poly([[0, base, 0], [0, base + tall, 0], [k * deep, base + tall, 0]], [0, 0, 1], h.c.gable);
  if (h.g) {
    h.g.box(x, base + 0.06, foot + 0.05, w - 0.1, 0.08, 0.14, c.trim, 'flrt');
    for (const k of [-1, 1]) h.g.panel(x + k * (w / 2 - 0.07), base, foot + 0.02, 0.14, tall, c.trim);
  }
  if (shed) {
    const end = foot - deep * 1.5,
      up = tall + 0.36,
      slope = 0.36 / (foot + 0.45 - end),
      hyp = Math.hypot(1, slope),
      len = (foot + 0.45 - end) * hyp,
      a = w / 2 + 0.35,
      low = base + tall - 0.02;
    b.poly([[x - a, low, foot + 0.45], [x + a, low, foot + 0.45], [x + a, base + up, end], [x - a, base + up, end]], [0, 1 / hyp, slope / hyp], c.roof, [[-a, 0], [a, 0], [a, len], [-a, len]]);
    b.box(x, low - 0.13, (foot + 0.45 + end) / 2, 2 * a, 0.13, foot + 0.45 - end, c.trim, 'flru');
  } else gable({ ...h, g: null }, { x, z0: foot - deep - 0.6, z1: foot, span: w, y: base + tall, rise: w * 0.24, over: 0.35, rake: 0.4, back: 0, rear: false });
}
