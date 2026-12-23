"""export_game: the game files of a built car, for the engine's loader (src/world/VehicleModel.js).

  blender -b tools/blender/out/<car>/<car>.blend -P tools/blender/export_game.py [-- --car <type>] [--player]

<type> is the vehicle type the engine registers (loadVehicleModel(type)); without --car, the .blend's file name. One
Blender script may build several types (variants of one body): a .blend per variant, or one .blend holding several
root nodes, each named as its type; only the subtree of the root named <type> is exported (or the only root).
Writes samples/public/vehicles/<type>/:
  hero.glb  the car as modelled (the contract in tools/blender/README.md; at most 60,000 triangles)
  mid.glb   the car a driver sees past the nearest few, at most 16,000 triangles; still the four wheel nodes
  far.glb   the car beyond that, at most 1,500 triangles joined into ONE mesh (wheels included)
  --player  writes only player.glb: the .blend as modelled (a car built with its fine parts, pickup.py --player), at
            most export.PLAYER_MAX triangles; the engine draws it for the car the player drives (the desktop tier)
Each file keeps the root node and its extras (the measured L, W, H, WB, track, wheelR, ohF), so every level carries
the car's measurements. In hero.glb a rear wheel part identical to the front one on its side shares its mesh.

The lower levels are built, not only decimated (a plain collapse of the whole car dents the panels, leaves the wheels
out of round and tears the small parts):
  wheels    lib/wheel.py build_level: the hero's outline from its own numbers, round at every level
  shells    (the objects whose shut lines are grooves, lib/cut.py) the grooves are closed and welded, each material's
            sheet is collapsed on its own with left and right kept alike (at mid its open edges are pinned: outlines
            and lamp shapes stay where they are; at far the paint and a livery panel in it are one sheet, so no gap
            opens in the middle of a side), a point the collapse threw off the surface goes back onto it (onto),
            and every corner then takes the normal the hero's skin has a little
            way into its own triangle (take_normals; on mid's paint and at far the mean over BROAD round it): the
            panels shade as one surface. Rivets go
  mid       the shut lines between painted panels come back as dark ribbons just over the skin, `<car>_shut_lines`
            (the hero's own lines); a red lamp cover becomes the tail lamp itself (`Brakelight`; `Signallight` or
            `Reverselight` where such a part lies behind it); clear covers are left out (the engine leaves them out
            below the hero level) and the lamp units behind them stay; the cabin (objects named *interior*) becomes
            boxes for what shows through the windows (seat backs, headrests): `<car>_interior_mid`
  far       a red cover becomes the tail lamp with nothing behind it; a clear one takes its housing's colour and
            carries each head lamp and indicator behind it as a flat bright spot (`<car>_far_lamps`), so the lamps
            stay where the hero has them (a clear cover with no lamp behind: `Headlight Far`, `Reverselight Far`);
            glass and lenses get a backing (no light through a gap); the mirrors, the grille and a bumper become
            solids (a plate is brought out to its face); a dark block fills the body between the wheels; a plate
            is one quad; handles, wipers, aerials and the interior go
Other parts: at mid by their kind (MID below: the share of its triangles a part keeps), at far by the rules of
far_parts; the shells take what is left of the budget. Plates (the `License` material) are never collapsed; UV layers
survive (plates, a `Livery`, the wheels' atlas mapping).
Each file is checked as Blender wrote it, then meshopt-compressed in place by gltfpack (the `gltfpack` dev dependency,
GLTFPACK below): positions and UVs stay float, normals 8 bit (the engine packs them to 8 bit anyway), every node name,
material, extras and vertex attribute kept (-kv: gltfpack would drop the UVs of untextured materials, the plates' and
the livery's), no simplification. About a third of the plain size; three's MeshoptDecoder (VehicleModel.js) reads it.
tools/blender/level_views.py renders the levels this file makes from the views a driver has of another car.
"""
import os
import re
import subprocess
import sys

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import convex_hull_2d
from mathutils.interpolate import poly_3d_calc
from mathutils.kdtree import KDTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import export, wheel  # noqa: E402
from lib.cut import GROOVE  # noqa: E402

REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
GLTFPACK = ['node', os.environ.get('GLTFPACK') or os.path.join(REPO, 'node_modules', 'gltfpack', 'cli.js'),   # (GLTFPACK: its cli.js elsewhere)
            '-cc', '-kn', '-km', '-ke', '-kv', '-vpf', '-vtf']
SAME_SIZE = 0.012                        # m: how far the driven car's level may measure from the hero level
LEVELS = (('mid', 16000), ('far', 1500))
# the mid level: the share of its triangles a part keeps, by a word in its name (first match; 0: left out); the
# shells take the rest
MID = (('interior', 0), ('word', 0), ('tailgate', 0.25), ('glass', 0.3), ('headlamp', 0.6), ('taillamp', 1), ('fog', 0.5), ('marker', 1), ('lens', 1),
       ('grille', 0.42), ('mirror', 0.45), ('handle', 0.35), ('wiper', 0.5), ('plate', 1), ('underbody', 0.6), ('', 0.5))
# the far level (far_parts): what is left out whatever its size, and the size from which any other part stays
FAR_OUT = ('interior', 'underbody', 'plate_recess', 'plate_lamp', 'handle', 'wiper', 'aerial')
FAR_AREA, FAR_DENSITY = 0.6, 28                          # m2 of surface; triangles per m2 of it
FAR_LIFT = 0.025                                         # a far lamp spot over its cover, a plate over its place (m)
SHUT, SEAM, RIVET = 1, 3, 4              # lib/cut.py's groove values: the V grooves (a shut line, a panel seam); a rivet
LINES = {SHUT: 0.009, SEAM: 0.005}       # the width of the mid level's ribbon over each (m)
LINE_LIFT, LINE_STEP, LINE_ROOM = 0.004, 0.015, 700     # ribbons: over the skin, sampled every (m); triangles at most
PAINTED = ('Paint 1', 'Livery')
SMOOTH, OFF = 0.94, 0.57                 # take_normals: corners within 20 degrees (its cosine) are one smooth corner;
                                         # a normal more than 55 degrees off its own triangle is not taken;
FLAT = (0.05, 0.25)                      # a triangle of this area (m2) and more takes its own normal (in part, in full)
STRAY = 0.02                             # a collapsed point may stand this far off the surface it came from (m)
BROAD = (0.08, 0.2)                      # take_normals: the reach of a corner's mean normal (m), on the mid level's
                                         # painted sheets and on every far sheet


def meshes():
    return [o for o in bpy.context.scene.objects if o.type == 'MESH']


def tris(ob):
    me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    me.calc_loop_triangles()
    n = len(me.loop_triangles)
    ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh_clear()
    return n


def remove(ob):
    me = ob.data
    bpy.data.objects.remove(ob)
    if me and not me.users:
        bpy.data.meshes.remove(me)


