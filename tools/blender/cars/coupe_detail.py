"""coupe_detail: everything on and in the coupe's skin that is not the skin itself.

openings(skin)        outlines that coupe.cut_panels() cuts into the skin: lamp covers, grille, intakes, the side
                      scoops, the bonnet vents, the plate recess, the rear corner vents
bumper_wing_line(skin), tail_panel_half(), valance_half()   more lines and areas for cut_panels()
build_front(skin)     lamp units behind the headlamp covers, grille, lower and corner intakes, splitter, plate
build_rear(skin)      tail lamp units, plate recess, lip spoiler, corner vents with reflectors, diffuser, exhausts
build_exterior(skin, dlo_front, handle, belt_z)  mirrors, door handles, side scoops, bonnet louvres, sill blades,
                      wipers, aerial
build_cabin(glass_cuts)  trim inside the pillars and roof (glass cut out), door cards, dashboard, wheel, seats
build_underside()     floor panels and wheel-arch liners

`skin` is a kit.Skin of the closed, uncut shell: every part is placed by dropping view points onto it.
Outlines that wrap a corner are guide points dropped onto the skin: ('f', x, z) front view, ('r', x, z) rear view,
('s', y, z) side view, ('t', x, y) top view; guides() turns them into the coordinates of the cutting view.
The builders shared with the saloon (bucket, bar, slats, lathe, plate, rounded_box ...) come from saloon_detail.
"""
import math

import bmesh
import bpy
from mathutils import Vector

from lib import cut, kit
from lib.cut import View
from lib.kit import M, fine
from lib.loft import Curve, lerp
from saloon_detail import bar, both_sides, bucket, lathe, mirror_half, plate, rounded_box, slats
import coupe_shape as S
import fine_detail as fd

NAME = S.NAME
FRONT, REAR, TOP, SIDE = View.front(), View.rear(), View.top(), View.side()
LAMP_F, LAMP_R = View.yaw(40, True), View.yaw(40, False)
GUIDE_VIEW = {'f': FRONT, 'r': REAR, 's': SIDE, 't': TOP}
X, Z = Vector((1, 0, 0)), Vector((0, 0, 1))
Z_CHIN = 0.232                       # below this the front bumper is black
# the diffuser's ramp (y, z): from the floor behind the rear axle steeply up, then just above the body's lower edge
DIFFUSER = ((S.Y_RA - 0.30, S.CLEARANCE + 0.05), (S.Y_RA - 0.36, 0.295), (S.Y_R_END - S.TAIL_FACE[0][1], S.TAIL_FACE[0][0] - 0.008))
PLATE = dict(w=0.305, h=0.152, cols=3)


def guides(skin, view, pts):
    """Guide points (kind, a, b) dropped onto the skin and seen from `view`: (u, v) pairs."""
    return [view.uv(skin.drop(GUIDE_VIEW[k], a, b)[0]) for k, a, b in pts]


# ---------------------------------------------------------------- outlines
def headlamp_outline(skin):
    """A slim unit under the brow, from beside the grille round the corner to a point on the wing."""
    g = [('f', 0.535, 0.632), ('f', 0.520, 0.712), ('f', 0.70, 0.717), ('f', 0.83, 0.721), ('s', 2.03, 0.723),
         ('s', 1.90, 0.718), ('s', 1.955, 0.668), ('f', 0.84, 0.650), ('f', 0.70, 0.640)]
    return cut.fillet(guides(skin, LAMP_F, g), [0.014, 0.014, 0, 0, 0, 0.012, 0.02, 0, 0], 3)


def bumper_wing_line(skin):
    """The cut between the front bumper and the wing (corner view): from the lamp's lower edge down to the arch."""
    a, b = (Vector(p) for p in guides(skin, LAMP_F, [('s', 1.955, 0.668), ('f', 0.84, 0.650)]))     # that edge of the lamp
    e = (b - a).normalized()
    down = Vector((e.y, -e.x)) * (1 if e.x > 0 else -1)
    start = a.lerp(b, 0.4)                               # it leaves the edge squarely: the cut's end cap stays on the edge
    return [tuple(start), tuple(start + 0.02 * down)] + guides(skin, LAMP_F, [('s', 1.90, 0.60), ('s', fine(1.700, 1.69), 0.545)])


def grille_half():
    """The upper grille (front view, closed across the centre): wide under the brow, narrower at its base."""
    return cut.fillet([(-0.02, 0.695), (0.465, 0.695), (0.395, 0.470), (-0.02, 0.470)], [0, 0.03, 0.04, 0], 3)


def intake_half():
    """The lower intake (front view, closed across the centre), wider at its base."""
    return cut.fillet([(-0.02, 0.400), (0.50, 0.400), (0.565, 0.262), (-0.02, 0.262)], [0, 0.03, 0.035, 0], 3)


