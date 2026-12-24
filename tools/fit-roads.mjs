// Fit a baked city's roads to the world standard (docs/WORLD_STANDARD.md, rules 1.4, 1.5 and 3.3), on the map data:
// no network, run once by the bake (tools/bake-map.mjs) and on an existing city.json (this script's CLI).
//   - car-park lanes (`parking_aisle`, `drive-through`) are dropped (rule 1.4);
//   - a ground road whose standard paved width (RoadNetwork.roadStyle) overlaps a building footprint is narrowed to
//     what fits, shoulders first, down to MIN_PAVED (MIN_PAVED_TWO_WAY two-way); the width goes in its `w` (and a
//     lane count that still fits MIN_MAP_LANE in `l`), which roadStyle takes over the standard. A way that would
//     still overlap a footprint by more than BUILDING.sliver, or whose centre line passes through one, is dropped;
//   - a through road (THROUGH: tertiary and up, ramps) keeps its lanes and lane width: a building standing on its
//     lanes by more than BUILDING.sliver is raised over it (`mh`) when it crosses the centre line, stands on a freeway,
//     or reaches in from a side and is no taller than BUILDING.span (an elevated station); one on its shoulders or
//     parking lanes trims them; a tall building reaching into a street from a side narrows it as above; a freeway-class way (FREEWAY) or a road kept under something (`u`)
//     is never dropped or cut back at a wall, nor is another road's end where such a piece goes on;
//   - a street lined with buildings gets its sidewalks out to the building line (`sw`, standard.js FRONTAGE; walkWidths).
// Bridges are left alone (what stands under a deck is the bridge rules' business).
//   node tools/fit-roads.mjs samples/public/atlanta/map/city.json [more city.json ...]
// roadOverlaps(city) is the measurement both this and test/world-standard.mjs use.
import fs from 'node:fs';
import { roadStyle } from '../src/world/RoadNetwork.js';
import { pointInRing } from '../src/world/geom.js';
import { BRIDGE, BUILDING, FREEWAY, THROUGH, MIN_PAVED, MIN_PAVED_TWO_WAY, MIN_MAP_LANE, NOT_A_ROAD, FRONTAGE } from '../src/world/standard.js';
import { isMain } from './cli.mjs';

const CELL = 32;
/** Building edges in a grid: near(x0, z0, x1, z1, r) -> footprints whose box comes within r of the box. */
function footprintIndex(buildings) {
  const cells = new Map(), list = [];
  for (const b of buildings || []) {
    const p = b && b.p; if (!p || p.length < 3) continue;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const [x, z] of p) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
    const e = { p, x0, z0, x1, z1, b }; list.push(e);
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let k = Math.floor(z0 / CELL); k <= Math.floor(z1 / CELL); k++) {
      const key = i * 65536 + k; let c = cells.get(key); if (!c) cells.set(key, (c = [])); c.push(e);
    }
  }
  return (x0, z0, x1, z1, r) => {
    const out = new Set();
    for (let i = Math.floor((x0 - r) / CELL); i <= Math.floor((x1 + r) / CELL); i++) for (let k = Math.floor((z0 - r) / CELL); k <= Math.floor((z1 + r) / CELL); k++) {
      for (const e of cells.get(i * 65536 + k) || []) if (e.x0 <= x1 + r && e.x1 >= x0 - r && e.z0 <= z1 + r && e.z1 >= z0 - r) out.add(e);
    }
    return out;
  };
}

const blocking = (b) => b && b.p && b.p.length >= 3 && !((b.mh || 0) > 2.2) && b.t !== 'bridge'; // as MapWorld's raster
const segBox = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];

const END = 0.3; // a footprint at a road's very end (a wall it stops at) does not stand on it

/**
 * Lateral distance from road r's centre line to the nearest footprint within `reach` m inside the road's strip (flat
 * ends, as the ribbon; 0: a footprint reaches the centre line); hit: that footprint.
 */