def duplicate(ob, name):
    c = ob.copy()
    c.data = ob.data.copy()
    c.name = c.data.name = name
    bpy.context.scene.collection.objects.link(c)
    return c


def new_object(name, verts, faces, materials, slots, parent):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    for m in materials:
        me.materials.append(m)
    for p, s in zip(me.polygons, slots):
        p.material_index = s
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    ob.parent = parent
    return ob


def take_normals(ob, ref, broad=0.0):
    """Every corner of ob takes the normal that ref's surface has a little way into the corner's own face: the
    collapsed panels shade as the hero's do, and a crease stays a crease (taken at the corner itself, the normal
    would be that of whichever side happens to be nearest, and run across a large triangle as a dark wedge).
    broad (m; BROAD): a corner takes instead the mean normal of ref's faces within that distance that face its
    triangle's way (within 45 degrees): a collapsed sheet cannot follow a panel's pressings, a shut line or a plate
    recess, and the corner that lands on one would fold the panel's shading (an X across a van's side, a crease up its
    rear doors); the panel round it shades as one, a large triangle included (no FLAT rule)."""
    rme, me = ref.data, ob.data
    co = [v.co for v in rme.vertices]
    groove = rme.attributes.get(GROOVE)
    panel = [p.index for p in rme.polygons if not (groove and groove.data[p.index].value in LINES)]   # a closed groove's
    panel = panel or range(len(rme.polygons))            # floor is not the panel's surface where grooves meet
    bvh = BVHTree.FromPolygons(co, [rme.polygons[i].vertices[:] for i in panel])
    rn = [c.vector.copy() for c in rme.corner_normals]
    if broad:
        kd, fn = KDTree(len(panel)), [rme.polygons[i].normal * rme.polygons[i].area for i in panel]
        for k, i in enumerate(panel):
            kd.insert(rme.polygons[i].center, k)
        kd.balance()
    out, at = [None] * len(me.loops), {}
    for p in me.polygons:
        flat = 0 if broad else min(1.0, max(0.0, (p.area - FLAT[0]) / (FLAT[1] - FLAT[0])))  # a large triangle lies on
        for li in p.loop_indices:                        # a flat panel: an edge's rounding at one corner would shade
            vi = me.loops[li].vertex_index               # right across it
            n = Vector()
            if broad:
                n = sum((fn[k] for _, k, _ in kd.find_range(me.vertices[vi].co, broad)
                         if fn[k].dot(p.normal) > 0.7 * fn[k].length), Vector())
            if n.length > 1e-9:
                n.normalize()
            else:
                loc, _, i, _ = bvh.find_nearest(me.vertices[vi].co.lerp(p.center, 0.12))
                rp = rme.polygons[panel[i]]
                w = poly_3d_calc([co[k] for k in rp.vertices], loc)
                n = sum((rn[l] * wt for l, wt in zip(rp.loop_indices, w)), Vector()).normalized()
            if n.dot(p.normal) < OFF:                    # the triangle spans a step the hero has there
                n = p.normal.copy()
            out[li] = n.lerp(p.normal, flat).normalized() if flat else n
            at.setdefault(vi, []).append(li)
    for corners in at.values():                          # corners of one vertex that agree share one normal (and so
        groups = []                                      # one vertex in the file)
        for li in corners:
            g = next((g for g in groups if g[0].dot(out[li]) > SMOOTH), None)
            if g:
                g[0] = (g[0] * len(g[1]) + out[li]).normalized()
                g[1].append(li)
            else:
                groups.append([out[li].copy(), [li]])
        for n, lis in groups:
            for li in lis:
                out[li] = n
    me.normals_split_custom_set([n[:] for n in out])


def onto(ob, ref):
    """A collapse now and then throws a point off the surface (the corner of a van's bumper stood 14 cm out at mid):
    a point further than STRAY from ref's surface goes back onto it."""
    bvh = BVHTree.FromPolygons([v.co for v in ref.data.vertices], [p.vertices[:] for p in ref.data.polygons])
    for v in ob.data.vertices:
        loc, _, _, far = bvh.find_nearest(v.co)
        if loc is not None and far > STRAY:
            v.co = loc


def simplify(ob, ratio, ref=None, keep=None, mirrored=False, broad=0.0):
    """Collapse ob to `ratio` of its triangles (mirrored: left and right alike, for a mesh that is its own mirror
    image), put a point it threw off the surface back (onto), then give its corners the normals of `ref`
    (take_normals, with `broad`; the object itself as it was, unless given).
    keep: a vertex group; an edge between two of its vertices of weight 0 is never collapsed (pin_edges)."""
    own = ref is None
    if own:
        ref = duplicate(ob, ob.name + '.ref')
    if ratio < 0.999:
        mod = ob.modifiers.new('game_lod', 'DECIMATE')
        mod.decimate_type = 'COLLAPSE'
        mod.ratio = ratio
        mod.use_collapse_triangulate = True
        mod.use_symmetry = mirrored
        mod.symmetry_axis = 'X'
        if keep:
            mod.vertex_group, mod.vertex_group_factor = keep, 1e-6       # (a factor of 0 would switch the group off)
        bpy.context.view_layer.update()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        me.validate()
        old = ob.data
        ob.modifiers.clear()
        ob.data = me
        if not old.users:
            bpy.data.meshes.remove(old)
    if len(ref.data.polygons) and len(ob.data.polygons):
        onto(ob, ref)
        take_normals(ob, ref, broad)
    if own:
        remove(ref)
    return ob


def join(obs, name):
    """obs into the first of them."""
    target = obs[0]
    if len(obs) > 1:
        with bpy.context.temp_override(active_object=target, selected_editable_objects=obs, selected_objects=obs):
            bpy.ops.object.join()
    target.name = target.data.name = name
    return target


# ---------------------------------------------------------------- wheels
def share_wheels():
    """A rear wheel part identical to the front one on its side uses the front's mesh (stored once in the file)."""
    obs = {o.name: o for o in meshes()}
    for name, ob in obs.items():
        if not name.startswith('WheelRear'):
            continue
        twin = obs.get(name.replace('WheelRear', 'WheelFront', 1))
        if twin and twin.data is not ob.data and len(twin.data.vertices) == len(ob.data.vertices) and all(
                (a.co - b.co).length < 1e-6 for a, b in zip(twin.data.vertices, ob.data.vertices)):
            ob.data = twin.data


def wheel_roots():
    return [o for o in bpy.context.scene.objects if 'wheel' in o.keys()]


def level_wheels(level):
    """Every wheel at this level (lib/wheel.py); the far level leaves out the inner wheel of a dual pair."""
    for w in wheel_roots():
        if level == 'far' and w.name.endswith('_Inner'):
            for o in list(w.children):
                remove(o)
            bpy.data.objects.remove(w)
        else:
            wheel.build_level(w, level)
    bpy.context.view_layer.update()


