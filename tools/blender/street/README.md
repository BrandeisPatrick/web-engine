# tools/blender/street: the street kit

A modelled kit of what stands between the kerb and the building line, and in lots and alleys, of a North American
city block: lamps, signals, signs, kerbside furniture, frontage, utility, service, boundaries, parking, and a few city
pieces for New York, Chicago, Miami and Atlanta. It is meant to replace the vertex-coloured shapes of
`src/world/Furniture.js` piece by piece (same type name, same frame, same size) and to add what the streets lack.

**Stage: the detail pass.** The first models gave the piece list, shapes, proportions, scale, origins and frames; the
detail pass adds the `near` level (`kit-near.glb`) and bakes wear into the vertex colours of near and mid. Scripts are
the source; nothing is edited by hand.

```bash
blender -b --factory-startup -P tools/blender/street/street_kit.py -- [--out dir] [--pictures dir] [--no-render] [--only lighting,signals] [--pieces cobra,hydrant] [--close cobra@8-9.2,hydrant]
```

One command rebuilds everything from nothing: it builds every piece at near, mid and far, exports
`tools/blender/out/street/kit-near.glb` and `kit.glb`, reads them back and checks the contract (`check_contract`; a
broken rule fails the command, exit code 1), writes the meshopt-compressed game files
`samples/public/street/kit-near.glb` and `kit.glb`, `stats.json`, `street.blend`, rewrites the piece table below, then
renders `sheet_<family>.png` (near, mid and far) and `scene_driver.png` / `scene_above.png` (near). `--only` builds a
few families and `--pieces` a few pieces (the game files go to `<out>/packed/` to be measured, no table); `--close`
renders a piece at near beside its mid and far levels, framed on a height band if given (`close_<piece>.png`; `piece!`
looks from behind, `close_<piece>_back.png`).

| File | What |
|---|---|
| `street_kit.py` | entry point: build, export, `check_contract`, game file, stats, this table |
| `kit.py` | materials, the piece registry (`@piece`), shape helpers on the roadside kit's `geo.Parts` |
| `poles.py` | lamps, signals, sign posts, plates and brackets, transit and kerb poles, utility poles |
| `furniture.py` | kerbside furniture and frontage pieces |
| `service.py` | utility cabinets, standpipe, service, boundaries, parking |
| `city.py` | New York, Chicago, Miami and Atlanta pieces |
| `wear.py` | the wear baked into the near and mid levels' vertex colours |
| `levels.py` | the levels' match: each level against the near level (seen colours, outline), and the colour matching |
| `sheets.py` | contact sheets, close-ups and the assembled block |

Each module starts with its dimension table: every figure with its source or rule of thumb. Already modelled
elsewhere and not repeated here: the signal controller cabinet, manhole cover and storm drain grate are in the
roadside kit (`tools/blender/roadside/street.py`, `samples/public/roadside/kit*.glb`); traffic cones, drums and
barriers the car knocks over are `src/world/LooseProps.js`; trees are `src/world/Vegetation.js`.

## The contract

**Frame.** Metres, +Y up, the game's frame (heading 0 faces -Z). A piece's front faces **-Z** (the bench seat, the
shelter opening, the signal lens, the meter screen), as in Furniture.js. A sign plate's readable face is **+Z**, as
`makePanelGeometry`. Lamps reach along **+X**; the mast arm is a unit length along +X; a sign post a unit height.
For a replaced type the frame, origin and size are exactly Furniture.js's, with one change: **nothing goes below
y = 0** (Furniture.js sinks lamp and pole bases 0.3 m to hide slopes; the placing code may sink a piece instead).

**Kinds** (the `kind` in each node's extras, checked):
- `free`: stands on y = 0 (the sidewalk top, or the road for `steamStack`), origin at the base's centre (a pole's axis).
- `module`: stands on y = 0, repeats along +X from 0 to `L` (its start post centred on x = 0; the next module's start
  post closes it; `fencePost` ends a run). Its street side faces -Z.
