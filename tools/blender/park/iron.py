"""The park kit's ironwork: the lamp post, the bench, the litter bin. Figures are from memory of nineteenth-century park
furniture in general (no one maker's design)."""
import math

from mathutils import Matrix, Vector

import kit
from shapes import (BRASS, BULB, GLASS, IRON, PLAIN, STEEL, TAU, bar, board, dome_head, lathe, lens, lerp, loft, mul, piece,
                    rrect, smooth1)

PAINT = (0.150, 0.195, 0.170)                 # an old dark green, times Park Iron's factor
DARK = (0.035, 0.035, 0.035)
BOLT = (0.42, 0.38, 0.34)
OILED = (0.235, 0.138, 0.075)                  # hardwood, oiled once, some summers ago
SILVER = (0.27, 0.23, 0.185)


def ngon(n, apothem, y, bevel, k=2, phase=-math.pi / 2):
    """A regular polygon at height y with its corners rounded over `bevel` (k + 1 points a corner), one flat facing
    -Z."""
    half = apothem * math.tan(math.pi / n)
    b = min(bevel, half * 0.45)
    pts = []
    for i in range(n):
        a0, a1 = phase + TAU * i / n, phase + TAU * (i + 1) / n
        end = lambda a, t: Vector((apothem * math.cos(a) - t * math.sin(a), apothem * math.sin(a) + t * math.cos(a)))
        p, q = end(a0, half - b), end(a1, -(half - b))
        c = end(a0, half)
        for j in range(k + 1):
            t = j / k
            pts.append(p * (1 - t) ** 2 + c * 2 * t * (1 - t) + q * t * t)
    return [(p.x, y, p.y) for p in pts]


def panel(P, c, u, v, w, h, t, mat, bevel=0.004, corner=0.004, back=0.002, smooth=60):
    """A raised rectangular plate about c in the plane of u and v, its face t proud along u x v, edges bevelled."""
    c, u, v = Vector(c), Vector(u).normalized(), Vector(v).normalized()
    n = u.cross(v)
    ring = lambda w, h, d, r: [c + u * a + v * b + n * d for a, b in kit.crect(-w / 2, -h / 2, w / 2, h / 2, max(r, 1e-4))]
    return loft(P, [ring(w, h, -back, corner), ring(w, h, t - bevel, corner), ring(w - 2 * bevel, h - 2 * bevel, t, corner * 0.6)],
                mat, (False, True), smooth)


def spiral(c, r0, r1, a0, a1, n):
    """Points (z, y) of a scroll about c: radius r0 at a0 degrees to r1 at a1."""
    out = []
    for i in range(n + 1):
        t = i / n
        a, r = math.radians(a0 + (a1 - a0) * t), r0 * (r1 / r0) ** t
        out.append((c[0] + r * math.cos(a), c[1] + r * math.sin(a)))
    return out


