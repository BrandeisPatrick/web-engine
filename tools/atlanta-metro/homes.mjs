#!/usr/bin/env node
// The real houses of the intown neighbourhoods: their outlines, garages and places, into one small file beside the
// metro map (samples/public/atlanta/map/homes.json.gz, read by samples/atlanta-drive/metro/architecture/homes.js).
//
//   node tools/atlanta-metro/homes.mjs                 the houses city.json already holds: no network
//   node tools/atlanta-metro/homes.mjs --plan          what --fetch would ask for: queries, areas, sizes; writes nothing
//   node tools/atlanta-metro/homes.mjs --input a.json  the same as --fetch from saved Overpass answers (out body geom)
//   node tools/atlanta-metro/homes.mjs --fetch         ask Overpass for the five areas below, one query each
//
// The bake of the metro map (extract.py, lots.py) keeps a mapped house as a box of whole metres at most 14 m deep, drops
// the ones close to a neighbour and fills the gaps with invented lots. Inside the boxes round AREAS this file replaces
// both: a house stands where it stands, as wide and deep as it is, with its wings (shape.mjs), and a gap is a gap.
// Shops, flats and halls stay as they are, and so do the hand-modelled streets (landmarks.json `site` rings: the game
// takes away what has its middle in one; what only reaches into one is left out here).
// Data: © OpenStreetMap contributors, ODbL 1.0, credited on screen like the rest of the map.
import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { runCli } from '../cli.mjs';
import { configure, buildingsJob, overpass, elementPolygons, levelHeight } from '../bake-map.mjs';
import { packMap, unpackMap } from '../../src/world/MapPack.js';
import { LotIndex, lotBox, lotMetres as metres, lotRing as ringOf, facedStreets } from '../../src/world/Lots.js';
import { squeeze, stretch } from './terrain.mjs';
import { shape, turnedTo, area, covers, UNIT } from './shape.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const MAPS = path.join(ROOT, 'samples/public/atlanta/map');
/**
 * How far out, on the map, homes are placed. To 4,250 m the map is true to scale; beyond it the streets draw together
 * (terrain.mjs squeeze). A house there keeps its size and follows its street. At REACH they stand at 0.7 of their
 * distance along the radius, and the ones that no longer fit are left out; further on too few would.
 */
const REACH = 4540;
export const AREAS = [
  { name: 'Virginia-Highland', at: [3302, -2660], r: 720 },
  { name: 'Inman Park', at: [3080, 330], r: 430 },
  { name: 'Little Five Points', at: [3753, -468], r: 420 },
  { name: 'Druid Hills', at: [4490, -1650], r: 1020 },
  { name: 'Ansley Park', at: [1450, -2357], r: 620 },
];
export const SPEC = {
  fetch: { type: 'bool', def: false, help: 'ask Overpass for the outlines of AREAS (needs the owner\'s word: it uses the network)' },
  plan: { type: 'bool', def: false, help: 'print the queries, their areas and the sizes to expect; no network, nothing written' },
  input: { type: 'string', def: '', help: 'saved Overpass answers instead of the network, separated by commas' },
  city: { type: 'string', def: path.join(MAPS, 'city.json'), help: 'the downtown map' },
  metro: { type: 'string', def: path.join(MAPS, 'metro.json.gz'), help: 'the metro map with every lot (what grow.py writes, before it is split in two files)' },
  out: { type: 'string', def: path.join(MAPS, 'homes.json.gz'), help: 'the file to write' },
  sites: { type: 'string', def: path.join(ROOT, 'samples/public/atlanta/landmarks/landmarks.json'), help: 'landmarks.json files whose sites stay clear, separated by commas' },
  cache: { type: 'string', def: '.osm-cache', help: 'raw response cache' },
};
// Between metres on the ground and the map, as the game's homes.js has it.
const along = (f) => (x, z) => { const r = Math.hypot(x, z), k = r ? f(r) / r : 1; return [x * k, z * k]; };
export const onMap = along(squeeze), onGround = along(stretch);
function charted({ areas, reach }, x, z) {
  const [u, v] = onGround(x, z);
  return Math.hypot(x, z) < reach && areas.some(([x0, z0, x1, z1]) => u >= x0 && u <= x1 && v >= z0 && v <= z1);
}
const HOUSE = /^(house|detached|bungalow|residential|semidetached_house|terrace|cabin)$/;
const GARAGE = /^(garage|garages|shed|carport|roof)$/;
const read = (file) => { const b = fs.readFileSync(file); return unpackMap(JSON.parse(b[0] === 31 ? gunzipSync(b) : b)); };

