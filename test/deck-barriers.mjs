// Every raised deck holds a car (docs/WORLD_STANDARD.md 2.5): each city built as its game builds it, no browser.
// 1. The census: every edge of every deck (both sides every 0.5 m, across both ends), judged 0.75 m past the paved
//    edge. A drop of more than BRIDGE.drop there needs a barrier collider standing BRIDGE.barrier[2] over the surface
//    (5 cm tolerance: the engine judges the drop on its own samples), or another road's paving at the deck's height
//    (an opening: a junction, a fork, a ramp's mouth). A crack under 0.5 m where two barriers or two pavings meet is
//    closed. It passes with no open metre.
// 2. Drives: the fleet's saloon on VehicleController in the world's own PhysicsWorld, sent at 20 and 40 m/s into a
//    sample of deck edges beside a drop of a metre or more at 10, 25 and 45 degrees (flatter where the deck is too
//    narrow to start), coasting: for 1.5 s, or until it passes the end of that stretch of edge, its centre stays inside
//    the paved edge and its height on the deck's. The sample: places spread over every city's decks, and the two where
//    a scripted drive once left a deck.
// 3. Glances: at each place a drive at 20 m/s and 5 degrees slides along the barrier; the median keeps KEEP of its
//    speed after 1.5 s (a slanted barrier is a staircase of axis-aligned boxes: pushed off along a box's own face, a
//    car caught on their corners and New York's sample kept 9 %; pushed off along the wall's normal, collision.js, 92 %)
//    and spins at most SPIN rad/s (yaw rate after the first contact: a car scraping a wall stays about parallel to it;
//    the hit's yaw kick, uncapped by the angle to the wall, spun it at 1.0 to 1.3 and up to 2: VehicleController GLANCE_T).
// Run: node --import ./test/helpers/dom-shim.mjs test/deck-barriers.mjs [--city=chicago [--map=city.json]]
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { MapWorld, registerVehicleModel } from '@vibe/engine/world';
import { VehicleController } from '@vibe/engine/physics';
import { profileAt } from '../src/world/RoadMerges.js';
import { BRIDGE } from '../src/world/standard.js';
import { pastEnd, deckBoxes } from '../src/world/Cutting.js';
import { prepareAtlanta, ATL_ROADS } from '../samples/atlanta-drive/dress.js';
import { CHI_ROADS } from '../samples/chicago-drive/dress.js';
import { FLEET_CARS, carSpec } from '../samples/shared/fleet.js';
import { mapCities } from './helpers/cities.mjs';
import { hills } from '../tools/checks/hills.mjs';

const ROADS = { atlanta: { cut: ATL_ROADS.cut }, chicago: { bridgeRules: CHI_ROADS.bridgeRules, cut: CHI_ROADS.cut, bascule: CHI_ROADS.bascule }, nyc: { bridgeRules: true }, miami: { bridgeRules: true } };
const PREP = { atlanta: prepareAtlanta };
// where a scripted drive left a deck before (bake frame + world offset, as the drive tools print): Lake Shore Drive
// beside the Randolph exit's gore (its deck now climbs past the gore's nose: the first metre of drop), the causeway
// beside its exit ramp
const SPOTS = { chicago: [[1143, -79]], miami: [[-570, 456.2], [-570, 457.6]] };
const STEP = 0.5, OUT = 0.75, DROP = BRIDGE.drop, CRACK = 0.5, TOL = 0.05, SPREAD = 12, DT = 1 / 120, KEEP = 0.75, SPIN = 0.5;
const log = console.log;
for (const k of ['info', 'log', 'warn']) console[k] = () => {};
let failures = 0;
const line = (ok, text) => { if (!ok) failures++; log(`${ok ? 'PASS' : 'FAIL'}  ${text}`); };

