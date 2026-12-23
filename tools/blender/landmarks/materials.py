"""The landmarks' materials and their repeating tiles.

A 300 m tower cannot give every floor its own texture space, so every textured material uses a small tile that WRAPS
(sampler repeat in u and v; uvs run far past 0..1). A tile stands for a whole number of bays and floors (TILES:
cells across and up); each material says how many metres one tile covers (tu across, tv up), so the same tile gives
each building its own bay width and floor height and the windows land on the floors. The tile is near white where
the material's colour shows. That colour is not a glTF factor: it is written, times the baked shade, into the vertex
colour, so every material on one tile is ONE glTF material and one draw call a level (tile_of, tint).

  piers      stone piers with a strip of glass and dark spandrels between (the spire and the stepped towers). The
             pier is PIER of a bay wide, centred on the bay line: the near level builds real piers over the painted
             ones (mesh.pier_wall), the lower levels keep the paint
  punched    stone wall, a window with a sunk spandrel in each bay and floor (the twin tower)
  mirror     mirror glass, 4 x 4 panes that each lean their own way a little (the round hotel)
  curtain    glass curtain wall: mullions, a spandrel band at each floor (lobbies, the stadium's window)
  stone      ashlar in running bond (piers, cornices, columns, pediments, the capitol's drum)
  limestone  stone wall with a tall window in each bay, square-headed under a hood on one floor and round-headed on
             the next, pilaster strips and string courses (the capitol)
  gold       gold leaf in sheets (the dome, the pyramid)
  panel      metal cladding with open joints (the stadium's wings)
  cushion    inflated foil cushions in a steel grid (the stadium's roof)
  ribbed     concrete cast in upright ribs (the hotel's podium)
  balconies  a condo tower's balcony floors, a bay a column and a floor a row: the slab's edge, a glass railing, the
             sliding glass wall behind in the shade of the slab above, the soffit (Miami's towers; the near level
             builds the slab and the railing in front of the wall, miami.py balconies)
  glazing    a glass wall, a pane a column and a floor a row: aqua glass, a pale slab line on the floor line, slim
             mullions (Miami's glass slab, its lobbies and crowns)
  stucco     stucco walls, a floor a row that does not wrap up (miami.py lays a quad a floor): a sash window, a wide
             steel window under an eyebrow, a round-headed window, barrel roof tiles (Miami's deco buildings)
  decks      a round tower's floors, one balcony bay a column and one floor a row: two columns of flats (the slab
             edge, a railing of pickets before dark glass, a pier on the bay line) and two of an open garage (the
             slab edge, the dark deck behind it, the backs of parked cars). A face keeps to one column
             (chicago.py deck_wall), so the tile does not wrap across (the detailed round twins of Chicago)
  office     office curtain wall, eight panes by four floors: mullions, a spandrel band at each floor, a blind part
             of the way down here and there. Its night mask lights the panes in runs (a length of office, a pair, one
             room) that share a number and a light, so a floor lights in lengths (New York's glass towers)
  fluted     stone in fluted piers FLUTE of a bay wide with a narrow window and a ribbed spandrel between, eight
             bays by four floors (New York's deco slab and masonry faces); laid on its side by a model's own uvs it
             is a screen of rods before a slot of glass on each floor (newyork.py rod_wall)
  brick      a mill's brick wall, a bay a column and a floor a row: brick piers MILL of a bay wide on the bay line, a
             wide steel window of small panes between them over a pale sill and a brick spandrel. Its colours are in
             the tile, so a material on it is near white (Atlanta's mail-order warehouse)
  stripes    brick in level bands, cream and brown by turns, one of each a tile (1.2 m), eight courses a band in
             running bond with a tone a brick; its colours in the tile (Atlanta's theatre)
  enamel     white enamelled steel panels, four by four a tile, each with its own tone and a little bow, open joints
             between them: a dielectric, rough enough not to mirror the sun (Atlanta's museum)
  bands      an office floor a row and a bay a column: a pale precast spandrel with a joint on the bay line and a drip
             under it, over a ribbon of dark blue-green glass with slim mullions; the glass keeps its own colour, so a
             material's colour tints the precast (Atlanta's pair in the north)
  bond       plain brickwork in common bond, eight stretchers across and sixteen courses up (1.6 x 1.07 m), a tone a brick:
             near white, so a wall is any brick or any paint its material gives (Atlanta's shopping streets)
  shops      twenty-one pictures for the same streets: ten shop windows, a door, sash windows, transom lights, striped
             canvas, a corbel table, clay tiles, a fire station's door, pasted bills (SHOPS names the cells; a face takes
             one whole cell, its uvs set by the model). The rooms and the goods in the windows are the ones the city's
             other shops show (samples/public/buildings/shops.webp, made by tools/blender/buildings/shops.py)
  plain      32 pixels, four flat finishes (matte, smooth, steel, gloss) for the materials without a pattern: a
             face of one sits at the middle of its cell

Glass is painted as a metal (metalness 1, low roughness) in a cool grey that the material colour tints: it mirrors
the engine's sky at every angle, which a dielectric at 4 % would not. Occlusion is painted twice, into the arm
map's red channel and, weaker, into the colour, because the shaded side of a building is lit by the sky alone.

paint(out_dir) writes tile_<name>_{diff,nor,arm}.jpg (arm = R occlusion, G roughness, B metalness, the glTF packing;
nor = tangent-space normals, OpenGL / glTF +Y).
"""
import os

import numpy as np

QUALITY = dict(diff=86, nor=88, arm=84)
PIER = 0.30          # the share of a bay the piers tile paints as pier
FLUTE = 0.56         # the share of a bay the fluted tile paints as pier
MILL = 0.20          # the share of a bay the brick tile paints as pier

