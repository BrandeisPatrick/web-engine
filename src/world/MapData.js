// Map data: the city.json contract (load + validate + origin offset), spawn search on the road network and the
// deterministic procedural fallback city (same schema) used when no baked map can be fetched.
//
// city.json (all coordinates metres in the BAKE frame: x = east, z = SOUTH, around `center`; rings are [[x, z], ...]):
//   { v, source, center: {lat, lon}, size, outer (land square edge, m), bounds: {minX, maxX, minZ, maxZ},
//     buildings: [{ p: ring, hl?: holes, h, mh?, lv?, t?, r?, rh?, c?, m?, rc?, n? }],
//     roads: [{ p: polyline, c: class, l?: lanes, o?: oneway, w?: width, n?: name, b?: bridge, ly?: layer,
//               x?: junction vertex indices, g?: [grounded start, grounded end], sv?: service kind,
//               bk?: [left, right] bike lanes, 1 painted, 2 a track, sw?: sidewalk each side out to the building
//               line, tools/fit-roads.mjs walkWidths, up? / down?: 1 a freeway way never lowered
//               into a cutting / never raised with the viaduct it joins }],
//     water / land / piers / parks (k: kind) / parking / plazas: [{ p: ring, hl?: holes }] (parking: a?: its aisles,
//               polylines a row of bays lines either side of, tools/bake-map.mjs lotAisles,
//               cars?: occupied stalls [x, z, forwardX, forwardZ] with a unit direction, open?: true for no
//               fence or hedge along the street),
//     rail: [{ p, k, b?, e? }], trees / signals / lamps: [[x, z]],
//     trees also accept [x, z, park kind] or [x, z, 'shrub', scale, yaw in radians],
//     el?: [{ p: polyline, m? }] an elevated railway the game builds (one polyline per track; Props keeps trees and
//          lamp poles out from under it) }
// Version 2 (v: 2) adds a map that is not a square; a city.json without `charted` is charted over its `bounds` box:
//   charted: [ring, ...] the outline: outer rings, counter-clockwise in x/z (signedArea > 0; read either way)
//   chartHoles?: disjoint inner rings in the outline (unmapped land between looping road corridors)
//   parts: [{ name, kind: 'core' | 'district' | 'corridor', ref? }]   what the outline is made of (map screen, checks)
//   ends: [{ p: [x, z], h, c, n }]   where a road leaves the outline: heading out of it, OSM class, name (read only)
//   starts: [{ name, p: [x, z], h }]   named places to begin a drive
//   ground: 'land' | 'water'   what lies where nothing is mapped (the sea is drawn only from `land` rings, so an inland
//           map, no `land` rings, has none); bounds: the box round everything charted; outer: that box plus a margin,
//           { minX, maxX, minZ, maxZ } (v1: a number, the edge of a square round the bake centre)
// Headings (h) are spawn headings: radians, 0 faces -Z (north), positive turns left (Object3D.rotation.y).
// prepareMapData() shifts everything by the spawn point (world origin = spawn) and returns the world-frame
// bounds / outer box; the offset (bake = world + offset) is what Terrain.setOffset and plugins use.
import { mulberry32, pointInRing, RingIndex, ringBounds, sanitizeRing, signedArea } from './geom.js';
import { roadStyle } from './RoadNetwork.js';
import { lineBoxes } from './Cutting.js';
import { SPLIT, SIDE, RANK, FREEWAY, MIN_PAVED, MIN_MAP_LANE } from './standard.js';

/** Array keys of the city.json contract (missing ones are filled with []). */
export const MAP_KEYS = ['buildings', 'roads', 'water', 'land', 'piers', 'parks', 'parking', 'plazas', 'rail', 'trees', 'signals', 'lamps', 'el'];

/** Base URL for default asset paths (Vite BASE_URL in the browser, '/' elsewhere). */
export const assetBase = () => (import.meta.env && import.meta.env.BASE_URL) || '/';

/** Throws unless `data` looks like a usable city.json. */
export function validateMapData(data, { minRoads = 10 } = {}) {
  if (!data || !Array.isArray(data.buildings) || !Array.isArray(data.roads) || data.roads.length < minRoads) throw new Error('invalid city.json');
  return data;
}

