// Traffic simulation core: lane graph + per-step AI, no scene objects (THREE math only), so it runs on the main
// thread (Traffic.js in-thread mode, headless Node sims: dev/traffic-sim.mjs) and in a Web Worker
// (traffic.worker.js) alike. Traffic.js is the main-thread presenter (instanced meshes, lights, colliders).
//
// Graph: drivable roads (TrafficSim.roadsFrom(net)) are split at shared vertices (snapped within 1.6 m,
// height-aware so decks never connect to the streets they fly over) into edges; each edge gets right-hand lanes offset from
// the centreline (oneway: all lanes one way; two-way: floor(lanes/2) per direction, >= 1), trimmed back from
// crossings to the painted stop line (and from acute merges / lane-count changes so connectors can taper).
// Duplicate parallel carriageways are switched off. Lanes are joined at nodes by cubic-Bezier "connector"
// lanes (straight / right / left by lane position, U-turns only at dead ends) with conflict sets computed
// spatially (also across nearby nodes) plus "swept zones" where a connector crosses another road's lane.
//
// Ground: the sim never queries the terrain. At build time every lane (and connector) gets its ground height baked
// every <= HSTEP_FINE m (`groundAt(x, z, yRef)` = world.getGroundHeight, walked along the lane exactly as a
// vehicle would query it: decks within 1.6 m above the previous sample win on bridge lanes, ground lanes ignore decks
// overhead), kept at 2x / 4x that spacing where the street is evenly graded; vehicles interpolate it at their front /
// rear axle (y = mean, pitch from the difference). A worker gets the baked array (`baked: { heights, index }`) instead.
//
// Behaviour: IDM car-following (T ~1.6 s, s0 3 m) along a 6-element planned path, curve-speed look-ahead,
// traffic signals read from `sigState[info.si]` (the SAME phase the bulbs show: Props.signals[].state, copied in
// every frame; yellow = stop if you can), stop signs (minor approaches + low-class all-way), first-come connector
// reservations with "don't block the box", deadlock breakers, following the player like a car ahead (its speed from its
// positions between updates, seen along the planned path as far as a comfortable stop needs) and never moving into it
// (setPlayer: info object or getter), far vehicles recycled out of the camera frustum (setView). Braking: 2.6 m/s^2 for
// ordinary stops (B_COMF), at most 9 (B_HARD); test/traffic-brakes.mjs holds the stops to test/fixtures/drive-targets.json.
// How many: `count` cars, or a `density` per lane-km of freeway (motorway, trunk) and of street within the recycle
// radius of the camera (the fleet is then as large as the busiest place of the map asks; the cars a place does not
// need wait unused). Each class is kept to its share (count: by its lane-km there), new cars placed evenly over its
// lanes in the area, out of view.
//
//   const sim = new TrafficSim({ roads, signals, groundAt, spawn, seed, count, density, mix, recycleRadius, spawnRadius });  sim.build();
//   (density: { freeway, street } cars per lane-km; mix: typeCounts; recycleRadius 700 / spawnRadius 620 m: the area
//   the fleet is kept in around the camera)
// Opt-in, for a city's street life (StreetLife.js); without them nothing changes (test/street-life.mjs):
//   closures  [[x, z, ux, uz, half length, half width], ...] closed parts of a kerb lane (world frame; u along the road):
//             a car on it moves over to the lane beside it in the 75 m before (a gap, or the zip: every waiting car is let
//             in by the next one), and none spawns there. A lane with no lane beside it stays open (stats.shutSkipped)
//   closed    [[x, z, radius], ...] streets shut to traffic: the edges whose middle lies in one have no lanes
//   roles     [{ type, role: 'siren' | 'refuse', L, W, H, Hc, WB, every: [s, s] }] vehicles of their own after the fleet
//             (the last ones of vehicles; not counted in it, no mesh of their own in Traffic): a siren comes from out of view
//             towards the camera, passes on red once the junction is clear, and the cars before it pull over to the
//             right and nearly stop; a refuse truck keeps right, slow, and stops every 25 to 45 m
//   per frame: sim.readSignals(props.signals); sim.setView(x, y, z, pvMatrixElements); sim.setPlayer(info); sim.update(dt);
//   sim.writePoses(f32) -> POSE_STRIDE floats per vehicle; sim.queryColliders(x, z, r, out); sim.summary()
import * as THREE from 'three';
import { VEHICLE_SPECS, pickVehicleColor } from './Vehicles.js';
import { pickLivery, liveryHash, liveryColor } from './Liveries.js';
import { mulberry32 } from './geom.js';

const DRIVABLE = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'road']);
const SPEED = { motorway: 27, trunk: 22, primary: 15, secondary: 14, tertiary: 13, unclassified: 11.5, residential: 11, living_street: 6, road: 10 };
const RANK = { motorway: 6, trunk: 5, primary: 4, secondary: 3, tertiary: 2, unclassified: 1, residential: 1, road: 1, living_street: 0 };
const TURN_W = { S: 3, R: 1.1, L: 1, U: 0.15 };
const PATH_N = 6;           // planned path elements kept ahead (lanes + connectors)
const CTRL_NONE = 0, CTRL_SIGNAL = 1, CTRL_STOP = 2, CTRL_YIELD = 3;
const B_COMF = 2.6;         // comfortable deceleration (m/s^2)
const B_HARD = 9;           // the hardest braking (m/s^2, ~0.9 g): an emergency stop; IDM asks for it only when a gap closes fast
const HEADWAY = 1.6;        // s
const GAP0 = 3.0;           // m, standstill bumper gap
const PLAYER_LOOK = 130;    // m: the farthest the traffic looks ahead for the player (a comfortable stop from 100 km/h)
const RECYCLE_R = 700;      // m from camera
const AHEAD_R0 = 170, AHEAD_R1 = 360; // m: a freeway car may appear in view this far ahead (a few pixels, grown in)...
const AHEAD_KEEP = 640;     // ...and one in view on a freeway is kept to this distance, past the recycle radius
const CELL = 32;            // collider grid cell
const CONF_D = 3.0;         // connectors whose paths come closer than this conflict (car width + margin)
const CONF_H = 5;           // m between driving surfaces to let traffic pass on separate levels
const HSTEP_FINE = 1.5;     // m, spacing of the baked ground-height samples along a lane (kept where needed)...
const HTOL = 0.015;         // ...m: samples dropped (spacing x2 / x4) where the straight line stays this close
const KEY_OFF = 4096;
const ckey = (i, k) => (i + KEY_OFF) * 8192 + (k + KEY_OFF);
const MAX_SLICES = 10;
const SIG_UNKNOWN = 255;
const SIG_BOX = 4;          // m: a junction node this far outside a signal's box still takes it
const MEDIAN_HOLD = 8;      // m: a median lane this long holds a car clear of the crossing behind it (its own stop line)
/** Floats per vehicle in writePoses(): x, y, z, yaw, pitch, brake, speed, yaw rate, flags (1 active, 2 respawned, 4 respawned in view: grow in). */
export const POSE_STRIDE = 9;

const _sph = new THREE.Sphere(), _p = new THREE.Vector3(), _pm = new THREE.Matrix4();
const P0 = { x: 0, z: 0, dx: 0, dz: -1, y: 0 }, P1 = { x: 0, z: 0, dx: 0, dz: -1, y: 0 };
const P2 = { x: 0, z: 0, dx: 0, dz: -1, y: 0 }, P3 = { x: 0, z: 0, dx: 0, dz: -1, y: 0 }, P4 = { x: 0, z: 0, dx: 0, dz: -1, y: 0 };
const Q0 = { x: 0, z: 0, fx: 0, fz: -1 }, Q1 = { x: 0, z: 0, fx: 0, fz: -1 };

// ------------------------------------------------------------------ vehicle types (geometry: Vehicles.js)
// [name, share of the fleet, max acceleration m/s^2, paint palette]; L / W / Hc / WB come from the geometry specs.
const TYPE_DEFS = [
  ['sedan', 0.34, 2.0, 'car'], ['hatchback', 0.12, 2.0, 'car'], ['suv', 0.22, 1.8, 'car'], ['pickup', 0.05, 1.7, 'car'],
  ['minivan', 0.06, 1.7, 'car'], ['taxi', 0.04, 2.0, 'taxi'], ['police', 0.015, 2.1, 'police'],
  ['boxtruck', 0.065, 1.15, 'truck'], ['bus', 0.05, 1.0, 'bus'],
];
export const TRAFFIC_TYPES = TYPE_DEFS.map(([name, share, amax, pal]) => {
  const s = VEHICLE_SPECS[name];
  return { name, L: s.L, W: s.W, H: s.H, Hc: s.Hc, WB: s.WB, amax, share, pal };
});
/**
 * Add a type registered at run time (VehicleModel.js does it for every model car) to TRAFFIC_TYPES, with share 0: a
 * fleet `mix` that names it brings it in. `o` may carry the dimensions (the worker gets the records whole).
 * @param {string} name @param {{share?: number, amax?: number, pal?: string}} [o]
 */
export function addTrafficType(name, o = {}) {
  let T = TRAFFIC_TYPES.find((t) => t.name === name);
  if (!T) {
    const s = { ...VEHICLE_SPECS[name], ...o };
    T = { name, L: s.L, W: s.W, H: s.H, Hc: s.Hc, WB: s.WB, amax: o.amax ?? 2.0, share: o.share ?? 0, pal: o.pal ?? 'car' };
    TRAFFIC_TYPES.push(T);
  }
  return T;
}
/**
 * Vehicles per type for a fleet of n (the same split the meshes use). `mix` (opt-in): { typeName: share } replacing
 * those types' shares (e.g. { taxi: 0.3 } for a cab-heavy fleet); the shares are renormalised. Without it: unchanged.
 */
export function typeCounts(n, mix = null) {
  let sh = TRAFFIC_TYPES.map((t) => t.share);
  if (mix) { sh = TRAFFIC_TYPES.map((t) => (Number.isFinite(mix[t.name]) ? Math.max(0, mix[t.name]) : t.share)); const k = 1 / (sh.reduce((a, b) => a + b, 0) || 1); sh = sh.map((v) => v * k); }
  const counts = TRAFFIC_TYPES.map((t, i) => Math.round(sh[i] * n));
  counts[sh.indexOf(Math.max(...sh))] += n - counts.reduce((a, b) => a + b, 0); // the rounding to the largest share
  return counts.map((c) => Math.max(0, c));
}

/**
 * Player footprint for the AI from a getter result / object: AABB {minX..maxZ} | THREE.Vector3 | Object3D | {object3d}.
 * Returns { x, y, z, fx, fz, hl, hw, rx, rz } (half extents along its own forward / right axes) or null.
 */
export function playerInfoFrom(src, out = {}) {
  let r;
  try { r = typeof src === 'function' ? src() : src; } catch { return null; }
  if (!r) return null;
  if (Number.isFinite(r.minX)) {
    out.x = (r.minX + r.maxX) / 2; out.y = r.minY; out.z = (r.minZ + r.maxZ) / 2; out.rx = (r.maxX - r.minX) / 2; out.rz = (r.maxZ - r.minZ) / 2;
    out.fx = 1; out.fz = 0; out.hl = (r.maxX - r.minX) / 2; out.hw = (r.maxZ - r.minZ) / 2;
    return out;
  }
  const o = r.object3d || r;
  const p = o.position || o;
  if (!p || !Number.isFinite(p.x)) return null;
  let fx = 0, fz = -1;
  if (o.quaternion) { _p.set(0, 0, -1).applyQuaternion(o.quaternion); const l = Math.hypot(_p.x, _p.z); if (l > 0.2) { fx = _p.x / l; fz = _p.z / l; } }
  const hl = 2.3, hw = 1.0;
  out.x = p.x; out.y = p.y; out.z = p.z; out.fx = fx; out.fz = fz; out.hl = hl; out.hw = hw;
  out.rx = Math.abs(fx) * hl + Math.abs(fz) * hw; out.rz = Math.abs(fz) * hl + Math.abs(fx) * hw;
  return out;
}

/**
 * Junction signal layout for the sim: one entry per Props signal (`props.signals[i]` <-> `infos[i].si`, the junction
 * Props.buildSignals found): its centre, the two crossing roads' directions (the phase groups) and half widths (the
 * junction's box: a divided road's covers both its crossings). Plain data (structured-cloneable for the worker).
 */
export function buildSignalInfos({ props }) {
  const S = props && props.signals;
  return Array.isArray(S) ? S.map((s, si) => ({ x: s.x, z: s.z, a: s.a, b: s.b, ha: s.ha, hb: s.hb, si, offset: s.offset || 0 })) : [];
}

// ------------------------------------------------------------------ polyline helpers

function cumLen(xs, zs) {
  const n = xs.length, c = new Float64Array(n);
  for (let i = 1; i < n; i++) c[i] = c[i - 1] + Math.hypot(xs[i] - xs[i - 1], zs[i] - zs[i - 1]);
  return c;
}
function cumPts(pts) {
  const c = [0];
  for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return c;
}
function pointAt(pts, cum, s) {
  const n = pts.length;
  if (s <= 0) return [pts[0][0], pts[0][1]];
  if (s >= cum[n - 1]) return [pts[n - 1][0], pts[n - 1][1]];
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cum[mid] <= s) lo = mid; else hi = mid; }
  const t = (s - cum[lo]) / ((cum[lo + 1] - cum[lo]) || 1);
  return [pts[lo][0] + (pts[lo + 1][0] - pts[lo][0]) * t, pts[lo][1] + (pts[lo + 1][1] - pts[lo][1]) * t];
}
function cutPolyline(pts, cum, a, b) {
  const out = [pointAt(pts, cum, a)];
  for (let i = 1; i < pts.length - 1; i++) if (cum[i] > a + 0.05 && cum[i] < b - 0.05) out.push([pts[i][0], pts[i][1]]);
  out.push(pointAt(pts, cum, b));
  return out;
}
/** Offset a polyline to its right (travel direction) by `off` metres using vertex miters. */
function offsetPolyline(pts, off) {
  const n = pts.length, d = [];
  for (let i = 0; i < n - 1; i++) {
    const dx = pts[i + 1][0] - pts[i][0], dz = pts[i + 1][1] - pts[i][1], L = Math.hypot(dx, dz) || 1e-6;
    d.push([dx / L, dz / L]);
  }
  const xs = [], zs = [];
  for (let i = 0; i < n; i++) {
    const a = d[Math.max(0, i - 1)], b = d[Math.min(n - 2, i)];
    let mx = -a[1] - b[1], mz = a[0] + b[0];
    const l = Math.hypot(mx, mz);
    if (l < 1e-3) { mx = -b[1]; mz = b[0]; } else { mx /= l; mz /= l; }
    const k = 1 / Math.max(0.5, mx * -b[1] + mz * b[0]);
    const x = pts[i][0] + mx * k * off, z = pts[i][1] + mz * k * off;
    if (xs.length && i < n - 1) { // drop points that would make the offset line run backwards (tight inner corners)
      const px = xs[xs.length - 1], pz = zs[zs.length - 1];
      if ((x - px) * b[0] + (z - pz) * b[1] < 0.05 && (x - px) * a[0] + (z - pz) * a[1] < 0.05) continue;
    }
    // (and the ones before the end where it would lie behind them: a cut a few cm past a bend's vertex, seen from the
    // outer lanes, turned a lane's last 5 cm back, and with it the turn it makes there into a U-turn)
    if (i === n - 1) while (xs.length > 1 && (x - xs[xs.length - 1]) * a[0] + (z - zs[zs.length - 1]) * a[1] < 0.05) { xs.pop(); zs.pop(); }
    xs.push(x); zs.push(z);
  }
  if (xs.length < 2) { const e = pts[n - 1]; const bb = d[n - 2]; xs.push(e[0] - bb[1] * off); zs.push(e[1] + bb[0] * off); }
  return [xs, zs];
}
/** Point (x, z), unit direction (dx, dz) and baked ground height y (when the lane has one) at arc length s. */
export function sampleLane(L, s, out) {
  const c = L.cum, n = c.length, xs = L.x, zs = L.z;
  if (L.hy) out.y = laneY(L, s);
  if (n < 2) { out.x = xs[0]; out.z = zs[0]; return out; }
  let i;
  if (s <= 0) { i = 0; s = 0; } else if (s >= L.len) { i = n - 2; s = L.len; } else {
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (c[mid] <= s) lo = mid; else hi = mid; }
    i = lo;
  }
  const sl = c[i + 1] - c[i];
  const t = sl > 1e-6 ? (s - c[i]) / sl : 0;
  const dx = xs[i + 1] - xs[i], dz = zs[i + 1] - zs[i];
  out.x = xs[i] + dx * t; out.z = zs[i] + dz * t;
  if (sl > 1e-6) { out.dx = dx / sl; out.dz = dz / sl; }
  return out;
}
/** sampleLane's point and direction for samples that only go up the lane: the search starts at piece i (the last call's, 0 at first). @returns {number} its piece */
function stepLane(L, s, out, i) {
  const c = L.cum, n = c.length, xs = L.x, zs = L.z;
  if (n < 2) { out.x = xs[0]; out.z = zs[0]; return 0; }
  if (s <= 0) { i = 0; s = 0; } else if (s >= L.len) { i = n - 2; s = L.len; } else while (i < n - 2 && c[i + 1] <= s) i++;
  const sl = c[i + 1] - c[i];
  const t = sl > 1e-6 ? (s - c[i]) / sl : 0;
  const dx = xs[i + 1] - xs[i], dz = zs[i + 1] - zs[i];
  out.x = xs[i] + dx * t; out.z = zs[i] + dz * t;
  if (sl > 1e-6) { out.dx = dx / sl; out.dz = dz / sl; }
  return i;
}
/** Baked ground height of lane L at arc length s (linear between the samples). */
function laneY(L, s) {
  const h = L.hy, n = h.length;
  if (n < 2) return h[0];
  let u = s * L.hk;
  if (!(u > 0)) return h[0];
  if (u >= n - 1) return h[n - 1];
  const i = u | 0; u -= i;
  return h[i] + (h[i + 1] - h[i]) * u;
}

