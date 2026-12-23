# Atlanta Drive handoff

**17 December 2026.** Atlanta now loads the full street network on the main route.
See [Metro Atlanta](ATLANTA_METRO.md) for controls, map provenance, routing, traffic,
audio and local build checks. The original handoff below is historical. Its branch
integration tasks and preview flags have been superseded.

## Original handoff

Written 16 December 2026 for the agent that takes over. Work stopped in the middle: **nothing here is merged, accepted
by the owner, released or deployed.** Read this page, then [PILOT.md](PILOT.md) (the region, the bar, the switch, the
fixed views), [AGENTS.md](../AGENTS.md) and [CHECKS.md](CHECKS.md).

## Where things stand

- `main` is the released game. The four-cities round is [PR 44](https://github.com/BrandeisPatrick/web-engine/pull/44)
  (`round/four-cities`, base of everything here): finished, its check green, waiting for the owner to merge. A build of it
  is live at https://brandeispatrick.github.io/web-engine/four-cities/.
- The owner then asked for more detailed cars, roads and landmarks, day and night, and a larger map at a reasonable cost,
  on phones and PCs from one link, and agreed to finish **one small region of Atlanta first**. That is the pilot. A
  section of freeway was added to it the same afternoon.
- The pilot was split into six parts, each on its own branch, all stopped on the owner's word before they were done.

## The branches

`pilot/peachtree` (a draft pull request into `round/four-cities`) holds only the setup: `?pilot`, `?pilot=highway`, the
fixed views, PILOT.md and this page; `npm test` passes on it (100 of 100 suites). The six parts branch from it and are
**not merged into it**. Merge `pilot/peachtree` into a part before working on it: only road and day and night have its
tip, and the truck and tower branches still carry an older setup that breaks two of Atlanta's dev pages
(`samples/dev/landmarks.js` and `wall-kit.js`; fixed in 5c98075f).

| Branch | Part | State |
|---|---|---|
| `pilot/truck` | The pickup the player drives | Built and seen in pictures. Smaller details left; the full tests were not rerun on the tip |
| `pilot/landmark` | The twin tower at street level | Built and seen in pictures. Its phone timing at the entrance is unsettled |
| `pilot/road` | Street and freeway surfaces | Streets done and seen. The freeway surface is half done, with one leak outside the switch |
| `pilot/freeway` | Freeway structures: viaducts, bridges, signs, banks, lights | Coded, **never seen in a picture or timed**; one leak outside the switch |
| `pilot/time` | A day and night setting, in all four cities | Works. Six fixes from a review are not built; two browser checks should fail |
| `lab/baked-light` | Stored bounce light for the region | The bake works; the game reads it. **Its accuracy gate has not passed**, and no frame time is measured |

Pictures of the state on 16 December, in [docs/pilot/](pilot/): `map.jpg` (the region), `peachtree-before.jpg` and
`freeway-before.jpg` (the fixed views before any of this), `truck-before-after.jpg`, `tower-before-after.jpg`,
`street-pieces.jpg`, `freeway-surface-working-pass.jpg` (one working pass, not final), `time-of-day-first-round.jpg`
(before its fixes), `light-today-vs-traced.jpg` and `light-stored-vs-traced.jpg` (references drawn by the tracer, not
the game). Every other picture the builders made was in a temporary folder and is gone: make them again from the
fixed views.

## Starting from a fresh clone

Everything is on GitHub and nothing else is needed. The machine that did this work kept no copy.

- One worktree per branch (`git worktree add ../web-engine-<name> <branch>`), `npm ci` in one and `node_modules`
  linked into the others.
- `bench/.golden/` (the bench's baseline pictures) is a local folder. When `npm run perf` reports "changed (no golden)",
  re-create it as that message says, on the `round/four-cities` commit.
- Nothing of the pilot is recorded in `metric/`; its last entry is attempt 56 of the round. Record a part when it is
  merged and measured, not before.
- No story of the pilot is in `docs/stories/` yet. The light test (why shaded streets look flat) is the one to write.

## What to do next

1. Finish or drop each part on its own branch, from its notes below. Look at the pictures yourself, on both tiers, at the
   city's hour, noon and night, before calling a part done.
2. Merge the finished parts into `pilot/peachtree` one at a time. Expect conflicts in `CHANGELOG.md`,
   `samples/atlanta-drive/dress.js`, `docs/PILOT.md` and `docs/CHECKS.md`; road and freeway both touch the freeway, and
   the stored light must be baked again after either changes the geometry.
3. On the merged branch: `npm test`, `npm run types`, `npm run check`, then frame cost with and without `?pilot` at the
   fixed views on both tiers (`tools/checks/perf-ab.mjs`), and the phone's first download (9.92 of 10 MB in Atlanta
   before the pilot: it must not grow).
4. Make now-and-new pictures from the fixed views and show them to the owner, who then drives `atlanta-drive/?pilot`.
5. Only after the owner accepts the look: turn what worked into rules for the rest of Atlanta, then the other cities,
   then grow the map ([bigmaps/scale.md](bigmaps/scale.md) has the measured limits).

## Part by part

### The pickup truck: `pilot/truck`, ba23e740

Model files and the car loader, so it shows wherever the pickup is driven, with or without `?pilot`.

- **Built, seen in game pictures on both tiers at three hours** (`docs/pilot/truck-before-after.jpg`): a pressed tailgate
  with an invented word, tail lamp units, bumpers in the body colour, a hitch, an exhaust tip, rail caps, a grille over
  mesh. The desktop draws a new fourth level for the car the player drives (`player.glb`; the saloon, crossover and coupe
  have one too since; `PLAYER` in `samples/shared/city-car.js`); a phone never downloads it and draws `hero.glb` as before.
- **Not done:** the interior, the cab's back wall, wheel arches, the under-body, wheels beyond their segment counts, the
  headlamps' insides, a clear coat on the paint.
- **Known faults:** the far level's bumper is one dark solid that ignores the paint colour. Builds differ by a few
  triangles between runs. A build needs `gltfpack`: set `GLTFPACK` if `node_modules` lacks it.
- **Next:** 1. `npm test` and `npm run types:check` on the tip. 2. The far bumper: split its painted and black parts in
  `tools/blender/cars/pickup_detail.py`. 3. More detail only on the player level (`FINE` in `lib/kit.py`): the 0.3 ms this
  part was allowed on the desktop are spent (0.08 were left, the finer wheel measured 0.18). 4. After each change:
  `tools/blender/build_cars.sh all pickup-crew`, `tools/blender/part_cost.py`, `npm run catalog`, then pictures and `--time` with `tools/checks/car-ab.mjs`.
- **Numbers (old files against new):** the chase view costs 12.54 to 12.76 ms on the desktop and 2.97 to 2.98 ms on the
  phone tier. The pickup's files went from 472,080 to 469,516 bytes for a phone and to 820,168 bytes for a desktop.
  Since then the four player levels (118,000 to 175,000 triangles, 0.54 to 0.76 MB each; the finer pickup makes a
  desktop's 997,720 bytes), chase view, desktop, two rounds (every variant, the old files too, at twice the
  time above; why was not looked into): pickup 24.06 to 24.24 ms,
  saloon 24.05 to 24.60, crossover 23.97 to 24.74, coupe 23.81 to 24.48; the draw calls stay at 295.
  Not measured: `npm run perf`, a played drive, the truck in traffic, a phone's whole download.
- **Tests:** the one full `npm test` gave 99 of 100 suites; the failing one (`layers.mjs`) was fixed after it and passes
  alone, and the rerun was stopped. The vehicle, car-visual, catalogue and docs suites pass.

### The twin tower: `pilot/landmark`, 812e5e06

Models only, so it shows with or without `?pilot`: the files it replaces are Atlanta's.

- **Built, seen in game pictures on both tiers at three hours:** an arched west front with a porch, doors and a lit lobby
  room behind them, the wings' first storeys, an east loggia, arcaded crowns, a night glow. The desktop draws the
  `detail` level (22,197 triangles), the phone a near level (4,603). Colliders follow the new walls.
- **Next:** 1. Time the phone's entrance view again: `gpu-run.sh quiet.sh tools/checks/pilot-landmark/ab-foot.sh 3`.
  2. `npm test` and types. 3. Judge the look with the owner (`docs/pilot/tower-before-after.jpg`).
- **Numbers (ms, three page loads, old to new):** desktop foot 12.13 12.10 12.57 to 12.55 12.29 12.42; desktop entrance
  14.10 15.11 14.13 to 14.29 14.25 14.59; phone foot 3.02 3.09 3.08 to 3.05 4.08 3.12; phone entrance 3.81 3.82 3.83 to
  4.03 6.02 3.88, **not settled** (one load was disturbed). The landmark files are 9 KB smaller on the phone and 375 KB
  larger on the desktop. The phone page's total was 9.916 MB on an earlier bake and was not measured on the last one.
- **Known faults:** the doors have no glass pane; the glow lights nothing around it; the name band is blank to the north
  and south; from close below the crowns are hidden; the lanterns stand up to 1 m outside the colliders at 3 m height;
  the `top` entry in `signs.json` was edited by hand and the sign atlas not made again. A rebake needs `gltfpack`: set
  `GLTFPACK=` for `tools/checks/pilot-landmark/bake.py` if `node_modules` lacks it.
- **Tests:** the landmark, cluster, names, signs, assets, catalogue and docs suites pass on 2db89633. The full
  `npm test` and `npm run perf` were never run.

### The road surface: `pilot/road`, c2f85b4e

The largest branch (a new `src/world/RoadPieces.js` and `RoadRelief.js`; the rules are WORLD_STANDARD sections 10 and
10.1).

- **Streets, done and seen** at the city's hour, noon and night on both tiers (`docs/pilot/street-pieces.jpg`): manhole
  and valve covers, kerb inlets, grit and leaves along the kerb, wear and relief on the asphalt.
- **Freeway, work in progress** (`docs/pilot/freeway-surface-working-pass.jpg`, one pass before the last): joints,
  cracked and patched slabs, an oil band, each deck as one pour, raised markers, expansion joints, grates, a ramp as one
  asphalt road. Seen in one desktop picture only: a black band behind each lane dash, thinner shoulder cracks. Never
  seen: the repainted grit.
- **Outside `?pilot`:** in Atlanta, ramps drawn as asphalt, lane lines on a black band and calmer slab tones, so every
  Atlanta freeway view changes, the bench's `merge` and `skyline` included. **In every city:** freeway lane lines 15 cm
  wide and lighter paint wear. That last one is a leak and is the first step below.
- **Next:** 1. In `src/world/RoadMaterial.js` put `dvW` 0.075 and the 0.67 paint-wear mix under `#ifdef ROAD_CONCRETE`.
  2. Pictures of the `fw-*` views with `&pilot --close`, on the phone tier, without the pilot, at noon and at night, and
  `tools/checks/piece-shots.mjs --types=sweep,grit,joint,grate`. 3. The identity check without `?pilot` (never run):
  street views against 5196fa4e with `tools/team/snap.sh` and `pictures.mjs diff`, and one Chicago freeway view.
  4. Timings on both tiers: `tools/checks/view-cost.mjs` at the freeway views and `shops`, `curve`, `park`; `perf-ab.mjs`.
  5. `flicker-move.mjs --page=atlanta-drive --pose=skyline --paths=drive`, pilot on and off. 6. `npm test`, types.
- **Numbers (streets only):** phone tier, lowest ms off and on: `shops` 2.91 and 2.91, `curve` 2.86 and 2.82, `park` 4.37
  and 4.32. Desktop, one disturbed run: 0.07 to 0.31 ms more. Flicker in motion: the same on and off. Nothing was
  measured on the freeway. GPU memory is computed, not measured: about 3.8 MB.
- **Known faults:** seven pieces of the mainline in the box have no shoulder in the map, so no shoulder surface or grate
  (`tools/checks/road-list.mjs` lists them); swept grit covers the edge line there; the ramp's asphalt is very dark; a
  driveway slab at `curve` flickers against the road (older than this branch).
- **Tests:** road-pieces, road-markings, names and docs pass on the tip. The last full `npm test` (100 of 100) was at
  fbfd4e96, before the freeway work; types the same.

### The freeway's structures: `pilot/freeway`, 0db32bf4

**No picture of this work exists and nothing was timed.** What follows is known from the code and Node checks only.

- **Two faults fixed, in every city:** the southbound viaduct lay on the ground with no barrier, because its bridge tag,
  15 m short of Auburn Avenue, was read as a ramp's foot (now a deck with barriers; gate `test/world-bridges.mjs`); and
  marker posts stood in front of guardrails (26 removed in Atlanta; gate `test/verge.mjs`).
- **Coded, behind `?pilot`, never seen:** girders, bents and walled approaches for the viaducts; guide signs and bridge
  names; undergrowth on the banks (desktop); lights in the gaps (334 to 380 in Atlanta).
- **Not started:** paved slopes under the bridges, setting trees back, the right-of-way fence.
- **Differs from PILOT.md:** the Connector crosses John Wesley Dobbs Avenue at grade, not on a deck; and the northbound
  exit's sign reads "Irwin Street", not Fort Street.
- **A leak to fix first:** `placeGantry` in `src/world/Roadside.js` now ignores building footprints beside decks in
  every city, with or without `?pilot`, so sign gantries may move. Put it behind the pilot's option, or check it.
- **Next:** 1. The leak. 2. Pictures of the `fw-*` views on both tiers, at the city's hour and at night (the command is in
  PILOT.md; desktop night failed to load once); look and fix. 3. `tools/checks/pilot-freeway-time.mjs` (never run).
  4. The Dobbs Avenue deck, the sign's name, slopes and fence. 5. List what the two fault fixes change elsewhere.
  6. No new Blender piece was made; the owner's rule for those is a first model, then a separate detailing pass.
