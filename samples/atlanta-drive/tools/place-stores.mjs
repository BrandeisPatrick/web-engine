// Place filling stations, coffee drive-throughs, burger stands, pharmacies,
// grocery strips and discount stores of the Atlanta map where OpenStreetMap has
// one, on the nearest main road with room for the whole site.
//
//   node samples/atlanta-drive/tools/place-stores.mjs [--pois=tools/atlanta-metro/pois.json]
//        [--import=<file>] [--dry] [--explain]
//
// Reads map/metro.json.gz and map/city.json as they are now and writes
// map/sites.json, so run it again after either map changes. --import takes a
// fresh extract ([{ kind, game: [x, z], size, dt }], game in the map's frame) and
// packs it into pois.json first.
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { unpackMap } from '@vibe/engine/world';
import { roadStyle } from '@vibe/engine/world';
import { addCorridors } from '../metro/index.js';
import { wayfinding } from '../metro/places.js';
import { onBlock } from '../metro/districts.js';
import { insidePark } from '../metro/mountain.js';
import { parkProfile } from '../metro/park-road.js';
import { placeStore } from '../metro/stores.js';
import { BoxIndex, boxOf, overlap } from '../metro/architecture/lots.js';
import { LAYOUTS } from '../../shared/street/stores/layouts.js';

const root = new URL('../../../', import.meta.url), at = file => new URL(file, root);
const opt = Object.fromEntries(process.argv.slice(2).map(a => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? true]));
const store = opt.pois ? opt.pois : at('tools/atlanta-metro/pois.json');
if (opt.import) {
  const rows = JSON.parse(readFileSync(opt.import, 'utf8')).map(({ kind, game: [x, z], dt }) => [kind, Math.round(x), Math.round(z), dt ? 1 : 0]);
  rows.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1] || a[2] - b[2]));
  writeFileSync(store, '[\n' + rows.map(r => JSON.stringify(r)).join(',\n') + '\n]\n');
}

// What stands for what. apart: metres between two of a kind (and of a brand).
// reach: how far along or away from its true place a site may move.
const KINDS = [
  { id: 'bigbox', from: ['bigbox-red'], plans: ['bigbox', 'bigbox-compact'], brands: ['merriday'], reach: 420, apart: 1100 },
  { id: 'bigbox', from: ['bigbox-department_store', 'bigbox-wholesale'], plans: ['bigbox', 'bigbox-compact'], brands: ['merriday'], reach: 260, apart: 2600 },
  { id: 'grocery', from: ['bigbox-supermarket'], plans: ['grocery'], brands: ['sweetgum'], reach: 220, apart: 1100 },
  { id: 'coffee', from: ['coffee-chain'], plans: ['coffee'], brands: ['pinekettle'], reach: 200, apart: 700 },
  { id: 'pharmacy', from: ['pharmacy'], plans: ['pharmacy'], brands: ['sagebrook'], reach: 160, apart: 1000 },
  { id: 'fuel', from: ['fuel'], plans: ['fuel-6', 'fuel-4'], brands: ['lodestar', 'amberway', 'trailhead'], reach: 90, apart: 260, brand: 900 },
  { id: 'burger', from: ['drive-through'], plans: ['burger'], brands: ['smashline'], reach: 120, apart: 1000 },
];
// Beside the modelled shopping streets (tools/blender/landmarks/atlanta_streets.py) the small plan, so that the real
// buildings next door keep their ground. These rows stand as they are, before anything is searched for.
const FIXED = [
  ['fuel', ['fuel-4', 'lodestar', 3350.81, -2453.07, -79.64, 3.1, 3.1]], // Virginia-Highland
  ['fuel', ['fuel-4', 'amberway', 3810.39, -433.84, 89.76, 3.8, 3.8]], // Little Five Points
];
const MAIN = /^(trunk|primary|secondary|tertiary)$/;

