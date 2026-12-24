// Freeway merges, exits and lane tapers (world/RoadMerges.js) on the synthetic freeway of test/fixtures/road-merges.json
// (three lanes northbound, an on-ramp at z = 400, an off-ramp at z = -100, a lane drop 3 -> 2 at z = -500), built by
// RoadNetwork in Node on the ground and on decks: the extra lanes and tapers, the gores, no junction box, continuous
// edges, deck heights and barriers, and traffic on the new geometry (TrafficSim); and ways of other widths in line
// (joints).
import fs from 'node:fs';
import { Vector3 } from 'three';
import { PhysicsWorld, VehicleController } from '@vibe/engine/physics';
import { MapWorld, SURFACES } from '../src/world/MapWorld.js';
import { RoadNetwork, RBIT } from '../src/world/RoadNetwork.js';
import { profileAt, MERGE_AUX, MERGE_TAPER, EXIT_AUX, EXIT_TAPER, LANE_TAPER, GORE_W } from '../src/world/RoadMerges.js';
import { TrafficSim, POSE_STRIDE } from '../src/world/TrafficSim.js';
import { highwayPlan } from './browser/freeway.mjs';

let failures = 0;
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); };
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const fixture = JSON.parse(fs.readFileSync(new URL('./fixtures/road-merges.json', import.meta.url), 'utf8'));
function build(deck) {
  const map = structuredClone(fixture);
  if (deck) for (const r of map.roads) if (/^motorway/.test(r.c)) { r.b = 1; r.ly = 1; }
  // a deck is raised only over something: the freeway's viaduct runs over a railway track along its length
  const rail = deck ? [{ p: [[0, 1150], [0, -1150]], k: 'rail' }] : [];
  const net = new RoadNetwork({ roads: map.roads, rail, raster: null, isWater: () => false, surface: null });
  net.prepare(); net.build();
  const main = (z) => net.roads.find((R) => R.st.base === 'motorway' && !R.st.link && R.r.p[0][1] === z);
  const ramp = (z) => net.roads.find((R) => R.st.link && R.r.p.some((p) => p[0] === 0 && p[1] === z));
  return { net, M1: main(1200), M2: main(400), M3: main(-100), M4: main(-500), on: ramp(400), off: ramp(-100) };
}
const arcOf = (P) => { const S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); return S; };
// carriageway edges (offset from the centre line, + right) of road R at s, just before (-1) / after (+1) s
const edges = (R, s, b = 1) => { const [f, eL, eR] = profileAt(R, s, b); return [f - R.st.hw - eL, f + R.st.hw + eR]; };
// arc lengths over which a profile value holds (within 1 cm) / changes, sampled every 0.25 m
const span = (R, fn, L) => { let n = 0; for (let s = 0.125; s < L; s += 0.25) if (fn(s)) n++; return n * 0.25; };

const G = build(false), { net, M2, M3, M4, on, off } = G;
const drawnRoads = net.list.filter(r => !r.filler && !r.st.minor);
check('minimap reuses finished centre lines and exposes only coordinate pairs',
  drawnRoads.length === net.minimap.length && drawnRoads.length > 0 &&
  drawnRoads.every((r, i) => r.pts === net.minimap[i] && r.pts.every(p => p.length === 2)));
const hw = M2.st.hw, W = 2 * on.st.hw, L2 = arcOf(M2.pts).at(-1), L3 = arcOf(M3.pts).at(-1);
check('events: 1 merge, 1 exit, 1 lane drop, none skipped', net.merges.merges === 1 && net.merges.exits === 1 && net.merges.laneChanges === 1 && net.merges.skipped === 0, JSON.stringify(net.merges));

