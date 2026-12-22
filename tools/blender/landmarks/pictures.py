"""Pictures of the landmarks to judge them by (EEVEE; run under the GPU lock).

contact_sheet(levels, stats, out)  contact_sheet.png: each landmark alone at its three levels side by side, a 100 m
                                   scale bar (10 m black and white steps) in front, labels with the triangles
skyline(levels, out)               skyline.png: at eye height (1.7 m) where the city's PICTURES say, the landmarks at their
                                   origins (near level) and every other baked building as a plain grey block
lineup(levels, stats, out)         lineup.png: the near levels side by side on one ground, in an orthographic view from
                                   the south, a 100 m scale bar in front: their heights and widths to one scale
near_views(levels, stats, out)     near_<name>.png: the near level alone, three pictures side by side: the whole
                                   building from the ground, its top from the air, its foot from the street
"""
import math
import os

import bpy
import numpy as np
from mathutils import Vector

import models
from mesh import Mesh, outward

W, H = 1500, 760


def _scene():
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    sc.eevee.taa_render_samples = 24
    sc.view_settings.view_transform = 'AgX'
    sc.render.film_transparent = False
    world = bpy.data.worlds.get('pictures') or bpy.data.worlds.new('pictures')
    world.use_nodes = True
    nt = world.node_tree
    bg = nt.nodes['Background']
    bg.inputs['Color'].default_value = (0.42, 0.55, 0.75, 1)       # a plain blue sky for the glass to reflect
    bg.inputs['Strength'].default_value = 0.8
    sc.world = world
    if 'sun' not in bpy.data.objects:
        d = bpy.data.lights.new('sun', 'SUN')
        d.energy, d.angle = 4.0, math.radians(1.5)
        ob = bpy.data.objects.new('sun', d)
        ob.rotation_euler = (math.radians(50), math.radians(10), math.radians(-35))
        sc.collection.objects.link(ob)
    return sc


def _plain(name, rgb, rough=0.8):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1)
    b.inputs['Roughness'].default_value = rough
    return m


def _camera(loc, target, ortho=None, lens=35):
    cam = bpy.data.cameras.new('cam')
    if ortho:
        cam.type, cam.ortho_scale = 'ORTHO', ortho
    else:
        cam.lens = lens
    cam.clip_start, cam.clip_end = 1.0, 20000
    ob = bpy.data.objects.new('cam', cam)
    ob.location = loc
    ob.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.scene.camera = ob
    return ob


def _text(body, loc, size, rot_z, mat):
    cu = bpy.data.curves.new('label', 'FONT')
    cu.body, cu.size, cu.align_x = body, size, 'CENTER'
    ob = bpy.data.objects.new('label', cu)
    ob.location = loc
    ob.rotation_euler = (math.radians(90), 0, rot_z)
    ob.data.materials.append(mat)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def _render(path, w, h):
    sc = bpy.context.scene
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)


def _read(path):
    img = bpy.data.images.load(path)
    a = np.array(img.pixels[:], np.float32).reshape(img.size[1], img.size[0], 4)
    bpy.data.images.remove(img)
    return a


