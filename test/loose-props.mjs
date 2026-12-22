// Headless checks for LooseProps and roadworks (src/world/LooseProps.js) with a ROAD_CAR_SPEC car at 120 Hz on a flat
// PhysicsWorld: a car driven through a cone moves it and loses a little speed, a barrier costs the car more and moves
// less, everything comes to rest and sleeps (and render() then writes nothing), the same run twice gives the same
// result, reset() puts every prop back, roadworks() lays a taper, barriers and drums inside the lane, a step
// of a settled closure and render() allocate nothing once warm. No browser. Run: node test/loose-props.mjs
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { LooseProps, LOOSE_TYPES, roadworks } from '../src/world/LooseProps.js';
import { PhysicsWorld, VehicleController, ROAD_CAR_SPEC } from '../src/physics/index.js';
import { PoseInterpolator } from '../src/core/PoseInterpolator.js';
import { ALLOC, BOXED, bytesPerCall, describe, gate, functionsOf, functionsOfDir } from './helpers/alloc.mjs';

const DT = 1 / 120;
let failures = 0;
const lines = [];
function check(name, v, lo, hi, unit = '') {
  const ok = Number.isFinite(v) && v >= lo && v <= hi;
  if (!ok) failures++;
  lines.push(`${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(64)} ${String(Number.isFinite(v) ? +v.toFixed(3) : v).padStart(9)} ${unit.padEnd(4)} [${lo} .. ${hi}]`);
}
const note = (s) => lines.push(`      ${s}`);

/** One prop of `type` 20 m ahead of a car coasting at v0 (m/s), braking once it has hit; up to `seconds`. */
function drive(type, { v0 = 14, seconds = 15 } = {}) {
  const physics = new PhysicsWorld();
  const loose = new LooseProps({ scene: new THREE.Scene(), physics, spots: [{ type, x: 0.3, z: -20 }] });
  for (let i = 0; i < 240; i++) loose.step(DT); // settle
  const settled = loose.awake;
  const car = new VehicleController(ROAD_CAR_SPEC);
  car.reset(new THREE.Vector3(0, 0, 0), 0, physics);
  car.velocity.set(0, 0, -v0);
  const p0 = loose.bodies[0].pose.position.clone(), controls = { throttle: 0, brake: 0, steer: 0, handbrake: false };
  let hit = 0, loss = 0, restAt = -1;
  for (let i = 0; i < seconds / DT; i++) {
    car.step(DT, controls, physics);
    const before = car.velocity.length(), h = loose.couple(car);
    if (h > 0 && !hit) { hit = h; loss = before - car.velocity.length(); controls.brake = 1; }
    loose.step(DT);
    loose.render(0.5);
    if (hit && loose.awake === 0) { restAt = i * DT; break; }
  }
  const b = loose.bodies[0];
  return { settled, hit, loss, moved: b.pose.position.distanceTo(p0), pose: [...b.pose.position.toArray(), ...b.pose.quaternion.toArray()], restAt, loose };
}

// ---- 1. a cone, a drum, a barrier
const R = {};
for (const type of Object.keys(LOOSE_TYPES)) {
  const r = R[type] = drive(type);
  check(`${type}: settles and sleeps where it is placed`, r.settled, 0, 0);
  check(`${type}: the car hits it (closing speed)`, r.hit, 13, 15, 'm/s');
  check(`${type}: knocked away`, r.moved, 2, 120, 'm');
  check(`${type}: comes to rest and sleeps (s after the start)`, r.restAt, 0, 15, 's');
}
check('cone: the car loses a little speed', R.cone.loss, 0.01, 0.15, 'm/s');
check('barrier: costs the car more than a cone (x)', R.barrier.loss / R.cone.loss, 4, Infinity);
check('barrier: moves less than a cone (barrier / cone distance)', R.barrier.moved / R.cone.moved, 0, 0.9);

