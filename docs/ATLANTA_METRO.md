# Atlanta Drive

Open `/atlanta-drive/`. Peachtree Street is the default. Press **M** or tap **Map** to
choose one of 56 destinations. **Route** draws directions from the car. **Start here**
loads the destination and moves the car there. **City streets** avoids freeways,
including on the trip to Stone Mountain. If you switch modes while driving, use
**Update** to replace your route. **R** recovers the car.

The loading view is a 1600 × 900 frame from Jackson Street Bridge (117,236 bytes).
The vehicle selector that follows renders the chosen street and time live.
The game keeps parked vehicles at least 12 metres from start points so the camera can swing behind the car.

The opening view uses the live street, lighting and selected vehicle. Select a car
by clicking or tapping its outline. With a car focused, the arrow keys change cars
and Enter confirms the choice. Focus **Play** and press Enter to begin. When
reduced motion is enabled, the preview stays still and Play cuts to the chase
camera. An explicit time in a launch link overrides the saved choice for that visit.

Downtown, the neighborhoods and the outer drives share one street network.
Use `?start=downtown&to=stone` to follow the fastest
route from Downtown to Stone Mountain. Add `&route=city` to stay on city streets.
Both ends accept any of the 32 map stops. Leave out `to` for free driving.
The four freeway links start on a through lane, outside the destination list.

| Drive | Start |
| --- | --- |
| Downtown and Midtown | `?start=downtown` or `?start=midtown` |
| Capitol Avenue and Freedom Parkway | `?start=capitol-avenue` or `?start=freedom-parkway` |
| Downtown Connector | `?start=connector` |
| Northeast Expressway near the Buford Highway shops | `?start=northeast` |
| I-285 at the top end | `?start=top-end` |
| I-75 at the Brookwood split | `?start=brookwood` |
| Cobb Parkway below I-285 | `?start=cobb` |
| Chamblee Tucker Road beside Spaghetti Junction | `?start=spaghetti` |
| Cascade Road into West End | `?start=cascade` |
| Virginia Avenue in Hapeville | `?start=hapeville` |
| Campus to Decatur | `?start=emory` |
| Residential streets to the Emory gates | `?start=emory-drive&to=emory&route=city` |
| Druid Hills to campus | `?start=druid&to=emory&route=city` |
| Stone Mountain Village and the park loop | `?start=village` or `?start=stone` |
| Buford Highway to Doraville | `?start=buford` |
| Roswell Road and City Springs | `?start=sandy` |
| Georgia Tech and Atlantic Station | `?start=tech` or `?start=atlantic` |
| Old Fourth Ward to Inman Park and Little Five Points | `?start=fourth-ward` |
| Virginia-Highland and Piedmont Park | `?start=highland` or `?start=piedmont` |
| Summerhill and Grant Park | `?start=summerhill` or `?start=grant` |
| Atlanta University Center and West End | `?start=auc` or `?start=west-end` |

## Driving on a phone or tablet

On a phone or tablet the game keeps the entire street network for directions and
loads the 3D scenery around the car: a square of 6 to 8 km on Android, 3 to 4 km on
iPhone and iPad (`mobile.js`, `atl.area`). Long drives and distant **Start here** jumps
can bring up a loading screen. Tap **Continue** to set off again. A long drive
keeps its location, heading, time, road surface and selected route. The car
starts at rest. The shared link stays unchanged.

This also serves as recovery after an interrupted mobile launch. The retry
loads a smaller area, reduces shadow resolution and omits detailed traffic
models. A saved high graphics setting stays in storage. Normal desktop play
keeps the continuous world and its original graphics settings.

Add `?phone` to a link to load on a computer what an Android phone loads. `?quality=mobile`
alone draws the phone's graphics over the whole map. To measure it:
`npm run perf -- atlanta-drive-mobile --query=phone`.

## Map and scale

The combined playable outline covers about 254.0 km², from x -9,591 to 12,008 and z -13,108
to 10,550. The extension adds 1,740 km of road centerlines, counting each divided
carriageway separately. It was made in two steps. `bake.py` laid the main roads and the
first neighborhoods out to I-285 (902 km, 130.9 km²). `grow.py` then filled the gaps between
them with 552 km of neighborhood streets, and went on past I-285: Marietta, Smyrna and the
ballpark district, Dunwoody and North Springs, Norcross and Lilburn, Panola Road, Forest
Park and Riverdale, the airport and Fulton Industrial. Every road and building of the first
step stays where it was, except the lots a new street runs over and the last 260 m of I-20
before I-285 in the west. All 153 joins match existing street endpoints. The build
uses 47,881 mapped plot records from the extension. At the outer scale a house
can land on the pavement. On selected Druid Hills streets the bake looks for
space to set these homes back on the same side. Existing lots stay in place
when the game fills gaps with additional homes, shops and apartment buildings.
The granite dome is a dedicated low-poly mesh.

