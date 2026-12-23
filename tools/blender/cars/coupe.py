"""coupe: a two-door fastback muscle coupe (proportions of the American pony-car class), built from code.

  blender -b --factory-startup -P tools/blender/cars/coupe.py -- --out tools/blender/out/coupe
      [--player] [--no-render] [--views front34,side,nose] [--no-export] [--beauty | --beauty-draft]

Writes coupe.blend, coupe_<view>.png previews (EEVEE), coupe.glb and stats.json, then checks the glb against the
car contract (tools/blender/README.md). Built the way the saloon is (read saloon.py's header):

  1. build_body_shell(): one half shell lofted from coupe_shape.section(y), closed at nose and tail by
     end_ring(), creased, mirrored, subdivided once, applied.
  2. cut_panels(): outlines cut into that skin with lib/cut.py: windscreen and fastback glass with a frit border,
     side glass (door glass, quarter bar, quarter window), the shut lines (bonnet, doors, boot lid, bumpers, fuel
     flap) grooved, the lamp covers, the black tail panel, chin and valance, and the holes for grille, intakes,
     side scoops, bonnet vents and plate recess. Glass and lamp covers are split off as their own objects.
  3. coupe_detail.py builds everything else from the same numbers (lamp units, grille, splitter, spoiler,
     diffuser, mirrors, cabin ...); the wheels come from lib/wheel.py (COUPE_WHEEL: ALLOY_19 grown to the
     coupe's 0.345 m tyre).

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

import fine_detail as fd  # noqa: E402
import coupe_detail as detail  # noqa: E402

from coupe_shape import *  # noqa: E402,F401,F403


# ---------------------------------------------------------------- materials (glTF-exportable Principled only)
MAT_SPEC = {
    'Paint 1': dict(color=(0.30, 0.31, 0.33), metal=0.6, rough=0.28, coat=1.0),
    'Glass': dict(color=(0.02, 0.025, 0.03), rough=0.03, alpha=0.66),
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
    'Reflector': dict(color=(0.42, 0.02, 0.02), rough=0.10),
    'Tyre Tread': dict(color=(0.025, 0.025, 0.025), rough=0.85),          # the tread (the engine sipes it)
    'Tyre Wall': dict(color=(0.03, 0.03, 0.03), rough=0.8),               # sidewalls (the engine letters them)
    'Rim': dict(color=(0.62, 0.63, 0.65), metal=1.0, rough=0.28),
    'Rim Dark': dict(color=(0.07, 0.07, 0.08), metal=0.8, rough=0.4),
    'Brake Disc': dict(color=(0.28, 0.28, 0.29), metal=1.0, rough=0.45),
    'Caliper': dict(color=(0.55, 0.03, 0.02), rough=0.35, coat=0.5),
    'Interior': dict(color=(0.035, 0.035, 0.04), rough=0.8),
    'Leather': dict(color=(0.20, 0.028, 0.022), rough=0.5),
    'Underbody': dict(color=(0.03, 0.03, 0.03), rough=0.9),
}
BODY_SLOTS = ('Paint 1', 'Trim Black', 'Gloss Black', 'Glass', 'Lens', 'Lens Red')
SLOT = {n: i for i, n in enumerate(BODY_SLOTS)}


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
        elif r == R_RO and y > 0.80 and main:
            w = 0.8 * smoothstep(1.88, 1.50, y)                             # the bonnet's ridges (not round the nose)
        elif r in (R_RI, R_RI + 1) and main:
            w = (0.25 if r == R_RI else 0.9) * min(1.0, DOME_H(y) / 0.012)  # the power dome's foot and top edge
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
Y_QUARTER, Q_HALF = -0.66, 0.014      # the bar between the door glass and the quarter window: y, half width
Y_DOOR_F, Y_DOOR_R = 0.66, Y_QUARTER + Q_HALF     # the door's leading edge at the sill; its trailing edge
HANDLE = Y_DOOR_R + 0.17              # the door handle's centre (y)
SAIL = 0.13                           # length of the black sail in the front end of the side glass
Z_BUMPER_LINE = 0.718                 # the rear bumper's shut line (just above its shelf)
FUEL_FLAP = (-1.955, 0.815, 0.062)    # centre (y, z) and half size, right side only


def _scan(ok, y, step):
    while not ok(y):
        y += step
    return y


def belt_z(y):
    return DECK_E(y) + 0.006


def rail_z(y):
    return TENT_RO(y) - 0.008


def dlo_front():
    """The front end (y) of the side glass opening: where the roof rail stands 80 mm above the belt."""
    return _scan(lambda y: rail_z(y) - belt_z(y) >= 0.080, 0.75, -0.005)


def dlo_outline():
    """The side glass opening in the side view: belt line, roof rail, and the quarter window's tapered tail."""
    yf = dlo_front()
    yk = _scan(lambda y: rail_z(y) - belt_z(y) <= 0.165, -0.90, -0.005)       # where the tail leaves the rail
    yb = yk - 0.10                                                            # the quarter window's rear point
    pts, rad = [], []
    n = 14
    for k in range(n + 1):
        y = lerp(yf, yb, k / n)
        pts.append((y, belt_z(y)))
        rad.append(0.020 if k == n else 0.022 if k == 0 else 0)
    n = 20
    for k in range(n + 1):
        y = lerp(yk, yf, k / n)
        pts.append((y, rail_z(y)))
        rad.append(0.050 if k == 0 else 0.022 if k == n else 0)
    return cut.fillet(pts, rad, 3)


