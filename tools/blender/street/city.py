"""City flavour: a few pieces each that make one city read as itself (neutral: no agency marks, colours or lettering).

| Figure | Value | Source / rule of thumb |
|---|---|---|
| Sidewalk shed (New York) | 3.05 m bays, deck 3.0 deep at 3.0-3.2 m, 1.07 m plywood parapet on the kerb side, posts 0.10 square | NYC Building Code 3307.6: 8 ft clear under the deck, 42 in parapet; bays of 8-10 ft |
| Steam vent stack (New York) | 0.76 dia x 3.0 on a 1.1 dia base, banded | utility steam diversion stacks, about 2.5 ft wide, 10-12 ft tall, orange with white reflective bands |
| Subway stair railing (New York) | 1.52 m modules, 1.07 high, 50 mm posts, pickets at 0.11 | stair enclosures 42 in, 4 in sphere rule |
| Subway entrance (New York) | opening 1.9 x 5.5, railings on three sides, two lamp posts 2.6 m with 0.36 globes, blank plates | street stair entrances 5-7 ft wide; globes on posts either side of the opening |
| Median planter (Chicago) | 6.0 x 0.45 x 1.5, round ends, shrubs | raised boulevard median planters, 18 in curbs |
| Ornate railing (Chicago) | 2.4 m modules, 1.12 high, ring band under the top rail | cast-iron style park and bridge railings |
| Palm planter ring (Miami) | 1.9 dia x 0.50, opening 1.2 dia | round planter rings round a palm trunk |
| Coral-stone wall (Miami) | 2.0 m modules, 0.76 high, 0.35 thick, cap 0.40 | oolitic limestone garden walls, 30 in |
| Pastel bench (Miami) | 1.80 long, concrete ends, steel slats | seafront benches, seat 18 in |
| Brick planter wall (Atlanta) | 2.4 m modules, 0.60 high, 0.90 deep, 0.2 brick walls | raised brick planters along downtown sidewalks |
| Transit shelter (Atlanta) | 6.0 x 3.0 x 2.0, curved roof, two columns 0.24 dia, glass back | large bus-rapid-transit style shelters, 20 ft |
"""
import math

from kit import (BLACK, CREAM, DGREEN, GREY, ORANGE, UP, WHITE, blk, blob, card, hoop, obox, piece, plate, prism_x, rounded,
                 seg, tint)

GALV, IRON, PAINT, LENS, PLASTIC = 'Street Galv', 'Street Iron', 'Street Paint', 'Street Lens', 'Street Plastic'
CONC, TIMBER, GLASS, RUBBER, FOLIAGE = 'Street Concrete', 'Street Timber', 'Street Glass', 'Street Rubber', 'Street Foliage'
MASONRY = 'Street Masonry'
SOIL = (0.05, 0.035, 0.022)
SHED_GREEN = (0.03, 0.09, 0.05)
SUBWAY_GREEN = (0.02, 0.06, 0.04)


def railing(P, a, b, h=1.07, step=0.11, post=0.05):
    """A railing from a to b (points on the ground, along X or Z): posts at both ends, top and bottom rails, pickets."""
    ax, az = a
    bx, bz = b
    L = math.hypot(bx - ax, bz - az)
    ux, uz = (bx - ax) / L, (bz - az) / L
    p = post / 2
    for x, z in (a, b):
        blk(P, (x - p, 0.0, z - p), (x + p, h, z + p), IRON)
    q = lambda s, y, w: ((ax + ux * s - (w if uz else 0), y, az + uz * s - (w if ux else 0)),
                         (ax + ux * s + (w if uz else 0), y, az + uz * s + (w if ux else 0)))
    for y0, y1 in ((h - 0.06, h - 0.005), (0.08, 0.12)):
        lo, hi = q(p, y0, 0.02)[0], q(L - p, y1, 0.02)[1]
        blk(P, tuple(map(min, lo, hi)), tuple(map(max, lo, hi)), IRON, True)
    if P.far:
        return
    n = int((L - post) / step)
    for i in range(1, n + 1):
        s = p + (L - post) * i / (n + 1)
        lo, hi = q(s - 0.008, 0.12, 0.008)[0], q(s + 0.008, h - 0.06, 0.008)[1]
        blk(P, tuple(map(min, lo, hi)), tuple(map(max, lo, hi)), IRON)


