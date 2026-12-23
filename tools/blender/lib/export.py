"""glTF export, statistics and the car contract (tools/blender/README.md).

export_glb(path)            every object in the scene, modifiers applied, +Y up, extras on (custom properties)
stats(glb_path, json_path)  triangles per object and in total, bounding box (glTF frame), materials, glb bytes
check_contract(glb_path)    reads the written .glb back and raises ContractError listing every broken rule
"""
import json
import math
import os
import struct

import bpy
from mathutils import Matrix, Quaternion, Vector

WHEELS = ('WheelFrontL', 'WheelFrontR', 'WheelRearL', 'WheelRearR')
MATERIALS = ('Paint 1', 'Glass', 'Headlight', 'Brakelight', 'Signallight', 'License')
EXTRAS = ('L', 'W', 'H', 'WB', 'track', 'wheelR', 'ohF')
TRI_MIN, TRI_MAX = 15000, 60000
PLAYER_MAX = 200000        # the driven car's own level (a car script's --player)


class ContractError(Exception):
    pass


def export_glb(path):
    os.makedirs(os.path.dirname(path) or '.', exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', export_apply=True, export_yup=True, export_extras=True,
        export_cameras=False, export_lights=False, export_tangents=False, export_normals=True,
        export_materials='EXPORT', use_selection=False)
    return path


def _tris(ob, dg):
    ev = ob.evaluated_get(dg)
    me = ev.to_mesh()
    me.calc_loop_triangles()
    n = len(me.loop_triangles)
    ev.to_mesh_clear()
    return n


def stats(glb_path, json_path):
    dg = bpy.context.evaluated_depsgraph_get()
    per = {}
    for ob in bpy.context.scene.objects:
        if ob.type == 'MESH':
            per[ob.name] = _tris(ob, dg)
    g = read_glb(glb_path)
    lo, hi = g['bounds']
    out = {
        'triangles': {'total': sum(per.values()), 'objects': dict(sorted(per.items()))},
        'triangles_glb': g['triangles'],
        'bbox_gltf': {'min': [round(v, 4) for v in lo], 'max': [round(v, 4) for v in hi],
                      'size': [round(b - a, 4) for a, b in zip(lo, hi)]},
        'materials': sorted(m.get('name', '') for m in g['json'].get('materials', [])),
        'extras': g['root_extras'],
        'glb_bytes': os.path.getsize(glb_path),
    }
    with open(json_path, 'w') as f:
        json.dump(out, f, indent=2)
    return out


# ---- reading the .glb back (the contract is checked on the file the engine loads)

def read_glb(path):
    with open(path, 'rb') as f:
        data = f.read()
    magic, _, _ = struct.unpack_from('<III', data, 0)
    assert magic == 0x46546C67, 'not a glb'
    n, _ = struct.unpack_from('<II', data, 12)
    js = json.loads(data[20:20 + n])
    nodes = js['nodes']
    acc = js['accessors']
    parents = {}
    for i, nd in enumerate(nodes):
        for c in nd.get('children', []):
            parents[c] = i

    def local(nd):
        if 'matrix' in nd:
            m = nd['matrix']
            return Matrix([m[0:4], m[4:8], m[8:12], m[12:16]]).transposed()
        t = Vector(nd.get('translation', (0, 0, 0)))
        r = nd.get('rotation', (0, 0, 0, 1))
        s = nd.get('scale', (1, 1, 1))
        q = Quaternion((r[3], r[0], r[1], r[2]))
        return Matrix.Translation(t) @ q.to_matrix().to_4x4() @ Matrix.Diagonal((*s, 1))

    def world(i):
        m = local(nodes[i])
        while i in parents:
            i = parents[i]
            m = local(nodes[i]) @ m
        return m

    info = {}
    tris, lo, hi = 0, Vector((1e9,) * 3), Vector((-1e9,) * 3)
    for i, nd in enumerate(nodes):
        if 'mesh' not in nd:
            continue
        w = world(i)
        nlo, nhi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
        t = 0
        mats = []
        for p in js['meshes'][nd['mesh']]['primitives']:
            a = acc[p['attributes']['POSITION']]
            cnt = acc[p['indices']]['count'] if 'indices' in p else a['count']
            t += cnt // 3
            mats.append(js['materials'][p['material']].get('name', '') if 'material' in p else '')
            for cx in (a['min'][0], a['max'][0]):
                for cy in (a['min'][1], a['max'][1]):
                    for cz in (a['min'][2], a['max'][2]):
                        v = w @ Vector((cx, cy, cz))
                        nlo, nhi = Vector(map(min, nlo, v)), Vector(map(max, nhi, v))
        tris += t
        lo, hi = Vector(map(min, lo, nlo)), Vector(map(max, hi, nhi))
        info[i] = {'name': nd.get('name', ''), 'tris': t, 'lo': nlo, 'hi': nhi, 'materials': mats}
    scene = js['scenes'][js.get('scene', 0)]
    roots = scene['nodes']
    root_extras = nodes[roots[0]].get('extras', {}) if len(roots) == 1 else {}
    return {'json': js, 'nodes': nodes, 'parents': parents, 'mesh_nodes': info, 'world': world,
            'triangles': tris, 'bounds': (list(lo), list(hi)), 'roots': roots, 'root_extras': root_extras}