# ---------------------------------------------------------------- shells
def shells():
    """The objects cut from a skin that still hold its grooves (glass and lamp covers split off one hold none)."""
    return [o for o in meshes() if GROOVE in o.data.attributes and any(d.value for d in o.data.attributes[GROOVE].data)]


def close_grooves(ob):
    """Lift the V grooves of a shell back into its surface and give their faces the material beside them: one smooth
    skin again, every other corner keeping its normal. Returns the grooves' centre lines between two painted panels
    as [(width, [(point, normal), ...]), ...] for shut_lines()."""
    me = ob.data
    names = [m.name if m else '' for m in me.materials]
    normals = [c.vector.copy() for c in me.corner_normals]
    bm = bmesh.new()
    bm.from_mesh(me)
    layer = bm.faces.layers.int.get(GROOVE)
    kept = [None if f[layer] in LINES else [normals[l.index] for l in f.loops] for f in bm.faces if f[layer] != RIVET]
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f[layer] == RIVET], context='FACES')    # (too small to see from here)
    groove = {f for f in bm.faces if f[layer] in LINES}
    inner = {v for f in groove for v in f.verts if all(g in groove for g in v.link_faces)}
    beside = {}
    for f in groove:
        for e in f.edges:
            for g in e.link_faces:
                if g not in groove:
                    beside[f] = g.material_index
    lines, panel = {}, dict(beside)
    for f in [f for f in groove if f not in beside]:     # the half of a groove along an opening: as its other half,
        for e in f.edges:                                # across the groove's middle (a groove between two openings
            if e.verts[0] in inner and e.verts[1] in inner:          # has no panel beside it and stays dark)
                for g in e.link_faces:
                    if g in panel:
                        beside[f] = panel[g]
    for e in bm.edges:
        if e.verts[0] in inner and e.verts[1] in inner and len(e.link_faces) == 2:
            a, b = (panel.get(f) for f in e.link_faces)
            if a is not None and b is not None and names[a].startswith(PAINTED) and names[b].startswith(PAINTED):
                lines.setdefault(e.link_faces[0][layer], []).append(e)
    todo = set(inner)
    for _ in range(3):                                   # where grooves meet, the middle is lifted after its arms
        moved = {}
        for v in todo:
            rim = [e.other_vert(v).co for e in v.link_edges if e.other_vert(v) not in todo]
            if rim:
                moved[v] = sum(rim, Vector()) / len(rim)
        for v, co in moved.items():
            v.co = co
        todo -= set(moved)
    for f in groove:
        f[layer] = 0
        if f in beside:
            f.material_index = beside[f]
    for e in bm.edges:
        e.smooth = True
    bm.normal_update()
    out = [(LINES[kind], [(v.co.copy(), v.normal.copy()) for v in chain]) for kind, edges in lines.items()
           for chain in _chains(edges)]
    bm.to_mesh(me)
    bm.free()
    me.normals_split_custom_set([(0.0, 0.0, 0.0) if kept[p.index] is None else kept[p.index][k][:]
                                 for p in me.polygons for k in range(p.loop_total)])
    return out


def _chains(edges):
    """Edges into polylines of vertices: from every end or junction along vertices of two edges; then the loops."""
    link = {}
    for e in edges:
        for v in e.verts:
            link.setdefault(v, []).append(e)
    left, out = set(edges), []

    def walk(v, e):
        chain = [v]
        while e in left:
            left.discard(e)
            v = e.other_vert(v)
            chain.append(v)
            nxt = [x for x in link[v] if x in left]
            if len(link[v]) != 2 or not nxt:
                break
            e = nxt[0]
        return chain
    for v, es in link.items():
        if len(es) != 2:
            for e in es:
                if e in left:
                    out.append(walk(v, e))
    while left:
        e = next(iter(left))
        out.append(walk(e.verts[0], e))
    return [c for c in out if len(c) > 1]


def _straighten(pts, tol):
    """Douglas-Peucker on a polyline of (point, ...) tuples."""
    if len(pts) < 3:
        return pts
    a, ab = pts[0][0], pts[-1][0] - pts[0][0]
    far, at = 0.0, 0
    for i in range(1, len(pts) - 1):
        p = pts[i][0] - a
        d = (p - ab * (p.dot(ab) / ab.length_squared)).length if ab.length_squared > 1e-12 else p.length
        if d > far:
            far, at = d, i
    if far <= tol:
        return [pts[0], pts[-1]]
    return _straighten(pts[:at + 1], tol)[:-1] + _straighten(pts[at:], tol)


def shut_lines(chains, skin, root):
    """Dark ribbons along the hero's shut lines, lying LINE_LIFT over `skin` (the collapsed shells) and following
    its facets; straightened as far as LINE_ROOM triangles need."""
    bvh = BVHTree.FromObject(skin, bpy.context.evaluated_depsgraph_get())
    laid = []
    for width, chain in chains:
        pts = []
        for (p, n), (q, m) in zip(chain, chain[1:]):     # the hero's line, sampled every LINE_STEP, dropped onto the skin
            steps = max(1, round((q - p).length / LINE_STEP))
            for k in range(steps):
                pts.append((p.lerp(q, k / steps), n.lerp(m, k / steps)))
        pts.append(chain[-1])
        line = []
        for p, n in pts:
            hit, hn = bvh.find_nearest(p, 0.06)[:2]
            if hit is None:
                hit, hn = p, n
            if hn.dot(n) < 0:
                hn = -hn
            line.append((hit + hn * LINE_LIFT, hn))
        if sum((b[0] - a[0]).length for a, b in zip(line, line[1:])) > 0.04:
            laid.append((width, line))
    for tol in (0.0015, 0.0022, 0.003, 0.0045, 0.007, 0.012):
        verts, faces = [], []
        for width, line in laid:
            line = _straighten(line, tol)
            base = len(verts)
            for i, (p, n) in enumerate(line):
                t = (line[min(i + 1, len(line) - 1)][0] - line[max(i - 1, 0)][0]).normalized()
                side = t.cross(n).normalized() * (width / 2)
                verts += [p - side, p + side]
            faces += [(base + 2 * i, base + 2 * i + 1, base + 2 * i + 3, base + 2 * i + 2) for i in range(len(line) - 1)]
        if 2 * len(faces) <= LINE_ROOM:
            break
    if not faces:
        return None
    ob = new_object(root.name + '_shut_lines', verts, faces, [bpy.data.materials['Trim Black']], [0] * len(faces), root)
    for p in ob.data.polygons:
        p.use_smooth = True
    return ob


