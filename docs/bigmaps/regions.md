# Region files: the map as a small index plus regions (package P3)

**Status, 9 December 2026:** the format, the splitter (`tools/split-map.mjs`) and the loader
(`src/world/MapRegions.js`) are built and checked on the four baked cities (`test/map-regions.mjs`). Nothing reads
them in a game yet: MapWorld still loads one `city.json`. The last section says what wiring it in will need.

A city is one baked `city.json` today: Atlanta's is 1.9 MB (0.52 MB gzipped) for 14 km2. A 150 km2 map would be
about 20 MB, a 700 km2 one about 96 MB, against a phone's 10 MB download for everything. Split into regions, a drive
downloads a small index first, then the regions near the car as it comes.

## The format

**The grid.** Regions are squares of 1,024 m (4 x 4 of the 256 m sectors, ENGINE.md "Sectors") in the bake frame
(x east, z south, metres from the map's centre), keyed `i_j` with `i = floor(x / 1024)`, `j = floor(z / 1024)`.
A map's files: `<dir>/index.json` and `<dir>/regions/<i>_<j>.json`, one per region that holds anything.

**A region file** is a piece of `city.json`: `i`, `j`, the layers it holds under their city.json names (`buildings`,
`roads`, `parks`, `trees`, ...) and `ids`, each layer's ids in the same order. A feature's id is its index in the
city.json layer (stable for a bake: the same feature has the same id in every region that lists it). Ids are stored
as differences (the first id, then the step to each next: they ascend), so a region's ids cost a few bytes each.

**What goes where.**
- A point (tree, signal, lamp, poi, station) goes to the region it stands in.
- A line (road, rail, elevated track, platform) goes to every region one of its segments crosses; a ring (building,
  park, car park, plaza, water, land, pier, land use, facility ground) to every region an edge crosses or that lies
  inside it. The loader keeps one copy by id.
- The main roads (motorway, trunk, primary: far traffic and the corner map) go to the index only, once.
- A feature that touches more than 3 x 3 regions (wider than about 2 km) goes to the index only, once: listed in each
  region it would be paid for each time. The four maps have eight: Atlanta's three land-use areas (one "yard" is
  11 x 18 km, 90 km2, kept whole by the bake because it touches the outline; alone it would have been 137 copies,
  5.2 MB) and the land rings of the coast, two in Chicago, two in Miami, one in New York.
- The outline and the records along it (`charted`, `parts`, `starts`, `ends`) and every field that is not a list
  (`v`, `center`, `bounds`, `outer`, `ground`, ...) go to the index as they are.

**The index** (`index.json`):

| Field | What it is |
|---|---|
| `format`, `v` | `"map-regions"`, 1 |
| `region` | 1024: a region's side in metres |
| `frame` | `center` (lat, lon), axes and units, the projection (`x = (lon - lon0) R cos(lat0)`, `z = (lat0 - lat) R`, R 6,378,137 m: `tools/bake-map.mjs`) |
| `map` | city.json's fields that are not layers, as they are (the outline, parts, starts, ends, bounds, outer, ground, ...) |
| `layers` | each layer's item count, in city.json's order (the ids run from 0 to it) |
| `global` | shaped as a region: the main roads and the wide features |
| `regions` | `{ "i_j": { n: { layer: count }, b: bytes, gz: gzipped bytes } }`, every region that has a file |
| `far` | a box per building for the far city: integer columns (below) |

**The far boxes** are FarBuildings' own: the splitter runs `FarBuildings.add` on the game's footprint
(`BuildingBuilder.footprint`, on flat ground), so a box is the footprint's smallest enclosing rectangle shrunk to its
area, from its foot (`-1`, or the min height) to its top. Columns, all the map's boxes region by region: `cells`
(`{ "i_j": count }`), `i` (the building's id, as differences), `x`, `z` (whole metres from the region's corner), `w`,
`d`, `h`, `y` (whole metres), `a` (yaw in hundredths of a radian, 0 to PI: a box turned half a turn is the same box),
`t` and `m` (the building's type and material, indices into `types` and `materials`, 0 for none: what a far colour
needs without the building's own record). Whole metres are about a pixel at the 450 m where a phone's far city
starts. One column per field over all the map's boxes gzips best of the layouts tried (Atlanta: 40 KB, against 43
by region and 45 as base64 typed arrays).

