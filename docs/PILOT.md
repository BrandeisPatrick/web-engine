# Archived pilot scope

**Complete.** The game now starts at `/atlanta-drive/` and opens the entire
[Metro Atlanta map](ATLANTA_METRO.md). The earlier switches below describe the
December 16 build only.

One small part of Atlanta is finished first, to the standard the whole game should reach, before anything is spread
over a city. The owner asked for it on 16 December 2026 ("lets work one small region of the map, for pilot testing"),
after weeks in which every city got a little better everywhere and no place looked finished. What works here becomes a
rule and goes to the rest of Atlanta, then to the other cities; what does not work is fixed or dropped here, where it
is cheap.

**Detailed preview, 16 December 2026.** Start on Peachtree Street with
`/atlanta-drive/?pilot` or on the Connector with `/atlanta-drive/?pilot=highway` from the local server.
Both starts run the clock by default. Pick an hour on the start or pause card. Add `&clock=0` for a fixed hour,
`&t=noon` or `&t=night` to override a saved hour, and `&quality=mobile` to try the phone graphics on a PC.
The optional `&light` study loads extra data. See [the lighting comparison](stories/15-street-light.md) and
the earlier handoff (`git show 6512a384:docs/HANDOFF.md`). The owner reviews the pilot before any wider rollout.

**The bar.** The region looks as good as a good phone game and runs at a steady 30 frames a second on both tiers, a
phone and a PC from the same link. Techniques a phone cannot run (hardware ray tracing, AI upscaling) are out. The
budgets are in `bench/budgets.json`. The initial mobile asset download remains under 10 MiB.

## Where

Peachtree Street Northeast from Andrew Young International Boulevard south to Auburn Avenue at the park, and back north
on Peachtree Center Avenue: the box x 130 to 450, z 60 to 560 in the bake frame (x east, z south), about 0.16 km2.
The loop is 1.2 km and legal to drive: south on Peachtree Street, east on Auburn Avenue, north on Peachtree Center
Avenue (one way), west on Andrew Young International Boulevard (one way). In it: the twin-shafted tower (`tower-twin`)
at the start, the round glass hotel (`tower-cylinder`) across the street, the researched buildings of Peachtree Street
(`map/designs.json`), shop fronts, street trees and the park at the south end.

**The freeway part** (the owner, the same afternoon: "I want to include a section of highway"). The Downtown Connector
from the Andrew Young International Boulevard bridge south to Edgewood Avenue, 700 m of both carriageways 650 m east
of Peachtree Street: the box x 880 to 1200, z -40 to 760. Southbound it runs under two street bridges (Andrew Young
International Boulevard, Ellis Street), over John Wesley Dobbs Avenue on a short deck, then over Auburn and Edgewood
Avenues on a 160 m viaduct; with it the exit ramp down to John Wesley Dobbs Avenue, the northbound exit to Fort Street
and the on-ramp from it, and the streets under the decks. Two streets join the two parts, both two-way: John Wesley
Dobbs Avenue (from Peachtree Street at the curve to the ramps) and Auburn Avenue (from the park, under the viaduct).
They are the way between the parts, not part of the bar.

## The switch

`atlanta-drive/?pilot` starts the car in the region (Peachtree Street at Andrew Young International Boulevard,
southbound; `?pilot=highway`: on the Connector, southbound, before the first bridge) and turns the pilot's features on. The detailed surface, viaducts, guide signs and verge planting require `?pilot`. The time menu and shared bridge and guardrail fixes apply across cities. A feature is an option of its own module
(`roads: { relief: true }`), set for the pilot in one place, `samples/atlanta-drive/dress.js`; nothing in `src/` reads
the query. A model that replaces an older one (a car, a landmark) is not behind the switch: there is one copy of it.

## Street models and pickup

The pilot starts with the Torval pickup beside the Rondelle. Drive south past the Whitlock entrance and
the bookshop to Woodruff Park. Turn east along Auburn Avenue for the fountain and the Route 12 stop.
The return along Peachtree Center Avenue passes the parking decks. Look for the Lyric marquee on
Andrew Young International Boulevard. On the Connector, look at the road signs on the first bridge,
then drive along Auburn Avenue beneath the viaduct to see the lights and pipe runs from below.

