"""Set C, the corridor: what stands beside and lies on the shoulders of an urban interstate besides its barriers and
signs. Frame, levels and contract as freeway.py: x right, y up, the road runs towards -Z, readable faces +Z.

| Figure | Value | Source / rule of thumb |
|---|---|---|
| Camera pole | 15.2 m tapered steel pole, 0.33 -> 0.15 OD; dome camera 0.30 dia on a 0.9 m arm; pole-mounted cabinet 0.61 x 1.07 x 0.43, bottom at 0.9 | state DOT traffic camera details: 50 ft pole, lowering device, 24 x 42 x 17 in cabinet |
| Vehicle detector | side-fired radar 0.27 x 0.33 x 0.08 at 7.6 m, tilted to the lanes | mounting height 17 to 30 ft for a detector 25 to 60 ft off the first lane |
| Ramp meter | pedestal pole 4.3 m, 0.114 OD, square cast base 0.33; an upper head of three 12 in sections, a lower one of two 8 in sections turned to the stop line; plate 0.61 x 0.76, bottom at 2.13 | MUTCD 4I: ramp control signals, two faces each side; R10-28 24 x 30 in |
| Crash cushion | 6.40 m, 0.61 wide, 0.84 tall; six bays of nested quad-beam panels on diaphragms, round nose with a striped face | generic redirective cushion for a 24 in hazard, 100 km/h (no maker's shape) |
| Tread | a truck tyre's shed tread: 0.22 wide, 18 mm thick, 1.5 m of it lying in waves, or 0.8 m of it curled up | 295/75R22.5 retread, 8 to 9 in wide |
| Billboard | a bulletin: 14.63 x 4.27 face, its bottom at 9.45, on one 1.07 m column with a torsion beam; walkway 0.75 wide, four lamp arms | US outdoor advertising bulletin 14 x 48 ft; single-column structures 40 to 50 ft tall |
| Noise wall post | the last post of a run (freeway.py noise_wall has one at each module's start) | as the module's |
"""
import math

from mathutils import Vector

from freeway import WALL_H, WALL_POST, _foot, _handhole, _pedestal
from geo import REGIONS, Parts, i_section, planar, regular, rounded

UP = (0, 1, 0)

# ---------------------------------------------------------------- the camera pole
CAM_H, CAM_R0, CAM_R1 = 15.2, 0.165, 0.075


def _cam_r(y):
    return CAM_R0 + (CAM_R1 - CAM_R0) * y / CAM_H


