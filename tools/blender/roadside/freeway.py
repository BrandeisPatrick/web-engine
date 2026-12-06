"""Set A, the freeway: base models (blockout) of the roadside kit. Game frame (geo.py): x right, y up, the road runs
towards -Z. Every builder returns (Parts, extras).

| Figure | Value | Source / rule of thumb |
|---|---|---|
| Concrete barrier | New Jersey safety shape: 0.813 tall, base 0.610, top 0.152; 76 mm vertical reveal, 55 deg face to 330 mm, 84 deg face above | AASHTO Roadside Design Guide ch. 6 (32 in NJ shape: 3 in reveal, 10 in at 55 deg, 19 in at 84 deg) |
| Barrier module, end taper | 3.0 m; the taper's top slopes from 0.813 to 0.20 over 3.0 m | brief (precast segments are 3 to 6 m); sloped end, Georgia DOT style |
| W-beam rail | 312 wide x 83 deep, top at 0.787 (MGS 31 in); drawn 4 mm thick (12 ga is 2.7) | AASHTO M180; Midwest Guardrail System |
| Guardrail post | W6x9 steel, 150 x 100, spacing 1.905; top at 0.80 | MGS, 6 ft 3 in spacing |
| Blockout | 305 deep x 356 tall x 152 wide, wood | MGS 12 in blockout |
| End terminal | 3.81 m (two spacings), impact head 0.65 x 0.34 x 0.55 with a yellow face; wood breakaway posts | generic energy-absorbing extruder terminal (no maker's shape) |
| Gantry truss | four-chord box, 1.22 deep x 1.50 high, chords 168 OD, web 89 OD; module 3.0 m; bottom chord 6.10 above the road | common state DOT box truss; clearance >= 5.3 (brief), 17 ft 5.18 MUTCD |
| Gantry tower | two 273 OD legs 1.22 apart, 114 OD lacing, on 0.76 x 0.6 concrete pedestals, 7.75 tall | two-leg ladder tower |
| Panels | large 4.88 x 3.05 (16 x 10 ft), small 3.05 x 1.83 (10 x 6 ft), extruded aluminium; bottom >= 5.3 | MUTCD guide sign sizes |
| Cantilever | 508 OD post 7.9 tall; box arm (same section as the span truss) 7.6 m reach | common single-arm sign structure |
| Lighting | 13.7 m mounting height, 4.6 m arm, tapered round pole 250 -> 150 OD, LED head 0.9 x 0.35 | AASHTO Roadway Lighting: 40 to 50 ft on freeways, 15 ft arms |
| Ground signs | bottom 2.13 (7 ft); single post 64 mm square tube; R 0.76 x 0.91, diamond 0.91, octagon 0.91; two posts: guide 3.05 x 1.52, exit gore 1.83 x 1.52 | MUTCD 2A.18 mounting height, standard sign sizes |
| Impact barrel | 0.91 dia, 0.86 body + 0.08 lid, 640 kg (1400 lb module, back row) | sand-filled crash cushion modules, 200 to 2100 lb |
| Delineator | 1.22 tall (48 in), 80 mm flexible post, 76 x 200 reflector | MUTCD 3F, flexible delineator posts |
| Noise wall | 4.88 tall (16 ft), 200 mm precast panels between HP12 steel posts at 6.10 (20 ft) | FHWA noise barrier design handbook |
"""
import math

from geo import Parts, i_section, regular

# ---------------------------------------------------------------- the median barrier
NJ_H = 0.813
NJ = [(-0.305, 0.0), (0.305, 0.0), (0.305, 0.076), (0.127, 0.330), (0.076, NJ_H),
      (-0.076, NJ_H), (-0.127, 0.330), (-0.305, 0.076)]          # the section, across the barrier
BARRIER_L = 3.0
TAPER_END_H = 0.20


def _nj_half(y):
    pts = [(0.0, 0.305), (0.076, 0.305), (0.330, 0.127), (NJ_H, 0.076)]
    for (y0, w0), (y1, w1) in zip(pts, pts[1:]):
        if y <= y1:
            return w0 + (w1 - w0) * (y - y0) / (y1 - y0)
    return 0.076


def median_barrier():
    P = Parts().prism(NJ, 0.0, -BARRIER_L, 'Concrete')
    return P, dict(kind='module', L=BARRIER_L, H=NJ_H, W=0.61, profile=[list(p) for p in NJ], smooth=20)


