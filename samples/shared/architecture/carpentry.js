// Roofs with open eaves, grouped windows and the porches of the bungalow years. h carries the two builders (b the
// shell in the low tile, g the near detail, either can be null), the lot m, its colours c and the phone flag.
import { FACADE, PBR } from '@vibe/engine/world';
import { finish, dim, flags } from './masonry.js';
import { sash } from './openings.js';
import { part } from './parts.js';
import { shift, rail } from './walls.js';

const under = 0.14; // a roof's thickness at its edge
const crop = 0.1; // of the drawn bay, so that the sashes of a group stand 13 cm apart
const glass = 0.68 / (1 - 2 * crop); // the width of the opening in such a bay
export const stone = [finish(0xb4ada1, PBR.CONCRETE_PANEL), finish(0xa39d95, PBR.CONCRETE_PANEL), finish(0xc3b59c, PBR.CONCRETE_PANEL)];

/**
 * A gabled roof with its ridge along z, its street gable at z1. span: between the walls it stands on, over: the eaves,
 * rake: how far it passes the gables. The eaves fall below the wall's top as they do in life. clip: the share of the
 * street gable that is cut back to a small hip. Closed under the overhang, open where the walls are.
 * detail: { tails, braces } from the street gable back.
 */
export function gable(h, { x = 0, z0, z1, span, y, rise, over = 0.6, rake = 0.55, back = 0.3, clip = 0, face, rear = true, tails = 0, braces = false }) {
  const { b, g, c, light } = h,
    s = rise / (span / 2),
    a = span / 2 + over,
    low = y - over * s,
    top = y + rise,
    f = z1 + rake,
    e = z0 - back,
    hyp = Math.hypot(1, s),
    slope = Math.hypot(a, top - low);
  const ac = a * clip,
    yc = top - ac * s,
    run = ac * 0.9;
  if (b) {
    const q = b.at(x, 0),
      dark = dim(c.trim, 0.6);
    for (const k of [-1, 1]) {
      const n = [(k * s) / hyp, 1 / hyp, 0],
        plane = [[k * a, low, f], [k * a, low, e], [0, top, e], [0, top, f - run]],
        uv = [[f, 0], [e, 0], [e, slope], [f - run, slope]];
      if (clip) plane.push([k * ac, yc, f]), uv.push([f, slope * (1 - clip)]);
      q.poly(plane, n, c.roof, uv);
      // The boards under the eaves and under both rakes; the phone has the eaves only.
      const m = [(-k * s) / hyp, -1 / hyp, 0],
        w = span / 2;
      q.poly([[k * w, y - under, f], [k * a, low - under, f], [k * a, low - under, e], [k * w, y - under, e]], m, dark);
      if (!light) q.poly([[k * ac, yc - under, f], [k * w, y - under, f], [k * w, y - under, z1], [k * ac, yc - under, z1]], m, dark);
      q.at(k * a, 0, k > 0 ? 1 : 3).poly([[-f * k, low - under, 0], [-e * k, low - under, 0], [-e * k, low + 0.01, 0], [-f * k, low + 0.01, 0]], [0, 0, 1], c.trim);
      for (const [v, dir] of rear && !light ? [[f, 1], [e, -1]] : [[f, 1]]) {
        const u0 = dir > 0 ? ac : 0,
          t = dir > 0 ? yc : top;
        q.poly([[k * u0, t + 0.01, v], [k * a, low + 0.01, v], [k * a, low - under - 0.04, v], [k * u0, t - under - 0.05, v]], [0, 0, dir], c.trim);
      }
    }
    if (clip) {
      const m = Math.hypot(run, top - yc);
      q.poly([[-ac, yc, f], [ac, yc, f], [0, top, f - run]], [0, run / m, (top - yc) / m], c.roof, [[-ac, 0], [ac, 0], [0, m]]);
      q.panel(0, yc - under - 0.05, f + 0.005, 2 * ac, under + 0.06, c.trim);
      q.poly([[-ac, yc - under, f], [ac, yc - under, f], [ac, yc - under, z1], [-ac, yc - under, z1]], [0, -1, 0], dark);
    }
    const w = span / 2,
      tip = clip ? [[Math.min(w, ac), Math.min(top, yc), z1], [-Math.min(w, ac), Math.min(top, yc), z1]] : [[0, top - 0.03, z1]];
    q.poly([[-w, y, z1], [w, y, z1], ...tip], [0, 0, 1], face || c.gable);
    if (rear) q.poly([[-w, y, z0], [w, y, z0], [0, top - 0.03, z0]], [0, 0, -1], face || c.gable);
    if (!light) q.floor(0, top + 0.012, (f - run + e) / 2, 0.2, f - run - e, dim(c.roof, 0.67));
  }
  if (!g || light) return;
  const w = span / 2,
    paints = { trim: c.trim };
  if (tails)
    for (const k of [-1, 1]) {
      const eave = g.at(x + k * w, 0, k > 0 ? 1 : 3),
        n = Math.floor(Math.min(tails, z1 - z0) / 0.62);
      for (let i = 0; i < n; i++) part(eave, 'tail', -k * (z1 - 0.2 - i * 0.62), y - under - 0.01, 0, paints, { sz: over / 0.5, lean: s });
    }
  if (braces) {
    const at = span > 6.5 ? [0, 0.5, 0.94] : [0, 0.9];
    for (const t of at)
      for (const k of t ? [-1, 1] : [1]) {
        if (!t && clip) continue;
        part(g, 'brace', x + k * t * w, y + rise * (1 - t) - under - 0.02 - (t ? 0 : 0.07), z1, paints, { sz: rake / 0.66, sy: 0.92 });
      }
  }
}

