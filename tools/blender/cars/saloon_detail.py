"""saloon_detail: everything on and in the saloon's skin that is not the skin itself.

openings()            outlines that saloon.cut_panels() cuts into the skin: lamp lenses, grille, intakes, recesses
bumper_wing_line()    the shut line from the headlamp down to the front arch (cut in the lamps' corner view)
build_front(skin)     lamp units behind the headlamp lenses, grille slats, lower intakes, front plate
build_rear(skin)      tail lamp units, plate recess, boot strip, reflectors, exhaust tips, diffuser fins
build_exterior(skin, dlo_front, handles, belt_z)  mirrors, door handles, wipers, aerial
build_cabin(glass_cuts)  trim inside the pillars and roof (glass cut out), door cards, dashboard, wheel, seats
build_underside()     floor panels and wheel-arch liners

`skin` is a kit.Skin of the closed, uncut shell: every part is placed by dropping view points onto it.
Outlines that wrap a corner are written as guide points: ('f', x, z) on the nose or ('r', x, z) on the tail
(by plan x), ('s', y, z) on the body side (by y); guide_uv() turns them into view coordinates.
`if kit.FINE`: what only the level of the car the player drives has (fine_detail.py builds it).
"""
import math

from mathutils import Vector

from lib import cut, kit
from lib.cut import View
from lib.kit import M, fine
from lib.loft import lerp
import fine_detail as fd
import saloon_shape as S

NAME = S.NAME
FRONT, REAR, TOP, SIDE = View.front(), View.rear(), View.top(), View.side()
LAMP_F = View.yaw(40, True)
LAMP_R = View.yaw(40, False)


def _reach(table, z):
    for (z0, r0), (z1, r1) in zip(table, table[1:]):
        if z <= z1:
            return lerp(r0, r1, max(0.0, (z - z0) / (z1 - z0)))
    return table[-1][1]


def guide_xy(g):
    kind, a, z = g
    if kind == 's':
        return S.W_HALF(a), a
    front = kind == 'f'
    y0, n = (S.Y_F_END, S.SUPER_F) if front else (S.Y_R_END, S.SUPER_R)
    w0 = S.W_HALF(y0)
    r = _reach(S.NOSE_FACE if front else S.TAIL_FACE, z)
    th = math.acos(min(1.0, abs(a) / w0) ** (n / 2))
    y = y0 + (1 if front else -1) * r * math.sin(th) ** (2 / n)
    return a, y


def guide_uv(view, guides):
    out = []
    for g in guides:
        x, y = guide_xy(g)
        out.append((view.uv(Vector((x, y, 0.0)))[0], g[2]))
    return out


def mirror_half(half):
    """A half outline (x >= 0, from the centre round to the centre) to the full closed outline."""
    half = [p for p in half if p[0] >= 0]
    return half + [(-x, z) for x, z in reversed(half) if x > 1e-6]


def close_half(half):
    """The same half outline closed just across the centre plane, for cutting the right half of the skin."""
    return [(-0.02, half[0][1])] + list(half) + [(-0.02, half[-1][1])]


def inset_half(half, d):
    """A half outline moved inward by d (still from the centre round to the centre)."""
    pts = [p for p in cut.offset(close_half(half), d) if p[0] > 1e-6]
    return [(0.0, pts[0][1])] + pts + [(0.0, pts[-1][1])]


# ---------------------------------------------------------------- outlines
def headlamp_outline():
    g = [('f', 0.462, 0.630), ('f', 0.430, 0.724), ('f', 0.60, 0.734), ('f', 0.74, 0.743), ('f', 0.845, 0.750),
         ('s', 1.80, 0.754), ('s', 1.69, 0.748), ('s', 1.77, 0.716), ('f', 0.845, 0.692), ('f', 0.74, 0.668),
         ('f', 0.60, 0.644)]
    return cut.fillet(guide_uv(LAMP_F, g), [0.02, 0.02, 0, 0, 0, 0, 0.004, 0.02, 0, 0, 0], 3)


def bumper_wing_line():
    """The cut between the front bumper and the wing (corner view): from the lamp's lower edge down to the arch."""
    (u0, z0), (u1, z1) = guide_uv(LAMP_F, [('s', 1.77, 0.716), ('f', 0.845, 0.692)])       # that edge of the lamp
    return [(lerp(u0, u1, 0.35), lerp(z0, z1, 0.35))] + guide_uv(LAMP_F, [('s', 1.80, 0.63), ('s', 1.725, 0.525)])


def taillamp_outline():
    g = [('r', 0.385, 0.812), ('r', 0.365, 0.928), ('r', 0.60, 0.942), ('r', 0.80, 0.952), ('s', -2.21, 0.958),
         ('s', -2.035, 0.930), ('s', -2.12, 0.868), ('s', -2.22, 0.838), ('r', 0.80, 0.822), ('r', 0.60, 0.814)]
    return cut.fillet(guide_uv(LAMP_R, g), [0.02, 0.02, 0, 0, 0, 0.006, 0.02, 0, 0, 0], 3)


def grille_half():
    """Upper grille, front view, right half from top centre round to bottom centre (frame's outer edge)."""
    pts = [(0.0, 0.730), (0.20, 0.729), (0.392, 0.724), (0.430, 0.652), (0.335, 0.490), (0.17, 0.484), (0.0, 0.483)]
    return _fillet_open(pts, {2: 0.028, 3: 0.022, 4: 0.030})


