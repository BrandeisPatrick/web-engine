"""Project the selected OSM corridors into an Atlanta Drive expansion.
The result only contains the extension. Downtown city.json stays independently playable.
"""
from collections import Counter
from itertools import pairwise
import json
import math
import re
import sys
import gzip
from pathlib import Path

from shapely import STRtree, unary_union
from shapely.geometry import LineString, Point, Polygon

from routes import CITY, Network, surface
from corridors import network
from express import at, tangent, shift
from highways import Highways
from neighborhoods import neighborhoods
from lots import parcels
from frontages import street_lots
from roadside import roadside
from details import details

# Photogenic, accessible approaches on public streets. Fractions are along the
# road in the direction listed in STREETS. The offset is to the right of travel.
STOPS = [
    ('emory','Emory University','emory eagle',.14,1,'Emory Village'),
    ('stone','Stone Mountain','gate gateN',.34,-1,'Stone Mountain Park'),
    ('buford','Buford Highway','clairB chamblee',.24,1,'Chamblee'),
    ('sandy','Sandy Springs','rosH green',.62,1,'City Springs'),
    ('buckhead','Buckhead','piedP lenox',.69,1,'Lenox Square'),
    ('decatur','Decatur','scott decatur',.83,1,'Decatur Square'),
    ('druid','Druid Hills','ponce cliftonP',.48,1,'Ponce de Leon Avenue'),
    ('doraville','Doraville','chamblee dorf',.78,1,'Buford Highway'),
    ('village','Stone Mountain Village','village park',.16,1,'Village to park'),
    ('perimeter','Perimeter Center','hwyH ashH',.56,1,'Hammond Drive'),
]

NEIGHBORHOODS = [
    ('piedmont','Piedmont Park','10th Street Northeast',(1450,-2360)),
    ('highland','Virginia-Highland','North Highland Avenue Northeast',(3300,-2660)),
    ('fourth-ward','Old Fourth Ward','Edgewood Avenue Northeast',(2200,700)),
    ('inman','Inman Park','Euclid Avenue Northeast',(3070,320)),
    ('little-five','Little Five Points','Euclid Avenue Northeast',(3770,-450)),
    ('east-atlanta','East Atlanta','Glenwood Avenue Southeast',(4380,2170)),
    ('grant','Grant Park','Cherokee Avenue Southeast',(1560,2780)),
    ('summerhill','Summerhill','Hank Aaron Drive Southwest',(240,2800)),
    ('west-end','West End','Peters Street Southwest',(-1880,2100)),
    ('auc','Atlanta University Center','Atlanta Student Movement Boulevard Southwest',(-2360,1260)),
    ('tech','Georgia Tech','Ferst Drive Northwest',(-840,-1960)),
    ('atlantic','Atlantic Station','17th Street Northwest',(-865,-3410)),
    ('west-midtown','West Midtown','West Marietta Street Northwest',(-2620,-2540)),
    ('emory-drive','Emory Drive','Emory Drive Northeast',(5203,-2306)),
    ('cobb','Cobb Parkway','Cobb Parkway',(-3420,-7230)),
    ('spaghetti','Spaghetti Junction','Chamblee Tucker Road',(5840,-7560)),
    ('cascade','Cascade Heights','Cascade Road Southwest',(-4700,3300)),
    ('hapeville','Hapeville','Virginia Avenue',(-1960,7060)),
]

# Entries on a freeway, for links. They are no destinations: a route on city streets cannot end there.
ENTRIES = [
    ('top-end','The Perimeter',(3900,-9470)),
    ('brookwood','Interstate 75',(-900,-4430)),
]

def rounded(p):
    return [round(a,1) for a in p]


def ring(poly):
    return [rounded(p) for p in poly.coords[:-1]]