- The pickup has a cross-bed toolbox, a camera and inset trim on the tailgate, a step bumper, lamp
  surrounds, a rolled exhaust and new wheels. Desktop loads the player model. The three smaller files
  cover the mobile player and traffic. Their source is in `tools/blender/cars/`.
- `samples/atlanta-drive/details/` places models from `samples/shared/street/`. Look for eight shop
  and entrance fronts including the cinema, two landmark lobbies, three open parking decks,
  park and transit furniture and highway fittings. The game builds
  a single lettering and surface atlas at the active tier. Repeated objects share geometry. Opaque
  surfaces and display glass use separate batches. Extra layers appear close to the car.
- The `/assets/?q=peachtree+pilot` library shows the pickup, the landmarks and 22 reusable pieces.
  Open a card for an orbit view and a code example. Choose **Download GLB** on a new piece to save a
  model in metres with the artwork embedded. Exports keep the geometry and glass, with the light
  level and water highlights fixed. The standalone façades in `samples/shared/street-pieces.js`
  include the supports the city normally supplies. Place several pieces in one kit before calling
  `build()` so they share materials. The game never downloads the library thumbnails.
- Add `&nodetails` to compare the base streets without the new placements. Shared vehicle and landmark
  models still load. Add `&notreecull` to compare the same trees with and without camera culling.
  The optional light maps were traced again with the models in place. Surfaces facing down still have
  the largest errors. The regular drive continues to use the standard lighting.

## The work

| Part | What "finished" means here | Branch |
|---|---|---|
| Light | Bounced light worked out ahead and stored small, for any hour: first a reference picture of the region with traced light beside the game's own, to know how much light explains | `lab/baked-light` |
| Road | Depth: covers and grates with rims, patches with a lip, worn kerbs, a gutter with what collects in it. Built: `roads: { relief: true }`, `ground: { worn: true, litter: true }` (WORLD_STANDARD 10; `&norelief`, `&noworn`, `&nolitter` leave a part out for an A/B; close pictures of the pieces: `tools/checks/piece-shots.mjs`). On the freeway part (WORLD_STANDARD 10.1): slabs with joints that read from the driver's seat, cracked, patched and oil-stained, a shoulder that is its own surface, raised markers, a deck's expansion joints, shoulder grates, what is swept to the edges and gores; and on the pilot concrete freeway a ramp that is one road, lane lines on a black band, no tiles of another shade | `pilot/road` |
| Car | The crew-cab pickup the player drives, to the finish of Miami's hero car, with a level a phone can draw: its detail is modelled (tailgate, lamps, bumpers, grille, hitch) and its surfaces come from the vehicle atlas; the desktop draws a level of its own for the driven car (`player.glb`), a phone the hero level, from files no larger than before. Not behind the switch: there is one copy of the car | `pilot/truck` |
| Day and night | A time setting on the start and pause cards in every city, and a clock that can run: with `?pilot` the clock runs by default (`atlantaClock` in `samples/atlanta-drive/dress.js`; a day in about 24 minutes) | `pilot/time` |
| Freeway | What stands beside and over the freeway part: every deck edge with its barrier, bridges and the viaduct that read as built things from above and below, guide signs where a driver expects them, planted embankments. Its surface belongs to Road, its light to Light | `pilot/freeway` |
| Landmark | The twin tower from the street: its entrance, its first storeys, its crown. Built: a fourth level (`detail`) for the desktop and a rebuilt near level for the phone in `tools/blender/landmarks/atlanta.py` (its sources are in the notes there), lit at night; views in `tools/checks/data/atlanta-pilot-landmark-shots.json` | `pilot/landmark` |

## The fixed views

Every change is judged from the same places, before and after, on both tiers, at the city's own hour, noon and night:

