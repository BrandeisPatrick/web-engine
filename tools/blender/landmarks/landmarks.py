"""landmarks: Atlanta's six landmark buildings, built from code at three levels of detail on ten repeating tiles.

  blender -b --factory-startup -P tools/blender/landmarks/landmarks.py -- [--out dir] [--no-render]

Rebuilds everything from nothing (the map footprints in samples/public/atlanta/map/city.json are the input).
  samples/public/atlanta/landmarks/   the game files
    <name>.glb                one file per landmark, three nodes: <name> (near), <name>.mid, <name>.far
    tile_<t>_{diff,nor,arm}.jpg   the repeating tiles the files point at (materials.py), beside them
    landmarks.json            per landmark: file, origin, the map records it stands for, height, triangles, bytes;
                              and the distances at which the levels take over
  <out> (default tools/blender/out/landmarks/)
    <name>.glb                as Blender wrote them, before compression (what check() reads)
    stats.json, landmarks.blend, tile_*.jpg
    contact_sheet.png, near_<name>.png, skyline.png    (pictures.py; not with --no-render)

The contract (check() reads the files back and raises on a broken rule):
- Metres, +Y up, the bake frame's axes: x east, z south. No rotation: the model's origin is the bake point
  landmarks.json gives as `origin` [x, z], at ground level (y = 0). Walls run on 2 m below the ground (y = -2) so
  the model can stand on the lowest ground under its footprint, as the generated buildings do.
- One node per level, at the origin, no transform, no children; its extras: landmark, lod, origin, height, replaces.
- The highest point of every level is the landmark's real height (HEIGHT_TOL); the levels keep to their budgets.
- Materials are the names in materials.MATS; every face has uvs and a vertex colour (COLOR_0: the baked shade,
  which the engine multiplies into the base colour). Textured materials point at the tiles with a repeating
  sampler; plain ones are factors only.
- Back faces are culled in the game, so a face must look the way it is seen from: every face of the Roof material
  looks up.
- The files are meshopt-compressed by gltfpack as the cars are (export_game.compress); the set stays within DOWNLOAD.
"""
import json
import os
import shutil
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.dirname(HERE), os.path.join(os.path.dirname(HERE), 'roadside')]
import export_game  # noqa: E402
import materials  # noqa: E402
import models  # noqa: E402
from roadside import read_glb, write_glb  # noqa: E402

PUBLIC = os.path.join(export_game.REPO, 'samples', 'public', 'atlanta', 'landmarks')
LEVELS = ('near', 'mid', 'far')
HEIGHT_TOL = 0.05
SWITCH = (400, 1200)      # the distances the levels were built for: near to 400 m, mid to 1200 m, far beyond
DOWNLOAD = 3_000_000


class ContractError(Exception):
    pass


def node_name(name, lod):
    return name if lod == 'near' else f'{name}.{lod}'


def build_all(mats):
    out = {}
    for name, L in models.LANDMARKS.items():
        out[name] = {}
        for lod in LEVELS:
            m = L['build'](lod)
            extras = dict(landmark=name, lod=lod, origin=list(models.ORIGINS[name]), height=L['height'],
                          replaces=L['replaces'])
            out[name][lod] = m.to_object(node_name(name, lod), mats, extras)
    return out


def export(objects, path):
    for o in bpy.context.scene.objects:
        o.select_set(o in objects)
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
        export_extras=True, export_cameras=False, export_lights=False, export_tangents=False,
        export_normals=True, export_materials='EXPORT', export_image_format='NONE',
        export_vertex_color='ACTIVE', export_all_vertex_colors=False)


def check(name, path):
    """One landmark's file: every level against the contract. Returns its figures; raises listing every broken rule."""
    L = models.LANDMARKS[name]
    budgets = models.BUDGETS[L['kind']]
    js, acc, _ = read_glb(path)
    nodes = {nd.get('name'): nd for nd in js['nodes']}
    bad, figs = [], {}
    if set(nodes) != {node_name(name, lod) for lod in LEVELS} or len(js['scenes'][0]['nodes']) != len(nodes):
        bad.append(f'nodes {sorted(nodes)}: expected the three levels, unnested')
    for lod in LEVELS:
        nd = nodes.get(node_name(name, lod))
        if not nd:
            continue
        if any(k in nd for k in ('translation', 'rotation', 'scale', 'matrix', 'children')):
            bad.append(f'{lod}: node has a transform or children')
        pos, tris, mats = [], 0, set()
        for p in js['meshes'][nd['mesh']]['primitives']:
            pos += acc(p['attributes']['POSITION'])
            tris += len(acc(p['indices'])) // 3
            mats.add(js['materials'][p['material']]['name'])
            if 'TEXCOORD_0' not in p['attributes']:
                bad.append(f'{lod}: faces without uvs')
            if 'COLOR_0' not in p['attributes']:
                bad.append(f'{lod}: faces without the baked shade (COLOR_0)')
            if js['materials'][p['material']]['name'] == 'Roof':
                v, ix = acc(p['attributes']['POSITION']), [i[0] for i in acc(p['indices'])]
                down = sum(1 for a, b, c in zip(ix[::3], ix[1::3], ix[2::3])
                           if (v[b][2] - v[a][2]) * (v[c][0] - v[a][0]) - (v[b][0] - v[a][0]) * (v[c][2] - v[a][2]) < -1e-6)
                if down:
                    bad.append(f'{lod}: {down} roof triangles look down (wrong winding)')
        lo = [min(c[i] for c in pos) for i in range(3)]
        hi = [max(c[i] for c in pos) for i in range(3)]
        if tris > budgets[lod]:
            bad.append(f'{lod}: {tris} triangles, budget {budgets[lod]}')
        if abs(hi[1] - L['height']) > HEIGHT_TOL:
            bad.append(f'{lod}: top at {hi[1]:.2f} m, the landmark is {L["height"]} m')
        if abs(lo[1] - models.SKIRT) > 1e-3:
            bad.append(f'{lod}: lowest point {lo[1]:.3f}, expected {models.SKIRT}')
        if not mats <= set(materials.MATS):
            bad.append(f'{lod}: materials outside the set: {sorted(mats - set(materials.MATS))}')
        if nd.get('extras', {}).get('origin') != list(models.ORIGINS[name]):
            bad.append(f'{lod}: extras origin missing or wrong')
        figs[lod] = dict(triangles=tris, bbox={'min': [round(v, 2) for v in lo], 'max': [round(v, 2) for v in hi]},
                         materials=sorted(mats))
    if bad:
        raise ContractError(f'{name}:\n  - ' + '\n  - '.join(bad))
    return figs


