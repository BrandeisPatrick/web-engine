"""van: a family of high-roof / low-roof panel vans and a shuttle, built from code.

  blender -b --factory-startup -P tools/blender/cars/van.py -- [--variant cargo-high|cargo-low|shuttle]
      [--out dir] [--no-render] [--views front34,side,van_cab] [--no-export] [--beauty | --beauty-draft]

Writes van-<variant>.blend, van-<variant>_<view>.png previews (EEVEE), van-<variant>.glb and stats.json into
tools/blender/out/van-<variant>/ (or --out), then checks the glb against the car contract (tools/blender/README.md).
--beauty adds van-<variant>_beauty.png, the one Cycles render; --beauty-draft the same set-up with EEVEE.

Built like the saloon (cars/saloon.py): one half shell lofted from the cross-sections of van_shape.py, closed at
the nose and tail by end rings, mirrored and subdivided once. Glass, lamp covers, bumpers and the Livery zone are
outlines cut into that closed skin (lib/cut.py); the shut lines (bonnet, cab doors, the sliding door on the kerb
side, the twin rear doors, bumpers, fuel flap) are grooved; the bays of the cargo vans, the roof ribs, the door
track and the handle recesses are pressings (press()). Lamp units, grille, mirrors, cab and the rest are in
van_detail.py.

Livery: the faces of material `Livery` (painted like `Paint 1` for now) carry the first UV set in three bands
(LIVERY_UV): left side v 2/3..1, right side v 1/3..2/3, rear doors v 0..1/3, each filled edge to edge, u left to
right and v upward as seen from outside facing the panel. The root's extras give each panel's real size
(`livery: {left: [w, h], right: [w, h], rear: [w, h]}`); check_livery() checks all of it after the export.
Shut lines and pressings inside the zone stay `Livery` with the same planar UVs: a groove there cannot be black,
so its normals are turned towards the ground instead (shade_grooves): it reads as a darker line, not a black one.
"""
import math
import os
import sys

import bpy
import bmesh
from mathutils import Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib.loft import grid_mesh, lerp  # noqa: E402
from lib import studio, export, cut, kit  # noqa: E402
from lib.cut import View  # noqa: E402
from lib.kit import M  # noqa: E402
import van_shape as S  # noqa: E402

# ---------------------------------------------------------------- materials (glTF-exportable Principled only)
WHITE = (0.80, 0.81, 0.82)
MAT_SPEC = {
    'Paint 1': dict(color=WHITE, rough=0.30, coat=0.6),
    'Livery': dict(color=WHITE, rough=0.30, coat=0.6),
    'Glass': dict(color=(0.02, 0.025, 0.03), rough=0.03, alpha=0.55),
    'Headlight': dict(color=(0.80, 0.83, 0.87), rough=0.08, emit=0.6),
    'Brakelight': dict(color=(0.60, 0.02, 0.02), rough=0.15, emit=0.5, emit_color=(1.0, 0.04, 0.02)),
    'Brakelight High': dict(color=(0.60, 0.02, 0.02), rough=0.15, emit=0.5, emit_color=(1.0, 0.04, 0.02)),   # the high stop lamp
    'Reverselight': dict(color=(0.86, 0.87, 0.88), rough=0.10, metal=0.6),     # the reverse lamp's reflector
    'Signallight': dict(color=(0.90, 0.45, 0.05), rough=0.15),
    'License': dict(color=(0.85, 0.85, 0.82), rough=0.4),
    'Trim Black': dict(color=(0.025, 0.025, 0.027), rough=0.65),        # the unpainted bumpers, strips, mirrors
    'Gloss Black': dict(color=(0.008, 0.008, 0.010), rough=0.06, coat=1.0),
    'Chrome': dict(color=(0.82, 0.83, 0.85), metal=1.0, rough=0.12),
    'Lens': dict(color=(0.03, 0.035, 0.04), rough=0.02, alpha=0.12),          # clear lamp cover
    'Lens Red': dict(color=(0.38, 0.006, 0.006), rough=0.03, alpha=0.62),
    'Reflector': dict(color=(0.42, 0.02, 0.02), rough=0.10),                  # red, never lit
    'Tyre': dict(color=(0.025, 0.025, 0.025), rough=0.85),
    'Tyre Tread': dict(color=(0.025, 0.025, 0.025), rough=0.85),          # the tread (the engine sipes it)
    'Tyre Wall': dict(color=(0.03, 0.03, 0.03), rough=0.8),               # sidewalls (the engine letters them)
    'Rim': dict(color=(0.60, 0.61, 0.63), metal=0.7, rough=0.42),             # painted steel
    'Rim Dark': dict(color=(0.07, 0.07, 0.08), metal=0.8, rough=0.4),
    'Brake Disc': dict(color=(0.28, 0.28, 0.29), metal=1.0, rough=0.45),
    'Caliper': dict(color=(0.10, 0.10, 0.11), rough=0.5),
    'Interior': dict(color=(0.035, 0.035, 0.04), rough=0.8),
    'Seat': dict(color=(0.10, 0.105, 0.115), rough=0.9),
    'Underbody': dict(color=(0.03, 0.03, 0.03), rough=0.9),
}
BODY_SLOTS = ('Paint 1', 'Livery', 'Trim Black', 'Gloss Black', 'Glass', 'Lens', 'Lens Red')
SLOT = {n: i for i, n in enumerate(BODY_SLOTS)}
LIVERY_UV = {'left': (0.0, 2 / 3, 1.0, 1.0), 'right': (0.0, 1 / 3, 1.0, 2 / 3), 'rear': (0.0, 0.0, 1.0, 1 / 3)}   # u0 v0 u1 v1
RELIEF = 2                         # cut.GROOVE value of a pressing's sloped edge (1 is a shut line's groove)


