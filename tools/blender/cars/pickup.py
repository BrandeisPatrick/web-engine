"""pickup: a modern full-size crew-cab pickup (the American half-ton class, no one model), built from code.

  blender -b --factory-startup -P tools/blender/cars/pickup.py -- --out tools/blender/out/pickup
      [--no-render] [--views front34,side,nose,bed] [--no-export] [--beauty | --beauty-draft] [--player]

Writes pickup.blend, pickup_<view>.png previews (EEVEE), pickup.glb and stats.json, then checks the glb against
the car contract (tools/blender/README.md). The shape's numbers are in pickup_shape.py (read its header), the
parts on and in the skins in pickup_detail.py. The close-up views are this truck's own (close_views()).
--player builds the level for the car the player drives (the same truck with its small parts and finer rounds,
pickup_detail.FINE; export_game.py --player writes it as player.glb); without it, the hero level.

  1. build_cab_shell(): nose, bonnet and cab as one half shell lofted from pickup_shape.section(y), closed by
     nose_ring() and back_ring(), creased, mirrored, subdivided once, applied.
  2. build_bed_shell(): the open bed lofted from bed_section(y) (body side, rail cap, inner wall); quad strips
     close its ends into the pillars beside the tailgate and behind the cab. Same creases, mirror, subdivision.
  3. cut_skin(): outlines cut into both skins with lib/cut.py. Cab: windscreen with a frit border, bonnet and
     scuttle, the side glass with its black pillar band and mirror patch, the two door apertures, handle recesses,
     the rear window, headlamp covers, the grille opening with its bright surround, black behind the bumper.
     Bed: the tail lamp covers round the corners and the fuel flap (left side). Shut lines become grooves; glass
     and lamp covers are split off as their own objects.
  4. pickup_detail builds everything else from the same numbers; the wheels come from lib/wheel.py.

Blender frame: x to the truck's right, y forward, z up; the origin on the ground at mid-wheelbase. The glTF
export turns this into +Y up with the truck facing -Z.
"""
import math
import os
import sys
import traceback

import bpy
import bmesh
from mathutils import Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib.loft import grid_mesh, lerp, smoothstep  # noqa: E402
from lib import studio, export, cut, kit, wheel  # noqa: E402
from lib.cut import View  # noqa: E402
from lib.kit import M  # noqa: E402
import pickup_detail as detail  # noqa: E402

from pickup_shape import *  # noqa: E402,F401,F403


