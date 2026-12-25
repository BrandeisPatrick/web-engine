# The layers and the check that keeps them apart

The repository is run as software in layers: the engine is the core, the map toolchain stands beside it, and the
games are built on top. Each layer may import only what its row below allows. `node test/layers.mjs` reads every
import in the repository and checks it against this table (the architecture plan's section 1). It starts as a
ratchet: the violations that existed on 2026-12-09 are listed in `test/fixtures/layer-baseline.json`, only a new one
fails, and the list may only shrink.

## The table

| Layer | Folders | May import | Rule in the output |
|---|---|---|---|
| L1 engine core | `src/{core,physics,render,anim,input,camera,audio,ui,stage}` | its own folder and the layers below it: core < physics < render < anim, input, camera, audio, ui < stage (siblings do not import each other) | `L1` |
| Page embed | `src/web/` | nothing: a page loads it before it decides whether to load any 3D | `web` |
| L2a map data | `src/map/` (does not exist yet) | nothing: no three, no DOM, no other folder | `L2a` |
| L2b world framework | `src/world/` | L1 and L2a | `L2b` |
| Package entry | `src/index.js` | anything in `src/` | `entry` |
| L3 city kit | `samples/shared/` (later `samples/city-kit/`), shared files in `samples/public/` | the engine through its entries and itself | `L3`, `deep` |
| L4 content | `samples/<city>-*/` and `samples/public/<city>/` | the engine entries, the kit and its own two folders; never another city | `L4`, `deep`, `cross-city` |
| Demos | the front page (`samples/home/`), the starters, `samples/dev/`, `samples/sound-check/`, `samples/assets/` | the engine entries and their own folder; `dev/` and `assets/` also the kit; one listed exception: the front page's cards, `samples/home/main.js` -> `samples/shared/cities.js` | `demo`, `deep` |
| Toolchain | `tools/` except `tools/team/` | `src/map`, `src/world` and `tools/`; one listed exception: `tools/checks/lib.mjs` -> `test/browser/playwright.config.mjs` | `toolchain`, `look-file` |
| Dev tooling | `test/`, `bench/`, `metric/`, `tools/team/` | anything but a city's look file | `look-file` |

The engine entries are `src/index.js` and `src/<layer>/index.js`, the files `@vibe/engine` and `@vibe/engine/<layer>`
resolve to. Game code that reaches past them (`../../src/world/RoadNetwork.js`) breaks `deep`; tools and tests may
import any file of the folders they are allowed.

Besides the imports, the check counts and lists city facts outside the city folders:

- `cross-city`: a city's folder imports another city's.
- `look-file`: `tools/` or dev tooling imports a city's look file (`dress.js`, `look.js`), today for `prepareAtlanta`,
  `ATL_ROADS` and `CHI_ROADS`. City facts are to come from the city's manifest through `tools/map/cities.mjs`.
- `city-name`: a city named in the engine's code (`src/`: identifiers, object keys and strings; comments, and comments
  inside shader strings, do not count). The count per file and city may only fall; phase 3 takes it to zero.
- `city-table`: a per-city table outside `src/` and the city folders: a named object keyed by city, an array or Set
  listing cities, or an array of records whose `id`, `city` or `page` is a city. This list is phase 2's delete list:
  each one is to be read from the manifests instead. A new one fails.
- Once `samples/city-kit/index.js` exists, a city imports the kit only through it (`L4`). Until then any kit file is
  allowed, so the rename and the switch to the index land together.

A file's layer comes from its folder alone. The cities come from the file system: a city is a folder
`samples/public/<id>/` with `map/city.json`, its page a folder `samples/<id>-*/` (`atlanta-drive`, `nyc-night`), and
its display names (`New York`, which finds `new-york`) are read from the kit's city list or, when they exist, the
manifests.

## Running it and reading the output

`node test/layers.mjs` takes about a third of a second, needs no GPU and no network, and is not yet part of
`npm test` (the merger adds it to `test/all.mjs`).