/** 'house', 'garage' or nothing, by what is mapped and by size. */
export function kind(tags, m2) {
  const t = tags.building;
  if (!t || tags.name || tags.shop || tags.amenity || tags.office || tags['building:levels'] > 3) return '';
  if (GARAGE.test(t)) return m2 >= 12 && m2 < 90 ? 'garage' : '';
  // The county's outlines call the garage behind a house a house as well.
  if (HOUSE.test(t) || t === 'yes') return m2 < 14 || m2 > (t === 'yes' ? 420 : 480) ? '' : m2 < 52 ? 'garage' : 'house';
  return '';
}

/** Metres to the eaves and half the roof, as the metro bake counts them: mapped, by storeys, or by size. */
export function tall(tags, m2) {
  const h = parseFloat(tags.height);
  if (h > 2.5 && h < 14) return h;
  const n = parseFloat(tags['building:levels']);
  return n > 0 ? Math.min(12.5, levelHeight(n, 'house') + 1.5) : m2 > 215 ? 8.5 : 6;
}

/** The query of each area, cut at REACH: [{ name, box (metres on the ground), query, km2 }]. */
export function queries(center, areas = AREAS) {
  return areas.map(({ name, at: [x, z], r }) => {
    // The box round the part of the area within REACH, found on a 10 m grid.
    const box = [Infinity, Infinity, -Infinity, -Infinity]; let n = 0;
    for (let a = -r; a <= r; a += 10) for (let b = -r; b <= r; b += 10) {
      if (a * a + b * b > r * r || Math.hypot(x + a, z + b) > REACH) continue;
      const [u, v] = onGround(x + a, z + b);
      box[0] = Math.min(box[0], u); box[1] = Math.min(box[1], v); box[2] = Math.max(box[2], u); box[3] = Math.max(box[3], v); n++;
    }
    for (let i = 0; i < 4; i++) box[i] = Math.round(box[i]);
    configure({ lat: center.lat, lon: center.lon, box });
    const [, query] = buildingsJob();
    return { name, box, query, km2: n / 1e4 };
  });
}
/**
 * Overpass building elements as homes. `solid` are boxes of what stays on the map (shops, halls, the downtown map's own
 * buildings), `street(x, z)` the nearest carriageway, `named` the same for the streets of one name. The game lays its
 * streets wider than life: a home that would stand on the sidewalk or right behind it steps back, to a small yard where
 * there is room for one. One that still stands on it, or in something else, is left out.
 */