def camera_pole(lod):
    P = Parts(lod)
    _pedestal(P, (0, 0), 0.38, 0.25)
    _foot(P, (0, 0), 0.25, CAM_R0, 0.26, 0.035, ring=6)
    y0 = 0.25 + 0.035 * (not P.far)
    P.tube((0, y0, 0), (0, CAM_H, 0), _cam_r(y0), 'Galvanized', n=4 if P.far else 16 if P.hero else 10, r1=CAM_R1,
           caps=(False, True))
    # the arm towards the road (-X), the dome camera under its housing at the end
    ya, xa = CAM_H - 0.35, -0.95
    P.tube((0, ya, 0), (xa, ya, 0), 0.04, 'Galvanized', n=3 if P.far else 10 if P.hero else 6, caps=(False, not P.far))
    n = 6 if P.far else 16 if P.hero else 8
    P.lathe([(0.15, ya - 0.30), (0.17, ya - 0.12), (0.10, ya + 0.02)] if not P.far else [(0.17, ya - 0.30), (0.12, ya + 0.02)],
            'SignBack', n, c=(xa, 0), caps=(False, True))
    dome = [(0.02, ya - 0.44), (0.09, ya - 0.41), (0.135, ya - 0.34), (0.14, ya - 0.29)]
    P.lathe(dome if P.hero else [(0.03, ya - 0.44), (0.14, ya - 0.29)], 'SteelDark', n, c=(xa, 0), caps=(True, False))
    # the detector, tilted down to the lanes; the cabinet strapped to the pole's far side, its conduit
    yd, r = 7.6, _cam_r(7.6)
    if not P.far:
        P.tube((0, yd, 0), (-r - 0.18, yd, 0), 0.025, 'Galvanized', n=6, caps=(False, False))
        c, s = math.cos(0.5), math.sin(0.5)
        x0 = -r - 0.16
        sec = lambda z: [(x0 + a * c + b * s, yd - a * s + b * c, z) for a, b in ((0, -0.165), (-0.08, -0.165), (-0.08, 0.165), (0, 0.165))]
        P.loft([sec(-0.135), sec(0.135)], 'SignBack')
    rc = _cam_r(1.5)
    x0, x1, yb, yt = rc + 0.03, rc + 0.46, 0.9, 1.97
    P.box((x0, yb, -0.305), (x1 + 0.02 * P.far, yt, 0.305), 'Cabinet', caps=(not P.far, True), cap_mats=('Galvanized', 'Galvanized'),
          **(dict(chamfer=0.012) if P.hero else {}))
    if not P.far:
        P.box((x0 - 0.02, yt, -0.33), (x1 + 0.03, yt + 0.03, 0.33), 'Galvanized')                # its rain lip
        for y in (yb + 0.2, yt - 0.2):                                                          # the straps
            P.lathe([(_cam_r(y) + 0.008, y - 0.02), (_cam_r(y) + 0.008, y + 0.02)], 'Galvanized', 12 if P.hero else 8,
                    caps=(False, False))
            P.box((rc - 0.01, y - 0.03, -0.12), (x0 + 0.005, y + 0.03, 0.12), 'Galvanized')
        P.tube((rc + 0.2, 0.0, 0.0), (rc + 0.2, yb, 0.0), 0.03, 'Galvanized', n=8 if P.hero else 5, caps=(False, False))
    if P.hero:
        _handhole(P, 2.6, _cam_r(2.6), 0.10, 0.18)
        P.box((x1 + 0.0, 1.38, 0.17), (x1 + 0.035, 1.50, 0.21), 'SteelDark')                      # the door's handle
        for y in (1.05, 1.45, 1.85):                                                            # and hinges
            P.tube((x1, y - 0.04, -0.3), (x1, y + 0.04, -0.3), 0.011, 'Galvanized', n=6)
        P.box((-0.13, ya - 0.10, -0.10), (0.13, ya + 0.10, 0.10), 'Galvanized', chamfer=0.02)     # the lowering device
        P.sweep([(-0.02, ya - 0.1, 0.1), (0.0, ya - 1.2, 0.12), (0.0, ya - 3.0, 0.115)], 0.008, 'SteelDark', n=5)
        for y in (4.6, 9.1, 12.2):                                                              # the pole's slip joints
            P.lathe([(_cam_r(y) + 0.006, y - 0.25), (_cam_r(y) + 0.006, y)], 'Galvanized', 16, caps=(False, False))
        P.tube((0, CAM_H - 0.02, 0), (0, CAM_H, 0), CAM_R1 + 0.012, 'Galvanized', n=16)
        for a in (-0.1, 0.1):
            P.bolt((-r - 0.17, yd + a * 0.8, a), (1, 0, 0), 0.009, 0.006)
    return P, dict(kind='free', H=CAM_H, note='arm and detector towards -X: stand it on the right of the road', smooth=50)


# ---------------------------------------------------------------- the ramp meter
METER_H = 4.3


