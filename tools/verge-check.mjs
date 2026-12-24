// The verge check (docs/WORLD_STANDARD.md section 6): what a driver on a freeway or ramp sees at ground level beside
// the road, and whether every ramp and exit is guided. No browser: the world is built in Node as the game builds it.
//
//   import { vergeCheck } from './tools/verge-check.mjs';
//   const r = await vergeCheck('samples/public/atlanta/map/city.json', { city: 'atlanta' });
//   node --import ./test/helpers/dom-shim.mjs tools/verge-check.mjs <city.json> [atlanta|chicago|nyc|miami] [--json]
//
// scanVerges(world): every freeway carriageway and ramp (Roadside.js freewayRoads) walked every STEP m; at each step a
// line of probes 1 m apart out to SIGHT m beyond each paved edge, stopped by a building or a cutting's wall. A probe is
// road (a ribbon, a gore, a deck below the eye, a car park), paving (sidewalk, plaza), floor (a cutting's paved floor),
// grass (a park, a verge), verge (a Verge.js surface), water, or bare: the base ground and nothing on it. A step is bare
// on a side when more than TOL m of its probes are bare. guidance: per ramp side, metres a car could leave the paving
// with nothing beside it (no rail, barrier, wall, kerb, delineator or other paving within GUIDE m), and per exit gore
// whether its nose is protected (barrels or an attenuator).
import fs from 'node:fs';
import { RBIT } from '../src/world/RoadNetwork.js';
import { profileAt } from '../src/world/RoadMerges.js';
import { freewayRoads } from '../src/world/Roadside.js';
import { ROADSIDE } from '../src/world/standard.js';

export const STEP = 4, SIGHT = 25, TOL = 2, GUIDE = 3, LOW = 0.02;

const pavedOf = (R, x, z) => { // how far (x, z) is inside road R's paved width (<= 0 outside)
  let best = Infinity, s = 0, lat = 0;
  for (let i = 0; i + 1 < R.pts.length; i++) {
    const [ax, az] = R.pts[i], [bx, bz] = R.pts[i + 1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-9;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / L2)), d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (d < best) { best = d; s = R.pp0.s[i] + t * Math.sqrt(L2); lat = ((x - ax) * -dz + (z - az) * dx) / Math.sqrt(L2); }
  }
  const [f, eL, eR] = R.prof ? profileAt(R, s) : [0, 0, 0];
  return lat >= 0 ? f + R.st.hw + eR - lat : R.st.hw + eL - f + lat;
};

/**
 * What stands at ground level at (x, z) for a driver whose eye is at height eye: 'road' | 'paving' | 'floor' | 'grass' |
 * 'verge' | 'water' | 'building' | 'wall' | 'bare'. inCut: the driver is down in a cutting.
 */
export function groundKind(world, x, z, eye, inCut) {
  const net = world.net, cut = net.surface && net.surface.cut, r = world.raster;
  const inside = cut && cut.inside(x, z) && cut.floorAt(x, z) < net.top(x, z) - LOW;
  if (inCut && !inside) return 'wall';
  let deck = false;
  net.deckHash.forEachNear(x, z, 0, (sg, t) => { if (sg.ha + (sg.hb - sg.ha) * t < eye + 1) deck = true; });
  if (deck) return 'road';
  let road = false;
  net.segHash.forEachNear(x, z, 0, () => { road = true; });
  if (road) return 'road';
  if (inside) return 'floor';
  const b = r ? r.get(x, z) : 0;
  if (b & RBIT.BUILDING) return 'building';
  if (b & RBIT.WATER) return 'water';
  if (b & RBIT.PARK) return 'grass';
  if (b & RBIT.SIDEWALK) return 'paving';
  if (b & (RBIT.ROAD | RBIT.SERVICE)) return 'road';
  if (world.verge && world.verge.kindAt) { const v = world.verge.kindAt(x, z); if (v) return v; }
  return 'bare';
}

/**
 * Walk every freeway and ramp of a loaded world. -> { lineM, bareM, sides: { [kind]: m }, places: [{ x, z, m, road }],
 * ramps: { edgeM, unguidedM, places }, gores: { exits, unprotected } }. Coordinates are world (bake minus offset).
 */
