"""Previews of the twin tower alone (EEVEE): preview.py -- <tools/blender dir> <lod> <out dir> [views...]"""
import os
import math, os, sys
import bpy
from mathutils import Vector
argv = sys.argv[sys.argv.index('--') + 1:]
R, lod, out = argv[0], argv[1], argv[2]
only = argv[3:]
sys.path[:0] = [R + '/landmarks', R, R + '/roadside']
import materials, models, pictures
from mesh import Mesh, outward
models.REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
mod = models.use('atlanta')
os.makedirs(out, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
tiles = materials.paint(out)
mats = materials.blender_materials(tiles)
m = mod.LANDMARKS['tower-twin']['build'](lod)
print('triangles', lod, m.triangles)
ob = m.to_object('tower', mats, {})
bpy.context.scene.collection.objects.link(ob) if ob.name not in bpy.context.scene.collection.objects else None
sc = pictures._scene()
sun = bpy.data.objects['sun']
floor = Mesh()
floor.cap(outward([(-3000, 3000), (3000, 3000), (3000, -3000), (-3000, -3000)]), 0.0, 'Roof')
g = floor.to_object('floor', mats)
if g.name not in sc.collection.objects:
    sc.collection.objects.link(g)
g.data.materials[0] = pictures._plain('ground', (0.32, 0.32, 0.30))
B = lambda x, y, z: (x, -z, y)                       # game frame -> Blender
VIEWS = {
    'west-street': ((-92, 1.7, -4), (-63, 11, 0), 20, 'w'),
    'west-15': ((-79, 1.7, 3), (-63.5, 7, 0), 20, 'w'),
    'west-doors': ((-66.0, 1.7, 2.2), (-60, 2.3, -0.8), 18, 'w'),
    'west-oblique': ((-92, 1.7, -42), (-64, 12, 0), 22, 'w'),
    'west-wing': ((-76, 1.7, -24), (-66, 5, -19), 20, 'w'),
    'east-loggia': ((62, 1.7, 16), (40, 6, -3), 20, 'e'),
    'east-4': ((46.5, 1.7, 4.5), (38, 2.4, -0.5), 18, 'e'),
    'east-up': ((72, 1.7, 34), (38, 24, 0), 22, 'e'),
    'shaft': ((66, 1.7, -44), (38, 52, -6), 35, 'e'),
    'crown-air': ((-95, 252, 105), (0, 216, 0), 45, 'w'),
    'crown-street': ((-290, 1.7, 240), (0, 214, 0), 110, 'w'),
    'whole': ((-260, 60, 210), (0, 112, 0), 30, 'w'),
}
for name, (cam, look, lens, side) in VIEWS.items():
    if only and name not in only:
        continue
    # the sun on the side looked at, low enough to rake the relief
    sun.rotation_euler = (math.radians(58), 0, math.radians(-125 if side == 'w' else 55))
    c = pictures._camera(B(*cam), B(*look), lens=lens)
    c.data.clip_start = 0.2
    pictures._render(os.path.join(out, f'{name}.png'), 1280, 800)
    bpy.data.objects.remove(c)
