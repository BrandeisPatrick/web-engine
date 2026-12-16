# The pilot region

One small part of Atlanta is finished first, to the standard the whole game should reach, before anything is spread
over a city. The owner asked for it on 16 December 2026 ("lets work one small region of the map, for pilot testing"),
after weeks in which every city got a little better everywhere and no place looked finished. What works here becomes a
rule and goes to the rest of Atlanta, then to the other cities; what does not work is fixed or dropped here, where it
is cheap.

**Work stopped part-way on 16 December 2026.** What is built, what is not and what to do next: [HANDOFF.md](HANDOFF.md).

**The bar.** The region looks as good as a good phone game and runs at a steady 30 frames a second on both tiers, a
phone and a PC from the same link. Techniques a phone cannot run (hardware ray tracing, AI upscaling) are out. The
budgets are `bench/budgets.json` as they stand: a phone's first download stays inside its 10 MB (Atlanta is at 9.92).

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
southbound; `?pilot=highway`: on the Connector, southbound, before the first bridge) and turns the pilot's features on. **A pilot feature is off without `?pilot` until the owner accepts it:**
the shipped look, the bench pictures and the timings stay as they are. A feature is an option of its own module
(`roads: { relief: true }`), set for the pilot in one place, `samples/atlanta-drive/dress.js`; nothing in `src/` reads
the query. A model that replaces an older one (a car, a landmark) is not behind the switch: there is one copy of it.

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
node tools/checks/street-shots.mjs atlanta-drive tools/checks/data/atlanta-pilot-cars.json <out>/car --query="&pilot"
# on foot: tower-foot, tower-top, hotel-foot, walk, park-corner
node tools/checks/shots.mjs atlanta-drive tools/checks/data/atlanta-pilot-shots.json <out>/cam --query="&pilot"
# add --quality=mobile for the phone tier, &t=noon or &t=night in the query for the hour, --close for the surfaces
```

`tools/checks/pictures.mjs sheet` puts a before and an after side by side.
