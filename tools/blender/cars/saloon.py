"""saloon: a four-door executive sports saloon (proportions of the mid-size class), built from code.

  blender -b --factory-startup -P tools/blender/cars/saloon.py -- --out tools/blender/out/saloon [--no-render]

Writes saloon.blend (modifiers live), saloon_<view>.png previews, saloon.glb and stats.json, then checks the
glb against the car contract (tools/blender/README.md).

Blender frame: x to the car's right, y forward, z up; the origin on the ground at mid-wheelbase. The glTF
export turns this into +Y up with the car facing -Z.

How the body is made: one half shell lofted from cross-sections at stations along y (section()), mirrored
and subdivided. Each section is a list of ROWS points (x, z) from the bottom edge up to the roof centre.
Every section point is driven by the profile tables below (side / top / front curves as (y, value) pairs),
so the shape is tuned by editing numbers. The top of the body is max(deck, tent): the deck is the bonnet /
beltline / boot surface, the tent the greenhouse (windscreen, roof, rear screen); where they meet are the
cowl and the rear screen base. Nose and tail close by sliding the end section around a superellipse onto
the centre plane (end_ring()). Window openings are faces removed between rows; the openings and the
bottom edge get an inward flange.
"""
import math
import os
import sys

import bpy
import bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from lib.loft import Curve, grid_mesh, lathe, lerp, smoothstep  # noqa: E402
from lib import studio, export  # noqa: E402

NAME = 'saloon'

# ---------------------------------------------------------------- dimensions (metres)
LENGTH, WIDTH, HEIGHT = 4.71, 1.83, 1.44
WHEELBASE, TRACK = 2.85, 1.58
OH_F, OH_R = 0.78, 1.08
CLEARANCE = 0.14
TYRE_R, TYRE_W, RIM_R = 0.335, 0.235, 0.2286          # 235/45 R18
Y_FA, Y_RA = WHEELBASE / 2, -WHEELBASE / 2             # axles
Y_NOSE, Y_TAIL = Y_FA + OH_F, Y_RA - OH_R
ARCH_R, ARCH_LEG = 0.375, 0.05                         # arch opening radius about the wheel centre; foot run-out

# ---------------------------------------------------------------- profile tables: (y, value)
# plan view: half width of the body side
W_HALF = Curve([(1.95, 0.842), (1.80, 0.888), (1.65, 0.905), (1.425, 0.913), (1.0, 0.906), (0.0, 0.901), (-0.9, 0.906),
                (-1.425, 0.915), (-1.80, 0.910), (-2.05, 0.892), (-2.30, 0.850)])
# side view: shoulder crease, beltline (deck edge), bonnet / boot centre (deck centre), bottom edge
Z_CREASE = Curve([(1.95, 0.775), (1.425, 0.805), (0.0, 0.835), (-1.425, 0.868), (-2.30, 0.885)])
DECK_E = Curve([(1.95, 0.795), (1.425, 0.845), (0.8, 0.893), (0.35, 0.935), (-0.5, 0.970), (-1.5, 1.012),
                (-1.9, 1.028), (-2.30, 1.038)])
DECK_C = Curve([(1.95, 0.815), (1.425, 0.872), (1.0, 0.902), (0.5, 0.933), (0.0, 0.955), (-1.0, 0.990),
                (-1.75, 1.045), (-2.1, 1.060), (-2.30, 1.064)])
Z_SILL = Curve([(1.95, 0.240), (1.6, 0.215), (1.0, 0.190), (-1.0, 0.190), (-1.6, 0.225), (-2.30, 0.300)])
TUCK = Curve([(1.95, 0.030), (1.0, 0.045), (-1.0, 0.045), (-2.30, 0.030)])  # bottom edge tucked under
BELT_IN = Curve([(1.95, 0.095), (0.6, 0.080), (0.3, 0.058), (-1.8, 0.058), (-2.0, 0.075), (-2.30, 0.090)])  # belt inboard of the side
# greenhouse ("tent"): centreline (windscreen, roof, rear screen) and the roof rail (top of the side glass)
TENT_C = Curve([(2.5, 0.30), (1.0, 0.62), (0.62, 0.840), (0.40, 0.955), (0.0, 1.175), (-0.40, 1.385),
                (-0.65, 1.440), (-0.95, 1.434), (-1.30, 1.378), (-1.65, 1.212), (-1.95, 1.040), (-2.15, 0.930),
                (-2.6, 0.60)])
