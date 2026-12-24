// Chicago's edits to its baked map (samples/public/chicago/map/city.json, from tools/bake-map.mjs), from the same
// OpenStreetMap data: a downloaded extract (OSM_EXTRACT, tools/osm-extract.py), else one Overpass request each for the
// waters and the tracks (cached in --cache as lake.json and el.json). Works on a map of any outline:
//   land   the river and Lake Michigan as water. The bake finds no coastline (the lake is a water relation, not coast
//          ways). Land is the outer box minus the river and the harbours (every natural=water area over 2 ha), minus
//          the lake (flooded on a 2 m mask from its east corners up to the lake relation's shore ways and those
//          waters' banks). Traced from the mask into rings: MapWorld land polygons have no holes, so a water that
//          reaches the mask's edge or cuts the land in pieces is cut out of it, and one inside the land (a park's
//          lagoon) stays in city.json's `water`. Within NEAR m of the charted area the rings follow the bank to 0.9 m,
//          coarser past it.
//   roads  the Lake Street bridge over the South Branch (mapped as highway=construction, so the bake dropped it and
//          Lake Street ended at the river) is put back as a bridge; Lower Wacker Drive's one piece the bake kept at
//          street level is dropped (stacked streets are out of scope: the upper level stays).
//   el     the elevated "L": the tracks (railway=subway, bridge=yes / viaduct / movable, layer >= 1) of every line that
//          stands on its steel structure for EL_RUN m or more, one polyline per track, `m: 1` on movable spans, `e`:
//          [start, end] 1 where it goes on at the ground (el.js brings it down there). They leave `rail`, which keeps
//          the tracks at the ground and on embankments with their short bridges (the
//          Orange Line); the yards' service tracks are left out where they cross roads or bridges; a track in an expressway's median is an el track on the ground (`g: 1`). Street trees standing under the structure are dropped.
// Prints each drivable road that crosses the river and whether it is a deck. A map that grew (--add wants `land` empty
// first) is run through it again: what it did before is found and not done twice.
//
//   OSM_EXTRACT=<chicago.ndjson.gz> node samples/chicago-drive/tools/bake-lake-el.mjs --map=samples/public/chicago/map/city.json [--cache=<dir>]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const OSM_LOCAL = 'tools/osm-local.mjs'; // run from the repository's root, as every map tool
/** The query's answer from the extract (OSM_LOCAL, its own process: a city imports no toolchain). */
function fromExtract(query) {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lake-el-')), 'answer.json');
  try { execFileSync(process.execPath, ['--max-old-space-size=6000', OSM_LOCAL, `--out=${out}`], { input: query, stdio: ['pipe', 'inherit', 'inherit'] }); return JSON.parse(fs.readFileSync(out, 'utf8')); } finally { fs.rmSync(path.dirname(out), { recursive: true, force: true }); }
}

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([^=]+)=(.*)$/.exec(a); return m ? [m[1], m[2]] : [a, true]; }));
if (!args.map || !(args.cache || process.env.OSM_EXTRACT)) { console.error('usage: --map=<city.json> --cache=<dir> (or OSM_EXTRACT=<file>)'); process.exit(1); }
const city = JSON.parse(fs.readFileSync(args.map, 'utf8'));
if (city.land.length) { console.error('city.json already has land: run on a fresh bake, or empty it'); process.exit(1); }
const NEAR = 400, EL_RUN = 600; // m
const R = 6378137, DEG = Math.PI / 180, C = city.center, COS0 = Math.cos(C.lat * DEG);
const proj = (lat, lon) => [r1((lon - C.lon) * DEG * R * COS0), r1(-(lat - C.lat) * DEG * R)];
const r1 = (v) => Math.round(v * 10) / 10;
const area = (p) => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += (p[j][0] - p[i][0]) * (p[j][1] + p[i][1]); return a / 2; };

