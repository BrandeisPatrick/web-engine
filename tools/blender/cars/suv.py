"""suv: a compact five-door crossover (proportions of the best-selling American family crossovers), built from code.

  blender -b --factory-startup -P tools/blender/cars/suv.py -- --out tools/blender/out/suv
      [--player] [--no-render] [--views front34,side,nose] [--no-export] [--beauty | --beauty-draft]
      (views: the five defaults, the kit's close-ups, and close_views(): nose, tail, lamp, taillamp, mirror, spoiler, under)

Writes suv.blend, suv_<view>.png previews (EEVEE), suv.glb and stats.json, then checks the glb against the car
contract (tools/blender/README.md). --player builds the driven car's level, as saloon.py's does. Built the way the
saloon is (read saloon.py's header):

  1. build_body_shell(): one half shell lofted from suv_shape.section(y), closed at nose and tail by end_ring(),
     creased (shoulder, sill step, bonnet ridges and leading edge, spoiler lip, D-pillar edge, tailgate top),
     mirrored, subdivided once, applied. The lip round the open bottom edge is cladding from the start.
  2. cut_panels(): outlines cut into that skin with lib/cut.py. Glass with a frit border, the side glass with gloss
     black pillar bars and a bright belt strip, lamp covers, the grille's frame and the openings suv_detail.py fills.
     Shut lines (bonnet, four doors, tailgate, bumpers, fuel flap, glass edges) become V grooves. The unpainted
     cladding (round the arches, along the sills, across both lower bumpers) is then lifted off the skin
     (raise_cladding): a part with an edge, thicker at the arch lips.
  3. suv_detail.py: lamp units, grille, intakes, fog lamps, skid plates, plates, spoiler, roof rails, mirrors,
     handles, wipers, underside, cabin. The wheels come from lib/wheel.py (SUV_WHEEL: ALLOY_19 on a taller tyre).

Outlines that wrap a corner are guide points dropped onto the skin: ('f', x, z) front view, ('r', x, z) rear
view, ('s', y, z) side view, ('t', x, y) top view; suv_detail.guides() turns them into the cutting view's
coordinates.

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
import suv_detail as detail  # noqa: E402
from suv_detail import fillet_open, guides  # noqa: E402

from suv_shape import *  # noqa: E402,F401,F403


# ---------------------------------------------------------------- materials (glTF-exportable Principled only)
MAT_SPEC = {
    'Paint 1': dict(color=(0.30, 0.31, 0.33), metal=0.6, rough=0.28, coat=1.0),
    'Glass': dict(color=(0.02, 0.025, 0.03), rough=0.03, alpha=0.55),
    'Headlight': dict(color=(0.80, 0.83, 0.87), rough=0.08, emit=0.6),
    'Headlight Lens': dict(color=(0.10, 0.13, 0.18), rough=0.03, coat=1.0, emit=0.12, emit_color=(0.8, 0.9, 1.0)),
    'Brakelight': dict(color=(0.60, 0.02, 0.02), rough=0.15, emit=0.5, emit_color=(1.0, 0.04, 0.02)),
    'Brakelight High': dict(color=(0.60, 0.02, 0.02), rough=0.15, emit=0.5, emit_color=(1.0, 0.04, 0.02)),   # the high stop lamp
    'Signallight': dict(color=(0.90, 0.45, 0.05), rough=0.15),
    'License': dict(color=(0.85, 0.85, 0.82), rough=0.4),
    'Trim Black': dict(color=(0.022, 0.022, 0.024), rough=0.62),
    'Gloss Black': dict(color=(0.008, 0.008, 0.010), rough=0.06, coat=1.0),
    'Chrome': dict(color=(0.82, 0.83, 0.85), metal=1.0, rough=0.12),
    'Lens': dict(color=(0.03, 0.035, 0.04), rough=0.02, alpha=0.12),          # clear cover: no diffuse of its own
    'Lens Red': dict(color=(0.38, 0.006, 0.006), rough=0.03, alpha=0.62),
    'Reflector': dict(color=(0.42, 0.02, 0.02), rough=0.10),                  # red, never lit: reflectors
    'Tyre Tread': dict(color=(0.025, 0.025, 0.025), rough=0.85),          # the tread (the engine sipes it)
    'Tyre Wall': dict(color=(0.03, 0.03, 0.03), rough=0.8),               # sidewalls (the engine letters them)
    'Rim': dict(color=(0.62, 0.63, 0.65), metal=1.0, rough=0.28),             # also roof rails and skid plates
    'Rim Dark': dict(color=(0.07, 0.07, 0.08), metal=0.8, rough=0.4),
    'Brake Disc': dict(color=(0.28, 0.28, 0.29), metal=1.0, rough=0.45),
    'Caliper': dict(color=(0.12, 0.12, 0.13), rough=0.45),
    'Interior': dict(color=(0.035, 0.035, 0.04), rough=0.8),
    'Leather': dict(color=(0.27, 0.25, 0.22), rough=0.6),                     # the seats: a light stone grey
    'Underbody': dict(color=(0.03, 0.03, 0.03), rough=0.9),
}
BODY_SLOTS = ('Paint 1', 'Trim Black', 'Gloss Black', 'Chrome', 'Glass', 'Lens', 'Lens Red')
SLOT = {n: i for i, n in enumerate(BODY_SLOTS)}
CLAD = 'clad'                          # face attribute: 1 on the cladding
OWN = 5                                # cut.GROOVE value of a face that keeps its own normal and is no groove


# ---------------------------------------------------------------- wheels: the kit's alloy on a taller tyre
def _grow_tyre(spec, r, w):
    """ALLOY_19 with the tyre's outer radius r and width w: the sidewall stretches, the bead stays on the rim."""
    bead, r0, w0 = spec['tyre'][0][0], spec['tyre_r'], spec['tyre_w']
    g = lambda pts: [(bead + (rr - bead) * (r - bead) / (r0 - bead), x * w / w0) for rr, x in pts]
    return dict(spec, tyre_r=r, tyre_w=w, tyre=g(spec['tyre']), grooves_inboard=g(spec['grooves_inboard']))


