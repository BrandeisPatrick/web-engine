"""Outlines cut into a finished skin: panel gaps, glass and lens areas, trim strips.

A View is a frame (u, v, w): a point p has view coordinates (p.u, p.v) and w points from the surface towards
the viewer (View.side(), .top(), .front(), .rear(), .yaw(deg) for a corner view). An outline is a list of (u, v)
points. Each segment is cut with a plane that contains w, only through faces the view sees and only between the
segment's ends, so the outline becomes mesh edges exactly, corners included.

  c = Cutter(bm)
  c.cut(view, pts, closed=False, gap=False)    cut a polyline; gap=True remembers it as a shut line for groove()
  c.inside(view, poly)                         the faces inside a closed outline (by their centres)
  c.mirror()                                   mirror the half skin (x >= 0) to the whole, shut lines included
  c.groove(half_width, depth, material)        turn every remembered line into a V groove of that material index
  c.keep_normals(mesh)                         give a cut mesh the smooth normals of the skin as it was before
  offset(poly, d)                              a closed outline moved inward by d (outward if negative)
  fillet(poly, r, n=3)                         the same outline with rounded corners (r: one radius or a list)
  split_off(bm, faces, name, material)         move faces into an object of their own

Cut before grooving, on a mesh that will not be subdivided again (the cuts leave n-gons and triangles; the
normals kept from the uncut skin are what keeps it shading as one smooth surface).
"""
import math

import bpy
import bmesh
import numpy as np
from mathutils import Vector, kdtree
from mathutils.bvhtree import BVHTree
from mathutils.interpolate import poly_3d_calc

DIST = 0.0004          # a vertex this close to a cutting plane counts as on it
GROOVE = 'groove'      # face attribute: 1 on a shut line's groove; the cars add 2 a pressing's wall, 3 a panel seam's
                       # groove, 4 a rivet, 5 a face that only keeps its own normal (export_game.py closes 1 and 3)
WELD = 0.0007          # vertices closer than this merge before grooving (slivers where cuts meet bevel into ticks)


class View:
    def __init__(self, u, v, w, facing=0.12, depth=None):
        self.u, self.v, self.w = Vector(u), Vector(v), Vector(w)
        self.facing, self.depth = facing, depth

    @staticmethod
    def side(sign=1, depth=0.3):
        return View((0, 1, 0), (0, 0, 1), (sign, 0, 0), depth=depth)

    @staticmethod
    def top(depth=0.6, facing=0.2):
        return View((1, 0, 0), (0, 1, 0), (0, 0, 1), depth=depth, facing=facing)

    @staticmethod
    def front(depth=1.5):
        return View((1, 0, 0), (0, 0, 1), (0, 1, 0), depth=depth)

    @staticmethod
    def rear(depth=1.5):
        return View((1, 0, 0), (0, 0, 1), (0, -1, 0), depth=depth)

    @staticmethod
    def yaw(deg, front=True, depth=1.0, facing=0.12):
        """A corner view: from straight ahead (or behind) turned deg towards the car's right side."""
        a = math.radians(deg)
        s = 1 if front else -1
        return View((math.cos(a), -s * math.sin(a), 0), (0, 0, 1), (math.sin(a), s * math.cos(a), 0),
                    depth=depth, facing=facing)

    def uv(self, p):
        return p.dot(self.u), p.dot(self.v)

    def point(self, a, b, d=0.0):
        return self.u * a + self.v * b + self.w * d

    def sees(self, f):
        return f.normal.dot(self.w) > self.facing and (self.depth is None or f.calc_center_median().dot(self.w) > self.depth)


def _in_poly(a, b, poly):
    hit = False
    j = len(poly) - 1
    for i in range(len(poly)):
        (xi, yi), (xj, yj) = poly[i], poly[j]
        if (yi > b) != (yj > b) and a < (xj - xi) * (b - yi) / (yj - yi) + xi:
            hit = not hit
        j = i
    return hit


