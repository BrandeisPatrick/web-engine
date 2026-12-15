// The AI architect's tool for building designs (src/world/BuildingDesign.js, ENGINE.md "Building designs"): what the
// map knows about each building of a region, for whoever writes the records, and a check of the records against the
// map. The design file is samples/public/<city>/map/designs.json (--designs=<file> for another).
//   list   one JSON line per building of the region: the record's key (n, at), the OSM type, height, levels, the
//          material, colour and roof tags, footprint area, parts, the named streets within 20 m of its walls and its
//          named neighbours (walls within 3 m); with --missing only the buildings no record takes yet. The region is a
//          design file's area (--area=<name>), a polygon (--poly="x,z x,z ...") or a box (--box=x0,z0,x1,z1), in the
//          bake frame (x east, z south, m). A record keeps the key, but leaves out a name that is a business's (a
//          hotel, a shop): no brand names in a design file; such a record takes its building by position
//   cells  the map in squares of --size m (default 300), the batches of a whole-city pass: buildings, named
//          buildings and records in each
//   check  every record well formed (DESIGN_ENUMS; a looked-up one with its url, a guess with low confidence) and
//          taking at least one footprint of the map, the file's centre the map's (exit 1 otherwise)
//   node tools/building-designs.mjs list <city> [--area=<name> | --poly="..." | --box=...] [--missing]
//   node tools/building-designs.mjs cells <city> [--size=300]
//   node tools/building-designs.mjs check <city>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BuildingBuilder } from '../src/world/Buildings.js';
import { designFor, DESIGN_ENUMS } from '../src/world/BuildingDesign.js';
import { pointInRing } from '../src/world/geom.js';
import { isMain } from './cli.mjs';

const pub = fileURLToPath(new URL('../samples/public/', import.meta.url));
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
/** A city's map and design file ({ records: [] } when it has none). */
export function cityDesigns(city, file = path.join(pub, city, 'map/designs.json')) {
  return { map: read(path.join(pub, city, 'map/city.json')), designs: fs.existsSync(file) ? read(file) : { records: [] } };
}

/** Every footprint the builder would build: { i, b, n, c (centroid, bake frame), h, area, outer }. */
export function footprints(map) {
  const probe = new BuildingBuilder(map.bounds, { grid: false });
  return map.buildings.map((b, i) => { const f = b && b.p ? probe.footprint(b) : null; return f && { i, b, n: b.n || '', c: f.c, h: f.h, area: f.area, outer: f.outer }; }).filter(Boolean);
}

/** The region test (x, z) -> bool from --area / --poly / --box. */
export function region(a, designs) {
  const ring = a.area ? (designs.areas || {})[a.area] : a.poly ? String(a.poly).trim().split(/\s+/).map((p) => p.split(',').map(Number)) : null;
  if (a.area && !ring) throw new Error(`no area '${a.area}' in the design file`);
  if (ring) return (x, z) => pointInRing(x, z, ring);
  if (a.box) { const [x0, z0, x1, z1] = String(a.box).split(',').map(Number); return (x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1; }
  return () => true;
}

const segDist = (x, z, a, b) => {
  const ex = b[0] - a[0], ez = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1)));
  return Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t);
};
/** The shortest distance from ring p's corners to ring q's walls (m). */
export const ringDist = (p, q) => { let m = Infinity; for (const v of p) for (let i = 0; i < q.length; i++) m = Math.min(m, segDist(v[0], v[1], q[i], q[(i + 1) % q.length])); return m; };

/** The region's buildings with their facts (a named building's footprints within 150 m of each other are one). */
export function listBuildings(map, designs, inside, { missing = false } = {}) {
  const fps = footprints(map), mine = fps.filter((f) => inside(f.c[0], f.c[1]));
  const roads = map.roads.filter((r) => r.n && r.p && r.p.length > 1);
  const groups = [];
  for (const f of mine) {
    const g = f.n && groups.find((q) => q.n === f.n && Math.hypot(q.fps[0].c[0] - f.c[0], q.fps[0].c[1] - f.c[1]) < 150);
    if (g) g.fps.push(f); else groups.push({ n: f.n, fps: [f] });
  }
  return groups.map(({ n, fps: parts }) => {
    const big = parts.reduce((a, f) => (f.area > a.area ? f : a)), b = big.b, fronts = new Set(), next = new Set();
    for (const f of parts) {
      for (const r of roads) for (let i = 0; i < r.p.length - 1; i++) if (!fronts.has(r.n) && f.outer.some((v) => segDist(v[0], v[1], r.p[i], r.p[i + 1]) < 20)) fronts.add(r.n);
      for (const o of fps) if (o.n && o.n !== n && Math.hypot(o.c[0] - f.c[0], o.c[1] - f.c[1]) < 250 && ringDist(f.outer, o.outer) < 3) next.add(o.n);
    }
    const e = { ...(n ? { n } : {}), at: big.c.map(Math.round), parts: parts.length, t: b.t, h: Math.max(...parts.map((f) => f.h)), lv: Math.max(0, ...parts.map((f) => f.b.lv || 0)) || undefined,
      area: Math.round(parts.reduce((s, f) => s + f.area, 0)), m: b.m, c: b.c, r: b.r, fronts: [...fronts], next: [...next] };
    e.record = !!designFor(designs, n, big.c[0], big.c[1]);
    return e;
  }).filter((e) => !(missing && e.record));
}

