// KitDress: where the building kit's extra pieces go on a building near the car (Buildings.js calls these while it builds a
// near level; KitMix.js holds the choices, BuildingKit.js draws). What a building wears is chosen once (kitChoices: its
// window, shop fronts, cornice, what stands on its parapet ...), then each function places one kind of piece:
//   kitCornice   the cornice, by its kind: a classical one at the engine's height, a corbel table or a stepped band under the coping
//   kitCrown     a balustrade along the parapet, or a pediment, an arch or a stepped panel over the middle of the front
//   kitOriels    projecting bays, a storey at a time, on bays of the street front
//   kitFittings  what the services put on a wall: a fire connection and a camera by the entrance, meters, vents
//   kitPiers     pilasters (stone) or panelled brick piers with a foot and a cap in place of a front's plain piers
//   kitGalleries balconies per bay and floor in place of a flat block's full-length slabs
//   kitLived     chairs and plants on a balcony here and there
//   kitAlley     a duct, a ladder, condensers on a side wall that shows from the street
//   kitWindowDress  what hangs at a window: a panel under it, a curved balcony, a rail across a full-height one
//   kitForecourt the sidewalk at a door: planters, a board, a table and chairs, with colliders, off the road
//   kitScreen    the louvred screen round a roof's plant
// Everything is chosen by khash of the building's seed: no draws from its generators, so the rest of the building is
// built as it was. What nothing of the engine's stands behind gets a negative seed (it fades out at the kit's reach).
import { WIN_RECTS, FACADE } from './FacadeTextures.js';
import { clamp } from './geom.js';
import { lineBoxes } from './Cutting.js';
import { kitFit, kitTint, kitWindow, kitWinFits } from './BuildingKit.js';
import { KIT_MIX, SHOP_PAINT, khash, kitPick, kitWall, mixList } from './KitMix.js';

const FADES = -0.5; // a placement's seed where nothing of the engine's takes over
const bytes = (c, k = 1) => kitTint(c.map((v) => clamp(Math.round(v * k * 255), 0, 255)));
/** A shop's paint (0..1) as a tint; half of the metal fronts keep to the greys and blacks at the list's end. */
export const shopPaint = (h, metal) => bytes(metal && h < 0.5 ? SHOP_PAINT[SHOP_PAINT.length - 3 + Math.floor(h * 6)] : SHOP_PAINT[Math.floor((metal ? 2 * h - 1 : h) * (SHOP_PAINT.length - (metal ? 3 : 0)))]);

