"""The city's events: service vehicles, food trucks and market stalls, a stage, a film shoot, a parade, a street race's
arch and tables, a helicopter, a blimp, pigeons. The lettering is plain words; no names, no logos, no agency's paint."""
import math

from base import *  # noqa: F401,F403
from machines import TIMBER_RGB

SILVER = (0.55, 0.56, 0.58)


def _strobe(P, x, y, z, m, w=0.18):
    cb(P, (0.75, 0.02, 0.02) if m == RED else (0.02, 0.08, 0.80), (x - w / 2, y, z - 0.05), (x + w / 2, y + 0.09, z + 0.05), m, 0.01)


def _lightbar(P, y, z, w=1.7):
    cb(P, DARK, (-w / 2, y, z - 0.16), (w / 2, y + 0.05, z + 0.16), PLASTIC, 0.01)
    n = 4
    for i in range(n):
        x = -w / 2 + w * (i + 0.5) / n
        cb(P, (0.75, 0.02, 0.02) if i < n / 2 else (0.02, 0.08, 0.80), (x - w / n * 0.46, y + 0.05, z - 0.14), (x + w / n * 0.46, y + 0.18, z + 0.14), RED if i < n / 2 else BLUE, 0.02)


# ---------------------------------------------------------------- service vehicles (their front -Z, the origin mid-length on the road)
@piece('fireEngine', 'service', 7800, 760, lite=True, L=9.2, W=2.5, H=3.3, WB=5.2)
def fire_engine(P):
    """A pumper: crew cab, pump panel, lockers, hose bed, ladders on the roof, light bars and strobes."""
    r, w = 0.52, 1.25
    chassis(P, -3.6, 4.4, (-2.9, 2.3), r)
    truck_cab(P, FIRE_RED, -4.55, 2.5, 0.95, 2.75, 1.5)
    cb(P, FIRE_RED, (-w, 0.6, -3.1), (w, 2.95, -1.25), PAINT, 0.06, bottom=True)
    for s in (-1, 1):
        q = [(s * (w + 0.006), 1.6, -2.95), (s * (w + 0.006), 1.6, -2.15), (s * (w + 0.006), 2.55, -2.15), (s * (w + 0.006), 2.55, -2.95)]
        panel(P, DARK, q if s > 0 else q[::-1], 'Works Glazing', False)
    # the pump panel and the body with its roller-shutter lockers
    cb(P, SILVER, (-w + 0.02, 0.62, -1.24), (w - 0.02, 2.5, -0.5), GALV, 0.02, bottom=True)
    cb(P, FIRE_RED, (-w, 0.95, -0.5), (w, 2.75, 4.5), PAINT, 0.04, bottom=True)
    for s in (-1, 1):
        for z0, z1, y0 in ((-0.4, 1.1, 0.62), (1.2, 3.4, 1.35), (3.5, 4.4, 0.62)):
            if y0 < 0.9:
                cb(P, FIRE_RED, (s * (w - 0.3) - 0.3, 0.55, z0 - 0.08), (s * (w - 0.3) + 0.3, 0.96, z1 + 0.08), PAINT, 0.02, bottom=True)
            cb(P, SILVER, (s * w - 0.012, y0, z0), (s * w + 0.012, 2.35, z1), GALV, 0.004)
            if P.near:
                for i in range(int((2.35 - y0) / 0.075)):
                    y = y0 + 0.03 + i * 0.075
                    cb(P, (0.33, 0.34, 0.36), (s * (w + 0.012) - 0.003, y, z0 + 0.02), (s * (w + 0.012) + 0.003, y + 0.012, z1 - 0.02), GALV, 0.0, top=False)
        cb(P, WHITE, (s * w - 0.014, 1.08, -4.1), (s * w + 0.014, 1.26, -1.26), PAINT, 0.0)
        if P.near:
            for i in range(4):
                for j in range(2):
                    pipe(P, DARK, (s * (w - 0.02), 1.0 + j * 0.3, -1.1 + i * 0.17), (s * (w + 0.05), 1.0 + j * 0.3, -1.1 + i * 0.17), 0.055, IRON, 8)
                pipe(P, WHITE, (s * (w - 0.02), 1.75, -1.1 + i * 0.17), (s * (w + 0.015), 1.75, -1.1 + i * 0.17), 0.06, PAINT, 10)
        for y, z in ((2.62, -0.2), (2.62, 4.3), (0.75, 4.45)):
            _strobe(P, s * (w + 0.02), y - 0.04, z, RED if s < 0 else BLUE, 0.06)
    if not P.far:                                                 # hoses folded in the bed, ladders on the side of the roof
        for i in range(5):
            cb(P, (0.62, 0.52, 0.28) if i % 2 else (0.6, 0.58, 0.5), (-0.9 + i * 0.36, 2.7, 0.2), (-0.58 + i * 0.36, 2.86, 4.3), CLOTH, 0.04)
    for k in range(2):
        for x in (0.62, 1.02):
            bar(P, SILVER, (x, 2.98 + 0.12 * k, -0.4), (x, 2.98 + 0.12 * k, 4.4), 0.045, 0.08, GALV)
        for i in range(3 if P.far else 13):
            z = -0.2 + i * (4.4 / (2 if P.far else 12))
            bar(P, SILVER, (0.62, 2.98 + 0.12 * k, z), (1.02, 2.98 + 0.12 * k, z), 0.03, mat=GALV)
    _lightbar(P, 2.75, -3.7, 1.9)
    letters(P, 'FIRE', (0, 2.15, 4.512), 0.34, WHITE, face=1, bold=0.02)
    for s in (-1, 1):
        letters(P, 'FIRE RESCUE', (s * (w + 0.013), 2.56, 1.9), 0.18, (0.75, 0.6, 0.2), axis='x', face=s, bold=0.01)
    if not P.far:                                                 # hatched rear
        for i in range(7):
            x = -1.15 + i * 0.33
            for d in (0,):
                s0 = len(P.faces)
                P.face([(x, 1.0, 4.507), (x + 0.16, 1.0, 4.507), (x + 0.42, 1.55, 4.507), (x + 0.26, 1.55, 4.507)], PAINT, toward=(0, 0, 1))
                tint(P, s0, YELLOW)
    cb(P, SILVER, (-w, 0.5, 4.45), (w, 0.6, 4.75), GALV, 0.01, bottom=True)
    tail_lamps(P, 4.5, 0.72, 2.5)


