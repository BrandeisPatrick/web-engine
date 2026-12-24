"""Construction machines, each split at the joints that move. Sizes are those of common machines of their class
(a 21 t excavator, a 13 t wheel loader, a 26 t tipper and mixer, a 50 m hammerhead tower crane, a 40 t mobile crane),
no maker's shape, name or paint scheme."""
import math

from base import *  # noqa: F401,F403


# ---------------------------------------------------------------- excavator (joints: src/world/StreetLifeScenes.js EXC)
def _track(P, x, z0, z1, r, w):
    """One crawler: the belt as a stadium, its shoes as ribs, rollers inside."""
    n = 5 if P.far else 9
    prof = []
    for c, a0 in ((z1, -math.pi / 2), (z0, math.pi / 2)):
        for i in range(n):
            a = a0 + math.pi * i / (n - 1)
            prof.append((c + r * math.cos(a), r + 0.03 + r * math.sin(a)))
    col(P, DARK, cext, P, prof, x - w / 2, x + w / 2, IRON, 'x', r=0.02)
    if P.far:
        return
    L = z1 - z0
    for i in range(int(L / 0.2)):
        z = z0 + 0.1 + i * 0.2
        for y in (0.0, 2 * r + 0.045):
            cb(P, DARK, (x - w / 2 - 0.015, y, z - 0.05), (x + w / 2 + 0.015, y + 0.03, z + 0.05), IRON, 0.005, bottom=not y)
    s = 1 if x > 0 else -1
    for i in range(7):
        z = z0 + L * (i + 0.5) / 7
        pipe(P, CAT, (x + s * (w / 2 - 0.02), r * 0.72, z), (x + s * (w / 2 + 0.03), r * 0.72, z), 0.12, PAINT, 8)
    for z in (z0, z1):
        pipe(P, CAT, (x + s * (w / 2 - 0.02), r + 0.03, z), (x + s * (w / 2 + 0.04), r + 0.03, z), r * 0.72, PAINT, 12)


@piece('excBase', 'machines', 3600, 420, lite=True)
def exc_base(P):
    """The undercarriage: tracks and the slewing ring at y = 1.02."""
    for s in (-1, 1):
        _track(P, s * 1.2, -1.6, 1.6, 0.42, 0.6)
        cb(P, CAT, (s * 0.78 - 0.14, 0.42, -1.1), (s * 0.78 + 0.14, 0.78, 1.1), PAINT, 0.04)
    cb(P, CAT, (-0.75, 0.48, -0.75), (0.75, 0.86, 0.75), PAINT, 0.08, bottom=True)
    pipe(P, DARK, (0, 0.86, 0), (0, 1.02, 0), 0.62, IRON, 16)


@piece('excHouse', 'machines', 3200, 420, lite=True)
def exc_house(P):
    """Turns about its y axis on the ring: cab, engine bay, counterweight. The boom's foot pin is at (0.05, 0.62, -0.55)."""
    cb(P, CAT, (-1.3, 0.0, -1.35), (1.3, 0.24, 2.0), PAINT, 0.03, bottom=True)
    cb(P, CAT, (-1.3, 0.24, -0.1), (1.3, 1.22, 2.0), PAINT, 0.07)
    prof = [(math.cos(a) * 1.32, 2.0 + math.sin(a) * 0.62) for a in [math.pi * i / 8 for i in range(9)]]
    s = len(P.faces)
    P.prism_y(prof, 0.02, 1.16, PAINT, chamfer=0.06, smooth=60)
    tint(P, s, DARK)
    # the cab on the left
    x0, x1, z0, z1 = -1.3, -0.32, -1.5, 0.2
    prof = [(z0 + 0.12, 0.24), (z0, 0.7), (z0 + 0.1, 1.9), (z0 + 0.35, 2.06), (z1, 2.06), (z1, 0.24)]
    col(P, MACH, cext, P, prof, x0, x1, PAINT, 'x', r=0.05)
    panel(P, DARK, [(x0 + 0.08, 0.5, z0 + 0.045), (x1 - 0.08, 0.5, z0 + 0.045), (x1 - 0.08, 1.86, z0 + 0.075), (x0 + 0.08, 1.86, z0 + 0.075)], 'Works Glazing', False)
    for x, sx in ((x0 - 0.008, -1), (x1 + 0.008, 1)):
        q = [(x, 0.72, z0 + 0.14), (x, 0.72, z1 - 0.12), (x, 1.88, z1 - 0.12), (x, 1.88, z0 + 0.26)]
        panel(P, DARK, q if sx > 0 else q[::-1], 'Works Glazing', False)
    panel(P, DARK, [(x1 - 0.1, 0.9, z1 + 0.008), (x0 + 0.1, 0.9, z1 + 0.008), (x0 + 0.1, 1.85, z1 + 0.008), (x1 - 0.1, 1.85, z1 + 0.008)][::-1], 'Works Glazing', False)
    beacon(P, -0.8, 2.06, -0.2)
    if not P.far:
        for i in range(8):
            cb(P, DARK, (1.29, 0.42 + i * 0.09, 0.4), (1.315, 0.47 + i * 0.09, 1.7), PLASTIC, 0.004)
        pipe(P, DARK, (0.85, 1.22, 1.3), (0.85, 1.72, 1.3), 0.06, IRON, 8)
        cb(P, DARK, (-0.15, 1.22, 0.3), (0.55, 1.34, 1.6), PLASTIC, 0.03)
        for x in (-1.24, 1.24):                                     # handrails
            for z in (0.3, 1.0, 1.8):
                bar(P, DARK, (x, 1.2, z), (x, 1.62, z), 0.035, mat=IRON)
            bar(P, DARK, (x, 1.62, 0.3), (x, 1.62, 1.8), 0.035, mat=IRON)
        for x in (-1.15, -0.45):                                    # work lights on the cab roof
            cb(P, WHITE, (x - 0.09, 2.06, -1.32), (x + 0.09, 2.18, -1.22), LAMP, 0.01)
    for s in (-1, 1):                                               # the boom foot's cheeks
        cb(P, CAT, (0.05 + s * 0.3 - 0.04, 0.2, -0.95), (0.05 + s * 0.3 + 0.04, 0.85, -0.2), PAINT, 0.02)


