// The new street fleet stays inside its traffic slots at all three levels.
// Compare driver behaviour with a fixed seed, lane geometry and starting speeds.
import assert from 'node:assert/strict';
import { TrafficSim, TRAFFIC_TYPES, VEHICLE_SPECS, makeVehicleGeometry, pickVehicleColor } from '../src/world/index.js';
import { BRIDGE } from '../src/world/standard.js';
import { registerMetroFleet, metroMix } from '../samples/atlanta-drive/traffic-fleet.js';

registerMetroFleet();
const nTypes = TRAFFIC_TYPES.length;
registerMetroFleet();
assert.equal(TRAFFIC_TYPES.length, nTypes);
for (const type of Object.keys(metroMix)) {
  const spec = VEHICLE_SPECS[type];
  const vehicle = TRAFFIC_TYPES.find(t => t.name === type);
  for (const dim of ['L', 'W', 'Hc', 'WB']) assert.equal(vehicle[dim], spec[dim], type);
  for (const lod of [0,'mid','hd']) {
    const g = makeVehicleGeometry(type, { lod });
    g.computeBoundingBox();
    const { min, max } = g.boundingBox;
    assert.ok(min.y >= -0.02 && min.y <= 0.03 && max.y > spec.H - 0.08, type);
    // Allow the two wing mirrors, bumpers and the flexible whip aerial.
    assert.ok(max.x - min.x <= spec.W + 0.4 && max.z - min.z <= spec.L + 0.22, type);
    if (type.endsWith('ev') || type === 'orbit-cab') assert.ok(max.y <= spec.Hc + 0.045);
    assert.ok([...g.attributes.normal.array].every(Number.isFinite));
    if (lod === 0) {
      const channels = g.attributes.aLamp.array;
      assert.ok(channels.includes(1) && channels.includes(2), type + ' lamps');
      assert.ok(g.attributes.position.count < 2400, type + ' far mesh');
    } else {
      const pos=g.attributes.position, packed=g.attributes.aUvT;
      // The light guides must use the same stop-lamp channel and stay
      // in the original body group, inside the traffic triangle limits.
      let diodes=0;
      for (let i=0;i<pos.count;i++) {
        if (pos.getZ(i)>spec.L*.5+.004 && pos.getY(i)>.68 && Math.abs(packed.getW(i)-2)<.01) diodes++;
      }
      assert.ok(diodes>=16, type+' '+lod+' rear light guide');
      if (type==='fold-ev') {
        for (const end of [-1,1]) {
          // Both outward faces must show a whole plate, readable from
          // the street. The local x axis reverses for the front bumper.
          const corners=new Set();
          for (const i of g.index.array) {
            if (packed.getZ(i)%32!==9 || end*pos.getZ(i)<spec.L/2 ||
                end*g.attributes.normal.getZ(i)<.99) continue;
            const u=packed.getX(i), v=packed.getY(i);
            assert.ok(Math.abs(u-(end*pos.getX(i)>0?1:0))<.001);
            assert.ok(Math.abs(v-(pos.getY(i)>.518?1:0))<.001);
            corners.add(2*Math.round(u)+Math.round(v));
          }
          assert.equal(corners.size,4,lod+' outward plate at '+end);
        }
      }
      assert.ok(g.index.count/3 < (lod==='mid'?9600:39000), type+' '+lod+' detail cost');
      assert.ok(g.index.array.every(i=>i<pos.count));
    }
  }
}
assert.equal(pickVehicleColor(() => 0.43, 'white').getHex(), 0xf7f9fa);
console.log('PASS five traffic bodies, signals and bounding volumes at all distances');

