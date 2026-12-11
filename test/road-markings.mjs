// Road markings read from the map (world/RoadMarkings.js, standard rule 1.6) on a small synthetic grid built by
// RoadNetwork in Node: a two-way primary avenue crossed by a signalised secondary street, a two-way side street, a
// one-way street and a ramp ending on it. Each approach's turns and control, the hatched box (New York's style only),
// the bus lane and crosswalk style by street, and the codes reaching the ribbon's aRoad4.
import { RoadNetwork } from '../src/world/RoadNetwork.js';

let failures = 0;
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); };
// x east, z south: the avenue runs west to east along z = 0
const ROADS = [
  { p: [[-300, 0], [-100, 0], [0, 0], [50, 0], [100, 0], [300, 0]], c: 'primary', l: 4, n: 'Main Avenue', x: [1, 2, 3, 4] },
  { p: [[0, -200], [0, 0], [0, 200]], c: 'secondary', l: 4, n: 'Cross Street', x: [1] },
  { p: [[100, -150], [100, 0], [100, 150]], c: 'residential', n: 'Side Street', x: [1] },
  { p: [[-100, 150], [-100, 0], [-100, -150]], c: 'residential', o: 1, n: 'One Way', x: [1] },  // northbound
  { p: [[50, 120], [50, 0]], c: 'primary_link', o: 1, x: [1] },                               // a slip road onto the avenue
];
const build = (markings) => {
  const net = new RoadNetwork({ roads: structuredClone(ROADS), raster: null, isWater: () => false, surface: null, signals: [[0, 0]], markings });
  net.prepare(); net.build();
  return { net, way: (n) => net.roads.find((R) => R.r.n === n), ramp: net.roads.find((R) => R.st.link) };
};
const turns = (c) => c % 8, ctl = (c) => Math.floor(c / 8) % 4, box = (c) => Math.floor(c / 32);

const { net, way, ramp } = build('nyc');
const main = way('Main Avenue'), one = way('One Way'), side = way('Side Street'), cross = way('Cross Street');
const it = (R, x, z = 0) => R.ints.find((q) => R.pts[q.i][0] === x && R.pts[q.i][1] === z);
// the one-way street northbound: from the avenue eastbound only left (north) and straight on, westbound straight and right
const m1 = it(main, -100);
check('avenue at the one-way street: eastbound left + straight, westbound straight + right, no stop bar', turns(m1.a) === 3 && turns(m1.b) === 6 && ctl(m1.a) === 0 && ctl(m1.b) === 0, `a ${m1.a}, b ${m1.b}`);
const o1 = it(one, -100);
check('one-way street meeting the avenue: every turn, a stop bar; nothing for the other direction', turns(o1.a) === 7 && ctl(o1.a) === 1 && o1.b === 0, `a ${o1.a}, b ${o1.b}`);
const s1 = it(side, 100), m3 = it(main, 100);
check('side street stops at the avenue (rank), the avenue does not', ctl(s1.a) === 1 && ctl(s1.b) === 1 && ctl(m3.a) === 0 && ctl(m3.b) === 0);
const r1 = ramp.ints[0];
check('the slip road ends in a yield line, turning left or right', ctl(r1.a) === 2 && turns(r1.a) === 5 && r1.b === 0, `a ${r1.a}`);
const m0 = it(main, 0), c0 = it(cross, 0);
check('signalised crossing: every approach a stop bar', [m0.a, m0.b, c0.a, c0.b].every((c) => ctl(c) === 1));
check('New York: the signalised crossing of two main streets is hatched (box 1), nothing else', net.markBoxes.length === 1 && [m0.a, m0.b, c0.a, c0.b].every((c) => box(c) === 1)
  && net.roads.every((R) => R.ints.every((q) => q === m0 || q === c0 || (box(q.a) === 0 && box(q.b) === 0))), `${net.markBoxes.length} boxes`);
const B = net.markBoxes[0];
check('the box sits on the junction, inside both streets\' paving', B && B.x === 0 && B.z === 0 && B.hu > 0 && B.hu < cross.st.hw && B.hv > 0 && B.hv < main.st.hw, B && `${B.hu.toFixed(2)} x ${B.hv.toFixed(2)}`);
check('New York: a bus lane on the two-way primary of 4 lanes only; ladder crosswalks', main.use === 3 && cross.use === 2 && side.use === 2 && one.use === 2, `uses ${[main, cross, side, one].map((R) => R.use)}`);
// the codes reach the ribbon: aRoad4 holds the next junction's a, the previous one's b and the use
const codes = new Set(), seen = new Set(), uses = new Set(), r4 = net.paving.drain(-Infinity, -Infinity, Infinity, Infinity).values('r4');
for (const R of net.roads) for (const q of R.ints) { codes.add(q.a); codes.add(q.b); }
for (let i = 0; i < r4.length; i += 3) { seen.add(r4[i]); seen.add(r4[i + 1]); uses.add(r4[i + 2]); }
check('the ribbon carries every junction code and the street uses', [...codes].every((c) => seen.has(c)) && uses.has(3) && uses.has(2), `${seen.size} codes, uses ${[...uses]}`);

const atl = build('atlanta'), def = build('default');
check('Atlanta: continental bars on main streets, two lines on the rest; no bus lane, no box', atl.way('Main Avenue').use === 0 && atl.way('Cross Street').use === 0 && atl.way('Side Street').use === 4 && atl.net.markBoxes.length === 0);
check('default style: continental bars everywhere, no box', def.net.roads.every((R) => !R.use) && def.net.markBoxes.length === 0 && def.net.roads.every((R) => R.ints.every((q) => box(q.a) === 0)));

if (failures) { console.log(`\n${failures} failed`); process.exit(1); }
console.log('\nroad-markings: all passed');
