"""Neutral studio previews of a model that sits on the ground at the origin, front towards +Y (Blender).

render_previews(out_dir, name, objects=None, views=None) renders <name>_<view>.png at 1280x720 with EEVEE: a
mid-grey floor, soft key / fill / rim area lights and a grey sky. The default views are front34, rear34, side,
front and top; side, front, rear and top are orthographic and exactly axis-aligned (side looks from -X, the
car's left). CLOSE holds the close-up views (nose, tail, wheel, cabin ...): name them in `views`.
The studio objects are removed again afterwards, so the scene can be exported after.

render_beauty(out_dir, name, draft=False) renders <name>_beauty.png: one showroom picture, front three-quarter,
1280x720, Cycles on the Metal GPU with 64 samples and denoising, the paint in BEAUTY_PAINT, the lamps lit.
draft=True renders the same set-up with EEVEE to <name>_beauty_draft.png (to check framing and light first).
"""
import math
import os

import bpy
from mathutils import Vector

VIEWS = ('front34', 'rear34', 'side', 'front', 'top')
# close-ups: camera position, target, lens (mm); for a car about 4.7 m long with its nose at y = +2.2
CLOSE = {
    'nose': ((-1.55, 3.75, 0.95), (0.25, 2.0, 0.55), 55),
    'nose_low': ((-0.9, 4.2, 0.45), (0.2, 2.0, 0.55), 50),
    'tail': ((-1.55, -4.05, 1.05), (0.25, -2.3, 0.72), 55),
    'wheel': ((-2.6, 2.35, 0.55), (-0.85, 1.35, 0.36), 60),
    'cabin': ((-2.3, 0.9, 1.55), (0.0, -0.35, 0.95), 50),
    'lamp': ((-1.35, 3.05, 0.92), (-0.55, 2.02, 0.68), 70),
    'taillamp': ((-1.5, -3.3, 1.15), (-0.55, -2.38, 0.92), 70),
    'door': ((-3.2, -0.3, 1.1), (-0.9, -0.3, 0.75), 50),
    'mirror': ((-2.1, 1.75, 1.25), (-1.0, 0.62, 0.98), 85),
    'high34': ((-3.6, 4.6, 3.1), (0.0, 0.0, 0.55), 50),
    'rear_high': ((3.2, -5.0, 2.6), (0.0, -0.3, 0.6), 50),
}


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
    if view in CLOSE:
        loc, target, lens = CLOSE[view]
        cam_d.lens = lens
        cam.location = loc
        cam.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    elif view in ('side', 'front', 'rear', 'top'):
        cam_d.type = 'ORTHO'
        if view == 'side':
            w, h = size.y, size.z
            cam.location = (lo.x - 10, c.y, c.z)
            target = Vector((c.x, c.y, c.z))
            up = 'Z'
        elif view in ('front', 'rear'):
            w, h = size.x, size.z
            cam.location = (c.x, hi.y + 10 if view == 'front' else lo.y - 10, c.z)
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


def render_previews(out_dir, name, objects=None, views=None):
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
    for view in (views or VIEWS):
        cam = _camera(view, lo, hi)
        sc.camera = cam
        sc.render.filepath = os.path.join(out_dir, f'{name}_{view}.png')
        bpy.ops.render.render(write_still=True)
        paths.append(sc.render.filepath)
        bpy.data.objects.remove(cam)
    _remove(made)
    return paths


def _remove(made):
    for d in made:
        if isinstance(d, bpy.types.Object):
            data = d.data
            bpy.data.objects.remove(d)
            if isinstance(data, bpy.types.Light):
                bpy.data.lights.remove(data)
            elif isinstance(data, bpy.types.Mesh):
                bpy.data.meshes.remove(data)
            elif isinstance(data, bpy.types.Camera):
                bpy.data.cameras.remove(data)
        elif isinstance(d, bpy.types.Material):
            bpy.data.materials.remove(d)
        elif isinstance(d, bpy.types.World):
            bpy.context.scene.world = None
            bpy.data.worlds.remove(d)


# ---------------------------------------------------------------- the showroom picture
BEAUTY_PAINT = dict(color=(0.016, 0.060, 0.170), metal=0.8, rough=0.24)       # a deep metallic blue
BEAUTY_CAMERA = ((-4.3, 6.4, 1.10), (0.0, 0.15, 0.60), 52)
# the backdrop: brightness by elevation (sine of the angle above the horizon). The bright band at the horizon is
# what the body sides reflect; the shoulder above the crease looks higher up and goes dark: that draws the crease.
BEAUTY_SKY = ((0.0, (0.75, 0.78, 0.82)), (0.10, (0.52, 0.55, 0.60)), (0.30, (0.15, 0.16, 0.18)), (0.60, (0.05, 0.055, 0.065)),
              (1.0, (0.025, 0.027, 0.032)))