def _arm(P, prof, w, rgb=CAT):
    col(P, rgb, cext, P, prof, -w / 2, w / 2, PAINT, 'x', r=0.025)


def _ram(P, a, b, r=0.07, k=0.55):
    a, b = Vector(a), Vector(b)
    m = a + (b - a) * k
    pipe(P, DARK, a, m, r, PAINT, 8)
    pipe(P, STEEL, m, b, r * 0.6, GALV, 8)


@piece('excBoom', 'machines', 700, 120, lite=True)
def exc_boom(P):
    """From its foot pin (the origin) 5.6 m forward and up in its own frame, bent; the stick's pin at (0, 0.35, -5.6)."""
    _arm(P, [(0.12, -0.12), (-0.2, 0.32), (-2.3, 1.42), (-2.9, 1.40), (-5.7, 0.50), (-5.72, 0.22), (-2.8, 0.72), (-2.3, 0.70), (-0.3, -0.18)], 0.46)
    for s in (-1, 1):
        _ram(P, (s * 0.32, -0.35, -0.75), (s * 0.32, 0.92, -2.4))
    _ram(P, (0, 1.55, -2.2), (0, 0.95, -5.2), 0.08, 0.6)
    if P.near:
        for s in (-1, 1):
            col(P, DARK, P.sweep, [(s * 0.12, 0.42, -0.3), (s * 0.12, 1.5, -2.3), (s * 0.12, 1.46, -2.95), (s * 0.12, 0.6, -5.4)], 0.02, RUBBER, 5)
        cb(P, WHITE, (0.23, 1.0, -2.75), (0.33, 1.14, -2.6), LAMP, 0.01)


@piece('excStick', 'machines', 420, 80, lite=True)
def exc_stick(P):
    """From its pin on the boom (the origin) 2.9 m down -Y; the bucket's pin at (0, -2.7, 0)."""
    _arm(P, [(-0.16, 0.55), (0.18, 0.62), (0.30, 0.0), (0.16, -2.75), (-0.12, -2.8), (-0.22, -0.1)], 0.34)
    _ram(P, (0, 0.05, -0.36), (0, -2.2, -0.42), 0.065, 0.6)
    bar(P, DARK, (0, -2.2, -0.42), (0, -2.45, 0.0), 0.12, 0.08)
    for y in (0.0, -2.7):
        pipe(P, STEEL, (-0.22, y, 0), (0.22, y, 0), 0.07, GALV, 8)