def _head(P, y0, n, size, r, tilt=0.0):
    """A signal head of n sections (each size x size) hung in front of the pole, its lenses dark, to +Z."""
    w, z0, z1 = size * 1.0, 0.13, 0.13 + size * 0.62
    h = n * size
    if P.far:
        P.box((-w / 2, y0, z0), (w / 2, y0 + h, z1 + size * 0.67), 'SteelDark')
        return
    P.prism(rounded(w, h, 0.03, 0.0, y0 + h / 2, 2 if P.hero else 1), z0, z1, 'SteelDark')
    m = 12 if P.hero else 6
    for k in range(n):
        c = y0 + size * (k + 0.5)
        a = [math.radians(-25 + 230 * i / m) for i in range(m + 1)]
        out, deep = [(r * math.cos(t), c + r * math.sin(t)) for t in a], size * 0.68
        reach = [z1 + deep * (0.45 + 0.55 * max(0.0, math.sin(t))) for t in a]                   # the visor: a cut-away tube
        rows = [[(x, y, z1) for x, y in out], [(x, y - 0.03 * tilt, z) for (x, y), z in zip(out, reach)]]
        P.grid(rows, 'SteelDark', planar('SteelDark', (-r, c - r, 0), (1, 0, 0), UP), (0, 1, 0), smooth=75)
        P.grid([[(x * 0.97, y, z) for x, y, z in q] for q in rows], 'SteelDark',
               planar('SteelDark', (-r, c - r, 0), (1, 0, 0), UP), (0, -1, 0), smooth=75)
        if P.hero:                                                                              # the lens, a shallow dome
            P.loft([[(q * math.cos(2 * math.pi * i / 16), c + q * math.sin(2 * math.pi * i / 16), z1 + d) for i in range(16)]
                    for q, d in ((r * 0.94, 0.004), (r * 0.7, 0.016), (r * 0.3, 0.026))], 'SteelDark',
                   (False, True), smooth=75)
    for y in (y0 + 0.08, y0 + h - 0.08):                                                        # its two brackets
        P.tube((0, y, 0), (0, y, z0 + 0.01), 0.022, 'Galvanized', n=8 if P.hero else 5, caps=(False, False))


def ramp_meter(lod):
    P = Parts(lod)
    if P.far:
        P.box((-0.165, 0, -0.165), (0.165, 0.38, 0.165), 'Galvanized', caps=(False, True))
        P.box((-0.05, 0.38, -0.05), (0.05, METER_H, 0.05), 'Galvanized', caps=(False, True))
    else:
        base = rounded(0.33, 0.33, 0.03, 0, 0, 2 if P.hero else 1)
        P.loft([[(x, 0.0, z) for x, z in base], [(x, 0.30, z) for x, z in base], [(x * 0.62, 0.38, z * 0.62) for x, z in base]],
               'Galvanized', (False, True))
        P.tube((0, 0.38, 0), (0, METER_H - 0.04, 0), 0.057, 'Galvanized', n=14 if P.hero else 8, caps=(False, False))
        P.lathe([(0.066, METER_H - 0.06), (0.066, METER_H - 0.02), (0.02, METER_H)], 'Galvanized', 14 if P.hero else 8)
    _head(P, 3.12, 3, 0.345, 0.150)
    _head(P, 1.25, 2, 0.25, 0.100, 1.0)
    b, w, h, z = 2.13, 0.61, 0.76, 0.075
    out = rounded(w, h, 0.035, 0, b + h / 2, 2) if P.hero else [(w / 2, b), (w / 2, b + h), (-w / 2, b + h), (-w / 2, b)]
    if P.far:
        P.face([(x, y, z + 0.006) for x, y in out], 'SignFace', 'unit', (0, 0, 1))
        P.face([(x, y, z) for x, y in out], 'SignBack', toward=(0, 0, -1))
    else:
        P.prism(out, z + 0.006, z, 'SignBack', cap_mats=('SignFace', 'SignBack'), cap_uv=('unit', None))
    if P.hero:
        for y in (b + 0.12, b + h - 0.12):
            P.lathe([(0.062, y - 0.015), (0.062, y + 0.015)], 'Galvanized', 14, caps=(False, False))
            P.box((-0.02, y - 0.015, 0.055), (0.02, y + 0.015, z), 'Galvanized')
            P.bolt((0, y, z + 0.006), (0, 0, 1), 0.010, 0.004)
        P.box((-0.06, 0.09, 0.163), (0.06, 0.27, 0.172), 'Galvanized', chamfer=0.003)             # the base's door
        for sx in (-1, 1):
            for sz in (-1, 1):
                P.bolt((sx * 0.13, 0.30, sz * 0.13), UP, 0.012, 0.014)
    return P, dict(kind='free', H=METER_H, W=w, bottom_y=b, face_z=z + 0.006, shape='rectangle',
                   note='faces +Z, the driver at the stop line; lenses dark (the meters rest)', smooth=50)


