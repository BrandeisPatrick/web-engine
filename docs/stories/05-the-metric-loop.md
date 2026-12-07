# The metric loop: every attempt recorded

## What the owner said

In the first message of the round, on 5 December:

> "we want to create a skill called metric, which determines the most important metrics for the project I am working
> on, create a folder call metric/ record how much metric changes per LLM attempts"

## What the AI did

**It wrote the skill, then let the skill choose.** The `metric` skill picked seven numbers: a speed score over every
benchmark view, a stutter number, the slowest city's load time, the count of modelled 3D assets, cities playable, and
two guards (the largest download, the test suites passing). How good a scene looks is not a number; it is judged from
pictures and by driving. After every merged track the orchestrator ran the same measurement and appended a row to
`metric/attempts.jsonl` with the model that did the work, the commit and a note.

**The first baseline was wrong.** The first run read a 15.4 s load from a cold dev-server cache; warm, it was 5.4 s,
and the row says so. Attempt 2 hit the same trap after a reinstall and carries a note that its load figure is suspect.

**A number passed while its check failed.** When the first Blender car joined traffic (attempt 3) the stutter number
stayed fine but the check behind it failed: six shaders compiled in play when a detailed traffic car first came near.
The row recorded both; attempt 5 fixed it.

**One metric measured the wrong thing.** "Stutter" was the 95th-percentile frame with vsync off. A profile showed it
measured frame pacing: 87 of 92 long frames were followed by a short one. From attempt 9 it is the longest single
frame in a scripted drive, with a check that fails on any frame over 50 ms. Three attempts later the new number read
80.5 ms on New York's first frame after loading, while the old one read a calm 22 ms in the same run.

**An average hid its mix.** The speed score jumped from 134 to 152 when Chicago and Atlanta merged (attempts 13 and
14). Nothing got faster: the new cities' views are lighter, and the score averages views.

**A "faster" change was checked twice.** An agent reported that building traffic cars in the load's idle moments won
back most of a second of loading (attempt 18). Three alternating rounds on the same machine showed no gain, and
attempt 18 had been measured while another job ran. It was reverted; attempt 19 is the clean measurement.

**A flag found a flaky picture.** Attempt 34's row carried "command exited 1" on three metrics. The orchestrator
traced it to a New York view that flipped between two pictures on identical code, because the traffic fleet was
registered in whatever order its files downloaded. Fixed in attempt 36.

At attempt 26 three numbers joined from a 60 second drive per city at the owner's display size, 3440 x 1440.

## What came out

39 rows by the afternoon of 7 December, attempts 0 to 38: 30 by Opus agents, 5 by Opus and Fable together, 3 by the
Fable orchestrator (the baseline, the metric swap, the clean re-measure) and 1 by Sonnet.

| | Baseline | Attempt 38 |
|---|---|---|
| Speed score | 136.1 | 150 |
| Slowest city load | 5.4 s | 4.6 s |
| Modelled 3D assets | 14 | 27 |
| Cities playable | 2 | 4 |
| Largest city download | 20.5 MB | 23.7 MB |
| Test suites passing | 61 | 71 |

One weakness is plain in the file: every row says "kept". What was measured and dropped (the idle-moment loading, six
speed ideas that saved nothing, a shadow skip that moved a few hundred pixels) was reverted and appears only in the
notes and in `bench/LOG.md`, not as a dropped row.

## What is left behind

- [metric/README.md](../../metric/README.md), the scoreboard, generated from `metric/metrics.json` and
  `metric/attempts.jsonl`.
- `played-frame.mjs`, which fails on any frame over 50 ms or any shader compiled in play: see
  [docs/CHECKS.md](../CHECKS.md).
