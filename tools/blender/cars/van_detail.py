"""van_detail: everything on and in the van's skin that is not the skin itself (call van_shape.configure first).

front()                the front view that sees the nose only (what van.cut_panels cuts the nose with)
openings(skin)         outlines for van.cut_panels(): lamp covers, grille, lower intake, fog lamp pockets
taillamp_outline(skin), TAIL_SPLIT   the tail lamp's cover, and the height where its red part ends
build_front(skin)      headlamp units, grille tub and bars, lower intake, fog lamps, front plate
build_rear(skin, handle)  tail lamp units, high-level brake light, door hinges and handle, plate
build_exterior(skin, y_tip)  mirrors on arms, door handles, wipers, aerial, rub strips
build_underside()      floor, axle, exhaust, spare wheel, arch liners, mud flaps
build_cab(glass_cuts)  trim inside the glass, dashboard, steering wheel, seats; a bulkhead behind them (cargo) or
                       the passenger rows (shuttle)
build_wheel(key, centre, caliper_at)  lib.wheel's wheel with a steel rim, vent holes and a hub cap for its alloy

`skin` is a kit.Skin of the closed, uncut shell: every part is placed by dropping view points onto it. Outlines
that wrap a corner are written as guide points, ('f', x, z) on the nose, ('r', x, z) on the tail, ('s', y, z) on
the side, and on_skin() turns them into the coordinates of a corner view.
"""
import math

import bpy
import bmesh
from mathutils import Vector

from lib import cut, kit, wheel
from lib.cut import View, fillet
from lib.kit import M
from lib.loft import lerp
from saloon_detail import (bar, both_sides, bucket, close_half, inset_half, lathe, mirror_half, rounded_box, slats,
                           _face, _fillet_open)          # builders that work on any skin
import van_shape as S

REAR, SIDE, TOP = View.rear(), View.side(), View.top()
LAMP_F, LAMP_R = View.yaw(38, True), View.yaw(38, False)
GRILLE_FRAME = 0.022
FOG = (0.705, 0.452, 0.050)         # fog lamp pocket in the bumper: x, z, radius
TAIL_SPLIT = 0.865                  # tail lamp: red cover above, clear below


def front():
    return View.front(depth=S.Y_FA + 0.45)


def on_skin(skin, view, guides):
    """Guide points on the body to the view's coordinates."""
    face = {'f': View.front(), 'r': REAR, 's': SIDE}
    return [(view.uv(skin.drop(face[kind], a, z)[0])[0], z) for kind, a, z in guides]


def _both(objs, name):
    return both_sides(objs, S.NAME + '_' + name)


# ---------------------------------------------------------------- outlines
def headlamp_outline(skin):
    """A tall unit beside the grille that sweeps back along the wing under the waist crease."""
    fa = S.Y_FA
    top = lambda d: S.Z_CREASE(fa + d) - 0.020   # noqa: E731
    g = [('f', 0.455, 0.750), ('f', 0.455, 0.945), ('f', 0.70, 0.945), ('f', 0.88, 0.945), ('s', fa + 0.70, top(0.70)),
         ('s', fa + 0.61, top(0.61)), ('s', fa + 0.535, top(0.535)), ('s', fa + 0.55, top(0.535) - 0.034),
         ('s', fa + 0.70, 0.845), ('f', 0.90, 0.800), ('f', 0.70, 0.768)]
    return fillet(on_skin(skin, LAMP_F, g), [0.022, 0.022] + [0] * 9, 3)


def taillamp_outline(skin):
    """A tall lamp on the corner pillar beside the rear doors, wrapping onto the side."""
    y, x = S.Y_R_END - 0.03, S.X_REAR_DOOR + 0.028
    g = [('r', x, 0.74), ('r', x, 1.13), ('r', 0.945, 1.13), ('s', y, 1.13), ('s', y, 0.74), ('r', 0.945, 0.74)]
    return fillet(on_skin(skin, LAMP_R, g), 0.014, 3)


def grille_half():
    """Upper grille, front view, right half from top centre round to bottom centre (the frame's outer edge)."""
    return _fillet_open([(0.0, 0.947), (0.422, 0.947), (0.400, 0.646), (0.0, 0.646)], {1: 0.045, 2: 0.045})


def intake_half():
    """Lower intake in the bumper, front view, right half."""
    return _fillet_open([(0.0, 0.470), (0.50, 0.470), (0.47, 0.355), (0.0, 0.355)], {1: 0.025, 2: 0.025})