The airport has its terminal loop, the terminal, parking decks and concourses, and the
ballpark district its stands and large buildings, as the outlines of the survey
(`tools/atlanta-metro/works.py`, 81 buildings) in place of boxes. Runways, taxiways and planes
are left out. The stands stand 90 m from their place: the squeezed map has a ramp there.

The freeways form a closed network. I-285 makes the whole loop. These distances are
of one carriageway after another, as the game draws them.

| Freeway | From and to | km |
| --- | --- | ---: |
| I-285, the Perimeter | the full loop | 110.8 |
| I-20 | Fulton Industrial Boulevard to Panola Road | 40.5 |
| I-75 | the Brookwood split to South Marietta Parkway, and the southern split to Old Dixie Highway | 27.8 |
| I-85, Northeast Expressway | the Brookwood split to Indian Trail Lilburn Road | 24.3 |
| US 78, Stone Mountain Freeway | Scott Boulevard to Stone Mountain | 10.2 |
| GA 166, Langford Parkway | I-285 to the Downtown Connector | 10.2 |
| GA 400 | I-85 to Northridge Road | 14.3 |
| I-85 south | the southern split to I-285 | 8.3 |
| Downtown Connector | the edge of the downtown map to the southern split | 7.7 |

The ramps between freeways and to the streets add 91.6 km. Each freeway junction has a
ramp for every sensible direction. Their shapes are simplified. I-285 crosses GA 400,
US 78, I-20, I-75 and I-85 north in a cloverleaf. I-85 south and Langford Parkway end at I-285
and meet it in a trumpet. The five that go on outward end on a street (`ONWARD` in `highways.py`). OpenStreetMap
says which road is on top. Three crossings are the other way round in the game: Hammond Drive
at GA 400, Campbellton Road at Langford Parkway, and I-20 over I-285 in the east. The next deck is too close there for
the real order. Decks have at least 155 m on each side of a crossing to reach the ground.

Not every real exit has a ramp. Where two exits are close, the game keeps one. GA 400 has no
ramps at Hammond Drive, and East Ponce de Leon Avenue has them on one side of I-285 only. The
reversible toll lanes on I-75 lie outside I-285 and are left out.
Both sides of I-85 continue under 17th Street.
The expanded map places barriers at its own boundary. Only the original downtown
map in development uses the old placements from `edges.json`.

The Downtown Connector can have nine lanes in one direction. Traffic follows
the painted centers across the changing road width. When a lane opens or
closes, cars enter or leave it where there is room for a vehicle. A shared
map vertex connects the two stretches even when their centers are offset.

A bridge can lose its shoulders without losing any lanes. Cars follow
a gradual bend across that change, using up to nine metres on either
side of the joint. This keeps neighboring cars from braking for each
other. At curves, the path also accounts for the overlap between the
ends of the inner lanes so cars keep moving forward. At crossings, the main thread and the traffic worker use the same
sampled road heights. Cars can pass above or below each other when the
paths have at least five metres of clearance throughout the overlap.
Merging cars still share a reservation for the lane they enter.

At a ramp the map connects to a point on the freeway centerline. NPCs
follow the acceleration lane up to its last parallel sample, then join
the adjacent through lane. They follow the reverse path at an exit.
The merge tests check both sides of six- and nine-lane carriageways.

At John Wesley Dobbs Avenue the shoulders now continue across the bridge.
Six short map sections use fitted widths to keep transitions away from
the barrier ends. The southbound lanes keep the same width across Edgewood
and widen at the merge, leaving room for ramp edge posts. The streetcar shop sits
under the higher northbound deck. Its west wall is recessed in the game
to clear the southbound passing lane. Its height sets the profile of the
northbound ramp. The browser test checks both road levels, the median,
the bridge ends and the lane beside the gantry. The roadside test checks
both feet of every gantry tower. Each three-metre median module has its
own chain of collision boxes. Their corners stay within the width of
the concrete, including on diagonal stretches. The test follows each
module from end to end and checks that the boxes overlap at the seams.

On I-85 the bridge rails follow the pavement edge, including where the
deck widens. Their collision boxes meet along the rail and project to
its 45 cm width. The bridge test drives into the sides at 20 and 40 m/s.
It checks the edge at the car's position on every step, because a merge
can change the width by more than a metre during a single slide.

Downtown retains its survey scale. Outside a radius of 4,250 m, radial distances
gradually compress toward 38% of their original lengths. Lane widths, vehicles and
floor heights stay in metres. This makes a direct cross-town drive possible within a
game session. The game has selected blocks, approximate elevations and shortened
interchanges. Some local crossings are flattened or joined for play. Use a real
navigation map for travel outside the game.

The street and building geometry is derived from © OpenStreetMap contributors.
See [the data credits](../samples/public/atlanta/CREDITS.md) for the source, licence
and the separate visual check of regional geography. The compressed extension is
a JSON database distributed under the same ODbL licence. It contains no map tiles
and the game makes no calls to an online map provider.

