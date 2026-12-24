# AGENTS.md: building a game with `@vibe/engine`

`@vibe/engine` is a browser game engine on three.js and WebGL2, written as plain ES modules with JSDoc types. It
gives you a fixed-step loop, physics (a query world, vehicle and character controllers, rigid bodies, cloth),
rendering (sky, shadows, post-processing, clustered lights, GPU particles), animation, input, camera rigs, synth
audio and DOM HUD widgets. You write the game; the engine has no scene editor and no game rules.

## Start a game: copy a starter

| Starter | What it is |
|---|---|
| `samples/starter-walk/` | Third-person walker: animated GLB, controller, camera rig with a landing dip, input, a park corner at dusk (`parkCorner`: path, bench, fence, boulders, trees; `groundCover` grass patches), a lamp, HUD readout, game shell (start card, pause, saved settings), footsteps, a dusk bed and a lamp hum |
| `samples/starter-drive/` | HD hatchback (`createCarVisual`) on `VehicleController(visual.spec)`, steering assist, skid marks and smoke, chase camera with road feel, a country road (`countryRoad`: lay-by, lane lines, verges, fences, poles, trees) with textured asphalt, static posts, car sounds, game shell, speed readout |

In this repository: copy the folder to `samples/<name>/`, run `npm run dev` and open `http://localhost:5190/<name>/`.
No registration is needed (`vite.config.js` finds every `samples/<name>/index.html`); a starter or tool gets a link on
`samples/index.html`, a city a line in `samples/shared/cities.js` (the landing page's picker; `node tools/city-cards.mjs` writes its
picture and download size; while `FOCUS` there names a city, the landing page opens it instead of the picker). Each starter is one `main.js` of under 200 lines; every block says what a game would change.
[docs/HOWTO.md](docs/HOWTO.md) has the same code one task at a time.

## Commands

Two test levels: run **`npm run check` for every change** (about 1.5 minutes on an M4) and **`npm run check:full`
before `npm run deploy` or a release** (about 9 minutes). Both need Chrome and the GPU. Each runs its steps in order (listed in
`test/check.mjs`), stops at the first failing step and ends with a table of step, result and seconds.