/** What this building wears (kitFor's context K gets these): B the BuildingBuilder, front its longest street wall or null. */
export function kitChoices(B, ctx, use, front) {
  const { st, seed, h, fh, floors, flatTop, parapet } = ctx, P = B.kit.pieces, city = B.style.kitMix || null;
  const wall = kitWall(st), age = st.prewar || st.cat === 'victorian' ? 'old' : 'new', L = front ? front.L : 0;
  const choose = (table, key, k, ok = null) => { const n = kitPick(mixList(KIT_MIX[table], key), khash(seed, 500 + k), city, ok); return n === 'none' ? null : n; };
  const bw = L >= 0.6 * st.bayW ? L / Math.max(1, Math.round(L / st.bayW)) : st.bayW, R = WIN_RECTS[st.win] || [[0, 1, 0, 1]];
  const ribbon = R[0][0] <= 0.001 && R[0][1] >= 0.999, w = ribbon ? Math.max(L - 0.5, 3) : (R[0][1] - R[0][0]) * bw, hh = (R[0][3] - R[0][2]) * fh;
  const gapX = ribbon ? Infinity : Math.min((R[0][0] + 1 - R[R.length - 1][1]) * bw, R[1] ? (R[1][0] - R[0][1]) * bw : Infinity), gapY = fh - hh;
  // a tall surround (a pediment, a sill on blocks) takes up to 0.4 m of the opening's height: the wall is cut lower for it
  const less = (n) => { const o = P[n] && P[n].over; return o && !ribbon ? clamp(o.top + o.bot + 0.03 - gapY, 0, 0.4) : 0; };
  const wins = ctx.house ? mixList(KIT_MIX.house, wall) : mixList(KIT_MIX.window[st.win], wall);
  const win = kitPick(wins, khash(seed, 500), city, (n) => kitWinFits(P[n], w, hh - less(n), gapX, gapY + less(n))) || kitWindow(st), cut = win ? less(win) : 0;
  const rows = new Set(); // the floors a string course runs at (Buildings.js's own rule): no panel across them
  if (st.courses > 0 && floors >= 3) { const every = st.courses >= 2 ? Math.max(3, Math.round(floors / 4)) : floors > 6 ? Math.round(floors / 2) : 99; for (let f = 1; f < floors - 1; f++) if (f === 1 || f % every === 0) rows.add(f); }
  const o = (win && P[win].over) || { x: 0, top: 0, bot: 0 }, under = gapY + cut - o.top - o.bot - 0.14; // the wall left between two windows
  const crown = parapet > 0 && L >= 9 && floors >= 2, top = crown && h > 11 ? choose('top', wall, 3) : null;
  return {
    age, wall, city, front, win, slot: st.win === FACADE.VERTICAL ? choose('slot', wall, 15) : null, band: st.win === FACADE.RIBBON ? choose('band', wall, 16) : null,
    plain: st.prewar && !ribbon && kitWinFits(P['win-double-hung'], w, hh, gapX, gapY) ? 'win-double-hung' : win, // a side wall's: no carving there
    cut, gapX, rows, over: o, headY: R[R.length - 1][3] * fh - cut,
    shop: choose('shop', age, 1) || 'aluminium', shops: mixList(KIT_MIX.shop, age),
    cornice: choose('cornice', wall, 2) || 'cornice-modern', course: choose('course', wall, 4) || 'string-course',
    top, crest: crown && !top && h <= 36 && st.cornice ? choose('crest', wall, 5) : null,
    bay: !st.bays && !st.fireEscape && !st.balconies && floors >= 3 && floors <= 6 && L >= 6 && !ribbon && st.cat === 'masonry' ? choose('bay', wall, 6) : null,
    panel: win && !ribbon && under >= 0.5 ? choose('panel', wall, 7, (n) => w >= P[n].meta.Wr[0] && w <= P[n].meta.Wr[1]) : null, under,
    curved: st.win === FACADE.CLASSIC && !st.fireEscape && o.bot < 0.3 ? choose('curved', wall, 8) : null,
    juliet: !st.balconies && /^win-(sliding-door|res-panel)$/.test(win || '') ? choose('juliet', wall, 9) : null,
    balcony: choose('balcony', wall, 10, (n) => !P[n].meta.Hr || (fh >= P[n].meta.Hr[0] && fh <= P[n].meta.Hr[1])) || 'balcony-rail',
    foot: use === 'shop' || use === 'garage' ? null : ((n) => (n === 'none' ? null : n))(kitPick(mixList(KIT_MIX.base[use], h >= 30 ? 'tall' : age), khash(seed, 514), city, (n) => n !== 'base-brick' || wall === 'brick')),
    pier: gapX >= 0.52 ? choose('pier', wall, 11, (n) => n === 'brick-pier' || gapX >= 0.6) : null, awning: choose('awning', age, 12) || 'awning-shed', tank: choose('tank', wall, 13) || 'tank',
  };
}

/** The cornice in the engine's place (y its bottom, p how far it stands out): each wall's anchor (kitRun). */
export function kitCornice(B, ctx, y, p) {
  const K = ctx.kit, { flatTop, parapet } = ctx, meta = (n) => B.kit.pieces[n].meta;
  let n = K.cornice;
  if (/corbel|deco/.test(n)) { // a flat band: under the coping, over the last windows' heads
    const m = meta(n), room = flatTop + parapet - 0.06 - (flatTop - (ctx.fh - K.headY) + K.over.top + 0.1), u = Math.min(1.15, room / m.H);
    if (u >= 0.7) return B.kitRun(ctx, n, flatTop + parapet - 0.06 - m.H * u, u, u, u);
    n = 'cornice-classic';
  }
  const m = meta(n), own = n === 'cornice-dentil' || /terracotta/.test(n);
  const u = own ? clamp((p / m.P) * (n === 'cornice-dentil' ? 1 : 1.5), 0.5, 1.5) : p / m.P;
  return B.kitRun(ctx, n, own ? y + 0.9 * p - m.H * u : y, u, u, u); // its top where the engine's is
}

