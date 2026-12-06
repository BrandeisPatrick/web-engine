"""Set B, the street: only the pieces the engine does not already make (docs/ASSETS.md "Prop": the signal mast,
arm, heads and pedestrian head, hydrant, trash can, meter, bollard, bench, bike rack, bus shelter and utility pole
with transformer exist in src/world/Furniture.js; the controller cabinet and the manhole exist only as nyc-night
demo files).

| Figure | Value | Source / rule of thumb |
|---|---|---|
| Signal controller cabinet | 1.12 wide x 1.42 tall x 0.66 deep on a 0.15 concrete pad; door +Z | NEMA TS2 base-mounted "P" cabinet, about 44 x 56 x 26 in |
| Manhole cover | 0.76 dia (30 in), 8 mm proud of the road | common US frame and cover |
| Storm drain grate | 0.61 x 0.91 (24 x 36 in), bars across the direction of travel (bicycle safe) | standard inlet grate |
"""
from geo import Parts


def signal_cabinet():
    P = Parts()
    P.box((-0.65, 0, -0.45), (0.65, 0.15, 0.45), 'Concrete')
    P.box((-0.56, 0.15, -0.33), (0.56, 1.57, 0.33), 'Galvanized')
    P.box((-0.59, 1.57, -0.36), (0.59, 1.63, 0.38), 'Galvanized')                   # rain hood
    P.box((-0.52, 0.22, 0.33), (0.52, 1.50, 0.338), 'Galvanized')                   # door
    P.box((0.40, 0.80, 0.338), (0.44, 0.98, 0.36), 'SteelDark')                     # handle
    for k in range(3):                                                               # louvres
        y = 0.32 + 0.07 * k
        P.box((-0.35, y, 0.338), (0.35, y + 0.03, 0.352), 'SteelDark')
    return P, dict(kind='free', H=1.63, door='+Z', smooth=30)


def manhole_cover():
    P = Parts().tube((0, 0, 0), (0, 0.008, 0), 0.38, 'SteelDark', n=20)
    return P, dict(kind='free', H=0.008, D=0.76, flat=True, smooth=30)


def storm_drain_grate():
    P = Parts()
    w, l, h, f = 0.305, 0.455, 0.010, 0.05
    nb = (True, False)
    P.box((-w + f, 0, -l + f), (w - f, 0.001, l - f), 'SteelDark', caps=(False, True))   # the dark opening
    P.box((-w, 0, -l), (w, h, -l + f), 'Galvanized', caps=nb[::-1])
    P.box((-w, 0, l - f), (w, h, l), 'Galvanized', caps=nb[::-1])
    P.box((-w, 0, -l + f), (-w + f, h, l - f), 'Galvanized', caps=nb[::-1])
    P.box((w - f, 0, -l + f), (w, h, l - f), 'Galvanized', caps=nb[::-1])
    for k in range(5):
        z = -l + f + (2 * l - 2 * f) * (k + 1) / 6
        P.box((-w + f, 0, z - 0.0125), (w - f, h, z + 0.0125), 'Galvanized', caps=nb[::-1])
    return P, dict(kind='free', H=0.010, W=0.61, L=0.91, flat=True, note='bars along X: lay it with X across the road',
                   smooth=30)


PIECES = [
    ('signal-cabinet', signal_cabinet, 800),
    ('manhole-cover', manhole_cover, 100),
    ('storm-drain-grate', storm_drain_grate, 100),
]
