"""suv_detail: everything on and in the crossover's skin that is not the skin itself.

openings(skin)            outlines suv.cut_panels() cuts into the skin: lamp covers, grille, intake, fog pockets, plate recess
build_front(skin)         lamp units, grille bars, lower intake, fog lamps, skid plate, plate on its plinth, side markers
build_rear(skin)          tail lamp units, plate recess with garnish and handle, wiper, reflectors, skid plate
build_roof(skin, y_gate)  the spoiler over the rear screen with the high brake strip, roof rails, aerial fin
build_exterior(skin, tip, handles, belt_z)   mirrors on the doors, door handles, wipers
build_underside()         floor that follows the sills and bumpers, arch liners, silencer and exhaust tip
build_cabin(glass_cuts)   trim inside the pillars and roof (glass cut out), door cards, dashboard, wheel, seats, load cover

`skin` is a kit.Skin of the closed, uncut shell: every part is placed by dropping view points onto it. Outlines
that wrap a corner are guide points: ('f', x, z) front view, ('r', x, z) rear view, ('s', y, z) side view,
('t', x, y) top view; guides() drops them onto the skin and returns the cutting view's coordinates.
The generic builders (bucket, bar, lathe, slats, rounded_box ...) are the saloon's.
`if kit.FINE`: what only the level of the car the player drives has (fine_detail.py builds it).
"""
import math

import bmesh
import bpy
from mathutils import Vector

from lib import cut, kit
from lib.cut import View
from lib.kit import M, fine
from lib.loft import Curve, lerp, smoothstep
from saloon_detail import (_face, _fillet_open as fillet_open, _mirror_housing, _seat, bar, both_sides, bucket, close_half,
                           inset_half, lathe, mirror_half, rounded_box, slats)
import fine_detail as fd
import suv_shape as S

NAME = S.NAME
FRONT, REAR, TOP, SIDE = View.front(), View.rear(), View.top(), View.side()
LAMP_F, LAMP_R = View.yaw(40, True), View.yaw(40, False)
GUIDE_VIEW = {'f': FRONT, 'r': REAR, 's': SIDE, 't': TOP}
CLAD_T = 0.006                         # how far the cladding stands off the paint (suv.raise_cladding)
GRILLE_FRAME = 0.016


def guides(skin, view, pts):
    """Guide points (kind, a, b) dropped onto the skin and seen from `view`: (u, v) pairs."""
    return [view.uv(skin.drop(GUIDE_VIEW[k], a, b)[0]) for k, a, b in pts]


# ---------------------------------------------------------------- outlines
# slim lamps at the nose's top corners, wrapping onto the wings (corner view); [7] is where the bumper's shut line
# leaves the lower edge
HL = [('f', 0.525, 0.955), ('f', 0.495, 1.013), ('f', 0.62, 1.021), ('f', 0.76, 1.027), ('s', 2.12, 1.031),
      ('s', 1.93, 1.024), ('s', 2.02, 0.974), ('s', 2.09, 0.970), ('s', 2.14, 0.967), ('f', 0.76, 0.961), ('f', 0.62, 0.957)]
# tail lamps across the tailgate's top corners, wrapping onto the rear quarters
TL = [('r', 0.37, 1.012), ('r', 0.385, 1.068), ('r', 0.60, 1.076), ('r', 0.78, 1.086), ('s', -2.22, 1.096),
      ('s', -2.04, 1.082), ('s', -2.10, 1.008), ('s', -2.22, 0.992), ('r', 0.78, 0.989), ('r', 0.60, 0.996)]
FOG = [('f', 0.585, 0.585), ('f', 0.80, 0.600), ('f', 0.815, 0.505), ('f', 0.605, 0.482)]


def headlamp_outline(skin):
    return cut.fillet(guides(skin, LAMP_F, HL), [0.022, 0.022, 0, 0, 0, 0.014, 0.03, 0, 0, 0, 0], 4)


def taillamp_outline(skin):
    return cut.fillet(guides(skin, LAMP_R, TL), [0.022, 0.022, 0, 0, 0, 0.014, 0.03, 0, 0, 0], 4)


def fog_outline(skin):
    return cut.fillet(guides(skin, LAMP_F, FOG), 0.02, 3)


def grille_half():
    """Upper grille, front view, right half from top centre round to bottom centre (the frame's outer edge)."""
    return fillet_open([(0.0, 1.000), (0.435, 1.000), (0.455, 0.942), (0.365, 0.735), (0.0, 0.735)], {1: 0.03, 2: 0.03, 3: 0.04})


def intake_half():
    """Lower intake in the cladding, front view, right half."""
    return fillet_open([(0.0, 0.542), (0.38, 0.542), (0.43, 0.452), (0.0, 0.452)], {1: 0.025, 2: 0.025})


def plate_recess_half():
    """Rear plate recess in the tailgate, rear view, right half."""
    return fillet_open([(0.0, 0.960), (0.300, 0.960), (0.270, 0.777), (0.0, 0.777)], {1: 0.025, 2: 0.025})


