// An interstate's planted beds (world/FreewayBeds.js, standard.js INTERSTATE) on the baked Atlanta: beds keep their
// distance from every carriageway, never lie under a deck or by a column, their barriers stand out of every lane, on the
// floor's height at both ends, with colliders all along, no car gets from a lane into a bed, the floor has no hole
// beside them, trees keep off the road; the walls where the floor steps up between carriageways, the high masts, the
// buildings cleared from under a viaduct's floor, the ramps' fences and the median's footing stand by their rules; what
// play keeps of it all is small, reads the same and holds no road; a city without a cutting has none. Run with the canvas shim:
// node --import ./test/helpers/dom-shim.mjs test/freeway-beds.mjs [--map=<city.json>] [--terrain=<terrain.bin.gz>]
import fs from 'node:fs';
import * as THREE from 'three';
import { MapWorld, buildTreeMeshes, parseRoadsideKit } from '@vibe/engine/world';
import { profileAt } from '../src/world/RoadMerges.js';
import { INTERSTATE as I } from '../src/world/standard.js';
import { mapCities } from './helpers/cities.mjs';
import { hills } from '../tools/checks/hills.mjs';

/** m from (x, z) into road R's paved width (< 0: outside it), -Infinity past its ends. */
function inside(R, x, z) {
  let best = Infinity, s = 0, lat = 0, end = false;
  for (let i = 0; i + 1 < R.pts.length; i++) {
    const [ax, az] = R.pts[i], [bx, bz] = R.pts[i + 1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-9;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / L2)), d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (d < best) { best = d; s = R.pp0.s[i] + t * Math.sqrt(L2); lat = ((x - ax) * -dz + (z - az) * dx) / Math.sqrt(L2); end = (i === 0 && t === 0) || (i === R.pts.length - 2 && t === 1); }
  }
  if (end) return -Infinity;
  lat = Math.sign(lat) * best; // (past a bend's vertex too)
  const [f, eL, eR] = R.prof ? profileAt(R, s) : [0, 0, 0];
  return lat >= 0 ? f + R.st.hw + eR - lat : R.st.hw + eL - f + lat;
}