def fog_outline():
    x, z, r = FOG
    return [(x + r * math.cos(2 * math.pi * k / 12), z + r * math.sin(2 * math.pi * k / 12)) for k in range(12)]


def openings(skin):
    """What van.cut_panels() cuts into the right half of the skin: (view, closed outline, the outline of a gloss
    black frame round it or None, what the inside becomes: a body slot name or 'hole')."""
    f = front()
    return [
        (LAMP_F, headlamp_outline(skin), None, 'Lens'),
        (LAMP_R, taillamp_outline(skin), None, 'Lens Red'),
        (f, close_half(inset_half(grille_half(), GRILLE_FRAME)), close_half(grille_half()), 'hole'),
        (f, close_half(intake_half()), None, 'hole'),
        (f, fog_outline(), None, 'hole'),
    ]


# ---------------------------------------------------------------- plates
def plate(skin, view, xc, zc, name, lift=0.008, w=0.52, h=0.11, cols=7):
    """A number plate centred on xc that follows the skin across the van, on a black backing. UVs run 0..1 left to
    right as read from outside (the engine draws the registration on material License)."""
    head_on = view.w.y > 0
    out = []
    for grow, back, mat in ((0.0, 0.0, 'License'), (0.012, 0.004, 'Trim Black')):
        verts, uvs = [], []
        for i in range(cols):
            x = xc + (w / 2 + grow) * (2 * i / (cols - 1) - 1)
            p = skin.drop(view, x, zc)[0] + view.w * (lift - back)
            for z, v in ((zc - h / 2 - grow, 0.0), (zc + h / 2 + grow, 1.0)):
                verts.append((p.x, p.y, z))
                uvs.append((1 - i / (cols - 1) if head_on else i / (cols - 1), v))
        ob = kit.mesh(name, verts, [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(cols - 1)], M[mat])
        _face(ob, view.w)
        if mat == 'License':
            layer = ob.data.uv_layers.new(name='UVMap')
            for loop in ob.data.loops:
                layer.data[loop.index].uv = uvs[loop.vertex_index]
        out.append(ob)
    return kit.join(out, S.NAME + '_' + name)


# ---------------------------------------------------------------- front
def _lamp(skin, name, guide, r, lit='Headlight'):
    """A round lamp behind a cover: a bright bowl and its lens, facing between the corner view and straight ahead."""
    u, v = on_skin(skin, LAMP_F, [guide])[0]
    p = skin.drop(LAMP_F, u, v)[0] - LAMP_F.w * 0.070
    fwd = (LAMP_F.w + Vector((0, 1, 0))).normalized()
    return [lathe(name + '_bezel', [(r + 0.002, 0.0), (r + 0.012, 0.006), (r + 0.012, 0.046), (r, 0.050), (r * 0.96, 0.028)],
                  20, p, fwd, 'Chrome'),
            lathe(name + '_lens', [(r * 0.96, 0.028), (r * 0.82, 0.042), (r * 0.5, 0.052), (0.0005, 0.055)], 20, p, fwd, lit)]


def build_front(skin):
    fa, f = S.Y_FA, front()
    parts = []
    # ---- headlamps: a gloss black tub behind the clear cover; dipped and main beam; a light strip along the top;
    # an amber strip that climbs the swept-back end
    unit = [bucket(skin, LAMP_F, headlamp_outline(skin), 0.085, 'hl_tub', wall='Gloss Black', taper=0.90)]
    unit += _lamp(skin, 'hl_dip', ('f', 0.565, 0.848), 0.050) + _lamp(skin, 'hl_main', ('f', 0.735, 0.858), 0.038)
    strip = on_skin(skin, LAMP_F, [('f', 0.49 + 0.065 * k, 0.922) for k in range(7)])
    unit.append(bar(skin, LAMP_F, strip, 0.014, 0.014, 0.012, 'hl_strip', 'Headlight'))
    amber = on_skin(skin, LAMP_F, [('f', 0.84, 0.838), ('f', 0.905, 0.850), ('s', fa + 0.70, 0.885),
                                   ('s', fa + 0.62, 0.937), ('s', fa + 0.585, 0.955)])
    unit.append(bar(skin, LAMP_F, amber, 0.016, 0.020, 0.012, 'hl_amber', 'Signallight'))
    parts.append(_both(unit, 'headlamps'))
    # ---- grille: a gloss black frame on the skin (cut_panels), a tub and four bars; the bumper's lower intake
    g_in = mirror_half(inset_half(grille_half(), GRILLE_FRAME))
    grille = [bucket(skin, f, g_in, 0.07, 'grille_tub', wall='Trim Black', taper=0.97)]
    grille += slats(skin, f, g_in, [0.700 + 0.062 * k for k in range(4)], 0.014, 0.028, 0.030, 'grille_bar', 'Rim Dark', steps=10)
    li = mirror_half(intake_half())
    grille.append(bucket(skin, f, li, 0.06, 'intake_tub', wall='Trim Black', taper=0.95))
    grille += slats(skin, f, li, [0.393, 0.432], 0.018, 0.010, 0.030, 'intake_slat', 'Rim Dark', steps=10)
    parts.append(kit.join(grille, S.NAME + '_grille'))
    # ---- fog lamps in the bumper's corners
    o = skin.drop(f, *FOG[:2])[0] - Vector((0, 0.040, 0))
    fog = [bucket(skin, f, fog_outline(), 0.04, 'fog_pocket', wall='Trim Black', taper=0.78),
           lathe('fog_bezel', [(0.038, 0.0), (0.038, 0.016), (0.032, 0.020), (0.031, 0.006)], 14, o, (0, 1, 0), 'Chrome'),
           lathe('fog_lens', [(0.031, 0.006), (0.026, 0.014), (0.014, 0.019), (0.0005, 0.020)], 14, o, (0, 1, 0), 'Headlight')]
    parts.append(_both(fog, 'fog_lamps'))
    parts.append(plate(skin, f, 0.0, 0.548, 'plate_front'))
    return parts


