# tools/blender: cars modelled in code

Each car is one Blender script that builds the model from numbers, saves a `.blend` (modifiers live), renders
previews, exports a `.glb` and checks it. Blender 5.3, headless, EEVEE only. Run one Blender at a time.

```bash
blender -b --factory-startup -P tools/blender/cars/saloon.py -- --out tools/blender/out/saloon
blender -b --factory-startup -P tools/blender/cars/saloon.py -- --out tools/blender/out/saloon --no-render
```

Output (git-ignored): `saloon.blend`, `saloon_{front34,rear34,side,front,top}.png` (1280x720; side, front and
top orthographic), `saloon.glb`, `stats.json` (triangles per object, bounding box, materials, extras, bytes).

## Files

| File | What |
|---|---|
| `lib/loft.py` | `Curve` (monotone cubic through `(y, value)` points), `grid_mesh`, `lathe`, `lerp`, `smoothstep` |
| `lib/studio.py` | `render_previews(out_dir, name)`: grey floor and sky, key / fill / rim / top area lights |
| `lib/export.py` | `export_glb(path)`, `stats(glb, json)`, `check_contract(glb)` (reads the file back, raises on a broken rule) |
| `cars/saloon.py` | the executive saloon: dimensions and profile tables at the top, one function per part |

## The contract (what `samples/miami-drive/car-glb.js` relies on)

- Metres, +Y up, the car faces -Z, the lowest tyre point at y = 0, origin mid-wheelbase, centred left-right.
- One root node; its extras hold the measured `L, W, H, WB, track, wheelR, ohF`.
- Wheel nodes `WheelFrontL`, `WheelFrontR`, `WheelRearL`, `WheelRearR` (L at x < 0), no rotation, origin at the
  wheel centre, axle along local X; the tyre, rim and disc are children (they spin). A child whose name contains
  `BrakePad` steers but does not spin (the caliper). The wheel's radius is read from its parts' height.
- Materials by name: `Paint 1` (recoloured at run time), `Glass`, `Headlight`, `Brakelight` (tail lamps; their box
  places the tail-light anchors), `Signallight`, `License`. Free: `Trim Black`, `Chrome`, `Tyre`, `Rim`, `Brake`,
  `Interior`, `Underbody`. No node may be named `*Emblem*` (the loader hides it).
- Budget: 15,000 to 60,000 triangles in the file (initial model ~26k; wheels ~2.2k each).
- No real brand names, badges, logos or trademarked grille shapes, anywhere.

## How the saloon is built (Blender frame: x right, y forward, z up)

- **Body shell** (`saloon_body`): half a shell lofted from cross-sections (`section(y)`, 15 rows from the bottom
  edge to the roof centre) at stations along y, with Mirror and Subdivision (level 1) modifiers. The top is
  `max(deck, tent)`: the deck (bonnet, beltline, boot: `DECK_E`, `DECK_C`) and the greenhouse tent (`TENT_C`,
  `TENT_RO`, `X_RO`) meet at the cowl and the rear screen base, found by `find_openings()`. Nose and tail close
  by sliding the end section around a superellipse onto the centre plane (`end_ring`). Window openings are faces
  removed between rows (`R_BELT`..`R_RO` side glass, `R_RI`..`R_TOP` screens); every open edge gets an inward
  flange (black at the windows, paint at the arches and sill). The B-pillar band is `Trim Black` faces.
- **Glass**: patches sampled from the same rows, set 6 mm inside the opening. **Lamps, grille, intakes**:
  outlines in the front / rear view projected onto the evaluated shell (`projected_patch`). Plates, mirrors,
  underbody and interior are simple blocks. **Wheels** (`build_wheel`): lathed tyre, rim and disc, ten spokes.

To change the shape, edit the tables at the top of `cars/saloon.py` and rerun; judge the `side` render first.