# ---------------------------------------------------------------- the body shell
def build_body_shell():
    ys = S.stations()
    ease = [1 - (1 - k / S.END_STEPS) ** S.END_EASE for k in range(1, S.END_STEPS + 1)]
    rings = [S.end_ring(False, a) for a in reversed(ease)]
    rings += [[(x, y, z) for x, z in S.section(y)] for y in ys]
    rings += [S.end_ring(True, a) for a in ease]
    ob = grid_mesh(S.NAME + '_body', rings)
    me = ob.data
    for n in BODY_SLOTS:
        me.materials.append(M[n])
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.verts.ensure_lookup_table()
    nc = S.ROWS
    row_of = {v: v.index % nc for v in bm.verts}
    st_of = {v: v.index // nc for v in bm.verts}
    first_main, last_main = S.END_STEPS, S.END_STEPS + len(ys) - 1
    cl = bm.edges.layers.float.new('crease_edge')
    for e in bm.edges:
        a, b = e.verts
        if row_of[a] != row_of[b]:
            continue
        r, s = row_of[a], (st_of[a] + st_of[b]) / 2
        nose_k = max(0.0, 1 - (s - last_main) / S.END_STEPS) if s > last_main else 1.0
        tail = s < first_main
        w = 0.0
        if r == S.R_CREASE:
            w = min(1.0, nose_k * 1.5)
        elif r == S.R_STEP and not tail:
            w = 0.9 * nose_k                                           # the shoulder above the waist crease
        elif r == S.R_RAIL and not tail:
            w = 0.4 * nose_k
        elif r == S.R_BUMPER and tail:
            w = 0.7                                                    # the step bumper's edge
        elif r == S.R_BUMPER + 1 and tail:
            w = 0.5                                                    # and where its tread meets the doors
        if w:
            e[cl] = w
    last = len(rings) - 1
    pairs = [(bm.verts[a], bm.verts[b]) for a, b in ((last * nc + S.R_TOP, (last - 1) * nc + S.R_TOP),
                                                     (S.R_TOP, nc + S.R_TOP))]
    for va, vb in pairs:
        bmesh.ops.pointmerge(bm, verts=[va, vb], merge_co=vb.co.copy())
    bm.normal_update()
    top = max(bm.faces, key=lambda f: f.calc_center_median().z)
    if top.normal.z < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
        bm.normal_update()
    # the open bottom edge turns inward: a lip with some thickness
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
SIDE, REAR, TOP = View.side(), View.rear(), View.top()
WS_VIEW = View.front(depth=1.0)
FRAME = 0.018                      # the black seal round the door glass: its outer edge is the cab door's shut line


def _solve(f, target, lo, hi):
    """y in [lo, hi] where the monotone f(y) meets target."""
    for _ in range(40):
        mid = (lo + hi) / 2
        if (f(mid) - target) * (f(lo) - target) > 0:
            lo = mid
        else:
            hi = mid
    return (lo + hi) / 2


def _slot(a0, a1, b0, b1, r):
    return cut.fillet([(a0, b0), (a1, b0), (a1, b1), (a0, b1)], r, 3)


def windscreen_outline():
    """Half outline (front view, closed across the centre) of the windscreen, frit included."""
    xc = 0.79
    base = [(x, S.deck_z(x, S.valley_y(x)) + 0.045) for x in (xc * k / 6 for k in range(7))]
    zt = S.z_header()
    pts = [(-0.02, base[0][1])] + base + [(xc - 0.01, zt), (-0.02, zt)]
    return cut.fillet(pts, [0] * 7 + [0.06, 0.06, 0], 3)


def cab_glass():
    """The door glass in the side view (front edge along the A-pillar) and the bar that sets off the quarter light."""
    rail = lambda y: S.TENT_RO(y) - 0.075    # noqa: E731
    zb, zt = S.DECK_E(S.Y_FA) + 0.03, S.z_header() - 0.03
    y_lo, y_hi = _solve(rail, zt, S.Y_B, S.Y_F_END), _solve(rail, zb, S.Y_B, S.Y_F_END)
    front = [(lerp(y_hi, y_lo, k / 5), rail(lerp(y_hi, y_lo, k / 5))) for k in range(6)]
    yr = S.door_y() + FRAME
    glass = cut.fillet([(yr, zb)] + front + [(yr, zt)], [0.03] + [0] * 6 + [0.03], 3)
    yq = y_hi - 0.38
    bar = [(yq - 0.018, zb - 0.012), (yq + 0.018, zb - 0.012), (yq + 0.018, zt + 0.012), (yq - 0.018, zt + 0.012)]
    return glass, bar, y_hi


def bay_outlines():
    zb, zt = S.bay_z()
    return [_slot(a, b, zb, zt, 0.05) for a, b in S.bays()]


def shuttle_windows():
    """Side windows, one to a bay, and the rear-door windows (shuttle only): side outlines, rear half outlines."""
    zb, zt = S.bay_z()
    return bay_outlines(), [cut.fillet([(0.07, zb + 0.05), (0.76, zb + 0.05), (0.76, zt), (0.07, zt)], 0.05, 2)]


def livery_outlines():
    """The Livery zone: side outlines (wrapping the rear corner) and rear outlines (closed across the centre)."""
    y0, y1 = S.door_y(), S.Y_TAIL - 0.3
    rail, top_r = S.Z_RAIL - 0.01, S.door_z()[2]
    if not S.WINDOWS:
        crease = [(lerp(y0, y1, k / 12), S.Z_CREASE(lerp(y0, y1, k / 12)) + 0.004) for k in range(13)]
        return [crease + [(y1, rail), (y0, rail)]], [[(-0.02, 1.175), (1.10, 1.175), (1.10, top_r), (-0.02, top_r)]]
    zb, zt = S.bay_z()
    lo, hi = (0.80, zb - 0.035), (zt + 0.035, rail)
    side = [[(y0, a), (y1, a), (y1, b), (y0, b)] for a, b in (lo, hi)]
    rear = [[(-0.02, a), (1.10, a), (1.10, b), (-0.02, b)] for a, b in ((0.80, zb + 0.015), (zt + 0.035, top_r))]
    return side, rear


def roof_ribs():
    """Pressed ribs across the roof behind the cab (top view, right half closed across the centre)."""
    y0, y1 = S.Y_B - 0.32, S.Y_R_END + 0.20
    n = round((y0 - y1) / 0.44)
    xr = S.roof_edge_x(0.0) - 0.11
    return [cut.fillet([(-0.02, y - 0.045), (xr, y - 0.045), (xr, y + 0.045), (-0.02, y + 0.045)], [0, 0.04, 0.04, 0], 3)
            for y in (lerp(y0, y1, k / n) for k in range(n + 1))]


def cowl_outline():
    """The scuttle panel between the bonnet and the windscreen (top view, closed across the centre); also the y of
    its outer front corner, where the bonnet's side, the wing and the cab door meet."""
    xs = [0.80 * k / 8 for k in range(9)]
    back = [(x, S.valley_y(x) - 0.012) for x in xs]
    front = [(x, S.valley_y(x) + 0.072) for x in xs]
    return [(-0.02, back[0][1])] + back + front[::-1] + [(-0.02, front[0][1])], front[-1][1]


def bonnet_side(y_c):
    """The bonnet's shut line along the wing (side view): above the waist crease from the scuttle forward, then
    level round the nose (from just behind the ring of the mesh where the nose starts, not on it)."""
    y_k = S.Y_F_END - 0.03
    line = [(y, S.Z_CREASE(y) + 0.035) for y in (lerp(y_c, y_k, k / 7) for k in range(8))]
    return line + [(S.Y_NOSE + 0.1, line[-1][1])]


def cab_door_line(glass, y_c):
    """The cab door below the belt (side view): from the front tip of the glass seal down the wing, round the
    arch, along the sill and up the B-pillar to the seal again."""
    ty, tz = max(cut.offset(glass, -FRAME))
    fa, r, zd, yd = S.Y_FA, S.ARCH_R + 0.075, S.door_z()[0], S.door_y()
    a0 = math.degrees(math.acos((y_c - fa) / r))
    a1 = 180 - math.degrees(math.asin((zd - S.TYRE_R) / r))
    arch = [(fa + r * math.cos(math.radians(a)), S.TYRE_R + r * math.sin(math.radians(a)))
            for a in (lerp(a0, a1, k / 7) for k in range(8))]
    zb = min(z for _, z in glass)
    return ([(ty - 0.005, tz), (y_c, tz - 0.010)] + arch
            + [(yd + 0.035, zd), (yd + 0.010, zd + 0.010), (yd, zd + 0.035), (yd, zb + 0.03)])


def rear_door_lines():
    """The twin rear doors (rear view, right half): the centre line; the bottom, outer and top edges."""
    x, zt, zb = S.X_REAR_DOOR, S.door_z()[2], S.Z_BUMPER_R + 0.022
    return [[(0.0, zb), (0.0, zt)],
            [(-0.02, zb), (x, zb), (x, zt - 0.045), (x - 0.013, zt - 0.013), (x - 0.045, zt), (-0.02, zt)]]


def handle_recess(yc):
    z = S.handle_z(yc)
    return _slot(yc - 0.10, yc + 0.10, z - 0.036, z + 0.036, 0.03)


REAR_HANDLE = (0.045, 0.215, 1.03, 1.105)       # the rear doors' handle recess (right-hand door): x0 x1 z0 z1
FUEL_FLAP = (-0.26, 0.93, 0.075)                # centre (y behind the B-pillar, z) and half size; left side only


def press(c, view, outline, depth, slope=0.012, hard=False):
    """A pressing: the faces inside the outline moved `depth` into the body, its edge a slope `slope` wide (hard:
    with sharp edges). The faces keep their material and their planar UVs. Returns them."""
    inner = cut.offset(outline, slope)
    c.cut(view, outline, closed=True)
    c.cut(view, inner, closed=True)
    floor = set(c.inside(view, inner))
    faces = c.inside(view, outline)
    wall = [f for f in faces if f not in floor]
    for v in {v for f in floor for v in f.verts}:
        v.co -= view.w * depth
    for f in wall:
        f[c.layer] = RELIEF
    if hard:
        for e in {e for f in wall for e in f.edges}:
            if sum(g[c.layer] == RELIEF for g in e.link_faces) == 1:
                e.smooth = False
    return faces


def cut_panels(shell, skin):
    """Cut every outline into the right half of the skin, mirror it, cut what only one side has, groove the shut
    lines and split the glass and the lamp covers off. Returns the split-off objects."""
    import van_detail as detail
    me = shell.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.normal_update()
    c = cut.Cutter(bm)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().x < 0], context='FACES')
    front = detail.front()
    zd, z_slide, _ = S.door_z()

    def paint(faces, slot, only=None):
        for f in faces:
            if only is None or f.material_index == SLOT[only]:
                f.material_index = SLOT[slot]

    def area(view, outline, slot, frame=0.0, frame_slot='Trim Black', gap=False):
        if frame:
            outer = cut.offset(outline, -frame)
            c.cut(view, outer, closed=True, gap=gap)
            paint(c.inside(view, outer), frame_slot)
        c.cut(view, outline, closed=True)
        paint(c.inside(view, outline), slot)

    def recess(view, outline, depth):
        """A pressing with sharp edges (handle recesses, the door track): its slope wider than the cutter's snap."""
        return press(c, view, outline, depth, 0.010, hard=True)

    # ---- livery first: glass and lamps cut later take their faces
    side, rear = livery_outlines()
    for o in side:
        area(SIDE, o, 'Livery')
    for o in rear:
        area(REAR, o, 'Livery')
    # ---- bumpers: black below the line; the front one back to the arch, the rear one round the corner
    lead, trail = S.Y_FA + S.ARCH_R + S.ARCH_LEG, S.Y_TAIL + 0.34
    c.cut(front, [(-0.02, S.Z_BUMPER), (1.2, S.Z_BUMPER)], gap=True)
    c.cut(SIDE, [(lead, 0.2), (lead, S.Z_BUMPER), (S.Y_NOSE + 0.1, S.Z_BUMPER)], gap=True)
    c.cut(REAR, [(-0.02, S.Z_BUMPER_R), (1.2, S.Z_BUMPER_R)], gap=True)
    c.cut(SIDE, [(trail, 0.2), (trail, S.Z_BUMPER_R), (S.Y_TAIL - 0.1, S.Z_BUMPER_R)], gap=True)
    for f in bm.faces:
        ctr = f.calc_center_median()
        if (ctr.z < S.Z_BUMPER and ctr.y > lead) or (ctr.z < S.Z_BUMPER_R and ctr.y < trail):
            f.material_index = SLOT['Trim Black']
    # ---- pressings: the bays of the cargo vans, the roof ribs, the swage where a high roof's cap starts
    if not S.WINDOWS:
        for o in bay_outlines():
            press(c, SIDE, o, 0.006, 0.010)
    for o in roof_ribs():
        press(c, TOP, o, 0.012, 0.020)
    z_cap = z_slide + 0.06
    if z_cap < S.Z_RAIL - 0.15:
        press(c, SIDE, _slot(S.door_y() - 0.10, S.Y_R_END + 0.10, z_cap - 0.014, z_cap + 0.014, 0), 0.004, 0.008)
    # ---- glass: windscreen with its frit; door glass in its seal, whose outer edge is the door's shut line
    area(WS_VIEW, windscreen_outline(), 'Glass', frame=0.035, frame_slot='Gloss Black')
    glass, bar, _ = cab_glass()
    area(SIDE, glass, 'Glass', frame=FRAME, gap=True)
    c.cut(SIDE, bar, closed=True)
    paint(c.inside(SIDE, bar), 'Trim Black', only='Glass')
    if S.WINDOWS:
        side_w, rear_w = shuttle_windows()
        for o in side_w:
            area(SIDE, o, 'Glass', frame=0.02)
        for o in rear_w:
            area(REAR, o, 'Glass', frame=0.02)
    # ---- bonnet: the black scuttle under the windscreen, the sides along the wings, the leading edge
    cowl, y_c = cowl_outline()
    c.cut(TOP, cowl, closed=True, gap=True)
    paint(c.inside(TOP, cowl), 'Trim Black', only='Paint 1')
    c.cut(TOP, [(0.80, y_c), (1.03, y_c)], gap=True)
    line = bonnet_side(y_c)
    c.cut(SIDE, line, gap=True)
    c.cut(View.front(depth=S.Y_NOSE - 0.15), [(-0.02, line[-1][1]), (1.2, line[-1][1])], gap=True)   # the nose only
    # ---- cab doors and their handle recesses
    c.cut(SIDE, cab_door_line(glass, y_c), gap=True)
    recess(SIDE, handle_recess(S.door_y() + 0.16), 0.012)
    # ---- lamp covers, grille, intake and fog lamp openings (van_detail.py builds what is behind them)
    kill = []
    for view, outline, frame, becomes in detail.openings(skin):
        if frame:
            c.cut(view, frame, closed=True, gap=True)
            paint(c.inside(view, frame), 'Gloss Black')
        c.cut(view, outline, closed=True, gap=not frame and becomes != 'hole')
        if becomes == 'hole':
            kill += c.inside(view, outline)
        else:
            paint(c.inside(view, outline), becomes)
    bmesh.ops.delete(bm, geom=list(set(kill)), context='FACES')
    tl = detail.taillamp_outline(skin)                    # the tail lamp's lower part has a clear cover
    us = [p[0] for p in tl]
    c.cut(detail.LAMP_R, [(min(us) - 0.03, detail.TAIL_SPLIT), (max(us) + 0.03, detail.TAIL_SPLIT)])
    paint([f for f in c.inside(detail.LAMP_R, tl) if f.calc_center_median().z < detail.TAIL_SPLIT], 'Lens')
    # ---- rear doors
    for line in rear_door_lines():
        c.cut(REAR, line, gap=True)
    # ---- the other half; then what one side only has: the rear doors' handle recess, the sliding door, its
    # track and handle on the kerb side, the fuel flap on the driver's
    c.mirror()
    x0, x1, z0, z1 = REAR_HANDLE
    recess(REAR, _slot(x0, x1, z0, z1, 0.028), 0.014)
    yf, yr = S.slide_door()
    c.cut(SIDE, _slot(yf, yr, zd, z_slide, 0.035), closed=True, gap=True)
    zt = S.Z_CREASE(yr) - 0.030
    track = _slot(yr - 0.03, max(yr - (yf - yr) + 0.05, S.Y_R_END + 0.15), zt - S.TRACK_H, zt, 0)
    paint(recess(SIDE, track, 0.008), 'Trim Black', only='Paint 1')      # black, where it is not in the Livery zone
    recess(SIDE, handle_recess(yf - 0.16), 0.012)
    y, z, h = S.Y_B + FUEL_FLAP[0], FUEL_FLAP[1], FUEL_FLAP[2]
    c.cut(View.side(-1), _slot(y - h, y + h, z - h, z + h, 0.025), closed=True, gap=True)
    # ---- grooves: black, but a groove inside the Livery zone stays Livery
    grooves = set(c.groove(0.0045, 0.007, -1))
    for f in grooves:
        beside = [g for e in f.edges for g in e.link_faces if g not in grooves]
        inside = beside and all(g.material_index == SLOT['Livery'] for g in beside)
        f.material_index = SLOT['Livery' if inside else 'Trim Black']
    clear = []
    for slot, name in (('Glass', 'glass'), ('Lens', 'lens'), ('Lens Red', 'lens_red')):
        ob = cut.split_off(bm, [f for f in bm.faces if f.material_index == SLOT[slot]], f'{S.NAME}_{name}', M[slot])
        ob.visible_shadow = False
        c.keep_normals(ob.data)
        clear.append(ob)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    c.keep_normals(me)
    shade_grooves(me, skin)
    return clear