# ---------------------------------------------------------------- the lamp post
@piece('lantern', 9000, 1800, lamp=[0.0, 3.2, 0.0], reach=0.25)
def lantern(P):
    q = P.q
    s0 = len(P.faces)
    # the plinth and the panelled pedestal, eight-sided
    base = [(0.188, 0.0), (0.188, 0.040), (0.182, 0.051), (0.166, 0.058), (0.166, 0.092), (0.161, 0.100),
            (0.148, 0.104), (0.139, 0.112), (0.133, 0.126), (0.130, 0.145), (0.1257, 0.27), (0.1213, 0.395), (0.1165, 0.53), (0.112, 0.655), (0.114, 0.668),
            (0.124, 0.680), (0.137, 0.690), (0.140, 0.698), (0.140, 0.712), (0.136, 0.720), (0.118, 0.726), (0.098, 0.734)]
    if not P.near:
        base = [base[i] for i in (0, 1, 3, 4, 6, 9, 13, 16, 18, 21)]
    loft(P, [ngon(8, r, y, 0.012, 1) for r, y in base], IRON, (False, True), 40)
    slope = (0.130 - 0.112) / (0.655 - 0.145)
    for i in range(8):
        if not P.near and i:
            break
        a = -math.pi / 2 + TAU * i / 8
        n, u = Vector((math.cos(a), slope, math.sin(a))).normalized(), Vector((math.sin(a), 0, -math.cos(a)))
        v = n.cross(u)
        at = lambda y, out=0.0: Vector((0, y, 0)) + Vector((math.cos(a), 0, math.sin(a))) * (0.130 - (y - 0.145) * slope) + n * out
        if i == 0:                                                 # the access door: a leaf in a dark gap, hinges, a lock
            s1 = len(P.faces)
            panel(P, at(0.395, 0.0005), u, v, 0.092, 0.400, 0.001, IRON, 0.0004, 0.006)
            P.tint(s1, DARK)
            s1 = len(P.faces)
            panel(P, at(0.395), u, v, 0.084, 0.392, 0.0065, IRON, 0.003, 0.005)
            panel(P, at(0.395, 0.006), u, v, 0.060, 0.330, 0.0035, IRON, 0.0032, 0.012)
            P.tint(s1, mul(PAINT, 1.12))
            if P.near:
                s1 = len(P.faces)
                for y in (0.255, 0.535):
                    p = at(y, 0.004) + u * 0.0445
                    P.tube(p - v * 0.016, p + v * 0.016, 0.0052, IRON, n=8)
                dome_head(P, at(0.40, 0.0095) - u * 0.022, n, 0.0085, IRON, 8)
                P.tint(s1, mul(PAINT, 1.3))
        else:
            s1 = len(P.faces)
            panel(P, at(0.395), u, v, 0.066, 0.392, 0.0055, IRON, 0.005, 0.014)
            panel(P, at(0.395, 0.005), u, v, 0.040, 0.352, 0.0030, IRON, 0.0025, 0.010)
            P.tint(s1, mul(PAINT, 1.05))
    # turned mouldings, the gadrooned vase
    n = q(24, 12)
    foot = [(0.098, 0.733), (0.103, 0.746), (0.102, 0.761), (0.094, 0.769), (0.080, 0.772), (0.067, 0.800),
            (0.071, 0.822), (0.069, 0.831), (0.060, 0.835)]
    lathe(P, foot if P.near else foot[::3] + foot[-1:], IRON, n, caps=(False, False), smooth=55)
    vase = [(0.060, 0.834, 0.0), (0.067, 0.846, -0.02), (0.0775, 0.866, -0.09), (0.0845, 0.890, -0.13), (0.0880, 0.916, -0.13), (0.0872, 0.942, -0.13),
            (0.0815, 0.968, -0.11), (0.069, 1.000, -0.06), (0.057, 1.026, 0.0)]
    if P.near:
        lathe(P, vase, IRON, 0, caps=(False, False), flutes=12, fk=4, smooth=70)
    else:
        lathe(P, [v[:2] for v in vase[::2]], IRON, n, caps=(False, False))
    neck = [(0.058, 1.024), (0.069, 1.032), (0.070, 1.045), (0.061, 1.054), (0.0545, 1.066), (0.058, 1.079), (0.0515, 1.092)]
    lathe(P, neck if P.near else neck[::3], IRON, n, caps=(False, False), smooth=55)
    # the fluted shaft: twelve flutes that run out in round ends
    y0, y1, r0, r1 = 1.090, 2.492, 0.0515, 0.0370
    rs = lambda y: r0 + (r1 - r0) * ((y - y0) / (y1 - y0)) ** 0.9
    ys = [(y0, 0), (1.113, 0.02), (1.130, 0.115), (1.155, 0.15), (1.75, 0.15), (2.42, 0.15), (2.445, 0.115), (2.462, 0.02), (y1, 0)]
    if P.near:
        lathe(P, [(rs(y), y, d) for y, d in ys], IRON, 0, caps=(False, False), flutes=12, fk=4, phase=0.05, smooth=70)
    else:
        lathe(P, [(rs(y), y, d) for y, d in ((y0, 0.15), (y1, 0.15))], IRON, 0, caps=(False, False), flutes=10, fk=2)
    # the collar, the ladder bar's boss, the bell under the lantern
    collar = [(0.037, 2.490), (0.049, 2.497), (0.0505, 2.511), (0.041, 2.523), (0.039, 2.534), (0.0435, 2.543), (0.0375, 2.553),
              (0.0355, 2.600), (0.044, 2.607), (0.0465, 2.618), (0.0465, 2.642), (0.044, 2.653), (0.0355, 2.660), (0.0330, 2.725),
              (0.0360, 2.785), (0.0440, 2.832), (0.0560, 2.864), (0.0665, 2.882), (0.0600, 2.898), (0.0440, 2.902),
              (0.0400, 2.975)]
    lathe(P, collar if P.near else [collar[i] for i in (0, 2, 4, 7, 9, 10, 12, 14, 17, 19, 20)], IRON, q(20, 10),
          caps=(False, False), smooth=55)
    arm = [(0.0165, 0.040), (0.0175, 0.052), (0.0115, 0.064), (0.0100, 0.262), (0.0135, 0.267), (0.0130, 0.274), (0.0095, 0.278),
           (0.0150, 0.288), (0.0172, 0.299), (0.0145, 0.311), (0.0070, 0.319)]
    for sx in (-1, 1):
        kit.turned(P, arm if P.near else [(0.012, 0.04), (0.012, 0.28), (0.017, 0.30), (0.010, 0.318)], (0, 2.630, 0), (sx, 0, 0),
                   IRON, q(10, 6))
    # four scrolled arms that carry the lantern
    for k in range(4):
        a = math.pi / 4 + k * math.pi / 2
        curve = kit.spline([(0.030, 2.735), (0.060, 2.748), (0.088, 2.785), (0.092, 2.835), (0.098, 2.890), (0.128, 2.945),
                            (0.141, 2.990)], q(3, 1))
        pts = [(r * math.cos(a), y, r * math.sin(a)) for r, y in curve]
        across = (-math.sin(a), 0, math.cos(a))
        bar(P, pts, lens(0.015, 0.009) if P.near else [(-.007, -.0045), (.007, -.0045), (.007, .0045), (-.007, .0045)], IRON, across)
        if P.near:                                                  # a scroll inside each
            sc = spiral((0.066, 2.838), 0.026, 0.008, -110, 300, 14)
            bar(P, [(r * math.cos(a), y, r * math.sin(a)) for r, y in sc],
                [(-.0045, -.003), (.0045, -.003), (.0045, .003), (-.0045, .003)], IRON, across)
    # the lantern: a square lantern, wider at the top; tray, corner bars, glazing bars
    sq = lambda h, y, r: [(x, y, z) for x, z in kit.crect(-h, -h, h, h, r)]
    yb, yt, hb, ht = 3.012, 3.338, 0.099, 0.160
    lerp1 = lambda y: hb + (ht - hb) * (y - yb) / (yt - yb)
    tray = [(0.050, 2.972), (0.094, 2.980), (0.108, 2.986), (0.112, 2.992), (0.112, 3.001), (0.107, 3.006), (0.107, 3.012), (0.103, 3.016)]
    loft(P, [sq(h, y, 0.006) for h, y in (tray if P.near else tray[1::3])], IRON, (True, True), 45)
    eave = [(ht - 0.008, yt - 0.010), (ht + 0.006, yt - 0.010), (ht + 0.008, yt - 0.004), (ht + 0.012, yt), (ht + 0.021, yt + 0.004),
            (ht + 0.024, yt + 0.010), (ht + 0.021, yt + 0.016), (ht + 0.010, yt + 0.019), (ht - 0.026, yt + 0.030),
            (ht - 0.060, yt + 0.049), (ht - 0.084, yt + 0.071), (ht - 0.098, yt + 0.094), (ht - 0.102, yt + 0.100)]
    if not P.near:
        eave = [eave[i] for i in (0, 1, 4, 6, 8, 10, 12)]
    loft(P, [sq(h, y, 0.007) for h, y in eave], IRON, (False, True), 40)
    for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        kit.beam(P, (sx * hb, yb, sz * hb), (sx * ht, yt - 0.006, sz * ht), 0.0125, 0.0125, IRON, up=(sx, 0, sz) if P.near else (1, 0, 0),
                 r=0.003, caps=(False, False))
        if P.near:                                                   # the hips and a ball over each corner
            hip = [(ht + 0.016, yt + 0.019), (ht - 0.026, yt + 0.033), (ht - 0.060, yt + 0.052), (ht - 0.084, yt + 0.074), (ht - 0.098, yt + 0.096)]
            bar(P, [(sx * (h - 0.002), y, sz * (h - 0.002)) for h, y in hip], lens(0.010, 0.007), IRON, (sx, 0, -sz))
            kit.turned(P, [(0.008, 0.0), (0.0055, 0.006), (0.0106, 0.014), (0.0102, 0.024), (0.0030, 0.034), (0.0012, 0.046)],
                       (sx * (ht + 0.012), yt + 0.016, sz * (ht + 0.012)), (0, 1, 0), IRON, 8)
    for k in range(4):                                               # each side: its panes behind the thin bars
        R = Matrix.Rotation(k * math.pi / 2, 3, 'Y')
        at = lambda x, y, out: R @ Vector((x, y, -(lerp1(y) + out)))
        bars = [((0, yb), (0, yt - 0.008))] + [((-lerp1(y) + 0.004, y), (lerp1(y) - 0.004, y)) for y in ((3.256,) if P.near else ())]
        for (xa, ya), (xb, y2) in bars:
            kit.beam(P, at(xa, ya, 0.001), at(xb, y2, 0.001), 0.0062, 0.0085, IRON, up=R @ Vector((0, 0.18, -1)), r=0.0016, caps=(False, False))
        s1, nx, ny = len(P.faces), q(4, 1), q(3, 1)
        rows = [[at((2 * i / nx - 1) * (lerp1(y) - 0.002), y, -0.0015) for i in range(nx + 1)]
                for y in (yb + (yt - 0.008 - yb) * j / ny for j in range(ny + 1))]
        P.grid(rows, GLASS, lambda p: (0.0, 0.0), toward=R @ Vector((0, 0.18, -1)))
        if P.near:
            P.grid([[p + R @ Vector((0, 0, 0.002)) for p in r] for r in rows], GLASS, lambda p: (0.0, 0.0), toward=R @ Vector((0, -0.18, 1)))
        clean = smooth1(P.rng, 4, 0.16, 2.5)

        def dirt(p, R=R, clean=clean):                               # smoke and rain: clearer in the middle of a pane
            x, y = (R.inverted() @ p).x, p.y
            e = min(lerp1(y) - abs(x), abs(x), y - yb, yt - 0.008 - y, abs(y - 3.256)) if P.near else 0.03
            return min(1.0, max(0.12, 0.34 - e * 5.0 + clean(x * 3 + y) * 0.7))
        for i in range(s1, len(P.faces)):
            P.alpha[i] = [dirt(P.verts[j]) for j in P.faces[i][0]]
            P.cols[i] = [lerp((1, 1, 1), (0.62, 0.56, 0.44), a) for a in P.alpha[i]]
    if P.near:                                                       # the door's knob and its hinges, on the front
        kit.turned(P, [(0.004, 0), (0.004, 0.006), (0.0075, 0.010), (0.007, 0.015), (0.003, 0.018)], (lerp1(3.165) - 0.003, 3.165, -(lerp1(3.165) + 0.006)),
                   (0, 0, -1), BRASS, 8)
    # the ventilator: a slotted ring under a cowl, then the finial
    yv = yt + 0.100
    s1 = len(P.faces)
    lathe(P, [(0.043, yv - 0.004), (0.043, yv + 0.040)], IRON, q(12, 6), caps=(False, False))
    P.tint(s1, DARK)
    if P.near:
        lathe(P, [(0.062, yv - 0.002), (0.062, yv + 0.004), (0.058, yv + 0.007), (0.044, yv + 0.007)], IRON, 18, caps=(False, False), smooth=35)
        for i in range(12):
            a = TAU * (i + 0.5) / 12
            p = Vector((0.0525 * math.cos(a), 0, 0.0525 * math.sin(a)))
            kit.beam(P, p + Vector((0, yv + 0.006, 0)), p + Vector((0, yv + 0.034, 0)), 0.0095, 0.006, IRON, up=(math.cos(a), 0, math.sin(a)),
                     r=0.0014, caps=(False, False))
    cowl = [(0.044, yv + 0.031), (0.078, yv + 0.026), (0.081, yv + 0.031), (0.066, yv + 0.042), (0.050, yv + 0.052), (0.032, yv + 0.060),
            (0.0145, yv + 0.064), (0.0115, yv + 0.069), (0.0165, yv + 0.075), (0.0095, yv + 0.081), (0.0090, yv + 0.086), (0.0170, yv + 0.094),
            (0.0200, yv + 0.104), (0.0165, yv + 0.115), (0.0065, yv + 0.124), (0.0042, yv + 0.135), (0.0014, yv + 0.150)]
    lathe(P, cowl if P.near else [cowl[i] for i in (0, 2, 4, 6, 8, 10, 12, 14, 16)], IRON, q(20, 8), caps=(False, True), smooth=50)
    # inside: an enamelled reflector under the roof, the burner, the lamp
    s1 = len(P.faces)
    refl = [sq(ht - 0.010, yt - 0.006, 0.006), sq(0.075, yt + 0.030, 0.006), sq(0.030, yt + 0.040, 0.004)]
    s2 = len(P.faces)
    loft(P, refl, PLAIN, (False, True), 40)
    for i in range(s2, len(P.faces)):                                # seen from below only
        f, m, uv, sm = P.faces[i]
        P.faces[i] = (f[::-1], m, uv, sm)
    P.tint(s1, (0.36, 0.33, 0.27))
    gas = [(0.046, 3.014), (0.046, 3.019), (0.0105, 3.029), (0.0095, 3.075), (0.0140, 3.084), (0.0095, 3.094), (0.0110, 3.112), (0.0225, 3.130),
           (0.0240, 3.148), (0.0215, 3.152)]
    lathe(P, gas if P.near else [gas[i] for i in (0, 2, 6, 8, 9)], BRASS, q(12, 6), caps=(False, True), smooth=50)
    k = q(9, 4)
    globe = [(max(0.004, 0.0355 * math.sin(math.pi * t) ** 0.8), 3.2 - 0.052 * math.cos(math.pi * t)) for t in ((i + 0.35) / (k - 0.3) for i in range(k))]
    s1 = len(P.faces)
    lathe(P, globe, BULB, q(14, 8), caps=(True, True), smooth=80)
    P.tint(s1, lambda p: (1.0, 1.0, 1.0) if p.y > 3.16 else (0.80, 0.74, 0.66))          # smoked at the neck
    for i in range(s0, len(P.faces)):
        if P.faces[i][1] == IRON:
            P.cols.setdefault(i, [PAINT] * len(P.faces[i][0]))
        elif P.faces[i][1] == BRASS:
            P.cols.setdefault(i, [(0.62, 0.58, 0.5)] * len(P.faces[i][0]))


