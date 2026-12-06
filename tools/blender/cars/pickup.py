"""pickup: a full-size crew-cab pickup (the American half-ton class, no one model), the base model, built from code.

  blender -b --factory-startup -P tools/blender/cars/pickup.py -- --out tools/blender/out/pickup
      [--no-render] [--views front34,side] [--no-export] [--beauty | --beauty-draft]

Writes pickup.blend, pickup_<view>.png previews (EEVEE), pickup.glb and stats.json, then checks the glb against
the car contract (tools/blender/README.md). The shape's numbers are in pickup_shape.py (read its header).

  1. build_cab_shell(): nose, bonnet and cab as one half shell lofted from pickup_shape.section(y), closed by
     nose_ring() and back_ring(), creased, mirrored, subdivided once, applied.
  2. build_bed_shell(): the open bed lofted from bed_section(y) (body side, rail cap, inner wall, floor) with flat
     end caps on its front and rear pillars, creased, mirrored, subdivided once, applied.
  3. cut_skin(cab, cut_cab): outlines cut into the cab skin with lib/cut.py: windscreen with a frit border, the
     front and rear door glass with a pillar between, the rear window, headlamps, signals, the grille with a
     chrome surround, black behind the bumper. Glass and lamps are split off as their own objects. No shut lines
     yet.
  4. build_parts(): the front bumper (swept round the nose), tailgate, the tall tail lamps on the bed's flat rear
     pillars, the bed's front wall and wheel wells, the stepped rear bumper, plates, placeholder floor, frame,
     axles and a dark cabin block; the wheels come from lib/wheel.py (TRUCK_WHEEL, below).

Blender frame: x to the truck's right, y forward, z up; the origin on the ground at mid-wheelbase. The glTF
export turns this into +Y up with the truck facing -Z.
"""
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

from pickup_shape import *  # noqa: E402,F401,F403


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
    'Caliper': dict(color=(0.20, 0.20, 0.21), rough=0.45),
    'Interior': dict(color=(0.035, 0.035, 0.04), rough=0.8),
    'Underbody': dict(color=(0.03, 0.03, 0.03), rough=0.9),
}
BODY_SLOTS = ('Paint 1', 'Trim Black', 'Gloss Black', 'Glass', 'Headlight', 'Brakelight', 'Signallight', 'Chrome')
SLOT = {n: i for i, n in enumerate(BODY_SLOTS)}
SPLIT = (('Glass', 'glass'), ('Headlight', 'headlamps'), ('Brakelight', 'taillamps'), ('Signallight', 'signals'))


# ---------------------------------------------------------------- wheels: the kit's alloy on a truck tyre
def _grow_tyre(spec, r, w):
    """ALLOY_19 with the tyre's outer radius r and width w: the sidewall stretches, the bead stays on the rim."""
    bead, r0, w0 = spec['tyre'][0][0], spec['tyre_r'], spec['tyre_w']
    g = lambda pts: [(bead + (rr - bead) * (r - bead) / (r0 - bead), x * w / w0) for rr, x in pts]  # noqa: E731
    return dict(spec, tyre_r=r, tyre_w=w, tyre=g(spec['tyre']), grooves_inboard=g(spec['grooves_inboard']))


TRUCK_WHEEL = dict(_grow_tyre(wheel.ALLOY_19, TYRE_R, TYRE_W), segments=36, rim_segments=26, spokes=6, bolts=6,
                   bolt_r=0.056)