// A shallow I-85 bend pushed a pickup off course while its body was
// still 11 cm clear. Check both faces, including a tapered deck where
// the road's normal only tells us which side of the rail is inside.
{
  let bad = 0, checked = 0;
  for (let k = 0; k < 360; k++) {
    const theta = k * Math.PI / 180, x = Math.cos(theta), z = Math.sin(theta);
    const a = [1662, -5115], len = k % 7 ? 9.63 : 0.17, tilt = k % 2 ? 0.06 : 0;
    for (const sign of [-1, 1]) {
      const nx = -z * sign, nz = x * sign, boxes = [];
      const inward = [nx * Math.cos(tilt) + x * Math.sin(tilt), nz * Math.cos(tilt) + z * Math.sin(tilt)];
      deckBoxes(a, [a[0] + len * x, a[1] + len * z], inward, () => [0, 2], boxes);
      if (!boxes.length) bad++;
      let last;
      for (const b of boxes) {
        const d = ((b[0] + b[2]) / 2 - a[0]) * nx + ((b[4] + b[5]) / 2 - a[1]) * nz;
        const h = (Math.abs(nx) * (b[2] - b[0]) + Math.abs(nz) * (b[5] - b[4])) / 2;
        if (Math.abs(d + h) > 1e-7 || Math.abs(d - h + BRIDGE.barrier[0]) > 1e-7 ||
            Math.hypot(nx - b[6], nz - b[7]) > 1e-7 || Math.min(b[2] - b[0], b[5] - b[4]) < 0.3) bad++;
        if (last && (b[0] > last[2] || b[2] < last[0] || b[4] > last[5] || b[5] < last[4])) bad++;
        last = b;
        checked++;
      }
    }
  }
  line(!bad, `deck boxes meet along the drawn barrier without entering the road (${checked} boxes, ${bad} errors)`);
}

// Signed lateral limits at the car's current station. The Connector
// gains almost 2 m over one slide. Other tapers lose width instead.
function limits(R, s) {
  const [f, eL, eR] = profileAt(R, s), hw = R.st.hw;
  return [f - hw - eL, f + hw + eR];
}
function pastEdge(R, side, { s, lat }) {
  const [left, right] = limits(R, s);
  // The run belongs to this side. A ramp can open on the far side.
  return side > 0 ? lat - right : left - lat;
}
{
  const ramp = { st: { hw: 6 }, prof: [
    { off: 0, c0: 0, c1: 40, side: 1, v0: 0, v1: 4 },
    { off: 0, c0: 0, c1: 40, side: -1, v0: 4, v1: 0 },
  ] };
  line(pastEdge(ramp, 1, { s: 10, lat: 8 }) > 0 && pastEdge(ramp, 1, { s: 30, lat: 8 }) < 0 &&
       pastEdge(ramp, -1, { s: 10, lat: -8 }) < 0 && pastEdge(ramp, -1, { s: 30, lat: -8 }) > 0,
       'deck containment follows narrowing and widening edges at every step');
}

/**
 * Every edge of every raised deck, sampled every STEP m: { R, side (1, -1, 'start', 'end'), s, x, z, nx, nz, y (surface),
 * w (the whole paved width), drop, why }.
 */