let failures = 0;
const check = (name, ok, got = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${got !== '' ? `  (${got})` : ''}`); };
const file = (p) => { const b = fs.readFileSync(new URL(`../samples/public/${p}`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const kit = await parseRoadsideKit({ hero: file('roadside/kit-hero.glb'), mid: file('roadside/kit.glb') });
const log = console.log;
for (const k of ['info', 'warn']) console[k] = () => {};
const load = async (map, extra) => {
  console.log = () => {};
  const world = new MapWorld({ scene: new THREE.Scene(), renderer: null, ...hills({ map }), traffic: false, streaming: false, physics: false, filler: false, ...extra });
  await world.load(() => {});
  console.log = log;
  return world;
};

const [{ city, map }] = mapCities(['atlanta']); // (at: a point of the freeway that runs in the cutting, bake frame)
const world = await load(map, { roadside: { kit, dressed: true, interstate: true }, roads: { cut: { at: [1155.5, 650] } } });
const beds = world.beds, net = world.net, cut = world.surface.cut, o = world.offset, S = beds.stats, at = (x, z) => `${(x + o.x).toFixed(0)},${(z + o.z).toFixed(0)}`;
log(`-- ${city}: ${JSON.stringify(S)}`);
check(`${city}: beds along the cutting`, S.beds >= 8 && S.area > 8000 && S.trees >= 40, `${S.beds} beds, ${S.area} m2, ${S.trees} trees`);

// ---- the beds: every 2 m
const { B, bedF } = beds, bed = [];
for (const [i0, k0] of B.pages) for (let k = k0; k < k0 + 64; k += 2) for (let i = i0; i < i0 + 64; i += 2) if (bedF.get(i, k) > 0) bed.push([B.x0 + i, B.z0 + k]);
const worst = (list, reach, f) => { let w = -Infinity, p = ''; for (const q of list) { const d = f(q[0], q[1], reach); if (d > w) { w = d; p = at(q[0], q[1]); } } return [w, p]; };
const lane = (x, z, r, y = NaN, of = null) => { let d = -99; net.segHash.forEachNear(x, z, r, (sg, t) => { if (!sg.zone && sg.road && !(Math.abs(sg.ha + (sg.hb - sg.ha) * t - y) > 2) && (!of || of.has(sg.road))) d = Math.max(d, inside(sg.road, x, z)); }); return d; }; // (y: roads within 2 m of that height)
{
  const [w, p] = worst(bed, 6, (x, z, r) => lane(x, z, r, cut.floorAt(x, z)));
  check(`${city}: beds keep ${I.set} m off every carriageway`, w <= -(I.set - 0.5), `nearest ${(-w).toFixed(2)} m at ${p}, ${bed.length} points`);
  const deck = worst(bed, 1, (x, z) => { let d = -99; net.deckHash.forEachNear(x, z, 0, (sg, t) => { if (sg.ha + (sg.hb - sg.ha) * t > cut.floorAt(x, z) + 1) d = Math.max(d, inside(sg.road, x, z)); }); return d; });
  check(`${city}: no bed under a deck`, deck[0] <= 0, deck[0] > 0 ? `${deck[0].toFixed(2)} m under one at ${deck[1]}` : '');
  const posts = net.piers.filter((b) => cut.inside((b[0] + b[2]) / 2, (b[1] + b[3]) / 2) || cut.inside((b[0] + b[2]) / 2, (b[4] + b[5]) / 2)); let by = '';
  for (const b of posts) { const x = (b[0] + b[2]) / 2, z = (b[4] + b[5]) / 2; if (beds.bed(x, z) > 0) by = at(x, z); }
  check(`${city}: no column stands in a bed`, by === '', by || `${posts.length} columns`);
  check(`${city}: trees and shrubs stand in a bed, off the paving`, beds.trees.every(([x, z]) => bedF.at(x, z) > 1 && lane(x, z, 8) < -I.set) && beds.shrubs.every(([x, z]) => bedF.at(x, z) > 0.3), `${beds.trees.length} trees, ${beds.shrubs.length} shrubs`);
  // (they are planted: the city's trees are cut off past a cap, and the beds' come before them)
  const hit = [], trunk = ([x, z]) => { hit.length = 0; return world.colliders.query(x, z, 0.1, hit).some((b) => b.kind === 2 && Math.hypot((b.minX + b.maxX) / 2 - x, (b.minZ + b.maxZ) / 2 - z) < 0.05); };
  const up = beds.trees.filter(trunk).length; check(`${city}: the beds' trees are planted`, up >= beds.trees.length * 0.95, `${up} of ${beds.trees.length}`);
  // (and no other tree of the city changes with them: each has its own draws)
  const others = Array.from({ length: 60 }, (_, i) => ({ x: 9 * i, z: 0, s: 1, hue: 0.3, kind: 'park', ctx: { park: 'park' } })), [x, z, park, own] = beds.trees[0];
  const trunks = (list) => { const out = []; buildTreeMeshes(list, { species: 'southeast', colliders: { add: (...b) => out.push(b.map((v) => +v.toFixed(5)).join()), query: () => [] } }); return out; };
  const bare = trunks(others), all = trunks([{ x, z, s: 1, hue: own[1], kind: 'park', ctx: { park, own } }, ...others]); check(`${city}: a bed's tree changes no other`, own.length === 5 && all.length === 61 && bare.every((b, i) => b === all[i + 1]), `${all.length} trunks`);
}

// ---- the paved floor between a viaduct's two decks: level with each, over every road between them, off the lanes
{
  let n = 0, low = '', step = '', over = '';
  for (const Q of beds.twins) for (const [ax, az, mx, mz, bx, bz, ya, yb] of Q) {
    n++; const mid = [[(ax + mx) / 2, (az + mz) / 2, ya], [(bx + mx) / 2, (bz + mz) / 2, yb]];
    for (const [x, z, y] of [[ax, az, ya], [bx, bz, yb]]) { let d = 9; net.deckHash.forEachNear(x, z, 1, (sg, t) => { d = Math.min(d, Math.abs(sg.ha + (sg.hb - sg.ha) * t - y)); }); if (d > 0.1) step = at(x, z); }
    for (const [x, z, y] of mid) for (const H of [net.segHash, net.deckHash]) H.forEachNear(x, z, 0, (sg, t) => { const h = sg.ha + (sg.hb - sg.ha) * t; if (h > y - 4.5 && h < y - 0.5) low = at(x, z); else if (Math.abs(h - y) <= 0.5 && inside(sg.road, x, z) > 0.1) over = at(x, z); });
  }
  check(`${city}: a paved floor between a viaduct's twin decks, level with both`, n > 40 && !step, step || `${S.twinM} m`);
  check(`${city}: it clears the roads under it and lies on no lane`, !low && !over, low || over);
}