def shade_grooves(me, skin):
    """The shut lines inside the Livery zone: their normals face the ground (55 degrees down from straight out:
    further down and a camera above the van sees them at a grazing angle, bright), so they take the ground's light
    and reflection and read as darker lines whatever the game paints on the zone."""
    flags = [d.value for d in me.attributes[cut.GROOVE].data]
    normals = [Vector(n.vector) for n in me.corner_normals]
    for p in me.polygons:
        if flags[p.index] == 1 and p.material_index == SLOT['Livery']:
            out = skin.bvh.find_nearest(p.center)[1]
            n = Vector((out.x, out.y, 0.0)).normalized() * 0.57 + Vector((0.0, 0.0, -0.82))
            for li in p.loop_indices:
                normals[li] = n
    me.normals_split_custom_set([n[:] for n in normals])


def _islands(me, skin):
    """The Livery faces by panel: rear doors (the skin faces back there), right side (x > 0), left side."""
    out = {}
    for p in me.polygons:
        if p.material_index == SLOT['Livery']:
            n = skin.bvh.find_nearest(p.center)[1]          # (a groove's own normal says nothing about its panel)
            key = 'rear' if n.y < -0.5 else 'right' if p.center.x > 0 else 'left'
            out.setdefault(key, []).append(p)
    return out


