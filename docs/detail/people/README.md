# The people: hand-over

What the branch `claude/detail-people` adds, what it costs and what is left. The pictures beside this file were taken in
headless Chrome without a GPU. The city pictures predate the last clothing fixes (whites, cap, vest, spacing).

**New.** Pedestrians built in Blender from code (`tools/blender/people/`): 99 parts, 25 clips, four levels, one skeleton.
`src/world/People.js` puts people together and draws them, `src/world/StreetPeople.js` walks them, and each city's `people`
setting (`samples/shared/city-people.js`) says how they dress and how many are out. They wait at signals and cross on WALK,
sit, talk, wait for the bus, walk dogs, and step clear of the car. A worker for the street works:
`dressPerson(rnd, { worker: true, parts: kit.parts })`.

| Cost (measured at each city's start) | People out / in view | Triangles, view + one shadow pass |
|---|---|---|
| Chicago | 89 / 38 | 33,000 + 15,000 |
| New York | 110 / 35 | 27,000 + 21,000 |
| Atlanta | 61 / 23 | 70,000 + 29,000 |
| Miami (starts on the dune road, none near) | 17 / 0 | 0 |
| Chicago, phone tier | 14 / 6 | 1,600 + 1,100 |

- Draw calls: one for the view and one for each shadow cascade that sees people.
- Download: 2.55 MB on the desktop, 0.34 MB on phones.
- A person is about 16,500 triangles near, a little over the 15,000 asked for; at most eight are drawn near at once.
- `test/people.mjs`: 92 people take about 0.4 ms a frame of script in Node on the build machine.

**Not measured.** Frame time, and the extra heap (the heap was read only with the people in). The bench views were not run
against `bench/budgets.json`. Nobody has watched them move in a live window: the clips were checked in stills and by the
foot-slide test.

**Known and left**
- The far level is a small solid figure of about 90 triangles, not a flat card: it costs no extra draw and its legs move.
- People walk on sidewalks. Plazas and parks without a road's sidewalk have nobody; shop doors do not open.
- `test/browser/nyc-drive.mjs` fails "W drives it" on this machine, with and without this branch: it draws too few frames.
- `BusinessMan.glb` and `Woman.glb` (`samples/public/nyc/models/`) are no longer loaded by New York.
- Hems and shoulder straps can show small flaws on the fullest builds from close up.

**Merging.** Small edits to shared files: `samples/shared/city-game.js` (four spots), `src/world/Props.js` (the `seats`
list), one `people` line in each city's `main.js`, and New York's `dress.js` and `poses.js`, which no longer use the deleted
`pedestrians.js`.
