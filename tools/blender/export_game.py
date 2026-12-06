"""export_game: the game files of a built car, for the engine's loader (src/world/VehicleModel.js).

  blender -b tools/blender/out/<car>/<car>.blend -P tools/blender/export_game.py [-- --car <type>]

<type> is the vehicle type the engine registers (loadVehicleModel(type)); without --car, the .blend's file name. One
Blender script may build several types (variants of one body): a .blend per variant, or one .blend holding several
root nodes, each named as its type; only the subtree of the root named <type> is exported (or the only root).
Writes samples/public/vehicles/<type>/:
  hero.glb  the car as modelled (the contract in tools/blender/README.md; at most 60,000 triangles)
  mid.glb   no interior, every part decimated to a total of at most 10,000 triangles; still the four wheel nodes
  far.glb   no interior, decimated to at most 1,500 triangles and joined into ONE mesh (wheels included)
In hero.glb a rear wheel part identical to the front one on its side shares its mesh (it is stored once). Each file
keeps the root node and its extras (the measured L, W, H, WB, track, wheelR, ohF), so every level carries
the car's measurements. The interior is every object whose name contains "interior". Decimation is Blender's
collapse decimator per object at one shared ratio (so small parts keep their share and the wheels stay round
enough), applied twice if the first pass lands over the budget; the plates (any object with the `License` material) are
kept whole, and each right wheel part is then its left twin mirrored (two separate collapses leave one side out of
round); it keeps UV layers (the plates' and a `Livery`
material's UVs reach every level; joining the far mesh gives parts without UVs a zero layer).
Each file is checked as Blender wrote it, then meshopt-compressed in place by gltfpack (the `gltfpack` dev dependency,
GLTFPACK below): positions and UVs stay float, normals 8 bit (the engine packs them to 8 bit anyway), every node name,
material, extras and vertex attribute kept (-kv: gltfpack would drop the UVs of untextured materials, the plates' and
the livery's), no simplification. About a third of the plain size; three's MeshoptDecoder (VehicleModel.js) reads it.
"""
import os
import re
import subprocess
import sys

import bpy
from mathutils import Matrix

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import export  # noqa: E402

REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
GLTFPACK = ['node', os.path.join(REPO, 'node_modules', 'gltfpack', 'cli.js'), '-cc', '-kn', '-km', '-ke', '-kv', '-vpf', '-vtf']
LEVELS = (('mid', 10000), ('far', 1500))


def meshes():
    return [o for o in bpy.context.scene.objects if o.type == 'MESH']


def tris(ob):
    me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    me.calc_loop_triangles()
    n = len(me.loop_triangles)
    ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh_clear()
    return n


def apply_ratio(obs, ratio):
    """Collapse-decimate every object at `ratio` and bake the result into its mesh."""
    dg = bpy.context.evaluated_depsgraph_get()
    for ob in obs:
        mod = ob.modifiers.new('game_lod', 'DECIMATE')
        mod.decimate_type = 'COLLAPSE'
        mod.ratio = ratio
        mod.use_collapse_triangulate = True
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    for ob in obs:
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        me.validate()
        ob.modifiers.clear()
        ob.data = me


def share_wheels():
    """A rear wheel part identical to the front one on its side uses the front's mesh (stored once in the file)."""
    obs = {o.name: o for o in meshes()}
    for name, ob in obs.items():
        if not name.startswith('WheelRear'):
            continue
        twin = obs.get(name.replace('WheelRear', 'WheelFront', 1))
        if twin and twin.data is not ob.data and len(twin.data.vertices) == len(ob.data.vertices) and all(
                (a.co - b.co).length < 1e-6 for a, b in zip(twin.data.vertices, ob.data.vertices)):
            ob.data = twin.data


