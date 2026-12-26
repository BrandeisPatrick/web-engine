# `@vibe/engine` reference

What the engine provides today, layer by layer, with the real signatures. [README.md](README.md) is the overview,
[AGENTS.md](AGENTS.md) the short guide for building a game (start there if you are a coding agent) and
[docs/HOWTO.md](docs/HOWTO.md) one recipe per task; [docs/DESIGN-NOTES.md](docs/DESIGN-NOTES.md) keeps the history, the measurements and the reasoning
behind the decisions (links below point to it where the reasoning helps). The release is in `package.json` and
[CHANGELOG.md](CHANGELOG.md).

Paths are relative to the repository root. `src/<layer>/index.js` is the public surface of a layer and is importable as
`@vibe/engine/<layer>`; `@vibe/engine` re-exports every layer. Deep imports are unsupported. Every source file starts
with a header comment that documents its API; this file says what exists and where to look.

Contents: [Layers](#layers) · [Conventions to know first](#conventions-to-know-first) · [Core](#core) ·
[Physics](#physics) · [Render](#render) · [Animation, input and camera](#animation-input-and-camera) ·
[Audio and UI](#audio-and-ui) · [World](#world) · [Web pages](#web-pages) · [Command line](#command-line) · [Engineering conventions](#engineering-conventions) ·
[Packaging](#packaging)

## Layers

Order: core < physics < render < anim / input / camera / audio / ui < world; stage sits on core and camera, web on nothing. Lower layers never import higher ones.

| Layer | Import | Main exports |
|---|---|---|
| core | `@vibe/engine/core` | `Engine` (renderer, scene, camera, fixed-step loop, systems, resize, adaptive resolution: internal scale, then pixel ratio), `shadowPixelStore`, `Profiler`, `ProfilerOverlay`, `Events`, `Clock`, `Entity` / `EntitySystem`, `Assets`, `MathDet` and the `det*` functions, `PoseInterpolator` (render interpolation), quality tiers (`resolveQuality`, `QUALITY_TIERS`, `defineTier`), the bench harness (`createBenchHarness`, `readBenchParams`) |
| physics | `@vibe/engine/physics` | `PhysicsWorld` (query hub), `VehicleController` + `ROAD_CAR_SPEC` / `ROADSTER_SPEC`, `Gearbox` (revs, gear, shifts, torque cut), `CharacterController`, `DynamicsWorld` (XPBD rigid bodies, joints, particles), `Cloth`, `Rope`, `SoftBody`, `Buoyancy`, `FracturedBody`, `DynamicsClient` (worker), the shape builders (`boxShape`, `sphereShape`, `capsuleShape`, ...) |
| render | `@vibe/engine/render` | `Atmosphere` (and its `ShadowCache`, `movingCaster`), `PostFX` and its passes, `GBuffer`, `ClusteredLights`, `NearestLights`, `GpuParticleSystem`, `ParticleSystem`, `TextureSets` / `loadTextureSet`, `registerRenderLoaders`, `InstancedPool`, `LODGroup`, impostors (`bakeImpostors`, `ImpostorBatch`), cluster LOD (`ClusterLODBatch`, `readClusterLOD`), `DecalTrail`, `TyreFx`, `ChunkCuller`, `OcclusionCuller`, `CulledBatchedMesh`, `PhysicsDebug`, `ClothMesh` / `RopeMesh` / `SoftBodyMesh`, `FractureMesh`, LUT helpers |
| anim | `@vibe/engine/anim` | `AnimationController`, `TwoBoneIK`, `CCDIK`, `Ragdoll` |
| input | `@vibe/engine/input` | `InputMap`, `CharacterInput`, `VehicleInput`, `SteeringAssist`, `VehicleHaptics`, `TouchControls`, `PointerLock`, `GamepadState`, the action presets (`CHARACTER_ACTIONS`, `VEHICLE_ACTIONS`) |
| camera | `@vibe/engine/camera` | `CameraRig`, `CameraCollision`, `ChaseRig`, `OrbitRig`, `FreeFlyRig`, `ThirdPersonRig`, `FirstPersonRig`, `ROAD_FEEL`, `LandingSpring`, `SprintFov` |
| audio | `@vibe/engine/audio` | `AudioBus`, the synth voices (`playTone`, `playNoiseBurst`, `OscStack`, `NoiseVoice`, ...), `PositionalAudio`, `SamplePlayer`, `registerAudioLoader`, `EngineAudio` (a combustion engine), `VehicleAudio` (an electric car with thrusters), `CityAmbience`, the sound kit: `SoundBank` (named sounds, voice policy), `SOUND_PRESETS` (18), `Footsteps`, `VoicePool`, `audioSelfTest` / `analyseMix` / `MIX_LIMITS`, `encodeWav`, the `dsp` namespace; `AudioBus({ master: 'safe' })`, `SAFE_MASTER` |
| ui | `@vibe/engine/ui` | `UILayer`, `Panel`, `Readout`, `Gauge`, `Bar`, `Badge`, `Segments`, `Minimap`, `Flash`, `GMeter`, `AttitudeIndicator`, `HelpOverlay`, `LoadingScreen`, `QualityMenu`, `GameShell`, `createSettings`, the theme (`setTheme`, `theme`) |
| world | `@vibe/engine/world` | `MapWorld` and its systems (terrain, roads, buildings, props, vegetation, water, traffic), `TileStreamer`, `createCarVisual` / `carSpecFor`, `loadVehicleModel` (Blender cars as vehicle types), `countryRoad` / `parkCorner` / `groundCover` (Scenery), `LooseProps` / `roadworks` (props a car knocks over); `NearestLights` is re-exported from render |
| web | `@vibe/engine/web` | `embedScene` (a scene inside an ordinary web page; imports nothing of three.js) |
| stage | `@vibe/engine/stage` | `createStage` (a studio for one object: light, shadow, orbit camera) |

## Conventions to know first

- **Units and axes.** Metres, seconds, radians; Y is up (three.js). A heading or yaw of 0 faces -Z and a positive
  value turns left (counter-clockwise seen from above), the same as `Object3D.rotation.y`: `VehicleController`, the
  camera rigs and the rig target's `facing` all use it.
- **Models face +Z.** The glTF characters under `samples/public/` face +Z while the engine's forward is -Z;
  `samples/starter-walk/main.js` puts the model in a child group
  with `rotation.y = Math.PI`.
- **Fixed step.** `Engine` runs `fixedUpdate(dt)` at `fixedHz` (default 120) up to `maxSubsteps` (default 4) times per
  frame; `update(dt, alpha)` runs once per frame with the interpolation factor. Simulation goes in `fixedUpdate`;
  anything drawn from simulated state blends the last two steps with `alpha` (`PoseInterpolator`, "Render
  interpolation" below).
- **Everything is opt-in.** `PostFX` features (G-buffer, TAA, SSR, volumetrics, motion blur, depth of field, LUT) are
  off by default; quality tiers are plain data that the game spreads into the constructors ("Quality tiers").
- **World data frame.** The baked city data uses metres around a centre, x east, z SOUTH; `MapWorld` shifts it so the
  spawn is the origin ("Data contracts").

## Core

### Engine and systems
The loop, the systems and the main render objects, with the real signatures:
```js
import { Engine, Atmosphere, PostFX, PhysicsWorld, DynamicsWorld, attachToPhysicsWorld } from '@vibe/engine';
const physics = new PhysicsWorld();                                           // static boxes, heightfield, dynamic providers
const engine = new Engine({ container: document.body, fixedHz: 120, maxSubsteps: 4, physics, targetFps: 0 });
const { scene, camera, renderer } = engine;
const atmo = new Atmosphere({ scene, renderer, camera, timeOfDay: 'noon', shadows: { cascades: 3, kernel: 'pcss' } });
const postfx = new PostFX(renderer, scene, camera, { atmosphere: atmo, width: innerWidth, height: innerHeight,
  pixelRatio: engine.pixelRatio,
  gbuffer: true, aa: 'taa', ssr: true, volumetric: true });                  // every 0.7.0+ feature is an option, off by default
engine.renderFn = (sc, cam, dt) => postfx.render(dt);
engine.onResize = (w, h, pr) => postfx.setSize(w, h, pr);  // PostFX keeps its first size otherwise
engine.renderScales = [1, 0.87, 0.75];                      // long frames: TAA's internal scale first (the desktop tier's)
engine.onRenderScale = (s) => postfx.set('renderScale', s); // then the pixel ratio below the lowest scale
const dyn = new DynamicsWorld({ physics, substeps: 4, maxParticles: 4096 }); // rigid bodies, joints, particles, cloth, ...
attachToPhysicsWorld(dyn, physics);                                           // the hub sees the bodies as 'rigid' colliders
engine.addSystem({ fixedUpdate: (dt) => dyn.step(dt) }, 'dynamics'); // hooks: load?, earlyUpdate?, fixedUpdate?, update?, lateUpdate?, dispose?
engine.addSystem({ lateUpdate: (dt) => atmo.update(camera.position, dt) }, 'world');
await engine.load((p, label) => {});                                          // every system's load(progress), weighted
await engine.warmUp();                                                        // first frames drawn and finished, under the loading screen
engine.start();
```
- A system is any object with some of `load?(onProgress)`, `earlyUpdate?(dt)` (before the fixed steps: input),
  `fixedUpdate?(fixedDt)`, `update?(dt, alpha)`, `lateUpdate?(dt, alpha)` (after every update: things that follow
  the final camera), `dispose?()` (header of `src/core/Engine.js`).
- `fixedUpdate(dt)` runs at the fixed rate (`engine.clock` pauses or scales it); `update(dt, alpha)` runs per frame
  with the interpolation factor; registration order is run order unless a system passes `priority`; `engine.setSystemEnabled(system, false)` skips a system.
- `engine.physics` is the `PhysicsWorld` the controllers and rigs query; `DynamicsWorld` bodies reach it through
  `attachToPhysicsWorld` (or the world's own `colliderProvider`).
- `engine.profiler.frame` gives per-system CPU ms and per-pass GPU ms (`EXT_disjoint_timer_query_webgl2`);
  `Profiler.benchThroughput` is the GPU-synchronised bench the measurements in the design notes come from.
- The renderer's context carries a pixel-store shadow (`engine.pixelStore`, `shadowPixelStore(gl)` from core,
  `src/core/PixelStoreShadow.js`). three reads `UNPACK_ROW_LENGTH`, `UNPACK_SKIP_PIXELS` and `UNPACK_SKIP_ROWS` with
  `gl.getParameter` on every upload of a texture with `updateRanges` (the clustered light lists and the GPU particles'
  spawn rows upload that way every frame), and in Chrome each read waits until the GPU process has run everything
  queued before it, so the CPU and the GPU stop overlapping. The shadow answers those reads (and `UNPACK_IMAGE_HEIGHT`,
  `UNPACK_SKIP_IMAGES`) from what `pixelStorei` set; every other call reaches the context, the uploads are the same
  calls with the same values. It starts over on `webglcontextrestored`. A page with its own `WebGLRenderer` can call
  `shadowPixelStore(renderer.getContext())`. Without it nyc-night played at 16 ms a frame for 9 ms of GPU work.

### Start-up, lost context, frame errors

- `await engine.warmUp({ frames = 4, systems = true, timeout = 15000, compile = true, states = [] })` before `engine.start()`,
  while a loading screen still covers the page. The first draw of a material compiles its program (and on ANGLE's Metal
  backend, which every iOS browser uses, builds its pipeline), and textures and geometry upload on first use: without
  it the first live frame stalls (seconds on a phone) after the loading screen is gone, and the player sees a black
  canvas under the HUD. warmUp waits one paint (a label set just before shows), waits for the registered load jobs,
  precompiles, draws `frames` warm frames with a task
  between them, then waits for a GPU fence by polling `clientWaitSync(sync, 0, 0)` on a timer (the page stays
  responsive). A warm frame is a frame on a paused clock: every enabled system's `earlyUpdate(0)`, `update(0, alpha)`,
  `lateUpdate(0, alpha)`, no fixed step, then `renderFn(scene, camera, 0)`; so the camera rig has placed the camera and
  a light pool has switched its lights on before the draw (a different light count is a different program for every
  lit material). `systems: false` draws `renderFn` only: the demos use it under `?bench=1`, where the poses' state must
  stay as loaded. The precompile compiles every program the frames will use at once, so the driver links them in
  parallel off the main thread (`KHR_parallel_shader_compile`): 12 dry frames record each draw (material, object, the
  bound target, the shadow and post passes) without issuing it (`renderer.dry` is true in them: a system that draws a map
  once and remembers it, as a sky's environment, must wait for a real frame), then one `renderer.compileAsync` per target, plus the
  whole scene under each target a scene pass draws into, so objects off screen or hidden (every level of a model)
  compile too; once all are linked, each program's first use (three's info-log check, which would otherwise block a
  frame in play for a program no warm frame drew) happens there too. Then every mesh, line and points object of each
  scene a scene pass draws, hidden or off screen too, is drawn once as a stand-in (a new object of its class: shown, not
  culled, no hooks, no instances; a BatchedMesh draws itself; not `Object.create(object)`, which gives every object a
  V8 map of its own and made three's per-frame reads 1.2-2 ms slower) with the scene's own lights into a 1x1 viewport of each target the scene is drawn into and every shadow
  map: its geometry, instance buffers and textures upload there, each target's pipelines are built (ANGLE over Metal
  builds one per program and target at its first draw), and a caster's shadow program (three picks one per material with a map or an alpha test) is
  made there, not where it first comes into view (a reset, a turn: up to 99 ms at 3440x1440, a buffer waiting on a
  busy GPU, and 68 ms for a depth program). Content that arrives later (streamed tiles, a kit's instances) uploads
  when it is drawn: keep each frame's share small (`BuildingKit`'s `KIT_UPLOAD`, `TileStreamer`'s
  `uploadBytesPerFrame`). `states`: functions that switch on a state play reaches whose programs the default frame does not draw
  (a pass that comes on at speed), each returning its undo, e.g. `() => { pass.enabled = true; return () => {
  pass.enabled = false; }; }`; the dry frames cycle through them. Toggle such a state, do not dispose what it made: a
  disposed material frees its program and the next use compiles it again. Resolves `{ frames, ms, compileMs, fence: 'signaled' | 'timeout' | 'none' | 'lost', lost }`; a lost
  context resolves (`lost: true`), an error thrown by a frame rejects. The usual end of `boot()`:
  `loading.setLabel('Compiling shaders…'); await engine.warmUp(); engine.start(); loading.hide();`; with a `GameShell`
  (ui; the starters) `await shell.ready()` does all of it under the shell's loading bar (see "Core services").
- Load work in Web Workers (`core/LoadJobs.js`): a module that starts work the first frame needs off the main thread
  (Miami's building tiles) registers its promise with `loadJob(promise)` and lets the load go on; `warmUp` waits for
  `loadJobsSettled()` before it compiles, so the work overlaps the rest of the load and still lands under the loading
  screen. A job that rejects is logged and dropped. `lateJob(fn)`: work of the main thread's own that play needs done
  and the first frame does not (the traffic's detail cars): run while the driver links the precompile's programs and while
  the GPU works off the warm frames, both of which `warmUp` waits for anyway; one that returns `true` is called again, so
  a long one goes in steps between looks at what is awaited. `spareJob(fn)`: the same in steps of a few ms for work the
  game can start without (packing the far colliders and raster pages): what is left of it goes on a few ms a frame
  behind the start card. `core/WorkerPool.js` is the queue in front of a few workers that `MapWorld`, the photo sets and the
  texture compressor share; every job of theirs has its in-thread path, the same code. `await nextTask()` pauses a long
  job for whatever waits, without `setTimeout`'s 4 ms.
- `await clearGarbage()` (`core/clearGarbage.js`): a big load's garbage collected behind the loading screen. V8 clears it
  only near its heap's limit, minutes into play (Atlanta: 2.4 GB, one frame of 250 ms); arrays made and dropped bring that
  forward, half a second under the bar. `GameShell.ready({ last: () => clearGarbage() })`; the city kit: `clearLoad: true`.
- Lost WebGL context (phones drop it when GPU memory runs short): on `webglcontextlost` the loop stops,
  `engine.contextLost` is true, the loss is recorded for the browser session (`recordContextLoss`, see "Quality
  tiers") and `engine.onContextLost(event)` runs. The default, `engine.showContextLost()`, shows "The graphics were
  reset by the device, probably low on memory." with a Reload button. A frame that throws on a context that is already
  lost takes the same path; `start()` does nothing afterwards. There is no re-initialisation on
  `webglcontextrestored`: reloading is the robust path. A tab the OS kills for memory (iOS) sends no event at all; for
  that the loop calls `bootHealthy()` after `BOOT_HEALTHY_SECONDS` (15) of drawn frames, which clears the page's boot
  marker (see "Quality tiers", lighter after a crash).
- Frame errors: an exception thrown inside `tick()` is caught, logged with `console.error` (every one) and passed to
  `engine.onFrameError(error)`; the default, `engine.showFrameError(error)`, shows the first one as a line at the
  bottom of the page (a phone user can screenshot it). The loop keeps running.
- `engine.showNotice(text, { button, onButton, kind: 'notice' | 'error', id })` is the plain-DOM message both use
  (core does not import the ui layer; it reads the ui theme's CSS variables when they are on the page). Replace
  `onContextLost` / `onFrameError` to show a game's own UI.

### Core services
The 0.5.0 pass makes the engine usable beyond the driving game without adding a framework on top of three.js. Each
service is opt-in and `Engine` behaves exactly as before when none is used (`npm test` and the sample captures are
unchanged).
- `Events` (`core/Events.js`): a typed emitter, `on / once / off / has / emit(type, a, b, c, d)`, positional args,
  registration order, listeners may be added or removed during an emit (removals are compacted after the emit),
  and `emit` allocates nothing (dense arrays per type). Used by `AnimationController.events`.
- `Clock` (`core/Clock.js`, `engine.clock`): `timeScale`, `paused`, `step(n)` (n fixed steps while paused),
  `time` / `unscaledTime` / `frame`. `Engine.tick` scales the frame dt for every system and the fixed accumulator;
  the profiler, overlay and adaptive resolution keep the wall dt. `engine.clock.pause()` keeps rendering.
- Frame rate (`Engine`, `frameRate` option or `engine.setFrameRate(fps)`): a cap on ticks per second (`targetFps`;
  `maxSubsteps` is raised so the simulation keeps real time), or 0, uncapped (the default). The standard is a steady
  30, as a console game runs: both tiers set `frameRate: 30` and the player does not choose. `?fps=30|0` overrides it
  (read by `GameShell`), and an automated browser (`navigator.webdriver`) runs uncapped unless `?fps=` says
  otherwise, so every measuring script measures what a frame costs.
- `Entity` / `EntitySystem` (`core/Entity.js`): a thin component layer over `Object3D` — `entity.addComponent(c)`,
  components with `onAttach / onDetach / fixedUpdate(dt) / update(dt, alpha) / lateUpdate(dt, alpha)`, one
  `EntitySystem` registered with `engine.addSystem`, dense per-phase arrays (no per-frame `if (c.update)` probing),
  safe add / remove / destroy during a phase loop. No engine layer depends on it; samples use it for per-object
  behaviour.
- `Engine` additions: a system's numeric `priority` orders it before higher values (registration order within a
  priority); `engine.setSystemEnabled(systemOrName, false)` skips a system in every phase (a dedicated flag:
  InputMap, Ambience and the rigs keep their own `enabled` semantics).
- `Assets` (`core/Assets.js`): loader registry with cache, URL dedupe, refcounts (`release` disposes at zero),
  weighted progress and `assets.system()` for `engine.load`. `registerRenderLoaders(assets, renderer, { dracoPath,
  ktx2, meshopt })` adds `gltf` (`{ scene, animations, instantiate() }`, KTX2 through the TextureSets support,
  meshopt on demand, Draco when a decoder path is given), `texture`, `hdr` (`{ pmrem }`), `lut` (`.cube` ->
  `Data3DTexture`); `registerAudioLoader(assets, bus)` adds `audio` (decoded in an OfflineAudioContext before the bus has
  started, so a loading screen never waits for a gesture; `{ offline: false }` waits for the bus) and `SamplePlayer` plays buffers through the existing bus / positional emitters.
- `MathDet` (`core/mathDet.js`): `mulberry32`, `hashU32 / hashF64 / hashF64Array` (determinism hashes) and
  `detAtan2 / detAcos / detAsin / detAtan` built from + - * / sqrt only (max error 4.4e-16 vs `Math.*`), for
  simulation code that must be bit-identical on every JS engine.
- `createBenchHarness` (`core/Bench.js`): see "Bench harness and the page contract" below.
- Tooling: `npm run check` (every change) and `npm run check:full` (before a deploy or a release) are the two test
  levels (`test/check.mjs`, docs/COMMANDS.md); `npm test` runs `test/all.mjs` (every headless suite, in
  parallel); `npm run types` emits `types/` from the JSDoc
  (`tsconfig.types.json`); `npm run smoke` / `npm run bench` drive the samples in Chrome through Playwright
  (`test/browser/`); `.github/workflows/ci.yml` runs test + build + types on every push and pull request.

### Quality tiers

`src/core/Quality.js`. `resolveQuality()` returns `{ tier, preset, recommended, source, settings, graphics }` for the tier
`desktop` or `mobile`: `?quality=low|medium|high|ultra` first (`desktop` is high, `mobile` is low), then the stored choice
(localStorage `vibe.quality`), then `recommendTier()` and `recommendPreset()`. `settings` is plain data in groups
(`QUALITY_TIERS`, changed by the player's graphics level: "Graphics levels" below); nothing reads it for you:

| Group | Goes to |
|---|---|
| `engine` | `new Engine({ ...settings.engine })` |
| `shadows` | `new Atmosphere({ shadows: settings.shadows })` |
| `postfx` | `new PostFX(renderer, scene, camera, { ...settings.postfx })` |
| `passes` | set by the game on the built PostFX: `postfx.aoPass.enabled`, `postfx.bloomPass.enabled` |
| `lights` | `MapWorld` `lights`, or your own `NearestLights` / `ClusteredLights` choice |
| `world`, `textures`, `effects` | read by the game (stream radius, traffic, texture size, particle budgets) |

What each tier sets (`QUALITY_TIERS` in `src/core/Quality.js`; `test/docs.mjs` fails when this table and it disagree):

| Setting | desktop | mobile | What it is |
|---|---|---|---|
| `engine.maxPixelRatio` | `2` | `1.5` | device pixel ratio cap |
| `engine.adaptiveResolution` | `true` | `true` | lowers the resolution when frames run long |
| `engine.renderScales` | `[1, 0.87, 0.75]` | - | adaptive resolution lowers TAA's internal scale through these before the pixel ratio (with `engine.onRenderScale` set) |
| `engine.frameRate` | `30` | `30` | frame-rate cap: the standard, a steady 30 frames a second |
| `shadows.cascades` | `3` | `1` | sun shadow cascades |
| `shadows.kernel` | `'pcss'` | `'fast'` | shadow filter: 'pcss' soft, contact-hardening; 'fast' hardware PCF taps, cheaper |
| `shadows.nearMapSize` | `2048` | - | near cascade map (px) |
| `shadows.skipUnlit` | `true` | `true` | skip the sun's lighting math where a pixel is in full shadow |
| `shadows.singleMapSize` | - | `1024` | the one shadow map (px) |
| `postfx.gbuffer` | `true` | `false` | G-buffer pipeline instead of forward (SSR and motion blur need it) |
| `postfx.aa` | `'taa'` | `'fxaa'` | anti-aliasing |
| `postfx.ssr` | `true` | `false` | screen-space reflections |
| `postfx.ao` | `{ samples: 12, resolutionScale: 0.5, maxPixels: 600000 }` | - | ambient occlusion: samples a pixel, its size against the drawing buffer, its largest size (px) |
| `postfx.volumetric` | `true` | `false` | light shafts / volumetric fog |
| `postfx.motionBlur` | `0` | `0` | motion blur strength (0 = off) |
| `passes.ao` | `true` | `false` | ambient occlusion (the game sets postfx.aoPass.enabled) |
| `passes.bloom` | `true` | `true` | bloom (the game sets postfx.bloomPass.enabled) |
| `lights.clustered` | `true` | `false` | every lamp lit (ClusteredLights) or a NearestLights pool |
| `lights.clusteredRange` | `220` | `90` | MapWorld: metres of lamps listed around the camera |
| `world.streamRadius` | `900` | `450` | MapWorld: building tiles loaded within (m) |
| `world.occlusion` | `true` | `false` | MapWorld: what is in sight is chosen by parts and what stands hidden behind building walls is not drawn ("Drawing only what shows"; `?noocclusion=1` off). Off on phones: its main-thread time is several times a Mac's there |
| `world.traffic` | `150` | `40` | MapWorld: cars |
| `world.pedestrians` | `60` | `16` | MapWorld: pedestrians |
| `world.detail` | `1` | `0.5` | MapWorld: detail scale |
| `lod.error` | `2` | `1.5` | cluster LOD: error allowed on screen (px of the drawing buffer's height; "Cluster LOD") |
| `textures.maxSize` | `2048` | `1024` | largest texture edge to load (px) |
| `textures.anisotropy` | `8` | `2` | anisotropic filtering |
| `textures.compress` | `true` | `true` | the textures made at load to GPU block formats (BC / ETC2), "Textures compressed at load" |
| `effects.particles` | `1` | `0.4` | particle budget (0..1) |
| `effects.decals` | `1` | `0.5` | decal budget (0..1) |

A game may add its own groups (`resolveQuality({ overrides })`, `defineTier`). `new QualityMenu({ quality })` (ui
layer) is the gear button for a page without a `GameShell`.

### Graphics levels

`src/core/Graphics.js`. Over the two tiers the player has four presets and single options:

| Preset | Tier | What it draws | Picked for |
|---|---|---|---|
| `low` | mobile | the mobile tier | phones, and after a lost context |
| `medium` | desktop | one or two shadow cascades, reflections and shafts at a quarter size, fewer pixels | Intel and AMD graphics built into the processor |
| `high` | desktop | the desktop tier, as the game set it | everything else, an unknown GPU |
| `ultra` | desktop | the drawing buffer at 1.5 times the screen's pixels (up to 2), finer shadow maps, full-size contact shadows, reflections and shafts every frame, a longer view | Apple M4 and later, Pro / Max / Ultra, GeForce RTX, Radeon RX 5700 and later |

The options (`GRAPHICS_OPTIONS`): `resolution`, `shadows`, `reflections`, `lightShafts`, `ambientOcclusion`, `bloom`,
`motionBlur`. Each has the levels that mean something for it (`low`, `medium`, `high`, `ultra`, `off`, `on`) and each level is
a patch over the tier's settings. An option a game has off (`postfx: { volumetric: false }`) stays off in every preset
until the player, or `overrides.ultra`, turns it on.

- `overrides: { desktop, mobile, medium, ultra }` in `resolveQuality`: a game's own settings, the last two over
  `desktop` for that preset only.
- `options: { viewDistance: { medium, ultra }, traffic: { low, medium, ultra }, rain: { label, off, high }, bloom: null }`: a game
  gives levels to `viewDistance` and `traffic` (the engine has none for them), adds options of its own, or takes one out.
  A level is a patch or `(settings) => patch`.
- `q.graphics` (`GraphicsControl`): `use({ engine, postfx })` once both exist (`shell.use` and `QualityMenu.use` do it).
  Then `set('reflections', 'off')` and `setPreset('ultra')` change the running game and store the choice; they return false
  when something waits for a reload (`pending()`: shadow cascades, everything a game reads at load, the other tier).
  `list()` is what a menu shows; `on(fn)` runs after a change.
- A preset the engine recommended eases off by itself: when frames stay late with the resolution at its lowest step
  (`engine.onTooSlow`), one effect goes a level down at a time, never under medium, and the next visit is recommended a
  preset lower for 30 days. What the player picked is never changed.
- For one load: `?quality=ultra&graphics=shadows:medium,reflections:off`.

Lighter after a lost context: the Engine counts each lost WebGL context of the browser session (sessionStorage
`vibe.contextLost`; `recordContextLoss()`, `contextLosses()`, `clearContextLosses()`). While the tier comes from the
recommendation, each loss steps the next `resolveQuality()` down one rung: desktop, then mobile, then mobile with
`settings.engine.maxPixelRatio` capped at `LOST_MAX_PIXEL_RATIO` (1), after a game's overrides; a phone (recommended
mobile) goes straight to the cap. `?quality=` and a stored choice are never changed. The result then has
`lighter: true`, `contextLosses` (the count) and a `reason` ending in `'; lighter after a graphics reset'`
(`recommended` stays what the device would get). A game whose Engine does not spread `settings.engine` applies
`settings.engine.maxPixelRatio` itself.

Lighter after a crash: a phone's OS can kill the whole tab for memory, and iOS does it without any event, so no lost
context is counted. On a device recommended mobile the first `resolveQuality()` of a page load runs the boot check
(`bootCheck()`): a marker in localStorage, `vibe.boot:<location.pathname>` (`BOOT_MARKER_KEY`), set at boot and cleared
when the run is healthy (`BOOT_HEALTHY_SECONDS`, 15 s, of frames the Engine drew: it calls `bootHealthy()`), on
`pagehide` and while the page is hidden (set again when it shows before it is healthy). Still there at the next boot,
under `BOOT_MARKER_MAX_AGE` (600 s) old, it means the previous run died before it was healthy: the boot records one lost
context, so the load takes the lighter path above and later loads in the tab stay lighter like after a lost context; the
run that comes up healthy clears the marker, not the count. One console warning says so; the result has
`crashed: true` and a `reason` ending in `'; lighter after a crash'`. A device recommended desktop gets no marker (a
desktop browser does not kill a visible tab without a trace, and two tabs of one page would read each other's marker as
a crash). Every storage access is guarded (private mode). Not verified on an iPhone: Playwright's iPhone profile in
desktop Chrome only.

### Bench harness and the page contract

`createBenchHarness(engine, { poses, settings, after, quiet })` (`src/core/Bench.js`) creates `window.__sample`: `pose(id)` stops the loop, places the camera,
runs the sample's `after` (culling, LOD partitions, atmosphere) and `quiet` (particles off, exposure frozen) hooks
and renders two frames with dt = 0; `bench(frames)` is `Profiler.benchThroughput` over `engine.renderFn` (CPU
submission + GPU execution, no vsync); `capture(scale)` reads the default framebuffer right after a render and
box-downsamples it; `diff(a, b)` gives `meanAbs / p99 / max / pctOver2 / pctOver8`; `run(plan)` crosses poses and
settings into a table. `?bench=1&size=WxH` pins the drawing buffer at pixel ratio 1.

The page contract: `harness.setReady()` sets `window.__sample.ready`; a page needs no poses for it:
`window.__sample = createBenchHarness(engine, { name: 'my-game' }).setReady();` (the starters end with it; they also
pass `quality: Q`, the resolveQuality() result, which the harness keeps as `harness.quality` and puts in `report()`). The
browser scripts in `test/browser/` (through
`test/browser/playwright.config.mjs`: `startVite`, `launchChrome`, `loadSample`, `watchErrors`) wait for it, so a page
without it fails after the timeout. How to make captures reproduce across page loads, and the measured sweeps, are in
[the design notes](docs/DESIGN-NOTES.md#measurement-protocol).

A harness given `state`, `keys` and `reset` can also be played by a script or an agent: `state()` returns the frame, the
time, the camera and the page's own values; `step(seconds, { draw: 'last' | 'all' | 'none' })` stops the loop and runs exactly
that much game time at 60 ticks a second, so the same keys give the same run on any machine; `reset()` goes back to the
start; `resume()` hands the loop back. `npx web-engine play` and `test` are built on it.

### Render interpolation

Physics runs at the fixed rate and frames arrive at a variable rate, so a frame may hold 0, 1 or more steps. Showing
the latest step makes motion judder. The engine passes `alpha` (the fraction of a step left in the accumulator) to
`update(dt, alpha)`; an object driven by fixed-step physics keeps its previous pose and blends:
position `lerp(prev, cur, alpha)`, rotation `slerp(prev, cur, alpha)`. `PoseInterpolator` (`src/core/PoseInterpolator.js`)
does it for anything with a `position` (and optionally a `quaternion`): `const smooth = new PoseInterpolator(car)`,
`smooth.save()` at the start of each fixed step (before the body moves), `smooth.apply(mesh, alpha)` in `update`,
`smooth.snap()` after a teleport. On a source without a quaternion (a `CharacterController`) only the position is
blended. The camera then follows the blended pose. Why
and what it measured: [design notes, "Render interpolation"](docs/DESIGN-NOTES.md#render-interpolation-fix-for-judder-2026-10-18).

## Physics

Two cooperating worlds, both pure JS, deterministic and Node-safe (`npm test` runs them headless):
- `PhysicsWorld` (`physics/PhysicsWorld.js`) is the **query hub**: static AABB grid (buildings, props,
  walls), heightfield ground, pluggable dynamic providers (traffic, rigid bodies), surface provider, raycasts and
  sphere casts, `supportAt`. The controllers drive on its queries: `VehicleController` (sprung body on four spring /
  damper units with anti-roll and bump stops, tyre slip model, speed-sensitive steering, boost, thruster flight,
  landing / impact events; parameterised by a spec object; see "Vehicle model" below) and
  `CharacterController` (kinematic capsule, see "Animation, input and camera").
- `DynamicsWorld` (`physics/dynamics/`, 0.6.0) is the **unified XPBD rigid-body solver** (Müller, Macklin et al.
  2020, substepped position-based dynamics with velocity-level restitution and friction), plugged into the
  PhysicsWorld through `attachToPhysicsWorld(dyn, physics)`: every alive non-static body appears to the query hub as
  a `kind: 'rigid'` box record (pooled, allocation-free), so the car and the character collide with crates without
  knowing the solver, and the solver reads the PhysicsWorld's static boxes and heightfield as its static world.
- `new PhysicsWorld({ heightfield, groundLevel, surface })`: `heightfield` is `{ heightAt(x, z, y) }` or `(x, z, y) => height`
  (without one the ground is flat at `groundLevel`, default 0). Static boxes: `physics.addStaticBox({ center: [x, y, z],
  size: [w, h, d], kind })` (like a `BoxGeometry(w, h, d)` at `center`), `addStaticBox({ min, max, kind })`, or the
  positional form `addStaticBox(minX, minY, maxX, maxY, minZ, maxZ, kind)` (x and y pairs first, then z). Shape
  builders for `DynamicsWorld` bodies (`boxShape(hx, hy, hz)`) take half extents.

### DynamicsWorld (0.6.0)
Modules under `src/physics/dynamics/`, each independently testable (`test/dyn-*.mjs` in `npm test`):
- `state.js`: the shared data layout — `BodyStore` (structure-of-arrays Float64 state indexed by a dense body id:
  pos / quat / prevPos / prevQuat / vel / angVel (world) / invMass / body-frame inverse inertia tensor / forces /
  type / flags / layer / mask / aabb / sleep / kinematic target), `ContactBuffer` (normal from a to b, depth > 0 =
  penetration, negative = speculative, persistent feature `key`, warm-start `lambdaN / lambdaT`), `pairKey`,
  `WORLD_BODY`.
- `shapes.js`: `sphere / capsule / box / convex (hull via three's ConvexHull, re-centred, `offset`) / trimesh
  (static, median-split BVH) / compound`, with `inertia`, `aabb`, `support`, `project` as allocation-free scalar
  methods (every shape shares one hidden class).
- `broadphase.js`: dynamic AABB tree in typed arrays (Box2D-style, surface-area insertion, rotations), fat-margin
  re-insertion, an incremental candidate list, pair keys radix-sorted ascending; the pair set is a pure function of
  the bodies, never of insertion history (2000 bodies: 0.06 ms per update, 10 000: 0.4 ms).
- `narrowphase.js`: closed forms for sphere / capsule / box pairs, 15-axis SAT + reference-face clipping for
  box-box, GJK / EPA + face clipping for convex pairs, one-sided trimesh triangles through the BVH, compound
  recursion, heightfield sampling under the lowest points; <= 4 points per manifold with stable feature keys and a
  typed-array persistent table carrying warm-start impulses across steps.
- `xpbd.js` + `joints.js`: the positional / angular XPBD corrections with compliance, the substep integrator
  (implicit-midpoint gyroscopic term), velocity recovery, and `JointStore` with fixed / ball / hinge (limits,
  motor, servo) / slider / distance (spring, rope) / d6 (per-axis locks, swing cone, twist) joints solved as joint
  trees by a sparse LDLᵀ elimination per pass (a 20-link chain keeps its length to 1e-6 m; Gauss-Seidel stretched it
  by 8 mm), `breakForce`.
- `DynamicsWorld.js` + `islands.js`: the hub and its step: kinematic targets -> AABBs -> broadphase -> narrowphase
  (pairs, static boxes, heightfield) -> substeps (integrate; position pass: manifold blocks with patch friction,
  swept forward then backward, then joints; velocities from positions; velocity pass: restitution, Coulomb friction,
  joint damping / motors) -> warm-start store -> islands (union-find) and sleeping -> events (`began` / `ended`
  pair lists). Public API in the file header; `addJoint` takes string or `JOINT` types; `serialize() / from()`
  round-trip bit-identically.
- `queries.js` / `bridge.js` / `debug.js`: ray / shape casts and overlaps against body shapes, the PhysicsWorld
  bridge (`attachToPhysicsWorld`, `syncKinematicFromObject`), debug line generation (`render/PhysicsDebug.js`
  draws it).
- `DynamicsClient.js` + `dynamics.worker.js`: the same API over a module Worker (command stream in a Float64Array,
  ids mirrored synchronously on the main thread, double-buffered transferable snapshots like the traffic worker,
  extrapolated `getPose`, snapshot `queryColliders`); `{ worker: false }` runs in-thread with one code path.
  Worker mode sees the static boxes it was created with and no heightfield / providers / raycasts.
Determinism: the step path uses only `+ - * /`, `Math.sqrt` and comparisons (angles through `MathDet.detAtan2`),
iterates every array in ascending index order, never a Set or Map, so Node and every browser produce the same
bits (the suites pin golden hashes). Allocation: zero retained growth per step; V8 still boxes some doubles across
function calls (~3 KB per step at 300 contacts), which is noise, not garbage pressure.

What is not there: continuous collision detection (fast thin bodies can tunnel, and destruction stays local for
the same reason: "Unified XPBD (0.9.0)"), compounds off their centroid rotate about the shape origin, and the car
treats bridged bodies as immovable walls (the character couples both ways since 0.9.0, the vehicle does not).

### Unified XPBD (0.9.0): particles, cloth, ropes, soft bodies, coupling, buoyancy, fracture, ragdolls
The rigid solver gains a particle store and a solver-plugin seam, and everything deformable is built on it; the rigid
path without `maxParticles` steps bit-identically to 0.8.0 (pinned).
- **Particles** (`dynamics/particles.js`): `new DynamicsWorld({ maxParticles, particleDamping })` owns
  `world.particles` (SoA `ParticleStore`: pos / prevPos / vel / invMass / radius / mass / flags / group, free-list
  ids with free hooks) and `world.constraints` (`ParticleConstraints`: distance, quick bending, attachment to a body
  point, one-sided tethers, body tethers; XPBD compliance, one Gauss-Seidel sweep per position iteration).
  `world.addParticleSolver(solver)` registers `{ name, beginStep, solvePositions(world, h, it),
  solveVelocities(world, h, it), endStep, serialize, restore }` plugins that run inside every substep after the
  built-in constraints (also on worlds without particles); `world.isActive(id)`, `world.particleAabb(group, out)`,
  `world.recollidePairs(ids, n)` for pairs a plugin unglued in its beginStep. Builders `Cloth.grid` (structural /
  shear / bend constraints, tethers to the pins when stretch is 0, pins by name / index / body) and `Rope.chain`.
  Serialize / from carry the store, the constraints and the plugins by name; the worker client falls back to
  in-thread with particles (no snapshot protocol for them yet). Sleeping: a body held by a loaded attachment stays
  awake only while its particle moves or the load changes.
- **Soft bodies** (`dynamics/softbody.js`): `SoftBody.lattice` (box / voxel sphere, 6 tets per cell, edge distance
  constraints + XPBD tet-volume constraints, optional global `pressure` constraint that holds the total volume to
  0.02 %), `tetrahedralize`, `SoftBody.skin` (any mesh bound by barycentric coordinates, nearest-tet rule outside),
  `VolumeConstraints` as a plugin.
- **Coupling and buoyancy** (`dynamics/coupling.js`): `ParticleCollider` (particles vs rigid bodies, static boxes,
  the heightfield and trimeshes: contacts found once per step from each group's AABB, solved every substep as
  unilateral XPBD constraints with the body's generalized inverse mass, Coulomb + static friction, two-way; a body
  carried by particles stays awake), `Buoyancy` (sample-point submerged volume per shape, buoyant force + linear /
  angular drag as per-step forces; particles by submerged fraction; `fluid.heightAt(x, z, t)` so the world's Gerstner
  `waveHeight` plugs in), `closestPointOnShape`.
- **Fracture** (`dynamics/fracture.js`, `render/Fracture.js`): `fracturePieces` (seeded plane cuts of a hull,
  adjacency tracked as contact polygons, minimum fragment fraction), `FracturedBody` (pieces as bodies glued by FIXED
  joints anchored at the shared faces, `breakForce` 15 kN + `breakStress` per area, `compliance` 5e-7 m/N so a hit
  stays local; `update()` reports and removes broken joints, `breakNear`, `impactBreak(contacts, { impulse, radius })`
  for deterministic game-side shattering), `FractureMesh` (one mesh per piece, interior material). The joint solver
  now bounds a breaking joint's rows at `breakForce` per substep, so the struck piece keeps the impulse instead of
  the whole assembly.
- **Character dynamics** (`CharacterController.attachDynamics(dyn, { pushMass, pushForce, ride })`): light
  dynamic bodies are pushed with bounded impulses (and a body that cannot yield becomes a moving wall), moving
  platforms carry the character (velocity frame switches on landing / leaving); `platformVelocity`, `pushedBody`,
  `rideBody`. Without it the controller is bit-identical.
- **Ragdoll** (`anim/Ragdoll.js`): `Ragdoll.fromSkeleton` maps a skeleton (auto by name: the procedural rig,
  mixamo / RobotExpressive) to capsules + ball / hinge joints with limits measured from the rest pose,
  `activate` from the current bone transforms, `update` drives the bones from the bodies, `deactivate` hands them
  back; `AnimationController.resync()` after writing bones by hand.

Known / deferred: no particle-particle contacts or self-collision, no CCD (fast thin bodies tunnel; a ragdoll
dropped from 3 m first contacts 5 cm deep), particles in-thread only, one Gauss-Seidel pass (stiff edges fight
rigid tets: use `pressure`; cloth corners pinched by static friction at 4 substeps), rolling spheres / capsules
gain spin on the ground (under investigation), the buoyancy scene's wave height uses Math.sin so it is bit-equal
within one JS engine only.

### Vehicle model (`src/physics/VehicleController.js`)

`new VehicleController(spec)` with a plain spec object; missing fields come from `ROADSTER_SPEC` (`resolveVehicleSpec`).
**Without a spec the vehicle is the Roadster**: an electric hypercar of 2 t and about 1 MW with a thruster flight
package. For an ordinary car use `ROAD_CAR_SPEC` (1350 kg, 4.3 x 1.8 x 1.45 m, about 110 kW rear drive, `vMax` 56 m/s,
`flight: false`: no thrusters, `mode` always `'ground'`), and tune it by spreading: `{ ...ROAD_CAR_SPEC, motorPower:
200e3, vMax: 70 }`. The full field list with comments is `ROADSTER_SPEC` in the source; the type is `VehicleSpec`.
`samples/starter-drive/main.js` drives `createCarVisual('hatchback').spec`, `ROAD_CAR_SPEC` resized to the body; `samples/miami-drive/spec.js` is the Miami demo's own spec,
checked by `test/miami-car.mjs`. Per fixed step: `vc.step(dt, controls, world)` with a controls object
`{ throttle, brake, steer, handbrake, thrust, pitch, yaw, boost }` and a `PhysicsWorld`; `VehicleInput` outputs those
values as fields and the game copies them in once per frame (`samples/starter-drive/main.js`); `vc.reset(position, heading,
world)` places it; `vc.hold = true` freezes it on the ground (countdowns) and `reset()` leaves it set.
`PhysicsWorld.setSurfaceProvider(fn)` / `surfaceAt(x, z, out)` give per-wheel `{ mu, crr, tag }` multipliers.
Balance at the limit: the tyre force is linear in the load, so with equal grip front and rear a car is neutral at the
limit and a held steer key can spin it; `rearGrip` (default 1) scales the rear's grip, and 1.1 makes the nose run wide
first while throttle, a lift or the handbrake still bring the tail out (the Miami car). Steering lock at speed is
`steerBase + steerGain * atan(L mu g / u^2) + steerSlipGain * |sideslip|`: `steerBase` is the floor at high speed (the
Miami car 0.02 rad: about the grip limit, so full key does not dart), the slip term adds lock while sliding.
Brakes: full pedal asks for `brakeDecel` (m/s^2), split over the axles by their loads, and ABS holds each axle at
`gripCap` of its longitudinal grip, `muLong` x the lateral one (a road tyre brakes and drives about 15 % harder than it
corners: `ROAD_CAR_SPEC` 1.15, the Roadster 1). Keep `brakeDecel` above `mu x muLong x g` so the top of the pedal is
ABS-limited, not brake-limited: `ROAD_CAR_SPEC` stops from 100 km/h in about 36 m (12.5 m/s^2 against ~11 of grip).
`rearBrakeRelief` (default 0.7) is cornering brake control: the rear brake limit falls by that fraction of the rear
tyres' lateral use, so full braking in a bend keeps the tail behind the car (0 turns it off, and a car braking hard in
a 0.3 g bend then swaps ends). The handbrake locks the rear wheels: they slide with `handbrakeForce` (0.8) x their grip
against the contact patches' velocity, so straight on it brakes at about 0.4 g and with steer the tail comes round.
A body from `carSpecFor` 2 m tall or more (the vans) gets light-truck tyres (`mu` 0.9, 0.84 from 2.7 m). The targets
every drivable car is held to (stopping distance from 50 and 100 km/h, the delay to full braking, straightness,
braking in a bend, cornering grip, 0-100, the handbrake) are data in `test/fixtures/drive-targets.json`, checked by
`test/drive-targets.mjs`.
Tyre outputs, written by each grounded step and 0 in the air (they change nothing in the simulation): `steerLimit`
(rad, the speed-sensitive lock the step allowed: `|steerAngle|` at full input), `slipFront` / `slipRear` (rad, the
axle's signed slip angle), `slipPeakFront` / `slipPeakRear` (rad, the slip angle of peak grip, `tan(pi / 2C) / B`,
fixed by the spec) and `wheels[i].slideHeat` (kW: load x sliding speed once a tyre is past 1.1 x its peak slip, x4
for a handbrake-locked rear wheel; 0 while it grips). `TyreFx` (render) turns `slideHeat` into skid marks (from
12 kW) and thin smoke (from 25 kW) on one `DecalTrail` and one `ParticleSystem`: `new TyreFx({ scene, atmosphere,
budget: { marks, smoke, rate }, lift })`, per frame `tyres.update(dt, car, body)`, `tyres.clear()` on a reset. A clean
corner leaves nothing; ABS and the drive-force cap mean straight braking and launches never mark either. The smoke
puffs rise about as fast as they grow, so the road does not cut them with a hard edge (there are no soft particles).
The suspension and contact model:

- Each wheel hangs from an attach point at the top of its travel along body-down and sits on its support within
  `suspensionTravel` (`wheels[i].y`, `compression`, `contact`); beyond the travel it is in the air (`wheelGaps[i]`).
  The support under a rolling tyre is sampled with the tyre radius (centre + 0.6 R ahead / behind along the velocity,
  box corners within R lift the wheel along the tyre's circle), so a kerb is climbed over several steps.
- Spring rate per corner = static load / sag (`suspensionSag` x travel), damping ratio `suspensionDamping`, anti-roll
  bar `antiRoll` x the axle rate. Forces act along body up at the contact points and give the body pitch / roll
  torques about the CG (`cgHeight`, `pitchInertia`, `rollInertia`); tyre forces act at the contact patches, so braking
  dives, acceleration squats, cornering leans outward; downforce is applied at the axles (`downforceFront`). Axle
  loads for the tyre model are the spring loads (the old smoothed weight-transfer terms are gone).
- `position` is still the reference point that rests at ground height at the static load; the body moves within
  +-travel of it (top speed downforce: -1 cm). Travel exhausted -> the body clamp acts as a bump stop (velocity into
  the surface removed, hard touchdowns above `hardLandingSpeed` still bounce and damage). Body points use the
  wheel-level step reference: a surface more than `stepHeight` above the wheels is an obstacle, never a floor.
- Boxes low enough to be driven onto (top within `stepHeight` of the reference) are supports, not walls, for the body
  OBB. Traffic boxes carry `vx / vz`; the contact response runs in the box's frame so a moving car shoves with its
  momentum. A piece of a straight wall (`Cutting.lineBoxes`: deck barriers, a cutting's walls, the wall kit's foot
  barrier) carries the wall's face normal `nx / nz` (`ColliderGrid.add(..., kind, nx, nz)`), and `obbVsAabb` pushes
  the body off along it unless that is more than 0.3 m longer than the shortest push (a hit on the wall's end): a
  slanted wall is a staircase of axis-aligned boxes, and pushed off along their own faces a car glancing at 5 degrees
  caught on their corners and stopped (New York's deck barriers: 9 % of its speed kept; now 92 %). A wall hit's yaw
  kick (off-centre impulse, `wallYawKick`) turns the car no faster than to the wall's line in 0.25 s (`GLANCE_T`: the
  angle between its heading and the wall over that time), so a glance leaves it about parallel to the wall (5 degrees
  at 20 m/s: 0.35 rad/s, it spun at 1.0 to 1.3 and up to 2) and a hit of 30 degrees or more keeps its full kick.
- Flight is armed by a lift input (`flightArmThrust`) and disarmed by touchdown: airborne without it is ballistic
  with auto-level only (`mode` stays `'ground'`, no hover assist); a lift tap in the air arms at once.
- `reset()` and `hold` fit the body to the plane through the supports with the wheels at static compression (no
  first-step snap when spawning on a hill).

The measurements behind it: [design notes, "Suspension & contact model"](docs/DESIGN-NOTES.md#suspension--contact-model-2026-10-19).

### Rapier plug-in contract (1.0)
The engine's own solver is `DynamicsWorld`; a Rapier (or Jolt, or any other) backend is a class with the same surface,
so that everything reading a dynamics world keeps working. What reads it, and therefore what a replacement must
provide (the header of `physics/dynamics/DynamicsWorld.js` is the normative text):
- **Readers.** `attachToPhysicsWorld(dyn, physics)` (bridge.js) publishes `dyn.bodies` to the query hub: it needs a
  `BodyStore`-shaped `bodies` (dense ids, `alive` / `type` / `flags` / `kind` / `layer`, `aabb` (6 per body, margin
  included), `vel`), or the world's own `colliderProvider` / `queryColliders(x, z, r, out)` appending the pooled
  `{ minX .. maxZ, kind, id, vx, vz }` records. `render/PhysicsDebug.js` calls `debugLines(out, max)`. `DynamicsClient`
  (the worker protocol) needs `serialize()` / `from(desc)` and reads poses as `bodies.pos` (3 per id) / `bodies.quat`
  (4 per id). `Ragdoll`, `FracturedBody`, `CharacterController.attachDynamics` and the
  particle plugins read `bodies.pos / quat / vel / angVel / invMass` by id and call the methods below.
- **Methods.** `addBody({ type, shape, position, quaternion, mass | density, friction, restitution, linearDamping,
  angularDamping, layer, mask, kind, userData, noGravity }) -> id` (stable ids, lowest free first; shapes from
  `dynamics/shapes.js`: sphere / capsule / box / convex / trimesh / compound, read through `describeShape`),
  `removeBody(id)`, `setPose` / `getPose` (positional or array / `{x, y, z, w}` forms), `setVelocity` / `getVelocity`,
  `applyImpulse` / `applyForce` / `applyTorque`, `setKinematicTarget`, `setGravity`, `addJoint(desc) -> id` /
  `removeJoint(id)` with the `JOINT` types fixed / ball / hinge / slider / distance / d6 (limits, motor, compliance,
  damping, `breakForce`, `collideConnected`), `wake` / `sleep` / `isAwake` / `isActive`, `step(dt)` (fixed dt, no
  allocation once warm), `raycast(origin, dir, maxDist, opts)` / `shapeCast` / `overlap` / `pointInBody`,
  `getGroundHeight` / `surfaceAt` passthrough to `physics`, `serialize()` / `static from(desc, { physics })`,
  `dispose()`.
- **Fields and events.** `contacts` (last step: `a`, `b`, point, normal, `depth`, `lambdaN` / `lambdaT`), `began` /
  `ended` (`{ count, keys }` pair keys `a * 65536 + b`), `stats` (bodies, awake, pairs, contacts, joints, islands, ms
  with `timing`), `time`, `stepCount`, `gravity`, `substeps`.
- **Not part of the contract.** `particles`, `constraints`, `addParticleSolver`, `recollidePairs`, `particleAabb`:
  the particle store and its solver plugins (cloth, ropes, soft bodies, coupling, buoyancy, the fracture impact
  plugin) are the XPBD solver's own and stay on `DynamicsWorld`; a Rapier world would carry rigid bodies and joints
  only, and those features would stay on the JS solver.
- **Determinism.** The `dyn-*` suites pin this solver's bits (golden hashes, 1e-9 range checks); a WASM backend with
  f32 math will not reproduce them and needs its own pins. `test/car-sim.mjs` and `test/world-build.mjs` do not
  touch the dynamics world and stay the gate for any backend.
An adapter would own a `RAPIER.World`, create its colliders from the shape descriptors, mirror every body's pose /
velocity into a `BodyStore` after each `step` (so the readers above work unchanged), map the joint descriptors to
Rapier's impulse joints, answer the queries through Rapier's query pipeline and build its `contacts` from the event
queue. Nothing in the engine imports `DynamicsWorld` by class check: the samples and the controllers only call the
surface above.

## Render

### Lighting
- Atmosphere: physically based sky, sun disc + lensflare, procedural cloud layer, height fog, time of day (hours or
  presets), moon/stars; PMREM environment refreshed on time change; emissive scaling by darkness.
- Shadows: camera-following cascaded shadow maps (2 by default, up to 4: `shadows.cascades`), texel snapping to
  stop shimmer, per-light bias; kernels `'pcf'` (three's), `'fast'` (5 hardware-compare taps) and `'pcss'`
  (blocker search + contact-hardening penumbra), switchable at runtime (`atmo.setShadowKernel`).
- **Cached shadow map** (`shadows.cache`, `src/render/ShadowCache.js`; off in the engine, on in the city kit's desktop
  tier, `?set=shadows.cache:false` / `:true` for the A/B). The near cascade (or the single map) keeps a cache of its
  static casters: buildings, walls, kits, props, bridges, ground. Every frame the map starts as a copy of the cache
  (`blitFramebuffer`: the depth, and the packed colour too under 'pcf' / 'pcss' or, under 'fast', while a receiver
  in the cache's volume has a lit material without the kernel's define, `readsPackedShadow`) and only the moving
  casters are drawn on top: the traffic and its shadow proxies, the player's car, loose props, trees (their shadow
  sways and fades with the camera), pedestrians, fracture pieces and soft meshes. A moving caster says so with
  `movingCaster(object)` (render), which puts it and what is under it on `MOVING_SHADOW_LAYER` (2); one left off is
  drawn into the cache where it stood until the next rebuild.
  - What is cached: the cascade's box widened by `margin` (0.15) of its half size on every side, at the same texel
    size (the desktop's 4096 map: a 4710 cache, about 110 MB with the depth alone, 180 MB with the colour). The box
    itself still follows the camera in whole texels, so the map is the same as without the cache; while the cache
    holds, the cascade keeps the cache's sun direction and light-space depth (`direction()`, `place()` in
    `Atmosphere._fitCascade`), and the copy is taken at the box's texel offset inside the cache.
  - When it is redrawn (`atmo.shadowCache.rebuilds`, counted by reason): `first` (none yet, another scene, switched
    back on); `box` (the box moved more than the margin, or the light's distance changed); `sun` (the light turned
    more than `sunAngle`, 0.25 degrees: until then the near cascade keeps the cache's direction, well inside the
    cascade blend's 0.8 degree test); `size` (box, map size, depth range or the kernel's need for colour changed);
    `tiles` (MapWorld attached or freed a streamed building tile or detail level whose volume the cache's frustum
    touches: `invalidate('tiles', box)`); any reason a game passes to `atmo.shadowCache.invalidate(reason, box)` when
    a static caster changes (Miami's night casters: `caster`).
  - The city kit leaves the cache out while the near map renders only every n-th frame under a low sun
    (`shadows.nearEvery` > 1, night New York and Miami): a copy every frame costs more there than it saves. Not on
    the phone tier either: its single 1024 map costs 0.23 ms in all, and Atlanta's drive ran 0.5 ms slower with it.
  - Measured (M4, desktop tier): Atlanta's bench views 1.9 to 2.4 ms faster, Chicago's 0 to 1.05, nyc-night by day
    within 0.17; Atlanta's drive the median 15.25 to 15.0 ms and the frames over 33 ms 117 to 27 a minute (CHANGELOG).
  - How it hooks into three r180 without touching a shader: it wraps `renderer.shadowMap.render`. When the cache is
    stale a proxy light draws every caster but the moving ones (castShadow off on them for that pass) into the cache;
    then three draws the light itself with the main camera's layers set to `MOVING_SHADOW_LAYER` alone, so three's own
    per-object layer test skips the static casters, and the light's `shadow.updateMatrices` (which three calls after
    binding and clearing the map, before the casters) copies the cache in.
  - Changes that follow the camera reach the cache at its next rebuild, at most one margin of travel late: a static
    caster's level of detail (buildings, the building kit's pieces, Props' instances by distance) and anything a
    distance cull shows or hides.
- Post: GTAO (half-res + denoise), bloom (threshold per time of day), FXAA or 4x MSAA by day (forward path) or TAA
  over the G-buffer path (0.7.0), filmic grade, vignette, height fog pass. Everything resolution-aware.
- Local lights: `NearestLights` (`src/render/NearestLights.js`; also re-exported from world) keeps a pool of real point lights
  (default 8) on the lamps nearest the view, or, with `mode: 'clustered'` and a `ClusteredLights` instance, pushes
  every lamp in range into the clustered list. `MapWorld` does this for its street lamps (its `lights: { clustered:
  true }` option); a game without `MapWorld` creates the `NearestLights` / `ClusteredLights` itself. Intensities are
  three's `PointLight` units (linear colour x intensity): 8 to 12 for a garden lamp (reach 12 m, decay 1.5), up to 260
  for a city street lamp (reach 48 m, decay 2); at 1 a lamp is invisible at dusk. The clustered wiring without
  `MapWorld` is five calls: [docs/HOWTO.md, "Clustered lights"](docs/HOWTO.md#clustered-lights).
- Look options (all off by default; the picture is unchanged without them):
  - `new Atmosphere({ cloudStyle: 'lit' })`: a soft cloud deck shaded by its relief toward the sun, warm undersides,
    a rim near the sun, domain-warped, three octaves ('classic' keeps the two-octave puffs).
  - `twilightKey: true | { intensity, elevation, color, fadeIn, fadeOut, scatter, soft }` (`DEFAULT_TWILIGHT_KEY`):
    from just before sunset until the sun is 9 degrees under, the shadow-casting light comes from the afterglow, low
    and warm, so a dusk scene keeps one key direction, rims and shadows. `soft` (0..1, 0 = off) is for a clock that
    runs: the light no longer jumps when the afterglow takes over, and its shadows fade by up to `soft` (Atlanta 0.7).
  - `lowSunEnv: true | { intensity, warm, below }` (`DEFAULT_LOW_SUN_ENV`): at low sun the environment light rises
    and its horizon toward the sun warms (warm fill on sun-facing surfaces, cool sky fill on the rest).
  - `streetShade: 0..1`: by day the shade is lit less blue, as between buildings, where much of its light comes off
    sunlit walls and paving; the sky keeps its colour. The city demos use 0.55. No cost per frame.
  - `PostFX({ look: { aoLit, aoTint, lift } })`: `aoLit` (0..1) keeps AO on the ambient only (pixels a light reaches
    lose it), `aoTint` colours what AO leaves (e.g. `[0, 0.03, 0.07]`), `lift` raises the floor black to a colour
    after the contrast curve (e.g. `[0.006, 0.0085, 0.011]`, about a third of it in a low-key look). Each adds its
    block to the final pass only while it is on; `postfx.set('look.aoLit', v)` at runtime.
  - `NearestLights({ poolSpot: { cosInner, cosOuter } })` puts a downward spot in each slot of the nearby lamp
    pool. The target is a child of the light and follows every reassignment. MapWorld accepts `lights.poolSpot`.
    The default pool keeps its point lights.
  - `NearestLights({ mode: 'clustered', spot: { cosInner, cosOuter, near } })`: each lamp is a spot aimed straight
    down, a round soft-edged pool on the ground that leaves the wall above its head dark. `near` (m, default 0 = off)
    is a shield at the head: the light fades in over its first `near` m below it, so the lamp's own pole and the wall
    at head height stay unlit (nyc-night uses 5 m). It is `ClusteredLights.setSpot(..., cosInner, cosOuter, near)`
    underneath: quantised to 0.25 m and packed into the decay (stored as decay + 8 x round(near x 4)), so a spot with
    a shield must have a decay below 8 (a larger decay ignores `near`).
  - `weathering(options)` (`src/render/MaterialPatches.js`): a material patch for `applyPatches` that breaks up
    walls and props in world space (no UVs, no textures): macro value / hue / roughness variation, grime rising from
    the ground (`ground: 'origin'` for props), rain streaks, dust on ledges, optional sun fading and chips.
    `GLSL_WEATHERING` is the same as a library for custom shaders, `bakeWeathering` bakes it into vertex colours and
    `weatheringAt` is the CPU twin. Recipe: [docs/HOWTO.md, "Weathered walls and props"](docs/HOWTO.md#weathered-walls-and-props).
  - World: `applyFoliageLighting(material, opts)` / `applyFoliageLightingTo(root, opts, filter)` and
    `buildTreeMeshes(..., { foliageLight })` light leaves as foliage (wrap, light through the leaves, rim, more sky),
    `buildTreeMeshes(..., { leafTint: { round: [r, g, b, weight] } })` gives a species its own leaf colour (Miami's
    broadleaf trees a muted dusk green);
    `buildTreeMeshes(..., { species: 'southeast', leaves, hero: true })` (MapWorld `vegetation`) plants the trees of
    the American South-East (willow and water oak, southern magnolia, crape myrtle, dogwood, loblolly pine, with
    their own mixes), draws the leaf regions and the dark bark from an image of baked twig cards and bark (Atlanta's
    `atlanta/trees/leaf-cards.webp`, `tools/blender/vegetation/leaf_cards.py`) and adds a hero level within 42 m.
    A crown is a dozen or two leaf masses with sky between them, each lit on top and dark below (their occlusion is
    baked into the vertex colours, with a tint per bough); a mass is a handful of boughs, a bough one folded card of the
    whole baked branch at the regular level and its seven sprays (`LEAF_SPRAYS`), each a card of its own turned out of
    the bough's plane, at the hero level. The pine's boughs are flat pads of needles in separate layers at its branch
    ends, drawn on both levels from the whole tile. The same leaves at the same size on both, cross-faded between 30 and
    42 m by complementary dither (both cast shadows). Opt-in: without these options every city's trees are as before;
    `enableFacadeDetail(createFacadeMaterials(...), opts)` gives facade windows dim rooms, street spill, panes that
    differ, roller shades and weathered curtain walls; `grime` ages the walls (soot at the foot, the ground floor a shade
    darker, rain streaks under the cornices, dirt washed down from the sills, more on some buildings than others) and
    `variety` gives each building its own shade (lighter or darker, warmer or cooler), both 0 unless asked (Atlanta 1,
    night New York variety 0.6).
    `buildings: { style: { massing: true } }` (MapWorld; the city kit sets it on the desktop tier, New York and Miami
    opt out) gives the generic
    buildings their massing in the merged base chunks: a glass tower's louvred crown band (and from 60 m a crown screen
    over the roof), its louvred plant room and recessed lobby (glass line 1.8 m in, columns, soffit), corner piers on
    towers, attic parapets under a coping that grows with them, a stone base course and, without shop fronts, glass
    doors under a canopy; MapWorld then creates the facade material with `massing` (the `FACADE_MASSING` define), which adds a louvred mechanical
    floor every 12-24 floors up a glass tower, sky occlusion baked per wall end from the neighbours' heights
    (`BuildingHeights`, MapWorld builds it; walls hidden by a neighbour as tall are not built) and rain streaks under
    sills and ledges. Near the car (the detail cells' near level, appended to the near walls mesh with the
    `FACADE_RELIEF` define; the shadow passes draw only the walls) every street front has depth as geometry by facade type: fins, sunshades, spandrel bands, egg-crate grids, precast
    piers and ledges, brick piers, balconies, steel columns; buildings named parking, deck or garage are open decks
    with parked cars; houses get porches. A relief box folds into its wall before it is a pixel and a half thin.
    Roofs over 15 m carry a plant screen, a bulkhead and cooling towers (`opts.roofKit` can replace each by name),
    houses a gable or hip roof and a chimney. With the building kit the roof plant is its models (HVAC, lift
    overruns, bulkheads, hatches, water tanks, antenna masts, skylights) and `roofLine` breaks a low or mid-rise's roof
    line seen from the street: a stair bulkhead from 3 floors and a lift overrun from 5 just behind the longest street
    wall, a water tank on some pre-war roofs, a mast on some 45-85 m towers, and on masonry walls the parapet raised
    over the middle (a panel, sometimes stepped) or at the two ends, with its coping (seeded by hash: the building's
    other draws keep their values; its pieces never stand in each other). Bulkheads and lift overruns are the
    building's masonry, a shade darker than its walls (its brick on brick buildings, the kit's '-brick' pieces, else
    its walls' colour), with a coping, a steel door under a hood and louvred vents; air handlers and cooling towers
    are galvanised grey with darker grilles. Style `walkupEscapes` gives pre-war stone and stucco walk-ups fire escapes too,
    `entrances` (with kit 'upper') the kit's stoop or door on a building without a shop front, `frontages` its ground
    floors on the walls the game does not dress itself.
    Which of the kit's designs a building wears is `KitMix.js`: tables of weights by facade style, wall (brick, stone,
    stucco) and age for its windows, cornice, string course, crest, projecting bays, balconies, spandrel panels, awnings
    and entrance, a shop family (timber, aluminium, steel, deco, arches) with its paint, tenants of one to three bays
    with one door each. A building draws once per list by hash, so one design runs over a whole front, and a design
    that does not fit the opening is left out. A street wall without a shop gets a ground floor by use and age (`KIT_MIX.base`:
    a rusticated stone or brick base with barred windows, a lit lobby, planters, loft windows), with a service bay or a side
    door here and there. Style `kitMix` weighs them for a city
    (`{ 'win-tripartite': 2.4, 'cornice-corbel': 0 }`; the demos' in `samples/chicago-drive/kit-mix.js`), and the pieces of one
    city's streets (`KIT_LOCAL`) are drawn only where it asks for them. `KitDress.js` places what stands out: crests and
    balustrades, bays, pilasters and brick piers, fire connections, meters and vents, galleries, planters, menu boards and café tables (with colliders; never on the
    carriageway). A glass tower gets a curtain wall (`KIT_MIX.curtain`: a piece a panel on its lowest eight floors, over them one of
    two bays by four floors), a lobby with doors and columns, and blades round its top; a tall slot a spandrel a floor
    (`KIT_MIX.slot`), a band between ribbon windows a face (`KIT_MIX.band`; all in `KitTower.js`). The glass stays the engine's. A house under a pitched roof has its walls cut up to the eaves,
    windows from `KIT_MIX.house`, a door, a porch, gutters, vents, dormers or a garage (`KitHouse.js`). A wall round the corner from
    a street front that shows down a gap (`sideWall`) gets plain windows, back doors and services (`kitAlley`).
    See a change on a whole street in seconds: `/dev/building-kit.html?mix=cornice-corbel:3` (`&kinds=towers`, `&kinds=houses`). The base course, a tower's base band and entrances are near-level relief.
  - With `style.massing` a pane mirrors its street: the sky over the roofs opposite, under them walls and windows at the
    neighbours' height and distance (`skyAt`, per window `WinBuf.add`'s `sk`), sunlit by day, lit at night.
  - Facade windows are band-limited for TAA: a window's edges, a blind's hem and a curtain wall's mullions,
    spandrels and floor lines are box-filtered over the pixel (`fPulse`, `fAbove` in `Buildings.js`'s GLSL), the
    room's light is weighted by the glass's share of the pixel (the data texture's mip-mapped alpha), and windows under
    a few pixels glow with their building's mean (lit share, colour) instead of one room picked per pixel. A
    patcher that changes how rooms are lit (nyc-night's `facades.js`) replaces the means too.
    `test/browser/flicker-move.mjs` measures the flashing with the camera moving (investigation, not in a check).
- The demos turn these on in their default look, the open look (nyc-night, miami-drive; the owner's choice on
  2026-11-17): a brighter, two-temperature grade (more exposure, cooler shade against warm lamps, a small lifted
  black) that stays inside the look gate in `test/browser/smoke.mjs` (neither dark nor blown out, warm lamps against
  cool shade, no colour cast). `?look=low` gives the earlier low-key grade of the same scene (dark mean, nothing
  clipped, one warm hue family), which the gate checks only for a black or blown-out frame.
- Moonlit scattering (opt-in, `new Atmosphere({ moonScatter: amount })`, default 0 = off): at night, while the moon
  is the shadow-casting light (`lightDir = moonDir`), the post fog's forward-scatter glow (`fogParams.sunScatter`,
  otherwise 0 at night) is `amount`, and `atmo.scatterDir` / `atmo.scatterColor` follow the moon (`moonDir`,
  `moonColor`). PostFX's fog glow and the volumetric pass read those fields (falling back to `sunDir` / `sunColor`),
  so with `volumetric` on the pass marches moonlight shafts through the cascades that follow the moon, coloured
  `moonColor * moonIntensity`. Without the option both fields ARE the `sunDir` / `sunColor` objects: output
  unchanged, and by day nothing differs with it either (`test/volumetric.mjs`). nyc-night sets `moonScatter` (0.35
  desktop, 0.2 mobile).

### Render pipeline (0.7.0): G-buffer, TAA, clustered lights, cascades, GPU particles
Two paths, chosen per `PostFX` instance; the forward path is the default and renders bit-identically to 0.6.0.
- **Forward** (`gbuffer: false`): ScenePass (4x MSAA HDR R11G11B10F + depth) -> Exposure -> AO -> Bloom -> Final
  (FXAA when MSAA is off: above `msaaMaxPixels` or by night).
- **G-buffer** (`gbuffer: true`): the scene pass renders into a 3-attachment MRT target (`render/GBuffer.js`:
  colour R11G11B10F, normal RGBA8 = octahedral view-space normal + roughness + metalness nibble / flags, velocity
  RG16F in UV units) with `samples: 0` (MSAA + MRT would resolve every attachment and depth per attachment), then
  Exposure -> AO -> **TAA** (`passes/TAAPass.js`: 5-tap Catmull-Rom history, YCoCg variance clip, velocity
  reprojection for objects that wrote one, depth reprojection otherwise, blend 0 on disocclusion / off-screen /
  noHistory) -> Bloom -> Final, with Bloom and Final reading `postfx.colorSource`. `aa: 'auto' | 'msaa' | 'fxaa' |
  'taa'` ('auto' = today's rule forward, TAA with the G-buffer); `CameraHistory` jitters the projection (Halton
  16) and publishes the unjittered / previous view-projection to every pass and to the G-buffer uniforms.
- **Writing the G-buffer** is a global chunk patch under the per-material define `ENGINE_GBUFFER` (the
  `shadowKernel.js` pattern): declarations in `clipping_planes_pars_fragment`, captures in `normal_fragment_maps` /
  `roughnessmap_fragment` / `metalnessmap_fragment`, the writes in `dithering_fragment`, the velocity varyings via a
  `project_vertex` tail. Materials that replace those chunks append the exported tails (vegetation, impostors,
  water, buildings do). Blended / unlit / non-mesh materials write zeros to the extra outputs (`ENGINE_GBUFFER_ZERO`;
  on ANGLE/Metal that is faster than narrowing the draw buffers, which ends the render pass); an `autoSync` hook
  classifies materials on their first draw so nothing disappears from the MRT target. Velocity sources: instanced
  objects through `InstancedPool({ velocity: true })` (previous-matrix attribute), moving meshes through
  `postfx.track(mesh)` (a unique material + previous model-view uniform; `postfx.trackPool(pool)` for pools), both
  kept by PostFX and replayed whenever the G-buffer is rebuilt, everything else camera-only; skinned meshes get
  model-matrix velocity. The trees' wind (`VegMaterials.js`) writes its own motion: the sway and flutter at this
  frame's wind time and at the time of the last frame drawn (`uTimePrev`, rolled on the first tree draw of each
  G-buffer pass, so a frame drawn again at dt 0 has none), so TAA follows a swaying leaf instead of clipping its
  history every frame.
- **Clustered lights** (`render/ClusteredLights.js`): a CPU froxel grid (16 x 9 x 24 exponential slices) assigns
  point / spot lights (`maxLights`, default 1024) to cells, uploaded as one RGBA32F light texture and one RGBA32UI cells + index
  texture (+2 texture units); a global `lights_pars_begin` / `lights_fragment_begin` patch under `ENGINE_CLUSTERED`
  loops over the fragment's cell and calls three's `RE_Direct` with the stock attenuation, so 8 clustered lights
  render pixel-identically to 8 real `PointLight`s. No shadows on clustered lights (real three lights keep theirs).
  `NearestLights({ mode: 'clustered', clustered })` pushes every lamp within `clusteredRange`. Spots:
  `cl.setSpot(i, x, y, z, range, r, g, b, decay, dx, dy, dz, cosInner, cosOuter, near = 0)`; `near` (m, 0.25 m steps)
  fades the light in along the axis over its first `near` m (a luminaire's housing: the pole beside the head stays
  dark) and needs decay < 8.
- **Stored light for baked regions** (`render/LightVolume.js`; unfinished, a trial: what is proved and what is
  not is in [docs/LIGHT_VOLUME.md](docs/LIGHT_VOLUME.md)): inside a baked box the lit built-in materials take their indirect
  light from a 3D texture of points in the air (8 bytes a point: the sky five of its sides see, three components of
  the light the surroundings send back by the hour), in place of the hemisphere light and the environment's diffuse
  part; the environment's mirror part is kept only where the mirrored ray would see sky. A `MapWorld` option,
  `lightVolume: { regions: [BASE + 'atlanta/light/peachtree'], tier: 'desktop' | 'mobile', edge: 32 }`
  (`world.lightVolume`; up to four boxes): the module is loaded only then (it is not in the render layer's index), its
  code goes into three's light chunks before the materials compile, its files (`<region>-<tier>.json` and the data
  file that names) are fetched at the first played frame, and until they arrive, outside the boxes (a blend over
  `edge` metres) and at night the light is the engine's own. `world.lightVolume.enabled = false` switches it off live.
  A material with its own stand-in for sky occlusion tests `#ifdef ENGINE_LIGHT_VOLUME` and scales it by
  `1.0 - engineLvK` (the facades' canyon term in `world/Buildings.js`). The files are made by
  `tools/checks/light-bake.mjs` (docs/CHECKS.md) and must be baked again when the region's streets, buildings or
  trees change. In the demos: Atlanta with `?pilot&light` only, until it has passed its check against the reference.
- **Cascades and PCSS** (`shadowCascade.js`, `shadowKernel.js`, `Atmosphere`): `shadows.cascades` 1-4 (middle
  cascades `sunMid` / `sunMid2` between the near `sun` and the far `sunFar`, round-robin map updates), `kernel:
  'pcss'` (8-tap blocker search on the packed map, penumbra from receiver - blocker, 12-tap rotated compare disc),
  `atmo.shadowCascadeInfo(out)` for later passes (volumetrics in 0.8.0). 'pcss' binds two texture units a cascade, so
  a material keeps 16 - 2 x cascades for its own maps, the environment and clustered lights (10 at 3 cascades; at 4
  'pcss' falls back to 'pcf'): the city ground (`Shore.js`) reads its three land photos from one array texture.
- **GPU particles** (`render/GpuParticles.js`): the `ParticleSystem` API (same `spawn` / `emit` / `update`) over
  `GPUComputationRenderer` ping-pong textures, 65k particles, deterministic slot assignment, optional depth-buffer
  collision.
- **Temporal upscaling** (`renderScale` < 1, TAA only, default 1): the scene and the passes before TAA run at the
  drawing buffer x s and the TAA resolve upscales; `postfx.set('renderScale', s)` changes it live and keeps the TAA
  history (no pop). The demos start at 1; adaptive resolution (`Engine`, `renderScales` + `onRenderScale`) steps
  it down to 0.87 and 0.75 before it lowers the pixel ratio, so the canvas and the output size stay put. At 0.87 and
  0.75 a still view flickers within `test/browser/flicker.mjs`'s budgets (the `TAAPass.js` header has the numbers;
  [design notes](docs/DESIGN-NOTES.md#from-render-pipeline-070-the-measurements-enginemd-lines-128-179-at-d959298)
  has the first measurements).
- **Velocity for TAA and motion blur.** `postfx.track(object3d)` gives a moving mesh per-object velocity. A material
  shared with other meshes is cloned for it, with a one-line `[GBuffer] track()` console note (info, not a warning;
  `track(obj, { clone: true })` skips it); nothing else needs doing.

### Render pipeline (0.8.0): screen-space reflections, volumetrics, water refraction, lens passes, LUT
Five opt-in stages on top of the 0.7.0 pipeline, composed by `PostFX` in the order Scene -> Exposure -> AO -> **SSR**
-> **Volumetric** -> TAA -> **MotionBlur** -> **DoF** -> Bloom -> Final (`postfx.colorSource` is the output of the
last enabled pass of TAA -> MotionBlur -> DoF, read by Bloom and Final). Every option is off by default and the
default output is byte-identical to 0.7.0: the new GLSL lives under defines that are absent by default (`FINAL_SSR`,
`FINAL_VOLUMETRIC`, `FINAL_LUT`, `TAA_SSR`), pinned by sha1 in `test/postfx-options.mjs`. `npm run smoke` holds
no stored pictures (it asks two captures of a pose in one run to hash equal); only `npm run perf` compares poses with
golden pictures, kept only on the reference machine (`bench/README.md`); `test/browser/feature-matrix.mjs` draws every option on the GPU.
All knobs are live through `postfx.set(path, value)` / `postfx.get(path)`
(`'ssr'`, `'ssr.<option>'`, `'volumetric'`, `'volumetric.<option>'`, `'motionBlur'` (0 removes the pass),
`'motionBlur.<option>'`, `'dof'` (null | true | options), `'dof.<option>'`, `'lut'`, `'lut.strength'`,
`'ao.normals'`); passes that need the G-buffer (ssr, motionBlur, `ao.normals: 'gbuffer'`) throw without
`gbuffer: true` and are rebuilt whenever the G-buffer is, volumetrics need an Atmosphere.
- **Screen-space reflections** (`passes/SSRPass.js`, `ssr: { scale 0.5, maxPixels, steps 24, refine 4, maxDistance
  80, thickness 0.4, thicknessScale 0, maxRoughness 0.5, edgeFade 0.1, jitter false, metalTint true }`): a
  perspective-correct screen-space march on the scene depth from the G-buffer normal, bisection refinement, the
  current frame's colour at the hit; the output is PREMULTIPLIED (rgb = reflection * w, a = w, w = hit confidence *
  the Fresnel / env-BRDF specular share * edge / roughness / distance fades), composited as `col * (1 - a) + rgb`
  inside the TAA resolve (every 3x3 tap, so the variance clip keeps the reflection) or in the final pass when TAA is
  off. The G-buffer has no base colour, so the specular share of metals is a heuristic (capped so a pixel never
  reflects more than it renders; an F0 nibble in the G-buffer is a 0.9.0 item), and there is no roughness blur: a
  mirror-sharp hit fades out between roughness 0.3 and 0.5. `jitter` is off because the TAA hook composites one
  reflection sample into all nine taps, so a jittered march cannot converge through the clip box.
- **GTAO on G-buffer normals** (`AOPass({ normals: 'gbuffer' })`, `ao.normals`): one normal fetch replaces the
  nine-tap depth reconstruction and normal maps feed the AO; the image changes (and can show dark fringes on
  normal-mapped grazing surfaces), so it stays opt-in.
- **AO before the TAA resolve** (`taa: { ao: true }`, `postfx.set('taa.ao', v)`; off by default, the city demos'
  desktop tier turns it on): the resolve multiplies every current-frame tap by the AO, with the final pass's rules
  (bright pixels keep their energy, `look.aoLit`, `aoTint`, the depth-aware upsample), and the final pass skips its
  own, so the AO of each jittered frame accumulates with the colour. Laid on the resolved frame from this frame's
  jittered depth it alternated with the jitter at every silhouette (leaves, kerbs, poles): nyc-night standing still
  at scale 1, avenue 0.391 -> 0.318 mean second difference and 43.2 -> 33.0 flashes, square 0.374 -> 0.319 and
  46.5 -> 40.9. The default resolve text is unchanged (`TAA_AO_FRAGMENT`, `TAA_UPSCALE_AO_FRAGMENT` are derived).
- **Volumetric sun light** (`passes/VolumetricPass.js`, `volumetric: { scale 0.25, maxPixels, steps 16, maxDistance
  400, g 0.55, density 1, temporal true, blend 0.9, jitter true, intensity 1 }`): a quarter-resolution march through
  THE SAME medium the final pass fogs with (the atmosphere's haze + mist exponential layers, `density` scales it),
  accumulating the sun's single scattering (Henyey-Greenstein phase, transmittance from the closed-form optical
  depth, visibility from the cascade shadow maps: compare-mode depth textures for 'fast' / 'pcss', packed maps for
  'pcf', the same cascade walk as `shadowCascade.js`), temporally accumulated with the camera history (2x2
  depth-aware disocclusion). Output RG16F: r = in-scatter per unit sun irradiance, g = linear depth; the final pass
  adds `sunColor * sun.intensity * intensity * upsample(r)` after the fog and drops the analytic sun-glow term. The
  units are physical: in thin haze (optical depth ~0.08 over 400 m) and in air shadowed by walls the shafts are
  faint by construction; `density` and `intensity` are the look knobs.
  Past the far cascade box (260 m by default) the air counts as lit. At night the pass is dark unless the
  Atmosphere's `moonScatter` is on: then it marches the moon (see "Lighting").
- **Water refraction** (`world/Water.js` `createWaterMaterial({ refraction })`, `MapWorld({ water: { refraction:
  false } })`, `world.setWaterRefraction`, `render/SceneCopy.js`): `SceneCopy` copies the bound scene target's
  colour + depth into a half-resolution RGBA16F + R32F pair right before the water draws (its `onBeforeRender`, one
  copy per frame shared by every attached mesh, the target / viewport restored as three's own Reflector does), and
  the water samples it with a slope-driven uv distortion, Beer-Lambert absorption by water depth, murk toward the
  body colour and depth foam at pilings and walls. It needs a single-sampled scene target (the G-buffer path or
  `aa: 'fxaa'`: an MSAA target resolves only at the end of the frame), skips with one warning otherwise, and the bay
  has no floor, so open water reads as full murk and the effect shows along seawalls, piers and boats.
- **Motion blur** (`passes/MotionBlurPass.js`, `motionBlur: strength | { strength 1, maxBlur 24, tileSize 20,
  samples 8, shutter 0 }`): McGuire 2012 tile-max / neighbour-max / reconstruction on the G-buffer velocity (camera
  reprojection where nothing wrote one); a static frame is an exact pass-through; `shutter` (seconds) makes the
  streak length frame-rate independent.
- **Depth of field** (`passes/DoFPass.js`, `dof: { focusDistance 12, focalLength 50, fStop 2, sensorHeight 24,
  maxCoC 12, scale 0.5, samples 24, nearBlur true, stableDepth false }`, `circleOfConfusion()`): a signed thin-lens
  circle of confusion from the depth, half-resolution far / near gathers (Vogel disc; the near field dilated so it
  spreads over sharp objects), full-resolution composite; in-focus pixels are an exact pass-through.
- **3D LUT grading** (`render/Lut.js`, `lut: { texture, size, strength 1 }`, the Assets `lut` value from a `.cube`
  file): applied to the sRGB output before grain / dither; `identityLut` / `lutFromFunction` / `lutLookup` for tests
  and procedural grades (`samples/public/luts/` has `warm.cube`, `bleach.cube` and `identity.cube`).

### Textures (PBR sets, KTX2)

`src/render/TextureSets.js` loads photo-scanned PBR sets (`diff` / `nor_gl` / `rough` / `ao` JPGs in one folder per
set id, optional `.ktx2` twins) listed in a `manifest.json`, with procedural fallbacks so a missing file never breaks
a game. In this repository the sets live per demo: `samples/public/miami/textures/`, `samples/public/miami/road/`,
`samples/public/nyc/textures/` (each folder has its `manifest.json` and `CREDITS.md`), served at
`${import.meta.env.BASE_URL}miami/textures/` and so on.

- `loadTextureSet(id, { renderer, base, manifest, maps, basisPath, quiet })` -> `{ map, normalMap, roughnessMap,
  size }` (plus `aoMap` when `maps` asks for it), or null. `id` is the set's folder name (the manifest entry's `id`,
  for example `leafy_grass`) or its role key (`grass`); the id wins when both match. A manifest that lists neither
  gives null and a `console.warn` naming what it has; without a manifest a missing albedo file warns with the URL
  tried (`quiet: true` silences both). `base` is the folder URL ending in `/`; the default, `${BASE_URL}textures/`,
  does not exist in this repository, so pass it. `size` is metres per tile (from the manifest). Never throws. Types:
  `TextureSetOptions`, `TextureSetResult`.
- `loadTextureManifest(base)` -> the manifest or null (warns once per folder that cannot be read).
- `TextureSets.configure({ base, basisPath, maxAnisotropy, ... })` sets the defaults for later calls. KTX2 needs the
  Basis transcoder; the default `basisPath()` is `${BASE_URL}basis/`, which does not exist here either; Miami ships
  it at `samples/public/miami/basis/` (pass `basisPath` to `loadTextureSet` or `TextureSets.configure`). Without a transcoder the JPGs load.
- `makeTextureArray(renderer, sets, opts)` packs several sets into two RGBA8 `DataArrayTexture`s for shaders that
  index a layer (the building facades).
- `TextureSets.stats` and one `[TextureSets]` console line per load wave report the path (ktx2 / jpg / procedural),
  bytes and timings. `?ktx2=0` forces JPGs.

`tools/fetch-textures.mjs` downloads Poly Haven sets and writes a manifest; `tools/compress-textures.mjs` writes the
`.ktx2` twins and copies three's transcoder ([tools/README.md](tools/README.md)). The codec choices and their measured
cost are in [the design notes](docs/DESIGN-NOTES.md#textures-pbr-sets-ktx2).

### Materials synthesised at load (`render/MaterialSynth.js`)

A texture-array layer with no photo set is otherwise painted in JS at 256 px and nearest-tiled up to the array's size:
bricks half a metre long, concrete in visible squares. With `TextureSets.configure({ synth: true })` a fragment shader
draws each such layer at the array's own size instead, from the tile's size in metres: modular bricks with their
joints, precast panels with reveals and tie holes, granite slabs, board-formed concrete, a felt roof, stucco, lap
siding, corrugated sheet, slate, each with the normal its height implies, roughness and AO (the kind by the set's role,
else its painter's kind). The texels are read back into the same arrays, so the materials, the compressor and the frame
cost are unchanged and nothing is downloaded. Tintable sets are scaled to the photo sets' neutral mean (sRGB 200) by a
128 px pass drawn with the full size's texel widths. Chicago, which downloads no photo sets, has it on by default on
both tiers; the city pages' `?synth=0` paints the layers in JS instead, `?synth=1` turns it on elsewhere. Checked by
`test/browser/texture-compress.mjs` (two layers drawn, sized, not blank, the tinted one at the neutral mean).

### Micro detail near the camera (`render/MicroDetail.js`)

A texture made for a surface at driving distance runs out up close: a sidewalk is a smooth grey a metre from the
camera, a lawn a green blur, a trunk's bark a painted picture. MapWorld's `micro` option adds the millimetres within a
few metres, with nothing downloaded: one 4-layer texture array (512 px a layer, about a millimetre a texel) is drawn on
the GPU at load by MaterialSynth.js (`synthMicro`; kinds `grain`, `blades`, `bark`, `wood`) and read by the surfaces'
own shaders:

- **grain** (sand, aggregate stones, bug holes; 0.5 m a repeat): the walk, the concrete and the building kit's
  stone, brick and concrete (painted and dark metal weaker), all by the world position seen along the normal's main
  axis (a stretched kit piece's own sheet is stretched), and the facades (`vWuv`; corrugated metal at 0.3);
- **grass** (a mown lawn's blades from above, a few dry ones tinted straw): the park lawns and the verge's grass (the
  ground shader's `gGrass` share);
- **bark** (fibres along the trunk, fine cracks, a few flakes): the trees' trunks and limbs (`vLeaf < 0.5`), across a
  fifth of the way round each bark strip of the vegetation atlas;
- **wood** (late-wood lines, pores): the facades' lap siding, along the boards, and the kit's timber.

Each pixel fades it by its footprint (`uMicroF`: full up to 4 mm a pixel, none from 9 mm, the geometric mean of the
pixel's two sides, from the view position's screen derivatives), so a far pixel reads nothing and draws as before.
Each layer's albedo is divided by its local mean, so no dark patch repeats and the far colour stays. Everything else
is inside the branch on that fade: the world plane the surface faces (from the view position; the camera's place
within its metre, so kilometres from the origin nothing is lost to float precision), one `textureLod` read with the
mip level from the same footprint, the albedo factor, roughness by the second value, the normal bent along the plane's
axes (a material with a uv of its own: in a frame made from screen derivatives, no tangents; the G-buffer's normal
follows). Work left outside the branch is paid by every pixel of the city: the first version, which had most of it
there, cost New York's avenue about 0.3 ms more. `microDetail(micro, { layer, uv, strength })` is the same as a patch
for `applyPatches` on any standard material; `GLSL_MICRO` (`microPx`, `microFade`, `microAt`, `microGloss`,
`microPlane`, `microBend`) for a shader of its own. The city demos turn it on on the desktop tier; `?micro=0` leaves
it out (nothing made, the shaders as before), `?micro=1` adds it on the phone tier. `tools/checks/micro-layers.mjs`
draws the layers; `tools/checks/street-shots.mjs --aim` takes the near pictures (docs/CHECKS.md).

Cost, on against off in one page with the order alternating (an M4 at the bench size, two runs a view): New York's
avenue 0.10 to 0.15 ms of 13.8, every other desktop bench view between 0 and 0.13 ms; 5.3 MB of GPU texture, 30 to 50
ms at load, no download; the phone tier's JS heap read the same with and without. The lawns' hard edge and the size of
the bark's own plates are not this layer's: it adds to a surface, it does not reshape one.

### The street surface as a shape (`world/RoadRelief.js`, `world/RoadPieces.js`)

A road drawn as a painted plane looks flat from the chase camera however good the paint. MapWorld's
`roads: { relief: true }` adds depth near the camera, with nothing downloaded (docs/WORLD_STANDARD.md section 10,
figures in `SURFACE` and `PIECES` in `standard.js`):

- **In the road material** (`RoadRelief.js`, the define `ROAD_RELIEF`; nothing is compiled without it): lips at the
  patches, trenches and cuts the surface already draws and where the asphalt meets the gutter pan; the street's fall
  from crown to gutter in the normal; a damp line or silt at the kerb's foot; and one relief layer (2 m a repeat, 512
  px, a phone 256: normal, height, a pothole field) drawn on the GPU at load by MaterialSynth.js (`synthRelief`, kind
  `ravel`). The layer shows where a street fails (the gutter seam, the wheel paths of an old section, an old patch's
  edge), as dark cracks, settled blocks and small potholes. It is read once per pixel at the mip of the pixel's long
  side and not at all past the fade (MicroDetail's lesson), so it does not shimmer at speed. The detail tier
  (`ROAD_RELIEF_FULL`) finds a pothole's floor along the view ray; the phone tier has no parallax.
- **As placed pieces** (`RoadPieces.js`, `world.pieces`): manhole covers (lid, frame, collar of patched asphalt,
  standing a few millimetres proud), water valves and kerb inlets (a grate in the gutter, a hood over the kerb with a
  dark throat), and with `ground: { litter: true }` leaf drifts and loose leaves under the street trees and grit
  before the corners. Generated meshes in one `CulledBatchedMesh` (one draw call), one material whose iron pattern and
  grate bars are drawn from the piece's own metres, each instance shown within its type's distance. With the relief
  on, Props leaves out its flat manhole and drain decals and the road shader its lane covers.
- **Order independent.** `place()` decides every piece by `placeHash(x, z, salt)` of its own position, never by a
  shared random stream or the order roads are visited in (see "Sectors"): a part of the map places the same pieces
  whatever was placed before it.
- `ground: { worn: true }` chips the kerbs' arrises in the walk material (detail tier).
- **A concrete freeway** (WORLD_STANDARD 10.1) gets the same treatment from its own parts. In the material
  (`RELIEF_SLABS`): the sawn joints as grooves with stained concrete beside them (the stain carries the slabs' rhythm
  up the road, the joints along the lane lines keep the lanes apart between two dashes), slabs cracked and sealed, with
  a corner broken off or a joint's edge patched in asphalt, the oil band down each lane in place of dark wheel paths,
  the slabs' edge over a cracked asphalt shoulder, a deck as one pour from barrier to barrier, a raised marker in every
  gap of the lane lines at every distance a pixel holds one. As pieces: a deck's expansion joints (steel finger plates
  between concrete headers, a lane's length each, at the deck's ends and every 32 m; they sit at the deck's own
  height and slope, from the road list's `hs`), a grate in the right shoulder now and then, and with
  `ground: { litter: true }` what the traffic sweeps to the edges and into the gores (`net.goreRows`), only where the
  pavement ends at that edge (`net.segHash` / `deckHash`).

Three freeway faults are fixed for every city, relief or not (RoadMaterial.js, RoadNetwork.js): a ramp on a concrete
freeway is asphalt from edge to edge (its lane was pale concrete between two black strips), a freeway's lane lines are
15 cm wide and on concrete sit on a black band that runs on behind each dash, and a slab's tone stays within 15 % of the mean (tiles of another
shade without readable joints, and tar lines from barrier to barrier, looked like seams between pieces of road).

Under an even light (a street in the buildings' shade) a normal alone does not read as depth: the cracks and the pits
carry it in their colour, the pieces in their outline. Close pictures of every kind of piece:
`tools/checks/piece-shots.mjs`; what it costs at a view: `tools/checks/view-cost.mjs` (docs/CHECKS.md).

### Textures compressed at load (`render/TextureCompress.js`)

Most of a city's texture memory is made in the page: the facade arrays packed from the photo sets, the window
layers, the tree and impostor atlases, the livery and sign atlases, the kits' JPG sheets. No tool can ship those
compressed, so a fragment shader encodes them into GPU block formats under the loading screen (one 4 x 4 block per
texel of an integer render target, every mip level, read back once) and each texture becomes a
`THREE.CompressedTexture` in place: the materials and uniforms that hold it keep working.

- Formats per device (`compressFormats(renderer)`): **BC** where `WEBGL_compressed_texture_s3tc` and its sRGB twin
  are exposed (desktops, Apple silicon Macs): BC1 for colour (4 bits a texel), BC3 with an alpha (8), BC5 and BC4 for
  one or two data channels (with `EXT_texture_compression_rgtc`). **ETC2 / EAC** where only
  `WEBGL_compressed_texture_etc` is (phones: core in OpenGL ES 3.0): ETC2 RGB (4), ETC2 + EAC alpha (8), EAC RG11 and
  R11. BC wins where both are listed: ANGLE on a desktop GPU lists ETC2 but decompresses it to RGBA8. ASTC is not
  written (every device with ASTC has ETC2 too).
- The owner of a texture marks it with what its channels mean, `markCompressible(texture, 'rgb' | 'rgba' | 'rg' |
  'r')` (or `markMaterialMaps(root)` for a loaded model's materials), and the game calls `await
  compressTextures(renderer)` once before its first frame; nothing is queued while `TextureCompress.options.enabled`
  is false. Sizes must be multiples of 4; a texture cannot be redrawn after it is compressed.
- Earlier than that, `compressTextures(renderer, { only })` takes some of the marked ones while the load goes on: a list,
  or `'images'` (those from image files); `MapWorld.load` does it with the photo arrays and the kits' sheets. Calls
  queue (`options.early: false`, a city tier's `textures.compressEarly`: all is left to the last call, as Miami has it);
  `TextureCompress.stats` adds them up; `more: true` says another call follows (the last one ends the worker and
  writes the console line). With `options.worker` (the city demos' desktop tier; BC only) a worker
  with a small WebGL context of its own encodes the arrays and the images, so the main thread neither uploads their
  texels nor waits for the blocks (`textureCompress.worker.js`, the same encoder, the same blocks; `?noencoder` is the A/B).
- The city demos: the tiers' `textures.compress` (on for both); `?set=textures.compress:false` is the A/B,
  `?set=textures.compress:etc` the phone formats on a desktop that lists them, `?texpsnr` logs each texture's error
  as the GPU decodes it. One `[TextureCompress]` console line per load: textures, MB before and after, time.
- Checks: `node test/browser/texture-compress.mjs` (in `npm run check`: known pictures through every format, decoded
  by reference decoders in the test, error bounds, every mip level) and `node tools/checks/texture-budget.mjs`
  (GPU memory, heap, load time and pictures of a city with and without; docs/CHECKS.md).
- Left as they are: render targets, data textures (the window data layers, lookup tables), the ground sets' normal
  maps from `loadTextureSet` (BC1 keeps a normal map's direction coarsely, and a wet road's gloss turns that into
  sparkle: night New York) and night New York's shop interiors (a room's photo seen up close shows the 4 x 4 blocks).
  The console line's `left:` names any marked texture it could not take (a size not a multiple of 4, not RGBA8).
- What it buys, measured on an Apple M4 in headless Chrome at the bench views' sizes: the desktop tier's textures
  1,345 to 559 MB (Atlanta) and 1,356 to 584 MB (night New York), the phone tier's 302 to 117 and 266 to 123 MB; the
  load 0.25 to 0.55 s longer, under the loading screen; the GPU frame 2 to 4 % cheaper (less to fetch). Each
  texture's error as the GPU decodes it is about 41 dB (median; BC) and 40 dB (ETC2), the bench views' pictures
  differ from the uncompressed ones in under 1.5 % of their pixels by more than 8 of 255 (ETC2: 2.6 %; mostly the
  leaves' alpha-tested edges). Phones keep their 512 photo sets: compressed, the 1024 sets would fit their memory
  (about 145 MB) but double their download (19.5 MB against the budget's 10).

### Cluster LOD (`src/render/ClusterLOD.js`, `tools/cluster-lod.mjs`)

A model's levels of detail built as a hierarchy of small clusters instead of a few hand-made levels, drawn at the cut
where every part is as coarse as it can be while its error stays under a threshold in pixels (Nanite's rule, on
WebGL2). Near parts of a building keep their detail while its far side and its crown, seen from the street, take
coarser clusters; no level switch pops, because neighbouring cuts differ by under a pixel.

- **Build** (Node, at build time): `node tools/cluster-lod.mjs <file.glb> [--node=name] [--out=file]
  [--tessellate=N]` reads one mesh node (every primitive, one material each) and writes `<file>.clod.glb`. Clusters
  of at most 128 triangles; groups of 4 neighbouring clusters (up to 8) are simplified to about half with the
  meshoptimizer library (`simplifyWithAttributes`, absolute error), their outer border locked so a group never opens a
  crack against its neighbours, and split into clusters again, level after level up to a few root clusters. Each
  group keeps a bounding sphere and an error that never shrink up the hierarchy (the children's spheres inside it,
  their errors under it), which makes every cut the runtime picks consistent. Vertices are welded by position,
  material and texture cell first, so flat shading's split normals and a tile's uv seams do not freeze the
  simplifier; the kept corners take the attributes (normal, uv, colour) of the source triangle they came from.
  `--tessellate=N` splits every triangle into four N times first, with Phong smoothing on smooth-shaded parts (a
  denser model to prove the cut's cost). The file is glTF with meshopt compression (positions and uvs as floats with
  14- and 12-bit mantissas, normals octahedral 8-bit, colours 8-bit), one primitive per material holding every level,
  cluster after cluster, and a table (mesh `extras.clusterLod`: groups, cluster spheres, links, index offsets).
  `--manifest=landmarks.json [--dense=id:N]` builds a whole landmark set and writes each `clusters` entry
  (`npm run landmarks:clusters` for Atlanta; run it again after a Blender bake of the set). A landmark whose
  manifest entry names a `detail` node, a fourth level modelled for a person at its foot (Atlanta's twin tower:
  `detail=<triangle budget>` in its record of `tools/blender/landmarks/atlanta.py`), gets its `dense` hierarchy from
  that node, untessellated: the desktop draws it, the phone the hierarchy of the near level.
- **An atlas of pictures** (shop windows, striped awnings side by side in one texture): name its material in
  `--pictures` (default `shops`). There a picture's edge is a seam, so a coarser level never runs into the next picture;
  a tiled wall must not be listed, or it stops simplifying across its tiles.
- **Draw**: `readClusterLOD(gltf)` -> `[{ name, prims, lod }]`; `new ClusterLODBatch({ threshold, hysteresis,
  shadow, shadowError, cull })`, `add(model, matrix)` per placed model, `scene.add(batch.build())`, then every frame
  after the camera moved `batch.update(camera, drawingBufferHeight)`. One mesh per material over every model (one
  draw call each, as before; attributes in their loaded 8-bit types, 16-bit indices under 65,536 vertices), its index
  buffer rewritten from the first cluster that changed (one call per cluster would be hundreds of draw calls: Chrome
  on Metal has no real multi-draw). One positions-only mesh (corners welded) casts the shadow of a cut of its own,
  `shadowError` (4) times coarser: a shadow map's texel covers several pixels, and every shadow cascade draws it.
  Groups refine at once and coarsen only under `threshold x (1 - hysteresis)` (0.25), so a still camera uploads
  nothing. `batch.stats`: clusters and triangles drawn, the shadow's triangles, indices written, the update's ms.
- **Threshold**: the tier's `lod.error` (core/Quality.js): 2 pixels of the drawing buffer's height on the desktop,
  1.5 on phones (a smaller screen, no TAA to hide a change). On Atlanta's views 1 px cost about 0.05 ms more than
  2 px for pictures within 0.3 % of each other; 2 px is as fast as the three hand-made levels, and a change of the
  cut moves at most 0.48 % of the pixels (0.20 % at 1 px).
- **Give any mesh this**: export it as one node with one material per tile or texture, run the tool on it, load the
  `.clod.glb` with a GLTFLoader that has the meshopt decoder, `add` it to a batch. The Atlanta landmarks
  (`samples/shared/city-landmarks.js`, `?noclod` for their three levels) and `samples/dev/landmarks.html` use it;
  `node test/cluster-lod.mjs` checks the rules (monotone errors, the finest cut is the model, every cut sealed,
  the file reads back as built, culling, hysteresis) and `tools/checks/cluster-ab.mjs` compares it with the
  hand-made levels on the GPU (docs/CHECKS.md).

### Drawing only what shows (`src/render/Culling.js`, desktop tier)

A street in a city shows a few ten thousand triangles; whole tiles, cells and batches sent a million and more. With
`MapWorld({ occlusion: true })` (the city kit's desktop tier) the view draws parts, and leaves out the parts behind buildings.

- **What hides.** `OcclusionCuller` draws the building walls that face the camera into a grid of 160 columns on the CPU,
  near to far, and keeps for each tile the farthest depth of its nearest full cover: one wall, or two that meet at a corner
  in it. A box or a sphere is hidden when every tile it touches has a cover nearer than it. It is conservative and made
  for the pose the frame is drawn from, so nothing appears late, at any speed or turn (`test/occlusion.mjs` checks it with
  rays). A wall counts only as far as it is drawn (Buildings.js), and may be open up to 1 m deep. Other walls that hide:
  an object with `userData.occluders` (6 numbers a wall) given to `occlusion.add` (Miami's hotels do this).
- **Who asks.** The world's batches (`CulledBatchedMesh.occlusion`: furniture, parked cars, road pieces, the freeway kit), the
  tiles of the ground, walks and roads by 72 to 80 m squares (`chunkMesh`'s `parts`; the ground's nodes by sixteenths),
  building shells, near walls and quays by stretches of their triangles (`render/PartDraw.js`), the window units
  (`WindowSheet.js`) and the facade kit (`BuildingKit.js`), signal lenses, trees, and every other mesh as a whole.
- **Instances by number** (`render/InstanceSheet.js`). A cell's window units or facade pieces go once into rows of one float
  texture; a pass draws a list of their numbers from a small second texture. All windows of all cells are one draw, and the JS
  heap keeps none of their attributes. `render/InstanceField.js` does the same for equal things over a wide area (the far
  city's boxes, the houses and trees past the edge, rocks, the L's columns).
- **When.** `OcclusionCuller.prepare()`, the last thing `MapWorld.update` does, makes the view's lists and sends them before the
  frame: an upload in the middle of a pass splits it on Apple's GPUs. They hold under TAA's jitter. If the camera moves
  after it, they are made again as they are drawn.
- **How often.** What is hidden is asked about every frame, so it is drawn in the frame it shows; what shows, every eighth
  (`OcclusionCuller.asks`), so what goes out of sight is drawn a few frames longer.
- **Shadows.** A shadow pass uses the same parts with its own frustum and no occlusion. Trees whose shadow falls outside the
  view are left out of it, with 27 degrees to spare beside the view.
- **Your own things.** `world.inSight(group)` for a game's static group, before `trimMemory`: big meshes by parts, instanced ones
  as fields, `CulledBatchedMesh` without what is hidden. By hand: `mesh.drawParts = meshParts(mesh.geometry)`,
  `instanceField([mesh], { renderer, occlusion })`. Nothing in them may move.
- **Checking it.** `tools/checks/live-page.mjs`: `census()` lists draws and triangles by system and pass; `ab(off, on)` counts the
  pixels that differ between two states of the held view.

### Batches that cull per pass (`src/render/CulledBatch.js`)

`CulledBatchedMesh` is a drop-in `THREE.BatchedMesh` (sortObjects off) for batches drawn in several passes a frame.
three's batch walks every instance in every pass (the view and each shadow cascade), recomputes each visible one's
world sphere, frustum-tests it and re-uploads the whole draw-list texture; this one keeps the instances on in a list
rebuilt only after a visibility change, each sphere until its matrix or geometry changes, and one draw list per
camera whose texture is uploaded only when that camera's list changed, as many rows as it uses (against three's one
texture re-uploaded at each camera switch: phones' New York views up to 0.5 ms a frame faster, Atlanta's desktop view
0.35 ms while the desktop walls were culled, New York's desktop views 0.5 ms slower; the header has the measurement). The draws are three's
(same instances, same order: `test/culled-batch.mjs`). A batch's lists are as long as what is drawn, not as what it
holds. `settle(levels)`, for a batch whose instances never move again: their matrices and colours (80 bytes each) leave
the JS heap at their upload, their spheres are kept in 32 bits round every level an instance may take, and `setMatrixAt`
throws from then on. `MapWorld.trimMemory({ dropPlacement: true })` settles the street furniture, the freeway kit and
the road pieces (Atlanta's 200 k pieces of furniture and 190 k of the freeway kit). The module also gives
`THREE.BatchedMesh` the `colorTexture` that r180's renderer asks for: without it every batch without colours has its
program looked up again at each draw. Users: Props (street furniture, its glass, parked cars),
Roadside, WallKit (culled per pass on phones only), NYC's street kit, and `TileBatch`
(`world/MeshChunker.js`): a tiled static mesh as one multi-draw, its tiles ordered in the view as three orders
separate opaque meshes (clip-space depth of each tile's sphere centre) and in tile order in shadow passes, the view's
tiles hidden behind building walls dropped (`TileBatch.occlusion`: `OcclusionCuller.hiddenBox`, as it skipped tile
meshes; MapWorld sets it with `occlusion`). On Chrome
over Metal a multi-draw is a loop of draws in the GPU process, cheap there; the saving is the main thread's: three's
submission costs 4-7 us per draw call (program, uniforms, buffers) and 0.7-0.9 us per object in the scene walk.

### What is drawn last (`src/world/drawOrder.js`)

The ground and the roads carry a `renderOrder` (`DRAW_LATE`: roads 0.3, ground 0.5), so they are drawn after everything
that stands on them and the GPU skips the pixels already covered. three.js sorts opaque meshes by material before depth,
so on its own it drew Atlanta's hills first and then most of the city over them: at 3440x1440 the order is worth 1.5 ms a
frame (mean of seven places). Both stay under 1, the order of water, which reads a copy of the finished opaque scene. A
mesh of your own that lies flat under other things can take the same value.

## Animation, input and camera

- `CharacterController` (`physics/CharacterController.js`): a kinematic capsule over the `PhysicsWorld` query API
  (`getGroundHeight`, `queryColliders`, optional `surfaceAt`), `step(dt, moveX, moveZ, jump, sprint, world)` with
  world-space move direction, step climbing up to `stepHeight`, slope limit, wall slide, ground snapping, coyote
  time and jump buffering (the jump edge is detected internally), crouch via `setHeight(h, world)` / `canStand`
  (auto-crouch under a ceiling); outputs polled per step like `VehicleController` (`grounded`, `landedThisStep`,
  …). You cannot stand on a vehicle. Deterministic: the step path uses no trig.
  `test/character-sim.mjs` pins it by ranges and a golden hash.
- `ThirdPersonRig` / `FirstPersonRig` (`camera/`): orbit-behind and eye-height rigs on `CameraRig` with
  `look(dx, dy)`, damped follow, `CameraCollision` pull-in (the ChaseRig method) and ground clamp; yaw 0 = -Z,
  positive yaw turns left; `getForward / getRight` give the yaw basis for camera-relative movement. Target facing
  is read from the state getter (`facing` / `heading`), head bob from `speed` / `grounded`.
- `CharacterInput` (`input/`): the `CHARACTER_ACTIONS` preset (move / look / jump / sprint / crouch / interact /
  toggleCamera / menu) with touch layout; look deltas are radians per frame and only flow under pointer lock or a
  right-button hold; `PointerLock` wraps the DOM API (`request() -> Promise<boolean>`, `releasedByUser`). Phone
  options (opt-in, the default layout is unchanged): `touchOptions: { safeArea: true }` (offsets from
  `env(safe-area-inset-*)`), per-entry `portrait` overrides re-applied on rotation, `floating` sticks (the base follows
  the thumb inside a zone), `TouchControls.setProgress(id, p)` cooldown rings, button `hitSlop` (an invisible hit
  ring around a button), touchpad `slop` (a drag counts from that many px), `touchReveal` (controls on the first
  touch, hidden on a key press) and `isTouchDevice({ multiTouch: true })` (iPads with a keyboard). Once the controls
  show, the page cannot zoom: iPhone Safari ignores `user-scalable=no`, so its pinch and same-spot double-tap zoom
  are cancelled (see the header of `TouchControls.js`). The cooldown rings
  and `multiTouch` were used only by the retired Halloween game (branch `archive/halloween`); the floating stick is in
  the driving pages' layouts (`samples/miami-drive/`, `samples/nyc-night/`).
- `anim` layer: `AnimationController` (states, 1D blend trees, transition table, markers, root motion with the
  hips' horizontal track neutralised) and `TwoBoneIK` / CCD helpers.
- `AnimationController(model, clips, { states, trees })`: a state's `clip` is the clip's exact name (or an
  `AnimationClip`); a name the GLB does not have throws with the list of its clip names (and a "did you mean" when
  exactly one name ends with the one asked for). Types: `AnimationStateSpec`, `BlendTreeSpec`.
- A working example of the whole stack in one file: `samples/starter-walk/main.js` (controller, GLB and animation,
  input, rig, `PoseInterpolator`).
- `ChaseRig` (`src/camera/ChaseRig.js`) follows a vehicle: `rig.setTarget(object3d, () => state)` (`CameraRig`), where
  the state getter returns what the rig reads (`velocity`, `speedKmh`, `mode`, `grounded`, ...; the list is in the
  ChaseRig source; type `ChaseTargetState`). `VehicleInput` (`src/input/VehicleInput.js`) reads keyboard, gamepad and touch into
  `throttle`, `brake`, `steer`, `handbrake`, ... fields, the values `VehicleController.step` takes. Its
  `touchOptions` go to `TouchControls` as `CharacterInput`'s do (the city games pass `{ safeArea: true }`: the
  controls clear a notched phone's sides and home indicator).
- Steering assist (opt-in): `new VehicleInput(el, { assist: true })` and `input.update(dt, car)` with the car being
  driven: `steer` comes out of a `SteeringAssist` and `rawSteer` keeps the player's value; `input.assist.enabled`
  switches it live (a pause-menu toggle). Full input asks for the wheel angle that holds the front tyre at 0.97 x its
  peak slip against the front axle's direction of travel (inside the controller's `steerLimit`); with no input the
  wheels self-steer toward the rear axle's travel, so a slide is caught; past the rear's peak a key (not a stick)
  hands over to self-steer; a yaw guard trims lock when the car rotates faster than its path. It passes the input
  through below 6 m/s (fully on from 12), in reverse, in the air and while the handbrake is held. Standalone:
  `new SteeringAssist(opts).apply(dt, steer, car, analog, handbrake)`. Method: AC-Advanced-Gamepad-Assist (MIT).
- `VehicleHaptics`: gamepad rumble from slides, a locked wheel, landings and hits, layered `acc + m (1 - acc)`:
  `haptics.update(dt, car, input.map.gamepad)`. Not felt by anyone yet.
- Reactive cameras (opt-in, defaults give the old poses): `rig.addTrauma(x)` on every rig (shake = trauma², rotation
  only, trauma falls 1.7 / s; ~0.6 s at 1). `ChaseRig({ feel: 'road' })` reads `state.accel` (a VehicleController's
  `localAccel`): the boom lengthens under acceleration and shortens ~0.3 m under 1 g braking, the camera sways to the
  outside of a corner (~0.35 m at 0.8 g) with a <1° horizon tilt, high-passed vertical G gives a small heave, the
  follow frame never trails the heading by more than 0.35 rad, and the follow is sub-stepped (30 / 60 / 120 Hz agree
  within 2 cm). Tune with an object over `ROAD_FEEL`. `ThirdPersonRig` / `FirstPersonRig`: `landingDip` (gain; 1 ≈
  6 cm after a 1 m fall, 11 cm at the cap) with `rig.land(cc.landingSpeed)`, `sprintFov` (degrees while
  `state.sprint`).
- Default bindings (`CHARACTER_ACTIONS`, `VEHICLE_ACTIONS`; the generated types do not show them). To rebind, copy the
  preset, edit an action's `bindings` and pass it as `actions`. `enabled = false` on either input silences it (as
  `input.map.enabled`); CharacterInput's `toggleCamera` and `menu` are `alwaysOn` and still fire.
  - `CharacterInput`: WASD / arrows move, Space jump, Shift sprint, Ctrl / C crouch, E / F `interact`, V camera,
    Esc menu; mouse look while the pointer is locked or the right button is held. Gamepad: left stick move, right
    stick look, A jump, LS click / LB sprint, B crouch, X interact, Y camera, Start menu. Touch: left stick, drag on the
    right half to look, JUMP / RUN / USE.
  - `VehicleInput`: W / S or ↑ / ↓ throttle / brake (brake from a standstill reverses), A / D or ← / → steer,
    X handbrake, C camera, R reset, H help, B look back; for the flying Roadster Space thrust, Shift boost, Q / E yaw,
    I / K pitch. Gamepad: RT / LT throttle / brake, left stick steer, A thrust, B boost, Y camera, X reset, right-stick
    click handbrake, D-pad down look back. Touch: stick, GAS / BRK / LIFT / BST, CAM / RST / ? (the flying car's). A car on
    the ground takes `touchLayout: CAR_TOUCH_LAYOUT`: a floating stick, GAS / BRK / HB, and RST high on the right under
    the pause button, clear of a thumb on GAS (the driving starter, the city games). `rest()` puts pedals and steering
    back at once, for a restart.

## Audio and UI

- `AudioBus` (`src/audio/AudioBus.js`): the WebAudio context and mixer. No context exists until `bus.start()` runs
  inside a user gesture (`bus.unlockOnGesture()` does it on the first key or pointer press); `bus.bus(name)` is null
  before that. Default buses: `engine`, `effects`, `ambience`, `ui` (`DEFAULT_BUSES`); other names are created on
  demand. `await bus.prepare()` behind a loading screen does `start()`'s slow parts before the gesture: it creates the
  context at once, suspended (the first one of a browser session takes 115-150 ms on an M-series Mac: the audio
  device starts), and runs the jobs added with `bus.onPrepare(fn)`, one per task (a `SoundBank` adds its waiting
  loops, rendered ahead). `start()` then only builds the graph and resumes the context inside the gesture (iOS needs
  that): the first key or the start click went from 170-240 ms of main-thread work to about 6 (under 20 at 4x CPU
  throttle). `ctx`, `bus(name)` and the `onStart` callbacks still wait for `start()`; Chrome warns that the
  AudioContext "was not allowed to start", which is expected. `GameShell.ready()` calls it under its loading bar.
- Synth voices (`src/audio/Synth.js`): `playTone(bus.ctx, bus.bus('ui'), { pitch, peak, decay, ... })` for one-shot
  blips, `playNoiseBurst`, `OscStack`, `NoiseVoice`, `LFO`. `PositionalAudio` attaches emitters to Object3Ds;
  `SamplePlayer` plays decoded files (`registerAudioLoader` adds an `audio` loader to `Assets`).
- `EngineAudio` (`src/audio/EngineAudio.js`) is a combustion engine: `new EngineAudio({ bus, cylinders, idle, redline })`,
  per frame `engine.update(dt, { rpm, load })` (a `Gearbox` has both), `engine.pop(x)` for an exhaust pop. One
  PeriodicWave per voice holds a whole four-stroke cycle (frequency rpm / 120) with one exhaust pulse per cylinder, the
  pulses a little uneven (a crossplane V8's bank pattern for `cylinders: 8`, a seeded scatter otherwise), so the firing
  harmonics carry the half orders of a real engine; a sharp wave on load and a soft one off it cross-fade; a slow
  random pitch wobble (larger at idle); noise multiplied by the pulse wave for the exhaust rasp; intake noise on load; a
  soft clip, a low-pass that opens with revs and load, two fixed pipe resonances; pops off the throttle at high revs.
  The revs, the gear and the shifts come from `Gearbox` (`src/physics/Gearbox.js`): `new Gearbox({ ratios, idle,
  redline, upshift, cruise, downshift, kickdown, launch })` (ratios in rpm per m/s of wheel speed; the defaults are a
  five-speed hatchback), per frame `gb.update(dt, car, throttle)`; an automatic that shifts up early at part throttle,
  down on braking, never hunts, slips first gear at a launch, and cuts the torque for 0.12 s at an upshift under load
  (`gb.cut`: take it off the throttle the car steps with). Both starters' car and the Miami V8 use them
  (`test/gearbox.mjs`; `test/browser/sound-check.mjs` checks the firing harmonics and the pitch drop at each upshift).
- `VehicleAudio` (`src/audio/VehicleAudio.js`) is an electric motor plus thruster synth (the Roadster's): `audio.start()`
  in a gesture, then `audio.update(dt, state)` per frame with `{ speedKmh, rpmLike, thrust, grounded, mode, wheelSlip,
  ... }`. Its pitch follows the speed, with no gears and no idle (silent at a standstill). `CityAmbience` is a wind /
  city / gulls bed.
- The sound kit: `new AudioBus({ master: 'safe' })` puts a compressor, a soft clipper (linear to 0.6, then
  0.6 + 0.4 tanh) and the volume after the buses (`SAFE_MASTER`), and suspends the context while the tab is hidden;
  the default chain is unchanged. Any bus: `setPaused(on, fade)` fades every bus but `ui`, `setMuffle(0..1)` low-passes
  them (20000 * 0.03^z Hz), `duck(name, to, recoverPerSec)`. `context` takes an `OfflineAudioContext` (no gesture).
- `new SoundBank(bus, { listener: camera })` plays the 18 `SOUND_PRESETS`: `ui.click`, `ui.confirm`, `ui.back`,
  `pickup.chime`, `step.grass|concrete|gravel|wood`, `land.soft|hard`, `impact.metal|wood|thud`, and the loops
  `tyre.squeal`, `road.roar`, `wind.rush`, `amb.dusk`, `lamp.hum`. `play(name, { at, gain, rate })` returns a voice
  (an inert one before the first gesture, never null); `loop(name, { at, gain })` returns `{ setGain, setRate, stop }`
  and, made before the gesture, starts with the bus; `update(dt)` per frame. 24 one-shot voices; per sound a cap and a
  priority decide what is stolen (`VoicePool`). Variants round-robin, pitch +-3.5 % and gain -0..8 % per play.
  Sounds are rendered in plain JavaScript (`src/audio/dsp.js`, `src/audio/presets.js`), so `bank.render(name, variant)`
  runs in Node; `bank.define(name, spec)` adds one. A sound renders on its first use (a loop: when the bus starts);
  `bank.prepare(names)` renders the waiting loops and the named one-shots ahead, one per task (the bus's `prepare()`
  runs it for the loops), with the same samples.
- `new Footsteps(bank, { surface })`, then per step `steps.update(dt, { speed, grounded, landed, landingSpeed })`
  (`CharacterController`'s fields): a footfall every 0.95 m at a walk to 2.1 m at a run, `land.soft` / `land.hard` by
  landing speed.
- Measured, not listened to: `test/audio-dsp.mjs` holds every preset variant to its peak, DC, ends or loop seam and
  centroid band; `samples/sound-check/` renders a ten-second dusk-road scene offline (`audioSelfTest`) and checks no
  NaN, nothing clipped, peak <= 0.85, no silent half-second and none 12 dB over the median (`MIX_LIMITS`).
- `VehicleAudio({ wind: false, tyres: false })` leaves wind and tyre noise to the kit's loops (both default on).
- UI (`src/ui/`): DOM widgets on a CSS-variable theme. `new UILayer()` is the overlay, `new Panel({ parent, corner })`
  a box in a corner, `panel.add(new Readout({ label, unit }))` a value with `set()`; gauges, bars, badges, a
  minimap, a loading screen, a help overlay and `QualityMenu`. Call `setTheme()` before building widgets that bake
  the accent colour (see the header of `src/ui/index.js`). The layer scales with the window (`autoScale`), but never
  below `autoScale.touchMin` (0.8) on a touch-first screen: the desktop formula put a phone's HUD at 0.45, its text at
  4 px. A corner panel sits `--ui-gutter` from the edges, or at the safe-area inset where that is larger (a notched
  phone held sideways, on a page with `viewport-fit=cover`).
- `Minimap` (`src/ui/Minimap.js`): a heading-up corner map. `setData(world.getMinimapData())` draws the map once
  into an offscreen canvas; per frame `map.update(dt, x, z, bearingDeg, viewM)` (bearing clockwise from north, view
  width in metres; positional, allocates nothing). Without options it is the old look (uniform road strokes over a
  flat background). The look is opt-in: `frame: 'rounded' | 'circle'` clips the map and holds blips at the frame's
  edge, `fills: { water, land, parks, buildings }` fills the data's rings, `classStrokes: { [roadClass]: [[metres,
  colour], ...] }` draws the roads by OSM class (the class, then without `_link`, then `default`; every casing, then
  every core, classes in key order; a stroke's third entry `[on, off]` in metres dashes it); `data.roadWidths` (m,
  one per road) widens each road's strokes by its own width (`getMinimapData()` gives each road's `roadLanes`).
  Blips: `addMarker({ kind: 'dot' | 'car' | 'goal', x, z, yaw, color, clamp })` returns an object to move by
  writing its fields (`visible = false` hides it); `setRoute([[x, z], ...])` draws a route above the roads and
  under the blips. The city demos mount it through `samples/shared/city-minimap.js`
  (a palette, road widths from the lanes, a view that widens with speed, the traffic as car blips), and the kit's
  full map (M, or the MAP button on a touch screen: `samples/shared/city-map.js`) draws from the same picture, north
  up over the whole screen: pan, zoom, the streets' names, the player's arrow, the map's starts; open, the game pauses.
- `GameShell` (`src/ui/GameShell.js`): a game's front door in one object. `new GameShell({ title, controls, quality,
  storageKey })` shows a loading bar that keeps moving (`setProgress(p, label)`); `shell.use({ engine, audio, inputs })`
  once they exist; `await shell.ready()` runs `engine.warmUp()` under the loading bar ("Getting ready…"; with
  `?bench=1` `{ systems: false, frames: 12 }`) and `audio.prepare()` beside it (when the audio has it: the
  AudioContext and the loop samples, so the start click does not stall), calls `engine.start()`, waits for a frame of
  the loop and shows the
  start card over the live scene, blurred and dimmed (it does not wait for the click: set `window.__sample` after it).
  So a game with a shell ends `boot()` with `await shell.ready()` and does not start the engine itself;
  `shell.error(text)` shows a boot error on the loading screen. `shell.end({ title, lines, button, again })` ends a game:
  the clock stops and a card says how it went; its button, Enter or R calls `again` (state `ended`; HOWTO "A race").
  `touchHelp` replaces the key list on a touch screen, and `back: { href, label }` puts a way out on the cards. After a lost WebGL context the shell steps aside for
  the engine's Reload notice (cards, pause button and loading screen go, the inputs stay off, the bus is paused,
  `shell.lost` is true) and start / pause / resume do nothing; it never calls `engine.stop()`. `landscape: true`
  (the four city games): a touch screen held upright gets a "turn your phone sideways" notice over everything, play
  pauses under it and resumes by itself once the phone is turned (a game the player paused stays paused; never with
  `?bench=1`; `test/browser/shell.mjs` part 6); the start and Resume taps then also ask for fullscreen and a landscape
  lock where the browser has both (Android Chrome; iPhone Safari has neither; feature-tested, failures ignored). On a
  phone held sideways (landscape, at most 500 px tall) a card with an element of class `ui-shell-side` (the pause
  card's settings; the city kit's car cards on the start card) turns into two columns, the title and its button on
  the left, the side on the right scrolling by itself, so Play and Resume show without scrolling; the shell keeps
  clear of the safe-area insets, and on a touch screen the pause card's rows, slider and switches are 44 px targets
  (part 7 checks a city at four phone sizes). `soundNote: 'This game has sound'` puts that line with a speaker on the
  loading screen and under the start button (the city games), so a player can turn the volume down first. The start click
  calls `audio.start()` (the audio gesture), clears the blur in 1 s and turns the inputs back on (`enabled`). Esc, P,
  the pad's Start or the round pause button (top right while playing, on every device; `pauseButton: 'auto'` keeps it
  to touch screens) pause: `engine.clock.pause()`, `audio.setPaused(true)` when the bus has
  it, inputs off; it also pauses when the tab is hidden or the pointer lock is lost. On-screen touch controls are
  hidden while a card is up. The pause card has the volume, `addToggle(key, label)` / `addSlider(key, label, { min,
  max, step })` rows, and Graphics: a card with the presets and options ("Graphics levels"; also from the start card,
  the picture left clear beside it on a wide screen; `shell.use({ engine, postfx })` lets it change the running game,
  `onReload(graphics)` runs before a reload it needs). Settings are saved (`shell.settings.get(k)`, `shell.settings.on(k, fn)`
  runs fn now and on change); `createSettings(key, defaults, { version })` is the store on its own. `?autostart=1` and
  `?bench=1` skip the card. `shell.state` is `'loading' | 'title' | 'playing' | 'paused'`; `onStart(fn)`,
  `onPause(fn(paused))`.
- `LoadingScreen({ compositor: true })` keeps its bar moving while the main thread is busy (transform animations).

## World

### World layer (`src/world`)
`MapWorld` composes a whole city from map data + options + plugins; every system is also usable on its own. It is
built for map-scale cities: `validateMapData` wants a `city.json` with roads and buildings and otherwise falls back to
a procedural city. For a small track or arena, use a `PhysicsWorld({ heightfield })`, your own ground and road
meshes and `PhysicsWorld.setSurfaceProvider` instead.

| Module | Public API (main exports) |
|---|---|
| `MapWorld.js` | `MapWorld` (below), `DEFAULT_WATER_LEVEL`, `DEFAULT_STREAMING` |
| `TileStreamer.js` | `TileStreamer({ budgetMs, maxConcurrent, uploadBytesPerFrame, lookAhead, urgentRadius, altitudeScale })` (`addLayer`, `addTile`, `update(view, dt)`, `prewarm(view, { radius })`, `stats`), see "Streaming" |
| `MapData.js` | `loadMapData(url)`, `validateMapData(data)`, `prepareMapData(data, spawnOpts)` -> `{ offset, bounds, outerBox, spawn, charted, parts, ends, starts, ground }`, `findSpawn(data, bounds, { road, at })`, `generateProceduralCity(seed, { waterfrontName, center })`, `MAP_KEYS`, `assetBase()`, `outerBake(data)` (the outer box, bake frame), `Charted` (the charted area: `has(x, z)`, `edge(x, z, max)` the distance to the outline, `touches(box)`, `walls(inset)` the edge wall's collider boxes). For occupied parking stalls, `parking[].cars` holds `[x, z, forwardX, forwardZ]` with a unit forward vector. Under `trees`, `[x, z, "shrub", scale, yaw]` places a low shrub with yaw in radians. Both use the map offset at spawn |
| `Terrain.js` | `Terrain` (`load(url)`, `setData(json)`, `setOffset`, `heightAt`, `rawHeightAt`, `normalAt`, `attachSurface`), `GroundSurface` (nested lattice; `applyCorridors`, `finalize`, `heightAt`, `normalAt`), `sampleLevel`, `drapePolygon`, `clipConvex`, `latticeSplit` |
| `RoadNetwork.js` | `RoadNetwork({ roads, rail, buildings, raster, isWater, surface, deckHolds, cut, bridgeRules, railDecks })` (with `railDecks` (MapWorld `roads: { rail: true }`, or `'steel'` for steel girders) the tracks ride decks, `RailDecks.js`, else a track's bridge piece is left out; `railDrawn`: the tracks as drawn; with `bridgeRules` (or `cut`; MapWorld `roads: { bridgeRules: true }`) a deck rises only over a street, ramp, lower deck, service road, track, low roof or water, and a bridge way left on the ground is built as an ordinary road, and each chain of deck pieces has its kinks rounded by vertical curves, `DeckProfile.js`, standard 2.4 (at a fork the two pieces that run on most nearly straight are one chain, mitred to each other; the other branch starts on their mitre line and rides the trunk's surface, square to it, where their pavings overlap); without it every mapped bridge is a deck at its layer height; `prepare`, `build`, `meshes`, `list`, `deckHash` (each deck segment with `q`, its drawn quad; `deckTop(seg, x, z)`: the deck's height there as drawn, NaN off it), `segHash`, `corridors`, `heldDecks`, `barriers`: every deck barrier's collider boxes, standard 2.5, which MapWorld adds to its colliders; `barrierRuns(R, a, b, ya, yb, n, open)`: where along a deck's edge one stands, never on another road's paving at its height), `roadStyle(road)` (the section by `standard.js`: `{ lanes, laneW, sh: [left, right] shoulders (a street's bike lanes among them), parkW, hw: half the paved width, sidewalk, ... }`; a map or fitted `w` wins), `RBIT`, `createRoadMaterial`, `createTactileMaterial`, `SolidBuf`, `samplePolyline`, `quadUp`, `deckTop(seg, x, z)` (a deck segment's drawn height there, NaN off it), `DEFAULT_DECK_HOLD` |
| `RoadMaterial.js` | `createRoadMaterial(asphalt, pbr, { detail, freeway, wear, relief })` (re-exported by RoadNetwork.js): the road surface, one material drawn from the ribbon's attributes: photo asphalt with its tiled cracks lifted out, resurfaced sections and lane strips, polished tyre tracks, patches that differ in roughness and relief, sealed cracks and paving joints, a concrete gutter pan on kerbed streets, lighter shoulders with rumble strips and raised markers on freeways, deck finger joints, a ragged verge, worn raised paint, a street's bike lanes (lines, a hatched buffer, green paint, a bicycle); `wear: true` (define `ROAD_WEAR`, detail tier only, nothing compiled when off; MapWorld passes its `roads.wear`; on in Atlanta and Chicago) adds the wear read from the driver's seat: tracks that vary along the lane, a paler crown, an oil-drip stripe, rubber before stop lines, a tar-sealed lane seam on streets, paint worn per dash, a band of road dust and a dark contact band along freeway edges and kerbs, roughness in 10 m patches (the low sun's streak breaks up) and, on concrete, slab-to-slab tone, replaced slabs, tar-sealed joints and tining; `detail: false` (MapWorld `roads.detail`, the kit's phone tier) drops all of that, the cracks, rumble strips, markers, deck joints and the relief; `freeway: 'concrete'` (MapWorld `roads.freeway`, Atlanta) lays motorways in concrete slabs, their lane lines on a black band, their ramps (`*_link`: the ribbon's flag 2048) in asphalt from edge to edge; with MapWorld's `ground.lots` a car park (mode 4) is drawn from its layouts' frames (bay lines, oil per bay, polished aisles); the map's plazas (mode 5, every city and tier) are square pavers 0.75 m along each plaza's longest side, drawn as the lowest road surface (over the footpaths crossing it) so a road keeps the ground where a plaza overlaps it (New York's street surface lays its dark granite on them); in every city a service road crossing a sidewalk carries a concrete driveway apron (flags 8 and up: the sidewalk's width in decimetres) where the sidewalk stops |
| `RoadRelief.js` | `createRoadRelief(renderer, { size, fade })` -> `{ texture, uniforms }` (one per renderer) and the GLSL chunks the road material compiles under `ROAD_RELIEF` (`RELIEF_PARS`, `_PATCH`, `_MAIN`, `_GUTTER`, `_SURFACE`, `_SLABS`, `_NORMAL`): the street surface as a shape, and a concrete freeway's (MapWorld `roads.relief`; "The street surface as a shape" above, WORLD_STANDARD 10 and 10.1) |
| `RoadPieces.js` | `new RoadPieces({ net, raster, groundAt, trees, parked, covers, litter, reach })` -> `{ mesh, counts, update(dt, cameraPos) }`: manhole covers, valves, kerb inlets, a deck's expansion joints, grates in a freeway's shoulder, leaf drifts, loose leaves, grit and what is swept to a freeway's edges and gores as instances of one batch; `place(o)` (the placements by rule), `placeHash(x, z, salt)`, `PART` |
| `RoadMarkings.js` | the road markings read from the map (docs/WORLD_STANDARD.md rule 1.6, figures in `standard.js` `MARKING`), drawn by the road material from one more ribbon attribute (`aRoad4`: the next junction's code for traffic arriving, the previous one's for traffic leaving, the road's own): `RoadNetwork({ signals, markings })` (MapWorld passes the map's signals and `roads.markings`) runs `junctionMarks(roads, nodes, key, signals, style)` (per approach the turns its lanes may take from the roads leaving and their one-way rules, a stop bar, a yield line or nothing, by signals and rank as TrafficSim decides who stops; the hatched boxes) and `laneUse(roads, style)` (a bus lane by the street's class, lanes and one-way share; the crosswalk style); `MARKING_STYLES` (`default`: continental crosswalks; `atlanta`: two lines across minor streets; `nyc`: ladder crosswalks, red bus lanes, "don't block the box" hatching at up to `MARKING.boxes` junctions, `net.markBoxes`, uniforms from `markUniforms`). The shader paints the crosswalk, stop bar or yield line, turn arrows (4 m, symbols only), lane lines ending at the bar, bus lanes, the hatching (from world position, so every ribbon in a box draws it alike) and, on the detail tier, valve boxes and manholes, trench cuts and tar-sealed cracks. No extra draw call or triangle |
| `RoadMerges.js` | `shapeMerges(roads)` (RoadNetwork.prepare runs it: ramps onto / off oneway motorways and trunk roads get an extra lane, a taper and a gore instead of a junction; lane-count changes taper) -> `{ merges, exits, laneChanges, skipped, alias, tnodes }`, `profileAt(R, s)` -> `[shift, extraLeft, extraRight]` (the extra width sits outside the main road's right shoulder; ramp traffic drifts over it), `MERGE_AUX`, `MERGE_TAPER`, `EXIT_AUX`, `EXIT_TAPER`, `LANE_TAPER`, `DRIFT`, `GORE_W` (metres) |
| `Buildings.js` + `FacadeTextures.js` | `BuildingBuilder(region, { groundAt, streetAt, offset, baseGrid, detailGrid, lodDist, detailFloors, maxWindows, style, nearDetail, grid, heights, roofKit, windowShadows })` (`add(b, rnd, footprint?)`, `footprint(b)`, `build`), `TileBuildingBuilder(region, opts, 'low' \| 'full' \| 'near')` (`meshes(mats)` generator), `NullBuf`, `DEFAULT_BUILDING_STYLE` (`oldProb(xb, zb)`, `victorianProb(xb, zb)`, `namedRe`; opt-in `storeProb`, `storeDressing`, `massing`, `designs`, `farTint`), `createFacadeMaterials(tex, pbr, { massing })`, `enableFacadeDetail(mats, { dimRooms, spill, paneVariation, shades, weathering })`, `GeoBuf`, `RelBuf`, `BuildingHeights(footprints)` (`top(x, z)`, `exactTop(x, z)`), `MODE`, `enc`, `tintOf`, `insetRing`, `offsetRing`; `FACADE`, `WIN_RECTS`, `makeFacadeTextures`, `PBR`, `PBR_SETS`, `GROUND_SETS`, `loadPbrTextures` |
| `BuildingDesign.js` | a real building's own design in place of the style drawn by chance ("Building designs" below): `designFor(designs, name, x, z)` (the record of the footprint named `name` with its centroid at bake (x, z)), `designStyle(st, record, b, h)` (Buildings.js runs it at the end of `pickStyle`, after the same draws), `DESIGN_ENUMS`, `WALLS`, `WINDOWS`, `STYLES` |
| `Props.js` + `Furniture.js` + `Vehicles.js` | `Props({ net, raster, colliders, data, isLand, groundAt, seed, streets, signStyle, treeRules, treeMix, kit, city })` (`kit`, `city`: the street kit below, from `MapWorld({ street })`); `props.hideFurniture(k)` hides one instance for good (a game's own piece in its place); furniture library (`makeFurnitureGeometry`, `FURNITURE_META`, `buildSignAtlas(names, style)`, `DEFAULT_SIGN_STYLE`, materials); vehicle library (`makeVehicleGeometry(type, { lod, livery })`, `VEHICLE_SPECS`, `pickVehicleColor`, `createVehicleMaterial`, `DEFAULT_BUS_LIVERY`, `PartBuilder`) |
| `CarVisual.js` | `createCarVisual(type, { color, livery, castShadow, contactShadow, shadowOpacity })` -> `{ root, wheels, spinners, spec, lamps, update(dt, car, { darkness, lights, brake, reverse }), setColor, dispose }`, `carSpecFor(type)` |
| `VehicleModel.js` | a car modelled in Blender (`tools/blender/export_game.py`: `<type>/hero.glb`, `mid.glb`, `far.glb`, and for some a `player.glb`) as a vehicle type: `loadVehicleModel(type, { base, traffic, hero, player })` (fetch; `hero: false` leaves `hero.glb` out and builds 'hd' from the mid level until a full load re-registers it: a phone's cars nobody drives yet, `samples/shared/city-car.js` `loadCarModels` / `heroLoad`; `player: true` also fetches `player.glb`, the level `createCarVisual` draws for the driven car, `makeVehicleParts(type, { lod: 'player' })`: without the file it is the hero level; the city kit asks for it on the desktop tier for the car being driven, so traffic and phones never load it) / `registerVehicleModel(type, { hero, mid, far, player }, { traffic })` (ArrayBuffers, also in Node) -> `{ type, spec, tris }` (`loadVehicleModel` registers in call order, whatever order the downloads finish in, so the traffic's types are the same every load); from then on `createCarVisual(type)`, `makeVehicleGeometry` / `makeVehicleParts`, `VEHICLE_SPECS` and the traffic (`TRAFFIC_TYPES` at share 0, a `mix` brings it in) use it like a code-built type. Origin moved to mid-length (the engine's); materials by name (`Paint 1`, `Headlight*`, `Brakelight*`, `Signallight*`, `License`, glass, `Tyre Tread` / `Tyre Wall` / `Brake Disc` on the atlas tread, sidewall and disc by their own UVs, `Reverselight*` as the reverse lamps (a model without: the inner third of each tail lamp), a material with the extras `tile` and `per` takes that tile of the vehicle atlas, `per` repeats a metre, box-mapped (plastic grain, sprayed liner, ribbed rubber, perforated mesh, leather, lens flutes and prisms: tiles 4 to 7 and 11 to 14; `tools/blender/README.md`), `Livery` kept with its UVs and mark at every level; with the root extras `livery: { left, right, rear }` (panel sizes, m) the body registers its livery cells, Liveries.js). The files are meshopt-compressed (three's `MeshoptDecoder`, imported on first use) |
| `Liveries.js` | van liveries: `LIVERIES` (27 invented companies and plain fleet vans: paint, accents, a layout of six, a geometric mark of eleven (drawn by `Marks.js`), text lines, the bodies each fits), `LIVERY_BODIES`, `pickLivery(type, h)` (weighted: plain vans common, no company dominates), `liveryHash(seed, id)` (the traffic's stable pick), `liveryColor(type, livery)` (the instance colour: paint, red + 2 x (atlas cell + 1)), `setLiveryAtlasWidth(px)`, `getLiveryAtlas()`. One canvas atlas drawn at load from the data, 4 x 11 cells, one per (body, livery that fits), each laid out like the van's `Livery` UV contract (left, right, rear bands) at the panels' real sizes from the model's extras, text in the strips the Livery faces cover; hero and mid levels sample it, the far level paints the cell's average colour. No extra attribute or draw; 2048 x 4096 RGBA with mips, 42.7 MiB (1024 wide: 10.7 MiB), made only once a van body registers |
| `Marks.js` | the van liveries' plain marks: `MARKS` (11 names: arrow, chevron, leaf, bolt, drop, wave, key, ring, sun, bubble, house), `drawMark(g, name, x, y, r, dir, colour, cut)` on a 2D canvas in a y-up space. The liveries draw with it at load; a city's sign atlas draws a livery brand's sign with the same shape (`tools/logo-draw.mjs`), every other brand has a logo of its own (world standard 9). Also the shape helpers the cities' logos draw with (`circ`, `ring`, `poly`, `star`, `rrect`, `arcBand`) |
| `Signs.js` | a city's invented brands on its streets from its sign atlas: `loadSigns(base, { renderer, tier })`, `new Signs({ index, texture, kit, range })` (a MapWorld plugin), `crowns(world)`, `screens(screenSpots(world, { road, cross, at, count }))`, `add(key, faces)` for a city's own boards: section "Signs" below |
| `Scenery.js` | small places to start a game in (the starters use them): `countryRoad({ physics, width, from, to, layby, trackName, seed, plants, kit, fine })` (two-lane road along -Z, lay-by, paint, verges, fence, poles and wires, a named side track, trees; also `surfaces` for texturing) and `parkCorner({ physics, lamp, path, seed, plants, kit, fine })` (gravel path, bench under the lamp, fence, boulders, trees) -> `{ group, update(dt, cameraPos, darkness), paths, grassAt, counts, lamp }`; `plants: { sheet, hero, micro, camera }` (`loadPlantSheet(url)`) draws the trees with limbs, sprays and single leaves and plants tall grass and shrubs, `kit` (`loadParkKit(url)`) the lamp, the bench, the fence and the stones as models, `fine: false` a phone's share of both, `grassAt(x, z)` is for `LawnBlades({ kindAt })`; `groundCover({ paths, scale, seed, amount, dry, lush, earth, path, lawn, gravel })` (material patch for `applyPatches` on a flat grass ground: broad lush / dry / bare patches and gravel paths; up to `COVER_MAX_SEGMENTS` path segments; not with `weathering()` on the same material; `lawn`: the grass in the engine's lawn green, or a colour times it; `gravel`: `loadGravel(base)`'s photograph on the paths); `paintedLines(lines, { y, color })` (road paint as one mesh) |
| `ParkKit.js` | park furniture and stones modelled in Blender (`samples/public/park/kit.glb`; contract in `tools/blender/park/README.md`): `loadParkKit(url)` -> kit; `kit.build(list, { fine, shadows })` one merged mesh per material from places `[piece, x, z, yaw, scale, y, lean, pitch]`, `kit.fence(line, { seed, spacing, skip })` the places of a split-rail fence, `kit.lit` the lantern's bulb material, `kit.pieces[name].meta` (`min`, `max`, `lamp`, `seat`) |
| `Person.js` | one well-made person near the camera (a city's crowd is `People.js`): `finishPerson(model, { height, build, clothes, light, hair, cull })` fits, lights (wrapped light, a soft rim), merges flat-coloured parts and bounds a skinned model; `PersonFace(model, { glance })` head, eyes, blinks and speech on a baked avatar; `ContactShadows` soft shadows under feet, one draw; `personLight`, `personVariety`, `personClips`, `smoothNormals`, `mergePersonParts` |
| `standard.js` | the world standard, the one table of road, bridge and building dimensions the engine assumes when the map does not say: `ROAD` (lane width, default lanes, shoulders, parking lane and sidewalk by map class; a class's `oneway` overrides them for a one-way carriageway the map calls an expressway, `ex`), `LINK`, `MIN_PAVED`, `FREEWAY`, `THROUGH`, `UNDER_KEPT` and `COVERED_RUN` (through roads keep their lanes; short runs under a deck or building are kept), `MARKING`, `BRIDGE` (clear heights, deck depth, grade, barrier and its collider's height, the drop beside a deck's edge that needs one, piers), `CUT` (a cutting's depth, margin, gap, parapet and its floor's vertical curve, `curve`: rule 2.1c, `Cutting.js`), `RAIL` (rail decks: depth by kind, grade, girder, parapet, pier spacing, portal, rule 2.1d, `RailDecks.js`), `BUILDING` (floor heights, tallest, map edge), `BIKE` (bike-lane widths: a street's map `bk` adds them as shoulders), `FRONTAGE` (a street lined with buildings: its sidewalk out to the building line, the map's `sw`), `PARK_CLEAR` (rule 1.10: a side parks cars only where 3.3 m is left to drive), `VERGE` (section 6), `GROUND` (section 7: flags, kerb, a car park's bays, tree pits) and `LAND` (section 8: the bare ground by its land use: trees, aprons, gravel, vacant land). Explained in [docs/WORLD_STANDARD.md](docs/WORLD_STANDARD.md); `roadStyle` reads the road figures, `tools/fit-roads.mjs` fits a baked city's roads between its buildings (and `walkWidths` their sidewalks to them), `test/world-standard.mjs` checks the four cities |
| `LooseProps.js` | light objects a car knocks over, on their own main-thread `DynamicsWorld`: `LooseProps({ scene, physics, spots: [{ type, x, z, y, yaw }], types = LOOSE_TYPES, castShadow, settle })` (`settle`: metres; far props sleep until the car of `couple()` is that near) (`step(dt)` after `couple(car)` in the fixed step: a `VehicleController` against the props, returns the strongest hit's closing speed in m/s with `hitPosition` / `hitType`; `render(alpha)` through `PoseInterpolator`, only the props that moved; `reset`, `awake`, `dispose`); `LOOSE_TYPES` (`cone`, `drum`, `barrier`: `{ mass, half, e, geometry }`, spread it to add a game's own); `roadworks({ x, z, heading, width, length, side })` -> spots (a lane closure: a taper of cones, barriers, drums across the end). The props do not stop the car: each hit takes J / M from its velocity |
| `Roadside.js` | the freeway roadside kit (`samples/public/roadside/`, Blender) placed by rule along a baked city's freeways (docs/WORLD_STANDARD.md section 5, figures in `standard.js` `ROADSIDE`): `loadRoadsideKit(base)` -> kit, `MapWorld({ roadside: { kit, near, thin } })` -> `world.roadside` (`counts`, `plan`, `spots` + `looseTypes`: the gore's impact barrels for `LooseProps`, `update(dt, cam, darkness)` run by MapWorld); `planRoadside(net, { meta })` the placement as data, `freewayRoads(net)`. Median barrier, guardrail with terminals (none along the strip where a ramp runs beside another carriageway's paving, a one-lane ramp's further out), gantries and cantilevers with guide panels painted in code (plain text), gore sign and barrels, lights (heads in the lamp pool; the engine's lamp poles stay off these roads), speed and merge signs, delineators. Three BatchedMeshes (three draw calls: pieces near the car that cast shadows, the rest, sign faces), three levels by distance (`near: false` skips the near level, `thin: true` drops delineators and shortens distances); colliders in the static grid (kind 6 runs, kind 3 poles; a guardrail's boxes stand back so their road side is the rail's). Reads deck heights through `RoadNetwork.deckClearance(R, s)`: nothing of it on a deck but lights and signs |
| `Corridor.js` | the last step of `planRoadside` on a map with beds, desktop only (docs/WORLD_STANDARD.md 5.13, figures `INTERSTATE.corridor`): signs ahead of the exits, noise walls beside neighbourhoods, billboards, camera poles, ramp meters, regulatory and service signs, ramp signs, tyre treads, and route markers, rules and detectors where a stretch would go by empty, each decided by the map and a hash of its place; `homeGrid(buildings)`, `drawRule(ctx, kind, a, w, h)` (their faces in the sign atlas) |
| `Ground.js` | the ground where the driver looks (docs/WORLD_STANDARD.md section 7, figures in `standard.js` `GROUND`), turned on by `MapWorld({ ground: { walk, lawn, lots } })`: `createWalkMaterial(pbr, style)` the sidewalks, kerbs and corners in one shader from the walk buffer's `aWalk` attribute (`RoadNetwork({ walk: true })`, kind `WALK`: strip, ramp, corner, face, + main street): concrete flags from the kerb with tooled joints and pour tones, replaced, cracked and asphalt-patched flags, broom finish, a walking line, grime, gum, utility covers, a brick band on main streets, granite or concrete kerbs with a rounded arris; `walkStyle(name)` / `WALK_STYLES` (`default`, `atlanta`, `nyc`: flag size, band, kerb, covers, pits, tones); `LAWN` (GLSL `gLawn`: a fresh green that varies over tens of metres, the photo's detail kept, mowing stripes; MapWorld's park grass and the ground's verge); `layoutLot(ring, holes, free, aisles)` a car park's bays (a row of 90 degree bays either side of each mapped aisle, the map's `parking[].a`, else rows on two-way aisles in its minimum-area rectangle) -> `world.lots` (one entry per layout, `lot` its car park's index); `lotDetail`, `treePits`, `GroundDecals` (wheel stops, accessible bays, tree pit grates and soil: one alpha-tested decal mesh on a canvas atlas drawn at load). No texture is downloaded; the walk material is the detail tier only |
| `Verge.js` | the ground beside the roads and between the mapped surfaces (docs/WORLD_STANDARD.md sections 6 and 8, `standard.js` `VERGE` and `LAND`), turned on by `MapWorld({ verge: true })`: `buildVerge(world)` -> `world.verge` `{ kindAt, data, grav, rough, plant, islands, ... }`: a class every 4 m (concrete in built-up blocks, round a building's foot, under decks and the map's aprons; gravel on works and sites; rough grass on vacant land, charted land only) the ground material draws, smoothed 1-2-1; the trees of the bare ground's open land (`plant`, placed by Props); the kerbed islands behind the exits' gores |
| `People.js` | pedestrians from the Blender people kit (`samples/public/people/`; contract in `tools/blender/people/README.md`): `loadPeople(base, { lite })` -> kit (one geometry of every part and level, the clips baked into a bone texture, `kit.clips`), `dressPerson(rnd, { place, hour, parts, worker, sit })` -> a look (parts, colours, height, build, patterns, gait; `PLACES`: how a place dresses: mild, chilly, cold, hot, beach), `new PeopleCrowd(kit, { max, lod, nearMax, shadowFar, shadowLevel })` -> `{ mesh, add({ look, x, y, z, heading, clip }), play(p, clip, blend), dress, remove, update(dt, cameraPos), stats }`: one multi-draw per pass, each part a sub-draw, levels by distance (near for the nearest eight only), moving casters, the motion of every limb in the G-buffer |
| `StreetPeople.js` | those people on a MapWorld city's streets: `new StreetPeople({ world, kit, place, placeAt, streets, max, radius, density, camera, car })`, a world plugin (`world.plugins.push(people)`; made before the world's first update, which drops the road plan it reads); walks along the sidewalks clear of poles, trees and walls, corners and crossings between them, signals (`Props.signals`: started on WALK alone), shelters (`props.stops`), benches and café chairs (`props.seats`), groups, dogs, pushchairs; `PEOPLE_DENSITY` (people per 100 m of sidewalk; a city's own in `streets`), fewer at night; `scatter(x, z, seed)` places everyone anew; people step clear of the player's car and one it would reach is taken out of the scene. In a city demo: `samples/shared/city-people.js` |
| `StreetKit.js` | the street furniture kit (`samples/public/street/`, Blender; its README is the contract) drawn by Props in place of Furniture.js's pieces: `loadStreetKit(base, city)` -> kit (`kit.glb` mid and far, `kit-near.glb` when the folder has it, else the mid level near too; `city` repaints the pieces its look names), `parseStreetKit({ mid, near, city })` the same from buffers, `MapWorld({ street: { kit, city } })` (`city` `'atlanta'`, `'new-york'`, `'chicago'`, `'miami'`). Every Furniture.js type the kit has is drawn from it at three levels by distance (near within 53 m, mid to 177 m, far beyond; a piece stops at its type's distance times MapWorld `reach`, or where it would be thinner than 1.5 px), its glass and chain-link in a second, blended BatchedMesh (`street-furniture-glass`, one more draw call; the shelter's own glass mesh goes); the bin, news box, A-frame, café chairs, wheeled bin and pastel bench take the instance colour on their main paint (the faces of its hue) times the kit's baked wear; the levels carry the near level's colours as built (`tools/blender/street/levels.py` matches and checks them), so they are drawn as they are. With the kit on, nothing of the furniture stands in a crossing (`crossingZones(net)`, every junction arm kerb to building line), on a driveway or in a bus boarding strip (`props.keep`), lamps keep 4.6 m from a junction and off driveways, and `dressStreets(props)` adds what a real street has, seeded: hydrants every 90 to 150 m of each block face, pay stations on busy streets with a parking lane, bins, U racks and café umbrellas on shop frontage, standpipes on towers, a telecom cabinet at each signalled junction, pedestals on residential streets, a bus stop flag with bench and bin between shelters, bollards on plaza edges facing a road, fences or walls on half the parking lots' street edges (just outside the outline, out of every bay) and lights in big lots (in a lot laid out in bays, Props `lots` = `world.lots`: on the head lines between back-to-back rows), a grate under every sidewalk tree (a guard on it in New York and Chicago, a concrete ring round it in Miami where the walk is 3 m or wider), loading-zone poles on block faces with a parking lane, bike-share rows and kiosks on busy streets with a wide walk, wheeled bins at house kerbs, dumpsters and wheeled bins against a wall in half the parking lots (off a laid-out lot's bays and aisles), barricades along building sites; New York: every street a shopping street, sidewalk sheds, newsstands and subway stairs where the walk is wide, bags out against the walls; Atlanta: brick planter walls, the rapid-bus shelter (`transitShelter`, Props.tryShelter) on main streets where the walk has room; Chicago: concrete planters down the median between a one-way pair, an iron railing where a street's walk meets the river; Miami: pastel benches, coral walls. Each city's look is data, `LOOKS[city]` (`streetLook(city)`): the paint of its poles and signal heads (repainted at parse, the kit's wear kept: Chicago dark, Miami pale with yellow heads), `signals: 'post'` (Chicago: the heads on the corner poles, a second one facing the far side, no mast arms), `utilityPoles: false` (Chicago), its bench and colours, bins, lot fence, tree guards and pieces. Colliders (kind 3) round every pole, hydrant, bollard, cabinet, mailbox, pay station, bin, dumpster, barricade, shelter and module run; `props.counts.streetKit` the pieces added. `test/street-kit.mjs` checks the rules, each city's own pieces and its paint on all four cities |
| `Neighbourhood.js` | streets outside downtown (docs/WORLD_STANDARD.md 7.10, figures `NEIGHBOURHOOD`), run by Props for a look with `wires` / `kerbs` (Atlanta): utility poles along the arterials, wires as instances of one span (`wireSpans()`, every city's poles) strung on over the junctions, mailboxes and collection-day bins at the kerb, no empty stretch of kerb on the larger streets (`arterialKerbs`), locating paint on the road (`utilityMarks`) |
| `WallKit.js` | the retaining-wall kit (`samples/public/roadside/wall-kit.glb`, Blender) on every retaining wall of a city's cuttings: `loadWallKit(base)` -> kit, `MapWorld({ roads: { cut: true }, walls: { kit, near } })` -> `world.walls` (`counts`, `barrierAt(x, z, r)`, `update(dt, cam, darkness)` run by MapWorld); `wallSite(net, cut, top, runs)` the site's questions (heights, a carriageway at the foot, a street behind the top, a deck over it), `wallLegs(run)` a run as straight legs (one per outline edge: `Cutting.js` straightens the outline), `Walls({ kit, runs, at, decks, concrete, near, piers, cut })` the placing, `walls.boxes` the foot barriers' colliders (MapWorld adds them; the walls' own are `Cutting.js`'s, behind the face). Face strip cut to the wall's height (panels of about 6 m, tones and mirrors per panel and lift), pilasters at panel joints, coping, the foot barrier beside a carriageway, a parapet with rail within about 10 m of a street or the chain-link fence elsewhere (nothing under a deck: there the abutment's seat, the coping upside down, under the girders), drains, streaks, grime, patches, vines and lights every 35 m or so on walls 5 m or taller; each street deck over the cutting at ground height dressed from `Cutting.js`'s `net.cutDecks` (`planDeck`): along each barrier, exactly where its collider stands, the fascia beam in 3 m modules (joints, anchor plates under the rail posts, a drain's outlet and a streak here and there, its end closed where the barrier stops; only a face in shade where another deck stands over it or within 1.3 m), the parapet with its rail and road spray, the chain-link fence on it and an end post where the barrier stops; under it precast girders 2.0 to 2.4 m apart from abutment to abutment (an end block on a bearing where one lands on the wall; stopped at a wider deck's edge girder, so no two decks' girders cross; near level only, a deck's within 35 m and in sections no bigger than a wall's; beyond, the underside at their bottoms), the slab's underside and the abutment's wall over the seat. What is under a deck is drawn in its shade (normals straight down and the pieces' own vertex colours, so no sun reaches it at any hour); raised buildings' undersides over the cutting in plain shaded concrete (flat grey, no face tile). Seeded from position. Two BatchedMeshes (opaque, cards), one instance per 30 m section: within 60 m the near level, built from the section's plan into one of 28 slots (a pair of plain meshes with buffers of their own, the one freed longest ago: a fill into a reserved range of the BatchedMesh wrote the reserved size into buffers the GPU was drawing, 57-86 ms at 3440x1440) when the camera comes near, one section per frame (a camera jump fills all at once); beyond, the far level (barrier, grime, a one-quad pilaster; the rest to 200 m). The opaque mesh casts the walls' shadow into the cutting from the face and the near level (`shadowMaterial`: the far level's vertices leave the map; the cards cast none); the decks cast theirs from hidden concrete inside each slab and parapet in RoadNetwork's already-casting structures mesh (`deckCasters(solid, decks)`, no draw call of its own), and both meshes receive the sun's shadows (the decks', buildings', trees'). Under and beside each deck its shade (`deckShade`: the deck's footprint out to its fascias, blurred to a penumbra about 3 m each side of the edge): the walls' face, the kit's pieces and the roadside kit's pieces there keep `walls.shadeAt(x, z)` of their light (down to 0.45 under a wide deck, in their vertex or instance colours), and over the cutting's floor a dark blended quad per floor cell (cards, aKit 3: no light of its own) does the same for the paving; free at run time but those quads' fill. Piers from `DeckPiers.js` (`Walls({ piers })`, `planPier`): cap beam, columns and crash wall or plinth (`deck-pier-cap`, `deck-pier-column`, `deck-pier-wall`), each pier its own section, near level within 35 m, every level drawn at every distance (`CulledBatchedMesh`). No per-pass culling on the desktop: culled, its draw lists changed in every pass as the car drove a cutting, and Atlanta's Connector at the 30 cap had a 43-66 ms frame in the cutting in four drives of five (none in three without). `near: false` (phones) is the far level everywhere (a deck without its fence, streaks and spray), culled per section in every pass (the map's walls were 225 k triangles a frame in Atlanta), its vertex arrays released after the upload (`releaseGeometry`, render/Memory.js). Roadside's guardrail stays off where a wall's barrier stands |
| `FreewayBeds.js`, `FreewaySteps.js`, `MedianFloor.js` | an interstate in a cutting (docs/WORLD_STANDARD.md 5.12, figures in `standard.js` `INTERSTATE`; `MapWorld({ roadside: { interstate: true } })`, Atlanta, `?nobeds` leaves it out): shoulder strips, planted beds behind their own barriers, retaining walls where two carriageways lie at different heights, and the floor cut along a median's footing. By rule from the road network; `test/freeway-beds.mjs` |
| `DrapeFlat.js` | `drapeFlat(...)`: a flat map polygon (car park, plaza) laid on hills with few triangles: blocks of up to 8 x 8 lattice cells wherever the ground in them is a plane, no gaps between neighbours; `test/hill-surfaces.mjs` |
| `Lots.js` | building lots as turned boxes, for a city's infill and the tools that bake it: `lotBox([x, z, w, d, angle])`, `lotsOverlap(a, b, gap)`, `LotIndex` (`add`, `near(box, gap)`), `lotOutline(...)`, `lotRing(row, wings)` (rows in quarter metres, `LOT_UNIT`, `lotMetres`), `facedStreets(roads)` -> `(x, z)` -> the closest street a house can face; `test/atlanta-homes.mjs` |
| `MapPack.js` | `packMap(map)` / `unpackMap(map)`: a map file's number tables and road points stored by column as steps, equal value for value when unpacked (`tools/pack-map.mjs` writes one, `samples/shared/city-data.js` reads both kinds); `test/map-pack.mjs` |
| `DeckPiers.js` | piers under the street decks over a city's cutting (docs/WORLD_STANDARD.md rule 2.6b): `cutPiers(net, cut)` -> `{ piers, spans, boxes }`, run by MapWorld after the road network is built (`net.cutPierPlan`; the boxes join `net.piers`, so the colliders and the bridge test see them). A pier line on the freeway's median (on its barrier's line) first, then on an island between carriageways running the same way wherever a span is still over 36 m (`PIER.span`); never on a lane, a shoulder or a ramp (its base 0.3 m off every paved edge under the deck, its cap over no paving), along the ground's line from fascia to fascia, two to four round columns, a crash wall (the median barrier's line, or within 3 m of a paved edge) or a low plinth. `spans` lists each deck's spans wall to wall (`long`: over the span with no ground for a pier). With the wall kit the kit draws them; without it `solidPiers(solid, plan)` puts plain concrete boxes in the structures mesh |
| `DeckProfile.js` | `easeProfile(s, P, pin, lb, len)`: a deck's vertical curves (docs/WORLD_STANDARD.md rule 2.4): the smoothest heights along samples `s` that pass through the pinned ones, stay above the bounds `lb` and near the solved `P` over about `len` m; `RoadNetwork.easeChains` runs it on every chain of deck pieces |
| `RailDecks.js` | the tracks' decks (docs/WORLD_STANDARD.md rule 2.1d; `RoadNetwork({ railDecks })`, MapWorld `roads.rail`: Atlanta, and Chicago with `'steel'`): `railPlan(net)` the heights (every track sampled every 5 m into one graph; clear height and deck depth over a road where the map puts the track over it (`b`, `ly`, a road's `u`), over a cutting's street level, water and a lower track; a cone at 3.5 %, no sag the way a train runs on (not back through a switch), held to a portal, the map's edge or a dead end still in the air at its nearest high point, a terminus's throat level across (a track at least at the height of a raised track of its kind beside it); a level crossing under a raised track becomes a need), `railDecks(net)` the plan built in the structures mesh: a railway's slab and through plate girders, a metro's box girder, slab and parapets, decks shared by tracks side by side, walls to the ground where low, piers on free ground (a railway's wall pier, a metro's column and cap moved along to free ground), portal blocks clear of roads and buildings with a mouth per track, a canopy the map raises over a raised track lifted onto its deck, a roof just past a terminus's buffer stops made its head house (a station building up to the platforms' roof line, `plan.heads`); the look concrete, or in `'steel'` a railway's girders black steel with stiffeners and its floor a steel plate on cross beams; colliders in `net.piers` and `net.barriers`, `net.railDeckHash` (props and roadside kit keep out from under), `net.railPlan` (`draw`, `portals`, `long`: spans over 48 m with no ground for a pier). Checked by `test/rail-crossings.mjs` |
| `BuildingKit.js` | the building facade kit (`samples/public/buildings/building-kit.glb`, Blender, contract in `tools/blender/buildings/README.md`) on the street walls near the car: `loadBuildingKit(base)` -> kit (the .glb and its texture sheet, `sheet_diff/nor/arm.jpg`: on every material but glass, lamps and sign faces, mipmapped with anisotropy 4), `MapWorld({ buildings: { kit, style: { massing: true } } })` -> `world.buildingKit` (`counts`, `update(dt, cam, darkness, glow)` run by MapWorld); `?nobuildingkit` leaves it out of a city demo (the desktop tier loads it, phones do not; Miami's style sets `kit: 'miami'`: the engine's buildings take none of it and its own `buildings.js` places the kit's Miami pieces with a `BuildingKit` of its own, `add(key, plan, lod, far)` with lod the tile's near mesh (a plan is drawn while its `THREE.LOD` shows the near level or, for any other Object3D, while that is visible; not a closure, which keeps the scope it was made in alive with the plan: Miami's kept every building worker's result, 450 MB) and far `Infinity`, as the tile's near version carries none of what they replace (past `KIT_FAR` the last level); night New York sets `style.kit: 'upper'` (the near walls then take the relief material, so what the kit replaces hides where it draws): with massing off, the kit's windows, trim, runs and fire escapes but no ground-floor frontages or window add-ons, which its own groundfloors.js and windowkit.js draw). `BuildingBuilder` (opts.kit, with style.massing) records a `KitPlan` per detail cell while it builds the cell's near level: a frontage piece per street-facing ground-floor bay where one fits on level ground (`kitFrontage`: shops by hash, roller shutter or service door now and then; the entrance bay on a building's longest street wall a lobby under a tower, a double door with canopy under offices, a stoop on residential blocks where the steps stay off the carriageway, a dock or garage door on industrial ones; garage doors on some industrial bays, a blank bay on some office ones), the window unit of the facade style in every opening the wall cuts (`kitWindow`; modules side by side past its width; shutters, an air conditioner or a flower box by hash), the shop fronts' sign band (a frame round the engine's sign face), awning (striped as the engine's: canvas takes tint C in 0.42 m stripes), blade sign and lamps over pre-war signs; the cornice, string courses, coping and water table along each wall whose corners are square or straight (`kitRun`: 1 m modules, a corner piece on each square convex corner), fire escapes, balconies and bay windows; trim that adds to a wall (`kitTrim`: quoins up a square pre-war masonry corner, a downpipe with hopper and shoe in a window margin, lamps beside the entrance); the roof plant's stair bulkhead and cooling towers (`rooftopPiece`: the model scaled by its rule, its box kept for beyond `KIT_FAR` where it stands 2.5 m or more; roof pieces start at their mid level, never seen from within reach). Window frames, doors and canopies take a joinery colour by facade (cream or white on masonry, bronze, black or silver on offices, painted on houses), seeded per building. One InstancedMesh per piece and level, all made with the kit (hidden while empty) so `engine.warmUp()` uploads them and links their programs, the shadow program too (made where a caster first came into range it was a 67 ms frame in Atlanta; a draw call each with a piece in range), the levels chosen every 0.25 s or 4 m of travel; each mesh draws one of two sets of instance buffers while a new choice is written into the other and sent `KIT_UPLOAD` (1 MB) a frame, only the instances that changed, then drawn by every mesh that changed in one frame with `uKitEye` (a frame that sent a choice's 3-7 MB at once, into buffers the GPU was reading, waited 10-30 ms a buffer: 79-108 ms frames in New York); `KIT_LEVELS` (35 to 300 m): the near level, then the mid level without the parts thinner than 1.5 px at each ring's far end, from `KIT_FAR_FROM` (50 m) the far level where a piece has one (runs, cornices, coping, fire escapes, balconies, awnings) and none for window units and frontage bays (the engine's window unit draws there: the facade shaders hide flags 4 and 8 only within `uKitUnit`; both sides measure the distance foreshortened, over the cosine between the view and the wall, so a wall seen edge-on hands over nearer: there the kit's jambs and reveals cut the engine's lit pane into slits under a pixel that flashed with the jitter), beyond `KIT_FAR` (300 m, the cells' near-level distance) nothing: what a piece replaces stays in the engine's near level and the facade shaders hide it within `KIT_FAR` of the same camera point (`uKitEye`, `uKitMid`; window unit flags 4 and 8, `RelBuf.kh`), pieces with nothing behind them dither out over the last 15 m. A streamed detail cell shared by two district tiles keeps a plan from each (keyed by the detail tile). A stoop's steps get colliders (one box on a square wall, `lineBoxes` along the front and sides on a turned one). Kit off builds exactly as before (`test/building-kit.mjs`) |
| `KitMix.js` | which of the building kit's designs a building wears, pure rules: `KIT_MIX` (weights), `KIT_LOCAL` (one city's own pieces, 0 elsewhere), `SHOP` (the shop families), `kitPick(list, h, city, ok)`, `kitTenant(seed, wall, bay, bays, family, list, city)`, `khash(seed, k)`; `style.kitMix` a city's weights |
| `KitDress.js` | where the kit's pieces that stand out from the wall go (called by `BuildingBuilder`): `kitChoices` (a building's designs), `kitCrown`, `kitOriels`, `kitPiers`, `kitFittings` (a fire connection and a camera by the entrance, meters, vents), `kitGalleries`, `kitWindowDress`, `kitForecourt`, `kitScreen`, colliders by `kitSolids` |
| `KitTower.js` | the kit on glass and on tall slots (called by `BuildingBuilder`): `kitTower` (curtain wall, lobby, crown), `kitSlots`, `kitBands` |
| `KitHouse.js` | the kit on a house (called by `BuildingBuilder`): `homePlan` (which bay is the door, which the garage), `kitHome` (door, porch, garage, gutters, vents, dormers, condenser) |
| `ShopWindows.js` | what the ground floors' shop glass shows: `shopGlass()` (GLSL, `GLSL_SHOPS`) casts the view ray into a shop's box and looks it up in `buildings/shops.webp` (twelve shops rendered by `tools/blender/buildings/shops.py`; `SHOP_KINDS`, `SHOP_ATLAS`), with the window's display in front, cut out by its alpha. The facade materials (`createFacadeMaterials` `o.shops`, define `FACADE_SHOPS`) and the building kit's bay glass call it, so a bay shows one shop at every level; two texture reads on shop-glass pixels, no geometry. `shopCode(h, v, kind)`: a bay's shop and variant, dealt in `Buildings.js` by hash; `shopKind(brandKind)` with `BuildingKit.nameShop(plan, kind, keep)`: the brand on the sign over the bay sets the kind (`Signs.js`). Loaded with the kit (the desktop tier); dev page `/dev/shop-windows.html` |
| `Traffic.js` | presenter: `Traffic({ world, data, net, props, seed, count, density, camera, busLivery, worker, mix, area, hd, far })` (`build`, `ready`, `update`, `queryColliders`, `setPlayer`, `setCamera`, `summary`, `pose(i)`, `mode`, `perf`, `sim`, `refreshHD`, `prepareHD`, `hdStats`, `far`); `hd`: the detail rings near the camera, `far`: the cars past the fleet, below |
| `FarBuildings.js` | the far city (MapWorld `streaming: { far }`, below): `FarBuildings({ cell })` (`add(id, footprint, rgb, tile)`, `build()` -> group, `show(ids, on)`, `farthest(test, x, z)`, `update(glow)`, `counts`), `enclosingRect(ring)` -> `[cx, cz, w, d, yaw]` |
| `FarTraffic.js` | the cars past the fleet (MapWorld `traffic: { far }`, below): `FarTraffic({ sim, spacing, near, fade, far, max, minRank, seed })` (`update(dt, cameraPos, frustum, dark)`, `inView(test, x, z)`, `count`, `drawn`, `group`) |
| `TrafficSim.js` + `traffic.worker.js` | simulation core (no scene objects): `TrafficSim({ roads, signals, groundAt \| baked, spawn, seed, count \| density })` (`build`, `update(dt)`, `setView`, `setPlayer`, `readSignals`, `writePoses`, `queryColliders`, `summary`, `bakeError`, `lanes`, `vehicles`), `TrafficSim.roadsFrom(net)`, `buildSignalInfos({ props })` (Props' signals: one box over a junction, both crossings of a divided road; a node in a box or a lane under 8 m from it takes its signal, a way through the median is one movement, trunk roads and ramps stop at it), `playerInfoFrom(src)`, `TRAFFIC_TYPES`, `POSE_STRIDE`, `typeCounts`; the module worker that runs it. Car following is IDM (comfortable 2.6 m/s^2, at most 9, a 1.6 s gap); the player is followed like a car ahead, at its speed (from its positions between updates), seen along the planned path as far as a comfortable stop needs (up to 130 m); `test/traffic-brakes.mjs` holds the stops to the targets in `test/fixtures/drive-targets.json`. How many: `count` cars, or `density: { freeway, street }` cars per lane-km of freeway (motorway, trunk) and of street within the recycle radius of the camera (the pool is as large as the busiest place of the map asks; the cars a place does not need wait unused); each class is kept to its share (a count: by its lane-km there). New cars go out of view (the frustum from `setView`; `Traffic` passes its camera, `setCamera`, or MapWorld's), placed evenly over the lanes of their class in the area; freeway ones partly far ahead in view on a motorway or trunk lane (pose flag 4: `Traffic` grows the car in), more of them while the player's car is on a freeway lane (its own lane, not a freeway near the camera) |
| `Vegetation.js` (+ `VegModels.js`, `VegTextures.js`, `VegMaterials.js`) | `buildTreeMeshes(placements, { groundAt, colliders, seed, rules, mix, foliageLight, species, leaves, hero, shrubs })`, `bakeVegImpostors`, `SPECIES`, `SPECIES_SE`, `makeVegAtlas(seed, leaves)`, `createVegMaterial`, `createVegImpostorMaterial`, `applyFoliageLighting`, `applyFoliageLightingTo`, `DEFAULT_FOLIAGE_LIGHT` |
| `VegPlants.js`, `Planting.js`, `LawnBlades.js` | a plant sheet's palms and planting, and where it stands. `buildTreeMeshes({ species: 'subtropical' \| 'north', leaves, hero: true })` wears a plant sheet: one 2048 px picture of the whole atlas (`SHEET_REGIONS`: six branch tiles, a feather frond, leaflet strips, four planting tiles, four barks), made by `tools/blender/vegetation/plant_sheet.py` (`samples/public/miami/plants/sheet.webp`, `nyc/plants/sheet.webp`). Broadleaf trees are `crown()`s like the South-East's; `palmTree(o)` hangs a feather frond's leaflets as geometry within the hero distance. The fades take at most 1.15 of `reach`: hero level 35 to 48 m (it casts no shadow: the far level does, for every tree), trees to 213 m, hedges to 109 m, shrubs to 86 m, tall grass to 55 m, one draw a kind. `placePlanting({ raster, net, grassAt, isLand, buildings, parks, trees, planters, free })` places hedges, beds, pit plants, bank and roadside grass by hash (never on paving: `pavedAt(plazas)`) (`vegetation: { plants: { free(x, z) } }` turns it on; `plantSheet: <image>` gives another set's trees a sheet for it; `free` in the bake frame keeps a place clear). `new LawnBlades({ kindAt, heightAt, radius })` moves tufts of blades with the camera, in the lawn's own colour (`ground: { blades: true \| { free } }`) |
| `Water.js` / `Shore.js` / `Boats.js` | `Water`, `createWaterMaterial({ ..., refraction })` (0.8.0: `setWaterRefraction`, `setWaterSceneTextures`, `updateWaterRefraction`, `WATER_REFRACTION_DEFAULTS`), `buildShoreField`, Gerstner `waveHeight` / `waveSlope`; `Waterfront({ world, renderer, level, waterMat, pondMat, groundMat, ferryDock, islandFill, boats, farland })`, `createGroundMaterial`, `bakeLandClass`, `buildFarLand(json, world, level, opts)`; `Boats({ ..., ferryDock, ferryRoute, ferries, shipRoute, sailZones, sailCount, bridge })` |
| `geom.js` | `hashStr`, `signedArea`, `pointInRing`, `RingIndex` (exact row-bucketed pointInRing for big rings), `pointInPoly`, `ringBounds`, `centroid`, `sanitizeRing`, `clipRing` (a ring clipped to a convex polygon), `polylineLength` (+ re-exports of `render/noise.js`) |
| `MeshChunker.js`, `ShadowPasses.js` | tiled static meshes (`chunkMesh(mesh, { batch: true })` -> `TileBatch`: every tile in one multi-draw, culled and ordered per pass as separate tile meshes were; `detailFar`: a tile's triangles past class 0, `geometry.userData.classStarts`, drawn only while the view camera is within it of the tile, in every pass; `tileProxy(i)` for a `ChunkCuller`), per-cascade shadow casters (see Conventions); `NearestLights.js` re-exports the render layer's class |

```js
const world = new MapWorld({
  scene, renderer,
  data: { mapUrl, terrainUrl, farlandUrl },            // or data.map = a preloaded city.json; farlandUrl: false = none
  timeOfDay: 'golden', atmosphere: { /* render/Atmosphere.js options */ }, waterLevel: -0.6,
  spawn: { road: /^Main Street$/ },                      // or { at: { x, z, heading } } (bake frame)
  roads: { deckHolds: [{ name: /bay bridge/i, top: 58, lowerGap: 9 }] },
  buildings: { style: { oldProb(xb, zb) {}, victorianProb(xb, zb) {}, namedRe } },
  props: { seed, streets: { lampStyle(name) {}, featureLamps: [{ road, style, step }], boulevard, promenade, utilityPoles },
           signStyle: { posters, manholeText, blade } },
  vegetation: { rules: [{ road: /harbor/i, species: 'palm', share: 1, radius: 30 }], mix },
  reach: 1,                                              // the near levels' distances x this: furniture, signs, decals,
                                                         // parked cars' near level, trees, shrubs, grass, the freeway kit
  traffic: { count: 250, seed: 7, busLivery, worker: true, far: { spacing: 90, max: 500 } } /* or a count, or false;
                                                           density: { freeway, street } cars per lane-km in place of
                                                           count (TrafficSim); worker: default = module Workers available and no
                                                           ?noworker=1 (Node: in-thread); far: cars along the motorways
                                                           past the fleet (FarTraffic.js) */,
  streaming: { radius: 900, keep: 250, budgetMs: 3, spawnRadius: 500, pin(building, data) {}, far: false, sector: 256,
               rasterRadius: 1500, roadTile: 2048, roadRadius: 0, roadKeep: 256, roadCell: 0, shellCell: 0 }
                                                        /* DEFAULT_STREAMING; false or ?nostream=1 = build everything at load; far: a box
                                                           per building past the tiles (FarBuildings.js); sector: the
                                                           colliders kept per sector, live near the camera (0: all);
                                                           rasterRadius: the ground raster's pages past it packed;
                                                           roadTile: the road surface's tiles (m), built within
                                                           roadRadius of the camera (0: roadReach(camera), all it can
                                                           see) and freed past roadKeep more (RoadPaving.js).
                                                           roadCell splits each tile for visibility in one multi-draw
                                                           (m, 0 draws the full tile) */,
  shore: { ferryDock: { x, z, dir }, islandFill(landPoly) {}, boats: { ferryRoute, shipRoute, sailZones, avoidRoads },
           farland: { natural(bx, bz) {}, urbanMax(bx, bz) {}, clusters, cranes: { region, max, spacing }, blockAngle(bx, bz) {} } },
  ground: { walk: 'atlanta', lawn: true, lots: true },  // Ground.js: flags and kerbs (a WALK_STYLES name), lawns, car
                                                           parks laid out (world.lots); left out: plain concrete, as before
  micro: true,                                          // sand, lawn blades, bark and grain within a few metres
                                                           (render/MicroDetail.js; world.micro); default off
  chunk: { buildings: 320, structures: 320, ground: 640 }, filler: true, clearZones: [{ x, z, r }],
  occlusion: true /* or { cols, range, margin }: OcclusionCuller over the streamed building tiles' outer walls; the
                                                           main camera skips objects wholly behind them (streaming only) */,
  plugins: [myBridgePlugin(), myLandmarksPlugin()], physics: false,
});
await world.load((p, label) => {});                      // or engine.addSystem(world.system({ camera }))
world.update(dt, camera.position);                       // per frame, after the camera moved
world.getGroundHeight(x, z, y?); world.queryColliders(x, z, r); world.getSpawn(); world.isLand(x, z); // (a ground road's paving over water is ground; a deck reads as drawn, and beside its drawn edge out to its barrier)
world.isCharted(x, z); world.charted; world.starts; world.ends; world.parts; world.ground; // the map's shape (city.json v2, world frame)
world.getMinimapData(); world.sunDirection; world.setTimeOfDay('night'); world.stats; world.createPhysics();
world.streamer.stats; world.buildingTiles; world.streamLog;  // streaming: scheduler stats, resident tiles, pop-in log
world.farBuildings.counts; world.traffic.far.drawn;          // the far city's boxes, the far cars drawn this frame
world.facadeGrid(i);                                      // data.buildings[i] as drawn: { fp, bayW, fh, windows, curtain, relief } or null
world.traffic.mode; world.traffic.perf;                   // 'worker' | 'main'; main-thread ms, worker step ms, bytes
```

All game rules default to neutral behaviour (generic cobra lamps, per-class tree mixes, no ferries / ship / cranes,
a blue-striped bus, 0.4 pre-war share); a game passes its own values as options.

**Plugin hooks** (how game-specific structures stay in the game): a plugin is
`{ name, beforeBuildings?(ctx), afterBuildings?(ctx), afterProps?(ctx), clearZones?(), chunk?(world), update?(dt, cameraPos, darkness, world), instance? }`
with `ctx = { world, data, net, colliders, mat, tex, groundAt, renderer, offset }`. A phase hook may return an
Object3D (added to `world.group`); afterwards `world[name] = plugin.instance ?? plugin` (null and skipped from then
on if the hook threw). Phases: `beforeBuildings` (roads exist; claim OSM footprints with `b._lm = key` so the
generic builder skips them), `afterBuildings` (merged buildings exist, their colliders are registered right after;
edit merged geometry here - with streaming only the tiles built at load exist: pin the tiles you edit with
`streaming.pin`, or they come back unedited when they are rebuilt), `afterProps` (street furniture exists, e.g. add deck lamps to `world.props.lampHeads`;
traffic is built next). `clearZones()` -> bake-frame circles kept free of filler lots; `chunk(world)` ->
`[{ mesh, cell }]` tiled in the final MeshChunker pass; `update` runs after the props and before traffic.
A plugin may build its geometry in Web Workers while the load goes on (Miami's buildings, `samples/miami-drive/
buildings.js`): `world.groundData()` is what `_groundAt` reads as plain data (land / pier rings, the raster, the ground
lattice) and `groundQuery(data)` (Terrain.js) in the worker answers the same heights from it; `GeoBuf.pack()` /
`GeoBuf.from(packed)` carry a filled buffer across (`pack()`'s arrays are transferable); register the promise with
`loadJob` (core) so `warmUp` waits for it. Keep the worker's module free of MapWorld and materials (Miami's worker
imports `building-geometry.js` only: a 0.22 MB bundle, not 1.3 MB).
The world's own load does the same in two workers (`load.worker.js`; `loadWorkers`: how many, 0 for none, and Node): the
procedural textures' texels (`render/painters.js`), the ground beside the roads (`BareGround.js`), the trim of the road
tiles near the start (`RoadPaving.buildAhead`) and the split of the merged meshes into tiles (`tileSplit.js`). Each is
plain data in and out; `test/load-workers.mjs` holds them to the page's own result, on real threads.

**Data contracts** (bake frame = metres around `center`, x east, z SOUTH; MapWorld shifts everything by
`world.offset` so the spawn is the origin):

| File | Shape | Baker |
|---|---|---|
| `city.json` | `{ v, source, center: {lat, lon}, size, outer: a number (the edge of a square round the centre) or, v2, the box { minX, maxX, minZ, maxZ }, bounds: {minX, maxX, minZ, maxZ}, buildings: [{ p: ring, hl?, h, mh?, lv?, t?, r?, rh?, c?, m?, rc?, n? }], roads: [{ p: polyline, c: class, l?, o?, w?, n?, b?, ly?, x?: junction indices, g?: [grounded ends], sv?, u?: a piece under a deck, railway or building, ex?: a trunk the map calls an expressway }], water / land / piers / parks (k) / parking (a?: its mapped aisles) / plazas: [{ p, hl? }], uses?: [{ p, hl?, k: yard | campus | grounds | works | site | vacant }] (the land use under the bare ground, largest first), rail: [{ p, k, b?, e?, ly?: above the ground (layer or level), pt?: [start, end] 1 where it goes under }], trees / signals / lamps: [[x, z]], el?: [{ p, m? }]: an elevated railway the game builds, kept clear of trees and lamp poles }` (rings `[[x, z], ...]`, 0.1 m) | `tools/bake-map.mjs` (Overpass) |
| `terrain.json` | `{ origin: [x0, z0], cell, nx, nz, h: Int16 decimetres row-major (z rows, then x), outer?: { origin, cell, nx, nz, h }, center, source, datum, frame }`, or packed as `terrain.bin.gz` (`terrain-codec.js`: Atlanta 227 KB, New York 9 KB) with `terrain: { paged: true }` | `tools/bake-terrain.mjs` (Terrarium); packed and graded along the streets: `tools/city-terrain.mjs --city <city>` |
| `farland.json` | `{ origin: [x0, z0], cell, nx, nz, h: integer metres (water clamped to sea), sea, center, units, frame }` | `tools/bake-farland.mjs` |
| texture `manifest.json` | `{ source, resolution, sets: { role: { id, name, size: [w, h] m, maps, ktx2?, ktx2Maps?: { Diffuse\|nor_gl\|Rough\|AO: { file, bytes, codec, srgb, width, height, levels, src, srcBytes, psnr, params } } } }, ktx2? }` + `<id>/{diff,nor_gl,rough,ao}.jpg` (+ `.ktx2`) | `tools/fetch-textures.mjs` (+ `compress-textures.mjs`) |

**A map that is not a square** (`city.json` `v: 2`, additions only; a map without `charted` is charted over its
`bounds` box and builds as before):
- `charted: [ring, ...]`: the outline, outer rings with no holes, counter-clockwise in x/z (`signedArea` > 0; the engine
  reads either winding). `bounds` is the box round everything charted, `outer` that box plus a margin (a box).
- `parts: [{ name, kind: 'core' | 'district' | 'corridor', ref? }]`, `ends: [{ p: [x, z], h, c: OSM class, n: name }]`
  (where a road leaves the outline, `h` pointing out of it; a record: the edge below finds the ends from the roads), `starts: [{ name, p: [x, z], h }]`
  (named places to begin a drive), `ground: 'land' | 'water'` (what lies where nothing is mapped; the sea plane comes
  only from `land` rings, so an inland map has none; default `water` with `land` rings, else `land`).
- Headings (`h`) are spawn headings: radians, 0 faces -Z (north), positive turns left, as `Object3D.rotation.y`
  (a road from a to b: `Math.atan2(-dx, -dz)`; east is -PI/2, south PI).
- The engine reads the outline (`world.charted`, `world.isCharted(x, z)`): the 1 m raster (`physics/spatial.js`
  `PagedRaster`, `world.raster`) lives in pages on a 512 m grid fixed to the bake centre and allocates only the pages
  within 60 m of the outline (a v1 map: every page, the same bytes and cells as before); `groundData()` posts the
  pages. A cutting's floor lattice (2 m) and the 1 m mask its outline is traced from are `PagedRaster`s too, in 128 m
  pages on the same grid made only where a lowered way writes, so a freeway at an angle costs its length, not its box
  (a lattice point on no page holds the ground's height: `new CutSurface(data, top)`, `sampleLevel(level, x, z,
  top)`). The verge's land use (woods, rough grass, aprons) covers charted land only, and its building and road counts
  read the raster through a band of 64 sum-table rows instead of a table over the box. Still over the box: the
  verge's 4 m class grids and their texture and, with a terrain, the ground's coarser levels (the road trim's 8 m grid
  covers one road tile's parts, RoadPaving.js). The filler ring and the outer lots form a band round the outline
  (still only with `land` rings), the far land lies outside the outer box, the city kit's edge wall runs along the
  outline (`charted.walls(6)`), and the corner map draws the outline and the uncharted land as paper
  (`getMinimapData().charted`, Minimap `fills.paper` / `fills.outline`). View one with `/dev/map-outline.html`
  (`test/fixtures/map-outline.json`, an L).
- The edge (`world/Edges.js`, MapWorld `edges: { inset: 6, designed, thin }`, built only with `charted`): every road
  end on the outline is closed on the edge wall's line (plastic road-works barriers and a ROAD CLOSED sign across a
  street, a concrete barrier across a freeway; a service road or a real end meets the fence) and its carriageway drawn
  on past the outline (a street 60 m, a main road 140 to 200, a freeway 260), empty: traffic turns round before the barrier, a
  one-way street out of the chart is cut back to its last junction, a carriageway closed behind its traffic stays
  empty to the next merge. Between the roads a 1.8 m board fence stands on the wall's line (not over a building or
  water), so the wall is never invisible. Past the outline the land goes on as the city's outskirts, out to 1400 m
  (700 on a phone): a tree line 14 to 38 m out (the world's own trees, placed before the bare ground's under their cap),
  gabled houses in rows along the roads drawn on and along a street grid that carries on the map's own (MapWorld's
  context ring's lattice and quadrant angles), shops with car parks along the main roads near the outline, round tree
  clumps in the yards near it, and under them the ground material's far land (Shore's `uVergeOut`; Edges marks the
  texels past the outline in the verge texture, no new sampler): the grid's streets, lawns, car parks and a tree canopy
  in clumps of crowns that thickens further out. A city's designed ends override the rule (`designed`, for example
  `samples/atlanta-drive/edges.json` for the original downtown map only): a barrier line at a point or both ways along a road, a work-zone taper
  into an exit (a drum every 6 m, arrow boards where it starts and halfway, ALL TRAFFIC MUST EXIT on both shoulders 40
  and 220 m before it; the main line past the gore empty), a real end, or a road that runs on into the backdrop with
  its traffic. `world.edges` lists the closures,
  the runs, the drums (`spots`, for LooseProps), each designed end's `result` and the counts (`stats.edges`).
  `?noedges` leaves it out of a city demo; `test/map-edges.mjs` checks it on the L and on `road-merges.json` given an
  outline. On the Atlanta trial bake (22.5 km of outline, 204 closures; 14,000 houses, 160 shops, 1,270 clumps; a phone
  7,000, 155, 410): 385 k triangles in the edge's own meshes (236 k on a phone), in a driver's view +11 to +31 draw
  calls and +0.26 ms a frame (a phone +3 to +18 and +0.1 ms), from 300 to 520 m up, with every roof in view, +49 to +63
  draws and +0.75 to +1.0 ms (a phone +40 to +51 and +0.4 ms; the M4's GPU, through the quiet lane), +17 MB of heap
  (a phone +8).

Bakers (`tools/`, see [tools/README.md](tools/README.md)): parameterised Node CLIs (`--lat --lon --size --outer ...`,
`--out`, `--cache`, `--refresh`, `--dry-run`, `--help`, `--config file.json`) whose defaults are the San Francisco
bake of the retired Roadster game (pass `--lat` / `--lon` for a new bake); each also exports an async function with
the same options.

### Building designs (`src/world/BuildingDesign.js`)
A generated building draws its look by chance from rules (`pickStyle` in Buildings.js: era, cladding, windows, ground
floor). A design file gives real buildings their own look instead, each written by someone, or an AI, who has looked
the building up: `samples/public/<city>/map/designs.json`, read by `BuildingBuilder({ style: { designs } })` (MapWorld
`buildings.style.designs`; Atlanta's desktop tier, `?nodesign` leaves it out). It is
`{ city, center: { lat, lon }, areas: { <name>: [[x, z], ...] }, records: [record, ...] }`, one record per building:

| Field | Value |
|---|---|
| `n`, `at` | the map's name (left out when there is none, or when it is a business's: a hotel, a shop) and the centroid [x, z] of its largest part in the bake frame: a named record takes every footprint of that name within 150 m, one without a name the footprint whose centroid is within 6 m (nearest wins), so it survives a re-bake that keeps the building |
| `year`, `style` | the year built; the style family (`STYLES`: `victorian`, `early-skyscraper`, `beaux-arts`, `gothic-revival`, `art-deco`, `mid-century-modern`, `brutalist`, `postmodern`, `contemporary-glass`, ...) |
| `wall`, `colour`, `trim` | the wall material (`WALLS`: `brick`, `brick-brown`, `brick-buff`, `brick-painted`, `stone`, `terracotta`, `stucco`, `concrete`, `precast`, `metal`, `glass`, `wood`), its colour and the trim's (`#rrggbb`; a red or brown brick keeps its own) |
| `windows`, `bay` | the window type (`WINDOWS`: `punched`, `pairs`, `arched`, `small`, `sash`, `slots`, `ribbon`, `grid`, `storey`, `industrial`, `garage`, `glass` for a curtain wall coloured `colour`, `none`) and, optional, the bay width in m |
| `ground`, `top`, `ornament`, `condition` | `shops`, `lobby` or `blank`; `cornice`, `parapet` or `crown`; 0 to 3 (lintels, string courses, a deeper reveal); `fine`, `worn` or `vacant` (darker, no shops) |
| `source`, `url`, `confidence`, `why` | `lookup` (the pages in `url`, one address or a list, say so), `data` (the map's tags) or `inferred` (a plain guess from its size, place and neighbours); `high` (a source for the year and one for the look), `medium` (for one of the two) or `low` (for neither: every guess); one line in our own words saying what the building is and what is not known |

`designStyle` maps a record onto the existing grammar (facade layer, PBR set and tint, trim, base, sill, lintel,
cornice, courses, storefront) after `pickStyle`'s draws, which stay in number and order, so every building without a
record keeps its style exactly (`test/building-designs.mjs`). No brand names: a record describes the building (by its
street address where the map's name is a company's), never a sign. A building that a hand-built landmark model stands
in for has no record (the suite checks it). `node tools/building-designs.mjs list <city> --area=<name>` lists an area's buildings with their map facts and
records (`--missing`: those without one), `cells <city>` cuts the whole map into batches, `check <city>` checks the
file against the map (well formed, every record takes a footprint); `tools/checks/sameness.mjs` measures how alike
the neighbours look with and without the designs (docs/CHECKS.md).
### Signs (`src/world/Signs.js`, `tools/sign-atlas.mjs`)
A city's invented brands and places (`names.json` and `logos.js` in its page folder; the national chains in
`samples/shared/brands/`; every name passes `tools/checks/names.mjs`, world standard 9) are drawn at build time into
one atlas per tier (`node tools/sign-atlas.mjs --city <id>`: `samples/public/<city>/signs/signs-2048.webp` and
`signs-1024.webp` with their alphas `signs-<n>-a.webp`, or `signs-2048.ktx2` and `signs-1024.ktx2` (UASTC with mips:
Miami; a rebuild keeps a city's format and quality), and `signs.json`: the files per tier, each cell's UVs, each
brand's kind, scope, sign shape, colours and `shop`, `neon`, `ad` flags, each place's map records, the neon cells'
letter spans). Cells: `brand:<id>` (its sign shape), `front:<id>` (a blade, disc or pylon brand's band), `flag:<id>`
(a blade brand on a square panel), `neon:<id>` (its logo traced as tubes: A is the tube's cross-section), `neonv:<id>`
(a neon blade brand's word in tubes, a letter a row, for a tall blade), `canopy:<id>`, `crown:<place>`,
`board:<place>`.

`Signs` draws them as one instanced quad per face, one draw call, a MeshStandardMaterial through the G-buffer:

- **Shop fronts** on the facade kit's sign bands and blade signs (desktop; BuildingKit draws the frame, exposes each
  piece's `signFace` box and counts its plan changes in `kit.version`). One brand per shop (the band and the blades over
  its span), dealt per detail cell from shuffled decks seeded by the cell's place: a national chain on about a quarter
  of the shops, the city's own on most of the rest (none twice in a cell), a few bands left plain; a shop with a blade
  takes a brand with a projecting sign. Faces sit 1.6 cm proud of the kit's face plane with a polygon offset (standard
  rule 1.7) and fade by dither over the last 40 m of `range` (260 m in the cities).
- **At night** (`atmo.windowGlow`): a lightbox glows whole, a band on a dark field lights its letters, channel letters
  glow or, dark ones, halo the band behind them; about one shop in eight is closed and dark. Every face's light is held
  under what a night grade clips to white (a pale colour to 0.45, a saturated one up to 1.6, keeping its hue), and a lit
  panel reflects little of the street's light. A coloured lightbox glows its colour and bloom spreads it; a pale one
  (white, cream) is lit as a routed face, its letters and marks glowing through a dark face (dark ones in the brand's
  most saturated colour, or warm white where it has none; coloured ones their own colour): a white field glowing whole
  read as a blank white box at any level New York's night grade still shows.
- **Neon** (brands with `neon`): the tube cells, glass by day, bright at night in the gas's colour (deeper than the drawn
  tube; a pale tube takes the backer's hue) with a soft glow on the backer (PostFX bloom does the rest), a rare stutter,
  now and then a dead letter (the cell's letter spans). A tall blade of a city's own takes the brand's `neonv` cell.
- **A city's own boards** (`add(key, faces)`): `kind` 'front', 'blade' (tall, both sides), 'flag' (square, both sides),
  'tall' (one side, up a wall) or 'wall' (painted on brick, dark at night). A face that `wants` a brand gets it; the
  others are dealt one. A brand with `street: true` in `names.json` (a shop of a modelled street) is in no deck.
- **Crowns** (`crowns(world)`): each place's crown letters near the top of its tallest record (30 m and up), on its
  two widest walls that face apart, lit at night. A place whose `records` give `top` (metres above the ground) hangs
  its name under that height instead: a tower whose crown stands back from its walls carries it on its parapet.
- **LED screens** (`screens(spots)`, `screenSpots(world, { road, cross, at, radius, count, gap, minW, maxW, base,
  avoid, facade })`): walls 10 m and up that drivers on a named road see, from its centre lines 25 to 60 m off and
  within 72 degrees of the wall's normal, with nothing in the way from two places or more (a building taller than the
  line of sight, its own other wings too, a street tree's crown, a sign face, an `avoid` item: a city's own signs); at
  a corner with `cross`. A screen fills a rectangle of one wall and never turns its corner: one bay in from the wall's
  end nearer the road, its sides on the facade's bay lines and its top and bottom on floor lines (`facade(record,
  index, engine)`: the engine's buildings by default, `MapWorld.facadeGrid(i)`, the bays and floors `Buildings.js`
  draws; none on a building with fire escapes or balconies), above the roofs of the neighbours against the wall, at
  most 14 m wide (its logo reads at 60 m; narrower where the wall has no room), about 16 x 9, its bottom on the first
  floor line `base` m or more up (5; Miami 7, over its marquees). A plain wall (no windows; Miami's own blocks leave
  their party walls plain, and there only those take one) is taken before a windowed one up to 100 m further, a glass
  curtain wall last. Each is a dark cabinet 0.35 m deep on the wall with its face inside a 0.16 m frame, and says the
  place that sees it best (`view`). The `ad` brands in turn, composed in the shader: the brand's strongest colour that
  is not pale as the ground (none: near black), a sweep, its logo sliding in (its own colours where strong and unlike
  the ground, white elsewhere), a dip between ads, an LED dot grid that fades to flat where a dot is under a pixel.
- **A city's own boards** (`add(key, faces)`): New York's blades (signage.js places them, Signs picks the brand and
  returns its light colour). New York's painted neon fascias (signage.js's own atlas: diner, deli, sushi and the rest,
  with their hum and stutter) stay as they are, and Miami's lettered hotel neon: the brands go only where a city has
  no lit board of its own.

`loadSigns(base, { renderer, tier })` loads the file `signs.json` names for the tier. A page that loads the Basis
transcoder anyway (Miami: its texture sets are KTX2) has a KTX2 atlas, read with the shared KTX2 loader. The others
(Atlanta, New York, Chicago) have two WebPs the browser decodes itself, the colour (lossy, quality 0.8; Chicago 0.6,
within its page's download) and the alpha (lossless; a canvas keeps no colour under alpha 0, so the alpha cannot ride
in the colour's file), joined at load into one RGBA texture, mipmapped on the GPU and turned into GPU blocks with the
other textures painted at load (render/TextureCompress: BC3 on desktops, ETC2 + EAC on phones). The transcoder (0.56
MB) and the KTX2 cost those pages more than the atlas itself; the WebPs are 0.35 to 0.5 MB on desktops and 0.13 to 0.2
MB on phones. In the city kit: the setting `signs: '<folder>/'` (`?nosigns` leaves it out); `game.signs`; a city's
dress adds its screens (New York on the 7th Avenue corner ahead of the start, Miami on Collins Avenue). Phones load
the 1024 atlas (a 512 one saves 0.1 MB and loses the screens' logos at 40 m) and draw the crowns and screens only (no
facade kit). A day city after sunset (the "Time of day" setting, or `?time=dusk`, `night` or hours, `?t=` too: the
city kit's "Day and night") has its lamps on and its signs lit; it is not a default. The city presets use the local sun model. Morning is 25 degrees
above the horizon on the rising side, noon is the peak, golden hour is 4 degrees above the western horizon, dusk
is 4 degrees below it and night is 30 degrees below. The city's own setting retains its original hour or preset.

### A city (the demos' kit, `samples/shared/city-game.js`)
The city demos are one kit plus each city's settings and look. `startCity(settings)` makes the game shell, quality
tiers, Engine, MapWorld (traffic, streaming, clustered lamps from the tier), PostFX, the player's car, input, chase
camera, sound, loose props and road works, the map-edge wall (collider runs 6 m inside the charted outline) and, on a map with an outline, its edge (`world/Edges.js`), street names and R, extra clustered lights, the bench
harness and the page contract. The full list of settings is in the file's header; a new city folder
`samples/<city>/` needs:

| File | What it holds |
|---|---|
| `index.html` | the page (copy one; it loads `main.js`) |
| `main.js` | `startCity({ ... })`: the settings, nothing else (nyc-night 104 lines, miami-drive 111, atlanta-drive 68) |
| `dress.js` | `dress(game)` -> `{ update(dt), beforeRender(), info(), warm }`: the look added after the world loads (sky, signs, trees, people); `warm`: `engine.warmUp` states of its own (Miami: the other water refraction state); `load(game)` for assets behind the loading bar |
| `poses.js` | `bench(game)` -> `{ poses, after, quiet, live: { begin, frame, end }, settings }`: the bench views, what the captures hold still and the live frames move |
| `hud.js` | `hud(game)` -> `{ update(dt, game), flash, minimap }` and `theme()` (the palette); `minimap` (cityMinimap): the kit's full map on M draws from it |
| `samples/public/<city>/map/city.json` | the baked map (`tools/bake-map.mjs`) |

The settings that shape a city: `map` (`url`, `prepare(json)`), `time` (`?time=` over it), `signs` (its sign atlas
folder: section "Signs"), `world(game)` (MapWorld's look options:
`atmosphere`, `spawn`, `buildings`, `props`, `vegetation`, `water`, `plugins`), `traffic(game)` (`mix`, `area`; how many:
a tier's `world.traffic`, a count, or the city's `CITY_TRAFFIC` in `samples/shared/fleet.js`: density, area and far
cars per tier), `quality.overrides` (per-tier budgets, over the kit's desktop detail `CITY_DESKTOP`:
`world.reach` (MapWorld `reach`), `world.buildingLod`, `world.detailFloors`, the near shadow map and reach, the AO
quality and anisotropy; a big map's phone tier also `world.buildingTile` / `world.buildingCell` (m), `world.heightReach`,
`world.windowShadows` / `world.looseShadows` (false: no shadow) and `world.farCull` (MapWorld's: Atlanta); `?set=group.key:value,...`
changes any of them for an A/B), `postfx(game)` (the grade), `shadows`
(`nearEvery`, `betweenFar`), `cars` (`{ id, name, type, color, spec, gearbox, engine }` for an engine car, or
`{ create(game) }` for a car of the city's own: `samples/shared/city-car.js` is the one place a car is made; or
`({ desk }) => [...]` for a tier's own list; more than one gets the kit's car cards), `models(game)` (Blender cars to
load first; a phone loads the hero level of the car it drives only, another's when it is picked). Each city carries its own Blender cars, a set in `samples/shared/fleet.js` (`CITY_FLEETS`):
`const F = cityFleet('<city>')`, then `models: () => F.types`, `F.mix()` in the traffic `mix`, `F.cars.map(drivable)`
among `cars` (a city downloads only its set; `FLEET_TYPES`, `fleetMix()`, `FLEET_CARS` are the whole fleet),
`rig`, `sound`, `props` / `roadWorks` (a road name), `streets` (`keep`, `name`, `reset`), `messages` (`edge`: the
map's edge is a wall), `clock(flag)` (true: the clock runs by default). Add the page to `bench/budgets.json` and
`test/browser/smoke.mjs` like the others.

**Day and night.** Every city has a "Time of day" on its start and pause cards (`TIME_CHOICES`: the city's own hour,
Morning, Noon, Golden hour, Dusk, Night; saved with the city's other settings; `?time=` / `?t=` win over it) and a
"Clock running" switch (saved, default still; Atlanta's `?pilot` runs it by default, a setting of its own): a day in
about 24 minutes, at 40 % of the pace with the sun within 2 degrees of the horizon, the hour small on the corner map;
`?clock=<minutes a day>` (0: still) wins over the switch. `game.setHour(v)` sets it from code. Everything that depends
on the hour follows it in play: lamps (Props lights them over darkness 0.3), windows, signs, the cars' and traffic's
lamps, the moon's near shadow schedule (`shadows.nearEvery`) and the shadow cache, exposure and the grade. A desktop
tier without clustered lamps by day (Atlanta, Chicago) makes the cluster anyway and switches its lamps with the hour
(`game.lampSwitch`, `world.setLightMode`: the pool by day with the headlights' one spot light, the cluster after dark
with the headlights a cluster spot). The other side of the day (night by day, day by night) is drawn under the loading
bar by a warm-up of its own (its defines and lights are not an `engine.warmUp` state's; `engine.linkAhead({ states })`
before it sends the start hour's programs to the driver, so both sides link at once), so crossing dusk or dawn
compiles nothing (`test/browser/played-frame.mjs` counts it). The clock moves the sky, sun and fog every 1/120 h
(`Atmosphere.setTime(h, { async: true })`, 0.1 to 0.3 ms: the horizon colour from `atmo.horizonTable()`, every quarter
hour read back once under the loading bar, there with `{ later: true }`, a promise that waits for no GPU work
(`render/readLater.js`), or when the clock is switched on; a plain read back in play waits for every frame queued
before it, 15 to 25 ms and 300 ms with vsync off, even behind a fence) and makes the environment map
again every 8th step (about 4 ms; PMREM's background program is kept in use, so it links nothing). New York's
night (the sun 12 to 20 degrees down and lower) adds a few stars and takes the sky's share of its facade light to 0.3,
in play too (`followHour`, `samples/nyc-night/dress.js`); its `duskLooks` carries the night keyframes from -20
degrees. Miami's 1 to 4 keys are gone: the setting is the one way.

### Street life (`src/world/StreetLife.js`, `StreetLifePlan.js`, `StreetLifeScenes.js`, `WorksKit.js`)
What goes on in a city: building sites with cranes and diggers at work, road works that close a lane, vans double parked,
food trucks, markets, a stage, a film shoot, a race or a parade on a shut street, steam, an open hydrant, pigeons, a siren
the traffic pulls over for, a refuse lorry on its round, a news helicopter, an airship, fireworks after dark. All four
cities have it on both tiers, each with its own mix (`samples/<city>/life.js`, the city's `life` setting; `samples/shared/street-life.js` runs it); `?nolife` leaves it out,
`?life=<seed>` picks other places.
- **Where: `planStreetLife(data, { seed, mix, spacing, plots, shut, clear, charted })`.** Plain data from the prepared map,
  no three, no browser, 60 to 400 ms a city; the same seed gives the same plan. Give it to MapWorld as `life: (data, world)
  => plan`: it is called once the map is prepared, before anything is built. One street site a cell of `spacing` metres: the
  kind is drawn first (`mix`), then a place it fits. A site stands on a straight stretch clear of every other road, driveway,
  track and junction. It keeps to the parking lane; a driving lane is taken only where another goes the same way beside
  it, and then it is in `plan.traffic.closures`. A building site takes a plain, unnamed block of the map (`_lm = 'life'`, so
  nothing is built there) every `plots` metres. A race or a parade shuts one street between two junctions
  (`plan.traffic.closed`), at least `shut` metres apart. `plan.clear` is ground kept free of parked cars, trees and furniture.
- **What: `SCENES`**, one function a kind, in the site's own frame: pieces, colliders, loose things (`LooseProps` types), a
  place for each person, what moves per frame, particles, sounds. The file's header is the contract. A new kind is one
  function there, one rule in the plan, one share in a city's mix.
- **When: `new StreetLife({ world, physics, plan, kit, renderer, sfx, air, roles })`.** Scenes are built within `reach` (300 m;
  phones 150) of the camera, one a frame, and taken down behind it. Per step `couple(car)` and `step(dt)` as LooseProps, per
  frame `update(dt, camera.position, darkness, alpha, car)`. Its colliders are a dynamic provider of the PhysicsWorld.
- **People.** None is drawn here. `life.people()` lists a place for each: `{ id, kind, pose, x, y, z, yaw, site, path, speed }`;
  `life.peopleVersion` goes up when the list changes.
- **Cost.** `WorksBatch` draws every piece of every scene in three draws a pass (standing, moving, see-through), near and far
  levels by distance; dust, steam and sparks are one or two GPU particle systems, there only while something flies.
  The kit is 1.4 MB (phones 0.16 MB): `tools/blender/works/README.md`.

### Streaming (building tiles, `src/world/TileStreamer.js`)
`MapWorld` builds the city's building geometry per tile around the camera instead of all at load (default with a
renderer; `streaming: false` or `?nostream=1` = the full build, kept for A/B and used headless).
- **Global at load** (unchanged): map data, terrain + ground, road network + lane graph, water / far land, props +
  vegetation, landmark / bridge plugins, traffic, and every building's footprint + colliders (`BuildingBuilder.footprint`
  gives exactly what `add()` builds on; the collider boxes are identical to the full build; after the load the
  colliders are kept per sector as they are added and live only near the camera from the first update on: "Sectors"
  below).
- **Tiles.** District tiles = the full build's base chunks (same buildings, same order, same per-building seeds: a built
  tile is byte-identical to its chunk): 7 x 7 of them, more on a map where one would be wider than 500 m, and 8 x 8 detail
  cells, more where one would be wider than 360 m (near detail comes by the distance to a cell's middle: with 8 x 8 on a
  15 km map it hardly ever came). `buildings.tileSize` / `cellSize` (m) size them outright (Atlanta's phone tier),
  filler-ring tiles = 640 m squares. A tile holds the building shells
  plus, per detail cell, a `THREE.LOD` with the far level (flat shells). Each detail cell of a district tile is a child
  tile that adds the near level (real window openings + instanced window units) to its parent's LOD, so near detail
  exists only around the camera. LOD positions / distances are those of the full build, so switching is unchanged.
  With `style.fineDist` (m, off by default) the models of `style.modelFor` also get a `fine` buffer, for parts too small to
  see from further away (Atlanta's porch posts, braces and balusters: 140 m). It is one mesh per quarter of a detail
  cell in a LOD of its own inside the near level, with the same material and no shadow.
- **Scheduler** (`TileStreamer`, generic): tiles keyed by (i, j) per layer, each with `build(level)` (a generator that
  yields after every building / geometry, so one tile is spread over several frames), `dispose()`; priority = distance
  to the layer threshold from where the camera will be in `lookAhead` s (direction of travel first); budget `budgetMs`
  per frame, `maxConcurrent` builds, results committed (meshes attached, GPU upload on the next render) within
  `uploadBytesPerFrame`; hysteresis `keep`; tiles closer than `urgentRadius` with nothing built (teleport / reset) are
  built regardless of the budget. Children only build while their parent is built and are freed with it. `stats`:
  `{ tiles, built, pending, building, builds, disposed, cancelled, msThisFrame, maxMsFrame, residentBytes }`.
- **Policy** (`DEFAULT_STREAMING`): district tiles within `radius` 900 m + `heightReach` 2.5 x the tile's tallest
  building (<= 900 m: skylines are seen from far) + `altitudeScale` 6 m per metre of camera height above the ground
  (300 m up = +1.8 km: the whole district) + `openRadius` 1.2 km over open water; filler ring within 3 km (cheap, seen
  across the bay); detail cells within `lodDist` x 1.05 + `detailMargin` 150 m of their LOD point (3D, as THREE.LOD
  measures). Freed beyond those + `keep` / `fillerKeep` / `detailKeep`. Far tiles never build near detail. The road
  surface is a layer of the same streamer ('roads', `world.roadLayer`): `roadTile` 2,048 m squares within the camera's
  reach (`roadReach(camera)`, or `roadRadius`), freed `roadKeep` 256 m past it ("Sectors" below).
  Set `roadCell` to cull smaller sections of pavement within each tile. The engine checks their actual bounds after
  trimming junctions, so a triangle extending beyond its cell still draws when visible. Each tile stays a single
  `TileBatch` and uploads on its first frame even behind the camera. This lets `trimMemory` release its CPU arrays
  before the driver turns. A smaller cell trades extra work at build time for fewer triangles per frame.
  Atlanta uses 1,024 m tiles with 256 m cells so that a single tile through a busy interchange fits the upload budget.
  Set `shellCell` to subdivide a district's base buildings for the view and the shadow pass. Each camera draws the
  cells it can see. The district keeps a single local origin, upload and lifetime. Pinned geometry stays intact
  for plugins. Atlanta's mobile preset uses 40 m cells. When the vertex count permits, two 16-bit index orders
  share the space of the original 32-bit indices. Each pass chooses the shorter visible range. Larger districts
  keep one 32-bit ordering. The mobile preset groups sidewalks into 128 m squares and combines small
  groups within 512 m squares (`chunk.structureRest`) so a distant sidewalk can leave the shadow pass.
- **Travel.** `await streamer.prewarm(view, { radius })` completes pending work near the destination. Requests run
  in order. During a prewarm, `update` leaves the destination's build queue alone even when the old camera still
  renders. The next update replans from the live camera.
- **Load.** Only tiles within `spawnRadius` 500 m of the spawn (plus pinned ones), and the road tiles within the
  road reach of it, are built before `load()` resolves;
  the rest streams in during the first seconds of play. Plugin hooks see only those tiles: pin the tiles a plugin
  edits with `streaming.pin`.
- **The far city** (`streaming: { far: true }` or `{ far: { cell } }`, opt-in; Atlanta's look sets it). Past the
  tiles' radius the map had no buildings: a phone built the low ones within 450 m, and at highway speed whole blocks
  appeared ahead. With `far`, every district building is also a box (`FarBuildings.js`, `world.farBuildings`): its
  footprint's smallest enclosing rectangle, shrunk to keep the footprint's area, from its foot to its top, in the
  colour it shows from afar (`BuildingBuilder.farColour`: its wall set's mean albedo times its tint, a curtain wall's
  glass), drawn with the block material of the land past the outline (Shore.js: painted windows, darker roofs, lit
  windows at night). A tile's attach hides its buildings' boxes (their instance matrices zeroed, one upload range per
  mesh) and its dispose shows them again, so a building is either its tile or its box, never both. One InstancedMesh
  per `cell` (1,600 m) square, instances in tile order; about 10 triangles a building, no shadow. Landmarks keep
  their own levels. With `far: { cell: 900, trim: true }`, the draw ends at the last potentially visible box
  in each cell. Instance slots stay in the same order because the window shader uses the slot number to choose
  lit rooms. Only cells containing hidden boxes retain a copy of their original transforms.
- **Scratch buffers** of tile builds are pooled (`TileBuildingBuilder`, up to 4) while tiles stream and handed back to the
  GC after 5 s without streaming work. With `trimMemory`, what is built but has not been in view goes to the GPU a slice a
  frame (`GeometryUploads`, `streaming.aheadBytesPerFrame`, 1 MB): its arrays do not wait on the heap for a first draw.
  `world.rest()` does both at once (the bench's settle).
- **Sectors** (step 7 of growing the maps: roads, ground, props and colliders built per sector as the car comes,
  not for the whole map at load). The design, and how far it has gone:
  - *The grid.* Square sectors of `streaming.sector` m (256) in the bake frame, keyed (i, j) as the tiles are; a thing
    belongs to the sector of its centre (a box, a prop, a ribbon piece), and a sector's reach is the bounds of what it
    holds, so a long wall or deck is live as soon as any of it is near.
  - *Global, kept for the drive:* the map data, the plan (junctions, heights, decks, the cutting, the lane graph and
    the segment hash), the raster and the terrain's height functions, the far city and the far traffic: what a sector
    build and the traffic read, which is small per km.
  - *Per sector:* what the plan places, built from it: ribbons, markings, sidewalks, barriers, ground, verge, props,
    trees, the roadside kit, and their colliders. A sector's random numbers come from its own seed (from (i, j) and
    the map), so a sector builds the same whatever was built before it (order independent: a sector dropped and built
    again is identical). Built by the `TileStreamer` (its own layer: radius, keep, a generator spread over frames
    within `budgetMs`, so no frame passes 50 ms at 30 m/s), or in a worker where a layer pays for the transfer;
    dropped past `keep` (its meshes disposed, its colliders let go of).
  - *Done: the colliders* (`ColliderGrid.page`, `focus`): every static box is kept packed in its sector as it is
    added (8 numbers and a kind, about 70 bytes, instead of an indexed object about 400 bytes with the dynamics' copy).
    MapWorld pages its grid when it is made, with `page(size, true)`: every sector stays live until the first
    `update()`, so the load's queries and the game's own additions read every box, in the order added, and that
    update's first focus only lets go of the far ones (no packing pass: the first update's 98 ms page call, headless
    in Atlanta, became a 5 ms focus). From then on only the sectors whose boxes come within `colliderRadius` 320 m of
    the camera are in the live grid; those past 480 m are let go of when they are as many boxes as the rest, in one
    rebuild (the grid's `epoch` grows: the dynamics and their coupling re-adopt it). A box added later goes to its
    sector. Atlanta: 164,615 boxes, about 10,000 live on a drive across the map, the longest focus call 4 ms
    (headless; `tools/checks/world-load.mjs --sectors`). The bench's live frames hold it with the streamer.
    With `trimMemory` the far sectors' boxes are packed again on a grid of 1/1024 m (`compact()`): about 13 bytes a box,
    1.5 million of them on the 254 km² Atlanta map in 20 MB, none more than half a millimetre from where it was.
  - *Done: the ground raster's far pages packed* (`PagedRaster.pack(x, z, radius)`; MapWorld one page a frame farther
    than `streaming.rasterRadius` 1,500 m from the camera, looked at again each 64 m): run-length packed (a value and
    its run of up to 255), a city's pages about 13 times smaller, the long map's about 50; a read or a write opens one
    again (a tile build, a query far off).
  - *Done: the load's garbage* (the brief of the step, first part): the road, sidewalk and structure buffers grow
    typed arrays instead of plain arrays by `push` (the same meshes to the bit), and the hottest helpers allocate
    nothing (`forEachNear` by the callback's arity, the scanline sort, the cutting's fill): Atlanta's old garbage at
    load, the part a full collection later pays for, about a third of what it was.
  - *Done: the load's large arrays handed back at once* (`releaseArray`, render/Memory.js: the array's buffer
    detached, so its memory goes back now instead of at a full collection, which on the desktop came a minute into the
    drive). A city's desktop load made about 2.7 GB of arrays of 1 MB and up (`long-map.mjs --arrays`): each texture
    map decoded for the PBR arrays (16 MB at 2,048 px, 44 in Atlanta) is handed back once packed, the two RGBA8 arrays
    (240 MB each) once uploaded; a grown buffer's old copy (the road, sidewalk and structure buffers, the vehicles'
    part builders, the map edge's pieces) at once; a road buffer's arrays once its mesh is built, and a road tile's
    build buffer once its trim has written the tile's arrays (RoadPaving.js). The wall kit's batched meshes drop their arrays after the upload on the desktop tier too.
    The static vertex arrays that `trimMemory` drops after their upload were garbage until a full collection as well:
    a geometry whose arrays nothing else views (`userData.ownArrays`: every MeshChunker tile, the wall kit's batches)
    now hands them back at its upload, and `_chunkStatic` hands back each merged mesh's arrays once its tiles are cut
    (`chunkMesh(..., { release: true })`; not a full build's buildings, whose buffers may be pooled), and so does each
    road tile. Not marked yet, so still left to the collector: the streamed building tiles (a tile's array can be its
    pooled build buffer itself, `GeoBuf.geometry`'s `cut`).
    Temporary mesh sorting tables, vehicle packing arrays and texture encoder readbacks have a single owner.
    They release their buffers after the last copy. The compressed mip chain stays intact through every shared
    texture upload and is retained with `keep`. Ground textures opt in with `userData.ownPixels` when only the
    texture owns its image buffer. Map tools that request the verge byte planes keep valid views across packing.
    A game that calls `trimMemory` with `dropPlacement` also releases the raw pages packed at startup. Read the
    raster through its accessors, which reopen a page on demand. Ordinary `PagedRaster.pack` keeps borrowed
    views valid. The shared helper in `src/core/arrays.js` leaves reclamation to the browser without buffer transfer.
  - *Done: the load's scratch let go of* at the first `update()` (`MapWorld._dropLoadScratch`; the game's dressing
    still reads it): Props' placement grids, kerb and rail hashes and lists (`dropPlacement`), the bare ground's and the
    outline's tree lists, the freeway kit's plan. With the colliders paged, Atlanta's heap after the load 290 to 204 MB
    headless, the 20 km long map's 150 to 78 MB (what still grows with length: the roadside kit's and the trees'
    instances, the verge's grids, the road plan).
  - *Measured in the browser* (`tools/checks/long-map.mjs`, `played-frame.mjs --highway`, before and after these
    three): Atlanta's heap after GC at ready 474 to 396 MB on the desktop tier, 330 to 261 MB on the phone tier; the
    phone's highway drive starts with 594 MB of heap instead of 1,274 and its first full collection, about 100 s in,
    frees 405 MB instead of 1,004 (no frame over 50 ms, before or after); the long map's heap grows 9.6 MB a km on the
    desktop tier instead of 12.4, 5.5 on the phone instead of 8.0. The desktop drive still starts with about 2 GB of
    heap, most of it the load's garbage (textures, tiles, kits: not in the headless build), freed in one collection.
  - *Measured, second part* (the same tools; Atlanta, built copies of the base and the tip, two pairs): the phone's
    heap high-water mark while loading 1,180 MB to 720 and 770, the desktop's 1,750 and 1,930 to 1,400 and 1,410; the
    desktop's highway drive starts with 870 MB of heap instead of 1,800 and its first full collection frees 0.5 GB
    instead of 1.4; after GC at ready 399 to 370 MB on the desktop, 260 to 256 on the phone; ready in the same time,
    the same frames on both tiers. The phone's drive starts with the same heap as before (about 620 MB: the base's
    load went high enough for a full collection before ready, the tip's does not).
  - *Done: the road surface per tile, near the camera only* (RoadPaving.js). What the road shader draws (the
    carriageways' ribbons with their markings and the decks' tops, the gores, a cutting's floor, the car parks with
    their bays, the plazas, the carriageways past the outline) was one buffer for the whole map, cut by `trimUnder`
    and kept as one mesh. Now each piece registers a part (what it draws into a buffer) and the boxes it covers while
    the plan is solved, and a 'roads' layer of the tile streamer builds a `roadTile` (2,048 m, 8 x 8 sectors) when it
    comes within the camera's reach and frees it, GPU buffers and all, past `roadKeep` more. A tile draws its parts and
    the parts over them, cuts what lies under a higher surface in one global order and keeps the triangles whose centre
    is in it, so tiles meet without a seam: the four cities' road triangles are the whole-map build's to the bit, and
    21 of the 26 bench views are identical to the bit (Miami's five differ as two runs of the base do). The reach,
    `roadReach(camera)`: the far plane's corner (far x hypot(1, tan(fov/2), aspect x tan(fov/2))) plus 64 m, 5.1 km
    for Atlanta's camera at 16:9, so no road that can be seen goes (from Atlanta's freeway merge roads are seen 2.5 km
    off, down New York's avenues to the far plane). 2,048 m and not one sector: 1,024 m tiles cost up to 7 % more draw
    calls, 2,048 m at most 3 % (Atlanta 13 tiles, Chicago 10, New York 4, Miami 9). A tile takes 3 to 114 ms, built
    in steps of 0.5 ms. Measured, base and tip: the load's peak (headless, `tools/checks/map-scale.mjs`) 1,576 to 1,548
    MB in Atlanta, 1,463 to 1,332 on the 15 km2 metro map, 846 to 820 on the 20 km long map; the road surface's vertex
    arrays (what the GPU holds) the same in Atlanta and the metro map (41 and 31 MB: every tile is within the reach of
    the middle) and 17.2 to 5.1 MB on the long map (0.60 to 0.18 MB a km2). On a larger map they stop growing at a
    reach's worth of tiles (about 30, 128 km2: some 270 MB at the metro map's density, so a cheaper far level is the
    next step there). In the browser the frames are the same (perf, the route, the highway on both tiers, within the
    runs' noise) and the heap at ready is 8 MB more in Atlanta (479 to 488 MB desktop, 299 to 308 phone: the parts and
    their index, which the base did not keep). The plan the parts read is let go of after the load (the next item);
    the parts stay whole for the map, packed; and the tiles stay in world space (`localOrigin` moves vertices, so the
    pictures would change: it waits for the floating origin, below).
  - *Done: the road plan let go of after the load, all but what play reads* (`RoadNetwork.dropPlan`, at MapWorld's
    first update). The plan (the graph, junctions, heights, decks, gores, the cutting's solve, the roads and their
    segments as objects) is still solved whole at load: its junctions, decks and cuts cross any tile line, so a
    tile's share cannot be solved apart from its neighbours', and solving it again each time a tile comes near would
    repeat part of the load's road build (2.1 s in Atlanta). It is kept packed instead and read in place:
    - each part of the road surface keeps its own numbers in one Float64Array (`packRibbon`: the points, arc lengths,
      heights, the junctions' cuts, the markings), decoded inside the tile's build steps of 0.5 ms;
    - the ground under the wheels (getGroundHeight, carriagewayAt, surfaceAt) reads `PackedSegments` (physics): 8
      numbers a segment and the cells as sorted keys, walked in the order and with the arithmetic of `SegmentHash`;
    - kept as they are: the parts' index, the decks' hash (865 segments in Atlanta), the minimap's lines (the corner
      and full maps draw the whole map), the surface tags, the raster and the bounds. The lane graph is built from
      the plan during the load and kept for the traffic (paging it is its own step: docs/bigmaps/scale.md); the map
      data stays whole. The edge's and the freeway kit's lists of roads go with the plan.
    Exact: every tile drawn again after the drop is the same to the bit and 627,578 ground reads give the same answers
    in the four cities (`test/road-overlaps.mjs`); the bench views' pictures are the base's (21 of the 26 to the bit,
    Miami's five differing as two runs of the base do; the same draw calls and triangles in all 26). A tile's build
    costs what it did (Atlanta's 13 tiles 322 ms in all, the longest 89 ms, the longest step 3.3 ms, headless).
    Measured (headless, `tools/checks/map-scale.mjs`), the heap as played 185 to 55 MB in Atlanta, 146 to 47 on the
    15 km2 metro map, 62.5 to 38.2 on the 20 km long map (the road plan 6.15 to 1.06 MB a km2, 4.42 to 0.82, 0.67 to
    0.12; the road build's buffers 1.93 to 0); the load's peak the same within the runs' spread (Atlanta 1,550 and
    1,650 MB before, 1,460 to 1,540 after; the metro map 1,330 and 1,390, then 1,380 to 1,390; the long map 800 and
    820, then 810 to 815), as the plan is still solved whole. In the browser (`npm run perf`, heap after GC) Atlanta
    488 to 439 MB on the desktop tier and 308 to 259 on the phone, Chicago 353 to 322 and 252 to 220, New York 373 to
    361 and 234 to 221, Miami 275 to 263 and 152 to 139: less than headless because Chrome's objects are about half
    Node's size and its heap counts the packed numbers' typed arrays (a heap snapshot at ready finds no road of the
    plan still held). The highway drive's heap after GC 404 to 363 MB on the desktop, 276 to 233 on the phone (before
    the edge's and the kit's road lists went too, 7 MB more). The frames are the same: no frame over 50 ms on the
    route in any city or on the phone's highway, before or after; the desktop's highway had a few before and after,
    none in the road surface (a building tile's geometry, a GPU wait, a collection). Still growing with the map: the
    packed parts (0.5 MB a km2 in Atlanta), the packed segments (0.4), the minimap's lines (0.4), the lane graph, the
    map data, the raster, and the load's peak.
  - *Not yet*, and what each needs:
    - ground, verge, props, the street and roadside kits and the vegetation per sector: their placement draws from one
      random stream in road order and checks its spacing against one point grid of everything placed (Props' passes,
      StreetKit, the verge's trees), so what a sector gets depends on every sector placed before it. A sector's own
      stream (seeded by (i, j) and the map) and spacing across a sector line settled by a hash of the two points make
      it order independent; every placed piece moves once (one commit, with its pictures);
    - the colliders made per sector when it first comes near, not at load: kept per sector from the load on they are
      about 14 MB of Atlanta's heap and the load's "Colliders" phase is 0.03 s, so this pays only on a far longer map,
      and the placement that adds most of them (props, kits) must be order independent first (the item above);
    - the building tiles on the sector grid (they keep their 7 x 7 grid while the buildings' looks are being chosen);
    - the road plan per sector at load: the plan is still solved whole (the load's peak, above), and the packed parts,
      segments and minimap lines still grow with the map (about 1 MB a km2). Solving a sector's share at load needs
      the junctions, decks and cuts across its lines settled once for both sides; the parts could then be packed per
      sector and read from the map data's own sector when it comes near;
    - and for all of them, the road tiles too: a mesh built per sector sits at its sector's centre, its vertices
      relative to it (as MeshChunker's tiles do with `localOrigin`), so that a floating origin later moves objects,
      never vertices.
- Not streamed, by measurement: street furniture / parked cars (placement registers colliders and is order dependent;
  the batched meshes hold 4.9 MB and are already culled per instance), vegetation (near models are already a
  camera-partitioned instanced subset of 4k trees; 0.6 s of the 0.7 s "Street furniture" phase is the atlas + impostor
  bake, which is global), sidewalks / structures (the bridge plugin edits that merged mesh, and it carries the decks seen
  from km away), the outer context lots (one 0.3 MB instanced mesh).

Measurements: [design notes, "From Streaming"](docs/DESIGN-NOTES.md#from-streaming-the-measurements-enginemd-lines-581-610-at-d959298).

### Traffic simulation (`TrafficSim.js` core, `traffic.worker.js`, `Traffic.js` presenter)
- **Split.** `TrafficSim` = lane graph build + per-step AI, THREE math only (runs in Node: `test/world-build.mjs` runs it headless). `Traffic` = main-thread presenter: instanced meshes (tiered per shadow cascade), headlight
  beams, material uniforms, `queryColliders`, `setPlayer` / `setCamera`, `count`, `typeNames`, `pose(i)`.
- **Ground heights are baked** into the lane graph at build time: every lane and junction connector is sampled every
  1.5 m with `world.getGroundHeight(x, z, yRef)` walked along the lane as a vehicle queried it (bridge lanes follow
  their deck profile, ground lanes ignore decks overhead), then kept at 3 / 6 m spacing where the street is evenly
  graded (161 k floats = 0.65 MB with the real terrain). Vehicles interpolate it at their axles (y = mean, pitch from
  the difference).
- **Worker** (`traffic: { worker }`, default when module Workers exist and no `?noworker=1`; Node: in-thread). The
  main thread builds the same sim (graph + bake + initial spawn: the fallback, and what dev tools read), posts the
  road data + baked heights; the worker rebuilds the identical graph (checked: max initial pose difference 0). Per
  frame ONE message each way: main -> worker `{ dt, camera position + view-projection, player footprint, the
  signal phases the bulbs show (copied from Props.signals[].state, so lights and AI always agree), returned pose
  buffers }` (297 B + the buffer, transferred); worker -> main a transferable `Float32Array` of poses (9 floats x 250
  = 9 kB: x, y, z, yaw, pitch, brake, speed, yaw rate, flags), double-buffered. Respawns / recycling stay in the
  worker. The presenter draws the newest snapshot extrapolated to the current frame (speed + yaw rate; one frame when
  on time, more if a snapshot is late), and `queryColliders` answers from that snapshot with the same oriented AABB
  slices (computed lazily per touched vehicle). The player's hard rule (never into its box, stop 5 m behind) uses
  the pose of the frame the step belongs to, exactly as in-thread. The load does not
  wait for the worker's build (`traffic.ready`, a load job): until it answers the cars stand where the sim starts them. If
  it fails to start / answer within 10 s the in-thread sim takes over (logged once). Vite bundles the worker (`new Worker(new URL('./traffic.worker.js',
  import.meta.url), { type: 'module' })`).
- **Detail near the camera** (`traffic: { hd: { count, radius, tris, midCount, midRadius, midTris, behind, parked } }`;
  the city kit's `trafficHd`). The cars nearest the camera are drawn at the HD level (Blender `hero.glb`, or the
  code-built HD build), the next at the mid level, the rest at LOD 0 / `far.glb`. Moving cars and Props' parked cars
  are one list, nearest first; a car outside the view counts `behind` (3) times as far, so the detail goes to the cars
  in front. Each ring stops at whichever comes first: its radius, its car count or its triangle allowance (`tris`,
  `midTris`, the triangles of the level's models), so a richer model means fewer cars at that level, not a slower
  frame. A car already in a ring keeps it to 1.15 x (1.1 x) the radius and wins ties (no flicker). The HD level's
  wheels roll with the car's speed and its front wheels steer with its yaw rate (the HD geometry's `aWheel`: hub and
  part per vertex; the ring's per-instance `aBrakeW`: brake, roll angle, steer). Every moving car in view within
  80 m and every parked car within 50 m has a soft contact shadow under it (one instanced draw). The city demos'
  desktop tier: HD up to 8 cars / 320,000 triangles within 40 m, mid up to 24 / 230,000 within 90 m (Atlanta, with
  fewer cars about: 10 / 450,000 within 50 m and 32 / 440,000 within 120 m); phones mid only (Atlanta 12 within 45 m).
- **Closed lanes, shut streets, vehicles with a role** (`traffic: { area: { closures, closed, roles } }`, opt-in; a city's
  street life sets them). `closures`, `[x, z, ux, uz, half length, half width]`: no car spawns on that part of a lane, and the
  cars on it move to the lane beside it in the 75 m before, into a gap or one by one between the cars there (the zip). A
  lane with none beside it stays open (`stats.shutSkipped`). `closed`, `[x, z, radius]`: a street whose middle lies in one has no
  lanes. `roles`, `{ type, role, L, W, H, Hc, WB, every }`: vehicles after the fleet, not counted in it, with no mesh in Traffic
  (`traffic.pose(i)` says where they are). A `siren` comes from out of view towards the camera and goes on past a red light once the
  way is clear; cars ahead of it and coming towards it keep right and nearly stop. A `refuse` lorry keeps right and
  stops every 25 to 45 m. Without the options every step is the same as before (`test/street-life-traffic.mjs`).
- **Cars to the horizon** (`traffic: { far: { spacing, near, fade, far, max, minRank } }`, opt-in; Atlanta's
  `CITY_TRAFFIC` sets it). The fleet lives within a few hundred metres of the camera (the recycle radius; a freeway
  car in view is kept to 640 m), and past that the freeway was empty. `FarTraffic.js` (`traffic.far`) adds cars that
  are not simulated: each rides the main thread's lane graph along the motorway carriageways (`minRank` 6; 5 adds
  trunk roads, which in a city are often avenues with signals) at its lane's speed (a share of the road's by the
  lane's place across it, the same for every car on it, so they keep their gaps), on through the straight-on
  connector, and where its road ends comes in again, out of view, at the start of a freeway (a lane no freeway lane
  runs into), one car at a time per start, so the starts stay busy (put back anywhere, the first kilometre of each
  carriageway held a quarter of the average after a minute; now about two thirds, the first 3 km 85 %). They are drawn only from `near` (420 m) to `far` (2.6 km) of the
  camera, grown in over `fade` (80 m), so none stands where the fleet drives: one InstancedMesh packed each frame
  with the cars in view (a body and a cabin, 24 triangles, the fleet's paint colours, head and tail lamps lit with
  the darkness, no shadow). `max` caps the cars (the spacing widens to fit).

## Web pages

`embedScene(host, options)` (`src/web/embed.js`) puts one scene into an element of an ordinary page. The element's own
picture shows first and stays as the fallback. The scene's module is imported when the page has loaded, the browser is
idle and the host is within `margin` (200 px) of the screen, or on the button (`start: 'click'`); it is drawn out of sight
(`engine.warmUp()`) and fades in; the loop runs only while the host is on screen and nobody paused it.

- Scene module: `export default ({ container, still, signal }) => ({ engine, setMotion?, dispose?, ...yours })`. Do not
  start the engine: `embedScene` does. `still` is true with reduced motion; `setMotion(true)` follows when the visitor
  presses Play.
- A visitor is told what happens: a line under the picture (role `status`) says "Loading 3D", "3D ready" or why the picture
  stays. `invite: 'Drive it down the lane'` is a big button in the middle of a scene that waits for a click.
  `onState(state, reason, handle)` runs on every change.
- Handle: `state` (`poster`, `loading`, `live`, `paused`, `still`, `skipped`, `failed`, `disposed`), `reason`, `scene`,
  `ready`, `play()`, `pause()`, `draw()` (one frame after a change), `dispose()`. The host has `data-embed="<state>"` and
  `host.embed`.
- Not loaded by itself with data saver or on 2G (the button offers it); not loaded at all without WebGL2 or on a software
  renderer (`software: true`, or `?embed=force` in the address, for tests).
- `label` is required: it is the `aria-label` of the canvas layer. The Pause / Play button is on unless `button: false`.

`createStage(options)` (`src/stage/Stage.js`) is a studio for one object: a transparent canvas, a soft light tent (its own,
seen in the reflections), a key light with a soft shadow on an invisible floor, an `OrbitRig` that turns slowly, by drag and with the arrow keys (the wheel
and vertical swipes stay the page's). `show(object, { height, at, distance, azimuth, elevation })` frames it from its bounds; `view({ ... })` moves the camera
to another side or a detail. It returns `{ engine, scene, camera, rig, key, floor, object, show, view, setMotion, dispose }`.

## Command line

`web-engine` (`tools/agent/cli.mjs`): `new`, `test`, `play`, `poster`, `docs`; `--help` prints the usage. Built for scripts
and coding agents: `--json` gives one object (`ok, command, data, error { code, message, fix }, warnings, meta { exit_code,
duration_ms, version }`), nothing asks a question, and the exit code says what kind of failure it was (0 done, 1 error,
2 wrong arguments, 3 a check failed, 4 something to install, 5 not found, 6 already exists, 10 took too long). `test`, `play`
and `poster` use the project's own Vite and Playwright and an installed Chrome (`CHROME_PATH` names another). They read
games through the page contract above and web pages through `data-embed`. On a machine without a GPU everything works but
slowly, and `speed` is reported, not judged.

## Engineering conventions

- **Shadow casters per cascade.** three.js draws every `castShadow` mesh into every shadow map and tests caster
  layers against the *main* camera, so layers alone cannot pick casters per cascade. Per-pass control goes through
  the object's own `onBeforeShadow` / `onAfterShadow` hooks (`src/world/ShadowPasses.js`), which needs no
  change to the shadow renderer:
  - `shadowCount(instancedMesh, (shadowCamera, n) => count)`: draw only an instance prefix in a pass. Traffic packs
    its instances `[near-cascade casters | rest of the view | off-screen casters whose shadow can reach the view]`
    every frame and draws a different prefix in the main pass and each cascade (membership = sphere vs. that pass's
    frustum via `shadowFrustum`, which reads the light without touching its shadow camera).
    The trees (`Vegetation.js`) order each species' near set by how close across the sun a crown comes to the camera
    and draw in each shadow map only the prefix that can reach its box (the near cascade's 120 m box drew the whole
    800 m disc of the desktop tier's near set); the order is redone when the sun turns more than a degree.
  - `shadowDrawRange(mesh, (shadowCamera) => indexCount)` / `skipShadowPasses(mesh, (shadowCamera) => bool)`.
  - **Layer 1 (`NEAR_SHADOW_LAYER`) = "near-shadow-only casters"**: `skipShadowPasses(mesh, isFarCascade)` tags the
    mesh with layer 1 (in addition to layer 0). A render layer that filters casters per cascade natively should skip
    layer-1 objects in every cascade except the near one. (No world mesh uses it at the moment.)
  - **Layer 2 (`MOVING_SHADOW_LAYER`) = moving casters**: `movingCaster(object)` (render) tags an object and its
    children; a cached shadow map (`shadows.cache`) draws only these every frame. Tag anything that moves, animates or
    whose shadow depends on the camera (a dither fade) when the cache is on.
- **Static geometry is merged, then tiled.** World meshes are merged per material while building and split into
  XZ tiles at the end of `MapWorld.load` (`src/world/MeshChunker.js`, `MapWorld._chunkStatic`): sidewalks /
  structures 320 m tiles in the district (x2 in the filler ring, x8 beyond), ground 640 m, plugin meshes via their
  `chunk()` hook (Bay Bridge steel 400 m), the four filler-ring building sectors 640 m (district buildings are
  already built in a 7 x 7 grid of ~315 m chunks). The ground, the walk, the structures, the rails and the edge's
  closures are each one `TileBatch` (one draw call a pass for all their tiles, in world-space vertices: against tile
  meshes the bench pictures differ by float rounding, about one level of 255 in under 1 % of the pixels; the buildings
  and the waterfront keep tile meshes). The concrete's low relief (the walk's kerb faces, arrises, back
  faces and corner faces, the car parks' wheel stops: `SolidBuf.detail`, triangle class 1) is drawn only on the
  sidewalks / structures tiles within 160 m x `reach` of the camera (`DETAIL_FAR`, `TileBatch.detailFar`), where a kerb face
  is still two thirds of a pixel or more. Code that edits merged geometry in place (plugins: bridge,
  landmarks) must run before the tiling step. With streaming (default) buildings are not chunked: they are built per
  tile (district 7 x 7 chunks, 640 m squares in the filler ring) and marked `userData.streamed`.
- **Real point lights: at most 8** (`src/render/NearestLights.js`): forward-lit materials loop over every light
  on every fragment and on Apple GPUs the cost per light climbs steeply past ~8 (16 lamp lights: +4.6 ms at the
  Embarcadero at night). Lights go to lamps whose light sphere reaches the view frustum, nearest to a point ahead of
  the camera; the rest of the city's lamps are emissive only.
- **View-dependent world updates** read the camera from `world.atmo.camera` (the game sets it after load);
  `MapWorld.update(dt, cameraPos)` builds one view frustum per frame and hands it to the systems that cull.
- **Window units** (real openings + instanced window frames) exist only in detail cells within 300 m (8 x 8 cells,
  THREE.LOD with 5 % hysteresis); beyond that the parallax texture windows of the shell take over.
- **API evolution.** New behaviour arrives as an option or spec field whose default reproduces the previous
  behaviour (`test/car-sim.mjs` pins the Roadster spec bit-identically). Options that encode one game's world
  rules (tree canopies on kind-2 trunks, thin kinds 2/3) are opt-in in the base class and switched on by the
  game-facing preset (`ChaseRig`), never baked into lower layers.
- **Per-frame calls take positional args or reuse caller-owned objects** (`Minimap.update(dt, x, z, ...)`,
  `PhysicsWorld.surfaceAt(x, z, out)`, `DecalTrail.feed(..., normal)`); nothing in an update path allocates.
- **Rigs and controllers are inert until told otherwise where a switcher owns them:** camera rigs accept
  `{ active: false }`; `VehicleController.hold = true` freezes a vehicle on the ground (countdowns) and is
  never cleared by `reset()`.
- **Input that must survive a disabled map is declared, not hand-wired:** `alwaysOn: true` on an action (or a
  binding) keeps it live while `InputMap.enabled === false` (debug cameras, time-of-day / mute keys).

## Packaging

This repository is the package `@vibe/engine` (MIT): plain ES modules, `three >= 0.170` the only (peer) dependency,
subpath exports per layer (`@vibe/engine`, `@vibe/engine/<layer>`, `@vibe/engine/tools/*`), each with a `types`
condition pointing at the declarations `npm run types` emits from the JSDoc into `types/` (gitignored; `prepack`
emits them, so `npm pack` ships them). The `files` list in `package.json` says what ships; `npm run pack:check` lists
the tarball and its size. `npm run types:check` compiles `test/types/check.ts`, a strict TypeScript consumer of the
root and every subpath, so a JSDoc gap that would emit a wrong type fails CI. It installs from GitHub
(`npm install three github:BrandeisPatrick/web-engine`); it is not on the npm registry.
