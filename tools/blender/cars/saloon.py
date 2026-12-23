"""saloon: a four-door executive sports saloon (proportions of the mid-size class), built from code.

  blender -b --factory-startup -P tools/blender/cars/saloon.py -- --out tools/blender/out/saloon
      [--player] [--no-render] [--views front34,side,nose] [--no-export] [--beauty | --beauty-draft]

Writes saloon.blend, saloon_<view>.png previews (EEVEE), saloon.glb and stats.json, then checks the glb against
the car contract (tools/blender/README.md). --beauty adds saloon_beauty.png, the one Cycles render (Metal GPU);
--beauty-draft renders the same set-up with EEVEE to saloon_beauty_draft.png.
--player builds the level for the car the player drives (the same car with its small parts, fine_detail.py, and
finer rounds, lib/kit.py FINE; export_game.py --player writes it as player.glb); without it, the hero level.

Blender frame: x to the car's right, y forward, z up; the origin on the ground at mid-wheelbase. The glTF
export turns this into +Y up with the car facing -Z.

How the body is made
  1. One half shell lofted from cross-sections at stations along y (section()), mirrored and subdivided once.
     Each section is ROWS points (x, z) from the bottom edge up to the roof centre, every one driven by the
     profile tables below (side / top / front curves as (y, value) pairs). The top of the body is
     max(deck, tent): the deck is the bonnet / beltline / boot surface, the tent the greenhouse (windscreen,
     roof, rear screen). Nose and tail close by sliding the end section around a superellipse onto the centre
     plane (end_ring()). Crease weights hold the shoulder line, the sill, the bonnet ridges and the boot lip.
  2. The subdivided shell is one closed skin: no window openings. Panel gaps, glass, frit, lamp lenses and trim
     strips are outlines drawn in a view (side, top, front, rear or a corner view) and cut into that skin
     (lib/cut.py): the faces inside an outline change material (glass and lenses stay flush with the body by
     construction), and shut lines become real grooves.
  3. Everything else (lamp units behind their lenses, grille, wheels, cabin, mirrors ...) is in
     saloon_detail.py, placed from the same numbers.
"""
import math
import os
import sys

import bpy
import bmesh
from mathutils import Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib.loft import Curve, grid_mesh, lerp, smoothstep  # noqa: E402
from lib import studio, export, cut, kit, wheel  # noqa: E402
from lib.cut import View  # noqa: E402
from lib.kit import M  # noqa: E402
import fine_detail as fd  # noqa: E402
import saloon_detail as detail  # noqa: E402

from saloon_shape import *  # noqa: E402,F401,F403
import saloon_shape as S  # noqa: E402


