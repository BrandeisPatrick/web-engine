# One GPU, many agents

Up to ten AI agents shared one Mac mini (M4, 16 GB of memory shared with the GPU), and every Blender render, browser
test and speed measurement needed the GPU to itself. This is how the queue for it was built, broken, starved and
fixed, and how a speed record came out 1 ms slow.

## What the owner said

At the very start:

> "be aware of this machine's CPU and GPU capcity"

and on the afternoon of 6 December:

> "Can we speed things up? Do more parallelization?"

The orchestrator's answer was partly no: "One GPU. Pictures, test drives and speed measurements each need it to
themselves", and "Speed numbers only count when nothing else is running."

## What the AI did, in order

**A lock.** Every agent ran its GPU jobs through one shared script. The first version had no queue: whichever waiter
grabbed the lock next won, and one job waited twelve minutes while newer ones went ahead.

**A queue, then a deadlock.** The orchestrator replaced it with a ticket queue, then added a rule meant to let older
waiters go first. The rule made every waiter look as if another was ahead of it, and nothing ran for about ten
minutes. The agent working on van liveries diagnosed the cause exactly and reported it instead of editing the shared
script. Lesson written down: test shared tooling live before swapping it in.

**A hung job.** In the early hours of 7 December one agent's scripted browser drive hung and held the queue for an
hour, blocking everyone. Since then the queue stops any job after 25 minutes with its whole process tree, and if the
queue script itself is stopped its job goes with it, so the lock is never free while a job still draws.

**A starved queue.** To land the lowered freeway sooner, the orchestrator gave that agent's jobs first turn. Two other
agents' jobs then waited about 50 minutes (52 in the orchestrator's notes). The queue went back to first come, first
served; only the orchestrator's own recording run may jump it.

**A record that read slow.** On the afternoon of 7 December the record for attempt 39 (detail on Atlanta's street
bridges) read about 1 ms slower in Atlanta, and Chicago views nothing had touched were slower too; the same run read
41.1 % missed frames at the owner's display size against 17.4 % in attempt 38. The change was not the cause: two
landmark agents were running Blender builds outside the queue at the same time. The orchestrator threw the record away
and reset its two commits, then added two wrappers: `quiet.sh` around every measurement (it waits until no Blender run
or test suite is loading the machine) and `cpu-run.sh` around every Blender build and test run (it holds back while a
measurement runs). The recording run also waits while the owner is driving the local copy. The clean re-run read
Atlanta +0.02 to +0.04 ms. Its missed-frames figure still read 34.3 %, and that turned out to be New York's number, a city
the change did not touch (Atlanta's own drive missed 0.4 %): at the owner's display size New York sits between 60 and
30 frames a second, so its share swings with anything else on the machine. The row's note says so.

It was not the first discarded record: attempt 18 was taken while another job ran and was replaced by a clean attempt
19, and a first try at attempt 22 was thrown away for the same reason.

**A two-hour wait.** By late afternoon on 7 December thirteen agents were at work, the queue was 24 jobs deep and a
picture waited two hours for its turn. Most of those jobs were pictures, scripted drives and page checks: they need
the GPU, but not a quiet one, because nothing in them is timed. The orchestrator added a second lane beside the queue
(`gpu-share.sh`) where two such jobs run at a time, first come first served, each stopped after ten minutes. Anything
that measures time stays in the first queue. The two lanes give way to each other: no job starts in the second lane
while a measurement holds the machine, and a measurement waits for the jobs already running there to end. This time
the orchestrator tested the new script live with dummy jobs before telling the agents, the lesson of the deadlock
above. Twenty minutes after the notice the second lane was carrying two jobs with eight waiting, and thirteen still
waited in the first queue.

**A lane that stood still.** An hour later 18 pictures were waiting, the oldest for an hour, on a machine that was
mostly idle. The cause was the rule that keeps a measurement honest: a measurement holds the machine quiet for its
whole wait and run, and the second lane starts nothing meanwhile. A dozen agents had each queued a before-and-after
timing for their branch, so the first queue was one measurement after another, and each of them first waited for the
Blender runs of two new modelling agents to end. The way out came from the owner, for another reason: the owner asked for far
more detail and made 30 frames a second the only standard, which took the frame budget from 12 ms to 20 ms. A few
tenths of a millisecond no longer decided whether a branch merged, so the orchestrator told the agents to drop their
timing jobs: the merger measures everything together when it records an attempt, and goes back to a branch whose part
proves costly. Five minutes later the first queue was empty (it had held 13 jobs) and the second lane, raised to three
jobs at a time, was running again.

## What came out

- A record taken beside another GPU or Blender job is thrown away. Lighter agent work goes on during a record, and
  such a row says so in its note ("Recorded while other agents were working on the same machine").
- Timing jobs are rare now: a branch is timed only when speed is what it changes. The rule is in
  [docs/CHECKS.md](../CHECKS.md), "Working as a team on one machine".
- Around midnight the orchestrator told the owner that about five agents was the ceiling for this machine. Later seven
  to nine ran at once, and thirteen on the afternoon of 7 December, and the queue, not the agents, set the pace.

## What is left behind

- The queue (`gpu-run.sh`), the second lane (`gpu-share.sh`), `quiet.sh` and `cpu-run.sh` lived in the session's
  scratch folder and are being moved into the repository: see [docs/CHECKS.md](../CHECKS.md).
- The house rules in [docs/BUILD_STORY.md](../BUILD_STORY.md): take a ticket for the GPU; do not edit what you are
  measured by.
