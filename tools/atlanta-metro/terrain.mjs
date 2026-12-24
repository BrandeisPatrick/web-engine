#!/usr/bin/env node
// Bake Atlanta's real elevation into the squeezed frame of the metro map (routes.py project()).
//
//   node tools/atlanta-metro/terrain.mjs --cache <tile dir> [--out samples/public/atlanta/map/terrain.bin.gz] [--shade relief.png]
//
// Source: the public AWS / Mapzen Terrarium tiles (USGS 3DEP in the US, bare earth), zoom 13, about 16 m a pixel here.
// Run it again whenever metro.json.gz changes its bounds or its freeways: both are read from the map.
//
// The map keeps true metres to 4,250 m from Five Points and squeezes everything past that to 38 % of its length. Taken
// as they are, the hills out there would stand 2.6 times as steep as the real ones, so:
//   - the height above and below DATUM is eased to OUTER of itself where the map is squeezed, which gives the streets
//     back about the grades they really have;
//   - the ground is smoothed more out there, where a real valley is only a few cells wide.
// Three things are filled in from the ground round them: the freeways of the true-scale part (their cuttings are already
// in the elevation, and world/Cutting.js digs its own from street level), Stone Mountain (metro/mountain.js models it)
// and the granite quarries (Bellwood's pit, now a reservoir, is 90 m deep in the survey).
// Last the ground is graded along the roads (grade.mjs): no street steeper than its class is, the freeways laid out evenly.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { unpackMap } from '../../src/world/MapPack.js';
import { fileURLToPath } from 'node:url';
import { decodePNG } from '../bake-terrain.mjs';
import { decodeTerrain, encodeTerrain } from '../../src/world/terrain-codec.js';
import { Terrain } from '../../src/world/Terrain.js';
import { gradeRoads } from './grade.mjs';
import { runCli } from '../cli.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url)), MAP = path.join(ROOT, 'samples/public/atlanta/map');
export const SPEC = {
  cache: { type: 'string', def: '.terrain-cache', help: 'folder for the downloaded elevation tiles' },
  out: { type: 'string', def: path.join(MAP, 'terrain.bin.gz'), help: 'output file' },
  metro: { type: 'string', def: path.join(MAP, 'metro.json.gz'), help: 'the metro map (bounds, freeways)' },
  city: { type: 'string', def: path.join(MAP, 'city.json'), help: 'the downtown map' },
  keep: { type: 'string', help: 'a terrain.bin.gz whose true-scale part stays as it is, to the decimetre: when the map only grew outside it' },
  shade: { type: 'string', help: 'also write a shaded relief picture (binary PPM)' },
};

const CENTER = { lat: 33.7606, lon: -84.3905 }, R = 6378137, DEG = Math.PI / 180, COS0 = Math.cos(CENTER.lat * DEG), ZOOM = 13;
const TRUE = 4250;                 // m from the centre at true scale (routes.py)
const DATUM = 300, OUTER = 0.45;   // m: heights are eased toward this level, to OUTER of the difference
const MARGIN = 2600;               // ground past the map's bounds (the view past its edge)
const FINE = 20, COARSE = 40;      // cells (m): the true-scale part, the metro
const SIGMA = [16, 62];            // smoothing (m, map frame): the true-scale part, the squeezed part
const ASIDE = 700;                 // m from a road
const MOUNTAIN = { x: 11391, z: -2622, r: 760 };
const PIT = { sigma: 260, deep: 30, grow: 130 }; // a quarry: this far (m) under the mean of the ground round it

const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
/** Distance from the centre on the map of a point r metres from it on the ground (routes.py project()). */
export const squeeze = (r) => { const d = r - TRUE; return d <= 0 ? r : TRUE + 0.38 * d + 0.62 * 480 * (1 - Math.exp(-d / 480)); };
/** The inverse of squeeze (Newton: it is smooth and climbs everywhere). */
export function stretch(q) {
  if (q <= TRUE) return q;
  let r = TRUE + (q - TRUE) / 0.6;
  for (let i = 0; i < 30; i++) { const d = r - TRUE, e = squeeze(r) - q; if (Math.abs(e) < 1e-7) break; r -= e / (0.38 + 0.62 * Math.exp(-Math.max(0, d) / 480)); }
  return r;
}

