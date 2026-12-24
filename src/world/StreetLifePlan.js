// StreetLifePlan: where a city's street life stands, picked from its map by rule and from a seed (the same map, seed and
// mix: the same places on every load). Plain data in, plain data out, no three, no browser; StreetLife.js builds the
// scenes near the camera from it.
//
//   const plan = planStreetLife(data, { seed: 3, mix: { works: 3, delivery: 2, market: 2 }, spacing: 150, clear: [[x, z, r]] });
//   plan.sites    [{ id, kind, x, z, ux, uz, L, W, side ... }]   (below)
//   plan.clear    [[x, z, ux, uz, half length, half width]]   ground the sites take: no parked car, tree, lamp or sign there
//   plan.traffic  { closures, closed }   for TrafficSim: the kerb lanes closed, the streets shut
// data is the map after prepareMapData (MapWorld calls it then, option `life`), so the frame is the world's.
//
// A street site's (x, z) lies on the kerb line at its middle, (ux, uz) is the way the traffic beside it drives, the kerb
// on its right; it takes L metres along and W metres in from the kerb. What holds for every one (test/street-life.mjs):
//   - on a straight stretch of a ground street, clear of every other road, driveway and track over its whole footprint
//     and of junctions by a margin before and after it (a car coming out of one has room to move over)
//   - only the parking lane is taken for good; a driving lane only where another goes the same way beside it, and then
//     it is in `closures`, so the traffic merges past it
//   - none within `clear` circles (the start, the map's named starts) nor off the charted land
// Kinds on a street: works (a kerb lane closed, a trench), patch (works in the parking lane), delivery (a van double parked:
// the kerb lane closed), van (one in the parking lane), breakdown, foodtrucks, film, hydrant, steam. On a building's front:
// scaffold. On a plot: building (a plain block of the map given up to a rising frame, `_lm` = 'life' on its record so
// that nothing else is built there). On a plaza or in a park: market, stage, pigeons, flags. A whole street between two
// junctions, shut to traffic: race, parade.
import { roadStyle } from './RoadNetwork.js';
import { pointInPoly, ringBounds } from './geom.js';

const STREET = new Set(['primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street']);
/** Uniform 0..1 from integers. */
export function hash(...a) {
  let h = 2166136261;
  for (const v of a) { h ^= v | 0; h = Math.imul(h, 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; }
  return (h >>> 0) / 4294967296;
}

/** Items by the cells their box touches. */
/** Metres between two of a kind (the same scene twice in one view reads as a copy). */
const APART = { flags: 420, pigeons: 260, market: 260, stage: 480, film: 420, foodtrucks: 240, breakdown: 300, hydrant: 300, scaffold: 170, delivery: 170, van: 200, patch: 190, works: 260, steam: 110 };
class Cells {
  constructor(size) { this.c = size; this.m = new Map(); }
  add(x0, z0, x1, z1, v) {
    const c = this.c;
    for (let i = Math.floor(x0 / c); i <= Math.floor(x1 / c); i++) for (let k = Math.floor(z0 / c); k <= Math.floor(z1 / c); k++) {
      const q = i * 73856093 + k; let a = this.m.get(q); if (!a) this.m.set(q, (a = [])); a.push(v);
    }
  }
  /** Whether ok(item) holds for every item whose cell lies within d of (x, z). */
  within(x, z, d, ok) {
    const c = this.c;
    for (let i = Math.floor((x - d) / c); i <= Math.floor((x + d) / c); i++) for (let k = Math.floor((z - d) / c); k <= Math.floor((z + d) / c); k++) for (const v of this.m.get(i * 73856093 + k) || []) if (!ok(v)) return false;
    return true;
  }
  at(x, z) { return this.m.get(Math.floor(x / this.c) * 73856093 + Math.floor(z / this.c)) || []; }
}
const segD = (x, z, s) => { const dx = s[2] - s[0], dz = s[3] - s[1], t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(s[0] + dx * t - x, s[1] + dz * t - z); };

/** The rectangle round a ring along its longest edge: { x, z, ux, uz (the longer side), L, D, fill }. */
export function plotOf(ring) {
  let best = 0, ux = 1, uz = 0, area = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    area += (a[0] * b[1] - b[0] * a[1]) / 2;
    if (l > best) { best = l; ux = (b[0] - a[0]) / l; uz = (b[1] - a[1]) / l; }
  }
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const [x, z] of ring) { const u = x * ux + z * uz, v = -x * uz + z * ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  let L = u1 - u0, D = v1 - v0;
  const u = (u0 + u1) / 2, v = (v0 + v1) / 2, x = u * ux - v * uz, z = u * uz + v * ux;
  if (D > L) { [L, D] = [D, L]; [ux, uz] = [-uz, ux]; }
  return { x, z, ux, uz, L, D, fill: Math.abs(area) / (L * D || 1) };
}

