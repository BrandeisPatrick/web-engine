# tools/blender/buildings: the building facade kit

A modelled kit for the part of a building a driver sees: the ground-floor frontage first, then window units, trim
and the roof line, plus a few pieces per city. Built from code in Blender, headless; the scripts are the source.

```bash
blender -b --factory-startup -P tools/blender/buildings/building_kit.py                  # build, check, export, pictures
blender -b --factory-startup -P tools/blender/buildings/building_kit.py -- --no-render   # build, check, export
blender -b --factory-startup -P tools/blender/buildings/building_kit.py -- --no-render --readme   # also rewrite the table below
```

Output: `samples/public/buildings/building-kit.glb` (meshopt-compressed) and beside it the texture sheet
`sheet_diff.jpg`, `sheet_nor.jpg`, `sheet_arm.jpg`; in `tools/blender/out/building-kit/` the file as Blender wrote it,
`stats.json` (per piece and level: triangles, bounding box, materials, extras) and `building-kit.blend`; the pictures
with `--pictures <dir>` (contact sheets per family with near, mid and far side by side, two assembled street walls at
the near level and close-ups; `--streets` only those, `--in-cycles` the walls in Cycles, `--before <png>` a
before-and-after of the mixed wall).

**Stage.** The detail pass: every piece has its own `near` level (chamfered edges, rounder members, the hardware and
mouldings each family's module lists), the mid level keeps nothing thinner than 3 cm, and the whole kit is unwrapped on
one painted texture sheet. Frames, origins, sizes, stretch ranges and far levels are the first models' (changes are
listed under "Contract changes").

