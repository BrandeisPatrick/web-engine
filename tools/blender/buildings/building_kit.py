"""building_kit: the building facade kit (frontage, window units, trim, roof line, city flavour), built from code.

  blender -b --factory-startup -P tools/blender/buildings/building_kit.py -- [--out dir] [--no-render] [--sheets a,b]

Rebuilds everything from nothing:
  samples/public/buildings/building-kit.glb   every piece at three levels: nodes <piece> (near), <piece>.mid and
                             <piece>.far (absent where the shader facade carries it); meshopt-compressed (gltfpack);
                             extras on each node: what code needs to place it
  samples/public/buildings/sheet_diff.jpg, sheet_nor.jpg, sheet_arm.jpg   the kit's one texture sheet (sheet.py)
  --out (default tools/blender/out/building-kit)
    building-kit.glb (as Blender wrote it, before compression), stats.json, building-kit.blend
  the pictures (kit_scenes.py) go to --pictures (default the out folder):
    sheet_<family>.png       every piece, mid and far side by side beside a 1.8 m figure, triangles mid / far
    street_mixed_<view>.png, street_commercial_<view>.png   two 30 m five-storey walls built only from kit pieces on
                             plain wall boxes, from a driver's eye across the street and from a three-quarter view
  --no-render                no pictures; --sheets a,b  only those families' sheets (and no streets)
  --streets                  only the street walls and close-ups (no sheets); --in-cycles  the street walls in Cycles
                             (64 samples) instead; --before <png>  the first models' mixed driver picture, for the
                             before-and-after sheet
  --readme                   rewrite the pieces table in tools/blender/buildings/README.md from the build's numbers

The contract is README.md beside this file; check() reads the file back and raises on a broken rule.
"""
import json
import os
import shutil
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(os.path.dirname(HERE), 'roadside'), os.path.dirname(HERE)]
import export_game  # noqa: E402
import kit  # noqa: E402
import frontage, shopfronts, ground, windows, window_styles, trim, trim_styles, roof, flavour, glass, homes, upper  # noqa: E402,E401
import sheet  # noqa: E402

FAMILIES = [('frontage', frontage.PIECES + shopfronts.PIECES), ('windows', windows.PIECES + window_styles.PIECES), ('trim', trim.PIECES + trim_styles.PIECES), ('roof', roof.PIECES + trim_styles.ROOF + upper.ROOF),
            ('flavour', flavour.PIECES), ('ground', ground.PIECES), ('glass', glass.PIECES), ('homes', homes.PIECES), ('upper', upper.PIECES)]
PIECES = [(name, fn, b, fam) for fam, ps in FAMILIES for name, fn, b in ps]
PUBLIC = os.path.join(export_game.REPO, 'samples', 'public', 'buildings')
GLB = 'building-kit.glb'
DOWNLOAD = 8_000_000                      # bytes of geometry, all levels, compressed
SHEET_BYTES = 3_000_000                   # the three sheet pictures
NEAR_OVER = 1.2                           # a near level may run this far over its piece's nearTris
LEVELS = ('near', 'mid', 'far')


class ContractError(Exception):
    pass


def node_name(piece, lod):
    return piece if lod == 'near' else f'{piece}.{lod}'


def build_all():
    """name -> {level: object}: each level its own mesh."""
    out = {}
    for name, fn, _, fam in PIECES:
        out[name] = {}
        for lod in LEVELS:
            parts, ex = fn(lod)
            if parts:
                out[name][lod] = kit.build(node_name(name, lod), parts, dict(ex, family=fam, level=lod))
    return out


def export(objects, path):
    for o in bpy.context.scene.objects:
        o.select_set(o in objects)
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
        export_extras=True, export_cameras=False, export_lights=False, export_tangents=False,
        export_normals=True, export_materials='EXPORT', export_image_format='NONE')