TENT_RO = Curve([(2.5, 0.30), (1.0, 0.60), (0.55, 0.850), (0.0, 1.120), (-0.45, 1.345), (-0.75, 1.385),
                 (-1.15, 1.357), (-1.62, 1.170), (-1.95, 0.980), (-2.15, 0.850), (-2.6, 0.60)])
X_RO = Curve([(2.0, 0.470), (0.75, 0.520), (0.45, 0.740), (0.30, 0.805), (-0.45, 0.685), (-1.1, 0.670),
              (-1.6, 0.705), (-1.92, 0.770), (-2.1, 0.560), (-2.30, 0.480)])
RAIL_RISE, RAIL_IN = 0.035, 0.055   # roof edge above / inboard of the top of the side glass (the pillar band)
GLASS_BOW = 0.012                   # side glass curvature

# nose and tail: where the loft ends, and how far each height reaches beyond it: (z, reach)
Y_F_END, Y_R_END = 1.95, -2.30
FACE_TOP_F, FACE_TOP_R = 0.745, 1.015
REACH_F = Curve([(0.24, 0.208), (0.32, 0.242), (0.42, 0.246), (0.55, 0.246)])  # flat above: no notch at the centre
REACH_R = Curve([(0.30, 0.116), (0.36, 0.171), (0.45, 0.196), (0.55, 0.201)])
SUPER_F, SUPER_R = 2.5, 3.0         # superellipse exponents of the nose / tail corners (2 = round)
END_STEPS = 9
END_EASE = 1.5                      # > 1 puts the end rings closer together towards the centre plane

# openings (y): header, rear header, B-pillar band, rear end of the side glass; the screen bases are found
Y_WS_TOP, Y_RS_TOP = -0.44, -1.24
Y_B = (-0.72, -0.64)
Y_DLO_R = -1.70
STATION_STEP = 0.13

ROWS = 15
R_BELT, R_RO, R_RI, R_TOP = 6, 9, 10, 14


# ---------------------------------------------------------------- the section at a station
def bottom(y):
    """Bottom edge z and how much of an arch this station is (0..1)."""
    zs = Z_SILL(y)
    z, arch = zs, 0.0
    for ya in (Y_FA, Y_RA):
        dy = abs(y - ya)
        if dy <= ARCH_R:
            z = max(z, TYRE_R + math.sqrt(ARCH_R ** 2 - dy ** 2))
            arch = 1.0
        elif dy <= ARCH_R + ARCH_LEG:
            u = (dy - ARCH_R) / ARCH_LEG
            z = max(z, lerp(TYRE_R, zs, u))
            arch = max(arch, 1 - u)
    return z, arch


def section(y):
    w, zc, de, dc = W_HALF(y), Z_CREASE(y), DECK_E(y), DECK_C(y)
    zb, arch = bottom(y)
    xb = w - BELT_IN(y)
    tro, tc = TENT_RO(y), TENT_C(y)
    tri = tro + RAIL_RISE
    xro = X_RO(y)
    xri = xro - RAIL_IN

    def deck(x):
        return de + (dc - de) * (1 - (x / xb) ** 2)

    p = [(w - TUCK(y) * (1 - arch), zb)]
    for f, dx in ((0.25, 0.030 * (1 - arch)), (0.55, 0.0)):
        p.append((w - dx, zb + f * (zc - zb)))
    p.append((w - 0.008, max(zc - 0.035, lerp(zb, zc, 0.8))))       # just under the crease
    p.append((w - 0.004, zc))                                         # shoulder crease
    p.append((lerp(w - 0.004, xb, 0.42), lerp(zc, de, 0.35)))         # upper door, leaning in
    p.append((xb, de))                                                # beltline / bonnet edge
    cab = smoothstep(0.0, 0.05, tro - de)
    for f in (1 / 3, 2 / 3):                                          # side glass (or bonnet)
        x = lerp(xb, xro, f) + GLASS_BOW * math.sin(math.pi * f) * cab
        p.append((x, max(deck(x), lerp(de, tro, f))))
    p.append((xro, max(deck(xro), tro)))                              # top of the side glass
    p.append((xri, max(deck(xri), tri)))                              # roof edge
    for k in (1, 2, 3):
        x = xri * (1 - k / 4)
        p.append((x, max(deck(x), tc - (tc - tri) * (x / xri) ** 2)))
    p.append((0.0, max(dc, tc)))
    assert len(p) == ROWS
    return p


