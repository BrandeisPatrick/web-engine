// What a map will cost before it is baked (docs/bigmaps/budget.md): from an area (an area.json at a centre and core
// box, as tools/bake-map.mjs takes it, or a box of latitude and longitude) it counts what OpenStreetMap holds there
// with Overpass count queries (tools/bake-map.mjs overpass(), cached in the checks folder; no geometry is fetched),
// and prints the city.json the bake would write (its MB and gzipped MB), the download, the JS heap per tier, the
// colliders, the bake's Overpass requests and time, each against bench/budgets.json, and the area at which each
// budget would be met at the area's own density. A baked city.json (--city) is read offline: its size is known, the
// rest is predicted from it.
// The coefficients are bench/map-costs.json's: "file" (bytes of city.json per node reference, by kind) is fitted by
// --fit from the four cities (their counts are kept there, so a fit runs offline once they are counted), and it
// prints how well each city's size is predicted by the other three (leave one out); the heap, download and colliders
// are scaled from Atlanta's readings by its city.json MB (the heap's fixed part from the long map's slope).
//   node tools/checks/map-budget.mjs --bbox=33.630,-84.440,33.850,-84.374                       (south,west,north,east)
//   node tools/checks/map-budget.mjs --area=samples/atlanta-drive/area.json --lat=33.7606 --lon=-84.3905 --box=-1400,-1400,1400,1400
//   node tools/checks/map-budget.mjs --city=samples/public/atlanta/map/city.json
//   node tools/checks/map-budget.mjs --fit [--recount]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { runCli } from '../cli.mjs';
import { outDir, repoRoot } from './lib.mjs';
import { configure, overpass, outline, ringRegion } from '../bake-map.mjs';
import { signedArea } from '../../src/world/geom.js';
import { formatTable } from '../../test/browser/playwright.config.mjs';

const MB = 1048576, R = 6378137, DEG = Math.PI / 180;
const COSTS_FILE = `${repoRoot}bench/map-costs.json`;
const json = (p) => JSON.parse(fs.readFileSync(path.resolve(repoRoot, p), 'utf8'));

/**
 * What is counted, by kind: the Overpass statements over a bbox (s,w,n,e) whose ways' node references are counted
 * (every node of each way, its closing node and a node two ways share each time: what the bake writes; points: the
 * nodes), and the city.json lists the kind becomes. As the bake fetches them (FEATURES in bake-map.mjs), less what it
 * drops (sidewalks and crossings drawn as ways, areas drawn as highways).
 */
const HW = '^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link|service|road|busway|pedestrian|footway|path|cycleway|track|steps)$';
export const KINDS = {
  buildings: { lists: ['buildings'], q: (b) => `way["building"](${b});way["building:part"](${b});` },
  roads: { lists: ['roads'], q: (b) => `way["highway"~"${HW}"]["area"!="yes"]["footway"!~"^(sidewalk|crossing)$"]["cycleway"!="crossing"]["path"!="sidewalk"](${b});` },
  areas: {
    lists: ['parks', 'parking', 'plazas', 'grounds', 'water', 'piers', 'platforms'],
    q: (b) => `way["leisure"~"^(park|garden|playground|pitch|dog_park|common)$"](${b});way["landuse"~"^(grass|greenery|recreation_ground|village_green|forest|flowerbed|meadow)$"](${b});way["natural"~"^(wood|scrub|grassland|shrubbery|water)$"](${b});way["amenity"="parking"](${b});way["place"="square"](${b});way["highway"="pedestrian"]["area"="yes"](${b});way["man_made"~"^(pier|breakwater|groyne)$"](${b});`,
  },
  uses: { lists: ['uses'], like: 'areas', q: (b) => `way["landuse"~"^(residential|commercial|retail|office|industrial|railway|depot|garages|construction|brownfield|greenfield|institutional|religious|education)$"](${b});way["amenity"~"^(university|college|school|kindergarten|hospital|place_of_worship)$"](${b});` },
  points: { lists: ['trees', 'signals', 'lamps'], nodes: true, q: (b) => `node["natural"="tree"](${b});node["highway"~"^(traffic_signals|street_lamp)$"](${b});` },
  coast: { lists: ['land'], outer: true, q: (b) => `way["natural"="coastline"](${b});` },
};
const countQuery = (b, kinds) => kinds.map((k) => `(${KINDS[k].q(b)});make stat n=${KINDS[k].nodes ? 'count(nodes)' : 'sum(count_members())'};out;`).join('\n');

/**
 * The region of an input: { name, center, box (m around the centre, x east, z south), rings (an outline, or null for
 * the box), outer (the coast's square edge) }. From a baked city.json, an area.json (its parts as the bake charts them
 * on a dry run: a corridor along its drawn line), or a lat/lon box.
 */