// ---- the extra lanes: lengths and tapers
const eR = (R, s) => profileAt(R, s)[2];
const accFull = span(M2, (s) => s < 290 && near(eR(M2, s), W, 0.01), L2), accTaper = span(M2, (s) => s < 290 && eR(M2, s) > 0.01 && eR(M2, s) < W - 0.01, L2);
check(`acceleration lane: ${MERGE_AUX} m at the ramp's width, then a ${MERGE_TAPER} m taper`, near(accFull, MERGE_AUX, 0.5) && near(accTaper, MERGE_TAPER, 0.5), `${accFull} m + ${accTaper} m, width ${W.toFixed(2)} m`);
const decFull = span(M2, (s) => s > 290 && near(eR(M2, s), W, 0.01), L2), decTaper = span(M2, (s) => s > 290 && eR(M2, s) > 0.01 && eR(M2, s) < W - 0.01, L2);
check(`deceleration lane: a ${EXIT_TAPER} m taper, then ${EXIT_AUX} m`, near(decFull, EXIT_AUX, 0.5) && near(decTaper, EXIT_TAPER, 0.5), `${decTaper} m + ${decFull} m`);
check('tapers end flush (no extra width where they end)', near(eR(M2, MERGE_AUX + MERGE_TAPER), 0, 1e-6) && near(eR(M2, L2 - EXIT_AUX - EXIT_TAPER), 0, 1e-6));
const P2 = arcOf(M2.pts);
let jump = 0;
for (let i = 1; i < P2.length - 1; i++) { const a = edges(M2, P2[i], -1), b = edges(M2, P2[i], 1); jump = Math.max(jump, Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])); }
check('main road edges continuous at every vertex between the two noses', jump < 1e-6, `largest step ${jump.toExponential(1)} m`);
// lane drop: the wider way narrows on the right over LANE_TAPER m and meets the narrower one edge to edge
const dropTaper = span(M3, (s) => eR(M3, s) < -0.01, L3), e3 = edges(M3, L3, -1), e4 = edges(M4, 0, 1);
check(`lane drop: a ${LANE_TAPER} m taper on the right`, near(dropTaper, LANE_TAPER, 0.5), `${dropTaper} m`);
check('lane drop: both edges meet the narrower road', near(e3[0], e4[0], 1e-6) && near(e3[1], e4[1], 1e-6), `left ${e3[0].toFixed(3)} / ${e4[0].toFixed(3)}, right ${e3[1].toFixed(3)} / ${e4[1].toFixed(3)}`);

// ---- noses: the ramp lands beside the main road, its ribbon edge to edge with the main road's and the extra lane's
const end = on.pts.at(-1), start = off.pts[0];
check('on-ramp lands beside the main road (its inner edge on the main road edge)', near(end[0] - on.st.hw, hw, 0.01) && near(end[1], 400, 0.01), `ramp end at x ${end[0].toFixed(2)}`);
check('on-ramp outer edge = the acceleration lane edge', near(end[0] + on.st.hw, edges(M2, 0, 1)[1], 0.01));
check('off-ramp leaves from the deceleration lane edge', near(start[0] + off.st.hw, edges(M2, L2, -1)[1], 0.01) && near(start[0] - off.st.hw, hw, 0.01));
const ri = (R) => R.ints.length + R.xints.length;
check('no junction box at the merge / exit nodes (no intersection on the main road, none at the ramp ends)',
  ri(G.M1) + ri(M2) + ri(M3) === 0 && !net.junctions.some((J) => Math.hypot(J.x, J.z - 400) < 20 || Math.hypot(J.x, J.z + 100) < 20));

