// Runs the Node-capable recipes of docs/HOWTO.md (their source is test/howto/recipes.js) and checks they do what the
// recipe says: the van spec is heavier and slower, PoseInterpolator blends between steps, static boxes and loose bodies collide, a car drives a small
// track over a heightfield with a surface provider. The browser-only recipes run in test/browser/howto.mjs.
import * as THREE from 'three';
import { vanSpec, poseInterpolator, physicsBodies, smallTrack, weatheredProps, gateRace } from './howto/recipes.js';
import pilot from './howto/pilot.mjs';
import { PhysicsWorld, VehicleController, ROAD_CAR_SPEC } from '@vibe/engine/physics';
import { ShellState } from '@vibe/engine/ui';

let failures = 0;
function check(name, ok, detail = '') {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`);
}
const DT = 1 / 120;

// --- van-spec: the spread spec is heavier and slower than the road car, and its limiter holds 42 m/s
{
  const physics = new PhysicsWorld();
  const van = vanSpec(), car = new VehicleController(ROAD_CAR_SPEC);
  const full = { throttle: 1, brake: 0, steer: 0, handbrake: false };
  for (const v of [van, car]) v.reset(new THREE.Vector3(0, 0, 0), 0, physics);
  let van5 = 0, car5 = 0, vanTop = 0;
  for (let i = 0; i < 120 * 60; i++) {                          // 60 s of full throttle down a flat -Z
    van.step(DT, full, physics); if (i < 600) car.step(DT, full, physics);
    if (i === 599) { van5 = van.speed; car5 = car.speed; }
    vanTop = Math.max(vanTop, van.speed);
  }
  check('van-spec: the mass and power took effect', van.spec.mass === 2200 && van.spec.motorPower === 90e3 && van.spec.length === ROAD_CAR_SPEC.length);
  check('van-spec: slower off the line than the road car (5 s)', van5 < car5, `${(van5 * 3.6).toFixed(0)} vs ${(car5 * 3.6).toFixed(0)} km/h`);
  check('van-spec: top speed held at about vMax 42 m/s', vanTop > 35 && vanTop < 43, `${vanTop.toFixed(1)} m/s`);
}

// --- pose-interpolator: a stand-in engine that runs the system's hooks like Engine does (fixed steps, then update)
{
  const systems = [];
  const engine = { addSystem: (s) => { systems.push(s); return s; } };
  const physics = new PhysicsWorld();
  const carMesh = new THREE.Object3D();
  const { car } = poseInterpolator({ engine, physics, carMesh });
  const sys = systems[0];
  for (let i = 0; i < 240; i++) sys.fixedUpdate(DT);            // 2 s of full throttle
  const prev = car.position.clone();
  sys.fixedUpdate(DT);
  sys.update(1 / 60, 0.5);
  const mid = prev.clone().lerp(car.position, 0.5);
  check('pose-interpolator: car moved under throttle', car.position.length() > 5, `${car.position.length().toFixed(2)} m`);
  check('pose-interpolator: alpha 0.5 draws halfway between the last two steps', carMesh.position.distanceTo(mid) < 1e-9);
  sys.update(1 / 60, 1);
  check('pose-interpolator: alpha 1 draws the current step', carMesh.position.distanceTo(car.position) < 1e-9);
}

// --- physics-bodies: the crate falls and rests on the ground, the ball bounces, the wall is a collider
{
  const { physics, dyn, crate, mesh, step } = physicsBodies();
  for (let i = 0; i < 600; i++) step(DT);                        // 5 s
  check('physics-bodies: the crate rests on the ground (centre at its half height)', Math.abs(mesh.position.y - 0.4) < 0.02, `y ${mesh.position.y.toFixed(3)}`);
  const hits = [];
  physics.queryColliders(0, -10, 1, hits);
  check('physics-bodies: the wall is a static collider', hits.some((b) => b.maxY > 1.9 && b.minZ < -10 && b.maxZ > -10));
  check('physics-bodies: both bodies exist', dyn.stats.bodies >= 2 || dyn.bodies.alive.filter(Boolean).length >= 2);
  const kerb = []; physics.queryColliders(5, 0, 0.5, kerb);
  check('physics-bodies: the kerb box (min / max form) is registered', kerb.length > 0);
  void crate;
}

// --- small-track: the car drives down the road over the hills and stays on the ground
{
  const { physics, car, hills, ground } = smallTrack();
  const c = { throttle: 0.6, brake: 0, steer: 0, handbrake: false };
  let maxGap = 0;
  for (let i = 0; i < 1200; i++) {                               // 10 s
    car.step(DT, c, physics);
    if (car.grounded) maxGap = Math.max(maxGap, Math.abs(car.position.y - hills(car.position.x, car.position.z)));
  }
  check('small-track: the car drove down the road (-Z)', car.position.z < -50, `z ${car.position.z.toFixed(1)}`);
  check('small-track: it stayed on the road', Math.abs(car.position.x) < 5, `x ${car.position.x.toFixed(2)}`);
  check('small-track: grounded on the heightfield', car.grounded && maxGap < 0.3, `max gap ${maxGap.toFixed(3)} m`);
  const out = physics.surfaceAt(20, 0);
  check('small-track: grass beside the road has less grip', out.tag === 'grass' && out.mu < 1);
  check('small-track: the ground mesh follows the heights', Math.abs(ground.attributes.position.getY(5000) - hills(ground.attributes.position.getX(5000), ground.attributes.position.getZ(5000))) < 1e-6);
}

// --- weathering: both materials carry the patch and compile with the weathering call
{
  const { wallMat, postMat } = weatheredProps();
  const sh = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader, uniforms: {}, defines: {} };
  wallMat.onBeforeCompile(sh, null);
  check('weathering: the wall shader calls wxWeather', sh.fragmentShader.includes('wxWeather('));
  check('weathering: each material has its own program key', wallMat.customProgramCacheKey().includes('weather') && postMat.customProgramCacheKey().includes('weather'));
}

// --- race: the pilot recipe drives the race recipe to its end; a post costs two seconds, once; the better time is kept
{
  const saved = new Map(); globalThis.localStorage = /** @type {any} */ ({ getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, String(v)) });
  const systems = [], physics = new PhysicsWorld(), car = new VehicleController(ROAD_CAR_SPEC), start = new THREE.Vector3(1.75, 0, 0), fsm = new ShellState(), cards = [];
  car.reset(start, 0, physics); fsm.go('playing');
  const shell = { end: (o) => { cards.push(o); return fsm.go('ended'); }, again: () => fsm.state === 'ended' && fsm.go('playing') };
  const { state, reset } = gateRace({ engine: { addSystem: (s) => systems.push(s) }, scene: new THREE.Scene(), physics, car, shell, resetCar: () => car.reset(start, 0, physics) });
  const drive = (think, limit) => {
    for (let t = 0; t < limit; t += 0.1) {
      const say = think(state()); if (say === 'stop') return true;
      const c = { throttle: +say.includes('drive'), brake: +say.includes('brake'), steer: say.includes('left') ? -1 : say.includes('right') ? 1 : 0, handbrake: false };
      for (let i = 0; i < 12; i++) { car.step(DT, c, physics); for (const s of systems) s.fixedUpdate(DT); }
    }
    return false;
  };
  check('race: the pilot takes the gates in order to the end', drive(pilot, 90) && state().gate === 4 && state().finished, `${state().seconds.toFixed(1)} s, ${state().hits} hits`);
  check('race: the end card says the time and that it is the best one', cards.length === 1 && /^\d+\.\d\d s$/.test(cards[0].title) && cards[0].lines[1] === 'New best time' && fsm.state === 'ended', JSON.stringify(cards[0]));
  const best = state().best;
  cards[0].again();
  check('race: going again puts everything back and keeps the best time', state().gate === 0 && state().seconds === 0 && !state().finished && state().best === best && fsm.state === 'playing' && Math.abs(car.position.z) < 0.01);
  check('race: straight ahead misses the second gate', !drive((s) => (s.speed < 14 ? 'drive' : 'wait'), 30) && state().gate === 1, `gate ${state().gate}`);
  reset(); car.reset(new THREE.Vector3(1.75 + 2.4, 0, -50), 0, physics); drive(() => 'drive', 3);
  check('race: driving into a post costs one hit, not one per step', state().hits >= 1 && state().hits <= 3 && car.position.z > -75, `${state().hits} hits`);
  delete globalThis.localStorage;
}

console.log(failures ? `\n${failures} howto check(s) failed` : '\nhowto recipes: all checks passed');
process.exit(failures ? 1 : 0);
