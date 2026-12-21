"""level_views: a built car's three game levels from the views a driver has of another car.

  blender -b tools/blender/out/<car>/<car>.blend -P tools/blender/level_views.py -- --out <dir> [--car <type>]
      [--levels hero,mid,far] [--views chase7,rear34,front34,side,nose,tail,sw18,sw50] [--paint r,g,b] [--size 960x540]
      [--cabin 1]

Each level is made exactly as export_game.py makes it (the same isolate / build_mid / build_far steps, no file
written) and drawn as the engine draws it: at mid and far the windows are dark opaque glass and the clear lamp covers
are left out (src/world/VehicleModel.js), the paint takes --paint; --cabin 1 keeps the windows see-through below the
hero level too (the mid level's seat boxes, as an engine that blends the mid glass would show them). Views (Blender
frame: the car faces +Y):
  chase7   the chase camera: behind and above, 62 degrees, the car about 7 m ahead
  rear34, front34, side   a car being overtaken, an oncoming car, a car crossing at a junction (40 degrees)
  nose, tail   close on the lamps, the grille and the wheels (for the modeller: nearer than a driver gets)
  sw18     hero and mid at the distance the engine switches them (18 m), zoomed to the size a 3440 px screen shows
  sw50     mid and far at theirs (50 m)
Writes <dir>/<type>-<view>-<level>.png (EEVEE, grey studio).
"""
import math
import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import export_game  # noqa: E402
from lib import studio  # noqa: E402

# view: (camera offset from the car's middle in car terms (right, back, up), target (right, back, up), vertical fov)
VIEWS = {
    'chase7': ((0.0, 7.5, 2.3), (0.0, -6.0, 0.8), 62),
    'rear34': ((2.6, 5.6, 1.5), (0.0, 0.3, 0.7), 34),
    'front34': ((-2.8, -6.0, 1.3), (0.0, -0.2, 0.65), 34),
    'side': ((8.0, 0.0, 1.2), (0.0, 0.0, 0.7), 34),
    'nose': ((-1.7, -3.6, 1.2), (0.0, -1.6, 0.6), 30),
    'tail': ((1.7, 3.6, 1.3), (0.0, 1.6, 0.7), 30),
    'sw18': ((0.8, 20.3, 2.3), (0.0, 0.0, 0.7), 12),
    'sw50': ((1.5, 52.3, 2.6), (0.0, 0.0, 0.7), 4.6),
}
SWITCH = {'sw18': ('hero', 'mid'), 'sw50': ('mid', 'far')}


def engine_look(level, paint, cabin=False):
    """The materials as the engine's loader reads them at this level."""
    for m in bpy.data.materials:
        if not m.node_tree or 'Principled BSDF' not in m.node_tree.nodes:
            continue
        b = m.node_tree.nodes['Principled BSDF']
        if m.name.startswith(('Paint 1', 'Livery')):
            b.inputs['Base Color'].default_value = (*paint, 1)
        if level == 'hero':
            continue
        alpha = b.inputs['Alpha'].default_value
        c = b.inputs['Base Color'].default_value
        if 'Glass' in m.name:
            if cabin:
                continue
            b.inputs['Base Color'].default_value = (0.016, 0.019, 0.022, 1)
            b.inputs['Roughness'].default_value = 0.04
            b.inputs['Metallic'].default_value = 0.35
            b.inputs['Alpha'].default_value = 1
            m.surface_render_method = 'DITHERED'
        elif alpha < 0.999:
            red = c[0] > 4 * c[1] and c[0] > 0.05
            if red:
                b.inputs['Alpha'].default_value = 1
                m.surface_render_method = 'DITHERED'
            else:                                   # a clear cover: left out, the lamp shows
                b.inputs['Alpha'].default_value = 0


def level_scene(blend, car, level):
    bpy.ops.wm.open_mainfile(filepath=blend)
    root = export_game.isolate(car)
    if level == 'mid':
        export_game.build_mid(root)
    elif level == 'far':
        export_game.build_far(root)
    return root


def render(out, car, level, views, size):
    sc = bpy.context.scene
    objs = [o for o in sc.objects if o.type == 'MESH']
    lo, hi = studio._bounds(objs)
    cy = (lo.y + hi.y) / 2
    made = studio._studio()
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = size
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = 'PNG'
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    sc.eevee.taa_render_samples = 24
    for view in views:
        if view in SWITCH and level not in SWITCH[view]:
            continue
        (cx, cb, cz), (tx, tb, tz), fov = VIEWS[view]
        half = (hi.y - lo.y) / 2
        cb = cb + half if cb > 3 else cb - half if cb < -3 else cb
        cam_d = bpy.data.cameras.new('cam')
        cam = bpy.data.objects.new('cam', cam_d)
        sc.collection.objects.link(cam)
        cam_d.sensor_fit = 'VERTICAL'
        cam_d.angle_y = math.radians(fov)
        cam_d.clip_start, cam_d.clip_end = 0.1, 400
        cam.location = (cx, cy - cb, cz)
        cam.rotation_euler = (Vector((tx, cy - tb, tz)) - Vector(cam.location)).to_track_quat('-Z', 'Y').to_euler()
        sc.camera = cam
        sc.render.filepath = os.path.join(out, f'{car}-{view}-{level}.png')
        bpy.ops.render.render(write_still=True)
        bpy.data.objects.remove(cam)
    studio._remove(made)


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    opt = {argv[i][2:]: argv[i + 1] for i in range(0, len(argv) - 1, 2)}
    blend = bpy.data.filepath
    car = opt.get('car') or os.path.splitext(os.path.basename(blend))[0]
    out = os.path.abspath(opt.get('out', os.path.join(os.path.dirname(blend), 'levels')))
    os.makedirs(out, exist_ok=True)
    levels = opt.get('levels', 'hero,mid,far').split(',')
    views = opt.get('views', ','.join(VIEWS)).split(',')
    paint = tuple(float(v) for v in opt.get('paint', '0.05,0.16,0.38').split(','))
    size = tuple(int(v) for v in opt.get('size', '960x540').split('x'))
    for level in levels:
        level_scene(blend, car, level)
        engine_look(level, paint, opt.get('cabin') == '1')
        render(out, car, level, views, size)
        print('level_views', car, level, sum(export_game.tris(o) for o in export_game.meshes()), 'triangles')


if __name__ == '__main__':
    main()