# ---------------------------------------------------------------- rear
def build_rear(skin, handle):
    parts = []
    # ---- tail lamps: rows that follow the corner: four red, then amber and white behind the clear part
    tl = taillamp_outline(skin)
    us = [p[0] for p in tl]
    u0, u1 = min(us) + 0.016, max(us) - 0.012
    row = lambda z, h, mat, name: bar(skin, LAMP_R, [(lerp(u0, u1, k / 5), z) for k in range(6)], 0.012, h, 0.012,   # noqa: E731
                                      name, mat)
    unit = [bucket(skin, LAMP_R, tl, 0.045, 'tl_tub', wall='Gloss Black', taper=0.90)]
    unit += [row(0.905 + 0.06 * k, 0.044, 'Brakelight', f'tl_red{k}') for k in range(4)]
    unit += [row(0.822, 0.046, 'Signallight', 'tl_amber'), row(0.768, 0.032, 'Reverselight', 'tl_reverse')]
    parts.append(_both(unit, 'taillamps'))
    # ---- on the doors: a high-level brake light over them, hinges on the outer edges, the handle in its recess; a
    # reflector at each end of the bumper
    zt = S.door_z()[2]
    trim = [bar(skin, REAR, [(-0.16 + 0.064 * k, S.HEIGHT - 0.135) for k in range(6)], -0.008, 0.026, 0.014, 'brake_bar',
                'Brakelight High')]
    x0, x1, z0, z1 = handle
    trim.append(_handle(skin, REAR, (x0 + x1) / 2, (z0 + z1) / 2, 'rear_handle', 0.07))
    hinges, n = [], 3 if zt > 2.2 else 2
    for k in range(n):
        z, x = lerp(1.30, zt - 0.12, k / (n - 1)), S.X_REAR_DOOR
        y = skin.drop(REAR, x, z)[0].y
        hinges.append(kit.box('hinge', (x - 0.045, y - 0.014, z - 0.04), (x + 0.045, y + 0.002, z + 0.04), M['Trim Black']))
        hinges.append(lathe('hinge_pin', [(0.0005, -0.052), (0.012, -0.05), (0.012, 0.05), (0.0005, 0.052)], 8,
                            (x + 0.012, y - 0.018, z), (0, 0, 1), 'Trim Black'))
    hinges.append(bar(skin, REAR, [(0.60, 0.525), (0.69, 0.525), (0.78, 0.525)], -0.004, 0.034, 0.008, 'reflector', 'Reflector'))
    trim.append(both_sides(hinges, 'hinges'))
    parts.append(kit.join(trim, S.NAME + '_rear_trim'))
    # ---- the plate on the left door, a lamp bar over it
    parts.append(plate(skin, REAR, -0.43, 0.86, 'plate_rear'))
    parts.append(bar(skin, REAR, [(-0.63, 0.945), (-0.23, 0.945)], -0.014, 0.022, 0.016, S.NAME + '_plate_lamp', 'Trim Black'))
    return parts