SUV_WHEEL = dict(_grow_tyre(wheel.ALLOY_19, TYRE_R, TYRE_W), segments=32, rim_segments=24)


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
    lip = END_STEPS + min(range(len(ys)), key=lambda i: abs(ys[i] - Y_LIP))
    # crease weights (rows and stations are still a clean grid)
    cl = bm.edges.layers.float.new('crease_edge')
    for e in bm.edges:
        a, b = e.verts
        w = 0.0
        if row_of[a] != row_of[b]:
            if st_of[a] == st_of[b] == lip and min(row_of[a], row_of[b]) >= R_RO:
                w = 0.85                                                    # the spoiler lip
            if w:
                e[cl] = w
            continue
        r, s = row_of[a], (st_of[a] + st_of[b]) / 2
        y = (a.co.y + b.co.y) / 2
        main = first_main <= s <= last_main
        nose_k = max(0.0, 1 - (s - last_main) / END_STEPS) if s > last_main else 1.0
        tail_k = max(0.0, 1 - (first_main - s) / END_STEPS) if s < first_main else 1.0
        if r == R_CREASE:
            w = 0.8 * min(1.0, nose_k * 1.5) * min(1.0, tail_k * 1.5)       # the shoulder line
        elif r in (R_SILL, R_CATCH) and main:
            w = 0.6 * smoothstep(1.85, 1.10, abs(y))
        elif r == R_RO and y > 1.0:
            w = 0.5 * nose_k * smoothstep(1.0, 1.35, y)                     # the bonnet's ridges, fading out before the cowl
        elif r == R_BELT and y > 1.30:
            w = 0.45                                                        # the wing tops and the bonnet's leading edge
        elif r in (R_RO, R_RI) and s < lip:
            w = 0.6                                                         # the D-pillar's edges beside the rear screen
        elif r == R_BELT and s < first_main:
            w = 0.6                                                         # the tailgate's top edge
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
    # the open bottom edge (sills, arches, bumpers) turns inward: a lip with some thickness, part of the cladding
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
    for g in res['geom']:
        if isinstance(g, bmesh.types.BMFace):
            g.material_index = SLOT['Trim Black']
        elif isinstance(g, bmesh.types.BMVert):
            for e in g.link_edges:
                o = e.other_vert(g)
                if o in off:
                    g.co = g.co + off[o]
                    if abs(o.co.x) < 1e-5:
                        g.co.x = 0.0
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


