"""What stands on and round a building site and in road works: hoarding, scaffolding, the steel frame of a rising
building, cabins, skips, plant, stacks of material, the trench and its plates, signs, the arrow board, loose things."""
import math

from base import *  # noqa: F401,F403
from machines import TIMBER_RGB

BLUE_H = (0.045, 0.13, 0.30)


# ---------------------------------------------------------------- hoarding
@piece('hoarding', 'site', 130, 24, lite=True, L=2.4)
def hoarding(P):
    """One 2.4 m bay of painted ply hoarding 2.4 m high, from x = 0, its street face at z = 0 (-Z)."""
    s = len(P.faces)
    cbox(P, (0.005, 0.12, 0.0), (2.395, 2.4, 0.03), TINT, 0.0)
    tint(P, s, WHITE)
    cb(P, TIMBER_RGB, (0, 0, 0.03), (0.09, 2.3, 0.12), TIMBER, 0.0)
    if not P.far:
        cb(P, WHITE, (0, 2.4, -0.03), (2.4, 2.45, 0.07), TINT, 0.0, bottom=True)
        cb(P, WHITE, (0, 0.0, -0.012), (2.4, 0.14, 0.03), TINT, 0.0)
        for y in (0.5, 1.7):
            cb(P, TIMBER_RGB, (0, y, 0.03), (2.4, y + 0.09, 0.075), TIMBER, 0.0, bottom=True)
        bar(P, TIMBER_RGB, (0.045, 1.9, 0.12), (0.045, 0.02, 1.0), 0.07, 0.04, TIMBER, r=0)


@piece('hoardingSign', 'site', 900, 30)
def hoarding_sign(P):
    """A notice for the hoarding (its back at z = 0): site safety, in plain words."""
    cb(P, WHITE, (-0.6, 0.0, -0.02), (0.6, 0.9, 0.0), PAINT, 0.003)
    cb(P, YELLOW, (-0.6, 0.62, -0.024), (0.6, 0.9, -0.01), PAINT, 0.0)
    letters(P, 'CAUTION', (0, 0.76, -0.026), 0.15, DARK, bold=0.012)
    letters(P, 'CONSTRUCTION SITE', (0, 0.45, -0.024), 0.08, DARK)
    letters(P, 'HARD HATS REQUIRED', (0, 0.28, -0.024), 0.07, DARK)
    letters(P, 'NO ENTRY', (0, 0.12, -0.024), 0.08, (0.5, 0.02, 0.02))


@piece('siteGate', 'site', 420, 120, L=4.8)
def site_gate(P):
    """A pair of chain-link gates over 4.8 m from x = 0, standing open into the site (+Z) by the engine's choice: shut here."""
    for x0 in (0.03, 2.43):
        for a, b in (((x0, 0.15), (x0 + 2.34, 0.15)), ((x0, 2.25), (x0 + 2.34, 2.25)), ((x0, 0.15), (x0, 2.25)), ((x0 + 2.34, 0.15), (x0 + 2.34, 2.25)), ((x0, 0.15), (x0 + 2.34, 2.25))):
            pipe(P, STEEL, (a[0], a[1], 0.05), (b[0], b[1], 0.05), 0.024, GALV, 6)
        P.plate([(x0, 0.15, 0.05), (x0 + 2.34, 0.15, 0.05), (x0 + 2.34, 2.25, 0.05), (x0, 2.25, 0.05)], WIRE)
    for x in (0, 4.8):
        cb(P, TIMBER_RGB, (x - 0.07, 0, 0), (x + 0.07, 2.6, 0.14), TIMBER, 0.01)


# ---------------------------------------------------------------- scaffolding
SB, SH, SD = 2.5, 2.0, 1.25


@piece('scaffold', 'site', 760, 90, lite=True, L=SB, H=SH, D=SD)
def scaffold(P):
    """One bay and lift: 2.5 m along X from 0, 2 m up, 1.25 m deep in z from 0 (the wall's side) to -1.25."""
    n = 6
    for z in (-0.06, -SD + 0.04):
        pipe(P, STEEL, (0, 0, z), (0, SH, z), 0.024, GALV, n, caps=(False, False))
        if P.near:
            pipe(P, STEEL, (0, SH - 0.1, z), (0, SH + 0.02, z), 0.034, GALV, n)
    for z, ys in ((-SD + 0.04, (1.0, 1.5, SH - 0.12)), (-0.06, (SH - 0.12,))):
        for y in ys:
            pipe(P, STEEL, (0, y, z), (SB, y, z), 0.022, GALV, n, caps=(False, False))
    pipe(P, STEEL, (0, SH - 0.12, 0), (0, SH - 0.12, -SD), 0.022, GALV, n, caps=(False, False))
    boards = 1 if P.far else 5
    for i in range(boards):
        z0 = -SD + 0.08 + i * (SD - 0.16) / boards
        k = 0.85 + 0.3 * ((i * 7) % 5) / 5
        cb(P, tuple(c * k for c in TIMBER_RGB), (0.01, SH - 0.09, z0), (SB - 0.01, SH - 0.05, z0 + (SD - 0.16) / boards - 0.015), TIMBER, 0.0, bottom=True)
    if not P.far:
        cb(P, YELLOW, (0, SH - 0.05, -SD + 0.045), (SB, SH + 0.11, -SD + 0.065), TIMBER, 0.0)
        pipe(P, STEEL, (0, 0, -SD + 0.02), (SB, SH - 0.1, -SD + 0.02), 0.02, GALV, n, caps=(False, False))


