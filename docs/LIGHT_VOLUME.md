# Stored light for baked regions

**Experimental lighting, 16 December 2026.** The design note of `src/render/LightVolume.js` and
`tools/checks/light-bake.mjs`: what is stored, how the game reads it, what is proved and what is not. It is a trial
inside the pilot (docs/PILOT.md): only in Atlanta, only inside the Peachtree and Connector boxes, and only with `?pilot&light`,
because it has not yet passed its check against the traced reference ("Where it stands" below). `?pilot` alone is
the pilot with the engine's own light.

## Why

`tools/checks/light-ref.mjs` draws a view with its diffuse light traced (sun, sky, five bounces) beside the game's
frame. In the open the game's amounts are right (sun and sky on a flat plane within 4 % of the traced ones). In a
street they are not: the hemisphere light and the environment map give every surface the whole sky, and what a street
really gets from the sky is a fifth of that on the ground and a tenth on a wall. The game's indirect light over the
traced one, four views of the pilot region together:

| | shaded ground | under trees | shaded walls | foot of walls | undersides |
|---|---|---|---|---|---|
| noon | 4.8 | 4.9 | 5.9 | 6.6 | 8.5 |
| the city's hour (sun 3.8 degrees up) | 5.0 | 7.0 | 10 | 16 | 21 |

So shade is too bright, sun to shade on the ground is 3 to 1 where it should be 10 to 1, and the fill has the sky's
blue at noon where the true fill is warm sunlight off pavement and brick.

## What is stored

A box of the map gets a grid of points in the air: every `cell` metres in x and z, and `layers` heights at
`y0 + 0.25 + rise x (base^i - 1)` m, close together near the ground and far apart above the roofs.

| Tier | cell | heights | the Peachtree box (320 x 500 m) |
|---|---|---|---|
| desktop | 2 m | 8: 0.25, 1.25, 3.25, 7.25, 15.25, 31.25, 63.25, 127.25 m | 161 x 251 x 8 points |
| phone | 4 m | 5: 0.25, 2.25, 8.25, 26.25, 80.25 m | 81 x 126 x 5 points |

Each point holds 8 bytes, two RGBA8 texels of one 3D texture:

- **Sky seen, five numbers:** the share of the open sky's light that reaches a face looking up, and faces looking
  along +x, -x, +z and -z. A face looking down sees none; a face in between blends its sides by the squares of its
  normal and leans to up or down. Four numbers (a mean and a direction) were tried and were not enough: on side faces
  half the points were more than 7 % off and a tenth more than 27 %.
- **What the surroundings send back, three numbers:** the radiance of everything that is not sky, under the sky and
  under the sun at each of 25 hours from sunrise to sunset, reduced to three components (the hours' weights are in
  the region's header, one set for the whole box). A face gets it times the share of its view that is not sky. The
  sun's part also leans to one side by the hour (`1 + lean . n`, one vector per region and hour: at noon the bounce
  comes from the north side of the street and from below).

The bounce has one colour per region (the pilot's: red 1.04, green 1.00, blue 0.83 of its luminance; nine points in
ten are within 12 % of it). Lamps are not stored.

**How many components (the first question of the plan).** Traced at 4 000 points with 2 048 rays: with the hours'
curves exact, one radiance for all directions already misses the traced indirect light by 4.5 % (rms) on faces
looking up and 9 % on side faces. Reduced to components, faces up / sideways: one 6.0 / 15.4 %, two 5.7 / 14.0 %,
three 5.2 / 12.4 %, four 5.1 / 11.8 %, six 5.0 / 11.2 %. Three reach the 5 % asked for on the ground; on walls the
limit is the direction of the bounce, not the number of components. Time keys in place of components were worse per
byte, and 8 bits lose nothing.

**The sky's part is exact on the five faces.** A point beside a wall has half its view filled by that wall, so one
radiance for all directions gave the wall's own face too little (a tenth of such faces under 0.54 of the traced
light). The bake therefore sets each stored "sky seen" so that `seen + (1 - seen) x the point's bounce of the sky`
is exactly the sky light the tracer found on that face, its own bounce included. No byte more, and the same tenth
of faces rises to 0.74. What is left is the sun's bounce from the wrong side; a direction per point (3 bytes more,
a third texture read) would take walls from 16 to 13 % rms and is not built.

**Points inside things.** A point where a fifth of the rays first met a back face is inside a building: it takes
the mean of its neighbours in the air, beside it first, so a read beside a wall never mixes in "inside". A point
inside a deck or a canopy (one or two heights, air under and over it) takes the sky from the point above and the
rest from the point below.

## How the game reads it

`installLightVolumeChunks()` puts the code into three's light chunks before any material compiles, so every lit
built-in material has it: ground, facades, props, cars, trees, and the blended overlays (road cracks, patches,
stains), which read at their own place and so take the light of what is under them. Per lit pixel, inside a box:

