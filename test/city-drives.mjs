// node test/city-drives.mjs
import './helpers/dom-shim.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Scene } from 'three';
import { drives, cities, highway, highways, link, exit, roadCar, highwayCarNote, onward } from '../samples/shared/drives/catalog.js';
import { road, driveBox, guidance, distance } from '../samples/shared/drives/road.js';
import { decorate, riverViews } from '../samples/shared/drives/scenery.js';
import { journey, carriageway } from '../samples/dev/highway/drive.js';
import { pilot } from '../docs/drives/pilot.mjs';
import network from '../samples/shared/drives/network.json' with { type: 'json' };

assert.equal(cities.length, 4);
assert.equal(distance(4350), '4.4 km');
assert.equal(distance(781), '781 m');
assert.equal(drives.length, 13);
assert.equal(drives.find(d => d.id === 'mia-islands').laneAt(2423), 0);
assert.equal(drives.find(d => d.id === 'nyc-bridges').laneAt(1733), 1.65);
assert.equal(drives.find(d => d.id === 'nyc-bridges').laneAt(2923), 0);
assert.equal(drives.find(d => d.id === 'nyc-bridges').laneAt(2955), 1.65);
assert.equal(new Set(drives.map(d => d.id)).size, 13);

const photos = drives.map(d => {
  const poster = readFileSync(new URL('../samples/dev/drives/posters/' + d.id + '.webp', import.meta.url));
  assert.equal(poster.toString('ascii', 0, 4), 'RIFF');
  assert.equal(poster.toString('ascii', 8, 12), 'WEBP');
  return poster.toString('base64');
});
assert.equal(new Set(photos).size, drives.length, 'Each drive has its own photograph');
assert.equal(highways.length, 6);
assert.equal(highway('atlanta', 'unknown'), null);
assert.equal(highway('atlanta', 'atlanta'), null);
assert.equal(roadCar('coupe'), 'v8-coupe');
assert.equal(roadCar('pickup-crew'), 'pickup-crew');
assert.equal(roadCar('../path'), 'saloon');
for (const id of ['saloon', 'crossover', 'v8-coupe', 'pickup-crew']) assert.equal(highwayCarNote(id), '');
for (const id of ['interceptor', 'sedan', 'taxi']) assert.equal(highwayCarNote(id), 'Switches to saloon');
assert.equal(highwayCarNote('coupe'), 'Switches to V8 coupe');
assert.ok(!link('dev/highway', {}, new URLSearchParams('quality=mobile&phone&map=bad&from=bad&to=bad')).includes('bad'));
assert.equal(link('dev/highway', {}, new URLSearchParams('profile')), '/dev/highway/?profile=');
const rails = road(network.rails);
assert.ok(rails.length > 3000 && rails.length < 3100);
let connections = 0;
for (const a of cities) {
  const local = drives.filter(d => d.city === a);
  assert.ok(a.skyline.length > 30 && a.skyline.length <= 84);
  assert.ok(a.skyline.every(t => t.length === 4 && t.every(Number.isFinite)));
  assert.ok(local.length >= 3);
  for (const b of cities) if (a !== b) {
    const trip = highway(a.id, b.id), back = highway(b.id, a.id);
    assert.equal(trip.from, a); assert.equal(trip.to, b);
    for (const d of drives) assert.equal(onward(trip, d.id), d.city === b ? d : undefined);
    assert.equal(trip.length, back.length);
    assert.ok(trip.length > 3000);
    const pt = exit(a.id, b.id);
    assert.ok(local.some(d => road(d.points).nearest(pt).away < 2));
    const sim = journey(trip);
    sim.skip(); // The destination has not loaded.
    sim.step(.1, { right: true });
    assert.ok(sim.state.x > 0);
    for (let i = 0; i < 100; i++) sim.step(.1, { left: true, gas: true });
    assert.ok(sim.state.x >= -5.32 && sim.state.x < -2);
    const before = sim.state.speed;
    sim.step(.2, { brake: true });
    assert.ok(sim.state.speed < before);
    for (let i = 0; i < 3500; i++) sim.step(.1, {});
    assert.ok(sim.state.waiting && !sim.state.finished, 'keep driving past the nominal exit if the city is slow');
    const at = sim.state.s;
    sim.ready();
    assert.ok(sim.state.exit >= at + 220);
    for (let i = 0; i < 120; i++) sim.step(.1, {});
    assert.ok(sim.state.finished);
    const early = journey(trip);
    early.ready(); early.skip();
    for (let i = 0; i < 40; i++) early.step(.1, {});
    assert.ok(early.state.finished && early.state.s < 100);
    const stoppedAt = early.state.s;
    early.unavailable();
    early.skip();
    early.step(.2, {});
    assert.ok(early.state.s > stoppedAt && !early.state.finished && !early.state.ready);
    assert.equal(early.state.exit, Infinity);
    early.ready();
    assert.equal(early.state.exit, trip.length);
    early.skip();
    for (let i = 0; i < 40; i++) early.step(.1, {});
    assert.ok(early.state.finished, 'Fresh exit after a lost destination');
    const parked = journey(trip);
    parked.state.cruise = false;
    for (let i = 0; i < 120; i++) parked.step(.1, { brake: true });
    parked.ready(); parked.skip();
    for (let i = 0; i < 35; i++) parked.step(.1, { brake: true });
    assert.ok(parked.state.finished, 'Enter now from a standstill');
    connections++;
  }
}
assert.equal(connections, 12);
// Lift off after merging at highway speed. Cruise is off, but engine
// braking alone will not be enough to stay clear of the slower lane.
const coast = journey(highway('atlanta', 'miami'));
Object.assign(coast.state, { x: 3.8, speed: 43, cruise: false });
for (let i = 0; i < 100; i++) {
  coast.step(.1, { gas: i < 8 });
  assert.ok(coast.state.traffic[0].s - coast.state.s > 6);
}
// A long wait can include repeated stops and overtakes. At least a full
// car length must remain between any two vehicles in the same lane.
const busy = journey(highway('miami', 'chicago'));
for (let i = 0; i < 2400; i++) {
  const t = i / 10, state = busy.state;
  busy.step(.1, { left: t % 50 < 6, right: t % 50 >= 18 && t % 50 < 31, brake: t % 75 >= 22 && t % 75 < 48, gas: t % 50 >= 35 });
  for (const v of state.traffic) {
    if (Math.abs(v.x - state.x) < 2.3) assert.ok(Math.abs(v.s - state.s) > 6);
    for (const u of state.traffic) if (u !== v && u.x === v.x) assert.ok(Math.abs(u.s - v.s) > 6);
  }
}
// A worker reports plain state on context loss, including an exit that
// may have moved because the destination was slow to load.
busy.ready();
const restored = journey(highway('miami', 'chicago'), structuredClone(busy.state));
for (let i = 0; i < 140; i++) {
  const input = { gas: i < 80, left: i > 45 && i < 60 };
  busy.step(1 / 30, input);
  restored.step(1 / 30, input);
}
assert.deepEqual(restored.state, busy.state);
const at = carriageway(1.3);
for (let s = 0; s <= 9000; s += 5) {
  const p = at(s), q = at(s + 1), r = at(s, 3.8);
  assert.ok(Math.abs(Math.hypot(r.x - p.x, r.z - p.z) - 3.8) < .001);
  assert.ok(Math.abs(p.grade) < .04 && Math.abs(q.h - p.h) < .005);
  assert.ok(Math.abs(Math.sin(p.h) * (q.z - p.z) - Math.cos(p.h) * (q.x - p.x)) < .005);
}