def corner_intake_outline(skin):
    g = [('f', 0.665, 0.435), ('f', 0.85, 0.470), ('f', 0.865, 0.300), ('f', 0.705, 0.268)]
    return cut.fillet(guides(skin, LAMP_F, g), [0.012, 0.025, 0.03, 0.012], 3)


def taillamp_outline(skin):
    """A level band under the deck's lip, from the black centre panel round the corner onto the haunch."""
    g = [('r', 0.37, 0.915), ('r', 0.37, 1.000), ('r', 0.62, 1.003), ('r', 0.80, 1.006), ('s', -2.30, 1.008),
         ('s', -2.14, 1.000), ('s', -2.19, 0.945), ('s', -2.31, 0.925), ('r', 0.82, 0.918), ('r', 0.62, 0.916)]
    return cut.fillet(guides(skin, LAMP_R, g), [0.012, 0.012, 0, 0, 0, 0.012, 0.02, 0, 0, 0], 3)


def tail_panel_half():
    """The black panel between the tail lamps (rear view, closed across the centre); its ends run under the lamps."""
    return [(-0.02, 0.925), (0.385, 0.925), (0.385, 0.990), (-0.02, 0.990)]


def plate_recess_half():
    return cut.fillet([(-0.02, 0.688), (0.215, 0.688), (0.195, 0.512), (-0.02, 0.512)], [0, 0.02, 0.02, 0], 3)


def rear_vent_outline(skin):
    g = [('r', 0.745, 0.500), ('r', 0.85, 0.520), ('r', 0.86, 0.655), ('r', 0.765, 0.640)]
    return cut.fillet(guides(skin, LAMP_R, g), 0.012, 3)


def valance_half():
    """The black lower edge of the rear bumper (rear view, closed across the centre): the diffuser hangs below."""
    return cut.fillet([(-0.02, 0.455), (0.56, 0.455), (0.70, 0.375), (0.70, 0.30), (-0.02, 0.30)], [0, 0.04, 0, 0, 0], 3)


SCOOP = [(-0.700, 0.450), (-0.838, 0.440), (-0.900, 0.600), (-0.958, 0.695), (-0.835, 0.600)]   # side view


def scoop_outline():
    """The scoop in the rear quarter: the door's hollow runs into it; its rear edge follows the arch."""
    return cut.fillet(SCOOP, [0.012, 0.02, 0, 0.008, 0], 3)


VENT = [(0.120, 1.420), (0.270, 1.420), (0.315, 1.200), (0.165, 1.200)]       # top view, on the power dome


def vent_outline():
    return cut.fillet(VENT, 0.015, 2)


def openings(skin):
    """What coupe.cut_panels() cuts into the right half of the skin:
    (view, closed outline, width of a gloss black frame or 0, what the inside becomes: a body slot or 'hole')."""
    return [
        (LAMP_F, headlamp_outline(skin), 0, 'Lens'),
        (LAMP_R, taillamp_outline(skin), 0, 'Lens Red'),
        (FRONT, grille_half(), 0.012, 'hole'),
        (FRONT, intake_half(), 0, 'hole'),
        (LAMP_F, corner_intake_outline(skin), 0, 'hole'),
        (REAR, plate_recess_half(), 0, 'hole'),
        (LAMP_R, rear_vent_outline(skin), 0, 'hole'),
        (SIDE, scoop_outline(), 0, 'hole'),
        (TOP, vent_outline(), 0, 'hole'),
    ]


# ---------------------------------------------------------------- shared builders
def _loft(name, rings, material, caps=(True, True), sharp=35):
    """A tube through closed rings of points (all the same length), its ends capped or left open."""
    n = len(rings[0])
    verts = [p for r in rings for p in r]
    faces = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j)
             for i in range(len(rings) - 1) for j in range(n)]
    if caps[0]:
        faces.append(tuple(range(n - 1, -1, -1)))
    if caps[1]:
        faces.append(tuple((len(rings) - 1) * n + j for j in range(n)))
    ob = kit.recalc(kit.mesh(name, verts, faces, M[material]))
    return kit.sharp_by_angle(ob, sharp) if sharp else ob


def _blade(name, plan, ring, material, caps=(True, True)):
    """A section swept along a path of plan points (x, y, z): `ring` is (out, up) offsets, out along the path's
    outward normal in plan (to the right of its direction of travel)."""
    rings = []
    for i, p in enumerate(plan):
        a, b = Vector(plan[max(i - 1, 0)]), Vector(plan[min(i + 1, len(plan) - 1)])
        t = (b - a).normalized()
        out = Vector((t.y, -t.x, 0.0)).normalized()
        if abs(p[0]) < 1e-6:
            out = Vector((0, math.copysign(1.0, out.y), 0))        # on the centre plane: straight ahead or back
        rings.append([Vector(p) + out * u + Z * v for u, v in ring])
    return _loft(name, rings, material, caps)


