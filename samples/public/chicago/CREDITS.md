# Chicago drive: asset credits

Everything here is used by `samples/chicago-drive/`. The elevated railway (the "L"), its steel and rivet maps, the
sky and the grade are generated in code (no files).

## Map data
| File | Source | Licence | Bytes |
|---|---|---|---|
| `map/city.json` | © OpenStreetMap contributors, baked by `tools/bake-map.mjs --lat 41.8825 --lon -87.6297 --box -800,-1100,1500,1750 --outer 5000 --bridge-ext 0,0` from the Overpass API (2026-12-06), then edited by `samples/chicago-drive/tools/bake-lake-el.mjs --map=<it> --cache=<the bake's --cache>` from the same responses: the river, the harbours and Lake Michigan as water (land polygons; the lake shore is the lake's OpenStreetMap water area), the Lake Street bridge put back, Lower Wacker Drive's one street-level piece dropped, the elevated railway tracks (`el`) (rebaked 2026-12-06 with the bake's level heights, parking-aisle rule and edge rule, and grown from the 1.6 km square to the lakefront, Grand Avenue and Roosevelt Road) | ODbL 1.0 (<https://www.openstreetmap.org/copyright>) | 1389264 |
