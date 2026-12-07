"""The wall kit's contact sheet (EEVEE): contact.png in the output folder.

Top: a 36 m stretch of a 6 m wall assembled by the placing rules (wall_pieces.py's table): the face tile on a strip
with a tone per panel and lift, the foot barrier and the road spray over it, pilasters every 6 m with caps, coping,
chain-link fence on top, a drain with its weep, streaks from the top, the three patches, three vines, a wall light;
from a driver's eye (1.2 m up, 8 m off the face). Under it: each piece alone beside a 1.8 m person marker, with its
triangles near / far.
Blender frame here: game (x, y, z) -> Blender (x, -z, y); the wall runs along Blender +y, its face looks +x.
"""
import math
import os

import bpy
import numpy as np
from mathutils import Vector

import scenes as S
import wall_textures as WT

WIDE = (1920, 1080)
CELL = (480, 320)
COLS = 4
VIEW = Vector((-0.80, 0.42, -0.30)).normalized()      # the cells' camera looks this way (at the face, along it)


def put(piece, gx, gy, gz, du=0.0):
    """An instance of a piece; du moves its uvs along u (a pilaster's k-th lift, every other parapet)."""
    me = piece.data
    if du:
        me = me.copy()
        for corner in me.uv_layers[0].data:
            corner.uv.x += du
    ob = bpy.data.objects.new(piece.name + '.i', me)
    ob.location = (gx, -gz, gy)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def tone(panel, lift):
    """What code varies along a wall: a tone per 6 m panel and 3 m lift (each was its own pour)."""
    h = math.sin(panel * 127.1 + lift * 311.7) * 43758.5453
    return 0.84 + 0.26 * (h - math.floor(h))


def _person(x, y, z):
    """A 1.8 m marker standing at Blender (x, y, z): body and head."""
    m = S._mat('Person', (0.85, 0.35, 0.08), 0.6)
    S._box('person', (x - 0.22, y - 0.13, z), (x + 0.22, y + 0.13, z + 1.56), m)
    S._box('person', (x - 0.10, y - 0.11, z + 1.58), (x + 0.10, y + 0.11, z + 1.80), m)


def _tinted():
    """WallFace with a colour attribute multiplied in (the strip's tones)."""
    m = bpy.data.materials.get('WallFaceTint')
    if not m:
        m = bpy.data.materials['WallFace'].copy()
        m.name = 'WallFaceTint'
        nt = m.node_tree
        base = nt.nodes['Principled BSDF'].inputs['Base Color']
        mix, at = nt.nodes.new('ShaderNodeMix'), nt.nodes.new('ShaderNodeAttribute')
        mix.data_type, mix.blend_type, at.attribute_name = 'RGBA', 'MULTIPLY', 'tone'
        mix.inputs['Factor'].default_value = 1.0
        nt.links.new(base.links[0].from_socket, mix.inputs['A'])
        nt.links.new(at.outputs['Color'], mix.inputs['B'])
        nt.links.new(mix.outputs['Result'], base)
    return m


