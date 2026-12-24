# Trees, planting and ground: what changed, in numbers

Before / after pictures of the pass that gave every city its own near trees, planting and grass (2026-12-24). All of it is on
the desktop tier; phones draw and download what they did. How it works: ENGINE.md, `VegPlants.js`, `Planting.js`,
`LawnBlades.js`; flags for a comparison: `?noplants`, `?noblades`.

Counted in headless Chrome without a GPU, in a small view (512 x 332), draws and triangles of all passes. No frame time was
measured. The Brickell and Chicago rows are one frame each, taken before the near trees shared their far level's shadow
(a few draws fewer since); New York and Atlanta are the most of six frames.

| View | Draws | Triangles (M) |
|---|---|---|
| Miami, Ocean Drive, dusk | 304 -> 313 | 2.71 -> 2.65 |
| Miami, Brickell, 15:00 | 333 -> 350 | 2.35 -> 2.16 |
| Chicago, East Randolph Street, morning | 251 -> 266 | 3.37 -> 1.96 |
| Chicago, Grant Park, morning | 326 -> 262 | 6.10 -> 2.57 |
| New York, Broadway, 14:00, the vegetation alone | 42 -> 30 | 1.14 -> 0.28 |
| Atlanta, park, the vegetation alone | 51 -> 45 | 1.33 -> 0.60 |

Miami's heap as the budget counts it, Ocean Drive: 407 MB before, 406 MB after. Download: 0.7 MB more in Miami, 0.6 MB in the
other three.

Leaves over leaves, one tree alone 9 m from the camera, without the depth test (the worst case; `__plants.overdraw()` on
`/dev/plants.html`): a covered pixel is shaded 2.9 to 4.5 times on a broadleaf tree near the camera, 22 to 35 % of that on
texels the leaf's alpha then drops; 1.6 to 1.8 times on a royal or a coconut palm, with nothing dropped (its leaflets are
geometry). The far level, past 48 m, shades 4.9 to 5.3 times and drops 60 %.