def check(path):
    """Every piece at every level: present where its budget says, within budget (near: NEAR_OVER x nearTris, or mid's
    budget where that is more), no transform, kit materials, uvs, near its own mesh, the frame (a wall piece's x within
    its width, a free piece centred and standing on y = 0)."""
    import roadside
    js, acc, _ = roadside.read_glb(path)
    nodes = {nd.get('name'): nd for nd in js['nodes']}
    stats, errors = {}, []
    expect = {node_name(n, lod) for n, _, b, _ in PIECES for lod, bb in zip(LEVELS, (1,) + tuple(b)) if bb}
    if set(nodes) != expect:
        errors.append(f'nodes: unexpected {sorted(set(nodes) - expect)}, missing {sorted(expect - set(nodes))}')
    for name, _, (b_mid, b_far), fam in PIECES:
        s = stats[name] = {}
        b_near = max(b_mid, round(NEAR_OVER * nodes[name].get('extras', {}).get('nearTris', 0)))
        for lod, budget in zip(LEVELS, (b_near, b_mid, b_far)):
            nd = nodes.get(node_name(name, lod))
            if nd is None:
                continue
            bad = []
            if any(k in nd for k in ('translation', 'rotation', 'scale', 'matrix', 'children')):
                bad.append('a transform or children')
            pos, tris, mats = [], 0, set()
            for p in js['meshes'][nd['mesh']]['primitives']:
                pos += acc(p['attributes']['POSITION'])
                tris += len(acc(p['indices'])) // 3
                mats.add(js['materials'][p['material']]['name'])
                if 'TEXCOORD_0' not in p['attributes']:
                    bad.append('faces without uvs')
            lo = [round(min(c[i] for c in pos), 3) for i in range(3)]
            hi = [round(max(c[i] for c in pos), 3) for i in range(3)]
            ex = nd.get('extras', {})
            if tris > budget:
                bad.append(f'{tris} triangles, budget {budget}')
            if not mats <= set(kit.MATERIALS):
                bad.append(f'materials {sorted(mats - set(kit.MATERIALS))}')
            if lod == 'near' and nd['mesh'] == nodes[node_name(name, 'mid')]['mesh']:
                bad.append('near shares mid\'s mesh')
            kind, W = ex.get('kind'), ex.get('W')
            if kind in ('bay', 'window', 'panel', 'stack') and W and (lo[0] < -0.8 or hi[0] > W + 0.8):
                bad.append(f'x runs {lo[0]} .. {hi[0]}, its width is {W}: the origin is not at its left end')
            if kind == 'run' and ex.get('L') and (lo[0] < -0.05 or hi[0] > ex['L'] + 0.05):
                bad.append(f'x runs {lo[0]} .. {hi[0]}, a module is 0 .. {ex["L"]}')
            if kind == 'free' and (abs(lo[1]) > 0.01 or abs(lo[0] + hi[0]) / 2 > 0.2 * (hi[0] - lo[0])):
                bad.append(f'a free piece must stand on y = 0 centred on x = 0: x {lo[0]} .. {hi[0]}, y from {lo[1]}')
            if kind in ('bay', 'window', 'panel', 'run', 'stack', 'wall') and fam != 'roof' and hi[2] > 4.0:
                bad.append(f'stands {hi[2]} m out of the wall: is +Z out?')
            if bad:
                errors.append(f'{node_name(name, lod)}: ' + '; '.join(bad))
            s[lod] = dict(triangles=tris, bbox=dict(min=lo, max=hi), materials=sorted(mats))
        s['extras'] = {k: v for k, v in nodes[name].get('extras', {}).items() if k != 'level'}
    if errors:
        raise ContractError('building kit contract broken:\n' + '\n'.join(errors))
    return stats


def write_game(out, paths):
    os.makedirs(PUBLIC, exist_ok=True)
    sizes = {}
    for k, p in paths.items():
        sizes[os.path.basename(p)] = os.path.getsize(shutil.copy(p, PUBLIC))
    if sum(sizes.values()) > SHEET_BYTES:
        raise ContractError(f'the sheet is {sum(sizes.values())} bytes, budget {SHEET_BYTES}')
    import roadside
    path = shutil.copy(os.path.join(out, GLB), PUBLIC)
    names = {nd['name'] for nd in roadside.read_glb(path)[0]['nodes']}
    export_game.compress(path)
    js, _, rest = roadside.read_glb(path)
    packed = {nd['name'] for nd in js['nodes'] if 'name' in nd}           # gltfpack may move some primitives of a
    kids = {c for nd in js['nodes'] for c in nd.get('children', [])}       # level into unnamed children: draw the subtree
    loose = [i for i, nd in enumerate(js['nodes']) if 'name' not in nd and i not in kids]
    if packed != names or loose or any(k in nd for nd in js['nodes'] for k in ('translation', 'rotation', 'scale', 'matrix')):
        raise ContractError(f'gltfpack changed the nodes ({sorted(names ^ packed)}, loose {loose})')
    js['scenes'][js.get('scene', 0)]['extras'] = dict(
        frame='metres, +Y up; a wall piece: the wall face is z = 0, +Z out to the street, +X to the right seen from the '
              'street (x = up x outward normal), origin at its left end; free pieces stand on y = 0 centred, front +Z',
        levels='<piece> near, <piece>.mid, <piece>.far (absent: nothing to draw)',
        sheet=dict(diff='sheet_diff.jpg', nor='sheet_nor.jpg', arm='sheet_arm.jpg', size=kit.SHEET, pxPerMetre=kit.PX_M,
                   note='beside this file; colour a neutral multiplier on the material factor; arm: occlusion, '
                        'roughness, metalness (absolute); Glass, Emissive, SignFace take none of it'),
        contract='tools/blender/buildings/README.md')
    roadside.write_glb(path, js, rest)
    size = os.path.getsize(path)
    if size > DOWNLOAD:
        raise ContractError(f'the kit is {size} bytes, budget {DOWNLOAD}')
    return {GLB: size, **sizes}


