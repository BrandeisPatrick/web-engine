"""landmarks: a city's landmark buildings, built from code at three levels of detail on small repeating tiles.

  blender -b --factory-startup -P tools/blender/landmarks/landmarks.py -- [--city atlanta|chicago|nyc|miami] [--out dir] [--no-render]
                                                                          [--only name,name [--game]]
--only builds, checks and draws just those landmarks into <out> (default: its own folder, landmarks-only) and writes
no game files: the quick pass while a model is being shaped. With --game it holds them to the contract, writes their
game files and their records into the landmarks.json there is, and leaves every other landmark's files as they are.

Rebuilds one city's set from nothing (the map footprints in samples/public/<city>/map/city.json are the input; the
models are the module named after the city, atlanta.py (the default) or chicago.py, on the helpers of models.py).
  samples/public/<city>/landmarks/   the game files
    <name>.glb                one file per landmark, three nodes: <name> (near), <name>.mid, <name>.far; a landmark
                              whose record gives `detail` (a triangle budget) has a fourth, <name>.detail: what a
                              person sees from its sidewalk, drawn only through its dense cluster hierarchy
    phone.glb                 a city whose module sets PHONE (Chicago, Miami, New York): the mid and far levels of every
                              landmark in one file, all a phone downloads (it never draws the near level)
    tile_<t>_{diff,nor,arm}.jpg   the repeating tiles the files point at (materials.py), beside them: the ones the
                              city's models use
    landmarks.json            per landmark: file, origin, the map records it stands for, height, triangles, bytes;
                              and the distances at which the levels take over. Atlanta's game draws cluster LOD files
                              built from the near levels (tools/cluster-lod.mjs): after a bake run
                              `npm run landmarks:clusters`, which adds their entries again (until then, the three levels)
    tile_<t>_lit.png          a city whose module sets LIT (New York, Miami, Atlanta): the night mask of each used
                              tile with windows (materials.paint_lit; landmarks.json names it in tiles.<t>.lit and
                              gives `night`); LIT['tiles'] keeps it to the tiles named (Atlanta: only the glow cell)
  <out> (default tools/blender/out/landmarks/ for Atlanta, tools/blender/out/landmarks-<city>/ for another city)
    <name>.glb                as Blender wrote them, before compression (what check() reads)
    stats.json, landmarks.blend, tile_*.jpg
    contact_sheet.png, near_<name>.png, skyline.png, lineup.png    (pictures.py; not with --no-render)

The contract (check() reads the files back and raises on a broken rule):
- Metres, +Y up, the bake frame's axes: x east, z south. No rotation: the model's origin is the bake point
  landmarks.json gives as `origin` [x, z], at ground level (y = 0). Walls run on 2 m below the ground (y = -2) so
  the model can stand on the lowest ground under its footprint, as the generated buildings do; a landmark whose
  record gives `skirt` runs on down to that instead (-6: a hillside), and landmarks.json says so.
- A landmark stands for the map records named in `replaces`. One the map has no record of (or only a part of) gives a
  `site` as well or instead: dict(ring = [[x, z], ...] in the bake frame: every record whose centre is inside is
  claimed; solid = [dict(p = ring, h = metres), ...]: what the car hits, default the ring at the landmark's height).
- One node per level, at the origin, no transform, no children; its extras: landmark, lod, origin, height, replaces.
- The highest point of every level is the landmark's real height (HEIGHT_TOL); the levels keep to their budgets.
- One glTF material for every tile a level uses (materials.TILES; its name is the tile's), so a level is one draw
  call a tile: the models' materials (materials.MATS) differ only in tint, and the tint times the baked shade is
  the vertex colour (COLOR_0, linear), which the engine multiplies into the base colour. Every face has uvs and
  that colour; every material points at its tile with a repeating sampler. The materials without a pattern
  (roof, steel, plaster) are the four flat cells of the 32 pixel `plain` tile.
- Back faces are culled in the game, so a face must look the way it is seen from: every face of the Roof material
  looks up (checked on the mesh before it is exported).
- The files are meshopt-compressed by gltfpack as the cars are (export_game.compress); the set (without
  phone.glb, which a phone loads in place of the rest) stays within DOWNLOAD.
- A record may give `lazy` (metres): the game downloads that landmark only when the camera comes within that distance of
  its edge (samples/shared/city-landmarks.js), so it does not count towards DOWNLOAD, nor do the tiles only such
  landmarks use; `entrance` ([x, z]): the point whose ground it stands at, else near the highest under its walls;
  `signs`: a function giving its blank sign boards [x, y, z, nx, nz, w, h, 'front' | 'blade' (Signs.js add() has the
  other kinds), and the brand it asks for, if any] from the origin, on
  which the game hangs its invented brands.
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
from mesh import SKIRT  # noqa: E402
from roadside import read_glb, write_glb  # noqa: E402

PUBLIC = None            # samples/public/<city>/landmarks (main)
LEVELS = ('near', 'mid', 'far')
HEIGHT_TOL = 0.05
SWITCH = (400, 1200)      # the distances the levels were built for: near to 400 m, mid to 1200 m, far beyond
APART = dict(detail=0.025, near=0.025, mid=0.08, far=0.3)      # metres between faces laid over each other, for a landmark with `apart` (Mesh.apart)
DOWNLOAD = 3_000_000
PHONE = 'phone.glb'        # the phones' file, for a city module with PHONE = True
LIT = None                # the city module's night layer settings (night_layer), if it has one


class ContractError(Exception):
    pass


def node_name(name, lod):
    return name if lod == 'near' else f'{name}.{lod}'


def levels_of(name):
    """A landmark's levels: the three, and `detail` for one whose record gives that level's triangle budget."""
    return LEVELS + (('detail',) if 'detail' in models.LANDMARKS[name] else ())


def build_all(mats):
    out = {}
    for name, L in models.LANDMARKS.items():
        out[name] = {}
        for lod in levels_of(name):
            m = L['build'](lod)
            if L.get('apart'):
                print(f'{name} {lod}: {m.apart(APART[lod])} faces moved apart')
            if m.roofs_down():
                raise ContractError(f'{name} {lod}: {m.roofs_down()} roof faces look down (wrong winding)')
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


def check(name, path, strict=True):
    """One landmark's file: every level against the contract. Returns its figures; raises listing every broken rule
    (strict False, a quick pass: prints them)."""
    L = models.LANDMARKS[name]
    budgets = dict(models.BUDGETS[L['kind']], detail=L.get('detail'))
    js, acc, _ = read_glb(path)
    nodes = {nd.get('name'): nd for nd in js['nodes']}
    bad, figs = [], {}
    if set(nodes) != {node_name(name, lod) for lod in levels_of(name)} or len(js['scenes'][0]['nodes']) != len(nodes):
        bad.append(f'nodes {sorted(nodes)}: expected its levels, unnested')
    for lod in levels_of(name):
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
        lo = [min(c[i] for c in pos) for i in range(3)]
        hi = [max(c[i] for c in pos) for i in range(3)]
        if tris > budgets[lod]:
            bad.append(f'{lod}: {tris} triangles, budget {budgets[lod]}')
        if abs(hi[1] - L['height']) > HEIGHT_TOL:
            bad.append(f'{lod}: top at {hi[1]:.2f} m, the landmark is {L["height"]} m')
        if abs(lo[1] - L.get('skirt', SKIRT)) > 1e-3:
            bad.append(f'{lod}: lowest point {lo[1]:.3f}, expected {L.get("skirt", SKIRT)}')
        if not mats <= set(materials.TILES):
            bad.append(f'{lod}: materials outside the tiles: {sorted(mats - set(materials.TILES))}')
        if nd.get('extras', {}).get('origin') != list(models.ORIGINS[name]):
            bad.append(f'{lod}: extras origin missing or wrong')
        figs[lod] = dict(triangles=tris, bbox={'min': [round(v, 2) for v in lo], 'max': [round(v, 2) for v in hi]},
                         materials=sorted(mats))
    if bad and strict:
        raise ContractError(f'{name}:\n  - ' + '\n  - '.join(bad))
    if bad:
        print(f'CONTRACT {name}:\n  - ' + '\n  - '.join(bad))
    return figs


def used_tiles(stats):
    """The tiles the set's levels use, in the order of materials.TILES."""
    used = {t for lv in stats.values() for f in lv.values() for t in f['materials']}
    return [t for t in materials.TILES if t in used]