# tu, tv: metres covered by one tile across and up. color: the factor the tile is multiplied by (linear).
MATS = {
    # the spire tower: 3 m bays, 3.95 m floors, dark red granite
    'GraniteRed':      dict(tile='piers', tu=6.1, tv=7.9, color=(0.46, 0.25, 0.20)),
    'GraniteRedStone': dict(tile='stone', tu=3.0, tv=3.0, color=(0.46, 0.25, 0.20)),
    # the stepped tower: grey granite, more glass
    'GraniteGrey':      dict(tile='piers', tu=6.0, tv=8.0, color=(0.50, 0.45, 0.42)),
    'GraniteGreyStone': dict(tile='stone', tu=3.0, tv=3.0, color=(0.50, 0.45, 0.42)),
    # the twin tower: rose granite, punched windows
    'GraniteRose':      dict(tile='punched', tu=6.0, tv=7.9, color=(0.66, 0.47, 0.40)),
    'GraniteRoseStone': dict(tile='stone', tu=3.2, tv=3.2, color=(0.66, 0.47, 0.40)),
    # its crowns from far away: a bay of the piers tile for each column, one "floor" the height of the colonnade
    'GraniteRoseCrown': dict(tile='piers', tu=9.36, tv=40.6, color=(0.66, 0.47, 0.40)),
    # its street fronts and crowns: a frieze of small square grilles (the punched tile, a cell 1.8 x 1.6 m), a polished
    # plinth, brick paving in the porch and the loggia, bronze door and window metal, brass pulls, the lit crown
    'GraniteRoseGrille': dict(tile='punched', tu=3.6, tv=3.2, color=(0.66, 0.47, 0.40)),
    'GraniteRosePlinth': dict(color=(0.40, 0.27, 0.23), cell=(1, 0), tu=4.0, tv=4.0),
    'PavingBrick':      dict(tile='stone', tu=1.6, tv=1.6, color=(0.50, 0.29, 0.22)),
    'BronzeDark':       dict(color=(0.16, 0.115, 0.07), cell=(0, 1), tu=4.0, tv=4.0),
    'Brass':            dict(color=(0.72, 0.55, 0.25), cell=(0, 1), tu=4.0, tv=4.0),
    'CrownGlow':        dict(color=(0.62, 0.45, 0.24), cell=(1, 1), tu=4.0, tv=4.0),      # lit at night (the glow cell)
    'LobbyWall':        dict(color=(0.42, 0.31, 0.18), cell=(1, 1), tu=4.0, tv=4.0),      # a lobby's walls and ceiling, lit
    # the round hotel: 1.3 m panes, 3.02 m floors, mirror glass with a slight bronze tint
    'GlassBronze':     dict(tile='mirror', tu=5.2, tv=12.08, color=(0.58, 0.34, 0.17)),
    'GlassBronzeDeep': dict(tile='mirror', tu=5.2, tv=12.08, color=(0.34, 0.20, 0.10)),
    'Concrete':        dict(tile='ribbed', tu=3.0, tv=7.0, color=(0.58, 0.56, 0.52)),
    # the capitol: 4.5 m bays, 5 m floors
    'Limestone':      dict(tile='limestone', tu=9.0, tv=10.0, color=(0.68, 0.64, 0.56)),
    'LimestoneStone': dict(tile='stone', tu=3.2, tv=1.6, color=(0.68, 0.64, 0.56)),
    'LimestoneDrum':  dict(tile='limestone', tu=7.85, tv=20.0, color=(0.68, 0.64, 0.56)),   # the drum's 16 windows, 10 m
    'Gold':           dict(tile='gold', tu=3.0, tv=3.0, color=(1.00, 0.72, 0.30)),
    # the stadium
    'PanelMetal':     dict(tile='panel', tu=9.0, tv=9.0, color=(0.64, 0.65, 0.67)),
    'Etfe':           dict(tile='cushion', tu=14.0, tv=14.0, color=(0.84, 0.86, 0.88)),
    # Atlanta's second set (atlanta_sites.py). The tower with the copper roof: pink granite, 5 m bays (a pair of
    # windows each), 3.93 m floors; the roof's copper in standing seams, and the same green flat
    'GranitePink':      dict(tile='piers', tu=10.0, tv=7.86, color=(0.70, 0.54, 0.48)),
    'GranitePinkStone': dict(tile='stone', tu=3.0, tv=3.0, color=(0.70, 0.54, 0.48)),
    'CopperSeam':       dict(tile='ribbed', tu=9.0, tv=12.0, color=(0.20, 0.42, 0.37)),
    'CopperGreen':      dict(color=(0.20, 0.40, 0.35), cell=(1, 0), tu=4.0, tv=4.0),
    'GoldTrim':         dict(color=(0.85, 0.60, 0.22), cell=(0, 1), tu=4.0, tv=4.0),
    'GranitePinkPlinth': dict(color=(0.40, 0.28, 0.25), cell=(1, 0), tu=4.0, tv=4.0),     # polished, at the street
    # the theatre: banded brick (0.6 m a band), glazed blue-green domes, the canopy's red
    'BrickBand':        dict(tile='stripes', tu=2.4, tv=1.2, color=(0.96, 0.96, 0.96)),
    'BrickBuff':        dict(color=(0.60, 0.46, 0.31), cell=(0, 0), tu=4.0, tv=4.0),
    'TileTurquoise':    dict(color=(0.10, 0.40, 0.42), cell=(1, 0), tu=4.0, tv=4.0),
    'TileCream':        dict(color=(0.78, 0.71, 0.56), cell=(1, 0), tu=4.0, tv=4.0),
    'TileBrown':        dict(color=(0.30, 0.17, 0.10), cell=(1, 0), tu=4.0, tv=4.0),
    'CanopyRed':        dict(color=(0.32, 0.035, 0.03), cell=(1, 0), tu=4.0, tv=4.0),
    # its detail pass: the boards of the canopy and the blank signs (ivory, unlit), terrazzo, canvas, dark paint
    'BoardIvory':       dict(color=(0.62, 0.58, 0.47), cell=(1, 0), tu=4.0, tv=4.0),
    'Terrazzo':         dict(color=(0.46, 0.40, 0.34), cell=(1, 0), tu=4.0, tv=4.0),
    'CanvasGreen':      dict(color=(0.07, 0.17, 0.12), cell=(0, 0), tu=4.0, tv=4.0),
    'CanvasRed':        dict(color=(0.30, 0.05, 0.04), cell=(0, 0), tu=4.0, tv=4.0),
    'CanvasSand':       dict(color=(0.55, 0.46, 0.32), cell=(0, 0), tu=4.0, tv=4.0),
    'PaintBlack':       dict(color=(0.035, 0.036, 0.04), cell=(1, 0), tu=4.0, tv=4.0),
    # the warehouse (atlanta_ponce.py): 6.1 m bays and 4.2 m floors of dark red brick, its plain walls on the ashlar tile
    # at a brick's size (23 x 7.5 cm), tinted to match; the panes of the brick tile's window alone; its pale green roof
    'BrickMill':        dict(tile='brick', tu=12.0, tv=8.4, color=(0.74, 0.70, 0.67)),
    'BrickFine':        dict(tile='stone', tu=0.46, tv=0.30, color=(0.345, 0.135, 0.088)),
    'MillSash':         dict(tile='brick', tu=12.0, tv=8.4, color=(0.90, 0.90, 0.90)),
    'CopperPale':       dict(tile='ribbed', tu=6.0, tv=9.0, color=(0.42, 0.56, 0.47)),
    # the glazed white of its tower, the timber of the roof tank, the steel of the shop windows and canopies
    'GlazedWhite':      dict(color=(0.70, 0.68, 0.62), cell=(1, 0), tu=4.0, tv=4.0),
    'TankWood':         dict(tile='ribbed', tu=1.8, tv=6.0, color=(0.30, 0.21, 0.14)),
    'SteelSash':        dict(color=(0.085, 0.10, 0.095), cell=(0, 1), tu=4.0, tv=4.0),
    # the pair in the north: white bands and strips of glass, the piers tile on its side (uvs by the model: a floor a
    # bay of the tile), and the white of their crowns
    'BandWhite':        dict(tile='bands', tu=6.0, tv=7.8, color=(0.61, 0.62, 0.63)),
    'BandTrim':         dict(color=(0.57, 0.58, 0.59), cell=(0, 0), tu=4.0, tv=4.0),      # precast, matte
    'CageWhite':        dict(color=(0.62, 0.63, 0.64), cell=(1, 0), tu=4.0, tv=4.0),
    'PrecastFoot':      dict(tile='stone', tu=2.8, tv=2.8, color=(0.60, 0.61, 0.62)),       # the foot's piers: jointed blocks
    'DeckDark':         dict(color=(0.06, 0.06, 0.065), cell=(0, 0), tu=4.0, tv=4.0),     # a garage's open deck
    # the wheel: white painted steel (brighter than a wall may be: thin members against the sky)
    'WheelWhite':       dict(color=(0.76, 0.77, 0.78), cell=(1, 0), tu=4.0, tv=4.0),
    # the museum: white enamel panels, 1.5 m square; granite at its foot
    'EnamelWhite':      dict(tile='enamel', tu=4.2, tv=4.2, color=(0.62, 0.63, 0.64)),
    'EnamelTrim':       dict(color=(0.58, 0.59, 0.60), cell=(0, 0), tu=4.0, tv=4.0),
    'ShadowGap':        dict(color=(0.05, 0.05, 0.055), cell=(0, 0), tu=4.0, tv=4.0),
    'ScoopRoof':        dict(tile='ribbed', tu=24.0, tv=24.0, color=(0.62, 0.63, 0.64)),      # rows of light scoops, 2 m apart
    'GraniteFoot':      dict(tile='stone', tu=2.4, tv=2.4, color=(0.55, 0.54, 0.52)),
    # the wedge: pale limestone, 2.5 m bays and 4.1 m floors
    'WedgeStone':       dict(tile='punched', tu=5.0, tv=8.2, color=(0.80, 0.785, 0.735)),
    'WedgeTrim':        dict(color=(0.80, 0.785, 0.735), cell=(1, 0), tu=4.0, tv=4.0),
    'WedgeAshlar':      dict(tile='stone', tu=2.4, tv=2.05, color=(0.74, 0.725, 0.68)),
    # Chicago (chicago.py). The bundled tower: black aluminium and bronze glass, 1.5 m panes, 4.1 m floors
    'GlassBlack':     dict(tile='curtain', tu=3.05, tv=8.2, color=(0.20, 0.18, 0.16)),
    'SteelBlack':     dict(color=(0.07, 0.07, 0.075), cell=(0, 1), tu=4.0, tv=4.0),    # its mullion fins
    'SteelWhite':     dict(color=(0.70, 0.70, 0.70), cell=(0, 1), tu=4.0, tv=4.0),     # masts
    # the setback tower by the river: pale blue-grey glass, 1.5 m panes, 3.2 m floors, stainless steel fins
    'GlassSilver':    dict(tile='curtain', tu=3.0, tv=6.4, color=(0.58, 0.66, 0.72)),
    'SteelBright':    dict(color=(0.66, 0.67, 0.68), cell=(0, 1), tu=4.0, tv=4.0),
    'Concrete2':      dict(color=(0.72, 0.70, 0.65), cell=(1, 0), tu=4.0, tv=4.0),
    # the deco exchange: grey limestone in piers, 3 m bays and 3.9 m floors; a weathered metal pyramid
    'LimestoneDeco':  dict(tile='piers', tu=6.0, tv=7.8, color=(0.60, 0.57, 0.50)),
    'LimestoneTrim':  dict(color=(0.60, 0.57, 0.50), cell=(1, 0), tu=4.0, tv=4.0),
    'MetalRoof':      dict(color=(0.26, 0.31, 0.29), cell=(0, 1), tu=4.0, tv=4.0),
    # the clock tower: white glazed terracotta with punched windows, 3.6 m bays and 4 m floors
    'Terracotta':     dict(tile='punched', tu=7.2, tv=8.0, color=(0.84, 0.82, 0.76)),
    'TerracottaTrim': dict(color=(0.84, 0.82, 0.76), cell=(1, 0), tu=4.0, tv=4.0),
    'ClockFace':      dict(color=(0.92, 0.90, 0.84), cell=(1, 1), tu=4.0, tv=4.0),
    'Ink':            dict(color=(0.03, 0.03, 0.03), cell=(1, 0), tu=4.0, tv=4.0),     # clock hands, numerals' ring
    # the diamond-topped tower: pale granite piers, 3 m bays and 3.9 m floors; its sloped top in glass
    'GranitePale':    dict(tile='piers', tu=6.0, tv=7.8, color=(0.62, 0.62, 0.64)),
    'GranitePaleTrim': dict(color=(0.62, 0.62, 0.64), cell=(1, 0), tu=4.0, tv=4.0),
    # Chicago's second set (chicago_sites.py). The white slab: 3 m bays, 4.1 m floors; the chevron tower: blue-grey
    # granite; the three stems by the river mouth: teal glass in three tones; the wave tower: white slabs, 3.2 m floors;
    # the lantern: rose concrete under a glass drum; the pinnacled tower: umber granite, paler with height; the swept
    # slab: buff granite, 2.9 m bays; the river's curve: green mirror glass, 4.1 m floors, on a striped stone foot
    'GraniteWhite':   dict(tile='piers', tu=6.1, tv=8.2, color=(0.86, 0.85, 0.82)),
    'GraniteWhiteTrim': dict(color=(0.86, 0.85, 0.82), cell=(1, 0), tu=4.0, tv=4.0),
    'GraniteSlate':   dict(tile='piers', tu=6.0, tv=8.0, color=(0.52, 0.52, 0.55)),
    'GraniteSlateTrim': dict(color=(0.52, 0.52, 0.55), cell=(1, 0), tu=4.0, tv=4.0),
    'GlassTealDeep':  dict(tile='curtain', tu=3.0, tv=6.4, color=(0.17, 0.36, 0.43)),
    'GlassTeal':      dict(tile='curtain', tu=3.0, tv=6.4, color=(0.28, 0.50, 0.57)),
    'GlassTealPale':  dict(tile='curtain', tu=3.0, tv=6.4, color=(0.45, 0.65, 0.70)),
    'WaveDecks':      dict(tile='balconies', tu=14.4, tv=12.8, color=(0.92, 0.92, 0.90)),
    'ConcreteRose':   dict(tile='piers', tu=6.0, tv=7.8, color=(0.66, 0.55, 0.49)),
    'ConcreteRoseTrim': dict(color=(0.66, 0.55, 0.49), cell=(1, 0), tu=4.0, tv=4.0),
    'GlassLantern':   dict(tile='curtain', tu=4.0, tv=8.0, color=(0.74, 0.78, 0.78)),
    'GraniteUmber':   dict(tile='piers', tu=6.0, tv=8.0, color=(0.52, 0.38, 0.31)),
    'GraniteUmberHigh': dict(tile='piers', tu=6.0, tv=8.0, color=(0.62, 0.50, 0.42)),
    'GraniteUmberTrim': dict(color=(0.56, 0.43, 0.36), cell=(1, 0), tu=4.0, tv=4.0),
    'GraniteBuff':    dict(tile='piers', tu=5.8, tv=8.2, color=(0.63, 0.57, 0.49)),
    'GraniteBuffTrim': dict(color=(0.63, 0.57, 0.49), cell=(1, 0), tu=4.0, tv=4.0),
    'LimestoneMart':  dict(tile='piers', tu=6.0, tv=7.4, color=(0.80, 0.74, 0.64)),       # the mart: 3 m bays, 3.7 m floors
    'LimestoneMartTrim': dict(color=(0.80, 0.74, 0.64), cell=(1, 0), tu=4.0, tv=4.0),
    'GlassRiver':     dict(tile='curtain', tu=3.0, tv=8.2, color=(0.24, 0.50, 0.43)),
    'MarbleGreen':    dict(color=(0.12, 0.20, 0.17), cell=(1, 0), tu=4.0, tv=4.0),
    # New York (newyork.py): office glass on the office tile, 1.5 m panes and 4.2 m floors (pale, crystal, blue-grey,
    # smoked behind the rod screen); on the fluted tile the deco slab's limestone piers (1.7 m bays, 3.8 m floors), a
    # grey masonry and the pale rod screen (the tile on its side: tu is eight floors, tv four lengths of slot); steel;
    # and the lit materials (cell (1, 1) of the plain tile glows where a city has the night layer: crown lights,
    # beacons, lobbies, screens, their colour the tint)
    'GlassPale':      dict(tile='office', tu=12.0, tv=16.8, color=(0.60, 0.66, 0.70)),
    'GlassCrystal':   dict(tile='office', tu=12.0, tv=16.4, color=(0.50, 0.60, 0.66)),
    'GlassBlueGrey':  dict(tile='office', tu=12.0, tv=16.0, color=(0.36, 0.43, 0.52)),
    'GlassSmoke':     dict(tile='office', tu=12.0, tv=16.8, color=(0.34, 0.37, 0.40)),
    'GlassRodScreen': dict(tile='fluted', tu=33.6, tv=14.0, color=(0.80, 0.79, 0.74)),
    'LimestoneSlab':  dict(tile='fluted', tu=13.6, tv=15.2, color=(0.70, 0.66, 0.58)),
    'MasonryGrey':    dict(tile='fluted', tu=14.4, tv=16.0, color=(0.56, 0.55, 0.53)),
    # its second set (newyork_sites.py): ivory, buff and black brick and travertine ribs on the fluted tile; sea-green
    # terracotta between ribbon windows on the office tile, 3.8 m floors; their trims, gilt, a verdigris roof
    'BrickIvory':     dict(tile='fluted', tu=13.6, tv=15.6, color=(0.80, 0.73, 0.60)),
    'BrickBuff':      dict(tile='fluted', tu=12.0, tv=15.2, color=(0.60, 0.47, 0.34)),
    'BrickBlack':     dict(tile='fluted', tu=11.2, tv=14.8, color=(0.115, 0.105, 0.10)),
    'StonePier':      dict(tile='fluted', tu=14.4, tv=15.6, color=(0.44, 0.42, 0.39)),
    'StonePierTrim':  dict(color=(0.42, 0.40, 0.37), cell=(1, 0), tu=4.0, tv=4.0),
    'TravertineRib':  dict(tile='fluted', tu=23.2, tv=16.0, color=(0.84, 0.80, 0.73)),
    'TerracottaSea':  dict(tile='office', tu=12.0, tv=15.2, color=(0.27, 0.50, 0.46)),
    'TrimIvory':      dict(color=(0.80, 0.73, 0.60), cell=(1, 0), tu=4.0, tv=4.0),
    'TrimBuff':       dict(color=(0.66, 0.56, 0.43), cell=(1, 0), tu=4.0, tv=4.0),
    'TrimBlack':      dict(color=(0.10, 0.092, 0.088), cell=(1, 0), tu=4.0, tv=4.0),
    'TrimSea':        dict(color=(0.24, 0.47, 0.43), cell=(1, 0), tu=4.0, tv=4.0),
    'Travertine':     dict(color=(0.84, 0.80, 0.73), cell=(1, 0), tu=4.0, tv=4.0),
    'LimestoneTrimNY': dict(color=(0.66, 0.62, 0.54), cell=(1, 0), tu=4.0, tv=4.0),
    'GiltTrim':       dict(color=(0.80, 0.56, 0.20), cell=(0, 1), tu=4.0, tv=4.0),
    'RoofVerdigris':  dict(color=(0.25, 0.42, 0.36), cell=(1, 0), tu=4.0, tv=4.0),
    'ScreenE':        dict(color=(0.15, 0.85, 0.72), cell=(1, 1), tu=4.0, tv=4.0),
    'ScreenF':        dict(color=(0.72, 0.25, 0.95), cell=(1, 1), tu=4.0, tv=4.0),
    'SteelGrey':      dict(color=(0.55, 0.56, 0.58), cell=(0, 1), tu=4.0, tv=4.0),
    'GlowWarm':       dict(color=(1.00, 0.86, 0.62), cell=(1, 1), tu=4.0, tv=4.0),
    'GlowWhite':      dict(color=(0.92, 0.95, 1.00), cell=(1, 1), tu=4.0, tv=4.0),
    'GlowRed':        dict(color=(1.00, 0.08, 0.05), cell=(1, 1), tu=4.0, tv=4.0),
    'ScreenA':        dict(color=(0.95, 0.30, 0.20), cell=(1, 1), tu=4.0, tv=4.0),
    'ScreenB':        dict(color=(0.20, 0.45, 0.95), cell=(1, 1), tu=4.0, tv=4.0),
    'ScreenC':        dict(color=(0.95, 0.80, 0.25), cell=(1, 1), tu=4.0, tv=4.0),
    'ScreenD':        dict(color=(0.85, 0.85, 0.90), cell=(1, 1), tu=4.0, tv=4.0),
    # Miami (miami.py): balcony slabs on white and sand condo towers, 3 m floors; aqua glass; stucco with punched
    # windows; red tile; deco trim and neon (lit, as above)
    'StuccoTrim':     dict(color=(0.88, 0.84, 0.72), cell=(1, 0), tu=4.0, tv=4.0),
    'DecoBlue':       dict(color=(0.30, 0.55, 0.78), cell=(1, 0), tu=4.0, tv=4.0),
    'NeonBlue':       dict(color=(0.20, 0.55, 1.00), cell=(1, 1), tu=4.0, tv=4.0),
    'NeonGreen':      dict(color=(0.25, 1.00, 0.55), cell=(1, 1), tu=4.0, tv=4.0),
    'DecoMint':       dict(color=(0.62, 0.84, 0.76), cell=(1, 0), tu=4.0, tv=4.0),
    'TrimCoral':      dict(color=(0.86, 0.60, 0.50), cell=(1, 0), tu=4.0, tv=4.0),
    'BalconyCoral':   dict(tile='balconies', tu=14.4, tv=12.4, color=(0.90, 0.74, 0.66)),
    'NeonPink':       dict(color=(1.00, 0.25, 0.60), cell=(1, 1), tu=4.0, tv=4.0),
    # its detail pass. The uvs of these come from the model (miami.py: whole bays an edge, a floor a row), so tu is
    # only the bay the model aims at (four a tile) and tv four floors
    'BalconyWhite':   dict(tile='balconies', tu=14.4, tv=12.4, color=(0.90, 0.89, 0.86)),
    'BalconySand':    dict(tile='balconies', tu=14.4, tv=12.4, color=(0.87, 0.73, 0.60)),
    'BalconyAqua':    dict(tile='balconies', tu=14.4, tv=12.4, color=(0.80, 0.90, 0.92)),
    'GlazeAqua':      dict(tile='glazing', tu=6.0, tv=12.4, color=(0.94, 0.96, 0.96)),
    'GlazeSand':      dict(tile='glazing', tu=6.0, tv=12.4, color=(0.87, 0.76, 0.64)),
    'StuccoCream':    dict(tile='stucco', tu=16.0, tv=14.4, color=(0.86, 0.79, 0.64)),
    'StuccoWhite':    dict(tile='stucco', tu=17.2, tv=14.0, color=(0.92, 0.91, 0.87)),
    'RoofTile':       dict(tile='stucco', tu=6.0, tv=16.0, color=(0.66, 0.30, 0.18)),
    'TrimWhite':      dict(color=(0.90, 0.89, 0.86), cell=(1, 0), tu=4.0, tv=4.0),
    'TrimSand':       dict(color=(0.87, 0.73, 0.60), cell=(1, 0), tu=4.0, tv=4.0),
    'GlowDeck':       dict(color=(0.30, 0.36, 0.42), cell=(1, 1), tu=4.0, tv=4.0),      # a parking deck's strip lights
    'LobbyWarm':      dict(color=(0.38, 0.24, 0.11), cell=(1, 1), tu=4.0, tv=4.0),      # the glass of a lit lobby
    # Chicago's detail pass. On the ribbed tile (twelve ribs a tile across, a joint every half tile up): louvres
    # (slats 0.35 m apart; the bundled tower lays the tile on its side with its own uvs, chicago.py louvres), the
    # setback tower's plant screens (blades 0.5 m apart), standing seams 1.2 m apart, balusters 0.3 m apart under a
    # rail (and the dome's ribs)
    'LouverRib':      dict(tile='ribbed', tu=4.2, tv=9.2, color=(0.055, 0.055, 0.06)),
    'ScreenSteel':    dict(tile='ribbed', tu=6.0, tv=9.0, color=(0.56, 0.60, 0.64)),
    'RoofSeam':       dict(tile='ribbed', tu=14.4, tv=12.0, color=(0.30, 0.37, 0.33)),
    'TerracottaRib':  dict(tile='ribbed', tu=3.6, tv=2.6, color=(0.84, 0.82, 0.76)),
    # the round twins on the decks tile: a column is a balcony bay (set by the model), four floors a tile
    'DeckFlats':      dict(tile='decks', tu=30.0, tv=10.96, color=(0.80, 0.78, 0.73)),
    'DeckGarage':     dict(tile='decks', tu=30.0, tv=11.6, color=(0.72, 0.70, 0.66)),
    'ConcreteDark':   dict(color=(0.20, 0.195, 0.185), cell=(0, 0), tu=4.0, tv=4.0),    # a deck seen under the slab above
    # the diamond's sloped top: 3 m panes set on the diamond's own edges (uvs by the model)
    'GlassFacet':     dict(tile='curtain', tu=6.0, tv=6.0, color=(0.52, 0.58, 0.64)),
    'Granite':        dict(color=(0.33, 0.31, 0.30), cell=(1, 0), tu=4.0, tv=4.0),      # a plaza's edge
    # glass
    'GlassDark':      dict(tile='curtain', tu=4.0, tv=12.0, color=(0.42, 0.47, 0.52)),    # lobbies: tall panes
    'GlassGrey':      dict(tile='curtain', tu=3.0, tv=7.9, color=(0.50, 0.55, 0.60)),     # grey tinted office glass
    'GlassClear':     dict(tile='curtain', tu=7.5, tv=9.0, color=(0.56, 0.66, 0.74)),     # the stadium's window
    # plain: one of the four finishes of the `plain` tile (cell), no pattern
    'StoneTrim':      dict(color=(0.66, 0.62, 0.55), cell=(1, 0), tu=4.0, tv=4.0),
    'Plaster':        dict(color=(0.82, 0.80, 0.74), cell=(1, 0), tu=4.0, tv=4.0),
    'Steel':          dict(color=(0.30, 0.31, 0.32), cell=(0, 1), tu=4.0, tv=4.0),
    'Roof':           dict(color=(0.30, 0.30, 0.29), cell=(0, 0), tu=8.0, tv=8.0),
    'Field':          dict(color=(0.08, 0.22, 0.06), cell=(0, 0), tu=8.0, tv=8.0),
    'Seats':          dict(color=(0.20, 0.05, 0.05), cell=(0, 0), tu=8.0, tv=8.0),
    'Screen':         dict(color=(0.015, 0.016, 0.02), cell=(1, 1), tu=8.0, tv=8.0),
}


