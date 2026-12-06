"""van: a family of high-roof / low-roof panel vans and a shuttle, built from code.

  blender -b --factory-startup -P tools/blender/cars/van.py -- [--variant cargo-high|cargo-low|shuttle]
      [--out dir] [--no-render] [--views front34,side,van_cab] [--no-export]

Writes van-<variant>.blend, van-<variant>_<view>.png previews (EEVEE), van-<variant>.glb and stats.json into
tools/blender/out/van-<variant>/ (or --out), then checks the glb against the car contract (tools/blender/README.md).

Built like the saloon (cars/saloon.py): one half shell lofted from the cross-sections of van_shape.py, closed at
the nose and tail by end rings, mirrored and subdivided once; glass, lamps, bumpers and the Livery zone are
outlines cut into that closed skin (lib/cut.py); placeholder parts are in van_detail.py, wheels from lib/wheel.py.

Livery: the faces of material `Livery` (painted like `Paint 1` for now) carry the first UV set in three bands
(LIVERY_UV): left side v 2/3..1, right side v 1/3..2/3, rear doors v 0..1/3, each filled edge to edge, u left to
right and v upward as seen from outside facing the panel. The root's extras give each panel's real size
(`livery: {left: [w, h], right: [w, h], rear: [w, h]}`); check_livery() checks all of it after the export.
"""
import os
import sys

import bpy
import bmesh
from mathutils import Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib.loft import grid_mesh, lerp  # noqa: E402
from lib import studio, export, cut, kit, wheel  # noqa: E402
from lib.cut import View  # noqa: E402
from lib.kit import M  # noqa: E402
import van_shape as S  # noqa: E402

# ---------------------------------------------------------------- materials (glTF-exportable Principled only)
WHITE = (0.80, 0.81, 0.82)
MAT_SPEC = {
    'Paint 1': dict(color=WHITE, rough=0.30, coat=0.6),
    'Livery': dict(color=WHITE, rough=0.30, coat=0.6),
    'Glass': dict(color=(0.02, 0.025, 0.03), rough=0.03, alpha=0.55),
    'Headlight': dict(color=(0.30, 0.33, 0.37), rough=0.08, emit=0.3, emit_color=(0.8, 0.85, 0.9)),
    'Brakelight': dict(color=(0.60, 0.02, 0.02), rough=0.15, emit=0.5, emit_color=(1.0, 0.04, 0.02)),
    'Signallight': dict(color=(0.90, 0.45, 0.05), rough=0.15),
    'License': dict(color=(0.85, 0.85, 0.82), rough=0.4),
    'Trim Black': dict(color=(0.025, 0.025, 0.027), rough=0.65),        # the unpainted bumpers, strips, mirrors
    'Gloss Black': dict(color=(0.008, 0.008, 0.010), rough=0.06, coat=1.0),
    'Chrome': dict(color=(0.82, 0.83, 0.85), metal=1.0, rough=0.12),
    'Tyre': dict(color=(0.025, 0.025, 0.025), rough=0.85),
    'Rim': dict(color=(0.55, 0.56, 0.58), metal=1.0, rough=0.35),
    'Rim Dark': dict(color=(0.07, 0.07, 0.08), metal=0.8, rough=0.4),
    'Brake': dict(color=(0.28, 0.28, 0.29), metal=1.0, rough=0.45),
    'Caliper': dict(color=(0.10, 0.10, 0.11), rough=0.5),
    'Interior': dict(color=(0.035, 0.035, 0.04), rough=0.8),
    'Underbody': dict(color=(0.03, 0.03, 0.03), rough=0.9),
}
BODY_SLOTS = ('Paint 1', 'Livery', 'Trim Black', 'Gloss Black', 'Glass', 'Headlight', 'Brakelight', 'Signallight')
SLOT = {n: i for i, n in enumerate(BODY_SLOTS)}
LIVERY_UV = {'left': (0.0, 2 / 3, 1.0, 1.0), 'right': (0.0, 1 / 3, 1.0, 2 / 3), 'rear': (0.0, 0.0, 1.0, 1 / 3)}   # u0 v0 u1 v1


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
        elif r in (S.R_STEP, S.R_RAIL) and not tail:
            w = 0.4 * nose_k
        elif r == S.R_BUMPER and tail:
            w = 0.7                                                    # the rear bumper's top edge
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
SIDE, REAR = View.side(), View.rear()
WS_VIEW = View.front(depth=1.0)
Z_BUMPER = 0.62                    # top of the black bumpers, front and rear