def _fillet_open(pts, radii, n=3):
    """Round the listed corners of an open polyline (index -> radius)."""
    out = []
    for i, p in enumerate(pts):
        r = radii.get(i, 0)
        if not r or i == 0 or i == len(pts) - 1:
            out.append(p)
            continue
        p, a, b = Vector(p), Vector(pts[i - 1]), Vector(pts[i + 1])
        e0, e1 = a - p, b - p
        l0, l1 = e0.length, e1.length
        e0, e1 = e0 / l0, e1 / l1
        ang = math.acos(max(-1.0, min(1.0, e0.dot(e1))))
        t = min(r / math.tan(ang / 2), 0.45 * l0, 0.45 * l1)
        q0, q1 = p + e0 * t, p + e1 * t
        for k in range(n + 1):
            s = k / n
            q = q0 * (1 - s) ** 2 + p * (2 * s * (1 - s)) + q1 * s ** 2
            out.append((q.x, q.y))
    return out


def intake_half():
    """Lower centre intake, front view, right half."""
    return _fillet_open([(0.0, 0.378), (0.43, 0.376), (0.50, 0.262), (0.0, 0.250)], {1: 0.03, 2: 0.03})


def side_intake_outline():
    g = [('f', 0.585, 0.392), ('f', 0.83, 0.432), ('f', 0.845, 0.318), ('f', 0.63, 0.262)]
    return cut.fillet(guide_uv(LAMP_F, g), [0.010, 0.022, 0.030, 0.010], 3)


def plate_recess_half():
    """Rear plate recess on the boot lid, rear view, right half."""
    return _fillet_open([(0.0, 0.932), (0.315, 0.930), (0.285, 0.792), (0.0, 0.790)], {1: 0.025, 2: 0.025})


def diffuser_half():
    """The black panel low on the rear bumper, rear view, right half closed across the centre."""
    return close_half(_fillet_open([(0.0, 0.445), (0.60, 0.445), (0.70, 0.32), (0.70, 0.20), (0.0, 0.20)], {1: 0.04}))


def openings():
    """What saloon.cut_panels() cuts into the right half of the skin:
    (view, closed outline, frame width or 0, what the inside becomes: a body slot name or 'hole')."""
    return [
        (LAMP_F, headlamp_outline(), 0, 'Lens'),
        (LAMP_R, taillamp_outline(), 0, 'Lens Red'),
        (FRONT, close_half(grille_half()), 0.011, 'hole'),
        (FRONT, close_half(intake_half()), 0, 'hole'),
        (LAMP_F, side_intake_outline(), 0, 'hole'),
        (REAR, close_half(plate_recess_half()), 0, 'hole'),
    ]


# ---------------------------------------------------------------- shared builders
def _centroid(poly):
    return sum(p[0] for p in poly) / len(poly), sum(p[1] for p in poly) / len(poly)


def bucket(skin, view, outline, depth, name, wall='Gloss Black', back=None, taper=0.92, grow=0.004):
    """The box behind an opening: its rim just under the skin around the outline, walls `depth` deep, a back."""
    c = _centroid(outline)
    rim2 = cut.offset(outline, -grow)
    n = len(outline)
    rim = [skin.drop(view, a, b, -0.0015)[0] for a, b in rim2]
    inner = []
    for a, b in outline:
        a2, b2 = c[0] + (a - c[0]) * taper, c[1] + (b - c[1]) * taper
        inner.append(skin.drop(view, a2, b2)[0] - view.w * depth)
    verts = rim + inner
    walls = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    ob = kit.mesh(name, verts, walls, M[wall])
    bk = kit.mesh(name + '_back', inner, [tuple(range(n))], M[back or wall])
    for o in (ob, bk):
        _face(o, view.w)
    return kit.join([ob, bk], name)


def _face(ob, towards):
    """Flip the mesh if its faces mostly point away from `towards` (open shapes seen from one side)."""
    me = ob.data
    c = Vector((0, 0, 0))
    for v in me.vertices:
        c += v.co
    c /= len(me.vertices)
    score = 0.0
    for p in me.polygons:
        score += p.normal.dot(towards) * p.area
    # walls of a bucket point inward: test them against the direction to the middle instead
    if abs(score) < 1e-9 or all(abs(p.normal.dot(towards)) < 0.5 for p in me.polygons):
        score = sum((c - p.center).dot(p.normal) * p.area for p in me.polygons)
    if score < 0:
        me.flip_normals()


def bar(skin, view, pts, back, height, depth, name, material):
    """A bar that follows the skin `back` behind it along the view points pts; `height` across, `depth` deep."""
    pos = [skin.drop(view, a, b)[0] - view.w * back for a, b in pts]
    path = []
    for i, p in enumerate(pos):
        t = (pos[min(i + 1, len(pos) - 1)] - pos[max(i - 1, 0)]).normalized()
        path.append((p, view.w.cross(t).normalized(), view.w))
    h, d = height / 2, depth
    ring = [(-h, 0), (h, 0), (h * 0.7, -d), (-h * 0.7, -d)]
    ob = kit.sweep(name, path, ring, M[material])
    kit.recalc(ob)
    return ob


