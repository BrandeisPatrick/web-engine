# web-engine

**A 3D engine your coding agent can test.** Make browser games and 3D web pages with three.js and WebGL2. The engine opens
what your agent built, plays it, and says what went wrong.

[![CI](https://github.com/BrandeisPatrick/web-engine/actions/workflows/ci.yml/badge.svg)](https://github.com/BrandeisPatrick/web-engine/actions/workflows/ci.yml)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-blue.svg)](LICENSE)
[![three.js 0.170+](https://img.shields.io/badge/three.js-0.170%2B-black.svg)](https://threejs.org)

**[See it](https://brandeispatrick.github.io/web-engine/)** · [Start](#start) · [Testing](#testing) ·
[3D in a web page](#3d-in-a-web-page) · [Games made with it](#games-made-with-it) · [Docs](#documentation)

## Start

Give this to your coding agent, or run it yourself (Node.js 20.19 or newer):

```sh
npx https://brandeispatrick.github.io/web-engine/engine.tgz new my-page --template=web
cd my-page
npm install
npm run dev
```

| Template | What you get |
|---|---|
| `web` | A product page with a car people can turn and paint, and a drive that loads on a click |
| `drive` | A car on a country road: steering, skid marks, chase camera, sound, touch, pause |
| `walk` | A person walking in a park at dusk: animation, camera, footsteps |

The project has a short `AGENTS.md`, so the agent knows where to start and how to check its work.

## Testing

`npx web-engine play` presses keys and tells what the game did. This is the driving starter (shortened):

```text
$ npx web-engine play drive:3 handbrake+left:1.6 drive:3
drive:3
  z: 0 -> -14.143
  speedKmh: 0 -> 34.387
  picture: engine-play/1.png
handbrake+left:1.6
  x: 1.75 -> -0.699
  heading: 0 -> 2.585
  speedKmh: 34.387 -> -0.851
  picture: engine-play/2.png
drive:3
  z: -21.122 -> -9.438
  speedKmh: -0.851 -> 33.164
  picture: engine-play/3.png
```

`--phone GAS:2 GAS+left:1` puts fingers on the on-screen controls instead. `--pilot=pilot.mjs` lets a few lines of your
own play the game to its end.

`npx web-engine test` opens the page in a real browser and checks it:

| Check | What it proves |
|---|---|
| `loads` | Ready in time, no errors, no missing files |
| `looks` | The picture is not blank |
| `works` | Each button and slider of a web page does something, also where there is no 3D |
| `plays` | Every key does something; the same keys give the same run; your `pilot.mjs` gets to the end |
| `speed` | At least 30 frames a second (judged only on a real GPU) |
| `phone` | Upright and sideways: nothing too wide, no control on top of another, a tap starts the game, the on-screen controls move it |
| `web` | A picture first, a pause button, still with reduced motion, stopped off screen, whole without 3D |
| `built` | The finished site, as a host serves it: no file left out, its controls work |

A failed check says what to try:

```text
FAIL  phone  sideways: no control on top of another: GAS and RST, CAM and GAS, LIFT and Pause and settings
             try: move them apart: a thumb presses the wrong one. A car on the ground: touchLayout: CAR_TOUCH_LAYOUT (input)
```

`npx web-engine docs "car sounds"` finds the lines of the docs about a task. Every command takes `--json` and has fixed
exit codes.

## 3D in a web page

```js
import { embedScene } from '@vibe/engine/web';

embedScene(document.getElementById('car'), {
  scene: () => import('./car.js'),
  label: 'A car you can turn',
});
```

The page shows a picture first and loads the 3D once it is ready and near the screen. The scene stops when it is
scrolled away, can be paused, turns with a finger, a mouse or the arrow keys, and leaves the picture alone on slow
connections, old devices and when anything fails. To show one model file and nothing else,
[`<model-viewer>`](https://modelviewer.dev) is simpler; this is for scenes you build and change with code.
[The recipe](docs/HOWTO.md#put-a-3d-scene-in-a-web-page) and [the starter](samples/starter-web/).

## What is in it

| Area | What it provides |
|---|---|
| **Core** | 120 Hz fixed step with render interpolation, a systems registry, adaptive resolution, asset loading (glTF with KTX2, Draco and meshopt), a CPU / GPU profiler, quality tiers and graphics levels from Low to Ultra |
| **Physics** | Deterministic and pure JavaScript. Rigid bodies, joints, cloth, ropes, soft bodies, buoyancy and fracture share one XPBD solver; vehicle and character controllers sit on top |
| **Rendering** | Forward MSAA or G-buffer + TAA, clustered lights, cascaded shadows, ambient occlusion, screen-space reflections, volumetric light, water, bloom, motion blur, depth of field, colour LUTs and GPU particles |
| **Animation** | State machine with blend trees, two-bone and CCD inverse kinematics, ragdolls |
| **Input and camera** | Keyboard, mouse, gamepad and touch (floating sticks, safe-area aware); chase, orbit, free-fly, third-person and first-person rigs |
| **Audio and UI** | Synthesised music and effects, positional sound, sample playback; DOM HUD widgets and a settings menu |
| **Worlds** | City worlds baked from OpenStreetMap and terrain data: roads, buildings, props, vegetation, water, tile streaming and traffic. Built for map-scale cities; a small track or arena uses `PhysicsWorld` with a heightfield and its own meshes |

The source is plain ES modules with JSDoc types. TypeScript declarations ship with the package.

## In a project you already have

It installs from a file on the project's site; it is not on the npm registry.

```sh
npm install three https://brandeispatrick.github.io/web-engine/engine-1.5.0.tgz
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

The API, layer by layer, is in [ENGINE.md](ENGINE.md). The city
demos under `samples/` are full games spread over many modules each; read them for one technique at a time rather
than as a template. Using the engine from another project, and which files to copy with it:
[AGENTS.md](AGENTS.md#using-the-engine-from-another-project).

### What to import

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
| `@vibe/engine/ui` | HUD widgets (`UILayer`, `Panel`, `Readout`, `Gauge`, ...), `GameShell` with its graphics menu, `QualityMenu` |
| `@vibe/engine/web` | `embedScene`: a scene inside an ordinary web page |
| `@vibe/engine/stage` | `createStage`: a studio for one object to turn and look at |
| `@vibe/engine/world` | `MapWorld` and its systems: terrain, roads, buildings, props, traffic, vegetation, water, `TileStreamer` (and a re-export of `NearestLights`) |

## Games made with it

Four real cities, built from OpenStreetMap data, to drive in the browser:
[Atlanta](https://brandeispatrick.github.io/web-engine/atlanta-drive/) ·
[New York](https://brandeispatrick.github.io/web-engine/nyc-night/) ·
[Miami](https://brandeispatrick.github.io/web-engine/miami-drive/) ·
[Chicago](https://brandeispatrick.github.io/web-engine/chicago-drive/)

Drive with **WASD** or the on-screen controls; **M** opens the map.

[![A V8 coupe and pickup on wet I-85 at sunset near Buford Highway. Open this drive.](docs/atlanta/northeast-expressway.jpg)](https://brandeispatrick.github.io/web-engine/atlanta-full/?start=northeast&time=17.99&car=v8-coupe&surface=wet)

[Drive I-85 at sunset](https://brandeispatrick.github.io/web-engine/atlanta-full/?start=northeast&time=17.99&car=v8-coupe&surface=wet) ·
[Explore the neighborhoods around Emory](https://brandeispatrick.github.io/web-engine/atlanta-full/?start=emory-drive&to=emory&route=city)

### Metro Atlanta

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

### Run the games locally

```sh
git clone --depth 1 https://github.com/BrandeisPatrick/web-engine.git
cd web-engine
npm ci
npm run dev
```

Open [the front page](http://localhost:5190/), [Atlanta](http://localhost:5190/atlanta-drive/) or
[the Stone Mountain route](http://localhost:5190/atlanta-drive/?start=downtown&to=stone&route=city).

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

The engine on the site is version **1.5.0**; the last tagged release is **1.3.0**. Releases are on the
[releases page](https://github.com/BrandeisPatrick/web-engine/releases), and [CHANGELOG.md](CHANGELOG.md) lists what
changed in each.

## Documentation

- [Atlanta Drive](docs/ATLANTA_METRO.md) covers the 32 destinations, route links, map sources and mobile graphics.
- [AGENTS.md](AGENTS.md): the short guide, for people and coding agents.
- [docs/API_BY_TASK.md](docs/API_BY_TASK.md): what to import and call, a row per task.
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
- `?quality=low|medium|high|ultra` sets the graphics for one visit (`desktop` is high, `mobile` is low), and
  `?graphics=reflections:off,shadows:ultra` single options. Atlanta can still lower them during mobile recovery.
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
- `samples/`: the demos and the three starters; `tools/`: the data bakers ([tools/README.md](tools/README.md)); `bench/`: the performance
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
