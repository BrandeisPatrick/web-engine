# tools/blender/street: the street kit

A modelled kit of what stands between the kerb and the building line, and in lots and alleys, of a North American
city block: lamps, signals, signs, kerbside furniture, frontage, utility, service, boundaries, parking, and a few city
pieces for New York, Chicago, Miami and Atlanta. It is meant to replace the vertex-coloured shapes of
`src/world/Furniture.js` piece by piece (same type name, same frame, same size) and to add what the streets lack.

This is the **first-model stage**: the piece list, shapes, proportions, scale, origins, frames, a level-of-detail
plan and a first export. The detail pass (bevels, fine geometry, a baked texture sheet, its UVs, the `near` level)
comes next. Scripts are the source; nothing is edited by hand.

```bash
blender -b --factory-startup -P tools/blender/street/street_kit.py -- [--out dir] [--pictures dir] [--no-render] [--only lighting,signals]
```

One command rebuilds everything from nothing: it builds every piece at mid and far, exports
`tools/blender/out/street/kit.glb`, reads it back and checks the contract (`check_contract`, raises on a broken rule),
writes the meshopt-compressed game file `samples/public/street/kit.glb`, `stats.json`, `street.blend`, rewrites the
piece table below, then renders `sheet_<family>.png` and `scene_driver.png` / `scene_above.png`. `--only` builds a
few families (no game file, no table) for quick looks.

| File | What |
|---|---|
| `street_kit.py` | entry point: build, export, `check_contract`, game file, stats, this table |
| `kit.py` | materials, the piece registry (`@piece`), shape helpers on the roadside kit's `geo.Parts` |
| `poles.py` | lamps, signals, sign posts, plates and brackets, transit and kerb poles, utility poles |
| `furniture.py` | kerbside furniture and frontage pieces |
| `service.py` | utility cabinets, standpipe, service, boundaries, parking |
| `city.py` | New York, Chicago, Miami and Atlanta pieces |
| `sheets.py` | contact sheets and the assembled block |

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

**Nodes.** `kit.glb` holds `<piece>_mid` and `<piece>_far` (an underscore: three.js drops dots from node names), one node each, at the origin, no transform, no children;
its extras: `kind`, `family`, `replaces`, `min`, `max` (the mid level's box, the same at every level), and `L`,
`axis`, `at`, `city` where they apply. A piece too small to matter past 80 m has no far node. The levels of a piece
share origin and extents (far within 6 cm of mid, the same height within 5 %).

**Levels** (one standard, 30 frames a second):
- `near`: the desktop tier close to the car, rich. Built by the detail pass (`kit-near.glb`, nodes `<piece>`); the
  targets are the table's "Near target" (a hydrant or bin 1,500 to 3,000, a bus shelter or newsstand up to 12,000,
  a lamp or signal assembly 3,000 to 6,000). Until then the builders fall back to mid for it.
- `mid`: the desktop tier's middle distance and the phone tier's closest level. It must read as the real object from
  10 m: silhouette, main parts, right proportions. Built now, about a quarter of near.
- `far`: beyond about 80 m: a handful of triangles, or nothing.