// ---------------------------------------------------------------- the lake and the harbours
const F = 2 * Math.ceil(city.outer / 4); // even: every map's mask lies on the same 2 m grid
const bb = [C.lat - F / (DEG * R), C.lon - F / (DEG * R * COS0), C.lat + F / (DEG * R), C.lon + F / (DEG * R * COS0)].map((v) => v.toFixed(6)).join(',');
/** Elements for `body`: from the extract (which holds a relation with its members' lines), else Overpass, cached. */
async function ask(name, body, q = `(${body});out body geom;`) {
  if (process.env.OSM_EXTRACT) return fromExtract(`(${body});out body geom;`).elements;
  const file = `${args.cache}/${name}.json`;
  for (let i = 0, res; !fs.existsSync(file); i++) { // the main Overpass server, backing off on errors
    if (i) { if (i > 5) { console.error(`${name} request: HTTP ${res.status}`); process.exit(1); } await new Promise((r) => setTimeout(r, 5000 * 2 ** i)); }
    res = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { 'User-Agent': 'map-bake-script/1.0', 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(`[out:json][timeout:120];${q}`) });
    if (res.ok) fs.writeFileSync(file, await res.text());
  }
  return JSON.parse(fs.readFileSync(file, 'utf8')).elements;
}
const lakeEls = await ask('lake', `relation["natural"="water"](${bb});way["natural"="water"](${bb});`,
  `rel["natural"="water"]["name"="Lake Michigan"](${bb})->.l;(way(r.l)(${bb});((rel["natural"="water"](${bb});way["natural"="water"](${bb}););- .l;););out geom;`);
const lines = (e) => (e.type === 'way' ? [e.geometry] : (e.members || []).filter((m) => m.type === 'way' && m.geometry).map((m) => m.geometry)).map((g) => g.map((n) => proj(n.lat, n.lon)));
const same = (a, b) => a[0] === b[0] && a[1] === b[1];
const inRing = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
const rings = (ls) => { // member lines joined end to end; only the rings that close
  const open = ls.slice(), out = [];
  while (open.length) {
    let r = open.shift();
    for (let k; !same(r[0], r[r.length - 1]) && (k = open.findIndex((l) => same(l[0], r[r.length - 1]) || same(l[l.length - 1], r[r.length - 1]))) >= 0;) {
      const l = open.splice(k, 1)[0]; r = r.concat(same(l[0], r[r.length - 1]) ? l.slice(1) : l.slice(0, -1).reverse());
    }
    if (same(r[0], r[r.length - 1])) out.push(r);
  }
  return out;
};
const isWater = (e) => e.tags && e.tags.natural === 'water' && e.tags.name !== 'Lake Michigan'; // else the lake: its relation or its shore ways
const SHORE = lakeEls.filter((e) => !isWater(e)).flatMap(lines), WATERS = lakeEls.filter(isWater).map((e) => rings(lines(e)))
  .filter((r) => r.some((p) => Math.abs(area(p)) > 20000)); // the river and the harbours; ponds and fountains stay in `water`
if (!SHORE.length) { console.error('no Lake Michigan shore ways in the box'); process.exit(1); }

// ---------------------------------------------------------------- land = the mask (river, harbours, lake out), traced
const CELL = 2, X0 = -F, X1 = F + 300, Z0 = -F, Z1 = F, // east past the end of Navy Pier, so open water rounds it
  NX = (X1 - X0) / CELL, NZ = (Z1 - Z0) / CELL;
