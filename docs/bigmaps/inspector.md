# The map inspector and the must-keep check

Two tools for building larger maps. The inspector shows a whole map with its problems on one screen. The must-keep
check judges a city's must-keep list on its baked map. The real map is a reference; the design simplifies, merges or
drops where the data and sense disagree ([world standard, rule 0](../WORLD_STANDARD.md)); the must-keep list says what
the design must not lose. (Notes for the bigger-maps work; they go into MAP_GUIDE.md when it is merged.)

## The inspector: `/dev/map-inspect.html`

```bash
npm run dev    # then open http://localhost:5190/dev/map-inspect.html?city=atlanta
```

A 2D drawing of the baked `city.json`, north up, in the bake frame (x east, z south, metres from the map's centre):

| Layer | What it shows |
|---|---|
| Roads | four toggles: freeways (orange), main roads (pale yellow), streets (white), service roads and paths (tan); decks cased dark |
| Buildings, Areas | footprints (60 m and taller darker); parks, car parks, plazas, water |
| Outline | the charted outline, the land outside it as paper |
| Parts | the parts of the city's `area.json` (dashed rings and circles, corridors as a band of their driven width) |
| Ends, Starts | where roads leave the outline (a tick pointing out, freeways orange) and the named starts |
| Landmarks | the hand-built buildings of `<city>/landmarks/landmarks.json`, a circle of their footprint |
| Regions | the 1,024 m grid in the bake frame (region `i,k` = `floor(x / 1024), floor(z / 1024)`), each region's drivable road km, buildings and areas (counted in the page by midpoint or centroid), and its bytes when a region index is there |
| Must-keep | the city's must-keep list judged by the check below: green kept, red not kept, purple planned; a road item draws the road's pieces, a connection the drive it found |
| Issues | with `?issues=`, a pink marker for each issue |

Move with a drag, the wheel or a pinch; the arrow keys or WASD step, `+` and `-` zoom, `0` fits the map. A click shows
the bake coordinates with a button that copies `x,z`, a link to the same place on the real map, whether it is
charted, the nearest drivable road (name, class, one-way, deck, lanes, distance) and the region's numbers. A click on
a must-keep mark or an issue shows that instead; a must-keep item in the panel's list zooms to it. On a phone the
panel starts closed (the Layers button opens it).

URL options:

| Option | What it does |
|---|---|
| `?city=atlanta` | `atlanta`, `chicago`, `miami` or `nyc`: the map is `samples/public/<city>/map/city.json`, the parts and the must-keep list come from the city's page folder (`samples/atlanta-drive/area.json`, `must-keep.json`) |
| `&map=<url>` | any other `city.json`, such as a new bake before it has a page: `&map=/@fs/<absolute path>` |
| `&issues=<url>` | a JSON from a check: every object in it with an `at` of `[x, z]` or `"x,z"` becomes a marker, labelled by its `t`, or by its key, name, class, reason and length. `map-vs-osm.mjs --json` and `must-keep.mjs --json` write such files (map-vs-osm's roads the map edits drop on purpose are left out). A file anywhere: `/@fs/<absolute path>` |
| `&regions=<url>` | the region splitter's `index.json` (default `<city>/map/regions/index.json`, read when it is there). Read loosely: its `regions` (or `cells`) as a list of `{ i, k }`, `{ key }` or `{ file }` entries naming the region, or an object keyed `"i,k"`, each with `bytes` (or `size`) and optionally `gz` |
| `&view=x,z,metres` | the centre and the width shown |

A typical loop: run a check with `--json`, open the inspector with `&issues=` on that file, click a marker, copy its
`x,z`, look at the place in the game or on the real map, fix, run again.

`node test/browser/map-inspect.mjs [--city=atlanta] [--size=3440x1440] [--query=issues=/@fs/...]` takes its picture
(`test/browser/out/map-inspect/<city>.png`) through `tools/checks/lib.mjs` `openPage`, then lays the page out at a
phone's size and checks the canvas and the panel fit. It needs Chrome: on a shared machine it goes through the GPU
lane.

## The must-keep check: `tools/checks/must-keep.mjs`

```bash
node tools/checks/must-keep.mjs atlanta                    # the city's samples/<page>/must-keep.json on its map
node tools/checks/must-keep.mjs path/to/city.json --list=samples/atlanta-drive/must-keep.json --json=issues.json
```

One line per item, `PASS`, `FAIL` or `SEEN` (planned, not judged) with the reason, then a summary; exit code 1 when
an item is not kept. `--json` writes the items not kept as issues for the inspector. It needs no browser and runs in
a fraction of a second. `test/must-keep.mjs` (in `npm test`) holds Atlanta's list and fails when a named road is
taken out of a copy of the map.

It reads the baked file as the bake and the map edits leave it, as `draw-map.mjs` and `map-vs-osm.mjs` do (not the
game's load-time preparation: Atlanta's joins no gap today).

### The list: `samples/<page>/must-keep.json`

```json
{
  "about": "where the list comes from, what is left to the eye",
  "roads": [{ "id": "R4", "says": "...", "name": "Capitol Avenue", "class": "secondary", "at": [[254, 2083]], "within": 15,
              "deck": false, "crosses": "Ralph David Abernathy Freeway", "oneway": "n" }],
  "connections": [{ "id": "R16", "says": "...", "from": [1134, 548], "via": [[x, z]], "to": { "road": "...", "at": [1400, 58], "within": 30 },
                    "classes": ["motorway"], "names": ["Peachtree Street"], "max": 750, "both": true, "planned": "why it is not there yet" }],
  "places": [{ "id": "S1", "says": "...", "kind": "building", "at": [290, -2948], "height": 225, "within": 40 }]
}
```

Every item has an `id` (the number in the city's design document, so a failure leads back to the reason it is kept)
and `says`. Places are `[x, z]` in the bake frame.

- **roads**: a road of that `name` is in the map (a name matches the map's name alone or with more words after it:
  `10th Street` matches `10th Street Northeast`, not `West 10th Street`), of one of the `class` list when given. With
  `at`, the road passes within `within` m (15, the design document's "as mapped") of each place, and there: `deck`
  true or false (a deck in the data or not), `crosses` another road's name with no junction (over or under it, as a
  deck or over a cutting: a street over Atlanta's sunken Connector has no deck in the data), `oneway` toward `n`, `s`,
  `e` or `w`.
- **connections**: a car drives from `from` to `to`, through the `via` places in order, on the road graph: a node at
  every point of the drivable roads (the classes traffic drives and their ramps; no service roads, no paths), roads
  joined where they share a point, one-way roads one way. An end is a place (the road pieces within 15 m of it), a
  road's name (every point of that road), or `{ road, at, within }` (that road near that place). `classes` or `names`
  keep the drive on those roads (the end's own road may differ). `max` is the longest drive allowed in metres,
  `both` drives back too. The drive found is drawn in the inspector.
- **places**: `kind` is `building` (a building of at least `height` m whose footprint holds the place or whose
  centre is within `within` m, 40), `park` or `water` (the place lies inside one), `open` (no building within `radius`
  m), `start` (a start of that `name`), or `charted` (inside the outline: a viewpoint, or a landmark not modelled yet).

`planned` (true or the reason) marks a design target the map does not have yet: judged and printed as `SEEN`, not
failed. When a planned item is there, the line says so and the mark should go.

### Atlanta's list today

`samples/atlanta-drive/must-keep.json` holds 75 items from section 1 of [docs/cities/atlanta.md](../cities/atlanta.md):
27 roads, 22 connections, 26 places. 69 are kept and 6 are planned:

| Item | Why it is not there yet |
|---|---|
| R6 | The stage 1 off-ramp from the Connector southbound to Williams Street 90 m north of North Avenue is not in the map; southbound traffic leaves at (-6, -958) in the core |
| R16 | The new link from the Connector's exit to Freedom Parkway is not built: the drive is 1409 m through downtown streets against 750 |
| L4 | The triangle inside the parkway's fork is grass pieces, ponds and car parks in the map, not one park |
| S1 | Midtown's tallest tower is a 197 m record (50 levels): the pyramid top is not in its height (225 m wanted) |
| S3a | A 211 m tower at Peachtree and 14th Street is a 156 m record (40 levels) |
| S3b | At the 200 m tower's place the record is a 51 m block: the tower is missing or lower |

Left to the eye or to other checks: R1's centre line every 100 m, R2's clear height, L5 (the cutting: the bridges
gate), L7 (trees over the houses), L8 (no track in Midtown: the rail gate), P1 (the grid's angles), S6 to S9 (views,
checked only for their viewpoints being charted) and F1 to F8 (by eye). Backdrop outside the outline, so not in
`city.json`: L2 (the park's lake), L9, S10 and S14.

### A new city's list

Write the must-keep items in the city's design document first (what a driver would miss, with a test each), then put
the ones a machine can judge into `samples/<page>/must-keep.json`. Find positions by clicking in the inspector (Copy
x,z), and a road's map name in the click's "nearest drivable road". Run the check; for each failure decide whether the
list is wrong (a name, a place a few metres off, a road the map names differently along its length, such as the
Connector becoming Northeast Expressway north of 14th Street) or the map is: fix the map, or mark the item `planned`
with the reason.

## Once the region files and `?at=` exist

- The inspector reads the splitter's index for each region's bytes now; with region files it could load them
  instead of `city.json` and show what a car at a place would have loaded (the regions within reach, their total).
- With the game accepting `?at=x,z`, the click box gets a "drive here" link that opens the city at that place, and
  each issue and must-keep failure can open the game where it is.
- `must-keep` can join `map-check.mjs`'s gates as one entry (its lines are already `PASS` / `FAIL` / `SEEN`).