/** The same roof with its ridge along x, over a body from z0 to z1. Its long eave faces the street. */
export function sideGable(h, { x = 0, w, z0, z1, y, rise, over = 0.6, rake = 0.5, tails = false, braces = false, face }) {
  const mid = (z0 + z1) / 2,
    half = w / 2;
  // Turned a quarter: the frame's z runs to the right along the street, so both gables are ends of it.
  const q = shift(h, x, mid, 1);
  gable(q, { z0: -half, z1: half, span: z1 - z0, y, rise, over, rake, back: rake, face, braces });
  if (braces) {
    const l = shift(h, x, mid, 3);
    if (l.g && !h.light) for (const t of [0, 0.94, -0.94]) part(l.g, 'brace', (t * (z1 - z0)) / 2, y + rise * (1 - Math.abs(t)) - under - (t ? 0.02 : 0.09), half, { trim: h.c.trim }, { sz: rake / 0.66, sy: 0.92 });
  }
  if (tails && h.g && !h.light) {
    const s = rise / ((z1 - z0) / 2),
      n = Math.floor((w + rake) / 0.62);
    for (let i = 0; i < n; i++) part(h.g, 'tail', x + (i - (n - 1) / 2) * 0.62, y - under - 0.01, z1, { trim: h.c.trim }, { sz: over / 0.5, lean: s });
  }
}

/**
 * A storey of wall from x0 to x1 at the frame's z = 0, solid but for its groups of windows and its doors.
 * h.away: a side or the back, without casings. holes: { x, n: sashes side by side, u: width of one with its share of the frame, door }. Upper sashes have their small panes near the street.
 */
export function front(h, x0, x1, y, fh, paint, holes, { row = 0, lights = 3, leaded = false, layer = FACADE.PUNCHED } = {}) {
  const { b, g, c, light } = h,
    list = holes.map(o => ({ u: 0.9, n: 1, ...o })).sort((p, q) => p.x - q.x);
  let from = x0;
  // On the phone a wall away from the street (h.away) is one run of equal bays.
  if (light && h.away) {
    const n = Math.max(1, list.length);
    for (let i = 0; i < n; i++) {
      const w = (x1 - x0) / n;
      if (list.length) b?.window(x0 + (i + 0.5) * w, y, 0, w, fh, paint, i + 9, row, FACADE.SMALL);
      else b?.panel((x0 + x1) / 2, y, 0, w, fh, paint);
    }
    return;
  }
  const fill = to => {
    if (to > from + 0.01) b?.panel((from + to) / 2, y, 0, to - from, fh, paint);
  };
  for (const o of list) {
    const w = o.door ? 1.25 : o.n * o.u,
      l = o.x - w / 2;
    fill(l);
    from = l + w;
    if (o.door) {
      b?.panel(o.x, y, 0, w, fh, dim(paint, 0.85));
      b?.panel(o.x, y, 0.018, 1.1, 2.24, c.leaf, 0, 0, 1, 1);
      continue;
    }
    for (let i = 0; i < o.n; i++) b?.window(l + (i + 0.5) * o.u, y, 0, o.u, fh, paint, i + Math.round(o.x) + 9, row, layer, 0, crop);
    if (!g) continue;
    const open = w - (1 - glass) * o.u,
      foot = y + 0.22 * fh,
      tall = 0.62 * fh;
    sash(g, o.x, foot, 0, open, tall, c.trim, null, false, light);
    for (let i = 1; i < o.n; i++) g.panel(l + i * o.u, foot, 0.05, (1 - glass) * o.u, tall, c.trim);
    if (light) continue;
    const near = g.fine;
    near.panel(o.x, foot + tall * 0.5, 0.03, open, 0.055, c.trim);
    for (let i = 0; i < o.n; i++) {
        const e = l + (i + 0.5) * o.u;
        for (let k = 1; k < lights; k++) near.panel(e + (k / lights - 0.5) * glass * o.u, foot + (leaded ? 0 : tall * 0.53), 0.024, 0.032, tall * (leaded ? 1 : 0.47), c.trim);
    }
    if (leaded) for (const t of [0.25, 0.75]) near.panel(o.x, foot + tall * t, 0.024, open, 0.032, c.trim);
  }
  fill(x1);
}

