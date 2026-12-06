# Chicago drive: asset credits

Everything here is used by `samples/chicago-drive/`. The elevated railway (the "L"), its steel and rivet maps, the
sky and the grade are generated in code (no files).

## Map data
| File | Source | Licence | Bytes |
|---|---|---|---|
| `map/city.json` | © OpenStreetMap contributors, baked by `tools/bake-map.mjs --lat 41.8825 --lon -87.6297 --size 1600 --outer 5000 --bridge-ext 0,0` from the Overpass API (2026-12-06), then edited by `samples/chicago-drive/tools/bake-lake-el.mjs --map=<it> --cache=<the bake's --cache>` from the same responses: the river and Lake Michigan as water (land polygons), the Lake Street bridge put back, Lower Wacker Drive's one street-level piece dropped, the elevated railway tracks (`el`); the heights made from `building:levels` re-derived in place with `levelHeight` from `tools/bake-map.mjs` (2026-12-06) and the parking aisles and drive-throughs taken out (the bake's rule since then) | ODbL 1.0 (<https://www.openstreetmap.org/copyright>) | 661339 |