// The vegetation hook receives the map coordinates even when the
// renderer origin is at the car. Keep both the city and earlier filters.
const hudson = drives.find(d => d.id === 'nyc-hudson');
const trees = riverViews({ world: { offset: hudson.start } }, hudson, { keep: x => x !== 99 });
const river = road(hudson.points);
assert.equal(trees.keep(99, 0), false);
assert.equal(trees.keep(river.at(220).x - 25, hudson.start.z + 220), false);
assert.equal(trees.keep(river.at(220).x + 25, hudson.start.z + 220), true);

for (const d of drives) {
  const offset = { x: d.start.x, z: d.start.z }, line = road(d.points, offset);
  const box = driveBox(d.points), start = line.at(0, d.laneAt(0));
  assert.ok(Math.hypot(start.x, start.z) < .001);
  assert.ok(d.length >= 640 && d.length <= 5250);
  assert.equal(line.turns.length, ['nyc-bridges', 'chi-el'].includes(d.id) ? 2 : 0);
  assert.ok(line.turns.every(t => Math.abs(t.angle) < 2.1));
  const guide = guidance(line);
  assert.ok(guide.step(line.at(line.length)).off && !guide.finished, 'a jump to the end must not complete ' + d.id);
  for (let s = 0; s < line.length; s += 5) {
    assert.ok(d.laneAt(s) >= 0 && d.laneAt(s) <= 1.65);
    assert.ok(Math.abs(d.laneAt(s + 1) - d.laneAt(s)) < .1);
    const p = line.at(s, d.laneAt(s)), x = p.x + offset.x, z = p.z + offset.z;
    assert.ok(x > box.minX + 440 && x < box.maxX - 440 && z > box.minZ + 440 && z < box.maxZ - 440, d.id + ' reload margin');
    const step = guide.step(p);
    assert.equal(step.off, false);
    if (s < line.length - 10) assert.ok(!step.finished);
    assert.ok(Math.abs(guide.metres - s) <= 9);
  }
  assert.ok(guide.step(line.at(line.length)).finished);
  if (d.id === 'atl-lightshow') continue; // its two batches are tested separately
  const scene = new Scene(), world = { offset, waterLevel: 0, isLand: () => false, getGroundHeight: () => 14,
    net: { gh: () => 0 }, data: { buildings: [] } };
  const facade = [25, 62, 62, 25].map((s, i) => { const p = line.at(s, i < 2 ? -14 : -32); return [p.x, p.z]; });
  world.data.buildings.push({ p: facade, h: 64 });
  const run = { line, guide: guidance(line), active: d, trees: [[-11, 0, 0], [11, 10, 10]] };
  const draw = decorate({ scene, world }, run);
  let visible = false;
  for (let s = 0; s <= line.length; s += 24) {
    const p = line.at(s);
    run.guide.step(p); draw(p, 1);
    if (run.lamps || run.models) visible = true;
    for (const mesh of scene.children) {
      if (mesh.isInstancedMesh) {
        assert.ok(mesh.count <= mesh.instanceMatrix.count);
        for (let i = 0; i < mesh.count * 16; i++) assert.ok(Number.isFinite(mesh.instanceMatrix.array[i]));
      }
    }
  }
  assert.ok(visible, d.id + ' scenery');
  assert.ok(scene.children.length >= 1 && scene.children.length <= 3, d.id + ' batches');
  for (const mesh of scene.children) {
    const attr = mesh.geometry.getAttribute('position');
    assert.ok(attr.array.every(Number.isFinite));
  }
}

