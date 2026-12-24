# Making the four cities much bigger: the shared plan

One cloud session per city works at the same time, and one coordinating session owns everything shared and merges. This
page is every session's brief; the target of each city is in the table. Read [MAP_GUIDE.md](../MAP_GUIDE.md) first (the
pipeline, the gates, "Faults already paid for", "Working in parallel on one map"), then [scale.md](scale.md).

## Targets

Areas are of land a player can drive on, in full detail unless it says corridor. "At least" is the floor: go as far past
it as the budgets allow, and say in the report what stopped you.

| City | Today | At least | What a driver expects to reach |
|---|---|---|---|
| New York (`nyc`, `nyc-night`) | 1.5 x 1.5 km, 2.3 km2 | 25 km2 | Manhattan from the Battery to 110th Street: Financial District, Chinatown, SoHo, the Villages, Chelsea, Midtown, both Upper sides round Central Park; FDR Drive and the West Side Highway; the East River bridges and their Brooklyn and Queens landings as corridors |
| Miami (`miami`, `miami-drive`) | 2.6 x 2.6 km, 6.8 km2 | 45 km2 | South Beach up to Mid Beach; the MacArthur, Venetian and Julia Tuttle causeways and their islands; Downtown, Brickell, Wynwood, the Design District, Little Havana, Overtown; I-95, I-395 and the Dolphin Expressway toward the airport |
| Chicago (`chicago`, `chicago-drive`) | 2.3 x 2.9 km, 6.6 km2 | 45 km2 | The Loop out to Lincoln Park and Wrigleyville, Old Town, Wicker Park, the West Loop, Pilsen, Chinatown, the South Loop and Bronzeville; DuSable Lake Shore Drive the whole way; the Kennedy, Dan Ryan and Eisenhower expressways |
| Atlanta (`atlanta`, `atlanta-drive`) | a 5.4 x 5.9 km core with corridors to I-285, 131 km2 outline | 200 km2 outline | The gaps between the corridors filled with their real streets, houses and shops (Decatur, East Atlanta, West End, Buckhead, Druid Hills, Westside), then outward: the airport, Sandy Springs, Smyrna, along I-75, I-85 and I-20 |

## Map data

The Overpass servers are out of reach from the cloud; these files are not (generic User-Agent, nothing about the user or
the project in a request):

- `https://download.bbbike.org/osm/bbbike/<Chicago|NewYork|Miami>/<same>.osm.pbf`
- `https://download.openstreetmap.fr/extracts/north-america/us-south/georgia-latest.osm.pbf` (393 MB; Atlanta)
- heights: the AWS elevation tiles `tools/city-terrain.mjs` reads

MAP_GUIDE.md step 2 has the three commands (`tools/osm-extract.py`, then `OSM_EXTRACT=<file>` before any map tool).
Trial bakes on 2026-12-24 took 20 to 80 s: 88 km2 round Miami is 15,800 buildings and 5.0 MB (1.5 MB gzipped); 94 km2
round Manhattan 82,800 and 19 MB (5.3); 112 km2 round Chicago 98,300 and 20 MB (5.3).

**Grow the map in place:** write `samples/<city>/area.json` (parts and `starts`) and run `bake-map.mjs --area ... --add
<city.json>`. The map's centre, roads, buildings and edits stay as they are, so landmarks, dressing and bench poses keep
their places; the coast is baked again over the larger outer square. Add part by part, not all at once: each part goes
through the gates before the next. Commit each step that passes, and push often.

## Who owns what

- **A city session** changes only its own city: `samples/<page>/`, `samples/public/<city>/`, its files in
  `tools/checks/data/`, its landmark module in `tools/blender/landmarks/` and its own tests.
- **The coordinator** owns `src/`, `samples/shared/`, the shared `tools/`, `vite.config.js`, `CHANGELOG.md`, `ENGINE.md`,
  `AGENTS.md`, `README.md`, `docs/`, `samples/shared/cities.js` and the generated `catalog.json` / `docs/ASSETS.md`.
- A shared change your city cannot do without: make it small, for every city, off by default if it changes a picture, in
  a commit of its own whose subject starts with `shared:`, with a test, and tell the coordinator. No workaround copies
  of shared code in a city's folder.
- `bench/budgets.json` is never edited, and no test is skipped or loosened to pass.

## The phone, starts and routes (shared, done)

A phone cannot hold a whole larger city, nor download it: New York and Atlanta are at the 10 MB budget. In the city's
`main.js`:

```js
map: { url: `${BASE}<city>/map/city.json.gz`, prepare, area: {} },   // phones: only the regions round the car
travel: { title: 'Greater Miami', names: { Downtown: 'Downtown Miami' } },
```

- `area` (`samples/shared/travel/area.js`): an Android phone downloads and builds 4.2 km each way round the car, an iPhone
  2.1 km, less where the streets are dense; `{ reach, crowd, small: { reach, crowd } }` changes the sizes. A drive out of it,
  or a jump on the map, loads the next area. The dev server and the build cut `city.json` into the files
  (`<city>/map/area/`); nothing is committed. It needs the world's `spawn` as `{ at: { x, z, heading } }` (bake frame), and
  every part of the city's own code has to stand a map without the landmarks, roads or beaches it looks for.
- `travel` (`samples/shared/travel/travel.js`): the map's `starts` as destinations on the full map (M), a route on the
  corner map, "Start here", and `?start=<name-with-dashes>`. A place asked for wins over the city's own `start`.
- `?phone` is an Android phone on any computer: use it for the mobile budgets of a grown map (`?quality=mobile` alone
  draws the phone tier over the whole map).
- Trial on 2026-12-24, Miami with a 5.7 x 7 km mainland district: 367 KB of map in place of 743.

Load the compressed map: `map: { url: '<BASE><city>/map/city.json.gz' }` (made from `city.json` by the dev server and the
build; every city has it).

## What a larger map needs besides the map

- **Memory and speed.** Turn on what Atlanta uses for its size: `streaming: { far: true }`, traffic by `density` with
  `far`, paged terrain, `edges`, `verge`. `tools/checks/map-scale.mjs` and `world-load.mjs` say what each structure holds.
- **Start places.** At least 8 spread over the new area, on the start card and the full map (`starts` in area.json).
- **The new streets must not look unfinished.** Trees, street kit, building kit mix, signs, landmarks where a driver
  expects them (Blender, `landmarks.py -- --city <city>`; no real brand names, lettering or logos).
- **The edge.** The map's outline ends where a driver would accept it (water, a freeway); elsewhere designed ends.
- **Credits.** OpenStreetMap stays credited in `CREDITS.md`.

## Done means

1. `npm run map:check -- <city>` passes, no gate worse than before the work; no road or building of the old map moved
   unless the report says which and why.
2. `npm test`, `npm run types:check` and `npm run build` pass.
3. The bench poses and at least six new ones spread over the new area, in headless Chrome: no page error, draw calls,
   triangles, heap (after a forced collection) and download inside `bench/budgets.json`. The cloud has no GPU, so frame
   rate is not measurable there: say so, do not guess it. At most two city pages at once on a cloud machine.
4. A drive from the old middle to each edge along real streets, no fall through the ground, no wall across a road.
5. Pictures looked at, not only taken: the new area from the car at six places and from above, before and after.
6. Pushed to the session's own branch. No pull request, no push to `main` or another session's branch, no deploy.

The last message of a session: the new area in km2 and in x, z bounds, buildings and roads before and after, the start
places, the budget table, what `map:check` says, what was left out and why, every `shared:` commit, and the text for
CHANGELOG.md.