export function scanVerges(world, { step = STEP, sight = SIGHT, tol = TOL, streets = false } = {}) {
  const net = world.net, F = freewayRoads(net), cut = net.surface && net.surface.cut;
  const lines = streets ? net.roads.filter((R) => !F.has(R) && !R.st.minor && !R.filler && R.pp0) : F;
  const sides = {}, bare = [];
  let lineM = 0, bareM = 0;
  for (const R of lines) {
    const L = R.pp0.L, P = R.pts, pp = R.pp0;
    for (let s = step / 2; s < L; s += step) {
      let i = 0; while (i < pp.s.length - 2 && pp.s[i + 1] < s) i++;
      const t = (s - pp.s[i]) / ((pp.s[i + 1] - pp.s[i]) || 1), x = P[i][0] + (P[i + 1][0] - P[i][0]) * t, z = P[i][1] + (P[i + 1][1] - P[i][1]) * t;
      const dl = pp.s[i + 1] - pp.s[i] || 1, dx = (P[i + 1][0] - P[i][0]) / dl, dz = (P[i + 1][1] - P[i][1]) / dl;
      const [f, eL, eR] = R.prof ? profileAt(R, s) : [0, 0, 0];
      const eye = net.surfaceAt(R, s, x, z) + 1.2, inCut = !!cut && eye - 1.2 < net.top(x, z) - 1;
      lineM += step;
      let any = 0;
      for (const side of [1, -1]) {
        const e0 = side > 0 ? f + R.st.hw + eR : R.st.hw + eL - f;
        let nb = 0;
        for (let u = 0.5; u <= sight; u += 1) {
          const d = side * (e0 + u), px = x - dz * d, pz = z + dx * d, k = groundKind(world, px, pz, eye, inCut);
          sides[k] = (sides[k] || 0) + step;
          if (k === 'building' || k === 'wall') break;
          if (k === 'bare') nb++;
        }
        if (nb > tol) { any = Math.max(any, nb); bare.push({ x, z, side, n: nb, R }); }
      }
      if (any) bareM += step;
    }
  }
  // places: bare steps within 60 m of each other, as one place (its centre, the metres of line, the road's class)
  const places = [];
  for (const b of bare) {
    const p = places.find((q) => Math.hypot(q.x1 - b.x, q.z1 - b.z) < 60 && q.R.st.link === b.R.st.link);
    if (p) { p.n++; p.x1 = b.x; p.z1 = b.z; p.sx += b.x; p.sz += b.z; } else places.push({ n: 1, x1: b.x, z1: b.z, sx: b.x, sz: b.z, R: b.R });
  }
  const o = world.offset;
  const out = places.map((p) => ({ x: Math.round(p.sx / p.n + o.x), z: Math.round(p.sz / p.n + o.z), m: p.n * step, road: `${p.R.st.cls}${p.R.r.n ? ' ' + p.R.r.n : ''}` })).sort((a, b) => b.m - a.m);
  if (streets) return { lineM: Math.round(lineM), bareM: Math.round(bareM), sides, places: out };
  return { lineM: Math.round(lineM), bareM: Math.round(bareM), sides, places: out, ramps: scanGuidance(world, F), gores: scanGores(world, F), streets: scanVerges(world, { step, sight: 15, tol, streets: true }) };
}

