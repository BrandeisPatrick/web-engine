"""stepvan: a walk-in delivery step van (the tall parcel and bakery truck), built from code.

  blender -b --factory-startup -P tools/blender/cars/stepvan.py -- [--out dir] [--no-render] [--views a,b]
      [--no-export]

Writes stepvan.blend, stepvan_<view>.png previews (EEVEE), stepvan.glb and stats.json into tools/blender/out/stepvan/
(or --out), then checks the glb against the car contract (tools/blender/README.md) and the Livery contract.

  1. build_shell(): the body as one rounded extrusion of stepvan_shape's side profile (rows from shell_row; the
     flat side built in columns under the rounding's vertices, down to the bottom edge with the square arches),
     mirrored, an inward lip on the open bottom edge. Smooth shaded, no subdivision: support loops either side of the rounding keep
     the edges crisp and the faces flat.
  2. cut_panels(): outlines cut into that skin with lib/cut.py: Livery zone, windscreen with its frit, the cab
     glass in black seals, lamps, grille area and the roll-up door (stepvan_detail.openings). Glass and lamps
     are split off as their own objects.
  3. stepvan_detail.py: bumpers, plates, door slats, underside, the cab block and the wheels (STEEL_19; the rear
     nodes carry dual pairs).

Livery: the faces of material `Livery` carry the first UV set in three bands (LIVERY_UV): left side v 2/3..1,
right side v 1/3..2/3, rear band over the roll-up door v 0..1/3, each filled edge to edge, u left to right and v
upward as seen from outside facing the panel. The root's extras give each panel's size (`livery: {left: [w, h],
right: [w, h], rear: [w, h]}`); check_livery() checks it after the export.
"""
import math
import os
import sys

import bpy
import bmesh
from mathutils import Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib.loft import lerp  # noqa: E402
from lib import studio, export, cut, kit  # noqa: E402
from lib.cut import View  # noqa: E402
from lib.kit import M  # noqa: E402
import stepvan_shape as S  # noqa: E402
import stepvan_detail as detail  # noqa: E402

# ---------------------------------------------------------------- materials (glTF-exportable Principled only)
WHITE = (0.82, 0.82, 0.80)
MAT_SPEC = {
    'Paint 1': dict(color=WHITE, rough=0.35, coat=0.4),
    'Livery': dict(color=WHITE, rough=0.35, coat=0.4),
    'Door Slat': dict(color=(0.62, 0.63, 0.64), metal=0.6, rough=0.4),
    'Glass': dict(color=(0.02, 0.025, 0.03), rough=0.03, alpha=0.55),
    'Headlight': dict(color=(0.30, 0.33, 0.37), rough=0.08, emit=0.3, emit_color=(0.8, 0.85, 0.9)),
    'Brakelight': dict(color=(0.60, 0.02, 0.02), rough=0.15, emit=0.5, emit_color=(1.0, 0.04, 0.02)),
    'Signallight': dict(color=(0.90, 0.45, 0.05), rough=0.15),
    'License': dict(color=(0.85, 0.85, 0.82), rough=0.4),
    'Trim Black': dict(color=(0.025, 0.025, 0.027), rough=0.65),
    'Gloss Black': dict(color=(0.008, 0.008, 0.010), rough=0.06, coat=1.0),
    'Chrome': dict(color=(0.82, 0.83, 0.85), metal=1.0, rough=0.12),
    'Tyre': dict(color=(0.025, 0.025, 0.025), rough=0.85),
    'Rim': dict(color=(0.72, 0.72, 0.70), metal=0.3, rough=0.4),           # painted steel
    'Rim Dark': dict(color=(0.10, 0.10, 0.11), metal=0.6, rough=0.45),
    'Brake': dict(color=(0.28, 0.28, 0.29), metal=1.0, rough=0.45),
    'Caliper': dict(color=(0.10, 0.10, 0.11), rough=0.5),
    'Interior': dict(color=(0.035, 0.035, 0.04), rough=0.8),
    'Underbody': dict(color=(0.03, 0.03, 0.03), rough=0.9),
}
BODY_SLOTS = ('Paint 1', 'Livery', 'Trim Black', 'Gloss Black', 'Door Slat', 'Glass', 'Headlight', 'Brakelight',
              'Signallight')
