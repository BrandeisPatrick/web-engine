// The street surface's placed pieces (world/RoadPieces.js place(), standard section 10) on a small grid built by
// RoadNetwork in Node: an avenue crossed by two streets, trees along one kerb, a raster made from the streets' own
// widths. Every piece is decided by a hash of its own position: the same pieces whatever the order the roads and the
// trees come in; covers in the middle of a lane and clear of the junctions, inlets and leaves at the kerb, no inlet
// where a car is parked.
import { RoadNetwork, RBIT } from '../src/world/RoadNetwork.js';
import { place, placeHash } from '../src/world/RoadPieces.js';
import { PIECES } from '../src/world/standard.js';

let failures = 0;
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); };
// x east, z south: the avenue runs west to east along z = 0
const ROADS = [
  { p: [[-600, 0], [-200, 0], [0, 0], [200, 0], [600, 0]], c: 'primary', l: 4, n: 'Main Avenue', x: [1, 2, 3] },
  { p: [[-200, -300], [-200, 0], [-200, 300]], c: 'secondary', l: 2, n: 'West Street', x: [1] },
  { p: [[200, -300], [200, 0], [200, 300]], c: 'residential', n: 'East Street', x: [1] },
];
const net = new RoadNetwork({ roads: structuredClone(ROADS), raster: null, isWater: () => false, surface: null, signals: [[-200, 0]] });
net.prepare(); net.build();
const main = net.list.find((R) => R.name === 'Main Avenue'), hw = main.st.hw;
// road inside a street's width, sidewalk for 3 m beyond it
const raster = { get(x, z) {
  let d = Infinity;
  for (const R of net.list) for (let i = 0; i < R.pts.length - 1; i++) {
    const [ax, az] = R.pts[i], [bx, bz] = R.pts[i + 1], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t) - R.st.hw);
  }
  return d <= 0 ? RBIT.ROAD : d < 3 ? RBIT.SIDEWALK : 0;
} };
const trees = [];
for (let x = -560; x <= 560; x += 9) trees.push({ x, z: hw + 1.4 });
const key = (l) => l.map((p) => `${p.type} ${p.x.toFixed(3)} ${p.z.toFixed(3)} ${p.yaw.toFixed(3)}`).sort().join('\n');
const all = place({ net, raster, trees }), n = (t) => all.filter((p) => p.type.startsWith(t)).length;

check('placeHash: in [0, 1), the same for the same place, another for the next decimetre and the next salt',
  [0, 1, 2, 3].every((k) => { const h = placeHash(12.3, -45.6, k); return h >= 0 && h < 1 && h === placeHash(12.3, -45.6, k) && h !== placeHash(12.4, -45.6, k) && h !== placeHash(12.3, -45.6, k + 7); }));
check('every kind is placed', ['cover', 'valve', 'inlet', 'grit', 'loose', 'drift'].every((t) => n(t) > 0), ['cover', 'valve', 'inlet', 'grit', 'loose', 'drift'].map((t) => `${t} ${n(t)}`).join(', '));
check('the same pieces twice', key(place({ net, raster, trees })) === key(all));
check('the same pieces with the roads and the trees in the other order', key(place({ net: { list: [...net.list].reverse(), segHash: net.segHash }, raster, trees: [...trees].reverse() })) === key(all));
check('covers: false leaves only leaves and grit; litter: false only covers, valves and inlets',
  place({ net, raster, trees, litter: false }).every((p) => /^(cover|valve|inlet)/.test(p.type)) && place({ net, raster, trees, covers: false }).every((p) => /^(drift|loose|grit)/.test(p.type)));
check('every cover and valve lies on the road', all.filter((p) => /^(cover|valve)/.test(p.type)).every((p) => raster.get(p.x, p.z) & RBIT.ROAD));
// the avenue's own covers (not the junctions'): in the middle of a lane, clear of the junctions
const junction = [-200, 200], lw = main.st.laneW, lane = all.filter((p) => p.type.startsWith('cover') && Math.abs(p.z) < hw && junction.every((j) => Math.hypot(p.x - j, p.z) > 3));
const off = lane.map((p) => Math.min(...[0, lw, 2 * lw].map((l) => Math.abs(Math.abs(p.z) - l))));
check('a cover on the avenue is clear of its lines of paint by its collar and more', lane.length > 0 && off.every((d) => d > PIECES.cover.collar + 0.3), `${lane.length} covers, nearest line ${Math.min(...off).toFixed(2)} m`);
check('and clear of the junctions (crossing, stop bar, arrows)', lane.every((p) => junction.every((j) => Math.abs(p.x - j) > PIECES.cover.clear)));
const inlets = all.filter((p) => p.type === 'inlet'), onMain = inlets.filter((p) => Math.abs(Math.abs(p.z) - hw) < 0.01);
check('an inlet lies on a kerb line, short of a junction', inlets.length > 0 && onMain.length > 0 && onMain.every((p) => junction.some((j) => Math.abs(Math.abs(p.x - j) - PIECES.inlet.before) < 15)), `${inlets.length} inlets, ${onMain.length} on the avenue`);
const leaves = all.filter((p) => p.type === 'loose');
check('leaves lie at the kerb the trees stand by, never more than one heap in two metres', leaves.length > 0 && leaves.every((p) => Math.abs(p.z - hw) < 0.01)
  && leaves.every((p, i) => leaves.every((q, j) => i === j || Math.abs(p.x - q.x) > 1)), `${leaves.length} of ${trees.length} trees`);
