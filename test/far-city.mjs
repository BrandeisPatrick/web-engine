// The far city past the streamed tiles (world/FarBuildings.js, world/FarTraffic.js): the smallest rectangle round a
// footprint, a box per building that hides and shows again with its tile (one upload range per mesh), and the far cars:
// on the synthetic freeway of test/fixtures/road-merges.json (three lanes, a ramp on, a ramp off, a lane drop) and on
// Atlanta's baked map, they ride only the motorway carriageways and the connectors between them, start
// again elsewhere where the road ends, keep their gaps on a lane, and are drawn only between `near` and `far`.
// Run: node test/far-city.mjs
import fs from 'node:fs';
import * as THREE from 'three';
import { RoadNetwork } from '../src/world/RoadNetwork.js';
import { isDeepStrictEqual } from 'node:util';
import { TrafficSim, packRoads, unpackRoads } from '../src/world/TrafficSim.js';
import { FarBuildings, enclosingRect } from '../src/world/FarBuildings.js';
import { FarTraffic } from '../src/world/FarTraffic.js';
import { Traffic } from '../src/world/Traffic.js';

let failures = 0;
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); };
const near = (a, b, t) => Math.abs(a - b) <= t;

// ---- the smallest rectangle round a footprint
{
  const a = 0.5, c = Math.cos(a), s = Math.sin(a), rot = ([x, z]) => [100 + x * c - z * s, 50 + x * s + z * c];
  const ring = [[-20, -5], [20, -5], [20, 5], [-20, 5]].map(rot);
  const [cx, cz, w, d, yaw] = enclosingRect(ring);
  check('enclosingRect: a turned 40 x 10 rectangle is found', near(cx, 100, 0.01) && near(cz, 50, 0.01) && near(Math.max(w, d), 40, 0.01) && near(Math.min(w, d), 10, 0.01), `${cx.toFixed(2)},${cz.toFixed(2)} ${w.toFixed(2)} x ${d.toFixed(2)}`);
  // the box's corners, as FarBuildings places it (local x along the yaw), are the ring's corners
  const m = new THREE.Matrix4().compose(new THREE.Vector3(cx, 0, cz), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(w, 1, d));
  const corners = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([x, z]) => new THREE.Vector3(x, 0, z).applyMatrix4(m));
  const off = Math.max(...ring.map(([x, z]) => Math.min(...corners.map((p) => Math.hypot(p.x - x, p.z - z)))));
  check('enclosingRect: its yaw turns the box onto the footprint', off < 0.01, `${off.toFixed(3)} m`);
  const L = enclosingRect([[0, 0], [30, 0], [30, 10], [10, 10], [10, 30], [0, 30]]);
  check('enclosingRect: an L-shaped footprint fits its 30 x 30 square', near(L[2] * L[3], 900, 0.5), `${L[2].toFixed(1)} x ${L[3].toFixed(1)}`);
}

