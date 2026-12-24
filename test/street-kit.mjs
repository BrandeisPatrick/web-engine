// The street furniture kit (world/StreetKit.js) in Props on the baked cities: every Furniture.js type has its kit piece,
// a city's paint changes only its own pieces, nothing the kit places stands in a carriageway, a crossing or a driveway,
// each city has its own pieces, the poles, hydrants, bollards, cabinets, mailboxes, bins, dumpsters, shelters and
// planters have colliders that stay off the carriageway (Chicago's and Miami's procedural furniture too), the placement
// is the same on every build, and with the kit off Props draws only Furniture.js's pieces.
// Run with the canvas shim: node --import ./test/helpers/dom-shim.mjs test/street-kit.mjs
import fs from 'node:fs';
import * as THREE from 'three';
import { MapWorld, parseStreetKit, FURNITURE_TYPES, FURNITURE_META, RBIT } from '@vibe/engine/world';
import { crossingZones, pieceColliders } from '../src/world/StreetKit.js';
import { NEIGHBOURHOOD } from '../src/world/standard.js';
import { samplePolyline } from '../src/world/RoadNetwork.js';
import { mapCities } from './helpers/cities.mjs';

let failures = 0;
const check = (name, ok, got = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${got !== '' ? `  (${got})` : ''}`); };
const b = fs.readFileSync(new URL('../samples/public/street/kit.glb', import.meta.url));
const mid = () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const kit = await parseStreetKit({ mid: mid() });
const K = kit.pieces;
const missing = FURNITURE_TYPES.filter((t) => !(K[t] && K[t].meta.replaces === t && K[t].geo[1]));
check('every Furniture.js type has a kit piece that replaces it, with a mid level', !missing.length, missing.join(' '));
check('without kit-near.glb the near level is the mid level', !kit.near && FURNITURE_TYPES.every((t) => K[t].geo[0] === K[t].geo[1]));
check('the shelter keeps its glass apart (the blended mesh)', !!K.shelter.clear[1] && !!K.shelter.geo[1]);
// a city's paint (LOOKS): Chicago's lamp poles dark, Miami's pale, a piece neither repaints as built
const lum = (P) => { const c = P.geo[1].attributes.color.array; let s = 0; for (const v of c) s += v; return s / c.length; };
const [CH, MI] = await Promise.all(['chicago', 'miami'].map(async (city) => (await parseStreetKit({ mid: mid(), city })).pieces));
const same = (P) => P.geo[1].attributes.color.array.every((v, i) => v === K.hydrant.geo[1].attributes.color.array[i]);
check("a city's paint: Chicago's lamp poles dark, Miami's pale, the hydrant as built", lum(CH.cobra) < 0.3 * lum(K.cobra) && lum(MI.cobra) > lum(K.cobra) && same(CH.hydrant) && same(MI.hydrant), `cobra ${lum(K.cobra).toFixed(3)}, Chicago ${lum(CH.cobra).toFixed(3)}, Miami ${lum(MI.cobra).toFixed(3)}`);
// a piece turned off the axes is boxed in slices that keep within 0.2 m of its long faces (one box round New York's
// subway stair turned 30 degrees reached 1.9 m past them into the street, where the park-viaduct-north drive hit it)
let bulge = 0;
for (const meta of [K.subwayEntrance.meta, K.transitShelter.meta, { min: [-2.1, 0, -0.78], max: [2.1, 2.7, 0.78] }]) for (let deg = 0; deg < 180; deg += 7.5) {
  const yaw = (deg * Math.PI) / 180, c = Math.cos(yaw), s = Math.sin(yaw), boxes = [];
  pieceColliders({ add: (x0, y0, x1, y1, z0, z1) => boxes.push([x0, x1, z0, z1]) }, meta, 0, 0, 0, yaw);
  const [a0, , b0] = meta.min, [a1, , b1] = meta.max, alongZ = b1 - b0 > a1 - a0;
  for (const [x0, x1, z0, z1] of boxes) for (const [x, z] of [[x0, z0], [x0, z1], [x1, z0], [x1, z1]]) {
    const lx = x * c - z * s, lz = x * s + z * c; // back into the piece's frame
    bulge = Math.max(bulge, alongZ ? Math.max(a0 - lx, lx - a1) : Math.max(b0 - lz, lz - b1));
  }
}
check("a turned piece's collider keeps within 0.2 m of its long faces (subway stair, both shelters)", bulge <= 0.2 + 1e-9, `${bulge.toFixed(2)} m`);

const log = console.log;
for (const k of ['info', 'warn']) console[k] = () => {};
// as the game pages build them: the verge, and car parks laid out in bays (w.lots, where the kit puts its lot lights)
const build = async (map, street) => { // (a fresh copy of the map each time: a reload parses it anew)
  console.log = () => {};
  const w = new MapWorld({ scene: new THREE.Scene(), renderer: null, data: { map: structuredClone(map) }, terrain: false, traffic: false, streaming: false, physics: false, filler: false, street, verge: true, ground: { lots: true } });
  await w.load(() => {});
  console.log = log;
  return w;
};
// a car park's hedge, wall or fence keeps out of its bays (standard 7.8): no module's footprint reaches more than 0.1 m
// into a bay that counts (a stall's rectangle, as the lot lights' check below)
const EDGE = ['lowWall', 'fenceChainlink', 'hedge', 'fenceIron', 'coralWall'];
function edgeBays(city, w) {
  const S = 2.7 / 2, D = 5.5 / 2, cells = new Map(), key = (x, z) => Math.floor(x / 8) * 100003 + Math.floor(z / 8);
  for (const L of w.lots) for (const q of L.stalls) if (q.ok) for (let x = Math.floor((q.x - 3.1) / 8); x <= Math.floor((q.x + 3.1) / 8); x++) for (let z = Math.floor((q.z - 3.1) / 8); z <= Math.floor((q.z + 3.1) / 8); z++) {
    const k = x * 100003 + z; let a = cells.get(k); if (!a) cells.set(k, a = []); a.push([q.x, q.z, L.u, L.v]);
  }
  const into = (x, z) => Math.max(0, ...(cells.get(key(x, z)) || []).map(([qx, qz, u, v]) => Math.min(S - Math.abs((x - qx) * u[0] + (z - qz) * u[1]), D - Math.abs((x - qx) * v[0] + (z - qz) * v[1]))));
  let n = 0, over = 0, worst = 0, first = '';
  for (const t of EDGE) for (const it of w.props.F.types.get(t) || []) {
    const m = K[t].meta, c = Math.cos(it.yaw), s = Math.sin(it.yaw), dz = Math.min(0.1, (m.max[2] - m.min[2]) / 2);
    let d = 0;
    for (let lx = m.min[0]; lx <= m.max[0] + 1e-6; lx += 0.1) for (let lz = m.min[2]; lz <= m.max[2] + 1e-6; lz += dz) d = Math.max(d, into(it.x + lx * c + lz * s, it.z - lx * s + lz * c));
    n++; worst = Math.max(worst, d);
    if (d > 0.1) { over++; first ||= `${t} at ${it.x.toFixed(1)},${it.z.toFixed(1)} ${d.toFixed(2)} m in`; }
  }
  check(`${city}: no hedge, wall or fence along a car park's edge reaches more than 0.1 m into a bay`, !over, `${over} of ${n} modules, the deepest ${worst.toFixed(2)} m${first ? `; ${first}` : ''}`);
}
const list = (w) => [...w.props.F.types].map(([t, L]) => [t, L.map((i) => [i.x, i.y, i.z, i.yaw])]);
const SIGNALS = new Set(['mastPole', 'mastArm', 'pedPole', 'sigHead', 'pedHead']);
const MOUNTED = new Set(['signBracket', 'signBladeBracket', 'standpipe']);
const SOLID = new Set(['hydrant', 'bollard', 'cabinetTelecom', 'mailbox', 'cobra', 'cobraRes', 'utilityPole', 'utilityPoleTx', 'mastPole', 'pedPole', 'payStation', 'busStopPole', 'lotLight', 'loadingZonePole', 'bikeDockKiosk', 'dumpster', 'wheeledBin', 'barricade', 'transitShelter', 'medianPlanter', 'palmRing', 'curbMailbox']);
// each city's own pieces (StreetKit.js LOOKS) besides the common ones
const OWN = { chicago: ['medianPlanter', 'ornateRailing', 'treeGuard'], miami: ['palmRing', 'coralWall', 'pastelBench'] };
// the furniture's colliders stay off the carriageway (WORLD_STANDARD 1.11): no box on the ground reaches with a corner
// 0.25 m or more inside a street's paved half width (DBG=1 lists each, with the piece nearest)
function offRoad(city, w) {
  const P = w.props, segs = new Map(), C = 16, sk = (x, z) => Math.floor(x / C) * 100003 + Math.floor(z / C);
  for (const R of w.net.list) if (!R.bridge && !R.st.minor && R.st.base !== 'service') for (let i = 0; i + 1 < R.pts.length; i++) {
    const [ax, az] = R.pts[i], [bx, bz] = R.pts[i + 1], pad = R.st.hw;
    for (let x = Math.floor((Math.min(ax, bx) - pad) / C); x <= Math.floor((Math.max(ax, bx) + pad) / C); x++) for (let z = Math.floor((Math.min(az, bz) - pad) / C); z <= Math.floor((Math.max(az, bz) + pad) / C); z++) {
      const k = x * 100003 + z; let a = segs.get(k); if (!a) segs.set(k, a = []); a.push([ax, az, bx, bz, R.st.hw, R, i === 0, i === R.pts.length - 2]);
    }
  }
  // round the outside of a bend, square at a street's ends (its ribbon stops there)
  const inside = (x, z) => { let m = 0, who = null; for (const [ax, az, bx, bz, hw, R, first, last] of segs.get(sk(x, z)) || []) {
    const dx = bx - ax, dz = bz - az, u = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1);
    if ((u < 0 && first) || (u > 1 && last)) continue;
    const t = Math.max(0, Math.min(1, u)), d = hw - Math.hypot(ax + dx * t - x, az + dz * t - z);
    if (d > m) { m = d; who = R; }
  } return [m, who]; };
  let n = 0, worst = 0, first = '';
  for (const bx of w.colliders.boxes) {
    const cx = (bx.minX + bx.maxX) / 2, cz = (bx.minZ + bx.maxZ) / 2;
    if (bx.kind !== 3 || bx.minY > P.gy(cx, cz) + 1) continue;
    const [d, R] = [[bx.minX, bx.minZ], [bx.minX, bx.maxZ], [bx.maxX, bx.minZ], [bx.maxX, bx.maxZ]].map(([x, z]) => inside(x, z)).reduce((a, b) => (b[0] > a[0] ? b : a));
    if (d < 0.25) continue;
    let near = '', nd = 3; for (const [t, L] of P.F.types) for (const it of L) { const e = Math.hypot(it.x - cx, it.z - cz); if (e < nd) { nd = e; near = t; } }
    const what = `${near || 'box'} ${(bx.maxX - bx.minX).toFixed(1)} x ${(bx.maxZ - bx.minZ).toFixed(1)} m at ${cx.toFixed(1)},${cz.toFixed(1)}, ${d.toFixed(2)} m into ${R.name || R.st.cls}`;
    if (process.env.DBG) log(`  ${city}: ${what}`);
    n++; if (d > worst) { worst = d; first = what; }
  }
  check(`${city}: no furniture collider reaches 0.25 m onto a carriageway`, n === 0, `${n} ${first}`);
}

