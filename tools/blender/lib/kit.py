"""Small mesh helpers shared by the car scripts: materials, primitives, joining, and dropping points onto a skin.

materials(spec)            Principled materials from a table (glTF-exportable settings only); fills kit.M by name;
                           `tile=(t, per)` goes into the material's extras (src/world/VehicleModel.js maps the part
                           with tile t of the engine's vehicle atlas, per times a metre)
mesh(name, verts, faces, material)  an object from raw data
box, sweep                 primitives: a box; a cross-section swept along a path
join(objects, name)        one object from several; mirror_x(object) its mirror image; recalc, sharp_by_angle
Skin(object)               a ray-cast view of a finished surface: skin.drop(view, u, v, lift) -> point, normal
FINE, fine(a, b)           the level being built: a car script's --player sets FINE (the car the player drives, with its
                           small parts and finer rounds); fine(a, b) is a there and b on the hero level
"""
import math

import bpy
import bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

M = {}
FINE = False               # a car script's --player: the driven car's level


def fine(a, b):
    """a on the driven car's level, b on the hero level."""
    return a if FINE else b


def materials(spec):
    for name, s in spec.items():
        m = bpy.data.materials.new(name)
        b = m.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (*s['color'], 1)
        b.inputs['Metallic'].default_value = s.get('metal', 0.0)
        b.inputs['Roughness'].default_value = s['rough']
        if 'coat' in s:
            b.inputs['Coat Weight'].default_value = s['coat']
            b.inputs['Coat Roughness'].default_value = s.get('coat_rough', 0.03)
        if 'emit' in s:
            b.inputs['Emission Color'].default_value = (*s.get('emit_color', s['color']), 1)
            b.inputs['Emission Strength'].default_value = s['emit']
        if 'alpha' in s:
            b.inputs['Alpha'].default_value = s['alpha']
            m.surface_render_method = 'BLENDED'
            m.use_transparency_overlap = False
        m.use_backface_culling = s.get('cull', False)
        if 'tile' in s:                      # its surface in the engine's vehicle atlas: (tile, tiles per metre)
            m['tile'], m['per'] = s['tile']
        M[name] = m
    return M


def add_object(name, me):
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def mesh(name, verts, faces, material=None, smooth=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.update()
    if material is not None:
        me.materials.append(material)
    for p in me.polygons:
        p.use_smooth = smooth
    return add_object(name, me)


def box(name, lo, hi, material, smooth=False):
    (x0, y0, z0), (x1, y1, z1) = lo, hi
    v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    return mesh(name, v, f, material, smooth)


def join(objs, name):
    objs = [o for o in objs if o is not None]
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = ob.data.name = name
    return ob


def recalc(ob, inside=False, merge=1e-5):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    if merge:
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=merge)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if inside:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(ob.data)
    bm.free()
    return ob


def face_to(ob, point):
    """Turn every face of an open shell to look at `point`: the game draws a face from its front only."""
    point = Vector(point)
    for p in ob.data.polygons:
        if p.normal.dot(point - p.center) < 0:
            p.flip()
    ob.data.update()
    return ob


def mirror_x(ob, name=None):
    """A mirrored copy (x -> -x) with the winding fixed."""
    me = ob.data.copy()
    for v in me.vertices:
        v.co.x = -v.co.x
    me.flip_normals()
    return add_object(name or ob.name + '_m', me)


def sharp_by_angle(ob, deg=35):
    """Smooth shading with edges sharper than deg kept hard."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    lim = math.radians(deg)
    for f in bm.faces:
        f.smooth = True
    for e in bm.edges:
        if len(e.link_faces) == 2 and e.calc_face_angle(0.0) > lim:
            e.smooth = False
    bm.to_mesh(ob.data)
    bm.free()
    return ob


def sweep(name, path, ring, material, closed_ring=True, cap=True):
    """A tube: `ring` is a list of (a, b) offsets placed in the frame of each path point.
    path: list of (point, side, up) with side and up unit vectors."""
    verts, faces = [], []
    n = len(ring)
    for p, side, up in path:
        for a, b in ring:
            verts.append(Vector(p) + Vector(side) * a + Vector(up) * b)
    for i in range(len(path) - 1):
        for j in range(n if closed_ring else n - 1):
            j1 = (j + 1) % n
            faces.append((i * n + j, i * n + j1, (i + 1) * n + j1, (i + 1) * n + j))
    if cap and closed_ring:
        faces.append(tuple(range(n - 1, -1, -1)))
        base = (len(path) - 1) * n
        faces.append(tuple(base + j for j in range(n)))
    return mesh(name, verts, faces, material)


class Skin:
    """Ray casts onto a finished surface (taken once: later edits of the object do not change it)."""

    def __init__(self, ob):
        self.bvh = BVHTree.FromObject(ob, bpy.context.evaluated_depsgraph_get())

    def drop(self, view, a, b, lift=0.0):
        """The surface point under view coordinates (a, b), moved lift towards the viewer; and its normal."""
        o = view.point(a, b, 8.0)
        hit = self.bvh.ray_cast(o, -view.w)
        if hit[0] is None:
            raise RuntimeError(f'no surface under view point ({a:.3f}, {b:.3f})')
        return hit[0] + view.w * lift, hit[1]

    def has(self, view, a, b):
        return self.bvh.ray_cast(view.point(a, b, 8.0), -view.w)[0] is not None
