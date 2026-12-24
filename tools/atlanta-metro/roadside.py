"""Supplemental commercial blocks and shop aprons along metro through roads."""
from collections import Counter, defaultdict
from pathlib import Path
from random import Random
import json
import math
import subprocess

import shapely as sh
from shapely.geometry import LineString, Point, Polygon

from frontages import context, reserves
from lots import box
from routes import CITY


def restrictions(file, data, scene):
    """Land and paving that even an apron must leave clear."""
    yield from reserves(file)
    for r in scene['roads']:
        if len(r['p']) > 1:
            extra = 3.8 if r['bridge'] or r.get('c','').startswith('motorway') else 1.5
            yield LineString(r['p']).buffer(r['edge'] + extra, quad_segs=3)
    for r in scene['rail']:
        if len(r['p']) > 1:
            yield LineString(r['p']).buffer(6)
    for b in scene['open']:
        if len(b.get('p', [])) >= 3:
            yield Polygon(b['p'], b.get('hl'))
    for b in scene['buildings']:
        if 'yard' in b:
            a, c, w = b['yard']
            yield LineString([a, c]).buffer(w, cap_style='flat')
    for site in scene['signs']:
        a = site['x'], site['z']
        b = site['x'] + site['vx'], site['z'] + site['vz']
        yield LineString([a, b]).buffer(6)
    # The raw centreline alone misses a widening and the swept ramp nose.
    ways = [r for r in CITY['roads'] + data['roads'] if r.get('c','').startswith(('motorway', 'trunk'))]
    raw = subprocess.check_output(['node', str(Path(__file__).with_name('ribbons.mjs'))], input=json.dumps(ways).encode())
    for p in json.loads(raw):
        yield Polygon(p).buffer(3.8, quad_segs=2)


class Sites:
    def __init__(self, file, data, scene):
        self.ground = Polygon(data['charted'][0], data['chartHoles']).buffer(-4)
        sh.prepare(self.ground)
        self.keep = sh.STRtree(list(restrictions(file, data, scene)))
        self.old = sh.STRtree([Polygon(b['p']) for b in scene['buildings'] if len(b.get('p', [])) >= 3])
        self.occupied = defaultdict(list)

    @staticmethod
    def cells(p, pad):
        x0, z0, x1, z1 = p.bounds
        for i in range(math.floor((x0-pad)/40), math.floor((x1+pad)/40)+1):
            for j in range(math.floor((z0-pad)/40), math.floor((z1+pad)/40)+1):
                yield i, j

    def take(self, p, gap):
        if not self.ground.contains(p) or len(self.keep.query(p, predicate='intersects')):
            return False
        if len(self.old.query(p, predicate='dwithin', distance=gap)):
            return False
        for cell in self.cells(p, gap):
            if any(p.distance(b) <= gap for b in self.occupied.get(cell, ())):
                return False
        for cell in self.cells(p, 0):
            self.occupied[cell].append(p)
        return True


def wooded(road, line):
    """Outside the city only the three northern freeways are built up. The others run through woods."""
    built = ('Northeast Expressway', 'Georgia 400', 'Stone Mountain Freeway')
    return road['c'] == 'motorway' and road.get('n') not in built and math.hypot(*line.centroid.coords[0]) > 5200


def corridors(scene, only=None):
    for i, road in enumerate(scene['roads']):
        if only is not None and i not in only:
            continue
        if i < scene['split'] or len(road['p']) < 2 or road['bridge']:
            continue
        if road.get('c') not in ('motorway', 'trunk', 'primary', 'secondary'):
            continue
        line = LineString(road['p'])
        if wooded(road, line):
            continue
        if line.length > 15:
            yield i, road, line