# ---------------------------------------------------------------- outlines
SIDE, TOP, REAR, FRONT = View.side(), View.top(), View.rear(), View.front()
LAMP_F, LAMP_R = detail.LAMP_F, detail.LAMP_R
_C45 = math.sqrt(0.5)
GATE = View((1, 0, 0), (0, _C45, _C45), (0, -_C45, _C45), depth=1.9)     # from behind and above: roof, screen and tail at once
Y_DOOR_F = 0.775                       # the front door's leading edge at the sill
Y_B, B_HALF = -0.085, 0.045            # the B pillar's black bar: y, half width
Y_C, C_HALF, C_LEAN = -1.035, 0.016, 0.05   # the bar between rear door glass and quarter window (leans back at the top)
Y_QW_TOP, Y_QW_BOT = -1.52, -1.66      # the quarter window's trailing edge: at the rail, at the belt
KICK = 0.050                           # how far the belt line kicks up under the quarter window
DLO_BAND = 0.014                       # the black band round the side glass
Z_CLAD_F, Z_CLAD_FC = 0.445, 0.552     # the cladding's top on the front bumper: at the corners, round the lower intake
Z_CLAD_S = 0.400                       # ... along the sills: the doors' bottom edge
Z_CLAD_R, Z_CLAD_RC = 0.500, 0.552     # ... on the rear bumper: at the corners, across the middle
CLAD_BAND = 0.055                      # the cladding round each arch
CLAD_LIP = 0.009                       # how much further than detail.CLAD_T the cladding stands off at the arch's edge
Y_GATE = -1.900                        # the tailgate's hinge line across the roof
X_GATE, Z_GATE = 0.705, 0.672          # the tailgate's side edge below the lamps; its bottom edge, the rear bumper's top
X_BUMP = X_GATE - 0.09                 # where the bumper's top line leaves the tailgate's bottom edge (a vertex of both)
HANDLES = (Y_B + 0.165, Y_C + 0.185)   # handle centres (y), front and rear door
FUEL_FLAP = (-1.62, 0.915, 0.060)      # centre (y, z) and half size, right side only


def _scan(ok, y, step):
    while not ok(y):
        y += step
    return y


def belt_z(y):
    return DECK_E(y) + 0.008 + KICK * smoothstep(-0.95, -1.13, y)


def rail_z(y):
    return TENT_RO(y) - 0.008


def c_bar_y(z):
    """The centre of the bar between the rear door's glass and the quarter window at height z."""
    return Y_C - C_LEAN * (z - 0.9) / 0.8


def dlo_outline():
    """The side glass opening in the side view: belt line (kicked up under the quarter window), roof rail, and the
    quarter window's trailing edge."""
    yf = _scan(lambda y: rail_z(y) - belt_z(y) >= 0.035, 1.05, -0.005)        # front tip (A-pillar foot)
    pts, rad = [], []
    n = 24
    for k in range(n + 1):
        y = lerp(yf, Y_QW_BOT, k / n)
        pts.append((y, belt_z(y)))
        rad.append(0.025 if k == n else 0.006 if k == 0 else 0)
    n = 20
    for k in range(n + 1):
        y = lerp(Y_QW_TOP, yf, k / n)
        pts.append((y, rail_z(y)))
        rad.append(0.045 if k == 0 else 0.006 if k == n else 0)
    return cut.fillet(pts, rad, 3)


def pillar_bars():
    """The B pillar's bar and the leaning bar ahead of the quarter window, as side-view quads taller than the glass."""
    c = [(c_bar_y(0.9) - C_HALF, 0.9), (c_bar_y(0.9) + C_HALF, 0.9), (c_bar_y(1.7) + C_HALF, 1.7), (c_bar_y(1.7) - C_HALF, 1.7)]
    return [[(Y_B - B_HALF, 0.9), (Y_B + B_HALF, 0.9), (Y_B + B_HALF, 1.7), (Y_B - B_HALF, 1.7)], c]