// Every span of wire is one instance of one model (Neighbourhood.js wireSpans): it starts at a pole's foot, turned to the
// next pole, and ends at that one's.
function wireBatch(city, P) {
  if (!P.counts.wireSpans) return;
  const spans = P.F.types.get('wireSpan') || [], at = new Map(), key = (x, z) => `${Math.floor(x)},${Math.floor(z)}`;
  for (const t of ['utilityPole', 'utilityPoleTx']) for (const it of P.F.types.get(t) || []) { const k = key(it.x, it.z); (at.get(k) || at.set(k, []).get(k)).push(it); }
  const pole = (x, y, z) => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) if ((at.get(key(x + i, z + j)) || []).some((p) => Math.hypot(p.x - x, p.y - y, p.z - z) < 0.02)) return true; return false; };
  let loose = 0, longest = 0;
  for (const it of spans) {
    const { sz: L, pitch: p } = it.o, h = L * Math.cos(p);
    longest = Math.max(longest, L);
    if (!pole(it.x, it.y, it.z) || !pole(it.x - Math.sin(it.yaw) * h, it.y + L * Math.sin(p), it.z - Math.cos(it.yaw) * h)) loose++;
  }
  check(city + ': every span of wire hangs from one pole to the next', spans.length === P.counts.wireSpans && P.counts.furniture.wireSpan === spans.length && !loose && longest < 64, `${spans.length} spans, ${loose} loose, the longest ${longest.toFixed(1)} m`);
}

