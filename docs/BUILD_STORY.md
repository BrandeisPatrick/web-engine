# How the four-cities round was built

This round (branch `round/four-cities`) was built in one night and the day after it, 5 to 6 December 2026, by one
person and a team of AI agents. This page says how the team was organised, what each agent did, how a number decided
what stayed, what the owner found when driving the result, and what went wrong. Every figure comes from the session's own records: the agents' transcripts, `metric/attempts.jsonl` and
`bench/LOG.md`.

Shorter accounts of single episodes, each starting from what the owner said and readable on its own (the flashing
road, the real map as a reference, the team of subagents, the one GPU and more), are in
[docs/stories](stories/README.md).

## The ask

Four cities to drive in (Atlanta, New York, Miami, Chicago), realistic cars modelled in Blender, more than twenty
different vans, freeway merges, cones and barriers the car can knock over, a corner map, and an engine that loads and
runs like a game engine. Midway through the night the owner added one sentence that changed the plan: "Think from
what a real game would do." From then on every choice was judged the way a studio shipping a browser driving game
would judge it: detail where the car is, a small kit of models placed many times by code, three levels of detail,
nothing that shimmers, a small download.

## The team

| Role | Model | How many | What it did |
|---|---|---|---|
| Orchestrator | Claude Fable 5.2 | 1 session | Planned the tracks, wrote every brief, reviewed pictures and diffs, merged, recorded the metrics, talked to the owner |
| Engineers and base modellers | Claude Opus 5.5 | 34 agents | Engine features, city pages, tests, measurement, and the first model of every car |
| Detail modellers | Claude Fable 5.2 | 8 agents | Took each base car to a finished model (panel lines, lamps, glass, wheels, materials); on the second day, the freeway kit and Atlanta's leaves and bark |
| Page and test plumbing | Claude Sonnet 5.5 | 1 agent | The city picker: a landing page, a small tool and a test |

In total 43 agents made about 9,800 tool calls and wrote about 7.1 million tokens of output over
about twenty-three hours of wall-clock time: 31 agents and about 5,800 tool calls in the first ten and a half hours, up
to the pull request, the rest on the day after. Up to ten ran at once on one Mac mini.

Those are the counts on the evening of 6 December. The work went on: counted from the agents' transcripts on the
afternoon of 7 December it was 71 agents (56 Opus, 14 Fable, 1 Sonnet), about 17,600 tool calls and about 12.6 million
tokens of output. The table above and the track list below are refreshed when the round closes.