const delta = unpackMap(JSON.parse(gunzipSync(readFileSync(at('samples/public/atlanta/map/metro.json.gz')))));
const city = JSON.parse(readFileSync(at('samples/public/atlanta/map/city.json')));
const places = wayfinding(delta, true), lots = {};
for (const list of ['plots', 'infill', 'edgeLots']) lots[list] = delta[list] || [];
const types = delta.types, starts = [...city.starts, ...delta.starts];
const map = addCorridors(city, delta, places);

// ---- what is in the way, filed in cells
const cell = 64;
class Grid {
  constructor() { this.cells = new Map(); }
  add(item, xs, zs, pad = 0) {
    for (let i = Math.floor((Math.min(...xs) - pad) / cell); i <= Math.floor((Math.max(...xs) + pad) / cell); i++)
      for (let j = Math.floor((Math.min(...zs) - pad) / cell); j <= Math.floor((Math.max(...zs) + pad) / cell); j++) {
        const k = i * 65536 + j, list = this.cells.get(k);
        if (list) list.push(item); else this.cells.set(k, [item]);
      }
  }
  near(x, z, r) {
    const out = new Set();
    for (let i = Math.floor((x - r) / cell); i <= Math.floor((x + r) / cell); i++)
      for (let j = Math.floor((z - r) / cell); j <= Math.floor((z + r) / cell); j++) for (const it of this.cells.get(i * 65536 + j) || []) out.add(it);
    return out;
  }
}
const segments = new Grid(), solids = new Grid(), soft = new BoxIndex(), main = [];
for (const [id, raw] of map.roads.entries()) {
  const r = parkProfile(raw), st = roadStyle(r), edge = st.hw + (st.sidewalk || 0);
  for (let i = 1; i < r.p.length; i++) {
    const [a, b] = [r.p[i - 1], r.p[i]], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.2) continue;
    // Express lanes and their ramps have a shoulder, a verge and often a wall.
    const s = { id, a, b, len, hw: st.hw, edge: edge + (/^motorway/.test(r.c) ? 9 : st.minor ? 0.4 : 0), walk: st.sidewalk || 0, road: r };
    segments.add(s, [a[0], b[0]], [a[1], b[1]], s.edge);
    if (MAIN.test(r.c) && !r.b && !r.filler && !(r.ly > 0)) main.push(s);
  }
}
const area = p => solids.add(p, p.map(q => q[0]), p.map(q => q[1]));
for (const list of [map.water, map.parks, map.plazas, map.parking]) for (const o of list || []) if ((o.p || o).length > 2) area(o.p || o);
for (const b of map.buildings) if (!b.metroPlot) area(b.p);
// (the ground of a landmark the map has no building for, or only a part of: the great warehouse's front was free ground)
for (const L of Object.values(JSON.parse(readFileSync(at('samples/public/atlanta/landmarks/landmarks.json'))).landmarks)) if (L.site) area(L.site.ring);
for (const line of map.rail || []) for (let i = 1; i < line.p.length; i++) {
  const [a, b] = [line.p[i - 1], line.p[i]], s = { a, b, edge: 5, id: -1 };
  segments.add(s, [a[0], b[0]], [a[1], b[1]], 5);
}
// Generic lots may go, except tall or civic ones.
for (const list of Object.keys(lots)) for (const row of lots[list]) {
  const b = soft.add(boxOf(row)), kind = types[row[6]];
  b.fixed = row[5] > 17 || kind === 'university';
  b.cost = kind === 'house' ? 6 : kind === 'retail' || kind === 'parking' ? 4 : 12;
}

