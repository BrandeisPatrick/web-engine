"""coupe: a two-door fastback muscle coupe (proportions of the American pony-car class), built from code.

  blender -b --factory-startup -P tools/blender/cars/coupe.py -- --out tools/blender/out/coupe
      [--no-render] [--views front34,side,nose] [--no-export] [--beauty | --beauty-draft]

Writes coupe.blend, coupe_<view>.png previews (EEVEE), coupe.glb and stats.json, then checks the glb against the
car contract (tools/blender/README.md). Built the way the saloon is (read saloon.py's header):

  1. build_body_shell(): one half shell lofted from coupe_shape.section(y), closed at nose and tail by
     end_ring(), creased, mirrored, subdivided once, applied.
  2. cut_panels(): outlines cut into that skin with lib/cut.py: windscreen and fastback glass with a frit border,
     side glass (door glass and quarter window), placeholder lamps (headlamps, plain horizontal tail lamps, front
     signals), the grille area, the tail panel between the lamps and the chin. Glass and lamps are split off as
     their own objects. No shut lines yet.
  3. build_parts(): plates, floor; the wheels come from lib/wheel.py (COUPE_WHEEL: ALLOY_19 grown to the
     coupe's 0.345 m tyre).

Outlines that wrap a corner are guide points dropped onto the skin: ('f', x, z) front view, ('r', x, z) rear
view, ('s', y, z) side view, ('t', x, y) top view; guides() turns them into the coordinates of the cutting view.

Blender frame: x to the car's right, y forward, z up; the origin on the ground at mid-wheelbase. The glTF
export turns this into +Y up with the car facing -Z.
"""
import math
import os
import sys

import bpy
import bmesh
from mathutils import Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib.loft import grid_mesh, lerp, smoothstep  # noqa: E402
from lib import studio, export, cut, kit, wheel  # noqa: E402
from lib.cut import View  # noqa: E402
from lib.kit import M  # noqa: E402

from coupe_shape import *  # noqa: E402,F401,F403


# ---------------------------------------------------------------- materials (glTF-exportable Principled only)
MAT_SPEC = {
    'Paint 1': dict(color=(0.30, 0.31, 0.33), metal=0.6, rough=0.28, coat=1.0),
    'Glass': dict(color=(0.02, 0.025, 0.03), rough=0.03, alpha=0.55),
    'Headlight': dict(color=(0.80, 0.83, 0.87), rough=0.08, emit=0.6),
    'Brakelight': dict(color=(0.60, 0.02, 0.02), rough=0.15, emit=0.5, emit_color=(1.0, 0.04, 0.02)),
    'Signallight': dict(color=(0.90, 0.45, 0.05), rough=0.15),
    'License': dict(color=(0.85, 0.85, 0.82), rough=0.4),
    'Trim Black': dict(color=(0.02, 0.02, 0.022), rough=0.5),
    'Gloss Black': dict(color=(0.008, 0.008, 0.010), rough=0.06, coat=1.0),
    'Chrome': dict(color=(0.82, 0.83, 0.85), metal=1.0, rough=0.12),
    'Tyre': dict(color=(0.025, 0.025, 0.025), rough=0.85),
    'Rim': dict(color=(0.62, 0.63, 0.65), metal=1.0, rough=0.28),
    'Rim Dark': dict(color=(0.07, 0.07, 0.08), metal=0.8, rough=0.4),
    'Brake': dict(color=(0.28, 0.28, 0.29), metal=1.0, rough=0.45),
    'Caliper': dict(color=(0.55, 0.03, 0.02), rough=0.35, coat=0.5),
    'Interior': dict(color=(0.035, 0.035, 0.04), rough=0.8),
    'Underbody': dict(color=(0.03, 0.03, 0.03), rough=0.9),
}
BODY_SLOTS = ('Paint 1', 'Trim Black', 'Gloss Black', 'Glass', 'Headlight', 'Brakelight', 'Signallight')
SLOT = {n: i for i, n in enumerate(BODY_SLOTS)}
SPLIT = (('Glass', 'glass'), ('Headlight', 'headlamps'), ('Brakelight', 'taillamps'), ('Signallight', 'signals'))


