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
| Do the bridges make sense? | `node --import ./test/helpers/dom-shim.mjs test/world-bridges.mjs [--city=...]` | `All bridge checks passed.` (SEEN lines are printed, not judged, outside Atlanta) | 17 s; no | "Some of the bridges make no sense" |
| Do merges, exits and lane drops build right? | `node test/road-merges.mjs` | all PASS | 2 s; no | The freeway merges track |
| Is the freeway kit out of the lanes and off the decks? | `node --import ./test/helpers/dom-shim.mjs test/roadside.mjs [--city=...]` | all PASS | 7 s; no | The freeway kit track |
| Do the landmarks sit on their map records? | `node test/landmarks.mjs` | all PASS | 1 s; no | The landmark track |
| Is one city's map sound, all gates at once? | `npm run map:check -- <city \| city.json>` | `every judged gate passed`, exit 0 | 10 to 30 s; no (network once) | "When we extend the map, these problems will come over again" |
| Does our map leave out a real road, narrow it, or build one that is not there? | `node tools/checks/map-vs-osm.mjs <city> [--png=out.png]` | only what is on purpose: Atlanta 486 m cut (its covered side streets and a few ramps), Chicago 323 m, New York and Miami 0 | 30 s first, 1 s cached; no | "Look at your map. You can use Google Maps." |
| Do two road strips share the same ground? | `node tools/checks/road-overlaps.mjs [city ...] [--draw=out.png]` | suspects to look at, not a pass | 1 s; no | "Is there a way to quickly diagnose where?" (the flashing road) |
| Same, on the surfaces the game draws | (the exact checker: being built on branch `fix/road-flicker`; its slot is `overlaps-exact` in `map:check`) | none in any city | | The flashing road |
| What does our map look like here? | `node tools/checks/draw-map.mjs <city> <out.png> [--box=x0,z0,x1,z1]` | a picture to set beside the real map | 3 s; Chrome to save a PNG (`.svg` needs none) | "Look at your map" |
| What does this place look like from here? | `node tools/checks/shots.mjs <city> tools/checks/data/<city>-shots.json <prefix>` | the pictures | about 1 min; GPU | Every before/after of the round |
| How much did a picture change? | `node tools/checks/pictures.mjs diff a.png b.png [change.png]`, `... sheet spec.json` | `changed` near 0 % for "nothing should change" | seconds; Chrome | The test picture that differed between loads |
| Can a car drive every ramp, bridge and main street? | `node tools/checks/drive.mjs atlanta tools/checks/data/atlanta-routes.json [--only=a,b]` | `all N route(s) clean` (no hits, no falls, every route done) | 1 min load, then about 30 s a route; GPU | The bridge work in Atlanta |
| Did this change make a view slower? | `node tools/checks/perf-ab.mjs <base-ref> [view ...]` | tip within the base's own spread, picture `same` | about 1.5 min per view per run, four runs; GPU | "One run is not a measurement" (attempts 18 and 19) |
| Is it faster than the baseline, with the same picture? | `npm run perf [view ...]` | exit 0 (2 is noise: run again) | 1 to 2 min per view; GPU | The performance ratchet ([bench/README.md](../bench/README.md)) |
| Does play hitch or compile a shader? | `node test/browser/played-frame.mjs [page]`; `--route` for the 60 s drive at any size | no frame over 50 ms, no compile in play | minutes; GPU | Miami's freeze at 80 km/h |
| Does it flicker? | `node test/browser/flicker.mjs`; `flicker-move.mjs` with the camera moving | within budget | minutes; GPU | The owner saw windows flash while the still test passed |
| Where does a frame's time go? | `node test/browser/anatomy.mjs [page ...]` | measurements, no verdict | minutes; GPU | "Make it fast the hard way" |
| Did a merged change move the numbers that matter? | `python3 metric/metric.py measure` (the merger alone runs `record`) | the table in [metric/README.md](../metric/README.md) | about 20 min; GPU | The metric loop |
| Everything before a change is merged | `npm run check` (quick), `npm run check:full` | `check quick: passed` | 1.5 and 9 min; GPU | [AGENTS.md](../AGENTS.md), "Commands" |

## The map checks

### `npm run map:check -- <city | city.json>`

Runs every gate that needs no browser for one map, in order, and prints one report. A city name reads
`samples/public/<city>/map/city.json`; a path reads any baked map, so a larger or new area is checked before it has a
game page. The gates are the list `GATES` in `tools/checks/map-check.mjs` (adding a gate is one entry): `standard`,
`bridges`, `repeated-points` (todo: on branch `fix/atlanta-deck-ends`), `overlaps`, `overlaps-exact` (todo: branch
`fix/road-flicker`), `merges`, `roadside`, `real-map` (`--no-osm` skips it). A gate that is not strict for the city yet
prints SEEN lines and does not fail; exit 1 means a judged gate failed. The node suites take `--city=<name>` and
`--map=<city.json>` for this (`test/helpers/cities.mjs`). Sample, Chicago (`--no-osm`):

