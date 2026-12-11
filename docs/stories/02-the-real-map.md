# The real map as a reference

How looking at the real map, then comparing the game's map with OpenStreetMap by program, found faults that reasoning
about the code had missed, and why the owner then said the map must not be copied one to one.

**What was and was not done with Google Maps.** It was looked at, nothing more: the orchestrator opened it in the
owner's own browser (map and satellite views of the Downtown Connector, later one spot each in New York and Miami). No
imagery, screenshot or data from Google is in this repository. Every road and building in the game comes from
OpenStreetMap, baked by `tools/bake-map.mjs`, and the comparison by program used OpenStreetMap too.

## What the owner said

On the evening of 6 December, after an earlier audit had already removed a phantom freeway from downtown Atlanta
(attempts 20 to 22):

> "Atlanta high way is def not built right"

The orchestrator answered with a theory (the real Connector runs below the streets, the game's at street level), said
it was its own reading, and asked which part the owner meant. The reply came the same minute:

> "Look at ur map
> U can use google map for additional details"

## What the AI did

**It looked.** It drew the game's baked map of Atlanta as a flat picture with true road widths, opened the same place
on Google Maps, and pulled the raw OpenStreetMap roads for the city's box. Twenty minutes later it sent a marked-up
map. Three of the faults were in the round's own pipeline, none in the source data:

- the bake dropped every piece of road tagged as covered or in a tunnel, so the freeway had holes wherever a street
  deck or a station crosses it (13 pieces, about 700 m); the two bridge piers a test car had hit stood in those holes;
- the tool written that same day to fit roads between buildings had squeezed a 7-lane and a 6-lane stretch of the main
  line to one 4.5 m lane (364 m), because a station stands over the freeway and the tool narrowed the road before it
  raised the building;
- every one-way main street was built as an expressway, with shoulders and no sidewalk.

![The Connector: the game's map against the real road](pictures/atlanta-connector-map-check.jpg)

*Red: real freeway the game's map left out. Purple: real width built as one narrow lane. Drawn from the game's baked
map and OpenStreetMap data (© OpenStreetMap contributors).*

The theory had the height right and had missed both the holes and the squeeze.

**"Do the same for all four city."** The comparison became a script: fetch the real roads for a city's box, walk each
one every 4 m, and report what the baked map leaves out, narrows or builds as the wrong kind of road. An Opus agent
fixed the bake and fit rules and re-baked the four maps (attempt 27). The script's counts, before and after, in
metres:

| City | Road cut or left out | Built narrower than its lanes | Street built as an expressway |
|---|---|---|---|
| Atlanta | 1,020 to 192 | 364 to 0 | 1,285 to 0 |
| Chicago | 1,435 to 323 | 596 to 43 | none |
| New York | 107 to 0 | none | none |
| Miami | none | none | 1,357 to 0 |

Chicago's lower street level stays out on purpose: the game has one street level.

**Then: design, do not copy.** The lowered freeway needed three builds, partly because the agent forced every mapped
ramp into the world (ramps at 46 %, two ramps crossing inside the cutting). Just after midnight the owner wrote:

> "also when you design the map make sure you design with logic not just 1:1 replicate from map"

That became rule 0 of the world standard: the real map gives the layout and what makes the city recognisable; where it
conflicts with a drivable design, the design wins. Atlanta's interchanges are an edit list of 17 entries, each with
what the map says, what the game builds and why. The map's 29 ramps became 14.

## What is left behind

- [docs/WORLD_STANDARD.md](../WORLD_STANDARD.md) rule 0, and `samples/atlanta-drive/map-edits.json` applied by
  `tools/map-edits.mjs`.
- `test/world-standard.mjs`: no freeway paved narrower than its lanes, and a freeway's main line continuous.
- The comparison script against OpenStreetMap: see [docs/CHECKS.md](../CHECKS.md).
- A habit: when the owner says a place looks wrong, compare it with the real place first and answer with one marked-up
  picture.