- **Tests:** `deck-barriers`, `world-bridges`, `roadside` and `verge` passed in all cities; `types:check` passed before
  fa91d395. The full `npm test` was never run.

### Day and night: `pilot/time`, 3a715182

**Outside `?pilot`: everything, in all four cities.** `?pilot` only starts the clock by itself.

- **Works:** a "Time of day" choice on the start and pause cards, a running clock (a day in 24 minutes), and lamps,
  windows and headlights that follow the hour. First-round pictures: `docs/pilot/time-of-day-first-round.jpg`.
- **A review of those pictures asked for six fixes; none is built:**
  1. Presets set by the sun, not the clock ("Golden hour" in Atlanta is a grey afternoon). **Half done, so two checks in
     `test/browser/shell.mjs` should fail:** it expects the new presets and `samples/shared/city-game.js` (`hourOf`,
     `LATE_DUSK`) does not have them. Design: morning sun 25° up and rising, noon at its highest, golden 4° up, dusk 4°
     under, night 30° under, from the city's own sun model. "City" keeps `city.time`; Miami's is a preset name.
  2. Chicago under the elevated tracks is beige, and brighter at night than at noon. Guess: the kit's lamps shine all
     round (260 cd, 48 m reach); New York uses a downward cone.
  3. Atlanta's leaves burn yellow-green near lamps. The same guess.
  4. New York's facades are nearly black in the morning; guesses: the night colour table is used at all hours, and weak
     ambient. Miami's golden hour is washed white; its sun is 17° up, so point 1 may fix it.
  5. Night on the phone tier: opened at `?t=night` the base took 2.7 to 3.2 ms; this branch, switched from day, 3.8 to
     5.1 ms against a budget of 5. That run was noisy, so whether the cost is new is **not proved**.
  6. Two bench pictures come out different in one load of three on this branch and never on the base: the Atlanta merge
     view (desktop) and the skyline (phone). Cause not found.