async function dem(cache, box) {
  fs.mkdirSync(cache, { recursive: true });
  const n = 2 ** ZOOM, tx = (lon) => (lon + 180) / 360 * n, ty = (lat) => (1 - Math.log(Math.tan(lat * DEG) + 1 / Math.cos(lat * DEG)) / Math.PI) / 2 * n;
  const lon = (x) => CENTER.lon + x / (DEG * R * COS0), lat = (z) => CENTER.lat - z / (DEG * R);
  const x0 = Math.floor(tx(lon(box.x0)) - 0.01), x1 = Math.floor(tx(lon(box.x1)) + 0.01), y0 = Math.floor(ty(lat(box.z0)) - 0.01), y1 = Math.floor(ty(lat(box.z1)) + 0.01);
  const W = (x1 - x0 + 1) * 256, H = (y1 - y0 + 1) * 256, h = new Float32Array(W * H), todo = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) todo.push([x, y]);
  console.log(`${todo.length} elevation tiles (zoom ${ZOOM})`);
  let got = 0;
  const work = async () => {
    for (let t; (t = todo.pop());) {
      const file = path.join(cache, `${ZOOM}_${t[0]}_${t[1]}.png`);
      let buf = fs.existsSync(file) ? fs.readFileSync(file) : null;
      for (let a = 0; a < 4 && !buf; a++) {
        const r = await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${ZOOM}/${t[0]}/${t[1]}.png`).catch(() => null);
        if (r && r.ok) { buf = Buffer.from(await r.arrayBuffer()); fs.writeFileSync(file, buf); got++; } else await new Promise((ok) => setTimeout(ok, 800 * (a + 1)));
      }
      if (!buf) throw new Error(`elevation tile ${t} unavailable`);
      const { rgb } = decodePNG(buf);
      for (let k = 0; k < 256; k++) for (let i = 0; i < 256; i++) {
        const q = (k * 256 + i) * 3;
        h[((t[1] - y0) * 256 + k) * W + (t[0] - x0) * 256 + i] = rgb[q] * 256 + rgb[q + 1] + rgb[q + 2] / 256 - 32768;
      }
    }
  };
  await Promise.all(Array.from({ length: 10 }, work));
  if (got) console.log(`${got} downloaded`);
  return (x, z) => { // a point on the ground (m from the centre) -> m above sea level, bilinear
    const px = (tx(lon(x)) - x0) * 256 - 0.5, py = (ty(lat(z)) - y0) * 256 - 0.5;
    const i = Math.max(0, Math.min(W - 2, Math.floor(px))), k = Math.max(0, Math.min(H - 2, Math.floor(py))), a = px - i, b = py - k, q = k * W + i;
    return (h[q] * (1 - a) + h[q + 1] * a) * (1 - b) + (h[q + W] * (1 - a) + h[q + W + 1] * a) * b;
  };
}

/** The masked cells filled with the smoothest surface that meets the ground round them (Laplace, over-relaxed). */
function fill(g, mask) {
  const { nx, nz, h } = g, list = [];
  for (let k = 1; k < nz - 1; k++) for (let i = 1; i < nx - 1; i++) if (mask[k * nx + i]) list.push(k * nx + i);
  // start from the nearest unmasked ground to the left / right so that wide gaps settle quickly
  for (const q of list) { let a = q, b = q; while (mask[a] && a % nx) a--; while (mask[b] && b % nx < nx - 1) b++; h[q] = (h[a] * (b - q) + h[b] * (q - a)) / Math.max(1, b - a); }
  let last = 0;
  for (let it = 0; it < 900; it++) {
    last = 0;
    for (const q of list) { const e = (h[q - 1] + h[q + 1] + h[q - nx] + h[q + nx]) / 4 - h[q]; h[q] += 1.86 * e; if (Math.abs(e) > last) last = Math.abs(e); }
    if (last < 0.004) break;
  }
  return { cells: list.length, last };
}

/** Mark every pit much deeper than Atlanta's creeks run, and its rim. */
function pits(g, mask) {
  const mean = { ...g, h: g.h };
  soften(mean, () => PIT.sigma);
  let n = 0;
  for (let k = 0; k < g.nz; k++) for (let i = 0; i < g.nx; i++) {
    const q = k * g.nx + i;
    if (g.h[q] < mean.h[q] - PIT.deep) { stamp(g, mask, g.x0 + i * g.cell, g.z0 + k * g.cell, PIT.grow); n++; }
  }
  return n;
}

/** Gaussian smoothing with a width per cell: a stack of box-like passes blended by the wanted width. */
export function soften(g, sigmaAt) {
  const { nx, nz, cell } = g, want = new Float32Array(nx * nz); // each [1 2 1]/4 pass adds sigma^2 = 1/2
  let a = g.h, t = new Float32Array(a.length), n = 0;
  const out = new Float32Array(a);
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { const s = sigmaAt(g.x0 + i * cell, g.z0 + k * cell) / cell; want[k * nx + i] = s * s * 2; n = Math.max(n, Math.ceil(s * s * 2)); }
  for (let p = 1; p <= n; p++) {
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { const q = k * nx + i; t[q] = (a[i ? q - 1 : q] + 2 * a[q] + a[i < nx - 1 ? q + 1 : q]) / 4; }
    const b = new Float32Array(a.length);
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { const q = k * nx + i; b[q] = (t[k ? q - nx : q] + 2 * t[q] + t[k < nz - 1 ? q + nx : q]) / 4; }
    for (let q = 0; q < b.length; q++) { if (want[q] >= p) out[q] = b[q]; else if (want[q] > p - 1) out[q] = a[q] + (b[q] - a[q]) * (want[q] - p + 1); }
    a = b;
  }
  g.h = out;
}

function stamp(g, mask, x, z, r) {
  const { nx, nz, cell } = g;
  for (let k = Math.max(0, Math.ceil((z - r - g.z0) / cell)); k <= Math.min(nz - 1, Math.floor((z + r - g.z0) / cell)); k++) {
    for (let i = Math.max(0, Math.ceil((x - r - g.x0) / cell)); i <= Math.min(nx - 1, Math.floor((x + r - g.x0) / cell)); i++) {
      if (Math.hypot(g.x0 + i * cell - x, g.z0 + k * cell - z) <= r) mask[k * nx + i] = 1;
    }
  }
}

export async function bakeAtlantaTerrain(o) {
  const read = (f) => unpackMap(JSON.parse(/\.gz$/.test(f) ? zlib.gunzipSync(fs.readFileSync(f)) : fs.readFileSync(f)));
  const metro = read(o.metro), city = read(o.city), b = metro.bounds;
  const snap = (v, c, up) => (up ? Math.ceil(v / c) : Math.floor(v / c)) * c;
  const grid = (x0, z0, x1, z1, cell) => { const g = { x0: snap(x0, cell), z0: snap(z0, cell), cell }; g.nx = Math.round((snap(x1, cell, 1) - g.x0) / cell) + 1; g.nz = Math.round((snap(z1, cell, 1) - g.z0) / cell) + 1; g.h = new Float32Array(g.nx * g.nz); return g; };
  const outer = grid(b.minX - MARGIN, b.minZ - MARGIN, b.maxX + MARGIN, b.maxZ + MARGIN, COARSE);
  const T = TRUE + 260, fine = grid(Math.max(-T, b.minX - 700), Math.max(-T, b.minZ - 700), Math.min(T, b.maxX + 700), Math.min(T, b.maxZ + 700), FINE);
  const far = (g) => Math.max(...[[g.x0, g.z0], [g.x0 + g.nx * g.cell, g.z0], [g.x0, g.z0 + g.nz * g.cell], [g.x0 + g.nx * g.cell, g.z0 + g.nz * g.cell]].map(([x, z]) => stretch(Math.hypot(x, z)) / Math.hypot(x, z)));
  const s = far(outer), at = await dem(o.cache, { x0: outer.x0 * s, z0: outer.z0 * s, x1: (outer.x0 + outer.nx * COARSE) * s, z1: (outer.z0 + outer.nz * COARSE) * s });
  const freeways = city.roads.concat(metro.roads).filter((r) => /^motorway/.test(r.c) || r.c === 'trunk_link' || (r.c === 'trunk' && r.o && r.ex));
  for (const g of [fine, outer]) {
    for (let k = 0; k < g.nz; k++) for (let i = 0; i < g.nx; i++) {
      const x = g.x0 + i * g.cell, z = g.z0 + k * g.cell, r = Math.hypot(x, z), q = r > 1 ? stretch(r) / r : 1;
      g.h[k * g.nx + i] = at(x * q, z * q);
    }
    const mask = new Uint8Array(g.nx * g.nz);
    for (const r of freeways) for (let i = 1; i < r.p.length; i++) {
      const [ax, az] = r.p[i - 1], [bx, bz] = r.p[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 10));
      for (let j = 0; j <= n; j++) {
        const x = ax + (bx - ax) * j / n, z = az + (bz - az) * j / n, d = Math.hypot(x, z);
        if (d < TRUE + 500) stamp(g, mask, x, z, (r.l || 2) * 1.85 + 34);
      }
    }
    stamp(g, mask, MOUNTAIN.x, MOUNTAIN.z, MOUNTAIN.r);
    const deep = pits(g, mask);
    if (deep) console.log(`${deep} cells in quarries`);
    const f = fill(g, mask);
    console.log(`${g.cell} m grid ${g.nx} x ${g.nz}: ${f.cells} cells filled in (last change ${f.last.toFixed(4)} m)`);
    soften(g, (x, z) => SIGMA[0] + (SIGMA[1] - SIGMA[0]) * smooth((Math.hypot(x, z) - TRUE + 350) / 1500));
    for (let k = 0; k < g.nz; k++) for (let i = 0; i < g.nx; i++) {
      const t = smooth((Math.hypot(g.x0 + i * g.cell, g.z0 + k * g.cell) - TRUE + 250) / 2300), q = k * g.nx + i;
      g.h[q] = DATUM + (g.h[q] - DATUM) * (1 + (OUTER - 1) * t);
    }
  }
  const ground = new Terrain();
  ground.fine = fine; ground.outer = outer; ground.smooth = ground.ready = true; // (sampled as the game samples it)
  for (const g of [fine, outer]) { g.x1 = g.x0 + (g.nx - 1) * g.cell; g.z1 = g.z0 + (g.nz - 1) * g.cell; }
  // (a street's bridge over the railway's valley stands clear of the ground, which stays as it is under it)
  const rails = city.rail.concat(metro.rail || []).filter((r) => r.p && !r.b && !r.e), hits = (p, q, u, v) => {
    const rx = q[0] - p[0], rz = q[1] - p[1], sx = v[0] - u[0], sz = v[1] - u[1], d = rx * sz - rz * sx;
    if (Math.abs(d) < 1e-9) return null;
    const t = ((u[0] - p[0]) * sz - (u[1] - p[1]) * sx) / d, w = ((u[0] - p[0]) * rz - (u[1] - p[1]) * rx) / d;
    return t >= 0 && t <= 1 && w >= 0 && w <= 1 ? ground.rawHeightAt(p[0] + rx * t, p[1] + rz * t) : null;
  };
  const crosses = (r) => {
    const low = (ground.rawHeightAt(...r.p[0]) + ground.rawHeightAt(...r.p[r.p.length - 1])) / 2 - 2;
    return rails.some((t) => r.p.some((p, i) => i && t.p.some((q, j) => { const y = j ? hits(r.p[i - 1], p, t.p[j - 1], q) : null; return y !== null && y < low; })));
  };
  const graded = gradeRoads(city.roads.concat(metro.roads).filter((r) => !(r.b && !/^motorway/.test(r.c) && crosses(r))), [fine, outer], (x, z) => ground.rawHeightAt(x, z));
  console.log(`graded along ${graded.nodes} road points: pieces too steep ${graded.over.join(' -> ')}; the ground moved ${graded.moved[0].toFixed(2)} m on average, ${graded.moved[1].toFixed(1)} m at most`);
  let low = Infinity;
  for (const g of [fine, outer]) for (const v of g.h) if (v < low) low = v;
  const base = Math.floor(low) - 1;
  for (const g of [fine, outer]) g.h = Int16Array.from(g.h, (v) => Math.round((v - base) * 10));
  if (o.keep) {
    const was = decodeTerrain(zlib.gunzipSync(fs.readFileSync(o.keep))), up = 10 * (was.info.base - base);
    if (was.fine.nx !== fine.nx || was.fine.nz !== fine.nz || was.fine.x0 !== fine.x0 || was.fine.z0 !== fine.z0) throw new Error(`${o.keep}: another true-scale grid`);
    fine.h = Int16Array.from(was.fine.h, (v) => v + up);
  }
  // (the coarse grid under the fine one is never read past the band where the two blend, 150 m and a spline's reach in
  // from its edge: flat there, it packs to nothing)
  const deep = 150 + 2.5 * COARSE;
  for (let k = 0; k < outer.nz; k++) for (let i = 1; i < outer.nx; i++) {
    const x = outer.x0 + i * COARSE, z = outer.z0 + k * COARSE;
    if (x > fine.x0 + deep && x < fine.x1 - deep && z > fine.z0 + deep && z < fine.z1 - deep) outer.h[k * outer.nx + i] = outer.h[k * outer.nx + i - 1];
  }
  // Farther than ASIDE from every road the ground is only a view: half metres there, a fifth less to download.
  const near = new Uint8Array(outer.nx * outer.nz);
  for (const r of city.roads.concat(metro.roads)) r.p.forEach((p, i) => { const q = r.p[i - 1] || p, n = Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1]) / 200) || 1; for (let j = 1; j <= n; j++) stamp(outer, near, q[0] + (p[0] - q[0]) * j / n, q[1] + (p[1] - q[1]) * j / n, ASIDE); });
  outer.h.forEach((v, q) => { if (!near[q]) outer.h[q] = Math.round(v / 5) * 5; });
  const info = { source: 'USGS 3DEP by way of the AWS Terrain Tiles (Terrarium)', base, frame: 'the map bake frame, squeezed past 4250 m' };
  const bytes = zlib.gzipSync(encodeTerrain({ fine, outer, info, smooth: true }), { level: 9 });
  fs.writeFileSync(o.out, bytes);
  let top = 0; for (const v of outer.h) if (v > top) top = v;
  console.log(`y 0 is ${base} m above sea level; the ground runs from ${((low - base)).toFixed(1)} to ${(top / 10).toFixed(1)} m`);
  for (const [g, r0, r1] of [[fine, 0, 4000], [outer, 4500, 8000], [outer, 8000, 1e9]]) {
    const v = [];
    for (let k = 1; k < g.nz - 1; k++) for (let i = 1; i < g.nx - 1; i++) {
      const x = g.x0 + i * g.cell, z = g.z0 + k * g.cell, r = Math.hypot(x, z), q = k * g.nx + i;
      if (r >= r0 && r < r1 && x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ) v.push(Math.hypot(g.h[q + 1] - g.h[q - 1], g.h[q + g.nx] - g.h[q - g.nx]) / 20 / g.cell * 100);
    }
    v.sort((p, q) => p - q);
    console.log(`slope ${r0}-${r1 > 1e6 ? 'edge' : r1} m out: median ${v[v.length >> 1].toFixed(1)} %, p90 ${v[Math.floor(v.length * 0.9)].toFixed(1)} %, p99 ${v[Math.floor(v.length * 0.99)].toFixed(1)} %`);
  }
  console.log(`${path.relative(process.cwd(), o.out)}: ${(bytes.length / 1024).toFixed(0)} KB`);
  if (o.shade) {
    const g = outer, px = Buffer.alloc(g.nx * g.nz * 3);
    for (let k = 1; k < g.nz - 1; k++) for (let i = 1; i < g.nx - 1; i++) {
      const q = k * g.nx + i, l = 0.62 - ((g.h[q + 1] - g.h[q - 1]) + (g.h[q + g.nx] - g.h[q - g.nx])) / 20 / g.cell * 3.4, t = g.h[q] / top;
      px[q * 3] = Math.max(0, Math.min(255, 255 * l * (0.45 + 0.6 * t))); px[q * 3 + 1] = Math.max(0, Math.min(255, 255 * l * (0.7 + 0.2 * t))); px[q * 3 + 2] = Math.max(0, Math.min(255, 255 * l * (0.5 + 0.2 * t)));
    }
    fs.writeFileSync(o.shade, Buffer.concat([Buffer.from(`P6\n${g.nx} ${g.nz}\n255\n`), px]));
  }
  return { fine, outer, info };
}

runCli(import.meta.url, 'tools/atlanta-metro/terrain.mjs', "bake Atlanta's real elevation into the metro map's frame", SPEC, bakeAtlantaTerrain);