// ---- gores: between the two ribbons, from a point to GORE_W
const B = net.paving.drain(-Infinity, -Infinity, Infinity, Infinity), gv = [];
for (let v = 0; v < B.n; v++) if (B.r2[v * 4 + 2] === 3) gv.push([B.pos[v * 3], B.pos[v * 3 + 2]]);
const minOff = (P, x, z) => { let d = Infinity; for (let i = 0; i + 1 < P.length; i++) { const a = P[i], b = P[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L2s = dx * dx + dz * dz, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2s)); d = Math.min(d, Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z)); } return d; };
const outside = gv.every(([x, z]) => x >= hw - 0.01 && minOff(on.pts, x, z) >= on.st.hw - 0.01 && minOff(off.pts, x, z) >= off.st.hw - 0.01);
check('gore strips lie between the main road and ramp ribbons', gv.length > 0 && outside, `${gv.length} vertices, ${net.goreCount} gores`);
const gw = (R) => { const g = R.gores[0].pts; return [g[0].L - R.st.hw - hw, g.at(-1).L - R.st.hw - hw]; };
check(`gores open from a point at the nose to ${GORE_W} m`, [on, off].every((R) => near(gw(R)[0], 0, 0.01) && near(gw(R)[1], GORE_W, 0.05)), `${gw(on).map((v) => v.toFixed(2))} / ${gw(off).map((v) => v.toFixed(2))} m`);
check('white left edge line on the ramps along the gore', on.whiteEdge && off.whiteEdge && on.whiteEdge.length === 1 && off.whiteEdge.length === 1);

// ---- decks: ramps meet the main road's deck at its height, barriers open at the gore
const D = build(true), dm2 = D.M2, don = D.on;
let dh = 0;
// every ramp vertex along the gore (aliased to a main road vertex) at that vertex's height
const kOf = (p) => `${Math.round(p[0] * 10)},${Math.round(p[1] * 10)}`, mainH = new Map();
for (const R of [D.M1, dm2]) R.dpts.forEach((p, i) => mainH.set(kOf(p), R.hs[i]));
let ng = 0;
don.dpts.forEach((p, i) => { const m = mainH.get(D.net.alias.get(kOf(p))); if (m !== undefined) { ng++; dh = Math.max(dh, Math.abs(don.hs[i] - m)); } });
check('deck: the on-ramp is at the main deck height all along the gore', ng >= 10 && dh < 0.01 && near(don.hs.at(-1), dm2.hs[0], 0.01), `${ng} gore vertices, largest difference ${dh.toFixed(3)} m`);
const S2 = D.net.solid, topY = dm2.hs[0] + 0.95, gEnd = 400 + don.gores[0].pts.at(-1).x;
let inGore = 0;
for (let v = 0; v < S2.n; v++) {
  const x = S2.pos[v * 3], y = S2.pos[v * 3 + 1], z = S2.pos[v * 3 + 2];
  if (Math.abs(y - topY) < 0.05 && z > 400.5 && z < gEnd - 0.5 && x > hw + 0.3 && x < minOff([[0, z], [0, z]], x, z) + 100 && minOff(don.pts, x, z) > don.st.hw + 0.3) inGore++;
}
check('deck: no barrier inside the gore (only across its wide end)', inGore === 0, `${inGore} barrier vertices`);
check('deck: no end cap where the ramps join', D.on.joined[1] && D.off.joined[0]);

// Same horizontal position, different levels. A grass verge (or water) under an elevated road
// must not change the engine's rolling resistance or the sound of tyres on the deck.
{
  const w = Object.assign(Object.create(MapWorld.prototype), {
    net: D.net, deckHash: D.net.deckHash, waterLevel: 0, isLand: () => true,
    raster: { get: () => RBIT.PARK }, queryColliders: () => [],
  });
  const physics = PhysicsWorld.fromWorld(w, { deckStep: 0.35 });
  const top = physics.groundHeight(0, 100);
  check('deck: the fixture has two drivable levels', top > 3 && physics.groundHeight(0, 100, 0) === 0);
  const deck = w.deckAt(0, 100, top);
  check('deck: a street name and direction apply only on the correct level',
    deck?.name === 'Test Freeway' && deck.oneWay && !w.deckAt(0, 100, 0));
  for (const [y, expected] of [[top, SURFACES.asphalt], [0, SURFACES.grass]]) {
    const car = new VehicleController();
    car.reset(new Vector3(0, y, 100), 0, physics);
    car.step(1 / 120, {}, physics);
    check('deck: all four tyres on ' + expected.tag,
      car.wheels.every(t => t.contact && t.tag === expected.tag && t.mu === expected.mu && t.crr === expected.crr));
  }
  w.isLand = () => false;
  check('deck: water remains below the asphalt', physics.surfaceAt(0, 100, {}, 0).tag === 'water' &&
    physics.surfaceAt(0, 100, {}, top).tag === 'asphalt' && physics.surfaceAt(0, 100).tag === 'asphalt');
}