# ---------------------------------------------------------------- materials (glTF-exportable Principled only)
MAT_SPEC = {
    'Paint 1': dict(color=(0.17, 0.19, 0.22), metal=0.6, rough=0.22, coat=1.0),
    'Glass': dict(color=(0.02, 0.025, 0.03), rough=0.03, alpha=0.55),
    'Headlight': dict(color=(0.80, 0.83, 0.87), rough=0.08, emit=0.6),
    'Headlight Lens': dict(color=(0.10, 0.13, 0.18), rough=0.03, coat=1.0, emit=0.12, emit_color=(0.8, 0.9, 1.0)),
    'Brakelight': dict(color=(0.60, 0.02, 0.02), rough=0.15, emit=0.5, emit_color=(1.0, 0.04, 0.02)),
    'Brakelight High': dict(color=(0.60, 0.02, 0.02), rough=0.15, emit=0.5, emit_color=(1.0, 0.04, 0.02)),   # the high stop lamp
    'Reverselight': dict(color=(0.86, 0.87, 0.88), rough=0.10, metal=0.6, tile=(5, 45)),     # the reverse lamp's reflector
    'Signallight': dict(color=(0.90, 0.45, 0.05), rough=0.15),
    'License': dict(color=(0.50, 0.52, 0.54), rough=0.45, metal=0.15),
    'Trim Black': dict(color=(0.02, 0.02, 0.022), rough=0.5, tile=(7, 25)),      # (tile: the engine's surface for it, lib/kit.py)
    'Gloss Black': dict(color=(0.008, 0.008, 0.010), rough=0.06, coat=1.0),
    'Chrome': dict(color=(0.82, 0.83, 0.85), metal=1.0, rough=0.12),
    'Badge': dict(color=(0.74, 0.75, 0.77), metal=1.0, rough=0.24),           # the maker's letters: satin metal
    'Alloy': dict(color=(0.32, 0.34, 0.36), metal=0.86, rough=0.34),          # brushed extrusions, cast step surrounds
    'Graphite': dict(color=(0.083, 0.099, 0.117), metal=0.65, rough=0.33),   # powder-coated hardware
    'Copper': dict(color=(0.69, 0.216, 0.047), metal=0.65, rough=0.32),       # small anodized accents
    'Prism': dict(color=(0.48, 0.51, 0.54), metal=0.46, rough=0.18, tile=(5, 40)),
    'Bore': dict(color=(0.004, 0.004, 0.004), rough=0.96),
    'Lens': dict(color=(0.03, 0.035, 0.04), rough=0.02, alpha=0.12),          # clear cover: no diffuse of its own
    'Lens Red': dict(color=(0.38, 0.006, 0.006), rough=0.03, alpha=0.5, tile=(4, 45)),      # fluted
    'Reflector': dict(color=(0.42, 0.02, 0.02), rough=0.10, tile=(5, 45)),    # prisms
    'Bedliner': dict(color=(0.035, 0.035, 0.038), rough=0.85, tile=(11, 9)),  # sprayed liner
    'Rubber': dict(color=(0.022, 0.022, 0.023), rough=0.9, tile=(12, 12)),    # ribbed: step pads, mud flaps
    'Mesh': dict(color=(0.11, 0.11, 0.115), rough=0.4, metal=0.6, tile=(13, 5)),   # perforated: the grille's back
    'Tyre': dict(color=(0.025, 0.025, 0.025), rough=0.85),
    'Tyre Tread': dict(color=(0.025, 0.025, 0.025), rough=0.85),          # the tread (the engine sipes it)
    'Tyre Wall': dict(color=(0.03, 0.03, 0.03), rough=0.8),               # sidewalls (the engine letters them)
    'Rim': dict(color=(0.43, 0.45, 0.47), metal=1.0, rough=0.31),
    'Rim Dark': dict(color=(0.07, 0.07, 0.08), metal=0.8, rough=0.4),
    'Brake Disc': dict(color=(0.28, 0.28, 0.29), metal=1.0, rough=0.45),
    'Caliper': dict(color=(0.59, 0.136, 0.027), rough=0.4, metal=0.4),
    'Interior': dict(color=(0.035, 0.035, 0.04), rough=0.8, tile=(7, 25)),
    'Leather': dict(color=(0.115, 0.105, 0.095), rough=0.6, tile=(14, 14)),
    'Underbody': dict(color=(0.03, 0.03, 0.03), rough=0.9, tile=(7, 16)),
}
BODY_SLOTS = ('Paint 1', 'Trim Black', 'Gloss Black', 'Chrome', 'Glass', 'Lens', 'Lens Red', 'Bedliner')
SLOT = {n: i for i, n in enumerate(BODY_SLOTS)}
SPLIT = (('Glass', 'glass'), ('Lens', 'lens'), ('Lens Red', 'lens_red'))


# ---------------------------------------------------------------- wheels: the kit's alloy as a 22 inch truck wheel
def _truck_wheel(r, w, k=1.12):
    """lib/wheel.py's alloy grown k times in radius (rim, spokes, brake) under a light-truck tyre of radius r and
    width w: an upright sidewall, a square shoulder, a flat tread with a groove a side and one in the centre.
    Profiles are (radius, axial), as the kit wants them."""
    a = wheel.ALLOY_19
    grow = lambda pts: [(rad * k, x) for rad, x in pts]  # noqa: E731
    b, h, g = a['tyre'][0][0] * k, w / 2, r - 0.011
    side = [(b, 0.1050), (b + 0.012, 0.1215), (b + 0.036, h - 0.004), (lerp(b, r, 0.45), h), (lerp(b, r, 0.70), h - 0.002),
            (r - 0.030, h - 0.008), (r - 0.013, h - 0.017), (r - 0.004, h - 0.029), (r, h - 0.044)]
    return dict(a, tyre_r=r, tyre_w=w, tyre=side + [(r, 0.066), (g, 0.058), (r, 0.050), (r, 0.012), (g, 0.0)],
                grooves_inboard=[(r, -0.012), (r, -0.050), (g, -0.058), (r, -0.066)],
                lip=grow(a['lip']), barrel=grow(a['barrel']), disc=grow(a['disc']), spoke_r=[x * k for x in a['spoke_r']],
                caliper=dict(a['caliper'], r0=a['caliper']['r0'] * k, r1=a['caliper']['r1'] * k),
                twin_hub=11.0, twin_rim=9.5, spoke_w=[0.032, 0.034, 0.036, 0.044, 0.049, 0.052],
                hub=[(0.0005, 0.096), (0.031, 0.094), (0.039, 0.091), (0.041, 0.077), (0.072, 0.071), (0.079, 0.067), (0.076, 0.035)],
                segments=detail.fine(64, 32), rim_segments=detail.fine(48, 28), spokes=6, bolts=6, bolt_r=0.057, bolt_size=0.011)