```text
[pass] standard: the world standard: road widths, ramps, freeway lanes, motorway ends, car-park lanes, buildings off the paved width (test/world-standard.mjs)
  8 check(s) passed

[seen] bridges: bridges and cuttings, standard section 2 (test/world-bridges.mjs): judged in its RULE_CITIES, printed for the others
  8 check(s) passed
  SEEN  chicago: raised decks with nothing under them                44  East Jackson Drive at 545,467 (62 m, top 1.2 m); ...
  SEEN  chicago: decks under their clear height over what they cross   66  North Wabash Avenue over East Hubbard Street at 251,-845: ...

[todo] overlaps-exact: road strips over the same ground, on the surfaces the game draws
  TODO  not in this branch: the exact checker and its test are being built on branch fix/road-flicker
...
chicago: every judged gate passed (standard pass, bridges seen, repeated-points todo, overlaps seen, overlaps-exact todo, merges pass, roadside pass)
```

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

### `tools/checks/road-overlaps.mjs`: road strips over the same ground, the quick count

From centre lines and standard lane widths: short one-way splits round an island (two one-way roads with the same two
ends, under 150 m, less than 25 m apart) and roads side by side closer than half their carriageways added, 18 m or
more from a junction. A list of suspects, not of faults: many side-by-side cases are ramps joining a freeway, which
the merge code already draws as one surface. `--draw` makes the four-city map that went to the owner. Sample:

```text
atlanta: 2537 drivable roads; short splits 14; side by side away from junctions 38
   split  service at 493,1154: 12 m long, 3.9 m apart
   split  Edgewood Avenue Northeast at 393,677: 32 m long, 6.3 m apart
```

**The exact checker** (the strips the game really draws, every overlap listed, and a test that fails on one) is being
built on branch `fix/road-flicker`. When it is merged it takes the `overlaps-exact` slot in `map:check` and a row in
the table above.

### `tools/checks/draw-map.mjs`: our map, drawn

A plain top-down drawing of a baked map as the game builds its roads: each road at its real paved width
(`roadStyle`), decks outlined, freeways orange, main roads named, a 200 m scale; `--box` for one area, `--overlay` for
a findings file from `map-vs-osm.mjs`. Set the same box on an OpenStreetMap view beside it; publish only our own
drawings and OpenStreetMap data. Sample: `wrote .../atl-north.png (1200 x 750)` for
`--box=-200,-1400,1400,-400 --px=1200`.

## Pictures and drives

### `tools/checks/shots.mjs`: pictures at fixed camera poses

Loads a city page once (desktop tier, 1280 x 800, no traffic, every tile loaded) and takes one picture per shot. A
shot is `{ "name", "cam": [x, height, z], "look": [x, height, z], "fov", "far", "top" }`, heights above the ground;
each city's list is `tools/checks/data/<city>-shots.json` (a view straight down, an oblique, a few street views).
`--minimap` also saves the whole corner map; `--query` adds page flags (`&t=13` for midday). Sample:

SAMPLE_SHOTS

### `tools/checks/pictures.mjs`: before and after

`diff a.png b.png [change.png]` prints the share of pixels that changed by more than 8 of 255 and the mean change, and
draws the changed pixels red. `sheet spec.json` puts labelled, optionally cropped panels side by side under a title.
Sample:

SAMPLE_PICTURES

### `tools/checks/drive.mjs`: can a car drive it?

The player's car follows each route by pure pursuit (up to 22 m/s, slower into turns) and per route reports hits
(a frame losing more than 4 m/s), falls (more than 1 m below the road surface), the largest distance from the route,
whether it finished, the steepest grade and the top speed; exit 1 when any route hits, falls or does not finish.
Atlanta's 40 routes (`tools/checks/data/atlanta-routes.json`) are the Connector both ways in two pieces each, every
ramp the designed map keeps (`ramp-nb-on-spring`, ...), on-and-off pairs, and the streets over the cutting.
`--shots` saves a picture halfway and at the end; `--time=world.walls.update` times every call of a game function
during the drive (the check that showed the wall kit's near level cost under 0.3 ms). A long list holds the GPU: run
it in chunks of five routes, one queue ticket each. Sample:

SAMPLE_DRIVE

### `tools/checks/perf-ab.mjs`: did this change make a view slower?

Runs `npm run perf` on the chosen views at a base commit and at the branch tip, alternated (base, tip, base, tip) in
one job, and prints per pose the runs, the change of the medians and whether the picture is the same. Nothing is
accepted. The worktree must be clean (it checks out the base and comes back). Sample:

SAMPLE_PERF

## Working as a team on one machine

Several agents shared one Mac mini (M4, 16 GB shared with the GPU) for this round. Two jobs drawing at once slow each
other down and make every measurement wrong, and a hung browser can hold the machine for an hour. The rules, and the
scripts in `tools/team/` that carry them (each says in its header which lost hours taught it):

- **One GPU job at a time: take a ticket.** `tools/team/gpu-run.sh <command>` waits its turn (first come, first
  served), runs the command and frees the GPU. A job over `GPU_LIMIT` seconds (default 1500) is stopped with its
  whole process tree (exit 124). Every browser check, bench and Blender render goes through it. Start it as a
  background command and wait for it to end; do not poll other processes or kill what is not yours. The checks'
  levels take the wrapper: `node test/check.mjs full --gpu=tools/team/gpu-run.sh --keep-going` gives each browser step
  its own ticket (others get a turn between steps) and runs every step even after a failure.
- **Nothing heavy while someone measures.** A recorded measurement runs inside its ticket under
  `tools/team/quiet.sh <command>`, which waits for running Blender and test-suite processes to end and holds new ones
  back. Start every `npm test` and Blender run with `tools/team/cpu-run.sh <command>`, which waits while a quiet lock
  is held.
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
