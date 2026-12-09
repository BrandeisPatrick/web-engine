// How the traffic slows and stops (src/world/TrafficSim.js), against test/fixtures/drive-targets.json "traffic": scripted
// scenes on a 1.6 km one-way street (50 km/h unless a scene sets the lane's speed), a crossing street with a signal for
// the red light, no browser. Each scene places one or two traffic cars by hand, moves the player's box (the info object
// setPlayer takes) and steps the sim at 60 Hz:
//   1. the player cruising at 50 km/h, a traffic car behind: it holds its speed and its gap, no hard braking;
//   2. the player brakes at 9.5 and 10.5 m/s^2 from 50 km/h with a traffic car following at its own settled gap;
//   3. the player cuts in 12 m ahead of a car at 50 km/h and brakes hard;
//   4. the player stopped in the lane, traffic arriving at 50, 72 and 97 km/h;
//   5. a traffic car stopped ahead, the follower at 50 and 72 km/h; the lead car braking at 8 m/s^2 from 50 km/h;
//   6. a red light, a car arriving at 50 km/h: it stops before the line.
// Per scene: where it starts to brake, its peak deceleration, the smallest bumper gap, and "snaps" (a speed drop over
// 12 m/s^2 in one step: the hard safety rule freezing a car that braked too late). Run: node test/traffic-brakes.mjs
import { readFileSync } from 'node:fs';
import { TrafficSim } from '../src/world/TrafficSim.js';

const T = JSON.parse(readFileSync(new URL('./fixtures/drive-targets.json', import.meta.url), 'utf8')).traffic;
const DT = 1 / 60;
let failures = 0;
const lines = [], rows = [];
function check(name, value, lo, hi, unit = '') {
  const ok = Number.isFinite(value) && value >= lo && value <= hi;
  if (!ok) failures++;
  lines.push(`${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(64)} ${Number.isFinite(value) ? value.toFixed(2).padStart(8) : String(value).padStart(8)} ${unit}   [${lo} .. ${hi}]`);
}

function makeSim(signal = false) {
  const st = { base: 'primary', hw: 4, parkW: 0, lanes: 2, oneway: true, markings: 1 };
  const roads = [{ pts: [[0, 0], [0, -800], [0, -1600]], st }];
  if (signal) roads.push({ pts: [[-400, -800], [0, -800], [400, -800]], st: { ...st, base: 'secondary' } });
  const sim = new TrafficSim({ roads, signals: signal ? [{ x: 0, z: -800, a: [0, -1], b: [1, 0], ha: 4, hb: 4, si: 0, offset: 0 }] : [], groundAt: () => 0, seed: 3, count: 4, recycleRadius: 1e5, spawnRadius: 50 });
  sim.build();
  for (const v of sim.vehicles) { v.active = false; if (sim.lanes[v.lane]) sim.lanes[v.lane].veh = sim.lanes[v.lane].veh.filter((u) => u !== v); }
  sim._touched.length = 0;
  return sim;
}
// the main street's right-hand lane from z = 0 (heading -Z)
const mainLane = (sim) => sim.lanes.find((L) => !L.conn && Math.abs(L.x[0]) < 6 && L.z[0] > L.z[L.z.length - 1] && L.z[0] > -5);
function put(sim, i, lane, s, v) {
  const u = sim.vehicles[i];
  u.active = true; sim._place(u, { lane: lane.id, s }); u.v = v; u.drv = 1; u.T = T.headway.value; u.amax = 2.0;
  return u;
}
const player = (x, z) => ({ x, y: 0, z, fx: 0, fz: -1, hl: 2.3, hw: 1.0, rx: 1, rz: 2.3 });
const gapTo = (f, pl) => (f.z - pl.z) - f.L / 2 - pl.hl; // both heading -Z
/** Step the sim `secs`, tracking the follower f: peak deceleration, snaps, smallest gap (gap(f)), first braking gap. */
function watch(sim, f, secs, gap, before = () => {}, after = () => {}) {
  const r = { peak: 0, snaps: 0, minGap: Infinity, brakeAt: NaN };
  for (let t = 0; t < secs; t += DT) {
    before(t); const pv = f.v; sim.update(DT); after(t);
    const d = (pv - f.v) / DT, g = gap();
    r.peak = Math.max(r.peak, d); if (d > 12) r.snaps++;
    r.minGap = Math.min(r.minGap, g); if (!(r.brakeAt >= 0) && d > 0.5) r.brakeAt = g;
  }
  return r;
}
const row = (name, r, extra = '') => rows.push(`${name.padEnd(46)} ${Number.isFinite(r.brakeAt) ? r.brakeAt.toFixed(0).padStart(5) : '    -'} m ${r.peak.toFixed(1).padStart(6)} m/s2 ${r.minGap.toFixed(2).padStart(7)} m ${String(r.snaps).padStart(3)}  ${extra}`);
const v50 = 50 / 3.6;

