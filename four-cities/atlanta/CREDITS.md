# Atlanta: data credits

Everything under `samples/public/atlanta/` that came from outside this repository. This folder holds the map and the images made here (`trees/`, `signs/`); the
page borrows New York's photo texture sets (`samples/public/nyc/CREDITS.md`) and the shared Blender cars
(`samples/public/vehicles/`).

## Map data

| File | Source | Licence | Bytes |
|---|---|---|---|
| `map/city.json` (Downtown Atlanta and SoNo: a 2.8 km square centred on 33.7606, -84.3905, from 3rd Street and the Fox Theatre in the north to the State Capitol and City Hall in the south, from Mercedes-Benz Stadium in the west to the Downtown Connector and the Old Fourth Ward in the east; baked with `tools/bake-map.mjs --lat 33.7606 --lon -84.3905 --size 2800 --outer 9000 --bridge-ext 0,0 --keep-outlines 0.6` from the Overpass API, OSM data of 2026-11-28; on 2026-12-06 its freeway pieces under a deck or building (`u: 1`) were added and the two Downtown Connector ways the old fit had squeezed restored, from the bake's own road step (`bakeRoads`) run on the Overpass roads of the same box fetched that day, then fitted with `tools/fit-roads.mjs`'s rules to those records only; the trunk ways OpenStreetMap calls an expressway (Freedom Parkway) flagged `ex: 1` the same day) | © OpenStreetMap contributors, <https://www.openstreetmap.org/copyright> | ODbL 1.0 (attribution required: "© OpenStreetMap contributors") | 880,543 |

The bake was made on an earlier branch (`claude/bold-carson-l82pl1`) together with street-detail keys (`crossings`,
`kerbs`, `entrances`, `pois`) that nothing on this branch reads. They were taken out once, when the file was copied
here (a one-off: `JSON.parse`, delete those four keys, `JSON.stringify`); every other byte of data is the bake's, except the heights made from `building:levels`, re-derived in place with
`levelHeight` from `tools/bake-map.mjs` (2026-12-06), and the parking aisles and drive-throughs taken out (the bake's rule
since then).
The page changes the map once more as it loads (`prepareAtlanta` in `samples/atlanta-drive/dress.js`), in memory
only: the bake skips covered ways, so the Downtown Connector stopped short on both sides of the Baker Street /
Piedmont Avenue overpasses; each gap is joined with a straight piece of the same carriageway. It also adds tree
points along the streets and the Connector's verges (invented placement, no data).

Atlanta has no coastline, so `land` is empty (the engine reads that as "all land"). No `terrain.json` or `farland.json`
was baked: the city demos run on flat ground (`terrain: false`). The real ground is not flat: Peachtree Street runs
on a ridge at about 320 to 328 m and the Downtown Connector 20 to 35 m lower.

## Made in this repository

| File | What | Licence | Bytes |
|---|---|---|---|
| `map/designs.json` | One design per real building for 70 buildings of Peachtree Street from Ellis Street to Five Points and the Fairlie-Poplar district (era, wall, colour, windows, ground floor, top, ornament, condition, confidence, source and a line on the building), written for this repository in its own words from the pages each record names (`url`: National Register nominations, encyclopedias, openly licensed photos on Wikimedia Commons; facts only, no text or picture taken from them) and the map's tags (ENGINE.md "Building designs"); keyed by `map/city.json`'s names and positions | ODbL 1.0 for the keys ("© OpenStreetMap contributors"), MIT (the repository licence) for the designs | 32,413 |
| `trees/leaf-cards.webp` | Leaf-cluster cards of willow oak, water oak, southern magnolia and loblolly pine (2 x 2 tiles of 560 px) and a bark strip (1280 x 1120, WebP with alpha), modelled and rendered in Blender by `tools/blender/vegetation/leaf_cards.py` (rebuild: `blender -b --factory-startup -P tools/blender/vegetation/leaf_cards.py`); no photographs or downloaded material; made in this repository (https://github.com/BrandeisPatrick/web-engine) | MIT (the repository licence) | 355,774 |
| `signs/` (`signs-2048.webp`, `signs-2048-a.webp`, `signs-1024.webp`, `signs-1024-a.webp`, `signs.json`) | The sign atlas: Atlanta's invented brand and place names and their logos (`samples/atlanta-drive/names.json`, `samples/atlanta-drive/logos.js`), drawn by `tools/sign-atlas.mjs` (rebuild: `node tools/sign-atlas.mjs --city atlanta`) with `tools/logo-draw.mjs` from each logo's own vector paths and the machine's system fonts, for desktops and phones (with each brand's band, blade panel and neon tubes; the colour and its alpha), and the index of its cells and brands; no real names, logos or downloaded material; made in this repository (https://github.com/BrandeisPatrick/web-engine) | MIT (the repository licence) | 289,884, 230,200, 124,414, 72,526, 55,149 |
