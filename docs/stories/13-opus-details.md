# Opus details while Fable is away

**Status: the work of 8 December 2026, recorded as metric attempts 41 to 43. The records do not say which model did
each detail pass, so this story does not rank the two.**

## What the owner said

The round's rule, from the first message on 5 December, was that one model makes each Blender asset's first model and
another details it ([First model, then detail](07-first-model-then-detail.md)): Opus first, Fable for the detail. Then
Fable was unavailable, until 13 December. The owner's answer, on 7 December:

> "Yes use opus now"

and, a little later, about the pace of the work that was left:

> "Anyways, you can maximize the speed by parallelizing the tasks."

## What the AI did

**The split was kept, the model changed.** The rule had two parts: a first model that fixes proportions, scale and
origin, and a detail pass that adds what makes it read as real from the street. With Fable away, both parts went to
Opus agents. Each Blender export still had to pass the `.glb` contract check (`tools/blender/lib/export.py`), and the
orchestrator reviewed rendered pictures before an asset went into the game, as the standing rule says.

**Then it ran them side by side.** After the second sentence, several Opus agents ran at once, each on its own branch
in its own worktree ([A team of subagents](03-a-team-of-subagents.md)). Their pictures and timed runs shared one GPU
through the queue, with the second lane beside it for jobs that time nothing
([One GPU, many agents](04-one-gpu-many-agents.md)).

**What was merged on 8 December**, from the merge messages in `git log --merges round/four-cities` (times
eastern):

| Merge | Time | What it was |
|---|---|---|
| `feat/street-kit` | 00:06 | The street kit's detail pass: `kit-near.glb`, worn vertex colours, new far levels |
| `feat/street-kit-code`, `feat/ground-surfaces` | 01:06 to 01:12 | The Blender street kit placed in Atlanta and New York; its lot lights on the car parks' head lines, its dumpsters off their bays |
| `feat/building-roofs` | 02:33 | Roof lines from the building kit: plant models, bulkheads, lift overruns, tanks and masts behind the street wall, raised parapets |
| `feat/roof-plant` | 03:32 | The roof plant detail pass: bulkheads in the building's own wall or brick under a stone coping, with door, hood, lamp and louvres; galvanised air handlers with grilles and fans; the water tank on a braced stand |
| `fix/street-kit-levels` | 04:22 | The kit's near, mid and far levels keep the near level's colours and outline, checked at build by `levels.py` |
| `feat/atlanta-rail` | 09:19 | Atlanta's rail on decks: freight bridges over the Connector, Piedmont and Jesse Hill Jr., MARTA's East line elevated, a rail-gap check |
| `feat/street-kit-cm` | 11:50 | The street kit in Chicago and Miami, each in its own look: Chicago's dark poles and corner-post signals, Miami's pale poles, yellow signal heads and pastel benches |
| `feat/miami-building-kit` | 12:55 | Miami's buildings carry the building kit on desktop: eyebrows, deco balconies with French doors, breeze-block screens, MiMo corner balconies; chase view 224 to 229 draws, 1.68 to 1.82 M triangles; phones unchanged |
| `feat/chicago-rail` | 12:55 | Chicago's LaSalle Street tracks cross Harrison and Polk on steel girder decks: 18 gaps closed, 4.7 km raised |

Those nine are a sample. The merge list from midnight to 12:55 holds 24 merges of named feature, fix, perf and
integration branches in all.

**The roof pass is the clearest example of detail by a second agent.** The building-roof merge (02:33) put the roof pieces on the
buildings; the detail pass an hour later (`roof.py`, 233 lines changed) coloured the bulkheads as a darker
shade of the building's own masonry, put a stone coping, a steel door under a hood, a lamp and louvred vents on them,
and kept those vents in the mid and far levels as cards. It also fixed two placement faults: roof pieces no longer
stand inside each other, and a tall building's bulkhead is a stair's height with its door scaled to 5 m.

## What came out

- **Twenty merges recorded as one attempt.** Attempt 41 (05:44) covers the twenty merges since attempt 40, proven
  together: 80 test suites, types, build, `map:check` in all four cities, all 74 scripted drive routes clean. Its model
  field reads "claude-opus-5-5 + claude-fable-5-2": the record keeps both.
- **Attempt 42 (08:14)** and **attempt 43 (12:28)** record Opus alone. Attempt 43 covers the Atlanta rail bridges and
  elevated MARTA with a rail-gap check, the street kit in Chicago and Miami, and the phone work
  ([Played on a phone](12-played-on-a-phone.md)). Its numbers: score 168.7 (165.3 before), longest frame in play
  37.1 ms, no hitches on the route drive, 81 test suites, 28.6 MB download. Modelled assets stayed at 29 across all three
  attempts.
- **The Miami building kit and Chicago's rail decks (both 12:55) came after attempt 43** and are not in its numbers.

What the records do not say, and this story does not claim: whether an Opus detail pass looks better or worse than a
Fable pass would have, or how much faster the parallel runs were than serial ones. No picture compared the two, and no
timing separates the effect of parallel agents from the work itself.

## What is left behind

- The Blender scripts for the kits (`tools/blender/`), each rebuilt from nothing with one command; the contract
  check that every export passes; `levels.py`, which checks the near, mid and far levels agree.
- The merge messages, which carry the numbers above, and the attempts in `metric/attempts.jsonl`.
