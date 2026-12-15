"""Set A, the freeway. Game frame (geo.py): x right, y up, the road runs towards -Z. Every builder takes the level
('hero', 'mid', 'far') and returns (Parts, extras); a piece with nothing to draw at 'far' returns (None, extras).
The base dimensions (below) are the same at every level: 'hero' adds the fine parts, 'far' keeps the outline.

| Figure | Value | Source / rule of thumb |
|---|---|---|
| Concrete barrier | New Jersey safety shape: 0.813 tall, base 0.610, top 0.152; 76 mm vertical reveal, 55 deg face to 330 mm, 84 deg face above | AASHTO Roadside Design Guide ch. 6 (32 in NJ shape: 3 in reveal, 10 in at 55 deg, 19 in at 84 deg) |
| Barrier module, end taper | 3.0 m; the taper's top slopes from 0.813 to 0.20 over 3.0 m | brief (precast segments are 3 to 6 m); sloped end, Georgia DOT style |
| W-beam rail | 312 wide x 83 deep, crowns 194 apart, top at 0.787 (MGS 31 in), 2.7 mm (12 gauge) | AASHTO M180; Midwest Guardrail System |
| Rail splice | 8 button-head bolts, two columns 108 apart, at every module end (mid-span); post bolt in the valley | AASHTO M180 splice; MGS splices between posts |
| Guardrail post | W6x9 steel, 150 x 100, spacing 1.905; top at 0.80 | MGS, 6 ft 3 in spacing |
| Blockout | 305 deep (drawn 285: 20 mm clear of the rail's back) x 356 tall x 152 wide, wood | MGS 12 in blockout |
| End terminal | 3.81 m (two spacings), impact head 0.65 x 0.34 x 0.55 with a striped face; wood breakaway posts in steel sleeves, ground strut, anchor cable | generic energy-absorbing extruder terminal (no maker's shape) |
| Gantry truss | four-chord box, 1.22 deep x 1.50 high, chords 168 OD, web 89 OD; module 3.0 m; bottom chord 6.10 above the road | common state DOT box truss; clearance >= 5.3 (brief), 17 ft 5.18 MUTCD |
| Gantry tower | two 273 OD legs 1.22 apart, 114 OD lacing, on 0.76 x 0.6 concrete pedestals, 7.75 tall | two-leg ladder tower |
| Panels | large 4.88 x 3.05 (16 x 10 ft), small 3.05 x 1.83 (10 x 6 ft), 305 mm aluminium extrusions; bottom >= 5.3 | MUTCD guide sign sizes |
| Cantilever | 508 OD post 7.9 tall; box arm (same section as the span truss) 7.6 m reach | common single-arm sign structure |
| Lighting | 13.7 m mounting height, 4.6 m arm, tapered round pole 250 -> 150 OD, LED head 0.9 x 0.35 | AASHTO Roadway Lighting: 40 to 50 ft on freeways, 15 ft arms |
| Ground signs | bottom 2.13 (7 ft); single post 64 mm perforated square tube; R 0.76 x 0.91, diamond 0.91, octagon 0.91; two posts on slip bases: guide 3.05 x 1.52, exit gore 1.83 x 1.52 | MUTCD 2A.18 mounting height, standard sign sizes |
| Impact barrel | 0.91 dia, 0.86 body + 0.08 lid, 640 kg (1400 lb module, back row) | sand-filled crash cushion modules, 200 to 2100 lb |
| Delineator | 1.22 tall (48 in), 80 mm flexible post, 76 x 200 reflector | MUTCD 3F, flexible delineator posts |
| Noise wall | 4.88 tall (16 ft), four 1.22 m precast panels, 200 mm, between HP12 steel posts at 6.10 (20 ft) | FHWA noise barrier design handbook |
"""
import math

from mathutils import Vector

from geo import REGIONS, Parts, i_section, planar, regular, rounded
from lib.loft import Curve

UP = (0, 1, 0)

# ---------------------------------------------------------------- the median barrier
NJ_H = 0.813
NJ = [(-0.305, 0.0), (0.305, 0.0), (0.305, 0.076), (0.127, 0.330), (0.076, NJ_H),
      (-0.076, NJ_H), (-0.127, 0.330), (-0.305, 0.076)]          # the section, across the barrier
BARRIER_L = 3.0
TAPER_END_H = 0.20
NJ_SIDE = NJ[1:5]                                # the +x side, ground to top
NJ_DEV = [0.0, 0.076, 0.386, 0.872]              # the same points developed (metres up the Barrier strip)
NJ_TOP_V = (0.872, 1.024)                        # the top, across
DRAINS = ((0.75, 0.30), (2.25, 0.30))            # drain slots: centre along the module, half length (reveal high)
LIFTS = ((0.6, 0.55), (2.4, 0.55))               # lifting-pin holes: along, height (painted on the sheet)
JOINT = 0.015                                    # the chamfer round each end of a module
BAR = REGIONS['Barrier']


def _on(table_x, table_y, x):
    for i in range(len(table_x) - 1):
        if x <= table_x[i + 1]:
            break
    t = (x - table_x[i]) / (table_x[i + 1] - table_x[i])
    return table_y[i] + (table_y[i + 1] - table_y[i]) * min(1.0, max(0.0, t))


def nj_half(y):
    return _on([p[1] for p in NJ_SIDE], [p[0] for p in NJ_SIDE], y)


def nj_dev(y):
    return _on([p[1] for p in NJ_SIDE], NJ_DEV, y)


def _nj_lines(hero):
    """The side (climbing +x) and the top (crossing to -x); 'hero' rounds the slope break and the top corners."""
    if not hero:
        return list(NJ_SIDE), [NJ_SIDE[-1], (-NJ_SIDE[-1][0], NJ_H)]
    b, t = Vector(NJ_SIDE[2]), 0.065
    a = b + (Vector(NJ_SIDE[1]) - b).normalized() * t
    c = b + (Vector(NJ_SIDE[3]) - b).normalized() * t
    arc = [tuple((1 - s) ** 2 * a + 2 * s * (1 - s) * b + s * s * c) for s in (0.0, 1 / 3, 2 / 3, 1.0)]
    e = (nj_half(NJ_H - 0.015), NJ_H - 0.015)
    return NJ_SIDE[:2] + arc + [e], [e, (0.061, NJ_H), (-0.061, NJ_H), (-e[0], e[1])]


