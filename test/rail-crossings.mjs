// Rail crossings against the world standard (docs/WORLD_STANDARD.md rule 2.1d) over the baked cities with tracks, built
// headless by MapWorld as the demos build them. Run: node --import ./test/helpers/dom-shim.mjs test/rail-crossings.mjs.
// Judged in a city whose tracks ride decks (roads.rail: Atlanta, Chicago); the others' findings are printed (SEEN). Fails when
//   - a gap: a stretch of a mapped track that is not drawn and no portal holds (a bridge piece left out), listed with
//     its length and what it would cross (a road, the cutting, water),
//   - a track on the ground where the map puts it over a road (a bridge `b`, a track above the ground `ly`, a road
//     under something `u`),
//   - a deck lower than its clear height (BRIDGE.clear) and its depth (RAIL.depth) over a road, water or a lower track,
//     or under the street's level over a cutting,
//   - a road's deck and a raised track cross without the upper one clearing the lower,
//   - a deck's collider (a low wall, a girder, a slab, a pier) over a carriageway lower than its clear height.
// Prints the crossings by kind, the portals and the spans over 2 RAIL.pier with no ground for a pier. A pier or portal
// in a carriageway or a driving line: test/world-bridges.mjs (it builds the tracks' decks too).
import * as THREE from 'three';
import { MapWorld } from '@vibe/engine/world';
import { SegmentHash } from '../src/physics/spatial.js';
import { BRIDGE, RAIL } from '../src/world/standard.js';
import { prep, samplePolyline, subdivide, deckDepth } from '../src/world/RoadNetwork.js';
import { railDepth } from '../src/world/RailDecks.js';
import { pastEnd } from '../src/world/Cutting.js';
import { prepareAtlanta, ATL_ROADS } from '../samples/atlanta-drive/dress.js';
import { CHI_ROADS } from '../samples/chicago-drive/dress.js';
import { mapCities } from './helpers/cities.mjs';
import { lerp } from '../src/core/mathDet.js';

