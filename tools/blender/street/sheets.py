"""Pictures of the street kit (EEVEE, 1280x720), in Blender's frame (x right, y = the game's -Z, z up). A piece's
front (the game's -Z) is Blender +Y here.

family_sheets(levels, stats, families, out)   sheet_<family>.png: the family's pieces at near (top), mid and far
                                              (bottom), beside a 1.8 m figure, labelled with their triangles
block_scene(pieces, out)                      scene_driver.png, scene_above.png: 40 m of sidewalk beside a kerb and a
                                              building wall, dressed as a block, from a driver's eye in the road and
                                              from above
"""
import math
import os
import sys

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'roadside'))
from scenes import _box, _clear, _label, _mat, _setup, _shoot, stitch  # noqa: E402

VIEW = Vector((0.35, -1.0, -0.32)).normalized()       # the sheets' camera looks this way, at the pieces' fronts
SIZE = (1280, 720)
LODS = ('near', 'mid', 'far')                          # the rows of a family sheet
CURB = 0.15


def _inst(piece, loc, yaw=0.0, scale=(1, 1, 1)):
    ob = bpy.data.objects.new(piece.name + '.i', piece.data)
    ob.location, ob.rotation_euler, ob.scale = loc, (0, 0, yaw), scale
    bpy.context.scene.collection.objects.link(ob)
    return ob


def _figure(x, y, z=0.0):
    """A 1.8 m standing figure (legs, body, head), its feet at (x, y, z)."""
    m = _mat('Figure', (0.35, 0.12, 0.08), 0.7)
    _box('fig', (x - 0.2, y - 0.1, z), (x + 0.2, y + 0.1, z + 0.85), m)
    _box('fig', (x - 0.23, y - 0.12, z + 0.85), (x + 0.23, y + 0.12, z + 1.5), m)
    _box('fig', (x - 0.1, y - 0.1, z + 1.55), (x + 0.1, y + 0.1, z + 1.8), m)


SHOW = {'mastArm': (6, 1, 1), 'signPost': (1, 1, 2.8), 'signPostSquare': (1, 1, 2.8), 'signPlate': (0.61, 1, 0.76),
        'signPlateOctagon': (0.76, 1, 0.76)}           # unit pieces drawn at a typical size


def _row(obs, names, quat, gap=0.5):
    """Places the objects left to right on screen from x = 1.2, each lifted onto the ground (mounted and centred
    pieces); returns their screen boxes [(a0, a1, b0, b1)]."""
    right, up = quat @ Vector((1, 0, 0)), quat @ Vector((0, 1, 0))
    x, boxes = 1.2, []
    for ob, n in zip(obs, names):
        sc = Vector(SHOW.get(n, (1, 1, 1)))
        here = [Vector((v.co.x * sc.x, v.co.y * sc.y, v.co.z * sc.z)) for v in ob.data.vertices]
        a0, a1 = min(p.dot(right) for p in here), max(p.dot(right) for p in here)
        at = right * (x - a0)
        at.z = max(0.0, -min(p.z for p in here))
        _inst(ob, tuple(at), 0.0, tuple(sc))
        moved = [p + at for p in here]
        boxes.append((min(p.dot(right) for p in moved), max(p.dot(right) for p in moved),
                      min(p.dot(up) for p in moved), max(p.dot(up) for p in moved)))
        x += (a1 - a0) + gap
    return boxes