@piece('scaffoldBase', 'site', 60, 0)
def scaffold_base(P):
    """A sole board and base plates under one bay's standards."""
    for z in (-0.06, -SD + 0.04):
        cb(P, TIMBER_RGB, (-0.25, 0, z - 0.11), (0.25, 0.04, z + 0.11), TIMBER, 0.0)
        cb(P, STEEL, (-0.08, 0.04, z - 0.08), (0.08, 0.05, z + 0.08), GALV, 0.0)


@piece('scaffoldFan', 'site', 120, 24, L=SB)
def scaffold_fan(P):
    """The protection fan over the sidewalk: boards out and up from the first lift."""
    s = len(P.faces)
    cext(P, [(-SD, 0.0), (-SD - 1.5, 0.75), (-SD - 1.5, 0.79), (-SD, 0.04)], 0, SB, TIMBER, 'x', r=0)
    tint(P, s, TIMBER_RGB)
    if not P.far:
        for x in (0.02, SB - 0.02):
            pipe(P, STEEL, (x, -0.9, -SD), (x, 0.7, -SD - 1.4), 0.024, GALV, 6)


@piece('scaffoldNet', 'site', 8, 4, lite=True, L=SB, H=SH)
def scaffold_net(P):
    """Debris netting on one bay's outer face."""
    pts = [(0, 0, -SD), (SB, 0, -SD), (SB, SH, -SD), (0, SH, -SD)]
    P.plate(pts, NET)


# ---------------------------------------------------------------- a building going up
FB, FH = 6.0, 3.8


@piece('frame', 'site', 420, 70, lite=True, L=FB, H=FH)
def frame(P):
    """One bay of steel frame: a column at the origin, beams along +X and +Z 6 m, 3.8 m up, splice plates, fire paint."""
    rgb = (0.30, 0.10, 0.045)
    d, w = 0.15, 0.15
    if P.far:
        cb(P, rgb, (-0.15, 0, -0.15), (0.15, FH, 0.15), IRON, 0)
        cb(P, rgb, (0, FH - 0.4, -0.08), (FB, FH, 0.08), IRON, 0, bottom=True)
        cb(P, rgb, (-0.08, FH - 0.4, 0), (0.08, FH, FB), IRON, 0, bottom=True)
        return
    for s in (-1, 1):
        cb(P, rgb, (-w, 0, s * d - 0.012), (w, FH, s * d + 0.012), IRON, 0.0)
    cb(P, rgb, (-0.01, 0, -d), (0.01, FH, d), IRON, 0.0, top=False)
    for y in (FH - 0.42, FH - 0.025):
        cb(P, rgb, (0.15, y, -0.1), (FB - 0.15, y + 0.025, 0.1), IRON, 0.0, bottom=True)
        cb(P, rgb, (-0.1, y, 0.15), (0.1, y + 0.025, FB - 0.15), IRON, 0.0, bottom=True)
    cb(P, rgb, (0.15, FH - 0.4, -0.008), (FB - 0.15, FH - 0.025, 0.008), IRON, 0.0, top=False)
    cb(P, rgb, (-0.008, FH - 0.4, 0.15), (0.008, FH - 0.025, FB - 0.15), IRON, 0.0, top=False)
    for x in (2.0, 4.0):
        cb(P, rgb, (x - 0.06, FH - 0.3, 0.1), (x + 0.06, FH - 0.02, FB - 0.1), IRON, 0.0, bottom=True)
    if P.near:
        for s in (-1, 1):
            cb(P, STEEL, (0.14, FH - 0.38, s * 0.02 - 0.008), (0.3, FH - 0.08, s * 0.02 + 0.008), GALV, 0.0)
            for i in range(3):
                P.bolt((0.22, FH - 0.32 + i * 0.09, s * 0.028), (0, 0, s), 0.018, 0.015, GALV, n=5)


@piece('frameDeck', 'site', 60, 12, lite=True, L=FB)
def frame_deck(P):
    """One bay of floor on the frame: ribbed steel deck with its concrete, the slab's top at y = 0."""
    cb(P, (0.47, 0.46, 0.43), (0, -0.13, 0), (FB, 0, FB), CONC, 0.0, bottom=True)
    if not P.far:
        for i in range(6):
            x = 0.5 + i
            cb(P, STEEL, (x - 0.12, -0.19, 0), (x + 0.12, -0.13, FB), GALV, 0.0, bottom=True, top=False)


@piece('frameRail', 'site', 60, 40, L=FB)
def frame_rail(P):
    """Edge protection along +X for one bay: posts, two wires, an orange net."""
    for x in (0.1, 3.0, 5.9):
        pipe(P, STEEL, (x, 0, 0), (x, 1.15, 0), 0.022, GALV, 5)
    s = len(P.faces)
    P.plate([(0, 0.05, 0), (FB, 0.05, 0), (FB, 1.05, 0), (0, 1.05, 0)], 'Works Mesh')
    tint(P, s, ORANGE)


