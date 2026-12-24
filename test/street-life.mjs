// Where a city's street life stands (src/world/StreetLifePlan.js) on the four baked maps with each city's own mix
// (samples/<city>/life.js), no browser: the plan is the same for the same seed and another for another; no site
// reaches into a lane the traffic drives (read from the traffic's own lane graph, TrafficSim) unless that lane is closed
// there and has an open one beside it; none on another road, a driveway, a junction, in a building, on the start; a
// street shut to traffic has no lane left open and leaves no lane without a way on; a building site stands on its own
// claimed plot; every kind of the mix turns up. Then every scene built and run on flat ground without a browser: its loose
// things and people stand off the open lanes. Run: node --import ./test/helpers/dom-shim.mjs test/street-life.mjs [city]
import fs from 'node:fs';
import * as THREE from 'three';
import { prepareMapData } from '../src/world/MapData.js';
import { roadStyle } from '../src/world/RoadNetwork.js';
import { planStreetLife } from '../src/world/StreetLifePlan.js';
import { TrafficSim, sampleLane } from '../src/world/TrafficSim.js';
import { pointInPoly, ringBounds } from '../src/world/geom.js';
import { SCENES, LOOSE } from '../src/world/StreetLifeScenes.js';
import { StreetLife } from '../src/world/StreetLife.js';
import { CITY_PAGE } from '../tools/map-edits.mjs';
import { parseWorksKit } from '../src/world/WorksKit.js';