def contact_sheet(levels, stats, out):
    sc = _scene()
    black, white = _plain('bar_black', (0.01, 0.01, 0.01)), _plain('bar_white', (0.9, 0.9, 0.9))
    ink = _plain('ink', (0.02, 0.02, 0.02))
    floor = Mesh()
    floor.cap(outward([(-3000, 3000), (3000, 3000), (3000, -3000), (-3000, -3000)]), 0.0, 'Roof')
    mats = {n: m for n, m in ((m.name, m) for m in bpy.data.materials)}
    ground = floor.to_object('floor', mats)
    ground.data.materials[0] = _plain('ground', (0.32, 0.32, 0.30))
    panels = []
    view = Vector((-0.55, 1.0, -0.32)).normalized()        # looking north-west and a little down (Blender frame)
    side = Vector((view.y, -view.x, 0)).normalized()       # screen right
    for name, lv in levels.items():
        for o in bpy.context.scene.objects:
            if o.type in ('MESH', 'FONT') and o.name != 'floor' and not o.name.startswith('bar'):
                o.hide_render = True
        lo, hi = Vector(stats[name]['near']['bbox']['min']), Vector(stats[name]['near']['bbox']['max'])
        span = max(max(hi.x - lo.x, hi.z - lo.z) * 1.25 + 20, hi.y * 0.42)
        tall = hi.y
        width = span * 3
        height = tall * 1.35 + 30 + span * 0.5
        scale_o = max(width, height * W / H) * 1.04
        small, flat = scale_o * 0.011, Vector((view.x, view.y, 0)).normalized()
        turn = math.atan2(side.y, side.x)
        made = []
        for i, lod in enumerate(('near', 'mid', 'far')):
            ob = lv[lod]
            ob.hide_render = False
            ob.location = side * (i - 1) * span
            tri = stats[name][lod]['triangles']
            made.append(_text(f'{lod}  {tri:,} triangles', ob.location + Vector((0, 0, tall + span * 0.3 + small)), small, turn, ink))
        # the 100 m scale bar, on the ground in front of the middle model, across the view
        base = -flat * (span * 0.6) + side * (-50)
        for k in range(10):
            bpy.ops.mesh.primitive_cube_add(size=1)
            b = bpy.context.object
            b.name = 'scalebar'
            b.scale = (10, 2.5, 2.5)
            b.rotation_euler = (0, 0, turn)
            b.location = base + side * (5 + 10 * k) + Vector((0, 0, 1.25))
            b.data.materials.append(black if k % 2 == 0 else white)
            made.append(b)
        made.append(_text('100 m', base + side * 50 - flat * small * 2, small, turn, ink))
        made.append(_text(name, Vector((0, 0, tall + span * 0.3 + small * 3.5)), small * 1.6, turn, ink))
        aim = Vector((0, 0, tall * 0.55 + 6))
        cam = _camera(aim - view * 3000, aim, ortho=scale_o)
        path = os.path.join(out, f'_panel_{name}.png')
        _render(path, W, H)
        panels.append(path)
        for ob in lv.values():
            ob.location = (0, 0, 0)
            ob.hide_render = True
        for ob in made + [cam]:
            bpy.data.objects.remove(ob, do_unlink=True)
    shots = [_read(p) for p in panels]
    if len(shots) % 2 and len(shots) > 1:                   # an odd set: an empty panel closes the last row
        shots.append(np.ones_like(shots[0]))
    rows = [np.concatenate(shots[i:i + 2], axis=1) for i in range(0, len(shots), 2)]
    sheet = np.concatenate(rows[::-1], axis=0)              # pixels run bottom-up: first panel at the top
    img = bpy.data.images.new('contact', sheet.shape[1], sheet.shape[0])
    img.pixels.foreach_set(sheet.ravel())
    img.filepath_raw, img.file_format = os.path.join(out, 'contact_sheet.png'), 'PNG'
    img.save()
    for p in panels:
        os.remove(p)
    print('wrote', os.path.join(out, 'contact_sheet.png'))


NEAR = 800


def near_views(levels, stats, out):
    sc = _scene()
    for o in sc.objects:
        if o.type in ('MESH', 'FONT'):
            o.hide_render = True
    gm = Mesh()
    gm.cap(outward([(-6000, 6000), (6000, 6000), (6000, -6000), (-6000, -6000)]), 0.0, 'Roof')
    g = gm.to_object('near_ground', {m.name: m for m in bpy.data.materials})
    g.data.materials[0] = _plain('ground', (0.32, 0.32, 0.30))
    t27 = math.tan(math.radians(27))
    for name, lv in levels.items():
        ob = lv['near']
        ob.hide_render = False
        lo, hi = stats[name]['near']['bbox']['min'], stats[name]['near']['bbox']['max']
        h, r = hi[1], max(abs(v) for v in (lo[0], lo[2], hi[0], hi[2]))
        fx, fy = models.PICTURES.get('near_from', {}).get(name, (-0.45, -0.89))
        shots = [
            ((fx * max(0.98 * h, 2.96 * r), fy * max(0.98 * h, 2.96 * r), 1.7), (0, 0, h * 0.47)),                # whole
            ((fx * (r + 0.42 * h), fy * (r + 0.42 * h), h * 0.84), (0, 0, h * (0.86 if h > 150 else 0.6))),       # the top
            ((fx * (r + 26), fy * (r + 26), 1.7), (0, 0, 1.7 + (r + 26) * t27)),                                  # the foot
        ]
        files = []
        for k, (loc, aim) in enumerate(shots):
            cam = _camera(loc, aim, lens=30)
            files.append(os.path.join(out, f'_near_{name}_{k}.png'))
            _render(files[-1], NEAR, NEAR)
            bpy.data.objects.remove(cam, do_unlink=True)
        strip = np.concatenate([_read(f) for f in files], axis=1)
        img = bpy.data.images.new('near', strip.shape[1], strip.shape[0])
        img.pixels.foreach_set(strip.ravel())
        img.filepath_raw, img.file_format = os.path.join(out, f'near_{name}.png'), 'PNG'
        img.save()
        bpy.data.images.remove(img)
        for f in files:
            os.remove(f)
        ob.hide_render = True
        print('wrote', os.path.join(out, f'near_{name}.png'))
    bpy.data.objects.remove(g, do_unlink=True)