def end_ring(front, a):
    """The section at the loft's end slid a (0..1) of the way around the nose (front) or tail onto x = 0."""
    y0 = Y_F_END if front else Y_R_END
    sec = section(y0)
    reach, top, n = (REACH_F, FACE_TOP_F, SUPER_F) if front else (REACH_R, FACE_TOP_R, SUPER_R)
    zb, zt = sec[0][1], sec[-1][1]
    # where each row lands on the face's centreline: by height, so the bonnet / boot rows all reach the top
    # edge (a level leading edge), kept at least 4 mm apart
    zcs = [zb + (top - zb) * (z0 - zb) / (zt - zb) for _, z0 in sec]
    for i in range(ROWS - 2, -1, -1):
        zcs[i] = min(zcs[i], zcs[i + 1] - 0.004)
    zcs[0] = zb
    th = a * math.pi / 2
    X = math.cos(th) ** (2 / n) if a < 1 else 0.0
    Y = math.sin(th) ** (2 / n)
    out = []
    for (x0, z0), zc in zip(sec, zcs):
        z = zc + (z0 - zc) * X
        yy = y0 + (1 if front else -1) * reach(zc) * Y
        out.append((x0 * X, yy, z))
    return out


def stations():
    must = {Y_F_END, Y_R_END, Y_WS_TOP, Y_RS_TOP, Y_DLO_R, *Y_B, Y_WS_BASE, Y_RS_BASE, Y_DLO_F}
    for ya in (Y_FA, Y_RA):
        for k in range(-4, 5):
            must.add(ya + ARCH_R * math.sin(k * math.pi / 8))
        must.add(ya + ARCH_R + ARCH_LEG)
        must.add(ya - ARCH_R - ARCH_LEG)
    ys = sorted(must)
    out = [ys[0]]
    for y in ys[1:]:
        gap = y - out[-1]
        steps = max(1, math.ceil(gap / STATION_STEP - 0.15))
        out += [out[-1] + gap * k / steps for k in range(1, steps + 1)]
    merged = [out[0]]
    for y in out[1:]:
        if y - merged[-1] > 0.02:
            merged.append(y)
        elif y in must:
            merged[-1] = y
    return merged


Y_WS_BASE = Y_RS_BASE = Y_DLO_F = 0.0


def find_openings():
    global Y_WS_BASE, Y_RS_BASE, Y_DLO_F
    rows = (R_RI, R_RI + 1, R_RI + 2, R_RI + 3, R_TOP)

    def clear(y):
        de, dc = DECK_E(y), DECK_C(y)
        xb = W_HALF(y) - BELT_IN(y)
        xri = X_RO(y) - RAIL_IN
        tc, tri = TENT_C(y), TENT_RO(y) + RAIL_RISE
        worst = 9.0
        for k in range(5):
            x = xri * (1 - k / 4)
            tent = tc - (tc - tri) * (x / xri) ** 2
            deck = de + (dc - de) * (1 - (x / xb) ** 2)
            worst = min(worst, tent - deck)
        return worst

    y = 0.9
    while clear(y) < 0.03:
        y -= 0.005
    Y_WS_BASE = round(y, 3)
    y = -2.2
    while clear(y) < 0.03:
        y += 0.005
    Y_RS_BASE = round(y, 3)
    y = 0.8
    while TENT_RO(y) - DECK_E(y) < 0.07:
        y -= 0.005
    Y_DLO_F = round(y, 3)


# ---------------------------------------------------------------- materials
MAT_SPEC = {
    'Paint 1': dict(color=(0.30, 0.31, 0.33), metal=0.6, rough=0.28, coat=1.0),
    'Glass': dict(color=(0.02, 0.025, 0.03), rough=0.03, alpha=0.55),
    'Headlight': dict(color=(0.80, 0.82, 0.85), metal=0.4, rough=0.08),
    'Brakelight': dict(color=(0.45, 0.02, 0.02), rough=0.12),
    'Signallight': dict(color=(0.85, 0.42, 0.05), rough=0.15),
    'License': dict(color=(0.85, 0.85, 0.82), rough=0.4),
    'Trim Black': dict(color=(0.018, 0.018, 0.02), rough=0.35),
    'Chrome': dict(color=(0.9, 0.9, 0.9), metal=1.0, rough=0.06),
    'Tyre': dict(color=(0.025, 0.025, 0.025), rough=0.85),
    'Rim': dict(color=(0.62, 0.63, 0.65), metal=1.0, rough=0.28),
    'Brake': dict(color=(0.28, 0.28, 0.29), metal=1.0, rough=0.45),
    'Interior': dict(color=(0.035, 0.035, 0.04), rough=0.8),
    'Underbody': dict(color=(0.03, 0.03, 0.03), rough=0.9),
}
M = {}


