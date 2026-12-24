#!/usr/bin/env node
// What the combined Atlanta map (city.json, the metro map and its stores) costs a load on the CPU, headless:
// the seconds by MapWorld's phases, the heap after a collection and the process's peak. For before and after a map
// change on one machine (tools/checks/world-load.mjs reads the downtown map only).
//
//   node --import ./test/helpers/dom-shim.mjs samples/atlanta-drive/tools/measure.mjs [--metro=<a grown map>] [--colliders]   (--colliders: who adds them)
import fs from 'node:fs';
import v8 from 'node:v8';
import vm from 'node:vm';
import * as THREE from 'three';
import { MapWorld, parseRoadsideKit } from '@vibe/engine/world';
import { prepareAtlanta, ATL_ROADS } from '../dress.js';
import { addCorridors } from '../metro/index.js';
import { wayfinding } from '../metro/places.js';
import { roadsideStores } from '../metro/stores.js';
import { readMap, readMetro } from './maps.mjs';

const a = Object.fromEntries(process.argv.slice(2).map((v) => v.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? true]));
const repoRoot = new URL('../../..', import.meta.url).pathname.replace(/\/$/, ''), MAPS = `${repoRoot}/samples/public/atlanta/map/`;
for (const k of ['info', 'warn']) console[k] = () => {};
v8.setFlagsFromString('--expose-gc');
const gc = vm.runInNewContext('gc'), MB = 1048576;
const file = (p) => { const b = fs.readFileSync(`${repoRoot}/samples/public/${p}`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const t0 = performance.now();
const metro = a.metro ? readMap(a.metro) : readMetro();
const map = prepareAtlanta(addCorridors(JSON.parse(fs.readFileSync(MAPS + 'city.json')), metro, wayfinding(metro, true), null,
  roadsideStores(JSON.parse(fs.readFileSync(MAPS + 'sites.json')).sites, true)));
const joined = performance.now() - t0;
const kit = await parseRoadsideKit({ hero: file('roadside/kit-hero.glb'), mid: file('roadside/kit.glb') });
const counts = { roads: map.roads.length, buildings: map.buildings.length, trees: map.trees.length };
const world = new MapWorld({ scene: new THREE.Scene(), renderer: null, terrain: false, physics: true, traffic: false, streaming: false,
  data: { map, farlandUrl: false }, roads: ATL_ROADS, verge: true, ground: { walk: 'atlanta', lawn: true, lots: true }, roadside: { kit, near: true }, edges: { inset: 6 } });
const who = new Map(), add = world.colliders.add; let nth = 0;
if (a.colliders) world.colliders.add = function (...b) { // (who adds them, by the stack of every 97th)
  if (nth++ % 97 === 0) { const at = new Error().stack.split('\n').slice(2, 5).map((l) => l.trim().replace(/^at /, '').replace(/\(?file:.*\/(.*?):(\d+):\d+\)?$/, '$1:$2')).join(' < '); who.set(at, (who.get(at) || 0) + 97); }
  return add.apply(this, b);
};
const t1 = performance.now();
await world.load();
const ms = performance.now() - t1;
gc(); gc();
const m = process.memoryUsage();
console.log(JSON.stringify(counts), `joined in ${(joined / 1000).toFixed(1)} s, load ${(ms / 1000).toFixed(1)} s`);
console.log(Object.entries(world.stats.loadPhases).filter(([, v]) => v > 100).map(([k, v]) => `${k} ${(v / 1000).toFixed(1)}`).join(', '));
console.log(`heap ${(m.heapUsed / MB).toFixed(0)} MB, buffers ${(m.arrayBuffers / MB).toFixed(0)} MB, peak ${(process.resourceUsage().maxRSS / 1024).toFixed(0)} MB, ${world.stats.colliders} colliders`);
if (a.colliders) {
  console.log('street pieces', JSON.stringify(world.props.counts));
  const by = {}; for (const t of map.trees) by[t[2] || 'street'] = (by[t[2] || 'street'] || 0) + 1; console.log('trees asked for', JSON.stringify(by));
}
for (const [k, n] of [...who].sort((x, y) => y[1] - x[1]).slice(0, 14)) console.log(String(n).padStart(9), k);
process.exit(0);
