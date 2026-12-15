# Played on a phone: three sentences, five changes

**Status: the three phone fixes and the phone work after them were deployed to the shared preview on 8 December 2026
and recorded as metric attempt 43. Nothing was tested on a real phone.** One report from the same play, about the roads,
was still being fixed when this was written.

## What the owner said

On 8 December the owner played the shared preview on a phone and wrote three things, one after another:

> "On mobile there is a chance of accidental touch causing zoom In"

> "Delete the cam function cuz that cause issues"

> "Well, for mobile, we will have to tell user to horizontally use your phone."

## What the AI did

**Zoom first, in the orchestrator's own session.** Each report was small enough to fix in place, without a brief for an
agent. iPhone Safari ignores the page's `user-scalable=no`, so two thumbs on the touch controls could read as a pinch,
and two quick taps on one spot as a double-tap zoom. Commit 32f885a (09:12) makes the first `TouchControls` that is shown
cancel Safari's gesture events, any touchmove with more than one finger, and a touchend within 350 ms and 40 px of the
one before. The controls run on pointer events, which still arrive, so driving is unaffected; a quick tap somewhere
else, such as the pause button after lifting a thumb, still clicks. It sits in `src/input/TouchControls.js` and works
only while the controls are on screen.

**The camera switch removed.** Commit b54fbef (10:37) takes the camera switch out of the four cities: no CAM touch
button (the RST button moves into its corner), no C key, no gamepad Y, no help line. The cities keep one camera, the
chase view. The engine's default vehicle layout keeps `toggleCamera`, so other games built on it still have the
switch. The commit records only the owner's report that the switch "caused trouble".

**Phones told to turn sideways.** Commit 57eec13 (11:00) adds a `landscape` option to `GameShell`, which the four city
games set. On a touch screen held upright, a "Turn your phone sideways" notice covers everything, the loading screen
included, and play pauses under it; turned sideways, the notice goes and play resumes, unless the player had paused
before. It is never shown with `?bench=1`, so the measuring scripts are not blocked. Part 6 of `test/browser/shell.mjs`
checks it.

**The notice made the sideways phone worth looking at.** Once players were told to hold the phone sideways, the
sideways screen had to work. Two Opus agents took it from there, each on its own branch and worktree:

- `feat/phone-play`, merged at 11:57 (2a0e36b): two-column cards on short screens with Resume always in view; the HUD
  and touch controls kept clear of the notch; 44 px touch targets; RST under the pause button; fullscreen and a
  landscape lock on the start tap where the browser allows it (in practice Android); a "this game
  has sound" line; the city picker in one row. Part 7 of `test/browser/shell.mjs` checks four phone sizes.
- `perf/phone-budget`, merged at 12:06 (685ac74): every phone view under 1.3 M triangles. Atlanta's merge view went
  from 1.36 to 1.09 M (kerb faces and wheel stops drawn only where they are more than a pixel across, each shadow map
  drawing only the trees whose shadow can reach it, Atlanta's near tree set tighter), and the `piedmont-driver` view
  from 3.57 to 3.12 M. The same merge made the wall kit cast its shadow, on desktop and phones, for under 0.11 ms.

Each fix went to the shared preview the same day, and the whole set was recorded together as attempt 43 (12:28).

## What came out

Attempt 43 scored 168.7 against 165.3 for attempt 42, with the longest frame in play at 37.1 ms (36.4 before), no
hitches on the route drive, and 81 test suites passing (80 before). The kept download stayed at 28.6 MB. The score is
not the point of this story: the changes were to what a phone player meets, and the numbers show only that nothing on
the desktop route got worse.

**What was not verified.** No one used a real phone for any of this. The checks ran in headless Chrome at phone sizes
with touch emulated: the notice appears and resumes play, the cards fit at four phone sizes, the triangle counts are
under the budget. Whether the zoom guard stops a real iPhone Safari pinch, whether Android grants fullscreen and a
landscape lock on the start tap, and how the notch and the controls sit on a real screen are all untested. The only
real test so far is the owner's next play.

**One report not fixed yet.** In the same play the owner wrote "The road is not very flat. Sometimes also it looks flat,
but it's not very flat." A fix was in progress on its own branch (`fix/flat-roads`) and is expected to be the next
attempt; it is not part of this story's result.

## What is left behind

- The zoom guard in `src/input/TouchControls.js`, documented in `ENGINE.md`.
- `GameShell`'s `landscape` option and the phone layout rules in `ENGINE.md`; `test/browser/shell.mjs` parts 6 and 7.
- The camera switch gone from the four cities (`samples/shared/city-game.js`), still in the engine's `VehicleInput`.
- The same episode in the round's list of stories: [docs/stories](README.md).