/** On the parapet: a balustrade along every wall, or a centrepiece over the middle of the street front. */
export function kitCrown(B, ctx) {
  const K = ctx.kit, y = ctx.flatTop + ctx.parapet + 0.08;
  if (K.top) B.kitRun(ctx, K.top, y, 1, 1, 1, FADES);
  if (!K.crest) return;
  const f = K.front, m = B.kit.pieces[K.crest].meta, k = clamp((f.L * 0.36) / m.W, 0.72, 1.15);
  B.kput(K, K.crest, f, f.L / 2 + (m.W * k) / 2, y, 0, 0, 0, 1, k, FADES, [f.mx, f.mz], K.tB, k, 1);
}

/** Projecting bays on street wall f (nb bays bw wide): one in the middle of a narrow front, every other bay of a wide one. */
export function kitOriels(B, ctx, f, bw, nb) {
  const K = ctx.kit, { fh, floors, flatTop, h, seed } = ctx, P = B.kit.pieces, m = P[K.bay].meta, n = floors - 1;
  const R = WIN_RECTS[ctx.st.win], W = Math.min(m.W, bw + 2 * Math.min(R[0][0], 1 - R[R.length - 1][1]) * bw - 0.1), u = W / m.W;
  const y0 = fh + 0.2, y1 = flatTop - 0.75 - 0.9 * clamp(0.35 + h * 0.008, 0.4, 1.1), hh = (y1 - y0) / n;
  if (u < 0.72 || hh < m.Hr[0] || hh > m.Hr[1] || f.L < W + 1) return;
  const at = nb <= 3 ? [nb === 2 ? Math.floor(khash(seed, 520) * 2) : (nb - 1) / 2] : nb === 4 ? [0, 3] : [];
  if (nb > 4) for (let i = 1; i < nb && at.length < 6; i += 2) at.push(i);
  const cap = P['bay-window-cap'].meta;
  for (const i of at) {
    const c = (i + 0.5) * bw, s1 = c + W / 2, anc = [f.ax + f.dx * c, f.az + f.dz * c];
    if (s1 > f.L - 0.1 || s1 - W < 0.1) continue;
    for (let k = 0; k < n; k++) B.kput(K, K.bay, f, s1, y0 + k * hh, 0, 0, hh - m.H, 1, 1, FADES, anc, K.tB, u);
    B.kput(K, 'bay-window-cap', f, s1, y1, 0, 0, 0, 1, 0.7, FADES, anc, K.tB, W / cap.W, (m.out + 0.12) / cap.out);
  }
}

/**
 * Piers up the bay lines of f from y0 to y1, a storey at a time, on a foot, under a cap: fluted stone pilasters on every
 * second line, or panelled brick piers on every one. The plain piers they replace (every second line) hide by the anchor
 * returned (null: they stay).
 */
export function kitPiers(B, ctx, f, bw, nb, y0, y1) {
  const K = ctx.kit, P = B.kit.pieces, brick = K.pier === 'brick-pier', m = P[K.pier].meta, foot = P[brick ? 'brick-pier-foot' : 'pilaster-base'], cap = P[brick ? 'brick-pier-cap' : 'pilaster-capital'];
  const w = Math.min(brick ? 0.62 : 0.56, K.gapX - (brick ? 0.04 : 0.06)), H = y1 - y0 - 0.9, n = Math.max(1, Math.round(H / 3.6));
  if (nb < (brick ? 2 : 3) || H < 2 || H / n > m.Hr[1]) return null;
  const anc = [f.mx, f.mz], kb = w / m.W, hf = foot.meta.W / 2, hc = cap.meta.W / 2, tb = brick ? K.tC : K.tB;
  for (let k = brick ? 1 : 2; k < nb; k += brick ? 1 : 2) {
    const c = k * bw, sd = k % 2 ? FADES : 0.5; // nothing of the engine's behind the odd ones
    B.kput(K, brick ? 'brick-pier-foot' : 'pilaster-base', f, c + (brick ? 0 : hf * kb), y0, 0, 0, 0, 1, 1, sd, anc, tb, kb);
    for (let j = 0; j < n; j++) B.kput(K, K.pier, f, c + w / 2, y0 + 0.4 + (j * H) / n, 0, w - m.W, H / n - m.H, 1, 1, sd, anc, tb);
    B.kput(K, brick ? 'brick-pier-cap' : 'pilaster-capital', f, c + (brick ? 0 : hc * kb), y1 - 0.5, 0, 0, 0, 1, 1, sd, anc, tb, kb);
  }
  return anc;
}