def glass_bars():
    """The black parts of the side glass (side view, y ranges): the sail in its front end, the quarter bar."""
    return (dlo_front() - SAIL, dlo_front() + 0.05), (Y_QUARTER - Q_HALF, Y_QUARTER + Q_HALF)


def screen_outline(front, edge=0.0):
    """Half outline (top view, x >= 0, closed across the centre) of the windscreen / fastback glass, drawn
    `edge` inside the glass edge (the frit's inner line)."""
    side = 0.012 + edge
    if front:
        yc, sweep, base = -0.105 + edge, 0.10, -(0.025 + 2.2 * edge)
    else:
        yc, sweep, base = -0.90 - edge, -0.06, 0.030 + 1.6 * edge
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


def bonnet_outline():
    """The bonnet's shut line in the top view (half, open): rear edge, side along the wing top, leading edge."""
    pts = [(-0.02, valley_y(0.0, True) + 0.05)]
    pts += [(x, valley_y(x, True) + 0.05) for x in (0.66 * k / 7 for k in range(8))]
    side = lambda y: W_HALF(y) - BELT_IN(y) - 0.032
    pts.append((side(0.60) - 0.004, 0.60))
    y0 = Y_F_END - 0.05                                  # (the line's corners keep clear of the loft's stations)
    pts += [(side(y), y) for y in (0.80, 1.125, 1.51, y0)]
    x0 = side(y0)
    for k in range(1, 13):
        th = (k / 12) ** 1.5 * math.pi / 2               # (closer points where the line turns in across the nose)
        pts.append((x0 * math.cos(th) ** (2 / SUPER_F) if k < 12 else 0.0, y0 + 0.335 * math.sin(th) ** (2 / SUPER_F)))
    pts.append((-0.02, pts[-1][1]))
    return pts


def boot_outlines():
    """The boot lid: front edge and sides on the deck (top view), sides down the tail (rear view)."""
    top = [(-0.02, valley_y(0.0, False) - 0.035)]
    top += [(x, valley_y(x, False) - 0.035) for x in (0.58 * k / 6 for k in range(7))]
    top += [(0.66, top[-1][1] + 0.004), (0.655, -2.30), (0.65, -2.45), (0.65, -2.66)]
    rear = [(0.65, 1.14), (0.65, 1.01), (0.61, Z_BUMPER_LINE)]
    return top, rear


def door_bottom_z(y):
    """The door's lower edge: just above the rocker's light-catcher, rising with it to the rear."""
    return Z_SILL(0.0) + 0.100 + 0.070 * smoothstep(0.9, -0.9, y) + 0.048