| Command | What it does |
|---|---|
| `npm ci` | Install (Node 20.19 or newer) |
| `npm run dev` | Dev server at http://localhost:5190 (port is strict: stop it when done) |
| `npm run check` | The quick level: `npm test`, `npm run types:check`, `npm run build`, then in headless Chrome `check-page` on both starters, `nyc-drive`, `city-picker`, `sound-check`, `shell`, `howto` and `texture-compress` |
| `npm run check:full` | The quick level, then `npm run smoke`, `feature-matrix`, `played-frame`, `phone-start`, `drive-feel`, `car-camera`, `flicker` and `npm run perf` (exit code 2: perf's noise, run it again) |
| `npm test` | Every Node suite in `test/all.mjs`, no browser (includes the docs and recipe checks); in parallel, one process per CPU but one and only as many as the memory holds (`npm test -- --jobs=1` runs them one at a time) |
| `npm run types && npm run types:check` | Emit `types/` from the JSDoc, then compile a strict TypeScript consumer |
| `npm run build` | Build every page into `dist/` |
| `npm run smoke` | Every demo and starter on both quality tiers in headless Chrome (needs Chrome and a GPU) |
| `node test/browser/check-page.mjs <name>` | Load one page headlessly (`?autostart=1`), hold W for 2 s, fail on any console or page error |
| `node test/browser/traffic-shots.mjs <page> --shots=f.json --out=dir/prefix [--vehicles=dir] [--run=s]` | In-game pictures with the traffic near, from the chase camera's place behind traffic cars (five places, three views; `capture.mjs` has no traffic). The poses are written on the first run and reused, so a change to the cars is judged on the same shots; `--vehicles` serves the model cars' files from another folder (another commit's) for a before picture without touching the working tree; `--run` lets the traffic run that many seconds at the first shot first (a place away from the bench poses, given in the bake frame with `"bake": true`) |
| `node test/browser/nyc-drive.mjs` | Night NYC is a driving game: it loads clean, holding W drives the car down 7th Avenue, another car can be picked, each car's engine is heard (one voice, louder under throttle) |
| `node test/browser/sound-check.mjs --wav=mix.wav` | Render the sound kit's ten-second self-test scene in headless Chrome, print its measurements and save the mix |
| `node test/browser/feature-matrix.mjs [--only=text]` | Every rendering option drawn on the GPU on nyc-night (one page load per shadow cascade count, 1 to 4): each PostFX pass and option on and off, the anti-aliasing modes with and without the G-buffer, shadow kernels x cascades, clustered lights, both tiers' defaults, a moving camera and car, resizes and an adaptive step. Per row: no console or GL error, a sane picture, two captures agree, and the picture changes against its reference by a plausible amount (an unchanged picture is a dead option); known engine bugs are listed at the top of the script |
| `node test/browser/flicker.mjs [--out=dir]` | Flicker of nyc-night's bench views standing still (TAA jittering as in play) at render scale 1, 0.87 and 0.75, each held to a budget; `--out` saves heat maps of where it flickers |
| `node test/browser/flicker-move.mjs [--page=nyc-night] [--paths=still,drive,turn,far] [--query=nobuildingkit] [--pose=name] [--out=dir]` | Investigation, no budget: flicker with the camera moving, against a converged TAA reference of the same path at the same world time; whole frame and lit-window pixels, heat maps with `--out`; `--query` adds to the page's URL for an A/B; `--pose` starts the paths from another bench pose (Atlanta's `skyline`: the drive on the freeway) |
| `node test/browser/played-frame.mjs [name]` | The played frame of nyc-night and miami-drive, both driven with W held (Miami past 22 m/s, where its motion blur comes on): the production build at 1920x1080, vsync off, median frame interval and the longest frame against `bench/budgets.json` "played" (the p95 is printed, not judged), no `getParameter` round trip for the unpack pixel-store state (the stall `npm run perf` cannot see), and no shader compile or program link from ready to the end of the window (a stutter `engine.warmUp()` should prevent; the new programs are named); reports the longest frame (and when), the frames over 50 ms and the top speed |
| `node test/browser/played-frame.mjs --route [name] [--trace] [--quality=mobile] [--size=WxH] [--scale=s] [--novsync] [--shots=dir] [--fps=30|0] [--probe] [--out=f.json]` | Investigation, no budget: smoothness in motion (`--size=3440x1440` is the owner's display; `--scale` pins the render scale, `--novsync` shows GPU cost as frame time, `--shots` saves pictures, `--fps=30` drives the standard cap and reports its late and even ticks and simulated seconds per second). An autopilot drives each city for 60 s along its streets (turns, up to 24 m/s, across tiles) with vsync on; per city the median, p95, p99 and longest frame, frames over 25 and 33 ms per minute, the frames over 50 ms (hitches) and the share over 41.7 ms (a tick of the 30 cap missed), the main-thread tick (p99) split by system and part (physics, streaming, traffic, vegetation, culling, lights, render submit, occlusion), draw calls, heap and GC, and the ten worst frames with what ran in them; `--trace` adds V8 CPU samples per worst frame and what the load and the drive allocated; `--probe` (here or with `--highway`) adds what each frame sends the GPU: KB uploaded, new textures and buffers, the batches' draw lists and sub-draws, shadow draws, first program-target draws (docs/CHECKS.md) |
| `node test/browser/played-frame.mjs --highway [name] [--quality=mobile] [--shots=dir] [--dist=dir] [--out=f.json]` | The highway drive (judged): Atlanta's Connector at up to 30 m/s, both ways, the car changing lanes past slower traffic. The phone tier as played (1280x720, vsync, the 30 cap) fails on a frame over 50 ms, over 1 % of the cap's ticks missed, or triangles or heap past the phone view's budgets; the desktop (1920x1080, vsync and cap off) on a median over 20 ms, a frame over 50 ms or the heap past its budget. Per leg it also reports what streamed in and how far ahead, how far up the road the farthest building and car in view stand, where props and the freeway kit came into view, draw calls and the download; `--shots` saves the same places every run, `--dist` serves a saved build (the before run). docs/CHECKS.md "The highway drive" |
| `node test/browser/phone-start.mjs [name]` | Start-up and lost-context paths of every demo and starter (loading screen until a frame is drawn, no long frame after it, the Reload notice, a lighter reload), and the crash fallback (a boot marker left by a run that died: a lighter load, the marker cleared by a healthy run; `--crash` runs only that) |

**The start-up.** The first frames compile every shader and upload every texture, seconds on a phone, so they are
drawn and finished under the loading screen (`engine.warmUp()`: dt 0, nothing moves). Without it a phone shows a
black canvas under the HUD until the first frame is done. With a `GameShell` (the starters) end `boot()` with
`await shell.ready()` and do not call `engine.start()` yourself: it warms up under the shell's loading bar, starts the
loop, then shows the start card over a drawn frame. Without a shell, end `boot()` with
`loading.setLabel('Compiling shaders…'); await engine.warmUp(); engine.start(); loading.hide();` (a `LoadingScreen`
from ui, created first). docs/HOWTO.md "Start without a stall". If the device later drops the WebGL context, the
engine stops, shows a message with a Reload button (over the shell's cards) and the next `resolveQuality()` in that
tab comes up lighter; do not try to restore the context. A phone tab the OS kills for memory sends no event: a boot
marker (core/Quality.js, set by `resolveQuality()`, cleared after 15 s of frames) makes the next load lighter too.

**The page contract.** The browser scripts wait for `window.__sample.ready`; a page without it fails after the timeout.
End `boot()` with `window.__sample = createBenchHarness(engine, { name: '<name>' }).setReady();` (core), as the
starters do. The harness is `test/browser/playwright.config.mjs` (`startVite`, `launchChrome`, `loadSample`,
`watchErrors`); it starts and stops its own dev server. Fields added with `Object.assign` are copied once, by value:
expose state that changes through a function (`{ game: () => ({ mode, score }) }`).

## Conventions that cause silent mistakes

- **Units and axes.** Metres, seconds, radians, Y up. Heading / yaw 0 faces **-Z**; positive turns left, as
  `Object3D.rotation.y`. Cars, rigs and the character's `facing` all use it.
- **Models face +Z.** The GLBs in `samples/public/` face +Z: rotate the model by `Math.PI` inside a parent group. The
  engine's own procedural vehicles and furniture already face -Z (no flip; origin and size per asset in docs/ASSETS.md).
- **Fixed step.** `fixedUpdate(dt)` runs at 120 Hz (`fixedHz`), `update(dt, alpha)` once per frame. Simulate in
  `fixedUpdate`; draw simulated bodies with `PoseInterpolator` (core): `save()` before the step, `apply(obj, alpha)`
  in `update`, `snap()` after a teleport. Without it motion judders.
- **The standard is a steady 30.** Both tiers set `engine.frameRate: 30` (a cap; the player does not choose), and the
  desktop budgets are 20 ms of the 33 ms frame. Headless scripts run uncapped (`navigator.webdriver`), so they measure
  what a frame costs; pass `?fps=30` to run the cap (`played-frame --route --fps=30`).
- **Quality tiers are data.** `resolveQuality().settings` has groups (`engine`, `shadows`, `postfx`, `passes`,
  `lights`, `world`, `textures`, `effects`). Nothing applies them for you: spread `engine` into `Engine`, `shadows`
  into `Atmosphere`, `postfx` into `PostFX`, and set `postfx.aoPass.enabled` / `postfx.bloomPass.enabled` from
  `passes` yourself. Add your own groups freely. The city demos raise the desktop tier with the kit's detail block
  (`CITY_DESKTOP` in `samples/shared/city-game.js`: MapWorld `reach`, the buildings' near level, shadows, AO);
  `?set=group.key:value,...` changes any tier setting of a city for an A/B. `?quality=mobile` draws the phone tier over the whole map; `?phone` also loads only the area an Android phone loads (a city with `map.area`, and Atlanta). `?buildings=stylized|clean|illustrated`
  draws a city's buildings in another look (a trial: `samples/shared/building-looks.js`, shader and colour only).
- **Cached shadows need moving casters tagged.** With `shadows: { cache: true }` (`Atmosphere`; the city kit's
  desktop tier turns it on, `?set=shadows.cache:false` turns it off) the near shadow map draws its static casters only
  when they change. A mesh of yours that moves, animates or fades must be tagged `movingCaster(mesh)` (render), or its
  shadow stays where it was until the next refresh. The engine's cars, traffic, loose props and trees already are
  (ENGINE.md "Cached shadow map").
- **Everything in PostFX is off by default**, and PostFX keeps its first size unless you set
  `engine.onResize = (w, h, pr) => postfx.setSize(w, h, pr)`. Automatic resolution lowers TAA's internal scale
  (`renderScale`, the desktop tier's `engine.renderScales`) before the pixel ratio only with
  `engine.onRenderScale = (s) => postfx.set('renderScale', s)`; without it, only the pixel ratio steps.
- **Asset URLs** go through `import.meta.env.BASE_URL`, so a page works under a sub-path.

## API by task

| I want to... | Import (from `@vibe/engine/...`) | The call | Working example |
|---|---|---|---|
| Run a loop | `Engine` (core) | `new Engine({ container, physics })`, `engine.addSystem({ fixedUpdate, update, lateUpdate })`, `await engine.warmUp()`, `engine.start()` | starters |
| Sky, sun, shadows | `Atmosphere` (render) | `new Atmosphere({ scene, renderer, camera, timeOfDay: 'dusk', shadows })`; per frame `atmosphere.update(camera.position, dt)` | starters |
| Post-processing | `PostFX` (render) | `new PostFX(renderer, scene, camera, { atmosphere, width, height, pixelRatio, ...S.postfx })`; `engine.renderFn = (sc, cam, dt) => postfx.render(dt)` | HOWTO "Engine and quality tiers" |
| Walk a character | `CharacterController` (physics), `CharacterInput` (input), `ThirdPersonRig` (camera) | `cc.step(dt, moveX, moveZ, jump, sprint, physics)` | `samples/starter-walk/main.js` |
| Load a GLB, play clips | `Assets` (core), `registerRenderLoaders` (render), `AnimationController` (anim) | `assets.get(key).instantiate()`; states name clips by exact string | `samples/starter-walk/main.js` |
| Drive a car | `VehicleController` (physics), `createCarVisual` (world), `VehicleInput` (input), `ChaseRig` (camera) | `const visual = createCarVisual('hatchback'); car = new VehicleController(visual.spec); car.step(dt, { throttle, brake, steer, handbrake }, physics); visual.update(dt, car, { darkness })` | `samples/starter-drive/main.js` |
| Keyboard steering that holds the grip limit and catches slides | `VehicleInput`, `SteeringAssist` (input) | `new VehicleInput(el, { assist: true })`; per frame `input.update(dt, car)`; `input.assist.enabled` toggles it | `samples/starter-drive/main.js` |
| Skid marks and tyre smoke | `TyreFx` (render) | `new TyreFx({ scene, atmosphere })`; per frame `tyres.update(dt, car, body)`; `tyres.clear()` on reset | `samples/starter-drive/main.js` |
| A car modelled in Blender, as the player's car or in traffic | `loadVehicleModel` (world) | `await loadVehicleModel('saloon', { base: import.meta.env.BASE_URL + 'vehicles/' })`, then `createCarVisual('saloon')` and a traffic `mix: { saloon: 0.2 }`; a new car: `tools/blender/export_game.py`, one line in `tools/asset-registry.mjs` and, for the city demos, one entry in `samples/shared/fleet.js` (its traffic share and player-car def) and its type in the sets of the cities that carry it (`CITY_FLEETS`; `cityFleet(name)`); a car with a finer level for the driven car (`player.glb`, the pickup): `loadVehicleModel(type, { base, player: true })`, drawn by `createCarVisual` only (the city kit loads it on the desktop tier for the car being driven) | `samples/shared/fleet.js` |
| Vans in a company's colours (liveries) | `loadVehicleModel`, `LIVERIES`, `setLiveryAtlasWidth` (world) | load `van-cargo-high`, `van-cargo-low`, `van-shuttle`, `step-van` like any Blender car; traffic `mix: { 'van-cargo-high': 0.04 }` gives each van a livery; `createCarVisual('van-cargo-low', { livery: 'petal-stem' })`; phones: `setLiveryAtlasWidth(1024)` before | `samples/shared/fleet.js`, `samples/dev/vehicles.js` (`?lineup=1`) |
| A car body with wheels and lamps | `createCarVisual` (world) | `createCarVisual(type, { color })` -> `{ root, spec, update(dt, car, { darkness }) }` | `samples/starter-drive/main.js` |
| A camera that reacts | `ChaseRig`, `ThirdPersonRig` (camera) | `new ChaseRig(cam, el, { feel: 'road' })` + `state.accel = car.localAccel`; `rig.addTrauma(x)` on a hit; `ThirdPersonRig({ landingDip: 1 })` + `rig.land(speed)` | starters |
| Drive and walk on one page | `VehicleInput`, `CharacterInput` (input), `ChaseRig`, `ThirdPersonRig` (camera) | `input.enabled = false`, `rig.activate()`: HOWTO "Get in and out of a vehicle" | `test/howto/recipes.js` |
| Headlights | `THREE.SpotLight`, or `ClusteredLights` (render) | `cl.setSpot(...)` per frame: HOWTO "Headlights" | `test/howto/recipes.js` |
| Smooth motion | `PoseInterpolator` (core) | `save()` / `apply(obj, alpha)` / `snap()` | HOWTO "Smooth rendering" |
| A few lamps | `NearestLights` (render) | `setPositions([[x, y, z], ...])`; per frame `update(dt, { position }, intensity)` | `samples/starter-walk/main.js` |
| Many lamps | `ClusteredLights`, `installClusteredChunks`, `syncClustered` (render) | five calls: HOWTO "Clustered lights" | `test/howto/recipes.js` |
| Texture a mesh | `loadTextureSet`, `loadTextureManifest` (render) | `loadTextureSet(id, { renderer, base, manifest })` -> `{ map, normalMap, roughnessMap, size }` | `samples/starter-walk/main.js` |
| HUD text | `UILayer`, `Panel`, `Readout` (ui) | `panel.add(new Readout({ label, unit })).set(value)` | starters |
| Heavy load work in a Web Worker that the first frame still waits for | `loadJob` (core) | `loadJob(promiseOfWorkerResult.then(addMeshes))`; `engine.warmUp()` (and `shell.ready()`) waits for every registered job | `samples/miami-drive/buildings.js` |
| Loading, start screen, pause, saved settings | `GameShell` (ui) | `new GameShell({ title, controls, quality, storageKey })`, `shell.use({ engine, audio, inputs })`, `await shell.ready()` | starters |
| A game played on a phone held sideways (turn notice, fullscreen on Android, cards that fit, controls clear of the notch, a sound notice) | `GameShell` (ui), `VehicleInput` (input) | `new GameShell({ landscape: true, soundNote: 'This game has sound' })`; `new VehicleInput(el, { touchOptions: { safeArea: true } })`; the page's viewport meta needs `viewport-fit=cover` | `samples/shared/city-game.js` |
| A sound | `AudioBus`, `SoundBank` (audio) | `new AudioBus({ master: 'safe' })` started by `GameShell`'s start click (or `bus.unlockOnGesture()`); `new SoundBank(bus, { listener: camera }).play('impact.wood', { at })`; hear and check them on `samples/sound-check/` | `samples/starter-walk/main.js` |
| Footsteps, ambience | `Footsteps`, `SoundBank` (audio) | `steps.update(dt, { speed, grounded, landed, landingSpeed })`; `sfx.loop('amb.dusk', { gain: 0.14 })` | `samples/starter-walk/main.js` |
| Car sounds | `EngineAudio`, `SoundBank` (audio), `Gearbox` (physics) | `motor = new EngineAudio({ bus, cylinders: 4 })`; per frame `motor.update(dt, gearbox.update(dt, car, throttle))` and `controls.throttle = throttle * (1 - gearbox.cut)`; loops `road.roar`, `wind.rush`, `tyre.squeal` with `setGain`. `VehicleAudio` is the electric car with thrusters | `samples/starter-drive/main.js` |
| Particles | `GpuParticleSystem` (render) | `dust.emit(params)`; per frame `dust.update(dt, camera)` | `test/howto/recipes.js` |
| Walls and crates | `PhysicsWorld`, `DynamicsWorld`, `attachToPhysicsWorld`, `boxShape` (physics) | `physics.addStaticBox({ center, size })`; `dyn.addBody({ shape, position, mass })` | `test/howto/recipes.js` |
| Cones, drums and barriers the car knocks over; road works | `LooseProps`, `roadworks` (world) | `loose = new LooseProps({ scene, physics, spots: roadworks({ x, z, heading, width: 2.4 }) })`; fixed step after the car: `hit = loose.couple(car); loose.step(dt)`; per frame `loose.render(alpha)`; `hit` (m/s) and `loose.hitPosition` for a knock and a rumble | `samples/shared/city-game.js` |
| A city on its real hills | `MapWorld` (world) | `node tools/city-terrain.mjs --city <city>`, then in the city's `world` settings `terrain: { paged: true }, terrainUrl: BASE + '<city>/map/terrain.bin.gz'`; `?noterrain` in Atlanta and New York; check it: the road suites with `--terrain=<file>` | `samples/nyc-night/main.js` |
| Hills, a small track | `PhysicsWorld` (physics) | `new PhysicsWorld({ heightfield: (x, z) => y })`, `setSurfaceProvider(fn)` | `test/howto/recipes.js` |
| Desktop / phone tiers | `resolveQuality` (core), `GameShell` / `QualityMenu` (ui) | `const S = resolveQuality().settings`; `new GameShell({ quality })` puts the tiers in the pause card (or `new QualityMenu({ quality })` without a shell) | starters |
| Weathered walls and props | `applyPatches`, `weathering` (render) | `applyPatches(mat, [weathering({ grime: 0.4, streaks: 0.35 })])`; props: `weathering({ ground: 'origin' })` | HOWTO "Weathered walls and props", `samples/starter-drive/main.js` |
| Sand, lawn blades, bark and grain within a few metres | `MapWorld` option `micro`; `createMicroDetail`, `microDetail` (render) | `new MapWorld({ ..., micro: true })`; a material of its own: `applyPatches(mat, [microDetail(createMicroDetail(renderer), { layer: 'grain' })])` | ENGINE.md "Micro detail near the camera", `samples/shared/city-game.js` |
| Lit clouds and a key light after sunset | `Atmosphere` (render) | `new Atmosphere({ ..., cloudStyle: 'lit', lowSunEnv: true, twilightKey: true })` | `samples/miami-drive/world.js` |
| Leaves lit like leaves (wrap, light through, rim) | `applyFoliageLightingTo`, `buildTreeMeshes` (world) | `applyFoliageLightingTo(group, true)` or `buildTreeMeshes(p, { foliageLight: true })` | `samples/nyc-night/dress.js` |
| Southern trees with baked twig cards and a detailed level near the car | `MapWorld` / `buildTreeMeshes` (world) | MapWorld `vegetation: { species: 'southeast', leaves: image, hero: true }` (the cards: `tools/blender/vegetation/leaf_cards.py`) | `samples/atlanta-drive/dress.js` |
| A city's own near trees (Miami's palms and oaks, the northern streets' planes and locusts), hedges, flower beds, pit plants, and grass blades on the lawns | `MapWorld` (world), `plantSheet` (`samples/shared/plant-sheet.js`) | `vegetation: { ...await plantSheet(game, 'subtropical', BASE + 'miami/plants/sheet.webp') }` (or `'north'`; desktop, null on phones; `?noplants`), `ground: { blades: true }` (`?noblades`); a new set: `SETS` in Vegetation.js, its trees in VegModels.js, its picture from `tools/blender/vegetation/plant_sheet.py`; look at it on `/dev/plants.html?set=north` | `samples/miami-drive/world.js`, `samples/nyc-night/main.js` |
| Facade windows with dim rooms, shades and panes that differ | `createFacadeMaterials`, `enableFacadeDetail` (world) | `enableFacadeDetail(createFacadeMaterials(...), { dimRooms: 0.22 })` | `samples/nyc-night/facades.js` |
| AO only on the ambient, a lifted black, TAA sharpen | `PostFX` (render) | `new PostFX(..., { look: { aoLit: 0.8, aoTint: [0, 0.03, 0.07], lift: [0.002, 0.003, 0.004] }, taa: { sharpen: 0.25 } })` | `samples/nyc-night/look.js` |
| AO that does not flicker with TAA's jitter (applied before the resolve) | `PostFX` (render) | `new PostFX(..., { taa: { ao: true } })` | `samples/shared/city-game.js` (`CITY_DESKTOP`) |
| Lamp light in round pools on the ground, the pole left dark | `NearestLights` (render) | `new NearestLights({ mode: 'clustered', clustered, spot: { cosInner: 0.82, cosOuter: 0.12, near: 5 } })`; `near` (m) shields the first metres below the head; a spot's decay must stay below 8 for it (`ClusteredLights.setSpot(..., near)`) | `samples/nyc-night/dress.js` |
| A small place to start in: a road or a park corner | `countryRoad`, `parkCorner`, `groundCover` (world) | `const place = countryRoad({ physics }); scene.add(place.group)`; per frame `place.update(dt, camera.position, darkness)`; `applyPatches(ground.material, [groundCover({ paths: place.paths })])` | starters |
| See a demo's earlier low-key grade | the demos' own flag | open `nyc-night/` or `miami-drive/` with `?look=low` (the default is the brighter two-temperature open look, the one the smoke look gate checks) | `samples/shared/city-game.js` (`lookName`) |
| Concrete freeways, or a phone's cheaper road surface | `MapWorld` (world) | `new MapWorld({ ..., roads: { freeway: 'concrete', detail: false } })`; in a city, `world: () => ({ roads: { freeway: 'concrete' } })` (the kit sets `detail` from the tier) | `samples/atlanta-drive/dress.js` |
| Road markings from the map (turn arrows, stop bars, yield lines) in a city's style (ladder crosswalks, red bus lanes, "don't block the box") | `MapWorld` (world) | `new MapWorld({ ..., roads: { markings: 'nyc' } })` (`MARKING_STYLES`: `default`, `atlanta`, `nyc`); in a city, `roads` in the look | `samples/nyc-night/main.js`, `samples/atlanta-drive/dress.js` |
| Freeway on-ramps and exits that merge (acceleration lane, taper, chevron gore), lanes that open and close along a road | `MapWorld` / `RoadNetwork` (world) | automatic for a `*_link` road meeting a oneway `motorway` / `trunk` in `city.json`; lengths in `RoadMerges.js`; view one with `/dev/road-merges.html` | `test/fixtures/road-merges.json` |
| Freeway barriers, guardrail, sign gantries, lights and gore barrels along a city's freeways | `loadRoadsideKit`, `MapWorld` (world) | `new MapWorld({ ..., roadside: { kit: await loadRoadsideKit(BASE + 'roadside/'), near: desktop, thin: !desktop } })`; the gore barrels: `world.roadside.spots` into `LooseProps` with `world.roadside.looseTypes`; `?noroadside` leaves it out of a city demo | `samples/shared/city-game.js` |
| Grass or concrete by context on every bit of ground beside a road (never the bare base), kerbed islands behind the exits' gores, rails, chevron boards and delineators guiding every ramp | `MapWorld` (world) | `new MapWorld({ ..., verge: true })` (with `roadside`: the exits' guidance too); in a city, `world: () => ({ verge: true })`, `?noverge` leaves it out; check any map: `vergeCheck(path)` in `tools/verge-check.mjs` | `samples/atlanta-drive/dress.js` |
| A street surface with depth (lips at patches, cracks and potholes near the camera, manhole covers and kerb inlets as geometry, leaves and grit in the gutter, chipped kerbs; on a concrete freeway joints, cracked and patched slabs, raised markers, a deck's expansion joints, shoulder grates, swept grit), nothing downloaded | `MapWorld` (world) | `new MapWorld({ ..., roads: { relief: true }, ground: { worn: true, litter: true } })` (both tiers; `world.pieces.counts`); on in all four city demos (`?norelief`, `?noworn`, `?nolitter` leave a part out for an A/B) | `samples/atlanta-drive/dress.js`, ENGINE.md "The street surface as a shape" |
| Sidewalks with concrete flags, granite kerbs and a brick band, tree pits, fresh lawns, car parks with bays, wheel stops and accessible bays | `MapWorld` (world) | `new MapWorld({ ..., ground: { walk: 'atlanta', lawn: true, lots: true } })` (`walk`: a `WALK_STYLES` name or a city's own style as an object, as `samples/chicago-drive/dress.js`; desktop tier only; `world.lots` lists each car park's bays for furniture); in a city, `ground` in the look (`?noground` leaves it out) | `samples/atlanta-drive/dress.js`, `samples/nyc-night/main.js` |
| Hand-built landmark buildings in a city, in place of the generated blocks of the records they replace | `cityLandmarks`, `claimLandmarks`, `loadLandmarks` (`samples/shared/city-landmarks.js`) | a folder with `landmarks.json` (origin, `replaces`, `footprint_radius`, `switch`), three-level `.glb` files and tile pictures; in the city's settings `landmarks: BASE + '<city>/landmarks/'` (the kit claims the records, places the models by level, adds colliders; `?nolandmarks` leaves them out); a new city's set: a module like `tools/blender/landmarks/chicago.py` (shared pieces: `towers.py`; `PHONE = True`: one small file of the mid and far levels for phones, `phone.glb`), built with `landmarks.py -- --city <city>`; a night city's module sets `LIT` and its windows light with the generated buildings' (night masks `tile_<t>_lit.png`, `lightLandmarks`; Chicago compiles none of it, Atlanta only the glow cell: the twin tower's lobbies, lanterns and crowns); a landmark seen from its sidewalk gets a fourth level, `detail`, drawn by the desktop as its dense cluster hierarchy (Atlanta's `tower-twin`) | `samples/atlanta-drive/main.js`, `samples/chicago-drive/main.js`, `samples/nyc-night/main.js`, `samples/miami-drive/main.js` |
| Street furniture from the Blender street kit (lamps, signals, signs, hydrants, bins, racks, bike docks, pay stations, cabinets, shelters, tree grates, dumpsters, fences) and a street dressed as a real one by rule | `loadStreetKit`, `MapWorld` (world) | `new MapWorld({ ..., street: { kit: await loadStreetKit(BASE + 'street/', 'atlanta'), city: 'atlanta' } })` (`city`: `'atlanta'`, `'new-york'`, `'chicago'`, `'miami'`, for its own pieces and paint, `LOOKS` in `StreetKit.js`); without `street` Props draws Furniture.js's pieces; `?nostreetkit` leaves the kit out of a city demo (desktop tier only, all four cities) | `samples/shared/city-game.js` (`STREET_KIT`) |
| Retaining walls of a city's freeway cuttings dressed with the Blender wall kit (face panels, pilasters, coping, barrier, parapet or fence, drains, lights, vines, stains) | `loadWallKit`, `MapWorld` (world) | `new MapWorld({ ..., roads: { cut: true }, walls: { kit: await loadWallKit(BASE + 'roadside/'), near: desktop } })`; without `walls` the cutting keeps its plain walls; `?nowalls` leaves the kit out of a city demo | `samples/shared/city-game.js`, `samples/dev/wall-kit.js` |
| People on the sidewalks: walking, waiting at signals, crossing on WALK, sitting, talking, dressed for the place, stepping clear of the car | `loadPeople`, `StreetPeople` (world); `PeopleCrowd`, `dressPerson` to place them yourself | `const people = new StreetPeople({ world, kit: await loadPeople(BASE + 'people/'), place: 'cold', camera, car: () => ({ x, z, fx, fz, hl, hw, speed }) }); scene.add(people.mesh); world.plugins.push(people)`; a worker in vest and helmet: `dressPerson(rnd, { worker: true, parts: kit.parts })`; `?nopeople` leaves them out of a city demo; the figures: `tools/blender/people/`, looked at on `/dev/people.html` | `samples/shared/city-people.js`, `samples/dev/people.js` |
| Railways and metro track that cross roads, a freeway cutting, water and each other on decks (girders or box girder, piers on free ground, portals where they go under; standard 2.1d) | `MapWorld`, `RoadNetwork` (world) | `new MapWorld({ ..., roads: { rail: true } })` (Atlanta's `ATL_ROADS`), `rail: 'steel'` for black steel girders on cross beams (Chicago's `CHI_ROADS`); the map's `rail` from `tools/bake-map.mjs` (`ly`, `pt`); `test/rail-crossings.mjs` lists every gap | `src/world/RailDecks.js`, `samples/atlanta-drive/dress.js`, `samples/chicago-drive/dress.js` |
| Shop fronts, ground floors without a shop (stone, brick, a glass lobby, planters, service bays), doors, window units, signs, awnings, cornices, brick bands and piers, coping, fire escapes and balconies from the Blender facade kit on the generated buildings near the car | `loadBuildingKit`, `MapWorld` (world) | `new MapWorld({ ..., buildings: { kit: await loadBuildingKit(BASE + 'buildings/'), style: { massing: true } } })`; needs style.massing, or `style.kit: 'upper'` for the kit above the ground floor only (night New York; `frontages: true` adds the ground floors the game does not dress); which designs a city's buildings wear: `style.kitMix` (`{ 'win-tripartite': 2.4, 'cornice-corbel': 0 }`, `samples/chicago-drive/kit-mix.js`; see it on `/dev/building-kit.html?mix=cornice-corbel:3`); a city that builds its own places pieces with `new BuildingKit({ kit, uniforms })` and `add(key, plan, nearMesh, Infinity)` (drawn while that mesh is visible; Miami: `style.kit: 'miami'`); `?nobuildingkit` leaves it out of a city demo | `samples/shared/city-game.js`, `samples/miami-drive/buildings.js` |
| Shop signs, neon, LED screens and tower names with a city's invented brands (one brand per shop, chains a few times, lit at night) | `loadSigns`, `Signs`, `screenSpots` (world) | a city's names.json and logos.js, `node tools/sign-atlas.mjs --city <id>`, then the city setting `signs: BASE + '<city>/signs/'` (the kit: shop fronts on the facade kit, crowns; `game.signs`); in its dress `game.signs.screens(screenSpots(world, { road: /^Collins Avenue$/, at: game.start, count: 4 }))`; `?nosigns` leaves it out; a day city at night: the "Time of day" setting or `?time=dusk` | `samples/miami-drive/dress.js`, `samples/nyc-night/signage.js` |
| A map that is not a square: an outline, named starts, the edge wall along it, every road closed at it, land going on past it, uncharted land as paper on the corner map | `MapWorld`, `Charted`, `Edges` (world) | `city.json` v2: `charted` (rings), `starts`, `ends`, `parts`, `ground` (ENGINE.md "A map that is not a square"); `world.isCharted(x, z)`, `world.starts`, `world.charted.walls(6)` (the city kit's edge wall); the edge: `new MapWorld({ ..., edges: { inset: 6, designed, thin } })` (barriers, fence, roads drawn on, past it tree canopy, houses in rows along the streets and shops on the main roads; `world.edges.spots` into `LooseProps`; a city's designed ends in its own file, `?noedges` leaves it out); view one with `/dev/map-outline.html` | `test/fixtures/map-outline.json`, `samples/atlanta-drive/edges.json` |
| A city seen to the horizon at highway speed: every building past the streamed tiles as one lit box, cars on the freeways past the simulated traffic | `MapWorld` (world) | `new MapWorld({ ..., streaming: { far: true }, traffic: { far: { spacing: 90, max: 500 } } })` (`FarBuildings`, `FarTraffic`); in a city, `world: () => ({ streaming: { far: true } })` and the city's `far` in `CITY_TRAFFIC` (`samples/shared/fleet.js`); `?nofar` leaves both out | `samples/atlanta-drive/dress.js`, `samples/shared/fleet.js` |
| Traffic as busy as the roads around the player, not a fixed fleet | `MapWorld` (world) | `new MapWorld({ ..., traffic: { density: { freeway: 4, street: 2.5 } } })` (cars per lane-km within the recycle radius, in place of `count`); in a city, its tiers in `CITY_TRAFFIC` (`samples/shared/fleet.js`); count what a player sees with `tools/checks/traffic-count.mjs` (docs/CHECKS.md) | `samples/shared/fleet.js` |
| A city too large for a phone: it downloads and builds only the area round the car, and a drive on loads the next | the city kit (`samples/shared/travel/area.js`) | `map: { url: BASE + '<city>/map/city.json.gz', area: {} }` and a world `spawn: { at: { x, z, heading } }`; `?phone` shows it on a computer; the region files are cut from `city.json` by `vite.config.js` | `samples/shared/city-game.js`, `test/city-area.mjs` |
| Destinations on the full map, a route on the corner map, "Start here", `?start=<name>` | the city kit (`samples/shared/travel/travel.js`) | `travel: { title: 'Greater Miami' }` for a city whose map has `starts` (area.json) | `samples/atlanta-drive/metro/travel.js` |
| Map data for tens of km2 without the Overpass servers | `tools/osm-extract.py`, `tools/osm-local.mjs` | cut a box of a downloaded `.osm.pbf`, then `OSM_EXTRACT=<file> node tools/bake-map.mjs ...` | docs/MAP_GUIDE.md step 2 |
| A full-screen map on M (pan, zoom, street names, the player, the starts; the game paused while open) | `cityMap` (`samples/shared/city-map.js`) | the city kit mounts it from the HUD's `minimap` (cityMinimap) for every city, with a MAP button on touch screens; `game.fullMap.open()` | `samples/shared/city-game.js` |
| Real buildings that look like themselves (era, wall and colour, windows, ground floor, top), written per building in a design file, in place of the style drawn by chance | `BuildingBuilder` / `MapWorld` (world), `designFor`, `designStyle` (`BuildingDesign.js`) | `new MapWorld({ ..., buildings: { style: { designs: await (await fetch(BASE + '<city>/map/designs.json')).json() } } })`; a building without a record keeps its look; records: ENGINE.md "Building designs", `node tools/building-designs.mjs list <city> --area=<name>` (the buildings and their map facts), `check <city>`; `?nodesign` leaves them out of Atlanta | `samples/atlanta-drive/dress.js` |
| Day and night in a city: a "Time of day" on the start and pause cards, a clock that can run | the city kit (`samples/shared/city-game.js`) | nothing to add: every city has both (`TIME_CHOICES`, `?time=` / `?t=` over the saved pick, `?clock=<minutes a day>`, `clock(flag)` to run it by default, `game.setHour(v)`); a city's own look that must follow the hour reads `world.atmo` when `atmo.version` changes (New York's `followHour`). ENGINE.md "A city", "Day and night" | `samples/shared/city-game.js`, `samples/nyc-night/dress.js` |
| A big static group of a game's own drawn only where it shows (roof clutter, a railway, ground floors) | `MapWorld` (world) | `world.inSight(group)` after the world loaded and before `trimMemory`; one mesh by hand: `mesh.drawParts = meshParts(mesh.geometry)`, many equal things: `instanceField([mesh], { renderer, occlusion: world.occlusion })` (render); desktop tier (`?noocclusion=1` off) | `samples/nyc-night/dress.js`, `samples/chicago-drive/el.js` |
| Something going on in a city: building sites with working cranes and diggers, lane closures the traffic merges past, a siren it pulls over for, food trucks, markets, a parade, pigeons, fireworks | the city kit (`samples/shared/street-life.js`), `StreetLife`, `planStreetLife`, `loadWorksKit` (world) | a city's mix: `life: LIFE` from its `life.js` (`?nolife` leaves it out, `?life=<seed>` other places); a new kind of scene: one function in `SCENES` (`StreetLifeScenes.js`), one rule in `StreetLifePlan.js`; places for people: `game.life.people()`; see a scene alone on `/dev/works.html?scene=building` | `samples/shared/street-life.js`, `samples/dev/works.js` |
| A whole city to drive | `startCity` (`samples/shared/city-game.js`, the demos' kit on `MapWorld`) | a folder with `main.js` (the settings: `startCity({ name, shell, map: { url }, world: (game) => ({ atmosphere, spawn, buildings }), cars, hud, bench, ... })`), `dress.js` (the look), `poses.js` (bench views), `hud.js`: ENGINE.md "A city". Only for map-scale cities from baked OpenStreetMap data | `samples/nyc-night/main.js`, `samples/miami-drive/main.js`, `samples/atlanta-drive/main.js` |

Everything else, layer by layer: [ENGINE.md](ENGINE.md). Every source file starts with a header documenting its API.

## Known traps

- `new VehicleController()` with no spec is the **Roadster**: 2 t, about 1 MW, flies on `thrust`. A partial spec
  inherits every field you leave out from it. Start from `ROAD_CAR_SPEC` and spread it to tune.
- Fitting a skinned GLB to a height with `new THREE.Box3().setFromObject(model)` gives wrong bounds unless
  `model.updateMatrixWorld(true)` runs first.
- Animation clip names are the GLB's exact names (`HumanArmature|Man_Walk`, not `Walk`). A wrong name throws and lists
  the real ones.
- Lamp intensity is three.js `PointLight` intensity: 8 to 12 for a garden lamp (reach 12 m, decay 1.5; 12 over dark
  gravel and earth, as starter-walk), up to 260 for a city street lamp (reach 48 m, decay 2). At 1 the lamp is invisible
  and nothing warns you. The lamp's glass needs `emissiveIntensity` about 8 to glow through the dusk bloom.
- Clustered lights need five calls in three places (HOWTO "Clustered lights"); skip one and lamps silently do not
  light. `lights: { clustered: true }` is a `MapWorld` option only.
- `loadTextureSet` needs `base`: the default folder does not exist in this repository. The sets live in
  `samples/public/nyc/textures/` and `samples/public/miami/textures/`.
- Tier `passes` (AO, bloom) are applied by the game, not by `PostFX`.
- `addStaticBox` positional order is `minX, minY, maxX, maxY, minZ, maxZ`; prefer `{ center, size }`. Shape builders
  (`boxShape`) take half extents.
- Audio needs a user gesture: `bus.bus(name)` is null and nothing plays until `bus.start()` runs inside a click or a
  key press. `GameShell` does it on its start click (pass `audio: bus`); without a shell call `bus.unlockOnGesture()`.
  Before that `SoundBank.play` returns an inert voice (never null) and `SoundBank.loop` waits and starts with the bus.
  Without a shell, also `await bus.prepare()` behind your loading screen (the shell does it): creating the context
  and rendering the loops otherwise stall the first key or click for 150-250 ms.
  Mix quietly: the kit's beds sit near -30 dBFS, so start loops at the gains the starters use, not at 1.
- Sound names are exact (`step.gravel`, not `gravel`); an unknown name throws and lists the 18.
- Behind the `GameShell` start card the inputs are off: a script that presses keys must load the page with
  `?autostart=1`.
- `VehicleInput.update(dt)` without the car never runs the assist, even with `{ assist: true }`: pass the car,
  `input.update(dt, car)`.
- `createCarVisual`'s spec is the body's: build the controller from `visual.spec` (or spread it), not from
  `ROAD_CAR_SPEC`, or the wheels float off their arches. Place `visual.root` on the car's pose before
  `visual.update`. Only `VEHICLE_HD_TYPES` have separate wheels (a bus / box truck throws).
- The world layer (`MapWorld`) wants a baked `city.json`; given little data it builds a procedural city instead.

## Assets

[docs/ASSETS.md](docs/ASSETS.md) lists every asset in the repository: the downloaded textures, models and environments,
and the vehicles, buildings, props, plants, characters, skies and sounds made in code. Each entry says where it is,
whether it is part of the engine package or lives in a demo, its licence, and a snippet that loads or creates it (every
snippet was run to render its thumbnail). The same list is data in `samples/public/catalog/catalog.json`, and a
browsable page with 3D previews at `samples/assets/` (`npm run dev`, then `/assets/`). Look there before making or
downloading something. After adding an asset, add it to `tools/asset-registry.mjs` if no texture manifest describes it,
then run `npm run catalog`; `test/asset-catalog.mjs` fails until the catalogue covers every file in `samples/public/`.

Use only what is in `samples/public/`. Each demo folder lists every file, author and licence in its `CREDITS.md`
(`samples/public/nyc/CREDITS.md`, `samples/public/miami/CREDITS.md`).

## Using the engine from another project

`npm install three github:BrandeisPatrick/web-engine` (it is not on the npm registry). The package ships `src/`,
`types/`, `tools/`, this file, `ENGINE.md`, `docs/HOWTO.md`, `docs/ASSETS.md` and the two starter folders under
`node_modules/@vibe/engine/`. It does not ship `samples/public/`, so the starters' model and texture files are not
there:

1. Copy `node_modules/@vibe/engine/samples/starter-walk/` (or `starter-drive/`) into your project; its imports
   (`@vibe/engine/core`, `three`, ...) resolve from `node_modules`. Serve it with Vite or any bundler that handles
   `import.meta.env.BASE_URL`.
2. Copy the asset files it loads from the engine repository's `samples/public/` into your public folder at the same
   paths (`nyc/models/ManInSuit.glb`, `nyc/textures/manifest.json` and the set folders it uses), or change the
   paths. Keep each file's licence and credit from the `CREDITS.md` next to it.
3. Remove or replace the page contract line if you do not use the repo's browser tests.

## What nobody has verified

- Touch controls (`touch: 'auto'`) are wired in both starters but have not been tested on a touch device.
- Audio is measured, not listened to: every preset's peak, DC, loop seam and spectral band, and a ten-second mix
  (`samples/sound-check/`: no clipping, peak <= 0.85, no silent or over-loud half-second) are checked by machine, the
  car engine (`EngineAudio` on a `Gearbox`) is checked for its firing harmonics and a pitch drop at each upshift, and
  the starters' sound was measured flowing in headless Chrome. No person has listened to any of it.
- The steering assist, the chase camera's road feel, the gamepad rumble and the Miami car's handling (a held steer key
  no longer spins it, the Gearbox's torque cut) were checked by scripted drives and numbers; nobody has driven them by
  hand.
- Night NYC's three cars, its pedestrians stepping clear and its map-edge wall were checked by scripted drives in the
  page and Node runs of the car specs; nobody has driven them by hand, and the page has not run on a real phone.
- Neither starter has been run on a real phone; the mobile tier was checked only through `?quality=mobile`.
- No page has been run on a real phone since the start-up warm-up and the lost-context notice were added: both were
  checked in headless Chrome and in Playwright's WebKit with an iPhone profile on a Mac, whose GPU is far faster.
- The four cities held sideways were checked at four phone sizes in headless Chrome with touch and a notched phone's
  safe-area insets emulated (`test/browser/shell.mjs` part 7); the fullscreen and landscape lock on the start tap have
  not run on a real Android phone, and nobody has driven with thumbs on the new control spots.
- The "using from another project" steps above were checked against what `npm pack` ships, not by installing into a
  fresh project.
