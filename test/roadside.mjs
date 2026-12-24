// The freeway kit (world/Roadside.js) on the baked cities: it places pieces where the cities have freeways, nothing of
// it stands in a carriageway (a ground road's paved width, a deck), no barrier or rail is on a deck, the pieces it
// draws exist at every level, the gore barrels are spots, and colliders follow the runs. In a city with cuttings, no edge
// of a freeway steps where one way of it ends and the next begins. Run with the canvas shim:
// node --import ./test/helpers/dom-shim.mjs test/roadside.mjs
import fs from 'node:fs';
import * as THREE from 'three';
import { MapWorld, parseRoadsideKit } from '@vibe/engine/world';
import { profileAt } from '../src/world/RoadMerges.js';
import { pointInRing } from '../src/world/geom.js';
import { BRIDGE } from '../src/world/standard.js';
import { ATL_ROADS } from '../samples/atlanta-drive/dress.js';
import { CHI_ROADS } from '../samples/chicago-drive/dress.js';
import { mapCities } from './helpers/cities.mjs';
import { hills } from '../tools/checks/hills.mjs';
import { furniture } from '../src/world/FreewayFurniture.js';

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

/**
 * Where one one-way freeway record ends and the next begins in line with it (each the other's best aligned way of its
 * kind; a freeway that goes on as a ramp where it is the only one), the steps of the paved edges [left, right], less a
 * ramp's own ribbon where its nose lies beside the step. kerbed: a trunk road that is a city street with sidewalks (its
 * kerbs, sidewalks and furniture lie at the way's own width: those steps stay). Not where two ramps part or meet: neither
 * goes on alone.
 */
