// How a city's traffic flows, in Node (no browser): the lane graph and the signals built as the game builds them
// (MapWorld headless, the city's road options: tools/checks/lib.mjs cityWorld), the traffic run for a while with a game's camera 70 m south of a point,
// 25 m up and looking at it (so cars stuck out of view are taken away and set down again, as in the game), and per run
//   speed     the cars' mean speed, m/s (after the first minute)
//   stopped   the share of cars standing, %
//   entries   cars entering a junction, a minute (the throughput)
//   box       cars that stood over 5 s inside a signal's junction (on its connectors or between two of its nodes) and
//             their car-seconds: the fault of a divided road's median, where a stopped car holds the road behind
//   idle      cars idle over 120 s at the end (a jam that does not clear)
//   red       junction entries on red (a car committed before the light changed counts too)
// One JSON line per run and the means. For a change to the traffic: the same points and seeds before and after, the
// before from another commit's engine (`git archive <ref> src | tar -x -C <dir>`, then --src=<dir>/src).
//   node --import ./test/helpers/dom-shim.mjs tools/checks/traffic-flow.mjs <city> [--at=x,z] [--secs=600]
//        [--seeds=11,12,13] [--count=n] [--src=dir]
// --at is the bake frame (the spawn when left out). From the divided-road junctions (Atlanta's Boulevard at Freedom
// Parkway, the CHANGELOG): Atlanta at 1707,48, Chicago at -590,482 (Wacker Drive) and 457,1196 (Michigan Avenue),
// New York at 657,714 (Park Avenue), Miami at 343,-117 (Washington Avenue) and 54,450 (5th Street).
import * as THREE from 'three';
import { cityWorld, CITY_PAGE } from './lib.mjs';

const a = Object.fromEntries(process.argv.slice(3).map((s) => s.replace(/^--/, '').split('=')));
const city = process.argv[2], secs = +(a.secs || 600), seeds = (a.seeds || '11,12,13').split(',').map(Number);
if (!CITY_PAGE[city]) { console.error(`usage: traffic-flow.mjs <${Object.keys(CITY_PAGE).join(' | ')}> [--at=x,z] [--secs=600] [--seeds=11,12,13] [--count=n] [--src=dir]`); process.exit(1); }
const log = console.log; for (const k of ['info', 'log', 'warn']) console[k] = () => {};
// the game's world (lib.mjs) and desktop traffic: the city's density (fleet.js CITY_TRAFFIC), else the fleet its main.js
// sets (count, recycle and spawn radius); --count: a fixed fleet of that many
const { world, engine: { TrafficSim, buildSignalInfos }, traffic } = await cityWorld(city, a.src);
const FLEET = { chicago: [90, 320, 250], nyc: [110, 320, 250], miami: [70, 700, 620] };
const T = traffic ? traffic.desktop : { count: FLEET[city][0], area: { recycleRadius: FLEET[city][1], spawnRadius: FLEET[city][2] } };
const fleet = a.count ? { count: +a.count } : T.density ? { density: T.density } : { count: T.count };
const o = world.offset, [ax, az] = a.at ? a.at.split(',').map(Number) : [o.x, o.z], at = { x: ax - o.x, z: az - o.z };
const cam = new THREE.PerspectiveCamera(60, 16 / 9, 0.5, 3000), pos = { x: at.x, y: 25, z: at.z + 70 };
cam.position.set(pos.x, pos.y, pos.z); cam.lookAt(at.x, 0, at.z); cam.updateMatrixWorld();
const pv = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements;
const runs = [];
for (const seed of seeds) {
  const sim = new TrafficSim({ roads: TrafficSim.roadsFrom(world.net), signals: buildSignalInfos({ data: world.data, net: world.net, props: world.props }) /* data, net: an older engine's */, groundAt: null, spawn: at, seed, ...fleet, ...T.area });
  sim.build();
  const inBox = (v) => { const L = sim.lanes[v.lane]; return L.conn ? !!L.node.sig : !!(L.from.sig && L.from.sig === L.to.sig); };
  const boxT = new Map(), enter = sim._enter.bind(sim), DT = 1 / 30;
  let entries = 0, n = 0, stood = 0, vs = 0, box = 0, boxS = 0;
  sim._enter = (v, id) => { if (sim.lanes[id].conn && !sim.lanes[v.lane].conn) entries++; return enter(v, id); };
  const left = (v) => { const t = boxT.get(v); if (t > 5) { box++; boxS += t; } boxT.delete(v); };
  for (let k = 0; k * DT < secs; k++) {
    sim.setView(pos.x, pos.y, pos.z, pv); sim.update(DT, pos);
    for (const v of sim.vehicles) {
      if (!v.active) { if (boxT.has(v)) left(v); continue; }
      if (k % 30 === 0 && k * DT > 60) { n++; vs += v.v; if (v.v < 0.5) stood++; }
      if (v.v < 0.5 && inBox(v)) boxT.set(v, (boxT.get(v) || 0) + DT); else if (v.v > 2 && boxT.has(v)) left(v);
    }
  }
  for (const v of [...boxT.keys()]) left(v);
  const r = { seed, speed: +(vs / n).toFixed(2), stopped: +(100 * stood / n).toFixed(1), entries: +(entries / (secs / 60)).toFixed(1), box, boxS: Math.round(boxS),
    idle: sim.vehicles.filter((v) => v.active && v.idleT > 120).length, red: sim.summary().redEntries };
  runs.push(r); log(JSON.stringify({ city, at: `${ax},${az}`, secs, ...r }));
}
const mean = (k) => +(runs.reduce((s, r) => s + r[k], 0) / runs.length).toFixed(2);
log(`${city} at ${ax},${az}, ${runs.length} run(s) of ${secs} s: speed ${mean('speed')} m/s, stopped ${mean('stopped')} %, entries ${mean('entries')} a minute, box ${mean('box')} (${mean('boxS')} car-s), idle ${mean('idle')}, red ${mean('red')}`);
process.exit(0);