def shoulder_blocks(root):
    """The outboard row of rubber lugs wraps over the shoulder onto the sidewall. The tread surface between
    them and the inboard side of the tyre still use the shared wheel texture. All points inside the rolling radius."""
    side = 1 if root.location.x > 0 else -1
    verts, faces = [], []
    for k in range(48):
        start = len(verts)
        for x, r, skew in ((0.097, 0.420, 0), (0.120, 0.416, 0.13), (0.134, 0.396, 0.20), (0.136, 0.374 + 0.009 * (k % 2), 0.17)):
            for dr, da in ((-0.012, -0.38), (0, -0.31), (0, 0.31), (-0.012, 0.38)):
                a = (k + skew + da) * math.tau / 48
                verts.append((side * x, (r + dr) * math.cos(a), (r + dr) * math.sin(a)))
        for i in range(3):
            for j in range(3):
                a = start + 4 * i + j
                faces.append((a, a + 1, a + 5, a + 4))
        faces.extend([(start + 3, start + 2, start + 1, start), (start + 12, start + 13, start + 14, start + 15)])
    blocks = kit.mesh(root.name + '_Blocks', verts, faces, M['Tyre'], smooth=False)
    # The top of each lug faces radially out. Keep these separate from the textured tyre's UVs.
    if blocks.data.polygons[1].normal.y < 0:
        blocks.data.flip_normals()
    blocks.parent = root