const st = { base: 'motorway', hw: 3.6, parkW: 0, lanes: 2, oneway: true, markings: 1 };
const bend = [{ pts: [[0,0],[0,-140],[17,-172],[83,-185],[350,-185]], st }];
const ramp = [
  { pts: [[0,0],[0,-250],[0,-500]], st },
  { pts: [[37,0],[25,-120],[0,-250]], st: { ...st, link: true, lanes: 1, hw: 2 } },
];
const options = { groundAt: () => 0, count: 2, seed: 6, recycleRadius: 600 };
function run(roads, anticipate) {
  const sim = new TrafficSim({ ...options, roads, anticipate });
  sim.build();
  for (const v of sim.vehicles) { v.active = false; if (sim.lanes[v.lane]) sim.lanes[v.lane].veh = []; }
  sim._touched.length = 0;
  function place(i,lane,s,speed) {
    const v = sim.vehicles[i]; v.active = true;
    sim._place(v, { lane, s }); v.v = speed; v.drv = 1; v.T = 1.6; v.amax = 2;
    return v;
  }
  const main = roads === bend ? place(0,0,12,26) : place(0,1,109,20);
  const other = roads === ramp ? place(1,4,138,16) : null;
  let closest = Infinity, peak = 0, slow = Infinity, apex;
  for (let i = 0; i < 720; i++) {
    sim.update(1 / 60);
    peak = Math.max(peak, -main.acc, -other?.acc || 0);
    slow = Math.min(slow, main.v, other?.v ?? Infinity);
    if (main.s >= 139 && apex == null) apex = main.v;
    if (other) closest = Math.min(closest, Math.hypot(main.x - other.x, main.z - other.z));
  }
  return { closest, peak, slow, apex };
}
const curve = run(bend, true), merge = run(ramp, true);
assert.ok(curve.apex < run(bend, false).apex * 0.75 && curve.peak < 3.5 && curve.slow > 4);
assert.ok(merge.closest > run(ramp, false).closest + 3 && merge.slow > 4 && merge.peak < 4);
console.log('PASS bend approach and merging clearance', curve.apex.toFixed(1), 'm/s,', merge.closest.toFixed(1), 'm');

// Six unchanged through lanes, a short bridge without shoulders, then
// back to the original cross-section. The centres shift by 90 cm. Each
// car must continue in its lane without yielding to a parallel car.
{
  const deck = { ...st, lanes: 6, hw: 11.1, sh: [0,0], markings: 2 };
  const approach = { ...deck, hw: 13.2, sh: [1.2,3] };
  const roads = [
    { pts: [[0,0],[0,-140]], st: approach },
    { pts: [[0,-140],[0,-168]], st: deck },
    { pts: [[0,-168],[0,-420]], st: approach },
  ];
  const sim = new TrafficSim({ ...options, roads, count: 6, seed: 24, anticipate: true });
  sim.build();
  assert.equal(sim.stats.zones, 0);
  assert.equal(sim.stats.connectors, 12);
  for (const l of sim.lanes) l.veh = [];
  sim._touched.length = 0;
  sim.vehicles.forEach((v,i) => {
    sim._place(v, { lane: i, s: 45 + i * 6 });
    Object.assign(v, { active: true, v: 23, drv: 1, T: 1.6, amax: 2 });
  });
  for (let i = 0; i < 390; i++) {
    sim.update(1 / 60);
    for (const v of sim.vehicles) {
      assert.ok(v.acc > -2, 'no emergency brake for the next lane');
      assert.ok(Math.abs(v.fx) < 0.15, 'shallow steering through the shoulder transition');
    }
  }
  sim.vehicles.forEach((v,i) => assert.ok(v.z < -185 && sim.lanes[v.lane].k === i));
  console.log('PASS six parallel lanes across both ends of a narrow bridge');
}

// At the same width, even a gentle bend makes the inner lane ends
// overlap. Every sample must progress in the direction of travel.
for (const x of [-12, 12]) {
  const wide = { ...st, lanes: 6, hw: 11.1, sh: [0,0], markings: 2 };
  const roads = [{ pts: [[0,100],[0,0]], st: wide }, { pts: [[0,0],[x,-100]], st: wide }];
  const sim = new TrafficSim({ ...options, roads, anticipate: true });
  sim.build();
  assert.equal(sim.stats.connectors, 6);
  for (const c of sim.lanes.filter(l => l.conn)) {
    assert.equal(sim.lanes[c.src].k, sim.lanes[c.dst].k);
    assert.ok(c.z.every((z,i) => !i || z < c.z[i - 1]), 'forward progress across the inner bend');
  }
}
console.log('PASS forward travel in every lane on left and right freeway bends');

