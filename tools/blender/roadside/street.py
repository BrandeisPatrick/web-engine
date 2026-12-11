"""Set B, the street: only the pieces the engine does not already make (docs/ASSETS.md "Prop": the signal mast,
arm, heads and pedestrian head, hydrant, trash can, meter, bollard, bench, bike rack, bus shelter and utility pole
with transformer exist in src/world/Furniture.js; the controller cabinet and the manhole exist only as nyc-night
demo files). Builders as in freeway.py: level in, (Parts, extras) out.

| Figure | Value | Source / rule of thumb |
|---|---|---|
| Signal controller cabinet | 1.12 wide x 1.42 tall x 0.66 deep on a 0.15 concrete pad; door +Z | NEMA TS2 base-mounted "P" cabinet, about 44 x 56 x 26 in |
| Manhole cover | 0.76 dia (30 in) with its frame, 8 mm proud of the road | common US frame and cover |
| Storm drain grate | 0.61 x 0.91 (24 x 36 in), 11 bars across the direction of travel, 42 mm gaps (bicycle safe) | standard inlet grate |
"""
from geo import Parts, planar, rounded

UP = (0, 1, 0)
CAB_W, CAB_Y0, CAB_Y1, CAB_D = 0.56, 0.15, 1.57, 0.33         # the cabinet's body: half width, bottom, top, half depth
CAB_DOOR = (0.52, 0.22, 1.50)                                 # the door on it: half width, bottom, top
CAB_VENT = (0.35, 0.28, 0.56)                                 # the louvres in the door: half width, bottom, top
SLATS = 5
MH_R, MH_COVER = 0.38, 0.345                                  # manhole: the frame's and the cover's radius
GRATE_W, GRATE_L, GRATE_FRAME, GRATE_BARS, GRATE_BAR = 0.305, 0.455, 0.05, 11, 0.0125


def grate_bar_z(k):
    return -GRATE_L + GRATE_FRAME + (2 * GRATE_L - 2 * GRATE_FRAME) * (k + 1) / (GRATE_BARS + 1)


def signal_cabinet(lod):
    P = Parts(lod)
    extras = dict(kind='free', H=1.63, door='+Z', smooth=30)
    front = planar('Cabinet', (-CAB_W, CAB_Y0, 0), (1, 0, 0), UP)
    back = planar('Cabinet', (CAB_W, CAB_Y0, 0), (-1, 0, 0), UP)
    body = dict(cap_mats=('Cabinet', 'Cabinet'), cap_uv=(front, back))
    if P.far:                                    # one box as wide as the hood, the front's picture fitted to it
        fit = [planar('Cabinet', (-sx * 0.59, CAB_Y0, 0), (sx, 0, 0), UP, 1.18, 1.63 - CAB_Y0) for sx in (1, -1)]
        P.box((-0.65, 0, -0.45), (0.65, 0.15, 0.45), 'Concrete', caps=(False, True))
        P.prism([(-0.59, CAB_Y0), (0.59, CAB_Y0), (0.59, 1.63), (-0.59, 1.63)], 0.37, -0.36, 'Galvanized',
                cap_mats=('Cabinet', 'Cabinet'), cap_uv=tuple(fit))
        return P, extras
    P.box((-0.65, 0, -0.45), (0.65, 0.15, 0.45), 'Concrete', caps=(False, True), chamfer=0.02 * P.hero)
    P.prism(rounded(2 * CAB_W, CAB_Y1 - CAB_Y0, 0.012, 0, (CAB_Y0 + CAB_Y1) / 2, 1) if P.hero
            else [(-CAB_W, CAB_Y0), (CAB_W, CAB_Y0), (CAB_W, CAB_Y1), (-CAB_W, CAB_Y1)], CAB_D, -CAB_D, 'Galvanized', **body)
    P.box((-0.59, CAB_Y1, -0.36), (0.59, 1.63, 0.38), 'Galvanized', chamfer=0.012 * P.hero)          # rain hood
    w, y0, y1 = CAB_DOOR
    door = [(-w, y0), (w, y0), (w, y1), (-w, y1)]
    P.prism(door, CAB_D + 0.008, CAB_D, 'Galvanized', (True, False), ('Cabinet', 'Cabinet'), cap_uv=(front, None))
    if not P.hero:
        P.box((0.40, 0.80, 0.338), (0.44, 0.98, 0.36), 'SteelDark')                                 # handle
        return P, extras
    P.prism(door, -CAB_D, -CAB_D - 0.008, 'Galvanized', (False, True), ('Cabinet', 'Cabinet'), cap_uv=(None, back))
    zf = CAB_D + 0.008
    P.box((0.395, 0.76, zf), (0.455, 1.02, zf + 0.006), 'Galvanized')                               # latch plate
    P.box((0.412, 0.80, zf + 0.006), (0.438, 0.98, zf + 0.030), 'SteelDark', chamfer=0.004)         # handle
    P.tube((0.425, 0.74, zf + 0.012), (0.425, 0.70, zf + 0.012), 0.014, 'SteelDark', n=6)           # padlock
    vw, v0, v1 = CAB_VENT
    for k in range(SLATS):                       # louvres: a sloped slat over a dark gap
        a, b, z = v0 + (v1 - v0) * k / SLATS, v0 + (v1 - v0) * (k + 0.8) / SLATS, zf + 0.018
        P.face([(-vw, a, z), (vw, a, z), (vw, b, zf), (-vw, b, zf)], 'Galvanized', toward=(0, 0.5, 1))
        P.face([(-vw, a, zf), (vw, a, zf), (vw, a, z), (-vw, a, z)], 'SteelDark', toward=(0, -1, 0))
        for sx in (-1, 1):
            P.face([(sx * vw, a, zf), (sx * vw, a, z), (sx * vw, b, zf)], 'Galvanized', toward=(sx, 0, 0))
    for y in (0.36, 0.86, 1.36):                 # hinges on the door's left edge
        P.tube((-w - 0.006, y - 0.045, zf - 0.002), (-w - 0.006, y + 0.045, zf - 0.002), 0.011, 'Galvanized', n=6)
    return P, extras


