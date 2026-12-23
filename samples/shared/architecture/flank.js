// What stands beside a house: the bay window on the side of a corner house towards its second street, and the planting
// along the walk before a lot that has no house (metro/architecture/homes.js).
import { PBR } from '@vibe/engine/world';
import { front } from './carpentry.js';
import { shift, leanTo, seen } from './walls.js';
import { shrub, fence, rubble, on } from './gardens.js';
import { chart } from './palettes.js';
import { hash } from './layout.js';
import { finish, dim, local } from './masonry.js';

/** A square bay of three sashes on the ground floor, x from the middle of the wall. h stands on that wall and looks out. */
export function bay(h, x, y, fh, paint) {
  const { m, c } = h,
    { turn, room } = m.flank,
    out = 0.68,
    w = 3;
  // It wants a yard before it, and no wing or chimney in its way.
  if (room < 2.2 || !seen(m, turn) || m.wings?.some(q => q.side === turn) || m.seed & 0x40000) return;
  const q = shift(h, x, out),
    tall = Math.min(fh, 2.75);
  q.b?.box(0, -0.2, -out / 2, w + 0.08, y + 0.2, out + 0.08, c.red, 'flr');
  front(q, -w / 2, w / 2, y, tall, paint, [{ x: 0, n: 3, u: 0.92 }]);
  for (const s of [-1, 1]) shift(q, (s * w) / 2, -out / 2, s > 0 ? 1 : 3).b?.panel(0, y, 0, out, tall, paint);
  leanTo(shift(h, x, 0), 0, 0, out, w, y + tall, 0.5);
}

const leaves = [0x56743a, 0x4c6a3b, 0x5d7a40].map(k => finish(k, PBR.PLAIN, -17));
/** The street side of a garden: a hedge, a picket fence or a granite wall with shrubs behind it, on the ground it crosses. */
export function hedgerow(m, base, near, fine, { lift, at }, offset, light) {
  const b = local(base, m, offset, lift),
    g = local(near, m, offset, lift),
    close = near && local(fine || near, m, offset, lift),
    { seed, w } = m,
    n = Math.max(1, Math.round(w / 3)) * 2, // two shrubs to a box: from afar the boxes are the hedge
    k = w / n;
  for (const q of [b, g, close]) if (q) q.land = at;
  if (g) g.close = fine || null;
  const { fence: pickets, granite = 0 } = chart(m),
    pick = (hash(seed, 61) & 255) / 256,
    kind = light || pick > pickets + 0.12 + granite ? 'hedge' : pick < pickets + 0.12 ? 'fence' : 'wall';
  const tall = kind === 'hedge' ? 1.05 + (seed & 3) * 0.12 : 0.62,
    back = kind === 'hedge' ? 0 : -0.95, // behind the fence or the wall
    paint = leaves[seed % 3];
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) * k - w / 2,
      y = on(b || g, u, back),
      v = hash(seed, i);
    if (i % 2) b?.up(on(b, u - k / 2, back)).box(u - k / 2, -0.4, back, 2 * k - (i === 1 || i === n - 1 ? 0.24 : 0), tall * 0.68 + 0.4, 0.5, dim(paint, 0.8 + (v & 7) * 0.03), i === 1 ? 'fltb' : i === n - 1 ? 'frtb' : 'ftb');
    if (close) shrub(close.up(y), u, back, k + 0.55, tall, v, kind !== 'hedge' && v % 3 === 0);
  }
  if (!g || light) return;
  const line = () => m.d / 2 + 0.45;
  if (kind === 'fence') fence(g, { ...m, w: w - 2.2 }, () => line() + 0.55, [], light);
  if (kind === 'wall') rubble(g, { ...m, w: w - 2.6 }, line, [], seed);
}
