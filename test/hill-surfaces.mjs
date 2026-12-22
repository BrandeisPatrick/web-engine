// The road surface on hilly ground, drawn with few triangles: a road's ribbon (RoadNetwork.ribbon) and a car park
// (DrapeFlat.js) stay close to the ground, cover exactly their outline, and have no gap: no corner of one triangle
// lies on another's side.
import assert from 'node:assert/strict';
import './helpers/dom-shim.mjs';
import { drapeFlat } from '../src/world/DrapeFlat.js';
import { drapePolygon, sampleLevel } from '../src/world/Terrain.js';
import { RoadNetwork } from '../src/world/RoadNetwork.js';

const area = (P, T) => T.reduce((s, [a, b, c]) => s + Math.abs((P[b][0] - P[a][0]) * (P[c][2] - P[a][2]) - (P[c][0] - P[a][0]) * (P[b][2] - P[a][2])) / 2, 0);
/** Corners that lie strictly inside a triangle's side, seen from above. */
function gaps(P, T) {
  const at = new Map(); for (const p of P) at.set(p.map((v) => v.toFixed(4)).join(), p);
  let n = 0;
  for (const t of T) for (let e = 0; e < 3; e++) {
    const a = P[t[e]], b = P[t[(e + 1) % 3]], dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz); if (L < 1e-6) continue;
    for (const p of at.values()) {
      const u = ((p[0] - a[0]) * dx + (p[2] - a[2]) * dz) / L; if (u < 1e-3 || u > L - 1e-3) continue;
      if (Math.abs((p[0] - a[0]) * dz - (p[2] - a[2]) * dx) / L < 1e-4) n++;
    }
  }
  return n;
}
const offGround = (P, T, ground) => { // the most a triangle leaves the ground, at points over it
  let most = 0;
  for (const [a, b, c] of T) for (let i = 0; i <= 6; i++) for (let j = 0; i + j <= 6; j++) {
    const u = i / 6, v = j / 6, w = 1 - u - v, m = (k) => P[a][k] * u + P[b][k] * v + P[c][k] * w;
    most = Math.max(most, Math.abs(m(1) - ground(m(0), m(2))));
  }
  return most;
};

// ---- car parks: a slope, even in the west, with a bank and rough ground in the east
const cell = 5, nx = 65, nz = 49, hill = (x, z) => 0.04 * x + 0.02 * z + (x > 120 ? 0.0011 * (x - 120) ** 2 : 0) + (x > 230 && z > 120 ? 0.2 * Math.sin(x) * Math.cos(z) : 0);
const level = { index: 0, cell, x0: 0, z0: 0, nx, nz, x1: (nx - 1) * cell, z1: (nz - 1) * cell, h: new Float32Array(nx * nz) };
for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) level.h[k * nx + i] = hill(i * cell, k * cell);
const surface = { levels: [level], normalAt: (x, z, n) => { n[0] = 0; n[1] = 1; n[2] = 0; } }, ground = (x, z) => sampleLevel(level, x, z);
const draw = (fn, rings) => { const P = [], T = []; for (const [outer, holes] of rings) fn(surface, outer, holes, 0.045, { vert: (x, y, z) => P.push([x, y, z]) - 1, tri: (a, b, c) => T.push([a, b, c]) }); return { P, T }; };
const lot = [[22, 31], [281, 12], [300, 170], [160, 214], [150, 120], [30, 190]], hole = [[90, 60], [131, 64], [128, 97], [88, 92]];
const outline = (r) => Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
const few = draw(drapeFlat, [[lot, [hole]]]), all = draw(drapePolygon, [[lot, [hole]]]), want = outline(lot) - outline(hole);
assert.ok(Math.abs(area(few.P, few.T) - want) < 0.01, // (the cells' own drape lays the notch's edge twice)
  `area ${area(few.P, few.T)} of ${want}`);
