// Parts shared by the regional houses. h carries the two builders (b the shell
// in the low tile, g the near detail, either can be null), the lot m, its
// colours c and the phone flag. shift() moves all of them to another origin.
import { PBR, FACADE } from '@vibe/engine/world';
import { finish, dim, flags, foundation, shade, iron, chalk } from './masonry.js';
import { sash } from './openings.js';
import { part } from './parts.js';

// The opening each window layer paints, as fractions of a bay.
const opening = {
  [FACADE.PUNCHED]: [0.16, 0.84, 0.22, 0.84],
  [FACADE.PAIR]: [0.1, 0.9, 0.18, 0.86],
  [FACADE.VICTORIAN]: [0.28, 0.72, 0.12, 0.86],
  [FACADE.MODERN_RES]: [0.04, 0.96, 0.06, 0.94],
  [FACADE.SMALL]: [0.25, 0.75, 0.22, 0.84],
};
const tar = finish(0x6d6a64, PBR.ROOF_TAR);
const terracotta = finish(0xc9845d);

// The side of a corner house towards its second street, m.flank { turn: 1 right, 2 back, 3 left, room: metres to the walk },
// is dressed like the front: casings, courses, a chimney or a bay, planting (metro/architecture/sites.js sets it).
export const seen = (m, turn) => m?.flank?.turn === turn;
/** The boards or courses across such a wall, len wide from the middle: over the footing, between the storeys, under the eaves. */
export function courses({ g, c, light }, len, y, fh, n, { trim = c.trim, belt = trim, corners = true, teeth = false } = {}) {
  if (!g || light) return;
  const top = y + n * fh;
  g.box(0, y - 0.1, 0.03, len, 0.16, 0.1, belt, 'ftb');
  for (let j = 1; j < n; j++) g.box(0, y + j * fh - 0.13, 0.025, len, 0.22, 0.07, belt, 'ftb');
  g.box(0, top - 0.26, 0.035, len, 0.22, 0.09, trim, 'fb');
  if (corners) for (const s of [-1, 1]) g.box(s * (len / 2 - 0.07), y, 0.02, 0.15, n * fh - 0.2, 0.07, trim, 'flr');
  if (teeth) for (let i = 0, k = Math.floor(len / 0.36); i < k; i++) g.fine.box(((i + 0.5) / k - 0.5) * len, top - 0.38, 0.05, 0.15, 0.12, 0.1, trim, 'fl');
}

export const shift = (h, u, v, turn = 0) => ({ ...h, b: h.b?.at(u, v, turn), g: h.g?.at(u, v, turn) });

// One storeyed wall, centred on the frame's origin and facing +z. skip(i, j, x)
// can return true for a blank panel or 'open' to leave the bay out.
export function wall(h, o) {
  const { b, g, light } = h;
  const { w, y, fh, n = 1, paint, upper = paint, layer = FACADE.SMALL, panes = 0, trim, shut, skip, turn = 0 } = o;
  const num = o.num || Math.max(1, Math.round(w / 3.3)),
    bay = w / num;
  for (let i = 0; i < num; i++)
    for (let j = 0; j < n; j++) {
      const x = (i + 0.5) * bay - w / 2,
        v = y + j * fh,
        what = skip?.(i, j, x),
        colour = j ? upper : paint;
      if (what === 'open') continue;
      if (what) {
        b?.panel(x, v, 0, bay, fh, colour);
        continue;
      }
      b?.window(x, v, 0, bay, fh, colour, i + turn * 5, j, layer, panes);
      if (g && trim) casing(h, x, v, bay, fh, layer, trim, shut, light);
    }
}

export function casing(h, x, y, bay, fh, layer, trim, shut) {
  const { g, light } = h,
    [l, r, d, t] = opening[layer];
  if (!g) return;
  sash(g, x + ((l + r) / 2 - 0.5) * bay, y + d * fh, 0, (r - l) * bay, (t - d) * fh, trim, shut, false, light);
  if (layer === FACADE.PAIR) g.panel(x, y + d * fh, 0.051, 0.1 * bay, (t - d) * fh, trim);
}

// Four walls round a rectangle. faces lists quarter turns: 0 front, 1 right, 2 back, 3 left.
export function mass(h, x, z, w, d, o) {
  for (const turn of o.faces || [0, 1, 2, 3]) {
    const across = turn % 2 ? d : w,
      out = (turn % 2 ? w : d) / 2;
    const dx = turn === 1 ? out : turn === 3 ? -out : 0,
      dz = turn === 0 ? out : turn === 2 ? -out : 0;
    const front = turn === 0,
      side = seen(h.m, turn);
    if (side) courses(shift(h, x + dx, z + dz, turn), across, o.y, o.fh, o.n || 1, { trim: o.trim || h.c.trim });
    wall(shift(h, x + dx, z + dz, turn), {
      ...o,
      w: across,
      turn,
      num: front ? o.num : (turn === 2 && o.rear) || o.sides || 0,
      layer: front ? o.layer : (o.sideLayer ?? o.layer),
      trim: front || side ? o.trim : null,
      skip: o.skip && ((i, j, u) => o.skip(turn, i, j, u)),
      paint: front ? o.paint : o.side || o.paint,
      upper: front ? o.upper || o.paint : o.sideUpper || o.side || o.upper || o.paint,
    });
  }
}