def family_sheets(levels, stats, families, out):
    quat = VIEW.to_track_quat('-Z', 'Y')
    right, up = quat @ Vector((1, 0, 0)), quat @ Vector((0, 1, 0))
    sc = bpy.context.scene
    for fam in families:
        names = [n for n, lv in levels.items() if lv['extras']['family'] == fam]
        if not names:
            continue
        cells = []
        for lod in LODS:
            _clear()
            _setup(sun=(45, 150), sky=(0.62, 0.68, 0.76))
            _box('ground', (-400, -400, -0.02), (400, 400, 0), _mat('Ground', (0.32, 0.32, 0.31)))
            _figure(0.0, 0.0)
            boxes = _row([levels[n][lod] or levels[n]['mid'] for n in names], names, quat)
            for n in names:                                # a piece with no far level keeps its place, unseen
                if not levels[n][lod]:
                    bpy.data.objects[levels[n]['mid'].name + '.i'].hide_render = True
            a0, a1 = min(min(b[0] for b in boxes), 0.0) - 0.8, max(b[1] for b in boxes) + 0.2
            b0, b1 = min(b[2] for b in boxes + [(0, 0, 0, 0)]), max(max(b[3] for b in boxes), 1.9)
            scale = (a1 - a0) * 1.03
            ts = scale * 0.0115
            bottom, top = b0 - ts * 6.2, b1 + ts * 3.2
            height = max(top - bottom, scale * 0.25)
            if height > scale * SIZE[1] / SIZE[0]:            # tall: fit the height, widen the picture
                scale = height * SIZE[0] / SIZE[1]
            sc.render.resolution_x = SIZE[0]
            sc.render.resolution_y = min(SIZE[1], int(SIZE[0] * height / scale))
            centre = right * (a0 + a1) / 2 + up * (bottom + top) / 2
            for i, (n, b) in enumerate(zip(names, boxes)):
                t = stats[n][lod]['triangles'] if lod in stats[n] else None
                txt = f'{n} {t}' if t is not None else f'{n} (no far)'
                _label(txt, right * (b[0] + b[1]) / 2 + up * (b0 - ts * (1.8 + 1.5 * (i % 3))) - VIEW * 60, ts, quat)
            _label(f'{fam}: {lod} level   (figure 1.8 m)', right * (a0 + scale * 0.2) + up * (b1 + ts * 1.6) - VIEW * 60,
                   ts * 1.3, quat)
            cells.append(os.path.join(out, f'_cell_{lod}.png'))
            _shoot(cells[-1], centre - VIEW * 100, centre, 50, ortho=scale)
        stitch(cells, os.path.join(out, f'sheet_{fam}.png'), 1)
        for p in cells:
            os.remove(p)


def close_pairs(levels, shots, out):
    """close_<piece>[_<n>][_back].png: a piece at near (left) beside its mid and far levels, the same light and camera.
    shots: 'piece' or 'piece@y0-y1' (frame only that height band, metres; a lamp's head or base); a trailing '!'
    looks from the other side."""
    for k, shot in enumerate(shots):
        view = Vector((-VIEW.x, -VIEW.y, VIEW.z)) if shot.endswith('!') else VIEW
        quat = view.to_track_quat('-Z', 'Y')
        right, up = quat @ Vector((1, 0, 0)), quat @ Vector((0, 1, 0))
        name, _, band = shot.rstrip('!').partition('@')
        _clear()
        _setup(sun=(45, 150), sky=(0.62, 0.68, 0.76))
        _box('ground', (-400, -400, -0.02), (400, 400, 0), _mat('Ground', (0.32, 0.32, 0.31)))
        lods = [lod for lod in ('near', 'mid', 'far') if levels[name][lod]]
        _row([levels[name][lod] for lod in lods], [name] * len(lods), quat, gap=0.25)
        bpy.context.view_layer.update()
        y0, y1 = (float(v) for v in band.split('-')) if band else (None, None)
        pts = []
        for lod in lods:
            ob = levels[name][lod]
            M = bpy.data.objects[ob.name + '.i'].matrix_world
            pts += [M @ v.co for v in ob.data.vertices if y0 is None or y0 <= v.co.z <= y1]
        a0, a1 = min(p.dot(right) for p in pts), max(p.dot(right) for p in pts)
        b0, b1 = min(p.dot(up) for p in pts), max(p.dot(up) for p in pts)
        scale = max(a1 - a0, (b1 - b0) * SIZE[0] / SIZE[1]) * 1.08
        sc = bpy.context.scene
        sc.render.resolution_x, sc.render.resolution_y = SIZE
        centre = right * (a0 + a1) / 2 + up * (b0 + b1) / 2
        tail = ('_' + str(k) if band else '') + ('_back' if shot.endswith('!') else '')
        _shoot(os.path.join(out, f'close_{name}{tail}.png'), centre - view * 100, centre, 50, ortho=scale)


def _tree(x, y, z):
    bark, leaf = _mat('Bark', (0.12, 0.08, 0.05), 0.9), _mat('Leaf', (0.09, 0.2, 0.05), 0.9)
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.14, depth=4.5, location=(x, y, z + 2.25))
    bpy.context.object.data.materials.append(bark)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=2.3, location=(x, y, z + 5.6))
    bpy.context.object.scale = (1.0, 1.0, 0.8)
    bpy.context.object.data.materials.append(leaf)


