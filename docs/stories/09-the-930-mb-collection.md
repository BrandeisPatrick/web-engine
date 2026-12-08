# The 930 MB garbage collection, found by timing every frame

## What the owner said

On the afternoon of 6 December:

> "optimize the engine too, so the game is more smooth (tell me your plan in an artifact"

The plan went to the owner as a page. Its smoothness track said: measure and profile first, then fix one measured cause at a
time.

## What the AI did, in order

**It built the measurement before touching the engine.** The existing checks timed fixed views and one short drive. An
Opus agent added a route mode to `played-frame.mjs`: an autopilot drives each city for 60 seconds along its streets,
turning, up to 24 m/s, across tiles, with vsync on, and every frame is recorded with the parts of the main thread it
spent time in (physics, streaming, traffic, vegetation, culling, render submit).

**It found the game already smooth almost everywhere.** Six drives per city at 1920 x 1080: a median frame of 16.7 ms
in all four cities and a 99th percentile of 17.8 to 18.7 ms, which is just vsync jitter. The hitches that did happen
came from a short ranked list. The agent's report put the first item this way:

> Loading allocates about 1.2 GB, mostly from `push` in the geometry builders. About 930 MB of it is collected 47 to
> 53 s into the drive, giving a 21 to 46 ms frame in Atlanta in 4 of 6 runs and in New York once.

The rest of the list was smaller: Miami building up to three detail tiles in one frame, three shaders first linked in
play in Atlanta, and garbage from the occlusion culler in New York.

**A dead end on the way.** The traced runs, which record CPU samples, forced a full collection at the start, so the
big collection never appeared in a trace. It was caught from drops in heap size in the untraced runs.

**The first patch was not enough.** Scratch normals and one triangle at a time in the vehicle builders cut one
function's garbage from 211 to 54 MB, but the vehicle file as a whole only went from 1,926 to 1,761 MB in Atlanta. The
bulk was arrays growing by `push`, which that patch had not touched.

**The second patch went at the cause.** The vehicle part builders now write into growable typed buffers instead of
growing plain arrays. Garbage from that file at load in Atlanta fell from 1,926 MB to 385 MB, and the heap after a
full load from 1,094 to 864 MB, with the live heap unchanged.

## What came out

On Atlanta's route drive the mid-drive collection is gone. Over twelve runs before, the longest frame was 19 to 46 ms
and six runs had a frame over 25 ms. In all three runs after, the longest frame was 18.8 ms and none went over 25 ms.
The picture guard was clean. The other fixes in the same track: the culler's garbage per grid build fell from 334 KB
to 0.5 KB (New York's minor collections 85 to 44 per drive), Miami builds one detail tile per frame (its frames over
25 ms 2 to 0), and the warm-up now covers the shaders that were linked in play. All of it is metric attempt 26, which
also added the route numbers to the metric.

Still open: the road builder (`RoadNetwork.js`, about 770 MB of load garbage in Atlanta) is now the largest source; it
was outside this agent's files. Nothing was measured on a phone.

## What is left behind

- `node test/browser/played-frame.mjs --route` with `--size`, `--trace`, `--fps` and `--out`, documented in
  [AGENTS.md](../../AGENTS.md); its three numbers (hitches, main-thread tick p99, missed frames at 3440 x 1440) in
  [metric/README.md](../../metric/README.md). See [docs/CHECKS.md](../CHECKS.md).
- The habit the plan set: measure where the time goes, then fix one measured cause at a time, each with before and
  after from at least three runs.