# ---------------------------------------------------------------- wheels: the kit's alloy on a taller, wider tyre
def _grow_tyre(spec, r, w):
    """ALLOY_19 with the tyre's outer radius r and width w: the sidewall stretches, the bead stays on the rim."""
    bead, r0, w0 = spec['tyre'][0][0], spec['tyre_r'], spec['tyre_w']
    g = lambda pts: [(bead + (rr - bead) * (r - bead) / (r0 - bead), x * w / w0) for rr, x in pts]
    return dict(spec, tyre_r=r, tyre_w=w, tyre=g(spec['tyre']), grooves_inboard=g(spec['grooves_inboard']))


COUPE_WHEEL = dict(_grow_tyre(wheel.ALLOY_19, TYRE_R, TYRE_W), segments=36, rim_segments=28)


# ---------------------------------------------------------------- the body shell
def build_body_shell():
    ys = stations()
    ease = [1 - (1 - k / END_STEPS) ** END_EASE for k in range(1, END_STEPS + 1)]
    rings = [end_ring(False, a) for a in reversed(ease)]
    rings += [[(x, y, z) for x, z in section(y)] for y in ys]
    rings += [end_ring(True, a) for a in ease]
    ob = grid_mesh(NAME + '_body', rings)
    me = ob.data
    for n in BODY_SLOTS:
        me.materials.append(M[n])
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.verts.ensure_lookup_table()
    nc = ROWS
    row_of = {v: v.index % nc for v in bm.verts}
    st_of = {v: v.index // nc for v in bm.verts}
    first_main, last_main = END_STEPS, END_STEPS + len(ys) - 1
    # crease weights (rows and stations are still a clean grid)
    cl = bm.edges.layers.float.new('crease_edge')
    for e in bm.edges:
        a, b = e.verts
        if row_of[a] != row_of[b]:
            continue
        r, s = row_of[a], (st_of[a] + st_of[b]) / 2
        y = (a.co.y + b.co.y) / 2
        main = first_main <= s <= last_main
        nose_k = max(0.0, 1 - (s - last_main) / END_STEPS) if s > last_main else 1.0
        tail_k = max(0.0, 1 - (first_main - s) / END_STEPS) if s < first_main else 1.0
        w = 0.0
        if r == R_CREASE:
            w = 0.9 * min(1.0, nose_k * 1.5) * min(1.0, tail_k * 1.5)       # the shoulder line
        elif r in (R_SILL, R_CATCH) and main:
            w = 0.6 * smoothstep(1.80, 1.05, abs(y))
        elif r == R_RO and y > 0.80:
            w = 0.8 * nose_k                                                # the bonnet's ridges
        elif r == R_BELT + 1 and s < first_main:
            w = 0.95                                                        # the ducktail lip
        elif r in (6, 7) and s < first_main:
            w = 0.5                                                         # the rear bumper's shelf
        if w:
            e[cl] = w
    # the end ring's top meets the centre row on the mirror plane: merge that valence-2 corner (it dimples)
    last = len(rings) - 1
    pairs = [(bm.verts[a], bm.verts[b]) for a, b in ((last * nc + R_TOP, (last - 1) * nc + R_TOP), (R_TOP, nc + R_TOP))]
    for va, vb in pairs:
        bmesh.ops.pointmerge(bm, verts=[va, vb], merge_co=vb.co.copy())
    bm.normal_update()
    top = max(bm.faces, key=lambda f: f.calc_center_median().z)
    if top.normal.z < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
        bm.normal_update()
    # the open bottom edge (sills, arches, bumpers) turns inward: a lip with some thickness
    edges = [e for e in bm.edges if e.is_boundary and not all(abs(v.co.x) < 1e-5 for v in e.verts)]
    off = {}
    for e in edges:
        e[cl] = 0.5
        for v in e.verts:
            if v not in off:
                n = v.normal.copy()
                if abs(v.co.x) < 1e-5:
                    n.x = 0
                n.normalize()
                off[v] = -n * 0.035
    res = bmesh.ops.extrude_edge_only(bm, edges=edges)
    for v in (g for g in res['geom'] if isinstance(g, bmesh.types.BMVert)):
        for e in v.link_edges:
            o = e.other_vert(v)
            if o in off:
                v.co = v.co + off[o]
                if abs(o.co.x) < 1e-5:
                    v.co.x = 0.0
                break
    for f in bm.faces:
        f.smooth = True
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    mir = ob.modifiers.new('Mirror', 'MIRROR')
    mir.use_clip = True
    mir.use_mirror_merge = True
    mir.merge_threshold = 0.0005
    sub = ob.modifiers.new('Subdivision', 'SUBSURF')
    sub.levels = sub.render_levels = 1
    return ob


def apply_modifiers(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    old = ob.data
    ob.modifiers.clear()
    ob.data = me
    me.name = old.name
    bpy.data.meshes.remove(old)
    return ob


# ---------------------------------------------------------------- outlines
SIDE, TOP, REAR, FRONT = View.side(), View.top(), View.rear(), View.front()
LAMP_F, LAMP_R = View.yaw(40, True), View.yaw(40, False)
GUIDE_VIEW = {'f': FRONT, 'r': REAR, 's': SIDE, 't': TOP}
Y_QUARTER, Q_HALF = -0.90, 0.012      # the bar between the door glass and the quarter window: y, half width


def guides(skin, view, pts):
    """Guide points (kind, a, b) dropped onto the skin and seen from `view`: (u, v) pairs."""
    return [view.uv(skin.drop(GUIDE_VIEW[k], a, b)[0]) for k, a, b in pts]


def _scan(ok, y, step):
    while not ok(y):
        y += step
    return y


def belt_z(y):
    return DECK_E(y) + 0.006


def rail_z(y):
    return TENT_RO(y) - 0.008


def dlo_outline():
    """The side glass opening in the side view: belt line, roof rail, and the quarter window's tapered tail."""
    yf = _scan(lambda y: rail_z(y) - belt_z(y) >= 0.035, 0.75, -0.005)        # front tip (A-pillar foot)
    yk = _scan(lambda y: rail_z(y) - belt_z(y) <= 0.165, -0.90, -0.005)       # where the tail leaves the rail
    yb = yk - 0.10                                                            # the quarter window's rear point
    pts, rad = [], []
    n = 14
    for k in range(n + 1):
        y = lerp(yf, yb, k / n)
        pts.append((y, belt_z(y)))
        rad.append(0.020 if k == n else 0.006 if k == 0 else 0)
    n = 20
    for k in range(n + 1):
        y = lerp(yk, yf, k / n)
        pts.append((y, rail_z(y)))
        rad.append(0.050 if k == 0 else 0.006 if k == n else 0)
    return cut.fillet(pts, rad, 3)


def screen_outline(front, edge=0.0):
    """Half outline (top view, x >= 0, closed across the centre) of the windscreen / fastback glass, drawn
    `edge` inside the glass edge (the frit's inner line)."""
    side = 0.012 + edge
    if front:
        yc, sweep, base = -0.105 - edge, 0.10, -(0.025 + 2.2 * edge)
    else:
        yc, sweep, base = -0.90 + edge, -0.06, 0.030 + 1.6 * edge
    y_tc = yc - sweep
    x_tc = roof_edge_x(y_tc) - side
    y_bc = 0.6 if front else -1.9
    for _ in range(30):                                  # the base corner: where the side line meets the base line
        x_bc = roof_edge_x(y_bc) - side
        y_bc = valley_y(x_bc, front) + base
    pts, rad = [(-0.02, yc)], [0]
    for k in range(6):
        x = x_tc * k / 5
        pts.append((x, yc - sweep * (x / x_tc) ** 2))
        rad.append(0.035 if k == 5 else 0)
    for k in range(1, 7):
        y = lerp(y_tc, y_bc, k / 6)
        pts.append((roof_edge_x(y) - side, y))
        rad.append(0.035 if k == 6 else 0)
    for k in range(1, 9):
        x = x_bc * (1 - k / 8)
        pts.append((x, valley_y(x, front) + base))
        rad.append(0)
    pts.append((-0.02, pts[-1][1]))
    rad.append(0)
    return cut.fillet(pts, rad, 3)


def headlamp_outline(skin):
    """A slim lamp on the nose's top corner, swept back along the wing (corner view)."""
    g = [('f', 0.49, 0.722), ('f', 0.70, 0.735), ('s', 2.02, 0.728), ('s', 1.93, 0.712), ('s', 1.95, 0.672),
         ('f', 0.76, 0.660), ('f', 0.52, 0.670)]
    return cut.fillet(guides(skin, LAMP_F, g), [0.012, 0.02, 0.02, 0.01, 0.01, 0.02, 0.012], 3)


def grille_half():
    """The big trapezoid opening (front view), wider at the top, closed across the centre."""
    return cut.fillet([(-0.02, 0.690), (0.490, 0.690), (0.420, 0.415), (-0.02, 0.415)], [0, 0.03, 0.04, 0], 3)


def signal_outline():
    return cut.fillet([(0.60, 0.330), (0.80, 0.340), (0.80, 0.372), (0.60, 0.366)], 0.012, 2)


def chin_half():
    return [(-0.02, 0.255), (0.62, 0.255), (0.70, 0.30), (0.95, 0.30), (0.95, 0.0), (-0.02, 0.0)]


Z_TAIL_LAMP = (0.880, 0.968)          # the tail lamps' band under the ducktail
X_TAIL_LAMP = (0.30, 0.83)


def taillamp_outline(skin):
    z0, z1 = Z_TAIL_LAMP
    x0, x1 = X_TAIL_LAMP
    g = [('r', x0, z0), ('r', x1 - 0.06, z0 + 0.004), ('r', x1, z0 + 0.012), ('r', x1, z1 - 0.004), ('r', x0, z1)]
    return cut.fillet(guides(skin, LAMP_R, g), [0.01, 0.02, 0.02, 0.02, 0.01], 3)


def tail_panel_half():
    z0, z1 = Z_TAIL_LAMP[0] + 0.006, Z_TAIL_LAMP[1] - 0.008
    return [(-0.02, z0), (X_TAIL_LAMP[0] - 0.015, z0), (X_TAIL_LAMP[0] - 0.015, z1), (-0.02, z1)]


def diffuser_half():
    return [(-0.02, 0.37), (0.55, 0.37), (0.68, 0.30), (0.68, 0.0), (-0.02, 0.0)]


def cut_panels(shell, skin):
    """Cut every outline into the right half of the skin, mirror it, and split glass and lamps off."""
    me = shell.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.normal_update()
    c = cut.Cutter(bm)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().x < 0], context='FACES')

    def paint(view, outline, slot, only=None):
        c.cut(view, outline, closed=True)
        for f in c.inside(view, outline):
            if only is None or f.material_index == SLOT[only]:
                f.material_index = SLOT[slot]

    for front in (True, False):                          # screens: frit border, glass
        paint(TOP, screen_outline(front), 'Gloss Black')
        paint(TOP, screen_outline(front, 0.03), 'Glass')
    dlo = dlo_outline()                                  # side glass: trim band, glass, the quarter bar
    paint(SIDE, dlo, 'Trim Black')
    glass = cut.offset(dlo, 0.012)
    paint(SIDE, glass, 'Glass')
    bar = [(Y_QUARTER - Q_HALF, 0.8), (Y_QUARTER + Q_HALF, 0.8), (Y_QUARTER + Q_HALF, 1.5), (Y_QUARTER - Q_HALF, 1.5)]
    paint(SIDE, bar, 'Trim Black', only='Glass')
    paint(FRONT, grille_half(), 'Gloss Black')
    paint(LAMP_F, headlamp_outline(skin), 'Headlight')
    paint(FRONT, signal_outline(), 'Signallight')
    paint(FRONT, chin_half(), 'Trim Black')
    paint(REAR, tail_panel_half(), 'Gloss Black')
    paint(LAMP_R, taillamp_outline(skin), 'Brakelight')
    paint(REAR, diffuser_half(), 'Trim Black')
    c.mirror()
    split = []
    for slot, name in SPLIT:
        ob = cut.split_off(bm, [f for f in bm.faces if f.material_index == SLOT[slot]], f'{NAME}_{name}', M[slot])
        if slot == 'Glass':
            ob.visible_shadow = False
        c.keep_normals(ob.data)
        split.append(ob)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    c.keep_normals(me)
    return split