export function regionOf(o) {
  if (o.city) {
    const m = json(o.city), b = m.bounds;
    return { name: path.basename(path.dirname(path.dirname(o.city))), center: m.center, box: b, rings: m.charted || null, outer: m.outer };
  }
  if (o.bbox && o.bbox.length === 4) {
    const [s, w, n, e] = o.bbox, center = { lat: (s + n) / 2, lon: (w + e) / 2 }, cos = Math.cos(center.lat * DEG);
    const box = { minX: (w - center.lon) * DEG * R * cos, maxX: (e - center.lon) * DEG * R * cos, minZ: -(n - center.lat) * DEG * R, maxZ: -(s - center.lat) * DEG * R };
    return { name: `box ${o.bbox.join(',')}`, center, box, rings: null, outer: Math.max(9000, 2 * (Math.max(box.maxX, box.maxZ) + 1000)) };
  }
  if (o.area) {
    const [x0, z0, x1, z1] = o.box.length === 4 ? o.box : [-1100, -1100, 1100, 1100], a = json(o.area), shapes = [];
    const rect = (b) => [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]];
    for (const p of a.parts) {
      if (p.kind === 'core') shapes.push({ ring: rect([x0, z0, x1, z1]) });
      else if (p.ring) shapes.push({ ring: p.ring });
      else if (p.circle) shapes.push({ line: [p.circle.slice(0, 2)], r: p.circle[2] });
      else if (p.line) shapes.push({ line: p.line, r: p.drive ?? 120 });
    }
    const rings = outline(shapes), bb = ringRegion(rings).bb, box = { minX: bb[0], minZ: bb[1], maxX: bb[2], maxZ: bb[3] };
    return { name: o.area, center: { lat: o.lat, lon: o.lon }, box, rings, outer: Math.max(9000, 2 * (Math.max(-bb[0], -bb[1], bb[2], bb[3]) + 1000)) };
  }
  throw new Error('give --bbox, --area (with --lat, --lon, --box), --city or --fit');
}

const km2Of = (g) => (g.rings ? g.rings.reduce((a, r) => a + Math.abs(signedArea(r)), 0) : (g.box.maxX - g.box.minX) * (g.box.maxZ - g.box.minZ)) / 1e6;

/**
 * The region's tiles: an outline's in the bake's 900 m pieces (the grid from the centre), each with the share of it
 * inside (sampled every 30 m); a box's in tiles of 5 km or less, whole.
 */
function tiles(g) {
  const out = [], B = g.box;
  if (g.rings) {
    const A = ringRegion(g.rings), P = 900;
    for (let i = Math.floor(B.minX / P); i * P < B.maxX; i++) for (let k = Math.floor(B.minZ / P); k * P < B.maxZ; k++) {
      let n = 0, inside = 0;
      for (let x = i * P + 15; x < (i + 1) * P; x += 30) for (let z = k * P + 15; z < (k + 1) * P; z += 30) { n++; if (A.inside(x, z)) inside++; }
      if (inside) out.push({ box: [i * P, k * P, (i + 1) * P, (k + 1) * P], share: inside / n });
    }
  } else {
    const W = B.maxX - B.minX, D = B.maxZ - B.minZ, NI = Math.ceil(W / 5000), NK = Math.ceil(D / 5000);
    for (let i = 0; i < NI; i++) for (let k = 0; k < NK; k++) out.push({ box: [B.minX + W * i / NI, B.minZ + D * k / NK, B.minX + W * (i + 1) / NI, B.minZ + D * (k + 1) / NK], share: 1 });
  }
  return out;
}

/**
 * The region's OpenStreetMap counts: node references per kind (an outline's pieces weighted by their share inside),
 * the tiles and the requests. An outline's pieces go ten to a request (Overpass answers a small count in seconds and
 * queues each request for tens), a box's tiles one each.
 */