# ---------------------------------------------------------------- materials (glTF-exportable Principled only)
MAT_SPEC = {
    'Paint 1': dict(color=(0.30, 0.31, 0.33), metal=0.6, rough=0.28, coat=1.0),
    'Glass': dict(color=(0.02, 0.025, 0.03), rough=0.03, alpha=0.55),
    'Headlight': dict(color=(0.80, 0.83, 0.87), rough=0.08, emit=0.6),
    'Headlight Lens': dict(color=(0.10, 0.13, 0.18), rough=0.03, coat=1.0, emit=0.12, emit_color=(0.8, 0.9, 1.0)),
    'Brakelight': dict(color=(0.60, 0.02, 0.02), rough=0.15, emit=0.5, emit_color=(1.0, 0.04, 0.02)),
    'Signallight': dict(color=(0.90, 0.45, 0.05), rough=0.15),
    'License': dict(color=(0.85, 0.85, 0.82), rough=0.4),
    'Trim Black': dict(color=(0.02, 0.02, 0.022), rough=0.5),
    'Gloss Black': dict(color=(0.008, 0.008, 0.010), rough=0.06, coat=1.0),
    'Chrome': dict(color=(0.82, 0.83, 0.85), metal=1.0, rough=0.12),
    'Lens': dict(color=(0.03, 0.035, 0.04), rough=0.02, alpha=0.12),          # clear cover: no diffuse of its own
    'Lens Red': dict(color=(0.38, 0.006, 0.006), rough=0.03, alpha=0.62),
    'Tyre Tread': dict(color=(0.025, 0.025, 0.025), rough=0.85),          # the tread (the engine sipes it)
    'Tyre Wall': dict(color=(0.03, 0.03, 0.03), rough=0.8),               # sidewalls (the engine letters them)
    'Rim': dict(color=(0.62, 0.63, 0.65), metal=1.0, rough=0.28),
    'Rim Dark': dict(color=(0.07, 0.07, 0.08), metal=0.8, rough=0.4),
    'Brake Disc': dict(color=(0.28, 0.28, 0.29), metal=1.0, rough=0.45),
    'Caliper': dict(color=(0.55, 0.03, 0.02), rough=0.35, coat=0.5),
    'Interior': dict(color=(0.035, 0.035, 0.04), rough=0.8),
    'Leather': dict(color=(0.30, 0.13, 0.06), rough=0.55),
    'Underbody': dict(color=(0.03, 0.03, 0.03), rough=0.9),
    'Reflector': dict(color=(0.42, 0.02, 0.02), rough=0.10),
}
BODY_SLOTS = ('Paint 1', 'Trim Black', 'Gloss Black', 'Chrome', 'Glass', 'Lens', 'Lens Red')
SLOT = {n: i for i, n in enumerate(BODY_SLOTS)}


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
    # crease weights (before any vertex is merged: rows and stations are still a clean grid)
    cl = bm.edges.layers.float.new('crease_edge')
    for e in bm.edges:
        a, b = e.verts
        if row_of[a] != row_of[b]:
            continue
        r, s = row_of[a], (st_of[a] + st_of[b]) / 2
        y = (a.co.y + b.co.y) / 2
        main = first_main <= s <= last_main
        nose_k = max(0.0, 1 - (s - last_main) / END_STEPS) if s > last_main else 1.0     # 1 at the loft, 0 at the centre
        tail_k = max(0.0, 1 - (first_main - s) / END_STEPS) if s < first_main else 1.0
        sill = smoothstep(1.80, 1.05, abs(y))
        w = 0.0
        if r == R_CREASE:
            w = 0.85 * min(1.0, nose_k * 1.5) * min(1.0, tail_k * 1.5)
        elif r in (R_SILL, R_CATCH) and main:
            w = 0.6 * sill
        elif r == R_RO and y > 0.80:
            w = 0.9 * nose_k
        elif r == R_BELT + 1 and s < first_main:
            w = 0.9                                                    # the boot lid's lip
        elif r in (6, 7) and s < first_main:
            w = 0.5                                                    # the rear bumper's shelf
        if w:
            e[cl] = w
    # the end ring's top meets the centre row on the mirror plane: a valence-2 corner that dimples under
    # subdivision. Merging it into the ring behind turns the corner quad into a triangle, valence 4 all round.
    last = len(rings) - 1
    pairs = [(bm.verts[a], bm.verts[b]) for a, b in ((last * nc + R_TOP, (last - 1) * nc + R_TOP), (R_TOP, nc + R_TOP))]
    for va, vb in pairs:
        bmesh.ops.pointmerge(bm, verts=[va, vb], merge_co=vb.co.copy())
    bm.normal_update()
    # faces point outward? (the grid winding decides it): flip all if the roof normal points down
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
    sub.levels = sub.render_levels = kit.fine(2, 1)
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


# ---------------------------------------------------------------- panel gaps, glass and trim: outlines cut into the skin
SIDE, TOP, REAR, FRONT = View.side(), View.top(), View.rear(), View.front()
Y_DOOR_F, Y_B, Y_C = 0.74, -0.33, -1.345          # door cuts at the belt: front, between the doors, rear
Z_DOOR_BOTTOM = 0.128               # door bottom edge above the sill's lower edge
B_HALF, C_HALF = 0.055, 0.020       # half widths of the black B-pillar band and the quarter-light bar


def _scan(ok, y, step):
    while not ok(y):
        y += step
    return y


def belt_z(y):
    return DECK_E(y) + 0.006


def rail_z(y):
    return TENT_RO(y) - 0.008


def dlo_outline():
    """The side glass opening (trim included) in the side view, with the kink at the rear."""
    yf = _scan(lambda y: rail_z(y) - belt_z(y) >= 0.035, 0.75, -0.005)        # front tip
    yk = _scan(lambda y: rail_z(y) - belt_z(y) <= 0.105, -1.30, -0.005)       # where the kink meets the roof line
    yb = yk - 0.055                                                           # rear end of the belt line
    pts, rad = [], []
    n = 14
    for k in range(n + 1):
        y = lerp(yf, yb, k / n)
        pts.append((y, belt_z(y)))
        rad.append(0.030 if k == n else 0.006 if k == 0 else 0)
    n = 22
    for k in range(n + 1):
        y = lerp(yk, yf, k / n)
        pts.append((y, rail_z(y)))
        rad.append(0.020 if k == 0 else 0.006 if k == n else 0)
    return cut.fillet(pts, rad, 3)


