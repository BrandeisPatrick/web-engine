"""pickup_detail: everything on and in the pickup's two skins that is not the skins themselves.

openings(skin), bed_openings(bed_skin)   outlines pickup.cut_skin() cuts into the cab and the bed: headlamp covers,
                      the grille, the vents under the lamps; the tail lamp covers round the bed's rear corners
wing_seam()           the shut line under the headlamp, between the wing and the nose panel
build_front(skin)     lamp units behind the headlamp covers, the grille (a perforated mesh, blades, a spine with
                      the maker's word), vents, the painted front bumper (centre recess with the plate, fog lamp
                      pockets, black under its edge), valance, skid plate, tow hooks
build_rear(bed_skin)  tail lamp units (light pipe, brake fins, amber and reversing cells), the tailgate (a pressed
                      sheet with a rolled top lip, the handle in a sunk bezel, the word, a top cap), the painted
                      step bumper (pad, plate recess, reflectors, black where it tucks under), hitch receiver
build_bed()           front wall, ribbed floor, wheel-well boxes, tie-down cleats, rail caps and a locking saddle box
build_exterior(...)   wheel-arch flare bands, mirrors on arms, door handles, wipers, aerial, the third brake
                      light's housing, side steps, mud flaps
build_underside()     floors, frame rails, axles and differential, propshaft, tank, exhaust, spare wheel, liners
build_cabin(...)      trim inside the pillars and roof (glass cut out), back panel, door cards, dashboard, wheel,
                      seats and the rear bench

`skin` / `bed_skin` are kit.Skin of the closed, uncut shells: parts are placed by dropping view points onto them.
Outlines that wrap a corner are guide points dropped onto the skin: ('f', x, z) front view, ('r', x, z) rear
view, ('s', y, z) side view; guides() turns them into the coordinates of the cutting view.
The builders shared with the saloon (bucket, bar, slats, lathe, rounded_box ...) come from saloon_detail.
FINE (pickup.py --player) is the level for the car the player drives: fine(a, b) picks a there and b on the hero
level, which leaves out what only a camera beside the car sees (sensors, the lock, stake pockets, chain loops, the
flank marks, the letters' sides, rounds on the seats) and keeps what the chase camera sees. MAKER is the invented
word; the raised letters (letters()) are one object, `pickup_word`, which the lower levels leave out.
"""
import math

import bmesh
import bpy
from mathutils import Vector

from lib import cut, kit
from lib.cut import View
from lib.kit import M
from lib.loft import lerp, smoothstep
from saloon_detail import (bar, both_sides, bucket, inset_half, lathe, mirror_half, rounded_box, slats,
                           _face, _fillet_open)          # builders that work on any skin
import pickup_shape as S

NAME = S.NAME
FRONT, REAR, TOP, SIDE = View.front(), View.rear(), View.top(), View.side()
LAMP_F, LAMP_R = View.yaw(40, True), View.yaw(40, False)
BACK = View((1, 0, 0), (0, 0, 1), (0, -1, 0), depth=1.0)      # the cab's back wall
GUIDE_VIEW = {'f': FRONT, 'r': REAR, 's': SIDE}
X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))

FINE = False                          # pickup.py --player sets it: the driven car's level, with its small parts and finer rounds
MAKER = 'TORVAL'                      # an invented maker word (tools/checks/names.mjs passes it): tailgate and grille
WORDS = []                            # the raised letters, one object of their own (the lower levels leave it out)

Z_BUMPER = 0.735                      # the front bumper's top edge: the nose is black below it
HL_TOP, HL_BOT = 1.290, 1.155         # headlamp cover
GRILLE = dict(top=1.292, bot=0.762, x=0.632, frame=0.030)
TL_TOP, TL_BOT, TL_X = 1.335, 0.935, 0.857     # tail lamp cover: top, bottom, inner edge on the pillar
BUMPER_R = 0.13                       # how far the rear bumper stands behind the tailgate


def guides(skin, view, pts):
    """Guide points (kind, a, b) dropped onto the skin and seen from `view`: (u, v) pairs."""
    return [view.uv(skin.drop(GUIDE_VIEW[k], a, b)[0]) for k, a, b in pts]


# ---------------------------------------------------------------- outlines
def headlamp_outline(skin):
    """A slim unit high on the corner: from beside the grille round to a point on the wing."""
    g = [('f', 0.668, HL_BOT), ('f', 0.660, HL_TOP), ('f', 0.86, HL_TOP), ('s', 2.56, HL_TOP),
         ('s', 2.405, HL_TOP - 0.004), ('s', 2.47, 1.218), ('s', 2.56, HL_BOT + 0.014), ('f', 0.86, HL_BOT + 0.002)]
    return cut.fillet(guides(skin, LAMP_F, g), [0.012, 0.012, 0, 0, 0.005, 0.014, 0, 0], 3)


def wing_seam():
    """Side view: from the headlamp's rear edge down to the bumper."""
    return [(2.47, 1.218), (2.458, 1.0), (2.445, Z_BUMPER)]


def grille_half():
    """The grille opening, front view, right half from top centre round to bottom centre (its surround's outer
    edge): a plain upright rectangle with cut corners, from under the bonnet's edge down to the bumper."""
    g = GRILLE
    pts = [(0.0, g['top']), (g['x'] - 0.045, g['top']), (g['x'], g['top'] - 0.04), (g['x'], g['bot'] + 0.04),
           (g['x'] - 0.045, g['bot']), (0.0, g['bot'])]
    return _fillet_open(pts, {1: 0.02, 2: 0.02, 3: 0.02, 4: 0.02})


def vent_outline():
    """An upright slot in the nose panel under each headlamp (front view)."""
    return cut.fillet([(0.765, 0.815), (0.825, 0.815), (0.825, 1.085), (0.765, 1.085)], 0.026, 3)


def taillamp_outline(skin):
    """A tall unit on the bed's rear pillar that wraps the corner."""
    y = S.BED_R
    g = [('r', TL_X, TL_BOT), ('r', TL_X, TL_TOP), ('r', 0.94, TL_TOP), ('s', y + 0.105, TL_TOP),
         ('s', y + 0.07, TL_BOT + 0.11), ('s', y + 0.045, TL_BOT), ('r', 0.94, TL_BOT)]
    return cut.fillet(guides(skin, LAMP_R, g), [0.012, 0.012, 0, 0.012, 0, 0.012, 0], 3)


def openings(skin):
    """What pickup.cut_skin() cuts into the right half of the cab:
    (view, closed outline, frame width or 0, what the inside becomes: a body slot name or 'hole')."""
    half, far = grille_half(), -2 * GRILLE['frame']          # (closed well across the centre: the frame is wide)
    return [(LAMP_F, headlamp_outline(skin), 0, 'Lens'),
            (FRONT, [(far, half[0][1])] + half + [(far, half[-1][1])], GRILLE['frame'], 'hole'),
            (FRONT, vent_outline(), 0, 'hole')]


def bed_openings(skin):
    return [(LAMP_R, taillamp_outline(skin), 0, 'Lens Red')]


# ---------------------------------------------------------------- shared builders
def vsweep(name, frames, rings, mats, mat_of=None, caps=True, sharp=35):
    """A swept solid whose section changes along the way. frames: [(point, side, up)]; rings: one closed ring of
    (a, b) offsets per frame (all the same length); the face between ring points j, j + 1 and frames i, i + 1
    takes material mats[mat_of(i, j)]."""
    n = len(rings[0])
    verts = [Vector(p) + Vector(s) * a + Vector(u) * b for (p, s, u), ring in zip(frames, rings) for a, b in ring]
    faces, idx = [], []
    for i in range(len(frames) - 1):
        for j in range(n):
            j1 = (j + 1) % n
            faces.append((i * n + j, i * n + j1, (i + 1) * n + j1, (i + 1) * n + j))
            idx.append(mat_of(i, j) if mat_of else 0)
    if caps:
        base = (len(frames) - 1) * n
        faces += [tuple(range(n - 1, -1, -1)), tuple(base + j for j in range(n))]
        idx += [0, 0]
    ob = kit.mesh(name, verts, faces, M[mats[0]])
    for m in mats[1:]:
        ob.data.materials.append(M[m])
    for p, k in zip(ob.data.polygons, idx):
        p.material_index = k
    kit.recalc(ob)
    return kit.sharp_by_angle(ob, sharp)


def plan_frames(line):
    """Frames along a plan polyline [(x, y)] that runs from the truck's left round to its right: side points
    outward, up is up."""
    out = []
    for i, (x, y) in enumerate(line):
        (xa, ya), (xb, yb) = line[max(0, i - 1)], line[min(len(line) - 1, i + 1)]
        t = Vector((xb - xa, yb - ya, 0)).normalized()
        out.append((Vector((x, y, 0)), Vector((t.y, -t.x, 0)) if t.x * y < t.y * x else Vector((-t.y, t.x, 0)), Z))
    return out


def tube(name, pts, r, material, n=8):
    """A round (or, with r = (across, up), oval) tube along a polyline."""
    pts = [Vector(p) for p in pts]
    ra, rb = r if isinstance(r, tuple) else (r, r)
    path, up = [], None
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        if up is None:
            up = Z if abs(t.z) < 0.9 else X
        side = t.cross(up).normalized()
        up = side.cross(t).normalized()
        path.append((p, side, up))
    ring = [(ra * math.cos(2 * math.pi * k / n), rb * math.sin(2 * math.pi * k / n)) for k in range(n)]
    return kit.recalc(kit.sweep(name, path, ring, M[material]))


