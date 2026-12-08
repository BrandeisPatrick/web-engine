"""street_kit: the street kit (lamps, signals, signs, kerbside furniture, frontage, utility, service, boundaries,
parking and city pieces), built from code at its levels of detail. tools/blender/street/README.md is the contract.

  blender -b --factory-startup -P tools/blender/street/street_kit.py -- [--out dir] [--no-render] [--only fam,fam]

Rebuilds everything from nothing; a broken contract rule (levels.py's among them) fails the command (exit code 1).
  samples/public/street/kit-near.glb  the 'near' level, nodes <piece> (meshopt, gltfpack)
  samples/public/street/kit.glb       'mid' and 'far' levels, nodes <piece>_mid and <piece>_far
  tools/blender/out/street/        (or --out)
    kit-near.glb, kit.glb          as Blender wrote them (what check_contract reads); contract.txt
    stats.json                     per piece: triangles, bounding box, materials per level; file sizes
    street.blend
  pictures (--pictures dir, default the out folder): sheet_<family>.png (every piece at near, mid and far beside a
    1.8 m figure), scene_driver.png and scene_above.png (sheets.py, the near level)
The near and mid levels get their wear baked into the vertex colours (wear.py) and face-area weighted normals (big
faces stay flat, the chamfers between them shade round).
"""
import json
import os
import shutil
import struct
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import kit  # noqa: E402
import poles, furniture, service, city  # noqa: E402,F401  (registers the pieces)
import export_game  # noqa: E402
import geo  # noqa: E402
import wear  # noqa: E402
import levels as matching  # noqa: E402  (levels that match)

PUBLIC = os.path.join(export_game.REPO, 'samples', 'public', 'street')
LEVELS = ('near', 'mid', 'far')
FILES = {'kit-near.glb': ('near',), 'kit.glb': ('mid', 'far')}
DOWNLOAD = 1_500_000
FAMILIES = ('lighting', 'signals', 'signs', 'utility', 'kerbside', 'frontage', 'service', 'boundaries', 'parking',
            'city')
TOL = 0.003
NEAR_TOL = 0.03                                   # the near level stays within 3 cm of the mid level's box
DIAMOND = 0.0707                                  # one chain-link diamond (Street Wire uv unit), as roadside's chainlink.png


class ContractError(Exception):
    pass


def node_name(name, lod):
    return name if lod == 'near' else f'{name}_{lod}'


def budget(spec, lod):
    return spec['near'] if lod == 'near' else spec['budget'][LEVELS.index(lod) - 1]


def wire_uv(pts):
    """Street Wire: u along the card's horizontal, v up, one unit per chain-link diamond."""
    a, b, c = pts[0], pts[1], pts[2]
    n = (b - a).cross(c - b)
    h = n.cross(geo.Vector((0, 1, 0)))
    h = h.normalized() if h.length > 1e-9 else geo.Vector((1, 0, 0))
    return [(p.dot(h) / DIAMOND, p.y / DIAMOND) for p in pts]


def make(spec, lod, extras=None):
    """One piece at one level: a Blender object (None when the level has nothing), and its extras (the mid level's;
    pass them for near and far)."""
    if lod == 'far' and not spec['budget'][1]:
        return None, extras                     # too small to matter past 80 m
    P = kit.Parts(lod)
    P.near = lod == 'near'
    spec['fn'](P)
    if not P.faces:
        return None, extras
    for i, (idx, surf, uv, sm) in enumerate(P.faces):
        P.cols.setdefault(i, [kit.default_colour(surf)] * len(idx))      # the material's colour unless tinted
        mat = kit.REGIONS[surf].mat
        if mat == 'Street Wire':
            P.faces[i] = (idx, surf, wire_uv([P.verts[k] for k in idx]), sm)
        elif mat != kit.SIGN:
            P.faces[i] = (idx, surf, [(0.0, 0.0)] * len(idx), sm)
    if extras is None:
        lo = [round(min(v[k] for v in P.verts), 4) for k in range(3)]
        hi = [round(max(v[k] for v in P.verts), 4) for k in range(3)]
        extras = dict(kind=spec['kind'], family=spec['family'], replaces=spec['replaces'], min=lo, max=hi,
                      **{k: v for k, v in spec['meta'].items() if not isinstance(v, str) or k in ('at', 'axis', 'city')})
    ob = geo.build(node_name(spec['name'], lod), P, {k: (list(v) if isinstance(v, tuple) else v)
                                                     for k, v in extras.items()}, 45)
    tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    if lod == 'far':
        if tris > budget(spec, lod):              # the far level: the builder's shapes, collapsed to the budget
            print(f'{spec["name"]}_far: {tris} triangles decimated to its budget {budget(spec, lod)}')
            m = ob.modifiers.new('far', 'DECIMATE')
            m.ratio = budget(spec, lod) / tris * 0.9
        return ob, extras
    wear.apply(ob, spec['kind'])
    m = ob.modifiers.new('weighted', 'WEIGHTED_NORMAL')
    m.mode, m.keep_sharp, m.weight = 'FACE_AREA', True, 50
    dg = bpy.context.evaluated_depsgraph_get()         # into the mesh itself: the pictures' instances share it
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    old = ob.data
    ob.modifiers.clear()
    ob.data = me
    bpy.data.meshes.remove(old)
    me.name = ob.name
    return ob, extras