def _chamfer(side, top, c):
    """The side and top lines moved in by c along the section's normals (the ground points stay on the ground)."""
    line = side + top[1:-1] + [(-x, y) for x, y in reversed(side)]
    out = []
    for i, p in enumerate(line):
        a, b = line[max(i - 1, 0)], line[min(i + 1, len(line) - 1)]
        t = Vector((b[0] - a[0], b[1] - a[1])).normalized()
        out.append((p[0] - c * t.y, p[1] + c * t.x))
    n = len(side)
    return out[:n], out[n - 1:n + len(top) - 1]


def _skin(P, lines, slots=(), caps=(True, True)):
    """A barrier's faces through stations [(distance along, side line, top line)], on the Barrier strip."""
    for sx in (1, -1):
        rows = [[(sx * x, y, -s) for x, y in side] for s, side, _ in lines]
        uvs = [[BAR.at(s, nj_dev(y)) for _, y in side] for s, side, _ in lines]
        skip = {(k, 0) for k, (s, _, _) in enumerate(lines[:-1]) for c, h in slots if abs(s - (c - h)) < 1e-6}
        P.grid(rows, 'Barrier', uvs, (sx, 0, 0), skip, smooth=32)
        for c, h in slots:                      # the slot: a dark pocket as tall as the reveal
            x0, x1, y1, s0, s1 = sx * 0.305, sx * 0.165, NJ_SIDE[1][1], c - h, c + h
            dark = lambda p: BAR.at(-p.z, 0.02 + 0.5 * p.y)
            P.face([(x1, 0, -s0), (x1, 0, -s1), (x1, y1, -s1), (x1, y1, -s0)], 'Barrier', dark, (sx, 0, 0))
            for y, d in ((y1, -1), (0.003, 1)):  # its ceiling, and a floor so no ground shows lit through it
                P.face([(x0, y, -s0), (x0, y, -s1), (x1, y, -s1), (x1, y, -s0)], 'Barrier', dark, (0, d, 0))
            for s, d in ((s0, -1), (s1, 1)):
                P.face([(x0, 0, -s), (x1, 0, -s), (x1, y1, -s), (x0, y1, -s)], 'Barrier', dark, (0, 0, d))
    top = lambda t: [NJ_TOP_V[0] + (NJ_TOP_V[1] - NJ_TOP_V[0]) * (t[0][0] - x) / (t[0][0] - t[-1][0]) for x, _ in t]
    P.grid([[(x, y, -s) for x, y in t] for s, _, t in lines], 'Barrier',
           [[BAR.at(s, v) for v in top(t)] for s, _, t in lines], UP, smooth=32)
    for (s, side, t), cap, d in zip((lines[0], lines[-1]), caps, (1, -1)):
        if cap:
            ring = side + t[1:-1] + [(-x, y) for x, y in reversed(side)]
            P.face([(x, y, -s) for x, y in ring], 'Concrete', toward=(0, 0, d))


def median_barrier(lod):
    P, L = Parts(lod), BARRIER_L
    extras = dict(kind='module', L=L, H=NJ_H, W=0.61, profile=[list(p) for p in NJ], smooth=20)
    if P.far:
        _skin(P, [(s, [NJ_SIDE[0], NJ_SIDE[-1]], [NJ_SIDE[-1], (-NJ_SIDE[-1][0], NJ_H)]) for s in (0.0, L)],
              caps=(False, False))
        return P, extras
    side, top = _nj_lines(P.hero)
    if P.hero:
        ends = _chamfer(side, top, JOINT)
        cuts = sorted(c + d for c, h in DRAINS for d in (-h, h))
        _skin(P, [(0.0, *ends), (JOINT, side, top)] + [(s, side, top) for s in cuts]
              + [(L - JOINT, side, top), (L, *ends)], DRAINS)
    else:
        _skin(P, [(0.0, side, top), (L, side, top)])
    for sx in (1, -1):                           # a marker on each side near the top, read from both directions
        x = nj_half(0.745)
        P.plate([(sx * x, 0.70, -L / 2), (sx * (x + 0.07), 0.70, -L / 2), (sx * (x + 0.07), 0.79, -L / 2),
                 (sx * (x - 0.004), 0.79, -L / 2)], 'ReflectorAmber', 'fit')
    return P, extras


def median_barrier_taper(lod):
    P, L = Parts(lod), BARRIER_L
    h_at = lambda s: NJ_H - (NJ_H - TAPER_END_H) * s / L
    brk = L * (NJ_H - NJ_SIDE[2][1]) / (NJ_H - TAPER_END_H)       # where the top comes down to the slope break

    def line(s, c=0.0):
        h = h_at(s)
        side = [(x, y) if y <= h else (nj_half(h), h) for x, y in NJ_SIDE]
        top = [side[-1], (-side[-1][0], h)]
        return (s, *_chamfer(side, top, c)) if c else (s, side, top)
    if P.far:
        ends = [(s, [NJ_SIDE[0], (nj_half(h_at(s)), h_at(s))]) for s in (0.0, L)]
        _skin(P, [(s, side, [side[-1], (-side[-1][0], side[-1][1])]) for s, side in ends], caps=(False, True))
    elif P.hero:
        c, h = DRAINS[0]
        _skin(P, [line(0.0, JOINT), line(JOINT), line(c - h), line(c + h), line(brk), line(L)], DRAINS[:1])
    else:
        _skin(P, [line(0.0), line(brk), line(L)])
    return P, dict(kind='module', L=L, H=NJ_H, W=0.61, end_h=TAPER_END_H, smooth=20)


# ---------------------------------------------------------------- W-beam guardrail
GR_SPACING = 1.905
GR_TOP = 0.787
GR_MID = GR_TOP - 0.156
GR_FACE = -0.464            # x of the rail's traffic face (the post's centre is x = 0; traffic is on the -x side)
RAIL_T = 0.0027
_W = [(-0.156, 0.070), (-0.150, 0.052), (-0.137, 0.027), (-0.122, 0.010), (-0.108, 0.002), (-0.097, 0.0),
      (-0.086, 0.002), (-0.072, 0.010), (-0.055, 0.030), (-0.038, 0.055), (-0.024, 0.074), (-0.012, 0.083),
      (0.0, 0.083)]
