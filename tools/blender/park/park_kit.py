"""park_kit: the props of a park corner (a lamp post, a bench, a timber fence, stones, a litter bin, a fingerpost, mushrooms,
leaves), built from code. README.md beside this file is the contract.

  python tools/blender/park/park_kit.py [--out dir] [--pictures dir] [--only lantern,bench] [--views name,name]
  (a Python with the `bpy` module, or: blender -b --factory-startup -P tools/blender/park/park_kit.py -- [the same])

Paints the sheet (park_sheet.py), builds every piece near and _mid (iron.py, wood.py, nature.py), bakes the wear into the vertex
colours, writes samples/public/park/kit.glb (meshopt, gltfpack), reads it back and checks the contract (a broken rule fails
the command). --out keeps the working files (default: tools/blender/out/park); --only builds some pieces and writes the
packed file to <out>/packed; --pictures renders the previews there (views.py).
"""
import json
import os
import shutil
import struct
import subprocess
import sys

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bpy  # noqa: E402
import numpy as np  # noqa: E402

import shapes  # noqa: E402
import geo  # noqa: E402
import park_sheet as sheet  # noqa: E402
import iron, wood, nature  # noqa: E402,F401,E401  (register the pieces)

REPO = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
PUBLIC = os.path.join(REPO, 'samples', 'public', 'park')
GLTFPACK = ['node', os.environ.get('GLTFPACK') or os.path.join(REPO, 'node_modules', 'gltfpack', 'cli.js'),
            '-cc', '-kn', '-km', '-ke', '-vpf', '-vtf', '-vn', '8', '-vc', '8']
DOWNLOAD = 900_000
SEED = 1887


def materials(paths):
    """The kit's materials: the sheet's pictures on the timber, stone and leaves, plain values elsewhere. The vertex colours
    are written beside them (COLOR_0) and multiply the base colour, as glTF has it."""
    img = {}
    for k, path in paths.items():
        img[k] = bpy.data.images.load(path)
        img[k].name = 'park_' + k
        if k == 'nor':
            img[k].colorspace_settings.name = 'Non-Color'
    for name, (col, rough, metal, ex) in shapes.MATERIALS.items():
        m = bpy.data.materials.new(name)
        m.use_backface_culling = not ex.get('double')
        nt = m.node_tree
        b = nt.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (*col, 1)
        b.inputs['Roughness'].default_value, b.inputs['Metallic'].default_value = rough, metal
        if 'sheet' in ex:
            t = nt.nodes.new('ShaderNodeTexImage')
            t.image = img['diff']
            nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
            t = nt.nodes.new('ShaderNodeTexImage')
            t.image = img['nor']
            nm = nt.nodes.new('ShaderNodeNormalMap')
            nm.inputs['Strength'].default_value = ex['sheet']
            nt.links.new(t.outputs['Color'], nm.inputs['Color'])
            nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
        if 'alpha' in ex:
            b.inputs['Alpha'].default_value = ex['alpha']
            m.surface_render_method = 'BLENDED'
        if 'emit' in ex:
            b.inputs['Emission Color'].default_value = (*col, 1)
            b.inputs['Emission Strength'].default_value = ex['emit']


def make(spec, lod, index):
    """One piece at one level as a Blender object."""
    P = shapes.Parts(lod, SEED * 100 + index)
    spec['fn'](P)
    for i, (idx, surf, uv, sm) in enumerate(P.faces):
        P.cols.setdefault(i, [(1.0, 1.0, 1.0)] * len(idx))
        if geo.REGIONS[surf].mat not in shapes.SHEETED:
            P.faces[i] = (idx, surf, [(0.0, 0.0)] * len(idx), sm)
    lo = [round(min(v[k] for v in P.verts), 4) for k in range(3)]
    hi = [round(max(v[k] for v in P.verts), 4) for k in range(3)]
    ex = {k: v for k, v in spec['meta'].items() if k not in ('reach', 'weighted')}
    ob = geo.build(spec['name'] + ('' if lod == 'near' else '_mid'), P, dict(ex, kind=spec['kind'], min=lo, max=hi), 45)
    if P.alpha:                                       # the panes' own alpha (geo.build writes 1)
        me = ob.data
        col = me.color_attributes['Color']
        panes = [p for p in me.polygons if me.materials[p.material_index].name == shapes.GLASS]
        assert len(panes) == len(P.alpha), f'{ob.name}: a pane was dissolved'
        for poly, (_, a) in zip(panes, sorted(P.alpha.items())):
            for li, k in zip(poly.loop_indices, a):
                c = col.data[li].color
                col.data[li].color = (*c[:3], k)
    return shapes.finish(ob, spec, lod)


