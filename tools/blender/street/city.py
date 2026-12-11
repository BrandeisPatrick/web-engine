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

from geo import i_section
from kit import (BLACK, CREAM, DGREEN, GREY, ORANGE, UP, WHITE, beam, bezel, blk, blob, bolt, card, cbox, cext, crect, hoop,
                 inset, lathe_up, obox, piece, plate, prism_x, ribbed, rounded, screw, seg, shrub, slat, tint, turned)

GALV, IRON, PAINT, LENS, PLASTIC = 'Street Galv', 'Street Iron', 'Street Paint', 'Street Lens', 'Street Plastic'
CONC, TIMBER, GLASS, RUBBER, FOLIAGE = 'Street Concrete', 'Street Timber', 'Street Glass', 'Street Rubber', 'Street Foliage'
MASONRY = 'Street Masonry'
SOIL = (0.05, 0.035, 0.022)
SHED_GREEN = (0.03, 0.09, 0.05)
SUBWAY_GREEN = (0.02, 0.06, 0.04)


def railing(P, a, b, h=1.07, step=0.11, post=0.05, span=1.6):
    """A railing from a to b (points on the ground, along X or Z): posts at both ends, top and bottom rails, pickets
    (in the middle level 3 cm pickets at twice the pitch: nothing thinner far off)."""
    if P.near:
        return railing_near(P, a, b, h, step, post, span)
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
    if P.far:                                       # pickets: 4 cm cards about every 0.36 m
        n = int((L - post) / 0.36)
        for i in range(1, n + 1):
            s = p + (L - post) * i / (n + 1)
            lo, hi = q(s - 0.02, 0.12, 0.0)[0], q(s + 0.02, h - 0.06, 0.0)[1]
            card(P, [lo, (hi[0], 0.12, hi[2]), hi, (lo[0], h - 0.06, lo[2])], IRON)
        return
    n = int((L - post) / (2 * step))
    for i in range(1, n + 1):
        s = p + (L - post) * i / (n + 1)
        lo, hi = q(s - 0.015, 0.12, 0.015)[0], q(s + 0.015, h - 0.06, 0.015)[1]
        blk(P, tuple(map(min, lo, hi)), tuple(map(max, lo, hi)), IRON)


def railing_near(P, a, b, h, step, post, span=1.6):
    """The railing, near: chamfered posts (every `span` m at most) on bolted base plates with capped tops, a flat top
    rail under a round handrail, a flat bottom rail, 16 mm pickets."""
    A, B = (a[0], 0.0, a[1]), (b[0], 0.0, b[1])
    L = math.hypot(b[0] - a[0], b[1] - a[1])
    d = ((b[0] - a[0]) / L, 0.0, (b[1] - a[1]) / L)
    at = lambda s, y: (A[0] + d[0] * s, y, A[2] + d[2] * s)
    p, k = post / 2, max(1, math.ceil(L / span))
    for i in range(k + 1):
        x, _, z = at(L * i / k, 0.0)
        cbox(P, (x - p, 0.0, z - p), (x + p, h - 0.008, z + p), IRON, r=0.006)
        P.lathe([(p * 1.25, h - 0.012), (p * 1.25, h), (p * 0.7, h + 0.014), (0.006, h + 0.022)], IRON, 8, c=(x, z))
        cbox(P, (x - 0.05, 0.0, z - 0.05), (x + 0.05, 0.01, z + 0.05), IRON, r=0.003)
        for sg in (-1, 1):
            bolt(P, (x + sg * 0.036 * d[0], 0.01, z + sg * 0.036 * d[2]), UP, 0.008, IRON, h=0.006)
    beam(P, at(p, h - 0.045), at(L - p, h - 0.045), 0.04, 0.012, IRON, r=0.003)
    beam(P, at(p, h - 0.06), at(L - p, h - 0.06), 0.012, 0.03, IRON, r=0.0, caps=(False, False))
    turned(P, [(0.022, 0.0), (0.022, L - 2 * p)], at(p, h - 0.022), d, IRON, 12, caps=(True, True))
    beam(P, at(p, 0.1), at(L - p, 0.1), 0.04, 0.04, IRON, r=0.004)
    n = int((L - post) / step)
    for i in range(1, n + 1):
        s = p + (L - post) * i / (n + 1)
        if any(abs(s - L * j / k) < p + 0.02 for j in range(1, k)):
            continue                                                       # an intermediate post stands there
        beam(P, at(s, 0.12), at(s, h - 0.066), 0.016, 0.016, IRON, up=d, r=0.0, caps=(False, False))


# ---------------------------------------------------------------- New York
@piece('sidewalkShed', 'city', (200, 84), 4000, place='New York: over the sidewalk in front of a building under '
       'works; building face at z = 0, kerb side z = -3.0; repeats along +X', kind='module', L=3.05, city='new-york')
