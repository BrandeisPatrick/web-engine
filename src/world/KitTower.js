// KitTower: the building kit on a glass tower and on the tall slots of an office front (Buildings.js calls these while it
// builds a near level; KitMix.js holds the choices). The glass is the engine's; the kit puts on it what stands proud:
//   kitTower   a design of curtain wall (caps, blades, I sections, sunshades, deep frames, square rods: KIT_MIX.curtain) on
//              every panel of the street walls: a piece a panel on the lowest TOWER_NEAR floors, over them one of two bays by four
//              floors; the lobby's posts, doors and column panels; blades before the louvred crown
//   kitBands   panels, flutes or ribs on the bands between ribbon windows
//   kitSlots   the spandrel at each slab of a tall slot (FACADE.VERTICAL) and the bars over it
// What nothing of the engine's stands behind gets a negative seed (it fades out at the kit's reach).
import { clamp } from './geom.js';
import { kitTint } from './BuildingKit.js';
import { KIT_MIX, khash, kitPick, mixList } from './KitMix.js';

const FADES = -0.5, TOWER_NEAR = 8;

/** A tower's curtain wall. segs: its outer walls ({ f, street, hidden, y0 }); o: { lobby, ring, crown } (massing's), frame. */
export function kitTower(B, ctx, segs, { lobby, ring, crown, frame }) {
  const K = ctx.kit, P = B.kit.pieces, { st, fh, flatTop, parapet, outer, seed } = ctx, n = outer.length;
  const pick = kitPick(mixList(KIT_MIX.curtain, 'any'), khash(seed, 540), K.city);
  const name = pick && `${pick}${st.glassVariant === 2 && P[`${pick}-deep`] ? '-deep' : ''}`, yc = crown ? flatTop - crown : flatTop + parapet;
  const gl = (f, s) => (B.groundAt ? Math.max(0, B.groundAt(f.ax + f.dx * s, f.az + f.dz * s) - ctx.base) : 0);
  const at = (f, s) => [f.ax + f.dx * s, f.az + f.dz * s];
  const put = (piece, f, s, w, y, h, e = 0, ky = 1) => { const m = P[piece].meta; B.kput(K, piece, f, s + w, y, e, w - m.W, h / ky - m.H, 1, ky, FADES, at(f, s + w / 2)); };
  let main = null; // the longest street wall: the way in
  for (const sg of segs) if (sg.street && !sg.hidden && (!main || sg.f.L > main.f.L)) main = sg;
  const foot = (f, y0, h, door) => { // the lobby's wall: bays, and the doors in the middle of the main one
    const m = P['lobby-bay'].meta, nb = Math.max(1, Math.round(f.L / 3)), H = clamp(h, m.Hr[0], m.Hr[1]), ky = h / H;
    const bw = lobby ? 3 : f.L / nb, end = (i) => (i >= nb ? f.L : i * bw); // on the shader's own 1.5 m grid, the last bay what is left
    const D = P['lobby-doors'].meta, i0 = door && nb >= 4 && 2 * bw >= D.Wr[0] ? Math.floor((nb - 2) / 2) : -9;
    for (let i = 0; i < nb; i++) {
      const s0 = end(i), s1 = end(i + 1), s2 = end(i + 2);
      if (Math.max(gl(f, s0), gl(f, s1)) > 0.3) continue;
      if (i === i0 && gl(f, s2) <= 0.3 && !(B.roadAt && B.roadAt(f.mx + f.ox * (D.out + 0.6), f.mz + f.oz * (D.out + 0.6)))) { put('lobby-doors', f, s0, s2 - s0, y0, h, 0, ky); i++; } else put('lobby-bay', f, s0, s1 - s0, y0, h, 0, ky);
    }
  };
  for (let i = 0; i < n; i++) if (lobby) { // (the ring's own order: segs leaves out what is too short)
    const f = frame(outer[i], outer[(i + 1) % n], true), sg = f && segs.find((q) => q.f.ax === f.ax && q.f.az === f.az), g = frame(ring[i], ring[(i + 1) % n], true);
    if (!sg || !sg.street || sg.hidden || !g || g.L < 3) continue;
    foot(g, 0, lobby, sg === main);
    const nc = Math.max(1, Math.round(f.L / 10)), c = P['lobby-column'].meta; // massing()'s columns
    for (let k = 0; k < nc; k++) { const s = k === 0 ? 0.45 : (k * f.L) / nc; B.kput(K, 'lobby-column', f, s, gl(f, s), 0.03, 0, clamp(lobby, c.Hr[0], c.Hr[1]) - c.H, 1, 1, FADES, at(f, s)); }
  }
  for (const sg of segs) {
    const f = sg.f;
    if (sg.hidden || f.L < 3) continue;
    if (crown) { // on every side: it is seen from afar
      const h = flatTop + parapet - yc, m = P['tower-crown'].meta, nb = Math.max(1, Math.round(f.L / m.W)), bw = f.L / nb;
      if (h >= m.Hr[0] && h <= m.Hr[1]) for (let i = 0; i < nb; i++) put('tower-crown', f, i * bw, bw, yc, h);
    }
    if (!name || !(sg.street || sg.side)) continue;
    const nb = Math.max(1, Math.round(f.L / st.bayW)), bw = f.L / nb, y0 = Math.max(sg.y0, lobby, gl(f, 0), gl(f, f.L)), last = Math.floor((Math.min(yc, flatTop) + 0.01) / fh);
    let k = Math.ceil((y0 - 0.01) / fh);
    if (!lobby && k === 0 && !st.store && sg.street) { foot(f, 0, fh, sg === main); k = 1; } else if (!lobby && k === 0) k = 1;
    if (k < last && k * fh - y0 > 0.8) for (let i = 0; i < nb; i++) put(name, f, i * bw, bw, y0, k * fh - y0, 0, (k * fh - y0) / fh); // what is left of a storey over the lobby
    for (; k < last;) {
      const up = k >= TOWER_NEAR && last - k >= 4;
      for (let i = 0; i < nb;) {
        const two = up && nb - i >= 2;
        if (two) put(`${name}-tall`, f, i * bw, 2 * bw, k * fh, 4 * fh);
        else for (let j = 0; j < (up ? 4 : 1); j++) put(name, f, i * bw, bw, (k + j) * fh, fh);
        i += two ? 2 : 1;
      }
      k += up ? 4 : 1;
    }
  }
}