function clearance(r, near, reach) {
  let d = Infinity, hit = null;
  const n = r.p.length;
  for (let i = 0; i + 1 < n; i++) {
    const a = r.p[i], b = r.p[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
    const s0 = i === 0 ? END : 0, s1 = i + 2 === n ? L - END : L;
    if (!(s1 > s0)) continue;
    for (const e of near(...segBox(a, b), reach)) {
      const p = e.p, m = (s0 + s1) / 2;
      let de = pointInRing(a[0] + ux * m, a[1] + uz * m, p) ? 0 : Infinity;
      for (let j = 0, k = p.length - 1; j < p.length && de > 0; k = j++) {
        // the edge in the segment's frame (t along, v across), clipped to s0 <= t <= s1
        const t0 = (p[k][0] - a[0]) * ux + (p[k][1] - a[1]) * uz, v0 = (p[k][1] - a[1]) * ux - (p[k][0] - a[0]) * uz;
        const t1 = (p[j][0] - a[0]) * ux + (p[j][1] - a[1]) * uz, v1 = (p[j][1] - a[1]) * ux - (p[j][0] - a[0]) * uz;
        let lo = 0, hi = 1;
        if (Math.abs(t1 - t0) < 1e-9) { if (t0 < s0 || t0 > s1) continue; }
        else { const ta = (s0 - t0) / (t1 - t0), tb = (s1 - t0) / (t1 - t0); lo = Math.max(0, Math.min(ta, tb)); hi = Math.min(1, Math.max(ta, tb)); if (lo > hi) continue; }
        const va = v0 + (v1 - v0) * lo, vb = v0 + (v1 - v0) * hi;
        de = Math.min(de, va * vb <= 0 ? 0 : Math.min(Math.abs(va), Math.abs(vb)));
      }
      if (de < d) { d = de; hit = e; }
    }
  }
  return { d, hit };
}

/** Samples every 0.5 m along r's centre line: [x, z, inside a footprint]. */
function samples(r, near) {
  const out = [];
  for (let i = 0; i + 1 < r.p.length; i++) {
    const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1], l = Math.hypot(bx - ax, bz - az), fp = [...near(...segBox(r.p[i], r.p[i + 1]), 0)];
    for (let s = 0; s < l || (i + 2 === r.p.length && s <= l); s += 0.5) {
      const x = ax + ((bx - ax) * Math.min(s, l)) / l, z = az + ((bz - az) * Math.min(s, l)) / l;
      out.push([x, z, fp.some((e) => pointInRing(x, z, e.p)), i]);
    }
  }
  return out;
}

/**
 * Cut the stretch of r inside a footprint at its start (end = 0) or end (end = 1); false when nothing is left. An end
 * in `goesOn` (ends of roads the map runs under a building, as "x,z") is left: the road continues there.
 */
function trimEnd(r, S, end, goesOn) {
  const n = S.length, x = new Set(r.x || []), last = r.p.length - 1;
  if (x.has(end ? last : 0) || goesOn.has(String(r.p[end ? last : 0]))) return true; // a junction: leave it (the crossing road decides)
  let k = end ? n - 1 : 0;
  while (k >= 0 && k < n && S[k][2]) k += end ? -1 : 1;
  if (k < 0 || k >= n) return false;
  const q = [Math.round(S[k][0] * 10) / 10, Math.round(S[k][1] * 10) / 10], i = S[k][3]; // cut point on segment i
  const p = end ? [...r.p.slice(0, i + 1), q] : [q, ...r.p.slice(i + 1)];
  const xs = [...x].map((j) => (end ? j : j - i)).filter((j) => j >= (end ? 0 : 1) && j < p.length - (end ? 1 : 0));
  if (p.reduce((L, a, j) => (j ? L + Math.hypot(a[0] - p[j - 1][0], a[1] - p[j - 1][1]) : 0), 0) < 2) return false;
  r.p = p; if (xs.length) r.x = xs; else delete r.x;
  return true;
}