def _across(skin, view, pts, back, width, depth, name, material):
    """Bars across an opening: one per pair of view points (its two ends)."""
    return [bar(skin, view, [a, ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), b], back, width, depth, f'{name}{i}', material)
            for i, (a, b) in enumerate(pts)]


def _edge_x(poly, i, j, t):
    """A point of an outline's edge i -> j at parameter t."""
    return lerp(poly[i][0], poly[j][0], t), lerp(poly[i][1], poly[j][1], t)


# ---------------------------------------------------------------- front
def build_front(skin):
    parts = []
    # ---- headlamps: a black tub behind the clear cover; a light strip up the inner end and along the base, two
    # projector modules, an amber marker in the outer end
    hl = headlamp_outline(skin)
    unit = [bucket(skin, LAMP_F, hl, 0.075, 'hl_tub', wall='Trim Black', back='Gloss Black')]
    drl = guides(skin, LAMP_F, [('f', 0.548, 0.700), ('f', 0.556, 0.650), ('f', 0.70, 0.655), ('f', 0.84, 0.664),
                                ('s', 2.03, 0.672), ('s', 1.975, 0.677)])
    unit += (fd.light_guide(skin, LAMP_F, drl, 0.010, 0.010, 'Headlight', 'hl_drl') if kit.FINE else
             [bar(skin, LAMP_F, drl, 0.010, 0.011, 0.012, 'hl_drl', 'Headlight')])
    sig = guides(skin, LAMP_F, [('f', 0.80, 0.700), ('s', 2.03, 0.704), ('s', 1.95, 0.704)])
    unit.append(bar(skin, LAMP_F, sig, 0.022, 0.009, 0.010, 'hl_sig', 'Signallight'))
    fwd = (LAMP_F.w + Vector((0, 1, 0))).normalized()
    for i, g in enumerate((('f', 0.615, 0.686), ('f', 0.745, 0.691))):
        p = skin.drop(LAMP_F, *guides(skin, LAMP_F, [g])[0])[0] - LAMP_F.w * 0.062
        r = 0.021
        unit.append(lathe(f'hl_bezel{i}', [(r + 0.001, 0.0), (r + 0.007, 0.004), (r + 0.007, 0.040), (r, 0.044),
                                           (r, 0.030)], fine(40, 16), p, fwd, 'Chrome'))
        unit.append(lathe(f'hl_lens{i}', [(r, 0.030), (r * 0.86, 0.040), (r * 0.5, 0.047), (0.0005, 0.049)], fine(40, 16),
                          p, fwd, 'Headlight Lens'))
    parts.append(both_sides(unit, NAME + '_headlamps'))
    # ---- upper grille: the frame is a gloss black band on the skin (cut_panels); here the tub and an egg-crate
    g_in = mirror_half(cut.offset(grille_half(), 0.012))
    grille = [bucket(skin, FRONT, g_in, 0.085, 'grille_tub', wall='Trim Black', taper=0.97)]
    grille += slats(skin, FRONT, g_in, [0.508 + 0.0385 * k for k in range(5)], 0.018, 0.009, 0.028, 'grille_slat',
                    'Gloss Black', steps=10)
    grille += _across(skin, FRONT, [((x, 0.486), (x, 0.681)) for x in (-0.34 + 0.085 * k for k in range(9))],
                      0.040, 0.006, 0.020, 'grille_bar', 'Gloss Black')
    # ---- lower intake with the plate on its bars, corner intakes with the signals
    li = mirror_half(intake_half())
    grille.append(bucket(skin, FRONT, li, 0.08, 'intake_tub', wall='Trim Black', taper=0.95))
    grille += slats(skin, FRONT, li, [0.308, 0.356], 0.022, 0.008, 0.035, 'intake_slat', 'Gloss Black', steps=10)
    parts.append(kit.join(grille, NAME + '_grille'))
    parts.append(kit.join(list(plate(skin, FRONT, 0.335, 'plate_front', lift=0.002, **PLATE)), NAME + '_plate_front'))
    corner = [bucket(skin, LAMP_F, corner_intake_outline(skin), 0.05, 'corner_tub', wall='Trim Black', taper=0.85)]
    corner.append(bar(skin, LAMP_F, guides(skin, LAMP_F, [('f', 0.70, 0.405), ('f', 0.78, 0.418), ('f', 0.855, 0.432)]),
                      0.014, 0.012, 0.012, 'corner_sig', 'Signallight'))
    corner.append(bar(skin, LAMP_F, guides(skin, LAMP_F, [('f', 0.715, 0.318), ('f', 0.79, 0.332), ('f', 0.86, 0.346)]),
                      0.010, 0.010, 0.020, 'corner_fin', 'Gloss Black'))
    parts.append(both_sides(corner, NAME + '_intakes'))
    # ---- splitter: a blade under the chin, from the front arch round the nose to the centre
    edge = [(S.section(y)[1][0], y) for y in (S.Y_FA + S.ARCH_R + S.ARCH_LEG + 0.01, 1.86)]
    edge += [S.end_ring(True, a)[1][:2] for a in (0.0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.88, 1.0)]
    z = S.NOSE_FACE[0][0] - 0.008
    blade = _blade('splitter', [(x, y, z) for x, y in edge], [(0.032, 0.0), (0.032, -0.016), (-0.09, -0.016), (-0.09, 0.0)],
                   'Trim Black', caps=(True, False))
    parts.append(both_sides([blade], NAME + '_splitter'))
    return parts