def _solve(f, target, lo, hi):
    """y in [lo, hi] where the monotone f(y) meets target."""
    for _ in range(40):
        mid = (lo + hi) / 2
        if (f(mid) - target) * (f(lo) - target) > 0:
            lo = mid
        else:
            hi = mid
    return (lo + hi) / 2


def z_header():
    """Top of the windscreen glass and of the door glass."""
    return S.HEIGHT - S.VARIANTS[S.VARIANT]['header'] - 0.06


def windscreen_outline():
    """Half outline (front view, closed across the centre) of the windscreen, frit included."""
    xc = 0.79
    base = [(x, S.deck_z(x, S.valley_y(x)) + 0.045) for x in (xc * k / 6 for k in range(7))]
    zt = z_header()
    pts = [(-0.02, base[0][1])] + base + [(xc - 0.01, zt), (-0.02, zt)]
    return cut.fillet(pts, [0] * 7 + [0.06, 0.06, 0], 3)


def cab_glass():
    """The door glass in the side view (front edge along the A-pillar) and the bar that sets off the quarter light."""
    rail = lambda y: S.TENT_RO(y) - 0.075    # noqa: E731
    zb, zt = S.DECK_E(S.Y_FA) + 0.03, z_header() - 0.03
    y_lo, y_hi = _solve(rail, zt, S.Y_B, S.Y_F_END), _solve(rail, zb, S.Y_B, S.Y_F_END)
    front = [(lerp(y_hi, y_lo, k / 5), rail(lerp(y_hi, y_lo, k / 5))) for k in range(6)]
    yr = S.Y_B + 0.06
    glass = cut.fillet([(yr, zb)] + front + [(yr, zt)], [0.03] + [0] * 6 + [0.03], 3)
    yq = y_hi - 0.38
    bar = [(yq - 0.018, zb - 0.05), (yq + 0.018, zb - 0.05), (yq + 0.018, zt + 0.05), (yq - 0.018, zt + 0.05)]
    return glass, bar, y_hi


def shuttle_windows():
    """Side windows down the body and the rear-door windows (shuttle only): side outlines, rear half outlines."""
    zb, zt = S.DECK_E(0.0) + 0.08, z_header() - 0.03
    y0, y1, n, gap = S.Y_B - 0.12, S.Y_R_END + 0.22, 4, 0.10
    span = (y0 - y1 - gap * (n - 1)) / n
    side = [cut.fillet([(y0 - k * (span + gap) - span, zb), (y0 - k * (span + gap), zb), (y0 - k * (span + gap), zt),
                        (y0 - k * (span + gap) - span, zt)], 0.05, 2) for k in range(n)]
    rear = [cut.fillet([(0.07, zb + 0.05), (0.76, zb + 0.05), (0.76, zt), (0.07, zt)], 0.05, 2)]
    return side, rear, (zb, zt)


def livery_outlines():
    """The Livery zone: side outlines (wrapping the rear corner) and rear outlines (closed across the centre)."""
    y0, y1 = S.Y_B - 0.02, S.Y_TAIL - 0.3
    rail, top_r = S.Z_RAIL - 0.01, S.HEIGHT - 0.20
    if not S.WINDOWS:
        crease = [(lerp(y0, y1, k / 12), S.Z_CREASE(lerp(y0, y1, k / 12)) + 0.004) for k in range(13)]
        return [crease + [(y1, rail), (y0, rail)]], [[(-0.02, 1.175), (1.10, 1.175), (1.10, top_r), (-0.02, top_r)]]
    _, _, (zb, zt) = shuttle_windows()
    lo, hi = (0.80, zb - 0.035), (zt + 0.035, rail)
    side = [[(y0, a), (y1, a), (y1, b), (y0, b)] for a, b in (lo, hi)]
    rear = [[(-0.02, a), (1.10, a), (1.10, b), (-0.02, b)] for a, b in ((0.80, zb + 0.015), (zt + 0.035, top_r))]
    return side, rear


