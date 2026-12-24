# Street life and construction: hand-over

What the branch `claude/detail-street-life` adds, what it costs and what is left. The pictures beside this file were taken in
headless Chrome without a GPU.

**New.** Every city has something going on, one site every 125 to 160 m of street, picked from its own map: building sites
with a rising steel frame, a tower crane that slews and lifts and an excavator that digs; lane closures with cones, drums and
an arrow board; vans double parked, scaffolding, food trucks, markets, a stage, a film shoot, a race and a parade on shut
streets, steam stacks, an open hydrant, broken-down cars, flags, pigeons that fly up. A fire engine and an ambulance pass
with their sirens on and the traffic pulls over; a refuse lorry makes its round; a news helicopter, an airship over three
cities, fireworks over the water at night in Chicago and Miami. `?nolife` leaves it all out, `?life=<seed>` picks other places.

- Models: 86 pieces, Blender from code (`tools/blender/works/`).
- Where: `src/world/StreetLifePlan.js`. What: `StreetLifeScenes.js`. Running it: `StreetLife.js`, drawn by `WorksKit.js`.
- Each city's mix: `samples/<city>/life.js`. The city kit's side: `samples/shared/street-life.js`.
- Look at one scene alone: `/dev/works.html?scene=building`.

| Sites planned | Chicago | New York | Atlanta | Miami |
|---|---|---|---|---|
| all | 258 | 152 | 571 | 2,042 |
| building sites | 14 | 9 | 46 | 144 |
| lanes closed (works, double-parked vans) | 27 | 21 | 49 | 126 |
| streets shut (race, parade) | 3 | 1 | 7 | 12 |

| Cost: a bench view with and without street life | Draws | Triangles |
|---|---|---|
| New York: avenue, square, sidewalk | +4, +6, +4 | +12,000, +12,000, +2,000 |
| Atlanta: downtown, merge, skyline | +3, +5, +4 | +3,200, +1,400, +5,400 |
| Chicago: el, bridge, lake (with the people of the scenes) | +5, +3, +4 | +14,300, +1,500, +2,300 |
| Chicago on the phone tier: el, bridge, lake | +3, +1, +1 | +5,400, +300, +300 |

- Beside a building site the scenes near the camera hold 50,000 to 90,000 triangles, before shadow passes.
- Download: 1.44 MB on the desktop, 0.16 MB on phones.
- Planning takes 45 to 660 ms at load (Miami the longest). A step of the traffic was about 0.2 ms slower in Node.

**Tests.** `test/street-life.mjs`: on the four baked maps no site stands on an open lane, every closed lane has an open one
beside it, every scene builds, runs and comes down. `test/street-life-traffic.mjs`: merging, shut streets, the siren, the refuse
lorry, and that the traffic without these options steps as before.

**People.** `game.life.people()` lists a place for each person of the scenes; `samples/shared/life-people.js` draws them with the
people kit once `claude/detail-people` is merged (`with-people-lane-closure.jpg` is from a trial merge: only `CHANGELOG.md`
conflicted). Without that branch the scenes stand empty.

**Not measured.** Any frame time, the extra heap, and Miami's bench views. Nobody has watched the scenes move in a
live window or listened to the ten new sounds; the motion was checked in stills and by the tests.

**Known and left**
- A building site takes the place of a plain, unnamed block of the map.
- Work lights and stage lights glow but light nothing round them.
- Signs before a closure are left out where a pole or a tree stands in the way.
- The trench is drawn on the road, not cut into it.
- A plan is made on the map as it is loaded: a phone that loads part of a city picks its own places there.

**Merging.** Small edits to shared files: `src/world/MapWorld.js` (option `life`), `Props.js` (no parked car on a site), `LooseProps.js`
(option `draw`), `TrafficSim.js` (`closures`, `closed`, `roles`, off unless set), `samples/shared/city-game.js` (eight lines), one
import and one `life` line in each city's `main.js`.
