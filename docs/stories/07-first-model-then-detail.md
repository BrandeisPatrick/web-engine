# First model by one model, detail by another

## What the owner said

In the round's first message, on 5 December:

> "I allow you to download blender to use blender for rendering (if you are using blender, always use opus for initial
> modeling and Fable subagents for detailing, remember this in our claude.md in our system"

and a little later, about traffic:

> "At least we need multiple more than 20 variety of vans"

## What the AI did

**No hand modelling.** Blender was installed and run headless. Every car is a Python script (`tools/blender/cars/`),
so it can be rebuilt from nothing with one command and reviewed as a diff. A shared contract (`check_contract()` in
`tools/blender/lib/export.py`) reads each exported file back and fails on anything the engine's loader relies on:
metres, the car facing the right way, tyres on the ground, named wheel nodes, a triangle limit of 60,000.

**Opus makes the first model, Fable details it.** Opus: proportions, the shell, glass, wheel positions and a first
export that passes the contract. Fable: panel lines, lamps, glass, wheels and materials. The orchestrator reviewed
rendered pictures of both stages before anything went into the game. The saloon came first and its helper kit was then
frozen, so later cars could be built at the same time without editing each other's files.

| Vehicle | Triangles, near level | Base, Opus | Detail, Fable |
|---|---|---|---|
| Saloon | about 54,000 | 22 min | 66 min |
| Coupe | 51,994 | 10 min | 148 min |
| SUV | 50,029 | 13 min | 123 min |
| Crew-cab pickup | 56,184 | 40 min | 86 min |
| Three van bodies | 44,923 to 51,116 | 31 min | 93 min |
| Step van | 37,442 | 57 min | 55 min |

*Minutes are the agent's active time, GPU queue waits included (from [the build story](../BUILD_STORY.md)).*

## What went wrong, and what the second pair of eyes caught

- **The pickup missed its era.** The base read as a 1980s truck. The orchestrator saw it in the pictures and told the
  detail agent to modernise the shape before detailing; it reshaped the body into a current crew cab first.
- **The coupe's windscreen had a sign error** in the base's outline. The detail agent found and fixed it.
- **The pickup's right wheels came out not round** after export. The agent putting the fleet into the game found it
  and changed the exporter to mirror the right wheels from the left.
- **The step van's dual rear wheels sat 4 cm wider than the engine's one track figure**, and three unit checks failed.
  The agent exporting the fleet did not edit the car or the tests; it stopped and asked the orchestrator which side
  should change.

## What came out

Eight vehicles at three levels of detail each. Four van bodies share one texture atlas with a fixed livery layout,
which gives 27 invented company liveries and more than fifty different van looks in traffic.

The same split was then used for everything else made in Blender:

- the freeway kit (barrier, guardrail, gantries, light poles) and the retaining-wall kit for the lowered freeway:
  first models by Opus (the wall kit 943 KB), detail by Fable (1.5 MB);
- Atlanta's six landmark buildings: first models by Opus, about 405 KB, of which the owner said "they looks great";
  then a Fable pass to 1.2 MB (crowns, piers, porticos, glass), then an Opus agent to put them in the game in place of
  the 121 generated map records they stand for (attempt 29);
- Chicago's six landmarks the same way (attempt 34), and New York's and Miami's first models with lit windows (attempt
  38), whose Fable detail passes were still running on 7 December;
- the bridge girders and deck edge (attempt 35, then a Fable detail pass).

The wall kit's detail agent also found an engine fault while checking its work in the game's own light: the sun
shadow's bias was about 8 cm at Atlanta's hour, so anything standing closer than that to a wall was not shadowed.

## What is left behind

- `tools/blender/` (`cars/`, `roadside/`, `landmarks/`, `vegetation/`, `export_game.py`) and its README: every asset
  rebuilds from its script.
- `check_contract()` in `tools/blender/lib/export.py`: see [docs/CHECKS.md](../CHECKS.md).