def screen_outline(edge=0.0):
    """Half outline (top view, x >= 0, closed across the centre) of the windscreen, drawn `edge` inside the glass
    edge (the frit's inner line)."""
    side = 0.014 + edge
    yc, sweep, base = 0.155 - edge, 0.06, -(0.025 + 2.0 * edge)
    y_tc = yc - sweep
    x_tc = roof_edge_x(y_tc) - side
    y_bc = 0.9
    for _ in range(30):                                  # the base corner: where the side line meets the base line
        x_bc = roof_edge_x(y_bc) - side
        y_bc = valley_y(x_bc, True) + base
    pts, rad = [(-0.02, yc)], [0]
    for k in range(6):
        x = x_tc * k / 5
        pts.append((x, yc - sweep * (x / x_tc) ** 2))
        rad.append(0.04 if k == 5 else 0)
    for k in range(1, 7):
        y = lerp(y_tc, y_bc, k / 6)
        pts.append((roof_edge_x(y) - side, y))
        rad.append(0.035 if k == 6 else 0)
    for k in range(1, 9):
        x = x_bc * (1 - k / 8)
        pts.append((x, valley_y(x, True) + base))
        rad.append(0)
    pts.append((-0.02, pts[-1][1]))
    rad.append(0)
    return cut.fillet(pts, rad, 3)


def rear_screen_outline(edge=0.0):
    """Half outline (rear view (x, z)) of the rear screen in the upright tailgate, under the spoiler."""
    top = lambda x: tent_z(x, Y_LIP - 0.035) - 0.045 - edge
    z0 = 1.195 + edge
    x0, x1 = 0.595 - edge, 0.612 - edge                 # half width at the top / at the bottom
    pts, rad = [(-0.02, top(0.0))], [0]
    for k in range(1, 7):
        x = x0 * k / 6
        pts.append((x, top(x)))
        rad.append(0.05 if k == 6 else 0)
    pts += [(x1, z0), (-0.02, z0)]
    rad += [0.05, 0]
    return cut.fillet(pts, rad, 3)


def sunroof_half():
    """The glass roof panel (top view, half, closed across the centre)."""
    return cut.fillet([(-0.02, -0.06), (0.43, -0.06), (0.43, -0.80), (-0.02, -0.80)], [0, 0.07, 0.07, 0], 3)


def bonnet_outline():
    """The bonnet's shut line in the top view (half, open): rear edge ahead of the scuttle, side along the wing top,
    leading edge just behind the nose's top edge. The first 8 points are the rear edge over the scuttle."""
    back = lambda x: valley_y(x, True) + 0.050
    pts = [(-0.02, back(0.0))] + [(0.58 * k / 6, back(0.58 * k / 6)) for k in range(7)]
    side = lambda y: W_HALF(y) - BELT_IN(y) - 0.030
    yc = back(0.58) - 0.015
    pts += [(side(yc), yc)] + [(side(y), y) for y in (1.22, 1.46, 1.70, Y_F_END)]
    x0, reach = side(Y_F_END), 0.262
    for k in range(1, 9):
        th = k / 8 * math.pi / 2
        pts.append((x0 * math.cos(th) ** (2 / SUPER_F) if k < 8 else 0.0, Y_F_END + reach * math.sin(th) ** (2 / SUPER_F)))
    pts.append((-0.02, pts[-1][1]))
    return fillet_open(pts, {8: 0.05})


def gate_line(skin):
    """The tailgate's shut line (GATE view, half, open): across the roof ahead of the spoiler, down beside the rear
    screen, through the tail lamp, round the lower corner and across above the bumper."""
    g = [('t', 0.615 * k / 4, Y_GATE) for k in range(5)]
    g += [('t', 0.652, Y_GATE - 0.045), ('r', 0.652, 1.50), ('r', 0.656, 1.30), ('r', 0.664, 1.205), ('r', X_GATE, 1.115),
          ('r', X_GATE, Z_GATE + 0.055)]
    g += [('r', x, Z_GATE) for x in (X_GATE - 0.05, X_BUMP, 0.47, 0.31, 0.155, 0.0)]
    pts = guides(skin, GATE, g)
    pts = [(-0.02, pts[0][1])] + pts + [(-0.02, pts[-1][1])]
    return fillet_open(pts, {5: 0.03, 10: 0.03, 11: 0.025, 12: 0.03})