def median_barrier_taper(stations=7):
    rings = []
    for k in range(stations):
        s = k / (stations - 1)
        h = NJ_H - (NJ_H - TAPER_END_H) * s
        ring = []
        for x, y in NJ:
            yc = min(y, h)
            ring.append((math.copysign(_nj_half(yc), x) if y > h else x, yc, -s * BARRIER_L))
        rings.append(ring)
    return Parts().loft(rings, 'Concrete'), dict(kind='module', L=BARRIER_L, H=NJ_H, W=0.61, end_h=TAPER_END_H,
                                                 smooth=20)


# ---------------------------------------------------------------- W-beam guardrail
GR_SPACING = 1.905
GR_TOP = 0.787
GR_MID = GR_TOP - 0.156
GR_FACE = -0.464            # x of the rail's traffic face (the post's centre is x = 0; traffic is on the -x side)
_W = [(-0.156, 0.075), (-0.135, 0.040), (-0.110, 0.008), (-0.080, 0.0), (-0.052, 0.010), (-0.028, 0.050), (0.0, 0.083)]
W_SECTION = _W + [(-y, d) for y, d in reversed(_W[:-1])]       # (height about the rail's middle, depth behind the face)


def _rail(P, z0, z1, t=0.004):
    front = [(GR_FACE + d, GR_MID + y) for y, d in W_SECTION]
    back = [(GR_FACE + d + t, GR_MID + y) for y, d in reversed(W_SECTION)]
    P.prism(front + back, z0, z1, 'Galvanized')


def _post(P, z, top=0.80, mat='Galvanized', wood=False):
    if wood:
        P.box((-0.095, 0, z - 0.07), (0.095, top, z + 0.07), 'Wood')
    else:
        P.prism_y([(x, z + w) for x, w in i_section(0.150, 0.100, 0.008, 0.006)], 0.0, top, mat)
    P.box((-0.381, GR_MID - 0.178, z - 0.076), (-0.076 if not wood else -0.095, GR_MID + 0.178, z + 0.076), 'Wood')


def guardrail():
    P = Parts()
    _rail(P, 0.0, -GR_SPACING)
    _post(P, -GR_SPACING / 2)
    return P, dict(kind='module', L=GR_SPACING, H=GR_MID + 0.178, face_x=GR_FACE, traffic_side='-x', rail_mid_y=GR_MID,
                   smooth=60)


def guardrail_terminal():
    L = 2 * GR_SPACING
    P = Parts()
    head = 0.55
    _rail(P, -head + 0.05, -L)
    P.box((GR_FACE - 0.16, 0.30, -head), (GR_FACE + 0.17, 0.95, -0.012), 'Galvanized')       # the head
    P.box((GR_FACE - 0.18, 0.28, -0.012), (GR_FACE + 0.19, 0.97, 0.0), 'PaintYellow')       # its face plate
    P.box((GR_FACE - 0.05, 0.42, -head - 0.35), (GR_FACE + 0.10, 0.84, -head), 'Galvanized')  # feeder chute
    for z in (-GR_SPACING / 2 - 0.25, -GR_SPACING * 1.5):
        _post(P, z, wood=True)
    P.box((-0.05, 0.0, -GR_SPACING * 1.5), (0.05, 0.10, -GR_SPACING / 2 - 0.25), 'SteelDark')  # ground strut
    return P, dict(kind='module', L=L, H=0.97, face_x=GR_FACE, traffic_side='-x', rail_mid_y=GR_MID,
                   note='approach end: chain it first, the head at z = 0 faces oncoming traffic (+Z)', smooth=60)


# ---------------------------------------------------------------- overhead sign structures
TRUSS_L = 3.0
TRUSS_D = 1.22                 # front to back
TRUSS_Y0, TRUSS_Y1 = 6.10, 7.60
CHORD_R, WEB_R = 0.084, 0.045
PANEL_BACK_Z = 0.76            # a panel's back, with its origin under the truss centre line
PANEL_FACE_Z = 0.79


