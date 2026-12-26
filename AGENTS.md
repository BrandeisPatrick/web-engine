# AGENTS.md: building with `@vibe/engine`

A 3D engine for the web on three.js and WebGL2: browser games, and 3D scenes inside ordinary web pages. Plain ES modules
with JSDoc types, no editor, no build step of its own. **Use it for** a driving or walking game, a product people can
turn, a scene in a page. **Not for** 2D games, multiplayer servers or native apps.

## Start: copy a starter

| Template | What it is | Read first |
|---|---|---|
| `web` (`samples/starter-web/`) | An ordinary product page with two 3D scenes in it: a car to turn (studio light, paint picker) and a drive that loads on a click | `main.js`, then `car.js` |
| `drive` (`samples/starter-drive/`) | A car on a country road: steering assist, skid marks, chase camera, car sounds, start card, pause, touch | `main.js` |
| `walk` (`samples/starter-walk/`) | A realistic person walking in a park at dusk: animation, camera, lamp, footsteps | `main.js` |

A project of your own: `npx https://brandeispatrick.github.io/web-engine/engine.tgz new <folder> --template=web`. It
holds the starter, the files it loads and a short AGENTS.md. In this repository: copy the folder to `samples/<name>/`,
run `npm run dev`, open `http://localhost:5190/<name>/` (`vite.config.js` finds it). Every block of a starter says what
to change.

## Look up, do not guess

`npx web-engine docs "car sounds"` prints the import, the call, the recipe and the traps for a task; without words it
lists the tasks (here: `node tools/agent/cli.mjs docs ...`). The same as pages:
[docs/API_BY_TASK.md](docs/API_BY_TASK.md) (a row per task), [docs/HOWTO.md](docs/HOWTO.md) (recipes copied from code
that runs), [ENGINE.md](ENGINE.md) (the reference). Every source file starts with a header documenting its API.

## Check your work

Code that compiles says little about a game. After a change, run it and look at the pictures:

| Command | What it tells you |
|---|---|
| `npx web-engine test` | Opens the page in a real browser: `loads` (errors, missing files), `looks` (not blank), `works` (each control of a web page does something, also without 3D), `plays` (every key does something; the same keys give the same run; your `pilot.mjs` gets to the end), `speed`, `phone` (both ways up; a tap starts the game, the on-screen controls move it), `web` (picture first, pause button, reduced motion, no WebGL), `built` (in a project: the finished site opens, no file left out of the build). Exit code 3 when a check fails, each with what to try |
| `npx web-engine play drive:2 drive+left:1` | Presses keys for seconds of game time; after each move the game's state, what changed, and a picture. `--phone GAS:2` puts fingers on the on-screen controls; `--pilot=pilot.mjs` lets a function of yours play to the end (HOWTO "Let a pilot play the game to its end") |
| `npx web-engine poster --selector="#car"` | The still picture an embedded scene starts from |

All take an address or a folder, `--page=<path>` and `--json` (one object: `ok, command, data, error{code, message,
fix}, warnings, meta`). In this repository, for example:
`node tools/agent/cli.mjs play . drive:2 --page=starter-drive/`. For a change to the engine itself also run
`npm run check` (and `npm run check:full` before a release): [docs/COMMANDS.md](docs/COMMANDS.md).

**The page contract** is what those commands read. End a game's start-up code with

```js
window.__sample = createBenchHarness(engine, {
  name: 'my-game',
  state: () => ({ x: car.position.x, z: car.position.z, speed: car.speed }), // plain values: what a player would notice
  keys: { drive: 'KeyW', left: 'KeyA' },                                      // the names `play` takes, the main one first
  reset: () => car.reset(START, 0, physics),                                  // back to the start
}).setReady();
```

Without `state` and `keys` nobody can check that the game plays; `test` does not know whether it can be won: write a pilot. Extra fields added with `Object.assign` are copied once,
by value: expose state that changes through a function.