@piece('frameCore', 'site', 420, 40, lite=True, L=FB, H=FH)
def frame_core(P):
    """One storey of the concrete lift core, 6 x 6 m from the origin, tie holes, a door opening to -Z."""
    c = (0.50, 0.49, 0.46)
    t = 0.3
    if P.far:
        return cb(P, c, (0, 0, 0), (FB, FH, FB), CONC, 0)
    cb(P, c, (0, 0, 0), (2.4, FH, t), CONC, 0.0)
    cb(P, c, (3.6, 0, 0), (FB, FH, t), CONC, 0.0)
    cb(P, c, (2.4, 2.4, 0), (3.6, FH, t), CONC, 0.0, bottom=True)
    cb(P, c, (0, 0, FB - t), (FB, FH, FB), CONC, 0.0)
    for x in (0, FB - t):
        cb(P, c, (x, 0, t), (x + t, FH, FB - t), CONC, 0.0)
    for x in (1.2, 4.8):
        for y in (0.8, 2.6):
            for z, d in ((0, -1), (FB, 1)):
                pipe(P, (0.2, 0.19, 0.18), (x, y, z), (x, y, z + d * 0.004), 0.04, CONC, 6)
    s = len(P.faces)
    P.box((-0.003, FH - 0.06, -0.003), (FB + 0.003, FH - 0.03, FB + 0.003), CONC)
    tint(P, s, (0.33, 0.32, 0.30))


@piece('rebar', 'site', 220, 80, L=FB)
def rebar(P):
    """Starter bars out of the top of a core wall, 6 m along X, 1.3 m high."""
    n = 6 if P.far else 24
    for i in range(n):
        x = 0.1 + i * (FB - 0.2) / (n - 1)
        for z in (0.06, 0.24):
            col(P, RUST, P.tube, (x, 0, z), (x + 0.02 * ((i * 7) % 3 - 1), 1.1 + 0.05 * (i % 3), z), 0.012, IRON, 3, caps=(False, False))


@piece('pad', 'site', 60, 12, lite=True, axis='xz')
def pad(P):
    """The site's bare earth: a unit slab (0..1 in x and z) from y = -1.5 to 0.05, scaled by the engine."""
    n = 1 if P.far else 5
    s = len(P.faces)
    hh = lambda i, j: 0.05 if i in (0, n) or j in (0, n) else 0.05 + 0.05 * math.sin(i * 12.9 + j * 7.7)
    rows = [[(i / n, hh(i, j), j / n) for i in range(n + 1)] for j in range(n + 1)]
    P.grid(rows, DIRT, lambda p: (0, 0), (0, 1, 0), smooth=80)
    for i in range(s, len(P.faces)):
        P.cols[i] = [tuple(c * (0.85 + 0.4 * abs(math.sin(P.verts[k].x * 31 + P.verts[k].z * 47))) for c in (0.17, 0.125, 0.085)) for k in P.faces[i][0]]
    s = len(P.faces)
    P.box((0, -1.5, 0), (1, 0.05, 1), DIRT, caps=(False, False))
    tint(P, s, (0.13, 0.095, 0.065))


# ---------------------------------------------------------------- cabins, skips, plant
def _container(P, rgb, y, win=True, L=6.0, W=2.44, H=2.59):
    cb(P, rgb, (-L / 2, y, -W / 2), (L / 2, y + H, W / 2), TINT, 0.03, bottom=True)
    if P.far:
        return
    for s in (-1, 1):                                             # corrugated sides, corner posts
        for i in range(int(L / 0.28)):
            x = -L / 2 + 0.2 + i * 0.28
            cb(P, rgb, (x, y + 0.15, s * W / 2 - 0.012), (x + 0.13, y + H - 0.15, s * W / 2 + 0.012), TINT, 0.0, top=False)
        for x in (-L / 2, L / 2):
            cb(P, rgb, (x - 0.08, y, s * W / 2 - 0.09), (x + 0.08, y + H, s * W / 2 + 0.03), TINT, 0.01)
    if win:
        for x in (-1.5, 1.5):
            cb(P, WHITE, (x - 0.62, y + 0.95, -W / 2 - 0.05), (x + 0.62, y + 2.0, -W / 2), PAINT, 0.01, bottom=True)
            panel(P, (0.5, 0.42, 0.28), [(x - 0.55, y + 1.02, -W / 2 - 0.052), (x + 0.55, y + 1.02, -W / 2 - 0.052), (x + 0.55, y + 1.93, -W / 2 - 0.052), (x - 0.55, y + 1.93, -W / 2 - 0.052)], 'Works Window', False)
        cb(P, (0.35, 0.36, 0.38), (-0.45, y + 0.05, -W / 2 - 0.04), (0.45, y + 2.1, -W / 2), PAINT, 0.01)
        cb(P, WHITE, (-0.15, y + 2.25, -W / 2 - 0.12), (0.15, y + 2.38, -W / 2), LAMP, 0.01, bottom=True)


