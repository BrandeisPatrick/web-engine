"""stepvan_detail: the step van's placeholder parts, all placed from stepvan_shape's numbers.
This is the file the detail pass grows: today it holds only what the base model needs to read right.

openings()              lamp, grille, roll-up door and livery outlines that stepvan.cut_panels() cuts into the skin
build_exterior()        the front bumper, the rear step bumper, number plates, the roll-up door's slats
build_underside()       floor, frame rails, axles, the wheel wells behind the square arches
build_cab()             a dark block inside the cab glass (seats, dash and the rest come later)
build_wheels()          the four contract wheel nodes; each rear node carries a dual pair
STEEL_19                lib.wheel's spec scaled to a 19.5 inch rim in a truck tyre, a plain deep-dish steel disc
"""
from lib import kit, wheel
from lib.cut import View, fillet
from lib.kit import M
from saloon_detail import plate             # a number plate following the skin, UVs as the loader wants them
from van_detail import _scaled_wheel        # ALLOY_19 stretched to another tyre and rim size
import stepvan_shape as S

FRONT, REAR, SIDE = View.front(depth=2.0), View.rear(), View.side()


def _rect(x0, z0, x1, z1, r=0.0):
    return fillet([(x0, z0), (x1, z0), (x1, z1), (x0, z1)], r, 3)


# ---------------------------------------------------------------- outlines cut into the skin (right half, x >= 0)
DOOR = (0.80, 0.66, 2.30)          # roll-up door: half width, bottom, top (rear view)


def openings():
    """(view, outline, material); outlines touching x = 0 are closed across the centre."""
    w, z0, z1 = DOOR
    return [
        (FRONT, _rect(0.62, 0.70, 0.93, 0.88, 0.03), 'Headlight'),
        (FRONT, _rect(0.62, 0.91, 0.93, 0.99, 0.015), 'Signallight'),
        (FRONT, _rect(-0.02, 0.68, 0.52, 1.02), 'Gloss Black'),            # grille area
        (REAR, _rect(0.86, 0.98, 0.97, 1.30, 0.015), 'Brakelight'),        # tail lamps on the corner posts
        (REAR, _rect(0.86, 0.80, 0.97, 0.95, 0.015), 'Signallight'),
        (REAR, _rect(-0.02, z0, w, z1), 'Door Slat'),
    ]


def livery_outlines():
    """The Livery zone: the flat side behind the cab door (side view) and a band over the roll-up door (rear)."""
    side = _rect(S.Y_BODY_R + S.EDGE_R + 0.05, S.ARCH_TOP + 0.06, S.Y_CAB_BACK - 0.08, S.Z_EAVE - S.EDGE_R - 0.06)
    rear = _rect(-0.02, DOOR[2] + 0.10, DOOR[0], S.Z_EAVE - 0.16)
    return [side], [rear]


def cab_glass():
    """Side-view outlines: the sliding door's tall window and the fixed window ahead of it, over the front wheel."""
    top = S.Z_GLASS_TOP
    front = lambda z: S.ws_y(z) - S.EDGE_R - 0.07     # noqa: E731  (clear of the windscreen's rounded edge)
    door = _rect(S.Y_CAB_BACK + 0.14, 1.22, S.Y_FA - 0.58, top, 0.04)
    quarter = fillet([(S.Y_FA - 0.46, 1.46), (front(1.46), 1.46), (front(top), top), (S.Y_FA - 0.46, top)], 0.04, 3)
    return [door, quarter]


def windscreen_outline():
    """Front view, closed across the centre."""
    return fillet([(-0.02, 1.50), (0.90, 1.50), (0.92, S.Z_GLASS_TOP), (-0.02, S.Z_GLASS_TOP)], [0, 0.05, 0.07, 0], 3)


# ---------------------------------------------------------------- outside
def _prism(name, plan, z0, z1, mat):
    """A plan polygon (x, y), counter-clockwise seen from above, extruded from z0 to z1."""
    n = len(plan)
    verts = [(x, y, z) for z in (z0, z1) for x, y in plan]
    faces = [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))]
    faces += [(k, (k + 1) % n, n + (k + 1) % n, n + k) for k in range(n)]
    return kit.mesh(name, verts, faces, M[mat], smooth=False)


def build_exterior():
    yb, yn = S.Y_BODY_F - 0.10, S.Y_NOSE
    front = _prism(S.NAME + '_bumper_front', [(-1.08, yb), (1.08, yb), (1.08, yn - 0.09), (1.00, yn), (-1.00, yn),
                                              (-1.08, yn - 0.09)], 0.30, 0.64, 'Trim Black')
    yr, yt = S.Y_BODY_R + 0.06, S.Y_TAIL
    rear = _prism(S.NAME + '_bumper_rear', [(-1.06, yt), (1.06, yt), (1.06, yr), (-1.06, yr)], 0.40, 0.60, 'Trim Black')
    parts = [front, rear]
    parts.append(kit.join(list(plate(kit.Skin(front), FRONT, 0.47, 'plate_front')), S.NAME + '_plate_front'))
    parts.append(kit.join(list(plate(kit.Skin(rear), REAR, 0.50, 'plate_rear')), S.NAME + '_plate_rear'))
    # the roll-up door's slats: low ribs across it
    w, z0, z1 = DOOR
    y = S.Y_BODY_R
    ribs = [kit.box('slat', (-w + 0.02, y - 0.008, z), (w - 0.02, y + 0.002, z + 0.014), M['Door Slat'])
            for z in [z0 + 0.10 + 0.13 * k for k in range(int((z1 - z0 - 0.12) / 0.13))]]
    parts.append(kit.join(ribs, S.NAME + '_door_slats'))
    return parts


