#!/usr/bin/env node
// Bake real OpenStreetMap data for a city district (any lat / lon; default: downtown San Francisco) into a
// city.json (the MapWorld map contract, engine/src/world/MapData.js).
//
//   node tools/bake-map.mjs --lat 37.792 --lon -122.3965 --size 2200 --outer 9000 --out public/map/city.json
//   node tools/bake-map.mjs ... --area area.json            (bake the union of the area's parts, cut by its outline: v2)
//   node tools/bake-map.mjs --area area.json --add city.json (stitch the area's new parts onto a baked map, in place)
//   node tools/bake-map.mjs --dry-run   (print the plan: bboxes, Overpass jobs, paths; no network, no files)
//   node tools/bake-map.mjs --help      (all flags; cached raw responses in --cache are reused unless --refresh)
//   export async function bakeMap(opts)        (same options, camelCase)
//
// Data source: Overpass API (several mirrors, retried with exponential backoff, chunked by feature
// type and, for buildings, spatially; an area is fetched in 900 m pieces). If every Overpass mirror keeps failing, a box bake falls back to the OSM
// editing API (/api/0.6/map.json in small tiles) which returns the same primitives.
//
// Output coordinate frame: metres around CENTER, x = east, z = SOUTH (so Three.js -Z is north).
// Without the servers, or for a large area: OSM_EXTRACT=<file> answers every query from a downloaded extract
// (tools/osm-extract.py, tools/osm-local.mjs).
// All coordinates rounded to 0.1 m. Consumer: src/world/MapData.js + MapWorld.js; the format: docs/MAP_GUIDE.md.

import fs from 'node:fs';
import path from 'node:path';
import { runCli } from './cli.mjs';
import { fitRoads, walkWidths } from './fit-roads.mjs';
import { alignRoads, mappedWays } from './align-roads.mjs';
import { localOverpass } from './osm-local.mjs';
import { COVERED_RUN, UNDER_KEPT } from '../src/world/standard.js';

/** CLI flags / bakeMap options (defaults: the Roadster San Francisco bake). */
export const SPEC = {
  lat: { type: 'number', def: 37.792, help: 'centre latitude' },
  lon: { type: 'number', def: -122.3965, help: 'centre longitude' },
  size: { type: 'number', def: 2200, help: 'detailed city square edge (m)' },
  box: { type: 'numbers', def: [], help: 'detailed city box minX,minZ,maxX,maxZ (m around the centre, x east, z south) instead of the square' },
  outer: { type: 'number', def: 9000, help: 'coastline / land square edge (m)' },
  area: { type: 'string', def: '', help: 'an area.json (docs/MAP_GUIDE.md): bake the union of its parts (core: the box), cut by that outline (city.json v2)' },
  add: { type: 'string', def: '', help: 'with --area: a baked city.json the area\'s new parts are stitched onto, in place (its roads, buildings and edits stay)' },
  out: { type: 'string', def: 'public/map/city.json', help: 'output city.json' },
  cache: { type: 'string', def: '.osm-cache', help: 'raw response cache dir' },
  ua: { type: 'string', def: 'roadster-flying-car-map-baker/1.0 (one-off offline bake for a three.js game)', help: 'HTTP User-Agent' },
  refresh: { type: 'bool', def: false, help: 'ignore the cache' },
  'dry-run': { type: 'bool', def: false, help: 'print the plan only (no network, no files)' },
  update: { type: 'string', def: '', help: 'a baked city.json: re-bake its parks, car parks (with their aisles), plazas, land use, rail and bike lanes in place, from its own centre and box (roads, buildings and edits stay)' },
};

// configuration (set by configure() from the options; read by the functions below at call time). AREA: what is
// charted (a box region without --area; chart() sets an outline), every feature's cut and keep test. COVERED: the names
// of the roads whose covered stretches area.json keeps however long (`covered`).
let ROOT, OUT, CACHE, REFRESH, CENTER, SIZE, OUTER, UA, COS0, CITY, CITY_BB, OH, OUTER_BB, AREA, COVERED = new Set();
export function configure(o = {}) {
  const d = (k) => (o[k] !== undefined ? o[k] : SPEC[k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())].def);
  ROOT = process.cwd();
  OUT = path.resolve(d('out')); CACHE = path.resolve(d('cache')); REFRESH = !!d('refresh');
  CENTER = { lat: d('lat'), lon: d('lon') };
  SIZE = d('size');
  UA = d('ua');
  COS0 = Math.cos(CENTER.lat * DEG);
  const bx = d('box'), H = SIZE / 2;
  CITY = bx.length === 4 ? { minX: bx[0], maxX: bx[2], minZ: bx[1], maxZ: bx[3] } : { minX: -H, maxX: H, minZ: -H, maxZ: H };
  SIZE = Math.max(CITY.maxX - CITY.minX, CITY.maxZ - CITY.minZ);
  CITY_BB = bboxFor(CITY.minX, CITY.minZ, CITY.maxX, CITY.maxZ);
  setOuter(d('outer'));
  AREA = boxRegion(CITY); COVERED = new Set();
}
const setOuter = (v) => { OUTER = v; OH = OUTER / 2; OUTER_BB = bboxFor(-OH, -OH, OH, OH); };

const MIRRORS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

// ---------------------------------------------------------------- projection
const R = 6378137;
const DEG = Math.PI / 180;
const proj = (lat, lon) => [(lon - CENTER.lon) * DEG * R * COS0, -(lat - CENTER.lat) * DEG * R];
const unprojLat = (z) => CENTER.lat - z / (DEG * R);
const unprojLon = (x) => CENTER.lon + x / (DEG * R * COS0);
function bboxFor(minX, minZ, maxX, maxZ) { // returns overpass (s,w,n,e)
  return [unprojLat(maxZ), unprojLon(minX), unprojLat(minZ), unprojLon(maxX)].map((v) => +v.toFixed(6));
}
const bbStr = (b) => b.join(',');
/**
 * What the bake asks Overpass for, by feature: its statements for one bbox (s,w,n,e). The tracks include the ones
 * under the street (bakeRail finds the portals by them); `uses` is the land use that says what the bare ground is
 * (bakeUses); `facilities` what the shops, offices, grounds and stations are (bakeFacilities).
 */
const FEATURES = {
  buildings: (b) => `way["building"](${b});relation["building"](${b});`,
  parts: (b) => `way["building:part"](${b});relation["building:part"](${b});`,
  roads: (b) => `way["highway"](${b});`,
  points: (b) => `node["highway"~"^(traffic_signals|street_lamp)$"](${b});node["natural"="tree"](${b});`,
  water: (b) => `way["natural"="water"](${b});relation["natural"="water"](${b});way["man_made"~"^(pier|breakwater|groyne)$"](${b});relation["man_made"="pier"](${b});`,
  coast: () => `way["natural"="coastline"](${bbStr(OUTER_BB)});`,
  green: (b) => `way["leisure"~"^(park|garden|playground|pitch|dog_park|common)$"](${b});relation["leisure"~"^(park|garden)$"](${b});way["landuse"~"^(grass|greenery|recreation_ground|village_green|forest|flowerbed|meadow)$"](${b});way["natural"~"^(wood|scrub|grassland|shrubbery)$"](${b});`,
  rail: (b) => `way["railway"~"^(rail|light_rail|tram|narrow_gauge|funicular|subway)$"](${b});`,
  parking: (b) => `way["amenity"="parking"](${b});relation["amenity"="parking"](${b});way["place"="square"](${b});`,
  uses: (b) => ['"landuse"~"^(residential|commercial|retail|office|industrial|railway|depot|garages|construction|brownfield|greenfield|institutional|religious|education)$"', '"amenity"~"^(university|college|school|kindergarten|hospital|place_of_worship)$"']
    .map((f) => `way[${f}](${b});relation[${f}](${b});`).join(''),
  facilities: (b) => `nwr["amenity"]["amenity"!~"^(parking|parking_space)$"](${b});${['shop', 'tourism', 'healthcare', 'office', 'advertising'].map((k) => `nwr["${k}"](${b});`).join('')}nwr["leisure"]["leisure"!~"^(park|garden|playground|pitch|dog_park|common|nature_reserve)$"](${b});node["highway"="bus_stop"](${b});nwr["railway"~"^(station|halt|platform)$"](${b});nwr["public_transport"~"^(station|platform)$"](${b});`,
};
/** An Overpass job [name, query] for feature(s) `fs` over bbox `bb` (default: the city's box). */
const job = (name, fs, bb = CITY_BB) => [name, `(${[].concat(fs).map((f) => FEATURES[f](bbStr(bb))).join('')});${fs === 'points' ? 'out body;' : 'out body geom;'}`];
/**
 * The jobs for features `fs` over the bake's area: one a feature over the box, named after it; for an outline one job
 * per 900 m piece (a grid from the centre) that the area touches, named `name_i_k`.
 */
function areaJobs(fs, name) {
  if (AREA.box) return fs.map((f) => job(f, f));
  const [x0, z0, x1, z1] = AREA.bb, P = 900, jobs = [];
  for (let i = Math.floor(x0 / P); i * P < x1; i++) for (let k = Math.floor(z0 / P); k * P < z1; k++) {
    let hit = false; // the area in the piece: sampled every 20 m
    for (let x = i * P; x <= (i + 1) * P && !hit; x += 20) for (let z = k * P; z <= (k + 1) * P && !hit; z += 20) hit = AREA.inside(x, z);
    if (hit) jobs.push(job(`${name}_${i}_${k}`, fs, bboxFor(i * P, k * P, (i + 1) * P, (k + 1) * P)));
  }
  return jobs;
}
/** Run Overpass jobs: their elements, each once. */
async function fetchJobs(jobs) {
  const out = [], seen = new Set();
  fs.mkdirSync(CACHE, { recursive: true });
  for (const [name, q] of jobs) {
    const j = await overpass(name, q);
    if (!j) throw new Error(`Overpass failed for ${name}`);
    for (const e of j.elements) { const k = e.type[0] + e.id; if (!seen.has(k)) { seen.add(k); out.push(e); } }
  }
  return out;
}
/** The Overpass job for every road in the city's box: [name, query]. */
export const roadsJob = () => job('roads', 'roads');
/** The Overpass job for every building outline in the city's box: [name, query]. */
export const buildingsJob = () => job('buildings', 'buildings');
/** The Overpass job for every area that covers ground in the city's box (buildings, land use, parking, squares, water, rail): [name, query]. */
export const groundJob = () => ['ground', `(${['building', 'landuse', 'leisure', 'amenity', 'natural', 'place', 'area:highway', 'railway', 'man_made', 'public_transport']
  .map((k) => `way["${k}"](${bbStr(CITY_BB)});relation["${k}"](${bbStr(CITY_BB)});`).join('')});out body geom;`];

// ---------------------------------------------------------------- fetching
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function overpass(name, body, { maxRounds = 7 } = {}) {
  if (process.env.OSM_EXTRACT) { // a file on disk in place of the servers (tools/osm-extract.py)
    const j = await localOverpass(process.env.OSM_EXTRACT, body);
    console.log(`  [extract] ${name}: ${j.elements.length} elements`);
    return j;
  }
  let qh = 0; for (let i = 0; i < body.length; i++) qh = (Math.imul(qh, 31) + body.charCodeAt(i)) | 0;
  const cacheFile = path.join(CACHE, `${name}_${(qh >>> 0).toString(36)}.json`);
  if (!REFRESH && fs.existsSync(cacheFile)) {
    const j = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    console.log(`  [cache] ${name}: ${j.elements.length} elements`);
    return j;
  }
  const q = `[out:json][timeout:180][maxsize:536870912];\n${body}`;
  let wait = 4000;
  for (let round = 0; round < maxRounds; round++) {
    for (const url of MIRRORS) {
      const t0 = Date.now();
      try {
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), 200000);
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
          body: 'data=' + encodeURIComponent(q),
          signal: ctl.signal,
        });
        clearTimeout(timer);
        const text = await res.text();
        if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 80).replace(/\s+/g, ' ')}`);
        let j;
        try { j = JSON.parse(text); } catch { throw new Error('non-JSON response: ' + text.slice(0, 80).replace(/\s+/g, ' ')); }
        if (j.remark && /error|timed out|out of memory/i.test(j.remark)) throw new Error('remark: ' + j.remark);
        if (!Array.isArray(j.elements)) throw new Error('no elements');
        fs.writeFileSync(cacheFile, JSON.stringify(j));
        console.log(`  ${name}: ${j.elements.length} elements from ${new URL(url).host} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
        return j;
      } catch (e) {
        console.log(`  ${name}: ${new URL(url).host} failed (${e.name === 'AbortError' ? 'timeout' : e.message})`);
      }
    }
    console.log(`  ${name}: round ${round + 1}/${maxRounds} failed, waiting ${(wait / 1000) | 0}s`);
    await sleep(wait);
    wait = Math.min(wait * 2, 90000);
  }
  return null;
}

// ---- Fallback: OSM editing API in small tiles, converted to Overpass `out geom` shaped elements.
async function osmApiGet(url, cacheName) {
  const cacheFile = cacheName && path.join(CACHE, cacheName + '.json');
  if (cacheFile && !REFRESH && fs.existsSync(cacheFile)) return JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
  let wait = 3000;
  for (let i = 0; i < 6; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
      const text = await res.text();
      if (!res.ok) throw new Error(`HTTP ${res.status} ${text.slice(0, 80)}`);
      const j = JSON.parse(text);
      if (cacheFile) fs.writeFileSync(cacheFile, text);
      return j;
    } catch (e) {
      console.log(`  osm api ${url.slice(0, 90)} failed (${e.message}); retry in ${wait / 1000}s`);
      await sleep(wait); wait *= 2;
    }
  }
  return null;
}