def screen_outline(front, edge=0.0):
    """Half outline (top view, x >= 0, closed across the centre) of the windscreen / rear screen glass, drawn
    `edge` inside the glass edge (the frit's inner line); the base band is deeper."""
    side = 0.012 + edge
    if front:
        yc, sweep, base = 0.085 - edge, 0.115, -(0.025 + 2.2 * edge)
    else:
        yc, sweep, base = -1.265 + edge, -0.05, 0.025 + 1.6 * edge
    y_tc = yc - sweep
    x_tc = roof_edge_x(y_tc) - side
    y_bc = 0.6 if front else -1.85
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


def bonnet_outline():
    """The bonnet's shut line in the top view (half, open): rear edge, side along the wing top, leading edge."""
    pts = [(-0.02, valley_y(0.0, True) + 0.055)]
    pts += [(x, valley_y(x, True) + 0.055) for x in (0.68 * k / 7 for k in range(8))]
    side = lambda y: W_HALF(y) - BELT_IN(y) - 0.032
    pts.append((side(0.70) - 0.004, 0.70))
    pts += [(side(y), y) for y in (0.85, 1.05, 1.25, 1.45, 1.65, Y_F_END)]
    x0 = side(Y_F_END)
    for k in range(1, 9):
        th = k / 8 * math.pi / 2
        pts.append((x0 * math.cos(th) ** (2 / SUPER_F) if k < 8 else 0.0, Y_F_END + 0.212 * math.sin(th) ** (2 / SUPER_F)))
    pts.append((-0.02, pts[-1][1]))
    return pts


def boot_outlines():
    """The boot lid: front edge and sides on the deck (top view), sides down the tail (rear view)."""
    top = [(-0.02, valley_y(0.0, False) - 0.035)]
    top += [(x, valley_y(x, False) - 0.035) for x in (0.56 * k / 6 for k in range(7))]
    top += [(0.655, top[-1][1] + 0.004), (0.625, -2.30), (0.62, -2.40), (0.62, -2.62)]
    rear = [(0.62, 1.13), (0.62, 0.97), (0.575, Z_BUMPER_LINE)]
    return top, rear


Z_BUMPER_LINE = 0.722


def door_outlines():
    """Shut lines in the side view: front door's leading edge, the cut between the doors, the rear door's
    trailing edge round the arch, and the doors' bottom edge above the sill."""
    zb = Z_SILL(0.0) + Z_DOOR_BOTTOM
    tip = max(dlo_outline())                             # the front tip of the side glass: the door's edge runs up to it
    lead = [(Y_DOOR_F, zb)]
    for k in range(7):
        t = k / 6
        lead.append((lerp(Y_DOOR_F, tip[0], t * t), (1 - t) ** 2 * 0.60 + 2 * t * (1 - t) * 0.80 + t * t * tip[1]))
    mid = [(Y_B, zb), (Y_B, rail_z(Y_B) + 0.012)]
    r = ARCH_R + 0.072
    trail = [(Y_C, rail_z(Y_C) + 0.012), (Y_C, belt_z(Y_C)), (Y_C - 0.004, 0.80)]
    for deg in (80, 66, 52, 38, 24, 10):
        a = math.radians(deg)
        trail.append((Y_RA + r * math.cos(a), TYRE_R + r * math.sin(a)))
    trail += [(Y_RA + r, zb)]
    bottom = [(Y_DOOR_F, zb), (Y_RA + r, zb)]
    return lead, mid, trail, bottom


def sunroof_half():
    return cut.fillet([(-0.02, -0.07), (0.455, -0.07), (0.455, -0.93), (-0.02, -0.93)], [0, 0.07, 0.07, 0], 3)


def handle_scoops():
    """The recess behind each door handle, side view: rounded slots on the shoulder crease."""
    out = []
    for yc in HANDLES:
        z = Z_CREASE(yc) - 0.012
        out.append(cut.fillet([(yc - 0.105, z - 0.024), (yc + 0.105, z - 0.024), (yc + 0.105, z + 0.024),
                               (yc - 0.105, z + 0.024)], 0.02, 2))
    return out