@piece('siteOffice', 'site', 2600, 70)
def site_office(P):
    """Two cabins stacked, a stair and landing to the upper one, facing -Z."""
    _container(P, WHITE, 0.1)
    _container(P, WHITE, 2.75)
    for x in (-2.6, 2.6):
        for z in (-0.9, 0.9):
            cb(P, (0.4, 0.4, 0.38), (x - 0.2, 0, z - 0.2), (x + 0.2, 0.1, z + 0.2), CONC, 0)
    if P.far:
        return
    cb(P, STEEL, (-1.0, 2.68, -2.3), (1.0, 2.73, -1.22), GALV, 0.0, bottom=True)
    for i in range(12):
        cb(P, STEEL, (1.0 + i * 0.25, 2.45 - i * 0.21, -2.25), (1.27 + i * 0.25, 2.48 - i * 0.21, -1.3), GALV, 0.0, bottom=True)
    for z in (-2.28, -1.27):
        bar(P, STEEL, (1.0, 2.55, z), (4.05, 0.05, z), 0.05, 0.16, GALV)
        pipe(P, YELLOW, (1.0, 3.65, z), (4.05, 1.1, z), 0.025, PAINT, 6)
        for x in (1.0, 2.5, 4.05):
            y = 2.6 - (x - 1.0) * 0.83
            pipe(P, YELLOW, (x, y, z), (x, y + 1.05, z), 0.022, PAINT, 6)
    pipe(P, YELLOW, (-1.0, 3.75, -2.28), (1.0, 3.75, -2.28), 0.025, PAINT, 6)
    for x in (-0.95, 0, 0.95):
        pipe(P, YELLOW, (x, 0, -2.28), (x, 3.75, -2.28), 0.03, PAINT, 6)


@piece('toilet', 'site', 220, 50)
def toilet(P):
    """A site toilet, 1.1 m square, 2.3 m high."""
    cb(P, WHITE, (-0.55, 0.0, -0.55), (0.55, 2.05, 0.55), TINT, 0.05)
    s = len(P.faces)
    P.loft([[(-0.56, 2.05, -0.56), (0.56, 2.05, -0.56), (0.56, 2.05, 0.56), (-0.56, 2.05, 0.56)], [(-0.4, 2.3, -0.4), (0.4, 2.3, -0.4), (0.4, 2.3, 0.4), (-0.4, 2.3, 0.4)]], PLASTIC, caps=(False, True), smooth=40)
    tint(P, s, (0.6, 0.62, 0.62))
    cb(P, WHITE, (-0.42, 0.12, -0.58), (0.42, 1.95, -0.55), TINT, 0.01)
    cb(P, DARK, (0.28, 1.0, -0.6), (0.36, 1.12, -0.57), PLASTIC, 0.0)


@piece('skip', 'site', 700, 140, lite=True)
def skip(P):
    """An open 6 m skip of rubble and offcuts, its low end to -X, 2.3 m wide in z."""
    prof = [(-2.6, 1.0), (-1.9, 0.12), (2.0, 0.12), (2.7, 1.5), (-2.6, 1.5)]
    s = len(P.faces)
    for z in (-1.15, 1.15):
        P.plate([(x, y, z) for x, y in prof], TINT)
        P.plate([(x * 0.985, y, z * 0.965) for x, y in prof], TINT)
    side = [(-2.6, 1.5), (-2.6, 1.0), (-1.9, 0.12), (2.0, 0.12), (2.7, 1.5)]
    P.grid([[(x, y, z) for x, y in side] for z in (-1.15, 1.15)], TINT, lambda p: (0, 0), (0, -1, 0), smooth=20)
    P.grid([[(x * 0.985, y + 0.03, z) for x, y in side] for z in (-1.15, 1.15)], TINT, lambda p: (0, 0), (0, 1, 0), smooth=20)
    for z in (-1.15, 1.15):
        cbox(P, (-2.65, 1.44, z - 0.05), (2.75, 1.54, z + 0.05), TINT, 0.01, True)
        if not P.far:
            for x in (-1.4, -0.2, 1.0):
                cbox(P, (x - 0.05, 0.12, z - 0.06 if z < 0 else z - 0.02), (x + 0.05, 1.45, z + 0.02 if z < 0 else z + 0.06), TINT, 0.005)
    for z in (-0.8, 0.8):
        cbox(P, (-1.9, 0, z - 0.08), (2.0, 0.12, z + 0.08), TINT, 0.0)
    tint(P, s, WHITE)
    col(P, (0.30, 0.27, 0.23), kit.blob, P, (0.1, 1.0, 0), (2.35, 0.62, 1.05), DIRT, nu=8 if P.far else 14, nv=4 if P.far else 6, seed=9, rough=0.25)
    if not P.far:
        for i in range(9):
            a = i * 2.4
            c = (1.6 * math.sin(i * 1.7), 1.45 + 0.1 * (i % 3), 0.7 * math.cos(i * 2.3))
            bx(P, TIMBER_RGB if i % 3 else (0.4, 0.17, 0.1), c, (1.3 if i % 3 else 0.35, 0.05 if i % 3 else 0.2, 0.18), TIMBER if i % 3 else CONC, rx=0.3 * math.sin(a), ry=a, rz=0.35 * math.cos(a))


@piece('generator', 'site', 1100, 160)
def generator(P):
    """A towable silenced generator, 2.6 m long."""
    cb(P, YELLOW, (-0.6, 0.45, -1.2), (0.6, 1.55, 1.2), PAINT, 0.06, bottom=True)
    for s in (-1, 1):
        wheel(P, s * 0.75, 0.32, 0.2, 0.32, 0.2)
    if not P.far:
        for i in range(9):
            cb(P, DARK, (0.595, 0.7, -0.95 + i * 0.12), (0.612, 1.35, -0.89 + i * 0.12), PLASTIC, 0.0)
        cb(P, DARK, (-0.4, 1.0, 1.19), (0.4, 1.4, 1.215), PLASTIC, 0.01)
    bar(P, DARK, (0, 0.5, -1.2), (0, 0.45, -2.1), 0.08, mat=IRON)
    pipe(P, DARK, (0, 0.0, -1.9), (0, 0.6, -1.9), 0.035, IRON, 6)
    pipe(P, STEEL, (0.3, 1.55, 0.7), (0.3, 1.8, 0.7), 0.04, GALV, 8)