async function osmApiFallback() {
  console.log('All Overpass mirrors failed -> falling back to the OSM API (tiled map calls).');
  const N = 8; // 8x8 tiles of ~212 m
  const nodes = new Map(), ways = new Map(), rels = new Map();
  const ingest = (j) => {
    for (const e of j.elements) {
      if (e.type === 'node') nodes.set(e.id, e);
      else if (e.type === 'way') ways.set(e.id, e);
      else if (e.type === 'relation') rels.set(e.id, e);
    }
  };
  for (let i = 0; i < N; i++) for (let k = 0; k < N; k++) {
    const W = CITY.maxX - CITY.minX, D = CITY.maxZ - CITY.minZ;
    const x0 = CITY.minX + (W * i) / N, x1 = CITY.minX + (W * (i + 1)) / N;
    const z0 = CITY.minZ + (D * k) / N, z1 = CITY.minZ + (D * (k + 1)) / N;
    const [s, w, n, e] = bboxFor(x0, z0, x1, z1);
    const j = await osmApiGet(`https://api.openstreetmap.org/api/0.6/map.json?bbox=${w},${s},${e},${n}`, `osmapi_${i}_${k}`);
    if (!j) throw new Error('OSM API tile failed');
    ingest(j);
    process.stdout.write(`\r  tiles ${i * N + k + 1}/${N * N}  nodes ${nodes.size} ways ${ways.size} rels ${rels.size}   `);
    await sleep(400);
  }
  console.log();
  // complete building / water multipolygon relations and coastline ways
  for (const r of rels.values()) {
    const t = r.tags || {};
    if (t.type !== 'multipolygon') continue;
    if (!(t.building || t['building:part'] || t.natural === 'water' || t.leisure || t.amenity === 'parking' || t.man_made === 'pier')) continue;
    if (r.members.every((m) => m.type !== 'way' || (ways.has(m.ref) && ways.get(m.ref).nodes.every((id) => nodes.has(id))))) continue;
    const j = await osmApiGet(`https://api.openstreetmap.org/api/0.6/relation/${r.id}/full.json`, `osmapi_rel_${r.id}`);
    if (j) ingest(j);
    await sleep(300);
  }
  for (const w of [...ways.values()]) {
    if ((w.tags || {}).natural !== 'coastline') continue;
    if (w.nodes.every((id) => nodes.has(id))) continue;
    const j = await osmApiGet(`https://api.openstreetmap.org/api/0.6/way/${w.id}/full.json`, `osmapi_way_${w.id}`);
    if (j) ingest(j);
    await sleep(300);
  }
  const geomOf = (w) => w.nodes.map((id) => nodes.get(id)).filter(Boolean).map((n) => ({ lat: n.lat, lon: n.lon }));
  const elements = [];
  for (const n of nodes.values()) if (n.tags) elements.push(n);
  for (const w of ways.values()) elements.push({ type: 'way', id: w.id, tags: w.tags || {}, nodes: w.nodes, geometry: geomOf(w) });
  for (const r of rels.values()) {
    elements.push({
      type: 'relation', id: r.id, tags: r.tags || {},
      members: r.members.map((m) => (m.type === 'way' && ways.has(m.ref) ? { type: 'way', ref: m.ref, role: m.role, geometry: geomOf(ways.get(m.ref)) } : { type: m.type, ref: m.ref, role: m.role })),
    });
  }
  return elements;
}

// ---------------------------------------------------------------- geometry helpers
const r1 = (v) => Math.round(v * 10) / 10;
function signedArea(p) {
  let a = 0;
  for (let i = 0, n = p.length; i < n; i++) { const q = p[i], s = p[(i + 1) % n]; a += q[0] * s[1] - s[0] * q[1]; }
  return a / 2;
}
function dpSimplify(pts, tol, keep) { // open polyline Douglas-Peucker; keep: optional Set of indices to force
  if (pts.length <= 2) return pts.map((_, i) => i);
  const mark = new Uint8Array(pts.length); mark[0] = mark[pts.length - 1] = 1;
  if (keep) for (const i of keep) mark[i] = 1;
  const stack = [];
  // split at forced indices first
  let prev = 0;
  for (let i = 1; i < pts.length; i++) if (mark[i]) { stack.push([prev, i]); prev = i; }
  const tol2 = tol * tol;
  while (stack.length) {
    const [a, b] = stack.pop();
    if (b <= a + 1) continue;
    const [ax, az] = pts[a], [bx, bz] = pts[b];
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
    let best = -1, bi = -1;
    for (let i = a + 1; i < b; i++) {
      const [px, pz] = pts[i];
      let t = L2 > 0 ? ((px - ax) * dx + (pz - az) * dz) / L2 : 0; t = Math.max(0, Math.min(1, t));
      const ex = ax + t * dx - px, ez = az + t * dz - pz, d = ex * ex + ez * ez;
      if (d > best) { best = d; bi = i; }
    }
    if (best > tol2) { mark[bi] = 1; stack.push([a, bi], [bi, b]); }
  }
  const out = [];
  for (let i = 0; i < pts.length; i++) if (mark[i]) out.push(i);
  return out;
}
function cleanRing(ring, tol, minArea) {
  let p = ring.map(([x, z]) => [x, z]);
  if (p.length > 1) { const a = p[0], b = p[p.length - 1]; if (Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6) p.pop(); }
  p = p.filter((q, i) => { const n = p[(i + 1) % p.length]; return Math.hypot(q[0] - n[0], q[1] - n[1]) > 0.05; });
  if (p.length < 3) return null;
  if (tol > 0 && p.length > 4) {
    const closed = p.concat([p[0]]);
    // start the simplification at the point farthest from p[0] too, so the ring is split in two halves
    let far = 0, fd = -1;
    for (let i = 0; i < p.length; i++) { const d = (p[i][0] - p[0][0]) ** 2 + (p[i][1] - p[0][1]) ** 2; if (d > fd) { fd = d; far = i; } }
    const idx = dpSimplify(closed, tol, new Set([far]));
    p = idx.slice(0, -1).map((i) => closed[i]);
  }
  // remove (near) collinear points
  for (let pass = 0; pass < 2 && p.length > 3; pass++) {
    p = p.filter((q, i) => {
      const a = p[(i + p.length - 1) % p.length], b = p[(i + 1) % p.length];
      const cr = (q[0] - a[0]) * (b[1] - a[1]) - (q[1] - a[1]) * (b[0] - a[0]);
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return L < 1e-6 ? false : Math.abs(cr) / L > 0.04;
    });
  }
  if (p.length < 3) return null;
  const A = signedArea(p);
  if (!isFinite(A) || Math.abs(A) < minArea) return null;
  return p.map(([x, z]) => [r1(x), r1(z)]);
}
function pip(x, z, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
function centroid(ring) {
  let a = 0, cx = 0, cz = 0;
  for (let i = 0, n = ring.length; i < n; i++) {
    const [x0, z0] = ring[i], [x1, z1] = ring[(i + 1) % n];
    const f = x0 * z1 - x1 * z0; a += f; cx += (x0 + x1) * f; cz += (z0 + z1) * f;
  }
  if (Math.abs(a) < 1e-9) { let sx = 0, sz = 0; for (const [x, z] of ring) { sx += x; sz += z; } return [sx / ring.length, sz / ring.length]; }
  return [cx / (3 * a), cz / (3 * a)];
}
const inRect = (x, z, r, m = 0) => x >= r.minX - m && x <= r.maxX + m && z >= r.minZ - m && z <= r.maxZ + m;

// Clip a polyline (array of [x,z] with parallel flags array) to a rectangle. Returns pieces [{pts, flags, inStart, inEnd}]
function clipPolyline(pts, flags, rc) {
  const pieces = [];
  let cur = null;
  const inside = (p) => p[0] >= rc.minX && p[0] <= rc.maxX && p[1] >= rc.minZ && p[1] <= rc.maxZ;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    // Liang-Barsky
    let t0 = 0, t1 = 1; const dx = b[0] - a[0], dz = b[1] - a[1];
    const P = [-dx, dx, -dz, dz], Q = [a[0] - rc.minX, rc.maxX - a[0], a[1] - rc.minZ, rc.maxZ - a[1]];
    let ok = true;
    for (let k = 0; k < 4; k++) {
      if (P[k] === 0) { if (Q[k] < 0) { ok = false; break; } }
      else { const t = Q[k] / P[k]; if (P[k] < 0) { if (t > t1) { ok = false; break; } if (t > t0) t0 = t; } else { if (t < t0) { ok = false; break; } if (t < t1) t1 = t; } }
    }
    if (!ok) { if (cur) { pieces.push(cur); cur = null; } continue; }
    const pa = t0 > 0 ? [a[0] + dx * t0, a[1] + dz * t0] : a;
    const pb = t1 < 1 ? [a[0] + dx * t1, a[1] + dz * t1] : b;
    if (!cur) cur = { pts: [pa], flags: [t0 > 0 ? 0 : flags[i]], startClipped: t0 > 0 || !inside(a), endClipped: false, i0: i };
    cur.pts.push(pb); cur.flags.push(t1 < 1 ? 0 : flags[i + 1]);
    cur.endClipped = t1 < 1;
    cur.i1 = i + 1;
    if (t1 < 1) { pieces.push(cur); cur = null; }
  }
  if (cur) pieces.push(cur);
  return pieces.filter((p) => p.pts.length >= 2);
}

// ---------------------------------------------------------------- the charted area (docs/MAP_GUIDE.md, "Shapes")
const segsOf = (p) => p.slice(1).map((q, i) => [p[i], q]);
const ringSegs = (r) => r.map((q, i) => [q, r[(i + 1) % r.length]]);
const rectRing = (b) => [[b.minX, b.minZ], [b.maxX, b.minZ], [b.maxX, b.maxZ], [b.minX, b.maxZ]];
/** Segments in a grid: cross(a, b) -> the ts along a-b where it crosses one; dist(x, z, r) -> the nearest within r, else Infinity. */
function segIndex(segs, cell = 64) {
  const grid = new Map(), cells = (x0, z0, x1, z1, f) => {
    for (let i = Math.floor(x0 / cell); i <= Math.floor(x1 / cell); i++) for (let k = Math.floor(z0 / cell); k <= Math.floor(z1 / cell); k++) f(i * 65536 + k);
  };
  for (const s of segs) cells(Math.min(s[0][0], s[1][0]), Math.min(s[0][1], s[1][1]), Math.max(s[0][0], s[1][0]), Math.max(s[0][1], s[1][1]), (k) => (grid.get(k) || grid.set(k, []).get(k)).push(s));
  const near = (x0, z0, x1, z1) => { const out = new Set(); cells(x0, z0, x1, z1, (k) => { for (const s of grid.get(k) || []) out.add(s); }); return out; };
  return {
    cross(a, b) {
      const out = [], dx = b[0] - a[0], dz = b[1] - a[1];
      for (const [p, q] of near(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]))) {
        const ex = q[0] - p[0], ez = q[1] - p[1], den = dx * ez - dz * ex, wx = p[0] - a[0], wz = p[1] - a[1];
        if (!den) continue;
        const t = (wx * ez - wz * ex) / den, u = (wx * dz - wz * dx) / den;
        if (t >= 0 && t <= 1 && u >= 0 && u <= 1) out.push(t);
      }
      return out;
    },
    dist(x, z, r) {
      let d = Infinity;
      for (const [p, q] of near(x - r, z - r, x + r, z + r)) { const s = segNear(x, z, p, q); d = Math.min(d, Math.hypot(s[0] - x, s[1] - z)); }
      return d;
    },
  };
}
/**
 * A region of the bake frame: inside(x, z, m) (or within m of it), touches(ring) (a vertex or the centre inside: an
 * area is kept whole), clip(pts, flags) (the pieces of a polyline inside it, as clipPolyline), edges (segIndex of its
 * edge). A box keeps inRect and clipPolyline (a bake without --area is the bake it always was).
 */
