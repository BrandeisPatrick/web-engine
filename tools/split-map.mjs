#!/usr/bin/env node
// Split a baked city.json into a small index plus region files of 1,024 m (the format and the loader:
// src/world/MapRegions.js; the sizes: docs/bigmaps/regions.md). Prints the sizes: the index against the city.json,
// raw and gzipped, the regions', and the first download (the index and the regions within 1.5 km of the first start).
//
//   node tools/split-map.mjs --map samples/public/atlanta/map/city.json --out <dir>   (<dir>/index.json, <dir>/regions/<i>_<j>.json)
//   node tools/split-map.mjs --map <city.json> --tile 3x4      (sizes only, for the map repeated 3 x 4 times side by side:
//                                                               a larger map at the same densities; nothing written)
//   export function splitMap(city) -> { index, regions: Map<key, JSON text> }
//
// Each layer item keeps its index in the city.json layer as its id. A point goes to the region it stands in; a line
// (road, rail, el, platform) to every region one of its segments crosses; a ring (building, park, water, ...) to every
// region an edge crosses or that lies inside it. The main roads (motorway, trunk, primary) and a feature that touches
// more than a 3 x 3 block of regions (wider than about 2 km: Atlanta's 90 km2 yard, Chicago's lake shore) go to the
// index's `global` instead, once. The far boxes are FarBuildings' own (enclosingRect on the game's footprint), with
// the foot above a flat ground.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { runCli } from './cli.mjs';
import { pointInRing } from '../src/world/geom.js';
import { segBox } from '../src/world/MapData.js';
import { BuildingBuilder } from '../src/world/Buildings.js';
import { FarBuildings } from '../src/world/FarBuildings.js';
import { REGION, FORMAT, VERSION, FAR_YAW, regionKey, MapRegions } from '../src/world/MapRegions.js';

/** city.json's lists that go whole into the index: the outline and the records along it. */
const WHOLE = new Set(['charted', 'parts', 'starts', 'ends']);
/** Layers whose paths are rings (closed; a region inside one holds it); a platform with `a: 1` is one too. */
const RINGS = new Set(['buildings', 'water', 'land', 'piers', 'parks', 'parking', 'plazas', 'uses', 'grounds']);
/** What every region needs, held in the index only: the main roads (far traffic, the corner map). */
const GLOBAL = { roads: (r) => /^(motorway|trunk|primary)$/.test(r.c) };
/** A feature in more regions than this is held in the index only (listed in each, it would cost its size each time). */
const WIDE = 9;

/** The keys of the regions an item touches (see the header), or null when it has no place (it goes global). */
function touched(it, ring) {
  const g = Array.isArray(it) ? it : it && it.p, R = REGION, keys = new Set();
  if (!Array.isArray(g) || !g.length) return null;
  const at = (p) => keys.add(regionKey(Math.floor(p[0] / R), Math.floor(p[1] / R)));
  if (typeof g[0] === 'number') { at(g); return keys; }
  at(g[0]);
  const n = g.length;
  for (let s = 0; s < (ring ? n : n - 1); s++) {
    const a = g[s], b = g[(s + 1) % n];
    for (let i = Math.floor(Math.min(a[0], b[0]) / R); i <= Math.floor(Math.max(a[0], b[0]) / R); i++) {
      for (let j = Math.floor(Math.min(a[1], b[1]) / R); j <= Math.floor(Math.max(a[1], b[1]) / R); j++) {
        if (segBox(a[0], a[1], b[0], b[1], i * R, j * R, (i + 1) * R, (j + 1) * R)) keys.add(regionKey(i, j));
      }
    }
  }
  if (ring && n > 2) { // a region no edge crosses is inside the ring or out of it: its centre says which
    let i0 = Infinity, i1 = -Infinity, j0 = Infinity, j1 = -Infinity;
    for (const p of g) { i0 = Math.min(i0, Math.floor(p[0] / R)); i1 = Math.max(i1, Math.floor(p[0] / R)); j0 = Math.min(j0, Math.floor(p[1] / R)); j1 = Math.max(j1, Math.floor(p[1] / R)); }
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) if (!keys.has(regionKey(i, j)) && pointInRing((i + 0.5) * R, (j + 0.5) * R, g)) keys.add(regionKey(i, j));
  }
  return keys;
}