## Hills

The ground has the city's real shape. `samples/public/atlanta/map/terrain.bin.gz` holds its height in decimetres, on a
20 m grid downtown and a 40 m grid beyond, from the public AWS / Mapzen Terrarium tiles (USGS 3DEP, bare earth).
Peachtree Street follows its ridge, and the streets on both sides fall away from it. Past 4,250 m, where the map
squeezes distances, heights are eased as well, so a street out there has about the grade of the real one.

The bake levels the ground under each entry of `map.pads`, smooths it along the roads until no street is steeper than
its class allows, and fills the freeways' own cuttings, because `world/Cutting.js` digs those from street level.
Run it again when the roads, the outline or the stores change, then place the stores again:

```sh
node tools/atlanta-metro/terrain.mjs --cache <folder for the elevation tiles>
node samples/atlanta-drive/tools/place-stores.mjs
```

Add `?noterrain` to a link to see the same city on flat ground. The road suites (`world-bridges`, `road-smoothness`,
`buried-roads` and the others) take `--terrain=samples/public/atlanta/map/terrain.bin.gz` to check a map on its hills.

## Residential streets and Emory

Open `/assets/?q=atlanta+architecture` to rotate each of the 19 house and three
campus designs. Each card has a working example. The viewer loads its own
thumbnails. Driving only needs the map, the procedural code and the texture
arrays Atlanta already uses. No building model is fetched per address.

The bungalows, Tudors and Queen Annes of the streetcar suburbs have the parts that
tell them apart: open eaves with rafter tails and knee braces, five kinds of porch
post on brick or stone piers, grouped windows, corbelled chimneys, turned posts with
sawn brackets, round-headed doors and half-timbered gables. A bungalow takes one of
five roofs: a porch gable beside the main one, one broad gable, a side gable with a
dormer, a hip, or a cross gable. Colonial and Georgian houses have dormers, a hipped
roof or a pediment, and one of three porticoes on round columns. The small parts are
modelled in Blender (`tools/blender/houses/`) and written into the same batches. They
show within 140 m of the middle of their quarter of a map cell (`style.fineDist`), so
the houses further down a street cost less than they did. Phones keep the plain versions.

A house stands at the height of the ground by its front steps, or up to 1.4 m above it
where the lot climbs behind (`samples/shared/architecture/grade.js`). Walls and piers
go down to the lowest ground of the lot. Steps, paths, beds, fences and the granite
walls along the walk lie on the ground they cross.

The side of the house facing the nearest street gets the entrance, except where the
real front is known (below). Roof pitch, front gables, chimneys, dormers, porch depth, window proportions,
cladding and planting vary with the lot. The plan and colors use the original
map coordinates, so a different start or a return drive gives the same house.
The 34,136 houses (32,581 on a phone) and 108 campus models share the normal streamed batches.
Irregular outlines, courtyards and raised buildings retain their original
footprints. The close level adds steps, trim, garden paths and shrubs.

### Real houses in the intown neighborhoods

`map/homes.json.gz` holds the houses of Virginia-Highland, Inman Park, Little Five Points,
Druid Hills and Ansley Park as they stand: 3,444 houses and 801 garages, by their mapped
outlines. In the five boxes it covers, the houses of the metro bake (boxes of whole
metres) and the invented lots between them, more than half of all, are left out,
and an invented shop or block of flats gives way where a real house is. Mapped shops,
flats and halls stay. The file also has the shape of 1,267 houses of the downtown map.
Only the desktop tier loads it, beside the metro map.

A house is one box and up to five wings: a porch, a front room, a kitchen wing
(`tools/atlanta-metro/shape.mjs`). Together they cover 98.5 % of the same ground as the
outline. The residential kit draws the box as one of its forms and gives each wing walls
and a lower roof of its own (`samples/shared/architecture/ells.js`). The outline of both
is what the car hits. What a house is made of, its colors and its roof are still chosen
by region, as OpenStreetMap does not say.

The front looks at the street in the house's address. Where the game does not have that
street, it looks at the houses across it, which share the address. No address is kept in
the file. A house with a street right beside it, and none before its front, turns to
that street, whatever its address says. What is left are the corner houses, about 100 of
them: front to one street, side to another. That side is dressed like the front
(`sites.js` `sideStreet`, `m.flank`): its windows and casings, the courses between the
storeys, half-timber on a Tudor, a chimney or a bay, and a planted bed at its foot.

Beyond 4,250 m, where the map draws its streets together, a house keeps its size
and follows its street, and one that no longer fits is left out. An invented lot stays
there where no real house has come within 4.5 m.

The game lays its streets wider than life. A house that would stand on the sidewalk or
right behind it steps back, to a side yard of 2.4 m unless a neighbor is in the way.