const region = (o) => ({ touches: (ring) => ring.some(([x, z]) => o.inside(x, z)) || o.inside(...centroid(ring)), clip: (pts, flags) => clipBy(o.inside, o.edges, pts, flags), ...o });
const boxRegion = (rc) => region({ box: rc, bb: [rc.minX, rc.minZ, rc.maxX, rc.maxZ], inside: (x, z, m = 0) => inRect(x, z, rc, m), clip: (pts, flags) => clipPolyline(pts, flags, rc), edges: segIndex(ringSegs(rectRing(rc))) });
/** The charted outline's rings (no holes): inside one, or within m of one's edge. */
export function ringRegion(rings) {
  const edges = segIndex(rings.flatMap(ringSegs)), bbs = rings.map(bbOf);
  const inRing = (x, z) => rings.some((r, i) => x >= bbs[i][0] && x <= bbs[i][2] && z >= bbs[i][1] && z <= bbs[i][3] && pip(x, z, r));
  return region({ rings, edges, bb: bbs.reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]), inside: (x, z, m = 0) => inRing(x, z) || (m > 0 && edges.dist(x, z, m) <= m) });
}
/** What a holds and b does not (--add: the new parts, outside the map's own area b). A ring is new when it touches a and not b. */
const minus = (a, b) => region({ bb: a.bb, inside: (x, z, m = 0) => a.inside(x, z, m) && !b.inside(x, z, m), touches: (ring) => a.touches(ring) && !b.touches(ring), edges: { cross: (p, q) => [...a.edges.cross(p, q), ...b.edges.cross(p, q)] } });
/** clipPolyline for any region: the polyline is cut where it crosses the region's edges, the runs inside kept. */
function clipBy(inside, edges, pts, flags) {
  const pieces = [];
  let cur = null;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], at = (t) => (t <= 0 ? a : t >= 1 ? b : [a[0] + dx * t, a[1] + dz * t]);
    const ts = [0, ...edges.cross(a, b).filter((t) => t > 0 && t < 1), 1].sort((p, q) => p - q);
    for (let j = 0; j + 1 < ts.length; j++) {
      const t0 = ts[j], t1 = ts[j + 1];
      if (t1 - t0 < 1e-9) continue;
      if (!inside(a[0] + dx * (t0 + t1) / 2, a[1] + dz * (t0 + t1) / 2)) { if (cur) { pieces.push(cur); cur = null; } continue; }
      if (!cur) cur = { pts: [at(t0)], flags: [t0 > 0 ? 0 : flags[i]], startClipped: t0 > 0, endClipped: false, i0: i };
      cur.pts.push(at(t1)); cur.flags.push(t1 < 1 ? 0 : flags[i + 1]);
      cur.endClipped = t1 < 1; cur.i1 = i + 1;
    }
  }
  if (cur) pieces.push(cur);
  return pieces.filter((p) => p.pts.length >= 2);
}

/**
 * The outline of a union of shapes ({ ring } a polygon; { line, r } every point within r of a polyline, a circle when
 * it is one point) as outer rings, counter-clockwise seen from above (signedArea < 0: x east, z south), holes filled.
 * Marching squares on a grid of nodes every c m, each crossing moved onto the shapes' exact edge (bisection), then
 * cleaned (cleanRing: 0.25 m, 0.1 m rounding). A box edge on the grid (an even number of metres) comes out exact.
 */
export function outline(shapes, c = 2) {
  for (const s of shapes) {
    const [x0, z0, x1, z1] = bbOf(s.ring || s.line), r = s.r || 0;
    s.bb = [x0 - r, z0 - r, x1 + r, z1 + r];
    if (s.ring) s.inside = (x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1 && pip(x, z, s.ring);
    else { const I = segIndex(s.line.length > 1 ? segsOf(s.line) : [[s.line[0], s.line[0]]], Math.max(32, r)); s.inside = (x, z) => I.dist(x, z, r) <= r; }
  }
  const bb = shapes.reduce((a, s) => [Math.min(a[0], s.bb[0]), Math.min(a[1], s.bb[1]), Math.max(a[2], s.bb[2]), Math.max(a[3], s.bb[3])], [Infinity, Infinity, -Infinity, -Infinity]);
  const X0 = c * Math.floor(bb[0] / c) - c, Z0 = c * Math.floor(bb[1] / c) - c, NX = Math.ceil((bb[2] - X0) / c) + 2, NZ = Math.ceil((bb[3] - Z0) / c) + 2;
  const v = new Uint8Array(NX * NZ), lo = (u, o) => Math.max(0, Math.ceil((u - o) / c)), hi = (u, o, n) => Math.min(n - 1, Math.floor((u - o) / c));
  for (const s of shapes) {
    if (s.ring) for (let k = lo(s.bb[1], Z0); k <= hi(s.bb[3], Z0, NZ); k++) { // a polygon by scan lines
      const z = Z0 + k * c, xs = [];
      for (const [[ax, az], [bx, bz]] of ringSegs(s.ring)) if ((az > z) !== (bz > z)) xs.push(ax + ((z - az) * (bx - ax)) / (bz - az));
      xs.sort((p, q) => p - q);
      for (let j = 0; j + 1 < xs.length; j += 2) for (let i = lo(xs[j], X0); i <= hi(xs[j + 1], X0, NX); i++) v[i + k * NX] = 1;
    } else for (const [a, b] of s.line.length > 1 ? segsOf(s.line) : [[s.line[0], s.line[0]]]) { // a line by segments
      for (let k = lo(Math.min(a[1], b[1]) - s.r, Z0); k <= hi(Math.max(a[1], b[1]) + s.r, Z0, NZ); k++) for (let i = lo(Math.min(a[0], b[0]) - s.r, X0); i <= hi(Math.max(a[0], b[0]) + s.r, X0, NX); i++) {
        const x = X0 + i * c, z = Z0 + k * c, q = segNear(x, z, a, b);
        if (Math.hypot(q[0] - x, q[1] - z) <= s.r) v[i + k * NX] = 1;
      }
    }
  }
  // holes filled: the outside is what the grid's border reaches
  const stack = [0];
  v[0] = 2;
  while (stack.length) {
    const n = stack.pop(), i = n % NX;
    for (const m of [i > 0 ? n - 1 : -1, i < NX - 1 ? n + 1 : -1, n - NX, n + NX]) if (m >= 0 && m < v.length && !v[m]) { v[m] = 2; stack.push(m); }
  }
  for (let n = 0; n < v.length; n++) v[n] = v[n] === 2 ? 0 : 1;
  // marching squares: an edge id is 2 * node (+1 for the edge down from it); its point lies on the exact boundary
  const exact = (x, z) => shapes.some((s) => s.inside(x, z)), pts = new Map(), next = new Map();
  const point = (id) => {
    if (pts.has(id)) return pts.get(id);
    const n = id >> 1, m = id & 1 ? n + NX : n + 1;
    let a = [X0 + (n % NX) * c, Z0 + Math.floor(n / NX) * c], b = [X0 + (m % NX) * c, Z0 + Math.floor(m / NX) * c];
    if (!v[n]) [a, b] = [b, a];
    for (let j = 0; j < 40; j++) { const q = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (exact(q[0], q[1])) a = q; else b = q; }
    pts.set(id, a);
    return a;
  };
  const SEG = [[], [[3, 0]], [[0, 1]], [[3, 1]], [[1, 2]], [[3, 0], [1, 2]], [[0, 2]], [[3, 2]], [[2, 3]], [[0, 2]], [[0, 1], [2, 3]], [[1, 2]], [[1, 3]], [[0, 1]], [[0, 3]], []];
  for (let k = 0; k + 1 < NZ; k++) for (let i = 0; i + 1 < NX; i++) {
    const n = i + k * NX, cs = v[n] | (v[n + 1] << 1) | (v[n + 1 + NX] << 2) | (v[n + NX] << 3);
    if (!cs || cs === 15) continue;
    const e = [2 * n, 2 * (n + 1) + 1, 2 * (n + NX), 2 * n + 1];
    for (const [p, q] of SEG[cs]) { (next.get(e[p]) || next.set(e[p], []).get(e[p])).push(e[q]); (next.get(e[q]) || next.set(e[q], []).get(e[q])).push(e[p]); }
  }
  const rings = [], done = new Set();
  for (const id0 of next.keys()) {
    if (done.has(id0)) continue;
    const ring = [];
    for (let id = id0, prev = -1; !done.has(id);) { done.add(id); ring.push(point(id)); const [p, q] = next.get(id); [prev, id] = [id, p !== prev ? p : q]; }
    const r = cleanRing(ring, 0.25, 100);
    if (r) rings.push(signedArea(r) > 0 ? r.reverse() : r);
  }
  return rings;
}

// ---------------------------------------------------------------- tag helpers
function parseLen(v) {
  if (v == null) return NaN;
  const s = String(v).trim().replace(',', '.');
  let m = s.match(/^(-?\d+(?:\.\d+)?)\s*'\s*(?:(\d+(?:\.\d+)?)\s*")?$/);
  if (m) return parseFloat(m[1]) * 0.3048 + (m[2] ? parseFloat(m[2]) * 0.0254 : 0);
  m = s.match(/^(-?\d+(?:\.\d+)?)\s*(m|meters?|metres?|ft|feet|foot)?\b/i);
  if (!m) return NaN;
  const n = parseFloat(m[1]);
  return m[2] && /^f/i.test(m[2]) ? n * 0.3048 : n;
}
function hash32(n) { n = (n ^ 61) ^ (n >>> 16); n = (n + (n << 3)) | 0; n ^= n >>> 4; n = Math.imul(n, 0x27d4eb2d); n ^= n >>> 15; return (n >>> 0) / 4294967296; }

// Height (m) of the top of level `l` (also a part's base at building:min_level). Measured on OSM buildings of 8+ levels
// with both tags (2026-12): offices and other non-residential run about 3.9-4.05 m a level in Chicago and Atlanta,
// homes and hotels about 3.2-3.5. So 3.2 m a level up to the 8th, then 4.05 m for non-residential: the same function
// for a part's top and the next part's base, so stacked parts stay joined.
const RESIDENTIAL = /^(house|detached|semidetached_house|terrace|residential|apartments|dormitory|hotel)$/;
export const levelHeight = (l, type) => l * 3.2 + 1 + (RESIDENTIAL.test(type || '') ? 0 : Math.max(0, l - 8) * 0.85);

function buildingHeight(tags, id, area, type) {
  let h = parseLen(tags.height);
  let lv = parseFloat(tags['building:levels']);
  if (!isFinite(lv) || lv <= 0) lv = 0;
  if (!(h > 0)) {
    if (lv > 0) h = levelHeight(lv, type || tags.building);
    else {
      const t = tags.building || tags['building:part'] || 'yes';
      const rnd = hash32(id | 0);
      switch (t) {
        case 'house': case 'detached': case 'semidetached_house': case 'terrace': h = 7 + rnd * 3; break;
        case 'residential': case 'apartments': h = 10 + rnd * 8; break;
        case 'garage': case 'garages': case 'shed': case 'hut': case 'kiosk': case 'roof': case 'carport': h = 3 + rnd; break;
        case 'retail': case 'supermarket': h = 6 + rnd * 4; break;
        case 'industrial': case 'warehouse': h = 9 + rnd * 4; break;
        case 'church': case 'cathedral': h = 15 + rnd * 8; break;
        case 'parking': h = 12 + rnd * 8; break;
        case 'hotel': h = 25 + rnd * 25; break;
        case 'office': case 'commercial': h = 20 + rnd * 20; break;
        case 'train_station': case 'transportation': h = 12 + rnd * 6; break;
        default: h = area > 1500 ? 20 + rnd * 25 : area > 400 ? 12 + rnd * 18 : 8 + rnd * 8;
      }
    }
  }
  return { h, lv };
}

const DRIVABLE = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street',
  'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link', 'service', 'road', 'busway']);
const MAJOR = new Set([...DRIVABLE].filter((c) => c !== 'service' && c !== 'busway'));
const MINOR_KEEP = new Set(['pedestrian', 'footway', 'path', 'cycleway', 'track', 'steps']);
const isYes = (v) => v != null && v !== 'no' && v !== '0' && v !== 'false';
// bike lanes on the carriageway, [left, right] of the way's direction: 0 none, 1 a painted lane, 2 a track (buffered or
// kerb-separated, on the street's paving); `cycleway=lane` on a one-way street is its right side, `opposite_*` its left
const BIKE_KIND = { lane: 1, opposite_lane: 1, track: 2, opposite_track: 2 };
const bikeSides = (t, oneway) => {
  const k = (v) => BIKE_KIND[v] || 0, both = k(t['cycleway:both']), c = k(t.cycleway);
  const l = k(t['cycleway:left']) || both, r = k(t['cycleway:right']) || both;
  if (l || r || !c) return [l, r];
  return !oneway ? [c, c] : /^opposite/.test(t.cycleway) ? [c, 0] : [0, c];
};

// ---------------------------------------------------------------- multipolygon assembly
function joinRings(segs) { // segs: arrays of [x,z]; returns closed rings (without repeated last point)
  const rings = [];
  const open = segs.filter((s) => s.length >= 2).map((s) => s.slice());
  const same = (a, b) => Math.abs(a[0] - b[0]) < 0.01 && Math.abs(a[1] - b[1]) < 0.01;
  while (open.length) {
    let cur = open.shift();
    let guard = 0;
    while (!same(cur[0], cur[cur.length - 1]) && guard++ < 10000) {
      const end = cur[cur.length - 1];
      let k = open.findIndex((s) => same(s[0], end) || same(s[s.length - 1], end));
      if (k < 0) break;
      let s = open.splice(k, 1)[0];
      if (!same(s[0], end)) s = s.reverse();
      cur = cur.concat(s.slice(1));
    }
    if (cur.length >= 4) rings.push(cur); // unclosed rings are closed implicitly
  }
  return rings;
}
export function elementPolygons(e) { // returns [{outer, holes:[...]}] in projected coords (configure() first)
  if (e.type === 'way') {
    if (!e.geometry || e.geometry.length < 4) return [];
    const g = e.geometry.filter(Boolean);
    const a = g[0], b = g[g.length - 1];
    if (a.lat !== b.lat || a.lon !== b.lon) return [];
    return [{ outer: g.map((n) => proj(n.lat, n.lon)), holes: [] }];
  }
  if (e.type === 'relation') {
    const outers = [], inners = [];
    for (const m of e.members || []) {
      if (m.type !== 'way' || !m.geometry) continue;
      const pts = m.geometry.filter(Boolean).map((n) => proj(n.lat, n.lon));
      if (m.role === 'inner') inners.push(pts); else outers.push(pts);
    }
    const O = joinRings(outers), I = joinRings(inners);
    const polys = O.map((o) => ({ outer: o, holes: [] }));
    for (const h of I) {
      const c = h[0];
      const host = polys.find((p) => pip(c[0], c[1], p.outer));
      if (host) host.holes.push(h);
    }
    return polys;
  }
  return [];
}