// Two paths can overlap on the map while crossing on different decks.
// Require vertical clearance between the two height ranges. Include the
// samples on either side of the overlap to cover the interpolated slope.
function separateLevels(conn, other, s0 = 0, s1 = other.len) {
  const a = conn.hy, b = other.hy;
  let lo = a[0], hi = a[0];
  for (let j = 1; j < a.length; j++) { lo = Math.min(lo, a[j]); hi = Math.max(hi, a[j]); }
  const start = Math.max(0, Math.floor(s0 * other.hk));
  const end = Math.min(b.length - 1, Math.ceil(s1 * other.hk));
  let min = b[start], max = b[start];
  for (let j = start + 1; j <= end; j++) { min = Math.min(min, b[j]); max = Math.max(max, b[j]); }
  return lo - max >= CONF_H || min - hi >= CONF_H;
}

function ptSegD2(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
  let t = L2 > 1e-9 ? ((px - ax) * dx + (pz - az) * dz) / L2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const x = ax + dx * t - px, z = az + dz * t - pz;
  return x * x + z * z;
}
function segSegD2(ax, az, bx, bz, cx, cz, dx, dz) {
  const o1 = (bx - ax) * (cz - az) - (bz - az) * (cx - ax), o2 = (bx - ax) * (dz - az) - (bz - az) * (dx - ax);
  const o3 = (dx - cx) * (az - cz) - (dz - cz) * (ax - cx), o4 = (dx - cx) * (bz - cz) - (dz - cz) * (bx - cx);
  if (((o1 > 0) !== (o2 > 0)) && ((o3 > 0) !== (o4 > 0))) return 0;
  return Math.min(ptSegD2(ax, az, cx, cz, dx, dz), ptSegD2(bx, bz, cx, cz, dx, dz), ptSegD2(cx, cz, ax, az, bx, bz), ptSegD2(dx, dz, ax, az, bx, bz));
}
function polyMinD2(A, B, lim2) {
  let best = Infinity;
  for (let i = 0; i < A.x.length - 1; i++) for (let j = 0; j < B.x.length - 1; j++) {
    const d = segSegD2(A.x[i], A.z[i], A.x[i + 1], A.z[i + 1], B.x[j], B.z[j], B.x[j + 1], B.z[j + 1]);
    if (d < best) { best = d; if (best < lim2) return best; }
  }
  return best;
}
/** The lane of `ls` whose end (atEnd) or start lies nearest to (x, z). */
function nearest(ls, x, z, atEnd) {
  let best = null, bd = Infinity;
  for (const L of ls) { const i = atEnd ? L.x.length - 1 : 0, d = (L.x[i] - x) ** 2 + (L.z[i] - z) ** 2; if (d < bd) { bd = d; best = L; } }
  return best;
}
const lineAngle = (ax, az, bx, bz) => { const d = Math.abs(ax * bx + az * bz); return Math.acos(Math.min(1, d)); };
/** Half width of a road style's lanes (the paved width less parking lanes and shoulders). */
const laneFrame = (st) => Math.max(1.3, st.hw - st.parkW - (st.sh ? (st.sh[0] + st.sh[1]) / 2 : 0));
const laneShift = (st) => st.sh ? (st.sh[0] - st.sh[1]) / 2 : 0;
/** [lanes forward, lanes backward] for a road style (same rule as the lane builder). */
function laneSplit(st) {
  // Keep the painted spacing on wide freeways (Atlanta has up to nine
  // lanes on one carriageway). Retain a bound for bad map data.
  if (st.oneway) return [Math.max(1, Math.min(st.base === 'motorway' ? 12 : 6, st.lanes)), 0];
  const n = Math.max(1, Math.min(4, Math.floor(st.lanes / 2)));
  return [n, n];
}

/** 2D oriented-box overlap (SAT). Boxes: centre, forward unit (fx,fz), half length / half width. */
function obb2(ax, az, afx, afz, ahl, ahw, bx, bz, bfx, bfz, bhl, bhw) {
  const dx = bx - ax, dz = bz - az;
  const axes = _obbAxes;
  axes[0] = afx; axes[1] = afz; axes[2] = -afz; axes[3] = afx; axes[4] = bfx; axes[5] = bfz; axes[6] = -bfz; axes[7] = bfx;
  for (let i = 0; i < 8; i += 2) {
    const ux = axes[i], uz = axes[i + 1];
    const ra = ahl * Math.abs(afx * ux + afz * uz) + ahw * Math.abs(-afz * ux + afx * uz);
    const rb = bhl * Math.abs(bfx * ux + bfz * uz) + bhw * Math.abs(-bfz * ux + bfx * uz);
    if (Math.abs(dx * ux + dz * uz) > ra + rb) return false;
  }
  return true;
}
const _obbAxes = new Float64Array(8);
const wrapPi = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

// ------------------------------------------------------------------ TrafficSim
export class TrafficSim {
  /**
   * @param {object} o
   * @param {Array} o.roads  TrafficSim.roadsFrom(net) (plain data: pts, st, bridge, hs, filler, name)
   * @param {Array} [o.signals]  buildSignalInfos(...) ([{ x, z, a, b, ha, hb, si, offset }])
   * @param {(x, z, yRef) => number} [o.groundAt]  drivable-surface height (world.getGroundHeight) for the height bake
   * @param {{heights: Float32Array, index: Uint32Array}} [o.baked]  pre-baked heights (worker) instead of groundAt
   * @param {{x: number, z: number, fx?: number, fz?: number}|null} [o.spawn]  initial centre, optional forward direction
   * @param {number} [o.seed=7]
   * @param {number} [o.count=250]
   * @param {{freeway: number, street: number}|null} [o.density]  cars per lane-km within recycleRadius of the camera,
   *        in place of count
   * @param {Object<string, number>|null} [o.mix]  fleet share per vehicle type, renormalised (null: the default split)
   * @param {number} [o.recycleRadius]  a vehicle farther than this from the view is recycled (m; default 700)
   * @param {number} [o.spawnRadius=620]  recycled vehicles reappear within this distance of the view (m)
   * @param {boolean} [o.anticipate=false]  read bends, passing gaps and player cut-ins before reaching them
   * @param {boolean} [o.populateOnJump=false]  place a fresh local fleet on long fast-travel jumps
   * @param {number} [o.minCars=0]  density floor on sparse networks, subject to available lane length
   * @param {number[][]|null} [o.closures]  closed parts of kerb lanes (header)
   * @param {number[][]|null} [o.closed]  streets shut to traffic (header)
   * @param {{ type: string, role: string, L: number, W: number, H: number, Hc: number, WB: number, every?: number[], first?: number }[]|null} [o.roles]  vehicles with a role (header)
   */
  constructor({ roads = [], signals = [], groundAt = null, baked = null, spawn = null, seed = 7, count = 250, density = null, mix = null, recycleRadius = RECYCLE_R, spawnRadius = 620, anticipate = false, populateOnJump = false, minCars = 0, closures = null, closed = null, roles = null } = {}) {
    // opt-in area (a walking game keeps the fleet close): vehicles beyond recycleRadius (m from the camera) respawn
    // 110..spawnRadius m away; the initial spread is 14..spawnRadius around the spawn. Defaults: 700 / 620 as before
    this.recycleR = recycleRadius; this.spawnR = spawnRadius;
    this.anticipate = anticipate;
    this.populateOnJump = populateOnJump;
    this.minCars = Math.max(0, minCars);
    this.closures = closures; this.closed = closed; this.roles = roles || []; this._sirens = 0;
    for (const R of this.roles) addTrafficType(R.type, R);
    this.density = density || null;
    this.mix = mix || null; // opt-in fleet mix ({ taxi: 0.3, ... }, see typeCounts); null = TRAFFIC_TYPES shares
    this.roads = roads; this.sigInfos = signals; this.groundAt = groundAt; this.baked = baked;
    this.spawn = spawn || { x: 0, z: 0 };
    this.seed = seed;
    this.target = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 250;
    this.count = 0;
    this.rnd = mulberry32((seed * 2654435761) ^ 0x7a3f19);
    this.sigState = new Uint8Array(Math.max(1, signals.reduce((m, f) => Math.max(m, (f.si | 0) + 1), 0))).fill(SIG_UNKNOWN);
    this.time = 0;
    this.sigEntries = 0; this.redEntries = 0;
    this._player = null; this._plOut = {}; this._pl = null;
    this._plV = { x: 0, z: 0, px: 0, pz: 0, ok: false }; // the player's velocity, from its positions between updates
    this.lanes = [];
    this.nodes = [];
    this.vehicles = [];
    this._touched = [];
    this._grid = new Map();
    this._gridKeys = [];
    this._frustum = new THREE.Frustum();
    this._hasFrustum = false;
    this._cam = new THREE.Vector3(0, 30, 0);
    this._lk = [0, 0]; this._have = [0, 0]; this._wantN = [0, 0, Infinity, Infinity]; this._grow = false;
    this._ringC = { x: 0, z: 0, r0: -1, r1: -1, ids: [[], []] };
    this.stats = {};
  }

  /**
   * Drivable roads of a RoadNetwork as plain data (the graph input; also what the worker receives). A road's traffic
   * polyline (tpts / ths: RoadNetwork.trafficPath) replaces its centre line: the lane frame where a lane opens or
   * closes, and a ramp's path along its acceleration / deceleration lane into the main road. On hilly maps,
   * terrainHeights lets a bridge meet its approach above sea level without joining the streets underneath it.
   */
  static roadsFrom(net, terrainHeights = false) {
    const out = [];
    for (const R of (net && net.list) || []) {
      const st = R.st;
      if (!st || st.minor || !DRIVABLE.has(st.base) || !R.pts || R.pts.length < 2 || (R.tpts && R.tpts.length < 2)) continue; // (tpts []: closed, Edges.js)
      // Use the same elevation reference on both sides of a bridge landing.
      // A clipped or tapered traffic path may have different points from the road.
      const pts = R.tpts || R.pts;
      let hs = null;
      if (R.bridge) hs = R.ths || R.hs || null;
      else if (terrainHeights && !net.cut && pts === R.pts && R.hs) hs = R.hs;
      else if (net.cut || terrainHeights) hs = pts.map((p) => net.gh(p[0], p[1]));
      const road = {
        pts, bridge: !!R.bridge, hs, filler: !!R.filler, name: R.name,
        st: { minor: st.minor, base: st.base, hw: st.hw, parkW: st.parkW, sh: st.sh, lanes: st.lanes, oneway: st.oneway, link: st.link, markings: st.markings },
      };
      if (R.taper?.pts !== pts) { out.push(road); continue; }
      const { runs, lanePts, rampStart, rampEnd } = R.taper;
      if (R.taper.hs) { road.hs = R.taper.hs; road.onDeck = true; } // (a ground ramp's path along a deck)
      if (!runs) { out.push({ ...road, lanePts, rampStart, rampEnd }); continue; }
      // Split where a full lane opens or closes. Keep the surviving
      // centres fixed by counting the unavailable strip as shoulder.
      for (const { start, end, left, right } of runs) {
        const sh = [st.sh[0] + left * st.laneW, st.sh[1] + right * st.laneW];
        out.push({ ...road, ...(rampStart && !start && { rampStart }), ...(rampEnd && end === pts.length - 1 && { rampEnd }), pts: pts.slice(start, end + 1), lanePts: lanePts.slice(start, end + 1), hs: road.hs && road.hs.slice(start, end + 1),
          st: { ...road.st, lanes: st.lanes - left - right, sh } });
      }
    }
    return out;
  }

  /** Player for the AI: info object { x, y, z, fx, fz, hl, hw, rx, rz } (playerInfoFrom), a getter / Object3D, or null. */
  setPlayer(p) { this._player = p || null; }
  /** Camera position (+ optional view-projection matrix elements for out-of-view respawns). */
  setView(x, y, z, pv) {
    this._cam.set(x, y, z);
    if (pv) { _pm.fromArray(pv); this._frustum.setFromProjectionMatrix(_pm); this._hasFrustum = true; }
  }
  /** Copy the rendered signal phases (Props.signals[].state) into sigState. */
  readSignals(signals) {
    const S = this.sigState, n = Math.min(S.length, signals ? signals.length : 0);
    for (let i = 0; i < n; i++) { const st = signals[i].state; S[i] = st >= 0 && st < 255 ? st : SIG_UNKNOWN; }
  }

  build() {
    if (!this.roads.length || !this.target) return false;
    const t0 = performance.now();
    this._buildGraph();
    if (this.anticipate) this._previewLanes();
    const t1 = performance.now();
    // Conflict checks use the same sampled heights in the host and worker.
    if (this.baked) this._attachHeights(this.baked); else this._bakeHeights();
    const t2 = performance.now();
    this._buildConflicts();
    this._buildZones();
    this._laneHash = null; // the placement grid is only needed while building
    const t3 = performance.now();
    this._buildControls();
    if (this.closures) this._closeLanes();
    this._buildSpawnPoints();
    this._buildArea();
    this._buildVehicles();
    this._spawnInitial();
    this.stats.buildMs = Math.round(performance.now() - t0);
    this.stats.graphMs = Math.round(t1 - t0 + t3 - t2);
    this.stats.heightMs = Math.round(t2 - t1);
    return true;
  }