@piece('lightTower', 'site', 1250, 320, lite=True)
def light_tower(P):
    """A towable light tower, four floodlights 7 m up, tilted down to -Z."""
    cb(P, YELLOW, (-0.55, 0.45, -0.9), (0.55, 1.3, 0.9), PAINT, 0.05, bottom=True)
    for s in (-1, 1):
        wheel(P, s * 0.7, 0.32, 0.1, 0.32, 0.2)
        for z in (-0.8, 0.8):
            bar(P, DARK, (s * 0.5, 0.55, z), (s * 1.2, 0.05, z), 0.05, mat=IRON)
    for r, y0, y1 in ((0.07, 1.2, 3.2), (0.055, 3.1, 5.2), (0.04, 5.1, 7.0)):
        pipe(P, STEEL, (0, y0, 0), (0, y1, 0), r, GALV, 8)
    bar(P, STEEL, (-0.8, 6.95, 0), (0.8, 6.95, 0), 0.06, mat=GALV)
    for x in (-0.62, 0.62):
        for y in (6.65, 7.1):
            bx(P, DARK, (x, y, -0.02), (0.5, 0.36, 0.16), PLASTIC, rx=-0.45)
            bx(P, WHITE, (x, y - 0.045, -0.10), (0.42, 0.28, 0.02), LAMP, rx=-0.45)


# ---------------------------------------------------------------- material
@piece('stackPipes', 'site', 900, 80)
def stack_pipes(P):
    """Concrete drain pipes, a 5-4-3 stack, 2.4 m long along Z."""
    for i, n in enumerate((4, 3, 2)):
        for j in range(n):
            x, y = (j - (n - 1) / 2) * 0.72, 0.36 + i * 0.62
            if P.far:
                pipe(P, (0.45, 0.44, 0.41), (x, y, -1.2), (x, y, 1.2), 0.35, CONC, 6)
                continue
            s = len(P.faces)
            turned(P, [(0.27, 0), (0.35, 0), (0.35, 2.4), (0.27, 2.4)], (x, y, -1.2), (0, 0, 1), CONC, 12, caps=(False, False))
            tint(P, s, (0.45, 0.44, 0.41))
            s = len(P.faces)
            P.tube((x, y, 1.2), (x, y, -1.2), 0.27, CONC, 12, caps=(False, False))
            for f in range(s, len(P.faces)):
                q = P.faces[f]
                P.faces[f] = (q[0][::-1],) + q[1:]
            tint(P, s, (0.12, 0.115, 0.11))


@piece('stackTimber', 'site', 820, 60)
def stack_timber(P):
    """Bundles of boards on bearers, 3.6 m long along Z."""
    for x in (-0.65, 0.65):
        for k in range(2):
            y = 0.1 + k * 0.62
            c = tuple(v * (0.9 + 0.25 * k) for v in TIMBER_RGB)
            cb(P, c, (x - 0.55, y, -1.8), (x + 0.55, y + 0.5, 1.8), TIMBER, 0.01, bottom=True)
            if not P.far:
                for z in (-1.1, 1.1):
                    cb(P, DARK, (x - 0.56, y - 0.005, z - 0.02), (x + 0.56, y + 0.507, z + 0.02), PLASTIC, 0.0)
                    cb(P, TIMBER_RGB, (x - 0.55, y - 0.1, z - 0.05), (x + 0.55, y, z + 0.05), TIMBER, 0.0)
                for i in range(1, 6):
                    for s in (-1, 1):
                        cb(P, (0.1, 0.065, 0.03), (x - 0.55, y + i * 0.083, s * 1.801 - 0.003), (x + 0.55, y + i * 0.083 + 0.01, s * 1.801 + 0.003), TIMBER, 0.0)


@piece('stackBlocks', 'site', 960, 40)
def stack_blocks(P):
    """Two pallets of concrete blocks, one half used."""
    for x, n in ((-0.65, 5), (0.65, 3)):
        cb(P, TIMBER_RGB, (x - 0.55, 0, -0.55), (x + 0.55, 0.14, 0.55), TIMBER, 0.0)
        if P.far:
            cb(P, (0.42, 0.41, 0.39), (x - 0.5, 0.14, -0.5), (x + 0.5, 0.14 + n * 0.2, 0.5), CONC, 0)
            continue
        for i in range(n):
            for j in range(2):
                k = 0.9 + 0.2 * ((i * 3 + j) % 4) / 4
                cb(P, (0.42 * k, 0.41 * k, 0.39 * k), (x - 0.5, 0.14 + i * 0.2, -0.5 + j * 0.505), (x + 0.5, 0.33 + i * 0.2, -0.005 + j * 0.505), CONC, 0.006)
                for q in (-0.17, 0.17):
                    cb(P, (0.2, 0.2, 0.19), (x + q - 0.004, 0.14 + i * 0.2, -0.503 + j * 0.505), (x + q + 0.004, 0.33 + i * 0.2, -0.002 + j * 0.505), CONC, 0)


