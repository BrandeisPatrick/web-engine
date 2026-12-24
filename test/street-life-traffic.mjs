// The traffic's part of a city's street life (src/world/TrafficSim.js closures, closed, roles) on made-up streets, no
// browser: cars leave a closed kerb lane before the cones and never drive through it, by gaps on an open road and by
// the zip on a busy one, without touching each other; none spawns in it; a shut street has no traffic and the rest goes
// on; a siren gets through a street with cars on both sides, which move right, slow down and go on afterwards; a refuse
// truck stops and starts. Without the options the sim steps as before. Run: node test/street-life-traffic.mjs
import { TrafficSim } from '../src/world/TrafficSim.js';

let failures = 0;
const check = (name, ok, note = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${note !== '' ? `   (${note})` : ''}`); };
const st = (o) => ({ base: 'primary', hw: 4, parkW: 0, lanes: 2, oneway: true, markings: 1, sh: [0, 0], ...o });
const DT = 1 / 30;
/** Two cars' boxes overlap by more than 0.25 m each way (centres, as drawn). */
function overlap(a, b) {
  if (Math.abs(a.x - b.x) > 12 || Math.abs(a.z - b.z) > 12) return false;
  const sat = (p, q) => { const dx = q.x - p.x, dz = q.z - p.z, al = Math.abs(dx * p.fx + dz * p.fz), lt = Math.abs(dz * p.fx - dx * p.fz), c = Math.abs(p.fx * q.fx + p.fz * q.fz), s = Math.abs(p.fx * q.fz - p.fz * q.fx);
    return al < p.L / 2 + (q.L / 2) * c + (q.W / 2) * s - 0.25 && lt < p.W / 2 + (q.W / 2) * c + (q.L / 2) * s - 0.25; };
  return sat(a, b) && sat(b, a);
}

// ---- 1. a closed kerb lane on a one-way street, open and busy
for (const [name, count] of [['open road', 14], ['busy road', 46]]) {
  const roads = [{ pts: [[0, 0], [0, -900]], st: st() }, { pts: [[0, -900], [200, -900], [200, 0], [0, 0]], st: st({ lanes: 2 }) }];
  const cl = [2, -470, 0, -1, 25, 1.9]; // the right lane (x = +2) from z = -445 to -495
  const sim = new TrafficSim({ roads, groundAt: () => 0, seed: 5, count, recycleRadius: 1e5, spawnRadius: 1e4, closures: [cl] });
  sim.build();
  const L = sim.lanes.find((l) => l.shut), inside = (v) => Math.abs(v.x - 2) < 1.2 && v.z < -445 && v.z > -495;
  check(`${name}: the closure is on one lane, beside an open one`, sim.stats.shut === 1 && sim.stats.shutSkipped === 0 && !sim.lanes[L.shut.to].shut);
  check(`${name}: no spawn point in it`, !sim.spawnPts.some((p) => p.lane === L.id && p.s > L.shut.s0 - 40 && p.s < L.shut.s1));
  let through = 0, hits = 0, passed = 0, jump = 0, moving = 0, n = 0;
  const last = new Map();
  for (let i = 0; i < 240 / DT; i++) {
    sim.update(DT);
    for (const v of sim.vehicles) {
      if (inside(v)) through++;
      const p = last.get(v.id); if (p) { if (p.z > -520 && v.z <= -520 && Math.abs(v.x) < 5) passed++; if (!v.respawned) jump = Math.max(jump, Math.hypot(v.x - p.x, v.z - p.z) - Math.max(v.v, p.v) * DT); }
      last.set(v.id, { x: v.x, z: v.z, v: v.v }); v.respawned = false;
      if (i % 30 === 0) { n++; if (v.v > 0.5) moving++; }
    }
    if (i % 10 === 0) for (let a = 0; a < sim.vehicles.length; a++) for (let b = a + 1; b < sim.vehicles.length; b++) if (overlap(sim.vehicles[a], sim.vehicles[b])) hits++;
  }
  check(`${name}: no car in the closed part`, through === 0, through);
  check(`${name}: cars merge and get past it`, sim.merged > 5 && passed >= 10, `${sim.merged} merged, ${passed} past`);
  check(`${name}: no two cars in each other`, hits === 0, hits);
  check(`${name}: no car jumps sideways`, jump < 0.12, `${jump.toFixed(3)} m a step`);
  check(`${name}: the road keeps moving`, moving / n > (count > 20 ? 0.4 : 0.7), (moving / n).toFixed(2));
}

// ---- 2. a street shut to traffic between two junctions
{
  const two = (o) => st({ lanes: 2, oneway: false, base: 'secondary', ...o });
  const roads = [{ pts: [[-200, 0], [0, 0], [200, 0], [400, 0]], st: two() }, { pts: [[0, -300], [0, 0], [0, 300]], st: two() }, { pts: [[200, -300], [200, 0], [200, 300]], st: two() }];
  const sim = new TrafficSim({ roads, groundAt: () => 0, seed: 2, count: 24, recycleRadius: 1e5, spawnRadius: 1e4, closed: [[100, 0, 30]] });
  sim.build();
  let inIt = 0; for (let i = 0; i < 120 / DT; i++) { sim.update(DT); for (const v of sim.vehicles) if (v.x > 14 && v.x < 186 && Math.abs(v.z) < 4) inIt++; }
  check('a shut street: no car in it', inIt === 0, inIt);
  check('a shut street: the others go on', sim.summary().avgSpeed > 3, sim.summary().avgSpeed.toFixed(1));
}

// ---- 3. a siren down a two-way street with cars ahead of it and coming towards it, and a refuse truck
{
  const w = st({ lanes: 2, oneway: false, hw: 5.7, parkW: 2.2, base: 'secondary', sh: [0.3, 0.3] });
  const roads = [{ pts: [[0, 0], [0, -1500]], st: w }];
  const roles = [{ type: 'test-engine', role: 'siren', L: 9.2, W: 2.5, H: 3.3, Hc: 3.3, WB: 5.2, every: [5, 6], first: 1 }, { type: 'test-refuse', role: 'refuse', L: 8.8, W: 2.5, H: 3.3, Hc: 3.3, WB: 4.8, every: [5, 6], first: 1 }];
  const sim = new TrafficSim({ roads, groundAt: () => 0, seed: 4, count: 26, recycleRadius: 1e5, spawnRadius: 700, spawn: { x: 0, z: -750 }, roles });
  sim.build();
  const [S, R] = sim.vehicles.filter((v) => v.role);
  check('roles: after the fleet, waiting', sim.vehicles.length === 28 && !S.active && !R.active && sim.vehicles.indexOf(S) === 26);
  sim.setView(0, 10, -750);
  let over = 0, hits = 0, best = 0, far = 0, aside = 0, halts = 0, was = 0, z0 = null, seenT = 0, spd = 0;
  for (let i = 0; i < 260 / DT; i++) {
    sim.update(DT);
    if (S.active) {
      if (z0 === null || S.respawned) { z0 = S.z; S.respawned = false; }
      best = Math.max(best, Math.abs(S.z - z0)); seenT += DT; spd += S.v * DT;
      for (const u of sim.vehicles) if (u.active && u !== S) {
        if (u !== R && u._ahead === undefined && (u.z - S.z) * S.fz > 3 && (u.fz * S.fz) > 0) u._ahead = true;
        if (u._ahead && (u.z - S.z) * S.fz < -3 && u.fz * S.fz > 0) { u._ahead = false; over++; }
        if (u.off > 0.5) aside++;
      }
    }
    if (R.active) { if (R.v < 0.1 && was > 0.1) halts++; was = R.v; far = Math.max(far, R.v); }
    if (i % 5 === 0) for (let a = 0; a < sim.vehicles.length; a++) for (let b = a + 1; b < sim.vehicles.length; b++) if (sim.vehicles[a].active && sim.vehicles[b].active && overlap(sim.vehicles[a], sim.vehicles[b])) hits++;
  }
  check('siren: it comes and drives', best > 250, `${best.toFixed(0)} m, ${(spd / seenT).toFixed(1)} m/s on average`);
  check('siren: cars move aside and it passes them', aside > 100 && over >= 3, `${over} passed`);
  check('siren: it touches none', hits === 0, hits);
  const after = sim.vehicles.filter((v) => v.active && !v.role && Math.abs(v.off) > 0.05 && !(v.pull > 0) && Math.abs(v.offT - v.off) < 0.01);
  check('siren: the cars go back to their lane', after.length === 0, after.length);
  check('refuse truck: a round of stops', halts >= 3 && far > 3, `${halts} stops`);
}

// ---- 4. without the options the sim is the one it was: the same options as null step for step
{
  const roads = [{ pts: [[0, 0], [0, -600], [300, -600]], st: st({ oneway: false }) }];
  const run = (o) => { const s = new TrafficSim({ roads, groundAt: () => 0, seed: 9, count: 12, ...o }); s.build(); for (let i = 0; i < 600; i++) s.update(DT); return s.vehicles.map((v) => [v.x, v.z, v.yaw]).flat().join(); };
  check('no options: unchanged', run({}) === run({ closures: [], closed: [], roles: [] }));
}
console.log(failures ? `\n${failures} failed` : '\nall passed');
process.exit(failures ? 1 : 0);
