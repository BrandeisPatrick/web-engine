# The missing kit

The owner asked for far more detail in the buildings, and the AI team built a Blender kit of shop fronts, window units,
cornices and fire escapes for the street walls. Most of those walls never drew it. Nothing flagged it for about five
hours of commits, with more kit work built on top, until an agent asked to make the buildings read better from the
driver's seat found the cause: one line that keyed the kit's plans wrongly.

## What the owner said

On the evening of 7 December:

> "all the assets need way much more details, like the map or the buildings needs way much more details. The assets we have right now is good, but it's definitely not suitable for a game. Like, it needs more details."

The owner said nothing about a kit. The kit was the orchestrator's answer for buildings: one model built the first shapes in
Blender, another detailed them, and a code agent placed them on the walls (see
[First model, then detail](07-first-model-then-detail.md)).

## What the AI did, in order

**It built and merged the kit.** The first commit (`148712b`) put frontages, window units, signs and awnings on the
street walls near the car. Quoins, downpipes, entrance lamps, roof plant, cornices, string courses, fire escapes and
a night New York variant followed (`734d3f0`, `aff4348`, `eb51365`, `4159e88`). Every check passed. The test
`test/building-kit.mjs` was green (11 of 11): it checks that the kit puts pieces where they belong and that building
with the kit off gives the same result as before.

**It passed every check, and the kit was mostly not drawing.** The engine builds buildings in district tiles, and it
streams in a finer "detail cell" for the walls near the car. Where several district tiles share one detail cell, the
kit's plan for that cell was stored under the cell's key (`c.cellKey`). Each tile that loaded replaced the plan of the
tile before it, so only one plan survived. The stoop colliders were dropped the same way. On most street walls the
kit was never drawn. Nobody saw it, because walls with no kit still looked like walls.

**It was found from the driver's seat.** A building agent was then asked to make the buildings read better from the driver's
seat: grime and colour variety in Atlanta, lit shop fronts in New York. It worked from pictures taken 1.2 m up in the
right-hand lane, and its own report (`feat/building-read`, 12 views) showed what the owner would see. In Atlanta a
grey brick front had red stripes down it. Its report gives the cause: they were the red building behind, seen through
window openings cut in the wall for kit window units that were never drawn. In New York the engine's plain
cornices and runs drew where the kit drew its own, so some trim was drawn twice and some not at all.

**It fixed the cause in one line.** `MapWorld._kitPlan` and `_detailDispose` now key each plan by the streamed detail
tile itself, not its cell key (`f959d4a`). Tiles that share a cell now keep their own plans and stoop colliders.

**The fix had a price.** With every tile drawing its kit, the kit drew two to three times as many pieces. Atlanta and
Chicago stayed under the 3.5 M triangle limit. Night New York's shop-row view went to 4.89 M at the kit's 300 m, and
3.86 M at 200 m. The agent first cut that city's kit to 150 m. The orchestrator did not keep the cut: it sent the agent
back to make far pieces use the lighter meshes the kit already had. Past 50 m every piece with a far mesh draws that
instead (a cornice costs 6 triangles, not 306), and the window units hand over to the engine's own. New York went
back to 300 m, and the worst view in each city is Atlanta's corner at 3.48 M, New York's avenue at 3.35 M and Chicago's
shop view at 3.27 M (`64cc0cd`, `a2a8954`, merged as `3a0fdd6`). The agent saw no pop in a slow drive past shop fronts.

A picture shows it: the same Atlanta street before and after the fix.

![Atlanta: before the plan-key fix on the left, after it on the right](pictures/atlanta-shop-kit-before-after.jpg)

On the left the walls have empty holes with the red building behind. On the right they have windows, sills, a fire
escape, awnings and shop fronts with piers.

## What came out

- The kit draws on every tile of a shared detail cell. `ENGINE.md` says so.
- The kit's cost became visible. `bench/budgets.json` had been measured while most plans were missing, so it
  understated the kit's cost by about 0.5 to 1.3 M triangles in Atlanta and Chicago. The agent said so and the next
  perf run will show the real figure.
- The agent changed nothing it was measured by: no golden pictures, tolerances or budgets.

## What is left behind

- No check guards this. `test/building-kit.mjs` does not build two tiles that share a detail cell, so putting the key
  back would pass all 11 checks. A coverage test (count street walls with and without the kit in a real city) is the
  obvious next step and has not been written. No count of walls with and without the kit exists, before or after: the
  bug was caught from pictures.
- The lesson: a kit that passes its own test but is never drawn in a real city is not done.
  Look at pictures from the driver's seat before calling a detail asset finished.
- The fix is pushed on `round/four-cities` (PR 44); nothing of it is merged into `main` yet.
