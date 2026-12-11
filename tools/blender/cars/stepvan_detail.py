"""stepvan_detail: everything on and in the step van's skin that is not the skin itself, placed from stepvan_shape's
numbers (the body's faces are flat: front panel at Y_BODY_F, tail at Y_BODY_R, sides at HALF).

livery_outlines(), windscreen_outline(), cab_glass(), shut_lines(), handle_recess(), track_outline(), openings(),
filler_outline(),
SEAMS, rivet_rows()     what stepvan.cut_panels() cuts into the skin
build_front(skin)       sealed-beam headlamps behind clear covers, amber signal lamps, the grille tub and its bars,
                        the steel bumper, the front plate
build_rear(skin)        the roll-up door (slats, bottom rail, latch, lift handle, strap), stacked tail lamps in
                        their housings, reflectors, a grab handle, the step bumper with its tread, the rear plate
build_exterior(skin)    mirrors on tube arms, door handles, wipers, clearance and side marker lamps, the drip and
                        rub rails, the fuel cap
build_underside()       floor, frame rails, axles, exhaust, tank, wheel wells, step wells, mud flaps
build_cab()             floor, dashboard, engine cover, steering wheel, the driver's seat, a folded jump seat, the
                        bulkhead with its doorway
build_wheels()          the four contract wheel nodes; each rear node carries a dual pair
                        (lib.wheel's tyre and brake scaled to a 19.5 inch rim; this module's truck rims: a front
                        disc standing out to its hub cap, a dished rear one round the axle's hub)

`skin` is a kit.Skin of the closed, uncut shell.
"""
import math

import bpy
from mathutils import Vector

from lib import kit, wheel
from lib.cut import View, fillet
from lib.kit import M
from lib.loft import lerp
from saloon_detail import bucket, both_sides, lathe, plate, rounded_box, slats, _face   # builders for any skin
from van_detail import _handle, _scaled_wheel
import stepvan_shape as S

FRONT, REAR, SIDE = View.front(depth=2.0), View.rear(), View.side()

DOOR = (0.80, 0.66, 2.30)             # roll-up door: half width, bottom, top (rear view)
CAB_DOOR = (0.54, 1.33, 0.80, 2.50)   # sliding cab door: rear edge, front edge, bottom, top (side view)
HANDLE = (1.19, 1.02)                 # its handle: y, z
TRACK = (-0.19, 1.34, 2.535, 2.575)   # the rail it hangs from and slides back along: rear, front, bottom, top
WS_POST = 0.022                       # half width of the post down the middle of the windscreen
GRILLE = (0.50, 0.69, 1.06)           # half width, bottom, top (front view)
LAMP = (0.775, 0.925, 0.090)          # headlamp: x, z, radius of its glass
SIGNAL = (0.775, 0.752, 0.21, 0.07)   # the amber lamp under it: x, z, width, height
HOOD = (0.58, 0.655, 1.435)           # the engine cover's shut line: half width, bottom, top (front view)
TAIL = (0.895, (1.23, 1.11, 0.99, 0.87), 0.050)     # tail lamps: x, heights (stop, tail, turn, reverse), radius
FILLER = (0.22, 0.80, 0.065)          # fuel filler recess, driver's side: y, z, half size
SEAMS = (-0.535, -1.47, -2.405)       # the box's panel seams (y): the Livery zone in four equal panels
RAIL_Z = 1.015                        # the rub rail along the floor line


def _rect(x0, z0, x1, z1, r=0.0):
    return fillet([(x0, z0), (x1, z0), (x1, z1), (x0, z1)], r, 3)


def _half(x, z0, z1, r=0.0):
    """The right half of a symmetric outline, closed just across the centre plane (front or rear view)."""
    return fillet([(-0.02, z0), (x, z0), (x, z1), (-0.02, z1)], [0, r, r, 0], 3)


def _disc(x, z, r, n=16):
    return [(x + r * math.cos(2 * math.pi * k / n), z + r * math.sin(2 * math.pi * k / n)) for k in range(n)]


# ---------------------------------------------------------------- outlines cut into the skin (right half, x >= 0)
def livery_outlines():
    """The Livery zone: the flat side behind the cab door (side view) and a band over the roll-up door (rear)."""
    side = _rect(S.Y_BODY_R + S.EDGE_R + 0.05, S.ARCH_TOP + 0.06, S.Y_CAB_BACK - 0.08, S.Z_EAVE - S.EDGE_R - 0.06)
    rear = _rect(-0.02, DOOR[2] + 0.10, DOOR[0], S.Z_EAVE - 0.16)
    return side, rear


