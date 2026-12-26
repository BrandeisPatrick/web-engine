# tools/blender/park: the park kit

The props of the walking demo's park corner, seen from 1 to 5 m: a lamp post, a bench, a timber fence, stones, a litter bin, a
fingerpost, mushrooms and leaves. Scripts are the source; nothing in the
kit is edited by hand or downloaded. (`gravel.py` is not part of the kit: it makes the path's gravel tile, its header says from what.)

```bash
python tools/blender/park/park_kit.py [--out dir] [--only lantern,bench] [--pictures dir] [--views bench,close-arm]
blender -b --factory-startup -P tools/blender/park/park_kit.py -- [the same]      # without a Python that has bpy
```

One command (Blender 5.3 or its `bpy` module, about ten seconds) paints the sheet, builds every piece at two levels, bakes the
wear, writes `samples/public/park/kit.glb` (meshopt, gltfpack), reads it back, checks the contract (a broken rule fails the
command) and rewrites the table below. `--only` builds some pieces and packs them to `<out>/packed`; `--pictures` renders the
previews of `views.py` (Cycles on two threads, 10 to 25 s each) and `contact.png`.

| File | What |
|---|---|
| `park_kit.py` | entry point: materials, build, export, pack, check, this table |
| `park_sheet.py` | the sheet, painted from noise: colour and normal, 1024 px, WebP |
| `shapes.py` | materials, the piece registry, timber and moulded bars, the last pass (wear, dust, rust, weighted normals) |
| `iron.py` | lamp post, bench, litter bin |
| `wood.py` | fence post, rails, fingerpost |
| `nature.py` | boulders, edging stones, pebbles, mushrooms, leaves |
| `views.py` | previews |

It borrows the street kit's shape helpers and its baked wear (`../street/kit.py`, `wear.py`) and `../roadside/geo.py`.

## The contract

**Frame.** Metres, +Y up, heading 0: a piece's front faces **-Z** (the bench's seat, the bin's opening, the lamp post's access
door). Origin at the ground's centre, nothing below y = 0. No node has a transform or children.

**Nodes.** `<piece>` (near) and, for the pieces with a middle level, `<piece>_mid`. Extras: `kind` (`free` stands on y = 0, `unit`
is scaled along x), `min`, `max`, and
- `lantern`: `lamp` [0, 3.2, 0], the light's centre, on the post's axis.
- `bench`: `seat` 0.45.
- `fencePost`: `rails` [0.45, 0.98], the heights of the rails' centre lines; the mortises for them are cut into its **+X and -X**
  sides, so a fence runs along the post's x. `rail_half` is a rail's half section (y, z).
- `fenceRailA`, `fenceRailB`: a unit rail, x from 0 to 1 on the x axis, centred on y = z = 0. Set scale.x to the length: post centre to
  post centre (it enters the mortises). Drawn for `nominal` 2.4 m, so grain and knots look right from 2 to 3 m.
- `boulderA/B/C`: `sink` [0.15, 0.30], the share of the height to bury; the underside is open.

**Materials** (names kept in the file):

| Material | Pictures | Notes |
|---|---|---|
| `Park Timber`, `Park Stone`, `Park Leaf` | the sheet: `map` and `normalMap` | same two pictures; `Park Leaf` is double-sided |
| `Park Iron`, `Park Steel`, `Park Brass` | none | dark base colour factors (iron 0.14 grey): 8-bit linear vertex colours are too coarse near black |
| `Park Glass` | none | the lantern's panes, blended: opacity 0.5 times the vertex alpha (dirt towards the bars) |
| `Park Bulb` | none | the lamp itself: emissive (1, 0.8, 0.52) x 2; raise `emissiveIntensity` at dusk |
| `Park Plain` | none | mushrooms, the white reflector under the lantern's roof |

**Vertex colours** (`COLOR_0`, linear, 8 bit, on every primitive) carry each surface's own colour, its variation and the baked wear
(occlusion, dirt in corners and at the foot, paler edges, dust, rust, moss). Drawn colour = base colour factor x vertex colour x
sheet. The sheet's colour picture is a multiplier with a mean of 0.6 (linear) per channel, so a piece drawn without its
pictures should have its vertex colours times 0.6. Alpha is 1 but on `Park Glass`.

**Other attributes.** `POSITION` float, `NORMAL` 8 bit, `TEXCOORD_0` float on the sheet's three materials only (timber and stone repeat
in u: the pictures need repeat wrapping, as the file says). No tangents. No text, logo or brand on any piece.

<!-- pieces -->
| Node | Triangles near / mid | Budget | Size W x H x D (m) | Materials |
|---|---|---|---|---|
| `lantern` | 8952 / 1738 | 9000 / 1800 | 0.64 x 3.59 x 0.38 | Brass, Bulb, Glass, Iron, Plain |
| `bench` | 8990 / 1772 | 9000 / 1800 | 1.81 x 0.90 x 0.77 | Brass, Iron, Steel, Stone, Timber |
| `litterBin` | 5904 / 1078 | 6000 / 1200 | 0.49 x 0.95 x 0.49 | Iron, Steel, Timber |
| `fencePost` | 1444 / 174 | 1600 / 320 | 0.21 x 1.25 x 0.21 | Timber |
| `fenceRailA` | 828 / 140 | 900 / 180 | 1.00 x 0.12 x 0.07 | Timber |
| `fenceRailB` | 892 / 140 | 900 / 180 | 1.00 x 0.12 x 0.06 | Timber |
| `signpost` | 2283 / - | 2500 / - | 1.23 x 2.30 x 0.29 | Steel, Timber |
| `boulderA` | 2439 / 490 | 2500 / 500 | 1.01 x 0.53 x 0.82 | Stone |
| `boulderB` | 2439 / 489 | 2500 / 500 | 0.89 x 0.64 x 0.97 | Stone |
| `boulderC` | 2440 / 489 | 2500 / 500 | 1.17 x 0.42 x 0.73 | Stone |
| `edgeA` | 244 / - | 250 / - | 0.24 x 0.12 x 0.12 | Stone |
| `edgeB` | 243 / - | 250 / - | 0.24 x 0.12 x 0.11 | Stone |
| `edgeC` | 244 / - | 250 / - | 0.27 x 0.12 x 0.13 | Stone |
| `pebbles` | 1470 / - | 1500 / - | 0.58 x 0.02 x 0.56 | Stone |
| `mushrooms` | 1234 / - | 1500 / - | 0.15 x 0.08 x 0.15 | Plain |
| `leaves` | 554 / - | 600 / - | 0.72 x 0.03 x 0.68 | Leaf |

`kit.glb`: 832,872 bytes, the sheet's two pictures included.
<!-- /pieces -->
