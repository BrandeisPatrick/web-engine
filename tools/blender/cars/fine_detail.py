"""fine_detail: builders for the level of the car the player drives (a car script's --player, lib/kit.py FINE), shared
by the cars: the small parts and the finer rounds a chase camera a few metres off sees, its tail first.

vsweep, tube, ring_loft, rrect   solids whose section changes, tubes, bezels (used at every level by the pickup)
materials(spec)       a car's material table with this level's extra materials and the engine's surfaces (TILES)
resample, trace       a view polyline at even steps, its corners rounded: a part of many short pieces follows the skin
strip                 saloon_detail.bar with a crowned face
light_guide           a lit rod on a bright bead
cells, tail_unit      rows of reflector cups with a bulb's dome (brake, amber, reversing lamp), the unit they fill
stop_lamp             a high stop lamp: a housing with a row of cells
reflector, sensors, plate_lamps, tail_pipe      what else a tail has
aerial, wiper, mirror_trim, grip                        roof, glass and door parts

Everything is placed as saloon_detail.py places it: view points dropped onto a kit.Skin. This module and saloon_detail
import each other, so its builders are named through the module (`base.lathe`).
"""
import math

import bmesh
from mathutils import Vector

import saloon_detail as base
from lib import kit
from lib.kit import M
from lib.loft import Curve, lerp

Z = Vector((0, 0, 1))
X = Vector((1, 0, 0))

# the engine's surfaces (lib/kit.py `tile`) a car without any of its own gets on this level
TILES = {'Trim Black': (7, 25), 'Lens Red': (4, 45), 'Reflector': (5, 45), 'Interior': (7, 25), 'Leather': (14, 14),
         'Underbody': (7, 16)}
EXTRA = {
    'Brakelight High': dict(color=(0.60, 0.02, 0.02), rough=0.15, emit=0.5, emit_color=(1.0, 0.04, 0.02)),
    'Reverselight': dict(color=(0.86, 0.87, 0.88), rough=0.10, metal=0.6, tile=(5, 45)),
    'Rubber': dict(color=(0.022, 0.022, 0.023), rough=0.9, tile=(12, 12)),
    'Bore': dict(color=(0.004, 0.004, 0.004), rough=0.96),
    'Alloy': dict(color=(0.32, 0.34, 0.36), metal=0.86, rough=0.34),
    'Tyre': dict(color=(0.025, 0.025, 0.025), rough=0.85),
}


def materials(spec):
    """The car's own table; on the driven car's level with TILES on its materials and EXTRA beside them."""
    if not kit.FINE:
        return spec
    own = {n: dict(s, tile=TILES[n]) if n in TILES and 'tile' not in s else s for n, s in spec.items()}
    return {**EXTRA, **own}


# ---------------------------------------------------------------- solids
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
    for mat, first, order in ((cap, (len(rings) - 1) * m, 1), (cap0, 0, -1)):
        if mat:
            faces.append(tuple(first + j for j in range(m)[::order]))
            idx.append(names.index(mat))
    ob = kit.mesh(name, verts, faces, M[names[0]])
    for nm in names[1:]:
        ob.data.materials.append(M[nm])
    for p, k in zip(ob.data.polygons, idx):
        p.material_index = k
    kit.recalc(ob)
    if towards is not None:
        base._face(ob, towards)
    return kit.sharp_by_angle(ob, sharp)


# ---------------------------------------------------------------- strips along a view polyline
def resample(pts, step=0.02, count=None):
    """The polyline at even steps of its length (its corners kept unless count is given: count + 1 even points)."""
    pts = [Vector(p) for p in pts]
    if count is None:
        out = [pts[0]]
        for a, b in zip(pts, pts[1:]):
            n = max(1, math.ceil((b - a).length / step))
            out += [a.lerp(b, k / n) for k in range(1, n + 1)]
        return [tuple(p) for p in out]
    run = [0.0]
    for a, b in zip(pts, pts[1:]):
        run.append(run[-1] + (b - a).length)
    out, i = [], 0
    for k in range(count + 1):
        s = run[-1] * k / count
        while i < len(pts) - 2 and s > run[i + 1]:
            i += 1
        out.append(tuple(pts[i].lerp(pts[i + 1], (s - run[i]) / max(1e-9, run[i + 1] - run[i]))))
    return out


