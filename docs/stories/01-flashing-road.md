# The flashing road: found by driving, located by counting

**Status: fixed in all four cities on the afternoon of 7 December 2026 (metric attempt 40).** The check is geometric:
when this was written nobody had yet watched the fixed places in motion, and the owner's next drive was the last test.

## What the owner said

On the third day the owner drove Atlanta on a local copy and wrote, with two screenshots from North Avenue at Piedmont
Avenue:

> "the asset is flashing irregularly"

A dark diamond lay on the road ahead of the car. It changed shape from frame to frame and had stair-stepped edges.

## What the AI did

**It read the map before the renderer.** The orchestrator did not start with shaders or lighting. It looked up the
baked map data under the spot in the screenshot. North Avenue east of that junction is not one road in the map: it is
two one-way strips, 41 m long, that bow about 5.5 m apart round a small island and join again. The diamond on screen
is that eye shape.

**The cause followed from the shape.** OpenStreetMap gives a road as a centre line; the engine turns each line into a
strip of paving as wide as the standard says. The road builder assumed strips only touch at junctions. Where the map
draws two lines closer together than the strips are wide, two strips cover the same ground at exactly the same height,
and a graphics card cannot order two surfaces at the same depth: rounding picks a winner per pixel, and the winner
changes as the camera moves. So it was a fault in the round's own road code, not in the assets, the map or the owner's
machine. The orchestrator had already seen two flickering junctions on Atlanta's bridges in agents' pictures and had
filed them as "if time remains". It took the owner's drive to make this the first job.

**The owner turned one bug into a class of bugs.** A few minutes later:

> "So for this issue, it happened in the multiple area of the map. I wonder if there's a way to quickly diagnose where
> places have issue, or we can deduce where these places have issue, and then we fix them all together. Is that, I
> think it's a coding. Let me know, it's a coding issue or what is the issue? What is fundamentally behind it causing
> this issue?"

Because the fault is pure geometry, a program can count it without anyone driving. The orchestrator wrote a
hundred-line script over the four baked maps and ran it in the same reply:

| City | Short splits round an island (the shape the owner hit) | Two roads side by side, closer than they are wide |
|---|---|---|
| Atlanta | 14 | 45 |
| Chicago | 10 | 48 |
| New York | 2 | 3 |
| Miami | 2 | 50 |

![Road overlaps found by the scan in the four cities](../before-after/road-overlaps-four-cities.jpg)

These are suspects from centre lines and standard widths, not proven faults: many side-by-side cases are ramps joining
a freeway, which the merge code already draws as one surface.

**The fix was set up as a rule, not a repair of one junction.** One Opus agent got it as the top priority, on its own
branch, in this order: a checker that runs on the surfaces the game really draws and lists every overlap in a city;
the causes removed by logic (a split too short to matter becomes one two-way road, each piece of ground gets one
owner), not hidden with a depth offset; and a test built from the checker, so an overlap in any city fails the suite.

## What came out

**The first surprise was the count.** The agent's checker reads the road mesh exactly as the game builds it and
samples it every 0.25 m. It did not find dozens of places. It found thousands:

| City | Overlapping places before | After |
|---|---|---|
| Atlanta | 2,433 | 0 (first read as 2: the checker's own rounding at a shared edge, since corrected) |
| Chicago | 2,498 | 0 |
| New York | 957 | 0 |
| Miami | 1,225 | 0 |

The orchestrator's quick scan had looked for the shape the owner hit and for roads running side by side. Most of the
real overlaps were of other kinds: car parks laid under the streets beside them, driveways and service roads lying on
the street they leave, New York's filler streets crossing the mapped ones, ramp edges on freeways, the edges of
junctions.

**North Avenue went first.** Within half an hour the agent had a new rule in the world standard, 1.7, "one surface on
each spot of road". Its first part: a road that parts into two one-way strips round a small island and joins again
(the same two junctions, at most 150 m, the island under 4 m wide) is one two-way road with the lanes added up. That
merged 11 places in Atlanta, 7 in Chicago and 2 in Miami. The agent also found why the overlap showed as a dark
diamond and not as nothing: inside a junction every strip is meant to draw the same plain asphalt, but each one tinted
it by its own distance along the road. The orchestrator read the diff, merged it, ran the tests and ten scripted
drives, and the fixed junction was in the owner's local copy 41 minutes after the owner's screenshot.

![North Avenue at Piedmont Avenue from above, before and after](../before-after/road-overlap-north-avenue.jpg)

*Before (left): two one-way strips round a small island, lying on each other. After: one two-way road.*

**Then one step for every other cause.** The agent had drafted a fix per cause. It replaced them with one step that
runs when all the road surfaces are built: wherever two lie within 4 cm of each other in height, the one that ranks
lower is cut away exactly along the other's edge. A marked road keeps the ground before a gore, a gore before an
unmarked road, an unmarked road before a car park; between two of a kind the higher road class, then the wider, then
the one built first. The two sides of a divided street are narrowed until they meet edge to edge. Nothing is hidden
with a depth offset: after the step there is one surface on each spot.

![Chicago from above, before and after](../before-after/road-overlap-chicago.jpg)

![Miami from above, before and after](../before-after/road-overlap-miami.jpg)

*Chicago: a patchwork of overlapping strips becomes one street. Miami: doubled lane lines become two carriageways with
a median.*

All 40 scripted Atlanta routes drove clean on the result and the test suites passed with one more suite,
`test/road-overlaps.mjs`, which fails on the old code with thousands of places. All four cities were fixed in the
owner's copy 91 minutes after the owner's screenshot.

**What it cost, and what was not proven.** The cut was not free. As first merged, the roads had a quarter to two
thirds more triangles (Atlanta 86,279 to 145,144), each city took 0.2 to 0.46 s longer to load, and two views that
were already about 1 % over their frame budget read about 0.1 ms slower.

The same agent went straight on to cut that cost without changing what is drawn. The first version left every cut
surface as many small pieces; the second joins the pieces back into one outline before making triangles of it. The
step now takes about a quarter of the time (Atlanta 0.45 s to about 0.12 s), throws away a fortieth of the memory
while it runs, and leaves a third fewer road triangles (Atlanta 96,587), with the drawn road area the same to 0.1 m²
in every city. It was in the owner's copy the same afternoon. The same pass found that the two places the checker
still counted in Atlanta were its own rounding at a shared edge: corrected, it reads 0 in all four cities. What the
cheaper cut does to the frame time had not been recorded when this was written.

And the proof is a count of geometry, not a recording of the screen: nobody had watched the places in motion when the
fix was merged.

## What is left behind

- Rule 1.7 in [docs/WORLD_STANDARD.md](../WORLD_STANDARD.md), "one surface on each spot of road", with its numbers in
  `src/world/standard.js` (`SPLIT`, `SIDE`, `RANK`).
- `tools/road-overlaps.mjs`: the checker, for any `city.json`. See [docs/CHECKS.md](../CHECKS.md).
- `test/road-overlaps.mjs`: fails on any overlapping road surface in any of the four cities.
- The lesson the orchestrator wrote down for itself: a flicker seen in an agent's picture is a fault to count, not a
  note for "if time remains".
- The same episode in the round's longer account:
  [docs/BUILD_STORY.md](../BUILD_STORY.md#the-flashing-road-found-by-driving-located-by-counting).