def _across(key):
    """The body axis that runs left to right for a person outside the van facing that panel."""
    return (lambda v: v.y) if key == 'right' else (lambda v: -v.y) if key == 'left' else (lambda v: v.x)


def map_livery(me, skin):
    """UVs for the Livery faces (first UV set): each panel fills its LIVERY_UV band edge to edge, u left to right
    and v bottom to top as seen from outside facing it. Pieces of one panel (the shuttle's bands above and below
    the windows) share the band by their place on the body. Other faces get (0, 0). Returns each panel's real
    size [width, height] in metres, for the root's extras."""
    uv = me.uv_layers.new(name='UVMap')
    sizes = {}
    for key, polys in _islands(me, skin).items():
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


def check_livery(me, extras, skin, eps=0.002):
    """The livery contract: three panels, each inside and filling its band, none mirrored; sizes in the extras."""
    bad = []
    isl = _islands(me, skin)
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
    skip = tuple(S.NAME + s for s in ('_mirrors', '_handles', '_plate', '_aerial'))
    lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
    for ob in bpy.context.scene.objects:
        if ob.type != 'MESH' or ob.name.startswith(skip) or ob.parent in wheels:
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
        'wheelR': S.TYRE_R, 'ohF': hi.y - c['WheelFrontL'].y, 'ohR': c['WheelRearL'].y - lo.y,
        'clearance': lo.z,
    }
    for k, v in dims.items():
        root[k] = round(v, 3)
    root['variant'] = S.VARIANT
    return dims


