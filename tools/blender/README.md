# tools/blender: cars modelled in code

Each car is one Blender script that builds the model from numbers, saves a `.blend`, renders previews, exports a
`.glb` and checks it. Blender 5.3, headless. Run one Blender at a time. Nothing is edited by hand: the scripts are
the source, the `.blend` is an output.

```bash
blender -b --factory-startup -P tools/blender/cars/saloon.py -- --out tools/blender/out/saloon
blender -b --factory-startup -P tools/blender/cars/saloon.py -- --out tools/blender/out/saloon --no-render
blender -b --factory-startup -P tools/blender/cars/saloon.py -- --out tools/blender/out/saloon --views nose,wheel,cabin
blender -b --factory-startup -P tools/blender/cars/saloon.py -- --out tools/blender/out/saloon --beauty
```

| Flag | What |
|---|---|
| `--out dir` | output folder (git-ignored) |
| `--views a,b,c` | which previews to render instead of the five defaults |
| `--no-render`, `--no-export` | skip the previews, or the glb and its check |
| `--beauty` | also `saloon_beauty.png`: front three-quarter, Cycles on the Metal GPU, 64 samples, denoised |
| `--beauty-draft` | the same picture set-up with EEVEE (`saloon_beauty_draft.png`), to check framing and light |

Output: `saloon.blend`, `saloon_<view>.png` (1280x720, EEVEE), `saloon.glb`, `stats.json` (triangles per object,
bounding box, materials, extras, bytes). Views: `front34`, `rear34`, `side`, `front`, `top` (the defaults; side,
front, rear and top are orthographic) and the close-ups in `studio.CLOSE`: `nose`, `nose_low`, `tail`, `wheel`,
`cabin`, `lamp`, `taillamp`, `door`, `mirror`, `high34`, `rear_high`.

Then the game files (the engine loads them with `loadVehicleModel(type)`, `src/world/VehicleModel.js`):

```bash
blender -b tools/blender/out/saloon/saloon.blend -P tools/blender/export_game.py      # [-- --car <type>]
blender -b tools/blender/out/suv/suv.blend -P tools/blender/export_game.py -- --car crossover   # another type name
```

writes `samples/public/vehicles/<type>/hero.glb`, `mid.glb` (<= 16,000 triangles) and `far.glb` (<= 1,500, one mesh),
each checked and then meshopt-compressed by gltfpack (`npm ci` installs it; about a third of the size; positions, UVs,
names, materials and extras kept); add the type to `MODEL_CARS` in `tools/asset-registry.mjs` and run
`npm run catalog`. Variants of one script: a .blend per type, or one .blend with a root node per type.

A car may carry a fourth file for the car the player drives, `player.glb`: the same car built with its small parts and
finer rounds (`<car>.py --player`, which sets `FINE` in `lib/kit.py`; the saloon, crossover, coupe and pickup have one),
written by `export_game.py -- --car <type> --player` (that file only; at most 200,000 triangles). The desktop tier draws
it for the driven car and nothing else; traffic and phones draw the hero level, so a phone downloads no more for it. Name
the type in `PLAYER` (`samples/shared/city-car.js`) and end its `MODEL_CARS` line with `'player'`. `tools/checks/car-ab.mjs`
shows the car in the game against its older files and measures the frame (docs/CHECKS.md).

What such a level has beyond the hero: the body subdivided twice (the pickup: once), a wheel with a rounder, ridged
tyre, lugs over its shoulder, rounded spokes, sunk bolts, a drilled disc and a caliper with pistons (`wheel.fine_spec`),
tail lamps with cells, bulbs and a `Reverselight`, plate lamps, parking sensors, framed reflectors, tail pipes with a
second wall and a dark bore, finer wipers, handles, aerial and mirrors, and the atlas surfaces on its plastics, prisms and
leather (`cars/fine_detail.py` `materials()`). The builders are shared: a car's detail script says where the parts go.
Its measured size must be the hero's (`export_game.py` stops if they differ by more than 12 mm).

The two lower levels are built for their distance, not only collapsed (a collapse of the whole car dents the panels,
tears the lamps and leaves the wheels out of round):

- **Wheels** are made again from the wheel's own table (`wheel.build_level`): 24 segments with spokes, disc and
  caliper at mid, 10 segments with the rim as bright and dark wedges at far. Each right wheel part is its left twin.