class Canvas:
    """One tile in units of its cells: X across 0..cx (bays), Y up 0..cy (floors), wrapping."""

    def __init__(self, n, cx, cy):
        self.n, self.cx, self.cy = n, cx, cy
        self.X, self.Y = np.meshgrid((np.arange(n) + 0.5) / n * cx, ((np.arange(n) + 0.5) / n * cy)[::-1])
        self.fx, self.fy = self.X % 1, self.Y % 1
        self.ix, self.iy = np.floor(self.X).astype(int), np.floor(self.Y).astype(int)
        self.col = np.ones((n, n, 3), np.float32)
        self.hgt = np.zeros((n, n), np.float32)
        self.rough = np.full((n, n), 0.6, np.float32)
        self.metal = np.zeros((n, n), np.float32)
        self.ao = np.ones((n, n), np.float32)
        self.flat = np.zeros((n, n), np.float32)       # where the normal is forced upright (over a step in hgt)
        self.px, self.py = cx / n, cy / n

    def noise(self, k, seed, amp):
        """Periodic noise: a few random waves of whole periods."""
        rng = np.random.default_rng(seed)
        n = np.zeros((self.n, self.n), np.float32)
        for _ in range(24):
            a, b = rng.integers(-k, k + 1, 2)
            n += np.sin(2 * np.pi * (a * self.X / self.cx + b * self.Y / self.cy) + rng.random() * 6.283)
        return n / (n.std() or 1) * amp

    def per_cell(self, seed, sx=1, sy=1, shift=0.0):
        """A random number 0..1 for every cell (or every 1 / sx by 1 / sy part of one); shift slides the columns."""
        t = np.random.default_rng(seed).random((self.cy * sy, self.cx * sx)).astype(np.float32)
        return t[np.floor(self.Y * sy).astype(int) % (self.cy * sy), np.floor(self.X * sx + shift).astype(int) % (self.cx * sx)]

    def span(self, v, lo, hi, px):
        s = px * 0.7
        return np.clip((v - lo) / s + 0.5, 0, 1) * np.clip((hi - v) / s + 0.5, 0, 1)

    def rect(self, x0, x1, y0, y1):
        """Soft mask of the rectangle x0..x1, y0..y1 inside every cell."""
        return self.span(self.fx, x0, x1, self.px) * self.span(self.fy, y0, y1, self.py)

    def lay(self, mask, rgb=None, rough=None, metal=None, hgt=None, ao=None):
        if rgb is not None:
            rgb = np.asarray(rgb, np.float32)
            self.col = self.col * (1 - mask[..., None]) + (rgb if rgb.ndim == 3 else rgb[None, None, :]) * mask[..., None]
        for attr, v in (('rough', rough), ('metal', metal), ('hgt', hgt), ('ao', ao)):
            if v is not None:
                setattr(self, attr, getattr(self, attr) * (1 - mask) + v * mask)

    def shadow(self, mask, k):
        """Occlusion where the mask is: all of it in the arm map, 0.6 of it in the colour."""
        self.ao *= 1 - k * mask
        self.col *= (1 - 0.6 * k * mask)[..., None]

    def glass(self, mask, seed, lo=0.58, hi=0.72, rough=0.06, hgt=-1.0):
        """Panes that differ a little, cool grey, mirror-like."""
        tone = lo + (hi - lo) * self.per_cell(seed)
        self.lay(mask, tone[..., None] * np.array((0.88, 0.96, 1.05), np.float32), rough=rough, metal=1.0, hgt=hgt)

    def normal(self, depth):
        gx = (np.roll(self.hgt, -1, 1) - np.roll(self.hgt, 1, 1)) / 2 * depth * (1 - self.flat)
        gy = (np.roll(self.hgt, 1, 0) - np.roll(self.hgt, -1, 0)) / 2 * depth * (1 - self.flat)
        n = np.dstack([-gx, -gy, np.ones_like(gx)])
        n /= np.linalg.norm(n, axis=2, keepdims=True)
        return n * 0.5 + 0.5


def piers(c):
    c.col *= (0.95 + c.noise(5, 1, 0.03))[..., None]
    c.rough[:] = 0.5 + c.noise(4, 2, 0.05)
    strip = c.span(c.fx, PIER / 2, 1 - PIER / 2, c.px)
    joint = np.clip(c.rect(-1, 2, -0.01, 0.014) + c.rect(-1, 2, 0.5, 0.514), 0, 1) * (1 - strip)
    c.lay(joint, (0.6, 0.6, 0.6), hgt=-0.35, ao=0.8)                       # the stone panels of the pier
    c.lay(strip, (0.26, 0.27, 0.29), rough=0.28, metal=0.7, hgt=-1.0)      # spandrel: dark, a little glossy
    c.glass(strip * c.span(c.fy, 0.30, 0.975, c.py), 7)
    mull = strip * np.clip(c.rect(0.488, 0.512, -1, 2) + c.rect(-1, 2, 0.285, 0.31) + c.rect(-1, 2, 0.975, 1.01), 0, 1)
    c.lay(mull, (0.1, 0.1, 0.11), rough=0.45, metal=0.7, hgt=-0.75)
    d = np.minimum(c.fx, 1 - c.fx) - PIER / 2                              # into the strip from the pier's edge
    c.shadow(strip * np.clip(1 - d / 0.11, 0, 1), 0.5)
    return 5.0


