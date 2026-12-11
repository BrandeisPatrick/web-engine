// How every drivable car brakes, turns and pulls, against the targets in test/fixtures/drive-targets.json (no browser).
// The cars: the Blender bodies (samples/public/vehicles/, specs from their files) with the city fleet's tunes
// (samples/shared/fleet.js) and, for the vans no city lets the player drive, the engine's own body spec (carSpecFor);
// Night NYC's taxi, sedan and interceptor (samples/nyc-night/cars.js); Miami's hero car (samples/miami-drive/spec.js).
// Per car, on a flat dry road at 120 Hz:
//   - full brake from 50 and 100 km/h through the keyboard's pedal ramp (0.12 s): distance, time, the delay to 90 % of
//     the full deceleration, and how far it drifts sideways or turns (it must stay straight);
//   - full brake at 80 km/h in a bend (a gentle 0.3 g one and at the grip limit), the steer held: the largest sideslip;
//   - 0 to 100 km/h and top speed (printed; 0-100 checked), the steady cornering grip at 60 km/h on full key;
//   - the handbrake alone from 50 km/h for 1 s: the deceleration on a straight, the turn with full steer.
// Prints one table, then the checks. Run: node test/drive-targets.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { Vector3 } from 'three';
import { VehicleController } from '../src/physics/VehicleController.js';
import { registerVehicleModel } from '../src/world/VehicleModel.js';
import { carSpecFor } from '../src/world/CarVisual.js';
import { FLEET, carSpec } from '../samples/shared/fleet.js';
import { CARS } from '../samples/nyc-night/cars.js';
import { CAR_SPEC } from '../samples/miami-drive/spec.js';

