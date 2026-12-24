# Atlanta Drive

[![CI](https://github.com/BrandeisPatrick/web-engine/actions/workflows/ci.yml/badge.svg)](https://github.com/BrandeisPatrick/web-engine/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/BrandeisPatrick/web-engine?include_prereleases&label=release)](https://github.com/BrandeisPatrick/web-engine/releases)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-blue.svg)](LICENSE)
[![three.js 0.170+](https://img.shields.io/badge/three.js-0.170%2B-black.svg)](https://threejs.org)

**[Play Atlanta Drive](https://brandeispatrick.github.io/web-engine/atlanta-full/)** ·
[Metro map](#metro-atlanta) ·
[Run locally](#run-atlanta-locally) ·
[Engine reference](ENGINE.md)

Start on Peachtree Street, take the Downtown Connector or head east to Stone Mountain.
Drive in your browser with **WASD** or the on-screen controls.

[![A V8 coupe and pickup on wet I-85 at sunset near Buford Highway. Open this drive.](docs/atlanta/northeast-expressway.jpg)](https://brandeispatrick.github.io/web-engine/atlanta-full/?start=northeast&time=17.99&car=v8-coupe&surface=wet)

[Drive I-85 at sunset](https://brandeispatrick.github.io/web-engine/atlanta-full/?start=northeast&time=17.99&car=v8-coupe&surface=wet) ·
[Explore the neighborhoods around Emory](https://brandeispatrick.github.io/web-engine/atlanta-full/?start=emory-drive&to=emory&route=city)

## Metro Atlanta

Choose from **32 destinations** across **130.9 km²**, with all of I-285 and the
freeways inside it. The highlighted route follows **14.4 km** of city streets
from Downtown through Druid Hills to Stone Mountain. Select the map to drive it.

[![Atlanta Drive map showing the route to Stone Mountain in teal, with Emory University, Buford Highway and Sandy Springs along the northern roads.](docs/atlanta/metro-map.jpg)](https://brandeispatrick.github.io/web-engine/atlanta-full/?start=downtown&to=stone&route=city)

| Drive | In-game distance | Route |
| --- | ---: | --- |
| [Emory Drive to Emory University](https://brandeispatrick.github.io/web-engine/atlanta-full/?start=emory-drive&to=emory&route=city) | 0.5 km | City streets |
| [Buford Highway to Doraville](https://brandeispatrick.github.io/web-engine/atlanta-full/?start=buford&to=doraville) | 1.8 km | Fastest |
| [Sandy Springs to Buckhead](https://brandeispatrick.github.io/web-engine/atlanta-full/?start=sandy&to=buckhead) | 4.4 km | Fastest |
| [Downtown to Stone Mountain](https://brandeispatrick.github.io/web-engine/atlanta-full/?start=downtown&to=stone&route=city) | 14.4 km | City streets |

Press **M** or tap **Map** to choose a destination. **Route** gives directions from your car.
**Start here** moves you there. On iPhone and iPad, long drives can pause to load
the next area. Tap **Continue** to resume from rest with your route intact.

The [map guide](docs/ATLANTA_METRO.md) lists every starting point. Roads outside the centre are shortened
for play. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

## Run Atlanta locally

With Node.js 20.19 or newer, run

```sh
git clone https://github.com/BrandeisPatrick/web-engine.git
cd web-engine
npm ci
npm run dev
```

Open [Peachtree Street](http://localhost:5190/atlanta-drive/) or
[the Stone Mountain route](http://localhost:5190/atlanta-drive/?start=downtown&to=stone&route=city).
The local game lives at `/atlanta-drive/`. Its public GitHub Pages address uses `/web-engine/atlanta-full/`.

## Inside web-engine

Atlanta Drive is built with **web-engine**, a Three.js and WebGL2 engine for the browser.
[The game source](samples/atlanta-drive/) uses the engine's vehicle physics, street network,
traffic, lighting and audio. The engine ships as `@vibe/engine` with `three` as its only dependency.

[Engine reference](ENGINE.md) · [Build a game](AGENTS.md) · [Asset library](docs/ASSETS.md) · [Changelog](CHANGELOG.md)

| Area | What it provides |
|---|---|
| **Core** | 120 Hz fixed step with render interpolation, a systems registry, adaptive resolution, asset loading (glTF with KTX2, Draco and meshopt), a CPU / GPU profiler and quality tiers |
| **Physics** | Deterministic and pure JavaScript. Rigid bodies, joints, cloth, ropes, soft bodies, buoyancy and fracture share one XPBD solver; vehicle and character controllers sit on top |
| **Rendering** | Forward MSAA or G-buffer + TAA, clustered lights, cascaded shadows, ambient occlusion, screen-space reflections, volumetric light, water, bloom, motion blur, depth of field, colour LUTs and GPU particles |
| **Animation** | State machine with blend trees, two-bone and CCD inverse kinematics, ragdolls |
| **Input and camera** | Keyboard, mouse, gamepad and touch (floating sticks, safe-area aware); chase, orbit, free-fly, third-person and first-person rigs |
| **Audio and UI** | Synthesised music and effects, positional sound, sample playback; DOM HUD widgets and a settings menu |
| **Worlds** | City worlds baked from OpenStreetMap and terrain data: roads, buildings, props, vegetation, water, tile streaming and traffic. Built for map-scale cities; a small track or arena uses `PhysicsWorld` with a heightfield and its own meshes |

The source is plain ES modules with JSDoc types. TypeScript declarations ship with the package.

## Getting started

### Start a game from a starter

The quickest way in is to copy a starter: `samples/starter-walk/` (a third-person walker with an animated character)
or `samples/starter-drive/` (a car on a road). Each is one `main.js` of under 200 lines that uses only the public
imports. Copy the folder to `samples/<name>/`, run `npm run dev` and open `http://localhost:5190/<name>/`.
[AGENTS.md](AGENTS.md) is the short guide (commands, conventions, the API by task, known traps) and
[docs/HOWTO.md](docs/HOWTO.md) has one tested recipe per task.

### Use the engine in a project

The package installs from GitHub; it is not on the npm registry.

```sh
npm install three github:BrandeisPatrick/web-engine
```

```js
import { Engine, Atmosphere, PostFX, PhysicsWorld } from '@vibe/engine';

const physics = new PhysicsWorld();
const engine = new Engine({ container: document.body, fixedHz: 120, physics });
const { scene, camera, renderer } = engine;

const atmosphere = new Atmosphere({ scene, renderer, camera, timeOfDay: 'noon' });
const postfx = new PostFX(renderer, scene, camera, {
  atmosphere,
  width: innerWidth,
  height: innerHeight,
  pixelRatio: engine.pixelRatio,
  gbuffer: true, // every render feature is an option, off by default
  aa: 'taa',
});
engine.renderFn = (sc, cam, dt) => postfx.render(dt);
engine.onResize = (w, h, pr) => postfx.setSize(w, h, pr); // keep PostFX at the window size

engine.addSystem({ lateUpdate: (dt) => atmosphere.update(camera.position, dt) }, 'world');
await engine.load();
engine.start();
```

The API, layer by layer, is in [ENGINE.md](ENGINE.md). For a whole game to copy, start from a starter (above). The
demos under `samples/` are full games spread over many modules each; read them for one technique at a time rather
than as a template. Using the engine from another project, and which files to copy with it:
[AGENTS.md](AGENTS.md#using-the-engine-from-another-project).

### Entry points

Import everything from `@vibe/engine`, or one layer at a time:

| Import | Contents |
|---|---|
| `@vibe/engine/core` | `Engine`, `Profiler`, `Assets`, `Events`, `Clock`, deterministic math, `PoseInterpolator`, quality tiers (`resolveQuality`), the bench harness |
| `@vibe/engine/physics` | `PhysicsWorld`, `VehicleController` (+ `ROAD_CAR_SPEC`), `CharacterController`, `DynamicsWorld`, `Cloth`, `Rope`, `SoftBody`, `Buoyancy`, `FracturedBody` |
| `@vibe/engine/render` | `Atmosphere`, `PostFX`, `ClusteredLights`, `GpuParticleSystem`, `NearestLights`, `TextureSets`, shadows, instancing and LOD |
| `@vibe/engine/anim` | `AnimationController`, `TwoBoneIK`, `CCDIK`, `Ragdoll` |
| `@vibe/engine/input` | `InputMap`, `TouchControls`, `VehicleInput`, `CharacterInput`, `PointerLock` |
| `@vibe/engine/camera` | `ChaseRig`, `OrbitRig`, `FreeFlyRig`, `ThirdPersonRig`, `FirstPersonRig` |
| `@vibe/engine/audio` | `AudioBus`, synth voices (`playTone`, ...), `PositionalAudio`, `SamplePlayer`, `VehicleAudio`, `CityAmbience` |
| `@vibe/engine/ui` | HUD widgets (`UILayer`, `Panel`, `Readout`, `Gauge`, ...), `QualityMenu` |
| `@vibe/engine/world` | `MapWorld` and its systems: terrain, roads, buildings, props, traffic, vegetation, water, `TileStreamer` (and a re-export of `NearestLights`) |

## Performance

`npm run perf -- atlanta-drive atlanta-drive-mobile` measures Atlanta on both graphics tiers.
The full `npm run perf` command renders fixed camera poses on both
quality tiers and reduces the result to one score (100 means every pose meets its frame budget). A change counts as
an improvement only if the score rises and the picture, the draw counters and the memory use stay inside their
guards. [bench/README.md](bench/README.md) describes the score, the guards and the baseline.

## How this was built

[The Atlanta development notes](docs/ATLANTA_METRO.md) cover the map expansion, local architecture,
traffic, wet roads, lighting, car sounds and mobile rendering.

<details>
<summary>Earlier engine development and team credits</summary>

The four-cities round (Atlanta and Chicago, the Blender cars, the corner map, freeway merges, the city picker, the
speed work, and a second day of fixes after the owner drove it) was built in a night and a day by one person
directing a team of AI agents:

| Role | Model | What it did |
|---|---|---|
| Orchestrator, 1 session | Claude Fable 5.2 | Planned the tracks, wrote the briefs, reviewed pictures and diffs, merged, kept the metrics |
| Engineers and base modellers, 34 agents | Claude Opus 5.5 | Engine features, the new cities, tests, measurement, the first model of every car |
| Detail modellers, 8 agents | Claude Fable 5.2 | Took each Blender car from a base shape to a finished model; the freeway kit; Atlanta's leaves and bark |
| Page plumbing, 1 agent | Claude Sonnet 5.5 | The city picker |

By the evening of 6 December 43 agents had made about 9,800 tool calls over about twenty-three hours on one Mac mini
(71 agents by the afternoon of the 7th), each track in its own git worktree and branch. After every merged track the same seven numbers were measured and appended to
[`metric/attempts.jsonl`](metric/attempts.jsonl) with the model that did the work, so a change that made the picture
prettier and the game slower shows as exactly that. The numbers caught a freeze the released build already had,
shaders compiling in the middle of play, and a metric that measured the wrong thing (and was replaced).

**[The build story](docs/BUILD_STORY.md)** has the whole account: the team, the house rules, the two-model car
pipeline, what the metric taught, and what went wrong. **[metric/README.md](metric/README.md)** is the scoreboard.
**[docs/stories](docs/stories/README.md)** tells ten single episodes on their own, each from the owner's own words:
how the flashing road was found, how the real map was used, how the subagents were run, and more.

</details>

## Requirements

| Needs | Version |
|---|---|
| **Browser** | WebGL2. The demos are developed and measured in Chrome, with a lighter tier for phones and tablets |
| **three** | 0.170 or newer (peer dependency); developed against 0.180 |
| **Node** | 20.19 or newer, to run the demos, the tests and the build |

## Project status

The current release is **1.3.0**; **1.2.0** was the release before. All are on the
[releases page](https://github.com/BrandeisPatrick/web-engine/releases), and [CHANGELOG.md](CHANGELOG.md) lists what
changed in each.

## Documentation

- [Atlanta Drive](docs/ATLANTA_METRO.md) covers the 32 destinations, route links, map sources and mobile graphics.
- [AGENTS.md](AGENTS.md): the short guide for building a game, for people and coding agents.
- [docs/HOWTO.md](docs/HOWTO.md): one recipe per task, each a checked copy of code that runs.
- [ENGINE.md](ENGINE.md): the reference: what the engine provides today, layer by layer.
- [docs/DESIGN-NOTES.md](docs/DESIGN-NOTES.md): design history, measurements and the record of decisions.
- [CHANGELOG.md](CHANGELOG.md): what changed in each release.
- [docs/BEFORE-AFTER.md](docs/BEFORE-AFTER.md): captures of the demos before and after the latest release.
- [docs/ASSETS.md](docs/ASSETS.md): the asset catalogue, generated by `tools/catalog-assets.mjs`.
- [bench/README.md](bench/README.md): how performance is scored and guarded.
- [metric/README.md](metric/README.md): the few numbers every change is measured by, and each attempt's row.
- [docs/BUILD_STORY.md](docs/BUILD_STORY.md): how the four-cities round was built by a team of AI agents.
- [docs/stories/](docs/stories/README.md): short stories of single episodes from that round.
- [tools/README.md](tools/README.md): the map, terrain and texture bakers.
- [docs/CHECKS.md](docs/CHECKS.md): every check that answers "is this wrong, and where?" without a person driving the
  game, with its command; and how agents share one machine.
- [docs/MAP_GUIDE.md](docs/MAP_GUIDE.md): how to extend a city's map or add a city, step by step, with the gate after
  each step (`npm run map:check -- <city>`).

## Development

<details>
<summary><b>Scripts, demo flags, tests and source layout</b></summary>

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Serves the demos at http://localhost:5190 |
| `npm run build` | Builds every demo into `dist/`; `npm run preview` serves the build at http://localhost:5191 |
| `npm run check` | The quick test level, for every change: `npm test`, the type check, the build and the quick browser scripts (`test/check.mjs`) |
| `npm run check:full` | The full level, before a deploy or a release: the quick level, then smoke, played-frame, phone-start, drive-feel, car-camera, flicker and perf |
| `npm test` | Runs every headless suite listed in `test/all.mjs`, in parallel |
| `npm run catalog` | Rebuilds the asset catalogue (`samples/public/catalog/catalog.json`, `docs/ASSETS.md`) from `tools/asset-registry.mjs`; `npm run catalog:thumbs -- --only=<id>` renders thumbnails in Chrome |
| `npm run types` | Emits TypeScript declarations into `types/`; `npm run types:check` compiles a strict TypeScript consumer against them |
| `npm run smoke` | Drives the demos in Chrome with Playwright and checks stability and the look limits |
| `npm run bench` | Measures frame times per pose ([design notes, "Measurement protocol"](docs/DESIGN-NOTES.md#measurement-protocol)) |
| `npm run map:check -- <city>` | Every map gate that needs no browser, for one city or any `city.json` ([docs/MAP_GUIDE.md](docs/MAP_GUIDE.md)) |
| `npm run perf` | Computes the performance score and compares it with the committed baseline; `bench/LOOP.md` is the runbook for an unattended optimisation loop |
| `npm run deploy` | Replaces the Pages site with the demo build. The separate `atlanta-full/` (the public Atlanta links) and `four-cities/` stay as they are; `node tools/deploy-pages.mjs --dry` lists what would change |
| `npm run pack:check` | Lists the package tarball |

Installed as a git submodule listed in a game's `workspaces`, the engine resolves as `@vibe/engine`
(`node_modules/@vibe/engine -> engine`).

### Demo flags

- Atlanta accepts `?start=downtown&to=stone` for the fastest route. Add `&route=city` to avoid freeways.
- `?quality=desktop|mobile` requests a graphics tier for one visit. Atlanta can still lower it during mobile
  recovery. The old `low|high` options also work. See `resolveQuality` in `src/core/Quality.js`.
- `window.__sample` is the bench harness (poses, settings, `run(plan)`; `createBenchHarness` in `src/core/Bench.js`):
  always on in the demos and the starters. `?bench=1&size=WxH` freezes the loop at load and pins the drawing buffer
  size.
- Render flags shared by the demos are in `samples/shared/fx-flags.js`: `?gbuffer=1`, `?aa=taa|fxaa|msaa`,
  `?shadows=pcf|fast|pcss`, `?cascades=2|3|4`, `?ssr=1`, `?volumetric=1`, `?motionblur=1`, `?dof=1`,
  `?lut=warm|bleach`, `?aonormals=gbuffer`.
- `?look=low` (nyc-night, miami-drive): the earlier low-key grade of the same scene (darker, one warm hue family).
  The default is the brighter, two-temperature open look (`?look=open` still works), the one the smoke look gate
  checks; `low` is checked only for a black or blown-out frame.
- The earlier test samples (Canyon Run, the procedural city, Character, the physics sandbox) were removed in favour
  of the current demos; they are in git history (`git show fc73161:samples/<name>/main.js`). The Halloween game
  (Midnight Candy Run) is retired and kept on the branch `archive/halloween`.

### Tests

`npm test` runs the suites listed in `test/all.mjs` in Node, with no browser, several at a time (the few whose time or
heap limits a busy machine could break run one by one afterwards):

- `test/car-sim.mjs`: the vehicle model (`ROADSTER_SPEC`) and the PhysicsWorld queries; the determinism gate
  (bit-identical since 0.4.0).
- `test/world-build.mjs`, `world-lights`, `vehicles-hd`, `scenery`: the procedural city built headless, its stats,
  queries and 10 s of traffic; the vehicle detail levels; the starters' country road, park corner and ground cover.
- `test/core.mjs`, `quality`, `shell`, `look-stats`, `memory`, `texture-manifest`, `assets`, `rigs`, `camera-feel`,
  `character-input`, `steering-assist`, `anim`, `character-sim`, `car-visual`: core services, the quality tiers, the
  game shell's state and settings, the look statistics, memory trimming, loaders, camera rigs and their road feel,
  input and the steering assist, animation, the character controller and the drivable car body.
- `test/audio-dsp.mjs`, `audio-voices`, `audio-bank`: the sound kit's presets measured one by one, the voice policy and
  the mixer graphs.
- `test/dyn-*.mjs`, `cloth-mesh`, `character-dyn`, `ragdoll`: the dynamics, from shapes and joints to cloth, soft
  bodies, buoyancy and fracture.
- `test/gpu-particles.mjs`, `clustered`, `shadows`, `skip-unlit`, `postfx-options`, `render-scale`, `gbuffer-chunks`,
  `ssr-ao`, `volumetric`, `blur-dof-lut`, `water`, `tyre-fx`: the render pipeline's shaders, options and defaults, and
  the tyre marks and smoke.
- `test/miami-car.mjs`, `nyc-cars`, `nyc-traffic-mix`: the demos' cars (0-100 km/h, top speed, braking, a corner), rules and engine options.
- `test/agent-usability.mjs`: the APIs the starters rely on (road-car spec, texture ids, clip errors, static boxes).
- `test/docs.mjs`: the docs name only paths, links and `@vibe/engine` imports that exist, and every recipe in
  docs/HOWTO.md equals its marked source region. `test/howto.mjs` runs the Node recipes (`test/howto/recipes.js`).
- `test/asset-catalog.mjs`: the asset catalogue is in step with the files (every `samples/public` file covered,
  credits complete, generated `catalog.json` and `docs/ASSETS.md` current).

`test/browser/` (`smoke`, `bench`, `perf`, `played-frame`, `howto`, `check-page`, `nyc-drive`, `phone-start`,
`shell`, `sound-check`, `drive-feel`, `car-camera`, `flicker`) needs Chrome and runs locally. `smoke` covers the demos and the
starters, each also as a `-mobile` page (the same page on the mobile tier), and the two demos once more as a `-low`
page (`?look=low`, one pose); `bench` takes `nyc-night`, `miami-drive`
and their `-mobile` pages. `howto` runs the browser-only recipes (clustered lights, GPU particles, vehicle sound) on
the starter-drive page; `check-page <name>` loads one page and
fails on any error; `nyc-drive` loads Night NYC, holds W and checks the car drives down 7th Avenue and that another car
can be picked; `played-frame` times the two city demos' frames as played (nyc-night with the throttle held; production build, vsync off: the median
and p95 interval against a budget, no `getParameter` round trip in the frame); `phone-start` loads every demo and
starter in play mode and checks the start-up (the loading
screen stays until a frame is drawn, no long frame after it), a forced context loss (the Reload notice, no further
errors) and the lighter reload; `flicker` measures how much nyc-night's bench views flicker standing still (TAA
jittering, as in play) and fails a view over its budget (it guards the far glass of the facades). The scripts share `test/browser/playwright.config.mjs` (`startVite`, `launchChrome`,
`loadSample`, `watchErrors`) and wait for the page to set `window.__sample.ready` (`createBenchHarness(...)
.setReady()`); a page without it fails after the timeout. CI (`.github/workflows/ci.yml`, Node 26) runs `npm test`,
the build and `types:check`.

### Adding a sample page

Put it in `samples/<name>/index.html` (copying a starter folder is the quickest way). `vite.config.js` finds every
such folder, so the dev server serves it at `/<name>/` and `npm run build` includes it; `public`, `shared` and `dev`
are not pages. Add a link in `samples/index.html`.

### Source layout

- `src/core/`: `Engine`, `Profiler`, `Assets`, `Events`, `Clock`, `Entity`, deterministic math, the bench harness,
  the quality tiers (`Quality.js`), `PoseInterpolator`.
- `src/physics/`: `PhysicsWorld`, `VehicleController`, `CharacterController`, and `dynamics/` (the XPBD solver,
  `Cloth`, `Rope`, `SoftBody`, `Buoyancy`, `FracturedBody`, a Worker client).
- `src/render/`: `Atmosphere`, `PostFX`, `ClusteredLights`, `NearestLights`, shadows, `GpuParticleSystem`, instancing / LOD /
  impostors, `TextureSets` (KTX2), `SoftMeshes`, `FractureMesh`, `PhysicsDebug`.
- `src/anim/`: `AnimationController`, `TwoBoneIK`, `CCDIK`, `Ragdoll`.
- `src/input/`, `src/camera/`, `src/audio/`, `src/ui/`: input maps and touch controls, camera rigs, `AudioBus` and
  synth voices, HUD widgets.
- `src/world/`: `MapWorld` and its systems (terrain, roads, buildings, props, traffic, vegetation, water). The data
  contracts are in [ENGINE.md, "World"](ENGINE.md#world).
- `samples/`: the demos and the two starters; `tools/`: the data bakers ([tools/README.md](tools/README.md)); `bench/`: the performance
  budgets and runbook.

</details>

## Credits

- [Atlanta map and asset credits](samples/public/atlanta/CREDITS.md) include the OpenStreetMap sources and the changes made for driving.
- **Map data** © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL).

<details>
<summary>Shared assets and original engine credits</summary>

- **Textures and models** are from [Poly Haven](https://polyhaven.com) and [Quaternius](https://quaternius.com)
  (CC0), and the Miami hero car is the Khronos glTF sample "Car Concept" (CC-BY 4.0, logos removed).
- Each demo lists every file, author and licence in its own credits:
  [Atlanta](samples/public/atlanta/CREDITS.md), [Chicago](samples/public/chicago/CREDITS.md),
  [NYC](samples/public/nyc/CREDITS.md), [Miami](samples/public/miami/CREDITS.md). [docs/ASSETS.md](docs/ASSETS.md)
  has them all in one list.

The original engine and demos were built with Claude (AI agents).

</details>

## Licence

The engine's code is released under the [MIT licence](LICENSE). Assets under `samples/public/` keep the licences
listed in their credits files.