def to_game(path, nodes):
    """Copy a checked file into PUBLIC, compress it and point its materials at the tiles beside it; its bytes. nodes:
    the names it must keep."""
    path = shutil.copy(path, PUBLIC)
    export_game.compress(path)
    js, _, rest = read_glb(path)
    # gltfpack may move primitives two levels share into a child node of each; no node may gain a transform
    if {nd.get('name') for nd in js['nodes'] if 'name' in nd} != set(nodes) or any(
            k in nd for nd in js['nodes'] for k in ('translation', 'rotation', 'scale', 'matrix')):
        raise ContractError(f'{os.path.basename(path)}: gltfpack changed the nodes')
    js['samplers'] = [dict(magFilter=9729, minFilter=9987, wrapS=10497, wrapT=10497)]
    js['images'], js['textures'] = [], []
    index = {}
    for t in [m['name'] for m in js['materials']]:
        for k, f in materials.tile_files(t).items():
            index[t, k] = len(js['images'])
            js['images'].append({'uri': f})
            js['textures'].append(dict(sampler=0, source=index[t, k]))
    for k in ('images', 'textures', 'samplers'):
        if not js[k]:
            del js[k]
    js['materials'] = [materials.gltf_material(m['name'], lambda t, k: index[t, k]) for m in js['materials']]
    write_glb(path, js, rest)
    return os.path.getsize(path)