/** Ramp edges with nothing guiding a car within GUIDE m of the paving: no rail or barrier (the kit's colliders), wall, kerb, other paving, or delineator post / chevron board within 14 m. */
function scanGuidance(world, F) {
  const net = world.net, plan = (world.roadside && world.roadside.plan) || { items: [], boxes: [] };
  const cell = 8, gk = (i, k) => `${i},${k}`, boxes = new Map(), posts = new Map();
  for (const b of plan.boxes) if (b[6] === 6) for (let i = Math.floor(b[0] / cell); i <= Math.floor(b[2] / cell); i++) for (let k = Math.floor(b[4] / cell); k <= Math.floor(b[5] / cell); k++) (boxes.get(gk(i, k)) || boxes.set(gk(i, k), []).get(gk(i, k))).push(b);
  for (const it of plan.items) if (/^(delineator|sign-rect)/.test(it.p) && (it.p === 'delineator' || /^chevron/.test(it.face || ''))) { const key = gk(Math.floor(it.x / 16), Math.floor(it.z / 16)); (posts.get(key) || posts.set(key, []).get(key)).push(it); }
  const railAt = (x, z) => (boxes.get(gk(Math.floor(x / cell), Math.floor(z / cell))) || []).some((b) => x > b[0] - 0.3 && x < b[2] + 0.3 && z > b[4] - 0.3 && z < b[5] + 0.3);
  const postNear = (x, z, r) => { const i = Math.floor(x / 16), k = Math.floor(z / 16); for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) for (const it of posts.get(gk(i + a, k + c)) || []) if (Math.hypot(it.x - x, it.z - z) < r) return true; return false; };
  const cut = net.surface && net.surface.cut, walls = world.walls;
  let edgeM = 0, unguidedM = 0; const bad = [];
  for (const R of F) {
    if (!R.st.link) continue;
    const P = R.pts, pp = R.pp0;
    for (let s = 1; s < pp.L - 1; s += 2) {
      let i = 0; while (i < pp.s.length - 2 && pp.s[i + 1] < s) i++;
      const t = (s - pp.s[i]) / ((pp.s[i + 1] - pp.s[i]) || 1), x = P[i][0] + (P[i + 1][0] - P[i][0]) * t, z = P[i][1] + (P[i + 1][1] - P[i][1]) * t;
      if (net.deckClearance(R, s) > 0.25) continue; // a deck has its own barriers
      if (R.ints.concat(R.xints || []).some((q) => Math.abs(q.s - s) < Math.abs(q.r) + ROADSIDE.rail.junction)) continue; // its junction with a street
      const dl = pp.s[i + 1] - pp.s[i] || 1, dx = (P[i + 1][0] - P[i][0]) / dl, dz = (P[i + 1][1] - P[i][1]) / dl;
      const [f, eL, eR] = R.prof ? profileAt(R, s) : [0, 0, 0];
      for (const side of [1, -1]) {
        const e0 = side > 0 ? f + R.st.hw + eR : R.st.hw + eL - f;
        edgeM += 2;
        let ok = false;
        for (let u = 0.3; u <= GUIDE && !ok; u += 0.5) {
          const d = side * (e0 + u), px = x - dz * d, pz = z + dx * d;
          net.segHash.forEachNear(px, pz, 0, (sg) => { if (sg.road !== R || pavedOf(R, px, pz) <= 0) ok = true; }); // other paving: the main line, a gore, a street
          const b = world.raster ? world.raster.get(px, pz) : 0;
          if (b & (RBIT.SIDEWALK | RBIT.BUILDING)) ok = true; // a kerb, a building's wall
          if (cut && cut.inside(x, z) && !cut.inside(px, pz)) ok = true; // the cutting's wall
          if (walls && walls.barrierAt && walls.barrierAt(px, pz, 1)) ok = true;
          if (railAt(px, pz)) ok = true;
        }
        if (!ok) { const d = side * (e0 + 1), px = x - dz * d, pz = z + dx * d; if (postNear(px, pz, 14)) ok = true; }
        if (!ok) { unguidedM += 2; bad.push({ x, z, side, R }); }
      }
    }
  }
  const places = [];
  for (const b of bad) {
    const p = places.find((q) => q.R === b.R && q.side === b.side && Math.hypot(q.x1 - b.x, q.z1 - b.z) < 10);
    if (p) { p.n++; p.x1 = b.x; p.z1 = b.z; } else places.push({ R: b.R, side: b.side, n: 1, x0: b.x, z0: b.z, x1: b.x, z1: b.z });
  }
  const o = world.offset;
  return { edgeM, unguidedM, places: places.filter((p) => p.n * 2 >= 10).map((p) => ({ from: [Math.round(p.x0 + o.x), Math.round(p.z0 + o.z)], to: [Math.round(p.x1 + o.x), Math.round(p.z1 + o.z)], side: p.side > 0 ? 'right' : 'left', m: p.n * 2 })).sort((a, b) => b.m - a.m) };
}