export async function count(g, { refresh = false } = {}) {
  configure({ lat: g.center.lat, lon: g.center.lon, cache: outDir('osm-cache'), refresh, ua: 'web-engine-map-budget/1.0' });
  const bb = ([x0, z0, x1, z1]) => [g.center.lat - z1 / (DEG * R), g.center.lon + x0 / (DEG * R * Math.cos(g.center.lat * DEG)), g.center.lat - z0 / (DEG * R), g.center.lon + x1 / (DEG * R * Math.cos(g.center.lat * DEG))].map((v) => +v.toFixed(6)).join(',');
  const kinds = Object.keys(KINDS).filter((k) => !KINDS[k].outer), refs = Object.fromEntries(Object.keys(KINDS).map((k) => [k, 0])), T = tiles(g), per = g.rings ? 10 : 1;
  const log = console.log; console.log = () => {}; // overpass() logs each request
  let requests = 0;
  try {
    for (let n = 0; n < T.length; n += per) {
      const batch = T.slice(n, n + per);
      process.stderr.write(`\r  counting ${g.name}: request ${++requests} of ${Math.ceil(T.length / per)}`);
      const j = await overpass(`count_${bb(batch[0].box).replace(/[^\d]+/g, '_')}`, batch.map((t) => countQuery(bb(t.box), kinds)).join('\n'));
      if (!j) throw new Error('Overpass failed');
      batch.forEach((t, ti) => kinds.forEach((k, i) => { refs[k] += t.share * +j.elements[ti * kinds.length + i].tags.n; }));
    }
    const H = g.outer / 2, c = await overpass(`count_coast_${bb([-H, -H, H, H]).replace(/[^\d]+/g, '_')}`, countQuery(bb([-H, -H, H, H]), ['coast']));
    if (!c) throw new Error('Overpass failed');
    refs.coast = +c.elements[0].tags.n; requests++;
  } finally { console.log = log; process.stderr.write('\n'); }
  return { refs: Object.fromEntries(Object.entries(refs).map(([k, v]) => [k, Math.round(v)])), tiles: T.length, requests, pieces: g.rings ? T.length : 0 };
}

/** A baked city.json's bytes by kind (the rest: what no kind counts, such as rail, ends and the outline). */
export function bytesOf(file) {
  const text = fs.readFileSync(path.resolve(repoRoot, file), 'utf8'), m = JSON.parse(text), out = { total: text.length, gz: zlib.gzipSync(text).length };
  let counted = 0;
  for (const [k, K] of Object.entries(KINDS)) { out[k] = K.lists.reduce((a, l) => a + (m[l] && m[l].length ? JSON.stringify(m[l]).length : 0), 0); counted += out[k]; }
  out.rest = out.total - counted;
  return out;
}

/** Coefficients from cities [{ refs, bytes }]: bytes per node reference by kind (a kind none of them has takes `like`'s), the rest's share, the gzip ratio. */
export function fit(cities) {
  const per = {};
  for (const k of Object.keys(KINDS)) {
    const has = cities.filter((c) => c.bytes[k] > 0 && c.refs[k] > 0);
    per[k] = has.length ? has.reduce((a, c) => a + c.bytes[k], 0) / has.reduce((a, c) => a + c.refs[k], 0) : null;
  }
  for (const k of Object.keys(KINDS)) if (per[k] === null) per[k] = per[KINDS[k].like] ?? 0;
  const sum = (f) => cities.reduce((a, c) => a + f(c), 0);
  return {
    bytesPerRef: Object.fromEntries(Object.entries(per).map(([k, v]) => [k, +v.toFixed(2)])),
    restShare: +(sum((c) => c.bytes.rest) / sum((c) => c.bytes.total - c.bytes.rest)).toFixed(4),
    gzip: +(sum((c) => c.bytes.gz) / sum((c) => c.bytes.total)).toFixed(4),
  };
}

/** The city.json a bake of these counts would write, bytes; `kinds` limits it to the lists a bake has (an older bake had no land use). */
export const predictBytes = (F, refs, kinds = Object.keys(KINDS)) => kinds.reduce((a, k) => a + F.bytesPerRef[k] * (refs[k] || 0), 0) * (1 + F.restShare);

/** Everything else from the city.json's MB: download, heap per tier, colliders, bake; each against its budget. */
export function costs(C, { mapMB, gzMB, km2, requests }) {
  const budgets = json('bench/budgets.json').views, A = C.atlanta, tiers = { desktop: budgets['atlanta-drive'], phone: budgets['atlanta-drive-mobile'] }, out = [];
  for (const [tier, b] of Object.entries(tiers)) {
    const H = C.heap[tier], D = C.download[tier], perMap = (H.atlantaMB - H.fixedMB) / A.mapMB, fixedDl = D.atlantaMB - A.gzMB;
    out.push({ cost: `heap, ${tier} MB`, value: Math.round(H.fixedMB + perMap * mapMB), budget: b.heapMB, 'met up to km2': Math.round(((b.heapMB - H.fixedMB) / perMap / mapMB) * km2) });
    out.push({ cost: `download, ${tier} MB`, value: +(fixedDl + gzMB).toFixed(1), budget: b.assetMB, 'met up to km2': Math.round(((b.assetMB - fixedDl) / gzMB) * km2) });
  }
  out.push({ cost: 'colliders', value: Math.round((A.colliders / A.mapMB) * mapMB), budget: '-', 'met up to km2': '-' });
  if (requests) out.push({ cost: 'bake: Overpass requests', value: requests, budget: '-', 'met up to km2': '-' }, { cost: 'bake: minutes', value: Math.round((requests * C.bake.secondsPerRequest) / 60), budget: '-', 'met up to km2': '-' });
  return out;
}

