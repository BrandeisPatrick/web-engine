"""roadside: the roadside kit (freeway set A, street set B, corridor set C), built from code at three levels of detail on one
texture sheet.

  blender -b --factory-startup -P tools/blender/roadside/roadside.py -- [--out dir] [--no-render] [--views a,b]

Rebuilds everything from nothing.
  samples/public/roadside/     the game files
    kit-hero.glb               every piece's 'hero' level (within about 30 m), nodes named <piece>
    kit.glb                    'mid' (to about 120 m) and 'far' levels, nodes named <piece>.mid and <piece>.far
    sheet_diff.jpg, sheet_nor.jpg, sheet_arm.jpg    the sheet both files point at (sheet.py), beside them
  tools/blender/out/roadside/  (or --out)
    kit-hero.glb, kit.glb      as Blender wrote them, before compression (what check_contract reads)
    stats.json                 per piece: triangles, bounding box and materials at each level, extras; file sizes
    median-barrier-profile.json   the barrier's section (x across, y up), for code to extrude round bends
    roadside.blend, sheet_*.jpg
    scene_driver.png, scene_above.png, close_<view>.png, lods.png   (scenes.py; --views
                               renders only the named close-ups)

The contract (check_contract() reads the files back and raises on a broken rule):
- Metres, +Y up; a piece stands on y = 0, except spans and mounted pieces (truss, panels), which sit at their real
  height above the ground origin and keep >= 5.3 m clear.
- Origin: on the ground at the centre of the base (free-standing), or at the centre of the START end of a module
  that repeats along the road; a module runs z = 0 -> -L (the direction of travel; heading 0 faces -Z).
- Readable faces point +Z. One node per piece and level, at the origin, no transform, its numbers in its extras
  (the same at every level). The levels of a piece share origin and extents (EXTENT_TOL) and keep to their
  triangle budgets (the PIECES tables). A piece too small to see past 120 m has no 'far' node (budget 0).
- Four materials (geo.MATERIALS). `Roadside`: the sheet (base colour, normal, and occlusion / roughness / metal
  packed in one picture); uvs run past 0..1 along u where a strip repeats, so the sampler must repeat.
  `Reflector`: the sheet's colour, glowing. `SignFace`: a flat plate, uv 0..1 over the face, for the engine to
  paint. `Lamp`: the luminaire's lens, for the engine to light. The scene's extras list the sheet's regions.
- The game files are meshopt-compressed by gltfpack as the cars are (export_game.compress) and stay within
  DOWNLOAD bytes together with the sheet.
"""
import json
import os
import shutil
import struct
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.dirname(HERE)]
import corridor  # noqa: E402
import export_game  # noqa: E402
import freeway  # noqa: E402
import geo  # noqa: E402
import sheet  # noqa: E402
import street  # noqa: E402

PUBLIC = os.path.join(export_game.REPO, 'samples', 'public', 'roadside')
LEVELS = ('hero', 'mid', 'far')
FILES = {'kit-hero.glb': ('hero',), 'kit.glb': ('mid', 'far')}
PIECES = freeway.PIECES + street.PIECES + corridor.PIECES
CLEAR = 5.3
EXTENT_TOL = 0.03
DOWNLOAD = 1_500_000
GLTF_MATERIALS = {
    'Roadside': dict(pbrMetallicRoughness=dict(baseColorTexture={'index': 0}, metallicRoughnessTexture={'index': 2}),
                     normalTexture={'index': 1}, occlusionTexture={'index': 2}),
    'Reflector': dict(pbrMetallicRoughness=dict(baseColorTexture={'index': 0}, metallicFactor=0.0,
                                                roughnessFactor=geo.REFLECTOR['rough']),
                      emissiveTexture={'index': 0}, emissiveFactor=[geo.REFLECTOR['emit']] * 3),
    'SignFace': dict(pbrMetallicRoughness=dict(baseColorFactor=[*geo.SIGN_FACE['color'], 1.0], metallicFactor=0.0,
                                               roughnessFactor=geo.SIGN_FACE['rough'])),
    'Lamp': dict(pbrMetallicRoughness=dict(baseColorFactor=[*geo.LAMP['color'], 1.0], metallicFactor=0.0,
                                           roughnessFactor=geo.LAMP['rough']),
                 emissiveFactor=list(geo.LAMP['color']),
                 extensions={'KHR_materials_emissive_strength': {'emissiveStrength': geo.LAMP['emit']}}),
}


class ContractError(Exception):
    pass


def node_name(piece, lod):
    return piece if lod == 'hero' else f'{piece}.{lod}'