let failures = 0;
const check = (name, ok, note = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${note !== '' ? `   (${note})` : ''}`); };
const load = (city) => { const data = JSON.parse(fs.readFileSync(new URL(`../samples/public/${city}/map/city.json`, import.meta.url), 'utf8')), w = prepareMapData(data, {}); return { data, w }; };
const only = process.argv[2];

for (const [city, page] of Object.entries(CITY_PAGE)) {
  if (only && only !== city) continue;
  const C = (await import(`../samples/${page}/life.js`)).LIFE, { data, w } = load(city), o = { ...C, seed: 5, charted: w.charted, clear: [[0, 0, 45]] }, t0 = performance.now();
  const plan = planStreetLife(data, o), ms = Math.round(performance.now() - t0), S = plan.sites;
  check(`${city}: planned`, S.length > 60, `${S.length} sites in ${ms} ms: ${Object.entries(plan.counts).map((e) => e.join(' ')).join(', ')}`);
  const gone = Object.keys(C.mix).filter((k) => C.mix[k] > 0 && !plan.counts[k]);
  check(`${city}: every kind of its mix but the odd one`, gone.length <= 1 && plan.counts.building > 3, gone.join(', '));
  if (city === 'nyc' || city === 'chicago') {
    const again = load(city), p2 = planStreetLife(again.data, o), p3 = planStreetLife(load(city).data, { ...o, seed: 6 });
    check(`${city}: the same seed the same plan, another seed another`, JSON.stringify(p2) === JSON.stringify(plan) && JSON.stringify(p3.sites) !== JSON.stringify(S));
  }
  // the traffic's lanes, as its sim builds them from the map's roads
  const net = { list: data.roads.filter((r) => r && r.p && r.p.length > 1).map((r) => ({ pts: r.p, st: roadStyle(r), name: r.n, bridge: !!r.b, hs: r.b ? r.p.map(() => 7) : null })) };
  const sim = new TrafficSim({ roads: TrafficSim.roadsFrom(net), groundAt: () => 0, count: 5, ...plan.traffic });
  sim.build();
  check(`${city}: every closed lane has an open one beside it`, sim.stats.shutSkipped === 0 && sim.stats.shut >= plan.traffic.closures.length, `${sim.stats.shut} lanes, ${plan.traffic.closures.length} closures`);
  const cell = 24, G = new Map(), P = {};
  for (const L of sim.lanes) { if (L.off || L.bridge) continue; for (let s = 0; s <= L.len; s += 2) { if (L.shut && s >= L.shut.s0 - 1 && s <= L.shut.s1 + 1) continue; sampleLane(L, s, P); const k = `${Math.floor(P.x / cell)},${Math.floor(P.z / cell)}`; let a = G.get(k); if (!a) G.set(k, (a = [])); a.push(P.x, P.z, L.id); } }
  const lane = (x, z, r) => { for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) { const a = G.get(`${Math.floor(x / cell) + i},${Math.floor(z / cell) + k}`) || []; for (let j = 0; j < a.length; j += 3) if ((a[j] - x) ** 2 + (a[j + 1] - z) ** 2 < r * r) return a[j + 2]; } return -1; };
  const bad = [];
  for (const s of S) { // its footprint against every open lane's middle: a car's half width, less the lane graph's own snap
    const rx = -s.uz, rz = s.ux, street = s.road !== undefined;
    for (let u = -0.5; u <= 0.501; u += Math.min(0.5, 2 / s.L)) for (let v = 0; v <= 1.001; v += 0.25) {
      const x = s.x + s.ux * s.L * u + rx * (street || s.kind === 'scaffold' ? -s.W * v : s.W * (v - 0.5)), z = s.z + s.uz * s.L * u + rz * (street || s.kind === 'scaffold' ? -s.W * v : s.W * (v - 0.5));
      const l = lane(x, z, 0.8);
      if (l >= 0) { bad.push(`${s.kind} #${s.id} on lane ${l} (${sim.lanes[l].conn ? 'junction' : sim.lanes[l].edge.name || 'road'})`); u = 1; break; }
    }
  }
  check(`${city}: no site on an open lane or a junction's path`, bad.length === 0, bad.slice(0, 4).join('; '));
  const off = S.filter((s) => Math.hypot(s.x, s.z) < 45 || !w.charted.has(s.x, s.z));
  check(`${city}: none on the start or off the map`, off.length === 0, off.length);
  const plots = S.filter((s) => s.kind === 'building');
  check(`${city}: each building site on its own claimed plot`, plots.every((s) => data.buildings[s.building]._lm === 'life' && pointInPoly(s.x, s.z, data.buildings[s.building].p)) && new Set(plots.map((s) => s.building)).size === plots.length, plots.length);
  { // none over half a metre into the building next door (its crane and slab would stand through a wall)
    const boxes = data.buildings.map((b) => (b && b.p ? ringBounds(b.p) : null)), into = [];
    for (const s of plots) { const hw = s.W / 2 - 0.5, hl = s.L / 2 - 0.5, r = Math.hypot(hw, hl), near = boxes.flatMap((q, j) => (q && j !== s.building && q.maxX > s.x - r && q.minX < s.x + r && q.maxZ > s.z - r && q.minZ < s.z + r ? [data.buildings[j]] : [])); out: for (let a = -hw; a <= hw + 1e-6; a += (2 * hw) / Math.ceil(2 * hw)) for (let b = -hl; b <= hl + 1e-6; b += (2 * hl) / Math.ceil(2 * hl)) { const x = s.x - s.uz * a + s.ux * b, z = s.z + s.ux * a + s.uz * b; if (near.some((b) => pointInPoly(x, z, b.p, b.hl))) { into.push(`${Math.round(s.x)},${Math.round(s.z)}`); break out; } } }
    check(`${city}: no building site stands in the building next door`, !into.length, into.slice(0, 4).join(' ; '));
  }
  let near = 0; for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) if (Math.hypot(S[i].x - S[j].x, S[i].z - S[j].z) < 12) near++;
  check(`${city}: no two sites in one place`, near === 0, near);
  const dead = sim.lanes.filter((L) => !L.conn && !L.off && !L.outs.length).length, open = new TrafficSim({ roads: TrafficSim.roadsFrom(net), groundAt: () => 0, count: 5 }); open.build();
  check(`${city}: the shut streets leave no lane without a way on`, dead <= open.lanes.filter((L) => !L.conn && !L.off && !L.outs.length).length && S.some((s) => s.shut), `${S.filter((s) => s.shut).length} shut`);
}

