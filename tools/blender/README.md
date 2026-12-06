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

writes `samples/public/vehicles/<type>/hero.glb`, `mid.glb` (<= 10,000 triangles, no interior: objects named
`*interior*`; the plates are kept whole and each right wheel part is its left twin mirrored, so the plates survive and
the wheels stay round) and `far.glb` (<= 1,500, one mesh), each checked and then meshopt-compressed by gltfpack (`npm ci` installs it; about a third of
the size; positions, UVs, names, materials and extras kept); add the type to `MODEL_CARS` in `tools/asset-registry.mjs` and run
`npm run catalog`. Variants of one script: a .blend per type, or one .blend with a root node per type.

## Files

| File | What |
|---|---|
| `cars/saloon.py` | entry point: materials, the body shell, the outlines cut into it, assembly, export |
| `cars/saloon_shape.py` | the saloon's numbers: dimensions, profile tables, `section(y)`, nose and tail rings. No Blender calls |
| `cars/saloon_detail.py` | lamp units, grille, intakes, plates, mirrors, handles, wipers, underside, cabin |
| `lib/loft.py` | `Curve` (monotone cubic through `(y, value)` points), `grid_mesh`, `lerp`, `smoothstep` |
| `lib/cut.py` | `View` and `Cutter`: cut outlines into a finished skin, groove the shut lines, keep the smooth normals |
| `lib/kit.py` | materials from a table, small mesh builders, `Skin` (drop a view point onto the body) |
| `lib/wheel.py` | `build_wheel`: tyre, twin-spoke alloy, hub, bolts, cap, brake disc, caliper |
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
  Free: `Trim Black`, `Gloss Black`, `Chrome`, `Lens`, `Lens Red` (the clear lamp covers, named without "Glass"
  on purpose), `Reflector`, `Tyre`, `Rim`, `Rim Dark`, `Brake`, `Caliper`, `Interior`, `Leather`, `Underbody`.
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