// A larger street's kerb never stands empty for long (Neighbourhood.js arterialKerbs), and the locating paint lies on roads.
function kerbs(city, P, net, r) {
  if (!P.counts.arterialKerbs) return;
  const have = new Set(), at = (x, z) => `${Math.floor(x / 8)},${Math.floor(z / 8)}`;
  for (const t of NEIGHBOURHOOD.arterial.counts) for (const it of P.F.types.get(t) || []) have.add(at(it.x, it.z));
  let runs = 0, long = 0, worst = 0;
  for (const R of net.list) {
    const st = R.st; if (R.filler || R.bridge || st.minor || st.link || !/^(primary|secondary|tertiary)$/.test(st.base)) continue;
    let last = 0; for (let s = 0; s <= R.pp.L; s += 4) {
      const [x, z, dx, dz] = samplePolyline(R.pts, R.pp, s), o = st.hw + 1.5; let any = false;
      for (const d of [o, -o]) for (const e of [-1.5, 1.5]) if (have.has(at(x - dz * (d + e), z + dx * (d + e)))) any = true;
      if (any || s + 4 > R.pp.L) { runs++; worst = Math.max(worst, s - last); if (s - last > 60) long++; last = s; }
    }
  }
  check(`${city}: along the larger streets hardly a stretch over 60 m has neither kerb dressed`, long <= runs * 0.01, `${long} of ${runs}, the longest ${worst} m; ${P.counts.arterialKerbs} pieces and ${P.counts.arterialStops} stops added`);
  const off = P.decals.filter((d) => /^mark/.test(d.a) && !(r.get(d.x, d.z) & RBIT.ROAD)).length;
  check(`${city}: the locating paint lies on the road`, P.counts.utilityMarks > 0 && !off, `${P.counts.utilityMarks} marks, ${off} off it`);
}