def weld(ob):
    """Merge what a closed groove leaves on top of itself: a collapse stops at doubled vertices and empty faces."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005)
    bmesh.ops.dissolve_degenerate(bm, dist=0.0002, edges=bm.edges)
    bm.to_mesh(ob.data)
    bm.free()


def by_material(ob, alike=()):
    """One object per material of a shell, the shell itself the first; the materials named `alike...` stay one sheet."""
    sheet = [-1 if alike and m and m.name.startswith(alike) else i for i, m in enumerate(ob.data.materials)]
    used = sorted({sheet[p.material_index] for p in ob.data.polygons})
    parts = [ob] + [duplicate(ob, f'{ob.name}.{i}') for i in used[1:]]
    for part, index in zip(parts, used):
        bm = bmesh.new()
        bm.from_mesh(part.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if sheet[f.material_index] != index], context='FACES')
        bm.to_mesh(part.data)
        bm.free()
    return parts


def pin_edges(ob):
    """A vertex group `pin` for simplify(keep=): weight 0 on the vertices of ob's open edges (its outline stays as
    it is, so it still meets the piece or the sheet next to it), 1 on the others."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    edge = [v.index for v in bm.verts if any(len(e.link_faces) == 1 for e in v.link_edges)]
    count = len(bm.verts)
    bm.free()
    group = ob.vertex_groups.get('pin') or ob.vertex_groups.new(name='pin')
    group.add(range(count), 1.0, 'REPLACE')
    group.add(edge, 0.0, 'REPLACE')
    return 'pin'


def level_shells(skins, budget, pin):
    """The body of a lower level: the shells collapsed to `budget` triangles in all, each material on its own (a
    collapse lets one material run into the next). pin: every piece keeps its outline exactly (the mid level: no
    gap opens beside it); without, the outline is simplified with the rest, and the paint and a livery panel in it
    are one sheet (a gap would open between them in the middle of a side). Returns the shut lines (close_grooves)."""
    chains, parts, alike = [], [], () if pin else PAINTED
    for ob in skins:
        name = ob.name
        chains += close_grooves(ob)
        refs = by_material(duplicate(ob, name + '.ref'), alike)      # (a corner takes its normal from its own
        weld(ob)                                         # material's faces: the nearest face of another may be a step's wall)
        parts.append((name, refs, by_material(ob, alike)))
    for _ in range(5):                                   # a collapse can stop short of its share (edges it must keep)
        total = sum(tris(p) for _, _, pieces in parts for p in pieces)
        if total <= budget:
            break
        for name, refs, pieces in parts:
            for p, ref in zip(pieces, refs):
                painted = p.data.polygons and p.data.materials[p.data.polygons[0].material_index].name.startswith(PAINTED)
                simplify(p, max(0.97 * budget / total, min(1.0, 8 / max(1, tris(p)))), ref, pin and pin_edges(p), True,
                         BROAD[1] if not pin else BROAD[0] if painted else 0)
    if os.environ.get('EXPORT_PARTS'):
        print('pieces', [(p.name, tris(p)) for _, _, pieces in parts for p in pieces])
    for name, refs, pieces in parts:
        for ref in refs:
            remove(ref)
        join(pieces, name)
    return chains


# ---------------------------------------------------------------- small parts
def far_lamp(name, mean=None):
    """A far-level material: a lamp's grey, or the area-weighted mean of faces [(material, area)] (colour, metal)."""
    m = bpy.data.materials.get(name)
    if m is None:
        m = bpy.data.materials.new(name)
        b = m.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (0.50, 0.52, 0.55, 1)
        b.inputs['Roughness'].default_value = 0.25
    if mean:
        total = sum(a for k, a in mean if k)
        look = [(k.node_tree.nodes['Principled BSDF'].inputs, a / total) for k, a in mean if k]
        b = m.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (*sum((Vector(i['Base Color'].default_value[:3]) * w for i, w in look),
                                                     Vector((0, 0, 0))), 1)
        b.inputs['Metallic'].default_value = sum(i['Metallic'].default_value * w for i, w in look)
    return m


def lamp_covers():
    """(object, slot, red) of every lamp cover: transparent, not glass; red by the loader's own rule."""
    out = []
    for ob in meshes():
        for i, m in enumerate(ob.data.materials):
            b = m.node_tree.nodes.get('Principled BSDF') if m and m.node_tree else None
            if b and b.inputs['Alpha'].default_value < 0.999 and 'Glass' not in m.name:
                c = b.inputs['Base Color'].default_value
                out.append((ob, i, c[0] > 4 * c[1] and c[0] > 0.05))
    return out


def _world_bvh(obs, slots=None):
    """A BVH of objects' faces in world space (only those of the given material slots: {object: [slot]}), and each
    face's (object, material name)."""
    verts, faces, tags = [], [], []
    for ob in obs:
        base = len(verts)
        verts += [ob.matrix_world @ v.co for v in ob.data.vertices]
        for p in ob.data.polygons:
            if slots is None or p.material_index in slots[ob]:
                faces.append([base + i for i in p.vertices])
                m = ob.data.materials[p.material_index]
                tags.append((ob, m.name if m else ''))
    return (BVHTree.FromPolygons(verts, faces) if faces else None), tags


def clear_covers_out():
    """The mid level: the clear lamp covers are left out (the loader leaves them out; the lamp behind shows)."""
    for ob, slot, red in lamp_covers():
        if red:
            continue
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index == slot], context='FACES')
        left = len(bm.faces)
        bm.to_mesh(ob.data)
        bm.free()
        if not left:
            remove(ob)


def _slot(ob, name):
    """The slot of material `name` on ob (added if it has none)."""
    if name not in ob.data.materials:
        ob.data.materials.append(bpy.data.materials[name])
    return list(ob.data.materials.keys()).index(name)


def red_covers_as_lamps(names=('Signallight', 'Reverselight')):
    """The mid level: below the hero level a red cover is the tail lamp itself (the loader draws it opaque): its
    faces take the material `Brakelight`, those over an indicator or a reversing lamp that lamp's own (the lamp keeps
    its amber and white areas), and what the cover hides is left out (a collapsed edge would let it through)."""
    red = {}
    for ob, slot, is_red in lamp_covers():
        if is_red:
            red.setdefault(ob, []).append(slot)
    if not red:
        return
    lamps = [o for o in meshes() if o not in red and any(m and m.name.startswith(names) for m in o.data.materials)]
    inside, tags = _world_bvh(lamps)
    cover, _ = _world_bvh(list(red), red)
    for ob, slots in red.items():
        for p in ob.data.polygons:
            if p.material_index not in slots:
                continue
            at, n = ob.matrix_world @ p.center, (ob.matrix_world.to_3x3() @ p.normal).normalized()
            hits = [h for h in (inside.ray_cast(at + d * 0.004, -d, 0.15) for d in (n, -n)) if h[0] is not None] if inside else []
            name = tags[min(hits, key=lambda h: h[3])[2]][1] if hits else ''
            p.material_index = _slot(ob, name if name.startswith(names) else 'Brakelight')
    for ob in [o for o in meshes() if o not in red and 'lamp' in o.name.lower()]:
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        hidden = []
        for f in bm.faces:
            at = ob.matrix_world @ f.calc_center_median()
            loc, n, _, dist = cover.find_nearest(at, 0.2)
            if loc is not None and abs((at - loc).dot(n)) > 0.6 * dist and dist > 0.001:      # behind it, not beside it
                hidden.append(f)
        bmesh.ops.delete(bm, geom=hidden, context='FACES')
        left = len(bm.faces)
        bm.to_mesh(ob.data)
        bm.free()
        if not left:
            remove(ob)