const at = inlets[0], parked = { x: [at.x + 1], z: [at.z] }, without = place({ net, raster, trees, parked });
check('no inlet where a car is parked; nothing else moves', !without.some((p) => p.type === 'inlet' && p.x === at.x && p.z === at.z)
  && key(without.filter((p) => p.type !== 'grit')) === key(all.filter((p) => p !== at && p.type !== 'grit')));


// ---- a freeway: eastbound along z = -150, on a deck from x = -400 to 400 over a street, an exit ramp leaving at x = 700
const FREE = [
  { p: [[-600, -150], [-400, -150]], c: 'motorway', o: 1, l: 3, n: 'Freeway' },
  { p: [[-400, -150], [-300, -150], [-100, -150], [100, -150], [300, -150], [400, -150]], c: 'motorway', o: 1, l: 3, n: 'Freeway', b: 1, ly: 1 },
  { p: [[400, -150], [700, -150], [1000, -150]], c: 'motorway', o: 1, l: 3, n: 'Freeway' },
  { p: [[700, -150], [800, -140], [880, -110], [920, -60]], c: 'motorway_link', o: 1, l: 1 },
  { p: [[0, -400], [0, -150], [0, 100]], c: 'secondary', l: 2, n: 'Under Street' },
];
const fnet = new RoadNetwork({ roads: structuredClone(FREE), raster: null, isWater: () => false, surface: null, signals: [] });
fnet.prepare(); fnet.build();
const fall = place({ net: fnet, raster: null, trees: [] }), of = (t) => fall.filter((p) => p.type === t);
const deckR = fnet.list.find((R) => R.bridge), fhw = deckR.st.hw, joints = of('joint'), rows = new Map();
for (const p of joints) rows.set(Math.round(p.x), (rows.get(Math.round(p.x)) || 0) + p.s[0] * PIECES.joint.lane);
check('a deck has an expansion joint at each end and every 32 m or so between, each across the whole carriageway, at the deck\'s height',
  rows.has(-400) && rows.has(400) && rows.size === Math.round(800 / PIECES.joint.every) + 1 && [...rows.values()].every((w) => Math.abs(w - 2 * fhw) < 0.01)
  && joints.every((p) => p.y !== undefined && p.g && Math.abs(p.z + 150) < fhw), `${rows.size} joints of ${[...rows.values()][0].toFixed(1)} m, the road ${(2 * fhw).toFixed(1)} m`);
const grates = of('grate');
check('a grate lies in the right shoulder, at the carriageway\'s edge', grates.length > 0 && grates.every((p) => p.z > -150 && p.z < 0), `${grates.length}`);
const sweeps = of('sweep'), mainEdge = sweeps.filter((p) => p.x < 650 && Math.abs(Math.abs(p.z + 150) - fhw) < 0.05);
check('grit is swept to both edges of the freeway, on the deck at the deck\'s height', mainEdge.some((p) => p.z < -150) && mainEdge.some((p) => p.z > -150)
  && sweeps.filter((p) => Math.abs(p.x) < 380 && Math.abs(p.z + 150) < fhw + 1).every((p) => p.y !== undefined), `${sweeps.length} strips`);
check('and never lies in a lane: not along the ramp\'s edge where it runs into the main road', sweeps.every((p) => p.x < 650 || Math.abs(p.z + 150) > fhw - 0.6 || p.x > 1000));
check('a gore holds some', (fnet.goreRows || []).length === 1 && sweeps.some((p) => fnet.goreRows[0].rows.some((r) => Math.hypot(p.x - r[0], p.z - r[1]) < 0.01 || Math.hypot(p.x - r[2], p.z - r[3]) < 0.01)));
check('the same freeway pieces with the roads in the other order', key(place({ net: { list: [...fnet.list].reverse(), segHash: fnet.segHash, deckHash: fnet.deckHash, goreRows: [...fnet.goreRows].reverse() }, raster: null, trees: [] })) === key(fall));

console.log(failures ? `\nroad-pieces: ${failures} FAILED` : '\nroad-pieces: all passed');
process.exit(failures ? 1 : 0);
