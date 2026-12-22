// What a car meets on the freeways, lane by lane, on the graph the traffic drives (world/TrafficSim.js): every lane of
// every freeway and ramp, and every path from one to the next, is clear by half a car (REACH) from just over the road up to
// a car's roof, whatever put the thing there (a wall, a barrier, a rail, a pole, a pier, a building), and has the standard's
// clear height under every deck over it, ramps and decks of the road's own name included. No path between two one-way
// freeways turns back, no freeway lane ends in nothing. The walls stand as a game has them (helpers/wall-kit.mjs).
// Run with the canvas shim: node --import ./test/helpers/dom-shim.mjs test/freeway-lanes.mjs [--city= --map= --terrain=]
import fs from 'node:fs';
import { parseRoadsideKit, TrafficSim } from '@vibe/engine/world';
import { BRIDGE } from '../src/world/standard.js';
import { isFreeway } from '../src/world/Cutting.js';
import { mapCities } from './helpers/cities.mjs';
import { wallKit } from './helpers/wall-kit.mjs';
import { hills } from '../tools/checks/hills.mjs';
import { cityWorld } from '../tools/checks/lib.mjs';

const EDGE = 40;                                     // m from the map's outline where a freeway may end
const REACH = 1.0, FROM = 0.2, ROOF = 1.9, STEP = 2; // m: half a car, over the road from, to; between two samples of a lane
const OWN = 0.5;                                     // m a lane's height may lie under the deck it runs on (sampled every few metres)
const LOW = 0.15;                                    // m a deck may miss its clear height by (world-bridges.mjs)
/** Known places: [bake x, z, radius, what, why]. `lane`: something within REACH, `deck`: a deck under its clear height. */
const KNOWN = {
  lane: [
    [-1139, 6216, 4, 'Metropolitan Parkway ramp', 'a 0.6 m post 0.86 m off the lane at the nose: only the corner of its box'],
    [222, -9330, 6, 'Roswell Road ramp', 'a building of the map 0.97 m off the lane: only the corner of its box'],
    [7779, -2480, 6, 'East Ponce de Leon Avenue ramp', 'a building of the map 0.94 m off the lane: only the corner of its box'],
  ],
  deck: [
    [520, -422, 8, 'a ramp under Ralph McGill Boulevard', 'the 35 m bridge comes down to its junction 13 m on: 2.3 m clear, a car passes, a lorry does not'],
    [-510, 6290, 6, 'Interstate 75 under Cleveland Avenue', 'the corner of the bridge, in the foot of its ramp: 3 cm short'],
  ],
};