// ---- geometry in the site's own frame, against the rectangle x0..x1, z0..z1
function reaches(a, b, [x0, x1, z0, z1], pad) {
  // Clip the segment to the padded rectangle.
  let t0 = 0, t1 = 1;
  const dx = b[0] - a[0], dz = b[1] - a[1];
  for (const [p, q] of [[-dx, a[0] - x0 + pad], [dx, x1 + pad - a[0]], [-dz, a[1] - z0 + pad], [dz, z1 + pad - a[1]]]) {
    if (Math.abs(p) < 1e-9) { if (q < 0) return false; continue; }
    const t = q / p;
    if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
    if (t0 > t1) return false;
  }
  return true;
}
function covers(ring, x, z) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++)
    if (ring[i][1] > z !== ring[j][1] > z && x < (ring[j][0] - ring[i][0]) * (z - ring[i][1]) / (ring[j][1] - ring[i][1]) + ring[i][0]) inside = !inside;
  return inside;
}

function tryPlace(plan, brand, seg, t, side) {
  const { a, b, len, hw, walk } = seg, dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len;
  const nx = -dz * side, nz = dx * side, off = hw + walk + 0.4; // away from the road
  const yaw = Math.atan2(-nx, -nz) * 180 / Math.PI;
  const row = [plan, brand, +(a[0] + dx * t + nx * off).toFixed(2), +(a[1] + dz * t + nz * off).toFixed(2), +yaw.toFixed(2)];
  const s = placeStore(row), { L, F } = s, w = L.w / 2, b0 = map.bounds;
  if (s.ring.some(([x, z]) => x < b0.minX + 60 || x > b0.maxX - 60 || z < b0.minZ + 60 || z > b0.maxZ - 60)) return null;
  for (let u = -w; u <= w + 0.1; u += L.w / 6) for (let v = 0; v >= -L.d - 0.1; v -= L.d / 6) {
    const [x, z] = F.at(u, v), r = 9;
    if (places.occupies(x, z, r) || places.inSightline(x, z) || onBlock(x, z, r) || insidePark(x, z)) return null;
  }
  const local = new Map(), rect = [-w - 1, w + 1, -L.d - 1, 0], front = [-w, w, 0, hw + walk];
  const toLocal = p => { if (!local.has(p)) local.set(p, F.local(...p)); return local.get(p); };
  const mine = [];
  for (const q of segments.near(s.x, s.z, s.r + 30)) {
    const p0 = toLocal(q.a), p1 = toLocal(q.b);
    if (reaches(p0, p1, rect, q.edge)) return null;
    if (q.id === seg.id) mine.push([p0, p1]);
    // Nothing else may cross the walk in front, a side street least of all.
    else if (q.id >= 0 && reaches(p0, p1, front, q.road && /^(footway|path|steps|cycleway|pedestrian)$/.test(q.road.c) ? 0 : q.hw + 2)) return null;
  }
  for (const ring of solids.near(s.x, s.z, s.r + 4)) {
    const q = ring.map(toLocal);
    if (covers(q, 0, -L.d / 2) || q.some((p, i) => reaches(p, q[(i + 1) % q.length], rect, 0))) return null;
  }
  // Both driveways, and the corners, have to meet the same road at the same place.
  const distance = u => {
    let best = Infinity;
    for (const [p, q] of mine) if ((p[0] - u) * (q[0] - u) <= 0 && p[0] !== q[0]) best = Math.min(best, p[1] + (q[1] - p[1]) * (u - p[0]) / (q[0] - p[0]));
    return best - hw;
  };
  const drives = L.drives.map(([x]) => +distance(x).toFixed(2));
  if (![...drives, distance(-w + 1), distance(w - 1), distance(0)].every(d => d > walk - 0.1 && d < walk + 3.4)) return null;
  const under = soft.near(s.box, 1.2);
  if (under.some(o => o.fixed)) return null;
  if (starts.some(({ p }) => { const [u, v] = F.local(...p); return Math.abs(u) < w + 4 && v > -L.d - 4 && v < 2; })) return null;
  return { row: [...row, ...drives], s, cost: under.reduce((n, o) => n + o.cost, 0) };
}