/**
 * What a building's services put on wall f where no opening is: a fire department connection by the entrance of a tall
 * one, a camera over it, a flat block's meters on a wall without the entrance, a boiler's or a dryer's vent under a
 * window here and there. openings: the wall's own ([s0, s1, y0, y1]).
 */
export function kitFittings(B, ctx, f, openings, bw, nb, floors, gl) {
  const K = ctx.kit, { seed, fh, h } = ctx, D = K.door, wk = Math.floor(Math.abs(f.ax * 7 + f.az * 13)), front = D && D.ax === f.ax && D.az === f.az;
  const e = K.based.has(f.ax * 1e5 + f.az) ? 0.09 : 0; // proud of a ground floor's own stone
  // the free place for a width w between heights y0 and y1 nearest to s, with 0.12 m each side; null where there is none within 9 m
  const free = (s, w, y0, y1) => {
    const O = openings.filter((q) => q[2] < y1 && q[3] > y0).sort((p, q) => p[0] - q[0]);
    let best = null, a = 0.35;
    for (const q of [...O, [f.L - 0.35, f.L, 0, 0]]) {
      const lo = a + 0.12 + w / 2, hi = q[0] - 0.12 - w / 2, c = clamp(s, lo, hi);
      if (hi >= lo && Math.abs(c - s) < 9 && (best === null || Math.abs(c - s) < Math.abs(best - s))) best = c;
      a = Math.max(a, q[1]);
    }
    return best;
  };
  const put = (name, s, y, d = 0) => B.kput(K, name, f, s, y, d, 0, 0, 1, 1, FADES, [f.ax + f.dx * s, f.az + f.dz * s]);
  if (front && D.s !== undefined) {
    if (h >= 18 && K.foot !== 'base-planter') { const s = free(D.s + (khash(seed, 520) < 0.5 ? 3 : -3), 0.5, 0.5, 1.2); if (s !== null) put('standpipe', s, Math.max(0, gl(s)) + 0.85, e); }
    if (K.use !== 'res' && khash(seed, 521) < 0.5) { const s = free(D.s + D.w / 2 + 0.6, 0.2, 2.9, 3.3); if (s !== null && fh > 3.4) put('camera-dome', s, Math.max(0, gl(s)) + 3.1, e); }
  } else if (K.use === 'res' && h < 24 && !K.metered && K.foot !== 'base-planter' && khash(seed, 522) < 0.6) {
    const s = free(f.L * 0.7, 1.4, 0.4, 1.7); // its box starts 0.5 m over grade
    if (s !== null && Math.abs(gl(s)) < 0.3) { K.metered = true; put('meter-bank', s, gl(s), e); }
  }
  if (K.use === 'res' || K.age === 'old') for (let j = 1; j < floors; j++) for (let i = 0; i < nb; i++) {
    if (khash(seed, 7000 + wk * 3 + j * 131 + i) > 0.07) continue;
    const s = free(i * bw + 0.3, 0.4, j * fh + 0.2, j * fh + 0.7);
    if (s !== null && Math.abs(s - i * bw - 0.3) < bw) put('wall-vent', s + 0.2, j * fh + 0.3);
  }
}

/**
 * Balconies by bay and floor on street wall f, in one of four patterns (every bay, a chequer, stacks with a bay between,
 * pairs); the slabs they replace hide by the anchor returned.
 */
