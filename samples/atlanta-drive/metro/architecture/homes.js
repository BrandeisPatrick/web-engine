// The real houses of map/homes.json.gz (tools/atlanta-metro/homes.mjs): a box in quarter metres and the wings that stand
// out of it. Two kinds: `core`, houses of the downtown map that keep their own outline and get their shape from here, and
// `homes`, which take the place of the metro bake's lots inside `areas` and whose +v side is the front. Desktop only: the phone
// keeps the plain boxes.
// `areas` are boxes in metres on the ground: beyond TRUE the map draws its streets together (tools/atlanta-metro/
// terrain.mjs squeeze), and a house there keeps its size and stands where its street went, out to `reach` on the map.
import { LotIndex as BoxIndex, lotBox as boxOf, lotMetres as metres, lotRing as ringOf, LOT_UNIT as UNIT } from '@vibe/engine/world';

export { UNIT, metres, ringOf };
/** The form number of a garage behind the house. It has no plan of its own in plans.json. */
export const GARAGE = 31;
/** The record type of a lot without a house along a street: its hedge (sites.js hedge, shared/architecture/flank.js). */
export const GARDEN = 'garden';
/** The setback of a house that no street of the map passes: the low tile only, no garden. */
export const REMOTE = -1;

const TRUE = 4250;
const squeeze = r => (r <= TRUE ? r : TRUE + 0.38 * (r - TRUE) + 0.62 * 480 * (1 - Math.exp((TRUE - r) / 480)));
/** From metres on the ground, round the middle of the map, to the map. */
export function onMap(x, z) {
  const r = Math.hypot(x, z),
    k = r > TRUE ? squeeze(r) / r : 1;
  return [x * k, z * k];
}
/** And back. */
export function onGround(x, z) {
  const r = Math.hypot(x, z);
  if (r <= TRUE) return [x, z];
  let a = r,
    b = r * 2.7;
  for (let i = 0; i < 24; i++) {
    const m = (a + b) / 2;
    if (squeeze(m) < r) a = m;
    else b = m;
  }
  return [(x * a) / r, (z * a) / r];
}
export function charted({ areas, reach }, x, z) {
  if (Math.hypot(x, z) >= reach) return false;
  const [u, v] = onGround(x, z);
  return areas.some(([x0, z0, x1, z1]) => u >= x0 && u <= x1 && v >= z0 && v <= z1);
}

/** The house a row stands for before it is turned to its street: middle, size and the way its +v side looks. */
export function lotOf(row) {
  const [x, z, w, d, angle] = metres(row),
    a = (angle * Math.PI) / 180;
  return { x, z, w, d, nx: -Math.sin(a), nz: Math.cos(a) };
}

/**
 * Give the turned house m the wings of its row, seen from its front: [{ side: 0 front, 1 right, 2 back, 3 left, a, b, out }]
 * in metres, a and b from the middle of that wall towards the right (0, 2) or the front (1, 3).
 * A piece that stands out over most of the front is the porch or the front room itself: the house comes forward to it.
 */
export function addWings(m, row, wings) {
  const a = (row[4] * Math.PI) / 180,
    u = m.nx * Math.cos(a) + m.nz * Math.sin(a),
    v = m.nz * Math.cos(a) - m.nx * Math.sin(a),
    turn = Math.abs(v) > Math.abs(u) ? (v > 0 ? 0 : 2) : u > 0 ? 1 : 3;
  const list = wings.map(([side, p, q, out]) => {
    const to = (side - turn + 4) % 4,
      half = (row[side % 2 ? 3 : 2] * UNIT) / 2,
      flip = to % 2 ? turn > 1 : turn === 1 || turn === 2,
      l = p * UNIT - half,
      r = q * UNIT - half;
    return { side: to, a: flip ? -r : l, b: flip ? -l : r, out: out * UNIT };
  });
  let front = null;
  for (const q of list) if (!q.side && (!front || q.b - q.a > front.b - front.a)) front = q;
  if (front && front.b - front.a >= m.w * 0.5) {
    const o = front.out;
    m.d += o;
    m.x += (m.nx * o) / 2;
    m.z += (m.nz * o) / 2;
    for (const q of list) if (q.side % 2) (q.a -= o / 2), (q.b -= o / 2);
  }
  // Nothing may stand before the door, which is somewhere in the middle of the front.
  m.wings = list.filter(q => q.side || (front.b - front.a < m.w * 0.5 && (q.a > 1.2 || q.b < -1.2)));
}