  // ================================================================ lane graph
  _buildGraph() {
    const roads = this.roads;
    // ---- snap vertices (height-aware so decks don't join the streets below)
    const SN2 = 1.6 * 1.6, cell = 4, P = [], grid = new Map();
    const snap = (x, z, h, interior) => {
      const i0 = Math.floor(x / cell), k0 = Math.floor(z / cell);
      let best = -1, bd = SN2;
      for (let di = -1; di <= 1; di++) for (let dk = -1; dk <= 1; dk++) {
        const a = grid.get(ckey(i0 + di, k0 + dk)); if (!a) continue;
        for (const id of a) {
          const p = P[id]; if (Math.abs(p.h - h) > 1.2) continue;
          const d2 = (p.x - x) ** 2 + (p.z - z) ** 2;
          // The first samples after a freeway fork can still lie inside
          // the snap radius. Joining the roads again here creates a false
          // crossing and forces every through lane to turn into the ramp.
          // Keep actual shared vertices and all endpoint connections.
          if (d2 > 0.2 ** 2 && interior && p.interior && interior !== p.interior) continue;
          if (d2 < bd) { bd = d2; best = id; }
        }
      }
      if (best < 0) {
        best = P.length; P.push({ x, z, h, n: 0, last: -1, self: 0, node: -1, interior });
        const k = ckey(i0, k0); let a = grid.get(k); if (!a) { a = []; grid.set(k, a); } a.push(best);
      }
      return best;
    };
    const rv = roads.map((R, ri) => {
      const ids = [];
      const kind = R.st.base === 'motorway' ? (R.st.link ? 2 : 1) : 0;
      for (let i = 0; i < R.pts.length; i++) {
        const h = R.hs ? R.hs[i] || 0 : 0;
        const interior = i > 0 && i < R.pts.length - 1 ? kind : 0;
        const id = snap(R.pts[i][0], R.pts[i][1], h, interior), p = P[id];
        const adjacent = ids.length && ids[ids.length - 1].id === id;
        if (!interior) p.interior = 0;
        // Nearby samples of one motorway segment collapse into one
        // point. Only a later return to it creates a self-intersection.
        if (p.last !== ri) { p.n++; p.last = ri; }
        else if (!kind || !adjacent) p.self++;
        if (adjacent) continue;
        ids.push({ id, i });
      }
      return ids;
    });
    const nodes = this.nodes;
    const nodeOf = (id) => { const p = P[id]; if (p.node < 0) { p.node = nodes.length; nodes.push({ id: nodes.length, x: p.x, z: p.z, h: p.h, ends: [], inc: [], out: [], conns: [], sig: null }); } return nodes[p.node]; };
    // ---- edges
    const edges = this.edges = [];
    roads.forEach((R, ri) => {
      const ids = rv[ri];
      if (ids.length < 2) return;
      const st = R.st;
      const isNode = (k) => k === 0 || k === ids.length - 1 || P[ids[k].id].n >= 2 || P[ids[k].id].self > 0;
      let start = 0;
      for (let k = 1; k < ids.length; k++) {
        if (!isNode(k)) continue;
        const a = nodeOf(ids[start].id), b = nodeOf(ids[k].id);
        // The graph uses shared nodes. Offset a motorway's lane frame at
        // the join only after snapping it to the adjoining carriageway.
        const pts = [R.lanePts?.[ids[start].i] || [a.x, a.z]];
        const hs = (R.bridge || R.onDeck) && R.hs ? [P[ids[start].id].h] : null; // the deck profile (height reference for the bake)
        for (let q = start + 1; q < k; q++) { const i = ids[q].i, v = R.lanePts?.[i] || R.pts[i]; pts.push([v[0], v[1]]); if (hs) hs.push(R.hs[i] || 0); }
        pts.push(R.lanePts?.[ids[k].i] || [b.x, b.z]);
        if (hs) hs.push(P[ids[k].id].h);
        const cum = cumPts(pts), len = cum[cum.length - 1];
        // The last diagonal of an auxiliary lane ties its graph to the
        // freeway centre line. Start the turn at the last parallel sample.
        // A width-based trim alone can send cars into an interior lane.
        const trimA = R.rampStart && !start && pts.length > 2 ? cum[1] : 0;
        const trimB = R.rampEnd && k === ids.length - 1 && pts.length > 2 ? len - cum[cum.length - 2] : 0;
        start = k;
        if (len < 0.4 || (a === b && len < 8)) continue;
        const e = {
          id: edges.length, pts, cum, len, a, b, st, bridge: !!R.bridge, onDeck: !!R.onDeck, filler: !!R.filler,
          rank: RANK[st.base] ?? 1, hw: st.hw,
          v0: R.filler ? 12 : (st.link ? Math.min(17, (SPEED[st.base] || 11) * 0.8) : (SPEED[st.base] || 11)) * (R.bridge && st.base === 'motorway' ? 1.05 : 1),
          trimA, trimB, name: R.name, hs,
        };
        edges.push(e);
        const dA = Math.min(6, len * 0.5), pA = pointAt(pts, cum, dA), pB = pointAt(pts, cum, len - dA);
        const ua = [pA[0] - a.x, pA[1] - a.z], ub = [pB[0] - b.x, pB[1] - b.z];
        const la = Math.hypot(ua[0], ua[1]) || 1, lb = Math.hypot(ub[0], ub[1]) || 1;
        a.ends.push({ e, start: true, dx: ua[0] / la, dz: ua[1] / la });
        b.ends.push({ e, start: false, dx: ub[0] / lb, dz: ub[1] / lb });
      }
    });
    // ---- trims: pull lane ends back from crossings (to the painted stop line where there is one)
    for (const n of nodes) {
      if (n.ends.length < 2) continue;
      for (const end of n.ends) {
        let r = 0, acute = 0;
        for (const o of n.ends) {
          if (o === end) continue;
          if (lineAngle(end.dx, end.dz, o.dx, o.dz) > 0.45) r = Math.max(r, o.e.hw);
          else if (end.dx * o.dx + end.dz * o.dz > 0) { // acute merge / diverge: lanes overlap until the roads separate
            const sa = Math.sin(Math.acos(Math.min(1, end.dx * o.dx + end.dz * o.dz)));
            acute = Math.max(acute, Math.min(28, (end.e.hw + o.e.hw + 0.6) / Math.max(0.25, sa)));
          }
        }
        let t = 0;
        if (r > 0) t = n.ends.length >= 3 ? r + (end.e.st.markings === 1 ? 4.4 : 0.8) : r * 0.8;
        t = Math.max(t, acute);
        if (n.ends.length === 2 && r === 0 && !acute) { // a continuation: taper changes over the connector
          const o = n.ends[0] === end ? n.ends[1] : n.ends[0];
          const dl = Math.abs(laneSplit(end.e.st)[end.start ? 1 : 0] - laneSplit(o.e.st)[o.start ? 0 : 1]) + Math.abs(laneSplit(end.e.st)[end.start ? 0 : 1] - laneSplit(o.e.st)[o.start ? 1 : 0]);
          if (dl > 0) t = Math.min(16, 8 + 4 * dl);
          else {
            // A shoulder can end without losing a lane. Taper the shift
            // so each car stays clear of the neighboring lane.
            // On a bend the inner lane ends overlap by up to the half
            // width times the sine of the deflection. Leave room for a
            // forward curve there and keep the middle of short sections.
            const a = end.e.st, b = o.e.st;
            if (end.start !== o.start && a.oneway && b.oneway &&
                a.base === 'motorway' && b.base === 'motorway' && !a.link && !b.link) {
              const shift = Math.abs(laneFrame(a) - laneFrame(b)) + Math.abs(laneShift(a) - laneShift(b));
              const overlap = Math.max(a.hw, b.hw) * Math.abs(end.dx * o.dz - end.dz * o.dx);
              if (shift > 0.05 || overlap > 1e-3) t = Math.min(end.e.len / 3, shift > 0.05 ? 9 : 1 + overlap);
            }
          }
        }
        end.trim = t;
        if (end.start) end.e.trimA = Math.max(end.e.trimA, t); else end.e.trimB = Math.max(end.e.trimB, t);
      }
    }
    // ---- lanes
    const lanes = this.lanes;
    for (const e of edges) {
      let tA = e.trimA, tB = e.trimB;
      const avail = Math.max(0, e.len - 1.2);
      if (tA + tB > avail) { const k = avail / (tA + tB); tA *= k; tB *= k; }
      const centre = cutPolyline(e.pts, e.cum, tA, e.len - tB);
      const st = e.st, ch = laneFrame(st), f = laneShift(st);
      let nf, nb, w;
      [nf, nb] = laneSplit(st);
      w = st.oneway ? (2 * ch) / nf : ch / nf;
      const mk = (pts, from, to, k, n, off, fwd) => {
        const [xs, zs] = offsetPolyline(pts, off);
        const cum = cumLen(xs, zs);
        const L = {
          id: lanes.length, conn: false, x: xs, z: zs, cum, len: cum[cum.length - 1], edge: e, fwd, k, n,
          from, to, v0: e.v0, rank: e.rank, bridge: e.bridge, outs: [], ctrl: CTRL_NONE, sig: null, grp: 0,
          occ: 0, veh: [], endTrim: fwd ? tB : tA, wid: w,
        };
        lanes.push(L); from.out.push(L); to.inc.push(L);
        return L;
      };
      for (let k = 0; k < nf; k++) mk(centre, e.a, e.b, k, nf, st.oneway ? f - ch + (k + 0.5) * w : (k + 0.5) * w, true);
      if (nb) {
        const rev = centre.slice().reverse();
        for (let k = 0; k < nb; k++) mk(rev, e.b, e.a, k, nb, (k + 0.5) * w, false);
      }
    }
    this.laneCount = lanes.length;
    this._dedupeLanes();
    if (this.closed) for (const L of lanes) { const e = L.edge, [x, z] = pointAt(e.pts, e.cum, e.len / 2); if (this.closed.some((c) => (x - c[0]) ** 2 + (z - c[1]) ** 2 < c[2] * c[2])) L.off = true; }
    // ---- connectors
    let nConn = 0;
    for (const n of nodes) {
      if (!n.inc.length || !n.out.length) continue;
      // outgoing lanes grouped by (edge, direction), sorted by k
      const groups = new Map();
      for (const L of n.out) { if (L.off) continue; const key = L.edge.id * 2 + (L.fwd ? 1 : 0); let g = groups.get(key); if (!g) { g = []; groups.set(key, g); } g.push(L); }
      for (const g of groups.values()) g.sort((a, b) => a.k - b.k);
      for (const Li of n.inc) {
        if (Li.off) continue;
        const ni = Li.x.length;
        let dix = Li.x[ni - 1] - Li.x[ni - 2], diz = Li.z[ni - 1] - Li.z[ni - 2];
        const dl = Math.hypot(dix, diz) || 1; dix /= dl; diz /= dl;
        const opts = [];
        for (const g of groups.values()) {
          const Lo = g[0];
          let dox = Lo.x[1] - Lo.x[0], doz = Lo.z[1] - Lo.z[0];
          const ol = Math.hypot(dox, doz) || 1; dox /= ol; doz /= ol;
          const a = Math.atan2(dix * doz - diz * dox, dix * dox + diz * doz);
          const sameEdge = Lo.edge === Li.edge && Lo.fwd !== Li.fwd;
          const turn = sameEdge || Math.abs(a) > 2.55 ? 'U' : Math.abs(a) < 0.6 ? 'S' : a > 0 ? 'R' : 'L';
          opts.push({ g, turn, a });
        }
        const lanePermits = (t) => Li.n === 1 || t === 'S' || (t === 'R' && Li.k === Li.n - 1) || (t === 'L' && Li.k === 0);
        // a ramp leaving a freeway (link from a non-link) is taken only from the lane nearest to it
        const exitOk = (g) => !g[0].edge.st.link || Li.edge.st.link || Li.n === 1 || nearest(n.inc.filter((L) => !L.off && L.edge === Li.edge && L.fwd === Li.fwd), g[0].x[0], g[0].z[0], true) === Li;
        let use = opts.filter((o) => o.turn !== 'U' && lanePermits(o.turn) && exitOk(o.g)), forced = false;
        if (!use.length) { use = opts.filter((o) => o.turn !== 'U'); forced = true; }
        if (!use.length) { use = opts; forced = false; }
        const nonU = opts.filter((o) => o.turn !== 'U').length;
        for (const o of use) {
          const g = o.g, no = g.length;
          let kk;
          if ((forced || nonU === 1) && o.turn !== 'U') kk = g.indexOf(nearest(g, Li.x[ni - 1], Li.z[ni - 1], false)); // only way on: the lane ahead (lanes that open / close, merges)
          else if (o.turn === 'R') kk = no - 1;
          else if (o.turn === 'L' || o.turn === 'U') kk = 0;
          else kk = Math.max(0, Math.min(no - 1, Math.round(((Li.k + 0.5) * no) / Li.n - 0.5)));
          this._makeConnector(n, Li, g[kk], o.turn, o.a);
          nConn++;
        }
      }
    }
    this.stats.nodes = nodes.length; this.stats.edges = edges.length; this.stats.lanes = this.laneCount; this.stats.connectors = nConn;
  }

  /** Disable lanes that run on top of another edge's lane for most of their length (duplicate OSM carriageways). */
  _dedupeLanes() {
    const lanes = this.lanes, cell = 8, H = new Map();
    for (const L of lanes) {
      for (let i = 0; i < L.x.length - 1; i++) {
        const sl = L.cum[i + 1] - L.cum[i];
        const i0 = Math.floor((Math.min(L.x[i], L.x[i + 1]) - 3) / cell), i1 = Math.floor((Math.max(L.x[i], L.x[i + 1]) + 3) / cell);
        const k0 = Math.floor((Math.min(L.z[i], L.z[i + 1]) - 3) / cell), k1 = Math.floor((Math.max(L.z[i], L.z[i + 1]) + 3) / cell);
        if (!(sl > 1e-3)) continue;
        for (let a = i0; a <= i1; a++) for (let b = k0; b <= k1; b++) {
          const k = ckey(a, b); let arr = H.get(k); if (!arr) { arr = []; H.set(k, arr); } arr.push(L.id, i);
        }
      }
    }
    this._laneHash = H; this._laneCell = cell;
    const score = (L) => L.rank * 100 + L.edge.st.lanes * 10 + Math.min(9, L.len / 50);
    let off = 0;
    for (const L of lanes) {
      if (L.len < 12) continue;
      let hits = 0, tot = 0;
      const votes = new Map();
      for (let s = 2; s < L.len - 2; s += 4) {
        sampleLane(L, s, P0); tot++;
        const arr = H.get(ckey(Math.floor(P0.x / cell), Math.floor(P0.z / cell)));
        if (!arr) continue;
        let hit = -1;
        for (let j = 0; j < arr.length && hit < 0; j += 2) {
          const M = lanes[arr[j]]; if (M.edge === L.edge || M.off) continue;
          const i = arr[j + 1];
          const dx = M.x[i + 1] - M.x[i], dz = M.z[i + 1] - M.z[i], l = Math.hypot(dx, dz) || 1;
          if (Math.abs((dx * P0.dx + dz * P0.dz) / l) < 0.8) continue;
          // Only count overlap along the other lane. On a 16 m section
          // two of four samples can be within 2.2 m of the *ends* of its
          // neighbours, cutting every lane of a continuous road.
          const along = (P0.x - M.x[i]) * dx + (P0.z - M.z[i]) * dz;
          if ((i === 0 && along < 0) || (i === M.x.length - 2 && along > l * l)) continue;
          if (ptSegD2(P0.x, P0.z, M.x[i], M.z[i], M.x[i + 1], M.z[i + 1]) < 2.2 * 2.2) hit = M.id;
        }
        if (hit >= 0) { hits++; votes.set(hit, (votes.get(hit) || 0) + 1); }
      }
      if (!tot || hits / tot < 0.5) continue;
      let other = -1, best = 0;
      for (const [id, c] of votes) if (c > best) { best = c; other = id; }
      const M = lanes[other];
      if (score(L) <= score(M)) { L.off = true; off++; }
    }
    this.stats.lanesOff = off;
  }

  /** Conflict sets between connectors whose swept paths come within CONF_D (also across nearby nodes). */
  _buildConflicts() {
    const cs = this.lanes.filter((l) => l.conn), cell = 24, H = new Map();
    for (const c of cs) {
      let a = Infinity, b = -Infinity, d = Infinity, e = -Infinity;
      for (let i = 0; i < c.x.length; i++) { a = Math.min(a, c.x[i]); b = Math.max(b, c.x[i]); d = Math.min(d, c.z[i]); e = Math.max(e, c.z[i]); }
      c.bb = [a - CONF_D, b + CONF_D, d - CONF_D, e + CONF_D];
      for (let i = Math.floor(c.bb[0] / cell); i <= Math.floor(c.bb[1] / cell); i++) for (let k = Math.floor(c.bb[2] / cell); k <= Math.floor(c.bb[3] / cell); k++) {
        const key = ckey(i, k); let arr = H.get(key); if (!arr) { arr = []; H.set(key, arr); } arr.push(c);
      }
    }
    const seen = new Set(), D2 = CONF_D * CONF_D;
    let n = 0;
    for (const arr of H.values()) {
      for (let i = 0; i < arr.length; i++) for (let j = i + 1; j < arr.length; j++) {
        let A = arr[i], B = arr[j];
        if (A.id > B.id) { const t = A; A = B; B = t; }
        const key = A.id * 65536 + B.id;
        if (seen.has(key)) continue;
        seen.add(key);
        if (A.src === B.src || A.dst === B.src || B.dst === A.src) continue; // same source (car-following) / sequential
        if (A.bb[1] < B.bb[0] || B.bb[1] < A.bb[0] || A.bb[3] < B.bb[2] || B.bb[3] < A.bb[2]) continue;
        // straight pairs: centrelines 2.5 m apart are fine; turning bodies sweep wider
        const dd = A.turn === 'S' && B.turn === 'S' ? 2.5 * 2.5 : D2;
        if (A.dst !== B.dst && (polyMinD2(A, B, dd) >= dd || separateLevels(A, B))) continue;
        A.conf.push(B.id); B.conf.push(A.id); n++;
      }
    }
    this.stats.conflicts = n;
  }

  /** Stretches of plain lanes swept by connectors of other roads (messy multi-way junctions). */
  _buildZones() {
    const lanes = this.lanes, H = this._laneHash, cell = this._laneCell, D2 = CONF_D * CONF_D;
    let n = 0;
    for (const C of lanes) {
      if (!C.conn) continue;
      C.lz = [];
      const hit = new Map();
      for (let j = 0; j < C.x.length - 1; j++) {
        const i0 = Math.floor((Math.min(C.x[j], C.x[j + 1]) - CONF_D) / cell), i1 = Math.floor((Math.max(C.x[j], C.x[j + 1]) + CONF_D) / cell);
        const k0 = Math.floor((Math.min(C.z[j], C.z[j + 1]) - CONF_D) / cell), k1 = Math.floor((Math.max(C.z[j], C.z[j + 1]) + CONF_D) / cell);
        for (let a = i0; a <= i1; a++) for (let b = k0; b <= k1; b++) {
          const arr = H.get(ckey(a, b)); if (!arr) continue;
          for (let q = 0; q < arr.length; q += 2) {
            const M = lanes[arr[q]];
            if (M.off || M.id === C.src || M.id === C.dst) continue;
            const i = arr[q + 1];
            if (segSegD2(C.x[j], C.z[j], C.x[j + 1], C.z[j + 1], M.x[i], M.z[i], M.x[i + 1], M.z[i + 1]) >= D2) continue;
            let r = hit.get(M.id); if (!r) { r = [Infinity, -Infinity]; hit.set(M.id, r); }
            r[0] = Math.min(r[0], M.cum[i]); r[1] = Math.max(r[1], M.cum[i + 1]);
          }
        }
      }
      for (const [id, r] of hit) {
        const M = lanes[id];
        if (r[1] < 2.5) continue; // grazes the very start of a lane (exit of the same junction): ignore
        if (separateLevels(C, M, r[0], r[1])) continue;
        const z = { lane: M, conn: C, s0: Math.max(0, r[0]), s1: Math.min(M.len, r[1]) };
        C.lz.push(z);
        (M.zones || (M.zones = [])).push(z);
        n++;
      }
    }
    this.stats.zones = n;
  }