@piece('ambulance', 'service', 4600, 520, lite=True, L=6.9, W=2.3, H=2.95, WB=4.0)
def ambulance(P):
    """A box ambulance: a van's nose and a square body, an orange-red band, a blue star of plain bars."""
    r, w = 0.40, 1.12
    chassis(P, -2.4, 3.3, (-2.35, 1.75), r, w=2.2)
    prof = [(-3.42, 0.45), (-3.45, 0.95), (-3.3, 1.18), (-2.55, 1.35), (-1.95, 2.2), (-1.2, 2.3), (-1.2, 0.42)]
    col(P, WHITE, cext, P, prof, -1.0, 1.0, PAINT, 'x', r=0.07)
    n = Vector((0, 0.6, -0.85)).normalized() * 0.012
    q = [(-0.88, 1.42), (0.88, 1.42), (0.8, 2.12), (-0.8, 2.12)]
    zf = lambda y: -2.55 + (y - 1.35) * 0.6 / 0.85
    panel(P, DARK, [(x, y + n.y, zf(y) + n.z) for x, y in q], 'Works Glazing', False)
    cb(P, WHITE, (-w, 0.55, -1.25), (w, 2.75, 3.35), PAINT, 0.05, bottom=True)
    for s in (-1, 1):
        q = [(s * 1.008, 1.45, -2.2), (s * 1.008, 1.45, -1.35), (s * 1.008, 2.08, -1.35), (s * 1.008, 2.08, -1.9)]
        panel(P, DARK, q if s > 0 else q[::-1], 'Works Glazing', False)
        cb(P, (0.75, 0.12, 0.02), (s * w - 0.008, 1.1, -1.2), (s * w + 0.008, 1.42, 3.3), PAINT, 0.0)
        cb(P, WHITE, (s * 0.78 - 0.14, 0.86, -3.455), (s * 0.78 + 0.14, 1.04, -3.3), 'Works Head', 0.02)
        cb(P, ORANGE, (s * 0.96 - 0.04, 0.86, -3.43), (s * 0.96 + 0.04, 1.04, -3.25), HAZARD, 0.01)
        q = [(s * (w + 0.007), 1.75, 0.0), (s * (w + 0.007), 1.75, 0.8), (s * (w + 0.007), 2.2, 0.8), (s * (w + 0.007), 2.2, 0.0)]
        panel(P, DARK, q if s > 0 else q[::-1], 'Works Glazing', False)
        for z in (-1.0, 3.1):
            _strobe(P, s * (w + 0.01), 2.5, z, RED if z < 0 else BLUE, 0.06)
        letters(P, 'AMBULANCE', (s * (w + 0.012), 1.26, 1.7), 0.2, WHITE, axis='x', face=s, bold=0.015)
        if not P.far:                                                 # a star of three bars
            for k in range(3):
                a = math.pi * k / 3
                c = (s * (w + 0.009), 1.9, 2.2)
                d = Vector((0, math.cos(a), math.sin(a)))
                e = Vector((0, -math.sin(a), math.cos(a)))
                s0 = len(P.faces)
                P.face([tuple(Vector(c) + d * (i * 0.3) + e * (j * 0.075) + Vector((s * 0.001 * k, 0, 0))) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))], PAINT, toward=(s, 0, 0))
                tint(P, s0, (0.03, 0.10, 0.40))
            cb(P, DARK, (s * 1.08 - 0.09, 1.45, -2.2), (s * 1.08 + 0.09, 1.78, -2.08), PLASTIC, 0.02, bottom=True)
    cb(P, DARK, (-1.0, 0.36, -3.55), (1.0, 0.7, -3.35), PLASTIC, 0.04, bottom=True)
    cb(P, DARK, (-0.6, 0.76, -3.47), (0.6, 0.94, -3.4), PLASTIC, 0.01)
    _lightbar(P, 2.75, -0.95, 1.7)
    for s in (-1, 1):                                             # the back doors
        cb(P, (0.7, 0.7, 0.69), (s * 0.52 - 0.48, 0.65, 3.34), (s * 0.52 + 0.48, 2.6, 3.365), PAINT, 0.004)
        q = [(s * 0.52 - 0.3, 1.7, 3.37), (s * 0.52 + 0.3, 1.7, 3.37), (s * 0.52 + 0.3, 2.3, 3.37), (s * 0.52 - 0.3, 2.3, 3.37)]
        panel(P, DARK, q, 'Works Glazing', False)
    letters(P, 'AMBULANCE', (0, 2.67, 3.36), 0.12, (0.6, 0.08, 0.02), face=1, bold=0.01)
    tail_lamps(P, 3.35, 0.7, 2.2)
    cb(P, SILVER, (-w, 0.42, 3.3), (w, 0.5, 3.6), GALV, 0.01, bottom=True)


@piece('refuseTruck', 'service', 5600, 620, lite=True, L=8.8, W=2.5, H=3.3, WB=4.8)
def refuse_truck(P):
    """A rear-loading refuse lorry: a flat cab, a ribbed body, the hopper open at the back, beacons."""
    g = (0.10, 0.24, 0.12)
    chassis(P, -3.2, 3.2, (-2.9, 1.3, 2.6), 0.5)
    truck_cab(P, WHITE, -4.4, 2.45, 0.85, 2.7, 1.8)
    cb(P, g, (-1.22, 0.95, -2.4), (1.22, 3.25, 2.9), PAINT, 0.12, bottom=True)
    if not P.far:
        for s in (-1, 1):
            for i in range(6):
                z = -2.0 + i * 0.9
                cb(P, g, (s * 1.24 - 0.04, 1.0, z - 0.05), (s * 1.24 + 0.04, 3.1, z + 0.05), PAINT, 0.01)
            cb(P, YELLOW, (s * 1.225 - 0.01, 1.1, -2.3), (s * 1.225 + 0.01, 1.22, 2.8), PAINT, 0.0)
    for s in (-1, 1):
        prof = [(2.9, 0.75), (2.9, 3.3), (3.4, 3.25), (4.25, 2.2), (4.35, 1.05), (4.0, 0.7)]
        col(P, g, cext, P, prof, s * 1.17 - 0.05, s * 1.17 + 0.05, PAINT, 'x', r=0.01)
        pipe(P, YELLOW, (s * 1.27, 1.0, 4.2), (s * 1.27, 2.0, 4.2), 0.025, PAINT, 6)
        cb(P, DARK, (s * 1.02 - 0.2, 0.42, 3.95), (s * 1.02 + 0.2, 0.48, 4.4), IRON, 0.005, bottom=True)
    s0 = len(P.faces)
    P.grid([[(x, y, z) for x in (-1.13, 1.13)] for z, y in ((2.95, 3.28), (3.4, 3.22), (3.75, 2.75))], PAINT, lambda p: (0, 0), (0, 1, 1), smooth=40)
    P.grid([[(x, y, z) for x in (-1.13, 1.13)] for z, y in ((3.0, 0.78), (4.0, 0.72), (4.34, 1.05))], PAINT, lambda p: (0, 0), (0, -1, 0.4), smooth=40)
    tint(P, s0, g)
    s0 = len(P.faces)
    P.grid([[(x, y, z) for x in (-1.12, 1.12)] for z, y in ((4.32, 1.08), (3.9, 0.95), (3.2, 1.0), (3.0, 1.8), (3.3, 2.75))], IRON, lambda p: (0, 0), (0, 0.4, 1), smooth=40)
    tint(P, s0, (0.05, 0.05, 0.05))
    if not P.far:
        for i in range(6):
            col(P, (0.02, 0.02, 0.022), kit.blob, P, (-0.8 + i * 0.32, 1.2 + 0.1 * (i % 2), 3.6 + 0.15 * (i % 3)), (0.24, 0.2, 0.24), PLASTIC, nu=8, nv=5, seed=i, rough=0.2)
        for i in range(8):
            x = -1.05 + i * 0.3
            s0 = len(P.faces)
            P.face([(x, 0.98, 4.36), (x + 0.15, 0.98, 4.36), (x + 0.15, 1.08, 4.36), (x, 1.08, 4.36)], PAINT, toward=(0, 0, 1))
            tint(P, s0, ORANGE)
    beacon(P, -0.8, 3.27, 3.0)
    beacon(P, 0.8, 3.27, 3.0)
    beacon(P, 0, 2.7, -3.3)
    tail_lamps(P, 4.34, 0.52, 2.45)


