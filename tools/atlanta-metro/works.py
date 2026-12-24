"""The big buildings of the airport and of the ballpark district, as their own outlines from the same OSM extract.

lots.py turns every building into a box of at most 59 x 40 m, which a concourse, a hangar or a stadium is not. Names stay
in the extract. All distances are in game metres.
"""
import json
import re

from shapely import STRtree, unary_union
from shapely.affinity import scale, translate
from shapely.geometry import Point, Polygon

from routes import project

# The airfield: between I-85, Airport Loop Road and the Perimeter. No house or shop is made up in it.
AIRFIELD = Polygon([(-3480, 8300), (-3500, 7850), (-3260, 7560), (-2700, 7330), (-2230, 7240), (-2130, 7470), (-1750, 7470), (-900, 7700),
                    (-620, 8180), (-1080, 8370), (-2480, 8800), (-3080, 8740), (-3420, 8420)])
BALLPARK = (-70, -60)       # the squeezed map has the interchange's loop on its place: moved clear of the ramp
# Ground, smallest footprint worth an outline
SITES = [(AIRFIELD, 900), (Point(-4060, -8120).buffer(620), 700)]


def described(tags, shape, field):
    kind = tags['building']
    raw = re.match(r'^([0-9.]+)', tags.get('height', ''))
    floors = re.match(r'^(\d+)', tags.get('building:levels', ''))
    h = round(float(raw[1])) if raw else int(floors[1])*4 if floors else 0
    if kind == 'parking' or tags.get('amenity') == 'parking': return 'parking', min(h or 14, 24), None
    if field:
        # Concourses are long and thin, hangars and cargo halls are blocks.
        box = shape.minimum_rotated_rectangle.exterior.coords
        a, b = sorted((Point(box[0]).distance(Point(box[1])), Point(box[1]).distance(Point(box[2]))))
        return ('public', h or 15, 'concrete') if b > 3*a or shape.area > 6000 and -3300 < shape.centroid.x < -2700 else ('warehouse', h or 20, None)
    if kind in ('hotel', 'apartments'): return 'apartments', h or 18, None
    if kind == 'office' or h >= 20: return 'office', h or 24, 'glass' if h > 30 else None
    return 'retail', h or 9, 'brick'


def stands(shape):
    """A ballpark: the stands round three sides of the field, open to the outfield."""
    field = scale(shape, .62, .62)
    c = shape.centroid
    ring = shape.difference(field)
    x0, z0, x1, z1 = shape.bounds
    gap = Polygon([(c.x, c.y), (x1+50, c.y-(z1-z0)*.1), (x1+50, z1+50), (c.x+(x1-x0)*.1, z1+50)])
    return ring.difference(gap), field


def works(file, lines, standing, edge):
    """Outlines for the map's buildings, the ballpark's field, and what lots have to keep clear of."""
    road = unary_union([l.buffer(edge(t), quad_segs=3) for l, t in lines if any(g.dwithin(l, 60) for g, _ in SITES)])
    taken = STRtree(standing)
    out, parks, found = [], [], []
    for row in open(file):
        if '"building":' not in row and '"leisure":"stadium"' not in row: continue
        wid, tags, p = json.loads(row)
        tags.setdefault('building', 'stadium')
        if len(p) < 5 or p[0] != p[-1] or tags['building'] in ('roof', 'construction', 'no'): continue
        shape = Polygon([project(q) for q in p])
        for i, (ground, least) in enumerate(SITES):
            if shape.is_valid and shape.area >= least and ground.contains(shape.centroid): found.append((-shape.area, wid, i, tags, shape))
    used = []
    for _, wid, i, tags, shape in sorted(found, key=lambda f: (f[3]['building'] != 'stadium', *f[:2])):
        type, h, wall = described(tags, shape, i == 0)
        if tags['building'] == 'stadium':
            shape, field = stands(translate(shape, *BALLPARK))
            parks.append(dict(p=ring(field.simplify(1.5)), k='park'))
            type, h, wall = 'public', 24, 'brick'
            keep = field
        else: keep = None
        shape = shape.difference(road).difference(unary_union([u.buffer(1) for u in used if u.intersects(shape)])).simplify(1.2)
        shape = max(getattr(shape, 'geoms', [shape]), key=lambda g: g.area)
        if shape.area < SITES[i][1]*.6 or len(shape.exterior.coords) < 4: continue
        if len(taken.query(shape, predicate='intersects')): continue
        used.append(shape if keep is None else unary_union([shape, keep]).convex_hull)
        out.append(dict(p=ring(shape), h=h, t=type, **({'m': wall} if wall else {})))
    print('Big buildings', len(out), 'of', len(found))
    return out, parks, used


def ring(shape):
    return [[round(x, 1), round(z, 1)] for x, z in shape.exterior.coords[:-1]]