def build_all():
    """name -> {level: object}; a level a builder leaves out (nothing to see) is absent."""
    out = {}
    for set_name, pieces in (('A', freeway.PIECES), ('B', street.PIECES), ('C', corridor.PIECES)):
        for name, fn, budgets in pieces:
            out[name] = {}
            for lod, budget in zip(LEVELS, budgets):
                parts, extras = fn(lod)
                smooth = extras.pop('smooth', 50)
                if parts:
                    out[name][lod] = geo.build(node_name(name, lod), parts, dict(extras, set=set_name), smooth)
    return out


def export(objects, path):
    for o in bpy.context.scene.objects:
        o.select_set(o in objects)
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
        export_extras=True, export_cameras=False, export_lights=False, export_tangents=False,
        export_normals=True, export_materials='EXPORT', export_image_format='NONE', export_vertex_color='ACTIVE')


# ---------------------------------------------------------------- reading a glb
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
    return js, accessor, data[20 + n:]


def write_glb(path, js, rest):
    body = json.dumps(js, separators=(',', ':')).encode()
    body += b' ' * (-len(body) % 4)
    with open(path, 'wb') as f:
        f.write(b'glTF' + struct.pack('<III', 2, 20 + len(body) + len(rest), len(body)) + b'JSON' + body + rest)


def check_node(js, acc, nd, name, budget):
    """One piece at one level: (the broken rules, its figures)."""
    bad = []
    if any(k in nd for k in ('translation', 'rotation', 'scale', 'matrix', 'children')):
        bad.append('node has a transform or children: the origin must be the object origin, unrotated')
    ex = nd.get('extras', {})
    kind = ex.get('kind')
    pos, tris, mats, face_normals, face_uvs = [], 0, set(), [], []
    for p in js['meshes'][nd['mesh']]['primitives']:
        pos += acc(p['attributes']['POSITION'])
        tris += len(acc(p['indices'])) // 3
        m = js['materials'][p['material']]['name']
        mats.add(m)
        if 'TEXCOORD_0' not in p['attributes']:
            bad.append(f'{m} faces without uvs')
        elif m == 'SignFace':
            face_normals += acc(p['attributes']['NORMAL'])
            face_uvs += acc(p['attributes']['TEXCOORD_0'])
    lo = [min(c[i] for c in pos) for i in range(3)]
    hi = [max(c[i] for c in pos) for i in range(3)]
    if tris > budget:
        bad.append(f'{tris} triangles, budget {budget}')
    if not mats <= set(geo.MATERIALS):
        bad.append(f'materials outside the kit: {sorted(mats - set(geo.MATERIALS))}')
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
    return bad, dict(triangles=tris, bbox={'min': [round(v, 4) for v in lo], 'max': [round(v, 4) for v in hi]},
                     materials=sorted(mats)), ex


def check_contract(paths):
    """Reads the files Blender wrote: every piece at every level, then the levels against each other. Returns
    the figures per piece; raises ContractError listing every broken rule."""
    stats, errors = {name: {} for name, _, _ in PIECES}, []
    for path in paths:
        js, acc, _ = read_glb(path)
        nodes = {nd.get('name'): nd for nd in js['nodes']}
        expect = [(n, lod, b) for n, _, budgets in PIECES for lod, b in zip(LEVELS, budgets)
                  if lod in FILES[os.path.basename(path)]]
        extra = set(nodes) - {node_name(n, lod) for n, lod, b in expect if b}
        if extra or len(js['scenes'][js.get('scene', 0)]['nodes']) != len(nodes):
            errors.append(f'{os.path.basename(path)}: unexpected nodes {sorted(extra)} or a nested node')
        for name, lod, budget in expect:
            nd = nodes.get(node_name(name, lod))
            if not budget and not nd:
                continue                             # too small to see at this level: no node
            if not nd:
                errors.append(f'{node_name(name, lod)}: missing')
                continue
            bad, figures, ex = check_node(js, acc, nd, name, budget)
            if stats[name].setdefault('extras', ex) != ex:
                bad.append('extras differ from the other levels')
            stats[name][lod] = figures
            if bad:
                errors.append(f'{node_name(name, lod)}:\n  - ' + '\n  - '.join(bad))
    for name, s in stats.items():                    # the levels share origin and extents
        for lod in LEVELS[1:]:
            if 'hero' in s and lod in s:
                a, b = s['hero']['bbox'], s[lod]['bbox']
                off = max(abs(p - q) for k in ('min', 'max') for p, q in zip(a[k], b[k]))
                if off > EXTENT_TOL:
                    errors.append(f'{node_name(name, lod)}: extents {b} are {off:.3f} m off the hero level {a}')
    if errors:
        raise ContractError('roadside contract broken:\n' + '\n'.join(errors))
    return stats