## The splitter

```bash
node tools/split-map.mjs --map samples/public/atlanta/map/city.json --out <dir>   # index.json and regions/
node tools/split-map.mjs --map samples/public/atlanta/map/city.json --tile 2x5    # sizes only, the map 2 x 5 times
```

It prints the index against the city.json (raw and gzipped, part by part), the regions' sizes and the first download:
the index and the regions within 1.5 km of the map's first start. `--tile NxM` repeats the map side by side, its
box and 100 m apart (off the region grid, so gzip finds no copy to repeat), for the sizes of a larger map at the
same densities. `splitMap(city)` is exported: `{ index, regions: Map<key, JSON text> }`. Do not commit the four
cities' region files: they would repeat the maps (the test writes them into a temporary folder).

## The loader

`src/world/MapRegions.js` (its header is the reference):

```js
const map = await MapRegions.open(url, (u) => fetch(u).then((r) => r.json()));  // any load(url): Node reads files
await map.need(x, z, radius);       // the regions whose square comes within radius of (x, z), bake frame, in parallel
map.near(x, z, radius);             // those keys, nearest first;  map.get(key): one region
map.keepNear(x, z, radius);         // drop the loaded regions farther away;  map.drop(key)
const ids = {}, data = map.assemble(ids);   // city.json-shaped: what is loaded, a feature once, in id order;
                                            // ids[layer]: each item's id (its index in the whole map's layer)
const far = map.far();              // { n, id, x, z, w, d, yaw, y0, h, t, m, types, materials }: typed arrays
```

- A region is fetched once: a second `need` or `get` while it loads waits for the same fetch; a region dropped while
  it loads is let go of when it lands.
- `assemble()` places every feature by its id, so the result does not depend on the order regions were loaded or
  dropped in: the same regions give the same data. With every region loaded it is the city.json, deep-equal.
- It returns the loader's own objects. `prepareMapData` shifts coordinates in place: give it a copy
  (`structuredClone(map.assemble())`), or the next assembly comes out shifted.

## Sizes (measured 9 December 2026)

| City | city.json | index | index share | regions | a region, gzipped (median, largest) | first download |
|---|---|---|---|---|---|---|
| Atlanta | 1,884 KB (520 gz) | 267 KB (76 gz) | 14.2 % raw, 14.6 % gz | 49 | 4.2, 55 KB | 366 KB gz (13 regions) |
| Chicago | 1,350 KB (373 gz) | 136 KB (35 gz) | 10.1 %, 9.4 % | 21 | 3.3, 75 KB | 411 KB gz (13) |
| Miami | 448 KB (136 gz) | 79 KB (22 gz) | 17.7 %, 16.0 % | 55 | 0.9, 30 KB | 169 KB gz (13) |
| New York | 641 KB (160 gz) | 115 KB (31 gz) | 17.9 %, 19.2 % | 6 | 34, 53 KB | 195 KB gz (6) |

- **Atlanta's index**, 76 KB gzipped: the far boxes 40 (4,942 buildings, 8 bytes each gzipped), the global features 27
  (the 401 main roads 9, the three wide land-use areas 17), the outline and its 274 ends 7, the regions table 1.
  Miami and New York are small maps with many buildings for their roads, so the far boxes weigh more there. Chicago,
  Miami and New York have no `starts`: their first download is counted round the centre.
- **The regions** hold 11 % more than the city.json (2,081 KB against 1,884 raw, 580 against 520 gzipped): the
  features that cross a border, listed in each region. A whole drive across Atlanta downloads 656 KB gzipped instead of
  520; a drive that stays in one part downloads less.