## In a web page

`embedScene(host, { scene: () => import('./car.js'), label })` (`@vibe/engine/web`) shows the `<img>` in the element
first, loads the scene when the page has loaded and the element comes near the screen, fades it in after its first frame,
stops it off screen and adds a pause button. It leaves the picture alone with data saver, a slow network, no WebGL, and
draws a still with reduced motion. Your scene function gets `{ container, still }` and returns `{ engine, dispose }`; it
must not call `engine.start()`. `createStage({ container, still })` (`@vibe/engine/stage`) is a ready studio for one
object. The page must work without the scene: `handle.scene` is null until it has loaded, and may stay null.

## Starting up without a stall

The first frames compile every shader and upload every texture, seconds on a phone, so they are
drawn and finished under the loading screen (`engine.warmUp()`: dt 0, nothing moves). Without it a phone shows a
black canvas under the HUD until the first frame is done. With a `GameShell` (the starters) end `boot()` with
`await shell.ready()` and do not call `engine.start()` yourself: it warms up under the shell's loading bar, starts the
loop, then shows the start card over a drawn frame. Without a shell, end `boot()` with
`loading.setLabel('Compiling shaders…'); await engine.warmUp(); engine.start(); loading.hide();` (a `LoadingScreen`
from ui, created first). docs/HOWTO.md "Start without a stall". If the device later drops the WebGL context, the
engine stops, shows a message with a Reload button (over the shell's cards) and the next `resolveQuality()` in that
tab comes up lighter; do not try to restore the context. A phone tab the OS kills for memory sends no event: a boot
marker (core/Quality.js, set by `resolveQuality()`, cleared after 15 s of frames) makes the next load lighter too.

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
- **Quality tiers are data.** Over the two tiers (`desktop`, `mobile`) the player picks Low, Medium, High or Ultra and single
  options: `shell.use({ engine, postfx })` lets the shell's Graphics card change them in play. `resolveQuality().settings` has groups (`engine`, `shadows`, `postfx`, `passes`,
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

## Known traps

- `new VehicleController()` with no spec is the **Roadster**: 2 t, about 1 MW, flies on `thrust`. A partial spec
  inherits every field you leave out from it. Start from `ROAD_CAR_SPEC` and spread it to tune.
- Fitting a skinned GLB to a height with `new THREE.Box3().setFromObject(model)` gives wrong bounds unless
  `model.updateMatrixWorld(true)` runs first.
- Animation clip names are the GLB's exact names (`HumanArmature|Man_Walk`, not `Walk`). A wrong name throws and lists
  the real ones.
- Lamp intensity is three.js `PointLight` intensity: 8 to 14 for a garden lamp (reach 14 m, decay 1.5; 14 over dark
  gravel and earth, as starter-walk), up to 260 for a city street lamp (reach 48 m, decay 2). At 1 the lamp is invisible
  and nothing warns you (on a desk, 0.3 m away, 1 is right: light falls with the square of the distance). The lamp's glass needs `emissiveIntensity` about 8 to glow through the dusk bloom.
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
- `vibe-engine` on npm is another project's package. Ours is not on npm: the command is `web-engine`, from the address
  above or the project's own `node_modules`.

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

`npm install three https://brandeispatrick.github.io/web-engine/engine-1.5.0.tgz` (a file on the project's site, a few MB;
`github:BrandeisPatrick/web-engine` also works but downloads this whole repository). The package has `src/`, `types/`,
`tools/`, this file, `ENGINE.md`, the docs named above, the three starters and the files they load. Any bundler that
handles `import.meta.env.BASE_URL` works; the starters use Vite. Other assets: copy them from `samples/public/` of the
repository to the same path in your public folder, with their row of `CREDITS.md`.

What nobody has verified yet (real phones, sound by ear): [docs/COMMANDS.md](docs/COMMANDS.md#what-nobody-has-verified).
