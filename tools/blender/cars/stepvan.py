"""stepvan: a walk-in delivery step van (the tall parcel and bakery truck), built from code.

  blender -b --factory-startup -P tools/blender/cars/stepvan.py -- [--out dir] [--no-render] [--views a,b]
      [--no-export] [--beauty | --beauty-draft]

Writes stepvan.blend, stepvan_<view>.png previews (EEVEE), stepvan.glb and stats.json into tools/blender/out/stepvan/
(or --out), then checks the glb against the car contract (tools/blender/README.md) and the Livery contract.
--beauty adds stepvan_beauty.png, the one Cycles render; --beauty-draft the same set-up with EEVEE.

  1. build_shell(): the body as one rounded extrusion of stepvan_shape's side profile (rows from shell_row; the
     flat side built in columns under the rounding's vertices, down to the bottom edge with the square arches and
     the step wells), mirrored, an inward lip on the open bottom edge. Smooth shaded, no subdivision: support
     loops either side of the rounding keep the edges crisp and the faces flat.
  2. cut_panels(): outlines cut into that skin with lib/cut.py (stepvan_detail's outlines): the Livery zone, the
     split windscreen with its frit, the cab glass in black seals, the shut lines of the sliding cab doors and the
     engine cover (grooved), the door track, handle and fuel filler recesses (pressings), the openings of the
     grille, the headlamps, the tail lamp housings and the roll-up door. Then the box's panel seams (shallower
     grooves down the sides and across the roof) and the rivets beside them.
  3. stepvan_detail.py: everything else.

Livery: the faces of material `Livery` carry the first UV set in three bands (van.LIVERY_UV): left side v 2/3..1,
right side v 1/3..2/3, rear band over the roll-up door v 0..1/3, each filled edge to edge, u left to right and v
upward as seen from outside facing the panel. The root's extras give each panel's size (`livery: {left: [w, h],
right: [w, h], rear: [w, h]}`); van.check_livery() checks it after the export. The seams, the rivets and the part
of the door track inside the zone stay `Livery` with the same planar UVs; the relief there is 3 mm seams, 3 mm
rivets and the 8 mm track.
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
import van  # noqa: E402  (press, and the Livery mapping and its check: the same contract)
import stepvan_shape as S  # noqa: E402
import stepvan_detail as detail  # noqa: E402

# ---------------------------------------------------------------- materials (glTF-exportable Principled only)
WHITE = (0.82, 0.82, 0.80)
MAT_SPEC = {
    'Paint 1': dict(color=WHITE, rough=0.35, coat=0.4),
    'Livery': dict(color=WHITE, rough=0.35, coat=0.4),
    'Door Slat': dict(color=(0.62, 0.63, 0.64), metal=0.6, rough=0.4),         # bare aluminium: roll-up door, rails, treads
    'Glass': dict(color=(0.02, 0.025, 0.03), rough=0.03, alpha=0.55),
    'Headlight': dict(color=(0.80, 0.83, 0.87), rough=0.08, emit=0.6),
    'Brakelight': dict(color=(0.60, 0.02, 0.02), rough=0.15, emit=0.5, emit_color=(1.0, 0.04, 0.02)),
    'Reverselight': dict(color=(0.86, 0.87, 0.88), rough=0.10, metal=0.6),     # the reverse lamp's reflector
    'Signallight': dict(color=(0.90, 0.45, 0.05), rough=0.15),
    'License': dict(color=(0.85, 0.85, 0.82), rough=0.4),
    'Trim Black': dict(color=(0.025, 0.025, 0.027), rough=0.65),
    'Gloss Black': dict(color=(0.008, 0.008, 0.010), rough=0.06, coat=1.0),
    'Chrome': dict(color=(0.82, 0.83, 0.85), metal=1.0, rough=0.12),
    'Lens': dict(color=(0.03, 0.035, 0.04), rough=0.02, alpha=0.12),          # clear lamp cover
    'Reflector': dict(color=(0.42, 0.02, 0.02), rough=0.10),                  # red, never lit
    'Marker': dict(color=(0.85, 0.40, 0.04), rough=0.12),                     # amber clearance lamps, never lit
    'Tyre Tread': dict(color=(0.025, 0.025, 0.025), rough=0.85),          # the tread (the engine sipes it)
    'Tyre Wall': dict(color=(0.03, 0.03, 0.03), rough=0.8),               # sidewalls (the engine letters them)
    'Rim': dict(color=(0.72, 0.72, 0.70), metal=0.3, rough=0.4),              # painted steel
    'Rim Dark': dict(color=(0.10, 0.10, 0.11), metal=0.6, rough=0.45),
    'Brake Disc': dict(color=(0.28, 0.28, 0.29), metal=1.0, rough=0.45),
    'Caliper': dict(color=(0.10, 0.10, 0.11), rough=0.5),
    'Interior': dict(color=(0.035, 0.035, 0.04), rough=0.8),
    'Seat': dict(color=(0.10, 0.105, 0.115), rough=0.9),
    'Underbody': dict(color=(0.03, 0.03, 0.03), rough=0.9),
}
BODY_SLOTS = ('Paint 1', 'Livery', 'Trim Black', 'Gloss Black', 'Glass')
SLOT = {n: i for i, n in enumerate(BODY_SLOTS)}
assert SLOT['Livery'] == van.SLOT['Livery']         # van.map_livery and van.check_livery find the zone by its slot
LIP = 0.035                         # the open bottom edge turns inward this far
GRID = 0.30                         # the flat side's rows: the cutter only looks at faces near an outline
END = 0.045                         # the flat side's first and last column take the ring this close to its ends
SEAM, RIVET = 3, 4                  # cut.GROOVE values: a panel seam's groove, a rivet (1 shut line, 2 pressing)


# ---------------------------------------------------------------- the body shell
def build_shell():
    bm = bmesh.new()
    rows = [[bm.verts.new(c) for c in S.shell_row(*p)] for p in S.profile()]
    for a, b in zip(rows, rows[1:]):
        for k in range(len(a) - 1):
            bm.faces.new((a[k], b[k], b[k + 1], a[k + 1]))
    # the flat side in columns, one under each vertex where the rounding meets it, zipped together with triangles
    ring = [r[-1] for r in rows]
    f = max(i for i, v in enumerate(ring) if v.co.y > S.SIDE_F - END)        # the nose and tail edges (and the
    l = min(i for i, v in enumerate(ring) if v.co.y < S.SIDE_R + END)        # roundings above them) end it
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
SIDE, REAR, TOP = View.side(), View.rear(), View.top()


class Cutter(cut.Cutter):
    """lib.cut's cutter for this coarse skin: its faces are up to GRID across, so the faces an outline crosses can
    have their centres that much further from it."""

    def candidates(self, view, pts, margin=0.25):
        return super().candidates(view, pts, margin)


def cut_panels(shell):
    """Cut every outline into the right half of the skin, mirror it, cut what only one side has, groove the shut
    lines, then the seams, add the rivets and split the glass off. Returns the glass."""
    me = shell.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.normal_update()
    c = Cutter(bm)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().x < 0], context='FACES')

    def paint(faces, slot, only=None):
        for f in faces:
            if only is None or f.material_index == SLOT[only]:
                f.material_index = SLOT[slot]

    def area(view, outline, slot, frame=0.0, frame_slot='Trim Black'):
        if frame:
            outer = cut.offset(outline, -frame)
            c.cut(view, outer, closed=True)
            paint(c.inside(view, outer), frame_slot)
        c.cut(view, outline, closed=True)
        paint(c.inside(view, outline), slot)

    # ---- livery first: nothing cut later may take its faces
    side, rear = detail.livery_outlines()
    area(SIDE, side, 'Livery')
    area(REAR, rear, 'Livery')
    # ---- glass: the windscreen in its frit, a post down its middle; the cab glass in black seals
    ws = detail.windscreen_outline()
    area(detail.FRONT, ws, 'Glass', frame=0.035, frame_slot='Gloss Black')
    post = [(detail.WS_POST, min(z for _, z in ws) - 0.05), (detail.WS_POST, max(z for _, z in ws) + 0.05)]
    c.cut(detail.FRONT, post)
    paint([f for f in c.inside(detail.FRONT, ws) if f.calc_center_median().x < detail.WS_POST], 'Gloss Black')
    for o in detail.cab_glass():
        area(SIDE, o, 'Glass', frame=0.02)
    # ---- shut lines; pressings: the handle recess black, the door track (it runs on into the Livery zone) in
    # the panel's own material and shaded like a seam; openings
    for view, line in detail.shut_lines():
        c.cut(view, line, closed=True, gap=True)
    paint(van.press(c, SIDE, detail.handle_recess(), 0.012, 0.010, hard=True), 'Trim Black')
    for f in van.press(c, SIDE, detail.track_outline(), 0.008, 0.010, hard=True):
        f[c.layer] = SEAM
    holes = detail.openings()
    for view, outline, frame in holes:
        if frame:
            area(view, cut.offset(outline, -frame), 'Trim Black')
        c.cut(view, outline, closed=True)
    # their insides are found only now: a later outline's cut can split a face an earlier one holds
    bmesh.ops.delete(bm, geom=list({f for view, outline, _ in holes for f in c.inside(view, outline)}), context='FACES')
    c.mirror()
    van.press(c, View.side(-1), detail.filler_outline(), 0.014, 0.010, hard=True)      # the driver's side only
    c.groove(0.0045, 0.007, SLOT['Trim Black'])
    # ---- the box's panel seams: shallower grooves in the panel's own material, then the rivets beside them
    c.lines.clear()
    (y0, z0), (y1, z1) = side[0], side[2]
    for y in detail.SEAMS:
        for view in (SIDE, View.side(-1)):
            c.cut(view, [(y, z0 + 0.02), (y, S.Z_EAVE - S.EDGE_R - 0.012)], gap=True)
        c.cut(TOP, [(-S.XH + 0.03, y), (S.XH - 0.03, y)], gap=True)
    for f in c.groove(0.003, 0.003):
        f[c.layer] = SEAM
    for y, zs in detail.rivet_rows():
        for z in zs:
            slot = SLOT['Livery' if y0 + 0.02 < y < y1 - 0.02 and z0 + 0.02 < z < z1 - 0.02 else 'Paint 1']
            for sx in (1, -1):
                tip = bm.verts.new((sx * (S.HALF + 0.003), y, z))
                base = [bm.verts.new((sx * S.HALF, y + 0.007 * math.cos(a), z + 0.007 * math.sin(a)))
                        for a in (sx * math.pi * k / 3 for k in range(6))]
                for a, b in zip(base, base[1:] + base[:1]):
                    f = bm.faces.new((tip, a, b))
                    f.material_index, f.smooth, f[c.layer] = slot, True, RIVET
    glass = cut.split_off(bm, [f for f in bm.faces if f.material_index == SLOT['Glass']], S.NAME + '_glass', M['Glass'])
    glass.visible_shadow = False
    c.keep_normals(glass.data)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    c.keep_normals(me)
    shade_seams(me)
    return [glass]


def shade_seams(me):
    """The seams down the sides and across the roof and the door track: their normals face the ground (as
    van.shade_grooves does for the shut lines in its Livery zone), so they read as darker lines whatever the game
    paints over them."""
    flags = [d.value for d in me.attributes[cut.GROOVE].data]
    normals = [Vector(n.vector) for n in me.corner_normals]
    for p in me.polygons:
        if flags[p.index] == SEAM:
            x = p.center.x if abs(p.center.x) > S.XH else 0.0
            n = Vector((math.copysign(0.57, x), 0.0, -0.82)) if x else Vector((0.0, 0.57, -0.82))
            for li in p.loop_indices:
                normals[li] = n
    me.normals_split_custom_set([n[:] for n in normals])


# ---------------------------------------------------------------- assemble, measure, export
def measure(root, wheels):
    dg = bpy.context.evaluated_depsgraph_get()
    skip = tuple(S.NAME + s for s in ('_plate', '_mirrors', '_handles', '_rails', '_markers'))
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
    skin = kit.Skin(shell)
    parts = [shell] + cut_panels(shell)
    root['livery'] = van.map_livery(shell.data, skin)
    parts += detail.build_front(skin) + detail.build_rear(skin) + detail.build_exterior(skin)
    parts += [detail.build_underside(), detail.build_cab()]
    wheels = detail.build_wheels()
    for p in parts + wheels:
        p.parent = root
    bpy.context.view_layer.update()
    return root, measure(root, wheels), skin


def close_views():
    """Close-ups for this van (camera, target, lens), merged into studio.CLOSE: name them in --views."""
    fa, ra, nose, tail, h = S.Y_FA, S.Y_RA, S.Y_NOSE, S.Y_TAIL, S.HEIGHT
    return {
        'sv_nose': ((-2.4, nose + 2.7, 1.6), (0.0, nose - 0.3, 1.1), 40),
        'sv_lamp': ((-1.55, nose + 1.0, 1.05), (-0.74, nose - 0.14, 0.86), 70),
        'sv_grille': ((0.5, nose + 1.9, 0.75), (0.0, nose - 0.1, 0.85), 50),
        'sv_cab': ((-3.6, fa + 1.2, 1.9), (-1.0, fa - 0.5, 1.6), 40),
        'sv_inside': ((-0.7, nose + 2.2, 1.95), (-0.3, 1.5, 1.5), 50),
        'sv_door': ((-4.4, 1.5, 1.5), (-1.1, 0.95, 1.35), 45),
        'sv_step': ((-2.6, 2.0, 0.75), (-1.1, 0.95, 0.75), 60),
        'sv_mirror': ((-3.0, nose + 0.5, 1.95), (-1.3, 2.3, 1.8), 70),
        'sv_wheel': ((-2.8, fa + 1.2, 0.6), (-0.95, fa, 0.40), 60),
        'sv_arch': ((-3.0, ra + 1.2, 0.8), (-1.0, ra, 0.6), 45),
        'sv_seam': ((-2.6, -0.2, 1.7), (-1.1, -0.6, 1.9), 60),
        'sv_tail': ((-2.6, tail - 3.6, 2.0), (0.0, tail, 1.4), 40),
        'sv_taillamp': ((1.6, tail - 1.5, 1.3), (0.86, tail + 0.1, 1.05), 60),
        'sv_bumper': ((-1.5, tail - 2.0, 1.25), (0.0, tail + 0.1, 0.62), 50),
        'sv_under': ((-2.2, tail - 3.2, 0.35), (0.0, ra, 0.45), 40),
        'sv_roof': ((-3.6, tail - 2.2, h + 2.6), (0.0, 0.0, h - 0.4), 40),
        'sv_chase': ((0.0, tail - 6.5, 3.4), (0.0, 0.0, 1.4), 40),
        'sv_kerb': ((6.2, nose + 3.6, 1.7), (0.0, 0.0, h * 0.45), 40),
    }


BEAUTY_CAMERA = ((-6.3, 9.3, 1.6), (0.0, 0.0, 1.32), 50)
BEAUTY_LIGHTS = (
    ('top', (0.4, 0.0, 7.0), (0.0, 0.0, 0.0), 900, (5.0, 10.0), (1.0, 1.0, 1.0)),
    ('key', (-6.0, 6.5, 4.8), (0.0, 1.0, 1.3), 1500, (3.5, 3.5), (1.0, 0.98, 0.95)),
    ('rim', (5.5, -7.0, 4.2), (0.0, -0.5, 1.7), 1200, (6.0, 1.5), (0.9, 0.95, 1.0)),
)


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    out, render, do_export, views, beauty = None, True, True, None, None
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
        elif argv[i] in ('--beauty', '--beauty-draft'):
            beauty = argv[i]
        i += 1
    out = os.path.abspath(out or os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'out', S.NAME))
    os.makedirs(out, exist_ok=True)
    root, dims, skin = build()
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
        van.check_livery(bpy.data.objects[S.NAME + '_body'].data, st['extras'], skin)
        print('contract OK, livery OK', st['extras']['livery'])
    if beauty:                      # a white van: the studio's own camera, lights and paint are the saloon's
        studio.BEAUTY_CAMERA, studio.BEAUTY_LIGHTS = BEAUTY_CAMERA, BEAUTY_LIGHTS
        studio.BEAUTY_PAINT = dict(color=WHITE, metal=0.0, rough=MAT_SPEC['Livery']['rough'])
        studio.render_beauty(out, S.NAME, draft=beauty == '--beauty-draft')


if __name__ == '__main__':
    main()
