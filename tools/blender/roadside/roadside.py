"""roadside: the roadside kit's base models (freeway set A, street set B), built from code.

  blender -b --factory-startup -P tools/blender/roadside/roadside.py -- [--out dir] [--no-render]

Rebuilds everything from nothing into tools/blender/out/roadside/ (or --out):
  glb/<piece>.glb      one object per piece (lower-kebab-case name), metres, +Y up, extras = the piece's numbers
  stats.json           per piece: triangles, bounding box, materials, extras, bytes
  median-barrier-profile.json   the barrier's section (x across, y up), for code to extrude round bends
  roadside.blend       the pieces, for the detail pass
  sheet_a.png, sheet_b.png      contact sheets beside a 1.8 m person box and a 4.8 x 1.85 x 1.45 m car box
  scene_driver.png, scene_above.png   a 60 m three-lane freeway assembled from the pieces (scenes.py)
check_contract() reads every glb back and raises on a broken rule (origin, ground, axis, budget, sign faces).

The contract (for the detail and placing passes):
- Metres, +Y up; a piece stands on y = 0, except spans and mounted pieces (truss, panels), which sit at their real
  height above the ground origin and keep >= 5.3 m clear.
- Origin: on the ground at the centre of the base (free-standing), or at the centre of the START end of a module
  that repeats along the road; a module runs z = 0 -> -L (the direction of travel; heading 0 faces -Z).
- Readable faces point +Z. One object per piece. Materials from geo.SHARED only.
"""
import json
import os
import struct
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import freeway  # noqa: E402
import geo  # noqa: E402
import street  # noqa: E402

CLEAR = 5.3


class ContractError(Exception):
    pass


def build_all():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    out = {}
    for set_name, pieces in (('A', freeway.PIECES), ('B', street.PIECES)):
        for name, fn, budget in pieces:
            parts, extras = fn()
            smooth = extras.pop('smooth', 50)
            ob = geo.build(name, parts, dict(extras, set=set_name, budget=budget), smooth)
            out[name] = ob
    return out


def export(ob, path):
    for o in bpy.context.scene.objects:
        o.select_set(o is ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
        export_extras=True, export_cameras=False, export_lights=False, export_tangents=False,
        export_normals=True, export_materials='EXPORT')


# ---------------------------------------------------------------- reading a glb back
def read_glb(path):
    data = open(path, 'rb').read()
    n = struct.unpack_from('<I', data, 12)[0]
    js = json.loads(data[20:20 + n])
    binary = data[20 + n + 8:]

    def accessor(i):
        a = js['accessors'][i]
        bv = js['bufferViews'][a['bufferView']]
        width = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]
        fmt = {5126: 'f', 5123: 'H', 5125: 'I', 5121: 'B'}[a['componentType']]
        size = struct.calcsize(fmt)
        stride = bv.get('byteStride', size * width)
        off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        return [struct.unpack_from('<' + fmt * width, binary, off + k * stride) for k in range(a['count'])]
    return js, accessor


