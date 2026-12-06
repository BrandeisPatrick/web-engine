# How the four-cities round was built

This round (branch `round/four-cities`) was built in one night, 5 to 6 December 2026, by one person and a team of AI
agents. This page says how the team was organised, what each agent did, how a number decided what stayed, and what
went wrong. Every figure comes from the session's own records: the agents' transcripts, `metric/attempts.jsonl` and
`bench/LOG.md`.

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
| Engineers and base modellers | Claude Opus 5.5 | 24 agents | Engine features, city pages, tests, measurement, and the first model of every car |
| Detail modellers | Claude Fable 5.2 | 6 agents | Took each base car to a finished model: panel lines, lamps, glass, wheels, materials |
| Page and test plumbing | Claude Sonnet 5.5 | 1 agent | The city picker: a landing page, a small tool and a test |

In total 31 agents made about 5,800 tool calls and wrote about 4.4 million tokens of output over
ten and a half hours of wall-clock time. Up to ten ran at once on one Mac mini.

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
model that did the work. The full table is [`metric/README.md`](../metric/README.md); the short form:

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
- The `metric/` folder and its 21 recorded attempts.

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
- **Chicago and Atlanta are not accurate enough**, the owner found when he drove them. An audit against
  OpenStreetMap the same morning found the street plans right, one outright bug (a freeway that does not exist,
  drawn 2 km across downtown Atlanta; fixed, attempt 20) and several losses, now fixed: car-park lanes drawn as
  streets, a corner map that drew every one-way carriageway at full width and left out the elevated line
  (attempt 21), towers about 20% short where the map gives only a floor count, and Chicago's guessed lake shore
  and small real area (Chicago is rebaked to the lakefront, Grand Avenue and Roosevelt Road, with the shore from
  the lake's own outline; it costs 0.7 MB more download and about 80 MB more memory).
- **Atlanta's bridges make no sense and some roads are too narrow to drive**, he found next, and asked for a
  standard definition of roads, highways and buildings. The causes: every map way tagged "bridge" was lifted
  6 m whether or not anything passed under it, on ground the game draws flat; a one-lane ramp was 3.7 m wide
  with its barriers inside that; a service road was 3 m. The standard is written
  ([docs/WORLD_STANDARD.md](WORLD_STANDARD.md)) and the roads follow it in all four cities: a ramp is 8.2 m
  paved, nothing the car can drive on is under 4.5 m, freeways have shoulders, and roads are fitted between
  the buildings once on the map data. The bridge rule and real ground heights for Atlanta are in progress and
  not in this branch yet.
- **Chicago** has weak spots: the bridges are humps, the car can drive off the bank into the river, the strip by
  the lake is flat, the elevated line has no stations, and every texture is generated
  in code.
- **Atlanta** has weak spots: the afternoon is warm but not deep gold, the Connector sits at street level where it
  should pass under two streets, ramp traffic is sparse, and the car can clip a pier at the end of the
  acceleration lane.
- **Miami** still has a little palm-frond flicker, and its memory use rose 11.5 MB with the shared kit for a
  reason nobody found.
- **Roads without photo textures** (Miami's phone tier) are still tyre-dark; only Chicago's road colour was fixed.

**Not done this round**

- Blender street furniture and a trial landmark building. The cities' buildings are still generated from map
  data in code; the plan is a small Blender kit placed by code along the driving corridor, not a modelled city.
- The extras from the earlier Atlanta pull request (street styles, storefronts) were used as reference and not
  ported.

**Not verified**

- Nothing was tried on a real phone. Every picture was reviewed from headless Chrome on one Mac mini (M4); the
  phone tier was measured there with the CPU slowed, not on a phone. The owner drove the four cities on that
  desktop the next morning.
- The livery company names are invented and were not checked against trademarks.