/** Fetch + validate a city.json. Throws on HTTP / validation errors (MapWorld falls back to the procedural city). */
export async function loadMapData(url = `${assetBase()}map/city.json`, opts) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return validateMapData(await res.json(), opts);
}

/** The map's outer box in the bake frame: city.json `outer` as a box, or a number (the edge of a centred square; 9000). */
export function outerBake(data) {
  const o = data && data.outer;
  if (o && typeof o === 'object') return { minX: o.minX, maxX: o.maxX, minZ: o.minZ, maxZ: o.maxZ };
  const h = (o || 9000) / 2;
  return { minX: -h, maxX: h, minZ: -h, maxZ: h };
}

/**
 * Fill missing arrays, merge the short splits (mergeShortSplits), narrow ways that overlap one beside them
 * (fitSideBySide), find the spawn and shift the whole map so the spawn is the world origin (in place; the v2 fields too).
 * @param {object} data city.json
 * @param {object} [spawnOpts] see findSpawn
 * @returns {{ offset: {x, z}, bounds, outerBox, spawn: { headingRad, road }, charted: Charted, parts: object[], ends: object[], starts: object[], ground: string }}
 */
export function prepareMapData(data, spawnOpts = {}) {
  for (const k of MAP_KEYS) if (!Array.isArray(data[k])) data[k] = [];
  mergeShortSplits(data.roads);
  fitSideBySide(data.roads);
  fitCanopies(data.buildings);
  let b = data.bounds;
  if (!b || ![b.minX, b.maxX, b.minZ, b.maxZ].every(Number.isFinite)) {
    b = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
    for (const r of data.roads) for (const p of r.p || []) { b.minX = Math.min(b.minX, p[0]); b.maxX = Math.max(b.maxX, p[0]); b.minZ = Math.min(b.minZ, p[1]); b.maxZ = Math.max(b.maxZ, p[1]); }
    if (!isFinite(b.minX)) b = { minX: -800, maxX: 800, minZ: -800, maxZ: 800 };
  }
  const sp = findSpawn(data, b, spawnOpts);
  const ox = sp.x, oz = sp.z;
  const sh = (p) => { if (p) { p[0] -= ox; p[1] -= oz; } };
  const shRing = (r) => { if (Array.isArray(r)) for (const p of r) sh(p); };
  const shPoly = (o) => { if (!o) return; shRing(o.p); if (Array.isArray(o.hl)) o.hl.forEach(shRing); };
  data.buildings.forEach(shPoly); data.water.forEach(shPoly); data.land.forEach(shPoly); data.piers.forEach(shPoly);
  data.parks.forEach(shPoly);
  data.parking.forEach((o) => { shPoly(o); shRing(o?.cars); if (Array.isArray(o?.a)) o.a.forEach(shRing); });
  data.plazas.forEach(shPoly);
  if (Array.isArray(data.pads)) data.pads.forEach(shPoly); // (level sites on a hilly map: TerrainPages.js)
  if (Array.isArray(data.uses)) data.uses.forEach(shPoly); // (kept absent in a map baked before its land use: Verge.js)
  data.roads.forEach((r) => shRing(r && r.p)); data.rail.forEach((r) => shRing(r && r.p)); data.el.forEach((r) => shRing(r && r.p));
  data.trees.forEach(sh); data.signals.forEach(sh); data.lamps.forEach(sh);
  if (Array.isArray(data.charted)) { data.charted = data.charted.map((r) => sanitizeRing(r)).filter(Boolean); data.charted.forEach(shRing); }
  if (Array.isArray(data.chartHoles)) { data.chartHoles = data.chartHoles.map((r) => sanitizeRing(r)).filter(Boolean); data.chartHoles.forEach(shRing); }
  for (const k of ['ends', 'starts']) if (Array.isArray(data[k])) data[k].forEach((e) => sh(e && e.p));
  const ob = outerBake(data);
  const bounds = { minX: b.minX - ox, maxX: b.maxX - ox, minZ: b.minZ - oz, maxZ: b.maxZ - oz };
  return {
    offset: { x: ox, z: oz },
    bounds,
    outerBox: { minX: ob.minX - ox, maxX: ob.maxX - ox, minZ: ob.minZ - oz, maxZ: ob.maxZ - oz },
    spawn: { headingRad: sp.heading, road: sp.name },
    charted: new Charted(data.charted && data.charted.length ? data.charted : [[[bounds.minX, bounds.minZ], [bounds.maxX, bounds.minZ], [bounds.maxX, bounds.maxZ], [bounds.minX, bounds.maxZ]]], data.chartHoles),
    parts: Array.isArray(data.parts) ? data.parts : [], ends: Array.isArray(data.ends) ? data.ends : [], starts: Array.isArray(data.starts) ? data.starts : [],
    ground: data.ground || (data.land.length ? 'water' : 'land'),
  };
}