# ---------------------------------------------------------------- lofting
def _loft(name, rings, nc, crease, mats=None, extra=None):
    """A half shell from rings of nc points: crease(row, ring, y) -> weight for edges along a row, mats(row) ->
    material slot of the faces above a row, extra(bm, grid) adds faces (grid: the vertices, ring by ring). The
    open bottom edge (row 0) turns inward as a lip. Returns the object with Mirror and Subdivision modifiers."""
    ob = grid_mesh(name, rings)
    me = ob.data
    for n in BODY_SLOTS:
        me.materials.append(M[n])
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.verts.ensure_lookup_table()
    grid = list(bm.verts)
    row_of = {v: v.index % nc for v in grid}
    ring_of = {v: v.index // nc for v in grid}
    if mats:
        for f in bm.faces:
            f.material_index = mats(min(row_of[v] for v in f.verts))
    cl = bm.edges.layers.float.new('crease_edge')
    for e in bm.edges:
        a, b = e.verts
        if row_of[a] == row_of[b]:
            w = crease(row_of[a], (ring_of[a] + ring_of[b]) / 2, (a.co.y + b.co.y) / 2)
            if w:
                e[cl] = w
    if extra:
        extra(bm, grid)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.normal_update()
    probe = max(bm.faces, key=lambda f: f.calc_center_median().x)        # the body side faces outward (+x)
    if probe.normal.x < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
        bm.normal_update()
    edges = [e for e in bm.edges if e.is_boundary and all(row_of.get(v) == 0 for v in e.verts)]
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


def _side_crease(r):
    """Crease weights shared by the cab and the bed side: the shoulder crease and the sill."""
    return {R_CREASE: 0.85, R_SILL: 0.5}.get(r, 0.0)


def build_cab_shell():
    ys = stations(Y_R_END, Y_F_END)
    ease = lambda n: [1 - (1 - k / n) ** END_EASE for k in range(1, n + 1)]  # noqa: E731
    rings = [back_ring(a) for a in reversed(ease(BACK_STEPS))]
    rings += [[(x, y, z) for x, z in section(y)] for y in ys]
    rings += [nose_ring(a) for a in ease(NOSE_STEPS)]
    first, last = BACK_STEPS, BACK_STEPS + len(ys) - 1

    def crease(r, s, y):
        nose_k = max(0.0, 1 - (s - last) / NOSE_STEPS) if s > last else 1.0
        w = _side_crease(r) * min(1.0, nose_k * 1.6)
        if r == R_BELT:
            w = 0.6 * smoothstep(1.05, 1.25, y)                             # the bonnet's edge, round the nose
        elif r in (R_DOME, R_DOME - 1) and 1.30 < y < 2.40:
            w = 0.35                                                        # the power dome's edge
        elif r == R_RI and s < first:
            w = 0.7                                                         # the roof's back edge
        return w

    ob = _loft(NAME + '_body', rings, ROWS, crease)
    # the end rings' tops meet the centre row on the mirror plane: merge those valence-2 corners (they dimple)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.verts.ensure_lookup_table()
    n = len(rings) - 1
    pairs = [(bm.verts[a], bm.verts[b]) for a, b in ((n * ROWS + R_TOP, (n - 1) * ROWS + R_TOP),
                                                     (R_TOP, ROWS + R_TOP))]
    for va, vb in pairs:
        bmesh.ops.pointmerge(bm, verts=[va, vb], merge_co=vb.co.copy())
    bm.to_mesh(ob.data)
    bm.free()
    return ob


BED_ENDS = 0.03                       # a station this far from each end of the bed: the radius of its corners


def build_bed_shell():
    """The bed's skin: the body side, the black rail cap and the liner's wall; each end closed by a strip of quads
    from the side's last ring in to the inner wall (the pillar the tail lamp is cut into, and its twin behind
    the cab)."""
    ys = stations(BED_R, BED_F, extra=[BED_R + BED_ENDS, BED_F - BED_ENDS])
    rings = [[(x, y, z) for x, z in bed_section(y)] for y in ys]

    def pillars(bm, grid):
        for ring in (0, len(ys) - 1):
            col = grid[ring * BED_ROWS:ring * BED_ROWS + R_INNER + 1]
            top = col[R_BELT:]                                   # the rail cap's ring: the strip's top edge
            x0, xi, y = top[0].co.x, top[-1].co.x, top[0].co.y
            prev = col[:R_BELT + 1]
            for v in top[1:]:
                t = (x0 - v.co.x) / (x0 - xi)
                cur = [bm.verts.new((lerp(p.co.x, xi, t), y, p.co.z)) for p in col[:R_BELT]] + [v]
                for r in range(R_BELT):
                    bm.faces.new((prev[r], cur[r], cur[r + 1], prev[r + 1]))
                prev = cur

    def crease(r, s, y):
        return _side_crease(r) or {R_BELT: 0.5, R_INNER: 0.5, R_FLOOR: 0.6}.get(r, 0.0)

    def mats(r):
        return SLOT['Bedliner'] if r >= R_INNER else SLOT['Trim Black'] if r > R_BELT else 0

    return _loft(NAME + '_bed', rings, BED_ROWS, crease, mats=mats, extra=pillars)


# ---------------------------------------------------------------- outlines
SIDE, TOP, FRONT, BACK = detail.SIDE, detail.TOP, detail.FRONT, detail.BACK
Y_DOOR_F, Y_B, Y_C = 1.20, 0.07, -1.03     # door cuts: the front door's leading edge, between the doors, the rear
B_HALF = 0.05                               # half width of the black band between the door glass
Y_DLO_R = -0.955                           # the rear door glass's back edge
Z_DOOR = 0.105                              # the doors' bottom edge above the sill's
DOOR_TOP = 0.030                            # the door frames' top edge above the glass
SAIL = 0.13                                 # the mirror patch: this much of the side glass's front tip is black
HANDLES = (Y_B + 0.20, Y_C + 0.20)          # handle centres (y), front and rear door
HANDLE_DROP = 0.078                         # ... below the shoulder crease
REAR_WINDOW = (-0.02, 1.435, 0.675, 1.815)
SLIDER = (0.215, 0.245)                     # the sliding rear window's dividers (x, both sides)
FUEL_FLAP = (-1.425, 1.155, 0.075)          # centre (y, z) and half size, left side only


def _scan(ok, y, step):
    while not ok(y):
        y += step
    return y


def belt_z(y):
    return DECK_E(y) + 0.008


def rail_z(y):
    return TENT_RO(y) - 0.010


def dlo_front():
    """The front tip of the side glass (the pillar's foot)."""
    return _scan(lambda y: rail_z(y) - belt_z(y) >= 0.075, 1.15, -0.005)


def dlo_outline():
    """The side glass opening in the side view: belt line, an upright back edge, the roof rail, the pillar's tip."""
    yf, yr = dlo_front(), Y_DLO_R
    pts, rad = [], []
    n = 16
    for k in range(n + 1):
        y = lerp(yf, yr, k / n)
        pts.append((y, belt_z(y)))
        rad.append(0.020 if k == 0 else 0.040 if k == n else 0)
    n = 22
    for k in range(n + 1):
        y = lerp(yr, yf, k / n)
        pts.append((y, rail_z(y)))
        rad.append(0.055 if k == 0 else 0.020 if k == n else 0)
    return cut.fillet(pts, rad, 3)


def _screen_corner(side, base):
    """The windscreen's base corner in plan: where its side line meets its base line."""
    y = 1.0
    for _ in range(30):
        x = roof_edge_x(y) - side
        y = valley_y(x) + base
    return x, y


def windscreen_outline(edge=0.0):
    """Half outline (top view, x >= 0, closed across the centre) of the windscreen, `edge` inside the glass edge."""
    side = 0.014 + edge
    yc, sweep, base = 0.690 - edge, 0.175, -(0.030 + 2.0 * edge)
    y_tc = yc - sweep
    x_tc = roof_edge_x(y_tc) - side
    x_bc, y_bc = _screen_corner(side, base)
    pts, rad = [(-0.02, yc)], [0]
    for k in range(9):
        x = x_tc * k / 8
        pts.append((x, yc - sweep * (x / x_tc) ** 2))
        rad.append(0.045 if k == 8 else 0)
    for k in range(1, 7):
        y = lerp(y_tc, y_bc, k / 6)
        pts.append((roof_edge_x(y) - side, y))
        rad.append(0.045 if k == 6 else 0)
    for k in range(1, 9):
        x = x_bc * (1 - k / 8)
        pts.append((x, valley_y(x) + base))
        rad.append(0)
    pts.append((-0.02, pts[-1][1]))
    rad.append(0)
    return cut.fillet(pts, rad, 3)


BONNET_REAR, BONNET_X = 0.050, 0.70     # the bonnet's rear edge ahead of the cowl valley, as far out as this x
BONNET_CORNER = 1.165                   # its rear corners (y)
BONNET_TIP = 2.50                       # its side line runs forward to here, then down over the nose's edge
Z_BONNET = 1.322                        # its leading edge on the nose's face


def bonnet_side_x(y):
    return W_HALF(y) - BELT_IN - 0.030


def bonnet_outline():
    """The bonnet's shut line in the top view (half, open): rear edge along the cowl, the rear corner, the side
    along the wing top."""
    pts = [(-0.02, valley_y(0.0) + BONNET_REAR)]
    pts += [(x, valley_y(x) + BONNET_REAR) for x in (BONNET_X * k / 7 for k in range(8))]
    pts += [(bonnet_side_x(BONNET_CORNER) - 0.045, BONNET_CORNER + 0.012), (bonnet_side_x(BONNET_CORNER), BONNET_CORNER + 0.06)]
    pts += [(bonnet_side_x(y), y) for y in (1.5, 1.8, 2.1, 2.3, BONNET_TIP)]
    return pts


def scuttle_outline():
    """The black panel between the bonnet's rear edge and the windscreen (top view, closed across the centre), and
    the cut that ends it: from the glass's base corner to the bonnet's rear edge."""
    x_bc, y_bc = _screen_corner(0.014, -0.030)
    base = [(x, valley_y(x) - 0.030) for x in (x_bc * k / 8 for k in range(9))]
    rear = [(x, valley_y(x) + BONNET_REAR) for x in (BONNET_X * k / 7 for k in range(7, -1, -1))]
    return [(-0.02, base[0][1])] + base + rear + [(-0.02, rear[-1][1])], [base[-1], rear[0]]


def door_outlines():
    """Shut lines in the side view: the two doors' aperture as one closed outline (leading edge with its kink at
    the belt, up the pillar, along the roof rail, down behind the rear door, the bottom edge above the sill) and
    the cut between the doors."""
    zb = Z_SILL(0.0) + Z_DOOR
    top = lambda y: rail_z(y) + DOOR_TOP  # noqa: E731
    ys = [1.16, 1.09, 1.0, 0.9, 0.8, 0.7, 0.62, 0.55, 0.48, 0.40, 0.30, 0.15, 0.0, -0.3, -0.6, Y_C]
    pts = [(Y_DOOR_F, zb), (Y_DOOR_F, top(Y_DOOR_F) - 0.030)] + [(y, top(y)) for y in ys] + [(Y_C, zb)]
    rad = [0.03, 0.04] + [0.0] * (len(ys) - 1) + [0.05, 0.03]
    return cut.fillet(pts, rad, 3), [(Y_B, zb), (Y_B, top(Y_B))]


def handle_scoops():
    """The recess behind each door handle, side view: rounded slots under the shoulder crease."""
    out = []
    for yc in HANDLES:
        z = Z_CREASE(yc) - HANDLE_DROP
        out.append(cut.fillet([(yc - 0.125, z - 0.030), (yc + 0.125, z - 0.030), (yc + 0.125, z + 0.030),
                               (yc - 0.125, z + 0.030)], 0.022, 2))
    return out


def _inset(r, d):
    """A (x0, z0, x1, z1) rectangle closed across the centre, moved in by d (its centre edge stays)."""
    return r[0], r[1] + d, r[2] - d, r[3] - d


def _rect(x0, z0, x1, z1, r):
    """A rectangle with rounded corners on the right; x0 < 0 closes it across the centre."""
    rr = [0 if x0 < 0 else r, r, r, 0 if x0 < 0 else r]
    return cut.fillet([(x0, z0), (x1, z0), (x1, z1), (x0, z1)], rr, 3)


def view_towards(w, depth=1.0):
    """A view looking along -w (w need not be level): for a cut that runs over an edge of the body."""
    w = Vector(w).normalized()
    u = Vector((0, 0, 1)).cross(w).normalized()
    return View(u, w.cross(u), w, depth=depth)


# ---------------------------------------------------------------- cutting
def cut_skin(shell, steps, after=None):
    """Cut outlines into the right half of a skin (steps(c, fill) does the cuts and returns the faces to delete),
    mirror it, run after(c) on the whole skin, groove the shut lines, split glass and lamp covers off and give
    every corner the uncut skin's smooth normal. Returns the split objects."""
    me = shell.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.normal_update()
    c = cut.Cutter(bm)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().x < 0], context='FACES')

    def fill(view, outline, slot, only=None):
        faces = c.inside(view, outline)
        for f in faces:
            if only is None or f.material_index == SLOT[only]:
                f.material_index = SLOT[slot]
        return faces

    kill = steps(c, fill) or []
    bmesh.ops.delete(bm, geom=list({f for f in kill if f.is_valid}), context='FACES')
    c.mirror()
    if after:
        after(c)
    c.groove(0.0028, 0.005, SLOT['Trim Black'])
    split = []
    for slot, name in SPLIT:
        faces = [f for f in bm.faces if f.material_index == SLOT[slot]]
        if not faces:
            continue
        ob = cut.split_off(bm, faces, f'{NAME}_{name}', M[slot])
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