Where the map has no building along a street for 11 m or more, there is a garden: a
hedge, a picket fence or a low granite wall behind the sidewalk, with shrubs, and a
tree or two where none stands nearby (`gardens` in the file, `samples/shared/architecture/flank.js`). It is no
claim about the real lot, only something better to drive past than bare lawn. A hedge
gives way to a building, a walk or a drive, which leaves about 600 of them. Parks and
car parks have none, and neither has the squeezed edge.

Real houses stand close together, so a lot knows which of its sides has room
(`homes.js` `sideRoom`). A drive runs to the garage behind the house where there is a way
to it (about 160 of them), and none is drawn through the house next door. A yard keeps
its lawn however dense the block is: the ground shader paves built-up blocks, but does not
count houses with a garden (`Verge.js`).

About 1,400 of these houses stand on side streets that the game's map does not have. They
fill the inside of the blocks and are drawn in the low tile only.

### Which house stands where

`samples/atlanta-drive/metro/architecture/regions.js` lists 20 regions as circles in
the map's coordinates. Each has a mix of house forms, a palette and a way of planting
the front yard. Lots outside every circle fall back on their distance from Downtown.

| Region | Most common houses |
| --- | --- |
| Inman Park, Grant Park | Queen Anne and gabled-ell cottages in painted boards, picket fences |
| Virginia-Highland, East Atlanta, Decatur | Craftsman and brick bungalows |
| Old Fourth Ward, Summerhill, Atlanta University | Shotgun houses and folk cottages, with modern infill between |
| Druid Hills, Ansley Park | Tudor, Georgian and colonial brick |
| Buckhead | Estates with a portico and a deep front lawn |
| Sandy Springs, Dunwoody | Two-storey brick or siding with a front garage |
| Doraville, Chamblee | Ranches and split-levels |
| West Midtown | Rows of townhouses and flat-roofed modern houses |
| Stone Mountain Village | Small-town cottages with metal roofs |

A region's pull fades over a band of 260 to 900 m outside its circle, and the hash
of the lot decides between regions that overlap, so a border has no visible line. A form
is only drawn from those that fit the lot. Suburban lots grow sideways into empty
ground, or take in a generic plot next door, before the choice is made
(`metro/architecture/lots.js`). That is why there are fewer homes than plots.

To add a form, draw it in `samples/shared/architecture/`, list it in `plans.json`
and in `FORMS` of `layout.js`, and give it a share in `regions.js`. The architecture
test compares both levels of detail and checks each region's leading forms.

### Gas stations, drive-throughs and large stores

`samples/public/atlanta/map/sites.json` places 268 roadside stores: 128 gas stations
under three brands, 23 coffee houses, 37 burger stands, 28 pharmacies, 38 grocery
strips and 14 discount stores. All the names are invented. Each row holds a plan, a
brand, a position and a heading. Where a store stands comes from where that kind
of business is mapped in OpenStreetMap, moved to the frontage of the nearest
main road with room for the whole site.

The tool that writes the file reads the current maps, so run it again whenever
`metro.json.gz` or `city.json` changes. It takes a few seconds:

```sh
node samples/atlanta-drive/tools/place-stores.mjs
node test/atlanta-sites.mjs
node test/atlanta-regions.mjs
node test/atlanta-world.mjs --jobs=2      # the engine's map checks, about 13 minutes and 7 GB each
node --import ./test/helpers/dom-shim.mjs samples/atlanta-drive/tools/drives.mjs   # a car on its physics from Downtown to every edge
```

A site must be clear of roads, sidewalks, water, parks, named buildings, landmarks and
the other stores. Generic plots underneath are left out at load. `--dry` prints
the counts without writing, `--explain` says why places were turned down, and
`--import=<file>` replaces the mapped locations in `tools/atlanta-metro/pois.json`.

The plans are in `samples/shared/street/stores/layouts.js`. The walls join the
streamed building batches and the canopies, signs and fittings are street models with
three levels of detail. The phone version leaves out the finest one. The paving,
stalls, parked cars and driveways go through the map's own car parks and roads.
Each site adds its outline to `map.pads`, so that terrain can be levelled under it,
and takes the height of its lights and colliders from `ctx.groundAt`.

### Shopping streets

Virginia-Highland (the crossing of North Highland and Virginia Avenue), Little Five
Points (Euclid Avenue from the cinema to Moreland) and Inman Park (Edgewood Avenue at
Elizabeth Street, with the streetcar barn) are modelled building by building in
`tools/blender/landmarks/atlanta_streets.py`. A street is a landmark: 10 to 40 small
buildings on their OpenStreetMap outlines, each at its own floor height, in one model.
A table row gives a building's outline, which way it faces, its height, brick, windows,
awning and parapet. Heights and colours are likenesses of the type, not a survey.