  _makeConnector(node, Li, Lo, turn, ang) {
    const ni = Li.x.length;
    const x0 = Li.x[ni - 1], z0 = Li.z[ni - 1], x3 = Lo.x[0], z3 = Lo.z[0];
    let d0x = x0 - Li.x[ni - 2], d0z = z0 - Li.z[ni - 2]; const l0 = Math.hypot(d0x, d0z) || 1; d0x /= l0; d0z /= l0;
    let d3x = Lo.x[1] - x3, d3z = Lo.z[1] - z3; const l3 = Math.hypot(d3x, d3z) || 1; d3x /= l3; d3z /= l3;
    const dist = Math.hypot(x3 - x0, z3 - z0);
    const xs = [], zs = [];
    if (dist < 0.6) { xs.push(x0, x3); zs.push(z0, z3); if (dist < 1e-3) { xs[1] += d3x * 0.05; zs[1] += d3z * 0.05; } }
    else {
      const h = turn === 'U' ? Math.max(3, dist * 0.9) : dist * 0.42;
      const x1 = x0 + d0x * h, z1 = z0 + d0z * h, x2 = x3 - d3x * h, z2 = z3 - d3z * h;
      const segs = Math.max(2, Math.min(10, Math.ceil(dist / 2.2)));
      for (let i = 0; i <= segs; i++) {
        const t = i / segs, u = 1 - t;
        const b0 = u * u * u, b1 = 3 * u * u * t, b2 = 3 * u * t * t, b3 = t * t * t;
        xs.push(b0 * x0 + b1 * x1 + b2 * x2 + b3 * x3); zs.push(b0 * z0 + b1 * z1 + b2 * z2 + b3 * z3);
      }
    }
    const cum = cumLen(xs, zs), len = cum[cum.length - 1];
    let v0 = Math.min(Li.v0, Lo.v0);
    const turnA = Math.abs(ang);
    if (turnA > 0.2 && len > 1) v0 = Math.min(v0, Math.max(3.5, Math.sqrt(2.6 * (len / turnA))));
    if (turn !== 'S') v0 = Math.min(v0, turn === 'U' ? 4 : 8);
    const c = {
      id: this.lanes.length, conn: true, x: xs, z: zs, cum, len, node, src: Li.id, dst: Lo.id, turn, w: TURN_W[turn],
      v0, rank: Lo.rank, bridge: Li.bridge || Lo.bridge, conf: [], occ: 0, holders: [], veh: [], outs: [], ctrl: CTRL_NONE,
    };
    this.lanes.push(c);
    Li.outs.push(c.id);
    node.conns.push(c);
    return c;
  }

  _buildControls() {
    const infos = this.sigInfos;
    // a junction node takes the signal whose box it lies in: within both crossing roads' half widths (a divided road's
    // both carriageways) of their centre lines, give or take SIG_BOX m (a side street's junction a few metres along is
    // not part of it)
    for (const n of this.nodes) {
      if (n.ends.length < 3) continue;
      let best = null, bd = Infinity;
      for (const f of infos) {
        const dx = n.x - f.x, dz = n.z - f.z, d = dx * dx + dz * dz;
        if (d < bd && Math.abs(dx * f.a[1] - dz * f.a[0]) <= f.ha + SIG_BOX && Math.abs(dx * f.b[1] - dz * f.b[0]) <= f.hb + SIG_BOX) { bd = d; best = f; }
      }
      n.sig = best;
    }
    // and so does a junction whose road to one in the box is too short to hold a car (MEDIAN_HOLD): no stop line could
    // stand between them
    const join = [];
    for (const L of this.lanes) {
      if (L.conn || L.len >= MEDIAN_HOLD) continue;
      if (!L.from.sig && L.to.sig && L.from.ends.length >= 3) join.push(L.from, L.to.sig);
      if (!L.to.sig && L.from.sig && L.to.ends.length >= 3) join.push(L.to, L.from.sig);
    }
    for (let i = 0; i < join.length; i += 2) join[i].sig = join[i + 1];
    // a way through one junction over such a short lane (a divided road's median) is one movement: the connector into
    // the lane takes on the crossings of those out of it (and of the connectors into the short lanes those lead out of),
    // so a car is let into the first crossing only when the second is clear too and never waits between them, inside
    // the junction, for a car it would cross. Merges (the same lane out) stay with the second crossing: the cars
    // follow each other through it
    const lanes = this.lanes, ins = new Map(); // short lane inside a junction -> the connectors into it
    for (const A of lanes) {
      if (!A.conn) continue;
      const D = lanes[A.dst];
      if (D.len >= MEDIAN_HOLD || !D.from.sig || D.from.sig !== D.to.sig) continue;
      let a = ins.get(D); if (!a) ins.set(D, (a = [])); a.push(A);
    }
    const add = [], pair = (A, K) => { if (K !== A && K.src !== A.src) add.push(A, K); };
    for (const [D, As] of ins) for (const bid of D.outs) for (const kid of lanes[bid].conf) {
      const K = lanes[kid];
      if (K.dst === lanes[bid].dst) continue;
      for (const A of As) { pair(A, K); for (const A2 of ins.get(lanes[K.src]) || []) pair(A, A2); }
    }
    for (let i = 0; i < add.length; i += 2) { const A = add[i], K = add[i + 1]; if (A.conf.indexOf(K.id) < 0) { A.conf.push(K.id); K.conf.push(A.id); } }
    let ns = 0, nst = 0;
    for (const n of this.nodes) {
      if (n.ends.length < 3) continue;
      for (const L of n.inc) {
        if (!(L.endTrim > 0.5) || L.bridge) continue;
        const ni = L.x.length;
        let dx = L.x[ni - 1] - L.x[ni - 2], dz = L.z[ni - 1] - L.z[ni - 2]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        let maxOther = -1; // the highest class of a road crossing this lane here
        for (const o of n.ends) if (o.e !== L.edge && lineAngle(dx, dz, o.dx, o.dz) > 0.45) maxOther = Math.max(maxOther, o.e.rank);
        const f = n.sig;
        // a signal holds every approach but a freeway's own lanes: a trunk road or a ramp stops at the light where a
        // street crosses it (a merge that only falls inside the box, from a cutting below, does not) and its lane can
        // hold a car (not a stub between freeway junctions, too close behind them to stop for it)
        if (f && (L.rank < 5 || (maxOther >= 0 && L.len >= MEDIAN_HOLD && (L.rank < 6 || L.edge.st.link)))) {
          // the stretch between two crossings of one junction (a divided road's median): inside the junction, crossed in
          // one go, unless it holds a car clear of the crossing behind (MEDIAN_HOLD): then a stop line of its own
          if (L.from.sig === f && L.len < MEDIAN_HOLD) continue;
          L.ctrl = CTRL_SIGNAL; L.sig = f;
          L.grp = Math.abs(dx * f.a[0] + dz * f.a[1]) >= Math.abs(dx * f.b[0] + dz * f.b[1]) ? 0 : 1;
          ns++;
          continue;
        }
        // unsignalised crossing: minor approaches stop; low-class equal approaches all-way stop (SF style)
        if (maxOther < 0 || L.rank >= 5) continue;
        if (L.rank < maxOther || (L.rank <= 2 && maxOther <= 2)) { L.ctrl = CTRL_STOP; nst++; }
        else L.ctrl = CTRL_YIELD;
      }
    }
    this.stats.signals = infos.length; this.stats.signalLanes = ns; this.stats.stopLanes = nst;
  }

