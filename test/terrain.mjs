// The ground of a large hilly map, without a browser: the packed heights (terrain-codec.js) come back exactly; a paged
// surface (TerrainPages.js) gives the same heights whatever was asked for first, level pads and flat road corridors; the
// drawn ground (GroundLod.js) covers all it should with no hole and no overlap, its near nodes are the surface's own
// triangles, its far ones lie under the roads and lawns on them, and a move builds no more nodes than it may. Then
// Atlanta's own ground: its size on the wire, its range and how steep it is.
// Run: node --import ./test/helpers/dom-shim.mjs test/terrain.mjs
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { Terrain, drapePolygon } from '../src/world/Terrain.js';
import { PagedSurface, PAGE } from '../src/world/TerrainPages.js';
import { GroundLod } from '../src/world/GroundLod.js';
import { encodeTerrain, decodeTerrain } from '../src/world/terrain-codec.js';

let failures = 0;
const check = (name, ok, got = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${got !== '' ? `  (${got})` : ''}`); };
const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();

// ---- the codec: smooth ground, and the steps that do not fit a byte
const grid = (x0, z0, cell, nx, nz, f) => ({ x0, z0, cell, nx, nz, h: Int16Array.from({ length: nx * nz }, (_, q) => Math.round(f(x0 + (q % nx) * cell, z0 + Math.floor(q / nx) * cell) * 10)) });
const hills = (x, z) => 60 + 22 * Math.sin(x / 310) * Math.cos(z / 270) + 9 * Math.sin((x + z) / 140) + (x > 900 && x < 960 && z > 0 && z < 60 ? 400 : 0);
const fine = grid(-1000, -1000, 20, 101, 101, hills), outer = grid(-2400, -2400, 40, 121, 121, hills);
const packed = encodeTerrain({ fine, outer, smooth: true, info: { from: 'test' } }), back = decodeTerrain(packed);
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
check('packed heights come back exactly', same(back.fine.h, fine.h) && same(back.outer.h, outer.h) && back.smooth === true && back.info.from === 'test' && back.outer.cell === 40);
check('about a byte for each', packed.length < (fine.h.length + outer.h.length) * 1.15, `${packed.length} for ${fine.h.length + outer.h.length}`);

// ---- a surface over them
const T = new Terrain(); T.setGrids(back); T.offset = { x: 130, z: -70 };
let worst = 0;
for (const [x, z, step] of [[-400, -300, 5], [-1300, 700, 10], [-1190, -900, 5], [1500, 1500, 40]]) {
  const out = T.fill(x, z, step, 33, new Float64Array(33 * 33));
  for (let k = 0; k < 33; k++) for (let i = 0; i < 33; i++) worst = Math.max(worst, Math.abs(out[k * 33 + i] - T.rawHeightAt(x + i * step, z + k * step)));
}
check('a lattice of heights at once is each height by itself', worst < 1e-9, worst.toExponential(1));
const box = { minX: -2000, minZ: -2000, maxX: 2000, maxZ: 2000 };
const line = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]);
const roads = [[[-1500, 40], [1500, 90], 13], [[300, -1500], [340, 1500], 6], [[-700, -900], [900, 700], 9]].map(([a, b, core]) => { const pts = line(a, b, 560); return { pts, core, blend: 10, hs: pts.map((p) => T.rawHeightAt(...p)) }; });
const pad = { p: [[-620, 300], [-540, 300], [-540, 360], [-620, 360]], blend: 12 };
const surface = (o = {}) => { const s = new PagedSurface(T, box, { pads: [pad], ...o }); s.applyCorridors(roads); return s; };
const A = surface(), B = surface({ maxPages: 4 }), pts = Array.from({ length: 4000 }, () => [rnd() * 3600 - 1800, rnd() * 3600 - 1800]);
const a = pts.map((p) => A.topAt(...p)), b = pts.slice().reverse().map((p) => B.topAt(...p)).reverse();
check('a page dropped and worked out again is the same, in any order', same(a, b), `${B.made} pages made, 4 kept`);
check('neighbouring pages share their edge', [...Array(200)].every(() => { const i = PAGE * Math.floor(1 + rnd() * 20), k = Math.floor(rnd() * 600), pj = i / PAGE, pk = k >> 5; return Math.abs(A.page(pj, pk)[(k & 31) * 33] - A.page(pj - 1, pk)[(k & 31) * 33 + 32]) < 1e-5; }));
const flat = [[-618, 302], [-580, 330], [-542, 358]].map((p) => A.topAt(...p));
check('a pad is level', Math.max(...flat) - Math.min(...flat) < 1e-4, flat.map((v) => v.toFixed(2)).join(' '));
let tilt = 0;
for (const { pts: P, core } of roads.slice(0, 1)) for (let i = 40; i < P.length - 40; i += 23) { const [x, z] = P[i]; if (Math.abs(x - 320) < 60 || Math.abs(x - 800) < 80 || // (the other roads, the codec's cliff)
      Math.abs(x - z - 200) < 90) continue; tilt = Math.max(tilt, Math.abs(A.topAt(x, z + core - 6) - A.topAt(x, z - core + 6))); }
check('a road is level across', tilt < 0.25, `${tilt.toFixed(3)} m`);
const coarse = A.sample(A.level.x0 + 640, A.level.z0 + 960, 20, 60, new Float64Array(3600));
let off = 0; for (let k = 0; k < 60; k++) for (let i = 0; i < 60; i++) off = Math.max(off, Math.abs(coarse[k * 60 + i] - A.at(128 + i * 4, 192 + k * 4)));
check('a coarser lattice reads the same heights', off < 1e-4, off.toExponential(1));

// ---- the drawn ground
const park = [[-1100, -420], [-640, -460], [-560, -120], [-820, -60], [-1120, -160]];
const G = new GroundLod(A, new THREE.MeshBasicMaterial(), { far: 1800 }, { list: [{ ring: park, holes: [] }], material: new THREE.MeshBasicMaterial() }), L = A.level;
const nodeAt = (key) => { const j = key % 4096, k = Math.floor(key / 4096) % 4096, lv = Math.floor(key / 4096 / 4096), s = G.size * 2 ** lv; return { lv, x0: L.x0 + j * s, z0: L.z0 + k * s, s }; };
const cover = (x, z) => { let n = 0; for (const key of G.shown) { const q = nodeAt(key); if (x > q.x0 && x < q.x0 + q.s && z > q.z0 && z < q.z0 + q.s) n++; } return n; };
const covered = (cx, cz, r) => { let bad = 0; for (let i = 0; i < 1500; i++) { const t = rnd() * 6.283, d = Math.sqrt(rnd()) * r, x = cx + Math.cos(t) * d + 0.013, z = cz + Math.sin(t) * d + 0.017; if (Math.abs(x) < 1990 && Math.abs(z) < 1990 && cover(x, z) !== 1) bad++; } return bad; };
G.update(-900, -300, true);
check('all of the view is covered, once', covered(-900, -300, 1700) === 0);
let holes = 0, most = 0;
for (let i = 0; i <= 130; i++) { const n0 = G.built, x = -900 + i * 14, z = -300 + i * 4; G.update(x, z); most = Math.max(most, G.built - n0); if (i % 5 === 0) holes += covered(x, z, 1700); }
check('and stays so on a drive of 1.9 km', holes === 0, `${holes} points`);
for (const [x, z] of [[1500, 1400], [-1600, 900], [200, -1700], [-900, -300]]) { G.update(x, z); holes += covered(x, z, 1700); }
check('and after a jump', holes === 0, `${holes} points`);
check('at most a few nodes built in one update', most <= 3, `${most}`);
check('its slots suffice', !G.full, `${G.nodes.size} nodes in ${G.slots} slots`);
// every node's own triangles against the exact ground
const mesh = G.mesh, pos = mesh.geometry.attributes.position, idx = mesh.geometry.index;
let exact = 0, over = 0, onRoad = -1e9, n = 0;
const isRoad = (x, z) => roads.some(({ pts: P, core }) => { const p = P[0], q = P[P.length - 1], dx = q[0] - p[0], dz = q[1] - p[1]; return Math.abs((x - p[0]) * dz - (z - p[1]) * dx) / Math.hypot(dx, dz) < core * 0.8; });
for (const key of G.shown) {
  const { lv, s, x0, z0 } = nodeAt(key), R = mesh.getGeometryRangeAt(mesh.getGeometryIdAt(G.nodes.get(key).slot));
  for (let t = 0; t < 2304; t += lv ? 1 : 97) {
    const v = [0, 1, 2].map((e) => idx.getX(R.indexStart + t * 3 + e));
    if (Math.max(...v) >= R.vertexStart + 33 * 33) continue; // a skirt's
    const p = [0, 1, 2].map((c) => v.reduce((m, e) => m + pos.getComponent(e, c), 0) / 3);
    if (Math.abs(p[0]) > 1950 || Math.abs(p[2]) > 1950) continue;
    const d = p[1] - A.topAt(p[0], p[2]);
    if (!lv) exact = Math.max(exact, Math.abs(d)); else { n++; if (d > 0) over++; if (isRoad(p[0], p[2])) onRoad = Math.max(onRoad, d); }
    if (p[0] < x0 || p[0] > x0 + s || p[2] < z0 || p[2] > z0 + s) exact = 1e9;
  }
}
{ // drawn by sixteenths (o.parts): the same triangles, each in the box of its part, the lawns' too
  const H = new GroundLod(A, new THREE.MeshBasicMaterial(), { far: 1800, parts: true }, { list: [{ ring: park, holes: [] }], material: new THREE.MeshBasicMaterial() });
  H.update(-900, -300, true);
  let bad = 0, tris = 0, lawn = 0;
  for (const m of [H.mesh, H.lawns.mesh]) for (const e of H.nodes.values()) {
    const slot = m === H.mesh ? e.slot : e.lawn;
    if (slot < 0) continue;
    const id = m.getGeometryIdAt(slot), R = m.getGeometryRangeAt(id), P = m.geometry.attributes.position, I = m.geometry.index, { of, at } = m.parts;
    let end = 0;
    for (let q = at[id]; q < at[id + 1]; q++) {
      const o = q * 8;
      if (of[o + 6] !== end) bad++;
      end = of[o + 6] + of[o + 7];
      for (let i = of[o + 6]; i < end; i++) { const v = I.getX(R.indexStart + i); for (let c = 0; c < 3; c++) if (!(P.getComponent(v, c) >= of[o + c] - 1e-2 && P.getComponent(v, c) <= of[o + 3 + c] + 1e-2) && !(I.getX(R.indexStart + i - i % 3) === I.getX(R.indexStart + i - i % 3 + 1))) bad++; }
      if (m === H.mesh) tris += of[o + 7] / 3; else lawn += of[o + 7] / 3;
    }
  }
  check('drawn by sixteenths: every triangle in the box of its part', bad === 0 && tris === H.nodes.size * 2304 && lawn > 0, `${bad} outside, ${tris} and ${lawn} triangles`);
}
check('the near ground is the surface itself', exact < 1e-3, exact.toExponential(1));
check('the far ground lies under what stands on it', over / n < 0.004, `${over} of ${n} cells above it`);
check('and under every road', onRoad < 0, `${onRoad.toFixed(2)} m`);
const P2 = []; let gap = 0;
drapePolygon(A, [[-200, -500], [60, -520], [90, -260], [-180, -240]], [], 0.03, { vert: (x, y, z) => (gap = Math.max(gap, Math.abs(y - 0.03 - A.topAt(x, z))), P2.push(x) - 1), tri() {} });
check('a lawn lies on it', P2.length > 100 && gap < 1e-3, gap.toExponential(1));

// the park with the nodes it lies on, near and far
const areaOf = (ring) => Math.abs(ring.reduce((s, p, i) => { const q = ring[(i + 1) % ring.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
for (const [where, x, z] of [['near', -900, -300], ['far', 700, 600]]) {
  G.update(x, z, true);
  const M = G.lawns.mesh, lp = M.geometry.attributes.position, li = M.geometry.index;
  let area = 0, under = 0, tris = 0;
  for (const key of G.shown) {
    const e = G.nodes.get(key); if (e.lawn < 0) continue;
    const R = M.getGeometryRangeAt(M.getGeometryIdAt(e.lawn)), { lv, x0, z0 } = nodeAt(key), c = L.cell * 2 ** lv, gr = mesh.getGeometryRangeAt(mesh.getGeometryIdAt(e.slot));
    const gy = (i, k) => pos.getY(gr.vertexStart + k * 33 + i);
    for (let t = R.indexStart; t < R.indexStart + R.indexCount; t += 3) {
      const q = [0, 1, 2].map((o) => li.getX(t + o)), p = q.map((v) => [lp.getX(v), lp.getZ(v)]), T2 = areaOf(p); if (T2 < 1e-6) continue;
      area += T2; tris++;
      const mx = (p[0][0] + p[1][0] + p[2][0]) / 3, mz = (p[0][1] + p[1][1] + p[2][1]) / 3, fx = (mx - x0) / c, fz = (mz - z0) / c, i = Math.min(31, Math.floor(fx)), k = Math.min(31, Math.floor(fz)), tx = fx - i, tz = fz - k;
      const g = tx >= tz ? gy(i, k) + (gy(i + 1, k) - gy(i, k)) * tx + (gy(i + 1, k + 1) - gy(i + 1, k)) * tz : gy(i, k) + (gy(i + 1, k + 1) - gy(i, k + 1)) * tx + (gy(i, k + 1) - gy(i, k)) * tz;
      if ((lp.getY(q[0]) + lp.getY(q[1]) + lp.getY(q[2])) / 3 - g < 0.02) under++;
    }
  }
  check(`a park seen from ${where}: whole, and over its ground`, Math.abs(area / areaOf(park) - 1) < 0.002 && under === 0 && G.lawns.over === 0, `${(area / areaOf(park) * 100).toFixed(1)} % in ${tris} triangles, ${under} under`);
}

// ---- a coast: the ground ends at the land's outline, near and far; without one nothing carries the attribute
{
  const land = [[-1990, -1990], [300, -1990], [340, -900], [120, -300], [410, 60], [260, 700], [-300, 1200], [-1990, 1500]], pier = [[380, -520], [100, -560], [110, -520], [390, -480]];
  const inside = (r, x, z) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > z) !== (r[j][1] > z) && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
  const off = (x, z) => Math.min(...[land, pier].flatMap((r) => r.map((p, i) => { const q = r[(i + 1) % r.length], dx = q[0] - p[0], dz = q[1] - p[1], t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(p[0] + dx * t - x, p[1] + dz * t - z); })));
  const C = new GroundLod(A, new THREE.MeshBasicMaterial(), { far: 1800 }, null, [land, pier]), g = C.mesh.geometry, sea = g.attributes.aSea, pt = g.attributes.position, ix = g.index;
  C.update(150, -300, true);
  let wrong = 0, seen = 0, drawn = 0, wet = 0;
  for (const key of C.shown) {
    const { lv, s, x0, z0 } = nodeAt(key), c = s / 32, R = C.mesh.getGeometryRangeAt(C.mesh.getGeometryIdAt(C.nodes.get(key).slot));
    let any = 0;
    for (let t = 0; t < 2048; t++) {
      const v = [0, 1, 2].map((e) => ix.getX(R.indexStart + t * 3 + e)); if (v[0] === v[1]) continue;
      any++;
      const x = v.reduce((m, e) => m + pt.getX(e), 0) / 3, z = v.reduce((m, e) => m + pt.getZ(e), 0) / 3, on = v.reduce((m, e) => m + sea.getX(e), 0) <= 0;
      if (off(x, z) < 1.5 * (lv ? c : 1)) continue; // (a corner of the outline, rounded within its cell)
      seen++; if (on !== (inside(land, x, z) || inside(pier, x, z))) wrong++;
    }
    if (any) drawn++; else { wet++; if ([[0, 0], [s, 0], [0, s], [s, s], [s / 2, s / 2]].some(([a, b]) => inside(land, x0 + a, z0 + b))) wrong++; }
  }
  check('a coast: ground on the land and its piers, none past them', seen > 2e4 && wrong === 0, `${wrong} of ${seen} cells wrong, ${drawn} nodes drawn, ${wet} all sea`);
  check('no coast: no attribute', !G.mesh.geometry.attributes.aSea);
}

// ---- Atlanta's
const file = new URL('../samples/public/atlanta/map/terrain.bin.gz', import.meta.url), zip = fs.readFileSync(file), atl = decodeTerrain(gunzipSync(zip));
check("Atlanta's ground is under 260 KB on the wire", zip.length < 260e3, `${(zip.length / 1024).toFixed(0)} KB`);
const W = new Terrain(); W.setGrids(atl);
const O = atl.outer || atl.fine, hs = [], sl = [];
for (let z = O.z0 + 200; z < O.z0 + (O.nz - 1) * O.cell - 200; z += 60) for (let x = O.x0 + 200; x < O.x0 + (O.nx - 1) * O.cell - 200; x += 60) { hs.push(W.rawHeightAt(x, z)); sl.push(Math.hypot(W.rawHeightAt(x + 8, z) - W.rawHeightAt(x - 8, z), W.rawHeightAt(x, z + 8) - W.rawHeightAt(x, z - 8)) / 16); }
sl.sort((p, q) => p - q);
const lo = hs.reduce((p, q) => Math.min(p, q)), hi = hs.reduce((p, q) => Math.max(p, q));
check('it stands above the water level and spans tens of metres', lo > 0.5 && hi - lo > 60 && hi < 160, `${lo.toFixed(1)} to ${hi.toFixed(1)} m`);
check('hilly, and no cliffs', sl[sl.length >> 1] > 0.02 && sl[Math.floor(sl.length * 0.999)] < 0.32, `median ${(sl[sl.length >> 1] * 100).toFixed(1)} %, 99.9th ${(sl[Math.floor(sl.length * 0.999)] * 100).toFixed(0)} %`);
const [px, pz] = [264, 200], [cx, cz] = [860, -90];
check('Peachtree runs on its ridge, the Connector below it', W.rawHeightAt(px, pz) - W.rawHeightAt(cx, cz) > 12, `${W.rawHeightAt(px, pz).toFixed(1)} and ${W.rawHeightAt(cx, cz).toFixed(1)} m`);

// ---- New York's
const nyc = fs.readFileSync(new URL('../samples/public/nyc/map/terrain.bin.gz', import.meta.url)), M = new Terrain();
M.setGrids(decodeTerrain(gunzipSync(nyc)));
const map = JSON.parse(fs.readFileSync(new URL('../samples/public/nyc/map/city.json', import.meta.url))), km2 = map.charted ? map.charted.reduce((m, r) => m + areaOf(r), 0) / 1e6 : 2.25;
check("New York's ground is under 4 KB a km2 of its map on the wire", nyc.length < 4e3 * km2 + 7e3, `${(nyc.length / 1024).toFixed(0)} KB, ${km2.toFixed(1)} km2`); // (16 KB at 1.5 x 1.5 km)
const N = M.fine, nh = []; let steep = 0;
for (let z = -750; z <= 750; z += 25) for (let x = -750; x <= 750; x += 25) { nh.push(M.rawHeightAt(x, z)); steep = Math.max(steep, Math.hypot(M.rawHeightAt(x + 8, z) - M.rawHeightAt(x - 8, z), M.rawHeightAt(x, z + 8) - M.rawHeightAt(x, z - 8)) / 16); }
nh.sort((p, q) => p - q);
check('its grid covers the map and what stands round it', N.x0 <= -1400 && N.z0 <= -1400 && N.x0 + (N.nx - 1) * N.cell >= 1400, `${N.nx} x ${N.nz} cells of ${N.cell} m`);
check('Midtown stands above the water and climbs from the Hudson', nh[0] > 2 && nh[nh.length - 1] < 35 && M.rawHeightAt(-321.8, -568.3) - M.rawHeightAt(-611.8, -730.8) > 5, `${nh[0].toFixed(1)} to ${nh[nh.length - 1].toFixed(1)} m, 47th Street up ${(M.rawHeightAt(-321.8, -568.3) - M.rawHeightAt(-611.8, -730.8)).toFixed(1)} m in 332`);
check('no cliffs in it', steep < 0.15, `steepest ${(steep * 100).toFixed(1)} %`);

console.log(failures ? `\n${failures} FAILED` : '\nall passed');
process.exit(failures ? 1 : 0);
