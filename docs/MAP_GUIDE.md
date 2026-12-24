# Extending a map, or adding a city

A city's map is real OpenStreetMap data baked into one `city.json`, fitted to the
[world standard](WORLD_STANDARD.md), then designed where the data and sense disagree. Every fault the four-cities
round paid for came back from one of those three stages, and most of them came from the round's own tools, not from
the data. This page is the order to work in when a map grows or a city is added, with the gate that must pass
before the next step. The checks themselves are listed in [CHECKS.md](CHECKS.md).

The one command for the gates that need no browser:

```bash
npm run map:check -- atlanta                       # a city by name
npm run map:check -- path/to/new-area/map/city.json   # any baked map, before it has a game page
```

It prints each gate as pass, fail or seen (printed, not judged yet for this city), with
the first places in bake-frame coordinates (x east, z south, metres from the map's centre), and exits 1 when a
judged gate fails.

## The pipeline

### 1. Choose the box, and what it costs

- A city is a centre (`lat`, `lon`) and a box around it in metres (`--size` for a square, `--box minX,minZ,maxX,maxZ`
  for a rectangle). **To extend a map, keep the centre and grow the box.** Every bench pose, drive route, shot list
  and map edit is written in bake-frame coordinates; a new centre moves all of them. Chicago grew from a 1.6 km
  square to x -800..1500, z -1100..1750 around the same centre, and its spawn and bench poses stayed put.
- Take what a driver expects of the place (Chicago: to the lake, Grant Park, Roosevelt Road), not a round number.
- A larger area costs against the city's budgets in `bench/budgets.json` (per view: frame ms, draw calls, triangles,
  JS heap, downloaded MB; the standard is a steady 30 frames a second: desktop 20 ms / 500 draws / 3.5 M triangles /
  600 MB / 60 MB, phone 5 ms / 300 / 1.3 M /
  350 MB / 10 MB). Chicago's enlargement doubled its map download (0.74 to 1.39 MB) and put its phone elevated-line
  view at 1.27 M triangles of the 1.3 M ceiling. Estimate it before baking: buildings and roads scale with the area,
  the near detail (trees, roadside, the car) does not.

### 2. Bake from OpenStreetMap

```bash
node tools/bake-map.mjs --lat 33.7606 --lon -84.3905 --box -1400,-1400,1400,1400 \
  --out samples/public/<city>/map/city.json --dry-run      # the plan; drop --dry-run to bake
```

**Without the Overpass servers, or for tens of km2,** the same bake reads a downloaded extract (BBBike has the large
cities, Geofabrik the states). A whole city bakes in a minute, and every tool that asks Overpass takes the same file:

```bash
python3 -m venv <scratch>/osm && <scratch>/osm/bin/pip install osmium
curl -o <scratch>/Miami.osm.pbf https://download.bbbike.org/osm/bbbike/Miami/Miami.osm.pbf
<scratch>/osm/bin/python tools/osm-extract.py <scratch>/Miami.osm.pbf <scratch>/miami.ndjson.gz --bbox <south,west,north,east>
OSM_EXTRACT=<scratch>/miami.ndjson.gz node tools/bake-map.mjs ...     # the box: at least the map's `outer` square
```

What the bake keeps and drops (`tools/bake-map.mjs`): roads of every class, clipped to the box; through roads under
something (tagged covered, tunnel or below ground) are kept as ground road when the run is short (`COVERED_RUN`,
300 m), met by a road under nothing at every end and not a lower deck (a road under a station or a street deck),
while real tunnels and lower street levels are left out (the game has one street level); car-park aisles and
drive-throughs are dropped as roads, the aisles kept on their car parks (rows of bays, standard 1.9); a street's bike
lanes (`cycleway`, standard 1.8) go on its way as `bk`; parks include greenery and shrubbery; buildings whose centre is
within 30 m outside the box are kept, with a height from `height` or from `building:levels` (3.2 m a level to the
8th, 4.05 m above); rail and metro track outside tunnels (a track above the ground keeps its layer, `ly`; an end where it goes under is marked, `pt`); the bake then runs step 3 itself. The data is OpenStreetMap's: keep its
credit in the city's `CREDITS.md`.