const delta = (ids) => ids.map((v, k) => (k ? v - ids[k - 1] : v));
const encodeIds = (r) => { for (const L of Object.keys(r.ids)) r.ids[L] = delta(r.ids[L]); return r; };
const keyOrder = (a, b) => { const [ai, aj] = a.split('_').map(Number), [bi, bj] = b.split('_').map(Number); return aj - bj || ai - bi; };

/** Every building's far box (FarBuildings.add on the game's footprint, flat ground): integer columns, region by region. */
function farBoxes(buildings) {
  const fb = new FarBuildings(), footprint = BuildingBuilder.prototype.footprint; // footprint reads no builder state but its ground
  buildings.forEach((b, id) => fb.add(id, footprint.call({}, b), null));
  const table = (k) => { const vals = ['', ...new Set(buildings.map((b) => b[k]).filter(Boolean))]; return { vals, of: new Map(vals.map((v, q) => [v, q])) }; };
  const T = table('t'), M = table('m'), R = REGION, byCell = new Map();
  for (const it of fb.items) { const k = regionKey(Math.floor(it.cx / R), Math.floor(it.cz / R)); (byCell.get(k) || byCell.set(k, []).get(k)).push(it); }
  const F = { types: T.vals, materials: M.vals, cells: {}, i: [], x: [], z: [], w: [], d: [], a: [], y: [], h: [], t: [], m: [] };
  for (const key of [...byCell.keys()].sort(keyOrder)) {
    const L = byCell.get(key), [i, j] = key.split('_').map(Number);
    F.cells[key] = L.length;
    for (const it of L) {
      const b = buildings[it.id];
      F.i.push(it.id); F.x.push(Math.round(it.cx - i * R)); F.z.push(Math.round(it.cz - j * R));
      F.w.push(Math.max(1, Math.round(it.w))); F.d.push(Math.max(1, Math.round(it.d)));
      F.a.push(Math.round((((it.yaw % Math.PI) + Math.PI) % Math.PI) * FAR_YAW)); // a box turned half a turn is the same box
      F.y.push(Math.round(it.y0)); F.h.push(Math.max(1, Math.round(it.h))); F.t.push(T.of.get(b.t || '')); F.m.push(M.of.get(b.m || ''));
    }
  }
  F.i = delta(F.i);
  return F;
}

/** city.json (parsed) -> { index, regions: Map<key, JSON text> } (see the header and MapRegions.js); far false: an index without the far boxes. */
export function splitMap(city, { far = true } = {}) {
  const map = {}, layers = {}, global = { ids: {} }, byKey = new Map();
  const put = (r, L, id, it) => { (r.ids[L] || (r.ids[L] = [])).push(id); (r[L] || (r[L] = [])).push(it); };
  for (const [L, v] of Object.entries(city)) {
    if (!Array.isArray(v) || WHOLE.has(L)) { map[L] = v; continue; }
    layers[L] = v.length;
    v.forEach((it, id) => {
      const keys = GLOBAL[L] && GLOBAL[L](it) ? null : touched(it, RINGS.has(L) || (it && it.a === 1));
      if (!keys || keys.size > WIDE) { put(global, L, id, it); return; }
      for (const key of keys) {
        if (!byKey.has(key)) { const [i, j] = key.split('_').map(Number); byKey.set(key, { i, j, ids: {} }); }
        put(byKey.get(key), L, id, it);
      }
    });
  }
  const regions = new Map(), table = {};
  for (const key of [...byKey.keys()].sort(keyOrder)) {
    const r = byKey.get(key), text = JSON.stringify(encodeIds(r));
    regions.set(key, text);
    table[key] = { n: Object.fromEntries(Object.entries(r.ids).map(([L, ids]) => [L, ids.length])), b: Buffer.byteLength(text), gz: zlib.gzipSync(text).length };
  }
  const index = {
    format: FORMAT, v: VERSION, region: REGION,
    frame: { center: city.center, x: 'east', z: 'south', unit: 'm', R: 6378137, projection: 'x = (lon - center.lon) R cos(center.lat), z = (center.lat - lat) R, in radians' },
    map, layers, global: encodeIds(global), regions: table, ...(far && { far: farBoxes(city.buildings || []) }),
  };
  return { index, regions };
}