// ---- the barriers: out of the lanes, on the floor, colliders all along
{
  const R = world.roadside, items = R.plan.items.filter((it) => /^(median-barrier|guardrail)/.test(it.p) && cut.inside(it.x, it.z) && Math.abs(it.y - cut.floorAt(it.x, it.z)) < 3);
  let off = 0, where = '', far = 0, deep = -99, dp = '', n = 0;
  for (const it of items) {
    const L = kit.pieces[it.p].meta.L * (it.sz || 1), dx = -Math.sin(it.yaw), dz = -Math.cos(it.yaw);
    for (const t of [0, 1]) {
      const x = it.x + dx * L * t, z = it.z + dz * L * t; if (!cut.inside(x, z) || beds.region(x, z) < -0.5) continue; // (beds' own)
      const y = it.y + Math.sin(it.pitch || 0) * L * t, d = Math.abs(y - cut.floorAt(x, z)); n++;
      if (d > off) { off = d; where = at(x, z); }
      if (d > 0.25) far++;
    }
    const d = lane(it.x, it.z, 0); if (d > deep) { deep = d; dp = at(it.x, it.z); }
  }
  check(`${city}: both ends of a bed's barriers stand on the floor`, n > 200 && far <= n * 0.005, `${n} ends, ${far} over 0.25 m off it, by a bank's edge; worst ${off.toFixed(2)} m at ${where}`);
  check(`${city}: no barrier in a carriageway`, deep <= 0.05, `${deep.toFixed(2)} m at ${dp}`);
  const boxes = R.plan.boxes.filter((b) => cut.inside((b[0] + b[2]) / 2, (b[4] + b[5]) / 2)); let bad = 0, bw = '';
  for (const b of boxes) for (const [x, z] of [[b[0], b[4]], [b[2], b[4]], [b[0], b[5]], [b[2], b[5]]]) if (b[1] < cut.floorAt(x, z) + 2 && b[3] > cut.floorAt(x, z) + 0.3 && lane(x, z, 0, cut.floorAt(x, z)) > 0.12) { bad++; bw = at(x, z); }
  check(`${city}: no collider of the freeway kit in a carriageway`, bad === 0, bad ? `${bad} corners, one at ${bw}` : `${boxes.length} boxes`);
  // ---- no way from a lane into a bed: flood the floor from the carriageways, 0.5 m a step, round what stands on it
  const N = 2, W = B.nx * N, solid = new Set(), key = (i, k) => k * W + i, cell = (x, z) => [Math.round((x - B.x0) * N), Math.round((z - B.z0) * N)];
  const all = [...boxes, ...net.piers, ...net.walls, ...net.barriers, ...((world.walls && world.walls.boxes) || [])].filter((b) => cut.inside((b[0] + b[2]) / 2, (b[4] + b[5]) / 2));
  for (const b of all) {
    const f = cut.floorAt((b[0] + b[2]) / 2, (b[4] + b[5]) / 2); if (b[1] > f + 0.8 || b[3] < f + 0.3) continue;
    const [i0, k0] = cell(b[0] - 0.5, b[4] - 0.5), [i1, k1] = cell(b[2] + 0.5, b[5] + 0.5); for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) solid.add(key(i, k));
  }
  const seen = new Set(), st = [], pt = (q) => [B.x0 + (q % W) / N, B.z0 + Math.floor(q / W) / N];
  for (const [i0, k0] of B.pages) for (let k = k0; k < k0 + 64; k += 4) for (let i = i0; i < i0 + 64; i += 4) if (beds.paveF.get(i, k) < -1 && lane(B.x0 + i, B.z0 + k, 0, cut.floorAt(B.x0 + i, B.z0 + k), beds.freeway) > 1) { const q = key(i * N, k * N); if (!solid.has(q)) { seen.add(q); st.push(q); } }
  let reached = 0, rw = '';
  while (st.length) {
    const q = st.pop(), i = q % W, k = (q - i) / W;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const r = key(i + a, k + b); if (seen.has(r) || solid.has(r)) continue;
      const [x, z] = pt(r); if (!cut.inside(x, z)) continue;
      seen.add(r);
      if (beds.bed(x, z) > 0.8) { reached++; if (!rw) rw = at(x, z); continue; }
      st.push(r);
    }
  }
  check(`${city}: no way from a lane into a bed`, reached === 0, reached ? `${reached} cells reached, first ${rw}` : `${seen.size} cells of floor seen`);
}