def trace(pts, r=0.012, step=0.02):
    """An open view polyline with every corner rounded (radius r) and points at most `step` apart."""
    return resample(base._fillet_open(pts, {i: r for i in range(1, len(pts) - 1)}, 4), step)


def strip(skin, view, pts, back, height, depth, name, material, crown=0.35, n=6, sharp=50):
    """A bar that follows the skin `back` behind it along the view points pts, `height` across and `depth` deep, its
    face crowned by `crown` of the depth; full width through its bends."""
    pos = [skin.drop(view, a, b)[0] - view.w * back for a, b in pts]
    h = height / 2
    path, rings = [], []
    face = [(lerp(-h, h, k / n), -crown * depth * (2 * k / n - 1) ** 2) for k in range(n + 1)]
    for i, p in enumerate(pos):
        a, b = (p - pos[i - 1]).normalized() if i else None, (pos[i + 1] - p).normalized() if i < len(pos) - 1 else None
        t = ((a or b) + (b or a)).normalized()
        k = 1 / max(0.6, t.dot(a or b))
        path.append((p, view.w.cross(t).normalized(), view.w))
        rings.append([(u * k, v) for u, v in face] + [(h * 0.8 * k, -depth), (-h * 0.8 * k, -depth)])
    return vsweep(name, path, rings, [material], sharp=sharp)