let failures = 0, judged = true;
const check = (name, n, detail = '') => { if (n && judged) failures++; console.error(`${n ? (judged ? 'FAIL' : 'SEEN') : 'PASS'}  ${name.padEnd(58)} ${String(n).padStart(4)}${detail ? `  ${detail}` : ''}`); };
const show = (l) => (l.length ? l.slice(0, 6).join('; ') + (l.length > 6 ? ` (+${l.length - 6})` : '') : '');
const inside = ([x, z], r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const CITIES = { atlanta: [prepareAtlanta, { cut: ATL_ROADS.cut, rail: ATL_ROADS.rail }], nyc: [null, { bridgeRules: true }], chicago: [null, { bridgeRules: CHI_ROADS.bridgeRules, cut: CHI_ROADS.cut, bascule: CHI_ROADS.bascule, rail: CHI_ROADS.rail }], miami: [null, { bridgeRules: true }] };
const UP = 0.5, TOL = 0.15; // a track this far over the ground is raised; heights judged to this (m)
for (const k of ['info', 'log']) console[k] = () => {};
const out = console.error;

for (let { city, map } of mapCities(Object.keys(CITIES))) {
  const [prepare, roads] = CITIES[city] || [null, { bridgeRules: true }];
  judged = !!roads.rail;
  const name = (R) => R.r.n || R.st.cls;
  if (!(map.rail || []).some((r) => r && !r.e && Array.isArray(r.p) && r.p.length > 1)) { check(`${city}: rail gaps (no tracks on this map)`, 0); continue; }
  if (prepare) map = prepare(map) || map;
  const world = new MapWorld({ scene: new THREE.Scene(), renderer: null, terrain: false, data: { map, farlandUrl: false }, traffic: false, streaming: false, physics: false, roads });
  await world.load(() => {});
  const net = world.net, o = world.offset, plan = net.railPlan, cut = net.surface && net.surface.cut;
  const at = (p) => `${Math.round(p[0] + o.x)},${Math.round(p[1] + o.z)}`;
  // the tracks as drawn (not the street's), their centre lines in a hash with their bed's top
  const drawn = net.railDrawn.filter((d) => !d.r.e), H = new SegmentHash(16);
  for (const d of drawn) {
    d.T = d.T || d.pts.map((p) => net.gh(p[0], p[1])); d.pp = d.pp || prep(d.pts); d.D = railDepth(d.r);
    for (let i = 0; i + 1 < d.pts.length; i++) H.add({ ax: d.pts[i][0], az: d.pts[i][1], bx: d.pts[i + 1][0], bz: d.pts[i + 1][1], ha: d.T[i], hb: d.T[i + 1], hw: 0.5, d });
  }
  const roadsAt = (x, z, fn) => net.segHash.forEachNear(x, z, 0, (sg, t) => { if (pastEnd(sg, x, z) <= 0.5) fn(sg, lerp(sg.ha, sg.hb, t)); });
  const sunk = (x, z) => !!cut && net.gh(x, z) < net.top(x, z) - UP;

  // gaps: a mapped track's stretch with no drawn track of its own within 1.5 m and no portal over it
  const boxes = ((plan && plan.portals) || []).map((q) => q.box), gaps = [];
  for (const r of net.railIn) {
    if (!r || r.e || !Array.isArray(r.p) || r.p.length < 2) continue;
    const pts = subdivide(r.p.filter((p) => p && isFinite(p[0]) && isFinite(p[1])), 2).pts, s = prep(pts).s;
    let run = null;
    const close = (k) => {
      const len = s[k] - s[run], what = new Set();
      for (let j = run; j <= k; j++) { const [x, z] = pts[j]; roadsAt(x, z, (sg) => what.add(name(sg.road))); if (net.isWater(x, z)) what.add('water'); if (sunk(x, z)) what.add('the cutting'); }
      if (len >= 2) gaps.push(`${r.k}${r.b ? ' bridge' : ''} ${len.toFixed(0)} m at ${at(pts[(run + k) >> 1])} over ${[...what].join(', ') || 'nothing mapped'}`);
      run = null;
    };
    pts.forEach((p, j) => {
      let held = boxes.some((b) => inside(p, b));
      if (!held) H.forEachNear(p[0], p[1], 1, (sg) => { if (sg.d.r === r) held = true; });
      if (!held && run === null) run = j;
      if (held && run !== null) close(j - 1);
    });
    if (run !== null) close(pts.length - 1);
  }

  // along each drawn track a metre at a time: the roads, the cutting, water and the tracks under it, and the road decks over or under it
  const bad = { ground: [], low: [], cut: [], water: [], track: [], deck: [] }, n = { road: 0, level: 0, cut: 0, water: 0, track: 0, deck: 0 };
  let raised = 0, total = 0;
  for (const d of drawn) {
    const { r, pts, pp, T, D } = d, over = !!r.b || (r.ly || 0) > 0, xs = new Map(), lower = new Map(), decks = new Map();
    let inCut = null, inWater = null;
    for (let s = 0; s <= pp.L; s += 1) {
      const [x, z, , , k, t] = samplePolyline(pts, pp, s), y = lerp(T[k], T[k + 1], t), g = net.gh(x, z), up = y - g > UP, P = [x, z];
      total++; if (up) raised++;
      roadsAt(x, z, (sg, h) => {
        const need = h + (sg.road.st.base === 'service' ? BRIDGE.clear.service : BRIDGE.clear.road) + D, c = xs.get(sg.road) || { up: false, gap: Infinity };
        c.up ||= up; c.under = over || !!(sg.road.src || sg.road.r).u;
        if (y - need < c.gap) Object.assign(c, { gap: y - need, P, y, need });
        xs.set(sg.road, c);
      });
      if (sunk(x, z)) { if (!inCut) { n.cut++; inCut = { worst: Infinity }; } const m = y - net.top(x, z); if (m < inCut.worst) Object.assign(inCut, { worst: m, P, y, top: net.top(x, z) }); }
      else if (inCut) { if (inCut.worst < -TOL) bad.cut.push(`${r.k} at ${at(inCut.P)}: ${inCut.y.toFixed(1)} m, the street ${inCut.top.toFixed(1)}`); inCut = null; }
      if (net.isWater(x, z)) { if (!inWater) { n.water++; inWater = { worst: Infinity }; } const m = y - D - g - BRIDGE.clear.road; if (m < inWater.worst) Object.assign(inWater, { worst: m, P, y }); }
      else if (inWater) { if (inWater.worst < -TOL) bad.water.push(`${r.k} at ${at(inWater.P)}: underside ${(inWater.y - D).toFixed(1)} m, needs ${(inWater.y - D - inWater.worst).toFixed(1)}`); inWater = null; }
      H.forEachNear(x, z, 0, (sg, u) => { // a lower track: its rails and BRIDGE.clear.rail under the deck
        if (sg.d.r === r) return;
        const yl = lerp(sg.ha, sg.hb, u), m = y - D - yl - 0.27 - BRIDGE.clear.rail;
        if (y - yl > UP && m < (lower.get(sg.d) || { m: Infinity }).m) lower.set(sg.d, { m, P, y, yl });
      });
      if (up) net.deckHash.forEachNear(x, z, 0, (sg, u) => { // a road's deck: the upper one clears the lower
        const h = lerp(sg.ha, sg.hb, u), m = h > y ? h - deckDepth(sg.road) - y - 0.05 - BRIDGE.clear.rail : y - D - h - BRIDGE.clear.road;
        if (m < (decks.get(sg.road) || { m: Infinity }).m) decks.set(sg.road, { m, P, y, h });
      });
    }
    if (inCut && inCut.worst < -TOL) bad.cut.push(`${r.k} at ${at(inCut.P)}: ${inCut.y.toFixed(1)} m, the street ${inCut.top.toFixed(1)}`);
    for (const [R, c] of xs) {
      if (!c.up) { if (c.under) bad.ground.push(`${r.k} under ${name(R)} at ${at(c.P)} (needs ${c.need.toFixed(1)} m)`); else n.level++; continue; }
      n.road++;
      if (c.gap < -TOL) bad.low.push(`${r.k} over ${name(R)} at ${at(c.P)}: ${c.y.toFixed(1)} m, needs ${c.need.toFixed(1)}`);
    }
    for (const c of lower.values()) { n.track++; if (c.m < -TOL) bad.track.push(`${r.k} at ${at(c.P)}: ${c.y.toFixed(1)} m over a track at ${c.yl.toFixed(1)}, short ${(-c.m).toFixed(1)}`); }
    for (const [R, c] of decks) { n.deck++; if (c.m < -TOL) bad.deck.push(`${r.k} at ${c.y.toFixed(1)} m and ${name(R)}'s deck at ${c.h.toFixed(1)} at ${at(c.P)}, short ${(-c.m).toFixed(1)}`); }
  }
  // the decks' colliders (plan.boxes: walls, girders, slabs, piers) over a carriageway: none lower than its clear height
  const clash = new Map();
  for (const b of (plan && plan.boxes) || []) {
    const nx = Math.ceil((b[2] - b[0]) / 0.5), nz = Math.ceil((b[5] - b[4]) / 0.5);
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
      const x = lerp(b[0], b[2], i / (nx || 1)), z = lerp(b[4], b[5], j / (nz || 1));
      const f = (sg, t) => { const h = lerp(sg.ha, sg.hb, t), c = sg.road.st.base === 'service' ? BRIDGE.clear.service : BRIDGE.clear.road; if (!clash.has(sg.road) && pastEnd(sg, x, z) <= 0 && b[3] > h + 0.1 && b[1] < h + c - TOL) clash.set(sg.road, `${name(sg.road)} at ${at([x, z])} (${(b[1] - h).toFixed(1)} m over it)`); };
      net.segHash.forEachNear(x, z, 0, f); net.deckHash.forEachNear(x, z, 0, f);
    }
  }
  bad.over = [...clash.values()];

  check(`${city}: rail gaps (a track's stretch not drawn)`, gaps.length, show(gaps));
  check(`${city}: tracks on the ground where the map puts them over`, bad.ground.length, show(bad.ground));
  check(`${city}: rail decks lower than clear height over a road`, bad.low.length, show(bad.low));
  check(`${city}: tracks under the street's level over a cutting`, bad.cut.length, show(bad.cut));
  check(`${city}: rail decks too low over water`, bad.water.length, show(bad.water));
  check(`${city}: rail decks too low over a track`, bad.track.length, show(bad.track));
  check(`${city}: road decks and raised tracks not clear of each other`, bad.deck.length, show(bad.deck));
  check(`${city}: rail deck colliders over a carriageway under its clear height`, bad.over.length, show(bad.over));
  out(`      ${city}: on decks over ${n.road} roads, ${n.cut} cuttings, ${n.water} waters, ${n.track} tracks; crossing ${n.deck} road decks; ${n.level} level crossings; raised ${(raised / 1000).toFixed(1)} of ${(total / 1000).toFixed(1)} km`);
  if (plan) out(`      ${city}: ${plan.portals.length} portals (${plan.portals.map((q) => `${at([(q.box[0][0] + q.box[2][0]) / 2, (q.box[0][1] + q.box[2][1]) / 2])} x${q.tracks}`).join(', ')}); spans over ${2 * RAIL.pier} m with no ground for a pier: ${plan.long.map((q) => `${q.r.k} at ${at(q.at)} ${q.len} m`).join('; ') || 'none'}`);
}
console.error(failures ? `\n${failures} rail check(s) FAILED` : '\nAll rail checks passed.');
process.exit(failures ? 1 : 0);