def cab_glass():
    """Side-view outlines: the sliding door's tall window and the fixed window ahead of it, over the front wheel."""
    top = S.Z_GLASS_TOP
    front = lambda z: S.ws_y(z) - S.EDGE_R - 0.07     # noqa: E731  (clear of the windscreen's rounded edge)
    door = _rect(CAB_DOOR[0] + 0.07, 1.22, CAB_DOOR[1] - 0.07, top, 0.04)
    quarter = fillet([(S.Y_FA - 0.46, 1.46), (front(1.46), 1.46), (front(top), top), (S.Y_FA - 0.46, top)], 0.04, 3)
    return [door, quarter]


def windscreen_outline():
    """Front view, closed across the centre."""
    return fillet([(-0.02, 1.50), (0.90, 1.50), (0.92, S.Z_GLASS_TOP), (-0.02, S.Z_GLASS_TOP)], [0, 0.05, 0.07, 0], 3)


def shut_lines():
    """(view, closed outline): the sliding cab door; the engine cover round the grille, up to the windscreen."""
    y0, y1, z0, z1 = CAB_DOOR
    return [(SIDE, _rect(y0, z0, y1, z1, 0.04)), (FRONT, _half(HOOD[0], HOOD[1], HOOD[2], 0.04))]


def handle_recess():
    y, z = HANDLE
    return _rect(y - 0.10, z - 0.036, y + 0.10, z + 0.036)      # square: a rounded corner's cut runs on across the door


def track_outline():
    y0, y1, z0, z1 = TRACK
    return _rect(y0, z0, y1, z1)


def _tail_housing():
    x, zs, r = TAIL
    return _rect(x - r - 0.012, zs[-1] - r - 0.014, x + r + 0.012, zs[0] + r + 0.014, 0.02)


def openings():
    """(view, outline, width of a black frame round it): holes in the skin, with what build_front() and
    build_rear() put behind them."""
    w, z0, z1 = GRILLE
    return [(FRONT, _half(w, z0, z1, 0.03), 0.02), (FRONT, _disc(LAMP[0], LAMP[1], LAMP[2] + 0.004), 0),
            (REAR, _half(*DOOR), 0), (REAR, _tail_housing(), 0)]


def filler_outline():
    y, z, h = FILLER
    return _rect(y - h, z - h, y + h, z + h)


def rivet_rows():
    """(y, heights): a row of rivets beside every seam, and one up each end of the box."""
    zs = [1.10 + 0.117 * k for k in range(14)]
    return [(y + 0.022, zs) for y in SEAMS] + [(S.Y_CAB_BACK - 0.04, zs), (S.SIDE_R + 0.022, zs)]


# ---------------------------------------------------------------- small builders
def _tube(name, pts, r, mat, n=6):
    """A round bar through pts, mitred at the bends."""
    pts = [Vector(p) for p in pts]
    d = [(b - a).normalized() for a, b in zip(pts, pts[1:])]
    e1 = d[0].cross(Vector((0, 0, 1)) if abs(d[0].z) < 0.9 else Vector((1, 0, 0))).normalized()
    e2 = d[0].cross(e1)
    ring = [pts[0] + (e1 * math.cos(2 * math.pi * k / n) + e2 * math.sin(2 * math.pi * k / n)) * r for k in range(n)]
    verts = list(ring)
    for i in range(1, len(pts)):                # slide the ring along the run onto the next bend's mitre plane
        nrm = (d[i - 1] + d[i]).normalized() if i < len(d) else d[-1]
        ring = [q + d[i - 1] * ((pts[i] - q).dot(nrm) / d[i - 1].dot(nrm)) for q in ring]
        verts += ring
    faces = [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k)
             for i in range(len(pts) - 1) for k in range(n)]
    faces += [tuple(range(n)), tuple(range(len(verts) - n, len(verts)))]
    return kit.sharp_by_angle(kit.recalc(kit.mesh(name, verts, faces, M[mat])), 50)


def _prism_x(name, section, x0, x1, mat, closed=True):
    """A (y, z) section extruded from x0 to x1; closed: a solid with end caps."""
    n = len(section)
    verts = [(x, y, z) for y, z in section for x in (x0, x1)]
    faces = [(2 * k, 2 * k + 1, (2 * k + 3) % (2 * n), (2 * k + 2) % (2 * n)) for k in range(n if closed else n - 1)]
    if closed:
        faces += [tuple(range(0, 2 * n, 2)), tuple(range(1, 2 * n, 2))]
    return kit.recalc(kit.mesh(name, verts, faces, M[mat], smooth=False))


