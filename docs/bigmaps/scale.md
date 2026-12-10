# What a map's area costs the engine

`tools/checks/map-scale.mjs` builds maps of growing area headless and says what each structure holds per km2, so the
work toward much larger maps starts from numbers. The maps are `test/fixtures/metro-map.mjs`: a synthetic city of
any area at Atlanta's densities (about 350 buildings and 22 to 24 km of road a km2, districts from downtown towers to
houses and industry, parks, car parks and plazas, a freeway ring and spokes with interchanges), dressed and built as
Atlanta is. Each size runs in its own process, one at a time, through the job queue when one is given.

```bash
node --import ./test/helpers/dom-shim.mjs tools/checks/map-scale.mjs \
  --rows=atlanta,metro:5,metro:10,metro:15,metro:50,metro:150 --runner=tools/team/cpu-run.sh --json=scale.json
node --import ./test/helpers/dom-shim.mjs tools/checks/map-scale.mjs --from=scale.json   # print a kept run again
```

A size is loaded only when its peak memory, on a straight line through the smaller metro sizes, stays under
`--max-gb` (2.5 GB) and what the machine has free; a run past 1.4 times that is stopped. A size not loaded is
estimated on that line (the fixture's own counts are exact) and marked "est.".

## First reading (2026-12-09, Mac mini M4, a shared machine)

50 and 150 km2 were not loaded: on the line through 5, 10 and 15 km2 the 50 km2 build would peak at 3.4 GB, past the
2.5 GB cap the machine could spare that evening. Both are estimates.

**The fixture reads like Atlanta.** At 15 km2 its heap after GC is 146 MB as played (the load's scratch let go of,
the colliders paged: `world-load.mjs --sectors`) against Atlanta's 177 MB (-17 %), and 203 MB loaded against 263
(-23 %). The tool's copy of the load reads as world-load's own: in the same run `measure()` read Atlanta at 211 MB as
played, this tool 206.

| | Atlanta | metro 15 km2 | metro 50 km2 (est.) | metro 150 km2 (est.) |
|---|---|---|---|---|
| Charted area | 14.0 km2 | 15.0 km2 | 50.0 km2 | 150.0 km2 |
| Buildings, roads | 4,942, 6,029 | 4,523, 6,779 | 16,108, 21,419 | 53,846, 70,751 |
| city.json (gzipped) | 1.84 MB (0.51) | 1.49 MB (0.30) | 5.15 MB (1.01) | 17.3 MB (3.4) |
| Load | 12.4 s | 4.6 s | 12 s | 33 s |
| Heap after GC, as played | 177 MB | 146 MB | 428 MB | 1,235 MB |
| Peak memory of the process | 1.2 GB | 1.4 GB | 3.4 GB | 9.0 GB |
| Colliders | 164,615 | 61,400 | 169,000 | 472,000 |
| Browser estimate, desktop | 18.6 MB a km2 | 14.3 | 11.7 | 10.9 |
| Browser estimate, phone | 11.9 MB a km2 | 9.1 | 7.5 | 7.0 |

(Atlanta's load ran on a busy machine: 12.4 s against its usual 6 to 7.5.)

**By structure**, MB a km2 as played: the JS objects and the arrays a browser keeps, and after the plus sign the
vertex arrays a browser drops once they are on the GPU. *Global* is built for the whole map today and kept for the
whole drive; *sector* is built for the whole map today but is per sector in the plan (ENGINE.md "Sectors"); *load*
is let go of after the load; *tiles* streams in a browser (headless builds every building).

| Structure | Scope | Atlanta | metro 15 km2 | metro 150 km2 (est.) |
|---|---|---|---|---|
| Road plan (junctions, heights, decks, the cutting, segment hash) | global | 5.6 | 4.3 | 3.9 |
| Lane graph (TrafficSim, as a browser's load builds it) | global | 2.5 | 2.3 | 2.2 |
| Raster (ground heights and classes) | global | 1.3 | 1.0 | 1.0 |
| Colliders, paged | global | 0.8 | 0.3 | 0.2 |
| Map data (city.json as parsed) | global | 0.7 | 0.6 | 0.5 |
| Building footprints (the far city's and the tiles' input) | global | 0.3 | 0.3 | 0.3 |
| Terrain surface, cutting | global | 0.2 | 0.1 | 0.1 |
| Far city (one box a building) | global | 0.06 | 0.05 | 0.05 |
| Props and trees | sector | 3.7 | 3.0 | 1.3 |
| Verge | sector | 1.0 | 0.5 | 0.5 |
| Freeway kit, walls | sector | 0.5 | 0.4 | 0.3 |
| Road and ground meshes | sector | 0.9 +9.0 | 0.8 +6.9 | 0.1 +6.6 |
| Edge (along the outline) | perimeter | 0.4 +1.1 | 0.2 +0.5 | 0.1 +0.3 |
| Road build buffers | load | 19.7 +2.9 | 14.6 +2.1 | 12.3 +2.0 |
| Buildings, every one built | tiles | 10.9 +8.0 | 10.0 +4.9 | 1.3 +4.4 |

**The three largest global structures** are the road plan (4.3 MB a km2 at 15 km2, 5.6 in Atlanta), the lane graph
(2.3) and the raster (1.0); the map data comes next (0.6). Together about 8 MB a km2: at 150 km2, about 1.1 GB that
today lives for the whole drive. (Since 2026-12-10 the road plan is let go of after the load, all but what play reads:
about 1 MB a km2. Below.)

## How the numbers are read

- **The heap** is V8's after two forced collections, less the process's before the world was built, as
  `world-load.mjs` reads it; buffers (typed arrays) are apart, as Node counts them.
- **By structure** a walker follows every reference from each structure's roots, in the order of the table (what an
  earlier one reached counts there): JS objects at V8's sizes, typed arrays by their length (a view into a shared pool
  counts its part). It reaches about 80 % of the heap as played (116 of 146 MB at 15 km2, 143 of 177 in Atlanta); a
  closure's captures are not followed.
- **The lane graph, footprints and far city** are not in a headless build: the tool builds them as a browser's load
  does (the lane graph from the road plan before the first update lets the plan go, its heap taken off the rows; the
  others after the reading), so they appear in the walk but not in the heap rows.
- **The browser estimate** for a tier: each row's walk of what a browser keeps (not the load's buffers, not the
  buildings, which stream), per km2, scaled by Atlanta's browser reading over its own walk (396 MB desktop, 261 MB
  phone at ready, less the fixed 135 and 94 MB a map of no size costs; `bench/map-costs.json`). Atlanta reads 18.6
  and 11.9 MB a km2 by construction; the fixture reads lower (fewer props and colliders a km2 than the real city)
  and a larger map lower again, as the fixed parts and the tree cap spread out.