/**
 * The city.json repeated nx x nz times side by side, its box and 100 m apart (a larger map at the same densities, for
 * sizes; off the region grid, so no two copies fall on their regions alike and gzip finds no copy to repeat).
 */
function tiled(city, nx, nz) {
  const b = city.bounds, W = b.maxX - b.minX + 100, H = b.maxZ - b.minZ + 100;
  const out = { ...city, bounds: { minX: b.minX, maxX: b.minX + nx * W, minZ: b.minZ, maxZ: b.minZ + nz * H } };
  const r = (v) => Math.round(v * 10) / 10; // the bake's 0.1 m
  const move = (v, dx, dz) => (typeof v[0] === 'number' ? [r(v[0] + dx), r(v[1] + dz), ...v.slice(2)] : v.map((u) => move(u, dx, dz)));
  const shift = (it, dx, dz) => (Array.isArray(it) ? move(it, dx, dz) : { ...it, ...Object.fromEntries(['p', 'hl', 'a'].filter((k) => Array.isArray(it[k])).map((k) => [k, move(it[k], dx, dz)])) });
  for (const [L, v] of Object.entries(city)) {
    if (!Array.isArray(v) || L === 'parts') continue;
    out[L] = [];
    for (let a = 0; a < nx; a++) for (let c = 0; c < nz; c++) for (const it of v) out[L].push(shift(it, a * W, c * H));
  }
  return out;
}

const SPEC = {
  map: { type: 'string', def: '', help: 'the city.json to split' },
  out: { type: 'string', def: '', help: 'folder for index.json and regions/ (none: print the sizes only)' },
  tile: { type: 'string', def: '', help: 'NxM: split the map repeated N x M times side by side (sizes only)' },
};

const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
const START = 1500; // m round the first start: the building tiles' 900 m and a region's margin
runCli(import.meta.url, 'split-map.mjs', 'a city.json as an index plus region files', SPEC, async (o) => {
  if (!o.map) throw new Error('--map <city.json> is required');
  let city = JSON.parse(fs.readFileSync(o.map, 'utf8'));
  const t = /^(\d+)x(\d+)$/.exec(o.tile);
  if (t) city = tiled(city, +t[1], +t[2]);
  const src = JSON.stringify(city), { index, regions } = splitMap(city), text = JSON.stringify(index);
  const ib = Buffer.byteLength(text), igz = zlib.gzipSync(text).length, cb = Buffer.byteLength(src), cgz = zlib.gzipSync(src).length;
  const rows = Object.values(index.regions), gz = rows.map((r) => r.gz).sort((a, b) => a - b), sum = (k) => rows.reduce((a, r) => a + r[k], 0);
  const part = (v) => { const s = JSON.stringify(v); return `${kb(Buffer.byteLength(s))} (${kb(zlib.gzipSync(s).length)} gz)`; };
  console.log(`city.json ${kb(cb)} (${kb(cgz)} gz)${t ? ` [tiled ${t[1]} x ${t[2]}]` : ''}`);
  console.log(`index     ${kb(ib)} (${kb(igz)} gz): ${(100 * ib / cb).toFixed(1)} % raw, ${(100 * igz / cgz).toFixed(1)} % gzipped of the city.json`);
  console.log(`  map ${part(index.map)}, global ${part(index.global)}, regions table ${part(index.regions)}, far boxes ${part(index.far)}`);
  console.log(`regions   ${rows.length}: ${kb(sum('b'))} (${kb(sum('gz'))} gz) in all; gzipped min ${kb(gz[0])}, median ${kb(gz[gz.length >> 1])}, max ${kb(gz[gz.length - 1])}`);
  const st = (city.starts || [])[0] || { name: 'the centre', p: [0, 0] }, near = new MapRegions(index, { load: null }).near(st.p[0], st.p[1], START);
  console.log(`first download at ${st.name}: the index and the ${near.length} regions within ${START} m, ${kb(igz + near.reduce((a, k) => a + index.regions[k].gz, 0))} gz`);
  if (!o.out || t) return;
  fs.mkdirSync(path.join(o.out, 'regions'), { recursive: true });
  fs.writeFileSync(path.join(o.out, 'index.json'), text);
  for (const [key, s] of regions) fs.writeFileSync(path.join(o.out, 'regions', `${key}.json`), s);
  console.log(`wrote ${o.out}/index.json and ${regions.size} region files`);
});
