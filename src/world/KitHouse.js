// KitHouse: the building kit on a house (Buildings.js: a small building under a pitched roof, style.massing). Its walls are cut
// as a block's, up to the eaves, and take the windows of KIT_MIX.house; here is the rest:
//   homePlan   before the walls: which bay of the front holds the door and which the garage, so no window is cut there
//   kitHome    after them: the door, a porch, a portico or steps, the garage door, gutters along the eaves, a vent in each
//              gable, dormers on the street side of the roof, a condenser by a side wall
// Chosen by khash of the building's seed: no draws from its generators.
import { clamp } from './geom.js';
import { khash } from './KitMix.js';

const FADES = -0.5;

/** The front (house()'s rule: the longest wall whose street is at its foot or 12 m out over a yard) and what its bays hold. */
export function homePlan(B, ctx, walls) {
  const { st, seed } = ctx, K = ctx.kit;
  let best = null, bk = -1;
  for (const f of walls) {
    const k = f.L < 5 ? -1 : B.facesStreet(f) || B.isStreet(f.mx + f.ox * 12, f.mz + f.oz * 12) ? 1 : 0;
    if (k > bk || (k === bk && k >= 0 && f.L > best.L)) { best = f; bk = k; }
  }
  if (bk < 1 || st.store) return null;
  const f = best, nb = Math.max(1, Math.round(f.L / st.bayW)), bw = f.L / nb, g = B.kit.pieces['house-garage'].meta;
  let lo = 0, hi = nb, garage = null;
  const n = Math.ceil((g.Wr[0] + 0.1) / bw), left = khash(seed, 560) < 0.5;
  if (K.age === 'new' || khash(seed, 561) < 0.25) if (nb - n >= 2 && khash(seed, 562) < 0.6 && n * bw <= g.Wr[1] + 0.8) {
    garage = left ? 0 : (nb - n) * bw;
    if (left) lo = n; else hi = nb - n;
  }
  const door = st.bays ? (left ? hi - 1 : lo) : clamp(lo + Math.floor((hi - lo - 1) / 2 + (khash(seed, 563) - 0.5) * 1.6 + 0.5), lo, hi - 1);
  return { f, ax: f.ax, az: f.az, bw, door, garage, n, has: (i) => i === door || (garage !== null && (left ? i < n : i >= nb - n)) };
}

/**
 * The house's pieces. o: { eave(f): the height of the roof's edge over wall f, or null on a gable; peaks: the walls' ends under
 * a ridge, [f, s, height over the eaves]; over: how far the eaves stand out; plane(f, s, d): the roof's height d metres in from
 * wall f; slope }.
 */
export function kitHome(B, ctx, segs, o) {
  const K = ctx.kit, H = K.home, P = B.kit.pieces, { seed, wallTop, base } = ctx, old = K.age === 'old';
  const at = (f, s, e = 0) => [f.ax + f.dx * s + f.ox * e, f.az + f.dz * s + f.oz * e], gl = (f, s, e = 1) => (B.groundAt ? B.groundAt(...at(f, s, e)) - base : 0);
  const put = (n, f, s, y, e = 0, dW = 0, dH = 0, ky = 1, kx = 1, kz = 1, sd = FADES) => B.kput(K, n, f, s, y, e, dW, dH, 1, ky, sd, at(f, s, 0), K.tB, kx, kz);
  if (H) {
    const { f, bw } = H, c = (H.door + 0.5) * bw, g = Math.max(0, gl(f, c, 2)), room = wallTop - 0.05 - g, D = P['house-door'].meta;
    const clear = (e) => !(B.roadAt && (B.roadAt(...at(f, c, e)) || B.roadAt(...at(f, c - 1.5, e)) || B.roadAt(...at(f, c + 1.5, e))));
    const W = Math.min(6.4, 2 * Math.min(c, f.L - c) - 0.1), q = khash(seed, 565);
    let deck = 0.18;
    const kinds = H.garage === null && !ctx.st.bays && clear(4.4) ? (old ? ['house-porch', 'atl-porch'] : ['atl-porch', 'house-porch']) : [];
    if (q > 0.62) kinds.reverse();
    const own = (n) => !(K.city && K.city[n] === 0); // a city's kitMix leaves one out at 0
    for (const n of [...(q < 0.8 ? kinds : []), 'house-portico', ...kinds].filter(own)) {
      const m = P[n].meta, w = clamp(W, m.Wr[0], m.Wr[1]), ky = Math.min(1, room / m.H);
      const mid = n === 'house-portico' ? clamp(c, w / 2 + 0.05, f.L - w / 2 - 0.05) : c; // over a door in an end bay it reaches in
      if ((mid === c && w > W + 0.12) || Math.abs(mid - c) > 0.45 || ky < 0.74 || !clear(m.out + 0.9)) continue;
      put(n, f, mid + w / 2, g, 0, w - m.W, 0, ky);
      deck = (n === 'house-portico' ? 0.55 : 0.7) * ky;
            break;
    }
    put('house-door', f, c + D.W / 2, g + deck, 0, 0, 0, Math.min(1, (room - deck) / D.H));
    if (H.garage !== null) {
      const m = P['house-garage'].meta, w = clamp(H.n * bw - 0.1, m.Wr[0], m.Wr[1]), s = H.garage + (H.n * bw + w) / 2;
      if (room / m.H > 0.8 && Math.abs(gl(f, s - w / 2)) < 0.5) put('house-garage', f, s, Math.max(0, gl(f, s - w / 2)), 0, w - m.W, 0, Math.min(1, room / m.H));
    }
  }
  let unit = false;
  for (const sg of segs) {
    const f = sg.f, y = sg.hidden ? null : o.eave(f);
    if (y !== null && f.L > 1.5) { // gutters along the eaves (open rafter tails under them on an old house)
      const L = f.L + 2 * o.over, n = Math.max(1, Math.round(L / 3)), k = L / n, raft = old && khash(seed, 566) < 0.5;
      for (let i = 0; i < n; i++) put('house-gutter', f, f.L + o.over - i * k, y - 0.01, o.over, 0, 0, 1, k);
      if (raft && o.over > 0.3) for (let i = 0, m = Math.max(1, Math.round(f.L)); i < m; i++) put('house-rafters', f, f.L - (i * f.L) / m, y - 0.17, 0, 0, 0, 1, f.L / m);
    }
    if (!unit && !sg.hidden && !sg.street && f.L > 4 && khash(seed, 567) < 0.7 && !(H && f === H.f)) {
      const s = f.L * 0.35, g = gl(f, s, 0.6);
      if (Math.abs(g) < 0.6 && !B.isStreet(...at(f, s, 1.5)) && !(B.heights && B.heights.top(...at(f, s, 1.4)) - base > 1.5)) { put('house-unit', f, s, g, 0, 0, 0, 1); unit = true; }
    }
  }
  const vent = khash(seed, 568) < 0.7 ? 'house-vent' : 'house-round';
  for (const [f, s, h] of o.peaks) if (h > 1.5) put(vent, f, s, wallTop + h * 0.34);
  if (H && o.slope > 0.5 && o.eave(H.f) !== null && o.rise > 2.3 && khash(seed, 569) < 0.45) { // dormers over the front's bays
    const f = H.f, k = clamp(o.rise / 4, 0.62, 0.95), n = f.L > 9 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const s = f.L * (n === 1 ? 0.5 : i ? 0.74 : 0.26), d = 0.75, y = o.plane(f, s, d);
      B.kput(K, 'house-dormer', f, s, y - 0.06, -(d + 1.3 * k), 0, 0, 1, k, FADES, at(f, s, -d), K.tB, k, k);
    }
  }
}