- the read is half a cell off the surface along its normal (a wall reads the street's points) and 0.25 m up or
  down; trees read 2 m further, the air beside the crown: the grid cannot follow the inside of a crown;
- two trilinear reads (the two texels), then
  `irradiance = sky x (seen + (1 - seen) x back) + (1 - seen) x (1 + lean . n) x the sun's bounce`, where `sky` is
  the hemisphere light's sky colour plus the environment's light on a face looking up: it replaces the hemisphere
  light and the environment's diffuse part;
- the environment's mirror part stays where the mirrored ray would see sky and becomes the surroundings' radiance
  where it would not (the flaw of the reference pictures: windows and road sheen glowing in a shaded street);
- the facades' own stand-in for the street canyon (`world/Buildings.js`) is switched off there.

Outside every box the light is the engine's own; a box's edge blends over 32 m. Up to four boxes sit side by side in
the one texture, each with its own header, so a region can be baked again alone. The files are fetched at the first
played frame, after the loading screen, and only when the page asks for stored light; until they arrive the light
is the engine's own.

**Any hour.** The sky's part follows the hour's sky by itself. The sun's bounce is read from the 25 stored hours,
blended between the two nearest, every frame the clock moves. **Night:** lamps are the street's light then and they
are not in the store, so from sunset (`Atmosphere.darkness` 0.35) to night (0.9) the stored light fades out and the
night is the engine's own, pixel for pixel.

## The bake

`tools/checks/light-bake.mjs` (docs/CHECKS.md): `capture` takes the page's triangles as drawn, from stations 80 m
apart; `trace` runs `tools/checks/light-ref-trace.cpp` on the grid (256 rays a point, five bounces, each hit testing
the sun at 25 hours); `pack` writes the files. To bake a region again (after its streets, buildings or trees change):

```text
W=<a work folder>
tools/team/gpu-share.sh node tools/checks/light-bake.mjs capture $W/peachtree --box=130,60,450,560 --query="&pilot&clock=0"
for t in desktop mobile; do
  tools/team/cpu-run.sh nice -n 10 node tools/checks/light-bake.mjs trace $W/peachtree --tier=$t
  node tools/checks/light-bake.mjs pack $W/peachtree --tier=$t --name=peachtree --to=samples/public/atlanta/light
done
```

## Integrated preview

The detailed preview traces both tiers at 256 rays per point. Both capture tools disable camera
culling of trees so bounce and shadow rays can see the whole canopy. The Connector needs a
tighter vertical grid to separate the ground and the decks.

```sh
tools/team/gpu-share.sh node tools/checks/light-bake.mjs capture "$W/connector" --box=880,-40,1200,760 --query="&pilot=highway&clock=0" --step=140 --near=260
for t in desktop mobile; do
  cell=4
  if [ "$t" = mobile ]; then cell=8; fi
  tools/team/cpu-run.sh node tools/checks/light-bake.mjs trace "$W/connector" --tier="$t" --cell="$cell" --layers=9 --rise=22 --base=1.10 --rays=256
  node tools/checks/light-bake.mjs pack "$W/connector" --tier="$t" --name=connector --up=2.5 --to=samples/public/atlanta/light
done
```

The [noon study](stories/15-street-light.md) explains why the option stays off by default.
The observations below describe the earlier single-region prototype.

## Where it stands

**Proved.**

- The components question (above): three, in 8 bytes a point.
- The bake runs: the Peachtree box (0.16 km2, 5.47 million triangles from 24 stations) took 116 s to capture, 473 s
  to trace on the desktop grid (323 288 points, 224 542 of them in the air; 4.2 x 10^9 rays, 9 million a second on 8
  threads, under 0.5 GB) and 90 s on the phone grid (51 030 points). Packing takes seconds.
- Sizes: desktop 2.59 MB in the texture, 1.92 MB sent; phone 0.41 MB in the texture, 0.30 MB sent (gzip; the values
  carry the noise of 256 rays, about 5.9 bits each). The design page's estimate of 0.7 MB and 0.1 MB sent was wrong.
- The store against the bake's own traced light, all the indirect light of a face at an hour (printed by `pack`):
  desktop, faces up rms 4.4 % (half within 2.3 %), sideways 11.0 % (half within 6.1 %), down 29 %; phone 4.9 %,
  12.3 %, 31 %.
- The shader compiles on the desktop tier of `atlanta-drive/?pilot` (52 lit materials, no page error) and, with no
  data, draws today's picture.
- **One view held against the reference, with the first form of the store** (before "the sky's part is exact" and
  before the trees' longer read): `shops` at noon, indirect light over the traced one. Today, in that view: shaded
  ground 4.6, shaded walls 5.1, foot of walls 6.4. In the game with the store: ground in shade 1.08, ground under trees 0.89,
  open sunlit ground 1.03, undersides 0.89, shaded walls 0.83 (half the pixels under 0.67), foot of walls 0.67,
  trees 0.57. The store read on the CPU agrees with the shader (walls 0.87, ground 1.10) and the phone grid is close
  to the desktop's (walls 0.95, ground 1.11, under trees 0.99; undersides 1.08 against 0.90). No leak through a wall and no blotch was seen
  in that picture. So the ground was right and walls and trees were too dark; the two changes above answer that and
  are **not yet measured**. One frame of the page with them was seen (`shops`, noon, desktop): shaded walls dark but
  readable, the trees lit, nothing black; it was not held against the reference.
- The committed files were packed once more after that frame, with the deck rule: it changed 9 302 of the desktop
  store's 323 288 points (awnings, canopies and the like) and **has not been seen in any picture**.

**Not done.**

- The gate: the four views (`shops`, `cross`, `walk`, `tower-foot`) at noon and at the city's hour with the present
  store (A, B, V sheets and the table). The job was stopped as it started. The command:
  `GPU_LIMIT=1500 tools/team/gpu-share.sh node tools/checks/light-ref.mjs <out> --views=shops,walk,cross,tower-foot --today --tag=noon --query="&pilot&light&t=noon" --volume=samples/public/atlanta/light/peachtree --tier=desktop,mobile`
  (about 4 minutes a view), and the same without `&t=noon` and with `--tag=golden`. Stage 1's reports hold today's
  numbers for the same views.
- The phone tier in the page (`--quality=mobile`): never loaded with the store. No timing on either tier
  (`light-ref.mjs --time` is written and has never run). No real phone.
- Night and the box's edge: the fade and the blend are written and have not been looked at in a picture.
- "Without the flag nothing changes" has not been measured (`node tools/checks/perf-ab.mjs <base>` compares pictures
  and frame times of the bench views). What differs in the code a page without the flag runs: the facade shader's
  source has three lines under an `#ifdef` that is never defined, and `MapWorld` has the option's ten lines.
- The freeway box (x 880..1200, z -40..760; docs/PILOT.md): not captured, not baked. Its decks are the hard case for
  heights spaced this way: a deck's top must not read the point under the slab. Built for it and never run: a
  region's own heights (`trace --layers --base --rise`), its own vertical reach (`pack --up`), the deck rule in
  `pack`, and more than one box in the texture. To do: capture with `--box=880,-40,1200,760 --query="&pilot=highway"`,
  read `info.json`'s `ground` and `heights` to pick the heights (a guess: steps of 2.5 to 3 m up to 20 m, `--up`
  about one step), bake both tiers, add the region to `samples/atlanta-drive/dress.js`, trace `fw-under` and
  `fw-south-in`. It needs one more bake after the freeway's surface, barriers and bridges change.
- Lamps at night are not stored.

**Known faults.**

- Walls: the sun's bounce comes from one radiance for all directions, so a shaded wall beside sunlit pavement gets
  too little (after the sky fix, on the bake's own data: a tenth of such faces under 0.74 of the traced light). The
  cure, a direction per point, is measured in `tools/checks/light-study/walls2.mjs` (16 to 13 % rms) and not built.
- Faces looking down are 29 % off (rms); they are half a percent of the pixels of a street view.
- Trees: the reference itself is least sure here (leaf cards stop a ray by chance), and the 2 m longer read is a
  guess that has not been compared.
- The store is noisy (256 rays): no blotch showed in the one view, but the files compress badly. More rays or a
  filter in `pack` would shrink them.
- A box's heights start at its lowest ground, so on a slope the lowest layers are under the ground on the high side.
  The Peachtree box is flat (0.17 m); the freeway's cutting is not.
- `LightVolume.stats.fetched` counts the bytes the browser handed over: a dev server unpacks gzip on the way, so it
  showed the unpacked size.

## Beyond the pilot (the first design page's plan; nothing of it is built)

- **A whole city** would not be boxes side by side but one file per 128 m tile and tier, fetched by the tile streamer
  after the first frame and written into a 3D texture that follows the car and wraps around (position / spacing,
  repeat addressing, no index texture): 256 x 256 columns on the desktop (4.2 MB on the GPU, 512 m around the car),
  96 x 96 on a phone (0.37 MB). Until a tile's light lands: a coarse map of the sky seen at street level, one byte
  per 32 m (a few KB packed for Atlanta, which fits in what is left of a phone's first download).
- **What it would weigh, from the pilot box as measured:** 12 MB sent per km2 on the desktop and 1.9 MB on a phone,
  about three times the first estimate (4 to 5 MB and 0.7 MB), because the values are noisy. Filtering the bake or
  tracing more rays comes before any plan for a city.
- **Bake time, from the pilot box as measured:** about 50 minutes per km2 on this Mac's CPU at the desktop spacing
  (25 hours of the sun; the first estimate was 25 minutes at 12 hours). The map's 32 km2: about a day, offline.
- **Rejected:** light per vertex of the static meshes (a facade is a few large quads, instances share one vertex
  buffer, and trees, cars and loose props get nothing); a small network per pixel (a phone has 5 ms for the frame).
- **Asked for first and still open:** time the two texture reads on a real phone before more is built on them.

The study scripts behind the numbers are in `tools/checks/light-study/` (`curves*.mjs`: the components, from a
`trace --sample`; `walls*.mjs`: the direction of the bounce beside walls, from a bake; `gate.mjs` and `summary.mjs`:
tables from `light-ref.mjs` reports).