def lathe(name, profile, segments, origin, axis, material):
    """Revolve (radius, along) about `axis` through `origin`."""
    axis = Vector(axis).normalized()
    ref = Vector((0, 0, 1)) if abs(axis.z) < 0.9 else Vector((1, 0, 0))
    e1 = axis.cross(ref).normalized()
    e2 = axis.cross(e1)
    verts, faces = [], []
    n = len(profile)
    for k in range(segments):
        a = 2 * math.pi * k / segments
        d = e1 * math.cos(a) + e2 * math.sin(a)
        for r, t in profile:
            verts.append(Vector(origin) + d * r + axis * t)
    for k in range(segments):
        k1 = (k + 1) % segments
        for j in range(n - 1):
            faces.append((k * n + j, k1 * n + j, k1 * n + j + 1, k * n + j + 1))
    ob = kit.mesh(name, verts, faces, M[material])
    kit.recalc(ob)
    return ob


def span(poly, z):
    """The outline's widest x at height z (for bars across a symmetric opening)."""
    xs = []
    n = len(poly)
    for i in range(n):
        (x0, z0), (x1, z1) = poly[i], poly[(i + 1) % n]
        if (z0 - z) * (z1 - z) <= 0 and z0 != z1:
            xs.append(x0 + (x1 - x0) * (z - z0) / (z1 - z0))
    return max(xs) if xs else 0.0


def slats(skin, view, outline, heights, back, height, depth, name, material, steps=12):
    out = []
    for i, z in enumerate(heights):
        w = span(outline, z) + 0.01
        pts = [(-w + 2 * w * k / steps, z) for k in range(steps + 1)]
        out.append(bar(skin, view, pts, back, height, depth, f'{name}_{i}', material))
    return out


def both_sides(objs, name):
    """Join right-side objects with their mirror images."""
    objs = [o for o in objs if o is not None]
    return kit.join(objs + [kit.mirror_x(o) for o in objs], name)


# ---------------------------------------------------------------- front
def build_front(skin):
    parts = []
    # ---- headlamps: a gloss black tub; a light strip up the inner end and along the brow; two projector
    # modules; an amber strip low on the outer half
    hl = headlamp_outline()
    unit = [bucket(skin, LAMP_F, hl, 0.065, 'hl_tub', wall='Trim Black')]
    brow = guide_uv(LAMP_F, [('f', 0.480, 0.648), ('f', 0.451, 0.710), ('f', 0.60, 0.720), ('f', 0.74, 0.729),
                             ('f', 0.845, 0.736), ('s', 1.80, 0.740), ('s', 1.73, 0.739)])
    if kit.FINE:
        unit += fd.light_guide(skin, LAMP_F, brow, 0.012, 0.011, 'Headlight', 'hl_drl')
    else:
        unit.append(bar(skin, LAMP_F, brow, 0.012, 0.011, 0.012, 'hl_drl', 'Headlight'))
    sig = guide_uv(LAMP_F, [('f', 0.76, 0.690), ('f', 0.845, 0.708), ('s', 1.79, 0.725)])
    unit.append(bar(skin, LAMP_F, sig, 0.030, 0.009, 0.010, 'hl_sig', 'Signallight'))
    for i, g in enumerate((('f', 0.528, 0.678), ('f', 0.660, 0.694))):
        u, v = guide_uv(LAMP_F, [g])[0]
        p = skin.drop(LAMP_F, u, v)[0] - LAMP_F.w * 0.060
        fwd = (LAMP_F.w + Vector((0, 1, 0))).normalized()
        r = 0.024
        unit.append(lathe(f'hl_bezel{i}', [(r + 0.001, 0.0), (r + 0.007, 0.004), (r + 0.007, 0.040), (r, 0.044),
                                           (r, 0.030)], fine(40, 16), p, fwd, 'Chrome'))
        unit.append(lathe(f'hl_lens{i}', [(r, 0.030), (r * 0.86, 0.040), (r * 0.5, 0.047), (0.0005, 0.049)], fine(40, 16),
                          p, fwd, 'Headlight Lens'))
    parts.append(both_sides(unit, NAME + '_headlamps'))
    # ---- upper grille: frame is a chrome band on the skin (cut_panels); here the tub and the slats
    gh = grille_half()
    g_in = mirror_half(inset_half(gh, 0.011))
    grille = [bucket(skin, FRONT, g_in, 0.075, 'grille_tub', wall='Trim Black', taper=0.97)]
    grille += slats(skin, FRONT, g_in, [0.520 + 0.0258 * k for k in range(8)], 0.016, 0.011, 0.030, 'grille_slat',
                    'Rim Dark', steps=14)
    # ---- lower intake and the corner intakes
    li = mirror_half(intake_half())
    grille.append(bucket(skin, FRONT, li, 0.07, 'intake_tub', wall='Trim Black', taper=0.95))
    grille += slats(skin, FRONT, li, [0.292, 0.336], 0.02, 0.008, 0.035, 'intake_slat', 'Rim Dark', steps=12)
    parts.append(kit.join(grille, NAME + '_grille'))
    parts.append(kit.join(list(plate(skin, FRONT, 0.431, 'plate_front')), NAME + '_plate_front'))
    si = side_intake_outline()
    corner = [bucket(skin, LAMP_F, si, 0.05, 'side_intake', wall='Trim Black', taper=0.85)]
    fin = guide_uv(LAMP_F, [('f', 0.615, 0.330), ('f', 0.72, 0.350), ('f', 0.835, 0.376)])
    corner.append(bar(skin, LAMP_F, fin, 0.010, 0.012, 0.020, 'side_fin', 'Chrome'))
    parts.append(both_sides(corner, NAME + '_intakes'))
    return parts


