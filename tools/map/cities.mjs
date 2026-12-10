// The cities the map tools know: one city.manifest.json in each city's folder (samples/<page>/), the one place the
// map tools read a city's facts from (its frame, map, stages, the world as its game builds it, its check data and bench
// views; docs/MAP_TOOLS.md). Paths in a manifest: a bare file name is in the city's folder, any other path is from the
// repository root (or absolute).
//   loadCity('atlanta') or loadCity('path/to/city.manifest.json') -> the manifest plus dir, cache and files
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('../../', import.meta.url));

/** A path from the repository root when it is inside it, else absolute (for arguments and stamps). */
export const rel = (p) => { const r = path.relative(root, p); return r.startsWith('..') || path.isAbsolute(r) ? p : r; };

/** The named files a tool reads and writes (registry inputs and outputs), and what each is. */
export const FILES = {
  manifest: "the city's `city.manifest.json`",
  city: 'the baked map, `<map>/city.json`',
  edits: "the city's designed-map edits (`stages.edits.file`)",
  area: "the parts the map is baked from (`stages.bake.area`)",
  osm: "OpenStreetMap responses, `.cache/map/<city>/osm/`",
  tiles: 'elevation tiles, `.cache/map/<city>/tiles/`',
  terrain: '`<map>/terrain.json`',
  farland: '`<map>/farland.json`',
  regions: 'the region index and files (never committed), `.cache/map/<city>/regions/`',
  edges: "the designed road ends at the map's edge (`world.edges`)",
  mustKeep: "what the design must keep (`check.mustKeep`)",
  routes: "the scripted drives (`check.routes`)",
  shots: "the picture poses (`check.shots`)",
};

/** Every city's manifest file by id (samples/<folder>/city.manifest.json). */
export function manifests() {
  const out = {}, dir = path.join(root, 'samples');
  for (const d of fs.readdirSync(dir).sort()) {
    const f = path.join(dir, d, 'city.manifest.json');
    if (fs.existsSync(f)) out[JSON.parse(fs.readFileSync(f, 'utf8')).id] = f;
  }
  return out;
}

/**
 * A city by id or by the path of its manifest: the manifest's fields, `dir` (its folder), `cache` (.cache/map/<id>;
 * MAP_CACHE moves the root), `files` (FILES' names to absolute paths, null where the city has none) and `at(p)` (a
 * manifest path, absolute).
 */
export function loadCity(arg) {
  const all = manifests(), file = /\.json$/.test(arg) ? path.resolve(arg) : all[arg];
  if (!file || !fs.existsSync(file)) throw new Error(`no city '${arg}': ${Object.keys(all).join(', ')} or a city.manifest.json`);
  const m = JSON.parse(fs.readFileSync(file, 'utf8')), dir = path.dirname(file);
  const at = (p) => (p ? path.resolve(p.includes('/') ? root : dir, p) : null);
  const map = at(m.map), S = m.stages || {}, C = m.check || {};
  const cache = path.join(process.env.MAP_CACHE ? path.resolve(process.env.MAP_CACHE) : path.join(root, '.cache/map'), m.id);
  const files = {
    manifest: file, city: path.join(map, 'city.json'), terrain: path.join(map, 'terrain.json'), farland: path.join(map, 'farland.json'),
    regions: path.join(cache, 'regions'), osm: path.join(cache, 'osm'), tiles: path.join(cache, 'tiles'),
    edits: at(S.edits && S.edits.file), area: at(S.bake && S.bake.area), edges: at(m.world && m.world.edges),
    mustKeep: at(C.mustKeep), routes: at(C.routes), shots: at(C.shots),
  };
  return { ...m, dir, cache, files, at };
}