# ---------------------------------------------------------------- underneath
def build_underside():
    yr, yf = S.Y_BODY_R + 0.04, S.Y_BODY_F - 0.04
    a, inner = S.ARCH_HALF, {S.Y_FA: 0.68, S.Y_RA: 0.58}
    box = lambda n, lo, hi: kit.box(n, lo, hi, M['Underbody'])   # noqa: E731
    under = [box('floor', (-0.58, yr, 0.46), (0.58, yf, 0.54)),
             box('rails', (-0.50, yr + 0.2, 0.36), (0.50, yf - 0.25, 0.46)),
             box('axle_front', (-0.80, S.Y_FA - 0.05, 0.32), (0.80, S.Y_FA + 0.05, 0.42)),
             box('axle_rear', (-0.70, S.Y_RA - 0.06, 0.33), (0.70, S.Y_RA + 0.06, 0.45)),
             box('diff', (-0.17, S.Y_RA - 0.16, S.CLEARANCE), (0.17, S.Y_RA + 0.16, 0.48))]
    xo = S.HALF - 0.03
    for y0, y1 in ((yr, S.Y_RA - a), (S.Y_RA + a, S.Y_FA - a), (S.Y_FA + a, yf)):     # floor beside the rails
        under += [box('sill', (-xo, y0, 0.50), (-0.58, y1, 0.54)), box('sill', (0.58, y0, 0.50), (xo, y1, 0.54))]
    for ya, xi in inner.items():           # a wheel well behind each arch: its roof and an inner wall
        arc = fillet([(ya - a, S.Z_BODY), (ya - a, S.ARCH_TOP), (ya + a, S.ARCH_TOP), (ya + a, S.Z_BODY)],
                     [0, S.ARCH_FILLET, S.ARCH_FILLET, 0], 4)
        n = len(arc)
        verts = [(x, y, z + 0.004) for y, z in arc for x in (xi, xo)]
        faces = [(2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2) for k in range(n - 1)]
        faces.append(tuple(range(0, 2 * n, 2)))
        well = kit.mesh('well', verts, faces, M['Underbody'], smooth=False)
        under += [well, kit.mirror_x(well)]
    return kit.join(under, S.NAME + '_underbody')


# ---------------------------------------------------------------- cab
def build_cab():
    """A dark block inside the cab, behind the windscreen and the cab glass: what the glass shows for now."""
    return kit.box(S.NAME + '_cab', (-1.0, S.Y_CAB_BACK, 1.0), (1.0, S.ws_y(1.5) - 0.20, S.Z_EAVE - 0.16), M['Interior'])


# ---------------------------------------------------------------- wheels
STEEL_19 = dict(
    _scaled_wheel(wheel.ALLOY_19, S.TYRE_R, 0.2477, S.TYRE_W),
    spokes=0, cap_rows=3, bolts=10, bolt_r=0.090, bolt_size=0.010,
    # deep dish: hub cap, the flat nave with the nuts, then the disc rising out to the barrel
    hub=[(0.0005, -0.012), (0.040, -0.015), (0.052, -0.030), (0.058, -0.060), (0.120, -0.060), (0.150, -0.052),
         (0.180, -0.032), (0.205, -0.005), (0.228, 0.030)],
)


def build_wheels():
    """WheelFront L/R single; WheelRear L/R each a node at the pair's centre with an outer and an inner wheel (the
    inner one built facing in, as a dual pair is bolted back to back)."""
    out = []
    for key, x, y in (('WheelFrontL', -S.TRACK / 2, S.Y_FA), ('WheelFrontR', S.TRACK / 2, S.Y_FA)):
        out.append(wheel.build_wheel(key, (x, y, S.TYRE_R), spec=STEEL_19, caliper_at=165))
    for key, x in (('WheelRearL', -S.TRACK_R / 2), ('WheelRearR', S.TRACK_R / 2)):
        node = kit.add_object(key, None)
        node.location = (x, S.Y_RA, S.TYRE_R)
        sgn = 1 if x > 0 else -1
        for part, dx, face in (('Outer', S.DUAL / 2, sgn), ('Inner', -S.DUAL / 2, -sgn)):
            w = wheel.build_wheel(f'{key}_{part}', (face, 0, 0), spec=STEEL_19, caliper_at=15)
            w.parent = node
            w.location = (sgn * dx, 0, 0)
        out.append(node)
    return out