# ---------------------------------------------------------------- lofting
def _loft(name, rings, nc, crease, mats=None, caps=()):
    """A half shell from rings of nc points: crease(row, ring) -> weight for edges along a row, mats(row) ->
    material slot of the faces above a row, caps: (ring, last row) end faces. The open bottom edge (row 0) turns
    inward as a lip. Returns the object with Mirror and Subdivision modifiers."""
    ob = grid_mesh(name, rings)
    me = ob.data
    for n in BODY_SLOTS:
        me.materials.append(M[n])
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.verts.ensure_lookup_table()
    row_of = {v: v.index % nc for v in bm.verts}
    ring_of = {v: v.index // nc for v in bm.verts}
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
    for ring, last in caps:
        f = bm.faces.new([bm.verts[ring * nc + r] for r in range(last + 1)])
        for e in f.edges:
            e[cl] = 1.0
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


def _side_crease(r, y):
    """Crease weights shared by the cab and the bed side: the shoulder crease and the sill."""
    if r == R_CREASE:
        return 0.85
    if r == R_SILL:
        return 0.5
    return 0.0


def build_cab_shell():
    ys = stations(Y_R_END, Y_F_END)
    ease = lambda n: [1 - (1 - k / n) ** END_EASE for k in range(1, n + 1)]  # noqa: E731
    rings = [back_ring(a) for a in reversed(ease(BACK_STEPS))]
    rings += [[(x, y, z) for x, z in section(y)] for y in ys]
    rings += [nose_ring(a) for a in ease(NOSE_STEPS)]
    first, last = BACK_STEPS, BACK_STEPS + len(ys) - 1

    def crease(r, s, y):
        nose_k = max(0.0, 1 - (s - last) / NOSE_STEPS) if s > last else 1.0
        w = _side_crease(r, y) * min(1.0, nose_k * 1.6)
        if r == R_BELT and y > 0.9:
            w = 0.6 * nose_k                                                # the bonnet's edge
        if s < first and r in (R_RI,):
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


def build_bed_shell():
    ys = stations(BED_R, BED_F, extra=[BED_R + d for d, _ in CORNER])
    inset = dict((round(BED_R + d, 6), i) for d, i in CORNER)
    rings = []
    for y in ys:
        sec = bed_section(y)
        k = inset.get(round(y, 6), 0.0)
        rings.append([(x - (k if r <= R_INNER - 2 else 0.0), y, z) for r, (x, z) in enumerate(sec)])
    liner = SLOT['Trim Black']
    return _loft(NAME + '_bed', rings, BED_ROWS, lambda r, s, y: _side_crease(r, y),
                 mats=lambda r: liner if r >= R_INNER else 0, caps=((0, R_FLOOR), (len(rings) - 1, R_FLOOR)))


# ---------------------------------------------------------------- outlines
SIDE, TOP, FRONT = View.side(), View.top(), View.front()
BACK = View((1, 0, 0), (0, 0, 1), (0, -1, 0), depth=1.0)      # the cab's back wall
Y_B, B_HALF = -0.10, 0.045            # the B-pillar between the door glass: y, half width
Y_DLO_R = -1.00                       # the rear door glass's back edge


def _scan(ok, y, step):
    while not ok(y):
        y += step
    return y


def belt_z(y):
    return DECK_E(y) + 0.008


def rail_z(y):
    return TENT_RO(y) - 0.010


def dlo_outline():
    """The side glass opening in the side view: belt line, roof rail, the A-pillar's tip, an upright back edge."""
    yf = _scan(lambda y: rail_z(y) - belt_z(y) >= 0.035, 0.95, -0.005)       # front tip (A-pillar foot)
    yr = Y_DLO_R
    pts, rad = [], []
    n = 16
    for k in range(n + 1):
        y = lerp(yf, yr, k / n)
        pts.append((y, belt_z(y)))
        rad.append(0.006 if k == 0 else 0.035 if k == n else 0)
    n = 20
    for k in range(n + 1):
        y = lerp(yr, yf, k / n)
        pts.append((y, rail_z(y)))
        rad.append(0.045 if k == 0 else 0.006 if k == n else 0)
    return cut.fillet(pts, rad, 3)


def windscreen_outline(edge=0.0):
    """Half outline (top view, x >= 0, closed across the centre) of the windscreen, `edge` inside the glass edge."""
    side = 0.014 + edge
    yc, sweep, base = 0.305 - edge, 0.03, -(0.030 + 2.0 * edge)
    y_tc = yc - sweep
    x_tc = roof_edge_x(y_tc) - side
    y_bc = 0.9
    for _ in range(30):                                  # the base corner: where the side line meets the base line
        x_bc = roof_edge_x(y_bc) - side
        y_bc = valley_y(x_bc) + base
    pts, rad = [(-0.02, yc)], [0]
    for k in range(6):
        x = x_tc * k / 5
        pts.append((x, yc - sweep * (x / x_tc) ** 2))
        rad.append(0.04 if k == 5 else 0)
    for k in range(1, 7):
        y = lerp(y_tc, y_bc, k / 6)
        pts.append((roof_edge_x(y) - side, y))
        rad.append(0.04 if k == 6 else 0)
    for k in range(1, 9):
        x = x_bc * (1 - k / 8)
        pts.append((x, valley_y(x) + base))
        rad.append(0)
    pts.append((-0.02, pts[-1][1]))
    rad.append(0)
    return cut.fillet(pts, rad, 3)


def _inset(r, d):
    """A (x0, z0, x1, z1) rectangle closed across the centre, moved in by d (its centre edge stays)."""
    return r[0], r[1] + d, r[2] - d, r[3] - d


def _rect(x0, z0, x1, z1, r):
    """A rectangle with rounded corners on the right; x0 < 0 closes it across the centre."""
    rr = [0 if x0 < 0 else r, r, r, 0 if x0 < 0 else r]
    return cut.fillet([(x0, z0), (x1, z0), (x1, z1), (x0, z1)], rr, 3)


REAR_WINDOW = (-0.02, 1.395, 0.63, 1.795)
GRILLE = (-0.02, 0.705, 0.575, 1.165)
HEADLAMP = (0.605, 0.935, 0.96, 1.150)
SIGNAL = (0.640, 0.872, 0.955, 0.915)
BUMPER_TOP = 0.668


def cut_skin(shell, steps):
    """Cut outlines into the right half of a skin (steps(paint) does the cuts), mirror it, split glass and lamps
    off, give every corner the uncut skin's smooth normal. Returns the split objects."""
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

    steps(paint)
    c.mirror()
    split = []
    for slot, name in SPLIT:
        faces = [f for f in bm.faces if f.material_index == SLOT[slot]]
        if not faces:
            continue
        ob = cut.split_off(bm, faces, f'{NAME}_{name}', M[slot])
        if slot == 'Glass':
            ob.visible_shadow = False
        split.append(ob)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    for ob in [shell] + split:
        c.keep_normals(ob.data)
    return split


def cut_cab(paint):
    paint(TOP, windscreen_outline(), 'Gloss Black')
    paint(TOP, windscreen_outline(0.03), 'Glass')
    dlo = dlo_outline()
    paint(SIDE, dlo, 'Trim Black')
    paint(SIDE, cut.offset(dlo, 0.012), 'Glass')
    bar = [(Y_B - B_HALF, 1.0), (Y_B + B_HALF, 1.0), (Y_B + B_HALF, 2.2), (Y_B - B_HALF, 2.2)]
    paint(SIDE, bar, 'Gloss Black', only='Glass')
    paint(BACK, _rect(*REAR_WINDOW, 0.06), 'Gloss Black')
    paint(BACK, _rect(*_inset(REAR_WINDOW, 0.025), 0.04), 'Glass')
    paint(FRONT, _rect(*GRILLE, 0.05), 'Chrome')
    paint(FRONT, _rect(*_inset(GRILLE, 0.035), 0.025), 'Gloss Black')
    paint(FRONT, _rect(*HEADLAMP, 0.03), 'Headlight')
    paint(FRONT, _rect(*SIGNAL, 0.012), 'Signallight')
    paint(FRONT, _rect(-0.02, 0.0, 1.2, BUMPER_TOP, 0), 'Trim Black')      # behind the bumper


# ---------------------------------------------------------------- parts
def plate(p, d, name, w=0.305, h=0.152):
    """A plate quad (US size) centred at p facing d, UV 0..1 left to right as read from outside."""
    d = Vector(d)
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


# the stepped rear bumper's section: (y behind the bed's rear face, z), swept across the truck
BUMPER_R = [(0.06, 0.725), (-0.12, 0.725), (-0.13, 0.712), (-0.13, 0.645), (-0.095, 0.630), (-0.095, 0.440),
            (-0.075, 0.420), (0.06, 0.420)]
BUMPER_X = 0.975


# the front bumper's section: (out from the skin's bumper row, z); at the sides it stands out half as far
BUMPER_F = [(-0.08, 0.668), (0.030, 0.668), (0.048, 0.652), (0.048, 0.505), (0.036, 0.478), (0.004, 0.440),
            (-0.012, 0.395), (-0.08, 0.395)]


def front_bumper():
    """Swept along the skin's bumper row from ahead of one front arch round the nose to the other."""
    line = [(section(y)[R_BUMPER][0], y) for y in (2.39, 2.42)]
    for k in range(13):
        x, y, _ = nose_ring(k / 12)[R_BUMPER]
        line.append((x, y))
    line += [(-x, y) for x, y in reversed(line[:-1])]
    verts, n = [], len(BUMPER_F)
    for i, (x, y) in enumerate(line):
        (xa, ya), (xb, yb) = line[max(0, i - 1)], line[min(len(line) - 1, i + 1)]
        t = Vector((xb - xa, yb - ya, 0)).normalized()
        out = Vector((t.y, -t.x, 0))
        if out.y < -1e-6 or (abs(out.y) < 1e-6 and out.x * x < 0):
            out = -out
        k = max(0.0, out.y) ** 2
        verts += [Vector((x, y, 0)) + out * a * k + Vector((0, 0, z)) for a, z in BUMPER_F]
    faces = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j)
             for i in range(len(line) - 1) for j in range(n)]
    faces += [tuple(range(n - 1, -1, -1)), tuple(range((len(line) - 1) * n, len(line) * n))]
    ob = kit.mesh(NAME + '_bumper_front', verts, faces, M['Chrome'])
    kit.recalc(ob)
    return kit.sharp_by_angle(ob, 30)