def punched(c):
    c.col *= (0.95 + c.noise(6, 1, 0.03))[..., None]
    c.rough[:] = 0.58 + c.noise(5, 2, 0.04)
    joint = np.clip(c.rect(-0.01, 0.012, -1, 2) + c.rect(-1, 2, -0.01, 0.014), 0, 1)
    c.lay(joint, (0.62, 0.62, 0.62), hgt=-0.35, ao=0.8)                    # panel joints on the bay and floor lines
    c.lay(c.rect(0.19, 0.81, 0.06, 0.25), (0.86, 0.86, 0.86), hgt=-0.3)    # the spandrel: a sunk panel
    c.shadow(c.rect(0.19, 0.81, 0.21, 0.25) + c.rect(0.19, 0.23, 0.06, 0.25), 0.3)
    win = c.rect(0.19, 0.81, 0.33, 0.93)
    c.lay(np.clip(c.rect(0.16, 0.84, 0.30, 0.96) - win, 0, 1), (0.55, 0.55, 0.55), hgt=-0.5, ao=0.55)   # the reveal
    c.glass(win, 7)
    c.lay(c.rect(0.494, 0.506, 0.33, 0.93), (0.1, 0.1, 0.11), rough=0.45, metal=0.7, hgt=-0.8)
    c.shadow(c.rect(0.19, 0.81, 0.86, 0.93) + c.rect(0.19, 0.25, 0.33, 0.93), 0.35)   # the head and one jamb shade the pane
    c.lay(c.rect(0.14, 0.86, 0.275, 0.30), (0.98, 0.98, 0.98), hgt=0.3)    # sill
    return 5.0


def mirror(c):
    c.col[:] = (0.88 + 0.12 * c.per_cell(11))[..., None]
    c.rough[:] = 0.03 + 0.05 * c.per_cell(12)
    c.metal[:] = 1.0
    # every pane leans its own way a little and bows: the broken reflections of a mirror tower
    ax, ay = c.per_cell(13) - 0.5, c.per_cell(14) - 0.5
    c.hgt[:] = ax * (c.fx - 0.5) + ay * (c.fy - 0.5) + 0.3 * ((c.fx - 0.5) ** 2 + (c.fy - 0.5) ** 2)
    band = c.rect(-1, 2, -0.01, 0.12)                                      # the floor slab behind the glass
    c.col *= (1 - 0.38 * band)[..., None]
    c.rough += 0.08 * band
    frame = 1 - c.rect(0.035, 0.965, 0.02, 0.98)
    c.lay(frame, (0.13, 0.12, 0.11), rough=0.5, metal=0.7, ao=0.8)
    c.flat = np.clip(frame * 2, 0, 1)
    return 48.0                                                             # painted 8 times too steep: nscale 1 / 8


def curtain(c):
    c.glass(np.ones_like(c.fx), 21, 0.56, 0.72, rough=0.05, hgt=0.0)
    c.lay(c.rect(-1, 2, -0.01, 0.2), (0.27, 0.28, 0.30), rough=0.16, metal=0.9, hgt=-0.15)   # spandrel band
    frame = 1 - c.rect(0.03, 0.97, 0.02, 0.98)
    c.lay(frame, (0.15, 0.15, 0.16), rough=0.4, metal=0.8, hgt=0.6, ao=0.8)
    return 3.0


def stone(c):
    upper = (c.fy >= 0.5)
    bx = (c.fx + 0.5 * upper) % 1                                           # running bond: two courses a cell
    by = (c.fy * 2) % 1
    tone = np.where(upper, c.per_cell(31, shift=0.5), c.per_cell(32))
    c.col *= (0.90 + 0.08 * tone + c.noise(6, 33, 0.02))[..., None]
    c.rough[:] = 0.7 + c.noise(5, 34, 0.04)
    joint = 1 - c.span(bx, 0.012, 0.988, c.px) * c.span(by, 0.03, 0.97, c.py * 2)
    c.lay(joint, (0.56, 0.56, 0.56), hgt=-1.0, ao=0.7)
    return 3.0


def limestone(c):
    c.col *= (0.95 + c.noise(6, 41, 0.025))[..., None]
    c.rough[:] = 0.74 + c.noise(5, 42, 0.04)
    course = 1 - c.span((c.fy * 5) % 1, 0.05, 0.95, c.py * 5)              # five courses a floor
    c.lay(course * 0.6, (0.72, 0.72, 0.72), hgt=-0.25)
    pil = 1 - c.span(c.fx, 0.085, 0.915, c.px)                             # a pilaster strip on the bay line
    c.lay(pil, (1.0, 1.0, 1.0), hgt=0.5)
    c.shadow(c.span(c.fx, 0.085, 0.12, c.px), 0.3)
    c.lay(c.rect(-1, 2, -0.01, 0.07), (1.0, 1.0, 1.0), hgt=0.8)            # string course at the floor line
    c.shadow(c.rect(-1, 2, 0.93, 1.01), 0.35)                              # and its shadow on the wall under it
    arched = (c.iy % 2 == 0)
    head = (((c.fx - 0.5) / 0.17) ** 2 + ((c.fy - 0.70) / 0.155) ** 2 < 1) & (c.fy > 0.70) & arched
    surround = (((c.fx - 0.5) / 0.225) ** 2 + ((c.fy - 0.70) / 0.205) ** 2 < 1) & (c.fy > 0.70) & arched
    win = np.clip(c.rect(0.33, 0.67, 0.17, np.where(arched, 0.705, 0.74)) + head, 0, 1)
    arch = np.clip(c.rect(0.275, 0.725, 0.13, np.where(arched, 0.705, 0.79)) + surround, 0, 1)
    c.lay(np.clip(arch - win, 0, 1), (1.0, 1.0, 1.0), hgt=0.45)            # the architrave round the window
    hood = c.rect(0.25, 0.75, 0.80, 0.85) * ~arched                        # a flat hood over the square-headed one
    c.lay(hood, (1.0, 1.0, 1.0), hgt=0.9)
    c.shadow(c.rect(0.27, 0.73, 0.76, 0.80) * ~arched, 0.4)
    c.lay(c.rect(0.26, 0.74, 0.115, 0.15), (1.0, 1.0, 1.0), hgt=0.7)       # sill
    c.lay(win, (0.36, 0.40, 0.45), rough=0.1, metal=1.0, hgt=-1.0, ao=0.75)
    c.shadow(win * np.clip(1 - (c.fx - 0.33) / 0.06, 0, 1), 0.4)           # the jamb's shade on the glass
    bars = win * np.clip(c.rect(0.494, 0.506, -1, 2) + c.rect(-1, 2, 0.44, 0.452), 0, 1)
    c.lay(bars, (0.9, 0.9, 0.88), rough=0.5, metal=0.0, hgt=-0.8)
    return 5.0


def gold(c):
    c.col *= (0.94 + c.noise(5, 51, 0.04))[..., None]
    c.rough[:] = 0.27 + c.noise(6, 52, 0.06)
    c.metal[:] = 1.0
    c.hgt[:] = c.noise(7, 53, 0.06)
    seam = 1 - c.rect(0.012, 0.988, 0.012, 0.988)
    c.lay(seam, (0.72, 0.72, 0.72), rough=0.5, hgt=-0.5, ao=0.85)
    return 1.5


def panel(c):
    k = c.per_cell(3)
    c.col *= (0.90 + 0.10 * k + c.noise(8, 3, 0.015))[..., None]
    c.rough[:], c.metal[:] = 0.36 + 0.08 * k, 0.9
    c.rough += np.abs(c.noise(3, 4, 0.03))
    joint = 1 - c.rect(0.012, 0.988, 0.012, 0.988)
    c.lay(joint, (0.07, 0.07, 0.07), rough=0.8, metal=0.2, hgt=-1.0, ao=0.5)
    return 4.0


def cushion(c):
    b = np.sin(np.pi * c.fx) * np.sin(np.pi * c.fy)                        # an inflated pillow in each cell
    c.hgt[:] = b ** 0.6
    c.col[:] = (0.84 + 0.16 * b ** 0.5 + c.noise(5, 61, 0.01))[..., None]  # so the grid reads in flat light too
    c.rough[:] = 0.24
    seam = 1 - c.rect(0.025, 0.975, 0.025, 0.975)
    c.lay(seam, (0.42, 0.43, 0.45), rough=0.5, metal=0.6, ao=0.7)
    return 6.0


def ribbed(c):
    t = (c.fx * 6) % 1
    rib = 1 - np.abs(2 * t - 1)                                            # 0 in the groove, 1 on the rib
    c.hgt[:] = rib
    c.col *= (0.80 + 0.20 * rib + c.noise(6, 71, 0.035))[..., None]
    c.rough[:] = 0.86
    c.ao[:] = 0.7 + 0.3 * rib
    c.lay(c.rect(-1, 2, -0.01, 0.016), (0.66, 0.66, 0.66), hgt=-0.4)       # the line between two pours
    return 4.0


# The balconies tile's floor from the floor line up, as shares of a floor: the slab's edge, the railing's top, the
# glass wall's head under the soffit (miami.py builds the near level's balconies to the same shares). The stucco
# tile's rows: (row, the window's x0, x1, y0, y1 in its cell); the round-headed window springs at ARCH[0] and its
# head is ARCH[1] of a floor high, a semicircle where a bay is 0.8 of a floor
BALCONY = dict(slab=0.085, rail=0.42, head=0.93)
STUCCO = dict(sash=(0, 0.32, 0.68, 0.20, 0.82), deco=(1, 0.14, 0.86, 0.26, 0.76), arched=(2, 0.24, 0.76, 0.10, 0.788), roof=3)
ARCH = (0.58, 0.208)
AQUA = np.array((0.72, 0.95, 1.0), np.float32)


def _line(c, v, w, px):
    """Soft mask of the lines at the whole numbers of v, w wide."""
    return np.clip((w / 2 - np.minimum(v % 1, 1 - v % 1)) / (px * 0.7) + 0.5, 0, 1)


def balconies(c):
    """A bay a column, a floor a row, wrapping both ways. From the floor line up (BALCONY): the slab's edge, a glass
    railing with posts under a rail, the sliding glass wall behind it (frames, a curtain here and there, the shade
    of the slab above), the soffit. A home is two bays: a partition stands on every second bay line. The glass
    keeps its own aqua, so a material's colour tints the concrete."""
    B = BALCONY
    c.col *= (0.95 + c.noise(5, 111, 0.025))[..., None]
    c.rough[:] = 0.8 + c.noise(4, 112, 0.04)
    wall = c.span(c.fy, B['rail'], B['head'], c.py)
    tone = 0.30 + 0.16 * c.per_cell(113, sx=2)
    c.lay(wall, tone[..., None] * AQUA, rough=0.10, metal=1.0, hgt=-1.0)
    drop = B['head'] - (0.25 + 0.26 * c.per_cell(115, sx=2))                # a curtain or a blind, part of the way down
    c.lay(wall * (c.per_cell(114, sx=2) > 0.66) * c.span(c.fy, drop, B['head'], c.py), (0.70, 0.68, 0.63), rough=0.7, metal=0.0)
    c.lay(wall * np.clip(_line(c, c.fx * 2, 0.036, c.px * 2) + c.span(c.fy, B['head'] - 0.03, B['head'], c.py), 0, 1),
          (0.82, 0.82, 0.80), rough=0.5, metal=0.3, hgt=-0.7)               # the door frames, the head
    c.shadow(wall * np.clip((c.fy - 0.52) / 0.40, 0, 1), 0.55)
    part = _line(c, c.fx, 0.045, c.px) * (np.round(c.X).astype(int) % 2 == 0) * c.span(c.fy, B['slab'], B['head'], c.py)
    c.lay(part, (0.95, 0.95, 0.95), rough=0.8, metal=0.0, hgt=0.7)          # the partition between two homes
    c.lay(c.span(c.fy, B['head'], 1.01, c.py), (0.50, 0.50, 0.50), rough=0.85, metal=0.0, hgt=0.4)   # the soffit
    rail = c.span(c.fy, B['slab'], B['rail'], c.py) * (1 - part)
    c.lay(rail, (0.50 + 0.10 * c.per_cell(116, sx=3))[..., None] * AQUA, rough=0.08, metal=0.9, hgt=0.3)
    c.lay(rail * _line(c, c.fx * 3, 0.036, c.px * 3), (0.84, 0.84, 0.82), rough=0.45, metal=0.4, hgt=0.5)   # posts
    c.lay(c.span(c.fy, B['rail'] - 0.024, B['rail'], c.py), (0.90, 0.90, 0.88), rough=0.4, metal=0.4, hgt=0.7)
    c.lay(c.span(c.fy, -0.01, B['slab'], c.py), (1.0, 1.0, 1.0), rough=0.8, metal=0.0, hgt=1.0)
    c.shadow(c.span(c.fy, -0.01, 0.016, c.py), 0.22)                        # the drip under the slab's edge
    return 4.0