// ---- the drawn floor: the apron is left out only where a bed covers it (against the same floor drawn whole)
{
  let holes = 0, n = 0, hw = '';
  const step = Math.max(1, Math.floor(bed.length / 40));
  for (let q = step >> 1; q < bed.length; q += step) {
    const [cx, cz] = bed[q], cover = () => {
    const buf = net.paving.drain(cx - 34, cz - 34, cx + 34, cz + 34), P = buf.pos, X = buf.idx, grid = new Uint8Array(96 * 96);
    for (let t = 0; t < X.length; t += 3) {
      const a = X[t] * 3, b = X[t + 1] * 3, c = X[t + 2] * 3, ax = P[a], az = P[a + 2], bx = P[b], bz = P[b + 2], x3 = P[c], z3 = P[c + 2], D = (bz - z3) * (ax - x3) + (x3 - bx) * (az - z3);
      if (Math.abs(D) < 1e-9) continue;
      const g = (v, m) => Math.max(0, Math.min(95, Math.floor((v - m + 24) * 2)));
      for (let i = g(Math.min(ax, bx, x3), cx); i <= g(Math.max(ax, bx, x3), cx); i++) for (let k = g(Math.min(az, bz, z3), cz); k <= g(Math.max(az, bz, z3), cz); k++) {
        const x = cx - 23.75 + i / 2, z = cz - 23.75 + k / 2, u = ((bz - z3) * (x - x3) + (x3 - bx) * (z - z3)) / D, v = ((z3 - az) * (x - x3) + (ax - x3) * (z - z3)) / D;
        if (u >= -1e-4 && v >= -1e-4 && u + v <= 1.0001) grid[k * 96 + i] = 1;
      }
    }
    return grid; };
    const grid = cover(); net.interstate = null; const whole = cover(); net.interstate = beds;
    for (let i = 4; i < 92; i++) for (let k = 4; k < 92; k++) { const x = cx - 23.75 + i / 2, z = cz - 23.75 + k / 2; if (!cut.inside(x, z) || beds.bed(x, z) > 0.4) continue; n++; if (whole[k * 96 + i] && !grid[k * 96 + i]) { holes++; hw = at(x, z); } }
  }
  check(`${city}: no hole in the floor beside the beds`, n > 5000 && holes <= n * 2e-4, `${holes} of ${n} points${holes ? `, one at ${hw}` : ''}`);
}

// ---- the floor beside a median between two heights (MedianFloor.js): each half level up to the footing's line, no
// triangle of the apron or a shoulder across it (those were teeth as tall as the barrier's foot)
{
  const M = beds.median, F = M ? M.F : []; let n = 0, teeth = 0, tw = '';
  for (let r = 1; r < F.length / 8 - 1; r += 5) {
    const x = F[8 * r], z = F[8 * r + 1]; if (!(F[8 * r + 7] > 0.9)) continue;
    const buf = net.paving.drain(x - 6, z - 6, x + 6, z + 6);
    for (let t = 0; t < buf.idx.length; t += 3) {
      const T = [0, 1, 2].map((k) => buf.idx[t + k]), mode = buf.r2[4 * T[0] + 2], P = T.map((i) => buf.pos.subarray(3 * i, 3 * i + 3));
      if ((mode !== -1 && mode !== -2) || P.some((v) => Math.hypot(v[0] - x, v[2] - z) > 7)) continue;
      const s = P.map((v) => M.side(v[0], v[2])), y = P.map((v) => v[1]), lo = Math.min(...s), hi = Math.max(...s); n++;
      if (((lo < -0.05 && hi > 0.3) || (lo < -0.3 && hi > 0.05)) && Math.max(...y) - Math.min(...y) > 0.12) { teeth++; tw = at(x, z); }
    }
  }
  check(`${city}: the floor meets a median between two heights in one line`, n > (net.hilly ? 5000 : 100) && teeth <= n * 2e-3, `${teeth} of ${n} triangles across it${teeth ? `, one at ${tw}` : ''}`);
}