// ---- the Downtown Connector opens out from six lanes to nine
{
  const roads = [[6, 750, 400], [9, 400, -400], [6, -400, -750]].map(([l, a, b]) =>
    ({ c: 'motorway', o: 1, l, p: [[0, a], [0, b]] }));
  const net = new RoadNetwork({ roads, rail: [], raster: null, isWater: () => false, surface: null });
  net.prepare(); net.build();
  const input = TrafficSim.roadsFrom(net), wide = net.roads.find(r => r.st.lanes === 9);
  const sim = new TrafficSim({ roads: input, count: 1, seed: 6, groundAt: () => 0 });
  sim.build();
  const through = sim.lanes.filter(l => !l.conn && l.z[0] > 0 && l.z.at(-1) < 0);
  check('all nine lanes follow the painted centres across the wide section', through.length === 9 &&
    through.every(l => near(l.x[Math.floor(l.x.length / 2)], -0.9 + (l.k - 4) * 3.7, 0.01)));
  check('traffic gets six through lanes at each end of the taper', input[1].st.lanes === 6 && input.at(-2).st.lanes === 6);
  check('a straight freeway keeps its cruising speed through the change in width',
    sim.lanes.every(l => !l.conn || (l.turn === 'S' && l.v0 === sim.lanes[l.src].v0)));
  const inside = (x, z) => {
    if (Math.abs(z) > 400) return true;
    const [f, left, right] = profileAt(wide, 400 - z, z > -400 ? 1 : -1);
    return x - 1.2 >= f - wide.st.hw - left + wide.st.sh[0] && x + 1.2 <= f + wide.st.hw + right - wide.st.sh[1];
  };
  check('traffic and its connectors clear both edge lines through the taper',
    sim.lanes.every(l => l.x.every((x, i) => inside(x, l.z[i]))));
  const { pieces } = highwayPlan(roads).segments[1];
  check('the highway test driver follows the same widening in the outside lanes',
    pieces.every(([, z, , zz, , n, w, x, xx]) => [0, n - 1].every(k => inside(x + k * w, z) && inside(xx + k * w, zz))));
  const path = net.list.find(r => r.st.lanes === 9);
  path.tpts = path.tpts.slice(0, 2); // a later map closure replaces the traffic line
  const cut = TrafficSim.roadsFrom(net).filter(r => r.st.lanes === 9);
  check('the taper cannot reopen a closed section', cut.length === 1 && cut[0].pts.length === 2);
}

// On wide carriageways, the diagonal from an auxiliary lane to the
// shared graph vertex can cross several lanes. Only the nearest lane
// participates in the merge or exit, on either side of the freeway.
for (const n of [6, 9]) for (const side of [-1, 1]) {
  const { roads } = structuredClone(fixture);
  for (const r of roads) {
    if (r.c === 'motorway') r.l += n - 3;
    for (const p of r.p) p[0] *= side;
  }
  const net = new RoadNetwork({ roads, rail: [], raster: null, isWater: () => false, surface: null });
  net.prepare(); net.build();
  const sim = new TrafficSim({ roads: TrafficSim.roadsFrom(net), count: 2, groundAt: () => 0 });
  sim.build();
  const L = sim.lanes, k = side > 0 ? n - 1 : 0;
  const moves = L.filter(c => c.conn && L[c.src].edge.st.base === 'motorway' &&
    L[c.dst].edge.st.base === 'motorway' && L[c.src].edge.st.link !== L[c.dst].edge.st.link);
  const joins = moves.filter(c => L[c.src].edge.st.link);
  check(`${n} lanes, ${side > 0 ? 'right' : 'left'} ramps keep their direction and yield in the adjacent lane`,
    moves.length === 2 && joins.length === 1 && joins[0].conf.some(id => L[id].dst === joins[0].dst) &&
    moves.every(c => {
      const target = L[c.src].edge.st.link ? L[c.dst] : L[c.src];
      return target.k === k && c.turn === 'S' && c.v0 === Math.min(L[c.src].v0, L[c.dst].v0) &&
        c.lz.every(z => z.lane.k === k) &&
        c.z.every((z,i) => !i || z < c.z[i - 1]);
    }));
}