# ---------------------------------------------------------------- mirrors, handles, wipers, aerial, rub strips
def _mirror(skin, y_tip):
    """A tall van mirror: main glass over a wide-angle one in a black housing with an indicator strip on its
    front, on two arms from the door."""
    y = y_tip - 0.07
    zb = S.DECK_E(y)
    x0 = skin.drop(SIDE, y, zb - 0.035)[0].x
    c = Vector((x0 + 0.215, y + 0.03, zb + 0.235))
    parts = [rounded_box('mirror_housing', (0.19, 0.105, 0.40), c, 'Trim Black', 0.022, segments=2),
             rounded_box('mirror_foot', (0.035, 0.13, 0.10), (x0 + 0.005, y, zb - 0.035), 'Trim Black', 0.012)]
    for z0, z1 in ((-0.030, 0.165), (-0.165, -0.060)):
        yy = c.y - 0.0535
        glass = kit.mesh('mirror_glass', [(c.x - 0.067, yy, c.z + z0), (c.x + 0.067, yy, c.z + z0), (c.x + 0.067, yy, c.z + z1),
                                          (c.x - 0.067, yy, c.z + z1)], [(0, 1, 2, 3)], M['Chrome'], smooth=False)
        _face(glass, Vector((0, -1, 0)))
        parts.append(glass)
    parts.append(kit.box('mirror_lamp', (c.x - 0.07, c.y + 0.049, c.z + 0.10), (c.x + 0.08, c.y + 0.056, c.z + 0.122),
                         M['Signallight']))
    fore, up = Vector((0, 1, 0)), Vector((0, 0, 1))
    for z_in, z_out in ((-0.05, 0.10), (-0.015, 0.27)):
        path = [(Vector((x0, y, zb + z_in)), fore, up), (Vector((c.x - 0.085, y + 0.02, zb + z_out)), fore, up)]
        arm = kit.sweep('mirror_arm', path, [(-0.016, -0.012), (0.016, -0.012), (0.016, 0.012), (-0.016, 0.012)], M['Trim Black'])
        parts.append(kit.recalc(arm))
    return parts


def _handle(skin, view, a, b, name, half=0.088):
    """A pull handle: a black bar across its recess at view point (a, b), bowed out in the middle."""
    path = []
    for k in range(7):
        t = k / 6
        p = skin.drop(view, a + half * (2 * t - 1), b)[0]
        path.append((p + view.w * (0.003 + 0.012 * math.sin(math.pi * t) ** 0.5), view.v, view.w))
    h = 0.015
    ring = [(-h, -0.004), (-h * 0.7, 0.005), (h * 0.7, 0.005), (h, -0.004), (h * 0.6, -0.010), (-h * 0.6, -0.010)]
    return kit.recalc(kit.sweep(name, path, ring, M['Trim Black']))


def build_exterior(skin, y_tip):
    fa = S.Y_FA
    parts = [_both(_mirror(skin, y_tip), 'mirrors')]
    # ---- door handles in their recesses: both cab doors, the sliding door (kerb side)
    ys = S.door_y() + 0.16, S.slide_door()[0] - 0.16
    cab, slide = (_handle(skin, SIDE, y, S.handle_z(y), 'handle') for y in ys)
    parts.append(kit.join([cab, kit.mirror_x(cab), slide], S.NAME + '_handles'))
    # ---- wipers parked along the foot of the windscreen, arms from the scuttle
    face, wip = View.front(), []
    for i, (xa, xb, px) in enumerate(((-0.66, -0.02, 0.04), (0.04, 0.68, 0.72))):
        blade = []
        for k in range(7):
            x = lerp(xa, xb, k / 6)
            p, nrm = skin.drop(face, x, S.deck_z(abs(x), S.valley_y(abs(x))) + 0.075)
            blade.append((p + nrm * 0.014, nrm.cross(Vector((1, 0, 0))).normalized(), nrm))
        ring = [(-0.007, -0.012), (0.007, -0.012), (0.004, 0.004), (-0.004, 0.004)]
        wip.append(kit.recalc(kit.sweep(f'wiper_blade{i}', blade, ring, M['Trim Black'])))
        pivot, up = skin.drop(TOP, px, S.valley_y(abs(px)) + 0.035)
        mid, side, nrm = blade[3]
        arm = [(pivot + up * 0.012, Vector((0, 1, 0)), up), (mid + nrm * 0.008, side, nrm)]
        ring = [(-0.008, -0.005), (0.008, -0.005), (0.006, 0.005), (-0.006, 0.005)]
        wip.append(kit.recalc(kit.sweep(f'wiper_arm{i}', arm, ring, M['Trim Black'])))
    parts.append(kit.join(wip, S.NAME + '_wipers'))
    # ---- a short aerial at the front of the roof
    p = skin.drop(TOP, -0.55, fa - 0.95)[0]
    axis = Vector((0, -0.45, 0.89)).normalized()
    parts.append(lathe(S.NAME + '_aerial', [(0.012, 0.0), (0.012, 0.018), (0.006, 0.030), (0.004, 0.26), (0.0005, 0.265)], 6,
                       p - axis * 0.006, axis, 'Trim Black'))
    # ---- rub strips low on the side: between the arches, and from the rear arch to the bumper's end
    ring, strips = [(-0.004, -0.05), (0.009, -0.045), (0.009, 0.045), (-0.004, 0.05)], []
    gap = S.ARCH_R + S.ARCH_LEG + 0.03
    for y0, y1 in ((fa - gap, S.Y_RA + gap), (S.Y_RA - gap, S.Y_TAIL + 0.36)):
        if y0 - y1 < 0.12:
            continue
        path = []
        for k in range(9):
            p, n = skin.drop(SIDE, lerp(y0, y1, k / 8), 0.52)
            path.append((p, Vector((n.x, 0, 0)).normalized(), Vector((0, 0, 1))))
        strips.append(kit.sweep('rub_strip', path, ring, M['Trim Black']))
    parts.append(_both(strips, 'rub_strips'))
    return parts