def build_all(families):
    out = {}
    for spec in kit.PIECES:
        if spec['family'] not in families:
            continue
        mid, ex = make(spec, 'mid')
        near, _ = make(spec, 'near', ex)
        far, _ = make(spec, 'far', ex)
        matching.match(near, mid)                   # each level takes the near level's mean colour per material
        matching.match(near, far)
        out[spec['name']] = {'near': near, 'mid': mid, 'far': far, 'extras': ex}
    return out


def export(objects, path):
    for o in bpy.context.scene.objects:
        o.select_set(o in objects)
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
        export_extras=True, export_cameras=False, export_lights=False, export_tangents=False,
        export_normals=True, export_materials='EXPORT', export_image_format='NONE', export_vertex_color='ACTIVE')


# ---------------------------------------------------------------- reading the file back
def read_glb(path):
    data = open(path, 'rb').read()
    n = struct.unpack_from('<I', data, 12)[0]
    js = json.loads(data[20:20 + n])
    binary = data[20 + n + 8:]

    def accessor(i):
        a = js['accessors'][i]
        bv = js['bufferViews'][a['bufferView']]
        width = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        fmt = {5126: 'f', 5123: 'H', 5125: 'I', 5121: 'B'}[a['componentType']]
        size = struct.calcsize(fmt)
        stride = bv.get('byteStride', size * width)
        off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        return [struct.unpack_from('<' + fmt * width, binary, off + k * stride) for k in range(a['count'])]
    return js, accessor


def check_node(js, acc, nd, spec, lod):
    """The broken rules of one node, and its figures."""
    bad, ex = [], nd.get('extras', {})
    if not ex.get('min'):
        return ['no extras'], {}, None
    if any(k in nd for k in ('translation', 'rotation', 'scale', 'matrix', 'children')):
        bad.append('node has a transform or children')
    pos, tris, mats, sign = [], 0, set(), []
    for p in js['meshes'][nd['mesh']]['primitives']:
        pts = acc(p['attributes']['POSITION'])
        pos += pts
        tris += len(acc(p['indices'])) // 3
        m = js['materials'][p['material']]['name']
        mats.add(m)
        for a in ('TEXCOORD_0', 'COLOR_0', 'NORMAL'):
            if a not in p['attributes']:
                bad.append(f'{m}: no {a}')
        if m == kit.SIGN and 'TEXCOORD_0' in p['attributes']:
            sign += [(n, t) for n, t in zip(acc(p['attributes']['NORMAL']), acc(p['attributes']['TEXCOORD_0']))]
    lo = [min(c[i] for c in pos) for i in range(3)]
    hi = [max(c[i] for c in pos) for i in range(3)]
    if tris > budget(spec, lod):
        bad.append(f'{tris} triangles, budget {budget(spec, lod)}')
    if not mats <= set(kit.MATERIALS) | {kit.SIGN}:
        bad.append(f'materials outside the kit: {sorted(mats - set(kit.MATERIALS))}')
    if lod == 'mid' and any(abs(a - b) > TOL for a, b in zip(lo + hi, ex['min'] + ex['max'])):
        bad.append(f'extents {lo} {hi} differ from the extras: is +Y up?')
    for level, d, dh in (('far', 0.06, 0.05), ('near', NEAR_TOL, 0.03)):
        if lod == level and (any(a < b - d for a, b in zip(lo, ex['min'])) or any(a > b + d for a, b in zip(hi, ex['max']))
                             or abs(hi[1] - ex['max'][1]) > dh * max(1.0, ex['max'][1])):
            bad.append(f'{lod} extents {lo} {hi} leave the mid level\'s {ex["min"]} {ex["max"]}')
    kind = spec['kind']
    if kind in ('free', 'module') and abs(lo[1]) > TOL:
        bad.append(f'lowest point y = {lo[1]:.4f}: it must stand on y = 0')
    if kind == 'module' and (lo[0] < -0.1 or hi[0] > spec['meta']['L'] + 0.1 or hi[0] < spec['meta']['L'] - 0.1):
        bad.append(f'x runs {lo[0]:.3f} .. {hi[0]:.3f}, the module is 0 .. {spec["meta"]["L"]}')
    if kind == 'wall' and hi[2] > TOL:
        bad.append(f'z reaches {hi[2]:.3f}: a wall piece stays in z <= 0')
    if kind == 'unit':
        for ax in spec['meta']['axis']:
            i = 'xyz'.index(ax)
            span = (0.0, 1.0) if lo[i] > -0.1 else (-0.5, 0.5)
            if abs(lo[i] - span[0]) > TOL or abs(hi[i] - span[1]) > TOL:
                bad.append(f'{ax} runs {lo[i]:.3f} .. {hi[i]:.3f}, a unit piece runs {span[0]} .. {span[1]}')
    front = [t for n, t in sign if n[2] > 0.999]
    if sign and lod in ('near', 'mid'):
        us, vs = [t[0] for t in front], [t[1] for t in front]
        if not front or min(us) < -1e-3 or max(us) > 1.001 or min(vs) < -1e-3 or max(vs) > 1.001:
            if spec['name'] in ('signPlate', 'signPlateOctagon'):
                bad.append('SignFace front UVs do not lie in 0..1')
    return bad, dict(triangles=tris, bbox={'min': [round(v, 4) for v in lo], 'max': [round(v, 4) for v in hi]},
                     materials=sorted(mats)), matching.figures(js, acc, nd)