@piece('stackRebar', 'site', 300, 60)
def stack_rebar(P):
    """Bundles of reinforcing bar on timbers, 6 m along Z."""
    for z in (-2, 0, 2):
        cb(P, TIMBER_RGB, (-0.9, 0, z - 0.06), (0.9, 0.12, z + 0.06), TIMBER, 0.0)
    for i in range(2 if P.far else 26):
        a = i * 2.39996
        r = 0.05 * math.sqrt(i)
        x, y = (-0.4 if i % 2 else 0.4) + r * math.cos(a), 0.3 + 0.6 * r * math.sin(a)
        col(P, RUST, P.tube, (x, y, -3 + 0.03 * (i % 5)), (x + 0.02 * math.sin(a), y, 3 - 0.04 * (i % 4)), 0.18 if P.far else 0.024, IRON, 4, caps=(True, True))


@piece('dirtPile', 'site', 360, 60, lite=True)
def dirt_pile(P):
    """A heap of spoil, 4 m across, 1.5 m high."""
    n, m = (8, 3) if P.far else (18, 7)
    rows = []
    for j in range(m + 1):
        t = j / m
        r = 2.1 * (1 - t)
        rows.append([(r * math.cos(a) * (1 + 0.14 * math.sin(3 * a + 1)) + 0.05 * math.sin(9 * a + j), 1.55 * (1 - (1 - t) ** 1.4) * (1 + 0.08 * math.sin(5 * a + 2 * j)) if j else 0.0,
                      r * math.sin(a) * (1 + 0.14 * math.sin(2 * a))) for a in (2 * math.pi * i / n for i in range(n + 1))])
    s = len(P.faces)
    P.grid(rows, DIRT, lambda p: (0, 0), (0, 1, 0), smooth=70)
    for i in range(s, len(P.faces)):
        P.cols[i] = [tuple(c * (0.75 + 0.5 * abs(math.sin(P.verts[k].x * 5 + P.verts[k].y * 9 + P.verts[k].z * 7))) for c in (0.17, 0.115, 0.075)) for k in P.faces[i][0]]


# ---------------------------------------------------------------- road works
@piece('trench', 'roadworks', 260, 60, L=6.0)
def trench(P):
    """An open trench 6 m along Z, 1.1 m wide: its dark walls drawn up from the road as a raised lip of broken asphalt
    round a black floor just over the road (the ground is not cut)."""
    n = 4 if P.far else 14
    s = len(P.faces)
    P.face([(-0.5, 0.012, -3), (0.5, 0.012, -3), (0.5, 0.012, 3), (-0.5, 0.012, 3)], DIRT, toward=(0, 1, 0))
    tint(P, s, (0.012, 0.009, 0.007))
    for sx in (-1, 1):
        rows = [[], [], []]
        for i in range(n + 1):
            z = -3 + 6 * i / n
            j = 0.05 * math.sin(i * 2.9 + sx)
            rows[0].append((sx * (0.5 + j), 0.012, z))
            rows[1].append((sx * (0.6 + j), 0.07 + 0.03 * math.sin(i * 1.7), z))
            rows[2].append((sx * (0.95 + 1.6 * j), 0.006, z))
        s = len(P.faces)
        P.grid(rows, DIRT, lambda p: (0, 0), (0, 1, 0), smooth=40)
        tint(P, s, (0.12, 0.085, 0.055))
    pipe(P, (0.05, 0.18, 0.34), (0.12, 0.09, -2.9), (0.12, 0.09, 2.9), 0.08, PLASTIC, 8)
    if not P.far:
        for i in range(6):                                          # trench sheets and struts
            z = -2.6 + i * 1.04
            pipe(P, YELLOW, (-0.55, 0.16, z), (0.55, 0.16, z), 0.035, PAINT, 6)


@piece('roadPlate', 'roadworks', 60, 30)
def road_plate(P):
    """A 2.4 x 1.8 m steel plate over a trench, its edges packed with asphalt."""
    s = len(P.faces)
    P.loft([[(-1.35, 0.0, -1.05), (1.35, 0.0, -1.05), (1.35, 0.0, 1.05), (-1.35, 0.0, 1.05)], [(-1.2, 0.028, -0.9), (1.2, 0.028, -0.9), (1.2, 0.028, 0.9), (-1.2, 0.028, 0.9)]], DIRT, caps=(False, False))
    tint(P, s, (0.025, 0.025, 0.026))
    cb(P, (0.17, 0.12, 0.09), (-1.2, 0.0, -0.9), (1.2, 0.034, 0.9), IRON, 0.004)


@piece('spoil', 'roadworks', 220, 40)
def spoil(P):
    """Broken asphalt and earth beside a trench, 3 m along Z."""
    col(P, (0.12, 0.085, 0.055), kit.blob, P, (0, 0.05, 0), (0.55, 0.45, 1.5), DIRT, nu=7 if P.far else 12, nv=4 if P.far else 5, seed=21, rough=0.25)
    if not P.far:
        for i in range(8):
            a = i * 1.9
            bx(P, (0.035, 0.035, 0.037), (0.35 * math.sin(a), 0.32 + 0.08 * math.cos(a * 2), -1.2 + i * 0.33), (0.4, 0.08, 0.3), CONC, rx=0.5 * math.sin(a * 3), ry=a, rz=0.4 * math.cos(a))