def _marker(name, p, out, w, h, mat, d=0.016):
    """A small lamp standing on the surface at p (its normal `out`): w across, h tall, drawn in towards its face."""
    out = Vector(out).normalized()
    up = (Vector((0, 0, 1)) - out * out.z).normalized()
    across = up.cross(out)
    verts = [Vector(p) + across * (a * w / 2 * k) + up * (b * h / 2 * k) + out * t
             for k, t in ((1.0, -0.002), (0.72, d)) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    faces = [(4, 5, 6, 7)] + [(k, (k + 1) % 4, 4 + (k + 1) % 4, 4 + k) for k in range(4)]
    return kit.recalc(kit.mesh(name, verts, faces, M[mat], smooth=False))


def _plate(ob, view, z, name):
    return kit.join(list(plate(kit.Skin(ob), view, z, name)), f'{S.NAME}_{name}')


# ---------------------------------------------------------------- front
def _bumper_front():
    """A pressed steel bumper: a channel with rolled edges, bowed a little, its ends swept back to the corners."""
    yn, h = S.Y_NOSE, S.HALF
    half = [(0.0, yn), (0.45, yn - 0.004), (0.80, yn - 0.015), (0.98, yn - 0.032), (h - 0.035, yn - 0.075),
            (h - 0.015, yn - 0.150)]
    plan = [(-x, y) for x, y in reversed(half[1:])] + half
    path = []
    for i, (x, y) in enumerate(plan):
        (ax, ay), (bx, by) = plan[max(i - 1, 0)], plan[min(i + 1, len(plan) - 1)]
        t = Vector((bx - ax, by - ay, 0)).normalized()
        path.append((Vector((x, y, 0.49)), Vector((-t.y, t.x, 0)), Vector((0, 0, 1))))
    ring = [(-0.10, -0.125), (-0.018, -0.125), (0.0, -0.10), (0.0, 0.10), (-0.018, 0.125), (-0.10, 0.125)]
    return kit.sharp_by_angle(kit.recalc(kit.sweep(S.NAME + '_bumper_front', path, ring, M['Door Slat'])), 30)


def build_front(skin):
    yf = S.Y_BODY_F
    # ---- headlamps: a sealed beam (bright bowl, bulb shield) in a chrome ring behind a clear cover; under it an
    # amber signal lamp on a black base
    x, z, r = LAMP
    o = (x, yf, z)
    lamp = [lathe('hl_ring', [(r + 0.004, -0.012), (r + 0.020, -0.002), (r + 0.020, 0.010), (r + 0.012, 0.018),
                              (r + 0.002, 0.014), (r, 0.004)], 24, o, (0, 1, 0), 'Chrome'),
            lathe('hl_bowl', [(r, 0.004), (r * 0.86, -0.030), (r * 0.58, -0.056), (r * 0.25, -0.068)], 24, o, (0, 1, 0),
                  'Headlight'),
            lathe('hl_bulb', [(r * 0.25, -0.068), (r * 0.25, -0.040), (r * 0.14, -0.028), (0.0005, -0.026)], 8, o,
                  (0, 1, 0), 'Chrome')]
    sx, sz, sw, sh = SIGNAL
    lamp += [kit.box('sig_base', (sx - sw / 2 - 0.008, yf - 0.004, sz - sh / 2 - 0.008),
                     (sx + sw / 2 + 0.008, yf + 0.006, sz + sh / 2 + 0.008), M['Trim Black']),
             rounded_box('sig_lens', (sw, 0.030, sh), (sx, yf + 0.009, sz), 'Signallight', 0.012)]
    cover = lathe('hl_cover', [(r, 0.004), (r * 0.80, 0.012), (r * 0.45, 0.017), (0.0005, 0.019)], 24, o, (0, 1, 0), 'Lens')
    lens = both_sides([cover], S.NAME + '_lens')
    lens.visible_shadow = False
    parts = [both_sides(lamp, S.NAME + '_headlamps'), lens]
    # ---- grille: a black frame on the skin (cut_panels), a tub and five bars
    w, z0, z1 = GRILLE
    g = _rect(-w, z0, w, z1, 0.03)
    grille = [bucket(skin, FRONT, g, 0.07, 'grille_tub', wall='Trim Black', taper=0.97)]
    grille += slats(skin, FRONT, g, [lerp(z0, z1, (k + 0.5) / 5) for k in range(5)], 0.012, 0.030, 0.026, 'grille_bar',
                    'Gloss Black', steps=2)
    parts.append(kit.join(grille, S.NAME + '_grille'))
    # ---- bumper on two brackets, the plate on it
    bumper = _bumper_front()
    parts.append(_plate(bumper, FRONT, 0.49, 'plate_front'))
    arms = [kit.box('bumper_arm', (x - 0.04, yf - 0.10, 0.40), (x + 0.04, S.Y_NOSE - 0.09, 0.50), M['Underbody'])
            for x in (-0.45, 0.45)]
    parts.append(kit.join([bumper] + arms, S.NAME + '_bumper_front'))
    return parts


# ---------------------------------------------------------------- rear
def _roll_door(skin):
    """The roll-up door set into its opening: slats with a groove between them over a deeper bottom rail; a slam
    latch with its lever, a lift handle and a pull strap."""
    w, z0, z1 = DOOR
    y = S.Y_BODY_R + 0.035
    rail = z0 + 0.105
    n = round((z1 - rail) / 0.128)
    prof = [(y - 0.014, z0), (y - 0.014, rail - 0.006), (y, rail)]
    for k in range(1, n + 1):
        zt = lerp(rail, z1, k / n)
        prof += [(y, zt - 0.007), (y + 0.008, zt), (y, zt + 0.007)]
    door = _prism_x('door', prof[:-1], -w - 0.004, w + 0.004, 'Door Slat', closed=False)
    _face(door, Vector((0, -1, 0)))
    frame = bucket(skin, REAR, _rect(-w, z0, w, z1), 0.05, 'door_frame', wall='Trim Black', taper=1.0)
    zl = z0 + 0.052
    trim = [kit.box('latch', (-0.075, y - 0.036, zl - 0.03), (0.075, y - 0.014, zl + 0.03), M['Trim Black']),
            _tube('latch_lever', [(-0.05, y - 0.044, zl), (0.13, y - 0.044, zl)], 0.009, 'Chrome'),
            _tube('lift_handle', [(-0.52, y - 0.014, zl), (-0.52, y - 0.052, zl), (-0.36, y - 0.052, zl),
                                  (-0.36, y - 0.014, zl)], 0.009, 'Trim Black')]
    out, down = Vector((0, -1, 0)), Vector((0, 0, -1))
    strap = [(Vector((0.45, y - 0.016, z0 + 0.06)), down), (Vector((0.45, S.Y_BODY_R - 0.012, z0 - 0.005)), down),
             (Vector((0.45, S.Y_BODY_R - 0.012, z0 - 0.06)), down)]
    trim.append(kit.recalc(kit.sweep('strap', [(p, Vector((1, 0, 0)), out) for p, _ in strap],
                                     [(-0.018, -0.003), (0.018, -0.003), (0.018, 0.003), (-0.018, 0.003)], M['Trim Black'])))
    return [kit.join([door, frame], S.NAME + '_door'), kit.join(trim, S.NAME + '_door_trim')]


def _bumper_rear():
    """The full-width step bumper: a steel channel, an aluminium tread with raised ribs on top."""
    y0, y1 = S.Y_BODY_R + 0.06, S.Y_TAIL
    zt = 0.575
    parts = [_prism_x('step', [(y0, 0.37), (y1 + 0.03, 0.37), (y1, 0.40), (y1, zt), (y0, zt)], -1.08, 1.08, 'Trim Black'),
             kit.box('tread', (-1.08, y1 + 0.004, zt), (1.08, y0, zt + 0.010), M['Door Slat'])]
    parts += [kit.box('tread_rib', (-1.07, y, zt + 0.010), (1.07, y + 0.016, zt + 0.018), M['Door Slat'])
              for y in (lerp(y1 + 0.016, S.Y_BODY_R - 0.03, k / 4) for k in range(5))]
    return kit.join(parts, S.NAME + '_bumper_rear')


def build_rear(skin):
    yb = S.Y_BODY_R
    parts = _roll_door(skin)
    # ---- tail lamps: four round lamps stacked in a black housing on each corner post, a reflector under it
    x, zs, r = TAIL
    unit = [bucket(skin, REAR, _tail_housing(), 0.03, 'tl_housing', wall='Trim Black', taper=0.96)]
    dome = [(r, -0.028), (r, -0.006), (r * 0.90, 0.005), (r * 0.58, 0.013), (0.0005, 0.016)]
    unit += [lathe(f'tl_{i}', dome, 16, (x, yb, z), (0, -1, 0), mat)
             for i, (z, mat) in enumerate(zip(zs, ('Brakelight', 'Brakelight', 'Signallight', 'Reverselight')))]
    unit.append(kit.box('reflector', (x - 0.05, yb - 0.006, 0.70), (x + 0.05, yb + 0.002, 0.74), M['Reflector']))
    parts.append(both_sides(unit, S.NAME + '_taillamps'))
    # ---- a grab handle on the kerb-side post; the step bumper and the plate on it
    parts.append(_tube(S.NAME + '_grab_handle', [(x, yb + 0.004, 1.45), (x, yb - 0.055, 1.48), (x, yb - 0.055, 1.86),
                                                (x, yb + 0.004, 1.89)], 0.011, 'Chrome'))
    bumper = _bumper_rear()
    parts += [_plate(bumper, REAR, 0.488, 'plate_rear'), bumper]
    return parts


# ---------------------------------------------------------------- mirrors, handles, wipers, marker lamps, rails
def _mirror():
    """A truck mirror: a tall flat glass and a round wide-angle one under it, on a tube loop from the corner post."""
    x0, x1 = S.HALF - 0.004, S.HALF + 0.26
    y = lambda z: S.ws_y(z) - S.EDGE_R - 0.03      # noqa: E731  (on the post between the windscreen and the cab glass)
    feet = [Vector((x0, y(2.14), 2.14)), Vector((x0, 2.30, 1.40))]
    parts = [_tube('mirror_loop', [feet[0], (x1, 2.36, 2.11), (x1, 2.36, 1.43), feet[1]], 0.011, 'Trim Black')]
    parts += [rounded_box('mirror_foot', (0.024, 0.07, 0.05), p, 'Trim Black', 0.007) for p in feet]
    c = Vector((x1, 2.343, 1.86))
    parts.append(rounded_box('mirror_head', (0.18, 0.035, 0.38), c, 'Trim Black', 0.012))
    yg = c.y - 0.0185
    glass = kit.mesh('mirror_glass', [(c.x - 0.078, yg, c.z - 0.178), (c.x + 0.078, yg, c.z - 0.178),
                                      (c.x + 0.078, yg, c.z + 0.178), (c.x - 0.078, yg, c.z + 0.178)], [(0, 1, 2, 3)],
                     M['Chrome'], smooth=False)
    _face(glass, Vector((0, -1, 0)))
    spot = (x1, 2.352, 1.555)
    parts += [glass,
              lathe('mirror_spot', [(0.0005, -0.010), (0.058, -0.008), (0.068, 0.004), (0.066, 0.016), (0.058, 0.018)], 12,
                    spot, (0, -1, 0), 'Trim Black'),
              lathe('mirror_spot_glass', [(0.058, 0.018), (0.036, 0.025), (0.0005, 0.028)], 12, spot, (0, -1, 0), 'Chrome')]
    return parts


def build_exterior(skin):
    h = S.HALF
    parts = [both_sides(_mirror(), S.NAME + '_mirrors')]
    # ---- the cab doors' handles in their recesses; the fuel cap in its recess on the driver's side
    handle = _handle(skin, SIDE, HANDLE[0], HANDLE[1], 'handle')
    fy, fz, _ = FILLER
    cap = lathe('fuel_cap', [(0.040, 0.0), (0.040, 0.012), (0.034, 0.018), (0.0005, 0.018)], 10, (-h + 0.014, fy, fz),
                (-1, 0, 0), 'Trim Black')
    parts.append(kit.join([handle, kit.mirror_x(handle), cap], S.NAME + '_handles'))
    # ---- wipers parked along the foot of each pane, their arms from the cowl
    wip = []
    for i, (xa, xb, px) in enumerate(((-0.70, -0.10, -0.06), (0.10, 0.70, 0.74))):
        blade = []
        for k in range(3):
            p, n = skin.drop(FRONT, lerp(xa, xb, k / 2), 1.56)
            blade.append((p + n * 0.014, n.cross(Vector((1, 0, 0))).normalized(), n))
        wip.append(kit.recalc(kit.sweep(f'wiper_blade{i}', blade, [(-0.007, -0.012), (0.007, -0.012), (0.004, 0.004),
                                                                  (-0.004, 0.004)], M['Trim Black'])))
        pivot, up = skin.drop(FRONT, px, 1.445)
        wip.append(_tube(f'wiper_arm{i}', [pivot + up * 0.004, pivot + up * 0.026, blade[1][0] + blade[1][2] * 0.010],
                         0.006, 'Trim Black', 4))
    parts.append(kit.join(wip, S.NAME + '_wipers'))
    # ---- clearance lamps along the top edge, amber in front and red behind; side marker lamps low on the body
    lamps = []
    for view, z, mat in ((FRONT, 2.655, 'Marker'), (REAR, 2.725, 'Reflector')):
        for x in (-0.88, -0.17, 0.0, 0.17, 0.88):
            p, n = skin.drop(view, x, z)
            lamps.append(_marker('clearance', p, n, 0.10, 0.034, mat))
    for y, mat in ((S.SIDE_F - 0.09, 'Signallight'), (S.SIDE_R + 0.11, 'Reflector')):
        lamp = _marker('side_marker', (h, y, 0.80), (1, 0, 0), 0.075, 0.036, mat, 0.012)
        lamps += [lamp, kit.mirror_x(lamp)]
    parts.append(kit.join(lamps, S.NAME + '_markers'))
    # ---- rails: the drip rail under the roof's edge; the rub rail along the floor line, broken by the cab door
    side, up = Vector((1, 0, 0)), Vector((0, 0, 1))
    run = lambda name, y0, y1, z, ring, mat: kit.sharp_by_angle(kit.recalc(kit.sweep(   # noqa: E731
        name, [(Vector((h, y, z)), side, up) for y in (y0, y1)], ring, M[mat])), 30)
    drip = [(-0.002, -0.012), (0.014, -0.012), (0.018, 0.004), (0.010, 0.010), (-0.002, 0.010)]
    rub = [(-0.002, -0.020), (0.010, -0.020), (0.014, -0.012), (0.014, 0.012), (0.010, 0.020), (-0.002, 0.020)]
    rails = [run('drip_rail', S.SIDE_R + 0.005, 2.12, S.Z_EAVE - S.EDGE_R - 0.010, drip, 'Paint 1'),
             run('rub_rail', S.SIDE_R + 0.005, CAB_DOOR[0] - 0.04, RAIL_Z, rub, 'Door Slat'),
             run('rub_rail_f', CAB_DOOR[1] + 0.04, S.SIDE_F - 0.03, RAIL_Z, rub, 'Door Slat')]
    parts.append(both_sides(rails, S.NAME + '_rails'))
    return parts


# ---------------------------------------------------------------- underneath
def build_underside():
    yr, yf = S.Y_BODY_R + 0.04, S.Y_BODY_F - 0.04
    fa, ra, a = S.Y_FA, S.Y_RA, S.ARCH_HALF
    w0, w1, wt = S.STEP_WELL
    box = lambda n, lo, hi, m='Underbody': kit.box(n, lo, hi, M[m])   # noqa: E731
    under = [box('floor', (-0.58, yr, 0.46), (0.58, yf, 0.54)),
             box('rails', (-0.50, yr + 0.2, 0.36), (0.50, yf - 0.25, 0.46)),
             box('axle_front', (-0.80, fa - 0.05, 0.32), (0.80, fa + 0.05, 0.42)),
             box('axle_rear', (-0.70, ra - 0.06, 0.33), (0.70, ra + 0.06, 0.45)),
             box('diff', (-0.17, ra - 0.16, S.CLEARANCE), (0.17, ra + 0.16, 0.48)),
             box('tank', (-0.96, -0.40, 0.30), (-0.56, 0.50, 0.50)),
             box('silencer', (0.56, -0.70, 0.30), (0.80, 0.10, 0.46)),
             _tube('exhaust', [(0.68, 0.10, 0.38), (0.68, 1.10, 0.38)], 0.035, 'Underbody', 8),
             _tube('tailpipe', [(0.68, -0.70, 0.38), (0.68, ra + a + 0.05, 0.38), (0.98, ra + a - 0.02, 0.34)], 0.035,
                   'Underbody', 8)]
    xo, xi = S.HALF - 0.03, {fa: 0.68, ra: 0.58}
    side = []
    for y0, y1, x in ((yr, ra - a, xo), (ra + a, w0, xo), (w0, w1, xo - 0.31), (w1, fa - a, xo), (fa + a, yf, xo)):
        side.append(box('sill', (0.58, y0, 0.50), (x, y1, 0.54)))             # the floor beside the frame
    for ya in (fa, ra):                    # a wheel well behind each arch: its roof and an inner wall
        arc = fillet([(ya - a, S.Z_BODY), (ya - a, S.ARCH_TOP), (ya + a, S.ARCH_TOP), (ya + a, S.Z_BODY)],
                     [0, S.ARCH_FILLET, S.ARCH_FILLET, 0], 4)
        n = len(arc)
        verts = [(x, y, z + 0.004) for y, z in arc for x in (xi[ya], xo)]
        faces = [(2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2) for k in range(n - 1)]
        faces.append(tuple(range(0, 2 * n, 2)))
        side.append(kit.mesh('well', verts, faces, M['Underbody'], smooth=False))
        side.append(box('mud_flap', (xi[ya] + 0.02, ya - a - 0.045, S.CLEARANCE), (xo - 0.01, ya - a - 0.033, 0.62),
                        'Trim Black'))
    # the step well under the cab door: a tread of bare aluminium, the riser behind it, its end walls
    xs = xo - 0.31
    side += [box('step_tread', (xs, w0 + 0.012, 0.425), (S.HALF - 0.012, w1 - 0.012, 0.46), 'Door Slat'),
             box('step_riser', (xs - 0.02, w0, 0.46), (xs, w1, wt + 0.02)),
             box('step_end', (xs, w0, 0.44), (xo, w0 + 0.012, wt + 0.02)),
             box('step_end', (xs, w1 - 0.012, 0.44), (xo, w1, wt + 0.02))]
    return kit.join(under + [both_sides(side, 'sides')], S.NAME + '_underbody')


# ---------------------------------------------------------------- cab
Z_FLOOR = S.STEP_WELL[2] + 0.04


def build_cab():
    """What the cab glass shows: the floor, a shelf of a dashboard over the engine cover, the wheel, the driver's
    seat on its pedestal, a folded jump seat, and the bulkhead with its doorway into the dark load space."""
    im, zf, yb = 'Interior', Z_FLOOR, S.Y_CAB_BACK
    yd = S.ws_y(1.42) - 0.04                       # the dashboard's front edge, under the windscreen
    parts = [kit.box('cab_floor', (-0.68, yb - 0.3, zf - 0.025), (0.68, yd, zf), M[im]),
             rounded_box('dash', (2.04, 0.46, 0.12), (0.0, yd - 0.23, 1.385), im, 0.04),
             rounded_box('dash_low', (2.04, 0.22, 0.34), (0.0, yd - 0.12, 1.18), im, 0.04),
             rounded_box('binnacle', (0.42, 0.20, 0.10), (-0.52, yd - 0.34, 1.47), im, 0.03),
             rounded_box('engine_cover', (0.74, 0.86, 0.46), (0.0, yd - 0.60, zf + 0.21), im, 0.07)]
    for sx in (-1, 1):                              # the floor beside the wheel housings, over the step wells
        parts.append(kit.box('cab_floor_side', (sx * 0.68, yb - 0.3, zf - 0.025), (sx * 1.06, S.Y_FA - S.ARCH_HALF, zf),
                             M[im]))
    # ---- bulkhead: bare aluminium either side of the doorway and over it, the load space dark behind
    for i, (x0, x1, z0) in enumerate(((-1.06, -0.36, zf), (0.36, 1.06, zf), (-0.36, 0.36, 2.20))):
        parts.append(kit.box(f'bulkhead{i}', (x0, yb - 0.02, z0), (x1, yb, S.Z_EAVE - 0.06), M['Door Slat']))
    parts.append(kit.box('doorway', (-0.40, yb - 0.30, zf), (0.40, yb - 0.28, 2.24), M[im]))
    # ---- steering wheel: a large rim lying well back, three spokes, boss and column (driver on the left)
    centre = Vector((-0.52, yd - 0.60, 1.40))
    axis = Vector((0, -math.sin(math.radians(42)), math.cos(math.radians(42))))
    rim = [(0.215 + 0.015 * math.cos(2 * math.pi * k / 6), 0.015 * math.sin(2 * math.pi * k / 6)) for k in range(7)]
    parts.append(lathe('wheel_rim', rim, 16, centre, axis, im))
    e1 = Vector((1, 0, 0))
    e2 = axis.cross(e1).normalized()
    for ang in (0, 180, 270):
        d = e1 * math.cos(math.radians(ang)) + e2 * math.sin(math.radians(ang))
        side = axis.cross(d).normalized()
        spoke = [(centre + d * 0.03 - axis * 0.02, side, axis), (centre + d * 0.21, side, axis)]
        parts.append(kit.sweep(f'wheel_spoke{ang}', spoke, [(-0.022, -0.008), (0.022, -0.008), (0.018, 0.008),
                                                            (-0.018, 0.008)], M[im]))
    boss = [(0.0005, 0.012), (0.045, 0.010), (0.062, -0.006), (0.062, -0.03), (0.03, -0.05), (0.03, -0.34)]
    parts.append(lathe('wheel_boss', boss, 10, centre, axis, im))
    # ---- the driver's seat on a pedestal; the jump seat folded up against its back on the kerb side
    x, y = -0.52, yd - 1.10
    parts += [kit.box('seat_base', (x - 0.15, y - 0.16, zf), (x + 0.15, y + 0.14, zf + 0.36), M[im]),
              rounded_box('seat_cushion', (0.50, 0.48, 0.12), (x, y, zf + 0.42), 'Seat', 0.035),
              rounded_box('seat_back', (0.48, 0.10, 0.64), (x, y - 0.28, zf + 0.78), 'Seat', 0.035, tilt=0.14),
              rounded_box('seat_head', (0.24, 0.085, 0.17), (x, y - 0.345, zf + 1.17), 'Seat', 0.03, tilt=0.10),
              kit.box('jump_base', (0.50, y - 0.20, zf), (0.62, y - 0.08, zf + 0.40), M[im]),
              rounded_box('jump_back', (0.42, 0.08, 0.46), (0.56, y - 0.26, zf + 0.66), 'Seat', 0.03),
              rounded_box('jump_cushion', (0.42, 0.08, 0.40), (0.56, y - 0.17, zf + 0.62), 'Seat', 0.03)]
    for o in parts:
        for p in o.data.polygons:
            p.use_smooth = not o.name.startswith(('cab_', 'bulkhead', 'doorway')) and '_base' not in o.name
    return kit.join(parts, S.NAME + '_interior')


# ---------------------------------------------------------------- wheels
WHEEL_19 = _scaled_wheel(wheel.ALLOY_19, S.TYRE_R, 0.2477, S.TYRE_W)       # a 19.5 inch rim in a truck tyre
# a truck's steel disc wheel, (radius, axial) from the barrel in to the hub and on to the hub's centre: the front
# one stands out to its hub cap (no further than the contract lets a wheel's parts sit off its origin); a rear one
# (False, True: dished) is set deep, the axle's hub standing out of it
RIM = {
    False: ([(0.224, 0.030), (0.205, 0.043), (0.170, 0.076), (0.140, 0.094), (0.122, 0.098), (0.066, 0.098)],
            [(0.066, 0.098), (0.064, 0.113), (0.054, 0.122), (0.032, 0.1265), (0.0005, 0.127)]),
    True: ([(0.224, 0.012), (0.205, -0.008), (0.170, -0.050), (0.140, -0.078), (0.122, -0.085), (0.080, -0.085)],
           [(0.080, -0.085), (0.076, 0.035), (0.066, 0.045), (0.046, 0.048), (0.044, 0.066), (0.0005, 0.068)]),
}


def _truck_rim(key, dished):
    """Lip and barrel of the kit's rim, a pressed steel disc with five hand holes, eight wheel nuts and the hub
    (van_detail._steel_rim's way, for these two discs)."""
    m = wheel._Mesh(['Rim', 'Rim Dark', 'Chrome'])
    m.lathe(WHEEL_19['lip'], WHEEL_19['rim_segments'], 'Rim')
    m.lathe(WHEEL_19['barrel'], WHEEL_19['rim_segments'], 'Rim Dark')
    face, hub = RIM[dished]

    def pt(r, x, deg):
        return (x, r * math.cos(math.radians(deg)), r * math.sin(math.radians(deg)))

    cell = [(u, 1) for u in (-1, -1 / 3, 1 / 3, 1)] + [(u, -1) for u in (1, 1 / 3, -1 / 3, -1)]
    hole = [(0.74 * u / math.hypot(u, v), 0.62 * v / math.hypot(u, v)) for u, v in cell]
    for j, ((r0, x0), (r1, x1)) in enumerate(zip(face, face[1:])):
        for k in range(40):
            if j != 1 or k % 8 > 2:
                m.quad([pt(r0, x0, 9 * k), pt(r0, x0, 9 * k + 9), pt(r1, x1, 9 * k + 9), pt(r1, x1, 9 * k)], 'Rim')
            elif k % 8 == 0:                 # a hand hole over three steps: its border, the pocket's wall, a dark floor
                def at(u, v, deep=0.0):
                    t = (v + 1) / 2
                    return pt(lerp(r1, r0, t), lerp(x1, x0, t) - deep, 9 * k + 13.5 * (u + 1))
                for i in range(8):
                    i1 = (i + 1) % 8
                    m.quad([at(*cell[i]), at(*cell[i1]), at(*hole[i1]), at(*hole[i])], 'Rim')
                    m.quad([at(*hole[i]), at(*hole[i1]), at(*hole[i1], 0.02), at(*hole[i], 0.02)], 'Rim Dark')
                m.quad([at(u, v, 0.02) for u, v in hole], 'Rim Dark')
    m.lathe(hub, 16, 'Rim Dark' if dished else 'Chrome')
    x0 = face[-1][1]
    ring = [(0.011 * math.cos(math.pi * j / 3), 0.011 * math.sin(math.pi * j / 3)) for j in range(6)]
    for k in range(8):
        lo = [wheel._rot((x0 - 0.004, 0.100 + a, b), 45 * k) for a, b in ring]
        hi = [wheel._rot((x0 + 0.014, 0.100 + a * 0.85, b * 0.85), 45 * k) for a, b in ring]
        for j in range(6):
            m.quad([lo[j], lo[(j + 1) % 6], hi[(j + 1) % 6], hi[j]], 'Chrome')
        m.quad(hi, 'Chrome')
    return m.build(key + '_Rim', sharp=28)


def _wheel(key, centre, dished):
    """The kit's wheel with the truck rim in place of its alloy; a dished one without the brake (a drum behind the
    disc in life: the kit's disc and caliper would stand in the dish)."""
    face, hub = RIM[dished]
    spec = dict(WHEEL_19, steel=face + hub[1:], steel_hub=(len(face) - 1, 'Rim Dark' if dished else 'Chrome'),
                holes=dict(n=5, band=1, at=13.5, half=7.0, inset=0.2), no_brake=dished)      # for the game's levels
    root = wheel.build_wheel(key, centre, spec=spec, caliper_at=165)
    for o in [o for o in root.children if o.name.endswith(('_Rim', '_Disc', '_BrakePad') if dished else '_Rim')]:
        bpy.data.meshes.remove(o.data)
    rim = _truck_rim(key, dished)
    if centre[0] < 0:
        for v in rim.data.vertices:
            v.co.x = -v.co.x
        rim.data.flip_normals()
    rim.parent = root
    return root


def build_wheels():
    """WheelFront L/R single; WheelRear L/R each a node at the pair's centre with an outer and an inner wheel (the
    inner one built facing in, as a dual pair is bolted back to back)."""
    out = [_wheel(key, (x, S.Y_FA, S.TYRE_R), False)
           for key, x in (('WheelFrontL', -S.TRACK / 2), ('WheelFrontR', S.TRACK / 2))]
    for key, x in (('WheelRearL', -S.TRACK_R / 2), ('WheelRearR', S.TRACK_R / 2)):
        node = kit.add_object(key, None)
        node.location = (x, S.Y_RA, S.TYRE_R)
        sgn = 1 if x > 0 else -1
        for part, dx, face in (('Outer', S.DUAL / 2, sgn), ('Inner', -S.DUAL / 2, -sgn)):
            w = _wheel(f'{key}_{part}', (face, 0, 0), True)
            w.parent = node
            w.location = (sgn * dx, 0, 0)
        out.append(node)
    return out