/** A road's lanes at the standard lane width (m): what a freeway-class way is never paved narrower than. */
export const lanesWidth = (r) => { const s = roadStyle({ c: r.c, o: r.o, l: roadStyle(r).lanes }); return Math.round(s.lanes * s.laneW * 10) / 10; };

const drivable = (r) => r && Array.isArray(r.p) && r.p.length >= 2 && !(r.c === 'service' && NOT_A_ROAD.test(r.sv || ''));
const fitted = (r) => !r.b && !roadStyle(r).minor;

/**
 * Each ground drivable road's overlap with building footprints at its paved width: [{ r, hw, over, b }] (over: metres
 * the paved width reaches into the nearest footprint; hw when the centre line touches one), only where over > 0.
 */
export function roadOverlaps(city) {
  const near = footprintIndex(city.buildings.filter(blocking)), out = [];
  for (const r of city.roads || []) {
    if (!drivable(r) || !fitted(r)) continue;
    const hw = roadStyle(r).hw, { d, hit } = clearance(r, near, hw);
    if (d < hw) out.push({ r, hw, over: hw - d, b: hit && hit.b });
  }
  return out;
}

/**
 * Freeway carriageways (oneway motorway / trunk and their ramps) whose paved width overlaps another drivable way
 * running beside them (within 20 degrees, same level, no shared node): [{ r, o, over }] (the worst way beside r).
 */
export function besideOverlaps(city) {
  const box = (p) => p.reduce((b, [x, z]) => [Math.min(b[0], x), Math.min(b[1], z), Math.max(b[2], x), Math.max(b[3], z)], [Infinity, Infinity, -Infinity, -Infinity]);
  const apart = (a, b, d) => b[0] > a[2] + d || b[2] < a[0] - d || b[1] > a[3] + d || b[3] < a[1] - d; // (pavings that cannot meet: no overlap to measure)
  const R = (city.roads || []).filter((r) => drivable(r) && !roadStyle(r).minor).map((r) => ({ r, st: roadStyle(r), bb: box(r.p), keys: null }));
  const out = [];
  for (const A of R) {
    if (!A.st.oneway || !/^(motorway|trunk)/.test(A.r.c)) continue;
    let worst = null;
    A.keys ||= new Set(A.r.p.map((p) => p.join()));
    for (const B of R) {
      const wide = A.st.hw + B.st.hw;
      if (apart(A.bb, B.bb, wide)) continue;
      if (A === B || !!A.r.b !== !!B.r.b || (A.r.ly || 0) !== (B.r.ly || 0) || B.r.p.some((p) => A.keys.has(p.join()))) continue;
      for (let i = 0; i + 1 < A.r.p.length; i++) for (let j = 0; j + 1 < B.r.p.length; j++) {
        const a = A.r.p[i], b = A.r.p[i + 1], p = B.r.p[j], q = B.r.p[j + 1];
        if (Math.min(p[0], q[0]) > Math.max(a[0], b[0]) + wide || Math.max(p[0], q[0]) < Math.min(a[0], b[0]) - wide || Math.min(p[1], q[1]) > Math.max(a[1], b[1]) + wide || Math.max(p[1], q[1]) < Math.min(a[1], b[1]) - wide) continue;
        const ux = b[0] - a[0], uz = b[1] - a[1], vx = q[0] - p[0], vz = q[1] - p[1];
        if (Math.abs(ux * vx + uz * vz) < 0.94 * Math.hypot(ux, uz) * Math.hypot(vx, vz)) continue;
        const over = A.st.hw + B.st.hw - Math.min(...[[a, p, q], [b, p, q], [p, a, b], [q, a, b]].map(([m, s, e]) => {
          const ex = e[0] - s[0], ez = e[1] - s[1], t = Math.max(0, Math.min(1, ((m[0] - s[0]) * ex + (m[1] - s[1]) * ez) / (ex * ex + ez * ez || 1)));
          return Math.hypot(s[0] + ex * t - m[0], s[1] + ez * t - m[1]);
        }));
        if (over > 0.05 && (!worst || over > worst.over)) worst = { r: A.r, o: B.r, over };
      }
    }
    if (worst) out.push(worst);
  }
  return out;
}

