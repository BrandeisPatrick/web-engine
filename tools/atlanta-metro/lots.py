"""Turn building data into plots for the existing procedural building kit.

Keep footprint centres and orientation near the requested drives. Allow enough
room for a house or shop after shortening a road. Do not distribute the extract,
addresses or names. Streets are measured at their full in-game width.
"""
from collections import Counter, defaultdict
from itertools import product
import json
import math
from random import Random
import re

from shapely import contains_xy, prepare, unary_union
from shapely.geometry import Polygon, Point

from routes import CITY, project


def box(x,z,w,d,angle):
    a = math.radians(angle)
    c,s = math.cos(a),math.sin(a)
    return Polygon([(x+u*w*c-v*d*s,z+u*w*s+v*d*c) for u,v in ((-.5,-.5),(.5,-.5),(.5,.5),(-.5,.5))])


def distance_to_curb(t):
    c = t['c']
    if c.startswith('motorway'): return 11 if c=='motorway' else 8
    return 1.8*t['l'] + (0 if c=='primary' else 2.4) + (t.get('bk') or [0])[0]*1.75 + 3.5


def description(tags, footprint, rng):
    kind = tags['building']
    raw = re.match(r'^([0-9.]+)',tags.get('height',''))
    floors = re.match(r'^(\d+)',tags.get('building:levels',''))
    h = int(float(raw[1])) if raw else (int(floors[1])*3+1 if floors else 0)
    if kind in ('house','detached','terrace','semidetached_house','bungalow') or (kind=='yes' and footprint<330 and h<11):
        return 'house', h or rng.choice([5,6,7,8,8])
    if kind in ('school','hospital','university','college','public','government'):
        return 'university', h or rng.choice([11,14,17,20])
    if kind in ('apartments','dormitory','residential','hotel'):
        return 'apartments', h or rng.choice([10,13,16,22])
    if kind in ('warehouse','industrial','hangar','manufacture'): return 'warehouse',h or 9
    if kind in ('multi-storey','parking'): return 'parking',h or 11
    if kind in ('office','commercial') or h>=20: return 'office',h or rng.choice([9,12,15,18])
    return 'retail',h or rng.choice([6,7,8,9])


def gardens(file, land):
    # Keep named parks and larger greens and ponds. Use only area features, not
    # the surrounding administrative boundary of a neighbourhood with that name.
    greenery, ponds = [], []
    for line in open(file):
        if '"leisure":"park"' not in line and '"natural":"water"' not in line and '"landuse":"cemetery"' not in line:
            continue
        _,t,pts = json.loads(line)
        if len(pts)<4 or pts[0]!=pts[-1]: continue
        shape = Polygon([project(p) for p in pts])
        pond = t.get('natural')=='water'
        threshold = 540 if pond else 3200
        if shape.area<threshold or not shape.is_valid or not land.intersects(shape): continue
        for poly in getattr((geom:=shape.intersection(land)), 'geoms', [geom]):
            if not isinstance(poly,Polygon) or poly.area<threshold: continue
            (ponds if pond else greenery).append(poly)
    def rings(areas,kind):
        merged = unary_union(areas).simplify(2.75)
        def points(r):
            return [[round(a,1),round(b,1)] for a,b in r.coords[:-1]]
        for piece in getattr(merged,'geoms',[merged]):
            if not isinstance(piece,Polygon) or piece.area<350: continue
            obj = dict(p=points(piece.exterior), k=kind)
            if holes:=[points(h) for h in piece.interiors if Polygon(h).area>40]:
                obj['hl'] = holes
            yield obj
    return dict(parks=list(rings(greenery,'park')), water=list(rings(ponds,'water'))), unary_union(ponds)


def parcels(file, lines, area):
    original = Polygon(CITY['charted'][0]).buffer(18)
    paving = unary_union([l.buffer(distance_to_curb(t)+2,quad_segs=2) for l,t in lines])
    # The granite outcrop and the entrance meadow stay clear of generated houses.
    outcrop = Point(11320,-2600).buffer(290)
    land = area.buffer(-7).difference(original).difference(paving).difference(outcrop)
    natural,ponds = gardens(file,land)
    land = land.difference(ponds)
    front = unary_union([l.buffer(70,quad_segs=2) for l,t in lines if not t['c'].startswith('motorway')])
    prepare(land)
    prepare(front)
    candidates = []
    rng = Random(3187)
    for line in open(file):
        if '"building":' not in line: continue
        wid,t,p = json.loads(line)
        if len(p)<4 or p[0]!=p[-1] or t['building'] in ('garage','garages','roof','shed','carport','hut','greenhouse','construction','service','kiosk'): continue
        # Most of the state's homes are far from the corridors. Cheap reject first.
        if not contains_xy(land,*project(p[0])) and not contains_xy(land,*project(p[len(p)//2])): continue
        raw = Polygon(p)
        if raw.area<61 or not raw.is_valid: continue
        x,z = map(round,project(raw.centroid.coords[0]))
        if not contains_xy(land,x,z): continue
        on_street = bool(contains_xy(front,x,z))
        kind,h = description(t,raw.area,rng)
        if not on_street and h<11 and rng.random()>.22: continue
        if kind=='house' and rng.random()>.34: continue
        # The kit chooses an existing wall, roof and windows for the given purpose.
        base = [(project(pt)) for pt in list(raw.exterior.coords)[:-1]]
        outline = Polygon(base).minimum_rotated_rectangle
        if not isinstance(outline,Polygon): continue
        a,b,c = list(outline.exterior.coords)[:3]
        if math.dist(a,b)<math.dist(b,c): a,c=c,a
        ang = round(math.degrees(math.atan2(b[1]-a[1],b[0]-a[0])))%180
        w = round(min(59,max(10,math.dist(a,b))))
        d = round(min(40,max(8,math.dist(b,c))))
        if kind=='house': w,d = min(16,w),min(14,d)
        score = min(4, h/10)+min(1.4,raw.area/900)+2.5*on_street+rng.random()*1.7
        candidates.append((-score,wid,x,z,w,d,ang,min(185,max(5,h)),kind,on_street))
    grid = defaultdict(list)
    records, types = [], []
    def cells(shape):
        a,b,c,d = [math.floor(v/40) for v in shape.bounds]
        return list(product(range(a,c+1),range(b,d+1)))
    for _,wid,x,z,w,d,ang,h,kind,near in sorted(candidates):
        for scale in (1,.78,.59):
            a,b = round(w*scale),round(d*scale)
            if a<9 or b<7: break
            bld = box(x,z,a,b,ang)
            if not land.contains(bld): continue
            plot = bld.buffer(6 if near else 12,join_style='mitre')
            bins = cells(plot)
            if any(v.intersects(plot) for k in bins for v in grid[k]): continue
            for k in bins: grid[k].append(bld)
            if kind not in types: types.append(kind)
            records.append([x,z,a,b,ang,h,types.index(kind)])
            break
    records.sort(key=lambda r:(r[0]//250,r[1]//250,r[0],r[1]))
    print('Plots',len(records),'by use',dict(Counter(types[r[-1]] for r in records)))
    return dict(plots=records, types=types, **natural)