# ---------------------------------------------------------------- New York
@piece('sidewalkShed', 'city', (200, 60), 4000, place='New York: over the sidewalk in front of a building under '
       'works; building face at z = 0, kerb side z = -3.0; repeats along +X', kind='module', L=3.05, city='new-york')
def sidewalk_shed(P):
    s0 = len(P.faces)
    for z in (-2.9, -0.15):
        blk(P, (-0.05, 0.0, z - 0.05), (0.05, 3.0, z + 0.05), PAINT)
    blk(P, (-0.05, 3.0, -3.0), (0.05, 3.15, 0.0), PAINT, True)                                  # cross beam
    blk(P, (0.0, 3.0, -2.98), (3.05, 3.15, -2.88), PAINT, True)                                 # kerb-side beam
    blk(P, (0.0, 3.15, -3.0), (3.05, 3.2, 0.0), PAINT, True)                                    # deck
    blk(P, (0.0, 3.2, -3.0), (3.05, 4.27, -2.97), PAINT, True)                                  # parapet
    tint(P, s0, SHED_GREEN)
    if not P.far:
        s0 = len(P.faces)
        P.face([(1.3, 2.995, -1.6), (1.75, 2.995, -1.6), (1.75, 2.995, -1.4), (1.3, 2.995, -1.4)], LENS, toward=(0, -1, 0))
        tint(P, s0, WHITE)


@piece('steamStack', 'city', (320, 24), 1200, place='New York: in the road over a vent, or the parking lane',
       city='new-york')
def steam_stack(P):
    n = seg(P, 14)
    s0 = len(P.faces)
    P.lathe([(0.55, 0.0), (0.55, 0.1), (0.42, 0.3), (0.38, 0.3)], PLASTIC, n, caps=(False, False))
    tint(P, s0, ORANGE)
    bands = [(0.3, 0.9, ORANGE), (0.9, 1.15, WHITE), (1.15, 1.8, ORANGE), (1.8, 2.05, WHITE), (2.05, 2.75, ORANGE),
             (2.75, 3.0, WHITE)] if not P.far else [(0.3, 3.0, ORANGE)]
    for y0, y1, c in bands:
        s0 = len(P.faces)
        P.lathe([(0.38, y0), (0.38, y1)], PLASTIC, n, caps=(False, False))
        tint(P, s0, c)
    s0 = len(P.faces)
    P.lathe([(0.38, 3.0), (0.34, 3.0)], RUBBER, n, caps=(False, True))                         # the open top
    tint(P, s0, BLACK)


@piece('subwayRailing', 'city', (220, 30), 1200, place='New York: round a stair opening; repeats along +X',
       kind='module', L=1.52, city='new-york')
def subway_railing(P):
    s0 = len(P.faces)
    railing(P, (0.0, 0.0), (1.52, 0.0))
    tint(P, s0, SUBWAY_GREEN)


@piece('subwayEntrance', 'city', (1700, 120), 6000, place='New York: wide sidewalks, the open end (-Z) facing along the '
       'sidewalk; code cuts the opening', city='new-york')
def subway_entrance(P):
    s0 = len(P.faces)
    railing(P, (-0.95, -2.75), (-0.95, 2.75))
    railing(P, (0.95, -2.75), (0.95, 2.75))
    railing(P, (-0.95, 2.75), (0.95, 2.75))
    tint(P, s0, SUBWAY_GREEN)
    s0 = len(P.faces)
    P.face([(-0.93, 0.004, -2.73), (0.93, 0.004, -2.73), (0.93, 0.004, 2.73), (-0.93, 0.004, 2.73)], RUBBER, toward=UP)
    tint(P, s0, BLACK)                                                                          # the stair well
    for x in (-0.95, 0.95):
        s0 = len(P.faces)
        P.lathe([(0.09, 0.0), (0.09, 0.3), (0.05, 0.4), (0.045, 2.4), (0.08, 2.45)], IRON, seg(P, 8), c=(x, -2.75))
        tint(P, s0, SUBWAY_GREEN)
        s0 = len(P.faces)
        if P.far:
            blk(P, (x - 0.18, 2.45, -2.93), (x + 0.18, 2.81, -2.57), LENS)
        else:
            P.lathe([(0.06, 2.45), (0.15, 2.5), (0.18, 2.62), (0.15, 2.74), (0.05, 2.8)], LENS, 10, c=(x, -2.75))
        tint(P, s0, (0.9, 0.9, 0.85))
        if not P.far:
            plate(P, 0.42, 0.24, (x, 2.1, -2.75 - 0.06), t=0.006)                              # blank plates