# ---------------------------------------------------------------- rear
def build_rear(skin):
    parts = []
    # ---- tail lamps: a light bar along the top, round the outer end and back along the base; amber and
    # reversing strips between its arms
    unit = [bucket(skin, LAMP_R, taillamp_outline(skin), 0.045, 'tl_tub', wall='Gloss Black')]
    loop = guides(skin, LAMP_R, [('r', 0.385, 0.986), ('r', 0.62, 0.989), ('r', 0.80, 0.992), ('s', -2.30, 0.993),
                                 ('s', -2.175, 0.985), ('s', -2.205, 0.950), ('s', -2.31, 0.939), ('r', 0.82, 0.932),
                                 ('r', 0.62, 0.930), ('r', 0.385, 0.929)])
    if kit.FINE:                                          # the reversing lamp inboard, brake cells, amber round the corner
        row = lambda *g: guides(skin, LAMP_R, g)  # noqa: E731
        unit += fd.tail_unit(skin, LAMP_R, loop, [
            (row(('r', 0.402, 0.9575), ('r', 0.598, 0.9590)), 5, 0.030, 'Reverselight'),
            (row(('r', 0.622, 0.9595), ('r', 0.80, 0.962), ('s', -2.305, 0.9645)), 8, 0.030, 'Brakelight'),
            (row(('s', -2.292, 0.965), ('s', -2.222, 0.967)), 2, 0.026, 'Signallight')], height=0.010,
            dividers=[row(('r', 0.610, 0.940), ('r', 0.610, 0.979))])
    else:
        unit.append(bar(skin, LAMP_R, loop, 0.010, 0.012, 0.012, 'tl_bar', 'Brakelight'))
        sig = guides(skin, LAMP_R, [('r', 0.66, 0.960), ('r', 0.80, 0.962), ('s', -2.30, 0.964), ('s', -2.235, 0.964)])
        unit.append(bar(skin, LAMP_R, sig, 0.016, 0.010, 0.010, 'tl_sig', 'Signallight'))
        rev = guides(skin, LAMP_R, [('r', 0.42, 0.958), ('r', 0.59, 0.959)])
        unit.append(bar(skin, LAMP_R, rev, 0.016, 0.012, 0.010, 'tl_rev', 'Chrome'))
    parts.append(both_sides(unit, NAME + '_taillamps'))
    # ---- plate recess in the bumper
    parts.append(bucket(skin, REAR, mirror_half(plate_recess_half()), 0.02, NAME + '_plate_recess', wall='Paint 1', taper=0.94))
    parts.append(kit.join(list(plate(skin, REAR, 0.600, 'plate_rear', lift=-0.015, **PLATE)), NAME + '_plate_rear'))
    # ---- lip spoiler: a body-colour kick-up on the deck's trailing edge, fading out towards the corners
    rings = []
    n = fine(24, 6)
    ease = Curve(list(enumerate((1.0, 0.92, 0.82, 0.70, 0.58, 0.46, 0.36))))
    edge = [S.end_ring(False, ease(6 * i / n))[S.R_BELT][:2] for i in range(n + 1)]
    for i, (x, y) in enumerate(edge):
        a, b = Vector(edge[max(i - 1, 0)]), Vector(edge[min(i + 1, len(edge) - 1)])
        t = (b - a).normalized()
        back = Vector((t.y, -t.x, 0.0)) if i else Vector((0, -1, 0))
        k = math.sin(math.pi / 2 * min(1.0, 6 * (n - i) / n / 3))       # the kick: full, then down to nothing
        foot = skin.drop(TOP, 0.97 * x, y + 0.042)[0]
        rings.append([foot + back * (u * (k if u > 0 else 1.0)) + Z * (v * (k if v > 0 else 1.0))
                      for u, v in ((-0.055, -0.004), (0.026, -0.010), (0.040, 0.026), (0.030, 0.032))])
    trim = [both_sides([_loft('spoiler', rings, 'Paint 1', caps=(False, True))], 'spoiler')]
    # ---- corner vents with the reflectors
    vent = [bucket(skin, LAMP_R, rear_vent_outline(skin), 0.03, 'rear_vent', wall='Trim Black', taper=0.85)]
    refl = guides(skin, LAMP_R, [('r', 0.800, 0.535), ('r', 0.805, 0.585), ('r', 0.810, 0.630)])
    vent += (fd.reflector(skin, LAMP_R, refl, 0.010, 0.024) if kit.FINE else
             [bar(skin, LAMP_R, refl, 0.012, 0.024, 0.008, 'reflector', 'Reflector')])
    trim.append(both_sides(vent, 'rear_vents'))
    if kit.FINE:                                          # plate lamps, parking sensors
        trim += fd.plate_lamps([skin.drop(REAR, x, 0.6815)[0] + Vector((0, 0.005, 0)) for x in (-0.095, 0.095)], w=0.040)
        trim += fd.sensors(skin, REAR, 0.591)
    # ---- diffuser: a black ramp from the rear axle up to the bumper's lower edge, fins under it, the exhaust
    # tips below the valance
    (y0, z0), (ym, zm), (y1, z1) = DIFFUSER
    prof = [(y0, z0), (ym, zm), (y1, z1), (y1, 0.43), (y0, 0.43)]
    trim.append(_loft('diffuser', [[Vector((sx * 0.66, y, z)) for y, z in prof] for sx in (-1, 1)], 'Trim Black', sharp=20))
    yf = -1.98
    fin = [(yf, lerp(zm, z1, (ym - yf) / (ym - y1)) + 0.004), (y1 - 0.02, z1), (y1 - 0.02, 0.300), (y1 + 0.03, 0.283)]
    for x in (-0.30, -0.10, 0.10, 0.30):
        trim.append(_loft('fin', [[Vector((x + dx, y, z)) for y, z in fin] for dx in (-0.006, 0.006)], 'Trim Black', sharp=20))
    for sx in (1, -1):
        p, r = Vector((sx * 0.47, y1 - 0.045, 0.328)), 0.050
        if kit.FINE:
            trim += fd.tail_pipe(f'exhaust{sx}', p + Vector((0, -0.006, 0)), r, length=0.11)
            continue
        trim.append(lathe(f'exhaust{sx}', [(r - 0.006, -0.10), (r - 0.006, 0.0), (r - 0.003, 0.006), (r, 0.0), (r + 0.002, -0.05),
                                         (r + 0.002, -0.10)], 16, p, (0, -1, 0), 'Chrome'))
        back = [p + Vector((0, 0.07, 0)) + Vector((math.cos(2 * math.pi * k / 10), 0, math.sin(2 * math.pi * k / 10))) * (r - 0.006)
                for k in range(10)]
        dark = kit.mesh(f'exhaust_dark{sx}', back, [tuple(range(10))], M['Trim Black'], smooth=False)
        if dark.data.polygons[0].normal.y > 0:
            dark.data.flip_normals()
        trim.append(dark)
    parts.append(kit.join(trim, NAME + '_rear_trim'))
    return parts