function deckEdges(world) {
  const net = world.net, cols = [], res = [];
  const other = (R, x, z, y) => { // another road's paving at about this height at (x, z)
    let hit = null;
    const f = (sg, t) => { if (sg.road !== R && pastEnd(sg, x, z) <= 0.5) { const h = sg.ha + (sg.hb - sg.ha) * t; if (Math.abs(h - y) <= DROP && (!hit || Math.abs(h - y) < Math.abs(hit.h - y))) hit = { h, road: sg.road }; } };
    net.deckHash.forEachNear(x, z, 0, f); net.segHash.forEachNear(x, z, 0, f);
    return hit;
  };
  const higher = (R, x, z, y) => { let h = false; net.deckHash.forEachNear(x, z, 0, (sg, t) => { if (sg.road !== R && sg.ha + (sg.hb - sg.ha) * t > y + DROP) h = true; }); return h; };
  // the colliders (grown by pad) across the line p -> p + n * 1.2 in the car body's band: the highest top, the deepest box
  const guard = (px, pz, nx, nz, y, pad = 0) => {
    let top = -Infinity, thick = 0;
    for (const b of world.colliders.query(px + nx * 0.6, pz + nz * 0.6, 1.5, cols)) {
      if (b.maxY < y + 0.36 || b.minY > y + 0.6) continue;
      let t0 = 0, t1 = 1.2;
      for (const [o, d, lo, hi] of [[px, nx, b.minX - pad, b.maxX + pad], [pz, nz, b.minZ - pad, b.maxZ + pad]]) {
        if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) t1 = -1; continue; }
        const a = (lo - o) / d, c = (hi - o) / d; t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c));
      }
      if (t1 >= t0) { top = Math.max(top, b.maxY - y); thick = Math.max(thick, Math.min(b.maxX - b.minX, b.maxZ - b.minZ)); }
    }
    return top > -Infinity ? { top, thick } : null;
  };
  for (const R of net.roads) {
    if (!R.bridge || !R.hs || R.st.minor) continue;
    const P = R.dpts, S = R.ds, L = S[S.length - 1];
    const sample = (s) => {
      let i = 0; while (i < S.length - 2 && S[i + 1] < s) i++;
      const t = Math.max(0, Math.min(1, (s - S[i]) / (S[i + 1] - S[i] || 1)));
      const dx = P[i + 1][0] - P[i][0], dz = P[i + 1][1] - P[i][1], l = Math.hypot(dx, dz) || 1;
      return { x: P[i][0] + dx * t, z: P[i][1] + dz * t, dx: dx / l, dz: dz / l, y: R.hs[i] + (R.hs[i + 1] - R.hs[i]) * t + 0.05 };
    };
    const judge = (x, z, nx, nz, y, side, s, w = 0) => {
      const qx = x + nx * OUT, qz = z + nz * OUT;
      const land = Math.max(...[-1, 0, 1].map((k) => world.getGroundHeight(qx + nz * k * CRACK / 2, qz - nx * k * CRACK / 2, y, DROP)));
      const drop = y - land, o = other(R, qx, qz, y);
      let why = drop <= DROP + TOL ? (o ? 'road' : 'level') : null;
      const box = why ? null : guard(x, z, nx, nz, y) || guard(x, z, nx, nz, y, CRACK / 2);
      if (!why) why = !box ? (o ? 'hole' : higher(R, qx, qz, y) ? 'beside a higher deck' : 'no collider') : box.top < BRIDGE.barrier[2] - TOL ? 'low collider' : box.thick < 0.3 ? 'thin collider' : 'held';
      res.push({ R, side, s, x, z, nx, nz, y, w, drop, why });
    };
    for (let s = STEP / 2; s < L; s += STEP) {
      const q = sample(s), [left, right] = limits(R, s);
      for (const sg of [-1, 1]) {
        const e = sg > 0 ? right : -left, nx = -q.dz * sg, nz = q.dx * sg;
        judge(q.x + nx * e, q.z + nz * e, nx, nz, q.y, sg, s, right - left);
      }
    }
    for (const end of [0, 1]) { // across each end
      const s = end ? L - 0.01 : 0.01, q = sample(s), dx = end ? q.dx : -q.dx, dz = end ? q.dz : -q.dz, [left, right] = limits(R, s);
      for (let u = left + STEP / 2; u < right; u += STEP) judge(q.x - q.dz * u, q.z + q.dx * u, dx, dz, q.y, end ? 'end' : 'start', s);
    }
  }
  return res;
}

/** The road's centre line at the point nearest (x, z): { s, lat (+ toward side 1), y (deck surface) }. */
function onRoad(R, x, z) {
  const P = R.dpts, S = R.ds;
  let best = null;
  for (let i = 0; i + 1 < P.length; i++) {
    const dx = P[i + 1][0] - P[i][0], dz = P[i + 1][1] - P[i][1], l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - P[i][0]) * dx + (z - P[i][1]) * dz) / l2)), px = P[i][0] + dx * t, pz = P[i][1] + dz * t, d = Math.hypot(x - px, z - pz);
    if (!best || d < best.d) best = { d, s: S[i] + (S[i + 1] - S[i]) * t, lat: ((x - P[i][0]) * -dz + (z - P[i][1]) * dx) / Math.sqrt(l2), y: R.hs[i] + (R.hs[i + 1] - R.hs[i]) * t + 0.05 };
  }
  return best;
}