/**
 * The heights of the map's open roofs (`roof`, `carport`) it gives none for: the bake's stand-in is a slab 1 m thick 2 to
 * 3.3 m up. A filling station's canopy (70 m2 and more, 6 m across) is 0.7 m thick with a truck's clearance under it; a small
 * one 0.25 m at 2.4 to 3 m. Their posts: Buildings.js.
 */
export function fitCanopies(buildings) {
  for (const b of buildings) {
    if (!b || !/^(roof|carport)$/.test(b.t || '') || !(b.mh > 0) || !(b.h <= 4.3) || Math.abs(b.h - b.mh - 1) > 0.06 || !Array.isArray(b.p) || b.p.length < 3) continue;
    const area = Math.abs(signedArea(b.p)), half = b.p.reduce((n, p, i) => n + Math.hypot(p[0] - b.p[(i + 1) % b.p.length][0], p[1] - b.p[(i + 1) % b.p.length][1]), 0) / 2;
    if (b.t === 'roof' && area >= 70 && (half - Math.sqrt(Math.max(0, half * half - 4 * area))) / 2 >= 6) // (as wide as a rectangle of this outline and area)
      { b.mh = 4.6; b.h = 5.3; b.pump = true; } // (pump: its forecourt is paved, Verge.js)
    else { b.mh = Math.min(3, Math.max(2.4, b.mh)); b.h = b.mh + 0.25; }
  }
}

/** True when segment a-b crosses the box [x0, x1] x [z0, z1] (Liang-Barsky). */
export function segBox(ax, az, bx, bz, x0, z0, x1, z1) {
  let t0 = 0, t1 = 1;
  const dx = bx - ax, dz = bz - az;
  for (const [p, q] of [[-dx, ax - x0], [dx, x1 - ax], [-dz, az - z0], [dz, z1 - az]]) {
    if (p === 0) { if (q < 0) return false; continue; }
    const r = q / p;
    if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
  }
  return true;
}

/**
 * The charted area (world frame): the outline's rings (city.json `charted`, else the `bounds` box). MapWorld.charted.
 *   has(x, z)                inside
 *   edge(x, z, max?)         distance (m) to the outline, `max` when farther (stops looking past it)
 *   touches(x0, z0, x1, z1)  the area meets the box
 *   inset(d)                 the outline `d` m inside: [{ pts, s }] per ring (s: its winding; an edge a -> b's inward
 *                            normal is [-s (bz - az), s (bx - ax)] / length)
 *   walls(inset, y0?, y1?)   collider boxes [minX, minY, maxX, maxY, minZ, maxZ, nx, nz] of a wall `inset` m inside
 *                            the outline, face normal inward (Cutting.lineBoxes: a car slides along a slanted run)
 */