/** Windows or a louvre in a gable on the wall at z, off metres beside its ridge: as many as the slopes leave room for. */
export function attic(h, x, y, z, span, rise, seed, { off = 0, clip = 0, row = 2 } = {}) {
  const { b, g, c, light } = h,
    lift = 0.3,
    // The height under the slope at a distance from the ridge, and the width free at a height.
    room = tall => Math.min((span / 2) * (1 - (lift + tall + 0.25) / rise) - Math.abs(off), lift + tall + 0.3 > rise * (1 - clip) ? 0 : 9) * 2;
  let tall = Math.min(0.95, rise * 0.45),
    n = 0;
  for (const most = seed & 1 ? 3 : 2; !n && tall > 0.55; tall -= 0.12) n = Math.min(most, Math.floor(room(tall) / 0.68));
  tall += 0.12;
  x += off;
  if (n < 1) {
    if (g && rise > 0.95 && !off) {
      g.panel(x, y + 0.16, z + 0.014, 0.86, 0.46, c.trim);
      g.panel(x, y + 0.22, z + 0.024, 0.72, 0.34, c.shut);
    }
    return;
  }
  const w = 0.68 * n,
    fh = tall / 0.62,
    foot = y + lift;
  for (let i = 0; i < n; i++) b?.window(x - w / 2 + (i + 0.5) * 0.68, foot - 0.12 * fh, z + 0.012, 0.68, fh * 0.9, c.gable, i + 3, row, FACADE.PUNCHED, 0, crop);
  if (!g) return;
  sash(g, x, foot + 0.08 * fh, z + 0.012, w - 0.1, tall * 0.9, c.trim, null, false, light);
  for (let i = 1; i < n; i++) g.panel(x - w / 2 + i * 0.68, foot + 0.08 * fh, z + 0.062, 0.12, tall * 0.9, c.trim);
}

// Porch supports. The phone and the low tile keep plain shafts of the same thickness.
export const POSTS = ['battered', 'twin', 'column', 'box', 'tuscan'];
export function supports(h, list, y, head, style, brick = h.c.red) {
  const { b, g, c, light } = h,
    detail = g && !light,
    trim = { trim: c.trim, stone: flags };
  for (const [x, z] of list) {
    if (style === 'column') {
      b?.box(x, -0.1, z, 0.5, head + 0.02, 0.5, brick, 'flrb');
      if (g) for (const [v, t] of [[y + 0.82, 0.07], [head - 0.2, 0.12]]) g.box(x, v, z, 0.6, t, 0.6, v > 2 ? c.trim : flags, 'flrbtu');
      continue;
    }
    const pier = style === 'battered' || style === 'twin' ? 0.86 : style === 'box' ? 0.36 : 0;
    if (pier) {
      b?.box(x, -0.1, z, 0.54, y + pier + 0.1, 0.54, brick, 'flrb');
      if (detail) part(g, 'coping', x, y + pier, z, trim);
      if (!light) b?.box(x, y + pier - 0.01, z, 0.58, 0.07, 0.58, flags, 'flrt');
    }
    const foot = y + pier + (pier ? 0.07 : 0),
      tall = head - foot;
    // Where the near level has the modelled post, the shell keeps a thinner core inside it.
    const core = { battered: 0.24, twin: 0.12, box: 0.24, tuscan: 0.19 }[style];
    for (const u of style === 'twin' ? [-0.145, 0.145] : [0]) b?.box(x + u, foot, z, core, tall, core, c.trim, 'flrb');
    if (style === 'box') {
      if (g) for (const [v, t, w] of [[foot, 0.16, 0.34], [head - 0.34, 0.06, 0.32], [head - 0.13, 0.13, 0.36]]) g.fine.box(x, v, z, w, t, w, c.trim, 'flrbt');
    } else if (detail) part(g, style, x, foot, z, trim, { h: tall });
    else if (g) g.box(x, head - 0.2, z, 0.38, 0.2, 0.38, c.trim, 'flrbu');
  }
}

/** Between two supports: a rail, or a low wall in the porch's own masonry. */
export function parapetOrRail(h, l, r, y, z, walled, brick = h.c.red) {
  if (r - l < 0.4) return;
  if (!walled) return rail(h, l, r, y, z);
  h.b?.box((l + r) / 2, y - 0.02, z, r - l, 0.78, 0.24, brick, 'fb');
  h.b?.box((l + r) / 2, y + 0.76, z, r - l, 0.07, 0.34, flags, 'ftb');
}