// ---------------------------------------------------------------- coastline -> land polygons
function coastToLand(coastWays, rc) {
  // merge into chains
  const chains = joinOpenChains(coastWays);
  // reverse: OSM coastline has land on the LEFT; after reversing, land is on the RIGHT, which in the
  // x-right/z-down (map seen from above) frame means land rings run clockwise.
  const pieces = [], rings = [];
  for (const ch of chains) {
    const c = ch.slice().reverse();
    const closed = Math.hypot(c[0][0] - c[c.length - 1][0], c[0][1] - c[c.length - 1][1]) < 0.01;
    if (closed && c.every((p) => inRect(p[0], p[1], rc))) { rings.push(c.slice(0, -1)); continue; }
    for (const pc of clipPolyline(c, c.map(() => 0), rc)) pieces.push(snapPiece(pc.pts, rc));
  }
  const W = rc.maxX - rc.minX, Hh = rc.maxZ - rc.minZ, P = 2 * (W + Hh);
  const per = ([x, z]) => {
    const e = 1e-6;
    if (Math.abs(z - rc.minZ) < e) return x - rc.minX;
    if (Math.abs(x - rc.maxX) < e) return W + (z - rc.minZ);
    if (Math.abs(z - rc.maxZ) < e) return W + Hh + (rc.maxX - x);
    return 2 * W + Hh + (rc.maxZ - z);
  };
  const corners = [[rc.maxX, rc.minZ, W], [rc.maxX, rc.maxZ, W + Hh], [rc.minX, rc.maxZ, 2 * W + Hh], [rc.minX, rc.minZ, P]];
  const polys = [];
  const used = new Array(pieces.length).fill(false);
  for (let s = 0; s < pieces.length; s++) {
    if (used[s]) continue;
    const poly = [];
    let k = s, guard = 0;
    while (guard++ < 1000) {
      used[k] = true;
      poly.push(...pieces[k]);
      const pOut = per(pieces[k][pieces[k].length - 1]);
      // next entry clockwise
      let best = -1, bd = Infinity;
      for (let j = 0; j < pieces.length; j++) {
        if (used[j] && j !== s) continue;
        let d = per(pieces[j][0]) - pOut; if (d < 0) d += P;
        if (d < bd) { bd = d; best = j; }
      }
      if (best < 0) break;
      // corners passed between pOut and pOut+bd
      const cs = [];
      for (const [cx, cz, cp] of corners) {
        for (const base of [0, P]) { let d = cp + base - pOut; if (d > 1e-6 && d < bd - 1e-6) cs.push([d, [cx, cz]]); }
      }
      cs.sort((a, b) => a[0] - b[0]);
      for (const [, c] of cs) poly.push(c);
      if (best === s) break;
      k = best;
    }
    polys.push(poly);
  }
  if (!pieces.length) polys.push([[rc.minX, rc.minZ], [rc.maxX, rc.minZ], [rc.maxX, rc.maxZ], [rc.minX, rc.maxZ]]);
  for (const r of rings) if (signedArea(r) > 0) polys.push(r); // clockwise on screen == positive shoelace in x/z(down)
  return polys;
}
/** The land rings [{ p }] of the coast's ways (bake-frame points) over the outer square; none without a coast. */
const bakeLand = (ways) => (ways.length ? coastToLand(ways, { minX: -OH, maxX: OH, minZ: -OH, maxZ: OH }) : [])
  .map((ring) => cleanRing(ring, 2.0, 200)).filter(Boolean).map((p) => ({ p }));
/**
 * The water areas `water` less those that are the sea: a tidal river or a harbour mapped as an area too (the East River)
 * lies outside the coast's `land` rings, where the water is drawn already, and taken for a pond it would level the bank
 * beside it. Sampled on a 24 x 24 grid over its box: 2 % of it or less on land. All of them on a map without a coast.
 */
export function withoutSea(water, land) {
  if (!land.length) return water;
  return water.filter(({ p }) => {
    const [x0, z0, x1, z1] = bbOf(p);
    let n = 0, on = 0;
    for (let i = 0.5; i < 24; i++) for (let k = 0.5; k < 24; k++) {
      const x = x0 + ((x1 - x0) * i) / 24, z = z0 + ((z1 - z0) * k) / 24;
      if (pip(x, z, p)) { n++; if (land.some((L) => pip(x, z, L.p))) on++; }
    }
    return !n || on > 0.02 * n;
  });
}
/**
 * The parks `parks` that run out over the sea cut at the coast (a shore park is mapped with the water off it: Hudson River
 * Park, two thirds river, would be a lawn on it): where more than 5 % of one lies outside every ring of `coast` and `piers`, what is
 * left on them, a park per piece of 200 m2 or more. The rest as they are; all of them on a map without a coast.
 */
export function onLand(parks, coast, piers = []) {
  if (!coast.length) return parks;
  const land = coast.concat(piers);
  const boxes = land.map((L) => bbOf(L.p));
  return parks.flatMap((q) => {
    const [x0, z0, x1, z1] = bbOf(q.p), near = land.filter((L, i) => boxes[i][0] <= x1 && boxes[i][2] >= x0 && boxes[i][1] <= z1 && boxes[i][3] >= z0);
    const shore = near.some((L) => L.p.some((p, i) => { const r = L.p[(i + 1) % L.p.length]; return Math.min(p[0], r[0]) <= x1 && Math.max(p[0], r[0]) >= x0 && Math.min(p[1], r[1]) <= z1 && Math.max(p[1], r[1]) >= z0; }));
    if (!shore) return near.some((L) => pip(q.p[0][0], q.p[0][1], L.p)) ? [q] : [];
    let n = 0, off = 0;
    for (let i = 0.5; i < 40; i++) for (let k = 0.5; k < 40; k++) {
      const x = x0 + ((x1 - x0) * i) / 40, z = z0 + ((z1 - z0) * k) / 40;
      if (pip(x, z, q.p)) { n++; if (!near.some((L) => pip(x, z, L.p))) off++; }
    }
    if (off <= 0.05 * n) return [q];
    return near.flatMap((L) => ringsMeet(q.p, L.p)).map((r) => cleanRing(r, 0.5, 200)).filter(Boolean).map((p) => ({ ...q, p }));
  });
}
/** The rings of what simple rings A and B both cover: the pieces of each boundary inside the other, joined end to end. */
function ringsMeet(A, B) {
  // (A a centimetre aside: a park's edge along the coast shares its points, and edges that lie on each other cross nowhere)
  const ccw = (r) => (r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) < 0 ? [...r].reverse() : r);
  const a = ccw(A).map(([x, z]) => [x + 0.0113, z + 0.0071]), b = ccw(B), cuts = [a.map(() => []), b.map(() => [])];
  let crossed = 0;
  for (let i = 0; i < a.length; i++) {
    const p = a[i], q = a[(i + 1) % a.length], rx = q[0] - p[0], rz = q[1] - p[1];
    for (let j = 0; j < b.length; j++) {
      const c = b[j], d = b[(j + 1) % b.length];
      if (Math.max(c[0], d[0]) < Math.min(p[0], q[0]) || Math.min(c[0], d[0]) > Math.max(p[0], q[0]) || Math.max(c[1], d[1]) < Math.min(p[1], q[1]) || Math.min(c[1], d[1]) > Math.max(p[1], q[1])) continue;
      const sx = d[0] - c[0], sz = d[1] - c[1], den = rx * sz - rz * sx; if (Math.abs(den) < 1e-12) continue;
      const t = ((c[0] - p[0]) * sz - (c[1] - p[1]) * sx) / den, u = ((c[0] - p[0]) * rz - (c[1] - p[1]) * rx) / den;
      if (t <= 0 || t >= 1 || u <= 0 || u >= 1) continue;
      const x = { id: crossed++, p: [p[0] + rx * t, p[1] + rz * t] };
      cuts[0][i].push([t, x]); cuts[1][j].push([u, x]);
    }
  }
  if (!crossed) return pip(a[0][0], a[0][1], b) ? [a] : pip(b[0][0], b[0][1], a) ? [b] : [];
  // each boundary as its runs from one crossing to the next; those inside the other ring stay, keyed by where they begin
  const from = new Map();
  for (const [r, cut, other] of [[a, cuts[0], b], [b, cuts[1], a]]) {
    const all = r.flatMap((p, i) => [{ p }, ...cut[i].sort((m, n) => m[0] - n[0]).map(([, x]) => x)]), s = all.findIndex((q) => q.id !== undefined);
    let run = null;
    for (let k = 0; k <= all.length; k++) {
      const q = all[(s + k) % all.length];
      if (run) run.push(q);
      if (q.id === undefined) continue;
      if (run) { const m = [(run[0].p[0] + run[1].p[0]) / 2, (run[0].p[1] + run[1].p[1]) / 2]; if (pip(m[0], m[1], other)) from.set(run[0].id, run); }
      run = [q];
    }
  }
  const out = [];
  while (from.size) {
    const first = from.keys().next().value, ring = [];
    for (let id = first; from.has(id);) { const run = from.get(id); from.delete(id); ring.push(...run.slice(0, -1).map((q) => q.p)); id = run.at(-1).id; }
    if (ring.length > 2) out.push(ring);
  }
  return out;
}
function snapPiece(pts, rc) { // make sure first/last point lie exactly on the rect boundary
  const snap = ([x, z]) => {
    const d = [Math.abs(x - rc.minX), Math.abs(rc.maxX - x), Math.abs(z - rc.minZ), Math.abs(rc.maxZ - z)];
    const k = d.indexOf(Math.min(...d));
    return k === 0 ? [rc.minX, z] : k === 1 ? [rc.maxX, z] : k === 2 ? [x, rc.minZ] : [x, rc.maxZ];
  };
  const p = pts.slice(); p[0] = snap(p[0]); p[p.length - 1] = snap(p[p.length - 1]);
  return p;
}
function joinOpenChains(segs) {
  const out = [];
  const open = segs.map((s) => s.slice());
  const same = (a, b) => Math.abs(a[0] - b[0]) < 0.01 && Math.abs(a[1] - b[1]) < 0.01;
  while (open.length) {
    let cur = open.shift();
    let changed = true;
    while (changed) {
      changed = false;
      for (let k = 0; k < open.length; k++) {
        const s = open[k];
        if (same(s[0], cur[cur.length - 1])) { cur = cur.concat(s.slice(1)); open.splice(k, 1); changed = true; break; }
        if (same(s[s.length - 1], cur[0])) { cur = s.concat(cur.slice(1)); open.splice(k, 1); changed = true; break; }
      }
    }
    out.push(cur);
  }
  return out;
}

// ---------------------------------------------------------------- main
// ---------------------------------------------------------------- roads
const isUnder = (t) => isYes(t.tunnel) || isYes(t.covered) || parseFloat(t.layer) < 0 || t.indoor === 'yes' || (t.level && parseFloat(t.level) < 0);
const wayLength = (w) => {
  const p = w.geometry.map((g) => proj(g.lat, g.lon));
  return p.reduce((L, q, i) => (i ? L + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0);
};

/** The point of the segment a-b nearest (x, z). */
const segNear = (x, z, a, b) => {
  const ex = b[0] - a[0], ez = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1)));
  return [a[0] + ex * t, a[1] + ez * t];
};
/** How near a ground road a covered street's end lies when it comes up to cross that road (m). */
const ROAD_ABOVE = 20;

/**
 * The through-road ways (UNDER_KEPT classes) under something (covered, tunnel, below ground) that are kept as ground
 * road: { kept: way ids, land: node id -> [x, z] where a kept end comes up onto the road above }. From each such way a
 * run grows through its ends into the other such ways that meet there, until every end of the run meets a road that
 * is under nothing; failing that, along its own street only (see grow), so a street that crosses a lower level at a
 * junction is judged without it; the run is kept
 * when it is at most COVERED_RUN long in all and is not the lower deck of a street (no road outside the run lies along
 * its middle) nor of a bridge (layer above 0). A road under a deck, a railway or a building, not a real tunnel nor a
 * lower street level; a run that leaves the city's box is not judged and stays out.
 */