- `wall`: origin on the wall face at the ground, the piece in z <= 0 (the wall is at +Z).
- `mounted`: origin at the attachment point named in `at` (a signal head hangs from its hanger top; a pedestrian head
  and a push button are placed at their pole's axis at the sidewalk top).
- `unit`: scaled by code along `axis` (extents 0..1, or -0.5..0.5 centred).

**Nodes.** `kit-near.glb` holds `<piece>`, `kit.glb` holds `<piece>_mid` and `<piece>_far` (an underscore: three.js
drops dots from node names), one node each, at the origin, no transform, no children; its extras (the same on every
level): `kind`, `family`, `replaces`, `min`, `max` (the mid level's box), and `L`, `axis`, `at`, `city` where they
apply. A piece too small to matter past 80 m has no far node. The levels of a piece share origin and extents (near
within 3 cm of mid and the same height within 3 %, far within 6 cm and 5 %): small parts of the near level (a bolt
head, a photocell) may stand up to 3 cm outside the mid box.

**Levels** (one standard, 30 frames a second):
- `near`: the desktop tier close to the car (Roadside.js draws its own near level within 30 m), rich: bolted base
  plates, anchor nuts, handholes, seams, hinges, latches, screws, lips and gaskets, thin parts allowed. Each piece
  stays under the table's "Near target" (checked). A piece the detail pass has not reached yet is its mid builder
  with rounder members.
- `mid`: the desktop tier's middle distance and the phone tier's closest level. It must read as the real object from
  10 m: silhouette, main parts, right proportions; nothing thinner than about 3 cm where it would flicker.
- `far`: beyond about 80 m: tens of triangles (at most 140, the path-of-gold lamp), or nothing: the near level's
  outline and colours in the fewest faces (four-sided turned shapes, cards for thin bars, braces and pickets, single
  faces for lenses, windows and signs).

**The levels match** (checked, `levels.py`): a piece must not change colour or shape when the engine switches its
level. Each level is drawn over the near level's box from the front, the back, both sides and above (depth-tested,
256 samples across the box's longer side): what is hidden counts for nothing, what is seen counts by its area.
Against the near level, every material that covers 8 % of what is seen keeps its seen colour (lightness within 6 %,
hue within 0.03) and none appears or vanishes; the piece's seen mean colour keeps its lightness within 6 % (mid) or
8 % (far, which has no bake); the outline from the front and from the side (gaps under 0.4 m filled, so a railing's
outline is its panel) overlaps the near level's by 85 % (mid) or 75 % (far), and the covered area stays within x1.3
(mid) or x1.45 (far; a `Street Wire` card counts 15 %), so bars may thin out but the shape may not move. Left out: a
unit piece's view along its scaled axis, a view in which the near level is a sliver (a sign plate edge on), and the
colours of `SignFace` and `Street Wire`. At build time each mid and far level's colours are scaled per material (per
channel) to the near level's seen colour: that evens out the bake (many small near parts darken more than a few big
mid faces; the far level has none) and only that, since a gap past x0.45 .. x2.2 or a hue shift past 0.09 (a wrong
tint, a missing part) is left for the check to fail. `stats.json` keeps the figures per level (`match`: lightness
ratio, hue shift, and per view the outline overlap and the area ratio).

**Materials.** Twelve plain Principled materials by name, one per surface family: `Street Paint` (painted metal),
`Street Galv` (galvanised and bare steel, aluminium),
`Street Iron` (cast and wrought iron), `Street Concrete`, `Street Masonry` (brick and stone), `Street Timber`,
`Street Glass` (alpha 0.3), `Street Plastic`, `Street Rubber`, `Street Wire` (chain-link and mesh, alpha card),
`Street Foliage`, `Street Lens` (lamp lenses, signal lenses, screens; emissive, lit at night), plus the roadside
kit's `SignFace` (a blank plate the engine paints: uv 0..1 over the face read from its front; backs mirrored in u).
Base colour factors are white: **the colour is in the vertex colours** (`COLOR_0`, linear), each material's default
unless the builder tinted the faces, times the wear `wear.py` bakes into the near and mid levels: occlusion (parts
that shade each other, the ground under a standing piece, the wall behind a wall piece), dirt in concave corners,
edge wear on convex edges (paint, iron, timber, concrete), and dirt on the first 0.3 m above the ground (occlusion and
dirt scaled down at vertices on long edges, so a member with few rings does not darken along its length). Lenses, glass,
sign faces and wire are left alone. `Street Paint` and `Street Plastic` faces are the ones code may recolour per
instance (hydrant bonnets, bins, news boxes, chair frames, as Furniture.js's paint mask): multiply, do not replace,
or the wear goes with the colour.

**No texture sheet** (decided in the detail pass). A shared sheet (normal, occlusion / roughness / metal, maybe
colour) would cost 400 to 700 KB of pictures, half the kit's budget again, and every piece would need an unwrap whose
seams split vertices (a third more bytes for the geometry). What it would add at 3 to 30 m from a car, on objects a
few hundred pixels tall at most, is surface breakup; the engine already has that without UVs or pictures:
`applyPatches(material, [weathering({ ground: 'origin', grime: 0.3, chips: 0.25, dust: 0.2 })])`
(render/MaterialPatches.js: world-space mottling, roughness variation, dirt from each piece's origin, chips near the
camera). So the detail lives in the geometry and the vertex colours, and the kit's draw cost stays one material per
level. **UVs:** `SignFace` keeps uv 0..1 over the face read from its front (backs mirrored in u); `Street Wire` has
one unit per 70.7 mm chain-link diamond (u along the card, v up), so the roadside kit's `chainlink.png` (128 px, one
diamond, repeating) draws it as an alpha-tested card; every other face has uv (0, 0) (kept so every primitive has
`TEXCOORD_0`, as Roadside.js reads it; a constant splits no vertex and compresses to nothing).