export class Charted {
  /** @param {number[][][]} rings @param {number[][][]} [holes] */
  constructor(rings, holes = []) {
    this.outerCount = rings.length;
    this.rings = holes.length ? rings.concat(holes) : rings;
    this.index = this.rings.map((r) => new RingIndex(r));
    this.bb = this.rings.map(ringBounds);
  }
  has(x, z) {
    for (let j = this.rings.length - 1; j >= 0; j--) {
      const b = this.bb[j];
      if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ && this.index[j].contains(x, z)) return j < this.outerCount;
    }
    return false;
  }
  /** has() of n points x0 + i * step at one z, as 1 or 0 into out from `at`: a grid's row, each ring's crossings found once. */
  row(x0, step, n, z, out, at = 0) {
    out.fill(0, at, at + n);
    for (let j = 0; j < this.rings.length; j++) { // (the last ring round a point decides, as in has)
      const b = this.bb[j], xs = z >= b.minZ && z <= b.maxZ ? this.index[j].crossings(z) : [];
      if (!xs.length) continue;
      const v = j < this.outerCount ? 1 : 0;
      for (let i = 0, k = 0; i < n; i++) {
        const x = x0 + i * step;
        while (k < xs.length && xs[k] <= x) k++;
        if (k === xs.length) break;
        if ((xs.length - k) % 2 && x >= b.minX && x <= b.maxX) out[at + i] = v;
      }
    }
  }
  edge(x, z, max = Infinity) {
    let d2 = max * max;
    for (let j = 0; j < this.rings.length; j++) {
      const b = this.bb[j], ox = Math.max(b.minX - x, 0, x - b.maxX), oz = Math.max(b.minZ - z, 0, z - b.maxZ);
      if (ox * ox + oz * oz >= d2) continue;
      const r = this.rings[j];
      for (let i = 0, k = r.length - 1; i < r.length; k = i++) {
        const ax = r[k][0], az = r[k][1], ex = r[i][0] - ax, ez = r[i][1] - az, L2 = ex * ex + ez * ez;
        const t = L2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / L2)) : 0, px = ax + ex * t - x, pz = az + ez * t - z;
        if (px * px + pz * pz < d2) d2 = px * px + pz * pz;
      }
    }
    return Math.sqrt(d2);
  }
  touches(x0, z0, x1, z1) {
    if (this.has(x0, z0)) return true;
    for (let j = 0; j < this.rings.length; j++) {
      const b = this.bb[j], r = this.rings[j];
      if (b.maxX < x0 || b.minX > x1 || b.maxZ < z0 || b.minZ > z1) continue;
      for (let i = 0, k = r.length - 1; i < r.length; k = i++) if (segBox(r[k][0], r[k][1], r[i][0], r[i][1], x0, z0, x1, z1)) return true;
    }
    return false;
  }
  inset(inset) {
    return this.rings.map((r, j) => {
      const n = r.length, s = (Math.sign(signedArea(r)) || 1) * (j < this.outerCount ? 1 : -1), nrm = [];
      for (let i = 0; i < n; i++) { const a = r[i], b = r[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; nrm.push([(-s * (b[1] - a[1])) / L, (s * (b[0] - a[0])) / L]); }
      // each corner where the two inset edges meet (a sharp corner cut at 3 x inset)
      const pts = [];
      for (let i = 0; i < n; i++) {
        const p = nrm[(i + n - 1) % n], q = nrm[i], c = 1 + p[0] * q[0] + p[1] * q[1], v = r[i];
        if (c > 2 / 9) pts.push([v[0] + (inset * (p[0] + q[0])) / c, v[1] + (inset * (p[1] + q[1])) / c]);
        else pts.push([v[0] + inset * p[0], v[1] + inset * p[1]], [v[0] + inset * q[0], v[1] + inset * q[1]]);
      }
      return { pts, s };
    });
  }
  walls(inset, y0 = -20, y1 = 40) {
    const out = [], y = () => [y0, y1];
    this._wallSegments(inset, (a, b, normal) => lineBoxes(a, b, normal, y, out));
    return out;
  }

  /** Same walls as walls(), generated per segment on the grid's first visit. */
  streamWalls(grid, inset, y0 = -20, y1 = 40) {
    const y = () => [y0, y1];
    this._wallSegments(inset, (a, b, normal) => {
      const bounds = { minX: Math.min(a[0], b[0]) - 1, maxX: Math.max(a[0], b[0]) + 1,
        minZ: Math.min(a[1], b[1]) - 1, maxZ: Math.max(a[1], b[1]) + 1 };
      grid.defer(bounds, () => {
        const boxes = [];
        lineBoxes(a, b, normal, y, boxes);
        for (const v of boxes) grid.add(v[0], v[1], v[2], v[3], v[4], v[5], 'edge', v[6], v[7]);
      });
    });
  }

  _wallSegments(inset, emit) {
    for (const { pts, s } of this.inset(inset)) {
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (L > 1e-6) emit(a, b, [(-s * (b[1] - a[1])) / L, (s * (b[0] - a[0])) / L]);
      }
    }
  }
}