def sidewalk_shed(P):
    """Posts at the module start, a cross beam to the building, the kerb-side beam along the street, joists under a
    plywood deck, knee braces, the parapet on the kerb side, a light under the deck. Near: I-beams, posts on plates
    and timber sills, the parapet's studs and cap, the light's fixture."""
    s0 = len(P.faces)
    if P.near:
        for z in (-2.9, -0.15):
            cbox(P, (-0.07, 0.0, z - 0.12), (0.07, 0.05, z + 0.12), TIMBER, r=0.006)            # sill, base plate
            cbox(P, (-0.065, 0.05, z - 0.08), (0.065, 0.062, z + 0.08), PAINT, r=0.003)
            for sz in (-1, 1):
                bolt(P, (0.0, 0.062, z + sz * 0.065), UP, 0.009, GALV, h=0.007)
            cbox(P, (-0.05, 0.062, z - 0.05), (0.05, 3.0, z + 0.05), PAINT, r=0.006)
        ib = [(v, u) for u, v in i_section(0.15, 0.1, 0.012, 0.008)]
        cext(P, [(x, 3.075 + y) for x, y in ib], -3.0, 0.0, PAINT, axis='z', r=0.0)            # cross beam
        cext(P, [(-2.93 + x, 3.075 + y) for x, y in ib], 0.05, 3.05, PAINT, axis='x', r=0.0)    # kerb-side beam
        for z in (-2.5, -2.0, -1.5, -1.0, -0.5):
            cbox(P, (0.05, 3.03, z - 0.025), (3.05, 3.15, z + 0.025), TIMBER, r=0.004, bottom=True)
        cbox(P, (0.0, 3.15, -3.0), (3.05, 3.2, 0.0), TIMBER, r=0.004, bottom=True)
        for z0, z1 in ((-2.9, -2.3), (-0.15, -0.75)):
            beam(P, (0.0, 2.4, z0), (0.0, 3.0, z1), 0.06, 0.06, PAINT, up=(1, 0, 0), r=0.004)
        beam(P, (0.0, 2.4, -2.93), (0.6, 3.0, -2.93), 0.06, 0.06, PAINT, up=(0, 0, 1), r=0.004)
        cbox(P, (0.0, 3.2, -3.0), (3.05, 4.25, -2.97), TIMBER, r=0.003)                         # parapet
        cbox(P, (0.0, 4.25, -3.01), (3.05, 4.27, -2.9), TIMBER, r=0.004, bottom=True)
        for x in (0.1, 0.7, 1.3, 1.9, 2.5):
            cbox(P, (x - 0.02, 3.2, -2.97), (x + 0.02, 4.25, -2.88), TIMBER, r=0.004)
        cbox(P, (1.3, 2.97, -1.62), (1.75, 3.03, -1.38), PAINT, r=0.006, bottom=True)            # light fixture
    else:
        for z in (-2.9, -0.15):
            blk(P, (-0.05, 0.0, z - 0.05), (0.05, 3.0, z + 0.05), PAINT)
        blk(P, (-0.05, 3.0, -3.0), (0.05, 3.15, 0.0), PAINT, True)                              # cross beam
        blk(P, (0.0, 3.0, -2.98), (3.05, 3.15, -2.88), PAINT, True)                             # kerb-side beam
        for z0, z1 in ((-2.9, -2.3), (-0.15, -0.75)):                                           # knee braces
            beam(P, (0.0, 2.4, z0), (0.0, 3.0, z1), 0.06, 0.06, PAINT, up=(1, 0, 0), r=0.0, caps=(False, False))
        if not P.far:
            for z in (-2.5, -1.5, -0.5):
                blk(P, (0.05, 3.03, z - 0.03), (3.05, 3.15, z + 0.03), TIMBER, True)             # joists
        blk(P, (0.0, 3.15, -3.0), (3.05, 3.2, 0.0), TIMBER, True)                               # deck
        blk(P, (0.0, 3.2, -3.0), (3.05, 4.27, -2.97), TIMBER)                                   # parapet
    tint(P, s0, SHED_GREEN)
    if not P.far:
        s0 = len(P.faces)
        y = 2.965 if P.near else 2.995
        P.face([(1.3, y, -1.6), (1.75, y, -1.6), (1.75, y, -1.4), (1.3, y, -1.4)], LENS, toward=(0, -1, 0))
        tint(P, s0, WHITE)


@piece('steamStack', 'city', (320, 72), 1200, place='New York: in the road over a vent, or the parking lane',
       city='new-york')
def steam_stack(P):
    if P.near:
        return steam_stack_near(P)
    n = 4 if P.far else seg(P, 14)
    s0 = len(P.faces)
    P.lathe([(0.55, 0.0), (0.38, 0.3)] if P.far else [(0.55, 0.0), (0.55, 0.1), (0.42, 0.3), (0.38, 0.3)], PLASTIC, n,
            caps=(False, False))
    tint(P, s0, ORANGE)
    bands = [(0.3, 0.9, ORANGE), (0.9, 1.15, WHITE), (1.15, 1.8, ORANGE), (1.8, 2.05, WHITE), (2.05, 2.75, ORANGE),
             (2.75, 3.0, WHITE)]
    for y0, y1, c in bands:
        s0 = len(P.faces)
        P.lathe([(0.38, y0), (0.38, y1)], PLASTIC, n, caps=(False, False))
        tint(P, s0, c)
    s0 = len(P.faces)
    lathe_up(P, [(0.38, 3.0), (0.34, 3.0)], RUBBER, n, caps=(False, True))                      # the open top
    tint(P, s0, BLACK)