export function homes(elements, { areas, reach = REACH, solid, street, named = new Map(), wet = () => false, rings = [], index, boxOf }) {
  const out = { homes: [], garages: [], fits: [], left: { outside: 0, other: 0, shape: 0, standing: 0, neighbour: 0, road: 0, water: 0, site: 0 } };
  const things = [], seen = new Set();
  for (const e of elements) {
    if (seen.has(e.type + e.id)) continue;
    seen.add(e.type + e.id);
    for (const { outer } of elementPolygons(e)) {
      const ring = outer.slice(0, -1), m2 = area(ring), what = kind(e.tags || {}, m2);
      const u = ring.reduce((s, p) => s + p[0], 0) / ring.length, v = ring.reduce((s, p) => s + p[1], 0) / ring.length, [x, z] = onMap(u, v);
      for (const p of ring) { p[0] += x - u; p[1] += z - v; }
      if (!charted({ areas, reach }, x, z)) out.left.outside++;
      else if (!what) out.left.other++;
      else things.push({ ring, m2, what, tags: e.tags });
    }
  }
  things.sort((a, b) => (b.what === 'house') - (a.what === 'house') || b.m2 - a.m2); // the houses first, the large ones first
  for (const b of solid) index.add(b);
  for (const t of things) {
    const s = shape(t.ring, t.what === 'garage' ? { wings: 0 } : {}), [w, d] = s ? s.box.slice(2).map((n) => n * UNIT) : [0, 0];
    if (!s || s.fit < 0.7 || Math.min(w, d) < (t.what === 'garage' ? 2.6 : 4.4) || Math.max(w, d) > 31) { out.left.shape++; continue; }
    let box, b, why;
    for (const yard of YARDS) {
      box = stepBack(s, street, yard);
      if (!box) { why = 'road'; continue; }
      b = boxOf(metres(box));
      const ring = ringOf(box, s.wings);
      // Neighbours may share a wall and a garage may touch its house, but two things do not stand in one place.
      const hits = index.near({ ...b, w: b.w - 1, d: b.d - 1 }, 0);
      why = ring.some(([x, z]) => wet(x, z)) ? 'water'
        : rings.some((r) => !covers(r, b.x, b.z) && ring.some(([x, z]) => covers(r, x, z))) ? 'site'
          : hits.length ? (hits.some((o) => !o.home) ? 'standing' : 'neighbour') : '';
      if (!why) break;
    }
    if (why) { out.left[why]++; continue; }
    index.add(Object.assign(b, { home: true }));
    if (t.what === 'garage') out.garages.push(box);
    else { out.homes.push({ box, wings: s.wings, h: Math.round(tall(t.tags, t.m2) * 2), way: t.tags['addr:street'] }); out.fits.push(s.fit); }
  }
  out.fronts = fronts(out.homes, out.garages, { street, named });
  out.homes = out.homes.map((h) => { const { box, wings } = turnedTo(h, h.front); return { row: [...box, h.h], wings }; });
  // Neighbours in the file are neighbours on the ground: their numbers differ little, and gzip likes that.
  const near = (a, b) => key(a) - key(b), key = ([x, z]) => Math.floor(x / 240) * 1e6 + z;
  out.homes.sort((a, b) => near(a.row, b.row));
  out.garages.sort(near);
  return out;
}
/**
 * Which side of each home is its front: 0 +v, 1 +u, 2 -v, 3 -u. By its address: towards the street of that name, or, where
 * the game has no such street, towards the houses across it, which have the same street in their address and stand 18 to
 * 62 m off. Without an address, as the houses beside it, else away from its garage, else to the nearest street. Last,
 * a home that would show a street of the game its side, and no other street its front, is turned to it.
 */
function fronts(list, garages, { street, named }) {
  const sides = (h) => { const a = (h.box[4] * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return [[-s, c], [c, s], [s, -c], [-c, -s]]; };
  const towards = (h, x, z) => { const k = sides(h).map(([a, b]) => a * (x - h.x) + b * (z - h.z)); return k.indexOf(Math.max(...k)); };
  const grid = new Map(), cell = 65, key = (i, j) => i * 4096 + j;
  for (const h of list) { h.x = h.box[0] * UNIT; h.z = h.box[1] * UNIT; const k = key(Math.floor(h.x / cell), Math.floor(h.z / cell)); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(h); }
  const around = (h) => { const i = Math.floor(h.x / cell), j = Math.floor(h.z / cell), out = []; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) out.push(...(grid.get(key(i + a, j + b)) || [])); return out; };
  const by = { street: 0, across: 0, beside: 0, garage: 0, nearest: 0, turned: 0 };
  for (const h of list) {
    if (!h.way) continue;
    const s = named.get(h.way)?.(h.x, h.z);
    if (s && s.dist < 60) { h.front = towards(h, s.px, s.pz); by.street++; continue; }
    const votes = [0, 0, 0, 0], ways = sides(h);
    for (const o of around(h)) if (o !== h && o.way === h.way) ways.forEach(([a, b], f) => {
      const u = a * (o.x - h.x) + b * (o.z - h.z), v = Math.abs(a * (o.z - h.z) - b * (o.x - h.x));
      if (u > 0 && u < 27 && v < 9) { votes[f] -= 99; votes[(f + 2) % 4] -= 99; } // next door: that is along the street
      else if (u > 18 && u < 62 && v < 24) votes[f] += 1 - v / 30;
    });
    const top = Math.max(...votes);
    if (top > 0) { h.front = votes.indexOf(top); by.across++; }
  }
  for (const h of list) {
    if (h.front !== undefined) continue;
    const ways = sides(h), votes = [0, 0, 0, 0];
    for (const o of around(h)) {
      if (o.front === undefined || o.late || Math.hypot(o.x - h.x, o.z - h.z) > 34) continue;
      const [a, b] = sides(o)[o.front];
      ways.forEach(([c, d], f) => { if (a * c + b * d > 0.8) votes[f]++; });
    }
    const top = Math.max(...votes), n = street(h.x, h.z), g = garages.find((q) => Math.hypot(q[0] * UNIT - h.x, q[1] * UNIT - h.z) < 24);
    h.late = true; // so that a guess is not handed on along the row
    if (top > 0) { h.front = votes.indexOf(top); by.beside++; }
    else if (n && n.dist < 32) { h.front = towards(h, n.px, n.pz); by.nearest++; }
    else if (g) { h.front = (towards(h, g[0] * UNIT, g[1] * UNIT) + 2) % 4; by.garage++; }
    else { h.front = n ? towards(h, n.px, n.pz) : 0; by.nearest++; }
  }
  // A house beside a street of the game looks at it, whatever its address says, unless its front has a street as well:
  // that is a corner house, whose other side the game dresses (sites.js, m.flank).
  for (const h of list) {
    const n = street(h.x, h.z), side = n && towards(h, n.px, n.pz);
    if (!n || side === h.front || gap(h, side, n) > 14) continue;
    const [a, b] = sides(h)[h.front], out = h.box[h.front % 2 ? 2 : 3] * UNIT / 2 + 8, q = street(h.x + a * out, h.z + b * out);
    if (q && Math.abs(a * q.s.dz - b * q.s.dx) > 0.7 && a * (q.px - h.x) + b * (q.pz - h.z) > 0 && gap(h, h.front, q) < 22) continue;
    h.front = side; by.turned++;
  }
  return by;
}
/**
 * The gaps of a lot or more between the houses of a street, as gardens: [x, z, width, angle] of the hedge along the walk,
 * +v to the street. `index` holds all that stands there. Within the true scale only: beyond, the invented lots fill them.
 */
