"""The building kit's numbers: what src/world/Buildings.js already lays out (so the pieces fit its bays and floors), and
the real-world dimensions each piece is drawn to, with a source or rule of thumb for each figure. No Blender calls.

## From Buildings.js (pickStyle, detailWall, storefront, massing, fireEscape, balconies, relief, roofPlant)

| Figure | Value | Where |
|---|---|---|
| Bay width | 3.2 default; 3.0 brick masonry; 4.0 industrial; 2.3 Victorian; 3.4 modern flats; 1.5 curtain wall | pickStyle `bayW` (nb = round(L / bayW), bw = L / nb: the real bay is 0.6 to 1.5 x bayW on short walls, about bayW +- 15 % on long ones) |
| Floor height | 3.6 default; 3.7 pre-war; 3.5 brick; 3.3 stucco and Victorian; 3.1 modern flats; 3.0 older flats; 3.8 office; 3.9 glass; 4.5 industrial; OSM levels give 2.6 to 6 | pickStyle `floorH`; fh = h / round(h / floorH) |
| Ground floor (shop band) | one floor: fh, so 3.0 to 4.5 m | detailWall (row 0), wallPieces `split: fh` |
| Shop glazing | x 0.03 to 0.97 of the bay, less 0.12 each side; y 0.08 fh to 0.80 fh; recess 0.32 | WIN_RECTS STOREFRONT, detailWall `add(..., 0.32, 0)` |
| Sign board | from 0.80 fh + 0.12, 0.55 to 0.85 tall, 0.12 to 0.18 off the wall, a run of 1 to 3 bays less 0.15 each end | storefront |
| Awning | top at 0.80 fh + 0.05, 1.1 to 1.6 out, 0.55 to 0.80 drop, 0.25 valance | storefront |
| Blade sign | fh + 0.5 up, 1.8 to 3.3 tall, from 0.25 to 1.15 off the wall, 0.18 thick | storefront |
| Window opening | bay x floor fractions per style (WIN_RECTS): PUNCHED 0.16-0.84 x 0.22-0.84; PAIR two of 0.35 x 0.18-0.86; CLASSIC 0.18-0.82 x 0.06-0.92; RIBBON full length x 0.26-0.76; VERTICAL 0.3-0.7 full height; INDUSTRIAL 0.06-0.94 x 0.45-0.86; MODERN_RES 0.04-0.96 x 0.06-0.94; VICTORIAN 0.28-0.72 x 0.12-0.86; OFFICE_MODERN 0.03-0.97 x 0.28-0.95; SMALL 0.25-0.75 x 0.22-0.84 | FacadeTextures.js WIN_RECTS |
| Window reveal | the pane st.depth into the wall: 0.12 to 0.32 (0.14 default, 0.26 pre-war, 0.32 VERTICAL) | pickStyle `depth`, unitWindow |
| Sill, lintel (the unit window) | sill 0.125 tall (0.10 under the opening), 0.05 in to 0.075 out, 0.07 past each jamb; lintel 0.20 tall, 0.055 out, 0.06 past | unitWindow |
| Entrance | door 1.8 (flats, shops) or 2.6 wide, min(0.8 fh, 3.0) tall, glass 0.06 off the wall; canopy w + 1.2 wide, 1.5 deep, 0.28 thick; a shop's doorway: jambs 0.5 x 0.3, lintel 0.5 | massing |
| Base course | 0.07 proud, 0.22 tall under shop glass, 0.5 elsewhere | massing |
| Fire escape | two bays less 0.15 each end (>= 2.4), 1.1 deep, rail 0.95, stair 0.62 wide, drop ladder 0.45 wide, foot >= 2.4 m above the street | fireEscape |
| Balcony | bay less 0.2 each side, 1.25 deep, 0.18 slab, rail 1.05 (relief: 1.5 deep, 0.25 slab, 1.0 rail) | balconies, relief 'balcony' |
| Cornice | projection P = clamp(0.35 + 0.008 h, 0.4, 1.1), height 0.9 P, top 0.25 under the roof line | add(), cornice |
| String course, ledge | 0.26 tall x 0.09 out; a fascia ledge 0.35 x 0.18 | add(), ledge |
| Parapet coping | 0.06 over the face, 0.14 deep face, 0.08 over the parapet top | parapet |
| Bay window | min(3.8, L / 2) wide, 0.75 out, from fh + 0.15 to the roof line - 0.45 | bayWindow |
| Roof plant | screen w x 0.7 w x 3-7 (+1.5); bulkhead 3.6 x 5 x (0.7 screen + 1.5); cooling tower 3.4 x 3.4 x 2.8 on the screen; HVAC 1.6-5 x 1.2-3.6 x 1-2.6; lift penthouse 4.4 x 6 x 3.6; water tank r 1.7-2.6, legs 2.0, tank 3.2-4.8 + 0.9 cone | roofPlant, rooftop |
"""