// Boxes of a house and its wings, or of any other building.
function boxesOf(b) {
  const m = b.atl;
  if (!m || m.campus) {
    let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [x, z] of b.p) (x0 = Math.min(x0, x)), (x1 = Math.max(x1, x)), (z0 = Math.min(z0, z)), (z1 = Math.max(z1, z));
    return [{ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, ax: 1, az: 0 }];
  }
  const out = [strip(m, -m.w / 2, m.w / 2, -m.d / 2, m.d / 2)];
  for (const { side, a, b: e, out: o } of m.wings || []) {
    const s = side < 2 ? 1 : -1,
      from = ((side % 2 ? m.w : m.d) / 2) * s,
      [p, q] = s > 0 ? [from, from + o] : [from - o, from];
    out.push(side % 2 ? strip(m, p, q, a, e) : strip(m, a, e, p, q));
  }
  return out;
}
// A rectangle of the house's own frame on the map.
function strip(m, u0, u1, v0, v1) {
  const u = (u0 + u1) / 2,
    v = (v0 + v1) / 2;
  return { x: m.x + u * m.nz + v * m.nx, z: m.z - u * m.nx + v * m.nz, w: u1 - u0, d: v1 - v0, ax: m.nz, az: -m.nx };
}

// The doors of a garage look the way the house does.
function turnTo(g, { nx, nz }) {
  const c = g.nx * nx + g.nz * nz,
    s = g.nx * nz - g.nz * nx;
  if (Math.abs(s) > Math.abs(c)) {
    const k = Math.sign(s);
    [g.w, g.d] = [g.d, g.w];
    [g.nx, g.nz] = [-g.nz * k, g.nx * k];
  } else if (c < 0) (g.nx *= -1), (g.nz *= -1);
}

/**
 * Real houses stand closer than a drive is wide. m.tight says on which side (1 right, 2 left) the next house is in its way;
 * a house behind another has no walk to the street at all. m.drive is the way in from the street to the garage behind the
 * house, where there is one with room beside the house: { u, v }, its middle and its end. plan(m) is the house's plan and
 * paths(m, entry, foot, put, garage) its walks. The hedge of a garden gives way to a building, a walk or a drive.
 */
export function sideRoom(map, plan, paths) {
  const homes = map.buildings.filter(b => b.home && b.atl && b.atl.form !== GARAGE && b.atl.setback > 0.8);
  if (!homes.length) return;
  const tile = 64,
    key = (x, z) => (((x / tile + 512) | 0) << 10) | ((z / tile + 512) | 0),
    near = new Set(),
    index = new BoxIndex();
  for (const { atl: m } of homes) for (const i of [-tile, 0, tile]) for (const j of [-tile, 0, tile]) near.add(key(m.x + i, m.z + j));
  const around = [],
    hedges = [];
  for (const b of map.buildings) if (b.p?.length && near.has(key(b.p[0][0], b.p[0][1]))) (b.t === GARDEN ? hedges : around).push(b);
  for (const b of around)
    for (const box of boxesOf(b)) {
      box.of = b;
      index.add(box);
    }
  for (const b of around) {
    const m = b.atl;
    if (!m || m.campus || m.form === GARAGE || !(m.setback > 0.8)) continue;
    const f = m.d / 2,
      blocked = (u0, u1, v0, v1) => index.near(strip(m, u0, u1, v0, v1), 0).some(o => o.of !== b);
    const u = plan(m).entry;
    if (blocked(u - 0.7, u + 0.7, f + 1, f + m.setback)) {
      m.setback = m.skew = 0;
      continue;
    }
    const yard = index.near(strip(m, -m.w / 2 - 5, m.w / 2 + 5, -m.d / 2 - 24, m.d / 2 - 4), 0);
    for (const { of: shed, x, z, w, d, ax, az } of yard) {
      if (shed.t !== 'garage' || !shed.home || shed.taken) continue;
      const side = (x - m.x) * m.nz - (z - m.z) * m.nx,
        back = (x - m.x) * m.nx + (z - m.z) * m.nz,
        s = Math.sign(side) || 1,
        out = Math.max(0, ...(m.wings || []).filter(q => q.side === (s > 0 ? 1 : 3)).map(q => q.out)),
        lane = s * Math.max(Math.abs(side), m.w / 2 + out + 1.75),
        along = Math.abs(ax * m.nx + az * m.nz),
        end = back + (w * along + d * Math.sqrt(1 - Math.min(1, along * along))) / 2;
      if (Math.abs(side) + Math.max(w, d) / 2 < m.w / 2 + out + 1 || Math.abs(lane - side) > 3.2 || end > f - 3) continue;
      if (index.near(strip(m, lane - 1.45, lane + 1.45, end + 0.4, f + m.setback), 0).some(o => o.of !== b && o.of !== shed)) continue;
      shed.taken = true;
      if (shed.atl) turnTo(shed.atl, m);
      m.drive = { u: lane, v: end };
      break;
    }
    const e = m.w / 2 + 0.5;
    m.tight = (blocked(e, e + 2.9, f - 3.8, f + m.setback) ? 1 : 0) | (blocked(-e - 2.9, -e, f - 3.8, f + m.setback) ? 2 : 0);
  }
  if (!hedges.length) return;
  const rows = new BoxIndex();
  for (const b of hedges) {
    const box = rows.add(boxesOf(b)[0]);
    box.of = b;
    b.gone = index.near(box, 0.4).length > 0;
  }
  for (const { atl: m } of homes) {
    if (!(m.setback > 0.8) || !rows.near(strip(m, -m.w / 2 - 6, m.w / 2 + 6, 0, m.d / 2 + m.setback), 0).length) continue;
    const { entry, foot, floor, garage } = plan(m);
    paths(m, entry, foot ?? m.d / 2 + Math.ceil(floor / 0.175) * 0.305, (u, v, u1, v1, w) => {
      const k = w / 2 + 0.3;
      for (const { of: b } of rows.near(u === u1 ? strip(m, u - k, u + k, v, v1) : strip(m, Math.min(u, u1), Math.max(u, u1), v - k, v + k), 0)) b.gone = true;
    }, garage);
  }
}