def check_contract(path, name, budget):
    js, acc = read_glb(path)
    bad = []
    nodes = js['nodes']
    roots = js['scenes'][js.get('scene', 0)]['nodes']
    if len(roots) != 1 or len(nodes) != 1:
        bad.append(f'expected one node, found {len(nodes)}')
    nd = nodes[roots[0]]
    if nd.get('name') != name:
        bad.append(f'node named {nd.get("name")!r}, expected {name!r}')
    if any(k in nd for k in ('translation', 'rotation', 'scale', 'matrix')):
        bad.append('node has a transform: the origin must be the object origin, unrotated')
    ex = nd.get('extras', {})
    kind = ex.get('kind')
    pos, tris, mats, face_normals, face_uvs = [], 0, set(), [], []
    for p in js['meshes'][nd['mesh']]['primitives']:
        v = acc(p['attributes']['POSITION'])
        pos += v
        tris += len(acc(p['indices'])) // 3
        m = js['materials'][p['material']]['name']
        mats.add(m)
        if m == 'SignFace':
            face_normals += acc(p['attributes']['NORMAL'])
            face_uvs += acc(p['attributes']['TEXCOORD_0'])
    lo = [min(c[i] for c in pos) for i in range(3)]
    hi = [max(c[i] for c in pos) for i in range(3)]
    if tris > budget:
        bad.append(f'{tris} triangles, budget {budget}')
    if not mats <= set(geo.SHARED):
        bad.append(f'materials outside the shared list: {sorted(mats - set(geo.SHARED))}')
    if abs(hi[1] - ex.get('H', -1)) > 0.02:
        bad.append(f'height {hi[1]:.3f} (y) differs from extras H {ex.get("H")}: is +Y up?')
    if kind in ('free', 'module'):
        if abs(lo[1]) > 1e-3:
            bad.append(f'lowest point y = {lo[1]:.4f}: it must stand on y = 0')
        g = [c for c in pos if c[1] < 0.02]
        gx = (min(c[0] for c in g) + max(c[0] for c in g)) / 2
        gz = (min(c[2] for c in g) + max(c[2] for c in g)) / 2
        if abs(gx) > 0.01:
            bad.append(f'base centred at x = {gx:.3f}, expected 0')
        if kind == 'free' and abs(gz) > 0.01:
            bad.append(f'base centred at z = {gz:.3f}, expected 0')
    elif kind in ('span', 'mounted'):
        if lo[1] < CLEAR:
            bad.append(f'lowest point {lo[1]:.2f} m: less than {CLEAR} m clear over the road')
        if abs(lo[0] + hi[0]) > 0.01:
            bad.append('not centred on x = 0')
    else:
        bad.append(f'unknown kind {kind!r}')
    if kind in ('module', 'span'):
        L = ex.get('L', 0)
        if abs(hi[2]) > 1e-3 or abs(lo[2] + L) > 1e-3:
            bad.append(f'z runs {hi[2]:.3f} .. {lo[2]:.3f}, expected 0 .. {-L}')
    if face_normals:
        if min(n[2] for n in face_normals) < 0.999:
            bad.append('a SignFace face does not point +Z')
        us, vs = [t[0] for t in face_uvs], [t[1] for t in face_uvs]
        if min(us) < -1e-4 or max(us) > 1 + 1e-4 or min(vs) < -1e-4 or max(vs) > 1 + 1e-4 or max(us) - min(us) < 0.999:
            bad.append('SignFace UVs do not span 0..1')
    if bad:
        raise ContractError(f'{name}:\n  - ' + '\n  - '.join(bad))
    return dict(triangles=tris, bbox={'min': [round(v, 4) for v in lo], 'max': [round(v, 4) for v in hi]},
                materials=sorted(mats), extras=ex, bytes=os.path.getsize(path))


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    out = os.path.join(HERE, '..', 'out', 'roadside')
    if '--out' in argv:
        out = argv[argv.index('--out') + 1]
    out = os.path.abspath(out)
    os.makedirs(os.path.join(out, 'glb'), exist_ok=True)
    for f in os.listdir(os.path.join(out, 'glb')):
        os.remove(os.path.join(out, 'glb', f))
    pieces = build_all()
    stats, errors = {}, []
    for name, ob in pieces.items():
        path = os.path.join(out, 'glb', name + '.glb')
        export(ob, path)
        try:
            stats[name] = check_contract(path, name, ob['budget'])
        except ContractError as e:
            errors.append(str(e))
    with open(os.path.join(out, 'stats.json'), 'w') as f:
        json.dump(stats, f, indent=1)
    with open(os.path.join(out, 'median-barrier-profile.json'), 'w') as f:
        json.dump({'units': 'm', 'x': 'across the barrier, centre 0', 'y': 'up from the ground',
                   'points': freeway.NJ, 'module_length': freeway.BARRIER_L}, f, indent=1)
    for name, s in stats.items():
        print(f'{name:24s} {s["triangles"]:5d} tris  {s["bytes"]:7d} B  size '
              + ' x '.join(f'{b - a:.2f}' for a, b in zip(s['bbox']['min'], s['bbox']['max'])))
    if errors:
        raise ContractError('roadside contract broken:\n' + '\n'.join(errors))
    print('check_contract: all', len(stats), 'pieces pass')
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, 'roadside.blend'), compress=True)
    if '--no-render' not in argv:
        import scenes
        scenes.render_all(pieces, out)


if __name__ == '__main__':
    main()