function coveredRuns(ways) { // (and every covered way whose name area.json lists in `covered`)
  const surface = new Set(), named = new Map(), cand = [], at = new Map(), kept = new Set(), land = new Map(), lines = [], ground = [];
  for (const w of ways) {
    if (!w.nodes || !DRIVABLE.has(w.tags.highway)) continue;
    if (!isUnder(w.tags)) {
      const p = w.geometry.map((g) => proj(g.lat, g.lon));
      for (const id of w.nodes) surface.add(id);
      lines.push(p);
      if (parseFloat(w.tags.layer) > 0 || w.tags.bridge) continue;
      ground.push([p, w.tags.name]); // named: node -> the names of the ground roads there
      for (const id of w.nodes) { if (!named.has(id)) named.set(id, new Set()); named.get(id).add(w.tags.name); }
      continue;
    }
    if (COVERED.has(w.tags.name)) { kept.add(w.id); for (const id of w.nodes) surface.add(id); continue; } // area.json: a road of the surface, however long
    if (!UNDER_KEPT.test(w.tags.highway) || parseFloat(w.tags.layer) > 0) continue;
    cand.push(w);
    for (const id of w.nodes) { if (!at.has(id)) at.set(id, []); at.get(id).push(w); }
  }
  // the nearest point within ROAD_ABOVE of a ground road of another name, or null
  const atGround = ([x, z], name) => {
    let best = null, d = ROAD_ABOVE;
    for (const [m, n] of ground) if (n !== name) for (let j = 1; j < m.length; j++) {
      const q = segNear(x, z, m[j - 1], m[j]), e = Math.hypot(q[0] - x, q[1] - z);
      if (e < d) { d = e; best = q; }
    }
    return best;
  };
  // own: along its own street only, through the ways of its name under something. An end of the run is where the
  // name meets itself on the ground, meets a street already kept, or stops at a ground road above it (comes up to
  // cross it, at a junction under that road, of another name); at least two ends (a loop of a lower street with one way up is not a through street)
  const grow = (w0, own, keptAt) => {
    const run = [w0], ends = new Set(), lands = [];
    for (let i = 0, L = 0; i < run.length; i++) {
      const w = run[i];
      if ((L += wayLength(w)) > COVERED_RUN) return null;
      for (const k of [0, w.nodes.length - 1]) {
        const id = w.nodes[k];
        if (own ? named.get(id)?.has(w.tags.name) || keptAt.has(id) : surface.has(id)) { ends.add(id); continue; }
        const next = at.get(id).filter((v) => v !== w && (!own || v.tags.name === w.tags.name));
        if (next.length) { for (const v of next) if (!run.includes(v)) run.push(v); continue; }
        const q = own && at.get(id).length > 1 && atGround(proj(w.geometry[k].lat, w.geometry[k].lon), w.tags.name);
        if (q) { ends.add(id); lands.push([id, q]); continue; }
        return null; // a dead end under the deck, or the box's edge
      }
    }
    return (own && ends.size < 2) || run.some((w) => stacked(w, lines)) ? null : [run, lands];
  };
  const keep = (r) => { if (r) { for (const w of r[0]) kept.add(w.id); for (const [id, q] of r[1]) land.set(id, q); } };
  for (const w0 of cand) keep(grow(w0, false));
  for (let n = -1; n !== kept.size;) { // own runs, again while they add some (a street that ends at one kept before)
    n = kept.size;
    const keptAt = new Set(cand.filter((w) => kept.has(w.id)).flatMap((w) => w.nodes));
    for (const w0 of cand) if (w0.tags.name && !kept.has(w0.id)) keep(grow(w0, true, keptAt));
  }
  return { kept, land };
}

/** Is way w the lower deck of a street: does a road (polylines `lines`) lie along most of it, 15 m clear of its ends? */
function stacked(w, lines) {
  const p = w.geometry.map((g) => proj(g.lat, g.lon)), L = p.reduce((s, q, i) => (i ? s + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0);
  let n = 0, on = 0;
  for (let i = 1, s0 = 0; i < p.length; i++) {
    const a = p[i - 1], b = p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let s = Math.max(0, 15 - s0); s < l && s0 + s < L - 15; s += 5) {
      const x = a[0] + ((b[0] - a[0]) * s) / l, z = a[1] + ((b[1] - a[1]) * s) / l, ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
      n++;
      if (lines.some((m) => m.some((c, j) => {
        if (!j) return false;
        const d = m[j - 1], ex = c[0] - d[0], ez = c[1] - d[1], el = Math.hypot(ex, ez);
        const q = segNear(x, z, d, c);
        return el && Math.abs(ex * ux + ez * uz) >= 0.94 * el && Math.hypot(q[0] - x, q[1] - z) < 5;
      }))) on++;
    }
    s0 += l;
  }
  return n > 0 && on > n / 2;
}

/** The road ways of Overpass `elements` into out.roads (pedestrian areas into out.plazas); configure() first. */
export function bakeRoads(elements, out) {
  const roadWays = elements.filter((e) => e.type === 'way' && e.tags && e.tags.highway && e.geometry && e.geometry.length >= 2);
  const { kept, land } = coveredRuns(roadWays), under = (w) => isUnder(w.tags) && !kept.has(w.id);
  const deck = (w) => isYes(w.tags.bridge) || (kept.has(w.id) && parseFloat(w.tags.layer) > 0); // (a viaduct's covered piece, kept by name, is part of its deck)
  const deg = new Map(), anyNonBridge = new Set();
  for (const w of roadWays) {
    const t = w.tags, tunnel = under(w);
    if (!tunnel && !deck(w) && w.nodes) for (const id of w.nodes) anyNonBridge.add(id);
    if (!MAJOR.has(t.highway) || tunnel || !w.nodes) continue;
    const n = w.nodes, closed = n[0] === n[n.length - 1];
    n.forEach((id, i) => {
      const end = !closed && (i === 0 || i === n.length - 1);
      if (closed && i === n.length - 1) return;
      deg.set(id, (deg.get(id) || 0) + (end ? 1 : 2));
    });
  }
  let roadCount = 0;
  const seenWay = new Set();
  for (const w of roadWays) {
    if (seenWay.has(w.id)) continue; seenWay.add(w.id);
    const t = w.tags; const cls = t.highway;
    if (t.area === 'yes' || (cls === 'pedestrian' && w.nodes && w.nodes[0] === w.nodes[w.nodes.length - 1] && t.area !== 'no')) {
      if (cls === 'pedestrian' || cls === 'footway') {
        for (const poly of elementPolygons(w)) { const r = cleanRing(poly.outer, 0.3, 20); if (r) out.plazas.push({ p: r }); }
      }
      continue;
    }
    if (!DRIVABLE.has(cls) && !MINOR_KEEP.has(cls)) continue;
    if (t.footway === 'sidewalk' || t.footway === 'crossing' || t.cycleway === 'crossing' || t.path === 'sidewalk') continue;
    if (under(w)) continue;
    const bridge = deck(w) ? 1 : 0;
    if (bridge && !DRIVABLE.has(cls)) continue; // skybridges / footbridges are skipped
    let pts = w.geometry.map((g) => proj(g.lat, g.lon));
    if (kept.has(w.id)) w.nodes.forEach((id, i) => { if (land.has(id)) pts[i] = land.get(id); }); // up onto the road above
    let flags = (w.nodes || []).map((id) => ((deg.get(id) || 0) >= 3 ? 1 : 0));
    if (flags.length !== pts.length) flags = pts.map(() => 0);
    let grounded = [0, 0];
    if (bridge && w.nodes) grounded = [anyNonBridge.has(w.nodes[0]) ? 1 : 0, anyNonBridge.has(w.nodes[w.nodes.length - 1]) ? 1 : 0];
    let oneway = isYes(t.oneway) && t.oneway !== '-1' ? 1 : 0;
    const bk = bikeSides(t, oneway || t.oneway === '-1' || t.oneway === 'reverse');
    if (t.oneway === '-1' || t.oneway === 'reverse') { pts.reverse(); flags.reverse(); grounded.reverse(); bk.reverse(); oneway = 1; }
    if ((cls === 'motorway' || cls === 'motorway_link' || t.junction === 'roundabout') && t.oneway !== 'no') oneway = 1;
    let lanes = parseInt(t.lanes, 10); if (!(lanes > 0)) lanes = 0; lanes = Math.min(lanes, 10);
    let width = parseLen(t.width); if (!(width > 1)) width = 0;
    const layer = parseInt(t.layer, 10) || 0;
    // a box bake keeps a motorway bridge, and a way with no node in the box, out to the outer square; an outline cuts every way
    const long = AREA.box && (bridge && /^motorway/.test(cls) || !w.geometry.some((g) => { const [x, z] = proj(g.lat, g.lon); return inRect(x, z, CITY); }));
    const pieces = long ? clipPolyline(pts, flags, { minX: -OH, maxX: OH, minZ: -OH, maxZ: OH }) : AREA.clip(pts, flags);
    for (const pc of pieces) {
      const keep = new Set(); pc.flags.forEach((f, i) => { if (f) keep.add(i); });
      const idx = dpSimplify(pc.pts, 0.35, keep);
      const p = idx.map((i) => [r1(pc.pts[i][0]), r1(pc.pts[i][1])]);
      const fl = idx.map((i) => pc.flags[i]);
      // drop duplicate consecutive points
      const P = [], F = [];
      p.forEach((q, i) => { if (!P.length || Math.hypot(q[0] - P[P.length - 1][0], q[1] - P[P.length - 1][1]) > 0.05) { P.push(q); F.push(fl[i]); } else if (fl[i]) F[F.length - 1] = 1; });
      if (P.length < 2) continue;
      let len = 0; for (let i = 1; i < P.length; i++) len += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
      if (len < 2 && !kept.has(w.id)) continue; // a kept piece joins its run, however short
      const o = { p: P, c: cls };
      if (lanes) o.l = lanes;
      if (oneway) o.o = 1;
      if (width) o.w = r1(width);
      if (bridge) { o.b = 1; o.g = [pc.startClipped || pc.i0 > 0 ? 0 : grounded[0], pc.endClipped || pc.i1 < pts.length - 1 ? 0 : grounded[1]]; }
      if (layer > 0) o.ly = layer;
      if (kept.has(w.id)) o.u = 1; // something stands over it
      if (cls === 'trunk' && (isYes(t.expressway) || isYes(t.motorroad))) o.ex = 1; // an expressway, not a main street
      if (t.name) o.n = t.name;
      if (t.service) o.sv = t.service;
      if (bk[0] || bk[1]) o.bk = bk;
      const x = []; F.forEach((f, i) => { if (f) x.push(i); });
      if (x.length) o.x = x;
      out.roads.push(o); roadCount++;
    }
  }
  console.log(`  roads: ${roadCount} polylines (${out.roads.filter((r) => r.b).length} bridge pieces, ${out.roads.filter((r) => r.u).length} pieces under a deck, railway or building), ${out.plazas.length} pedestrian plazas`);
}

/** The areas of Overpass `elements` (water, coast, piers, parks, car parks, squares) into `out`'s lists; configure() first. */
export function bakeAreas(elements, out) {
  const polyOut = (e, tol, minA) => {
    const res = [];
    for (const poly of elementPolygons(e)) {
      const outer = cleanRing(poly.outer, tol, minA); if (!outer) continue;
      if (!AREA.touches(outer)) continue;
      const o = { p: outer };
      const holes = poly.holes.map((h) => cleanRing(h, tol, 4)).filter(Boolean);
      if (holes.length) o.hl = holes;
      res.push(o);
    }
    return res;
  };
  const coastWays = [];
  for (const e of elements) {
    const t = e.tags || {};
    if (e.type === 'node') continue;
    if (t.natural === 'coastline' && e.type === 'way' && e.geometry) { coastWays.push(e.geometry.filter(Boolean).map((g) => proj(g.lat, g.lon))); continue; }
    if (t.natural === 'water' || t.waterway === 'riverbank') { out.water.push(...polyOut(e, 0.5, 4)); continue; }
    if (/^(pier|breakwater|groyne)$/.test(t.man_made || '')) {
      const polys = polyOut(e, 0.3, 8);
      if (polys.length) out.piers.push(...polys);
      else if (e.type === 'way' && e.geometry) { // linear pier -> buffer it
        const w = parseLen(t.width) > 1 ? parseLen(t.width) : 5;
        const pts = e.geometry.map((g) => proj(g.lat, g.lon));
        const L = [], Rr = [];
        for (let i = 0; i < pts.length; i++) {
          const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
          let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
          L.push([pts[i][0] + dz * w / 2, pts[i][1] - dx * w / 2]); Rr.push([pts[i][0] - dz * w / 2, pts[i][1] + dx * w / 2]);
        }
        const ring = cleanRing(L.concat(Rr.reverse()), 0.2, 8);
        if (ring && ring.some(([x, z]) => AREA.inside(x, z))) out.piers.push({ p: ring });
      }
      continue;
    }
    if (t.leisure || t.landuse || (t.natural && /^(wood|scrub|grassland|shrubbery)$/.test(t.natural))) {
      if (t.building) continue;
      for (const o of polyOut(e, 0.4, 15)) { o.k = t.leisure || t.landuse || t.natural; out.parks.push(o); }
      continue;
    }
    if (t.amenity === 'parking') {
      if (t.parking === 'underground' || t.parking === 'multi-storey' || t.building || t.location === 'underground') continue;
      out.parking.push(...polyOut(e, 0.4, 30));
      continue;
    }
    if (t.place === 'square') { out.plazas.push(...polyOut(e, 0.4, 30)); continue; }
  }
  out.land.push(...bakeLand(coastWays));
  console.log(`  areas: ${out.water.length} water, ${out.land.length} land (from ${coastWays.length} coastline ways), ${out.piers.length} piers, ${out.parks.length} parks, ${out.parking.length} parking, ${out.plazas.length} plazas`);
}

const bbOf = (p) => { let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (const [x, z] of p) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); } return [x0, z0, x1, z1]; };

/**
 * Each car park's mapped aisles onto it (lot.a: polylines, the bake frame; service=parking_aisle ways that run inside
 * it), which the game lays its rows of bays along (Ground.js layoutLot; a lot without any gets rows there). Run before
 * fitRoads, which drops the aisles from the roads.
 */