/**
 * Short splits (standard 1.7, standard.js SPLIT): two one-way ways that leave the same junction, part around an island
 * and meet again at the same junction, nothing joining either in between, each at most SPLIT.maxLen m long, their paved
 * edges nowhere SPLIT.minIsland m apart. Their pavings would lie on top of each other (the road surfaces fight for the
 * pixels), and the island is too small to matter to a driver: the pair becomes one two-way way on the line midway
 * between them, its lanes the two added up (in place). Returns the number of pairs merged.
 * @param {object[]} roads city.json roads
 */
export function mergeShortSplits(roads) {
  const k = (p) => `${Math.round(p[0] * 2)},${Math.round(p[1] * 2)}`;
  const len = (P) => { let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return L; };
  const at = (P, t) => { // point at fraction t of the arc length
    const L = len(P) * t; let s = 0;
    for (let i = 1; i < P.length; i++) {
      const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
      if (s + l >= L || i === P.length - 1) { const u = l ? Math.min(1, (L - s) / l) : 0; return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * u, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * u]; }
      s += l;
    }
    return P[P.length - 1];
  };
  const dist = (p, P) => { let d = Infinity; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1))); d = Math.min(d, Math.hypot(a[0] + dx * t - p[0], a[1] + dz * t - p[1])); } return d; };
  const ok = (r) => r && r.o && !r.b && Array.isArray(r.p) && r.p.length > 1 && !(r.x || []).some((i) => i > 0 && i < r.p.length - 1);
  const byEnds = new Map();
  for (const r of roads) if (ok(r)) { const key = `${k(r.p[0])}>${k(r.p[r.p.length - 1])}`; (byEnds.get(key) || byEnds.set(key, []).get(key)).push(r); }
  const gone = new Set(), add = [];
  for (const A of roads) {
    if (!ok(A) || gone.has(A)) continue;
    const B = (byEnds.get(`${k(A.p[A.p.length - 1])}>${k(A.p[0])}`) || []).find((q) => q !== A && !gone.has(q) && (q.ly || 0) === (A.ly || 0));
    if (!B || k(A.p[0]) === k(A.p[A.p.length - 1])) continue;
    const La = len(A.p), Lb = len(B.p);
    if (La > SPLIT.maxLen || Lb > SPLIT.maxLen) continue;
    const sa = roadStyle(A), sb = roadStyle(B), Br = B.p.slice().reverse(), n = Math.max(2, Math.ceil(Math.max(La, Lb) / 5));
    let island = -Infinity;
    for (let i = 0; i <= n; i++) island = Math.max(island, dist(at(A.p, i / n), B.p) - sa.hw - sb.hw);
    if (island >= SPLIT.minIsland) continue;
    const p = [];
    for (let i = 0; i <= n; i++) { const a = at(A.p, i / n), b = at(Br, i / n); p.push([Math.round((a[0] + b[0]) * 5) / 10, Math.round((a[1] + b[1]) * 5) / 10]); }
    p[0] = A.p[0].slice(); p[n] = A.p[A.p.length - 1].slice();
    const major = sb.hw > sa.hw ? B : A, m = { ...major, p, o: 0, l: sa.lanes + sb.lanes, x: [0, n] };
    delete m.ex;
    if (A.w && B.w) m.w = A.w + B.w; else delete m.w;
    gone.add(A); gone.add(B); add.push(m);
  }
  if (!gone.size) return 0;
  for (let i = roads.length - 1; i >= 0; i--) if (gone.has(roads[i])) roads.splice(i, 1);
  roads.push(...add);
  return add.length;
}

/**
 * Side by side (standard 1.7, standard.js SIDE): a way whose paved width overlaps a way running beside it at the same
 * level (not where the two meet: SIDE.ends m from the narrowed way's ends) is narrowed: its width (`w`) is cut so the
 * two meet edge to edge, parking lanes first, then shoulders, then lane width (roadStyle), never under its lanes at
 * MIN_MAP_LANE or MIN_PAVED. The lower class gives the higher one room; two of one class share it by their widths.
 * Freeway-class ways and every ramp are left to the merge code (RoadMerges.js). In place; returns the ways narrowed.
 * @param {object[]} roads city.json roads
 */