- **Next:** 1. Build point 1, run `shell.mjs`. 2. `tools/checks/hour-lab.mjs` with `tools/checks/data/hour-lab-*.json`
  (never run) for points 2 to 4. 3. `tools/checks/hour-cost.mjs atlanta mobile night 2 --q=t=night`, then with
  `--pilot`, on this branch and the base. 4. `tools/checks/capture-repeat.mjs` (never run) for point 6. 5. Make the
  pictures again, with `fw-south-open` and `fw-under` at dusk and night. 6. Update ENGINE.md and CHANGELOG.md.
- **Numbers:** across a sunset with the clock running, the longest frame was 42 ms in Atlanta and 49 ms in Chicago, with
  nothing compiled (91ee6849). Desktop night is under 20 ms. The Atlanta merge view read 15.7 and 16.5 ms in two rounds
  of three against 11.5 on the base: unsettled. Not measured: the clock on the phone tier, Miami's and New York's cost.
- **Tests:** `npm test` (100 of 100 suites) and `shell.mjs` passed on 91ee6849; nothing has been run since.

### Stored light: `lab/baked-light`, 08447b1f

The full note is `docs/LIGHT_VOLUME.md` on that branch. Off unless the link has both `?pilot` and `&light`, because its
gate has not passed.

- **The test that started it (done):** `tools/checks/light-ref.mjs` traces a view's diffuse light and puts it beside the
  game's frame (`docs/pilot/light-today-vs-traced.jpg`). In the open the game is right, within 4 %. In a street its
  indirect light is far too strong: at noon 4.8 times on shaded ground, 5.9 on walls, 8.5 on undersides; at the city's
  hour 5, 10 and 21 times. Sun to shade on the ground is 2.9 to 1 in the game and 10 to 1 traced, and the fill is too
  blue. That is why shaded streets look flat.