| File | What |
|---|---|
| `building_kit.py` | entry point: builds every piece at mid and far, a near node on mid's mesh, exports, `check()`, compresses, writes stats and (with `--readme`) the pieces table here |
| `kit.py` | `Parts` (faces in the kit frame, boxes chamfered at near, lofts, extrusions, tubes, lathes), shared shapes (`reveal`, `pane`, `bars`, `rail`), the materials, the sheet's regions and the UVs on them, `build()` (kit frame to Blender), `stretch()` (the stretch rule) |
| `sheet.py` | the texture sheet, painted with numpy (colour, normal, packed occlusion / roughness / metalness) |
| `dims.py` | the numbers: what Buildings.js lays out (bay widths, floor heights, opening fractions, depths) and the real dimensions with a source or rule of thumb for each |
| `frontage.py` | family 1: ground-floor bays, sign hardware, awnings, lamp |
| `windows.py` | family 2: window units, add-ons, balconies, the fire escape |
| `trim.py` | family 3: profiles by the metre and their corners, quoins, pilaster, wall clutter |
| `roof.py` | family 4: roof plant and roof-line pieces |
| `flavour.py` | family 5: New York, Chicago, Miami, Atlanta pieces |
| `window_styles.py` | more designs of family 2: a window each for a kind of wall and age |
| `shopfronts.py` | more designs of family 1: shop fronts, entrances, what stands on the sidewalk |
| `trim_styles.py` | more designs of families 3 and 4: cornices, crests, courses, panels, bays, balconies, roof pieces |
| `ground.py` | family 6: ground floors without a shop, brick piers and bands |
| `glass.py` | family 7: curtain walls (what stands proud of the engine's glass; `-tall` for the upper storeys), tall slots, a tower's lobby and crown |
| `homes.py` | family 8: a house's windows, doors, porches, dormer, vents, gutter, garage |
| `upper.py` | family 9: more windows, balcony furniture, side-wall services, roof terraces and plant |
| `shops.py` | what shows behind the shop glass: twelve small shops, rendered into `shops.webp` (see "The shops behind the glass"); run on its own |
| `kit_scenes.py` | the pictures (EEVEE): contact sheets and the two street walls, built only from kit pieces by these rules |

A piece is a builder `fn(lod) -> (Parts or None, extras)` for lod `near`, `mid` and `far`, in its family's `PIECES`
list with its triangle budgets (mid, far; near may run 1.2 x its `nearTris`). To add one: write the builder, add the
line, rerun.

## Frames

**The kit frame** (every wall piece). Metres, +Y up. The wall's face is the plane z = 0 and **+Z points out of the
wall to the street**; **+X runs to the right as seen from the street facing the wall**. Openings recess into -Z, trim
stands out in +Z. In Buildings.js terms, a wall segment `f` has the outward normal `n = (f.ox, 0, f.oz)`; the
piece's axes are `X = up x n`, `Y = up`, `Z = n` (right-handed). That is the instanced window unit's frame with its x
axis reversed: `WinBuf.add` uses (wall dir, up, outward), which is left-handed (its comment says so), so a modelled
piece placed with that matrix would be mirrored. With `X = up x n` the matrix is a pure rotation, for outer rings
and holes alike. Seen from the street, X runs from `s1` toward `s0` on an outer ring (against `f.d`).

**Nodes in the file.** Each piece is a node with no transform, named as in Levels below and carrying its extras.
gltfpack may move some of a node's primitives into unnamed child nodes, also with no transform: take a piece as its
node's whole subtree, not its first mesh.

**Origins by kind** (`extras.kind`):

| Kind | Origin | Placed |
|---|---|---|
| `bay` | on the face at the bay's left end (seen from the street), on the floor line (sidewalk) | one per ground-floor bay: x 0..W, y 0..H; extras `opening` is the hole the engine cuts in its wall (the piece fills it and draws what stands proud; the engine keeps drawing the wall round it) |
| `window` | on the face at the opening's bottom-left corner | in the opening detailWall cuts now (x 0..W, y 0..H at the opening's size) instead of the instanced `unitWindow`; the part behind z = 0 may be scaled to the style's reveal depth: `z' = z * st.depth / extras.reveal` |
| `panel` | on the face at the panel's bottom-left, at the slab line | curtain wall: one per 1.5 m bay per floor; breeze block: tiles both ways |
| `stack` | on the face at the left end, on the floor line (y = 0 the floor's top) | one per floor (balconies, fire escape, bay windows) |
| `run` | on the face at the module's left end, on its reference line (`extras.line`) | modules of `extras.L` (1 m) end to end: n = round(L_wall / 1), each scaled in x to L_wall / n; the profile never changes |
| `run-y` | on the pipe's axis at the wall, at the module's bottom | 1 m modules stacked up y |
| `corner` | at the building's outside corner on the reference line | wall A is the face z = 0 for x <= 0 (looking +Z), wall B is the face x = 0 for z <= 0 (looking +X): A's run ends at x = 0, B's starts at z = 0. To set one on the left end of a street wall (the street face to its right), turn it -90 degrees about Y. `quoins`: the origin is the corner of the two wall faces at the storey's foot and the stones wrap it, standing 0.04 proud of both faces (x -0.45 .. 0.04 on A, z -0.45 .. 0.04 on B): set ON the corner, not centred across it |
| `wall` | on the face at the point its notes give (a lamp's plate middle, a sign's top arm) | anywhere on a wall |
| `free` | on the roof at the centre of its base | front toward +Z; `rooftopPiece(name, buf, cx, cz, y, sx, sz, sy, ang)` gives the box to fill: scale from extras `sx sy sz` by `scale` ('xyz', 'uniform' or 'y'); `extras.hook` names the roofKit key it serves (`screen`, `bulkhead`, `cooling-tower`); `extras.masonry`: the piece is the building's own masonry and comes twice, Concrete walls that code tints with the building's wall colour and `<piece>-brick` with BrickTrim walls, which rooftopPiece takes on a brick building |

Extras the engine reads beside these: `steps` (a stoop: `out`, `rise`; never over the carriageway, a collider),
`solids` (what a driver can hit: `[x0, x1, z0, z1, top]` each, in the piece's frame), `entrance` (a door meant for the
building's one entrance bay: never beside another), `masonry` (roof pieces in the building's own walls).

**Run modules** (trim by the metre) are open at both ends: nothing sits at a joint, and a run ends at a corner piece
or inside a wall. Their faces take the sheet's 1 m band (below), so modules meet without a seam however many there are.

**The stretch rule** (`kit.stretch`, extras `W H sx sy Wr Hr`). A piece is modelled at its nominal width W and
height H. To fit a bay of width W' (within `Wr`): x <= sx[0] stays, x >= W - sx[1] moves by W' - W, the band
between scales linearly. The same in y with `sy` and `Hr`. Doors, jambs, stall risers and frames sit in the fixed
margins; glazing, transoms and spandrels stretch. A bay module whose door is on the left is mirrored for a door on
the right: x -> W' - x and the triangle winding reversed (`extras.mirror`). The engine applies the rule per vertex
when it places a piece (or bakes the few widths a street needs).

**Frontage heights.** Nominal bay 3.2 x 3.7 (Buildings.js `bayW` 3.2, pre-war floor 3.7; the ground floor is one
floor, `fh`, 3.0 to 4.5 m). The glazing head sits 0.6 under the floor line above (`sy = [2.3, 0.6]`); Buildings.js
puts it at 0.8 fh, which differs by at most 0.15 m over 3.0 to 4.5 m floors. The sign band (sign-fascia) goes from
the head + 0.08 (Buildings.js: 0.80 fh + 0.12).

## Levels of detail

One standard at 30 frames a second, two tiers.

| Level | Node | Drawn | Target |
|---|---|---|---|
| near | `<piece>` | the desktop tier, on the buildings close to the car (about 40 m) | rich: a window unit 300 to 800 triangles, a shopfront bay 3,000 to 6,000, an entrance with its canopy up to 8,000, a fire-escape floor 2,000 to 4,000, a cornice 150 to 300 a metre (each piece's `nearTris`) |
| mid | `<piece>.mid` | the desktop tier's middle distance (about 40 to 120 m) and the phone tier's closest level | about a quarter of near: it must read as the real thing from 15 m (frame, sill, door, mullions as shapes, the right proportions) |
| far | `<piece>.far` | beyond, or nothing | a few triangles where the piece stands out of the wall (awnings, balconies, canopies, cornices, fire escapes, roof plant); absent where the shader facade already draws it (window units, shop glazing, doors: the engine's far shell carries them) |

Each level is its own mesh. Mid keeps nothing thinner than about 3 cm (thinner flickers under the anti-aliasing at
its distances): a railing's pickets become every third picket as a 3 cm bar, louvres and fan grilles a 'Grille' card
(an opaque face with the louvres painted on the sheet). No piece uses an alpha-tested card.

## Materials and the sheet

Plain Principled by name; the file carries each material's factors (base colour, roughness, metalness) and no
textures, so a loader without the sheet draws the kit as before. The engine tints by vertex or instance colour as it
does the facades now.

| Material | Used for |
|---|---|
| `Stone` | limestone, cast stone, terracotta, granite base, sills, quoins, cornices |
| `BrickTrim` | brick arches and rowlocks, soldier courses, the walls of the '-brick' roof masonry (code tints them as the wall) |
| `Concrete` | slabs, stoops, plinths, roof curbs, breeze block, modern sills, the walls of roof masonry (code tints them with the building's wall colour) |
| `PaintedMetal` | shopfront framing, rails, pressed-metal cornices, plant casings, awning frames |
| `DarkMetal` | fire escapes, steel sash, brackets, door hardware, guides |
| `Aluminium` | curtain wall, storefront extrusions, louvres, ducts, coil boxes |
| `Timber` | doors, sashes, bays, porches, water-tank staves |
| `Glass` | every pane (the engine's glass and interior-room shader takes it; a ground-floor bay's shows the shop behind it) |
| `Canvas` | awning fabric (code tints it) |
| `Emissive` | lamp lenses and light strips (lit at night) |
| `SignFace` | sign faces the engine paints: UV 0..1 over the face, read from the front |

**The sheet** (`sheet.py`, painted with numpy in Blender, nothing downloaded): `sheet_diff.jpg`, `sheet_nor.jpg`,
`sheet_arm.jpg`, 2048 x 2048, beside the .glb (the scene's extras name them). Load them as the roadside kit's
(Roadside.js) and apply them to every material but Glass, Emissive and SignFace:

- **colour**: sRGB, a NEUTRAL multiplier (about 0.9) on the material's factor, so the engine's tint still sets the hue;
  it carries the wear: mottling and pores in stone, bug holes and rain streaks in concrete, brick courses and joints,
  grain and chipped paint on timber, chips on painted metal, worn edges on iron, brushing on aluminium, seams and
  soiling on canvas.
- **normal**: tangent space, +Y up (OpenGL / glTF).
- **arm**: R occlusion (cavities only: joints, pores, louvre gaps), G roughness, B metalness, ABSOLUTE (they replace
  the factors, they do not multiply them).

**Layout** (texel density 256 px a metre everywhere): one strip per material that spans the sheet's width, 8 m along
u, repeating along u (sample it with wrapping in u); from the top: Stone 1.5 m, Concrete 1.25 m, BrickTrim 0.75 m,
Timber 1.0 m, PaintedMetal 1.0 m, DarkMetal 0.5 m, Aluminium 0.5 m, Canvas 0.75 m, then a row of tiles: 'Grille'
(louvres) and 'Grate' (bar grating) cards of 0.44 m, and the white 'Flat' patch. 8 px gutters. The bottom 0.5 m of
Stone, Concrete and PaintedMetal repeats every metre (the run modules' band).

**UVs**: a face lies on its material's strip in metres: up the face along v where the face fits the strip's height
(rain streaks run down), else its long side along u (timber grain and aluminium brushing follow it); only a face
larger than the strip's height both ways is scaled down. Run modules: u is metres along x exactly, v squeezed into the
1 m band. Canvas: u x 8 is metres across the awning (along x, both faces), so a shader can stripe it as Buildings.js
stripes its own awnings (`step(0.5, fract(uv.x * 8.0 / 0.42))`). Cards fit their tile to the face. Glass and Emissive
sit on 'Flat' (a constant UV: the engine replaces glass; a lens takes no texture). SignFace keeps 0..1 over the face,
read from the front, for the engine to paint: a shader that applies the sheet to every material must leave it out.

## The shops behind the glass

```bash
blender -b --factory-startup -P tools/blender/buildings/shops.py                       # render and pack (about a minute)
blender -b --factory-startup -P tools/blender/buildings/shops.py -- --only cafe,books  # these again, then pack
```

`samples/public/buildings/shops.webp` (2048 x 2048, RGBA) holds twelve shops modelled from code (clothing, grocer,
bakery, cafe, books, flowers, barber, diner, office, hardware, bar, empty), each rendered in Cycles twice: the room
(512 x 384 px, from in front of the glass) and what stands in the window (512 x 288 px, square on, cut out by its
alpha), with a strip of OPEN cards and plates of hours at the foot. `src/world/ShopWindows.js` casts the view ray into
the shop's box and looks the room up, so it slides behind the glass; the display stands 0.45 m in, at its true size.
The facade shader's shop panes and the kit's own bay glass call the same function, so a bay shows one shop at every
level: no geometry, no draw call. The kind follows the brand on the sign over the bay, else a hash of the building.

A picture of a side wall is what a driver sees first (the street is looked along): dress it. The script's docstring
has the layout; its numbers are also in `SHOP_ATLAS` (ShopWindows.js), and `test/building-kit.mjs` compares the two.
To add a kind: a `<name>_room` and a `<name>_show` function, a line in `KINDS`, its name in `SHOP_KINDS`, and which
brands take it (`OF` there); the atlas is full at twelve, so a thirteenth needs a larger one.

## Budgets

- **File**: all levels under 8 MB of geometry, compressed, and the sheet under 3 MB (`DOWNLOAD`, `SHEET_BYTES` in
  building_kit.py; the build stops over either).
- **Near ring**, 100 m of a five-storey street wall (bays 3.2 m, 31 bays; ground floor 3.7 m, four floors of 3.3 m),
  dressed as the mixed street picture is: per bay a frontage module, a sign band and an awning on a third of them;
  four window units per bay column; a fire escape on one building in three (two bays, four floors); a string course,
  a cornice and coping along the 100 m, quoins at two corners, downpipes, roof plant seen from the street (two tanks
  or towers, four small pieces):

<!-- estimate -->
| Item | Count | Mid each | Near each | Mid | Near |
|---|---|---|---|---|---|
| frontage bays (shop, display, restaurant in turn) | 31 | 251 | 1,983 | 7,791 | 61,463 |
| sign bands | 31 | 70 | 298 | 2,170 | 9,238 |
| awnings | 10 | 100 | 746 | 1,000 | 7,460 |
| window units (4 floors x 31) | 124 | 180 | 518 | 22,320 | 64,232 |
| fire escape: platforms | 4 | 340 | 2,204 | 1,360 | 8,816 |
| fire escape: stairs | 4 | 256 | 1,136 | 1,024 | 4,544 |
| cornice, 1 m modules | 100 | 52 | 238 | 5,200 | 23,800 |
| string course, 1 m | 100 | 12 | 32 | 1,200 | 3,200 |
| coping, 1 m | 100 | 22 | 46 | 2,200 | 4,600 |
| quoins, one per floor at two corners | 10 | 180 | 520 | 1,800 | 5,200 |
| downpipes, 1 m modules up four | 68 | 24 | 64 | 1,632 | 4,352 |
| roof: tanks or towers | 2 | 678 | 2,372 | 1,356 | 4,744 |
| roof: small plant (condenser, vent, hatch, vent) | 4 | 82 | 404 | 330 | 1,618 |
| **Total** | | | | **about 49,000** | **about 203,000** |

Both columns are this build's meshes (`stats.json`), counted as the mixed street picture dresses its wall. Near: the
frontage bays are about 30 % and the window units about 32 %; those two are where an instanced draw (one mesh,
many matrices) pays most. Both sides of a street double it.
<!-- /estimate -->

## Pieces

Generated by `building_kit.py --readme` from the build (sizes are the mid level's bounding box: x along the wall,
y up, z out, so lugs, sills and projections are included). Replaces: the function or the box in
`src/world/Buildings.js` it stands in for, or "new".

<!-- pieces -->
| Node | Family | Replaces | Size (m) | Stretch | Frame | Near | Mid | Far | Near target | Materials |
|---|---|---|---|---|---|---|---|---|---|---|
| `shop-bay-door` | frontage | detailWall row 0 STOREFRONT unit (one bay) | 3.16 x 3.10 x 1.29 | x 2.6-4.8 (fixed 1.6 / 0.3); y 3.0-4.5 (fixed 2.3 / 0.6) | bay: left end, floor line | 1914 | 230 | - | 3500 | Aluminium, DarkMetal, Glass, PaintedMetal, Stone, Timber |
| `display-bay` | frontage | detailWall row 0 STOREFRONT unit (one bay) | 3.16 x 3.10 x 0.33 | x 1.8-6.0 (fixed 0.3 / 0.3); y 3.0-4.5 (fixed 2.3 / 0.6) | bay: left end, floor line | 1330 | 144 | - | 3000 | Aluminium, Glass, PaintedMetal, Stone |
| `double-door-canopy` | frontage | massing() entrance glass and canopy box | 3.00 x 4.73 x 1.76 | x 3.0-6.0 (fixed 0.3 / 0.3); y 3.0-4.5 (fixed 2.3 / 0.6) | bay: left end, floor line | 2548 | 444 | 12 | 6000 | Aluminium, DarkMetal, Emissive, Glass, PaintedMetal, Stone |
| `single-door-canopy` | frontage | massing() entrance glass and canopy box (bays under 3 m) | 2.00 x 4.73 x 1.46 | x 1.7-3.0 (fixed 1.32 / 0.3); y 3.0-4.5 (fixed 2.3 / 0.6) | bay: left end, floor line | 1756 | 264 | 12 | 4000 | Aluminium, DarkMetal, Emissive, Glass, PaintedMetal, Stone |
| `lobby-entrance` | frontage | massing() entrance (office: 2.6 m glass, canopy box) | 4.60 x 4.50 x 2.10 | x 4.0-7.0 (fixed 1.4 / 1.4); y 3.6-6.0 (fixed 2.3 / 0.4) | bay: left end, floor line | 1582 | 386 | 36 | 8000 | Aluminium, Emissive, Glass, PaintedMetal, Stone |
| `stoop-door` | frontage | massing() entrance (res: 1.8 m glass) | 1.80 x 3.70 x 1.91 | x 2.0-3.2 (fixed 0.3 / 0.3) | bay: left end, floor line | 2542 | 358 | 12 | 3500 | Concrete, DarkMetal, Glass, PaintedMetal, Stone, Timber |
| `garage-door` | frontage | new (car park and service bays; Buildings.js has none) | 3.50 x 2.81 x 0.65 | x 2.8-6.0 (fixed 0.3 / 0.3); y 3.0-4.5 (fixed 2.0 / 0.5) | bay: left end, floor line | 1506 | 182 | - | 2500 | Concrete, DarkMetal, Glass, PaintedMetal |
| `loading-dock` | frontage | new (industrial and warehouse ground floors) | 3.20 x 4.55 x 0.56 | x 3.6-5.0 (fixed 0.6 / 0.6); y 4.2-6.0 (fixed 1.25 / 0.6) | bay: left end, floor line | 2530 | 222 | 12 | 3000 | Aluminium, Concrete, DarkMetal, PaintedMetal |
| `roller-shutter` | frontage | detailWall row 0 STOREFRONT unit (a shop closed at night or empty) | 2.70 x 3.45 x 0.62 | x 1.8-6.0 (fixed 0.3 / 0.3); y 3.0-4.5 (fixed 2.3 / 0.6) | bay: left end, floor line | 994 | 198 | - | 2500 | Aluminium, DarkMetal, Stone |
| `service-door` | frontage | new (side and back walls, between shop fronts) | 1.20 x 2.80 x 0.66 | x 1.4-3.0 (fixed 0.3 / 0.3) | bay: left end, floor line | 690 | 114 | - | 1200 | Concrete, DarkMetal, Emissive, PaintedMetal |
| `blank-bay` | frontage | solid wall of detailWall row 0 (a bay without a shop or a door) | 2.71 x 3.70 x 0.34 | fixed | bay: left end, floor line | 926 | 290 | - | 1500 | Aluminium, DarkMetal, Glass, PaintedMetal |
| `restaurant-bay` | frontage | detailWall row 0 STOREFRONT unit (one bay) | 3.04 x 3.10 x 0.53 | x 2.6-5.0 (fixed 0.45 / 0.45); y 3.0-4.5 (fixed 2.3 / 0.6) | bay: left end, floor line | 2704 | 380 | - | 4000 | DarkMetal, Emissive, Glass, Timber |
| `corner-entrance` | frontage | new (Buildings.js turns corners plainly) | 1.70 x 3.10 x 1.70 | y 3.0-4.5 (fixed 2.3 / 0.6) | corner point | 318 | 210 | 20 | 5000 | Glass, PaintedMetal, Stone, Timber |
| `sign-fascia` | frontage | storefront() sign board (front + top quads) | 3.24 x 0.75 x 0.20 | x 1.5-12.0 (fixed 0.06 / 0.06); modules of 3.2 m | left end, its line | 298 | 70 | 8 | 400 | PaintedMetal, SignFace |
| `blade-sign` | frontage | storefront() blade sign (two quads and an edge) | 0.20 x 1.30 x 1.15 | fixed | on the face (note) | 572 | 152 | 12 | 800 | DarkMetal, PaintedMetal, SignFace |
| `awning-shed` | frontage | storefront() awning (slope, valance, cheeks) | 3.20 x 1.34 x 1.30 | x 1.5-12.0 (fixed 0.05 / 0.05); modules of 3.2 m | left end, its line | 746 | 100 | 4 | 1500 | Canvas, DarkMetal |
| `awning-dome` | frontage | storefront() awning (an arched door or window) | 2.00 x 0.91 x 0.91 | x 1.0-4.0 (fixed 0.05 / 0.05); modules of 2.0 m | left end, its line | 1330 | 236 | 16 | 2000 | Canvas, DarkMetal |
| `canopy-rods` | frontage | massing() entrance canopy box | 3.00 x 1.45 x 1.80 | x 1.5-8.0 (fixed 0.15 / 0.15); modules of 3.0 m | left end, its line | 710 | 126 | 10 | 1500 | DarkMetal, Glass, PaintedMetal |
| `gooseneck-lamp` | frontage | new | 0.35 x 0.40 x 0.77 | fixed | on the face (note) | 678 | 134 | - | 600 | DarkMetal, Emissive |
| `shop-timber` | frontage | a design of the STOREFRONT unit (one bay) | 3.20 x 3.20 x 0.49 | x 2.0-5.2 (fixed 0.45 / 0.45); y 3.0-4.5 (fixed 2.3 / 0.6) | bay: left end, floor line | 1500 | 230 | - | 3200 | Glass, Timber |
| `shop-timber-door` | frontage | a design of the STOREFRONT unit (one bay) | 3.20 x 3.20 x 0.49 | x 2.7-4.8 (fixed 1.0 / 1.0); y 3.0-4.5 (fixed 2.3 / 0.6) | bay: left end, floor line | 1980 | 344 | - | 3200 | DarkMetal, Glass, PaintedMetal, Timber |
| `shop-deco` | frontage | a design of the STOREFRONT unit (one bay) | 3.20 x 3.12 x 0.40 | x 2.0-5.2 (fixed 0.75 / 0.75); y 3.0-4.5 (fixed 2.3 / 0.6) | bay: left end, floor line | 842 | 214 | - | 2600 | Aluminium, Emissive, Glass, Stone |
| `shop-deco-door` | frontage | a design of the STOREFRONT unit (one bay) | 3.20 x 3.12 x 0.40 | x 2.7-4.8 (fixed 1.05 / 1.05); y 3.0-4.5 (fixed 2.3 / 0.6) | bay: left end, floor line | 1384 | 370 | - | 2600 | Aluminium, Emissive, Glass, PaintedMetal, Stone |
| `shop-steel` | frontage | a design of the STOREFRONT unit (one bay) | 3.18 x 3.10 x 0.34 | x 1.8-6.0 (fixed 0.4 / 0.4); y 3.0-4.5 (fixed 2.3 / 0.6) | bay: left end, floor line | 602 | 108 | - | 1500 | Emissive, Glass, PaintedMetal |
| `shop-steel-door` | frontage | a design of the STOREFRONT unit (one bay) | 3.18 x 3.10 x 0.34 | x 2.4-5.6 (fixed 1.45 / 0.4); y 3.0-4.5 (fixed 2.3 / 0.6) | bay: left end, floor line | 932 | 174 | - | 1500 | DarkMetal, Emissive, Glass, PaintedMetal |
| `shop-cafe` | frontage | a design of the STOREFRONT unit (one bay) | 3.16 x 3.10 x 0.81 | x 2.2-5.0 (fixed 0.75 / 0.75); y 3.0-4.5 (fixed 2.3 / 0.6) | bay: left end, floor line | 1468 | 338 | - | 2600 | DarkMetal, Emissive, Glass, Timber |
| `shop-grocer` | frontage | a design of the STOREFRONT unit (one bay) | 3.16 x 3.10 x 1.12 | x 2.2-5.2 (fixed 0.35 / 0.35); y 3.0-4.5 (fixed 2.3 / 0.6) | bay: left end, floor line | 3264 | 630 | - | 4200 | Citrus, Fruit, Glass, PaintedMetal, Planting, Timber |
| `shop-arch` | frontage | a design of the STOREFRONT unit, or an entrance: old offices and banks | 3.20 x 3.68 x 0.40 | x 2.6-4.6 (fixed 0.35 / 0.35); y 3.0-4.5 (fixed 2.0 / 0.5) | bay: left end, floor line | 1261 | 145 | - | 2600 | DarkMetal, Glass, Stone |
| `office-arch-door` | frontage | a design of the STOREFRONT unit, or an entrance: old offices and banks | 3.20 x 3.68 x 0.40 | x 2.6-4.6 (fixed 0.35 / 0.35); y 3.0-4.5 (fixed 2.0 / 0.5) | bay: left end, floor line | 2107 | 249 | - | 2600 | DarkMetal, Glass, Stone, Timber |
| `entrance-deco` | frontage | massing()'s entrance (flats and offices of the 1920s and 30s) | 2.91 x 4.20 x 0.55 | x 2.4-4.4 (fixed 0.65 / 0.65); y 3.4-5.0 (fixed 2.3 / 1.0) | bay: left end, floor line | 2142 | 388 | 30 | 3600 | Aluminium, DarkMetal, Emissive, Glass, Stone |
| `entrance-portico` | frontage | massing()'s entrance (pre-war) | 2.90 x 4.05 x 1.75 | x 2.8-3.8 (fixed 0.6 / 0.6); y 3.45-5.2 (fixed 2.6 / 0.75) | bay: left end, floor line | 2678 | 418 | 34 | 5200 | Concrete, DarkMetal, Glass, PaintedMetal, Stone, Timber |
| `entrance-canopy` | frontage | massing()'s entrance (flats) | 2.80 x 3.52 x 2.60 | x 2.6-4.2 (fixed 0.6 / 0.6); y 3.2-5.0 (fixed 2.3 / 0.7) | bay: left end, floor line | 2123 | 268 | 38 | 3000 | Aluminium, Canvas, Glass, PaintedMetal, Stone |
| `planter-box` | frontage | new | 0.63 x 1.12 x 0.63 | x (fixed 0.6); y (fixed 1.15); scale uniform | base centre, front +Z | 400 | 66 | 16 | 700 | DarkMetal, PaintedMetal, Planting |
| `cafe-set` | frontage | new | 1.68 x 0.86 x 0.60 | x (fixed 1.7); y (fixed 0.9); scale uniform | base centre, front +Z | 716 | 180 | 24 | 1500 | Aluminium, DarkMetal, Timber |
| `a-board` | frontage | new | 0.60 x 0.95 x 0.59 | x (fixed 0.6); y (fixed 0.95); scale uniform | base centre, front +Z | 52 | 28 | 4 | 250 | DarkMetal, Timber |
| `win-double-hung` | windows | unitWindow in FACADE.PAIR / SMALL / PUNCHED (pre-war) openings | 1.16 x 2.12 x 0.22 | x 0.7-1.4 (fixed 0.12 / 0.12); y 1.3-2.6 (fixed 0.2 / 0.25) | opening bottom-left | 518 | 180 | - | 800 | Glass, Stone, Timber |
| `win-arched` | windows | unitWindow in FACADE.CLASSIC openings (pre-war) | 1.64 x 2.82 x 0.30 | x 1.0-1.5 (fixed 0.15 / 0.15); y 1.8-3.2 (fixed 0.2 / 0.85) | opening bottom-left | 1007 | 218 | - | 900 | BrickTrim, Glass, Stone, Timber |
| `win-industrial` | windows | unitWindow in FACADE.INDUSTRIAL openings | 3.10 x 2.20 x 0.38 | x 2.2-4.0 (fixed 0.06 / 0.06); y 1.4-2.4 (fixed 0.06 / 0.06) | opening bottom-left | 354 | 238 | - | 800 | Concrete, DarkMetal, Glass |
| `win-industrial-door` | windows | new: unitWindow in FACADE.INDUSTRIAL openings that reach the floor (loft doors) | 1.90 x 2.95 x 0.22 | x 1.2-2.8 (fixed 0.06 / 0.06); y 2.2-3.4 (fixed 0.5 / 0.75) | opening bottom-left | 1150 | 360 | - | 1000 | Concrete, DarkMetal, Glass |
| `win-punched-modern` | windows | unitWindow in FACADE.PUNCHED / OFFICE_MODERN openings (modern) | 2.04 x 2.04 x 0.19 | x 1.0-3.2 (fixed 0.06 / 0.06); y 1.2-2.6 (fixed 0.06 / 0.45) | opening bottom-left | 286 | 94 | - | 400 | Aluminium, Concrete, Glass |
| `win-ribbon` | windows | unitWindow of FACADE.RIBBON (one per floor run) | 3.00 x 1.90 x 0.14 | x 2.0-4.0 (fixed 0.03 / 0.03); y 1.4-2.4 (fixed 0.05 / 0.05); modules of 3.0 m | left end, its line | 226 | 66 | - | 600 | Aluminium, Concrete, Glass |
| `curtain-panel` | windows | curtain wall (MODE.CURTAIN wallPieces) and the fins / shades relief boxes, near the car | 1.50 x 3.90 x 0.08 | x 1.2-1.8 (fixed 0.04 / 0.04); y 3.0-4.5 (fixed 1.2 / 0.04) | bottom-left at slab | 252 | 60 | - | 400 | Aluminium, DarkMetal, Glass |
| `bay-window` | windows | bayWindow() faces (one storey) | 3.94 x 3.30 x 0.85 | y 2.8-4.0 (fixed 1.0 / 0.4) | left end, floor line | 2834 | 174 | 12 | 4000 | Glass, Timber |
| `bay-window-cap` | windows | bayWindow() caps (soffit, top, cornice) | 4.10 x 0.50 x 0.90 | fixed | left end, floor line | 252 | 20 | 20 | 1200 | Concrete, Stone |
| `win-victorian` | windows | unitWindow in FACADE.VICTORIAN openings | 1.40 x 2.64 x 0.29 | x 0.7-1.2 (fixed 0.1 / 0.1); y 1.8-2.6 (fixed 0.2 / 0.3) | opening bottom-left | 776 | 232 | - | 800 | Glass, Timber |
| `win-sliding-door` | windows | unitWindow in FACADE.MODERN_RES openings | 3.00 x 2.60 x 0.12 | x 2.0-3.4 (fixed 0.05 / 0.05); y 2.2-2.9 (fixed 0.05 / 0.05) | opening bottom-left | 896 | 256 | - | 900 | Aluminium, Concrete, Glass |
| `shutters` | windows | new | 2.04 x 1.80 x 0.04 | x 0.7-1.4 (fixed 0.0 / 0.0); y 1.3-2.6 (fixed 0.0 / 0.0) | opening bottom-left | 920 | 72 | - | 800 | Timber |
| `window-ac` | windows | new (samples/nyc-night/windowkit.js draws its own) | 0.48 x 0.58 x 0.57 | fixed | on the face (note) | 416 | 96 | - | 500 | Aluminium, DarkMetal |
| `flower-box` | windows | new | 1.00 x 0.36 x 0.22 | x 0.6-2.5 (fixed 0.05 / 0.05) | opening bottom-left | 475 | 24 | - | 600 | Canvas, Timber |
| `juliet-rail` | windows | new | 0.99 x 1.09 x 0.04 | x 0.7-3.2 (fixed 0.05 / 0.05) | opening bottom-left | 424 | 64 | - | 400 | DarkMetal |
| `balcony-rail` | windows | balconies() slab and grate rail (one bay) | 2.80 x 1.27 x 1.25 | x 1.6-6.0 (fixed 0.1 / 0.1) | left end, floor line | 1638 | 230 | 12 | 2500 | Concrete, DarkMetal |
| `balcony-glass` | windows | relief() 'balcony' slab and rail boxes (one bay) | 2.80 x 1.29 x 1.50 | x 1.6-8.0 (fixed 0.1 / 0.1) | left end, floor line | 708 | 100 | 12 | 1500 | Aluminium, Concrete, Glass |
| `balcony-deco` | windows | new (Miami deco flats) | 3.06 x 1.16 x 1.03 | x 2.2-6.0 (fixed 1.0 / 1.0) | left end, floor line | 236 | 236 | 32 | 2000 | Concrete |
| `fe-platform` | windows | fireEscape() landing and railings (one floor) | 6.10 x 1.88 x 1.10 | x 2.4-7.0 (fixed 0.3 / 0.3) | left end, floor line | 2204 | 340 | 12 | 3000 | DarkMetal |
| `fe-stair` | windows | fireEscape() stair quad (one floor) | 3.02 x 4.61 x 0.65 | y 3.0-4.5 (fixed 0.0 / 0.0) | left end, floor line | 1136 | 256 | 2 | 2500 | DarkMetal |
| `fe-ladder` | windows | new | 0.51 x 4.60 x 0.20 | y 2.0-6.0 (fixed 0.0 / 0.0) | on the face (note) | 664 | 216 | - | 600 | DarkMetal |
| `fe-drop-ladder` | windows | fireEscape() drop ladder quad | 1.17 x 4.30 x 0.10 | fixed | on the face (note) | 516 | 168 | 2 | 800 | DarkMetal |
| `win-hooded` | windows | a design of FACADE.PAIR / SMALL / PUNCHED (pre-war) openings | 1.26 x 2.44 x 0.36 | x 0.7-1.4 (fixed 0.14 / 0.14); y 1.3-2.7 (fixed 0.2 / 0.3) | opening bottom-left | 967 | 247 | - | 1300 | Glass, Stone, Timber |
| `win-segmental` | windows | a design of FACADE.PAIR / SMALL / PUNCHED (pre-war brick) openings | 1.23 x 2.24 x 0.26 | x 0.7-1.4 (fixed 0.1 / 0.1); y 1.3-2.7 (fixed 0.2 / 0.3) | opening bottom-left | 876 | 202 | - | 1200 | BrickTrim, Glass, Stone, Timber |
| `win-eared` | windows | a design of FACADE.PAIR / SMALL / PUNCHED (pre-war) openings | 1.29 x 2.57 x 0.40 | x 0.7-1.75 (fixed 0.2 / 0.2); y 1.3-2.7 (fixed 0.25 / 0.35) | opening bottom-left | 920 | 262 | - | 1100 | Glass, Stone, Timber |
| `win-georgian` | windows | a design of FACADE.PAIR / SMALL / PUNCHED (pre-war) openings | 1.24 x 2.23 x 0.20 | x 0.7-1.4 (fixed 0.12 / 0.12); y 1.3-2.6 (fixed 0.2 / 0.25) | opening bottom-left | 754 | 198 | - | 1500 | BrickTrim, Glass, Stone, Timber |
| `win-tripartite` | windows | a design of FACADE.PUNCHED (pre-war) openings: one unit, not two sashes | 2.36 x 2.56 x 0.33 | x 1.6-3.4 (fixed 0.62 / 0.62); y 1.4-2.7 (fixed 0.25 / 0.3) | opening bottom-left | 1578 | 130 | - | 1700 | Glass, Stone, Timber |
| `win-casement` | windows | a design of FACADE.PAIR / SMALL / PUNCHED (pre-war) openings | 1.80 x 2.25 x 0.21 | x 0.9-2.6 (fixed 0.1 / 0.1); y 1.3-2.7 (fixed 0.15 / 0.15) | opening bottom-left | 756 | 152 | - | 1500 | BrickTrim, DarkMetal, Glass |
| `win-arched-stone` | windows | a design of FACADE.CLASSIC openings (pre-war) | 1.70 x 3.02 x 0.40 | x 0.95-2.15 (fixed 0.15 / 0.15); y 1.8-3.4 (fixed 0.3 / 0.8999999999999999) | opening bottom-left | 1630 | 314 | - | 2200 | Glass, Stone, Timber |
| `win-pedimented` | windows | a design of FACADE.CLASSIC openings (pre-war) | 1.62 x 4.14 x 0.48 | x 0.95-2.15 (fixed 0.2 / 0.2); y 1.8-3.5 (fixed 0.85 / 0.3) | opening bottom-left | 2547 | 267 | - | 2600 | Glass, Stone, Timber |
| `win-gable` | windows | a design of FACADE.VICTORIAN openings | 1.55 x 3.05 x 0.33 | x 0.7-1.3 (fixed 0.12 / 0.12); y 1.7-2.7 (fixed 0.2 / 0.3) | opening bottom-left | 1341 | 269 | - | 1900 | Glass, Timber |
| `win-box-frame` | windows | a design of FACADE.PUNCHED / OFFICE_MODERN openings (modern) | 2.09 x 2.09 x 0.46 | x 1.2-3.4 (fixed 0.5 / 0.1); y 1.2-2.8 (fixed 0.1 / 0.1) | opening bottom-left | 476 | 92 | - | 500 | DarkMetal, Glass, PaintedMetal |
| `win-fins` | windows | a design of FACADE.OFFICE_MODERN / PUNCHED openings (modern) | 3.12 x 2.60 x 0.50 | x 1.4-3.6 (fixed 0.1 / 0.1); y 1.2-3.0 (fixed 0.1 / 0.1) | opening bottom-left | 750 | 130 | - | 650 | Aluminium, Concrete, Glass, PaintedMetal |
| `win-french-door` | windows | a design of FACADE.MODERN_RES openings | 1.75 x 2.88 x 0.39 | x 1.15-2.2 (fixed 0.12 / 0.12); y 2.1-2.95 (fixed 1.1 / 0.5) | opening bottom-left | 2390 | 292 | - | 2300 | DarkMetal, Glass, Stone, Timber |
| `win-res-panel` | windows | a design of FACADE.MODERN_RES openings | 3.10 x 2.70 x 0.18 | x 2.2-3.5 (fixed 0.7999999999999999 / 0.7); y 2.1-2.95 (fixed 0.1 / 0.1) | opening bottom-left | 484 | 116 | - | 700 | DarkMetal, Glass, PaintedMetal, Timber |
| `win-ribbon-shade` | windows | a design of FACADE.RIBBON (one per floor run) | 3.00 x 2.05 x 0.79 | x 2.0-4.0 (fixed 0.03 / 0.03); y 1.4-2.4 (fixed 0.05 / 0.05); modules of 3.0 m | left end, its line | 216 | 104 | - | 700 | Aluminium, Concrete, Glass, PaintedMetal |
| `cornice-classic` | trim | cornice() (bed mould, soffit, fascia, top quads) | 1.00 x 0.72 x 0.80 | 1 m modules, x scaled to L / round(L); scale uniform by P / 0.8 | left end, its line | 238 | 52 | 6 | 250 | Stone |
| `cornice-classic-corner` | trim | cornice() at a corner | 0.80 x 0.72 x 0.80 | fixed | corner point | 226 | 48 | 8 | 300 | Stone |
| `cornice-bracketed` | trim | cornice() on pre-war row houses and lofts | 1.00 x 1.00 x 0.95 | 1 m modules, x scaled to L / round(L) | left end, its line | 306 | 74 | 6 | 300 | PaintedMetal |
| `cornice-bracketed-corner` | trim | cornice() at a corner | 0.95 x 1.00 x 0.95 | fixed | corner point | 188 | 28 | 8 | 300 | PaintedMetal |
| `cornice-modern` | trim | cornice() / ledge() on modern flats and offices | 1.00 x 0.35 x 0.62 | 1 m modules, x scaled to L / round(L) | left end, its line | 20 | 12 | 6 | 60 | Concrete |
| `cornice-modern-corner` | trim | cornice() at a corner | 0.62 x 0.35 x 0.62 | fixed | corner point | 32 | 16 | 8 | 60 | Concrete |
| `string-course` | trim | ledge() string courses (0.26 x 0.09) | 1.00 x 0.27 x 0.09 | 1 m modules, x scaled to L / round(L) | left end, its line | 32 | 12 | 6 | 60 | Stone |
| `string-course-corner` | trim | ledge() at a corner | 0.09 x 0.27 x 0.09 | fixed | corner point | 56 | 16 | 8 | 60 | Stone |
| `parapet-coping` | trim | parapet() coping quads | 1.00 x 0.16 x 0.47 | 1 m modules, x scaled to L / round(L) | left end, its line | 46 | 22 | 6 | 60 | Stone |
| `parapet-coping-corner` | trim | parapet() coping at a corner | 0.06 x 0.11 x 0.06 | fixed | corner point | 36 | 12 | 8 | 100 | Stone |
| `water-table` | trim | massing() base course quads | 1.00 x 0.52 x 0.07 | 1 m modules, x scaled to L / round(L) | left end, its line | 12 | 8 | 6 | 40 | Stone |
| `water-table-corner` | trim | base course at a corner | 0.07 x 0.52 x 0.07 | fixed | corner point | 16 | 8 | 8 | 40 | Stone |
| `quoins` | trim | new (Buildings.js corners are plain; massing corner piers on towers) | 0.49 x 3.58 x 0.49 | y 2.8-4.5 (fixed 0.0 / 0.0) | corner point | 520 | 180 | 18 | 600 | Stone |
| `pilaster` | trim | relief() 'piers' boxes (pre-war masonry) | 0.50 x 3.60 x 0.12 | x 0.4-0.9 (fixed 0.05 / 0.05); y 2.0-6.0 (fixed 0.0 / 0.0) | on the face (note) | 116 | 50 | 6 | 150 | Stone |
| `pilaster-base` | trim | new | 0.64 x 0.45 x 0.20 | fixed | on the face (note) | 36 | 24 | - | 200 | Stone |
| `pilaster-capital` | trim | new | 0.71 x 0.50 x 0.24 | fixed | on the face (note) | 150 | 82 | - | 600 | Stone |
| `downpipe` | trim | new | 0.12 x 1.00 x 0.12 | 1 m modules up y | pipe axis, bottom | 64 | 24 | - | 120 | DarkMetal, PaintedMetal |
| `downpipe-hopper` | trim | new | 0.30 x 0.60 x 0.25 | fixed | on the face (note) | 54 | 38 | - | 300 | PaintedMetal |
| `downpipe-shoe` | trim | new | 0.12 x 0.34 x 0.18 | fixed | on the face (note) | 56 | 32 | - | 100 | PaintedMetal |
| `wall-vent` | trim | new | 0.40 x 0.34 x 0.10 | fixed | on the face (note) | 40 | 20 | - | 150 | Aluminium |
| `meter-bank` | trim | new | 1.39 x 1.07 x 0.27 | fixed | on the face (note) | 306 | 166 | - | 800 | Aluminium, Glass, PaintedMetal |
| `wall-lamp` | trim | new | 0.20 x 0.30 x 0.15 | fixed | on the face (note) | 84 | 32 | - | 300 | DarkMetal, Emissive |
| `camera-dome` | trim | new | 0.18 x 0.15 x 0.34 | fixed | on the face (note) | 214 | 110 | - | 250 | Aluminium, Glass |
| `conduit-run` | trim | new | 1.00 x 0.04 x 0.05 | 1 m modules, x scaled to L / round(L) | left end, its line | 58 | 20 | - | 100 | DarkMetal, PaintedMetal |
| `standpipe` | trim | new | 0.50 x 0.30 x 0.34 | fixed | on the face (note) | 270 | 150 | - | 600 | PaintedMetal |
| `cornice-dentil` | trim | cornice() on smaller pre-war fronts | 1.00 x 0.55 x 0.40 | 1 m modules, x scaled to L / round(L); scale uniform by P / 0.4 | left end, its line | 124 | 60 | 6 | 260 | Stone |
| `cornice-dentil-corner` | trim | cornice() at a corner | 0.40 x 0.55 x 0.40 | fixed | corner point | 80 | 32 | 8 | 120 | Stone |
| `cornice-corbel` | trim | cornice() on brick buildings | 1.00 x 0.86 x 0.22 | 1 m modules, x scaled to L / round(L); scale uniform by P / 0.22 | left end, its line | 292 | 62 | 6 | 420 | BrickTrim |
| `cornice-corbel-corner` | trim | cornice() at a corner | 0.22 x 0.86 x 0.22 | fixed | corner point | 48 | 32 | 8 | 120 | BrickTrim |
| `cornice-deco` | trim | cornice() on flats and offices of the 1930s | 1.00 x 0.95 x 0.19 | 1 m modules, x scaled to L / round(L) | left end, its line | 204 | 52 | 6 | 320 | Stone |
| `cornice-deco-corner` | trim | cornice() at a corner | 0.19 x 0.95 x 0.19 | fixed | corner point | 48 | 32 | 8 | 120 | Stone |
| `string-fret` | trim | ledge() string courses | 1.00 x 0.33 x 0.10 | 1 m modules, x scaled to L / round(L) | left end, its line | 268 | 56 | 4 | 240 | Stone |
| `string-fret-corner` | trim | ledge() at a corner | 0.10 x 0.33 x 0.10 | fixed | corner point | 48 | 24 | 4 | 90 | Stone |
| `balustrade` | trim | parapet() coping: pre-war fronts | 1.00 x 0.93 x 0.40 | 1 m modules, x scaled to L / round(L) | left end, its line | 762 | 164 | 32 | 700 | Stone |
| `balustrade-corner` | trim | parapet() coping at a corner | 0.54 x 1.42 x 0.54 | fixed | corner point | 274 | 48 | 22 | 320 | Stone |
| `crest-pediment` | trim | new (pre-war: a centrepiece on the front, standing on the cornice or the parapet) | 5.20 x 2.31 x 0.66 | fixed | on the face (note) | 902 | 245 | 50 | 900 | Stone |
| `crest-deco` | trim | new (1930s: a centrepiece on the front, standing on the cornice or the parapet) | 4.40 x 2.60 x 0.59 | fixed | on the face (note) | 702 | 126 | 56 | 700 | Stone |
| `crest-arch` | trim | new (brick: a centrepiece on the front, standing on the cornice or the parapet) | 4.80 x 2.16 x 0.51 | fixed | on the face (note) | 680 | 212 | 84 | 700 | BrickTrim, Stone |
| `spandrel-brick` | trim | new (under a window: brick walls) | 1.00 x 0.60 x 0.03 | x 0.8-2.6 (fixed 0.45 / 0.45); y 0.56-1.0 (fixed 0.28 / 0.28) | bottom-left at slab | 510 | 50 | 2 | 700 | BrickTrim |
| `spandrel-deco` | trim | new (under a window: 1920s and 30s) | 1.40 x 0.60 x 0.07 | x 1.25-3.2 (fixed 0.6 / 0.6); y 0.56-1.0 (fixed 0.55 / 0.04) | bottom-left at slab | 314 | 142 | 2 | 700 | Stone |
| `spandrel-iron` | trim | new (under a window: lofts and the Chicago window) | 1.20 x 0.60 x 0.07 | x 1.15-3.2 (fixed 0.55 / 0.55); y 0.56-1.0 (fixed 0.27 / 0.27) | bottom-left at slab | 270 | 76 | 2 | 700 | PaintedMetal |
| `balcony-curved` | trim | balconies() on pre-war fronts | 2.55 x 1.69 x 0.92 | x 1.5-4.0 (fixed 0.5 / 0.5) | left end, floor line | 2288 | 400 | 26 | 3400 | DarkMetal, Stone |
| `balcony-panel` | trim | balconies() on modern flats | 2.82 x 1.27 x 1.30 | x 1.6-6.0 (fixed 0.1 / 0.1) | left end, floor line | 730 | 156 | 20 | 1600 | Aluminium, Concrete, PaintedMetal |
| `balcony-box` | trim | balconies() on new flats | 2.80 x 2.90 x 1.40 | x 1.8-5.0 (fixed 0.2 / 0.2); y 2.6-3.6 (fixed 1.2 / 0.2) | left end, floor line | 266 | 66 | 34 | 900 | Aluminium, Glass, PaintedMetal, Timber |
| `roof-air-handler` | roof | rooftop() HVAC boxes (1.6-5 x 1.2-3.6 x 1-2.6) | 4.00 x 1.95 x 2.30 | x (fixed 4.0); y (fixed 1.75); scale xyz | base centre, front +Z | 510 | 200 | 16 | 3000 | Aluminium, Concrete, DarkMetal, PaintedMetal |
| `roof-condenser` | roof | new (small roofs; rooftop() HVAC boxes) | 1.00 x 1.00 x 1.10 | x (fixed 1.0); y (fixed 0.95); scale uniform | base centre, front +Z | 1222 | 126 | 10 | 1200 | Aluminium, DarkMetal |
| `roof-cooling-tower` | roof | roofPlant() 'cooling-tower' box (3.4 x 3.4 x 2.8) | 3.60 x 3.75 x 3.60 | x (fixed 3.4); y (fixed 2.8); scale xyz | base centre, front +Z | 436 | 212 | 50 | 4000 | Aluminium, Concrete, DarkMetal, PaintedMetal |
| `roof-water-tank` | roof | rooftop() water tank (legs, deck, cylinder, cone) | 3.60 x 7.00 x 3.66 | x (fixed 3.8); y (fixed 7.0); scale uniform | base centre, front +Z | 2372 | 678 | 172 | 5000 | DarkMetal, Timber |
| `roof-stair-bulkhead` | roof | roofPlant() 'bulkhead' box (3.6 x 5 x 0.7 screen + 1.5) | 3.80 x 3.70 x 5.90 | x (fixed 3.6); y (fixed 3.0); scale xyz | base centre, front +Z | 854 | 184 | 46 | 2000 | Concrete, DarkMetal, Emissive, PaintedMetal, Stone |
| `roof-stair-bulkhead-brick` | roof | roofPlant() 'bulkhead' box (3.6 x 5 x 0.7 screen + 1.5) | 3.80 x 3.70 x 5.90 | x (fixed 3.6); y (fixed 3.0); scale xyz | base centre, front +Z | 902 | 208 | 70 | 2000 | BrickTrim, Concrete, DarkMetal, Emissive, PaintedMetal, Stone |
| `roof-lift-overrun` | roof | rooftop() lift penthouse box (4.4 x 6 x 3.6) | 2.96 x 4.84 x 2.96 | x (fixed 2.8); y (fixed 4.2); scale xyz | base centre, front +Z | 350 | 146 | 26 | 800 | Aluminium, Concrete, DarkMetal, Stone |
| `roof-lift-overrun-brick` | roof | rooftop() lift penthouse box (4.4 x 6 x 3.6) | 2.96 x 4.84 x 2.96 | x (fixed 2.8); y (fixed 4.2); scale xyz | base centre, front +Z | 430 | 186 | 66 | 800 | Aluminium, BrickTrim, DarkMetal, Stone |
| `roof-vent` | roof | new | 0.64 x 0.90 x 0.61 | x (fixed 0.6); y (fixed 0.9); scale uniform | base centre, front +Z | 156 | 80 | - | 300 | Aluminium |
| `roof-duct-run` | roof | new | 1.00 x 0.92 x 1.00 | x (fixed 1.0); y (fixed 0.9); 1 m modules, x scaled to L / round(L) | left end, its line | 156 | 52 | 8 | 300 | Aluminium, DarkMetal |
| `roof-dish` | roof | new | 1.24 x 1.79 x 1.27 | x (fixed 1.4); y (fixed 1.9); scale uniform | base centre, front +Z | 314 | 154 | - | 1200 | Concrete, DarkMetal, PaintedMetal |
| `roof-antenna-mast` | roof | rooftop() antenna boxes (8-26 m) | 4.35 x 9.50 x 4.98 | x (fixed 6.0); y (fixed 9.5); scale y | base centre, front +Z | 422 | 282 | 8 | 2000 | Concrete, DarkMetal, Emissive |
| `roof-skylight` | roof | rooftop() skylight (box + two glass faces) | 3.05 x 1.00 x 1.40 | x (fixed 3.0); y (fixed 0.95); scale xyz | base centre, front +Z | 120 | 68 | 16 | 800 | Aluminium, Concrete, Glass |
| `roof-hatch` | roof | new | 0.90 x 1.60 x 1.70 | x (fixed 1.0); y (fixed 1.5); scale uniform | base centre, front +Z | 84 | 44 | 10 | 800 | Aluminium, DarkMetal, PaintedMetal |
| `roof-solar-rack` | roof | new | 2.10 x 0.69 x 2.00 | x (fixed 2.1); y (fixed 0.75); scale uniform | base centre, front +Z | 196 | 76 | 6 | 600 | Aluminium, Concrete, Glass |
| `roof-billboard` | roof | new | 6.73 x 5.00 x 3.38 | x (fixed 6.7); y (fixed 5.0); scale uniform | base centre, front +Z | 570 | 238 | 42 | 3000 | DarkMetal, Emissive, PaintedMetal, SignFace |
| `roof-plant-screen` | roof | roofPlant() 'screen' box walls (3-7 m) | 3.00 x 3.10 x 0.18 | y 2.0-7.0 (fixed 0.0 / 0.0); modules of 3.0 m | left end, its line | 108 | 52 | 6 | 1500 | Aluminium, DarkMetal |
| `roof-chimney` | roof | house() chimney box; new on pre-war roofs | 1.28 x 2.88 x 0.78 | x (fixed 1.1); y (fixed 2.9); scale uniform | base centre, front +Z | 464 | 200 | 56 | 700 | BrickTrim, Concrete, DarkMetal |
| `roof-tank-steel` | roof | rooftop() water tank on industrial roofs | 4.70 x 8.79 x 4.70 | x (fixed 4.4); y (fixed 9.9); scale uniform | base centre, front +Z | 1337 | 778 | 86 | 2600 | DarkMetal, PaintedMetal |
| `roof-pergola` | roof | new (roof terraces on flats and hotels) | 5.00 x 2.70 x 3.20 | x (fixed 5.0); y (fixed 2.7); scale xyz | base centre, front +Z | 1535 | 535 | 124 | 1600 | DarkMetal, Emissive, PaintedMetal, Planting, Timber |
| `roof-deck` | roof | new (roofs of flats, hotels, offices) | 6.43 x 2.85 x 3.60 | x (fixed 6.0); y (fixed 3.0); scale uniform | base centre, front +Z | 3192 | 596 | 56 | 3200 | Aluminium, Canvas, DarkMetal, Planting, Stone, Timber |
| `roof-planter` | roof | new (roofs) | 3.03 x 1.35 x 0.95 | x (fixed 3.0); y (fixed 1.5); scale xyz | base centre, front +Z | 788 | 218 | 18 | 1100 | DarkMetal, PaintedMetal, Planting |
| `roof-fan` | roof | new (roofs) | 0.95 x 0.95 x 0.95 | x (fixed 0.95); y (fixed 0.95); scale uniform | base centre, front +Z | 288 | 135 | 82 | 700 | Aluminium, Concrete |
| `roof-cells` | roof | new (roofs) | 2.09 x 3.40 x 1.86 | x (fixed 2.2); y (fixed 3.4); scale uniform | base centre, front +Z | 624 | 194 | 56 | 1200 | Aluminium, Concrete, PaintedMetal |
| `ny-stoop` | flavour | massing() res doorway (New York row houses) | 2.53 x 5.05 x 3.42 | fixed | bay: left end, floor line | 2100 | 344 | 6 | 7000 | Glass, Stone, Timber |
| `ny-castiron-column` | flavour | new (pre-war shop fronts: piers between the bays) | 0.52 x 4.00 x 0.50 | y 3.2-5.0 (fixed 0.6 / 0.7) | on the face (note) | 728 | 212 | 10 | 1500 | PaintedMetal |
| `chi-terracotta-cornice` | flavour | cornice() (Chicago pre-war offices) | 1.00 x 1.20 x 1.15 | 1 m modules, x scaled to L / round(L) | left end, its line | 742 | 66 | 6 | 700 | Stone |
| `chi-terracotta-cornice-corner` | flavour | cornice() at a corner (Chicago) | 1.15 x 1.20 x 1.15 | fixed | corner point | 36 | 36 | 8 | 300 | Stone |
| `chi-bay-window` | flavour | bayWindow() (Chicago masonry offices and flats) | 4.63 x 3.60 x 0.98 | y 3.0-4.2 (fixed 1.0 / 0.45) | left end, floor line | 2242 | 102 | 12 | 2600 | Glass, PaintedMetal, Stone |
| `mia-eyebrow` | flavour | new (Miami: over windows; Buildings.js relief 'bands' elsewhere) | 1.00 x 0.10 x 0.55 | 1 m modules, x scaled to L / round(L) | left end, its line | 48 | 16 | 6 | 60 | Concrete |
| `mia-eyebrow-corner` | flavour | new | 0.55 x 0.10 x 0.55 | fixed | corner point | 132 | 36 | 12 | 150 | Concrete |
| `mia-porthole` | flavour | new (deco stair towers and corners) | 0.95 x 0.95 x 0.23 | fixed | opening bottom-left | 142 | 142 | - | 400 | Concrete, Glass, PaintedMetal |
| `mia-breeze-block` | flavour | new (Miami: stair screens, balcony ends, garden walls) | 1.20 x 1.20 x 0.10 | fixed | bottom-left at slab | 568 | 248 | 10 | 1500 | Concrete |
| `mia-corner-balcony` | flavour | new (Miami deco and modern corners) | 3.20 x 1.25 x 3.20 | fixed | corner point | 892 | 556 | 34 | 3000 | Aluminium, Concrete |
| `atl-loft-window` | flavour | unitWindow in FACADE.INDUSTRIAL openings on brick (Atlanta lofts) | 2.14 x 3.16 x 0.36 | x 1.4-2.4 (fixed 0.1 / 0.1); y 1.7-3.4 (fixed 0.1 / 0.4) | opening bottom-left | 821 | 205 | - | 1200 | BrickTrim, DarkMetal, Glass, Stone |
| `atl-porch` | flavour | house() porch (relief boxes) | 6.40 x 3.40 x 3.60 | x 3.6-10.0 (fixed 0.3 / 0.3) | bay: left end, floor line | 2072 | 254 | 40 | 6000 | Concrete, Timber |
| `atl-glass-canopy` | flavour | massing() entrance canopy box (offices) | 4.00 x 0.57 x 2.01 | x 2.4-8.0 (fixed 0.2 / 0.2); modules of 4.0 m | left end, its line | 172 | 80 | 2 | 2000 | Aluminium, Glass |
| `base-stone` | ground | detailWall row 0 where a street wall has no shop | 3.20 x 3.70 x 0.51 | x 2.3-4.6 (fixed 0.6 / 0.6); y 3.0-4.5 (fixed 2.3 / 0.6) | bay: left end, floor line | 1532 | 372 | - | 3400 | DarkMetal, Glass, Stone, Timber |
| `base-brick` | ground | detailWall row 0 where a street wall has no shop | 3.20 x 3.70 x 0.45 | x 2.2-4.6 (fixed 0.55 / 0.55); y 3.0-4.5 (fixed 2.3 / 0.6) | bay: left end, floor line | 1568 | 262 | - | 3400 | BrickTrim, DarkMetal, Glass, Stone, Timber |
| `base-lobby` | ground | detailWall row 0 where a street wall has no shop | 3.20 x 3.70 x 0.40 | x 1.9-6.0 (fixed 0.35 / 0.35); y 3.0-4.5 (fixed 2.3 / 0.6) | bay: left end, floor line | 652 | 138 | - | 1500 | Aluminium, Emissive, Glass, PaintedMetal, Stone |
| `base-planter` | ground | detailWall row 0 where a street wall has no shop | 3.20 x 3.70 x 0.73 | x 2.3-5.2 (fixed 0.3 / 1.0); y 3.0-4.5 (fixed 2.3 / 0.6) | bay: left end, floor line | 1128 | 358 | - | 2600 | DarkMetal, Glass, PaintedMetal, Planting, Stone, Timber |
| `base-service` | ground | blank wall of detailWall row 0 | 3.00 x 3.70 x 0.40 | x 2.7-5.2 (fixed 1.7 / 0.2); y 3.0-4.5 (fixed 2.3 / 0.6) | bay: left end, floor line | 1298 | 172 | - | 2400 | Concrete, DarkMetal, Emissive, PaintedMetal |
| `base-loft` | ground | detailWall row 0 where a street wall has no shop | 3.20 x 3.70 x 0.41 | x 2.2-5.6 (fixed 0.4 / 0.4); y 3.0-4.5 (fixed 2.3 / 0.6) | bay: left end, floor line | 1220 | 168 | - | 2600 | BrickTrim, Concrete, DarkMetal, Glass |
| `side-door` | ground | a side wall's way in | 2.08 x 3.46 x 1.30 | x 2.1-5.2 (fixed 1.5 / 0.45); y 3.0-4.5 (fixed 2.75 / 0.1) | bay: left end, floor line | 1128 | 248 | - | 2200 | Aluminium, DarkMetal, Emissive, Glass, PaintedMetal, Stone |
| `brick-pier` | ground | relief() 'piers' boxes (brick) | 0.62 x 3.60 x 0.12 | x 0.4-0.9 (fixed 0.2 / 0.2); y 2.4-6.0 (fixed 0.6 / 0.6) | on the face (note) | 114 | 22 | 6 | 420 | BrickTrim |
| `brick-pier-foot` | ground | new | 0.72 x 0.40 x 0.17 | fixed | on the face (note) | 42 | 22 | - | 120 | Stone |
| `brick-pier-cap` | ground | new | 0.78 x 0.55 x 0.23 | fixed | on the face (note) | 132 | 52 | 10 | 260 | BrickTrim, Stone |
| `brick-band` | ground | ledge() string courses (brick) | 1.00 x 0.34 x 0.07 | 1 m modules, x scaled to L / round(L) | left end, its line | 220 | 16 | 2 | 420 | BrickTrim |
| `brick-band-corner` | ground | new | 0.07 x 0.34 x 0.07 | fixed | corner point | 24 | 24 | - | 60 | BrickTrim |
| `spandrel-metal` | ground | new (under a window: today) | 1.40 x 0.70 x 0.06 | x 0.8-4.0 (fixed 0.1 / 0.1); y 0.5-1.6 (fixed 0.08 / 0.08) | bottom-left at slab | 260 | 100 | 2 | 560 | PaintedMetal |
| `cw-cap` | glass | the curtain-wall shader near the car (what stands proud of it) | 1.53 x 3.93 x 0.09 | x 1.0-2.2 (fixed 0.05 / 0.05); y 2.8-6.0 (fixed 0.0 / 0.0) | bottom-left at slab | 148 | 20 | 18 | 420 | Aluminium, PaintedMetal |
| `cw-cap-deep` | glass | the curtain-wall shader near the car (what stands proud of it) | 1.53 x 3.93 x 0.09 | x 1.0-2.2 (fixed 0.05 / 0.05); y 2.8-6.0 (fixed 0.0 / 0.0) | bottom-left at slab | 148 | 20 | 18 | 420 | Aluminium, PaintedMetal |
| `cw-cap-deep-tall` | glass | the curtain-wall shader near the car (what stands proud of it) | 3.04 x 15.63 x 0.09 | x 2.0-4.4 (fixed 0.05 / 0.05); y 11.0-24.0 (fixed 0.0 / 0.0) | bottom-left at slab | 144 | 144 | 144 | 420 | Aluminium |
| `cw-cap-tall` | glass | the curtain-wall shader near the car (what stands proud of it) | 3.04 x 15.63 x 0.09 | x 2.0-4.4 (fixed 0.05 / 0.05); y 11.0-24.0 (fixed 0.0 / 0.0) | bottom-left at slab | 144 | 144 | 144 | 420 | Aluminium |
| `cw-fin` | glass | the curtain-wall shader near the car (what stands proud of it) | 1.53 x 3.92 x 0.38 | x 1.0-2.2 (fixed 0.05 / 0.05); y 2.8-6.0 (fixed 0.0 / 0.0) | bottom-left at slab | 116 | 18 | 18 | 320 | Aluminium, PaintedMetal |
| `cw-fin-deep` | glass | the curtain-wall shader near the car (what stands proud of it) | 1.53 x 3.92 x 0.38 | x 1.0-2.2 (fixed 0.05 / 0.05); y 2.8-6.0 (fixed 0.0 / 0.0) | bottom-left at slab | 116 | 18 | 18 | 320 | Aluminium, PaintedMetal |
| `cw-fin-deep-tall` | glass | the curtain-wall shader near the car (what stands proud of it) | 3.03 x 15.62 x 0.38 | x 2.0-4.4 (fixed 0.05 / 0.05); y 11.0-24.0 (fixed 0.0 / 0.0) | bottom-left at slab | 144 | 144 | 144 | 320 | Aluminium, PaintedMetal |
| `cw-fin-tall` | glass | the curtain-wall shader near the car (what stands proud of it) | 3.03 x 15.62 x 0.38 | x 2.0-4.4 (fixed 0.05 / 0.05); y 11.0-24.0 (fixed 0.0 / 0.0) | bottom-left at slab | 144 | 144 | 144 | 320 | Aluminium, PaintedMetal |
| `cw-ibeam` | glass | the curtain-wall shader near the car (what stands proud of it) | 1.55 x 3.94 x 0.19 | x 1.0-2.2 (fixed 0.05 / 0.05); y 2.8-6.0 (fixed 0.0 / 0.0) | bottom-left at slab | 214 | 20 | 18 | 320 | DarkMetal |
| `cw-ibeam-deep` | glass | the curtain-wall shader near the car (what stands proud of it) | 1.55 x 3.94 x 0.19 | x 1.0-2.2 (fixed 0.05 / 0.05); y 2.8-6.0 (fixed 0.0 / 0.0) | bottom-left at slab | 214 | 20 | 18 | 320 | DarkMetal |
| `cw-ibeam-deep-tall` | glass | the curtain-wall shader near the car (what stands proud of it) | 3.05 x 15.64 x 0.19 | x 2.0-4.4 (fixed 0.05 / 0.05); y 11.0-24.0 (fixed 0.0 / 0.0) | bottom-left at slab | 144 | 144 | 144 | 320 | DarkMetal |
| `cw-ibeam-tall` | glass | the curtain-wall shader near the car (what stands proud of it) | 3.05 x 15.64 x 0.19 | x 2.0-4.4 (fixed 0.05 / 0.05); y 11.0-24.0 (fixed 0.0 / 0.0) | bottom-left at slab | 144 | 144 | 144 | 320 | DarkMetal |
| `cw-shade` | glass | the curtain-wall shader near the car (what stands proud of it) | 1.52 x 3.92 x 0.74 | x 1.0-2.2 (fixed 0.05 / 0.05); y 2.8-6.0 (fixed 0.0 / 0.0) | bottom-left at slab | 144 | 66 | 24 | 380 | Aluminium, PaintedMetal |
| `cw-shade-tall` | glass | the curtain-wall shader near the car (what stands proud of it) | 3.02 x 15.62 x 0.72 | x 2.0-4.4 (fixed 0.05 / 0.05); y 11.0-24.0 (fixed 0.0 / 0.0) | bottom-left at slab | 192 | 192 | 192 | 380 | Aluminium, PaintedMetal |
| `cw-box` | glass | the curtain-wall shader near the car (what stands proud of it) | 1.50 x 3.90 x 0.28 | x 1.0-2.2 (fixed 0.05 / 0.05); y 2.8-6.0 (fixed 0.0 / 0.0) | bottom-left at slab | 92 | 24 | 20 | 330 | PaintedMetal |
| `cw-box-tall` | glass | the curtain-wall shader near the car (what stands proud of it) | 3.00 x 15.60 x 0.28 | x 2.0-4.4 (fixed 0.05 / 0.05); y 11.0-24.0 (fixed 0.0 / 0.0) | bottom-left at slab | 152 | 152 | 152 | 330 | PaintedMetal |
| `cw-baguette` | glass | the curtain-wall shader near the car (what stands proud of it) | 1.52 x 3.92 x 0.19 | x 1.0-2.2 (fixed 0.05 / 0.05); y 2.8-6.0 (fixed 0.0 / 0.0) | bottom-left at slab | 130 | 72 | 36 | 340 | Aluminium, Concrete |
| `cw-baguette-tall` | glass | the curtain-wall shader near the car (what stands proud of it) | 3.02 x 15.62 x 0.19 | x 2.0-4.4 (fixed 0.05 / 0.05); y 11.0-24.0 (fixed 0.0 / 0.0) | bottom-left at slab | 288 | 288 | 288 | 340 | Aluminium, Concrete |
| `slot-fluted` | glass | a floor of a FACADE.VERTICAL slot (new) | 1.30 x 3.80 x 0.24 | x 0.7-2.4 (fixed 0.12 / 0.12); y 2.6-5.4 (fixed 1.2 / 0.05) | bottom-left at slab | 264 | 84 | 6 | 620 | Aluminium, PaintedMetal |
| `slot-deco` | glass | a floor of a FACADE.VERTICAL slot (new) | 1.30 x 3.80 x 0.30 | x 0.7-2.4 (fixed 0.12 / 0.12); y 2.6-5.4 (fixed 1.2 / 0.05) | bottom-left at slab | 376 | 98 | 6 | 620 | Aluminium, Stone |
| `slot-grid` | glass | a floor of a FACADE.VERTICAL slot (new) | 1.30 x 3.80 x 0.21 | x 0.7-2.4 (fixed 0.12 / 0.12); y 2.6-5.4 (fixed 1.2 / 0.05) | bottom-left at slab | 356 | 80 | 6 | 620 | DarkMetal |
| `band-panel` | glass | relief() 'ribbon' ledges' faces (new) | 3.00 x 1.88 x 0.10 | x 2.0-4.4 (fixed 0.1 / 0.1); y 1.2-2.6 (fixed 0.3 / 0.3) | bottom-left at slab | 228 | 16 | 2 | 420 | Concrete |
| `band-fluted` | glass | relief() 'ribbon' ledges' faces (new) | 3.00 x 1.90 x 0.10 | x 2.0-4.4 (fixed 0.1 / 0.1); y 1.2-2.6 (fixed 0.3 / 0.3) | bottom-left at slab | 202 | 74 | 2 | 420 | Concrete |
| `band-metal` | glass | relief() 'ribbon' ledges' faces (new) | 3.00 x 1.90 x 0.09 | x 2.0-4.4 (fixed 0.1 / 0.1); y 1.2-2.6 (fixed 0.3 / 0.3) | bottom-left at slab | 152 | 68 | 2 | 420 | PaintedMetal |
| `tower-crown` | glass | the louvred crown band's face (new) | 3.00 x 7.20 x 0.42 | x 2.0-4.5 (fixed 0.05 / 0.05); y 3.0-16.0 (fixed 0.3 / 0.5) | bottom-left at slab | 192 | 56 | 28 | 420 | Aluminium, PaintedMetal |
| `lobby-bay` | glass | massing() lobby glass (new) | 3.00 x 5.40 x 0.30 | x 2.0-4.4 (fixed 0.05 / 0.05); y 4.2-6.8 (fixed 1.2 / 0.5) | bottom-left at slab | 204 | 44 | - | 420 | Aluminium, Emissive, PaintedMetal, Stone |
| `lobby-doors` | glass | massing() lobby glass (new) | 6.00 x 5.40 x 2.24 | x 4.4-8.0 (fixed 1.6 / 1.6); y 4.2-6.8 (fixed 3.2 / 0.3) | bottom-left at slab | 2130 | 582 | 10 | 3600 | Aluminium, DarkMetal, Emissive, Glass, PaintedMetal, Stone |
| `lobby-column` | glass | massing() lobby columns (over their boxes) | 1.00 x 5.40 x 1.00 | x (fixed [0.2, 0.2]); y 4.0-6.8 (fixed 0.4 / 0.5) | on the face (note) | 214 | 26 | - | 420 | DarkMetal, Stone |
| `house-sash` | homes | a house's windows (new) | 1.34 x 2.00 x 0.21 | x 0.7-2.3 (fixed 0.14 / 0.14); y 1.1-2.7 (fixed 0.2 / 0.25) | opening bottom-left | 630 | 218 | - | 900 | Glass, Timber |
| `house-craft` | homes | a house's windows (new) | 1.44 x 2.00 x 0.21 | x 0.7-2.3 (fixed 0.14 / 0.14); y 1.1-2.7 (fixed 0.2 / 0.25) | opening bottom-left | 600 | 226 | - | 800 | Glass, Timber |
| `house-brick` | homes | a house's windows (new) | 1.24 x 1.93 x 0.17 | x 0.7-2.3 (fixed 0.14 / 0.14); y 1.1-2.7 (fixed 0.2 / 0.25) | opening bottom-left | 824 | 178 | - | 1300 | BrickTrim, Glass, Timber |
| `house-shutter` | homes | a house's windows (new) | 2.00 x 1.80 x 0.19 | x 0.7-2.3 (fixed 0.14 / 0.14); y 1.1-2.7 (fixed 0.2 / 0.25) | opening bottom-left | 1114 | 300 | - | 1500 | Glass, PaintedMetal, Stone, Timber |
| `house-door` | homes | house()'s door quad | 2.02 x 2.62 x 0.20 | x 1.9-1.9 (fixed 0.9 / 0.9) | bay: left end, floor line | 1108 | 244 | - | 2200 | Aluminium, DarkMetal, Glass, PaintedMetal, Timber |
| `house-porch` | homes | house() porch (relief boxes) | 6.70 x 4.16 x 3.51 | x 3.6-10.0 (fixed 0.3 / 0.3) | bay: left end, floor line | 1713 | 425 | 49 | 4200 | BrickTrim, Concrete, DarkMetal, Stone, Timber |
| `house-portico` | homes | house() porch (relief boxes) | 2.84 x 3.86 x 2.00 | x 2.6-3.4 (fixed 0.6 / 0.6) | bay: left end, floor line | 743 | 127 | 39 | 1500 | BrickTrim, Concrete, DarkMetal, Timber |
| `house-dormer` | homes | new (a pitched roof) | 2.02 x 2.06 x 2.80 | x (fixed 1.7); y (fixed 2.0); scale uniform | base centre, front +Z | 405 | 115 | 25 | 1300 | DarkMetal, Glass, Timber |
| `house-vent` | homes | new (a gable) | 0.80 x 1.00 x 0.07 | fixed | on the face (note) | 170 | 62 | - | 420 | DarkMetal, Timber |
| `house-round` | homes | new (a gable) | 0.80 x 0.76 x 0.06 | fixed | on the face (note) | 192 | 96 | - | 700 | DarkMetal, Timber |
| `house-gutter` | homes | new (eaves) | 1.00 x 0.11 x 0.13 | 1 m modules, x scaled to L / round(L) | left end, its line | 34 | 18 | 2 | 120 | PaintedMetal |
| `house-rafters` | homes | new (eaves) | 0.58 x 0.18 x 0.30 | 1 m modules, x scaled to L / round(L) | left end, its line | 40 | 24 | - | 80 | Timber |
| `house-garage` | homes | new (a house with a drive) | 3.60 x 2.95 x 0.60 | x 3.2-5.4 (fixed 0.5 / 0.5) | bay: left end, floor line | 1142 | 402 | 10 | 2400 | DarkMetal, Emissive, Glass, PaintedMetal, Timber |
| `house-unit` | homes | new (a side wall) | 1.00 x 1.35 x 1.10 | fixed | on the face (note) | 252 | 42 | - | 1100 | Aluminium, Concrete, DarkMetal |
| `win-jack` | upper | a design of FACADE.PAIR / SMALL / PUNCHED (pre-war brick) openings | 1.38 x 2.32 x 0.26 | x 0.7-1.9 (fixed 0.1 / 0.1); y 1.3-2.7 (fixed 0.2 / 0.3) | opening bottom-left | 600 | 198 | - | 1100 | BrickTrim, Glass, Stone, Timber |
| `win-steel` | upper | a design of FACADE.PUNCHED / SMALL (stone, stucco) openings | 1.66 x 2.32 x 0.29 | x 0.9-2.5 (fixed 0.2 / 0.2); y 1.3-2.7 (fixed 0.25 / 0.3) | opening bottom-left | 1026 | 174 | - | 1300 | DarkMetal, Glass, Stone |
| `win-mullion` | upper | a design of FACADE.PUNCHED / CLASSIC openings (pre-war) | 2.32 x 2.40 x 0.35 | x 1.6-2.6 (fixed 0.2 / 0.2); y 1.6-3.6 (fixed 0.25 / 0.6) | opening bottom-left | 1570 | 490 | - | 1700 | Glass, Stone, Timber |
| `win-splay` | upper | a design of FACADE.PUNCHED / OFFICE_MODERN openings (modern) | 2.04 x 2.04 x 0.30 | x 1.2-3.4 (fixed 0.3 / 0.3); y 1.2-2.9 (fixed 0.35 / 0.3) | opening bottom-left | 274 | 66 | - | 300 | Concrete, DarkMetal, Glass |
| `win-ptac` | upper | a design of FACADE.PUNCHED / PAIR openings (modern) | 2.22 x 2.19 x 0.18 | x 1.3-3.4 (fixed 0.95 / 0.7); y 1.5-2.9 (fixed 0.67 / 0.1) | opening bottom-left | 540 | 102 | - | 750 | Aluminium, Concrete, DarkMetal, Glass, PaintedMetal |
| `win-grid` | upper | a design of FACADE.MODERN_RES / OFFICE_MODERN openings | 2.52 x 2.62 x 0.21 | x 1.7-3.8 (fixed 0.1 / 0.1); y 1.7-3.2 (fixed 0.1 / 0.1) | opening bottom-left | 684 | 158 | - | 800 | DarkMetal, Glass |
| `win-guard` | upper | a design of FACADE.CLASSIC openings | 2.10 x 3.81 x 0.60 | x 1.2-2.4 (fixed 0.15 / 0.15); y 2.4-3.6 (fixed 1.2 / 0.6) | opening bottom-left | 1460 | 520 | - | 2700 | DarkMetal, Glass, Stone, Timber |
| `win-ribbon-fin` | upper | a design of FACADE.RIBBON (one per floor run) | 3.00 x 2.22 x 0.44 | x 2.0-4.0 (fixed 0.03 / 0.03); y 1.4-2.4 (fixed 0.05 / 0.05); modules of 3.0 m | left end, its line | 438 | 114 | - | 420 | Aluminium, Concrete, Glass, PaintedMetal |
| `balcony-set` | upper | new (a balcony) | 1.63 x 0.92 x 0.60 | fixed | on the face (note) | 518 | 178 | - | 900 | DarkMetal, Timber |
| `balcony-green` | upper | new (a balcony) | 1.78 x 1.07 x 0.77 | fixed | on the face (note) | 440 | 216 | - | 1100 | BrickTrim, DarkMetal, PaintedMetal, Planting |
| `wall-duct` | upper | new (a side wall) | 0.56 x 1.00 x 0.46 | 1 m modules up y | pipe axis, bottom | 66 | 20 | 6 | 150 | Aluminium |
| `wall-duct-head` | upper | new (a side wall) | 0.60 x 1.00 x 0.92 | fixed | on the face (note) | 246 | 38 | 24 | 230 | Aluminium, DarkMetal |
| `wall-unit` | upper | new (a side wall) | 0.86 x 1.00 x 0.46 | fixed | on the face (note) | 502 | 62 | 12 | 900 | Aluminium, DarkMetal |
| `wall-ladder` | upper | new (a side wall) | 0.68 x 3.00 x 0.85 | 1 m modules up y | pipe axis, bottom | 284 | 150 | - | 700 | PaintedMetal |
<!-- /pieces -->

## Contract changes in the detail pass

- New pieces: `single-door-canopy` (an entrance bay of 1.7 to 3.0 m, under double-door-canopy's 3.0, mirrored like
  shop-bay-door); `win-industrial-door` (loft doors: a pair of glazed steel doors under a transom in the industrial
  sash's grid, a window unit of 1.8 x 2.7 stretching 1.2 to 2.8 by 2.2 to 3.4, for FACADE.INDUSTRIAL openings that
  reach the floor).
- Railings: the pickets are spaced as `balusters` says (they came out k times denser on a rail with k post bays), so
  mid has fewer of them. Fire-escape decks: bars along the wall (mid 3 cm every 10 cm), not slats across.
- `parapet-coping`: the profile is a simple ring now (same size and reference line); run modules have no end caps.
  `parapet-coping-corner` mitres only the lip in front of the faces: behind them the two runs already cover the
  corner's square (the first corner piece folded the back of the profile through it, which looked rough).
- Corners of any angle: **the mitre rule**. A corner piece is two halves split by the plane |x| = |z|: a vertex with
  |x| <= |z| belongs to A, one with |x| >= |z| to B. For an outside corner whose faces turn by t, multiply A's
  vertices' x and B's vertices' z by tan(t / 2) (1 at 90 degrees) and place each half in its own wall's frame. Every
  corner piece holds to it (profile rings on x = 0, on the mitre and on z = 0; corner dentils, modillions and brackets
  straddle the mitre and bend with it).
- `curtain-panel`: the spandrel is DarkMetal (a dark shadow box), not Aluminium: it read pale on the commercial street.
- `shop-bay-door`, `display-bay`: a painted surround on the bay's two 0.3 m piers (a plate 3.5 cm proud at mid; near
  adds a plinth, panels and a capital with a rosette), so the shopfront reads framed. It stays inside the piers.
- Far runs are the profile's outline as three faces (underside, front, top; same 6 triangles), no longer a box as deep
  as the projection all the way down; far corners are that outline mitred (12 triangles, were 8).
- The quoins' origin is unchanged; the note above says how they sit on the corner (the first README said "on the
  reference line", which read as centred).
- Near targets: `win-double-hung` 800 (was 500), `win-arched` 900 (700), `win-victorian` 800 (600),
  `win-sliding-door` 900 (500).

## Miami's use (samples/miami-drive)

Miami builds its own buildings (`building-geometry.js`, massing off) and places the Miami pieces itself, with the kit's
plan format (`KitPlan`), on its near version only, drawn while a tile shows that version (`BuildingKit.add(..., far:
Infinity)`): `mia-eyebrow` over windows (one module a window) and in bands (modules of about 2.5 m, y scale 1.2, z scale
to the hotel's eyebrow depth), `mia-eyebrow-corner` where two banded faces meet square, `balcony-deco` on the middle
bays of deco flats (French doors behind; `balcony-curved` on a third of them), `crest-deco` over fronts without a pylon,
`string-fret` under a parapet without stripes, planters, menu boards and café sets before the shops, condensers, vents,
solar racks and a pergola on the roofs, `mia-breeze-block` on MiMo stair screens (over a dark stair) and at the ends of
their full-length balconies, `mia-corner-balcony` round the square corners of MiMo ribbon-window faces. Contract change
in that pass: `mia-eyebrow` modules have end caps (a window's eyebrow stands free; between modules they meet inside the
slab) and near draws a half-round nose and a 12 mm drip groove (near 48 triangles, mid 16); `mia-eyebrow-corner`'s near
level follows that profile.

## Contract changes in the roof plant pass

The roof plant is seen from the street, 35 to 300 m off, so its mid and far levels carry the shapes that read from
there; they were plain boxes in the building's pale trim colour.

- `roof-stair-bulkhead`, `roof-lift-overrun`: extras `masonry`. Walls to the coping, a Stone coping with its shadow
  line (mid adds a bed mould), tar flashing at the foot (mid); the bulkhead has a steel door under a hood with a lamp,
  louvred vents high on both sides (mid adds one at the back, a frame, a landing and a vent stack); the overrun has
  vents on three sides (mid adds an exhaust fan). Far keeps the coping, the door, the hood, the lamp and the vents
  (louvres as 'Grille' cards 4 cm proud). The bulkhead's `sy_rule` is gone: no code read it, the door scales with the
  box (Buildings.js keeps the bulkhead at a stair's height, 2.6 to 3.4 m, with the kit).
- New pieces `roof-stair-bulkhead-brick`, `roof-lift-overrun-brick`: the same with BrickTrim walls in bands of the
  brick strip's height (0.75 m, from the top down), so the sheet's bricks keep their size.
- `roof-air-handler`: a curb (mid), the casing, the coil's grilles round its right end (front, end, back), three
  access panels with handles, two fans with guards, the supply duct; far the casing and the three grilles as cards.
  Code tints the casing galvanised grey; the grilles' gaps read darker.
- `roof-water-tank`: timber staves bound by steel hoops (three far, five mid, seven near), a dark roof over an eave, the
  stand's deck beams and bracing, a hatch and a side ladder (mid); far staves, roof, three hoops, legs and deck.
- `roof-cooling-tower`: far adds its louvred inlets as cards.
- Budgets (mid, far): tank (1200, 200), was (1200, 180); bulkhead (400, 60), was (150, 24); overrun (300, 40), was
  (150, 10); the '-brick' pieces (450, 90) and (350, 80).

## Where Buildings.js will need to change to use the kit

- **Placement matrix**: `X = up x n` (see Frames), not WinBuf's left-handed (dir, up, out).
- **Bay widths**: detailWall's bays are `L / round(L / bayW)`, so 0.6 to 1.5 x bayW on short walls; each piece
  states `Wr`. A bay outside a piece's range takes another piece (display-bay covers 1.8 to 6.0 m).
- **Ground floor**: row 0 of detailWall cuts one STOREFRONT opening per bay at 0.03..0.97 bw, 0.08..0.80 fh; the
  kit's bays state their own `opening` (piers 0.3 m, the glazing from the sidewalk to fh - 0.6), so the cut follows the
  piece. storefront()'s sign board, awning and blade sign become sign-fascia, awning-shed / awning-dome and
  blade-sign placed with the same draws; massing()'s entrance becomes double-door-canopy, lobby-entrance or
  stoop-door.
- **Window units**: the reveal, sill and lintel are in the piece; the unit's opening comes from WIN_RECTS as now.
  PAIR's two openings per bay each take a win-double-hung. RIBBON runs take win-ribbon modules; VERTICAL slots
  have no piece yet (they are tall continuous glass between piers: punched-modern stretched up, or a new piece).
- **Trim** is placed along outline edges (ledge(), cornice(), parapet() walk the ring already): each straight edge
  gets round(L) modules, each convex corner a corner piece; a corner that is not square bends the piece by the mitre
  rule (below).
- **Fire escapes, balconies, bay windows**: one stack piece per floor at the same positions fireEscape(),
  balconies() and bayWindow() use; the stair alternates by mirroring x.
- **Roof**: `opts.roofKit[name]` already exists for `screen`, `bulkhead` and `cooling-tower`; the screen is a ring of
  roof-plant-screen modules round the box rooftopPiece gives, not one box. rooftop()'s HVAC boxes, water tank,
  antennas, skylights and lift penthouse need the same hook to take roof-air-handler, roof-water-tank,
  roof-antenna-mast, roof-skylight and roof-lift-overrun.
- **Corners**: Buildings.js has no corner entrance; a corner-entrance (and mia-corner-balcony, quoins) needs the
  corner's position and both walls' frames.