@piece('excBucket', 'machines', 420, 160, lite=True)
def exc_bucket(P):
    """Hangs from its pin (the origin), its mouth facing +Z, five teeth."""
    w = 0.6
    arc = [(-0.18, 0.02), (-0.42, -0.35), (-0.40, -0.78), (-0.12, -1.10), (0.28, -1.18), (0.62, -1.02)]
    s = len(P.faces)
    rows = [[(x, y, z) for z, y in arc] for x in (-w, w)]
    P.grid(rows, IRON, lambda p: (0, 0), (0, 0, -1), smooth=50)
    P.grid([[(x, y * 0.95 + 0.0, z * 0.93 + 0.02) for z, y in arc] for x in (-w, w)], IRON, lambda p: (0, 0), (0, 0, 1), smooth=50)
    for x in (-w, w):
        P.plate([(x, y, z) for z, y in arc + [(0.25, -0.05)]], IRON)
    tint(P, s, (0.11, 0.09, 0.07))
    for s in (-1, 1):
        cb(P, DARK, (s * 0.2 - 0.03, -0.3, -0.25), (s * 0.2 + 0.03, 0.1, 0.12), IRON, 0.01, bottom=True)
    for i in range(5):
        x = -w + 0.08 + i * (2 * w - 0.16) / 4
        bar(P, STEEL, (x, -1.05, 0.55), (x, -0.98, 0.82), 0.08, 0.05, GALV)
    col(P, (0.13, 0.085, 0.05), kit.blob, P, (0, -0.62, 0.12), (0.52, 0.3, 0.36), DIRT, nu=6 if P.far else 10, nv=4 if P.far else 6, seed=3, rough=0.2)


# ---------------------------------------------------------------- wheel loader
@piece('loader', 'machines', 4600, 520)
def loader(P):
    """A 13 t wheel loader, articulated straight; its lift arms' pin at (0, 1.75, -1.55)."""
    for z in (-1.55, 1.55):
        pipe(P, DARK, (-0.8, 0.75, z), (0.8, 0.75, z), 0.12, IRON, 8)
        for s in (-1, 1):
            wheel(P, s * 1.24, 0.75, z, 0.75, 0.55, CAT, 0.5, 10)
    cb(P, CAT, (-0.45, 0.6, -2.0), (0.45, 1.3, -0.2), PAINT, 0.05, bottom=True)
    cb(P, CAT, (-0.6, 0.65, 0.2), (0.6, 1.2, 3.0), PAINT, 0.05, bottom=True)
    prof = [(0.9, 1.2), (0.9, 2.05), (2.6, 1.9), (3.05, 1.7), (3.1, 0.8), (2.9, 0.75)]
    col(P, CAT, cext, P, prof, -0.72, 0.72, PAINT, 'x', r=0.06)
    cb(P, DARK, (-0.62, 0.7, 2.95), (0.62, 1.55, 3.2), IRON, 0.06, bottom=True)
    for s in (-1, 1):
        cb(P, CAT, (s * 0.18 - 0.05 + s * 0.2, 1.2, -1.75), (s * 0.18 + 0.05 + s * 0.2, 1.95, -1.3), PAINT, 0.02)
        k = [(z, 1.62) for z in (0.75, 2.35)]
        cb(P, CAT, (s * 1.24 - 0.3, 1.6, 0.75), (s * 1.24 + 0.3, 1.68, 2.35), PAINT, 0.02, bottom=True)
        cb(P, CAT, (s * 1.24 - 0.3, 1.6, -2.3), (s * 1.24 + 0.3, 1.68, -0.8), PAINT, 0.02, bottom=True)
    prof = [(-0.65, 1.3), (-0.8, 1.75), (-0.62, 3.05), (0.75, 3.12), (0.85, 1.3)]
    col(P, MACH, cext, P, prof, -0.72, 0.72, PAINT, 'x', r=0.05)
    zf = lambda y: -0.815 + 0.18 * (y - 1.75) / 1.3
    panel(P, DARK, [(-0.62, 1.8, zf(1.8)), (0.62, 1.8, zf(1.8)), (0.6, 2.95, zf(2.95)), (-0.6, 2.95, zf(2.95))], 'Works Glazing', False)
    for s in (-1, 1):
        q = [(s * 0.728, 1.65, -0.62), (s * 0.728, 1.65, 0.72), (s * 0.728, 2.92, 0.62), (s * 0.728, 2.92, -0.46)]
        panel(P, DARK, q if s > 0 else q[::-1], 'Works Glazing', False)
        cb(P, WHITE, (s * 0.55 - 0.1, 3.08, -0.62), (s * 0.55 + 0.1, 3.2, -0.5), LAMP, 0.01)
        cb(P, (0.5, 0.01, 0.01), (s * 0.55 - 0.08, 1.3, 3.1), (s * 0.55 + 0.08, 1.42, 3.16), 'Works Tail', 0.01)
    beacon(P, 0, 3.12, 0.4)
    pipe(P, DARK, (0.4, 2.0, 1.6), (0.4, 2.75, 1.6), 0.06, IRON, 8)