# ---------------------------------------------------------------- the game files
def sheet_layout():
    """What the scene's extras say about the sheet: every region in pixels from the top left (glTF uv = pixels /
    size) and the metres its width and height stand for."""
    k = sheet.SCALE
    return dict(size=geo.S * k, uv='pixels / size, origin top left (glTF)', files=[f'sheet_{m}.jpg' for m in sheet.QUALITY],
                arm='R occlusion, G roughness, B metalness',
                regions={n: dict(px=[v * k for v in r.px], metres=[round(r.um, 4), round(r.vm, 4)], repeats_u=r.tile,
                                 material=r.mat) for n, r in geo.REGIONS.items() if r.mat in ('Roadside', 'Reflector')})


def write_game(out, sheets):
    """Compress the checked files into samples/public/roadside/, point their materials at the sheet beside them."""
    os.makedirs(PUBLIC, exist_ok=True)
    sizes = {}
    for path in sheets.values():
        shutil.copy(path, PUBLIC)
        sizes[os.path.basename(path)] = os.path.getsize(path)
    for fname in FILES:
        path = shutil.copy(os.path.join(out, fname), PUBLIC)
        names = {nd['name'] for nd in read_glb(path)[0]['nodes']}
        export_game.compress(path)
        js, _, rest = read_glb(path)
        packed = {nd.get('name') for nd in js['nodes'] if 'mesh' in nd}
        if packed != names or any(k in nd for nd in js['nodes'] for k in ('translation', 'rotation', 'scale', 'matrix')):
            raise ContractError(f'{fname}: gltfpack changed the nodes ({sorted(names ^ packed)})')
        js['samplers'] = [dict(magFilter=9729, minFilter=9987, wrapS=10497, wrapT=10497)]
        js['images'] = [{'uri': f'sheet_{m}.jpg'} for m in sheet.QUALITY]
        js['textures'] = [dict(sampler=0, source=i) for i in range(3)]
        js['materials'] = [dict(name=m['name'], **GLTF_MATERIALS[m['name']]) for m in js['materials']]
        js['extensionsUsed'] = sorted({*js.get('extensionsUsed', []), 'KHR_materials_emissive_strength'})
        js['scenes'][js.get('scene', 0)]['extras'] = dict(sheet=sheet_layout())
        write_glb(path, js, rest)
        sizes[fname] = os.path.getsize(path)
    total = sum(sizes.values())
    if total > DOWNLOAD:
        raise ContractError(f'the kit is {total} bytes to download, budget {DOWNLOAD}: {sizes}')
    return dict(sizes, total=total)


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    out = os.path.join(HERE, '..', 'out', 'roadside')
    if '--out' in argv:
        out = argv[argv.index('--out') + 1]
    out = os.path.abspath(out)
    os.makedirs(out, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sheets = sheet.paint(out)
    geo.materials(sheets)
    levels = build_all()
    for fname, lods in FILES.items():
        export([ob for lv in levels.values() for lod, ob in lv.items() if lod in lods], os.path.join(out, fname))
    for ob in bpy.context.scene.objects:
        ob.hide_render = True                        # the pictures show instances of them
    stats = check_contract([os.path.join(out, f) for f in FILES])
    for name, s in stats.items():
        size = ' x '.join(f'{b - a:.2f}' for a, b in zip(s['hero']['bbox']['min'], s['hero']['bbox']['max']))
        print(f'{name:22s}' + ''.join(f'{s[lod]["triangles"] if lod in s else "-":>7}' for lod in LEVELS) + f'   {size}')
    print('check_contract: all', len(stats), 'pieces pass at every level')
    stats['files'] = write_game(out, sheets)
    print('game files:', stats['files'])
    with open(os.path.join(out, 'stats.json'), 'w') as f:
        json.dump(stats, f, indent=1)
    with open(os.path.join(out, 'median-barrier-profile.json'), 'w') as f:
        json.dump({'units': 'm', 'x': 'across the barrier, centre 0', 'y': 'up from the ground',
                   'points': freeway.NJ, 'module_length': freeway.BARRIER_L}, f, indent=1)
    bpy.context.preferences.filepaths.save_version = 0           # no roadside.blend1 beside it
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, 'roadside.blend'), compress=True)
    if '--no-render' in argv:
        return
    import scenes
    hero = {name: lv['hero'] for name, lv in levels.items()}
    if '--views' in argv:
        return scenes.closeups(hero, out, argv[argv.index('--views') + 1].split(','))
    scenes.freeway_scene(hero, out)
    scenes.closeups(hero, out)
    scenes.lod_sheets(levels, {n: {lod: s[lod]['triangles'] for lod in LEVELS if lod in s} for n, s in stats.items()
                               if n != 'files'}, out)


if __name__ == '__main__':
    main()
