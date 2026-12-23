"""Pictures of the roadside kit (EEVEE, 1280x720), in Blender's frame (x right, y = the direction of travel, z up).

freeway_scene(pieces, out)   scene_driver.png, scene_above.png: a 3-lane one-way freeway (WORLD_STANDARD 1: 3.7 m
                             lanes, 1.2 / 3.0 m shoulders) assembled from the pieces, from 1.2 m high in the middle
                             lane and from above at three-quarter
closeups(pieces, out)        close_<view>.png: the pieces a driver passes nearest, from the driver's eye (CLOSE)
lod_sheets(levels, tris, out)   lods.png: every piece's three levels side by side with their triangle counts
stitch(paths, out, cols)     pictures side by side (before / after pairs)
`pieces` is name -> object (the level to show); instances share the pieces' meshes; module chaining uses the same
rule the placing code will: a module's origin is its start, it runs along the direction of travel (Blender +y
here, the game's -Z).
"""
import math
import os

import bpy
import numpy as np
from mathutils import Vector

CAR = (1.85, 4.8, 1.45)


def _mat(name, rgb, rough=0.8):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1)
    b.inputs['Roughness'].default_value = rough
    return m


def _box(name, lo, hi, mat):
    me = bpy.data.meshes.new(name)
    (x0, y0, z0), (x1, y1, z1) = lo, hi
    me.from_pydata([(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1),
                    (x1, y1, z1), (x0, y1, z1)], [],
                   [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def _poly(name, pts, z, mat):
    """A flat polygon (counter-clockwise from above) at height z."""
    me = bpy.data.meshes.new(name)
    me.from_pydata([(x, y, z) for x, y in pts], [], [tuple(range(len(pts)))])
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def _strip(name, a, b, w, z, mat):
    a, b = Vector((*a, 0)), Vector((*b, 0))
    d = (b - a).normalized()
    n = Vector((d.y, -d.x, 0)) * (w / 2)
    return _poly(name, [(p.x, p.y) for p in (a - n, a + n, b + n, b - n)], z, mat)


def _place(piece, x, y, yaw=0.0):
    ob = bpy.data.objects.new(piece.name + '.i', piece.data)
    ob.location = (x, y, 0)
    ob.rotation_euler = (0, 0, yaw)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def _label(text, loc, size, quat):
    cu = bpy.data.curves.new('lbl', 'FONT')
    cu.body, cu.size, cu.align_x = text, size, 'CENTER'
    ob = bpy.data.objects.new('lbl', cu)
    ob.location = loc
    ob.rotation_euler = quat.to_euler()
    ob.data.materials.append(_mat('Label', (0.02, 0.02, 0.02), 0.9))
    ob.visible_shadow = False
    bpy.context.scene.collection.objects.link(ob)
    return ob


def _clear():
    """Removes the last picture: the pieces themselves are hidden from the render, everything a picture adds is not."""
    for ob in list(bpy.context.scene.objects):
        if not ob.hide_render:
            bpy.data.objects.remove(ob)


def _setup(sun=(40, -35), sky=(0.55, 0.64, 0.78)):
    """EEVEE, a plain sky and a sun at (elevation, bearing) degrees."""
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = 1280, 720, 100
    sc.render.image_settings.file_format = 'PNG'
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    try:
        sc.eevee.taa_render_samples = 32
    except AttributeError:
        pass
    w = bpy.data.worlds.get('roadside_sky') or bpy.data.worlds.new('roadside_sky')
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = (*sky, 1)
    bg.inputs['Strength'].default_value = 1.0
    sc.world = w
    d = bpy.data.lights.new('sun', 'SUN')
    d.energy, d.angle = 4.0, math.radians(2)
    ob = bpy.data.objects.new('sun', d)
    ob.rotation_euler = (math.radians(90 - sun[0]), math.radians(15), math.radians(sun[1]))
    sc.collection.objects.link(ob)


def _shoot(path, loc, target, lens, ortho=None):
    sc = bpy.context.scene
    cd = bpy.data.cameras.new('cam')
    cd.lens, cd.clip_end = lens, 1000
    if ortho:
        cd.type, cd.ortho_scale = 'ORTHO', ortho
    cam = bpy.data.objects.new('cam', cd)
    cam.location = loc
    cam.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    sc.collection.objects.link(cam)
    sc.camera = cam
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam)


def _ground():
    return (_mat('Asphalt', (0.055, 0.055, 0.058), 0.9), _mat('Grass', (0.16, 0.22, 0.09), 0.95),
            _mat('LineWhite', (0.80, 0.80, 0.78), 0.6), _mat('LineYellow', (0.80, 0.55, 0.05), 0.6))


def _chain(run, poly):
    """Modules end to end along a polyline (list of (x, y)), each turned to the local direction: the pieces of
    `run` in order, the last one repeated to the end."""
    pts = [Vector((*p, 0)) for p in poly]
    seg = [(a, b) for a, b in zip(pts, pts[1:])]
    total = sum((b - a).length for a, b in seg)

    def at(s):
        for a, b in seg:
            L = (b - a).length
            if s <= L:
                return a + (b - a) * (s / L)
            s -= L
        return pts[-1]
    s, items = 0.0, list(run)
    while True:
        p = items.pop(0) if len(items) > 1 else items[0]
        L = p['L']
        if s + L > total + 1e-6:
            break
        a, b = at(s), at(s + L)
        d = b - a
        _place(p, a.x, a.y, -math.atan2(d.x, d.y))
        s += L


# ---------------------------------------------------------------- the assembled freeway
LANE, SH_L, SH_R = 3.7, 1.2, 3.0
PAVED = SH_L + 3 * LANE + SH_R           # 15.3
THETA = math.radians(10)                 # the exit ramp's angle
RAMP_Y = 26.0                            # where the ramp's lane leaves the right edge line
D = Vector((math.sin(THETA), math.cos(THETA), 0))
N = Vector((math.cos(THETA), -math.sin(THETA), 0))


def _ramp_line(t, off):
    """A point t metres along the ramp, `off` to the right of its lane's left edge line."""
    return Vector((SH_L + 3 * LANE, RAMP_Y, 0)) + D * t + N * off


def _ramp_right(t):
    return 3.0 + 4.0 * min(1.0, t / 25)          # the ramp's right paved edge, from its lane's left line


def freeway_scene(P, out):
    _clear()
    _setup(sun=(40, -35))
    asphalt, grass, white, yellow = _ground()
    car = _mat('RefCar', (0.55, 0.12, 0.08))
    y0, y1 = -30.0, 130.0
    _box('ground', (-300, -300, -0.03), (300, 300, -0.01), grass)
    _poly('road', [(0, y0), (PAVED, y0), (PAVED, y1), (0, y1)], 0.0, asphalt)
    _poly('road_opp', [(-0.61 - PAVED, y0), (-0.61, y0), (-0.61, y1), (-0.61 - PAVED, y1)], 0.0, asphalt)
    T = 95
    left = [_ramp_line(t, -SH_L) for t in range(0, T + 1, 5)]
    right = [_ramp_line(t, _ramp_right(t)) for t in range(0, T + 1, 5)]
    _poly('road_ramp', [(p.x, p.y) for p in left] + [(p.x, p.y) for p in reversed(right)], -0.002, asphalt)
    # markings: 0.15 m lines; lane lines 3 m dashes, 9 m gaps; yellow on the left edge, white on the right
    for sgn, base in ((1, 0.0), (-1, -0.61)):
        X = lambda x: base + sgn * x
        _strip('road_line', (X(SH_L), y0), (X(SH_L), y1), 0.15, 0.004, yellow)
        _strip('road_line', (X(SH_L + 3 * LANE), y0), (X(SH_L + 3 * LANE), y1), 0.15, 0.004, white)
        for k in (1, 2):
            y = y0
            while y < y1:
                _strip('road_line', (X(SH_L + k * LANE), y), (X(SH_L + k * LANE), y + 3), 0.15, 0.004, white)
                y += 12
    a, b = _ramp_line(0, 0), _ramp_line(T, 0)
    _strip('road_line', (a.x, a.y), (b.x, b.y), 0.15, 0.004, white)
    # median barrier on the left, the whole length
    _chain([P['median-barrier']], [(-0.305, y0), (-0.305, y1)])
    # guardrail on the right: terminal first, then along the ramp's outer edge
    gx = PAVED + 0.6 - P['guardrail']['face_x']
    rail = [(gx, -8.0), (gx, RAMP_Y)] + [tuple(_ramp_line(t, _ramp_right(t) + 0.6 - P['guardrail']['face_x'])[:2])
                                         for t in range(1, T + 1, 4)]
    _chain([P['guardrail-terminal'], P['guardrail']], rail)
    # gantry: two towers 18 m apart (six truss modules), two panels
    gy, xl = 14.0, -1.0
    _place(P['gantry-tower'], xl, gy)
    _place(P['gantry-tower'], xl + 18.0, gy)
    for k in range(6):
        _place(P['gantry-truss'], xl + 3.0 * k, gy, -math.pi / 2)
    _place(P['gantry-panel-large'], SH_L + 1.5 * LANE, gy)
    _place(P['gantry-panel-small'], 11.0, gy)
    # lights: single arm on the right, twin arm in the median
    _place(P['light-single'], 17.6, 2.0)
    _place(P['light-twin'], -0.305, 32.0)
    _place(P['light-twin'], -0.305, 82.0)
    # ground signs
    _place(P['sign-rect'], 19.8, 36.0)
    p = _ramp_line(55, 7.0 + 2.2)
    _place(P['sign-diamond'], p.x, p.y, -THETA)
    # the gore: barrels in a 1-2-3 array at the nose, the exit sign behind
    for row, (t, n) in enumerate(((33.0, 1), (34.2, 2), (35.4, 3))):
        mid = (_ramp_line(t, -SH_L) + Vector((PAVED, _ramp_line(t, -SH_L).y, 0))) / 2
        for k in range(n):
            _place(P['impact-barrel'], mid.x + (k - (n - 1) / 2) * 1.0, mid.y)
    g = (_ramp_line(42, -SH_L) + Vector((PAVED, _ramp_line(42, -SH_L).y, 0))) / 2
    _place(P['sign-gore'], g.x, g.y)
    # delineators on the gore edges and along the mainline beyond it
    for t in range(45, 95, 10):
        q = _ramp_line(t, -SH_L - 0.5)
        _place(P['delineator'], q.x, q.y)
    for y in range(66, 126, 12):
        _place(P['delineator'], PAVED + 0.5, y)
    # noise wall far right
    _chain([P['noise-wall']], [(38.0, y0), (38.0, y1)])
    # two car boxes for scale
    for x, y in ((SH_L + 2.5 * LANE, 34.0), (SH_L + 0.5 * LANE, 52.0)):
        _box('ref_car', (x - CAR[0] / 2, y, 0), (x + CAR[0] / 2, y + CAR[1], CAR[2]), car)
    mid = SH_L + 1.5 * LANE
    _shoot(os.path.join(out, 'scene_driver.png'), (mid, -6.0, 1.2), (mid, 60.0, 1.2), 24)
    _shoot(os.path.join(out, 'scene_above.png'), (44.0, -24.0, 28.0), (8.0, 34.0, 0.0), 30)


# ---------------------------------------------------------------- close-ups from the driver's eye
HALF = math.pi / 2
ALL = (-60.0, 60.0, None)
# view: what stands where [(piece, x, y, yaw) or (run of pieces, x, y, the run's end)], camera, target, lens, sun,
# and the paved ground (from x, to x, where its edge line runs)
_GANTRY = [('gantry-tower', -4.5, 0.0, 0.0), ('gantry-tower', 4.5, 0.0, 0.0), ('gantry-panel-small', 0.0, 0.0, 0.0)]
_GANTRY += [('gantry-truss', -4.5 + 3.0 * k, 0.0, -HALF) for k in range(3)]       # a 9 m span
CLOSE = {
    'guardrail': ([(('guardrail-terminal', 'guardrail'), 0.0, 0.0, 16.0)], (-3.9, -3.2, 1.2), (-0.3, 3.2, 0.55), 30,
                  (40, -35), (-60.0, -1.06, -1.66)),
    'terminal': ([(('guardrail-terminal', 'guardrail'), 0.0, 0.0, 16.0)], (-2.7, -2.3, 1.2), (-0.35, 0.9, 0.55), 45,
                 (40, -35), (-60.0, -1.06, -1.66)),
    'rail': ([(('guardrail',), 0.0, -4.0, 12.0)], (-3.0, -0.6, 1.2), (-0.4, 2.6, 0.62), 50, (40, -35),
             (-60.0, -1.06, -1.66)),
    'barrier': ([('median-barrier-taper', 0.0, 3.0, math.pi), (('median-barrier',), 0.0, 3.0, 21.0)],
                (2.9, -3.4, 1.2), (0.0, 3.6, 0.45), 30, (40, 35), (0.305, 60.0, 1.505)),
    'barrier-end': ([(('median-barrier',), 0.0, 0.0, 12.0)], (1.0, -2.6, 0.9), (0.0, 0.6, 0.38), 35, (40, 35),
                    (0.305, 60.0, 1.505)),
    'gantry-foot': ([('gantry-tower', 0.0, 0.0, 0.0)], (-4.6, -4.4, 1.2), (0.0, 0.0, 0.95), 35, (40, -35),
                    (-60.0, -1.2, -1.8)),
    'sign-base': ([('sign-wide', 0.0, 0.0, 0.0), ('sign-rect', 2.4, -0.4, 0.0)], (-1.9, -4.0, 1.2), (0.9, 0.0, 0.55),
                  35, (40, -35), (-60.0, -1.8, -2.4)),
    'light-base': ([('light-single', 0.0, 0.0, 0.0)], (-2.6, -3.2, 1.2), (0.0, 0.0, 0.6), 35, (40, -35),
                   (-60.0, -1.2, -1.8)),
    'barrel': ([('impact-barrel', 0.0, 0.0, 0.0), ('impact-barrel', -0.55, 1.1, 0.7), ('impact-barrel', 0.55, 1.1, 2.0),
                ('delineator', 1.5, -0.6, 0.0)], (-2.9, -3.4, 1.2), (0.1, 0.3, 0.45), 35, (40, -35), ALL),
    'noise-wall': ([(('noise-wall',), 10.0, -6.1, 30.0)], (0.0, -3.0, 1.2), (10.0, 7.0, 2.3), 24, (40, -50),
                   (-60.0, 6.0, 5.4)),
    'cabinet': ([('signal-cabinet', 0.0, 0.0, 0.0)], (-2.4, -3.3, 1.2), (0.0, 0.0, 0.8), 35, (40, -35), ALL),
    'flat': ([('manhole-cover', 0.0, 0.0, 0.0), ('storm-drain-grate', 1.25, 0.1, 0.0)], (0.2, -3.0, 1.2),
             (0.6, 0.1, 0.0), 50, (12, -70), ALL),
    'gantry-up': (_GANTRY, (1.2, -9.0, 1.2), (0.3, 0.0, 6.3), 24, (40, -35), (-3.6, 3.6, None)),
    'backs': (_GANTRY + [('sign-wide', 8.2, 1.0, 0.0), ('sign-rect', 5.6, 3.0, 0.0)], (3.0, 9.0, 1.2), (3.4, 0.0, 4.0),
              20, (40, 145), (-3.6, 3.6, None)),                                  # from behind
    'camera': ([('camera-pole', 0.0, 0.0, 0.0)], (-9.0, -14.0, 1.2), (0.0, 0.0, 7.4), 22, (40, -35), (-60.0, -2.2, -4.0)),
    'camera-foot': ([('camera-pole', 0.0, 0.0, 0.0)], (-1.9, -3.2, 1.5), (0.1, 0.0, 1.3), 32, (40, -35), (-60.0, -1.2, -1.8)),
    'camera-top': ([('camera-pole', 0.0, 0.0, 0.0)], (-3.4, -5.0, 11.5), (-0.4, 0.0, 14.8), 60, (40, -35), (-60.0, -1.2, -1.8)),
    'meter': ([('ramp-meter', 0.0, 0.0, 0.0)], (-2.6, -4.6, 1.3), (0.0, 0.0, 2.2), 30, (40, -35), (-60.0, -0.6, -1.0)),
    'cushion': ([('crash-cushion', 0.0, 3.2, math.pi), (('median-barrier',), 0.0, 3.2, 21.0)], (-3.2, -6.6, 1.3), (0.0, -0.6, 0.4), 32, (40, -35), ALL),
    'billboard': ([('billboard', 0.0, 0.0, 0.0), ('billboard-face', 0.0, 0.0, math.pi)], (-14.0, -30.0, 1.4), (0.0, 0.0, 7.6), 26, (40, -35), (-60.0, -11.0, -13.7)),
    'billboard-up': ([('billboard', 0.0, 0.0, 0.0), ('billboard-face', 0.0, 0.0, math.pi)], (-9.0, -9.0, 3.0), (-1.0, 0.0, 10.4), 28, (40, -35), (-60.0, -11.0, -13.7)),
    'tyre': ([('tyre-tread', -0.5, 0.0, 0.7), ('tyre-curl', 0.8, 0.3, 2.2)], (0.0, -2.6, 1.2), (0.1, 0.0, 0.0), 40, (40, -35), ALL),
}


def closeups(P, out, views=None):
    """One picture per view in CLOSE (or only the named ones)."""
    for name, (items, cam, target, lens, sun, (x0, x1, line)) in CLOSE.items():
        if views and name not in views:
            continue
        _clear()
        _setup(sun)
        asphalt, grass, white, _ = _ground()
        _box('ground', (-200, -200, -0.03), (200, 200, -0.004), grass)
        _poly('road', [(x0, -60), (x1, -60), (x1, 90), (x0, 90)], 0.0, asphalt)
        if line is not None:
            _strip('road_line', (line, -60), (line, 90), 0.15, 0.004, white)
        for what, x, y, a in items:
            if isinstance(what, tuple):
                _chain([P[n] for n in what], [(x, y), (x, a)])
            else:
                _place(P[what], x, y, a)
        _shoot(os.path.join(out, f'close_{name}.png'), cam, target, lens)


# ---------------------------------------------------------------- the three levels side by side
TURN = ('median-barrier', 'median-barrier-taper', 'guardrail', 'guardrail-terminal', 'gantry-tower', 'gantry-truss',
        'noise-wall')                        # shown from the side a driver sees: turned a quarter
CELL = (640, 300)
VIEW = Vector((0.42, 1.0, -0.42)).normalized()   # the cells' camera looks this way


def _corners(ob, x, y, yaw):
    c, s = math.cos(yaw), math.sin(yaw)
    return [Vector((x + v.co.x * c - v.co.y * s, y + v.co.x * s + v.co.y * c, v.co.z)) for v in ob.data.vertices]


def lod_sheets(levels, tris, out):
    """lods.png: one cell per piece, its levels left to right (hero, mid, far) under a camera fitted to them, with
    the triangle counts. levels: name -> {'hero' | 'mid' | 'far': object}; tris: name -> {level: triangles}."""
    sc = bpy.context.scene
    quat = VIEW.to_track_quat('-Z', 'Y')
    right, up = quat @ Vector((1, 0, 0)), quat @ Vector((0, 1, 0))
    cells = []
    for name, lv in levels.items():
        _clear()
        _setup()
        sc.render.resolution_x, sc.render.resolution_y = CELL
        _box('ground', (-300, -300, -0.02), (300, 300, 0), _mat('Ground', (0.30, 0.30, 0.29)))
        yaw, x, pts = (HALF if name in TURN else 0.0), 0.0, []
        for ob in lv.values():                       # hero, mid, far, in a row across the picture
            here = _corners(ob, 0.0, 0.0, yaw)
            x0, x1 = min(p.dot(right) for p in here), max(p.dot(right) for p in here)
            at = right * (x - x0)
            _place(ob, at.x, at.y, yaw)
            pts += [p + at for p in here]
            x += (x1 - x0) * 1.2 + 0.2
        a, b = [p.dot(right) for p in pts], [p.dot(up) for p in pts]
        w, h = max(a) - min(a), max(b) - min(b)
        scale = max(w, h * 1.22 * CELL[0] / CELL[1]) * 1.06          # the picture's width in metres
        mid = right * (min(a) + max(a)) / 2 + up * ((min(b) + max(b)) / 2 - scale * CELL[1] / CELL[0] * 0.06)
        t = tris[name]
        _label(f"{name}   {' / '.join(str(t.get(k, 'none')) for k in ('hero', 'mid', 'far'))}",
               mid - up * scale * CELL[1] / CELL[0] * 0.43 - VIEW * 40, scale * 0.034, quat)
        cells.append(os.path.join(out, f'lod_{name}.png'))
        _shoot(cells[-1], mid - VIEW * 60, mid, 50, ortho=scale)
    stitch(cells, os.path.join(out, 'lods.png'), 3)
    for path in cells:
        os.remove(path)


def stitch(paths, out, cols):
    """The pictures in a grid, left to right and top to bottom (a short last row is filled with white)."""
    tiles = []
    for p in paths:
        img = bpy.data.images.load(p)
        w, h = img.size
        a = np.empty(w * h * 4, np.float32)
        img.pixels.foreach_get(a)
        tiles.append(a.reshape(h, w, 4))
        bpy.data.images.remove(img)
    tiles += [np.ones_like(tiles[0])] * (-len(tiles) % cols)
    rows = [np.hstack(tiles[i:i + cols]) for i in range(0, len(tiles), cols)]
    a = np.vstack(rows[::-1])                        # Blender's rows run bottom-up
    img = bpy.data.images.new('stitch', a.shape[1], a.shape[0], alpha=False)
    img.pixels.foreach_set(a.ravel())
    img.filepath_raw, img.file_format = out, 'PNG'
    img.save()
    bpy.data.images.remove(img)
