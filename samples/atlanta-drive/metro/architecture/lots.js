// The bake lines every residential street with houses eight to thirteen metres
// wide, which is right for a streetcar suburb and wrong for Buckhead or Sandy
// Springs. There, let a house take the open ground beside it, or the house next
// door, before the forms are chosen. Rows stay whole metres and degrees, as
// plots.js packs them, and a row is replaced, never changed in place.
import { hash } from '../../../shared/architecture/layout.js';
import { roadStyle } from '@vibe/engine/world';
import { streets, faced, faceHome } from './sites.js';
import { claims, draw } from './regions.js';
import { outline } from './plots.js';

const cell = 40;
const radians = Math.PI / 180;

// Half extents of b seen along an axis of a, for the separating axis test.
const reach = (b, dx, dz) => (Math.abs(b.ax * dx + b.az * dz) * b.w + Math.abs(b.ax * dz - b.az * dx) * b.d) / 2;
export function overlap(a, b, gap = 0) {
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
export const boxOf = ([x, z, w, d, angle]) => ({ x, z, w, d, ax: Math.cos(angle * radians), az: Math.sin(angle * radians) });

// Boxes of any size filed under every cell they touch.
export class BoxIndex {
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
      if (list) for (const o of list) if (o !== b && !o.gone && overlap(b, o, gap) && !out.includes(o)) out.push(o);
    });
    return out;
  }
}

// blocked: boxes of other things that a house must not grow into.
export function widenLots(map, delta, blocked = []) {
  const house = delta.types.indexOf('house');
  const lists = ['plots', 'infill'],
    index = new BoxIndex(),
    todo = [];
  for (const b of blocked) index.add({ ...b });
  for (const key of [...lists, 'edgeLots'])
    for (const [i, row] of (delta[key] || []).entries()) {
      const b = index.add(boxOf(row));
      b.house = row[6] === house;
      if (key === 'edgeLots' || !b.house) continue;
      const seed = hash(row[0], row[1]),
        region = draw(claims(b.x, b.z), hash(seed, 7));
      if (region.wide && (hash(seed, 19) & 1023) / 1024 < region.wide[0]) todo.push([key, i, b, region.wide, seed]);
    }
  if (!todo.length) return 0;
  // Every other way is an obstacle: service roads, ramps, freeways, bridges, paths.
  for (const r of map.roads) {
    if (faced(r)) continue;
    const d = 2 * roadStyle(r).hw;
    for (let i = 1; i < r.p.length; i++) {
      const [x, z] = r.p[i - 1],
        dx = r.p[i][0] - x,
        dz = r.p[i][1] - z,
        len = Math.hypot(dx, dz),
        n = Math.ceil(len / 60);
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n;
        index.add({ x: x + dx * t, z: z + dz * t, w: len / n, d, ax: dx / len, az: dz / len });
      }
    }
  }
  const nearest = streets(map.roads),
    water = (map.water || []).map(w => w.p || w).filter(p => p.length > 2).map(p => {
      const xs = p.map(q => q[0]),
        zs = p.map(q => q[1]);
      return { p, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
    });
  const wet = (x, z) => water.some(({ p, x0, x1, z0, z1 }) => {
    if (x < x0 || x > x1 || z < z0 || z > z1) return false;
    let inside = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++)
      if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) inside = !inside;
    return inside;
  });
  const changed = { plots: new Map(), infill: new Map() };
  let count = 0;
  for (const [key, i, b, [, least, most, deep], seed] of todo) {
    if (b.gone) continue;
    const row = delta[key][i],
      street = nearest(b.x, b.z);
    if (!street) continue;
    // The side along the street grows, and the back moves away from it.
    const m = { x: b.x, z: b.z, w: b.w, d: b.d, nx: -b.az, nz: b.ax };
    faceHome(m, street);
    const turned = Math.abs(m.nx * b.ax + m.nz * b.az) > 0.7;
    const goal = least + (hash(seed, 23) % (most - least + 1)),
      long = Math.max(m.d, Math.min(deep, m.d + 5));
    for (let w = goal; w > m.w + 1; w -= 2) {
      const next = place(w, long) || (long > m.d && place(w, m.d));
      if (!next) continue;
      const box = boxOf(next.row);
      box.house = false; // so that the next one cannot take it in
      b.gone = true;
      changed[key].set(i, next.row);
      if (next.eaten) next.eaten.gone = true;
      index.add(box);
      count++;
      break;
    }
    function place(w, d) {
      let best = null;
      // Centred first, then moved along the street either way.
      for (const u of [0, 1, -1, 2, -2]) {
        const slide = (u * (w - m.w)) / 4,
          back = (d - m.d) / 2;
        const x = Math.round(m.x + slide * m.nz - back * m.nx),
          z = Math.round(m.z - slide * m.nx - back * m.nz);
        const next = [x, z, turned ? d : w, turned ? w : d, row[4], Math.max(row[5], 9), row[6]].map(Math.round),
          test = boxOf(next);
        const hits = index.near(test, 2.4).filter(o => o !== b);
        if (hits.length > 1 || (hits.length && !hits[0].house)) continue;
        // The neighbour has to be mostly under the new house, or leave no hole.
        if (hits.length && (best || Math.hypot(hits[0].x - x, hits[0].z - z) > w * 0.72 + 2)) continue;
        if (!outline(...next.slice(0, 5)).every(([a, c]) => clear(a, c)) || !clear(x + (m.nx * d) / 2, z + (m.nz * d) / 2)) continue;
        if (!hits.length) return { row: next };
        best ||= { row: next, eaten: hits[0] };
      }
      return best;
    }
  }
  function clear(x, z) {
    const s = nearest(x, z);
    return (!s || s.dist > s.s.hw + s.s.walk + 1.6) && !wet(x, z);
  }
  // Neighbours that were taken in leave the lists.
  const gone = new Set();
  for (const list of index.cells.values()) for (const b of list) if (b.gone) gone.add(b.x * 65536 + b.z);
  for (const key of lists) {
    const out = [];
    for (const [i, row] of (delta[key] || []).entries()) {
      const next = changed[key].get(i);
      if (next) out.push(next);
      else if (!gone.has(row[0] * 65536 + row[1])) out.push(row);
    }
    delta[key] = out;
  }
  return count;
}
