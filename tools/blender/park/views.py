"""Previews of the park kit (Cycles on the processor, small): each piece in a neutral studio light, and close-ups.
render(objects, folder, names) draws VIEWS (or the named ones) as <name>.png and a contact sheet of the pieces."""
import math
import os

import bpy
import numpy as np
from mathutils import Vector

import shapes

# name: (nodes placed as (node, x, z, yaw degrees, y, x scale), camera (x, y, z), target, lens mm) in the game frame
FENCE = [('fencePost', 0, 0, 0, 0, 1), ('fencePost', 2.4, 0, 180, 0, 1), ('fenceRailA', 0, 0, 0, 0.98, 2.4), ('fenceRailB', 0, 0, 0, 0.45, 2.4),
         ('fenceRailB', -2.4, 0, 0, 0.98, 2.4), ('fenceRailA', -2.4, 0, 0, 0.45, 2.4)]
VIEWS = {
    'lantern': ([('lantern', 0, 0, 0, 0, 1)], (2.2, 1.6, -6.2), (0, 1.78, 0), 42),
    'bench': ([('bench', 0, 0, 0, 0, 1)], (1.35, 1.35, -2.1), (0.05, 0.42, 0), 38),
    'fence': (FENCE, (-0.6, 1.45, -2.6), (0.75, 0.6, 0), 32),
    'boulders': ([('boulderA', -1.25, 0, 20, -0.12, 1), ('boulderB', 0.05, 0, -30, -0.14, 1), ('boulderC', 1.4, 0, 10, -0.10, 1)], (0.2, 1.6, -3.2), (0.1, 0.25, 0), 36),
    'litterBin': ([('litterBin', 0, 0, 0, 0, 1)], (0.95, 1.35, -1.6), (0, 0.48, 0), 42),
    'signpost': ([('signpost', 0, 0, 0, 0, 1)], (1.1, 1.5, -3.9), (0.02, 1.15, 0), 42),
    'ground': ([('edgeA', -0.32, 0, 10, 0, 1), ('edgeB', -0.05, 0.0, -8, 0, 1), ('edgeC', 0.22, 0.0, 5, 0, 1), ('pebbles', 0.45, 0.5, 0, 0, 1),
                ('leaves', -0.42, 0.62, 0, 0, 1), ('mushrooms', 0.10, 0.24, 0, 0, 1)], (0.05, 0.95, -1.05), (0.0, 0.0, 0.28), 38),
    'close-lantern': ([('lantern', 0, 0, 0, 0, 1)], (0.55, 2.75, -1.35), (0, 3.20, 0), 45),
    'close-pedestal': ([('lantern', 0, 0, 0, 0, 1)], (0.55, 0.95, -1.35), (0, 0.55, 0), 42),
    'close-arm': ([('bench', 0, 0, 0, 0, 1)], (1.55, 1.05, -0.95), (0.72, 0.52, 0.0), 50),
    'close-joint': (FENCE, (0.60, 1.50, -1.15), (0.03, 0.96, 0), 42),
    'close-foot': (FENCE, (0.45, 0.65, -0.95), (0.03, 0.22, 0), 45),
    'close-stone': ([('boulderA', 0, 0, 20, -0.12, 1)], (0.35, 0.75, -1.35), (0, 0.24, 0), 45),
    'close-mushrooms': ([('mushrooms', 0, 0, 0, 0, 1), ('leaves', 0.12, 0.30, 0, 0, 1)], (0.08, 0.20, -0.42), (0, 0.03, 0.02), 50),
    'mid': ([('lantern_mid', -1.6, 0.6, 0, 0, 1), ('bench_mid', 0, 0.2, 0, 0, 1), ('litterBin_mid', 1.35, 0, 0, 0, 1), ('boulderA_mid', 2.4, 0, 20, -0.1, 1),
             ('fencePost_mid', -2.2, 0, 0, 0, 1), ('fenceRailA_mid', -2.2, 0, 0, 0.98, 1.0)], (0.2, 1.6, -4.4), (0.15, 0.85, 0), 30),
}
SHEET = ('lantern', 'bench', 'fence', 'boulders', 'litterBin', 'signpost', 'ground', 'close-lantern', 'close-arm')


