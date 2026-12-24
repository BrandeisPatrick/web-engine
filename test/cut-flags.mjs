// A city's own word on which freeway ways go down or up (world/Cutting.js canLower, RoadNetwork.js): a way with `up: 1`
// is never lowered into a cutting (a street's deck climbs over it instead), one with `down: 1` is never raised with the
// viaduct it joins, and a street whose bridge crosses the freeway at a shallow angle still leaves it lowered beneath.
// Run: node --import ./test/helpers/dom-shim.mjs test/cut-flags.mjs
import * as THREE from 'three';
import { MapWorld } from '../src/world/index.js';

let failures = 0;
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  (${detail})`); };
const line = (a, b, step = 20) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / step)); return Array.from({ length: n + 1 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]); };

const lay = async (roads) => {
  const map = { meta: { originLat: 41.88, originLon: -87.63 }, bounds: { minX: -1000, minZ: -400, maxX: 1000, maxZ: 400 }, roads: roads.map((r) => ({ f: [0, 0], ...r })), water: [], land: [{ p: [[-1000, -400], [1000, -400], [1000, 400], [-1000, 400]] }], piers: [], parks: [], parking: [], plazas: [], buildings: [], trees: [], rail: [], pois: [] };
  const world = new MapWorld({ scene: new THREE.Scene(), renderer: null, terrain: false, data: { map, farlandUrl: false }, traffic: false, streaming: false, physics: false, filler: false, roads: { bridgeRules: true, cut: {} } });
  const log = console.log; console.log = () => {}; await world.load(() => {}); console.log = log;
  return world;
};
/** The height a car on the freeway stands at, at (x, z) of the map (from: looked for from there down). */
const h = (world, x, z, from) => ({ y: world.getGroundHeight(x - world.offset.x, z - world.offset.z, from, 0.35) });
const show = (v) => (v ? `${v.y.toFixed(2)} m` : 'no road');
const street = (dx, z = 30) => { const at = (t) => [dx * t, z * t]; return [{ p: line(at(-150 / z), at(-1)), c: 'secondary' }, { p: line(at(-1), at(1), 12), c: 'secondary', b: 1, ly: 1 }, { p: line(at(1), at(150 / z)), c: 'secondary' }]; };
const freeway = (o) => ({ p: line([-900, 3], [900, 3], 23), c: 'motorway', l: 3, o: 1, ...o });

const low = h(await lay([freeway({}), ...street(0)]), 0, 0, -3), kept = h(await lay([freeway({ up: 1 }), ...street(0)]), 0, 0, 1);
check('a freeway under a street\'s bridge goes down', low.y < -4, show(low));
check('the same way with up: 1 stays on the ground', Math.abs(kept.y) < 0.3, show(kept));
const slant = h(await lay([freeway({}), ...street(24, 10)]), 0, 0, -3);
check('a street\'s bridge crossing at 23 degrees leaves it lowered', slant.y < -4, show(slant));
// the freeway's own deck coming down to the street's height over the lowered one: a barrier's collider on both edges
{
  const world = await lay([freeway({}), ...street(0), { p: line([300, -150], [300, -24]), c: 'motorway_link', up: 1, o: 1, l: 1 }, { p: line([300, -24], [300, 24], 12), c: 'motorway_link', up: 1, o: 1, l: 1, b: 1, ly: 1 }, { p: line([300, 24], [300, 150]), c: 'motorway_link', up: 1, o: 1, l: 1 }]);
  const R = world.net.roads.find((r) => r.bridge && r.src.c === 'motorway_link'), k = R ? R.dpts.findIndex((p) => Math.abs(p[1] + world.offset.z - 0) < 7) : -1, y = R ? R.hs[k] : NaN, out = [];
  const edge = [-1, 1].map((sg) => world.colliders.query(300 - world.offset.x + sg * (R.st.hw + 0.3), -world.offset.z, 0.5, out).some((b) => b.maxY > y + 0.5 && b.minY < y + 0.5) && (out.length = 0, true));
  check('a ramp\'s deck over the lowered freeway has a barrier on each edge', edge.every(Boolean), `deck ${y.toFixed(2)} m, ${edge}`);
}
// a viaduct over a street, the freeway going on from its end as a second bridge of the map's own
const via = (o) => [{ p: line([-900, 0], [-60, 0]), c: 'motorway', l: 3, o: 1 }, { p: line([-60, 0], [60, 0]), c: 'motorway', l: 3, o: 1, b: 1, ly: 1 }, { p: line([60, 0], [300, 0]), c: 'motorway', l: 3, o: 1, ...o }, { p: line([300, 0], [900, 0]), c: 'motorway', l: 3, o: 1 }, { p: line([4, -207], [4, 200], 27), c: 'secondary' }];
const up = h(await lay(via({})), 80, 0, 30), down = h(await lay(via({ down: 1 })), 80, 0, 30);
check('a freeway beside its viaduct over a street climbs down past its end', up.y > 2 && up.y < 5, show(up));
check('the same way with down: 1 stays on the ground', Math.abs(down.y) < 0.3, show(down));
if (failures) { console.log(`${failures} failed`); process.exit(1); }
console.log('All passed.');