@piece('boxVan', 'service', 4900, 340, lite=True, L=6.4)
def box_van(P):
    """A delivery van with a square body in the instance colour, its back open: shelves and parcels, hazards on."""
    r, w = 0.38, 1.05
    chassis(P, -2.2, 3.0, (-2.2, 1.65), r, w=2.05)
    prof = [(-3.2, 0.42), (-3.22, 0.9), (-3.05, 1.15), (-2.5, 1.3), (-1.85, 2.15), (-1.2, 2.25), (-1.2, 0.4)]
    s = len(P.faces)
    cext(P, prof, -0.95, 0.95, TINT, 'x', r=0.06)
    cb(P, WHITE, (-w, 0.5, -1.25), (w, 0.62, 3.15), TINT, 0.0, bottom=True)
    for q in (((-w, 0.6, -1.25), (-w + 0.04, 2.75, 3.15)), ((w - 0.04, 0.6, -1.25), (w, 2.75, 3.15)), ((-w, 2.7, -1.25), (w, 2.76, 3.15)), ((-w, 0.6, -1.25), (w, 2.75, -1.2))):
        cbox(P, q[0], q[1], TINT, 0.015, True)
    tint(P, s, WHITE)
    zf = lambda y: -2.5 + (y - 1.3) * 0.65 / 0.85
    panel(P, DARK, [(x, y + 0.008, zf(y) - 0.012) for x, y in ((-0.84, 1.38), (0.84, 1.38), (0.76, 2.07), (-0.76, 2.07))], 'Works Glazing', False)
    for s in (-1, 1):
        q = [(s * 0.957, 1.4, -2.15), (s * 0.957, 1.4, -1.35), (s * 0.957, 2.02, -1.35), (s * 0.957, 2.02, -1.8)]
        panel(P, DARK, q if s > 0 else q[::-1], 'Works Glazing', False)
        cb(P, WHITE, (s * 0.74 - 0.13, 0.82, -3.23), (s * 0.74 + 0.13, 1.0, -3.1), 'Works Head', 0.02)
        cb(P, ORANGE, (s * 0.915 - 0.04, 0.82, -3.2), (s * 0.915 + 0.04, 1.0, -3.02), HAZARD, 0.01)
        cb(P, (0.55, 0.56, 0.58), (s * (w - 0.09) - 0.05, 0.62, -1.0), (s * (w - 0.09) + 0.05, 0.64, 3.0), GALV, 0.0)
        if not P.far:
            for y in (1.2, 1.8):
                cb(P, SILVER, (s * 0.84 - 0.17, y, -1.1), (s * 0.84 + 0.17, y + 0.03, 2.6), GALV, 0.0, bottom=True)
                for i in range(6):
                    h = 0.2 + 0.09 * ((i * 5 + s) % 3)
                    cb(P, (0.42 + 0.04 * (i % 3), 0.29, 0.16), (s * 0.84 - 0.15, y + 0.03, -1.0 + i * 0.58), (s * 0.84 + 0.15, y + 0.03 + h, -0.56 + i * 0.58), TIMBER, 0.006)
            for k in (0.0,):                                       # a back door folded against the side
                cb(P, WHITE, (s * (w + 0.03) - 0.02, 0.62, 2.15), (s * (w + 0.03) + 0.02, 2.68, 3.12), TINT, 0.004)
    cb(P, DARK, (-0.95, 0.34, -3.32), (0.95, 0.66, -3.15), PLASTIC, 0.04, bottom=True)
    tail_lamps(P, 3.14, 0.5, 2.1)


@piece('handTruck', 'service', 1000, 30)
def hand_truck(P):
    """A sack truck with three parcels."""
    for s in (-1, 1):
        bar(P, DARK, (s * 0.2, 0.05, 0), (s * 0.2, 1.2, 0.3), 0.03, mat=IRON)
        wheel(P, s * 0.27, 0.12, 0.08, 0.12, 0.06)
    cb(P, DARK, (-0.22, 0.02, -0.28), (0.22, 0.045, 0.02), IRON, 0.0, bottom=True)
    for i, (h, c) in enumerate(((0.35, 0.42), (0.28, 0.46), (0.2, 0.4))):
        y = 0.05 + sum((0.35, 0.28, 0.2)[:i])
        cb(P, (c, 0.29, 0.16), (-0.2 + 0.01 * i, y, -0.26 + 0.07 * i), (0.2, y + h - 0.01, 0.02 + 0.07 * i), TIMBER, 0.008)


@piece('triangle', 'service', 120, 12)
def triangle(P):
    """A red warning triangle on the road, its face to +Z."""
    for k in range(3):
        a, b = math.pi / 2 + 2 * math.pi * k / 3, math.pi / 2 + 2 * math.pi * (k + 1) / 3
        p = [(0.27 * math.cos(t), 0.2 + 0.27 * math.sin(t), 0) for t in (a, b)]
        bar(P, (0.75, 0.03, 0.02), p[0], p[1], 0.05, 0.02, PLASTIC)
    bar(P, DARK, (-0.25, 0.015, 0), (0.25, 0.015, 0), 0.03, mat=IRON)


# ---------------------------------------------------------------- food trucks, market
@piece('foodTruck', 'market', 5200, 440, lite=True, L=6.6)
def food_truck(P):
    """A step van turned kitchen: its hatch to +X (the kerb), an awning up on struts, a counter, a menu, strings of lamps."""
    w = 1.1
    chassis(P, -2.4, 3.0, (-2.2, 1.9), 0.4, w=2.1)
    prof = [(-3.3, 0.45), (-3.3, 1.1), (-3.0, 1.35), (-2.75, 2.65), (-2.5, 2.8), (3.3, 2.8), (3.3, 0.45)]
    s = len(P.faces)
    cext(P, prof, -w, w, TINT, 'x', r=0.06)
    tint(P, s, WHITE)
    panel(P, DARK, [(x, y, -3.02 + (y - 1.35) * 0.25 / 1.3 - 0.012) for x, y in ((-0.98, 1.45), (0.98, 1.45), (0.95, 2.55), (-0.95, 2.55))], 'Works Glazing', False)
    for s in (-1, 1):
        q = [(s * (w + 0.007), 1.4, -2.7), (s * (w + 0.007), 1.4, -1.85), (s * (w + 0.007), 2.35, -1.85), (s * (w + 0.007), 2.35, -2.55)]
        panel(P, DARK, q if s > 0 else q[::-1], 'Works Glazing', False)
        cb(P, WHITE, (s * 0.82 - 0.12, 0.75, -3.32), (s * 0.82 + 0.12, 0.97, -3.2), 'Works Head', 0.03)
        cb(P, SILVER, (s * w - 0.01, 0.5, -3.1), (s * w + 0.01, 0.95, 3.2), GALV, 0.0)
    cb(P, SILVER, (-w, 0.35, -3.42), (w, 0.55, -3.25), GALV, 0.03, bottom=True)
    # the hatch: a lit kitchen behind it, the counter, the awning
    z0, z1, y0, y1 = -1.3, 1.9, 1.25, 2.3
    panel(P, (0.75, 0.55, 0.32), [(w + 0.008, y0, z0), (w + 0.008, y0, z1), (w + 0.008, y1, z1), (w + 0.008, y1, z0)][::-1], 'Works Kitchen', False)
    P.faces[-1] = P.faces[-1]
    cb(P, SILVER, (w - 0.02, y0 - 0.05, z0 - 0.1), (w + 0.42, y0, z1 + 0.1), GALV, 0.008, bottom=True)
    if not P.far:
        for i in range(7):                                         # sauce bottles, boxes, a hood and shelves in the hatch
            z = z0 + 0.25 + i * 0.44
            col(P, ((0.6, 0.03, 0.02), (0.75, 0.5, 0.03), (0.2, 0.35, 0.1))[i % 3], P.lathe, [(0.035, y0), (0.035, y0 + 0.17), (0.012, y0 + 0.22)], PLASTIC, 6, c=(w + 0.3, z))
        cb(P, SILVER, (w + 0.01, 2.02, z0), (w + 0.05, y1, z1), GALV, 0.0, bottom=True)
        for i in range(5):
            cb(P, (0.25, 0.22, 0.2), (w + 0.01, 1.62, z0 + 0.12 + i * 0.62), (w + 0.03, 1.66, z0 + 0.62 + i * 0.62), IRON, 0.0, bottom=True)
        for z in (z0, z1):
            bar(P, SILVER, (w, y1 - 0.2, z), (w + 1.1, y1 + 0.42, z), 0.03, mat=GALV)
    n = 2 if P.far else 8
    for i in range(n):                                             # a striped awning
        a, b = z0 - 0.15 + (z1 - z0 + 0.3) * i / n, z0 - 0.15 + (z1 - z0 + 0.3) * (i + 1) / n
        c = (0.6, 0.04, 0.03) if i % 2 else WHITE
        panel(P, c, [(w, y1 + 0.28, a), (w + 1.25, y1 + 0.42, a), (w + 1.25, y1 + 0.42, b), (w, y1 + 0.28, b)], FABRIC)
        panel(P, c, [(w + 1.25, y1 + 0.42, a), (w + 1.25, y1 + 0.24, a), (w + 1.25, y1 + 0.24, b), (w + 1.25, y1 + 0.42, b)], FABRIC)
    cb(P, (0.03, 0.03, 0.032), (w, 0.98, 2.1), (w + 0.03, 2.35, 3.0), PLASTIC, 0.01)
    letters(P, 'MENU', (w + 0.034, 2.2, 2.55), 0.13, WHITE, axis='x', face=1, bold=0.01)
    if P.near:
        for i in range(7):
            cb(P, (0.55, 0.52, 0.45), (w + 0.03, 1.95 - i * 0.13, 2.2), (w + 0.034, 1.98 - i * 0.13, 2.55 + 0.05 * (i % 4)), PAINT, 0.0)
    letters(P, 'STREET FOOD', (w + 0.012, 2.62, 0.4), 0.22, (0.08, 0.05, 0.04), axis='x', face=1, bold=0.02)
    letters(P, 'STREET FOOD', (-w - 0.012, 1.9, 0.4), 0.42, (0.08, 0.05, 0.04), axis='x', face=-1, bold=0.02)
    for i in range(3 if P.far else 9):
        z = z0 - 0.1 + i * (z1 - z0 + 0.2) / (2 if P.far else 8)
        col(P, (1.0, 0.8, 0.45), kit.blob, P, (w + 1.2, y1 + 0.18, z), (0.045, 0.055, 0.045), LAMP, nu=5, nv=3, rough=0)
    pipe(P, DARK, (-0.4, 2.8, 1.2), (-0.4, 3.05, 1.2), 0.16, IRON, 10)
    cb(P, SILVER, (0.1, 2.8, 0.0), (0.8, 3.0, 0.8), GALV, 0.03)
    tail_lamps(P, 3.3, 0.6, 2.1)