@piece('arrowBoard', 'roadworks', 1950, 320, lite=True)
def arrow_board(P):
    """A trailer arrow board, its lamps facing +Z (the traffic that comes from behind): an arrow to -X, lit in turn."""
    for s in (-1, 1):
        wheel(P, s * 0.85, 0.3, 0.0, 0.3, 0.18)
    cb(P, YELLOW, (-0.7, 0.35, -0.5), (0.7, 0.8, 0.5), PAINT, 0.03, bottom=True)
    bar(P, DARK, (0, 0.45, -0.5), (0, 0.42, -1.6), 0.08, mat=IRON)
    cb(P, (0.02, 0.035, 0.09), (-0.6, 0.86, -0.55), (0.6, 0.9, 0.35), 'Works Glazing', 0.0, bottom=True)
    for s in (-1, 1):
        bar(P, DARK, (s * 0.5, 0.7, 0), (s * 0.5, 2.0, 0), 0.07, mat=IRON)
    cb(P, DARK, (-1.2, 1.55, -0.05), (1.2, 2.85, 0.05), PLASTIC, 0.02, bottom=True)
    y0 = 2.2
    dots = [(-0.95 + i * 0.24, 0) for i in range(9)] + [(-0.95 + k * 0.2, s * k * 0.2) for k in (1, 2) for s in (-1, 1)]
    for x, y in dots:
        if P.far:
            cb(P, (1.0, 0.62, 0.06), (x - 0.06, y0 + y - 0.06, 0.05), (x + 0.06, y0 + y + 0.06, 0.06), ARROW, 0)
        else:
            pipe(P, (1.0, 0.62, 0.06), (x, y0 + y, 0.05), (x, y0 + y, 0.075), 0.062, ARROW, 8)
            pipe(P, DARK, (x, y0 + y + 0.066, 0.05), (x, y0 + y + 0.066, 0.16), 0.02, PLASTIC, 5)


def _diamond(P, lines, y=1.55, size=0.86):
    for x in (-0.28, 0.28):                                          # a folding stand
        bar(P, STEEL, (x * 0.2, 0.75, 0), (x * 2.2, 0.02, 0.45), 0.035, 0.02, GALV)
        bar(P, STEEL, (x * 0.2, 0.75, 0), (x * 2.2, 0.02, -0.45), 0.035, 0.02, GALV)
    bar(P, STEEL, (0, 0.5, 0.0), (0, y, 0.0), 0.035, 0.025, GALV)
    h = size * 0.7071
    q = [(0, y - h, 0.02), (h, y, 0.02), (0, y + h, 0.02), (-h, y, 0.02)]
    s = len(P.faces)
    P.face(q, PAINT, toward=(0, 0, 1))
    tint(P, s, DARK)
    k = 0.95
    s = len(P.faces)
    P.face([(x * k, y + (v - y) * k, 0.024) for x, v, _ in q], PAINT, toward=(0, 0, 1))
    tint(P, s, SIGN_ORANGE)
    s = len(P.faces)
    P.face([(x, v, 0.018) for x, v, _ in q], GALV, toward=(0, 0, -1))
    tint(P, s, STEEL)
    for i, t in enumerate(lines):
        letters(P, t, (0, y + 0.17 * ((len(lines) - 1) / 2 - i), 0.03), 0.115, DARK, face=1, bold=0.015)


@piece('signWork', 'roadworks', 1500, 70, lite=True)
def sign_work(P):
    """An orange diamond on a folding stand, read from +Z: ROAD WORK AHEAD."""
    _diamond(P, ('ROAD', 'WORK', 'AHEAD'))


@piece('signLane', 'roadworks', 1500, 70)
def sign_lane(P):
    """The same: RIGHT LANE CLOSED."""
    _diamond(P, ('RIGHT', 'LANE', 'CLOSED'))


@piece('signEvent', 'roadworks', 1500, 70)
def sign_event(P):
    """The same: EVENT AHEAD."""
    _diamond(P, ('EVENT', 'AHEAD'))


# ---------------------------------------------------------------- loose things (their origin at the box's centre)
@piece('lCone', 'loose', 170, 80, lite=True, half=[0.18, 0.36, 0.18], mass=3.5, e=0.35)
def l_cone(P):
    """A 0.72 m cone with two white collars."""
    cb(P, DARK, (-0.18, -0.36, -0.18), (0.18, -0.32, 0.18), RUBBER, 0.008)
    n = 14
    for r0, y0, r1, y1, c in ((0.14, -0.32, 0.105, -0.02, ORANGE), (0.105, -0.02, 0.09, 0.08, WHITE), (0.09, 0.08, 0.075, 0.16, ORANGE), (0.075, 0.16, 0.063, 0.22, WHITE), (0.063, 0.22, 0.03, 0.36, ORANGE)):
        col(P, c, P.lathe, [(r0, y0), (r1, y1)], PLASTIC, 6 if P.far else n, caps=(False, c == ORANGE and y1 > 0.3))