// A short bridge segment of I-20 has an endpoint near either neighbour.
// Only a second road running alongside a lane should disable that lane.
{
  const st = { base: 'motorway', lanes: 3, oneway: true, parkW: 0, hw: 5.55, sh: [0, 0] };
  const road = (x, a, b) => ({ st, pts: [[x, a], [x, b]] });
  const roads = [road(0, 200, 16.1), road(0, 16.1, 0), road(0, 0, -180), road(1.9, -50, -130)];
  const sim = new TrafficSim({ roads, count: 1, groundAt: () => 0 });
  sim.build();
  const lanes = sim.lanes.filter(l => !l.conn);
  check('adjacent freeway endpoints cannot disable a short through segment', lanes.slice(0, 6).every(l => !l.off && l.outs.length === 1));
  check('a duplicate road along the same stretch is still suppressed', lanes.slice(-3).every(l => l.off));
}

// A northbound exit on the Downtown Connector branches just before
// a short span. The first interpolated points are still 1.5 m apart.
for (const reverse of [false, true]) {
  const st = { base: 'motorway', lanes: 8, oneway: true, parkW: 0, hw: 14.8, sh: [0, 0] };
  const incoming = { st, pts: [[0, 140], [0, 0]] };
  const through = { st: { ...st, lanes: 7, hw: 12.95 }, pts: [[0, 0], [0, -4], [0, -22]] };
  const exit = { st: { ...st, lanes: 2, hw: 3.7, link: true }, pts: [[0, 0], [1.5, -4], [6, -15]] };
  const roads = reverse ? [exit, through, incoming] : [incoming, through, exit];
  const sim = new TrafficSim({ roads, count: 1, groundAt: () => 0 });
  sim.build();
  const moves = sim.lanes.filter(l => l.conn);
  const main = moves.filter(c => !sim.lanes[c.dst].edge.st.link);
  check('one fork even when the first ramp sample is near a lane', sim.edges.length === 3 &&
    moves.some(c => sim.lanes[c.dst].edge.st.link) && main.length === 8 && main.every(c => c.turn === 'S' && c.v0 === 27));
}

// Preserve a deliberate meeting of ramp and motorway away from their
// ends. Consecutive near-duplicate samples are not junctions themselves.
{
  const st = { base: 'motorway', lanes: 3, oneway: true, parkW: 0, hw: 5.55, sh: [0, 0] };
  const main = { st, pts: [[0, 190], [0, 130], [0, 129.4], [0, 90], [0, 0]] };
  const ramp = { st: { ...st, lanes: 1, hw: 2, link: true }, pts: [[20, 140], [0, 90], [20, 30]] };
  const sim = new TrafficSim({ roads: [main, ramp], count: 1, groundAt: () => 0 });
  sim.build();
  check('real mid-segment freeway junction survives and dense samples stay on one edge',
    sim.edges.length === 4 && sim.nodes.some(n => n.z === 90 && n.ends.length === 4));
}