def write_game(out, tiles):
    """Compress the checked files into PUBLIC, point their materials at the tiles beside them."""
    os.makedirs(PUBLIC, exist_ok=True)
    sizes = {}
    for maps in tiles.values():
        for path in maps.values():
            shutil.copy(path, PUBLIC)
            sizes[os.path.basename(path)] = os.path.getsize(path)
    for name in models.LANDMARKS:
        path = shutil.copy(os.path.join(out, name + '.glb'), PUBLIC)
        export_game.compress(path)
        js, _, rest = read_glb(path)
        # gltfpack may move primitives two levels share into a child node of each; no node may gain a transform
        if {nd.get('name') for nd in js['nodes'] if 'name' in nd} != {node_name(name, lod) for lod in LEVELS} or any(
                k in nd for nd in js['nodes'] for k in ('translation', 'rotation', 'scale', 'matrix')):
            raise ContractError(f'{name}: gltfpack changed the nodes')
        used = []
        for m in js['materials']:
            t = materials.MATS[m['name']].get('tile')
            if t and t not in used:
                used.append(t)
        js['samplers'] = [dict(magFilter=9729, minFilter=9987, wrapS=10497, wrapT=10497)]
        js['images'], js['textures'] = [], []
        index = {}
        for t in used:
            for k, f in materials.tile_files(t).items():
                index[t, k] = len(js['images'])
                js['images'].append({'uri': f})
                js['textures'].append(dict(sampler=0, source=index[t, k]))
        for k in ('images', 'textures', 'samplers'):
            if not js[k]:
                del js[k]
        js['materials'] = [materials.gltf_material(m['name'], lambda t, k: index[t, k]) for m in js['materials']]
        write_glb(path, js, rest)
        sizes[name + '.glb'] = os.path.getsize(path)
    total = sum(sizes.values())
    if total > DOWNLOAD:
        raise ContractError(f'the landmarks are {total} bytes to download, budget {DOWNLOAD}: {sizes}')
    return dict(sizes, total=total)


def manifest(stats, sizes):
    """samples/public/atlanta/landmarks/landmarks.json: what code needs to place each model."""
    recs = {}
    for name, L in models.LANDMARKS.items():
        rs = models.records(L['replaces'])
        recs[name] = dict(
            file=f'{name}.glb', nodes={lod: node_name(name, lod) for lod in LEVELS}, origin=list(models.ORIGINS[name]),
            origin_is=L['origin_is'], height=L['height'], replaces=dict(name=L['replaces'], records=len(rs)),
            footprint_radius=round(max(max(abs(v) for v in stats[name][lod]['bbox'][k][::2]) for lod in LEVELS
                                       for k in ('min', 'max')), 1),
            triangles={lod: stats[name][lod]['triangles'] for lod in LEVELS}, bytes=sizes[name + '.glb'])
    doc = dict(about='Hand-built landmarks of the Atlanta map (tools/blender/landmarks/landmarks.py). Frame: the bake '
                     'frame of map/city.json (x east, z south), metres, y up; a model is placed at its origin on the '
                     'ground with no rotation and stands in for every map record with the name in replaces.',
               ground='y = 0 is the ground at the origin; walls run on to y = -2',
               switch=dict(mid=SWITCH[0], far=SWITCH[1], about='metres from the origin where the mid and the far level '
                           'take over: what their thin members were sized for'),
               tiles={t: materials.tile_files(t) for t in materials.TILES}, landmarks=recs)
    with open(os.path.join(PUBLIC, 'landmarks.json'), 'w') as f:
        json.dump(doc, f, indent=1)
    return doc


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    out = os.path.abspath(argv[argv.index('--out') + 1] if '--out' in argv else os.path.join(HERE, '..', 'out', 'landmarks'))
    os.makedirs(out, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    tiles = materials.paint(out)
    mats = materials.blender_materials(tiles)
    levels = build_all(mats)
    stats = {}
    for name, lv in levels.items():
        path = os.path.join(out, name + '.glb')
        export(list(lv.values()), path)
        stats[name] = check(name, path)
        print(f'{name:16s}' + ''.join(f'{stats[name][lod]["triangles"]:>7}' for lod in LEVELS))
    print('check: all', len(stats), 'landmarks pass at every level')
    sizes = write_game(out, tiles)
    print('game files:', sizes)
    doc = manifest(stats, sizes)
    with open(os.path.join(out, 'stats.json'), 'w') as f:
        json.dump(dict(levels=stats, files=sizes, manifest=doc), f, indent=1)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, 'landmarks.blend'), compress=True)
    if '--no-render' in argv:
        return
    import pictures
    pictures.contact_sheet(levels, stats, out)
    pictures.near_views(levels, stats, out)
    pictures.skyline(levels, out)


if __name__ == '__main__':
    main()