/** Put the file's houses into the map. Returns the boxes that other lots must not grow into. */
export function placeHomes(map, delta, file) {
  let at = 0;
  const wings = n => file.wings.slice(at, (at += n));
  for (const [i, x, z, w, d, angle, n] of file.core) {
    const row = [x, z, w, d, angle],
      own = wings(n),
      b = map.buildings[i];
    // The two files belong together; a map baked anew has other numbers until homes.mjs has run again.
    if (b?.p && Math.hypot(b.p[0][0] - x * UNIT, b.p[0][1] - z * UNIT) < (w + d) * UNIT) b.home = { row, wings: own };
  }
  if (!file.areas.length) return [];
  const house = delta.types.indexOf('house');
  delta.homes = [];
  for (const [x, z, w, d, angle, h, n] of file.homes) delta.homes.push({ row: [x, z, w, d, angle], wings: wings(n), front: true, h: h / 2, t: 'house' });
  for (const row of file.garages) delta.homes.push({ row, wings: [], h: 3.6, t: 'garage' });
  const index = new BoxIndex(),
    boxes = delta.homes.map(({ row }) => index.add(boxOf(metres(row))));
  // The lots with a house go, but for those of the squeezed edge that no real house has come near: its streets are drawn
  // closer than they are and would have gaps. An invented block of flats or shops gives way to a house that is there.
  for (const key of ['plots', 'infill', 'edgeLots'])
    if (delta[key])
      delta[key] = delta[key].filter(r => {
        if (!charted(file, r[0], r[1])) return true;
        if (r[6] === house) return Math.hypot(r[0], r[1]) > TRUE && !index.near(boxOf(r), 4.5).length;
        return key === 'plots' || !index.near(boxOf(r), 1).length;
      });
  // The gaps between the houses, but for those with an invented shop or block of flats.
  const kept = new BoxIndex();
  for (const key of ['infill', 'edgeLots']) for (const r of delta[key] || []) if (charted(file, r[0], r[1])) kept.add(boxOf(r));
  delta.gardens = (file.gardens || []).filter(([x, z, w, angle]) => {
    const a = (angle * Math.PI) / 180;
    return !kept.near({ x: x * UNIT + Math.sin(a) * 5, z: z * UNIT - Math.cos(a) * 5, w: w * UNIT, d: 11, ax: Math.cos(a), az: Math.sin(a) }, 1).length;
  });
  return boxes;
}