class Cutter:
    def __init__(self, bm, snap=0.005):
        self.bm, self.snap = bm, snap
        self.lines = []                      # shut lines: (view, p0, t3, n3, length)
        bm.verts.ensure_lookup_table()
        bm.faces.ensure_lookup_table()
        # the skin as it is now, for keep_normals()
        self._co = [v.co.copy() for v in bm.verts]
        self._no = [v.normal.copy() for v in bm.verts]
        self._polys = [tuple(v.index for v in f.verts) for f in bm.faces]
        self._bvh = BVHTree.FromPolygons(self._co, self._polys)
        self.layer = bm.faces.layers.int.new(GROOVE)

    def candidates(self, view, pts, margin=0.10):
        us, vs = [p[0] for p in pts], [p[1] for p in pts]
        u0, u1, v0, v1 = min(us) - margin, max(us) + margin, min(vs) - margin, max(vs) + margin
        out = set()
        for f in self.bm.faces:
            if view.sees(f):
                a, b = view.uv(f.calc_center_median())
                if u0 <= a <= u1 and v0 <= b <= v1:
                    out.add(f)
        return out

    def cut(self, view, pts, closed=False, gap=False):
        """Cut the polyline pts (view coordinates) into the faces the view sees. Vertices within `snap` of the
        line slide onto it first (along the surface), so no sliver faces are left beside the cut."""
        bm, snap = self.bm, self.snap
        bm.normal_update()
        cand = self.candidates(view, pts)
        n = len(pts)
        eps = DIST + 1e-6
        for i in range(n if closed else n - 1):
            a, b = Vector(pts[i]), Vector(pts[(i + 1) % n])
            d = b - a
            length = d.length
            if length < 1e-6:
                continue
            t2 = d / length
            p0 = view.point(a.x, a.y)
            t3 = view.point(t2.x, t2.y)
            n3 = view.point(-t2.y, t2.x)
            if gap:
                self.lines.append((view, p0, t3, n3, length))

            def spans(f):
                sd = [(v.co - p0).dot(n3) for v in f.verts]
                tt = [(v.co - p0).dot(t3) for v in f.verts]
                return min(sd), max(sd), min(tt), max(tt)

            def bisect(faces, co, no):
                geom = set(faces)
                for f in faces:
                    geom.update(f.edges)
                    geom.update(f.verts)
                res = bmesh.ops.bisect_plane(bm, geom=list(geom), dist=DIST, plane_co=co, plane_no=no)
                for g in res['geom']:
                    if isinstance(g, bmesh.types.BMFace):
                        cand.add(g)

            live = [f for f in cand if f.is_valid]
            if snap:
                for v in {v for f in live for v in f.verts}:
                    sd, tt = (v.co - p0).dot(n3), (v.co - p0).dot(t3)
                    if abs(sd) < snap and -snap < tt < length + snap and abs(sd) > 1e-7:
                        if abs(v.co.x) < 1e-6 and abs(n3.x) > 1e-6:
                            continue                     # a vertex on the centre plane stays on it
                        m = -n3 * sd
                        if tt < 0:
                            m -= t3 * tt
                        elif tt > length:
                            m -= t3 * (tt - length)
                        wn = view.w.dot(v.normal)
                        if wn > 0.1:
                            m -= view.w * (m.dot(v.normal) / wn)
                        v.co += m
            # the segment's ends first: faces the line crosses there are split across, so the cut stops at the corner
            for cap in (0.0, length):
                fs = []
                for f in live:
                    s0, s1, t0, t1 = spans(f)
                    if s0 < -eps and s1 > eps and t0 < cap - eps and t1 > cap + eps:
                        fs.append(f)
                if fs:
                    bisect(fs, p0 + t3 * cap, t3)
                    live = [f for f in cand if f.is_valid]
            fs = []
            for f in live:
                s0, s1, t0, t1 = spans(f)
                if s0 < -eps and s1 > eps and t0 > -eps and t1 < length + eps:
                    fs.append(f)
            if fs:
                bisect(fs, p0, n3)

    def inside(self, view, poly):
        """Faces the view sees whose centre lies inside the closed outline."""
        out = []
        for f in self.candidates(view, poly, 0.02):
            a, b = view.uv(f.calc_center_median())
            if _in_poly(a, b, poly):
                out.append(f)
        return out

    def mirror(self, merge=0.0002):
        bm = self.bm
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=merge)
        bm.normal_update()
        bmesh.ops.mirror(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], axis='X', merge_dist=merge)
        bm.normal_update()
        probe = min(bm.faces, key=lambda f: f.calc_center_median().x)
        if probe.normal.x > 0:
            bmesh.ops.reverse_faces(bm, faces=[f for f in bm.faces if f.calc_center_median().x < 0])
            bm.normal_update()
        flip = lambda v: Vector((-v.x, v.y, v.z))
        for view, p0, t3, n3, length in list(self.lines):
            mv = View(flip(view.u), view.v, flip(view.w), view.facing, view.depth)
            self.lines.append((mv, flip(p0), flip(t3), flip(n3), length))

    def gap_edges(self):
        """The mesh edges that lie on a remembered shut line (later cuts may have split them: found again here)."""
        bm = self.bm
        bm.verts.index_update()
        bm.edges.ensure_lookup_table()
        co = np.array([v.co[:] for v in bm.verts])
        ev = np.array([(e.verts[0].index, e.verts[1].index) for e in bm.edges])
        a, b = co[ev[:, 0]], co[ev[:, 1]]
        eps = DIST + 2e-5
        hits = set()
        for view, p0, t3, n3, length in self.lines:
            p0, t3, n3, w = np.array(p0), np.array(t3), np.array(n3), np.array(view.w)
            da, db = a - p0, b - p0
            m = (np.abs(da @ n3) < eps) & (np.abs(db @ n3) < eps)
            ta, tb = da @ t3, db @ t3
            m &= (ta > -eps) & (ta < length + eps) & (tb > -eps) & (tb < length + eps)
            if view.depth is not None:
                m &= ((a + b) @ w) * 0.5 > view.depth - 0.05
            for i in np.nonzero(m)[0]:
                e = bm.edges[i]
                if any(f.normal.dot(view.w) > view.facing * 0.5 for f in e.link_faces):
                    hits.add(e)
        return list(hits)

    def groove(self, half_width=0.003, depth=0.005, material=-1):
        """Bevel the shut lines into a V groove: two faces per edge, the middle pushed in."""
        bm = self.bm
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=WELD)
        bm.normal_update()
        edges = [e for e in self.gap_edges() if len(e.link_faces) == 2]
        if not edges:
            return []
        verts = {v for e in edges for v in e.verts}
        kd = kdtree.KDTree(len(verts))
        for i, v in enumerate(verts):
            kd.insert(v.co, i)
        kd.balance()
        res = bmesh.ops.bevel(bm, geom=edges, offset=half_width, offset_type='OFFSET', segments=2, profile=0.5,
                              affect='EDGES', clamp_overlap=False, material=material)
        faces = set(res['faces'])
        bm.normal_update()
        moved = [(v, v.normal.copy()) for v in res['verts'] if kd.find(v.co)[2] < half_width * 0.35]
        for v, nrm in moved:
            on_centre = abs(v.co.x) < 1e-5
            v.co -= nrm * depth
            if on_centre:
                v.co.x = 0.0
        for f in faces:
            f[self.layer] = 1
            for e in f.edges:
                if any(g not in faces for g in e.link_faces):
                    e.smooth = False
        return list(faces)

    def keep_normals(self, me):
        """Custom normals for a mesh cut from the skin: every corner takes the normal the smooth, uncut skin had
        at that point (groove faces keep their own), so cuts, n-gons and triangles do not show in the shading."""
        groove = me.attributes.get(GROOVE)
        flags = [d.value for d in groove.data] if groove else [0] * len(me.polygons)
        cache = {}
        out = []
        for poly in me.polygons:
            for li in poly.loop_indices:
                if flags[poly.index]:
                    out.append((0.0, 0.0, 0.0))
                    continue
                vi = me.loops[li].vertex_index
                nrm = cache.get(vi)
                if nrm is None:
                    loc, _, idx, _ = self._bvh.find_nearest(me.vertices[vi].co)
                    ids = self._polys[idx]
                    wts = poly_3d_calc([self._co[k] for k in ids], loc)
                    nrm = Vector((0, 0, 0))
                    for k, wt in zip(ids, wts):
                        nrm += self._no[k] * wt
                    nrm.normalize()
                    cache[vi] = nrm
                out.append(nrm[:])
        me.normals_split_custom_set(out)


