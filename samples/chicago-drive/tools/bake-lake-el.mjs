// The Loop's edits to its baked map (samples/public/chicago/map/city.json, from tools/bake-map.mjs), from the same
// OpenStreetMap data plus one Overpass request for the lake (cached in --cache as lake.json):
//   land   the river and Lake Michigan as water. The bake finds no coastline (the lake is a water relation, not coast
//          ways), so the whole map was land and the river a pond drawn on it. Land is now the outer box minus the river
//          and the harbours (every natural=water area over 2 ha; the river's rings leave city.json's `water`), minus
//          the lake (flooded on a 2 m mask from its east corners up to the lake relation's shore ways and those
//          waters' banks). Traced from the mask into rings (MapWorld land polygons have no holes; the river cuts the
//          land into pieces that need none).
//   roads  the Lake Street bridge over the South Branch (mapped as highway=construction, so the bake dropped it and
//          Lake Street ended at the river) is put back as a bridge; Lower Wacker Drive's one piece the bake kept at
//          street level is dropped (stacked streets are out of scope: the upper level stays).
//   el     the elevated "L" from the raw rail cache (railway=subway, bridge=yes / movable, layer >= 1: the Loop over
//          Lake, Wabash, Van Buren and Wells and its branches), one polyline per track, `m: 1` on movable spans; the
//          baked `rail` holds only surface rail. Street trees standing under the structure are dropped.
// Prints each drivable road that crosses the river and whether it is a deck.
//
//   node samples/chicago-drive/tools/bake-lake-el.mjs --map=samples/public/chicago/map/city.json --cache=<osm-cache>
import fs from 'node:fs';

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([^=]+)=(.*)$/.exec(a); return m ? [m[1], m[2]] : [a, true]; }));
if (!args.map || !args.cache) { console.error('usage: --map=<city.json> --cache=<osm cache dir>'); process.exit(1); }
const city = JSON.parse(fs.readFileSync(args.map, 'utf8'));
if (city.land.length) { console.error('city.json already has land: run on a fresh bake'); process.exit(1); }
const R = 6378137, DEG = Math.PI / 180, C = city.center, COS0 = Math.cos(C.lat * DEG);
const proj = (lat, lon) => [r1((lon - C.lon) * DEG * R * COS0), r1(-(lat - C.lat) * DEG * R)];
const r1 = (v) => Math.round(v * 10) / 10;
const area = (p) => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += (p[j][0] - p[i][0]) * (p[j][1] + p[i][1]); return a / 2; };

// ---------------------------------------------------------------- the lake and the harbours (Overpass, cached)
const F = city.outer / 2;
const bb = [C.lat - F / (DEG * R), C.lon - F / (DEG * R * COS0), C.lat + F / (DEG * R), C.lon + F / (DEG * R * COS0)].map((v) => v.toFixed(6)).join(',');
const lakeFile = `${args.cache}/lake.json`;
if (!fs.existsSync(lakeFile)) {
  const q = `[out:json][timeout:120];rel["natural"="water"]["name"="Lake Michigan"](${bb})->.l;(way(r.l)(${bb});((rel["natural"="water"](${bb});way["natural"="water"](${bb}););- .l;););out geom;`;
  for (let i = 0, res; !fs.existsSync(lakeFile); i++) { // the main Overpass server, backing off on errors
    if (i) { if (i > 5) { console.error(`lake request: HTTP ${res.status}`); process.exit(1); } await new Promise((r) => setTimeout(r, 5000 * 2 ** i)); }
    res = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { 'User-Agent': 'map-bake-script/1.0', 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(q) });
    if (res.ok) fs.writeFileSync(lakeFile, await res.text());
  }
}
const lakeEls = JSON.parse(fs.readFileSync(lakeFile, 'utf8')).elements;
const lines = (e) => (e.type === 'way' ? [e.geometry] : (e.members || []).filter((m) => m.type === 'way' && m.geometry).map((m) => m.geometry)).map((g) => g.map((n) => proj(n.lat, n.lon)));
const same = (a, b) => a[0] === b[0] && a[1] === b[1];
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
const isWater = (e) => e.tags && e.tags.natural === 'water';
const SHORE = lakeEls.filter((e) => !isWater(e)).flatMap(lines), WATERS = lakeEls.filter(isWater).map((e) => rings(lines(e)))
  .filter((r) => r.some((p) => Math.abs(area(p)) > 20000)); // the river and the harbours; ponds and fountains stay in `water`