def skyline(levels, out):
    sc = _scene()
    for o in bpy.context.scene.objects:
        if o.type in ('MESH', 'FONT'):
            o.hide_render = True
    hidden = {n for L in models.LANDMARKS.values() for n in models.names(L['replaces'])}
    city = Mesh()
    rings = [L['site']['ring'] for L in models.LANDMARKS.values() if 'site' in L]
    for b in models.all_records():
        if b.get('n') in hidden or len(b['p']) < 3 or any(models.inside(models.centre(b['p']), r) for r in rings):
            continue
        city.prism(outward(b['p']), float(b.get('mh') or 0), float(b['h']), 'Roof')
    mats = {m.name: m for m in bpy.data.materials}
    ob = city.to_object('city', mats)
    ob.data.materials[0] = _plain('massing', (0.42, 0.42, 0.42), 0.9)
    gm = Mesh()
    gm.cap(outward([(-6000, 6000), (6000, 6000), (6000, -6000), (-6000, -6000)]), 0.0, 'Roof')
    g = gm.to_object('ground', mats)
    g.data.materials[0] = _plain('ground', (0.3, 0.31, 0.28))
    placed = []
    for name, lv in levels.items():
        ox, oz = models.ORIGINS[name]
        lv['near'].hide_render = False
        lv['near'].location = (ox, -oz, 0)
        placed.append(lv['near'])
    # at eye height where the city's PICTURES put it (Atlanta: the south edge of the map, looking north)
    sk = models.PICTURES['skyline']
    (cam_x, cam_z), (dx, dz) = sk['eye'], sk['look']
    cam = _camera((cam_x, -cam_z, 1.7), (cam_x + dx, -(cam_z + dz), 1.7), lens=sk['lens'])
    cam.data.shift_y = 0.1                                 # the horizon a fifth of the way up the picture
    path = os.path.join(out, 'skyline.png')
    _render(path, 2400, 800)
    for o in placed:
        o.location = (0, 0, 0)
    print('wrote', path)


def lineup(levels, stats, out):
    sc = _scene()
    for o in sc.objects:
        if o.type in ('MESH', 'FONT'):
            o.hide_render = True
    black, white = _plain('bar_black', (0.01, 0.01, 0.01)), _plain('bar_white', (0.9, 0.9, 0.9))
    gm = Mesh()
    gm.cap(outward([(-6000, 6000), (6000, 6000), (6000, -6000), (-6000, -6000)]), 0.0, 'Roof')
    g = gm.to_object('lineup_ground', {m.name: m for m in bpy.data.materials})
    g.data.materials[0] = _plain('ground', (0.32, 0.32, 0.30))
    x, made, top = 0.0, [], 0.0
    for name, lv in levels.items():
        lo, hi = stats[name]['near']['bbox']['min'], stats[name]['near']['bbox']['max']
        x -= lo[0]
        lv['near'].location = (x, 0, 0)
        lv['near'].hide_render = False
        x += hi[0] + 25.0
        top = max(top, hi[1])
    for k in range(10):                                    # the 100 m bar, south of the row
        bpy.ops.mesh.primitive_cube_add(size=1)
        b = bpy.context.object
        b.scale, b.location = (10, 2.5, 2.5), (5 + 10 * k, -120, 1.25)
        b.data.materials.append(black if k % 2 == 0 else white)
        made.append(b)
    width = x - 25.0
    cam = _camera((width / 2, -3000, top * 0.5), (width / 2, 0, top * 0.5), ortho=max(width * 1.08, top * 1.15 * 2400 / 900))
    path = os.path.join(out, 'lineup.png')
    _render(path, 2400, 900)
    for name, lv in levels.items():
        lv['near'].location = (0, 0, 0)
        lv['near'].hide_render = True
    for o in made + [cam, g]:
        bpy.data.objects.remove(o, do_unlink=True)
    print('wrote', path)