```bash
# from the chase camera: start, shops, curve, park, avenue, cross; on the freeway part: fw-south-in, fw-south-open,
# fw-south-deck, fw-north-deck, fw-north-open, fw-exit, fw-under (Auburn Avenue under the viaduct)
node tools/checks/street-shots.mjs atlanta-drive tools/checks/data/atlanta-pilot-cars.json <out>/car --query="&pilot&clock=0"
# on foot: tower-foot, tower-top, hotel-foot, walk, park-corner
node tools/checks/shots.mjs atlanta-drive tools/checks/data/atlanta-pilot-shots.json <out>/cam --query="&pilot&clock=0"
# close views including the cinema, shop windows, transit, fountain and the signs inside the cutting
node tools/checks/shots.mjs atlanta-drive tools/checks/data/atlanta-pilot-detail-shots.json <out>/detail --query="&pilot&clock=0"
# add --quality=mobile for the phone tier, &t=noon or &t=night in the query for the hour, --close for the surfaces
```

`tools/checks/pictures.mjs sheet` puts a before and an after side by side.

## Checking the integrated preview

Use `npm ci`, then `npm run check`. Two checks cover the road geometry with the switch enabled.
The first uses the same limits and existing exceptions as the regular route, including the separate
limits in the cutting. The second checks the two spans, the two Fort Street panels and pier placement.
It also measures the change of slope along both wheel tracks under Ellis. On the southbound route
the pickup used to bottom its suspension for eleven physics steps. The rounded approach brings
the grade change to 2.43% in this check and the count of bottomed steps to zero.
The route checks steer the pickup around the block at 25 mph, then along both carriageways and
under the viaduct at up to 22 m/s with traffic off. The last command drives each start for eight
seconds with traffic on both tiers using the production build.

```sh
node --import ./test/helpers/dom-shim.mjs test/atlanta-details.mjs
node --import ./test/helpers/dom-shim.mjs test/road-smoothness.mjs --city=atlanta --pilot
node --import ./test/helpers/dom-shim.mjs tools/checks/pilot-freeway-plan.mjs
routes=tools/checks/data/atlanta-pilot-routes.json
for tier in desktop mobile; do
  view="&pilot&fps=30&clock=0&t=city"
  if [ "$tier" = mobile ]; then view="&pilot=highway&fps=30&clock=0&t=night"; fi
  tools/team/gpu-share.sh node tools/checks/drive.mjs atlanta-drive "$routes" --quality="$tier" --query="$view" --only=peachtree-loop --speed=11.2
  tools/team/gpu-share.sh node tools/checks/drive.mjs atlanta-drive "$routes" --quality="$tier" --query="$view" --only=connector-south,connector-north,auburn-east
done
tools/team/gpu-run.sh tools/team/quiet.sh node tools/checks/pilot-drive.mjs
```

With the street models, four fresh starts on the development Mac measured 9.903 MiB on the mobile
tier and 27.912 MiB on desktop. The first eight seconds with traffic averaged 30.00 fps on mobile
Peachtree, 29.99 on the mobile Connector and 30.10 at both desktop starts. Those short runs describe
the two starts in Chrome. The mobile tier runs here at 1280 × 720 on the same Mac. The benchmark
limits and accepted baseline are unchanged. Against the older regular Atlanta release, five of
the six reference pictures still exceed the image tolerance. A real phone and owner review are needed
before extending the changes beyond the pilot.

The five differences trace to the shared bridge fix in `70a1ed4c`. The old `RoadNetwork.footZone`
treated the Connector's bridge over Auburn and Edgewood as a ramp landing on a street. Correcting
that crossing changes the deck and the distribution of parked cars, including downtown. In an isolated
browser comparison, using only the old landing rule made all six original views fall inside the
image tolerance. Keep the crossing raised. The gate in `test/world-bridges.mjs` checks it.

On the same Mac, the 13 fixed driving views at the city's hour and at night took at most 4.01 ms
on the mobile tier and 16.92 ms on desktop with the pilot enabled. Each reading is the median of five
24-frame runs with other automated browsers idle. Concurrent browser jobs pushed ten desktop views above
20 ms in a separate run. The mobile tower entrance (`entrance-walk`) took 3.84 ms in low sun and
4.07 ms at night across three fresh loads.

The pickup completed the 1.27 km loop on both tiers at the signed 25 mph, with no impacts,
falls or bottoming out. At the checker's usual 22 m/s (49 mph) it runs wide on the bend and
at the lights on Auburn. Keep the higher speed for the freeway check. Changing the test driver's
target speed leaves the player's controls and the street colliders alone.