# ---------------------------------------------------------------- underneath
def build_underside():
    fa, ra, m = S.Y_FA, S.Y_RA, M['Underbody']
    half, gap = S.TRACK / 2 - S.TYRE_W / 2 - 0.05, S.ARCH_R + 0.02
    under = [kit.box('floor', (-0.93, ra + gap, 0.32), (0.93, fa - gap, 0.40), m),
             kit.box('floor_fa', (-half, fa - gap, 0.34), (half, fa + gap, 0.44), m),
             kit.box('floor_ra', (-half, ra - gap, 0.36), (half, ra + gap, 0.46), m),
             kit.box('floor_nose', (-0.86, fa + gap, 0.305), (0.86, S.Y_NOSE - 0.26, 0.38), m),
             kit.box('floor_tail', (-0.90, S.Y_TAIL + 0.14, 0.36), (0.90, ra - gap, 0.43), m),
             kit.box('sump', (-0.28, fa - 0.05, 0.22), (0.28, fa + 0.42, 0.34), m),
             kit.box('tank', (-0.80, ra + 0.75, 0.24), (-0.38, ra + 1.75, 0.33), m),
             kit.box('silencer', (0.34, ra + 0.75, 0.22), (0.62, ra + 1.45, 0.32), m)]
    for x in (-0.50, 0.50):                              # leaf springs
        under.append(kit.box('spring', (x - 0.035, ra - 0.47, 0.285), (x + 0.035, ra + 0.47, 0.315), m))
    diff = S.TYRE_R - S.CLEARANCE                        # the differential is the lowest point: the ground clearance
    under.append(lathe('axle', [(0.045, -half - 0.03), (0.045, -0.20), (diff - 0.02, -0.10), (diff, 0.0), (diff - 0.02, 0.10),
                                (0.045, 0.20), (0.045, half + 0.03)], 12, (0.0, ra, S.TYRE_R), (1, 0, 0), 'Underbody'))
    under.append(lathe('exhaust', [(0.028, 0.0), (0.028, fa - ra - 1.6)], 8, (0.48, ra + 1.45, 0.27), (0, 1, 0), 'Underbody'))
    # the spare wheel under the rear overhang
    under.append(lathe('spare', [(0.0005, 0.0), (0.18, 0.0), (0.29, 0.012), (0.31, 0.04), (0.31, 0.10)], 16,
                       (0.0, (ra - gap + S.Y_TAIL + 0.14) / 2, 0.26), (0, 0, 1), 'Tyre'))
    for ya in (fa, ra):                                  # arch liners: a drum over each wheel, closed on the inside
        r, n = S.ARCH_R + 0.012, 12
        arc = [(ya + r * math.cos(math.pi * k / n), max(0.34, S.TYRE_R + r * math.sin(math.pi * k / n))) for k in range(n + 1)]
        verts = [(x, y, z) for y, z in arc for x in (half, S.W_HALF(ya) - S.TUCK - 0.008)]
        faces = [(2 * k, 2 * k + 2, 2 * k + 3, 2 * k + 1) for k in range(n)] + [tuple(range(2 * n, -1, -2))]
        liner = kit.mesh('liner', verts, faces, m, smooth=False)
        under += [liner, kit.mirror_x(liner)]
    flap = kit.box('mud_flap', (S.TRACK / 2 - 0.15, ra - S.ARCH_R - 0.05, 0.20), (S.TRACK / 2 + 0.125, ra - S.ARCH_R - 0.035, 0.46),
                   M['Trim Black'])
    under += [flap, kit.mirror_x(flap)]
    return [kit.join(under, S.NAME + '_underbody')]