for (const { city, map } of mapCities(['atlanta', 'nyc', 'chicago', 'miami'])) {
  const name = city === 'nyc' ? 'new-york' : city;
  const w = await build(map, { kit, city: name }), P = w.props, r = w.raster, net = w.net;
  wireBatch(city, P);
  kerbs(city, P, net, r);
  if (city === 'atlanta') {
    // Every visible sign keeps its own front, back and glow across long teleports and a return.
    const m = P.panelMesh, U = m.geometry.attributes, n = m.instanceMatrix.count;
    const record = i => [m.instanceMatrix, U.aUvA, U.aUvB, U.aGlow].map(a =>
      a.array.subarray(i * a.itemSize, (i + 1) * a.itemSize).join(',')).join('/');
    const all = Array.from({ length: n }, (_, i) => ({
      x: m.instanceMatrix.array[16 * i + 12], z: m.instanceMatrix.array[16 * i + 14], key: record(i),
    }));
    let valid = true;
    for (const i of [0, n >> 1, n - 1, 0]) {
      const { x, z } = all[i];
      P.updateCulling(1, new THREE.Vector3(x, 2, z));
      const shown = new Set(Array.from({ length: m.count }, (_, j) => record(j)));
      valid &&= m.count < n && all.every(p =>
        Math.hypot(p.x - x, p.z - z) > m.material.userData.u.uCull.value || shown.has(p.key));
    }
    check(city + ': sign panels keep their faces after a district change', valid);
  }
  const zones = crossingZones(net);
  const extra = P.counts.streetKit || {};
  log(`-- ${city}: ${P.counts.furnitureInstances} instances, kit added ${JSON.stringify(extra)}`);
  check(`${city}: the kit adds hydrants, bins, cabinets, racks, bike docks, loading zones and tree grates`, ['hydrant', 'trashCan', 'cabinetTelecom', 'bikeRackU', 'bikeDock', 'loadingZonePole', 'treeGrate'].every((t) => extra[t] > 0), JSON.stringify(extra));
  if (OWN[city]) check(`${city}: its own pieces (${OWN[city].join(', ')})`, OWN[city].every((t) => P.F.count(t) > 0), OWN[city].map((t) => `${t} ${P.F.count(t)}`).join(', '));
  // nothing on a carriageway, a driveway or a crossing (the signals stand at the corners by design; mounted pieces hang
  // on a pole or a wall; a piece on a deck stands on its barrier)
  let road = 0, cross = 0; const bad = [];
  for (const [t, L] of P.F.types) {
    if (SIGNALS.has(t) || MOUNTED.has(t)) continue;
    for (const it of L) {
      if (it.y - P.gy(it.x, it.z) > 1) continue;
      if (r.get(it.x, it.z) & (RBIT.ROAD | RBIT.SERVICE)) { road++; if (bad.length < 4) bad.push(`${t} at ${it.x.toFixed(1)},${it.z.toFixed(1)}`); }
      else if (zones.hit(it.x, it.z) && t !== 'signPost' && !/^cobra/.test(t)) { cross++; if (bad.length < 4) bad.push(`${t} in a crossing at ${it.x.toFixed(1)},${it.z.toFixed(1)}`); }
    }
  }
  check(`${city}: nothing stands on a carriageway or a driveway`, road === 0, `${road} ${bad.join('; ')}`);
  check(`${city}: nothing stands in a crossing`, cross === 0, `${cross} ${bad.join('; ')}`);
  // colliders: a box round every pole, hydrant, bollard, cabinet and mailbox (a hash of the boxes by 4 m cell)
  const cells = new Map(), key = (x, z) => Math.floor(x / 4) * 100003 + Math.floor(z / 4);
  for (const bx of w.colliders.boxes) for (let x = Math.floor(bx.minX / 4); x <= Math.floor(bx.maxX / 4); x++) for (let z = Math.floor(bx.minZ / 4); z <= Math.floor(bx.maxZ / 4); z++) {
    const k = x * 100003 + z; let a = cells.get(k); if (!a) cells.set(k, a = []); a.push(bx);
  }
  let loose = 0, firstLoose = '';
  for (const t of SOLID) for (const it of P.F.types.get(t) || []) {
    if (it.y - P.gy(it.x, it.z) > 1) continue; // on a deck: its barrier stops the car
    const hit = (cells.get(key(it.x, it.z)) || []).some((bx) => it.x >= bx.minX && it.x <= bx.maxX && it.z >= bx.minZ && it.z <= bx.maxZ && it.y + 0.5 >= bx.minY && it.y + 0.5 <= bx.maxY);
    if (!hit) { loose++; firstLoose ||= `${t} at ${it.x.toFixed(1)},${it.z.toFixed(1)}`; }
  }
  check(`${city}: every pole, hydrant, bollard, cabinet, mailbox, bin, dumpster and shelter has a collider`, loose === 0, `${loose} ${firstLoose}`);
  offRoad(city, w);
  // a lot light stands on a head line or a bay line, its pole never more than 0.05 m inside a painted bay
  const S = 2.7 / 2, D = 5.5 / 2;
  const inBay = (P.F.types.get('lotLight') || []).filter((it) => w.lots.some((L) => L.stalls.some((q) => {
    const dx = it.x - q.x, dz = it.z - q.z;
    return q.ok && Math.min(S - Math.abs(dx * L.u[0] + dz * L.u[1]), D - Math.abs(dx * L.v[0] + dz * L.v[1])) > 0.05;
  })));
  check(`${city}: no lot light stands in a bay`, !inBay.length, `${inBay.length} of ${(P.F.types.get('lotLight') || []).length}`);
  edgeBays(city, w);
  if (city !== 'atlanta') continue;
  // seeded: the same placement on a second build; the kit off: Furniture.js's pieces only, one level, no keep-out areas
  const again = await build(map, { kit, city: name });
  check(`${city}: the same placement on every build`, JSON.stringify(list(again)) === JSON.stringify(list(w)));
  const off = await build(map, undefined);
  wireBatch(city + ' (kit off)', off.props);
  const types = [...off.props.F.types.keys()];
  // (the wires between the poles are made in code at three levels, kit or not: Neighbourhood.js)
  const wire = types.indexOf('wireSpan'), own = types.filter((t) => t !== 'wireSpan');
  check(`${city}: with the kit off only Furniture.js types are placed`, own.every((t) => FURNITURE_TYPES.includes(t)), own.filter((t) => !FURNITURE_TYPES.includes(t)).join(' '));
  check(`${city}: with the kit off nothing is kept out and one level is drawn`, !off.props.keep && off.props.furniture.lv.every((L, i) => i === wire || (L.g[0] === L.g[1] && L.g[1] === L.g[2])) && !off.props.furniture.glass);
  offRoad(`${city} (kit off)`, off);
  { // its memory freed after an update (night New York's start): what stands near is drawn all the same
    const F = P.furniture, at = new THREE.Vector3(F.cx[0], 2, F.cz[0]), lost = () => { let near = 0, off = 0; for (let i = 0; i < F.n; i++) if (F.vis[i] >= 0) { near++; if (!F.mesh.getVisibleAt(F.ids[i])) off++; } return { near, off }; };
    P.updateCulling(1, at); P.hideFurniture(0); P.trim(); P.updateCulling(0.01, at);
    const { near, off } = lost();
    check(`${city}: the street pieces near the camera are drawn once their memory is freed, a hidden one stays hidden`, near > 20 && !off && !F.mesh.getVisibleAt(F.ids[0]), `${off} of ${near} missing`);
  }
}
// Chicago and Miami on phones: Props's own furniture (no kit), the same rule for its colliders
for (const { city, map } of mapCities(['chicago', 'miami'])) offRoad(`${city} (kit off)`, await build(map, undefined));

console.log(failures ? `\n${failures} check(s) failed` : '\nall street kit checks passed');
process.exitCode = failures ? 1 : 0;