def _openings(c, fill, openings):
    """Lamp covers, grille and vents from pickup_detail: (view, closed outline, frame width or 0, what the inside
    becomes: a body slot or 'hole'). Returns the faces of the holes."""
    kill = []
    for view, outline, frame, becomes in openings:
        inner = outline
        if frame:
            c.cut(view, outline, closed=True, gap=True)
            inner = cut.offset(outline, frame)
            fill(view, outline, 'Chrome')
        c.cut(view, inner, closed=True, gap=becomes != 'hole')
        if becomes == 'hole':
            kill += c.inside(view, inner)
        else:
            fill(view, inner, becomes)
    return kill


def cut_cab(skin):
    def steps(c, fill):
        # ---- windscreen: frit border, glass
        outer, inner = windscreen_outline(), windscreen_outline(0.03)
        c.cut(TOP, outer, closed=True, gap=True)
        c.cut(TOP, inner, closed=True)
        fill(TOP, outer, 'Gloss Black')
        fill(TOP, inner, 'Glass')
        # ---- bonnet: rear edge and sides from above, over the nose's edge at the corner, across the face;
        # the scuttle panel between it and the glass
        bonnet = bonnet_outline()
        c.cut(TOP, bonnet, gap=True)
        tip = skin.drop(TOP, *bonnet[-1])[0]
        face = skin.drop(FRONT, bonnet[-1][0] + 0.012, Z_BONNET)[0]
        over = view_towards((0.45, 0.55, 0.70))
        c.cut(over, [over.uv(tip), over.uv(face)], gap=True)
        c.cut(FRONT, [FRONT.uv(face), (-0.02, Z_BONNET)], gap=True)
        scuttle, end = scuttle_outline()
        c.cut(TOP, end)
        fill(TOP, scuttle, 'Trim Black', only='Paint 1')
        # ---- side glass: black surround, glass, the band between the doors, the mirror patch at the tip
        dlo = dlo_outline()
        glass = cut.offset(dlo, 0.012)
        c.cut(SIDE, dlo, closed=True, gap=True)
        c.cut(SIDE, glass, closed=True)
        ys = (Y_B - B_HALF, Y_B + B_HALF, dlo_front() - SAIL)
        for y in ys:
            c.cut(SIDE, [(y, belt_z(y) + 0.006), (y, rail_z(y) - 0.006)])       # ends inside the surround
        fill(SIDE, dlo, 'Trim Black')
        inner = set(fill(SIDE, glass, 'Glass'))
        for y0, y1 in ((ys[0], ys[1]), (ys[2], 1.3)):
            band = [(y0, 1.2), (y1, 1.2), (y1, 2.1), (y0, 2.1)]
            for f in c.inside(SIDE, band):
                if f in inner:
                    f.material_index = SLOT['Gloss Black']
        # ---- doors, handle recesses
        frame, mid = door_outlines()
        c.cut(SIDE, frame, closed=True, gap=True)
        c.cut(SIDE, mid, gap=True)
        for scoop in handle_scoops():
            c.cut(SIDE, scoop, closed=True)
            fill(SIDE, scoop, 'Trim Black')
        # ---- rear window: frit, glass, the slider's dividers
        c.cut(BACK, _rect(*REAR_WINDOW, 0.06), closed=True, gap=True)
        pane = _rect(*_inset(REAR_WINDOW, 0.025), 0.04)
        c.cut(BACK, pane, closed=True)
        for x in SLIDER:
            c.cut(BACK, [(x, REAR_WINDOW[1] + 0.02), (x, REAR_WINDOW[3] - 0.02)])
        fill(BACK, _rect(*REAR_WINDOW, 0.06), 'Gloss Black')
        fill(BACK, pane, 'Glass')
        fill(BACK, [(SLIDER[0], 1.0), (SLIDER[1], 1.0), (SLIDER[1], 2.2), (SLIDER[0], 2.2)], 'Gloss Black', only='Glass')
        # ---- lamp covers, grille, vents; the seam between the wing and the nose panel under the lamp
        kill = _openings(c, fill, detail.openings(skin))
        c.cut(SIDE, detail.wing_seam(), gap=True)
        # ---- black behind the bumper
        zb = detail.Z_BUMPER
        c.cut(FRONT, [(-0.02, zb), (0.99, zb)])
        c.cut(SIDE, [(2.33, zb), (2.80, zb)])
        for f in c.bm.faces:
            ctr = f.calc_center_median()
            if ctr.y > 2.33 and ctr.z < zb:
                f.material_index = SLOT['Trim Black']
        return kill
    return steps