def rear_bumper():
    path = [((x, BED_R, 0.0), (0, 1, 0), (0, 0, 1)) for x in (-BUMPER_X, BUMPER_X)]
    ob = kit.sweep(NAME + '_bumper_rear', path, BUMPER_R, M['Chrome'])
    kit.recalc(ob)
    return kit.sharp_by_angle(ob, 30)


def tailgate():
    xi = bed_inner_x(BED_R) - 0.004
    ob = kit.box(NAME + '_tailgate', (-xi, BED_R, BED_FLOOR - 0.065), (xi, BED_R + 0.065, BED_RAIL - 0.006),
                 M['Paint 1'])
    ob.data.materials.append(M['Trim Black'])
    ob.data.polygons[4].material_index = 1                     # the face towards the bed
    kit.recalc(ob)
    bev = ob.modifiers.new('Bevel', 'BEVEL')
    bev.width, bev.segments = 0.012, 2
    return ob


def bed_front_wall():
    xi = bed_inner_x(BED_F)
    ob = kit.box(NAME + '_bed_front', (-xi, BED_F - 0.035, BED_FLOOR - 0.01), (xi, BED_F, BED_RAIL - 0.004),
                 M['Trim Black'])
    ob.data.materials.append(M['Paint 1'])
    ob.data.polygons[1].material_index = 1                     # the rail on top
    return kit.recalc(ob)