# ---------------------------------------------------------------- rear
def build_rear(skin):
    parts = []
    tl = taillamp_outline()
    unit = [bucket(skin, LAMP_R, tl, 0.05, 'tl_tub', wall='Gloss Black', back='Gloss Black')]
    # the light signature: a bar along the bottom, up the inner end and back along the top
    loop = guide_uv(LAMP_R, [('s', -2.11, 0.880), ('s', -2.22, 0.852), ('r', 0.80, 0.838), ('r', 0.60, 0.830),
                             ('r', 0.405, 0.829), ('r', 0.390, 0.912), ('r', 0.60, 0.926), ('r', 0.80, 0.936),
                             ('s', -2.21, 0.942), ('s', -2.08, 0.926)])
    if kit.FINE:
        unit += _tail_cells(skin, loop)
        parts.append(both_sides(unit, NAME + '_taillamps'))
        return parts + _rear_trim(skin)
    unit.append(bar(skin, LAMP_R, loop, 0.010, 0.014, 0.012, 'tl_bar', 'Brakelight'))
    sig = guide_uv(LAMP_R, [('r', 0.64, 0.878), ('r', 0.80, 0.886), ('s', -2.22, 0.895), ('s', -2.13, 0.902)])
    unit.append(bar(skin, LAMP_R, sig, 0.016, 0.012, 0.010, 'tl_sig', 'Signallight'))
    rev = guide_uv(LAMP_R, [('r', 0.45, 0.871), ('r', 0.585, 0.875)])
    unit.append(bar(skin, LAMP_R, rev, 0.016, 0.014, 0.010, 'tl_rev', 'Chrome'))
    parts.append(both_sides(unit, NAME + '_taillamps'))
    return parts + _rear_trim(skin)


def _tail_cells(skin, loop):
    """Inside the light signature: two rows of brake cells over a row of amber ones, the reversing lamp inboard."""
    row = lambda *g: guide_uv(LAMP_R, g)  # noqa: E731
    return fd.tail_unit(skin, LAMP_R, loop, [
        (row(('r', 0.628, 0.857), ('r', 0.72, 0.861), ('r', 0.80, 0.865), ('s', -2.225, 0.874), ('s', -2.150, 0.888)), 9, 0.020, 'Brakelight'),
        (row(('r', 0.628, 0.881), ('r', 0.72, 0.886), ('r', 0.80, 0.891), ('s', -2.225, 0.899), ('s', -2.130, 0.908)), 9, 0.018, 'Signallight'),
        (row(('r', 0.628, 0.903), ('r', 0.72, 0.908), ('r', 0.80, 0.914), ('s', -2.225, 0.921)), 8, 0.015, 'Brakelight'),
        (row(('r', 0.425, 0.860), ('r', 0.595, 0.864)), 4, 0.032, 'Reverselight'),
        (row(('r', 0.420, 0.896), ('r', 0.595, 0.901)), 4, 0.024, 'Brakelight')],
        dividers=[row(('r', 0.611, 0.842), ('r', 0.611, 0.914))])


def _rear_trim(skin):
    parts = []
    # ---- plate recess
    pr = mirror_half(plate_recess_half())
    parts.append(bucket(skin, REAR, pr, 0.022, NAME + '_plate_recess', wall='Paint 1', taper=0.94))
    parts.append(kit.join(list(plate(skin, REAR, 0.856, 'plate_rear', lift=-0.016)), NAME + '_plate_rear'))
    # ---- bright strip over the plate, reflectors low on the corners
    trim = [bar(skin, REAR, [(-0.325 + 0.065 * k, 0.946) for k in range(11)], -0.004, 0.016, 0.008, 'garnish', 'Chrome')]
    refl = guide_uv(LAMP_R, [('r', 0.58 + 0.04 * k, 0.505 + 0.001 * k) for k in range(7)])
    trim.append(both_sides(fd.reflector(skin, LAMP_R, refl, -0.004, 0.022) if kit.FINE else
                           [bar(skin, LAMP_R, refl, -0.004, 0.022, 0.010, 'reflector', 'Reflector')], 'reflectors'))
    if kit.FINE:                                          # lamps and the lid's switch over the plate, parking sensors, stop lamp
        roof = [skin.drop(REAR, x, 0.922)[0] + Vector((0, 0.006, 0)) for x in (-0.155, 0.155, 0.0)]
        trim += fd.plate_lamps(roof[:2]) + [rounded_box('lid_switch', (0.105, 0.022, 0.011), roof[2], 'Rubber', 0.004, segments=2)]
        trim += fd.sensors(skin, REAR, 0.571)
        trim += fd.stop_lamp(skin, TOP, [(-0.155, -1.258), (0.0, -1.262), (0.155, -1.258)])
    # ---- exhaust tips through the diffuser panel, fins between them
    for sx in (1, -1):
        p = skin.drop(REAR, sx * 0.50, 0.368)[0]
        r = 0.046
        if kit.FINE:
            trim += fd.tail_pipe(f'exhaust{sx}', p + Vector((0, -0.028, 0)), r, length=0.11)
            continue
        trim.append(lathe(f'exhaust{sx}', [(r - 0.006, -0.10), (r - 0.006, 0.0), (r - 0.003, 0.006), (r, 0.0), (r + 0.002, -0.05),
                                         (r + 0.002, -0.10)], 16, p + Vector((0, -0.022, 0)), (0, -1, 0), 'Chrome'))
        back = [p + Vector((0, 0.078, 0)) + Vector((math.cos(2 * math.pi * k / 10), 0, math.sin(2 * math.pi * k / 10))) * (r - 0.006) for k in range(10)]
        trim.append(kit.mesh(f'exhaust_dark{sx}', back, [tuple(range(10))], M['Trim Black'], smooth=False))
    for x in (-0.30, -0.10, 0.10, 0.30):
        lo, hi = skin.drop(REAR, x, 0.305)[0], skin.drop(REAR, x, 0.425)[0]
        trim.append(kit.mesh('fin', [lo + Vector((-0.007, 0, -0.015)), lo + Vector((0.007, 0, -0.015)), hi + Vector((0.007, 0, 0)), hi + Vector((-0.007, 0, 0)),
                                     lo + Vector((-0.004, -0.035, -0.015)), lo + Vector((0.004, -0.035, -0.015)), hi + Vector((0.004, -0.012, 0)), hi + Vector((-0.004, -0.012, 0))],
                             [(4, 5, 6, 7), (0, 4, 7, 3), (1, 2, 6, 5), (3, 7, 6, 2), (0, 1, 5, 4)], M['Trim Black'], smooth=False))
    for o in trim:
        if o.name.startswith('fin'):
            kit.recalc(o)
    parts.append(kit.join(trim, NAME + '_rear_trim'))
    return parts