@piece('loaderArm', 'machines', 900, 160)
def loader_arm(P):
    """The lift arms and bucket from their pin (the origin): the bucket's lip 3.1 m ahead, 1.6 m down when level."""
    for s in (-1, 1):
        _arm_pts = [(0.12, 0.1), (-1.0, -0.12), (-2.0, -0.95), (-2.05, -1.2), (-1.85, -1.22), (-0.95, -0.42), (0.1, -0.14)]
        col(P, CAT, cext, P, _arm_pts, s * 0.45 - 0.05, s * 0.45 + 0.05, PAINT, 'x', r=0.012)
    _ram(P, (0, 0.15, -0.3), (0, -0.45, -1.9), 0.07)
    w = 1.35
    arc = [(-2.3, -0.42), (-2.0, -0.62), (-1.92, -1.05), (-2.1, -1.42), (-3.1, -1.58)]
    s = len(P.faces)
    P.grid([[(x, y, z) for z, y in arc] for x in (-w, w)], PAINT, lambda p: (0, 0), (0, -1, 1), smooth=50)
    P.grid([[(x, y + 0.03, z - 0.03) for z, y in arc] for x in (-w, w)], PAINT, lambda p: (0, 0), (0, 1, -1), smooth=50)
    for x in (-w, w):
        P.plate([(x, y, z) for z, y in arc], PAINT)
    tint(P, s, CAT)
    cb(P, STEEL, (-w, -1.61, -3.2), (w, -1.57, -2.95), GALV, 0.008, bottom=True)
    col(P, (0.14, 0.095, 0.06), kit.blob, P, (0, -1.15, -2.45), (1.2, 0.36, 0.5), DIRT, nu=7 if P.far else 12, nv=4 if P.far else 6, seed=5, rough=0.18)


# ---------------------------------------------------------------- lorries
@piece('tipper', 'lorries', 5200, 580)
def tipper(P):
    """A three-axle tipper (the cab at -Z, 7.9 m long). Its body, `tipperBed`, hinges at (0, 1.2, 3.35)."""
    chassis(P, -2.6, 3.7, (-2.75, 1.35, 2.7))
    truck_cab(P, WHITE, -4.05, mat=TINT)
    cb(P, DARK, (-1.0, 1.0, -2.25), (1.0, 1.6, -1.9), IRON, 0.03)
    pipe(P, DARK, (0, 0.95, -1.6), (0, 1.25, -1.6), 0.14, IRON, 10)
    cb(P, STEEL, (0.62, 0.45, -1.4), (1.12, 0.95, -0.2), GALV, 0.08, bottom=True)
    tail_lamps(P, 3.66, 0.72)
    beacon(P, 0.6, 2.75, -3.2)


@piece('tipperBed', 'lorries', 900, 140)
def tipper_bed(P):
    """The tipping body from its hinge (the origin), 5.3 m forward to the headboard and its canopy, a load of spoil."""
    w, z0, z1 = 1.24, -5.35, 0.35
    cb(P, DARK, (-w, 0.0, z0), (w, 0.12, z1), IRON, 0.01, bottom=True)
    for s in (-1, 1):
        prof = [(z0, 0.12), (z1, 0.12), (z1, 1.25), (z0, 1.45)]
        s0 = len(P.faces)
        cext(P, prof, s * w - 0.04, s * w + 0.04, TINT, 'x', r=0.012)
        tint(P, s0, WHITE)
        if not P.far:
            for i in range(7):
                z = z0 + 0.4 + i * 0.82
                col(P, WHITE, cbox, P, (s * (w + 0.06) - 0.04, 0.1, z - 0.06), (s * (w + 0.06) + 0.04, 1.36, z + 0.06), TINT, 0.01, True)
    for z, h in ((z0, 1.7), (z1, 1.2)):
        s0 = len(P.faces)
        cbox(P, (-w, 0.1, z - 0.04), (w, h, z + 0.04), TINT, 0.012)
        tint(P, s0, WHITE)
    cb(P, DARK, (-w, 1.66, z0 - 0.75), (w, 1.74, z0 + 0.05), IRON, 0.02, bottom=True)
    rnd = [0.0, 0.18, 0.06, 0.22, 0.1, 0.0]
    n = 5
    rows = [[(-w + 0.05 + (2 * w - 0.1) * j / n, 1.05 + 0.42 * math.sin(math.pi * j / n) * math.sin(math.pi * (0.1 + 0.8 * i / n)) + 0.12 * rnd[(i * 2 + j) % 6], z0 + 0.1 + (z1 - z0 - 0.2) * i / n) for j in range(n + 1)] for i in range(n + 1)]
    s0 = len(P.faces)
    P.grid(rows, DIRT, lambda p: (0, 0), (0, 1, 0), smooth=70)
    tint(P, s0, (0.15, 0.10, 0.065))