export function fitSideBySide(roads) {
  const all = roads.filter((r) => r && Array.isArray(r.p) && r.p.length > 1 && !r.filler);
  const ways = all.map((r) => { const st = roadStyle(r); return { r, st, hw: st.hw, rank: RANK[st.base] || 0, ly: r.ly || 0, b: !r.b }; });
  const C = 32, grid = new Map(), ck = (i, k) => (i + 32768) * 65536 + k + 32768; // the pieces near each square: way, piece, way, ...
  for (const w of ways) {
    const { r } = w;
    if (w.st.minor) continue;
    for (let i = 0; i + 1 < r.p.length; i++) {
      const a = r.p[i], b = r.p[i + 1];
      for (let x = Math.floor(Math.min(a[0], b[0]) / C) - 1; x <= Math.floor(Math.max(a[0], b[0]) / C) + 1; x++)
        for (let z = Math.floor(Math.min(a[1], b[1]) / C) - 1; z <= Math.floor(Math.max(a[1], b[1]) / C) + 1; z++) { const k = ck(x, z); (grid.get(k) || grid.set(k, []).get(k)).push(w, i); }
    }
  }
  const narrowed = [];
  for (const wA of ways) {
    const { r: A, st: sA } = wA;
    if (sA.minor || sA.link || FREEWAY.test(A.c)) continue;
    const [e0, e1] = [A.p[0], A.p[A.p.length - 1]];
    let hw = sA.hw, run = 0, low = Infinity;
    for (let i = 0; i + 1 < A.p.length; i++) {
      const a = A.p[i], b = A.p[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 0.1) continue;
      const dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
      for (let t = 0; t <= L; t += 2) {
        const x = a[0] + dx * t, z = a[1] + dz * t;
        if (Math.hypot(e0[0] - x, e0[1] - z) < SIDE.ends || Math.hypot(e1[0] - x, e1[1] - z) < SIDE.ends) { run = 0; continue; }
        let need = Infinity;
        const near = grid.get(ck(Math.floor(x / C), Math.floor(z / C)));
        if (near) for (let n = 0; n < near.length; n += 2) {
          const B = near[n], j = near[n + 1];
          if (B.r === A || B.rank < wA.rank || B.ly !== wA.ly || B.b !== wA.b) continue;
          const p = B.r.p[j], q = B.r.p[j + 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
          if (l < 0.1) continue;
          const ex = (q[0] - p[0]) / l, ez = (q[1] - p[1]) / l, u = (x - p[0]) * ex + (z - p[1]) * ez;
          if (Math.abs(ex * dx + ez * dz) < SIDE.cos || u < 0 || u > l) continue;
          const d = Math.abs((x - p[0]) * ez - (z - p[1]) * ex);
          if (d > 0.5 && d < sA.hw + B.hw) need = Math.min(need, B.rank > wA.rank ? d - B.hw : (d * sA.hw) / (sA.hw + B.hw));
        }
        if (need < Infinity) { run += 2; low = Math.min(low, need); if (run >= SIDE.run) hw = Math.min(hw, low); } else { run = 0; low = Infinity; }
      }
    }
    if (hw > sA.hw - 0.05) continue;
    A.w = Math.round(Math.max(2 * hw, sA.lanes * MIN_MAP_LANE, MIN_PAVED) * 10) / 10;
    narrowed.push(A);
  }
  return narrowed;
}

/**
 * Spawn pose in the bake frame: the right-hand lane of a wide ground-level road segment (>= 35 m) near the map
 * centre, clear of buildings. heading: rotation.y such that local -Z points along the road.
 * @param {object} [o]
 * @param {RegExp|string|((name: string) => boolean)} [o.road] only consider roads with this name (falls back to any road)
 * @param {{x: number, z: number, heading?: number}} [o.at] explicit spawn (bake frame); skips the search
 */
export function findSpawn(data, b, o = {}) {
  if (o.at && Number.isFinite(o.at.x) && Number.isFinite(o.at.z)) return { x: o.at.x, z: o.at.z, heading: o.at.heading || 0, name: o.at.name || null };
  const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
  const roadOk = !o.road ? null : typeof o.road === 'function' ? o.road : o.road instanceof RegExp ? (n) => o.road.test(n) : (n) => n === o.road;
  let cands = [];
  for (const r of data.roads) {
    if (!r || !Array.isArray(r.p) || r.p.length < 2 || r.b || (r.ly || 0) !== 0) continue;
    const st = roadStyle(r);
    if (st.minor || st.link) continue;
    const wide = /^(primary|secondary|trunk|tertiary)$/.test(st.base) && st.hw >= 6;
    for (let i = 0; i < r.p.length - 1; i++) {
      const a = r.p[i], c = r.p[i + 1];
      const dx = c[0] - a[0], dz = c[1] - a[1], L = Math.hypot(dx, dz);
      if (!(L > 35)) continue;
      const mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2;
      const d = Math.hypot(mx - cx, mz - cz) + (wide ? 0 : 5000) - Math.min(st.hw, 12) * 8;
      cands.push({ d, mx, mz, dx: dx / L, dz: dz / L, st, name: r.n });
    }
  }
  cands.sort((p, q) => p.d - q.d);
  if (roadOk) { const f = cands.filter((c) => c.name && roadOk(c.name)); if (f.length) cands = f; }
  const blocked = (x, z) => {
    for (const bd of data.buildings) {
      const p = bd && bd.p; if (!p || p.length < 3) continue;
      let inBox = false;
      // cheap bbox test on the first few points before the full test
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const q of p) { if (q[0] < minX) minX = q[0]; if (q[0] > maxX) maxX = q[0]; if (q[1] < minZ) minZ = q[1]; if (q[1] > maxZ) maxZ = q[1]; }
      inBox = x > minX - 3 && x < maxX + 3 && z > minZ - 3 && z < maxZ + 3;
      if (inBox && (pointInRing(x, z, p) || pointInRing(x + 3, z, p) || pointInRing(x - 3, z, p) || pointInRing(x, z + 3, p) || pointInRing(x, z - 3, p))) return true;
    }
    return false;
  };
  for (const c of cands.slice(0, 40)) {
    const st = c.st;
    const off = st.oneway ? 0 : Math.max(0, st.hw - st.parkW - st.sh[1] - st.laneW * 0.5);
    const x = c.mx - c.dz * off, z = c.mz + c.dx * off; // right-hand lane
    if (blocked(x, z)) continue;
    return { x, z, heading: Math.atan2(-c.dx, -c.dz), name: c.name };
  }
  return { x: 0, z: 0, heading: 0, name: null };
}

