// The street furniture kit (world/StreetKit.js) in Props on the baked cities: every Furniture.js type has its kit piece,
// nothing the kit places stands in a carriageway, a crossing or a driveway, the poles, hydrants, bollards, cabinets,
// mailboxes, bins, dumpsters and shelters have colliders, the placement is the same on every build, and with the kit off Props draws only
// Furniture.js's pieces. Run with the canvas shim: node --import ./test/helpers/dom-shim.mjs test/street-kit.mjs
import fs from 'node:fs';
import * as THREE from 'three';
import { MapWorld, parseStreetKit, FURNITURE_TYPES, RBIT } from '@vibe/engine/world';
import { crossingZones } from '../src/world/StreetKit.js';
import { mapCities } from './helpers/cities.mjs';

let failures = 0;
const check = (name, ok, got = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${got !== '' ? `  (${got})` : ''}`); };
const b = fs.readFileSync(new URL('../samples/public/street/kit.glb', import.meta.url));
const kit = await parseStreetKit({ mid: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) });
const K = kit.pieces;
const missing = FURNITURE_TYPES.filter((t) => !(K[t] && K[t].meta.replaces === t && K[t].geo[1]));
check('every Furniture.js type has a kit piece that replaces it, with a mid level', !missing.length, missing.join(' '));
check('without kit-near.glb the near level is the mid level', !kit.near && FURNITURE_TYPES.every((t) => K[t].geo[0] === K[t].geo[1]));
check('the shelter keeps its glass apart (the blended mesh)', !!K.shelter.clear[1] && !!K.shelter.geo[1]);

const log = console.log;
for (const k of ['info', 'warn']) console[k] = () => {};
const build = async (map, street) => { // (a fresh copy of the map each time: a reload parses it anew)
  console.log = () => {};
  const w = new MapWorld({ scene: new THREE.Scene(), renderer: null, data: { map: structuredClone(map) }, terrain: false, traffic: false, streaming: false, physics: false, filler: false, street });
  await w.load(() => {});
  console.log = log;
  return w;
};
const list = (w) => [...w.props.F.types].map(([t, L]) => [t, L.map((i) => [i.x, i.y, i.z, i.yaw])]);
const SIGNALS = new Set(['mastPole', 'mastArm', 'pedPole', 'sigHead', 'pedHead']);
const MOUNTED = new Set(['signBracket', 'signBladeBracket', 'standpipe']);
const SOLID = new Set(['hydrant', 'bollard', 'cabinetTelecom', 'mailbox', 'cobra', 'cobraRes', 'utilityPole', 'utilityPoleTx', 'mastPole', 'pedPole', 'payStation', 'busStopPole', 'lotLight', 'loadingZonePole', 'bikeDockKiosk', 'dumpster', 'wheeledBin', 'barricade', 'transitShelter']);

for (const { city, map } of mapCities(['atlanta', 'nyc'])) {
  const name = city === 'nyc' ? 'new-york' : city;
  const w = await build(map, { kit, city: name }), P = w.props, r = w.raster, net = w.net;
  const zones = crossingZones(net);
  const extra = P.counts.streetKit || {};
  log(`-- ${city}: ${P.counts.furnitureInstances} instances, kit added ${JSON.stringify(extra)}`);
  check(`${city}: the kit adds hydrants, bins, cabinets, racks, bike docks, loading zones and tree grates`, ['hydrant', 'trashCan', 'cabinetTelecom', 'bikeRackU', 'bikeDock', 'loadingZonePole', 'treeGrate'].every((t) => extra[t] > 0), JSON.stringify(extra));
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
  if (city !== 'atlanta') continue;
  // seeded: the same placement on a second build; the kit off: Furniture.js's pieces only, one level, no keep-out areas
  const again = await build(map, { kit, city: name });
  check(`${city}: the same placement on every build`, JSON.stringify(list(again)) === JSON.stringify(list(w)));
  const off = await build(map, undefined);
  const types = [...off.props.F.types.keys()];
  check(`${city}: with the kit off only Furniture.js types are placed`, types.every((t) => FURNITURE_TYPES.includes(t)), types.filter((t) => !FURNITURE_TYPES.includes(t)).join(' '));
  check(`${city}: with the kit off nothing is kept out and one level is drawn`, !off.props.keep && off.props.furniture.lv.every((L) => L.g[0] === L.g[1] && L.g[1] === L.g[2]) && !off.props.furniture.glass);
}

console.log(failures ? `\n${failures} check(s) failed` : '\nall street kit checks passed');
process.exitCode = failures ? 1 : 0;