`lazy: 420` in `landmarks.json` keeps them out of the first load. The game fetches a
street when the camera comes within 420 m; its claims and colliders are there from the
start. Every shop has an invented name (`VAHI_NAMES`, `L5P_NAMES`, `INMAN_NAMES`), and its
window shows the room that goes with it: a book shop's shelves under a book shop's sign,
no two neighbours alike. The rooms are the ones the city's other shop windows show
(`samples/public/buildings/shops.webp`), baked into `tile_shops`. The model carries no
letters: `signs` in the record lists the boards and the brand each asks for, and the sign
layer draws them from the city's atlas inside its one draw call. Shops that exist only here
have `street: true` in `names.json`; run `tools/sign-atlas.mjs` after adding one.

`samples/atlanta-drive/metro/streets.js` holds the ground round them: where to pave from
the walk to the fronts, what to keep clear of lots, trees and street furniture, and the
railings and planters a car can hit. The table's ground heights were read from the game,
so read them again if the terrain, or a filling station's levelled lot beside a street,
changes. The two filling stations next to the streets are fixed rows (`FIXED`) in
`place-stores.mjs`.

```sh
blender -b --factory-startup -P tools/blender/landmarks/landmarks.py -- \
  --city atlanta --only virginia-highland,little-five-points,inman-park --game
npm run landmarks:clusters
```

### Materials and sources

The sill and shutters use physical geometry. The glass shader draws the narrow
window dividers after it computes room lighting. Each divider covers a
fraction of a pixel at a distance, so it can dim part of the light without
switching a whole pixel on and off as the camera moves.