/** The bands between ribbon windows, hh high from y0 + k * fh up, d out from wall f: the kit's face on each. */
export function kitBands(B, ctx, f, y0, hh, d, floors) {
  const K = ctx.kit, { fh, flatTop, st } = ctx, m = K.band && B.kit.pieces[K.band].meta;
  if (!m || hh < m.Hr[0] || hh > m.Hr[1]) return;
  const n = Math.max(1, Math.round(f.L / m.W)), w = f.L / n, wall = kitTint(st.tint);
  for (let k = 1; k < floors; k++) {
    const y = y0 + k * fh;
    if (y + hh > flatTop - 0.6) break;
    for (let i = 0; i < n; i++) B.kput(K, K.band, f, (i + 1) * w, y, d, w - m.W, hh - m.H, 1, 1, FADES, [f.ax + f.dx * (i + 0.5) * w, f.az + f.dz * (i + 0.5) * w], K.tB, 1, 1, K.tC, wall);
  }
}

/** The floors of a tall slot s0..s1 on wall f from y0 to y1: what crosses it at each slab. */
export function kitSlots(B, ctx, f, s0, s1, y0, y1) {
  const K = ctx.kit, { fh } = ctx, w = s1 - s0, name = K.slot, m = name && B.kit.pieces[name].meta;
  if (!m || w < m.Wr[0] || w > m.Wr[1] || fh < m.Hr[0] || fh > m.Hr[1]) return;
  const anc = [f.ax + f.dx * (s0 + s1) / 2, f.az + f.dz * (s0 + s1) / 2];
  for (let k = Math.ceil((y0 - 0.5) / fh); (k + 1) * fh <= y1 + 0.3; k++) B.kput(K, name, f, s1, k * fh, 0, w - m.W, fh - m.H, 1, 1, FADES, anc);
}