# ---------------------------------------------------------------- the crash cushion
CC_L, CC_W, CC_H, CC_BAYS = 6.40, 0.61, 0.84, 6


def crash_cushion(lod):
    """A module like the barrier's end taper: its back against the barrier at z = 0, the nose at -Z."""
    P = Parts(lod)
    z1, z0, hw = CC_L / 2 - 0.36, -CC_L / 2, CC_W / 2 - 0.045
    bay = (z1 - z0) / CC_BAYS
    # the beam's section, bottom up: four crowns (hero), two flat faces with a groove (mid), a plain face (far)
    lo, hi = 0.30, 0.80
    if P.hero:
        prof = []
        for k in range(4):
            y = lo + (hi - lo) * k / 4
            q = (hi - lo) / 4
            prof += [(0.0, y), (0.028, y + q * 0.25), (0.028, y + q * 0.75)]
        prof.append((0.0, hi))
    else:
        prof = [(0.0, lo), (0.028, lo + 0.05), (0.028, 0.52), (0.0, 0.55), (0.028, 0.58), (0.028, hi - 0.05), (0.0, hi)] \
            if not P.far else [(0.028, lo), (0.028, hi)]
    zinc, crown = REGIONS['Galvanized'], (hi - lo) / (4 if P.hero else 1 if P.far else 2)

    def coat(p):
        """The zinc strip once over each crown, turned about at every groove (it is 0.1 m high on the sheet)."""
        k = min((p[1] - lo) / crown, (hi - lo) / crown - 1e-6)
        t = k % 1.0 if int(k) % 2 == 0 else 1 - k % 1.0
        return zinc.at(z1 - p[2], zinc.vm * t)
    for sx in (-1, 1):
        if P.far:
            P.face([(sx * (hw + d), y, z) for (d, y), z in ((prof[0], z1), (prof[0], z0), (prof[1], z0), (prof[1], z1))],
                   'Galvanized', toward=(sx, 0, 0))
            continue
        for k in range(CC_BAYS):                                                                # each laps the one behind it
            a, b = z1 - k * bay, z1 - (k + 1) * bay - (0.16 if k < CC_BAYS - 1 else 0)
            lap = lambda z, a=a, b=b: 0.010 * (1 - (a - z) / (a - b))
            P.grid([[(sx * (hw + d + 0.002 + lap(z)), y, z) for d, y in prof] for z in (a, b)], 'Galvanized',
                   coat, (sx, 0, 0), smooth=50)
            if P.hero:
                for y in (lo + 0.125, lo + 0.25, lo + 0.375):
                    P.bolt((sx * (hw + 0.012), y, a - 0.10), (sx, 0, 0), 0.016, 0.022)
    if not P.far:
        for k in range(CC_BAYS + 1):                                                            # diaphragms on their skids
            z = z1 - k * bay
            P.box((-hw, 0.05, max(z0, z - 0.03)), (hw, hi, max(z, z0 + 0.03)), 'SteelDark')
            for sx in (-1, 1):
                P.box((sx * 0.2 - 0.05, 0.0, max(z0, z - 0.14)), (sx * 0.2 + 0.05, 0.05, z + 0.10), 'SteelDark')
        P.box((-0.05, 0.02, z0), (0.05, 0.12, z1 + 0.1), 'SteelDark', caps=(False, True))        # the rail it slides on
    else:
        P.face([(-hw, 0.0, z0), (hw, 0.0, z0), (hw, hi, z0), (-hw, hi, z0)], 'SteelDark', toward=(0, 0, -1))
        P.face([(-hw, hi, z0), (hw, hi, z0), (hw, hi, z1), (-hw, hi, z1)], 'SteelDark', toward=UP)
        for sx in (-1, 1):
            P.face([(sx * 0.25, 0.0, z0), (sx * 0.25, 0.0, z1), (sx * 0.25, lo, z1), (sx * 0.25, lo, z0)], 'SteelDark',
                   toward=(sx, 0, 0))
    # the nose: a half-round shell with the hazard stripes, its cap
    m = 14 if P.hero else 8 if not P.far else 4
    arc = [(CC_W / 2 * math.cos(math.pi * i / m), z1 + 0.05 + 0.31 * math.sin(math.pi * i / m)) for i in range(m + 1)]
    y0 = 0.10
    P.grid([[(x, y, z) for x, z in arc] for y in (y0, CC_H)], 'Hazard',
           planar('Hazard', (-CC_W / 2, y0, 0), (1, 0, 0), UP, CC_W, CC_H - y0), (0, 0, 1), smooth=75)
    P.face([(x, CC_H, z) for x, z in arc], 'PaintYellow', toward=UP)
    if not P.far:
        for sx in (-1, 1):
            P.box((sx * (CC_W / 2 - 0.006) - 0.006, y0, z1 - 0.28), (sx * (CC_W / 2 - 0.006) + 0.006, CC_H, z1 + 0.06), 'PaintYellow')
        P.box((-0.24, 0.0, z1 - 0.02), (0.24, y0, z1 + 0.20), 'SteelDark')
    if P.hero:
        for z in (z0 + 0.16, z0 + 0.46):                                                        # the back anchor's struts
            for sx in (-1, 1):
                P.tube((sx * 0.12, 0.04, z), (sx * 0.12, 0.62, z0 + 0.02), 0.03, 'Galvanized', n=8)
        P.sweep([(0.0, 0.16, z1 + 0.1), (0.0, 0.16, z0 + 0.1)], 0.014, 'Galvanized', n=6)
    P.box((-0.28, 0.0, -CC_L / 2), (0.28, 0.012, CC_L / 2), 'Concrete', caps=(False, True))    # the pad it stands on
    P.verts = [Vector((-v.x, v.y, min(0.0, -v.z - CC_L / 2))) for v in P.verts]                 # (built nose first)
    return P, dict(kind='module', H=CC_H, W=CC_W, L=CC_L, smooth=50)


