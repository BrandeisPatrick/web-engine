# tools: data bakers

Parameterised Node CLIs (Node >= 18, no npm deps except `compress-textures.mjs`) that produce the world data contracts MapWorld loads
(see [ENGINE.md, "World"](../ENGINE.md#world), "Data contracts"). Every tool takes `--help`, `--dry-run` (prints the plan, makes no requests and
writes nothing), `--refresh` (ignore caches), `--out`, `--cache` and `--config <file.json>` (same keys as the flags;
flags win). The defaults are the San Francisco bake of Roadster, the game the engine was extracted from (that repository
is retired: pass explicit `--lat` / `--lon` and paths for a new bake, as in the NYC example below); each tool also
exports an async function with the same options in camelCase, for a game's own scripts to call.

| Tool | Output | Main flags (defaults) | Function |
|---|---|---|---|
| `osm-extract.py`, `osm-local.mjs` | a box of a downloaded `.osm.pbf` as a file, and the map tools' Overpass queries answered from it | `python tools/osm-extract.py City.osm.pbf city.ndjson.gz --bbox s,w,n,e`, then `OSM_EXTRACT=city.ndjson.gz node tools/bake-map.mjs ...` | `localOverpass(file, query)` |
| `bake-map.mjs` | city.json from OpenStreetMap (Overpass, OSM API fallback, or a downloaded extract) | `--lat 37.792 --lon -122.3965 --size 2200 --outer 9000 --ua ...`; `--area area.json [--add city.json]` | `bakeMap(opts)` |
| `fit-roads.mjs` | the roads of a city.json fitted to the world standard, in place (the bake runs it): car-park lanes and ways inside buildings out, ends trimmed at a wall, narrowed to what fits between buildings down to 4.5 m, a building a street runs under raised, freeway shoulders narrowed beside another carriageway; a freeway-class way keeps its lanes (a building on them is raised) | `<city.json> [...]` | `fitRoads(city)`, `roadOverlaps(city)`, `besideOverlaps(city)`, `lanesWidth(r)` |
| `bake-terrain.mjs` | terrain.json from AWS Terrarium tiles (OpenTopoData fallback) | `--city public/map/city.json [--lat --lon --outer] --fine -2600,-2900,3500,2500 --fine-cell 10 --fine-zoom 15 --outer-cell 40 --outer-zoom 13 --bay-min -2 --checks file.json` | `bakeTerrain(opts)` |
| `city-terrain.mjs` | a demo city's `map/terrain.bin.gz`: the same survey smoothed, graded along the map's streets and packed (New York 9 KB); prints what the streets climb | `--city nyc [--cache .terrain-cache] [--out file]` | `bakeCityTerrain(opts)` |
| `bake-farland.mjs` | farland.json (distant relief ring) | `--city ... [--lat --lon] --half 24000 --cell 250 --zoom 11 --sea -5` | `bakeFarland(opts)` |
| `bake-avatars.mjs` | people of the Microsoft Rocketbox library (MIT) as compact GLBs for `finishPerson` | `--src <library> --fetch --only man-grey-jacket` | `bakePeople(opts)` |
| `fetch-textures.mjs` | PBR texture sets + manifest.json + CREDITS.md | `--sets textures.default.json --out public/textures --res 1k [--ktx2]` | `fetchTextures(opts)` |
| `compress-textures.mjs` | `<id>/*.ktx2` (Basis Universal: ETC1S albedo / rough / AO, UASTC + Zstd normals, mips, Y-flipped) + manifest `ktx2Maps`; copies three's Basis transcoder | `--dir public/textures --sets a,b --quality 160 --effort 2 --uastc-level 2 --rdo 0 --uastc id/map --etc1s map --jobs 8 --basis public/basis --basis-only --force` (Node >= 20.6; npm: `ktx2-encoder`, `jpeg-js`, `ktx-parse`) | `compressTextures(opts)`, `copyTranscoder(dest)` |
| `sign-atlas.mjs` | a city's sign atlas from `samples/<city>-drive/names.json` and `logos.js` (its invented names and logos, drawn by `logo-draw.mjs`): `signs-2048.webp`, `signs-1024.webp` and their alphas `signs-<n>-a.webp` (lossy colour, lossless alpha), or `signs-2048.ktx2`, `signs-1024.ktx2` (UASTC + Zstd, sRGB, alpha, mips: Miami, whose page loads the Basis transcoder; a rebuild keeps the city's format and quality unless a flag says otherwise), and the index `signs.json`; drawn in the installed Chrome (repository only: it uses the browser tests' launcher and the machine's fonts) | `--city atlanta --out samples/public/<city>/signs/ --format webp --quality 0.8 --phone 1024 --sheet <prefix> --rdo 1` | `signAtlas(opts)`, `signCells(names, logos)`, `brandsOf(names, logos)`, `placeLogo(place, brands, logos)`, `readNames(city)` |
| `logo-draw.mjs` | draws a logo recipe on a 2D canvas (world standard 9): a mark of its own vector paths, letters and lettering on a circle, and lettering in one of 80 system typefaces worked on (tracking, slant, small caps, two tones, a letter replaced by a shape, outlines, cuts, rules, swashes, plates), side by side or stacked; path helpers for the recipes | (a module, no command) | `drawLogo(g, logo, box, colours, opts)`, `FACES`, `faceClass(key)`, `circ`, `ring`, `poly`, `star`, `rrect`, `arcBand` |
| `fetch-models.mjs` | the CC0 RobotExpressive.glb (three.js r180 examples) + CREDITS.md. Its default `--out` is the removed character sample's folder (historical): pass `--out` | `--out <dir> [--refresh] [--dry-run]` | `fetchModels(opts)` |