// ---- a box per building, hidden while its tile is built
{
  const FB = new FarBuildings({ cell: 1000 });
  const fp = (x, z, h, area = 400) => ({ outer: [[x - 10, z - 10], [x + 10, z - 10], [x + 10, z + 10], [x - 10, z + 10]], h, mh: 0, base: 2, area, c: [x, z] });
  FB.add(0, fp(0, 0, 30), [0.5, 0.4, 0.3], 'a'); FB.add(1, fp(50, 0, 60), [0.2, 0.2, 0.2], 'a'); FB.add(2, fp(1500, 0, 10, 200), [0.3, 0.3, 0.3], 'b');
  const g = FB.build(), meshes = g.children;
  check('far boxes: one InstancedMesh per cell, no shadow', meshes.length === 2 && meshes.every((m) => m.isInstancedMesh && !m.castShadow), `${meshes.length} meshes`);
  check('far boxes: about 10 triangles a building', FB.counts.tris === 30 && FB.counts.buildings === 3, `${FB.counts.tris} triangles`);
  const im = FB.meshes[FB.slotMesh[1]], i = FB.slotIdx[1], M = new THREE.Matrix4();
  im.getMatrixAt(i, M);
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(); M.decompose(p, q, sc);
  check('far boxes: from 1 m under the foot to the top', near(p.y, 1, 1e-4) && near(sc.y, 61, 1e-4) && near(p.x, 50, 1e-4), `y ${p.y} h ${sc.y}`);
  const thin = new FarBuildings(); thin.add(0, fp(0, 0, 10, 200), [1, 1, 1]); thin.build();
  const tm = new THREE.Matrix4(); thin.group.children[0].getMatrixAt(0, tm); const ts = new THREE.Vector3(); tm.decompose(p, q, ts);
  check('far boxes: a footprint that fills half its rectangle keeps its area', near(ts.x * ts.z, 200, 1), `${(ts.x * ts.z).toFixed(1)} m2`);
  im.instanceMatrix.clearUpdateRanges();
  FB.show([0, 1], false);
  const a = im.instanceMatrix.array;
  check('far boxes: a built tile hides its buildings (zero matrices), one upload range', a[15] === 0 && a[31] === 0 && im.instanceMatrix.updateRanges.length === 1 && im.instanceMatrix.updateRanges[0].count === 32 && FB.counts.hidden === 2);
  const test = () => true;
  check('far boxes: the farthest shown box skips the hidden ones', near(FB.farthest(test, 0, 0), 1500, 1e-6));
  FB.show([0, 1], true);
  im.getMatrixAt(i, M);
  check('far boxes: a freed tile shows them again as they were', M.elements[13] === 1 && FB.counts.hidden === 0);
  FB.show([0], true);
  check('far boxes: showing a shown box changes nothing', FB.counts.hidden === 0);

  const cut = new FarBuildings({ cell: 1000, trim: true });
  for (let j = 0; j < 4; j++) cut.add(j, fp(50 + j * 200, 30, 40), [.6, .4, .3], 'block');
  const row = cut.build().children[0], cam = new THREE.PerspectiveCamera(45, 1, 1, 250);
  row.position.set(-3200, 0, -5300);
  row.updateMatrixWorld();
  const draw = x => {
    cam.position.set(x - 3200, 8, -5150); cam.updateMatrixWorld();
    row.onBeforeRender(null, null, cam);
    const n = row.count;
    row.onAfterRender();
    return n;
  };
  const matrices = row.instanceMatrix.array.slice(), colors = row.instanceColor.array.slice();
  check('far boxes: keep original instance IDs when the visible building is in the middle',
    draw(250) === 2 && draw(450) === 3 && draw(650) === 4 && draw(900) === 0 && row.count === 4);
  cut.show([1, 2], false);
  check('far boxes: skip an entire hidden row and retain the other slots', draw(250) === 0 && draw(650) === 4);
  cut.show([2], true);
  check('far boxes: reopening part of a row preserves its remaining restore copy', draw(450) === 3 && draw(250) === 0);
  cut.show([1], true);
  check('far boxes: daytime and nighttime use unchanged positions, order and tints after streaming',
    !row.userData.full && draw(250) === 2 && matrices.every((v, i) => row.instanceMatrix.array[i] === v) &&
    colors.every((v, i) => row.instanceColor.array[i] === v));
}

