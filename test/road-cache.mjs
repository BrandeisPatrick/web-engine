// The road cache's addressing and updates (world/RoadCache.js), no GPU: a level kept as a texture of world grid cells
// (each texel holding the cell drawn into it) through a long run of camera moves, from steps under a texel to jumps
// past the level; after each, every texel of the level around the camera holds its own cell (cacheStrips draws all
// that came in, wrapRect places it without wrapping); mip 1 halves every strip exactly; the cell index (roadCells,
// cellRuns) reaches every triangle that touches a strip, keeps each triangle once, and merges a row's cells.
import * as THREE from 'three';
import { RC, cacheStrips, wrapRect, roadCells, cellRuns } from '../src/world/RoadCache.js';

let failures = 0;
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); };
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

{ // a level of n texels, STEP s, camera moves of every size
  const n = 64, s = 8, h = n / 2, md = (v) => ((v % n) + n) % n;
  const tex = new Float64Array(n * n).fill(NaN), at = (x, y) => tex[md(y) * n + md(x)];
  let c = null, bad = 0, wrapped = 0, odd = 0, drawn = 0, cx = 3.2, cy = -7.9;
  for (let i = 0; i < 400; i++) {
    const r = rnd(), d = r < 0.6 ? 2 : r < 0.9 ? 12 : 90; // small steps, strips, jumps past the level
    cx += (rnd() - 0.5) * d; cy += (rnd() - 0.5) * d;
    if (c && Math.abs(cx - c.x) < s && Math.abs(cy - c.y) < s) continue;
    const b = { x: s * Math.round(cx / s), y: s * Math.round(cy / s) };
    for (const q of cacheStrips(c, b, n)) {
      if (q.some((v) => v % 2)) odd++;
      for (const [x0, x1, y0, y1, tx, ty] of wrapRect(q, n)) {
        if (tx + x1 - x0 > n || ty + y1 - y0 > n) wrapped++;
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { tex[(ty + y - y0) * n + tx + x - x0] = y * 1e6 + x; drawn++; }
      }
    }
    c = b;
    for (let y = b.y - h; y < b.y + h; y++) for (let x = b.x - h; x < b.x + h; x++) if (at(x, y) !== y * 1e6 + x) bad++;
    if (Math.abs(cx - c.x) > s / 2 + 1e-9 || Math.abs(cy - c.y) > s / 2 + 1e-9) bad++;
  }
  check('every texel of the level holds its own cell after each move (400 moves, steps to jumps)', bad === 0, `${bad} wrong`);
  check('no piece wraps the texture', wrapped === 0, `${wrapped}`);
  check('every strip has even bounds (mip 1 halves it exactly)', odd === 0, `${odd}`);
  check('the moves redrew less than a whole level each on average', drawn / 400 < n * n, `${(drawn / 400).toFixed(0)} texels a move`);
}

check('a level the camera left (no centre) is drawn whole', JSON.stringify(cacheStrips(null, { x: 32, y: -64 }, 1024)) === JSON.stringify([[-480, 544, -576, 448]]));
check('a diagonal step: one column strip, one row strip', cacheStrips({ x: 0, y: 0 }, { x: 32, y: -32 }, 1024).length === 2);
check('the origin (a whole tiling of the last level) is a whole tiling of every level', [...Array(RC.levels).keys()].every((k) => {
  const O = RC.size * RC.texel * 2 ** (RC.levels - 1), t = RC.texel * 2 ** k;
  return Number.isInteger(O / (RC.size * t));
}));

{ // the cell index on a random soup of road-like triangles
  const P = [], I = [];
  for (let i = 0; i < 3000; i++) {
    const x = (rnd() - 0.5) * 600, z = (rnd() - 0.5) * 600, a = rnd() * Math.PI, L = rnd() < 0.05 ? 90 : 2 + rnd() * 12, w = 0.5 + rnd() * 3;
    const v = P.length / 3;
    P.push(x, 1, z, x + Math.cos(a) * L, 1.2, z + Math.sin(a) * L, x - Math.sin(a) * w, 0.9, z + Math.cos(a) * w);
    I.push(v, v + 1, v + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
  const mw = new THREE.Matrix4().makeTranslation(40, 0, -25), C = roadCells(g, mw);
  const tri = (j) => [0, 1, 2].map((q) => new THREE.Vector3().fromBufferAttribute(g.attributes.position, C.index[3 * j + q]).applyMatrix4(mw));
  const sorted = [...C.index].sort((p, q) => p - q);
  check('every triangle kept once in the cell index', sorted.every((v, i) => v === i), `${C.index.length} indices`);
  check('the height range of the road', Math.abs(C.y0 - 0.9) < 1e-5 && Math.abs(C.y1 - 1.2) < 1e-5);
  let missed = 0, rects = 0, runs = 0;
  for (let r = 0; r < 300; r++) {
    const x0 = (rnd() - 0.5) * 700, z0 = (rnd() - 0.5) * 700, x1 = x0 + 0.5 + rnd() * (rnd() < 0.5 ? 4 : 250), z1 = z0 + 0.5 + rnd() * (rnd() < 0.5 ? 4 : 250);
    const R = cellRuns(C, x0, x1, z0, z1), inRun = (j) => R.some(([s, n]) => 3 * j >= s && 3 * j < s + n);
    runs += R.length; rects++;
    for (let j = 0; j < C.index.length / 3; j++) {
      const v = tri(j), bx0 = Math.min(...v.map((p) => p.x)), bx1 = Math.max(...v.map((p) => p.x)), bz0 = Math.min(...v.map((p) => p.z)), bz1 = Math.max(...v.map((p) => p.z));
      if (bx1 >= x0 && bx0 <= x1 && bz1 >= z0 && bz0 <= z1 && !inRun(j)) missed++;
    }
  }
  check('every triangle that reaches a strip is in its runs (300 strips)', missed === 0, `${missed} missed`);
  check('neighbouring cells merge into runs', runs / rects < 40, `${(runs / rects).toFixed(1)} runs a strip`);
}

if (failures) { console.log(`\n${failures} failed`); process.exit(1); }
console.log('\nroad-cache: all passed');