def mirror_wheels():
    """Each right wheel part becomes its left twin mirrored, as lib/wheel.py built it: collapsing the two sides on their
    own leaves one side out of round."""
    obs = {o.name: o for o in meshes()}
    for name, ob in obs.items():
        twin = obs.get(re.sub(r'^(Wheel(?:Front|Rear))R', r'\1L', name))
        if twin is None or twin is ob:
            continue
        me = twin.data.copy()
        me.transform(Matrix.Scale(-1, 4, (1, 0, 0)))
        me.flip_normals()
        ob.data = me


def decimate(budget):
    for ob in [o for o in meshes() if 'interior' in o.name.lower()]:
        bpy.data.objects.remove(ob)
    obs = meshes()
    total = sum(tris(o) for o in obs)
    for _ in range(3):
        if total <= budget:
            break
        apply_ratio([o for o in obs if 'License' not in o.data.materials], budget * 0.97 / total)
        mirror_wheels()
        total = sum(tris(o) for o in obs)
    return total


def join_all(root):
    """Every mesh into one object under the root (world positions kept); the wheel empties go."""
    obs = meshes()
    target = max(obs, key=tris)
    with bpy.context.temp_override(active_object=target, selected_editable_objects=obs, selected_objects=obs):
        bpy.ops.object.join()
    mw = target.matrix_world.copy()
    target.parent = root
    target.matrix_world = mw
    target.name = root.name + '_far'
    for ob in [o for o in bpy.context.scene.objects if o.type == 'EMPTY' and o is not root]:
        bpy.data.objects.remove(ob)


def isolate(car):
    """Keep only the root of this type and its subtree; returns the root."""
    roots = [o for o in bpy.context.scene.objects if o.parent is None and 'WB' in o.keys()]
    root = next((o for o in roots if o.name == car), roots[0] if len(roots) == 1 else None)
    if root is None:
        raise SystemExit(f'export_game: no root named {car} among {[o.name for o in roots]}')
    keep = {root, *root.children_recursive}
    for ob in [o for o in bpy.context.scene.objects if o not in keep]:
        bpy.data.objects.remove(ob)
    return root


def compress(path):
    """Meshopt-compress a .glb in place (GLTFPACK); returns its size before."""
    before = os.path.getsize(path)
    subprocess.run(GLTFPACK + ['-i', path, '-o', path], check=True)
    return before


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    blend = bpy.data.filepath
    car = argv[argv.index('--car') + 1] if '--car' in argv else os.path.splitext(os.path.basename(blend))[0]
    out = os.path.join(REPO, 'samples', 'public', 'vehicles', car)
    os.makedirs(out, exist_ok=True)
    isolate(car)
    share_wheels()
    hero = export.export_glb(os.path.join(out, 'hero.glb'))
    export.check_contract(hero)
    report = {'hero': (export.read_glb(hero)['triangles'], compress(hero))}
    for level, budget in LEVELS:
        bpy.ops.wm.open_mainfile(filepath=blend)
        root = isolate(car)
        decimate(budget)
        if level == 'far':
            join_all(root)
        path = export.export_glb(os.path.join(out, level + '.glb'))
        g = export.read_glb(path)
        assert g['triangles'] <= budget, f'{level}: {g["triangles"]} triangles, budget {budget}'
        assert all(k in g['root_extras'] for k in export.EXTRAS), f'{level}: root extras lost'
        if level == 'mid':
            export.check_contract(path, tri_min=0, tri_max=budget)
        else:
            assert len(g['mesh_nodes']) == 1, f'far: {len(g["mesh_nodes"])} meshes, expected one'
        report[level] = (g['triangles'], compress(path))
    total = sum(b for _, b in report.values())
    packed = sum(os.path.getsize(os.path.join(out, k + '.glb')) for k in report)
    for k, (t, b) in report.items():
        print(f'{car} {k}: {t} triangles, {b} bytes plain, {os.path.getsize(os.path.join(out, k + ".glb"))} compressed')
    print(f'{car}: {total} bytes plain, {packed} compressed -> {out}')


if __name__ == '__main__':
    main()