export function skirt(h, x, z, w, d, y, paint = foundation) {
  h.b?.box(x, -0.22, z, w, y + 0.22, d, paint, 'flrb');
}

// A roof leaning on the wall at `back`. An end is 'hip', 'wrap' (hipped, then
// carried back along the side of the house to z = side) or cut square.
export function leanTo(h, x, back, front, w, y, rise, { left = 'hip', right = 'hip', side = back, over = 0.24 } = {}) {
  const { b, c } = h;
  if (!b) return;
  const e = front + over,
    run = e - back,
    len = Math.hypot(run, rise),
    top = y + rise;
  const reach = kind => (kind === 'hip' || kind === 'wrap' ? over : 0);
  const l = x - w / 2 - reach(left),
    r = x + w / 2 + reach(right);
  const a = reach(left) ? l + run : l,
    d = reach(right) ? r - run : r;
  b.poly([[l, y, e], [r, y, e], [d, top, back], [a, top, back]], [0, run / len, rise / len], c.roof, [
    [l, 0],
    [r, 0],
    [d, len],
    [a, len],
  ]);
  for (const [s, end, inner, kind] of [
    [-1, l, a, left],
    [1, r, d, right],
  ]) {
    if (kind === 'hip' || kind === 'wrap') {
      const tail = kind === 'wrap' ? side : back;
      const points = [[end, y, e], [end, y, tail], [inner, top, tail]],
        uv = [
          [e, 0],
          [tail, 0],
          [tail, len],
        ];
      if (tail < back) {
        points.push([inner, top, back]);
        uv.push([back, len]);
      }
      b.poly(points, [(s * rise) / len, run / len, 0], c.roof, uv);
      if (tail < back) b.box(end - s * run * 0.5, y - 0.16, (back + tail) / 2, run, 0.17, back - tail, c.trim, s < 0 ? 'lbu' : 'rbu');
    } else if (kind === 'wall') {
      b.at(end, 0, s > 0 ? 1 : 3).poly([[-s * back, y, 0], [-s * e, y, 0], [-s * back, top, 0]], [0, 0, 1], c.gable);
    }
  }
  b.box((l + r) / 2, y - 0.16, (back + e) / 2, r - l, 0.17, run, c.trim, 'flru');
}

// Posts for a porch. The shell keeps a plain shaft at the right thickness.
export function posts(h, list, y, head, style = 'square') {
  const { b, g, c, light } = h;
  for (const [x, z] of list) {
    const tall = head - y;
    if (style === 'pier') {
      b?.box(x, y - 0.3, z, 0.52, 1.24, 0.52, c.red, 'flrtb');
      b?.box(x, y + 0.94, z, 0.28, tall - 1.04, 0.28, c.trim, 'flrb');
      g?.box(x, y + 0.92, z, 0.62, 0.1, 0.62, flags);
      continue;
    }
    // The modelled post is turned thinner than the plain shaft that stands for it at a distance.
    const width = style === 'turned' ? (light ? 0.125 : 0.064) : 0.2;
    b?.box(x, y, z, width, tall - 0.08, width, c.trim, 'flrb');
    if (!g) continue;
    if (style === 'turned' && !light) {
      part(g, 'turned', x, y, z, { trim: c.trim }, { h: tall });
      continue;
    }
    if (style === 'turned') g.box(x, y, z, 0.19, 0.2, 0.19, c.trim, 'flrt');
    else g.box(x, y, z, 0.28, 0.14, 0.28, c.trim, 'flrt');
    g.box(x, head - 0.3, z, width + 0.09, 0.14, width + 0.09, c.trim, 'flru');
  }
}

// Sawn brackets in the corner between a post and the beam.
export function bracket(g, x, y, z, s, r, paint) {
  const points = [[x, y, z]];
  for (let i = 0; i <= 3; i++) {
    const a = (i * Math.PI) / 6;
    points.push([x + s * r * (1 - Math.sin(a)), y - r * (1 - Math.cos(a)), z]);
  }
  g.poly(points, [0, 0, 1], paint);
}