export function lotAisles(out) {
  const aisles = out.roads.filter((r) => r.c === 'service' && r.sv === 'parking_aisle').map((r) => ({ p: r.p, bb: bbOf(r.p) }));
  let mapped = 0;
  for (const lot of out.parking) {
    const [x0, z0, x1, z1] = bbOf(lot.p);
    const inside = (x, z) => pip(x, z, lot.p) && !(lot.hl || []).some((h) => pip(x, z, h));
    const runsIn = (p) => { // a sample every 2 m inside the lot
      for (let i = 0; i + 1 < p.length; i++) {
        const n = Math.max(1, Math.ceil(Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]) / 2));
        for (let k = 0; k <= n; k++) if (inside(p[i][0] + (p[i + 1][0] - p[i][0]) * k / n, p[i][1] + (p[i + 1][1] - p[i][1]) * k / n)) return true;
      }
      return false;
    };
    const a = aisles.filter((r) => r.bb[0] <= x1 && r.bb[2] >= x0 && r.bb[1] <= z1 && r.bb[3] >= z0 && runsIn(r.p)).map((r) => r.p);
    if (a.length) { lot.a = a; mapped++; }
  }
  console.log(`  car parks: ${mapped} of ${out.parking.length} with their mapped aisles`);
}

/** A land use's kind for the bare ground (standard.js LAND), or null. */
function useKind(t) {
  if (/^(university|college|school|kindergarten|hospital|place_of_worship)$/.test(t.amenity || '') || /^(institutional|religious|education)$/.test(t.landuse || '')) return 'campus';
  if (/^(construction|brownfield)$/.test(t.landuse || '')) return 'site';
  if (/^(industrial|railway|depot|garages)$/.test(t.landuse || '')) return 'works';
  if (/^(commercial|retail|office)$/.test(t.landuse || '')) return 'grounds';
  if (t.landuse === 'residential') return 'yard';
  if (t.landuse === 'greenfield') return 'vacant';
  return null;
}

/**
 * The land use under the bare ground into out.uses: [{ p, hl?, k }], k a LAND kind (standard.js; section 8 of
 * docs/WORLD_STANDARD.md), the largest first so a smaller one inside it (a school in a neighbourhood) has the last word.
 */
export function bakeUses(elements, out) {
  out.uses = [];
  for (const e of elements) {
    const t = e.tags || {}, k = e.type !== 'node' && !t.building && useKind(t);
    if (!k) continue;
    for (const poly of elementPolygons(e)) {
      const p = cleanRing(poly.outer, 0.5, 200); if (!p || !AREA.touches(p)) continue;
      const o = { p, k }, hl = poly.holes.map((h) => cleanRing(h, 0.5, 50)).filter(Boolean);
      if (hl.length) o.hl = hl;
      out.uses.push(o);
    }
  }
  out.uses.sort((a, b) => Math.abs(signedArea(b.p)) - Math.abs(signedArea(a.p)));
  const by = {}; for (const u of out.uses) by[u.k] = (by[u.k] || 0) + 1;
  console.log(`  land use: ${out.uses.length} areas (${Object.entries(by).map(([k, n]) => `${n} ${k}`).join(', ')})`);
}

const FAC_KEYS = ['amenity', 'shop', 'tourism', 'healthcare', 'leisure', 'office', 'advertising'];
/** What a facility is: 'bus_stop', else the value of its first FAC_KEYS tag ('cafe', 'supermarket', 'hotel'; the key where the value is yes). */
export const facKind = (t) => (t.highway === 'bus_stop' ? 'bus_stop' : ((k) => k && (t[k] === 'yes' ? k : t[k]))(FAC_KEYS.find((k) => t[k])));
const MODES = ['subway', 'light_rail', 'train', 'tram', 'monorail'], mode = (t) => t.station || MODES.find((m) => t[m] === 'yes');

/**
 * What the places are (docs/MAP_GUIDE.md "Facilities"), from the `facilities` job, beside the land use: a building's
 * `f` (the kinds of the shops, offices and services in it: its own tags' and those of the points inside it), `pois`
 * [[x, z, kind]] (a point in no building), `grounds` [{ p, hl?, k, n? }] (a facility's own ground: a campus, a hospital,
 * a stadium, a school), `stations` [{ p, k: 'station'|'halt', m?, n? }] (m: subway, light_rail, train, tram) and
 * `platforms` [{ p, a?, m? }] (a line, or a ring with a: 1). `buildings`: the ones a facility may go to (--add: the new).
 */
export function bakeFacilities(elements, out, buildings = out.buildings) {
  const C = 50, cells = new Map(), at = (x, z) => cells.get(`${Math.floor(x / C)},${Math.floor(z / C)}`) || [];
  const cs = buildings.map((b) => centroid(b.p));
  buildings.forEach((b, n) => {
    const [x0, z0, x1, z1] = bbOf(b.p);
    for (let i = Math.floor(x0 / C); i <= Math.floor(x1 / C); i++) for (let k = Math.floor(z0 / C); k <= Math.floor(z1 / C); k++) { const s = `${i},${k}`; if (!cells.has(s)) cells.set(s, []); cells.get(s).push(n); }
    delete b.f;
  });
  const give = (b, k) => { if (!(b.f ||= []).includes(k)) b.f.push(k); };
  Object.assign(out, { pois: [], grounds: [], stations: [], platforms: [] });
  let inB = 0;
  for (const e of elements) {
    const t = e.tags || {}, polys = e.type === 'node' ? [] : elementPolygons(e);
    const pts = e.type === 'node' ? [proj(e.lat, e.lon)] : e.type === 'way' && e.geometry ? e.geometry.filter(Boolean).map((g) => proj(g.lat, g.lon)) : polys.flatMap((q) => q.outer);
    if (!pts.length || !pts.some(([x, z]) => AREA.inside(x, z))) continue;
    if (/^(station|halt)$/.test(t.railway) || (t.public_transport === 'station' && mode(t))) {
      const [x, z] = polys.length ? centroid(polys[0].outer) : pts[0];
      if (out.stations.some((s) => s.n === t.name && Math.hypot(s.p[0] - x, s.p[1] - z) < 200)) continue; // the node and the area of one station
      const s = { p: [r1(x), r1(z)], k: t.railway === 'halt' ? 'halt' : 'station' };
      if (mode(t)) s.m = mode(t);
      if (t.name) s.n = t.name;
      out.stations.push(s);
      continue;
    }
    if (t.railway === 'platform' || t.public_transport === 'platform') {
      if (e.type === 'node' || t.highway || (t.bus === 'yes' && !mode(t))) { if (t.highway !== 'bus_stop') continue; } else {
        const ring = polys[0] && (t.area === 'yes' || e.type === 'relation' || pts.length > 3 && Math.hypot(pts[0][0] - pts.at(-1)[0], pts[0][1] - pts.at(-1)[1]) < 0.01) && cleanRing(polys[0].outer, 0.25, 4);
        const p = { p: ring || pts.map(([x, z]) => [r1(x), r1(z)]) };
        if (ring) p.a = 1;
        if (mode(t)) p.m = mode(t);
        out.platforms.push(p);
        continue;
      }
    }
    const k = facKind(t);
    if (!k) continue;
    if (e.type === 'node') {
      const [x, z] = pts[0], n = at(x, z).find((j) => pip(x, z, buildings[j].p));
      if (n !== undefined) { give(buildings[n], k); inB++; } else out.pois.push([r1(x), r1(z), k]);
    } else if (t.building) {
      for (const q of polys) {
        const [x0, z0, x1, z1] = bbOf(q.outer);
        for (let j = 0; j < buildings.length; j++) { const [x, z] = cs[j]; if (x >= x0 && x <= x1 && z >= z0 && z <= z1 && pip(x, z, q.outer)) give(buildings[j], k); }
      }
    } else {
      for (const q of polys) {
        const p = cleanRing(q.outer, 0.5, 200); if (!p || !AREA.touches(p)) continue;
        const g = { p, k }, hl = q.holes.map((h) => cleanRing(h, 0.5, 50)).filter(Boolean);
        if (hl.length) g.hl = hl;
        if (t.name) g.n = t.name;
        out.grounds.push(g);
      }
    }
  }
  const by = {}; for (const [, , k] of out.pois) by[k] = (by[k] || 0) + 1;
  console.log(`  facilities: ${buildings.filter((b) => b.f).length} buildings with some (${inB} points in them), ${out.pois.length} points elsewhere (${Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => `${n} ${k}`).join(', ')}), ${out.grounds.length} grounds, ${out.stations.length} stations, ${out.platforms.length} platforms`);
}

/**
 * The tracks (out.rail: { p, k, b?, e?, ly?, pt? }) at the street or above it: a subway's too where it comes up (its
 * tunnels, the runs below the street (layer or level under 0, underground, a subway's cutting) and those through a
 * building are left out). b: a bridge; e: in the street (a tram); ly: the layer or level above the ground the map gives (MARTA's viaduct
 * 3); pt: [start, end], 1 where the track goes under there (a tunnel's or a building passage's end: a portal).
 */
function bakeRail(elements, out) {
  const RAIL = /^(rail|light_rail|tram|narrow_gauge|funicular|subway)$/, way = (e) => e.type === 'way' && e.tags && RAIL.test(e.tags.railway) && e.geometry;
  const under = (t) => isYes(t.tunnel) || parseFloat(t.layer) < 0 || parseFloat(t.level) < 0 || t.location === 'underground' || (t.railway === 'subway' && isYes(t.cutting));
  const portal = new Set();
  for (const e of elements) if (way(e) && under(e.tags) && e.nodes) portal.add(e.nodes[0]).add(e.nodes[e.nodes.length - 1]);
  for (const e of elements) {
    const t = e.tags;
    if (!way(e) || under(t)) continue;
    const pts = e.geometry.map((g) => proj(g.lat, g.lon)), ly = Math.max(parseFloat(t.layer) || 0, parseFloat(t.level) || 0);
    for (const pc of AREA.clip(pts, pts.map(() => 0))) {
      const idx = dpSimplify(pc.pts, 0.25);
      const p = idx.map((i) => [r1(pc.pts[i][0]), r1(pc.pts[i][1])]);
      if (p.length < 2) continue;
      const o = { p, k: t.railway };
      if (isYes(t.bridge)) o.b = 1;
      if (t.embedded === 'yes' || t.railway === 'tram' || t.railway === 'funicular' || t.embedded === 'partial') o.e = 1;
      if (ly > 0) o.ly = ly;
      const pa = !pc.startClipped && pc.i0 === 0 && !!e.nodes && portal.has(e.nodes[0]), pb = !pc.endClipped && pc.i1 === pts.length - 1 && !!e.nodes && portal.has(e.nodes[e.nodes.length - 1]);
      if (pa || pb) o.pt = [+pa, +pb];
      out.rail.push(o);
    }
  }
  console.log(`  rail: ${out.rail.length} polylines (${out.rail.filter((r) => r.b).length} bridge pieces, ${out.rail.filter((r) => r.pt).length} at a portal)`);
}

/**
 * --update: re-bake a baked city.json's parks, car parks (with their aisles), plazas, land use and rail (bakeRail), and its roads' bike lanes (bk),
 * in place, from its own centre and box; its roads, buildings and map edits stay as they are. A road takes the bike
 * lanes of the freshly baked piece of its class that runs along its middle (within 1.5 m, the same way or, two-way,
 * the other way round), and is fitted between the buildings again (tools/fit-roads.mjs) where they widen it.
 * Its streets' sidewalks are taken out to the building line again (walkWidths). A v2 map is updated over its charted
 * outline, fetched by piece.
 */