def glazing(c):
    """A pane a column, a floor a row, wrapping both ways: aqua glass (its own colour, as the balconies'), a pale
    slab line on the floor line with the dark of the floor's edge behind the glass over it, slim mullions and a
    transom at the railing's height, a blind in some panes."""
    tone = 0.50 + 0.16 * c.per_cell(121)
    c.col[:] = tone[..., None] * AQUA
    c.rough[:], c.metal[:], c.hgt[:] = 0.05, 1.0, -0.4
    c.lay(c.rect(0.03, 0.97, 0.56, 0.98) * (c.per_cell(122) > 0.72), (0.74, 0.76, 0.74), rough=0.5, metal=0.2)
    c.col *= (1 - 0.35 * c.rect(-1, 2, BALCONY['slab'], 0.20))[..., None]
    c.shadow(c.rect(-1, 2, 0.90, 1.01), 0.3)
    mull = np.clip(_line(c, c.fx, 0.03, c.px) + c.rect(-1, 2, BALCONY['rail'] - 0.02, BALCONY['rail']), 0, 1)
    c.lay(mull, (0.80, 0.82, 0.82), rough=0.4, metal=0.6, hgt=0.4)
    c.lay(c.rect(-1, 2, -0.01, BALCONY['slab']), (1.0, 1.0, 1.0), rough=0.8, metal=0.0, hgt=1.0)
    c.shadow(c.rect(-1, 2, -0.01, 0.016), 0.22)
    return 3.0


def stucco(c):
    """A floor a row; the rows do not wrap up, so the model lays a quad a floor (STUCCO). Row 0: a tall sash window
    in a reveal over a sill. Row 1: a wide steel window, an eyebrow over it with its shade on the wall, three
    racing stripes between two windows. Row 2: a round-headed window in a pale surround. Row 3: barrel roof tiles,
    six courses and twenty covers across, white for the material's colour."""
    row = lambda k: (c.iy == k).astype(np.float32)
    c.col *= (0.95 + c.noise(6, 131, 0.03))[..., None]
    c.rough[:] = 0.78 + c.noise(5, 132, 0.04)
    for name in ('sash', 'deco', 'arched'):
        k, x0, x1, y0, y1 = STUCCO[name]
        on = row(k)
        if name == 'arched':
            sp, ry = ARCH
            rx = (x1 - x0) / 2
            arch = lambda g: np.clip(c.rect(x0 - g, x1 + g, y0, sp) + (((c.fx - 0.5) / (rx + g)) ** 2 + ((c.fy - sp) / (ry + g * 0.8)) ** 2 < 1) * (c.fy >= sp), 0, 1)
            win, around = arch(0.0), arch(0.05)
            c.lay(np.clip(around - win, 0, 1) * on, (1.0, 1.0, 1.0), hgt=0.6)
            c.shadow(np.clip(arch(0.08) - around, 0, 1) * on, 0.2)
        else:
            win = c.rect(x0, x1, y0, y1)
            c.lay(np.clip(c.rect(x0 - 0.025, x1 + 0.025, y0 - 0.03, y1 + 0.03) - win, 0, 1) * on, (0.62, 0.62, 0.62), hgt=-0.5, ao=0.6)
        c.lay(win * on, (0.30 + 0.14 * c.per_cell(133))[..., None] * AQUA, rough=0.08, metal=1.0, hgt=-1.0)
        c.shadow(win * on * np.clip(1 - (y1 - c.fy) / 0.10, 0, 1), 0.45)   # the head shades the glass
        bars = _line(c, (c.fx - x0) / (x1 - x0) * (4 if name == 'deco' else 2), 0.05 if name == 'deco' else 0.07, c.px * 8) \
            + c.span(c.fy, y0 + (y1 - y0) * 0.56, y0 + (y1 - y0) * 0.56 + 0.022, c.py)
        c.lay(win * on * np.clip(bars, 0, 1), (0.86, 0.86, 0.84), rough=0.5, metal=0.0, hgt=-0.7)
        c.lay(c.rect(x0 - 0.04, x1 + 0.04, y0 - 0.055, y0 - 0.02) * on, (1.0, 1.0, 1.0), hgt=0.6)   # the sill
    deco = row(1)
    c.lay(c.rect(-1, 2, 0.84, 0.90) * deco, (1.0, 1.0, 1.0), hgt=1.0)      # the eyebrow, its shade under it
    c.shadow(c.rect(-1, 2, 0.76, 0.84) * deco * np.clip((c.fy - 0.76) / 0.08, 0, 1), 0.45)
    between = 1 - c.span(c.fx, 0.10, 0.90, c.px)
    for y in (0.42, 0.50, 0.58):
        c.lay(c.rect(-1, 2, y, y + 0.032) * between * deco, (0.34, 0.62, 0.88), hgt=0.3)
    tiles = row(3)
    cover = np.abs(np.sin(np.pi * c.fx * 5))                                # 0 in the pan, 1 on the cover's crown
    course = (c.fy * 6) % 1
    lum = (0.62 + 0.34 * cover) * (0.82 + 0.18 * c.per_cell(134, sx=5, sy=6)) * (1 - 0.5 * np.clip(1 - course / 0.16, 0, 1))
    c.lay(tiles, np.repeat(lum[..., None], 3, axis=2), rough=0.72, metal=0.0, hgt=cover * 0.8 + course * 0.4, ao=0.6 + 0.4 * cover)
    return 4.0


# their night masks (the night layer, below)
def _lit_homes(c, glass, home, seed, dark=2, offset=0.0):
    """Windows that light a home at a time: `home` numbers the cells' homes 0..7. A home's windows share the G number
    (plus `offset` for its second room, which so often lights with the first); the eight numbers are spread
    evenly, so every repeat of the tile has about the same share of lit homes; `dark` of the eight never light."""
    rng = np.random.default_rng(seed)
    order = rng.permutation(8)
    c.col[..., 0] = np.clip(glass, 0, 1) * (order[home] >= dark)
    c.col[..., 1] = ((order[home] + 0.5) / 8 + offset) % 1
    c.col[..., 2] = np.where(rng.random(8)[home] < 0.75, 0.25, 0.7)