def _spot(points, cover):
    """A lamp flattened onto its cover: the outline of its points dropped onto the cover, at most 8 corners, lifted
    FAR_LIFT off it (the far level is drawn from 50 m: nearer the cover it would flicker in the depth buffer)."""
    on = [cover.find_nearest(p)[:2] for p in points]
    n = sum((d for _, d in on), Vector()).normalized()
    u = n.orthogonal().normalized()
    v = n.cross(u)
    ring = [on[i][0] + n * FAR_LIFT for i in convex_hull_2d([Vector((loc.dot(u), loc.dot(v))) for loc, _ in on])]
    while len(ring) > 8:                                 # the corner that shapes the outline least goes
        ring.pop(min(range(len(ring)),
                     key=lambda i: (ring[i - 1] - ring[i]).cross(ring[(i + 1) % len(ring)] - ring[i]).length))
    return ring


def far_covers(root):
    """The far level: every lamp cover is its lamp unit, with nothing behind it. A red one is the tail lamp
    (`Brakelight`, an indicator in it an amber spot). A clear one takes the colour of the housing behind it and carries each head lamp and indicator in
    it as a flat spot of that lamp's material (`<car>_far_lamps`), so the unit is dark with bright lamps where the
    hero's is; a clear cover with no lamp behind it is the lamp itself (`Headlight Far`, at the back
    `Reverselight Far`)."""
    slots = {}
    for ob, slot, red in lamp_covers():
        slots.setdefault(ob, {})[slot] = red
    cover, tags = _world_bvh(list(slots), slots)
    inside = [o for o in meshes() if cover and o not in slots and 'lamp' in o.name.lower()]
    spots, shade = {}, {}                                # cover object: [(ring, material)]; [(material, area)]
    for ob in inside:
        me = ob.data
        world = [ob.matrix_world @ v.co for v in me.vertices]
        for island in _islands(me):
            lit = {}
            for i in island:
                poly = me.polygons[i]
                hit = cover.find_nearest(ob.matrix_world @ poly.center, 0.2)
                m = me.materials[poly.material_index]
                if hit[0] is None or not m:
                    continue
                at = tags[hit[2]][0]
                if m.name.startswith(('Headlight', 'Signallight')):
                    lit.setdefault((at, m), set()).update(poly.vertices)
                else:
                    shade.setdefault(at, []).append((m, poly.area))
            for (at, m), vs in lit.items():
                ring = _spot([world[v] for v in vs], cover) if len(vs) > 2 else []
                if len(ring) > 2:
                    spots.setdefault(at, []).append((ring, m))
    verts, faces, mats = [], [], []
    for ob, of in slots.items():
        front = sum((ob.matrix_world @ v.co for v in ob.data.vertices), Vector()).y > 0
        for slot, red in of.items():
            lamps = [(ring, m) for ring, m in spots.pop(ob, []) if not red or m.name.startswith('Signallight')]
            if red:                                      # (its indicator stays amber on it)
                ob.data.materials[slot] = bpy.data.materials['Brakelight']
            elif lamps and ob in shade:
                ob.data.materials[slot] = far_lamp('Lamp Housing Far ' + ob.name, shade[ob])
            else:
                lamps = []
                ob.data.materials[slot] = far_lamp('Headlight Far' if front else 'Reverselight Far')
            for ring, lamp in lamps:
                faces.append(list(range(len(verts), len(verts) + len(ring))))
                verts += ring
                mats.append(lamp)
    if faces:
        used = list(dict.fromkeys(mats))
        new_object(root.name + '_far_lamps', verts, faces, used, [used.index(m) for m in mats], root)
    for ob in inside:
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        near = [f for f in bm.faces if cover.find_nearest(ob.matrix_world @ f.calc_center_median(), 0.2)[0] is not None]
        bmesh.ops.delete(bm, geom=near, context='FACES')
        left = len(bm.faces)
        bm.to_mesh(ob.data)
        bm.free()
        if not left:
            remove(ob)


def cabin_boxes(root):
    """The mid level's cabin: every separate piece of the *interior* objects that reaches above the lowest window
    edge, and is not the cabin's own lining, as the box around it (free to lean, as seat backs do)."""
    glass = [o for o in meshes() if 'glass' in o.name.lower()]
    sill = min(((o.matrix_world @ Vector(c)).z for o in glass for c in o.bound_box), default=0.8)
    verts, faces, slots, mats = [], [], [], []
    inside = [o for o in meshes() if 'interior' in o.name.lower()]
    for ob in inside:
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        bm.transform(ob.matrix_world)
        seen = set()
        for f0 in bm.faces:
            if f0 in seen:
                continue
            island, stack = [], [f0]
            seen.add(f0)
            while stack:
                f = stack.pop()
                island.append(f)
                for v in f.verts:
                    for g in v.link_faces:
                        if g not in seen:
                            seen.add(g)
                            stack.append(g)
            pts = list({v for f in island for v in f.verts})
            lo = Vector([min(v.co[i] for v in pts) for i in range(3)])
            hi = Vector([max(v.co[i] for v in pts) for i in range(3)])
            size = hi - lo
            if hi.z < sill + 0.04 or size.y > 1.3 or size.length < 0.25 or min(size) < 0.03:
                continue
            box = _lean_box(pts, max(lo.z, sill - 0.15))
            if not box:
                continue
            m = ob.data.materials[island[0].material_index]
            if m not in mats:
                mats.append(m)
            base = len(verts)
            verts += box
            faces += [tuple(base + i for i in q) for q in
                      ((0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5))]
            slots += [mats.index(m)] * 6
        bm.free()
    for ob in inside:
        remove(ob)
    if not faces:
        return None
    ob = new_object(root.name + '_interior_mid', verts, faces, mats, slots, root)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(ob.data)
    bm.free()
    return ob