def bumper_lines(skin):
    """The bumpers' shut lines as (view, polyline): front bumper to wing (from the headlamp down to the arch's
    cladding), rear bumper to quarter (round the corner at the tailgate's lower edge, then down to the arch)."""
    band_f = arch_points(Y_FA, CLAD_BAND, 24)[5]
    band_r = arch_points(Y_RA, CLAD_BAND, 24)[20]
    wing = guides(skin, LAMP_F, [detail.HL[7], ('s', 2.035, 0.880), ('s', 1.92, 0.765), ('s', *band_f)])
    return [(LAMP_F, wing),
            (REAR, [(X_BUMP, Z_GATE), (0.98, Z_GATE)]),
            (SIDE, [(Y_R_END - 0.20, Z_GATE), (-2.08, Z_GATE), (-1.94, 0.655), band_r])]


def door_outlines():
    """Shut lines in the side view: the front door's leading edge up to the front of the side glass, the cut between
    the doors, and the rear door's trailing edge down the leaning bar and round the arch. The doors end at the
    sill cladding's top."""
    zb = Z_CLAD_S
    yf = max(dlo_outline())[0]
    tip = (yf - 0.004, belt_z(yf) - 0.010)               # just short of the side glass's front corner: no three-way joint
    lead = [(Y_DOOR_F, zb)]
    for k in range(7):
        t = k / 6
        lead.append((lerp(Y_DOOR_F, tip[0], t * t), (1 - t) ** 2 * 0.70 + 2 * t * (1 - t) * 0.96 + t * t * tip[1]))
    mid = [(Y_B, zb), (Y_B, rail_z(Y_B) + 0.012)]
    z_top = rail_z(Y_C - 0.04) + 0.012
    trail = [(c_bar_y(z_top), z_top), (c_bar_y(0.90), 0.90), (Y_C + 0.004, 0.845)]
    arch = [p for p in arch_points(Y_RA, CLAD_BAND + 0.024, 32) if p[0] > Y_C + 0.03]     # sill upwards
    above = [p for p in arch if p[1] > zb]
    below = arch[len(arch) - len(above) - 1]
    foot = lerp(below[0], above[0][0], (zb - below[1]) / (above[0][1] - below[1]))
    trail += above[::-1] + [(foot, zb)]
    return lead, mid, fillet_open(trail, {2: 0.03})


def handle_scoops():
    """The recess behind each door handle, side view: rounded slots under the shoulder crease."""
    out = []
    for yc in HANDLES:
        z = Z_CREASE(yc) - 0.058
        out.append(cut.fillet([(yc - 0.105, z - 0.024), (yc + 0.105, z - 0.024), (yc + 0.105, z + 0.024),
                               (yc - 0.105, z + 0.024)], 0.02, 2))
    return out


def front_clad_half():
    """The lower front bumper (front view, half): cladding across the bottom, higher round the lower intake."""
    return cut.fillet([(-0.02, Z_CLAD_FC), (0.47, Z_CLAD_FC), (0.56, Z_CLAD_F), (1.00, Z_CLAD_F), (1.00, -0.1), (-0.02, -0.1)],
                      [0, 0.03, 0.03, 0, 0, 0], 3)


def rear_clad_half():
    return cut.fillet([(-0.02, Z_CLAD_RC), (0.50, Z_CLAD_RC), (0.58, Z_CLAD_R), (1.00, Z_CLAD_R), (1.00, -0.1), (-0.02, -0.1)],
                      [0, 0.03, 0.03, 0, 0, 0], 3)


def side_clad_outline():
    """The cladding seen from the side: under a line that runs at the bumpers' and the sill's cladding height and
    rises round each arch, the whole lower body (closed far below the car)."""
    pts = [(2.6, Z_CLAD_F)]
    for ya, z_before, z_after in ((Y_FA, Z_CLAD_F, Z_CLAD_S), (Y_RA, Z_CLAD_S, Z_CLAD_R)):
        keep = [p for p in arch_points(ya, CLAD_BAND, 24) if p[1] > (z_before if p[0] > ya else z_after)]
        pts += [(keep[0][0], z_before)] + keep + [(keep[-1][0], z_after)]
    pts += [(-2.6, Z_CLAD_R), (-2.6, -0.1), (2.6, -0.1)]
    return pts