if (!SHORE.length) { console.error('no Lake Michigan shore ways in the box'); process.exit(1); }

// ---------------------------------------------------------------- land = the mask (river, harbours, lake out), traced
city.water = city.water.filter((w) => Math.abs(area(w.p)) <= 20000); // the river's rings: land holes now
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
const simplify = (P, tol) => { // Douglas-Peucker on a closed ring
  const keep = new Uint8Array(P.length); keep[0] = keep[P.length - 1] = 1;
  const st = [[0, P.length - 1]];
  while (st.length) {
    const [a, b] = st.pop(); let md = 0, mi = -1;
    const [ax, az] = P[a], [bx, bz] = P[b], L = Math.hypot(bx - ax, bz - az) || 1;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((bx - ax) * (az - P[i][1]) - (ax - P[i][0]) * (bz - az)) / L; if (d > md) { md = d; mi = i; } }
    if (md > tol) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
  }
  return P.filter((_, i) => keep[i]);
};
const sign = Math.sign(area([[0, 0], [CELL, 0], [CELL, CELL], [0, CELL]].reverse())); // one land cell's loop: an outer ring's orientation
for (const L of loops) {
  const a = area(L);
  if (Math.sign(a) !== sign || Math.abs(a) < 800) continue; // holes (enclosed basins stay land) and specks
  const half = Math.floor(L.length / 2), p = [...simplify(L.slice(0, half + 1), 0.9), ...simplify(L.slice(half), 0.9).slice(1, -1)];
  city.land.push({ p: p.map(([x, z]) => [r1(x), r1(z)]) });
}
console.log(`land: ${city.land.length} rings, ${city.land.reduce((s, l) => s + l.p.length, 0)} points; shore lines ${SHORE.length}, river and harbour areas ${WATERS.length}`);

// ---------------------------------------------------------------- roads: Lake Street's bridge back, Lower Wacker out
city.roads = city.roads.filter((r) => !/Lower Wacker/.test(r.n || ''));
const lake = city.roads.filter((r) => r.n === 'West Lake Street' && !r.b);
const westEnd = lake.map((r) => r.p[r.p.length - 1]).find((p) => Math.abs(p[0] + 709) < 3);
const eastEnd = lake.map((r) => r.p[0]).find((p) => Math.abs(p[0] + 620) < 3);
if (westEnd && eastEnd) city.roads.push({ p: [westEnd, eastEnd], c: 'secondary', b: 1, g: [1, 1], ly: 1, n: 'West Lake Street' });
else console.warn('Lake Street bridge: ends not found');

// ---------------------------------------------------------------- the L
const raw = JSON.parse(fs.readFileSync(fs.readdirSync(args.cache).filter((f) => /^rail_/.test(f)).map((f) => `${args.cache}/${f}`)[0], 'utf8'));
const B = city.bounds;
city.el = [];
for (const e of raw.elements) {
  const t = e.tags || {};
  if (e.type !== 'way' || t.railway !== 'subway' || !/^(yes|movable)$/.test(t.bridge || '') || !((+t.layer || 0) >= 1) || !e.geometry) continue;
  const p = e.geometry.map((g) => proj(g.lat, g.lon));
  if (!p.some(([x, z]) => x > B.minX - 100 && x < B.maxX + 100 && z > B.minZ - 100 && z < B.maxZ + 100)) continue;
  city.el.push(t.bridge === 'movable' ? { p, m: 1 } : { p });
}
const nearEl = (x, z, d) => city.el.some(({ p }) => p.some((a, i) => {
  if (!i) return false; const b = p[i - 1], dx = b[0] - a[0], dz = b[1] - a[1], s = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(a[0] + dx * s - x, a[1] + dz * s - z) < d;
}));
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
