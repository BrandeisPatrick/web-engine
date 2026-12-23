// The parts of a real house that stand out of its box (metro/architecture/homes.js addWings): the kitchen wing behind,
// a sun room at the side, a front room. They have the walls and the roof of the house and stay lower than it.
import { FACADE, PBR } from '@vibe/engine/world';
import { clamp } from './layout.js';
import { dim, finish } from './masonry.js';
import { shift } from './walls.js';
import { gable, front } from './carpentry.js';

export function ells(h, { floor = 0.5, fh = 2.9 }, storeys, paint) {
  const { m, c, g } = h;
  for (const { side, a, b: e, out } of m.wings || []) {
    const span = e - a,
      mid = (a + e) / 2,
      half = (side % 2 ? m.w : m.d) / 2,
      flip = side === 1 || side === 2;
    // The frame stands on the wall of the house and looks out along the wing.
    const x = side === 0 || side === 2 ? mid : side === 1 ? half : -half,
      z = side % 2 ? mid : side ? -half : half;
    const q = { ...shift(h, x, z, side), g: side ? null : shift(h, x, z).g };
    // A front room goes back through the porch to the wall behind it.
    const from = side ? 0 : -clamp(m.d * 0.28, 1.6, 2.8),
      long = out - from,
      tall = storeys > 1 && span * out > 20 && m.seed & (1 << (side + 14)) ? 2 : 1,
      flat = out < span * 0.5,
      rise = flat ? clamp(out * 0.3, 0.25, 1.1) : clamp((span / 2) * 0.52, 0.8, storeys > tall ? 2.6 : 2),
      top = floor + tall * fh - (storeys > tall ? 0.1 : flat ? rise + 0.1 : 0.06);
    q.b?.box(0, -0.2, (out + from) / 2, span + 0.08, floor + 0.2, long + 0.08, c.red, 'flrt');
    for (let j = 0; j < tall; j++) {
      const y = floor + j * fh,
        high = Math.min(fh, top - y),
        n = span > 3.4 ? 2 : 1;
      const holes = span < 1.7 ? [] : (span > 6.4 ? [-span / 4, span / 4] : [0]).map(x => ({ x, n, u: 0.88 }));
      front(shift(q, 0, out), -span / 2, span / 2, y, high, paint, holes, { row: j });
      for (const s of [-1, 1]) {
        const cheek = { ...shift(q, (s * span) / 2, (out + from) / 2, s > 0 ? 1 : 3), g: null, away: true };
        front(cheek, -long / 2, long / 2, y, high, paint, long > 2.4 ? [{ x: 0, n: long > 4.6 ? 2 : 1, u: 0.86 }] : [], { row: j + 1 });
      }
    }
    if (!flat) {
      // Its ridge runs on into the roof of a house of the same height, and ends at the wall of a higher one.
      gable(q, { z0: storeys > tall ? from : -rise * 2 - 0.4, z1: out, span, y: top, rise, over: 0.38, rake: 0.34, back: 0, rear: false, face: paint });
      continue;
    }
    const r = span / 2 + 0.25,
      lip = out + 0.38,
      s = rise / out,
      hyp = Math.hypot(1, s),
      low = top - 0.38 * s;
    q.b?.poly([[-r, low, lip], [r, low, lip], [r, top + rise, 0], [-r, top + rise, 0]], [0, 1 / hyp, s / hyp], c.roof, [[-r, 0], [r, 0], [r, lip * hyp], [-r, lip * hyp]]);
    q.b?.panel(0, low - 0.16, lip, 2 * r, 0.17, c.trim);
    q.b?.floor(0, low - 0.16, (out + lip) / 2, 2 * r, lip - out, dim(c.trim, 0.6), true);
    for (const k of [-1, 1]) shift(q, (k * span) / 2, 0, k > 0 ? 1 : 3).b?.poly(k > 0 ? [[-out, top, 0], [0, top, 0], [0, top + rise, 0]] : [[0, top, 0], [out, top, 0], [0, top + rise, 0]], [0, 0, 1], paint);
    if (from) q.b?.floor(0, top + rise, from / 2, span, -from, c.roof);
  }
}

const panels = finish(0xe9e4d8, PBR.PLAIN, -22);
/** A detached garage at the back of the lot: one gable, one or two doors, the boards of the house it belongs to. */
export const garage = {
  plan: m => ({ entry: 0, floor: 0.06, fh: 2.5, foot: m.d / 2 }),
  skin: (m, c) => (m.seed & 0x300 ? c.boards : c.red),
  draw(h, p) {
    const { b, m, c } = h,
      { w, d } = m,
      paint = garage.skin(m, c),
      n = w > 5 ? 2 : 1,
      ends = w <= d * 1.1;
    b?.box(0, -0.2, 0, w, p.fh + 0.2, d, paint, 'flrb');
    for (let i = 0; i < n; i++) b?.panel((i - (n - 1) / 2) * (w / n), 0.03, d / 2 + 0.02, Math.min(2.7, w / n - 0.4), 2.15, panels);
    if (w > 2.6) b?.at(w / 2, 0, 1).window(0, 0.3, 0.012, 1, 2.1, paint, 3, 1, FACADE.PUNCHED);
    const span = ends ? w : d,
      rise = clamp((span / 2) * 0.6, 0.9, 2.2),
      half = (ends ? d : w) / 2;
    gable({ ...(ends ? h : shift(h, 0, 0, 1)), g: null }, { z0: -half, z1: half, span, y: p.fh, rise, over: 0.3, rake: 0.25, back: 0.25, face: paint });
  },
};