// ---- walls where the floor steps up beside a carriageway (FreewaySteps.js)
const whole = net.list.length > 5000; // (the metro map; the small map has a few of each)
{
  let n = 0, on = -99, op = '', foot = 0, fp = '', open = ''; const boxed = (x, z, y) => net.walls.some((b) => x >= b[0] - 0.2 && x <= b[2] + 0.2 && z >= b[4] - 0.2 && z <= b[5] + 0.2 && y >= b[1] && y <= b[3]);
  for (const { run } of beds.steps) for (let k = 0; k < run.length; k++) {
    const [x, z, y, top, nx, nz] = run[k], d = lane(x, z, 0, y); n++;
    if (d > on) { on = d; op = at(x, z); }
    if (k && k + 1 < run.length) { const e = y - beds.level(x + nx * 0.6, z + nz * 0.6); if (e > foot) { foot = e; fp = at(x, z); } } // (over the ground in front of it: a gap)
    if (k) { const q = run[k - 1]; if (!boxed((x + q[0]) / 2, (z + q[1]) / 2, (y + q[2]) / 2 + 0.5)) open = at(x, z); }
    if (!(top - y >= 0)) open = at(x, z);
  }
  check(`${city}: walls hold the banks between carriageways`, beds.steps.length >= (whole ? 10 : 0) && S.stepM >= (whole ? 800 : 0), `${beds.steps.length} walls, ${S.stepM} m`);
  check(`${city}: they stand off every lane, on the ground, a collider all along`, on <= 0 && foot < 0.2 && !open, open ? `none at ${open}` : `${(-on).toFixed(2)} m off a lane at ${op}; the foot ${foot.toFixed(2)} m up at ${fp}`);
  let steep = 0, bare = 0; const f = (x, z) => cut.floorAt(x, z); // m2 of floor steeper than 40 degrees beside the paving
  for (const [i0, k0] of B.pages) for (let k = k0; k < k0 + 64; k += 2) for (let i = i0; i < i0 + 64; i += 2) {
    const x = B.x0 + i, z = B.z0 + k; if (beds.paveF.get(i, k) < 0.2 || !cut.inside(x, z) || !(Math.hypot(f(x + 1, z) - f(x - 1, z), f(x, z + 1) - f(x, z - 1)) / 2 > 0.84)) continue;
    steep += 4; if (!(beds.bed(x, z) > 0) && beds.solid.get(i, k) > 1.2 && beds.deckF.get(i, k) > 0.5) bare += 4;
  }
  check(`${city}: hardly any steep bank is left bare`, bare <= Math.max(60, steep * 0.15), `${bare} of ${steep} m2`);
}