# ---------------------------------------------------------------- parts on and under the skin
def plate(skin, view, zc, name, w=0.305, h=0.152, lift=0.006):
    """A plate quad (US size) on the skin at height zc, UV 0..1 left to right as read from outside."""
    p, _ = skin.drop(view, 0.0, zc, lift)
    d = view.w
    right = Vector((-1, 0, 0)) if d.y > 0 else Vector((1, 0, 0))    # the reader's right, seen from outside
    up = Vector((0, 0, 1))
    vs = [p - right * w / 2 - up * h / 2, p + right * w / 2 - up * h / 2, p + right * w / 2 + up * h / 2,
          p - right * w / 2 + up * h / 2]
    ob = kit.mesh(name, vs, [(0, 1, 2, 3)], M['License'], smooth=False)
    uv = ob.data.uv_layers.new(name='UVMap')
    for loop, t in zip(ob.data.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
        uv.data[loop.index].uv = t
    if ob.data.polygons[0].normal.dot(d) < 0:
        ob.data.flip_normals()
    return ob


def build_parts(skin):
    parts = [plate(skin, REAR, 0.60, NAME + '_plate_rear'), plate(skin, FRONT, 0.33, NAME + '_plate_front')]
    parts.append(kit.box(NAME + '_floor', (-0.62, -2.0, CLEARANCE), (0.62, 1.95, CLEARANCE + 0.02),
                         M['Underbody']))
    # a dark block where the cabin will be, so the glass does not show the lamps through an empty shell
    parts.append(kit.box(NAME + '_cabin', (-0.72, -1.60, 0.30), (0.72, 0.55, 0.955), M['Interior']))
    parts.append(kit.box(NAME + '_parcel', (-0.65, -2.30, 0.50), (0.65, -1.60, 1.00), M['Interior']))
    return parts


# ---------------------------------------------------------------- assemble, measure, export
MEASURE_SKIP = tuple(NAME + s for s in ('_mirrors', '_aerial', '_plate'))    # add-ons outside the body's own size


def measure(root, wheels):
    dg = bpy.context.evaluated_depsgraph_get()
    lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
    for ob in bpy.context.scene.objects:
        if ob.type != 'MESH' or ob.name.startswith(MEASURE_SKIP) or ob.parent in wheels:
            continue
        ev = ob.evaluated_get(dg)
        for v in ev.to_mesh().vertices:
            wv = ob.matrix_world @ v.co
            lo, hi = Vector(map(min, lo, wv)), Vector(map(max, hi, wv))
        ev.to_mesh_clear()
    c = {w.name: w.location for w in wheels}
    dims = {
        'L': hi.y - lo.y, 'W': hi.x - lo.x, 'H': hi.z,
        'WB': c['WheelFrontL'].y - c['WheelRearL'].y,
        'track': c['WheelFrontR'].x - c['WheelFrontL'].x,
        'wheelR': TYRE_R, 'ohF': hi.y - c['WheelFrontL'].y, 'ohR': c['WheelRearL'].y - lo.y,
        'clearance': lo.z,
    }
    for k, v in dims.items():
        root[k] = round(v, 3)
    return dims


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    kit.materials(MAT_SPEC)
    root = bpy.data.objects.new(NAME, None)
    bpy.context.scene.collection.objects.link(root)
    shell = apply_modifiers(build_body_shell())
    skin = kit.Skin(shell)
    parts = [shell] + cut_panels(shell, skin) + build_parts(skin)
    wheels = [wheel.build_wheel(k, c, spec=COUPE_WHEEL, caliper_at=a) for k, c, a in (
        ('WheelFrontL', (-TRACK / 2, Y_FA, TYRE_R), 165), ('WheelFrontR', (TRACK / 2, Y_FA, TYRE_R), 165),
        ('WheelRearL', (-TRACK / 2, Y_RA, TYRE_R), 15), ('WheelRearR', (TRACK / 2, Y_RA, TYRE_R), 15))]
    for p in parts + wheels:
        p.parent = root
    bpy.context.view_layer.update()
    return root, measure(root, wheels)


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    out, render, do_export, views, beauty = 'tools/blender/out/' + NAME, True, True, None, None
    i = 0
    while i < len(argv):
        a = argv[i]
        if a in ('--out', '--views'):
            if a == '--out':
                out = argv[i + 1]
            else:
                views = argv[i + 1].split(',')
            i += 1
        elif a == '--no-render':
            render = False
        elif a == '--no-export':
            do_export = False
        elif a in ('--beauty', '--beauty-draft'):
            beauty = a
        i += 1
    out = os.path.abspath(out)
    os.makedirs(out, exist_ok=True)
    root, dims = build()
    print('dims', {k: round(v, 3) for k, v in dims.items()})
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, NAME + '.blend'))
    if render:
        studio.render_previews(out, NAME, views=views)
    if do_export:
        glb = export.export_glb(os.path.join(out, NAME + '.glb'))
        st = export.stats(glb, os.path.join(out, 'stats.json'))
        print('triangles', st['triangles']['total'], 'glb bytes', st['glb_bytes'])
        export.check_contract(glb)
        print('contract OK')
    if beauty:
        studio.render_beauty(out, NAME, draft=beauty == '--beauty-draft')


if __name__ == '__main__':
    main()