```
layers: 410 files, 1615 imports checked, 45 dynamic imports with a computed path not checked (264 ms)
violations: 86, baseline 86; by rule:
  city-table    35  a per-city table outside the engine and the city folders: phase 2 replaces it with the manifest
  look-file     20  tools/ and dev tooling never import a city's look file (dress.js, look.js): city facts come from the manifest
  ...
city names in src/: 12 (src/world 11); per-city tables: 35 (--list prints every one)
PASS  self-check: a planted import fails
PASS  self-check: a fixed import shrinks the baseline
PASS  no new layer violation
```

- A new violation fails the run and names the file and line, what it imports (or the city it names, or the table it
  keeps) and the row it breaks:
  ```
  FAIL  1 new layer violation(s):
    test/new-suite.mjs:1  imports samples/atlanta-drive/dress.js
        [look-file] tools/ and dev tooling never import a city's look file (dress.js, look.js): city facts come from the manifest
  ```
  Fix the import; do not add it to the baseline.
- `N baseline entries are fixed`: something on the list is gone. `node test/layers.mjs --update` rewrites the
  baseline to the current set. It refuses (and exits 1) when the current set holds anything the baseline does not, so
  the file can only shrink.
- `--list` prints every violation and per-city table with its `file:line`.
- The two self-check lines run every time: an in-memory file in `src/core/` importing `src/world/` and one in `tools/`
  importing a city's `dress.js` must both count as new, and dropping the cause of a baseline entry must shrink the
  baseline by one. A broken check therefore cannot pass quietly.

The baseline is keyed by rule, file and target (a city name or table name for the last two rules), with `n` when the
same key occurs more than once, so line moves do not touch it.

## Today's numbers (round/four-cities at 72f514e, 2026-12-09)

No `L1`, `L2b`, `L3`, `L4`, `cross-city` or `deep` violation: the engine's layer order holds, no city imports
another, and all game code reaches the engine through its entries. The 86 are:

| Rule | Count | Where |
|---|---|---|
| `city-table` | 35 | listed below |
| `look-file` | 20 | 10 files import Atlanta's and Chicago's `dress.js`: tools `verge-check.mjs`, `checks/buried-roads.mjs`, `checks/traffic-flow.mjs`, `checks/world-load.mjs`; tests `deck-barriers`, `rail-crossings`, `road-overlaps`, `road-smoothness`, `roadside`, `world-bridges` |
| `city-name` | 12 | `src/world/StreetKit.js` 6 (its `LOOKS` keys, `'new-york'`, `'atlanta'`), `RoadMarkings.js` 2 (`MARKING_STYLES` keys), `Ground.js` 2 (`WALK_STYLES` keys), `Props.js` 1 (`city === 'atlanta'`), and `src/render/TextureSets.js` 1 (an example path in an error message) |
| `demo` | 12 | `samples/dev/landmarks.js`, `long-map.js`, `wall-kit.js` import city look and HUD files; `samples/dev/long-map.js`, `map-outline.js`, `road-merges.js` import fixtures from `test/fixtures/`; `samples/assets/runtime.js` globs the modules of `nyc-night/` and `miami-drive/`; `samples/dev/asset-thumbs.js` imports `samples/assets/runtime.js` |
| `toolchain` | 7 | `tools/city-cards.mjs` reads `samples/shared/cities.js` (2) and, with `tools/render-asset-thumbs.mjs`, `tools/checks/long-map.mjs` and `tools/checks/pictures.mjs`, imports `test/browser/playwright.config.mjs` (4; only `tools/checks/lib.mjs` is the listed exception); `tools/checks/world-load.mjs` imports `test/fixtures/long-map.mjs` |

City names in `src/`: 12, of them 11 in `src/world/`.

The per-city tables (35), phase 2's delete list:

| File | Table |
|---|---|
| `samples/shared/cities.js:11` | `CITIES` |
| `samples/shared/city-game.js:117` | `FREEWAY_CARS` |
| `samples/shared/city-game.js:132` | `STREET_KIT` |
| `samples/shared/fleet.js:75` | `CITY_FLEETS` |
| `samples/dev/landmarks.js:24` | `CITIES` |
| `tools/asset-registry.mjs:21` | `DEMOS` |
| `tools/catalog-assets.mjs:203` | `AREA_DEMO` |
| `tools/catalog-assets.mjs:246` | `demo` |
| `tools/checks/lib.mjs:22` | `CITY_PAGE` |
| `tools/checks/map-vs-osm.mjs:24` | `LEFT_OUT_ON_PURPOSE` |
| `tools/checks/traffic-flow.mjs:30` | `CITY` |
| `tools/checks/world-load.mjs:38` | `CITIES` |
| `test/buried-roads.mjs:10` | `KNOWN` |
| `test/deck-barriers.mjs:30` | `ROADS` |
| `test/deck-barriers.mjs:31` | `PREP` |
| `test/deck-barriers.mjs:35` | `SPOTS` |
| `test/rail-crossings.mjs:30` | `CITIES` |
| `test/road-overlaps.mjs:14` | `CITIES` |
| `test/road-smoothness.mjs:13` | `CITIES` |
| `test/road-smoothness.mjs:34` | `KNOWN` |
| `test/roadside.mjs:37` | `MIN` |
| `test/street-kit.mjs:76` | `OWN` |
| `test/world-bridges.mjs:47` | `CITIES` |
| `test/world-bridges.mjs:48` | `RULE_CITIES` |
| `test/browser/bench.mjs:28` | `PAGE_PATH` |
| `test/browser/city-picker.mjs:12` | `CITY_DIRS` |
| `test/browser/city-picker.mjs:52` | `other` |
| `test/browser/flicker-move.mjs:18` | `POSE` |
| `test/browser/phone-start.mjs:37` | `PAGES` |
| `test/browser/playwright.config.mjs:358` | `PAGE_LOOK` |
| `test/browser/smoke.mjs:22` | `PAGE_QUERY` |
| `test/browser/smoke.mjs:31` | `PAGE_PATH` |
| `test/browser/smoke.mjs:37` | `PAGE_POSES` |
| `bench/release-sweep.js:21` | `plans` |

Not on the list because they are not named tables, but city facts all the same: the inline roadside list in
`tools/checks/map-check.mjs` (`GATES`, `strict: (c) => ['atlanta', 'chicago', 'miami'].includes(c)`), the
`city === 'atlanta'` branches beside the `dress.js` imports in `tools/verge-check.mjs` and
`tools/checks/buried-roads.mjs`, and page defaults such as `VIEWS['atlanta-drive']` in `tools/checks/long-map.mjs`.

## What the scanner does not see

It is a small lexer (comments, strings, template literals and regex literals told apart) and a few regexes, not a
JavaScript parser, and has no dependency.

- An import whose path is computed (a variable, a template with `${}`, a `--prepare module:export` option) is counted
  (45 today) and not checked: `tools/checks/traffic-flow.mjs`'s `import(src + '/world/index.js')`,
  `samples/dev/road-merges.js`'s `${base}` imports, `test/dyn-serialize.mjs`'s `src(...)`.
- A regex literal right after `)` is read as a division; a quote or backtick in it could then hide the code after it.
  None does today: on every file but one the static imports it finds match a line-by-line count, and that one
  (`tools/asset-registry.mjs`) holds code snippets inside template strings, which it rightly skips.
- Files are placed by folder, not by what they export or do.
- `.html` files are not read (the inline module of `samples/index.html` imports `samples/shared/cities.js`).
- JSDoc type imports (`{import('./x.js').T}`) are comments and do not count.
- `new URL('x', import.meta.url)` counts as an import only when `x` ends in `.js` or `.mjs` (a worker, or a module read
  as text); data files read that way (`city.json`, `.glb`) are not imports.
- A per-city table is found only when it is assigned to a name; an object keyed by a city id written as an
  identifier is found for the ids (`atlanta:`), a display name only as a string (`'new-york':`).