- **150 km2** (Stage A, Atlanta's densities): Atlanta tiled 2 x 5 (140 km2 charted) has an index of 2.7 MB, 573 KB
  gzipped, tiled 3 x 4 (168 km2) 3.2 MB, 694 KB gzipped: about **2.9 MB, 620 KB gzipped at 150 km2**, under the
  1.5 MB target. The tiling repeats Atlanta's 90 km2 yard and its ends in every copy, so it overstates them; scaling
  Atlanta's index part by part instead (the far boxes, main roads and wide areas by area, the outline by its length)
  gives 760 KB gzipped, the upper bound. The first download at 150 km2, the index and the 14 regions within 1.5 km of
  the start, is about 0.95 MB gzipped (905 KB tiled 2 x 5, 1,026 KB tiled 3 x 4), under Stage A's 1.5 MB; each region
  after it is at most 60 KB gzipped at Atlanta's densities (Chicago's densest, in the Loop, 75 KB), against the
  plan's 150 KB.
- What grows with the area in the index is the far boxes (about 2.9 KB gzipped a km2) and the main roads (0.7 KB a
  km2). At 700 km2 the index would be near 3 MB gzipped: Stage B needs the far boxes per region too (a far region's
  boxes loaded as the car comes, at a coarser grid), not in the index.

## The checks

`test/map-regions.mjs` (in `npm test`), on the four cities: split, then every region assembled is the city.json,
deep-equal; three load orders, and half the regions in two orders, give the same; a region dropped is as if never
loaded, and loaded again gives the same; `keepNear` drops the right ones; the largest region loaded alone holds every
point and every road vertex in its square, each under its id; `need` twice at once fetches each region once, and a
region dropped while it loads stays out; the far boxes are FarBuildings' within 0.5 m and 0.005 rad; the CLI's files,
read from a temporary folder, assemble to Atlanta's city.json; Atlanta's index under 15 % of its city.json.

## Wiring into MapWorld: what it will need

1. **The load.** `MapRegions.open(index url)`, then `need()` round the start: the index's `starts` give its place
   before any road is loaded, so the spawn search (`findSpawn`) runs on the regions round it. MapWorld takes the
   result as `data.map` today; it must take a copy (`prepareMapData` shifts in place, see above).
2. **Ids, not positions.** With part of the map loaded, a building's place in `data.buildings` is not its id. What
   MapWorld keys by index (the far city's ids, the tiles' building lists, each building's seed `mulberry32(hashStr(n)
   ^ i * ...)`) must use `assemble(ids)`'s ids, or a building changes its look when a region before it loads.
3. **Whole-map passes.** `prepareMapData` merges short road splits and narrows side-by-side roads over the whole list,
   and the road network finds junctions, decks and the cutting from every road. On part of the map the same road can
   come out differently at a region's edge, depending on what is loaded next to it. Either those passes move into the
   bake (so the runtime has nothing whole-map left), or a sector is built only once the regions round it (one ring)
   are loaded, so it always sees the same neighbours.
4. **The far city from the index.** `far()` gives every box without the buildings' records; FarBuildings needs a way
   to add a box as it is (today `add` takes a footprint) and a far colour from `t` and `m` (today `farColour` runs the
   style on the whole record).
5. **Dropping.** Regions are dropped by distance (`keepNear`) once the sectors built from them are dropped
   (sector-streaming-2); the main roads and the wide features stay, as they are in the index.
6. **The other files.** `terrain.json` and `farland.json` are one file each, over the outer box; at 150 km2 they need
   the same split (by the same keys).

## Choices and their reasons

- **Whole features, not clipped ones.** A crossing feature is repeated, not cut at the border, so a region alone has
  every feature that touches it as the city.json has it, and assembly gives the city.json back exactly. The cost is
  11 % on Atlanta; the wide rule keeps the few large areas from costing more.
- **The main roads in the index only, not light copies.** They are what every region and the far traffic need; held
  once, they cost the index 9 KB gzipped for Atlanta and nothing in the regions.
- **JSON, not a binary format.** Gzipped JSON per region is small enough, and parse time is not the limit (the
  plan's call); the far boxes are the only typed data, decoded into typed arrays by `far()`.
- **The bake's land use.** The 90 km2 yard is kept whole because it touches the outline, and the game reads land use
  only on charted land: a bake that cut land use there (with a margin) would shrink or remove the wide areas, 17 of
  Atlanta's 76 KB gzipped index.