HANDLES = (Y_B + 0.17, Y_C + 0.17)                # handle centres (y), front and rear door
FUEL_FLAP = (-1.985, 0.800, 0.068)                # centre (y, z) and half size, right side only


def cut_panels(shell):
    """Cut every outline into the skin (on the right half, then mirrored), paint the areas, groove the gaps and
    split the glass and the lamp lenses off. Returns those objects."""
    me = shell.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.normal_update()
    c = cut.Cutter(bm, snap=kit.fine(0.0025, 0.005))
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().x < 0], context='FACES')

    def paint(faces, slot, only=None):
        for f in faces:
            if only is None or f.material_index == SLOT[only]:
                f.material_index = SLOT[slot]

    # ---- screens: frit border, glass
    for front in (True, False):
        outer, inner = screen_outline(front), screen_outline(front, 0.03)
        c.cut(TOP, outer, closed=True, gap=True)
        c.cut(TOP, inner, closed=True)
        paint(c.inside(TOP, outer), 'Gloss Black')
        paint(c.inside(TOP, inner), 'Glass')
    # ---- glass roof panel
    roof = sunroof_half()
    c.cut(TOP, roof, closed=True, gap=True)
    paint(c.inside(TOP, roof), 'Gloss Black')
    # ---- bonnet and the scuttle panel between it and the glass
    bonnet = bonnet_outline()
    c.cut(TOP, bonnet, gap=True)
    ws = screen_outline(True)
    base = [p for p in ws if p[1] > 0.45 and p[0] >= 0]                    # the glass base, corner to centre
    rear_edge = bonnet[:10]
    scuttle = [(-0.02, base[-1][1])] + base[::-1] + rear_edge[::-1]
    c.cut(TOP, [base[0], rear_edge[-1]])
    paint(c.inside(TOP, scuttle), 'Trim Black', only='Paint 1')
    # ---- boot lid, bumper lines
    top, rear = boot_outlines()
    c.cut(View.top(depth=0.95), top, gap=True)         # (not the bumper's shelf below the lid)
    c.cut(REAR, rear, gap=True)
    c.cut(REAR, [(0.95, Z_BUMPER_LINE), (-0.02, Z_BUMPER_LINE)], gap=True)
    c.cut(SIDE, [(Y_R_END + 0.05, Z_BUMPER_LINE), (-2.12, Z_BUMPER_LINE), (-1.93, 0.62), (-1.755, 0.49)], gap=True)
    # ---- side glass: trim surround, glass, black pillar bands
    dlo = dlo_outline()
    glass = cut.offset(dlo, 0.013)
    c.cut(SIDE, dlo, closed=True, gap=True)
    c.cut(SIDE, glass, closed=True)
    bands = []
    for yc, half in ((Y_B, B_HALF), (Y_C, C_HALF)):
        for y in (yc - half, yc + half):
            c.cut(SIDE, [(y, belt_z(y) + 0.007), (y, rail_z(y) - 0.007)])     # ends inside the trim band
        bands.append([(yc - half, 0.8), (yc + half, 0.8), (yc + half, 1.5), (yc - half, 1.5)])
    paint(c.inside(SIDE, dlo), 'Chrome')
    inner = set(c.inside(SIDE, glass))
    paint(inner, 'Glass')
    for band in bands:
        paint([f for f in c.inside(SIDE, band) if f in inner], 'Gloss Black')
    # ---- doors, handle recesses
    for line in door_outlines():
        c.cut(SIDE, line, gap=True)
    for scoop in handle_scoops():
        c.cut(SIDE, scoop, closed=True)
        paint(c.inside(SIDE, scoop), 'Trim Black')
    # ---- lamp lenses, grille and intake openings, recesses (saloon_detail.py builds what is behind them)
    kill = []
    for view, outline, frame, becomes in detail.openings():
        inner = outline
        if frame:
            c.cut(view, outline, closed=True, gap=True)
            inner = cut.offset(outline, frame)
            paint(c.inside(view, outline), 'Chrome')
        c.cut(view, inner, closed=True, gap=becomes != 'hole')
        faces = c.inside(view, inner)
        if becomes == 'hole':
            kill += faces
        else:
            paint(faces, becomes)
    bmesh.ops.delete(bm, geom=list(set(kill)), context='FACES')
    c.cut(detail.LAMP_F, detail.bumper_wing_line(), gap=True)
    # ---- black lower trim: the chin under the front bumper, the diffuser panel under the rear one
    c.cut(FRONT, [(-0.02, 0.232), (0.95, 0.232)])
    c.cut(SIDE, [(1.80, 0.232), (2.30, 0.232)])
    for f in bm.faces:
        ctr = f.calc_center_median()
        if ctr.y > Y_FA + ARCH_R + 0.05 and ctr.z < 0.232:
            f.material_index = SLOT['Trim Black']
    diff = detail.diffuser_half()
    c.cut(REAR, diff, closed=True)
    paint(c.inside(REAR, diff), 'Trim Black')
    # ---- the other half, the fuel flap (right side only), then the grooves
    c.mirror()
    y, z, h = FUEL_FLAP
    c.cut(SIDE, cut.fillet([(y - h, z - h), (y + h, z - h), (y + h, z + h), (y - h, z + h)], 0.025, 3), closed=True, gap=True)
    c.groove(0.0028, 0.005, SLOT['Trim Black'])
    clear = []
    for slot, name in (('Glass', 'glass'), ('Lens', 'lens'), ('Lens Red', 'lens_red')):
        ob = cut.split_off(bm, [f for f in bm.faces if f.material_index == SLOT[slot]], f'{NAME}_{name}', M[slot])
        ob.visible_shadow = False
        c.keep_normals(ob.data)
        clear.append(ob)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    c.keep_normals(me)
    return clear