def check_contract(out, levels):
    """Reads every file of FILES back from `out` and checks every node; returns per piece its figures per level."""
    specs = {s['name']: s for s in kit.PIECES if s['name'] in levels}
    errors, stats, figs = [], {name: {} for name in specs}, {name: {} for name in specs}
    for fname, lods in FILES.items():
        js, acc = read_glb(os.path.join(out, fname))
        nodes = {nd.get('name'): nd for nd in js['nodes']}
        expect = {node_name(n, lod) for n, lv in levels.items() for lod in lods if lv[lod]}
        if set(nodes) != expect or len(js['scenes'][0]['nodes']) != len(nodes):
            errors.append(f'{fname} nodes: missing {sorted(expect - set(nodes))}, unexpected {sorted(set(nodes) - expect)}')
        for name, spec in specs.items():
            for lod in lods:
                nd = nodes.get(node_name(name, lod))
                if not nd:
                    if lod != 'far' or spec['budget'][1]:
                        errors.append(f'{node_name(name, lod)}: missing')
                    continue
                bad, fig, figs[name][lod] = check_node(js, acc, nd, spec, lod)
                stats[name][lod] = fig
                if bad:
                    errors.append(f'{node_name(name, lod)}:\n  - ' + '\n  - '.join(bad))
    for name, f in figs.items():                  # no piece changes colour or shape when its level switches
        for lod in ('mid', 'far'):
            if f.get('near') and f.get(lod):
                axis = specs[name]['meta'].get('axis', '') if specs[name]['kind'] == 'unit' else ''
                skip = ['left'] * ('x' in axis) + ['front'] * ('z' in axis)
                bad, stats[name][lod]['match'] = matching.compare(f['near'], f[lod], lod, skip)
                if bad:
                    errors.append(f'{node_name(name, lod)} against {name}:\n  - ' + '\n  - '.join(bad))
    with open(os.path.join(out, 'contract.txt'), 'w') as f:
        f.write('\n'.join(errors) or 'ok')
        f.write('\n\n' + '\n'.join(f'{n} ' + ' '.join(f"{k}={v['triangles']}" for k, v in s.items()) for n, s in stats.items()))
    if errors:
        raise ContractError('street kit contract broken:\n' + '\n'.join(errors))
    return stats