/** Problems with the design file against the map: [] when every record is well formed and takes a footprint. */
export function checkDesigns(map, designs) {
  const bad = [], hex = /^#[0-9a-f]{6}$/i, taken = new Map();
  if (designs.center && (designs.center.lat !== map.center.lat || designs.center.lon !== map.center.lon)) bad.push(`the file's centre ${JSON.stringify(designs.center)} is not the map's ${JSON.stringify(map.center)}`);
  for (const f of footprints(map)) { const r = designFor(designs, f.n, f.c[0], f.c[1]); if (r) taken.set(r, (taken.get(r) || 0) + 1); }
  for (const r of designs.records || []) {
    const id = `${r.n || 'unnamed'} at ${r.at}`;
    if (!Array.isArray(r.at) || r.at.length !== 2 || !r.at.every(Number.isFinite)) bad.push(`${id}: at is not [x, z]`);
    for (const [k, list] of Object.entries(DESIGN_ENUMS)) if (!list.includes(r[k])) bad.push(`${id}: ${k} '${r[k]}' is not one of ${list.join(' ')}`);
    if (!hex.test(r.colour) || (r.trim !== undefined && !hex.test(r.trim))) bad.push(`${id}: colour or trim is not #rrggbb`);
    if (!(r.year > 1800 && r.year < 2030) || !(r.ornament >= 0 && r.ornament <= 3) || !r.why) bad.push(`${id}: year, ornament (0-3) or why missing`);
    const urls = [].concat(r.url || []);
    if ((r.source === 'lookup') !== urls.length > 0 || !urls.every((u) => /^https:\/\/\S+$/.test(u))) bad.push(`${id}: a looked-up record names its page (url), no other does`);
    if (r.source === 'inferred' && r.confidence !== 'low') bad.push(`${id}: an inferred record is of low confidence`);
    if (!taken.get(r)) bad.push(`${id}: takes no footprint of the map (renamed, moved or gone in a re-bake?)`);
  }
  return bad;
}

if (isMain(import.meta.url)) {
  const a = { _: [] };
  for (const s of process.argv.slice(2)) { const m = /^--([^=]+)(?:=([\s\S]*))?$/.exec(s); if (m) a[m[1]] = m[2] ?? true; else a._.push(s); }
  const [cmd, city] = a._;
  if (!city || !['list', 'cells', 'check'].includes(cmd)) { console.log('usage: node tools/building-designs.mjs list|cells|check <city> [--area=name | --poly="x,z ..." | --box=x0,z0,x1,z1] [--missing] [--size=300] [--designs=file]'); process.exit(1); }
  const { map, designs } = cityDesigns(city, a.designs);
  if (cmd === 'list') for (const e of listBuildings(map, designs, region(a, designs), { missing: !!a.missing })) console.log(JSON.stringify(e));
  else if (cmd === 'cells') {
    const S = +a.size || 300, cells = new Map();
    for (const f of footprints(map)) {
      const k = `${Math.floor(f.c[0] / S) * S},${Math.floor(f.c[1] / S) * S}`, c = cells.get(k) || { buildings: 0, named: 0, records: 0 };
      c.buildings++; if (f.n) c.named++; if (designFor(designs, f.n, f.c[0], f.c[1])) c.records++;
      cells.set(k, c);
    }
    console.log(`square (x0,z0; ${S} m)  footprints  named  with a record`);
    for (const [k, c] of [...cells].sort((p, q) => q[1].buildings - p[1].buildings)) console.log(`${k.padEnd(18)} ${String(c.buildings).padStart(10)} ${String(c.named).padStart(6)} ${String(c.records).padStart(14)}`);
  } else {
    const bad = checkDesigns(map, designs);
    for (const s of bad) console.log(`FAIL  ${s}`);
    console.log(bad.length ? `${bad.length} problem(s)` : `${(designs.records || []).length} records, all well formed and on the map`);
    process.exit(bad.length ? 1 : 0);
  }
}