@piece('mixer', 'lorries', 5000, 680)
def mixer(P):
    """A concrete mixer lorry; its drum (`mixerDrum`) turns on the axis from (0, 2.05, -1.15) up to (0, 2.65, 3.05)."""
    chassis(P, -2.6, 3.8, (-2.75, 1.4, 2.75))
    truck_cab(P, WHITE, -4.05, mat=TINT)
    for s in (-1, 1):
        bar(P, DARK, (s * 0.45, 1.0, -1.3), (s * 0.3, 2.0, -1.2), 0.14, 0.12, IRON)
        bar(P, DARK, (s * 0.7, 1.0, 2.9), (s * 0.62, 2.15, 2.7), 0.14, 0.12, IRON)
    cb(P, STEEL, (-0.45, 1.05, -2.1), (0.45, 1.9, -1.5), GALV, 0.1, bottom=True)
    # the hopper and the chute at the back
    s0 = len(P.faces)
    P.loft([[(-0.3, 2.7, 3.3), (0.3, 2.7, 3.3), (0.3, 2.7, 3.7), (-0.3, 2.7, 3.7)], [(-0.55, 3.3, 3.1), (0.55, 3.3, 3.1), (0.55, 3.3, 4.0), (-0.55, 3.3, 4.0)]], GALV, caps=(True, False))
    P.loft([[(-0.52, 3.29, 3.13), (0.52, 3.29, 3.13), (0.52, 3.29, 3.97), (-0.52, 3.29, 3.97)][::-1], [(-0.28, 2.74, 3.32), (0.28, 2.74, 3.32), (0.28, 2.74, 3.68), (-0.28, 2.74, 3.68)][::-1]], GALV, caps=(False, False))
    for i in range(len(P.faces) - 4, len(P.faces)):
        f, m, uv, sm = P.faces[i]
        P.faces[i] = (f[::-1], m, uv, sm)
    tint(P, s0, STEEL)
    bar(P, STEEL, (0, 2.45, 3.6), (0, 1.25, 4.6), 0.42, 0.12, GALV)
    for s in (-1, 1):
        bar(P, STEEL, (s * 0.22, 2.5, 3.6), (s * 0.22, 1.32, 4.6), 0.03, 0.18, GALV)
    bar(P, DARK, (0.9, 0.8, 3.6), (0.9, 3.2, 3.6), 0.05, mat=IRON)
    bar(P, DARK, (0.6, 0.8, 3.6), (0.6, 3.2, 3.6), 0.05, mat=IRON)
    if not P.far:
        for i in range(8):
            bar(P, DARK, (0.6, 1.0 + i * 0.28, 3.6), (0.9, 1.0 + i * 0.28, 3.6), 0.03, mat=IRON)
    tail_lamps(P, 3.76, 0.72)
    beacon(P, -0.6, 2.75, -3.2)


@piece('mixerDrum', 'lorries', 900, 160)
def mixer_drum(P):
    """The drum along +Z from its front bearing (the origin), 4.3 m long; the engine turns it about Z."""
    prof = [(0.25, 0.0), (0.95, 0.35), (1.16, 0.9), (1.16, 2.0), (0.62, 3.85), (0.5, 4.25)]
    n = 10 if P.far else 20
    s = len(P.faces)
    turned(P, prof, (0, 0, 0), (0, 0, 1), TINT, n, caps=(True, True))
    tint(P, s, WHITE)
    if P.far:
        return
    for k in range(2):                                          # two spiral stripes: seen turning
        pts = []
        for i in range(25):
            t = i / 24
            z = 0.35 + 3.4 * t
            r = 0.95 + 0.21 * min(1, (z - 0.35) / 0.55) if z < 0.9 else 1.16 if z < 2.0 else 1.16 - 0.54 * (z - 2.0) / 1.85
            pts.append((z, r + 0.012, 2 * math.pi * t + math.pi * k))
        s = len(P.faces)
        P.grid([[(r * math.cos(a + d), r * math.sin(a + d), z) for z, r, a in pts] for d in (0, 0.22)], PAINT, lambda p: (0, 0), (0, 0, 0.0001), smooth=70)
        for i in range(s, len(P.faces)):                        # each quad outward
            f, m, uv, sm = P.faces[i]
            q = [P.verts[j] for j in f]
            nrm = (q[1] - q[0]).cross(q[2] - q[1])
            if nrm.x * q[0].x + nrm.y * q[0].y < 0:
                P.faces[i] = (f[::-1], m, uv, sm)
        tint(P, s, BLUEW)