def cut_panels(shell):
    """Cut every outline into the right half of the skin, mirror it, split the glass and the lamps off, map the
    Livery faces. Returns the split-off objects."""
    import van_detail as detail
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

    # ---- livery first: glass and lamps cut later take their faces
    side, rear = livery_outlines()
    for o in side:
        area(SIDE, o, 'Livery')
    for o in rear:
        area(REAR, o, 'Livery')
    # ---- bumpers: one line all round at Z_BUMPER, black below it beyond the arches
    lead, trail = S.Y_FA + S.ARCH_R + S.ARCH_LEG, S.Y_RA - S.ARCH_R - S.ARCH_LEG
    c.cut(View.front(depth=1.5), [(-0.02, Z_BUMPER), (1.2, Z_BUMPER)])
    c.cut(REAR, [(-0.02, Z_BUMPER), (1.2, Z_BUMPER)])
    c.cut(SIDE, [(lead, 0.2), (lead, Z_BUMPER), (S.Y_NOSE + 0.1, Z_BUMPER)])
    c.cut(SIDE, [(trail, 0.2), (trail, Z_BUMPER), (S.Y_TAIL - 0.1, Z_BUMPER)])
    for f in bm.faces:
        ctr = f.calc_center_median()
        if ctr.z < Z_BUMPER and (ctr.y > lead or ctr.y < trail):
            f.material_index = SLOT['Trim Black']
    # ---- glass: windscreen with its frit, door glass in a black seal, the quarter light's bar
    area(WS_VIEW, windscreen_outline(), 'Glass', frame=0.035, frame_slot='Gloss Black')
    glass, bar, _ = cab_glass()
    area(SIDE, glass, 'Glass', frame=0.018)
    c.cut(SIDE, bar, closed=True)
    for f in c.inside(SIDE, bar):
        if f.material_index == SLOT['Glass']:
            f.material_index = SLOT['Trim Black']
    if S.WINDOWS:
        side_w, rear_w, _ = shuttle_windows()
        for o in side_w:
            area(SIDE, o, 'Glass', frame=0.018)
        for o in rear_w:
            area(REAR, o, 'Glass', frame=0.018)
    # ---- lamps and grille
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


def _islands(me):
    """The Livery faces by panel: rear doors (facing back), right side (x > 0), left side."""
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
    and v bottom to top as seen from outside facing it. Pieces of one panel (the shuttle's bands above and below
    the windows) share the band by their place on the body. Other faces get (0, 0). Returns each panel's real
    size [width, height] in metres, for the root's extras."""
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
    skip = tuple(S.NAME + s for s in ('_mirrors', '_plate'))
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
    parts = [shell] + cut_panels(shell)
    root['livery'] = map_livery(shell.data)
    _, _, y_glass = cab_glass()
    parts += detail.build_exterior(skin, y_glass - 0.03)
    parts += [detail.build_underside(), detail.build_cab(z_header() + 0.04)]
    wheels = [wheel.build_wheel(k, c, spec=detail.WHEEL_16, caliper_at=a) for k, c, a in (
        ('WheelFrontL', (-S.TRACK / 2, S.Y_FA, S.TYRE_R), 165), ('WheelFrontR', (S.TRACK / 2, S.Y_FA, S.TYRE_R), 165),
        ('WheelRearL', (-S.TRACK / 2, S.Y_RA, S.TYRE_R), 15), ('WheelRearR', (S.TRACK / 2, S.Y_RA, S.TYRE_R), 15))]
    for p in parts + wheels:
        p.parent = root
    bpy.context.view_layer.update()
    return root, measure(root, wheels)


def close_views():
    """Close-ups for this van (camera, target, lens), merged into studio.CLOSE: name them in --views."""
    fa, ra, h = S.Y_FA, S.Y_RA, S.HEIGHT
    return {
        'van_nose': ((-1.9, fa + 2.9, 1.5), (0.1, fa + 0.6, 0.95), 45),
        'van_cab': ((-3.0, fa + 0.9, 1.7), (-0.9, fa - 0.6, 1.55), 45),
        'van_arch': ((-2.7, ra + 1.1, 0.8), (-1.0, ra, 0.55), 50),
        'van_tail': ((-2.2, S.Y_TAIL - 3.0, h * 0.75), (0.0, S.Y_TAIL, h * 0.5), 45),
    }


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    variant, out, render, do_export, views = 'cargo-high', None, True, True, None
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
        i += 1
    stem = f'{S.NAME}-{variant}'
    out = os.path.abspath(out or os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'out', stem))
    os.makedirs(out, exist_ok=True)
    root, dims = build(variant)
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
        check_livery(bpy.data.objects[S.NAME + '_body'].data, st['extras'])
        print('contract OK, livery OK', st['extras']['livery'])


if __name__ == '__main__':
    main()