**Materials.** Twelve plain Principled materials by name, one per surface family, so the detail pass can map each to
a region of one shared sheet: `Street Paint` (painted metal), `Street Galv` (galvanised and bare steel, aluminium),
`Street Iron` (cast and wrought iron), `Street Concrete`, `Street Masonry` (brick and stone), `Street Timber`,
`Street Glass` (alpha 0.3), `Street Plastic`, `Street Rubber`, `Street Wire` (chain-link and mesh, alpha card),
`Street Foliage`, `Street Lens` (lamp lenses, signal lenses, screens; emissive, lit at night), plus the roadside
kit's `SignFace` (a blank plate the engine paints: uv 0..1 over the face read from its front; backs mirrored in u).
Base colour factors are white: **the colour is in the vertex colours** (`COLOR_0`, linear), each material's default
unless the builder tinted the faces. `Street Paint` and `Street Plastic` faces are the ones code may recolour per
instance (hydrant bonnets, bins, news boxes, chair frames, as Furniture.js's paint mask). UVs are placeholders
(1 m per unit, box-projected) except on `SignFace`.

**Budget.** The whole kit (all levels, near included) under **1.5 MB** of meshopt-compressed geometry. Now: mid and
far are 14,200 triangles in 363 KB (`kit.glb`), about 26 bytes a triangle (float positions, normals, UVs and vertex
colours on flat-shaded corners). The near targets add up to 154,000 triangles, so at that rate near alone would be
about 4 MB: the detail pass must bring near to about 8 bytes a triangle (smooth-shaded shared corners, quantised
positions and UVs, no vertex colours once the sheet carries the colour) or lower some targets. `street_kit.py` fails
the build past `DOWNLOAD` bytes.

**No marks.** No brand names, logos, badges, lettering, agency colours or trade dress on any piece; plates and
panels are blank for the engine to paint.

## Pieces

Generated by `street_kit.py` from the build (triangles as exported).

<!-- pieces -->
| Piece | Replaces | Size W x H x D (m) | Kind, origin, facing | Tris mid / far | Near target | Materials | Placement |
|---|---|---|---|---|---|---|---|
| `cobra` | `cobra` | 3.48 x 9.11 x 0.40 | free: on y = 0 at the base | 220 / 42 | 4000 | Galv, Lens, Paint | lighting; kerb, 0.6 m in; arm over the road |
| `cobraRes` | `cobraRes` | 2.78 x 7.71 x 0.40 | free: on y = 0 at the base | 220 / 42 | 3500 | Galv, Lens, Paint | lighting; kerb, 0.6 m in; arm over the road |
| `pathOfGold` | `pathOfGold` | 1.94 x 7.92 x 0.68 | free: on y = 0 at the base | 810 / 71 | 6000 | Lens, Paint | lighting; kerb, 0.7 m in (ornate boulevards) |
| `doubleGlobe` | `doubleGlobe` | 1.70 x 5.24 x 0.46 | free: on y = 0 at the base | 656 / 53 | 4000 | Iron, Lens | lighting; kerb; the crossarm runs along the kerb |
| `acorn` | `acorn` | 0.38 x 4.78 x 0.36 | free: on y = 0 at the base | 250 / 36 | 3000 | Iron, Lens | lighting; plazas, parks, paths |
| `mastPole` | `mastPole` | 0.68 x 7.10 x 0.68 | free: on y = 0 at the base | 210 / 26 | 3000 | Galv | signals; corner, 1 m behind the kerb; arm plate faces +X |
| `mastArm` | `mastArm` | 1.00 x 0.23 x 0.22 | unit: scaled along x | 36 / 16 | 600 | Galv | signals; on mastPole at (0.15, 6.3); scale X to the reach |
| `pedPole` | `pedPole` | 0.40 x 4.62 x 0.38 | free: on y = 0 at the base | 116 / 18 | 1500 | Galv | signals; corner, 0.6-1 m behind the kerb |
| `sigHead` | `sigHead` | 0.64 x 1.34 x 0.51 | mounted: the hanger top (the arm); the head hangs below | 104 / 12 | 3000 | Lens, Paint, Plastic | signals; hung under a mast arm or on a pedestal; faces -Z |
| `pedHead` | `pedHead` | 0.42 x 2.02 x 0.62 | mounted: the pole axis at the sidewalk top (head at 2.75 m, button at 1.05 m) | 126 / - | 2500 | SignFace, Galv, Lens, Paint | signals; on a signal pole; faces -Z, across the crosswalk |
| `pushButton` | new | 0.15 x 0.44 x 0.22 | mounted: the pole axis at the sidewalk top (button at 1.05 m); a 0.07 m bracket reaches -Z to the pole face | 64 / - | 600 | SignFace, Galv, Paint | signals; on any pole; faces -Z |
| `signPost` | `signPost` | 0.06 x 1.00 x 0.06 | unit: scaled along y | 22 / 10 | 200 | Galv | signs; sidewalk, 0.6 m behind the kerb; scale Y to its height |
| `signPostSquare` | new | 0.05 x 1.00 x 0.05 | unit: scaled along y | 10 / - | 200 | Galv | signs; as signPost (the common modern post); scale Y |
| `signPlate` | `makePanelGeometry (sign panels)` | 1.00 x 1.00 x 0.00 | unit: scaled along xy | 12 / 4 | 12 | SignFace, Galv | signs; scale X, Y to the sign |
| `signPlateOctagon` | new | 1.00 x 1.00 x 0.00 | unit: scaled along xy | 28 / 12 | 36 | SignFace, Galv | signs; stop sign; scale X, Y to 0.76 (across the flats) |
| `signBracket` | new | 0.07 x 0.33 x 0.08 | mounted: the post axis at the plate centre height | 80 / - | 300 | Galv | signs; on a post at the plate centre; the plate is at z +0.045 |
| `signBladeBracket` | new | 0.25 x 0.44 x 0.25 | mounted: the post axis at the post top | 92 / - | 400 | Galv | signs; on a post top: blades along X (y -0.30) and Z (y -0.08) |
| `busStopPole` | new | 0.64 x 3.00 x 0.15 | free: on y = 0 at the base | 70 / 12 | 1200 | SignFace, Galv | signs; sidewalk at the stop, 0.6 m behind the kerb; flag faces +-Z |
| `loadingZonePole` | new | 0.45 x 2.75 x 0.08 | free: on y = 0 at the base | 46 / 12 | 400 | SignFace, Galv | signs; sidewalk, 0.6 m behind the kerb; plate faces +Z |
| `utilityPole` | `utilityPole` | 2.44 x 11.00 x 0.26 | free: on y = 0 at the base | 256 / 25 | 3000 | Concrete, Galv, Timber | utility; verge or sidewalk back; crossarm along X (across the line); wires: FURNITURE_META.utilityPole |
| `utilityPoleTx` | `utilityPoleTx` | 2.44 x 11.00 x 0.81 | free: on y = 0 at the base | 356 / 53 | 3800 | Concrete, Galv, Timber | utility; as utilityPole; transformer on +Z |
| `cabinetTelecom` | new | 1.10 x 1.48 x 0.55 | free: on y = 0 at the base | 42 / 20 | 1500 | Concrete, Paint | utility; back of the sidewalk or furniture zone; doors (-Z) out |
| `pedestalTelecom` | new | 0.30 x 0.95 x 0.30 | free: on y = 0 at the base | 20 / - | 400 | Paint | utility; verge or back of the sidewalk |
| `cabinetElectric` | new | 1.50 x 1.15 x 1.30 | free: on y = 0 at the base | 26 / 26 | 1200 | Concrete, Paint | utility; verge or lot edge on its pad; doors (-Z) to the access side |
| `standpipe` | new | 0.42 x 0.30 x 0.36 | wall: origin on the wall face, z <= 0 | 166 / - | 1200 | Galv | utility; on a building wall beside the entrance |
| `hydrant` | `hydrant` | 0.48 x 0.89 x 0.40 | free: on y = 0 at the base | 411 / - | 2500 | Paint | kerbside; furniture zone, 0.5-0.6 m behind the kerb face; pumper (-Z) to the street |
| `bollard` | `bollard` | 0.20 x 0.95 x 0.20 | free: on y = 0 at the base | 130 / - | 800 | Paint | kerbside; kerb line or building line, 1.5 m apart |
| `trashCan` | `trashCan` | 0.64 x 1.04 x 0.62 | free: on y = 0 at the base | 264 / - | 2000 | Paint, Rubber | kerbside; furniture zone near corners and stops |
| `bench` | `bench` | 1.80 x 0.86 x 0.51 | free: on y = 0 at the base | 132 / 22 | 2000 | Iron, Timber | kerbside; furniture zone, seat (-Z) to the sidewalk or the street |
| `bikeRack` | `bikeRack` | 0.65 x 1.11 x 0.06 | free: on y = 0 at the base | 208 / - | 900 | Galv | kerbside; furniture zone, ring across the kerb (X along it) |
| `bikeRackU` | new | 0.65 x 0.92 x 0.05 | free: on y = 0 at the base | 128 / - | 900 | Galv | kerbside; furniture zone, 0.9 m apart, U across the kerb or along it |
| `newsBox` | `newsBox` | 0.52 x 1.12 x 0.45 | free: on y = 0 at the base | 48 / - | 1200 | Glass, Paint | kerbside; furniture zone or against a wall; window (-Z) out |
| `mailbox` | `mailbox` | 0.54 x 1.27 x 0.50 | free: on y = 0 at the base | 76 / 20 | 1500 | Paint, Rubber | kerbside; furniture zone near a corner; slot (-Z) to the sidewalk (neutral colour, no marks) |
| `meter` | `meter` | 0.17 x 1.53 x 0.14 | free: on y = 0 at the base | 64 / - | 1000 | Glass, Lens, Paint | kerbside; furniture zone, 0.6 m behind the kerb, one per stall; screen (-Z) to the sidewalk |
| `payStation` | new | 0.50 x 1.65 x 0.40 | free: on y = 0 at the base | 58 / 20 | 1200 | Glass, Lens, Paint, Rubber | kerbside; furniture zone, one per block face; screen (-Z) to the sidewalk |
| `shelter` | `shelter` | 4.20 x 2.68 x 1.47 | free: on y = 0 at the base | 164 / 30 | 10000 | SignFace, Galv, Glass, Lens | kerbside; at the stop, opening (-Z) to the kerb, 0.6 m behind it; glass in the piece (Street Glass) |
| `planter` | `planter` | 1.40 x 1.16 x 0.60 | free: on y = 0 at the base | 88 / 22 | 1500 | Concrete, Foliage | kerbside; furniture zone or building line; long side along the kerb |
| `pot` | `pot` | 0.64 x 1.36 x 0.69 | free: on y = 0 at the base | 214 / - | 1500 | Concrete, Foliage | frontage; building line, beside doors |
| `aframe` | `aframe` | 0.62 x 0.93 x 0.41 | free: on y = 0 at the base | 40 / - | 600 | Galv, Paint | frontage; building line or furniture zone; boards face +-Z |
| `cafeSet` | `cafeSet` | 1.72 x 0.91 x 0.68 | free: on y = 0 at the base | 264 / - | 2500 | Galv, Iron, Paint, Timber | frontage; building line or café zone; chairs along X |
| `cafeUmbrella` | new | 2.70 x 2.50 x 2.70 | free: on y = 0 at the base | 254 / 25 | 3500 | Galv, Iron, Paint, Plastic, Timber | frontage; café zone in front of a restaurant; table and two chairs under a 2.7 m umbrella |
| `newsstand` | new | 3.30 x 2.55 x 2.46 | free: on y = 0 at the base | 52 / 22 | 12000 | SignFace, Paint, Rubber | frontage; wide sidewalks near corners, 3 m clear of the kerb line; service window (-Z) to the sidewalk |
| `bikeDock` | new | 0.75 x 0.94 x 0.30 | module: 0 .. 0.75 along +X | 32 / - | 800 | Galv, Plastic | frontage; a row along the kerb, docks every 0.75 m, heads (-Z) to the street |
| `bikeDockKiosk` | new | 0.60 x 2.27 x 0.39 | free: on y = 0 at the base | 36 / 22 | 1500 | SignFace, Galv, Glass, Lens, Paint | frontage; one per bike-share row, map panel (-Z) to the sidewalk |
| `treeGrate` | new | 1.22 x 0.01 x 1.22 | free: on y = 0 at the base | 54 / - | 600 | Concrete, Iron | frontage; furniture zone, the tree at its centre; top flush with the sidewalk (15 mm proud) |
| `treeGuard` | new | 0.62 x 1.50 x 0.62 | free: on y = 0 at the base | 272 / - | 1500 | Iron | frontage; on a tree grate, round the trunk |
| `dumpster` | new | 1.97 x 1.54 x 1.62 | free: on y = 0 at the base | 80 / 35 | 2500 | Galv, Paint, Plastic | service; alleys, lots, behind buildings; lids up, front (-Z) to the truck |
| `wheeledBin` | new | 0.62 x 1.03 x 0.79 | free: on y = 0 at the base | 136 / - | 1500 | Galv, Plastic, Rubber | service; kerb on collection day, behind buildings; lid hinge and wheels on +Z |
| `rubbishBags` | new | 1.09 x 0.78 x 0.55 | free: on y = 0 at the base | 180 / - | 1500 | Plastic | service; kerb at night before collection, beside a wall |
| `pallet` | new | 1.22 x 0.12 x 1.02 | free: on y = 0 at the base | 150 / - | 800 | Timber | service; lots and alleys, flat or leaning on a wall |
| `crateStack` | new | 0.67 x 0.56 x 0.33 | free: on y = 0 at the base | 32 / - | 1200 | Plastic | service; alleys, loading docks, beside shop doors |
| `barricade` | new | 1.20 x 0.95 x 0.60 | free: on y = 0 at the base | 64 / - | 1000 | Plastic | service; road works, closed sidewalks; rails face +-Z |
| `crowdBarrier` | new | 2.35 x 1.09 x 0.60 | free: on y = 0 at the base | 204 / - | 1500 | Galv | service; events, closed sidewalks, in a row along X (2.3 m apart) |
| `fenceChainlink` | new | 3.08 x 1.86 x 0.06 | module: 0 .. 3.05 along +X | 38 / 20 | 600 | Galv, Wire | boundaries; property lines, lots; repeats along +X, start post at x = 0 |
| `fencePost` | new | 0.08 x 1.92 x 0.08 | free: on y = 0 at the base | 70 / - | 300 | Galv | boundaries; the last post of a fence run, and beside gates |
| `fenceGate` | new | 1.15 x 1.78 x 0.05 | mounted: the hinge post's axis at the ground; the leaf spans x 0..1.22, 40 mm above the ground | 64 / 28 | 600 | Galv, Wire | boundaries; between two fence posts 1.22 m apart, hinge at x = 0; swings about the hinge post |
| `fenceIron` | new | 2.45 x 1.70 x 0.08 | module: 0 .. 2.44 along +X | 454 / 38 | 2500 | Iron | boundaries; front yards, parks, lots; repeats along +X |
| `fenceTimber` | new | 2.48 x 1.88 x 0.10 | module: 0 .. 2.44 along +X | 238 / 38 | 1200 | Timber | boundaries; back yards, alleys; boards (-Z) face out |
| `lowWall` | new | 2.00 x 0.60 x 0.36 | module: 0 .. 2.0 along +X | 22 / 22 | 400 | Concrete | boundaries; frontage and lot edges; repeats along +X |
| `hedge` | new | 2.00 x 1.05 x 0.78 | module: 0 .. 2.0 along +X | 140 / 36 | 1500 | Foliage | boundaries; frontage, lot edges; repeats along +X |
| `wheelStop` | new | 1.83 x 0.13 x 0.23 | free: on y = 0 at the base | 12 / - | 200 | Concrete | parking; stall head, 0.6-0.9 m from the stall end, along X |
| `lotLight` | new | 1.43 x 7.60 x 0.72 | free: on y = 0 at the base | 64 / 18 | 2000 | Concrete, Galv, Lens, Paint | parking; lot islands, every 25-30 m; head reaches +X |
| `ticketMachine` | new | 0.52 x 1.40 x 0.44 | free: on y = 0 at the base | 36 / - | 1200 | Lens, Paint, Rubber | parking; lot entry island, at the driver's window; front (-Z) to the lane |
| `barrierArm` | new | 3.37 x 1.00 x 0.36 | free: on y = 0 at the base | 66 / 22 | 800 | Galv, Paint | parking; lot entry and exit; boom along +X over the lane |
| `stallSign` | new | 0.30 x 2.10 x 0.07 | free: on y = 0 at the base | 34 / - | 300 | SignFace, Galv | parking; stall head, plate (+Z) to the stall |
| `sidewalkShed` | new | 3.10 x 4.27 x 3.00 | module: 0 .. 3.05 along +X | 70 / 53 | 4000 | Lens, Paint | city; New York: over the sidewalk in front of a building under works; building face at z = 0, kerb side z = -3.0; repeats along +X |
| `steamStack` | new | 1.10 x 3.00 x 1.07 | free: on y = 0 at the base | 292 / 21 | 1200 | Plastic, Rubber | city; New York: in the road over a vent, or the parking lane |
| `subwayRailing` | new | 1.57 x 1.07 x 0.05 | module: 0 .. 1.52 along +X | 174 / 22 | 1200 | Iron | city; New York: round a stair opening; repeats along +X |
| `subwayEntrance` | new | 2.32 x 2.80 x 5.70 | free: on y = 0 at the base | 1594 / 96 | 6000 | SignFace, Galv, Iron, Lens, Rubber | city; New York: wide sidewalks, the open end (-Z) facing along the sidewalk; code cuts the opening |
| `medianPlanter` | new | 6.00 x 0.90 x 1.50 | free: on y = 0 at the base | 276 / 36 | 3000 | Concrete, Foliage | city; Chicago: boulevard medians, long side along the road |
| `ornateRailing` | new | 2.48 x 1.22 x 0.09 | module: 0 .. 2.4 along +X | 606 / 31 | 3000 | Iron | city; Chicago: parks, bridges, riverwalk edges; repeats along +X |
| `palmRing` | new | 1.96 x 0.50 x 1.96 | free: on y = 0 at the base | 192 / 20 | 1200 | Concrete | city; Miami: round a palm on wide sidewalks and medians |
| `coralWall` | new | 2.00 x 0.76 x 0.40 | module: 0 .. 2.0 along +X | 22 / 22 | 1500 | Concrete, Masonry | city; Miami: front gardens, lots; repeats along +X |
| `pastelBench` | new | 1.90 x 0.84 x 0.47 | free: on y = 0 at the base | 116 / 26 | 1500 | Concrete, Paint | city; Miami: promenades and stops; seat (-Z) to the view |
| `brickPlanterWall` | new | 2.40 x 0.96 x 0.90 | module: 0 .. 2.4 along +X | 120 / 35 | 2500 | Concrete, Foliage, Masonry | city; Atlanta: downtown sidewalks, along the building line or kerb; repeats along +X |
| `transitShelter` | new | 6.00 x 3.05 x 2.00 | free: on y = 0 at the base | 264 / 90 | 12000 | SignFace, Galv, Glass, Lens | city; Atlanta: rapid-bus stops, opening (-Z) to the kerb |
<!-- /pieces -->

## Cost

<!-- cost -->
100 m of one dressed downtown sidewalk with a signalised corner (83 pieces: 3 cobra, 1 mastPole, 1 mastArm, 3 sigHead, 1 pedPole, 3 pedHead, 5 signPost, 5 signPlate, 5 signBracket, 1 signBladeBracket, 1 busStopPole, 1 shelter, 1 hydrant, 2 trashCan, 2 bench, 3 bikeRackU, 2 newsBox, 1 mailbox, 12 meter, 1 payStation, 2 planter, 3 pot, 2 aframe, 2 cafeSet, 8 treeGrate, 3 treeGuard, 1 cabinetTelecom, 1 standpipe, 4 bollard, 2 wheeledBin, 1 rubbishBags):

| Level | Triangles |
|---|---|
| near (the targets) | 111,460 |
| mid (as built) | 9,047 |
| far (as built) | 482 |

Both sides of a street in a 100 m near ring double these: about 222,920 triangles at near, an eighth of a desktop city view's 1.6 to 1.8 million, so the near ring's length is a real budget choice for the placing code. Batched as Roadside.js draws its kit, the cost in draw calls is about one per material and level, not one per piece.
<!-- /cost -->