// ---- high masts, fences, footings, cleared buildings
{
  const P = world.roadside.plan.items, M = I.gear.mast, posts = P.filter((i) => i.p === 'high-mast'); let bad = '', close = Infinity;
  for (const m of posts) {
    if (lane(m.x, m.z, 6) > -1.2) bad = `in a carriageway at ${at(m.x, m.z)}`;
    net.deckHash.forEachNear(m.x, m.z, 1, () => { bad = `by a deck at ${at(m.x, m.z)}`; });
    if (!world.roadside.plan.boxes.some((b) => m.x >= b[0] && m.x <= b[2] && m.z >= b[4] && m.z <= b[5] && b[3] > m.y + 2)) bad = `no collider at ${at(m.x, m.z)}`;
    for (const q of posts) if (q !== m) close = Math.min(close, Math.hypot(q.x - m.x, q.z - m.z));
  }
  check(`${city}: high masts off the lanes and decks, at least ${M.every} m apart, each with a collider`, posts.length >= (whole ? 40 : 2) && !bad && close >= M.every, bad || `${posts.length}, nearest ${close.toFixed(0)} m`);
  let fence = '', m = 0; for (const run of beds.fences) { let over = false; for (let k = 0; k < run.length; k++) { const [x, z, y] = run[k]; if (k) m += Math.hypot(x - run[k - 1][0], z - run[k - 1][1]); if (lane(x, z, 0, y) > 0.05) fence = at(x, z); for (const H of [net.segHash, net.deckHash]) H.forEachNear(x, z, 4, (sg, t) => { if (sg.ha + (sg.hb - sg.ha) * t < y - I.gear.fence.over) over = true; }); } if (!over) fence = `over no road at ${at(run[0][0], run[0][1])}`; }
  check(`${city}: the ramps' fences stand on the parapet, over another road`, beds.fences.length >= (whole ? 10 : 0) && !fence, fence || `${beds.fences.length} runs, ${m.toFixed(0)} m`);
  let air = '', most = 0; const grates = P.filter((i) => i.p === 'drain-inlet');
  for (const q of grates) for (const [u, v] of [[0.6, 0.38], [0.6, -0.38], [-0.6, 0.38], [-0.6, -0.38]]) { const dx = -Math.sin(q.yaw), dz = -Math.cos(q.yaw), g = Math.abs(cut.floorAt(q.x + dx * u - dz * v, q.z + dz * u + dx * v) - q.y - Math.tan(q.pitch || 0) * u); if (g > most) { most = g; if (g > 0.06) air = at(q.x, q.z); } }
  check(`${city}: an inlet's plate lies on the floor at every corner`, grates.length >= (whole ? 60 : 0) && !air, `${grates.length} inlets, ${most.toFixed(2)} m at most${air ? ` at ${air}` : ''}`);
  const onLine = (a, b, x, z) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / l; return t > -0.5 && t < l + 0.5 && Math.abs((x - a[0]) * (b[1] - a[1]) - (z - a[1]) * (b[0] - a[0])) / l < 0.2; };
  let hang = '', worstGap = 0; const F = P.filter((i) => i.p === 'median-footing');
  for (const i of P) if (i.p === 'median-barrier' && cut.inside(i.x, i.z) && !beds.lines.some((L) => L.P.some((q, k) => k && Math.abs(q[0] - i.x) < 60 && Math.abs(q[1] - i.z) < 60 && onLine(L.P[k - 1], q, i.x, i.z)))) { // (not a bed's own, which follows the floor)
    // the barrier's foot over the floor by more than the gap: a footing under it
    const c = -Math.sin(i.yaw), e = -Math.cos(i.yaw), x = i.x + c * 1.5, z = i.z + e * 1.5, g = i.y + Math.sin(i.pitch || 0) * 1.5 - net.gh(x, z);
    if (g < 0.4) continue;
    if (!F.some((q) => { const a = -Math.sin(q.yaw), b = -Math.cos(q.yaw), t = (x - q.x) * a + (z - q.z) * b; return t > -0.3 && t < 3 * q.sz + 0.3 && Math.abs((x - q.x) * b - (z - q.z) * a) < 0.3; })) { hang = at(x, z); worstGap = Math.max(worstGap, g); }
  }
  check(`${city}: a median barrier over a drop stands on a footing`, (!whole || F.length > 100) && !hang, hang ? `${worstGap.toFixed(2)} m of air at ${hang}` : `${F.length} footings`);
  let through = ''; const pts = beds.twins.flatMap((Q) => Q.flatMap((q) => [[(q[0] + q[2]) / 2, (q[1] + q[3]) / 2, q[6]], [(q[4] + q[2]) / 2, (q[5] + q[3]) / 2, q[7]]]));
  for (const b of net.buildingsIn) { if (!b || b._lm || !b.p || b.p.length < 3) continue; const xs = b.p.map((q) => q[0]), zs = b.p.map((q) => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs); for (const [x, z, y] of pts) if (x > x0 && x < x1 && z > z0 && z < z1) { let c = false; for (let i = 0, j = b.p.length - 1; i < b.p.length; j = i++) if ((zs[i] > z) !== (zs[j] > z) && x < (xs[j] - xs[i]) * (z - zs[i]) / (zs[j] - zs[i]) + xs[i]) c = !c; if (c && Math.min(...b.p.map((q) => world.surface.topAt(q[0], q[1]))) + (b.h || 10) > y - I.twin.thick) through = at(x, z); } }
  check(`${city}: no building stands up through a viaduct's floor`, !through, through || `left out: ${beds.cleared.join(', ')}`);
}