# ---------------------------------------------------------------- cab and passenger space
Z_FLOOR = 0.60


def _liner(ys, tail, glass_cuts):
    """The trim inside the body above the belt (pillars, header, roof, the shuttle's walls): the skin's upper rows
    moved inward, the glass cut out. tail: carried on round the rear doors. Returns both halves, and the last
    ring of points (for the bulkhead that closes a cab)."""
    rows = range(S.R_BELT, S.R_TOP + 1)
    rings = [[(x, y, z) for x, z in S.section(y)] for y in ys]
    if tail:
        rings += [S.end_ring(False, 1 - (1 - k / S.END_STEPS) ** S.END_EASE) for k in range(1, S.END_STEPS + 1)]
    n = len(rows)
    faces = [(i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j) for i in range(len(rings) - 1) for j in range(n - 1)]
    me = bpy.data.meshes.new('liner')
    me.from_pydata([r[i] for r in rings for i in rows], [], faces)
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
        v.co -= nrm.normalized() * 0.03
    bm.verts.ensure_lookup_table()
    last = [bm.verts[(len(rings) - 1) * n + j].co.copy() for j in range(n)]
    bm.normal_update()
    c = cut.Cutter(bm, snap=0.0)
    kill = set()
    for view, outline, keep in glass_cuts:
        c.cut(view, outline, closed=True)
        for band in keep:
            c.cut(view, band, closed=True)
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
    return [ob, kit.mirror_x(ob)], last


def _seat(name, x, y, width, heads=1):
    """Cushion, backrest, headrests and a base; x the seat's centre, y the cushion's front edge."""
    z = Z_FLOOR
    p = [rounded_box(name + '_cushion', (width, 0.46, 0.12), (x, y - 0.23, z + 0.40), 'Seat', 0.035),
         rounded_box(name + '_back', (width - 0.02, 0.10, 0.58), (x, y - 0.50, z + 0.72), 'Seat', 0.035, tilt=0.16),
         kit.box(name + '_base', (x - width / 2 + 0.05, y - 0.42, z), (x + width / 2 - 0.05, y - 0.06, z + 0.34), M['Interior'])]
    for k in range(heads):
        hx = x + (k - (heads - 1) / 2) * (width / heads)
        p.append(rounded_box(name + '_head', (0.24, 0.085, 0.17), (hx, y - 0.565, z + 1.09), 'Seat', 0.03, tilt=0.10))
    return p