# ---------------------------------------------------------------- assemble, measure, export
MEASURE_SKIP = tuple(NAME + s for s in ('_mirrors', '_aerial', '_plate'))    # add-ons outside the body's own size


def measure(root, wheels):
    dg = bpy.context.evaluated_depsgraph_get()
    lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
    for ob in bpy.context.scene.objects:
        if ob.type != 'MESH' or ob.name.startswith(MEASURE_SKIP) or ob.parent in wheels:
            continue
        ev = ob.evaluated_get(dg)
        me = ev.to_mesh()
        for v in me.vertices:
            w = ob.matrix_world @ v.co
            lo, hi = Vector(map(min, lo, w)), Vector(map(max, hi, w))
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


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def build():
    reset()
    kit.materials(fd.materials(MAT_SPEC))
    root = bpy.data.objects.new(NAME, None)
    bpy.context.scene.collection.objects.link(root)
    shell = apply_modifiers(build_body_shell())
    skin = kit.Skin(shell)
    parts = [shell] + cut_panels(shell)
    parts += detail.build_front(skin) + detail.build_rear(skin)
    dlo_front = max(dlo_outline())[0]
    parts += detail.build_exterior(skin, dlo_front, HANDLES, belt_z) + detail.build_underside()
    glass = cut.offset(dlo_outline(), 0.013)
    bands = [[(yc - h, 0.8), (yc + h, 0.8), (yc + h, 1.5), (yc - h, 1.5)] for yc, h in ((Y_B, B_HALF), (Y_C, C_HALF))]
    parts += detail.build_cabin([(TOP, screen_outline(True, 0.03), ()), (TOP, screen_outline(False, 0.03), ()),
                                 (SIDE, glass, bands)])
    spec = kit.fine(wheel.fine_spec(wheel.ALLOY_19), wheel.ALLOY_19)
    wheels = [wheel.build_wheel(k, c, spec, caliper_at=a) for k, c, a in (
        ('WheelFrontL', (-TRACK / 2, Y_FA, TYRE_R), 165), ('WheelFrontR', (TRACK / 2, Y_FA, TYRE_R), 165),
        ('WheelRearL', (-TRACK / 2, Y_RA, TYRE_R), 15), ('WheelRearR', (TRACK / 2, Y_RA, TYRE_R), 15))]
    for p in parts + wheels:
        p.parent = root
    bpy.context.view_layer.update()
    dims = measure(root, wheels)
    return root, dims


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    kit.FINE = '--player' in argv
    out = 'tools/blender/out/' + NAME
    render, do_export, views, beauty = True, True, None, None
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
        export.check_contract(glb, tri_max=kit.fine(export.PLAYER_MAX, export.TRI_MAX))
        print('contract OK')
    if beauty:
        studio.render_beauty(out, NAME, draft=beauty == '--beauty-draft')


if __name__ == '__main__':
    main()
