"""van_detail: the van's placeholder parts, all placed from van_shape's numbers (call van_shape.configure first).
This is the file the detail pass grows: today it holds only what the base model needs to read right.

openings()             lamp and grille outlines that van.cut_panels() cuts into the skin: (view, outline, material)
build_exterior(skin, mirror_y)  door mirrors on arms, the lower rub strips, number plates
build_underside()      floor and chassis, axle, arch liners
build_cab(z_top)       a dark block inside the cab glass, and the shuttle's passenger space (seats and the rest come later)
WHEEL_16               lib.wheel's spec scaled to a 16 inch rim in a tall tyre
"""
import math

from mathutils import Vector

from lib import kit, wheel
from lib.cut import View, fillet
from lib.kit import M
from saloon_detail import plate             # a number plate following the skin, UVs as the loader wants them
import van_shape as S

FRONT, REAR, SIDE = View.front(depth=2.0), View.rear(), View.side()


def _rect(x0, z0, x1, z1, r):
    return fillet([(x0, z0), (x1, z0), (x1, z1), (x0, z1)], r, 3)


# ---------------------------------------------------------------- lamps and grille (placeholders: flat areas)
def openings():
    """Right-side (x >= 0) outlines; the grille is closed across the centre."""
    return [
        (FRONT, fillet([(0.50, 0.870), (0.86, 0.835), (0.95, 0.895), (0.93, 0.990), (0.52, 1.005)], 0.03, 3), 'Headlight'),
        (FRONT, _rect(-0.02, 0.655, 0.44, 0.960, 0.0), 'Gloss Black'),          # grille
        (FRONT, _rect(0.72, 0.470, 0.86, 0.530, 0.02), 'Signallight'),          # in the bumper corners
        (REAR, _rect(0.86, 0.820, 1.10, 1.120, 0.0), 'Brakelight'),            # tail lamps up the corner pillars
        (REAR, _rect(0.86, 0.660, 1.10, 0.815, 0.0), 'Signallight'),
    ]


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


# ---------------------------------------------------------------- outside
def _box(name, lo, hi, mat):
    return kit.box(name, lo, hi, M[mat])


def build_exterior(skin, mirror_y):
    parts = []
    # ---- mirrors: a tall housing on two arms, ahead of the door glass
    zb = S.DECK_E(mirror_y)
    x0 = S.W_HALF(mirror_y) - 0.01
    m = [_box('mirror_arm', (x0, mirror_y - 0.015, zb + z), (1.10, mirror_y + 0.015, zb + z + 0.03), 'Trim Black')
         for z in (0.06, 0.40)]
    m.append(_box('mirror_housing', (1.08, mirror_y - 0.06, zb + 0.02), (1.24, mirror_y + 0.05, zb + 0.46), 'Trim Black'))
    m.append(kit.mesh('mirror_glass', [(1.09, mirror_y - 0.062, zb + 0.04), (1.23, mirror_y - 0.062, zb + 0.04),
                                        (1.23, mirror_y - 0.062, zb + 0.44), (1.09, mirror_y - 0.062, zb + 0.44)],
                      [(0, 3, 2, 1)], M['Chrome'], smooth=False))
    parts.append(_both(m, S.NAME + '_mirrors'))
    # ---- rub strip low on the side between the arches
    y0, y1 = S.Y_FA - S.ARCH_R - S.ARCH_LEG - 0.03, S.Y_RA + S.ARCH_R + S.ARCH_LEG + 0.03
    path = []
    for k in range(9):
        p, n = skin.drop(SIDE, y0 + (y1 - y0) * k / 8, 0.52)
        n = Vector((n.x, 0, 0)).normalized()
        path.append((p, n, Vector((0, 0, 1))))
    ring = [(-0.004, -0.05), (0.009, -0.045), (0.009, 0.045), (-0.004, 0.05)]
    parts.append(_both([kit.sweep('rub_strip', path, ring, M['Trim Black'])], S.NAME + '_rub_strips'))
    # ---- number plates
    parts.append(kit.join(list(plate(skin, FRONT, 0.40, 'plate_front')), S.NAME + '_plate_front'))
    parts.append(kit.join(list(plate(skin, REAR, 0.50, 'plate_rear')), S.NAME + '_plate_rear'))
    return parts


def _both(objs, name):
    return kit.join(objs + [kit.mirror_x(o) for o in objs], name)


# ---------------------------------------------------------------- underneath
def build_underside():
    fa, ra = S.Y_FA, S.Y_RA
    under = [_box('floor', (-0.70, S.Y_TAIL + 0.25, 0.26), (0.70, S.Y_NOSE - 0.30, 0.42), 'Underbody'),
             _box('axle', (-0.62, ra - 0.06, S.CLEARANCE), (0.62, ra + 0.06, 0.30), 'Underbody'),
             _box('sump', (-0.30, fa + 0.10, S.CLEARANCE + 0.02), (0.30, fa + 0.55, 0.30), 'Underbody')]
    for ya in (fa, ra):                              # arch liners: the inside of the arch and an inner wall
        r, n = S.ARCH_R + 0.005, 12
        arc = [(ya + r * math.cos(math.pi * k / n), S.TYRE_R + r * math.sin(math.pi * k / n)) for k in range(n + 1)]
        xo = S.W_HALF(ya) - 0.02
        verts = [(x, y, z) for y, z in arc for x in (0.70, xo)]
        faces = [(2 * k, 2 * k + 2, 2 * k + 3, 2 * k + 1) for k in range(n)]
        faces.append(tuple(range(2 * n, -1, -2)))
        liner = kit.mesh('liner', verts, faces, M['Underbody'], smooth=False)
        under += [liner, kit.mirror_x(liner)]
    return kit.join(under, S.NAME + '_underbody')


# ---------------------------------------------------------------- cab
def build_cab(z_top):
    """A dark block inside the cab, its front 0.14 behind the windscreen: what the glass shows for now."""
    fa = S.Y_FA
    ws = lambda z: fa + 0.05 - (z - 1.30) / S.WS_SLOPE - 0.14   # noqa: E731
    prof = [(S.Y_B - 0.02, 0.45), (fa - 0.45, 0.45), (fa - 0.45, 0.86), (fa + 0.10, 0.86), (fa + 0.10, 1.06),
            (ws(1.18), 1.18), (ws(z_top), z_top), (S.Y_B - 0.02, z_top)]
    n = len(prof)
    verts = [(x, y, z) for x in (-0.80, 0.80) for y, z in prof]
    faces = [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))]
    faces += [(k, (k + 1) % n, n + (k + 1) % n, n + k) for k in range(n)]
    parts = [kit.recalc(kit.mesh('cab_block', verts, faces, M['Interior'], smooth=False))]
    if S.WINDOWS:                   # the shuttle: a dark lining behind the passenger windows
        parts.append(_box('passenger_lining', (-0.86, S.Y_R_END - 0.06, 0.45), (0.86, S.Y_B - 0.03, S.Z_RAIL - 0.08),
                          'Interior'))
    return kit.join(parts, S.NAME + '_cab')