SLOT = {n: i for i, n in enumerate(BODY_SLOTS)}
LIVERY_UV = {'left': (0.0, 2 / 3, 1.0, 1.0), 'right': (0.0, 1 / 3, 1.0, 2 / 3), 'rear': (0.0, 0.0, 1.0, 1 / 3)}   # u0 v0 u1 v1
LIP = 0.035                         # the open bottom edge turns inward this far
GRID = 0.30                         # the flat side's rows: the cutter only looks at faces near an outline


# ---------------------------------------------------------------- the body shell
def build_shell():
    bm = bmesh.new()
    rows = [[bm.verts.new(c) for c in S.shell_row(*p)] for p in S.profile()]
    for a, b in zip(rows, rows[1:]):
        for k in range(len(a) - 1):
            bm.faces.new((a[k], b[k], b[k + 1], a[k + 1]))
    # the flat side in columns, one under each vertex where the rounding meets it, zipped together with triangles
    ring = [r[-1] for r in rows]
    f = max(i for i, v in enumerate(ring) if v.co.y > S.SIDE_F - 0.02)       # the nose and tail edges (and the
    l = min(i for i, v in enumerate(ring) if v.co.y < S.SIDE_R + 0.02)       # start of their roundings) end it
    cols = [ring[:f + 1]]
    for v in ring[f + 1:l]:
        zb, zt = S.bottom_z(v.co.y), v.co.z
        n = max(1, math.ceil((zt - zb) / GRID))
        zs = [zb, zb + S.SUPPORT] + [lerp(zb, zt, k / n) for k in range(1, n)] + [zt - S.SUPPORT]
        cols.append([bm.verts.new((S.HALF, v.co.y, z)) for z in zs] + [v])
    cols.append(ring[l:][::-1])
    for a, b in zip(cols, cols[1:]):
        h = lambda c, k: (c[k].co.z - c[0].co.z) / (c[-1].co.z - c[0].co.z)   # noqa: E731
        i = j = 0
        while i < len(a) - 1 or j < len(b) - 1:
            if j == len(b) - 1 or (i < len(a) - 1 and h(a, i + 1) <= h(b, j + 1)):
                bm.faces.new((a[i], a[i + 1], b[j]))
                i += 1
            else:
                bm.faces.new((a[i], b[j + 1], b[j]))
                j += 1
    # every face above is wound to face out; the mirrored half is turned out too if the mirror left it facing in
    bmesh.ops.mirror(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], axis='X', merge_dist=1e-4)
    bm.normal_update()
    left = [f for f in bm.faces if f.calc_center_median().x < 0]
    if sum(f.normal.x for f in left if f.calc_center_median().x < -1.0) > 0:
        bmesh.ops.reverse_faces(bm, faces=left)
        bm.normal_update()
    # the open bottom edge turns inward: a lip with some thickness
    edges = [e for e in bm.edges if e.is_boundary]
    off = {}
    for e in edges:
        for v in e.verts:
            if v not in off:
                nrm = v.normal.copy()
                if abs(v.co.x) < 1e-5:
                    nrm.x = 0
                off[v] = -nrm.normalized() * LIP
    res = bmesh.ops.extrude_edge_only(bm, edges=edges)
    for v in (g for g in res['geom'] if isinstance(g, bmesh.types.BMVert)):
        for e in v.link_edges:
            o = e.other_vert(v)
            if o in off:
                v.co = o.co + off[o]
                break
    for f in bm.faces:
        f.smooth = True
    bm.normal_update()
    me = bpy.data.meshes.new(S.NAME + '_body')
    bm.to_mesh(me)
    bm.free()
    for name in BODY_SLOTS:
        me.materials.append(M[name])
    return kit.add_object(S.NAME + '_body', me)


# ---------------------------------------------------------------- outlines
SIDE, REAR = View.side(), View.rear()


