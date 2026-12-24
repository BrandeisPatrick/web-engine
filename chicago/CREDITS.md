# Chicago drive: asset credits

Everything here is used by `samples/chicago-drive/`. The elevated railway (the "L"), its steel and rivet maps, the
sky and the grade are generated in code (no files).

## Map data
| File | Source | Licence | Bytes |
|---|---|---|---|
| `map/city.json` | © OpenStreetMap contributors, baked by `tools/bake-map.mjs --lat 41.8825 --lon -87.6297 --box -800,-1100,1500,1750 --outer 5000 --bridge-ext 0,0` from the Overpass API (2026-12-06), then edited by `samples/chicago-drive/tools/bake-lake-el.mjs --map=<it> --cache=<the bake's --cache>` from the same responses: the river, the harbours and Lake Michigan as water (land polygons; the lake shore is the lake's OpenStreetMap water area), the Lake Street bridge put back, Lower Wacker Drive's one street-level piece dropped, the elevated railway tracks (`el`) (rebaked 2026-12-06 with the bake's level heights, parking-aisle rule and edge rule, and grown from the 1.6 km square to the lakefront, Grand Avenue and Roosevelt Road; on 2026-12-06 its roads under a deck, railway or building (`u: 1`) were added, the streets the old fit had cut to fewer lanes restored, the buildings over them raised and the expressways flagged (`ex: 1`), from the bake's own road step (`bakeRoads`) on the Overpass roads of the same box fetched that day, fitted with `tools/fit-roads.mjs`'s rules to those records only; then the same way the streets the own-street rule keeps: Illinois Street, Hubbard Street, Grand Avenue and Rush Street under the Michigan Avenue deck and Post Place under Wacker Drive) | ODbL 1.0 (<https://www.openstreetmap.org/copyright>) | 1,391,416 |