/**
 * @param {any} data  the map (MapData.prepareMapData's)
 * @param {{ seed?: number, mix?: Record<string, number>, spacing?: number, plots?: number, shut?: number, clear?: number[][], charted?: { has(x: number, z: number): boolean } | null, open?: string[], max?: number }} [o]
 *   mix: how often each kind comes, against the others (0 or absent: never); spacing: metres between sites; plots:
 *   metres between building sites (0: none); shut: metres between shut streets (0: none); max: sites at most; open: names of streets
 *   never shut for a race or a parade (a start's own street never is)
 */
export function planStreetLife(data, { seed = 1, mix = {}, spacing = 150, plots = 420, shut = 900, clear = [], charted = null, max = 3000, open = [] } = {}) {
  const sites = [], taken = new Cells(128), out = { sites, clear: [], traffic: { closures: [], closed: [] }, counts: {} };
  const roads = data.roads.map((r) => (r && r.p && r.p.length > 1 ? { r, st: roadStyle(r) } : null));
  const R = new Cells(32), B = new Cells(32), T = new Cells(16);
  roads.forEach((q, i) => {
    if (!q || (q.st.minor && !q.st.drivable)) return;
    for (let k = 0; k < q.r.p.length - 1; k++) { const a = q.r.p[k], b = q.r.p[k + 1], w = q.st.hw + 4; R.add(Math.min(a[0], b[0]) - w, Math.min(a[1], b[1]) - w, Math.max(a[0], b[0]) + w, Math.max(a[1], b[1]) + w, [a[0], a[1], b[0], b[1], q.st.hw, i, q.st.base === 'service' ? 1 : 0]); }
  });
  for (const t of [...(data.rail || []), ...(data.el || [])]) for (let k = 0; t && t.p && k < t.p.length - 1; k++) { const a = t.p[k], b = t.p[k + 1]; R.add(Math.min(a[0], b[0]) - 9, Math.min(a[1], b[1]) - 9, Math.max(a[0], b[0]) + 9, Math.max(a[1], b[1]) + 9, [a[0], a[1], b[0], b[1], 5, -1, 0]); }
  (data.buildings || []).forEach((b, i) => { if (b && b.p && b.p.length > 2) { const q = ringBounds(b.p); B.add(q.minX, q.minZ, q.maxX, q.maxZ, i); } });
  for (const t of data.trees || []) T.add(t[0], t[1], t[0], t[1], t);
  const water = new Cells(64);
  for (const w of data.water || []) if (w && w.p) { const q = ringBounds(w.p); water.add(q.minX, q.minZ, q.maxX, q.maxZ, w); }

  const inBuilding = (x, z) => B.at(x, z).some((i) => pointInPoly(x, z, data.buildings[i].p, data.buildings[i].hl));
  const wet = (x, z) => water.at(x, z).some((w) => pointInPoly(x, z, w.p, w.hl));
  /** Another road than `own` within `pad` metres of (x, z)'s way (service: driveways and alleys count too). */
  const onRoad = (x, z, pad, own = -2, service = true) => R.at(x, z).some((s) => s[5] !== own && (service || !s[6]) && segD(x, z, s) < s[4] + pad);
  const allowed = (x, z, r) => (!charted || charted.has(x, z)) && !clear.some((c) => (c[0] - x) ** 2 + (c[1] - z) ** 2 < (c[2] + r) ** 2);
  const spaced = (x, z, d) => taken.within(x, z, d, (s) => (s.x - x) ** 2 + (s.z - z) ** 2 >= d * d);
  const other = (kind, x, z, k = 1) => { const d = APART[kind] * k; return taken.within(x, z, d, (s) => s.kind !== kind || (s.x - x) ** 2 + (s.z - z) ** 2 >= d * d); };
  const put = (s) => {
    s.id = sites.length; s.seed = Math.floor(hash(seed, s.id, Math.round(s.x), Math.round(s.z)) * 1e9);
    sites.push(s); taken.add(s.x, s.z, s.x, s.z, s); out.counts[s.kind] = (out.counts[s.kind] || 0) + 1;
    return s;
  };

  // ---------------------------------------------------------------- along a road
  const V = new Cells(4); // the streets' points
  roads.forEach((q) => { if (q && !q.st.minor && q.st.base !== 'service') for (const p of q.r.p) V.add(p[0], p[1], p[0], p[1], p); });
  const snapped = (p) => !V.within(p[0], p[1], 1.7, (v) => { const d = Math.hypot(v[0] - p[0], v[1] - p[1]); return d < 0.05 || d > 1.7; });
  const cums = new Map();
  const cumOf = (i) => { let c = cums.get(i); if (!c) { const p = roads[i].r.p; c = [0]; for (let k = 1; k < p.length; k++) c.push(c[k - 1] + Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1])); cums.set(i, c); } return c; };
  const pointAt = (i, s) => { const p = roads[i].r.p, c = cumOf(i); let k = 1; while (k < p.length - 1 && c[k] < s) k++; const l = c[k] - c[k - 1] || 1, t = (s - c[k - 1]) / l, dx = (p[k][0] - p[k - 1][0]) / l, dz = (p[k][1] - p[k - 1][1]) / l; return [p[k - 1][0] + dx * l * t, p[k - 1][1] + dz * l * t, dx, dz]; };
  /**
   * A straight, free stretch of road i at s, driven in direction dir: L long, W in from the right kerb, `before` and
   * `after` metres clear of junctions; `walk`: this much sidewalk behind the kerb taken too. A site's place, or null.
   */
  const stretch = (i, s, dir, L, W, before, after, walk = 0) => {
    const c = cumOf(i), len = c[c.length - 1], { st } = roads[i], a = s - (L / 2 + (dir > 0 ? before : after)), b = s + L / 2 + (dir > 0 ? after : before);
    if (a < 1 || b > len - 1) return null;
    if (c.some((v, k) => k && v > a - 40 && c[k - 1] < b + 40 && (v - c[k - 1] < 1.7 || snapped(roads[i].r.p[k]) || snapped(roads[i].r.p[k - 1])))) return null; // (points closer to another than the lane graph's snap, 1.6 m: its lanes end or shift there)
    const [x, z, dx, dz] = pointAt(i, s), ux = dx * dir, uz = dz * dir, rx = -uz, rz = ux;
    for (let t = a; t <= b + 1e-6; t += (b - a) / Math.ceil((b - a) / 4)) { // straight, and no junction before or after
      const [px, pz] = pointAt(i, t), off = Math.abs((px - x) * -dz + (pz - z) * dx);
      const inside = Math.abs(t - s) <= L / 2 + 6;
      if (off > (inside ? 0.35 : 1.6)) return null;
      if (onRoad(px, pz, 1.5, i, false)) return null;
    }
    for (let t = -L / 2 - 1; t <= L / 2 + 1.01; t += Math.min(3, L / 3)) for (const w of [st.hw + walk, st.hw - 0.4, st.hw - W / 2, st.hw - W]) {
      const px = x + ux * t + rx * w, pz = z + uz * t + rz * w;
      if (onRoad(px, pz, 0.6, i) || wet(px, pz) || (w >= st.hw && inBuilding(px, pz))) return null;
    }
    const q = { x: x + rx * st.hw, z: z + rz * st.hw, ux, uz, L, W, road: i, name: roads[i].r.n || '', walk: st.sidewalk };
    return allowed(q.x, q.z, L / 2 + 12) ? q : null;
  };
  const take = (s, extra = 0) => { // its ground: kerbside, and `extra` metres of sidewalk
    const mid = (extra - s.W) / 2; // right of the kerb line
    out.clear.push([s.x - s.uz * mid, s.z + s.ux * mid, s.ux, s.uz, s.L / 2 + 3, (s.W + extra) / 2]);
  };
  const shutLane = new Set();
  const lanesOne = (st) => (st.oneway ? st.lanes : Math.floor(st.lanes / 2));
  const parkSite = (kind, i, s, dir, L, o = {}) => { const { st } = roads[i]; if (!(st.parkW > 1.8)) return null; const q = stretch(i, s, dir, L, st.parkW, 14, 9, o.walk || 0); if (!q) return null; q.kind = kind; take(q, o.walk || 0); return q; };
  const laneSite = (kind, i, s, dir, sizes) => {
    const { st } = roads[i];
    if (lanesOne(st) < 2 || st.laneW < 2.7 || roads[i].r.bk || shutLane.has(i * 2 + (dir > 0 ? 1 : 0))) return null; // (one closure a way and direction)
    for (const [L, before] of sizes) {
      const W = st.parkW + st.sh[1] + st.laneW, q = stretch(i, s, dir, L, W, before, 12);
      if (!q) continue;
      shutLane.add(i * 2 + (dir > 0 ? 1 : 0));
      const mid = st.parkW + st.sh[1] + st.laneW / 2;
      q.kind = kind; q.lane = st.laneW; take(q);
      out.traffic.closures.push([q.x + q.uz * mid, q.z - q.ux * mid, q.ux, q.uz, L / 2 + 1, st.laneW * 0.45]);
      return q;
    }
    return null;
  };
  /** The building front behind the kerb at s: a bay run of scaffolding on it. */
  const front = (i, s, dir) => {
    const { st } = roads[i], [x, z, dx, dz] = pointAt(i, s), ux = dx * dir, uz = dz * dir, rx = -uz, rz = ux;
    if (!(st.sidewalk >= 2.6)) return null;
    let best = null;
    for (const bi of new Set([...B.at(x + rx * (st.hw + 3), z + rz * (st.hw + 3)), ...B.at(x + rx * (st.hw + 8), z + rz * (st.hw + 8))])) {
      const b = data.buildings[bi]; if (b._lm || b.mh || !(b.h >= 8) || /church|cathedral|temple|roof|parking|bridge/.test(b.t || '')) continue;
      for (let k = 0; k < b.p.length; k++) {
        const p = b.p[k], q = b.p[(k + 1) % b.p.length], a0 = (p[0] - x) * ux + (p[1] - z) * uz, a1 = (q[0] - x) * ux + (q[1] - z) * uz, d0 = (p[0] - x) * rx + (p[1] - z) * rz, d1 = (q[0] - x) * rx + (q[1] - z) * rz;
        const lo = Math.min(a0, a1), hi = Math.max(a0, a1), l = hi - lo;
        if (l < 11 || lo > -4 || hi < 4 || Math.abs(d1 - d0) / l > 0.02) continue;
        const d = (d0 + d1) / 2 - st.hw;
        if (d < 2.6 || d > 9 || (best && best.d < d)) continue;
        best = { d, lo, hi, h: b.h, b: bi, dir: Math.atan2(q[1] - p[1], q[0] - p[0]) };
      }
    }
    if (!best) return null;
    const L = Math.min(25, Math.floor((Math.min(best.hi, 14) - Math.max(best.lo, -14) - 0.6) / 2.5) * 2.5);
    if (L < 10) return null;
    const mid = Math.max(best.lo + L / 2 + 0.3, Math.min(best.hi - L / 2 - 0.3, 0)), px = x + ux * mid + rx * (st.hw + best.d), pz = z + uz * mid + rz * (st.hw + best.d);
    for (let t = -L / 2; t <= L / 2 + 0.01; t += L / 6) for (const w of [0.4, 1.4]) if (onRoad(px + ux * t - rx * w, pz + uz * t - rz * w, 0.8)) return null;
    if (!allowed(px, pz, 14)) return null;
    out.clear.push([px - rx * 1.1, pz - rz * 1.1, ux, uz, L / 2 + 0.6, 1.4]);
    return { kind: 'scaffold', x: px, z: pz, ux, uz, L, W: 1.4, h: Math.min(best.h, 22), d: best.d, name: roads[i].r.n || '' };
  };

  const fit = {
    works: (i, s, d) => laneSite('works', i, s, d, [[46, 48], [34, 36], [26, 26]]),
    delivery: (i, s, d) => laneSite('delivery', i, s, d, [[17, 30], [15, 20]]),
    patch: (i, s, d) => parkSite('patch', i, s, d, 26) || parkSite('patch', i, s, d, 18),
    van: (i, s, d) => parkSite('van', i, s, d, 13),
    breakdown: (i, s, d) => parkSite('breakdown', i, s, d, 14),
    foodtrucks: (i, s, d) => (roads[i].st.sidewalk >= 2.4 ? parkSite('foodtrucks', i, s, d, 24) || parkSite('foodtrucks', i, s, d, 16) : null),
    film: (i, s, d) => (roads[i].st.sidewalk >= 2.4 ? parkSite('film', i, s, d, 34) : null),
    hydrant: (i, s, d) => (/residential|tertiary|unclassified/.test(roads[i].st.base) ? parkSite('hydrant', i, s, d, 9) : null),
    steam: (i, s, d) => parkSite('steam', i, s, d, 8),
    scaffold: front,
  };
  const streetKinds = Object.keys(fit).filter((k) => mix[k] > 0);

  // ---------------------------------------------------------------- whole streets shut to traffic
  const at = new Map(), key = (p) => `${Math.round(p[0] * 5)},${Math.round(p[1] * 5)}`;
  if (shut > 0 && (mix.race || mix.parade)) {
    roads.forEach((q, i) => { if (q && !q.st.minor && q.st.base !== 'service') q.r.p.forEach((p, k) => { const a = k ? key(p) : key(p); let e = at.get(a); if (!e) at.set(a, (e = [])); e.push([i, k]); }); });
    const arms = (p) => (at.get(key(p)) || []).reduce((n, [i, k]) => n + (k === 0 || k === roads[i].r.p.length - 1 ? 1 : 2), 0);
    /** Without road i's stretch k0..k: whoever drives into the junction at p still drives out of it. */
    const goesOn = (p, i, k0, k1) => {
      let into = 0, away = 0;
      for (const [j, k] of at.get(key(p)) || []) {
        const q = roads[j].r.p, two = !roads[j].st.oneway;
        if (k > 0 && !(j === i && k > k0 && k <= k1)) { into++; if (two) away++; }
        if (k < q.length - 1 && !(j === i && k >= k0 && k < k1)) { away++; if (two) into++; }
      }
      return away >= 1 && into >= 1 && away + into >= 3;
    };
    // never the street a start stands on, however far along it: the drive goes down it
    const main = new Set(open); for (const c of clear) for (const e of R.at(c[0], c[1])) if (e[5] >= 0 && segD(c[0], c[1], e) < e[4] + 25) main.add(roads[e[5]].r.n);
    const cand = [];
    roads.forEach((q, i) => {
      if (!q || q.r.b || q.r.ly || q.st.link || (q.r.n && main.has(q.r.n)) || !/^(secondary|tertiary|unclassified|residential)$/.test(q.st.base) || q.st.hw < 4.2) return;
      const p = q.r.p, c = cumOf(i);
      let k0 = 0;
      for (let k = 1; k < p.length; k++) {
        if (arms(p[k]) < 3) continue;
        const L = c[k] - c[k0];
        if (L > 80 && L < 260 && arms(p[k0]) >= 3 && goesOn(p[k0], i, k0, k) && goesOn(p[k], i, k0, k)) cand.push([hash(seed, 77, i, k), i, c[k0], c[k]]);
        k0 = k;
      }
    });
    cand.sort((a, b) => a[0] - b[0]);
    let n = 0;
    const done = [];
    for (const [h, i, s0, s1] of cand) {
      const { st } = roads[i], s = (s0 + s1) / 2, L = s1 - s0 - 34, q = L > 44 ? stretch(i, s, 1, L, st.hw * 2, 4, 4) : null;
      if (!q || !allowed(q.x, q.z, 150) || done.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < shut)) continue;
      const total = (mix.race || 0) + (mix.parade || 0);
      q.kind = hash(seed, 78, n) * total < (mix.race || 0) || (st.hw < 5 && mix.race) ? 'race' : 'parade';
      q.hw = st.hw; q.shut = true; q.h0 = h;
      const cx = q.x + q.uz * st.hw, cz = q.z - q.ux * st.hw; // the street's middle
      for (let d = -L / 2 - 4; d <= L / 2 + 4.1; d += 15) out.traffic.closed.push([cx + q.ux * d, cz + q.uz * d, 10]); // (every piece the lane graph cuts it into)
      out.clear.push([cx, cz, q.ux, q.uz, L / 2 + 8, st.hw]);
      put(q); done.push(q);
      if (++n >= 12) break;
    }
  }

  // ---------------------------------------------------------------- building sites
  if (plots > 0 && mix.building !== 0) {
    const cells = new Map();
    (data.buildings || []).forEach((b, i) => {
      if (!b || !b.p || b._lm || b.mh || b.hl || b.n || !(b.h >= 4 && b.h <= 42) || /church|school|hospital|univ|house|detached|terrace|roof|bridge|station|parking|garage/.test(b.t || '')) return;
      const q = ringBounds(b.p), w = q.maxX - q.minX, d = q.maxZ - q.minZ;
      if (Math.max(w, d) < 20 || Math.min(w, d) > 60) return;
      const k = Math.floor((q.minX + w / 2) / plots) * 73856093 + Math.floor((q.minZ + d / 2) / plots);
      let a = cells.get(k); if (!a) cells.set(k, (a = []));
      a.push([(b.t === 'construction' ? -1 : 0) + hash(seed, 91, i), i]);
    });
    for (const list of cells.values()) {
      list.sort((a, b) => a[0] - b[0]);
      let tries = 0;
      for (const [, i] of list) {
        if (++tries > 40) break;
        const b = data.buildings[i], p = plotOf(b.p);
        if (!pointInPoly(p.x, p.z, b.p) || p.fill < 0.84 || p.L < 20 || p.L > 52 || p.D < 17 || p.D > 44 || !allowed(p.x, p.z, 75) || !spaced(p.x, p.z, plots * 0.6)) continue;
        let bad = false; // no other building in it, no road over it
        const mu = Math.ceil(p.L / 1.5), mv = Math.ceil(p.D / 1.5); // (to 0.35 m from its edge: walls the neighbours share)
        for (let j = 0; j <= mu && !bad; j++) for (let k = 0; k <= mv; k++) {
          const u = (j / mu - 0.5) * (1 - 0.7 / p.L), v = (k / mv - 0.5) * (1 - 0.7 / p.D);
          const x = p.x + p.ux * p.L * u - p.uz * p.D * v, z = p.z + p.uz * p.L * u + p.ux * p.D * v;
          if (B.at(x, z).some((j) => j !== i && pointInPoly(x, z, data.buildings[j].p, data.buildings[j].hl)) || onRoad(x, z, 0.2)) { bad = true; break; }
        }
        const nu = Math.ceil(p.L / 4), nv = Math.ceil(p.D / 4); // nor over its fence, which may stand past the building's own outline
        for (let j = 0; j <= nu && !bad; j++) for (const v of [-0.5, 0.5]) { const u = j / nu - 0.5; if (onRoad(p.x + p.ux * p.L * u - p.uz * p.D * v, p.z + p.uz * p.L * u + p.ux * p.D * v, 0)) bad = true; }
        for (let j = 0; j <= nv && !bad; j++) for (const u of [-0.5, 0.5]) { const v = j / nv - 0.5; if (onRoad(p.x + p.ux * p.L * u - p.uz * p.D * v, p.z + p.uz * p.L * u + p.ux * p.D * v, 0)) bad = true; }
        if (bad) continue;
        // the side with a street before it: the gate's
        let face = null;
        for (const [fx, fz, half, along] of [[-p.uz, p.ux, p.D / 2, p.L], [p.uz, -p.ux, p.D / 2, p.L], [p.ux, p.uz, p.L / 2, p.D], [-p.ux, -p.uz, p.L / 2, p.D]]) {
          for (let d = 2; d < 15; d += 1) { const x = p.x + fx * (half + d), z = p.z + fz * (half + d); if (inBuilding(x, z)) break; if (onRoad(x, z, 0, -2, false)) { if (!face || d < face.d) face = { d, fx, fz, half, along }; break; } }
        }
        if (!face) continue;
        // its frame: -Z out of the gate, the origin in the middle of the plot
        b._lm = 'life';
        put({ kind: 'building', x: p.x, z: p.z, ux: face.fx, uz: face.fz, W: face.along, L: face.half * 2, building: i, h: b.h, name: '' });
        break;
      }
    }
  }

  // ---------------------------------------------------------------- plazas and parks
  const OPEN = { market: [17, 8], stage: [15, 12], pigeons: [9, 9], flags: [13, 4] };
  const openKinds = Object.keys(OPEN).filter((k) => mix[k] > 0);
  if (openKinds.length) {
    const places = [...(data.plazas || []), ...(data.parks || []).filter((p) => p && !/pitch|court|golf|pool|playground|fitness|cemetery/.test(p.k || ''))];
    places.forEach((g, gi) => {
      if (!g || !g.p || g.p.length < 3) return;
      const q = ringBounds(g.p), area = (q.maxX - q.minX) * (q.maxZ - q.minZ);
      if (area < 150) return;
      const want = Math.min(4, 1 + Math.floor(area / 16000));
      let got = 0;
      for (let t = 0; t < 26 && got < want; t++) {
        const x = q.minX + (q.maxX - q.minX) * hash(seed, 31, gi, t), z = q.minZ + (q.maxZ - q.minZ) * hash(seed, 32, gi, t);
        if (!pointInPoly(x, z, g.p, g.hl) || !allowed(x, z, 14) || !spaced(x, z, spacing * 0.45)) continue;
        // facing the nearest street
        let near = null; for (let d = 6; d < 70 && !near; d += 8) for (let a = 0; a < 8 && !near; a++) { const px = x + d * Math.cos(a * 0.785), pz = z + d * Math.sin(a * 0.785); for (const s of R.at(px, pz)) if (!s[6] && s[5] >= 0 && segD(px, pz, s) < s[4] + 6) { near = s; break; } }
        if (!near) continue;
        const l = Math.hypot(near[2] - near[0], near[3] - near[1]) || 1; let ux = -(near[3] - near[1]) / l, uz = (near[2] - near[0]) / l;
        if ((near[0] - x) * ux + (near[1] - z) * uz < 0) { ux = -ux; uz = -uz; }
        for (const kind of weighted(openKinds, mix, (k) => hash(seed, 33, gi, t, k))) {
          const [W, L] = OPEN[kind];
          let ok = other(kind, x, z);
          for (let a = -1; a <= 1.01 && ok; a += 0.25) for (let b = -1; b <= 1.01; b += 0.25) { // (and a metre round it)
            const px = x + ux * a * (L / 2 + 1) - uz * b * (W / 2 + 1), pz = z + uz * a * (L / 2 + 1) + ux * b * (W / 2 + 1);
            if (!pointInPoly(px, pz, g.p, g.hl) || inBuilding(px, pz) || onRoad(px, pz, 2) || wet(px, pz) || (kind !== 'pigeons' && T.at(px, pz).some((v) => Math.hypot(v[0] - px, v[1] - pz) < 2.4))) { ok = false; break; }
          }
          if (!ok) continue;
          if (kind !== 'pigeons') out.clear.push([x, z, ux, uz, L / 2 + 0.5, W / 2 + 0.5]);
          put({ kind, x, z, ux, uz, L, W, plaza: true, name: '' }); got++;
          break;
        }
      }
    });
  }

  // ---------------------------------------------------------------- streets: one site a cell, the kind by the mix
  const cells = new Map();
  roads.forEach((q, i) => {
    if (!q || q.st.minor || q.st.link || !STREET.has(q.st.base) || q.r.b || q.r.ly || q.r.tu || (q.r.p.length < 2)) return;
    const c = cumOf(i), len = c[c.length - 1];
    for (let s = 22 + 18 * hash(seed, 5, i), n = 0; s < len - 20; s += 31, n++) for (const dir of q.st.oneway ? [1] : [1, -1]) {
      const [x, z] = pointAt(i, s), k = Math.floor(x / spacing) * 73856093 + Math.floor(z / spacing);
      let a = cells.get(k); if (!a) cells.set(k, (a = []));
      a.push([hash(seed, 6, i, n, dir), i, s, dir]);
    }
  });
  const order = [...cells.entries()].sort((a, b) => hash(seed, 7, a[0]) - hash(seed, 7, b[0]));
  for (const [, list] of order) {
    if (sites.length >= max) break;
    list.sort((a, b) => a[0] - b[0]);
    const cand = list.filter((c) => { const [x, z] = pointAt(c[1], c[2]); return spaced(x, z, spacing * 0.62); }).slice(0, 40);
    if (!cand.length) continue;
    // the kind first, then a place for it in the cell (else the kinds that fit anywhere would crowd out the works)
    find: for (const kind of weighted(streetKinds, mix, (k) => hash(seed, 8, Math.floor(cand[0][0] * 1e9), k))) {
      for (const [, i, s, dir] of cand) { const [x, z] = pointAt(i, s); if (!other(kind, x, z)) continue; const q = fit[kind](i, s, dir); if (q) { put(q); break find; } }
    }
  }
  return out;
}

/** The kinds in a random order, the likelier ones (mix) first more often. */
function weighted(kinds, mix, rnd) {
  return kinds.map((k, i) => [-Math.log(Math.max(1e-9, rnd(i + 1))) / mix[k], k]).sort((a, b) => a[0] - b[0]).map((e) => e[1]);
}