// ---- 2. asleep: render writes nothing; deterministic; reset
{
  const r = R.barrier, mesh = r.loose.meshes.barrier;
  const v0 = mesh.instanceMatrix.version;
  r.loose.render(0.3);
  check('asleep: render() writes no instance matrix', mesh.instanceMatrix.version - v0, 0, 0);
  const again = drive('barrier');
  check('deterministic: the same run twice, same final pose (max diff)', Math.max(...again.pose.map((x, i) => Math.abs(x - r.pose[i]))), 0, 0);
  r.loose.reset();
  const m = new THREE.Matrix4(), p = new THREE.Vector3();
  mesh.getMatrixAt(0, m); p.setFromMatrixPosition(m);
  check('reset(): back on its spot, drawn there, asleep', Math.hypot(p.x - 0.3, p.z + 20) + r.loose.awake, 0, 1e-6, 'm');
}

// Spatial batches retain the prop's actual position, including movement beyond its starting cell.
{
  const scene = new THREE.Scene(), physics = new PhysicsWorld();
  const loose = new LooseProps({ scene, physics, cell: 100, spots: [
    { type: 'cone', x: 0.3, z: 2 }, { type: 'cone', x: 2, z: 3 }, { type: 'cone', x: 501, z: 2 },
  ] });
  const [a, b] = scene.children, body = loose.bodies[0];
  check('two local cones in one batch, another 500 m away', a.count * 10 + b.count, 21, 21);
  check('spatial groups share geometry and use frustum culling', +(a.geometry === b.geometry && a.frustumCulled && b.frustumCulled), 1, 1);
  const sphere = a.boundingSphere;
  body.pose.position.set(103, 1, 2); body.smooth.snap(); body.draw = true;
  loose.render(1);
  check('a moving object reuses the batch sphere', +(a.boundingSphere === sphere), 1, 1);
  check('batch bounds contain the cone beyond its original cell', +a.boundingSphere.containsPoint(body.pose.position), 1, 1);
  loose.reset();
  check('reset restores local bounds', a.boundingSphere.radius, 1, 4);
  loose.dispose(); check('removed all local batches', scene.children.length, 0, 0);
}

// ---- 3. roadworks: the closure inside its lane, the taper first
{
  const W = 2.4, spots = roadworks({ x: 10, z: 5, heading: Math.PI / 2, width: W, length: 30 }); // heading +90 deg: along -X
  const kinds = spots.map((s) => s.type).join(' ');
  check('roadworks: five cones, then barriers, then three drums', /^(cone ){5}(barrier )+(drum ){2}drum$/.test(kinds) ? 1 : 0, 1, 1);
  const lat = spots.map((s) => s.z - 5), along = spots.map((s) => 10 - s.x); // right of a -X heading is -Z
  check('roadworks: every spot inside the lane (|offset| + half width)', Math.max(...spots.map((s, i) => Math.abs(lat[i]) + LOOSE_TYPES[s.type].half[0])), 0, W / 2);
  check('roadworks: the taper runs from the kerb (right) to the traffic edge', lat[0] < 0 && lat[4] > 0 ? 1 : 0, 1, 1);
  check('roadworks: within its length', Math.max(...along) - Math.min(...along), 20, 31, 'm');
}