def manhole_cover(lod):
    P = Parts(lod)
    extras = dict(kind='free', H=0.008, D=0.76, flat=True, smooth=30)
    if P.far:
        return None, extras
    top = planar('Manhole', (-MH_R, 0, MH_R), (1, 0, 0), (0, 0, -1))
    rim = [(MH_R, 0.0), (MH_R, 0.005), (MH_R - 0.006, 0.008)] if P.hero else [(MH_R, 0.0), (MH_R, 0.008)]
    P.lathe(rim, 'Manhole', 32 if P.hero else 16, uv=top, cap_uv=top)
    return P, extras


def storm_drain_grate(lod):
    P = Parts(lod)
    w, l, h, f = GRATE_W, GRATE_L, 0.010, GRATE_FRAME
    extras = dict(kind='free', H=0.010, W=0.61, L=0.91, flat=True,
                  note='bars along X: lay it with X across the road', smooth=30)
    if P.far:
        return None, extras
    top = planar('Grate', (-w, 0, l), (1, 0, 0), (0, 0, -1))
    box = lambda lo, hi: P.box(lo, hi, 'Grate', caps=(False, True), uv=top, cap_uv=top)
    if not P.hero:                               # the bars are painted on the sheet
        box((-w, 0, -l), (w, h, l))
        return P, extras
    P.face([(-w + f, 0.001, -l + f), (w - f, 0.001, -l + f), (w - f, 0.001, l - f), (-w + f, 0.001, l - f)], 'Grate', top,
           UP)                                   # the dark opening under the bars
    box((-w, 0, -l), (w, h, -l + f))
    box((-w, 0, l - f), (w, h, l))
    box((-w, 0, -l + f), (-w + f, h, l - f))
    box((w - f, 0, -l + f), (w, h, l - f))
    for k in range(GRATE_BARS):
        z = grate_bar_z(k)
        box((-w + f, 0, z - GRATE_BAR), (w - f, h, z + GRATE_BAR))
    for x in (-0.085, 0.085):                    # cross ribs, a little below the bars' tops
        box((x - 0.006, 0, -l + f), (x + 0.006, h - 0.004, l - f))
    return P, extras


# name, builder, triangle budgets (hero, mid, far)
PIECES = [
    ('signal-cabinet', signal_cabinet, (1500, 120, 24)),
    ('manhole-cover', manhole_cover, (300, 80, 0)),
    ('storm-drain-grate', storm_drain_grate, (300, 20, 0)),
]
