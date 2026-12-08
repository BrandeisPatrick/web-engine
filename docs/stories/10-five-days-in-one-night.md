# The night the plan was five days

## What the owner said

Just before midnight on 6 December the orchestrator sent the owner a picture of the first build of Atlanta's lowered
freeway. The owner answered:

> "Don't you think this, the asset, the building, the wall, the street, is lacking a lot of details?"

The orchestrator agreed, listed what was missing surface by surface, and started two agents on it. Then the owner:

> "Well, you have an entire night to work on this. Don't worry about it. I mean, you have many days to work on it.
> Don't worry about it. Just give me a concise timeline detail."

The orchestrator gave the owner a table of five days: tonight the lowered freeway, a first buildings pass and a wall kit in
Blender; day 2 the kit placed, road wear and traffic, the full check; day 3 Atlanta's landmark towers; day 4 the same
pass in Chicago, New York and Miami; day 5 a speed pass, the full check again, then the owner's drive. Half an hour later:

> "Well, we need 5 days. Can we make it faster? You can literally work all night, right?"

## What the AI did

**It said what the days were.** "The five 'days' were the order of the work, not waiting time." Agents work
continuously, and each report wakes the orchestrator, so nothing in the table needed the owner or a morning.

**It started what did not collide.** Two more Opus agents began at once on work that touched other files (Atlanta's
six landmark buildings as first models, and road wear with freeway traffic), so five ran together. It asked the app to
keep the Mac awake. It also said what could not be made faster: one GPU, files that two pieces both edit (the wall kit
could only be placed once the freeway landed), and its own review, since nothing merged before its drives and checks
passed.

**It gave a new target**: Atlanta's pieces by the morning; the wall kit placed, the landmarks in the game, the same
detail in the other three cities and the full check by the following evening. It named the piece most likely to slip:
the lowered freeway, then on its third build.

## What came out

The metric records give the times (eastern time, 7 December):

| Time | Attempt | What was merged |
|---|---|---|
| 04:52 | 28 | Worn roads in Atlanta and Chicago, and traffic on the freeway |
| 05:20 | 29 | Atlanta's six landmark buildings, modelled and detailed in Blender |
| 06:30 | 30 | The lowered freeway with its 14 designed ramps, and the wall kit on its walls |
| 07:31 | 31 | Building detail near the car in Atlanta and Chicago |
| 09:51 | 34 | Chicago's six landmark buildings |
| 13:11 | 38 | New York's and Miami's landmark buildings, first models |

So the Atlanta work of the table's first three "days" was merged by half past seven in the morning (all but the full
check), and parts of day four by early afternoon. The night was not clean. The freeway's first agent ran out of
working context on the third build and a fresh agent finished it; the first buildings pass was sent back because the
difference could not be seen in the pictures; a hung browser run held the shared GPU queue for an hour; and the
morning's follow-ups found a barrier that let a car fall into the cutting, junctions the next fix blocked, and a test
that had never judged a lowered ramp (attempts 32 and 33).

Not done by the afternoon of 7 December: the Fable detail passes for New York's and Miami's landmarks, the bridge
passes for Chicago, New York and Miami, and New York and Miami's two desktop views that stay about 1 % over their
12 ms budget after two speed passes. The orchestrator's notes record no full 20-step check since the pull request
opened. And when the owner drove the result that afternoon they found [the flashing road](01-flashing-road.md).

## What is left behind

- The rule for answering "can it go faster": separate the order of the work from the waiting, start what does not
  touch the same files, and say what the real limits are (here, the GPU and review).
- Every step of the night is a row in [metric/attempts.jsonl](../../metric/attempts.jsonl) with its time and model.