@piece('stall', 'market', 1500, 130, lite=True)
def stall(P):
    """A 3 m market stall: a pitched canopy in the instance colour, a table with a cloth, crates and heaps; open to -Z."""
    for x in (-1.45, 1.45):
        for z, h in ((-1.15, 2.15), (1.15, 2.15)):
            pipe(P, SILVER, (x, 0, z), (x, h, z), 0.022, GALV, 6)
    s = len(P.faces)
    n = 1 if P.far else 6
    for sz in (-1, 1):
        for i in range(n):
            a, b = -1.55 + 3.1 * i / n, -1.55 + 3.1 * (i + 1) / n
            q = [(a, 2.72, 0), (b, 2.72, 0), (b, 2.15, sz * 1.3), (a, 2.15, sz * 1.3)]
            v = [(a, 2.15, sz * 1.3), (b, 2.15, sz * 1.3), (b, 1.93, sz * 1.31), (a, 1.93, sz * 1.31)]
            for p in (q, v):
                s0 = len(P.faces)
                P.plate(p, CLOTH)
                tint(P, s0, WHITE if i % 2 == 0 else (0.45, 0.45, 0.44))
    for x in (-1.55, 1.55):
        panel(P, WHITE, [(x, 2.72, 0), (x, 2.15, -1.3), (x, 2.15, 1.3)], CLOTH)
    s0 = len(P.faces)
    cbox(P, (-1.4, 0.05, -1.0), (1.4, 0.82, -0.2), FABRIC, 0.02)
    tint(P, s0, (0.42, 0.38, 0.30))
    cols = ((0.6, 0.05, 0.02), (0.75, 0.32, 0.03), (0.15, 0.35, 0.05), (0.7, 0.6, 0.08), (0.35, 0.05, 0.12), (0.5, 0.36, 0.16))
    for i in range(3 if P.far else 6):
        x = -1.15 + i * (1.15 if P.far else 0.46)
        cb(P, TIMBER_RGB, (x - 0.2, 0.82, -0.95), (x + 0.2, 0.95, -0.3), TIMBER, 0.0)
        if P.far:
            cb(P, cols[i * 2], (x - 0.18, 0.95, -0.92), (x + 0.18, 1.05, -0.33), PAINT, 0)
        else:
            for k in range(9):
                col(P, cols[i], kit.blob, P, (x - 0.12 + 0.12 * (k % 3), 0.98 + (0.05 if k == 4 else 0), -0.82 + 0.2 * (k // 3)), (0.07, 0.06, 0.08), PAINT, nu=5, nv=3, seed=k, rough=0.05)
    if not P.far:
        for i in range(4):
            cb(P, TIMBER_RGB, (-1.2 + i * 0.62, 0, 0.5), (-0.7 + i * 0.62, 0.3 + 0.28 * (i % 2), 0.95), TIMBER, 0.01)
    col(P, (1.0, 0.8, 0.45), kit.blob, P, (0, 2.35, 0), (0.06, 0.08, 0.06), LAMP, nu=5, nv=3, rough=0)


@piece('tent', 'market', 500, 70)
def tent(P):
    """A 3 x 3 m pop-up canopy in the instance colour."""
    for x in (-1.45, 1.45):
        for z in (-1.45, 1.45):
            pipe(P, SILVER, (x, 0, z), (x, 2.3, z), 0.025, GALV, 6)
    c = [(-1.5, -1.5), (1.5, -1.5), (1.5, 1.5), (-1.5, 1.5)]
    for i in range(4):
        a, b = c[i], c[(i + 1) % 4]
        panel(P, WHITE, [(a[0], 2.3, a[1]), (b[0], 2.3, b[1]), (0, 3.2, 0)], CLOTH)
        panel(P, WHITE, [(a[0], 2.3, a[1]), (b[0], 2.3, b[1]), (b[0], 2.06, b[1]), (a[0], 2.06, a[1])], CLOTH)


@piece('table', 'market', 420, 50)
def picnic_table(P):
    """A folding table 1.8 m long along X with a cloth, cups in rows (a race's water table, a market's spare one)."""
    cb(P, WHITE, (-0.9, 0.06, -0.38), (0.9, 0.76, 0.38), CLOTH, 0.02)
    if P.far:
        return
    for i in range(12):
        for j in range(3):
            col(P, (0.75, 0.78, 0.8), P.lathe, [(0.028, 0.76), (0.038, 0.87)], PLASTIC, 5, c=(-0.8 + i * 0.145, -0.22 + j * 0.2))


@piece('bunting', 'market', 60, 20, L=10.0)
def bunting(P):
    """A 10 m string of pennants along X from 0, sagging 0.5 m."""
    y = lambda x: -0.5 * 4 * (x / 10) * (1 - x / 10)
    n = 20
    cols = ((0.6, 0.04, 0.03), (0.75, 0.5, 0.03), (0.05, 0.2, 0.5), (0.05, 0.3, 0.12), WHITE)
    for i in range(n):
        x = 0.25 + i * 0.5
        s = len(P.faces)
        P.face([(x - 0.13, y(x - 0.13), 0), (x + 0.13, y(x + 0.13), 0), (x, y(x) - 0.32, 0)], FLAG)
        P.face([(x + 0.13, y(x + 0.13), 0), (x - 0.13, y(x - 0.13), 0), (x, y(x) - 0.32, 0)], FLAG)
        tint(P, s, cols[i % 5])


# ---------------------------------------------------------------- the stage
@piece('stage', 'stage', 4600, 420)
def stage(P):
    """A 6 x 4 m stage 0.7 m high open to -Z: a truss arch with lamps, a back cloth, speakers, a drum kit, stands."""
    cb(P, (0.05, 0.05, 0.055), (-3, 0.0, -2), (3, 0.7, 2), TIMBER, 0.01)
    if not P.far:
        for i in range(9):
            cb(P, (0.09, 0.09, 0.095), (-3 + i * 0.667, 0.7, -2), (-2.35 + i * 0.667, 0.72, 2), TIMBER, 0.0)
    for x in (-2.8, 2.8):
        lattice(P, SILVER, (x, 0.7, 1.7), (x, 4.4, 1.7), 0.28, 0.28, 8, 0.025, 0.012)
        lattice(P, SILVER, (x, 0.7, -1.7), (x, 4.4, -1.7), 0.28, 0.28, 8, 0.025, 0.012)
    for z in (-1.7, 1.7):
        lattice(P, SILVER, (-2.8, 4.4, z), (2.8, 4.4, z), 0.28, 0.28, 12, 0.025, 0.012)
    s = len(P.faces)
    P.plate([(-3.2, 4.55, -2.1), (3.2, 4.55, -2.1), (3.2, 4.9, 2.0), (-3.2, 4.9, 2.0)], CLOTH)
    P.plate([(-2.7, 0.75, 1.68), (2.7, 0.75, 1.68), (2.7, 4.3, 1.68), (-2.7, 4.3, 1.68)], FABRIC)
    tint(P, s, WHITE)
    tint(P, s + 2, (0.05, 0.02, 0.09))
    letters(P, 'LIVE MUSIC', (0, 3.3, 1.66), 0.55, (0.8, 0.45, 0.06), bold=0.02)
    lamps = ((0.9, 0.2, 0.1), (0.2, 0.4, 1.0), (0.9, 0.7, 0.2), (0.6, 0.15, 0.9), (0.2, 0.8, 0.5))
    for i in range(5):
        x = -2.2 + i * 1.1
        pipe(P, DARK, (x, 4.15, -1.7), (x, 3.9, -1.45), 0.1, IRON, 8)
        pipe(P, lamps[i], (x, 3.9, -1.45), (x, 3.885, -1.435), 0.085, LAMP, 8)
    for s in (-1, 1):                                              # speakers, wedges
        for k in range(3):
            cb(P, DARK, (s * 3.7 - 0.36, k * 0.62, -2.2), (s * 3.7 + 0.36, k * 0.62 + 0.6, -1.55), PLASTIC, 0.03, bottom=True)
            if not P.far:
                pipe(P, (0.07, 0.07, 0.075), (s * 3.7, k * 0.62 + 0.3, -2.2), (s * 3.7, k * 0.62 + 0.3, -2.212), 0.22, IRON, 14)
        s0 = len(P.faces)
        P.loft([[(s * 1.2 - 0.3, 0.72, -1.85), (s * 1.2 + 0.3, 0.72, -1.85), (s * 1.2 + 0.3, 0.72, -1.4), (s * 1.2 - 0.3, 0.72, -1.4)], [(s * 1.2 - 0.3, 1.05, -1.6), (s * 1.2 + 0.3, 1.05, -1.6), (s * 1.2 + 0.3, 1.05, -1.42), (s * 1.2 - 0.3, 1.05, -1.42)]], PLASTIC)
        tint(P, s0, DARK)
    if P.far:
        return
    red = (0.35, 0.02, 0.03)                                       # the drum kit
    s0 = len(P.faces)
    turned(P, [(0.28, 0), (0.28, 0.4)], (0, 1.02, 0.55), (0, 0, 1), PAINT, 16, caps=(True, True))
    tint(P, s0, red)
    pipe(P, WHITE, (0, 1.02, 0.55), (0, 1.02, 0.545), 0.26, PAINT, 16)
    for x, y, z, r, h in ((-0.3, 1.32, 0.7, 0.16, 0.2), (0.3, 1.32, 0.7, 0.16, 0.2), (0.62, 0.86, 1.05, 0.2, 0.36), (-0.55, 1.15, 1.05, 0.17, 0.13)):
        pipe(P, red, (x, y, z), (x, y + h, z), r, PAINT, 12)
        pipe(P, WHITE, (x, y + h, z), (x, y + h + 0.006, z), r * 0.97, PAINT, 12)
    for x, z, y in ((-0.85, 0.75, 1.75), (0.9, 0.7, 1.8), (-0.95, 1.15, 1.45)):
        pipe(P, SILVER, (x, 0.72, z), (x, y, z), 0.012, GALV, 5)
        col(P, (0.6, 0.42, 0.1), P.lathe, [(0.22, y - 0.02), (0.03, y + 0.02)], GALV, 14, c=(x, z))
    for x in (-1.3, 0.0, 1.4):                                     # microphone stands, an amplifier
        pipe(P, DARK, (x, 0.72, -1.2), (x, 2.15, -1.2), 0.012, IRON, 5)
        bar(P, DARK, (x - 0.2, 0.73, -1.2), (x + 0.2, 0.73, -1.2), 0.02, mat=IRON)
        col(P, (0.2, 0.2, 0.2), kit.blob, P, (x, 2.18, -1.22), (0.035, 0.05, 0.035), IRON, nu=6, nv=4, rough=0)
    for x in (-1.9, 1.95):
        cb(P, DARK, (x - 0.35, 0.72, 0.6), (x + 0.35, 1.35, 0.95), PLASTIC, 0.02)


# ---------------------------------------------------------------- the film shoot
@piece('filmCamera', 'film', 900, 90)
def film_camera(P):
    """A cinema camera on a dolly on 4 m of track along X, looking to -Z."""
    for z in (-0.31, 0.31):
        pipe(P, SILVER, (-2, 0.07, z), (2, 0.07, z), 0.022, GALV, 6)
    for i in range(3 if P.far else 7):
        x = -1.8 + i * (1.8 if P.far else 0.6)
        cb(P, TIMBER_RGB, (x - 0.05, 0, -0.42), (x + 0.05, 0.045, 0.42), TIMBER, 0.0)
    cb(P, DARK, (-0.55, 0.14, -0.4), (0.55, 0.24, 0.4), IRON, 0.02, bottom=True)
    for x in (-0.45, 0.45):
        for z in (-0.31, 0.31):
            pipe(P, DARK, (x, 0.13, z - 0.04), (x, 0.13, z + 0.04), 0.06, RUBBER, 8)
    pipe(P, DARK, (0, 0.24, 0), (0, 1.25, 0), 0.06, IRON, 10)
    cb(P, (0.06, 0.06, 0.065), (-0.12, 1.32, -0.2), (0.12, 1.6, 0.25), PLASTIC, 0.02, bottom=True)
    pipe(P, DARK, (0, 1.46, -0.2), (0, 1.46, -0.5), 0.07, IRON, 12)
    cb(P, DARK, (-0.17, 1.35, -0.62), (0.17, 1.58, -0.48), PLASTIC, 0.01, bottom=True)
    cb(P, DARK, (-0.11, 1.6, 0.02), (0.11, 1.8, 0.28), PLASTIC, 0.05)
    cb(P, (0.08, 0.10, 0.14), (0.14, 1.5, -0.05), (0.17, 1.65, 0.2), 'Works Window', 0.005, bottom=True)
    cb(P, DARK, (0.3, 0.24, 0.1), (0.55, 0.62, 0.35), FABRIC, 0.03)


@piece('filmLight', 'film', 420, 50)
def film_light(P):
    """A big lamp on a wheeled stand, 3.4 m up, facing -Z, with barn doors."""
    for k in range(3):
        a = 2 * math.pi * k / 3
        bar(P, DARK, (0, 0.6, 0), (0.75 * math.cos(a), 0.06, 0.75 * math.sin(a)), 0.035, mat=IRON)
    pipe(P, SILVER, (0, 0.5, 0), (0, 3.2, 0), 0.03, GALV, 6)
    pipe(P, (0.10, 0.16, 0.30), (0, 3.35, 0.3), (0, 3.2, -0.25), 0.3, PAINT, 14)
    pipe(P, WHITE, (0, 3.2, -0.25), (0, 3.197, -0.262), 0.27, LAMP, 14)
    for s in (-1, 1):
        panel(P, DARK, [(s * 0.3, 2.95, -0.24), (s * 0.3, 3.45, -0.3), (s * 0.52, 3.5, -0.6), (s * 0.52, 2.9, -0.52)], IRON)
        bx(P, (0.5, 0.42, 0.3), (0.3 * s, 0.09, 0.3 * s), (0.28, 0.12, 0.18), FABRIC)


@piece('filmFlag', 'film', 120, 24)
def film_flag(P):
    """A 2.4 m white silk in a frame on two stands."""
    for x in (-1.3, 1.3):
        pipe(P, SILVER, (x, 0, 0), (x, 2.7, 0), 0.022, GALV, 6)
        bar(P, DARK, (x, 0.03, -0.45), (x, 0.03, 0.45), 0.03, mat=IRON)
    panel(P, WHITE, [(-1.2, 1.0, 0.25), (1.2, 1.0, 0.25), (1.2, 3.0, -0.35), (-1.2, 3.0, -0.35)], FABRIC)
    for y, z in ((1.0, 0.25), (3.0, -0.35)):
        bar(P, SILVER, (-1.25, y, z), (1.25, y, z), 0.03, mat=GALV)


@piece('directorSet', 'film', 700, 60)
def director_set(P):
    """Two folding chairs and a monitor cart, facing -Z."""
    for x in (-0.5, 0.35):
        for s in (-1, 1):
            bar(P, TIMBER_RGB, (x + s * 0.25, 0, -0.2), (x + s * 0.25, 0.65, 0.2), 0.03, 0.03, TIMBER)
            bar(P, TIMBER_RGB, (x + s * 0.25, 0, 0.2), (x + s * 0.25, 0.65, -0.2), 0.03, 0.03, TIMBER)
            bar(P, TIMBER_RGB, (x + s * 0.25, 0.6, 0.2), (x + s * 0.25, 1.15, 0.24), 0.03, 0.03, TIMBER)
            bar(P, TIMBER_RGB, (x + s * 0.27, 0.85, -0.22), (x + s * 0.27, 0.85, 0.24), 0.05, 0.025, TIMBER)
        cb(P, DARK, (x - 0.24, 0.6, -0.2), (x + 0.24, 0.63, 0.2), FABRIC, 0.0, bottom=True)
        cb(P, DARK, (x - 0.26, 0.95, 0.21), (x + 0.26, 1.13, 0.24), FABRIC, 0.0, bottom=True)
    cb(P, DARK, (1.0, 0.3, -0.35), (1.6, 0.36, 0.2), IRON, 0.0, bottom=True)
    cb(P, DARK, (1.0, 0.85, -0.35), (1.6, 0.9, 0.2), IRON, 0.0, bottom=True)
    for x in (1.02, 1.58):
        for z in (-0.33, 0.18):
            pipe(P, DARK, (x, 0, z), (x, 0.9, z), 0.015, IRON, 5)
    cb(P, DARK, (1.02, 0.95, -0.3), (1.58, 1.35, -0.24), PLASTIC, 0.01, bottom=True)
    panel(P, (0.35, 0.5, 0.7), [(1.05, 0.98, -0.237), (1.55, 0.98, -0.237), (1.55, 1.32, -0.237), (1.05, 1.32, -0.237)], LAMP, False)


# ---------------------------------------------------------------- parade and race
@piece('raceArch', 'parade', 1700, 160, W=9.0)
def race_arch(P):
    """An inflatable arch 9 m inside, 5.6 m high, across X, FINISH on both faces, a clock."""
    pts = [(-4.9, 0, 0), (-4.9, 4.4, 0), (-4.3, 5.3, 0), (-3.4, 5.7, 0), (3.4, 5.7, 0), (4.3, 5.3, 0), (4.9, 4.4, 0), (4.9, 0, 0)]
    s = len(P.faces)
    P.sweep(kit.spline(pts, 1 if P.far else 3), 0.55, CLOTH, 6 if P.far else 12)
    tint(P, s, WHITE)
    for f in (-1, 1):
        cb(P, WHITE, (-3.2, 5.2, f * 0.57 - 0.01), (3.2, 6.2, f * 0.57 + 0.01), FABRIC, 0.0, bottom=True)
        letters(P, 'FINISH', (0, 5.7, f * 0.59), 0.7, (0.02, 0.03, 0.05), face=f, bold=0.02)
    cb(P, DARK, (-1.0, 4.55, -0.15), (1.0, 5.05, 0.15), PLASTIC, 0.02, bottom=True)
    for f in (-1, 1):
        letters(P, '2:14:07', (0, 4.8, f * 0.156), 0.3, (1.0, 0.45, 0.05), face=f, mat=LAMP, bold=0.01)


@piece('featherFlag', 'parade', 120, 16)
def feather_flag(P):
    """A 3.4 m feather flag in the instance colour on a cross base."""
    pipe(P, DARK, (0, 0, 0), (0, 3.4, 0), 0.018, IRON, 5)
    for a in (0, math.pi / 2):
        bar(P, DARK, (-0.35 * math.cos(a), 0.02, -0.35 * math.sin(a)), (0.35 * math.cos(a), 0.02, 0.35 * math.sin(a)), 0.04, 0.02, IRON)
    n = 2 if P.far else 6
    for i in range(n):
        y0, y1 = 0.7 + 2.65 * i / n, 0.7 + 2.65 * (i + 1) / n
        f = lambda y: 0.75 * min(1, (3.4 - y) * 1.3)
        s = len(P.faces)
        P.plate([(0, y0, 0), (f(y0), y0, 0), (f(y1), y1, 0), (0, y1, 0)], 'Works FlagTint')
        tint(P, s, WHITE)


def _float(P, body, trim):
    w = 1.35
    cb(P, body, (-w, 0.28, -3.6), (w, 0.95, 3.6), FABRIC, 0.08, bottom=True)
    cb(P, trim, (-w - 0.03, 0.8, -3.63), (w + 0.03, 1.0, 3.63), CLOTH, 0.02)
    if not P.far:
        n = 24
        for s in (-1, 1):
            for i in range(n):                                      # a scalloped skirt
                z = -3.5 + 7.0 * i / n
                panel(P, trim if i % 2 else WHITE, [(s * (w + 0.02), 0.8, z), (s * (w + 0.02), 0.8, z + 0.28), (s * (w + 0.03), 0.42, z + 0.14)], FABRIC)
    for s in (-1, 1):
        for z in (-2.4, 2.4):
            wheel(P, s * 1.15, 0.3, z, 0.3, 0.2)


@piece('floatStar', 'parade', 4200, 380)
def float_star(P):
    """A parade float: stairs up to a great gold star with rays, balloons at the corners."""
    _float(P, (0.05, 0.12, 0.38), (0.75, 0.52, 0.06))
    for i in range(4):
        cb(P, ((0.55, 0.03, 0.05), WHITE)[i % 2], (-1.15, 1.0 + i * 0.3, -0.6 + i * 0.7), (1.15, 1.3 + i * 0.3, 2.9), FABRIC, 0.02)
    c = (0, 3.75, 1.9)
    pts = [(c[0] + (1.35 if k % 2 == 0 else 0.56) * math.sin(math.pi * k / 5), c[1] + (1.35 if k % 2 == 0 else 0.56) * math.cos(math.pi * k / 5)) for k in range(10)]
    s0 = len(P.faces)
    for f in (-1, 1):
        for k in range(10):
            a, b = pts[k], pts[(k + 1) % 10]
            P.face([(a[0], a[1], c[2]), (b[0], b[1], c[2]), (c[0], c[1], c[2] + f * 0.36)], PAINT, toward=(0, 0, f))
    tint(P, s0, (0.8, 0.52, 0.06))
    pipe(P, SILVER, (0, 2.0, 1.95), (0, 2.8, 1.95), 0.06, GALV, 8)
    _balloons(P, [(x, z) for x in (-1.1, 1.1) for z in (-3.2, 3.2)])


def _balloons(P, at):
    cols = ((0.6, 0.03, 0.04), (0.75, 0.5, 0.03), (0.04, 0.2, 0.6), (0.5, 0.06, 0.35), (0.05, 0.4, 0.2))
    for q, (x, z) in enumerate(at):
        for i in range(3 if P.far else 11):
            a = i * 2.4 + q
            y = 1.2 + i * (0.5 if P.far else 0.14)
            col(P, cols[(i + q) % 5], kit.blob, P, (x + 0.2 * math.cos(a), y, z + 0.2 * math.sin(a)), (0.17, 0.2, 0.17), TINTLESS, nu=5 if P.far else 8, nv=3 if P.far else 5, rough=0)


TINTLESS = PAINT


@piece('floatWhale', 'parade', 4600, 380)
def float_whale(P):
    """A parade float: a smiling whale over waves, a spout of streamers, balloons."""
    _float(P, (0.03, 0.30, 0.32), (0.85, 0.85, 0.82))
    n, m = (8, 6) if P.far else (18, 14)
    rings = []
    for i in range(1, m):
        t = i / m
        r = 1.15 * math.sin(math.pi * t ** 0.8) ** 0.7 * (1 - 0.45 * t)
        z = -2.7 + 5.0 * t
        y = 2.15 + 0.9 * max(0, t - 0.6) ** 1.3 * 2.4
        rings.append([(r * math.cos(a), y + r * 0.92 * math.sin(a), z) for a in (2 * math.pi * k / n for k in range(n))])
    s0 = len(P.faces)
    P.loft(rings, PAINT, smooth=80)
    for i in range(s0, len(P.faces)):
        P.cols[i] = [(0.72, 0.75, 0.76) if P.verts[k].y < 1.85 else (0.05, 0.16, 0.36) for k in P.faces[i][0]]
    for s in (-1, 1):                                               # flukes, fins, eyes
        panel(P, (0.05, 0.16, 0.36), [(0, 3.35, 2.1), (s * 1.3, 3.9, 2.9), (s * 0.9, 3.75, 2.3)], PAINT)
        panel(P, (0.05, 0.16, 0.36), [(s * 0.95, 1.9, -0.9), (s * 1.75, 1.55, -0.1), (s * 0.95, 1.8, -0.2)], PAINT)
        col(P, WHITE, kit.blob, P, (s * 0.86, 2.35, -1.75), (0.09, 0.16, 0.16), PAINT, nu=8, nv=5, rough=0)
        col(P, DARK, kit.blob, P, (s * 0.92, 2.35, -1.82), (0.06, 0.09, 0.09), PAINT, nu=8, nv=5, rough=0)
    for i in range(3 if P.far else 9):
        a = 2 * math.pi * i / (3 if P.far else 9)
        p = [(0.32 * k * math.cos(a), 3.2 + 1.15 * math.sin(k * 0.95), -0.8 + 0.32 * k * math.sin(a)) for k in (0, 1, 2, 3)]
        col(P, WHITE if i % 2 else (0.35, 0.6, 0.75), P.sweep, kit.spline(p, 1 if P.far else 3), 0.035, FABRIC, 4)
    for i in range(4 if P.far else 12):                              # waves round the deck
        z = -3.3 + i * (2.2 if P.far else 0.6)
        for s in (-1, 1):
            col(P, (0.15, 0.45, 0.5), kit.blob, P, (s * 1.15, 1.05, z), (0.22, 0.24, 0.34), FABRIC, nu=6, nv=4, seed=i, rough=0.1)
    _balloons(P, [(x, 3.25) for x in (-1.0, 1.0)])


# ---------------------------------------------------------------- flags
@piece('flagPole', 'parade', 260, 40, lite=True)
def flag_pole(P):
    """An 8 m pole with a plain three-band flag in the instance colour, 2.4 x 1.4 m, flying to +X."""
    pipe(P, SILVER, (0, 0, 0), (0, 8, 0), 0.055, GALV, 8, r1=0.035)
    col(P, (0.7, 0.5, 0.1), kit.blob, P, (0, 8.08, 0), (0.09, 0.09, 0.09), GALV, nu=8, nv=5, rough=0)
    cb(P, (0.5, 0.49, 0.46), (-0.3, 0, -0.3), (0.3, 0.12, 0.3), CONC, 0.02)
    n = 3 if P.far else 10
    for k in range(3):
        for i in range(n):
            x0, x1 = 0.06 + 2.4 * i / n, 0.06 + 2.4 * (i + 1) / n
            y0, y1 = 7.75 - 0.47 * (k + 1), 7.75 - 0.47 * k
            s = len(P.faces)
            P.plate([(x0, y0, 0), (x1, y0, 0), (x1, y1, 0), (x0, y1, 0)], 'Works FlagTint')
            tint(P, s, WHITE if k == 1 else (0.32, 0.32, 0.32) if k else (0.62, 0.62, 0.6))


# ---------------------------------------------------------------- in the air
@piece('heli', 'air', 2600, 320, lite=True)
def heli(P):
    """A news helicopter, its nose to -Z, 9 m long; the main rotor (`rotor`) at (0, 2.35, 0.1), the tail one at (0.3, 1.9, 6.6)."""
    n, prof = (8 if P.far else 16), [(0.12, -2.35), (0.62, -1.9), (0.88, -1.1), (0.95, 0.0), (0.8, 1.1), (0.42, 2.0), (0.2, 2.6)]
    rings = [[(r * math.cos(a), 1.05 + 0.02 * i + r * 0.92 * math.sin(a), z) for a in (2 * math.pi * k / n for k in range(n))] for i, (r, z) in enumerate(prof)]
    s0 = len(P.faces)
    P.loft(rings, PAINT, smooth=80)
    for i in range(s0, len(P.faces)):
        c = sum((P.verts[k] for k in P.faces[i][0]), Vector()) / len(P.faces[i][0])
        rgb = (0.02, 0.025, 0.03) if c.z < -0.9 and c.y > 0.95 else (0.03, 0.09, 0.26) if c.y > 1.0 else (0.72, 0.72, 0.70)
        P.cols[i] = [rgb] * len(P.faces[i][0])
    col(P, (0.03, 0.09, 0.26), P.tube, (0, 1.35, 2.2), (0, 1.75, 6.7), 0.24, PAINT, 8, r1=0.1)
    panel(P, (0.72, 0.3, 0.03), [(0, 1.6, 6.2), (0, 1.75, 6.75), (0, 2.75, 7.1), (0, 2.75, 6.8)], PAINT)
    panel(P, (0.03, 0.09, 0.26), [(-0.9, 1.6, 5.3), (0.9, 1.6, 5.3), (0.9, 1.62, 5.7), (-0.9, 1.62, 5.7)], PAINT)
    cb(P, (0.03, 0.09, 0.26), (-0.35, 1.8, -0.6), (0.35, 2.15, 1.5), PAINT, 0.1)
    pipe(P, DARK, (0, 2.1, 0.1), (0, 2.4, 0.1), 0.06, IRON, 8)
    for s in (-1, 1):
        pipe(P, DARK, (s * 0.95, 0.03, -1.6), (s * 0.95, 0.03, 1.4), 0.035, IRON, 6)
        for z in (-0.9, 0.8):
            pipe(P, DARK, (s * 0.95, 0.03, z), (s * 0.5, 0.45, z), 0.03, IRON, 6)
        _strobe(P, s * 0.92, 1.0, 0.4, RED if s < 0 else BLUE, 0.06)
    col(P, DARK, kit.blob, P, (0, 0.18, -1.7), (0.18, 0.18, 0.18), PLASTIC, nu=8, nv=5, rough=0)
    letters(P, 'NEWS', (0.62, 1.55, 3.1), 0.01, WHITE) if False else None
    for s in (-1, 1):
        letters(P, 'NEWS', (s * 0.965, 1.15, 0.45), 0.34, WHITE, axis='x', face=s, bold=0.02)
    col(P, (1, 0.95, 0.85), P.tube, (0, 0.1, -1.2), (0, 0.09, -1.23), 0.12, LAMP, 8)


@piece('rotor', 'air', 60, 40, lite=True)
def rotor(P):
    """The main rotor turning: a faint disc 9 m across and two blades, about the origin."""
    n = 16 if P.far else 28
    s = len(P.faces)
    P.plate([(4.5 * math.cos(2 * math.pi * i / n), 0.02, 4.5 * math.sin(2 * math.pi * i / n)) for i in range(n)], 'Works Blur')
    tint(P, s, (0.10, 0.10, 0.11))
    cb(P, DARK, (-0.12, 0, -4.5), (0.12, 0.03, 4.5), IRON, 0.0, bottom=True)


@piece('blimp', 'air', 1700, 260, lite=True)
def blimp(P):
    """An airship 38 m long, its nose to -Z, in the instance colour with a white belly band, a gondola, fins, lamps."""
    n, m = (10, 8) if P.far else (24, 18)
    rings = []
    for i in range(1, m):
        t = i / m
        r = 5.2 * math.sqrt(max(0, 1 - (2 * t ** 0.85 - 1) ** 2)) ** 1.05
        rings.append([(r * math.cos(a), r * math.sin(a), -19 + 38 * t) for a in (2 * math.pi * k / n for k in range(n))])
    s0 = len(P.faces)
    P.loft(rings, TINT, smooth=80)
    for i in range(s0, len(P.faces)):
        P.cols[i] = [WHITE if abs(P.verts[k].y) < 1.9 else (0.45, 0.45, 0.45) for k in P.faces[i][0]]
    for a in (45, 135, 225, 315):
        c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
        s0 = len(P.faces)
        P.plate([(c * 1.6, s * 1.6, 17), (c * 6.0, s * 6.0, 18.5), (c * 6.0, s * 6.0, 16), (c * 3.8, s * 3.8, 10.5)], TINT)
        tint(P, s0, WHITE)
    cb(P, WHITE, (-0.9, -6.6, -4), (0.9, -4.8, 1.5), PAINT, 0.25, bottom=True)
    for s in (-1, 1):
        q = [(s * 0.91, -5.9, -3.4), (s * 0.91, -5.9, 0.9), (s * 0.91, -5.3, 0.9), (s * 0.91, -5.3, -3.4)]
        panel(P, DARK, q if s > 0 else q[::-1], 'Works Glazing', False)
        pipe(P, DARK, (s * 1.7, -5.6, 0.2), (s * 1.7, -5.6, 1.6), 0.35, IRON, 8)
        bar(P, DARK, (s * 0.9, -5.6, 0.8), (s * 1.7, -5.6, 0.8), 0.15, mat=IRON)
    col(P, (0.8, 0.02, 0.02), kit.blob, P, (0, -6.7, -1), (0.2, 0.15, 0.2), 'Works Aviation', nu=6, nv=3, rough=0)
    for s in (-1, 1):
        letters(P, 'HELLO CITY', (s * 5.24, 0, 0), 2.2, (0.03, 0.05, 0.12), axis='x', face=s, bold=0.02)


@piece('pigeon', 'air', 160, 24, lite=True)
def pigeon(P):
    """A pigeon's body, 0.32 m long, its head to -Z, standing on y = 0; the wings (`pigeonWing`) at (+-0.05, 0.17, 0)."""
    n = 4 if P.far else 8
    prof = [(0.008, -0.17), (0.03, -0.15), (0.032, -0.115), (0.03, -0.09), (0.062, -0.03), (0.066, 0.03), (0.035, 0.1), (0.02, 0.18)]
    yy = [0.235, 0.24, 0.24, 0.215, 0.16, 0.14, 0.135, 0.13]
    if P.far:
        prof, yy = prof[::2] + prof[-1:], yy[::2] + yy[-1:]
    s0 = len(P.faces)
    P.loft([[(r * math.cos(a), y + r * math.sin(a), z) for a in (2 * math.pi * k / n for k in range(n))] for (r, z), y in zip(prof, yy)], PAINT, smooth=80)
    for i in range(s0, len(P.faces)):
        P.cols[i] = [(0.10, 0.14, 0.15) if P.verts[k].z < -0.06 else (0.08, 0.085, 0.095) if P.verts[k].z > 0.12 else (0.24, 0.25, 0.28) for k in P.faces[i][0]]
    for x in (-0.025, 0.025):
        col(P, (0.45, 0.1, 0.07), P.tube, (x, 0, 0.0), (x, 0.1, 0.01), 0.005, PLASTIC, 3)


@piece('pigeonWing', 'air', 24, 8, lite=True)
def pigeon_wing(P):
    """One wing from its shoulder (the origin) out along +X, 0.3 m: the engine turns it about Z and mirrors it."""
    s = len(P.faces)
    P.plate([(0, 0, -0.05), (0.15, 0.01, -0.07), (0.31, 0, 0.03), (0.16, 0, 0.07), (0, 0, 0.08)], FABRIC)
    tint(P, s, (0.22, 0.23, 0.26))


@piece('openHydrant', 'street', 420, 60)
def open_hydrant(P):
    """A hydrant with its side cap off, a wrench on top; the jet leaves (0.2, 0.45, 0) to +X."""
    red = (0.45, 0.03, 0.02)
    col(P, red, P.lathe, [(0.14, 0.0), (0.14, 0.05), (0.1, 0.07), (0.1, 0.6), (0.13, 0.62), (0.13, 0.66), (0.09, 0.74), (0.03, 0.8)], PAINT, 8 if P.far else 14)
    pipe(P, red, (0, 0.45, 0), (0.18, 0.45, 0), 0.055, PAINT, 10)
    pipe(P, SILVER, (0.18, 0.45, 0), (0.2, 0.45, 0), 0.06, GALV, 10)
    pipe(P, red, (0, 0.45, 0), (0, 0.45, -0.17), 0.07, PAINT, 10)
    bar(P, SILVER, (-0.25, 0.82, 0.05), (0.2, 0.82, -0.02), 0.03, 0.02, GALV)


@piece('steamStack', 'street', 260, 50)
def steam_stack(P):
    """A 3 m orange and white steam vent stack over a manhole, a cone at each side."""
    y = 0.0
    for i in range(6):
        col(P, ORANGE if i % 2 == 0 else WHITE, P.lathe, [(0.24, y), (0.24, y + 0.5)], PLASTIC, 8 if P.far else 16, caps=(False, False))
        y += 0.5
    col(P, DARK, P.lathe, [(0.32, 0.0), (0.3, 0.1), (0.25, 0.12)], IRON, 8 if P.far else 16, caps=(False, False))
    col(P, (0.02, 0.02, 0.02), P.lathe, [(0.23, 2.9), (0.0001, 2.9)], IRON, 8 if P.far else 16, caps=(False, False))
