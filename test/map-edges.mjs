// The edge of a map with an outline (world/Edges.js) on test/fixtures/map-outline.json (an L; eight road ends on its
// outline): every drivable end closed on the wall's line with a collider, the fence everywhere else along it, designed
// ends (a barrier mid-street, a real end, a road running on), the traffic cut before every closure, the carriageways
// drawn on past the outline, the land past it outside the chart (houses in rows on the streets, shops along the main
// roads, clumps near the outline); a work zone into an exit on road-merges.json given an outline; and a box map left alone.
// Run: node --import ./test/helpers/dom-shim.mjs test/map-edges.mjs
import fs from 'node:fs';
import * as THREE from 'three';
import { MapWorld, TrafficSim } from '../src/world/index.js';

let failures = 0;
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail !== '' ? `  (${detail})` : ''}`); };
const fixture = () => JSON.parse(fs.readFileSync(new URL('./fixtures/map-outline.json', import.meta.url), 'utf8'));
const build = async (map, edges) => {
  const log = console.log;
  for (const k of ['info', 'log']) console[k] = () => {};
  const w = new MapWorld({ scene: new THREE.Scene(), renderer: null, terrain: false, data: { map, farlandUrl: false }, traffic: false, streaming: false, physics: false, spawn: { at: { x: -420, z: -446 } }, edges });
  await w.load(() => {});
  console.log = log;
  return w;
};

// designed (bake frame): a barrier on Cross Street 350 m in, the residential street's end at the notch is a real end,
// the other residential street runs on 400 m
const designed = [{ at: [-450, 300], type: 'barrier' }, { at: [-100, 450], type: 'none' }, { at: [450, -100], type: 'run', len: 400 }];
const w = await build(fixture(), { designed });
const E = w.edges, C = w.charted, o = w.offset, I = 6;
const at = (x, z) => [x - o.x, z - o.z]; // bake -> world
const rule = E.closures.filter((c) => c.by === 'rule'), des = E.closures.filter((c) => c.by === 'designed');
console.log(`fixture: ${E.closures.length} closures, ${E.pieces.length} pieces (${E.counts.fenceM.toFixed(0)} m fence, ${E.counts.barrierM.toFixed(0)} m barrier), ${E.runs.length} runs, ${E.plant.length} trees, ${E.houses.length} houses, ${E.shops.length} shops, ${E.clumps.length} clumps`);

// ---- the rule: six ends closed (both of Long Avenue, both of Cross Street, the two residential streets' far ends)
check('rule: a closure at each drivable end but the real end and the run (6), on the wall line', rule.length === 6 && rule.every((c) => C.has(c.x, c.z) && Math.abs(C.edge(c.x, c.z) - I - 0.35) < 0.6), rule.map((c) => `${c.road} ${C.edge(c.x, c.z).toFixed(2)}`).join(', '));
const pieceAt = (x, z) => E.pieces.filter((p) => { const dx = p.x1 - p.x0, dz = p.z1 - p.z0, L2 = dx * dx + dz * dz, t = Math.max(0, Math.min(1, ((x - p.x0) * dx + (z - p.z0) * dz) / L2)); return Math.hypot(p.x0 + dx * t - x, p.z0 + dz * t - z) < 0.5; });
const across = rule.every((c) => { const rx = -c.dz, rz = c.dx, w2 = c.e.st.hw; return [-w2 + 0.3, 0, w2 - 0.3].every((u) => pieceAt(c.x + rx * u + c.dx * 0.35, c.z + rz * u + c.dz * 0.35).some((p) => p.k === 'works')); });
check('rule: road-works barriers across the whole carriageway of each', across);
// colliders: the barriers' boxes (kind 6) across each closed road
const boxes = w.colliders.boxes.filter((b) => b.kind === 6);
const blocked = rule.every((c) => { const x = c.x - c.dx * 0.1, z = c.z - c.dz * 0.1; return boxes.some((b) => x > b.minX - 0.2 && x < b.maxX + 0.2 && z > b.minZ - 0.2 && z < b.maxZ + 0.2); });
check('rule: a collider in front of the wall where each closed road meets it', blocked, `${boxes.length} barrier boxes`);
// signs: one per closure, on the barrier, facing in
check('rule: a ROAD CLOSED sign at each, facing the chart', E.signs.filter((s) => s.face === 'closed').length === rule.length + des.length && E.signs.every((s) => C.has(s.x + s.fx * 20, s.z + s.fz * 20)));

// ---- the fence: the rest of the wall's line, no gap, nothing on the run's carriageway
let gaps = 0, n = 0, far = 0;
const runEnd = at(450, -100), runWall = at(450, -100 - I);
for (const { pts } of C.inset(I)) for (let i = 0; i < pts.length; i++) {
  const a = pts[i], b = pts[(i + 1) % pts.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  for (let s = 1; s < L - 1; s += 1) { n++; const x = a[0] + ((b[0] - a[0]) * s) / L, z = a[1] + ((b[1] - a[1]) * s) / L; if (!pieceAt(x, z).length) { gaps++; if (Math.hypot(x - runWall[0], z - runWall[1]) > 5) far++; } }
}
check('the wall line: a piece on every metre but the run\'s carriageway (fence or barrier)', gaps > 0 && !far, `${gaps} of ${n} m open, ${far} away from the run`);
check('the real end: a fence across it, no closure', pieceAt(...at(-100 - I, 450)).some((p) => p.k === 'fence') && !E.closures.some((c) => Math.hypot(c.x - at(-100, 450)[0], c.z - at(-100, 450)[1]) < 30));

// ---- designed: the barrier mid-street, across it, the traffic kept on the chart's side
const d = des[0];
check('designed: a barrier line across Cross Street at the point given', des.length === 1 && Math.hypot(d.x - at(-450, 300)[0], d.z - at(-450, 300)[1]) < 1 && pieceAt(d.x, d.z).some((p) => p.k === 'works'), des.map((c) => c.road).join());

// ---- traffic: cut before every closure, none past one; the run's traffic carried on
const roads = TrafficSim.roadsFrom(w.net), res = roads.find((r) => r.pts.some((p) => Math.hypot(p[0] - runEnd[0], p[1] - runEnd[1] + 300) < 20));
const past = roads.filter((r) => r !== res).flatMap((r) => r.pts).filter((p) => !C.has(p[0], p[1]) || C.edge(p[0], p[1]) < I + 2);
check('traffic: no traffic line reaches the wall but the run\'s (closed roads and the real end turn round before it)', past.length === 0, `${past.length} points`);
const crossN = roads.find((r) => r.name === 'Cross Street' && r.pts.some((p) => p[1] > at(0, 300)[1] + 5));
check('traffic: Cross Street ends at the designed barrier (the stretch past it out of traffic)', !crossN || Math.max(...crossN.pts.map((p) => p[1])) <= at(0, 300)[1] + 0.5, crossN ? Math.max(...crossN.pts.map((p) => p[1])).toFixed(1) : 'cut');
check('traffic: the run\'s traffic drives on 400 m past the outline', !!res && res.pts.some((p) => !C.has(p[0], p[1]) && C.edge(p[0], p[1]) > 390), res ? `${res.pts.length} points` : 'none');

// ---- the carriageways drawn on: from each closed end and the run, all outside the chart
const runOf = (x, z) => E.runs.find((r) => r.pts.some((p) => Math.hypot(p[0] - x, p[1] - z) < 1));
check('runs: the six closed ends drawn on (the primary 200 m, the secondary 140, the streets 60), the run 400 m, outside the chart', E.runs.length === 7 && E.runs.every((r) => r.pts.every((p) => !C.has(p[0], p[1]) || C.edge(p[0], p[1]) < 0.5)) && Math.abs(E.counts.runM - (2 * 200 + 2 * 140 + 2 * 60 + 400)) < 1 && !!runOf(...runEnd), `${E.runs.length} runs, ${E.counts.runM} m`);

// ---- the land past the outline
const out = (x, z, d0) => !C.has(x, z) && C.edge(x, z) >= d0;
const offRuns = (x, z, r) => E.runs.every((q) => q.pts.every((p) => Math.hypot(p[0] - x, p[1] - z) > r));
check('land: the tree line 9 to 44 m out, houses 30 m and shops and clumps 18 m out or more, none on a run', E.plant.length > 300 && E.plant.every(([x, z]) => out(x, z, 9) && C.edge(x, z) < 44 && offRuns(x, z, 5)) && E.houses.length > 500 && E.houses.every(([x, z]) => out(x, z, 30) && offRuns(x, z, 10)) && E.shops.length > 4 && E.shops.every(([x, z]) => out(x, z, 18) && offRuns(x, z, 12)) && E.clumps.length > 100 && E.clumps.every(([x, z]) => out(x, z, 18)), `${E.plant.length} trees, ${E.houses.length} houses, ${E.shops.length} shops, ${E.clumps.length} clumps`);
// rows: each house on a run's row (facing it) or on one of the two rows of its grid block (16 m in from a street)
const G = E.grid, onRun = (x, z) => E.runs.some((r) => r.pts.some((p) => Math.hypot(p[0] - x, p[1] - z) < r.hw + 26));
const onRow = ([x, z, , , yaw]) => {
  const q = x >= G.cx ? (z >= G.cz ? 0 : 1) : (z >= G.cz ? 3 : 2), a = G.angles[q], c = (-(x - G.cx) * Math.sin(a) + (z - G.cz) * Math.cos(a)) / G.BH;
  return Math.abs(Math.abs(c - Math.round(c)) * G.BH - (G.BH / 2 - 16)) < 0.6 && Math.abs(Math.sin(yaw + a)) < 0.06;
};
const offRow = E.houses.filter((h) => !onRow(h) && !onRun(h[0], h[1]));
check('land: houses in rows, along the runs or along their grid block\'s long sides, the ridge along the street', offRow.length === 0, `${offRow.length} of ${E.houses.length} off`);
check('land: shops (and their car parks) only along the main roads\' runs', E.shops.every(([x, z]) => E.runs.some((r) => /trunk|primary|secondary/.test(r.base) && r.pts.some((p) => Math.hypot(p[0] - x, p[1] - z) < r.hw + 45))) && E.lots.length === E.shops.length);
check('land: the tree line joins the world\'s trees past their cap', w.props.counts.trees >= E.plant.length);

// ---- a work zone (taper) on test/fixtures/road-merges.json given an outline: a freeway north (-z) with an exit at z -100
const fwy = JSON.parse(fs.readFileSync(new URL('./fixtures/road-merges.json', import.meta.url), 'utf8'));
Object.assign(fwy, { v: 2, charted: [[[-700, -1000], [700, -1000], [700, 1000], [-700, 1000]]], bounds: { minX: -700, maxX: 700, minZ: -1000, maxZ: 1000 } });
const wt = await build(fwy, { designed: [{ at: [0, -100], type: 'taper', from: 300 }] }), T = wt.edges, ot = wt.offset;
const main = wt.net.list.find((e) => e.st.base === 'motorway' && Math.abs(e.pts[e.pts.length - 1][1] - (-100 - ot.z)) < 1 && !e.st.link);
const exit = wt.net.list.find((e) => e.st.link && Math.abs(e.pts[0][1] - (-100 - ot.z)) < 5);
const lat = (p) => p.x - (0 - ot.x); // east of the freeway's centre line (it runs along x = 0)
const zone = T.spots.filter((p) => p.z > -100 - ot.z - 1), line = T.spots.filter((p) => p.z < -100 - ot.z - 1);
const hwN = main.edge ? main.edge(main.pp.L - 300, -1) : main.st.hw;
check('taper: drums from the far (west) edge 300 m back to the main line\'s east edge at the gore', zone.length >= 20 && Math.abs(lat(zone[0]) + hwN - 0.6) < 0.6 && Math.abs(zone[0].z - (200 - ot.z)) < 2 && lat(zone[zone.length - 1]) > 2 && Math.abs(zone[zone.length - 1].z - (-100 - ot.z)) < 1, zone.length && `${zone.length} drums, ${lat(zone[0]).toFixed(1)} -> ${lat(zone[zone.length - 1]).toFixed(1)} m`);
const onRamp = (p) => { const q = exit.pts; for (let i = 0; i + 1 < q.length; i++) { const dx = q[i + 1][0] - q[i][0], dz = q[i + 1][1] - q[i][1], L2 = dx * dx + dz * dz, t = Math.max(0, Math.min(1, ((p.x - q[i][0]) * dx + (p.z - q[i][1]) * dz) / L2)); if (Math.hypot(q[i][0] + dx * t - p.x, q[i][1] + dz * t - p.z) < exit.st.hw) return true; } return false; };
check('taper: a line of drums across the main line 30 m past the gore, none on the exit', line.length >= 4 && line.every((p) => Math.abs(p.z - (-130 - ot.z)) < 1) && !line.some(onRamp), `${line.length} across`);
check('the rule on roads that run on past the outline: the freeway closed at both its ends, on the wall\'s line', T.closures.filter((c) => c.by === 'rule' && c.road === 'Test Freeway').length === 2);
const arrows = T.signs.filter((g) => /^arrow/.test(g.face)), exits = T.signs.filter((g) => g.face === 'exit');
check('taper: arrow boards where it starts and halfway, ALL TRAFFIC MUST EXIT on both shoulders 40 and 220 m before it', arrows.length === 2 && arrows.some((g) => Math.abs(g.z - (212 - ot.z)) < 1) && arrows.some((g) => Math.abs(g.z - (50 - ot.z)) < 1) && exits.length === 4 && [240, 420].every((z) => exits.filter((g) => Math.abs(g.z - (z - ot.z)) < 1).map((g) => Math.sign(lat(g))).sort().join() === '-1,1'), `${arrows.length} arrow boards, exits at ${exits.map((g) => `${(g.z + ot.z).toFixed(0)}/${lat(g).toFixed(1)}`).join(' ')}`);
const tr = TrafficSim.roadsFrom(wt.net), onMain = tr.filter((r) => r.st.base === 'motorway' && !r.st.link);
check('taper: no traffic on the main line past the gore, the exit and the way to the gore kept', !onMain.some((r) => r.pts.some((p) => p[1] < -100 - ot.z - 1 && Math.abs(lat({ x: p[0] })) < 12)) && tr.some((r) => r.st.link && r.pts.some((p) => p[1] < -150 - ot.z)) && onMain.some((r) => r.pts.some((p) => p[1] > 0 - ot.z)));

// ---- a box map: no edge
const v1 = fixture(); delete v1.charted;
const w1 = await build(v1, { designed });
check('a box map (no outline): no edge built', w1.edges === null && !TrafficSim.roadsFrom(w1.net).some((r) => r.pts.length < 2));

if (failures) { process.stdout.write(`${failures} failed\n`); process.exit(1); }