# ---------------------------------------------------------------- plates
def plate(skin, view, zc, name, lift=0.006, w=0.52, h=0.11, cols=7):
    """A number plate that follows the skin's curve across the car (flat top to bottom), with a black backing.
    UVs run 0..1 left to right as read from outside (the engine draws the registration on material License)."""
    front = view.w.y > 0
    verts, faces, uvs = [], [], []
    for i in range(cols):
        x = -w / 2 + w * i / (cols - 1)
        p = skin.drop(view, x, zc)[0] + view.w * lift
        u = 1 - i / (cols - 1) if front else i / (cols - 1)
        for z, v in ((zc - h / 2, 0.0), (zc + h / 2, 1.0)):
            verts.append((p.x, p.y, z))
            uvs.append((u, v))
    for i in range(cols - 1):
        a = 2 * i
        faces.append((a, a + 2, a + 3, a + 1))
    ob = kit.mesh(name, verts, faces, M['License'], smooth=True)
    _face(ob, view.w)
    me = ob.data
    layer = me.uv_layers.new(name='UVMap')
    for loop in me.loops:
        layer.data[loop.index].uv = uvs[loop.vertex_index]
    g = 0.012
    back = []
    for i in (0, cols - 1):
        x = (-w / 2 - g) if i == 0 else (w / 2 + g)
        p = Vector(verts[2 * i])
        for z in (zc - h / 2 - g, zc + h / 2 + g):
            back.append((x, p.y - view.w.y * 0.004, z))
    mid = Vector(verts[cols - 1])
    back[2:2] = [(0.0, mid.y - view.w.y * 0.004, zc - h / 2 - g), (0.0, mid.y - view.w.y * 0.004, zc + h / 2 + g)]
    holder = kit.mesh(name + '_holder', back, [(0, 2, 3, 1), (2, 4, 5, 3)], M['Trim Black'], smooth=True)
    _face(holder, view.w)
    return ob, holder


# ---------------------------------------------------------------- mirrors, handles, wipers, aerial
def _mirror_housing(centre, name):
    """A door mirror: an egg flattened at the back where the glass sits; lower third black."""
    a, b, c = 0.108, 0.060, 0.066
    nu, nv = fine((30, 40), (10, 12))

    def at(u, v):                                          # u: 0..1 from its foot to its tip, v: 0..1 round it
        ph, th = math.pi * u, 2 * math.pi * v
        x, r = -a * math.cos(ph), math.sin(ph)
        y, z = b * r * math.cos(th), c * r * math.sin(th)
        y = y * 1.25 if y > 0 else max(y, -0.5 * b)
        z -= 0.012 * (x / a) ** 2                          # the ends droop a little
        return Vector(centre) + Vector((x, y - 0.25 * abs(x) * 0.3, z))
    verts, faces = [at(i / nu, j / nv) for i in range(nu + 1) for j in range(nv)], []
    for i in range(nu):
        for j in range(nv):
            j1 = (j + 1) % nv
            faces.append((i * nv + j, i * nv + j1, (i + 1) * nv + j1, (i + 1) * nv + j))
    ob = kit.mesh(name, verts, faces, M['Paint 1'])
    ob.data.materials.append(M['Gloss Black'])
    for k, p in enumerate(ob.data.polygons):                   # faces run ring by ring, nv to a ring
        if math.sin(2 * math.pi * (k % nv + 0.5) / nv) < -0.45:
            p.material_index = 1
    kit.recalc(ob, merge=1e-4)
    # the glass: an ellipse on the flat back
    if kit.FINE:
        return [ob, *fd.ellipse_glass(name, centre, 0.086, 0.047, -0.5 * b), fd.repeater(name, at, 0.60, 0.90, -0.062, -0.030, centre)]
    gl, n = [], 14
    for k in range(n):
        th = 2 * math.pi * k / n
        gl.append(Vector(centre) + Vector((0.086 * math.cos(th), -0.5 * b - 0.0015, 0.047 * math.sin(th) - 0.003)))
    glass = kit.mesh(name + '_glass', gl, [tuple(range(n))], M['Chrome'], smooth=False)
    _face(glass, Vector((0, -1, 0)))
    return [ob, glass]