def first_load(sizes, stats):
    """The bytes a player downloads at the start: not the `lazy` landmarks, nor the tiles only they use."""
    lazy = [n for n in stats if models.LANDMARKS[n].get('lazy')]
    here = {f for t in used_tiles({n: v for n, v in stats.items() if n not in lazy}) for f in (*materials.tile_files(t).values(), materials.lit_file(t))}
    return sum(v for k, v in sizes.items() if k != 'total' and (k in here if k.startswith('tile_') else k[:-4] not in lazy))


def write_game(out, tiles, used, stats):
    """The game files of the set: its tiles (only those used) and models in PUBLIC; the bytes of each and `total`."""
    os.makedirs(PUBLIC, exist_ok=True)
    sizes = {}
    for t in used:
        for path in tiles[t].values():
            shutil.copy(path, PUBLIC)
            sizes[os.path.basename(path)] = os.path.getsize(path)
    for name in models.LANDMARKS:
        sizes[name + '.glb'] = to_game(os.path.join(out, name + '.glb'), [node_name(name, lod) for lod in levels_of(name)])
    if first_load(sizes, stats) > DOWNLOAD:
        raise ContractError(f'the landmarks are {first_load(sizes, stats)} bytes to download, budget {DOWNLOAD}: {sizes}')
    return dict(sizes, total=sum(sizes.values()))


def phone_file(levels, out):
    """The mid and far level of every landmark in one file (PHONE) in PUBLIC; its entry in landmarks.json."""
    lods = [lod for lod in LEVELS if lod != 'near']
    path = os.path.join(out, PHONE)
    export([lv[lod] for lv in levels.values() for lod in lods], path)
    return dict(file=PHONE, bytes=to_game(path, [node_name(name, lod) for name in levels for lod in lods]),
                about='every landmark\'s mid and far level by node name: what a phone loads in place of the files above')


def manifest(stats, sizes, used, phone=None, merge=False):
    """samples/public/<city>/landmarks/landmarks.json: what code needs to place each model."""
    recs = {}
    for name, L in models.LANDMARKS.items():
        rs = models.records(L['replaces'])
        recs[name] = dict(
            file=f'{name}.glb', nodes={lod: node_name(name, lod) for lod in LEVELS}, origin=list(models.ORIGINS[name]),
            origin_is=L['origin_is'], height=L['height'], replaces=dict(name=L['replaces'], records=len(rs)),
            footprint_radius=round(max(max(abs(v) for v in stats[name][lod]['bbox'][k][::2]) for lod in LEVELS
                                       for k in ('min', 'max')), 1),
            triangles={lod: stats[name][lod]['triangles'] for lod in levels_of(name)}, bytes=sizes[name + '.glb'])
        if 'site' in L:
            ring = [[round(v, 1) for v in p] for p in L['site']['ring']]
            solid = L['site'].get('solid') or [dict(p=ring, h=L['height'])]
            recs[name]['site'] = dict(ring=ring, solid=[dict(p=[[round(v, 1) for v in p] for p in s['p']], h=s['h'],
                                                             **({'from': s['from']} if 'from' in s else {})) for s in solid])
        if 'skirt' in L:
            recs[name]['skirt'] = L['skirt']
        for k in ('lazy', 'entrance'):
            if k in L:
                recs[name][k] = L[k]
        if 'signs' in L:
            recs[name]['signs'] = [[*(round(v, 3) for v in f[:7]), *f[7:]] for f in L['signs']()]
        if 'detail' in L:                           # the node tools/cluster-lod.mjs builds its dense hierarchy from
            recs[name]['detail'] = node_name(name, 'detail')
    doc = dict(about=f'Hand-built landmarks of the {models.CITY.title()} map (tools/blender/landmarks/landmarks.py). Frame: the bake '
                     'frame of map/city.json (x east, z south), metres, y up; a model is placed at its origin on the '
                     'ground with no rotation and stands in for every map record with the name in replaces, and '
                     'for every record inside the ring of its site; site.solid are its colliders.',
               ground='y = 0 is the ground at the origin; walls run on to y = -2, or to the landmark\'s skirt',
               switch=dict(mid=SWITCH[0], far=SWITCH[1], about='metres from the origin where the mid and the far level '
                           'take over: what their thin members were sized for'),
               tiles={t: materials.tile_files(t) for t in used}, landmarks=recs)
    if phone:
        doc['phone'] = phone
    if merge:                                       # (--only --game: into the set there is)
        with open(os.path.join(PUBLIC, 'landmarks.json')) as f:
            old = json.load(f)
        doc = dict(old, tiles={**doc['tiles'], **old['tiles']}, landmarks={**old['landmarks'], **recs})
    with open(os.path.join(PUBLIC, 'landmarks.json'), 'w') as f:
        json.dump(doc, f, indent=1)
    return doc


