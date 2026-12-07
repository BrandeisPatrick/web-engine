"""wall_kit: the retaining-wall kit for freeway cuttings (the first modelling pass), built from code.

  blender -b --factory-startup -P tools/blender/roadside/wall_kit.py -- [--out dir] [--reuse] [--no-render]

Rebuilds everything from nothing (about two minutes; the bake and the vine renders are most of it):
  samples/public/roadside/     the game files, beside the roadside kit (whose sheet the wall kit also uses)
    wall-kit.glb               every piece: near level as node <piece>, far level as <piece>.far (none: nothing
                               to draw far away); meshopt-compressed; extras on each node say what code needs
    wall-face_diff.jpg, _nor.jpg, _arm.jpg      the fluted face, ONE tile 6 m along x 3 m up, repeats both ways
    wall-paving_diff.jpg, _nor.jpg, _arm.jpg    the slope paving, one tile 3 x 3 m, repeats both ways
    wall-cards.webp            1024 x 512 RGBA: the three vine cards and the water streak
    chainlink.png              128 x 128 RGBA: one 70.7 mm diamond of the fence fabric, repeats both ways
  --out (default tools/blender/out/wall-kit)
    wall-kit.glb (before compression), stats.json, wall-kit.blend, wall-face-high.blend (the high-poly source of
    the face, baked), wall-face.npz (the bake, for --reuse), card_*.png (the vine renders), contact.png
  --reuse        skip the bake and the vine renders: take the textures already in --out
  --no-render    no contact sheet

Materials in the file (the scene's extras list the pictures and how they repeat):
  Roadside   the roadside kit's sheet (Barrier, SteelDark, Galvanized strips): the foot barrier, posts, rails, the lamp
  WallFace   the face tile; pilasters, caps, coping, parapet and the drain's apron take its plain band
             (wall_textures.BAND): u = metres along / 6, v = metres up / 3
  Paving     the slope tile: u, v = metres / 3
  ChainLink  blended, double sided: u, v = metres / 0.0707
  Vines      alpha-tested at 0.5, double sided, wall-cards.webp
  Stain      blended (it darkens), wall-cards.webp
  Lamp       the roadside kit's lens material (lit at night)
"""
import json
import os
import shutil
import sys

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.dirname(HERE)]
import export_game  # noqa: E402
import geo  # noqa: E402
import roadside  # noqa: E402
import wall_pieces as W  # noqa: E402
import wall_textures as WT  # noqa: E402
import wall_vines as WV  # noqa: E402

PUBLIC = roadside.PUBLIC
GLB = 'wall-kit.glb'
DOWNLOAD = 1_500_000
SETS = {'WallFace': 'wall-face', 'Paving': 'wall-paving'}
IMAGES = ([f'sheet_{k}.jpg' for k in ('diff', 'nor', 'arm')] + [f'wall-face_{k}.jpg' for k in ('diff', 'nor', 'arm')]
          + [f'wall-paving_{k}.jpg' for k in ('diff', 'nor', 'arm')] + ['wall-cards.webp', 'chainlink.png'])
NEW_FILES = [GLB] + IMAGES[3:]


def _pbr(i):
    return dict(pbrMetallicRoughness=dict(baseColorTexture={'index': i}, metallicRoughnessTexture={'index': i + 2}),
                normalTexture={'index': i + 1}, occlusionTexture={'index': i + 2})


GLTF_MATERIALS = {
    'Roadside': _pbr(0), 'WallFace': _pbr(3), 'Paving': _pbr(6),
    'Vines': dict(pbrMetallicRoughness=dict(baseColorTexture={'index': 9}, metallicFactor=0.0, roughnessFactor=0.7),
                  alphaMode='MASK', alphaCutoff=0.5, doubleSided=True),
    'Stain': dict(pbrMetallicRoughness=dict(baseColorTexture={'index': 9}, metallicFactor=0.0, roughnessFactor=0.9),
                  alphaMode='BLEND'),
    'ChainLink': dict(pbrMetallicRoughness=dict(baseColorTexture={'index': 10}, metallicFactor=0.0,
                                                roughnessFactor=0.45), alphaMode='BLEND', doubleSided=True),
    'Lamp': roadside.GLTF_MATERIALS['Lamp'],
}


class ContractError(Exception):
    pass