# ---------------------------------------------------------------- what the tyres leave
def _tread(P, line, w, t, seed, torn=0.35):
    """A strip of shed tread along the points of `line` (x, y) in its own plane, w wide, t thick: both faces, both
    edges ragged, its blocks as ribs (hero)."""
    h = lambda k: (math.sin(seed * 12.9898 + k * 78.233) * 43758.5453) % 1.0
    n = len(line)
    top, bot = [], []
    cols = [-1, -0.62, -0.22, 0.22, 0.62, 1] if P.hero else [-1, 0, 1]
    for i, (z, y) in enumerate(line):
        a, b = line[max(0, i - 1)], line[min(n - 1, i + 1)]
        d = math.hypot(b[0] - a[0], b[1] - a[1]) or 1
        nz, ny = -(b[1] - a[1]) / d, (b[0] - a[0]) / d
        e = min(i, n - 1 - i) / (n - 1)
        half = w / 2 * (1 - torn * max(0.0, 1 - e * 5) * (0.6 + 0.8 * h(i)))
        skew = 0.05 * math.sin(i * 0.9 + seed)
        row_t, row_b = [], []
        for k, c in enumerate(cols):
            edge = 0.88 + 0.12 * h(i * 7 + k) if abs(c) == 1 else 1.0
            groove = 0.004 if P.hero and k % 2 == i % 2 else 0.0
            x = c * half * edge + skew
            row_t.append((x, max(0.004, y + ny * (t / 2 - groove)), z + nz * (t / 2 - groove)))
            row_b.append((x, max(0.0, y - ny * t / 2), z - nz * t / 2))
        top.append(row_t)
        bot.append(row_b)
    z0, z1 = min(z for z, _ in line) - t, max(z for z, _ in line) + t                           # (the dark tile once over it)
    uv = planar('SteelDark', (-w / 2 - 0.06, 0, z0), (1, 0, 0), (0, 0, 1), w + 0.12, z1 - z0)
    P.grid(top, 'SteelDark', uv, UP, smooth=40)
    P.grid(bot, 'SteelDark', uv, (0, -1, 0), smooth=40)
    for k in (0, -1):
        P.grid([[r[k] for r in top], [r[k] for r in bot]], 'SteelDark', uv, (1 if k else -1, 0, 0))
    for i, s in ((0, -1), (-1, 1)):
        P.grid([top[i], bot[i]], 'SteelDark', uv, (0, 0, s))