async function updateMap(opts) {
  const file = path.resolve(opts.update), d = JSON.parse(fs.readFileSync(file, 'utf8')), B = d.bounds;
  configure({ ...opts, lat: d.center.lat, lon: d.center.lon, box: [B.minX, B.minZ, B.maxX, B.maxZ], outer: d.outer });
  if (d.charted) AREA = ringRegion(d.charted);
  console.log(`Updating ${path.relative(ROOT, file)}: areas, land use, rail and bike lanes  bbox(s,w,n,e)=${bbStr(CITY_BB)}`);
  const elements = await fetchJobs(areaJobs(AREA.box ? ['roads', 'green', 'parking'] : ['roads', 'green', 'parking', 'rail'], 'update'));
  const t = { roads: [], plazas: [], parks: [], parking: [], water: [], land: [], piers: [] };
  bakeRoads(elements, t); bakeAreas(elements, t); lotAisles(t);
  for (const k of ['parks', 'parking', 'plazas']) d[k] = t[k];
  const X = await fetchJobs(areaJobs(['uses', 'facilities'], 'extra'));
  bakeUses(X, d); bakeFacilities(X, d);
  d.rail = []; bakeRail(AREA.box ? await fetchJobs([job('rail', 'rail')]) : elements, d);
  const bikes = t.roads.filter((r) => r.bk);
  let n = 0;
  for (const r of d.roads) {
    delete r.bk;
    if (!r.p || r.p.length < 2) continue;
    let L = 0; for (let i = 1; i < r.p.length; i++) L += Math.hypot(r.p[i][0] - r.p[i - 1][0], r.p[i][1] - r.p[i - 1][1]);
    let m = null, dir = null;
    for (let i = 1, s0 = 0; i < r.p.length && !m; i++) {
      const a = r.p[i - 1], b = r.p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (s0 + l >= L / 2 && l > 0) { const f = (L / 2 - s0) / l; m = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; dir = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }
      s0 += l;
    }
    if (!m) continue;
    for (const q of bikes) {
      if (q.c !== r.c) continue;
      const hit = q.p.findIndex((a, i) => {
        const b = q.p[i + 1]; if (!b) return false;
        const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz; if (!l2) return false;
        const f = Math.max(0, Math.min(1, ((m[0] - a[0]) * dx + (m[1] - a[1]) * dz) / l2));
        return Math.hypot(a[0] + dx * f - m[0], a[1] + dz * f - m[1]) < 1.5 && Math.abs(dx * dir[0] + dz * dir[1]) > 0.95 * Math.sqrt(l2);
      });
      if (hit < 0) continue;
      const same = (q.p[hit + 1][0] - q.p[hit][0]) * dir[0] + (q.p[hit + 1][1] - q.p[hit][1]) * dir[1] > 0;
      if (!same && r.o) continue;
      r.bk = same ? [...q.bk] : [q.bk[1], q.bk[0]]; n++;
      break;
    }
  }
  // the roads this widened are fitted between the buildings again (the others keep the fit and edits they have), until
  // a pass changes none (a narrowed piece can leave its neighbour over a wall)
  let fitted = 0;
  for (let pass = 0, n0 = -1; pass < 4 && fitted !== n0; pass++) {
    const fit = { ...d, buildings: structuredClone(d.buildings), roads: d.roads.map((r) => ({ ...structuredClone(r), src: r })) };
    fitRoads(fit); n0 = fitted;
    for (const r of fit.roads) if (r.bk && (r.w !== r.src.w || r.l !== r.src.l)) { r.src.w = r.w; if (r.l) r.src.l = r.l; fitted++; }
  }
  console.log(`  bike lanes on ${n} roads (${bikes.length} baked pieces have them), ${fitted} of them narrowed to fit`);
  console.log(`  sidewalks out to the building line on ${walkWidths(d)} streets`);
  fs.writeFileSync(file, JSON.stringify(d));
  console.log(`Wrote ${path.relative(ROOT, file)}`);
  return { out: file, parks: d.parks.length, parking: d.parking.length, plazas: d.plazas.length, uses: d.uses.length, bikes: n };
}

/** The features an area's piece is fetched with (the coast apart: once, over the outer square). */
const AREA_FEATURES = ['buildings', 'parts', 'roads', 'points', 'water', 'green', 'rail', 'parking'];
const newLists = () => ({ buildings: [], roads: [], water: [], land: [], piers: [], parks: [], parking: [], plazas: [], rail: [], trees: [], signals: [], lamps: [] });

/**
 * Corridor pass 1: the corridor's centre lines, its highway's own main carriageways (`ref`, several apart by `;`)
 * where they run within `drive` of its drawn line and between the line's ends, and the drawn line where none of them
 * runs within half the drive width of it (all of it without a ref or when none is found).
 */
async function corridorLines(p) {
  const d = p.drive ?? 120, L = p.line, refs = p.ref ? p.ref.split(';').map((s) => s.trim()) : [];
  if (!refs.length) return [L];
  const [x0, z0, x1, z1] = bbOf(L), F = /^(motorway|trunk|primary|secondary)$/;
  const els = await fetchJobs([[`corridor_${refs.join('_').replace(/\W+/g, '')}`, `(way["highway"~"${F.source}"]["ref"~"(^|;) *(${refs.join('|')}) *(;|$)"](${bbStr(bboxFor(x0 - d - 200, z0 - d - 200, x1 + d + 200, z1 + d + 200))}););out body geom;`]]);
  const S = segsOf(L), along = ([x, z]) => { // within d of the line, between its ends
    let best = Infinity, ok = false;
    S.forEach(([a, b], i) => {
      const ex = b[0] - a[0], ez = b[1] - a[1], t = ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1), q = segNear(x, z, a, b), e = Math.hypot(q[0] - x, q[1] - z);
      if (e < best) { best = e; ok = !(i === 0 && t < 0) && !(i === S.length - 1 && t > 1); }
    });
    return ok && best <= d;
  };
  const lines = [];
  for (const w of els) {
    if (w.type !== 'way' || !w.geometry || !F.test(w.tags.highway) || !(w.tags.ref || '').split(';').some((r) => refs.includes(r.trim()))) continue;
    let run = [];
    for (const q of w.geometry.map((g) => proj(g.lat, g.lon))) if (along(q)) run.push(q); else { if (run.length > 1) lines.push(run); run = []; }
    if (run.length > 1) lines.push(run);
  }
  const I = segIndex(lines.flatMap(segsOf)), n0 = lines.length; // the drawn line where none of them runs near it (Moreland Avenue on Ponce's)
  let run = [];
  for (const [a, b] of S) {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 10);
    for (let i = 0; i <= n; i++) {
      const q = [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n];
      if (I.dist(q[0], q[1], d / 2) > d / 2) run.push(q); else { if (run.length > 1) lines.push(run); run = []; }
    }
  }
  if (run.length > 1) lines.push(run);
  console.log(`  corridor ${p.name}: ${n0} piece(s) of ${p.ref} along its line${lines.length > n0 ? `, ${lines.length - n0} of the drawn line away from them` : ''}`);
  return lines;
}

/**
 * --area: the charted area of area.json (docs/MAP_GUIDE.md "Shapes"). Each part becomes outline() shapes: the core
 * the box (or, adding to a map, nothing: the map's own area `old` is in the union already), a district its ring or
 * circle, a corridor every point within its drive width of its centre lines (corridorLines; the drawn line on a dry
 * run). AREA becomes the outline, or for --add the outline outside the map's own area; SIZE its box's edge; OUTER at
 * least that box plus 1 km each way. Returns the v2 fields { charted, parts, starts, bounds }.
 */
async function chart(file, old, dry) {
  const a = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'));
  COVERED = new Set(a.covered || []);
  const shapes = old ? (old.rings || [rectRing(old.box)]).map((ring) => ({ ring })) : [];
  for (const p of a.parts) {
    if (p.kind === 'core') { if (!old) shapes.push({ ring: rectRing(CITY) }); } else if (p.ring) shapes.push({ ring: p.ring });
    else if (p.circle) shapes.push({ line: [p.circle.slice(0, 2)], r: p.circle[2] });
    else if (p.line) for (const line of dry ? [p.line] : await corridorLines(p)) shapes.push({ line, r: p.drive ?? 120 });
    else throw new Error(`area part ${p.name}: no ring, circle or line`);
  }
  const A = ringRegion(outline(shapes)), [x0, z0, x1, z1] = A.bb;
  AREA = old ? minus(A, old) : A;
  SIZE = Math.max(x1 - x0, z1 - z0);
  setOuter(Math.max(OUTER, 2 * (Math.max(-x0, -z0, x1, z1) + 1000)));
  console.log(`Area ${path.relative(ROOT, path.resolve(file))}: ${a.parts.map((p) => p.name).join(', ')}: ${A.rings.length} ring(s), ${(A.rings.reduce((s, r) => s - signedArea(r), 0) / 1e6).toFixed(2)} km2, box x ${x0}..${x1}, z ${z0}..${z1}`);
  return { charted: A.rings, parts: a.parts.map(({ name, kind, ref }) => (ref ? { name, kind, ref } : { name, kind })), starts: a.starts || [], bounds: { minX: x0, maxX: x1, minZ: z0, maxZ: z1 } };
}

/**
 * Where a v2 map's drivable roads leave its charted area: [{ p, h, c, n? }], an end on the outline (within 0.5 m) or
 * past it; h the road's heading there facing out of the area (0 faces -Z, positive turns left, as the spawn's), c its
 * class, n its name. Exported for tools/map-edits.mjs, which drops ways.
 */
export function chartedEnds(data) {
  const R = ringRegion(data.charted), ends = [];
  for (const r of data.roads) {
    if (!DRIVABLE.has(r.c) || !r.p || r.p.length < 2) continue;
    for (const [q, o] of [[r.p[0], r.p[1]], [r.p.at(-1), r.p.at(-2)]]) {
      if (R.inside(q[0], q[1]) && R.edges.dist(q[0], q[1], 0.5) > 0.5) continue;
      const e = { p: [q[0], q[1]], h: +Math.atan2(o[0] - q[0], o[1] - q[1]).toFixed(3), c: r.c };
      if (r.n) e.n = r.n;
      ends.push(e);
    }
  }
  return ends;
}

/**
 * --add: the new pieces `news` (roads or rail, class in `key`) against the map's own `list` at the edge of its area
 * `old`. A piece that lies along one of the map's ways running past that edge (a box bake's motorway bridge) is that
 * way again: dropped. An end on the edge goes on from the map's way of its class that ends there (moved onto that end,
 * within 2 m; its own street's end up to 2 m inside the edge, within 4 m); with none there the piece is dropped (the map does not carry that way to its edge: an edit dropped it).
 * Where the edge cut the map's way under 0.5 m before a junction, the map's ends there move onto that junction (the
 * one change to the map's own ways: no step under 0.5 m, where a road's mitre doubles).
 */
function stitch(news, list, old, key) {
  const past = list.filter((r) => r.p.some(([x, z]) => !old.inside(x, z))), P = segIndex(past.flatMap((r) => segsOf(r.p)));
  const ends = list.flatMap((r) => [0, r.p.length - 1].filter((i) => old.edges.dist(r.p[i][0], r.p[i][1], 0.5) <= 0.5).map((i) => [r.p[i], r[key], r, i]));
  // (ends up to 2 m inside the edge: the last piece to it, under 2 m, was left out when the map was baked)
  const short = list.flatMap((r) => [0, r.p.length - 1].filter((i) => old.inside(...r.p[i]) && old.edges.dist(r.p[i][0], r.p[i][1], 2) <= 2).map((i) => [r.p[i], r[key], r, i]));
  const n = { joined: 0, dropped: 0, orphans: [] };
  const keep = news.filter((r) => {
    if (past.length && r.p.every(([x, z]) => P.dist(x, z, 1.5) <= 1.5)) { n.dropped++; return false; }
    for (const i of [r.p.length - 1, 0]) {
      if (old.edges.dist(r.p[i][0], r.p[i][1], 0.1) > 0.1) continue;
      const at = (l, d) => l.find(([e, c]) => c === r[key] && Math.hypot(e[0] - r.p[i][0], e[1] - r.p[i][1]) < d);
      const m = at(ends, 2) || (r.n && at(short.filter(([, , w]) => w.n === r.n), 4)); // (or its own street's end a little inside)
      if (!m) { n.dropped++; n.orphans.push(`${r[key]} at ${r.p[i].map(Math.round)}`); return false; }
      r.p[i] = [...m[0]]; n.joined++;
      const q = r.p[i ? i - 1 : 1];
      if (r.p.length > 2 && Math.hypot(q[0] - m[0][0], q[1] - m[0][1]) < 0.5) {
        for (const [e, , w, k] of ends) if (Math.hypot(e[0] - q[0], e[1] - q[1]) < 1.5) { e[0] = q[0]; e[1] = q[1]; w.x = [...new Set([...(w.x || []), k])].sort((a, b) => a - b); }
        r.p.splice(i, 1);
        if (!i && r.x) r.x = r.x.map((k) => k - 1).filter((k) => k >= 0);
      }
    }
    return true;
  });
  return { keep, ...n };
}

/**
 * --area with --add: stitch the area's new parts onto the baked map `opts.add`, in place. What the map has stays as it
 * is (its roads, buildings, edits and every coordinate); the parts are baked outside its charted area (its `charted`
 * outline, or its box), fetched by piece; a way the map cut at its edge goes on from that cut (stitch); the new roads
 * are fitted between the new buildings and copies of the map's own; the v2 fields are written for the whole.
 */