def build(variant):
    import van_detail as detail
    bpy.ops.wm.read_factory_settings(use_empty=True)
    S.configure(variant)
    kit.materials(MAT_SPEC)
    root = bpy.data.objects.new(f'{S.NAME}-{variant}', None)
    bpy.context.scene.collection.objects.link(root)
    shell = apply_modifiers(build_body_shell())
    skin = kit.Skin(shell)
    parts = [shell] + cut_panels(shell, skin)
    root['livery'] = map_livery(shell.data, skin)
    glass, bar, y_tip = cab_glass()
    parts += detail.build_front(skin) + detail.build_rear(skin, REAR_HANDLE)
    parts += detail.build_exterior(skin, y_tip) + detail.build_underside()
    cuts = [(WS_VIEW, windscreen_outline(), ()), (SIDE, glass, (bar,))]
    if S.WINDOWS:
        side_w, rear_w = shuttle_windows()
        cuts += [(SIDE, o, ()) for o in side_w] + [(REAR, o, ()) for o in rear_w]
    parts += detail.build_cab(cuts)
    wheels = [detail.build_wheel(k, c, a) for k, c, a in (
        ('WheelFrontL', (-S.TRACK / 2, S.Y_FA, S.TYRE_R), 165), ('WheelFrontR', (S.TRACK / 2, S.Y_FA, S.TYRE_R), 165),
        ('WheelRearL', (-S.TRACK / 2, S.Y_RA, S.TYRE_R), 15), ('WheelRearR', (S.TRACK / 2, S.Y_RA, S.TYRE_R), 15))]
    for p in parts + wheels:
        p.parent = root
    bpy.context.view_layer.update()
    return root, measure(root, wheels), skin