def wheel_well():
    """The rear wheel's box inside the bed (right side): the arch grown by 6 cm, from the inner wall inboard."""
    grow, n = 0.06, 16
    lo, hi = 0.0, ARCH_A + grow
    for _ in range(40):
        mid = (lo + hi) / 2
        if (arch_z(mid, grow) or 0) > BED_FLOOR:
            lo = mid
        else:
            hi = mid
    d0 = lo
    curve = [(Y_RA + d0 * (2 * k / n - 1), max(BED_FLOOR, arch_z(d0 * (2 * k / n - 1), grow) or BED_FLOOR))
             for k in range(n + 1)]
    x0, x1 = bed_inner_x(Y_RA) - 0.26, bed_inner_x(Y_RA) - 0.005
    verts = [(x0, y, z) for y, z in curve] + [(x1, y, z) for y, z in curve]
    faces = [(k, k + 1, n + 2 + k, n + 1 + k) for k in range(n)] + [tuple(range(n, -1, -1))]
    ob = kit.mesh(NAME + '_wheelwell', [(x, y, z - 0.002 if z <= BED_FLOOR else z) for x, y, z in verts], faces,
                  M['Trim Black'])
    kit.recalc(ob)
    return kit.sharp_by_angle(ob, 40)


def tail_lamps():
    """Tall lamps standing a little proud of the bed's flat rear pillars."""
    x0, x1 = bed_inner_x(BED_R) + 0.012, W_HALF(BED_R) - CORNER[-1][1] - 0.012
    ob = kit.box(NAME + '_taillamp_r', (x0, BED_R - 0.012, 0.885), (x1, BED_R + 0.01, 1.245), M['Brakelight'])
    pair = [ob, kit.mirror_x(ob, NAME + '_taillamp_l')]
    for o in pair:
        bev = o.modifiers.new('Bevel', 'BEVEL')
        bev.width, bev.segments = 0.008, 2
    return pair