def export(objects, path):
    for o in bpy.context.scene.objects:
        o.select_set(o in objects)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
                              export_extras=True, export_cameras=False, export_lights=False, export_tangents=False, export_normals=True,
                              export_materials='EXPORT', export_image_format='AUTO', export_vertex_color='ACTIVE')


def read_glb(path):
    """The JSON of a .glb."""
    data = open(path, 'rb').read()
    n = struct.unpack_from('<I', data, 12)[0]
    return json.loads(data[20:20 + n]), data[20 + n:]


def flatten(path):
    """gltfpack hangs a shared primitive under its nodes as an unnamed child; every piece becomes one node with one mesh."""
    js, rest = read_glb(path)
    nodes = js['nodes']
    for nd in nodes:
        kids = nd.pop('children', [])
        if kids:
            assert not any(k in nodes[c] for c in kids for k in ('translation', 'rotation', 'scale', 'matrix', 'children')), nd.get('name')
            prims = [dict(p) for m in ([nd['mesh']] if 'mesh' in nd else []) + [nodes[c]['mesh'] for c in kids] for p in js['meshes'][m]['primitives']]
            js['meshes'].append(dict(name=nd.get('name'), primitives=prims))
            nd['mesh'] = len(js['meshes']) - 1
    keep = [i for i, nd in enumerate(nodes) if 'name' in nd]
    js['nodes'] = [nodes[i] for i in keep]
    for sc in js['scenes']:
        sc['nodes'] = [keep.index(i) for i in sc['nodes'] if i in keep]
    used = sorted({nd['mesh'] for nd in js['nodes']})
    js['meshes'] = [js['meshes'][m] for m in used]
    for nd in js['nodes']:
        nd['mesh'] = used.index(nd['mesh'])
    body = json.dumps(js, separators=(',', ':')).encode()
    body += b' ' * (-len(body) % 4)
    with open(path, 'wb') as f:
        f.write(b'glTF' + struct.pack('<III', 2, 20 + len(body) + len(rest), len(body)) + b'JSON' + body + rest)


