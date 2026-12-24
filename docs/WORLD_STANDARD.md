# World standard: roads, highways, bridges, buildings, names

One definition of how wide, how high and how steep things are, for every city the engine builds from map data.
The figures live in code in one table, [`src/world/standard.js`](../src/world/standard.js); this page explains them.
`test/world-standard.mjs` (roads and buildings) and `test/world-bridges.mjs` (bridges) check every baked city
against it.

**Status, 8 December 2026:** the roads of all four cities follow section 1 (`roadStyle()` reads the table,
`tools/fit-roads.mjs` fits them between buildings, `test/world-standard.mjs` checks them), and their bridges
follow section 2 (the deck solver in `RoadNetwork.js`, checked by `test/world-bridges.mjs`). Atlanta stands on its
real ground since 22 December 2026 (`map/terrain.bin.gz`, baked by `tools/atlanta-metro/terrain.mjs`; ATLANTA_METRO.md,
"Hills") and New York on its own since 23 December 2026 (`tools/city-terrain.mjs`), so "ground that is really lower" (rule
2.1) and rule 3.4 apply to them; Chicago and Miami are built on flat ground (they climb 7 and 2 m over the whole map). Where the ground is flat, rule 2.1b raises a freeway over the streets where the real one runs in a
cutting below them; Atlanta opts in to rule 2.1c instead and lowers its Downtown Connector into a cutting under its street bridges; its interchanges are
designed by rule 0 (an edit list, 14 ramps of the map's 29), so no deck or ramp in Atlanta is steeper than this
standard, and `test/world-bridges.mjs` holds it to that. **Stages:** all four cities are on the full bridge rules
(section 2: which bridges are built, rule 2.1b, what lifts a deck, no sag; `roads.cut` or `roads.bridgeRules`), each
with an edit list for the places the rules cannot settle (rule 0, below); Chicago's river bridges are movable bridges
(`roads.bascule`, rule 2.2). A city on its mapped decks (every way the map tags bridge a deck at its layer height, as
before this standard) is printed by world-bridges, not failed. Of section 3, rules 1
and 5 are what the map bake does. Not built: a merge lane is as wide as its whole ramp, not one lane; a street's
bridge has no sidewalks (rule 2.5); a wall that overlaps a road by under 1.5 m is not pulled back (rule 3.3). Section 5 is built (`src/world/Roadside.js`, checked by `test/roadside.mjs` on Atlanta,
Chicago and Miami). Section 6 (exits, entrances and the verge) is built for all four cities (`test/verge.mjs`; New
York without the freeway kit's guidance). Section 7 (the ground where the driver looks) is built for Atlanta and New
York (`test/ground.mjs`); Chicago and Miami have its driveway rule (7.4) and its plazas (7.6) and keep their plain
sidewalks, lawns and car parks until their own pass. Rules 1.8 and 1.9 (bike lanes, sidewalks to the building line) and the car parks' mapped
aisles (rule 7.8) are in the maps of Atlanta and New York (updated with the bake's `--update`), and so is section 8
(the bare ground by its land use); Chicago's and Miami's maps have none of them until theirs are updated. Atlanta and Chicago also opt in to
rule 2.1d (`roads.rail`): Atlanta's railways and MARTA's elevated tracks cross the streets, the Connector's cutting and
each other on decks, and the tracks out of Chicago's LaSalle Street Station cross Harrison and Polk Streets on steel
girder decks. Rule 1.6's
junction marks are in all four cities (`test/road-markings.mjs`); New York and Atlanta paint them in their own style,
Chicago and Miami in the default one. Rule 1.12 (a road as flat as it is drawn) and rule 2.4's vertical curves hold
in all four cities (`test/road-smoothness.mjs`), with the places not fixed yet listed; Atlanta's cutting is held to
5 cm and 10 % until its ramps' overlaps and gores are rounded. Rule 1.13 (a road curves as it is driven) is in the
four maps (eased by `tools/align-roads.mjs` on 9 December 2026); banking is not built.

Figures are metres. They are United States practice (AASHTO "Green Book", the Interstate standards, NACTO's
urban street guide) rounded to a decimetre. Where the game departs from the real figure it says so.

## 0. The map is the reference; the standard's logic decides

The real map gives the layout and what makes a city recognisable: where the freeway runs, which streets cross it,
where the main ramps join. It is a reference, not a list of ways that must each be built. Where a mapped piece
cannot be built so that it makes sense under this standard (a grade, a clearance, a crossing with no room), the
standard's logic wins, the way a level designer would resolve it: simplify, merge, move or drop the piece. Every
road that remains leads somewhere a car can drive on from, at a legal grade and width, and every bridge, deck and
cutting crosses something. Such changes are data steps on the baked map before the world is built (as
`prepareAtlanta` and `tools/fit-roads.mjs` do), each with a one-line reason; not special cases in the solver.

A city's designed map is an edit list in its settings folder (`samples/atlanta-drive/map-edits.json`,
`samples/chicago-drive/map-edits.json`, `samples/nyc-night/map-edits.json`, `samples/miami-drive/map-edits.json`): each
edit says what the map says, what the game builds and why, and its steps on the map's ways (drop a way, build a bridge
way on the ground, make a way a bridge on a layer, extend a bridge way over the ground way that continues it, join two
crossing ways at a junction, end a way at a junction, close a gap at a way's end, cut a building back from a street
built through it), applied to the baked `city.json` by
`node tools/map-edits.mjs <city.json> <edits.json>` and run again after a re-bake. The game, the corner map, traffic
and every check read that one map. For a freeway the logic is: a driver gets on and off at clear places, about three
interchanges along the map in each direction, each with an off-ramp and an on-ramp; a ramp is kept when it meets its
street at street level at a junction, climbs at no more than 8 % with room for its easing, and crosses no other ramp
or the main line at another height inside a cutting or on a viaduct. A ramp that only leads off the map, duplicates
another route or crosses with no room for a deck is dropped (simplest first), or its crossing becomes a junction, or
its end moves along its street. Atlanta keeps 14 of the map's 29 ramps.

The game has one street level (rule 1.4). Where the map stacks streets (Chicago's Wacker Drive, Columbus Drive and the
streets east of Michigan Avenue over their lower levels), the level that meets the streets around it is the street:
its ways are built on the ground, and what led only to a level that is not built (a ramp, a driveway, a loading
level) is dropped, and so is a lower-level street the map tags level 0 that runs beside or under the street once both
are on one level (Chicago's lower Randolph Drive between Randolph Street's carriageways), and a building that stood
under a deck on the level below it (Chicago's Bridge Powerhouses under Lake Shore Drive); a building that reaches into
a deck's paving is cut back to its edge (the river bridge's bridgehouses). A deck the map puts on a higher layer only because a lower deck runs under it is built on the
layer of what is really under it in the game (Chicago's Lake Shore Drive: layer 1 once its lower deck is not built).
Every deck end meets a road; a way tagged bridge that ends in the air is dropped. A viaduct the real city climbs onto
because its ground falls away stays on the ground where the game's ground does not (New York's Park Avenue round Grand
Central: 6.2 m up in 58 m to 41st Street, at least 11.7 % on flat ground, past rule 2.1b, and leading only to the
map's edge, so its centre lanes end at 41st Street on the ground), and so does a bridge whose crossing lies past the
map's edge (Chicago's West Kinzie Street, up toward its river bridge 8 m before the edge).

## Why

The map gives a road's class and sometimes its lane count. It rarely gives a width, never a shoulder, and it tags
a way "bridge" without saying what the bridge crosses. Before this standard each of those gaps was filled by a
guess, and three guesses were wrong:

- A one-lane freeway ramp was one 3.7 m lane wide, with the bridge barriers standing inside that: 3.0 m to drive in.
- A service road was one 3.0 m lane, two-way or not.
- Every way tagged "bridge" was lifted 6 m per layer, whether or not anything passed under it. On flat ground that
  drew viaducts across lawns.

## 1. Roads

The **travelled way** is the lanes. The **paved width** is the travelled way plus shoulders or parking lanes; it
is what the car can drive on. Kerbs, barriers and sidewalks stand outside the paved width, never inside it.

| Kind | Map class | Lane | Lanes when the map gives none (two-way / one-way) | Shoulder, left / right | Parking lane, each side | Sidewalk, each side |
|---|---|---|---|---|---|---|
| Freeway | `motorway` | 3.7 | 4 / 3 | 1.2 / 3.0 | none | none |
| Freeway ramp | `motorway_link` | 4.6 alone, 3.7 each when two or more | 1 | 1.2 / 2.4 | none | none |
| Main road | `trunk` | 3.6 | 4 / 2 | none | none | 3.4 |
| Expressway carriageway | `trunk`, one-way, the map says `expressway` or `motorroad` (`ex: 1`) | 3.6 | 2 | 0.6 / 2.4 | none | none |
| Main-road ramp, slip lane | `trunk_link`, `primary_link`, `secondary_link`, `tertiary_link` | 4.3 alone, 3.4 each when two or more | 1 | 0.6 / 0.6 | none | none |
| Major street | `primary` | 3.5 | 4 / 2 | none | none | 3.4 |
| Street | `secondary` | 3.4 | 2 / 2 | none | 2.4 | 3.4 |
| Side street | `tertiary` | 3.3 | 2 / 2 | none | 2.4 | 2.7 |
| Local street | `residential`, `unclassified`, `road` | 3.2 | 2 / 1 | none | 2.4 | 2.7 |
| Shared street | `living_street` | 3.0 | 2 / 1 | none | none | 2.7 |
| Busway | `busway` | 3.5 | 2 / 1 | 0.5 / 0.5 | none | none |
| Service road | `service` | 3.0 | 2 / 1 | none | none | none |
| Alley | `service`, kind `alley` | 2.5 | 2 / 1 | none | none | none |
| Driveway | `service`, kind `driveway` | 2.5 | 2 / 1 | none | none | none |

Rules that go with the table:

1. **Nothing the car can drive on is narrower than 4.5 m paved.** A one-way service road, alley or driveway is
   widened to 4.5 m; a two-way one is at least 5.0 m. This is the one place the game is wider than the real thing
   (a real driveway is 3 to 3.7 m): the car is 1.9 m wide and is driven at speed.
2. **A ramp is a road for a car that has broken down as well as one that is moving.** One lane of 4.6 m plus
   1.2 m and 2.4 m shoulders is 8.2 m paved; two lanes are 11.0 m. Edge lines mark the lane; the shoulders are
   outside them.
3. **A lane count from the map wins over the default; a width from the map wins over both** when it is at least
   2.7 m a lane and under 60 m.
4. **Car-park lanes are not roads.** `parking_aisle` and `drive-through` ways are dropped from the roads when the map
   is baked (the aisles go onto their car parks, rule 7.8).
   **A road under something is not built, except a short run of a through road.** The bake drops ways tagged
   `tunnel`, `covered` or below ground (layer or level under 0). A run of such ways of a through class (`UNDER_KEPT`:
   tertiary and up, their ramps, unclassified and residential) is kept as ground road (`u: 1` in the map: something
   stands over it) when, grown through its ends into the other such ways there, every end meets a road that is under
   nothing, it is at most 300 m long in all (`COVERED_RUN`), and it is no lower deck: no road lies along its middle,
   and its layer is not above 0. A run that meets a lower level on its way is judged again along its own street only:
   through the ways of its name, each end where the name is on the ground again, meets a street already kept, or
   stops at a junction under a ground road of another name within 20 m (the end is moved up onto that road, where the
   street crosses it at street level); at least two such ends. So a freeway under street decks or a station, a street under a railway or a
   building, stays on the map; a real tunnel, a run leaving the map's box and a lower street level (Chicago's Lower
   Wacker, Lower Michigan and the lower deck of Lake Shore Drive) do not: the game has one street level. Illinois
   Street, Hubbard Street and Grand Avenue, which pass over Lower Michigan, cross Michigan Avenue at street level.
