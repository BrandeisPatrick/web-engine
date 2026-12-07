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
  slabs      floor slabs that wrap round a building as bands: a pale concrete edge with a lip, the dark band of
             glass and shadow under it with a few window frames (Miami's bayfront slabs)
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
    'SlabWhite':      dict(tile='slabs', tu=7.0, tv=6.0, color=(0.86, 0.85, 0.82)),
    'SlabSand':       dict(tile='slabs', tu=7.0, tv=6.0, color=(0.84, 0.76, 0.64)),
    'GlassAqua':      dict(tile='curtain', tu=3.0, tv=6.2, color=(0.42, 0.60, 0.64)),
    'StuccoCream':    dict(tile='punched', tu=6.0, tv=8.0, color=(0.86, 0.80, 0.66)),
    'StuccoWhite':    dict(tile='punched', tu=7.0, tv=6.4, color=(0.90, 0.89, 0.85)),
    'StuccoTrim':     dict(color=(0.88, 0.84, 0.72), cell=(1, 0), tu=4.0, tv=4.0),
    'TileRed':        dict(color=(0.52, 0.22, 0.13), cell=(0, 0), tu=4.0, tv=4.0),
    'DecoBlue':       dict(color=(0.30, 0.55, 0.78), cell=(1, 0), tu=4.0, tv=4.0),
    'NeonBlue':       dict(color=(0.20, 0.55, 1.00), cell=(1, 1), tu=4.0, tv=4.0),
    'NeonPink':       dict(color=(1.00, 0.25, 0.60), cell=(1, 1), tu=4.0, tv=4.0),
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


def slabs(c):
    """One floor a cell: the slab edge on top (a lip catching the light, its underside in shade), under it the dark
    band of glass behind the balcony, a frame in it at the middle of the cell."""
    c.col *= (0.94 + c.noise(5, 81, 0.03))[..., None]
    c.rough[:] = 0.8 + c.noise(4, 82, 0.04)
    band = c.rect(-1, 2, 0.02, 0.64)                                       # the dark band between two slabs
    c.glass(band, 83, 0.20, 0.34, rough=0.12, hgt=-1.0)
    c.shadow(c.rect(-1, 2, 0.44, 0.64), 0.45)                              # under the slab above: deep shade
    frames = band * np.clip(c.rect(0.49, 0.51, -1, 2) + c.rect(-0.01, 0.01, -1, 2), 0, 1)
    c.lay(frames, (0.16, 0.16, 0.16), rough=0.5, metal=0.3, hgt=-0.8)
    c.lay(c.rect(-1, 2, 0.64, 0.70), (0.62, 0.62, 0.62), hgt=0.6)          # the slab's underside, seen from below
    c.lay(c.rect(-1, 2, 0.92, 1.01), (1.0, 1.0, 1.0), hgt=1.0)             # the lip on top
    c.shadow(c.rect(-1, 2, 0.02, 0.07), 0.2)                               # the slab's foot at the floor line
    return 4.0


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


def plain(c):
    """Four flat finishes, one a cell, for the materials without a pattern (MATS cell=(ix, iy)): matte (roofs),
    smooth (plaster, trim), steel, gloss (a dark screen). White: the colour comes from the vertex."""
    c.rough[:] = np.where(c.iy == 0, np.where(c.ix == 0, 0.9, 0.6), np.where(c.ix == 0, 0.45, 0.12))
    c.metal[:] = ((c.iy == 1) & (c.ix == 0)).astype(np.float32)
    return 1.0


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
# by a degree, three levels of an 8 bit map, so they are painted steeper and scaled back: JPEG noise shrinks with it)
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
    'slabs':     dict(paint=slabs, cells=(2, 2), size=256),
    'plain':     dict(paint=plain, cells=(2, 2), size=32),
    'decks':     dict(paint=decks, cells=(4, 4), size=512),
    'office':    dict(paint=office, cells=(8, 4), size=512),
    'fluted':    dict(paint=fluted, cells=(8, 4), size=512),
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


LIT = {
    'piers':   lambda c: _lit_windows(c, c.span(c.fx, PIER / 2 + 0.03, 1 - PIER / 2 - 0.03, c.px) * c.span(c.fy, 0.31, 0.96, c.py), 101),
    'punched': lambda c: _lit_windows(c, c.rect(0.20, 0.80, 0.34, 0.92), 102),
    'curtain': lambda c: _lit_windows(c, c.rect(0.04, 0.96, 0.21, 0.97), 103),
    'slabs':   lambda c: _lit_windows(c, c.rect(-1, 2, 0.06, 0.60), 104),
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
        c = Canvas(128 if name != 'plain' else t['size'], *t['cells'])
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