def close_views():
    """Close-ups for this van (camera, target, lens), merged into studio.CLOSE: name them in --views."""
    fa, ra, h, nose, tail = S.Y_FA, S.Y_RA, S.HEIGHT, S.Y_NOSE, S.Y_TAIL
    door = sum(S.slide_door()) / 2
    return {
        'van_nose': ((-1.9, nose + 2.3, 1.15), (0.05, nose - 0.2, 0.80), 45),
        'van_lamp': ((-1.45, nose + 0.95, 1.05), (-0.72, nose - 0.12, 0.84), 60),
        'van_grille': ((0.35, nose + 1.7, 0.60), (0.0, nose, 0.62), 50),
        'van_wheel': ((-2.6, fa + 1.0, 0.55), (-0.9, fa, 0.36), 60),
        'van_cab': ((-2.3, fa + 1.3, 1.95), (-0.3, fa - 0.75, 1.45), 45),
        'van_mirror': ((-2.6, fa + 0.7, 1.55), (-1.05, fa - 0.15, 1.40), 70),
        'van_arch': ((-2.7, ra + 1.1, 0.8), (-1.0, ra, 0.55), 50),
        'van_tail': ((-2.2, tail - 3.0, h * 0.75), (0.0, tail, h * 0.5), 45),
        'van_taillamp': ((1.5, tail - 1.4, 1.25), (0.80, tail, 0.92), 60),
        'van_step': ((-1.7, tail - 2.4, 0.50), (0.0, tail, 0.55), 50),
        'van_kerb': ((5.6, fa + 3.4, 1.6), (0.0, 0.0, h * 0.45), 40),
        'van_door': ((3.9, door + 0.9, 1.35), (1.0, door - 0.1, 1.15), 40),
        'van_roof': ((-3.6, tail - 2.2, h + 2.6), (0.0, 0.0, h - 0.4), 40),
    }