const land = new Uint8Array(NX * NZ).fill(1), wall = new Uint8Array(NX * NZ);
const cellOf = (x, z) => { const i = Math.floor((x - X0) / CELL), j = Math.floor((z - Z0) / CELL); return i >= 0 && j >= 0 && i < NX && j < NZ ? j * NX + i : -1; };
for (const L of [...SHORE, ...WATERS.flat()]) for (let k = 1; k < L.length; k++) { // the shore and the banks as walls
  const [ax, az] = L[k - 1], [bx, bz] = L[k], n = Math.ceil(Math.hypot(bx - ax, bz - az) / (CELL / 4));
  for (let t = 0; t <= n; t++) { const c = cellOf(ax + (bx - ax) * t / n, az + (bz - az) * t / n); if (c >= 0) wall[c] = 1; }
}
const inWater = new Uint8Array(NX * NZ);
for (const P of WATERS) { // the river and the harbours: scanline fill (even-odd over their rings)
  for (let j = 0; j < NZ; j++) {
    const z = Z0 + (j + 0.5) * CELL, xs = [];
    for (const p of P) for (let a = 0, b = p.length - 1; a < p.length; b = a++) if ((p[a][1] > z) !== (p[b][1] > z)) xs.push(p[a][0] + (z - p[a][1]) / (p[b][1] - p[a][1]) * (p[b][0] - p[a][0]));
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let i = Math.max(0, Math.ceil((xs[k] - X0) / CELL - 0.5)); i < NX && X0 + (i + 0.5) * CELL <= xs[k + 1]; i++) inWater[j * NX + i] = 1;
  }
}
{ // the lake: flooded from the mask's east corners (open water) up to the walls;
  // it never enters the river or a harbour, so a gap in their banks cannot let the lake into the town
  const q = new Int32Array(NX * NZ); let qh = 0, qt = 0;
  const go = (c) => { if (land[c] && !wall[c] && !inWater[c]) { land[c] = 0; q[qt++] = c; } };
  go(NX - 1); go(NX * NZ - 1);
  while (qh < qt) { const c = q[qh++], i = c % NX; if (i > 0) go(c - 1); if (i < NX - 1) go(c + 1); if (c >= NX) go(c - NX); if (c < NX * (NZ - 1)) go(c + NX); }
}
for (let c = 0; c < NX * NZ; c++) if (inWater[c]) land[c] = 0;
for (let c = 0; c < NX * NZ; c++) { // a wall with water on both sides (across a harbour's or the river's mouth) is water
  if (!wall[c] || !land[c]) continue;
  const i = c % NX, w = (d) => land[c + d] === 0;
  if ((i > 0 && i < NX - 1 && w(-1) && w(1)) || (c >= NX && c < NX * (NZ - 1) && w(-NX) && w(NX))) land[c] = 0;
}
// open water: what is connected to the mask's edge. A water inside the land is no cut (its loop would be a hole): land
// again, and kept in city.json's `water`; the open ones' rings leave it
const open = new Uint8Array(NX * NZ);
{
  const q = new Int32Array(NX * NZ); let qh = 0, qt = 0;
  const go = (c) => { if (!land[c] && !open[c]) { open[c] = 1; q[qt++] = c; } };
  for (let i = 0; i < NX; i++) { go(i); go(NX * (NZ - 1) + i); }
  for (let j = 0; j < NZ; j++) { go(j * NX); go(j * NX + NX - 1); }
  while (qh < qt) { const c = q[qh++], i = c % NX; if (i > 0) go(c - 1); if (i < NX - 1) go(c + 1); if (c >= NX) go(c - NX); if (c < NX * (NZ - 1)) go(c + NX); }
}
for (let c = 0; c < NX * NZ; c++) if (!land[c] && !open[c]) land[c] = 1;
{
  const cut = (w) => { // most of the ring's own cells are open water
    const xs = w.p.map((p) => p[0]), zs = w.p.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), st = Math.max(4, Math.min(x1 - x0, z1 - z0) / 60);
    let n = 0, o = 0;
    for (let x = x0 + st / 2; x < x1; x += st) for (let z = z0 + st / 2; z < z1; z += st) { if (!inRing(x, z, w.p) || (w.hl || []).some((h) => inRing(x, z, h))) continue; n++; const c = cellOf(x, z); if (c < 0 || open[c]) o++; }
    return n > 0 && o > n / 2;
  };
  const n0 = city.water.length;
  city.water = city.water.filter((w) => Math.abs(area(w.p)) <= 20000 ? true : !cut(w));
  console.log(`water: ${n0 - city.water.length} areas cut out of the land, ${city.water.length} kept as ponds`);
}
const isLandCell = (i, j) => i >= 0 && j >= 0 && i < NX && j < NZ && land[j * NX + i] === 1;
// cell-edge tracing: directed edges with land on the left (x east, z south), linked into loops
const out = new Map(); // vertex key -> [next vertex keys]
const vk = (i, j) => j * (NX + 1) + i;
const addE = (a, b) => { let o = out.get(a); if (!o) out.set(a, o = []); o.push(b); };
for (let j = -1; j < NZ; j++) for (let i = -1; i < NX; i++) {
  const c = isLandCell(i, j);
  if (c !== isLandCell(i + 1, j)) { if (c) addE(vk(i + 1, j + 1), vk(i + 1, j)); else addE(vk(i + 1, j), vk(i + 1, j + 1)); }
  if (c !== isLandCell(i, j + 1)) { if (c) addE(vk(i, j + 1), vk(i + 1, j + 1)); else addE(vk(i + 1, j + 1), vk(i, j + 1)); }
}
const pt = (k) => [X0 + (k % (NX + 1)) * CELL, Z0 + Math.floor(k / (NX + 1)) * CELL];
const loops = [];
for (const [start] of out) {
  while (out.get(start) && out.get(start).length) {
    const ring = []; let k = start, prev = null;
    do {
      ring.push(pt(k));
      const o = out.get(k);
      let n = 0;
      if (o.length > 1 && prev !== null) { // a saddle: turn the same way every time (land kept apart diagonally)
        const [px, pz] = pt(prev), [cx, cz] = pt(k), dx = cx - px, dz = cz - pz;
        n = o.findIndex((m) => { const [mx, mz] = pt(m); return (mx - cx) * dz - (mz - cz) * dx > 0; });
        if (n < 0) n = 0;
      }
      prev = k; k = o.splice(n, 1)[0];
    } while (k !== start);
    loops.push(ring);
  }
}
const BD = city.bounds, tolAt = ([x, z]) => 0.9 + Math.max(0, Math.max(BD.minX - x, x - BD.maxX, BD.minZ - z, z - BD.maxZ) - NEAR) / 100; // coarser far from the charted box
const simplify = (P) => { // Douglas-Peucker on a closed ring
  const keep = new Uint8Array(P.length); keep[0] = keep[P.length - 1] = 1;
  const st = [[0, P.length - 1]];
  while (st.length) {
    const [a, b] = st.pop(); let md = 0, mi = -1;
    const [ax, az] = P[a], [bx, bz] = P[b], L = Math.hypot(bx - ax, bz - az) || 1;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((bx - ax) * (az - P[i][1]) - (ax - P[i][0]) * (bz - az)) / L / tolAt(P[i]); if (d > md) { md = d; mi = i; } }
    if (md > 1) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
  }
  return P.filter((_, i) => keep[i]);
};
const sign = Math.sign(area([[0, 0], [CELL, 0], [CELL, CELL], [0, CELL]].reverse())); // one land cell's loop: an outer ring's orientation
for (const L of loops) {
  const a = area(L);
  if (Math.sign(a) !== sign || Math.abs(a) < 800) continue; // holes (enclosed basins stay land) and specks
  const half = Math.floor(L.length / 2), p = [...simplify(L.slice(0, half + 1)), ...simplify(L.slice(half)).slice(1, -1)];
  city.land.push({ p: p.map(([x, z]) => [r1(x), r1(z)]) });
}
console.log(`land: ${city.land.length} rings, ${city.land.reduce((s, l) => s + l.p.length, 0)} points; shore lines ${SHORE.length}, river and harbour areas ${WATERS.length}`);