# ---------------------------------------------------------------- mirrors, handles, scoops, louvres, wipers, aerial
def _mirror(centre, name):
    """A door mirror: a pod with a long nose and a flat back where the glass sits; its lower part black."""
    a, b, c = 0.105, 0.052, 0.058
    nu, nv = fine((30, 40), (12, 16))

    def at(u, v):                                          # u: 0..1 from its foot to its tip, v: 0..1 round it
        ph, th = math.pi * u, 2 * math.pi * v
        x, r = -a * math.cos(ph), math.sin(ph)
        y, z = b * r * math.cos(th), c * r * math.sin(th)
        y = y * 1.45 if y > 0 else max(y, -0.5 * b)
        return Vector(centre) + Vector((x, y - 0.10 * abs(x), z - 0.10 * (x / a) ** 2 * c))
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
    kit.sharp_by_angle(kit.recalc(ob, merge=1e-4), 40)
    if kit.FINE:
        return [ob, *fd.ellipse_glass(name, centre, 0.084, 0.045, -0.5 * b), fd.repeater(name, at, 0.60, 0.90, -0.062, -0.030, centre)]
    n = 14
    gl = [Vector(centre) + Vector((0.084 * math.cos(2 * math.pi * k / n), -0.5 * b - 0.0015, 0.045 * math.sin(2 * math.pi * k / n) - 0.003))
          for k in range(n)]
    glass = kit.mesh(name + '_glass', gl, [tuple(range(n))], M['Chrome'], smooth=False)
    if glass.data.polygons[0].normal.y > 0:
        glass.data.flip_normals()
    return [ob, glass]