# ---------------------------------------------------------------- Chicago
@piece('medianPlanter', 'city', (300, 40), 3000, place='Chicago: boulevard medians, long side along the road',
       city='chicago')
def median_planter(P):
    prof = rounded(6.0, 1.5, 0.75, n=seg(P, 6))
    P.prism_y(prof, 0.0, 0.45, CONC, caps=(False, True))
    if P.far:
        P.box((-2.6, 0.45, -0.5), (2.6, 0.9, 0.5), FOLIAGE)
        return
    s0 = len(P.faces)
    P.face([(x * 0.92, 0.452, z * 0.85) for x, z in prof], CONC, toward=UP)
    tint(P, s0, SOIL)
    for i, x in enumerate((-2.0, -0.7, 0.6, 1.9)):
        blob(P, (x, 0.65, 0.0), (0.6, 0.35, 0.5), FOLIAGE, nu=8, nv=4, seed=i + 7)


@piece('ornateRailing', 'city', (640, 40), 3000, place='Chicago: parks, bridges, riverwalk edges; repeats along +X',
       kind='module', L=2.4, city='chicago')
def ornate_railing(P):
    railing(P, (0.0, 0.0), (2.4, 0.0), h=1.12, step=0.15, post=0.06)
    s0 = len(P.faces)
    P.lathe([(0.045, 1.12), (0.05, 1.15), (0.04, 1.2), (0.01, 1.22)], IRON, seg(P, 6))           # post finial
    tint(P, s0, (0.03, 0.03, 0.03))
    if not P.far:
        blk(P, (0.03, 0.88, -0.012), (2.37, 0.9, 0.012), IRON, True)                            # rail under the rings
        for i in range(10):
            hoop(P, (0.15 + 0.235 * i, 0.97, 0.0), 0.06, 0.008, IRON, n=6, m=3, axis='z')


# ---------------------------------------------------------------- Miami
@piece('palmRing', 'city', (200, 24), 1200, place='Miami: round a palm on wide sidewalks and medians', city='miami')
def palm_ring(P):
    n = seg(P, 16)
    s0 = len(P.faces)
    P.lathe([(0.95, 0.0), (0.95, 0.45), (0.98, 0.45), (0.98, 0.5), (0.6, 0.5), (0.6, 0.42)], CONC, n, caps=(False, False))
    tint(P, s0, (0.72, 0.62, 0.5))
    s0 = len(P.faces)
    P.lathe([(0.6, 0.42), (0.15, 0.42)], CONC, n, caps=(False, False))
    tint(P, s0, SOIL)


@piece('coralWall', 'city', (30, 24), 1500, place='Miami: front gardens, lots; repeats along +X', kind='module', L=2.0,
       city='miami')
def coral_wall(P):
    s0 = len(P.faces)
    blk(P, (0.0, 0.0, -0.175), (2.0, 0.7, 0.175), MASONRY)
    tint(P, s0, (0.55, 0.47, 0.33))
    s0 = len(P.faces)
    blk(P, (0.0, 0.7, -0.2), (2.0, 0.76, 0.2), CONC, True)
    tint(P, s0, (0.72, 0.68, 0.58))


@piece('pastelBench', 'city', (200, 30), 1500, place='Miami: promenades and stops; seat (-Z) to the view', city='miami')
def pastel_bench(P):
    s0 = len(P.faces)
    for x in (-0.82, 0.82):
        blk(P, (x - 0.08, 0.0, -0.22), (x + 0.08, 0.42, 0.22), CONC)
        obox(P, (x, 0.62, 0.17), (0.12, 0.44, 0.08), CONC, rx=0.18)
    tint(P, s0, (0.75, 0.7, 0.62))
    s0 = len(P.faces)
    for z in (-0.17, -0.06, 0.05, 0.16):
        blk(P, (-0.95, 0.42, z - 0.045), (0.95, 0.46, z + 0.045), PAINT, True)
    for y in (0.58, 0.72):
        obox(P, (0, y, 0.15 + (y - 0.42) * 0.18), (1.9, 0.1, 0.03), PAINT, rx=0.18)
    tint(P, s0, (0.25, 0.6, 0.55))