def build_cab(glass_cuts):
    fa, im = S.Y_FA, 'Interior'
    y_bulk = S.Y_B - 0.05
    ys = [fa + 0.06 - 0.152 * k for k in range(11)]
    if S.WINDOWS:
        n = math.ceil((ys[-1] - S.Y_R_END) / 0.45)
        ys += [lerp(ys[-1], S.Y_R_END, k / n) for k in range(1, n + 1)]
    parts, last = _liner(ys, S.WINDOWS, glass_cuts)
    y_end = S.Y_R_END - 0.03 if S.WINDOWS else y_bulk
    xw = S.W_HALF(0.0) - S.BELT_IN - 0.045
    zb = S.DECK_E(0.0)
    # ---- floor, the walls below the belt, the wall under the dashboard
    parts += [kit.box('cab_floor', (-xw, y_end, Z_FLOOR - 0.04), (xw, fa - 0.30, Z_FLOOR), M[im]),
              kit.box('cab_front', (-xw, fa - 0.34, Z_FLOOR), (xw, fa - 0.30, zb), M[im])]
    for x in (-xw - 0.03, xw):
        parts.append(kit.box('cab_side', (x, y_end, Z_FLOOR), (x + 0.03, fa - 0.05, zb - 0.01), M[im]))
    if not S.WINDOWS:               # the bulkhead behind the seats closes the cab off from the load space
        y = last[0].y
        ring = [tuple(p) for p in last] + [(-p.x, p.y, p.z) for p in reversed(last[:-1])]
        ring += [(-last[0].x, y, Z_FLOOR), (last[0].x, y, Z_FLOOR)]
        parts.append(kit.mesh('bulkhead', ring, [tuple(range(len(ring)))], M[im], smooth=False))
    # ---- dashboard: pad under the windscreen, the lower dash, instrument hood, a screen
    parts += [rounded_box('dash', (1.70, 0.46, 0.14), (0.0, fa - 0.31, 1.275), im, 0.05, tilt=-0.06),
              rounded_box('dash_low', (1.66, 0.22, 0.44), (0.0, fa - 0.42, 1.02), im, 0.04),
              rounded_box('binnacle', (0.38, 0.22, 0.08), (-0.45, fa - 0.42, 1.375), im, 0.03),
              rounded_box('screen', (0.24, 0.02, 0.14), (0.0, fa - 0.545, 1.27), 'Gloss Black', 0.006, tilt=-0.2)]
    # ---- steering wheel: rim, three spokes, boss and column (driver on the left)
    centre = Vector((-0.45, fa - 0.64, 1.27))
    axis = Vector((0, -math.cos(math.radians(36)), math.sin(math.radians(36))))
    rim = [(0.185 + 0.015 * math.cos(2 * math.pi * k / 7), 0.015 * math.sin(2 * math.pi * k / 7)) for k in range(8)]
    parts.append(lathe('wheel_rim', rim, 18, centre, axis, im))
    e1 = Vector((1, 0, 0))
    e2 = axis.cross(e1).normalized()
    for ang in (0, 180, 270):
        d = e1 * math.cos(math.radians(ang)) + e2 * math.sin(math.radians(ang))
        side = axis.cross(d).normalized()
        spoke = [(centre + d * 0.03 - axis * 0.02, side, axis), (centre + d * 0.18, side, axis)]
        parts.append(kit.sweep(f'wheel_spoke{ang}', spoke, [(-0.022, -0.008), (0.022, -0.008), (0.018, 0.008), (-0.018, 0.008)], M[im]))
    boss = [(0.0005, 0.012), (0.045, 0.010), (0.062, -0.006), (0.062, -0.03), (0.03, -0.05), (0.03, -0.24)]
    parts.append(lathe('wheel_boss', boss, 12, centre, axis, im))
    # ---- seats: the driver's and a double passenger seat; the shuttle's rows behind them (a double on the
    # left, a single on the right where the door does not need the room)
    parts += _seat('seat_driver', -0.45, fa - 0.80, 0.50) + _seat('seat_double', 0.44, fa - 0.80, 0.84, heads=2)
    if S.WINDOWS:
        y, k = S.Y_B - 0.30, 0
        while y - 0.62 > S.Y_R_END + 0.12:
            parts += _seat(f'row{k}_left', -0.50, y, 0.76, heads=2)
            if y < S.slide_door()[1] + 0.30:
                parts += _seat(f'row{k}_right', 0.665, y, 0.43)
            y, k = y - 0.76, k + 1
    for o in parts:
        for p in o.data.polygons:
            p.use_smooth = not o.name.startswith(('cab_', 'bulkhead')) and '_base' not in o.name
    return [kit.join(parts, S.NAME + '_interior')]


# ---------------------------------------------------------------- wheels
def _scaled_wheel(src, tyre_r, bead_r, width):
    """src (a lib.wheel spec) with its tyre stretched from bead_r to tyre_r, the rim, hub and brake scaled to the
    bead and every axial size to the new width."""
    r0, r1 = src['tyre'][0][0], src['tyre_r']
    ka, kr = width / src['tyre_w'], bead_r / r0
    tyre = lambda pts: [(bead_r + (r - r0) * (tyre_r - bead_r) / (r1 - r0), x * ka) for r, x in pts]  # noqa: E731
    rim = lambda pts: [(r * kr, x * ka) for r, x in pts]  # noqa: E731
    s = dict(src, tyre_r=tyre_r, tyre_w=width, tyre=tyre(src['tyre']), grooves_inboard=tyre(src['grooves_inboard']),
             lip=rim(src['lip']), barrel=rim(src['barrel']), hub=rim(src['hub']), disc=rim(src['disc']),
             segments=32, rim_segments=28, bolt_r=src['bolt_r'] * kr,
             spoke_r=[r * kr for r in src['spoke_r']], spoke_face=[x * ka for x in src['spoke_face']])
    c = src['caliper']
    s['caliper'] = dict(c, r0=c['r0'] * kr, r1=c['r1'] * kr)
    return s


WHEEL_16 = _scaled_wheel(wheel.ALLOY_19, S.TYRE_R, 0.2085, S.TYRE_W)
# the steel wheel's centre, as (radius, axial) from the barrel in to the hub cap's edge; `vent` is the band of
# the face (between that point and the next) that holds the vent holes
STEEL = dict(
    face=[(0.1885, 0.040), (0.181, 0.064), (0.166, 0.079), (0.151, 0.082), (0.119, 0.075), (0.101, 0.060), (0.087, 0.052),
          (0.052, 0.052)],
    vent=3, holes=10,
    cap=[(0.052, 0.052), (0.050, 0.070), (0.043, 0.082), (0.025, 0.088), (0.0005, 0.089)],
    nuts=6, nut_r=0.070, nut_size=0.0095,
)