# ---------------------------------------------------------------- textures
def textures(out, reuse):
    if not reuse:
        nor, ao = WT.bake_wall(out)
        np.savez_compressed(os.path.join(out, 'wall-face.npz'), nor=nor, ao=ao)
        atlas = WV.render_cards(out, WT.stain())
        np.save(os.path.join(out, 'wall-cards.npy'), atlas)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bake = np.load(os.path.join(out, 'wall-face.npz'))
    WT.paint_wall(out, bake['nor'], bake['ao'])
    WT.paint_paving(out)
    cover = WT.chainlink(out)[1]
    WT._save_rgba(np.load(os.path.join(out, 'wall-cards.npy')), os.path.join(out, 'wall-cards.webp'), 88)
    print(f'chain link: {cover:.1%} cover (its far tint)')


def _image(nt, path, data=False):
    n = nt.nodes.new('ShaderNodeTexImage')
    n.image = bpy.data.images.load(path)
    if data:
        n.image.colorspace_settings.name = 'Non-Color'
    return n


def materials(out):
    """The Blender materials the pieces use (for the pictures; the game file's materials are GLTF_MATERIALS)."""
    geo.materials({k: os.path.join(PUBLIC, f'sheet_{k}.jpg') for k in ('diff', 'nor', 'arm')})
    for name, stem in SETS.items():
        m = bpy.data.materials.new(name)
        m.use_backface_culling = True
        nt = m.node_tree
        b = nt.nodes['Principled BSDF']
        nt.links.new(_image(nt, os.path.join(out, f'{stem}_diff.jpg')).outputs['Color'], b.inputs['Base Color'])
        sep = nt.nodes.new('ShaderNodeSeparateColor')
        nt.links.new(_image(nt, os.path.join(out, f'{stem}_arm.jpg'), True).outputs['Color'], sep.inputs['Color'])
        nt.links.new(sep.outputs['Green'], b.inputs['Roughness'])
        nt.links.new(sep.outputs['Blue'], b.inputs['Metallic'])
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nt.links.new(_image(nt, os.path.join(out, f'{stem}_nor.jpg'), True).outputs['Color'], nm.inputs['Color'])
        nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    for name, path, rough, clip in (('Vines', 'wall-cards.webp', 0.7, True), ('Stain', 'wall-cards.webp', 0.9, False),
                                    ('ChainLink', 'chainlink.png', 0.45, False)):
        m = bpy.data.materials.new(name)
        m.use_backface_culling = False
        m.surface_render_method = 'DITHERED' if clip else 'BLENDED'
        nt = m.node_tree
        b = nt.nodes['Principled BSDF']
        t = _image(nt, os.path.join(out, path))
        nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = rough
        if clip:
            g = nt.nodes.new('ShaderNodeMath')
            g.operation, g.inputs[1].default_value = 'GREATER_THAN', 0.5
            nt.links.new(t.outputs['Alpha'], g.inputs[0])
            nt.links.new(g.outputs['Value'], b.inputs['Alpha'])
        else:
            nt.links.new(t.outputs['Alpha'], b.inputs['Alpha'])


# ---------------------------------------------------------------- pieces, check, game file
def node_name(piece, lod):
    return piece if lod == 'hero' else f'{piece}.far'


def build_all():
    out = {}
    for name, fn, _ in W.PIECES:
        out[name] = {}
        for lod in ('hero', 'far'):
            parts, extras = fn(lod)
            if parts:
                out[name][lod] = geo.build(node_name(name, lod), parts, dict(extras), 30)
    return out


def check(path):
    """Reads the file Blender wrote back: per piece and level its triangles against the budget, no transform, known
    materials, a tiling module running z = 0 .. -L. Returns the figures; raises listing every broken rule."""
    js, acc, _ = roadside.read_glb(path)
    nodes = {nd.get('name'): nd for nd in js['nodes']}
    stats, errors = {}, []
    for name, _, budgets in W.PIECES:
        stats[name] = {}
        for lod, budget in zip(('hero', 'far'), budgets):
            nd = nodes.pop(node_name(name, lod), None)
            if nd is None:
                if budget:
                    errors.append(f'{node_name(name, lod)}: missing')
                continue
            if not budget:
                errors.append(f'{node_name(name, lod)}: present, but its budget is 0')
            pos, tris, mats = [], 0, set()
            for p in js['meshes'][nd['mesh']]['primitives']:
                pos += acc(p['attributes']['POSITION'])
                tris += len(acc(p['indices'])) // 3
                mats.add(js['materials'][p['material']]['name'])
            lo = [round(min(c[i] for c in pos), 4) for i in range(3)]
            hi = [round(max(c[i] for c in pos), 4) for i in range(3)]
            bad = []
            if any(k in nd for k in ('translation', 'rotation', 'scale', 'matrix', 'children')):
                bad.append('a transform or children')
            if tris > budget:
                bad.append(f'{tris} triangles, budget {budget}')
            if not mats <= set(GLTF_MATERIALS):
                bad.append(f'materials {sorted(mats - set(GLTF_MATERIALS))}')
            ex = nd.get('extras', {})
            if ex.get('kind') == 'module' and (abs(hi[2]) > 1e-3 or abs(lo[2] + ex['L']) > 1e-3):
                bad.append(f'z runs {hi[2]} .. {lo[2]}, expected 0 .. {-ex["L"]}')
            if bad:
                errors.append(f'{node_name(name, lod)}: ' + '; '.join(bad))
            stats[name][lod] = dict(triangles=tris, bbox=dict(min=lo, max=hi), materials=sorted(mats))
        stats[name]['extras'] = ex
    if nodes:
        errors.append(f'unexpected nodes {sorted(nodes)}')
    if errors:
        raise ContractError('wall kit contract broken:\n' + '\n'.join(errors))
    return stats