# ---------------------------------------------------------------- the bench
RAIL = [(-0.268, 0.386), (-0.252, 0.404), (-0.215, 0.413), (-0.12, 0.405), (0.0, 0.391), (0.095, 0.384), (0.150, 0.392), (0.183, 0.428),
        (0.203, 0.500), (0.236, 0.610), (0.272, 0.720), (0.309, 0.830), (0.330, 0.876)]
FRAME_X, SEAT_T, SLAT_W = 0.79, 0.027, 0.060


def along(curve, s):
    """The point and the unit tangent at arc length s of a polyline."""
    for a, b in zip(curve, curve[1:]):
        d = math.hypot(b[0] - a[0], b[1] - a[1])
        if s <= d or b is curve[-1]:
            t = s / d
            return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t), ((b[0] - a[0]) / d, (b[1] - a[1]) / d)
        s -= d


@piece('bench', 9000, 1800, seat=0.45, reach=0.3)
def bench(P):
    q, rng = P.q, P.rng
    rail = [tuple(p[:2]) for p in kit.spline([(z, y, 0) for z, y in RAIL], 8)]
    length = sum(math.dist(a, b) for a, b in zip(rail, rail[1:]))
    H = 0.012                                                         # half the casting's thickness in its plane
    # the slats: six for the seat, five for the back, none quite straight
    for k, s in enumerate([0.040 + 0.0715 * i for i in range(6)] + [0.556 + 0.0745 * i for i in range(5)]):
        (z, y), (tz, ty) = along(rail, s)
        nz, ny = -ty, tz                                              # towards the sitter
        s1, dx, tilt = len(P.faces), rng.uniform(-0.004, 0.004), rng.uniform(-0.03, 0.03)
        out = H + SEAT_T / 2 + rng.uniform(0, 0.0012)
        cz, cy = z + nz * out, y + ny * out
        tz2, ty2 = tz + nz * tilt, ty + ny * tilt

        def place(p, cz=cz, cy=cy, tz2=tz2, ty2=ty2, nz=nz, ny=ny, dx=dx):
            x, a, b = p
            return (x - 0.9 + dx, cy + ty2 * a + ny * b, cz + tz2 * a + nz * b)
        worn = 0.85 if k in (1, 2, 3, 8, 9) else 0.55                  # where people sit it stays bare and pale

        def paint(x, a, b, c, worn=worn, f=smooth1(rng, 4, 1, 3), g=smooth1(rng, 5, 1, 9)):
            t = min(1, max(0, 0.52 + 0.5 * f(x / 1.8) + 0.25 * g(x / 1.8)))
            c = lerp(c, tuple(v / 0.6 * 0.95 for v in SILVER), t * worn)
            stain = max(0.0, 1 - abs(abs(x - 0.9) - FRAME_X) / 0.028)      # iron stains round the bolts
            grime = 1 - 0.16 * max(0.0, g(x / 1.8 + 0.37) + 0.3)
            return mul(c, (grime * (1 - 0.35 * stain), grime * (1 - 0.42 * stain), grime * (1 - 0.45 * stain)))
        board(P, place, 1.8, SLAT_W * rng.uniform(0.97, 1.02), SEAT_T, r=0.0065, rings=q(10, 2), arc=1, mids=(q(1, 0), 0), bow=0.0025,
              colour=OILED, e=q(0.004, 0), colfn=paint, dirty_ends=0.35)
        if k == 10 and P.near:                                         # the plaque on the top slat: plain brass
            c = Vector((0, cy + ny * SEAT_T / 2, cz + nz * SEAT_T / 2))
            u, v = Vector((-1, 0, 0)), Vector((0, ty, tz))
            s2 = len(P.faces)
            panel(P, c, u, v, 0.105, 0.036, 0.0026, BRASS, 0.0009, 0.003)
            P.tint(s2, (0.70, 0.66, 0.58))
            s2 = len(P.faces)
            for x in (-0.045, 0.045):
                dome_head(P, c + u * x + Vector((0, ny, nz)) * 0.0026, (0, ny, nz), 0.0026, BRASS, 6)
            P.tint(s2, (0.45, 0.42, 0.38))
        if P.near:
            s2 = len(P.faces)
            for sx in (-1, 1):
                p = Vector((sx * FRAME_X + dx, cy + ny * (SEAT_T / 2 - 0.0002), cz + nz * (SEAT_T / 2 - 0.0002)))
                dome_head(P, p, (0, ny, nz), 0.0088, STEEL, 8, 0.55, small=True)
            P.tint(s2, mul(BOLT, rng.uniform(0.85, 1.2)))
    # the two cast ends
    s0 = len(P.faces)
    for sx in (-1, 1):
        X = sx * FRAME_X
        yz = lambda pts: [(X, y, z) for z, y in pts]
        curve = lambda pts, k: [tuple(p[:2]) for p in kit.spline([(z, y, 0) for z, y in pts], k)]
        sec = lambda w, t, r=0.004: rrect(w, t, r, 1) if P.near else lens(w * 1.05, t)
        axis = (1, 0, 0)
        # seat rail and back in one, its head rolled back
        head = spiral((0.352, 0.866), 0.024, 0.009, 156, -170, q(10, 2))
        bar(P, yz(curve(RAIL, q(2, 1))[:-1] + head), sec(0.038, 2 * H, 0.005), IRON, axis,
            scale=lambda t: (1 - 0.25 * max(0, t - 0.75) / 0.25, 1 - 0.35 * max(0, t - 0.8) / 0.2))
        # the legs: a cabriole in front, a raked one behind
        front = [(-0.232, 0.408), (-0.252, 0.352), (-0.244, 0.275), (-0.218, 0.190), (-0.206, 0.120), (-0.224, 0.070), (-0.266, 0.046), (-0.302, 0.046)]
        rear = [(0.140, 0.390), (0.172, 0.330), (0.190, 0.250), (0.198, 0.170), (0.218, 0.105), (0.256, 0.058), (0.298, 0.044), (0.326, 0.046)]
        swell = lambda t: (1.0 + 0.25 * max(0, t - 0.7) / 0.3, 1.25 - 0.35 * t)
        for leg in (front, rear):
            bar(P, yz(curve(leg, q(2, 1))), sec(0.036, 0.024, 0.005), IRON, axis, scale=swell)
        # arm rest: from the back forward, rolled into a scroll over its support
        arm = [(0.244, 0.640), (0.200, 0.664), (0.120, 0.672), (0.0, 0.670), (-0.085, 0.666), (-0.150, 0.660)]
        scroll = spiral((-0.2115, 0.6095), 0.046, 0.0105, 66, 500 if P.near else 330, q(18, 4))
        bar(P, yz(curve(arm, q(2, 1)) + scroll), sec(0.046, 0.015, 0.0045), IRON, axis, scale=lambda t: (1 - 0.3 * max(0, t - 0.55) / 0.45, 1 - 0.3 * max(0, t - 0.6) / 0.4))
        stay = [(-0.208, 0.596), (-0.222, 0.570), (-0.211, 0.530), (-0.196, 0.490), (-0.202, 0.448), (-0.221, 0.410)]
        bar(P, yz(curve(stay if P.near else stay[::2] + stay[-1:], q(3, 1))), sec(0.030, 0.017), IRON, axis)
        if P.near:                                                     # a boss in the eye of the scroll, both sides
            for d in (-1, 1):
                dome_head(P, (X + d * 0.0145, 0.6095, -0.2115), (d, 0, 0), 0.0135, IRON, 8)
        # under the seat: an arch between the legs with a ring and two scrolls
        arch = [(-0.224, 0.215), (-0.170, 0.262), (-0.090, 0.296), (0.0, 0.306), (0.090, 0.292), (0.150, 0.255), (0.192, 0.215)]
        bar(P, yz(curve(arch, q(2, 1))), sec(0.024, 0.014, 0.003), IRON, axis)
        if P.near:
            kit.hoop(P, (X, 0.349, 0.0), 0.034, 0.0065, IRON, n=12, m=5, axis='x')
            for sc in (spiral((-0.128, 0.342), 0.040, 0.010, -65, 330, 12), spiral((0.105, 0.334), 0.036, 0.010, 245, -150, 12)):
                bar(P, yz(sc), lens(0.021, 0.011), IRON, axis)
            brace = spiral((0.092, 0.624), 0.012, 0.036, -250, 66, 9)                 # a scrolled brace in the arm's corner
            bar(P, yz(brace + curve([(0.121, 0.640), (0.140, 0.606), (0.166, 0.566), (0.208, 0.545)], 2)), lens(0.021, 0.011), IRON, axis)
        # feet: a flange, a bolt, a small concrete pad
        for z in (-0.296, 0.318):
            s1, fz = len(P.faces), z + math.copysign(0.004, z)
            loft(P, [[(X + a, y, fz + b) for a, b in rrect(0.074 + g, 0.070 + g, 0.014, 1)] for g, y in ((0, 0.028), (0, 0.038), (-0.008, 0.043))],
                 IRON, (False, True), 40)
            P.tint(s1, mul(PAINT, 0.95))
            if P.near:
                s1 = len(P.faces)
                for bx in (-0.026, 0.026):
                    P.bolt((X + bx, 0.0425, fz + math.copysign(0.012, z)), (0, 1, 0), 0.0075, 0.007, STEEL)
                P.tint(s1, mul(BOLT, (0.95, 0.75, 0.6)))
            s1 = len(P.faces)
            j = [rng.uniform(-0.005, 0.005) for _ in range(40)]
            pad = [(0.186, 0.156, 0.0), (0.184, 0.154, 0.013), (0.178, 0.148, 0.023), (0.160, 0.130, 0.0295)]
            loft(P, [[(X + a + j[i], y + j[i + 20] * 0.2 * (y > 0), z + b + j[-1 - i]) for i, (a, b) in enumerate(rrect(w_, d_, 0.022, 1))]
                     for w_, d_, y in (pad if P.near else pad[::2])], 'Stone', (False, True), 45)
            P.tint(s1, (0.36, 0.34, 0.30))
    for i in range(s0, len(P.faces)):
        P.cols.setdefault(i, [PAINT] * len(P.faces[i][0]))