def plate(p, d, name, w=0.305, h=0.152):
    """A plate (US size) centred at p facing d on a black backing, UV 0..1 left to right as read from outside."""
    d = Vector(d)
    right = Vector((-1, 0, 0)) if d.y > 0 else Vector((1, 0, 0))    # the reader's right, seen from outside
    vs = [p - right * w / 2 - Z * h / 2, p + right * w / 2 - Z * h / 2, p + right * w / 2 + Z * h / 2,
          p - right * w / 2 + Z * h / 2]
    ob = kit.mesh(name, vs, [(0, 1, 2, 3)], M['License'], smooth=False)
    uv = ob.data.uv_layers.new(name='UVMap')
    for loop, t in zip(ob.data.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
        uv.data[loop.index].uv = t
    if ob.data.polygons[0].normal.dot(d) < 0:
        ob.data.flip_normals()
    g = 0.012
    back = kit.box(name + '_holder', (p.x - w / 2 - g, p.y - 0.010, p.z - h / 2 - g),
                   (p.x + w / 2 + g, p.y + 0.010, p.z + h / 2 + g), M['Trim Black'])
    for v in back.data.vertices:
        v.co.y -= d.y * 0.012
    return kit.join([ob, back], NAME + '_' + name)


def fine(a, b):
    """a on the driven car's level, b on the hero level."""
    return a if FINE else b


def rrect(xh, z0, z1, r, n=3):
    """A rounded rectangle about x = 0 in the x-z plane: 4 (n + 1) points from its bottom right corner up and round."""
    out = []
    for cx, cz, a0 in ((xh - r, z0 + r, -90), (xh - r, z1 - r, 0), (-xh + r, z1 - r, 90), (-xh + r, z0 + r, 180)):
        for k in range(n + 1):
            a = math.radians(a0 + 90 * k / n)
            out.append((cx + r * math.cos(a), cz + r * math.sin(a)))
    return out


def ring_loft(name, rings, mats, cap=None, cap0=None, n=3, x0=0.0, towards=None, sharp=32):
    """Rounded rectangles joined ring to ring (a bezel, a recess, a flap): rings [(half width, z0, z1, corner radius,
    y or y(x, z))] about x = x0; mats: one material per band; cap / cap0 close the last / first ring. towards: the
    way its open face looks (a closed one finds its own outside)."""
    names = list(dict.fromkeys([*mats, *(m for m in (cap, cap0) if m)]))
    verts, faces, idx = [], [], []
    m = 4 * (n + 1)
    for xh, z0, z1, r, y in rings:
        verts += [(x + x0, y(x + x0, z) if callable(y) else y, z) for x, z in rrect(xh, z0, z1, r, n)]
    for i in range(len(rings) - 1):
        for j in range(m):
            j1 = (j + 1) % m
            faces.append((i * m + j, i * m + j1, (i + 1) * m + j1, (i + 1) * m + j))
            idx.append(names.index(mats[i]))
    for mat, base, order in ((cap, (len(rings) - 1) * m, 1), (cap0, 0, -1)):
        if mat:
            faces.append(tuple(base + j for j in range(m)[::order]))
            idx.append(names.index(mat))
    ob = kit.mesh(name, verts, faces, M[names[0]])
    for nm in names[1:]:
        ob.data.materials.append(M[nm])
    for p, k in zip(ob.data.polygons, idx):
        p.material_index = k
    kit.recalc(ob)
    if towards is not None:
        _face(ob, towards)
    return kit.sharp_by_angle(ob, sharp)


def letters(name, word, cap, place, towards, material='Badge', depth=0.005, track=1.3, wide=1.2, bold=0.004):
    """A word in raised capitals `cap` tall (Blender's own font, made mesh), `depth` proud of its surface:
    place(u, v, d) -> the point u along the word and v up from its centre, d off the surface; towards: the way
    it faces."""
    cu = bpy.data.curves.new(name, 'FONT')
    cu.body, cu.size, cu.space_character = word, 1.0, track
    cu.resolution_u, cu.fill_mode, cu.offset = fine(3, 2), 'FRONT', bold
    cu.extrude, cu.bevel_depth = fine(0.5, 0.0), 0.0        # (the hero level: flat faces standing off, no sides)
    tmp = bpy.data.objects.new(name + '_text', cu)
    bpy.context.scene.collection.objects.link(tmp)
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(tmp)
    bpy.data.curves.remove(cu)
    us, vs = [v.co.x for v in me.vertices], [v.co.y for v in me.vertices]
    k = cap / (max(vs) - min(vs))
    mu, mv = (max(us) + min(us)) / 2, (max(vs) + min(vs)) / 2
    for v in me.vertices:                                # the text lies in its x-y plane, its face at z = +0.5
        v.co = place((v.co.x - mu) * k * wide, (v.co.y - mv) * k, depth if v.co.z > 0 or not FINE else -0.001)
    me.materials.append(M[material])
    ob = kit.add_object(name, me)
    _face(ob, towards)
    return kit.sharp_by_angle(ob, 40)


def grid_lines(marks, spans, step, coarse):
    """Grid lines through every mark, at most `coarse` apart, and at most `step` apart inside each (lo, hi) span."""
    pts = sorted({*marks, *(v for sp in spans for v in sp)})
    out = [pts[0]]
    for b in pts[1:]:
        a = out[-1]
        if b - a < 1e-6:
            continue
        mid = (a + b) / 2
        n = max(1, math.ceil((b - a) / (step if any(lo <= mid <= hi for lo, hi in spans) else coarse) - 1e-6))
        out += [a + (b - a) * k / n for k in range(1, n + 1)]
    return out


def sd_rrect(x, z, xh, z0, z1, r):
    """Signed distance from (x, z) to a rounded rectangle about x = 0 (negative inside)."""
    qx, qz = abs(x) - (xh - r), abs(z - (z0 + z1) / 2) - ((z1 - z0) / 2 - r)
    return math.hypot(max(qx, 0.0), max(qz, 0.0)) + min(max(qx, qz), 0.0) - r


# ---------------------------------------------------------------- front
def _nose_line(row):
    """The plan line of a nose row from the centre round the corner to the front arch: [(x, y)], with points at
    the edges of the bumper's recesses."""
    x0, reach = S.section(S.Y_F_END)[row][0], S.NOSE_FACE[row][1]
    xs = [0.0, 0.22, 0.44, 0.47, 0.60, 0.63, 0.79, 0.82, 0.86, 0.895, 0.92, 0.938]
    line = [(x, S.nose_y(x, row)) for x in xs]
    for y in (2.60, 2.55, 2.50):
        line.append((x0 * (1 - ((y - S.Y_F_END) / reach) ** S.SUPER_F) ** (1 / S.SUPER_F), y))
    line += [(x0, S.Y_F_END), (S.section(2.415)[row][0], 2.415), (S.section(2.386)[row][0], 2.386)]
    return line


def _both_ways(line):
    return [(-x, y) for x, y in reversed(line[1:])] + line


BUMPER_F = 0.045                       # how far the front bumper's face stands off the nose
CENTRE, FOG = 0.455, (0.615, 0.805)    # its recesses: the centre one's half width, the fog lamps' (x from, to)


def front_bumper():
    """A painted bar swept along the nose from one front arch to the other, black under its lower edge: a wide black
    recess in the middle (the grille carried down into the bumper, with the plate) and a pocket for a fog lamp in
    each wing."""
    line = _both_ways(_nose_line(S.R_BUMPER))
    frames = plan_frames(line)
    kind, rings = [], []
    for (x, _), (_, out, _) in zip(line, frames):
        ax = abs(x)
        f = BUMPER_F * (0.3 + 0.7 * max(0.0, out.y) ** 2)
        if ax <= CENTRE:
            top, bot, rec, k = 0.664, 0.522, -0.020, 1
        elif FOG[0] <= ax <= FOG[1]:
            top, bot, rec, k = 0.640, 0.550, f - 0.034, 1
        else:
            top, bot, rec, k = 0.664, 0.522, f, 0
        kind.append(k)
        rings.append([(-0.06, 0.745), (f - 0.040, 0.745), (f, 0.708), (f, top + 0.008), (rec, top), (rec, bot),
                      (f, bot - 0.008), (f, 0.502), (f - 0.045, 0.455), (-0.06, 0.455)])
    dark = lambda i, j: 1 if j >= 7 or j in (3, 4, 5) and (kind[i] or kind[i + 1]) else 0  # noqa: E731
    return vsweep('bumper_front', frames, rings, ['Paint 1', 'Trim Black'], dark)


def valance():
    """The black air dam under the bumper."""
    line = _both_ways([p for p in _nose_line(0) if p[1] > 2.58])
    ring = [(-0.07, 0.470), (-0.012, 0.470), (-0.008, 0.405), (-0.030, 0.365), (-0.07, 0.365)]
    return vsweep('valance', plan_frames(line), [ring] * len(line), ['Trim Black'])


def build_front(skin):
    parts = []
    # ---- headlamps: a gloss black tub; a light strip along the bottom edge and round the corner, two projector
    # modules, an amber marker on the wing end
    hl = headlamp_outline(skin)
    unit = [bucket(skin, LAMP_F, hl, 0.075, 'hl_tub', wall='Trim Black')]
    drl = guides(skin, LAMP_F, [('f', 0.690, HL_BOT + 0.022), ('f', 0.86, HL_BOT + 0.024), ('s', 2.56, HL_BOT + 0.036),
                                ('s', 2.50, 1.208)])
    unit.append(bar(skin, LAMP_F, drl, 0.014, 0.014, 0.014, 'hl_drl', 'Headlight'))
    sig = guides(skin, LAMP_F, [('s', 2.535, 1.262), ('s', 2.455, 1.268)])
    unit.append(bar(skin, LAMP_F, sig, 0.022, 0.026, 0.010, 'hl_marker', 'Signallight'))
    for i, x in enumerate((0.722, 0.826)):
        u, v = guides(skin, LAMP_F, [('f', x, 1.246)])[0]
        p = skin.drop(LAMP_F, u, v)[0] - LAMP_F.w * 0.072
        fwd = (LAMP_F.w + Y).normalized()
        r = 0.028
        unit.append(lathe(f'hl_bezel{i}', [(r + 0.001, 0.0), (r + 0.008, 0.004), (r + 0.008, 0.046), (r, 0.050),
                                           (r, 0.034)], 16, p, fwd, 'Chrome'))
        unit.append(lathe(f'hl_lens{i}', [(r, 0.034), (r * 0.86, 0.045), (r * 0.5, 0.053), (0.0005, 0.055)], 16,
                          p, fwd, 'Headlight Lens'))
        if FINE:
            unit.append(lathe(f'hl_retainer{i}', [(r, 0.050), (r + 0.002, 0.052), (r + 0.005, 0.050)], 20,
                              p, fwd, 'Gloss Black'))
    parts.append(both_sides(unit, NAME + '_headlamps'))
    # ---- grille: the bright surround is a band on the skin (cut_skin); behind it a tub closed by a perforated
    # mesh, two blades across it on four struts and a wide spine with the maker's word
    g_in = mirror_half(inset_half(grille_half(), GRILLE['frame']))
    grille = [bucket(skin, FRONT, g_in, 0.075, 'grille_tub', wall='Gloss Black', back='Mesh', taper=0.97)]
    z0, z1 = GRILLE['bot'] + GRILLE['frame'], GRILLE['top'] - GRILLE['frame']
    zc = (z0 + z1) / 2
    grille += slats(skin, FRONT, g_in, [lerp(z0, z1, t) for t in (0.17, 0.83)], 0.022, 0.026, 0.040, 'grille_blade',
                    'Gloss Black', steps=8)
    grille += slats(skin, FRONT, g_in, [zc], 0.012, 0.092, 0.050, 'grille_spine', 'Gloss Black', steps=8)
    for s in (-1, 1):
        for i in range(3):
            z = zc + (i - 1) * 0.024
            grille.append(bar(skin, FRONT, [(s * x, z) for x in (0.248 + 0.015 * abs(i - 1), 0.4, 0.580)], 0.006,
                              0.012, 0.010, 'grille_rib', 'Copper' if i == 1 else 'Alloy'))
    for x in (-0.42, -0.14, 0.14, 0.42):
        grille.append(bar(skin, FRONT, [(x, z0 - 0.005), (x, zc), (x, z1 + 0.005)], 0.045, 0.016, 0.028, f'grille_strut{x}',
                          'Gloss Black'))
    WORDS.append(letters('grille_word', MAKER, 0.050, lambda u, v, d: (-u, skin.drop(FRONT, -u, zc + v)[0].y - 0.012 + d, zc + v),
                          Y, depth=0.004))
    parts.append(kit.join(grille, NAME + '_grille'))
    vent = vent_outline()
    fins = [bar(skin, FRONT, [(0.762, z), (0.828, z)], 0.010, 0.014, 0.02, f'vent_fin{k}', 'Graphite')
            for k, z in enumerate((0.861, 0.905, 0.950, 0.995, 1.039))]
    parts.append(both_sides([bucket(skin, FRONT, vent, 0.06, 'vent_tub', wall='Trim Black', taper=0.8)] + fins,
                            NAME + '_vents'))
    # ---- bumper: the bar, bars and the plate in its centre recess, fog lamps, the valance with a bright skid
    # plate and two tow hooks
    y_face = S.nose_y(0.0)
    bumper = [front_bumper(), valance()]
    for z in (0.556, 0.630):
        bumper.append(kit.box('intake_bar', (-CENTRE + 0.01, y_face - 0.018, z - 0.009),
                              (CENTRE - 0.01, y_face - 0.002, z + 0.009), M['Rim Dark']))
    for sx in (-1, 1):
        x = sx * (FOG[0] + FOG[1]) / 2
        p = Vector((x, S.nose_y(x) + BUMPER_F - 0.034, 0.595))
        bumper.append(lathe(f'fog_bezel{sx}', [(0.040, 0.0), (0.040, 0.014), (0.033, 0.016), (0.033, 0.008)], 14, p, Y, 'Chrome'))
        bumper.append(lathe(f'fog_lens{sx}', [(0.033, 0.008), (0.026, 0.014), (0.012, 0.018), (0.0005, 0.019)], 14, p, Y,
                            'Headlight Lens'))
        hx = sx * 0.50
        hook = [(hx - 0.034, y_face - 0.03, 0.418), (hx - 0.034, y_face + 0.012, 0.418), (hx - 0.014, y_face + 0.036, 0.418),
                (hx + 0.014, y_face + 0.036, 0.418), (hx + 0.034, y_face + 0.012, 0.418), (hx + 0.034, y_face - 0.03, 0.418)]
        bumper.append(tube(f'tow_hook{sx}', hook, 0.011, 'Copper', n=8))
    for x in (-0.56, -0.30, 0.30, 0.56) if FINE else ():   # parking sensors
        bumper.append(lathe('sensor', [(0.0005, 0.0025), (0.010, 0.0025), (0.013, 0.0)], 10,
                            (x, S.nose_y(x) + BUMPER_F - 0.0005, 0.690), Y, 'Gloss Black'))
    bumper.append(rounded_box('skid', (0.72, 0.022, 0.15), (0.0, y_face - 0.045, 0.392), 'Rim', 0.008, tilt=-0.55))
    for k in (-2, -1, 0, 1, 2):
        bumper.append(rounded_box('skid_slot', (0.085, 0.024, 0.05), (0.13 * k, y_face - 0.042, 0.397), 'Trim Black', 0.008,
                                  tilt=-0.55))
    parts.append(kit.join(bumper, NAME + '_bumper_front'))
    parts.append(plate(Vector((0.0, y_face + 0.012, 0.593)), (0, 1, 0), 'plate_front'))
    return parts


# ---------------------------------------------------------------- rear
def rear_bumper():
    """A step bumper swept across the tail and round the corners: a ribbed pad on its deck, a rolled nose, a painted
    face that leans to the sky above a crease, black where it tucks under below it, the plate's recess in the
    middle. Returns it and the black valance under it."""
    y0, r = S.BED_R, 0.05
    w = S.W_HALF(y0)
    line = [(x, y0) for x in (0.0, 0.165, 0.205, 0.61, 0.65, 0.80, 0.84, w - r)]
    turn = fine((15, 30, 45, 60, 75, 90), (30, 60, 90))
    line += [(w - r + r * math.sin(math.radians(a)), y0 + r - r * math.cos(math.radians(a))) for a in turn]
    line += [(w, y0 + 0.11), (w, y0 + 0.17)]
    line = _both_ways(line)
    frames = plan_frames(line)
    zt = 0.742
    pad_x, kind, rings, under = 0.80, [], [], []
    for (x, _), (_, out, _) in zip(line, frames):
        ax = abs(x)
        # Recess the ends of the bar for the steps, keeping the original overhang.
        a = (BUMPER_R - (0.014 if ax >= 0.65 and out.y < -0.5 else 0)) * (0.16 + 0.84 * max(0.0, -out.y) ** 2)
        o = lambda k: a * (1 - k / BUMPER_R)                    # k behind the face where the bumper is full depth  # noqa: E731
        pad = 0.004 if ax <= pad_x + 1e-6 else 0.0
        ring = [(-0.012, zt + pad), (o(0.052), zt + pad), (o(0.048), zt), (o(0.030), zt), (o(0.012), zt - 0.005),
                (o(0.002), zt - 0.016), (o(-0.004), zt - 0.036)]
        if ax <= 0.185:                                          # the plate's recess
            rec = o(0.042)
            ring += [(o(-0.007), 0.676), (rec, 0.668), (rec, 0.612), (rec, 0.560), (rec, 0.492), (o(0.030), 0.484)]
        else:
            ring += [(o(-0.007), 0.672), (o(-0.008), 0.640), (o(-0.004), 0.612), (o(0.008), 0.588), (o(0.022), 0.545),
                     (o(0.032), 0.500)]
        kind.append(ax <= 0.185)
        rings.append(ring + [(o(0.038), 0.478), (o(0.050), 0.462), (o(0.070), 0.455), (-0.012, 0.455)])
        under.append([(-0.012, 0.458), (o(0.074), 0.458), (o(0.080), 0.415), (o(0.094), 0.398), (-0.012, 0.398)])
    on_pad = lambda i: max(abs(line[i][0]), abs(line[i + 1][0])) <= pad_x + 1e-6  # noqa: E731
    mat = lambda i, j: fine(2, 1) if j < 2 and on_pad(i) else 1 if j >= 9 or j >= 7 and (kind[i] or kind[i + 1]) else 0  # noqa: E731
    bar_ = vsweep('bumper_rear', frames, rings, ['Paint 1', 'Trim Black'] + fine(['Rubber'], []), mat, sharp=28)
    return [bar_, vsweep('valance_rear', frames, under, ['Trim Black'])]


GX = S.bed_inner_x(S.BED_R) - 0.006                      # the tailgate: half width, bottom and top edge
GZ0, GZ1 = S.BED_FLOOR - 0.062, S.BED_RAIL - 0.012
PRESS = (GX - 0.085, GZ0 + 0.085, GZ1 - 0.170, 0.045)    # its pressed field: half width, bottom, top, corner radius
PRESS_D, PRESS_W = 0.012, 0.024                          # the field's depth, the width of its sloped edge
POCKET = (0.118, GZ1 - 0.112, GZ1 - 0.042)               # the handle's opening: half width, bottom, top
GATE_EDGE = 0.010                                        # the radius of the gate's outer edge


def gate_y(x, z):
    """The tailgate's outer face: crowned across, a lip rolled out along the top, the bottom tucked in, the field."""
    y = S.BED_R - 0.008 * (1 - (x / GX) ** 2)
    y -= 0.018 * smoothstep(GZ1 - 0.125, GZ1 - 0.015, z)
    y += 0.014 * smoothstep(GZ0 + 0.080, GZ0 + 0.005, z)
    return y + PRESS_D * smoothstep(0.0, -PRESS_W, sd_rrect(x, z, *PRESS))


def gate_trim():
    """An anodized insert around the lettering. The two beads and the ribs in its ends follow the pressed sheet,
    including the crown across the back. Keep the centre paint showing through behind the raised letters."""
    def face(d):
        return lambda x, z: gate_y(x, z) - d
    half, bottom, top, r = PRESS
    parts = [ring_loft('gate_frame', [(half - a, bottom + a, top - a, r - a * 0.6, face(d))
                                     for a, d in ((0.004, -0.002), (0.010, 0.009), (0.022, 0.012),
                                                  (0.035, 0.009), (0.041, 0.001))],
                      ['Gloss Black', 'Alloy', 'Graphite', 'Gloss Black'], n=fine(5, 2), towards=-Y)]
    for s in (-1, 1):
        for i in range(5):
            z = (bottom + top) / 2 + 0.036 * (i - 2)
            x1 = half - 0.055
            x0 = 0.476 + abs(i - 2) * 0.022
            # Tapered chevrons of decreasing length.
            path = [((s * x, gate_y(x, z) - 0.002, z), Y, Z) for x in (x0, x1)]
            sec = [(-0.007, 0.003), (0.003, 0.011), (0.003, -0.011), (-0.007, -0.003)]
            parts.append(vsweep('gate_flute', path, [sec] * 2, ['Copper' if i == 2 else 'Graphite']))
    # A bright lip under the handle and a camera on centre below it.
    z = POCKET[1] - 0.019
    y = gate_y(0, z)
    parts.append(rounded_box('paddle_lip', (0.188, 0.016, 0.013), (0, gate_y(0, z + 0.056), z + 0.056), 'Alloy', 0.004))
    if FINE:
        parts += [lathe('cam_rim', [(0.022, -0.007), (0.018, 0.015), (0.010, 0.015)], 12, (0, y, z), -Y, 'Graphite'),
                  lathe('cam', [(0.011, 0.014), (0.006, 0.016), (0.0002, 0.017)], 12, (0, y, z), -Y, 'Gloss Black')]
    return parts


def tailgate():
    """The gate as one pressed sheet (gate_y on a grid drawn close where the face turns), its handle in a bezel sunk
    into the sheet, the maker's word across the field, a black cap along the top; the face towards the bed is liner."""
    y1 = S.BED_R + S.GATE_T
    px, pz0, pz1, pr = PRESS
    hx, hz0, hz1 = POCKET
    step, edge, lip = fine(0.0075, 0.03), pr + PRESS_W + 0.004, fine(6, 3)
    roll = fine([0.003, GATE_EDGE], [])                      # lines in from the gate's edge, for its roll (the hero
    #                                                          level's edge is square: a sliver of roll would sparkle)
    half = grid_lines([0.0, hx, GX, *(GX - e for e in roll)], [(px - edge, px + 0.004)], step, 0.16)
    xs = [-x for x in half[:0:-1]] + half
    zs = grid_lines([GZ0, GZ0 + 0.032, GZ0 + 0.056, hz0, hz1, GZ1, *(GZ0 + e for e in roll), *(GZ1 - e for e in roll)]
                    + [GZ1 - 0.125 + 0.110 * k / (lip - 1) for k in range(lip)],
                    [(pz0 - 0.004, pz0 + edge), (pz1 - edge, pz1 + 0.004)], step, 0.13)
    nx, nz = len(xs), len(zs)

    def face(x, z):
        e = min(GX - abs(x), z - GZ0, GZ1 - z)                   # the edge rolls back
        return gate_y(x, z) + (GATE_EDGE - math.sqrt(max(0.0, GATE_EDGE ** 2 - (GATE_EDGE - e) ** 2)) if roll and e < GATE_EDGE else 0.0)

    verts = [(x, face(x, z), z) for z in zs for x in xs]
    faces, slot = [], []
    for j in range(nz - 1):
        for i in range(nx - 1):
            if abs(xs[i] + xs[i + 1]) / 2 < hx and hz0 < (zs[j] + zs[j + 1]) / 2 < hz1:
                continue                                         # the handle's opening
            faces.append((j * nx + i, j * nx + i + 1, (j + 1) * nx + i + 1, (j + 1) * nx + i))
    rim = [i for i in range(nx)] + [j * nx + nx - 1 for j in range(1, nz)] + [(nz - 1) * nx + i for i in range(nx - 2, -1, -1)] \
        + [j * nx for j in range(nz - 2, 0, -1)]
    back = len(verts)
    verts += [(verts[k][0], y1, verts[k][2]) for k in rim]
    n = len(rim)
    faces += [(rim[k], rim[(k + 1) % n], back + (k + 1) % n, back + k) for k in range(n)]
    slot = [0] * len(faces) + [1]
    faces.append(tuple(back + k for k in range(n)))
    ob = kit.mesh('gate', verts, faces, M['Paint 1'])
    ob.data.materials.append(M['Bedliner'])
    for p, k in zip(ob.data.polygons, slot):
        p.material_index = k
    kit.sharp_by_angle(kit.recalc(ob), 32)
    # ---- the handle: a gloss bezel standing a little proud, rolled into a recess; a paddle under its top edge
    zc, on = (hz0 + hz1) / 2, lambda d: (lambda x, z: gate_y(x, z) + d)  # noqa: E731
    ys = gate_y(0.0, zc)
    bezel = ring_loft('gate_bezel', [(hx + 0.016, hz0 - 0.016, hz1 + 0.016, 0.024, on(0.001)),
                                     (hx + 0.013, hz0 - 0.013, hz1 + 0.013, 0.022, on(-0.004)),
                                     (hx + 0.003, hz0 - 0.003, hz1 + 0.003, 0.013, on(-0.004)),
                                     (hx - 0.003, hz0 + 0.003, hz1 - 0.003, 0.010, on(0.001)),
                                     (hx - 0.006, hz0 + 0.006, hz1 - 0.006, 0.008, ys + 0.038)],
                       [fine('Gloss Black', 'Trim Black')] * 3 + ['Trim Black'], cap='Trim Black', n=fine(3, 2), towards=-Y)
    parts = [ob, bezel,
             rounded_box('gate_handle', (2 * hx - 0.036, 0.014, 0.036), (0.0, ys + 0.012, hz1 - 0.027), 'Trim Black', 0.006)]
    if FINE:
        parts.append(lathe('gate_lock', [(0.0005, 0.0085), (0.006, 0.0085), (0.008, 0.007), (0.008, 0.0)], 10,
                           (hx - 0.040, ys + 0.006, hz1 - 0.027), -Y, 'Chrome'))
    zw = lerp(pz0, pz1, 0.5)
    WORDS.append(letters('gate_word', MAKER, 0.112, lambda u, v, d: (u, gate_y(u, zw + v) - d, zw + v), -Y))
    # ---- the cap along the top edge, over the lip
    frames, rings = [], []
    for k in range(9):
        x = lerp(-GX, GX, k / 8)
        yf = gate_y(x, GZ1) - 0.003
        frames.append(((x, 0.0, GZ1), Y, Z))
        rings.append([(yf, -0.014), (yf - 0.002, 0.004), (yf + 0.007, 0.012), (y1 - 0.004, 0.012), (y1 + 0.004, 0.004), (y1 + 0.004, -0.014)])
    parts.append(vsweep('gate_cap', frames, rings, ['Trim Black']))
    parts.append(kit.box('gate_sill', (-GX, S.BED_R + 0.004, 0.60), (GX, S.BED_R + 0.05, GZ0 - 0.006), M['Paint 1']))
    return kit.join(parts + gate_trim(), NAME + '_tailgate')


def tail_lamp(skin):
    """The unit behind the red cover (right side): a gloss tub; a light pipe up its inner edge; beside it, top down,
    the brake lamp's fins, the amber indicator, the clear reversing lamp, a reflector; bright dividers between
    them; a marker bar on the part that wraps the side."""
    unit = [bucket(skin, LAMP_R, taillamp_outline(skin), 0.058, 'tl_tub', wall='Gloss Black')]
    x0, x1, xp = 0.890, 0.946, 0.871
    across = lambda z: [(x0, z), ((x0 + x1) / 2, z), (x1, z)]  # noqa: E731

    def fins(za, zb, n, material, name):
        pitch = (zb - za) / n
        return [bar(skin, REAR, across(za + pitch * (k + 0.5)), 0.014, pitch * 0.56, 0.020, f'{name}{k}', material) for k in range(n)]

    unit.append(bar(skin, REAR, [(xp, TL_BOT + 0.022), (xp, TL_TOP - 0.022)], 0.010, 0.012, 0.012, 'tl_pipe', 'Brakelight'))
    unit += fins(1.172, TL_TOP - 0.022, fine(5, 3), 'Brakelight', 'tl_brake')
    unit += fins(1.094, 1.152, 2, 'Signallight', 'tl_amber')
    unit.append(bar(skin, REAR, across(1.036), 0.018, 0.070, 0.012, 'tl_reverse', 'Reverselight'))
    if FINE:
        unit.append(bar(skin, REAR, across(0.968), 0.012, 0.030, 0.010, 'tl_reflector', 'Reflector'))
    for k, z in enumerate((0.990, 1.082, 1.162) if FINE else ()):
        unit.append(bar(skin, REAR, [(xp + 0.010, z), (x1 + 0.004, z)], 0.006, 0.004, 0.040, f'tl_divider{k}', 'Chrome'))
    unit.append(bar(skin, SIDE, [(S.BED_R + 0.05, TL_BOT + 0.06), (S.BED_R + 0.062, TL_TOP - 0.035)], 0.014, 0.022, 0.012,
                    'tl_wrap', 'Brakelight'))
    return unit


def hitch(y_face):
    """The receiver under the bumper: a square tube with a collar at its mouth on a cross tube, loops for the
    chains, the trailer socket beside it."""
    yb = S.BED_R + 0.10
    parts = [kit.box('hitch', (-0.040, y_face + 0.040, 0.392), (0.040, S.BED_R + 0.30, 0.472), M['Trim Black']),
             rounded_box('hitch_collar', (0.106, 0.024, 0.106), (0.0, y_face + 0.038, 0.432), 'Trim Black', 0.007),
             kit.box('hitch_mouth', (-0.031, y_face + 0.0245, 0.401), (0.031, y_face + 0.027, 0.463), M['Trim Black']),
             tube('hitch_bar', [(-0.56, yb, 0.44), (0.56, yb, 0.44)], 0.034, 'Trim Black', n=8)]
    if FINE:
        for sx in (-1, 1):
            parts.append(tube(f'hitch_loop{sx}', [(sx * 0.070, y_face + 0.075, 0.418), (sx * 0.070, y_face + 0.045, 0.400),
                                                 (sx * 0.104, y_face + 0.045, 0.400), (sx * 0.104, y_face + 0.075, 0.418)],
                              0.006, 'Trim Black', n=6))
        parts.append(lathe('socket', [(0.0005, 0.0), (0.024, 0.0), (0.027, 0.004), (0.027, 0.034), (0.034, 0.034), (0.034, 0.042)],
                           12, (-0.175, y_face + 0.050, 0.428), -Y, 'Trim Black'))
    return parts


def corner_steps(y):
    """The black mouldings wrap up over the bar's corners. A cast lip under the bumper, grip strips and an
    inset reflector. All the overlaps run into the bumper, within the overhang measured at its rolled nose."""
    parts = []
    for s in (-1, 1):
        x = s * 0.789
        parts.append(ring_loft('step_recess', [
            (0.148, 0.478, 0.665, 0.039, y + 0.045),
            (0.145, 0.481, 0.661, 0.036, y),
            (0.132, 0.494, 0.646, 0.026, y - 0.008),
            (0.120, 0.501, 0.635, 0.024, y - 0.008),
            (0.109, 0.512, 0.624, 0.017, y + 0.003)],
            ['Trim Black', 'Graphite', 'Alloy', 'Graphite'], cap='Rubber', x0=x, n=fine(3, 1), towards=-Y))
        parts.append(rounded_box('reflector', (0.156, 0.009, 0.033), (x, y - 0.002, 0.593), 'Reflector', 0.004))
        for z in (0.532, 0.554):
            parts.append(kit.box('tread', (x - 0.094, y - 0.006, z - 0.004), (x + 0.094, y + 0.004, z + 0.004), M['Graphite']))
        path = [((s * a, y, z), Y, Z) for a, z in ((0.196, 0.544), (0.230, 0.496), (0.260, 0.487), (0.616, 0.487), (0.654, 0.510))]
        sec = [(0.015, 0.019), (0.008, -0.013), (0.034, -0.032), (0.068, -0.028), (0.052, 0.020)]
        parts.append(vsweep('step_sill', path, [sec] * len(path), ['Alloy', 'Graphite'], lambda i, j: int(j > 0)))
        if FINE:
            for i in range(7):
                x = s * (0.31 + i * 0.050)
                parts.append(kit.box('bumper_pad', (x - 0.016, y + 0.046, 0.743), (x + 0.016, y + 0.132, 0.754), M['Rubber']))
            for x in (0.235, 0.60):
                parts.append(lathe('sill_bolt', [(0.011, 0), (0.010, 0.010), (0.0001, 0.010)], 6,
                                   (s * x, y + 0.013, 0.550), -Y, 'Alloy'))
    return parts


def build_rear(skin):
    parts = [both_sides(tail_lamp(skin), NAME + '_taillamps'), tailgate()]
    # ---- the step bumper with its valance, parking sensors and plate lamps; the hitch; the plate in its recess
    y_face = S.BED_R - BUMPER_R
    bumper = rear_bumper() + hitch(y_face) + corner_steps(y_face)
    if FINE:
        for x in (-0.58, -0.33, 0.33, 0.58):
            bumper.append(lathe('sensor', [(0.0005, 0.0025), (0.010, 0.0025), (0.013, 0.0)], 10, (x, y_face - 0.007, 0.655), -Y,
                                'Gloss Black'))
        for x in (-0.085, 0.085):
            bumper.append(kit.box('plate_lamp', (x - 0.022, y_face + 0.012, 0.660), (x + 0.022, y_face + 0.040, 0.668), M['Gloss Black']))
    parts.append(kit.join(bumper, NAME + '_bumper_rear'))
    parts.append(plate(Vector((0.0, y_face + 0.042 - 0.014, 0.575)), (0, -1, 0), 'plate_rear'))
    return parts


# ---------------------------------------------------------------- the bed's inside
def _wheel_well():
    """The rear wheel's box inside the bed (right side): the arch grown by 5 cm, from the inner wall inboard."""
    grow, n = 0.05, 14
    lo, hi = 0.0, S.ARCH_A + grow
    for _ in range(40):
        mid = (lo + hi) / 2
        if (S.arch_z(mid, grow) or 0) > S.BED_FLOOR:
            lo = mid
        else:
            hi = mid
    curve = [(S.Y_RA + lo * (2 * k / n - 1), max(S.BED_FLOOR, S.arch_z(lo * (2 * k / n - 1), grow) or S.BED_FLOOR))
             for k in range(n + 1)]
    x0, x1 = S.bed_inner_x(S.Y_RA) - 0.215, S.bed_inner_x(S.Y_RA) - 0.002
    verts = [(x, y, z) for x in (x0, x1) for y, z in curve]
    faces = [(k, k + 1, n + 2 + k, n + 1 + k) for k in range(n)] + [tuple(range(n, -1, -1))]
    ob = kit.recalc(kit.mesh('well', verts, faces, M['Bedliner']))
    return kit.sharp_by_angle(ob, 40)


def saddle_box():
    """A cross-bed tool chest clamped to both rails, below the back glass. Its shell drops between the wheel tubs,
    the top overhangs the sides. Form the lid from a single ribbed section, its broad channels catch the sky."""
    cy, rail = S.BED_F - 0.215, S.BED_RAIL + 0.014
    parts = [rounded_box('chest', (1.160, 0.368, 0.368), (0, cy, rail - 0.158), 'Graphite', 0.028),
             rounded_box('saddle', (1.792, 0.389, 0.098), (0, cy, rail + 0.044), 'Graphite', 0.016),
             rounded_box('gasket', (1.782, 0.390, 0.014), (0, cy, rail + 0.092), 'Trim Black', 0.005),
             rounded_box('lid', (1.820, 0.416, 0.039), (0, cy, rail + 0.117), 'Alloy', 0.012)]
    n = fine(18, 12)
    prof = [(-0.825, -0.006), (-0.814, 0)]
    for i in range(n):
        x = (i - (n - 1) / 2) * 1.60 / n
        prof.extend([(x - 0.026, 0), (x - 0.016, 0.010), (x + 0.016, 0.010), (x + 0.026, 0)])
    prof.extend([(0.814, 0), (0.825, -0.006)])
    path = [((0, cy + d, rail + 0.139), X, Z) for d in (-0.166, 0.166)]
    parts.append(vsweep('ribbed_lid', path, [prof] * 2, ['Alloy', 'Graphite'], lambda i, j: int(j % 4 != 3)))
    # Latches, protective corner blocks and a maker's tag in the middle of the lock rail.
    face = cy - 0.195
    for s in (-1, 1):
        x = s * 0.638
        parts += [rounded_box('corner_block', (0.066, 0.424, 0.054), (s * 0.866, cy, rail + 0.122), 'Graphite', 0.009),
                  rounded_box('latch_well', (0.162, 0.018, 0.086), (x, face, rail + 0.046), 'Trim Black', 0.007),
                  rounded_box('paddle', (0.107, 0.016, 0.046), (x, face - 0.013, rail + 0.046), 'Alloy', 0.007)]
        if FINE:
            parts.append(lathe('lock', [(0.010, 0), (0.010, 0.004), (0.0005, 0.004)], 10,
                               (x, face - 0.021, rail + 0.046), -Y, 'Gloss Black'))
            for dx in (-0.014, 0.014):
                for dy in (-0.162, 0.162):
                    parts.append(lathe('stud', [(0.007, 0), (0.006, 0.005), (0.0005, 0.005)], 6,
                                       (s * 0.866 + dx, cy + dy, rail + 0.149), Z, 'Alloy'))
            for h in (-0.065, -0.144, -0.223):
                parts.append(rounded_box('chest_press', (0.254, 0.014, 0.038), (s * 0.345, face + 0.011, rail + h),
                                         'Trim Black', 0.007))
    parts.append(kit.box('plaque', (-0.100, face - 0.004, rail + 0.016), (0.100, face + 0.004, rail + 0.072), M['Copper']))
    if FINE:
        WORDS.append(letters('box_mark', MAKER, 0.020, lambda u, v, d: (u, face - 0.005 - d, rail + 0.044 + v), -Y,
                             'Trim Black', depth=0.001, bold=0.012))
    return kit.join(parts, NAME + '_saddle')


def build_bed():
    xi = S.bed_inner_x(S.Y_RA)
    y0, y1 = S.BED_R + S.GATE_T, S.BED_F + 0.03
    # ---- ribbed floor
    xf, pitch, h = xi - 0.032, 0.09, 0.012
    prof = [(-xf, 0.0)]
    n = int(2 * xf / pitch)
    for k in range(n):
        xc = (k - (n - 1) / 2) * pitch
        prof += [(xc - 0.029, 0.0), (xc - 0.021, h), (xc + 0.021, h), (xc + 0.029, 0.0)]
    prof.append((xf, 0.0))
    verts = [(x, y, S.BED_FLOOR - 0.002 + dz) for y in (y0, y1) for x, dz in prof]
    m = len(prof)
    floor = kit.mesh('bed_floor', verts, [(k, k + 1, m + k + 1, m + k) for k in range(m - 1)], M['Bedliner'], smooth=False)
    _face(floor, Z)
    parts = [floor]
    # ---- front wall with its cap, wheel-well boxes, tie-down cleats
    parts.append(kit.box('bed_wall', (-xi, S.BED_F, S.BED_FLOOR - 0.02), (xi, S.BED_F + 0.03, S.BED_RAIL - 0.004), M['Bedliner']))
    parts.append(rounded_box('bed_wall_cap', (2 * xi + 0.06, 0.075, 0.022), (0.0, S.BED_F + 0.030, S.BED_RAIL - 0.004),
                             'Trim Black', 0.008))
    parts.append(kit.box('bed_wall_out', (-xi, S.BED_F - 0.002, S.Z_SILL(S.BED_F) + 0.03), (xi, S.BED_F, S.BED_RAIL - 0.012),
                         M['Paint 1']))
    well = _wheel_well()
    parts += [well, kit.mirror_x(well)]
    for sx in (-1, 1):
        for y in (y0 + 0.14, y1 - 0.16):
            parts.append(kit.box('cleat', (sx * (xi - 0.016) - 0.008, y - 0.035, S.BED_RAIL - 0.17),
                                 (sx * (xi - 0.016) + 0.008, y + 0.035, S.BED_RAIL - 0.125), M['Chrome']))
    # ---- a black cap along each rail with its stake pockets
    for sx in (-1, 1):
        frames, rings = [], []
        for k in range(7):
            y = lerp(S.BED_R + 0.012, S.BED_F + 0.07, k / 6)
            xo = S.bed_inner_x(y) + S.RAIL_W
            frames.append(((0.0, y, S.BED_RAIL), X * sx, Z))
            rings.append([(xo - 0.092, 0.0), (xo - 0.086, 0.013), (xo - 0.026, 0.013), (xo - 0.020, 0.0)])
        parts.append(vsweep(f'rail_cap{sx}', frames, rings, ['Trim Black']))
        if FINE:
            for y in (S.BED_R + 0.20, S.Y_RA + 0.62, S.BED_F + 0.26):
                parts.append(rounded_box('stake', (0.044, 0.095, 0.006), (sx * (S.bed_inner_x(y) + S.RAIL_W - 0.056), y,
                                                                         S.BED_RAIL + 0.0135), 'Gloss Black', 0.003))
    return [kit.join(parts, NAME + '_bed_inside'), saddle_box()]


# ---------------------------------------------------------------- flares, mirrors, handles, wipers ...
# the flare band's section: (distance out from the arch edge, how far it stands off the skin)
BAND = [(0.0, -0.030), (0.0, 0.84 * S.FLARE_OUT), (0.010, S.FLARE_OUT), (0.68 * S.FLARE_BAND, 0.92 * S.FLARE_OUT),
        (S.FLARE_BAND, 0.0), (S.FLARE_BAND, -0.012)]


def flare_band(skin, ya, name, z_front=None):
    """The wheel-arch flare (right side): a flat-faced band swept round the arch edge, standing off the skin."""
    verts = []
    path = S.arch_path(ya, 26, z_front)
    for y, z, ny, nz in path:
        for d, out in BAND:
            dd = max(d, 0.03)                                    # (the skin's own edge is no place to drop on)
            yy, zz = y + ny * dd, z + nz * dd
            x = skin.drop(SIDE, yy, max(zz, S.Z_SILL(yy) + 0.045))[0].x
            verts.append((x + out, y + ny * d, z + nz * d))
    n = len(BAND)
    faces = [(i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j)
             for i in range(len(path) - 1) for j in range(n - 1)]
    faces += [tuple(range(n)), tuple((len(path) - 1) * n + j for j in range(n))]
    ob = kit.recalc(kit.mesh(name, verts, faces, M['Paint 1']))
    ob.data.materials.append(M['Graphite'])
    ob.data.materials.append(M['Trim Black'])
    for i, p in enumerate(ob.data.polygons):
        p.material_index = (2, 1, 1, 0, 0)[i % (n - 1)] if i < len(faces) - 2 else 2
    _face(ob, X)
    return kit.sharp_by_angle(ob, 30)


def _mirror(skin, y_tip, belt_z):
    """A tall mirror head on two arms, from a black foot on the door's mirror patch."""
    y = y_tip - 0.075
    foot = skin.drop(SIDE, y, belt_z(y) + 0.045)[0]
    c = Vector((foot.x + 0.215, y + 0.015, belt_z(y) + 0.125))
    w, d, h = 0.165, 0.095, 0.255
    parts = [rounded_box('mirror_head', (w, d, h), c, 'Trim Black', 0.03, segments=2),
             rounded_box('mirror_foot', (0.03, 0.115, 0.13), (foot.x + 0.006, y + 0.005, belt_z(y) + 0.062), 'Trim Black', 0.012),
             kit.box('mirror_lamp', (c.x + 0.01, c.y + d / 2 - 0.002, c.z + 0.05), (c.x + w / 2 - 0.02, c.y + d / 2 + 0.003, c.z + 0.066),
                     M['Signallight'])]
    gx, gz = w / 2 - 0.014, h / 2 - 0.016
    glass = kit.mesh('mirror_glass', [(c.x - gx, c.y - d / 2 - 0.002, c.z - gz), (c.x + gx, c.y - d / 2 - 0.002, c.z - gz),
                                      (c.x + gx, c.y - d / 2 - 0.002, c.z + gz), (c.x - gx, c.y - d / 2 - 0.002, c.z + gz)],
                     [(0, 1, 2, 3)], M['Chrome'], smooth=False)
    _face(glass, -Y)
    parts.append(glass)
    parts.append(rounded_box('mirror_cap', (0.163, 0.077, 0.059), c + Z * 0.10, 'Paint 1', 0.018))
    parts.append(kit.box('blindspot_divider', (c.x - gx, c.y - d / 2 - 0.005, c.z - 0.060),
                         (c.x + gx, c.y - d / 2, c.z - 0.052), M['Trim Black']))
    for dz in (-0.055, 0.055):
        parts.append(tube('mirror_arm', [(foot.x - 0.005, y + 0.005, belt_z(y) + 0.062 + dz * 0.7),
                                         (c.x - w / 2 + 0.02, c.y, c.z - 0.02 + dz)], 0.013, 'Trim Black', n=6))
    return parts


def backlight(skin, zt):
    """Guides and a latch over the sliding centre pane. Each rail follows the back of the cab. The light over
    the glass has two clear cargo lenses outboard of the stop light, under a common rain lip."""
    parts = [rounded_box('stop_housing', (0.526, 0.060, 0.060), (0, S.Y_BACK - 0.008, zt - 0.031), 'Graphite', 0.014),
             rounded_box('stop_lens', (0.332, 0.018, 0.035), (0, S.Y_BACK - 0.035, zt - 0.034), 'Brakelight High', 0.006)]
    for s in (-1, 1):
        x = s * 0.208
        parts.append(rounded_box('cargo_lens', (0.072, 0.018, 0.034), (x, S.Y_BACK - 0.035, zt - 0.034), 'Prism', 0.007))
        x = s * 0.230
        points = [skin.drop(BACK, abs(x), z)[0] for z in (1.46, 1.62, 1.79)]
        frames = [((x, p.y, p.z), X * s, -Y) for p in points]
        sec = [(-0.016, -0.006), (-0.016, 0.009), (-0.010, 0.013), (0.012, 0.013), (0.018, 0.007), (0.018, -0.006)]
        parts.append(vsweep('slider_post', frames, [sec] * 3, ['Trim Black', 'Graphite'], lambda i, j: int(j == 1)))
    for z in (1.462, 1.789):
        frames = []
        for i in range(-4, 5):
            x = 0.15 * i
            p = skin.drop(BACK, abs(x), z)[0]
            frames.append(((x, p.y - 0.003, z), Z, -Y))
        sec = [(-0.013, -0.006), (0.013, -0.006), (0.012, 0.009), (0.009, 0.012), (-0.008, 0.012), (-0.013, 0.008)]
        parts.append(vsweep('slider_track', frames, [sec] * len(frames), ['Gloss Black', 'Graphite'], lambda i, j: int(j == 3)))
    if FINE:
        y = skin.drop(BACK, 0.227, 1.625)[0].y
        parts.append(rounded_box('latch', (0.068, 0.027, 0.048), (0.220, y - 0.007, 1.625), 'Graphite', 0.007))
        for k in range(-3, 4):
            z = 1.626 + k * 0.042
            path = [((0.105 * i, skin.drop(BACK, 0.105 * abs(i), z)[0].y - 0.003, z), Z, -Y) for i in range(-6, 7)]
            parts.append(kit.recalc(kit.sweep('heater', path, [(-0.0007, 0), (0.0007, 0), (0, 0.001)], M['Graphite'])))
    return parts


def flank(skin, belt_z):
    """Protective strips on each door stop short of the shut lines. A small engine badge in a cast bezel
    follows the shoulder, and a thin return of polished metal edges the bottom of the side glass."""
    parts = []
    for ya, yb in ((-0.998, 0.052), (0.088, 1.166)):
        frame, section = [], []
        for k in range(7):
            y = lerp(ya, yb, k / 6)
            p = skin.drop(SIDE, y, 0.643)[0]
            frame.append((p, X, Z))
            f = 0.70 if k in (0, 6) else 1
            section.append([(-0.032, -0.064), (0.013, -0.064 * f), (0.017, -0.046 * f), (0.020, 0.022 * f),
                            (0.016, 0.036 * f), (0.011, 0.045 * f), (-0.022, 0.045 * f)])
        parts.append(vsweep('door_sill', frame, section, ['Graphite', 'Alloy', 'Trim Black'],
                            lambda i, j: 1 if j == 3 else 2 if j < 2 else 0))
        pts = [(y, belt_z(y) - 0.013) for y in (lerp(max(ya, -0.95), min(yb, 1.13), k / 8) for k in range(9))]
        parts.append(bar(skin, SIDE, pts, -0.008, 0.015, 0.014, 'window_return', 'Alloy'))
    y, z = 0.943, 1.119
    pts = [(y + dy, z) for dy in (-0.141, 0, 0.141)]
    parts.append(bar(skin, SIDE, pts, -0.012, 0.073, 0.022, 'engine_badge', 'Graphite'))
    for i in range(3):
        y0 = y - 0.133 + i * 0.032
        parts.append(bar(skin, SIDE, [(y0, z - 0.027), (y0 + 0.025, z + 0.027)], -0.017, 0.017, 0.009, 'slash', 'Copper'))
    if FINE:
        for sx in (-1, 1):
            WORDS.append(letters('v8', 'V8', 0.046, lambda u, v, d, sx=sx: (
                sx * (skin.drop(SIDE, y + 0.052 + sx * u, z + v)[0].x + 0.014 + d), y + 0.052 + sx * u, z + v),
                X * sx, depth=0.003, bold=0.012))
    return parts


def build_exterior(skin, bed_skin, y_tip, handles, belt_z):
    parts = []
    parts.append(both_sides([flare_band(skin, S.Y_FA, 'flare_f', z_front=Z_BUMPER + 0.012),
                             flare_band(bed_skin, S.Y_RA, 'flare_r')], NAME + '_flares'))
    parts.append(both_sides(_mirror(skin, y_tip, belt_z), NAME + '_mirrors'))
    parts.append(both_sides(flank(skin, belt_z), NAME + '_flank'))
    # ---- door handles: a bar standing off the recess cut into the skin
    bars = []
    for i, (yc, zc) in enumerate(handles):
        path, n = [], 6
        for k in range(n + 1):
            t = k / n
            p = skin.drop(SIDE, yc - 0.112 + 0.224 * t, zc)[0]
            lift = 0.005 + 0.016 * math.sin(math.pi * min(1.0, max(0.0, (t - 0.02) / 0.96))) ** 0.5
            path.append((p + X * lift, Z, X))
        h = 0.015
        ring = [(-h, -0.004), (-h * 0.7, 0.006), (h * 0.7, 0.006), (h, -0.004), (h * 0.6, -0.011), (-h * 0.6, -0.011)]
        bars.append(kit.recalc(kit.sweep(f'handle{i}', path, ring, M['Chrome'])))
    parts.append(both_sides(bars, NAME + '_handles'))
    # ---- wipers: two blades parked along the base of the windscreen, arms from the scuttle
    wip = []
    for i, (x0, x1, px) in enumerate(((-0.66, 0.04, 0.12), (0.08, 0.72, 0.76))):
        blade = []
        for k in range(7):
            x = lerp(x0, x1, k / 6)
            p, nrm = skin.drop(TOP, x, S.valley_y(min(abs(x), 0.72)) - 0.085)
            blade.append((p + nrm * 0.012, Y, nrm))
        wip.append(kit.recalc(kit.sweep(f'wiper_blade{i}', blade, [(-0.006, -0.010), (0.006, -0.010), (0.004, 0.004),
                                                                    (-0.004, 0.004)], M['Trim Black'])))
        pivot, nrm = skin.drop(TOP, px, S.valley_y(min(abs(px), 0.72)) + 0.012)
        wip.append(kit.recalc(kit.sweep(f'wiper_arm{i}', [(pivot + nrm * 0.012, Y, nrm), (blade[3][0] + nrm * 0.006, Y, nrm)],
                                        [(-0.007, -0.004), (0.007, -0.004), (0.005, 0.004), (-0.005, 0.004)], M['Trim Black'])))
    parts.append(kit.join(wip, NAME + '_wipers'))
    # ---- aerial fin on the roof
    fin, verts, faces = [], [], []
    for dy, hgt, wid in ((0.095, 0.004, 0.013), (0.035, 0.032, 0.032), (-0.03, 0.056, 0.036), (-0.08, 0.050, 0.024),
                         (-0.097, 0.004, 0.011)):
        p = skin.drop(TOP, 0.0, -0.80 + dy)[0] - Z * 0.004
        verts += [p - X * wid, p - X * wid * 0.55 + Z * hgt * 0.75, p + Z * hgt, p + X * wid * 0.55 + Z * hgt * 0.75, p + X * wid]
        fin.append(p)
    for i in range(len(fin) - 1):
        faces += [(i * 5 + j, i * 5 + j + 1, (i + 1) * 5 + j + 1, (i + 1) * 5 + j) for j in range(4)]
    parts.append(kit.join([kit.recalc(kit.mesh('aerial', verts, faces, M['Gloss Black']))], NAME + '_aerial'))
    # ---- the third brake light in its housing at the top of the cab's back
    zt = S.section(S.Y_R_END)[S.R_TOP][1]
    trim = backlight(skin, zt)
    # ---- side steps: an oval bar under the doors on three brackets, black pads at each door; rear mud flaps
    for sx in (-1, 1):
        x, z = sx * 0.952, 0.415
        trim.append(tube(f'step{sx}', [(sx * 0.80, 1.19, 0.455), (x, 1.13, z), (x, -1.03, z), (sx * 0.80, -1.10, 0.455)],
                         (0.052, 0.034), 'Rim', n=10))
        for y in (0.62, -0.42):
            trim.append(rounded_box('step_pad', (0.085, 0.40, 0.014), (x, y, z + 0.032), 'Trim Black', 0.005))
        for y in (0.95, 0.05, -0.85):
            trim.append(kit.box('step_bracket', (min(x, sx * 0.72), y - 0.02, 0.43), (max(x, sx * 0.72), y + 0.02, 0.455), M['Underbody']))
        y = S.Y_RA - S.ARCH_A - 0.035                       # a rubber flap behind the rear wheel, its rim a little thicker
        trim.append(ring_loft(f'mud_flap{sx}', [(0.125, 0.34, 0.63, 0.020, y), (0.125, 0.34, 0.63, 0.020, y - 0.012),
                                               (0.110, 0.355, 0.615, 0.012, y - 0.012), (0.106, 0.359, 0.611, 0.010, y - 0.008)],
                              ['Rubber'] * 3, cap='Rubber', cap0='Rubber', x0=sx * 0.852) if FINE else
                    kit.box('mud_flap', (sx * 0.852 - 0.125, y - 0.010, 0.34), (sx * 0.852 + 0.125, y, 0.63), M['Trim Black']))
    if FINE:                                                # the drive's mark high on the bed's flanks, behind the wheels
        yc, zc = S.BED_R + 0.36, 1.235
        for sx in (-1, 1):
            WORDS.append(letters(f'mark{sx}', '4X4', 0.046, lambda u, v, d, sx=sx: (
                sx * (bed_skin.drop(SIDE, yc + sx * u, zc + v)[0].x + d), yc + sx * u, zc + v), X * sx, depth=0.004))
            for y in (S.BED_R + 0.23, S.BED_F - 0.57):
                x = sx * (S.bed_inner_x(y) + 0.05)
                trim.append(tube('tie_down', [(x, y + dy, S.BED_RAIL + h) for dy, h in
                                               ((-0.060, 0), (-0.060, 0.046), (-0.044, 0.058), (0.044, 0.058),
                                                (0.060, 0.046), (0.060, 0))], 0.009, 'Alloy', n=6))
    parts.append(kit.join(trim, NAME + '_trim'))
    return parts


# ---------------------------------------------------------------- underside
def _liner(ya, x0, x1, name):
    """A wheel-arch liner (right side): a drum over the wheel just outside the arch edge, closed on the inside."""
    grow, n = 0.02, 14
    a = S.ARCH_A + grow
    verts, faces = [], []
    for k in range(n + 1):
        dy = -a * math.cos(math.pi * k / n)
        dy = max(-a + 1e-4, min(a - 1e-4, dy))
        z = S.arch_z(dy, grow)
        if k in (0, n):
            z = S.Z_SILL(ya + dy) + 0.02
        verts += [(x0, ya + dy, z), (x1, ya + dy, z)]
    for k in range(n):
        faces.append((2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2))
    faces.append(tuple(2 * k for k in range(n + 1)))
    ob = kit.mesh(name, verts, faces, M['Underbody'], smooth=True)
    _face(ob, Vector((0, 0, -1)))
    return kit.sharp_by_angle(ob, 50)


def build_underside():
    m = M['Underbody']
    half = S.TRACK / 2 - S.TYRE_W / 2 - 0.09
    fa0, fa1 = S.Y_FA - S.ARCH_A - 0.02, S.Y_FA + S.ARCH_A + 0.02
    parts = [
        kit.box('floor_cab', (-0.90, S.Y_BACK + 0.02, 0.49), (0.90, fa0, 0.51), m),
        kit.box('floor_engine', (-half, fa0, 0.40), (half, 2.44, 0.42), m),
        kit.box('floor_nose', (-0.86, fa1, 0.44), (0.86, 2.66, 0.46), m),
        kit.box('floor_bed', (-0.87, S.BED_R + 0.02, 0.78), (0.87, S.BED_F - 0.005, 0.80), m),
        kit.box('tank', (-0.86, -0.95, 0.36), (-0.55, 0.35, 0.49), m),
        kit.box('silencer', (0.56, -0.85, 0.36), (0.82, -0.15, 0.49), m),
    ]
    if FINE:                                                # (out of sight from every camera but one on the ground)
        parts += [kit.box('gearbox', (-0.15, 0.85, 0.36), (0.15, 1.55, 0.49), m),
                  kit.box('cross_front', (-0.50, S.Y_FA - 0.09, 0.30), (0.50, S.Y_FA + 0.09, 0.40), m)]
    for sx in (-1, 1):
        parts.append(kit.box('rail', (sx * 0.475 - 0.035, S.BED_R + 0.10, 0.49), (sx * 0.475 + 0.035, 2.50, 0.60), m))
        if FINE:
            parts.append(tube('damper', [(sx * 0.57, S.Y_RA, 0.40), (sx * 0.50, S.Y_RA + 0.22, 0.69)],
                              0.026, 'Rim Dark', n=8))
            parts.append(kit.box('arm', (min(sx * 0.45, sx * 0.74), S.Y_FA - 0.05, 0.32), (max(sx * 0.45, sx * 0.74), S.Y_FA + 0.05, 0.37), m))
        parts.append(kit.box('spring', (sx * 0.56 - 0.03, S.Y_RA - 0.62, 0.465), (sx * 0.56 + 0.03, S.Y_RA + 0.62, 0.49), m))
    # ---- rear axle with its differential (the lowest point: the ground clearance), propshaft
    parts.append(tube('axle', [(-0.77, S.Y_RA, 0.42), (0.77, S.Y_RA, 0.42)], 0.046, 'Underbody', n=8))
    r = 0.42 - S.CLEARANCE
    parts.append(lathe('diff', [(0.0005, -0.17), (r * 0.62, -0.15), (r, -0.07), (r, 0.07), (r * 0.62, 0.15), (0.0005, 0.17)], 12,
                       (0.0, S.Y_RA, 0.42), X, 'Underbody'))
    parts.append(tube('propshaft', [(0.0, 0.86, 0.44), (0.0, S.Y_RA + 0.16, 0.425)], 0.04, 'Underbody', n=8))
    # ---- exhaust: from the silencer over the axle to a bright tip under the bumper
    pipe = [(0.69, -0.85, 0.43), (0.69, -1.30, 0.47), (0.62, S.Y_RA, 0.57), (0.56, S.Y_RA - 0.45, 0.47), (0.55, S.BED_R + 0.26, 0.40),
            (0.55, S.BED_R + 0.05, 0.385)]
    parts.append(tube('exhaust', pipe, 0.034, 'Underbody', n=8))
    tip_dir = (Vector(pipe[-1]) - Vector(pipe[-2])).normalized()
    at = Vector(pipe[-1]) - tip_dir * 0.02
    parts.append(lathe('exhaust_tip', [(0.036, 0.0), (0.049, 0.0), (0.054, 0.014), (0.054, 0.168), (0.051, 0.176), (0.044, 0.176)],
                       fine(24, 12), at, tip_dir, 'Alloy'))
    bore = lathe('exhaust_bore', [(0.044, 0.176), (0.042, 0.16), (0.042, 0.06), (0.0005, 0.06)],
                 fine(24, 12), at, tip_dir, 'Bore')
    _face(bore, tip_dir)
    parts.append(bore)
    # ---- the spare wheel under the bed, behind the axle
    c = (0.0, S.BED_R + 0.50, 0.525)
    parts.append(lathe('spare_tyre', [(0.215, -0.10), (0.33, -0.115), (0.385, -0.085), (0.398, 0.0), (0.385, 0.085), (0.33, 0.115),
                                      (0.215, 0.10)], 20, c, Z, 'Tyre'))
    parts.append(lathe('spare_rim', [(0.215, -0.10), (0.19, -0.06), (0.07, -0.05), (0.0005, -0.05)], 20, c, Z, 'Rim Dark'))
    # ---- wheel-arch liners
    for ya, name in ((S.Y_FA, 'liner_f'), (S.Y_RA, 'liner_r')):
        ln = _liner(ya, half, S.W_HALF(ya) - 0.028, name)
        parts += [ln, kit.mirror_x(ln)]
    return [kit.join(parts, NAME + '_underbody')]


# ---------------------------------------------------------------- cabin
FLOOR = 0.60                          # the cab floor
SEAT = 0.90                           # the seat cushions' centre height


def _seat(name, x, y, width, rear=False):
    """Cushion, backrest and headrest; y is the front edge of the cushion."""
    lm = 'Leather'
    p = [rounded_box(name + '_cushion', (width, 0.50, 0.15), (x, y - 0.25, SEAT), lm, 0.045, segments=fine(2, 1)),
         rounded_box(name + '_base', (width - 0.08, 0.42, SEAT - FLOOR - 0.06), (x, y - 0.27, (SEAT + FLOOR) / 2 - 0.04), 'Interior', 0.02)]
    back_y, back_z = y - 0.555, SEAT + 0.385
    p.append(rounded_box(name + '_back', (width - 0.03, 0.13, 0.68), (x, back_y, back_z), lm, 0.045, tilt=0.24, segments=fine(2, 1)))
    if not rear:
        for sx in (-1, 1):
            p.append(rounded_box(name + f'_bolster{sx}', (0.075, 0.17, 0.54), (x + sx * (width / 2 - 0.03), back_y + 0.035, back_z - 0.03),
                                 lm, 0.03, tilt=0.24))
    p.append(rounded_box(name + '_head', (0.25, 0.10, 0.19), (x, back_y - 0.105, SEAT + 0.81), lm, 0.045, tilt=0.10, segments=fine(2, 1)))
    if FINE:
        for offset in (-0.065, 0.065):
            p.append(tube(name + '_post', [(x + offset, back_y - 0.105, SEAT + z) for z in (0.65, 0.75)],
                          0.007, 'Chrome', n=8))
        return p
    p.append(kit.box(name + '_post', (x - 0.06, back_y - 0.105, SEAT + 0.66), (x + 0.06, back_y - 0.085, SEAT + 0.74), M['Chrome']))
    return p


def _roof_trim(glass_cuts):
    """The trim inside the greenhouse (pillars, roof): the skin's upper rows moved inward, the glass cut out."""
    rows = range(S.R_BELT, S.R_TOP + 1)
    n_y = 22
    ys = [lerp(1.26, S.Y_R_END, k / (n_y - 1)) for k in range(n_y)]
    grid = []
    for y in ys:
        sec = S.section(y)
        grid.append([(sec[r][0], y, sec[r][1]) for r in rows])
    n = len(rows)
    faces = [(i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j) for i in range(n_y - 1) for j in range(n - 1)]
    me = bpy.data.meshes.new('roof_trim')
    me.from_pydata([p for r in grid for p in r], [], faces)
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
    ob = kit.add_object('roof_trim', me)
    return [ob, kit.mirror_x(ob)]


def _back_panel(pane):
    """The trim on the cab's back wall, the rear window cut out (right half): as wide as the cab is inside."""
    y = S.Y_BACK + 0.04
    me = bpy.data.meshes.new('back_panel')
    sec = S.section(S.Y_R_END)[S.R_CREASE:S.R_RI + 1]         # the skin from the crease up to the roof's edge
    rows = []
    for z in (FLOOR, 1.30, 1.62, 1.80, 1.88):
        (x0, z0), (x1, z1) = next(pair for pair in zip(sec, sec[1:]) if z <= pair[1][1])
        x = min(0.90, lerp(x0, x1, max(0.0, (z - z0) / (z1 - z0))) - 0.035)
        rows += [(0.0, y, z), (x / 2, y, z), (x, y, z)]
    me.from_pydata(rows, [], [(i * 3 + j, i * 3 + j + 1, (i + 1) * 3 + j + 1, (i + 1) * 3 + j) for i in range(4) for j in range(2)])
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.normal_update()
    if next(iter(bm.faces)).normal.y > 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
        bm.normal_update()
    c = cut.Cutter(bm, snap=0.0)
    c.cut(BACK, pane, closed=True)
    bmesh.ops.delete(bm, geom=c.inside(BACK, pane), context='FACES')
    bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    bm.to_mesh(me)
    bm.free()
    me.materials.append(M['Interior'])
    ob = kit.add_object('back_panel', me)
    return [ob, kit.mirror_x(ob)]


def _tub():
    """Floor and door cards with an armrest ledge, closed front and rear (right half)."""
    ys = [1.24, 1.0, 0.7, 0.4, 0.1, -0.2, -0.5, -0.8, S.Y_BACK + 0.045]
    grid = []
    for y in ys:
        w, de = S.W_HALF(y), S.DECK_E(y)
        grid.append([(0.0, y, FLOOR), (w - 0.13, y, FLOOR), (w - 0.105, y, FLOOR + 0.10), (w - 0.105, y, 1.10),
                     (w - 0.17, y, 1.145), (w - 0.17, y, 1.19), (w - 0.10, y, 1.31), (w - S.BELT_IN - 0.04, y, de - 0.012)])
    n = len(grid[0])
    verts = [p for r in grid for p in r]
    faces = [(i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j) for i in range(len(ys) - 1) for j in range(n - 1)]
    faces.append(tuple(range(n)))                                              # front wall
    faces.append(tuple((len(ys) - 1) * n + j for j in range(n - 1, -1, -1)))   # rear wall
    ob = kit.mesh('tub', verts, faces, M['Interior'], smooth=False)
    _face(ob, Vector((-1, 0, 0.3)))
    kit.sharp_by_angle(ob, 25)
    return [ob, kit.mirror_x(ob)]


def build_cabin(glass_cuts, rear_pane):
    parts = _roof_trim(glass_cuts) + _back_panel(rear_pane) + _tub()
    im = 'Interior'
    # ---- dashboard: pad under the windscreen, instrument hood, centre screen, console
    parts.append(rounded_box('dash', (1.74, 0.52, 0.20), (0.0, 1.02, 1.265), im, 0.06, tilt=-0.08))
    parts.append(rounded_box('dash_low', (1.70, 0.30, 0.50), (0.0, 0.93, 0.95), im, 0.04))
    parts.append(rounded_box('binnacle', (0.40, 0.22, 0.10), (-0.42, 0.87, 1.385), im, 0.04))
    parts.append(rounded_box('screen', (0.32, 0.02, 0.19), (0.0, 0.775, 1.30), 'Gloss Black', 0.006, tilt=-0.15, segments=1))
    parts.append(rounded_box('console', (0.30, 1.05, 0.34), (0.0, 0.26, FLOOR + 0.17), im, 0.03))
    parts.append(rounded_box('armrest', (0.28, 0.42, 0.09), (0.0, 0.05, FLOOR + 0.385), 'Leather', 0.03))
    # ---- steering wheel: rim, three spokes, boss, column (driver on the left)
    centre = Vector((-0.42, 0.665, 1.255))
    axis = Vector((0, -math.cos(math.radians(24)), math.sin(math.radians(24))))
    ring = [(0.19 + 0.017 * math.cos(2 * math.pi * k / 8), 0.017 * math.sin(2 * math.pi * k / 8)) for k in range(9)]
    parts.append(lathe('wheel_rim', ring, 20, centre, axis, im))
    e2 = axis.cross(X).normalized()
    for ang in (0, 180, 270):
        a = math.radians(ang)
        d = X * math.cos(a) + e2 * math.sin(a)
        side = axis.cross(d).normalized()
        parts.append(kit.sweep(f'wheel_spoke{ang}', [(centre + d * 0.03 - axis * 0.02, side, axis), (centre + d * 0.185, side, axis)],
                               [(-0.022, -0.008), (0.022, -0.008), (0.018, 0.008), (-0.018, 0.008)], M[im]))
    parts.append(lathe('wheel_boss', [(0.0005, 0.012), (0.045, 0.010), (0.064, -0.006), (0.064, -0.03), (0.03, -0.05), (0.03, -0.24)],
                       12, centre, axis, im))
    # ---- two front seats, the rear bench
    for sx in (-1, 1):
        parts += _seat('seat', sx * 0.43, 0.62, 0.54)
        parts += _seat('bench', sx * 0.45, -0.40, 0.60, rear=True)
    parts.append(rounded_box('bench_mid', (0.30, 0.50, 0.14), (0.0, -0.65, SEAT), 'Leather', 0.04))
    parts.append(rounded_box('bench_mid_back', (0.30, 0.12, 0.62), (0.0, -0.955, SEAT + 0.36), 'Leather', 0.04, tilt=0.24))
    for o in parts:
        if not o.name.startswith('tub'):
            for p in o.data.polygons:
                p.use_smooth = True
    return [kit.join(parts, NAME + '_interior')]
