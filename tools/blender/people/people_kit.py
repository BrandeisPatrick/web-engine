"""people_kit: the pedestrians of the city demos, sculpted, dressed, rigged and animated from code.

  python people_kit.py [--out dir] [--jobs n] [--only a,b] [--no-files]      (bpy from PyPI: README.md; --no-files: build the parts, write no game files)

Builds every part (parts.py) at four levels and the clips (motion.py), and writes
  samples/public/people/people.glb       every part at every level: meshes <part>.near / .mid / .low / .far on one
                                         skeleton of 30 bones, and the clips; meshopt-compressed (gltfpack)
  samples/public/people/people-lite.glb  the phones' file: the parts of LITE without their near level, the clips of LITE
The parts are kept in <out>/cache until a source file changes. The contract is README.md beside this file; check() reads
the files back and raises on a broken rule.
"""
import json
import os
import subprocess
import sys

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.dirname(HERE)]
import body as B  # noqa: E402
import motion  # noqa: E402
import parts  # noqa: E402

REPO = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
PUBLIC = os.path.join(REPO, 'samples', 'public', 'people')
FILES = {'people.glb': 6_000_000, 'people-lite.glb': 400_000}
LITE = ['head_m1', 'head_m2', 'head_m4', 'head_f1', 'head_f2', 'head_f3', 'hands_m', 'hands_f', 'hair_crop', 'hair_parted', 'hair_receding', 'hair_afro', 'hair_bob', 'hair_long', 'hair_ponytail', 'hat_cap',
        'tee_m', 'shirt_m', 'suit_m', 'hoodie_m', 'coat_m', 'tee_f', 'dress_f', 'blouse_f', 'coat_f', 'sweater_f', 'trousers_m', 'jeans_m', 'shorts_m', 'jeans_f', 'skirt_f', 'legs_f', 'shorts_f', 'oxford_m', 'trainer_m', 'trainer_f', 'flat_f',
        'backpack_m', 'tote_f']
LITE_CLIPS = ['walk', 'stroll', 'senior', 'idle', 'wait', 'talk', 'shuffle', 'aside', 'sit']
GLTFPACK = ['node', os.environ.get('GLTFPACK') or os.path.join(REPO, 'node_modules', 'gltfpack', 'cli.js'), '-cc', '-kn', '-km', '-ke', '-vpf', '-vn', '8', '-vc', '8', '-af', '30', '-at', '14', '-ar', '12']


def make_parts(names, cache, jobs):
    todo = [n for n in names if not os.path.exists(os.path.join(cache, f'{n}-{parts.source()}.pkl'))]
    env = dict(os.environ, OMP_NUM_THREADS='1', OPENBLAS_NUM_THREADS='1', PYTHONDONTWRITEBYTECODE='1')
    run = [subprocess.Popen([sys.executable, os.path.join(HERE, 'parts.py'), cache] + todo[i::jobs], env=env) for i in range(jobs) if todo[i::jobs]]
    if any(p.wait() for p in run):
        raise SystemExit('a part failed')
    return {n: parts.cached(n, cache) for n in names}


# ------------------------------------------------------------------ the scene
def skeleton():
    """The armature: every bone's frame is the world's (its tail along +y), so a pose is a plain turn and move."""
    a = bpy.data.armatures.new('people')
    ob = bpy.data.objects.new('people', a)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT')
    for n, par, h in B.BONES:
        b = a.edit_bones.new(n)
        b.head, b.tail = h, (h[0], h[1] + .05, h[2])
        if par:
            b.parent = a.edit_bones[par]
    bpy.ops.object.mode_set(mode='OBJECT')
    return ob


def add_mesh(name, L, rig, mat):
    me = bpy.data.meshes.new(name)
    me.from_pydata(L['v'].tolist(), [], L['t'].tolist())
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    me.normals_split_custom_set_from_vertices(L['n'].tolist())
    c = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    c.data.foreach_set('color', L['col'].astype(np.float32).ravel())
    me.color_attributes.active_color = c
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    ob.parent = rig
    ob.modifiers.new('rig', 'ARMATURE').object = rig
    W = L['w'].copy()
    I = np.argsort(-W, 1)[:, 4:]
    np.put_along_axis(W, I, 0, 1)
    W /= W.sum(1, keepdims=True)
    for i, (bn, _, _) in enumerate(B.BONES):
        w = np.round(W[:, i] * 50) / 50
        if not w.any():
            continue
        g = ob.vertex_groups.new(name=bn)
        for x in np.unique(w):
            if x > 0:
                g.add(np.nonzero(w == x)[0].tolist(), float(x), 'REPLACE')
    return ob