def readme_table(stats):
    """The pieces table of README.md, from the build."""
    rows = ['| Node | Family | Replaces | Size (m) | Stretch | Frame | Near | Mid | Far | Near target | Materials |',
            '|---|---|---|---|---|---|---|---|---|---|---|']
    for name, _, _, fam in PIECES:
        s, ex = stats[name], stats[name]['extras']
        b = s['mid']['bbox']
        size = ' x '.join(f'{hi - lo:.2f}' for lo, hi in zip(b['min'], b['max']))
        st = []
        if ex.get('sx'):
            st.append(f"x {ex['Wr'][0]}-{ex['Wr'][1]} (fixed {ex['sx'][0]} / {ex['sx'][1]})" if 'Wr' in ex else f"x (fixed {ex['sx']})")
        if ex.get('sy'):
            st.append(f"y {ex['Hr'][0]}-{ex['Hr'][1]} (fixed {ex['sy'][0]} / {ex['sy'][1]})" if 'Hr' in ex else f"y (fixed {ex['sy']})")
        if ex.get('kind') == 'run':
            st.append('1 m modules, x scaled to L / round(L)' if ex.get('L') == 1.0 else f"modules of {ex.get('L', ex.get('W'))} m")
        if ex.get('kind') == 'run-y':
            st.append('1 m modules up y')
        if ex.get('scale'):
            st.append(f"scale {ex['scale']}")
        frame = {'bay': 'bay: left end, floor line', 'window': 'opening bottom-left', 'panel': 'bottom-left at slab',
                 'stack': 'left end, floor line', 'run': 'left end, its line', 'run-y': 'pipe axis, bottom',
                 'corner': 'corner point', 'wall': 'on the face (note)', 'free': 'base centre, front +Z'}[ex['kind']]
        rows.append(f"| `{name}` | {fam} | {ex.get('replaces', 'new')} | {size} | {'; '.join(st) or 'fixed'} | {frame} | "
                    f"{s['near']['triangles']} | {s['mid']['triangles']} | {s.get('far', {}).get('triangles', '-')} | {ex.get('nearTris')} | "
                    f"{', '.join(s['mid']['materials'])} |")
    return '\n'.join(rows)


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    arg = lambda k, d: argv[argv.index(k) + 1] if k in argv else d
    out = os.path.abspath(arg('--out', os.path.join(HERE, '..', 'out', 'building-kit')))
    os.makedirs(out, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    paths = sheet.paint(out)
    levels = build_all()
    objs = [o for lv in levels.values() for o in lv.values()]
    export(objs, os.path.join(out, GLB))
    for o in objs:
        o.hide_render = True
    stats = check(os.path.join(out, GLB))
    tot = {lod: sum(s.get(lod, {}).get('triangles', 0) for s in stats.values()) for lod in LEVELS}
    for fam, ps in FAMILIES:
        print(f'{fam}: {len(ps)} pieces, ' + ', '.join(f'{lod} {sum(stats[n].get(lod, {}).get("triangles", 0) for n, _, _ in ps)}' for lod in LEVELS))
    print(f'{len(PIECES)} pieces; triangles ' + ', '.join(f'{lod} {tot[lod]}' for lod in LEVELS))
    stats['_files'] = write_game(out, paths)
    stats['_files']['raw'] = os.path.getsize(os.path.join(out, GLB))
    print('game file:', stats['_files'])
    with open(os.path.join(out, 'stats.json'), 'w') as f:
        json.dump(stats, f, indent=1)
    if '--readme' in argv:
        path = os.path.join(HERE, 'README.md')
        text = open(path).read()
        a, b = text.index('<!-- pieces -->') + len('<!-- pieces -->'), text.index('<!-- /pieces -->')
        open(path, 'w').write(text[:a] + '\n' + readme_table(stats) + '\n' + text[b:])
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, 'building-kit.blend'), compress=True)
    if '--no-render' not in argv:
        import kit_scenes
        kit.texture_materials(paths)
        pics = os.path.abspath(arg('--pictures', out))
        os.makedirs(pics, exist_ok=True)
        only = arg('--sheets', None)
        if '--streets' not in argv:
            kit_scenes.sheets(levels, stats, FAMILIES, pics, only.split(',') if only else None)
        if not only:
            kit_scenes.streets(levels, pics, 'near', closeups=True, cycles='--in-cycles' in argv)
            before = arg('--before', None)              # the first models' street_mixed_driver.png
            if before:
                kit_scenes.before_after(before, os.path.join(pics, 'street_mixed_driver.png'),
                                        os.path.join(pics, 'before_after_mixed_driver.png'))


if __name__ == '__main__':
    main()