The split has a reason. Code and blockouts are mostly tool-call churn with a clear "done", so they go to the cheaper
model. Detailing a car is judgment about what looks right in a picture, so it goes to the stronger one. Mechanical
page work goes to the cheapest. The orchestrator wrote almost no feature code itself (a few one-line city settings and
a test's pass rule); it kept the whole conversation in its head and spent its effort on decisions and review.

## One track, one worktree

Every track got its own git worktree and branch, so many agents could edit the same repository without touching each
other's files. The orchestrator merged each branch into the round branch when its report and pictures held up.

| Track | Branch | Model | Result |
|---|---|---|---|
| Two read-only reviews (the repository; what is safe to reuse from the earlier Atlanta PR) | none | Opus | Findings used for the plan |
| Corner map (water, parks, blocks, heading, in every city) | `feat/city-minimap` | Opus | Merged, attempt 1 |
| Cones, drums and barriers the car knocks over | `feat/loose-props` | Opus | Merged, attempt 2 |
| Blender cars load into the engine at three levels of detail | `feat/car-models` | Opus | Merged, attempt 3 |
| Freeway merges and exits, lanes that open and close | `feat/road-merges` | Opus | Merged, attempt 4 |
| Van liveries, compressed car files | `feat/liveries` | Opus | Merged, attempt 5 |
| Flashing windows | `fix/window-flicker` | Opus | Merged, attempt 6 |
| Shared city kit (a city is a small settings folder) | `feat/city-kit` | Opus | Merged, attempt 7 |
| Where the time goes, then freezes in play | `perf/hard-way` | Opus | Merged, attempt 8 |
| City picker | `feat/city-picker` | Sonnet | Merged, attempt 10 |
| Car models (Blender scripts) | `feat/cars` | Opus bases, Fable details | Merged with the fleet |
| The fleet in the game: exports, a car set per city, more cars to drive | `feat/fleet` | Opus | Merged, attempt 11 |
| Load time | `perf/load` | Opus | Merged, attempt 12 |
| Chicago | `feat/chicago` | Opus | Merged, attempt 13 |
| Atlanta | `feat/atlanta` | Opus | Merged, attempt 14 |
| GPU frame cost | `perf/hard-way` | Opus | Merged, attempts 15 and 16 |
| Long frames at fixed moments | `fix/play-hitches` | Opus | Merged, attempt 17 |
| Traffic geometry built in the load's idle moments | `perf/traffic-geometry` | Opus | Merged, measured in an A/B, dropped |
| A test picture that differed between loads | `fix/atlanta-bench-view` | Opus | Merged, attempt 18 |
| The two new cities against the real map, then the bake: heights, car-park lanes, Chicago's lake shore and larger area | `fix/map-accuracy`, `fix/map-bake` | Opus | Merged, attempts 20 and 22 |
| Corner map: road widths from lanes, the elevated line | `fix/corner-map` | Opus | Merged, attempt 21 |
| The world standard, and every road built to it | `fix/road-standard` | Opus | Merged, attempt 22 |
| Atlanta's own trees | `feat/atlanta-trees` | Opus engine work, Fable leaf and bark pictures | Merged, attempt 23 |
| The road surface from the driver's seat | `feat/road-surface` | Opus | Merged, attempt 24 |
| Freeway kit: barrier, guardrail, gantries, light poles | `feat/roadside-kit` | Opus base and placement, Fable detail | Merged, attempt 25 |
| Smoothness and the frame-rate mode | `perf/smooth` | Opus | Merged, attempt 26 |
| The four maps against the real roads | `fix/atlanta-freeway-data` | Opus | Merged, attempt 27 |
| Bridges: which road is lifted, the freeway below the streets | `fix/atlanta-bridges` | Opus | In progress, not merged |
| Real ground heights for Atlanta (a trial) | `wip/atlanta-terrain` | Opus | Parked |

Each agent started from the same short house-rules file. The rules that mattered most:

- **Stay in your own worktree. Never push.** Only the orchestrator merges.
- **The GPU is shared: take a ticket.** One Mac mini (M4, 16 GB shared with the GPU) ran everything, so every Blender
  render and browser measurement went through one first-come-first-served lock script. At the busiest a job waited
  four to twenty minutes for its turn.
- **Do not edit what you are measured by.** Budgets, baselines and golden images belong to the orchestrator. An agent
  that changes the picture on purpose says so; the orchestrator looks at the pictures and accepts the change with a
  written reason (`bench/LOG.md`).
- **Look at your own pictures** before reporting, and report in under 350 words with exact counts and what you could
  not verify.
- **Lean code.** The smallest implementation; delete what a change replaces.

## Cars: a two-model pipeline

Every car is a Python script that Blender runs headless (`tools/blender/cars/`): no hand modelling, so a car can be
rebuilt from nothing with one command and reviewed as a diff. An Opus agent writes the base (proportions, shell,
glass, wheel positions, a first export that passes the `.glb` contract check). A Fable agent then details it. The
orchestrator reviews rendered pictures of both stages. `tools/blender/export_game.py` writes three levels of detail
per car (about 54,000, 9,700 and 1,400 triangles for the saloon), and the engine draws the near level only for the
few cars closest to the camera.

| Vehicle | Triangles (near level) | Base, Opus | Detail, Fable | In the game |
|---|---|---|---|---|
| Saloon | about 54,000 | 22 min | 66 min | Driven and in traffic |
| Coupe | 51,994 | 10 min | 148 min | Driven and in traffic |
| SUV | 50,029 | 13 min | 123 min | Driven and in traffic |
| Crew-cab pickup | 56,184 | 40 min | 86 min | Driven and in traffic |
| Cargo van, high roof | 47,823 | 31 min (three bodies) | 93 min (three bodies) | Traffic, with liveries |
| Cargo van, low roof | 44,923 | | | Traffic, with liveries |
| Shuttle van | 51,116 | | | Traffic, with liveries |
| Step van (parcel truck) | 37,442 | 57 min | 55 min | Traffic, with liveries |

Minutes are the agent's active time, GPU queue waits included. Every car stays under the 60,000-triangle limit.

The vans and the step van carry a `Livery` zone with a fixed layout (left side, right side, rear), so four van
bodies and one texture atlas give 27 made-up company liveries in traffic, more than fifty different van looks with
the plain ones. No real brand appears anywhere; the company names are invented and have not been checked against
trademarks.

## The metric loop

Before the first change, the `metric` skill picked seven numbers for this project and measured a baseline. After
every merged track the orchestrator ran the same measurement and appended a row to `metric/attempts.jsonl`, with the
model that did the work. Three more numbers joined at attempt 26, from a 60 second route drive at the owner's
display size (hitches, the slowest tick, frames missed). The full table is
[`metric/README.md`](../metric/README.md); the short form, with the first seven:

| # | Change | Model | Speed score | Stutter, ms | Load, s | Models | Cities | Download, MB | Test suites |
|---|---|---|---|---|---|---|---|---|---|
| 0 | Baseline: main at 7275d18 (1.3.0 plus the driving-only New York), two cities | Fable | 136.1 | 21.9 | 5.4 | 14 | 2 | 20.5 | 61 |
| 1 | Corner map in New York and Miami: Minimap draws water, parks, blocks and roads by class … | Opus | 136.7 | 21.6 | 5.5 | 14 | 2 | 20.5 | 62 |
| 2 | Knockable cones, drums and barriers as an engine module (LooseProps); road works on 7th … | Opus | 135.7 | 22.4 | 6.1 | 14 | 2 | 20.5 | 63 |
| 3 | Cars modelled in Blender load into the engine with three levels of detail (player car … | Opus | 136.3 | 22.2 (failed) | 5.7 | 15 | 2 | 21.9 | 64 |
| 4 | Freeway merges and exits: acceleration and deceleration lanes, tapers, chevron gores, … | Opus | 135.5 | 22.4 (failed) | 6.0 | 15 | 2 | 21.9 | 65 |
| 5 | Vans with liveries: three Blender van bodies, 27 invented liveries (43 different looks) … | Opus | 136.0 | 27.6 | 5.8 | 18 | 2 | 22.9 | 66 |
| 6 | Flashing windows: every facade edge is filtered over the pixel it covers and tiny far … | Opus | 135.1 | 27.0 | 5.9 | 18 | 2 | 22.9 | 66 |
| 7 | Shared city kit: both cities run on one startCity, each city is its settings and its … | Opus | 134.5 | 29.9 (failed) | 5.7 | 18 | 2 | 22.9 | 66 |
| 8 | Engine warm-up compiles and first-uses every shader under the loading screen; motion … | Opus | 135.1 | 23.2 | 5.8 | 18 | 2 | 22.9 | 66 |
| 9 | Stutter metric replaced: the longest frame in play instead of the p95 frame | Fable | 135.0 | 31.2 | 5.5 | 18 | 2 | 22.9 | 66 |
| 10 | City picker: the landing page shows a card per city with its picture and download size, … | Sonnet | 134.7 | 31.2 | 5.5 | 18 | 2 | 22.9 | 66 |
| 11 | Blender car fleet in the game: coupe, SUV, crew-cab pickup and step van exported at … | Opus | 134.4 | 37.2 | 5.4 | 22 | 2 | 22.6 | 66 |
| 12 | Miami's buildings are generated in Web Workers while the rest of the load goes on; … | Opus | 133.8 | 80.5 (failed) | 5.0 | 22 | 2 | 22.6 | 66 |
| 13 | Chicago, the third city: the Loop with the river and its drivable bridges, Lake … | Opus | 149.1 | 47.5 (failed) | 4.9 | 22 | 3 | 22.6 | 66 |
| 14 | Atlanta, the fourth city: downtown at golden hour with the Downtown Connector, an … | Opus | 151.6 | 54.5 (failed) | 4.3 | 22 | 4 | 22.6 | 66 |
| 15 | Occlusion culling on the desktop tier: building tiles fully hidden behind nearer walls … | Opus | 149.6 | 90.5 (failed) | 4.6 | 22 | 4 | 22.6 | 65 (failed) |
| 16 | Chicago's road is a dry mid grey instead of near black; the occlusion culler costs a … | Opus | 152.3 | 47.6 | 4.9 | 22 | 4 | 22.6 | 66 |
| 17 | Traffic car geometry is built at load, not in play (the long frames at fixed moments in … | Opus | 151.6 (failed) | 41.4 | 5.2 | 22 | 4 | 22.6 | 66 |
| 18 | Traffic car geometry is built in the load's waits instead of one block; the bench clock … | Opus | 151.7 | 90.4 (failed) | 5.8 | 22 | 4 | 22.6 | 66 |
| 19 | The load's-waits builds of attempt 18 are reverted: an A/B of three alternating rounds … | Fable | 152.3 | 31.9 | 4.5 | 22 | 4 | 22.6 | 66 |
| 20 | Atlanta's map: a phantom freeway across downtown is gone (the Connector's joins were … | Opus | 152.9 | 32.1 | 4.5 | 22 | 4 | 22.6 | 66 |
| 21 | Corner map: each road is drawn at a width from its lanes instead of its class, so a … | Opus | 153.2 | 31.8 | 4.5 | 22 | 4 | 22.6 | 66 |
| 22 | A larger Chicago with its real lake shore and taller towers; a written world standard, … | Opus | 152.6 | 31.8 | 4.7 | 22 | 4 | 22.6 | 67 |
| 23 | Atlanta's own trees: south-east species with leaf cards and bark rendered in Blender, a … | Opus + Fable | 152.1 | 31.8 | 4.6 | 22 | 4 | 22.6 | 67 |
| 24 | Road surface: the photo's repeating crack lifted out, sealed cracks and joints, wear … | Opus | 151.2 | 31.6 | 4.6 | 22 | 4 | 22.6 | 67 |
| 25 | Freeway kit placed by code: median barrier, guardrail, sign gantries and cantilevers, … | Opus + Fable | 150.6 | 32.9 | 4.6 | 23 | 4 | 23.5 | 68 |
| 26 | Smoothness: frame-rate mode (auto 60 or steady 30, phones 30), steadier adaptive … | Opus | 150.7 | 32.1 | 4.6 | 23 | 4 | 23.5 | 69 |
| 27 | Map data repaired in four cities from a check against the real roads: covered road … | Opus | 150.7 | 32.4 | 4.7 | 23 | 4 | 23.5 | 69 |

Stutter is the 95th-percentile frame up to attempt 8 and the longest single frame from attempt 9 (see below). "(failed)" means the check behind the number exited with a failure in that run.

Two guards sit beside the numbers. `npm run perf` compares screenshots of fixed views with golden images, so a
"faster" change that quietly changes the picture fails. `played-frame` drives the real build and fails on any shader
compiled during play or any frame over 50 ms.

What the numbers taught us:

- **A guard's exit code can matter more than its number.** When the first Blender car joined traffic, the frame-time
  number stayed fine while `played-frame` failed: six shaders compiled the first time a detailed traffic car came
  close. That was a real stall a player would feel.
- **One metric was mislabelled, and was replaced mid-night.** "Worst stutter" was the 95th-percentile frame with
  vsync off. A profile showed it measured frame pacing: 87 of 92 long frames were followed by a short one while the
  GPU queue drained, and none had garbage collection in them. From attempt 9 the column is the longest single frame in
  a scripted drive, and the check fails on any frame over 50 ms.
- **The new metric saw what the old one could not.** Right after the load-time change was merged, the
  orchestrator's run read 80 ms on New York's first frame after loading, and 79 ms in a rerun. The old number read
  a calm 22 ms in the same failing run.
  Two agents were then set on it. They found and fixed a real cause of a different failure (New York's steam
  particles compiled their shaders in play in two runs of nine), but the long first frame itself was never caught
  in the act: after the fix it showed once in 22 runs (84 ms), and timing every script, input handler and WebGL
  call in 17 runs found nothing in the page's own code over 14 ms. The best suspect is outside the page, in the
  browser's compositing as the loading screen fades. It is listed as open.
- **A passing test is not proof.** The owner saw windows flashing while the flicker test passed: it only measured a
  camera standing still. A new moving-camera measurement found the cause (hard-edged lit windows a few pixels wide
  flipping under the anti-aliasing jitter), and the fix filters every facade edge over the pixel it covers: window
  flashes fell by about a third in New York (157 to 106 per 10,000 window pixels on the still view).
- **A check that fails now and then may be telling the truth.** With four cities in the scripted drive the hitch
  check began to fail in some runs and pass in others, which reads like noise. Five runs in a row showed it was
  not: the long frame fell at 6.4 s in Chicago every time and at 0.3 s in Atlanta. The orchestrator guessed motion
  blur, which switches on at 80 km/h, the speed Chicago's car reaches at 6.4 s. The guess was wrong. An agent
  profiled the frame and found a traffic car's detailed mesh being built the first time that car type came near.
  One eight-line change later both cities read about 20 ms.
- **The guard had a bug of its own.** One Atlanta test view was a slightly different picture on every load, so the
  picture guard failed on it in some runs. An agent captured four fresh loads and made one difference image: every
  changed pixel was in two tree crowns. The test harness let the world clock run while building tiles streamed in,
  for a different time on each load, so the wind caught the trees at a different moment. Three lines fixed it, and
  every city's test picture now shows one fixed moment.
- **One run is not a measurement.** The agent that fixed the long frames reported 0.2 to 0.4 s more loading,
  measured in the two cities it was working on. The orchestrator's single full run then read a second more in New
  York and Miami. A second agent built a cleverer version and reported most of that second recovered. Three
  alternating rounds of all three versions on the same machine settled it: the fix costs about half a second,
  not a second, and the clever version gained nothing over the plain one. It was dropped. The row that had
  recorded it (attempt 18) was itself taken while another job was still running; attempt 19 is the final tree,
  measured with nothing else on the machine.
- **An average hides its mix.** The speed score jumped from 134 to 152 when Chicago and Atlanta merged. Nothing got
  faster: the two new cities' views are lighter (7 to 9 ms against a 12 ms budget) and the score averages views.

## Performance, the hard way

The owner asked for the engine to be made fast the hard way, not by trimming content. So one agent first built a
measurement tool (`test/browser/anatomy.mjs`) and reported where the time goes before anyone optimised anything:

- The frame is limited by the GPU, and about 70% of it scales with the number of pixels. The expensive part is the
  building and road materials, not shadows and not triangle counts.
- In New York about two thirds of what is drawn is hidden behind other buildings.
- Loading waits on the main thread (shader compiling, generating buildings, preparing textures), not on the network.
- Two freezes in play: 0.14 s in New York, and 125 to 150 ms in Miami the first time the car passes about 80 km/h,
  when motion blur first switched on (close to a second on the development server). The second one was already in
  the released build; no test drove fast enough to see it.

The measurements also ruled work out: better frustum culling, shadow caching, draw-call batching and parallel
downloads would have bought nothing. What was built from them:

- **No shader is compiled during play.** Loading now runs a dozen dry frames that record every draw, compiles
  each shader program once before the game says it is ready, and keeps effects such as motion blur alive and
  switched off instead of creating them the first time they are needed. Detailed traffic cars and particle effects
  are warmed the same way. Miami's freeze at 80 km/h (125 to 150 ms in the production build) is gone, and the
  `played-frame` check now drives all four cities with the throttle held and fails on any compile in play.
- **Miami's buildings are generated in Web Workers** while the rest of the page loads, instead of on the main
  thread. The slowest city's load went from about 5.4 s to between 4.3 and 5.0 s across the night's runs.
- **Hidden buildings are not drawn, in New York.** A small CPU pass draws the nearest walls' depths into a coarse
  screen grid each frame, and building tiles fully behind them are skipped. New York's frame is 0.4 to 0.5 ms
  cheaper on the GPU with an identical picture in 60 moved and turned views, for about 1.1 ms of main-thread time
  (which the frame has to spare on a desktop). The other cities show why it was measured city by city. In Atlanta
  it saved nothing: open streets and a freeway hide little. In Chicago, driving the camera 40 m on from a bench
  view and turning left under the elevated tracks, it hid a few pixels of a wall that should show; the fixed bench
  views had passed. The cause was not found by morning, so it is off in Chicago and Atlanta. On the phone tier
  it cost 3.8 to 4.7 ms at a four-times CPU slowdown to save 0.1 to 0.2 ms, so it is off there too. Miami's low
  buildings give it nothing to hide behind.
- **Traffic car geometry is built under the loading screen.** The detailed mesh of each traffic car type was
  built the first time a car of that type came near: 21 to 54 ms of script in the middle of play. It was the
  cause of a long frame at a fixed moment in Chicago (6.4 s into the drive) and in Atlanta (0.3 s). Built at
  load, both cities' longest frame fell from 40 to 80 ms to about 20 ms. It costs about half a second of loading
  in New York and Miami (3.9 to 4.0 s became 4.4 to 4.8 s; 4.5 s became 5.0 to 5.3 s), 0.2 to 0.4 s in the two new
  cities, and about 22 MB of memory up front.
- **Dropped after measuring:** merging draws into multi-draw batches (draw calls were not what the frame waits
  on), and a version of the fix above that ran the builds in the load's idle moments (no gain over the plain
  version in three alternating rounds, for a new engine option).

## The second day: the owner drives it

The pull request opened at nine in the morning. Then the owner drove the four cities, and the round's second half
was set by what the owner saw, one sentence at a time.

**"The Atlanta and Chicago map is not very accurate."** An agent audited both baked maps against OpenStreetMap. The
street plans were right. One thing was plainly wrong: a freeway that does not exist ran 2 km across downtown
Atlanta, because the code that joins the Connector's pieces shifted them twice. Smaller losses came with it:
car-park lanes drawn as streets, towers about 20% short where the map gives only a floor count, a guessed lake
shore in Chicago and too small an area. All fixed (attempts 20 to 22); Chicago now runs from the river mouth to
Roosevelt Road with the lake's own outline.

**"Some of the bridges make no sense, some roads are too narrow to drive. There should be some standard
definition."** Every map way tagged "bridge" had been lifted 6 m whether or not anything passed under it, a
one-lane ramp was 3.7 m wide with its barriers inside that, and a service road was 3 m. The answer was a written
standard ([WORLD_STANDARD.md](WORLD_STANDARD.md), with its table in `src/world/standard.js`) and every road in the
four cities rebuilt to it: a ramp is 8.2 m paved, nothing the car can drive on is under 4.5 m, freeways have
shoulders, and a tool fits each road between the buildings once, on the map data.

**"The assets have very low detail. Push to the engine's limit, then keep optimizing it. Make the game smoother."**
The plan went to the owner as a page, and four agents worked at once, each in its own worktree:

- Atlanta's own trees: south-east species with leaf cards and bark rendered in Blender, and a close-up level
  within about 40 m of the car (attempt 23).
- The road surface: the photo texture's repeating crack lifted out, sealed cracks, joints, wear that catches the
  light, gutter pans, rumble strips and markers on the shoulders (attempt 24).
- A freeway kit from Blender, placed by code from the road data: median barrier, guardrail, sign gantries, light
  poles, barrels at the gores. Three draw calls; only pieces near the car cast shadows, after the first version
  cost half a millisecond in the shadow passes (attempt 25).
- Smoothness: a 60 second autopilot drive per city at the owner's display size, with every frame timed, became the
  measurement. It found a 930 MB garbage collection in the middle of Atlanta's drive (the car builders pushed
  numbers into plain arrays) and removed it; the longest frame on that drive fell from 19 to 46 ms to under 19
  (attempt 26).

**"A regular game does 30 or 60 depending on the performance. Mobile is usually 30."** The orchestrator had asked
the owner an engine-tuning question; the owner answered with the rule every player already knows. The engine got a frame-rate
mode: 60, or a steady 30 where the machine cannot hold 60 at its lowest resolution step, and 30 on phones. At
3440 x 1440 Atlanta and Chicago hold 60 and Miami settles at 30.

**"Atlanta's highway is definitely not built right." "Look at your map. You can use Google Maps."** The
orchestrator first answered with a theory and a question. The second message was the correction: look. Drawing
the game's own map data and laying the real roads over it took minutes and showed three faults in the round's own
pipeline, none of them in the source data:

- the bake dropped every piece of road tagged as covered or in a tunnel, so the freeway had holes wherever a
  street deck or a station crosses it (13 pieces of the Connector, 700 m);
- the tool that fits roads between buildings had squeezed a 7-lane stretch of freeway to a single 4.5 m lane,
  because a station stands over it and the tool narrows a road before it raises a building;
- every one-way main street was built as an expressway, with shoulders and no sidewalk.

**"Do the same for all four cities."** The comparison became a script: fetch the real roads for a city's box, walk
each one every 4 m, and report what the baked map leaves out, narrows, or builds as the wrong kind of road. The
same three faults showed in the other cities to different degrees, and all four maps were repaired from it
(attempt 27):

| City | Road cut or left out | Built narrower than its lanes | Street built as an expressway |
|---|---|---|---|
| Atlanta | 1,020 m to 192 m | 364 m to 0 | 1,285 m to 0 |
| Chicago | 1,435 m to 323 m | 596 m to 43 m | none |
| New York | 107 m to 0 | none | none |
| Miami | none | none | 1,357 m to 0 |

Chicago's lower street level (Lower Wacker, Lower Michigan and the streets around them, 3.7 km) is left out on
purpose: the game has one street level.

## The flashing road: found by driving, located by counting

**"The asset is flashing irregularly."** On the third day the owner drove Atlanta on the local copy and sent two
screenshots from North Avenue at Piedmont Avenue. A dark diamond lay on the road ahead of the car, and it changed
shape from one frame to the next, with stair-stepped edges.

The orchestrator did not start in the renderer. It read the map data under the screenshot. North Avenue east of
that junction is not one road in the map: it is two one-way strips, 41 m long, that bow about 5.5 m apart round a
small island and join again. The diamond in the screenshot is that shape. From there the cause is one paragraph:

- OpenStreetMap describes a road as a centre line. The engine turns every line into a strip of paving as wide as
  the standard says, and paves each junction.
- The road builder assumed strips only touch at junctions. Where the map draws two lines closer together than the
  strips are wide, two strips cover the same ground at exactly the same height.
- A graphics card cannot order two surfaces at the same depth. Rounding picks a winner per pixel, and the winner
  changes as the camera moves. That is the flashing.

So it was a fault in the round's own code, not in the assets, the map or the owner's machine: nothing checked that
a piece of ground has one surface. The same gap was behind two flickering junctions on Atlanta's bridges, which
the orchestrator had already seen in agents' pictures and filed as "if time remains". It took the owner's drive to
make it the first job.

**"It happened in multiple areas of the map. Is there a way to quickly diagnose where, and then we fix them all
together? Is it a coding issue?"** The owner's second message turned one bug into a class of bugs, and it was the
right question. Because the fault is pure geometry, a program can count it without anyone driving. A hundred-line
script over the four baked maps, written and run in the same reply, looked for the two map shapes that cause it:

| City | Short splits round an island (the shape the owner hit) | Two roads side by side, closer than they are wide |
|---|---|---|
| Atlanta | 14 | 45 |
| Chicago | 10 | 48 |
| New York | 2 | 3 |
| Miami | 2 | 50 |

The count went to the owner as [one map of the four cities](before-after/road-overlaps-four-cities.jpg) with the place
the owner reported marked on it. It is a list of suspects from centre lines and standard widths, not a list of proven
faults: many of the side-by-side cases are ramps joining a freeway, which the merge code already draws as one
surface.

The fix was set up the same way, as a rule and not as a repair of one junction:

1. a checker that runs on the surfaces the game really draws and lists every overlap in a city;
2. the causes removed by logic, the way the owner had asked for the maps to be designed: a split too short to
   matter becomes one two-way road, and each piece of ground gets one owner;
3. a test built from the checker, so an overlap in any of the four cities fails the suite.

The agent's checker, which reads the road mesh as the game builds it, found far more than the scan had:

| City | Overlapping places before | After |
|---|---|---|
| Atlanta | 2,433 | 0 (first read as 2: the checker's own rounding at a shared edge, since corrected) |
| Chicago | 2,498 | 0 |
| New York | 957 | 0 |
| Miami | 1,225 | 0 |

Most were not the shape the owner hit but car parks laid under streets, driveways lying on the street they leave,
filler streets crossing mapped ones and ramp edges on freeways. North Avenue was fixed first by a new rule in the
standard (1.7, "one surface on each spot of road": a short split round a small island is one two-way road) and was in
the owner's copy 41 minutes after the owner's screenshot. One step then removed every other cause: once all road surfaces are
built, wherever two share the same ground the lower-ranked one is cut away exactly along the other's edge. All four
cities were fixed in the owner's copy 91 minutes after the screenshot (metric attempt 40), with a test that fails on any
overlap. As first merged the cut cost 0.2 to 0.46 s of load time a city and up to two thirds more road triangles; the
same agent then made it about four times cheaper with the same drawn road, merged the same afternoon. The proof is
geometric: nobody had watched the places in motion when it merged. [The flashing road](stories/01-flashing-road.md)
tells it in full, with the pictures.

The checks written along the way (the comparison with the real roads, the overlap count, the scripted drives, the
pictures at fixed poses, the back-to-back bench) are kept as tools in `tools/checks/` and listed, with every other
check, in [CHECKS.md](CHECKS.md); the order to extend a map in is [MAP_GUIDE.md](MAP_GUIDE.md).

## What went wrong

- **The orchestrator deadlocked its own team.** The first GPU lock picked the next job at random, and one job waited
  twelve minutes. The orchestrator replaced it with a ticket queue, then added a rule that made every waiter look
  like it was ahead of every other. Nothing ran for ten minutes. A subagent diagnosed the cause exactly and reported
  it instead of editing shared tooling. Lesson: test shared tooling live before swapping it in.
- **A shell loop deleted the golden images** in the integration worktree in the middle of a measurement (a zsh loop
  that did not split words ran `npm ci` in the wrong place). They were restored from the main checkout and the
  measurement rerun.
- **The first baseline was wrong.** It read a 15 second load from a cold build cache. It was measured again and the
  row carries a note.
- **A base model missed its era.** The first pickup read as a 1980s truck; the detail agent was told to modernise
  the shape before detailing.
- **One agent held up four.** The shared city kit was on the critical path for both new cities, the picker and the
  fleet, and its agent spent an hour chasing a 5% memory difference before the orchestrator told it to park the
  question and ship. The 11.5 MB is still unexplained.
- **The disk nearly ran out.** Fourteen worktrees, swap and Chrome's shader cache took a 228 GB disk to 5.4 GB free.
  New tracks were held back until finished ones were cleaned.
- **Two cities, one list.** Atlanta and Chicago were built at the same time from the same starting commit, and each
  registered itself in the same seven lists. The second merge had nine conflicts. A registration file per city
  would have had none.
- **The orchestrator merged the wrong commit.** An agent reported two commits and the orchestrator merged the one
  named second, which was the earlier one in history. The round got the small particle fix and not the occlusion
  culling the merge message claimed. It showed up one step later, when the new quality flag was missing from the
  merged tree. Lesson: merge by branch tip or check `git log` first, not the order in a report.
- **Two agents fixed the same bug.** The orchestrator asked the load agent to find New York's long first frame and
  mentioned the same hitch to the frame-cost agent. Both traced it to the steam particles and both wrote the same
  fix, an hour apart, in different worktrees. One owner per problem would have saved an hour of agent time.
- **The orchestrator answered a picture with a theory.** When the owner said Atlanta's freeway was not built
  right, the orchestrator explained what it believed was wrong and asked which part the owner meant. The reply was to
  look at the map. Drawing the game's map and laying the real roads over it took minutes and found three faults
  nobody had guessed. Lesson: when the owner says a place looks wrong, compare it with the real place first and
  answer with one marked-up picture.
- **The round's own tools broke the freeway.** The holes and the one-lane squeeze in Atlanta's Connector were not
  in the map source. One came from a bake rule that drops tunnels, the other from the tool written that same day
  to stop roads running through buildings. Both rules were right for the case they were written for, and no test
  said "a freeway stays a freeway". Two do now: no freeway is paved narrower than its lanes, and its main line is
  continuous.
- **The bridge rule was built twice and is on its third form.** First: a deck is raised only where something
  passes under it. Then: where a street cannot climb, the street stays flat and the freeway rides a viaduct over
  it. In Atlanta that put a wall across the freeway, because north of Baker Street the real Connector runs below
  the streets, not above them. The map says which road is the bridge at every crossing; the rule should have
  read that before choosing which road to lift. The third form lowers the freeway where the real one is low. It
  is not finished.
- **An engine question went to the owner.** The orchestrator asked the owner how the adaptive resolution should step.
  The owner answered with what any player knows: 60 or 30 by what the machine holds, 30 on phones. Tuning questions
  belong to the engine's measurements, and the owner's choices are the ones a player would recognise.

## What is finished and what is not

**Finished and merged into the round branch**

- Four cities, each a small settings folder on the shared city kit: New York, Miami, Chicago and Atlanta, with a
  city picker that downloads only the chosen city.
- Eight Blender vehicles at three levels of detail (saloon, coupe, SUV, crew-cab pickup, three vans, a step van), a
  different car set in each city, and 27 invented company liveries on the vans.
- Freeway merges and exits with lanes that open and close; cones, drums and soft barriers the car knocks over; a
  corner map in every city.
- No shader compiled in play, traffic car geometry built at load, Miami's buildings generated in workers, hidden
  buildings not drawn in New York.
- The flashing-window fix, with a moving-camera flicker measurement.
- Test pictures that are the same on every load (the harness no longer lets the clock run while tiles stream in).
- A written world standard for roads, ramps, bridges and buildings, and the roads of all four cities built to it.
- Chicago at its real size, from the river mouth to Roosevelt Road, with the lake's own shore.
- A detail pass where the car is: Atlanta's own trees, a road surface with cracks, joints, wear and rumble
  strips, and a Blender freeway kit (barrier, guardrail, gantries, light poles) placed by code.
- A frame-rate mode (60, or a steady 30 where the machine cannot hold 60; 30 on phones) and a 60 second route
  drive per city that measures smoothness in motion.
- The four baked maps checked against the real roads and repaired: no holes in Atlanta's freeway, no freeway or
  main street narrower than its lanes, expressways only where the real road is one.
- The `metric/` folder and its 27 recorded attempts.

**Partly done**

- **Occlusion culling** runs in New York only. In Chicago it hid a few pixels of a visible wall in one driven view
  and the cause was not found; an unfinished change to the culler is kept on a work-in-progress branch.
- **The hitch check is not steady.**
  Its two fixed-moment hitches are fixed: Chicago and Atlanta read 20 to 25 ms where they read 40 to 80. What
  is left is an occasional single frame of 67 to 90 ms, in about one run in four of the night's last runs, in
  different cities and at different moments (the first frame after the loading screen closes, or a few seconds
  in). Two agents found nothing in the page's own scripts. The test machine is a suspect (its disk was 97% full,
  with heavy swap), which is not verified. The five runs on the final
  tree had none (longest 35 ms). They were taken after a browser tab that had been running script since 29 November
  was closed and some disk space was freed, which fits the machine being the cause and does not prove it. The
  50 ms limit was left where it is, so the check can still fail.
- **The hitch fix costs some loading time and memory**: about half a second in New York and Miami, less in the two
  new cities, and about 22 MB, because the traffic car geometry is now built before play instead of during it.
- **Load time.**
  Miami's buildings moved to workers (ready about 0.9 s sooner). A worker for the vegetation
  atlas is parked on a work-in-progress branch: its picture differs from the main-thread one in about 1% of
  texels, and making them match would change the picture slightly, which is the owner's call. Compressed textures
  for New York were not started.
- **Atlanta's freeway is at street level.** The real Downtown Connector runs below the streets north of Baker
  Street and on its own viaduct further south. In the game it is continuous and full width since the map repair,
  but flat with the streets, and its carriageways are separate ribbons instead of one paved slab. Lowering it
  into a cutting, with the streets crossing on flat decks, is being built on a branch and is not in this one.
  Two earlier bridge rules are on that branch too; neither was good enough for Atlanta to merge.
- **What the map check left out.** Atlanta: 192 m, two side streets that leave the map or end in a service
  tunnel. Chicago: 323 m, mostly ramps down to the lower level, plus the lower street level itself (3.7 km),
  which is left out on purpose because the game has one street level. One Chicago street stays a lane short
  beside a tower that reaches into it.
- **New York sits at the edge of 60 at 3440 x 1440.** In the measuring browser it held 60 at reduced resolution
  in some drives and settled at 30 in others. Either is within the rule; which one a real display gives was
  not seen.
- **Chicago** has weak spots: the bridges are humps, the car can drive off the bank into the river, the strip by
  the lake is flat, the elevated line has no stations, and every texture is generated
  in code.
- **Atlanta** has weak spots: the afternoon is warm but not deep gold, ramp traffic is sparse, and whether the
  car can still clip a pier at the end of the acceleration lane was not rechecked after the map repair.
- **Miami** still has a little palm-frond flicker, and its memory use rose 11.5 MB with the shared kit for a
  reason nobody found.
- **Roads without photo textures** (Miami's phone tier) are still tyre-dark; only Chicago's road colour was fixed.

**Not done this round**

- A trial landmark building. The cities' buildings are still generated from map data in code; the Blender work
  went into the kit along the driving corridor (cars, the freeway kit, leaves and bark), not a modelled city.
- The extras from the earlier Atlanta pull request (street styles, storefronts) were used as reference and not
  ported.

**Not verified**

- Nothing was tried on a real phone. Every picture was reviewed from headless Chrome on one Mac mini (M4); the
  phone tier was measured there with the CPU slowed, not on a phone. The owner drove the four cities on that
  desktop the next morning; the work after that (the detail pass, the frame-rate mode, the repaired maps) was
  checked from pictures and scripted drives and has not been driven by hand.
- The frame-rate mode was measured in a headless browser on a 60 Hz setting. It has not been seen on a real
  100, 120 or 144 Hz display.
- The livery company names are invented and were not checked against trademarks.