# ---------------------------------------------------------------- the litter bin
@piece('litterBin', 6000, 1200, reach=0.3)
def litter_bin(P):
    q, rng = P.q, P.rng
    s0 = len(P.faces)
    R, n = 0.222, q(16, 12)                                           # the slats' circle
    # the foot: a flange with four bolts, a post, the pan under the basket
    foot = [(0.120, 0.0), (0.120, 0.008), (0.116, 0.011), (0.060, 0.013), (0.050, 0.022), (0.0445, 0.034), (0.0445, 0.150), (0.0520, 0.158), (0.150, 0.166)]
    lathe(P, foot if P.near else [foot[i] for i in (0, 1, 4, 6, 8)], IRON, q(24, 10), caps=(False, False), smooth=40)
    if P.near:
        for k in range(4):
            a = math.pi / 4 + k * math.pi / 2
            P.bolt((0.092 * math.cos(a), 0.0105, 0.092 * math.sin(a)), (0, 1, 0), 0.010, 0.009, STEEL)
    pan = [(0.130, 0.164), (0.205, 0.166), (0.209, 0.170), (0.209, 0.186)]
    lathe(P, pan, IRON, q(32, 12), caps=(True, False), smooth=40)
    s1 = len(P.faces)                                                 # the liner behind the slats, dark
    lathe(P, [(0.203, 0.186), (0.203, 0.765)], STEEL, q(32, 12), caps=(False, False))
    P.tint(s1, (0.20, 0.20, 0.20))
    # the slats
    for k in range(n):
        a = -math.pi / 2 + TAU * (k + 0.5) / n
        r = R + rng.uniform(-0.0015, 0.0015)
        y0, L = 0.178 + rng.uniform(-0.004, 0.004), 0.574
        lean = rng.uniform(-0.006, 0.006)

        def place(p, a=a, r=r, y0=y0, lean=lean):
            x, z, y = p
            t = z + lean * (x / L - 0.5)
            return ((r + y) * math.cos(a) - t * math.sin(a), y0 + x, (r + y) * math.sin(a) + t * math.cos(a))

        def paint(x, a_, b, c, f=smooth1(rng, 4, 1, 2)):
            t = min(1, max(0, 0.35 + 0.5 * f(x / L) + 0.35 * (x / L - 0.5)))
            return mul(lerp(c, tuple(v / 0.6 * 0.95 for v in SILVER), t * 0.55), 1 - 0.25 * max(0, 1 - x / 0.08))
        board(P, place, L, TAU * R / n - 0.012, 0.022, r=0.005, rings=q(6, 2), arc=1, mids=(0, 0), bow=0.0015, colour=OILED, e=q(0.004, 0),
              colfn=paint, dirty_ends=0.3)
        if P.near:
            s1 = len(P.faces)
            for y in (0.235, 0.690):
                rr = R + 0.0155
                dome_head(P, (rr * math.cos(a), y, rr * math.sin(a)), (math.cos(a), 0, math.sin(a)), 0.0068, STEEL, 8, small=True)
            P.tint(s1, mul(BOLT, rng.uniform(0.85, 1.25)))
    # two flat bands round the slats, the rim, the lid on its drum with the opening in front
    for y in (0.235, 0.690):
        ri, ro = R + 0.0095, R + 0.0155
        k = q(1, 1 / math.cos(math.pi / n))                          # mid: a flat over each slat, the corners between them
        lathe(P, [(ri * k, y - 0.018), (ro * k, y - 0.018), (ro * k, y + 0.018), (ri * k, y + 0.018)], IRON, q(40, n), caps=(False, False),
              smooth=40, phase=-math.pi / 2)
    rim = [(0.200, 0.756), (0.243, 0.756), (0.2455, 0.760), (0.2445, 0.769), (0.226, 0.771)]
    lathe(P, rim, IRON, q(40, 14), caps=(False, False), smooth=40)
    drum(P)
    for i in range(s0, len(P.faces)):
        if P.faces[i][1] == IRON:
            P.cols.setdefault(i, [PAINT] * len(P.faces[i][0]))
        elif P.faces[i][1] == STEEL:
            P.cols.setdefault(i, [BOLT] * len(P.faces[i][0]))