def steam_stack_near(P):
    """The diversion stack, near: a weighted base cone with its rim, a collar, three sections joined by proud collars,
    the reflective bands, a rolled lip and the dark inside."""
    n = 20
    s0 = len(P.faces)
    P.lathe([(0.55, 0.0), (0.56, 0.008), (0.56, 0.07), (0.55, 0.09), (0.43, 0.28), (0.41, 0.3), (0.396, 0.3),
             (0.396, 0.36), (0.38, 0.365)], PLASTIC, n, caps=(False, False))
    tint(P, s0, ORANGE)
    bands = [(0.365, 0.9, ORANGE), (0.9, 1.15, WHITE), (1.15, 1.8, ORANGE), (1.8, 2.05, WHITE), (2.05, 2.75, ORANGE),
             (2.75, 2.975, WHITE)]
    for y0, y1, c in bands:
        s0 = len(P.faces)
        P.lathe([(0.38, y0), (0.38, y1)], PLASTIC, n, caps=(False, False))
        tint(P, s0, c)
    for y in (1.47, 2.4):                                                  # section joints
        s0 = len(P.faces)
        P.lathe([(0.381, y - 0.03), (0.39, y - 0.025), (0.39, y + 0.025), (0.381, y + 0.03)], PLASTIC, n, caps=(False, False))
        tint(P, s0, ORANGE)
    s0 = len(P.faces)
    P.lathe([(0.38, 2.975), (0.392, 2.982), (0.392, 2.996), (0.375, 3.0), (0.35, 2.994)], PLASTIC, n, caps=(False, False))
    tint(P, s0, WHITE)
    s0 = len(P.faces)
    lathe_up(P, [(0.35, 2.994), (0.35, 2.7)], RUBBER, n, caps=(False, False))
    P.face([(x, 2.7, z) for x, z in reversed([(0.35 * math.cos(2 * math.pi * i / n), 0.35 * math.sin(2 * math.pi * i / n))
                                              for i in range(n)])], RUBBER, toward=UP)
    tint(P, s0, BLACK)


@piece('subwayRailing', 'city', (220, 64), 1200, place='New York: round a stair opening; repeats along +X',
       kind='module', L=1.52, city='new-york')
def subway_railing(P):
    s0 = len(P.faces)
    railing(P, (0.0, 0.0), (1.52, 0.0))
    tint(P, s0, SUBWAY_GREEN)


def subway_lamp(P, x, z):
    """A cast lamp post by the stair: moulded base, fluted shaft, a collar, the globe on its fitter, a finial."""
    s0 = len(P.faces)
    P.lathe([(0.1, 0.0), (0.1, 0.03), (0.092, 0.04), (0.09, 0.22), (0.075, 0.27), (0.06, 0.3), (0.06, 0.34), (0.05, 0.4)],
            IRON, 20, c=(x, z), caps=(False, False))
    ribbed(P, [(0.05, 0.4), (0.047, 1.4), (0.045, 2.36)], IRON, 8, 0.12, c=(x, z))
    P.lathe([(0.045, 2.36), (0.06, 2.38), (0.06, 2.4), (0.075, 2.42), (0.08, 2.445), (0.06, 2.455)], IRON, 20, c=(x, z),
            caps=(False, False))
    tint(P, s0, SUBWAY_GREEN)
    s0 = len(P.faces)
    P.lathe([(0.06, 2.45), (0.12, 2.47), (0.16, 2.52), (0.18, 2.6), (0.178, 2.66), (0.16, 2.72), (0.12, 2.77), (0.06, 2.795)],
            LENS, 24, c=(x, z), caps=(False, False))
    tint(P, s0, (0.9, 0.9, 0.85))
    s0 = len(P.faces)
    P.lathe([(0.062, 2.79), (0.04, 2.805), (0.02, 2.815), (0.008, 2.825)], IRON, 12, c=(x, z))
    for y in (2.02, 2.18):                                                 # the plate's brackets
        cbox(P, (x - 0.012, y - 0.012, z - 0.063), (x + 0.012, y + 0.012, z - 0.04), IRON, r=0.003)
    tint(P, s0, SUBWAY_GREEN)


