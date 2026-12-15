# What a map will cost, before it is baked

`tools/checks/map-budget.mjs` prices a map from the area alone: what OpenStreetMap holds there, counted with Overpass,
turned into the `city.json` the bake would write, and from that the download, the JS heap on each tier, the
colliders and the bake itself, each against `bench/budgets.json`. It answers "how big can this map be" before
anything is fetched or built. The coefficients live in `bench/map-costs.json`.

```bash
node tools/checks/map-budget.mjs --bbox=33.630,-84.440,33.850,-84.374          # a box: south,west,north,east
node tools/checks/map-budget.mjs --area=samples/atlanta-drive/area.json \
  --lat=33.7606 --lon=-84.3905 --box=-1400,-1400,1400,1400                      # an area.json, as the bake takes it
node tools/checks/map-budget.mjs --city=samples/public/atlanta/map/city.json   # a baked map, offline
node tools/checks/map-budget.mjs --fit                                         # refit on the four cities
```

## How it predicts

1. **Count.** For each kind the bake writes (buildings, roads, parks and other areas, land use, trees and signals,
   coast) one Overpass statement counts the node references of its ways: every node of every way, a node two
   buildings share counted for each. That is what the bake writes, and it matters where buildings share walls: one
   Midtown Manhattan block has 1,794 references to 864 distinct nodes, and counting distinct nodes put New York 27 %
   low. The statements follow the bake's
   own (`FEATURES` in `tools/bake-map.mjs`), less what it drops (sidewalks drawn as ways, crossings, areas drawn as
   highways). Nothing but counts comes back. An outline is counted in the bake's 900 m pieces, each weighted by its
   share inside, ten pieces to a request; a box in tiles of 5 km or less. Requests go through `overpass()` and are
   cached in the checks folder.
2. **Bytes.** Each kind's bytes per node reference, fitted on the four baked cities (`--fit`), plus a small share for
   what no kind counts (rail, the outline, its ends: 2 %). Gzip at the four cities' ratio, 0.28.
3. **The rest from the map's MB.** Atlanta is the one city with every reading: its JS heap after GC at ready in the
   browser (396 MB desktop, 261 MB phone, ENGINE.md "Sectors"), its download (`bench/baseline/apple-m4.json`), its
   colliders (164,615). The heap's fixed part, what a map of no size costs, comes from the long map's slope (135 MB
   desktop, 94 MB phone, `tools/checks/long-map.mjs` at 5 to 20 km). Everything above the fixed part grows with the
   map's MB: the headless reading (`docs/bigmaps/scale.md`) shows it grows in a straight line with the area at one
   density, and a sparse map (water, an airport) costs less than a dense one of the same area.
4. **The bake.** Its Overpass requests as `bakeMap` plans them (a box: its 900 m building pieces and ten feature jobs;
   an outline: two jobs a piece and the coast), at 30 s each: what this tool's small count requests took on the
   evening it was written, mostly the server's queue. A bake's requests return far more, so read the time as a floor.

## How well it predicts the size

Each city's `city.json` from coefficients fitted on the other three:

| City | Area | city.json | From the other three | Error |
|---|---|---|---|---|
| Atlanta | 14.0 km2 | 1.84 MB | 1.70 MB | -8 % |
| Chicago | 6.6 km2 | 1.32 MB | 1.36 MB | +3 % |
| New York | 2.3 km2 | 0.63 MB | 0.66 MB | +5 % |
| Miami | 6.8 km2 | 0.44 MB | 0.37 MB | -15 % |

Fitted on all four: buildings 13.4 bytes a node reference, roads 14.1, areas 11.4, land use 20.6 (Atlanta only; the
other three were baked before land use), trees and signals 14.5 a point, coast 5.9. Two known gaps: Chicago's lake
shore is not OpenStreetMap coastline, so its land (0.1 MB) is not counted; Miami's buildings take 16 bytes a reference
against 12 to 13.5 in the others, most of its -15 %. Atlanta's own area.json, priced from its drawn
lines (a dry run's outline, no corridor lookup), reads 1.77 MB of the 1.84.

## A 150 km2 Atlanta: Downtown to Buckhead to the airport

The box 33.630 N to 33.850 N, 84.440 W to 84.374 W (6.1 by 24.5 km, 149.6 km2):

| Cost | Predicted | Budget | Budget met up to |
|---|---|---|---|
| city.json | 11.1 MB (3.05 MB gzipped) | - | - |
| Heap, desktop | 1,710 MB | 600 MB | 44 km2 |
| Heap, phone | 1,102 MB | 350 MB | 38 km2 |
| Download, desktop | 27.6 MB | 60 MB | far past 150 km2 |
| Download, phone | 11.7 MB | 10 MB | 65 km2 |
| Colliders | about 990,000 | - | - |
| Bake | 206 Overpass requests, at least 1 h 43 min | - | - |

It is half as dense as today's Atlanta (76 KB of map a km2 against 134: suburbs, parks and the airport), so the
budgets hold further than at downtown density (phone heap at about 21 km2 there). The heap is the wall on both tiers,
by three times on the phone; the phone's download comes next. Paging what grows with the area (scale.md says which
structures) is what moves the heap's line; the download needs the map itself streamed or split, since the city.json
is read whole at the start.

The box bake would also send its eight feature jobs over the whole box at once (every road of 150 km2 in one answer);
an area bake of the same box asks per 900 m piece instead (196 pieces, about 393 requests).