def _lean_box(pts, floor):
    """The box around points, free to lean about X (along the points' spread in the y-z plane), cut off below
    `floor`. Eight corners: x low then high, each (a low b low, a low b high, a high b low, a high b high)."""
    import numpy as np
    yz = np.array([(v.co.y, v.co.z) for v in pts])
    c = yz.mean(axis=0)
    w, e = np.linalg.eigh(np.cov((yz - c).T))
    ax = e[:, int(np.argmax(w))]
    if abs(ax[1]) < abs(ax[0]):                    # lying flat (a dashboard, a shelf): no lean
        ax = np.array((1.0, 0.0))
    if ax[1] < 0:
        ax = -ax
    nx = np.array((ax[1], -ax[0]))
    a, b = (yz - c) @ ax, (yz - c) @ nx
    a0, a1, b0, b1 = a.min(), a.max(), b.min(), b.max()
    if ax[1] > 0.5:                                # an upright piece: from the window's edge up, not from the floor
        a0 = max(a0, (floor - c[1]) / ax[1])
        if a1 - a0 < 0.05:
            return None
    out = []
    for x in (min(v.co.x for v in pts), max(v.co.x for v in pts)):
        for aa in (a0, a1):
            for bb in (b0, b1):
                y, z = c + ax * aa + nx * bb
                out.append(Vector((x, y, z)))
    return out


