# "30 or 60": one sentence in place of an engine-tuning question

## What the owner said

On the evening of 6 December the orchestrator asked the owner a question. On the owner's 3440 x 1440 display Miami missed
about one frame in six. The engine already lowers its internal resolution when frames run late, in three steps (100,
87 and 75 %), and Miami was on the last step and still late. The question was whether to add a fourth step, about
65 %, for large displays. The orchestrator recommended yes and called it the owner's call "because it changes how the
game looks".

The owner asked "What us the question", read the explanation, and answered:

> "Sorry, I'm just a bit confused, right? It's like, think about like a regular game module user. You either do 30 FPS
> or 60, depending on the performance. And also for mobile, mobile usually 30."

## What the AI did

**It dropped the question and built the rule.** No fourth step. The agent already working on smoothness built a
frame-rate mode on the engine instead:

- `Engine.setFrameRate('auto' | 60 | 30 | 0)`. The desktop tier uses `'auto'`, phones use 30.
- Auto starts at 60. It drops to a steady 30 for the rest of the session when more than 5 % of frames are late in two
  5-second windows in a row while the resolution is already on its lowest step. It does not climb back.
- At 30 the physics takes more fixed steps per frame, and a new test, `test/frame-rate.mjs`, checks that a car covers
  the same distance in the same time at 30 as at 60.
- A "Frame rate" row on the pause card (Auto, 60, 30); the player's choice wins over the tier.

**It measured the rule on the owner's display size.** Three 60 second drives per city at 3440 x 1440: Atlanta and
Chicago held 60 with no late frames; New York held 60 with 1 to 3 % late; Miami dropped to 30 and then ran at full
resolution with almost no late frames. Phones at 30: median frame 33.3 ms, longest 36.5 ms, no late frames.

**It fixed its own judge.** In one Miami run the drop to 30 came at 41.9 s instead of about 12 s: the resolution had
first climbed to full scale and took about 33 s to step back down before the rule could fire. The orchestrator changed
the rule so that only frames at the lowest step count and a held resolution step is not waited out: Miami at 3440 x
1440 then settled at 30 in 11.8 s (attempt 27).

## What came out

The frame-rate mode is in the engine (metric attempt 26), with the drop fix in attempt 27. The lesson the orchestrator
wrote down: tuning questions belong to the engine's measurements; the choices that go to the owner are ones a player
would recognise.

Not settled, and written down as open:

- New York sits at the edge of 60 at 3440 x 1440: in the agent's three drives it held 60, in five of six later drives
  that day it settled at 30. Either is within the rule; which one a real display gives has not been seen.
- Everything was measured in a headless browser on a 60 Hz setting. By the engine's own pacing rule the "60" cap gives
  48 frames a second on a 144 Hz display and 50 on a 100 Hz one; nobody has seen a 100, 120 or 144 Hz display run it.
- Nothing has been tried on a real phone.

## The next day: one standard

Early on the evening of 7 December, after asking for far more detail in the cities, the owner went further:

> "Make only 30 fps only standard"

and two minutes later:

> "No need for 60 fps"

So the mode became a single standard. An agent made both tiers run a steady 30 frames a second and the owner's
decision moved the desktop frame budget from 12 ms to 20 ms (`bench/budgets.json` changes only on the owner's word). The 8 ms
it freed was meant for detail: the desktop tier draws farther and denser. Its own before-and-after pictures were
honest that the gain was hard to see; the detail that shows came later, from the building, street and ground kits.

Late that evening the owner added: "after you are done, remove 30 fps options". The pause card's "Frame rate" row (Auto, 60,
30) and its saved setting went out with the merge of that work at about 1 AM on 8 December. What stays is a switch in
the page address, `?fps=0`, that only the measuring scripts use, so a timed run still reads what a frame costs the
machine rather than the 33 ms the cap holds it to.

## What is left behind

- The frame-rate cap in `src/core/Engine.js` (`setFrameRate`), set to 30 by both quality tiers; `?fps=0|30` for
  measuring scripts only.
- `test/frame-rate.mjs`.
- `played-frame.mjs --route --fps=auto|60|30`, which reports the mode a drive ended in, when it dropped and how even
  the frames were: see [docs/CHECKS.md](../CHECKS.md).