@piece('subwayEntrance', 'city', (1700, 360), 6000, place='New York: wide sidewalks, the open end (-Z) facing along the '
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
        if P.near:
            subway_lamp(P, x, -2.75)
        else:
            s0 = len(P.faces)
            P.lathe([(0.09, 0.0), (0.05, 0.4), (0.045, 2.45)] if P.far else
                    [(0.09, 0.0), (0.09, 0.3), (0.05, 0.4), (0.045, 2.4), (0.08, 2.45)], IRON, seg(P, 8), c=(x, -2.75))
            tint(P, s0, SUBWAY_GREEN)
            s0 = len(P.faces)
            if P.far:
                P.lathe([(0.06, 2.45), (0.165, 2.5), (0.18, 2.67), (0.05, 2.8)], LENS, 4, c=(x, -2.75))
            else:
                P.lathe([(0.06, 2.45), (0.15, 2.5), (0.18, 2.62), (0.15, 2.74), (0.05, 2.8)], LENS, 10, c=(x, -2.75))
            tint(P, s0, (0.9, 0.9, 0.85))
        if not P.far:
            plate(P, 0.42, 0.24, (x, 2.1, -2.75 - 0.06), t=0.006)                              # blank plates


# ---------------------------------------------------------------- Chicago
def tuft(P, x, y, z, h, seed, rgb=(0.12, 0.2, 0.06)):
    """An ornamental grass tuft (near): seven blades fanning out of the soil at y, each one triangle seen from both
    sides."""
    s0 = len(P.faces)
    for i in range(7):
        a = 2 * math.pi * i / 7 + seed
        lean = 0.12 + 0.06 * math.sin(seed * 3 + i)
        tip = (x + lean * h * math.cos(a), y + h * (0.8 + 0.2 * math.sin(seed + i * 2.1)), z + lean * h * math.sin(a))
        w = (-0.012 * math.sin(a), 0.0, 0.012 * math.cos(a))
        base = [(x + w[0], y, z + w[2]), (x - w[0], y, z - w[2])]
        card(P, [base[0], base[1], tip], FOLIAGE)
    return tint(P, s0, rgb)


@piece('medianPlanter', 'city', (300, 56), 3000, place='Chicago: boulevard medians, long side along the road',
       city='chicago')
def median_planter(P):
    prof = rounded(6.0, 1.5, 0.75, n=seg(P, 6))
    if P.near:                                       # a curb with a chamfered top and an inner face, soil, shrubs, grass
        prof = [p for i, p in enumerate(prof) if i == 0 or math.dist(p, prof[i - 1]) > 1e-6]
        s0 = len(P.faces)
        ring = lambda q, y: [(x, y, z) for x, z in q]
        P.loft([ring(prof, 0.0), ring(prof, 0.43), ring(inset(prof, 0.015), 0.45), ring(inset(prof, 0.135), 0.45),
                ring(inset(prof, 0.15), 0.43), ring(inset(prof, 0.15), 0.4)], CONC, caps=(False, False), smooth=50)
        tint(P, s0, (0.5, 0.49, 0.45))
        s0 = len(P.faces)
        P.face(ring(inset(prof, 0.15), 0.4), CONC, toward=UP)
        tint(P, s0, SOIL)
        for i, x in enumerate((-2.0, -0.7, 0.6, 1.9)):
            shrub(P, (x, 0.64, 0.02 * (i % 2 * 2 - 1)), (0.55, 0.33, 0.42), i + 7, lumps=8)
        for i, (x, z) in enumerate(((-2.65, 0.1), (-1.35, -0.35), (-0.05, 0.38), (1.25, -0.35), (2.6, 0.05), (1.25, 0.4))):
            tuft(P, x, 0.4, z, 0.45, i * 1.7 + 0.4)
        return
    P.prism_y(prof, 0.0, 0.45, CONC, caps=(False, True))
    if P.far:                                        # the four shrubs as one hedge, as much leaf as they show
        P.box((-2.4, 0.45, -0.36), (2.4, 0.9, 0.36), FOLIAGE, caps=(False, True))
        return
    s0 = len(P.faces)
    P.face([(x * 0.92, 0.452, z * 0.85) for x, z in prof], CONC, toward=UP)
    tint(P, s0, SOIL)
    for i, x in enumerate((-2.0, -0.7, 0.6, 1.9)):
        blob(P, (x, 0.65, 0.0), (0.6, 0.35, 0.5), FOLIAGE, nu=8, nv=4, seed=i + 7)


@piece('ornateRailing', 'city', (640, 96), 3000, place='Chicago: parks, bridges, riverwalk edges; repeats along +X',
       kind='module', L=2.4, city='chicago')
def ornate_railing(P):
    railing(P, (0.0, 0.0), (2.4, 0.0), h=1.12, step=0.15, post=0.06, span=2.4)
    s0 = len(P.faces)
    P.lathe([(0.045, 1.12), (0.05, 1.15), (0.04, 1.2), (0.01, 1.22)] if not P.near else
            [(0.045, 1.12), (0.05, 1.13), (0.05, 1.145), (0.03, 1.155), (0.035, 1.175), (0.042, 1.19), (0.03, 1.207),
             (0.012, 1.218), (0.0, 1.222)], IRON, 12 if P.near else seg(P, 6))                    # post finial
    tint(P, s0, (0.03, 0.03, 0.03))
    if P.far:                                        # the rail under the rings as a band
        card(P, [(0.03, 0.88, 0.0), (2.37, 0.88, 0.0), (2.37, 0.9, 0.0), (0.03, 0.9, 0.0)], IRON)
        return
    blk(P, (0.03, 0.88, -0.012), (2.37, 0.9, 0.012), IRON, True)                                # rail under the rings
    if P.near:                                       # ten rings, each held by collars to the rails above and below
        for i in range(10):
            x = 0.15 + 0.235 * i
            hoop(P, (x, 0.97, 0.0), 0.06, 0.008, IRON, n=12, m=4, axis='z')
            for y in (0.9, 1.04):
                P.tube((x, y - 0.006, 0.0), (x, y + 0.006, 0.0) if y < 1 else (x, y + 0.02, 0.0), 0.011, IRON, n=6)
        return
    for i in range(5):                               # 3 cm rings at twice the pitch (the near level has the ten)
        hoop(P, (0.15 + 0.47 * i, 0.97, 0.0), 0.06, 0.015, IRON, n=6, m=4, axis='z')


# ---------------------------------------------------------------- Miami
PALM_STONE, CORAL, CORAL_MORTAR = (0.72, 0.62, 0.5), (0.55, 0.47, 0.33), (0.4, 0.35, 0.26)
PASTEL = (0.25, 0.6, 0.55)


@piece('palmRing', 'city', (200, 48), 1200, place='Miami: round a palm on wide sidewalks and medians', city='miami')
def palm_ring(P):
    n = seg(P, 16)
    s0 = len(P.faces)
    if P.near:                                       # a fluted wall under a chamfered lip, river stones on the soil
        ribbed(P, [(0.95, 0.0), (0.95, 0.44)], CONC, 24, 0.022, k=2, caps=(False, False))
        lathe_up(P, [(0.95, 0.44), (0.98, 0.45), (0.98, 0.49), (0.97, 0.5), (0.61, 0.5), (0.6, 0.49), (0.6, 0.42)], CONC,
                 40, caps=(False, False))
        tint(P, s0, PALM_STONE)
        s0 = len(P.faces)
        lathe_up(P, [(0.6, 0.42), (0.15, 0.42)], CONC, 40, caps=(False, False))
        tint(P, s0, SOIL)
        for i in range(9):
            a, r = 2 * math.pi * i / 9 + 0.3, 0.3 + 0.2 * ((i * 5) % 3) / 2
            s0 = len(P.faces)
            blob(P, (r * math.cos(a), 0.435, r * math.sin(a)), (0.06, 0.03, 0.045), CONC, nu=6, nv=4, seed=i + 2, rough=0.2)
            tint(P, s0, tuple(c * (0.8 + 0.08 * (i % 3)) for c in (0.55, 0.53, 0.5)))
        return
    if P.far:                                        # 40 triangles: wall, lip, soil
        P.lathe([(0.95, 0.0), (0.98, 0.5), (0.6, 0.5), (0.6, 0.42)], CONC, 6, caps=(False, False))
        tint(P, s0, PALM_STONE)
        s0 = len(P.faces)
        P.face([(0.6 * math.cos(a), 0.42, 0.6 * math.sin(a)) for a in (-2 * math.pi * i / 6 for i in range(6))], CONC,
               toward=UP)
        return tint(P, s0, SOIL)
    P.lathe([(0.95, 0.0), (0.95, 0.45), (0.98, 0.45), (0.98, 0.5), (0.6, 0.5), (0.6, 0.42)], CONC, n, caps=(False, False))
    tint(P, s0, PALM_STONE)
    s0 = len(P.faces)
    lathe_up(P, [(0.6, 0.42), (0.15, 0.42)], CONC, n, caps=(False, False))
    tint(P, s0, SOIL)


@piece('coralWall', 'city', (30, 24), 1500, place='Miami: front gardens, lots; repeats along +X', kind='module', L=2.0,
       city='miami')
def coral_wall(P):
    s0 = len(P.faces)
    blk(P, (0.0, 0.0, -0.175), (2.0, 0.7, 0.175), MASONRY)
    tint(P, s0, CORAL_MORTAR if P.near else CORAL)
    if P.near:                                       # pitted, domed ashlar blocks on both faces under a chamfered cap
        for f, seed in ((-1, 1), (1, 2)):
            masonry_face(P, 0.0, 2.0, 0.0, 0.7, ('z', f * 0.175), f, unit=(0.4, 0.175), joint=0.014, rgb=CORAL, seed=seed,
                         proud=0.004, dome=0.012, pits=2)
    s0 = len(P.faces)
    if P.near:
        cbox(P, (0.0, 0.7, -0.2), (2.0, 0.76, 0.2), CONC, r=0.01, bottom=True)
    else:
        blk(P, (0.0, 0.7, -0.2), (2.0, 0.76, 0.2), CONC, True)
    tint(P, s0, (0.72, 0.68, 0.58))


@piece('pastelBench', 'city', (200, 72), 1500, place='Miami: promenades and stops; seat (-Z) to the view', city='miami')
def pastel_bench(P):
    s0 = len(P.faces)
    for x in (-0.82, 0.82):
        if P.near:                                   # chamfered ends and back supports
            cbox(P, (x - 0.08, 0.0, -0.22), (x + 0.08, 0.42, 0.22), CONC, r=0.012)
            dy, dz = 0.22 * math.cos(0.18), 0.22 * math.sin(0.18)
            beam(P, (x, 0.62 - dy, 0.17 - dz), (x, 0.62 + dy, 0.17 + dz), 0.12, 0.08, CONC, up=(0, 0, 1), r=0.01)
        else:
            blk(P, (x - 0.08, 0.0, -0.22), (x + 0.08, 0.42, 0.22), CONC)
            obox(P, (x, 0.62, 0.17), (0.12, 0.44, 0.08), CONC, rx=0.18)
    tint(P, s0, (0.75, 0.7, 0.62))
    s0 = len(P.faces)
    if P.far:                                        # the seat and the back as one board each
        blk(P, (-0.95, 0.42, -0.215), (0.95, 0.46, 0.205), PAINT)
        obox(P, (0, 0.65, 0.15 + 0.23 * 0.18), (1.9, 0.24, 0.03), PAINT, rx=0.18)
        return tint(P, s0, PASTEL)
    for z in (-0.17, -0.06, 0.05, 0.16):
        if P.near:
            slat(P, -0.95, 0.95, (z, 0.44), 0.09, 0.04, PAINT, axis='x', r=0.008, e=0.006)
        else:
            blk(P, (-0.95, 0.42, z - 0.045), (0.95, 0.46, z + 0.045), PAINT, True)
    for y in (0.58, 0.72):
        if P.near:
            slat(P, -0.95, 0.95, (0.15 + (y - 0.42) * 0.18, y), 0.1, 0.03, PAINT, ang=math.pi / 2 - 0.18, axis='x', r=0.008,
                 e=0.006)
        else:
            obox(P, (0, y, 0.15 + (y - 0.42) * 0.18), (1.9, 0.1, 0.03), PAINT, rx=0.18)
    tint(P, s0, PASTEL)
    if P.near:                                       # the slats' screws into the concrete ends
        s0 = len(P.faces)
        for x in (-0.82, 0.82):
            for z in (-0.17, -0.06, 0.05, 0.16):
                screw(P, (x, 0.46, z), UP, 0.007, GALV)
            for y in (0.58, 0.72):
                zc = 0.15 + (y - 0.42) * 0.18
                screw(P, (x, y, zc - 0.015), (0, 0.18, -1), 0.007, GALV)
        tint(P, s0, (0.35, 0.35, 0.34))


# ---------------------------------------------------------------- Atlanta
BRICK, MORTAR = (0.33, 0.12, 0.07), (0.42, 0.38, 0.33)
BRICK_WALL = tuple(0.83 * b + 0.17 * m for b, m in zip(BRICK, MORTAR))     # the bricks and their joints, as seen afar


def masonry_face(P, u0, u1, y0, y1, plane, side, unit=(0.2, 0.08), joint=0.01, rgb=BRICK, seed=1, proud=0.003, dome=0.0,
                 pits=0):
    """Units laid in running bond on a wall face, each a quad `proud` in front of the mortar face behind it, tinted a
    little differently (a deterministic hash). plane: ('z', z) for a face across Z (u along X) or ('x', x) for one
    across X (u along Z); side: the way the face looks (+-1). dome: each unit a fan of four triangles whose centre
    stands this much prouder (rough-faced stone); pits: dark pits on each unit (coral stone)."""
    ax, a = plane
    (w, h), rows = unit, max(1, round((y1 - y0) / unit[1]))
    h = (y1 - y0) / rows
    a += side * proud
    pt = (lambda u, y: (u, y, a)) if ax == 'z' else (lambda u, y: (a, y, u))
    toward = (0, 0, side) if ax == 'z' else (side, 0, 0)
    for r in range(rows):
        yb, yt = y0 + r * h + joint / 2, y0 + (r + 1) * h - joint / 2
        u = u0 - (w / 2 if r % 2 else 0.0)
        i = 0
        while u < u1 - 1e-6:
            ua, ub = max(u0, u) + joint / 2, min(u1, u + w) - joint / 2
            if ub - ua > joint:
                s0 = len(P.faces)
                corners = [pt(ua, yb), pt(ub, yb), pt(ub, yt), pt(ua, yt)]
                if dome:
                    c = pt((ua + ub) / 2, (yb + yt) / 2)
                    c = tuple(v + (side * dome if (ax, j) in (('z', 2), ('x', 0)) else 0.0) for j, v in enumerate(c))
                    for q in range(4):
                        P.face([corners[q], corners[(q + 1) % 4], c], 'Street Masonry', toward=toward)
                else:
                    P.face(corners, 'Street Masonry', toward=toward)
                k = math.sin((r * 31 + i * 17 + seed * 7) * 12.9898) * 43758.5453
                k = k - math.floor(k)
                tint(P, s0, tuple(c * (0.82 + 0.34 * k) * (1.0 + (0.06 if j == 0 else -0.04) * (k - 0.5)) for j, c in enumerate(rgb)))
                s0 = len(P.faces)
                for m in range(pits):
                    pu = ua + (ub - ua) * (0.25 + 0.5 * ((k * (m + 3) * 7.1) % 1))
                    py = yb + (yt - yb) * (0.25 + 0.5 * ((k * (m + 5) * 3.3) % 1))
                    du, dv = abs(pu - (ua + ub) / 2) / ((ub - ua) / 2), abs(py - (yb + yt) / 2) / ((yt - yb) / 2)
                    e, lift = 0.012 + 0.008 * m, side * (dome * (1 - max(du, dv)) + 0.002)
                    q = [pt(pu - e, py - e * 0.7), pt(pu + e, py - e * 0.7), pt(pu + e, py + e * 0.7), pt(pu - e, py + e * 0.7)]
                    P.face([tuple(v + (lift if (ax, j) in (('z', 2), ('x', 0)) else 0.0) for j, v in enumerate(p)) for p in q],
                           'Street Masonry', toward=toward)
                if pits:
                    tint(P, s0, tuple(c * 0.45 for c in rgb))
            u += w
            i += 1


@piece('brickPlanterWall', 'city', (240, 64), 2500, place='Atlanta: downtown sidewalks, along the building line or '
       'kerb; repeats along +X', kind='module', L=2.4, city='atlanta')
def brick_planter_wall(P):
    if P.near:
        return brick_planter_wall_near(P)
    u = [(0.0, -0.45), (2.4, -0.45), (2.4, -0.25), (0.2, -0.25), (0.2, 0.25), (2.4, 0.25), (2.4, 0.45), (0.0, 0.45)]
    s0 = len(P.faces)
    P.prism_y(u, 0.0, 0.57, MASONRY, caps=(False, False))                   # the walls: bricks in their mortar
    tint(P, s0, BRICK_WALL)
    s0 = len(P.faces)
    P.prism_y([(-0.01, -0.46), (2.4, -0.46), (2.4, -0.24), (0.21, -0.24), (0.21, 0.24), (2.4, 0.24), (2.4, 0.46),
               (-0.01, 0.46)], 0.57, 0.61, CONC, caps=(False, True))                       # the coping, 1 cm proud
    tint(P, s0, (0.6, 0.58, 0.54))
    s0 = len(P.faces)
    P.face([(0.2, 0.55, -0.25), (2.4, 0.55, -0.25), (2.4, 0.55, 0.25), (0.2, 0.55, 0.25)], CONC, toward=UP)
    tint(P, s0, SOIL)
    for i, x in enumerate((0.75, 1.75)):
        if P.far:
            s0 = len(P.faces)
            P.box((x - 0.42, 0.55, -0.25), (x + 0.42, 1.0, 0.25), FOLIAGE, caps=(False, True))
            tint(P, s0, (0.1, 0.21, 0.06))
        else:
            blob(P, (x, 0.75, 0.0), (0.5, 0.3, 0.3), FOLIAGE, nu=seg(P, 8), nv=4, seed=i + 11)


def brick_planter_wall_near(P):
    """Brick walls in running bond (each brick its own shade) on mortar, a concrete coping with drips, soil, two
    shrubs of foliage clumps."""
    s0 = len(P.faces)
    for lo, hi in (((0.0, 0.0, -0.45), (2.4, 0.57, -0.25)), ((0.0, 0.0, 0.25), (2.4, 0.57, 0.45)),
                   ((0.0, 0.0, -0.25), (0.2, 0.57, 0.25))):
        blk(P, lo, hi, MASONRY)
    tint(P, s0, MORTAR)
    masonry_face(P, 0.0, 2.4, 0.0, 0.57, ('z', -0.45), -1, seed=1)
    masonry_face(P, 0.0, 2.4, 0.0, 0.57, ('z', 0.45), 1, seed=2)
    masonry_face(P, -0.45, 0.45, 0.0, 0.57, ('x', 0.0), -1, seed=3)
    s0 = len(P.faces)
    for lo, hi in (((0.0, 0.57, -0.46), (2.4, 0.61, -0.24)), ((0.0, 0.57, 0.24), (2.4, 0.61, 0.46)),
                   ((-0.01, 0.57, -0.24), (0.21, 0.61, 0.24))):
        cbox(P, lo, hi, CONC, r=0.008, bottom=True)
    tint(P, s0, (0.6, 0.58, 0.54))
    s0 = len(P.faces)
    P.face([(0.2, 0.55, -0.25), (2.4, 0.55, -0.25), (2.4, 0.55, 0.25), (0.2, 0.55, 0.25)], CONC, toward=UP)
    tint(P, s0, SOIL)
    for i, x in enumerate((0.75, 1.75)):
        shrub(P, (x, 0.75, 0.0), (0.5, 0.3, 0.3), i + 11, lumps=8)


@piece('transitShelter', 'city', (900, 100), 12000, place='Atlanta: rapid-bus stops, opening (-Z) to the kerb',
       city='atlanta')
def transit_shelter(P):
    """Two columns under a curved roof, a glass back wall in rails and mullions, a bench, a lean rail, the map case at
    the end, a light box under the roof. Near adds base plates, capitals, curved ribs and purlins under the roof,
    gutters, a frosted band, a timber-slat bench, a padded lean rail, the map's bezel and glass, a real-time display."""
    near = P.near
    s0 = len(P.faces)
    k = 6 if P.far else 20 if near else 12
    top = [(-1.2 + 2.0 * i / k, 2.75 + 0.25 * math.sin(math.pi * i / k) + 0.1 * i / k) for i in range(k + 1)]
    under = lambda z: 2.75 + 0.25 * math.sin(math.pi * (z + 1.2) / 2.0) + 0.1 * (z + 1.2) / 2.0 - 0.08
    prof = top + [(z, y - 0.08) for z, y in reversed(top)]
    if near:
        for x in (-2.2, 2.2):
            P.lathe([(0.12, 0.012), (0.13, 0.02), (0.13, 0.1), (0.12, 0.11), (0.12, 1.4), (0.12, 2.55), (0.135, 2.6),
                     (0.16, under(0.55) - 0.03), (0.16, under(0.55) + 0.02)], GALV, 24, c=(x, 0.55), caps=(False, False))
            cbox(P, (x - 0.2, 0.0, 0.35), (x + 0.2, 0.012, 0.75), GALV, r=0.004)
            for sx in (-1, 1):
                for sz in (-1, 1):
                    bolt(P, (x + sx * 0.15, 0.012, 0.55 + sz * 0.15), UP, 0.014, GALV, h=0.012)
            P.sweep([(x, under(z) - 0.035, z) for z, _ in top[1:-1]], 0.04, GALV, n=8)     # curved rib
        P.loft([[(-3.0, y, z) for z, y in prof], [(3.0, y, z) for z, y in prof]], GALV, caps=(True, True))
        for (z, y), s in ((top[0], 1), (top[-1], -1)):                     # gutters at the eaves
            cbox(P, (-3.02, y - 0.1, min(z - s * 0.025, z + s * 0.04)), (3.02, y + 0.005, max(z - s * 0.025, z + s * 0.04)),
                 GALV, r=0.01, bottom=True)
        for z in (-0.7, 0.0, 0.5):                                         # purlins
            turned(P, [(0.03, 0.0), (0.03, 5.8)], (-2.9, under(z) - 0.03, z), (1, 0, 0), GALV, 10, caps=(True, True))
        cbox(P, (-2.62, 2.79, -0.22), (2.62, under(-0.1) + 0.01, 0.02), GALV, r=0.008, bottom=True)   # light box
    else:
        for x in (-2.2, 2.2):
            P.lathe([(0.12, 0.0), (0.12, 2.8)], GALV, seg(P, 10), c=(x, 0.55), caps=(False, not P.far))
        prism_x(P, prof, -3.0, 3.0, GALV)
        if not P.far:
            blk(P, (-2.62, 2.79, -0.22), (2.62, under(-0.1) + 0.01, 0.02), GALV, True)          # light box
    if P.far:                                        # the map case at the end
        P.box((2.75, 0.3, -0.4), (2.9, 2.3, 0.7), GALV, caps=(False, True))
    tint(P, s0, GREY)
    if P.far:
        P.box((-2.8, 0.2, 0.72), (2.8, 2.4, 0.78), GLASS)
        return
    s0 = len(P.faces)
    y = 2.784 if near else 2.79
    P.face([(-2.6, y, -0.2), (2.6, y, -0.2), (2.6, y, 0.0), (-2.6, y, 0.0)], LENS, toward=(0, -1, 0))
    tint(P, s0, WHITE)
    xs = (-2.8, -1.4, 0.0, 1.4, 2.8)
    for x0, x1 in zip(xs, xs[1:]):                                          # glass panes
        card(P, [(x0, 0.2, 0.75), (x1, 0.2, 0.75), (x1, 2.4, 0.75), (x0, 2.4, 0.75)], GLASS)
    s0 = len(P.faces)
    bar = (lambda lo, hi, r=0.006, bottom=True: cbox(P, lo, hi, GALV, r=r, bottom=bottom)) if near else \
          (lambda lo, hi, r=0.0, bottom=True: blk(P, lo, hi, GALV, bottom))
    bar((-2.85, 0.15, 0.73), (2.85, 0.2, 0.77))
    bar((-2.85, 2.4, 0.73), (2.85, 2.45, 0.77))
    for x in xs:                                                            # mullions
        bar((x - 0.025, 0.2, 0.73), (x + 0.025, 2.4, 0.77), bottom=False)
    if near:
        for x in (-1.5, 0.5):                                               # bench frames, timber slats
            cbox(P, (x - 0.025, 0.0, 0.33), (x + 0.025, 0.42, 0.37), GALV, r=0.006)
            cbox(P, (x - 0.025, 0.0, 0.6), (x + 0.025, 0.42, 0.64), GALV, r=0.006)
            cbox(P, (x - 0.03, 0.42, 0.3), (x + 0.03, 0.44, 0.68), GALV, r=0.005, bottom=True)
        for x in (1.0, 2.0):                                                # lean rail
            cbox(P, (x, 0.0, 0.58), (x + 0.05, 0.74, 0.68), GALV, r=0.008)
        turned(P, [(0.045, 0.0), (0.045, 1.15)], (0.95, 0.775, 0.63), (1, 0, 0), RUBBER, 16, caps=(True, True))
        cbox(P, (2.75, 0.3, -0.4), (2.9, 2.3, 0.7), GALV, r=0.015, bottom=True)                    # map case
        for z in (-0.3, 0.6):
            cbox(P, (2.78, 0.0, z - 0.04), (2.87, 0.3, z + 0.04), GALV, r=0.006)
        bezel(P, (0.15, 1.3, 2.75), (0.98, 1.78), (0.9, 1.7), 0.012, GALV, axis='x', face=-1, r=0.003)
        for x in (-0.3, 0.3):                                               # real-time display on two rods
            beam(P, (x, 2.62, -0.57), (x, under(-0.57) + 0.01, -0.57), 0.02, 0.02, GALV, r=0.0)
        cbox(P, (-0.45, 2.45, -0.62), (0.45, 2.62, -0.52), GALV, r=0.01, bottom=True)
    else:
        for x in (-1.5, 0.5):
            blk(P, (x - 0.025, 0.0, 0.45), (x + 0.025, 0.44, 0.55), GALV)
        blk(P, (1.0, 0.0, 0.58), (1.05, 0.75, 0.68), GALV)                                      # lean rail posts
        blk(P, (2.0, 0.0, 0.58), (2.05, 0.75, 0.68), GALV)
        blk(P, (0.95, 0.75, 0.56), (2.1, 0.8, 0.7), GALV, True)
        blk(P, (2.75, 0.3, -0.4), (2.9, 2.3, 0.7), GALV, True)                                  # map case at the end
    tint(P, s0, GREY)
    s0 = len(P.faces)
    if near:
        for z in (0.34, 0.43, 0.52, 0.61):
            slat(P, -1.6, 0.6, (z, 0.46), 0.08, 0.035, TIMBER, axis='x', r=0.006)
    else:
        blk(P, (-1.6, 0.44, 0.3), (0.6, 0.48, 0.65), TIMBER, True)                              # the bench's slats
    tint(P, s0, (0.32, 0.2, 0.1))
    if near:
        s0 = len(P.faces)
        for x0, x1 in zip(xs, xs[1:]):                                      # the frosted band
            card(P, [(x0 + 0.03, 1.4, 0.746), (x1 - 0.03, 1.4, 0.746), (x1 - 0.03, 1.5, 0.746), (x0 + 0.03, 1.5, 0.746)], GLASS)
        tint(P, s0, (0.85, 0.87, 0.88))
        P.face([(2.738, 0.45, -0.3), (2.738, 0.45, 0.6), (2.738, 2.15, 0.6), (2.738, 2.15, -0.3)], GLASS, toward=(-1, 0, 0))
        s0 = len(P.faces)
        P.face([(-0.42, 2.47, -0.621), (0.42, 2.47, -0.621), (0.42, 2.6, -0.621), (-0.42, 2.6, -0.621)], LENS,
               toward=(0, 0, -1))
        tint(P, s0, (0.9, 0.45, 0.05))
    P.face([(2.749, 0.45, -0.3), (2.749, 0.45, 0.6), (2.749, 2.15, 0.6), (2.749, 2.15, -0.3)], 'SignFace',
           lambda p: ((0.6 - p[2]) / 0.9, (p[1] - 0.45) / 1.7), toward=(-1, 0, 0))