def _box_truss(P, x_of, s0, s1, bays, verticals_at_end=False, inset=0.0):
    """A four-chord truss along a line: x_of(s, a, y) maps a distance along it to points; s0 -> s1. The web is
    kept `inset` inside the ends (so a module's members stay within its length)."""
    half = TRUSS_D / 2
    corners = [(-half, TRUSS_Y0), (half, TRUSS_Y0), (half, TRUSS_Y1), (-half, TRUSS_Y1)]
    for c in corners:
        P.tube(x_of(s0, *c), x_of(s1, *c), CHORD_R, 'Galvanized', n=10, caps=(False, False))
    faces = [(0, 1), (1, 2), (2, 3), (3, 0)]
    w0, step = s0 + inset, (s1 - s0 - 2 * inset) / bays
    for b in range(bays + (1 if verticals_at_end else 0)):
        s = w0 + b * step
        for i, j in faces:
            P.tube(x_of(s, *corners[i]), x_of(s, *corners[j]), WEB_R, 'Galvanized', n=6, caps=(False, False))
    for b in range(bays):
        s, t = w0 + b * step, w0 + (b + 1) * step
        for k, (i, j) in enumerate(faces):
            a, c = (i, j) if (b + k) % 2 == 0 else (j, i)
            P.tube(x_of(s, *corners[a]), x_of(t, *corners[c]), WEB_R, 'Galvanized', n=6, caps=(False, False))


def gantry_truss():
    P = Parts()
    _box_truss(P, lambda s, a, y: (a, y, -s), 0.0, TRUSS_L, 2, inset=0.06)
    return P, dict(kind='span', L=TRUSS_L, H=TRUSS_Y1 + CHORD_R, depth=TRUSS_D, bottom_y=TRUSS_Y0 - CHORD_R,
                   note='runs z 0 -> -L; turn it -90 deg about Y to span +X from one tower centre to the other; '
                        'the span must be a whole number of modules',
                   smooth=50)


def gantry_tower():
    P = Parts()
    half, top, ped = TRUSS_D / 2, TRUSS_Y1 + 0.15, 0.6
    for z in (-half, half):
        P.tube((0, 0, z), (0, ped, z), 0.38, 'Concrete', n=16, caps=(False, True))
        P.box((-0.25, ped, z - 0.25), (0.25, ped + 0.04, z + 0.25), 'Galvanized')
        P.tube((0, ped + 0.04, z), (0, top, z), 0.137, 'Galvanized', n=12)
        P.box((-0.16, top, z - 0.16), (0.16, top + 0.02, z + 0.16), 'Galvanized')
    levels = [1.6, 3.1, 4.6, TRUSS_Y0, TRUSS_Y1]
    for y in levels:
        P.tube((0, y, -half), (0, y, half), 0.057, 'Galvanized', caps=(False, False))
    for k, (y0, y1) in enumerate(zip(levels, levels[1:])):
        s = 1 if k % 2 == 0 else -1
        P.tube((0, y0, -half * s), (0, y1, half * s), 0.057, 'Galvanized', caps=(False, False))
    return P, dict(kind='free', H=top + 0.02, truss_bottom_y=TRUSS_Y0, truss_top_y=TRUSS_Y1, truss_depth=TRUSS_D,
                   note='legs along Z; a truss starts at the tower centre (x = 0) and spans along +-X', smooth=50)


def _panel(w, h):
    P = Parts()
    b = TRUSS_Y0 + (TRUSS_Y1 - TRUSS_Y0) / 2 - h / 2
    b = max(b, 5.32)
    rect = [(-w / 2, b), (w / 2, b), (w / 2, b + h), (-w / 2, b + h)]
    P.prism(rect, PANEL_FACE_Z, PANEL_BACK_Z, 'SignBack', cap_mats=('SignFace', 'SignBack'), uv_front=True)
    r, f = 0.03, PANEL_FACE_Z + 0.008               # the edge trim, a little proud of the face
    P.box((-w / 2, b, PANEL_FACE_Z), (w / 2, b + r, f), 'Galvanized')
    P.box((-w / 2, b + h - r, PANEL_FACE_Z), (w / 2, b + h, f), 'Galvanized')
    P.box((-w / 2, b + r, PANEL_FACE_Z), (-w / 2 + r, b + h - r, f), 'Galvanized')
    P.box((w / 2 - r, b + r, PANEL_FACE_Z), (w / 2, b + h - r, f), 'Galvanized')
    for x in (-w / 4, w / 4):                        # hangers onto the truss's front chords
        P.box((x - 0.05, b, TRUSS_D / 2 + CHORD_R - 0.01), (x + 0.05, b + h, PANEL_BACK_Z), 'SteelDark')
    return P, dict(kind='mounted', W=w, H=b + h, panel_h=h, bottom_y=b, face_z=PANEL_FACE_Z + 0.008, border=r,
                   note='origin on the ground under the truss centre line; face +Z; UV 0..1 over the whole face',
                   smooth=30)