def cut_panels(shell):
    """Cut every outline into the right half of the skin, mirror it, split the glass and the lamps off.
    Returns the split-off objects."""
    me = shell.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.normal_update()
    c = cut.Cutter(bm)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().x < 0], context='FACES')

    def area(view, outline, slot, frame=None, frame_slot='Trim Black'):
        if frame:
            outer = cut.offset(outline, -frame)
            c.cut(view, outer, closed=True)
            for f in c.inside(view, outer):
                f.material_index = SLOT[frame_slot]
        c.cut(view, outline, closed=True)
        for f in c.inside(view, outline):
            f.material_index = SLOT[slot]

    side, rear = detail.livery_outlines()
    for o in side:
        area(SIDE, o, 'Livery')
    for o in rear:
        area(REAR, o, 'Livery')
    area(detail.FRONT, detail.windscreen_outline(), 'Glass', frame=0.035, frame_slot='Gloss Black')
    for o in detail.cab_glass():
        area(SIDE, o, 'Glass', frame=0.02)
    for view, outline, slot in detail.openings():
        area(view, outline, slot)
    c.mirror()
    clear = []
    for slot, name in (('Glass', 'glass'), ('Headlight', 'headlamps'), ('Brakelight', 'taillamps'),
                       ('Signallight', 'signals')):
        ob = cut.split_off(bm, [f for f in bm.faces if f.material_index == SLOT[slot]], f'{S.NAME}_{name}', M[slot])
        c.keep_normals(ob.data)
        clear.append(ob)
    clear[0].visible_shadow = False
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    c.keep_normals(me)
    return clear


# ---------------------------------------------------------------- the Livery UV contract (as cars/van.py)
def _islands(me):
    """The Livery faces by panel: rear (facing back), right side (x > 0), left side."""
    out = {}
    for p in me.polygons:
        if p.material_index == SLOT['Livery']:
            key = 'rear' if p.normal.y < -0.5 else 'right' if p.center.x > 0 else 'left'
            out.setdefault(key, []).append(p)
    return out


def _across(key):
    """The body axis that runs left to right for a person outside the van facing that panel."""
    return (lambda v: v.y) if key == 'right' else (lambda v: -v.y) if key == 'left' else (lambda v: v.x)


def map_livery(me):
    """UVs for the Livery faces (first UV set): each panel fills its LIVERY_UV band edge to edge, u left to right
    and v bottom to top as seen from outside facing it. Other faces get (0, 0). Returns each panel's real size
    [width, height] in metres, for the root's extras."""
    uv = me.uv_layers.new(name='UVMap')
    sizes = {}
    for key, polys in _islands(me).items():
        u0, v0, u1, v1 = LIVERY_UV[key]
        co = [me.vertices[i].co for i in {i for p in polys for i in p.vertices}]
        a = _across(key)
        amin, amax = min(map(a, co)), max(map(a, co))
        zmin, zmax = min(v.z for v in co), max(v.z for v in co)
        sizes[key] = [round(amax - amin, 3), round(zmax - zmin, 3)]
        for p in polys:
            for li in p.loop_indices:
                v = me.vertices[me.loops[li].vertex_index].co
                uv.data[li].uv = (lerp(u0, u1, (a(v) - amin) / (amax - amin)), lerp(v0, v1, (v.z - zmin) / (zmax - zmin)))
    return sizes


def check_livery(me, extras, eps=0.002):
    """The livery contract: three panels, each inside and filling its band, none mirrored; sizes in the extras."""
    bad = []
    isl = _islands(me)
    uv = me.uv_layers[0].data
    for key, (u0, v0, u1, v1) in LIVERY_UV.items():
        if key not in isl:
            bad.append(f'no {key} panel')
            continue
        loops = [(uv[li].uv, me.vertices[me.loops[li].vertex_index].co) for p in isl[key] for li in p.loop_indices]
        us, vs = [t[0].x for t in loops], [t[0].y for t in loops]
        if min(us) < u0 - eps or max(us) > u1 + eps or min(vs) < v0 - eps or max(vs) > v1 + eps:
            bad.append(f'{key} panel leaves its band')
        if min(us) > u0 + eps or max(us) < u1 - eps or min(vs) > v0 + eps or max(vs) < v1 - eps:
            bad.append(f'{key} panel does not fill its band')
        a = _across(key)
        lo, hi = min(loops, key=lambda t: a(t[1])), max(loops, key=lambda t: a(t[1]))
        bot, top = min(loops, key=lambda t: t[1].z), max(loops, key=lambda t: t[1].z)
        if not (lo[0].x < hi[0].x and bot[0].y < top[0].y):
            bad.append(f'{key} panel is mirrored')
        size = extras.get('livery', {}).get(key)
        if not (size and len(size) == 2 and min(size) > 0):
            bad.append(f'extras livery.{key} missing')
    if bad:
        raise export.ContractError('livery contract broken:\n  - ' + '\n  - '.join(bad))
    return True