// ---- traffic on the new geometry
for (const [label, N] of [['ground', G], ['deck', D]]) {
  const sim = new TrafficSim({ roads: TrafficSim.roadsFrom(N.net), count: 120, seed: 3, spawn: { x: 0, z: 300 }, recycleRadius: 2000, spawnRadius: 1500 });
  sim.build();
  const L = sim.lanes, link = (l) => l.edge && l.edge.st.link;
  const mergeC = L.filter((c) => c.conn && link(L[c.src]) && !link(L[c.dst]) && L[c.dst].edge.st.base === 'motorway');
  const exitC = L.filter((c) => c.conn && !link(L[c.src]) && link(L[c.dst]) && L[c.src].edge.st.base === 'motorway');
  check(`${label}: the on-ramp joins the main road's right lane only`, mergeC.length === 1 && mergeC.every((c) => L[c.dst].k === L[c.dst].n - 1), mergeC.map((c) => `${L[c.dst].k}/${L[c.dst].n}`).join(' '));
  check(`${label}: the exit is taken from the right lane only`, exitC.length === 1 && exitC.every((c) => L[c.src].k === L[c.src].n - 1), exitC.map((c) => `${L[c.src].k}/${L[c.src].n}`).join(' '));
  // every point of the ramps' lanes and connectors lies on the carriageway (no shortcut over the gore or the verge)
  const onRoad = (x, z) => { let ok = false; for (const H of [N.net.segHash, N.net.deckHash]) H.forEachNear(x, z, 0, (sg, t, lat) => { if (Math.abs(lat) <= sg.hw + 0.3) ok = true; }); return ok; };
  let off = 0, n = 0;
  for (const l of L) {
    if (!(link(l) || (l.conn && (link(L[l.src]) || link(L[l.dst]))))) continue;
    for (let i = 0; i < l.x.length; i++) { n++; if (!onRoad(l.x[i], l.z[i])) off++; }
  }
  check(`${label}: ramp lanes and their connectors stay on the carriageway`, off === 0, `${off} of ${n} points off it`);
  // 90 s: no vehicle jumps between steps (beyond its speed), unless respawned
  const f = new Float32Array(sim.vehicles.length * POSE_STRIDE), prev = new Float32Array(f.length);
  let worst = 0, used = 0;
  sim.writePoses(prev);
  for (let k = 0; k < 90 * 30; k++) {
    sim.update(1 / 30); sim.writePoses(f);
    for (let i = 0; i < sim.vehicles.length; i++) {
      const o = i * POSE_STRIDE;
      if (!(f[o + 8] & 1) || !(prev[o + 8] & 1) || (f[o + 8] & 2)) continue;
      worst = Math.max(worst, Math.hypot(f[o] - prev[o], f[o + 2] - prev[o + 2]) - Math.abs(f[o + 6]) / 30);
    }
    for (const v of sim.vehicles) if (mergeC.some((c) => c.id === v.lane)) used++;
    prev.set(f);
  }
  check(`${label}: no vehicle jumps in 90 s`, worst < 0.3, `largest jump beyond its speed ${worst.toFixed(3)} m`);
  check(`${label}: vehicles drive through the merge`, used > 0, `${used} vehicle-steps on the merge connector`);
}

