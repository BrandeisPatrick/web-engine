# Checks: is this wrong, and where?

Every program in this repository that answers a question about the engine or the cities without a person driving
the game, in one place. Most were written during the four-cities round, each after a fault someone saw
([BUILD_STORY.md](BUILD_STORY.md)); the ones that lived in a temporary folder are now tools in `tools/checks/`, and
the scripts that let several agents share one machine are in `tools/team/`. To extend a map or add a city, the order
to run them in is [MAP_GUIDE.md](MAP_GUIDE.md).

Output (pictures, JSON, the OpenStreetMap cache) goes to `$CHECKS_OUT`, by default `web-engine-checks` in the
system temp folder. Coordinates are the bake frame: metres from the map's centre, x east, z south, as in `city.json`.
"GPU" means the check opens Chrome and draws: on a shared machine run it through the queue (last section).

| Question | Command | Clean result | Time, GPU | Where it came from |
|---|---|---|---|---|
| Is the engine still right? | `npm test` (`-- --jobs=3` beside other work) | `N/N suites passed` | about 70 s at 3 jobs; no | The engine's own suites |
| Does every road meet the world standard? | `node test/world-standard.mjs [--city=<name>] [--map=<city.json>]` | `All world-standard checks passed.` | 2 s; no | "Some roads are too narrow to drive. There should be some standard definition." |
| Do the bridges make sense? | `node --import ./test/helpers/dom-shim.mjs test/world-bridges.mjs [--city=...]` | `All bridge checks passed.` (judged in every city of its `RULE_CITIES`, all four; a city outside it prints SEEN lines) | 17 s; no | "Some of the bridges make no sense" |
| Does every track cross on a deck, with no gap? | `node --import ./test/helpers/dom-shim.mjs test/rail-crossings.mjs [--city=...]` | `All rail checks passed.` (judged where the tracks ride decks, Atlanta and Chicago; the others print SEEN lines) | 7 s; no | "Rail must cross roads and the Connector on real bridges, not stop at a gap" |
| Does every raised deck hold a car? | `node --import ./test/helpers/dom-shim.mjs test/deck-barriers.mjs [--city=...]` | every line PASS: 0 m of deck edge with a drop beside and no barrier collider, every drive into a barrier stays on the deck | 11 s; no | "A car running wide on a bridge goes off it" (Chicago's Lake Shore Drive exit, Miami's causeway exit ramp) |
| Does a map that is not a square build right (city.json v2: the paged raster, the outline, its edge wall)? | `node --import ./test/helpers/dom-shim.mjs test/map-outline.mjs`; pictures: `node test/browser/map-outline.mjs [--map=<city.json>]` | all PASS; the pictures (test/browser/out/map-outline/) show the red wall runs along the outline and the corner map's paper outside it | 3 s; no (pictures: GPU, second lane) | "Focus on Atlanta go" (the maps grown past their squares) |
| Do merges, exits and lane drops build right? | `node test/road-merges.mjs` | all PASS | 2 s; no | The freeway merges track |
| Is the freeway kit out of the lanes and off the decks? | `node --import ./test/helpers/dom-shim.mjs test/roadside.mjs [--city=...]` | all PASS | 7 s; no | The freeway kit track |
| Can a car drive every freeway lane? | `node --import ./test/helpers/dom-shim.mjs test/freeway-lanes.mjs [--city=...] [--map= --terrain=]` | all PASS: nothing solid within 1.0 m of a freeway lane's or path's centre up to 1.9 m, 5.0 m clear under every deck over one, no path between two freeways turning back, no dead lane; known places are listed with their reason | 30 s; no | `npm run check:atlanta` runs it on the hills |
| Is the ground where the driver looks laid out right (car park bays, accessible bays, no sidewalk at kerb height over a driveway, no plaza or footpath over a road)? | `node --import ./test/helpers/dom-shim.mjs test/ground.mjs` | `all passed` | 8 s; no | "The map or the buildings need way more detail" (the ground pass, standard section 7) |
| Do the landmarks sit on their map records? | `node test/landmarks.mjs` | all PASS | 1 s; no | The landmark track |
| Is every name invented, nowhere near a real company's, and keyed to the map; does no logo pair a real chain's colours with its kind of shape (standard 9)? | `node tools/checks/names.mjs [--city=atlanta]` (in `npm test`: `test/names.mjs`); the sheet of every sign: `node tools/sign-atlas.mjs --sheet <prefix>` | `clean` (a clash names the brand, the chain, the colour words and the look words it was judged on); the sheet looked at by a person: the look words are written by whoever drew the mark | 3 s; no (the sheet: Chrome) | "Avoid direct naming of the brand, but we can use some off brand naming"; "The logo should mimic real logos" |
| Is one city's map sound, all gates at once? | `npm run map:check -- <city \| city.json>` | `every judged gate passed`, exit 0 | about 1 min; no (network once) | "When we extend the map, these problems will come over again" |
| Does our map leave out a real road, narrow it, or build one that is not there? | `node tools/checks/map-vs-osm.mjs <city> [--png=out.png]` | only what is on purpose: Atlanta 486 m cut (its covered side streets and a few ramps), Chicago 323 m, New York and Miami 0 | 30 s first, 1 s cached; no | "Look at your map. You can use Google Maps." |
| Do two road surfaces fight over the same ground (standard 1.7)? | `node --import ./test/helpers/dom-shim.mjs tools/road-overlaps.mjs <city.json> [--prepare=module:export] [--cut]` | 0 places in every city (Atlanta, Chicago, New York, Miami); `test/road-overlaps.mjs` in `npm test` fails on any | 6 to 11 s; no | "The asset is flashing irregularly." "Is there a way to quickly diagnose where?" |
| Is a road under the ground, or below the ground beside it with no wall (standard 2.1c)? | `node --import ./test/helpers/dom-shim.mjs tools/checks/buried-roads.mjs <city \| city.json>... [--list=N]` | 0 places of either kind in every city but one known `drop` in Atlanta; `test/buried-roads.mjs` in `npm test` fails on any other | 4 to 7 s a city; no | Freedom Parkway east of Boulevard ran under an unbroken lawn in the game |
| Does every road curve as it is driven, with no zigzag and no notch where one way goes on as another (standard 1.13)? | the same suite: its bends lines; any map: `bends(world)` in `tools/road-smoothness.mjs` (the tool's CLI prints the worst) | `PASS  <city>: main roads under 3 bends over 5 deg in a metre per km` in every city; the other classes and the notches printed | with the line below; no | The owner, after driving Atlanta: many roads zigzag instead of curving |
| Is every lane as flat as it is drawn (standard 1.12)? | `node --import ./test/helpers/dom-shim.mjs test/road-smoothness.mjs [--city=...]`; any map: `tools/road-smoothness.mjs <city.json> [--prepare=module:export] [--roads=module:export]` | every line PASS: no step over 1 cm and no change of grade over 5 % in 4.5 m outside its known list (in Atlanta's cutting none over 7 cm or 10 %, the rest printed) | 30 s; no | "The road is not very flat. Sometimes also it looks flat, but it's not very flat." |
| Is a city's design file sound (well formed, every record on a footprint of the map)? | `node tools/building-designs.mjs check <city>`; `test/building-designs.mjs` in `npm test` also checks that a building without a record keeps its look | `N records, all well formed and on the map`; all PASS | 1 s; no | The building designs experiment |
| Do neighbouring buildings look alike, and do the designs change that? | `node tools/checks/sameness.mjs <city> --area=<name> [--style=<module>:<export>]` (Atlanta: `--area=peachtree-fairlie-poplar` with the style `ATL_STYLE` of `samples/atlanta-drive/dress.js`) | measurements, no verdict: the street-facing neighbour pairs alike (window type, wall set, colour family), distinct looks, chance against the design | 1 s; no | The building designs experiment |
| What does our map look like here? | `node tools/checks/draw-map.mjs <city> <out.png> [--box=x0,z0,x1,z1]` | a picture to set beside the real map | 3 s; Chrome to save a PNG (`.svg` needs none) | "Look at your map" |
| Where does a city's charted area lie on the real roads, and which roads leave it? | `node tools/checks/area-vs-osm.mjs <city> <out.png> [--box=x0,z0,x1,z1]` | a picture of the parts of `samples/<city>-drive/area.json` (core, districts, corridors, starts) over the real roads, and the list of real roads that cross the outline: the ends a design has to close ([docs/cities/atlanta.md](cities/atlanta.md)) | 40 s first, 3 s cached; Chrome to save a PNG (`.svg` needs none) | "It does not need to be exact 1:1 but important stuff needs to be kept" |
| What does our map leave as bare ground, and what does the real city have there? | `node tools/checks/ground-vs-osm.mjs <city> [--png=out.png] [--box=...]` | the bare share by real kind and land-use tag (Atlanta 28 %: 13.4 % nothing mapped, 11.9 % land use with no surface; New York 8.5 %), what our map's land use makes of it, the largest bare patches, the real buildings we lack | 50 s first, 3 s cached; Chrome for the PNG | "The map is not suitable for a game" |
| How high is the game's ground at many points, for a model that has to meet it? | `node --import ./test/helpers/dom-shim.mjs tools/checks/ground-at.mjs <city> x0,z0,x1,z1,cell [more] --terrain=samples/public/<city>/map/terrain.bin.gz --out=file.json` | a grid of heights in cm, roads and walks laid; `tools/blender/landmarks/atlanta_ponce_ground.json` is one | about 20 s; no | A bridge, stairs and railings on a site that falls by five metres |
| What does this place look like from here? | `node tools/checks/shots.mjs <city> tools/checks/data/<city>-shots.json <prefix>` | the pictures | about 1 min; GPU, second lane | Every before/after of the round |
| What a piece of the works kit or a street-life scene looks like? | `node tools/checks/works-shots.mjs <out prefix> "scene=works" "<eye>><at>[>seconds]" ...` (its header) | one picture a view, pieces and triangles | about 20 s; GPU or not | A scene alone on a flat street, before looking for it in a city |
| Many questions of one city without loading it each time (pictures of any street, draws, triangles and heap at the bench views, any value of the running game)? | `node tools/checks/live-page.mjs <city> <folder> [--query="&t=noon"] &`, then the commands `<folder>/1.js`, `2.js`, ... (its header) | the answers in `<folder>/1.out`, ... | the load once (1 to 2 min without a GPU), then seconds; GPU | The large maps: a page load per question was most of the time |
| What does a driver see on this street (signs, shop fronts, lights), from the game's own chase camera? | `node tools/checks/street-shots.mjs <page \| city> <shots.json> <prefix> [--query="&time=dusk"] [--quality=mobile] [--close] [--aim] [--traffic]` (`--close`: four more pictures per shot from 2 to 20 m, the kerb, the wall beside the car, the road surface and the driver's eye; `--aim`: pictures on foot of the surfaces nearest the car, the sidewalk, a wall, a tree's bark and a lawn, each from 3 and 8 m; `--traffic`: the moving cars and the near car models stay; a shot: `{ "name", "car": [x, z, heading] }`, `{ "name", "start": true }` or `{ "name", "shops": k }`, the k-th street with the most shop fronts; `"road": true` puts the car on the nearest street's centre line, `"look": [x, z]` turns it toward a point; the place used is printed, to pin for the after pictures) | the pictures, the same places before and after | about 1 min a page; GPU | The shop signs: New York at night and Atlanta at dusk |
| What do the micro detail's layers look like (sand, blades, bark, wood)? | `node tools/checks/micro-layers.mjs <out.png> [--size=512]` | a picture: per layer, lit, its albedo factor, its second value | about 30 s; GPU | Bark that read as snake skin |
| How much of what a view lacks is light, and how much models and textures? | `node tools/checks/light-ref.mjs <out> [--query="&pilot&t=noon"] [--views=shops,walk] [--tag=noon]` | A (the game's frame) beside B (the same frame, its diffuse light traced), the units check and the table of the game's indirect light over the traced one | about 2 min a view; GPU, second lane with `GPU_LIMIT=1400`, and 8 CPU threads | The pilot's light reference |
| Bake the stored light of a region (docs/LIGHT_VOLUME.md), or bake it again after its streets changed | `node tools/checks/light-bake.mjs capture <work> --box=x0,z0,x1,z1`, then `trace <work> --tier=desktop`, then `pack <work> --tier=desktop --name=<region> --to=samples/public/<city>/light` (and the same two for `--tier=mobile`) | the store's error against the traced light by the way a face looks, and the two files a tier fetches | capture 2 to 4 min, GPU, second lane; trace 8 min for 0.16 km2 on the desktop grid, 8 CPU threads, through `cpu-run.sh` | The pilot's stored light |
| How much did a picture change? | `node tools/checks/pictures.mjs diff a.png b.png [change.png]`, `... sheet spec.json` | `changed` near 0 % for "nothing should change" | seconds; Chrome | The test picture that differed between loads |
| Can a car drive every ramp, bridge and main street? | `node tools/checks/drive.mjs <city> tools/checks/data/<city>-routes.json [--only=a,b]` | `all N route(s) clean` (no hits, no falls, every route done) | 1 min load, then about 30 s a route; GPU, second lane | The bridge work in Atlanta |
| Does the traffic flow, or jam in a junction? | `node --import ./test/helpers/dom-shim.mjs tools/checks/traffic-flow.mjs <city> [--at=x,z] [--src=dir]` | measurements, no verdict: before and after a change on the same points and seeds, nothing worse | about 20 s a 10-minute run, three runs; no | "Every Midtown drive queues on Boulevard" (the divided roads' junctions) |
| How many cars does the driver see, and from where? | `node --import ./test/helpers/dom-shim.mjs tools/checks/traffic-count.mjs <city> [--tier=mobile] [--route=a,b] [--src=dir --count=n --far=s,m]` | measurements, no verdict: cars seen at the start and on a drive at 27 m/s, by source (the fleet, the far cars, the parked cars) and distance, the cars per lane-km within 200 m and the share standing; before and after a change to the traffic | about 1 min a tier; no | "Way too many cars" (Atlanta) |
| Do the Peachtree models work at either spawn? | `node --import ./test/helpers/dom-shim.mjs test/atlanta-details.mjs` | The mobile files stay within budget, both tiers assemble the kit, placements clear the road, light slots recycle and trees survive camera turns | 1 s, no | [Pilot views and library](PILOT.md) |
| Do both pilot starts drive on both tiers within their first download budgets? | After the build run `tools/team/gpu-run.sh tools/team/quiet.sh node tools/checks/pilot-drive.mjs`. | Checks the route, vehicle, model counts, lights, clock and first download. Prints the frame rate over eight seconds. | GPU, main queue, quiet | [Atlanta pilot](PILOT.md) |
| How smooth are the raised spans and the cutting with the pilot on? | `node --import ./test/helpers/dom-shim.mjs test/road-smoothness.mjs --city=atlanta --pilot` uses the same limits as the regular route. |
| Which lamps and guide signs appear on the Connector, and do any piers block a lane? | `node --import ./test/helpers/dom-shim.mjs tools/checks/pilot-freeway-plan.mjs` |
| What do the seven freeway views cost over two rounds? | `node tools/checks/pilot-freeway-time.mjs mobile <out.json>` or replace `mobile` with `desktop`. Use the quiet GPU queue. |
| What does an option cost at a street view? | `node tools/checks/view-cost.mjs <page \| city> <shots.json> --queries="off=&pilot&norelief;on=&pilot" [--quality=mobile] [--hide=<object name>] [--rounds=3]` | measurements, no verdict: the variants' medians and each run | about 1.5 min per variant per round; GPU, main queue, quiet | The pilot's road surface (an option behind a query, not a commit) |
| Do the street surface's placed pieces look right up close? | `node tools/checks/piece-shots.mjs <page \| city> <prefix> --query="&pilot" [--quality=mobile] [--at=x,z] [--types=cover,inlet]` | pictures to look at; prints each kind's count | 2 min; GPU, second lane | The first manhole collars were square by a mistaken option and the leaves were stripes |
| Why has this carriageway no shoulder, where does this deck begin? | `node --import ./test/helpers/dom-shim.mjs tools/checks/road-list.mjs <city> x0,z0,x1,z1 [--all]` | a list to read: each freeway road in the box (bake frame) with its lanes, lane width, shoulders, and a deck's foot zones and clearance | 20 s; no browser |
| Did this change make a view slower? | `node tools/checks/perf-ab.mjs <base-ref> [view ...]` | tip within the base's own spread, picture `same` | about 1.5 min per view per run, four runs; GPU, main queue, quiet | "One run is not a measurement" (attempts 18 and 19) |
| Which systems make a frame's draws, and what does sending them cost the main thread? | `node tools/checks/draw-census.mjs [view ...] [--poses=a,b] [--query=k=v] [--out=f.json]` | measurements, no verdict: per pose the WebGL calls, sub-draws and triangles per pass and system, render(scene) and shadow ms, the hottest functions | about 4 min for the eight bench views; GPU, main queue, quiet | "The frame sends far more than it shows" (the batch culling lab) |
| Is cluster LOD as good as the hand-made levels, and no slower? | `node tools/checks/cluster-ab.mjs [--tiers=desktop,mobile] [--variants=clod:,levels:noclod] [--only=text]`; a slow pass: `--pass=<landmark> [--shots]` | per view the variants' ms within each other's spread, picture change near 0 % at the bench poses; the pass: no step where the change of detail alone changes more than a few tenths of a percent of the pixels | about 15 min both tiers; GPU, main queue, quiet | The cluster LOD lab (render/ClusterLOD.js) |
| Does the car the player drives look better than its older files, and what does a frame with it cost? | `node tools/checks/car-ab.mjs --vehicles=<folder of the older files> [--page=atlanta-drive] [--tiers=desktop,mobile] [--query=pilot&t=night] [--cars=saloon,crossover]` (pictures: the game's chase camera and six fixed views round the car, old and new, per tier); `--time [--rounds=2]`: the chase view's GPU ms, the variants loaded in turn | the pictures side by side (`pictures.mjs sheet`); with `--time` the change of the medians (a tenth of a millisecond is its noise); the car files each tier fetched, in bytes; `--cars`: each picked in turn in one page load, with what the pick fetched | pictures 2 min a tier; `--time` 5 min; GPU (pictures: `gpu-share.sh`; `--time`: the main queue under `quiet.sh`) | the script's header |
| What does a longer map cost, and what gives out first? | `node tools/checks/long-map.mjs [--km=5,10,20] [--tiers=desktop,mobile] [--angle=deg] [--heap] [--cpu] [--arrays] [--held]`; a city: `--page=atlanta-drive [--query=noverge]`; a saved build: `--dist=dir` | measurements, no verdict: per length and tier the load by phase, heap (at ready and after GC), raster, colliders, what goes to the traffic worker, the frame standing and driving; each per km and where heap and frame meet their budgets; `--heap`, `--cpu`: the load's allocations and time by function; `--arrays`, `--held`: the large arrays made and those still held | about 1.5 min a length and tier; GPU, main queue, quiet | "Grow the maps past their squares" (step 1 of the plan: measure first) |
| What does a city's load build, allocate and keep, without a browser? | `node --import ./test/helpers/dom-shim.mjs tools/checks/world-load.mjs [--city=atlanta,...\|long-map:<km>] [--heap [--callers=fn]] [--cpu] [--sectors] [--held] [--runs=N]` | measurements, no verdict: the load by phase, the heap after GC, the collections while loading (young, full, the old garbage), a fingerprint of everything built (the same before and after a change to how, not what), by function what was allocated, promoted and kept | 6 s a city, 30 s with `--heap`; no | Sector streaming (step 7 of the plan): the load's garbage, measured on the CPU between GPU runs |
| What does a city page's heap still hold as played, and what keeps a kind of object alive? | `node tools/checks/heap-held.mjs [page] [--tier=desktop] [--shapes=name:p,q;...] [--keep]`; a saved snapshot: `--read=<file.heapsnapshot>` | measurements, no verdict: as played no road of the road plan alive, its segments only in the decks' hash | about 1.5 min (and a build when dist/ is older than the sources); GPU, second lane (`--read`: no) | The road plan's paging: the browser saved less than headless, and a snapshot found who still held it |
| What does a road tile cost to build, in all and per step? | `node --import ./test/helpers/dom-shim.mjs tools/checks/road-tiles.mjs [city ...] [--drop] [--src=dir]` | measurements, no verdict: a change to the road surface's parts costs what the base did, the longest step a few ms | 5 s a city; no | The road plan's paging: a tile's parts now decode their packed numbers |
| Is it faster than the baseline, with the same picture? | `npm run perf [view ...]` (`-- --query=k=v`: a page flag on every view, for an A/B of an option; never with `--update`) | exit 0 (2 is noise: run again) | 1 to 2 min per view; GPU | The performance ratchet ([bench/README.md](../bench/README.md)) |
| Does play hitch or compile a shader? | `node test/browser/played-frame.mjs [page]`; `--route` for the 60 s drive at any size | no frame over 50 ms, no compile in play | minutes; GPU | Miami's freeze at 80 km/h |
| Does the highway drive hold a steady 30, and how far up the road does the city reach? | `node test/browser/played-frame.mjs --highway [page] [--quality=mobile] [--shots=dir] [--dist=dir]` | `highway: pass` (phone: no frame over 50 ms, triangles and heap inside the phone budgets; desktop: median inside 20 ms, no frame over 50 ms) | about 8 min a tier; GPU, main queue | "Highway speed: load further ahead, traffic to the horizon, cheap far buildings" (step 6 of the plan to grow the maps) |
| What does each frame send the GPU: uploads, new buffers and textures, draw lists, first program-target draws? | `node test/browser/played-frame.mjs --highway --probe [page] [--trace] [--out=f.json]` (or `--route --probe`) | measurements, no verdict: per frame mean and most, the worst frames' own, every frame's in `--out`; with `--trace` the GPU process's long tasks | as the drive; GPU, main queue | The capped highway's long frame in Atlanta (2026-12-10) |
| Does it flicker? | `node test/browser/flicker.mjs`; `flicker-move.mjs` with the camera moving | within budget | minutes; GPU | The owner saw windows flash while the still test passed |
| What do a city's textures cost on the GPU, and do they hold compressed? | `node tools/checks/texture-budget.mjs [view ...] [--psnr] [--shots=dir] [--query=synth=all]`; the encoder alone: `node test/browser/texture-compress.mjs` (in `npm run check`) | measurements and pictures, no verdict; the encoder test passes | about 2 min a view; GPU | The texel budget: 1.35 GB of desktop texture memory, none of it compressed |
| Where does a frame's time go? | `node test/browser/anatomy.mjs [page ...]` | measurements, no verdict | minutes; GPU | "Make it fast the hard way" |
| How much detail does a frame show per millisecond? | `node test/browser/detail-metric.mjs [view ...] [--all] [--out=f.json] [--compare=old.json] [--from=perf.json] [--query=k=v]` (`--from`: the times of an `npm run perf` result instead of measuring; `--compare=old.json --to=new.json`: two saved runs, no browser); `--selftest` for the known scene alone | `self-test (known scene): pass`, then measurements, no verdict: visible triangles per GPU ms per pose, waste, texture MB, magnified pixels | about 3 min a view; GPU, main queue, quiet | "Draw far more detail per millisecond, and progress must be a number" (the rendering programme) |
| Does a Blender model keep the car contract? | `check_contract()` in `tools/blender/lib/export.py`, run by every export (`tools/blender/export_game.py`); `test/vehicle-model.mjs` in `npm test` | the export finishes; the suite passes | with the export; Blender, no browser | The first Blender car in traffic |
| How much did the team do? | `node tools/team/agent-usage.mjs <folder of agent-*.jsonl>` | per agent: model, tool calls, output tokens, active minutes | 1 s; no | The build story's team table |
| Did a merged change move the numbers that matter? | `python3 metric/metric.py measure` (the merger alone runs `record`) | the table in [metric/README.md](../metric/README.md) | about 20 min; GPU | The metric loop |
| Everything before a change is merged | `npm run check` (quick), `npm run check:full` | `check quick: passed` | 1.5 and 9 min; GPU | [AGENTS.md](../AGENTS.md), "Commands" |

## The map checks

### `npm run map:check -- <city | city.json>`

Runs every gate that needs no browser for one map, in order, and prints one report. A city name reads
`samples/public/<city>/map/city.json`; a path reads any baked map, so a larger or new area is checked before it has a
game page. The gates are the list `GATES` in `tools/checks/map-check.mjs` (adding a gate is one entry): `standard`,
`bridges` (with it: no road centre line with two points closer than 0.5 m), `rail` (`test/rail-crossings.mjs`: every gap in a track, rail decks at their clear height), `deck-barriers` (below), `overlaps` (`test/road-overlaps.mjs` on this map: any place where
two road surfaces lie on each other fails, the same limit as `npm test`), `buried` (`test/buried-roads.mjs` on this
map: any place where ground is drawn over a road, or over it beside its edge with no wall, fails), `smooth` (`test/road-smoothness.mjs` on this
map: a step over 1 cm or a kink over 5 % in a lane fails unless it is a known place), `merges`, `roadside`, `real-map` (`--no-osm` skips
it). A gate that is not strict for the city yet
prints SEEN lines and does not fail; exit 1 means a judged gate failed. The node suites take `--city=<name>` and
`--map=<city.json>` for this (`test/helpers/cities.mjs`). Sample, Chicago (`--no-osm`) before its bridge pass:

```text
[pass] standard: the world standard: road widths, ramps, freeway lanes, motorway ends, car-park lanes, buildings off the paved width (test/world-standard.mjs)
  8 check(s) passed

[seen] bridges: bridges and cuttings, standard section 2 (test/world-bridges.mjs): judged in its RULE_CITIES, printed for the others
  8 check(s) passed
  SEEN  chicago: raised decks with nothing under them                44  East Jackson Drive at 545,467 (62 m, top 1.2 m); ...
  SEEN  chicago: decks under their clear height over what they cross   66  North Wabash Avenue over East Hubbard Street at 251,-845: ...

[pass] overlaps: one surface on each spot of road, standard 1.7 (test/road-overlaps.mjs on this map, by its limit: tools/road-overlaps.mjs on the mesh as built)
  3 check(s) passed
...
chicago: every judged gate passed (standard pass, bridges seen, overlaps pass, merges pass, roadside pass)
```

### `test/deck-barriers.mjs`: every raised deck holds a car

The check of [standard 2.5](WORLD_STANDARD.md#2-bridges), in two parts per city, built as its game builds
it. The census walks every edge of every deck (both sides every 0.5 m, across both ends) and looks 0.75 m past the
paved edge: where the ground or water there is more than 0.5 m down, a barrier collider must stand 1.1 m over the deck,
unless another road's paving lies there at the deck's height (a junction, a fork, a ramp's mouth) and the ground
under it holds a car. Each metre is counted as held, an opening (`road`), level, or open with the reason (`no
collider`, `low collider`, `thin collider`, `beside a higher deck`, `hole`: a road goes on there but its surface is
missing, as Miami's Terminal Island street over 1 m of the map's water and two Atlanta streets whose foot zone's side
lay over the cutting were); any open metre fails. The drives send the fleet's saloon on `VehicleController`, in the
world's own `PhysicsWorld`, into a sample of those edges (twelve places spread over the city's decks, and the places
where a scripted drive once left a deck) at 20 and 40 m/s and 10, 25 and 45 degrees: its centre must stay inside the
paved edge and its wheels on the deck. At each place a glance (20 m/s, 5 degrees) must slide along the barrier: the
median keeps 75 % of its speed (a slanted barrier's staircase of boxes once stopped a car dead) and spins at most
0.5 rad/s (the hit's yaw kick once spun a glancing car at 1.0 to 1.3 rad/s, across a 4.5 m deck into the far
barrier). `world-bridges.mjs` checks the other side of the rule: no barrier's collider
across a road's driving line. Sample, Chicago, before the barriers had colliders and after:

```text
FAIL  chicago: deck edges with a drop beside and no barrier collider  8090 m  (road 2300 m, no collider 8033 m, ...)
FAIL  chicago: 26 drives into deck barriers (20 and 40 m/s, 10 to 45 deg) stay on the deck: 0 of 26, 4 hit the barrier, ...
PASS  chicago: deck edges with a drop beside and no barrier collider     0 m  (road 2299 m, held 8166 m, level 788 m)
PASS  chicago: 26 drives into deck barriers (20 and 40 m/s, 10 to 45 deg) stay on the deck: 26 of 26, 26 hit the barrier, ...
PASS  chicago: 13 glances off deck barriers (20 m/s, 5 deg) keep 93 % of their speed, spin at most 0.35 rad/s and end 1.3 deg off the barrier's line (medians; ...)
```

**When it reports an open edge.** Each line names the road, the side and the place in the bake frame. Draw it
(`tools/checks/draw-map.mjs`) and find the case: a deck's barrier comes from `RoadNetwork.deckStructure` (its runs
from `barrierRuns`), a street's deck over a cutting from `Cutting.cutMeshes`, the gore's end from `RoadNetwork.gores`.
An opening counts only where another road's paving is really there (`pastEnd`: not the round end past a road's last
point).

### `tools/checks/map-vs-osm.mjs`: our map against the real roads

Fetches every road in the map's box from OpenStreetMap (through `tools/bake-map.mjs`'s Overpass client, cached in
`$CHECKS_OUT/osm-cache`), walks each real road every 4 m and reports what our map leaves out (with the real road's
reason: tunnel, covered, below ground, private), what it builds narrower than the real lane count, which one-way main
streets it builds as an expressway, and, walking our freeways the other way, any freeway piece of ours where the real
map has no road. Chicago's lower level and New York's tunnels are left out on purpose and counted apart, and so are
the ways a city's `map-edits.json` drops. `--png` draws the findings over our map. This is the script that found the
holes in Atlanta's freeway, the seven lanes squeezed to one and the streets built as expressways. Sample, Chicago:

```text
-- narrowed below the real lane count
      27 m  secondary      real lanes 3, built 2 lane(s), 6.3 m  North Upper Wacker Drive at -587,-344
      16 m  trunk          real lanes 2, built 1 lane(s), 4.3 m  South Lower Wacker Drive at -588,209
-- one-way main streets built as an expressway
-- our freeway pieces with no real road under them (25 m or more)
-- totals (m): cut or left out 323 | left out on purpose 3736 | dropped by the map edits 0 | narrowed 43 | street as expressway 0 | freeway with no real road 0
```

Atlanta reads 486 m cut today: its covered side streets (192 m, as at attempt 27) and about 300 m of ramp pieces the
designed map changed with steps other than "drop", which this check cannot tell from a loss. A freeway moved 300 m
off its line, as a test, read `151 m motorway Downtown Connector at 795,636` under "no real road".

### `tools/road-overlaps.mjs`: one surface on each spot of road

The road-overlap check of [standard 1.7](WORLD_STANDARD.md#1-roads). The rule: every spot of paving has one owner. A
short split round a small island becomes one two-way road (`mergeShortSplits`), ways side by side are narrowed to
meet edge to edge (`fitSideBySide`), and whatever still lies on another surface is cut out of the lower one as the
roads are built (`RoadPaving`'s trim, per tile of the road surface). Who keeps the ground: a marked road over a gore, a gore over an unmarked
road, an unmarked road over a car park or a cutting's floor; between two of one kind the higher class (`RANK`), then
the wider, then the one built first.

The checker builds a city's roads as the game does (in Node, with the canvas shim) and samples the road tiles' meshes every
0.25 m for two surfaces within 3 cm of height, which the GPU cannot order: the spot flashes as the camera moves. A
place is "visible" when one of the two draws markings or wear there, "shared" when both are plain asphalt (the
junction box several roads share by design). Each place comes with its area and centre in the bake frame. Atlanta
needs its own preparation and cutting: `--prepare=` its `prepareAtlanta` (module `samples/atlanta-drive/dress.js`,
export after a colon) and `--cut`. All four cities read 0 places; `test/road-overlaps.mjs` holds them to it in
`npm test`, and `map:check`'s `overlaps` gate runs that test on one map (any `city.json`), so both judge by the same
limit. Sample, Chicago:

```text
samples/public/chicago/map/city.json: visible 0 places, 0 m2 (none); shared (plain, same colour) 0 places, 0 m2
```

Before the fix the same command read 2482 visible places, 141,761 m2, the largest a 3341 m2 car park under a
street; [the first story](stories/01-flashing-road.md) tells how that went to zero.

**When `map:check` reports an overlap.** Each line gives the area, the kind (`ribbon`, `gore`, `park`) and the place
in the bake frame. Draw the place (`tools/checks/draw-map.mjs <city> out.png --box=...` round it) and find the two
ways. Most are a case the rule does not cover yet: two ways the bake kept that are one road on the ground (drop or
merge one in the city's `map-edits.json` or its prepare step, [MAP_GUIDE step 4](MAP_GUIDE.md)), or a new kind of
surface that the trim (`RoadPaving.js`) does not rank. Fix it by the rule's order, never with a depth offset, and run the gate again;
take the picture with `shots.mjs` from a driver's height to see that the spot no longer flashes.

There was a quicker scan from centre lines (short splits, roads side by side closer than they are wide). It was
moved here first and then dropped once this checker existed: it answered the same question less exactly. It stays in
this branch's history.

### `tools/checks/buried-roads.mjs`: no road under the ground

The check of [rule 2.1c](WORLD_STANDARD.md#2-bridges): a lowered road has an opening, a road that is not lowered
lies on the ground, and no road is ever under unbroken ground. It builds a city headless as its game does (Atlanta
with its preparation, its cutting, lawns and car parks; each city's `cityWorld` options) and walks every drivable
road every 2 m along and every 3 m across its paving, reading the highest ground drawn there: the ground meshes
(`ground`, `ground-cut`), lawns and parks (`parks`), ponds, and the car parks and plazas in the road mesh. Two kinds
of place:

- **under**: ground drawn over the road's surface by more than 0.3 m (the road is under it: from above a lawn, from
  the road a sky with no ground);
- **drop**: the first ground drawn beside the paving's edge (0.5, 2, 3.5 or 5 m out) stands over the road by more
  than 0.4 m with nothing between to close the side: no wall collider (a cutting's wall; under a street's deck it
  stops at the deck) and no bank (the cutting's floor climbing to the ground's height where the ground begins). Below
  0.4 m a cutting's wall is drawn without a collider, as a kerb.

Each place is the worst sample within 10 m, with its height, the road's class and name, in the bake frame. Sample,
Atlanta at the commit before the fix:

```text
atlanta: 138 places where ground is drawn over a road (of 919870 samples)
    6.19 m     7 samples  motorway_link motorway_link  at (-87.6, -2150)
    6.18 m     5 samples  motorway_link motorway_link  at (189.6, -767.9)
atlanta: 159 places where ground beside a road stands over it with no wall or bank (of 919870 samples)
    6.19 m     8 samples  motorway_link motorway_link  at (419.5, -619.2)
    6.19 m     6 samples  motorway      Downtown Connector  at (-52, -1731.7)
```

(two lines of each list.) The cause was the lawns, parks, car parks and plazas: they were draped over the whole
map and a triangle was dropped only when its centre lay inside the cutting. A lawn triangle is as large as the
ground's lattice cell (500 m on flat ground), so most of the cutting kept its lawn or car park: Freedom Parkway east
of Boulevard ran up to 6 m under a lawn, and so did stretches of the Connector, its ramps and the Northeast
Expressway (the `drop` places looked at were car parks drawn into the cutting beside a road). Now `outsideCut`
(`src/world/Cutting.js`) cuts every draped layer along the cutting's outline, into the same pieces the ground itself
is cut into. Atlanta reads 0 `under` places and one known `drop` (below); Chicago, New York and Miami read 0 of both,
before and after. `test/buried-roads.mjs` holds the four cities to it in `npm test`, with its known list, and
`map:check`'s `buried` gate runs it on one map.

Known, not fixed: a 0.45 m `drop` at (38.5, -569.9), the ramp up to the Spring Techwood Connector beside the end of
the street's deck. Its 0.5 m wall is drawn, but within 1.5 m of a deck a wall's collider stops at the deck's
underside (`cutMeshes`), 1.2 m under the street, which there is below the floor: the wall has no collider.

**When it fires.** An `under` place is a layer draped over a road: find which (`roads`, `parks`, `ponds`, the car
park's bays) and why it is not cut out there. A `drop` place is a road lower than the ground beside it: a cutting
whose wall has no collider, a ramp that leaves its cutting without one, or a road the bridge rules lowered under a
deck with no opening. Take the picture with `shots.mjs` from above and from the road.

### `tools/road-smoothness.mjs`: is the road as flat as it is drawn?

The check of [standard 1.12](WORLD_STANDARD.md#1-roads). It builds a city's roads as the game does and walks both
wheel tracks of every lane of every drivable road, ground and deck, every 0.5 m, on from one road into the next where
the lane runs on (a way's end into the next way's start, straight through a junction), reading what a wheel stands on as the
car's physics asks it (`getGroundHeight` with the physics' deck step, and the top of any low collider under the
wheel) and the road mesh drawn there. Per place (samples within 6 m are one place, worst first, bake frame): a
**step** (the rise between two samples unlike the rise on both sides of it: a kink is not a step), a **grade change**
over a car length (4.5 m), and a wheel **off the road drawn** (over 5 cm, or nothing drawn under a lane that runs
off its road). `test/road-smoothness.mjs` judges the first two in the four cities by the rule's limits, with the
places not fixed yet listed by reason, and prints the third. `map:check`'s `smooth` gate runs it on one map.

Before the fix the four cities read, in places: steps over 1 cm New York 14, Atlanta 221 (162 outside its cutting),
Chicago 261, Miami 151 (Park Avenue's crest 5.6 cm, every lane of a deck at its crests, a ramp's end 19 cm in Chicago,
Miami's ramp 12 cm over a sidewalk, a garage ramp in Atlanta 40 cm); grade changes over 5 % New York 10, Atlanta 85
(15 outside its cutting), Chicago 131, Miami 15 (Park Avenue's top -12 %, the crests of Chicago's street bridges and
Miami's ramps -12 %, Miami's flyover landing on the ground between two bridges 12.5 %). After it: steps 4, 64 (53 in
the cutting), 12 and 6; grade changes 7, 71 (70 in the cutting), 2 and 1; outside Atlanta's cutting every one is in
the test's list with its reason. Walking each road alone, as the first version of the tool did, missed the kinks
where two ways meet (Miami's flyover, Park Avenue's foot). The drives' `ride` (below) shows it as a jolt: on the
Connector's deck in Atlanta 26.7 m/s2 before, under 7.4 after. Atlanta's cutting came next (its floor's outline, open
ends and vertical curves): steps over 1 cm 53 to 17 (the worst 216 cm to 6.1 cm), grade changes over 5 % 70 to 18 (138 %
to 9.4 %); the test failed it over 7 cm or 10 % and printed the rest (two ramps side by side at different heights, a
ramp leaving the main line at its gore). Then the forks (a ramp leaving a deck: each branch had been rounded on its own,
ending square to itself) and the ramps side by side: the bus terminal's ramps in New York 8.7 to 1.6 cm, Miami's
causeway 11 cm to none, the Connector in Atlanta 5.6 to 4.1 cm (Chicago's Taylor Street, a sharp turn, keeps its 34 cm:
mitred, the wider deck's end stood open and `deck-barriers` failed); in the cutting 17 places to 13, the worst 6.1 to
4.7 cm (the test now fails it over 5 cm); Park Avenue and West Kinzie Street are built on the ground (rule 0), their
steepest places gone.

**Seen from above (standard 1.13).** `bends(world)` reads each drawn centre line every metre outside the junctions'
boxes and counts a bend where a metre turns over 5 degrees (a way going on as another counts its turn at the joint),
per km by class, and a notch where two ways meet end to end and their end lines differ by over 5 degrees. The test
fails a main road class (motorway to tertiary, 1 km or more of it) over 3 bends a km and prints the rest. Before the
easing (`tools/align-roads.mjs`) and the mitred joins: Atlanta's trunk roads 4.1 a km, tertiary 3.7, primary 2.8,
ramps 20.6, streets 11.0, 313 notches; Chicago's tertiary roads 5.5, 106 notches; Miami's trunk roads 4.9, 40 notches;
New York 9 notches. After: Atlanta trunk 0.4, tertiary 0.8, primary 1.3, ramps 11.3, streets 6.4, 235 notches; Chicago
tertiary 1.2, 57 notches; Miami trunk 1.6, 28 notches; New York 2. A bend that is left is a corner the rule keeps (a
junction's of 30 degrees or more, one too tight for the road's width, a route that would crowd a building, a
carriageway beside it, a gore or a road under a deck, a route the edit list keeps `mapped`); service ways are neither
eased nor mitred, and decks are not eased. **When it fails:** run the tool on the map (`--list=30` prints the sharpest
bends), check that `aligned` is set in the city.json (a map baked before the easing: `node tools/align-roads.mjs
<city.json>`), then look at the place from above with `shots.mjs` (`top: true`). **When the easing breaks another
gate** (a step in the flatness test where no line moved much): put the eased ways near the place back one at a time to
find the one that moved the heights, then keep its route with a `mapped` step in the city's edit list, saying why, and
ease the map again from its baked lines.

**When it reports a step or a kink.** Run the tool on the city with `--list=30`, take the place's road and kind
(`deck`, `ground`, `box`: a collider's top carries the wheel), and look at it from a driver's height with `shots.mjs`.
A kink on a deck is rule 2.4's vertical curve held back by a pin (three pieces meeting) or by the steepest grade allowed;
a step on a deck is most often two decks drawn over each other, a step on the ground a surface the physics reads
from somewhere other than the mesh (a raster lift, a hole in a cutting). Fix it at the cause and take its line out of
`KNOWN` in the test.

### `tools/checks/draw-map.mjs`: our map, drawn

A plain top-down drawing of a baked map as the game builds its roads: each road at its real paved width
(`roadStyle`) over its sidewalks, footpaths, car parks with their aisles and rows of bays, bike lanes green, decks
outlined, freeways orange, main roads named, a 200 m scale; `--box` for one area, `--overlay` for a findings file
from `map-vs-osm.mjs`. Set the same box on an OpenStreetMap view beside it; publish only our own
drawings and OpenStreetMap data. Sample: `wrote .../atl-north.png (1200 x 750)` for
`--box=-200,-1400,1400,-400 --px=1200`.

### `tools/checks/ground-vs-osm.mjs`: the ground between the roads

Rasterises our map at 2 m as the game builds it (roads, sidewalks and their frontage to a building, paths, buildings,
parks, squares, car parks, water, track) and the real map's ground cover above ground (the Overpass job `groundJob()`
in `tools/bake-map.mjs`: buildings, land use, leisure, car parks, squares and pedestrian areas, water, railway land),
and reports our bare ground by what the real map has there (by kind, then by land-use tag), what our map's own land
use (`uses`, standard section 8) makes of it, the largest bare patches, and the real buildings that stand on our bare
ground. `--png` draws the map with the bare ground coloured by that reading. It is how the car parks with no markings
(54 ha in Atlanta) and the dropped greenery were found, then what the rest is: in Atlanta 49 ha of yards, 20 ha of
commercial grounds, 16 ha of campus, 18 ha of construction and brownfield, 106 ha unmapped; that is what section 8
paints. Sample: `== atlanta: bare ground ... 219.4 ha, 28.0 % of the box`.

## Pictures and drives

### `tools/checks/shots.mjs`: pictures at fixed camera poses

Loads a city page once (desktop tier, 1280 x 800, no traffic, every tile loaded; `--quality=mobile`, `--size=WxH`,
`--stream`: the tiles streamed round the camera as in play, with the far city's boxes) and takes one picture per shot. A
shot is `{ "name", "cam": [x, height, z], "look": [x, height, z], "fov", "far", "top" }`, heights above the ground;
each city's list is `tools/checks/data/<city>-shots.json` (a view straight down, an oblique, a few street views).
`--minimap` also saves the whole corner map; `--query` adds page flags (`&t=13` for midday). `--ms=N` also times
each view after its picture: N runs of 24 frames as played (the harness's `bench`), printed as the median and the runs
(`ms tower-foot 12.42 (12.26 12.55 12.39 12.29 12.87 12.42 12.48)`). That is a measurement: main queue, under
`quiet.sh`, at a bench size (`--size=2268x1473`, or `--quality=mobile --size=1280x720`), two commits compared by
alternating page loads (`tools/checks/pilot-landmark/ab-foot.sh` does it for the pilot's tower). Sample:

```text
shot ellis 243 draws 2829735 triangles
shot candler 232 draws 2505440 triangles
```

(Atlanta's `atlanta-design-shots.json`, the building designs' street views; about 7 s for two shots, with the page
load; the draw calls and triangles are the view's, not a frame time). The pictures are `<prefix>-ellis.png`,
`<prefix>-candler.png` and, with `--minimap`, `<prefix>-minimap.png`. A view straight down from 1500 m shows a whole city; from higher, the fog
hides it.

### `tools/checks/pictures.mjs`: before and after

`diff a.png b.png [change.png]` prints the share of pixels that changed by more than 8 of 255 and the mean change, and
draws the changed pixels red. `sheet spec.json` puts labelled, optionally cropped panels side by side under a title.
Sample:

```text
atl-connector.png {"changed":"97.035 %","mean":108.833}
wrote .../pics/sheet.png
```

(the top view against a street view: everything differs, as it should; two runs of one pose read near 0 %). A
sheet's spec: `{"out": "sheet.png", "title": "...", "size": 480, "panels": [{"label": "top", "src": "atl-top.png"},
{"label": "Connector", "src": "atl-connector.png", "crop": [0.25, 0.25, 0.5, 0.5]}]}`, paths beside the spec; `"cols"`: panels
a row (they wrap), `"aspect": true`: each panel the crop's own shape (else square).

### `tools/checks/light-ref.mjs`: the same frame with traced light

For each view (by default the pilot's `shops`, `cross`, `walk`, `tower-foot`) it holds the settled frame and
takes **A**, the game's frame, and **B**, the same frame with only the diffuse light replaced by traced light (the sun
with traced visibility, the sky with true occlusion, five bounces): same albedo, specular, exposure, tone mapping and
post. Nothing in `src/` changes: the lit materials get a chained `onBeforeCompile` whose uniform switches between the
game's light, a probe output (view position, normals, the albedo and the diffuse light the shader computed, in six
float targets) and the traced light read back by `gl_FragCoord`. The triangles are the ones the vertex shaders really
place (transform feedback of `gl_Position` at every draw, so instancing, quantised and shader-made geometry come
along; a BatchedMesh by its own matrices), within `--near` metres and the large ones out to 1500 m;
`tools/checks/light-ref-trace.cpp` (built with `clang++` on the first run; `trace --selftest` checks it against five
analytic cases) traces the irradiance at the pixels' own positions. **B2** is B with the game's eye adaptation left
free, **B3** is B with one exposure factor so the frame meters as A did (the factor is printed in stops). The screen
AO pass is off in B, B2 and B3: the traced light carries its own occlusion. Sample:

```text
UNITS CHECK (open flat plane; traced / game) {"ratio":[1.0139,1.0438,1.0382],"ratioLum":1.0366,"sunRatioLum":1}
shops gathered: 1139306 triangles kept of 3943870 (1083137 in the view's own pass), 510 draws, 49 materials
shops ground in shade   {"pixels":291760,"ratio":5.65,"median":5.8,"p10":3.46,"p90":11.73,"colour":[0.99,1,0.98],"skySeen":0.18}
```

**The units check** puts a flat plane 700 m over the city, where nothing shades it, and compares the game's own sun
and sky on it with the traced ones on an empty scene: within a few percent, or nothing else is worth reading (the
traced sky is the game's environment map times its intensity plus the hemisphere light's sky half; the sun disc drawn
in that map is taken out and its energy given to the sun). **The table** is the game's indirect diffuse light over the
traced one by kind of surface (`ratio`: of the sums; the median and the 10th and 90th percentile per pixel; `colour`:
the ratio per channel over the ratio of the luminance; `skySeen`: the cosine-weighted share of the sky a pixel sees).
**Read B knowing its limits:** a leaf card stops a ray with a fixed chance (`--leaf`, 0.5) and passes a fixed share of
what it reflects to its far side (`--through`, 0.7): stand-ins, so trees and the ground under them are the least sure
part; glass and metal send light on as if matt; a pixel's rays start 2 cm off its surface (a decal layer under it would
else shade it); cut-out overlays (decals, sign faces) are not in the traced scene; blended materials (road cracks and patches,
stains, glass, the car's contact shadow) and all mirror light (road sheen, windows) keep the game's own, unshaded, so
a crack reads pale on the darker road in B, as do the unlit materials it lists. The tracer runs inside the job, not
through `cpu-run.sh`: a timing waits for the whole second-lane job, and a tracer waiting for that timing would hold both. The sheets:
`node tools/checks/pictures.mjs sheet <out>/<tag>-<view>/sheet.json`; `parts.png` there shows the sky seen, the sun
seen, the game's indirect light and the traced one.

The views are the pilot's by name (`tools/checks/data/atlanta-pilot-cars.json` and `atlanta-pilot-shots.json`;
`--shots=` for other files); `--trace=a,b` traces only those and takes pictures of the rest, `--quality=mobile` is the
phone tier (pictures only). With a page that has stored light (`--query="&pilot&light"`): `--volume=<region files without -<tier>.json>
[--tier=desktop,mobile]` adds **V**, the frame drawn from the store on the CPU as the shader reads it, and the same
table for it (`sheet-volume.json`: A, B, V); `--today` adds the frame with the stored light switched off beside the
one with it (`sheet-today.json`); `--time` takes no picture and prints what the stored light costs in each view: ms a
frame with it off and on in turn, at the bench's sizes. A timing goes through `gpu-run.sh` and `quiet.sh`.

### `tools/checks/light-bake.mjs`: the stored light of a region

Three steps make the two files a tier of `render/LightVolume.js` fetches for one baked box (docs/LIGHT_VOLUME.md):

```text
tools/team/gpu-share.sh node tools/checks/light-bake.mjs capture <work> --box=130,60,450,560 --query="&pilot"   # 2 min
tools/team/cpu-run.sh nice -n 10 node tools/checks/light-bake.mjs trace <work> --tier=desktop                 # 8 min (mobile: 1.5)
node tools/checks/light-bake.mjs pack <work> --tier=desktop --name=peachtree --to=samples/public/atlanta/light
```

**capture** (one browser, a picture job) takes the page's triangles as its vertex shaders place them, from a grid of
stations `--step` metres apart through the box (each triangle from the station nearest to it, so every place is there
once at its near level of detail; the player's car is left out), the surfaces' colours, and the sun and the open sky
at `--hours` steps from sunrise to sunset. **trace** sends the tier's grid of points (`TIERS` in the file; `--cell`,
`--layers`, `--base`, `--rise` for a region with its own heights) through the tracer's bake mode
(`tools/checks/light-ref-trace.cpp`): for each point and each of its six sides the sky seen, the sky's light after
its bounces and the sun's after its bounces at every hour; CPU only, a few hundred MB, so it goes through `cpu-run.sh`
and waits while someone measures. `--sample=N` traces N random points with eight times the rays, to judge a store
before a bake. **pack** fills the points inside buildings from the air beside them (inside a deck: the sky from the
point above, the rest from the point below), reduces the hours to three components and writes `<name>-<tier>.json`
and `<name>-<tier>.bin.gz`. It prints the store's error against what was traced, over all the indirect light of a
face at an hour:

```text
faces looking up         stored against traced, all indirect light: rms 4.4 %, half within 2.3 %, nine in ten within 11.9 %
faces looking sideways   stored against traced, all indirect light: rms 11.0 %, half within 6.1 %, nine in ten within 29.5 %
peachtree-desktop: 161 x 251 x 8 points, 224542 in the air, 2586304 bytes (1919458 sent)
```

A region is baked again whenever its streets, buildings or trees change: the three commands, both tiers, from the
map as it is on the branch. Whether the picture from the store is still the traced one is `light-ref.mjs --volume`
(above); `--today` there takes the game's own frame with the stored light off and on.

### `tools/checks/drive.mjs`: can a car drive it?

The player's car follows each route by pure pursuit (up to 22 m/s, slower for the turn still to make within 40 m,
counted from where the car points) and per route reports hits (a frame losing more than 4 m/s), falls (more than
1 m below the road surface), the largest distance from the route, whether it finished, the steepest grade and the
top speed; exit 1 when any route hits, falls or does not finish, or ends within 16 m of the map's edge (`ends N m
from the map's edge`: the cities' edge wall stands 6 m in and a route is done 10 m short of its end, so a car at
22 m/s met the wall as it finished; every route now ends 16 m in or more).
Atlanta's 40 routes (`tools/checks/data/atlanta-routes.json`) are the Connector both ways in two pieces each, every
ramp the designed map keeps (`ramp-nb-on-spring`, ...), on-and-off pairs, and the streets over the cutting.
For [the pilot](PILOT.md#checking-the-integrated-preview), use `atlanta-pilot-routes.json` with
`--query="&pilot&fps=30&clock=0"`. It covers the Peachtree loop, both sides of the Connector and Auburn
Avenue below the deck. Add `--quality=mobile` for the phone graphics or append `&t=night` inside the query
to drive at night. Traffic stays off on these routes. Use `--only=peachtree-loop --speed=11.2` for the
posted 25 mph on the block. The default target of 22 m/s suits the freeway. The driver's speed target is
in metres per second. Downhill coasting can take the car over the target.
Chicago's 22 (`chicago-routes.json`) are Lake Shore Drive both ways with its Randolph and Illinois exits, the river
bridges, Upper Wacker, Roosevelt Road, the Eisenhower westbound, streets under the L and Lake Shore Drive, and Harrison
and Polk Streets under the rail decks out of LaSalle Street Station with Financial Place beside them; New York's 11
(`nyc-routes.json`) Park Avenue's centre lanes both ways and East 41st Street across them, the bus terminal's deck, the
streets under it, West 39th Street (a one-lane street with parked cars), and 6th, 7th and 8th Avenues and West 43rd
Street, the streets its bike lanes widened (every 20 m of each, from the map), to 60 m short of the map-edge wall;
Miami's 4 (`miami-routes.json`) the flyover off the causeway, the street under it and Alton Road beside it, both ways.
Each line also gives the `ride`: the largest jolt (the change of the body's vertical speed in one physics step, m/s2)
and the largest pitch rate (rad/s), each with where, and the steps a wheel ran out of travel (`bottomed`); on a flat
street the jolt reads 0 (the car does not bounce by itself), on Atlanta's Connector deck it read 26.7 m/s2 at a crest
before its vertical curves (under 7.4 after: that route's largest is now in the cutting). Look up where before blaming
the road: on `park-centre-south` the largest jolt (26 to 29 m/s2, at 656,631) is the car cutting the corner over a kerb
where the centre lanes join the avenue, on a flat road; `pabt-deck` once read 216 m/s2 standing still at its start (a
pile of bags the night street kit had put on the deck over a sidewalk: the car rested on its collider). Atlanta's
cutting floor at the ramps' feet read 50 to 178 m/s2 with the wheels bottoming up to 21 times, `lsd-sb-off-randolph` in
Chicago 265 (a strip between the deck's edge and its barrier read the ground 8 m below) and Miami's `flyover` 325; after
the cutting's floor and the deck's edge were fixed, under 15 on the cutting's floor but at Williams Street's exit (39 to
54 at its gore, -12,-886, where the ramp leaves the main line with a 9 % change of grade), 35 on the Randolph exit and
13 on the flyover. The Randolph exit then read 6.5: its 35 was a wedge-shaped hole in Lake Shore Drive's deck in the
page and not in Node (a merge's lane ending on a vertex was read with an exact end test, which flipped with the world's
offset; it is read within a micrometre now). `--shots` saves a picture halfway and at the end;
`--time=world.walls.update` times every call of a game function during the drive (the check that showed the wall kit's
near level cost under 0.3 ms). A long list holds the GPU: run
it in chunks of five routes, one second-lane ticket each (`gpu-share.sh`; its timings are rough there, as the GPU is shared). Sample:

```text
ramp-nb-on-spring            hits 0  off 4  falls 0  done true  end 47,-1309  grade 8 %  top 22.1 m/s  timed {"calls":1224,"p50":0,"p99":0.4,"max":2.6}
street-baker                 hits 0  off 0.9  falls 0  done true  end 629,-179  grade 0 %  top 22.1 m/s  timed {"calls":976,"p50":0,"p99":0.5,"max":1.8}
all 2 route(s) clean
```

(48 s for the two routes with `--time=world.walls.update`; the timings are in ms).

### `tools/checks/traffic-flow.mjs`: does the traffic flow?

The traffic in Node, no browser: the city's lane graph and signals as the game builds them, run 10 minutes (`--secs`)
with a game's camera 70 m south of a point (`--at`, the spawn when left out), so cars stuck out of view are taken away
as in the game, once per seed (`--seeds=11,12,13`). Per run: the mean speed, the share of cars standing, junction
entries a minute, cars that stood over 5 s inside a signal's junction (on its connectors or between two of its
nodes) with their car-seconds, cars idle over 120 s at the end and entries on red (a car committed before the light
changed counts). The before comes from another commit's engine: `git archive <ref> src | tar -x -C <dir>`, then
`--src=<dir>/src`. Without the camera's view (a bare `TrafficSim`, every car counted as seen) no stuck car is ever
taken away and the whole district's jams pile up round the point. The divided roads' fix, at three points a city
(the means of nine runs, before and after): Atlanta 3.6 and 3.9 m/s, 262 and 286 entries a minute, 7.0 and 2.1 cars
stuck in a junction; Chicago 3.3 and 3.8, 397 and 457, 22.2 and 11.7; New York 3.4 and 3.5, 229 and 230, 9.9 and 9.0;
Miami 5.4 and 5.6, 318 and 322, 2.0 and 0.4. Sample:

```text
{"city":"atlanta","at":"1707,48","secs":600,"seed":11,"speed":3.31,"stopped":48.6,"entries":258,"box":2,"boxS":48,"idle":0,"red":2}
atlanta at 1707,48, 1 run(s) of 600 s: speed 3.31 m/s, stopped 48.6 %, entries 258 a minute, box 2 (48 car-s), idle 0, red 2
```

### `tools/checks/traffic-count.mjs`: how many cars does the driver see?

The cars a player sees, in Node, no browser: the city's world as its game builds it (`cityWorld` in `lib.mjs`), its
traffic on a tier (`--tier`, `CITY_TRAFFIC` in `samples/shared/fleet.js`), the player's car and the chase camera
behind it (ChaseRig's distance, height and field of view by speed) at two places: standing at the map's first named
start (Atlanta: Downtown, Fort Street at Edgewood) and driving a route of `tools/checks/data/<city>-routes.json` at
27 m/s (Atlanta: the northbound Connector, `connector-nb-1,2`; `--route`). Counted each second (the drive: each half
second) after 30 s standing: the cars inside the view's frustum, and of them the ones with no building footprint
between the camera and them (`seen`), by source (the simulated fleet, the far cars past it, the parked cars) and by
distance band (0-50, 50-150, 150-300, 300-600, 600+ m); within 200 m of the car, the moving cars per lane-km of
freeway and of street and the share standing (a queue shows there). The before of a change: another commit's engine
(`--src=<dir>/src` from `git archive`) with the fleet it had (`--count`, `--far=spacing,max`). Atlanta when the owner
found "way too many cars" (160 cars, far cars 70 m apart, up to 700, 901 parked cars filled in map order) and after
(cars per lane-km by road class, fewer far cars, parked cars capped per 256 m square), cars seen:

| Place | Desktop before | Desktop after | Phone before | Phone after |
|---|---|---|---|---|
| Downtown start | 96 (fleet 48, far 31, parked 18) | 37 (19, 8, 10) | 41 (9, 14, 18) | 20 (5, 5, 10) |
| Connector at 27 m/s | 81 (49, 26, 7) | 29 (15, 6, 8) | 35 (15, 13, 7) | 16 (5, 3, 8) |

### `test/browser/played-frame.mjs --highway`: the highway drive

The test of step 6 of the plan to grow the maps ("highway speed: load further ahead, traffic to the horizon, cheap far
buildings"), a mode of the played-frame check rather than a second harness. The route is the page's longest freeway
carriageway (oneway motorway ways joined end to start, the straightest on) and the longest one running the other way,
each from past the last closure or work-zone drum at its start to short of the first one ahead, at most 7 km: of a
longer one the stretch nearest the map's centre (Atlanta: the Connector through Downtown; until December 2026, on the
smaller map, 5.7 km southbound and 5.3 km northbound, so older numbers are of a slightly shorter drive). The autopilot drives each leg at up to 30 m/s and changes to the lane beside
with the most room past slower traffic; the second leg starts after a forced collection with the tiles round its start
built, and is timed apart. The phone tier (`--quality=mobile`) runs as played: 1280x720, vsync on, the 30 cap; it fails
on a frame over 50 ms, over 1 % of the cap's ticks missed, a frame drawing more than the phone's triangle budget or a
heap past its budget. The desktop runs at 1920x1080 with vsync and the cap off, so a frame takes as long as its work,
and fails on a median over 20 ms, a frame over 50 ms or a heap past its budget (`bench/budgets.json`). Per leg it also
reports what streamed in and how far ahead (building tiles from nothing, their near levels, and the near levels that
came after their switch: `near late`), how far up the road the farthest building (a tile, or a far box) and the
farthest car in view stand (sampled every 0.25 s; the median), the cars in view by distance, where the props and
street kit and the freeway kit came into view (the nearest tenth and the median: a low tenth is a near pop), draw
calls, triangles, the heap after a forced collection and the download. `--shots=dir` saves a picture at a quarter, a
half and three quarters of each leg, the same places every run; `--dist=dir` serves a copy of `dist/` saved before a
change, never rebuilt (the before run); `--query=nofar=1` adds to the page's URL (an A/B on one build); `--out=f.json`
keeps every number; `--probe` adds what each frame sends the GPU (the table above). About 8 minutes a tier, in the main
queue. Sample (the phone, after the far city):

```text
page           leg  m          s      top m/s  lanes  resets  fps  median  p99   longest  >50  missed30 %  tick p99  calls max  tris max M  heap GC MB  dl MB  tiles (ahead m)  near late  bldg far m  car far m  cars              props m  fwy kit m  result
atlanta-drive  0    5658/5672  206.3  30.2     4      0       30   33.3    35.2  64.3     1    0           7.6       241        1.242       333         9.4    55 (858)         0/110      3224        2544       4.5/5.2/7/86.3    156/475  166/170    FAIL
atlanta-drive  1    5262/5276  212.7  30.2     2      2       30   33.3    35.3  43.4     0    0           7.4       244        1.247       343         9.4    49 (860)         0/103      3400        1178       6.6/6.5/5.1/47.6  158/476  166/170    pass
```

First reading (2026-12-09, Atlanta's stage 1, before the far city): the phone held the 30 cap (median 33.3 ms, no
tick missed) inside its budgets (triangles at most 1.23 M of 1.3 M, heap 331 and 342 MB of 350, download 9.4 MB of
10), but the city ended at the tiles' radius: the farthest building in view stood a median 1.4 km up the road, the
farthest car 0.3 and 0.5 km, and no car stood past 600 m. Tiles came in a median 860 m ahead (none nearer than 560 m)
and no near level came late, so loading further ahead was not needed. The desktop: median 14.9 and 14.5 ms, buildings
to 2.0 and 2.1 km, cars to 0.4 and 0.5 km, 5 and 2 frames over 50 ms (the longest 169 ms), triangles up to 5.6 M,
heap 485 MB, download 26 MB.

Second reading (the same day, with the far city: a box per building past the tiles, `world/FarBuildings.js`, and cars
along the freeways past the fleet, `world/FarTraffic.js`): the phone's buildings reach 3.2 and 3.4 km and its cars
2.5 and 1.2 km (86 and 48 cars in view past 600 m on average), at the same frame (median 33.3 ms, tick p99 7.6 and 7.4
ms instead of 7.3 and 7.2), triangles 1.24 and 1.25 M, draw calls up to 244 (237), heap 333 and 343 MB, the same download. The
desktop: buildings to 3.1 and 3.4 km, cars to 2.6 and 1.1 km, median 15.5 and 14.6 ms, the far cars' update about 0.15
ms a frame, 5 and 6 frames over 50 ms (the longest 204 ms). The same build without the far city (`--query=nofar=1`):
median 14.9 and 14.4 ms, 154 and 150 frames over 33 ms a leg instead of 304 and 286, 3 and 2 over 50 ms: on the
desktop the far city costs about half a millisecond in the median and doubles the frames over 33 ms (to 2 % of them),
inside the 20 ms budget.

The one frame over 50 ms on the phone (56 ms before, 64 after) and the longest on the desktop are V8's first full
collection after the load, about 100 s into the first leg: it frees what the load left in the heap (1.0 GB on the
phone, 1.2 to 1.7 GB on the desktop; the heap stands at 1.3 and 1.9 GB when the drive starts, against 0.33 and 0.49
GB live). The second leg starts after a forced collection and has none. A page cannot ask for a collection (32 MB
buffers dropped under the loading screen did not start one): the fix is a load that leaves less garbage, whose
largest allocators `--route --trace` lists (array growth by `push`, the raster's cell lookups, `forEachNear`). The
desktop's other frames over 50 ms are the render waiting on the GPU (vsync off, nothing capped; 45 to 120 ms, before
and after) and once the streaming catching up after the autopilot put the car back on the road. The freeway kit's
barriers and rails come into view 170 m ahead on the phone (their class's 250 m at 70 %) and 490 m on the desktop.

Third reading (2026-12-09, after the sectors' second part, a built copy of 72f514e against the tip): the desktop's
drive starts with 871 MB of heap instead of 1,804 and its first full collection frees 512 MB instead of 1,404, but
still lands in a frame over 50 ms (60.5 ms, 73.2 before); its two others are the render stalls of the second leg (102
and 83 ms; 107 and 54), so the desktop fails as before, at the same median (13.4 and 13.3 ms) and triangles (5.3 and
5.8 M, the desktop tier's own). The phone passes as before (the longest frame 37.2 and 35.5 ms against 45.8 and
35.9); its load's high-water mark is 718 MB instead of 1,181, but its drive starts with the same heap (626 MB against
622: the base's load reached a full collection before ready).

### The hour of the day: `hour-menu`, `hour-lapse`, `hour-cost`, `hour-lab`, `capture-repeat`

Probes of the day and night work, as they were used; no pass or fail. Views: `tools/checks/data/<city>-hours.json`.

- `hour-menu.mjs <city> <views.json> <prefix> [mobile]`: the six Time of day choices picked on the pause card, in one load.
- `hour-lapse.mjs <prefix> [tier]`: the pilot's start with the clock running, six pictures from golden hour to night.
- `hour-cost.mjs <city> <desktop|mobile> <own hour|city> [rounds] [--pilot] [--q=t=night]`: ms per bench pose (`--pilot`:
  the `shops` view) at the own hour, noon and night. Compare two commits only with the same `--q`; quiet, main queue.
- `hour-lab.mjs <city> <tier> <views.json> <view> <prefix> <variants.json>`: one view with lamps, hemisphere, LUT or
  environment switched (`data/hour-lab-{lamp,pool,nyc}.json`). Written, never run.
- `capture-repeat.mjs <tier> <pose> <loads> <prefix>`: Atlanta's bench capture over several loads, a picture of each
  distinct hash. Written, never run.

### `tools/checks/perf-ab.mjs`: did this change make a view slower?

Runs `npm run perf` on the chosen views at a base commit and at the branch tip, alternated (base, tip, base, tip) in
one job, and prints per pose the runs, the change of the medians and whether the picture is the same. Nothing is
accepted. The worktree must be clean (it checks out the base and comes back).

The output is a table per pose: the base and tip runs in ms, the change of the medians, and `same` or `differs` for
the picture. It is a measurement: run it only in the main queue under `quiet.sh`. Not run for this guide (the main
queue stood two hours deep); its building blocks, `test/browser/perf.mjs` and the checkouts, are the ones `npm run
perf` uses.

### `tools/checks/view-cost.mjs`: what an option costs at a street view

`perf-ab.mjs` compares two commits at the bench views. An option behind a query flag (a pilot feature, a `?no...`
switch) at a place of your choosing needs something else: this loads the page once per variant and round with that
variant's query, places the car at each view of a street-shots file (the chase camera, as played), freezes the loop
and measures `bench()` (GPU-synchronised ms per frame) at the tier's bench size. The variants alternate over the
rounds, so the machine's drift falls on all alike; every round is printed beside the rounds' median and lowest (when
something else used the machine for part of the job, the lowest is the better figure: a disturbed round is only ever
slower; the first run of this check had rounds 2 and 3 up to 6 ms over round 1). `--hide=<name>` measures
each view again with the scene's objects of that name hidden: a part's own cost inside one page load, which is
steadier than a difference between loads.

```bash
tools/team/gpu-run.sh tools/team/quiet.sh node tools/checks/view-cost.mjs atlanta-drive shots.json \
  --queries="off=&pilot&norelief&nolitter&noworn;on=&pilot" --hide=road-pieces [--quality=mobile]
```

### `tools/checks/piece-shots.mjs`: the street surface's placed pieces, up close

For each kind of piece of `world.pieces` (RoadPieces.js: covers, valves, inlets, drifts, loose leaves, grit) the
nearest ones to a point, each from 2.6 m back along its own heading and from the road side, and each kind's count over
the map. A piece that is a few centimetres high cannot be judged from the chase camera's pictures; these found a
collar that was square by a mistaken option, leaves drawn as stripes (one texture coordinate clamped) and an inlet
hood that read as a plank.

### `tools/checks/draw-census.mjs`: which systems make the draws, and what do they cost?

Per bench view (`bench/budgets.json`) at its bench size and tier, per pose: a census of the scene graph (objects,
meshes, batches, instances), the draws per pass (the view, the shadow passes, post-processing) and per system (WebGL
calls, sub-draws, where one multi-draw counts each of its draws, and triangles, through a `renderBufferDirect` hook),
the main thread's ms per render(scene) and per shadow pass, and a V8 profile of bench frames (the hottest functions,
inclusive and self ms per frame). A system is the first `RULES` pattern matching the object's path of names in the
scene (anything else shows as `other:<names>`): add a pattern when a new system lands in `other`. Measurements, no
verdict. For an A/B, run it in a copy of the base and in the tip, one after the other in one queue job, each under
`quiet.sh`; `--query=noocclusion=1` compares a page option instead. The JSON (`--out`, default under `$CHECKS_OUT`)
has the per-system rows and the profile.

Sample (the batch culling lab, base then tip, one job; calls/sub-draws/triangles):

```text
atlanta-drive/downtown: bench 12.63 ms, render(scene) 3.085 ms, shadow 0.334 ms; meshes 1016 (712 visible); calls/sub-draws/triangles: scene 307/4296/2486994, shadow 33/397/331554, post 21/21/22
atlanta-drive/downtown: bench 12.19 ms, render(scene) 1.323 ms, shadow 0.157 ms; meshes 584 (280 visible); calls/sub-draws/triangles: scene 180/2304/2370489, shadow 26/302/322398, post 21/21/22
```

The bench ms is the GPU-synchronised frame and barely moves; render(scene) is what the main thread spends handing
the frame to WebGL, which is what batching saves.

### `tools/checks/cluster-ab.mjs`: cluster LOD against the hand-made levels

Loads a city page with landmarks (Atlanta) once per variant (`clod`: as it loads; `levels`: `?noclod`, the three
hand-made levels; `?nodense` leaves out the desktop's dense hierarchies), round after round, per tier, and measures
the page's bench poses and two views of each landmark (its foot as a car sees it, and 500 m off) as `npm run perf`
does: the frame's ms (the median of `--repeats` GPU-synchronised runs), draw calls and triangles, the draws the GPU
gets (WebGL calls, and sub-draws: a multi-draw call counts each of its draws), the cluster cut,
the CPU ms of the cut's update while the view turns, the landmarks' buffer bytes, and a picture per view, with its
change against the first variant's (`pictures.mjs`). `--pass=<landmark>` moves the camera at eye height past the
landmark instead, a step every `--step` metres; at each step the picture with the last step's choice of detail held
is compared with the one after the choice is made again: the share of pixels that changes is what the change of
detail alone does there (a pop or a crack is a spike; the motion's own change is not counted), at full size
(`--scale=4` compares quarter-size pictures, where a level's pop averages away). `--shots` saves
pictures every 25 steps and at every step over 0.5 %. Results in `ab-<tiers>.json` or `pass-<landmark>-<tiers>.json`
under the output folder (default `$CHECKS_OUT/cluster-ab`). A measurement: the main queue under `quiet.sh`.

### `tools/checks/long-map.mjs`: what a longer map costs

The first step of growing the maps past their squares. `test/fixtures/long-map.mjs` writes a map of one freeway `km`
long running north (three lanes each way, an interchange every 2 to 3 km with four ramps, a cross street on a bridge
and a few local streets, two rows of buildings on each side, street trees), a v2 map whose outline (`charted`) is
its strip, 1.44 km wide; `--angle` turns it, which grows the bounding box but not the outline, so whatever still
grows with the box shows. `/dev/long-map.html?km=20` shows it as the city kit dressed as Atlanta,
with Atlanta's tiers (cutting, walls, trees, traffic). The tool loads that page per length and tier in headless Chrome
on the GPU, vsync off and render scale held at 1, and prints a table per tier: the load by MapWorld's own phases, the
heap's high-water mark while loading (garbage included) and the heap after a forced GC (and its ArrayBuffer share), the
raster, the colliders, what the load posts to the traffic worker, the view up the freeway GPU-synchronised (as `npm run
perf`) with its triangles, the played frame standing with the car held and driving at up to 30 m/s for 40 s (the
longest frame split into world and render, the tiles streamed); then each number per km and the length where the
heap, the GPU frame, the triangles and the driven frame meet their budgets (`bench/budgets.json`, Atlanta's views; 33
ms for the driven frame). A length that does not load is listed with its error. Nothing is judged and nothing is
recorded: rerun it after each step and compare. It measures time: main queue, `quiet.sh`. `--json=f.json` keeps
every number, `--shots=prefix` a picture standing and at the end of the drive.

First reading (2026-12-09, before any of the plan's engine work), per km on the straight map, desktop and phone: heap
after GC 12.7 and 10.7 MB (6 to 7 of it ArrayBuffers, the raster 1.5), load 0.15 s (the cutting's terrain surface
0.07, the road network 0.04), colliders 3,065, the standing view's triangles 22,000, the traffic worker 0.03 MB (no
raster goes to it); the frame does not move. The phone's heap meets 350 MB at about 24 km, first of everything. At 20
km the building tiles (a fixed 7 by 7 grid over the bounds) are 2.9 km long and the desktop drive has two frames over
50 ms, in the render. Turned 45 degrees, the raster and the cutting's mask grow with the square of the length: the
phone's heap meets 350 MB at about 8 km, and at 20 km the map does not load (`Invalid array length` in Cutting.js).

Second reading (2026-12-09, the fixture now with its outline, after the cutting's lattice and mask were paged, the
verge's sum tables became a band and its land use kept to the outline): turned 45 degrees, the phone's heap after GC
is 195, 280 and 477 MB at 5, 10 and 20 km (the commit before: 227 and 398, and 20 km did not load), 17 to 20 MB a km
instead of 34, and the high-water mark while loading 10 km about half (555 MB instead of 1,157); the load at 10 km
takes 4.2 s instead of 6.7. On the straight map the heap per km stays about 10.5 MB (what these structures cost there
was garbage while loading) and the load at 20 km takes about 0.3 s (7 %) longer. What still grows with the box on a
turned map is mostly the verge's 4 m class grids and their texture (about 100 MB at 20 km).

Third reading (2026-12-09, the straight map, after the first part of the sectors: the load's buffers typed, the
colliders paged per sector, the load's scratch let go of at the first update): the heap after GC at ready is 183, 231
and 327 MB at 5, 10 and 20 km on the desktop tier (204, 266 and 390 before), 121, 148 and 204 on the phone (140, 179
and 260): 9.6 MB a km instead of 12.4, and 5.5 instead of 8.0. The load takes as long; the 20 km desktop drive still
has two frames over 50 ms in the render (the building tiles). What still grows with the length is mostly geometry no
one has drawn yet (a mesh drops its arrays only once uploaded), the trees' and the freeway kit's instances and the
road plan.

Fourth reading (2026-12-09, after the second part of the sectors: the colliders kept per sector from the load on,
the raster's far pages packed, the load's large arrays handed back at once): the heap standing after the load grows
6.1 MB a km on the desktop tier instead of 9.6 (168, 198 and 260 MB at 5, 10 and 20 km), 3.9 on the phone instead of
5.4 (117, 136 and 175); after GC at ready, before the far raster pages are packed, 7.6 and 4.8 MB a km. The 20 km
desktop drive still has two frames over 50 ms in the render.

The same tool reads a real city and a build: `--page=atlanta-drive` loads that page (standing only: phases, ready,
the heap's high-water mark, the heap at ready as the drive starts with it, garbage included, and after a forced GC,
each with its ArrayBuffers' share) and `--dist=<folder>` serves a built copy (for example one saved before a change)
instead of the dev server on the sources; `--query=<a&b>` adds to the page's URL (a city's switches, `nowalls`,
`noverge`, ...: what one part of it costs). `--heap` adds what the load allocated, garbage included, what was promoted
while loading (lived through the young collections: what stays and the old garbage a full collection frees later)
and what is still live after a forced GC at ready, each by the function that allocated it (V8's sampling heap
profiler; a built-in such as `push` or `Math.hypot` by its caller; a page load each); `--cpu` the load's self time by
function. The sampling profiler does not see the memory of typed arrays and ArrayBuffers, most of a city's garbage:
`--arrays` sums every array of 1 MB and up the load made (typed arrays, ArrayBuffers, canvas pixel reads; not those
made in a worker) by the four frames that made it, and `--held` lists at ready the arrays the meshes still hold, by
mesh, and every typed array reachable from the world, by where it hangs (`lib.mjs` `heldArrays`, `typedArrays`): what
the load threw away is the first list less the second. Top 12, `--top=N`.

### `tools/checks/world-load.mjs`: a city's load, headless

A city's world built in Node as its game builds it (the map prepared, the roads' options, the freeway kit, the
verge, sidewalks, lawns and car parks, the map's edge; no renderer: no textures, no streamed tiles, no traffic, no
wall or street kit), on the CPU only, so each step of a change to the load is measured in seconds between GPU runs. It
prints the load by MapWorld's phases, the heap after a forced GC, the collections while loading from `v8.GCProfiler`
(the young ones and what they freed: short-lived garbage, cheap; the full ones and what they freed of the old
generation: garbage that lived long enough to be promoted, what makes a long collection later in a browser's drive)
with the heap's high-water mark, and a fingerprint of everything built (every mesh's attributes, index and instances,
FNV-1a in scene order): a change to how the world is built that must not change what it builds keeps it, in all four
cities. `--heap` adds three profiles by function, a load each: allocated (all garbage), promoted (what lived through
the young collections: the old garbage and what stays) and kept (live after a GC); `--callers=<name>` splits one
function's allocations by its callers. `--cpu` gives self time by function. `--sectors` loads as a streamed world does
(the colliders kept per sector as they are added), does after the load what it does at its first update (the
placement's scratch let go of, the colliders' first focus) and moves the focus along the map's two middle lines every
8 m: the live boxes, the rebuilds, the first and the longest focus call and the heap after GC before and after (with
`--heap`, the kept profile is the world as played). `--held` lists the arrays the meshes hold, by mesh (headless
nothing is uploaded: all of them). Numbers move with the machine: compare one machine's runs, before and after.

First reading (2026-12-09, Atlanta, base of the sector-streaming branch): load 6.0 s, heap after GC 535 MB (the
geometry is kept headless: no upload), 18 full collections that freed 1,065 MB of old garbage, high-water 1,000 MB;
13 GB allocated in all. Most of the promoted garbage was the road, sidewalk and structure buffers' plain arrays grown
by `push`.

### `tools/checks/heap-held.mjs`: what the heap holds as played, and who holds it

A city page from the production build (`builtDist`: dist/, built first when it is older than the sources) loaded in
headless Chrome to ready with `?autostart=1`, so its warm-up has run the world's first update and the load's scratch
and the road plan are let go of; then a forced collection and a V8 heap snapshot (the DevTools protocol), read in
Node: the heap after GC as `performance.memory` reads it (`npm run perf`'s number), the largest kinds by their
objects' own size, and per shape (an object with every property named) how many are alive, grouped by the shortest
path from the window to each, with the bytes held under them along those paths. It answers "is this structure really
gone in the browser, and if not, what keeps it": the headless walk (`map-scale.mjs`, `world-load.mjs`) does not see
the game's own references. The default shapes are the road plan's roads (`pts, pp, st`) and hash segments
(`ax, bz, ha, road`); `--shapes=name:p,q;name:p` asks for others. A build minifies class names (`world(Get)`), the
property names stay. `--tier=desktop` reads the desktop tier, `--dist=<folder>` a saved build, `--keep` keeps the
snapshot (about 260 MB for Atlanta's phone tier, in `$CHECKS_OUT/heap/`; deleted after the read otherwise) and
`--read=<file>` reads one without a browser, also one saved from DevTools' Memory panel. Reading takes about 2 GB.

Atlanta's phone tier after the road plan's paging (2026-12-10):

```
atlanta-drive (mobile tier): heap after GC 225.2 MB (performance.memory), snapshot 230.0 MB in 4,191,048 objects
MB      count    kind
------  -------  -----------------------------------
119.55  18061    native: system / JSArrayBufferData
38.72   654914   array: (object elements)
...
road (pts, pp, st): 2 alive
        2     0.00 MB  V8's inline caches (feedback cells)

segment (ax, bz, ha, road): 868 alive
      866     0.30 MB  window > __atlanta > world(Get) > deckHash(ao) > segs > []
        2     0.00 MB  V8's inline caches (feedback cells)
```

Before the last step of that work the same reading found 1,964 roads still held by `world > edges > traffic > roads`
and `edges > closures[] > e` (the edge's lists, now let go of with the plan). A V8 inline cache keeps one example
object of a shape it has seen: one or two there is not a leak.

### `tools/checks/road-tiles.mjs`: what a road tile costs to build

A city's world in Node as its game builds the roads (`lib.mjs` `cityWorld`; `--src=<folder>` another commit's `src`),
then every road tile of the surface built again through RoadPaving's own steps (`build()`, the generator a
TileStreamer runs over frames, 0.5 ms a step), three times, the fastest kept: per city the tiles, their time in all,
the slowest tile, the steps, the longest step and the steps past 2 ms (a step runs inside one frame, so a long one is
a frame's hitch). `--drop` builds them as play does, after the first update has let the road plan go. On the CPU only,
a few seconds a city. Numbers move with the machine and with other work on it: run base and tip in turn, twice.

```
road tiles after the drop, src
city     tiles  ms in all  slowest tile ms  steps  longest step ms  steps > 2 ms
-------  -----  ---------  ---------------  -----  ---------------  ------------
atlanta  13     279        78.7             512    3.15             1
chicago  10     144        42.6             267    3.59             1
```

Without `--drop` (the plan still whole) the same machine read 277 and 144 ms: a tile's parts decoding their packed
numbers cost nothing measurable (2026-12-10).

### `test/browser/detail-metric.mjs`: detail per millisecond

The headline number of the rendering work: how many triangles a frame shows for each millisecond of GPU time, per
bench pose, at the bench view's fixed size and tier (`bench/budgets.json`). Higher is more detail for the time. It is a
measurement, no verdict: the 20 ms and 5 ms budgets and the picture guard of `npm run perf` stay the gates. Run it in
the main queue under `quiet.sh`.

- **Visible triangles.** The main pass drawn once more into a float target, every material it drew swapped for a
  clone that keeps its own shaders (so wind, skinning, instancing, batching and cut-outs land where they do in the
  frame) and writes (draw call, instance, triangle) per pixel. WebGL2 has no primitive id, so every indexed draw is
  replayed de-indexed from its GPU buffers, which makes the vertex index over 3 the triangle. The distinct triples
  are the visible triangles: those that own at least one pixel centre of the main pass at its internal size, the pose
  held and the jitter off. Transparent surfaces own the pixels they cover (the triangle behind loses them), a
  fragment that adds nothing is dropped, the sky counts.
- **Submitted and waste.** The main pass's triangles from `renderer.info` (shadow maps apart, as `shadow`) and waste =
  submitted / visible, in all and per group (an object's first two named ancestors, `--groups`).
- **ms.** The GPU-synchronised frame as `npm run perf` measures it (median of 5 runs of 24 live frames), on the same
  page load; `--from` takes perf's times instead.
- **Texture MB.** Every texture the page allocated through WebGL, by size, format and mip levels (RGB counted as 4
  channels, compressed formats as their blocks, a generated chain as a third more), deleted ones out; render targets
  and renderbuffers apart (`RT MB`). What the page asked for: a driver may pad.
- **Magnified %.** Every `texture()` call of a fragment shader on a mipmapped texture also computes the mip level the
  GPU picks (anisotropy included). A pixel is magnified when every mipmapped texture it samples is sampled below level
  0: no texture there has detail as fine as the pixel. A surface that samples none (analytic shading) counts as not
  magnified; `textured %` is the share that samples at least one.

Accuracy: the run first draws a known scene (a grid half hidden by a non-indexed quad, instanced, batched with a
multi-draw, skinned, a custom vertex shader, a cut-out, a blend of alpha 0, a magnified and a minified texture) and
stops unless every count is exact: 282 visible of 550 triangles, 4,096 magnified and 5,120 textured pixels. Left out:
points and lines, meshes with morph targets and materials it cannot patch (a raw shader); their triangles are printed
as not drawn (none in the four cities). Textures sampled through a function parameter or `texelFetch` are not seen by
the magnified share. Two runs an hour apart counted the same visible triangles in every pose, with times within 1 %.
Numbers move with the machine and Chrome: compare one machine's runs, before and after (`--compare`).

### `tools/checks/texture-budget.mjs`: what textures cost on the GPU

Opens a city page at bench views' tiers and sizes, once with the tier's `textures.compress` (the textures made at
load encoded to GPU block formats, ENGINE.md "Textures compressed at load") and once without, and counts every
texture and renderbuffer the page allocates through WebGL from before it loads (a wrapper on `texStorage*`,
`texImage*`, `compressed*`, minus deletions). Per run: the textures' MB and how much of it is block-compressed, the
largest textures (size, GL format), the JS heap after a GC, the download, the load time and the compressor's console
line. `--psnr` adds each compressed texture's error as the GPU decodes it (dB per channel); `--shots=<dir>` saves every
bench pose and a wall near it (the nearest building face ahead, from 7 m) per run, with the change between the runs
(pixels over 8 of 255 and the mean; `pictures.mjs sheet` lays them side by side). `--runs=on,off,etc` (`etc`: the
phone formats on a machine that lists them) and `--set=group.key:value,...` (more tier settings, for example a
larger texture size on the phone tier) shape the comparison; `--dist` serves a saved build for load times as shipped.
The encoder itself is `test/browser/texture-compress.mjs`: known pictures through every format of each family the
browser lists, decoded by reference decoders in the test, the error under a bound per picture, the reference agreeing
with the hardware (a wrong bit is tens of dB) and every mip level at its exact byte size.

## Working as a team on one machine

Several agents shared one Mac mini (M4, 16 GB shared with the GPU) for this round. Two jobs drawing at once slow each
other down and make every measurement wrong, and a hung browser can hold the machine for an hour. The rules, and the
scripts in `tools/team/` that carry them (each says in its header which lost hours taught it):

- **Two GPU lanes: take a ticket.** `tools/team/gpu-share.sh <command>` is the lane for everything that needs the
  GPU but not a quiet machine: pictures, scripted drives, page checks, browser runs of a checker. It runs two jobs at
  a time, first come first served, and stops a job after `GPU_LIMIT` seconds (default 600, exit 124).
  `tools/team/gpu-run.sh <command>` is the main queue, one job at a time (limit 1500 s), kept for jobs that measure
  time: `npm run perf`, a `perf-ab.mjs` run, played-frame timings. A measurement never goes in the second lane. A
  shared lane came when the main queue stood 24 jobs deep with two-hour waits, most of them pictures that could share
  the GPU. A job that mixes the two is split. A drive that fails in the second lane only because it ran out of time is
  run once more before it is believed. Start a job as a background command and wait for it to end; do not poll other
  processes or kill what is not yours. The checks' levels take a wrapper: `node test/check.mjs full
  --gpu=tools/team/gpu-run.sh --keep-going` gives each browser step its own ticket in the main queue (the full level
  measures time: played frame, perf) and runs every step even after a failure.
- **Before pictures from a copy, not from the worktree.** A picture job reads the files it finds when its turn comes,
  so a worktree with a job in the queue must not change: one stood frozen for an hour behind six agents.
  `tools/team/snap.sh <folder> [commit]` makes a copy of the worktree as of a commit (APFS clones: no disk for
  unchanged files; no `.git`); run the copy's own `tools/checks/street-shots.mjs` for the before pictures and go on
  working. `trash` the copy afterwards.
- **Nothing else while someone measures.** A measurement runs inside its `gpu-run.sh` ticket under
  `tools/team/quiet.sh <command>`. It takes the quiet lock: no new second-lane job starts, and it waits for the
  running second-lane jobs, Blender runs and test suites to end. `QUIET_IDLE=1` also waits until the owner is not
  using the GPU (`wait-idle.sh`, exit 97 if so). Start every `npm test` and Blender run with
  `tools/team/cpu-run.sh <command>`, which waits while a quiet lock is held and lets one `npm test` run at a time
  (`tools/team/cpu-run.sh timeout 900 npm test`: the timeout after the script, so the wait does not count).
- **The picture lane gets its turn.** A second-lane job that has waited ten minutes starts before the next measurement
  (`gpu-run.sh`): a line of timing jobs back to back once kept the lane shut for an hour.
- **Keep timing jobs rare.** Every measurement holds the machine quiet for its whole wait and run, and the second
  lane stands still meanwhile. When a dozen agents each queued a before-and-after timing for their branch, 18
  pictures waited up to an hour on a machine that was mostly idle. Time a branch only when speed is what it changes;
  otherwise the merger measures everything together when it records the attempt, and goes back to a branch whose
  part proves costly.
- **Not while the owner plays.** `tools/team/wait-idle.sh [samples] [max seconds]` waits until the GPU's own load
  reads under 15 % (macOS), so a recorded number is not taken while the owner drives the local copy.
- **The merger alone accepts.** `tools/team/accept.sh <attempt> <model> <subject> <notes-dir>` is the run after a
  merge: accept the bench pictures with a written reason, record the metric attempt, build, load the city pages,
  each GPU step queued and quiet. Agents do not edit budgets, baselines or golden images.
- **One state folder.** The scripts keep their queue and locks in `$TEAM_DIR` (default `web-engine-team` in the
  system temp folder). Every agent on the machine must see the same one: set `TEAM_DIR` alike for all of them.
- **Test a change to these scripts on its own folder first.** A queue rule once made every waiter think it was ahead
  and nothing ran for ten minutes; another put one kind of job first and starved the rest for fifty.

Sample, two jobs started together and a job over its limit (`TEAM_DIR` set to a private folder):

```text
A start
A end
B start
B end
gpu-run: the job passed its 2 s limit and was stopped: sleep 20
exit 124
quiet.sh: waited 5 s, measuring at 14:34:01
```