def _area(poly):
    return 0.5 * sum(poly[i][0] * poly[(i + 1) % len(poly)][1] - poly[(i + 1) % len(poly)][0] * poly[i][1]
                     for i in range(len(poly)))


def offset(poly, d):
    """The closed outline moved inward by d (mitred corners)."""
    n = len(poly)
    sgn = 1 if _area(poly) > 0 else -1          # inward normal of a counter-clockwise outline is the left normal
    out = []
    for i in range(n):
        p, a, b = Vector(poly[i]), Vector(poly[i - 1]), Vector(poly[(i + 1) % n])
        e0, e1 = (p - a).normalized(), (b - p).normalized()
        n0, n1 = Vector((-e0.y, e0.x)) * sgn, Vector((-e1.y, e1.x)) * sgn
        m = n0 + n1
        k = m.length_squared
        q = p + (m * (2 * d / k) if k > 0.1 else n0 * d)
        out.append((q.x, q.y))
    return out


def fillet(poly, r, n=3):
    """The closed outline with each corner replaced by an arc of radius r (a list gives one radius per corner)."""
    cnt = len(poly)
    out = []
    for i in range(cnt):
        ri = r[i] if isinstance(r, (list, tuple)) else r
        p, a, b = Vector(poly[i]), Vector(poly[i - 1]), Vector(poly[(i + 1) % cnt])
        e0, e1 = (a - p), (b - p)
        l0, l1 = e0.length, e1.length
        e0, e1 = e0 / l0, e1 / l1
        ang = math.acos(max(-1.0, min(1.0, e0.dot(e1))))
        if ri <= 0 or ang > math.pi - 0.05:
            out.append((p.x, p.y))
            continue
        t = min(ri / math.tan(ang / 2), 0.45 * l0, 0.45 * l1)
        q0, q1 = p + e0 * t, p + e1 * t
        for k in range(n + 1):
            s = k / n
            q = q0 * (1 - s) ** 2 + p * (2 * s * (1 - s)) + q1 * s ** 2     # a quadratic arc: close to circular
            out.append((q.x, q.y))
    return out


def split_off(bm, faces, name, material):
    """Move faces out of bm into a new object (smooth shaded)."""
    index, verts, polys = {}, [], []
    for f in faces:
        ids = []
        for v in f.verts:
            if v not in index:
                index[v] = len(verts)
                verts.append(v.co.copy())
            ids.append(index[v])
        polys.append(ids)
    bmesh.ops.delete(bm, geom=list(faces), context='FACES')
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], polys)
    me.materials.append(material)
    for p in me.polygons:
        p.use_smooth = True
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob
