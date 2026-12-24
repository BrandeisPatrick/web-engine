#!/usr/bin/env node
// What the combined Atlanta map (city.json, the metro map and its stores) costs a load on the CPU, headless:
// the seconds by MapWorld's phases, the heap after a collection and the process's peak. For before and after a map
// change on one machine (tools/checks/world-load.mjs reads the downtown map only).
//
//   node --import ./test/helpers/dom-shim.mjs tools/atlanta-metro/measure.mjs [--metro=<metro.json.gz>] [--flat]
import fs from 'node:fs';
import v8 from 'node:v8';
import vm from 'node:vm';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { parseArgs, repoRoot } from '../checks/lib.mjs';
import { MapWorld, parseRoadsideKit, unpackMap } from '../../src/world/index.js';
import { prepareAtlanta, ATL_ROADS } from '../../samples/atlanta-drive/dress.js';
import { addCorridors } from '../../samples/atlanta-drive/metro/index.js';
import { wayfinding } from '../../samples/atlanta-drive/metro/places.js';
import { roadsideStores } from '../../samples/atlanta-drive/metro/stores.js';

const a = parseArgs(), MAPS = `${repoRoot}/samples/public/atlanta/map/`;
for (const k of ['info', 'warn']) console[k] = () => {};
v8.setFlagsFromString('--expose-gc');
const gc = vm.runInNewContext('gc'), MB = 1048576;
const file = (p) => { const b = fs.readFileSync(`${repoRoot}/samples/public/${p}`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const read = (f) => unpackMap(JSON.parse(gunzipSync(fs.readFileSync(f))));
const t0 = performance.now();
const metro = read(a.metro || MAPS + 'metro.json.gz');
const map = prepareAtlanta(addCorridors(JSON.parse(fs.readFileSync(MAPS + 'city.json')), metro, wayfinding(metro, true), null,
  roadsideStores(JSON.parse(fs.readFileSync(MAPS + 'sites.json')).sites, true)));
const joined = performance.now() - t0;
const kit = await parseRoadsideKit({ hero: file('roadside/kit-hero.glb'), mid: file('roadside/kit.glb') });
const counts = { roads: map.roads.length, buildings: map.buildings.length, trees: map.trees.length };
const world = new MapWorld({ scene: new THREE.Scene(), renderer: null, terrain: false, physics: true, traffic: false, streaming: false,
  data: { map, farlandUrl: false }, roads: ATL_ROADS, verge: true, ground: { walk: 'atlanta', lawn: true, lots: true }, roadside: { kit, near: true }, edges: { inset: 6 } });
const t1 = performance.now();
await world.load();
const ms = performance.now() - t1;
gc(); gc();
const m = process.memoryUsage();
console.log(JSON.stringify(counts), `joined in ${(joined / 1000).toFixed(1)} s, load ${(ms / 1000).toFixed(1)} s`);
console.log(Object.entries(world.stats.loadPhases).filter(([, v]) => v > 100).map(([k, v]) => `${k} ${(v / 1000).toFixed(1)}`).join(', '));
console.log(`heap ${(m.heapUsed / MB).toFixed(0)} MB, buffers ${(m.arrayBuffers / MB).toFixed(0)} MB, peak ${(process.resourceUsage().maxRSS / 1024).toFixed(0)} MB, ${world.stats.colliders} colliders`);
process.exit(0);