const STEP = 2, DEEP = 11, LOT = 11, SIDE = 2; // SIDE: metres to the house next door
export function gardens(roads, { areas, reach = REACH, street, index, wet = () => false, green = () => false, rings = [] }) {
  const out = [], taken = [];
  for (const way of roads) {
    if (!/^(residential|living_street|tertiary|unclassified|secondary)$/.test(way.c) || way.br || way.b || way.tn) continue;
    for (const s of [1, -1]) {
      let run = [];
      const close = () => {
        const long = run.length * STEP;
        if (long >= LOT) for (let i = 0, n = Math.ceil(long / 18); i < n; i++) {
          const [x, z, a] = run[Math.min(run.length - 1, Math.floor(((i + 0.5) / n) * run.length))], w = long / n - 1.6;
          if (taken.some((o) => Math.hypot(o[0] - x, o[1] - z) < (o[2] + w) / 2 + 0.5)) continue;
          taken.push([x, z, w]);
          out.push([x / UNIT, z / UNIT, w / UNIT, (a * 180) / Math.PI].map(Math.round));
        }
        run = [];
      };
      for (let i = 1; i < way.p.length; i++) {
        const [ax, az] = way.p[i - 1], [bx, bz] = way.p[i], l = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / l, dz = (bz - az) / l;
        const nx = -dz * s, nz = dx * s, turn = Math.atan2(nx, -nz); // n: from the street to the lot
        if (run.length && Math.abs(Math.sin(turn - run[run.length - 1][2])) > 0.12) close();
        for (let t = STEP / 2; t < l; t += STEP) {
          const x = ax + dx * t, z = az + dz * t, own = street(x, z), off = own ? own.s.hw + own.s.walk + 0.85 : 0, at = (o) => [x + nx * o, z + nz * o];
          const [hx, hz] = at(off), [mx, mz] = at(off + DEEP / 2), pts = [at(off), at(off + DEEP / 2), at(off + DEEP)];
          const free = own && own.dist < 1 && Math.hypot(...at(off + DEEP)) < Math.min(reach, 4240) && charted({ areas, reach }, mx, mz)
            && !index.near({ x: mx, z: mz, w: STEP, d: DEEP, ax: dx, az: dz }, SIDE).length
            && pts.every(([u, v]) => { const q = street(u, v); return q.dist > q.s.hw + q.s.walk + 0.6 && !wet(u, v) && !green(u, v) && !rings.some((r) => covers(r, u, v)); });
          if (free) run.push([hx, hz, turn]); else close();
        }
      }
      close();
    }
  }
  return out.sort((a, b) => Math.floor(a[0] / 960) - Math.floor(b[0] / 960) || a[1] - b[1]);
}
// Metres between a side of a home and the sidewalk of a street.
const gap = (h, side, { s, px, pz }) => Math.hypot(px - h.x, pz - h.z) - s.hw - s.walk - (h.box[side % 2 ? 2 : 3] * UNIT) / 2;