let failures = 0;
const check = (name, ok, got = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${got !== '' ? `  (${got})` : ''}`); };
const file = (p) => { const b = fs.readFileSync(new URL(`../samples/public/${p}`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const kit = await parseRoadsideKit({ hero: file('roadside/kit-hero.glb'), mid: file('roadside/kit.glb') });
const log = console.log;
for (const k of ['info', 'warn']) console[k] = () => {};

for (const { city, map } of mapCities(['atlanta'])) {
  console.log = () => {};
  const { world } = await cityWorld(city, undefined, { map, ground: hills, edges: false, roads: { viaduct: true }, roadside: { kit, dressed: true, interstate: true }, walls: { kit: await wallKit(), near: false } });
  const net = world.net, o = world.offset;
  const sim = new TrafficSim({ roads: TrafficSim.roadsFrom(net), count: 1, groundAt: (x, z, y) => world.getGroundHeight(x, z, y) });
  sim.build();
  console.log = log;
  const lanes = sim.lanes, freeway = (l) => /^motorway/.test(l.edge?.st.base || ''), main = (l) => l.edge?.st.base === 'motorway' && !l.edge.st.link && !l.off;
  const at = (x, z) => `${(x + o.x).toFixed(1)},${(z + o.z).toFixed(1)}`;
  // at the edge of the map a freeway ends, behind a barrier across it: what is found there is counted, not judged
  const atEdge = (x, z) => { for (let a = 0; a < 8; a++) if (!world.isCharted(x + EDGE * Math.cos((a * Math.PI) / 4), z + EDGE * Math.sin((a * Math.PI) / 4))) return true; return false; };
  let edge = 0;
  const known = (list, x, z) => list.find((k) => Math.hypot(x + o.x - k[0], z + o.z - k[1]) < k[2]);
  const name = (l) => (l.conn ? `${lanes[l.src].edge.name || 'ramp'} > ${lanes[l.dst].edge.name || 'ramp'}` : `${l.edge.name || 'ramp'} lane ${l.k + 1} of ${l.n}`);

  let nLanes = 0, nJoins = 0, points = 0, decks = 0;
  const hits = new Map(), low = new Map(), seen = new Set(), near = [];
  const put = (m, key, v, less) => { const q = m.get(key); if (!q || less(v, q)) m.set(key, v); };
  for (const l of lanes) {
    if (l.off || !(l.conn ? freeway(lanes[l.src]) && freeway(lanes[l.dst]) : freeway(l))) continue;
    if (l.conn) nJoins++; else nLanes++;
    for (let i = 1; i < l.x.length; i++) {
      const dx = l.x[i] - l.x[i - 1], dz = l.z[i] - l.z[i - 1], d = Math.hypot(dx, dz);
      for (let s = 0; s < d; s += STEP) {
        const x = l.x[i - 1] + (dx * s) / d, z = l.z[i - 1] + (dz * s) / d, u = Math.min(l.hy.length - 1, (l.cum[i - 1] + s) * l.hk), k = Math.floor(u), y = l.hy[k] + ((l.hy[k + 1] ?? l.hy[k]) - l.hy[k]) * (u - k);
        points++; near.length = 0;
        for (const b of world.colliders.query(x, z, REACH, near)) {
          if (!(b.maxY > y + FROM && b.minY < y + ROOF)) continue;
          const gap = Math.hypot(Math.max(b.minX - x, 0, x - b.maxX), Math.max(b.minZ - z, 0, z - b.maxZ));
          if (gap >= REACH) continue;
          if (atEdge(x, z)) { edge++; continue; }
          const e = known(KNOWN.lane, x, z);
          if (e) seen.add(e); else put(hits, `${name(l)} ${Math.round(x / 40)},${Math.round(z / 40)}`, { x, z, gap, kind: b.kind }, (a, b) => a.gap < b.gap);
        }
        net.deckHash.forEachNear(x, z, 0, (sg, t, lat) => {
          const h = sg.ha + (sg.hb - sg.ha) * t + 0.05, R = sg.road;
          if (Math.abs(lat) > sg.hw || h < y + OWN) return; // (the deck it runs on)
          decks++;
          const clear = h - (isFreeway(R.src) ? BRIDGE.depth.freeway : BRIDGE.depth.other) - y; // (a street's deck over a freeway, a trunk road's too: standard 2.1c)
          if (clear >= BRIDGE.clear.road - LOW) return;
          if (atEdge(x, z)) { edge++; return; }
          const e = known(KNOWN.deck, x, z);
          if (e) seen.add(e); else put(low, `${name(l)} ${R.r.n || R.st.cls} ${Math.round(x / 60)},${Math.round(z / 60)}`, { x, z, clear, over: R.r.n || R.st.cls }, (a, b) => a.clear < b.clear);
        });
      }
    }
  }
  const worst = (m, f, k) => [...m].sort((a, b) => a[1][k] - b[1][k]).slice(0, 12).map(f).join('; ');
  check(`${city}: the scan has lanes, paths and decks to look at`, nLanes > 100 && nJoins > 100 && points > 1000 && decks > 100, `${nLanes} lanes, ${nJoins} paths, ${points} points, ${decks} under a deck`);
  check(`${city}: nothing stands within ${REACH.toFixed(1)} m of a freeway lane's centre`, !hits.size, `${hits.size} places ${worst(hits, ([k, v]) => `${k.replace(/ \S+$/, '')} at ${at(v.x, v.z)} ${v.gap.toFixed(2)} m (kind ${v.kind})`, 'gap')}`);
  check(`${city}: every deck over a freeway lane leaves ${BRIDGE.clear.road.toFixed(1)} m clear`, !low.size, `${low.size} places ${worst(low, ([k, v]) => `${k.replace(/ \S+$/, '')} at ${at(v.x, v.z)} under ${v.over} ${v.clear.toFixed(2)} m`, 'clear')}`);

  // the graph (the rule of test/browser/atlanta-city.mjs, over the whole map)
  const back = [], parallel = [], ends = lanes.filter((l) => main(l) && !l.outs.length), dead = ends.filter((l) => !atEdge(l.x.at(-1), l.z.at(-1)));
  let through = 0;
  for (const c of lanes) {
    if (!c.conn) continue;
    const a = lanes[c.src], b = lanes[c.dst];
    if (!main(a) || !main(b) || !a.edge.st.oneway || !b.edge.st.oneway) continue;
    through++;
    const n = a.x.length, dx = a.x[n - 1] - a.x[n - 2], dz = a.z[n - 1] - a.z[n - 2];
    for (let i = 1; i < c.x.length; i++) if ((c.x[i] - c.x[i - 1]) * dx + (c.z[i] - c.z[i - 1]) * dz <= 0) { back.push(`${name(c)} at ${at(c.x[0], c.z[0])} (${c.turn})`); break; }
    if (c.node.ends.length === 2 && a.n === b.n && c.turn === 'S') for (const q of c.lz) if (q.lane.edge === a.edge || q.lane.edge === b.edge) parallel.push(at(c.x[0], c.z[0]));
  }
  check(`${city}: no path between two one-way freeways turns back`, through > 100 && !back.length, `${through} paths, ${back.length} turn back ${back.slice(0, 6).join('; ')}`);
  check(`${city}: no path crosses the lane beside it`, !parallel.length, `${parallel.length} ${parallel.slice(0, 6).join('; ')}`);
  check(`${city}: no freeway lane ends in nothing`, !dead.length, `${dead.length} ${dead.slice(0, 6).map((l) => `${name(l)} at ${at(l.x.at(-1), l.z.at(-1))}`).join('; ')}`);
  log(`      at the map's edge, not judged: ${edge} points, ${ends.length - dead.length} lanes that end`);
  for (const [what, list] of Object.entries(KNOWN)) for (const k of list) log(`      known (${what}): ${k[0]},${k[1]} ${k[3]}: ${k[4]}${seen.has(k) ? '' : ' [not met on this map]'}`);
}
if (failures) { log(`\n${failures} failed`); process.exit(1); }
log('\nThe freeway lanes are clear.');
