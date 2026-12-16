# Stories from the four-cities round

Short, self-contained accounts of how the round was actually built: one person (the owner) directing an AI
orchestrator, which directed a team of AI agents, over three days in December 2026. Each story starts from what the
owner said, in the owner's own words, then tells what the AI did in order, dead ends included, what came out with its numbers,
and what stays in the repository. The longer account of the whole round is [docs/BUILD_STORY.md](../BUILD_STORY.md);
the scoreboard is [metric/README.md](../../metric/README.md); the reusable checks are described in
[docs/CHECKS.md](../CHECKS.md).

| Story | The owner said | What came of it |
|---|---|---|
| [The flashing road](01-flashing-road.md) | "the asset is flashing irregularly" | The cause read from the map data under the owner's screenshot (two road surfaces at the same height); a scan counted the same shape in all four cities; an exact checker then found thousands more, and one rule with a test removed them in 91 minutes (attempt 40) |
| [The real map as a reference](02-the-real-map.md) | "Look at ur map / U can use google map for additional details" | Comparing the game's map with the real roads found three faults in the round's own pipeline; a script did the same for four cities (attempt 27); then "design with logic" became rule 0 of the standard |
| [A team of subagents](03-a-team-of-subagents.md) | "always use opus for initial modeling and Fable subagents for detailing" | One orchestrator, one worktree per track, briefs written like notes to a peer, review from pictures; 71 agents by the third afternoon |
| [One GPU, many agents](04-one-gpu-many-agents.md) | "Can we speed things up? Do more parallelization?" | A lock, a deadlock, a hung job, a starved queue and a record 1 ms slow because of Blender runs beside it; the queue and quiet-machine rules that fixed them |
| [The metric loop](05-the-metric-loop.md) | "create a folder call metric/ record how much metric changes per LLM attempts" | 39 recorded attempts; a wrong first baseline, a metric that measured the wrong thing and was replaced, an average that hid its mix |
| [From bridges to a standard](06-bridges-to-a-standard.md) | "There should be some standard definition of the highway and the building and stuff, and also the road." | A written world standard; the bridge rule in three forms; Atlanta's freeway lowered below the streets, checked by 40 scripted drives |
| [First model, then detail](07-first-model-then-detail.md) | "always use opus for initial modeling and Fable subagents for detailing" | Eight Blender vehicles, then kits and landmark buildings, each first modelled by one model and detailed by another; the pickup that missed its era |
| ["30 or 60"](08-thirty-or-sixty.md) | "You either do 30 FPS or 60, depending on the performance. And also for mobile, mobile usually 30." | The owner's sentence replaced an engine-tuning question: a frame-rate mode, 60 or a steady 30, phones 30; a day later one standard, a steady 30, with no option for the player |
| [The 930 MB collection](09-the-930-mb-collection.md) | "optimize the engine too, so the game is more smooth" | A 60 second timed drive per city found a 930 MB garbage collection in mid-drive; typed buffers removed it |
| [The night the plan was five days](10-five-days-in-one-night.md) | "Well, we need 5 days. Can we make it faster? You can literally work all night, right?" | The days were order, not waiting; five agents ran at once and Atlanta's part was merged by morning |
| [The missing kit](11-the-missing-kit.md) | "all the assets need way much more details, like the map or the buildings needs way much more details." | The building facade kit was missing from most street walls: plans for tiles that share a detail cell replaced each other. Found from red stripes on an Atlanta wall in pictures from the driver's seat, fixed in one line, with the triangle cost paid by lighter far levels |
| [Played on a phone](12-played-on-a-phone.md) | "On mobile there is a chance of accidental touch causing zoom In" | Three sentences from one play on a phone: a page zoom guard, the camera switch removed, a "turn your phone sideways" notice that pauses play, then phone cards and a triangle budget; checked in headless Chrome with touch emulated, never on a real phone |
| [Opus details while Fable is away](13-opus-details.md) | "Yes use opus now" | The first-model and detail split kept with Opus doing both, then several Opus agents in parallel on one GPU queue: 24 branch merges by 12:55 on 8 December, recorded as attempts 41 to 43 |
| [Roads that zigzag](14-roads-that-zigzag.md) | Many roads zigzag instead of curving smoothly (relayed by the orchestrator, not quoted) | Every corner eased into a clothoid curve at bake time, pinned at junctions, with a guard for buildings, carriageways, gores and decks; ground joins mitred; a bends-per-km gate; a pull bug found at Ponce de Leon Avenue; three routes in Atlanta kept as mapped by a new edit step, and decks not eased after one in Chicago lost a barrier |

## How these were written

The owner's words are copied from the session's own record of what the owner typed, spelling included. Every number comes
from `metric/attempts.jsonl`, `bench/LOG.md`, the agents' reports or the orchestrator's working notes. Where those
disagree, the later source is used and the story says so. Times are eastern time. Work that was unfinished when a
story was written is marked unfinished.

## Atlanta pilot

[Why a shaded street looked flat](15-street-light.md) compares indirect light on Peachtree Street with a traced reference.