def drum(P):
    """The lid: a low drum with an oblong opening in its front (its edge rolled) and a dome with a shallow brim."""
    q = P.q
    r, y0, y1, n, half = 0.219, 0.768, 0.876, q(48, 14), math.radians(44)
    a0 = -math.pi / 2
    y_lo, y_hi, k = 0.788, 0.862, q(14, 4)
    # the wall in columns: a ring of angles with the opening's own columns in it
    open_ = [a0 - half * math.cos(math.pi * i / k) * (1 - 0.10 * math.sin(math.pi * i / k)) for i in range(k + 1)]
    m = n - k
    rest = [a0 + half + (TAU - 2 * half) * i / m for i in range(1, m)]
    angles = open_ + rest
    # the opening's ends are half round: the cut's height at an angle
    def cut(a):
        e = (half - abs(a - a0)) * r
        h = (y_hi - y_lo) / 2
        return h * math.sqrt(max(0.0, 1 - max(0.0, 1 - e / h) ** 2))
    ymid = (y_lo + y_hi) / 2
    at = lambda rr, a, y: (rr * math.cos(a), y, rr * math.sin(a))
    uv = lambda p: (0.0, 0.0)
    for rr, sign, tint in ((r, 1, None), (r - 0.004, -1, DARK)):                # outside, and the inside seen through the opening
        s1 = len(P.faces)
        total = len(angles)
        for i in range(total):
            a, b = angles[i], angles[(i + 1) % total] + (TAU if i + 1 == total else 0)
            mid = (a + b) / 2
            out = (sign * math.cos(mid), 0, sign * math.sin(mid))
            if i < k:
                ha, hb = cut(a), cut(b)
                P.face([at(rr, a, y0), at(rr, b, y0), at(rr, b, ymid - hb), at(rr, a, ymid - ha)], IRON, uv, toward=out, smooth=60)
                P.face([at(rr, a, ymid + ha), at(rr, b, ymid + hb), at(rr, b, y1), at(rr, a, y1)], IRON, uv, toward=out, smooth=60)
            else:
                P.face([at(rr, a, y0), at(rr, b, y0), at(rr, b, y1), at(rr, a, y1)], IRON, uv, toward=out, smooth=60)
        if tint:
            P.tint(s1, tint)
    # the rolled edge of the opening
    lip = [at(r + 0.001, a, ymid - cut(a)) for a in open_] + [at(r + 0.001, a, ymid + cut(a)) for a in open_[::-1]][1:-1]
    s1 = len(P.faces)
    ring = lip + [lip[0]]
    if P.near:
        ring[-1] = tuple(c + 1e-5 for c in ring[-1])
        P.sweep(ring, 0.0045, IRON, n=6, caps=(False, False))
        P.tint(s1, mul(PAINT, 1.25))
    # the dome
    dome = [(0.219, 0.872), (0.231, 0.872), (0.237, 0.875), (0.239, 0.880), (0.236, 0.885), (0.224, 0.889), (0.205, 0.902), (0.178, 0.915),
            (0.145, 0.9265), (0.105, 0.9360), (0.062, 0.9425), (0.030, 0.9450), (0.026, 0.9465), (0.018, 0.9500)]
    lathe(P, dome if P.near else [dome[i] for i in (0, 2, 4, 6, 8, 10, 13)], IRON, q(36, 14), caps=(False, True), smooth=50)
    s1 = len(P.faces)                                                       # its underside, dark
    lathe(P, [(0.217, 0.871), (0.015, 0.874)], IRON, q(24, 8), caps=(False, False))
    for i in range(s1, len(P.faces)):
        f, m_, u, sm = P.faces[i]
        if (P.verts[f[1]] - P.verts[f[0]]).cross(P.verts[f[2]] - P.verts[f[1]]).y > 0:
            P.faces[i] = (f[::-1], m_, u, sm)
    P.tint(s1, DARK)
    s1 = len(P.faces)                                                       # the liner's inside, seen through the opening
    lathe(P, [(0.201, 0.695), (0.201, 0.770)], IRON, q(24, 8), caps=(False, False))
    P.faces[s1:] = [(f[::-1], m_, u, sm) for f, m_, u, sm in P.faces[s1:]]
    P.tint(s1, mul(DARK, 0.8))
    s1 = len(P.faces)
    kit.turned(P, [(0.215, 0.0), (0.01, 0.0)], (0, 0.70, 0), (0, 1, 0), IRON, q(16, 8), caps=(False, False))         # the litter's dark top
    for i in range(s1, len(P.faces)):
        f, m_, u, sm = P.faces[i]
        if (P.verts[f[1]] - P.verts[f[0]]).cross(P.verts[f[2]] - P.verts[f[1]]).y < 0:
            P.faces[i] = (f[::-1], m_, u, sm)
    P.tint(s1, mul(DARK, 0.6))