5. **A road never runs through a building.** `tools/fit-roads.mjs` fits every road between the buildings once,
   on the map data (the bake runs it; a fitted road carries its width in the map). Where the standard width does
   not fit, parking lanes give way first, then shoulders, then the lanes narrow, down to 4.5 m paved. A service
   road with no room for 4.5 m is not built. A way that lies mostly inside a building's footprint (a ramp inside
   a car park or an arena) is not built, and a driveway is cut back where it meets the wall. A street that the
   map runs under a building is kept, and the building is raised 5 m over it.
   **Freeway-class carriageways side by side** whose pavings overlap each give up to half the overlap from their
   shoulders; their lanes stay. A ramp squeezed between two carriageways is its lane alone: Miami's causeway exit to
   5th Street is one 4.3 m lane, 4.5 m paved by rule 1, not the 5.5 m of a ramp with room. It runs its whole 94 m
   between the carriageway it leaves (their pavings overlap 0.3 to 1.3 m: the gore) and the other carriageway,
   0.1 to 1.0 m away at the same height with the barrier between them; 5.5 m would put its lane on the other
   carriageway's paving or leave no room for that barrier. Kept on purpose: the map's two carriageways are right,
   and a lane of 4.3 m between barriers holds the car (standard 2.5).
   **A through road keeps its lanes.** A road of tertiary class and up or a ramp (`THROUGH`) keeps its lane count
   and lane width: a building on its shoulders or parking lanes trims them; one standing more than 1.5 m into its
   lanes is raised 5 m over it when it crosses the centre line, stands on a freeway class (`FREEWAY`: motorway,
   trunk and their ramps) or reaches in from a side and is at most 30 m tall (`BUILDING.span`: an elevated
   railway station, a canopy); a taller building reaching in from a side narrows a street as above (Chicago's Upper
   Wacker Drive at 191 North Wacker). A freeway-class way, or a road kept under something, is never dropped or cut
   back at a wall.
