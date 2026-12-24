# Buildings: report

`claude/detail-buildings`, for the coordinating session. No traffic in any count. The machine that measured has no GPU, so
there are no frame times; a frame-time check on a real M4 is still needed.

## What is new
The kit went from 161 to 221 pieces (3.9 MB, desktop only): curtain walls, lobbies and crowns on glass towers, spandrels in
tall slots, faces for ribbon offices, whole houses, alley walls, eight window designs, furnished balconies, roof
terraces and plant. Each city has its own weights (`samples/*/kit-mix.js`). The street with the kit off builds as before.

Before on the left, after on the right: `towers.jpg` and `houses.jpg` (the test street), `atlanta-downtown.jpg` (the bench
view: the change is small there).

## Counts (before, after)
Budget: 500 draws, 3.5 M triangles, 600 MB. "After" was taken before the last fix commit (a few pieces fewer since).

| View | Draws | Triangles (M) | Heap (MB) |
|---|---|---|---|
| Chicago `el` | 266, 337 | 1.49, 2.04 | 255, 280 |
| Chicago `bridge` | 247, 294 | 1.45, 1.79 | 264, 284 |
| Chicago `lake` | 216, 256 | 1.47, 1.61 | 247, 264 |
| Chicago street (300, -300) | 343, 396 | 2.73, 3.04 | 254, 272 |
| Atlanta `downtown` | 331, 372 | 2.36, 2.59 | 581, 586 |
| Atlanta `merge` | 326, 342 | 2.54, 2.55 | 613, 620 |
| Atlanta `skyline` | 297, 323 | 2.09, 2.12 | 620, 625 |
| Miami `brickell` | 285, 334 | 2.02, 2.43 | 641, 656 |
| Miami `havana` | 324, 366 | 2.58, 2.82 | 700, 708 |

Atlanta and Miami were over the heap budget before this branch. It adds 5 to 15 MB there and 17 to 25 MB in Chicago. The heap
grows from view to view as tiles load, so compare a view only with itself. One run each. New York was not opened.

## A dark frame that is not from this branch
Now and then a view comes out as one flat dark colour. The code from before this branch does it too (Chicago `el`), and with
the new pieces Chicago `bridge` and `lake` did in one run. The likely cause is a non-finite value stuck in `ExposurePass`'s adapted
luminance (`mix(prev, cur)` never recovers); that is read from the picture and the code, not caught in the act (363
frames watched without one). A guard in `src/render/passes/ExposurePass.js` should stop it sticking, not cure the source.
It can reach players, so someone who owns that file should look before the next deploy.

## Outside this session's files
`samples/miami-drive/world.js`: one import and `kitMix: KIT_WEIGHTS` in the buildings' style.

## Left to do
- Frame times on a real M4, and a look at the new pieces at night (New York).
- Miami's South Beach keeps its own builder and got none of the new pieces.
- Corner windows, garage ramps and driveways were not made.