def stops(surfaces, lines, places=NEIGHBORHOODS):
    """places: (id, name, street, a point near it). surfaces: the traced streets of STOPS, or None for the places only."""
    paths = {k:l for k,l,t in surfaces or ()}
    out = []
    for key, name, seg, frac, direction, area in STOPS if surfaces else ():
        road = paths[tuple(seg.split())]
        d = road.length*frac
        dx,dz = tangent(road,d)
        p = shift(at(road,d),(-dz,dx),direction*1.75)
        heading = math.atan2(-dx*direction,-dz*direction)
        out.append(dict(id=key,name=name,p=rounded(p),h=round(heading,5),area=area))
    for key,name,street,near in places:
        road,opts = min(((l,t) for l,t in lines if t['n']==street and l.length>80),
                        key=lambda item: item[0].distance(Point(near)))
        d = min(road.length-40,max(40,road.project(Point(near))))
        dx,dz = tangent(road,d)
        # On Emory Drive, travel north through the houses to North Decatur.
        if key == 'emory-drive' and dz > 0:
            assert not opts.get('o') and not opts.get('bk')
            dx,dz=-dx,-dz
        offset = 1.7 if not opts.get('o') or opts['l']==2 else 0
        # A one-sided cycle lane shifts the driving lanes (17th Street at
        # Atlantic Station). Use the same lane and path widths as BIKE.
        left,right = opts.get('bk',(0,0))
        widths = (0,1.8,3.0)
        offset += (widths[left]-widths[right]) / 2
        p = shift(at(road,d),(-dz,dx),offset)
        out.append(dict(id=key,name=name,p=rounded(p),h=round(math.atan2(-dx,-dz),5),
                        area=re.sub(' (North|South)(east|west)$','',street)))
    return out


def entries(roads):
    out = []
    for key,name,near in ENTRIES:
        r = min((r for r in roads if r['c']=='motorway' and r['n']==name and not r.get('b')),
                key=lambda r: LineString(r['p']).distance(Point(near)))
        line = LineString(r['p'])
        d = min(line.length-60,max(60,line.project(Point(near))))
        dx,dz = tangent(line,d)
        # The lane right of the middle, or the middle one of three.
        p = shift(at(line,d),(-dz,dx),0 if r['l']%2 else 1.83)
        out.append(dict(id=key,name=name,p=[round(a,2) for a in p],h=round(math.atan2(-dx,-dz),4)))
    return out


def extent(lines, points, open_ground=()):
    # Fill only a ribbon around the road. Retain large unmapped areas between
    # branches as holes. They get the same perimeter trees as the outer edge.
    circles = [Point(s['p']).buffer(260) for s in points]
    circles += [Point(11299,-2591).buffer(510), *open_ground]
    circles.extend([Point(1660,-2840).buffer(540), Point(1890,2660).buffer(620)])
    strips = [l.buffer(125,quad_segs=3) for l,_ in lines]
    ext = unary_union(circles + strips).buffer(50).buffer(-50).simplify(13)
    polygon = unary_union([ext,Polygon(CITY['charted'][0])])
    assert polygon.geom_type == 'Polygon'
    holes = [h for h in polygon.interiors if Polygon(h).area > 60000]
    poly = Polygon(polygon.exterior,holes)
    assert poly.is_valid
    x0,z0,x1,z1 = map(lambda a:round(a,1),poly.bounds)
    return poly, dict(charted=[ring(poly.exterior)], chartHoles=[ring(h) for h in holes],
        bounds=dict(minX=x0,minZ=z0,maxX=x1,maxZ=z1),size=round(max(x1-x0,z1-z0),1),
        outer=dict(minX=x0-2200,maxX=x1+2200,minZ=z0-2200,maxZ=z1+2200))


def ease_turns(line,style):
    """Fit a short tangent arc into the corner of each street block.

    Preserve the junction and its tangent. Keep two decimal places on curves
    so rounding does not turn a smooth bend back into a set of short kinks.
    """
    pts = [line.coords[0]]
    end = line.coords[-1]
    for p in list(line.coords)[1:-1]:
        if min(math.dist(pts[-1],p),math.dist(p,end)) >= 1.1: pts.append(p)
    pts.append(end)
    main = style['c'] not in ('residential','unclassified')
    limit = 44 if style['c']=='motorway' else 16
    # A wide deck that climbs through a bend shows a step at every corner of the edge.
    turn = 2.2 if style['c']=='motorway' else 3.65 if main else 12
    out = [pts[0]]
    for a,b,c in zip(pts,pts[1:],pts[2:]):
        db,dc = math.dist(a,b), math.dist(b,c)
        u = [(x-y)/db for x,y in zip(b,a)]
        v = [(x-y)/dc for x,y in zip(c,b)]
        angle = math.acos(max(-1,min(1,u[0]*v[0]+u[1]*v[1])))
        d = min(limit,db*0.44,dc*0.44)
        if angle<math.radians(turn*1.15 if main else 15) or d<1.5:
            out.append(b)
            continue
        n = max(2,min(math.ceil(math.degrees(angle)/turn),math.floor(1.5*d)))
        for j in range(n+1):
            t = j/n
            p = tuple(b[i]+d*(t*t*v[i]-(1-t)**2*u[i]) for i in (0,1))
            if math.dist(p,out[-1])>.88 and math.dist(p,end)>.88: out.append(p)
    result = LineString([*out, end])
    return result if result.is_simple else LineString(pts)