function joints(net) {
  const key = (p) => `${Math.round(p[0] * 10)},${Math.round(p[1] * 10)}`, out = [], from = new Map(), to = new Map(), noses = [];
  const put = (m, k, v) => { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); };
  const dir = (R, end) => { const P = R.pts, n = P.length, [a, b] = end ? [P[n - 2], P[n - 1]] : [P[0], P[1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  for (const R of net.roads) if (!R.filler && !R.st.minor && R.st.oneway && /^(motorway|trunk)$/.test(R.st.base)) {
    if (R.joined?.[0]) noses.push([R.pts[0], R.st.hw]); else put(from, key(R.pts[0]), R);
    if (R.joined?.[1]) noses.push([R.pts.at(-1), R.st.hw]); else put(to, key(R.pts.at(-1)), R);
  }
  const best = (R, end) => { // the way in line with R past its end: of its kind, else the only other one
    const all = ((end ? from : to).get(key(R.pts.at(end ? -1 : 0))) || []).filter((Q) => Q !== R && Q.st.base === R.st.base), own = all.filter((Q) => Q.st.link === R.st.link), d = dir(R, end);
    if (R.st.link && ((from.get(key(R.pts.at(end ? -1 : 0))) || []).concat(to.get(key(R.pts.at(end ? -1 : 0))) || [])).filter((Q) => Q.st.link).length > 2) return null;
    const dot = (Q) => { const q = dir(Q, !end); return d[0] * q[0] + d[1] * q[1]; }, L = (own.length ? own : all.length === 1 ? all : []).filter((Q) => dot(Q) > 0.3).sort((a, b) => dot(b) - dot(a));
    return L[0] || null;
  };
  const edges = (R, end) => { const [f, eL, eR] = profileAt(R, end ? R.pp0.L : 0, end ? -1 : 1); return [f - R.st.hw - eL, f + R.st.hw + eR]; };
  for (const L of to.values()) for (const A of L) {
    const B = best(A, true); if (!B || best(B, false) !== A) continue;
    const e = A.pts.at(-1), a = edges(A, true), b = edges(B, false), [dx, dz] = dir(A, true), step = [b[0] - a[0], b[1] - a[1]];
    for (const [p, hw] of noses) {
      const u = (p[0] - e[0]) * -dz + (p[1] - e[1]) * dx, v = (p[0] - e[0]) * dx + (p[1] - e[1]) * dz, i = u > 0 ? 1 : 0;
      if (Math.abs(v) < 3 && Math.abs(u) < 30 && Math.abs(step[i]) > hw) step[i] -= Math.sign(step[i]) * 2 * hw;
    }
    out.push({ x: e[0], z: e[1], step: Math.max(...step.map(Math.abs)), kerbed: A.st.sidewalk > 0 || B.st.sidewalk > 0, lanes: `${A.st.lanes} > ${B.st.lanes}` });
  }
  return out;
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
const MIN = { atlanta: { gantries: 4, railM: 7500, barrierM: 1000, lights: 120, barrels: 30, noiseWallM: 100, billboards: 2, cameras: 8, meters: 3, ruleSigns: 25, treads: 50, rampSigns: 15, filled: 35 }, chicago: { gantries: 2, railM: 3000, barrierM: 1000, lights: 60, barrels: 10 } };
for (const { city, map } of mapCities(['atlanta', 'chicago', 'miami', 'nyc'])) { // one with --city= [--map=]
  console.log = () => {};
  const world = new MapWorld({ scene: new THREE.Scene(), renderer: null, ...hills({ map }), traffic: false, streaming: false, physics: false, filler: false, roadside: { kit, ...(city === 'atlanta' && { dressed: true, interstate: true }) }, roads: city === 'atlanta' ? { cut: ATL_ROADS.cut, rail: ATL_ROADS.rail } : city === 'chicago' ? { bridgeRules: CHI_ROADS.bridgeRules, cut: CHI_ROADS.cut, bascule: CHI_ROADS.bascule, rail: CHI_ROADS.rail } : { bridgeRules: true } }); // as the games build them (Atlanta: cuttings, rule 2.1c, and the tracks' decks, 2.1d; Chicago and Miami: the bridge rules, Chicago's movable river bridges and its tracks' decks)
  await world.load(() => {});
  console.log = log;
  const R = world.roadside, c = R.counts, net = world.net;
  log(`-- ${city}: ${JSON.stringify(c)}`);
  if (city === 'atlanta') { // (a city whose freeways run in cuttings: RoadMerges.js, 3b)
    const J = joints(net), at = (q) => `${(q.x + world.offset.x).toFixed(0)},${(q.z + world.offset.z).toFixed(0)} ${q.lanes} ${q.step.toFixed(2)} m`, bad = J.filter((q) => !q.kerbed && q.step > 0.3), streets = J.filter((q) => q.kerbed && q.step > 0.3);
    check(`${city}: no edge of a freeway steps by more than 0.3 m where one way ends and the next begins`, J.length > 100 && !bad.length, `${J.length} joints, ${bad.length} step ${bad.slice(0, 6).map(at).join('; ')}`);
    log(`      ${streets.length} on kerbed streets keep their step: ${streets.map(at).join('; ')}`);
  }
  for (const [k, v] of Object.entries(MIN[city] || { railM: 100, lights: 10 })) check(`${city}: ${k} >= ${v}`, (k === 'gantries' ? c.gantries + c.cantilevers : c[k]) >= v, k === 'gantries' ? c.gantries + c.cantilevers : c[k]);
  // nothing stands in a carriageway: a piece's origin is outside every ground road's ribbon and every deck's (a
  // piece on a deck stands on its barrier, outside the paved width; a gantry panel hangs over the road: skipped)
  // What may lie on a paved edge: a drain's grate (FreewayFurniture.js), flat (3 cm at most, driven over), its middle no
  // farther in than the shoulder it drains, with no collider on it.
  const FLAT = { 'drain-inlet': 0.75 }, cells = new Map();
  for (const b of R.plan.boxes) for (let i = Math.floor(b[0] / 8); i <= Math.floor(b[2] / 8); i++) for (let k = Math.floor(b[4] / 8); k <= Math.floor(b[5] / 8); k++) { const q = `${i},${k}`; (cells.get(q) || cells.set(q, []).get(q)).push(b); }
  const solidAt = (x, z, y) => (cells.get(`${Math.floor(x / 8)},${Math.floor(z / 8)}`) || []).some((b) => x > b[0] && x < b[2] && z > b[4] && z < b[5] && b[3] > y + 0.1 && b[1] < y + 1);
  for (const p of Object.keys(FLAT)) { const g = furniture()[p].geo[0]; g.computeBoundingBox(); check(`${city}: ${p} lies flat`, g.boundingBox.max.y <= 0.03, g.boundingBox.max.y); }
  // On the ground of a cutting under a deck: the deck's surface at least its slab (1.2 m) over the piece's foot.
  const cut = world.surface.cut, below = (it, h) => !!cut && cut.inside(it.x, it.z) && Math.abs(it.y - net.gh(it.x, it.z)) < 0.3 && h - it.y > BRIDGE.depth.other;
  // A shed tyre tread (Corridor.js) lies on a shoulder: no farther in than it is wide, and nothing to run into.
  let inRoad = 0, onDeck = 0, deckAt = '', grates = 0, shed = 0; const bad = [];
  for (const it of R.plan.items) {
    if (/^gantry-(panel|truss|message)/.test(it.p)) continue;
    let deep = 0, road = null;
    const up = it.y - net.gh(it.x, it.z) > 3; // on a deck: the ground roads under it do not count
    if (!up) net.segHash.forEachNear(it.x, it.z, 0, (sg) => { if (sg.zone || !sg.road) return; const d = inside(sg.road, it.x, it.z); if (d > deep) { deep = d; road = sg.road; } });
    // (a gantry tower stands at a deck's edge, a gore sign in its gore)
    // on a deck the kit's lights and signs stand on its barrier, the last 0.35 m of the paved width
    if (!/^(sign-gore|gantry-tower)/.test(it.p)) net.deckHash.forEachNear(it.x, it.z, 0, (sg, t) => { const h = sg.ha + (sg.hb - sg.ha) * t; if (Math.abs(h - it.y) < 3 && !below(it, h)) { const d = inside(sg.road, it.x, it.z) - (/^(light|sign)/.test(it.p) ? 0.35 : 0); if (d > deep) { deep = d; road = sg.road; } } });
    if (FLAT[it.p] && deep > 0.05 && deep < FLAT[it.p] && !solidAt(it.x, it.z, it.y)) { grates++; continue; }
    if (/^tyre-/.test(it.p) && (!road || deep < Math.max(...road.st.sh)) && !solidAt(it.x, it.z, it.y)) { shed++; continue; }
    if (deep > 0.05) { inRoad++; if (bad.length < 4) bad.push(`${it.p} at ${it.x.toFixed(1)},${it.z.toFixed(1)} ${deep.toFixed(2)} m into ${road.st.cls} ${road.r.n || ''}`); }
    // on a deck: within 1 m of a deck's height where it stands more than 0.5 m over the ground (not its ramp-up end)
    if (/^(guardrail|median)/.test(it.p)) net.deckHash.forEachNear(it.x, it.z, 1, (sg, t) => { const h = sg.ha + (sg.hb - sg.ha) * t; if (Math.abs(h - it.y) < 1 && h - net.gh(it.x, it.z) > 0.5) { onDeck++; deckAt = `${it.p} at ${it.x.toFixed(1)},${it.z.toFixed(1)}, ${(h - net.gh(it.x, it.z)).toFixed(2)} m up`; } });
  }
  check(`${city}: no piece stands in a carriageway`, inRoad === 0, `${inRoad} ${bad.join('; ')}${grates ? `; ${grates} flat grates on an edge` : ''}${shed ? `; ${shed} treads on a shoulder` : ''}`);
  // the corridor (Corridor.js): a noise wall and a billboard stand beside the paving with room for the rail before them, off every trunk
  const beside = R.plan.items.filter((it) => it.p === 'noise-wall' || it.p === 'billboard'), T = world.props.trees ? world.props.trees.placements : [];
  const close = []; for (const it of beside) net.segHash.forEachNear(it.x, it.z, 3.3, (sg) => { const d = sg.road && !sg.road.st.minor ? inside(sg.road, it.x, it.z) : -9; if (d > -3.3) close.push(`${it.p} ${it.x.toFixed(0)},${it.z.toFixed(0)} ${sg.road.st.base} ${d.toFixed(2)}`); });
  const cell = new Map(); for (const t of T) { const k = `${Math.floor(t.x / 8)},${Math.floor(t.z / 8)}`; (cell.get(k) || cell.set(k, []).get(k)).push(t); }
  const trunk = beside.filter((it) => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) if ((cell.get(`${Math.floor(it.x / 8) + i},${Math.floor(it.z / 8) + j}`) || []).some((t) => Math.hypot(t.x - it.x, t.z - it.z) < (it.p === 'billboard' ? 7.9 : 0.6))) return true; return false; });
  check(`${city}: noise walls and billboards stand clear of the paving and of trees`, !close.length && !trunk.length, `${beside.length} pieces, ${trunk.length} by a trunk; close: ${close.slice(0, 6).join('; ') || 'none'}`);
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
  check(`${city}: colliders follow both round gantry feet`, fits && towers.length === 2 * (c.gantries + (c.messages || 0)), towers.length);
  const walls = R.plan.boxes.filter(b => b[6] === 6 && b.length === 9);
  check(`${city}: median contacts have unit face normals`, (!c.barrierM || walls.length > 0) &&
    walls.every(b => Math.abs(Math.hypot(b[7], b[8]) - 1) < 1e-5), walls.length);
  // Follow the rendered modules, including the reversed leading taper.
  // AABB corners must stay on the concrete and boxes must overlap on
  // the centre line from the start to the end of each piece.
  const modules = R.plan.items.filter(it => /^(median-barrier|crash-cushion)/.test(it.p));
  const containsXZ = (b, x, z) => x >= b[0] && x <= b[2] && z >= b[4] && z <= b[5];
  // A bed's barrier over a bank: left out where it would climb more than 2 in 3 or stands part way up it, its collider
  // kept (plan.hidden, the boxes of each); between 3 and 6.7 in 10 stretched along its slope (run: its length on the ground).
  const hidden = R.plan.hidden.filter((h) => h.boxes[1] > h.boxes[0]), left = new Set(hidden.flatMap((h) => R.plan.boxes.slice(...h.boxes)));
  const plan = R.plan.items.length; // (few: a rule for banks, not a way round)
  check(`${city}: a barrier piece is left out only on a bank, over its collider`, R.plan.hidden.length <= plan / 200 && R.plan.hidden.every((h) => Math.abs(h.g) >= (/^median/.test(h.p) ? 0.35 : 0.67) || h.aslope) &&
    hidden.every((h) => { const L = kit.pieces[h.p].meta.L * h.sz, B = R.plan.boxes.slice(...h.boxes); for (let a = 0; a <= L; a += 0.1) if (!B.some((b) => containsXZ(b, h.x - Math.sin(h.yaw) * a, h.z - Math.cos(h.yaw) * a))) return false; return true; }), `${R.plan.hidden.length} left out`);
  const seen = walls.filter((b) => !left.has(b));
  let wall = 0, overhang = 0;
  const covered = modules.every(it => {
    const dx = -Math.sin(it.yaw), dz = -Math.cos(it.yaw), L = it.run ?? kit.pieces[it.p].meta.L * it.sz;
    const half = kit.pieces['median-barrier'].meta.W / 2;
    let from = 0;
    while (wall < seen.length) {
      const b = seen[wall++];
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
    covered && wall === seen.length && overhang < 1e-6, `${wall} boxes, ${modules.length} modules`);
  check(`${city}: barrels are LooseProps spots of a type it gives`, R.spots.every((s) => R.looseTypes[s.type] && Number.isFinite(s.x)), R.spots.length);
  // (a median's boxes follow its modules, judged above: five or so to a module of 3 m on a curve)
  check(`${city}: colliders but the medians', fewer than one per metre of run`, c.colliders > 0 && c.colliders - wall < c.railM + c.barrierM, `${c.colliders}, ${wall} of them medians'`);
  check(`${city}: at most eight boxes to a median module`, wall <= 8 * modules.length, wall);
  check(`${city}: the kit's lamp heads are in the lamp pool`, world.props.lampHeads.length >= c.lights);
}
console.log(failures ? `\n${failures} FAILED` : '\nall passed');
process.exit(failures ? 1 : 0);
