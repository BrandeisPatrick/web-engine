// Headless checks for the van liveries (src/world/Liveries.js): the data (at least 24, ids unique, colours valid, only
// known layouts and marks, every van body fits at least 8), the picker (deterministic, weighted: plain vans the most
// common kind, no company over a tenth of a body's vans), the cells once the real van files register (one per body and
// livery that fits it, within the atlas, the far level's average colour filled), the instance colour that carries the
// cell (traffic and createCarVisual), and the count of distinct van looks (body x livery). Run: node test/liveries.mjs
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { LIVERIES, LIVERY_BODIES, LIVERY_CELLS, pickLivery, liveryHash, liveryColor, liveryCell, liveryUniforms } from '../src/world/Liveries.js';
import { registerVehicleModel } from '../src/world/VehicleModel.js';
import { createCarVisual } from '../src/world/CarVisual.js';
import { TrafficSim, TRAFFIC_TYPES } from '../src/world/TrafficSim.js';

let failures = 0;
const check = (name, ok, got = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${got !== '' ? `: ${got}` : ''}`); };
const LAYOUTS = ['plain', 'stripes', 'skirt', 'band', 'swoosh', 'split'];
const MARKS = ['arrow', 'chevron', 'leaf', 'bolt', 'drop', 'wave', 'key', 'ring', 'sun', 'bubble', 'house'];

// the data
check('at least 24 liveries', LIVERIES.length >= 24, LIVERIES.length);
check('ids unique', new Set(LIVERIES.map((l) => l.id)).size === LIVERIES.length);
check('names unique', new Set(LIVERIES.map((l) => l.name)).size === LIVERIES.length);
const hex = /^#[0-9a-f]{6}$/;
check('colours are #rrggbb', LIVERIES.every((l) => ['paint', 'accent', 'accent2', 'panel', 'ink'].every((k) => hex.test(l[k]))), LIVERIES.filter((l) => !['paint', 'accent', 'accent2', 'panel', 'ink'].every((k) => hex.test(l[k]))).map((l) => l.id).join(' '));
check('layouts from the set', LIVERIES.every((l) => LAYOUTS.includes(l.layout)));
check('marks from the set (or none on plain vans)', LIVERIES.every((l) => (l.plain ? l.mark === null : MARKS.includes(l.mark))));
check('a company has a name line, a plain van at most a door text', LIVERIES.every((l) => (l.plain ? l.lines.length <= 1 : l.lines.length >= 1)));
check('every livery fits a known body', LIVERIES.every((l) => l.fits.length && l.fits.every((b) => LIVERY_BODIES.includes(b))));
check('at least three plain liveries', LIVERIES.filter((l) => l.plain).length >= 3);
for (const b of LIVERY_BODIES) check(`${b}: at least 8 liveries fit`, LIVERIES.filter((l) => l.fits.includes(b)).length >= 8, LIVERIES.filter((l) => l.fits.includes(b)).length);
check('a shuttle livery only on the shuttle', LIVERIES.filter((l) => /shuttle/.test(l.kind)).every((l) => l.fits.join() === 'van-shuttle'));

// the picker
check('no livery for a body that is not a van', pickLivery('sedan', 0.5) === null);
const N = 20000;
for (const b of LIVERY_BODIES) {
  const n = new Map();
  for (let id = 0; id < N; id++) { const l = pickLivery(b, liveryHash(11, id)); n.set(l, (n.get(l) || 0) + 1); }
  const plain = [...n].filter(([l]) => l.plain).reduce((a, [, c]) => a + c, 0) / N;
  const top = Math.max(...[...n].filter(([l]) => !l.plain).map(([, c]) => c)) / N;
  check(`${b}: every fitting livery picked`, n.size === LIVERIES.filter((l) => l.fits.includes(b)).length, n.size);
  check(`${b}: plain vans 35..65 % of the picks`, plain > 0.35 && plain < 0.65, plain.toFixed(3));
  check(`${b}: no company over 10 % of the picks`, top < 0.1, top.toFixed(3));
  check(`${b}: a plain livery picked more often than any company`, Math.min(...[...n].filter(([l]) => l.plain).map(([, c]) => c)) / N > top, '');
}
check('liveryHash deterministic, in [0, 1)', liveryHash(11, 42) === liveryHash(11, 42) && liveryHash(11, 42) !== liveryHash(12, 42) && liveryHash(7, 3) >= 0 && liveryHash(7, 3) < 1);

// the cells: the real van files
const DIR = new URL('../samples/public/vehicles/', import.meta.url);
const glb = (t, l) => { const b = readFileSync(new URL(`${t}/${l}.glb`, DIR)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
for (const t of LIVERY_BODIES) await registerVehicleModel(t, { hero: glb(t, 'hero'), mid: glb(t, 'mid'), far: glb(t, 'far') });
let looks = 0;
const cells = new Set();
for (const b of LIVERY_BODIES) for (const l of LIVERIES) if (l.fits.includes(b)) { looks++; cells.add(liveryCell(b, l)); }
check('one cell per (body, fitting livery), inside the atlas', cells.size === looks && !cells.has(-1) && Math.max(...cells) < LIVERY_CELLS, `${cells.size} cells of ${LIVERY_CELLS}`);
check('no cell for a livery that does not fit', liveryCell('van-shuttle', LIVERIES.find((l) => l.id === 'swiftline')) === -1);
const A = liveryUniforms.uLivAvg.value;
check('far level: every cell has an average colour', [...cells].every((c) => A[c * 3] + A[c * 3 + 1] + A[c * 3 + 2] > 0));
console.log(`distinct van looks (body x livery): ${looks}`);
check('more than 20 distinct van looks', looks > 20, looks);

// the instance colour: paint + 2 x (cell + 1) in red, decoded by the vehicle material
const sw = LIVERIES.find((l) => l.id === 'swiftline'), c = liveryColor('van-cargo-high', sw), p = new THREE.Color(sw.paint);
const k = Math.floor(c.r / 2);
check('liveryColor: the cell in red, the paint intact', k === liveryCell('van-cargo-high', sw) + 1 && Math.abs(c.r - 2 * k - p.r) < 1e-6 && c.g === p.g && c.b === p.b);
const v = createCarVisual('van-cargo-high', { livery: 'swiftline' }), vc = new THREE.Color();
v.body.getColorAt(0, vc);
check('createCarVisual({ livery }): the body instance carries the cell', Math.abs(vc.r - c.r) < 1e-5 && Math.abs(vc.g - c.g) < 1e-6);
v.setColor(0xffffff); v.body.getColorAt(0, vc);
check('setColor keeps the livery', Math.floor(vc.r / 2) === k && Math.abs(vc.r - 2 * k - 1) < 1e-6);
let threw = false; try { createCarVisual('van-shuttle', { livery: 'swiftline' }); } catch { threw = true; }
check('createCarVisual: a livery that does not fit throws', threw);
v.dispose();

// traffic: vans get a livery by a stable hash of the vehicle; the same seed, the same liveries
const sim = (seed) => {
  const s = new TrafficSim({ seed, count: 200, mix: { 'van-cargo-high': 0.1, 'van-cargo-low': 0.1, 'van-shuttle': 0.1 } });
  s._buildVehicles();
  return s.vehicles.filter((x) => /^van-/.test(TRAFFIC_TYPES[x.type].name)).map((x) => x.rgb[0]);
};
const a = sim(11), b2 = sim(11);
check('traffic: vans in the mix', a.length > 30, a.length);
check('traffic: every van has a livery cell', a.every((r) => r >= 2), a.filter((r) => r < 2).length);
check('traffic: the same seed gives the same liveries', a.join() === b2.join());
check('traffic: at least 12 different looks among them', new Set(a.map((r) => Math.floor(r / 2))).size >= 12, new Set(a.map((r) => Math.floor(r / 2))).size);

console.log(failures ? `\n${failures} check(s) FAILED` : '\nall checks passed');
process.exit(failures ? 1 : 0);
