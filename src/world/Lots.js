// Building lots as turned boxes, for a city's own infill and for the tools that bake it: whether two of them touch, which
// stand near a third, the outline of one with its wings, and the street beside a point. Pure numbers, no scene.
//   lot row: [x, z, w, d, angle] (metres, degrees; w runs along the angle)     box: { x, z, w, d, ax, az } (lotBox)
import { roadStyle } from './RoadNetwork.js';

const cell = 40;
const radians = Math.PI / 180;

// Half extent of b seen along an axis of a, for the separating axis test.
const reach = (b, dx, dz) => (Math.abs(b.ax * dx + b.az * dz) * b.w + Math.abs(b.ax * dz - b.az * dx) * b.d) / 2;
/** Whether two boxes come closer than gap (separating axes). */
export function lotsOverlap(a, b, gap = 0) {
  const x = b.x - a.x,
    z = b.z - a.z;
  for (const [p, q] of [
    [a, b],
    [b, a],
  ])
    for (const [dx, dz, half] of [
      [p.ax, p.az, p.w / 2],
      [-p.az, p.ax, p.d / 2],
    ])
      if (Math.abs(x * dx + z * dz) >= half + reach(q, dx, dz) + gap) return false;
  return true;
}
/** The box of a lot row. */
export const lotBox = ([x, z, w, d, angle]) => ({ x, z, w, d, ax: Math.cos(angle * radians), az: Math.sin(angle * radians) });

/** Boxes of any size filed under every cell they touch: near(box, gap) lists the others there that are not `gone`. */
export class LotIndex {
  constructor() {
    this.cells = new Map();
  }
  each(b, pad, put) {
    const r = Math.hypot(b.w, b.d) / 2 + pad;
    for (let i = Math.floor((b.x - r) / cell); i <= Math.floor((b.x + r) / cell); i++)
      for (let j = Math.floor((b.z - r) / cell); j <= Math.floor((b.z + r) / cell); j++) put(i * 65536 + j);
  }
  add(b) {
    this.each(b, 0, k => {
      const list = this.cells.get(k);
      if (list) list.push(b);
      else this.cells.set(k, [b]);
    });
    return b;
  }
  near(b, gap) {
    const out = [];
    this.each(b, gap, k => {
      const list = this.cells.get(k);
      if (list) for (const o of list) if (o !== b && !o.gone && lotsOverlap(b, o, gap) && !out.includes(o)) out.push(o);
    });
    return out;
  }
}

/** The four corners of a lot. */
export function lotOutline(x, z, w, d, angle, ox = 0, oz = 0) {
  const a = (angle * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a);
  const p = (u, v) => [x + u * c - v * s - ox, z + u * s + v * c - oz];
  return [p(-w / 2, -d / 2), p(w / 2, -d / 2), p(w / 2, d / 2), p(-w / 2, d / 2)];
}

/** A packed lot row counts in quarter metres. */
export const LOT_UNIT = 0.25;
/** Metres of a [x, z, w, d, angle] row. */
export const lotMetres = ([x, z, w, d, angle]) => [x * LOT_UNIT, z * LOT_UNIT, w * LOT_UNIT, d * LOT_UNIT, angle];

/** The outline of a box with its wings, in the winding of outline(). */
export function lotRing(row, wings, ox = 0, oz = 0) {
  const [x, z, w, d, angle] = lotMetres(row);
  if (!wings.length) return lotOutline(x, z, w, d, angle, ox, oz);
  const flat = [],
    put = (u, v) => {
      const last = flat[flat.length - 1];
      if (!last || Math.abs(last[0] - u) + Math.abs(last[1] - v) > 0.01) flat.push([u, v]);
    };
  // Along -v, up +u, back along +v and down -u, stepping out round each wing.
  for (const side of [2, 1, 0, 3]) {
    const back = side === 0 || side === 3,
      long = side % 2 ? d : w,
      at = [(t, o) => put(t, d + o), (t, o) => put(w + o, t), (t, o) => put(t, -o), (t, o) => put(-o, t)][side];
    const own = wings.filter(q => q[0] === side).sort((p, q) => (back ? q[1] - p[1] : p[1] - q[1]));
    at(back ? long : 0, 0);
    for (const [, p, q, out] of own) {
      const [a, b] = back ? [q, p] : [p, q];
      for (const [t, o] of [[a, 0], [a, out], [b, out], [b, 0]]) at(t * LOT_UNIT, o * LOT_UNIT);
    }
    at(back ? 0 : long, 0);
  }
  const [u, v] = flat[0],
    e = flat[flat.length - 1];
  if (Math.abs(e[0] - u) + Math.abs(e[1] - v) < 0.01) flat.pop();
  const a = (angle * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a);
  return flat.map(([p, q]) => [x + (p - w / 2) * c - (q - d / 2) * s - ox, z + (p - w / 2) * s + (q - d / 2) * c - oz]);
}

const tile = 72;
const bin = (x, z) => Math.floor(x / tile) * 65536 + Math.floor(z / tile);
/** The ways a house can face. */
export const faced = r => !r.b && !r.filler && /^(residential|unclassified|living_street|road|tertiary|secondary|primary|trunk)$/.test(r.c);
/** Their middles filed in 72 m squares: (x, z) -> the closest one, { s: { x, z, dx, dz, len, hw, walk }, px, pz, dist }, or undefined. */
export function facedStreets(roads) {
  const index = new Map();
  for (const r of roads) {
    if (!faced(r)) continue;
    const st = roadStyle(r);
    for (let i = 1; i < r.p.length; i++) {
      const [x, z] = r.p[i - 1],
        [u, v] = r.p[i];
      const len = Math.hypot(u - x, v - z);
      if (len < 0.25) continue;
      const s = { x, z, dx: (u - x) / len, dz: (v - z) / len, len, hw: st.hw, walk: st.sidewalk || 0 };
      for (let a = Math.floor(Math.min(x, u) / tile); a <= Math.floor(Math.max(x, u) / tile); a++)
        for (let b = Math.floor(Math.min(z, v) / tile); b <= Math.floor(Math.max(z, v) / tile); b++) {
          const key = a * 65536 + b;
          let slots = index.get(key);
          if (!slots) index.set(key, (slots = []));
          slots.push(s);
        }
    }
  }
  return (x, z) => {
    let closest,
      reach = tile * tile,
      px,
      pz;
    const key = bin(x, z);
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++) {
        const candidates = index.get(key + a * 65536 + b);
        if (!candidates) continue;
        for (const s of candidates) {
          const t = Math.max(0, Math.min(s.len, (x - s.x) * s.dx + (z - s.z) * s.dz));
          const u = s.x + t * s.dx,
            v = s.z + t * s.dz;
          const q = (x - u) ** 2 + (z - v) ** 2;
          if (q < reach) {
            reach = q;
            px = u;
            pz = v;
            closest = s;
          }
        }
      }
    return closest && { s: closest, px, pz, dist: Math.sqrt(reach) };
  };
}