def check_contract(glb_path, tri_min=TRI_MIN, tri_max=TRI_MAX, tol=0.006):
    g = read_glb(glb_path)
    js, nodes, info = g['json'], g['nodes'], g['mesh_nodes']
    bad = []
    names = {nd.get('name', ''): i for i, nd in enumerate(nodes)}
    # one root, carrying the measured dimensions
    if len(g['roots']) != 1:
        bad.append(f'expected one root node, found {len(g["roots"])}')
    missing = [k for k in EXTRAS if k not in g['root_extras']]
    if missing:
        bad.append(f'root extras missing {missing}')
    # materials
    mat_names = {m.get('name', '') for m in js.get('materials', [])}
    for m in MATERIALS:
        if m not in mat_names:
            bad.append(f'material "{m}" missing')
    if any('Emblem' in n for n in names):
        bad.append('a node named *Emblem* would be hidden by the loader')
    # wheels: named nodes, no rotation, origin at the centre of their parts, the parts spin about local X
    centres = {}
    for w in WHEELS:
        if w not in names:
            bad.append(f'wheel node {w} missing')
            continue
        i = names[w]
        nd = nodes[i]
        r = nd.get('rotation', (0, 0, 0, 1))
        if max(abs(r[0]), abs(r[1]), abs(r[2]), abs(abs(r[3]) - 1)) > 1e-4 or 'matrix' in nd:
            bad.append(f'{w} has a rotation: the loader clears it')
        sub = _subtree(nodes, i)
        parts = [info[k] for k in sub if k in info]
        if not parts:
            bad.append(f'{w} has no mesh')
            continue
        lo = Vector(map(min, *[p['lo'] for p in parts])) if len(parts) > 1 else parts[0]['lo']
        hi = Vector(map(max, *[p['hi'] for p in parts])) if len(parts) > 1 else parts[0]['hi']
        c = (lo + hi) / 2
        o = g['world'](i).to_translation()
        if (c - o).length > tol:
            bad.append(f'{w} origin {tuple(round(v, 3) for v in o)} is not the centre of its parts {tuple(round(v, 3) for v in c)}')
        if abs((hi.y - lo.y) - (hi.z - lo.z)) > tol:
            bad.append(f'{w} is not round about local X (height {hi.y - lo.y:.3f}, length {hi.z - lo.z:.3f})')
        centres[w] = (o, (hi.y - lo.y) / 2, lo.y)
    if len(centres) == 4:
        fl, fr, rl, rr = (centres[w][0] for w in WHEELS)
        if not (fl.z < rl.z and fr.z < rr.z):
            bad.append('the front wheels must be at smaller z than the rear (the car faces -Z)')
        if not (fl.x < 0 < fr.x and rl.x < 0 < rr.x):
            bad.append('the L wheels must be at x < 0 and the R wheels at x > 0')
        ground = min(c[2] for c in centres.values())
        if abs(ground) > tol:
            bad.append(f'lowest tyre point at y = {ground:.4f}, expected 0')
        mid = (fl + fr + rl + rr) / 4
        if abs(mid.x) > tol or abs(mid.z) > tol:
            bad.append(f'origin is not mid-wheelbase, centred: wheel centres average {tuple(round(v, 3) for v in mid)}')
        ex = g['root_extras']
        if 'WB' in ex and abs((rl.z - fl.z) - ex['WB']) > 0.01:
            bad.append(f'extras WB {ex["WB"]} differs from the wheels ({rl.z - fl.z:.3f})')
    lo, hi = g['bounds']
    if abs(lo[1]) > 0.02:
        bad.append(f'lowest point of the model at y = {lo[1]:.3f}: it should sit on the ground')
    if abs(lo[0] + hi[0]) > 0.02:
        bad.append('model is not centred left-right')
    if not tri_min <= g['triangles'] <= tri_max:
        bad.append(f'{g["triangles"]} triangles, budget {tri_min}..{tri_max}')
    # lamp materials must be used by some mesh (the loader finds lamps by material)
    used = {m for v in info.values() for m in v['materials']}
    for m in MATERIALS:
        if m in mat_names and m not in used:
            bad.append(f'material "{m}" is not used by any mesh')
    if bad:
        raise ContractError('car contract broken:\n  - ' + '\n  - '.join(bad))
    return True


def _subtree(nodes, i):
    out, stack = [], [i]
    while stack:
        k = stack.pop()
        out.append(k)
        stack += nodes[k].get('children', [])
    return out