export function kitGalleries(B, ctx, f, bw, nb, y0) {
  const K = ctx.kit, { fh, flatTop, seed } = ctx, m = B.kit.pieces[K.balcony].meta, top = Math.min(ctx.floors, B.detailFloors);
  let pat = Math.floor(khash(seed, 521) * 4);
  if (pat === 3 && (2 * bw - 0.4 > m.Wr[1] || nb < 4)) pat = 0;
  const w = (pat === 3 ? 2 : 1) * bw - 0.4;
  if (w < m.Wr[0] || w > m.Wr[1]) return null;
  const anc = [f.mx, f.mz], dH = m.Hr ? clamp(fh - 0.05, m.Hr[0], m.Hr[1]) - m.H : 0;
  for (let k = 1; k < top; k++) {
    const y = k * fh;
    if (y < y0 + 2 || y > flatTop - 1) continue;
    for (let i = 0; i < nb; i += pat === 3 ? 2 : 1) {
      if ((pat === 1 && (i + k) % 2) || (pat === 2 && i % 3 === 2) || (pat === 3 && i + 2 > nb)) continue;
      B.kput(K, K.balcony, f, i * bw + 0.2 + w, y, 0, w - m.W, dH, 1, 1, 0.5, anc);
      kitLived(B, ctx, f, i * bw + 0.2 + w / 2, w, y, k * 131 + i);
    }
  }
  return anc;
}

/** What people keep on a balcony w wide, its middle at s, its floor at y (the lowest six): chairs and a table, or plants. */
export function kitLived(B, ctx, f, s, w, y, key) {
  const h = khash(ctx.seed, 9000 + key + Math.floor(Math.abs(f.ax * 7 + f.az * 13))), n = h < 0.24 ? 'balcony-set' : h < 0.5 ? 'balcony-green' : null;
  if (!n || w < 2.2 || y > 6 * ctx.fh + 0.1) return;
  B.kput(ctx.kit, n, f, s, y + 0.02, 0, 0, 0, 1, 1, FADES, [f.ax + f.dx * s, f.az + f.dz * s], bytes([[0.75, 0.74, 0.7], [0.2, 0.2, 0.21], [0.45, 0.3, 0.2], [0.35, 0.42, 0.38]][Math.floor(h * 97) % 4]));
}

/**
 * The services on a side wall f that shows down an alley (openings: its own): a kitchen's duct up the wall, a caged ladder, condensers on
 * brackets under windows. In the wall between two bays' windows, where it is wide enough.
 */
export function kitAlley(B, ctx, f, openings, bw, nb, top, gl) {
  const K = ctx.kit, { seed, fh, h } = ctx, wk = Math.floor(Math.abs(f.ax * 7 + f.az * 13)), P = B.kit.pieces;
  const at = (s) => [f.ax + f.dx * s, f.az + f.dz * s], put = (n, s, y, ky = 1, tB = K.tB) => B.kput(K, n, f, s, y, 0, 0, 0, 1, ky, FADES, at(s), tB);
  const free = (w, y0, y1, from) => { // the bay line nearest `from` with w clear from y0 to y1
    for (let i = 0; i <= nb; i++) for (const q of i ? [from + i, from - i] : [from]) {
      const s = q * bw;
      if (q > 0 && q < nb && openings.every((o) => o[1] < s - w / 2 || o[0] > s + w / 2 || o[3] < y0 || o[2] > y1)) return s;
    }
    return null;
  };
  const steel = kitTint([150, 154, 156]);
  if (h <= 40 && top > fh + 1.5 && (K.use === 'shop' || khash(seed, 570) < 0.3) && khash(seed, 571 + wk) < 0.6) {
    const s = free(0.66, fh, top, Math.max(1, Math.floor(khash(seed, 572) * nb)));
    if (s !== null) { const n = Math.max(1, Math.round(top - 0.4 - fh)), k = (top - 0.4 - fh) / n; for (let j = 0; j < n; j++) put('wall-duct', s, fh + j * k, k, steel); put('wall-duct-head', s, top - 0.4, 1, steel); openings.push([s - 0.4, s + 0.4, fh, top]); }
  } else if (K.use === 'industrial' || khash(seed, 573 + wk) < 0.25) {
    const s = free(0.8, 2.6, top, nb - 1), y0 = Math.max(0, gl(s || 0)) + 2.6;
    if (s !== null && top - y0 > 2) { const L = P['wall-ladder'].meta.L, n = Math.max(1, Math.round((top + ctx.parapet - y0) / L)), k = (top + ctx.parapet - y0) / (n * L); for (let j = 0; j < n; j++) put('wall-ladder', s, y0 + j * L * k, k); openings.push([s - 0.5, s + 0.5, y0, top]); }
  }
  if (h <= 40) for (let j = 1, m = Math.floor(top / fh); j < m; j++) for (let i = 1; i < nb; i++) {
    if (khash(seed, 9500 + wk * 3 + j * 131 + i) > 0.1) continue;
    const s = i * bw, y = j * fh + 0.5;
    if (openings.every((o) => o[1] < s - 0.5 || o[0] > s + 0.6 || o[3] < y - 0.35 || o[2] > y + 1)) put('wall-unit', s, y, 1, steel);
  }
}