const TARGETS = JSON.parse(readFileSync(new URL('./fixtures/drive-targets.json', import.meta.url), 'utf8')).player;
const DIR = new URL('../samples/public/vehicles/', import.meta.url);
const glb = (t, l) => { const b = readFileSync(new URL(`${t}/${l}.glb`, DIR)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
for (const t of readdirSync(DIR).filter((f) => !f.includes('.'))) await registerVehicleModel(t, { hero: glb(t, 'hero'), mid: glb(t, 'mid'), far: glb(t, 'far') });

const DT = 1 / 120, G = 9.81, RAMP = 0.12; // VehicleInput's PEDAL ramp: full brake 0.12 s after the key goes down
let failures = 0;
const lines = [];
function check(name, value, lo, hi, unit = '') {
  const ok = Number.isFinite(value) && value >= lo && value <= hi;
  if (!ok) failures++;
  lines.push(`${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(58)} ${Number.isFinite(value) ? value.toFixed(2).padStart(8) : String(value).padStart(8)} ${unit}   [${lo} .. ${hi}]`);
}

// ---- the cars
const SPECS = {};
for (const f of FLEET) SPECS[f.type] = f.car ? carSpec(f.car) : carSpecFor(f.type);
for (const c of CARS) if (!FLEET.some((f) => f.car && f.car.id === c.id)) SPECS[`nyc:${c.id}`] = carSpec(c);
SPECS['miami:hero'] = CAR_SPEC;
const classOf = (name) => Object.entries(TARGETS.classes).find(([, k]) => k.cars.includes(name));
for (const name of Object.keys(SPECS)) if (!classOf(name)) check(`${name}: has a class in drive-targets.json`, 0, 1, 1);

// ---- runs
const newCar = (spec) => new VehicleController(spec).reset(new Vector3(), 0, null);
const upTo = (c, v) => { let t = 0; while (c.forwardSpeed < v && t < 60) { c.step(DT, { throttle: 1 }); t += DT; } return t; };
function hold(c, v, secs, steer = 0) {
  for (let i = 0; i < secs / DT; i++) { const e = v - c.forwardSpeed; c.step(DT, { throttle: Math.max(0, Math.min(1, e * 2 + 0.3)), brake: e < -0.5 ? 0.2 : 0, steer }); }
}
const fwdSpeed = (c) => c.forwardSpeed;
function sideslip(c) {
  const q = c.quaternion, rx = 1 - 2 * (q.y * q.y + q.z * q.z), rz = 2 * (q.x * q.z - q.w * q.y);
  return Math.abs(Math.atan2(c.velocity.x * rx + c.velocity.z * rz, Math.max(Math.abs(fwdSpeed(c)), 0.5))) * 180 / Math.PI;
}
const pedal = (t) => Math.min(1, t / RAMP);
function brakeRun(spec, kmh) {
  const c = newCar(spec), v0 = kmh / 3.6;
  upTo(c, v0); hold(c, v0, 2.5);
  const x0 = c.position.x, z0 = c.position.z, h0 = c.heading, u0 = c.forwardSpeed, dec = [];
  let t = 0, prev = u0;
  while (c.forwardSpeed > 0.05 && t < 15) { t += DT; c.step(DT, { brake: pedal(t) }); dec.push((prev - c.forwardSpeed) / DT); prev = c.forwardSpeed; }
  const k = (v0 / u0) ** 2; // the settled speed is within a few cm/s of v0: scale the distance to exactly v0
  const n = dec.length, plateau = dec.slice(Math.floor(n * 0.3), Math.floor(n * 0.8)).reduce((a, b) => a + b, 0) / Math.max(1, Math.floor(n * 0.8) - Math.floor(n * 0.3));
  const dx = c.position.x - x0, dz = c.position.z - z0, fx = -Math.sin(h0), fz = -Math.cos(h0);
  return { d: Math.hypot(dx, dz) * k, t, g: plateau / G, t90: (dec.findIndex((a) => a >= 0.9 * plateau) + 1) * DT, lat: Math.abs(dx * fz - dz * fx), yaw: Math.abs(c.heading - h0) * 180 / Math.PI };
}
function bendBrake(spec, steer) {
  const c = newCar(spec), v = 80 / 3.6;
  upTo(c, v); hold(c, v, 3, steer);
  let slip = 0, t = 0;
  while (c.forwardSpeed > 5 && t < 6) { t += DT; c.step(DT, { brake: pedal(t), steer }); slip = Math.max(slip, sideslip(c)); }
  return slip;
}
function accel(spec) {
  const c = newCar(spec), t100 = upTo(c, 100 / 3.6);
  let top = 0;
  for (let i = 0; i < 80 / DT; i++) { c.step(DT, { throttle: 1 }); top = Math.max(top, c.forwardSpeed); }
  return { t100, top: top * 3.6 };
}
function corner(spec) { // steady lateral g at 60 km/h, full key (the speed-sensitive lock asks for about the grip limit)
  const c = newCar(spec), v = 60 / 3.6;
  upTo(c, v); hold(c, v, 1);
  let best = 0;
  for (let i = 0; i < 6 / DT; i++) {
    const e = v - c.forwardSpeed;
    c.step(DT, { throttle: Math.max(0, Math.min(1, e * 2 + 0.3)), steer: Math.min(1, i * DT / 1.5) });
    if (i * DT > 3) best = Math.max(best, Math.abs(c.localAccel.x));
  }
  return best / G;
}
function handbrake(spec, steer) {
  const c = newCar(spec), v = 50 / 3.6;
  upTo(c, v); hold(c, v, 1);
  const u0 = c.forwardSpeed, h0 = c.heading;
  for (let i = 0; i < 1 / DT; i++) c.step(DT, { handbrake: true, steer });
  return { g: (u0 - c.speed) / G, yaw: Math.abs(c.heading - h0) * 180 / Math.PI };
}

// ---- table and checks
const A = TARGETS.all, rows = [];
const f = (x, n = 1, w = 6) => x.toFixed(n).padStart(w);
for (const [name, spec] of Object.entries(SPECS)) {
  const cls = classOf(name); if (!cls) continue;
  const [cn, K] = cls, mass = new VehicleController(spec).spec.mass;
  const b50 = brakeRun(spec, 50), b100 = brakeRun(spec, 100), s1 = bendBrake(spec, 0.25), s2 = bendBrake(spec, 1);
  const a = accel(spec), cg = corner(spec), hb = handbrake(spec, 0), hbt = handbrake(spec, 1);
  rows.push(`${name.padEnd(16)} ${cn.padEnd(9)} ${f(mass, 0)} | ${f(b50.d)} ${f(b100.d)} ${f(b100.t, 2)} ${f(b100.g, 2)} ${f(b100.t90, 2)} | ${f(b100.lat, 2)} ${f(Math.max(s1, s2))} | ${f(a.t100)} ${f(a.top, 0)} ${f(cg, 2)} | ${f(hb.g, 2)} ${f(hbt.yaw, 0)}`);
  check(`${name}: 100-0 km/h`, b100.d, ...K.stop100, 'm');
  check(`${name}: 50-0 km/h`, b50.d, ...K.stop50, 'm');
  check(`${name}: delay to 90 % of full braking`, b100.t90, 0, A.response90.max, 's');
  check(`${name}: full braking: sideways drift`, b100.lat, 0, A.straight.lateral, 'm');
  check(`${name}: full braking: heading change`, b100.yaw, 0, A.straight.yawDeg, 'deg');
  check(`${name}: full braking in a 0.3 g bend: max sideslip`, s1, 0, A.bendSlipDeg.max, 'deg');
  check(`${name}: full braking at the grip limit: max sideslip`, s2, 0, A.bendSlipDeg.max, 'deg');
  check(`${name}: 0-100 km/h`, a.t100, ...K.t100, 's');
  check(`${name}: steady cornering at 60 km/h`, cg, ...K.corner, 'g');
  check(`${name}: handbrake from 50 km/h, straight`, hb.g, ...A.handbrake.decelG, 'g');
  check(`${name}: handbrake turn from 50 km/h, 1 s`, hbt.yaw, A.handbrake.turnDeg, 360, 'deg');
}

console.log('Drive targets: braking, grip and pull of every drivable car (test/fixtures/drive-targets.json)\n');
console.log('car              class      kg   |  50-0  100-0 m  time s    g  t90 s | drift m slip deg | 0-100 s  top  corner g | hb g  hb turn deg');
for (const r of rows) console.log(r);
console.log('');
for (const l of lines) console.log(l);
console.log(failures ? `\n${failures} FAILED` : `\nall ${lines.length} checks passed`);
process.exit(failures ? 1 : 0);