def build_exterior(skin, dlo_front, handles, belt_z):
    parts = []
    # ---- mirrors: on the door shoulder below the front corner of the side glass
    y = dlo_front - 0.115
    foot, _ = skin.drop(SIDE, y, belt_z(y) - 0.028)
    centre = (foot.x + 0.128, y - 0.01, belt_z(y) + 0.062)
    m = _mirror_housing(centre, 'mirror')
    stalk = kit.sweep('mirror_stalk', [(foot + Vector((-0.01, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))),
                                       (Vector((foot.x + 0.035, y - 0.004, centre[2] - 0.058)), Vector((0, 1, 0)), Vector((0, 0, 1))),
                                       (Vector((foot.x + 0.075, y - 0.008, centre[2] - 0.045)), Vector((0, 1, 0)), Vector((0, 0, 1)))],
                      [(-0.032, -0.008), (0.030, -0.008), (0.034, 0.008), (-0.028, 0.012)], M['Gloss Black'])
    kit.recalc(stalk)
    kit.sharp_by_angle(stalk, 40)
    parts.append(both_sides(m + [stalk], NAME + '_mirrors'))
    # ---- door handles: a bar standing off the recess cut into the skin
    bars = []
    for i, yc in enumerate(handles):
        zc = S.Z_CREASE(yc) - 0.012
        path, n = [], fine(20, 6)
        for k in range(n + 1):
            t = k / n
            yy = yc - 0.098 + 0.196 * t
            p, nrm = skin.drop(SIDE, yy, zc)
            out = Vector((1, 0, 0))
            lift = 0.004 + 0.013 * math.sin(math.pi * min(1.0, max(0.0, (t - 0.02) / 0.96))) ** 0.5
            path.append((p + out * lift, Vector((0, 0, 1)), out))
        h = 0.0125
        ring = [(-h, -0.004), (-h * 0.7, 0.005), (h * 0.7, 0.005), (h, -0.004), (h * 0.6, -0.010), (-h * 0.6, -0.010)]
        b = kit.sweep(f'handle{i}', path, fine(fd.grip(h), ring), M['Paint 1'])
        kit.recalc(b)
        bars.append(b)
    parts.append(both_sides(bars, NAME + '_handles'))
    # ---- wipers: two blades parked along the base of the windscreen, arms from the scuttle
    wip = []
    for i, (x0, x1, px) in enumerate(((-0.60, 0.04, 0.10), (0.06, 0.66, 0.70))):
        blade = []
        n = fine(24, 6)
        for k in range(n + 1):
            x = lerp(x0, x1, k / n)
            yb = S.valley_y(min(abs(x), 0.66), True) - 0.075
            p, nrm = skin.drop(TOP, x, yb)
            blade.append((p + nrm * 0.012, Vector((0, 1, 0)), nrm))
        if kit.FINE:
            pivot, nrm = skin.drop(TOP, px, S.valley_y(min(abs(px), 0.66), True) + 0.015)
            wip += fd.wiper(f'wiper{i}', blade, pivot, nrm, Vector((0, 1, 0)))
            continue
        b = kit.sweep(f'wiper_blade{i}', blade, [(-0.006, -0.010), (0.006, -0.010), (0.004, 0.004), (-0.004, 0.004)], M['Trim Black'])
        kit.recalc(b)
        yp = S.valley_y(min(abs(px), 0.66), True) + 0.015
        pivot, nrm = skin.drop(TOP, px, yp)
        mid = blade[3][0]
        arm = kit.sweep(f'wiper_arm{i}', [(pivot + nrm * 0.012, Vector((0, 1, 0)), nrm), (mid + nrm * 0.016, Vector((0, 1, 0)), nrm)],
                        [(-0.007, -0.004), (0.007, -0.004), (0.005, 0.004), (-0.005, 0.004)], M['Trim Black'])
        kit.recalc(arm)
        wip += [b, arm]
    # ---- aerial fin on the roof
    if kit.FINE:
        parts.append(kit.join(wip, NAME + '_wipers'))
        parts.append(kit.join(fd.aerial(skin, TOP, -1.10, 'aerial', 'Paint 1'), NAME + '_aerial'))
        return parts
    fin = []
    for k, (dy, hgt, wid) in enumerate(((0.085, 0.004, 0.012), (0.03, 0.030, 0.030), (-0.03, 0.052, 0.034), (-0.075, 0.046, 0.022), (-0.09, 0.004, 0.010))):
        p, nrm = skin.drop(TOP, 0.0, -1.10 + dy)
        fin.append((p - Vector((0, 0, 0.004)), Vector((1, 0, 0)), Vector((0, 0, 1)), hgt, wid))
    verts, faces = [], []
    for p, side, up, hgt, wid in fin:
        verts += [p - side * wid, p - side * wid * 0.55 + up * hgt * 0.75, p + up * hgt, p + side * wid * 0.55 + up * hgt * 0.75, p + side * wid]
    for i in range(len(fin) - 1):
        for j in range(4):
            faces.append((i * 5 + j, i * 5 + j + 1, (i + 1) * 5 + j + 1, (i + 1) * 5 + j))
    aerial = kit.mesh('aerial', verts, faces, M['Paint 1'])
    kit.recalc(aerial)
    parts.append(kit.join(wip, NAME + '_wipers'))
    parts.append(kit.join([aerial], NAME + '_aerial'))
    return parts