/** At the kit's window in the opening s0..s1, y0..y1 of f: the panel under it, a curved balcony, a rail across it. */
export function kitWindowDress(B, ctx, f, s0, s1, y0, y1, bw, anc) {
  const K = ctx.kit, { fh } = ctx, P = B.kit.pieces, w = s1 - s0, row = Math.floor(y0 / fh + 0.01);
  if (K.panel && row >= 2 && !K.rows.has(row)) {
    const m = P[K.panel].meta, room = K.under, hp = clamp(room, m.Hr[0], m.Hr[1]);
    if (w >= m.Wr[0] && w <= m.Wr[1] && hp <= room + 0.06) B.kput(K, K.panel, f, s1, y0 - K.over.bot - 0.07 - (room + hp) / 2, 0, w - m.W, hp - m.H, 1, 1, FADES, anc);
  }
  if (K.curved && row >= 1 && (row === 1 || row === ctx.floors - 1)) {
    const m = P[K.curved].meta, e = Math.min(0.5, (bw - w) / 2 - 0.03), W = w + 2 * e;
    if (e > 0.2 && W >= m.Wr[0] && W <= m.Wr[1]) B.kput(K, K.curved, f, s1 + e, y0 - 0.03, 0, W - m.W, 0, 1, 1, FADES, anc);
  }
  if (K.juliet && row >= 1) {
    const m = P[K.juliet].meta;
    if (w >= m.Wr[0] && w <= m.Wr[1] + 0.05) B.kput(K, K.juliet, f, s1, y0, 0, w - m.W, 0, 1, 1, FADES, anc);
  }
}

/**
 * Colliders [minX, minY, maxX, maxY, minZ, maxZ (, nx, nz)] of a block on wall f from a to b along it and e0 to e1 out from
 * it: one box, or on a wall off the axes its front and sides (a small block keeps the one box). null where its front
 * stands on the road.
 */