/** The bake's Overpass requests for a region (bakeMap's jobs): an outline's two per piece and the coast; a box's building pieces of 900 m or less and ten jobs over the box. */
function requestsOf(g, counted) {
  if (g.rings) return 2 * counted.pieces + 1;
  const W = g.box.maxX - g.box.minX, D = g.box.maxZ - g.box.minZ;
  return Math.max(2, Math.ceil(W / 900)) * Math.max(2, Math.ceil(D / 900)) + 10;
}

const MB2 = (b) => +(b / MB).toFixed(2);
runCli(import.meta.url, 'tools/checks/map-budget.mjs', 'what a map will cost before it is baked (docs/bigmaps/budget.md)', {
  bbox: { type: 'numbers', def: [], help: 'a box of latitude and longitude: south,west,north,east' },
  area: { type: 'string', def: '', help: 'an area.json (with --lat, --lon and --box: its core, as tools/bake-map.mjs takes them)' },
  lat: { type: 'number', def: 0, help: 'the area\'s centre latitude' },
  lon: { type: 'number', def: 0, help: 'the area\'s centre longitude' },
  box: { type: 'numbers', def: [], help: 'the area\'s core box minX,minZ,maxX,maxZ (m around the centre)' },
  city: { type: 'string', def: '', help: 'a baked city.json, read offline' },
  fit: { type: 'bool', def: false, help: 'fit the coefficients on the four cities (counted once, then from bench/map-costs.json) and print leave-one-out' },
  recount: { type: 'bool', def: false, help: 'with --fit: count the four cities again (Overpass, cached)' },
  refresh: { type: 'bool', def: false, help: 'ignore the Overpass cache' },
}, async (o) => {
  const C = JSON.parse(fs.readFileSync(COSTS_FILE, 'utf8'));
  if (o.fit) {
    const rows = [];
    for (const [name, file] of Object.entries(C.cities)) {
      const g = regionOf({ city: file }), have = C.fit && C.fit[name];
      const refs = have && have.refs && !o.recount ? have.refs : (await count(g, o)).refs;
      rows.push({ name, file, km2: km2Of(g), refs, bytes: bytesOf(file), kinds: Object.keys(KINDS).filter((k) => bytesOf(file)[k] > 0) });
    }
    const table = rows.map((c) => {
      const F = fit(rows.filter((r) => r !== c)), p = predictBytes(F, c.refs, c.kinds);
      return { city: c.name, km2: c.km2.toFixed(1), 'city.json MB': MB2(c.bytes.total), 'from the other three': MB2(p), error: `${((p / c.bytes.total - 1) * 100).toFixed(0)} %`, 'gz MB': MB2(c.bytes.gz), 'gz predicted': MB2(p * F.gzip) };
    });
    C.fit = Object.fromEntries(rows.map((c) => [c.name, { km2: +c.km2.toFixed(2), refs: c.refs, bytes: c.bytes }]));
    C.file = fit(rows);
    fs.writeFileSync(COSTS_FILE, JSON.stringify(C, null, 1) + '\n');
    console.log(`city.json size from OpenStreetMap counts, each city from coefficients fitted on the other three\n${formatTable(table)}\n\nFitted on all four (bench/map-costs.json "file"): ${JSON.stringify(C.file)}`);
    return;
  }
  const g = regionOf(o), km2 = km2Of(g);
  let mapMB, gzMB, requests = 0, head;
  if (o.city) {
    const b = bytesOf(o.city);
    mapMB = b.total / MB; gzMB = b.gz / MB;
    head = `${o.city}: ${km2.toFixed(1)} km2, city.json ${mapMB.toFixed(2)} MB (gzipped ${gzMB.toFixed(2)} MB), as baked`;
  } else {
    const c = await count(g, o), bytes = predictBytes(C.file, c.refs);
    mapMB = bytes / MB; gzMB = mapMB * C.file.gzip; requests = requestsOf(g, c);
    head = `${g.name}: ${km2.toFixed(1)} km2 (${g.rings ? 'an outline' : 'a box'}), centre ${g.center.lat.toFixed(4)}, ${g.center.lon.toFixed(4)}\n`
      + `OpenStreetMap node references (${c.requests} count requests): ${Object.entries(c.refs).map(([k, v]) => `${k} ${v.toLocaleString('en-US')}`).join(', ')}\n`
      + `city.json predicted ${mapMB.toFixed(2)} MB (gzipped ${gzMB.toFixed(2)} MB), ${(mapMB / km2 * 1024).toFixed(0)} KB a km2 (Atlanta ${(C.atlanta.mapMB / C.atlanta.km2 * 1024).toFixed(0)})`;
  }
  console.log(`${head}\n\n${formatTable(costs(C, { mapMB, gzMB, km2, requests }))}`);
  console.log('\n"met up to km2": the area at this density at which the budget is reached (heap and download from Atlanta\'s readings; docs/bigmaps/budget.md)');
});