To bring an existing map up to a newer bake without moving a road, re-bake its ground layers in place:

```bash
node tools/bake-map.mjs --update samples/public/<city>/map/city.json --cache <a scratch folder>
```

It reads the map's own centre and box, re-bakes its parks, car parks (with their aisles), plazas and land use (`uses`:
what the bare ground is, standard section 8) and its tracks (`rail`: rule 2.1d's layers and portals), puts the bike
lanes on the roads that run along the freshly baked ones, fits the roads that widened between the buildings
again and takes the streets' sidewalks out to the building line (standard rule 1.9); roads, buildings and map
edits stay. Atlanta and New York were updated this way on 7 December 2026 (their land use on 8 December, Atlanta's tracks too); run
`map:check` after it, as after a bake.

#### Shapes: growing a map past its box

A map grows by **parts** drawn round what a driver needs, not by a bigger box. They live in
`samples/<city>-drive/area.json` (Atlanta's: [docs/cities/atlanta.md](cities/atlanta.md) section 2), in bake-frame
metres:

```json
{ "parts": [ { "name": "Core", "kind": "core" },
             { "name": "Midtown", "kind": "district", "ring": [[60, -1385], [843, -1385], [40, -1700]] },
             { "name": "Downtown Connector", "kind": "corridor", "ref": "I 75;I 85", "line": [[436, 1400], [22, -1190]], "drive": 120, "backdrop": 500 },
             { "name": "I-20 interchange", "kind": "district", "circle": [60, 1800, 420] } ],
  "starts": [ { "name": "Downtown", "p": [1155.5, 650], "h": -0.046 } ] }
```

- `core`: the map's box (`--box` / `--size`). A `district` is a `ring` or a `circle` `[x, z, r]`.
- A `corridor` is every point within `drive` m of its centre lines, fetched in two passes: first the highway's own main
  carriageways (`ref`, several apart by `;`; motorway to secondary, no ramps) that run along the drawn `line` between its
  ends, then the 900 m pieces along them. Where none of them runs near the drawn line (a corridor that turns down
  another street), the drawn line is the centre. `backdrop` is read by nothing yet.
- `starts`: named places to start, `h` the spawn heading (0 faces -Z, positive turns left).
- `covered` (beside `parts`): names of roads whose covered stretches are kept however long, on the ground: a shore drive
  under a park or a hospital that is no real tunnel for the game (New York: `["FDR Drive"]`). Without it a covered run
  over 300 m is left out.

```bash
node tools/bake-map.mjs --lat ... --lon ... --box ... --area samples/<city>-drive/area.json --out <city.json>  # a fresh bake of the whole
node tools/bake-map.mjs --area samples/<city>-drive/area.json --add samples/public/<city>/map/city.json         # stitch the new parts onto a baked map
```

`--area` bakes the union of the parts: its outline (`charted`), and only the 900 m pieces it touches are fetched. Roads
and tracks are cut where they leave it, areas touching it are kept whole, buildings whose centre is within 30 m of it
kept. `--add` is how a map grows: its roads, buildings, edits and every coordinate stay as they are, byte for byte
(but one: where its edge cut a way under 0.5 m short of a junction, that end moves onto the junction, so no piece is
left shorter than a road's mitre); the parts are baked outside its charted area (its outline, or its box for a map baked without `--area`); a way the
map cut at its edge goes on from that cut point (a new piece whose end on the edge meets no way of its class there,
because an edit dropped it, is left out); the new roads are fitted between the new buildings and the map's own (the
map's own are not raised). Run it again with more parts to grow further; with nothing new it changes nothing. Where the
outer square must grow, a map's coast is baked again over the new one (Chicago's lake is not a coastline: empty the
map's `land`, add, then run its `bake-lake-el.mjs`). Then run its `map-edits.json` again
(`tools/map-edits.mjs`) for the new parts' edits, and the gates.

A map baked with `--area` is `city.json` v2, these fields added:

| Field | What it is |
|---|---|
| `bounds`, `size` | the box round everything charted, its longer side |
| `outer` | at least that box plus 1 km each way |
| `charted` | the outline: outer rings `[[x, z], ...]`, counter-clockwise seen from above (signed area < 0 in x, z), no holes. A map without it is charted to its `bounds` |
| `parts` | `[{ name, kind, ref? }]` |
| `ends` | where a drivable road leaves the charted area: `[{ p, h, c, n? }]`, `h` the road's heading there facing out, `c` its class, `n` its name (`tools/map-edits.mjs` writes them again after it drops ways) |
| `starts` | `[{ name, p, h }]` from `area.json` |
| `ground` | `land`, or `water` where the map has coast |

#### Facilities

Every bake (and `--update`, `--add`) keeps what the places are, beside `uses`, from the `facilities` job (OpenStreetMap
`amenity`, `shop`, `tourism`, `healthcare`, `leisure` apart from parks, `office`, `advertising`, bus stops, stations and
platforms). A kind is the tag's value (`cafe`, `supermarket`, `hotel`, `bus_stop`), the key where the value is `yes`.

| Field | What it is |
|---|---|
| a building's `f` | the kinds in it: its own tags' and those of the points inside its footprint, `["cafe", "pharmacy"]` |
| `pois` | `[[x, z, kind]]`: a point in no building (benches, bus stops, kiosks). No names: shops are brands |
| `grounds` | `[{ p, hl?, k, n? }]`: a facility's own ground of 200 m2 or more, not a building (a campus, hospital, stadium, school) |
| `stations` | `[{ p, k, m?, n? }]`: `k` `station` or `halt`, `m` the mode (`subway`, `light_rail`, `train`, `tram`) |
| `platforms` | `[{ p, a?, m? }]`: a line, or a ring with `a: 1`; bus platforms are bus stops |

A real name in `n` is data, as a building's: what a sign or the corner map shows is the game's choice, and
universities, hospitals, hotels and companies get invented names there.

**Gate:** `npm run map:check -- <city.json> --only=real-map` reads the real roads of the same box and walks each one
every 4 m. Nothing should be cut or narrowed that is not on purpose, and no freeway piece of ours should lie where
the real map has no road.

### 3. Fit the roads to the standard

`tools/fit-roads.mjs` (run by the bake; run it alone on a patched map) fits each road between the buildings: car-park
lanes and ways inside buildings out, ends trimmed at a wall, narrowed to what fits down to 4.5 m, a building a street
runs under raised, freeway shoulders narrowed beside another carriageway. A road of tertiary class and up keeps its
lanes: the building over it is raised instead. Widths come from `roadStyle()` and the table in
`src/world/standard.js`, never from a number in a tool.

**Gate:** the `standard` gate (`test/world-standard.mjs`): nothing drivable under 4.5 m paved (5 m two-way), no ramp
narrower than its section, no freeway narrower than its lanes, every motorway end meets a road or the map's edge,
no car-park lane, no building more than 1.5 m into a paved width.

Then `tools/align-roads.mjs` (run by the bake after the fit; run it alone on a map baked before it: `node
tools/align-roads.mjs <city.json>`) eases the map's corners into curves ([standard 1.13](WORLD_STANDARD.md#1-roads)):
each corner spread along its road over up to 40 to 120 m by class, the line moved at most 1 m (2 m on freeways),
junction nodes and way ends kept exactly, so the edit list still finds its ways (service ways and decks keep their
lines). It marks the map `aligned` and runs once; adding an area (`--add`) eases the new roads only. Run it before the
gates below: the road lines it draws are what the bridges, the cutting, the overlaps and the rail crossings are built
from. Where easing a road breaks a gate that no rule of the tool foresees (in Atlanta, a street and a carriageway
beside the cutting moved the heights it solves, and a ramp's eased edge lost its rails over 40 m), a `mapped` step in
the city's edit list keeps that road's route on the mapped line; the tool and the bake read the list themselves
(section 4). Gzipped, it added 8.3 % to Atlanta's map (43 KB), 3 to 4 % to Chicago's and Miami's and under 1 % to New
York's.

**Gate:** the `smooth` gate's bends (`test/road-smoothness.mjs`): no main road (motorway to tertiary) with more than
3 bends of 5 degrees in a metre per km; links, streets and the notches are printed.

### 4. Design by logic: a rule first, an edit only where no rule fits

The real map is the reference, not a list of ways that must each be built ([standard, rule 0](WORLD_STANDARD.md)).
Where a piece cannot be built so that it makes sense, decide in this order:

1. **A general rule in the pipeline** (the bake, `fit-roads.mjs`, the road network): a larger area gets it for free.
   The covered-road rule, the lane-keeping rule, the "expressway only when the map says so" rule and the short
   split round a small island built as one two-way road (`mergeShortSplits`, standard 1.7) are examples.
2. **A city rule in the city's preparation** (`prepareAtlanta` in `samples/atlanta-drive/dress.js` joins the gaps a
   covered freeway leaves): only for what is true of that city's data alone.
3. **A per-place edit** in the city's `samples/<city>-drive/map-edits.json`, applied by
   `node tools/map-edits.mjs <city.json> <edits.json>`: drop a way, build a bridge way on the ground, join two crossing
   ways, end a way at a junction, set a ramp's lanes, redraw a way along new points between two junctions (`shape`:
   an exit the mapped line leaves no room for), leave out the part of a way between two points (`gap`: a trail where
   it meets a cutting), keep a way's route on the line the map draws (`mapped`: read by `tools/align-roads.mjs`, so
   it holds through a re-bake). Each edit says what the map says, what the game builds and why.
   Atlanta keeps 14 of its map's 29 ramps this way.

An edit names a way by its class and its two ends rounded to the metre (`motorway_link 1150,346>1146,252`). It
survives a re-bake while those ends do not move. They move when the data is edited upstream, and when a larger box
no longer clips a way where the old box did: an edit near the old edge is the first to break. After a re-bake run
`tools/map-edits.mjs` again and read what it skipped: a step whose way is not in the map is reported, not applied.

**Gate:** the edits apply with nothing skipped that should have applied, and `npm run map:check` is no worse than
before the change.

### 5. The gates that need no browser

`npm run map:check -- <city>` runs them in this order (the list is `GATES` in `tools/checks/map-check.mjs`; a new
gate is one entry):

| Gate | What it judges | Strict for |
|---|---|---|
| `standard` | Step 3's widths, lanes, motorway ends, car-park lanes, buildings | every map |
| `bridges` | Bridges and cuttings ([standard, section 2](WORLD_STANDARD.md#2-bridges)): a deck with nothing under it, too low, sagging, through a building, too steep; in a city with cuttings the freeway under the streets' decks, open ground over it, piers and walls out of the lanes; ramp grades | the cities in `RULE_CITIES` of `test/world-bridges.mjs` (all four); a city not in it prints what it finds |
| `rail` | Rail crossings ([standard 2.1d](WORLD_STANDARD.md#2-bridges)): every gap in a track over a road, a cutting or water (with its length), a track on the ground where the map puts it over, a rail deck under its clear height, a road deck and a raised track not clear of each other | a city whose tracks ride decks (`roads.rail`: Atlanta and Chicago); the others print their gaps |
| `overlaps` | One surface on each spot of road ([standard 1.7](WORLD_STANDARD.md#1-roads)): `tools/road-overlaps.mjs` builds the roads and lists every place where two surfaces fight | every map: any place where two surfaces lie on each other fails (the limit of `test/road-overlaps.mjs`, zero); what to do when it fires: [CHECKS.md](CHECKS.md#toolsroad-overlapsmjs-one-surface-on-each-spot-of-road) |
| `buried` | No road under the ground ([standard 2.1c](WORLD_STANDARD.md#2-bridges)): `tools/checks/buried-roads.mjs` builds the city as its game does and lists every place where ground, lawn, a car park or a plaza is drawn over a road, or stands over it beside its edge with no wall | every map: any place fails (`test/buried-roads.mjs`, zero); what to do when it fires: [CHECKS.md](CHECKS.md#toolschecksburied-roadsmjs-no-road-under-the-ground) |
| `merges` | Freeway merges, exits and lane tapers (synthetic freeway, the same for every city) | every map |
| `roadside` | The freeway kit: placed where freeways are, nothing in a carriageway, no barrier on a deck | Atlanta, Chicago, Miami |
| `real-map` | Our map against OpenStreetMap (network, cached) | not judged (counted) |

**Putting a city on the full bridge rules.** All four cities are on them: Atlanta with its cutting (`roads.cut`),
Chicago, New York and Miami with `roads.bridgeRules` and a designed map. A new city starts on its mapped decks: every
way the map tags bridge is a deck at its layer height, and `bridges` prints what it finds (Chicago before its pass: 44
decks with nothing under them, 66 under their clear height). To move a city on: set `roads.cut` (a freeway that runs
below the streets) or `roads.bridgeRules` in its world settings and in the suites that build it as its game does
(`test/world-bridges.mjs`, `test/road-overlaps.mjs`, `test/roadside.mjs`), resolve what `bridges` prints with rules
first and edits second, then add the city to `RULE_CITIES`. From then on its bridges are judged.

### 6. The gates that need a browser

These need Chrome and the GPU; on a shared machine each goes through the queue (CHECKS.md, "Working as a team on one
machine").

- **The page loads clean:** `node test/browser/check-page.mjs <city>-drive`.
- **Pictures at fixed poses, and one marked-up comparison with the real place.** Draw our map of the new area with
  the real roads over it (`node tools/checks/map-vs-osm.mjs <city> --png=out.png`), look at it beside OpenStreetMap
  for the same box, and send that one picture when someone says a place looks wrong. Then the 3D views:
  `node tools/checks/shots.mjs <city> tools/checks/data/<city>-shots.json <prefix>`, with a view straight down and an
  oblique of the new part added to the city's shot list.
- **Scripted drives.** Every ramp, every bridge and the main streets of the new area as routes in
  `tools/checks/data/<city>-routes.json`: a route is the waypoints of one drive in bake-frame metres, taken from the
  map (a ramp's centre line from the street it leaves to the carriageway it joins and on 100 m; a bridge from 100 m
  before to 100 m after; a main street end to end). `node tools/checks/drive.mjs <city> <routes.json>`: no hits, no
  falls, every route done.
- **Bench poses and budgets.** A view of the new area in the city's `samples/<city>-drive/poses.js` (it becomes part
  of `npm run perf`), measured against the budgets of step 1. The person who merges accepts its pictures; an agent
  does not edit `bench/budgets.json` or the baseline.

### 7. Landmarks and roadside for the new area

- The freeway kit places itself from the road data (standard, section 5); the `roadside` gate checks it.
- Landmark models replace the generated blocks they stand on (`samples/public/<city>/landmarks/`, built by
  `tools/blender/landmarks/`); `test/landmarks.mjs` checks the claimed records and files. A larger area may hold
  landmarks a driver expects; add them after the map is settled, not before (a re-bake changes the records they
  claim).
- Trees, lamps and props are placed by code from the map; they keep out from under decks and the elevated line
  (`Props.underDeck`). No check judges that yet: look at the shots.
- On the desktop tier all four cities dress their streets with the Blender street kit, each by its own look
  (`STREET_KIT` in `samples/shared/city-game.js`, `LOOKS` in `src/world/StreetKit.js`: pole and signal paint, how
  signals are mounted, benches, bins, fences, the city's own pieces). A new city adds a line to both, or takes the kit
  as built, and joins the city list of `test/street-kit.mjs`, which checks that nothing stands on a carriageway, a
  driveway or in a crossing.

### 8. Record it

- `metric/`: one attempt per merged change (the person who merges records it; `tools/team/accept.sh`).
- `CHANGELOG.md`: what changed in the map, with the numbers the gates printed before and after.
- A short story in `docs/BUILD_STORY.md` when the change taught something: the fault, how it showed, the gate that
  catches it now.

## Faults already paid for

| Fault | How it showed | Root cause | The gate that catches it now |
|---|---|---|---|
| A freeway that does not exist, 2 km across downtown Atlanta | The owner: "the map is not very accurate" | The code joining the Connector's pieces shifted them twice | `real-map`: freeway pieces where the real map has no road (counted, not judged) |
| Holes in Atlanta's freeway: 13 pieces, 700 m | Drawing our map over the real roads | The bake dropped every road tagged covered or tunnel, also a freeway under a street deck | `standard`: every motorway end meets a road or the map's edge; `real-map`: roads cut or left out |
| Seven freeway lanes squeezed to one 4.5 m lane | The same drawing | The fit tool narrowed a road before it raised the station standing over it | `standard`: no freeway narrower than its lanes; `real-map`: narrowed |
| One-way main streets built as expressways (shoulders, no sidewalk) | The same drawing | Every one-way trunk was taken for an expressway | `standard` (an expressway only where the map says so); `real-map`: streets built as an expressway |
| Every bridge lifted 6 m, viaducts across lawns | The owner: "some of the bridges make no sense" | Every way tagged bridge was raised whether or not anything passed under | `bridges`: decks with nothing under them (judged in `RULE_CITIES` only) |
| Ramps and service roads too narrow to drive (3.0 m between barriers) | The owner: "some roads are too narrow" | One lane's width, with the barriers inside it | `standard`: 4.5 m paved, ramps to their section |
| A wall across the freeway | Pictures of the second bridge rule | Lifting the freeway over streets it really runs under | `bridges`: walls in a driving line, freeways under the streets' decks; `drive.mjs`: hits |
| A bridge deck flared to twice its width | Pictures of a deck end | A repeated centre-line point (a zero-length step doubles the mitre) | `bridges` (`test/world-bridges.mjs`: no centre-line points closer than 0.5 m, in every city) |
| Two road strips on the same ground flash as the camera moves | The owner, driving North Avenue at Piedmont | The road builder assumed strips touch only at junctions | Standard 1.7: one owner per spot of paving (a marked road over a gore, over an unmarked road, over a car park or cutting floor; then class, width, first built); `overlaps` (`tools/road-overlaps.mjs`): zero places |
| Streets that zigzag instead of curving, a notch where one way goes on as another | The owner, driving Atlanta | The bake keeps OpenStreetMap's straight pieces, and the road builder ended each way square to itself | Standard 1.13 (`tools/align-roads.mjs`, `RoadNetwork.joinEnds`); `smooth`: bends per km on main roads |
| Gaps in a deck's barrier at its ends, a car can drive off | Pictures of the street decks over the cutting | Barrier runs stopped at the deck's end instead of running on to the wall | On branch `fix/atlanta-deck-ends` (`world-bridges`); in this branch no gate |
| Street trees and lamp poles under Chicago's elevated line | Pictures | Props kept clear of road decks, not of the elevated line | No gate yet |
| Car-park lanes drawn as streets | The map audit | The bake kept every service way | `standard`: no car-park lane |
| Towers about 20 % short | The map audit | A floor count read as 3 m a floor | No gate yet (the bake's rule) |

## Working in parallel on one map

The baked `city.json`, the city's edits file and the road code (`RoadNetwork.js`, `fit-roads.mjs`, the bake) are
shared by every track that touches the map. Two such tracks built from the same commit will each pass their gates
and can still break each other when both are merged. So:

- One owner per map-changing problem; other tracks read the map, they do not patch it.
- Map-changing tracks merge one at a time. After each merge, run `npm run map:check` on every city it touched, the
  drives of that city, and its shots, before the next one merges.
- A track that re-bakes says so in its report, with `map:check`'s report before and after, and re-applies the edits.
- A rule changed in the pipeline is a change to every city: run `map:check` on all of them, not only the one the
  track was about.