def door_outlines():
    """Shut lines in the side view: the door's leading edge up to the front end of the side glass, its trailing
    edge down from the quarter bar, and its bottom edge above the rocker."""
    y = dlo_front() - 0.03
    up = Vector((belt_z(y - 0.01) - belt_z(y + 0.01), 0.02)).normalized()      # square to the belt line
    foot = Vector((y, belt_z(y))) - 0.015 * up
    zf, zr = door_bottom_z(Y_DOOR_F), door_bottom_z(Y_DOOR_R)
    lead = [(Y_DOOR_F, zf)]
    for k in range(7):
        t = k / 6
        lead.append((lerp(Y_DOOR_F, foot.x, t * t), (1 - t) ** 2 * 0.60 + 2 * t * (1 - t) * 0.82 + t * t * foot.y))
    # the last step crosses the belt squarely and ends inside the glass's surround: the cut's end cap stays there
    lead.append(tuple(foot + 0.020 * up))
    trail = [(Y_DOOR_R, belt_z(Y_DOOR_R) + 0.005), (Y_DOOR_R, zr)]
    bottom = [(lerp(Y_DOOR_F, Y_DOOR_R, k / 8), door_bottom_z(lerp(Y_DOOR_F, Y_DOOR_R, k / 8))) for k in range(9)]
    return lead, trail, bottom


def handle_scoop():
    """The recess behind the door handle, side view: a rounded slot in the undercut below the shoulder crease."""
    z = Z_CREASE(HANDLE) - 0.014
    return cut.fillet([(HANDLE - 0.105, z - 0.024), (HANDLE + 0.105, z - 0.024), (HANDLE + 0.105, z + 0.024),
                       (HANDLE - 0.105, z + 0.024)], 0.02, 2)