def fill(sites, data, roads):
    """Keep existing addresses. Try front lots first, then a taller row behind."""
    lots = []
    for layer in range(3):
        for i, road, line in roads:
            express = road['c'] == 'motorway'
            if layer == 2 and not express:
                continue
            for side in ((1,) if express else (1, -1)):
                rng = Random(210917 + i * 23 + 2 * side + layer * 7)
                s = rng.uniform(7, 16)
                while s < line.length - 5:
                    mid = line.interpolate(s)
                    x0, z0 = mid.coords[0]
                    # Leave the park ring, campus quad and downtown skyline open.
                    if math.hypot(x0-11391, z0+2622)<670 or math.hypot(x0-4850, z0+2650)<330 or (
                            -1750<x0<1760 and -2910<z0<2040):
                        s += 18
                        continue
                    a, b = line.interpolate(max(0, s-6)), line.interpolate(min(s+6, line.length))
                    theta = math.atan2(b.y-a.y, b.x-a.x)
                    angle = round(math.degrees(theta) + (180 if side > 0 else 0)) % 360
                    city = express and road.get('n') == 'Northeast Expressway'
                    kind = rng.choice(('apartments','office','apartments','retail') if layer == 0 else ('office','apartments'))
                    height = rng.choice((6,8,10)) if kind == 'retail' else rng.choice((12,15,18,22))
                    if layer:
                        height += rng.choice((6,11,15,19)) if city else rng.choice((0,3,5))
                    w, d = rng.randint(21,36), rng.randint(13,20)
                    back = (rng.uniform(7,12) if express else rng.uniform(3,7)) + (0,26,54)[layer]
                    for width, depth in ((w,d),(max(13,w-10), max(10,d-5)),(11,9)):
                        offset = side * (road['edge'] + back + depth/2)
                        x, z = round(x0 - math.sin(theta)*offset), round(z0 + math.cos(theta)*offset)
                        if sites.take(box(x,z,width,depth,angle), 2.65):
                            h = min(height, 17 if width<14 else 25 if width<19 else 42)
                            lots.append([x,z,width,depth,angle,h,data['types'].index(kind)])
                            s += width + rng.uniform(2,7)
                            break
                    else:
                        s += 7.5
    return sorted(lots, key=lambda p:(p[0]//250,p[1]//250,p[0],p[1]))


def shopfronts(sites, scene, data, roads, lots):
    """Reserve paved shop entrances on the exposed walls of retail plots."""
    lines = sh.STRtree([l for _,_,l in roads])
    inventory = [b['plot'] for b in scene['buildings'] if 'plot' in b]
    inventory += [b for b in lots if data['types'][b[-1]]=='retail']
    candidates = []
    for x,z,w,d,angle,h,_ in inventory:
        if h < 4.6:
            continue
        p = Point(x,z)
        near = lines.query(p, predicate='dwithin', distance=51)
        if not len(near):
            continue
        def priority(j):
            _, r, l = roads[j]
            return l.distance(p) - (22 if r['c']=='motorway' else 0)
        j = min(near, key=lambda k:(priority(k),int(k)))
        _, r, l = roads[j]
        fast = r['c']=='motorway'
        curb = l.interpolate(l.project(p))
        dx,dz = curb.x-x,curb.y-z
        distance = math.hypot(dx,dz)
        if distance < 1 or (not fast and distance>r['edge']+24):
            continue
        rng = Random(x*349 + z*17)
        if not fast and rng.random()>.26:
            continue
        # Also see the corner from a car approaching along the carriageway.
        approach = l.interpolate(max(0, l.project(p)-38))
        lead = max(1, approach.distance(p))
        candidates.append((not fast, rng.random(), x,z,w,d,angle,dx/distance,dz/distance,
                           (approach.x-x)/lead, (approach.y-z)/lead))

    result = []
    spacing = defaultdict(list)
    for quiet, _, x,z,w,d,angle,nx,nz,ux,uz in sorted(candidates):
        cx,cz = x//72,z//72
        gap = 83 if quiet else 21
        if any(math.hypot(x-a,z-b)<gap for i in range(cx-2,cx+3) for j in range(cz-2,cz+3)
                for a,b in spacing.get((i,j),())):
            continue
        faces = []
        for turn in range(4):
            deg = (angle + turn*90)%360
            u,v = (w,d) if turn%2==0 else (d,w)
            normal = -math.sin(math.radians(deg)), math.cos(math.radians(deg))
            dot = normal[0]*nx + normal[1]*nz
            visible = normal[0]*ux + normal[1]*uz
            if u>=7 and (dot>.22 or (not quiet and visible>.5)):
                faces.append((dot+.013*min(u,26) if quiet else .45*dot+.8*visible,deg,u,v,normal))
        made = 0
        for _,deg,u,v,(ax,az) in sorted(faces, reverse=True):
            fx,fz = round(x + ax*v/2,2),round(z + az*v/2,2)
            # Retain the address and footprint. A front may have up to
            # three bays. Short aprons omit parking entirely.
            bays = min(3, max(1, int(u//8)))
            while bays:
                width = min(u-.32, bays*9.2)
                widths = [k for k in (9,8,7,6.5) if k*bays<=width]
                if widths:
                    span = widths[0]*bays
                    for depth in (10.2, 4.2, 2.9):
                        if depth>5 and span<8:
                            continue
                        mid = (depth+.22)*.5
                        if sites.take(box(fx+ax*mid,fz+az*mid,span,depth-.22,deg), .14):
                            result.append([fx,fz,deg,bays,widths[0],depth,(x+z*17+made*2)%5])
                            made += 1
                            spacing[cx,cz].append((x,z))
                            break
                    else:
                        bays-=1
                        continue
                    break
                bays-=1
            if made >= (1 if quiet else 2):
                break
    return result


def verge_beds(sites, roads):
    """Low shrubs on the outside of a guardrail, clear of traffic and doors."""
    beds = []
    for i,road,line in roads:
        if road['c'] != 'motorway':
            continue
        rng = Random(88220 + i)
        s = 5.0
        while s < line.length - 5:
            p,a,b = (line.interpolate(t) for t in (s, s-4, s+4))
            theta = math.atan2(b.y-a.y, b.x-a.x)
            angle = round(math.degrees(theta)) % 180
            for back in (5.6, 8.4, 11.1, 14.4):
                off = road['edge'] + back
                x,z = round(p.x - math.sin(theta)*off,1), round(p.y + math.cos(theta)*off,1)
                if sites.take(box(x,z,6.3,2.45,angle), .45):
                    beds.append([x,z,angle])
                    break
            s += rng.uniform(7.8,14.4)
    return beds


def roadside(file, data, scene=None, only=None):
    """only: indices into scene['roads'], when a map grows."""
    scene = scene or context(data)
    sites = Sites(file, data, scene)
    roads = list(corridors(scene, only))
    candidates = fill(sites, data, roads)
    lots = context({**data, 'edgeLots': candidates}, '--edge-lots')
    fronts = shopfronts(sites, scene, data, roads, lots)
    print('Roadside buildings', len(lots), dict(Counter(data['types'][p[-1]] for p in lots)), 'shopfronts', len(fronts))
    return {'edgeLots': lots, 'shopfronts': fronts, 'vergeBeds': verge_beds(sites, roads)}
