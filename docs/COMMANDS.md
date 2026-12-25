# Commands of this repository

For work on the engine itself and on the city games. A game or a page made with the engine needs only the five
commands of `npx web-engine` ([AGENTS.md](../AGENTS.md)). What each check proves, and its limits: [CHECKS.md](CHECKS.md).

Two test levels: run **`npm run check` for every change** (about 1.5 minutes on an M4) and **`npm run check:full`
before `npm run deploy` or a release** (about 9 minutes). Both need Chrome and the GPU. Each runs its steps in order (listed in
`test/check.mjs`), stops at the first failing step and ends with a table of step, result and seconds.

| Command | What it does |
|---|---|
| `npm ci` | Install (Node 20.19 or newer) |
| `npm run dev` | Dev server at http://localhost:5190 (port is strict: stop it when done) |
| `npm run check` | The quick level: `npm test`, `npm run types:check`, `npm run build`, then in headless Chrome `check-page` on both game starters, `nyc-drive`, `web-page`, `city-picker`, `sound-check`, `shell`, `howto` and `texture-compress` |
| `npm run check:full` | The quick level, then `npm run smoke`, `feature-matrix`, `played-frame`, `phone-start`, `drive-feel`, `car-camera`, `flicker` and `npm run perf` (exit code 2: perf's noise, run it again) |
| `npm test` | Every Node suite in `test/all.mjs`, no browser (includes the docs and recipe checks); in parallel, one process per CPU but one and only as many as the memory holds (`npm test -- --jobs=1` runs them one at a time) |
| `npm run types && npm run types:check` | Emit `types/` from the JSDoc, then compile a strict TypeScript consumer |
| `npm run build` | Build every page into `dist/` |
| `npm run smoke` | Every demo and starter on both quality tiers in headless Chrome (needs Chrome and a GPU) |
| `node test/browser/check-page.mjs <name>` | Load one page headlessly (`?autostart=1`), hold W for 2 s, fail on any console or page error |
| `node test/browser/traffic-shots.mjs <page> --shots=f.json --out=dir/prefix [--vehicles=dir] [--run=s]` | In-game pictures with the traffic near, from the chase camera's place behind traffic cars (five places, three views; `capture.mjs` has no traffic). The poses are written on the first run and reused, so a change to the cars is judged on the same shots; `--vehicles` serves the model cars' files from another folder (another commit's) for a before picture without touching the working tree; `--run` lets the traffic run that many seconds at the first shot first (a place away from the bench poses, given in the bake frame with `"bake": true`) |
| `node test/browser/nyc-drive.mjs` | Night NYC is a driving game: it loads clean, holding W drives the car down 7th Avenue, another car can be picked, each car's engine is heard (one voice, louder under throttle) |
| `node test/browser/web-page.mjs` | The engine's own `web-engine test` and `play` on the front page, the web page starter and the driving starter |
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