/** Exit gores: the nose (the painted gore's wide end) has impact barrels or an attenuator within 6 m. */
function scanGores(world, F) {
  const spots = (world.roadside && world.roadside.spots) || [];
  let exits = 0; const unprotected = [];
  for (const R of world.net.roads) for (const G of R.gores || []) {
    if (G.merge || !F.has(R)) continue;
    exits++;
    const last = G.pts[G.pts.length - 1], [nx, nz] = G.chain.off(last.c, G.side * (((last.e ?? G.hw) + last.L - G.hwR) / 2));
    if (!spots.some((s) => Math.hypot(s.x - nx, s.z - nz) < 6)) unprotected.push([Math.round(nx + world.offset.x), Math.round(nz + world.offset.z)]);
  }
  return { exits, unprotected };
}

/**
 * Build the world of a city.json in Node (as the city demos build it) and scan it.
 * @param {string} file  path to a baked city.json
 * @param {{ city?: string, kit?: boolean }} [o]  city: 'atlanta' applies its map preparation and cuttings, the others their bridge options
 */
export async function vergeCheck(file, { city = '', kit = true, verge = true } = {}) {
  const THREE = await import('three');
  const { MapWorld, parseRoadsideKit } = await import('../src/world/index.js');
  let map = JSON.parse(fs.readFileSync(file, 'utf8'));
  let roads;
  if (city === 'atlanta') { const A = await import('../samples/atlanta-drive/dress.js'); map = A.prepareAtlanta(map) || map; roads = { cut: A.ATL_ROADS.cut }; }
  else if (city === 'chicago') { const { CHI_ROADS: C } = await import('../samples/chicago-drive/dress.js'); roads = { bridgeRules: C.bridgeRules, cut: C.cut, bascule: C.bascule }; }
  else if (city === 'nyc' || city === 'miami') roads = { bridgeRules: true }; // their decks by the standard's rules, as their demos build them
  const rd = (p) => { const b = fs.readFileSync(new URL(`../samples/public/${p}`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
  const roadside = kit ? { kit: await parseRoadsideKit({ hero: rd('roadside/kit-hero.glb'), mid: rd('roadside/kit.glb') }) } : undefined;
  const log = [console.log, console.info, console.warn];
  console.log = console.info = console.warn = () => {};
  let world;
  try {
    world = new MapWorld({ scene: new THREE.Scene(), renderer: null, terrain: false, data: { map, farlandUrl: false }, traffic: false, streaming: false, physics: false, roads, roadside, verge });
    await world.load(() => {});
  } finally { [console.log, console.info, console.warn] = log; }
  return { city, ...scanVerges(world), counts: world.roadside && world.roadside.counts, islands: world.verge ? world.verge.islands.length : 0, world };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const [file, city = ''] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const r = await vergeCheck(file, { city, verge: !process.argv.includes('--before'), kit: !process.argv.includes('--nokit') });
  delete r.world;
  if (process.argv.includes('--json')) console.log(JSON.stringify(r, null, 1));
  else {
    console.log(`${city || file}: ${r.lineM} m of freeway and ramp line, ${r.bareM} m with bare ground beside it (${(100 * r.bareM / Math.max(1, r.lineM)).toFixed(1)} %)`);
    console.log('  seen beside the road (probe-metres):', JSON.stringify(Object.fromEntries(Object.entries(r.sides).map(([k, v]) => [k, Math.round(v)]))));
    for (const p of r.places.slice(0, 12)) console.log(`  bare: ${p.m} m at ${p.x},${p.z} (${p.road})`);
    console.log(`  ramp edges: ${r.ramps.edgeM} m, unguided ${r.ramps.unguidedM} m`);
    for (const p of r.ramps.places.slice(0, 12)) console.log(`  unguided ${p.side}: ${p.m} m from ${p.from} to ${p.to}`);
    console.log(`  streets (looking 15 m): ${r.streets.lineM} m, ${r.streets.bareM} m with bare ground beside it`);
    console.log(`  kit: ${JSON.stringify(r.counts)}; islands ${r.islands}`);
    console.log(`  exit gores: ${r.gores.exits}, nose unprotected: ${r.gores.unprotected.length} ${JSON.stringify(r.gores.unprotected)}`);
  }
}