def tyre_tread(lod):
    P = Parts(lod)
    extras = dict(kind='free', H=0.063, note='lies on the shoulder; no collider')
    if P.far:
        return None, extras
    n = 22 if P.hero else 11
    wave = lambda s: 0.009 + 0.042 * (math.sin(s * math.pi * 3) ** 2) * (1.0 - 0.35 * s) + 0.045 * max(0.0, s - 0.86) / 0.14
    line = [(1.5 * (i / n - 0.5), wave(i / n)) for i in range(n + 1)]
    _tread(P, line, 0.22, 0.018, 3)
    return P, _fit(P, extras)


def tyre_curl(lod):
    P = Parts(lod)
    extras = dict(kind='free', H=0.266, note='lies on the shoulder; no collider')
    if P.far:
        return None, extras
    n = 20 if P.hero else 10
    line = []
    for i in range(n + 1):                                                                      # flat, then rolled up on itself
        s = i / n
        if s < 0.35:
            line.append((-0.30 + s * 0.95, 0.009 + 0.012 * math.sin(s * 9) ** 2))
        else:
            a = (s - 0.35) / 0.65 * math.radians(215)
            r = 0.135 - 0.02 * (s - 0.35)
            line.append((0.0325 + r * math.sin(a), 0.009 + r * (1 - math.cos(a))))
    _tread(P, line, 0.2, 0.018, 8, 0.3)
    return P, _fit(P, extras)


def _fit(P, extras):
    """Centre a loose piece's footprint on the origin and note its height."""
    g = [v for v in P.verts if v.y < 0.02]
    cx, cz = (min(v.x for v in g) + max(v.x for v in g)) / 2, (min(v.z for v in g) + max(v.z for v in g)) / 2
    low = min(v.y for v in P.verts)
    for v in P.verts:
        v.x -= cx
        v.z -= cz
        v.y -= low
    return extras


def noise_wall_post(lod):
    P = Parts(lod)
    top = WALL_H + 0.12
    if P.far:
        P.box((-WALL_POST / 2, 0, -WALL_POST / 2), (WALL_POST / 2, top, WALL_POST / 2), 'Galvanized', caps=(False, True))
    else:
        P.prism_y(i_section(WALL_POST, WALL_POST, 0.018, 0.011), 0.0, top, 'Galvanized', caps=(False, True))
    return P, dict(kind='free', H=top, note='closes a run of noise-wall modules', smooth=30)


# ---------------------------------------------------------------- the billboard
BB_W, BB_H, BB_Y, BB_Z = 14.63, 4.27, 9.45, 1.20       # the face, its bottom, its plane off the column's axis