def build_exterior(skin, dlo_front, handle, belt_z):
    parts = []
    # ---- mirrors: on the door shoulder below the front corner of the side glass
    y = dlo_front - 0.105
    foot = skin.drop(SIDE, y, belt_z(y) - 0.028)[0]
    centre = (foot.x + 0.125, y - 0.01, belt_z(y) + 0.058)
    sec = [(-0.030, -0.008), (0.030, -0.008), (0.034, 0.008), (-0.026, 0.012)]          # (along y, up)
    stalk = _loft('mirror_stalk', [[Vector(o) + Vector((0, u, v)) for u, v in sec] for o in (
        (foot.x - 0.01, y, foot.z), (foot.x + 0.035, y - 0.004, centre[2] - 0.056), (foot.x + 0.075, y - 0.008, centre[2] - 0.044))],
        'Gloss Black', sharp=40)
    parts.append(both_sides(_mirror(centre, 'mirror') + [stalk], NAME + '_mirrors'))
    # ---- door handles: a bar standing off the recess cut into the skin
    zc = S.Z_CREASE(handle) - 0.014
    path = []
    n = fine(20, 6)
    for k in range(n + 1):
        t = k / n
        p = skin.drop(SIDE, handle - 0.098 + 0.196 * t, zc)[0]
        lift = 0.004 + 0.013 * math.sin(math.pi * min(1.0, max(0.0, (t - 0.02) / 0.96))) ** 0.5
        path.append((p + X * lift, Z, X))
    h = 0.0125
    ring = [(-h, -0.004), (-h * 0.7, 0.005), (h * 0.7, 0.005), (h, -0.004), (h * 0.6, -0.010), (-h * 0.6, -0.010)]
    grip = kit.sweep('handle', path, fine(fd.grip(h), ring), M['Paint 1'])
    parts.append(both_sides([kit.recalc(grip)], NAME + '_handles'))
    # ---- side scoops (a black pocket with two strakes), bonnet vents (a black tray under body-colour louvres)
    vents = [bucket(skin, SIDE, scoop_outline(), 0.045, 'scoop_tub', wall='Trim Black', taper=0.80)]
    vents += _across(skin, SIDE, [(_edge_x(SCOOP, 0, 4, t), _edge_x(SCOOP, 1, 2, t + 0.04)) for t in (0.34, 0.80)],
                     0.010, 0.012, 0.022, 'scoop_strake', 'Gloss Black')
    vents.append(bucket(skin, TOP, vent_outline(), 0.03, 'vent_tub', wall='Trim Black', taper=0.90))
    vents += _across(skin, TOP, [(_edge_x(VENT, 0, 3, t), _edge_x(VENT, 1, 2, t)) for t in (0.2, 0.5, 0.8)],
                     0.003, 0.034, 0.008, 'louvre', 'Paint 1')
    parts.append(both_sides(vents, NAME + '_vents'))
    # ---- sill blades: a black lip under each rocker, from arch to arch
    leg = S.Y_FA - S.ARCH_R - S.ARCH_LEG
    sill = [(S.W_HALF(yy) + 0.006, yy, S.Z_SILL(yy) + 0.006) for yy in (-leg + 0.004 + 2 * (leg - 0.004) * k / 6 for k in range(7))]
    parts.append(both_sides([_blade('sill_blade', sill, [(0.0, 0.0), (0.004, -0.020), (-0.075, -0.020), (-0.075, 0.0)], 'Trim Black')],
                            NAME + '_sills'))
    # ---- wipers: two blades parked along the base of the windscreen, arms from the scuttle
    wip = []
    reach = 0.62
    for i, (x0, x1, px) in enumerate(((-0.56, 0.04, 0.10), (0.06, reach, 0.64))):
        blade = []
        n = fine(24, 6)
        for k in range(n + 1):
            x = lerp(x0, x1, k / n)
            p, nrm = skin.drop(TOP, x, S.valley_y(min(abs(x), reach), True) - 0.075)
            blade.append((p + nrm * 0.012, Vector((0, 1, 0)), nrm))
        if kit.FINE:
            pivot, nrm = skin.drop(TOP, px, S.valley_y(min(abs(px), reach), True) + 0.015)
            wip += fd.wiper(f'wiper{i}', blade, pivot, nrm, Vector((0, 1, 0)))
            continue
        wip.append(kit.recalc(kit.sweep(f'wiper_blade{i}', blade, [(-0.006, -0.010), (0.006, -0.010), (0.004, 0.004), (-0.004, 0.004)],
                                        M['Trim Black'])))
        pivot, nrm = skin.drop(TOP, px, S.valley_y(min(abs(px), reach), True) + 0.015)
        wip.append(kit.recalc(kit.sweep(f'wiper_arm{i}', [(pivot + nrm * 0.012, Vector((0, 1, 0)), nrm),
                                                          (blade[3][0] + nrm * 0.004, Vector((0, 1, 0)), nrm)],
                                        [(-0.007, -0.004), (0.007, -0.004), (0.005, 0.004), (-0.005, 0.004)], M['Trim Black'])))
    parts.append(kit.join(wip, NAME + '_wipers'))
    # ---- aerial fin on the roof, ahead of the fastback glass
    if kit.FINE:
        return parts + [kit.join(fd.aerial(skin, TOP, -0.765, 'aerial', 'Gloss Black'), NAME + '_aerial')]
    rings = []
    for dy, hgt, wid in ((0.085, 0.004, 0.012), (0.03, 0.030, 0.030), (-0.03, 0.052, 0.034), (-0.075, 0.046, 0.022), (-0.09, 0.004, 0.010)):
        p = skin.drop(TOP, 0.0, -0.765 + dy)[0] - Z * 0.004
        rings.append([p - X * wid, p - X * wid * 0.55 + Z * hgt * 0.75, p + Z * hgt, p + X * wid * 0.55 + Z * hgt * 0.75, p + X * wid])
    parts.append(_loft(NAME + '_aerial', rings, 'Gloss Black', sharp=0))
    return parts