def gantry_panel_large():
    return _panel(4.88, 3.05)


def gantry_panel_small():
    return _panel(3.05, 1.83)


def gantry_cantilever(reach=7.6):
    P = Parts()
    P.tube((0, 0, 0), (0, 0.6, 0), 0.45, 'Concrete', n=16, caps=(False, True))
    P.box((-0.35, 0.6, -0.35), (0.35, 0.64, 0.35), 'Galvanized')
    top = TRUSS_Y1 + 0.3
    P.tube((0, 0.64, 0), (0, top, 0), 0.254, 'Galvanized', n=16)
    P.box((-0.30, TRUSS_Y0 - 0.12, -TRUSS_D / 2 - 0.1), (-0.25, TRUSS_Y1 + 0.12, TRUSS_D / 2 + 0.1), 'Galvanized')
    _box_truss(P, lambda s, a, y: (-s, y, a), 0.28, reach, 5, verticals_at_end=True)
    return P, dict(kind='free', H=top, reach=reach, truss_bottom_y=TRUSS_Y0, panel_x=[-1.0, -reach + 0.3],
                   note='arm along -X (pole on the right of the road); hang a gantry panel with its origin at '
                        '(x, 0, 0) of this piece, x within panel_x', smooth=50)


# ---------------------------------------------------------------- lighting
MOUNT_H = 13.7
ARM = 4.6


def _arm(P, sgn):
    pts = [(0.0, 12.45), (1.1, 13.15), (2.4, 13.62), (ARM, 13.86)]
    P.chain([(sgn * x, y, 0) for x, y in pts], 0.05, 'Galvanized')
    x0, x1 = sorted((sgn * (ARM - 0.15), sgn * (ARM + 0.75)))
    P.box((x0, 13.72, -0.17), (x1, 13.90, 0.17), 'SteelDark')                   # LED head
    P.box((x0 + 0.05, MOUNT_H, -0.14), (x1 - 0.05, 13.72, 0.14), 'Lamp')        # its lens, downwards
    return [sgn * (ARM + 0.3), MOUNT_H, 0.0]


def _pole(P):
    P.tube((0, 0, 0), (0, 0.3, 0), 0.30, 'Concrete', n=16, caps=(False, True))
    P.box((-0.2, 0.3, -0.2), (0.2, 0.33, 0.2), 'Galvanized')
    P.tube((0, 0.33, 0), (0, 13.0, 0), 0.125, 'Galvanized', n=12, r1=0.075)


def light_single():
    P = Parts()
    _pole(P)
    head = _arm(P, -1)
    return P, dict(kind='free', H=13.9, lamp_heads=[head], note='arm along -X: stand it on the right of the road',
                   smooth=50)


def light_twin():
    P = Parts()
    _pole(P)
    heads = [_arm(P, -1), _arm(P, 1)]
    return P, dict(kind='free', H=13.9, lamp_heads=heads, note='for the median: one arm over each carriageway',
                   smooth=50)


# ---------------------------------------------------------------- ground-mounted signs
SIGN_BOTTOM = 2.13
PLATE = 0.006


def _face(P, outline, z):
    P.prism(outline, z + PLATE, z, 'SignBack', cap_mats=('SignFace', 'SignBack'), uv_front=True)


def _single(outline, shape):
    P = Parts()
    top = max(y for _, y in outline)
    P.box((-0.032, 0, -0.032), (0.032, top - 0.08, 0.032), 'Galvanized')
    _face(P, outline, 0.034)
    xs = [x for x, _ in outline]
    return P, dict(kind='free', H=top, W=max(xs) - min(xs), shape=shape, bottom_y=SIGN_BOTTOM,
                   face_z=0.034 + PLATE, note='face +Z; UV 0..1 over the face bounding box', smooth=30)


def sign_rect():
    w, h = 0.762, 0.914
    return _single([(-w / 2, SIGN_BOTTOM), (w / 2, SIGN_BOTTOM), (w / 2, SIGN_BOTTOM + h), (-w / 2, SIGN_BOTTOM + h)],
                   'rectangle')