def openings(skin):
    """What suv.cut_panels() cuts into the right half of the skin:
    (view, closed outline, frame width or 0, what the inside becomes: a body slot name or 'hole')."""
    return [
        (LAMP_F, headlamp_outline(skin), 0, 'Lens'),
        (LAMP_R, taillamp_outline(skin), 0, 'Lens Red'),
        (FRONT, close_half(grille_half()), GRILLE_FRAME, 'hole'),
        (FRONT, close_half(intake_half()), 0, 'hole'),
        (LAMP_F, fog_outline(skin), 0, 'hole'),
        (REAR, close_half(plate_recess_half()), 0, 'hole'),
    ]


# ---------------------------------------------------------------- shared builders
def loft(name, rings, material, sharp=35):
    """A closed skin over rings of points (each ring closed, all the same length), capped at both ends."""
    n = len(rings[0])
    verts = [p for r in rings for p in r]
    faces = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j)
             for i in range(len(rings) - 1) for j in range(n)]
    faces += [tuple(range(n - 1, -1, -1)), tuple((len(rings) - 1) * n + j for j in range(n))]
    ob = kit.mesh(name, verts, faces, M[material])
    kit.recalc(ob)
    kit.sharp_by_angle(ob, sharp)
    return ob


def pad(skin, view, at, nu, nv, lift, name, material):
    """A panel standing `lift` off the skin, its edge turned back to the surface. at(s, t) -> view point, s and t 0..1."""
    top, base = [], []
    for j in range(nv + 1):
        for i in range(nu + 1):
            p, n = skin.drop(view, *at(i / nu, j / nv))
            top.append(p + n * lift)
            base.append(p - n * 0.002)
    idx = lambda i, j: j * (nu + 1) + i
    faces = [(idx(i, j), idx(i + 1, j), idx(i + 1, j + 1), idx(i, j + 1)) for j in range(nv) for i in range(nu)]
    rim = ([idx(i, 0) for i in range(nu)] + [idx(nu, j) for j in range(nv)] + [idx(i, nv) for i in range(nu, 0, -1)]
           + [idx(0, j) for j in range(nv, 0, -1)])
    m = len(top)
    faces += [(rim[k], rim[(k + 1) % len(rim)], m + (k + 1) % len(rim), m + k) for k in range(len(rim))]
    ob = kit.mesh(name, top + [base[k] for k in rim], faces, M[material])
    kit.recalc(ob)
    _face(ob, view.w)
    kit.sharp_by_angle(ob, 40)
    return ob