// ---- the far cars
const isMain = (L) => !L.conn && L.rank >= 6 && !(L.edge && L.edge.st.link);
function drive(sim, opts, label, steps = 600, cam = new THREE.Vector3(0, 2, 0)) {
  const F = new FarTraffic({ sim, ...opts }), L = sim.lanes;
  const onFreeway = () => { for (let i = 0; i < F.count; i++) { const l = L[F.lane[i]]; if (!(isMain(l) || (l.conn && isMain(L[l.src]) && isMain(L[l.dst])))) return false; } return true; };
  check(`${label}: cars placed on the freeway lanes only`, F.count > 0 && onFreeway(), `${F.count} cars on ${F.pool.length} lanes`);
  // gaps on a lane at the start: no two cars of one lane closer than 0.6 x spacing
  const byLane = new Map(); for (let i = 0; i < F.count; i++) { const a = byLane.get(F.lane[i]) || []; a.push(F.s[i]); byLane.set(F.lane[i], a); }
  let minGap = Infinity; for (const a of byLane.values()) { a.sort((x, y) => x - y); for (let k = 1; k < a.length; k++) minGap = Math.min(minGap, a[k] - a[k - 1]); }
  check(`${label}: cars of one lane start apart`, minGap >= 0.6 * (opts.spacing || 90) - 1e-3, `nearest ${minGap.toFixed(1)} m`);
  let moved = 0;
  const s0 = F.s.slice(), l0 = F.lane.slice();
  for (let k = 0; k < steps; k++) F.update(0.1, cam, null, 0);
  for (let i = 0; i < F.count; i++) if (F.s[i] !== s0[i] || F.lane[i] !== l0[i]) moved++;
  check(`${label}: after ${steps / 10} s every car still on the freeway, all of them moved`, onFreeway() && moved === F.count, `${moved}/${F.count}`);
  return F;
}
{
  const fixture = JSON.parse(fs.readFileSync(new URL('./fixtures/road-merges.json', import.meta.url), 'utf8'));
  const net = new RoadNetwork({ roads: fixture.roads, rail: [], raster: null, isWater: () => false, surface: null });
  net.prepare(); net.build();
  const sim = new TrafficSim({ roads: TrafficSim.roadsFrom(net), count: 10, seed: 3, spawn: { x: 0, z: 300 } });
  sim.build();
  const F = drive(sim, { spacing: 60, near: 100, fade: 50, far: 900 }, 'fixture freeway');
  // drawn: only between near and far of the camera, grown in over fade
  F.update(0, new THREE.Vector3(0, 2, 0), null, 0);
  const P = F.pos, d = []; for (let k = 0; k < F.drawn; k++) d.push(Math.hypot(P[k * 3], P[k * 3 + 2]));
  check('fixture freeway: drawn only between near and far', F.drawn > 0 && d.every((x) => x >= 100 && x <= 900), `${F.drawn} drawn, ${Math.min(...d).toFixed(0)}..${Math.max(...d).toFixed(0)} m`);
  const E = F.mesh.instanceMatrix.array, scales = []; for (let k = 0; k < F.drawn; k++) scales.push([d[k], Math.hypot(E[k * 16], E[k * 16 + 1], E[k * 16 + 2])]);
  check('fixture freeway: grown in over the fade past near', scales.every(([x, g]) => near(g, Math.min(1, (x - 100) / 50), 1e-3)));
  const fr = new THREE.Frustum(new THREE.Plane(new THREE.Vector3(0, 0, -1), 0)); // keeps z <= 0
  F.update(0, new THREE.Vector3(0, 2, 0), fr, 0);
  let behind = 0; for (let k = 0; k < F.drawn; k++) if (F.pos[k * 3 + 2] > 3) behind++;
  check('fixture freeway: the frustum culls', behind === 0 && F.drawn > 0, `${F.drawn} drawn, ${behind} outside`);
  const seen = F.inView(() => true, 0, 0);
  const ref = new FarTraffic({ sim, spacing: 60 }), second = new FarTraffic({ sim, spacing: 60 });
  const host = new Traffic();
  host._sim = sim; host.mode = 'worker'; host.far = second;
  host.snap = sim.writePoses(new Float32Array(sim.vehicles.length * 9));
  host.trimWorkerGraph();
  check('worker: compact host keeps vehicle slots and releases the lane graph', host.vehicles === sim.vehicles && !host._sim.lanes.length);
  const origin = new THREE.Vector3(0, 2, 0);
  for (let i = 0; i < 600; i++) { ref.update(0.1, origin, null); second.update(0.1, origin, null); }
  check('worker: detached freeway paths draw exactly the same cars', second.drawn === ref.drawn && second.pos.every((v,i) => v === ref.pos[i]));
  const rebuilt = host.sim.writePoses(new Float32Array(host.snap.length));
  check('worker: an inspector can recover all lanes and original poses', host.lanes.length === sim.lanes.length &&
    rebuilt.every((v,i) => v === host.snap[i]));
  check('fixture freeway: inView counts the drawn cars by distance', seen.bands.reduce((a, b) => a + b, 0) === F.drawn && seen.farthest <= 900);
}
{
  const map = JSON.parse(fs.readFileSync(new URL('../samples/public/atlanta/map/city.json', import.meta.url), 'utf8'));
  const net = new RoadNetwork({ roads: map.roads, rail: map.rail || [], raster: null, isWater: () => false, surface: null });
  net.prepare(); net.build();
  const lists = TrafficSim.roadsFrom(net);
  check('Atlanta: the roads put away for a worker fleet come back the same', isDeepStrictEqual(unpackRoads(packRoads(lists)), lists), `${lists.length} roads`);
  const sim = new TrafficSim({ roads: lists, count: 10, seed: 3 });
  sim.build();
  const t0 = performance.now();
  const F = drive(sim, { spacing: 70, max: 700 }, 'Atlanta', 300);
  const ms = (performance.now() - t0) / 300;
  check('Atlanta: at most max cars, enough to line the Connector', F.count <= 700 && F.count > 500, `${F.count} cars, ${(F.total / 1000).toFixed(1)} km of motorway lane`);
  check('Atlanta: an update costs under 2 ms in Node', ms < 2, `${ms.toFixed(2)} ms`);
  // the roads' starts stay busy: a car whose road ends comes in at a start, so after 5 minutes the first 3 km past the
  // starts (by the lanes' graph) hold most of the average density (put back anywhere instead: 58 %)
  const P = new FarTraffic({ sim, spacing: 100, max: 360, seed: 12 }), lanes = P.lanes;
  const D = new Float64Array(lanes.length).fill(Infinity), q = P.entries.map((L) => L.id);
  for (const id of q) D[id] = 0;
  while (q.length) { const id = q.shift(); for (const c of P.next[id] || []) { const C = lanes[c], nd = D[id] + lanes[id].len + C.len; if (nd < D[C.dst]) { D[C.dst] = nd; q.push(C.dst); } } }
  for (let k = 0; k < 3000; k++) P.update(0.1, new THREE.Vector3(0, 2, 0), null, 0);
  let n = 0, len = 0;
  for (const L of P.pool) if (D[L.id] < Infinity) len += Math.max(0, Math.min(D[L.id] + L.len, 3000) - D[L.id]);
  for (let i = 0; i < P.count; i++) { const L = lanes[P.lane[i]]; if (!L.conn && D[L.id] + P.s[i] < 3000) n++; }
  const share = n / len / (P.count / P.total);
  check('Atlanta: after 5 minutes the first 3 km past the starts are still busy', P.entries.length > 0 && share > 0.75, `${(100 * share).toFixed(0)} % of the average, ${P.entries.length} starts`);
}

console.log(failures ? `\n${failures} check(s) failed` : '\nall far-city checks passed');
process.exit(failures ? 1 : 0);
