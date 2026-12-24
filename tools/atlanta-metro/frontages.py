"""Populate open street edges using the existing Atlanta models.

The mapped footprints remain in their original slots. Supplemental lots use
the types on their block and face the direction of the projected OSM road.
These are stand-ins for the game, not individual surveyed addresses.
"""
from collections import Counter, defaultdict
from pathlib import Path
from random import Random
import json
import math
import subprocess

import shapely as sh
from shapely.geometry import Polygon, LineString

from lots import box
from routes import project


def context(data, *args):
    script = Path(__file__).resolve().parents[2] / 'samples/atlanta-drive/metro/street-context.mjs'
    raw = subprocess.check_output(['node', str(script), *args], input=json.dumps(data).encode())
    return json.loads(raw)


def reserves(file):
    """Preserve large grounds even where the in-game park clips the curb."""
    for line in open(file):
        if not any(tag in line for tag in ('"leisure":', '"landuse":', '"natural":')):
            continue
        _,tag,p = json.loads(line)
        if len(p)<4 or p[0]!=p[-1]: continue
        if (tag.get('leisure') not in ('park','garden','pitch','playground','golf_course','stadium','nature_reserve','track','recreation_ground','sports_centre')
                and tag.get('natural') not in ('water','wetland')
                and tag.get('landuse') not in ('cemetery','recreation_ground','railway','reservoir','forest')):
            continue
        shape = Polygon([project(pt) for pt in p])
        if shape.area > 80 and shape.is_valid: yield shape


def protected(scene, file):
    # RoadStyle includes the actual parking lanes, cycle tracks and sidewalks.
    shapes = list(reserves(file))
    for r in scene['roads']:
        if len(r['p'])<2: continue
        freeway = (r.get('c') or '').startswith('motorway')
        clear = 8 if freeway else 4 if r['bridge'] else 1.45
        shapes.append(LineString(r['p']).buffer(r['edge']+clear, quad_segs=3))
    for r in scene['rail']:
        if len(r['p'])>1: shapes.append(LineString(r['p']).buffer(5))
    for b in scene['open']:
        if len(b.get('p',[]))<3: continue
        shapes.append(Polygon(b['p'], b.get('hl')))
    for b in scene['buildings']:
        if len(b.get('p',[]))<3: continue
        shapes.append(Polygon(b['p']).buffer(2.75, quad_segs=2))
        if 'yard' in b:
            a,c,width = b['yard']
            shapes.append(LineString([a,c]).buffer(width,cap_style='flat'))
    for s in scene['signs']:
        a = (s['x'],s['z'])
        b = (s['x']+s['vx'],s['z']+s['vz'])
        shapes.append(LineString([a,b]).buffer(6))
    return sh.STRtree(shapes)


def neighbourhood(scene):
    grid=defaultdict(Counter)
    for b in scene['buildings']:
        p=b.get('p')
        if not p: continue
        x,z=p[0]
        grid[math.floor(x/92),math.floor(z/92)][b.get('t')]+=1
    def count(x,z):
        a,c=math.floor(x/92),math.floor(z/92)
        nearby=Counter()
        for u in range(a-1,a+2):
            for v in range(c-1,c+2):
                items=grid.get((u,v))
                if items: nearby.update(items)
        return nearby
    return count


def use(r,x,z,nearby,rng):
    residential = r.get('c') in ('residential','living_street','unclassified')
    local = r.get('c')=='tertiary'
    houses = nearby['house']+nearby['detached']+nearby['residential']
    business = nearby['retail']+nearby['office']+nearby['commercial']
    emory = math.hypot(x-4860,z+2840)
    if emory<460 and z<-2530:
        return 'university' if rng.random()<.7 else 'apartments'
    if 3520<x<5550 and -2570<z<-945 and (residential or local or houses>business):
        return 'house' if rng.random()<.93 else 'apartments'
    if residential:
        if nearby['apartments']>houses+1 and rng.random()<.63: return 'apartments'
        if business>houses+3 and rng.random()<.45: return 'retail'
        return 'house'
    if (local or houses>business*1.7) and houses>=business and rng.random()<.74:
        return 'house'
    if nearby['university']>3 and rng.random()<.42: return 'university'
    v=rng.random()
    if v<.29: return 'apartments'
    if v<.51 and (nearby['office'] or r.get('c')=='primary'): return 'office'
    return 'retail'