// ====================================================================== procedural fallback
// Deterministic procedural fallback city in the same schema as city.json (used when the baked map cannot be
// fetched). Grid downtown with towers, a waterfront to the east with piers, an elevated motorway with a ramp,
// parks and signalised avenues.
/** @param {number} [seed] @param {{ waterfrontName?: string, center?: {lat, lon} }} [o] names / geo reference of the fallback */
export function generateProceduralCity(seed = 1337, { waterfrontName = 'Harbor Boulevard', center = { lat: 0, lon: 0 } } = {}) {
  const rnd = mulberry32(seed);
  const SIZE = 2000, H = SIZE / 2;
  const BX = 112, BZ = 86;            // street spacing (centre lines)
  const COAST = 760;                   // water east of this x
  const r1 = (v) => Math.round(v * 10) / 10;
  const xs = [], zs = [];
  for (let x = -H + 24; x < COAST - 40; x += BX) xs.push(x);
  for (let z = -H + 20; z <= H - 20; z += BZ) zs.push(z);
  const avenueX = (i) => i % 3 === 1, avenueZ = (k) => k % 4 === 2;
  const motorK = Math.floor(zs.length * 0.62); // motorway runs mid-block between zs[motorK] and zs[motorK+1]
  const zMotor = (zs[motorK] + zs[motorK + 1]) / 2;
  const roads = [], signals = [];
  const xEnd = COAST - 18;
  // N-S streets
  xs.forEach((x, i) => {
    const p = zs.map((z) => [r1(x), r1(z)]);
    roads.push({ p, c: avenueX(i) ? 'primary' : i % 2 ? 'tertiary' : 'residential', l: avenueX(i) ? 4 : 2, n: `Street ${i + 1}`, x: p.map((_, k) => k).slice(1, -1) });
  });
  // the waterfront boulevard
  {
    const p = zs.map((z) => [r1(xEnd), r1(z)]);
    roads.push({ p, c: 'primary', l: 4, n: waterfrontName, x: p.map((_, k) => k).slice(1, -1) });
  }
  // E-W streets
  zs.forEach((z, k) => {
    const p = xs.map((x) => [r1(x), r1(z)]).concat([[r1(xEnd), r1(z)]]);
    roads.push({ p, c: avenueZ(k) ? 'secondary' : 'residential', l: avenueZ(k) ? 4 : 2, o: !avenueZ(k) && k % 2 ? 1 : 0, n: `Avenue ${k + 1}`, x: p.map((_, q) => q).slice(1, -1) });
    if (avenueZ(k)) xs.forEach((x, i) => { if (avenueX(i)) signals.push([r1(x), r1(z)]); });
  });
  // elevated motorway (grounded at the west edge, leaves over the bay to the east)
  roads.push({ p: [[-H, r1(zMotor)], [-H + 260, r1(zMotor)], [0, r1(zMotor)], [COAST + 300, r1(zMotor - 60)], [H + 600, r1(zMotor - 160)]], c: 'motorway', l: 3, o: 0, b: 1, ly: 2, g: [1, 0], n: 'Bay Freeway' });

  // blocks
  const buildings = [], parks = [];
  const downtown = [-150, -120];
  for (let i = 0; i < xs.length; i++) {
    for (let k = 0; k + 1 < zs.length; k++) {
      const x0 = xs[i], x1 = i + 1 < xs.length ? xs[i + 1] : xEnd, z0 = zs[k], z1 = zs[k + 1];
      if (k === motorK) continue; // motorway corridor
      const sw = 14; // street + sidewalk clearance
      const bx0 = x0 + sw, bx1 = x1 - sw, bz0 = z0 + sw, bz1 = z1 - sw;
      if (bx1 - bx0 < 20 || bz1 - bz0 < 20) continue;
      if (rnd() < 0.05 || (i === 3 && k === 4)) { parks.push({ p: [[bx0, bz0], [bx1, bz0], [bx1, bz1], [bx0, bz1]].map(([a, b]) => [r1(a), r1(b)]), k: 'park' }); continue; }
      const cx = (bx0 + bx1) / 2, cz = (bz0 + bz1) / 2;
      const d = Math.hypot(cx - downtown[0], cz - downtown[1]);
      const tower = Math.exp(-((d / 520) ** 2));
      const nx = 2 + Math.floor(rnd() * 3), nz = 2;
      for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) {
        if (tower > 0.6 && rnd() < 0.5 && (a + b) % 2) continue;
        const lx0 = bx0 + ((bx1 - bx0) * a) / nx + 0.6, lx1 = bx0 + ((bx1 - bx0) * (a + 1)) / nx - 0.6;
        const lz0 = bz0 + ((bz1 - bz0) * b) / nz + 0.6, lz1 = bz0 + ((bz1 - bz0) * (b + 1)) / nz - 0.6;
        let h = 10 + rnd() * 16 + tower * (30 + 200 * rnd() ** 2.2);
        const t = h > 60 ? (rnd() < 0.7 ? 'office' : 'commercial') : rnd() < 0.5 ? 'apartments' : 'yes';
        const lv = Math.max(1, Math.round(h / 3.6));
        buildings.push({ p: [[lx0, lz0], [lx1, lz0], [lx1, lz1], [lx0, lz1]].map(([u, v]) => [r1(u), r1(v)]), h: r1(h), lv, t });
      }
    }
  }
  // piers + land
  const piers = [];
  for (let z = -H + 120; z < H - 100; z += 190) {
    if (Math.abs(z - zMotor) < 120) continue;
    const zz = z + rnd() * 40;
    piers.push({ p: [[COAST - 5, zz], [COAST + 190, zz], [COAST + 190, zz + 42], [COAST - 5, zz + 42]].map(([a, b]) => [r1(a), r1(b)]) });
    buildings.push({ p: [[COAST + 15, zz + 6], [COAST + 175, zz + 6], [COAST + 175, zz + 36], [COAST + 15, zz + 36]].map(([a, b]) => [r1(a), r1(b)]), h: 11, t: 'warehouse' });
  }
  const O = 4500;
  const land = [{ p: [[-O, -O], [COAST, -O], [COAST, O], [-O, O]] }];
  return {
    v: 1, source: 'procedural', generated: 'runtime', center, size: SIZE, outer: 2 * O,
    bounds: { minX: -H, maxX: H, minZ: -H, maxZ: H },
    buildings, roads, water: [], land, piers, parks, parking: [], plazas: [], rail: [], trees: [], signals, lamps: [],
  };
}