// 1. the player cruising at 50, a traffic car 40 m behind
{
  const sim = makeSim(), L = mainLane(sim); L.v0 = v50 * 1.2;
  const f = put(sim, 0, L, 20, v50), pl = player(L.x[0], L.z[0] - 60);
  sim.setPlayer(pl);
  let vmin = Infinity, vmax = 0, hard = 0;
  const r = watch(sim, f, 30, () => gapTo(f, pl), () => { pl.z -= v50 * DT; }, (t) => { if (t > 3) { vmin = Math.min(vmin, f.v); vmax = Math.max(vmax, f.v); if (f.acc < -3) hard += DT; } });
  row('player cruising at 50, a car behind', r, `speed ${(vmin * 3.6).toFixed(1)}..${(vmax * 3.6).toFixed(1)} km/h`);
  check('player cruising at 50: follower speed spread', (vmax - vmin) / v50, 0, T.follow.spread);
  check('player cruising at 50: follower braking harder than 3 m/s2', hard, 0, T.follow.hardSeconds, 's');
  check('player cruising at 50: follower gap', r.minGap, 15, 60, 'm');
}
// 2. the player brakes hard from 50 with a traffic car following at its settled gap
for (const pd of [9.5, 10.5]) {
  const sim = makeSim(), L = mainLane(sim); L.v0 = v50;
  const f = put(sim, 0, L, 60 - 2.3 - (3 + v50 * 1.6) - 2.4, v50), pl = player(L.x[0], L.z[0] - 60);
  sim.setPlayer(pl);
  let pv = v50;
  watch(sim, f, 4, () => 0, () => { pl.z -= pv * DT; });
  const g0 = gapTo(f, pl);
  const r = watch(sim, f, 8, () => gapTo(f, pl), () => { pv = Math.max(0, pv - pd * DT); pl.z -= pv * DT; });
  row(`player brakes at ${pd} m/s2 from 50, car following`, r, `gap ${g0.toFixed(1)} m at the start`);
  check(`player brakes at ${pd} from 50: smallest gap`, r.minGap, T.minGap.min, 99, 'm');
  check(`player brakes at ${pd} from 50: follower peak deceleration`, r.peak, 0, T.emergencyPeak.max, 'm/s2');
  check(`player brakes at ${pd} from 50: snaps`, r.snaps, 0, 0);
}
// 3. the player cuts in 12 m ahead of a car at 50 and brakes hard
{
  const sim = makeSim(), L = mainLane(sim); L.v0 = v50;
  const f = put(sim, 0, L, 60, v50);
  watch(sim, f, 2, () => 0);
  const pl = player(f.x, f.z - f.L / 2 - 12 - 2.3);
  sim.setPlayer(pl);
  let pv = v50;
  const r = watch(sim, f, 6.5, () => gapTo(f, pl), (t) => { if (t >= 0.5) pv = Math.max(0, pv - 9.5 * DT); pl.z -= pv * DT; });
  row('player cuts in 12 m ahead at 50, brakes hard', r);
  check('cut-in 12 m ahead, then a hard stop: smallest gap', r.minGap, T.minGap.min, 99, 'm');
  check('cut-in 12 m ahead, then a hard stop: snaps', r.snaps, 0, 0);
}
// 4. the player stopped in the lane, traffic arriving
for (const kmh of [50, 72, 97]) {
  const sim = makeSim(), L = mainLane(sim); L.v0 = kmh / 3.6;
  const f = put(sim, 0, L, 20, kmh / 3.6), pl = player(L.x[0], L.z[0] - 400);
  sim.setPlayer(pl);
  const r = watch(sim, f, 40, () => gapTo(f, pl));
  row(`player stopped ahead, car at ${kmh} km/h`, r);
  check(`player stopped ahead, car at ${kmh}: smallest gap`, r.minGap, T.minGap.min, 99, 'm');
  check(`player stopped ahead, car at ${kmh}: snaps`, r.snaps, 0, 0);
  if (kmh <= 72) check(`player stopped ahead, car at ${kmh}: peak deceleration (ordinary stop)`, r.peak, 0, T.ordinaryPeak.max, 'm/s2');
  else check(`player stopped ahead, car at ${kmh}: peak deceleration`, r.peak, 0, T.hard.value, 'm/s2');
}
// 5. a traffic car stopped ahead; a lead car braking at 8 m/s2
for (const kmh of [50, 72]) {
  const sim = makeSim(), L = mainLane(sim); L.v0 = kmh / 3.6;
  const a = put(sim, 1, L, 300, 0), f = put(sim, 0, L, 20, kmh / 3.6);
  a.amax = 0; // parked: it neither moves nor accelerates
  const r = watch(sim, f, 40, () => a.s - f.s - (a.L + f.L) / 2);
  row(`car stopped ahead, follower at ${kmh} km/h`, r);
  check(`car stopped ahead, follower at ${kmh}: smallest gap`, r.minGap, T.minGap.min, 99, 'm');
  check(`car stopped ahead, follower at ${kmh}: peak deceleration (ordinary stop)`, r.peak, 0, T.ordinaryPeak.max, 'm/s2');
}
{
  const sim = makeSim(), L = mainLane(sim); L.v0 = v50;
  const a = put(sim, 1, L, 80, v50), f = put(sim, 0, L, 80 - (3 + v50 * 1.6) - (a.L + sim.vehicles[0].L) / 2, v50);
  watch(sim, f, 4, () => 0);
  let va = a.v; a.amax = 0; // scripted: the lead car keeps the speed set here (amax 0: its own IDM does nothing)
  const r = watch(sim, f, 8, () => a.s - f.s - (a.L + f.L) / 2, () => { va = Math.max(0, va - 8 * DT); a.v = va; }, () => { a.v = va; });
  row('lead car brakes at 8 m/s2 from 50', r);
  check('lead car brakes at 8 m/s2 from 50: smallest gap', r.minGap, T.minGap.min, 99, 'm');
  check('lead car brakes at 8 m/s2 from 50: snaps', r.snaps, 0, 0);
}
// 6. a red light
{
  const sim = makeSim(true), L = sim.lanes.find((l) => !l.conn && l.ctrl === 1 && l.sig && Math.abs(l.x[0]) < 6);
  sim.sigState[0] = 3; // phase 3: group 0 (the main street, along a = -Z) red
  L.v0 = v50;
  const f = put(sim, 0, L, Math.max(0, L.len - 200), v50);
  const r = watch(sim, f, 30, () => (f.lane === L.id ? L.len - f.s - f.L / 2 : -99));
  row('red light, car arriving at 50 km/h', r, 'gap = to the stop line');
  check('red light from 50: stops before the line', r.minGap, 0, 5, 'm');
  check('red light from 50: peak deceleration (ordinary stop)', r.peak, 0, T.ordinaryPeak.max, 'm/s2');
}

console.log('Traffic braking scenes (src/world/TrafficSim.js; targets in test/fixtures/drive-targets.json)\n');
console.log('scene                                          brakes at    peak        min gap   snaps');
for (const r of rows) console.log(r);
console.log('');
for (const l of lines) console.log(l);
console.log(failures ? `\n${failures} FAILED` : `\nall ${lines.length} checks passed`);
process.exit(failures ? 1 : 0);