def sizes(kind,rng):
    if kind=='house': return rng.randint(10,15),rng.randint(9,14),rng.randint(5,9),rng.randint(5,9)
    if kind=='retail': return rng.randint(17,28),rng.randint(11,17),rng.choice((5,6,8,9)),rng.randint(3,7)
    if kind=='apartments':return rng.randint(19,29),rng.randint(13,18),rng.choice((10,12,14,16)),rng.randint(4,8)
    if kind=='office':return rng.randint(19,31),rng.randint(13,21),rng.choice((11,14,18,22,26)),rng.randint(3,7)
    return rng.randint(20,32),rng.randint(14,22),rng.choice((11,14,17)),rng.randint(7,12)


def street_lots(file, data, scene=None, only=None, gap=(3.7,7.3)):
    """only: indices into scene['roads'], when a map grows and the lots of its old streets stay."""
    scene = scene or context(data)
    blocked = protected(scene,file)
    near = neighbourhood(scene)
    outline = Polygon(data['charted'][0],data['chartHoles']).buffer(-5)
    sh.prepare(outline)
    lots = []
    ways = []
    for i,r in enumerate(scene['roads']):
        if only is not None and i not in only: continue
        if r.get('c') not in ('primary','secondary','tertiary','residential','unclassified','living_street','road'): continue
        if len(r['p']) < 2 or r['bridge']: continue
        line=LineString(r['p'])
        if line.length<22: continue
        ways.append((i,r,line))
    grid=defaultdict(list)
    def place(x,z,w,d,angle,h,kind):
        cx,cz=math.floor(x/40),math.floor(z/40)
        # The park ring, the original landmark precinct, and campus gates.
        if ((x-11391)/622)**2+((z+2622)/539)**2<1: return False
        if math.hypot(x-4850,z+2650)<67: return False
        if -560<x<640 and -1580<z<1160: return False
        rect=box(x,z,w,d,angle)
        if not outline.contains(rect) or len(blocked.query(rect,predicate='intersects')): return False
        margin=3.9 if kind=='house' else 2.1
        for a in range(cx-1,cx+2):
            for b in range(cz-1,cz+2):
                for other in grid.get((a,b),()):
                    if rect.distance(other)<margin: return False
        grid[cx,cz].append(rect)
        lots.append([x,z,w,d,angle,h,data['types'].index(kind)])
        return True

    # Work from the centreline in metres. Face each shop or house toward the
    # sidewalk, with an independent rhythm on opposite sides of one street.
    for i,r,line in ways:
        for side in (-1,1):
            rng=Random((i+81477)*3+side)
            s=10+rng.uniform(0,9)
            while s < line.length-8:
                mid=line.interpolate(s)
                x0,z0=mid.coords[0]
                kind=use(r,x0,z0,near(x0,z0),rng)
                w,d,h,lawn=sizes(kind,rng)
                a,b=line.interpolate(s-6),line.interpolate(s+6)
                theta=math.atan2(b.y-a.y,b.x-a.x)
                dx,dz=math.cos(theta),math.sin(theta)
                angle=round(math.degrees(theta)+(180 if side>0 else 0))%360
                # Try a smaller frontage when a corner of the first one is
                # already occupied. A short step after a miss picks up gaps.
                for span,depth,back in ((w,d,lawn),(max(9,round(w*.71)),max(8,round(d*.78)),max(4,lawn-2))):
                    offset = side*(r['edge']+back+depth/2)
                    x,z = round(x0-dz*offset),round(z0+dx*offset)
                    if place(x,z,span,depth,angle,h,kind):
                        s+=span+rng.uniform(*(gap(x0,z0) if callable(gap) else gap))
                        break
                else: s+=6.6
    lots.sort(key=lambda p:(p[0]//250,p[1]//250,p[0],p[1]))
    print('Street lots',len(lots),dict(Counter(data['types'][p[-1]] for p in lots)))
    return lots