def _steel_rim(key):
    """Lip and barrel of the kit's rim, a pressed steel centre with vent holes, wheel nuts and a small hub cap."""
    m = wheel._Mesh(['Rim', 'Rim Dark', 'Chrome'])
    m.lathe(WHEEL_16['lip'], WHEEL_16['rim_segments'], 'Rim')
    m.lathe(WHEEL_16['barrel'], WHEEL_16['rim_segments'], 'Rim Dark')
    face, jv, n = STEEL['face'], STEEL['vent'], 4 * STEEL['holes']
    step = 360.0 / n

    def pt(r, x, deg):
        return (x, r * math.cos(math.radians(deg)), r * math.sin(math.radians(deg)))

    for j in range(len(face) - 1):
        (r0, x0), (r1, x1) = face[j], face[j + 1]
        for k in range(n):
            a0, a1 = k * step, (k + 1) * step
            if j != jv or k % 4 > 1:
                m.quad([pt(r0, x0, a0), pt(r0, x0, a1), pt(r1, x1, a1), pt(r1, x1, a0)], 'Rim')
            elif k % 4 == 0:                             # a vent hole over two steps: a border, a pocket, a dark floor
                a2 = a1 + step
                edge = [pt(r0, x0, a0), pt(r0, x0, a1), pt(r0, x0, a2), pt(r1, x1, a2), pt(r1, x1, a1), pt(r1, x1, a0)]
                (ra, xa), (rb, xb) = ((lerp(r0, r1, t), lerp(x0, x1, t)) for t in (0.14, 0.86))
                b0, b1 = a0 + 0.3 * step, a2 - 0.3 * step
                hole = [pt(ra, xa, b0), pt(ra, xa, b1), pt(rb, xb, b1), pt(rb, xb, b0)]
                deep = [(x - 0.018, y, z) for x, y, z in hole]
                m.quad([edge[0], edge[1], edge[2], hole[1], hole[0]], 'Rim')
                m.quad([edge[2], edge[3], hole[2], hole[1]], 'Rim')
                m.quad([edge[3], edge[4], edge[5], hole[3], hole[2]], 'Rim')
                m.quad([edge[5], edge[0], hole[0], hole[3]], 'Rim')
                for i in range(4):
                    m.quad([hole[i], hole[(i + 1) % 4], deep[(i + 1) % 4], deep[i]], 'Rim Dark')
                m.quad(deep, 'Rim Dark')
    m.lathe(STEEL['cap'], 16, 'Chrome')
    s, x0 = STEEL['nut_size'], face[-1][1]
    for k in range(STEEL['nuts']):
        ang = 360.0 * (k + 0.5) / STEEL['nuts']
        ring = [(s * math.cos(math.pi * j / 3), s * math.sin(math.pi * j / 3)) for j in range(6)]
        lo = [wheel._rot((x0 - 0.004, STEEL['nut_r'] + a, b), ang) for a, b in ring]
        hi = [wheel._rot((x0 + 0.012, STEEL['nut_r'] + a * 0.85, b * 0.85), ang) for a, b in ring]
        for j in range(6):
            m.quad([lo[j], lo[(j + 1) % 6], hi[(j + 1) % 6], hi[j]], 'Chrome')
        m.quad(hi, 'Chrome')
    return m.build(key + '_Rim', sharp=28)


def build_wheel(key, centre, caliper_at):
    """The kit's wheel (tyre, brake disc, caliper) with the steel rim in place of its alloy."""
    spec = dict(WHEEL_16, steel=STEEL['face'] + STEEL['cap'][1:], steel_hub=(len(STEEL['face']) - 1, 'Chrome'),
                holes=dict(n=STEEL['holes'], band=STEEL['vent'], at=9.0, half=6.3, inset=0.14))     # for the game's levels
    root = wheel.build_wheel(key, centre, spec=spec, caliper_at=caliper_at)
    alloy = bpy.data.objects[key + '_Rim']
    bpy.data.meshes.remove(alloy.data)
    rim = _steel_rim(key)
    if centre[0] < 0:
        for v in rim.data.vertices:
            v.co.x = -v.co.x
        rim.data.flip_normals()
    rim.parent = root
    return root