def merging(a,b):
    """Only the first metres of a ramp touch its freeway."""
    ends = [Point(p) for p in {a.coords[0],a.coords[-1]} & {b.coords[0],b.coords[-1]}]
    touch = a.intersection(b)
    return all(min((p.distance(q) for q in ends),default=99) < 15 for p in getattr(touch,'geoms',[touch]))


def road_data(lines,joins):
    roads = []
    endpoints = Counter()
    approaches = Counter()
    index = STRtree([l for l,t in lines])
    wrong = []
    for i,(l,t) in enumerate(lines):
        if not l.is_simple or l.length <= 8: wrong.append(('Folded or too short',t['n'],round(l.length,1),*l.coords))
        for j in index.query(l,predicate='intersects'):
            if j>=i: continue
            s,u = lines[j]
            if (l.crosses(s) and not (t.get('b') or u.get('b')) and not (t['c'].startswith('motorway') and merging(l,s))) or l.overlaps(s) or l.equals(s):
                wrong.append(('Unjoined crossing',t['n'],u['n'],l.intersection(s).wkt[:90]))
            # Two decks at the same height would run into each other.
            elif l.crosses(s) and t.get('ly',0) == u.get('ly',0) and not merging(l,s):
                wrong.append(('Same level',t['n'],u['n'],l.intersection(s).wkt[:90]))
        p = [[round(x,2),round(z,2)] for x,z in l.coords]
        p[0] = rounded(l.coords[0])
        p[-1] = rounded(l.coords[-1])
        if min(math.dist(a,b) for a,b in pairwise(p)) <= .5: wrong.append(('Double point',t['n'],p[0]))
        roads.append({**t,'p':p})
        for xy in (p[0],p[-1]):
            endpoints[tuple(xy)] += 1
            if t['c'] not in ('motorway','residential','unclassified'): approaches[tuple(xy)] += 1
    wrong += [('Loose end',p) for p,n in endpoints.items() if n==1 and p not in joins]
    if wrong: raise ValueError('\n'.join(map(str,wrong)))
    for r in roads:
        x = [j for j in (0,len(r['p'])-1) if endpoints[tuple(r['p'][j])]>=3]
        if x: r['x'] = x
    return roads, [list(xy) for xy,n in approaches.items() if n >= 3]


def bake(file, dest):
    net = Network(file)
    segments = list(surface(net))
    streets = network(net, segments)
    highways = Highways(net, file, streets)
    lines = neighborhoods(file, net, streets, highways)
    # Two short residential streets meet old blocks without parking strips.
    lines = [(l, dict(t,w=6) if t['c']=='residential' and l.length<=32 and l.coords[0] in ((-1418.1,-1382.4),(-998.4,1400.0)) else t)
             for l,t in lines]
    lines = highways.grade([(ease_turns(l,t),t) for l,t in lines])
    lines = [(ease_turns(l,t) if t['c'].startswith('motorway') else l,t) for l,t in lines]
    for c in highways.changed: print('Level differs from the survey:', *c)
    joins = {tuple(e['p']) for e in CITY['ends']} & {p for l,_ in lines for p in (l.coords[0],l.coords[-1])}
    roads,signals = road_data(lines,joins)
    signs = details(file,roads)
    starts = stops(segments,lines)
    poly,bounds = extent(lines,starts)
    data = dict(source='OpenStreetMap contributors', date='2026-12-21', v=1,
                joins=sorted(joins), roads=roads, signals=signals, starts=starts,
                entries=entries(roads), parts=[dict(name=s['name'], kind='district') for s in starts],
                **bounds, **signs)
    print('Ways',len(net.ways),'roads',len(roads),'km',round(sum(l.length for l,t in lines)/1000,1),
          'signals',len(signals),'area',round(poly.area/1e6,1),'holes',len(bounds['chartHoles']))
    if dest.endswith('.gz'):
        data.update(parcels(file, lines, poly))
        data['infill'] = street_lots(file, data)
        data.update(roadside(file, data))
        raw = json.dumps(data,separators=(',',':')).encode()
        Path(dest).write_bytes(gzip.compress(raw,compresslevel=9,mtime=0))
        print('Map bytes',len(raw),'gzipped',Path(dest).stat().st_size)
    else:
        with open(dest,'w') as f: json.dump(data, f, separators=(',',':'))


if __name__ == '__main__':
    bake(*sys.argv[1:])