- **The skin**: its grooves are closed and welded, each material's sheet is collapsed on its own (mirrored, its open
  edges pinned at mid, so outlines and lamp shapes stay; at far the paint and a livery panel are one sheet, so no
  gap opens between them), a point the collapse throws off the surface is put back on it (`onto`: the corner of a
  van's bumper stood 14 cm out at mid), and every corner takes its normal from the hero skin
  (`take_normals`), so a collapsed panel shades as the hero's does; on the mid level's paint the mean of the hero's
  normals within 8 cm, at far within 20 cm (`BROAD`), so a corner on a pressing, a closed shut line or a plate recess
  does not fold the panel (it put an X across a van's side and a crease up its rear doors). Rivets go.
- **Mid** (the engine draws it out to about 50 m, in one opaque draw): the shut lines come back as dark ribbons just
  over the skin (`<car>_shut_lines`); a red lamp cover becomes the lamp itself, amber or white where an indicator or a
  reverse lamp lies behind it; the clear covers go (the lamps behind show); the cabin is seat backs and headrests as
  boxes (`<car>_interior_mid`: behind the engine's opaque mid glass today, there for a see-through one).
- **Far**: a red cover becomes the tail lamp, a clear one takes its housing's colour and carries each head lamp and
  indicator behind it as a bright spot (`<car>_far_lamps`), glass and lenses get a backing so nothing shows through a gap, the mirrors, the grille and each bumper become one solid, a dark block fills the
  underside, the plates are one quad each, and what is too small to see (handles, wipers, aerial, interior) goes.

All eight cars at once, each Blender after the other: `tools/blender/build_cars.sh [build|export|views|all] [type ...]`
(`RUN=<wrapper>` for a shared machine's queue, `GLTFPACK=<path to gltfpack's cli.js>` where `node_modules` has none; the
`player.glb` of the four cars that have one is built and exported with it). `views` runs `level_views.py`: each level as the engine draws it, from
the views a driver has of another car, and both levels of a switch at the switch distance (`sw18`, `sw50`); look at
these before committing new model files.

## Files

| File | What |
|---|---|
| `cars/saloon.py` | entry point: materials, the body shell, the outlines cut into it, assembly, export |
| `cars/saloon_shape.py` | the saloon's numbers: dimensions, profile tables, `section(y)`, nose and tail rings. No Blender calls |
| `cars/saloon_detail.py` | lamp units, grille, intakes, plates, mirrors, handles, wipers, underside, cabin |
| `cars/fine_detail.py` | the driven car's level (`--player`): builders for the small parts and finer rounds, shared by the four cars that have one |
| `lib/loft.py` | `Curve` (monotone cubic through `(y, value)` points), `grid_mesh`, `lerp`, `smoothstep` |
| `lib/cut.py` | `View` and `Cutter`: cut outlines into a finished skin, groove the shut lines, keep the smooth normals |
| `lib/kit.py` | `FINE` and `fine(a, b)` (the level being built), materials from a table, small mesh builders, `Skin` (drop a view point onto the body) |
| `lib/wheel.py` | `build_wheel`: tyre, twin-spoke alloy, hub, bolts, cap, brake disc, caliper; `build_level`: the same wheel for the mid and far levels; `fine_spec`: for the driven car's level |
| `export_game.py` | the three game levels of a built car (above) |
| `level_views.py`, `build_cars.sh` | pictures of each level as the engine draws it; every car in one command |
| `part_cost.py` | triangles and exported vertices of each part of a built car (what a level's bytes follow) |
| `lib/studio.py` | `render_previews` (grey studio, EEVEE) and `render_beauty` (the one Cycles picture) |
| `lib/export.py` | `export_glb(path)`, `stats(glb, json)`, `check_contract(glb)` (reads the file back, raises on a broken rule) |

## The contract (what `samples/miami-drive/car-glb.js` relies on)

- Metres, +Y up, the car faces -Z, the lowest tyre point at y = 0, origin mid-wheelbase, centred left-right.
- One root node; its extras hold the measured `L, W, H, WB, track, wheelR, ohF` (mirrors, aerial and plates are
  left out of the measured size), and `trackRear` when the rear wheels sit at another track (duals, a wide rear):
  without it the rear track is `track`.
- Wheel nodes `WheelFrontL`, `WheelFrontR`, `WheelRearL`, `WheelRearR` (L at x < 0), no rotation, origin at the
  wheel centre, axle along local X; the tyre, rim and disc are children (they spin). A child whose name contains
  `BrakePad` steers but does not spin (the caliper). The wheel's radius is read from its parts' height.
- Materials by name: `Paint 1` (recoloured at run time), `Glass` (replaced by the loader's tinted glass: any
  material with "Glass" in its name is), `Headlight` and `Headlight Lens` (lit at night: every name that starts
  with `Headlight`), `Brakelight` (tail lamps; their box places the tail-light anchors), `Signallight`,
  `License` (the plates: UV 0..1 left to right as read from outside, the loader draws the registration).
  Named lamp areas: `Brakelight High` (the high stop lamp: lit with the brakes like every `Brakelight*`, left out
  of the tail-lamp box), `Reverselight` (the reverse lamp: where a car has one, the loader lights these when
  reversing; without, the inner third of each tail lamp). The wheel's `Tyre Tread`, `Tyre Wall` and `Brake Disc` carry UVs laid out as the
  engine's own wheel (`lib/wheel.py`), and the loader gives them the atlas tread, sidewall and disc.
  Free: `Trim Black`, `Gloss Black`, `Chrome`, `Lens`, `Lens Red` (the clear lamp covers, named without "Glass"
  on purpose), `Reflector`, `Tyre`, `Rim`, `Rim Dark`, `Caliper`, `Interior`, `Leather`, `Underbody`, and any other
  name (the pickup's `Badge`, `Rubber`, `Mesh`, `Bedliner`).
- A material can name its surface in the engine's vehicle atlas (`src/world/Vehicles.js`, drawn on the player's GPU,
  nothing downloaded): `tile=(t, per)` in the script's material table (`lib/kit.py` writes the custom properties
  `tile` and `per`, exported as the glTF material's extras). The tile repeats `per` times a metre, laid by each
  face's main axis, and brings its shade and its relief: 4 fluted lens, 5 prisms, 6 fabric, 7 plastic grain, 11
  sprayed liner, 12 ribbed rubber, 13 perforated mesh, 14 leather. A part under half a metre with a tile takes the
  sill's road dirt.
  No node may be named `*Emblem*` (the loader hides it).
- Materials are plain Principled settings (colour, metallic, roughness, coat, emission, alpha): no image
  textures and no procedural nodes, so everything survives the glTF export.
- Budget: 15,000 to 60,000 triangles in the file (the saloon is about 54,000; a wheel about 4,200).
- No real brand names, badges, logos or trademarked grille shapes, anywhere.

## How the saloon is built (Blender frame: x right, y forward, z up)

1. **A closed skin.** Half a shell is lofted from cross-sections (`section(y)`: 18 points from the bottom edge to
   the roof centre) at stations along y, mirrored and subdivided once, and the modifiers are applied. The top
   is the greenhouse over the deck (`over(tent, deck)`): the deck is bonnet, beltline and boot (`DECK_E`,
   `DECK_C`), the tent is windscreen, roof and rear screen (`TENT_C`, `TENT_RO`, `X_RO`). Nose and tail close by
   sliding the end section around a superellipse onto the centre plane (`end_ring`). Edge crease weights hold
   the shoulder crease, the sill and light-catcher, the bonnet ridges, the boot lip and the rear bumper shelf.
   There are no window openings at this stage.
2. **Outlines cut into the skin** (`cut_panels`, `lib/cut.py`). An outline is a polyline in a view (side, top,
   front, rear, or a corner view turned 40 degrees for the lamps). `Cutter.cut` cuts it into the faces that view
   sees; the faces inside change material, so glass, frit border, window trim and lamp covers are flush with
   the body by construction. Shut lines (doors, bonnet, boot, bumpers, fuel flap, glass roof, lamp and screen
   edges) are remembered and bevelled into real V grooves in one pass (`Cutter.groove`). Grille, intakes and
   the plate recess are holes. The cuts are made on the right half and mirrored; only the fuel flap is cut
   after. Glass and lamp covers are split off as their own objects. `Cutter.keep_normals` then gives every
   corner the normal the uncut skin had there, so the cuts do not show in the shading.
3. **Detail** (`saloon_detail.py`), placed by dropping view points onto the uncut skin (`kit.Skin`): lamp tubs
   with a light strip, projector modules and an amber strip behind the clear covers; grille and intake tubs
   with slats; tail lamps with a light bar; plates; boot strip, reflectors, exhaust tips and diffuser fins;
   mirrors, door handles in their recesses, wipers, roof aerial; floor and arch liners; the cabin (trim inside
   the pillars and roof, door cards with an armrest, dashboard, steering wheel, seats, parcel shelf).
4. **Wheels** (`lib/wheel.py`): everything from one `ALLOY_19` table.

To change the shape, edit the tables in `cars/saloon_shape.py` and rerun; judge the `side` render first. To move
a shut line, a window or a lamp, edit its outline function (`dlo_outline`, `door_outlines`, `bonnet_outline` in
`saloon.py`; `headlamp_outline`, `grille_half` and the like in `saloon_detail.py`).

Known limits: the cutter works on the mesh it is given, so a change to the stations or the nose rings can move a
vertex under a cut and leave a short break or a tick in a groove; look at the `nose`, `tail` and `door` views
after such a change. The top of the nose closes in a pole on the centre line, which shows as a slight pinch at
the front of the bonnet.