  // ================================================================ spawn points
  /** The closures on the lanes: L.shut { s0, s1, to } on a closed one, L.zip on the lane its cars move over to. */
  _closeLanes() {
    let n = 0, skipped = 0;
    const cell = 64, H = new Map();
    for (const c of this.closures) { const k = ckey(Math.floor(c[0] / cell), Math.floor(c[1] / cell)); let a = H.get(k); if (!a) H.set(k, (a = [])); a.push(c); }
    for (const L of this.lanes) {
      if (L.conn || L.off) continue;
      const near = new Set();
      for (let s = 0; s <= L.len + 20; s += 40) { sampleLane(L, Math.min(s, L.len), P0); const i = Math.floor(P0.x / cell), k = Math.floor(P0.z / cell); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const c of H.get(ckey(i + a, k + b)) || []) near.add(c); }
      for (const c of near) {
        let s0 = Infinity, s1 = -Infinity;
        for (let s = 0; s <= L.len; s += 1) {
          sampleLane(L, s, P0);
          const dx = P0.x - c[0], dz = P0.z - c[1];
          if (Math.abs(dx * c[2] + dz * c[3]) < c[4] && Math.abs(dz * c[2] - dx * c[3]) < c[5]) { s0 = Math.min(s0, s); s1 = s; }
        }
        if (s1 < s0) continue;
        const free = (k) => this.lanes.find((M) => M.edge === L.edge && M.fwd === L.fwd && M.k === k && !M.off && !M.shut && !M.conn);
        const to = free(L.k - 1) || free(L.k + 1);
        if (!to || L.shut || s0 < 12) { skipped++; continue; }
        L.shut = { s0, s1, to: to.id }; (to.zip ||= []).push(L.id); n++;
      }
    }
    this.stats.shut = n; this.stats.shutSkipped = skipped;
  }

  _buildSpawnPoints() {
    const sp = this.spawnPts = [];
    this._spGrid = new Map(); this._fastGrid = new Map(); // all spawn points / those on freeway (motorway, trunk) lanes
    for (const L of this.lanes) {
      if (L.conn || L.off || L.len < 24 || !L.outs.length) continue;
      for (let s = 8; s < L.len - 14; s += 22) {
        if (L.shut && s > L.shut.s0 - 40 && s < L.shut.s1 + 4) continue;
        sampleLane(L, s, P0);
        const id = sp.length;
        sp.push({ lane: L.id, s, x: P0.x, z: P0.z });
        const k = ckey(Math.floor(P0.x / 64), Math.floor(P0.z / 64));
        let a = this._spGrid.get(k); if (!a) { a = []; this._spGrid.set(k, a); } a.push(id);
        if (L.rank >= 5) { let b = this._fastGrid.get(k); if (!b) { b = []; this._fastGrid.set(k, b); } b.push(id); }
      }
    }
    this.stats.spawnPoints = sp.length;
  }

  _anyNear(x, z, r) {
    const G = this._grid, r2 = r * r;
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let k = Math.floor((z - r) / CELL); k <= Math.floor((z + r) / CELL); k++) {
      const a = G.get(ckey(i, k)); if (!a) continue;
      for (const u of a) if (u.active && (u.x - x) ** 2 + (u.z - z) ** 2 < r2) return true;
    }
    return false;
  }

  _laneFree(lane, s, gap) {
    for (const u of this.lanes[lane].veh) if (Math.abs(u.s - s) < gap + u.L * 0.5) return false;
    return true;
  }

  _visible(x, y, z) {
    const c = this._cam;
    const d2 = (x - c.x) ** 2 + (z - c.z) ** 2;
    if (!this._hasFrustum) return d2 < 340 * 340;
    if (d2 > 2600 * 2600) return false;
    return this._frustum.intersectsSphere(_sph.set(_p.set(x, y + 1.5, z), 9));
  }

  /**
   * The lane metres of each 64 m cell, freeway (rank >= 5) and street (the classes' shares, _want), and the freeway
   * lanes every 4 m in 16 m cells (_onFreeway). With a density the fleet is as large as the busiest place asks (every
   * cell with lanes taken as the camera's), a few spare for the freeway cars in view kept past the radius.
   */
  _buildArea() {
    const G = this._laneM = new Map(), F = this._fwy = new Map();
    for (const L of this.lanes) {
      if (L.off) continue;
      const c = L.rank >= 5 ? 0 : 1;
      if (c && L.conn) continue;
      for (let s = 2, p = 0, kf = NaN, kg = NaN, f = null, g = null; s < L.len; s += 4) { // (f, g: the last samples' cells, mostly this one's)
        p = stepLane(L, s, P0, p);
        if (!c) { const k = ckey(Math.floor(P0.x / 16), Math.floor(P0.z / 16)); if (k !== kf) { kf = k; f = F.get(k); if (!f) F.set(k, (f = [])); } f.push(P0.x, P0.z, P0.dx, P0.dz, L.id, s); }
        if (L.conn) continue;
        const k = ckey(Math.floor(P0.x / 64), Math.floor(P0.z / 64)); if (k !== kg) { kg = k; g = G.get(k); if (!g) G.set(k, (g = [0, 0])); } g[c] += 4;
      }
    }
    const R = this.recycleR, r = Math.ceil(R / 64), O = this._areaOff = [];
    for (let i = -r; i <= r; i++) for (let k = -r; k <= r; k++) if ((i * 64) ** 2 + (k * 64) ** 2 <= R * R) O.push(i, k);
    const d = this.density;
    if (!d) return;
    // the busiest cell's _laneKm: every cell's, so from a table of the cells (their numbers + 1), the same sums in the same order
    let i0 = Infinity, i1 = -Infinity, k0 = Infinity, k1 = -Infinity, n = 0, most = 0;
    for (const key of G.keys()) { const i = Math.floor(key / 8192), k = key % 8192; i0 = Math.min(i0, i); i1 = Math.max(i1, i); k0 = Math.min(k0, k); k1 = Math.max(k1, k); }
    const w = k1 - k0 + 1 + 2 * r, T = new Int32Array(G.size ? (i1 - i0 + 1 + 2 * r) * w : 0), at = new Int32Array(G.size), km = new Float64Array(2 * G.size + 2), to = new Int32Array(O.length / 2);
    for (const [key, a] of G) { at[n] = (Math.floor(key / 8192) - i0 + r) * w + (key % 8192) - k0 + r; km[2 * n + 2] = a[0] / 1000; km[2 * n + 3] = a[1] / 1000; T[at[n]] = ++n; }
    for (let j = 0; j < to.length; j++) to[j] = O[2 * j] * w + O[2 * j + 1];
    for (const c of at) {
      let f = 0, s = 0;
      for (let j = 0; j < to.length; j++) { const q = T[c + to[j]]; if (q) { f += km[2 * q]; s += km[2 * q + 1]; } }
      most = Math.max(most, d.freeway * f + d.street * s);
    }
    this.target = Math.ceil(Math.max(most, this.minCars) * 1.15) + 8;
  }

  /** Lane-km of freeway and street within the recycle radius of 64 m cell (ci, ck): [freeway, street], reused. */
  _laneKm(ci, ck) {
    const G = this._laneM, O = this._areaOff, out = this._lk;
    out[0] = out[1] = 0;
    for (let j = 0; j < O.length; j += 2) { const a = G.get(ckey(ci + O[j], ck + O[j + 1])); if (a) { out[0] += a[0] / 1000; out[1] += a[1] / 1000; } }
    return out;
  }

  /**
   * The cars each class [freeway, street] should have now: the density by the lane-km round the camera, or the count
   * shared by lane-km; never more than the fleet. Recomputed when the camera moved 16 m.
   */
  _want() {
    const c = this._cam, W = this._wantN;
    if ((c.x - W[2]) ** 2 + (c.z - W[3]) ** 2 < 256) return W;
    const lk = this._laneKm(Math.floor(c.x / 64), Math.floor(c.z / 64)), N = this.vehicles.length, d = this.density;
    const f = d ? d.freeway * lk[0] : lk[0] + lk[1] > 0 ? (N * lk[0]) / (lk[0] + lk[1]) : 0, s = d ? d.street * lk[1] : N - f;
    const floor = d ? Math.min(this.minCars, 11 * (lk[0] + lk[1])) : 0;
    const k = Math.min(N, Math.max(floor, f + s)) / (f + s || 1);
    W[0] = f * k; W[1] = s * k; W[2] = c.x; W[3] = c.z;
    return W;
  }

  /** The spawn point ids rmin..rmax m from (cx, cz), per class [freeway, street]; kept while the point moves under 16 m. */
  _ring(cx, cz, rmin, rmax) {
    const R = this._ringC;
    if (R.r0 === rmin && R.r1 === rmax && (cx - R.x) ** 2 + (cz - R.z) ** 2 < 256) return R.ids;
    const ids = R.ids, sp = this.spawnPts, a0 = rmin * rmin, a1 = rmax * rmax;
    ids[0].length = ids[1].length = 0;
    for (let i = Math.floor((cx - rmax) / 64); i <= Math.floor((cx + rmax) / 64); i++) for (let k = Math.floor((cz - rmax) / 64); k <= Math.floor((cz + rmax) / 64); k++) {
      const a = this._spGrid.get(ckey(i, k)); if (!a) continue;
      for (const id of a) { const p = sp[id], d2 = (p.x - cx) ** 2 + (p.z - cz) ** 2; if (d2 >= a0 && d2 <= a1) ids[this.lanes[p.lane].rank >= 5 ? 0 : 1].push(id); }
    }
    Object.assign(R, { x: cx, z: cz, r0: rmin, r1: rmax });
    return ids;
  }

  /**
   * A free spawn point rmin..rmax m from (cx, cz) of class cls (0 freeway, 1 street, -1 either), every point of the
   * ring alike: evenly over the lanes of the area, not evenly in distance (which crowded the cars round the camera);
   * hidden: out of view. null when 36 tries find none.
   */
  _pickSpawn(cx, cz, rmin, rmax, hidden, cls = -1) {
    const ids = this._ring(cx, cz, rmin, rmax), n0 = ids[0].length, sp = this.spawnPts;
    const n = cls < 0 ? n0 + ids[1].length : ids[cls].length;
    for (let t = 0; t < 36 && n; t++) {
      const j = Math.floor(this.rnd() * n), p = sp[cls >= 0 ? ids[cls][j] : j < n0 ? ids[0][j] : ids[1][j - n0]];
      if (hidden && this._visible(p.x, laneY(this.lanes[p.lane], p.s), p.z)) continue;
      if (!this._laneFree(p.lane, p.s, 16) || this._anyNear(p.x, p.z, 25)) continue;
      return p;
    }
    return null;
  }

  /**
   * A spawn point on a freeway lane: `ahead`, AHEAD_R0..AHEAD_R1 m out inside the view, else 110..spawnR m out of view
   * behind the camera. A camera driving a freeway otherwise meets no traffic: respawns go out of view, which on a
   * freeway is mostly the side streets, and the cars ahead pull away. Only with a view frustum (forward: the normal of
   * its near plane).
   */
  _pickFast(cx, cz, ahead) {
    const n = this._frustum.planes[5].normal, sp = this.spawnPts;
    if (Math.hypot(n.x, n.z) < 0.3) return null; // looking down
    const f0 = Math.atan2(n.z, n.x) + (ahead ? 0 : Math.PI), r0 = ahead ? AHEAD_R0 : 110, r1 = ahead ? AHEAD_R1 : this.spawnR;
    for (let t = 0; t < 24; t++) {
      const r = r0 + this.rnd() * (r1 - r0), th = f0 + (this.rnd() - 0.5) * 1.6;
      const a = this._fastGrid.get(ckey(Math.floor((cx + r * Math.cos(th)) / 64), Math.floor((cz + r * Math.sin(th)) / 64)));
      if (!a) continue;
      const p = sp[a[Math.floor(this.rnd() * a.length)]], L = this.lanes[p.lane];
      const d2 = (p.x - cx) ** 2 + (p.z - cz) ** 2;
      if (d2 < r0 * r0 || d2 > r1 * r1 || this._visible(p.x, laneY(L, p.s), p.z) !== ahead) continue;
      if (!this._laneFree(p.lane, p.s, 30) || this._anyNear(p.x, p.z, 8)) continue;
      return p;
    }
    return null;
  }

  /**
   * Whether the player (without one: the camera) drives a freeway lane: within 2.4 m of one across it and 2.5 m of its
   * height (not a street beside or under it), heading along it either way.
   */
  _onFreeway() {
    const pl = this._pl, p = pl || this._cam, i0 = Math.floor(p.x / 16), k0 = Math.floor(p.z / 16);
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let k = k0 - 1; k <= k0 + 1; k++) {
      const a = this._fwy.get(ckey(i, k)); if (!a) continue;
      for (let j = 0; j < a.length; j += 6) {
        const dx = p.x - a[j], dz = p.z - a[j + 1], ux = a[j + 2], uz = a[j + 3];
        if (Math.abs(dx * ux + dz * uz) > 2.1 || Math.abs(dz * ux - dx * uz) > 2.4) continue;
        if (!pl || (Math.abs(pl.fx * ux + pl.fz * uz) > 0.7 && Math.abs(pl.y - laneY(this.lanes[a[j + 4]], a[j + 5])) < 2.5)) return true;
      }
    }
    return false;
  }

  _choose(id) {
    if (id < 0) return -1;
    const L = this.lanes[id];
    if (L.conn) return L.dst;
    const o = L.outs;
    if (!o.length) return -1;
    if (o.length === 1) return o[0];
    let tot = 0;
    for (const c of o) tot += this.lanes[c].w;
    let r = this.rnd() * tot;
    for (const c of o) { r -= this.lanes[c].w; if (r <= 0) return c; }
    return o[o.length - 1];
  }

  _place(v, p) {
    this._releaseAll(v);
    v.off = v.offT = v.offV = v.pull = 0;
    const L = this.lanes[p.lane];
    v.lane = L.id; v.s = p.s; v.prev = -1;
    v.path[0] = this._choose(L.id);
    for (let k = 1; k < PATH_N; k++) v.path[k] = this._choose(v.path[k - 1]);
    v.v = L.v0 * v.drv * (0.55 + this.rnd() * 0.3);
    v.hardT = 0; v.hardBy = null;
    v.acc = 0; v.stopT = 0; v.stopDone = -1; v.sigGo = -1; v.waitT = 0; v.deadT = 0; v.idleT = 0; v.stun = 0; v.brake = 0;
    v.y = laneY(L, p.s); v.respawned = true;
    L.veh.push(v); if (L.veh.length === 1) this._touched.push(L);
    this._pose(v, 0, true);
  }

  // ================================================================ ground heights (baked; the sim never sees the terrain)
  /**
   * Bake every lane's ground height with groundAt(x, z, yRef) (see header): sampled every <= HSTEP_FINE m, then kept at
   * 2x / 4x that spacing where the dropped samples lie within HTOL of the straight line between the kept ones (flat /
   * evenly graded streets), so hills and deck ramps keep the fine samples.
   */
  _bakeHeights() {
    const lanes = this.lanes, nf = new Uint32Array(lanes.length);
    let totalF = 0;
    for (const L of lanes) totalF += (nf[L.id] = L.off ? 1 : 4 * Math.max(1, Math.ceil(L.len / (4 * HSTEP_FINE))) + 1);
    const F = new Float32Array(totalF), off = new Uint32Array(lanes.length);
    let o = 0;
    for (const L of lanes) { off[L.id] = o; L.hy = F.subarray(o, o + nf[L.id]); L.hk = nf[L.id] > 1 ? (nf[L.id] - 1) / L.len : 0; o += nf[L.id]; }
    // plain lanes first (id order), then connectors: a connector's walk starts where its source lane ends
    for (const L of lanes) if (!L.conn && !L.off) this._bakeLane(L);
    for (const L of lanes) if (L.conn) this._bakeLane(L);
    // decimate where linear interpolation reproduces the fine samples
    const fac = new Uint8Array(lanes.length);
    let total = 0;
    for (const L of lanes) {
      const h = L.hy, n = h.length;
      let k = 1;
      if (n > 1) for (const f of [4, 2]) {
        let ok = true;
        for (let a = 0; a + f < n && ok; a += f) for (let j = 1; j < f; j++) { const v = h[a] + ((h[a + f] - h[a]) * j) / f; if (Math.abs(v - h[a + j]) > HTOL) { ok = false; break; } }
        if (ok) { k = f; break; }
      }
      fac[L.id] = k;
      total += n > 1 ? (n - 1) / k + 1 : 1;
    }
    const H = new Float32Array(total), index = new Uint32Array(lanes.length + 1);
    o = 0;
    for (const L of lanes) {
      const src = L.hy, k = fac[L.id], n = src.length > 1 ? (src.length - 1) / k + 1 : 1;
      index[L.id] = o;
      for (let i = 0; i < n; i++) H[o + i] = src[i * k];
      L.hy = H.subarray(o, o + n); L.hk = n > 1 ? (n - 1) / L.len : 0;
      o += n;
    }
    index[lanes.length] = o;
    this.baked = { heights: H, index };
    this.stats.heightSamples = total;
  }

  _bakeLane(L) {
    const G = this.groundAt, h = L.hy, n = h.length, bridge = L.bridge;
    if (!G) { h.fill(0); return; }
    const e = L.conn ? null : L.edge, ref = e && (bridge || e.onDeck) && e.hs ? e : null;
    const back = ref && Math.hypot(L.x[0] - e.pts[0][0], L.z[0] - e.pts[0][1]) > Math.hypot(L.x[0] - e.pts.at(-1)[0], L.z[0] - e.pts.at(-1)[1]);
    let prev = L.conn ? laneY(this.lanes[L.src], this.lanes[L.src].len) : NaN;
    for (let k = 0, p = 0; k < n; k++) {
      const s = n > 1 ? Math.min(L.len, k / L.hk) : 0;
      p = stepLane(L, s, P2, p);
      // the height a vehicle at the previous sample would query (Traffic.js before the bake: getGroundHeight(x, z, y)
      // on bridges, (x, z, y - 1.5) on ground lanes so decks overhead are ignored)
      let yRef;
      if (ref) yRef = edgeRefHeight(ref, P2.x, P2.z, back ? 1 - s / L.len : s / L.len);
      else if (prev === prev) yRef = bridge ? prev : prev - 1.5;
      else yRef = bridge ? undefined : -1e4; // first sample: highest surface on bridges, bare ground otherwise
      let y = G(P2.x, P2.z, yRef);
      if (!Number.isFinite(y)) y = prev === prev ? prev : 0;
      h[k] = y; prev = y;
    }
  }

  /** Use heights baked elsewhere (the main thread bakes, the worker attaches). */
  _attachHeights({ heights, index }) {
    if (!index || index.length !== this.lanes.length + 1) throw new Error(`[TrafficSim] baked heights for ${index ? index.length - 1 : 0} lanes, graph has ${this.lanes.length}`);
    for (const L of this.lanes) {
      const o = index[L.id], n = index[L.id + 1] - o;
      L.hy = heights.subarray(o, o + n); L.hk = n > 1 ? (n - 1) / L.len : 0;
    }
    this.baked = { heights, index };
  }

  /**
   * Dev check of the bake: baked height vs groundAt(x, z, yRef) (as the pre-bake sim queried it at a vehicle axle) every
   * `step` m along every lane. Returns { samples, max, p99, p999, over10cm, worst: { lane, s, x, z, baked, live, bridge } }.
   */
  bakeError(groundAt, step = 0.5) {
    const errs = [], by = {};
    let worst = null;
    for (const L of this.lanes) {
      if (L.off || !L.hy) continue;
      for (let s = 0; s <= L.len; s += step) {
        sampleLane(L, s, P2);
        const yb = laneY(L, s), live = groundAt(P2.x, P2.z, L.bridge || L.edge?.onDeck ? yb : yb - 1.5);
        if (!Number.isFinite(live)) continue;
        const e = Math.abs(yb - live);
        errs.push(e);
        if (e > 0.1) { const k = (L.bridge ? 'bridge' : 'ground') + (L.conn ? 'Conn' : 'Lane'); by[k] = (by[k] || 0) + 1; }
        if (!worst || e > worst.err) worst = { err: e, lane: L.id, conn: !!L.conn, s: +s.toFixed(1), x: +P2.x.toFixed(1), z: +P2.z.toFixed(1), baked: +yb.toFixed(3), live: +live.toFixed(3), bridge: !!L.bridge };
      }
    }
    errs.sort((a, b) => a - b);
    const q = (f) => +errs[Math.min(errs.length - 1, Math.floor(errs.length * f))].toFixed(4);
    return { samples: errs.length, max: q(1), p99: q(0.99), p999: q(0.999), p9999: q(0.9999), over10cm: errs.filter((e) => e > 0.1).length, over10cmBy: by, worst };
  }

  /** Baked ground height on lane `id` at arc length s. */
  laneHeight(id, s) { const L = this.lanes[id]; return L && L.hy ? laneY(L, s) : 0; }

  // ================================================================ signals (same state as props.signals)
  /** 0 red, 1 yellow, 2 green for phase group g (0 = props road A, 1 = road B). */
  _light(info, g) {
    let st = this.sigState[info.si];
    if (st === SIG_UNKNOWN || st === undefined) { const t = (this.time + (info.offset || 0)) % 40; st = t < 16 ? 0 : t < 19 ? 1 : t < 20 ? 2 : t < 36 ? 3 : t < 39 ? 4 : 5; }
    if (st === 0) return g === 0 ? 2 : 0;
    if (st === 1) return g === 0 ? 1 : 0;
    if (st === 3) return g === 0 ? 0 : 2;
    if (st === 4) return g === 0 ? 0 : 1;
    return 0;
  }

  // ================================================================ vehicles
  _buildVehicles() {
    const counts = typeCounts(this.target, this.mix), col = new THREE.Color();
    TRAFFIC_TYPES.forEach((T, ti) => {
      for (let i = 0; i < counts[ti]; i++) {
        pickVehicleColor(this.rnd, T.pal, col);
        const id = this.vehicles.length, lv = pickLivery(T.name, liveryHash(this.seed, id)); // a van's livery (Liveries.js)
        if (lv) liveryColor(T.name, lv, col);
        const rgb = [col.r, col.g, col.b];
        this.vehicles.push({
          id, type: ti, ii: i, L: T.L, W: T.W, Hc: T.Hc, WB: T.WB,
          amax: T.amax * (0.9 + this.rnd() * 0.2), drv: 0.88 + this.rnd() * 0.22, T: HEADWAY * (0.85 + this.rnd() * 0.35),
          lane: -1, prev: -1, s: 0, v: 0, acc: 0, path: new Array(PATH_N).fill(-1), res: [], stopT: 0, stopDone: -1, sigGo: -1, waitT: 0, deadT: 0, idleT: 0, stun: 0,
          x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fx: 0, fz: -1, brake: 0, yawRate: 0, active: false, respawned: false, fadeIn: false,
          box: { minX: 0, minY: -1e4, maxX: 0, maxY: -1e4, minZ: 0, maxZ: 0 }, // overall bounds (quick reject only)
          boxes: Array.from({ length: MAX_SLICES }, () => ({ minX: 0, minY: -1e4, maxX: 0, maxY: -1e4, minZ: 0, maxZ: 0, kind: 'vehicle', id, vx: 0, vz: 0 })),
          nb: 0, dsAcc: 0, hardT: 0, hardBy: null, rgb,
        });
      }
    });
    this.typeCounts = counts;
    const fleet = this.vehicles.length;
    for (const R of this.roles) { // (each of its own dice, so the fleet's stay as they are without them)
      const T = TRAFFIC_TYPES.findIndex((t) => t.name === R.type), D = TRAFFIC_TYPES[T], id = this.vehicles.length, rnd = mulberry32((this.seed * 7919 + id * 104729) >>> 0);
      this.vehicles.push({ id, type: T, ii: 0, L: D.L, W: D.W, Hc: D.Hc, WB: D.WB, amax: R.role === 'siren' ? 2.4 : 1.2, drv: 1, T: 1.1,
        lane: -1, prev: -1, s: 0, v: 0, acc: 0, path: new Array(PATH_N).fill(-1), res: [], stopT: 0, stopDone: -1, sigGo: -1, waitT: 0, deadT: 0, idleT: 0, stun: 0,
        x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fx: 0, fz: -1, brake: 0, yawRate: 0, active: false, respawned: false, fadeIn: false,
        box: { minX: 0, minY: -1e4, maxX: 0, maxY: -1e4, minZ: 0, maxZ: 0 },
        boxes: Array.from({ length: MAX_SLICES }, () => ({ minX: 0, minY: -1e4, maxX: 0, maxY: -1e4, minZ: 0, maxZ: 0, kind: 'vehicle', id, vx: 0, vz: 0 })),
        nb: 0, dsAcc: 0, hardT: 0, hardBy: null, rgb: [1, 1, 1], role: R.role, every: R.every || [60, 120], rnd, waitR: R.first ?? (R.every || [60, 120])[0] * (0.3 + 0.7 * rnd()), ageR: 0, haltAt: 0, haltT: 0 });
    }
    for (const v of this.vehicles) { v.off = 0; v.offT = 0; v.offV = 0; v.pull = 0; }
    // Rendering needs a contiguous block per type. Spawn in proportional order
    // independently, so even sparse outer roads get a mix of models.
    this._spawnOrder = this.roles.length ? this.vehicles.slice(0, fleet) : this.vehicles;
    if (this.density && this.mix) {
      const rank = v => (v.ii + 0.5) / counts[v.type];
      this._spawnOrder = this.vehicles.slice(0, fleet).sort((a,b) => rank(a) - rank(b) || a.id - b.id);
    }
  }

  // Give a newly loaded street a couple of moving cars in view. Use actual
  // safe spawn points, including across bends, and leave braking room. The
  // ordinary recycle path still never introduces a car in front of the player.
  _inFront(sp, cls, distance) {
    if (!Number.isFinite(sp.fx) || !Number.isFinite(sp.fz)) return null;
    const ids = this._ring(sp.x, sp.z, 16, this.spawnR)[cls];
    let best = null, score = Infinity;
    for (const id of ids) {
      const p = this.spawnPts[id], dx = p.x - sp.x, dz = p.z - sp.z;
      const along = dx * sp.fx + dz * sp.fz, side = Math.abs(dx * sp.fz - dz * sp.fx);
      if (along < 32 || along > 135 || side > 4 + 0.16 * along) continue;
      const value = Math.abs(along - distance) + side * 2 + this.rnd() * 12;
      if (value >= score || !this._laneFree(p.lane, p.s, 18) || this._anyNear(p.x, p.z, 25)) continue;
      best = p; score = value;
    }
    return best;
  }

  _startAtPlayer(pl) {
    // A map jump leaves the entire simulation area. Clear old right-of-way
    // claims before reusing the same GPU slots around the destination.
    for (const v of this.vehicles) {
      this._releaseAll(v);
      v.active = v.fadeIn = false;
      v.lane = -1;
    }
    for (const l of this._touched) l.veh.length = 0;
    this._touched.length = 0;
    this._rebuildGrid();
    this._spawnInitial(pl);
  }

  _spawnInitial(sp = this.spawn) {
    // over the lanes round the spawn (camera unknown during load), each class to its share; a count places every car
    const all = !this.density;
    this._cam.set(sp.x, 30, sp.z);
    const left = this._want().slice(0, 2);
    let n = 0;
    for (const v of this._spawnOrder) {
      const k = left[0] >= left[1] ? 0 : 1;
      if (left[k] < 0.5 && !all) break;
      const ahead = this.populateOnJump && n < 2 && this._inFront(sp, k, n ? 94 : 43);
      const p = ahead || this._pickSpawn(sp.x, sp.z, 16, this.spawnR, false, left[k] < 0.5 ? -1 : k) || (all ? this._pickSpawn(sp.x, sp.z, 16, this.spawnR, false, -1) : null);
      if (!p) { left[k] = 0; continue; }
      left[this.lanes[p.lane].rank >= 5 ? 0 : 1]--;
      this._place(v, p);
      v.active = true; n++;
      if (this.populateOnJump) indexVehicle(this._grid, this._gridKeys, v);
    }
    this.count = n;
    if (!this.populateOnJump) this._rebuildGrid();
  }

  // ================================================================ simulation
  /** Advance by dt seconds (sub-stepped at <= 50 ms): AI steps, respawns, poses, collider grid. */
  update(dt, cameraPos) {
    if (!this.vehicles.length) return;
    dt = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), 0.1) : 0;
    if (cameraPos) this._cam.copy(cameraPos);
    this.time += dt;
    const p = this._player;
    this._pl = !p ? null : (typeof p !== 'function' && Number.isFinite(p.hl)) ? p : playerInfoFrom(p, this._plOut);
    // the player's velocity (m/s) from its last position: the traffic follows a moving player as it follows a car
    // (IDM with the leader's speed), not as a standing obstacle; a jump past 60 m/s is a teleport (reset): speed 0
    const pv = this._plV, pl = this._pl;
    if (pl && dt > 0) {
      const vx = (pl.x - pv.px) / dt, vz = (pl.z - pv.pz) / dt, ok = pv.ok && vx * vx + vz * vz < 3600;
      if (this.populateOnJump && pv.ok && !ok && (pl.x - pv.px) ** 2 + (pl.z - pv.pz) ** 2 > this.recycleR ** 2) {
        this._startAtPlayer(pl);
      }
      pv.x = ok ? vx : 0; pv.z = ok ? vz : 0; pv.px = pl.x; pv.pz = pl.z; pv.ok = true;
    } else if (!pl) pv.ok = false;
    if (dt > 0) {
      const n = Math.ceil(dt / 0.05), h = dt / n;
      for (let i = 0; i < n; i++) this._step(h);
    }
    this._recycle();
    if (this.roles.length) this._runRoles(dt);
    for (const v of this.vehicles) {
      if (!v.active) continue;
      const y0 = v.yaw;
      this._pose(v, dt, false);
      v.yawRate = dt > 0 && !v.respawned ? wrapPi(v.yaw - y0) / dt : 0;
    }
    this._rebuildGrid();
  }

  /** Pack every vehicle's pose: POSE_STRIDE floats (x, y, z, yaw, pitch, brake, speed, yaw rate, flags). */
  writePoses(out) {
    const V = this.vehicles, S = POSE_STRIDE;
    for (let i = 0; i < V.length; i++) {
      const v = V[i], o = i * S;
      out[o] = v.x; out[o + 1] = v.y; out[o + 2] = v.z; out[o + 3] = v.yaw; out[o + 4] = v.pitch; out[o + 5] = v.brake;
      out[o + 6] = v.v; out[o + 7] = v.yawRate; out[o + 8] = (v.active ? 1 : 0) | (v.respawned ? 2 : 0) | (v.fadeIn ? 4 : 0);
      v.respawned = false; v.fadeIn = false;
    }
    return out;
  }

  _pose(v, dt, snap) {
    const L = this.lanes[v.lane];
    // both axles on the path: body centre between them, yaw along rear -> front; heights = the baked ground at the axles
    const hb2 = v.WB * 0.5;
    this._ahead(v, hb2, P1);
    this._behind(v, hb2, P0);
    let dx = P1.x - P0.x, dz = P1.z - P0.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.2) { sampleLane(L, v.s, P0); dx = P0.dx; dz = P0.dz; P1.x = P0.x; P1.z = P0.z; P1.y = P0.y; } else { dx /= d; dz /= d; }
    const ty = Math.atan2(-dx, -dz) - (v.offV ? Math.atan2(v.offV, Math.max(v.v, 3)) : 0);
    if (snap) v.yaw = ty; else v.yaw = wrapPi(v.yaw + wrapPi(ty - v.yaw) * Math.min(1, dt * 20));
    const fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw);
    v.fx = fx; v.fz = fz;
    const x = (P0.x + P1.x) * 0.5 - dz * v.off, z = (P0.z + P1.z) * 0.5 + dx * v.off;
    let hf = P1.y, hr = P0.y;
    if (!Number.isFinite(hf)) hf = v.y; if (!Number.isFinite(hr)) hr = v.y;
    v.x = x; v.z = z; v.y = (hf + hr) * 0.5;
    v.pitch = Math.max(-0.4, Math.min(0.4, Math.atan2(hf - hr, v.WB)));
    // brake lamp: decelerating or holding at standstill
    const tb = v.acc < -0.8 ? Math.min(1, 0.45 - v.acc / 4) : v.v < 0.4 ? 0.75 : 0;
    v.brake += (tb - v.brake) * Math.min(1, (dt || 0.016) * 12);
    vehicleSlices(v, x, z, fx, fz, Math.min(hf, hr), v.y + v.Hc, v.v);
    v.dsAcc = 0;
  }


  _step(h) {
    const V = this.vehicles, lanes = this.lanes;
    for (const L of this._touched) L.veh.length = 0;
    this._touched.length = 0;
    for (const v of V) {
      if (!v.active) continue;
      const L = lanes[v.lane];
      if (!L.veh.length) this._touched.push(L);
      L.veh.push(v);
    }
    for (const L of this._touched) {
      const a = L.veh;
      if (a.length > 1) a.sort((p, q) => p.s - q.s);
      for (let i = 0; i < a.length; i++) a[i].bi = i;
    }
    if (this._sirens) this._pullOver();
    for (const v of V) if (v.active) {
      const target = this._accel(v, h);
      // Ease into acceleration and coasting. Always apply requested braking
      // immediately, including when a player cuts in or a light changes.
      v.acc = this.anticipate && target > 0 ? Math.min(target, Math.max(0, v.acc) + h * 3.8) : target;
    }
    for (const v of V) {
      if (!v.active) continue;
      v.v = Math.max(0, v.v + v.acc * h);
      if (v.stun > 0) v.stun -= h;
      if (v.pull > 0) { v.pull -= h; if (v.pull <= 0) v.offT = 0; }
      if (v.off !== v.offT) { // sideways only while rolling
        const d = v.offT - v.off, m = v.v > 0.4 ? Math.min(1.5, 0.3 + 0.2 * v.v) : v.role === 'siren' ? 0.35 : 0;
        v.offV = Math.sign(d) * Math.min(m, Math.abs(d) * 1.6 + 0.05);
        if (Math.abs(v.offV * h) >= Math.abs(d)) { v.off = v.offT; v.offV = 0; } else v.off += v.offV * h;
      } else v.offV = 0;
      let ds = v.v * h;
      if (ds > 0 && this._hardBlocked(v, ds)) { ds = 0; v.v = 0; v.acc = Math.min(v.acc, 0); if (v.hardBy) v.hardT += h; }
      else if (ds > 0) { v.hardT = 0; v.hardBy = null; }
      v.idleT = v.v < 0.1 ? v.idleT + h : 0;
      v.dsAcc += ds;
      v.s += ds;
      let L = lanes[v.lane];
      let guard = 0;
      while (v.s > L.len && guard++ < 8) {
        const nid = v.path[0];
        if (nid < 0) { v.s = L.len; v.v = 0; v.deadT += h; break; }
        v.s -= L.len;
        this._enter(v, nid);
        L = lanes[nid];
      }
      if (L.shut && v.s < L.shut.s0 && v.s > L.shut.s0 - 75) this._merge(v, L);
    }
  }

  /** Move v from its closed lane L to the one beside it, when there is a gap (its own place kept: v.off runs out). */
  _merge(v, L) {
    const N = this.lanes[L.shut.to];
    sampleLane(L, v.s, P0);
    const x = P0.x - P0.dz * v.off, z = P0.z + P0.dx * v.off;
    let s = (v.s * N.len) / L.len;
    for (let k = 0; k < 2; k++) { sampleLane(N, s, P1); s = Math.min(N.len - 1, Math.max(1, s + (x - P1.x) * P1.dx + (z - P1.z) * P1.dz)); }
    for (const u of N.veh) {
      const g = Math.abs(u.s - s) - (u.L + v.L) * 0.5;
      if (u.s >= s ? g < 1.8 + 0.35 * v.v - 0.4 * Math.max(0, u.v - v.v) : g < 1.8 + 0.2 * u.v + 1.1 * Math.max(0, u.v - v.v)) return;
    }
    const pl = this._pl;
    if (pl) { const dx = pl.x - x, dz = pl.z - z, a = dx * P1.dx + dz * P1.dz; if (Math.abs(pl.y - v.y) < 3 && a > -(7 + 1.2 * Math.max(0, this._plV.x * P1.dx + this._plV.z * P1.dz)) && a < 9 && Math.abs(dz * P1.dx - dx * P1.dz) < 5) return; }
    sampleLane(N, s, P1);
    this._releaseAll(v);
    L.veh = L.veh.filter((u) => u !== v);
    if (!N.veh.length) this._touched.push(N);
    N.veh.push(v);
    v.off = (z - P1.z) * P1.dx - (x - P1.x) * P1.dz; v.offT = 0;
    v.lane = N.id; v.s = s; v.prev = -1; v.waitT = 0; v.sigGo = -1;
    v.path[0] = this._choose(N.id);
    for (let k = 1; k < PATH_N; k++) v.path[k] = this._choose(v.path[k - 1]);
    this.merged = (this.merged || 0) + 1;
  }

  /** A siren's own lane is worth moving over for: the cars before it, and those coming towards it, keep right (v.pull). */
  _pullOver() {
    for (const S of this.vehicles) {
      if (S.role !== 'siren' || !S.active) continue;
      for (const u of this.vehicles) {
        if (!u.active || u.role === 'siren') continue;
        const dx = u.x - S.x, dz = u.z - S.z, a = dx * S.fx + dz * S.fz;
        if (a < -7 || a > 85 || Math.abs(dz * S.fx - dx * S.fz) > 9 || Math.abs(u.y - S.y) > 3) continue;
        const L = this.lanes[u.lane], d = u.fx * S.fx + u.fz * S.fz;
        if (L.conn || Math.abs(d) < 0.6 || L.rank >= 5 || L.shut || L.zip) continue;
        u.pull = 1.4;
        u.offT = L.n > 1 && L.k < L.n - 1 && d > 0 && L.edge.st.oneway && this._sideFree(u, L) ? Math.min(2.15, L.wid * 0.66) : 0.8;
      }
    }
  }
  /** Nobody beside u in the lane on its right. */
  _sideFree(u, L) {
    for (const M of L.to.inc) if (M.edge === L.edge && M.fwd === L.fwd && M.k === L.k + 1) for (const w of M.veh) if (Math.abs(w.s - u.s) < (w.L + u.L) * 0.5 + 2) return false;
    return true;
  }
  /** The siren gets past u without touching it. */
  _passes(v, u) { return v.role === 'siren' && Math.abs(u.off - v.off) > (u.W + v.W) * 0.5 + 0.25; }

  /** The vehicles with a role: in from out of view, off again once far away or stuck out of sight. */
  _runRoles(dt) {
    const c = this._cam;
    this._sirens = 0;
    for (const v of this.vehicles) {
      if (!v.role) continue;
      if (!v.active) {
        if ((v.waitR -= dt) > 0) continue;
        v.waitR = 1;
        for (let t = 0; t < 6; t++) {
          const p = this._pickSpawn(c.x, c.z, 110, this._hasFrustum ? Math.min(this.spawnR, 320) : this.spawnR, true, 1);
          if (!p) break;
          const L = this.lanes[p.lane], st = L.edge.st;
          sampleLane(L, p.s, P0);
          const to = (c.x - P0.x) * P0.dx + (c.z - P0.z) * P0.dz;
          if (L.shut || L.zip || L.len < 45) continue;
          if (v.role === 'siren' ? L.k !== 0 || (st.oneway && L.n < 2) || to < 0.5 * Math.hypot(c.x - P0.x, c.z - P0.z) : L.k !== L.n - 1) continue;
          v.active = true; v.off = v.offT = v.offV = 0; v.ageR = 0; v.haltAt = 0; v.haltT = 0;
          this._place(v, p);
          if (v.role === 'siren') for (let k = 0, id = L.id; k < PATH_N; k++) id = v.path[k] = this._straight(id);
          break;
        }
        continue;
      }
      v.ageR += dt;
      const d = Math.hypot(v.x - c.x, v.z - c.z), seen = this._visible(v.x, v.y, v.z);
      if (d > this.recycleR + 40 || v.deadT > 1.5 || (!seen && (v.ageR > 150 || v.idleT > 25) && d > 60)) {
        this._releaseAll(v);
        this.lanes[v.lane].veh = this.lanes[v.lane].veh.filter((u) => u !== v);
        v.active = false; v.lane = -1; v.waitR = v.every[0] + (v.every[1] - v.every[0]) * v.rnd();
        continue;
      }
      if (v.role === 'siren') this._sirens++;
      const L = this.lanes[v.lane];
      if (v.role === 'siren') { // out over the middle line, or hard against the left edge of a one-way street
        let car = false;
        if (!L.conn) for (const u of L.veh) if (u.s > v.s - 4 && u.s < v.s + 60) { if (u !== v) car = true; }
        let out = Math.min(1.75, L.wid * 0.55);
        if (car && (v.v < 6 || v.off < -2)) { // held by something wide: right round it on the other side, while nobody comes there
          let free = true;
          for (const u of this.vehicles) if (u.active && u.fx * v.fx + u.fz * v.fz < -0.5) { const dx = u.x - v.x, dz = u.z - v.z, a = dx * v.fx + dz * v.fz; if (a > -6 && a < 75 && Math.abs(dz * v.fx - dx * v.fz) < 8) { free = false; break; } }
          if (free) out = L.wid * 1.05;
        }
        v.offT = car && L.rank < 5 ? (L.edge.st.oneway ? -0.35 : -out) : 0;
      } else {
        if (!(v.pull > 0)) v.offT = L.conn ? 0 : 0.35;
        if (v.haltT > 0) v.haltT -= dt;
        else if (!L.conn && (v.haltAt += v.v * dt) > 25 + 20 * ((v.id * 0.618 + v.ageR * 0.01) % 1) && v.s < L.len - 30 && v.s > 12) { v.haltT = 7; v.haltAt = 0; }
      }
    }
  }
  /** _choose, but straight on where there is a way (a siren does not wander). */
  _straight(id) {
    if (id < 0) return -1;
    const L = this.lanes[id];
    if (!L.conn) for (const c of L.outs) { const K = this.lanes[c], D = this.lanes[K.dst]; if (K.turn === 'S' && (!D.edge.st.oneway || D.n > 1)) return c; }
    return this._choose(id);
  }

  _reserve(v, c) { if (v.res.indexOf(c.id) < 0) { v.res.push(c.id); c.occ++; c.holders.push(v); } }
  _release(v, c) {
    const i = v.res.indexOf(c.id);
    if (i < 0) return;
    v.res.splice(i, 1); c.occ--;
    const j = c.holders.indexOf(v); if (j >= 0) c.holders.splice(j, 1);
  }
  _releaseAll(v) { while (v.res.length) this._release(v, this.lanes[v.res[0]]); }

  _enter(v, nid) {
    const lanes = this.lanes;
    const old = lanes[v.lane], N = lanes[nid];
    if (!old.conn && N.conn && old.ctrl === CTRL_SIGNAL) { // diagnostics: junction entries at signals / on red
      this.sigEntries++;
      if (this._light(old.sig, old.grp) === 0 && v.sigGo !== old.id) this.redEntries++;
    }
    if (old.conn) this._release(v, old);
    if (N.conn) this._reserve(v, N);
    v.prev = v.lane; v.lane = nid;
    const P = v.path;
    for (let k = 0; k < PATH_N - 1; k++) P[k] = P[k + 1];
    P[PATH_N - 1] = v.role === 'siren' ? this._straight(P[PATH_N - 2]) : this._choose(P[PATH_N - 2]);
    if (P[0] < 0) { P[0] = this._choose(nid); for (let k = 1; k < PATH_N; k++) P[k] = this._choose(P[k - 1]); }
    v.stopT = 0; v.waitT = 0;
  }

  /** Connector Cn is unusable now: a conflicting connector is reserved, or its exit lane is backed up. */
  _connBlocked(v, Cn) {
    const lanes = this.lanes;
    // after a long wait, ignore reservations held by vehicles that are themselves stuck (standing, not moving off: one
    // that has just reserved from a standstill is going) - never vehicles in the junction
    for (const cid of Cn.conf) {
      const K = lanes[cid];
      if (K.occ <= 0 || v.res.indexOf(cid) >= 0) continue;
      if (K.veh.length) return 'conf' + cid; // never into a junction path crossed by a vehicle that is in it
      if (v.waitT < 12) return 'conf' + cid;
      for (const u of K.holders) if (u.v > 0.3 || u.acc > 0.2) return 'conf' + cid;
    }
    const D = lanes[Cn.dst];
    if (D.veh.length) { const u = D.veh[0]; if (u !== v && u.s - u.L * 0.5 < v.L + 2 && u.v < 3) return 'full'; }
    if (Cn.lz) for (const z of Cn.lz) for (const u of z.lane.veh) {
      if (u === v || u.lane === v.lane) continue; // our own lane: those are followers
      const f = u.s + u.L * 0.5, r = u.s - u.L * 0.5;
      if (f > z.s0 - 1 && r < z.s1 + 1) {                              // inside the swept stretch
        // ...unless it is itself held at its own stop line waiting for a junction (mutual wait): older waiter goes
        const atGate = u.v < 0.3 && f > z.lane.len - 3 && u.waitT > 4;
        if (!(atGate && v.waitT > 4 && (v.waitT > u.waitT + 1 || (Math.abs(v.waitT - u.waitT) <= 1 && v.id < u.id)))) return 'zone#' + u.id;
      } else if (u.v > 0.5 && f <= z.s0 - 1 && z.s0 - f < u.v * 2.5 + 2) return 'arriving#' + u.id; // about to arrive
    }
    if (D.zones) for (const z of D.zones) if (z.conn.occ > 0 && v.res.indexOf(z.conn.id) < 0 && !this._holderBehind(v, z.conn)) return 'exitzone' + z.conn.id; // exit is swept
    return '';
  }

  /** Gate from normal lane G into connector Cn, distEnd = front bumper to the stop line. 0 go, 1 control, 2 conflict. */
  _gate(v, G, Cn, distEnd, h, afterId) {
    const vel = v.v;
    const commitD = Math.max(4, (vel * vel) / (2 * 2.4) + 3);
    if (v.res.indexOf(Cn.id) >= 0) {
      // light changed after commitment but we can still stop comfortably, or we fell back (slow leader): release
      if (v.role === 'siren') return 0;
      if ((G.ctrl === CTRL_SIGNAL && v.sigGo !== G.id && distEnd > (vel * vel) / 6 + 1.5 && this._light(G.sig, G.grp) !== 2) || distEnd > commitD + 4) this._release(v, Cn);
      else return 0;
    }
    let block = 0;
    const siren = v.role === 'siren'; // (past a red light or a stop sign, once its way across is free)
    if (siren) { /* no control */ } else if (G.ctrl === CTRL_SIGNAL) {
      const li = this._light(G.sig, G.grp);
      if (li === 0) block = 1;
      else if (li === 1 && v.sigGo !== G.id) { if (distEnd > (vel * vel) / (2 * 3.2) + 0.5) block = 1; else v.sigGo = G.id; }
    } else if (G.ctrl === CTRL_STOP && v.stopDone !== G.id) {
      block = 1;
      if (vel < 0.5 && distEnd < 4) { v.stopT += h; if (v.stopT > 0.7) { v.stopDone = G.id; block = 0; } }
    }
    if (!block && distEnd < 45) {
      let conf = this._connBlocked(v, Cn);
      // don't block the box: a very short exit lane means the next junction must be free too
      if (!conf && afterId >= 0 && this.lanes[Cn.dst].len < v.L + 4 && this.lanes[afterId].conn) conf = this._connBlocked(v, this.lanes[afterId]) && 'next:' + this._connBlocked(v, this.lanes[afterId]);
      if (conf) { block = 2; v.whyJ = conf; if (vel < 0.6) v.waitT += h; }
    }
    if (!block && distEnd < (siren ? Math.max(commitD, 30) : commitD)) this._reserve(v, Cn);
    return block;
  }

  /** A holder of connector C is queued behind v (yielding to it would deadlock). */
  _holderBehind(v, C) {
    for (const u of C.holders) if (u.lane === v.lane || u.path.indexOf(v.lane) >= 0) return true;
    return false;
  }

  /** u is ahead of v and overlapping its corridor. */
  _ahead2(v, u) {
    const dx = u.x - v.x, dz = u.z - v.z;
    return dx * v.fx + dz * v.fz > 0.5 && Math.abs(-dx * v.fz + dz * v.fx) < (v.W + u.W) * 0.5 + 0.4;
  }

  _previewLanes() {
    // A long lane can contain several bends far from a junction. Sample both
    // sides of real shape points, keeping a target speed only where it matters.
    const a = {}, b = {};
    for (const lane of this.lanes) {
      if (lane.conn) {
        if (lane.rank < 5 || lane.turn !== 'S') continue;
        const peers = lane.node.conns.filter(k => k.dst === lane.dst && k.src !== lane.src && k.turn === 'S'
          && this.lanes[k.src].rank >= 5);
        if (peers.length) lane.merges = peers;
        continue;
      }
      const span = lane.rank >= 5 ? 17 : 8;
      for (let i = 1; i < lane.cum.length - 1; i++) {
        const s = lane.cum[i], x = lane.x[i], z = lane.z[i];
        sampleLane(lane, s - span, a); sampleLane(lane, s + span, b);
        const ax = x - a.x, az = z - a.z, bx = b.x - x, bz = b.z - z;
        const cross = Math.abs(ax * bz - az * bx);
        if (cross < 0.12) continue;
        const radius = Math.hypot(ax, az) * Math.hypot(bx, bz) * Math.hypot(b.x - a.x, b.z - a.z) / (2 * cross);
        const speed2 = Math.max(4.4 ** 2, radius * 2.75);
        if (speed2 < lane.v0 * lane.v0) (lane.bends ||= []).push({ s, speed2 });
      }
    }
  }

  _mergeSpeed(v, connector, dist, speed) {
    if (!connector.merges || dist < 6 || dist > 115 || v.v < 4) return speed;
    const d = dist + connector.len, eta = d / v.v;
    for (const other of connector.merges) {
      const src = this.lanes[other.src], u = src.veh[src.veh.length - 1];
      if (!u || u.v < 3 || u.path[0] !== other.id) continue;
      const arrival = (src.len - u.s - u.L / 2 + other.len) / u.v;
      // Let the earlier vehicle enter first. For a near tie the through
      // carriageway has priority, then stable car id. No mutual waiting.
      const ramp = +!!this.lanes[connector.src].edge.st.link - +!!src.edge.st.link;
      if (Math.abs(eta - arrival) <= 0.32 ? (ramp < 0 || (!ramp && v.id < u.id)) : eta < arrival) continue;
      const safe = arrival + 1.4 + (u.L + GAP0) / u.v;
      if (safe > eta) speed = Math.min(speed, Math.max(v.v - 2.2 * Math.min(eta, 1.8), d / safe));
    }
    return speed;
  }

  _accel(v, h) {
    const lanes = this.lanes, L = lanes[v.lane], vel = v.v, T = v.T, amax = v.amax;
    let v0 = L.v0 * (L.conn ? Math.min(1, v.drv) : v.drv);
    let worst = 0, why = ''; // most negative IDM interaction term (+ its cause, for debugging)
    const sq = 2 * Math.sqrt(amax * B_COMF);
    const obst = (gap, vl, s0, tag) => {
      const ss = s0 + Math.max(0, vel * T + (vel * (vel - vl)) / sq);
      const g = Math.max(gap, 0.08);
      const r = ss / g, a = -amax * r * r;
      if (a < worst) { worst = a; why = tag; }
    };
    const halfL = v.L * 0.5;
    // ---- leader along the lane / planned path
    const bk = L.veh;
    let li = v.bi + 1;
    if (v.role === 'siren') while (li < bk.length && this._passes(v, bk[li])) li++;
    if (li < bk.length) {
      const u = bk[li];
      obst(u.s - v.s - (u.L * 0.5 + halfL), u.v, GAP0, 'lead');
    } else {
      if (L.conn) { // vehicles ahead on sibling connectors (same source lane) overlap until the paths separate
        for (const cid of lanes[L.src].outs) {
          if (cid === L.id) continue;
          for (const u of lanes[cid].veh) if (u.s > v.s && this._ahead2(v, u)) obst(u.s - v.s - (u.L * 0.5 + halfL), u.v, GAP0, 'sibling');
        }
      }
      let dist = L.len - v.s;
      for (let k = 0; k < PATH_N && dist < 160; k++) {
        const nid = v.path[k]; if (nid < 0) break;
        const N = lanes[nid];
        let first = N.veh.length ? N.veh[0] : null;
        if (first && v.role === 'siren') first = N.veh.find((u) => !this._passes(v, u)) || null;
        if (N.conn) {
          for (const cid of lanes[N.src].outs) {
            if (cid === nid) continue;
            for (const u of lanes[cid].veh) if (this._ahead2(v, u)) { if (!first || u.s < first.s) first = u; break; }
          }
        }
        if (first) { obst(dist + first.s - (first.L * 0.5 + halfL), first.v, GAP0, 'path'); break; }
        dist += N.len;
      }
    }
    // ---- a closed part of the lane ahead, a car waiting to move over from one, a siren, a round
    if (L.shut && v.s < L.shut.s0 && L.shut.s0 - v.s < 95) obst(L.shut.s0 - v.s - halfL - 1.5, 0, 1.0, 'closed');
    if (L.zip) for (const id of L.zip) {
      const K = lanes[id], k = L.len / K.len;
      let u = null;
      for (const w of K.veh) if (w.s < K.shut.s0 && w.s > K.shut.s0 - 26 && w.v < 4 && (!u || w.s > u.s)) u = w;
      if (!u) continue;
      const g = u.s * k - v.s - halfL - u.L * 0.5, lead = bk[v.bi + 1];
      if (g > 4 && g < 45 && g > (vel * vel) / (2 * B_COMF) && !(lead && lead.s < u.s * k)) obst(g, Math.max(1, u.v), 2.5, 'zip');
    }
    if (v.pull > 0) v0 = Math.min(v0, Math.abs(v.offT - v.off) > 0.15 ? 5 : 1);
    if (v.role === 'siren') v0 = Math.min(17, v0 * 1.25);
    else if (v.role === 'refuse') { v0 = Math.min(v0, 7.5); if (v.haltT > 0) obst(0.2, 0, 1, 'round'); }
    // ---- swept zones on this plain lane: stop short while their connector is reserved (never inside a junction)
    if (!L.conn && L.zones) {
      for (const z of L.zones) {
        if (z.conn.occ <= 0 || v.res.indexOf(z.conn.id) >= 0) continue;
        const d = z.s0 - v.s - halfL;
        if (!(d > -0.5 && d < 70) || this._holderBehind(v, z.conn)) continue;
        obst(d - 0.5, 0, 1.0, 'zone');
      }
    }
    // ---- proximity guard: anything close ahead in our corridor heading the same way (catch-all)
    {
      const G = this._grid, i0 = Math.floor((v.x - 14) / CELL), i1 = Math.floor((v.x + 14) / CELL), k0 = Math.floor((v.z - 14) / CELL), k1 = Math.floor((v.z + 14) / CELL);
      for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) {
        const a = G.get(ckey(i, k)); if (!a) continue;
        for (const u of a) {
          if (u === v || u.fx * v.fx + u.fz * v.fz < 0.3 || Math.abs(u.y - v.y) > 2.5) continue;
          const dx = u.x - v.x, dz = u.z - v.z, along = dx * v.fx + dz * v.fz;
          if (along < 0.5 || along > 13 || Math.abs(-dx * v.fz + dz * v.fx) > (v.W + u.W) * 0.5 + 0.3) continue;
          obst(along - (u.L + v.L) * 0.5, u.v, 1.5, 'guard');
        }
      }
    }
    // ---- gates (lane end -> junction) along the planned path + curve speeds
    let off = -v.s, elem = L, idx = -1, gates = 0;
    while (elem) {
      if (elem.bends) for (const bend of elem.bends) {
        const d = off + bend.s;
        if (d > 170) break;
        if (d >= -halfL) v0 = Math.min(v0, Math.sqrt(bend.speed2 + 3.85 * Math.max(0, d - v.L)));
      }
      if (idx >= 0) {
        const vc = elem.v0 * Math.min(1, v.drv);
        if (vc < v0) v0 = Math.min(v0, Math.sqrt(vc * vc + 2 * 1.8 * Math.max(0, off - halfL)));
      }
      if (off - halfL > 90 || idx >= PATH_N - 1) break;
      const nextId = v.path[idx + 1];
      const endD = off + elem.len - halfL;
      if (!elem.conn) {
        if (nextId < 0) { obst(endD - 0.4, 0, 0.6, 'deadend'); if (idx < 0 && vel < 0.3 && endD < 3) v.deadT += h; break; }
        if (idx === -1 && this.anticipate) v0 = this._mergeSpeed(v, lanes[nextId], endD, v0);
        if (endD < 90 && gates < 2) {
          gates++;
          if (elem.ctrl === CTRL_YIELD) v0 = Math.min(v0, Math.sqrt(36 + 4 * Math.max(0, endD)));
          const gb = this._gate(v, elem, lanes[nextId], endD, h, idx + 3 < PATH_N ? v.path[idx + 3] : -1);
          if (gb) { obst(endD - 0.3, 0, 1.0, gb === 1 ? 'control' : 'junction'); break; }
        }
      }
      if (nextId < 0) break;
      off += elem.len; elem = lanes[nextId]; idx++;
    }
    // ---- the player: followed like a car ahead (its speed along our way), seen as far ahead as a comfortable stop
    // from our speed needs (up to PLAYER_LOOK m; beyond 25 m along our planned path, so a bend or the next lane does
    // not count)
    const pl = this._pl;
    if (pl) {
      const dx = pl.x - v.x, dz = pl.z - v.z, d2 = dx * dx + dz * dz;
      const look = Math.min(PLAYER_LOOK, 45 + vel * T + (vel * vel) / (2 * B_COMF));
      if (d2 < look * look && Math.abs(pl.y - v.y) < 3.5) {
        const along = dx * v.fx + dz * v.fz, lat = Math.abs(-dx * v.fz + dz * v.fx);
        // player's half extent along our forward / lateral axes
        const ef = pl.hl * Math.abs(pl.fx * v.fx + pl.fz * v.fz) + pl.hw * Math.abs(-pl.fz * v.fx + pl.fx * v.fz);
        const el = pl.hl * Math.abs(-pl.fx * v.fz + pl.fz * v.fx) + pl.hw * Math.abs(pl.fz * v.fz + pl.fx * v.fx);
        const pv = this._plV;
        if (this.anticipate && along > 5 && along < 45 && lat > el + v.W * 0.5 + 0.35 && lat < 5.5) {
          // The player is still beside our lane but moving into it. Lift
          // early and let the normal following rule handle the actual entry.
          const signed = -dx * v.fz + dz * v.fx;
          const closing = -Math.sign(signed) * (-pv.x * v.fz + pv.z * v.fx);
          const ahead = pv.x * v.fx + pv.z * v.fz;
          if (closing > 0.65 && ahead > 0 && ahead < vel && (lat - el - v.W * 0.5) / closing < 1.1) {
            v0 = Math.min(v0, Math.max(vel - 2.2, ahead + Math.max(0, along / T - vel)));
          }
        }
        if (along > 0 && along < 25 + halfL + ef) {
          if (lat < v.W * 0.5 + el + 0.35) obst(along - halfL - ef, Math.max(0, pv.x * v.fx + pv.z * v.fz), 5.0, 'player');
        } else if (along > 0) {
          const d = Math.sqrt(d2), P = this._ahead(v, d, P4); // the path point as far along as the player is away
          const plat = Math.abs(-(pl.x - P.x) * P.dz + (pl.z - P.z) * P.dx);
          if (plat < v.W * 0.5 + el + 0.35 && Math.abs(pl.y - P.y) < 2.5) obst(d - halfL - ef, Math.max(0, pv.x * P.dx + pv.z * P.dz), 5.0, 'player');
        }
        // contact (oriented boxes, SAT): stop for a few seconds
        if (Math.abs(along) < halfL + ef + 0.15 && lat < v.W * 0.5 + el + 0.15) {
          const pa = Math.abs(dx * pl.fx + dz * pl.fz), pb = Math.abs(-dx * pl.fz + dz * pl.fx);
          const va = halfL * Math.abs(v.fx * pl.fx + v.fz * pl.fz) + v.W * 0.5 * Math.abs(-v.fz * pl.fx + v.fx * pl.fz);
          const vb = halfL * Math.abs(-v.fx * pl.fz + v.fz * pl.fx) + v.W * 0.5 * Math.abs(v.fz * pl.fz + v.fx * pl.fx);
          if (pa < pl.hl + va + 0.15 && pb < pl.hw + vb + 0.15) v.stun = 3;
        }
      }
    }
    v.why = why;
    v0 = Math.max(0.5, v0);
    const free = Math.max(-2, 1 - (vel / v0) ** 4);
    let a = amax * free + worst;
    if (v.stun > 0) a = -8;
    return Math.max(-B_HARD, Math.min(amax, a));
  }

  _recycle() {
    const c = this._cam, R2 = this.recycleR * this.recycleR, V = this.vehicles, lanes = this.lanes, have = this._have;
    let budget = 8, fast = -1; // -1: no frustum or no freeway (no freeway spawns in view), else whether the player drives one
    if (this._hasFrustum && this._fwy.size) fast = this._onFreeway() ? 1 : 0;
    const want = this._want();
    have[0] = have[1] = 0;
    for (const v of V) if (v.active && !v.role) have[lanes[v.lane].rank >= 5 ? 0 : 1]++;
    for (const v of V) {
      if (!v.active || budget <= 0 || v.role) continue;
      const d2 = (v.x - c.x) ** 2 + (v.z - c.z) ** 2;
      const far = d2 > R2 && !(d2 < AHEAD_KEEP * AHEAD_KEEP && lanes[v.lane].rank >= 5 && this._visible(v.x, v.y, v.z));
      // geometric deadlock: blocked by a vehicle that is (transitively) blocked by us - nobody can move without overlap
      let cyc = false;
      if (v.hardT > 4) { let u = v.hardBy; for (let k = 0; k < 6 && u; k++) { if (u === v) { cyc = true; break; } u = u.hardT > 2 ? u.hardBy : null; } }
      const stuck = v.deadT > 1.5 || v.idleT > 90 || cyc;
      if (!far && !stuck) continue;
      if (!far && this._visible(v.x, v.y, v.z) && v.deadT < 25 && v.idleT < 240 && !(cyc && v.hardT > 15)) continue;
      const k = lanes[v.lane].rank >= 5 ? 0 : 1;
      have[k]--; budget--;
      const p = this._spawnFor(want, have, fast);
      if (p) this._move(v, p);
      else if (this.density && far) { this._releaseAll(v); lanes[v.lane].veh = lanes[v.lane].veh.filter((u) => u !== v); v.active = false; } // waits unused
      else have[k]++; // stays where it is
    }
    // a density: the cars a class lacks, from those waiting
    if (this.density) for (const v of this._spawnOrder) {
      if (budget <= 0 || (want[0] - have[0] < 1 && want[1] - have[1] < 1)) break;
      if (v.active) continue;
      budget--;
      const p = this._spawnFor(want, have, fast);
      if (p) { v.active = true; this._move(v, p); }
    }
  }

  /**
   * Where a new car goes: in the class furthest short of its share (none short: null); a freeway car far ahead in view
   * for a share of them (most with the player on a freeway, then most of the rest just behind it out of view), else
   * out of view anywhere over the class's lanes in the area (a count: any class's when its own has no room). Sets
   * _grow when it appears in view.
   */
  _spawnFor(want, have, fast) {
    const c = this._cam, k = want[0] - have[0] >= want[1] - have[1] ? 0 : 1;
    this._grow = false;
    if (want[k] - have[k] < 0.5) return null;
    if (!k && fast >= 0) {
      const u = this.rnd(), pa = u < (fast ? 0.6 : 0.2) && this._pickFast(c.x, c.z, true);
      if (pa) { this._grow = true; return pa; }
      const pb = fast > 0 && u < 0.9 && this._pickFast(c.x, c.z, false);
      if (pb) return pb;
    }
    return this._pickSpawn(c.x, c.z, 110, this.spawnR, true, k) || (this.density ? null : this._pickSpawn(c.x, c.z, 110, this.spawnR, true, -1));
  }

  /** Put v at spawn point p (from wherever it was), counted in its class. */
  _move(v, p) {
    if (v.lane >= 0) this.lanes[v.lane].veh = this.lanes[v.lane].veh.filter((u) => u !== v);
    this._place(v, p);
    v.fadeIn = this._grow; // it appears in view: the presenter grows it in
    this._have[this.lanes[p.lane].rank >= 5 ? 0 : 1]++;
  }

  _ahead(v, d, out) {
    let L = this.lanes[v.lane], s = v.s + d, k = 0;
    while (s > L.len && k < PATH_N && v.path[k] >= 0) { s -= L.len; L = this.lanes[v.path[k++]]; }
    return sampleLane(L, s, out);
  }

  _behind(v, d, out) {
    const s = v.s - d;
    if (s >= 0 || v.prev < 0) return sampleLane(this.lanes[v.lane], s, out);
    const [Pl, sp] = this._back(v.prev, s);
    return sampleLane(Pl, sp, out);
  }

  /** Lane and arc position s (< 0) metres back from the start of the lane after `prev`: past a short connector too. */
  _back(prev, s) {
    let Pl = this.lanes[prev];
    s += Pl.len;
    if (s < 0 && Pl.conn) { Pl = this.lanes[Pl.src]; s += Pl.len; } // a node where lanes simply continue
    return [Pl, s];
  }

  /** Footprint pose (axle model, as _pose) of v if it were at arc position s on its current lane / path. */
  _poseAt(v, s, out) {
    const lanes = this.lanes, hb2 = v.WB * 0.5;
    let L = lanes[v.lane], sf = s + hb2, k = 0;
    while (sf > L.len && k < PATH_N && v.path[k] >= 0) { sf -= L.len; L = lanes[v.path[k++]]; }
    sampleLane(L, sf, P3);
    const sr = s - hb2;
    if (sr >= 0 || v.prev < 0) sampleLane(lanes[v.lane], sr, P2); else { const [Pl, sp] = this._back(v.prev, sr); sampleLane(Pl, sp, P2); }
    let dx = P3.x - P2.x, dz = P3.z - P2.z; const d = Math.hypot(dx, dz);
    if (d < 0.2) { dx = v.fx; dz = v.fz; } else { dx /= d; dz /= d; }
    out.x = (P2.x + P3.x) * 0.5 - dz * v.off; out.z = (P2.z + P3.z) * 0.5 + dx * v.off; out.fx = dx; out.fz = dz;
    return out;
  }

  /**
   * Hard safety, independent of all junction logic: refuse a move that would bring v within 0.5 m of the player's
   * oriented box or >0.1 m into another vehicle - if the move creates the overlap, or approaches something ahead.
   */
  _hardBlocked(v, ds) {
    const hl = v.L * 0.5, hw = v.W * 0.5;
    let n = null, c = null; // predicted / current footprints (computed lazily)
    const pl = this._pl;
    if (pl && Math.abs(pl.y - v.y) < 3 && (pl.x - v.x) ** 2 + (pl.z - v.z) ** 2 < 15 * 15) {
      n = this._poseAt(v, v.s + ds, Q1);
      if (obb2(n.x, n.z, n.fx, n.fz, hl + 0.25, hw + 0.25, pl.x, pl.z, pl.fx, pl.fz, pl.hl + 0.25, pl.hw + 0.25)) {
        c = this._poseAt(v, v.s, Q0);
        const ahead = (pl.x - c.x) * c.fx + (pl.z - c.z) * c.fz > 0;
        if (ahead || !obb2(c.x, c.z, c.fx, c.fz, hl + 0.25, hw + 0.25, pl.x, pl.z, pl.fx, pl.fz, pl.hl + 0.25, pl.hw + 0.25)) { v.why = 'player!'; v.hardBy = null; return true; }
      }
    }
    const G = this._grid, i0 = Math.floor((v.x - 16) / CELL), i1 = Math.floor((v.x + 16) / CELL), k0 = Math.floor((v.z - 16) / CELL), k1 = Math.floor((v.z + 16) / CELL);
    for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) {
      const a = G.get(ckey(i, k)); if (!a) continue;
      for (const u of a) {
        if (u === v || !u.active || Math.abs(u.y - v.y) > 2.5) continue;
        const ux = u.x + u.fx * u.dsAcc, uz = u.z + u.fz * u.dsAcc;
        const lim = hl + u.L * 0.5 + 1.5;
        if ((ux - v.x) ** 2 + (uz - v.z) ** 2 > lim * lim) continue;
        if (!n) n = this._poseAt(v, v.s + ds, Q1);
        const uhl = u.L * 0.5 - 0.05, uhw = u.W * 0.5 - 0.05;
        if (!obb2(n.x, n.z, n.fx, n.fz, hl - 0.05, hw - 0.05, ux, uz, u.fx, u.fz, uhl, uhw)) continue;
        if (!c) c = this._poseAt(v, v.s, Q0);
        const ahead = (ux - c.x) * c.fx + (uz - c.z) * c.fz > 0;
        if (ahead || !obb2(c.x, c.z, c.fx, c.fz, hl - 0.05, hw - 0.05, ux, uz, u.fx, u.fz, uhl, uhw)) { v.why = 'vehicle!'; v.hardBy = u; return true; }
      }
    }
    return false;
  }

  // ================================================================ colliders
  _rebuildGrid() { rebuildVehicleGrid(this._grid, this._gridKeys, this.vehicles); }

  /** Append vehicle AABBs {minX,minY,maxX,maxY,minZ,maxZ,kind:'vehicle'} within `radius` of (x,z). Shared objects: read only. */
  queryColliders(x, z, radius, out = []) {
    if (!this.vehicles.length) return out;
    return queryVehicleGrid(this._grid, x, z, radius, out);
  }

  /** Debug summary (+ junction entries at signals / on red, vehicles held by the player rules). */
  summary() {
    let moving = 0, stopped = 0, onConn = 0, sum = 0, n = 0, forPlayer = 0;
    for (const v of this.vehicles) {
      if (!v.active) continue;
      n++; sum += v.v;
      if (v.v > 0.5) moving++; else stopped++;
      if (this.lanes[v.lane].conn) onConn++;
      if (v.why === 'player' || v.why === 'player!') forPlayer++;
    }
    return { count: n, moving, stopped, onConn, avgSpeed: n ? sum / n : 0, sigEntries: this.sigEntries, redEntries: this.redEntries, forPlayer, time: this.time };
  }
}