# ---------------------------------------------------------------- assemble, measure, export
def measure(root, wheels):
    dg = bpy.context.evaluated_depsgraph_get()
    skip = S.NAME + '_plate'
    wheel_parts = {o for w in wheels for o in w.children_recursive}
    lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
    for ob in bpy.context.scene.objects:
        if ob.type != 'MESH' or ob.name.startswith(skip) or ob in wheel_parts:
            continue
        ev = ob.evaluated_get(dg)
        me = ev.to_mesh()
        for v in me.vertices:
            w = ob.matrix_world @ v.co
            lo, hi = Vector(map(min, lo, w)), Vector(map(max, hi, w))
        ev.to_mesh_clear()
    c = {w.name: w.matrix_world.translation for w in wheels}
    dims = {
        'L': hi.y - lo.y, 'W': hi.x - lo.x, 'H': hi.z,
        'WB': c['WheelFrontL'].y - c['WheelRearL'].y,
        'track': c['WheelFrontR'].x - c['WheelFrontL'].x,
        'trackRear': c['WheelRearR'].x - c['WheelRearL'].x,
        'wheelR': S.TYRE_R, 'ohF': hi.y - c['WheelFrontL'].y, 'ohR': c['WheelRearL'].y - lo.y,
        'clearance': lo.z,
    }
    for k, v in dims.items():
        root[k] = round(v, 3)
    return dims


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    kit.materials(MAT_SPEC)
    root = kit.add_object(S.NAME, None)
    shell = build_shell()
    parts = [shell] + cut_panels(shell)
    root['livery'] = map_livery(shell.data)
    parts += detail.build_exterior() + [detail.build_underside(), detail.build_cab()]
    wheels = detail.build_wheels()
    for p in parts + wheels:
        p.parent = root
    bpy.context.view_layer.update()
    return root, measure(root, wheels)


def close_views():
    """Close-ups for this van (camera, target, lens), merged into studio.CLOSE: name them in --views."""
    fa, ra = S.Y_FA, S.Y_RA
    return {
        'sv_nose': ((-2.4, fa + 3.6, 1.6), (0.0, fa + 0.6, 1.1), 40),
        'sv_cab': ((-3.6, fa + 1.2, 1.9), (-1.0, fa - 0.5, 1.6), 40),
        'sv_arch': ((-3.0, ra + 1.2, 0.8), (-1.0, ra, 0.6), 45),
        'sv_tail': ((-2.6, S.Y_TAIL - 3.6, 2.0), (0.0, S.Y_TAIL, 1.4), 40),
    }


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    out, render, do_export, views = None, True, True, None
    i = 0
    while i < len(argv):
        if argv[i] == '--out':
            out = argv[i + 1]
            i += 1
        elif argv[i] == '--views':
            views = argv[i + 1].split(',')
            i += 1
        elif argv[i] == '--no-render':
            render = False
        elif argv[i] == '--no-export':
            do_export = False
        i += 1
    out = os.path.abspath(out or os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'out', S.NAME))
    os.makedirs(out, exist_ok=True)
    root, dims = build()
    studio.CLOSE.update(close_views())
    print('dims', {k: round(v, 3) for k, v in dims.items()})
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, S.NAME + '.blend'))
    if render:
        studio.render_previews(out, S.NAME, views=views)
    if do_export:
        glb = export.export_glb(os.path.join(out, S.NAME + '.glb'))
        st = export.stats(glb, os.path.join(out, 'stats.json'))
        print('triangles', st['triangles']['total'], 'glb bytes', st['glb_bytes'])
        export.check_contract(glb)
        check_livery(bpy.data.objects[S.NAME + '_body'].data, st['extras'])
        print('contract OK, livery OK', st['extras']['livery'])


if __name__ == '__main__':
    main()