# ------------------------------------------------------------------ the engine's layout (kept in step with Buildings.js)
BAY = dict(default=3.2, masonry=3.0, industrial=4.0, victorian=2.3, modern_res=3.4, curtain=1.5)
FLOOR = dict(default=3.6, prewar=3.7, brick=3.5, stucco=3.3, modern_res=3.1, res=3.0, office=3.8, glass=3.9, industrial=4.5)
GROUND_H = (3.0, 3.7, 4.5)          # the shop band: one floor (min, nominal, max)
SHOP_GLASS_TOP = 0.80               # x fh: the glazing head (sign above it)
REVEAL = (0.12, 0.14, 0.32)         # window recess: min, default, max

# ------------------------------------------------------------------ real dimensions
"""
| Figure | Value | Source / rule of thumb |
|---|---|---|
| Door leaf | 0.91 (36 in) x 2.13 (84 in); shop doors 0.91-1.07 x 2.13-2.44 | US building code clear width 32 in min, the 36 in leaf the norm; 7 ft and 8 ft heights |
| Pair of doors | 1.83 (2 x 36 in) x 2.13-2.44 | as above, double leaf |
| Stall riser (shop) | 0.45 - 0.60 | traditional shopfront guides: 18-24 in under the display glass |
| Shop glazing head | 2.7 - 3.0 | shopfront design guides (transom over a 7-8 ft door) |
| Transom | 0.45 - 0.75 over the door head | the same guides |
| Storefront mullion | 0.045 x 0.115 (1 3/4 x 4 1/2 in) aluminium; jambs 0.30 - 0.45 masonry piers | standard storefront framing systems |
| Recessed entry | door 1.0 - 1.5 m behind the face, splayed glass returns | typical 1900-1950 shopfronts |
| Sign band (fascia) | 0.6 - 0.9 tall, 0.10 - 0.20 deep | city sign codes cap a wall sign band at about 1/3 of the band; typical 24-36 in |
| Blade sign | 0.6 x 0.9 to 0.9 x 1.8, bottom >= 2.4 (8 ft) above the walk, <= 1.2 out | most US city codes: 8 ft clear, 4 ft projection |
| Awning | bottom of valance >= 2.13 (7 ft) clear, 0.9 - 1.5 out | city codes: 7-8 ft clear |
| Gooseneck lamp | 0.35 shade, arm 0.6 out | common sign-lighting fixtures |
| Double-hung window | 0.76 - 0.91 wide x 1.5 - 1.8 tall; frame 0.06-0.10; meeting rail at half | residential sash sizes 2'6" - 3'0" x 5'0" - 6'0" |
| Stone sill | 0.10 - 0.15 tall, 0.05 out, 0.10 past each jamb | masonry practice ("lugsill" lugs 4 in) |
| Keystone | 0.25 - 0.35 wide at the top, 0.4 tall | classical arch proportions (~1/4 of the span's rise) |
| Industrial steel sash | lights 0.30 x 0.40 (12 x 16 in), bars 0.03 | 1910-1940 steel sash catalogues |
| Curtain wall | module 1.5 (5 ft) x the floor; mullion 0.065 face, cap 0.06 out; spandrel 1.0 - 1.2 over the slab | unitised curtain wall practice |
| Bay window | 2.4 - 3.8 wide, 0.6 - 0.9 out, 45 degree sides | Victorian/Edwardian bays |
| Shutter | half the opening each, 0.03 thick | traditional proportion (each covers half when closed) |
| Window air conditioner | 0.48 x 0.33 x 0.56 deep (19 x 13 x 22 in), half outside | small room units, 5-8,000 BTU |
| Flower box | 0.20 x 0.20, as wide as the opening | common |
| Juliet rail | 1.0 - 1.1 tall (guard height 42 in) | IBC guard height 42 in (1.07 m) |
| Balcony | 1.2 - 1.8 deep, 0.15 - 0.20 slab, guard 1.07 | IBC 42 in guard; typical cantilever depth |
| Fire escape | platform 1.0 - 1.2 deep, rail 0.91 - 1.07, stair 0.56 - 0.66 wide at 60 deg, drop ladder 0.45 wide counterweighted | NYC fire escape rules (1860-1960s practice) |
| Cornice | projection = height or more; 0.5 - 1.2 m on 5 - 12 storeys; modillions every 0.4 - 0.6 m | Italianate/Beaux-Arts practice |
| String course | 0.20 - 0.35 tall, 0.05 - 0.10 out | common |
| Parapet coping | 0.30 - 0.45 wide, 0.05 drip past each face, 0.10 - 0.15 thick | masonry practice |
| Quoins | 0.30 - 0.45 tall courses, alternating 0.45 / 0.30 on each face, 0.03 - 0.05 proud | classical practice |
| Pilaster | 0.45 - 0.60 wide, 0.10 - 0.15 proud; base 0.4, capital 0.5 | classical proportions |
| Water table | 0.30 - 0.60 above grade, a 45 degree wash 0.05 - 0.08 out | masonry practice |
| Downpipe | 0.10 (4 in) round or 0.08 x 0.10 rectangular, brackets every 1.8 m, 0.03 off the wall | gutter practice |
| Gas meter bank | 0.35 x 0.45 meters on a 0.05 riser manifold | utility practice |
| Fire department connection (standpipe) | two 0.065 (2 1/2 in) inlets on a 0.15 body, 0.45 - 1.2 above grade | NFPA 14 (18 - 48 in) |
| Package rooftop unit | 2.2 x 1.4 x 1.2 (small) to 4.5 x 2.2 x 1.6 | 5 - 25 ton RTUs |
| Condenser | 0.9 - 1.2 cube, a fan on top | split-system condensers |
| Cooling tower | 3.0 - 3.6 cell, 2.5 - 3.0 tall, fan stack 2.4 across | packaged towers |
| Rooftop water tank | 3.0 - 5.0 across, 3.5 - 5.0 tall staves on a 2 - 3 m steel stand, conical roof | New York timber tanks (10,000 gal: about 3.4 x 4) |
| Stair bulkhead door | 0.91 x 2.13 | as the door leaf |
| Roof hatch | 0.76 x 0.91 (30 x 36 in) or 0.76 x 1.37 (ladder access) | roof hatch makers' standard sizes |
| Solar panel | 1.0 x 1.7 (60 cell), racked at 10 - 20 degrees | common |
| Billboard | 14 x 4.3 (bulletin), 6.7 x 3.0 (30-sheet poster) | US outdoor advertising standards |
| Brownstone stoop | 1.5 - 1.8 m rise to the parlour floor, 8 - 10 risers of 0.18, treads 0.28, 1.8 wide, solid balustrade 0.25 | New York row houses |
| Cast-iron shopfront column | 0.25 - 0.35 diameter, one storey, a capital and a base | SoHo cast-iron fronts |
| Chicago window | a fixed centre light about twice the width of each flanking sash | the Chicago School's three-part window |
| Deco eyebrow | 0.10 thick, 0.4 - 0.6 out, wrapping the corner | Miami Beach deco |
| Porthole window | 0.6 - 0.9 diameter | deco/streamline |
| Breeze block | 0.30 x 0.30 x 0.10 units | the common decorative block |
| Loft window (brick warehouse) | 1.5 - 2.0 wide, 2.4 - 3.0 tall, segmental arch of 2 rowlocks | 1890-1920 mills and warehouses |
| Porch | 2.4 - 3.0 deep, posts every 2.4 - 3.0, 0.6 - 0.9 off grade | Southern houses |
| Glass canopy | 1.5 - 2.5 out on tie rods at 30 - 45 degrees | modern entrances |
"""

DOOR_W, DOOR_H = 0.95, 2.2
PAIR_W = 1.83
STALL = 0.5
TRANSOM_BAR = 2.55          # the bar between door head and transom, from the floor
MULLION = (0.05, 0.115)     # face, depth
PIER = 0.30                 # a frontage bay's masonry pier on each side (the fixed margin)
SIGN_H, SIGN_D = 0.70, 0.15
AWNING_OUT, AWNING_DROP, VALANCE = 1.3, 0.70, 0.25
SILL_H, SILL_OUT, SILL_LUG = 0.12, 0.06, 0.08
GUARD = 1.07
FE_DEPTH, FE_RAIL, FE_STAIR = 1.1, 0.95, 0.62