def _face_strip(y0, y1, h, v_at_foot, tones=True):
    """The wall face as code will draw it: a strip on the face line, u = metres along / 6, v = metres up / 3, cut
    at every panel and lift so each takes its own tone, darker toward the foot and under the coping."""
    L, lift = WT.TILE
    us = sorted({y0, y1, *(L * k for k in range(math.ceil(y0 / L), math.floor(y1 / L) + 1))})
    vs = sorted({0.0, h, max(h - 0.6, 0.0), min(v_at_foot + 1.2, h),
                 *(v_at_foot + lift * k for k in range(math.ceil((h - v_at_foot) / lift)))})
    edge = lambda z: 1.0 - 0.2 * max(0.0, 1 - z / (v_at_foot + 1.2)) - 0.18 * max(0.0, 1 - (h - z) / 0.6)
    verts, faces, cols = [], [], []
    for a, b in zip(us, us[1:]):
        for c, d in zip(vs, vs[1:]):
            faces.append(tuple(range(len(verts), len(verts) + 4)))
            verts += [(0, a, c), (0, b, c), (0, b, d), (0, a, d)]
            t = tone(math.floor(a / L + 0.5), math.floor((c + d) / 2 / lift - v_at_foot / lift)) if tones else 1.0
            cols += [(t * edge(z),) * 3 + (1.0,) for z in (c, c, d, d)] if tones else [(1.0,) * 4] * 4
    me = bpy.data.meshes.new('face')
    me.from_pydata(verts, [], faces)
    uv = me.uv_layers.new()
    col = me.color_attributes.new('tone', 'FLOAT_COLOR', 'POINT')
    for v, rgba in zip(me.vertices, cols):
        uv.data[v.index].uv = (v.co.y / L, (v.co.z - v_at_foot) / lift)       # one corner per vertex, in order
        col.data[v.index].color = rgba
    me.materials.append(_tinted())
    ob = bpy.data.objects.new('face', me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def assembled(P, path, H=6.0, L=36.0):
    S._clear()
    S._setup(sun=(38, 75), sky=(0.58, 0.67, 0.80))
    bpy.context.scene.render.resolution_x, bpy.context.scene.render.resolution_y = WIDE
    asphalt, grass, white, yellow = S._ground()
    _face_strip(-6.0, L + 6, H, 0.80)                     # the pour line at the barrier's top
    S._poly('road', [(0, -20), (24, -20), (24, 80), (0, 80)], 0.0, asphalt)
    S._strip('edge', (3.4, -20), (3.4, 80), 0.15, 0.004, white)
    for k in (1, 2):
        y = -20.0
        while y < 80:
            S._strip('lane', (3.4 + 3.7 * k, y), (3.4 + 3.7 * k, y + 3), 0.15, 0.004, white)
            y += 12
    walk = S._mat('Sidewalk', (0.52, 0.51, 0.48), 0.85)
    S._box('top', (-2.4, -20, H + 0.0), (-0.37, 80, H + 0.22), walk)
    S._box('top', (-30, -20, H - 0.2), (-2.4, 80, H + 0.18), grass)
    s, n = 0.0, 0
    while s < L + 1e-6:
        if s < L:
            put(P['wall-barrier'], 0, 0, -s)
            put(P['wall-grime'], 0, 0.813, -s)
            put(P['wall-coping'], 0, H, -s)
            for k in (0, 3):
                put(P['wall-fence'], 0, H, -s - k)
        for k in range(5):
            put(P['wall-pilaster'], 0, 0.8 + k, -s, (k + 2 * n) % 6 / 6)
        put(P['wall-pilaster-cap'], 0, H, -s)
        s, n = s + 6.0, n + 1
    put(P['wall-fence-post'], 0, H, -L)
    put(P['wall-drain'], 0, 3.3, -9.0)
    put(P['wall-rust'], 0, 3.07, -9.0)
    put(P['wall-stain'], 0, H - 0.02, -20.6)
    put(P['wall-streak'], 0, H - 0.02, -7.5)
    put(P['wall-streak'], 0, H - 0.02, -31.5)
    put(P['wall-patch-b'], 0, 2.5, -2.6)
    put(P['wall-patch-a'], 0, 4.25, -10.4)
    put(P['wall-patch-c'], 0, 1.5, -21.2)
    put(P['wall-vine-c'], 0, H, -3.6)
    put(P['wall-vine-b'], 0, H, -14.2)
    put(P['wall-vine-a'], 0, H, -27.0)
    put(P['wall-light'], 0, 4.6, -16.5)
    put(P['wall-rust'], 0, 4.42, -16.5)
    _person(1.3, 7.0, 0.0)
    S._shoot(path, (8.0, -2.0, 1.2), (0.0, 13.0, 3.2), 22)


def _corners(ob, at):
    return [Vector(at) + Vector(v.co) for v in ob.data.vertices]


def cell(name, ob, label, path, kind, slope=None):
    """One piece alone (an instance at the origin), a grey backdrop behind it on the face plane, a person marker.
    `slope`: the paving the wing wall stands on, shown with it, and its mirrored twin at the run's far end."""
    S._clear()
    S._setup(sun=(38, 75))
    sc = bpy.context.scene
    sc.render.resolution_x, sc.render.resolution_y = CELL
    inst = put(ob, 0, 0, 0)
    pts = _corners(ob, (0, 0, 0))
    if slope:
        put(slope, 0, 0, 0)
        put(ob, 0, 0, -6.0).scale.y = -1
        pts += _corners(slope, (0, 0, 0))
    lo = Vector([min(p[i] for p in pts) for i in range(3)])
    hi = Vector([max(p[i] for p in pts) for i in range(3)])
    top = kind == 'top' or name in ('wall-fence', 'wall-parapet', 'wall-coping')     # on the wall top: wall below
    floor = min(lo.z, 0.0) - 1.2 if top else lo.z
    if [m.name for m in ob.data.materials] == ['Stain']:                            # a mark: on the face it marks
        floor = lo.z - 0.4
        strip = _face_strip(lo.y - 1.6, hi.y + 0.4, hi.z - floor + 0.3, 0.2, False)
        strip.location.z = floor
    elif not name.startswith('wall-slope'):
        S._box('backdrop', (-0.40, lo.y - 1.6, floor),
               (-0.002, hi.y + 0.4, 0.0 if top else max(hi.z, floor + 2.0) + 0.1),
               S._mat('Backdrop', (0.42, 0.42, 0.41), 0.9))
    S._box('ground', (-30, -30, floor - 0.02), (30, 30, floor), S._mat('Ground', (0.30, 0.30, 0.29)))
    px, py = (1.0, lo.y - 0.9) if not name.startswith('wall-slope') else (0.8, lo.y - 1.0)
    _person(px, py, floor)
    pts += [Vector((px, py, floor)), Vector((px, py, floor + 1.8))]
    quat = VIEW.to_track_quat('-Z', 'Y')
    right, up = quat @ Vector((1, 0, 0)), quat @ Vector((0, 1, 0))
    a, b = [p.dot(right) for p in pts], [p.dot(up) for p in pts]
    w, h = max(a) - min(a), max(b) - min(b)
    scale = max(w, h * 1.25 * CELL[0] / CELL[1]) * 1.12
    mid = right * (min(a) + max(a)) / 2 + up * ((min(b) + max(b)) / 2 - scale * CELL[1] / CELL[0] * 0.05)
    S._label(label, mid - up * scale * CELL[1] / CELL[0] * 0.44 - VIEW * 30, scale * 0.04, quat)
    S._shoot(path, mid - VIEW * 60, mid, 50, ortho=scale)
    bpy.data.objects.remove(inst)


def face_swatch(path):
    """The face texture alone: a 12 x 6 m strip with a person marker."""
    S._clear()
    S._setup(sun=(38, 75))
    sc = bpy.context.scene
    sc.render.resolution_x, sc.render.resolution_y = CELL
    _face_strip(0.0, 12.0, 6.0, 0.0, False)
    S._box('ground', (-30, -30, -0.02), (30, 30, 0), S._mat('Ground', (0.30, 0.30, 0.29)))
    _person(0.8, 1.0, 0.0)
    quat = Vector((-1, 0.25, -0.05)).normalized().to_track_quat('-Z', 'Y')
    S._label('wall-face tile 6 x 3 m (2 x 2 here)', Vector((0.3, 6.0, 6.45)), 0.42, quat)
    S._shoot(path, (40.0, -4.0, 4.0), (0.0, 6.0, 2.6), 50, ortho=13.0)


def _load(path):
    img = bpy.data.images.load(path)
    w, h = img.size
    a = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(a)
    bpy.data.images.remove(img)
    return a.reshape(h, w, 4)[::-1]                        # rows top-down


def contact_sheet(levels, stats, out):
    paths = []
    top = os.path.join(out, 'scene_wall.png')
    assembled({n: lv['hero'] for n, lv in levels.items()}, top)
    paths.append(os.path.join(out, 'cell_face.png'))
    face_swatch(paths[-1])
    for name, lv in levels.items():
        if name == 'wall-face':                           # the swatch above shows it
            continue
        t = stats[name]
        label = f"{name}   {t['hero']['triangles']} / {t['far']['triangles'] if 'far' in t else 'none'}"
        paths.append(os.path.join(out, f'cell_{name}.png'))
        cell(name, lv['hero'], label, paths[-1], t['extras'].get('kind'),
             levels['wall-slope']['hero'] if name == 'wall-slope-side' else None)
    cells = [_load(p) for p in paths]
    cells += [np.ones_like(cells[0])] * (-len(cells) % COLS)
    grid = np.vstack([np.hstack(cells[i:i + COLS]) for i in range(0, len(cells), COLS)])
    wide = _load(top)
    sheet = np.vstack([wide, grid])
    img = bpy.data.images.new('contact', sheet.shape[1], sheet.shape[0], alpha=False)
    img.pixels.foreach_set(sheet[::-1].ravel())
    img.filepath_raw, img.file_format = os.path.join(out, 'contact.png'), 'PNG'
    img.save()
    for p in paths:
        os.remove(p)
    print('contact sheet:', os.path.join(out, 'contact.png'))