// Metres between the sidewalk and a house or garage: what it steps back for, and what it needs.
const YARDS = [2.4, 0.4];
function stepBack({ box, wings }, street, yard) {
  let at = box;
  for (let turn = 0; turn < 3; turn++) {
    let worst = 0, move;
    for (const [x, z] of ringOf(at, wings)) {
      const n = street(x, z), short = n ? n.s.hw + n.s.walk + yard - n.dist : 0;
      if (short > worst) { worst = short; move = n; }
    }
    if (!worst) return at;
    const x = at[0] * UNIT - move.px, z = at[1] * UNIT - move.pz, l = Math.hypot(x, z), go = worst / UNIT + 1;
    if (l < 3) return null;
    at = [Math.round(at[0] + (x / l) * go), Math.round(at[1] + (z / l) * go), ...at.slice(2)];
    if (Math.hypot(at[0] - box[0], at[1] - box[1]) * UNIT > 2.9 + yard) return null;
  }
  return null;
}

/** The houses of the downtown map by their place in it: [[building, x, z, w, d, angle, wings], ...] and their wings. */
export function downtown(city) {
  const core = [], wings = [], fits = [];
  city.buildings.forEach((b, i) => {
    if (!/^(house|detached|terrace|semidetached_house|bungalow)$/.test(b.t) || !b.p || b.hl?.length || b.mh > 0) return;
    const s = shape(b.p);
    if (!s || s.fit < 0.8 || area(b.p) > 480 || Math.min(s.box[2], s.box[3]) * UNIT < 4.4 || Math.max(s.box[2], s.box[3]) * UNIT > 31) return;
    core.push([i, ...s.box, s.wings.length]); wings.push(...s.wings); fits.push(s.fit);
  });
  return { core, wings, fits };
}

export async function bakeHomes(opts) {
  const o = (k) => opts[k] ?? SPEC[k].def, city = read(o('city')), metro = read(o('metro'));
  const jobs = queries(city.center), houses = downtown(city);
  const file = { v: 1, source: '© OpenStreetMap contributors, ODbL 1.0', areas: [], core: houses.core, homes: [], garages: [], gardens: [], wings: houses.wings };
  const size = (f) => gzipSync(JSON.stringify(packMap(f)), { level: 9 }).length;
  const mean = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0), own = size(file);
  console.log(`city.json: ${file.core.length} houses, ${file.wings.length} wings, outlines matched ${(100 * mean(houses.fits)).toFixed(1)} %, ${own} bytes gzipped`);
  if (o('plan')) {
    // Real lots of these streets are 15 m wide (docs/ATLANTA_METRO.md): the frontage of the ways a house can face, both sides.
    const each = own / file.core.length; let all = 0;
    for (const j of jobs) {
      const m = frontage(metro.roads.concat(city.roads), AREAS.find((a) => a.name === j.name)), n = Math.round((2 * m * 0.82) / 15);
      all += n;
      console.log(`\n${j.name}: ${j.km2.toFixed(2)} km2, x ${j.box[0]}..${j.box[2]}, z ${j.box[1]}..${j.box[3]}; ${(m / 1000).toFixed(1)} km of streets, about ${n} houses\n  POST ${j.query}`);
    }
    console.log(`\n${jobs.length} requests, about ${all} houses and as many other outlines: ${Math.round((all * 2 * 1.1) / 1000)} MB of answers, ${Math.round((all * each * 1.35) / 1024)} KB more in ${path.relative(ROOT, o('out'))}`);
    return { jobs, all };
  }
  let elements = null;
  if (o('input')) { configure({ ...city.center }); elements = o('input').split(',').flatMap((f) => JSON.parse(fs.readFileSync(f, 'utf8')).elements); }
  else if (o('fetch')) {
    configure({ ...city.center, cache: o('cache'), ua: 'offline-map-baker/1.0' });
    fs.mkdirSync(path.resolve(o('cache')), { recursive: true });
    elements = [];
    for (const j of jobs) {
      const answer = await overpass('homes_' + j.name.toLowerCase().replace(/\W+/g, '_'), j.query);
      if (!answer) throw new Error(`Overpass failed for ${j.name}`);
      elements.push(...answer.elements);
    }
  }
  if (elements) {
    const areas = jobs.map((j) => j.box), rings = o('sites').split(',').flatMap((f) => Object.values(read(f).landmarks)).flatMap((l) => (l.site ? [l.site.ring] : []));
    const site = { areas, rings, ...ground(city, metro) }, found = homes(elements, site), yards = gardens(city.roads.concat(metro.roads), site);
    console.log(`${yards.length} gardens in the gaps, ${Math.round(yards.reduce((n, r) => n + r[2] * UNIT, 0))} m`);
    Object.assign(file, { areas, gardens: yards, reach: REACH, homes: found.homes.map((h) => [...h.row, h.wings.length]), garages: found.garages, wings: file.wings.concat(found.homes.flatMap((h) => h.wings)) });
    console.log(`${elements.length} outlines: ${found.homes.length} houses matched ${(100 * mean(found.fits)).toFixed(1)} %, ${found.garages.length} garages; left out ${JSON.stringify(found.left)}; fronts by ${JSON.stringify(found.fronts)}`);
  }
  const bytes = gzipSync(JSON.stringify(packMap(file)), { level: 9 });
  fs.writeFileSync(o('out'), bytes);
  console.log(`${o('out')}: ${bytes.length} bytes`);
  return file;
}