def night_layer(out, used, sizes, doc, stats):
    """A city whose module sets LIT: the night masks of its used tiles (materials.paint_lit) beside the game files,
    named in landmarks.json (tiles.<t>.lit) with the night layer's settings (`night`); the set's size again."""
    for t, path in materials.paint_lit(out, [t for t in used if t in LIT.get('tiles', used)]).items():
        shutil.copy(path, PUBLIC)
        sizes[os.path.basename(path)] = os.path.getsize(path)
        doc['tiles'][t]['lit'] = materials.lit_file(t)
    doc['night'] = dict({k: v for k, v in LIT.items() if k != 'tiles'}, about='tiles.<t>.lit: R window glass, G a number per window, B the light (< 0.5 warm, '
                        'to 0.9 cool, 1 always on in the vertex colour); the game lights them by the city\'s night factor')
    sizes['total'] = sum(v for k, v in sizes.items() if k != 'total')
    if first_load(sizes, stats) > DOWNLOAD:
        raise ContractError(f'the landmarks are {first_load(sizes, stats)} bytes to download, budget {DOWNLOAD}')
    with open(os.path.join(PUBLIC, 'landmarks.json'), 'w') as f:
        json.dump(doc, f, indent=1)
    return doc


def main():
    global PUBLIC, DOWNLOAD, LIT
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    city = argv[argv.index('--city') + 1] if '--city' in argv else 'atlanta'
    mod = models.use(city)
    LIT, DOWNLOAD = getattr(mod, 'LIT', None), getattr(mod, 'DOWNLOAD', DOWNLOAD)
    PUBLIC = os.path.join(export_game.REPO, 'samples', 'public', city, 'landmarks')
    only = argv[argv.index('--only') + 1].split(',') if '--only' in argv else None
    if only:
        for n in set(models.LANDMARKS) - set(only):
            del models.LANDMARKS[n]
    default = os.path.join(HERE, '..', 'out', 'landmarks-only' if only else 'landmarks' if city == 'atlanta' else f'landmarks-{city}')
    out = os.path.abspath(argv[argv.index('--out') + 1] if '--out' in argv else default)
    os.makedirs(out, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    tiles = materials.paint(out)
    mats = materials.blender_materials(tiles)
    levels = build_all(mats)
    stats = {}
    for name, lv in levels.items():
        path = os.path.join(out, name + '.glb')
        export(list(lv.values()), path)
        stats[name] = check(name, path, not only or '--game' in argv)
        print(f'{name:16s}' + ''.join(f'{stats[name][lod]["triangles"]:>7}' for lod in levels_of(name)))
    print('check:', len(stats), 'landmarks at every level')
    if not only or '--game' in argv:
        used = used_tiles(stats)
        sizes = write_game(out, tiles, used, stats)
        print('game files:', sizes)
        phone = getattr(mod, 'PHONE', False)
        if phone and only:
            print(f'{PHONE} still has these landmarks as they were: it needs a run without --only')
        doc = manifest(stats, sizes, used, phone_file(levels, out) if phone and not only else None, bool(only))
        if LIT:
            doc = night_layer(out, used, sizes, doc, stats)
        with open(os.path.join(out, 'stats.json'), 'w') as f:
            json.dump(dict(levels=stats, files=sizes, manifest=doc), f, indent=1)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, 'landmarks.blend'), compress=True)
    if '--no-render' in argv:
        return
    import pictures
    pictures.contact_sheet(levels, stats, out)
    pictures.near_views(levels, stats, out)
    if only:
        return
    pictures.skyline(levels, out)
    pictures.lineup(levels, stats, out)


if __name__ == '__main__':
    main()