def plate(skin, view, zc, name, off, w=0.305, h=0.152):
    """A flat number plate (US size) on the centre line at height zc, its face `off` in front of the skin and leaning
    as the skin does there, on a black holder. UVs run 0..1 left to right as read from outside (the engine draws
    the registration on material License)."""
    lo, hi = skin.drop(view, 0.0, zc - h / 2)[0], skin.drop(view, 0.0, zc + h / 2)[0]
    up = (hi - lo).normalized()
    right = Vector((-1, 0, 0)) if view.w.y > 0 else Vector((1, 0, 0))    # the reader's right, seen from outside
    out = right.cross(up)
    c = (lo + hi) / 2 + out * off

    def quad(hw, hh, d):
        return [c + right * sx * hw + up * sz * hh + out * d for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    ob = kit.mesh(name, quad(w / 2, h / 2, 0.0), [(0, 1, 2, 3)], M['License'], smooth=False)
    uv = ob.data.uv_layers.new(name='UVMap')
    for loop in ob.data.loops:
        uv.data[loop.index].uv = ((0, 0), (1, 0), (1, 1), (0, 1))[loop.vertex_index]
    _face(ob, out)
    g = 0.012
    holder = kit.mesh(name + '_holder', quad(w / 2 + g, h / 2 + g, -0.001) + quad(w / 2 + g, h / 2 + g, -0.010),
                      [(0, 1, 2, 3), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], M['Trim Black'], smooth=False)
    kit.recalc(holder)
    _face(holder, out)
    return [ob, holder]


def shift(objs, d):
    for o in objs:
        for v in o.data.vertices:
            v.co += Vector(d)
    return objs


# ---------------------------------------------------------------- front
def build_front(skin):
    parts = []
    # ---- headlamps: a gloss black tub behind the clear cover; a light strip under its brow; three small
    # projector modules; an amber strip on the outer half
    unit = [bucket(skin, LAMP_F, headlamp_outline(skin), 0.055, 'hl_tub', wall='Gloss Black')]
    brow = guides(skin, LAMP_F, [('f', 0.535, 1.0015), ('f', 0.62, 1.008), ('f', 0.76, 1.014), ('s', 2.12, 1.018), ('s', 1.99, 1.014)])
    unit += (fd.light_guide(skin, LAMP_F, brow, 0.010, 0.010, 'Headlight', 'hl_drl') if kit.FINE else
             [bar(skin, LAMP_F, brow, 0.010, 0.011, 0.012, 'hl_drl', 'Headlight')])
    sig = guides(skin, LAMP_F, [('f', 0.80, 0.979), ('s', 2.13, 0.983), ('s', 2.03, 0.990)])
    unit.append(bar(skin, LAMP_F, sig, 0.022, 0.011, 0.010, 'hl_sig', 'Signallight'))
    fwd = (LAMP_F.w + Vector((0, 1, 0))).normalized()
    for i, x in enumerate((0.580, 0.650, 0.720)):
        u, v = guides(skin, LAMP_F, [('f', x, 0.977 + 0.003 * i)])[0]
        p = skin.drop(LAMP_F, u, v)[0] - LAMP_F.w * 0.048
        r = 0.012
        unit.append(lathe(f'hl_bezel{i}', [(r + 0.001, 0.0), (r + 0.005, 0.004), (r + 0.005, 0.032), (r, 0.036), (r, 0.024)],
                          fine(32, 12), p, fwd, 'Chrome'))
        unit.append(lathe(f'hl_lens{i}', [(r, 0.024), (r * 0.86, 0.032), (r * 0.5, 0.038), (0.0005, 0.040)], fine(32, 12), p, fwd,
                          'Headlight Lens'))
    parts.append(both_sides(unit, NAME + '_headlamps'))
    # ---- upper grille: the frame is a gloss black band on the skin (cut_panels); here the tub, bars and ribs
    g_in = mirror_half(inset_half(grille_half(), GRILLE_FRAME))
    z0, z1 = min(p[1] for p in g_in), max(p[1] for p in g_in)
    grille = [bucket(skin, FRONT, g_in, 0.07, 'grille_tub', wall='Trim Black', taper=0.97)]
    grille += slats(skin, FRONT, g_in, [lerp(z0, z1, (k + 0.5) / 6) for k in range(6)], 0.014, 0.013, 0.030, 'grille_bar',
                    'Gloss Black', steps=10)
    for x in (-0.28, -0.14, 0.0, 0.14, 0.28):
        grille.append(bar(skin, FRONT, [(x, z0 + 0.004), (x, z1 - 0.004)], 0.026, 0.009, 0.020, 'grille_rib', 'Trim Black'))
    # ---- lower intake in the cladding
    li = mirror_half(intake_half())
    grille.append(bucket(skin, FRONT, li, 0.06, 'intake_tub', wall='Trim Black', taper=0.94))
    grille += slats(skin, FRONT, li, [0.482, 0.512], 0.020, 0.009, 0.030, 'intake_bar', 'Gloss Black', steps=10)
    parts.append(kit.join(grille, NAME + '_grille'))
    # ---- fog lamps in pockets at the bumper's corners
    pocket = [bucket(skin, LAMP_F, fog_outline(skin), 0.045, 'fog_tub', wall='Trim Black', taper=0.82)]
    u, v = guides(skin, LAMP_F, [('f', 0.705, 0.542)])[0]
    p = skin.drop(LAMP_F, u, v)[0] - LAMP_F.w * 0.040
    r = 0.028
    pocket.append(lathe('fog_bezel', [(r + 0.001, 0.0), (r + 0.008, 0.004), (r + 0.008, 0.022), (r, 0.026), (r, 0.016)],
                        fine(36, 14), p, fwd, 'Chrome'))
    pocket.append(lathe('fog_lens', [(r, 0.016), (r * 0.8, 0.024), (r * 0.4, 0.029), (0.0005, 0.030)], fine(36, 14), p, fwd,
                        'Headlight Lens'))
    # ---- amber side markers on the bumper's corners
    pocket.append(bar(skin, SIDE, [(2.075, 0.71), (2.02, 0.71), (1.965, 0.71)], -0.003, 0.024, 0.008, 'marker_f', 'Signallight'))
    parts.append(both_sides(pocket, NAME + '_fog'))
    # ---- skid plate under the lower intake: a bright panel on the cladding with four slots
    skid = [pad(skin, FRONT, lambda s, t: (lerp(-1, 1, s) * lerp(0.36, 0.43, t), lerp(0.350, 0.428, t)), 10, 2,
                CLAD_T + 0.006, 'skid_f', 'Rim')]
    for x in (-0.225, -0.075, 0.075, 0.225):
        skid.append(pad(skin, FRONT, lambda s, t, x=x: (x - 0.05 + 0.10 * s, lerp(0.368, 0.408, t)), 1, 1, CLAD_T + 0.0075,
                        'skid_slot', 'Trim Black'))
    parts.append(kit.join(skid, NAME + '_skid_front'))
    parts.append(kit.join(plate(skin, FRONT, 0.640, 'plate_front', 0.012), NAME + '_plate_front'))
    return parts


# ---------------------------------------------------------------- rear
def build_rear(skin):
    parts = []
    # ---- tail lamps: a gloss black tub behind the red cover; a light bar round its edge; amber and white strips
    unit = [bucket(skin, LAMP_R, taillamp_outline(skin), 0.045, 'tl_tub', wall='Gloss Black')]
    loop = guides(skin, LAMP_R, [('s', -2.08, 1.023), ('s', -2.22, 1.008), ('r', 0.78, 1.005), ('r', 0.60, 1.011),
                                 ('r', 0.395, 1.025), ('r', 0.405, 1.056), ('r', 0.60, 1.063), ('r', 0.78, 1.072),
                                 ('s', -2.22, 1.081), ('s', -2.08, 1.071)])
    if kit.FINE:                                          # the reversing lamp inboard, brake cells, amber round the corner
        row = lambda *g: guides(skin, LAMP_R, g)  # noqa: E731
        unit += fd.tail_unit(skin, LAMP_R, loop, [
            (row(('r', 0.425, 1.040), ('r', 0.612, 1.038)), 5, 0.022, 'Reverselight'),
            (row(('r', 0.634, 1.037), ('r', 0.78, 1.039), ('s', -2.235, 1.044)), 7, 0.027, 'Brakelight'),
            (row(('s', -2.222, 1.045), ('s', -2.115, 1.047)), 3, 0.026, 'Signallight')], height=0.010,
            dividers=[row(('r', 0.623, 1.022), ('r', 0.623, 1.054)), row(('s', -2.2285, 1.028), ('s', -2.2285, 1.062))])
    else:
        unit.append(bar(skin, LAMP_R, loop, 0.008, 0.012, 0.012, 'tl_bar', 'Brakelight'))
        sig = guides(skin, LAMP_R, [('r', 0.74, 1.039), ('s', -2.24, 1.045), ('s', -2.13, 1.047)])
        unit.append(bar(skin, LAMP_R, sig, 0.016, 0.013, 0.010, 'tl_sig', 'Signallight'))
        rev = guides(skin, LAMP_R, [('r', 0.45, 1.038), ('r', 0.61, 1.038)])
        unit.append(bar(skin, LAMP_R, rev, 0.016, 0.013, 0.010, 'tl_rev', 'Chrome'))
    parts.append(both_sides(unit, NAME + '_taillamps'))
    # ---- plate recess, the plate, a bright garnish over it with the handle underneath
    pr = mirror_half(plate_recess_half())
    parts.append(bucket(skin, REAR, pr, 0.022, NAME + '_plate_recess', wall='Paint 1', taper=0.95))
    parts.append(kit.join(plate(skin, REAR, 0.861, 'plate_rear', -0.011), NAME + '_plate_rear'))
    trim = [bar(skin, REAR, [(-0.325 + 0.065 * k, 0.976) for k in range(11)], -0.006, 0.022, 0.012, 'garnish', 'Chrome')]
    p = skin.drop(REAR, 0.0, 0.950)[0]
    trim.append(kit.box('gate_handle', (-0.085, p.y - 0.002, 0.940), (0.085, p.y + 0.020, 0.957), M['Trim Black']))
    # ---- rear wiper parked along the foot of the screen
    piv, nrm = skin.drop(REAR, 0.0, 1.174)
    if kit.FINE:
        blade = [(q + n * 0.012, Vector((0, 0, 1)), n) for q, n in (skin.drop(REAR, 0.03 + 0.34 * k / 16, 1.240) for k in range(17))]
        trim += fd.wiper('rw', blade, piv, nrm, Vector((0, 0, 1)))
        trim += fd.plate_lamps([skin.drop(REAR, x, 0.951)[0] + Vector((0, 0.006, 0)) for x in (-0.150, 0.150)])
        trim += fd.sensors(skin, REAR, 0.599)
    else:
        trim.append(lathe('rw_boss', [(0.0005, 0.018), (0.013, 0.016), (0.017, 0.0)], 10, piv, nrm, 'Trim Black'))
        blade = []
        for k in range(5):
            q, n = skin.drop(REAR, 0.03 + 0.085 * k, 1.240)
            blade.append((q + n * 0.012, Vector((0, 0, 1)), n))
        trim.append(kit.recalc(kit.sweep('rw_blade', blade, [(-0.006, -0.010), (0.006, -0.010), (0.004, 0.004), (-0.004, 0.004)],
                                         M['Trim Black'])))
        trim.append(kit.recalc(kit.sweep('rw_arm', [(piv + nrm * 0.014, Vector((0, 0, 1)), nrm), (blade[2][0] + blade[2][2] * 0.005,
                                                    Vector((0, 0, 1)), blade[2][2])],
                                         [(-0.007, -0.004), (0.007, -0.004), (0.005, 0.004), (-0.005, 0.004)], M['Trim Black'])))
    # ---- red reflectors in the cladding's corners, red side markers on the quarters
    refl = guides(skin, LAMP_R, [('r', 0.60 + 0.04 * k, 0.462) for k in range(6)])
    marker = [(-2.00, 0.60), (-2.06, 0.60), (-2.12, 0.60)]
    side = (fd.reflector(skin, LAMP_R, refl, -(CLAD_T + 0.002), 0.024) + fd.reflector(skin, SIDE, marker, -0.003, 0.022, 'marker_r')
            if kit.FINE else [bar(skin, LAMP_R, refl, -(CLAD_T + 0.002), 0.024, 0.010, 'reflector', 'Reflector'),
                              bar(skin, SIDE, marker, -0.003, 0.022, 0.008, 'marker_r', 'Reflector')])
    trim.append(both_sides(side, 'reflectors'))
    parts.append(kit.join(trim, NAME + '_rear_trim'))
    # ---- skid plate across the bottom of the bumper
    skid = [pad(skin, REAR, lambda s, t: (lerp(-1, 1, s) * lerp(0.36, 0.43, t), lerp(0.392, 0.474, t)), 10, 2,
                CLAD_T + 0.006, 'skid_r', 'Rim')]
    for x in (-0.225, -0.075, 0.075, 0.225):
        skid.append(pad(skin, REAR, lambda s, t, x=x: (x - 0.05 + 0.10 * s, lerp(0.410, 0.452, t)), 1, 1, CLAD_T + 0.0075,
                        'skid_slot', 'Trim Black'))
    parts.append(kit.join(skid, NAME + '_skid_rear'))
    return parts


# ---------------------------------------------------------------- roof: spoiler, rails, aerial
def build_roof(skin, y_gate):
    parts = []
    # ---- the spoiler: the roof carried on past the lip over the rear screen; each ring is a section at one x:
    # hinge line, lip, trailing edge (top), trailing edge (bottom), and back inside the body under the lip
    half, n, rings = 0.628, 12, []
    for k in range(-n, n + 1):
        x = half * k / n
        ax = abs(x)
        y0 = y_gate - 0.004 - 1.3 * max(0.0, ax - 0.605)            # (the corner is clipped where the shut line turns back)
        a = skin.drop(TOP, ax, y0)[0]
        b = skin.drop(TOP, ax, S.Y_LIP + 0.020)[0]
        slope = (b.z - a.z) / (b.y - a.y)
        y1 = S.Y_LIP - 0.150 + 0.045 * smoothstep(0.25, half, ax)
        zl, ze = b.z + slope * (S.Y_LIP - b.y), b.z + slope * (y1 - b.y)
        rings.append([Vector((x, y0, a.z + 0.0015)), Vector((x, S.Y_LIP, zl + 0.004)), Vector((x, y1, ze + 0.004)),
                      Vector((x, y1 + 0.005, ze - 0.012)), Vector((x, S.Y_LIP - 0.005, zl - 0.070))])
    parts.append(loft(NAME + '_spoiler', rings, 'Paint 1'))
    mid = rings[n]
    lo, hi = Vector((-0.20, mid[2].y - 0.0015, mid[3].z + 0.002)), Vector((0.20, mid[2].y + 0.006, mid[2].z - 0.003))
    if kit.FINE:                                          # a black frame, sixteen lit parts with a rib between every two
        strip = [kit.box('brake_frame', lo - Vector((0.006, -0.0010, 0.0008)), hi + Vector((0.006, 0, 0.0008)), M['Gloss Black'])]
        w = 0.40 / 16
        strip += [rounded_box('brake_cell', (w - 0.0022, 0.0060, hi.z - lo.z - 0.0026), (lo.x + w * (k + 0.5), lo.y + 0.0030, (lo.z + hi.z) / 2),
                              'Brakelight High', 0.0016) for k in range(16)]
    else:
        strip = [kit.box('brake_strip', lo, hi, M['Brakelight High'])]
    # ---- roof rails: low bars along the roof's edges, their ends run down to the roof
    rails = []
    for sx in (1, -1):
        rings, count = [], fine(56, 14)
        rise = Curve([(0, 0.004), (1, 0.022), (2, 0.031)])
        for k in range(count + 1):
            y = 0.0 - 1.80 * k / count
            h = rise(14 * min(k, count - k) / count)
            x = S.roof_edge_x(y) - 0.030
            c, nrm = skin.drop(TOP, x, y)
            lo, hi = skin.drop(TOP, x - 0.019, y)[0], skin.drop(TOP, x + 0.019, y)[0]
            top = lambda dx, k: c + nrm * h * k + Vector((dx, 0, 0))  # noqa: E731
            ring = [lo - nrm * 0.003, top(-0.011, 1), top(0.011, 1), hi - nrm * 0.003]
            if kit.FINE:                                  # its upper edges rounded
                ring[1:3] = [top(-0.0145, 0.72), top(-0.0125, 0.88), top(-0.0085, 0.97), top(0, 1), top(0.0085, 0.97), top(0.0125, 0.88), top(0.0145, 0.72)]
            rings.append([Vector((sx * q.x, q.y, q.z)) for q in ring])
        rails.append(loft('rail', rings, 'Rim', sharp=50))
    parts.append(kit.join(rails + strip, NAME + '_roof_trim'))
    # ---- aerial fin
    if kit.FINE:
        return parts + [kit.join(fd.aerial(skin, TOP, -1.70, 'aerial', 'Gloss Black'), NAME + '_aerial')]
    fin = []
    for dy, hgt, wid in ((0.085, 0.004, 0.012), (0.03, 0.030, 0.030), (-0.03, 0.052, 0.034), (-0.075, 0.046, 0.022), (-0.09, 0.004, 0.010)):
        p = skin.drop(TOP, 0.0, -1.70 + dy)[0] - Vector((0, 0, 0.004))
        fin.append([p + Vector((-wid, 0, 0)), p + Vector((-wid * 0.55, 0, hgt * 0.75)), p + Vector((0, 0, hgt)),
                    p + Vector((wid * 0.55, 0, hgt * 0.75)), p + Vector((wid, 0, 0))])
    parts.append(loft(NAME + '_aerial', fin, 'Gloss Black', sharp=60))
    return parts


# ---------------------------------------------------------------- mirrors, handles, wipers
def build_exterior(skin, tip, handles, belt_z):
    parts = []
    # ---- mirrors: on the door's shoulder below the front corner of the side glass (the saloon's housing, a size up)
    y = tip[0] - 0.10
    foot = skin.drop(SIDE, y, belt_z(y) - 0.040)[0]
    centre = Vector((foot.x + 0.112, y - 0.01, belt_z(y) + 0.058))
    m = _mirror_housing(centre, 'mirror')
    for o in m:
        for v in o.data.vertices:
            d = v.co - centre
            v.co = centre + Vector((d.x * 1.10, d.y * 1.05, d.z * 1.12))
    yy, up = Vector((0, 1, 0)), Vector((0, 0, 1))
    stalk = kit.sweep('mirror_stalk', [(foot + Vector((-0.012, 0, 0)), yy, up),
                                       (Vector((foot.x + 0.035, y - 0.004, centre.z - 0.070)), yy, up),
                                       (Vector((foot.x + 0.070, y - 0.008, centre.z - 0.056)), yy, up)],
                      [(-0.040, -0.014), (0.038, -0.014), (0.042, 0.014), (-0.036, 0.018)], M['Gloss Black'])
    kit.recalc(stalk)
    kit.sharp_by_angle(stalk, 40)
    parts.append(both_sides(m + [stalk], NAME + '_mirrors'))
    # ---- door handles: a bar standing off the recess cut into the skin
    bars = []
    for i, yc in enumerate(handles):
        zc = S.Z_CREASE(yc) - 0.058
        path, n = [], fine(20, 6)
        for k in range(n + 1):
            t = k / n
            p = skin.drop(SIDE, yc - 0.098 + 0.196 * t, zc)[0]
            out = Vector((1, 0, 0))
            path.append((p + out * (0.004 + 0.014 * math.sin(math.pi * min(1.0, max(0.0, (t - 0.02) / 0.96))) ** 0.5), up, out))
        h = 0.0125
        ring = [(-h, -0.004), (-h * 0.7, 0.005), (h * 0.7, 0.005), (h, -0.004), (h * 0.6, -0.010), (-h * 0.6, -0.010)]
        bars.append(kit.recalc(kit.sweep(f'handle{i}', path, fine(fd.grip(h), ring), M['Paint 1'])))
    parts.append(both_sides(bars, NAME + '_handles'))
    # ---- wipers: two blades parked along the base of the windscreen, arms from the scuttle
    wip = []
    base = lambda x: S.valley_y(min(abs(x), 0.56), True)
    for i, (x0, x1, px) in enumerate(((-0.52, 0.02, 0.08), (0.05, 0.54, 0.575))):
        blade = []
        n = fine(24, 6)
        for k in range(n + 1):
            x = lerp(x0, x1, k / n)
            p, nrm = skin.drop(TOP, x, base(x) - 0.075)
            blade.append((p + nrm * 0.012, yy, nrm))
        if kit.FINE:
            pivot, nrm = skin.drop(TOP, px, base(px) + 0.018)
            wip += fd.wiper(f'wiper{i}', blade, pivot, nrm, yy)
            continue
        wip.append(kit.recalc(kit.sweep(f'wiper_blade{i}', blade, [(-0.006, -0.010), (0.006, -0.010), (0.004, 0.004), (-0.004, 0.004)],
                                        M['Trim Black'])))
        pivot, nrm = skin.drop(TOP, px, base(px) + 0.018)
        wip.append(kit.recalc(kit.sweep(f'wiper_arm{i}', [(pivot + nrm * 0.012, yy, nrm), (blade[3][0] + nrm * 0.004, yy, nrm)],
                                        [(-0.007, -0.004), (0.007, -0.004), (0.005, 0.004), (-0.005, 0.004)], M['Trim Black'])))
    parts.append(kit.join(wip, NAME + '_wipers'))
    return parts


# ---------------------------------------------------------------- underside
def build_underside():
    m = M['Underbody']
    half_axle = S.TRACK / 2 - S.TYRE_W / 2 - 0.05
    reach = S.W_HALF(0.0) - 0.055
    # ---- the floor: a strip that follows the sills' and the bumpers' bottom edge, narrow between the wheels
    rows = []
    for ya, sgn in ((S.Y_RA, -1), (S.Y_FA, 1)):                     # tail to rear arch ... front arch to nose
        y_end, face = (S.Y_R_END, S.TAIL_FACE) if sgn < 0 else (S.Y_F_END, S.NOSE_FACE)
        n_end = S.SUPER_R if sgn < 0 else S.SUPER_F
        tip = [(lerp(y_end, y_end + sgn * (face[0][1] - 0.02), k / 4)) for k in range(4, 0, -1)]
        seg = [(y, (S.W_HALF(y_end) - 0.075) * max(0.0, 1 - (abs(y - y_end) / face[0][1]) ** n_end) ** (1 / n_end)) for y in tip]
        seg += [(y_end, reach - 0.02), (ya + sgn * (S.ARCH_W + 0.05), reach), (ya + sgn * (S.ARCH_W + 0.05), half_axle),
                (ya - sgn * (S.ARCH_W + 0.05), half_axle), (ya - sgn * (S.ARCH_W + 0.05), reach)]
        rows += seg if sgn < 0 else seg[::-1]
    verts, faces = [], []
    for y, hw in rows:
        z = S.Z_SILL(y) + 0.025
        verts += [(-hw, y, z), (hw, y, z)]
    for k in range(len(rows) - 1):
        faces.append((2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2))
    parts = [kit.mesh('floor', verts, faces, m, smooth=False)]
    # ---- wheel-arch liners: a tub over each wheel that follows the squared arch, closed on the inside
    for ya in (S.Y_FA, S.Y_RA):
        feet = [(ya + sgn * (S.ARCH_W + 0.05), S.Z_SILL(ya + sgn * (S.ARCH_W + 0.05)) + 0.025) for sgn in (1, -1)]
        prof = feet[:1] + S.arch_points(ya, 0.022, 12) + feet[1:]
        for sx in (1, -1):
            x0, x1 = sx * half_axle, sx * (S.W_HALF(ya) - 0.040)
            verts, faces = [], []
            for y, z in prof:
                verts += [(x0, y, z), (x1, y, z)]
            for k in range(len(prof) - 1):
                faces.append((2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2))
            faces.append(tuple(2 * k for k in range(len(prof))))
            parts.append(kit.face_to(kit.mesh('liner', verts, faces, m, smooth=True), (x1, ya, S.TYRE_R)))
    # ---- silencer across the tail, a pipe to the tip under the bumper's right side
    parts.append(rounded_box('silencer', (0.62, 0.24, 0.15), (0.02, -1.99, 0.415), 'Rim Dark', 0.06, segments=2))
    tip = Vector((0.47, S.Y_R_END - S.TAIL_FACE[0][1] + 0.012, 0.332))
    r = 0.034
    if kit.FINE:
        return [kit.join(parts + fd.tail_pipe('exhaust_tip', tip, r, (0, -1, 0.06)), NAME + '_underbody')]
    parts.append(lathe('exhaust_tip', [(r - 0.005, -0.12), (r - 0.005, 0.0), (r - 0.002, 0.005), (r, 0.0), (r + 0.001, -0.06),
                                       (r - 0.004, -0.12)], 12, tip, (0, -1, 0.06), 'Chrome'))
    back = [tip + Vector((0, 0.10, 0)) + Vector((math.cos(2 * math.pi * k / 10), 0, math.sin(2 * math.pi * k / 10))) * (r - 0.005)
            for k in range(10)]
    parts.append(kit.mesh('exhaust_dark', back, [tuple(range(10))], M['Trim Black'], smooth=False))
    return [kit.join(parts, NAME + '_underbody')]


# ---------------------------------------------------------------- cabin
def _liner(glass_cuts):
    """The trim inside the greenhouse (pillars, roof, tailgate frame): the skin's upper rows moved inward, the glass
    cut out."""
    rows = range(S.R_BELT, S.R_TOP + 1)
    ease = [1 - (1 - k / S.END_STEPS) ** S.END_EASE for k in range(1, S.END_STEPS + 1)]
    grid = [[S.end_ring(False, a)[r] for r in rows] for a in reversed(ease)]
    for y in S.stations():
        if y < 1.0:
            sec = S.section(y)
            grid.append([(sec[r][0], y, sec[r][1]) for r in rows])
    verts = [p for r in grid for p in r]
    n = len(rows)
    faces = [(i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j) for i in range(len(grid) - 1) for j in range(n - 1)]
    me = bpy.data.meshes.new('liner')
    me.from_pydata(verts, [], faces)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.normal_update()
    if max(bm.faces, key=lambda f: f.calc_center_median().z).normal.z < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
        bm.normal_update()
    for v in bm.verts:
        nrm = v.normal.copy()
        if abs(v.co.x) < 1e-6:
            nrm.x = 0
        v.co -= nrm.normalized() * 0.030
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


def _tub(zf):
    """Floor and door cards with an armrest ledge, closed front and rear; narrow between the rear wheels. The floor
    rises with the rear bumper's bottom edge, or a chase camera sees it hang below."""
    ys = [0.86, 0.60, 0.30, 0.0, -0.30, -0.60, -0.82, -0.90, -1.20, -1.50, -1.80, -1.88, -2.16]
    grid = []
    for y in ys:
        w, xb, de = S.W_HALF(y), S.W_HALF(y) - S.BELT_IN(y), S.DECK_E(y)
        well = 0.20 * smoothstep(0.60, 0.50, abs(y - S.Y_RA))
        z0 = max(zf, S.Z_SILL(y) + 0.045)
        grid.append([(0.0, y, z0), (w - 0.13 - well, y, z0), (w - 0.105 - well, y, z0 + 0.06), (w - 0.105 - well, y, 0.75),
                     (w - 0.165 - well * 0.7, y, 0.795), (w - 0.165 - well * 0.7, y, 0.84), (w - 0.10 - well * 0.3, y, 0.97),
                     (xb - 0.04, y, de - 0.015)])
    n = len(grid[0])
    verts = [p for r in grid for p in r]
    faces = [(i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j) for i in range(len(ys) - 1) for j in range(n - 1)]
    faces.append(tuple(range(n)))                                              # front wall
    faces.append(tuple((len(ys) - 1) * n + j for j in range(n - 1, -1, -1)))   # rear wall
    ob = kit.mesh('tub', verts, faces, M['Interior'], smooth=False)
    _face(ob, Vector((-1, 0, 0.3)))
    kit.sharp_by_angle(ob, 25)
    return [ob, kit.mirror_x(ob)]


def build_cabin(glass_cuts):
    zf, dz = 0.300, 0.170                      # the floor; how much higher than the saloon's the seats sit
    parts = _liner(glass_cuts) + _tub(zf)
    im = 'Interior'
    # ---- dashboard: pad under the windscreen, instrument hood, centre screen, console
    parts.append(rounded_box('dash', (1.56, 0.50, 0.18), (0.0, 0.68, 1.020), im, 0.06, tilt=-0.08))
    parts.append(rounded_box('dash_low', (1.50, 0.26, 0.42), (0.0, 0.58, 0.75), im, 0.04))
    parts.append(rounded_box('binnacle', (0.36, 0.20, 0.09), (-0.38, 0.55, 1.130), im, 0.04))
    parts.append(rounded_box('screen', (0.28, 0.018, 0.14), (0.0, 0.45, 1.160), 'Gloss Black', 0.006, tilt=-0.15))
    parts.append(rounded_box('console', (0.24, 1.10, 0.30), (0.0, -0.02, zf + 0.15), im, 0.03))
    parts.append(rounded_box('armrest', (0.22, 0.36, 0.08), (0.0, -0.20, zf + 0.33), 'Leather', 0.03))
    # ---- steering wheel: rim, three spokes, boss, column (driver on the left)
    centre = Vector((-0.38, 0.375, 1.065))
    axis = Vector((0, -math.cos(math.radians(24)), math.sin(math.radians(24))))
    ring = [(0.185 + 0.016 * math.cos(2 * math.pi * k / 8), 0.016 * math.sin(2 * math.pi * k / 8)) for k in range(9)]
    parts.append(lathe('wheel_rim', ring, fine(44, 18), centre, axis, im))
    e1 = Vector((1, 0, 0))
    e2 = axis.cross(e1).normalized()
    for ang in (0, 180, 270):
        d = e1 * math.cos(math.radians(ang)) + e2 * math.sin(math.radians(ang))
        side = axis.cross(d).normalized()
        parts.append(kit.sweep(f'wheel_spoke{ang}', [(centre + d * 0.03 - axis * 0.02, side, axis), (centre + d * 0.18, side, axis)],
                               [(-0.022, -0.008), (0.022, -0.008), (0.018, 0.008), (-0.018, 0.008)], M[im]))
    parts.append(lathe('wheel_boss', [(0.0005, 0.012), (0.045, 0.010), (0.062, -0.006), (0.062, -0.03), (0.03, -0.05), (0.03, -0.22)],
                       12, centre, axis, im))
    # ---- two front seats, a rear bench with three head rests, the load cover behind it (the saloon's seats, raised)
    seats = []
    for sx in (-1, 1):                                  # (the rear bench stays inboard of the wheel-arch liners)
        seats += _seat('seat', sx * 0.38, 0.30)
        seats += _seat('rear', sx * 0.345, -0.62, width=0.54, rear=True)
    seats.append(rounded_box('rear_mid', (0.18, 0.48, 0.12), (0.0, -0.86, 0.45), 'Leather', 0.04))
    seats.append(rounded_box('rear_mid_back', (0.18, 0.10, 0.56), (0.0, -1.165, 0.78), 'Leather', 0.04, tilt=0.30))
    seats.append(rounded_box('rear_mid_head', (0.20, 0.09, 0.15), (0.0, -1.29, 1.15), 'Leather', 0.04, tilt=0.12))
    parts += shift(seats, (0, 0, dz))
    parts.append(kit.box('load_cover', (-0.62, -2.13, 1.075), (0.62, -1.26, 1.095), M[im]))
    parts.append(kit.box('load_floor', (-0.60, -2.14, 0.70), (0.60, -1.20, 0.72), M[im]))
    for o in parts:
        if not o.name.startswith(('tub', 'load')):
            for p in o.data.polygons:
                p.use_smooth = True
    return [kit.join(parts, NAME + '_interior')]