def far_backing(ob, grow, sink):
    """A sheet cut from the skin (a window, a lamp cover) as the far level has it: each separate piece `grow` (m)
    larger all round and `sink` behind the skin, so the opening the collapsed body leaves frames it and no gap shows."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.normal_update()
    seen = set()
    for v0 in bm.verts:
        if v0 in seen:
            continue
        island, stack = [], [v0]
        seen.add(v0)
        while stack:
            v = stack.pop()
            island.append(v)
            for e in v.link_edges:
                w = e.other_vert(v)
                if w not in seen:
                    seen.add(w)
                    stack.append(w)
        c = sum((v.co for v in island), Vector()) / len(island)
        n = sum((f.normal * f.calc_area() for f in {f for v in island for f in v.link_faces}), Vector()).normalized()
        for v in island:
            v.co += (v.co - c).normalized() * grow - n * sink
    bm.to_mesh(ob.data)
    bm.free()


def far_mirrors(root):
    """The door mirrors as a hull each (the housing, not its foot), in the material most of the mirror has."""
    for ob in [o for o in meshes() if 'mirror' in o.name.lower()]:
        area = {}
        for p in ob.data.polygons:
            area[p.material_index] = area.get(p.material_index, 0) + p.area
        mat = ob.data.materials[max(area, key=area.get)]
        name, sides = ob.name, []
        for sgn in (-1, 1):
            pts = [ob.matrix_world @ v.co for v in ob.data.vertices if v.co.x * sgn > 0]
            if pts:
                z0, z1 = min(p.z for p in pts), max(p.z for p in pts)
                sides.append([p for p in pts if p.z > z0 + (z1 - z0) * 0.25])
        remove(ob)
        if sides:
            join([hull(pts, name, mat, root, 14) for pts in sides], name)


def far_block(root, skins):
    """A dark block inside the body between the wheels, from under the sills up to just below the tyres' tops: at
    the far level nothing shows through the arches or under the car."""
    ws = [o for o in bpy.context.scene.objects if re.match(r'Wheel(Front|Rear)[LR]$', o.name)]
    ys = [o.matrix_world.translation.y for o in ws]
    r = max(o.matrix_world.translation.z for o in ws)
    x = min(abs(o.matrix_world.translation.x) for o in ws) - 0.2
    lo = min((o.matrix_world @ Vector(c)).z for o in skins for c in o.bound_box)
    z0, z1, y0, y1 = lo + 0.03, 2 * r - 0.05, min(ys) - r, max(ys) + r
    v = [(-x, y0, z0), (x, y0, z0), (x, y1, z0), (-x, y1, z0), (-x, y0, z1), (x, y0, z1), (x, y1, z1), (-x, y1, z1)]
    f = [(0, 3, 2, 1), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    dark = bpy.data.materials.get('Underbody') or bpy.data.materials['Trim Black']
    return new_object(root.name + '_block', v, f, [dark], [0] * len(f), root)


def far_bumpers(root, skins):
    """A black band of the skin right across an end of the car, below the tyres' tops (a bumper that is skin, not a
    part), becomes one solid, `<car>_far_bumper`: collapsed with the skin its lower edge runs up into the body. The band
    is what is black in every sixteenth of the width, up to the height where the lowest of them ends."""
    ws = [o.matrix_world.translation for o in bpy.context.scene.objects if re.match(r'Wheel(Front|Rear)[LR]$', o.name)]
    r, ahead, behind = max(w.z for w in ws), max(w.y for w in ws), min(w.y for w in ws)
    for ob in skins:
        black = ob.data.materials.find('Trim Black')
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        groove = bm.faces.layers.int.get(GROOVE)
        at = {v: ob.matrix_world @ v.co for v in bm.verts}
        half = max(abs(p.x) for p in at.values())
        for end in (lambda y: y > ahead + r, lambda y: y < behind - r):
            faces = [f for f in bm.faces if f.material_index == black and not (groove and f[groove] in LINES)
                     and all(end(at[v].y) and at[v].z < 2 * r for v in f.verts)]
            top = {}
            for f in faces:                              # (a wide flat face has no corner in the sixteenths it spans)
                ks = [int((at[v].x / half + 1) * 7.999) for v in f.verts]
                for k in range(min(ks), max(ks) + 1):
                    top[k] = max(top.get(k, 0.0), max(at[v].z for v in f.verts))
            if not all(k in top for k in range(1, 15)):
                continue
            cut = min(top[k] for k in range(1, 15)) + 0.01
            band = [f for f in faces if all(at[v].z <= cut for v in f.verts)]
            if sum(f.calc_area() for f in band) < 0.25:
                continue
            hull([at[v] for v in {v for f in band for v in f.verts}], root.name + '_far_bumper',
                 ob.data.materials[black], root, 40)
            bmesh.ops.delete(bm, geom=band, context='FACES')
        bm.to_mesh(ob.data)
        bm.free()


def mid_parts(skins):
    """The mid level's parts beside the shells and the wheels: collapsed or left out by MID's shares; each keeps its
    open edges exactly (as the shells' pieces do, level_shells: a window still fills its opening, a tailgate its gap)."""
    wheels = {c for w in bpy.context.scene.objects if re.match(r'Wheel(Front|Rear)[LR]$', w.name)
              for c in w.children_recursive}
    for ob in [o for o in meshes() if o not in wheels and o not in skins]:
        if any(m and m.name == 'License' for m in ob.data.materials) or ob.name.endswith(('_interior_mid', '_block')):
            continue
        k = next(k for word, k in MID if word in ob.name.lower())
        if k <= 0:
            remove(ob)
        elif k < 0.999:
            simplify(ob, max(k, min(1.0, 12 / max(1, tris(ob)))), keep=pin_edges(ob))


def hull(points, name, material, parent, room):
    """The convex hull of points as an object of at most about `room` triangles."""
    bm = bmesh.new()
    for p in points:
        bm.verts.new(p)
    out = bmesh.ops.convex_hull(bm, input=bm.verts)
    bmesh.ops.delete(bm, geom=list({v for v in out['geom_interior'] + out['geom_unused']
                                    if isinstance(v, bmesh.types.BMVert)}), context='VERTS')
    bmesh.ops.triangulate(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(material)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    ob.parent = parent
    for p in me.polygons:
        p.use_smooth = False
    if len(me.polygons) > room:
        mod = ob.modifiers.new('game_lod', 'DECIMATE')
        mod.ratio = room / len(me.polygons)
        bpy.context.view_layer.update()
        ob.data = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        ob.modifiers.clear()
        bpy.data.meshes.remove(me)
    return ob


def _islands(me):
    """The connected pieces of a mesh as lists of polygon indices."""
    of = {}
    for p in me.polygons:
        for v in p.vertices:
            of.setdefault(v, []).append(p.index)
    seen, out = set(), []
    for p in me.polygons:
        if p.index in seen:
            continue
        island, stack = [], [p.index]
        seen.add(p.index)
        while stack:
            i = stack.pop()
            island.append(i)
            for v in me.polygons[i].vertices:
                for j in of[v]:
                    if j not in seen:
                        seen.add(j)
                        stack.append(j)
        out.append(island)
    return out


def far_plate(ob, root):
    """A number plate as one rectangle: the four corners of its UVs, FAR_LIFT off its place (clear of a bumper that is
    a hull at this level)."""
    me = ob.data
    uv = me.uv_layers.active.data
    loops = [(uv[li].uv.copy(), me.vertices[me.loops[li].vertex_index].co.copy()) for p in me.polygons for li in p.loop_indices]
    corners = [min(loops, key=lambda l: (l[0] - Vector(c)).length) for c in ((0, 0), (1, 0), (1, 1), (0, 1))]
    n = sum((p.normal * p.area for p in me.polygons), Vector())
    if (corners[1][1] - corners[0][1]).cross(corners[2][1] - corners[0][1]).dot(n) < 0:
        corners.reverse()
    name, world, mat = ob.name, ob.matrix_world.copy(), me.materials[0]
    out = (world.to_3x3() @ n).normalized() * FAR_LIFT
    remove(ob)
    new = new_object(name, [world @ c[1] + out for c in corners], [(0, 1, 2, 3)], [mat], [0], root)
    layer = new.data.uv_layers.new(name='UVMap')
    for i, c in enumerate(corners):
        layer.data[i].uv = c[0]
    return new


def far_parts(root, skins, room):
    """The far level's parts beside the shells and the wheels: a plate as one rectangle, a grille or a bumper as the
    solid round it in its mean colour, a lamp unit that has no cover as a solid in its lamp's material for each of its lamps,
    the mirrors as they are (far_mirrors); of the rest (windows and lamp covers among it) what has FAR_AREA of surface stays,
    collapsed to FAR_DENSITY, or to less where that comes to more than `room` triangles in all."""
    lamp = ('Headlight', 'Brakelight', 'Signallight')
    wheels = {c for w in bpy.context.scene.objects if re.match(r'Wheel(Front|Rear)[LR]$', w.name)
              for c in w.children_recursive}
    sized, plates, solids = [], [], [o for o in meshes() if '_far_bumper' in o.name]
    for ob in [o for o in meshes() if o not in wheels and o not in skins and not o.name.endswith('_block')]:
        n, me = ob.name.lower(), ob.data
        world = [ob.matrix_world @ v.co for v in me.vertices]
        area = {}
        for p in me.polygons:
            area[p.material_index] = area.get(p.material_index, 0) + p.area
        if any(m and m.name == 'License' for m in me.materials):
            plates.append(far_plate(ob, root))
        elif any(w in n for w in FAR_OUT):
            remove(ob)
        elif 'mirror' in n or '_far_' in n:              # (made for this level already)
            continue
        elif n.startswith('pickup_bumper_'):
            # Keep the painted bar separate from the skirt. A single averaged hull lost the body colour.
            paint = next(m for m in me.materials if m and m.name.startswith('Paint 1'))
            trim = next(m for m in me.materials if m and m.name.startswith('Trim Black'))
            bar = sorted({v for f in me.polygons if me.materials[f.material_index] == paint for v in f.vertices})
            skirt = [v for v in world if v.z <= (0.615 if 'rear' in n else 0.505)]
            solids.append(hull([world[v] for v in bar], ob.name + '_paint', paint, root, 26))
            solids.append(hull(skirt, ob.name + '_skirt', trim, root, 14))
            remove(ob)
        elif 'grille' in n or 'bumper' in n:             # (bright bars over black read as their mean from afar; a
            mean = far_lamp('Far ' + ob.name, [(me.materials[i], a) for i, a in area.items()])
            solids.append(hull(world, ob.name, mean, root, 28 if 'grille' in n else 40))    # bumper collapsed to its
            remove(ob)                                                                      # share is shards)
        elif 'lamp' in n or 'marker' in n:
            for k, island in enumerate(_islands(me)):
                lit = {}
                for i in island:
                    m = me.materials[me.polygons[i].material_index]
                    if m and m.name.startswith(lamp):
                        lit[m] = lit.get(m, 0) + me.polygons[i].area
                if lit:
                    hull([world[v] for v in {v for i in island for v in me.polygons[i].vertices}], f'{ob.name}.{k}',
                         max(lit, key=lit.get), root, 12)
            remove(ob)
        elif 'lens' in n:
            sized.append((ob, max(12, 0.1 * tris(ob))))
        elif sum(area.values()) < FAR_AREA and 'glass' not in n:
            remove(ob)
        else:
            sized.append((ob, max(12, sum(area.values()) * FAR_DENSITY)))
    solid, _ = _world_bvh(solids)
    for plate in plates if solid else ():                # a plate sunk in a hull comes out to the hull's face
        face = plate.data.polygons[0]
        deep = solid.ray_cast(plate.matrix_world @ face.center, face.normal, 0.4)[3]
        if deep:
            for v in plate.data.vertices:
                v.co += face.normal * (deep + FAR_LIFT)
    less = min(1.0, room / max(1, sum(k for _, k in sized)))
    for ob, k in sized:
        n = ob.name.lower()
        simplify(ob, min(1.0, max(12, k * less) / max(1, tris(ob))))
        if 'glass' in n or 'lens' in n:
            far_backing(ob, *((0.015, 0.012) if 'glass' in n else (0.02, 0.02)))


# ---------------------------------------------------------------- the levels
def parts():
    """Print where the level's triangles are (EXPORT_PARTS=1)."""
    if os.environ.get('EXPORT_PARTS'):
        print('parts', ', '.join(f'{o.name} {tris(o)}' for o in sorted(meshes(), key=tris, reverse=True)))


def build_mid(root):
    """The mid level of the open, isolated car."""
    skins = shells()
    level_wheels('mid')
    clear_covers_out()
    red_covers_as_lamps()
    cabin_boxes(root)
    mid_parts(skins)
    rest = sum(tris(o) for o in meshes() if o not in skins)
    chains = level_shells(skins, dict(LEVELS)['mid'] - rest - LINE_ROOM - 100, True)
    skin = join([duplicate(o, o.name + '.skin') for o in skins], 'skin')
    shut_lines(chains, skin, root)
    remove(skin)
    share_wheels()
    parts()
    return sum(tris(o) for o in meshes())


def build_far(root):
    """The far level of the open, isolated car: one mesh."""
    skins = shells()
    level_wheels('far')
    far_covers(root)
    far_block(root, skins)
    far_mirrors(root)
    far_bumpers(root, skins)
    budget = dict(LEVELS)['far']
    far_parts(root, skins, 0.32 * (budget - sum(tris(o) for o in meshes() if 'Wheel' in o.name)))
    rest = sum(tris(o) for o in meshes() if o not in skins)
    level_shells(skins, budget - rest - 30, False)
    parts()
    join_all(root)
    return sum(tris(o) for o in meshes())


def join_all(root):
    """Every mesh into one object under the root (world positions kept); the wheel empties go."""
    obs = meshes()
    target = max(obs, key=tris)
    with bpy.context.temp_override(active_object=target, selected_editable_objects=obs, selected_objects=obs):
        bpy.ops.object.join()
    mw = target.matrix_world.copy()
    target.parent = root
    target.matrix_world = mw
    target.name = root.name + '_far'
    for ob in [o for o in bpy.context.scene.objects if o.type == 'EMPTY' and o is not root]:
        bpy.data.objects.remove(ob)


def isolate(car):
    """Keep only the root of this type and its subtree; returns the root."""
    roots = [o for o in bpy.context.scene.objects if o.parent is None and 'WB' in o.keys()]
    root = next((o for o in roots if o.name == car), roots[0] if len(roots) == 1 else None)
    if root is None:
        raise SystemExit(f'export_game: no root named {car} among {[o.name for o in roots]}')
    keep = {root, *root.children_recursive}
    for ob in [o for o in bpy.context.scene.objects if o not in keep]:
        bpy.data.objects.remove(ob)
    return root


def pickup_finishes(ob, level):
    """Use existing finishes for small fittings at the lighter levels. Keep full position precision:
    a mobile player still sees the seams at arm's length. At distance a single metallic silver and
    one black also suffice for the hand-sized parts. Lamps and the vehicle paint keep their slots."""
    if level == 'player.glb':
        return
    same = {'Rubber': 'Trim Black', 'Bore': 'Trim Black', 'Tyre': 'Trim Black', 'Prism': 'Alloy',
            'Rim Dark': 'Graphite', 'Underbody': 'Trim Black'}
    if level == 'far.glb':
        same.update({'Alloy': 'Rim', 'Prism': 'Rim', 'Copper': 'Chrome', 'Graphite': 'Trim Black',
                     'Gloss Black': 'Trim Black', 'Rim Dark': 'Trim Black'})
    mats = {m.name: i for i, m in enumerate(ob.data.materials) if m}
    remap = {mats[a]: mats[b] for a, b in same.items() if a in mats and b in mats}
    for face in ob.data.polygons:
        if face.material_index in remap:
            face.material_index = remap[face.material_index]


def write(path):
    """Export the scene (a wheel's build notes are not for the file). Keep the pickup's small fittings editable
    until now. Join its rigid body by material for export: fewer glTF primitives and accessors on every level.
    Leave the cabin, the moving wheels, and the plates with their own UVs separate for VehicleModel."""
    body = [o for o in meshes() if o.parent and o.parent.name == 'pickup' and
            'interior' not in o.name.lower() and not o.data.uv_layers]
    if len(body) > 1:
        body = [join(sorted(body, key=tris, reverse=True), 'pickup_shell')]
    if os.path.basename(path) == 'far.glb':
        # Far is already one mesh and includes the plates' UVs.
        for ob in meshes():
            if ob.name == 'pickup_far':
                pickup_finishes(ob, 'far.glb')
    elif body:
        pickup_finishes(body[0], os.path.basename(path))
    for w in wheel_roots():
        del w['wheel']
    return export.export_glb(path)


def compress(path):
    """Meshopt-compress a .glb in place (GLTFPACK); returns its size before."""
    before = os.path.getsize(path)
    subprocess.run(GLTFPACK + ['-i', path, '-o', path], check=True)
    return before


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    blend = bpy.data.filepath
    car = argv[argv.index('--car') + 1] if '--car' in argv else os.path.splitext(os.path.basename(blend))[0]
    out = os.path.join(REPO, 'samples', 'public', 'vehicles', car)
    os.makedirs(out, exist_ok=True)
    isolate(car)
    share_wheels()
    if '--player' in argv:
        path = write(os.path.join(out, 'player.glb'))
        export.check_contract(path, tri_max=export.PLAYER_MAX)
        size, hero = (export.read_glb(os.path.join(out, f))['root_extras'] for f in ('player.glb', 'hero.glb'))
        off = {k: (size[k], hero[k]) for k in export.EXTRAS if abs(size[k] - hero[k]) > SAME_SIZE}
        assert not off, f'player.glb does not measure as hero.glb does (player, hero): {off}'
        print(f'{car} player: {export.read_glb(path)["triangles"]} triangles, {compress(path)} bytes plain, '
              f'{os.path.getsize(path)} compressed')
        return
    hero = write(os.path.join(out, 'hero.glb'))
    export.check_contract(hero)
    report = {'hero': (export.read_glb(hero)['triangles'], compress(hero))}
    for level, budget in LEVELS:
        bpy.ops.wm.open_mainfile(filepath=blend)
        root = isolate(car)
        build_far(root) if level == 'far' else build_mid(root)
        path = write(os.path.join(out, level + '.glb'))
        g = export.read_glb(path)
        assert g['triangles'] <= budget, f'{level}: {g["triangles"]} triangles, budget {budget}'
        assert all(k in g['root_extras'] for k in export.EXTRAS), f'{level}: root extras lost'
        if level == 'mid':
            export.check_contract(path, tri_min=0, tri_max=budget)
        else:
            assert len(g['mesh_nodes']) == 1, f'far: {len(g["mesh_nodes"])} meshes, expected one'
        report[level] = (g['triangles'], compress(path))
    total = sum(b for _, b in report.values())
    packed = sum(os.path.getsize(os.path.join(out, k + '.glb')) for k in report)
    for k, (t, b) in report.items():
        print(f'{car} {k}: {t} triangles, {b} bytes plain, {os.path.getsize(os.path.join(out, k + ".glb"))} compressed')
    print(f'{car}: {total} bytes plain, {packed} compressed -> {out}')


if __name__ == '__main__':
    main()