@piece('lDrum', 'loose', 260, 170, lite=True, half=[0.29, 0.5, 0.29], mass=9, e=0.2)
def l_drum(P):
    """A channelizer drum with a flasher on top."""
    col(P, DARK, P.lathe, [(0.3, -0.5), (0.3, -0.43), (0.25, -0.41)], RUBBER, 8 if P.far else 16, caps=(False, True))
    y = -0.42
    for h, r, c in ((0.18, 0.27, ORANGE), (0.15, 0.265, WHITE), (0.15, 0.26, ORANGE), (0.15, 0.255, WHITE), (0.22, 0.25, ORANGE)):
        col(P, c, P.lathe, [(r, y), (r - 0.005, y + h)], PLASTIC, 8 if P.far else 16, caps=(False, h > 0.2))
        y += h
    pipe(P, (0.85, 0.30, 0.02), (0, 0.46, -0.03), (0, 0.46, 0.03), 0.06, HAZARD, 8)


@piece('lBarricade', 'loose', 320, 120, lite=True, half=[0.62, 0.55, 0.3], mass=14, e=0.2)
def l_barricade(P):
    """An A-frame barricade 1.24 m wide along X: two striped rails and a flasher, read from both sides."""
    for x in (-0.55, 0.55):
        for s in (-1, 1):
            bar(P, WHITE, (x, 0.42, 0), (x, -0.55, s * 0.28), 0.05, 0.03, GALV)
    for y in (0.1, -0.22):
        for s in (-1, 1):
            z = s * (0.09 + (0.42 - y) * 0.16)
            cb(P, WHITE, (-0.6, y, z - 0.012), (0.6, y + 0.2, z + 0.012), PAINT, 0.004, bottom=True)
            if not P.far:
                for i in range(6):
                    x = -0.56 + i * 0.2
                    q = [(x, y + 0.004, z + s * 0.0135), (x + 0.1, y + 0.004, z + s * 0.0135), (x + 0.18, y + 0.196, z + s * 0.0135), (x + 0.08, y + 0.196, z + s * 0.0135)]
                    s0 = len(P.faces)
                    P.face(q, PAINT, toward=(0, 0, s))
                    tint(P, s0, ORANGE)
    pipe(P, (0.85, 0.30, 0.02), (0.45, 0.47, -0.035), (0.45, 0.47, 0.035), 0.08, HAZARD, 10)


@piece('lCrowd', 'loose', 420, 150, lite=True, half=[1.15, 0.55, 0.25], mass=16, e=0.2)
def l_crowd(P):
    """A steel crowd barrier 2.3 m along X."""
    c = [(-1.1, -0.35, 0), (-1.1, 0.45, 0), (-1.0, 0.55, 0), (1.0, 0.55, 0), (1.1, 0.45, 0), (1.1, -0.35, 0)]
    col(P, STEEL, P.sweep, c, 0.02, GALV, 4 if P.far else 6)
    bar(P, STEEL, (-1.1, -0.33, 0), (1.1, -0.33, 0), 0.03, mat=GALV)
    n = 6 if P.far else 17
    for i in range(n):
        x = -0.98 + i * 1.96 / (n - 1)
        col(P, STEEL, P.tube, (x, -0.33, 0), (x, 0.54, 0), 0.009 if not P.far else 0.02, GALV, 3 if P.far else 4, caps=(False, False))
    for x in (-0.8, 0.8):
        bar(P, STEEL, (x, -0.54, -0.25), (x, -0.54, 0.25), 0.05, 0.015, GALV)
        bar(P, STEEL, (x, -0.54, 0), (x, -0.33, 0), 0.03, mat=GALV)


@piece('lCrate', 'loose', 260, 170, half=[0.3, 0.16, 0.22], mass=5, e=0.25)
def l_crate(P):
    """A slatted crate of fruit (the engine tints the fruit)."""
    for y in (-0.14, -0.02, 0.1):
        for s in (-1, 1):
            cb(P, TIMBER_RGB, (-0.3, y, s * 0.21 - 0.008), (0.3, y + 0.08, s * 0.21 + 0.008), TIMBER, 0.0, bottom=True)
            cb(P, TIMBER_RGB, (s * 0.29 - 0.008, y, -0.21), (s * 0.29 + 0.008, y + 0.08, 0.21), TIMBER, 0.0, bottom=True)
    cb(P, TIMBER_RGB, (-0.29, -0.16, -0.21), (0.29, -0.13, 0.21), TIMBER, 0.0, bottom=True)
    if P.far:
        return cb(P, WHITE, (-0.27, 0, -0.19), (0.27, 0.13, 0.19), CLOTH, 0)
    for i in range(12):
        x, z = -0.22 + (i % 4) * 0.147, -0.13 + (i // 4) * 0.13
        col(P, WHITE, kit.blob, P, (x, 0.1, z), (0.075, 0.07, 0.07), TINT, nu=6, nv=3, seed=i, rough=0.05)


@piece('lBin', 'loose', 200, 80, half=[0.26, 0.45, 0.26], mass=7, e=0.2)
def l_bin(P):
    """A litter drum with a black bag."""
    col(P, WHITE, P.lathe, [(0.23, -0.45), (0.26, 0.32)], TINT, 8 if P.far else 14, caps=(True, False))
    col(P, DARK, P.lathe, [(0.275, 0.2), (0.285, 0.36), (0.2, 0.45), (0.0001, 0.36)], PLASTIC, 8 if P.far else 14, caps=(False, False))