@piece('flatbed', 'lorries', 3600, 580)
def flatbed(P):
    """A two-axle flat lorry with a stack of pipes and a load of boards."""
    chassis(P, -2.4, 3.9, (-2.55, 2.4))
    truck_cab(P, WHITE, -3.85, mat=TINT)
    cb(P, TIMBER_RGB, (-1.2, 1.02, -1.95), (1.2, 1.16, 4.0), TIMBER, 0.01, bottom=True)
    cb(P, DARK, (-1.2, 1.1, -2.0), (1.2, 2.1, -1.93), IRON, 0.01)
    for s in (-1, 1):
        cb(P, DARK, (s * 1.2 - 0.02, 0.98, -1.95), (s * 1.2 + 0.02, 1.2, 4.0), IRON, 0.005)
    for i in range(3):
        for j in range(4 - i):
            x = -0.95 + 0.28 * (j + i / 2)
            pipe(P, (0.35, 0.36, 0.37), (x, 1.3 + i * 0.24, -1.7), (x, 1.3 + i * 0.24, 3.6), 0.13, CONC, 8)
    for i in range(3):
        cb(P, TIMBER_RGB, (0.25, 1.18 + i * 0.26, -1.6), (1.1, 1.4 + i * 0.26, 2.4), TIMBER, 0.01, bottom=True)
    tail_lamps(P, 3.98, 0.8)


TIMBER_RGB = (0.36, 0.24, 0.12)


# ---------------------------------------------------------------- tower crane
CR = 1.6        # mast width
MAST = 3.0      # one mast section


@piece('craneFoot', 'cranes', 260, 60, lite=True)
def crane_foot(P):
    """The concrete foot the mast stands on (its top at y = 0.6)."""
    cb(P, (0.5, 0.49, 0.46), (-2.2, 0, -2.2), (2.2, 0.6, 2.2), CONC, 0.05)
    for sx in (-1, 1):
        for sz in (-1, 1):
            cb(P, DARK, (sx * CR / 2 - 0.2, 0.6, sz * CR / 2 - 0.2), (sx * CR / 2 + 0.2, 0.68, sz * CR / 2 + 0.2), IRON, 0.01)


@piece('craneMast', 'cranes', 620, 60, lite=True, L=MAST)
def crane_mast(P):
    """One 3 m section of the mast, 0 to 3 m up; stacked."""
    h = CR / 2
    lattice(P, YELLOW, (0, 0, 0), (0, MAST, 0), CR, CR, 2, 0.075, 0.035)
    if P.near:
        for s in (-0.18, 0.18):
            bar(P, STEEL, (s, 0, h - 0.25), (s, MAST, h - 0.25), 0.04, 0.02, GALV)
        for i in range(10):
            bar(P, STEEL, (-0.18, 0.15 + i * 0.3, h - 0.25), (0.18, 0.15 + i * 0.3, h - 0.25), 0.025, mat=GALV)
    if not P.far:
        for sx in (-1, 1):
            for sz in (-1, 1):
                cb(P, DARK, (sx * h - 0.11, 0, sz * h - 0.11), (sx * h + 0.11, 0.12, sz * h + 0.11), IRON, 0.01, bottom=True)