**Budget.** The whole kit (both files) under **1.5 MB** of meshopt-compressed geometry; `street_kit.py` fails the
build past `DOWNLOAD` bytes. The near level comes to about 9 bytes a triangle (the build prints it): smooth-shaded
shared corners (chamfered edges with face-area weighted normals instead of split hard edges), constant UVs, 8-bit
normals and colours. Positions stay float (`-vpf`): gltfpack's integer positions would move a dequantising transform onto every node (the contract
has none) and save only about 7 %.

**No marks.** No brand names, logos, badges, lettering, agency colours or trade dress on any piece; plates and
panels are blank for the engine to paint.

## Changes in the detail pass

What code written against the first models' contract must know:
- New file `kit-near.glb` (nodes `<piece>`, the same extras as mid).
- `pedHead_far` and `pushButton_far` are new nodes (a box each; before, the two had no far level).
- The push button's sign plate now faces -Z, the pedestrian, with its SignFace uv read from -Z (it faced the pole).
- UVs: (0, 0) everywhere but `SignFace` and `Street Wire`; `Street Wire` uv is in chain-link diamonds (see Materials).
- The vertex colours carry baked wear (near and mid): recolouring code multiplies them.
- The piece table's triangle column is now near / mid / far.
- `payStation`: the solar panel lies on the sloped hood (it tilted the other way and cut into it); the piece's top is
  now y 1.63 (was 1.65).
- Middle level: chair legs and tree guard bars are 3 cm (were 2.5 and 2.4); railing pickets 3 cm at twice the pitch
  (`subwayRailing`, `subwayEntrance`, whose middle level drops from 1,594 to 1,014 triangles, `ornateRailing`); the
  newsstand's window is a recess with a dim inside (it was a dark face on a box); the tree grate's soil sits at y 0.01,
  just under the grate; the sidewalk shed gains joists and knee braces, the transit shelter its light box and mullions.
- Utility poles: the timber is coloured (silvered grey-brown with a dark foot; it was the material's default) at every
  level; the middle level loses the pin insulator that sat inside the pole (the middle wire of
  `FURNITURE_META.utilityPole` still meets the pole at y 10.4) and its braces are 12 mm (were 8). The telecom
  cabinet's middle level has two door leaves in place of its 8 mm door-gap line, the pad-mounted cabinet's gains them.
- Service: the crowd barrier's middle level has 6 bars of 3 cm (was 12 of 1.6 cm; the near level has the 12); the
  barricade's middle level gains the spreaders that tie the rails to the A-frame legs; one crate of `crateStack` is red
  at every level.
- Boundaries: the iron fence's middle level has 10 pickets of 3 cm (was 19 of 1.9 cm; the near level has the 19); the
  timber fence's rails sit flush with the post's face so the boards rest on them (they stood 4.5 cm behind); the hedge
  is shaded by height (dark at the foot, lighter on top) at every level.
- Chicago: the ornate railing's middle level has 5 rings of 3 cm bar at twice the pitch (were 10 of 1.6 cm; the near
  level has the 10, held to the rails by collars).
- Faces that were inside out: the palm ring's soil faced down at the middle and far levels (the ground showed through
  the ring) and the steam stack's open top could face either way (`lathe_up` in kit.py now orients every turned shape
  whose profile ends level or lower).
- Near targets raised where the detail needed them: `signPostSquare` 500 (its rows of holes), `signBladeBracket` 600,
  `loadingZonePole` 600, `utilityPoleTx` 4300 (the fuse cutout, arrester and leads), `fencePost` 400, `stallSign` 400.

## Changes in the levels pass

What code written against the detail pass must know:
- Material base colour factors are white, as the contract says (they were 0.8 grey, `e7e7e7`: the engine ignores
  them, but a plain GLTFLoader drew the kit 20 % dark).
- Mid and far colours are scaled at build time per material to the near level's seen colour (The levels match): the
  signal head's mid backplate and the A-frame's sides no longer differ, so the placing code need not rescale them.
