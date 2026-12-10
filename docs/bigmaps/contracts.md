# Data contracts: the files between the map toolchain's stages, and from it to the engine

Every file a map stage hands to the next one, or the toolchain hands to the engine, has a schema in
`tools/map/schemas/<name>.schema.json`. `tools/map/schema.mjs` checks a file against it (no dependency; the keywords
are in its header) and names the bad field's path: `roads[123].w: expected number, got string`.
`test/map-contracts.mjs` validates every committed file and fixture that is a map, and a broken copy of each.

```bash
node tools/map/schema.mjs city samples/public/atlanta/map/city.json     # any file against a contract; exit 1 on an error
node test/map-contracts.mjs                                               # every contract, a few seconds, no network
```

## The version rule

- Every file carries `v`; a missing `v` reads as 1. A schema's own `v` is the version it describes.
- A breaking change (a field removed, renamed, retyped or newly required, a meaning changed) bumps `v`. The loader
  reads N and N-1, so the schema accepts both: where a field changed, it keeps both shapes (`anyOf`) until N-1 is no
  longer read. A migration from N-1 to N is a registered stage (`tools/map/registry.mjs`), so a rebuild moves every
  city on; `schema.mjs` fails a file whose `v` is neither N nor N-1.
- A new optional field is not a break: add it to the schema in the same commit, no bump. The schemas refuse a field
  they do not list (`additionalProperties: false`), so a writer that adds one without saying so fails the test.
- Three files cannot carry `v` as they are: a shots list is a bare list (a v 2 would wrap it: `{ v: 2, shots }`), a
  routes file is a map of names in which `tools/checks/drive.mjs` drives every key (a `v` key would be a route), and a
  region file is read with its index and shares its `v`. They read as 1.

## The contracts

| Contract | Schema | v | Where | Written by (stage) | Read by | Status |
|---|---|---|---|---|---|---|
| A baked map | `city.schema.json` | 2 | `samples/public/<city>/map/city.json`; `test/fixtures/map-outline.json`, `road-merges.json`, `long-map.mjs` | bake (`tools/bake-map.mjs`, `--update`, `--add`), edits (`tools/map-edits.mjs`), fit (`tools/fit-roads.mjs`); Chicago's `samples/chicago-drive/tools/bake-lake-el.mjs` (land, `el`) | the engine (`MapData.js`, `MapWorld`), every check, split | committed: four cities, three fixtures |
| A city's map edits | `map-edits.schema.json` | 1 | `samples/<page>/map-edits.json` | by hand | edits; `tools/checks/lib.mjs` (map-vs-osm) | committed: four |
| The parts a map is baked from | `area.schema.json` | 1 | `samples/<page>/area.json` | by hand | bake (`--area`, `--add`); `area-vs-osm.mjs`; the inspector | committed: Atlanta |
| Designed road ends | `edges.schema.json` | 1 | `samples/<page>/edges.json` | by hand | the engine (`Edges.js`, through the city's look); `world-load.mjs`, `traffic-flow.mjs` | committed: Atlanta |
| Scripted drives | `routes.schema.json` | 1 | `tools/checks/data/<city>-routes.json` | by hand | check `--gpu` (`drive.mjs`) | committed: four |
| Camera views | `shots.schema.json` | 1 | `tools/checks/data/<city>-shots.json` | by hand | check `--gpu` (`shots.mjs`) | committed: four |
| Performance budgets | `budgets.schema.json` | 1 | `bench/budgets.json` | the owner, by decision | `perf.mjs`, `played-frame.mjs`, `long-map.mjs`; budget (`map-budget.mjs`) | committed |
| A stage's report | `stage-report.schema.json` | 1 | `.cache/map/<city>/reports/<stage>.json` | every stage (`tools/map/run.mjs`) | `map status`, `map check`; the inspector (`?issues=`) | provisional: the plan's shape; feat/map-pipeline |
| A split map's index | `regions-index.schema.json` | 1 | `<map>/index.json` | split (`tools/split-map.mjs`) | `src/world/MapRegions.js`; the inspector (`?regions=`) | feat/map-regions; never committed (regions.md) |
| A region file | `region.schema.json` | the index's | `<map>/regions/<i>_<j>.json` | split | `MapRegions.js` | feat/map-regions; never committed |
| What a design must keep | `must-keep.schema.json` | 1 | `samples/<page>/must-keep.json` | by hand, from the city's design document | check (`tools/checks/must-keep.mjs`); the inspector | feat/map-inspect (Atlanta's) |
| A city's manifest | `manifest.schema.json` | 1 | `samples/<page>/city.manifest.json` | by hand; `map new` | `tools/map/cities.mjs`; the city's game (`world`) | provisional: the plan's example; feat/map-pipeline |
| What a map costs | `map-costs.schema.json` | 1 | `bench/map-costs.json` | budget (`map-budget.mjs --fit`) and readings by hand | budget | provisional: feat/map-scale, not committed there yet |
| Shared shapes | `common.schema.json` | | | | every schema: point, polyline, ring, box, road class, start | |

Not under a contract yet: `terrain.json` and `farland.json` (the terrain stage's outputs; none is committed) and the
issues files of `map-vs-osm.mjs --json` and `must-keep.mjs --json` (`{ about, issues: [{ at, t }] }`, read by the
inspector; the stage report's `issues` is the same shape).

A provisional schema is written from a plan or a file still being built; the branch that builds the writer settles it
and drops the mark. `test/map-contracts.mjs` validates each contract's files where they are found and notes the ones
not on the branch; the manifest and the stage report are also checked on the plan's own examples.

## Where the files disagree today (9 December 2026)

Found by the schemas, not changed (the data is not the contracts' to fix):

- **Versions.** Atlanta's `city.json` is v 2 (an outline, parts, ends, starts, ground); Chicago's, Miami's and New
  York's are v 1 (charted over their bounds, no named starts). Both are read.
- **Lists only some cities have.** The facilities (`pois`, `grounds`, `stations`, `platforms`, a building's `f`): Atlanta
  only. Land use (`uses`), car-park aisles (`parking[].a`), sidewalks (`sw`) and bike lanes (`bk`): Atlanta and New
  York (the two `--update` was run on); Chicago and Miami have none. `el` (an elevated railway): Chicago only, written
  by a city's own tool outside `tools/` (`samples/chicago-drive/tools/bake-lake-el.mjs`), which the toolchain does not
  know as a stage.
- **A field nothing writes.** Ten of Atlanta's buildings carry `sd` (a start year) from its first bake; no tool writes
  or reads it now.
- **`outer`** is a number (a square's edge) in the four cities and a box in `test/fixtures/map-outline.json`;
  `MapData.outerBake` reads both.
- **The outline's winding.** Atlanta's `charted` ring has a negative signed area in x, z, as MAP_GUIDE.md says; the
  fixture's is positive, as `MapData.js`'s header says. The reader takes either; the two documents disagree.
- **The long map's start.** `test/fixtures/long-map.mjs` writes its start as `{ name, x, z, h }` (its dev page reads
  `x`, `z`); the contract is `{ name, p: [x, z], h }`, so `prepareMapData` does not shift it and `world.starts` has no
  place. Kept in the test's `KNOWN` list until the fixture changes.
- **No `v` anywhere but `city.json`.** The edits, area, edges, routes, shots and budgets files carry none (they read
  as 1); shots and routes cannot (above).
- Consistent: Atlanta's `area.json` starts and part names are the ones its `city.json` carries; every map edit's way
  names have the `class x,z>x,z` form; the four cities' shots and routes have one shape.