def write_game(out):
    sizes = {}
    for f in IMAGES[3:]:
        shutil.copy(os.path.join(out, f), PUBLIC)
        sizes[f] = os.path.getsize(os.path.join(PUBLIC, f))
    path = shutil.copy(os.path.join(out, GLB), PUBLIC)
    export_game.compress(path)
    js, _, rest = roadside.read_glb(path)
    js['samplers'] = [dict(magFilter=9729, minFilter=9987, wrapS=10497, wrapT=10497)]
    js['images'] = [{'uri': f} for f in IMAGES]
    js['textures'] = [dict(sampler=0, extensions={'EXT_texture_webp': {'source': i}}) if f.endswith('.webp')
                      else dict(sampler=0, source=i) for i, f in enumerate(IMAGES)]
    js['materials'] = [dict(name=m['name'], **GLTF_MATERIALS[m['name']]) for m in js['materials']]
    for k in ('extensionsUsed', 'extensionsRequired'):
        js[k] = sorted({*js.get(k, []), 'EXT_texture_webp'} | ({'KHR_materials_emissive_strength'} if k == 'extensionsUsed' else set()))
    js['scenes'][js.get('scene', 0)]['extras'] = dict(
        frame='metres, +Y up; the wall face is the plane x = 0 looking +X, the wall runs along -Z',
        wallFace=dict(files=IMAGES[3:6], metres=list(WT.TILE), uv='u = metres along / 6, v = metres up / 3, repeat',
                      band=list(WT.BAND), flutes=WT.FLUTE, pilasterAt='u = 0 (every 6 m)',
                      arm='R occlusion, G roughness, B metalness'),
        paving=dict(files=IMAGES[6:9], metres=[WT.PAVE_M, WT.PAVE_M]),
        cards=dict(file=IMAGES[9], size=list(WV.ATLAS), cells={c['name']: [WV.CELL[0] * k, 0, *WV.CELL]
                                                                for k, c in enumerate(WV.CARDS)},
                   stain=[WV.STAIN_X, 0, WV.ATLAS[0] - WV.STAIN_X, WV.ATLAS[1]], cardMetres=list(WV.CARD_M)),
        chainLink=dict(file=IMAGES[10], metres=WT.LINK['d']),
        roadsideSheet=IMAGES[:3])
    roadside.write_glb(path, js, rest)
    sizes[GLB] = os.path.getsize(path)
    total = sum(sizes.values())
    if total > DOWNLOAD:
        raise ContractError(f'the wall kit is {total} bytes to download, budget {DOWNLOAD}: {sizes}')
    return dict(sizes, total=total)


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    out = os.path.abspath(argv[argv.index('--out') + 1] if '--out' in argv else os.path.join(HERE, '..', 'out', 'wall-kit'))
    os.makedirs(out, exist_ok=True)
    textures(out, '--reuse' in argv)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    materials(out)
    levels = build_all()
    objs = [o for lv in levels.values() for o in lv.values()]
    roadside.export(objs, os.path.join(out, GLB))
    for o in objs:
        o.hide_render = True
    stats = check(os.path.join(out, GLB))
    for name, s in stats.items():
        b = s['hero']['bbox']
        size = ' x '.join(f'{hi - lo:.2f}' for lo, hi in zip(b['min'], b['max']))
        print(f'{name:20s}{s["hero"]["triangles"]:>5}{s.get("far", {}).get("triangles", "-"):>5}   {size}')
    stats['files'] = write_game(out)
    print('game files:', stats['files'])
    with open(os.path.join(out, 'stats.json'), 'w') as f:
        json.dump(stats, f, indent=1)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, 'wall-kit.blend'), compress=True)
    if '--no-render' not in argv:
        import wall_scenes
        wall_scenes.contact_sheet(levels, stats, out)


if __name__ == '__main__':
    main()