const glb = (l) => { const b = readFileSync(new URL(`../samples/public/vehicles/saloon/${l}.glb`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
await registerVehicleModel('saloon', { hero: glb('hero'), mid: glb('mid'), far: glb('far') });
const SPEC = carSpec(FLEET_CARS.find((c) => c.id === 'saloon'));

/**
 * One drive into the barrier at edge sample E (its stretch of barrier [s0, s1] along the road) at v m/s, deg degrees
 * to the edge. -> { past (m the centre went past the paved edge), sank (m under the deck), hit (largest impact), ran,
 * kept (the share of its speed it has at the end), spin (the largest yaw rate after the first contact, rad/s), turn (the
 * angle between its heading and the barrier's line at the end, degrees) } or null (no room to start).
 */
function drive(phys, E, s0, s1, v, deg) {
  const th = (deg * Math.PI) / 180, up = onRoad(E.R, E.x + E.nz, E.z - E.nx).s > E.s ? 1 : -1; // (nz, -nx): along the edge, toward s up
  // the start: the car's footprint 0.3 m clear of both edges, its nearest corner reaching this one at E; running up the
  // road or down it, whichever starts on this stretch of barrier
  const reach = (SPEC.length / 2) * Math.sin(th) + (SPEC.width / 2) * Math.cos(th), l0 = reach + 0.3, D = l0 / Math.sin(th);
  if (E.w < 2 * l0) return null;
  let dx = 0, dz = 0, sx = 0, sz = 0, ok = false;
  for (const f of [up, -up]) {
    const ax = E.nz * f, az = -E.nx * f;
    dx = ax * Math.cos(th) + E.nx * Math.sin(th); dz = az * Math.cos(th) + E.nz * Math.sin(th);
    sx = E.x - dx * D; sz = E.z - dz * D;
    const q = onRoad(E.R, sx, sz);
    // (every corner of the car on the deck: where the deck narrows toward a lane's end, a start square to the edge at E
    // could leave two wheels off it, and the car dropped under the barrier)
    const on = (a, b) => Math.abs(phys.getGroundHeight(sx + (dx * a * SPEC.length - dz * b * SPEC.width) / 2, sz + (dz * a * SPEC.length + dx * b * SPEC.width) / 2, q.y + 0.3) - q.y) < 0.3;
    if ((ok = q.s > s0 + 1 && q.s < s1 - 1 && on(0, 0) && on(1, 1) && on(1, -1) && on(-1, 1) && on(-1, -1))) break;
  }
  if (!ok) return null;
  const car = new VehicleController(SPEC);
  car.reset(new THREE.Vector3(sx, onRoad(E.R, sx, sz).y + 0.3, sz), Math.atan2(-dx, -dz), phys);
  car.velocity.set(dx * v, 0, dz * v);
  const ctl = { throttle: 0, brake: 0, steer: 0, handbrake: false };
  let past = -Infinity, sank = -Infinity, hit = 0, t = 0, spin = 0;
  for (; t < 1.5; t += DT) {
    car.step(DT, ctl, phys);
    hit = Math.max(hit, car.impact);
    if (hit) spin = Math.max(spin, Math.abs(car.angularVelocity.y));
    const p = car.position, q = onRoad(E.R, p.x, p.z);
    if (!(q.s > s0 && q.s < s1)) break; // past the stretch: an opening or the deck's end
    past = Math.max(past, pastEdge(E.R, E.side, q));
    sank = Math.max(sank, q.y - p.y);
    if (!Number.isFinite(p.x + p.y + p.z)) { past = Infinity; break; }
  }
  const turn = Math.asin(Math.min(1, Math.abs(-Math.sin(car.heading) * E.nx - Math.cos(car.heading) * E.nz))) * 180 / Math.PI;
  return { past, sank, hit, ran: t, kept: Math.hypot(car.velocity.x, car.velocity.z) / v, spin, turn };
}

for (let { city, map } of mapCities(Object.keys(ROADS))) {
  if (PREP[city]) map = PREP[city](map) || map;
  const t0 = Date.now();
  const world = new MapWorld({ scene: new THREE.Scene(), renderer: null, ...hills({ map, farlandUrl: false }), traffic: false, streaming: false, physics: false, roads: ROADS[city] || { bridgeRules: true } });
  await world.load(() => {});
  const o = world.offset, at = (e) => `${Math.round(e.x + o.x)},${Math.round(e.z + o.z)}`, name = (R) => (R.r.n || R.st.cls).slice(0, 40);
  // 1. the census
  const E = deckEdges(world), sum = {};
  for (const e of E) sum[e.why] = (sum[e.why] || 0) + STEP;
  const open = E.filter((e) => !['road', 'level', 'held'].includes(e.why));
  line(!open.length, `${city}: deck edges with a drop beside and no barrier collider ${String(open.length * STEP).padStart(5)} m  (${Object.entries(sum).map(([k, v]) => `${k} ${Math.round(v)} m`).join(', ')})`);
  const shown = new Set();
  for (const e of open) { const k = `${name(e.R)} ${e.side} ${e.why}`; if (shown.size < 12 && !shown.has(k)) { shown.add(k); log(`        ${e.why} on ${name(e.R)} (${e.side}) at ${at(e)}, drop ${e.drop.toFixed(1)} m`); } }
  // 2. drives: per side of each deck, its stretches that need a barrier (a drop of a metre or more), [s0, s1]
  const runs = [], idx = new Map(world.net.roads.map((R, i) => [R, i]));
  let cur = null;
  for (const e of E.filter((x) => x.side === 1 || x.side === -1).sort((a, b) => idx.get(a.R) - idx.get(b.R) || a.side - b.side || a.s - b.s)) {
    const ok = e.drop >= 1 && e.why !== 'road' && e.why !== 'level';
    if (ok && cur && cur.R === e.R && cur.side === e.side && e.s - cur.s1 <= STEP + 0.01) { cur.s1 = e.s; cur.list.push(e); } else if (ok) runs.push(cur = { R: e.R, side: e.side, s0: e.s, s1: e.s, list: [e] }); else cur = null;
  }
  const long = runs.filter((r) => r.s1 - r.s0 >= 30), pick = [];
  for (let i = 0; i < SPREAD && long.length; i++) { const r = long[Math.floor((i * long.length) / SPREAD)]; pick.push([r, r.list[Math.floor(r.list.length / 2)]]); }
  for (const [px, pz] of SPOTS[city] || []) {
    let best = null;
    for (const r of runs) for (const e of r.list) { const d = Math.hypot(e.x + o.x - px, e.z + o.z - pz); if (!best || d < best[2]) best = [r, e, d]; }
    if (best && best[2] < 3) pick.push(best.slice(0, 2)); else line(false, `${city}: no deck edge with a drop beside it at ${px},${pz} (where a drive left a deck)`);
  }
  const phys = world.createPhysics(), bad = [], glances = [];
  let n = 0, skipped = 0, hits = 0;
  pick.forEach(([r, e], i) => {
    const g = drive(phys, e, r.s0, r.s1, 20, 5); // a glance: it slides along the barrier
    if (g && g.hit) glances.push(g);
    for (const v of [20, 40]) {
      let deg = [10, 25, 45][(i + v / 20) % 3], d = drive(phys, e, r.s0, r.s1, v, deg);
      while (!d && deg > 10) d = drive(phys, e, r.s0, r.s1, v, (deg = deg === 45 ? 25 : 10)); // a narrow deck: a flatter angle
      if (!d) { skipped++; continue; }
      n++; if (d.hit > 1) hits++;
      if (d.past > 0 || d.sank > 0.5) bad.push(`${name(e.R)} at ${at(e)}: ${v} m/s, ${deg} deg: ${d.past > 0 ? `${d.past.toFixed(1)} m past the edge` : `${d.sank.toFixed(1)} m under the deck`}`);
    }
  });
  line(!bad.length && n >= pick.length, `${city}: ${n} drives into deck barriers (20 and 40 m/s, 10 to 45 deg) stay on the deck: ${n - bad.length} of ${n}, ${hits} hit the barrier, ${skipped} with no room to start  (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  for (const b of bad) log(`        ${b}`);
  const med = (k) => glances.map((g) => g[k]).sort((a, b) => a - b)[glances.length >> 1], k = med('kept'), w = med('spin');
  line(glances.length >= pick.length / 2 && k >= KEEP && w <= SPIN, `${city}: ${glances.length} glances off deck barriers (20 m/s, 5 deg) keep ${Math.round(k * 100)} % of their speed, spin at most ${w.toFixed(2)} rad/s and end ${med('turn').toFixed(1)} deg off the barrier's line (medians; at least ${KEEP * 100} %, at most ${SPIN} rad/s)`);
}
process.exit(failures ? 1 : 0);