export function kitBlock(B, f, a, b, e0, e1, y0, y1) {
  const P = (q, e) => [f.ax + f.dx * q + f.ox * e, f.az + f.dz * q + f.oz * e], C = [P(a, e0), P(b, e0), P(a, e1), P(b, e1)], y = () => [y0, y1];
  if (B.roadAt && (B.roadAt(...C[2]) || B.roadAt(...C[3]))) return null;
  if (Math.min(Math.abs(f.dx), Math.abs(f.dz)) <= 0.26 || Math.max(b - a, e1 - e0) < 0.8) return [[Math.min(...C.map((c) => c[0])), y0, Math.max(...C.map((c) => c[0])), y1, Math.min(...C.map((c) => c[1])), Math.max(...C.map((c) => c[1]))]];
  const boxes = [];
  lineBoxes(C[2], C[3], [f.ox, f.oz], y, boxes); lineBoxes(C[0], C[2], [-f.dx, -f.dz], y, boxes); lineBoxes(C[1], C[3], [f.dx, f.dz], y, boxes);
  return boxes;
}
/** A piece's `solids` ([x0, x1, z0, z1, height, ...] in its frame, put at s, y over the base): their colliders, or null on the road. */
export function kitSolids(B, ctx, f, solids, s, e, y) {
  const out = [];
  for (let i = 0; i < solids.length; i += 5) {
    const [x0, x1, z0, z1, h] = solids.slice(i, i + 5), q = kitBlock(B, f, s - x1, s - x0, e + z0, e + z1, ctx.base + y - 0.2, ctx.base + y + h);
    if (!q) return null;
    out.push(...q);
  }
  return out;
}
/** A free piece of the sidewalk's at s along f, e out: on level ground, a walking width (1.2 m) left before the road. */
function kitStand(B, ctx, f, name, s, e, tB) {
  const K = ctx.kit, m = B.kit.pieces[name].meta, x = f.ax + f.dx * s + f.ox * e, z = f.az + f.dz * s + f.oz * e, out = e + m.sz / 2 + 1.2;
  if (s < m.sx / 2 || s > f.L - m.sx / 2 || (B.roadAt && [-0.5, 0.5].some((q) => B.roadAt(f.ax + f.dx * (s + q * m.sx) + f.ox * out, f.az + f.dz * (s + q * m.sx) + f.oz * out)))) return;
  const g = B.groundAt ? B.groundAt(x, z) - ctx.base : 0, boxes = Math.abs(g) < 0.3 && kitSolids(B, ctx, f, m.solids, s, e, g);
  if (!boxes) return;
  K.plan.boxes.push(...boxes);
  B.kput(K, name, f, s, g, e, 0, 0, 1, 1, FADES, [x, z], tB);
}
/** What stands before bay i (centre c, its piece W wide): planters by the building's entrance, a shop's board, a cafe's table. */
export function kitForecourt(B, ctx, f, i, c, bw, W, { door, tenant, tB, steps }) {
  const h = khash(ctx.seed, 700 + i + Math.floor(Math.abs(f.ax * 5 + f.az * 11)));
  if (door) {
    if (!steps && /^(office|res)$/.test(ctx.kit.use) && h < 0.55) for (const q of [-1, 1]) kitStand(B, ctx, f, 'planter-box', c + q * (W / 2 + 0.05), 0.45, bytes([[0.08, 0.08, 0.085], [0.42, 0.24, 0.16], [0.42, 0.41, 0.39]][Math.floor(h * 5.4) % 3]));
  } else if (tenant && tenant.entry && tenant.trade !== 'closed') {
    if (h < 0.22) kitStand(B, ctx, f, 'a-board', c + (h < 0.11 ? -1 : 1) * (bw / 2 - 0.35), 0.75, bytes([0.4, 0.27, 0.17]));
    else if (h > 0.9) for (const q of [-1, 1]) kitStand(B, ctx, f, 'planter-box', c + q * (bw / 2 - 0.3), 0.42, tB);
  } else if (tenant && tenant.trade === 'cafe' && h < 0.8) kitStand(B, ctx, f, 'cafe-set', c, 0.95, tB);
}

/** The louvred screen round a roof's plant (w x d x sh at cx, cz on the roof y, turned ang): modules along its four sides. */
export function kitScreen(B, K, cx, cz, y, w, d, sh, ang, tint) {
  const ca = Math.cos(ang), sa = Math.sin(ang), id = B.kit.index['roof-plant-screen'], m = B.kit.pieces['roof-plant-screen'].meta;
  for (const [nx, nz, half, len] of [[0, 1, d / 2, w], [0, -1, d / 2, w], [1, 0, w / 2, d], [-1, 0, w / 2, d]]) {
    const ox = nx * ca - nz * sa, oz = nx * sa + nz * ca, n = Math.max(1, Math.round(len / m.L)), k = len / n; // the side's outward normal; X runs along (oz, -ox)
    for (let j = 0; j < n; j++) {
      const q = j * k - len / 2;
      K.plan.put(id, cx + ox * half + oz * q, y + K.base, cz + oz * half - ox * q, ox, oz, 0, 0, 1, sh / m.H, 0.5, cx, cz, K.tA, kitTint(tint), K.tC, k / m.L);
    }
  }
}

/** The stand-in stretch of a piece taller than a storey (a stoop to the parlour floor): the fit against two storeys. */
export const tallFit = (meta, bw, avail) => (meta.H > 4.8 && !meta.Hr ? kitFit(meta, meta.H, bw, avail) : null);