def flatten(path):
    """gltfpack shares a primitive that two pieces have alike and hangs it under the nodes as an unnamed child; put the
    children's primitives back into their node's own mesh, so every piece is one node with one mesh again."""
    data = open(path, 'rb').read()
    n = struct.unpack_from('<I', data, 12)[0]
    js, rest = json.loads(data[20:20 + n]), data[20 + n:]
    nodes, keep = js['nodes'], []
    for nd in nodes:
        kids = nd.pop('children', [])
        if not kids:
            continue
        if any(k in nodes[c] for c in kids for k in ('translation', 'rotation', 'scale', 'matrix', 'children')):
            raise ContractError(f'{nd.get("name")}: gltfpack moved a part')
        prims = [dict(p) for m in [nd['mesh']] + [nodes[c]['mesh'] for c in kids] for p in js['meshes'][m]['primitives']]
        js['meshes'].append(dict(name=nd.get('name'), primitives=prims))
        nd['mesh'] = len(js['meshes']) - 1
    drop = {i for i, nd in enumerate(nodes) if 'name' not in nd}
    index = {i: k for k, i in enumerate(i for i in range(len(nodes)) if i not in drop)}
    js['nodes'] = [nd for i, nd in enumerate(nodes) if i not in drop]
    for sc in js['scenes']:
        sc['nodes'] = [index[i] for i in sc['nodes'] if i in index]
    used = sorted({nd['mesh'] for nd in js['nodes']})
    js['meshes'] = [js['meshes'][m] for m in used]
    for nd in js['nodes']:
        nd['mesh'] = used.index(nd['mesh'])
    body = json.dumps(js, separators=(',', ':')).encode()
    body += b' ' * (-len(body) % 4)
    with open(path, 'wb') as f:
        f.write(b'glTF' + struct.pack('<III', 2, 20 + len(body) + len(rest), len(body)) + b'JSON' + body + rest)
    return js


def write_game(out, dest=PUBLIC):
    """The compressed game files in dest (a partial build: a scratch folder, to measure them); their sizes."""
    os.makedirs(dest, exist_ok=True)
    sizes = {}
    for fname in FILES:
        path = shutil.copy(os.path.join(out, fname), dest)
        names = {nd['name'] for nd in read_glb(path)[0]['nodes']}
        sizes[fname + ' (raw)'] = os.path.getsize(path)
        export_game.compress(path)
        js = flatten(path)
        packed = {nd.get('name') for nd in js['nodes'] if 'mesh' in nd}
        if packed != names or any(k in nd for nd in js['nodes'] for k in ('translation', 'rotation', 'scale', 'matrix')):
            raise ContractError(f'{fname}: gltfpack changed the nodes ({sorted(names ^ packed)})')
        sizes[fname] = os.path.getsize(path)
    total = sum(v for k, v in sizes.items() if '(raw)' not in k)
    if total > DOWNLOAD and dest == PUBLIC:
        raise ContractError(f'the kit is {total} bytes to download, budget {DOWNLOAD}: {sizes}')
    return dict(sizes, total=total)


def readme_table(stats):
    """The contract's piece table (README.md, between the markers)."""
    rows = ['| Piece | Replaces | Size W x H x D (m) | Kind, origin, facing | Tris near / mid / far | Near target | '
            'Materials | Placement |', '|---|---|---|---|---|---|---|---|']
    for fam in FAMILIES:
        for spec in (s for s in kit.PIECES if s['family'] == fam and s['name'] in stats):
            st, ex = stats[spec['name']], stats[spec['name']]['extras']
            size = ' x '.join(f'{b - a:.2f}' for a, b in zip(ex['min'], ex['max']))
            kind = {'free': 'free: on y = 0 at the base', 'module': f'module: 0 .. {spec["meta"].get("L")} along +X',
                    'wall': 'wall: origin on the wall face, z <= 0', 'unit': f'unit: scaled along {spec["meta"].get("axis")}',
                    'mounted': f'mounted: {spec["meta"].get("at", "")}'}[spec['kind']]
            mats = ', '.join(m.replace('Street ', '') for m in st['near']['materials'])
            far = st['far']['triangles'] if 'far' in st else '-'
            rows.append(f"| `{spec['name']}` | {spec['replaces'] if spec['replaces'] == 'new' else '`' + spec['replaces'] + '`'}"
                        f" | {size} | {kind} | {st['near']['triangles']} / {st['mid']['triangles']} / {far} | "
                        f"{spec['near']} | {mats} | {fam}; {spec['place']} |")
    return '\n'.join(rows)


# 100 m of one dressed downtown sidewalk (one block face and a signalised corner): piece -> how many
BLOCK = {'cobra': 3, 'mastPole': 1, 'mastArm': 1, 'sigHead': 3, 'pedPole': 1, 'pedHead': 3, 'signPost': 5,
         'signPlate': 5, 'signBracket': 5, 'signBladeBracket': 1, 'busStopPole': 1, 'shelter': 1, 'hydrant': 1,
         'trashCan': 2, 'bench': 2, 'bikeRackU': 3, 'newsBox': 2, 'mailbox': 1, 'meter': 12, 'payStation': 1,
         'planter': 2, 'pot': 3, 'aframe': 2, 'cafeSet': 2, 'treeGrate': 8, 'treeGuard': 3, 'cabinetTelecom': 1,
         'standpipe': 1, 'bollard': 4, 'wheeledBin': 2, 'rubbishBags': 1}