# ---------------------------------------------------------------- lamps
def cells(skin, view, line, n, height, back, depth, lit, name, wall='Reflector', gap=0.10, inset=0.70):
    """A row of n lamp cells along the view polyline `line`: each a red cup (bright walls take the sky and turn the
    lamp pale by day) that narrows to `inset` of its mouth, on its floor a clear dome over the bulb, in the lamp's own material `lit`."""
    pts = [Vector(p) for p in resample(line, count=n)]
    mats = [lit, wall]
    verts, faces, slots, look = [], [], [], []

    def add(ps, slot, towards):
        faces.append(tuple(range(len(verts), len(verts) + len(ps))))
        verts.extend(ps)
        slots.append(slot)
        look.append(towards)
    for a, b in zip(pts, pts[1:]):
        c, t = (a + b) / 2, b - a
        u = t.normalized()
        hw, hh = t.length / 2 - gap * height / 2, height / 2
        up = Vector((-u.y, u.x))
        mouth = [skin.drop(view, *(c + u * hw * s + up * hh * q))[0] - view.w * back for s, q in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        mid = sum(mouth, Vector()) / 4
        floor = [mid + (p - mid) * inset - view.w * depth for p in mouth]
        low = mid - view.w * depth
        for k in range(4):
            k1 = (k + 1) % 4
            add([mouth[k], mouth[k1], floor[k1], floor[k]], 1, low - (mouth[k] + mouth[k1]) / 2)
        add(floor, 0, view.w)
        # ---- the dome: two rings and its top, as wide as the floor allows
        ex, ey = (floor[1] - floor[0]) / 2, (floor[3] - floor[0]) / 2
        ring = lambda r, d: [low + ex * r * math.cos(2 * math.pi * j / 10) + ey * r * math.sin(2 * math.pi * j / 10)  # noqa: E731
                             + view.w * d for j in range(10)]
        r0, r1, top = ring(0.86, 0.0004), ring(0.58, depth * 0.38), low + view.w * depth * 0.55
        for j in range(10):
            j1 = (j + 1) % 10
            add([r0[j], r0[j1], r1[j1], r1[j]], 0, (r0[j] + r0[j1]) / 2 - low + view.w * 0.002)
            add([r1[j], r1[j1], top], 0, view.w)
    ob = kit.mesh(name, verts, faces, M[mats[0]])
    ob.data.materials.append(M[mats[1]])
    for p, s, to in zip(ob.data.polygons, slots, look):
        p.material_index = s
        if p.normal.dot(to) < 0:
            p.flip()
    ob.data.update()
    # (the corners merge without turning a face: every one already looks the right way)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.to_mesh(ob.data)
    bm.free()
    return kit.sharp_by_angle(ob, 42)


def light_guide(skin, view, pts, back, height, material, name):
    """A lit rod along a view polyline, its corners rounded, on a red bead that shows on both sides of it."""
    line = trace(pts, 0.010, 0.022)
    return [strip(skin, view, line, back, height, 0.014, name, material, crown=0.45),
            strip(skin, view, line, back + 0.010, height + 0.007, 0.005, name + '_bead', 'Reflector', crown=0.1, n=2)]


def tail_unit(skin, view, loop, rows, height=0.012, dividers=()):
    """What stands in a tail lamp's tub: the light guide round its edge (loop: a view polyline) with a red bead
    along it, rows of cells [(line, n, height, material)], and fins between the lamps [(point, point)]."""
    out = light_guide(skin, view, loop, 0.007, height, 'Brakelight', 'tl_bar')
    for i, (row, n, h, material) in enumerate(rows):
        out.append(cells(skin, view, row, n, h, 0.013, 0.020, material, f'tl_cells{i}'))
    for i, (a, b) in enumerate(dividers):
        out.append(strip(skin, view, resample([a, b], 0.03), 0.010, 0.004, 0.030, f'tl_divider{i}', 'Gloss Black', n=2))
    return out


def stop_lamp(skin, view, pts, name='stop', height=0.020, stand=0.007, n=14):
    """A high stop lamp on the skin along pts: a gloss housing, the lit strip in its face with a dark rib between
    every two of its n parts."""
    line = resample(pts, 0.03)
    out = [strip(skin, view, line, -stand, height, stand + 0.004, name + '_housing', 'Gloss Black', crown=0.5)]
    a, b = Vector(line[0]), Vector(line[-1])
    face = resample([tuple(a.lerp(b, 0.03)), *line[1:-1], tuple(b.lerp(a, 0.03))], count=n)
    gap = 0.06
    for p, q in zip(face, face[1:]):
        p, q = Vector(p), Vector(q)
        out.append(strip(skin, view, [tuple(p.lerp(q, gap)), tuple(q.lerp(p, gap))], -stand - 0.0012, height * 0.52, 0.004,
                         name + '_lamp', 'Brakelight High', crown=0.4, n=3))
    return out


def reflector(skin, view, pts, back, height, name='reflector'):
    """A reflector standing on the skin (back < 0: off it) in a black frame."""
    line = resample(pts, 0.025)
    (a, b), (c, d) = (Vector(p) for p in line[:2]), (Vector(p) for p in line[-2:])
    wide = [tuple(a + (a - b).normalized() * 0.005), *line, tuple(d + (d - c).normalized() * 0.005)]
    return [strip(skin, view, wide, back + 0.003, height + 0.010, 0.012, name + '_frame', 'Gloss Black', crown=0.15),
            strip(skin, view, line, back, height, 0.010, name, 'Reflector', crown=0.25)]


# ---------------------------------------------------------------- the rest of a tail
def sensors(skin, view, z):
    """Four parking sensors across the tail at height z, a dished disc in a seam each. Atlanta's paint draws a seam round
    four places of its own (samples/atlanta-drive/reflections.js; the height per car in tags.js): these stand in them."""
    out = []
    for x in (-0.661, -0.319, 0.319, 0.661):
        p, n = skin.drop(view, x, z)
        at = p - n * 0.001
        out.append(base.lathe('sensor_seat', [(0.0145, 0.0), (0.0145, 0.0018), (0.0118, 0.0018)], 20, at, n, 'Trim Black'))
        out.append(base.lathe('sensor', [(0.0116, 0.0), (0.0116, 0.0024), (0.0085, 0.0031), (0.0005, 0.0026)], 20, at, n, 'Trim Black'))
    return out


def plate_lamps(points, out=-1.0, w=0.046):
    """The lamps over a plate: a black housing at each point with a clear strip along its underside."""
    parts = []
    for p in points:
        p = Vector(p)
        parts.append(base.rounded_box('plate_lamp', (w, 0.024, 0.012), p, 'Gloss Black', 0.003))
        parts.append(base.rounded_box('plate_lens', (w * 0.70, 0.013, 0.004), p + Vector((0, out * 0.003, -0.0065)), 'Headlight', 0.0012))
    return parts


def tail_pipe(name, p, r, axis=(0, -1, 0), length=0.12, material='Chrome', segments=44, flat=1.0):
    """An exhaust tip at p: a rolled lip, a second wall inside it, the pipe's dark bore. flat < 1: an oval."""
    axis = Vector(axis).normalized()
    tip = base.lathe(name, [(r + 0.001, -length), (r + 0.002, -0.040), (r + 0.002, -0.010), (r + 0.0008, -0.003), (r - 0.0015, 0.0),
                            (r - 0.004, -0.0006), (r - 0.0060, -0.004), (r - 0.0068, -0.012), (r - 0.0072, -0.046)], segments, p, axis, material)
    ring = base.lathe(name + '_wall', [(r - 0.0072, -0.046), (r - 0.013, -0.040), (r - 0.0145, -0.042), (r - 0.0150, -0.060)], segments, p, axis,
                      'Alloy' if material == 'Chrome' else material)
    bore = base.lathe(name + '_bore', [(r - 0.0150, -0.060), (r - 0.0165, -length * 0.9), (0.0005, -length * 0.9)], segments, p, axis, 'Bore')
    for o in (ring, bore):
        base._face(o, axis)
    out = [tip, ring, bore]
    if flat != 1.0:
        for o in out:
            for v in o.data.vertices:
                v.co.z = p[2] + (v.co.z - p[2]) * flat
    return out


# ---------------------------------------------------------------- roof, glass and doors
FIN = [(0.092, 0.0015, 0.006), (0.070, 0.009, 0.017), (0.030, 0.030, 0.029), (-0.030, 0.052, 0.034), (-0.066, 0.050, 0.026),
       (-0.084, 0.034, 0.018), (-0.094, 0.0015, 0.009)]       # ahead of its middle, height, half width


def aerial(skin, view, y, name, material, rows=26, n=16):
    """The aerial fin on the centre line about y: a smooth shell on a thin rubber foot."""
    dy = [f[0] for f in FIN]
    hgt, wid = Curve([(f[0], f[1]) for f in FIN]), Curve([(f[0], f[2]) for f in FIN])
    out = []
    for grow, tall, mat, part in ((1.0, 1.0, material, 'fin'), (1.14, 0.0, 'Rubber', 'foot')):
        frames, rings = [], []
        for k in range(rows + 1):
            u = 0.5 - 0.5 * math.cos(math.pi * k / rows)
            d = lerp(dy[0], dy[-1], u)
            p = skin.drop(view, 0.0, y + d * (1 + (grow - 1) * 0.35))[0]
            w, h = wid(d) * grow, hgt(d) * tall + (0.0028 if not tall else 0.0)
            ring = []
            for j in range(n + 1):
                q = 2 * j / n - 1
                ring.append((w * math.copysign(abs(q) ** (1.7 if tall else 1.0), q), h * (1 - abs(q) ** (1.6 if tall else 8)) - (0.0 if abs(q) < 1 else 0.004)))
            frames.append((p, X, Z))
            rings.append(ring)
        out.append(vsweep(f'{name}_{part}', frames, rings, [mat], sharp=60))
    return out


def wiper(name, blade, pivot, nrm, up):
    """A wiper: the blade's rubber, its spoiler and the clip on it, an arm with a knuckle that rises between them,
    the cap over its spindle. blade: frames (point 12 mm over the glass, side, normal); pivot, nrm: the spindle's
    foot; up: the arm's side direction."""
    lip = [(-0.0016, -0.0125), (0.0016, -0.0125), (0.0032, -0.0050), (-0.0032, -0.0050)]
    spoil = [(-0.0075, -0.0050), (0.0075, -0.0050), (0.0060, -0.0010), (0.0018, 0.0058), (-0.0008, 0.0062), (-0.0058, 0.0006)]
    m = len(blade)
    ease = lambda i: 0.55 + 0.45 * min(1.0, 3.0 * min(i, m - 1 - i) / (m - 1))  # noqa: E731
    out = [vsweep(name + '_rubber', blade, [lip] * m, ['Rubber']),
           vsweep(name + '_blade', blade, [[(a * ease(i), b if b < 0 else b * ease(i)) for a, b in spoil] for i in range(m)], ['Trim Black'])]
    mid, _, n1 = blade[m // 2]
    a, b = pivot + nrm * 0.013, mid + n1 * 0.011
    frames, rings = [], []
    for k in range(9):
        t = k / 8
        w, h = lerp(0.0100, 0.0052, t), lerp(0.0062, 0.0034, t)
        frames.append((a.lerp(b, t) + nrm.lerp(n1, t) * 0.010 * math.sin(math.pi * t) ** 0.7, up, nrm.lerp(n1, t).normalized()))
        rings.append([(w * math.cos(2 * math.pi * j / 10), h * math.sin(2 * math.pi * j / 10)) for j in range(10)])
    out.append(vsweep(name + '_arm', frames, rings, ['Trim Black'], sharp=60))
    out.append(base.lathe(name + '_cap', [(0.0165, 0.0), (0.0165, 0.014), (0.0145, 0.019), (0.0085, 0.0215), (0.0005, 0.022)], 20, pivot, nrm, 'Trim Black'))
    t = (blade[m // 2 + 1][0] - blade[m // 2 - 1][0]).normalized()
    out.append(vsweep(name + '_clip', [(mid + t * d + n1 * 0.004, up, n1) for d in (-0.026, -0.018, 0.018, 0.026)],
                      [[(-w, -0.004), (w, -0.004), (w, h), (-w, h)] for w, h in ((0.005, 0.003), (0.0088, 0.0072), (0.0088, 0.0072), (0.005, 0.003))],
                      ['Trim Black']))
    return out


def ellipse_glass(name, centre, a, b, y, n=48):
    """A door mirror's glass (an ellipse a by b facing back at height y along the car) in a black bezel."""
    ring = lambda k, d: [Vector(centre) + Vector((a * k * math.cos(2 * math.pi * j / n), y + d, b * k * math.sin(2 * math.pi * j / n) - 0.003))  # noqa: E731
                         for j in range(n)]
    glass = kit.mesh(name + '_glass', ring(1.0, -0.0015), [tuple(range(n))], M['Chrome'], smooth=False)
    base._face(glass, Vector((0, -1, 0)))
    rings = [ring(0.985, -0.0012), ring(0.995, -0.0050), ring(1.045, -0.0056), ring(1.085, -0.0020), ring(1.090, 0.006)]
    bezel = kit.mesh(name + '_bezel', [p for r in rings for p in r],
                     [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(4) for j in range(n)], M['Gloss Black'])
    kit.recalc(bezel)
    base._face(bezel, Vector((0, -1, 0)))
    return [glass, kit.sharp_by_angle(bezel, 40)]


def repeater(name, at, u0, u1, v0, v1, centre, lift=1.018, nu=10, nv=3):
    """The amber repeater in a mirror's face: a patch of its shell (at(u, v) -> point) grown `lift` about its centre."""
    c = Vector(centre)
    pts = [c + (at(lerp(u0, u1, i / nu), lerp(v0, v1, j / nv)) - c) * (lift if 0 < i < nu and 0 < j < nv else lift - 0.006)
           for i in range(nu + 1) for j in range(nv + 1)]
    m = nv + 1
    ob = kit.mesh(name + '_repeater', pts, [(i * m + j, i * m + j + 1, (i + 1) * m + j + 1, (i + 1) * m + j) for i in range(nu) for j in range(nv)],
                  M['Signallight'])
    kit.recalc(ob)
    if sum((p.center - c).dot(p.normal) for p in ob.data.polygons) < 0:
        ob.data.flip_normals()
    return ob


def grip(h, n=14):
    """A door handle's section, rounded (offsets across, out), in place of the hero level's six points."""
    return [(h * math.copysign(abs(math.cos(a)) ** 0.75, math.cos(a)), -0.0028 + 0.0078 * math.sin(a))
            for a in (2 * math.pi * k / n for k in range(n))]