// A frieze of spindles under the porch roof, with a bracket at each post.
export function lace(h, x0, x1, y, z) {
  const { g, c, light } = h;
  if (!g) return;
  const w = x1 - x0;
  for (const s of [-1, 1])
    if (light) bracket(g, s < 0 ? x0 + 0.07 : x1 - 0.07, y - 0.1, z, s < 0 ? 1 : -1, 0.42, c.trim);
    else part(g, 'scroll', s < 0 ? x0 + 0.04 : x1 - 0.04, y - 0.3, z - 0.04, { trim: c.trim }, { sx: -s });
  if (light) return;
  g.box((x0 + x1) / 2, y - 0.31, z, w, 0.045, 0.05, c.trim, 'fu');
  const n = Math.max(2, Math.round(w / 0.24)),
    close = g.fine;
  for (let i = 0; i < n; i++) close.panel(x0 + ((i + 0.5) * w) / n, y - 0.27, z, 0.05, 0.27, c.trim);
}

export function rail(h, x0, x1, y, z, paint = h.c.trim) {
  const { g, light } = h,
    w = x1 - x0;
  if (!g || w < 0.35) return;
  g.box((x0 + x1) / 2, y + 0.84, z, w, 0.075, 0.1, paint, 'ftb');
  if (light) return;
  g.box((x0 + x1) / 2, y + 0.13, z, w, 0.06, 0.07, paint, 'ft');
  const n = Math.max(2, Math.round(w / 0.17)),
    close = g.fine;
  for (let i = 0; i < n; i++) close.panel(x0 + ((i + 0.5) * w) / n, y + 0.19, z, 0.042, 0.65, paint);
}

// A flat roof behind a parapet. The band outside is part of the wall below it.
export function parapet(h, x, z, w, d, y, tall, paint, coping = chalk, lip = 0.05) {
  const { b } = h;
  if (!b) return;
  b.box(x, y, z, w, tall, d, paint, 'flrb');
  b.floor(x, y + 0.1, z, w - 0.3, d - 0.3, tar);
  const t = 0.26;
  for (const s of [-1, 1]) {
    const front = b.at(x, z + s * (d / 2 - t / 2)),
      side = b.at(x + s * (w / 2 - t / 2), z);
    front.box(0, y + tall, 0, w + 2 * lip, 0.09, t + 2 * lip, coping, 'flrtbu');
    side.box(0, y + tall, 0, t + 2 * lip, 0.09, d + 2 * lip, coping, 'lrt');
    front.poly([[-w / 2, y, (-s * t) / 2], [w / 2, y, (-s * t) / 2], [w / 2, y + tall, (-s * t) / 2], [-w / 2, y + tall, (-s * t) / 2]], [0, 0, -s], dim(paint, 0.8));
    side.poly([[(-s * t) / 2, y, -d / 2], [(-s * t) / 2, y, d / 2], [(-s * t) / 2, y + tall, d / 2], [(-s * t) / 2, y + tall, -d / 2]], [-s, 0, 0], dim(paint, 0.8));
  }
}

export function chimney(h, x, z, y, top, w = 0.78, d = 1.05, pots = 1) {
  const { b, g, c, light } = h;
  b?.box(x, y, z, w, top - y, d, c.red, 'flrtb');
  if (g && !light) {
    const paints = { brick: c.red, stone: flags, clay: terracotta, dark: shade };
    part(g, 'stack', x, top, z, paints, { w, d });
    for (let i = 0; i < pots; i++) part(g, 'pot', x + (w > d ? i - (pots - 1) / 2 : 0) * 0.36, top + 0.08, z + (w > d ? 0 : i - (pots - 1) / 2) * 0.36, paints);
  }
  b?.box(x, top - 0.2, z, w + 0.15, 0.13, d + 0.15, c.red, 'flrtbu'); // inside the modelled courses
}

// Doors roll up into the wall, so the leaf sits behind a thin frame.
export function garageDoor(h, x, y, w, tall, paint, frame = h.c.trim) {
  const { b, g, light } = h;
  b?.panel(x, y, 0.02, w, tall, paint, 0, 0, Math.round(w / 0.61) * 0.61, 4 * 0.56);
  if (!g) return;
  g.box(x, y + tall, 0.05, w + 0.3, 0.16, 0.13, frame, 'flrtu');
  for (const s of [-1, 1]) g.box(x + s * (w / 2 + 0.075), y, 0.045, 0.15, tall, 0.11, frame, 'flr');
  if (!light) g.panel(x, y + 0.42, 0.032, 0.34, 0.07, iron);
}
export const garageLeaf = c => finish(c, PBR.PLAIN, -22);

export function vent(h, x, y, z, w, tall) {
  const { g, c } = h;
  if (!g) return;
  g.panel(x, y - 0.05, z + 0.012, w + 0.14, tall + 0.1, c.trim);
  g.panel(x, y, z + 0.022, w, tall, c.shut || shade);
}