def block_cost(stats):
    """Triangles of BLOCK at near, mid and far (as built)."""
    near, mid, far = (sum(k * stats[n][lod]['triangles'] for n, k in BLOCK.items() if lod in stats[n])
                      for lod in LEVELS)
    rows = ', '.join(f'{k} {n}' for n, k in BLOCK.items())
    return (f'100 m of one dressed downtown sidewalk with a signalised corner ({sum(BLOCK.values())} pieces: {rows}):\n\n'
            f'| Level | Triangles |\n|---|---|\n| near | {near:,} |\n| mid | {mid:,} |\n| far | {far:,} |\n\n'
            f'Both sides of a street in a 100 m near ring double these: about {2 * near:,} triangles at near, '
            f'{2 * near / 3.5e6:.0%} of a desktop city view\'s 3.5 million, so the near ring\'s length is a real budget '
            f'choice for the placing code (Roadside.js draws its near level within 30 m). Batched as Roadside.js draws '
            f'its kit, the cost in draw calls is about one per material and level, not one per piece.')


def write_readme(stats):
    path = os.path.join(HERE, 'README.md')
    text = open(path).read()
    for a, b, body in (('<!-- pieces -->', '<!-- /pieces -->', readme_table(stats)),
                       ('<!-- cost -->', '<!-- /cost -->', block_cost(stats))):
        text = text[:text.index(a) + len(a)] + '\n' + body + '\n' + text[text.index(b):]
    open(path, 'w').write(text)


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    arg = lambda k, d=None: argv[argv.index(k) + 1] if k in argv else d
    out = os.path.abspath(arg('--out', os.path.join(HERE, '..', 'out', 'street')))
    os.makedirs(out, exist_ok=True)
    families = arg('--only', ','.join(FAMILIES)).split(',')
    only = arg('--pieces')
    if only:                                      # a few pieces by name (quick looks)
        keep = only.split(',')
        kit.PIECES[:] = [s for s in kit.PIECES if s['name'] in keep]
        families = sorted({s['family'] for s in kit.PIECES})
    bpy.ops.wm.read_factory_settings(use_empty=True)
    kit.materials()
    levels = build_all(families)
    for fname, lods in FILES.items():
        export([lv[k] for lv in levels.values() for k in lods if lv[k]], os.path.join(out, fname))
    stats = check_contract(out, levels)
    total = [0, 0, 0]
    for name, s in stats.items():
        s['extras'] = levels[name]['extras']
        t = [s[lod]['triangles'] if lod in s else 0 for lod in LEVELS]
        total = [a + b for a, b in zip(total, t)]
        print(f'{name:20s}' + ''.join(f'{v:7d}' for v in t) + '   ' +
              ' x '.join(f'{b - a:.2f}' for a, b in zip(s['extras']['min'], s['extras']['max'])))
    print(f'check_contract: all {len(stats)} pieces pass; triangles near {total[0]}, mid {total[1]}, far {total[2]}')
    full = len(families) == len(FAMILIES) and not only
    stats['files'] = write_game(out, PUBLIC if full else os.path.join(out, 'packed'))
    print('game files:', stats['files'], f"({stats['files']['kit-near.glb'] / max(1, total[0]):.1f} bytes a "
          f"near triangle)")
    if full:
        write_readme(stats)
    with open(os.path.join(out, 'stats.json'), 'w') as f:
        json.dump(stats, f, indent=1)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, 'street.blend'), compress=True)
    if '--no-render' in argv:
        return
    import sheets
    for lv in levels.values():
        for k in LEVELS:
            if lv[k]:
                lv[k].hide_render = True
    pics = arg('--pictures', out)
    os.makedirs(pics, exist_ok=True)
    if arg('--close'):                            # close-ups only: piece or piece@y0-y1, comma separated
        return sheets.close_pairs(levels, arg('--close').split(','), pics)
    sheets.family_sheets(levels, stats, families, pics)
    if full or '--scene' in argv:
        sheets.block_scene({n: lv['near'] for n, lv in levels.items()}, pics)


if __name__ == '__main__':
    try:
        main()
    except ContractError as e:                   # Blender exits 0 on an uncaught error: fail the command
        print(e, file=sys.stderr)
        sys.exit(1)
