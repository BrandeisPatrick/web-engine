"""works_kit: the works kit (construction machines, sites and road works, and the city's events), built from code.
tools/blender/works/README.md is the contract.

  python tools/blender/works/works_kit.py -- [--out dir] [--only name,name] [--pictures dir]     (python with bpy)

  samples/public/works/kit.glb    both levels, nodes <piece> (near) and <piece>_far (meshopt, gltfpack)
  samples/public/works/lite.glb   the far level of the pieces phones draw
Every piece stands on y = 0 with its front to -Z, or hangs from its joint. A broken rule (a piece over its triangle
cap, a file over its download budget) fails the command.
"""
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import base  # noqa: E402
import machines, sites, events  # noqa: E401,E402,F401  (registers the pieces)
import bpy  # noqa: E402
import geo  # noqa: E402
import kit  # noqa: E402
import wear  # noqa: E402

REPO = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
PUBLIC = os.path.join(REPO, 'samples', 'public', 'works')
BUDGET = {'kit.glb': 2_400_000, 'lite.glb': 330_000}
SMOOTH = 45
OVER = []
NO_WEAR = {'rope', 'scaffoldNet', 'rotor', 'pigeon', 'pigeonWing', 'pad', 'dirtPile', 'trench', 'blimp', 'bunting'}


def make(sp, lod):
    P = kit.Parts(lod)
    P.near = lod == 'near'
    sp['fn'](P)
    if not P.faces:
        return None
    for i, (idx, surf, uv, sm) in enumerate(P.faces):
        P.cols.setdefault(i, [kit.default_colour(surf)] * len(idx))
        P.faces[i] = (idx, surf, [(0.0, 0.0)] * len(idx), sm)
    P.down.clear()
    ob = geo.build(sp['name'] + ('' if lod == 'near' else '_far'), P, {}, SMOOTH)
    tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    cap = sp['near' if lod == 'near' else 'far']
    if lod == 'far':
        if tris > cap:
            print(f'{sp["name"]}: far {tris} collapsed to {cap}')
            m = ob.modifiers.new('far', 'DECIMATE')
            m.ratio = cap / tris * 0.92
            apply(ob)
        return ob
    if tris > cap * 1.6:
        OVER.append(f'{sp["name"]}: {tris} triangles, cap {cap}')
    if sp['name'] not in NO_WEAR:
        wear.apply(ob, 'free' if sp['family'] != 'loose' else 'mounted')
    m = ob.modifiers.new('weighted', 'WEIGHTED_NORMAL')
    m.mode, m.keep_sharp, m.weight = 'FACE_AREA', True, 50
    apply(ob)
    return ob


def apply(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    old = ob.data
    ob.modifiers.clear()
    me.validate()
    ob.data = me
    bpy.data.meshes.remove(old)


def export(objects, path):
    for o in bpy.context.scene.objects:
        o.select_set(o in objects)
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_extras=True,
        export_cameras=False, export_lights=False, export_tangents=False, export_texcoords=False, export_normals=True,
        export_materials='EXPORT', export_image_format='NONE', export_vertex_color='ACTIVE')


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    arg = lambda k, d=None: argv[argv.index(k) + 1] if k in argv else d
    only = arg('--only')
    out = os.path.abspath(arg('--out', os.path.join(HERE, '..', 'out', 'works') if only else PUBLIC))
    os.makedirs(out, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    kit.materials()
    levels, total = {}, [0, 0, 0]
    for sp in base.PIECES:
        if only and sp['name'] not in only.split(','):
            continue
        near, far = make(sp, 'near'), make(sp, 'far') if sp['far'] else None
        ex = dict(family=sp['family'], **sp['meta'])
        co = [v.co for v in near.data.vertices]
        ex['min'] = [round(min(c.x for c in co), 3), round(min(c.z for c in co), 3), round(min(-c.y for c in co), 3)]
        ex['max'] = [round(max(c.x for c in co), 3), round(max(c.z for c in co), 3), round(max(-c.y for c in co), 3)]
        for ob in (near, far):
            if ob:
                for k, v in ex.items():
                    ob[k] = v
        levels[sp['name']] = (near, far, sp)
        t = [sum(len(p.vertices) - 2 for p in o.data.polygons) if o else 0 for o in (near, far)]
        total = [total[0] + t[0], total[1] + t[1], total[2] + (t[1] if sp['lite'] else 0)]
        print(f'{sp["name"]:14s}{t[0]:7d}{t[1]:6d}  {ex["min"]} {ex["max"]}')
    print(f'{len(levels)} pieces: near {total[0]}, far {total[1]}, lite {total[2]} triangles')
    files = {'kit.glb': [o for n, f, _ in levels.values() for o in (n, f) if o], 'lite.glb': [f for _, f, sp in levels.values() if f and sp['lite']]}
    for name, obs in files.items():
        if not obs:
            continue
        path = os.path.join(out, name)
        export(obs, path)
        raw = os.path.getsize(path)
        subprocess.run(['node', os.path.join(REPO, 'node_modules', 'gltfpack', 'cli.js'), '-kn', '-ke', '-km', '-cc', '-vpf', '-vp', '14', '-vn', '8', '-vc', '8', '-i', path, '-o', path], check=True)
        size = os.path.getsize(path)
        print(f'{name}: {raw} bytes raw, {size} packed')
        if size > BUDGET[name] and not only:
            raise SystemExit(f'{name}: {size} bytes, budget {BUDGET[name]}')
    if OVER:
        raise SystemExit('over their caps:\n' + '\n'.join(OVER))
    if arg('--pictures'):
        import works_sheet
        works_sheet.render(levels, arg('--pictures'))


if __name__ == '__main__':
    main()