/** The lists of numbers of a road of TrafficSim.roadsFrom: its points and its heights. */
const PATHS = ['pts', 'lanePts'];
const whole = (list, ok) => { for (const v of list) if (!ok(v)) return false; return true; }; // (a lane's points can have holes, which every() skips)
const isSame = (a, b) => { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i][0] !== b[i][0] || a[i][1] !== b[i][1]) return false; return true; };
/**
 * The roads of TrafficSim.roadsFrom put away: every point and height in one Float64Array, for a sim that is only kept to
 * be built again (Traffic.trimWorkerGraph). unpackRoads(packRoads(roads)) is deep-equal to the roads.
 */
export function packRoads(roads) {
  const flat = [], styles = new Map(), rows = roads.map((R) => {
    const row = { ...R }, k = JSON.stringify(R.st);
    if (styles.has(k)) row.st = styles.get(k); else styles.set(k, R.st);
    for (const k of PATHS) if (Array.isArray(R[k]) && whole(R[k], (p) => p && p.length === 2)) {
      if (k !== 'pts' && isSame(R[k], R.pts)) { row[k] = row.pts; continue; } // (most lanes lie as their road does)
      row[k] = [flat.length, R[k].length]; for (const p of R[k]) flat.push(p[0], p[1]);
    } else if (R[k]) row[k] = { as: R[k] };
    if (Array.isArray(R.hs) && whole(R.hs, (h) => typeof h === 'number')) { row.hs = [flat.length, R.hs.length]; for (const h of R.hs) flat.push(h); } else if (R.hs) row.hs = { as: R.hs };
    return row;
  });
  return { rows, flat: Float64Array.from(flat) };
}
export function unpackRoads({ rows, flat }) {
  return rows.map((row) => {
    const R = { ...row, st: { ...row.st, sh: row.st.sh && [...row.st.sh] } };
    for (const k of PATHS) if (row[k]) R[k] = row[k].as || Array.from({ length: row[k][1] }, (_, i) => [flat[row[k][0] + 2 * i], flat[row[k][0] + 2 * i + 1]]);
    if (row.hs) R.hs = row.hs.as || Array.from(flat.subarray(row.hs[0], row.hs[0] + row.hs[1]));
    return R;
  });
}