def check(path, specs):
    """Reads the packed file back; raises on a broken rule; per node its triangles, box, materials."""
    js, _ = read_glb(path)
    want = {s['name']: s['near'] for s in specs} | {s['name'] + '_mid': s['mid'] for s in specs if s['mid']}
    rows, bad = {}, []
    nodes = {nd.get('name'): nd for nd in js['nodes']}
    if set(nodes) != set(want):
        bad.append(f'nodes: missing {sorted(set(want) - set(nodes))}, unexpected {sorted(set(nodes) - set(want))}')
    for name, nd in nodes.items():
        if any(k in nd for k in ('translation', 'rotation', 'scale', 'matrix', 'children')):
            bad.append(f'{name}: has a transform or children')
        lo, hi, tris, mats = [9] * 3, [-9] * 3, 0, set()
        for p in js['meshes'][nd['mesh']]['primitives']:
            a = js['accessors'][p['attributes']['POSITION']]
            lo, hi = [min(x, y) for x, y in zip(lo, a['min'])], [max(x, y) for x, y in zip(hi, a['max'])]
            tris += js['accessors'][p['indices']]['count'] // 3
            m = js['materials'][p['material']]['name']
            mats.add(m)
            need = {'POSITION', 'NORMAL', 'COLOR_0'} | ({'TEXCOORD_0'} if m in shapes.SHEETED else set())
            if not need <= set(p['attributes']):
                bad.append(f'{name}: {m} lacks {need - set(p["attributes"])}')
        if tris > want.get(name, 0):
            bad.append(f'{name}: {tris} triangles, budget {want.get(name)}')
        unit = nd.get('extras', {}).get('kind') == 'unit'
        if not unit and abs(lo[1]) > 0.004:
            bad.append(f'{name}: lowest point y = {lo[1]:.4f}')
        if unit and (abs(lo[0]) > 1e-4 or abs(hi[0] - 1) > 1e-4):
            bad.append(f'{name}: x runs {lo[0]:.4f} .. {hi[0]:.4f}')
        rows[name] = dict(triangles=tris, min=[round(v, 3) for v in lo], max=[round(v, 3) for v in hi], materials=sorted(mats))
    size = os.path.getsize(path)
    if size > DOWNLOAD:
        bad.append(f'{size} bytes, budget {DOWNLOAD}')
    if bad:
        raise SystemExit('park kit contract broken:\n' + '\n'.join(bad))
    return rows, size


def write_readme(rows, size):
    path = os.path.join(HERE, 'README.md')
    if not os.path.exists(path):
        return
    text = open(path).read()
    out = ['| Node | Triangles near / mid | Budget | Size W x H x D (m) | Materials |', '|---|---|---|---|---|']
    for s in shapes.PIECES:
        r, m = rows[s['name']], rows.get(s['name'] + '_mid')
        out.append(f"| `{s['name']}` | {r['triangles']} / {m['triangles'] if m else '-'} | {s['near']} / {s['mid'] or '-'} | "
                   f"{' x '.join(f'{b - a:.2f}' for a, b in zip(r['min'], r['max']))} | {', '.join(x.replace('Park ', '') for x in r['materials'])} |")
    a, b = '<!-- pieces -->', '<!-- /pieces -->'
    body = '\n'.join(out) + f'\n\n`kit.glb`: {size:,} bytes, the sheet\'s two pictures included.'
    open(path, 'w').write(text[:text.index(a) + len(a)] + '\n' + body + '\n' + text[text.index(b):])


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    arg = lambda k, d=None: argv[argv.index(k) + 1] if k in argv else d
    out = os.path.abspath(arg('--out', os.path.join(HERE, '..', 'out', 'park')))
    os.makedirs(out, exist_ok=True)
    only = arg('--only')
    specs = [s for s in shapes.PIECES if not only or s['name'] in only.split(',')]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    materials(sheet.save(out))
    made = {}
    for s in specs:
        i = shapes.PIECES.index(s)
        for lod in ('near', 'mid'):
            if s[lod]:
                ob = make(s, lod, i)
                made[ob.name] = ob
    raw = os.path.join(out, 'kit.glb')
    export(list(made.values()), raw)
    dest = PUBLIC if not only else os.path.join(out, 'packed')
    os.makedirs(dest, exist_ok=True)
    packed = shutil.copy(raw, os.path.join(out, 'packing.glb'))
    subprocess.run(GLTFPACK + ['-i', packed, '-o', packed], check=True)
    flatten(packed)
    rows, size = check(packed, specs)
    shutil.move(packed, os.path.join(dest, 'kit.glb'))
    for name, r in rows.items():
        print(f"{name:16s}{r['triangles']:6d}  {r['min']} {r['max']}  {', '.join(r['materials'])}")
    print(f'{os.path.join(dest, "kit.glb")}: {size} bytes ({os.path.getsize(raw)} plain)')
    if not only:
        write_readme(rows, size)
    if arg('--pictures'):
        import views
        views.render(made, os.path.abspath(arg('--pictures')), arg('--views'))


if __name__ == '__main__':
    main()