BEAUTY_CAMERA = ((-5.6, 8.4, 1.5), (0.0, 0.1, 1.2), 50)
BEAUTY_LIGHTS = (
    ('top', (0.4, 0.0, 6.5), (0.0, 0.0, 0.0), 800, (5.0, 9.0), (1.0, 1.0, 1.0)),
    ('key', (-5.5, 6.0, 4.5), (0.0, 1.0, 1.2), 1300, (3.5, 3.5), (1.0, 0.98, 0.95)),
    ('rim', (5.0, -6.5, 4.0), (0.0, -0.5, 1.6), 1100, (6.0, 1.5), (0.9, 0.95, 1.0)),
)


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    variant, out, render, do_export, views, beauty = 'cargo-high', None, True, True, None, None
    i = 0
    while i < len(argv):
        if argv[i] == '--variant':
            variant = argv[i + 1]
            i += 1
        elif argv[i] == '--out':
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
    stem = f'{S.NAME}-{variant}'
    out = os.path.abspath(out or os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'out', stem))
    os.makedirs(out, exist_ok=True)
    root, dims, skin = build(variant)
    studio.CLOSE.update(close_views())
    print('dims', {k: round(v, 3) for k, v in dims.items()})
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, stem + '.blend'))
    if render:
        studio.render_previews(out, stem, views=views)
    if do_export:
        glb = export.export_glb(os.path.join(out, stem + '.glb'))
        st = export.stats(glb, os.path.join(out, 'stats.json'))
        print('triangles', st['triangles']['total'], 'glb bytes', st['glb_bytes'])
        export.check_contract(glb)
        check_livery(bpy.data.objects[S.NAME + '_body'].data, st['extras'], skin)
        print('contract OK, livery OK', st['extras']['livery'])
    if beauty:                      # a white van: the studio's own camera, lights and paint are the saloon's
        studio.BEAUTY_CAMERA, studio.BEAUTY_LIGHTS = BEAUTY_CAMERA, BEAUTY_LIGHTS
        studio.BEAUTY_PAINT = dict(color=WHITE, metal=0.0, rough=0.30)
        studio.render_beauty(out, stem, draft=beauty == '--beauty-draft')


if __name__ == '__main__':
    main()