assert.equal(gaps(few.P, few.T), 0);
const off = offGround(few.P, few.T, (x, z) => ground(x, z) + 0.045);
assert.ok(off < 0.03, `${off} m off the ground`);
assert.ok(few.T.length < all.T.length * 0.75, `${few.T.length} triangles of ${all.T.length}`);
// two strips side by side at an angle to the lattice, as a row of bays and its aisle: the shared side has one set of corners
const at = (u, v) => [40 + 0.8 * u - 0.6 * v, 40 + 0.6 * u + 0.8 * v], strip = (a, b) => [at(0, a), at(190, a), at(190, b), at(0, b)];
const pair = draw(drapeFlat, [[strip(0, 5.5), []], [strip(5.5, 12), []]]);
assert.equal(gaps(pair.P, pair.T), 0);
console.log(`PASS  a car park: ${few.T.length} triangles for ${all.T.length}, ${(off * 100).toFixed(1)} cm off the ground at most, no gap, none beside its neighbour`);

// ---- a road: 600 m with a row every 5 m, an even grade, then a crest, a curve, and a bank that bends its middle
const n = 121, HEAD = 14, F = new Float64Array(HEAD + 5 * n), hw = 5.5;
const line = (s) => (s < 350 ? [s, 0] : [350 + 120 * Math.sin((s - 350) / 120), 120 - 120 * Math.cos((s - 350) / 120)]);
F.set([n, 0, 0, -1, hw, 2, 0, 1, 0, 0, 0, 0, 0, 0]);
for (let i = 0; i < n; i++) { const s = 5 * i, p = line(s), a = line(s - 0.01), b = line(s + 0.01), L = Math.hypot(b[0] - a[0], b[1] - a[1]); F.set([p[0], p[1], s, -(b[1] - a[1]) / L, (b[0] - a[0]) / L], HEAD + 5 * i); }
const grade = (x, z) => 0.05 * x - (x > 200 ? 0.0006 * (Math.min(x, 280) - 200) ** 2 + (x > 280 ? 0.096 * (x - 280) : 0) : 0) + (x > 90 && x < 125 ? 0.25 * Math.max(0, 1 - Math.abs(z) / 3) : 0);
const ribbon = (hilly) => {
  const P = [], B = { pos: [], idx: [], v(x, y, z, ac, s) { this.pos.push(x, y, z); P.push([x, y, z, ac, s]); return P.length - 1; } };
  RoadNetwork.prototype.ribbon.call({ hilly, gh: grade, gn: () => [0, 1, 0], surface: null }, B, F);
  const T = []; for (let i = 0; i < B.idx.length; i += 3) T.push(B.idx.slice(i, i + 3));
  return { P, T };
};
const road = ribbon(true), flat = ribbon(false);
assert.equal(flat.T.length, 2 * (n - 1)); // level cities keep every row
assert.equal(gaps(road.P, road.T), 0);
assert.ok(road.T.length < flat.T.length, `${road.T.length} triangles`);
assert.ok(Math.abs(area(road.P, road.T) - area(flat.P, flat.T)) < 2);
const y = offGround(road.P, road.T, (x, z) => grade(x, z) + 0.05); // (between two rows 5 m apart the bank's end is a step)
for (const p of road.P) assert.ok(Math.abs(p[1] - grade(p[0], p[2]) - 0.05) < 1e-9);
for (const [a, b, c] of road.T) for (const [i, j] of [[a, b], [b, c], [c, a]]) { // the markings run on: across and along match the place
  if (Math.abs(road.P[i][3] - road.P[j][3]) > 1e-9) continue; // (along the road: a strip's diagonal bends in a curve, with every row too)
  const m = [0, 1, 2, 3, 4].map((k) => (road.P[i][k] + road.P[j][k]) / 2), k = Math.min(n - 1, Math.max(0, m[4] / 5)), o = HEAD + 5 * Math.floor(k), t = k % 1, g = (q) => F[o + q] + ((F[o + 5 + q] || 0) - F[o + q]) * t;
  if (k < n - 1) assert.ok(Math.hypot(g(0) + g(3) * m[3] - m[0], g(1) + g(4) * m[3] - m[2]) < 0.06, 'a marking moved');
}
assert.ok(y < 0.27, `${y} m off the ground`);
console.log(`PASS  a road: ${road.T.length} triangles (${flat.T.length} with every row and no bank), no gap, its markings in place`);
console.log('All hill-surfaces checks passed.');
