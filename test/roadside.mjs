// The freeway kit (world/Roadside.js) on the baked cities: it places pieces where the cities have freeways, nothing of
// it stands in a carriageway (a ground road's paved width, a deck), no barrier or rail is on a deck, the pieces it
// draws exist at every level, the gore barrels are spots, and colliders follow the runs. Run with the canvas shim:
// node --import ./test/helpers/dom-shim.mjs test/roadside.mjs
import fs from 'node:fs';
import * as THREE from 'three';
import { MapWorld, parseRoadsideKit } from '@vibe/engine/world';
import { profileAt } from '../src/world/RoadMerges.js';
import { pointInRing } from '../src/world/geom.js';
import { ATL_ROADS } from '../samples/atlanta-drive/dress.js';
import { CHI_ROADS } from '../samples/chicago-drive/dress.js';
import { mapCities } from './helpers/cities.mjs';

/** How far (x, z) is inside road R's paved width (its centre line, lane frame shift and extra lanes; <= 0 outside). */
function inside(R, x, z) {
  let best = Infinity, s = 0, lat = 0, end = false;
  for (let i = 0; i + 1 < R.pts.length; i++) {
    const [ax, az] = R.pts[i], [bx, bz] = R.pts[i + 1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-9;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / L2)), px = ax + dx * t, pz = az + dz * t, d = Math.hypot(x - px, z - pz);
    if (d < best) { best = d; s = R.pp0.s[i] + t * Math.sqrt(L2); lat = ((x - ax) * -dz + (z - az) * dx) / Math.sqrt(L2); end = (i === 0 && t === 0) || (i === R.pts.length - 2 && t === 1); }
  }
  if (end) return 0; // past the end of the drawn ribbon (the physics caps it round)
  const [f, eL, eR] = R.prof ? profileAt(R, s) : [0, 0, 0];
  return lat >= 0 ? f + R.st.hw + eR - lat : R.st.hw + eL - f + lat;
}