def _lit_balconies(c):
    glass = c.rect(0.04, 0.96, BALCONY['rail'] + 0.02, BALCONY['head'] - 0.03)
    drawn = np.where(c.per_cell(114, sx=2) > 0.66, 0.55, 1.0)               # the curtains the tile paints
    _lit_homes(c, glass * drawn, c.ix // 2 + 2 * c.iy, 106, offset=0.14 * (c.ix % 2))


def _lit_glazing(c):
    split = np.array((2, 1, 3, 2))[c.iy]                                    # two rooms a floor, not the same width
    blind = np.where(c.per_cell(122) > 0.72, 0.6, 1.0)
    _lit_homes(c, c.rect(0.04, 0.96, 0.21, 0.97) * blind, (c.ix >= split) + 2 * c.iy, 107)


def _lit_stucco(c):
    """A room a window: most of the hotel's (row 1) can light, fewer of the hall's."""
    glass = np.zeros_like(c.fx)
    for name in ('sash', 'deco', 'arched'):
        k, x0, x1, y0, y1 = STUCCO[name]
        glass += c.rect(x0 + 0.01, x1 - 0.01, y0 + 0.01, min(y1, ARCH[0] + 0.1 if name == 'arched' else y1) - 0.01) * (c.iy == k)
    c.col[..., 0] = glass * (c.per_cell(108) > np.where(c.iy == 1, 0.1, 0.4))
    c.col[..., 1] = c.per_cell(109)
    c.col[..., 2] = np.where(c.per_cell(110) < 0.85, 0.25, 0.7)


def decks(c):
    """A round tower's floors: a column is one balcony bay, a row one floor. Columns 0 and 1 are flats: the slab's
    edge on the floor line, a railing of pickets under a rail, dark glass behind with a blind here and there, the
    shade of the slab above. Columns 2 and 3 are an open garage: the slab's edge with a kerb, the dark deck behind
    it, the backs of parked cars. Every column has the same pale pier on its two sides (the notch between two
    bays), so a face that keeps to one column (chicago.py deck_wall) meets its neighbour on a pier."""
    flats = (c.ix < 2).astype(np.float32)
    garage = 1 - flats
    c.col *= (0.94 + c.noise(5, 91, 0.03))[..., None]
    c.rough[:] = 0.8 + c.noise(4, 92, 0.04)
    inner = c.span(c.fx, 0.055, 0.945, c.px)                               # between the two piers
    # the flats: glass from the slab to the slab above, darker towards the top (the balcony above shades it)
    glass = inner * c.span(c.fy, 0.07, 0.93, c.py)
    c.glass(glass * flats, 93, 0.20, 0.36, rough=0.12, hgt=-1.0)
    blind = c.per_cell(94, sx=3) > 0.62                                    # a third of a bay: a blind or a curtain
    c.lay(glass * flats * blind * c.span(c.fy, 0.36, 0.80, c.py), (0.50, 0.48, 0.44), rough=0.7, metal=0.0)
    frame = c.span((c.fx * 3) % 1, 0.47, 0.53, c.px * 3) * c.span(c.fy, 0.07, 0.86, c.py)
    c.lay(glass * flats * frame, (0.13, 0.13, 0.13), rough=0.5, metal=0.3, hgt=-0.8)
    c.shadow(glass * flats * np.clip((c.fy - 0.42) / 0.44, 0, 1), 0.6)
    # (a dim panel behind the pickets: bright pickets on dark glass, a pixel wide from the street, shimmered)
    c.lay(inner * flats * c.span(c.fy, 0.07, 0.40, c.py) * 0.6, (0.24, 0.24, 0.25), rough=0.6, metal=0.2)
    picket = c.span((c.fx * 14) % 1, 0.36, 0.64, c.px * 14) * c.span(c.fy, 0.07, 0.40, c.py)
    c.lay(inner * flats * picket, (0.42, 0.42, 0.42), rough=0.5, metal=0.4, hgt=0.2)
    c.lay(inner * flats * c.span(c.fy, 0.385, 0.425, c.py), (0.66, 0.66, 0.66), rough=0.45, metal=0.4, hgt=0.5)   # the rail
    # the garage: the dark deck, the cars' backs on it (two a bay in column 2, one in column 3)
    void = inner * c.span(c.fy, 0.09, 0.90, c.py) * garage
    c.lay(void, (0.075, 0.075, 0.08), rough=0.9, metal=0.0, hgt=-1.0)
    c.shadow(void * np.clip((c.fy - 0.30) / 0.5, 0, 1), 0.55)
    paints = np.array(((0.52, 0.53, 0.55), (0.30, 0.07, 0.06), (0.16, 0.20, 0.30), (0.62, 0.60, 0.55), (0.11, 0.11, 0.12),
                       (0.36, 0.38, 0.40), (0.42, 0.30, 0.16), (0.70, 0.70, 0.70)), np.float32)
    for k, (x0, x1, col) in enumerate(((0.12, 0.40, 2), (0.60, 0.88, 2), (0.34, 0.62, 3))):
        car = c.rect(x0, x1, 0.09, 0.47) * (c.ix == col)
        tone = paints[(c.iy * 3 + k * 5 + c.ix) % len(paints)]
        c.lay(car, tone, rough=0.32, metal=0.6, hgt=-0.3)
        c.lay(c.rect(x0 + 0.03, x1 - 0.03, 0.31, 0.44) * (c.ix == col), (0.05, 0.06, 0.07), rough=0.1, metal=1.0, hgt=-0.5)
        lamps = np.clip(c.rect(x0 + 0.015, x0 + 0.06, 0.22, 0.27) + c.rect(x1 - 0.06, x1 - 0.015, 0.22, 0.27), 0, 1)
        c.lay(lamps * (c.ix == col), (0.45, 0.04, 0.03), rough=0.3, metal=0.0)
        c.shadow(c.rect(x0 - 0.02, x1 + 0.02, 0.06, 0.10) * (c.ix == col), 0.5)
    # both: the slab's edge across the floor line (a lip on top catching the light), its underside, the piers
    c.lay(c.span(c.fy, 0.86, 0.935, c.py), (0.50, 0.50, 0.50), hgt=0.3, rough=0.85, metal=0.0)        # underside
    edge = 1 - c.span(c.fy, 0.07, 0.935, c.py)
    c.lay(edge, (0.93, 0.93, 0.93), hgt=0.8, rough=0.8, metal=0.0)
    c.lay(c.span(c.fy, 0.035, 0.075, c.py), (1.0, 1.0, 1.0), hgt=1.0)      # the lip (the garage's kerb)
    pier = 1 - inner
    c.lay(pier, (0.90, 0.90, 0.90), hgt=0.6, rough=0.8, metal=0.0)
    d = np.minimum(c.fx, 1 - c.fx) - 0.055
    c.shadow(inner * (1 - edge) * np.clip(1 - d / 0.07, 0, 1), 0.4)
    return 4.0


def brick(c):
    c.col[:] = np.array((0.47, 0.215, 0.15), np.float32)
    c.col *= (0.95 + c.noise(7, 82, 0.04))[..., None]
    c.rough[:] = 0.86
    # courses of 7.5 cm in running bond, 28 bricks a bay: faint in the tile (a few pixels a brick), there for the
    # street, where the model lays its piers and spandrels on the tile's (atlanta_sites.py bricks)
    odd = np.floor(c.Y * 56).astype(int) % 2 == 1
    c.col *= (0.93 + 0.10 * c.per_cell(84, 1, 56))[..., None]              # a tone a course: cheap in the file
    bed = 1 - c.span((c.fy * 56) % 1, 0.16, 0.84, c.py * 56)
    head = (1 - c.span((c.fx * 28 + 0.5 * odd) % 1, 0.1, 0.9, c.px * 28)) * (1 - bed)
    c.lay(np.clip(bed * 0.5 + head * 0.14, 0, 1), (0.40, 0.33, 0.28))
    c.lay(1 - c.span(c.fx, MILL / 2, 1 - MILL / 2, c.px), hgt=0.6)         # the pier stands proud
    c.hgt -= 0.05 * bed
    x0, x1, y0, y1 = MILL / 2 + 0.02, 1 - MILL / 2 - 0.02, 0.27, 0.93
    win = c.rect(x0, x1, y0, y1)
    c.glass(win, 83, 0.34, 0.52, rough=0.12, hgt=-1.0)
    u, v = (c.fx - x0) / (x1 - x0), (c.fy - y0) / (y1 - y0)                # small panes: nine across, four up
    bars = np.clip(2 - c.span((u * 9) % 1, 0.08, 0.92, c.px * 11) - c.span((v * 4) % 1, 0.06, 0.94, c.py * 6), 0, 1)
    posts = 1 - c.span((u * 3) % 1, 0.045, 0.955, c.px * 4)
    c.lay(win * np.clip(bars * 0.75 + posts, 0, 1), (0.10, 0.12, 0.11), rough=0.55, metal=0.3)
    c.lay(win * posts, hgt=-0.7)                                           # only the posts stand out
    c.lay(c.rect(x0 - 0.01, x1 + 0.01, 0.225, 0.265), (0.60, 0.56, 0.49), rough=0.7, hgt=0.3)   # the sill
    c.shadow(c.rect(x0, x1, 0.84, 0.93) + c.rect(x0, x0 + 0.05, y0, y1), 0.45)
    c.shadow(c.rect(x0, x1, 0.18, 0.225), 0.3)
    return 4.0


def stripes(c):
    """One tile is a cream band over a brown one, 1.2 m: eight courses each, twelve bricks across in running bond."""
    dark = c.span(c.fy, 0.0, 0.5, c.py)
    cream, brown = np.array((0.74, 0.58, 0.37), np.float32), np.array((0.33, 0.19, 0.105), np.float32)
    c.col[:] = cream * (1 - dark[..., None]) + brown * dark[..., None]
    odd = np.floor(c.Y * 16).astype(int) % 2 == 1
    tone = np.where(odd, c.per_cell(91, 12, 16, 0.5), c.per_cell(93, 12, 16))
    c.col *= (0.88 + 0.14 * tone + c.noise(6, 92, 0.02))[..., None]
    c.rough[:] = 0.80 + 0.10 * tone
    bed = 1 - c.span((c.fy * 16) % 1, 0.10, 0.90, c.py * 16)
    head = (1 - c.span((c.fx * 12 + 0.5 * odd) % 1, 0.05, 0.95, c.px * 12)) * (1 - bed)
    c.lay(np.clip(bed + head, 0, 1) * 0.7, (0.50, 0.44, 0.36), rough=0.95, ao=0.75)
    c.lay(bed * 0.7, hgt=-0.45)                                             # only the bed joints in the normals: lines cost the file little
    return 2.5


def enamel(c):
    """White enamelled steel panels with open joints: a tone and a sheen a panel, a slight bow (the light slides on
    it), a dark gap between. No metalness: a white wall, not a mirror."""
    k = c.per_cell(151)
    c.col *= (0.89 + 0.11 * k)[..., None]                                  # flat tones: enamel has no grain, and noise costs the file
    c.rough[:] = 0.52 + 0.12 * c.per_cell(153)
    ax, ay = c.per_cell(155) - 0.5, c.per_cell(156) - 0.5
    c.hgt[:] = 0.5 * (ax * (c.fx - 0.5) + ay * (c.fy - 0.5)) - 0.9 * ((c.fx - 0.5) ** 4 + (c.fy - 0.5) ** 4) * 8
    joint = 1 - c.rect(0.016, 0.984, 0.016, 0.984)
    c.lay(joint * 0.8, (0.14, 0.14, 0.15), rough=0.9, hgt=-1.5, ao=0.45)
    c.shadow(c.rect(0.016, 0.984, 0.94, 0.984) * 0.5 + c.rect(0.016, 0.06, 0.016, 0.984) * 0.35, 0.16)   # the gap's shade on two edges
    return 3.0


BANDS = 0.40         # the share of a floor the bands tile paints as precast, from the floor line up


def bands(c):
    """A floor a row, a bay a column. From the floor line up: the precast spandrel (a joint on the bay line, a tone a
    panel, a chamfered top and a drip), then the ribbon of glass in its own dark blue-green with slim mullions."""
    c.col *= (0.90 + 0.10 * c.per_cell(161))[..., None]
    c.rough[:] = 0.80
    glass = c.span(c.fy, BANDS, 1.01, c.py)
    tone = 0.30 + 0.16 * c.per_cell(164, sx=2)
    c.lay(glass, tone[..., None] * np.array((0.55, 0.84, 1.0), np.float32), rough=0.07, metal=1.0, hgt=-1.0)
    c.lay(glass * (c.per_cell(165, sx=2) > 0.7) * c.span(c.fy, 0.80 - 0.2 * c.per_cell(166, sx=2), 1.0, c.py) * 0.6, (0.56, 0.58, 0.58), rough=0.5, metal=0.2)
    c.shadow(glass * np.clip(1 - (1 - c.fy) / 0.16, 0, 1), 0.6)             # the band above shades the glass
    c.lay(glass * np.clip(_line(c, c.fx * 2, 0.03, c.px * 2) + c.rect(-1, 2, BANDS, BANDS + 0.025), 0, 1), (0.16, 0.17, 0.18), rough=0.4, metal=0.7, hgt=-0.7)
    band = 1 - glass
    c.lay(band * _line(c, c.fx, 0.012, c.px), (0.45, 0.45, 0.45), hgt=-0.5, ao=0.7)
    c.lay(c.rect(-1, 2, BANDS - 0.05, BANDS), (1.0, 1.0, 1.0), hgt=0.5)    # the sill the glass stands on
    c.shadow(c.rect(-1, 2, -0.01, 0.03), 0.35)                              # the drip under the band
    return 4.0


def plain(c):
    """Four flat finishes, one a cell, for the materials without a pattern (MATS cell=(ix, iy)): matte (roofs),
    smooth (plaster, trim), steel, gloss (a dark screen). White: the colour comes from the vertex."""
    c.rough[:] = np.where(c.iy == 0, np.where(c.ix == 0, 0.9, 0.6), np.where(c.ix == 0, 0.45, 0.12))
    c.metal[:] = ((c.iy == 1) & (c.ix == 0)).astype(np.float32)
    return 1.0


def bond(c):
    """Common bond: two courses of headers in sixteen, the rest stretchers in running bond; a tone a brick, one in nine
    burnt darker, a pale joint."""
    row = np.floor(c.Y * 16).astype(int) % 16
    heads, odd = (row == 5) | (row == 13), row % 2 == 1
    tone = np.where(heads, c.per_cell(171, 16, 16), np.where(odd, c.per_cell(172, 8, 16, 0.5), c.per_cell(173, 8, 16)))
    burnt = tone > 0.89
    c.col *= np.where(burnt, 0.60, 0.74 + 0.16 * tone)[..., None]
    c.col *= (1 + c.noise(9, 174, 0.02))[..., None]
    c.rough[:] = 0.80 + 0.12 * tone
    n = np.where(heads, 16, 8)
    bed = 1 - c.span((c.fy * 16) % 1, 0.07, 0.93, c.py * 16)
    head = (1 - c.span((c.fx * n + 0.5 * (odd & ~heads)) % 1, 0.03, 0.97, c.px * n)) * (1 - bed)
    joint = np.clip(bed + head, 0, 1)
    c.lay(joint * 0.8, (0.94, 0.93, 0.90), rough=0.95, ao=0.8)
    c.lay(joint, hgt=-0.6)
    return 2.2


# the cells of the shops tile: (column, row from the bottom, columns, rows) in quarters of it; ten rooms, the rest halves
SHOPS = dict(clothes=(0, 0, 1, 1), grocer=(1, 0, 1, 1), bakery=(2, 0, 1, 1), cafe=(3, 0, 1, 1), books=(0, 1, 1, 1), plants=(1, 1, 1, 1), barber=(2, 1, 1, 1),
             folding=(3, 1, 1, 1), bar=(0, 2, 1, 1), hardware=(1, 2, 1, 1), door=(2, 2, 0.5, 1), sash=(2.5, 2, 0.5, 1), sash_blind=(3, 2, 0.5, 1),
             clay=(3.5, 2, 0.5, 1), bay=(0, 3, 1, 1), stripe_green=(1, 3, 1, 0.5), stripe_red=(1, 3.5, 1, 0.5), stripe_blue=(2, 3, 1, 0.5),
             corbel=(2, 3.5, 1, 0.5), transom=(3, 3, 1, 0.5), bills=(3, 3.5, 1, 0.5))
# the rooms: their place in the shop windows' atlas (tools/blender/buildings/shops.py: 4 x 3 cells of 512 x 672 px)
ROOMS = dict(clothes=0, grocer=1, bakery=2, cafe=3, books=4, plants=5, barber=6, folding=7, hardware=9, bar=10)
ROOM_ATLAS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', 'samples', 'public', 'buildings', 'shops.webp')


def shop_uv(name, u, v, e=0.006):
    """A point (0..1, 0..1) of one picture of the shops tile in the tile's uvs, a texel and a half inside its edges."""
    x, y, w, h = SHOPS[name]
    return (x + e + u * (w - 2 * e)) / 4, (y + e + v * (h - 2 * e)) / 4


def _rooms():
    """The atlas the city's own shop windows show, linear, its top row first: (height, width, rgba)."""
    import bpy
    img = bpy.data.images.load(ROOM_ATLAS)
    w, h = img.size
    a = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(a)
    bpy.data.images.remove(img)
    a = a.reshape(h, w, 4)[::-1].copy()
    a[..., :3] **= 2.2
    return a


_shop_glow = None        # the light of the rooms behind the shops tile's glass, kept for its night mask


def shops(c):
    global _shop_glow
    n = c.n
    glow = np.zeros((n, n), np.float32)
    rng = np.random.default_rng(181)

    class Cell:
        """One cell: rectangles in its own 0..1 coordinates (the canvas takes them while it is being painted)."""
        def __init__(self, name):
            x, y, w, h = SHOPS[name]
            self.on = (c.X >= x) & (c.X < x + w) & (c.Y >= y) & (c.Y < y + h)
            c.fx, c.fy, c.px, c.py = (c.X - x) / w, (c.Y - y) / h, c.cx / n / w, c.cy / n / h

        def box(self, x0, x1, y0, y1, rgb, rough=0.6, light=None, **kw):
            m = c.rect(x0, x1, y0, y1) * self.on
            c.lay(m, rgb, rough=rough, **kw)
            if light is not None:
                glow[:] = glow * (1 - m) + light * m
            return m

        def disc(self, x, y, rx, ry, rgb, light=None):
            d = np.hypot((c.fx - x) / rx, (c.fy - y) / ry)
            m = np.clip((1 - d) / (c.px / min(rx, ry)) + 0.5, 0, 1) * self.on
            c.lay(m, rgb)
            if light is not None:
                glow[:] = glow * (1 - m) + light * m

        def halo(self, x, y, r, k):
            """Lamp light on the room behind."""
            f = np.exp(-(((c.fx - x) / r) ** 2 + ((c.fy - y) / r) ** 2)) * k * self.on
            c.col[:] = c.col + f[..., None] * np.array((1.0, 0.78, 0.5), np.float32)
            glow[:] = np.maximum(glow, f * 1.2)

        def room(self, wall, floor, light=0.10):
            self.box(-0.1, 1.1, -0.1, 1.1, wall, rough=0.10, light=light, metal=0.0)
            self.box(-0.1, 1.1, -0.1, 0.16, floor)
            up = np.clip(c.fy, 0, 1) * self.on
            c.col[:] = c.col * (1 - 0.45 * up[..., None])                      # darker to the ceiling

        def pane(self, bars=(), rails=(), w=0.02, rgb=(0.09, 0.09, 0.09), edge=0.03):
            """The glass's sheen (a slanting reflection of the sky) and the sash round it."""
            c.rough[:] = np.where(self.on, 0.07, c.rough)
            sheen = np.clip(1 - np.abs((c.fx + 0.55 * c.fy) - 0.95) / 0.16, 0, 1) * 0.07 + np.clip(c.fy - 0.55, 0, 1) * 0.12
            c.col[:] = c.col + (sheen * self.on)[..., None] * np.array((0.75, 0.88, 1.0), np.float32)
            c.metal[:] = np.where(self.on, 0.12, c.metal)
            for x in bars:
                self.box(x - w / 2, x + w / 2, -0.1, 1.1, rgb, rough=0.5, light=0.0, metal=0.0, hgt=0.4)
            for y in rails:
                self.box(-0.1, 1.1, y - w / 2, y + w / 2, rgb, rough=0.5, light=0.0, metal=0.0, hgt=0.4)
            for r in ((-0.1, edge, -0.1, 1.1), (1 - edge, 1.1, -0.1, 1.1), (-0.1, 1.1, -0.1, edge), (-0.1, 1.1, 1 - edge, 1.1)):
                self.box(*r, rgb, rough=0.5, light=0.0, metal=0.0, hgt=0.5)

        def shop(self, name):
            """The room behind the glass and what stands in the window, as the city's other shop windows show them, seen
            square on: the part of the front from 0.5 to 2.8 m over the floor, 3.2 m wide."""
            k = ROOMS[name]
            left, top, seen = k % 4 * 512, k // 4 * 672, 0.5 + 2.3 * np.clip(c.fy, 0, 1)
            def look(y0, rows, metres, base):
                out = 0
                for a in (-0.25, 0.25):                                        # two of the atlas's pixels to one of ours
                    u = np.clip((c.fx + a * c.px) * 512 - 0.5, 0, 510.99)
                    v = np.clip((1 - (seen - base) / metres) * rows - 0.5, 0, rows - 1.01)
                    i, j = np.floor(u).astype(int), np.floor(v).astype(int)
                    du, dv = (u - i)[..., None], (v - j)[..., None]
                    at = lambda jj, ii: atlas[top + y0 + jj, left + ii]
                    out = out + ((at(j, i) * (1 - du) + at(j, i + 1) * du) * (1 - dv) + (at(j + 1, i) * (1 - du) + at(j + 1, i + 1) * du) * dv) / 2
                return out
            room, show = look(0, 384, 3.0, 0.0), look(384, 288, 1.8, 0.45)
            solid = np.clip((show[..., 3] - 24 / 255) / (1 - 24 / 255), 0, 1) * (seen < 2.25)
            rgb = room[..., :3] * 0.52 * (1 - solid[..., None]) + show[..., :3] * 0.80 * solid[..., None]
            c.col[:] = np.where(self.on[..., None], rgb, c.col)
            glow[:] = np.where(self.on, 0.95 - 0.30 * solid, glow)            # the picture lit from inside, the goods less than the room

    atlas = _rooms()
    white, dark = (0.80, 0.80, 0.80), (0.09, 0.09, 0.09)
    for name in ROOMS:
        q = Cell(name)
        q.shop(name)
        if name == 'folding':                                                  # glazed leaves that fold open to a patio
            q.pane((0.25, 0.5, 0.75), (0.30, 0.66), 0.022, white, 0.03)
        else:
            q.pane((0.5,) if name in ('clothes', 'cafe', 'books', 'barber', 'hardware') else (0.33, 0.67) if name in ('bar', 'plants') else (), (), 0.014, dark, 0.02)
    q = Cell('door')                                                          # one glazed leaf in a wood frame
    q.box(-0.1, 1.1, -0.1, 1.1, (0.62, 0.62, 0.62), rough=0.55, light=0.0)
    q.box(0.13, 0.87, 0.20, 0.94, (0.11, 0.10, 0.09), rough=0.08, light=0.16, metal=0.12, hgt=-0.8)
    q.box(0.15, 0.85, 0.60, 0.92, (0.17, 0.15, 0.13), rough=0.08, light=0.22)
    q.box(0.36, 0.64, 0.62, 0.74, (0.75, 0.72, 0.64), light=0.4)              # the card in the door: open
    q.box(0.13, 0.87, 0.03, 0.15, (0.50, 0.50, 0.50), rough=0.55, hgt=-0.4)
    q.box(0.90, 0.95, 0.40, 0.56, (0.68, 0.52, 0.24), rough=0.35, metal=0.8, hgt=0.6)
    q = Cell('transom')                                                       # small panes of ribbed glass over the shopfront
    tone = c.per_cell(185, 12, 6)
    q.box(-0.1, 1.1, -0.1, 1.1, (0.30, 0.33, 0.33), rough=0.22, light=0.30, metal=0.1)
    c.col[:] = np.where(q.on[..., None], c.col * (0.65 + 0.6 * tone[..., None]), c.col)
    lead = np.clip(2 - c.span((c.fx * 12) % 1, 0.06, 0.94, c.px * 12) - c.span((c.fy * 3) % 1, 0.05, 0.95, c.py * 3), 0, 1) * q.on
    c.lay(lead, (0.10, 0.10, 0.10), rough=0.5, hgt=0.4)
    glow *= 1 - lead
    for name, blind in (('sash', 0.0), ('sash_blind', 0.42)):                 # double-hung windows, near white frames
        q = Cell(name)
        q.box(-0.1, 1.1, -0.1, 1.1, (0.075, 0.08, 0.085), rough=0.06, light=0.10, metal=0.15)
        if blind:
            q.box(0.0, 1.0, 1 - blind, 1.0, (0.60, 0.56, 0.47), rough=0.5, light=0.34)
        else:
            q.box(0.0, 0.24, 0.0, 1.0, (0.44, 0.42, 0.38), rough=0.5, light=0.22)                # curtains drawn aside
            q.box(0.76, 1.0, 0.0, 1.0, (0.44, 0.42, 0.38), rough=0.5, light=0.22)
        q.pane((0.5,) if blind else (), (0.5,), 0.045, (0.80, 0.80, 0.78), 0.07)
        q.box(0.0, 1.0, 0.455, 0.478, (0.30, 0.30, 0.30))
    for name, rgb in (('stripe_green', (0.045, 0.17, 0.105)), ('stripe_red', (0.38, 0.05, 0.04)), ('stripe_blue', (0.05, 0.12, 0.27))):
        q = Cell(name)
        s = c.span((c.fx * 6) % 1, 0.0, 0.5, c.px * 6)[..., None]
        c.col[:] = np.where(q.on[..., None], np.array(rgb, np.float32) * s + np.array((0.76, 0.73, 0.65), np.float32) * (1 - s), c.col)
        c.rough[:] = np.where(q.on, 0.92, c.rough)
    q = Cell('corbel')                                                        # brick teeth, three courses deep, twelve a cell
    q.box(-0.1, 1.1, -0.1, 1.1, (0.80, 0.80, 0.80), rough=0.88)
    teeth = c.span((c.fx * 12) % 1, 0.22, 0.78, c.px * 12) * c.span(c.fy, 0.28, 0.70, c.py) * q.on
    c.lay(teeth, (0.90, 0.90, 0.90), hgt=1.0)
    c.shadow((1 - teeth) * c.span(c.fy, 0.28, 0.70, c.py) * q.on, 0.75)
    c.shadow(c.rect(-0.1, 1.1, 0.14, 0.28) * c.span((c.fx * 12 + 0.12) % 1, 0.22, 0.78, c.px * 12) * q.on, 0.45)
    c.lay(c.span((c.fy * 9) % 1, 0.0, 0.10, c.py * 9) * q.on * 0.6, (0.95, 0.94, 0.90), hgt=-0.3)
    q = Cell('clay')                                                          # barrel tiles: five columns, six rows
    lap, roll = (c.fy * 6) % 1, 0.5 - 0.5 * np.cos(2 * np.pi * c.fx * 5)
    k = (0.45 + 0.55 * roll) * (0.72 + 0.28 * lap) * (0.80 + 0.30 * c.per_cell(187, 10, 6))
    c.col[:] = np.where(q.on[..., None], k[..., None], c.col)
    c.rough[:] = np.where(q.on, 0.85, c.rough)
    c.hgt[:] = np.where(q.on, roll * 1.5 + lap * 0.5, c.hgt)
    q = Cell('bay')                                                           # the engine's door: panels, a row of lights
    q.box(-0.1, 1.1, -0.1, 1.1, (0.86, 0.86, 0.86), rough=0.42, light=0.0)
    for i in range(6):
        for j in range(5):
            x0, x1, y0, y1 = i / 6 + 0.018, (i + 1) / 6 - 0.018, j / 5 + 0.022, (j + 1) / 5 - 0.022
            if j == 3:
                q.box(x0, x1, y0, y1, (0.07, 0.075, 0.08), rough=0.07, light=0.4, metal=0.15, hgt=-0.8)
            else:
                m = q.box(x0, x1, y0, y1, (0.76, 0.76, 0.76), hgt=-0.5)
                c.shadow(m * c.rect(x0, x1, y1 - 0.02, y1), 0.5)
    q = Cell('bills')                                                         # gig bills pasted on a wall, two rows deep
    q.box(-0.1, 1.1, -0.1, 1.1, (0.30, 0.13, 0.09), rough=0.9, light=0.0)
    ink = [(0.62, 0.08, 0.06), (0.05, 0.22, 0.30), (0.80, 0.55, 0.08), (0.12, 0.10, 0.12), (0.70, 0.66, 0.56), (0.42, 0.10, 0.34), (0.08, 0.32, 0.16), (0.74, 0.28, 0.06)]
    for i in range(16):
        x, y = 0.012 + (i % 8) * 0.123 + rng.uniform(-0.01, 0.01), 0.05 + (i // 8) * 0.46 + rng.uniform(-0.03, 0.03)
        a, b = ink[int(rng.integers(8))], ink[int(rng.integers(8))]
        q.box(x, x + 0.112, y, y + 0.42, a, rough=0.85)
        q.disc(x + 0.056, y + 0.26, 0.036, 0.085, b if b != a else (0.80, 0.76, 0.66))
        for k in range(3):
            q.box(x + 0.014, x + 0.098 - 0.02 * k, y + 0.04 + k * 0.045, y + 0.062 + k * 0.045, (0.80, 0.77, 0.68) if a != ink[4] else (0.08, 0.08, 0.09))
    _shop_glow = np.clip(glow, 0, 1)
    return 2.0


def office(c):
    c.glass(np.ones_like(c.fx), 111, 0.54, 0.74, rough=0.05, hgt=0.0)
    blind = (c.per_cell(112) > 0.6) * c.rect(0.05, 0.95, 0.85 - 0.45 * c.per_cell(113), 0.97)
    c.lay(blind * 0.7, (0.62, 0.62, 0.60), rough=0.55, metal=0.3)                            # a blind part of the way down
    c.lay(c.rect(-1, 2, -0.01, 0.2), (0.27, 0.28, 0.30), rough=0.16, metal=0.9, hgt=-0.15)   # spandrel band
    frame = 1 - c.rect(0.05, 0.95, 0.02, 0.98)
    c.lay(frame, (0.15, 0.15, 0.16), rough=0.4, metal=0.8, hgt=0.6, ao=0.8)
    return 3.0


def fluted(c):
    c.col *= (0.95 + c.noise(6, 121, 0.03))[..., None]
    c.rough[:] = 0.62 + c.noise(5, 122, 0.04)
    d = np.minimum(c.fx, 1 - c.fx)                                         # from the bay line
    strip = c.span(c.fx, FLUTE / 2, 1 - FLUTE / 2, c.px)
    groove = (0.5 - 0.5 * np.cos(2 * np.pi * 3.5 * d / (FLUTE / 2))) * (1 - strip)    # seven ribs across a pier
    c.hgt[:] = -groove
    c.col *= (1 - 0.16 * groove)[..., None]
    c.ao[:] = 1 - 0.25 * groove
    c.lay(c.rect(-1, 2, -0.012, 0.014) * (1 - strip), (0.62, 0.62, 0.62), hgt=-0.5, ao=0.85)   # a joint a floor
    c.lay(strip, (0.30, 0.31, 0.33), rough=0.3, metal=0.6, hgt=-1.0)       # spandrel: dark metal, three raised bars
    bars = strip * c.span((c.fy / 0.09) % 1, 0.3, 0.8, c.py / 0.09) * c.span(c.fy, 0.02, 0.27, c.py)
    c.lay(bars * 0.6, (0.50, 0.50, 0.49), hgt=-0.7)
    c.glass(strip * c.span(c.fy, 0.30, 0.975, c.py), 123, rough=0.22)        # dull: the ribs' JPEG noise is in its normals
    mull = strip * np.clip(c.rect(-1, 2, 0.285, 0.31) + c.rect(-1, 2, 0.975, 1.01) + c.rect(-1, 2, 0.63, 0.645), 0, 1)
    c.lay(mull, (0.1, 0.1, 0.11), rough=0.45, metal=0.7, hgt=-0.75)
    c.shadow(strip * np.clip(1 - (d - FLUTE / 2) / 0.07, 0, 1), 0.5)       # the pier's shade on the strip
    return 5.0


def tile_of(mat):
    """The tile a material draws with, which is also its glTF material: one draw call a tile and level."""
    return MATS[mat].get('tile', 'plain')


def tint(mat, shade):
    """The vertex colour of a face corner: the material's colour times the baked shade (linear)."""
    return [c * shade for c in MATS[mat]['color']]


# cells: bays across and floors up in one tile; size in pixels; nscale: the glTF normal scale (a mirror's panes lean
# by a degree, three levels of an 8 bit map, so they are painted steeper and scaled back: JPEG noise shrinks with it);
# half: the maps kept at half that size; lit: the pixels of the night mask (else 128)
TILES = {
    'piers':     dict(paint=piers, cells=(2, 2), size=512),
    'punched':   dict(paint=punched, cells=(2, 2), size=512),
    'mirror':    dict(paint=mirror, cells=(4, 4), size=512, nscale=0.125),
    'curtain':   dict(paint=curtain, cells=(2, 2), size=512),
    'stone':     dict(paint=stone, cells=(2, 2), size=512),
    'limestone': dict(paint=limestone, cells=(2, 2), size=512),
    'gold':      dict(paint=gold, cells=(2, 2), size=256),
    'panel':     dict(paint=panel, cells=(2, 2), size=512),
    'cushion':   dict(paint=cushion, cells=(2, 2), size=256),
    'ribbed':    dict(paint=ribbed, cells=(2, 2), size=256),
    'balconies': dict(paint=balconies, cells=(4, 4), size=512),
    'glazing':   dict(paint=glazing, cells=(4, 4), size=512),
    'stucco':    dict(paint=stucco, cells=(4, 4), size=512),
    'brick':     dict(paint=brick, cells=(2, 2), size=512),
    'stripes':   dict(paint=stripes, cells=(1, 1), size=256),
    'enamel':    dict(paint=enamel, cells=(4, 4), size=256),
    'bands':     dict(paint=bands, cells=(2, 2), size=256),
    'plain':     dict(paint=plain, cells=(2, 2), size=32),
    'decks':     dict(paint=decks, cells=(4, 4), size=512),
    'office':    dict(paint=office, cells=(8, 4), size=512),
    'fluted':    dict(paint=fluted, cells=(8, 4), size=512),
    'bond':      dict(paint=bond, cells=(1, 1), size=512, half=('arm',)),
    'shops':     dict(paint=shops, cells=(4, 4), size=1024, half=('nor', 'arm'), lit=512),
}


def _save(arr, path, quality):
    import bpy
    n = arr.shape[0]
    img = bpy.data.images.new('tile', n, n, alpha=False)
    rgba = np.ones((n, n, 4), np.float32)
    rgba[..., :3] = np.clip(arr[::-1], 0, 1)
    img.pixels.foreach_set(rgba.ravel())
    img.filepath_raw, img.file_format = path, 'JPEG'
    img.save(quality=quality)
    bpy.data.images.remove(img)


def tile_files(name):
    return {k: f'tile_{name}_{k}.jpg' for k in QUALITY}


def paint(out_dir):
    """Writes every tile's three maps; returns {tile: {map: path}}."""
    out = {}
    for name, t in TILES.items():
        c = Canvas(t['size'], *t['cells'])
        depth = t['paint'](c)
        maps = dict(diff=np.clip(c.col, 0, 1) ** (1 / 2.2), nor=c.normal(depth),
                    arm=np.dstack([c.ao, np.clip(c.rough, 0.03, 1), np.clip(c.metal, 0, 1)]))
        out[name] = {}
        for k, f in tile_files(name).items():
            out[name][k] = os.path.join(out_dir, f)
            if k in t.get('half', ()):
                a = maps[k]
                maps[k] = (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4
            _save(maps[k], out[name][k], QUALITY[k])
    return out


def blender_materials(tiles):
    """tile -> bpy material: Principled with the tile (repeating) times the vertex colour (tint and shade), for the
    renders and the export; back faces culled as the engine culls them, so a face that looks the wrong way shows
    as a hole."""
    import bpy
    mats = {}
    for t in TILES:
        m = bpy.data.materials.new(t)
        m.use_backface_culling = True
        nt = m.node_tree
        b = nt.nodes['Principled BSDF']
        tex = {k: nt.nodes.new('ShaderNodeTexImage') for k in ('diff', 'nor', 'arm')}
        for k, n in tex.items():
            n.image = bpy.data.images.load(tiles[t][k])
            n.extension = 'REPEAT'
            if k != 'diff':
                n.image.colorspace_settings.name = 'Non-Color'
        if t == 'plain':
            tex['diff'].interpolation = tex['arm'].interpolation = 'Closest'
        col = nt.nodes.new('ShaderNodeVertexColor')
        col.layer_name = 'Color'
        mul = nt.nodes.new('ShaderNodeMix')
        mul.data_type, mul.blend_type = 'RGBA', 'MULTIPLY'
        mul.inputs['Factor'].default_value = 1.0
        nt.links.new(tex['diff'].outputs['Color'], mul.inputs['A'])
        nt.links.new(col.outputs['Color'], mul.inputs['B'])
        nt.links.new(mul.outputs['Result'], b.inputs['Base Color'])
        sep = nt.nodes.new('ShaderNodeSeparateColor')
        nt.links.new(tex['arm'].outputs['Color'], sep.inputs['Color'])
        nt.links.new(sep.outputs['Green'], b.inputs['Roughness'])
        nt.links.new(sep.outputs['Blue'], b.inputs['Metallic'])
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nm.inputs['Strength'].default_value = TILES[t].get('nscale', 1.0)
        nt.links.new(tex['nor'].outputs['Color'], nm.inputs['Color'])
        nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
        mats[t] = m
    return mats


def gltf_material(t, tex_index):
    """The glTF material of a tile; tex_index(tile, map) -> texture index in the file."""
    return dict(name=t,
                pbrMetallicRoughness=dict(baseColorTexture={'index': tex_index(t, 'diff')},
                                          metallicRoughnessTexture={'index': tex_index(t, 'arm')}),
                normalTexture={'index': tex_index(t, 'nor'), 'scale': TILES[t].get('nscale', 1.0)},
                occlusionTexture={'index': tex_index(t, 'arm')})


# ---------------------------------------------------------------- the night layer (newyork.py, miami.py)
# A city whose module sets LIT gets, beside each tile it uses that has windows, tile_<name>_lit.png (128 px, no colour
# space): R where the texel is window glass, G a number per window (cell) that the game adds to a hash of the tile
# repeat, so the on / off pattern does not repeat with the tile, B the light: < 0.5 warm, 0.5..0.9 cool, 1 always on
# (cell (1, 1) of the plain tile: crown lights, beacons, screens, which glow in their vertex colour). The game's
# emissive term (samples/shared/city-landmarks.js lightLandmarks) follows the generated buildings' night factor.
def _lit_windows(c, glass, seed):
    c.col[..., 0] = np.clip(glass, 0, 1)
    c.col[..., 1] = c.per_cell(seed)
    c.col[..., 2] = np.where(c.per_cell(seed + 1) < 0.72, 0.25, 0.7)


def _lit_grouped(c, glass, seed, runs, warm, twins=()):
    """Windows that light in groups: runs = for each of the tile's rows the cuts that part its windows into lengths
    sharing one number and one light (warm: the share of warm ones); twins: (row, column, row, column), the first
    window takes the second's number, a little off, so the two mostly light together. Each pane has its own
    brightness, more under the ceiling."""
    rng = np.random.default_rng(seed)
    g, b = np.zeros((c.cy, c.cx), np.float32), np.zeros((c.cy, c.cx), np.float32)
    for row, cuts in enumerate(runs):
        for x0, x1 in zip(cuts, cuts[1:]):
            g[row, x0:x1], b[row, x0:x1] = rng.random(), 0.25 if rng.random() < warm else 0.7
    for r0, x0, r1, x1 in twins:
        g[r0, x0] = (g[r1, x1] + 0.05) % 1
    dim = 0.55 + 0.45 * rng.random((c.cy, c.cx)).astype(np.float32)
    c.col[..., 0] = np.clip(glass, 0, 1) * dim[c.iy, c.ix] * (0.7 + 0.3 * c.fy)
    c.col[..., 1] = g[c.iy, c.ix]
    c.col[..., 2] = b[c.iy, c.ix]


def _lit_shops(c):
    """The rooms behind the shops tile's glass (paint() runs before), always on: each shines in its own colours."""
    k = _shop_glow.shape[0] // c.n
    c.col[..., 0] = _shop_glow.reshape(c.n, k, c.n, k).mean((1, 3)) * 0.75
    c.col[..., 2] = 1.0


LIT = {
    'shops':   _lit_shops,
    'piers':   lambda c: _lit_windows(c, c.span(c.fx, PIER / 2 + 0.03, 1 - PIER / 2 - 0.03, c.px) * c.span(c.fy, 0.31, 0.96, c.py), 101),
    'punched': lambda c: _lit_windows(c, c.rect(0.20, 0.80, 0.34, 0.92), 102),
    'curtain': lambda c: _lit_windows(c, c.rect(0.04, 0.96, 0.21, 0.97), 103),
    'balconies': _lit_balconies,
    'glazing': _lit_glazing,
    'stucco':  _lit_stucco,
    'mirror':  lambda c: _lit_windows(c, c.rect(0.04, 0.96, 0.13, 0.97), 105),
    'plain':   lambda c: c.col.__setitem__(Ellipsis, np.where(((c.ix == 1) & (c.iy == 1))[..., None], 1.0, 0.0) * np.array((1, 0, 1), np.float32)),
    'office':  lambda c: _lit_grouped(c, c.rect(0.07, 0.93, 0.22, 0.97), 131, ((0, 8), (0, 3, 5, 8), (0, 1, 5, 6, 8), (0, 2, 4, 7, 8)),
                                      0.4, ((1, 3, 0, 0), (1, 4, 0, 0), (3, 7, 2, 6))),
    'fluted':  lambda c: _lit_grouped(c, c.span(c.fx, FLUTE / 2 + 0.03, 1 - FLUTE / 2 - 0.03, c.px) * c.span(c.fy, 0.31, 0.96, c.py), 141,
                                      ((0, 1, 3, 4, 5, 6, 7, 8), (0, 1, 2, 3, 4, 6, 7, 8), (0, 2, 3, 4, 5, 6, 7, 8), (0, 1, 2, 3, 5, 6, 7, 8)),
                                      0.7, ((1, 0, 0, 0), (2, 5, 1, 5), (3, 7, 2, 7), (3, 1, 2, 0))),
}


def lit_file(name):
    return f'tile_{name}_lit.png'


def paint_lit(out_dir, used):
    """The night masks of the used tiles that have windows (LIT); returns {tile: path}."""
    import bpy
    out = {}
    for name in used:
        if name not in LIT:
            continue
        t = TILES[name]
        c = Canvas(t.get('lit', 128) if name != 'plain' else t['size'], *t['cells'])
        c.col[:] = 0.0
        LIT[name](c)
        out[name] = os.path.join(out_dir, lit_file(name))
        n = c.n
        img = bpy.data.images.new('lit', n, n, alpha=False)
        img.colorspace_settings.name = 'Non-Color'
        rgba = np.ones((n, n, 4), np.float32)
        rgba[..., :3] = np.clip(c.col[::-1], 0, 1)
        img.pixels.foreach_set(rgba.ravel())
        img.filepath_raw, img.file_format = out[name], 'PNG'
        img.save()
        bpy.data.images.remove(img)
    return out