function frontage(roads, { at, r }) {
  let m = 0;
  for (const way of roads) if (/^(residential|living_street|tertiary|unclassified|secondary)$/.test(way.c)) for (let i = 1; i < way.p.length; i++) {
    const [a, b] = [way.p[i - 1], way.p[i]], x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2;
    if (Math.hypot(x - at[0], z - at[1]) < r && Math.hypot(x, z) < REACH) m += Math.hypot(a[0] - b[0], a[1] - b[1]);
  }
  return m;
}

/** What the new homes must keep clear of, from both maps. */
export function ground(city, metro) {
  const house = metro.types.indexOf('house'), solid = [];
  // The mapped lots only: the game takes an invented one away where a real house stands (placeHomes).
  for (const row of metro.plots) if (row[6] !== house) solid.push(lotBox(row));
  for (const b of city.buildings.concat(metro.buildings || [])) if (b.p?.length > 2) {
    const [x0, z0] = b.p[0], s = Math.hypot(x0, z0) > 1200 && shape(b.p, { wings: 0, grain: Math.max(1, Math.ceil(Math.max(...b.p.map(([x, z]) => Math.hypot(x - x0, z - z0))) / 25)) });
    if (s) solid.push(lotBox(metres(s.box)));
  }
  const lakes = city.water.concat(metro.water || []).map((w) => w.p || w).filter((p) => p.length > 2).map((p) => { const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]); return { p, b: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] }; });
  const parks = city.parks.concat(metro.parks || [], city.parking || [], metro.parking || [], city.plazas || [], metro.plazas || []).map((w) => w.p || w).filter((p) => p.length > 2 && Array.isArray(p[0])).map((p) => { const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]); return { p, b: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] }; });
  const green = (x, z) => parks.some(({ p, b }) => x > b[0] && z > b[1] && x < b[2] && z < b[3] && covers(p, x, z));
  const wet = (x, z) => lakes.some(({ p, b }) => x > b[0] && z > b[1] && x < b[2] && z < b[3] && covers(p, x, z));
  const names = new Map(), named = new Map();
  for (const r of city.roads.concat(metro.roads)) if (r.n) names.set(r.n, (names.get(r.n) || []).concat(r));
  for (const [n, roads] of names) named.set(n, facedStreets(roads));
  return { solid, wet, green, named, street: facedStreets(city.roads.concat(metro.roads)), index: new LotIndex(), boxOf: lotBox };
}

runCli(import.meta.url, 'tools/atlanta-metro/homes.mjs', 'the real houses of the intown neighbourhoods into homes.json.gz', SPEC, bakeHomes);