// ---------------------------------------------------------------- roads: Lake Street's bridge back, Lower Wacker out
city.roads = city.roads.filter((r) => !/Lower Wacker/.test(r.n || ''));
const lake = city.roads.filter((r) => r.n === 'West Lake Street' && !r.b);
const built = city.roads.some((r) => r.n === 'West Lake Street' && r.b && r.p.some((p) => Math.abs(p[0] + 709) < 3));
const westEnd = lake.map((r) => r.p[r.p.length - 1]).find((p) => Math.abs(p[0] + 709) < 3);
const eastEnd = lake.map((r) => r.p[0]).find((p) => Math.abs(p[0] + 620) < 3);
if (built) console.log('Lake Street bridge: in the map already');
else if (westEnd && eastEnd) city.roads.push({ p: [westEnd, eastEnd], c: 'secondary', b: 1, g: [1, 1], ly: 1, n: 'West Lake Street' });
else console.warn('Lake Street bridge: ends not found');

// ---------------------------------------------------------------- the L
const B = city.bounds, rings0 = city.charted || [[[B.minX, B.minZ], [B.maxX, B.minZ], [B.maxX, B.maxZ], [B.minX, B.maxZ]]];
const boxBB = [[B.maxZ + 100, B.minX - 100], [B.minZ - 100, B.maxX + 100]].flatMap(([z, x]) => [C.lat - z / (DEG * R), C.lon + x / (DEG * R * COS0)]).map((v) => v.toFixed(6)).join(',');
const track = (await ask('el', `way["railway"="subway"](${boxBB});`)).filter((e) => e.type === 'way' && e.geometry && e.nodes);
const onSteel = ({ tags: t }) => /^(yes|viaduct|movable)$/.test(t.bridge || '') && (+t.layer || 0) >= 1;
const len = (p) => p.reduce((s, q, i) => (i ? s + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0);
const steel = track.filter(onSteel).map((e) => ({ e, p: e.geometry.map((g) => proj(g.lat, g.lon)), ends: [e.nodes[0], e.nodes.at(-1)] }));
{ // the structures: ways that share a node; a run under EL_RUN m of track is a bridge of a line at the ground
  const at = new Map();
  for (const s of steel) for (const n of s.e.nodes) (at.get(n) || at.set(n, []).get(n)).push(s);
  for (const s0 of steel) {
    if (s0.run !== undefined) continue;
    const q = [s0], run = { L: 0 }; s0.run = run;
    while (q.length) { const s = q.pop(); run.L += len(s.p); for (const n of s.e.nodes) for (const o of at.get(n)) if (o.run === undefined) { o.run = run; q.push(o); } }
  }
}
const grounded = new Set(track.filter((e) => !onSteel(e)).flatMap((e) => e.nodes));
const inMap = (x, z) => rings0.some((r) => inRing(x, z, r));
city.el = [];
for (const { e, p, ends, run } of steel) {
  if (run.L < EL_RUN) continue;
  // the track's runs in the map (cut 10 m past its outline; a box map keeps whole ways)
  const runs = []; let cur = null;
  for (let i = 0; i + 1 < p.length; i++) {
    const [a, b] = [p[i], p[i + 1]], n = city.charted ? Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 10)) : 1;
    for (let k = 0; k < n; k++) {
      const u = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n], v = [a[0] + (b[0] - a[0]) * (k + 1) / n, a[1] + (b[1] - a[1]) * (k + 1) / n];
      const ok = city.charted ? inMap(...u) || inMap(...v) : p.some(([x, z]) => x > B.minX - 100 && x < B.maxX + 100 && z > B.minZ - 100 && z < B.maxZ + 100);
      if (!ok) { if (cur) runs.push(cur); cur = null; continue; }
      if (!cur) cur = { p: [u.map(r1)], a: i === 0 && k === 0 };
      if (k === n - 1) { cur.p.push(v.map(r1)); cur.b = i === p.length - 2; } else { cur.last = v.map(r1); cur.b = false; }
      if (k === n - 1) cur.last = null;
    }
  }
  if (cur) runs.push(cur);
  for (const c of runs) {
    if (c.last) c.p.push(c.last);
    const o = { p: c.p }, end = [+(c.a && grounded.has(ends[0])), +(!!c.b && grounded.has(ends[1]))];
    if (e.tags.bridge === 'movable') o.m = 1;
    if (end[0] || end[1]) o.e = end;
    city.el.push(o);
  }
}
const elBox = city.el.map(({ p }) => [Math.min(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[0])), Math.max(...p.map((q) => q[1]))]);
const nearEl = (x, z, d) => city.el.some(({ p, g }, k) => !g && x > elBox[k][0] - d && x < elBox[k][2] + d && z > elBox[k][1] - d && z < elBox[k][3] + d && p.some((a, i) => {
  if (!i) return false; const b = p[i - 1], dx = b[0] - a[0], dz = b[1] - a[1], s = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(a[0] + dx * s - x, a[1] + dz * s - z) < d;
}));
{ // the structure's tracks leave the map's rail
  const n0 = city.rail.length;
  city.rail = city.rail.filter((r) => !(r.k === 'subway' && r.b && r.p.every(([x, z]) => nearEl(x, z, 1.5))));
  console.log(`rail: ${n0 - city.rail.length} pieces moved to el, ${city.rail.length} kept`);
}
{ // the "L" in an expressway's median (the Blue Line in the Eisenhower, the Red Line in the Dan Ryan): `g: 1`, a track the
  // game lays on the ground there is, the floor of the expressway's cutting. As a rail track it would hold up every
  // street's bridge over the expressway, or stand on a deck over the cutting
  const free = city.roads.filter((r) => r.c === 'motorway' && !/^(North|South) .*Lake Shore/.test(r.n || '')).flatMap((r) => r.p.slice(1).map((b, i) => [r.p[i], b]));
  const median = (r) => {
    let n = 0, on = 0;
    for (let i = 1; i < r.p.length; i++) {
      const [a, b] = [r.p[i - 1], r.p[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / (L || 1), uz = (b[1] - a[1]) / (L || 1);
      for (let s = Math.min(5, L / 2); s < L; s += 20) {
        const x = a[0] + ux * s, z = a[1] + uz * s; let l = false, q = false;
        for (const [c, d] of free) { // a carriageway along it on each side within 45 m
          const ex = d[0] - c[0], ez = d[1] - c[1], M = Math.hypot(ex, ez) || 1, t = ((x - c[0]) * ex + (z - c[1]) * ez) / (M * M);
          if (t < -0.02 || t > 1.02 || Math.abs(ex * ux + ez * uz) < 0.94 * M) continue;
          const side = ((c[0] + ex * t - x) * -uz + (c[1] + ez * t - z) * ux);
          if (Math.abs(side) < 45) { if (side < 0) l = true; else q = true; }
        }
        n++; if (l && q) on++;
      }
    }
    return n > 0 && on > n * 0.6;
  };
  const m = city.rail.filter((r) => r.k === 'subway' && !r.b && median(r));
  city.rail = city.rail.filter((r) => !m.includes(r));
  for (const r of m) city.el.push({ p: r.p, g: 1 });
  console.log(`rail: ${m.length} tracks in an expressway's median moved to el`);
}
{ // the railways' yards round the Loop (new ground only: a map with parts keeps its first box's tracks): sidings, spurs,
  // crossovers and yard ladders are left out, their main lines stay. On decks over the streets a ladder's tracks cross
  // each other at the map's layers without end, each lifting the next. A yard track that lies clear of every bridge and
  // road stays, so the big yards are not bare
  const LOOP = [-800, -1100, 1500, 1750], inLoop = ([x, z]) => x >= LOOP[0] && x <= LOOP[2] && z >= LOOP[1] && z <= LOOP[3];
  if (city.charted) {
    const svc = (await ask('yards', `way["railway"~"^(rail|light_rail|subway)$"]["service"](${boxBB});`)).filter((e) => e.type === 'way' && e.geometry).map((e) => ({ p: e.geometry.map((g) => proj(g.lat, g.lon)), yard: e.tags.service === 'yard' }));
    const box = (p, m) => [Math.min(...p.map((q) => q[0])) - m, Math.min(...p.map((q) => q[1])) - m, Math.max(...p.map((q) => q[0])) + m, Math.max(...p.map((q) => q[1])) + m];
    const off = (x, z, p) => p.reduce((m, b, i) => { if (!i) return m; const a = p[i - 1], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.min(m, Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z)); }, Infinity);
    for (const s of svc) s.b = box(s.p, 1);
    const mids = (p) => p.flatMap((b, i) => (i ? [[(b[0] + p[i - 1][0]) / 2, (b[1] + p[i - 1][1]) / 2]] : []));
    const isSvc = (r) => svc.find((s) => mids(r.p).every(([x, z]) => x > s.b[0] && x < s.b[2] && z > s.b[1] && z < s.b[3] && off(x, z, s.p) < 0.8));
    const up = city.rail.filter((r) => r.b || r.ly > 0).map((r) => ({ p: r.p, b: box(r.p, 60) })), ways = city.roads.filter((r) => !/^(footway|path|cycleway|steps|track)$/.test(r.c)).map((r) => ({ p: r.p, b: box(r.p, 12) }));
    const clear = (r) => len(r.p) > 120 && !up.some((u) => r.p.some(([x, z]) => x > u.b[0] && x < u.b[2] && z > u.b[1] && z < u.b[3])) && !ways.some((w) => r.p.some((q, i) => { if (!i) return false; const a = r.p[i - 1], n = Math.ceil(Math.hypot(q[0] - a[0], q[1] - a[1]) / 6); for (let k = 0; k <= n; k++) { const x = a[0] + (q[0] - a[0]) * k / n, z = a[1] + (q[1] - a[1]) * k / n; if (x > w.b[0] && x < w.b[2] && z > w.b[1] && z < w.b[3] && off(x, z, w.p) < 11) return true; } return false; }));
    const n0 = city.rail.length; let kept = 0;
    city.rail = city.rail.filter((r) => { if (r.p.some(inLoop)) return true; const s = isSvc(r); if (!s) return true; if (s.yard && !r.b && !r.ly && clear(r)) { kept++; return true; } return false; });
    console.log(`yards: ${n0 - city.rail.length} service tracks left out, ${kept} yard tracks kept on open ground`);
  }
}
const trees0 = city.trees.length;
city.trees = city.trees.filter(([x, z]) => !nearEl(x, z, 6));
console.log(`el: ${city.el.length} tracks; trees under it dropped: ${trees0 - city.trees.length}`);

// ---------------------------------------------------------------- report: drivable roads over the river
const wet = (x, z) => x > X0 && x < X1 && z > Z0 && z < Z1 && !land[Math.floor((z - Z0) / CELL) * NX + Math.floor((x - X0) / CELL)];
const DRIVE = /^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street)(_link)?$/;
for (const r of city.roads) {
  if (!DRIVE.test(r.c)) continue;
  let w = 0;
  for (let i = 1; i < r.p.length; i++) { const [ax, az] = r.p[i - 1], [bx, bz] = r.p[i], L = Math.hypot(bx - ax, bz - az); for (let s = 1; s < L; s += 2) if (wet(ax + (bx - ax) * s / L, az + (bz - az) * s / L)) w += 2; }
  if (w > 4) console.log(`${r.b ? 'deck ' : 'NO DECK'} ${String(w).padStart(4)} m wet  ${r.n || '(unnamed)'} ${r.c} ${JSON.stringify(r.p[0])}`);
}
fs.writeFileSync(args.map, JSON.stringify(city));
console.log(`wrote ${args.map} (${(fs.statSync(args.map).size / 1e6).toFixed(2)} MB)`);