6. **Markings.** Lines are 0.15 m wide. Lane lines are white, 3 m long with 9 m gaps. A one-way carriageway of
   a freeway or ramp has a solid white line on its right lane edge and a solid yellow line on its left. A two-way
   street of two lanes or more has a double yellow centre line. Service roads, alleys and driveways have none.
   Lane lines are counted from the junction the lanes leave, solid for the last 15 m before a stop bar or yield line,
   and end at it (no stop bar: just past the crosswalk). **What each approach to a junction paints follows from the
   map** (`RoadMarkings.js`, figures in `MARKING`), never placed by hand: a crosswalk from 1 m past the junction's edge,
   3 m deep (continental bars on 1.2 m centres; New York's ladder, 4 m with its side lines; two transverse lines on
   Atlanta's minor streets); 1.2 m behind it a stop bar 0.45 m deep where a signal stands within 20 m, the approach
   meets a higher road, or two roads of tertiary class or below meet (TrafficSim's stop rule), a yield line of
   triangles at the end of an unsignalised ramp or slip road, nothing on the road with priority; turn arrows 4 m long,
   3.5 and 27.5 m before the lane lines end, for the turns the roads leaving the junction and their one-way rules allow
   (left from the left lane, right from the right lane, straight on from any; none where a single lane may go every
   way). New York (`roads.markings: 'nyc'`) adds a red bus lane in the outer lane of a one-way main street whose street
   averages 3 lanes or more, or a two-way primary road of 4 or more, from past the crosswalk to 12 m before the lane
   lines end, its line solid, dashed where the red stops; and "don't block the box" hatching (diagonals 2.4 m apart in
   a border) at its biggest square signalised crossings of two main streets (7 or more lanes between them, one of them
   two-way with 4; at most `MARKING.boxes`), drawn from world position so every ribbon sharing the box draws it alike
   (rule 7). No lettering, symbols only. On the detail tier the surface has a cast-iron valve box or manhole in about
   one 13 m stretch of lane in five, a trench cut across one or both sides in one 50 m stretch in five and tar-sealed
   cracks along the lanes, placed by a hash of their position.
7. **One surface on each spot of road.** Two road surfaces drawn at the same height on the same ground fight for
   the pixels: the spot flashes as the camera moves. So every spot of paving has one owner. A road that parts into two
   one-way carriageways around a small island and joins again (both ends at the same two junctions, nothing joining
   in between) is one two-way road on the line midway between them, its lanes added up, when each carriageway is at
   most 150 m long and the island between their paved edges is nowhere 4 m wide (`SPLIT` in standard.js; the map's
   step `mergeShortSplits`, run as the world loads): too small to matter to a driver, and their pavings would lie on
   top of each other. A wider or longer split keeps its island. A way whose paved width overlaps a way running beside it at the same
   level (within 18 degrees, for 8 m or more, farther than 25 m from its ends: `SIDE`) is narrowed so the two meet edge
   to edge (`fitSideBySide`): the lower class gives the higher one room, two of one class (a street's two carriageways)
   share it by their widths, and the narrowed way loses its parking lanes first, then shoulders, then lane width, never
   under 2.7 m a lane or 4.5 m paved. Freeways and ramps are left to the merge code. What still lies on another surface
   at the same height after that (a car park under a street, a service road on the street it leaves, a filler street
   across a mapped one, a ramp's edge on the freeway, a cutting's floor under its road) is cut out of the lower-ranked
   surface as the roads are built, so exactly one surface is left on each spot (`RoadPaving`'s trim): a marked
   road keeps its ground over a gore, that over an unmarked road, that over a car park or a cutting's floor; between
   two of one kind the higher class keeps it (`RANK`; a ramp ranks half a class below its road), then the wider, then
   the one built first. Surfaces more than 4 cm apart are left alone (a cutting's floor under the road above it).
   A footpath, cycleway or pedestrian way drawn as a plain ribbon (`minorPath`, 2.5 cm over the road) stops where a
   carriageway runs, across it or along it (`minorRibbons`, tested every 0.5 m at its centre and both edges): before,
   10,200 m2 of them lay on Atlanta's carriageways and 860 m2 on New York's (Broadway's plaza across the cross streets
   at Times Square). Nothing is hidden with a depth offset. Where ribbons share a junction box they draw the same plain asphalt there,
   so their overlap cannot be seen. `tools/road-overlaps.mjs` finds every spot where two road
   surfaces lie on each other (any `city.json`); `test/road-overlaps.mjs` holds the cities to it.
8. **A bike lane the map gives a street is part of its paved width** (`BIKE` in standard.js; the bake's `bk`
   [left, right] from the map's `cycleway` tags; `roadStyle`). A painted lane is 1.8 m, a track (a lane behind a
   hatched buffer, the map's kerb-separated lanes on Manhattan's avenues and cross streets) 3.0 m with its 0.9 m
   buffer; each is a shoulder outside the lanes, and a parking lane lies beyond it at the kerb: lanes, bike lane,
   parking lane, kerb. Only streets with markings get them (not decks, freeways, expressways, service roads or
   shared streets). A bike lane is a shoulder for rule 5: where the street does not fit, it narrows before the lanes,
   and under 1.4 m (`BIKE.min`) the street draws none. Paint: a solid line at the lanes' edge, another where a parking
   lane lies beyond, diagonal hatching across a track's buffer, green paint (a track all along, a painted lane for
   the last 25 m before a junction) clear of the gutter pan, a bicycle (no lettering) every 60 m; none of it in a
   junction box.
9. **Where buildings line a street, its sidewalks reach the building line.** The table's sidewalk is the least a
   street gets. The bake (`tools/fit-roads.mjs` walkWidths, after the fit) looks across each side of a street every
   4 m: a side is lined when a building stands within 8 m of the paved edge at 60 % of its points or more (`FRONTAGE`).
   A lined street's sidewalk (`sw` in the map) is the gap from paved edge to building that a quarter of those points
   fall under, so three quarters of the street have their building at least that far back; it is never under the
   table's figure nor over 6.0 m. A wider sidewalk does not move the kerb: the paved width stays. Manhattan's avenues
   have 4.5 to 6 m and its cross streets 3.5 to 4.5 m; New York's avenues now average 4.8 to 5.0 m and its cross
   streets 3.9 m (from 3.4 and 2.7). A street with houses set back behind yards is rarely lined (Atlanta: 10.7 of its
   94 km of sidewalked streets are). Where a building stands closer than the sidewalk, the sidewalk runs under it.
10. **Parked cars leave a lane to drive.** A parked car and its collider stand inside its parking lane (a car at an
    angle to the axes is boxed in slices short enough to bulge no more than 0.2 m past its side), and a side's parking
    lane takes cars only where the travelled way left beside them (lanes and shoulders, a bike lane included) is at
    least 3.3 m (`PARK_CLEAR`). A one-lane street (a local street of 8 m: 3.2 m between its parking lanes) parks on
    its right side only; its left parking lane stays empty, so the way to drive is 5.6 m. A street of two lanes or
    more keeps both sides.
11. **Street furniture stays off the carriageway.** No collider of a pole, bin, shelter, hedge or wall reaches 0.2 m
    into a street's paved width anywhere along the piece (`Props.offRoad`; `test/street-kit.mjs` fails at 0.25 m).
12. **A road is as flat as it is drawn.** Along both wheel tracks of every lane (0.85 m either side of its middle), a
    wheel meets no step over 1 cm between two points 0.5 m apart beyond the grade around them, and the grade changes by
    no more than 5 % over a car length (4.5 m: the grade over the next 4.5 m minus the grade over the last). A 1 cm step
    at 20 m/s jolts the body at about 9 m/s2, a 6 % kink at about 10 m/s2; the car itself does not bounce on a flat
    road. What a wheel stands on is what is drawn there: a deck is read from its own drawn triangles (`deckTop`), not
    from its centre line held level past each vertex (a crest's top stood 0.6 m on at its height, a step of the grade
    times 0.6 m: 3.6 cm at 6 %, 6 cm on Park Avenue), out to its barrier where that stands a little past the drawn
    edge (where a lane opens: 0.2 to 0.3 m of Lake Shore Drive's exit to Randolph read the ground 8 m below, 265 m/s2
    on a drive), a bend's outer wedge is part of its deck (it was a hole down to
    the deck's own slab), a deck drawn on the ground is the road and not the sidewalk the raster has under it, and a
    grounded deck node (a foot, a ramp-foot zone) lies on its street and reads at the street's height (the solve left
    such nodes up to 0.25 m off, a 20 cm step at a zone's end in Chicago; a zone spanning Atlanta's cutting read 2 cm
    above the same zone off it, a step on six streets over the Connector; only the zone's ribbon is drawn 2 cm up, so
    the two ribbons do not z-fight). Decks are rounded by rule 2.4's vertical curves. A fork is one surface: the two
    pieces that run on most nearly straight are rounded as one and mitred to each other, and the other branch starts
    on their mitre line and, where its paving overlaps theirs, lies at their height at each station, square to them
    (each branch rounded on its own and ending square to itself left steps of 8.7 cm on the bus terminal's ramps in
    New York and 11 cm on Miami's causeway); so are two pieces that turn under 45 degrees. A sharper turn keeps square
    ends, and their pavings overlap at two heights (Chicago's Taylor Street, a street deck turning 78 degrees into a
    narrower service deck: 34 cm; mitred, the wider end stood open beside the narrower one). `tools/road-smoothness.mjs` walks
    the tracks of any `city.json`, on from one road into the next where a lane runs on (a kink where two ways meet is
    one a car feels too); `test/road-smoothness.mjs` holds the four cities to it, with the places not fixed yet listed
    with their reason and printed (two decks drawn over each other where a ramp leaves, a bend on a steep deck, kinks
    where three deck pieces meet, a sharp turn between two deck pieces, a garage ramp held level over a crossing up to where it comes down,
    the outer corner of a service drive's sharp bend) and Atlanta's cutting held to a step
    of 5 cm and a change of grade of 10 % (two ramps side by side at different heights, a ramp leaving the main line at
    its gore), its places printed.
13. **A road curves as it is driven, not in straight pieces.** OpenStreetMap draws a curve as a few straight pieces
    and the bake's simplification keeps their corners: drawn as given, a street zigzags and a ramp is a polygon. The
    bake lays each road's centre line out again (`tools/align-roads.mjs`, `ALIGN` in standard.js), as road design
    does: ways are chained into through routes where one goes on as another (two way ends meet and nothing else), and
    each corner is spread along the route as an easing curve (curvature rising and falling linearly: a clothoid in and
    out) over at most 120 m on a motorway, 100 m on a trunk road, 60 m on a ramp, primary or secondary road, 50 m on a
    tertiary road and 40 m on the rest, short enough that the line moves at most 1 m off the mapped one (2 m on
    motorways and trunk roads). The line is then pulled back exactly onto every junction node and way end, so
    crossings, the map's ends and the edit list's way names (a class and two ends) stay where the map has them; the
    pull eases in and out between two such nodes (no kink at a node, the line tilted at most 2 degrees). Kept as
    corners: a junction's of 30 degrees or more, and one whose curve would be tighter than half the road's width plus
    1 m (its inner edge would fold). A turn under 2.5 degrees is left as drawn. A route that the curve brings nearer a
    building or the carriageway beside it than the mapped line (rule 5's measures), or nearer the other way of a gore
    where their pavings overlap (a ramp and the carriageway it leaves or joins, running the same way: in Atlanta's
    cutting the ramp climbs beside the main line, and a ramp eased up to 0.9 m nearer put its paving over the
    Connector's lanes: steps of 43 cm), or nearer a road at another level that a deck runs along above or below it, is
    laid again with a smaller shift (1 m, then 0.5 m), and left as mapped if that is not enough. A route with a way
    the city's edit list names in a `mapped` step keeps its mapped line: where the easing breaks a gate no rule here
    foresees (Atlanta: Spring Street and the northbound Connector beside the cutting, each moved under 0.3 m, moved
    the heights the cutting solves by up to 20 cm; an on-ramp eased by 0.46 m lost the roadside kit's guidance along
    40 m of its edge). The two carriageways of a divided road are eased each on its own; the gap between them changes
    by under 0.2 m at the median and at most 1.4 m (Miami's trunk road). Service ways (driveways, alleys, car-park
    roads) keep their mapped lines: driven slowly, and easing them would add half again to a map's road vertices. So
    do decks: the bridge rules (section 2) solve a deck's heights, barriers and openings from its line, and an eased
    deck on Chicago's Lake Shore Drive left a drop beside its edge without a barrier. Where one way goes on as another
    on the ground turning under 45 degrees, the two ends are mitred to each other (`RoadNetwork.joinEnds`), as decks
    are (rule 12): square ends left a notch of open ground on the outside of the turn and paving drawn twice inside.
    Service ways keep square ends (a driveway's short pieces round a sharp bend folded when mitred: a 1.4 cm step in
    Atlanta). **Gate**: `bends` in `tools/road-smoothness.mjs` reads every drawn centre line each metre outside the
    junctions' boxes; a bend is a metre turning more than 5 degrees (`ALIGN.bend`; a corner kept by the rule counts),
    a notch a join of two ways whose end lines differ by more than 5 degrees. `test/road-smoothness.mjs` fails a map
    whose main roads (motorway to tertiary, each class with 1 km or more) have more than 3 bends per km, and prints
    the rest by class and the notches. Not built: banking (a curve's superelevation), and the notches on service ways,
    where a deck's end meets a ground road (the deck solver sets that end) and where two ways meet turning 45 degrees
    or more.

## 2. Bridges

A bridge is a road that passes over something. That is the whole definition, and it decides the height.

1. **A way tagged "bridge" is raised only where something passes under it**: a road, a railway track, water, or
   ground that is really lower (when the city has real ground heights). Where nothing passes under it, it is built
   on the ground as an ordinary road of its class, sidewalks included. A viaduct the map runs on between its crossings
   can be held up whole by the city's edit list (`viaduct`, metres): two carriageways side by side that would each come
   down where nothing passes under it alone lie at two heights (New York's FDR Drive along South Street).

   **1b. A bridge that cannot climb** to its clear height within the maximum grade (10 %) from where it meets
   the ground is settled once for each deck structure (all the pieces joined in the air). Between 6 % and 10 % it
   climbs steeper and is listed. Over 10 %, by what it could not climb over:
   - **A freeway, ramp or expressway** (one-way trunk): the street is built on the ground as an ordinary road, and
     the freeway becomes the bridge. It is raised over the street to the street's clear height plus its own deck
     depth, with the freeway up to 400 m along it and every ramp that joins it, so it climbs at no more than 6 %,
     stays up between crossings that are close together and comes down where the grade allows; its ramps come down
     to their street ends, and a ramp meeting a street at grade meets it on the ground. A street bridge that crosses a raised freeway goes on the ground too, so streets never stack over it.
   - **A railway track:** the street is built on the ground and meets the track at a level crossing, the rails
     flush in the street.
   - **A service road:** the street is built on the ground and meets it at grade.
   - **Another street** (two real streets, one over the other), **water, a lower deck, a building**, or a freeway
     structure that cannot climb itself: the bridge climbs as steeply as it must and is listed with the reason.

   **1c. Cuttings, where a city opts in** (`roads: { cut: true }` in its settings; Atlanta). Which road goes over
   comes from the map: where a street's bridge crosses a freeway or ramp, the freeway is lowered and the street
   stays flat at street level; where the freeway's own way is tagged bridge, it rides its deck over the street.
   The reason: on flat ground rule 1b puts a city's sunken freeway on a viaduct, the opposite of the real city.
   - The freeway's surface is the street's clear height plus the street deck's depth below the ground (6.2 m).
     It stays level between crossings and climbs out at no more than 6 % only where the map says it returns to
     the ground: where it meets a street at grade, or its own bridge. Its own bridge is a deck over every street it
     crosses, even where the map's bridge tag starts a few metres short of the street: the tag's end is no ramp's
     foot on that street, and no freeway bridge lies on the ground with a street through it (the southbound
     Connector over Auburn and Edgewood avenues did; test/world-bridges.mjs fails on it, and lists the two at-grade
     crossings the cutting cannot climb to in time: John Wesley Dobbs Avenue and Leonard Tate Street). A deck's own
     paving past its mitred end is no ground for its barriers' end. Where its lowered way ends with nothing
     going on from it (the map's edge), the cutting runs open through the end. A roof over it never makes a step.
   - A cutting is a hole with a footprint. Every drivable road crossing it that is not itself lowered is carried
     across on a flat deck at its own ground height, whether the map tags it bridge or not; the deck reaches 3 m
     past the cutting's edge. A ground street never dips into the cutting. Barriers run along a deck's two sides,
     never across a carriageway, from wall to wall: wherever a deck's edge has the cutting beside it (more than 0.5 m
     down, rule 5) the barrier runs on to 1 m past the wall, and a deck's edge has no opening but another road's. A
     trunk street's deck over a cutting is a street deck (1.2 m deep): the cutting is cut for it, it is not lifted.
   - A ramp meets its street at street level: its lowered part ends early enough to climb at no more than 8 %. If
     it cannot reach full depth it is lowered as far as that grade allows, and a street deck over it is lifted by
     what the crossing is short of its clear height, with approaches at the street's grade. Only where neither
     fits does the ramp stay at the ground at that crossing, listed by name. In that order: nothing drivable steeper
     than this standard; no wall or gap across a road; streets flat; the freeway at full depth. A ramp under street
     decks stays down between them, as the main line does, and climbs only to its street end; it stays level with the
     main line while their pavings overlap (the gore), and up beside a street it runs along or joins until its
     cutting clears that street's paving.
   - The floor is one paved slab from wall to wall: both carriageways, their shoulders and the median barrier
     between them, and the ramps (carriageways closer than 40 m share one cutting). No ground, lawn, pond, car park
     or plaza is draped inside the walls (`test/buried-roads.mjs`: none over a road, none over it beside its edge
     without a wall), which stand 1.5 m past a carriageway's paving and 3 m past a ramp's (a
     shoulder a car may drift onto). A wall runs straight: the outline's 1 m raster is straightened to within 1 m,
     a step of up to 1.5 m in it taken out, the wall moved out to the farthest point it covers but never over a street,
     sidewalk or building beside the cutting (there it moves in, at most 1.5 m, where that clears it; a street across
     the cutting is cleared by no move: it goes over on a deck). A way's outline follows its own pieces, mitred at its
     bends (a bend's outer wedge left no sliver of ground in the floor). Retaining walls have colliders, their
     front within 0.15 m of the face (a foot barrier's at its lower half), and a barrier stands on top where the drop
     is over 1 m and no deck crosses. Every street deck over the cutting has a collider behind each barrier, from just under its surface
     (a ramp may pass close under it). What is drawn of a deck's edge (fascia, parapet, fence, end posts) stands
     exactly where that collider does: never across a junction on the deck or a ramp's mouth, never a barrier without one.
   - Where a lowered road meets one that is not lowered, the floor slopes between their heights; a road never ends
     in a wall face. Under a main carriageway at full depth the floor is its own height out to one floor cell past its
     paved edge (the step to a ramp beside it falls outside its lanes); a ramp's piece already back at
     street level is no part of the floor. A lowered way's end that another road goes on from ends the floor there;
     only an end nothing goes on from (the map's edge, a ramp cut short) runs open past it.
   - Along each chain of lowered ways (the main line through the splits where its ramps leave, a ramp from its gore
     to its street) grades meet on a vertical curve 20 m long (rule 2.4; `CUT.curve`: the profile averaged over
     20 m, a steady grade left where it is), held where a street meets it, where an earlier chain set it (a ramp's
     gore on the main line) and at a mouth at street level; never above the ground or a crossing's floor.
   - A building raised over a road (rule 3, `mh`) sits at street level where the cutting lowers that road. Every
     raised building, in every city, has a plain concrete underside.
   - Everything that reads the ground reads the floor inside the cutting: cars, traffic, props, roadside kit, the
     map. Nothing stands in it but the freeway's own kit; no pier stands in a lane.

   **1d. Rail crossings, where a city opts in** (`roads: { rail: true }`; Atlanta, and Chicago in steel). A track never
   stops short of what it crosses: it crosses a road, a cutting, water or a lower track on a deck, the way a road
   crosses on its bridge. Before this rule a track's bridge piece was left out, and Atlanta's freight tracks stopped at
   a 116 to 119 m gap over the Connector and 23 to 25 m gaps over Piedmont Avenue and Jesse Hill Jr Drive; the tracks
   out of Chicago's LaSalle Street Station stopped at 128 m gaps over Harrison Street and 19 m gaps over Polk Street.
   - Which one goes over comes from the map: a track tagged bridge, a track above the ground (layer or level over 0)
     or a road tagged as passing under something puts the track over the road. Otherwise they meet at a level
     crossing, unless the track is already in the air there; then it clears the road too.
   - Its deck clears what is under its whole width (a ramp climbing under it at its highest) by rule 2's clear
     height (5.0 m over a road, 4.3 over a service road, 7.0 over a lower track's rails, a road's over water) plus
     its depth: 1.2 m for a railway (a slab between through plate girders 1.6 m tall), 1.8 m for a metro (a box
     girder under a slab with 1.0 m parapets). Over a cutting it stays at least at street level.
   - It climbs and drops at no more than 3.5 % and does not sag between two high points of one raised stretch, the
     way a train runs on (not back through a switch's other branch: a ladder of crossovers does not lead round to a
     high point behind). Where the map says the track goes under (the end of a tunnel), at the map's edge, and at a
     dead end it reaches before it is back on the ground (a terminus on its viaduct: LaSalle Street Station's buffer
     stops) it holds the height of its nearest high point. Such a terminus's throat (every track joined to it) lies
     level across: a track stands at least at the height of a raised track of its kind beside it (1 to 8 m apart), so
     the tracks come down together, with no deck stepping up beside its neighbour. Underground track (a tunnel, a layer
     or level below 0, a metro in a cutting) is not built.
     A canopy the map raises over a raised track (a roof with `mh`: a station's platform roof) stands on its deck. A
     roof just past a terminus's buffer stops (6 m) is its head house: the concourse is at the platforms' level, so it
     is a station building from the ground to its roof's height over the deck.
   - Where a raised track goes under, a portal block 12 m long stands over its end, 5.6 m over the deck, with a dark
     mouth for each track; it stands clear of every road, sidewalk and building, moved back along the track up to
     30 m. A track that runs into a building (a station) goes under there with no block.
   - Tracks side by side at one height (within 1 m, up to 8 m apart) share one deck, with no girder or parapet
     between them. Where a deck's underside is less than 2.6 m over the ground, its sides go down to the ground as
     walls (an embankment), judged at each end of a piece: a wall never reaches down past a cutting's edge.
   - Piers stand on free ground only (no carriageway within 1 m, no sidewalk, building, water or lower track), at
     both ends of each free stretch and every 24 m at most between. A railway's pier is a wall across its deck; a
     metro's is a column and cap, the column moved along the cap to free ground, one bent for two tracks side by
     side. A span over 48 m with no free ground under it is listed (test/rail-crossings.mjs prints them; Chicago has
     none, Atlanta 13: 8 railway and 5 MARTA).
   - Colliders along the girders and parapets, under the slab, at the piers and the portal; none over a carriageway
     lower than its clear height. No tree, lamp or roadside piece stands under a deck too low for it (Props, Roadside).
   - The look is the city's: concrete by default (a concrete slab and wall piers, dark girders); in steel
     (`roads: { rail: 'steel' }`, Chicago) a railway's through girders are black steel with a stiffener every 1.8 m,
     its floor a steel plate on cross beams every 2.4 m (within its depth, so the clear height holds) and its wall
     piers older concrete.

2. **Clear height**, from the surface below to the underside of the deck:

   | Under the bridge | Clear height |
   |---|---|
   | Freeway, ramp, street, a lower bridge | 5.0 |
   | Service road, alley, driveway | 4.3 |
   | Railway track | 7.0 |
   | The roof of a low building (up to 12 m tall) | 0.5 |
   | Water | as the map's layer and the engine's existing water rule give it; in a city whose river bridges are movable bridges at street level (`roads.bascule`, Chicago), no more than over land: a street's river bridge climbs at the grade from its banks, a freeway's deck stays at its height over land |

   A footpath does not raise a bridge. A building taller than 12 m under a bridge is an overlap in the map, not
   something to climb over.

3. **Deck depth** (road surface to underside): 1.6 m for a freeway or expressway, 1.2 m for anything else. So a
   street over a freeway has its surface 6.2 m above the freeway's.
   A road's centre line never has two points closer than 0.5 m (as mapped, cut for a deck or a cutting, or
   subdivided): a zero-length step doubles the mitre and the road flares to twice its width there.
4. **Grade.** No road climbs or drops at more than 6 %, except as rule 1b allows (never over 10 % unless listed
   with a reason). A deck comes back to the ground as soon as this allows
   after the last thing it crosses. It does not stay in the air to reach the next bridge unless the two are
   closer together than the two slopes need; then it stays level between them and does not sag.
   A main road's deck that starts or ends where a ramp on the ground leaves or joins it climbs only past the ramp's
   gore: the exit lane, the gore and the ramp lie on the ground together up to the gore's nose (Chicago's Lake Shore
   Drive at its Randolph Drive exit climbed from the node the ramp leaves, and its deck hung over the ramp's lane).
   **Vertical curves.** Where two grades meet (a foot, a top, a crest over a crossing) the deck is rounded, not kinked:
   along each chain of deck pieces, the longest first, the solved profile is replaced by the smoothest one (least
   change of grade along the deck as drawn) that stays near it over about 6 m (`BRIDGE.ease`), passes through its held
   nodes, its nodes on the ground where a street meets them and the nodes of a chain rounded before it (a ramp is
   rounded onto the main line it leaves, never the main line onto the ramp), runs on level onto the ground past an end
   on the ground (a single piece too, for its foot), and never goes below what passes under it, the ground or a hold
   (0.2 m under a deck held level between two crossings). A deck that lands on the ground between two bridges where no
   street meets it is rounded over, not held at the ground (Miami's flyover went down at 6 % and up at 7 % from one
   point). Its curve is drawn with a vertex wherever the straight line would be 3 mm off. Where the rounding would
   climb steeper over 5 m than the solve's steepest grade allows (10 %, or 12 % where the solve already climbs past
   10 %, a ramp 8 %) or stand 0.3 m higher, the deck is rounded only part of the way: the whole chain's curve blended
   with its solved heights, or that only where it is too steep or high and the rest in full, whichever leaves the
   smaller change of grade over a car length (`RoadNetwork.easeChains`, `DeckProfile.js`).
5. **Width and barriers.** The deck carries the road's full paved width between its barriers. A barrier is 0.45 m
   wide and 0.9 m tall and stands outside the paved width. A street's bridge keeps a 1.8 m sidewalk on each side,
   inside the barrier, and has no parking lanes. Every deck holds a car:
   - Every edge of a deck with a drop of more than 0.5 m beside it (ground, water, a cutting, a lower road or deck)
     carries a barrier, drawn and with its collider. The collider stands 1.1 m over the deck's surface (above the
     drawn barrier, so a car pressed against it is never lifted over), 0.4 m deep, from under the deck; a car at
     40 m/s does not pass it, and a car glancing off it slides along it, about parallel to it (on a slant as straight).
   - An opening only where another road goes on at the deck's height (a junction, a fork, a ramp's mouth), cut to
     that road's paved width; beside a gore only where the ramp across it is at the deck's height. A road's paving
     ends at its last point: the round end a map index gives a road past it is no opening. The road that goes on
     holds a car all the way: a ground road's paving is solid where it is drawn, over the map's water too (a
     shoreline drawn a metre into it: Miami's Terminal Island street left the deck over water), and a ramp-foot zone
     with any part of its width over a cutting is deck, not street (two Atlanta streets had a 2 m strip over the
     cutting's edge where they met their decks).
   - Two decks side by side at different heights: the higher one's edge carries the barrier.
   - No barrier stands on another road's paving at the deck's height: a fork's inner edge, which runs into the other
     branch from the point their edges share, has none (one stood 0.6 m into the bus terminal's ramp for 2 m).
   - A deck's end that nothing goes on from at its height is closed by a barrier: an end in the air (the map's
     edge, a way that stops), or the part of a wider deck's end beside a narrower road it meets.
   - Nothing invisible stops a car and nothing visible lets one through: the drawn barrier stands where its
     collider does (the wall kit's parapet where it dresses a street's deck over a cutting, the deck's own barrier
     elsewhere).
6. **Piers** stand every 25 to 35 m. Never on a carriageway, a track or a sidewalk below, never inside a
   building.

   **6b. Piers under a street's deck over a cutting** stand only on ground no car uses, chosen by logic, not copied
   from a map. First the median between a freeway's opposite carriageways, on the line of its barrier; then an island
   between carriageways running the same way (the main lanes and a ramp or collector) wherever a span is still longer
   than 36 m. Never in a lane, on a shoulder or on a ramp: the pier's base keeps 0.3 m off every paved edge under the
   deck, and its cap, 4 m over the floor, stands over no paving at all (the clear height). A pier line runs along the
   ground it stands on, so a skewed crossing gets a longer cap; a deck that crosses that line flatter than 20 degrees
   gets none. The pier: a cap beam 1.3 m wide and 1.0 m deep under the girders, from fascia to fascia, on two to four
   round columns 0.9 m across (one more for every 6 m or so of cap), standing in a crash wall 1.1 m wide and 1.07 m
   tall (on the median barrier's line, or within 3 m of a paved edge), else on a low plinth; columns and crash wall
   have colliders. Where no such ground lies under a span, the span stays as it is and is listed
   (test/world-bridges.mjs prints them).

   **6c. A freeway's viaduct reads as a bridge from the street under it** (`roads.viaduct`, `VIADUCT` in
   `standard.js`; Atlanta's `?pilot` turns it on for every Atlanta freeway, docs/PILOT.md). Under a freeway's deck
   (1.6 m deep): a 0.45 m slab on girders 2.7 m apart, 0.5 m wide, down to the deck's depth; the piers are bents, a
   cap beam 1.8 m wide and 1.2 m deep across the deck's whole width under the girders, on one 1.2 m column, or three
   on a deck over 20 m wide; where the deck's underside stands less than 4.5 m over the ground at both ends of a
   stretch (the approach), its sides are walls from the ground up (an abutment fill between retaining walls), and a
   face closes each end where the walls start. Without the switch the underside stays one flat quad on rule 6's
   piers.
7. **Nothing stands in a deck.** No tree, lamp, sign or building rises through a deck or stands on the
   carriageway under it. A tree under a deck is removed; a lamp moves to the deck's edge; a traffic signal whose
   7 m mast or arm a road deck passes low over stands on a 4.7 m pedestal pole instead (`Props.buildSignals`).
8. **A bridge that only serves the inside of a building is not built**: a `service` way tagged bridge whose
   length lies mostly inside building footprints or that connects only to other such ways.

## 3. Buildings

1. **Height.** The map's height when it gives one. Otherwise floors times floor height plus 1 m of roof edge:
   3.2 m a floor for homes and hotels, and for the first eight floors of anything; 4.05 m a floor from the ninth
   up for offices and other non-residential buildings. Otherwise a figure by building type and footprint
   (`buildingHeight` in `tools/bake-map.mjs`). No building is taller than 450 m.
2. **Window rows match floors.** The facade's floor height is height divided by floors when the map gives
   both, so a 40-floor tower shows 40 rows.
3. **A building never stands on a road.** A footprint that overlaps a paved width loses to the road when the
   overlap is a sliver (under 1.5 m: the building's wall is pulled back); the road loses to the building
   otherwise (rule 1.5).
4. **A building stands on the ground it is on.** With real ground heights, its base is the lowest ground
   under its footprint, and the wall runs down to it.
5. **The edge of the map.** A building is in the playable city when its centre is inside the map's box or
   within 30 m of it; it is never cut in half at the edge.
6. **A known building looks like itself.** Where the city has a design file (`map/designs.json`), a building
   with a record takes its era, wall material and colour, windows, ground floor, top and ornament from it, and
   every other building keeps the look drawn by chance (ENGINE.md "Building designs"). A record names the
   pages its facts come from (`url`), says how sure it is (`confidence`: high only with a source for both the year and
   the look) and, where nothing was found, that it is a plain guess; no record puts a real name, sign or logo on a
   building.

## 4. How it is enforced

- `src/world/standard.js` is the only place these figures are written in code. `RoadNetwork.js` and the map
  bake read them from there.
- `test/world-standard.mjs` runs over every baked city and fails when a drivable road is narrower than 4.5 m
  paved, a ramp is narrower than its standard, a building stands on a paved width, a freeway-class way is paved
  narrower than its lanes at the standard lane width, or a motorway's end meets no other road (a hole in the main
  line) away from the map's edge (30 m), or a trunk the map does not call an expressway is built as one. `test/world-bridges.mjs`
  fails when a raised deck has nothing under it, a deck is lower than its clear height over what it crosses, a
  deck sags, a tree stands in a deck, a deck passes through a low building, a deck is steeper than 10 % with no
  reason (water, a lower deck or a roof under it, a freeway that cannot climb, a street it cannot climb over), or a
  street built on the ground by rule 1b crosses a deck that does not clear it; in a city with cuttings (rule 1c), when
  a freeway is not 6.2 m under a street's bridge that crosses it, a lowered freeway has no open cutting over it, a
  pier stands in a carriageway, or a pier under a deck over the cutting (rule 6b: its columns, base or cap) stands on
  or over the paving of a road under it (it prints the spans left over 36 m with no ground for a pier); in every city on
  the bridge rules (Atlanta, Chicago, New York, Miami), when a ramp a car drives on (a deck's heights, or the ground the
  car drives on under the centre line, in a cutting its floor; metre by metre, over 5 m) is steeper than 8 % or any
  road than 12 % (`BRIDGE.hardGrade`); in every city, when a wall's or a deck barrier's collider stands in a road's
  driving line (not at an end its barrier closes). It prints the decks steeper than 6 %.
- `test/rail-crossings.mjs` holds rule 2.1d: it fails, in a city whose tracks ride decks (Atlanta, Chicago), on every gap in
  a track (a stretch not drawn and held by no portal: listed with its length and what it would cross), a track on the
  ground where the map puts it over a road, a rail deck under its clear height over a road, water or a lower track or
  under street level over a cutting, a road deck and a raised track that do not clear each other, and a deck collider
  over a carriageway under its clear height; it prints the
  others' findings, the crossings by kind,
  the portals and the spans over 48 m. A rail pier or wall in a carriageway is world-bridges' check.
- `test/road-smoothness.mjs` holds rule 1.12 in the four cities: it walks both wheel tracks of every lane every
  0.5 m as the car's physics reads them, on into the next road where the lane runs on, and fails on a step over 1 cm or a change of grade over 5 % in 4.5 m that is
  not in its list of known places (each with its reason); in Atlanta's cutting it fails over 5 cm or 10 % and prints
  the places under that; it prints the places where a wheel reads over 5 cm off the road drawn, not judged. It holds
  rule 1.13 too: more than 3 bends per km on a main road's centre line fails; the other classes and the notches are
  printed.
- `test/deck-barriers.mjs` holds rule 2.5's barriers in every city: it walks every edge of every deck and fails on
  any metre with a drop beside it and neither a barrier collider (1.1 m) nor another road at the deck's height, and
  drives the city car into a sample of them at 20 and 40 m/s, 10 to 45 degrees, failing if it leaves the deck.
- A city that needs an exception states it in its own settings folder, with the reason.
- `npm run map:check -- <city>` runs these suites and the other map gates for one city or any `city.json`; the order
  to extend a map in, with the gate after each step, is [MAP_GUIDE.md](MAP_GUIDE.md).

## 5. Roadside

What stands on and beside a freeway, placed by `src/world/Roadside.js` from the road network at load (the kit:
`samples/public/roadside/`, built by `tools/blender/roadside/`). The figures are `ROADSIDE` in `standard.js`.

1. **What is a freeway.** Every one-way `motorway` carriageway; a one-way `trunk` without sidewalks (an expressway
   carriageway: the map says `expressway` or `motorroad`) when its named carriageways run at least 150 m per junction on average (Lake Shore Drive, the
   MacArthur Causeway, not a downtown one-way avenue tagged trunk); every `motorway_link`, and a `trunk_link` that
   touches one of those. New York's short expressway stub is left bare by its city settings.
2. **On a deck nothing of the barrier kind is added:** the deck has its own barriers (section 2). A stretch is on a
   deck where the road network's solved height stands more than 0.25 m above the ground under it, read at run time,
   so a freeway that becomes a viaduct loses its ground barriers by itself.
3. **Median barrier.** Where two opposite main carriageways on the ground are at most 12 m apart edge to edge, one
   concrete barrier stands on the line halfway between them, in 3 m modules with a sloped end piece at each end of
   a run (halfway across the narrowest gap within 6 m, so it never reaches into either carriageway); no run shorter
   than 24 m, none across a junction or a ramp's gap.
4. **Guardrail.** Along the right (outer) edge of every ground-level carriageway and ramp, its traffic face 0.5 m
   beyond the paved edge (a one-lane ramp's 1.2 m: a car drifts wide on it), a terminal at the start of each run
   facing the oncoming traffic. Gaps: at merges and exits (the gore and the ramp's opening), wherever another
   freeway carriageway's paving lies within 6 m of the rail (the strip where a ramp runs beside the main line before
   it joins or after it leaves is painted, not railed, so a rail starts only once the two have drawn apart), 8 m
   beyond a junction's radius, where another road or a building is in the way, and where a road's line kinks so
   sharply that a line beside it would fold. No run shorter than 30 m.
5. **Sign gantry.** 200 m before each exit's gore, spanning the carriageway: a tower each side 1.6 m beyond the
   paved edge (on a deck: at the deck's edges, at deck height) and a truss of whole 3 m modules. Where the median
   has no room for a tower, a cantilever from the right edge instead. No gantry or cantilever where a building
   stands on the road or spans it overhead (a raised building part, `MapWorld.raised`) within 40 m along the paved
   width each side of the span: tried 40 m earlier and 40 and 80 m later, else none. Guide panels, white on green, plain text: over
   the exit lane the name of the street the ramp leads to with "EXIT" and an arrow; over the through lanes, when
   there is room, the freeway's name and its compass direction.
6. **Gore.** At the wide end of each exit's gore an exit sign, and in front of it five impact barrels (rows of
   two, two, one) that the car knocks over.
7. **Lighting.** Every 60 m: a twin-arm pole on the median barrier where there is one, otherwise a single-arm pole
   2 m beyond the right edge where nothing is in the way (on a deck more than 3 m up: on its barrier). The engine's own lamp poles are not placed on these roads;
   the kit's lamp heads join the engine's lamp light pool, so the night lighting is unchanged in kind.
8. **Signs.** A speed limit sign (55 mph on a motorway, 45 on a trunk) 150 m into each main carriageway and every
   1,000 m after; a merge warning 60 m before each on-ramp's gore. Delineators every 12 m along ramp curves sharper
   than 300 m radius, on the outside where no rail stands (desktop tier only).
9. **Not placed:** manhole covers and drain grates (the road shader's job). Noise walls: only along an interstate
   (rule 13).
10. **Dressed signs and light** (`roadside: { dressed: true }`; Atlanta's `?pilot`, every Atlanta freeway):
    - an exit direction sign over the exit lane 10 m before each gore's start, from the same kit as rule 5's gantry
      (tried 15 and 30 m earlier, else none); its panel names the street the ramp leads to, "EXIT" and an arrow;
    - on the fascia of every street bridge over a main carriageway, facing the oncoming traffic: the next exit within
      1,200 m on its side of the road, the freeway's name and compass direction over the through lanes, and the
      bridge's street on a smaller panel at the left, as far as the carriageway is wide enough for each;
    - the name of each named street a carriageway's deck passes over, on a plain panel standing on the deck's right
      barrier 40 m before it;
    - a light pole that cannot stand at its 60 m place is tried 10 and 20 m along each way, so no stretch goes dark for
      twice the spacing (rule 7).
    Text only, white on green: no route shields, no logos.
11. **Collision.** Barrier and guardrail runs use long, thin, axis-aligned boxes. Their steps follow the line
    within 0.5 m. A guardrail's boxes sit back from the road to keep their corners behind the face of the rail.
    A median has traffic on both sides. Its boxes stay centered on the barrier and carry the face normal so
    a sliding car follows the rail. Each light pole and each of the two feet of a gantry tower has its own box.
12. **An interstate in a cutting** (`roadside: { interstate: true }`; Atlanta, switched off by `?nobeds`): what lies
    between and beside the carriageways on the cutting's floor (`src/world/FreewayBeds.js`), figures in `INTERSTATE` in
    `standard.js`, checked by `test/freeway-beds.mjs`:
    - **shoulders:** a 3.05 m strip outside every paved edge, concrete beside a main carriageway (paler than the worn
      lanes), asphalt beside a ramp, with a sealed seam, a rumble strip where the road has no shoulder of its own, and
      dirt at the barrier's foot;
    - **narrow medians,** up to 19 m between opposite carriageways: paved, one barrier on the middle line (rule 4 with
      this gap), a glare screen on it. Where the two carriageways lie more than 0.2 m apart in height the barrier
      stands level with the upper one, on a concrete footing down to the lower. Planted medians are the exception;
    - **beds** where a median is wider, and between a carriageway, a ramp and a wall where at least 3.9 m is left after
      the shoulders: a kerbed bed of grass, ground cover and gravel, 3.35 m off the paving, a barrier (medians) or a
      guardrail (elsewhere) 2.7 m off it, a tree (loblolly pine or crape myrtle) every 16 to 24 m, groups of shrubs
      (desktop tier only). None under a deck, round a column or in a gore. No way leads from a lane into a bed; a
      barrier's line on a bank steeper than 2 in 3 (concrete: 1 in 3) keeps its collider and shows no piece;
    - **walls between levels** (`src/world/FreewaySteps.js`): where the floor climbs more steeply than 8 in 10 beside a
      carriageway, by 1.2 m or more over at least 16 m, and is no planted bank, a retaining wall of the wall kit stands
      at the toe with level ground behind it, a collider all along, and a barrier along the upper road's side that
      meets the beds' barriers or turns back to the wall. No bare grey bank;
    - **viaduct medians:** the gap of 1 to 19 m between the two decks of a viaduct at least 150 m long is paved, each
      half level with its own deck, a barrier on the middle line that also takes up a step between them. The decks keep
      their own barriers, so no car drives there: it has no collider. A building of the map whose outline lies under
      that floor and whose roof (with 3.6 m for what stands on it) would reach it is left out;
    - **high masts:** 30 m poles with a ring of lamps where 11 or more lanes lie within 75 m, 165 m apart at least, in
      a bed or on a median's barrier, off every paved edge, deck, wall and steep bank, each with a collider. No
      ordinary pole stands beside one. They and the freeway's ordinary lamps carry their own reach and cone in the lamp
      list (`INTERSTATE.gear.lamp`, `flood`), since a street lamp's 24 m leaves a road under 14 m poles black;
    - **ramps over a road** carry the wall kit's chain link on their parapets, 4 m past the road on either side (not on
      phones); their decks have the finger joints of every deck;
    - **small furniture** (`src/world/FreewayFurniture.js`): mile markers, call box signs, message signs with
      travel-time text, inlets and reflectors along the barriers, and the car pool lanes of the map's `hov` (two solid
      lines 13 cm wide, 16 cm of paving between them, in the dashes' worn paint and in place of the dashes; diamonds
      every 150 m; signs). An inlet lies only where its whole plate rests on the floor (5 cm). Phones get no shrubs,
      reflectors or inlets;
    - **what stays in memory:** the plan (chains, distance fields, regions) is let go at the first update. Play keeps
      about 5 MB of typed arrays: the beds' height, the distance to a wall and the nearest edge over the floor, and the
      shoulders' rows. What draws a tile of the road holds numbers only, never a road or the planning's scope, and a
      tile streamed in later is the one the load would have drawn: it reads the beds by the cutting (`cut.beds`), as
      the network lets go of its own, and the plan rounds its distances to the steps play keeps them in.
13. **An interstate's corridor** (rule 12's option, desktop tier only; `src/world/Corridor.js`, figures in
    `INTERSTATE.corridor`): what stands between the barriers and the city. Each piece follows from the map and a hash
    of its own place, so adding one moves nothing else; none in a gore, in a sight line at a ramp's street end, or
    where a tree, a pole or a sign already stands, and on a deck only the last item's signs:
    - **signs ahead of an exit:** its panel over the road half a mile and a mile before the gore, the distance on a
      small panel beside it; the left tower stands on the median's barrier where there is one. At least 180 m from any
      other sign over the road, up to 100 m on or back to find room, else none;
    - **noise walls:** 5 m of precast panels between posts, where a neighbourhood lies beside the road (four homes or
      more within 75 m of the right edge and 60 m along it, one within 25 m counting twice), 6.2 m off the paving or as
      near as 3.6 m, 3.4 m or more from any other road, in runs of 60 m or more, each module level on the lowest
      ground under it. Not in a cutting or on its rim (its walls do that; the ground within 2.5 m of the road's
      level), before a bed, over a service road or a sidewalk. A collider all along;
    - **camera poles** (15 m, a camera, a radar detector and a cabinet) about every 1,300 m;
    - **ramp meters:** a signal each side of an entrance from a street, 45 m before its gore, where the ramp has 70 m
      or more before it, and a warning sign ahead. Their lenses are dark: the meters are off;
    - **billboards:** 14.6 x 4.3 m faces, one to each direction, 9.5 m up on one column 12 to 24 m off the right edge,
      on three quarters of the places every 520 m, 240 m apart at least; none within about 30 m of a home, 9 m of a
      tree or a pole, in a cutting or by a building, nor where trees hide it from the right lane 55 or 100 m before.
      They name no business (rule 9): peaches, a plea to slow down;
    - **signs beside the road** between the speed limits, every 500 m: lane use and keep-right rules in black on
      white; before a right-hand exit a blue service sign in words (no names, no logos);
    - **crash cushions** (6.4 m) at the free ends of the median barriers, in place of rule 3's sloped end;
    - **on a ramp** of 110 m or more: the advised speed 45 m after the gore (25, 35 or 45 by its sharpest bend), a
      signal ahead 120 m before its street and a wrong way sign turned to that street;
    - **shed tyre treads** on the shoulders, about one in 160 m, never in a lane. No collider;
    - **no empty stretch:** where a carriageway would pass none of the pieces above for 120 m (treads not counted), a
      route marker (class, number and heading in plain plates, no shield), a rule, a detector pole or a blue notice, by
      turns; on a deck a route marker or a rule on its parapet, within 60 m of the place. A place with no room stays
      empty. In a cutting these signs stand at the wall's foot, in front of it, not up on its rim. The signs of
      this rule are 1.35 times the kit's (a street's size).

## 6. Exits, entrances and the verge

What a driver sees beside a freeway, at its exits and entrances, and on the ground next to any road. Built by
`src/world/Verge.js` (the ground and the islands) and `src/world/Exits.js` (the guidance, placed with the freeway kit by
`Roadside.js`), figures in `VERGE` in `standard.js`, checked by `test/verge.mjs` through `tools/verge-check.mjs`. A city
turns it on with `verge: true` in its world settings; all four do. New York's demo has no freeway kit (`roadside:
false`), so its ramps get the verge but not the rails, posts and boards.

**Why.** Before this rule the ground under everything was one mesh with no surface of its own where nothing covered
it: in a city without water (Atlanta) its shader never received a land class and drew its natural blend darkened as wet
ground at a waterline, so the land between a ramp and the main line, along the cutting's rim and between buildings read
as almost black; and the floor of a freeway's cutting was paved with the road's dark asphalt from wall to wall, so the
ground between and beside the concrete carriageways read as a black pit. A road engineer leaves no such ground: every verge a road crosses is seeded or paved, and every exit is
marked, protected and fenced where a car could leave the road.

1. **The verge.** No base ground within sight of a road a car can drive. Ground that no road, sidewalk, park, plaza,
   building or water covers is drawn as one of two real surfaces, by context:
   - **concrete** (a paved apron): under a deck standing more than 1 m over the ground and 4 m beside its edges (slope
     paving under a bridge), in a built-up block (buildings cover a quarter of the 40 m square round the point), within
     3 m of a building's foot, on a pier; a house the map marks with a `garden` counts for neither and keeps its lawn;
   - **mown grass** everywhere else: embankments, open land, yards, and the islands behind the exits' gores.
   The ground shader draws it from a texel every 4 m over the map's box and 80 m past it (no geometry, no draw call);
   in a city with a land class only its urban land is redrawn, natural land keeps its grass, scrub and rock, and past
   the map's box the context ring's painted streets and yards stay as they are (they are the ground there).
   The floor of a cutting (section 4) is the same concrete, a light apron under the carriageways, not asphalt.
2. **The gore** is paved and painted with chevrons from where the ramp leaves the main road to where their pavings are
   4.5 m apart (`RoadMerges.js`, as before).
3. **The island** behind the gore's nose: a kerb 0.15 m tall and 0.3 m wide, 0.3 m off both pavings and across the
   nose, for up to 150 m while the two pavings are within 30 m of each other and no street crosses between them. Inside
   it, grass at street level; in a cutting, where the freeway's floor is paved, a raised concrete slab. Under a deck the
   island keeps its kerbs but no slab (the bridge's piers stand there). No island on a deck: the deck has its barriers.
4. **The nose** of every exit is protected: its impact barrels (section 5.6). An entrance's island ends behind the
   merge, where no car meets it head on.
5. **The ramp is guided along both edges:**
   - a guardrail on the island side for 60 m behind the nose (an exit's first 60 m, an entrance's last), with a terminal
     facing the traffic, where no other paving is within 2.5 m of the rail; the right side has section 5.4's rail;
   - a guardrail on the outside of every ramp curve sharper than 250 m radius (on the left: the outside of a right-hand
     curve; the right has 5.4's);
   - chevron boards every 20 m outside curves sharper than 120 m: the kit's 0.76 x 0.91 m sign, black chevron on
     yellow pointing the way the road turns, no lettering (MUTCD W1-8), 1.6 m beyond the edge or behind the rail;
   - delineator posts every 24 m along both edges wherever no rail, wall, kerb or other paving guides it (MUTCD 3F:
     delineators along every ramp), desktop tier only, like 5.8's; no delineator stands within 1.6 m of a guardrail's
     line (a rail guides that edge; one stood in front of the island rail's terminal at John Wesley Dobbs Avenue);
   - nothing of it on a deck, in a carriageway, in a junction or across a gore.
6. **The check** (`test/verge.mjs`, `vergeCheck(path)` in `tools/verge-check.mjs` for any `city.json`): every freeway
   and ramp walked every 4 m, a probe every metre out to 25 m beyond each paved edge (stopped by a building or a
   cutting's wall). It fails when more than 2 m of a step's probes are bare base ground over more than 0.5 % of the
   line, when a street (looking 15 m) has bare ground beside it over more than 0.5 % of its length, when more than 5 %
   of the ramp edges (outside their junctions with streets) have nothing guiding a car within 3 m of the paving and no
   post within 14 m, or a stretch of that is over 30 m, or an exit's nose has no barrels, or a delineator stands within
   1.6 m of a guardrail. New York's guidance is printed, not judged (no kit).

7. **The floor of an interstate's cutting** (5.12's option): poured concrete with sawn joints 4.5 by 3.6 m along the nearest
   carriageway, a drain line 0.95 m off a wall, dirt only near walls and barriers, no wide blotches; puddles on freeway
   paving and floor are much weaker than on streets. Its pieces follow the floor within 3.5 cm and meet the wall's foot.

## 7. The ground where the driver looks

Sidewalks, kerbs, driveways, tree pits, plazas, lawns and car parks: the surfaces a driver sees most of after the
road. Built by `src/world/Ground.js` (the walk material, the lawn, the car parks' layout and decals) on the road
network's sidewalks (`RoadNetwork.js`) and MapWorld's flat areas, figures in `GROUND` in `standard.js`. A city turns
it on with `ground: { walk, lawn, lots }` in its world settings; Atlanta and New York do. Everything is drawn in the
shader or from one canvas atlas made at load: no texture is downloaded for it. The phone tier keeps the plain
concrete sidewalks (the walk material is desktop only); lawns, plazas and car parks are drawn on both.

1. **Kerb.** 0.17 m over the road's edge (the height the physics gives a sidewalk, `SIDEWALK_LIFT`), 0.3 m wide on
   top, its road-side edge rounded (a 3 cm arris on straight runs). Granite in Atlanta and New York (stones 1.7 to
   2.3 m with joints, speckled), concrete elsewhere (a joint every 3 m, in line with the gutter pan's). The face darkens
   toward the gutter and carries tyre rubber in places. Physics is unchanged: the kerb is where it was, as high.
2. **Sidewalk.** Concrete flags 1.5 m square (New York's 5 ft) laid from the back of the kerb, tooled joints, each
   pour of three flags its own tone, now and then a replaced (paler) flag, a cracked or settled one, a flag patched
   with asphalt; a broom finish close up; a polished walking line down the middle, grime along the building line, gum
   and stains. On main streets (sidewalk 3.4 m: trunk, primary, secondary) a city may lay a brick band along the kerb
   (Atlanta: 1 m, running bond with a soldier course on each edge). Utility covers in the walk (a meter box by the
   kerb, a valve, a vault lid by the frontage) where the city's street kit does not place its own (not New York).
3. **Corners.** The corner patch (kerb return, kerb ramps, tactile pads) takes the same flags in its first arm's
   frame and the kerb band along its curve; the ramps are plain newer concrete.
4. **Driveways and alleys.** Where a service road crosses a sidewalk, the sidewalk stops square on the drive's paving
   (end faces, the kerb dropped to the road), and the drive's ribbon draws a concrete apron across the walk from the
   kerb line, with the drop kerb's seam and a scored joint. Before, the sidewalk ran on at full height over the
   drive while the physics drove the car at road height there (Atlanta 11,514 m2 of it, New York 1,333); now what
   is drawn is what the car drives on, in every city (`test/ground.mjs`: at most 0.4 % of the walk left, at raster
   cell edges).
5. **Tree pits.** Under every street tree standing in a sidewalk, a 1.5 x 1.2 m pit along the kerb: a cast-iron
   grate or open mulch in a brick border, half each (New York's street kit places its own).
6. **Plazas.** Square pavers 0.75 m along the plaza's longest side, each a little lighter or darker than the next
   (New York: the dark granite of its pedestrian streets, 0.6 x 0.3 m in running bond). A plaza is the lowest of the
   road surfaces: by rule 1.7, where the map's plaza overlaps a road, a car park's bays or another plaza, those keep
   the ground. It lies 8 cm up, over the footpaths that cross it, whose plain ribbons would otherwise cover most of a
   square. A square whose outline takes in its streets (`place=square`: Times Square, Herald Square) so paves only the
   ground between them. Before, a plaza was drawn over the road: in New York 17,900 m2 of pavers lay on
   carriageways, 6,100 m2 of it across 7th Avenue at Times Square.
7. **Lawns.** Parks and the mown verge (section 6) a fresh lawn green that varies over tens of metres, the grass
   photo's detail kept; mowing stripes in the parks.
8. **Car parks.** A lot is laid out along its own aisles where the map has them: the bake keeps each car park's
   mapped aisles (`parking_aisle`, which rule 1.4 drops as roads) on the lot (`a` in the map), and each aisle piece
   gets a row of 90 degree bays 2.7 x 5.5 m either side of its 7.3 m two-way lane, the longest aisles first: a later
   piece keeps only the stretches no earlier module covers (a cross aisle through the rows gets no bays of its own;
   neighbours up to half a bay too close keep their rows and lose the bays that overlap). A lot with none is laid out in its
   minimum-area rectangle: rows along its long side, modules of two rows on a two-way aisle (a single row on its aisle
   in what is left), centred across the lot, a 6 m cross aisle kept free at both ends; no rows in a lot where fewer
   than 4 bays fit along. Each row and each aisle is the lot clipped to it, drawn at the lot's height in its layout's
   frame: by rule 1.7 an aisle keeps the ground over a neighbour's bays and the bays keep it over the bare lot. The
   road shader draws the bay lines (0.1 m, white, worn), oil under each bay, polished aisles and one tone per lot. Wheel
   stops (1.8 x 0.15 x 0.12 m, concrete, now and then yellow, 0.75 m in from the head; no collider) stand in the bays
   whose head is on the rows' outer edge; in a lot of 10 bays or more, one bay in 25 (at least one) is accessible: a
   blue square with a white seated figure (no lettering) and the hatched aisle in the bay beside it. A bay counts
   when it lies in the lot, clear of roads, buildings and sidewalks; `world.lots` lists every layout's frame and bays
   (`lot`: its car park) for whatever stands in them (lamps, ticket machines). Lights and furniture are not placed here,
   but a hedge, wall or fence along a lot's street edge stands just outside its outline (behind the kerb where the
   outline runs into the street, rule 1.11) and never reaches more than 0.1 m into a bay that counts (`test/street-kit.mjs`).
9. **Flicker (rule 1.7).** Nothing new lies in one plane with another surface: the decals (accessible bays, tree
   pits) are 4 mm over what they mark with a polygon offset; the walk, the kerb and the aprons are drawn where the
   old sidewalk and ribbons were.
10. **Wires and kerbs outside downtown** (`src/world/Neighbourhood.js`, figures in `NEIGHBOURHOOD`; a city whose look
    asks for it: `StreetKit.js` LOOKS `wires`, `kerbs`; Atlanta). Timber utility poles with three conductors and a
    telephone cable run along one side of 92 % of the primary, secondary and tertiary streets (by name), every 41 m,
    as they always did along residential ones: 0.42 m behind the kerb, or behind the walk where something stands
    there, up to 9 m on or back, never within 1.6 m of a trunk. None within about 200 m of two or more buildings of
    32 m (the wires run underground), under a deck or on a bridge. The wires go on over a junction where the next pole of the same street
    stands within 62 m in line. Each span is one instance of one model, so a line costs a matrix, not a mesh. A trunk
    road that is no expressway (Ponce de Leon and Moreland Avenue) counts as one of these streets.
    Before the houses of residential streets: a mailbox at the kerb, its door to the street, for about half the lots,
    and wheeled bins on the fifth of the streets whose collection day it is. On the larger streets no kerb goes more
    than about 40 m without a piece, lamps and signals not counted: a bus stop where the last one is 260 m off or
    more, news boxes and a bin before a shop, else a parking sign, a hydrant, a speed sign or a telecom pedestal. On a
    third of the places every 150 m a locating crew has left its paint in the outer lane (yellow gas, red power, blue
    water, orange cable), a decal with holes worn in it. All stand off the walking line, with colliders. A low quality setting that drops the utility poles drops these poles too.

## 8. The bare ground between the mapped surfaces

What is left between the roads, sidewalks, buildings, parks, car parks, plazas, water and tracks: in Atlanta 28 % of
the map's box before this section (219 ha; `tools/checks/ground-vs-osm.mjs`), in New York 8.5 %. The real map says
what it is through its land use: yards (`landuse=residential`), campus grounds (universities, schools, hospitals,
churches), commercial grounds, rail and industrial yards, construction sites and vacant lots; and a good part of it
is not mapped at all. The bake keeps that land use (`uses` in the map: rings with a kind `k`; tools/bake-map.mjs
`bakeUses`, also by `--update`) and the verge class (section 6, `src/world/Verge.js`) paints the bare ground by it, by
logic rather than a copy of each lot; figures in `LAND` in `standard.js`. A map baked before its land use (Chicago,
Miami until their update) keeps the verge as it was.

1. **Yards** (residential): mown lawn, concrete round a house's foot (rule 6's verge), a yard tree (the garden mix:
   crape myrtle, dogwood, magnolia, water oak) per 300 m2 of open lawn, none within 4 m of a road.
2. **Campus grounds** (university, college, school, hospital, place of worship; institutional, religious and
   education land): lawn with a tree per 450 m2, none within 5 m of a road.
3. **Commercial grounds** (commercial, retail, office): a concrete apron out to 12 m from a building (forecourts,
   loading yards), lawn beyond with a tree per 900 m2.
4. **Works** (industrial, railway, depot, garages): gravel, worn to bare earth in tracks, concrete out to 6 m from a
   building.
5. **Sites** (construction, brownfield): gravel and bare earth, no trees.
6. **Vacant land** (greenfield, and unmapped ground with no building within 30 m): mown for 6 m along a road, rough
   beyond (unmown grass gone to straw in patches, earth showing through), woods in clumps (loblolly pine and oaks, a
   tree per 100 m2 where the clump noise, 60 m across, is over 0.55, one in seventeen of that elsewhere), no trunk
   within 8 m of a road. Unmapped ground nearer a building keeps the verge's lawn or concrete (rule 6).
7. **Edges.** The class is a texel every 4 m, smoothed 1-2-1 before the ground material reads it, so a surface's edge
   is rounded and soft, never a stair of 4 m steps. Ground a land use speaks for is drawn so even where the land class
   reads natural (the class's urban weight leaves the rest of the natural ground as it was).
9. **Trees drawn.** The vegetation draws at most 12,000 trees unless the city asks for more (`vegetation.max`); the
   ones past it are the last placed, the bare ground's first. Atlanta's desktop tier draws 16,000 (its street trees,
   verge woods and parks already came to 13,600, so the parks' last trees were being left out); its phone tier keeps
   12,000 and so has none of the bare ground's trees.
8. **Where it is not.** Nothing is painted or planted on a park, car park, plaza or water, or within 4 m of a track;
   the trees keep their own distance from roads (above) and 2 m from a building (`test/ground.mjs`).

## 9. Names, lettering and logos

Every word and logo the game shows on a building, a sign, a van or a banner is invented. Real names stay only for
geography: streets, highways, neighbourhoods, parks, rivers, the city, and the transit stations named after them.
Companies get off-brand names; universities, hospitals, hotels, stadiums, arenas and teams get invented names too.
The logos are made the way real chains' logos are made (the owner: "The logo should mimic real logos", and, asked
to choose, real-looking but invented), and none copies or parodies a real one.

1. **The test.** Nobody could take a name or a logo for one real company or institution. Following a category's
   conventions is fine (a bank in a serif with a monogram, a coffee shop with a roundel); echoing one company is
   not: no name a letter or a sound away from a real one, no real mark's outline, no real pairing of colours and
   shape (a red and yellow shell on a fuel pylon, a green roundel with a figure for coffee, yellow arches, a red
   bullseye, a red or green cross on anything).
2. **One file per city.** `samples/<city>-drive/names.json` holds the city's named places (its landmarks, every
   building over about 100 m, each campus, hospital, hotel, stadium, arena and station) and its brand families
   (about a third national, shared with the other cities; the van liveries of `src/world/Liveries.js` are brands
   too), each with its colours and sign shape. A place is keyed by the map records it names, the way
   `landmarks.json` keys a landmark, so it survives a re-bake: the records' names within a radius of a point, or
   the campus land-use area round a point. Nothing else letters a building.
3. **One logo per brand, drawn for it.** `samples/<city>-drive/logos.js` holds a recipe for every brand and every
   place without a brand; `tools/logo-draw.mjs` draws it. No shared icon library: a brand with a mark has its own
   vector paths. The kinds a real street has, mixed: pure wordmarks (about a third), a symbol with a wordmark,
   monograms, emblems and badges (coffee, beer, teams, old firms), scripts (diners, grocers), stacked lockups.
   - **Lettering is worked on, not typed.** A typeface is picked per brand for its trade and age (the machine's
     system fonts; no font file is added), then changed: tracking, case, slant, squeeze, small caps, two tones or
     two weights, a letter replaced by a shape, a shape over a dotless i, kerned pairs, an outline, a block shadow,
     a cut through the letters, rules and swashes, a plate.
   - **Category conventions, never one chain's.** Fuel: bold sans, two strong colours, a canopy band and a price
     pylon. Fast food: heavy or playful type, warm colours. Banks and insurers: a serif or a sober sans, a monogram
     or an emblem, deep colours. Pharmacies: clean sans, never a cross. Grocers: script or rounded type. Hotels: an
     elegant serif or a crest for the upscale, plain bold sans for an inn. Telecom: lowercase geometric sans with an
     abstract mark. Auto parts: heavy italic condensed. Coffee: a roundel or a badge. Hospitals, universities and
     government: a seal or a sober wordmark with a simple emblem.
   - **Colour.** One or two brand colours and a white or a black, flat, high contrast, readable from a moving car;
     the same on every sign of the brand (a brand's place takes the brand's colours, never its own).
   - **A place wears a brand's mark only when it is that brand's**; a family of places (one campus, one hospital
     group) shares one recipe. A van livery's brand keeps the livery's plain mark (`src/world/Marks.js`) beside its
     name, so its sign matches its van.
4. **Landmark models stay unlettered.** The Blender landmarks carry no lettering, logos or numerals; a landmark's
   crown or board comes from its place in `names.json`, drawn into the city's sign atlas.
5. **The sign atlas.** `tools/sign-atlas.mjs` draws a city's logos at build time into one texture per tier
   (`samples/public/<city>/signs/`: 2048 square for desktops, 1024 for phones; two WebPs, the colour and its alpha,
   or a KTX2 where the page loads the Basis transcoder anyway) and an index of where each sign is. A sign is one of a
   few shapes, and each takes the lockup that suits it: side by side on a fascia band and on channel letters; the
   larger of side by side and stacked on a lightbox; stacked over tenant panels on a roadside pylon (a fuel brand's
   three prices; a fuel brand also has a canopy fascia); the emblem or the stacked lockup on a disc; the mark over
   the name on a projecting blade and a lamp-post banner. Every place also has a crown (its logo as cut-out letters)
   and a board (its logo and, after a divider, the rest of its name).
6. **The check.** `tools/checks/names.mjs` (in `npm test` through `test/names.mjs`) compares every name with the deny
   list `tools/checks/data/deny-names.txt` by spelling and by sound, and every logo with the list's looks: what
   some of those names' logos look like, as a kind of business, colours and shapes. A logo fails when its business
   is of that kind, its colours include those colours and its look (its kind, its lettering, what its recipe says
   its mark shows) has those shapes. The deny list is the only file in the repository with real brand names; it is
   read by the check alone and never shipped in a game build. A recipe's `look` is written by whoever draws the
   mark, so the sheet of every sign (`node tools/sign-atlas.mjs --sheet <prefix>`) is looked at by a person before
   a city's names are merged: what reads as clip art, what looks like its neighbour, what echoes a real company.

7. **On the street** (`src/world/Signs.js`, ENGINE.md "Signs"). One brand per shop: its band and its blades show
   the same brand. A national chain is on about a quarter of the shops and no brand on more than one shop in twenty;
   the city's own brands do not repeat within a few blocks; a few bands stay plain. A brand with a projecting sign
   goes where the shop has a blade. Bars, diners, pizzerias and late shops with `neon` light their band as tubes.
   Sign faces sit 1.6 cm proud of the facade kit's face plane (rule 1.7). The tallest record of each place carries
   its crown near the top on its two widest walls; LED screens show only the city's `ad` brands, on walls drivers see
   from the road 25 to 60 m off with nothing in the way, large enough that the logo reads there: a dark framed
   cabinet hung in one rectangle of a wall, between its bay and floor lines and a bay in from the corner, on a plain
   wall where one is near. A city's own lit boards (New York's painted neon, Miami's hotel neon) stay; the brands go
   where a shop has none. At night a sign keeps its colour and its letters: no face lit past what the grade clips to
   white. Lettering in game code outside the atlas (Miami's neon names, New York's screen ads, marquees and fascias)
   passes the same check (`test/names.mjs`).

Built for the four cities (Atlanta 78 places and 67 brands of its own; New York, Chicago and Miami their own names
and logos beside the shared chains); placed on the shop fronts of the facade kit, the towers and the LED screens.

## 10. The street surface as a shape

The road was a flat plane with a good painted surface. This section gives it depth where a driver's eye rests: the
metres in front of the car and the gutter beside it. Built by `src/world/RoadRelief.js` (what the road material adds),
`src/world/RoadPieces.js` (what stands in and lies on the surface) and the walk material's kerb (`Ground.js`),
figures in `SURFACE` and `PIECES` in `standard.js`. A city turns it on with `roads: { relief: true }` and
`ground: { worn: true, litter: true }`; Atlanta does for the pilot region (`?pilot`, docs/PILOT.md). Nothing is
downloaded for it: the relief is one layer drawn on the player's GPU at load, the pieces are made in code, the leaves
and the grit are one canvas atlas painted at load. The physics keeps its flat road.

The first lesson, from the pictures: at the city's hour the streets lie in the buildings' shade, and under that even
light a bump in the normal alone does not read. Depth has to be in the colour too (a crack is dark, a pit has a dark
floor, dirt lies in what has sunk) and in things with an outline of their own.

1. **Lips.** A fresh utility patch stands 6 mm proud, an old one has settled 7 mm, a main's trench along a lane stands
   5 mm proud between sealed edges, a cut across the road has sunk 6 mm, the asphalt stands 12 mm over the concrete
   gutter pan. These bend the light and fade out with distance as the road's own relief does.
2. **Shape.** The street falls 3 % from its crown to the gutters and the pan falls 7 % to the kerb (in the normal: it
   never fades, a wheel does not feel it). At the kerb's foot the pan is damp in stretches (darker, smoother) and
   holds silt in others.
3. **Distress.** One relief layer (2 m square, 512 px, a phone 256: a normal, a height over 32 mm and a pothole field;
   stones of 2 cm, plucked pits, alligator cracks round blocks of about 15 cm that have settled each its own way) is
   laid along the road. It shows where a street fails: along the gutter seam in stretches (from the pan out 0.3 to
   1.35 m), in the wheel paths of an old section in runs, round the edge of an old patch; faintly everywhere, more
   where the surface is darker with age. Where the seam or a patch edge is worst the cracked blocks have gone: a
   pothole 30 mm deep, its floor dark and rough, no tyre polish in it. On the detail tier a pothole's floor is found
   along the view ray (three more reads on its pixels only), so its near wall hides part of it.
4. **No shimmer.** The layer is read once per pixel, at the mip of the pixel's long side, and not at all once that
   side is over 10 cm (full under 4 cm): from the chase camera that is the first 12 to 19 m of road on a desktop, 9 to
   14 m on a phone. `test/browser/flicker-move.mjs` with and without `&norelief` is the check.
5. **Manhole covers.** A cast-iron lid 0.6 m across with a pattern in relief, in a frame, in a collar of patched
   asphalt with a sealed edge (round, 1.2 m across; one in three a square of 1.32 m), standing 4 to 14 mm proud. One
   candidate every 36 m of street, half of them taken: in the middle of a lane (never on a line of paint), 22 m clear
   of a junction's edge (its crossing, stop bar and arrows). Six junctions in ten have one off their middle, where
   the sewers meet. With the relief on, these replace the flat covers Props and the road shader drew.
6. **Valves.** A water valve's lid, 17 cm across in a 0.5 m collar: a candidate each side every 28 m, three in ten
   taken, 1.2 to 1.7 m in from the kerb or the parked cars (in a bike lane: its middle).
7. **Kerb inlets.** A grate 0.9 x 0.42 m in the gutter on a damp apron, and over the kerb a concrete hood 1.4 m long
   and 0.55 m back with a dark throat under its lip. 9 m short of a junction's edge on a kerbed approach, half of the
   places taken, only where 2.4 m of straight kerb has a sidewalk behind it and no driveway, and not within 3 m of a
   parked car. Half of the places without an inlet hold grit swept against the kerb (2 x 0.5 m).
8. **Leaves.** Under every second street tree that stands within 5 m of a kerb: loose leaves over 2 x 1 m of gutter,
   and for seven in ten of those a drift against the kerb (1.4, 2.4 or 3.6 m long; 0.3 to 0.55 m wide; 25 to 45 mm
   high at the kerb, a wedge with a ragged edge).
9. **Each piece is decided by a hash of its own position** (to the decimetre), never by a shared random stream or by
   the order the roads are visited in: a part of the map places the same pieces whatever was placed before it
   (ENGINE.md "Sectors"; `test/road-pieces.mjs` places a grid's pieces with the roads in both orders). Of two of a
   kind that would share a cell, the one whose own place hashes lower stays. A piece is drawn within its distance of
   the camera: an inlet 70 m, a cover 60 m, a drift
   45 m, a valve 30 m, grit 25 m, loose leaves 20 m (times the tier's `reach`). All are instances of one batch: one
   draw call.
10. **Kerbs.** The arris is chipped (`ground: { worn: true }`): bites 6 to 20 cm long and 1 to 5 cm deep out of the
    edge, in about one 0.3 m of kerb in five and one in two beside a stone's joint. The drop kerbs at the crossings, the
    joints and the tyre scuffs are section 7's.
11. **Tiers.** A phone gets the lips, the shape, the layer's normal and colour (256 px) and every placed piece; it has
    no parallax in the potholes and no chipped kerbs (the walk material is the detail tier's).

### 10.1 The freeway surface

These three rules apply to the concrete freeway with relief enabled (docs/PILOT.md, the freeway part).

1. **A ramp is one road.** Where the freeway is concrete, a ramp (a `*_link` road) is asphalt from edge to edge:
   lane and shoulders one surface of one tone, bleached as the freeway's shoulders are. Before, its lane was pale concrete between two strips of black asphalt. The
   ribbon carries the flag (RoadNetwork's `aRoad3.y`, 2048).
2. **Lane lines a driver can read.** A freeway's lane lines are 15 cm wide (a street's 10), worn a third as much as a
   street's. On concrete each dash is painted on a black band 4 cm wider on each side that runs on for a dash's
   length behind it (a contrast marking: 3 m white, 3 m black, 6 m bare), and the right edge line has the band too:
   white on pale grey alone left six lanes reading as one slab.
3. **Slabs, not tiles.** A concrete slab's tone stays within 15 % of the mean (it was 25 %; a replaced slab, one in
   25, is a fifth paler); a transverse joint is overbanded with tar slab by slab, never across every lane at once. A wider
   spread of tone without joints that read from the driver's seat, and a black line from barrier to barrier, looked
   like the seams between pieces of road.

With the relief (`roads: { relief: true }`), a concrete freeway's surface is built up as the street's is (`SURFACE.slab`,
`SURFACE.marker`, `PIECES.joint`, `.drain`, `.sweep`):

4. **Joints with depth.** The sawn joints (every 4.5 m across, along every lane line and at the shoulder) are 24 mm
   wide and 8 mm deep with their sealant below the surface, chipped wider in places where an edge has spalled, and
   the concrete is stained 16 cm to each side: the stain carries the rhythm of the slabs further up the road than
   the cut does. The longitudinal joints, which a pixel holds far longer, are what keeps the lanes apart between
   two dashes.
5. **Old slabs.** One slab in nine has cracked across and been sealed (a line of tar wandering from edge to edge),
   one in twelve has a corner broken off, one in fourteen has a joint's edge in a wheel path cut out square and
   filled with asphalt, 5 mm proud.
6. **Wear.** On concrete the tyres keep their paths nearly clean (a shade of rubber, a fifth of an asphalt lane's):
   what stains a lane is the drip band down its middle, 0.5 to 1.6 m wide and blotchy along the lane.
7. **The shoulder is its own surface.** An asphalt shoulder lies 10 mm under the slabs' edge and cracks in
   stretches as old asphalt does (the relief layer); a ramp's lane and a patch are kept better than a street. On a
   deck the shoulder is the deck.
8. **Markers.** A raised reflective marker stands in each gap of the lane lines, every 24 m, drawn at every distance
   a pixel holds one, on both tiers.
9. **Decks.** A deck is one pour between its expansion joints: no sawn joints across it, no slab's tone of its own,
   no replaced slab. The expansion joints are
   placed pieces: two steel plates whose fingers mesh over the gap (0.32 m over both) between concrete headers
   (0.18 m each), a lane's length each, across the whole carriageway at each end of a deck (where it leaves the
   ground; not where it goes on into the next road) and every 32 m or so between. They replace the joints the detail
   tier's shader drew within 20 m.
10. **Drains.** A grate (0.9 x 0.42 m in a concrete collar) lies at the outer edge of the right shoulder, where the
    shoulder is 0.45 m wide or more (under 0.63 m: a narrower grate): a candidate every 60 m, six in ten taken, only
    where the pavement ends at that edge.
11. **What collects.** Grit, glass and bits of tyre are swept to a freeway's edges (a strip 4 x 0.7 m: a candidate
    every 9 m of each edge, 45 % taken) and into its gores (along both sides of the chevrons, every 5 m where the
    gore is 0.9 m wide or more, three in four taken). A strip lies only where the pavement ends at that edge: not
    along a ramp's edge where it runs into the main road.
