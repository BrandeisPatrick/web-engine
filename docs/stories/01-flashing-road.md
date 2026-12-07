# The flashing road: found by driving, located by counting

**Status: being fixed.** This story stops where the work stood on the afternoon of 7 December 2026. The ending is
marked below and gets filled in when the fix is merged.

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

| City | Short splits round an island (the shape he hit) | Two roads side by side, closer than they are wide |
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

Not known yet. When this was written the agent had started the checker and had not reported.

<!-- ENDING: add when fix/road-flicker is merged.
- The checker's own counts per city, before and after (from the agent's report and the test output).
- The same view of North Avenue at Piedmont Avenue, before and after (docs/before-after/), and one other fixed place.
- The metric attempt number that records the merge.
-->

## What is left behind

- The quick scan behind the table, and the overlap checker being built: see [docs/CHECKS.md](../CHECKS.md).
- The test that fails on any overlapping road surface: to come with the fix.
- The same episode in the round's longer account:
  [docs/BUILD_STORY.md](../BUILD_STORY.md#the-flashing-road-found-by-driving-located-by-counting).