# ---------------------------------------------------------------- panel gaps, glass, trim and cladding
def raise_cladding(bm, c, clad):
    """The cladding becomes a part of its own: its faces move off the skin along their normals (further at the arch
    lips), with a wall all round where it meets the paint."""
    faces = [f for f in bm.faces if f[clad]]
    geom = faces + list({e for f in faces for e in f.edges}) + list({v for f in faces for v in f.verts})
    res = bmesh.ops.extrude_face_region(bm, geom=geom)   # (edges in geom: the faces underneath are removed)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    new = {g for g in res['geom'] if isinstance(g, bmesh.types.BMVert) and g.is_valid}
    walls = {f for v in new for f in v.link_faces if not all(w in new for w in f.verts)}
    bm.normal_update()
    move = {}
    for v in new:
        lip = 0.0
        for ya in (Y_FA, Y_RA):
            dy, dz = abs(v.co.y - ya) / ARCH_W, max(0.0, v.co.z - TYRE_R) / ARCH_H
            rho = (dy ** ARCH_N + dz ** ARCH_N) ** (1 / ARCH_N)
            lip = max(lip, smoothstep(CLAD_BAND, 0.0, (rho - 1) * ARCH_H))
        nrm = sum((f.normal * f.calc_area() for f in v.link_faces if f not in walls), Vector()).normalized()
        move[v] = nrm * (detail.CLAD_T + CLAD_LIP * lip * smoothstep(0.5, 0.8, abs(v.co.x)))
    for v, d in move.items():
        if abs(v.co.x) < 1e-5:
            d.x = 0.0
        v.co += d
    for f in walls:
        f.material_index = SLOT['Trim Black']
        f[c.layer] = OWN                                 # keeps its own normal (as a groove's faces do)
        for e in f.edges:
            if any(g not in walls for g in e.link_faces):
                e.smooth = False