// A through connector crosses either a single uninterrupted road or
// another connector. A crest under the deck can reduce the clearance
// even when both ends of the lower road have enough room.
const clearance = BRIDGE.clear.road;
for (const split of [false, true]) for (const [height, crest] of [[0,0], [clearance-0.1,0], [clearance,0], [7,0], [7,2.5]]) {
  const lane = { ...st, hw: 1.85, lanes: 1, sh: [0,0], markings: 2 };
  const span = (a,b) => ({ pts: [[0,a],[0,b]], st: lane, bridge: true, hs: [height,height] });
  const roads = [span(80, 0), span(0, -80)];
  if (split) roads.push({ pts: [[-80,0],[0,0]], st: lane }, { pts: [[0,0],[80,0]], st: lane });
  else roads.push({ pts: [[-80,0],[80,0]], st: lane });
  const groundAt = (x,z,y) => y >= 3 ? height : crest * Math.max(0, 1 - Math.abs(x) / 30);
  const host = new TrafficSim({ ...options, roads, groundAt });
  host.build();
  const worker = new TrafficSim({ roads, count: 2, seed: options.seed, baked: host.baked });
  worker.build();
  for (const graph of [host, worker]) {
    assert.equal(graph.stats.zones > 0, height - crest < clearance);
    if (split) assert.equal(graph.stats.conflicts > 0, height - crest < clearance);
  }
}
console.log('PASS crossing reservations respect deck clearance on host and worker');

// The first active slots on a sparse road must not all be allocated to the
// first model. GPU instances and simulation ids must remain in identical order.
const mix = Object.fromEntries(TRAFFIC_TYPES.map(t => [t.name, metroMix[t.name] || 0]));
const circuit = [{ st, pts: [[0,0],[0,-150],[220,-150],[220,0],[0,0]] }];
const sim = new TrafficSim({ ...options, roads: circuit, density: { freeway: 2, street: 1 }, mix,
  anticipate: true, minCars: 8, spawnRadius: 470 });
sim.build();
assert.ok(new Set(sim.vehicles.filter(v => v.active).map(v => v.type)).size >= 4);
assert.ok(sim.vehicles.every((v,i) => v.id === i));
console.log('PASS varied local spawns with stable render slots');

// Two remote districts with identical streets. A jump must clear the old
// lane queues, put the new cars outside the player and keep their slot ids.
const blocks = [0, 4500].map(x => ({ st, pts: circuit[0].pts.map(([u,z]) => [u + x,z]) }));
const city = new TrafficSim({ ...options, roads: blocks, mix, density: { freeway: 3, street: 2 },
  spawn: { x: 0, z: 0, fx: 0, fz: -1 },
  populateOnJump: true, anticipate: true, minCars: 9, spawnRadius: 280, recycleRadius: 340 });
city.build();
for (const x of [0,4500,0,4500]) {
  city.setView(x, 2.3, 7);
  city.setPlayer({ x, y: 0, z: 0, fx: 0, fz: -1, rx: 1, rz: 0, hl: 2.7, hw: 1 });
  city.update(1/30);
  const active = city.vehicles.filter(v => v.active);
  assert.ok(active.length >= 5);
  assert.ok(active.some(v => Math.abs(v.x - x) < 5 && v.z < -26 && v.z > -135));
  assert.ok(active.every(v => Math.hypot(v.x - x, v.z) < 340 && Math.hypot(v.x - x, v.z) > 12));
  assert.ok(city.vehicles.every((v,i) => v.id === i));
  const lanes = city.lanes.flatMap(l => l.veh);
  assert.equal(lanes.length, active.length);
  assert.deepEqual(new Set(lanes), new Set(active));
  for (let k = 0; k < 90; k++) city.update(1/30);
}
console.log('PASS local traffic on repeated map jumps');
