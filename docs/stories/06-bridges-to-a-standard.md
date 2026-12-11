# From "the bridges make no sense" to a written standard and a lowered freeway

## What the owner said

On the afternoon of 6 December, after driving Atlanta:

> "For Atlanta, some of the bridge, the road is totally does not make any sense. You know, like also some road is too
> narrow to drive. You definitely need to fix that. There should be some standard definition of the highway and the
> building and stuff, and also the road."

![Atlanta's Connector at street level](../before-after/atlanta-merge.jpg)

*Before: the Connector at street level on the morning of 6 December (the picture still on the README).*

## What the AI did, in order

**It found the guesses.** The map never gives a shoulder and tags a way "bridge" without saying what it crosses. Three
guesses filled such gaps, all wrong: every bridge was lifted 6 m whether or not anything passed under it, a one-lane
ramp was 3.7 m wide with its barriers inside that, and a service road 3 m.

**It wrote the standard down**: `docs/WORLD_STANDARD.md`, with one table in code (`src/world/standard.js`), from US
practice: a ramp 8.2 m paved, nothing drivable under 4.5 m, a bridge raised only where something passes under it. One
Opus agent rebuilt every road in the four cities to it (attempt 22); another took the bridges.

**The bridge rule took three forms.**

1. *Raise a deck only where something passes under it.* On the game's flat ground the street bridges over the
   Connector could not climb (25 to 70 %). A trial with Atlanta's real ground heights was rejected from its pictures
   (grass through the freeway lanes, a street ramp of about 30 %).
2. *Keep a street that cannot climb flat and lift the freeway over it.* Drivable, but it put a wall across Atlanta's
   freeway, because north of Baker Street the real Connector runs below the streets. Then the owner said "Atlanta high
   way is def not built right" ([The real map as a reference](02-the-real-map.md)).
3. *Lower the freeway where the real one is low.* A new module, `src/world/Cutting.js`, puts the Connector in a
   cutting between retaining walls, with the streets crossing on level bridges.

**Form 3 needed three builds.** The first had a parapet across Peachtree Street and a ramp at 127 %; the second a
stuck ramp drive and ramps up to 46 %. After the owner's "design with logic" an edit list turned the map's 29 ramps
into 14, none over 8 %. The rules first broke New York's and Chicago's bridges too, so they became a stage a city opts
into; only Atlanta is on it. Merged as attempt 30.

**Review found what the agents' checks missed.** A car could drive through a street bridge's barrier and fall 6 m into
the cutting (fixed in attempt 32). That fix's barrier then ran across five junctions on the bridges; the agent had
driven 11 of 40 scripted routes, none of them a street. And the test's ramp-grade check read the ground from before
the cut, so it had never judged a lowered ramp: four stretches were 9 to 11 %. After attempt 33 all 40 scripted routes
drove with no hit and no fall.

## What came out

Atlanta's Downtown Connector runs below the streets north of Baker Street, as the real one does, with 14 ramps none
steeper than 8 %, the Blender wall kit on its walls and dressed bridges over it (attempts 30 to 35; the bridges'
detail pass was being recorded as attempt 39). Chicago, New York and Miami keep their mapped decks; bridge passes for
them started on 7 December and are not merged.

## What is left behind

- [docs/WORLD_STANDARD.md](../WORLD_STANDARD.md) and `src/world/standard.js`; rule 0 and
  `samples/atlanta-drive/map-edits.json`.
- `test/world-bridges.mjs`: ramps at most 8 % judged on the surface a car drives, nothing over 12 %, no wall collider
  in a driving line (it fails on the old code with 15 roads).
- The 40 scripted Atlanta drives and their summary: see [docs/CHECKS.md](../CHECKS.md).