# softboxes: position, target, power (W), size (x, y), colour
BEAUTY_LIGHTS = (
    ('top', (0.4, 0.5, 5.0), (0.0, 0.3, 0.0), 500, (4.0, 8.0), (1.0, 1.0, 1.0)),
    ('key', (-4.5, 5.0, 3.5), (0.0, 1.0, 0.6), 900, (3.0, 3.0), (1.0, 0.98, 0.95)),
    ('rim', (4.5, -5.5, 3.0), (0.0, -0.5, 0.9), 800, (5.0, 1.2), (0.9, 0.95, 1.0)),
)


def render_beauty(out_dir, name, draft=False):
    sc = bpy.context.scene
    made = []
    floor_m = _mat('beauty_floor', (0.020, 0.021, 0.024), 0.30)
    bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 0, 0))
    floor = bpy.context.object
    floor.data.materials.append(floor_m)
    world = bpy.data.worlds.new('beauty_world')
    world.use_nodes = True
    nt = world.node_tree
    coord, split, ramp = (nt.nodes.new(t) for t in ('ShaderNodeTexCoord', 'ShaderNodeSeparateXYZ', 'ShaderNodeValToRGB'))
    nt.links.new(coord.outputs['Generated'], split.inputs[0])
    nt.links.new(split.outputs['Z'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], nt.nodes['Background'].inputs['Color'])
    stops = ramp.color_ramp.elements
    while len(stops) < len(BEAUTY_SKY):
        stops.new(0.5)
    for e, (pos, rgb) in zip(stops, BEAUTY_SKY):
        e.position, e.color = pos, (*rgb, 1)
    sc.world = world
    made += [floor, floor_m, world]
    for lname, loc, target, power, (sx, sy), rgb in BEAUTY_LIGHTS:
        ob = _area('beauty_' + lname, loc, target, power, sx, rgb)
        ob.data.shape, ob.data.size_y = 'RECTANGLE', sy
        ob.visible_camera = False
        made.append(ob)
    loc, target, lens = BEAUTY_CAMERA
    cam_d = bpy.data.cameras.new('cam_beauty')
    cam = bpy.data.objects.new('cam_beauty', cam_d)
    sc.collection.objects.link(cam)
    cam_d.lens = lens
    cam.location = loc
    cam.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    sc.camera = cam
    made.append(cam)
    # the paint and the lamps for this picture only
    keep = []

    def put(material, socket, value):
        m = bpy.data.materials.get(material)
        if m:
            inp = m.node_tree.nodes['Principled BSDF'].inputs[socket]
            keep.append((inp, inp.default_value[:] if hasattr(inp.default_value, '__len__') else inp.default_value))
            inp.default_value = value
    put('Paint 1', 'Base Color', (*BEAUTY_PAINT['color'], 1))
    put('Paint 1', 'Metallic', BEAUTY_PAINT['metal'])
    put('Paint 1', 'Roughness', BEAUTY_PAINT['rough'])
    put('Headlight', 'Emission Strength', 4.0)
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = 1280, 720, 100
    sc.render.image_settings.file_format = 'PNG'
    sc.render.film_transparent = False
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    if draft:
        sc.render.engine = 'BLENDER_EEVEE'
        try:
            sc.eevee.taa_render_samples = 32
            sc.eevee.use_raytracing = True
        except AttributeError:
            pass
    else:
        import addon_utils
        addon_utils.enable('cycles')
        prefs = bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type = 'METAL'
        prefs.get_devices()
        for d in prefs.devices:
            d.use = d.type == 'METAL'
        sc.render.engine = 'CYCLES'
        sc.cycles.device = 'GPU'
        sc.cycles.samples = 64
        sc.cycles.use_denoising = True
    os.makedirs(out_dir, exist_ok=True)
    sc.render.filepath = os.path.join(out_dir, name + ('_beauty_draft.png' if draft else '_beauty.png'))
    bpy.ops.render.render(write_still=True)
    for inp, value in keep:
        inp.default_value = value
    _remove(made)
    return sc.render.filepath