## What else the reading shows

- **The load's peak, not the steady heap, fails first.** The process peaks at about 56 MB more a km2: 9 GB at
  150 km2, while the heap as played would be 1.2 GB. Most of it is the road build: its buffers hold 12 to 20 MB a km2
  until the load ends, and the road and ground vertex arrays another 7 to 9 before they are uploaded. A browser adds
  its own load garbage on top (ENGINE.md: the desktop drive starts with about 2 GB of heap), so a phone's tab has to
  survive that peak, not only the steady heap.
- **Trees thin out instead of costing more.** Props and trees fall from 3.0 to 1.3 MB a km2 between 15 and 150 km2
  because the vegetation has a fixed cap (12,000 trees, 16,000 on Atlanta's desktop tier): a larger map gets the same
  trees spread wider. Per-sector vegetation with its own budget fixes the look and adds its cost back.
- **GPU memory grows as fast as the heap.** The road and ground vertex arrays a browser drops from the heap stay on
  the GPU for the whole map: 7 to 9 MB a km2, which on a phone is the same memory. (The road surface's part, 2 to 3
  MB a km2, is now held only within the camera's reach: below.)
- **Colliders** are paged already: 0.2 to 0.8 MB a km2 as played.

## What to page first

The road network. It is the largest global structure (the plan, 4 to 6 MB a km2) and the largest part of the load's
peak (its build buffers and meshes, 20 MB and more a km2). Its surface is paged now (2026-12-10, ENGINE.md "Sectors":
done): the road shader's meshes are built per 2,048 m tile within the camera's reach (`roadReach`, 5.1 km for
Atlanta's camera) and freed past it, each tile's triangles the whole-map build's to the bit. Read again with this
tool, base and tip: the load's peak 1,463 to 1,332 MB at 15 km2, 846 to 820 on the 20 km long map, 1,576 to 1,548 in
Atlanta; the road surface's vertex arrays the same in Atlanta (41 MB) and at 15 km2 (31 MB), whose tiles all lie
within the reach of the middle, and 17.2 to 5.1 MB on the long map (0.60 to 0.18 MB a km2). On a map past about 130
km2 the surface's GPU memory stops growing at a reach's worth of tiles (about 270 MB at the metro map's density: a
cheaper far level would cut it). Its plan is let go of after the load now (2026-12-10, ENGINE.md "Sectors": done),
all but what play reads: the surface's parts and the roads under the wheels packed into typed arrays and read in
place, the decks' hash and the minimap's lines kept. Read again, base and tip: the heap as played 185 to 55 MB in
Atlanta, 146 to 47 at 15 km2, 62.5 to 38.2 on the long map (the road plan 6.15 to 1.06 MB a km2, 4.42 to 0.82, 0.67
to 0.12); in the browser Atlanta's heap at ready 488 to 439 MB on the desktop tier, 308 to 259 on the phone. The
load's peak is the same: the plan is still solved whole at load, and solving it per sector (with what crosses a
sector line settled once for both sides) is what is left of the road network. Next: the lane graph per sector (2.3 MB a km2; the simulated traffic runs near the car), and the raster in tiles (1 MB a km2). The map data itself is small enough to keep whole up to about
150 km2 (0.5 MB a km2), though its download is not (docs/bigmaps/budget.md).