def _bulletin(P, zf=BB_Z):
    """One face towards +Z with what carries it: the panel, its stringers, arms from the beam, the walkway and lamps."""
    y0, y1, w = BB_Y, BB_Y + BB_H, BB_W / 2
    zf += 0.01 * P.far                   # (as in billboard_face: no two levels with the same plate)
    P.prism([(w, y0), (w, y1), (-w, y1), (-w, y0)], zf, zf - 0.12, 'SignBack', cap_mats=('SignFace', 'SignBack'),
            cap_uv=('unit', None))
    if P.far:
        return P.box((-w, y0 - 0.50, 0.0), (w, y0 - 0.45, zf + 1.86), 'SteelDark')                # (as deep as the arms and lamps)
    if P.hero:                                                                                  # the trim round it
        for lo, hi in (((-w, y0), (w, y0 + 0.09)), ((-w, y1 - 0.09), (w, y1))):
            P.box((*lo, zf - 0.14), (*hi, zf + 0.03), 'SteelDark')
    n = 8 if P.hero else 4
    for k in range(n):                                                                          # stringers down its back
        x = (k + 0.5) / n * BB_W - w
        P.box((x - 0.05, y0 - 0.45, zf - 0.32), (x + 0.05, y1 - 0.1, zf - 0.12), 'Galvanized', caps=(True, True))
    for x in (-3.9, -1.3, 1.3, 3.9) if P.hero else (-3.9, 3.9):                                 # arms from the beam, their braces
        P.box((x - 0.08, BB_Y + 1.30, 0.0), (x + 0.08, BB_Y + 1.55, zf - 0.32), 'Galvanized', caps=(False, False))
        P.tube((x, BB_Y + 1.35, 0.1), (x, y1 - 0.4, zf - 0.30), 0.045, 'Galvanized', n=6 if P.hero else 4, caps=(False, False))
    P.box((-w, y0 - 0.50, zf + 0.05), (w, y0 - 0.45, zf + 0.80), 'SteelDark')               # the walkway under its brackets' ends
    for k in range(n):
        x = (k + 0.5) / n * BB_W - w
        P.box((x - 0.04, y0 - 0.45, zf - 0.3), (x + 0.04, y0 - 0.37, zf + 0.78), 'Galvanized', caps=(False, True))
    for x in (-5.5, -1.85, 1.85, 5.5):                                                          # the lamps that light it from below
        P.tube((x, y0 - 0.42, zf + 0.7), (x, y0 - 0.20, zf + 1.75), 0.028, 'SteelDark', n=6 if P.hero else 3, caps=(False, False))
        P.box((x - 0.28, y0 - 0.26, zf + 1.62), (x + 0.28, y0 - 0.12, zf + 1.86), 'SteelDark')


def billboard(lod):
    P = Parts(lod)
    n = 5 if P.far else 24 if P.hero else 14
    _pedestal(P, (0, 0), 0.95, 0.18)
    P.tube((0, 0.18, 0), (0, BB_Y + 1.8, 0), 0.535, 'Galvanized', n=n, caps=(False, True))
    if not P.far:
        P.tube((-4.4, BB_Y + 1.42, 0), (4.4, BB_Y + 1.42, 0), 0.30, 'Galvanized', n=14 if P.hero else 8)
    if P.hero:
        _handhole(P, 1.3, 0.535, 0.3, 0.45)
        for k in range(18):                                                                     # a ladder up to the walkway
            P.tube((-0.2, 3.0 + 0.33 * k, 0.62), (0.2, 3.0 + 0.33 * k, 0.62), 0.012, 'Galvanized', n=4)
        for x in (-0.2, 0.2):
            P.tube((x, 2.8, 0.62), (x, BB_Y - 0.5, 0.62), 0.022, 'Galvanized', n=5)
    _bulletin(P)
    return P, dict(kind='free', H=BB_Y + BB_H, W=BB_W, bottom_y=BB_Y, face_z=BB_Z, shape='rectangle',
                   note='faces +Z; a billboard-face turned about on the same foot is its other side', smooth=50)


def billboard_face(lod):
    P = Parts(lod)
    z = BB_Z + 0.02                      # (two equal faces would become one shared mesh in gltfpack's file)
    _bulletin(P, z)
    return P, dict(kind='mounted', H=BB_Y + BB_H, W=BB_W, bottom_y=BB_Y, face_z=z, shape='rectangle',
                   note='the other side of a billboard: no column of its own', smooth=50)


# name, builder, triangle budgets (hero, mid, far)
PIECES = [
    ('camera-pole', camera_pole, (2400, 420, 70)),
    ('ramp-meter', ramp_meter, (2600, 620, 60)),
    ('crash-cushion', crash_cushion, (2600, 560, 60)),
    ('tyre-tread', tyre_tread, (700, 140, 0)),
    ('tyre-curl', tyre_curl, (700, 140, 0)),
    ('noise-wall-post', noise_wall_post, (60, 60, 12)),
    ('billboard', billboard, (1900, 520, 60)),
    ('billboard-face', billboard_face, (900, 420, 40)),
]
