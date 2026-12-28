# Light show and 12 themed drives: the plan (28 December 2026)

**On hold: not built, not to be started without the owner's yes.** The owner chose on 28 December 2026 to hand this
over instead of building it now. The full plan for whoever picks it up is [issue #49](https://github.com/BrandeisPatrick/web-engine/issues/49).

A rebuild from a description: the first version (commit 98e4297) never reached GitHub. Its numbers (22,728 plans, 36 of 36
routes, 168 of 170 tests) are not carried over; everything is measured again. To be built apart from the four public games until approved.

**Light show.** 27 arches over 590 m on Stone Mountain Park Loop, Atlanta: the longer of the loop's two ways in the map,
from 280 m to 870 m along it (bake frame about 11501,-2990 to 11839,-2560), 22.7 m apart. An entrance, five scenes of
five (candy, ice, peach, forest, aurora), a finale. Why there: woods on both sides, no bridge, no junction, few buildings;
the phone tier draws 49 to 120 calls there of its 300. `samples/dev/lightshow-sketch.js` drew the plan's sketches (throwaway).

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
