# Light show and 12 themed drives: the plan (28 December 2026)

**Atlanta preview ready for review.** The owner approved the isolated show and a review video. The 12 drives,
route planner and launch pages in [issue #49](https://github.com/BrandeisPatrick/web-engine/issues/49) are still on
hold pending review. The preview uses the development server only. No merge, deployment or budget change is approved.

## Try the show

Run `npm ci` and `npm run dev` from the repository root. Open
[Atlanta light show](http://localhost:5190/atlanta-drive/?lightshow&quality=mobile&phone&car=pickup-crew)
and press Play with sound enabled. Follow the park road at about 35 km/h. The gold star is 37 m ahead. Allow about
one minute between the two stars. Reload the page to start again. For the normal Atlanta game, omit `lightshow`.
The production build strips the preview import.

- [The preview](../../samples/atlanta-drive/lightshow/index.js) uses the existing Stone Mountain phone area, night lighting,
  wet pavement, car selector and controls. The glass chimes use the game's effects bus.
- [Placement](../../samples/atlanta-drive/lightshow/route.js) measures the longer way before the map shifts to local coordinates.
  Crossing either way rings once. Moving more than four metres off the arch plane re-arms the chime.
- [Lighting](../../samples/atlanta-drive/lightshow/lights.js) draws instanced bulbs and halos together and all road pools and
  streaks together. Setting the road to dry removes the streaks. The preview downloads no new art or sound files.

## Verify the show

```sh
node test/atlanta-lightshow.mjs
node docs/drives/check-lightshow.mjs
node docs/drives/check-lightshow.mjs --small
```

The browser checks use Playwright Chromium (`CHROME` can point to an installed executable). They tap Play and steer
the pickup with traffic enabled. Both check for collisions, 27 chimes in order and arrival past the finale. The second
uses a touch browser with an iPhone user agent to exercise the smaller area. They advance the engine at 30 frames per second (120 physics steps per second),
rendering one frame every two seconds by default. Add `--all-frames` to render each step. Draw counts, triangles,
asset downloads and JavaScript heap use the existing mobile limits in [budgets.json](../../bench/budgets.json).
A stepped recording or software renderer cannot verify sustained frame rate on a physical phone.

### Preview measurements

Chromium 156 with Mesa software rendering at 1280 × 720, mobile settings, on 28 December 2026. Both passes used
the normal pickup, traffic and touch start. Each reached 890 m in 2,038 frames with 27 chimes and zero recorded
impact. The two draw columns are maxima across 34 sampled frames. Heap was read after the drive. Asset sizes
exclude scripts, as in the engine benchmark.

| Phone area radius | Draw calls | Triangles | Heap (MiB) | Assets (MiB) |
|---|---:|---:|---:|---:|
| 2,100 m | 81 | 551,004 | 177.4 | 9.43 |
| 4,200 m | 74 | 550,694 | 203.3 | 9.48 |

## Original proposal

A rebuild from a description: the first version (commit 98e4297) never reached GitHub. Its numbers (22,728 plans, 36 of 36
routes, 168 of 170 tests) are not carried over; everything is measured again. To be built apart from the four public games until approved.

**Light show.** 27 arches over 590 m on Stone Mountain Park Loop, Atlanta: the longer of the loop's two ways in the map,
from 280 m to 870 m along it (bake frame about 11501,-2990 to 11839,-2560), 22.7 m apart. An entrance, five scenes of
five (candy, ice, peach, forest, aurora), a finale. Why there: woods on both sides, no bridge, no junction, few buildings;
the phone tier draws 49 to 120 calls there of its 300. The original arch pictures in the issue are sketches.

**Drives** (routes in `routes.json`, checked legal with `route-study.mjs`; lengths as found, to be trimmed):

| Id | Name | Hour | Length | Added |
|---|---|---|---|---|
| atl-skyline | Skyline Run | sunset | 5.2 km, freeway | windows light up |
| atl-mountain | Balloon Morning | sunrise | 3.3 km, the loop | hot-air balloons |
| atl-peachtree | Peachtree After Dark | dusk | 3.9 km | trees wrapped in lights |
| nyc-broadway | Broadway Lights | night | 2.0 km | chasing bulbs over the avenue |
| nyc-bridges | Two Bridges | dusk | 4.8 km | rippling cable lights |
| nyc-hudson | Down the Hudson | sunset | 3 km of 6.5 | lit boats alongside |
| mia-ocean | Ocean Drive Neon | dusk | 2.1 km of 4.2 (Ocean Drive only) | neon along the hotel fronts |
| mia-causeway | Causeway Sunset | late sun | 4.8 km | a cruise ship |
| mia-islands | Island Hop | morning | 4.1 km | a sailing race |
| chi-lake | Sunrise on the Lake | sunrise | 4 km of 5.8 | kites and sails |
| chi-el | Under the L | dusk | 3.1 km (Lake Street, Wabash, Van Buren) | trains overhead |
| chi-lantern | Lantern Street | evening | 0.8 km | red lanterns |

**Engineering notes.** A phone builds only a box round the car (`samples/shared/travel/area.js`) and reloads outside it: a
drive must fit in one box laid round its route, so nothing loads half-way. Miami's phone tier already draws 298 of 300
calls at a bench view: what a drive adds there must join draws that exist. `el.js` has no moving train yet.

**Files here.** `pictures/` (the arches are sketches, the roads are the phone game as it is), `routes.json`,
`route-study.mjs`, [BASELINE.md](BASELINE.md) and `baseline.mjs` (the four games before any work, and how that was measured).