/**
 * Height of a bridge edge's own deck profile (e.hs along e.pts) at the point of the centreline nearest (x, z). `at`: how
 * far along the edge that is, 0 to 1, give or take a fifth: a loop ramp passes under its own beginning, on another level.
 */
export function edgeRefHeight(e, x, z, at) {
  const P = e.pts, H = e.hs;
  let best = Infinity, h = H[0], len = 0, s = 0;
  for (let i = 0; i < P.length - 1; i++) len += Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]);
  const reach = Math.max(40, len * 0.2);
  for (let i = 0; i < P.length - 1; i++) {
    const ax = P[i][0], az = P[i][1], dx = P[i + 1][0] - ax, dz = P[i + 1][1] - az, L2 = dx * dx + dz * dz, L1 = Math.sqrt(L2);
    let t = L2 > 1e-9 ? ((x - ax) * dx + (z - az) * dz) / L2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = ax + dx * t - x, qz = az + dz * t - z, d2 = qx * qx + qz * qz, far = Math.abs(s + L1 * t - at * len);
    s += L1;
    if (far > reach) continue;
    if (d2 < best) { best = d2; h = H[i] + (H[i + 1] - H[i]) * t; }
  }
  return h;
}

/**
 * Collider slices of a vehicle (v.box / v.boxes / v.nb) at centre (x, z), forward (fx, fz), y0..y1, speed: a rotated
 * vehicle is reported as thin AABB slices along its length so the union hugs the oriented footprint (one AABB of a
 * 45-degree car would stick out ~1.4 m sideways into the next lane). Shared by the sim and the presenter (snapshots).
 */