W_SECTION = _W + [(-y, d) for y, d in reversed(_W[:-1])]       # (height about the rail's middle, depth behind the face)
W_DEV = [0.0]
for (_y0, _d0), (_y1, _d1) in zip(W_SECTION, W_SECTION[1:]):
    W_DEV.append(W_DEV[-1] + math.hypot(_y1 - _y0, _d1 - _d0))
RAIL = REGIONS['Rail']
RAIL.vm = W_DEV[-1]                               # the Rail strip is the W developed, edge to edge
SPLICE_S = 0.054                                  # splice bolts: this far from a module end, at these heights
SPLICE_Y = (-0.127, -0.048, 0.048, 0.127)
LAP = 0.159                                       # where the lapped rail's end shows (painted)


def rail_d(y):
    return _on([p[0] for p in W_SECTION], [p[1] for p in W_SECTION], y)


def rail_v(y):
    return _on([p[0] for p in W_SECTION], W_DEV, y)


def _rail(P, z0, z1):
    sec = [(-0.156, 0.0), (0.156, 0.0)] if P.far else W_SECTION if P.hero else W_SECTION[::2]
    uvs = [[RAIL.at(-z, rail_v(y)) for y, _ in sec] for z in (z0, z1)]
    for t, sx in ((0.0, -1), (RAIL_T, 1)):
        P.grid([[(GR_FACE + d + t, GR_MID + y, z) for y, d in sec] for z in (z0, z1)], 'Rail', uvs, (sx, 0, 0),
               smooth=60)
    for (y, d), sy in () if P.far else ((sec[0], -1), (sec[-1], 1)):
        P.face([(GR_FACE + d + t, GR_MID + y, z) for t, z in ((0, z0), (RAIL_T, z0), (RAIL_T, z1), (0, z1))], 'Rail',
               lambda p: RAIL.at(-p.z, rail_v(y) - sy * (p.x - GR_FACE - d)), (0, sy, 0))


def _rail_bolt(P, s, y, r=0.016):
    """A button head on the rail's traffic face, s along the module, y about the rail's middle."""
    e = 0.004
    n = Vector((-2 * e, rail_d(y + e) - rail_d(y - e), 0))
    P.bolt((GR_FACE + rail_d(y), GR_MID + y, -s), n, r, 0.007, top=0.5)


def _post(P, z, wood=False):
    mat, front = ('Wood', -0.095) if wood else ('Galvanized', -0.076)
    block = (GR_FACE + 0.103, GR_MID - 0.178, z - 0.076), (front, GR_MID + 0.178, z + 0.076)    # 20 mm clear of the
    #                                                  valley's back, so the two never fight for the same depth
    if P.far:
        return P.box((front, 0, z - 0.05), (-front, 0.80, z + 0.05), mat, caps=(False, True))
    if wood:
        P.box((-0.095, 0, z - 0.07), (0.095, 0.80, z + 0.07), 'Wood', caps=(False, True), chamfer=0.01 * P.hero)
    else:
        P.prism_y([(x, z + w) for x, w in i_section(0.150, 0.100, 0.008, 0.006)], 0.0, 0.80, mat, caps=(False, True))
    if not P.hero:
        return P.box(*block, 'Wood')
    (x0, y0, z0), (x1, y1, z1), c = *block, 0.012          # the blockout, its long edges chamfered
    P.prism_y([(x0 + c, z0), (x1 - c, z0), (x1, z0 + c), (x1, z1 - c), (x1 - c, z1), (x0 + c, z1), (x0, z1 - c),
               (x0, z0 + c)], y0, y1, 'Wood')
    _rail_bolt(P, -z, 0.0, 0.018)
    P.bolt((0.075, GR_MID, z), (1, 0, 0), 0.015, 0.014)


def _tab(P, z):
    """The reflector tab in the rail's valley, read by oncoming traffic."""
    a, b = GR_FACE + 0.012, GR_FACE + 0.078
    P.plate([(a, GR_MID - 0.058, z), (b, GR_MID - 0.020, z), (b, GR_MID + 0.020, z), (a, GR_MID + 0.058, z)],
            'Reflector', 'fit', 'Galvanized')


def guardrail(lod):
    P, L = Parts(lod), GR_SPACING
    _rail(P, 0.0, -L)
    _post(P, -L / 2)
    if not P.far:
        _tab(P, -L / 2 + 0.04)
    if P.hero:
        for s in (SPLICE_S, L - SPLICE_S):
            for y in SPLICE_Y:
                _rail_bolt(P, s, y)
    return P, dict(kind='module', L=L, H=GR_MID + 0.178, face_x=GR_FACE, traffic_side='-x', rail_mid_y=GR_MID,
                   smooth=60)