def _tint():
    """The preview multiplies the vertex colours in, as a glTF viewer does (the exporter reads them from the mesh)."""
    for name in shapes.MATERIALS:
        nt = bpy.data.materials[name].node_tree
        b = nt.nodes['Principled BSDF']
        sock = b.inputs['Base Color']
        src = sock.links[0].from_socket if sock.links else None
        mix = nt.nodes.new('ShaderNodeMix')
        mix.data_type, mix.blend_type = 'RGBA', 'MULTIPLY'
        mix.inputs['Factor'].default_value = 1.0
        a, c = mix.inputs[6], mix.inputs[7]
        if src:
            nt.links.new(src, a)
        else:
            a.default_value = sock.default_value
        v = nt.nodes.new('ShaderNodeVertexColor')
        v.layer_name = 'Color'
        nt.links.new(v.outputs['Color'], c)
        nt.links.new(mix.outputs[2], sock)
        if name == shapes.GLASS:
            k = nt.nodes.new('ShaderNodeMath')
            k.operation = 'MULTIPLY'
            k.inputs[1].default_value = b.inputs['Alpha'].default_value
            nt.links.new(v.outputs['Alpha'], k.inputs[0])
            nt.links.new(k.outputs[0], b.inputs['Alpha'])


def _studio(lamp=False):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device, sc.cycles.samples, sc.cycles.use_denoising = 'CPU', 28, True
    sc.render.threads_mode, sc.render.threads = 'FIXED', 2
    sc.render.resolution_x, sc.render.resolution_y = 960, 720
    sc.view_settings.view_transform = 'AgX'
    w = bpy.data.worlds.new('studio')
    sc.world = w
    bg = w.node_tree.nodes['Background'] if w.node_tree else None
    bg.inputs['Color'].default_value, bg.inputs['Strength'].default_value = (0.75, 0.85, 1.0, 1), 0.55
    for loc, power, size, col in (((-3.5, 3.5, 5.0), 420, 1.6, (1.0, 0.93, 0.82)), ((4.5, 1.5, 3.0), 90, 3.0, (0.75, 0.85, 1.0)), ((1.0, -4.0, 4.0), 160, 1.5, (1.0, 0.95, 0.9))):
        d = bpy.data.lights.new('l', 'AREA')
        d.energy, d.size, d.color = power, size, col
        o = bpy.data.objects.new('l', d)
        o.location = loc
        o.rotation_euler = (Vector((0, 0, 0.6)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        sc.collection.objects.link(o)
    me = bpy.data.meshes.new('floor')
    me.from_pydata([(-20, -20, 0), (20, -20, 0), (20, 20, 0), (-20, 20, 0)], [], [(0, 1, 2, 3)])
    m = bpy.data.materials.new('floor')
    m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.16, 0.15, 0.125, 1)
    m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.95
    me.materials.append(m)
    sc.collection.objects.link(bpy.data.objects.new('floor', me))


def render(made, folder, names=None):
    os.makedirs(folder, exist_ok=True)
    sc = bpy.context.scene
    _tint()
    _studio()
    for ob in made.values():
        ob.hide_render = True
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    g = lambda p: Vector((p[0], -p[2], p[1]))                       # game frame -> Blender's
    for name in (names.split(',') if names else VIEWS):
        nodes, eye, at, lens = VIEWS[name]
        if any(n[0] not in made for n in nodes):
            nodes = [n for n in nodes if n[0] in made]
            if not nodes:
                continue
        put = []
        for node, x, z, yaw, y, sx in nodes:
            o = bpy.data.objects.new(node + '.i', made[node].data)
            o.location, o.rotation_euler, o.scale = g((x, y, z)), (0, 0, math.radians(yaw)), (sx, 1, 1)
            sc.collection.objects.link(o)
            put.append(o)
        cam.location = g(eye)
        cam.rotation_euler = (g(at) - g(eye)).to_track_quat('-Z', 'Y').to_euler()
        cam.data.lens, cam.data.clip_start = lens, 0.02
        sc.render.filepath = os.path.join(folder, name + '.png')
        bpy.ops.render.render(write_still=True)
        for o in put:
            bpy.data.objects.remove(o)
    have = [n for n in SHEET if os.path.exists(os.path.join(folder, n + '.png'))]
    if len(have) == len(SHEET):
        contact([os.path.join(folder, n + '.png') for n in SHEET], os.path.join(folder, 'contact.png'), 3)


def contact(paths, out, cols):
    """The pictures side by side at half size."""
    tiles = []
    for p in paths:
        im = bpy.data.images.load(p)
        w, h = im.size
        a = np.empty(w * h * 4, np.float32)
        im.pixels.foreach_get(a)
        a = a.reshape(h, w, 4)
        tiles.append((a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4)
        bpy.data.images.remove(im)
    while len(tiles) % cols:
        tiles.append(np.zeros_like(tiles[0]))
    rows = [np.concatenate(tiles[i:i + cols], 1) for i in range(0, len(tiles), cols)]
    a = np.concatenate(rows[::-1], 0)
    im = bpy.data.images.new('contact', a.shape[1], a.shape[0])
    im.pixels.foreach_set(a.astype(np.float32).ravel())
    im.file_format = 'PNG'
    im.save(filepath=out)