// ---- what play keeps (FreewayBeds.drop): reads the same, small, and nothing that leads to a road
{
  const pts = []; for (const [i0, k0] of B.pages) for (let k = k0 + 1; k < k0 + 64; k += 5.3) for (let i = i0 + 1; i < i0 + 64; i += 4.7) if (cut.inside(B.x0 + i, B.z0 + k)) pts.push([B.x0 + i, B.z0 + k]);
  const read = () => pts.map(([x, z]) => { const q = beds.apron(x, z, x, z)(x + 0.7, z + 0.3); return [q[0], q[1], beds.solid.at(x, z), beds.level(x, z), beds.lift(x, z)]; }), edge = pts.map(([x, z]) => Math.abs(beds.bed(x, z)) < 0.01);
  // (every tile of the floor's paving, as a tile streamed in later is built: the same triangles, the same numbers)
  const C = 256, tiles = new Set(pts.map(([x, z]) => `${Math.floor(x / C)},${Math.floor(z / C)}`)), V = net.paving;
  const lay = () => [...tiles].map((t) => { const [i, k] = t.split(',').map(Number), T = V.drain(i * C, k * C, (i + 1) * C, (k + 1) * C); return T && [Array.from(T.idx), Float32Array.from(T.pos), Float32Array.from(T.r), Float32Array.from(T.r2)]; });
  const was = lay(), a = read(); world._dropLoadScratch(); const b = read(), now = lay(), off = [0, 0, 0, 0, 0];
  let other = 0, first = ''; was.forEach((T, j) => { const Q = now[j]; if (!T && !Q) return; if (!T || !Q || T.some((u, c) => u.length !== Q[c].length || u.some((v, n) => Math.abs(v - Q[c][n]) > 1e-3))) { other++; first ||= [...tiles][j]; } });
  check(`${city}: a floor tile streamed in later is the one the load drew`, tiles.size > 4 && !other, other ? `${other} of ${tiles.size} differ, first ${first}` : `${tiles.size} tiles`);
  a.forEach((q, j) => q.forEach((v, c) => { if (c < 4 || !edge[j]) off[c] = Math.max(off[c], Math.abs(v - b[j][c])); }));
  check(`${city}: play reads what the load read`, off[0] < 1e-3 && off[1] < 1e-3 && off[2] < 0.006 && off[3] < 1e-4 && off[4] < 0.006, `${pts.length} points; off by ${off.map((v) => v.toFixed(4)).join(', ')}`);
  let bytes = 0, road = ''; const seen = new Set([cut]), go = (v, path) => {
    if (!v || typeof v !== 'object' || seen.has(v)) return; seen.add(v);
    if (ArrayBuffer.isView(v)) { bytes += v.byteLength; return; }
    if (v.pts && v.st) { road = path; return; }
    if (v instanceof Map) { for (const [k, q] of v) go(q, `${path}.${k}`); return; }
    for (const k of Object.keys(v)) { bytes += 8; go(v[k], `${path}.${k}`); }
  };
  go(beds, 'beds');
  check(`${city}: it keeps under 7 MB, and no road`, bytes < 7 * 1048576 && !road, road || `${(bytes / 1048576).toFixed(1)} MB`);
}

// ---- a city without a cutting
{
  const [m] = mapCities(['miami']).filter((c) => c.city === 'miami');
  if (m) { const w = await load(m.map, { terrain: false, data: m.map, roadside: { kit, interstate: true } }); check('miami: no cutting, no beds', !w.beds && !w.net.interstate); }
}
console.log(failures ? `\n${failures} FAILED` : '\nall passed');
process.exit(failures ? 1 : 0);
