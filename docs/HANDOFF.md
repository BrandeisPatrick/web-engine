# Handoff

**26 December 2026, version 1.5.0, `main` at `6512a384`.** For the agent that takes over with nothing but this
repository. Feature work is paused on the owner's word. Statements marked *(inferred)* were read out of the code or the
git history by the writer of this page, not told by the owner or by whoever did the work.

This page replaces the pilot's handoff of 16 December, whose branches are all merged. The old text:
`git show 6512a384:docs/HANDOFF.md`.

## What this is, in plain words

A 3D engine for the browser, and four driving games made with it. A player opens a link on a phone or a computer and
drives through a real city, built from OpenStreetMap data: Atlanta, New York, Miami or Chicago. The engine is also meant for coding agents: an agent
can start a project from it, play what it made and be told what went wrong.

- Repository (public, MIT): https://github.com/BrandeisPatrick/web-engine
- The site: https://brandeispatrick.github.io/web-engine/
- The games: [Atlanta](https://brandeispatrick.github.io/web-engine/atlanta-drive/), [New York](https://brandeispatrick.github.io/web-engine/nyc-night/), [Miami](https://brandeispatrick.github.io/web-engine/miami-drive/), [Chicago](https://brandeispatrick.github.io/web-engine/chicago-drive/).
- **Who it is for:** players, on phones above all (the owner's words in December: "our target users for mobile"), and people who build
  with coding agents.
- **What the owner wants next:** the games more realistic and more detailed on phones, and an answer to browser or app.

## Words used here

| Word | Meaning |
|---|---|
| The owner | The person whose project this is. Public text never names them |
| Tier | A set of graphics settings: `desktop` or `mobile`. `?quality=mobile` in the address forces the phone's |
| Pixel ratio | How many pixels are drawn for one point of the screen. An iPhone's screen has 3; Atlanta draws 1 there |
| Bench view, pose | A fixed camera place each game has, so that two runs can be compared. Atlanta's: `downtown`, `merge`, `skyline` |
| Budget | The most a view may cost: milliseconds, triangles, memory, download. `bench/budgets.json` |
| Bake | Turning map data into the files a game loads. `tools/bake-map.mjs`, [MAP_GUIDE.md](MAP_GUIDE.md) |
| Area | The part of a city round the car that a phone downloads and builds, in place of the whole map |
| Pilot | A trial on one small part of Atlanta in December. Finished and merged |
| Stored light | Light worked out ahead of time and read by the game. A trial, off unless the address has `?light` |
| Software drawing | Chrome without a graphics chip, as in a cloud container. Right pictures, meaningless speeds |

## Read in this order

1. [AGENTS.md](../AGENTS.md): what the engine is, how to use it, the traps.
2. [COMMANDS.md](COMMANDS.md): every command, and what nobody has verified.
3. The top entry of [CHANGELOG.md](../CHANGELOG.md) ("Unreleased"): everything since 1.3.0.
4. For the part you touch: [ENGINE.md](../ENGINE.md) (reference), [MAP_GUIDE.md](MAP_GUIDE.md) and
   [WORLD_STANDARD.md](WORLD_STANDARD.md) (maps), [CHECKS.md](CHECKS.md) (what each check proves),
   [MOBILE.md](MOBILE.md) (phones, and the browser against an app), [bench/README.md](../bench/README.md) (speed).

## What exists

- **The engine**, `src/`: rendering, physics, audio, input, world building, on three.js and WebGL2. Installed from a file on
  the project's site, not from npm.
- **Three starters** (`web`, `drive`, `walk`) and **a command line for agents** (`web-engine new / test / play / poster / docs`).
- **Four driving games** on real map data: Atlanta 254 km², Chicago 81, Miami 90 (59 of it land), New York 42.
  Pages `samples/{atlanta-drive,chicago-drive,miami-drive,nyc-night}`, shared kit `samples/shared/`.
- **The site**, https://brandeispatrick.github.io/web-engine/, served from the `gh-pages` branch. Last deploy
  2026-12-26 14:10 UTC, two minutes after the last push to `main` *(inferred: the same commit)*. Two folders there are
  older builds kept on purpose, `atlanta-full/` (the README links to it) and `four-cities/`; a deploy leaves them alone.

## Run and test

```bash
npm ci                 # Node 20.19 or newer; CI uses 26
npm run dev            # http://localhost:5190/atlanta-drive/ and so on
npm test               # every Node suite, no browser
npm run types:check
npm run build
npm run check          # the three above, then headless Chrome: needs Chrome and a GPU
npm run check:full     # before a release or a deploy: needs a GPU
```

- `npm test` takes about 25 minutes on GitHub's machines since the maps grew. It needs about 6 GB of free memory for one
  city's suite; it runs only as many at once as the machine holds.
- CI (`.github/workflows/ci.yml`) runs `npm test`, the build and the type check on every push to `main` and every pull
  request. It passed on `6512a384`. It has no browser step.
- The allocation budgets in the tests are calibrated on Node 26. On Node 22 some can fail without a fault in the code
  (the reason is at the top of `ci.yml`).
- The browser scripts start the installed Google Chrome (`channel` in `test/browser/playwright.config.mjs`). Where there is only
  another Chromium, launch that one by its path in a script of your own.
- **Without a GPU** (a cloud container) Chrome draws in software: pictures, triangle and draw counts, memory and downloads
  are valid, frame times mean nothing.
- Run for this page on `6512a384` (a cloud container, 4 processors, Node 22, no GPU): the build and the type check pass;
  `npm test` passed 168 of 169 suites in 37 minutes. The one that failed, `car-visual.mjs`, holds a time limit (a car built in
  480 ms, limit 400) and passed when run again (371 ms). `npm run check` and `check:full` were not run: they need a GPU.

## Branches

Checked with `git merge-base --is-ancestor` against `main` at `6512a384`.

**Merged, nothing left on them** (safe to delete, which is the owner's call):

- Bigger maps: `claude/bigger-map-atlanta`, `-chicago`, `-miami`, `-nyc`.
- Detail: `claude/detail-buildings`, `-nature`, `-people`, `-room`, `-street-life`.
- The branch they were gathered on: `claude/charming-johnson-wfgtcl` (the same commit as `main`).
- The pilot: `pilot/freeway`, `pilot/landmark`, `pilot/road`, `pilot/time`, `pilot/truck`, `lab/baked-light`.
- Older: `archive/halloween`, `art/building-looks`, `atlanta/metro`, `feat/building-design`, `feat/micro-detail`.

**Not merged:**

| Branch | Commits | What it holds | State |
|---|---|---|---|
| [`claude/bold-carson-l82pl1`](https://github.com/BrandeisPatrick/web-engine/tree/claude/bold-carson-l82pl1) | 59 | [PR 43](https://github.com/BrandeisPatrick/web-engine/pull/43), open since 6 December: an earlier graphics, people and Atlanta pass | The owner asked to leave it alone, as a reference. `main` has since got its own version of most of it *(inferred from the titles)* |
| [`lab/road-cache`](https://github.com/BrandeisPatrick/web-engine/compare/main...lab/road-cache) | 1 | The road's layers kept in a texture round the camera, opt-in | Measured on an M4: 0.3 to 0.7 ms saved in Atlanta and Chicago on the desktop, no gain on the phone tier, 62 MB of GPU memory, a slightly softer near road. 434 commits behind |
| [`lab/webgpu`](https://github.com/BrandeisPatrick/web-engine/compare/main...lab/webgpu) | 5 | A WebGL and WebGPU comparison of the New York scene, under `lab/` | An experiment, on a newer three.js |
| [`try/compressed-assets`](https://github.com/BrandeisPatrick/web-engine/compare/main...try/compressed-assets) | 1 | KTX2 textures for New York, a smaller car for Miami | A scratch trial. The car's half reached `main` through [PR 33](https://github.com/BrandeisPatrick/web-engine/pull/33) *(inferred from its title)* |
| [`wip/trial-courier`](https://github.com/BrandeisPatrick/web-engine/tree/wip/trial-courier), [`wip/trial-drive`](https://github.com/BrandeisPatrick/web-engine/tree/wip/trial-drive), [`wip/trial-walk`](https://github.com/BrandeisPatrick/web-engine/tree/wip/trial-walk) | 1 each | Small games written to test the docs | Not meant for `main` *(inferred)* |

**Commits worth knowing:** [`6512a384`](https://github.com/BrandeisPatrick/web-engine/commit/6512a384) the newest `main`; [`70ce6bff`](https://github.com/BrandeisPatrick/web-engine/commit/70ce6bff) the players'
graphics levels; [`6a4d523f`](https://github.com/BrandeisPatrick/web-engine/commit/6a4d523f) scenes in web pages and the command line; the bigger maps
[`4fa71011`](https://github.com/BrandeisPatrick/web-engine/commit/4fa71011) Atlanta, [`5ab200c3`](https://github.com/BrandeisPatrick/web-engine/commit/5ab200c3) Chicago, [`27fe5312`](https://github.com/BrandeisPatrick/web-engine/commit/27fe5312) Miami,
[`4f90a5a8`](https://github.com/BrandeisPatrick/web-engine/commit/4f90a5a8) New York; [`f90511e0`](https://github.com/BrandeisPatrick/web-engine/commit/f90511e0) only what shows is drawn.

This page and [MOBILE.md](MOBILE.md) were written on `claude/optimistic-mayer-tbgp85`, which adds only documents to `main`.

## Known problems

- **Speed has never been measured on a real phone.** Every phone number is the phone tier on a computer. The owner played an
  early preview on a phone on 8 December ([story 12](stories/12-played-on-a-phone.md)); no play on a phone since then is
  recorded, and the bigger maps came later.
- **Atlanta is over its desktop memory budget on a real machine**: 619 MB at the bench views and 633 to 639 MB on the
  highway drive, of 600, on an M2 MacBook Air (`bench/LOG.md`, 25 December). Without a GPU it reads 569 to 597.
- **New York starts to play with two long frames**, 233 and 150 ms (same entry). Cause not found *(inferred: no later
  entry names one)*.
- **Some desktop views are over 20 ms on that M2**: up to 24.5 ms in Miami, 23.9 in New York, 21.8 in Chicago, 21.0 in
  Atlanta. As played they still held 30 frames a second. The M2 is slower than the M4 the budgets are written for.
- **The reference numbers are old.** `bench/baseline/apple-m4.json` is from 15 December. The last speed score on record is from
  22 December (`metric/attempts.jsonl`, 58), and `npm run perf` already exited 1 there because Atlanta had outgrown the
  baseline. The bigger maps and the detail branches came after it: the desktop views have been timed since on the M2
  only, the phone tier not at all *(inferred: no entry)*. Look at the changed pictures, then move the baseline.
- **Making the draw lists costs 3.4 to 3.6 ms a frame** of processor time in Atlanta on a cloud machine, against 1 ms aimed at.
- **New York's phone view of the square** draws 1.36 million triangles of its 1.3 million on every other frame.
- **Shaded streets look flat**: the fill light there is about five times too strong on the ground at noon and more on walls
  ([LIGHT_VOLUME.md](LIGHT_VOLUME.md)). The stored light that should cure it is in `main` behind `atlanta-drive/?light` and has
  not passed its accuracy check.
- **Not built in the maps:** New York's river tunnels, and a number of interchange ramps in Chicago, Miami and New York.
  Each city's `samples/<page>/map-edits.json` says which and why.
- **Never seen or heard by a person as far as the documents say:** the street scenes in motion, every sound, the thumb
  controls. The full list is in [COMMANDS.md](COMMANDS.md#what-nobody-has-verified).

## The first job: a sharper picture on phones, behind a link

Proposed, not started, and **not approved: ask the owner first.** Why and how much: [MOBILE.md](MOBILE.md).

1. **Ask for one measurement.** The owner opens https://brandeispatrick.github.io/web-engine/atlanta-drive/?perfreport=1 on a phone held sideways, waits
   for the box with three times (`downtown`, `merge`, `skyline`), and sends a picture of it and the phone's model. Save it as
   `bench/devices/<device>.json` ([bench/README.md](../bench/README.md), "Real devices"). Well under 33 ms: go on. Near or over
   it: speed comes first, tell the owner.
2. **Branch from `main`.** Add an address flag (for example `?sharp`) that `atlantaQuality` in `samples/atlanta-drive/mobile.js` reads. With it, and
   never after a crash (`retry`), use the settings listed in MOBILE.md in place of `s.engine.maxPixelRatio = 1`. Without
   it nothing may change.
3. **Start low and climb.** `Engine` starts at the cap (`this.pixelRatio = this.maxPR`) and steps down when frames are late. Start a
   phone at 1 and let `_adapt` climb.
4. **Give up effects before sharpness is lost.** `GraphicsControl.easeOff` in `src/core/Graphics.js` returns at once on the mobile tier. Let it
   take contact shadows and tree shadows away there.
5. **Test.** Add the flag's cases to `test/atlanta-mobile.mjs` (it now asserts a pixel ratio of 1 on a phone), then
   `node test/atlanta-mobile.mjs`, `node test/quality.mjs`, `node test/graphics.mjs`, `node test/city-area.mjs` (seconds each), `npm test`,
   and with a GPU `node test/browser/phone-start.mjs atlanta-drive` and `npm run check`. Check that the phone's download did not grow
   (budget 10 MB) and its heap stays under 350 MB.
6. **Show the owner** side-by-side pictures and the link, and get the measurement again with the flag on. On by default, and
   in the other cities (`samples/shared/travel/area.js`), only after the owner says so.

## Waiting on the owner

1. **Go ahead with the first job?** Offered in December, not answered with a yes.
2. **One run on a real phone**: step 1 above.
3. **An app?** The advice given: it would not look better, because it would run the same code in the same web engine; it is worth it for
   the stores, full screen, offline play. No decision yet.
4. **The look of the light.** Correct light is darker than the bright look the owner chose earlier. Show both, side by side.
5. **Which building look each city gets** (`?buildings=stylized`, `clean` or `illustrated`). Asked in December; no answer
   is recorded.
6. **Tag and release 1.5.0?** `package.json` says 1.5.0 and the package is on the site, but the last git tag and GitHub
   release is 1.3.0, and the changelog still calls the work "Unreleased".
7. **PR 43 and the merged branches**: close and delete, or keep.

## Where it could go next

In the order the writer of this page would take them *(a recommendation, not the owner's plan)*:

1. The first job above, with a real phone measured first.
2. Both tiers timed on an M4 with the bigger maps, and the baseline moved.
3. Atlanta's memory back under 600 MB, and New York's two long frames at the start.
4. Return visits that skip most of the download, then the same game as an app (MOBILE.md, steps 3 and 4).
5. Finish the stored light: run its accuracy check, then show the owner both looks.
6. The missing ramps, one city at a time, with `npm run map:check`.

## Decided by the owner

Carried over from the earlier handoff and the stories, which recorded them:

- Phones and PCs from one link. A steady 30 frames a second is the target. No AI upscaling, no hardware ray tracing.
- Phones are played sideways; the cities have one camera and no camera button.
- Show results as side-by-side pictures and choose the engineering yourself. Bring the owner looks, not tuning questions.
- The real map is a reference, not a copy to follow at any cost. Google Maps may be looked at; nothing is copied from it.
- No real brand names, logos or trade dress. Public text says "the owner": no name, e-mail or pronouns.
- Lean code: the smallest change, delete what it replaces, keep useful checks in `tools/checks/` with a line in CHECKS.md.
- PR 43 is left alone, as a reference.
- `bench/budgets.json` changes only by the owner's decision. Never push unfinished work to `main`.
- The earlier page also said "no attribution lines in commits". Commits since 23 December carry them, so ask if it matters
  *(inferred: the rule may have lapsed)*.

**Without the owner's word, do not:** start features, merge to `main`, deploy (`npm run deploy` changes the public site), publish a
release, delete a branch, close PR 43, or change a budget.