```bash
node tools/bake-map.mjs --lat 40.7128 --lon -74.006 --size 1500 --out maps/nyc/city.json --dry-run
node tools/bake-terrain.mjs --city maps/nyc/city.json --fine -1600,-1600,1600,1600 --out maps/nyc/terrain.json
```
`cli.mjs` holds the shared flag parser / usage printer.

The `public/textures` and `public/basis` defaults of `fetch-textures.mjs` and `compress-textures.mjs` are the retired
Roadster game's layout; in this repository the texture sets live per demo (for example `samples/public/nyc/textures/`,
`samples/public/miami/textures/`, with the transcoder in `samples/public/miami/basis/`), so pass `--out` / `--dir` /
`--basis` explicitly. `fetch-models.mjs`'s default `--out` is likewise historical.

## Asset catalogue (repository only)

`catalog-assets.mjs` writes the asset catalogue (`samples/public/catalog/catalog.json` and `docs/ASSETS.md`) from
`asset-registry.mjs` (the hand-kept list of assets made in code and of files no manifest describes), the texture
manifests, the `CREDITS.md` files and `asset-measurements.json`; `--check` writes nothing and fails when either output is
stale or a check fails (`test/asset-catalog.mjs` runs the same build). `render-asset-thumbs.mjs` renders one 480 x 320
JPEG per entry in headless Chrome by running the entry's code snippet (`samples/dev/asset-thumbs.html`, the runtime in
`samples/assets/runtime.js`), records triangles and animation names in `asset-measurements.json`, then rebuilds the
catalogue: `--only=<id,...>`, `--category=<name>`, `--missing`. These read the samples, so they are of no use from the
npm package.

## Checks and the shared machine (repository only)

`checks/` holds the programs that answer "is this wrong, and where?" for a map or a city page without anyone
driving: `map-check.mjs` (`npm run map:check -- <city | city.json>`, every map gate that needs no browser),
`map-vs-osm.mjs` (our map against the real roads), `draw-map.mjs`, `shots.mjs` (pictures at fixed camera poses),
`pictures.mjs` (before/after), `drive.mjs` (scripted drives), `perf-ab.mjs` (the bench at a base commit and the
tip, alternated) and `names.mjs` (the invented names and logos against the deny list, world standard 9); their route and shot
lists and the deny list (`deny-names.txt`, the repository's only real brand names and the looks of their logos, never shipped) are in `checks/data/`. `road-overlaps.mjs` (in `tools/`) is the road-overlap
check. `team/` holds the scripts that let several agents share one machine (`gpu-run.sh`, `gpu-share.sh`, `quiet.sh`, `cpu-run.sh`,
`wait-idle.sh`, `accept.sh`, `agent-usage.mjs`). `map/` runs a city's tools and checks from its manifest
(`npm run map`, [docs/MAP_TOOLS.md](../docs/MAP_TOOLS.md)). None of the three folders ships in the npm package. Every check, with its
command, a clean result and where it came from: [docs/CHECKS.md](../docs/CHECKS.md); the order to extend a map in:
[docs/MAP_GUIDE.md](../docs/MAP_GUIDE.md).