def cut_bed(skin):
    def steps(c, fill):
        return _openings(c, fill, detail.bed_openings(skin))

    def after(c):
        y, z, h = FUEL_FLAP                                     # the filler is on the driver's side
        c.cut(View.side(-1), cut.fillet([(y - h, z - h), (y + h, z - h), (y + h, z + h), (y - h, z + h)], 0.022, 3),
              closed=True, gap=True)
    return steps, after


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


def build(keep_going=False):
    """keep_going: a part that fails to build is reported and left out (for work in progress) instead of raising."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    kit.materials(MAT_SPEC)
    root = bpy.data.objects.new(NAME, None)
    bpy.context.scene.collection.objects.link(root)
    cab = apply_modifiers(build_cab_shell())
    skin = kit.Skin(cab)
    bed = apply_modifiers(build_bed_shell())
    bed_skin = kit.Skin(bed)
    parts, failed = [cab, bed], []

    def add(fn, *args, **kw):
        try:
            parts.extend(fn(*args, **kw))
        except Exception:
            if not keep_going:
                raise
            traceback.print_exc()
            failed.append(fn.__name__)

    glass = cut.offset(dlo_outline(), 0.012)
    bands = [[(y0, 1.2), (y1, 1.2), (y1, 2.1), (y0, 2.1)]
             for y0, y1 in ((Y_B - B_HALF, Y_B + B_HALF), (dlo_front() - SAIL, 1.3))]
    add(cut_skin, cab, cut_cab(skin))
    add(cut_skin, bed, *cut_bed(bed_skin))
    add(detail.build_front, skin)
    add(detail.build_rear, bed_skin)
    add(detail.build_bed)
    add(detail.build_exterior, skin, bed_skin, dlo_front(), [(y, Z_CREASE(y) - HANDLE_DROP) for y in HANDLES], belt_z)
    add(detail.build_underside)
    add(detail.build_cabin, [(TOP, windscreen_outline(0.03), ()), (SIDE, glass, bands)],
        _rect(*_inset(REAR_WINDOW, 0.025), 0.04))
    parts.append(kit.join(detail.WORDS, NAME + '_word'))
    truck_wheel = _truck_wheel(TYRE_R, TYRE_W)
    wheels = [wheel.build_wheel(k, c, spec=truck_wheel, caliper_at=a) for k, c, a in (
        ('WheelFrontL', (-TRACK / 2, Y_FA, TYRE_R), 165), ('WheelFrontR', (TRACK / 2, Y_FA, TYRE_R), 165),
        ('WheelRearL', (-TRACK / 2, Y_RA, TYRE_R), 15), ('WheelRearR', (TRACK / 2, Y_RA, TYRE_R), 15))]
    if detail.FINE:
        for w in wheels:
            shoulder_blocks(w)
    for p in parts + wheels:
        p.parent = root
    bpy.context.view_layer.update()
    if failed:
        print('FAILED PARTS', failed)
    return root, measure(root, wheels)


def close_views():
    """Close-ups for this truck (camera, target, lens), merged into studio.CLOSE: name them in --views."""
    return {
        'nose': ((-2.1, 5.1, 1.50), (0.15, 2.6, 0.95), 50),
        'nose_low': ((-1.2, 5.3, 0.55), (0.1, 2.6, 0.80), 45),
        'tail': ((-2.1, -5.5, 1.55), (0.15, -2.9, 0.95), 50),
        'wheel': ((-3.1, 3.2, 0.80), (-0.9, 1.75, 0.62), 55),
        'cabin': ((-2.7, 1.5, 2.05), (0.0, 0.0, 1.38), 50),
        'lamp': ((-1.9, 4.0, 1.50), (-0.70, 2.62, 1.12), 70),
        'taillamp': ((-2.0, -4.3, 1.55), (-0.72, -2.93, 1.05), 70),
        'door': ((-4.4, 0.15, 1.35), (-0.95, 0.15, 1.02), 45),
        'mirror': ((-2.7, 2.4, 1.80), (-1.05, 0.95, 1.45), 80),
        'high34': ((-4.6, 6.0, 3.8), (0.0, 0.1, 0.8), 45),
        'rear_high': ((3.8, -6.2, 3.5), (0.0, -0.8, 0.9), 45),
        'bed': ((1.0, -5.2, 3.3), (0.0, -1.9, 0.95), 50),
        'under': ((-1.4, -6.2, 0.50), (0.0, -2.6, 0.55), 50),
        'gap': ((-3.2, -0.2, 1.7), (-0.9, -1.2, 1.0), 70),
        'screen': ((-1.7, 2.7, 2.35), (-0.35, 0.75, 1.72), 70),
    }


# the showroom picture: the studio's camera and softboxes moved out and up for a body this long and tall
BEAUTY_CAMERA = ((-5.2, 7.9, 1.35), (0.0, 0.1, 0.90), 50)
BEAUTY_LIGHTS = (
    ('top', (0.4, 0.0, 6.0), (0.0, 0.0, 0.0), 750, (5.0, 9.0), (1.0, 1.0, 1.0)),
    ('key', (-5.5, 6.2, 4.2), (0.0, 1.2, 0.9), 1200, (3.5, 3.5), (1.0, 0.98, 0.95)),
    ('rim', (5.0, -6.5, 3.8), (0.0, -0.8, 1.2), 1000, (6.0, 1.4), (0.9, 0.95, 1.0)),
)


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
    detail.FINE = '--player' in argv
    root, dims = build(keep_going='--keep-going' in argv)
    print('dims', {k: round(v, 3) for k, v in dims.items()})
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, NAME + '.blend'))
    studio.CLOSE.update(close_views())
    if render:
        studio.render_previews(out, NAME, views=views)
    if do_export:
        glb = export.export_glb(os.path.join(out, NAME + '.glb'))
        st = export.stats(glb, os.path.join(out, 'stats.json'))
        print('triangles', st['triangles']['total'], 'glb bytes', st['glb_bytes'])
        export.check_contract(glb, tri_max=200000 if detail.FINE else export.TRI_MAX)
        print('contract OK')
    if beauty:
        studio.BEAUTY_CAMERA, studio.BEAUTY_LIGHTS = BEAUTY_CAMERA, BEAUTY_LIGHTS
        studio.render_beauty(out, NAME, draft=beauty == '--beauty-draft')


if __name__ == '__main__':
    main()
