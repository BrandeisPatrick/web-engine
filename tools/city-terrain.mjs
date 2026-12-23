#!/usr/bin/env node
// Bake a city's real elevation into the ground its page stands on (samples/public/<city>/map/terrain.bin.gz):
//
//   node tools/city-terrain.mjs --city nyc [--cache .terrain-cache] [--out file]
//
// For a map in true metres by the sea (New York; Atlanta's squeezed metro has its own: tools/atlanta-metro/terrain.mjs).
// The heights are the public survey's (bake-terrain.mjs: USGS 3DEP by way of the AWS Terrain Tiles, bare earth), in metres
// above sea level, y 0. The survey is smoothed (SIGMA: what is left of the buildings and cuttings it was cleaned of) and
// graded along the map's roads (atlanta-metro/grade.mjs: no street steeper than its class is). Prints what the streets
// climb. The city turns it on with `terrain: { paged: true }, terrainUrl` in its `world` settings (samples/nyc-night/main.js).
//
// Tried and left flat: Miami Beach (its streets lie 0.5 to 2.2 m above the sea) and Chicago (6.7 m over the map, 0.2 % at
// the median; the survey shows the lower of its two street levels along the river, and on hilly ground RoadNetwork does not
// yet build Wabash Plaza's stacked decks and the Eisenhower's end within the bridge rules).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { bakeTerrain } from './bake-terrain.mjs';
import { soften } from './atlanta-metro/terrain.mjs';
import { gradeRoads, GRADE } from './atlanta-metro/grade.mjs';
import { encodeTerrain } from '../src/world/terrain-codec.js';
import { Terrain } from '../src/world/Terrain.js';
import { runCli } from './cli.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
export const SPEC = {
  city: { type: 'string', help: 'the city: samples/public/<city>/map/city.json' },
  cache: { type: 'string', def: '.terrain-cache', help: 'folder for the downloaded elevation tiles' },
  out: { type: 'string', help: 'output file (default: terrain.bin.gz beside the map)' },
};
const FINE = 20, COARSE = 40;      // cells (m): the map and MARGIN round it, the land to the horizon
const MARGIN = 700;                // (the two grids blend over the last 150 m of the fine one)
const SIGMA = 16;                  // smoothing (m)

export async function bakeCityTerrain({ city, cache = SPEC.cache.def, out }) {
  const folder = path.join(ROOT, 'samples/public', city || '', 'map'), file = path.join(folder, 'city.json');
  if (!city || !fs.existsSync(file)) throw new Error(`no map at ${file}: --city names a folder of samples/public/`);
  const map = JSON.parse(fs.readFileSync(file, 'utf8')), b = map.bounds, target = out || path.join(folder, 'terrain.bin.gz');
  const down = (v) => Math.floor(v / FINE) * FINE, up = (v) => Math.ceil(v / FINE) * FINE;
  const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'terrain-')), 'terrain.json');
  await bakeTerrain({ city: file, out: tmp, cache: path.join(cache, city), fine: [down(b.minX - MARGIN), down(b.minZ - MARGIN), up(b.maxX + MARGIN), up(b.maxZ + MARGIN)], fineCell: FINE, fineZoom: 14, outerCell: COARSE, bayMin: 0 });
  const raw = JSON.parse(fs.readFileSync(tmp, 'utf8'));
  fs.rmSync(path.dirname(tmp), { recursive: true });
  const grid = (g) => ({ x0: g.origin[0], z0: g.origin[1], x1: g.origin[0] + (g.nx - 1) * g.cell, z1: g.origin[1] + (g.nz - 1) * g.cell, cell: g.cell, nx: g.nx, nz: g.nz, h: Float32Array.from(g.h, (v) => v / 10) });
  const fine = grid(raw), outer = grid(raw.outer);
  for (const g of [fine, outer]) soften(g, () => SIGMA);
  const ground = new Terrain();
  ground.fine = fine; ground.outer = outer; ground.smooth = ground.ready = true; // (sampled as the game samples it)
  const at = (x, z) => ground.rawHeightAt(x, z), graded = gradeRoads(map.roads.filter((r) => !r.b), [fine, outer], at);
  console.log(`graded along ${graded.nodes} road points: pieces too steep ${graded.over.join(' -> ')}; the ground moved ${graded.moved[0].toFixed(2)} m on average, ${graded.moved[1].toFixed(1)} m at most`);
  const pct = (v, q) => v[Math.min(v.length - 1, Math.floor(v.length * q))], hs = [], gs = [];
  for (const r of map.roads) if (GRADE[r.c] && r.c !== 'service' && !r.b) r.p.forEach((p, i) => {
    if (p[0] < b.minX || p[0] > b.maxX || p[1] < b.minZ || p[1] > b.maxZ) return;
    hs.push(at(...p));
    const q = r.p[i + 1], d = q ? Math.hypot(q[0] - p[0], q[1] - p[1]) : 0;
    if (d > 20) gs.push(Math.abs(at(...q) - at(...p)) / d * 100);
  });
  hs.sort((p, q) => p - q); gs.sort((p, q) => p - q);
  console.log(`the streets lie ${pct(hs, 0.02).toFixed(1)} to ${pct(hs, 0.98).toFixed(1)} m above the sea; slope median ${pct(gs, 0.5).toFixed(1)} %, p90 ${pct(gs, 0.9).toFixed(1)} %, steepest ${pct(gs, 1).toFixed(1)} %`);
  for (const g of [fine, outer]) g.h = Int16Array.from(g.h, (v) => Math.round(v * 10));
  const deep = 150 + 2.5 * COARSE; // (the coarse grid under the fine one is never read past the band where they blend: flat, it packs to nothing)
  for (let k = 0; k < outer.nz; k++) for (let i = 1; i < outer.nx; i++) {
    const x = outer.x0 + i * COARSE, z = outer.z0 + k * COARSE;
    if (x > fine.x0 + deep && x < fine.x1 - deep && z > fine.z0 + deep && z < fine.z1 - deep) outer.h[k * outer.nx + i] = outer.h[k * outer.nx + i - 1];
  }
  const bytes = zlib.gzipSync(encodeTerrain({ fine, outer, info: { source: 'USGS 3DEP by way of the AWS Terrain Tiles (Terrarium)', base: 0, frame: 'the map bake frame' }, smooth: true }), { level: 9 });
  fs.writeFileSync(target, bytes);
  console.log(`${path.relative(process.cwd(), target)}: ${(bytes.length / 1024).toFixed(0)} KB`);
  return { fine, outer };
}

runCli(import.meta.url, 'tools/city-terrain.mjs', "bake a city's real elevation into the ground of its page", SPEC, bakeCityTerrain);