# ---------------------------------------------------------------- underside
def build_underside():
    z = S.CLEARANCE + 0.06
    half_mid, half_axle = S.W_HALF(0.0) - 0.07, S.TRACK / 2 - S.TYRE_W / 2 - 0.05
    fa0, fa1 = S.Y_FA - S.ARCH_R - 0.02, S.Y_FA + S.ARCH_R + 0.02
    ra0, ra1 = S.Y_RA - S.ARCH_R - 0.02, S.Y_RA + S.ARCH_R + 0.02
    m = M['Underbody']
    parts = [kit.box('ub_mid', (-half_mid, ra1, z - 0.02), (half_mid, fa0, z), m),
             kit.box('ub_fa', (-half_axle, fa0, z - 0.02), (half_axle, fa1, z + 0.02), m),
             kit.box('ub_ra', (-half_axle, ra0, z - 0.02), (half_axle, ra1, z + 0.02), m),
             kit.box('ub_nose', (-0.64, fa1, z + 0.02), (0.64, S.Y_NOSE - 0.20, z + 0.04), m),
             kit.box('ub_tail', (-0.66, S.Y_TAIL + 0.16, z + 0.10), (0.66, ra0, z + 0.12), m)]
    # wheel-arch liners: a drum over each wheel, closed on the inside
    r, n = S.ARCH_R + S.ARCH_LEG + 0.005, 12
    for ya in (S.Y_FA, S.Y_RA):
        for sx in (1, -1):
            x0, x1 = sx * half_axle, sx * (S.W_HALF(ya) - 0.03)
            verts, faces = [], []
            for k in range(n + 1):
                a = math.pi * (k - 1) / (n - 2)              # over the wheel, then straight down behind the body's edge
                dy = r * math.cos(min(max(a, 0.0), math.pi))
                zz = S.TYRE_R + r * math.sin(a) if 0 < k < n else z + 0.02
                verts += [(x0, ya + dy, zz), (x1, ya + dy, zz)]
            for k in range(n):
                faces.append((2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2))
            faces.append(tuple(2 * k for k in range(n + 1)))
            parts.append(kit.face_to(kit.mesh('liner', verts, faces, m, smooth=True), (x1, ya, S.TYRE_R)))
    ob = kit.join(parts, NAME + '_underbody')
    return [ob]


# ---------------------------------------------------------------- cabin
def rounded_box(name, size, centre, material, r=0.03, tilt=0.0, segments=1):
    """A box with rounded edges; tilt (radians) leans it back about the x axis through its centre."""
    import bmesh
    import bpy
    from mathutils import Matrix
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(r, 0.45 * min(size)), offset_type='OFFSET', segments=segments,
                    profile=0.5, affect='EDGES')
    rot = Matrix.Rotation(tilt, 4, 'X')
    for v in bm.verts:
        v.co = rot @ v.co + Vector(centre)
    for f in bm.faces:
        f.smooth = True
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(M[material])
    return kit.add_object(name, me)


def _seat(name, x, y, width=0.50, rear=False):
    """Cushion, backrest with bolsters and a headrest; y is the front edge of the cushion."""
    lm = 'Leather'
    p = []
    p.append(rounded_box(name + '_cushion', (width, 0.50, 0.13), (x, y - 0.25, 0.445), lm, 0.04, segments=2))
    back_y, back_z = y - 0.50 - 0.045, 0.80
    p.append(rounded_box(name + '_back', (width - 0.04, 0.11, 0.62), (x, back_y, back_z), lm, 0.04, tilt=0.30, segments=2))
    if not rear:
        for sx in (-1, 1):
            p.append(rounded_box(name + f'_bolster{sx}', (0.07, 0.16, 0.50), (x + sx * (width / 2 - 0.025), back_y + 0.03, back_z - 0.03),
                                 lm, 0.03, tilt=0.30, segments=fine(2, 1)))
            p.append(rounded_box(name + f'_thigh{sx}', (0.07, 0.44, 0.10), (x + sx * (width / 2 - 0.025), y - 0.24, 0.48), lm, 0.03, segments=fine(2, 1)))
    p.append(rounded_box(name + '_head', (0.22, 0.09, 0.17), (x, back_y - 0.125, 1.16), lm, 0.04, tilt=0.12, segments=2))
    p.append(kit.box(name + '_post', (x - 0.06, back_y - 0.125, 1.02), (x + 0.06, back_y - 0.105, 1.10), M['Chrome']))
    return p


def _liner(glass_cuts):
    """The trim inside the greenhouse (pillars, roof): the skin's upper rows moved inward, the glass cut out."""
    import bmesh
    import bpy
    rows = range(S.R_BELT, S.R_TOP + 1)
    ys = [0.92 - 0.146 * k for k in range(21)]
    grid = []
    for y in ys:
        sec = S.section(y)
        grid.append([(sec[r][0], y, sec[r][1]) for r in rows])
    verts = [p for r in grid for p in r]
    n = len(rows)
    faces = [(i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j) for i in range(len(ys) - 1) for j in range(n - 1)]
    me = bpy.data.meshes.new('liner')
    me.from_pydata(verts, [], faces)
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.normal_update()
    if max(bm.faces, key=lambda f: f.calc_center_median().z).normal.z < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
        bm.normal_update()
    for v in bm.verts:
        nrm = v.normal.copy()
        if abs(v.co.x) < 1e-6:
            nrm.x = 0
        v.co -= nrm.normalized() * 0.028
    bm.normal_update()
    c = cut.Cutter(bm, snap=0.0)
    kill = set()
    for view, outline, keep in glass_cuts:
        c.cut(view, outline, closed=True)
        inside = set(c.inside(view, outline))
        for band in keep:
            inside -= set(c.inside(view, band))
        kill |= inside
    bmesh.ops.delete(bm, geom=list(kill), context='FACES')
    bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(me)
    bm.free()
    me.materials.append(M['Interior'])
    ob = kit.add_object('liner', me)
    return [ob, kit.mirror_x(ob)]


