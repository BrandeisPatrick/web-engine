# Atlanta: data credits

Everything under `samples/public/atlanta/` that came from outside this repository. This folder holds the map and the images made here (`trees/`, `signs/`); the
page borrows New York's photo texture sets (`samples/public/nyc/CREDITS.md`) and the shared Blender cars
(`samples/public/vehicles/`).

`jackson.webp` is a frame rendered by Atlanta Drive from Jackson Street Bridge at sunset.
It uses the same city data and materials as the game. The loading screen displays the map attribution.

## Map data

| File | Source | Licence | Bytes |
|---|---|---|---|
| `map/city.json` (downtown, Midtown, the Downtown Connector, I-20 and Freedom Parkway, centred on 33.7606, -84.3905). Overpass data, with the earlier downtown bake and later corridor passes described below. | © OpenStreetMap contributors, <https://www.openstreetmap.org/copyright> | ODbL 1.0 (attribution required, "© OpenStreetMap contributors") | 2,030,842 |
| `map/metro.json.gz` (connected roads, district extents, mapped and supplemental plots, dimensions and building classes, derived with `tools/atlanta-metro/` from [Geofabrik Georgia](https://download.geofabrik.de/north-america/us/georgia.html), OSM data through 2026-12-21 21:22 UTC, MD5 `1f83c17022837e246226c642a48d37dc`) | © OpenStreetMap contributors, <https://www.openstreetmap.org/copyright> | ODbL 1.0 (attribution required: "© OpenStreetMap contributors") | 959,283 |
| `map/homes.json.gz` (outlines of houses and garages in Virginia-Highland, Inman Park, Little Five Points, Druid Hills and Ansley Park as boxes with wings, and the shapes of the houses in `city.json`; five Overpass queries of 2026-12-23, reduced by `tools/atlanta-metro/homes.mjs`; no names or addresses; the gardens in it are worked out from the gaps) | © OpenStreetMap contributors, <https://www.openstreetmap.org/copyright> | ODbL 1.0 (attribution required: "© OpenStreetMap contributors") | 67,076 |
| `map/terrain.bin.gz` (the height of the ground under the whole map: a 20 m grid downtown, 40 m beyond, in decimetres) | Terrain Tiles (Mapzen / Tilezen, on the AWS Open Data registry), <https://registry.opendata.aws/terrain-tiles/>; over Georgia they carry the U.S. Geological Survey's 3D Elevation Program (3DEP). Read, smoothed, freeways and quarries filled in, and packed by `tools/atlanta-metro/terrain.mjs` | Public domain (USGS); attribution asked for: "Elevation data courtesy of the U.S. Geological Survey" | 207,999 |
| `map/sites.json` (roadside stores under invented names, placed by `samples/atlanta-drive/tools/place-stores.mjs` near businesses of the same kind in the same Geofabrik extract; `tools/atlanta-metro/pois.json` holds those positions without names) | © OpenStreetMap contributors, <https://www.openstreetmap.org/copyright> | ODbL 1.0 (attribution required: "© OpenStreetMap contributors") | 8,816 |

Atlanta Drive combines the two maps during loading. The outer roads are shortened for play, with simplified
junctions and stand-in buildings. Google Maps was used for a visual check of relative locations only.
The game contains no Google imagery, tiles or road coordinates.

### Downtown data

The first 2.8 km square used the Overpass API on 2026-11-28. The Connector's missing
covered roads were restored from the same source on 2026-12-06. The current file
also includes the eight additions to the original square listed in
`samples/atlanta-drive/area.json`. The `--add` bake and junction edits are described in
`docs/cities/atlanta.md`. The build also serves a lossless gzip copy as `map/city.json.gz`.

The original downtown bake was made on an earlier branch (`claude/bold-carson-l82pl1`) together with street-detail keys (`crossings`,
`kerbs`, `entrances`, `pois`) that nothing on this branch reads. They were taken out once, when the file was copied
here (a one-off: `JSON.parse`, delete those four keys, `JSON.stringify`); every other byte of data is the bake's, except the heights made from `building:levels`, re-derived in place with
`levelHeight` from `tools/bake-map.mjs` (2026-12-06), and the parking aisles and drive-throughs taken out (the bake's rule
since then).
The page changes the map once more as it loads (`prepareAtlanta` in `samples/atlanta-drive/dress.js`), in memory
only: the bake skips covered ways, so the Downtown Connector stopped short on both sides of the Baker Street /
Piedmont Avenue overpasses; each gap is joined with a straight piece of the same carriageway. It also adds tree
points along the streets and the Connector's verges (invented placement, no data).

Atlanta has no coastline, so `land` is empty (the engine reads that as "all land"), and there is no `farland.json`.
The ground has its real shape (`map/terrain.bin.gz`; height 0 of the game is 250 m above sea level): Peachtree Street
runs on its ridge at about 328 m and the Downtown Connector some 30 m lower. Three things are made for the game: the
elevation tiles show the freeways' cuttings, which the game digs itself, so the ground is filled in along them; the
quarries are filled; and heights are eased to 45 % outside the city, where distances are shortened too, so that no hill
is steeper than the real one. Stone Mountain is a model of its own on level ground.

## Made in this repository

| File | What | Licence | Bytes |
|---|---|---|---|
| `map/designs.json` | One design per real building for 70 buildings of Peachtree Street from Ellis Street to Five Points and the Fairlie-Poplar district (era, wall, colour, windows, ground floor, top, ornament, condition, confidence, source and a line on the building), written for this repository in its own words from the pages each record names (`url`: National Register nominations, encyclopedias, openly licensed photos on Wikimedia Commons; facts only, no text or picture taken from them) and the map's tags (ENGINE.md "Building designs"); keyed by `map/city.json`'s names and positions | ODbL 1.0 for the keys ("© OpenStreetMap contributors"), MIT (the repository licence) for the designs | 32,413 |
| `trees/leaf-cards.webp` | Branches of willow oak, water oak and southern magnolia (seven sprays of leaves each) and of loblolly pine (a flat bough of needle brushes) (2 x 2 tiles of 560 px) and a bark strip (1280 x 1120, WebP with alpha), modelled and rendered in Blender by `tools/blender/vegetation/leaf_cards.py` (rebuild: `blender -b --factory-startup -P tools/blender/vegetation/leaf_cards.py`); no photographs or downloaded material; made in this repository (https://github.com/BrandeisPatrick/web-engine) | MIT (the repository licence) | 355,774 |
| `signs/` (`signs-2048.webp`, `signs-2048-a.webp`, `signs-1024.webp`, `signs-1024-a.webp`, `signs.json`) | The sign atlas: Atlanta's invented brand and place names and their logos (`samples/atlanta-drive/names.json`, `samples/atlanta-drive/logos.js`), drawn by `tools/sign-atlas.mjs` (rebuild: `node tools/sign-atlas.mjs --city atlanta`) with `tools/logo-draw.mjs` from each logo's own vector paths and the machine's system fonts, for desktops and phones (with each brand's band, blade panel and neon tubes; the colour and its alpha), and the index of its cells and brands; no real names, logos or downloaded material; made in this repository (https://github.com/BrandeisPatrick/web-engine) | MIT (the repository licence) | 289,884, 230,200, 124,414, 72,526, 55,149 |