@piece('craneTop', 'cranes', 9000, 1100, lite=True, jib=45.0)
def crane_top(P):
    """What slews on the mast (the origin at the ring): cab, tower head, the jib 45 m to -Z, the counter-jib 14 m to +Z
    with its blocks, the pendant bars. The trolley runs under the jib at y = 1.75."""
    pipe(P, DARK, (0, 0, 0), (0, 0.5, 0), 1.0, IRON, 16)
    cb(P, YELLOW, (-0.95, 0.5, -0.95), (0.95, 1.0, 0.95), PAINT, 0.05, bottom=True)
    lattice(P, YELLOW, (0, 1.0, 0), (0, 8.6, 0), 1.5, 1.5, 4, 0.08, 0.04, taper=0.25)
    lattice(P, YELLOW, (0, 2.5, -0.8), (0, 2.5, -45), 1.3, 1.35, 22, 0.065, 0.03, taper=0.75, tri=True)
    for s in (-1, 1):
        cb(P, YELLOW, (s * 0.65 - 0.08, 1.6, 0.8), (s * 0.65 + 0.08, 1.9, 14), PAINT, 0.02, bottom=True)
        if not P.far:
            for i in range(8):
                bar(P, YELLOW, (s * 0.75, 1.9, 1 + i * 1.8), (s * 0.75, 2.95, 1 + i * 1.8), 0.04)
            bar(P, YELLOW, (s * 0.75, 2.95, 1), (s * 0.75, 2.95, 13.6), 0.04)
            bar(P, YELLOW, (s * 0.75, 2.4, 1), (s * 0.75, 2.4, 13.6), 0.03)
    cb(P, STEEL, (-0.6, 1.78, 0.8), (0.6, 1.84, 14), GALV, 0.005, bottom=True)
    for i in range(3):
        cb(P, (0.44, 0.43, 0.41), (-0.62, 0.35, 11.2 + i * 0.95), (0.62, 2.6, 12.05 + i * 0.95), CONC, 0.03, bottom=True)
    cb(P, DARK, (-0.55, 1.84, 7.5), (0.55, 2.7, 9.6), IRON, 0.05)
    pipe(P, STEEL, (-0.45, 2.35, 7.0), (0.45, 2.35, 7.0), 0.35, GALV, 12)
    for z in (-15.0, -33.0):
        bar(P, STEEL, (0, 8.5, 0), (0, 3.2, z), 0.06, mat=GALV)
    for s in (-1, 1):
        bar(P, STEEL, (0, 8.5, 0), (s * 0.6, 1.95, 13.0), 0.05, mat=GALV)
    # the cab, hung beside the jib
    cb(P, WHITE, (0.85, 0.1, -1.6), (2.0, 2.0, 0.1), PAINT, 0.08, bottom=True)
    panel(P, DARK, [(0.95, 0.4, -1.612), (1.9, 0.4, -1.612), (1.9, 1.85, -1.612), (0.95, 1.85, -1.612)], 'Works Glazing', False)
    panel(P, DARK, [(2.012, 0.7, -1.5), (2.012, 0.7, -0.2), (2.012, 1.85, -0.2), (2.012, 1.85, -1.5)], 'Works Glazing', False)
    for p in ((0, 8.72, 0), (0, 3.15, -44.8)):
        col(P, (0.8, 0.02, 0.02), P.tube, p, (p[0], p[1] + 0.25, p[2]), 0.12, 'Works Aviation', 6)


@piece('craneTrolley', 'cranes', 260, 50, lite=True)
def crane_trolley(P):
    """The trolley under the jib (the origin at the jib's bottom chord), its two sheaves."""
    cb(P, DARK, (-0.75, -0.25, -0.6), (0.75, -0.08, 0.6), IRON, 0.02, bottom=True)
    for z in (-0.3, 0.3):
        pipe(P, STEEL, (-0.08, -0.3, z), (0.08, -0.3, z), 0.2, GALV, 10)


@piece('craneHook', 'cranes', 360, 90, lite=True)
def crane_hook(P):
    """The hook block, hanging from its sheave (the origin); a load hangs from (0, -1.0, 0)."""
    for s in (-1, 1):
        cb(P, YELLOW, (s * 0.12 - 0.02, -0.5, -0.3), (s * 0.12 + 0.02, 0.25, 0.3), PAINT, 0.01, bottom=True)
    pipe(P, DARK, (-0.1, -0.1, 0), (0.1, -0.1, 0), 0.24, IRON, 10)
    col(P, DARK, P.sweep, [(0, -0.45, 0), (0, -0.7, 0), (0, -0.85, -0.12), (0, -1.0, 0), (0, -0.88, 0.14)], 0.045, IRON, 5 if P.far else 8)


@piece('loadBeams', 'cranes', 360, 160, lite=True)
def load_beams(P):
    """A sling and three steel beams, hung from (0, 0, 0)."""
    for sx in (-1, 1):
        for s in (-1, 1):
            bar(P, STEEL, (0, 0, 0), (sx * 0.35, -1.9, s * 1.6), 0.025, mat=GALV)
    for i in range(3):
        x, y = -0.32 + 0.32 * i, -2.2
        for dy in (0.0, 0.28):
            cb(P, RUST, (x - 0.13, y + dy, -3.2), (x + 0.13, y + dy + 0.02, 3.2), IRON, 0.0, bottom=True)
        cb(P, RUST, (x - 0.01, y, -3.2), (x + 0.01, y + 0.3, 3.2), IRON, 0.0)


@piece('rope', 'cranes', 24, 12, lite=True, axis='y')
def rope(P):
    """A pair of ropes, 0 to 1 up: scaled along Y."""
    for x in (-0.12, 0.12):
        col(P, DARK, P.tube, (x, 0, 0), (x, 1, 0), 0.022, IRON, 3, caps=(False, False))