def _tub():
    """Floor and door cards with an armrest ledge, closed front and rear."""
    ys = [0.86, 0.60, 0.30, 0.0, -0.30, -0.60, -0.90, -1.20, -1.50, -1.78]
    zf = S.CLEARANCE + 0.065
    grid = []
    for y in ys:
        w, xb, de = S.W_HALF(y), S.W_HALF(y) - S.BELT_IN(y), S.DECK_E(y)
        well = max(0.0, 0.16 - abs(y - S.Y_RA) * 0.4) if y < -0.9 else 0.0     # the rear wheel well pushes the card in
        grid.append([(0.0, y, zf), (w - 0.13 - well, y, zf), (w - 0.105 - well, y, 0.26), (w - 0.105 - well, y, 0.57),
                     (w - 0.165 - well * 0.6, y, 0.615), (w - 0.165 - well * 0.6, y, 0.66), (w - 0.10 - well * 0.3, y, 0.80),
                     (xb - 0.04, y, de - 0.015)])
    n = len(grid[0])
    verts = [p for r in grid for p in r]
    faces = [(i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j) for i in range(len(ys) - 1) for j in range(n - 1)]
    faces.append(tuple(range(n)))                                     # front wall
    faces.append(tuple((len(ys) - 1) * n + j for j in range(n - 1, -1, -1)))  # rear wall
    ob = kit.mesh('tub', verts, faces, M['Interior'], smooth=False)
    _face(ob, Vector((-1, 0, 0.3)))
    kit.sharp_by_angle(ob, 25)
    return [ob, kit.mirror_x(ob)]


def build_cabin(glass_cuts):
    parts = _liner(glass_cuts) + _tub()
    im = 'Interior'
    # ---- dashboard: pad under the windscreen, instrument hood, centre screen, console
    parts.append(rounded_box('dash', (1.56, 0.50, 0.20), (0.0, 0.62, 0.845), im, 0.06, tilt=-0.10))
    parts.append(rounded_box('dash_low', (1.50, 0.26, 0.30), (0.0, 0.52, 0.62), im, 0.04))
    parts.append(rounded_box('binnacle', (0.36, 0.20, 0.10), (-0.36, 0.50, 0.965), im, 0.04))
    parts.append(rounded_box('screen', (0.27, 0.018, 0.12), (0.0, 0.42, 0.985), 'Gloss Black', 0.006, tilt=-0.18, segments=1))
    parts.append(rounded_box('console', (0.22, 1.25, 0.26), (0.0, -0.10, 0.41), im, 0.03))
    parts.append(rounded_box('armrest', (0.20, 0.36, 0.08), (0.0, -0.22, 0.575), 'Leather', 0.03))
    # ---- steering wheel: rim, three spokes, boss, column (driver on the left)
    centre = Vector((-0.36, 0.305, 0.905))
    axis = Vector((0, -math.cos(math.radians(24)), math.sin(math.radians(24))))
    ring = [(0.185 + 0.016 * math.cos(2 * math.pi * k / 8), 0.016 * math.sin(2 * math.pi * k / 8)) for k in range(9)]
    parts.append(lathe('wheel_rim', ring, fine(44, 20), centre, axis, im))
    e1 = Vector((1, 0, 0))
    e2 = axis.cross(e1).normalized()
    for ang in (0, 180, 270):
        a = math.radians(ang)
        d = e1 * math.cos(a) + e2 * math.sin(a)
        side = axis.cross(d).normalized()
        parts.append(kit.sweep(f'wheel_spoke{ang}', [(centre + d * 0.03 - axis * 0.02, side, axis), (centre + d * 0.18, side, axis)],
                               [(-0.022, -0.008), (0.022, -0.008), (0.018, 0.008), (-0.018, 0.008)], M[im]))
    parts.append(lathe('wheel_boss', [(0.0005, 0.012), (0.045, 0.010), (0.062, -0.006), (0.062, -0.03), (0.03, -0.05), (0.03, -0.22)],
                       12, centre, axis, im))
    # ---- seats, rear bench, parcel shelf
    for sx in (-1, 1):                                  # (the rear bench stays inboard of the wheel-arch liners)
        parts += _seat('seat', sx * 0.37, 0.25)
        parts += _seat('rear', sx * 0.345, -0.72, width=0.55, rear=True)
    parts.append(rounded_box('rear_mid', (0.26, 0.48, 0.12), (0.0, -0.96, 0.45), 'Leather', 0.04))
    parts.append(rounded_box('rear_mid_back', (0.26, 0.10, 0.56), (0.0, -1.265, 0.78), 'Leather', 0.04, tilt=0.30))
    parts.append(kit.box('shelf', (-0.72, -1.98, 0.975), (0.72, -1.36, 1.0), M[im]))
    for o in parts:
        for p in o.data.polygons:
            if o.name.startswith(('tub', 'shelf')):
                continue
            p.use_smooth = True
    return [kit.join(parts, NAME + '_interior')]