def make_materials():
    for name, s in MAT_SPEC.items():
        m = bpy.data.materials.new(name)
        b = m.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (*s['color'], 1)
        b.inputs['Metallic'].default_value = s.get('metal', 0.0)
        b.inputs['Roughness'].default_value = s['rough']
        if 'coat' in s:
            b.inputs['Coat Weight'].default_value = s['coat']
            b.inputs['Coat Roughness'].default_value = 0.03
        if 'alpha' in s:
            b.inputs['Alpha'].default_value = s['alpha']
            m.surface_render_method = 'BLENDED'
        M[name] = m


# ---------------------------------------------------------------- parts
def add_object(name, me):
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def build_body_shell():
    find_openings()
    ys = stations()
    ease = [1 - (1 - k / END_STEPS) ** END_EASE for k in range(1, END_STEPS + 1)]
    rings = [end_ring(False, a) for a in reversed(ease)]
    rings += [[(x, y, z) for x, z in section(y)] for y in ys]
    rings += [end_ring(True, a) for a in ease]
    sy = [r[R_TOP][1] for r in rings]   # station y (the end rings are not planar: only main stations matter)
    ob = grid_mesh(NAME + '_body', rings)
    me = ob.data
    me.materials.append(M['Paint 1'])
    me.materials.append(M['Trim Black'])
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.verts.ensure_lookup_table()
    bm.faces.ensure_lookup_table()
    nc = ROWS
    row_of = {v: v.index % nc for v in bm.verts}
    st_of = {v: v.index // nc for v in bm.verts}
    first_main, last_main = END_STEPS, END_STEPS + len(ys) - 1
    # the end ring's top meets the centre row on the mirror plane: a valence-2 corner that dimples under
    # subdivision. Merging it into the ring behind turns the corner quad into a triangle, valence 4 all round.
    last = len(rings) - 1
    pairs = [(bm.verts[a], bm.verts[b]) for a, b in ((last * nc + R_TOP, (last - 1) * nc + R_TOP), (R_TOP, nc + R_TOP))]
    for va, vb in pairs:
        bmesh.ops.pointmerge(bm, verts=[va, vb], merge_co=vb.co.copy())
    bm.verts.ensure_lookup_table()
    bm.faces.ensure_lookup_table()

    def inside(f, y_lo, y_hi, r_lo, r_hi):
        sts = {st_of[v] for v in f.verts}
        rows = {row_of[v] for v in f.verts}
        if min(sts) < first_main or max(sts) > last_main:
            return False
        yv = [sy[s] for s in sts]
        return (min(yv) >= y_lo - 1e-6 and max(yv) <= y_hi + 1e-6
                and min(rows) >= r_lo and max(rows) <= r_hi)

    kill, trim = [], []
    for f in bm.faces:
        if (inside(f, Y_WS_TOP, Y_WS_BASE, R_RI, R_TOP) or inside(f, Y_RS_BASE, Y_RS_TOP, R_RI, R_TOP)
                or inside(f, Y_DLO_R, Y_B[0], R_BELT, R_RO) or inside(f, Y_B[1], Y_DLO_F, R_BELT, R_RO)):
            kill.append(f)
        elif inside(f, Y_B[0], Y_B[1], R_BELT, R_RO):
            trim.append(f)
    for f in trim:
        f.material_index = 1
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    # flanges: every open edge off the centre plane turns inward (windows: black seal; bottom: paint lip)
    bm.normal_update()
    # faces point outward? (the grid winding decides it): flip all if the roof normal points down
    top = max(bm.faces, key=lambda f: f.calc_center_median().z)
    if top.normal.z < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
        bm.normal_update()
    edges = [e for e in bm.edges if e.is_boundary and not all(abs(v.co.x) < 1e-5 for v in e.verts)]
    off = {}
    for e in edges:
        for v in e.verts:
            if v not in off:
                n = v.normal.copy()
                if abs(v.co.x) < 1e-5:
                    n.x = 0
                n.normalize()
                depth = 0.035 if row_of.get(v, -1) == 0 else 0.022
                off[v] = -n * depth
    bottom_edges = {e for e in edges if all(row_of.get(v) == 0 for v in e.verts)}
    res = bmesh.ops.extrude_edge_only(bm, edges=edges)
    new_v = [g for g in res['geom'] if isinstance(g, bmesh.types.BMVert)]
    for v in new_v:
        for e in v.link_edges:
            o = e.other_vert(v)
            if o in off:
                v.co = v.co + off[o]
                if abs(o.co.x) < 1e-5:
                    v.co.x = 0.0
                break
    for f in (g for g in res['geom'] if isinstance(g, bmesh.types.BMFace)):
        base = [v for v in f.verts if v in off]
        f.material_index = 0 if (len(base) == 2 and bm.edges.get(base) in bottom_edges) else 1
        f.smooth = True
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    mir = ob.modifiers.new('Mirror', 'MIRROR')
    mir.use_clip = True
    mir.use_mirror_merge = True
    mir.merge_threshold = 0.0005
    sub = ob.modifiers.new('Subdivision', 'SUBSURF')
    sub.levels = sub.render_levels = 1
    return ob


def _sample_rows(y_lo, y_hi, r_lo, r_hi, steps):
    """Points of the section rows r_lo..r_hi at evenly spaced y (for glass that fills an opening)."""
    out = []
    for k in range(steps + 1):
        y = lerp(y_hi, y_lo, k / steps)
        s = section(y)
        out.append([(s[r][0], y, s[r][1]) for r in range(r_lo, r_hi + 1)])
    return out


def _mirror_rows(rows):
    """Rows of half points (outer .. centre) to full-width rows (left .. right) sharing the centre point."""
    return [[(-x, y, z) for x, y, z in r] + [(x, y, z) for x, y, z in reversed(r[:-1])] for r in rows]


def _inset(ob, depth, out_ref=Vector((0, -0.6, 0.5))):
    """Orient faces away from the cabin and move the patch depth inward along its normals."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.normal_update()
    score = sum((f.calc_center_median() - out_ref).normalized().dot(f.normal) for f in bm.faces)
    if score < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
        bm.normal_update()
    for v in bm.verts:
        v.co -= v.normal * depth
    bm.to_mesh(ob.data)
    bm.free()


def build_glass():
    parts = []
    parts.append(grid_mesh('Glass_windscreen', _mirror_rows(_sample_rows(Y_WS_TOP, Y_WS_BASE, R_RI, R_TOP, 10))))
    parts.append(grid_mesh('Glass_rear', _mirror_rows(_sample_rows(Y_RS_BASE, Y_RS_TOP, R_RI, R_TOP, 8))))
    for side in (1, -1):
        for lo, hi, n in ((Y_B[1], Y_DLO_F, 9), (Y_DLO_R, Y_B[0], 8)):
            rows = _sample_rows(lo, hi, R_BELT, R_RO, n)
            if side < 0:
                rows = [[(-x, y, z) for x, y, z in r] for r in rows]
            parts.append(grid_mesh(f'Glass_side_{side}_{lo:.2f}', rows))
    for p in parts:
        _inset(p, 0.006)
    ob = join(parts, NAME + '_glass')
    ob.data.materials.clear()
    ob.data.materials.append(M['Glass'])
    sub = ob.modifiers.new('Subdivision', 'SUBSURF')
    sub.levels = sub.render_levels = 1
    return ob


def join(objs, name):
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = ob.data.name = name
    for p in ob.data.polygons:
        p.use_smooth = True
    return ob


def recalc(ob, inside=False):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if inside:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(ob.data)
    bm.free()


def box(name, lo, hi, material):
    (x0, y0, z0), (x1, y1, z1) = lo, hi
    v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    me = bpy.data.meshes.new(name)
    me.from_pydata(v, [], f)
    me.materials.append(material)
    return add_object(name, me)


# ---- wheels: built for the right side (outer face +x), mirrored for the left; axle along local X
TYRE_PROFILE = [(0.229, -0.100), (0.262, -0.112), (0.298, -0.1175), (0.320, -0.112), (0.331, -0.098),
                (0.335, -0.070), (0.335, -0.025), (0.335, 0.025), (0.335, 0.070), (0.331, 0.098),
                (0.320, 0.112), (0.298, 0.1175), (0.262, 0.112), (0.229, 0.100)]
RIM_PROFILE = [(0.214, -0.100), (0.216, -0.060), (0.216, 0.070), (0.221, 0.098), (0.229, 0.108),
               (0.236, 0.106)]
HUB_PROFILE = [(0.001, 0.090), (0.030, 0.089), (0.055, 0.082), (0.068, 0.070), (0.070, 0.050)]
DISC_PROFILE = [(0.075, -0.030), (0.172, -0.030), (0.172, 0.000), (0.075, 0.000), (0.075, -0.030)]
SPOKES = 5


def build_wheel(key, centre):
    side = 1 if centre[0] > 0 else -1
    root = bpy.data.objects.new(key, None)
    root.empty_display_size = 0.3
    bpy.context.scene.collection.objects.link(root)
    root.location = centre
    parts = []
    t = lathe(key + '_Tyre', TYRE_PROFILE, 48, material=M['Tyre'])
    recalc(t)
    parts.append(t)
    r = lathe(key + '_Rim', RIM_PROFILE, 40, material=M['Rim'])
    h = lathe(key + '_Hub', HUB_PROFILE, 20, material=M['Rim'])
    spokes = []
    for k in range(SPOKES):
        for dk in (-0.13, 0.13):                       # twin spokes
            a = 2 * math.pi * k / SPOKES + dk
            s = _spoke(key + f'_s{k}{dk}', a)
            spokes.append(s)
    rim = join([r, h] + spokes, key + '_Rim')
    recalc(rim)
    parts.append(rim)
    d = lathe(key + '_Disc', DISC_PROFILE, 28, material=M['Brake'])
    recalc(d)
    parts.append(d)
    a = math.radians(160)                              # caliper behind the axle, a little low (rear of wheel)
    cal = box(key + '_BrakePad', (-0.055, -0.03, 0.125), (0.012, 0.03, 0.195), M['Trim Black'])
    for v in cal.data.vertices:
        y, z = v.co.y, v.co.z
        v.co.y, v.co.z = y * math.cos(a) - z * math.sin(a), y * math.sin(a) + z * math.cos(a)
    parts.append(cal)
    for p in parts:
        if side < 0:
            for v in p.data.vertices:
                v.co.x = -v.co.x
            p.data.flip_normals()
        p.parent = root
        for poly in p.data.polygons:
            poly.use_smooth = p is not cal
    return root


def _spoke(name, a):
    """One spoke: a box from the hub out to the rim lip, dished outward towards the lip, angle a about X."""
    w, r0, r1 = 0.022, 0.06, 0.222
    pts = []
    for r, x0 in ((r0, 0.082), (r1, 0.100)):
        for dw in (-w / 2, w / 2):
            for dx in (-0.024, 0.0):
                pts.append((x0 + dx, r, dw))
    # pts: (x, radial, tangential) -> rotate radial/tangential by a
    c, s = math.cos(a), math.sin(a)
    verts = [(x, rr * c - tt * s, rr * s + tt * c) for x, rr, tt in pts]
    faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.materials.append(M['Rim'])
    return add_object(name, me)


def build_wheels():
    half = TRACK / 2
    return [build_wheel(k, c) for k, c in (
        ('WheelFrontL', (-half, Y_FA, TYRE_R)), ('WheelFrontR', (half, Y_FA, TYRE_R)),
        ('WheelRearL', (-half, Y_RA, TYRE_R)), ('WheelRearR', (half, Y_RA, TYRE_R)))]


# ---- lamps, grille, plates: patches projected onto the evaluated shell
def shell_bvh(shell):
    dg = bpy.context.evaluated_depsgraph_get()
    return BVHTree.FromObject(shell, dg)


def projected_patch(bvh, name, view, corners, nu, nv, material, lift=0.004, mirror=True, round_k=0.0):
    """A grid patch whose outline is the bilinear quad `corners` in the view plane, dropped onto the shell.
    view: 'front' (plane x,z; looking -y), 'rear' (x,z; looking +y). round_k rounds the outline's corners."""
    rows = []
    for j in range(nv + 1):
        v = j / nv
        row = []
        for i in range(nu + 1):
            u = i / nu
            (a0, b0), (a1, b1), (a2, b2), (a3, b3) = corners
            pa = lerp(lerp(a0, a1, u), lerp(a3, a2, u), v)
            pb = lerp(lerp(b0, b1, u), lerp(b3, b2, u), v)
            if round_k:
                # pull the four corners in: points near two edges move towards the centre
                cu, cv = abs(u - 0.5) * 2, abs(v - 0.5) * 2
                k = round_k * max(0.0, cu + cv - 1.2) ** 2
                ca = (a0 + a1 + a2 + a3) / 4
                cb = (b0 + b1 + b2 + b3) / 4
                pa, pb = lerp(pa, ca, k), lerp(pb, cb, k)
            if view == 'front':
                o, d = Vector((pa, 5.0, pb)), Vector((0, -1, 0))
            else:
                o, d = Vector((pa, -5.0, pb)), Vector((0, 1, 0))
            hit = bvh.ray_cast(o, d)
            if hit[0] is None:
                raise RuntimeError(f'{name}: no shell under {tuple(o)}')
            row.append(tuple(hit[0] - d * lift))
        rows.append(row)
    obs = [grid_mesh(name, rows, material=material)]
    if mirror:
        obs.append(grid_mesh(name + '_m', [[(-x, y, z) for x, y, z in r] for r in rows], material=material))
    for ob in obs:
        _face_out(ob, Vector((0, 0, 0.5)))
    return obs


def _face_out(ob, centre):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.normal_update()
    if sum((f.calc_center_median() - centre).dot(f.normal) for f in bm.faces) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    bm.to_mesh(ob.data)
    bm.free()


def build_lamps(shell):
    bvh = shell_bvh(shell)
    head = projected_patch(bvh, 'Headlamp', 'front',
                           [(0.45, 0.625), (0.78, 0.640), (0.765, 0.715), (0.48, 0.708)], 8, 3, M['Headlight'])
    sig = projected_patch(bvh, 'Signal_front', 'front',
                          [(0.56, 0.310), (0.72, 0.310), (0.715, 0.345), (0.565, 0.345)], 4, 1, M['Signallight'])
    grille = projected_patch(bvh, 'Grille', 'front',
                             [(-0.44, 0.430), (0.44, 0.430), (0.40, 0.610), (-0.40, 0.610)], 10, 4,
                             M['Trim Black'], mirror=False)
    intake = projected_patch(bvh, 'Intake', 'front',
                             [(-0.50, 0.275), (0.50, 0.275), (0.48, 0.325), (-0.48, 0.325)], 10, 1,
                             M['Trim Black'], mirror=False)
    tail = projected_patch(bvh, 'Taillamp', 'rear',
                           [(0.44, 0.860), (0.75, 0.870), (0.745, 0.962), (0.45, 0.972)], 8, 3, M['Brakelight'])
    sig_r = projected_patch(bvh, 'Signal_rear', 'rear',
                            [(0.50, 0.835), (0.78, 0.843), (0.78, 0.858), (0.50, 0.850)], 4, 1, M['Signallight'])
    diff = projected_patch(bvh, 'Diffuser', 'rear',
                           [(-0.58, 0.345), (0.58, 0.345), (0.58, 0.400), (-0.58, 0.400)], 10, 1,
                           M['Trim Black'], mirror=False)
    plates = [_plate(bvh, 'Plate_front', 'front', 0.355), _plate(bvh, 'Plate_rear', 'rear', 0.83)]
    lamps = join(head + sig + tail + sig_r, NAME + '_lamps')
    trim = join(grille + intake + diff, NAME + '_grille')
    plate = join(plates, NAME + '_plates')
    return [lamps, trim, plate]


def _plate(bvh, name, view, zc, w=0.52, h=0.11):
    d = Vector((0, -1, 0)) if view == 'front' else Vector((0, 1, 0))
    o = Vector((0, 5.0 if view == 'front' else -5.0, zc))
    hit = bvh.ray_cast(o, d)[0]
    y = hit.y - d.y * 0.009
    y0, y1 = (y - 0.006, y) if view == 'front' else (y, y + 0.006)
    return box(name, (-w / 2, y0, zc - h / 2), (w / 2, y1, zc + h / 2), M['License'])


def build_mirrors(shell):
    obs = []
    for side in (1, -1):
        bpy.ops.mesh.primitive_cube_add(size=1)
        ob = bpy.context.object
        ob.name = f'Mirror_{side}'
        ob.scale = (0.22, 0.10, 0.125)
        ob.location = (side * 0.975, Y_DLO_F - 0.07, 1.055)
        ob.rotation_euler = (0, 0, -side * 0.12)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        m = ob.modifiers.new('bevel', 'BEVEL')
        m.width, m.segments = 0.04, 3
        bpy.ops.object.modifier_apply(modifier='bevel')
        ob.data.materials.append(M['Paint 1'])
        stalk = box(f'Mirror_stalk_{side}', (min(side * 0.80, side * 0.93), Y_DLO_F - 0.09, 0.985),
                    (max(side * 0.80, side * 0.93), Y_DLO_F - 0.02, 1.02), M['Trim Black'])
        obs += [ob, stalk]
    return join(obs, NAME + '_mirrors')


def build_underbody():
    z0, z1 = CLEARANCE, CLEARANCE + 0.03
    parts = [box('ub_mid', (-0.80, Y_RA + 0.40, z0), (0.80, Y_FA - 0.40, z1), M['Underbody']),
             box('ub_front', (-0.60, Y_FA - 0.40, z0 + 0.03), (0.60, Y_NOSE - 0.45, z1 + 0.03), M['Underbody']),
             box('ub_rear', (-0.60, Y_TAIL + 0.45, z0 + 0.04), (0.60, Y_RA + 0.40, z1 + 0.04), M['Underbody'])]
    return join(parts, NAME + '_underbody')


def build_interior():
    m = M['Interior']
    p = [box('floor', (-0.78, -1.75, 0.30), (0.78, 0.45, 0.33), m),
         box('dash', (-0.80, 0.05, 0.62), (0.80, 0.50, 0.95), m),
         box('tunnel', (-0.12, -1.0, 0.33), (0.12, 0.30, 0.55), m),
         box('shelf', (-0.80, -1.95, 0.95), (0.80, -1.62, 0.99), m),
         box('rear_bench', (-0.76, -1.45, 0.33), (0.76, -0.90, 0.58), m),
         box('rear_back', (-0.76, -1.62, 0.58), (0.76, -1.45, 1.10), m)]
    for x in (-0.40, 0.40):
        p.append(box('seat', (x - 0.25, -0.55, 0.33), (x + 0.25, -0.05, 0.58), m))
        p.append(box('seat_back', (x - 0.25, -0.70, 0.58), (x + 0.25, -0.52, 1.20), m))
    return join(p, NAME + '_interior')


# ---------------------------------------------------------------- assemble, measure, export
def measure(root, wheels):
    dg = bpy.context.evaluated_depsgraph_get()
    lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
    for ob in bpy.context.scene.objects:
        if ob.type != 'MESH' or ob.name.startswith(NAME + '_mirrors') or ob.parent in wheels:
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
    make_materials()
    root = bpy.data.objects.new(NAME, None)
    bpy.context.scene.collection.objects.link(root)
    shell = build_body_shell()
    parts = [shell, build_glass(), *build_lamps(shell), build_mirrors(shell), build_underbody(), build_interior()]
    wheels = build_wheels()
    for p in parts + wheels:
        p.parent = root
    bpy.context.view_layer.update()
    dims = measure(root, wheels)
    return root, dims


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    out = 'tools/blender/out/' + NAME
    render = True
    i = 0
    while i < len(argv):
        if argv[i] == '--out':
            out = argv[i + 1]
            i += 1
        elif argv[i] == '--no-render':
            render = False
        i += 1
    out = os.path.abspath(out)
    os.makedirs(out, exist_ok=True)
    root, dims = build()
    print('dims', {k: round(v, 3) for k, v in dims.items()})
    print('openings', dict(ws_base=Y_WS_BASE, rs_base=Y_RS_BASE, dlo_f=Y_DLO_F))
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, NAME + '.blend'))
    if render:
        studio.render_previews(out, NAME)
    glb = export.export_glb(os.path.join(out, NAME + '.glb'))
    st = export.stats(glb, os.path.join(out, 'stats.json'))
    print('triangles', st['triangles']['total'], 'glb bytes', st['glb_bytes'])
    export.check_contract(glb)
    print('contract OK')


if __name__ == '__main__':
    main()