// ---------------------------------------------------------------- every scene on flat ground
if (!only) {
  const kit = await parseWorksKit(fs.readFileSync(new URL('../samples/public/works/kit.glb', import.meta.url)).buffer.slice(0));
  const sizes = { works: [46, 5.7], delivery: [17, 5.7], patch: [26, 2.3], van: [13, 2.3], breakdown: [14, 2.3], foodtrucks: [24, 2.3], film: [34, 2.3], hydrant: [9, 2.3], steam: [8, 2.3], scaffold: [22.5, 1.4], building: [32, 36], market: [8, 17], stage: [12, 15], pigeons: [9, 9], flags: [4, 13], race: [120, 11], parade: [130, 11] };
  check('a size for every kind of scene, a piece for every loose thing', Object.keys(SCENES).every((k) => sizes[k]) && Object.keys(LOOSE).every((k) => kit.pieces[k]));
  const a = 0.6, sites = Object.keys(SCENES).map((kind, id) => ({ id, kind, x: id * 200, z: 0, ux: Math.sin(a), uz: -Math.cos(a), L: sizes[kind][0], W: sizes[kind][1], lane: 3.3, hw: 5.5, h: 20, seed: 100 + id, shut: kind === 'race' || kind === 'parade' }));
  const physics = { addDynamicProvider() {}, removeDynamicProvider() {}, queryStatic: () => [], getGroundHeight: () => 0, groundHeight: () => 0, queryColliders: (x, z, r, out) => out };
  const life = new StreetLife({ world: { getGroundHeight: () => 0, isLand: () => true }, physics, plan: { sites }, kit, reach: 300 }), cam = new THREE.Vector3(0, 2, 0), P = new THREE.Vector3();
  for (const s of sites) {
    cam.set(s.x, 2, s.z + 10);
    let err = ''; try { for (let i = 0; i < 90; i++) { life.update(1 / 30, cam, 0.3, 1, { position: cam, speed: 8 }); life.step(1 / 30); } } catch (e) { err = String(e.stack).split('\n').slice(0, 3).join(' '); }
    const A = life.live.get(s.id), c = life.counts();
    const out = [], lx = (x, z) => (x - s.x) * -s.uz + (z - s.z) * s.ux, lz = (x, z) => -((x - s.x) * s.ux + (z - s.z) * s.uz); // the site's frame
    const street = !['building', 'market', 'stage', 'pigeons', 'flags', 'scaffold', 'race', 'parade'].includes(s.kind);
    if (A && street) { // nothing further into the road than the site's width
      for (const b of A.loose ? A.loose.bodies : []) if (lx(b.start[0], b.start[2]) < -s.W - 0.15 || Math.abs(lz(b.start[0], b.start[2])) > s.L / 2 + 0.4) out.push(b.type);
      for (const p of A.people) if (lx(p.x, p.z) < -s.W + 0.2 || !Number.isFinite(p.y)) out.push(`${p.kind} ${p.pose}`);
      for (const b of A.boxes) { P.set((b.minX + b.maxX) / 2, 0, (b.minZ + b.maxZ) / 2); if (lx(P.x, P.z) < -s.W - 0.1) out.push('box'); }
    }
    check(`scene ${s.kind}: built, runs, keeps to its ground`, !!A && !err && A.handles.length > 0 && out.length === 0, err || out.join(', ') || `${A.handles.length} pieces, ${A.people.length} people, ${A.loose ? A.loose.bodies.length : 0} loose, ${Math.round(c.tris / 1000)} k triangles near`);
  }
  cam.set(1e5, 2, 0); life.update(0.5, cam);
  check('all taken down once far away', life.live.size === 0 && life.batch.items.size === 0 && life.people().length === 0, `${life.batch.items.size} left`);
}
console.log(failures ? `\n${failures} failed` : '\nall passed');
process.exit(failures ? 1 : 0);