// ---- one place at a time, the rarest kinds first
const pois = JSON.parse(readFileSync(store, 'utf8')), placed = [], tally = {};
for (const [kind, row] of FIXED) placed.push({ kind, brand: row[1], row, s: placeStore(row), far: 0 });
const spread = n => { const h = Math.sin(n * 127.1) * 43758.5453; return h - Math.floor(h); };
for (const kind of KINDS) for (const from of kind.from) {
  const list = pois.filter(p => p[0] === from).map(([, x, z, dt]) => {
    const near = [];
    for (const s of main) {
      const dx = (s.b[0] - s.a[0]) / s.len, dz = (s.b[1] - s.a[1]) / s.len, t = Math.max(0, Math.min(s.len, (x - s.a[0]) * dx + (z - s.a[1]) * dz));
      const px = s.a[0] + dx * t - x, pz = s.a[1] + dz * t - z, d = Math.hypot(px, pz);
      if (d < kind.reach) near.push([d, s, t]);
    }
    return { x, z, dt, near: near.sort((a, b) => a[0] - b[0]) };
  }).filter(p => p.near.length).sort((a, b) => b.dt - a.dt || a.near[0][0] - b.near[0][0] || a.x - b.x);
  const count = tally[from] = { real: pois.filter(p => p[0] === from).length, near: list.length, placed: 0 };
  for (const poi of list) {
    if (placed.some(q => q.kind === kind.id && Math.hypot(q.s.x - poi.x, q.s.z - poi.z) < kind.apart)) continue;
    // The brand with the most distance to its nearest other station.
    const brand = kind.brands.map((b, i) => [Math.min(4000, ...placed.filter(q => q.brand === b).map(q => Math.hypot(q.s.x - poi.x, q.s.z - poi.z))) + 400 * spread(poi.x + i * 31 + poi.z), b]).sort((a, b) => b[0] - a[0])[0][1];
    let best = null;
    for (const [i, plan] of kind.plans.entries()) {
      for (const [d, seg] of poi.near) {
        const dx = (seg.b[0] - seg.a[0]) / seg.len, dz = (seg.b[1] - seg.a[1]) / seg.len;
        for (let t = 3; t < seg.len - 2; t += 7) for (const side of [-1, 1]) {
          const x = seg.a[0] + dx * t - dz * side * 24, z = seg.a[1] + dz * t + dx * side * 24;
          const far = Math.hypot(x - poi.x, z - poi.z);
          if (far > kind.reach || (best && far >= best.score)) continue;
          const c = tryPlace(plan, brand, seg, t, side);
          if (!c || far + c.cost >= (best?.score ?? Infinity)) continue;
          if (placed.some(q => overlap(q.s.box, c.s.box, 6) || (q.kind === kind.id && Math.hypot(q.s.x - c.s.x, q.s.z - c.s.z) < kind.apart))) continue;
          best = { ...c, score: far + c.cost, far };
        }
      }
      if (best) break; // the large plan first, the small one only where it does not fit
    }
    if (!best) continue;
    placed.push({ kind: kind.id, brand, ...best });
    count.placed++;
  }
}

placed.sort((a, b) => a.row[2] - b.row[2] || a.row[3] - b.row[3]);
for (const [k, v] of Object.entries(tally)) console.log(k.padEnd(26), v.real, 'mapped', v.near, 'near a main road', v.placed, 'placed');
const plans = {};
for (const p of placed) { const k = p.row[0] + ' ' + p.brand; plans[k] = (plans[k] || 0) + 1; }
console.log(placed.length, 'sites', JSON.stringify(plans));
if (opt.explain) for (const p of placed) console.log(p.row.join(' '), 'moved', Math.round(p.far));
if (!opt.dry) {
  const about = 'Roadside stores of the Atlanta map: plan, brand, x, z (metres, back edge of the walk), yaw (degrees), then the distance from there to the road at each driveway. Written by samples/atlanta-drive/tools/place-stores.mjs from OpenStreetMap places.';
  writeFileSync(at('samples/public/atlanta/map/sites.json'), JSON.stringify({ about }).slice(0, -1) + ',"sites":[\n' + placed.map(p => JSON.stringify(p.row)).join(',\n') + '\n]}\n');
}
