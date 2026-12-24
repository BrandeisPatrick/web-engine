# Buildings: progress report

State of `claude/detail-buildings`, for the coordinating session. No traffic in any count. There is no GPU on the
machine that measured, so there are no frame times.

**Open problem: do not deploy yet.** In one of three Chicago runs the `bridge` and `lake` views came out one flat dark
colour. It looks like a non-finite value stuck in `ExposurePass`'s adapted luminance (`mix(prev, cur)` never recovers).
It has not been reproduced and its source is not found; the new pieces cannot be ruled out. A guard in
`src/render/passes/ExposurePass.js` would stop it sticking, not cure the source; that file is not this session's.

## What is new
The kit went from 161 to 221 pieces (3.9 MB, desktop only): curtain walls, lobbies and crowns on glass towers, spandrels in tall slots,
faces for ribbon offices, whole houses, alley walls, eight window designs, furnished balconies, roof terraces and plant.

## Draws and triangles (before, after)
| View | Draws | Triangles (M) |
|---|---|---|
| Chicago `el` | 266, 337 | 1.49, 2.04 |
| Chicago `bridge` | 247, 294 | 1.45, 1.79 |
| Chicago `lake` | 216, 256 | 1.47, 1.61 |
| Chicago street (300, -300) | 343, 396 | 2.73, 3.04 |
| Atlanta `downtown` | 331, 372 | 2.36, 2.59 |
| Atlanta `merge` | 326, 342 | 2.54, 2.55 |
| Atlanta `skyline` | 297, 323 | 2.09, 2.12 |

## Heap (budget 600 MB, `live-page.mjs` as corrected)
After: Chicago 264 to 287 MB. **Over budget:** Atlanta 586, 620 and 625 MB, Miami `brickell` 656 and `havana` 708 MB. The
"before" on this measure is still to be taken, so how much of it is new is not known yet.

## Outside this session's files
`samples/miami-drive/world.js`: one import and `kitMix: KIT_WEIGHTS` in the buildings' style (`kit-mix.js` beside it is new).
