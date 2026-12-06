"""Neutral studio previews of a model that sits on the ground at the origin, front towards +Y (Blender).

render_previews(out_dir, name, objects=None) renders <name>_front34, _rear34, _side, _front and _top
as 1280x720 PNG files with EEVEE: a mid-grey floor and backdrop, soft key / fill / rim area lights and a
grey sky. side, front and top are orthographic and exactly axis-aligned (side looks from -X, the car's
left). The studio objects are removed again afterwards, so the scene can be exported after.
"""
import math
import os

import bpy
from mathutils import Vector

VIEWS = ('front34', 'rear34', 'side', 'front', 'top')


def _bounds(objects):
    lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
    dg = bpy.context.evaluated_depsgraph_get()
    for ob in objects:
        if ob.type != 'MESH':
            continue
        ev = ob.evaluated_get(dg)
        for c in ev.bound_box:
            w = ob.matrix_world @ Vector(c)
            lo = Vector(map(min, lo, w))
            hi = Vector(map(max, hi, w))
    return lo, hi


def _mat(name, rgb, rough):
    m = bpy.data.materials.new(name)
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1)
    b.inputs['Roughness'].default_value = rough
    return m


def _area(name, loc, target, power, size, rgb=(1, 1, 1)):
    d = bpy.data.lights.new(name, 'AREA')
    d.energy, d.size, d.color = power, size, rgb
    ob = bpy.data.objects.new(name, d)
    ob.location = loc
    ob.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(ob)
    return ob


def _studio():
    made = []
    floor_m = _mat('studio_floor', (0.36, 0.36, 0.36), 0.6)
    bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, 0))
    floor = bpy.context.object
    floor.name = 'studio_floor'
    floor.data.materials.append(floor_m)
    made += [floor, floor_m]
    # a curved backdrop behind the car for the 3/4 views would complicate the ortho views: the sky is grey instead
    world = bpy.data.worlds.new('studio_world')
    world.use_nodes = True
    bg = world.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = (0.42, 0.43, 0.45, 1)
    bg.inputs['Strength'].default_value = 0.6
    bpy.context.scene.world = world
    made.append(world)
    made += [
        _area('key', (-5.5, 4.5, 6.0), (0, 0, 0.6), 1100, 4.0),
        _area('fill', (6.0, -1.0, 3.0), (0, 0, 0.6), 380, 6.0, (0.9, 0.95, 1.0)),
        _area('rim', (2.0, -7.0, 4.5), (0, 0, 0.8), 700, 3.0),
        _area('top', (0, 0, 7.0), (0, 0, 0), 350, 6.0),
    ]
    return made


def _camera(view, lo, hi):
    c = (lo + hi) / 2
    size = hi - lo
    cam_d = bpy.data.cameras.new('cam_' + view)
    cam = bpy.data.objects.new('cam_' + view, cam_d)
    bpy.context.scene.collection.objects.link(cam)
    aspect = 1280 / 720
    if view in ('side', 'front', 'top'):
        cam_d.type = 'ORTHO'
        if view == 'side':
            w, h = size.y, size.z
            cam.location = (lo.x - 10, c.y, c.z)
            target = Vector((c.x, c.y, c.z))
            up = 'Z'
        elif view == 'front':
            w, h = size.x, size.z
            cam.location = (c.x, hi.y + 10, c.z)
            target = Vector((c.x, c.y, c.z))
            up = 'Z'
        else:
            w, h = size.y, size.x
            cam.location = (c.x, c.y, hi.z + 10)
            target = Vector((c.x, c.y, 0))
            up = None
        cam_d.ortho_scale = max(w, h * aspect) * 1.12
        if up:
            cam.rotation_euler = (target - Vector(cam.location)).to_track_quat('-Z', 'Y').to_euler()
        else:  # looking down, the car's length across the frame, front to the right
            cam.rotation_euler = (0, 0, math.pi / 2)
        cam_d.clip_end = 100
    else:
        cam_d.lens = 50
        d = 1 if view == 'front34' else -1
        dist = max(size.y, size.x) * 1.55
        cam.location = (c.x - dist * 0.62, c.y + d * dist * 0.78, 1.45)
        target = Vector((c.x, c.y, c.z * 0.85))
        cam.rotation_euler = (target - Vector(cam.location)).to_track_quat('-Z', 'Y').to_euler()
    return cam


def render_previews(out_dir, name, objects=None):
    sc = bpy.context.scene
    objects = objects if objects is not None else [o for o in sc.objects if o.type == 'MESH']
    lo, hi = _bounds(objects)
    made = _studio()
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = 1280, 720
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = 'PNG'
    sc.render.film_transparent = False
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    try:
        sc.eevee.taa_render_samples = 32
    except AttributeError:
        pass
    os.makedirs(out_dir, exist_ok=True)
    paths = []
    for view in VIEWS:
        cam = _camera(view, lo, hi)
        sc.camera = cam
        sc.render.filepath = os.path.join(out_dir, f'{name}_{view}.png')
        bpy.ops.render.render(write_still=True)
        paths.append(sc.render.filepath)
        bpy.data.objects.remove(cam)
    for d in made:
        if isinstance(d, bpy.types.Object):
            data = d.data
            bpy.data.objects.remove(d)
            if isinstance(data, bpy.types.Light):
                bpy.data.lights.remove(data)
            elif isinstance(data, bpy.types.Mesh):
                bpy.data.meshes.remove(data)
        elif isinstance(d, bpy.types.Material):
            bpy.data.materials.remove(d)
        elif isinstance(d, bpy.types.World):
            sc.world = None
            bpy.data.worlds.remove(d)
    return paths
