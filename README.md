# <a name="web-engine"></a>[![web-engine — The 3D engine for coding agents. Browser games and 3D web pages on three.js.](https://brandeispatrick.github.io/web-engine/share.jpg)](https://brandeispatrick.github.io/web-engine/)

<div align="center">

[![CI](https://github.com/BrandeisPatrick/web-engine/actions/workflows/ci.yml/badge.svg)](https://github.com/BrandeisPatrick/web-engine/actions/workflows/ci.yml)
[![three.js 0.170+](https://img.shields.io/badge/three.js-0.170%2B-20252b.svg)](https://threejs.org/)
[![MIT licence](https://img.shields.io/badge/licence-MIT-00805f.svg)](LICENSE)

**[Start](#quick-start)** · **[Demos](#games-made-with-it)** · [Road trips](#road-trips) · [Docs](#documentation)

</div>

**web-engine** is a 3D engine for browser games and interactive web pages built with three.js. Its command line lets you and your
coding agent play a scene in a real browser and see what changed after each move.

<a name="start"></a><a name="requirements"></a>

## Quick start

The driving starter needs **Node.js 20.19+** and a browser with **WebGL2**.

```sh
npx https://brandeispatrick.github.io/web-engine/engine.tgz new my-game --template=drive
cd my-game
npm install
npm run dev
```

Open the URL Vite prints. To try another template, replace `drive` in the first command.

| Template | Try it in your browser |
| --- | --- |
| `drive` | [Drive a country road](https://brandeispatrick.github.io/web-engine/starter-drive/) with a chase camera, steering assist and tyre smoke. |
| `walk` | [Walk through a park at dusk](https://brandeispatrick.github.io/web-engine/starter-walk/) with character animation and footsteps. |
| `web` | [Turn and repaint a car](https://brandeispatrick.github.io/web-engine/starter-web/) on a product page, then take it for a drive. |

Each starter includes an `AGENTS.md` with the first files to edit and the commands to check your work.

[Get a starter prompt](https://brandeispatrick.github.io/web-engine/#start) · [Add to an existing project](#in-a-project-you-already-have)

## Testing

Try a handbrake turn in the driving starter. Leave Vite running and open a second terminal in `my-game`.
Use the URL Vite printed if it differs from the one below.

```sh
npx web-engine play http://localhost:5173/ drive:3 handbrake+left:1.6 drive:3
```

Each number gives the time in seconds to hold the controls. The car accelerates for three seconds,
slides through a left turn for 1.6 seconds, then accelerates again.

<table>
  <tr>
    <th width="33.33%">Drive</th>
    <th width="33.33%">Turn</th>
    <th width="33.33%">Return</th>
  </tr>
  <tr>
    <td align="center"><img src="https://raw.githubusercontent.com/BrandeisPatrick/web-engine/main/samples/home/play-1.webp" alt="Red car accelerating down a country road"><br>34 km/h</td>
    <td align="center"><img src="https://raw.githubusercontent.com/BrandeisPatrick/web-engine/main/samples/home/play-2.webp" alt="Car sliding sideways under the handbrake"><br>148° left</td>
    <td align="center"><img src="https://raw.githubusercontent.com/BrandeisPatrick/web-engine/main/samples/home/play-3.webp" alt="Car facing back down the road"><br>33 km/h</td>
  </tr>
</table>

`play` reports changes in speed, position and heading and saves screenshots in `engine-play/`.
Run **`npm test`** in a starter to check the whole project.

<details>
<summary><strong>Browser checks, touch controls and scripted play</strong></summary>

If the browser is missing, run `npx playwright install chromium`. If the game takes more than 90 seconds to load,
add `--timeout=240` to the `play` command.

In a starter, `npm test` runs `npx web-engine test`. It suggests fixes for failures and explains which checks it skipped.

| Check | Expected result |
| --- | --- |
| `loads` | The page starts on time, with no missing files or console errors. |
| `looks` | The first frame shows a scene. |
| `works` | Buttons and sliders change the page, including when 3D is unavailable. |
| `plays` | Controls change game state, replay is deterministic and an optional pilot can finish the game. |
| `speed` | The scene reaches 30 fps on a hardware GPU. |
| `phone` | Touch controls fit in both orientations and work when tapped. |
| `web` | Embedded scenes provide a poster, a pause button, reduced motion and a WebGL fallback. |
| `built` | The production build loads its files and responds to input. |

```sh
npx web-engine play http://localhost:5173/ --phone GAS:2 GAS+left:1
npx web-engine docs "car sounds"
npx web-engine test --json
```

For a longer run, [write a pilot](docs/HOWTO.md#let-a-pilot-play-the-game-to-its-end) and run
`npx web-engine play --pilot=pilot.mjs`. Every command supports `--json` and fixed exit codes.

</details>

## Games made with it

Choose a city to drive in your browser. Use **WASD** or the on-screen controls. Press **M** or tap **Map** for directions.

<table>
  <tr>
    <td width="50%" align="center">
      <a href="https://brandeispatrick.github.io/web-engine/atlanta-drive/">
        <img src="https://brandeispatrick.github.io/web-engine/cities/atlanta-drive.webp" alt="Pickup on an Atlanta freeway in the evening sun"><br>
        <strong>Atlanta</strong>
      </a>
    </td>
    <td width="50%" align="center">
      <a href="https://brandeispatrick.github.io/web-engine/nyc-night/">
        <img src="https://brandeispatrick.github.io/web-engine/cities/nyc-night.webp" alt="Two cars on a Manhattan avenue after dark"><br>
        <strong>New York</strong>
      </a>
    </td>
  </tr>
  <tr>
    <td align="center">
      <a href="https://brandeispatrick.github.io/web-engine/miami-drive/">
        <img src="https://brandeispatrick.github.io/web-engine/cities/miami-drive.webp" alt="Sports car passing the hotels on Ocean Drive"><br>
        <strong>Miami</strong>
      </a>
    </td>
    <td align="center">
      <a href="https://brandeispatrick.github.io/web-engine/chicago-drive/">
        <img src="https://brandeispatrick.github.io/web-engine/cities/chicago-drive.webp" alt="Blue saloon on the Chicago lakefront"><br>
        <strong>Chicago</strong>
      </a>
    </td>
  </tr>
</table>

<a name="metro-atlanta"></a>

<details>
<summary><strong>Metro Atlanta</strong> · Drive I-85 at sunset or follow a route to Stone Mountain</summary>

[![A V8 coupe on wet I-85 near Buford Highway at sunset](https://raw.githubusercontent.com/BrandeisPatrick/web-engine/main/docs/atlanta/northeast-expressway.jpg)](https://brandeispatrick.github.io/web-engine/atlanta-full/?start=northeast&time=17.99&car=v8-coupe&surface=wet)

[Drive I-85 at sunset](https://brandeispatrick.github.io/web-engine/atlanta-full/?start=northeast&time=17.99&car=v8-coupe&surface=wet)
or choose a route below. Distances are in-game distances. The roads outside the centre are shortened for play.

| Route | Distance |
| --- | ---: |
| [Emory Drive to Emory University](https://brandeispatrick.github.io/web-engine/atlanta-full/?start=emory-drive&to=emory&route=city) | 0.5 km |
| [Buford Highway to Doraville](https://brandeispatrick.github.io/web-engine/atlanta-full/?start=buford&to=doraville) | 1.8 km |
| [Sandy Springs to Buckhead](https://brandeispatrick.github.io/web-engine/atlanta-full/?start=sandy&to=buckhead) | 4.4 km |
| [Downtown to Stone Mountain via Druid Hills](https://brandeispatrick.github.io/web-engine/atlanta-full/?start=downtown&to=stone&route=city) | 14.4 km |

[![Metro Atlanta map with the route from Downtown to Stone Mountain highlighted in teal](https://raw.githubusercontent.com/BrandeisPatrick/web-engine/main/docs/atlanta/metro-map.jpg)](https://brandeispatrick.github.io/web-engine/atlanta-full/?start=downtown&to=stone&route=city)

On the map, choose **Route** for directions or **Start here** to move the car. On iPhone and iPad, tap **Continue**
if a long drive pauses to load the next area. The [Atlanta map guide](docs/ATLANTA_METRO.md) lists starting points
and route options.

</details>

<a name="run-the-games-locally"></a>

## Road trips

The **local development preview** adds 13 guided drives and six two-way highways between the four cities.
Run it from the repository. Production builds exclude the preview.

```sh
git clone --depth 1 https://github.com/BrandeisPatrick/web-engine.git
cd web-engine
npm ci
npm run dev
```

Open [Road trips on localhost](http://localhost:5190/dev/drives/?quality=mobile&phone). For a first trip, choose
**Atlanta** to **Miami**, set **On arrival** to **Ocean Drive Neon**, then select **Take the highway**.

[Route guide](docs/drives/PLAN.md) · [All local demos](http://localhost:5190/) · [Local Atlanta drive](http://localhost:5190/atlanta-drive/?start=downtown&to=stone&route=city)

## 3D in a web page

The [web starter](samples/starter-web/) shows a still image while the scene loads. Put an image inside
`<div id="car">` and use [the starter’s scene module](samples/starter-web/car.js) to add the interactive car.

```js
import { embedScene } from '@vibe/engine/web';

embedScene(document.getElementById('car'), {
  scene: () => import('./car.js'),
  label: 'The car. Drag it or use the arrow keys to turn it.',
});
```

The scene loads as it approaches the viewport, pauses off screen and respects reduced motion.
Visitors without WebGL keep the image. [Follow the recipe](docs/HOWTO.md#put-a-3d-scene-in-a-web-page)
or [connect the paint controls](docs/HOWTO.md#let-the-pages-own-controls-drive-a-scene).

## In a project you already have

Install `@vibe/engine` directly from the project site. The package includes TypeScript declarations and uses
[three.js](https://threejs.org/) **0.170+** as a peer dependency.

```sh
npm install three https://brandeispatrick.github.io/web-engine/engine-1.5.0.tgz
```

[Using the engine in another project](AGENTS.md#using-the-engine-from-another-project) covers bundlers, assets and credits.

<details>
<summary><strong>Set up physics, lighting and post-processing</strong></summary>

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

</details>

<a name="what-is-in-it"></a><a name="source-layout"></a>

### What to import

Import from `@vibe/engine` for the full API or choose a layer such as `@vibe/engine/physics`.
The source uses JavaScript ES modules with JSDoc types.

| Layer | Where to start |
| --- | --- |
| [core](src/core/) | `Engine` runs the simulation at 120 Hz. `PoseInterpolator` smooths motion between steps. |
| [physics](src/physics/) | `PhysicsWorld` simulates collisions. Add a `VehicleController` or `CharacterController` for movement. |
| [render](src/render/) | `Atmosphere` sets the sky and light. `PostFX` adds reflections, bloom and motion blur. |
| [anim](src/anim/) | `AnimationController` blends clips. Use `TwoBoneIK` for limbs and `Ragdoll` for falls. |
| [input](src/input/) and [camera](src/camera/) | Pair `VehicleInput` with `ChaseRig`, or `CharacterInput` with `FirstPersonRig`. |
| [audio](src/audio/) and [ui](src/ui/) | Connect `AudioBus` to `GameShell` for sound, pause and settings. |
| [world](src/world/) | `MapWorld` streams streets, buildings, traffic and vegetation from OpenStreetMap data. |
| [web](src/web/) and [stage](src/stage/) | `embedScene` places 3D on a page. `createStage` lights a single object in a studio. |

[Find an import by task](docs/API_BY_TASK.md) · [Read the API reference](ENGINE.md) · [Browse the 3D asset library](https://brandeispatrick.github.io/web-engine/assets/)

<a name="project-status"></a>

## Documentation

| Task | Guides |
| --- | --- |
| Build a game or a web page | [Agent guide](AGENTS.md) · [Recipes](docs/HOWTO.md) · [Asset catalogue](docs/ASSETS.md) |
| Explore or add a city | [Atlanta](docs/ATLANTA_METRO.md) · [Road trips](docs/drives/PLAN.md) · [Map guide](docs/MAP_GUIDE.md) · [Data tools](tools/README.md) |
| Check a change | [Commands](docs/COMMANDS.md) · [Test coverage](docs/CHECKS.md) · [Performance budgets](bench/README.md) |
| Understand the design | [Design notes](docs/DESIGN-NOTES.md) · [Before and after](docs/BEFORE-AFTER.md) · [Build story](docs/BUILD_STORY.md) |
| Follow releases | [Changelog](CHANGELOG.md) · [GitHub releases](https://github.com/BrandeisPatrick/web-engine/releases) |

## Development

Use the [local setup](#road-trips) to work on the demos or the engine. Run `npm run check` for a change and
`npm run check:full` before a release. Both need Chrome and a GPU.

<a name="tests"></a>

<details>
<summary><strong>Repository commands and sample pages</strong></summary>

### Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Serve the demos at [localhost:5190](http://localhost:5190/). |
| `npm run build` | Build the public demos into `dist/`. Run `npm run preview` to serve them on port 5191. |
| `npm test` | Run the [Node test suites](test/all.mjs), including the [docs check](test/docs.mjs). |
| `npm run types:check` | Emit declarations and compile a strict TypeScript consumer. |
| `npm run smoke` | Run the demos and starters in Chrome with Playwright. |
| `npm run catalog` | Regenerate the asset catalogue and its JSON index. |
| `npm run map:check -- <city>` | Check a city map without launching a browser. |
| `npm run bench` | Measure frame times for fixed camera positions. |
| `npm run pack:check` | List the files in the engine package. |

### Adding a sample page

Copy a starter to `samples/<name>/` with an `index.html`, then add a link in [the homepage](samples/index.html).
[Vite](vite.config.js) finds the new page and serves it at `/<name>/`. Put local experiments under `samples/dev/`
to keep them out of production builds.

### Demo flags

- `?quality=mobile` selects the lighter tier. Use `?quality=low`, `medium`, `high` or `ultra` to try a graphics level.
- `?graphics=reflections:off,shadows:ultra` overrides individual settings. See [rendering options](samples/shared/fx-flags.js).
- `?bench=1&size=1280x720` pauses the loop at load and fixes the drawing buffer size for measurements.
- In Atlanta, `?start=downtown&to=stone&route=city` follows city streets to Stone Mountain. Omit `&route=city` for the fastest route.

### Performance

`npm run perf -- atlanta-drive atlanta-drive-mobile` measures Atlanta on both tiers. Run `npm run perf` for the full
score. A score of 100 means every camera position met its frame budget. The checks also track image quality,
draw calls and memory. See [the benchmark guide](bench/README.md) and [optimisation runbook](bench/LOOP.md).

</details>

<a name="how-this-was-built"></a>

<details>
<summary><strong>How the four cities were built</strong></summary>

The original engine and demos were built with Claude. [The build story](docs/BUILD_STORY.md) describes how one
developer coordinated a team of AI agents to model the cars, build city streets and tune performance.
[Development stories](docs/stories/README.md) cover individual fixes, including how the team traced flicker
on the road. The [scoreboard](metric/README.md) and [measurement log](metric/attempts.jsonl) record the results.

</details>

## Credits

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under the ODbL.
The city credits list the sources, modifications and licences for [Atlanta](samples/public/atlanta/CREDITS.md),
[Chicago](samples/public/chicago/CREDITS.md), [Miami](samples/public/miami/CREDITS.md) and [New York](samples/public/nyc/CREDITS.md).

Shared textures and models include CC0 assets from [Poly Haven](https://polyhaven.com/) and
[Quaternius](https://quaternius.com/). Miami’s hero car uses the Khronos glTF sample *Car Concept*
(CC BY 4.0, logos removed).

## Licence

The engine code uses the [MIT licence](LICENSE). Assets retain the licences listed in
[the asset catalogue](docs/ASSETS.md) and their individual credits files.