# ---------------------------------------------------------------- underside
def build_underside():
    z = S.CLEARANCE + 0.05
    half_mid, half_axle = S.W_HALF(0.0) - 0.08, S.TRACK / 2 - S.TYRE_W / 2 - 0.05
    r = S.ARCH_R + 0.04
    fa0, fa1 = S.Y_FA - r - 0.01, S.Y_FA + r + 0.01
    ra1 = S.Y_RA + r + 0.01
    m = M['Underbody']
    parts = [kit.box('ub_mid', (-half_mid, ra1, z - 0.02), (half_mid, fa0, z), m),
             kit.box('ub_fa', (-half_axle, fa0, z - 0.02), (half_axle, fa1, z + 0.02), m),
             kit.box('ub_ra', (-half_axle, DIFFUSER[0][0], z - 0.02), (half_axle, ra1, z + 0.02), m),
             kit.box('ub_nose', (-0.66, fa1, z), (0.66, S.Y_NOSE - 0.22, z + 0.02), m)]
    # wheel-arch liners: a drum over each wheel, closed on the inside
    n = 14
    for ya in (S.Y_FA, S.Y_RA):
        for sx in (1, -1):
            x0, x1 = sx * half_axle, sx * (S.W_HALF(ya) - 0.045)
            verts, faces = [], []
            for k in range(n + 1):
                a = math.pi * (k - 1) / (n - 2)              # over the wheel, then straight down behind the body's edge
                dy = r * math.cos(min(max(a, 0.0), math.pi))
                zz = S.TYRE_R + r * math.sin(a) if 0 < k < n else max(z, S.Z_SILL(ya + dy) + 0.02)
                verts += [(x0, ya + dy, zz), (x1, ya + dy, zz)]
            for k in range(n):
                faces.append((2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2))
            faces.append(tuple(2 * k for k in range(n + 1)))
            parts.append(kit.face_to(kit.mesh('liner', verts, faces, m, smooth=True), (x1, ya, S.TYRE_R)))
    return [kit.join(parts, NAME + '_underbody')]


# ---------------------------------------------------------------- cabin
def _seat(name, x, y, z, width, rear=False):
    """A bucket seat: cushion and backrest with bolsters, the headrest part of the backrest. (x, y, z) is the
    front edge of the cushion at its top. The rear ones are lower-backed and plain."""
    lm = 'Leather'
    deep = 0.42 if rear else 0.50
    p = [rounded_box(name + '_cushion', (width, deep, 0.12), (x, y - deep / 2, z - 0.06), lm, 0.04, segments=2)]
    tall = 0.56 if rear else 0.62
    back_y, back_z = y - deep - 0.04, z - 0.07 + tall / 2
    p.append(rounded_box(name + '_back', (width - 0.04, 0.11, tall), (x, back_y, back_z), lm, 0.04, tilt=0.30, segments=2))
    if rear:
        return p
    for sx in (-1, 1):
        p.append(rounded_box(name + f'_bolster{sx}', (0.07, 0.16, 0.48), (x + sx * (width / 2 - 0.025), back_y + 0.03, back_z - 0.04),
                             lm, 0.03, tilt=0.30, segments=fine(2, 1)))
        p.append(rounded_box(name + f'_thigh{sx}', (0.07, 0.44, 0.10), (x + sx * (width / 2 - 0.025), y - 0.24, z - 0.025), lm, 0.03, segments=fine(2, 1)))
    p.append(rounded_box(name + '_head', (0.25, 0.10, 0.22), (x, back_y - 0.105, back_z + tall / 2 + 0.03), lm, 0.045, tilt=0.20,
                         segments=2))
    return p