# ---------------------------------------------------------------- mobile crane
@piece('mobileCrane', 'cranes', 6400, 840)
def mobile_crane(P):
    """A four-axle 40 t mobile crane on its outriggers; its house `mobHouse` slews at (0, 1.5, 1.3)."""
    r = 0.62
    for z in (-3.6, -2.0, 1.7, 3.2):
        for s in (-1, 1):
            wheel(P, s * 1.12, r, z, r, 0.4, YELLOW, 0.5, 10)
    cb(P, YELLOW, (-1.3, 0.95, -4.3), (1.3, 1.45, 4.6), PAINT, 0.05, bottom=True)
    truck_cab(P, YELLOW, -5.9, 2.5, 0.95, 2.45, 1.7)
    cb(P, DARK, (-1.3, 0.55, -1.2), (1.3, 0.95, 0.9), IRON, 0.03, bottom=True)
    for z in (-1.0, 4.35):
        cb(P, DARK, (-2.9, 0.75, z - 0.16), (2.9, 1.02, z + 0.16), IRON, 0.02, bottom=True)
        for s in (-1, 1):
            pipe(P, STEEL, (s * 2.8, 0.1, z), (s * 2.8, 0.9, z), 0.09, GALV, 8)
            cb(P, TIMBER_RGB, (s * 2.8 - 0.4, 0.0, z - 0.4), (s * 2.8 + 0.4, 0.1, z + 0.4), TIMBER, 0.01)
            cb(P, ORANGE, (s * 2.9 - 0.02, 0.72, z - 0.18), (s * 2.9 + 0.02, 1.05, z + 0.18), PAINT, 0.004)
    pipe(P, DARK, (0, 1.42, 1.3), (0, 1.56, 1.3), 0.75, IRON, 16)
    tail_lamps(P, 4.6, 1.05, 2.5)
    beacon(P, 0.8, 2.45, -4.8)
    beacon(P, -0.8, 2.45, -4.8)


@piece('mobHouse', 'cranes', 1500, 200)
def mob_house(P):
    """The slewing house: operator's cab, winch, counterweight. The boom's foot pin at (0, 0.95, 1.4)."""
    cb(P, YELLOW, (-1.0, 0, -1.2), (1.0, 0.35, 2.2), PAINT, 0.04, bottom=True)
    for s in (-1, 1):
        cb(P, YELLOW, (s * 0.5 - 0.06, 0.3, 0.6), (s * 0.5 + 0.06, 1.25, 1.8), PAINT, 0.04)
    cb(P, DARK, (-1.3, 0.05, 2.2), (1.3, 1.15, 3.1), IRON, 0.08, bottom=True)
    cb(P, YELLOW, (-1.35, 0.3, -1.1), (-0.55, 1.85, 0.4), PAINT, 0.07)
    panel(P, DARK, [(-1.27, 0.6, -1.112), (-0.63, 0.6, -1.112), (-0.63, 1.75, -1.112), (-1.27, 1.75, -1.112)], 'Works Glazing', False)
    panel(P, DARK, [(-1.362, 0.7, -1.0), (-1.362, 1.75, -1.0), (-1.362, 1.75, 0.25), (-1.362, 0.7, 0.25)], 'Works Glazing', False)
    pipe(P, STEEL, (-0.4, 0.8, 1.95), (0.4, 0.8, 1.95), 0.3, GALV, 12)


@piece('mobBoom', 'cranes', 700, 140, reach=24.0)
def mob_boom(P):
    """The telescopic boom out to -Z from its pin (the origin), 24 m, in four sections; the hook rope leaves (0, 0.1, -24.2)."""
    for i, (a, b) in enumerate(((1.0, -9.5), (-9.4, -14.6), (-14.5, -19.6), (-19.5, -24.0))):
        w = 0.62 - 0.1 * i
        prof = [(-w / 2, -w * 0.62), (w / 2, -w * 0.62), (w / 2, w * 0.5), (w * 0.3, w * 0.66), (-w * 0.3, w * 0.66), (-w / 2, w * 0.5)]
        col(P, YELLOW if i < 1 else (0.62, 0.62, 0.6), cext, P, prof, b, a, PAINT, 'z', r=0.02)
        if not P.far:
            cb(P, DARK, (-w / 2 - 0.03, -w * 0.66, b - 0.02), (w / 2 + 0.03, w * 0.7, b + 0.18), IRON, 0.02, bottom=True)
    for s in (-1, 1):
        pipe(P, STEEL, (s * 0.12 - 0.04, 0.05, -24.2), (s * 0.12 + 0.04, 0.05, -24.2), 0.22, GALV, 10)
    _ram(P, (0, -0.8, -1.4), (0, -0.4, -5.2), 0.14, 0.6)