let failures = 0;
const check = (name, ok, got = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${got !== '' ? `  (${got})` : ''}`); };
const file = (p) => { const b = fs.readFileSync(new URL(`../samples/public/${p}`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const kit = await parseRoadsideKit({ hero: file('roadside/kit-hero.glb'), mid: file('roadside/kit.glb') });
const PIECES = ['median-barrier', 'median-barrier-taper', 'guardrail', 'guardrail-terminal', 'gantry-tower', 'gantry-truss', 'gantry-panel-large', 'gantry-cantilever', 'light-single', 'light-twin', 'sign-rect', 'sign-diamond', 'sign-gore', 'impact-barrel', 'delineator'];
check('every placed piece has a near and a mid level', PIECES.every((p) => kit.pieces[p] && kit.pieces[p].geo[0] && kit.pieces[p].geo[1]), PIECES.filter((p) => !(kit.pieces[p] && kit.pieces[p].geo[1])).join(' '));
check('every sign has a face plate', ['sign-rect', 'sign-diamond', 'sign-gore', 'gantry-panel-large'].every((p) => kit.pieces[p].face));

const log = console.log;
for (const k of ['info', 'warn']) console[k] = () => {};
const MIN = { atlanta: { gantries: 4, railM: 7500, barrierM: 1000, lights: 120, barrels: 30 }, chicago: { gantries: 2, railM: 3000, barrierM: 1000, lights: 60, barrels: 10 } };
for (const { city, map } of mapCities(['atlanta', 'chicago', 'miami'])) { // one with --city= [--map=]
  console.log = () => {};
  const world = new MapWorld({ scene: new THREE.Scene(), renderer: null, data: { map }, terrain: false, traffic: false, streaming: false, physics: false, filler: false, roadside: { kit }, roads: city === 'atlanta' ? { cut: ATL_ROADS.cut, rail: ATL_ROADS.rail } : city === 'chicago' ? { bridgeRules: CHI_ROADS.bridgeRules, bascule: CHI_ROADS.bascule, rail: CHI_ROADS.rail } : { bridgeRules: true } }); // as the games build them (Atlanta: cuttings, rule 2.1c, and the tracks' decks, 2.1d; Chicago and Miami: the bridge rules, Chicago's movable river bridges and its tracks' decks)
  await world.load(() => {});
  console.log = log;
  const R = world.roadside, c = R.counts, net = world.net;
  log(`-- ${city}: ${JSON.stringify(c)}`);
  for (const [k, v] of Object.entries(MIN[city] || { railM: 100, lights: 10 })) check(`${city}: ${k} >= ${v}`, (k === 'gantries' ? c.gantries + c.cantilevers : c[k]) >= v, k === 'gantries' ? c.gantries + c.cantilevers : c[k]);
  // nothing stands in a carriageway: a piece's origin is outside every ground road's ribbon and every deck's (a
  // piece on a deck stands on its barrier, outside the paved width; a gantry panel hangs over the road: skipped)
  let inRoad = 0, onDeck = 0, deckAt = ''; const bad = [];
  for (const it of R.plan.items) {
    if (/^gantry-(panel|truss)/.test(it.p)) continue;
    let deep = 0, road = null;
    const up = it.y - net.gh(it.x, it.z) > 3; // on a deck: the ground roads under it do not count
    if (!up) net.segHash.forEachNear(it.x, it.z, 0, (sg) => { if (sg.zone || !sg.road) return; const d = inside(sg.road, it.x, it.z); if (d > deep) { deep = d; road = sg.road; } });
    // (a gantry tower stands at a deck's edge, a gore sign in its gore)
    // on a deck the kit's lights and signs stand on its barrier, the last 0.35 m of the paved width
    if (!/^(sign-gore|gantry-tower)/.test(it.p)) net.deckHash.forEachNear(it.x, it.z, 0, (sg) => { if (Math.abs(sg.ha - it.y) < 3) { const d = inside(sg.road, it.x, it.z) - (/^(light|sign)/.test(it.p) ? 0.35 : 0); if (d > deep) { deep = d; road = sg.road; } } });
    if (deep > 0.05) { inRoad++; if (bad.length < 4) bad.push(`${it.p} at ${it.x.toFixed(1)},${it.z.toFixed(1)} ${deep.toFixed(2)} m into ${road.st.cls} ${road.r.n || ''}`); }
    // on a deck: within 1 m of a deck's height where it stands more than 0.5 m over the ground (not its ramp-up end)
    if (/^(guardrail|median)/.test(it.p)) net.deckHash.forEachNear(it.x, it.z, 1, (sg, t) => { const h = sg.ha + (sg.hb - sg.ha) * t; if (Math.abs(h - it.y) < 1 && h - net.gh(it.x, it.z) > 0.5) { onDeck++; deckAt = `${it.p} at ${it.x.toFixed(1)},${it.z.toFixed(1)}, ${(h - net.gh(it.x, it.z)).toFixed(2)} m up`; } });
  }
  check(`${city}: no piece stands in a carriageway`, inRoad === 0, `${inRoad} ${bad.join('; ')}`);
  const under = R.plan.items.filter((it) => /^gantry/.test(it.p) && world.raised.some((b) => pointInRing(it.x, it.z, b.ring)));
  check(`${city}: no gantry under a building that spans the road`, under.length === 0, under.map((it) => `${it.p} at ${it.x.toFixed(0)},${it.z.toFixed(0)}`).join('; '));
  check(`${city}: no barrier or rail on a deck`, onDeck === 0, `${onDeck} ${deckAt}`);
  // A single box enclosing both feet cuts across a lane on a diagonal span.
  const towers = R.plan.items.filter(it => it.p === 'gantry-tower');
  const feet = R.plan.boxes.filter(b => b[6] === 3);
  const half = kit.pieces['gantry-tower'].meta.truss_depth / 2;
  const fits = towers.every(t => [-half, half].every(d => {
    const x = t.x + Math.sin(t.yaw) * d, z = t.z + Math.cos(t.yaw) * d;
    return feet.some(([x0, y0, x1, y1, z0, z1]) => y0 <= t.y && y1 > t.y + 7 &&
      Math.hypot((x0 + x1) / 2 - x, (z0 + z1) / 2 - z) < 0.001 &&
      Math.abs(x1 - x0 - 0.76) < 0.001 && Math.abs(z1 - z0 - 0.76) < 0.001);
  }));
  check(`${city}: colliders follow both round gantry feet`, fits && towers.length === 2 * c.gantries, towers.length);
  const walls = R.plan.boxes.filter(b => b[6] === 6 && b.length === 9);
  check(`${city}: median contacts have unit face normals`, (!c.barrierM || walls.length > 0) &&
    walls.every(b => Math.abs(Math.hypot(b[7], b[8]) - 1) < 1e-5), walls.length);
  // Follow the rendered modules, including the reversed leading taper.
  // AABB corners must stay on the concrete and boxes must overlap on
  // the centre line from the start to the end of each piece.
  const modules = R.plan.items.filter(it => it.p.startsWith('median-barrier'));
  const containsXZ = (b, x, z) => x >= b[0] && x <= b[2] && z >= b[4] && z <= b[5];
  let wall = 0, overhang = 0;
  const covered = modules.every(it => {
    const dx = -Math.sin(it.yaw), dz = -Math.cos(it.yaw), L = kit.pieces[it.p].meta.L * it.sz;
    const half = kit.pieces['median-barrier'].meta.W / 2;
    let from = 0;
    while (wall < walls.length) {
      const b = walls[wall++];
      if (!containsXZ(b, it.x + dx * from, it.z + dz * from)) return false;
      const x = (b[0] + b[2]) / 2 - it.x, z = (b[4] + b[5]) / 2 - it.z;
      const radius = (Math.abs(dz) * (b[2] - b[0]) + Math.abs(dx) * (b[5] - b[4])) / 2;
      overhang = Math.max(overhang, Math.abs(x * dz - z * dx) + Math.abs(radius - half));
      if (Math.abs(b[7] * dx + b[8] * dz) > 1e-6) return false;
      // Reflect the entry point across the centre to find the next seam.
      const to = 2 * (x * dx + z * dz) - from;
      if (!(to > from) || !containsXZ(b, it.x + dx * to, it.z + dz * to)) return false;
      if (Math.abs(to - L) < 1e-6) return true;
      from = to;
    }
    return false;
  });
  check(`${city}: median boxes follow every module edge without gaps or protruding corners`,
    covered && wall === walls.length && overhang < 1e-6, `${wall} boxes, ${modules.length} modules`);
  check(`${city}: barrels are LooseProps spots of a type it gives`, R.spots.every((s) => R.looseTypes[s.type] && Number.isFinite(s.x)), R.spots.length);
  check(`${city}: colliders, fewer than one per metre of run`, c.colliders > 0 && c.colliders < c.railM + c.barrierM, c.colliders);
  check(`${city}: the kit's lamp heads are in the lamp pool`, world.props.lampHeads.length >= c.lights);
}
console.log(failures ? `\n${failures} FAILED` : '\nall passed');
process.exit(failures ? 1 : 0);