def cut_panels(shell, skin):
    """Cut every outline into the skin (on the right half, then mirrored), paint the areas, groove the gaps and
    split the glass and the lamp covers off. Returns those objects."""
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
    # ---- bonnet and the scuttle panel between it and the glass
    bonnet = bonnet_outline()
    c.cut(TOP, bonnet, gap=True)
    base = [p for p in screen_outline(True) if p[1] > 0.45 and p[0] >= 0]      # the glass base, corner to centre
    rear_edge = bonnet[:10]
    c.cut(TOP, [base[0], rear_edge[-1]])
    paint(c.inside(TOP, [(-0.02, base[-1][1])] + base[::-1] + rear_edge[::-1]), 'Trim Black', only='Paint 1')
    # ---- boot lid, the rear bumper's line
    top, rear = boot_outlines()
    c.cut(View.top(depth=0.95), top, gap=True)         # (not the bumper's shelf below the lid)
    tail = View.rear(depth=2.2)                        # (not the haunches further forward)
    c.cut(tail, rear, gap=True)
    c.cut(tail, [(0.97, Z_BUMPER_LINE), (-0.02, Z_BUMPER_LINE)], gap=True)
    c.cut(SIDE, [(Y_R_END + 0.05, Z_BUMPER_LINE), (-2.08, Z_BUMPER_LINE), (-1.92, 0.63), (-1.72, 0.47)], gap=True)
    # ---- side glass: black surround, glass, the quarter bar
    dlo = dlo_outline()
    glass = cut.offset(dlo, 0.013)
    c.cut(SIDE, dlo, closed=True, gap=True)
    c.cut(SIDE, glass, closed=True)
    bars = glass_bars()
    for y in (bars[0][0], *bars[1]):
        c.cut(SIDE, [(y, belt_z(y) + 0.007), (y, rail_z(y) - 0.007)])         # ends inside the surround
    paint(c.inside(SIDE, dlo), 'Gloss Black')
    inner = set(c.inside(SIDE, glass))
    paint(inner, 'Glass')
    for y0, y1 in bars:
        paint([f for f in c.inside(SIDE, [(y0, 0.8), (y1, 0.8), (y1, 1.5), (y0, 1.5)]) if f in inner], 'Gloss Black')
    # ---- door, handle recess
    for line in door_outlines():
        c.cut(SIDE, line, gap=True)
    scoop = handle_scoop()
    c.cut(SIDE, scoop, closed=True)
    paint(c.inside(SIDE, scoop), 'Trim Black')
    # ---- the black panel between the tail lamps (its ends run under the lamp covers, cut next)
    panel = detail.tail_panel_half()
    c.cut(REAR, panel, closed=True)
    paint(c.inside(REAR, panel), 'Gloss Black')
    # ---- lamp covers, grille, intakes, vents and recesses (coupe_detail.py builds what is behind them)
    kill = []
    for view, outline, frame, becomes in detail.openings(skin):
        inner = outline
        if frame:
            c.cut(view, outline, closed=True, gap=True)
            inner = cut.offset(outline, frame)
            paint(c.inside(view, outline), 'Gloss Black')
        c.cut(view, inner, closed=True, gap=becomes != 'hole')
        faces = c.inside(view, inner)
        if becomes == 'hole':
            kill += faces
        else:
            paint(faces, becomes)
    bmesh.ops.delete(bm, geom=list(set(kill)), context='FACES')
    c.cut(detail.LAMP_F, detail.bumper_wing_line(skin), gap=True)
    # ---- black lower trim: the chin under the front bumper, the valance under the rear one
    c.cut(FRONT, [(-0.02, detail.Z_CHIN), (0.97, detail.Z_CHIN)])
    c.cut(SIDE, [(1.78, detail.Z_CHIN), (2.32, detail.Z_CHIN)])
    for f in bm.faces:
        ctr = f.calc_center_median()
        if ctr.y > Y_FA + ARCH_R + 0.05 and ctr.z < detail.Z_CHIN:
            f.material_index = SLOT['Trim Black']
    valance = detail.valance_half()
    c.cut(REAR, valance, closed=True)
    paint(c.inside(REAR, valance), 'Trim Black')
    # ---- the other half, the fuel flap (right side only), then the grooves
    c.mirror()
    y, z, h = FUEL_FLAP
    c.cut(SIDE, cut.fillet([(y - h, z - h), (y + h, z - h), (y + h, z + h), (y - h, z + h)], 0.022, 3), closed=True, gap=True)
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
    kit.materials(fd.materials(MAT_SPEC))
    root = bpy.data.objects.new(NAME, None)
    bpy.context.scene.collection.objects.link(root)
    shell = apply_modifiers(build_body_shell())
    skin = kit.Skin(shell)
    parts = [shell] + cut_panels(shell, skin)
    parts += detail.build_front(skin) + detail.build_rear(skin)
    parts += detail.build_exterior(skin, dlo_front(), HANDLE, belt_z) + detail.build_underside()
    parts += detail.build_cabin([(TOP, screen_outline(True, 0.03), ()), (TOP, screen_outline(False, 0.03), ()),
                                 (SIDE, cut.offset(dlo_outline(), 0.013), glass_bars())])
    spec = kit.fine(wheel.fine_spec(COUPE_WHEEL), COUPE_WHEEL)
    wheels = [wheel.build_wheel(k, c, spec=spec, caliper_at=a) for k, c, a in (
        ('WheelFrontL', (-TRACK / 2, Y_FA, TYRE_R), 165), ('WheelFrontR', (TRACK / 2, Y_FA, TYRE_R), 165),
        ('WheelRearL', (-TRACK / 2, Y_RA, TYRE_R), 15), ('WheelRearR', (TRACK / 2, Y_RA, TYRE_R), 15))]
    for p in parts + wheels:
        p.parent = root
    bpy.context.view_layer.update()
    return root, measure(root, wheels)


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    kit.FINE = '--player' in argv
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
        export.check_contract(glb, tri_max=kit.fine(export.PLAYER_MAX, export.TRI_MAX))
        print('contract OK')
    if beauty:
        studio.render_beauty(out, NAME, draft=beauty == '--beauty-draft')


if __name__ == '__main__':
    main()