- Mid level: the café chairs' seats and three back slats are timber with two square back posts (`cafeSet`,
  `cafeUmbrella`; the seat was paint); the A-frame has the near level's square frame round its boards; the sidewalk
  shed's deck, joists and parapet are its green-painted timber (they were 1.3 to 1.4 times lighter) and the transit
  shelter's bench seat timber; the bench has the near level's five seat and four back boards; the news box shows the
  paper behind its glass, the newsstand bands of goods in its window and one bar per magazine ledge; the tree grate
  its two rubber rings, the tree guard three hoops; the barricade white rails with orange stripe faces; the fence
  post its tension bar and rail end cup, the gate an eight-sided frame; the standpipe a wider Y body and the caps'
  chains; the pedestrian head a lens 0.31 x 0.35 m (as much as the near level's louvres leave seen); the brick
  planter wall a U of walls under a coping.
- Far level: most pieces are rebuilt as the near level's shape in few faces (see Levels); `pedHead_far` and
  `pushButton_far` have the housing, hood, lens and sign (they were a box each), `busStopPole_far` and
  `loadingZonePole_far` both sign faces (SignFace, uv 0..1 read from each side), the signal head its backplate (two
  faces, black with the yellow border as it reads from afar) and three lenses, the newsstand its goods, dim inside,
  boards and ledges, the café umbrella eight panels and chairs (the legs as an open box). Far budgets rose to fit
  (the table's triangles; 2,380 for all 77 pieces, were 1,409); nothing is decimated.
- Utility poles: the middle wire of `FURNITURE_META.utilityPole` (y 10.4 on the pole's axis) now runs into a post
  insulator on each face along Z, on a bracket from a band round the pole (near and mid; their tips at z +-0.25, so
  the box is 0.50 m deep, was 0.26); the telecom riser and the ground wire are at every level, the riser's cable at
  mid, pin insulators at far.
- Wear: edge wear is scaled down where a vertex's shortest edge is longer than 4 cm (the corner of a plain box turned
  whole faces pale).
- Pictures: family sheets have a far row, close-ups (`--close`) show near, mid and far.
- Not done: leaf cards or a finer silhouette for the shrubs and the hedge; a stair going down in the subway entrance's
  well (the piece stands on y = 0, as every `free` piece, and the placing code cuts the opening).

## Pieces

Generated by `street_kit.py` from the build (triangles as exported).

<!-- pieces -->
| Piece | Replaces | Size W x H x D (m) | Kind, origin, facing | Tris near / mid / far | Near target | Materials | Placement |
|---|---|---|---|---|---|---|---|
| `cobra` | `cobra` | 3.48 x 9.11 x 0.40 | free: on y = 0 at the base | 3350 / 220 / 44 | 4000 | Galv, Lens, Paint, Plastic | lighting; kerb, 0.6 m in; arm over the road |
| `cobraRes` | `cobraRes` | 2.78 x 7.71 x 0.40 | free: on y = 0 at the base | 3302 / 220 / 44 | 3500 | Galv, Lens, Paint, Plastic | lighting; kerb, 0.6 m in; arm over the road |
| `pathOfGold` | `pathOfGold` | 1.94 x 7.92 x 0.68 | free: on y = 0 at the base | 5279 / 810 / 138 | 6000 | Lens, Paint | lighting; kerb, 0.7 m in (ornate boulevards) |
| `doubleGlobe` | `doubleGlobe` | 1.70 x 5.24 x 0.46 | free: on y = 0 at the base | 3959 / 656 / 108 | 4000 | Iron, Lens | lighting; kerb; the crossarm runs along the kerb |
| `acorn` | `acorn` | 0.38 x 4.78 x 0.36 | free: on y = 0 at the base | 2109 / 250 / 34 | 3000 | Iron, Lens | lighting; plazas, parks, paths |
| `mastPole` | `mastPole` | 0.68 x 7.10 x 0.68 | free: on y = 0 at the base | 1370 / 210 / 26 | 3000 | Galv | signals; corner, 1 m behind the kerb; arm plate faces +X |
| `mastArm` | `mastArm` | 1.00 x 0.23 x 0.22 | unit: scaled along x | 116 / 36 / 16 | 600 | Galv | signals; on mastPole at (0.15, 6.3); scale X to the reach |
| `pedPole` | `pedPole` | 0.40 x 4.62 x 0.38 | free: on y = 0 at the base | 994 / 116 / 16 | 1500 | Galv | signals; corner, 0.6-1 m behind the kerb |
| `sigHead` | `sigHead` | 0.64 x 1.34 x 0.51 | mounted: the hanger top (the arm); the head hangs below | 2924 / 104 / 22 | 3000 | Galv, Lens, Paint, Plastic, Rubber | signals; hung under a mast arm or on a pedestal; faces -Z |
| `pedHead` | `pedHead` | 0.42 x 2.02 x 0.62 | mounted: the pole axis at the sidewalk top (head at 2.75 m, button at 1.05 m) | 1057 / 168 / 64 | 2500 | SignFace, Galv, Lens, Paint | signals; on a signal pole; faces -Z, across the crosswalk |
| `pushButton` | new | 0.16 x 0.45 x 0.22 | mounted: the pole axis at the sidewalk top (button at 1.05 m); a 0.07 m bracket reaches -Z to the pole face | 411 / 86 / 32 | 600 | SignFace, Galv, Lens, Paint | signals; on any pole; faces -Z |
| `signPost` | `signPost` | 0.06 x 1.00 x 0.06 | unit: scaled along y | 180 / 22 / 10 | 200 | Galv | signs; sidewalk, 0.6 m behind the kerb; scale Y to its height |
| `signPostSquare` | new | 0.05 x 1.00 x 0.05 | unit: scaled along y | 454 / 10 / - | 500 | Galv, Rubber | signs; as signPost (the common modern post); scale Y |
| `signPlate` | `makePanelGeometry (sign panels)` | 1.00 x 1.00 x 0.00 | unit: scaled along xy | 12 / 12 / 4 | 12 | SignFace, Galv | signs; scale X, Y to the sign |
| `signPlateOctagon` | new | 1.00 x 1.00 x 0.00 | unit: scaled along xy | 28 / 28 / 12 | 36 | SignFace, Galv | signs; stop sign; scale X, Y to 0.76 (across the flats) |
| `signBracket` | new | 0.07 x 0.33 x 0.09 | mounted: the post axis at the plate centre height | 218 / 104 / - | 300 | Galv | signs; on a post at the plate centre; the plate is at z +0.045 |
| `signBladeBracket` | new | 0.25 x 0.44 x 0.25 | mounted: the post axis at the post top | 592 / 92 / - | 600 | Galv | signs; on a post top: blades along X (y -0.30) and Z (y -0.08) |
| `busStopPole` | new | 0.64 x 3.00 x 0.15 | free: on y = 0 at the base | 1134 / 70 / 10 | 1200 | SignFace, Galv | signs; sidewalk at the stop, 0.6 m behind the kerb; flag faces +-Z |
| `loadingZonePole` | new | 0.45 x 2.75 x 0.08 | free: on y = 0 at the base | 559 / 46 / 10 | 600 | SignFace, Galv | signs; sidewalk, 0.6 m behind the kerb; plate faces +Z |
| `utilityPole` | `utilityPole` | 2.44 x 11.00 x 0.50 | free: on y = 0 at the base | 2694 / 424 / 76 | 3000 | Concrete, Galv, Plastic, Timber | utility; verge or sidewalk back; crossarm along X (across the line); wires: FURNITURE_META.utilityPole |
| `utilityPoleTx` | `utilityPoleTx` | 2.44 x 11.00 x 0.93 | free: on y = 0 at the base | 4528 / 524 / 96 | 4600 | Concrete, Galv, Plastic, Timber | utility; as utilityPole; transformer on +Z |
| `cabinetTelecom` | new | 1.10 x 1.48 x 0.55 | free: on y = 0 at the base | 994 / 52 / 20 | 1500 | Concrete, Galv, Paint | utility; back of the sidewalk or furniture zone; doors (-Z) out |
| `pedestalTelecom` | new | 0.30 x 0.95 x 0.30 | free: on y = 0 at the base | 139 / 20 / - | 400 | Galv, Paint | utility; verge or back of the sidewalk |
| `cabinetElectric` | new | 1.50 x 1.15 x 1.30 | free: on y = 0 at the base | 792 / 46 / 26 | 1200 | Concrete, Galv, Paint | utility; verge or lot edge on its pad; doors (-Z) to the access side |
| `standpipe` | new | 0.42 x 0.30 x 0.36 | wall: origin on the wall face, z <= 0 | 1182 / 202 / - | 1200 | Galv | utility; on a building wall beside the entrance |
| `hydrant` | `hydrant` | 0.48 x 0.89 x 0.40 | free: on y = 0 at the base | 2226 / 411 / - | 2500 | Paint | kerbside; furniture zone, 0.5-0.6 m behind the kerb face; pumper (-Z) to the street |
| `bollard` | `bollard` | 0.20 x 0.95 x 0.20 | free: on y = 0 at the base | 790 / 130 / - | 800 | Paint | kerbside; kerb line or building line, 1.5 m apart |
| `trashCan` | `trashCan` | 0.64 x 1.04 x 0.62 | free: on y = 0 at the base | 1794 / 264 / - | 2000 | Paint, Rubber | kerbside; furniture zone near corners and stops |
| `bench` | `bench` | 1.80 x 0.86 x 0.49 | free: on y = 0 at the base | 1126 / 180 / 38 | 2000 | Galv, Iron, Timber | kerbside; furniture zone, seat (-Z) to the sidewalk or the street |
| `bikeRack` | `bikeRack` | 0.65 x 1.11 x 0.06 | free: on y = 0 at the base | 816 / 208 / - | 900 | Galv | kerbside; furniture zone, ring across the kerb (X along it) |
| `bikeRackU` | new | 0.65 x 0.92 x 0.05 | free: on y = 0 at the base | 700 / 128 / - | 900 | Galv | kerbside; furniture zone, 0.9 m apart, U across the kerb or along it |
| `newsBox` | `newsBox` | 0.52 x 1.12 x 0.45 | free: on y = 0 at the base | 452 / 50 / - | 1200 | Galv, Glass, Paint, Plastic, Rubber | kerbside; furniture zone or against a wall; window (-Z) out |
| `mailbox` | `mailbox` | 0.54 x 1.27 x 0.50 | free: on y = 0 at the base | 734 / 76 / 48 | 1500 | Galv, Paint, Rubber | kerbside; furniture zone near a corner; slot (-Z) to the sidewalk (neutral colour, no marks) |
| `meter` | `meter` | 0.17 x 1.53 x 0.14 | free: on y = 0 at the base | 526 / 64 / - | 1000 | Glass, Lens, Paint, Rubber | kerbside; furniture zone, 0.6 m behind the kerb, one per stall; screen (-Z) to the sidewalk |
| `payStation` | new | 0.50 x 1.63 x 0.40 | free: on y = 0 at the base | 446 / 58 / 24 | 1200 | Galv, Glass, Lens, Paint, Rubber | kerbside; furniture zone, one per block face; screen (-Z) to the sidewalk |
| `shelter` | `shelter` | 4.20 x 2.68 x 1.47 | free: on y = 0 at the base | 2166 / 318 / 30 | 10000 | SignFace, Galv, Glass, Lens, Rubber | kerbside; at the stop, opening (-Z) to the kerb, 0.6 m behind it; glass in the piece (Street Glass) |
| `planter` | `planter` | 1.40 x 1.16 x 0.60 | free: on y = 0 at the base | 1096 / 88 / 22 | 1500 | Concrete, Foliage | kerbside; furniture zone or building line; long side along the kerb |
| `pot` | `pot` | 0.64 x 1.36 x 0.69 | free: on y = 0 at the base | 1458 / 214 / - | 1500 | Concrete, Foliage | frontage; building line, beside doors |
| `aframe` | `aframe` | 0.62 x 0.93 x 0.41 | free: on y = 0 at the base | 370 / 92 / - | 600 | Galv, Paint | frontage; building line or furniture zone; boards face +-Z |
| `cafeSet` | `cafeSet` | 1.74 x 0.90 x 0.68 | free: on y = 0 at the base | 2114 / 352 / - | 2500 | Galv, Iron, Paint, Timber | frontage; building line or café zone; chairs along X |
| `cafeUmbrella` | new | 2.70 x 2.50 x 2.70 | free: on y = 0 at the base | 2904 / 358 / 83 | 3500 | Galv, Iron, Paint, Plastic, Timber | frontage; café zone in front of a restaurant; table and two chairs under a 2.7 m umbrella |
| `newsstand` | new | 3.30 x 2.55 x 2.46 | free: on y = 0 at the base | 2150 / 210 / 46 | 12000 | SignFace, Galv, Paint, Plastic, Rubber | frontage; wide sidewalks near corners, 3 m clear of the kerb line; service window (-Z) to the sidewalk |
| `bikeDock` | new | 0.75 x 0.94 x 0.30 | module: 0 .. 0.75 along +X | 254 / 32 / - | 800 | Galv, Lens, Plastic, Rubber | frontage; a row along the kerb, docks every 0.75 m, heads (-Z) to the street |
| `bikeDockKiosk` | new | 0.60 x 2.27 x 0.39 | free: on y = 0 at the base | 364 / 36 / 22 | 1500 | SignFace, Galv, Glass, Lens, Paint | frontage; one per bike-share row, map panel (-Z) to the sidewalk |
| `treeGrate` | new | 1.22 x 0.02 x 1.22 | free: on y = 0 at the base | 302 / 86 / - | 600 | Concrete, Iron, Rubber | frontage; furniture zone, the tree at its centre; top flush with the sidewalk (15 mm proud) |
| `treeGuard` | new | 0.63 x 1.50 x 0.63 | free: on y = 0 at the base | 1328 / 296 / - | 1500 | Iron | frontage; on a tree grate, round the trunk |
| `dumpster` | new | 1.97 x 1.54 x 1.62 | free: on y = 0 at the base | 1320 / 80 / 42 | 2500 | Galv, Paint, Plastic | service; alleys, lots, behind buildings; lids up, front (-Z) to the truck |
| `wheeledBin` | new | 0.62 x 1.03 x 0.79 | free: on y = 0 at the base | 1004 / 136 / - | 1500 | Galv, Plastic, Rubber | service; kerb on collection day, behind buildings; lid hinge and wheels on +Z |
| `rubbishBags` | new | 1.09 x 0.78 x 0.55 | free: on y = 0 at the base | 1176 / 180 / - | 1500 | Plastic | service; kerb at night before collection, beside a wall |
| `pallet` | new | 1.22 x 0.12 x 1.02 | free: on y = 0 at the base | 630 / 150 / - | 800 | Timber | service; lots and alleys, flat or leaning on a wall |
| `crateStack` | new | 0.67 x 0.56 x 0.33 | free: on y = 0 at the base | 300 / 32 / - | 1200 | Plastic | service; alleys, loading docks, beside shop doors |
| `barricade` | new | 1.20 x 0.95 x 0.60 | free: on y = 0 at the base | 940 / 164 / - | 1000 | Galv, Plastic | service; road works, closed sidewalks; rails face +-Z |
| `crowdBarrier` | new | 2.35 x 1.09 x 0.60 | free: on y = 0 at the base | 824 / 156 / - | 1500 | Galv, Rubber | service; events, closed sidewalks, in a row along X (2.3 m apart) |
| `curbMailbox` | new | 0.17 x 1.26 x 0.49 | free: on y = 0 at the base | 392 / 60 / - | 900 | Galv, Paint, Timber | service; residential streets, 0.45 m behind the kerb by a house; door (-Z) to the street (neutral colours, no marks) |
| `fenceChainlink` | new | 3.08 x 1.86 x 0.06 | module: 0 .. 3.05 along +X | 274 / 38 / 20 | 600 | Concrete, Galv, Wire | boundaries; property lines, lots; repeats along +X, start post at x = 0 |
| `fencePost` | new | 0.11 x 1.92 x 0.08 | free: on y = 0 at the base | 392 / 92 / - | 400 | Concrete, Galv | boundaries; the last post of a fence run, and beside gates |
| `fenceGate` | new | 1.15 x 1.78 x 0.06 | mounted: the hinge post's axis at the ground; the leaf spans x 0..1.22, 40 mm above the ground | 388 / 80 / 28 | 600 | Galv, Wire | boundaries; between two fence posts 1.22 m apart, hinge at x = 0; swings about the hinge post |
| `fenceIron` | new | 2.45 x 1.70 x 0.08 | module: 0 .. 2.44 along +X | 1208 / 274 / 38 | 2500 | Iron | boundaries; front yards, parks, lots; repeats along +X |
| `fenceTimber` | new | 2.48 x 1.88 x 0.10 | module: 0 .. 2.44 along +X | 974 / 238 / 38 | 1200 | Timber | boundaries; back yards, alleys; boards (-Z) face out |
| `lowWall` | new | 2.00 x 0.60 x 0.36 | module: 0 .. 2.0 along +X | 112 / 22 / 22 | 400 | Concrete | boundaries; frontage and lot edges; repeats along +X |
| `hedge` | new | 2.00 x 1.05 x 0.78 | module: 0 .. 2.0 along +X | 1146 / 140 / 28 | 1500 | Foliage | boundaries; frontage, lot edges; repeats along +X |
| `wheelStop` | new | 1.83 x 0.13 x 0.23 | free: on y = 0 at the base | 88 / 12 / - | 200 | Concrete, Galv | parking; stall head, 0.6-0.9 m from the stall end, along X |
| `lotLight` | new | 1.43 x 7.60 x 0.72 | free: on y = 0 at the base | 806 / 64 / 48 | 2000 | Concrete, Galv, Lens, Paint | parking; lot islands, every 25-30 m; head reaches +X |
| `ticketMachine` | new | 0.52 x 1.40 x 0.44 | free: on y = 0 at the base | 546 / 36 / - | 1200 | Galv, Lens, Paint, Plastic, Rubber | parking; lot entry island, at the driver's window; front (-Z) to the lane |
| `barrierArm` | new | 3.37 x 1.00 x 0.36 | free: on y = 0 at the base | 774 / 66 / 22 | 800 | Galv, Paint, Rubber | parking; lot entry and exit; boom along +X over the lane |
| `stallSign` | new | 0.30 x 2.10 x 0.07 | free: on y = 0 at the base | 384 / 34 / - | 400 | SignFace, Galv | parking; stall head, plate (+Z) to the stall |
| `sidewalkShed` | new | 3.10 x 4.27 x 3.00 | module: 0 .. 3.05 along +X | 1174 / 120 / 82 | 4000 | Galv, Lens, Paint, Timber | city; New York: over the sidewalk in front of a building under works; building face at z = 0, kerb side z = -3.0; repeats along +X |
| `steamStack` | new | 1.10 x 3.00 x 1.07 | free: on y = 0 at the base | 1018 / 292 / 66 | 1200 | Plastic, Rubber | city; New York: in the road over a vent, or the parking lane |
| `subwayRailing` | new | 1.57 x 1.07 x 0.05 | module: 0 .. 1.52 along +X | 536 / 104 / 60 | 1200 | Iron | city; New York: round a stair opening; repeats along +X |
| `subwayEntrance` | new | 2.32 x 2.80 x 5.70 | free: on y = 0 at the base | 5136 / 1014 / 342 | 6000 | SignFace, Galv, Iron, Lens, Rubber | city; New York: wide sidewalks, the open end (-Z) facing along the sidewalk; code cuts the opening |
| `medianPlanter` | new | 6.00 x 0.90 x 1.50 | free: on y = 0 at the base | 2928 / 276 / 50 | 3000 | Concrete, Foliage | city; Chicago: boulevard medians, long side along the road |
| `ornateRailing` | new | 2.48 x 1.22 x 0.09 | module: 0 .. 2.4 along +X | 2104 / 406 / 91 | 3000 | Iron | city; Chicago: parks, bridges, riverwalk edges; repeats along +X |
| `palmRing` | new | 1.96 x 0.50 x 1.96 | free: on y = 0 at the base | 944 / 192 / 40 | 1200 | Concrete | city; Miami: round a palm on wide sidewalks and medians |
| `coralWall` | new | 2.00 x 0.76 x 0.40 | module: 0 .. 2.0 along +X | 422 / 22 / 22 | 1500 | Concrete, Masonry | city; Miami: front gardens, lots; repeats along +X |
| `pastelBench` | new | 1.90 x 0.84 x 0.47 | free: on y = 0 at the base | 648 / 116 / 66 | 1500 | Concrete, Galv, Paint | city; Miami: promenades and stops; seat (-Z) to the view |
| `brickPlanterWall` | new | 2.41 x 0.96 x 0.92 | module: 0 .. 2.4 along +X | 1822 / 128 / 60 | 2500 | Concrete, Foliage, Masonry | city; Atlanta: downtown sidewalks, along the building line or kerb; repeats along +X |
| `transitShelter` | new | 6.00 x 3.05 x 2.00 | free: on y = 0 at the base | 3266 / 338 / 94 | 12000 | SignFace, Galv, Glass, Lens, Rubber, Timber | city; Atlanta: rapid-bus stops, opening (-Z) to the kerb |
<!-- /pieces -->

## Cost

<!-- cost -->
100 m of one dressed downtown sidewalk with a signalised corner (83 pieces: 3 cobra, 1 mastPole, 1 mastArm, 3 sigHead, 1 pedPole, 3 pedHead, 5 signPost, 5 signPlate, 5 signBracket, 1 signBladeBracket, 1 busStopPole, 1 shelter, 1 hydrant, 2 trashCan, 2 bench, 3 bikeRackU, 2 newsBox, 1 mailbox, 12 meter, 1 payStation, 2 planter, 3 pot, 2 aframe, 2 cafeSet, 8 treeGrate, 3 treeGuard, 1 cabinetTelecom, 1 standpipe, 4 bollard, 2 wheeledBin, 1 rubbishBags):

| Level | Triangles |
|---|---|
| near | 75,431 |
| mid | 10,201 |
| far | 770 |

Both sides of a street in a 100 m near ring double these: about 150,862 triangles at near, 4% of a desktop city view's 3.5 million, so the near ring's length is a real budget choice for the placing code (Roadside.js draws its near level within 30 m). Batched as Roadside.js draws its kit, the cost in draw calls is about one per material and level, not one per piece.
<!-- /cost -->