async function addArea(opts) {
  if (!opts.area) throw new Error('--add needs --area <area.json>');
  const file = path.resolve(opts.add), d = JSON.parse(fs.readFileSync(file, 'utf8')), B = d.bounds;
  configure({ ...opts, lat: d.center.lat, lon: d.center.lon, box: [B.minX, B.minZ, B.maxX, B.maxZ], outer: d.outer });
  const old = d.charted ? ringRegion(d.charted) : boxRegion(B), A = await chart(opts.area, old, opts.dryRun);
  const jobs = areaJobs(AREA_FEATURES, 'area');
  console.log(`Adding to ${path.relative(ROOT, file)}: ${jobs.length} piece(s) of 900 m`);
  if (opts.dryRun) return { dryRun: true, jobs: jobs.map((j) => j[0]), out: file };
  if (!jobs.length) { console.log('  nothing to add: the area is charted already'); return { out: file, buildings: 0, roads: 0, ends: d.ends.length }; }
  const t = newLists();
  bakeFeatures(await fetchJobs(jobs), await fetchJobs(areaJobs(['uses', 'facilities'], 'extra')), t);
  if (OUTER > d.outer && d.land.length) { // the map's land was cut at its smaller outer square: the coast again, over the new one
    const was = d.land.length;
    d.land = bakeLand((await fetchJobs([job('coast', 'coast')])).filter((e) => e.tags?.natural === 'coastline' && e.geometry).map((e) => e.geometry.filter(Boolean).map((g) => proj(g.lat, g.lon))));
    if (!d.land.length) throw new Error(`no coast came back for the outer square of ${OUTER} m: nothing written. A city whose land another step makes (Chicago's lake: samples/chicago-drive/tools/bake-lake-el.mjs) is added to with its "land" emptied, then that step runs again`);
    console.log(`  coast: the outer square ${d.outer} -> ${OUTER} m, ${was} -> ${d.land.length} land rings`);
  }
  t.water = withoutSea(t.water, d.land); t.parks = onLand(t.parks, d.land, t.piers);
  const s = stitch(t.roads, d.roads, old, 'c'), r = stitch(t.rail, d.rail, old, 'k');
  t.roads = s.keep; t.rail = r.keep;
  const own = structuredClone(d.buildings), fit = { roads: t.roads, buildings: [...t.buildings, ...own] }, f = fitRoads(fit);
  t.roads = fit.roads;
  console.log(`  stitched: ${s.joined} road and ${r.joined} track ends go on from the map's, ${s.dropped} road and ${r.dropped} track pieces dropped (the map does not carry them to its edge); standard: ${f.carPark + f.inside + f.blocked} ways dropped, ${f.narrowed + f.shoulders} narrowed, ${f.raised} buildings raised${own.some((b, i) => b.mh !== d.buildings[i].mh) ? ' (one of the map\'s own wanted raising: left as it is)' : ''}`);
  if (s.orphans.length + r.orphans.length) console.log(`  left out at the map's edge: ${[...s.orphans, ...r.orphans].join('; ')}`);
  const mapped = new Set(d.roads);
  for (const k of Object.keys(t)) if (k !== 'uses' && k !== 'land') d[k] = [...(d[k] || []), ...t[k]];
  if (d.aligned) alignRoads(d, mapped, mappedWays(file)); // the new roads' corners eased (rule 1.13), the map's own lines kept
  d.uses = [...(d.uses || []), ...(t.uses || [])].sort((a, b) => Math.abs(signedArea(b.p)) - Math.abs(signedArea(a.p)));
  Object.assign(d, { v: 2, bounds: A.bounds, size: SIZE, outer: OUTER, charted: A.charted });
  d.parts = [...(d.parts || []), ...A.parts.filter((p) => !(d.parts || []).some((q) => q.name === p.name))];
  d.starts = [...(d.starts || []).filter((s0) => !A.starts.some((q) => q.name === s0.name)), ...A.starts];
  d.ground = d.ground || (d.land.length ? 'water' : 'land');
  d.ends = chartedEnds(d);
  fs.writeFileSync(file, JSON.stringify(d));
  console.log(`Wrote ${path.relative(ROOT, file)}: +${t.buildings.length} buildings, +${t.roads.length} roads, ${d.ends.length} ends`);
  return { out: file, buildings: t.buildings.length, roads: t.roads.length, ends: d.ends.length };
}

/** Bake city.json. opts: SPEC keys in camelCase (lat, lon, size, box, outer, area, add, out, cache, ua, refresh, dryRun, update). */
export async function bakeMap(opts = {}) {
  if (opts.update) return updateMap(opts);
  if (opts.add) return addArea(opts);
  configure(opts);
  const A = opts.area ? await chart(opts.area, null, opts.dryRun) : null;
  console.log(`Baking ${CITY.maxX - CITY.minX} x ${CITY.maxZ - CITY.minZ} m around ${CENTER.lat},${CENTER.lon}  bbox(s,w,n,e)=${bbStr(CITY_BB)}`);
  const pieces = [], W = CITY.maxX - CITY.minX, D = CITY.maxZ - CITY.minZ, NI = Math.max(2, Math.ceil(W / 900)), NK = Math.max(2, Math.ceil(D / 900));
  for (let i = 0; i < NI; i++) for (let k = 0; k < NK; k++) pieces.push(bboxFor(CITY.minX + W * i / NI, CITY.minZ + D * k / NK, CITY.minX + W * (i + 1) / NI, CITY.minZ + D * (k + 1) / NK)); // buildings in pieces of 900 m or less
  const jobs = A ? [...areaJobs(AREA_FEATURES, 'area'), job('coast', 'coast')]
    : [...pieces.map((bb, i) => job(`buildings_${i}`, 'buildings', bb)), ...['parts', 'roads', 'points', 'water', 'coast', 'green', 'rail', 'parking'].map((f) => job(f, f))];
  if (opts.dryRun) {
    console.log(`  centre ${CENTER.lat}, ${CENTER.lon}  city ${SIZE} m  outer ${OUTER} m`);
    console.log(`  bbox(s,w,n,e) city ${bbStr(CITY_BB)} | outer ${bbStr(OUTER_BB)}`);
    console.log(`  Overpass jobs (${jobs.length}): ${jobs.map((j) => j[0]).join(', ')}`);
    console.log(`  out ${OUT}\n  cache ${CACHE}${REFRESH ? ' (refresh)' : ''}\n  user agent ${UA}\n  dry run: no requests made, nothing written`);
    return { dryRun: true, jobs: jobs.map((j) => j[0]), out: OUT, cache: CACHE };
  }
  let elements, source = 'overpass';
  try { elements = await fetchJobs(jobs); } catch (e) { if (A) throw e; console.log(e.message); elements = await osmApiFallback(); source = 'osm-api'; }
  console.log(`Processing ${elements.length} unique elements (${source})`);
  let X = null; // land use and facilities, apart from `elements`: bakeAreas would take a land use for a park
  try { X = await fetchJobs(areaJobs(['uses', 'facilities'], 'extra')); } catch { console.log('Overpass failed for uses: the map has no land use or facilities'); }

  const out = {
    v: A ? 2 : 1, source, generated: new Date().toISOString(),
    center: CENTER, size: SIZE, outer: OUTER,
    bounds: A ? A.bounds : { ...CITY },
    ...newLists(),
  };
  bakeFeatures(elements, X, out);
  out.water = withoutSea(out.water, out.land); out.parks = onLand(out.parks, out.land, out.piers);

  const fit = fitRoads(out); // the world standard: car-park lanes out, roads narrowed to fit between buildings
  console.log(`  standard: ${fit.carPark} car-park lanes and ${fit.inside + fit.blocked} ways inside or between buildings dropped, ${fit.trimmed} trimmed at a wall, ${fit.narrowed + fit.shoulders} narrowed, ${fit.raised} buildings over streets raised, ${fit.walks} sidewalks out to the building line`);
  const al = alignRoads(out, null, mappedWays(OUT)); // the world standard: corners eased into curves (rule 1.13)
  console.log(`  curves: ${al.eased} of ${al.routes} routes eased, the line moved at most ${al.shift} m, ${al.kept} left as mapped beside a building or carriageway`);
  if (A) Object.assign(out, { charted: A.charted, parts: A.parts, ends: chartedEnds({ ...out, charted: A.charted }), starts: A.starts, ground: out.land.length ? 'water' : 'land' });

  if (out.buildings.length < 500) console.warn(`WARNING: only ${out.buildings.length} buildings - data looks incomplete`);
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  // compact JSON: one feature per line keeps the file diff-able yet small
  const json = JSON.stringify(out);
  fs.writeFileSync(OUT, json);
  console.log(`Wrote ${path.relative(ROOT, OUT)}  (${(json.length / 1048576).toFixed(2)} MB)`);
  return { out: OUT, buildings: out.buildings.length, roads: out.roads.length };
}

/** The features of Overpass `elements` (and of `X`: land use and facilities) into `out`'s lists: buildings and parts, roads, points, areas, land use, rail, facilities. */
function bakeFeatures(elements, X, out) {
  // ---------- buildings & parts
  const bOutlines = [], bParts = [];
  for (const e of elements) {
    const t = e.tags || {};
    if (e.type === 'node') continue;
    const isPart = !!t['building:part'] && t['building:part'] !== 'no';
    const isB = !!t.building && t.building !== 'no' && !isPart;
    if (!isPart && !isB) continue;
    if (t.location === 'underground' || (parseFloat(t.layer) < 0 && !t.height)) continue;
    for (const poly of elementPolygons(e)) {
      const outer = cleanRing(poly.outer, 0.25, isPart ? 4 : 10);
      if (!outer) continue;
      const area = Math.abs(signedArea(outer));
      const c = centroid(outer);
      if (!AREA.inside(c[0], c[1], 30)) continue; // centre in the area or within 30 m of it: a tower on the edge stays
      const holes = poly.holes.map((h) => cleanRing(h, 0.25, 4)).filter(Boolean);
      (isPart ? bParts : bOutlines).push({ e, t, outer, holes, area, c });
    }
  }
  // outlines that contain building:parts are replaced by their parts (Simple 3D Buildings rule)
  const cell = 50, grid = new Map();
  const key = (i, k) => i * 100003 + k;
  bOutlines.forEach((b, idx) => {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [x, z] of b.outer) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    b.bb = [x0, z0, x1, z1];
    for (let i = Math.floor(x0 / cell); i <= Math.floor(x1 / cell); i++) for (let k = Math.floor(z0 / cell); k <= Math.floor(z1 / cell); k++) {
      const kk = key(i, k); if (!grid.has(kk)) grid.set(kk, []); grid.get(kk).push(idx);
    }
  });
  const hasParts = new Set();
  const partParent = new Map();
  for (const p of bParts) {
    const cands = grid.get(key(Math.floor(p.c[0] / cell), Math.floor(p.c[1] / cell))) || [];
    for (const idx of cands) {
      const b = bOutlines[idx];
      if (p.c[0] < b.bb[0] || p.c[0] > b.bb[2] || p.c[1] < b.bb[1] || p.c[1] > b.bb[3]) continue;
      if (pip(p.c[0], p.c[1], b.outer)) { hasParts.add(idx); partParent.set(p, b); break; }
    }
  }
  const partCount = new Map();
  for (const [, par] of partParent) partCount.set(par, (partCount.get(par) || 0) + 1);
  const pushB = (b, parent) => {
    const t = b.t;
    const area = b.area;
    const type = (t['building:part'] && t['building:part'] !== 'yes' ? t['building:part'] : null) || (parent ? parent.t.building : t.building) || 'yes';
    // a part without height/levels inherits the outline's height only when it is (nearly) the whole building
    const inherit = parent && !t.height && !t['building:levels'] && (partCount.get(parent) === 1 || area > 0.6 * parent.area);
    let { h, lv } = buildingHeight(inherit ? { ...parent.t, ...t } : t, b.e.id, area, type);
    if (parent && !inherit && !t.height && !t['building:levels']) {
      const ph = buildingHeight(parent.t, parent.e.id, parent.area).h;
      h = Math.min(h, ph);
    }
    let mh = parseLen(t.min_height);
    if (!(mh > 0)) { const ml = parseFloat(t['building:min_level']); mh = ml > 0 ? levelHeight(ml, type) : 0; }
    if (mh >= h - 0.5) { if (mh > 0 && !t.height) h = mh + 3.2; else mh = 0; }
    const btype = t.building || (parent && parent.t.building);
    if (btype === 'roof' || btype === 'carport') { if (!(mh > 0)) mh = Math.max(0, h - 1); }       // open canopies
    if (btype === 'bridge' && !(mh > 0)) { h = Math.max(h, 9); mh = h - 4; }                       // skybridges
    const o = { p: b.outer, h: r1(Math.min(h, 450)) }; // the tallest the Loop needs (442 m); the shadow casters stop at 330 m (MapWorld)
    if (b.holes.length) o.hl = b.holes;
    if (mh > 0) o.mh = r1(mh);
    if (lv) o.lv = lv;
    o.t = type === 'yes' && (t.amenity || t.shop || t.office) ? (t.office ? 'office' : 'commercial') : type;
    const rs = t['roof:shape'] || (parent && parent.t['roof:shape']);
    if (rs && rs !== 'flat') o.r = rs;
    const rh = parseLen(t['roof:height']); if (rh > 0) o.rh = r1(rh);
    const n = t.name || (parent && parent.t.name); if (n) o.n = n;
    const col = t['building:colour'] || t.colour || (parent && parent.t['building:colour']); if (col) o.c = col;
    const mat = t['building:material'] || (parent && parent.t['building:material']); if (mat) o.m = mat;
    const rc = t['roof:colour']; if (rc) o.rc = rc;
    if (parent) o.part = 1;
    out.buildings.push(o);
  };
  bOutlines.forEach((b, idx) => { if (!hasParts.has(idx)) pushB(b, null); });
  for (const p of bParts) pushB(p, partParent.get(p) || null);
  console.log(`  buildings: ${bOutlines.length} outlines (${hasParts.size} replaced by parts), ${bParts.length} parts -> ${out.buildings.length}`);

  bakeRoads(elements, out);

  // ---------- points
  for (const e of elements) {
    if (e.type !== 'node' || !e.tags) continue;
    const [x, z] = proj(e.lat, e.lon);
    if (!AREA.inside(x, z)) continue;
    if (e.tags.highway === 'traffic_signals') out.signals.push([r1(x), r1(z)]);
    else if (e.tags.highway === 'street_lamp') out.lamps.push([r1(x), r1(z)]);
    else if (e.tags.natural === 'tree') out.trees.push([r1(x), r1(z)]);
  }
  console.log(`  points: ${out.signals.length} signals, ${out.lamps.length} lamps, ${out.trees.length} trees`);

  bakeAreas(elements, out);
  lotAisles(out);
  if (X) bakeUses(X, out);
  bakeRail(elements, out);
  if (X) bakeFacilities(X, out);
}

runCli(import.meta.url, 'engine/tools/bake-map.mjs', 'bake OpenStreetMap data (Overpass) into a city.json', SPEC, bakeMap);