The designs draw on the [Druid Hills district design manual](https://dekalbcountyga.gov/sites/default/files/2026-01/Druid%20Hills%20Local%20Historic%20District%20Design%20Manual.pdf#page=114)
and [Emory's description of its early campus](https://magazine.emory.edu/issues/2011/autumn/of-note/where-we-began/index.html).
The campus uses pale marble courses, arched openings and red tile roofs. These
are original interpretations. No photos from those sources ship with the game.

The bake places 59,132 supplemental lots alongside the projected street
network, respecting mapped buildings, parks, water, railways, sidewalks,
entrances and the Stone Mountain outcrop. At load time the district and sign
checks, the roadside stores and the wider suburban lots leave 57,558 of those lots. The use of each building follows the street
class and nearby mapped uses. These added buildings have no real addresses.
The desktop and phone versions use the same positions.

The second placement pass adds 19,592 houses, offices, apartments and shops along
major roads and behind the first row, for 77,150 extra buildings in play
once the roadside stores have cleared their sites.
It uses the game's merge profiles to keep lots out of exit tapers. Only
walls that survive the landmark and sign checks can receive shop windows.
The street kit supplies 1,617 shopfronts. The cars outside use the same
vehicle models as curbside parking. Low shrubs behind the guardrails use
the existing park vegetation. The compressed map extension is two files, the roads with the first lots (`metro.json.gz`, 694,563 bytes) and the other lots (`lots.json.gz`, 416,672 bytes). Both store their long lists by column. A phone reads neither: the build cuts them into one file of all roads and squares of lots 1,024 m wide (`samples/atlanta-drive/tools/regions.mjs`), and it fetches the squares its area touches.
Past 5.2 km from the center only I-85 north, GA 400 and US 78 get buildings along
the shoulder. The other freeways run between trees.

To check the view beside Buford Highway, open
`/atlanta-drive/?start=northeast&time=19.62&clock=0`. The spacing test
samples each side of the surface streets every 5 m. It also samples the
outside of each one-way freeway, excluding wooded stretches, ramps, the shoulder
within 60 m of a ramp and bridges. On Northeast Expressway, 78% of 9.1 km now
meets a wall within 35 m of the outside edge, up from 16% before the second
pass. Gaps of at least 60 m total 65 m, down from 6.7 km. A gap ends at a road record boundary.

Rectangular plots are compacted after the street and collision passes. The
minimap and streamed tiles read the same coordinates. The low roof and porch
silhouettes are always part of an active tile. Smaller detail cells keep steps
and windows visible at the edge of a neighborhood. Distant tree billboards
and building boxes are grouped spatially for camera culling.

Each streamed building mesh owns its vertex and index arrays. A block can
finish loading before the renderer draws it. Reusing its builder for a
neighbor must leave the first mesh intact, even if the vertices filled
the builder exactly. The idle sweep releases only the unused builder
storage. A packed mesh received from a worker still uses its transferred
arrays directly.

The sidewalk builder stores the main surface and close-up curb faces in
separate lists of triangle indices. It removes the faces used by the
retaining walls in place, then writes both lists into one index buffer.
The split lets the renderer leave out small curb details in the distance.
`test/memory.mjs` checks the split, triangle winding, editable geometry
and reuse of a full building buffer.

The entire map keeps its original planting positions. The nearby tree,
shrub and grass meshes only need space for one neighborhood at a time.
At load, each species counts the plants in overlapping blocks wider than
the camera's detail range. The largest count bounds the space needed for
any camera position, including shadows cast from outside the view. Each
level gets its own buffer so the two can overlap during the fade. If the
tree billboard bake fails, the count covers the extended 420 m range.

After packing the window and sign textures the game releases their
temporary canvas copies. The foliage atlas stays on the CPU through the
billboard bake. The memory trim can release its pixels after upload.

When a player chooses **Start here**, the previous camera can keep rendering
while the destination loads. The tile streamer holds the destination's plan
until its nearby tiles are ready. It loads road surfaces in 1,024 m tiles and
checks visibility inside each tile in 256 m cells. Smaller tiles keep the
largest Downtown Connector upload within the per-frame budget. The first
upload releases the CPU copy of the pavement, including roads behind the car.
Desktop startup also prepares the close retaining walls' shadows in daylight
and at night, before the driver enters a cutting.

## What the freeways carry

OpenStreetMap also knows what a freeway's signs and lanes say. The bake looks up the values
by place and direction of travel (`tools/atlanta-metro/details.py`). A key is only written
when there is a value. Positions are in the frame of `city.json`: x east, z south, in meters.
`addCorridors` puts everything on the combined map. The engine moves the map's roads to the
start point. It does not know `exits` and `walls`, so subtract `world.offset` from those.

| Where | Key | Meaning |
| --- | --- | --- |
| a freeway or ramp in `roads` | `ms` | speed limit in mph |
| a freeway in `roads` | `hov` | number of car pool lanes, counted from the left |
| a ramp in `roads` | `tl` | arrows where the ramp meets its street |
| `exits[]` | `p` | where the ramp leaves the carriageway: the first point of the ramp |
| | `n` | exit number, such as `248C` |
| | `to` | up to three streets and places |
| | `r` | up to three routes, such as `I-285 West` |
| | `tl` | arrows for the lanes before the exit |
| | `x` | 1 when the game has no ramp here. `p` is then on the carriageway |
| `walls[]` | `k`, `p` | `n` noise barrier, `w` wall, `j` concrete barrier, `g` guard rail, and its line |
| `core[]` | `i` | index of a downtown freeway in the `roads` of `city.json`, with its `ms`, `hov` and `tl` |

`tl` lists the lanes from left to right, separated by `|`, one entry for each lane the game
draws. The letters are `l`, `t` and `r`. `r` alone is an exit only lane, `tr` may also go
through and an empty entry says nothing. Businesses, stadiums and other names that are no
street, town or route are left out of `to`. There are 212 exits, 105 of them with a ramp in
the game, and 7.4 km of walls and rails. All of it takes 7.5 KB of the compressed file.

## Regenerating the extension

A normal build uses the committed `samples/public/atlanta/map/metro.json.gz`.
Only regeneration requires Python. Install the repository's Node dependencies
first. The game's own `samples/atlanta-drive/metro/street-context.mjs` exports
curb and sidewalk widths, entrances and reserved space for the bake. Start in
the repository root. Use a separate working directory for the large raw
input and the intermediate file.
The source for the checked-in version is Geofabrik's Georgia snapshot through
2026-12-21 21:22:51 UTC, MD5 `1f83c17022837e246226c642a48d37dc`.
The latest download changes over time. If using a newer snapshot, inspect any
displaced controls or changed junctions before replacing the packaged file.

```sh
python3 -m venv ../atlanta-map
. ../atlanta-map/bin/activate
python -m pip install osmium==4.4.0 networkx==3.7 shapely==2.2.0
python tools/atlanta-metro/extract.py ../georgia.osm.pbf ../atlanta.ndjson          # the first step
python tools/atlanta-metro/bake.py ../atlanta.ndjson ../base.json.gz
gunzip ../base.json.gz
python tools/atlanta-metro/extract.py ../georgia.osm.pbf ../wide.ndjson --wide      # the second, on top of it
python tools/atlanta-metro/grow.py ../wide.ndjson ../base.json ../grown.json.gz     # (about 8 minutes)
node samples/atlanta-drive/tools/maps.mjs split ../grown.json.gz
node tools/atlanta-metro/terrain.mjs --cache ../tiles
node samples/atlanta-drive/tools/place-stores.mjs
node tools/atlanta-metro/homes.mjs --input <saved answers, separated by commas> --metro ../grown.json.gz
npm run catalog
node test/atlanta-metro.mjs
node test/atlanta-homes.mjs
node test/atlanta-architecture.mjs
node test/atlanta-frontages.mjs
node test/atlanta-spacing.mjs
node test/atlanta-sites.mjs
```

`homes.mjs` comes after the two maps, because it reads both. `--plan` prints the five
Overpass queries it needs, their areas and the sizes to expect, and touches no network.
`--fetch` asks them and keeps the raw answers in `--cache` (4.3 MB, out of the
repository). `--input` reads answers that are already on disk. Without any of the three it
writes the houses of `city.json` only, and the five neighborhoods go back to the lots of
the metro bake. The packaged file is from answers of 2026-12-23.

The extractor excludes private access ways, driveways and addresses. The bake
follows the main streets named in `corridors.py` and cuts them at every junction.
`highways.py` lays out the freeways: a middle line for each, two carriageways beside
it, the junctions between freeways, the exits and then the decks. The bake then matches
the neighborhood streets to the old map and those roads. It discards disconnected
branches, preserves one-way streets and simplifies blocks without moving junctions.
It stops at an unjoined crossing, a loose end or two decks at the same level.
Small changes to a freeway's line can move the decks around it, so run
`npm run check:atlanta` after each one. Passing an output
name ending in `.json` produces a road-only preview. The gzip build also places
plots and parks, avoiding street surfaces and reserved areas.

## Lighting and road surfaces

Open the pause menu to change **Road surface**. **Drying** is the default.
**After rain** leaves standing water along the wheel tracks and gutters.
**Dry** shows the original road grain. The game saves your choice.
The links `?surface=damp`, `?surface=wet` and `?surface=dry` set an initial
surface for one visit. Opening a link leaves the saved setting alone.

The water follows the map coordinates, even after starting in a different
district. Lane paint, seams and repairs still show through. Moving tires
kick up spray according to speed and the local water level. The rear wheels
push aside the film of water, leaving a pair of tracks that follow turns
and fade over about 1.6 seconds. These break on grass and when airborne.
Streetlights reflect in the exposed water and the rear lights brighten it
when braking. The three surface choices all use the same tire grip.
Desktop uses
a screen-space reflection pass capped at 520,000 pixels. The mobile preset
uses the car’s local reflection texture for nearby puddles. Surfaces can
reflect objects outside the screen more approximately than those on screen.

On desktop, `taa.stableReflections` helps a light reflected in a puddle
stay steady when you stop. The renderer estimates how much the reflected
light varies between neighboring pixels. It can then retain fine highlights
through small changes in the camera sample. This correction fades out by
half a pixel of motion per frame. A missed reflection gets no correction.
It uses the existing reflection sample. Other games default to off.

The four cars reflect a small view of the surrounding buildings and trees,
including those behind the camera. It uses the existing building shells
and tree atlas at 512 × 512 pixels on desktop and 192 × 192 on mobile.
A separate 256 m square grid tracks shelter under trees, between buildings
and at the foot of walls. These textures are generated locally. No separate
district lighting packs are required. Room lighting falls off at the
window edges and behind partitions. Narrow details fade as they approach
the size of a pixel to keep distant rooms steady while driving.

The closest windows reuse the street grid for reflections. The shader
tests the reflected direction against building and tree heights, then
fades out before it reaches the grid boundary. Reflected window lights
approximate the opposite wall. The room behind the glass moves separately.
For office windows the opening in the wall texture sets the proportions
of the blind, desk and light spilling from the hallway. The shelf and
hallway are at different depths. This adds no texture requests or passes.

On both presets, the renderer groups building walls into 40 m cells
within each streamed district. The main camera and each shadow camera
check the cells independently. The bounds include all three corners of
each triangle, so a long wall can cross a cell boundary without being
clipped. This saves work while keeping the same view and shadow distances.

The four cars have individual trim built into their own body meshes.
On the coupe the spoiler has a separate bank of brake LEDs beneath it.
The pickup has ribbed steps and tie-downs on its bed rails. Each car uses
the same geometry for its shadows. On the desktop HUD, the dial follows
the gearbox and the red sector starts at the current engine’s redline.
On a first visit, `?car=v8-coupe` suggests the coupe. A saved vehicle
choice takes priority.

Daylight detail sharpening fades before the streetlights take over.
The puddles break up around aggregate and worn paint. Grass, flowers
and shrubs reuse a small set of meshes around the current block. The
planting checks the roads, low decks, entrances and paved paths around
the houses. Stone Mountain adds granite outcrops and a higher tree line.

North Gate Road has two travel lanes and paths on each side. The park loop
also keeps both 1.8 m cycle lanes. These two roads omit curb parking. The
same cross sections set the entrance sign position, traffic geometry and
planting setbacks. The long banks reuse the near rock mesh with a separate
visibility range and three collision boxes along each large slab. They sample
the mountain's own mineral texture. The shrubs use the existing tree atlas.

The chase camera frames each car using its length and height. On desktop,
motion blur fades in above 22 m/s (79 km/h). It stays off on the mobile
preset and when the system requests reduced motion at page load. Use
`?set=postfx.motionBlur:0` to disable it for one drive.

## Cars and sound

The Atlanta player cars use the existing forward spot for their low
beams. The upper edge of the cone sits about 0.72 degrees above level
relative to the car. At 15 m on level pavement the beam illuminates
the lane and falls below the rear window of a car ahead. The desktop
cluster fades the light in over 12 m to reduce glare from nearby
bodywork. Both presets use the same angles. The road shader also softens
the first few metres of the beam. This leaves the other light sources alone
and avoids a bright disk of light immediately in front of the car.

Where an exit runs close to the freeway, resampling can put two interior
vertices within the normal junction tolerance. The lane graph keeps the
two paths apart unless the vertices match within 20 cm. It still joins
real endpoints and preserves intersections. Neighboring samples of the
same motorway that snap to a single point do not create a second junction.

The NPCs include the Arc fastback, Fold pickup, Orbit robotaxi, Kiri family sedan
and Nori hatch. These are original models generated from the shared vehicle kit.
Only traffic uses them. The four playable cars use different exhaust, intake,
transmission and induction settings. Tire noise changes with the surface below
each wheel. Sound starts after a keyboard or touch gesture.

Nearby moving and parked cars share the driver's street reflection and
shade map. The reflection fades between 12 and 39 metres. The materials
use the instance's local axes to bend the reflected street around the
body. The Arc, Orbit, Kiri and Nori have distinct rear light guides in
their two nearest levels. The high centre stop lamp stays dark until
braking. Traffic draws from 32 fictional Georgia plates painted once on a
512 × 512 sheet on desktop and 256 × 256 on mobile. The paint colour
selects the design so it stays fixed as cars switch detail levels.
Identical paint can yield the same registration. These details share
existing meshes and require no extra model or image requests.

Nearby parked sedans, crossovers, pickups and hatchbacks use the same
geometry as their moving counterparts. Each replacement fits the width
and length of the original parked car. It keeps the original parking
position, slope, paint and collision bounds. The renderer counts the
detailed models against the same triangle budget as moving traffic and
switches back to the simpler batch in the distance.

The Fold pickup has pressed tailgate panels with separate surface normals,
brushed metal, a recessed handle and a plate on each bumper. At night, two
overlapping beams brighten the road beneath the traffic. They multiply
the local road colour so markings and wet patches stay visible. The lamps
use the existing traffic meshes and fade above the road to limit glare.

## Verification

`node test/atlanta-graphics.mjs` checks the stability of the street shade
grid as the car changes districts, the reflection camera during warm-up
and after an interrupted frame, water spray on both quality presets
and the seam on Stone Mountain.
The browser city check also switches all three road surfaces and
compares the saved choice with a temporary override.

`npm run check` includes the route tests, mixed traffic, corner and merge checks
and vehicle geometry at three distances. The traffic test drives six staggered
cars across both ends of a bridge and checks that low crossings still block
traffic in both versions of the simulation. The city route test checks each of the
992 ordered pairs in both modes. The architecture test checks both levels of
each design, each quality tier and every compact plot at two different origins.
The spacing test samples each side of 567 km of surface streets in the
extension every 5 m. It looks for a footprint within 35 m of the curb and
counts runs of at least 60 m without one, ending runs at road record boundaries.
With both placement passes the two sides have 64.5% and 65.6% coverage,
up from 19.9% and 20.3%. Together they average 65.1%. Long gaps on
those sides total 59.23 km, down from 580.83 km. These measurements
describe the game geometry.

Run `npm run check:atlanta` to check road widths,
connections, building clearance, overlaps, buried roads, bridges, impacts, slope changes and
roadside objects on the combined map. This command builds a temporary copy of the
city with the extension and runs all eight map suites against it. The road test also
compares wheel heights to the visible mesh so a missing bridge surface cannot pass
just because the tire height stayed level. `test/freeway-lanes.mjs` follows every
freeway lane and ramp and fails where something stands in a car's way, a bridge is too
low, or a path turns back. The five places it lets through are listed at its top.

Run `node test/browser/atlanta-mobile.mjs` with Playwright WebKit installed to check
the shared wet I-85 drive. It exercises an iPad using a Mac user agent and an
iPhone with a simulated failed launch and a saved desktop setting. It checks the
touch controls, remote navigation, a transfer to Emory and the route after
continuing. Pass `--url=https://brandeispatrick.github.io/web-engine/atlanta-full/`
to test the published files. These browser profiles do not enforce a physical
phone's memory limits.

The full browser check includes `node test/browser/atlanta-city.mjs --all`. It changes
and cancels a route, starts at all 56 destinations from the map with the whole
metro loaded, then revisits Emory Drive, Downtown and Emory University. A phone page loads
again when a start lies past the area it built; the check follows two of those too. It checks for leftover meshes, retained
road arrays, the street names and recovery on both levels where Andrew Young
International Boulevard crosses the Downtown Connector.

To export 10-second stereo samples of the playable cars in Chrome, run the following
from the repository root.

```sh
tools/team/gpu-share.sh node test/browser/atlanta-sound.mjs --out=../atlanta-audio
```

The audio script accelerates through the actual gearboxes, lifts and brakes with
the game mixer in an OfflineAudioContext. It can export the earlier mix with
`--original` for a like-for-like comparison. No recordings are downloaded.