def add_clips(rig, names):
    from mathutils import Matrix
    rig.animation_data_create()
    par = motion.PARENT
    for nm in names:
        sec = motion.CLIPS[nm][0]
        n = max(2, round(sec * motion.FPS))
        act = bpy.data.actions.new(nm)
        rig.animation_data.action = act
        rot, loc = np.zeros((n + 1, len(B.BONES), 4)), np.zeros((n + 1, len(B.BONES), 3))
        for f in range(n + 1):
            R, t = motion.sample(nm, (f % n) / n)
            G = np.tile(np.eye(4), (len(R), 1, 1))
            G[:, :3, :3], G[:, :3, 3] = R, t + np.einsum('ijk,ik->ij', R, B.REST)
            for i in range(len(R)):
                P = np.linalg.inv(G[par[i]]) if par[i] >= 0 else np.eye(4)
                M = P @ G[i]
                q = Matrix(M.tolist()).to_quaternion()
                if f and np.dot(q, rot[f - 1, i]) < 0:
                    q.negate()
                rot[f, i] = q
                loc[f, i] = M[:3, 3] - (B.REST[i] - (B.REST[par[i]] if par[i] >= 0 else 0))
        slot = act.slots.new('OBJECT', rig.name)
        rig.animation_data.action_slot = slot
        bag = act.layers.new('l').strips.new(type='KEYFRAME').channelbag(slot, ensure=True)
        for i, (bn, _, _) in enumerate(B.BONES):
            rig.pose.bones[bn].rotation_mode = 'QUATERNION'
            chans = [('rotation_quaternion', rot[:, i])]
            if np.abs(loc[:, i]).max() > 1e-5:
                chans.append(('location', loc[:, i]))
            for path, v in chans:
                for k in range(v.shape[1]):
                    fc = bag.fcurves.new(f'pose.bones["{bn}"].{path}', index=k)
                    fc.keyframe_points.add(n + 1)
                    fc.keyframe_points.foreach_set('co', np.stack([np.arange(n + 1), v[:, k]], 1).ravel())
                    fc.keyframe_points.foreach_set('interpolation', np.ones(n + 1, np.int32))
                    fc.update()
        rig.animation_data.action = None
        tr = rig.animation_data.nla_tracks.new()
        tr.name = nm
        st = tr.strips.new(nm, 0, act)
        st.action_slot = slot
        tr.mute = True


def export(path, objects):
    for o in bpy.context.scene.objects:
        o.select_set(o in objects)
    bpy.context.scene.render.fps = motion.FPS
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_extras=True, export_apply=False, export_normals=True, export_tangents=False, export_materials='EXPORT',
                              export_image_format='NONE', export_animations=True, export_animation_mode='NLA_TRACKS', export_force_sampling=False, export_optimize_animation_size=True, export_skins=True,
                              export_influence_nb=4, export_all_influences=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_def_bones=False, export_rest_position_armature=True)


# ------------------------------------------------------------------ the files

def check(path, names, levels, clips, most):
    """Every part and level there, the skeleton whole, the clips named, within its bytes."""
    import struct
    b = open(path, 'rb').read()
    js = json.loads(b[20:20 + struct.unpack('<I', b[12:16])[0]])
    have = {n.get('name') for n in js['nodes']}
    bad = [f'{n}.{lv}' for n in names for lv in levels if (n, lv) in ALL and f'{n}.{lv}' not in have]
    bad += [f'bone {n}' for n, _, _ in B.BONES if n not in have]
    bad += [f'clip {c}' for c in clips if c not in {a.get('name') for a in js.get('animations', [])}]
    if len(b) > most:
        bad.append(f'{len(b)} bytes, budget {most}')
    if bad:
        raise SystemExit(f'{path}: ' + ', '.join(bad))
    return len(b)


ALL = set()


def main():
    argv = sys.argv[1:]
    arg = lambda k, d: argv[argv.index(k) + 1] if k in argv else d
    out = os.path.abspath(arg('--out', os.path.join(HERE, '..', 'out', 'people')))
    names = arg('--only', '').split(',') if '--only' in argv else list(parts.PARTS)
    built = make_parts(names, os.path.join(out, 'cache'), int(arg('--jobs', os.cpu_count() or 4)))
    stats = {}
    for n in names:
        stats[n] = {lv: len(L['t']) for lv, L in zip(parts.LEVELS, built[n]) if L}
        ALL.update((n, lv) for lv in stats[n])
    json.dump(stats, open(os.path.join(out, 'stats.json'), 'w'), indent=0)
    if '--no-files' in argv:
        return print(json.dumps(stats))
    os.makedirs(PUBLIC, exist_ok=True)
    for file, most in FILES.items():
        lite = 'lite' in file
        use, lvs, clips = ([n for n in LITE if n in names], ('mid', 'low', 'far'), LITE_CLIPS) if lite else (names, parts.LEVELS, list(motion.CLIPS))
        bpy.ops.wm.read_factory_settings(use_empty=True)
        rig = skeleton()
        mat = bpy.data.materials.new('People')
        obs = [add_mesh(f'{n}.{lv}', L, rig, mat) for n in use for lv, L in zip(parts.LEVELS, built[n]) if L and lv in lvs]
        add_clips(rig, clips)
        rig['clips'] = json.dumps({c: [motion.CLIPS[c][0], motion.CLIPS[c][2]] for c in clips})
        rig['slots'] = json.dumps(parts.SLOTS)
        rig['seat'] = motion.SEAT
        raw = os.path.join(out, file)
        export(raw, [rig] + obs)
        subprocess.run(GLTFPACK + ['-i', raw, '-o', os.path.join(PUBLIC, file)], check=True)
        size = check(os.path.join(PUBLIC, file), use, lvs, clips, most)
        print(f'{file}: {len(use)} parts, {len(clips)} clips, {os.path.getsize(raw)} bytes plain, {size} packed', flush=True)


if __name__ == '__main__':
    main()
