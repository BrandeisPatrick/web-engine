# Atlanta: data credits

Everything under `samples/public/atlanta/` that came from outside this repository. This folder holds the map only; the
page borrows New York's photo texture sets (`samples/public/nyc/CREDITS.md`) and the shared Blender cars
(`samples/public/vehicles/`).

## Map data

| File | Source | Licence | Bytes |
|---|---|---|---|
| `map/city.json` (Downtown Atlanta and SoNo: a 2.8 km square centred on 33.7606, -84.3905, from 3rd Street and the Fox Theatre in the north to the State Capitol and City Hall in the south, from Mercedes-Benz Stadium in the west to the Downtown Connector and the Old Fourth Ward in the east; baked with `tools/bake-map.mjs --lat 33.7606 --lon -84.3905 --size 2800 --outer 9000 --bridge-ext 0,0 --keep-outlines 0.6` from the Overpass API, OSM data of 2026-11-28) | © OpenStreetMap contributors, <https://www.openstreetmap.org/copyright> | ODbL 1.0 (attribution required: "© OpenStreetMap contributors") | 878,229 |
| `map/terrain.json` (ground heights: a 10 m grid over 4.4 km around the same centre and a 40 m grid over 9 km; baked with `tools/bake-terrain.mjs --city samples/public/atlanta/map/city.json --fine -2200,-2200,2200,2200 --outer 9000 --base 260` on 2026-12-06: heights are metres above sea level less 260, so downtown sits at about 25 to 70 m) | AWS Terrain Tiles (Mapzen Terrarium encoding of USGS 3DEP elevation), <https://registry.opendata.aws/terrain-tiles/> | USGS 3DEP is public domain (US Government work); Terrarium tiles attribution per the registry | 984,760 |

The bake was made on an earlier branch (`claude/bold-carson-l82pl1`) together with street-detail keys (`crossings`,
`kerbs`, `entrances`, `pois`) that nothing on this branch reads. They were taken out once, when the file was copied
here (a one-off: `JSON.parse`, delete those four keys, `JSON.stringify`); every other byte of data is the bake's, except the heights made from `building:levels`, re-derived in place with
`levelHeight` from `tools/bake-map.mjs` (2026-12-06), and the parking aisles and drive-throughs taken out (the bake's rule
since then).
The page changes the map once more as it loads (`prepareAtlanta` in `samples/atlanta-drive/dress.js`), in memory
only: the bake skips covered ways, so the Downtown Connector stopped short on both sides of the Baker Street /
Piedmont Avenue overpasses; each gap is joined with a straight piece of the same carriageway. It also adds tree
points along the streets and the Connector's verges (invented placement, no data).

Atlanta has no coastline, so `land` is empty (the engine reads that as "all land", and so does the terrain bake). The
page runs on the real ground (`map.terrain` in `samples/atlanta-drive/main.js`): Peachtree Street on its ridge, the
Downtown Connector in its cutting under the cross streets. The elevation model has the Gulch at the level of the
viaducts and parking decks that cover it, not the rail yard under them. No `farland.json` was baked.