def cut_panels(shell, skin):
    """Cut every outline into the skin (on the right half, then mirrored), paint the areas, groove the gaps, lift
    the cladding and split the glass and the lamp covers off. Returns those objects."""
    me = shell.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.normal_update()
    clad = bm.faces.layers.int.new(CLAD)
    c = cut.Cutter(bm, snap=kit.fine(0.0025, 0.005))
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().x < 0], context='FACES')
    for f in bm.faces:                                   # the lip round the bottom edge: cladding, flat under its fold
        f[clad] = int(f.material_index == SLOT['Trim Black'])
        f[c.layer] = OWN * f[clad]
    for e in bm.edges:
        if len({f[clad] for f in e.link_faces}) == 2:
            e.smooth = False

    def paint(faces, slot, only=None):
        for f in faces:
            if only is None or f.material_index == SLOT[only]:
                f.material_index = SLOT[slot]

    # ---- screens: frit border, glass; the glass roof panel
    for view, outline in ((TOP, screen_outline), (REAR, rear_screen_outline)):
        outer, inner = outline(), outline(0.03)
        c.cut(view, outer, closed=True, gap=True)
        c.cut(view, inner, closed=True)
        paint(c.inside(view, outer), 'Gloss Black')
        paint(c.inside(view, inner), 'Glass')
    roof = sunroof_half()
    c.cut(TOP, roof, closed=True, gap=True)
    paint(c.inside(TOP, roof), 'Gloss Black')
    # ---- bonnet and the scuttle panel between it and the glass
    bonnet = bonnet_outline()
    c.cut(TOP, bonnet, gap=True)
    y_min = max(p[1] for p in screen_outline()) - 0.06
    base = [p for p in screen_outline() if p[1] > y_min and p[0] >= 0]      # the glass base, corner to centre
    rear_edge = bonnet[:8]
    c.cut(TOP, [base[0], rear_edge[-1]])
    paint(c.inside(TOP, [(-0.02, base[-1][1])] + base[::-1] + rear_edge[::-1]), 'Trim Black', only='Paint 1')
    # ---- tailgate and bumpers
    c.cut(GATE, gate_line(skin), gap=True)
    for view, line in bumper_lines(skin):
        c.cut(view, line, gap=True)
    # ---- side glass: black band, glass, pillar bars, a bright strip along the belt
    dlo = dlo_outline()
    glass = cut.offset(dlo, DLO_BAND)
    c.cut(SIDE, dlo, closed=True, gap=True)
    c.cut(SIDE, glass, closed=True)
    bars = pillar_bars()
    for bar in bars:
        for (y0, z0), (y1, z1) in ((bar[0], bar[3]), (bar[1], bar[2])):
            at = lambda z: lerp(y0, y1, (z - z0) / (z1 - z0))
            za = belt_z(at(1.1)) + 0.007
            zr = rail_z(at(1.55)) - 0.007
            c.cut(SIDE, [(at(za), za), (at(zr), zr)])                         # ends inside the band
    band = set(c.inside(SIDE, dlo))
    inner = set(c.inside(SIDE, glass))
    paint(band, 'Gloss Black')
    paint(inner, 'Glass')
    for bar in bars:
        paint([f for f in c.inside(SIDE, bar) if f in inner], 'Gloss Black')
    for f in band - inner:
        ctr = f.calc_center_median()
        if ctr.z < belt_z(ctr.y) + DLO_BAND * 0.9 and ctr.y > Y_QW_BOT + 0.03:
            f.material_index = SLOT['Chrome']
    # ---- doors, handle recesses
    for line in door_outlines():
        c.cut(SIDE, line, gap=True)
    for scoop in handle_scoops():
        c.cut(SIDE, scoop, closed=True)
        paint(c.inside(SIDE, scoop), 'Trim Black')
    # ---- lamp covers, grille and intake openings, recesses (suv_detail.py builds what is behind them)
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
    # ---- the unpainted cladding: lower bumpers, sills, arches
    for view, outline in ((FRONT, front_clad_half()), (REAR, rear_clad_half()), (SIDE, side_clad_outline())):
        c.cut(view, outline, closed=True)
        for f in c.inside(view, outline):
            if f.material_index == SLOT['Paint 1']:
                f.material_index = SLOT['Trim Black']
                f[clad] = 1
    # ---- the other half, the fuel flap (right side only), the grooves, the cladding's thickness
    c.mirror()
    y, z, h = FUEL_FLAP
    c.cut(SIDE, cut.fillet([(y - h, z - h), (y + h, z - h), (y + h, z + h), (y - h, z + h)], 0.022, 3), closed=True, gap=True)
    c.groove(0.0028, 0.005, SLOT['Trim Black'])
    raise_cladding(bm, c, clad)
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
    parts += detail.build_front(skin) + detail.build_rear(skin) + detail.build_roof(skin, Y_GATE)
    parts += detail.build_exterior(skin, max(dlo_outline()), HANDLES, belt_z) + detail.build_underside()
    parts += detail.build_cabin([(TOP, screen_outline(0.03), ()), (REAR, rear_screen_outline(0.03), ()),
                                 (SIDE, cut.offset(dlo_outline(), DLO_BAND), pillar_bars())])
    spec = kit.fine(wheel.fine_spec(SUV_WHEEL), SUV_WHEEL)
    wheels = [wheel.build_wheel(k, c, spec=spec, caliper_at=a) for k, c, a in (
        ('WheelFrontL', (-TRACK / 2, Y_FA, TYRE_R), 165), ('WheelFrontR', (TRACK / 2, Y_FA, TYRE_R), 165),
        ('WheelRearL', (-TRACK / 2, Y_RA, TYRE_R), 15), ('WheelRearR', (TRACK / 2, Y_RA, TYRE_R), 15))]
    for p in parts + wheels:
        p.parent = root
    bpy.context.view_layer.update()
    return root, measure(root, wheels)


def close_views():
    """Close-ups framed on this car (camera, target, lens), merged into studio.CLOSE: the kit's nose, tail and lamp
    cameras look at a saloon's lamps, 0.3 m lower."""
    return {
        'nose': ((-1.8, 4.3, 1.25), (0.15, 2.2, 0.72), 50),
        'nose_low': ((-1.0, 4.5, 0.42), (0.15, 2.2, 0.62), 50),
        'tail': ((-1.8, -4.5, 1.40), (0.15, -2.3, 0.88), 50),
        'lamp': ((-1.5, 3.4, 1.25), (-0.62, 2.2, 0.98), 75),
        'taillamp': ((-1.65, -3.6, 1.35), (-0.62, -2.25, 1.03), 75),
        'mirror': ((-2.2, 1.9, 1.45), (-1.0, 0.72, 1.15), 85),
        'spoiler': ((-1.9, -3.7, 2.0), (-0.3, -2.1, 1.45), 70),
        'under': ((-0.8, -5.2, 0.35), (0.0, -2.0, 0.5), 55),
    }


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
    studio.CLOSE.update(close_views())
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