def _liner(glass_cuts):
    """The trim inside the greenhouse (pillars, roof): the skin's upper rows moved inward, the glass cut out."""
    rows = range(S.R_BELT, S.R_TOP + 1)
    ys = [0.66 - 0.145 * k for k in range(20)]
    verts = []
    for y in ys:
        sec = S.section(y)
        verts += [(sec[r][0], y, sec[r][1]) for r in rows]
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
        for a, b in keep:                                # (a black bar of the glass: the trim stays behind it)
            inside -= set(c.inside(view, [(a, 0.8), (b, 0.8), (b, 1.5), (a, 1.5)]))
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
    ys = [0.62, 0.35, 0.05, -0.25, -0.55, -0.85, -1.10, -1.36, -1.62, -1.86]
    zf = S.CLEARANCE + 0.065
    grid = []
    for y in ys:
        w, xb, de = S.W_HALF(y), S.W_HALF(y) - S.BELT_IN(y), S.DECK_E(y)
        well = max(0.0, 0.25 - abs(y - S.Y_RA) * 0.55) if y < -0.8 else 0.0     # the rear wheel well pushes the card in
        grid.append([(0.0, y, zf), (w - 0.13 - well, y, zf), (w - 0.105 - well, y, 0.26), (w - 0.105 - well, y, 0.60),
                     (w - 0.165 - well * 0.6, y, 0.645), (w - 0.165 - well * 0.6, y, 0.69), (w - 0.10 - well * 0.3, y, 0.84),
                     (xb - 0.04, y, de - 0.015)])
    n = len(grid[0])
    verts = [p for r in grid for p in r]
    faces = [(i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j) for i in range(len(ys) - 1) for j in range(n - 1)]
    faces.append(tuple(range(n)))                                     # front wall
    faces.append(tuple((len(ys) - 1) * n + j for j in range(n - 1, -1, -1)))  # rear wall
    ob = kit.mesh('tub', verts, faces, M['Interior'], smooth=False)
    if sum(p.normal.x * p.area for p in ob.data.polygons) > 0:        # the cards face the cabin
        ob.data.flip_normals()
    kit.sharp_by_angle(ob, 25)
    return [ob, kit.mirror_x(ob)]


def build_cabin(glass_cuts):
    parts = _liner(glass_cuts) + _tub()
    im = 'Interior'
    # ---- dashboard: pad under the windscreen, instrument hood, centre screen, console with a gear lever
    parts.append(rounded_box('dash', (1.52, 0.46, 0.18), (0.0, 0.36, 0.855), im, 0.06, tilt=-0.10))
    parts.append(rounded_box('dash_low', (1.46, 0.24, 0.30), (0.0, 0.27, 0.62), im, 0.04))
    parts.append(rounded_box('binnacle', (0.36, 0.20, 0.10), (-0.37, 0.24, 0.965), im, 0.04))
    parts.append(rounded_box('screen', (0.27, 0.018, 0.13), (0.0, 0.125, 0.875), 'Gloss Black', 0.006, tilt=-0.18, segments=1))
    parts.append(rounded_box('console', (0.22, 1.20, 0.24), (0.0, -0.42, 0.37), im, 0.03))
    parts.append(rounded_box('armrest', (0.20, 0.36, 0.08), (0.0, -0.60, 0.52), 'Leather', 0.03))
    parts.append(lathe('lever', [(0.011, 0.0), (0.009, 0.105), (0.026, 0.118), (0.029, 0.140), (0.020, 0.160), (0.0005, 0.166)],
                       8, (0.0, -0.20, 0.47), (0, -0.12, 1), im))
    # ---- steering wheel: rim, three spokes, boss, column (driver on the left)
    centre = Vector((-0.37, 0.005, 0.88))
    axis = Vector((0, -math.cos(math.radians(24)), math.sin(math.radians(24))))
    ring = [(0.182 + 0.016 * math.cos(2 * math.pi * k / 8), 0.016 * math.sin(2 * math.pi * k / 8)) for k in range(9)]
    parts.append(lathe('wheel_rim', ring, fine(44, 20), centre, axis, im))
    e2 = axis.cross(X).normalized()
    for ang in (0, 180, 270):
        d = X * math.cos(math.radians(ang)) + e2 * math.sin(math.radians(ang))
        side = axis.cross(d).normalized()
        parts.append(kit.sweep(f'wheel_spoke{ang}', [(centre + d * 0.03 - axis * 0.02, side, axis), (centre + d * 0.178, side, axis)],
                               [(-0.022, -0.008), (0.022, -0.008), (0.018, 0.008), (-0.018, 0.008)], M[im]))
    parts.append(lathe('wheel_boss', [(0.0005, 0.012), (0.045, 0.010), (0.062, -0.006), (0.062, -0.03), (0.03, -0.05), (0.03, -0.22)],
                       12, centre, axis, im))
    # ---- two bucket seats, a small rear bench, the shelf under the fastback glass
    for x in (-0.37, 0.37):
        parts += _seat('seat', x, -0.10, 0.435, 0.50)
        parts += _seat('rear', x * 0.92, -0.93, 0.455, 0.54, rear=True)
    parts.append(rounded_box('rear_mid', (0.16, 0.40, 0.13), (0.0, -1.14, 0.40), im, 0.04))
    parts.append(kit.box('shelf', (-0.74, -2.10, 0.925), (0.74, -1.46, 0.95), M[im]))
    for o in parts:
        if not o.name.startswith(('tub', 'shelf')):
            for p in o.data.polygons:
                p.use_smooth = True
    return [kit.join(parts, NAME + '_interior')]