def guardrail_terminal(lod):
    P, L, head = Parts(lod), 2 * GR_SPACING, 0.55
    posts = (-GR_SPACING / 2, -GR_SPACING * 1.5)
    xa, xb, ya, yb = GR_FACE - 0.18, GR_FACE + 0.19, 0.28, 0.97           # the face plate
    face = planar('Hazard', (xa, ya, 0), (1, 0, 0), UP, xb - xa, yb - ya)
    extras = dict(kind='module', L=L, H=0.97, face_x=GR_FACE, traffic_side='-x', rail_mid_y=GR_MID,
                  note='approach end: chain it first, the head at z = 0 faces oncoming traffic (+Z)', smooth=60)
    _rail(P, -head + 0.05, -L)
    for z in posts:
        _post(P, z, wood=True)
    plate, zf = [(xa, ya), (xb, ya), (xb, yb), (xa, yb)], -0.005 * P.hero      # the bolt heads end at z = 0
    if P.far:
        P.prism(plate, 0.0, -head, 'Galvanized', (True, False), ('Hazard', 'Galvanized'), cap_uv=(face, None))
        return P, extras
    P.prism(plate, zf, -0.012, 'PaintYellow', cap_mats=('Hazard', 'Galvanized'), cap_uv=(face, None))
    box = lambda x0, x1, y0, y1: [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    full, chute = box(GR_FACE - 0.16, GR_FACE + 0.17, 0.30, 0.95), box(GR_FACE - 0.05, GR_FACE + 0.10, 0.42, 0.84)
    if not P.hero:
        P.prism(full, -0.012, -head, 'Galvanized')
        P.prism(chute, -head, -head - 0.30, 'Galvanized')
        P.box((-0.05, 0.0, posts[1]), (0.05, 0.10, posts[0]), 'SteelDark')
        return P, extras
    # the head: a welded box that narrows to the chute the rail feeds through, with ribs
    P.loft([[(x, y, z) for x, y in sec] for z, sec in ((-0.012, full), (-0.26, full), (-head, chute))], 'Galvanized',
           (False, True))
    for y in (0.42, 0.84):                       # the chute's guide plates, above and below the rail
        P.box((GR_FACE - 0.05, y - 0.006, -head - 0.30), (GR_FACE + 0.10, y + 0.006, -head), 'Galvanized')
    for x in (GR_FACE - 0.05, GR_FACE + 0.10):   # ribs from the box's corners back along the guide plates
        for outer, inner in ((0.30, 0.414), (0.95, 0.846)):
            P.plate([(x, outer, -0.26), (x, inner, -0.26), (x, inner, -head - 0.28)], 'Galvanized')
    for x in (xa + 0.035, xb - 0.035):           # the face plate's bolts
        for y in (ya + 0.04, yb - 0.04):
            P.bolt((x, y, zf), (0, 0, 1), 0.012, 0.005)
    # breakaway posts stand in steel sleeves tied by a ground strut; the cable anchors the rail to the first
    for z in posts:
        P.box((-0.11, 0, z - 0.085), (0.11, 0.07, z + 0.085), 'Galvanized', caps=(False, True))
    P.box((-0.05, 0.0, posts[1]), (0.05, 0.10, posts[0]), 'SteelDark')
    P.box((-0.07, 0.07, posts[0] + 0.07), (0.07, 0.26, posts[0] + 0.086), 'Galvanized')        # bearing plate
    P.box((GR_FACE + 0.09, GR_MID - 0.06, -2.25), (GR_FACE + 0.13, GR_MID + 0.06, -1.95), 'Galvanized')
    P.tube((GR_FACE + 0.11, GR_MID, -1.97), (0.0, 0.16, posts[0] + 0.086), 0.011, 'SteelDark', n=5, caps=(False, False))
    for y in SPLICE_Y:
        _rail_bolt(P, L - SPLICE_S, y)
        _rail_bolt(P, GR_SPACING - SPLICE_S, y)
        _rail_bolt(P, GR_SPACING + SPLICE_S, y)
    return P, extras


# ---------------------------------------------------------------- overhead sign structures
TRUSS_L = 3.0
TRUSS_D = 1.22                 # front to back
TRUSS_Y0, TRUSS_Y1 = 6.10, 7.60
CHORD_R, WEB_R = 0.084, 0.045
PANEL_BACK_Z = 0.76            # a panel's back, with its origin under the truss centre line
PANEL_FACE_Z = 0.79
EXTRUSION = 0.305              # a sign panel is stacked from extrusions this tall


def _box_truss(P, x_of, s0, s1, bays, verticals_at_end=False, inset=0.0):
    """A four-chord truss along a line: x_of(s, a, y) maps a distance along it to points; s0 -> s1. The web is
    kept `inset` inside the ends (so a module's members stay within its length)."""
    half = TRUSS_D / 2
    corners = [(-half, TRUSS_Y0), (half, TRUSS_Y0), (half, TRUSS_Y1), (-half, TRUSS_Y1)]
    nc, nw = (4, 0) if P.far else (12, 8) if P.hero else (8, 5)
    at = lambda s, c: Vector(x_of(s, *c))
    for c in corners:
        P.tube(at(s0, c), at(s1, c), CHORD_R, 'Galvanized', n=nc, caps=(False, False))
    faces = [(0, 1), (1, 2), (2, 3), (3, 0)]
    w0, step = s0 + inset, (s1 - s0 - 2 * inset) / bays
    stations = [w0 + b * step for b in range(bays + (1 if verticals_at_end else 0))]
    diagonals = [(w0 + b * step, w0 + (b + 1) * step, k, (i, j) if (b + k) % 2 == 0 else (j, i))
                 for b in range(bays) for k, (i, j) in enumerate(faces)]
    if P.far:                                    # the web of the two upright faces as flat strips, seen from outside
        for s, t, k, (i, j) in diagonals:
            if k % 2:
                a, b = at(s, corners[i]), at(t, corners[j])
                out = at(s, (corners[k][0] * 2, corners[k][1])) - at(s, corners[k])
                w = out.cross(b - a).normalized() * WEB_R
                P.face([a - w, a + w, b + w, b - w], 'Galvanized', toward=out)
        return
    for s in stations:
        for i, j in faces:
            P.tube(at(s, corners[i]), at(s, corners[j]), WEB_R, 'Galvanized', n=nw, caps=(False, False))
            if P.hero:                           # gusset plates where the web meets the chords
                run = (at(s + 1, corners[i]) - at(s, corners[i])).normalized()
                for a, b in ((i, j), (j, i)):
                    c, f = at(s, corners[a]), (at(s, corners[b]) - at(s, corners[a])).normalized()
                    lo, hi = max(s0 - s, -0.15), min(s1 - s, 0.15)
                    P.plate([c + f * CHORD_R * 0.8 + run * lo, c + f * CHORD_R * 0.8 + run * hi,
                             c + f * (CHORD_R + 0.14) + run * hi * 0.5, c + f * (CHORD_R + 0.14) + run * lo * 0.5],
                            'Galvanized')
    for s, t, k, (i, j) in diagonals:
        P.tube(at(s, corners[i]), at(t, corners[j]), WEB_R, 'Galvanized', n=nw, caps=(False, False))


def gantry_truss(lod):
    P = Parts(lod)
    _box_truss(P, lambda s, a, y: (a, y, -s), 0.0, TRUSS_L, 2, inset=0.06)
    if P.hero:                                   # coupling sleeves where one module's chords meet the next
        for a in (-TRUSS_D / 2, TRUSS_D / 2):
            for y in (TRUSS_Y0, TRUSS_Y1):
                for z in (0.0, -TRUSS_L + 0.05):
                    P.tube((a, y, z), (a, y, z - 0.05), CHORD_R + 0.018, 'Galvanized', n=12)
    return P, dict(kind='span', L=TRUSS_L, H=TRUSS_Y1 + CHORD_R, depth=TRUSS_D, bottom_y=TRUSS_Y0 - CHORD_R,
                   note='runs z 0 -> -L; turn it -90 deg about Y to span +X from one tower centre to the other; '
                        'the span must be a whole number of modules',
                   smooth=50)


def _pedestal(P, c, r, h):
    """A round concrete footing, its top edge chamfered."""
    if P.far:
        return P.lathe([(r, 0.0), (r, h)], 'Concrete', 4, c, caps=(False, False))
    c2 = 0.03 * P.hero
    P.lathe([(r, 0.0), (r, h - c2), (r - c2, h)], 'Concrete', 20 if P.hero else 12, c)


def _foot(P, c, y, leg_r, half, t, ring=0):
    """A base plate on a footing: `ring` anchor bolts round the leg with stiffeners between them, or one bolt in
    each corner of a square plate (hero); a plain plate otherwise; nothing at 'far'."""
    x, z = c
    if P.far:
        return
    if not P.hero:
        return P.box((x - half, y, z - half), (x + half, y + t, z + half), 'Galvanized')
    spots = ([(math.cos(a), math.sin(a)) for a in (2 * math.pi * (k + 0.5) / ring for k in range(ring))] if ring
             else [(sx * 1.06, sz * 1.06) for sx in (-1, 1) for sz in (-1, 1)])
    plate = regular(8, half / math.cos(math.pi / 8), x, z, math.pi / 8) if ring else rounded(2 * half, 2 * half, 0.03,
                                                                                            x, z, 1)
    P.prism_y(plate, y, y + t, 'Galvanized', chamfer=0.006)
    reach = (leg_r + half) / 2 if ring else half * 0.78
    for a, b in spots:
        p = Vector((x + a * reach, y + t, z + b * reach))
        P.bolt(p, UP, 0.034, 0.028, top=0.85)
        P.tube(p + Vector((0, 0.028, 0)), p + Vector((0, 0.075, 0)), 0.017, 'Galvanized', n=5, caps=(False, True))
    for k in range(ring):                        # stiffeners between the bolts
        a = 2 * math.pi * k / ring
        d = Vector((math.cos(a), 0, math.sin(a)))
        o = Vector((x, y + t, z))
        P.plate([o + d * leg_r * 0.97, o + d * half * 0.96, o + d * leg_r * 0.97 + Vector((0, 0.22, 0))], 'Galvanized')


def gantry_tower(lod):
    P = Parts(lod)
    half, top, ped = TRUSS_D / 2, TRUSS_Y1 + 0.15, 0.6
    nl, nw = (4, 0) if P.far else (16, 8) if P.hero else (12, 6)
    for z in (-half, half):
        _pedestal(P, (0, z), 0.38, ped)
        _foot(P, (0, z), ped, 0.137, 0.25, 0.04, ring=8)
        P.tube((0, ped + 0.04 * (not P.far), z), (0, top + 0.02 * P.far, z), 0.137, 'Galvanized', n=nl,
               caps=(False, P.far))
        if not P.far:
            P.box((-0.16, top, z - 0.16), (0.16, top + 0.02, z + 0.16), 'Galvanized')
    extras = dict(kind='free', H=top + 0.02, truss_bottom_y=TRUSS_Y0, truss_top_y=TRUSS_Y1, truss_depth=TRUSS_D,
                  note='legs along Z; a truss starts at the tower centre (x = 0) and spans along +-X', smooth=50)
    if P.far:
        return P, extras
    levels = [1.6, 3.1, 4.6, TRUSS_Y0, TRUSS_Y1]
    for y in levels:
        P.tube((0, y, -half), (0, y, half), 0.057, 'Galvanized', n=nw, caps=(False, False))
    for k, (y0, y1) in enumerate(zip(levels, levels[1:])):
        s = 1 if k % 2 == 0 else -1
        P.tube((0, y0, -half * s), (0, y1, half * s), 0.057, 'Galvanized', n=nw, caps=(False, False))
    if P.hero:
        for z in (-half, half):
            s = -1 if z > 0 else 1
            for y in levels[:3]:                 # gussets under the lacing, saddles where the truss chords land
                P.plate([(0, y - 0.20, z + s * 0.12), (0, y + 0.20, z + s * 0.12), (0, y + 0.10, z + s * 0.30),
                         (0, y - 0.10, z + s * 0.30)], 'Galvanized')
            for y in (TRUSS_Y0, TRUSS_Y1):
                P.box((-0.17, y - 0.12, z - 0.17), (0.17, y + 0.12, z + 0.17), 'Galvanized', chamfer=0.01)
    return P, extras


def _back_bands(P, w, b, h, z):
    """A sign panel's back: one face per aluminium extrusion, so each takes the SignBack strip once."""
    n, sb = round(h / EXTRUSION), REGIONS['SignBack']
    for k in range(n):
        y0, y1 = b + h * k / n, b + h * (k + 1) / n
        P.face([(w / 2, y0, z), (-w / 2, y0, z), (-w / 2, y1, z), (w / 2, y1, z)], 'SignBack',
               lambda p: sb.at(w / 2 - p.x, (p.y - y0) * EXTRUSION / (y1 - y0)), (0, 0, -1))


def _panel(lod, w, h):
    P = Parts(lod)
    b = max(TRUSS_Y0 + (TRUSS_Y1 - TRUSS_Y0) / 2 - h / 2, 5.32)
    rect = [(-w / 2, b), (w / 2, b), (w / 2, b + h), (-w / 2, b + h)]
    r, f = 0.03, PANEL_FACE_Z + 0.008               # the edge trim, a little proud of the face
    zc = TRUSS_D / 2 + CHORD_R - 0.01               # the back of the beams, on the truss's front chords
    extras = dict(kind='mounted', W=w, H=b + h, panel_h=h, bottom_y=b, face_z=f, border=r,
                  note='origin on the ground under the truss centre line; face +Z; UV 0..1 over the whole face',
                  smooth=30)
    faces = dict(cap_mats=('SignFace', 'SignBack'), cap_uv=('unit', None))
    if P.far:
        P.prism(rect, f, zc, 'SignBack', **faces)
        return P, extras
    P.prism(rect, PANEL_FACE_Z, PANEL_BACK_Z, 'SignBack', (True, not P.hero), **faces)
    if P.hero:
        _back_bands(P, w, b, h, PANEL_BACK_Z)
    P.box((-w / 2, b, PANEL_FACE_Z), (w / 2, b + r, f), 'SignBack')
    P.box((-w / 2, b + h - r, PANEL_FACE_Z), (w / 2, b + h, f), 'SignBack')
    P.box((-w / 2, b + r, PANEL_FACE_Z), (-w / 2 + r, b + h - r, f), 'SignBack')
    P.box((w / 2 - r, b + r, PANEL_FACE_Z), (w / 2, b + h - r, f), 'SignBack')
    for x in ((-w * 3 / 8, -w / 8, w / 8, w * 3 / 8) if w > 4 else (-w / 4, w / 4)):     # beams onto the chords
        if P.hero:
            P.prism_y([(x + c, (zc + PANEL_BACK_Z) / 2 + a) for a, c in i_section(PANEL_BACK_Z - zc, 0.10, 0.008, 0.006)],
                      b, b + h, 'Galvanized')
        else:
            P.box((x - 0.05, b, zc), (x + 0.05, b + h, PANEL_BACK_Z), 'Galvanized')
    return P, extras


def gantry_panel_large(lod):
    return _panel(lod, 4.88, 3.05)


def gantry_panel_small(lod):
    return _panel(lod, 3.05, 1.83)


def _handhole(P, y, r, w=0.11, h=0.20):
    """A bolted cover on a pole's +Z side."""
    P.prism(rounded(w, h, 0.03, 0.0, y, 2), r + 0.008, r - 0.03, 'Galvanized', (True, False))
    for dy in (-h / 2 + 0.03, h / 2 - 0.03):
        P.bolt((0, y + dy, r + 0.008), (0, 0, 1), 0.008, 0.004)


def gantry_cantilever(lod, reach=7.6):
    P = Parts(lod)
    top = TRUSS_Y1 + 0.3
    _pedestal(P, (0, 0), 0.45, 0.6)
    _foot(P, (0, 0), 0.6, 0.254, 0.35, 0.04, ring=8)
    P.tube((0, 0.6 + 0.04 * (not P.far), 0), (0, top, 0), 0.254, 'Galvanized', n=4 if P.far else 20 if P.hero else 12,
           caps=(False, True))
    _box_truss(P, lambda s, a, y: (-s, y, a), 0.28, reach, 5, verticals_at_end=True)
    if not P.far:
        P.box((-0.30, TRUSS_Y0 - 0.12, -TRUSS_D / 2 - 0.1), (-0.25, TRUSS_Y1 + 0.12, TRUSS_D / 2 + 0.1), 'Galvanized')
    if P.hero:
        _handhole(P, 1.0, 0.254, 0.14, 0.24)
        for y in (TRUSS_Y0, TRUSS_Y1):           # collars that carry the arm's flange plate
            P.tube((0, y - 0.012, 0), (0, y + 0.012, 0), 0.36, 'Galvanized', n=20, uv='facet', smooth=30)
    return P, dict(kind='free', H=top, reach=reach, truss_bottom_y=TRUSS_Y0, panel_x=[-1.0, -reach + 0.3],
                   note='arm along -X (pole on the right of the road); hang a gantry panel with its origin at '
                        '(x, 0, 0) of this piece, x within panel_x', smooth=50)


# ---------------------------------------------------------------- lighting
MOUNT_H = 13.7
ARM = 4.6
_ARM_Y = Curve([(0.0, 12.45), (1.1, 13.15), (2.4, 13.62), (ARM, 13.86)])


def _arm(P, sgn):
    xs = [0.0, ARM] if P.far else [ARM * k / 9 for k in range(10)] if P.hero else [0.0, 1.1, 2.4, ARM]
    xs = xs[:1] + [0.5 * ARM] + xs[1:] if P.far else xs
    P.sweep([(sgn * x, _ARM_Y(x), 0) for x in xs], 0.05, 'Galvanized', n=3 if P.far else 8 if P.hero else 6,
            caps=(not P.far, not P.far))
    x0, x1 = ARM - 0.15, ARM + 0.75
    if P.hero:                                   # the head: a flat housing from the tenon out to a rounded tip
        sec = lambda x, hz, y0, y1: [(sgn * x, y, z) for y, z in ((y0, -hz), (y0, hz), (y1, hz * 0.8), (y1, -hz * 0.8))]
        P.loft([sec(x0, 0.06, 13.77, 13.87), sec(x0 + 0.18, 0.17, 13.72, 13.90), sec(x1 - 0.05, 0.17, 13.72, 13.90),
                sec(x1, 0.13, 13.75, 13.87)], 'SteelDark')
    else:                                        # a plain housing; at 'far' its whole underside is the lens
        P.box((min(sgn * x0, sgn * x1), 13.72, -0.17), (max(sgn * x0, sgn * x1), 13.90, 0.17), 'SteelDark',
              cap_mats=('Lamp' if P.far else 'SteelDark', 'SteelDark'))
    if not P.far:
        a, b = sorted((sgn * (x0 + 0.2 * P.hero + 0.05), sgn * (x1 - 0.05 - 0.03 * P.hero)))
        P.box((a, MOUNT_H, -0.14), (b, 13.72, 0.14), 'Lamp', caps=(True, False))   # the lens, downwards
    return [sgn * (ARM + 0.3), MOUNT_H, 0.0]


def _pole(P):
    _pedestal(P, (0, 0), 0.30, 0.3)
    _foot(P, (0, 0), 0.3, 0.125, 0.2, 0.03)
    P.tube((0, 0.3 + 0.03 * (not P.far), 0), (0, 13.0, 0), 0.125, 'Galvanized', n=4 if P.far else 16 if P.hero else 10,
           r1=0.075, caps=(False, True))
    if P.hero:
        _handhole(P, 0.72, 0.122)
        P.tube((0, 12.33, 0), (0, 12.57, 0), 0.10, 'Galvanized', n=12)          # the arm's clamp


def light_single(lod):
    P = Parts(lod)
    _pole(P)
    head = _arm(P, -1)
    return P, dict(kind='free', H=13.9, lamp_heads=[head], note='arm along -X: stand it on the right of the road',
                   smooth=50)


def light_twin(lod):
    P = Parts(lod)
    _pole(P)
    heads = [_arm(P, -1), _arm(P, 1)]
    return P, dict(kind='free', H=13.9, lamp_heads=heads, note='for the median: one arm over each carriageway',
                   smooth=50)


# ---------------------------------------------------------------- ground-mounted signs
SIGN_BOTTOM = 2.13
PLATE = 0.006


def _face(P, outline, z, bands=None):
    """A sign plate: the face the engine paints (uv 0..1) in front, bare aluminium behind."""
    if P.far:
        P.face([(x, y, z + PLATE) for x, y in outline], 'SignFace', 'unit', (0, 0, 1))
        return P.face([(x, y, z) for x, y in outline], 'SignBack', toward=(0, 0, -1))
    P.prism(outline, z + PLATE, z, 'SignBack', (True, not bands), ('SignFace', 'SignBack'), cap_uv=('unit', None))
    if bands:
        _back_bands(P, *bands, z)


def _single(lod, outline, shape, hero_outline=None):
    P = Parts(lod)
    top = max(y for _, y in outline)
    xs = [x for x, _ in outline]
    P.box((-0.032, 0, -0.032), (0.032, top - 0.08, 0.032), 'Post', caps=(False, not P.far))
    _face(P, hero_outline if P.hero and hero_outline else outline, 0.034)
    if P.hero:
        P.box((-0.039, 0, -0.039), (0.039, 0.11, 0.039), 'Galvanized', caps=(False, True))      # the anchor sleeve
        P.bolt((0.039, 0.07, 0), (1, 0, 0), 0.010, 0.006)
        P.bolt((-0.039, 0.07, 0), (-1, 0, 0), 0.010, 0.008)
        mid = (SIGN_BOTTOM + top) / 2
        for y in (mid - 0.25, mid + 0.25):       # the two bolts through the plate and the post
            P.bolt((0, y, 0.034 + PLATE), (0, 0, 1), 0.011, 0.005)
            P.bolt((0, y, -0.032), (0, 0, -1), 0.010, 0.008)
    return P, dict(kind='free', H=top, W=max(xs) - min(xs), shape=shape, bottom_y=SIGN_BOTTOM,
                   face_z=0.034 + PLATE, note='face +Z; UV 0..1 over the face bounding box', smooth=30)


def sign_rect(lod):
    w, h = 0.762, 0.914
    return _single(lod, [(-w / 2, SIGN_BOTTOM), (w / 2, SIGN_BOTTOM), (w / 2, SIGN_BOTTOM + h), (-w / 2, SIGN_BOTTOM + h)],
                   'rectangle', rounded(w, h, 0.04, 0.0, SIGN_BOTTOM + h / 2))


def sign_diamond(lod):
    d = 0.914 * math.sqrt(2) / 2
    c, k = SIGN_BOTTOM + d, math.sqrt(0.5)
    return _single(lod, [(0, c - d), (d, c), (0, c + d), (-d, c)], 'diamond',
                   [((x - y) * k, c + (x + y) * k) for x, y in rounded(0.914, 0.914, 0.035)])


def sign_octagon(lod):
    r = 0.457 / math.cos(math.pi / 8)
    return _single(lod, regular(8, r, 0, SIGN_BOTTOM + 0.457, math.pi / 8), 'octagon')


def _double(lod, w, h, post_x, shape):
    P = Parts(lod)
    top = SIGN_BOTTOM + h
    for x in (-post_x, post_x):
        sec = [(x + a, b) for a, b in i_section(0.15, 0.10, 0.008, 0.006)]
        if P.far:                                # as wide as the slip base on the ground, thin where the plate begins
            y = SIGN_BOTTOM + 0.05
            P.loft([[(x + a, 0, b) for a, b in regular(4, 0.14)],
                    [(x + 0.07, y, 0), (x, y, 0.045), (x - 0.07, y, 0), (x, y, -0.045)]], 'Galvanized', (False, False))
        elif not P.hero:
            P.box((x - 0.14, 0, -0.14), (x + 0.14, 0.08, 0.14), 'SteelDark')        # slip base
            P.prism_y(sec, 0.08, top - 0.05, 'Galvanized')
        else:                                    # the slip base: a stub in the ground, two plates clamped by bolts
            P.prism_y(sec, 0.0, 0.05, 'Galvanized', caps=(False, False))
            for y in (0.05, 0.08):
                P.prism_y(regular(8, 0.14 / math.cos(math.pi / 8), x, 0, math.pi / 8), y, y + 0.026, 'Galvanized',
                          chamfer=0.004)
            for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                P.bolt((x + a * 0.085, 0.106, b * 0.085), UP, 0.016, 0.012)
                P.bolt((x + a * 0.085, 0.05, b * 0.085), (0, -1, 0), 0.016, 0.014)
            P.prism_y(sec, 0.106, top - 0.05, 'Galvanized', caps=(False, True))
            for sx in (-1, 1):                   # hinge plates under the sign, where the post lets go
                P.box((x + sx * 0.075 - 0.004, SIGN_BOTTOM - 0.24, -0.04), (x + sx * 0.075 + 0.004, SIGN_BOTTOM - 0.08, 0.04),
                      'Galvanized')
                for y in (SIGN_BOTTOM - 0.20, SIGN_BOTTOM - 0.12):
                    P.bolt((x + sx * 0.079, y, 0), (sx, 0, 0), 0.011, 0.007)
    _face(P, [(-w / 2, SIGN_BOTTOM), (w / 2, SIGN_BOTTOM), (w / 2, top), (-w / 2, top)], 0.052,
          (w, SIGN_BOTTOM, h) if P.hero else None)
    return P, dict(kind='free', H=top, W=w, shape=shape, bottom_y=SIGN_BOTTOM, face_z=0.052 + PLATE,
                   note='face +Z; UV 0..1 over the face', smooth=30)


def sign_wide(lod):
    return _double(lod, 3.05, 1.52, 0.95, 'guide')


def sign_gore(lod):
    return _double(lod, 1.83, 1.52, 0.55, 'exit-gore')


# ---------------------------------------------------------------- gore barrel, delineator
BARREL_RIBS = (0.27, 0.54)          # the body's moulded grooves (heights; painted on the Barrel strip too)


def impact_barrel(lod):
    P = Parts(lod)
    extras = dict(kind='free', H=0.94, D=0.94, mass_kg=640, knockable=True,
                  note='sand modules range 90 to 950 kg: front row light, back row heavy', smooth=50)
    if P.hero:
        body = [(0.440, 0.0)]
        for y in BARREL_RIBS:
            body += [(0.447, y - 0.02), (0.439, y), (0.447, y + 0.02)]
        P.lathe(body + [(0.455, 0.86)], 'Barrel', 24, caps=(True, False))
        P.lathe([(0.470, 0.82), (0.470, 0.895), (0.452, 0.912), (0.30, 0.932), (0.10, 0.94)], 'SteelDark', 24, caps=(True, True))
    elif P.far:
        P.lathe([(0.440, 0.0), (0.455, 0.82)], 'Barrel', 8, caps=(False, False))
        P.lathe([(0.470, 0.82), (0.470, 0.94)], 'SteelDark', 8)
    else:
        P.lathe([(0.440, 0.0), (0.455, 0.86)], 'Barrel', 12, caps=(True, False))
        P.lathe([(0.470, 0.82), (0.470, 0.90), (0.30, 0.94)], 'SteelDark', 12, caps=(True, True))
    return P, extras


def delineator(lod):
    P = Parts(lod)
    extras = dict(kind='free', H=1.22, reflector_y=1.08, note='reflector faces +Z', smooth=50)
    tape = lambda z: P.face([(-0.038, 0.98, z), (0.038, 0.98, z), (0.038, 1.18, z), (-0.038, 1.18, z)], 'Reflector',
                            'fit')
    if P.far:
        return None, extras
    if not P.hero:
        P.tube((0, 0, 0), (0, 0.08, 0), 0.06, 'SteelDark', caps=(False, True))
        P.tube((0, 0.08, 0), (0, 1.22, 0), 0.04, 'Plastic', n=6)
        tape(0.041)
        return P, extras
    P.lathe([(0.06, 0.0), (0.06, 0.025), (0.046, 0.06), (0.042, 0.08)], 'SteelDark', 10)
    oval = lambda y, rx, rz: [(rx * a, y, rz * b) for a, b in regular(10, 1.0)]      # a tube pressed flat at the top
    P.loft([oval(0.08, 0.04, 0.04), oval(0.90, 0.04, 0.04), oval(0.97, 0.046, 0.016), oval(1.20, 0.046, 0.016),
            oval(1.22, 0.03, 0.010)], 'Plastic', (False, True), uv='wrap', smooth=75)
    tape(0.0175)
    for x in (-0.035, 0.035):
        P.bolt((x, 0.025, 0.035), UP, 0.010, 0.006, 'Galvanized')
    return P, extras


# ---------------------------------------------------------------- noise wall
WALL_L, WALL_H = 6.10, 4.88
WALL_PANELS = 4                      # stacked precast panels (the Wall strip is one of them)
WALL_POST = 0.31


def noise_wall(lod):
    P = Parts(lod)
    pz, wall, top = -WALL_POST / 2, REGIONS['Wall'], WALL_H + 0.12
    g, ph = 0.012 * P.hero, WALL_H / WALL_PANELS                 # the joint between panels is a shallow groove
    for k in range(WALL_PANELS):
        y0 = k * ph
        ys = [(y0, g), (y0 + g, 0.0), (y0 + ph - g, 0.0), (y0 + ph, g)] if g else [(y0, 0.0), (y0 + ph, 0.0)]
        for sx in (1, -1):
            P.grid([[(sx * (0.10 - d), y, z) for y, d in ys] for z in (pz, -WALL_L)], 'Wall',
                   lambda p: wall.at(-p.z - WALL_POST, p.y - y0), (sx, 0, 0))
    if P.far:                                    # the post is its two flanges, the coping the panels' top
        for sx in (1, -1):
            x = sx * WALL_POST / 2
            P.face([(x, 0, 0), (x, 0, -WALL_POST), (x, top, -WALL_POST), (x, top, 0)], 'Galvanized', toward=(sx, 0, 0))
        P.face([(-0.10, WALL_H, pz), (0.10, WALL_H, pz), (0.10, WALL_H, -WALL_L), (-0.10, WALL_H, -WALL_L)], 'Concrete',
               toward=UP)
    else:
        P.prism_y([(a, pz + b) for a, b in i_section(WALL_POST, WALL_POST, 0.018, 0.011)], 0.0, top, 'Galvanized',
                  caps=(False, True))
        P.face([(-0.10, 0, -WALL_L), (0.10, 0, -WALL_L), (0.10, WALL_H, -WALL_L), (-0.10, WALL_H, -WALL_L)], 'Concrete',
               toward=(0, 0, -1))
        c = 0.025 * P.hero                       # the coping
        P.prism([(-0.15, WALL_H), (0.15, WALL_H), (0.15, WALL_H + 0.10 - c), (0.15 - c, WALL_H + 0.10),
                 (-0.15 + c, WALL_H + 0.10), (-0.15, WALL_H + 0.10 - c)], -WALL_POST, -WALL_L, 'Concrete')
    return P, dict(kind='module', L=WALL_L, H=top, thick=0.20,
                   note='a post at the start (z 0 .. -0.31); the last module of a run needs one more post', smooth=30)


# name, builder, triangle budgets (hero, mid, far)
PIECES = [
    ('median-barrier', median_barrier, (1500, 60, 8)),
    ('median-barrier-taper', median_barrier_taper, (1500, 120, 12)),
    ('guardrail', guardrail, (1500, 200, 16)),
    ('guardrail-terminal', guardrail_terminal, (1500, 260, 40)),
    ('gantry-tower', gantry_tower, (5000, 450, 40)),
    ('gantry-truss', gantry_truss, (5000, 300, 56)),
    ('gantry-panel-large', gantry_panel_large, (1500, 120, 12)),
    ('gantry-panel-small', gantry_panel_small, (1500, 120, 12)),
    ('gantry-cantilever', gantry_cantilever, (5000, 800, 80)),
    ('light-single', light_single, (1500, 260, 48)),
    ('light-twin', light_twin, (1500, 380, 72)),
    ('sign-rect', sign_rect, (1500, 40, 12)),
    ('sign-diamond', sign_diamond, (1500, 40, 12)),
    ('sign-octagon', sign_octagon, (1500, 60, 24)),
    ('sign-wide', sign_wide, (1500, 150, 24)),
    ('sign-gore', sign_gore, (1500, 150, 24)),
    ('impact-barrel', impact_barrel, (1500, 130, 40)),
    ('delineator', delineator, (1500, 80, 0)),
    ('noise-wall', noise_wall, (1500, 110, 24)),
]