def sign_diamond():
    d = 0.914 * math.sqrt(2) / 2
    c = SIGN_BOTTOM + d
    return _single([(0, c - d), (d, c), (0, c + d), (-d, c)], 'diamond')


def sign_octagon():
    r = 0.457 / math.cos(math.pi / 8)
    return _single(regular(8, r, 0, SIGN_BOTTOM + 0.457, math.pi / 8), 'octagon')


def _double(w, h, post_x, shape):
    P = Parts()
    top = SIGN_BOTTOM + h
    for x in (-post_x, post_x):
        P.box((x - 0.14, 0, -0.14), (x + 0.14, 0.08, 0.14), 'SteelDark')        # slip base
        P.prism_y([(x + a, b) for a, b in i_section(0.15, 0.10, 0.008, 0.006)], 0.08, top - 0.05, 'Galvanized')
    _face(P, [(-w / 2, SIGN_BOTTOM), (w / 2, SIGN_BOTTOM), (w / 2, top), (-w / 2, top)], 0.052)
    return P, dict(kind='free', H=top, W=w, shape=shape, bottom_y=SIGN_BOTTOM, face_z=0.052 + PLATE,
                   note='face +Z; UV 0..1 over the face', smooth=30)


def sign_wide():
    return _double(3.05, 1.52, 0.95, 'guide')


def sign_gore():
    return _double(1.83, 1.52, 0.55, 'exit-gore')


# ---------------------------------------------------------------- gore barrel, delineator
def impact_barrel():
    P = Parts()
    P.tube((0, 0, 0), (0, 0.86, 0), 0.455, 'PaintYellow', n=16, caps=(True, False))
    P.tube((0, 0.84, 0), (0, 0.94, 0), 0.47, 'SteelDark', n=16)
    return P, dict(kind='free', H=0.94, D=0.94, mass_kg=640, knockable=True,
                   note='sand modules range 90 to 950 kg: front row light, back row heavy', smooth=50)


def delineator():
    P = Parts()
    P.tube((0, 0, 0), (0, 0.08, 0), 0.06, 'SteelDark', caps=(False, True))
    P.tube((0, 0.08, 0), (0, 1.22, 0), 0.04, 'Plastic')
    P.box((-0.038, 0.98, 0.036), (0.038, 1.18, 0.044), 'Reflector')
    return P, dict(kind='free', H=1.22, reflector_y=1.08, note='reflector faces +Z', smooth=50)


# ---------------------------------------------------------------- noise wall
WALL_L, WALL_H = 6.10, 4.88


def noise_wall():
    P = Parts()
    pz = -0.155
    P.prism_y([(a, pz + b) for a, b in i_section(0.31, 0.31, 0.018, 0.011)], 0.0, WALL_H + 0.12, 'Galvanized')
    P.box((-0.10, 0.0, -WALL_L), (0.10, WALL_H, pz), 'Concrete')
    P.box((-0.15, WALL_H, -WALL_L), (0.15, WALL_H + 0.10, -0.31), 'Concrete')      # coping
    return P, dict(kind='module', L=WALL_L, H=WALL_H + 0.12, thick=0.20,
                   note='a post at the start (z 0 .. -0.31); the last module of a run needs one more post', smooth=30)


# name, builder, triangle budget
PIECES = [
    ('median-barrier', median_barrier, 1200),
    ('median-barrier-taper', median_barrier_taper, 1200),
    ('guardrail', guardrail, 1200),
    ('guardrail-terminal', guardrail_terminal, 1200),
    ('gantry-tower', gantry_tower, 2500),
    ('gantry-truss', gantry_truss, 2500),
    ('gantry-panel-large', gantry_panel_large, 1200),
    ('gantry-panel-small', gantry_panel_small, 1200),
    ('gantry-cantilever', gantry_cantilever, 2500),
    ('light-single', light_single, 1200),
    ('light-twin', light_twin, 1200),
    ('sign-rect', sign_rect, 1200),
    ('sign-diamond', sign_diamond, 1200),
    ('sign-octagon', sign_octagon, 1200),
    ('sign-wide', sign_wide, 1200),
    ('sign-gore', sign_gore, 1200),
    ('impact-barrel', impact_barrel, 1200),
    ('delineator', delineator, 1200),
    ('noise-wall', noise_wall, 1200),
]