def block_scene(P, out):
    """40 m of a downtown block face, kerb along Blender y (x = 0), the road at x < 0, the wall at x = 4.5."""
    _clear()
    _setup(sun=(38, 120))
    asphalt, line = _mat('Asphalt', (0.05, 0.05, 0.053), 0.9), _mat('LineWhite', (0.8, 0.8, 0.78), 0.6)
    walk, kerb = _mat('Sidewalk', (0.42, 0.41, 0.38), 0.9), _mat('Kerb', (0.5, 0.49, 0.46), 0.85)
    wall, glass = _mat('Wall', (0.36, 0.3, 0.25), 0.85), _mat('Window', (0.04, 0.05, 0.06), 0.1)
    car = _mat('Car', (0.2, 0.25, 0.32), 0.4)
    _box('road', (-14, -30, -0.02), (0, 70, 0.0), asphalt)
    _box('road-x', (0, 40, -0.02), (30, 52, 0.0), asphalt)
    for y in range(-28, 70, 9):
        _box('lane', (-3.55, y, 0.0), (-3.45, y + 3, 0.003), line)
    _box('walk', (0.15, -30, 0.0), (4.5, 40, CURB), walk)
    _box('kerb', (0.0, -30, 0.0), (0.15, 40, CURB), kerb)
    _box('walk-x', (4.5, 34, 0.0), (30, 40, CURB), walk)
    _box('building', (4.5, -30, 0.0), (24, 34, 16), wall)
    for y0 in range(-28, 34, 6):                                        # shop windows and upper floors
        _box('shop', (4.46, y0 + 0.6, 0.5), (4.5, y0 + 5.0, 3.4), glass)
        for z0 in (5.0, 8.4, 11.8):
            _box('win', (4.46, y0 + 1.0, z0), (4.5, y0 + 4.6, z0 + 2.0), glass)
    for y in (-1.0, 14.0):                                              # parked cars (the 1.85 x 4.8 x 1.45 box)
        _box('car', (-2.2, y, 0.0), (-0.35, y + 4.8, 1.45), car)
    up, z = math.pi / 2, CURB
    place = [('meter', 0.5, 3.4, -up), ('meter', 0.5, 23.4, -up), ('cobra', 0.6, 7.0, math.pi),
             ('hydrant', 0.55, 10.5, up), ('signPost', 0.6, 13.0, 0.0, (1, 1, 2.8)),
             ('cabinetTelecom', 4.15, 12.0, up), ('standpipe', 4.5, 15.5, up), ('mailbox', 0.8, 16.5, up),
             ('trashCan', 0.65, 18.5, 0.0), ('bench', 1.2, 20.0, up), ('newsBox', 4.15, 22.0, up),
             ('bikeRackU', 0.9, 24.0, 0.0), ('bikeRackU', 0.9, 25.0, 0.0), ('treeGrate', 1.0, 28.0, 0.0),
             ('treeGuard', 1.0, 28.0, 0.0), ('shelter', 1.6, 31.5, up), ('busStopPole', 0.6, 35.0, 0.0),
             ('mastPole', 1.0, 38.4, math.pi), ('pedHead', 1.0, 38.4, -up), ('bollard', 0.45, 39.4, 0.0),
             ('planter', 4.05, 26.0, up), ('pot', 4.1, 8.0, 0.0), ('aframe', 3.6, 9.0, 0.0), ('cafeSet', 3.5, 17.6, up),
             ('cobra', 0.6, -18.0, math.pi), ('hydrant', 0.55, -10.0, up), ('signPost', 0.6, -4.0, 0.0, (1, 1, 2.8))]
    for item in place:
        name, x, y, yaw = item[:4]
        _inst(P[name], (x, y, z), yaw, item[4] if len(item) > 4 else (1, 1, 1))
    for y in (13.0, -4.0):                                              # speed-limit plates facing the traffic
        _inst(P['signPlate'], (0.6, y - 0.045, z + 2.4), 0.0, (0.61, 1, 0.76))
        _inst(P['signBracket'], (0.6, y, z + 2.4), 0.0)
    _inst(P['mastArm'], (0.85, 38.4, z + 6.3), math.pi, (9.0, 1, 1))
    for x in (-3.6, -7.2):
        _inst(P['sigHead'], (x, 38.4, z + 6.18), math.pi)
    _tree(1.0, 28.0, z)
    _shoot(os.path.join(out, 'scene_driver.png'), (-4.4, 3.0, 1.2), (1.8, 24.0, 2.2), 26)
    _shoot(os.path.join(out, 'scene_above.png'), (-15.0, 2.0, 17.0), (2.0, 22.0, 0.5), 30)