// A pickup crossing the far half of a junction is outside the car's
// current lane. Wait for it, ignoring vehicles on a separate deck.
{
  const line = road([[0, 0], [12, 0], [12, -80]]);
  const crossing = { minX: 31, maxX: 33, minZ: -15, maxZ: -13, minY: 0, maxY: 2, vx: -7, vz: 0 };
  const vc = { position: { x: 0, y: 0, z: 0 }, heading: -Math.PI / 2, speed: 5, steerLimit: .4,
    spec: { axleRear: 1.4, axleFront: -1.4 }, step(i) { this.impact = i === 1 ? 4 : 0; } };
  const game = {
    player: { def: { id: 'saloon' }, vc }, drives: { line, active: { laneAt: () => 0 }, guide: { metres: 0 } },
    world: { atmo: {}, offset: { x: 0, z: 0 }, traffic: { queryColliders: () => [crossing] } },
    renderer: { domElement: {}, info: { render: { calls: 1, triangles: 1 } } },
    Q: {}, input: {}, shell: { state: 'playing' }, city: {},
    engine: { stop() {}, tick() { game.city.onInput(game); for (let i = 0; i < 4; i++) vc.step(i); } },
  };
  const saved = globalThis.window;
  try {
    globalThis.window = { __sample: { game } };
    pilot({ every: 1 });
    const first = await window.driveStep();
    assert.equal(game.input.handbrake, true);
    assert.equal(first.physicsSteps, 4);
    assert.equal(first.impact, 4, 'a contact between frames is reported');
    crossing.minY = 8; crossing.maxY = 10;
    await window.driveStep();
    assert.equal(game.input.handbrake, false);
    // A sedan entering a straight intersection from the right, as on
    // Van Buren Street. It starts outside the current lane.
    Object.assign(line, road([[0, 0], [100, 0]]));
    vc.speed = 12;
    Object.assign(crossing, { minX: 20, maxX: 22, minZ: 17, maxZ: 19, minY: 0, maxY: 2, vx: 0, vz: -10 });
    await window.driveStep();
    assert.ok(game.input.brake > 0 && !game.input.throttle, 'anticipates the crossing');
    crossing.vz = 10;
    await window.driveStep();
    assert.ok(!game.input.brake && game.input.throttle > 0, 'moving away from the lane');
    crossing.minZ = -19; crossing.maxZ = -17;
    await window.driveStep();
    assert.ok(game.input.brake > 0, 'also yields to crossing traffic from the left');
    Object.assign(crossing, { minX: 8, maxX: 10, minZ: .1, maxZ: 11.1, vz: 5 });
    await window.driveStep();
    assert.ok(game.input.handbrake, 'the back of a bus still covers the lane');
    crossing.minZ += 6; crossing.maxZ += 6;
    await window.driveStep();
    assert.ok(!game.input.handbrake && !game.input.brake, 'the whole bus cleared the lane');

    // A divided crossing with the turn at the far carriageway. Exercise
    // both signal groups and let the light change without moving the car.
    game.world.traffic.queryColliders = () => [];
    for (const east of [true, false]) {
      const corner = east ? [31, 0] : [0, -31];
      const light = { x: corner[0], z: corner[1], a: [1, 0], b: [0, 1], ha: 10, hb: 10,
        heads: [{}], state: east ? 3 : 0 };
      game.world.props = { signals: [light] };
      game.drives.line = road([[0, 0], corner, east ? [31, -80] : [80, -31]]);
      game.player.vc = { ...vc, heading: east ? -Math.PI / 2 : 0, speed: 0, step() {},
        position: { x: east ? 15 : 0, y: 0, z: east ? 0 : -15 } };
      assert.deepEqual(pilot({ every: 1 }).turnLights, [1]);
      assert.equal((await window.driveStep()).waitingAtLight, 1);
      assert.ok(game.input.handbrake && !game.input.throttle, 'wait before the near carriageway on red');
      light.state = east ? 0 : 3;
      await window.driveStep();
      assert.ok(!game.input.handbrake && game.input.throttle > 0, 'continue on our green');
    }

    // A work drum in the through lane and two objects on other roads.
    // LooseProps runs after the vehicle step and returns its own impulse.
    const drum = (x, y) => ({ pose: { position: { x, y, z: -20 } }, T: { half: [.29, .5, .29] } });
    const car = game.player.vc = { ...vc, position: { x: 0, y: 0, z: 0 }, heading: 0, impact: 0,
      spec: { ...vc.spec, obb: { half: [1, .7, 2.4] } }, step() {} };
    game.city.onInput = null;
    game.world.getGroundHeight = () => 0;
    game.drives.line = road([[0, 0], [0, -100]]);
    game.drives.active.id = 'chi-lake';
    game.loose = { bodies: [drum(.25, 9), drum(12, .5)], couple() { return 0; } };
    game.life = { live: new Map(), hitType: 'drum', couple() { return this.i++ === 1 ? 8 : 0; }, i: 0 };
    game.engine.tick = () => {
      game.city.onInput(game);
      for (let i = 0; i < 4; i++) { car.step(); game.loose?.couple(car); game.life?.couple(car); }
    };
    assert.equal(pilot({ every: 1 }).propSystems, 2);
    game.life.live.set(0, { loose: { bodies: [drum(-.35, .5)] } });
    const around = await window.driveStep();
    assert.ok(game.input.steer > 0, 'steer right around the drum on the left');
    assert.equal(around.impact, 0);
    assert.equal(around.propSteps, 8);
    assert.equal(around.propImpact, 8, 'keep the hit from the second step');
    assert.equal(around.hits[0].prop, 'drum');
    game.life.live.clear();
    await window.driveStep();
    assert.equal(game.input.steer, 0, 'ignore props on other roads and decks');
    const passing = x => ({ minX: x - 1, maxX: x + 1, minY: 0, maxY: 2,
      minZ: 8, maxZ: 12, vx: 0, vz: -28 });
    game.world.traffic.queryColliders = () => [passing(2)];
    await window.driveStep();
    assert.ok(game.input.steer < 0, 'leave room for a fast car passing on the right');
    game.world.traffic.queryColliders = () => [passing(2), passing(-2)];
    await window.driveStep();
    assert.equal(game.input.steer, 0, 'stay centred between passing cars');

    // The Miami start has a straight gap through the cones while the
    // road under them is already bending to the left.
    game.city.onInput = null;
    game.world.traffic.queryColliders = () => [];
    game.drives.active = { id: 'mia-causeway', city: { id: 'miami' }, laneAt: () => 0 };
    game.drives.line = road([[0, 0], [0, -45], [-3, -125]]);
    const cone = (x, z) => ({ type: 'cone', pose: { position: { x, y: .36, z } }, T: { half: [.17, .36, .17] } });
    game.loose = { bodies: [cone(-1.3, -45), cone(1.3, -50), cone(-1.3, -55)], couple() { return 0; } };
    game.life = null;
    pilot({ every: 1 });
    for (let i = 1; i <= 7; i++) {
      car.position.z = -i * 10;
      await window.driveStep();
      if (i <= 5) assert.equal(game.input.steer, 0, 'hold the gap');
    }
    assert.ok(game.input.steer < 0, 'follow the curve once clear');

    game.city.onInput = null;
    game.loose = null;
    game.drives.active.id = 'mia-ocean';
    game.drives.line = road([[0, 0], [0, -100]]);
    car.position.z = 0;
    const site = { x: 5, z: -20 };
    game.life = { live: new Map([[0, { site, loose: { bodies: [drum(-.1, .5)] } }]]), couple() { return 0; } };
    pilot({ every: 1 });
    await window.driveStep();
    assert.ok(game.input.steer < 0, 'stay left of a right-hand work zone, even when a drum crosses the centre line');
    site.x = -5;
    await window.driveStep();
    assert.ok(game.input.steer > 0, 'stay right of a left-hand work zone');
  } finally { globalThis.window = saved; }
}

console.log('PASS  13 guided drives, scenery, phone margins, pilot crossings, 12 highway directions, late and early exits');