- **The fix being built:** light that is traced ahead of time and stored in a volume near the ground, which the game
  reads as it draws. The bake works and its files for the Peachtree box are committed for both tiers (2.2 MB sent; 2.6 MB
  and 0.4 MB on the GPU). The game side is `src/render/LightVolume.js` and MapWorld's `lightVolume` option; it draws on
  the desktop tier.
- **The gate, not passed:** stored light must match traced light. One view was measured, with the first store (shops,
  noon, stored over traced): ground 1.08, walls 0.83, the foot of walls 0.67, trees 0.57. Three fixes since then are
  unmeasured; one frame looked right (`docs/pilot/light-stored-vs-traced.jpg`, drawn by the tracer from the store).
  The store was packed again after that frame with a new rule for decks (9,302 of the desktop's 323,288 points changed);
  that has not been seen in a picture.
- **Next:** 1. Run the gate (the command is under "Not done" in the note), at noon, then the city's hour;
  `tools/checks/light-study/gate.mjs` prints the table. 2. If walls stay dark, store a direction for each point
  (`light-study/walls2.mjs`). 3. Pictures on the phone tier, at night and at the box's edge; `light-ref.mjs --time`;
  `perf-ab.mjs` without the flag. 4. The freeway box, not started: capture, bake, traced references for `fw-under` and
  `fw-south-in`. Bake it again whenever road or freeway geometry changes. 5. `npm test`.
- **Numbers:** a bake of the Peachtree box takes 116 s to capture and 473 s to trace for the desktop, 90 s for the phone.
  The files are noisy and three times the size first estimated. **No frame time has been measured**, nor the phone tier
  in the page, night, the box's edge, or any hour but noon.
- **Known faults:** shaded walls and trees too dark (before the last fixes; after them unknown); faces that look down
  are 29 % off.
- **Tests:** types clean; the docs, names, layers, catalogue, building and map suites pass. The full `npm test` was never
  run.
- **The owner's part:** traced light is darker than the bright look chosen earlier, so the final look is a pick from
  side-by-side pictures, not a measurement.

## Decisions that are the owner's

- The final look of the light. Traced light is darker than the bright, open look the owner chose earlier: show both.
- Which of the three building looks each city gets (`?buildings=stylized`, `clean` or `illustrated`); asked, not answered.
- Merging PR 44, any release, any deploy.
- Playing with friends (browser to browser, by an invite link) was discussed and left out for now.

## Rules the owner has set

- **Phones and PCs from one link**, compared with good phone games. 30 fps is the only target. No AI upscaling, no
  hardware ray tracing.
- A pilot feature is off without `?pilot` until the owner accepts it.
- Show results as side-by-side pictures and choose the engineering yourself; bring the owner looks, not tuning questions.
- The map is designed with logic: the real map is a reference, not a copy to follow at any cost. Google Maps may be looked
  at, nothing copied from it.
- No real brand names, logos or trade dress. Public text says "the owner": no name, e-mail or pronouns.
- Lean code: the smallest change, delete what it replaces, keep useful checks in `tools/checks/` with a line in CHECKS.md.
- `bench/budgets.json` changes only by the owner's decision. Never push unfinished work to `main`. No attribution lines in
  commits or pull requests. Leave PR 43 alone, it is kept as a reference.

## Working on one machine

The numbers here come from a Mac mini M4 with 16 GB. Two test suites at once put it 6 GB into swap, so the scripts in
`tools/team/` queue the heavy work (CHECKS.md, "Working as a team on one machine"). Set `TEAM_DIR` to one shared folder,
run timings through `gpu-run.sh quiet.sh`, pictures through `gpu-share.sh` and `npm test` as
`tools/team/cpu-run.sh timeout 900 npm test`. Six agents sharing one GPU waited up to 15 minutes for each picture; two or
three would have been faster.

**No real phone has ever been measured.** Every phone number is the phone tier on that Mac. A screenshot of
`atlanta-drive/?perfreport=1` from a real phone would settle it.