/** Raise building footprint e over a road (its own height kept above the opening). */
const raise = (e) => { e.b.mh = BRIDGE.clear.road; e.b.h = Math.max(e.b.h, BRIDGE.clear.road + 1); e.p = []; };

/**
 * A through road: raise the buildings that stand on its lanes (one that crosses its centre line, any on a freeway, one
 * no taller than BUILDING.span that reaches in from a side), trim its shoulders and parking lanes to the rest. A tall
 * building reaching into a street's lanes from a side narrows the street as any road. -> [buildings raised, narrowed].
 */
function keepLanes(r, near) {
  const st = roadStyle(r), lanes = lanesWidth(r) / 2, min = (st.oneway ? MIN_PAVED : MIN_PAVED_TWO_WAY) / 2;
  let { d, hit } = clearance(r, near, st.hw), raised = 0;
  while (d < lanes - BUILDING.sliver && (d === 0 || FREEWAY.test(r.c) || hit.b.h <= BUILDING.span)) { raise(hit); raised++; ({ d, hit } = clearance(r, near, st.hw)); }
  if (d >= st.hw) return [raised, 0];
  if (d >= lanes - BUILDING.sliver) { r.w = Math.max(2 * lanes, Math.floor(d * 20) / 10); return [raised, 0]; }
  r.w = Math.floor(Math.max(min, d) * 20) / 10;
  if (st.lanes * MIN_MAP_LANE > r.w) r.l = Math.max(1, Math.floor(r.w / MIN_MAP_LANE));
  return [raised, 1];
}

/** Fit city.roads in place (see the header). -> counts { carPark, inside, trimmed, narrowed, blocked, raised, shoulders, walks }. */
export function fitRoads(city) {
  const n = { carPark: 0, inside: 0, trimmed: 0, narrowed: 0, blocked: 0, raised: 0, shoulders: 0 };
  const near = footprintIndex(city.buildings.filter(blocking)), keep = [];
  const goesOn = new Set((city.roads || []).filter((r) => r.u).flatMap((r) => [String(r.p[0]), String(r.p[r.p.length - 1])]));
  for (const r of city.roads || []) {
    if (!drivable(r)) { n.carPark++; continue; }
    if (fitted(r)) {
      const S = FREEWAY.test(r.c) || r.u ? null : samples(r, near); // a freeway, or a road the map runs under a building
      if (S && S.filter((q) => q[2]).length > S.length / 2) { n.inside++; continue; } // it serves the inside of a building
      if (S && (S[0][2] || S[S.length - 1][2])) {                         // a driveway into a garage: stop at the wall
        if (!(trimEnd(r, S, 0, goesOn) && trimEnd(r, samples(r, near), 1, goesOn))) { n.inside++; continue; }
        n.trimmed++;
      }
      if (THROUGH.test(r.c)) { const [k, m] = keepLanes(r, near); n.raised += k; n.narrowed += m; keep.push(r); continue; }
      const st = roadStyle(r), min = (st.oneway ? MIN_PAVED : MIN_PAVED_TWO_WAY) / 2;
      let { d, hit } = clearance(r, near, st.hw);
      const tight = () => d < st.hw && (d === 0 || min - d > BUILDING.sliver); // 4.5 m does not fit
      while (tight() && st.base !== 'service') { // a street under a building: the building spans it
        raise(hit); n.raised++; ({ d, hit } = clearance(r, near, st.hw));
      }
      if (d < st.hw) {
        if (!tight()) {                                                    // narrowed to what fits, down to the minimum
          r.w = Math.floor(Math.max(min, d) * 20) / 10;
          if (st.lanes * MIN_MAP_LANE > r.w) r.l = Math.max(1, Math.floor(r.w / MIN_MAP_LANE));
          n.narrowed++;
        } else { n.blocked++; continue; }                                 // a service road with no room: not a road
      }
    }
    keep.push(r);
  }
  city.roads = keep;
  // freeway carriageways side by side: each gives up to half the overlap from its shoulders (lanes stay)
  for (const { r, o, over } of besideOverlaps(city)) for (const q of [r, o]) {
    const st = roadStyle(q), sh = st.sh[0] + st.sh[1];
    if (sh > 0.05) { q.w = Math.max(lanesWidth(q), Math.floor((2 * st.hw - Math.min(sh, over / 2)) * 10) / 10); n.shoulders++; }
  }
  n.walks = walkWidths(city, near);
  return n;
}