// ---- 4. allocation once warm, in TurboFan (test/helpers/alloc.mjs): a step of a settled closure (step + couple with
// the car alongside, no hit + render) costs nothing over DynamicsWorld.step's own reading (32 B on an asleep world:
// test/dyn-world.mjs holds the world's budget), and render() of 20 moving props reads 0 B. A hit is an event, not a
// step: applyImpulse and setPose take the doubles couple() computes and DynamicsWorld boxes them (~18 per hit), held
// to 400 B. The car is moved by hand (VehicleController is not gated here).
{
  const physics = new PhysicsWorld();
  const force = [...functionsOf(LooseProps, PoseInterpolator, THREE.Vector3, THREE.Quaternion, THREE.Matrix4, THREE.InstancedMesh, THREE.BufferAttribute),
    ...await functionsOfDir(new URL('../src/physics/dynamics/', import.meta.url))];
  const loose = new LooseProps({ scene: new THREE.Scene(), physics, spots: roadworks({ x: 0, z: -10, heading: 0, width: 3.2, length: 40 }) });
  for (let i = 0; i < 360; i++) loose.step(DT);
  const car = new VehicleController(ROAD_CAR_SPEC);
  car.reset(new THREE.Vector3(-3.2, 0, 0), 0, physics); // the next lane, its side 0.2 m from the closure's edge
  const A = BOXED(0.5);
  let sink = 0;
  const pass = (n) => {
    for (let i = 0; i < n; i++) {
      car.position.z = -10 - (i % 400) * 0.1; car.velocity.set(0, 0, -12);
      sink += loose.couple(car); loose.step(DT); loose.render(A[0]);
    }
  };
  pass(400);
  check('alloc: the closure is asleep and the car passes it without a hit', loose.awake + sink, 0, 0);
  if (ALLOC.ok) {
    const world = bytesPerCall((n) => { for (let i = 0; i < n; i++) { car.position.z = -10 - (i % 400) * 0.1; loose.dyn.step(DT); } }, 2000, { force, budget: 64 });
    const whole = bytesPerCall(pass, 2000, { force, budget: 64 });
    check('alloc: couple + step + render, car alongside, over DynamicsWorld.step alone (B / step)', whole.per - world.per, 0, 1, 'B');
    note(`alloc: the pass ${describe(whole, 'step')}`);
    note(`alloc: DynamicsWorld.step alone ${describe(world, 'step')}`);
  }
  const render = (n) => { for (let i = 0; i < n; i++) { for (const b of loose.bodies) { b.draw = true; b.awake = true; } loose.render(A[0]); sink += loose.bodies.length; } };
  gate(check, note, 'render(alpha), 20 props moving, x2000', bytesPerCall(render, 2000, { force }), { budget: 1 });
  const b0 = loose.bodies[0], P = BOXED(0.6, 0.37, -10, -7.8);
  const hit = (n) => {
    for (let i = 0; i < n; i++) {
      loose.dyn.setPose(b0.id, P[0], P[1], P[2]); loose.dyn.setVelocity(b0.id, 0, 0, 0, 0, 0, 0);
      car.position.set(P[0], 0, P[3]); car.velocity.set(0, 0, -12); sink += loose.couple(car);
    }
  };
  gate(check, note, 'couple() with a hit, x2000', bytesPerCall(hit, 2000, { force, budget: 400 }), { budget: 400, unit: 'hit' });
  if (!ALLOC.ok) note(ALLOC.reason);
}


// ---- 5. (last: what it warms up must not change what the allocation check reads)
{ // settle: far props sleep from the start; one drops onto the ground when the car comes near, once
  const physics = new PhysicsWorld({ heightfield: () => 0 });
  const loose = new LooseProps({ scene: new THREE.Scene(), physics, settle: 90, spots: [{ type: 'drum', x: 20, z: 0 }, { type: 'drum', x: 400, z: 0 }] });
  const car = new VehicleController(ROAD_CAR_SPEC); car.position.set(0, 0, 0);
  const [near, far] = loose.bodies, y0 = far.pose.position.y, run = (n) => { for (let i = 0; i < n; i++) { loose.couple(car); loose.step(1 / 120); } };
  assert.equal(loose.awake, 0);
  run(1); assert.equal(loose.awake, 1); assert.ok(loose.dyn.isAwake(near.id));
  run(240); assert.equal(loose.awake, 0); assert.ok(near.pose.position.y < y0 - 0.005); assert.equal(far.pose.position.y, y0);
  car.position.x = 380; run(1); assert.ok(loose.dyn.isAwake(far.id)); assert.ok(!loose.dyn.isAwake(near.id));
  run(240); assert.equal(loose.awake, 0); assert.ok(Math.abs(far.pose.position.y - near.pose.position.y) < 1e-3);
}

console.log(lines.join('\n'));
console.log(failures ? `loose-props: ${failures} FAILED` : 'loose-props: pass');
process.exit(failures ? 1 : 0);