# ---------------------------------------------------------------- Atlanta
@piece('brickPlanterWall', 'city', (240, 40), 2500, place='Atlanta: downtown sidewalks, along the building line or '
       'kerb; repeats along +X', kind='module', L=2.4, city='atlanta')
def brick_planter_wall(P):
    s0 = len(P.faces)
    blk(P, (0.0, 0.0, -0.45), (2.4, 0.6, -0.25), MASONRY)
    blk(P, (0.0, 0.0, 0.25), (2.4, 0.6, 0.45), MASONRY)
    blk(P, (0.0, 0.0, -0.25), (0.2, 0.6, 0.25), MASONRY)
    tint(P, s0, (0.33, 0.12, 0.07))
    s0 = len(P.faces)
    P.face([(0.2, 0.55, -0.25), (2.4, 0.55, -0.25), (2.4, 0.55, 0.25), (0.2, 0.55, 0.25)], CONC, toward=UP)
    tint(P, s0, SOIL)
    for i, x in enumerate((0.75, 1.75)):
        blob(P, (x, 0.75, 0.0), (0.5, 0.3, 0.3), FOLIAGE, nu=seg(P, 8), nv=4, seed=i + 11)


@piece('transitShelter', 'city', (900, 90), 12000, place='Atlanta: rapid-bus stops, opening (-Z) to the kerb',
       city='atlanta')
def transit_shelter(P):
    s0 = len(P.faces)
    for x in (-2.2, 2.2):
        P.lathe([(0.12, 0.0), (0.12, 2.8)], GALV, seg(P, 10), c=(x, 0.55))
    k = 6 if P.far else 12
    top = [(-1.2 + 2.0 * i / k, 2.75 + 0.25 * math.sin(math.pi * i / k) + 0.1 * i / k) for i in range(k + 1)]
    prof = top + [(z, y - 0.08) for z, y in reversed(top)]
    prism_x(P, prof, -3.0, 3.0, GALV)
    tint(P, s0, GREY)
    if P.far:
        P.box((-2.8, 0.2, 0.72), (2.8, 2.4, 0.78), GLASS)
        return
    s0 = len(P.faces)
    P.face([(-2.6, 2.79, -0.2), (2.6, 2.79, -0.2), (2.6, 2.79, 0.0), (-2.6, 2.79, 0.0)], LENS, toward=(0, -1, 0))
    tint(P, s0, WHITE)
    card(P, [(-2.8, 0.2, 0.75), (2.8, 0.2, 0.75), (2.8, 2.4, 0.75), (-2.8, 2.4, 0.75)], GLASS)
    s0 = len(P.faces)
    blk(P, (-2.85, 0.15, 0.73), (2.85, 0.2, 0.77), GALV, True)
    blk(P, (-2.85, 2.4, 0.73), (2.85, 2.45, 0.77), GALV, True)
    blk(P, (-1.6, 0.44, 0.3), (0.6, 0.48, 0.68), GALV, True)                                    # bench
    for x in (-1.5, 0.5):
        blk(P, (x - 0.025, 0.0, 0.45), (x + 0.025, 0.44, 0.55), GALV)
    blk(P, (1.0, 0.0, 0.58), (1.05, 0.75, 0.68), GALV)                                          # lean rail posts
    blk(P, (2.0, 0.0, 0.58), (2.05, 0.75, 0.68), GALV)
    blk(P, (0.95, 0.75, 0.56), (2.1, 0.8, 0.7), GALV, True)
    tint(P, s0, GREY)
    s0 = len(P.faces)
    blk(P, (2.75, 0.3, -0.4), (2.9, 2.3, 0.7), GALV, True)                                      # map case at the end
    tint(P, s0, GREY)
    P.face([(2.749, 0.45, -0.3), (2.749, 0.45, 0.6), (2.749, 2.15, 0.6), (2.749, 2.15, -0.3)], 'SignFace',
           lambda p: ((0.6 - p[2]) / 0.9, (p[1] - 0.45) / 1.7), toward=(-1, 0, 0))