/**
 * Sidewalks out to the building line (FRONTAGE): each ground street with sidewalks gets `sw` where buildings line it (a
 * side is lined when a footprint stands within FRONTAGE.reach of the paved edge at FRONTAGE.lined of its points, every 4 m, or
 * more); its sidewalk is the gap from the paved edge that FRONTAGE.low of the lined sides' points fall under, kept between
 * its class's figure and FRONTAGE.max. Other streets lose any `sw`. -> how many have one.
 */
export function walkWidths(city, near = footprintIndex(city.buildings.filter(blocking))) {
  let n = 0;
  for (const r of city.roads || []) {
    delete r.sw;
    const st = drivable(r) && fitted(r) ? roadStyle(r) : null;
    if (!st || !st.sidewalk) continue;
    const gaps = [];
    for (const side of [1, -1]) {
      const g = []; let pts = 0;
      for (let i = 0; i + 1 < r.p.length; i++) {
        const a = r.p[i], b = r.p[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
        const nx = -uz * side, nz = ux * side, fp = L > 4 ? [...near(...segBox(a, b), st.hw + FRONTAGE.reach)] : [];
        for (let s = 2; s < L - 2; s += 4) {
          const x = a[0] + ux * s, z = a[1] + uz * s;
          let t = Infinity; pts++;
          for (const { p } of fp) for (let j = 0, k = p.length - 1; j < p.length; k = j++) { // the ray (x, z) + t n across each edge
            const ex = p[j][0] - p[k][0], ez = p[j][1] - p[k][1], wx = p[k][0] - x, wz = p[k][1] - z, den = nx * ez - nz * ex;
            if (Math.abs(den) < 1e-9) continue;
            const tt = (wx * ez - wz * ex) / den, u = (wx * nz - wz * nx) / den;
            if (tt >= 0 && u >= 0 && u <= 1 && tt < t) t = tt;
          }
          if (t <= st.hw + FRONTAGE.reach) g.push(Math.max(0, t - st.hw));
        }
      }
      if (pts && g.length >= FRONTAGE.lined * pts) gaps.push(...g);
    }
    if (!gaps.length) continue;
    gaps.sort((p, q) => p - q);
    const w = Math.min(FRONTAGE.max, Math.floor(gaps[Math.floor(gaps.length * FRONTAGE.low)] * 10) / 10);
    if (w > st.sidewalk) { r.sw = w; n++; }
  }
  return n;
}

if (isMain(import.meta.url)) {
  for (const file of process.argv.slice(2)) {
    const city = JSON.parse(fs.readFileSync(file, 'utf8'));
    const before = roadOverlaps(city).length, beside = besideOverlaps(city).length, n = fitRoads(city), after = roadOverlaps(city);
    fs.writeFileSync(file, JSON.stringify(city));
    console.log(`${file}: ${before} roads overlapped a building. Dropped ${n.carPark} car-park lanes, ${n.inside} ways inside buildings, ${n.blocked} service roads with no room; trimmed ${n.trimmed} ends at a wall, narrowed ${n.narrowed}, raised ${n.raised} buildings over streets. Left: ${after.length} (largest ${Math.max(0, ...after.map((o) => o.over)).toFixed(2)} m). Freeway carriageways overlapping a way beside them: ${beside}, ${n.shoulders} shoulders narrowed, ${besideOverlaps(city).length} left. Sidewalks out to the building line: ${n.walks}`);
  }
}