export function vehicleSlices(v, x, z, fx, fz, y0, y1, speed) {
  const b = v.box, hl = v.L * 0.5, hw = v.W * 0.5, ax = Math.abs(fx), az = Math.abs(fz);
  const ex = ax * hl + az * hw, ez = az * hl + ax * hw;
  b.minX = x - ex; b.maxX = x + ex; b.minZ = z - ez; b.maxZ = z + ez; b.minY = y0; b.maxY = y1;
  const n = Math.min(ax, az) < 0.06 ? 1 : Math.min(MAX_SLICES, Math.ceil(v.L / (v.W * 0.5)));
  const sl = v.L / n, sx = ax * sl * 0.5 + az * hw, sz = az * sl * 0.5 + ax * hw;
  for (let k = 0; k < n; k++) {
    const o = -hl + sl * (k + 0.5), cx = x + fx * o, cz = z + fz * o, q = v.boxes[k];
    q.minX = cx - sx; q.maxX = cx + sx; q.minZ = cz - sz; q.maxZ = cz + sz; q.minY = y0; q.maxY = y1;
    q.vx = fx * speed; q.vz = fz * speed;
  }
  v.nb = n;
}

/** Append the collider slices of the vehicles in grid G (cell CELL) within `radius` of (x, z) to out (shared objects). */
export function queryVehicleGrid(G, x, z, radius, out) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return out;
  const r = Math.max(0, radius || 0), rr = r + 6.5;
  const i0 = Math.floor((x - rr) / CELL), i1 = Math.floor((x + rr) / CELL), k0 = Math.floor((z - rr) / CELL), k1 = Math.floor((z + rr) / CELL);
  if ((i1 - i0 + 1) * (k1 - k0 + 1) > 1024) return out;
  const r2 = r * r;
  for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) {
    const a = G.get(ckey(i, k));
    if (!a) continue;
    for (let j = 0; j < a.length; j++) {
      const u = a[j];
      let b = u.box;
      let dx = x < b.minX ? b.minX - x : x > b.maxX ? x - b.maxX : 0;
      let dz = z < b.minZ ? b.minZ - z : z > b.maxZ ? z - b.maxZ : 0;
      if (dx * dx + dz * dz > r2) continue;
      for (let q = 0; q < u.nb; q++) {
        b = u.boxes[q];
        dx = x < b.minX ? b.minX - x : x > b.maxX ? x - b.maxX : 0;
        dz = z < b.minZ ? b.minZ - z : z > b.maxZ ? z - b.maxZ : 0;
        if (dx * dx + dz * dz <= r2) out.push(b);
      }
    }
  }
  return out;
}

function indexVehicle(G, keys, v) {
  const k = ckey(Math.floor(v.x / CELL), Math.floor(v.z / CELL));
  let a = G.get(k);
  if (!a) { a = []; G.set(k, a); }
  if (!a.length) keys.push(k);
  a.push(v);
}

/** Rebuild a vehicle grid (Map ckey -> [vehicle]) from objects with x, z, active; keys = reusable key list. */
export function rebuildVehicleGrid(G, keys, vehicles) {
  if (G.size > 6000) { G.clear(); keys.length = 0; }
  for (const k of keys) { const a = G.get(k); if (a) a.length = 0; }
  keys.length = 0;
  for (const v of vehicles) {
    if (!v.active) continue;
    indexVehicle(G, keys, v);
  }
}