def build_parts(skin):
    parts = [tailgate(), bed_front_wall(), rear_bumper()] + tail_lamps()
    ww = wheel_well()
    parts += [ww, kit.mirror_x(ww, NAME + '_wheelwell_l')]
    parts.append(front_bumper())
    y = nose_ring(1.0)[R_BUMPER][1] + BUMPER_F[3][0] + 0.004
    parts.append(plate(Vector((0.0, y, 0.578)), (0, 1, 0), NAME + '_plate_front'))
    parts.append(plate(Vector((0.0, BED_R - 0.095 - 0.004, 0.535)), (0, -1, 0), NAME + '_plate_rear'))
    U = M['Underbody']
    parts += [
        kit.box(NAME + '_floor', (-0.93, Y_BACK + 0.02, 0.47), (0.93, 2.45, 0.50), U),
        kit.box(NAME + '_bed_under', (-0.86, BED_R + 0.02, 0.73), (0.86, BED_F - 0.01, 0.78), U),
        kit.box(NAME + '_frame', (-0.50, BED_R + 0.10, 0.40), (0.50, 2.40, 0.47), U),
        kit.box(NAME + '_axle_f', (-0.16, Y_FA - 0.15, CLEARANCE), (0.16, Y_FA + 0.15, 0.44), U),
        kit.box(NAME + '_axle_r', (-0.17, Y_RA - 0.17, CLEARANCE), (0.17, Y_RA + 0.13, 0.46), U),
        kit.box(NAME + '_axle_tube', (-0.74, Y_RA - 0.05, 0.37), (0.74, Y_RA + 0.05, 0.47), U),
        # a dark block where the cabin will be, so the glass does not show an empty shell
        kit.box(NAME + '_cabin', (-0.90, Y_BACK + 0.03, 0.50), (0.90, 0.92, 1.27), M['Interior']),
    ]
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
    cab = apply_modifiers(build_cab_shell())
    skin = kit.Skin(cab)
    bed = apply_modifiers(build_bed_shell())
    parts = [cab, bed]
    kit.sharp_by_angle(bed, 40)             # the pillars meet the side in a hard corner
    parts += cut_skin(cab, cut_cab) + build_parts(skin)
    wheels = [wheel.build_wheel(k, c, spec=TRUCK_WHEEL, caliper_at=a) for k, c, a in (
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
