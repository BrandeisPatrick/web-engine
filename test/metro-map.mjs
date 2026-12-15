// The synthetic metro map (test/fixtures/metro-map.mjs), the input of tools/checks/map-scale.mjs: the same seed gives
// the same map, and a small one keeps Atlanta's densities (buildings and road length a km2) within a fifth.
import { metroMap } from './fixtures/metro-map.mjs';
import { polylineLength } from '../src/world/geom.js';

let failures = 0;
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); };
const a = metroMap({ km2: 4, seed: 3 }), b = metroMap({ km2: 4, seed: 3 }), c = metroMap({ km2: 4, seed: 4 });
check('the same seed gives the same map', JSON.stringify(a) === JSON.stringify(b));
check('another seed gives another map', JSON.stringify(a) !== JSON.stringify(c));
const km2 = (a.bounds.maxX - a.bounds.minX) * (a.bounds.maxZ - a.bounds.minZ) / 1e6;
const bld = a.buildings.length / km2, road = a.roads.reduce((s, r) => s + polylineLength(r.p), 0) / 1000 / km2;
check('buildings a km2 near Atlanta\'s 352', bld > 280 && bld < 420, bld.toFixed(0));
check('road km a km2 near Atlanta\'s 24.5', road > 19.5 && road < 29.5, road.toFixed(1));
check('every road has two points and every building three', a.roads.every((r) => r.p.length >= 2) && a.buildings.every((q) => q.p.length >= 3));
if (failures) { console.log(`${failures} failed`); process.exit(1); }