// ---- where one way ends and the next begins (option joints: a city whose freeways run in cuttings): the lanes, the edge
// lines and the edges run on. Northbound: 3 lanes on a narrow map width, 3 with full shoulders, 20 m of 4 lanes, 3 again,
// then a fork-free way of 5; then the same ways without the option, which keep their steps.
{
  const Z = [900, 600, 300, 280, 0, -400], ways = [[3, 11.1], [3, 15.3], [4, 19], [3, 11.1], [5, 22.7]];
  const lay = (cut) => {
    const roads = ways.map(([l, w], i) => ({ c: 'motorway', o: 1, l, w, n: 'North', p: [[0, Z[i]], [0, Z[i + 1]]], f: [0, 0] }));
    const net = new RoadNetwork({ roads, raster: null, isWater: () => false, surface: null, ...(cut && { cut: {} }) });
    net.prepare(); net.build();
    return { net, R: ways.map((_, i) => net.roads.find((R) => R.r.p[0][1] === Z[i])) };
  };
  const J = lay(true), O = lay(false), steps = ({ R }) => R.slice(1).map((B, i) => { const A = R[i], a = edges(A, arcOf(A.pts).at(-1), -1), b = edges(B, 0, 1); return Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])); });
  check('joints: no edge steps between two ways', Math.max(...steps(J)) < 0.02, `${steps(J).map((v) => v.toFixed(3))} m; ${steps(O).map((v) => v.toFixed(2))} without the option`);
  check('joints: only with the option', Math.max(...steps(O)) > 1.5 && !O.net.merges.joints && J.net.merges.joints > 0, JSON.stringify(J.net.merges));
  // the paint, from the drawn vertices: x of the lanes' left edge (the yellow line's) and of the white line, by z
  const rows = new Map(), B = J.net.paving.drain(-Infinity, -Infinity, Infinity, Infinity);
  for (let v = 0; v < B.n; v++) {
    const [ac, , hw] = B.r.subarray(4 * v), eR = B.r2[4 * v + 3], [, , sL, sR] = B.r3.subarray(4 * v), ch = hw - (sL + sR) / 2;
    const left = B.pos[3 * v] - (ac - (sL - sR) / 2 + ch), z = B.pos[3 * v + 2].toFixed(2); // (left: the lane frame's edge)
    (rows.get(z) || rows.set(z, []).get(z)).push([left, left + 2 * ch + eR, B.pos[3 * v]]);
  }
  let paint = 0, slope = 0, last = null;
  for (const [z, L] of [...rows].map(([z, l]) => [+z, l]).sort((a, b) => b[0] - a[0])) {
    for (const k of [0, 1]) paint = Math.max(paint, Math.max(...L.map((q) => q[k])) - Math.min(...L.map((q) => q[k])));
    const at = [Math.min(...L.map((q) => q[2])), Math.max(...L.map((q) => q[2]))];
    if (last && last.z - z > 2) for (const k of [0, 1]) slope = Math.max(slope, Math.abs(at[k] - last.at[k]) / (last.z - z));
    last = { z, at };
  }
  check('joints: the lane frame and the white line run on through every joint', rows.size > 20 && paint < 0.02, `largest step ${paint.toFixed(3)} m over ${rows.size} rows`);
  check('joints: no edge turns off faster than 1 in 8', slope < 1 / 8, `1 in ${(1 / slope).toFixed(1)}`);
  const short = J.R[2], shut = [0.1, 10, 19.9].map((s) => { const [, , eR, , sR] = profileAt(short, s); return eR - sR; });
  check('joints: a lane that would open and close again within 20 m stays shut', shut.every((v) => v < -3.5), shut.map((v) => v.toFixed(2)).join(' '));
}

// ---- a viaduct (map-edits `viaduct`, the way's vh): held up between two streets it crosses 500 m apart, where the same
// bridge without it comes down to the ground (standard 2.1)
{
  const lay = (vh) => {
    const roads = [{ c: 'motorway', o: 1, l: 2, b: 1, ly: 1, n: 'High', p: [[0, 500], [0, -500]], ...(vh && { vh }) }, ...[-250, 250].map((z) => ({ c: 'secondary', l: 2, n: `Under ${z}`, p: [[-200, z], [200, z]] }))];
    const net = new RoadNetwork({ roads, raster: null, isWater: () => false, surface: null, bridgeRules: true });
    net.prepare(); net.build();
    const R = net.roads.find((q) => q.r.n === 'High');
    return Math.min(...R.dpts.map((p, i) => [Math.abs(p[1]), R.hs[i]]).filter(([z]) => z < 200).map((q) => q[1]));
  };
  check('viaduct: held 8.3 m up between its crossings, down without', lay(8.3) > 8.2 && lay(0) < 3, `${lay(8.3).toFixed(1)} m, ${lay(0).toFixed(1)} m`);
}

console.log(failures ? `\n${failures} road-merges check(s) FAILED` : '\nAll road-merges checks passed.');
process.exit(failures ? 1 : 0);
