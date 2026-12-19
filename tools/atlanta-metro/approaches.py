"""Three pairs of freeway ends that became interior streets when the downtown outline grew."""
import math
from itertools import pairwise
from shapely import STRtree
from shapely.geometry import LineString, Point
from shapely.ops import substring

from express import at, ease, ramp, tangent, unit

I20 = 'Ralph David Abernathy Freeway'
# Outgoing and returning motorway ends in city.json. The third point is on the target
# cross street, close to the freeway centre. Pair the two simplified ramp terminals.
EXTENSIONS = [
    (I20, (-341.4,1676.4), (-346.7,1695.5), (-1635,2152), 'Northside Drive Southwest'),
    (I20, (462.4,1919.9), (467,1903.4), (3819,1708), 'Moreland Avenue Southeast'),
    ('Downtown Connector', (-145.8,2274.2), (-108.2,2269.9), (-141,2646), 'Ralph David Abernathy Boulevard'),
]


def pair(net, name, out, back, centre, target):
    # Smooth the two actual, separately traced carriageways about a common median.
    outbound = net.express(name, out, centre)
    inbound = net.express(name, centre, back)
    def middle(t):
        p, q = at(outbound, t*outbound.length), at(inbound, (1-t)*inbound.length)
        return tuple((x+y)*.5 for x,y in zip(p,q))
    n = math.ceil((outbound.length+inbound.length)/24)
    median = LineString([middle(k/n) for k in range(n+1)])
    s = target.project(Point(centre))
    u,v = tangent(target, s)
    fx,fz = tangent(median, median.length)
    right = math.copysign(1,fx*v-fz*u)
    for side, start in ((1,out), (-1,back)):
        distance = s + side * right * (20 if name != I20 else 23)
        finish = at(target,distance)
        points = []
        for k in range(n+1):
            d = k*median.length/n
            x,z = at(median,d)
            dx,dz = unit(at(median,d-38),at(median,d+38))
            half = 10.75 if name == I20 else 17.5
            first,last = 1-ease(d/140), 1-ease((median.length-d)/160)
            pt = (x - side*dz*half, z + side*dx*half)
            a,b = median.coords[0],median.coords[-1]
            # Approach each control with enough distance for both lanes to fan out.
            points.append((pt[0]+(start[0]-a[0]+side*dz*half)*first+
                           (finish[0]-b[0]+side*dz*half)*last,
                           pt[1]+(start[1]-a[1]-side*dx*half)*first+
                           (finish[1]-b[1]-side*dx*half)*last))
        points[0],points[-1] = start, finish
        yield LineString(points if side>0 else points[::-1]).simplify(.42),distance,side


def approaches(net, lines, joins):
    # Short residential streets meet old blocks without parking strips at the narrow approach.
    for i,(line,style) in enumerate(lines):
        if style['c'] != 'residential' or line.length>32: continue
        if line.coords[0] in ((-1418.1,-1382.4),(-998.4,1400.0)):
            lines[i] = line,dict(style,w=6)
    index = STRtree([line for line,_ in lines])
    # A single diamond gives both directions of I-20 access to the street grid at
    # Boulevard. Keep the existing split at the south end by Glenwood Avenue.
    boulevard = index.nearest(Point(2070,1915))
    cross, cstyle = lines[boulevard]
    assert cstyle['n']=='Boulevard Southeast' and cross.coords[0][1]>1900
    north = cross.project(Point(2070,1842))
    extra = []
    for name,out,back,centre,street in EXTENSIONS:
        k = index.nearest(Point(centre))
        target,style = lines[k]
        assert style['n'] == street, (style,centre)
        junctions = [0,target.length]
        joins.update([out,back])
        for line,stop,side in pair(net,name,out,back,centre,target):
            junctions.append(stop)
            end = line.length
            spans = []
            # Continue over each cross street with enough room for the vertical curves.
            for j in index.query(line,predicate='intersects'):
                if j==k: continue
                for p in getattr((hit:=line.intersection(lines[j][0])),'geoms',[hit]):
                    d = line.project(p)
                    spans.append((max(0,d-161), min(end,d+161)))
            decks = []
            for a,b in sorted(spans):
                if decks and a < decks[-1][1]+96: decks[-1][1] = max(b,decks[-1][1])
                else: decks.append([a,b])
            cuts = {0,end,end-148 if side>0 else 148}
            if name == I20 and out[0]>0:
                across = line.project(line.intersection(cross))
                junction = at(cross,0 if side>0 else north)
                for entering,mark in ((False,across-295),(True,across+295)):
                    cuts.add(mark)
                    title = name if entering else cstyle['n']
                    extra.append((ramp(line,mark,junction,entering),
                                  dict(c='motorway_link',n=title,destination=title,l=1,o=1)))
            for a,b in decks: cuts.update([a,b])
            for a,b in pairwise(sorted(cuts)):
                link = b==end if side>0 else a==0
                lanes = 3 if name==I20 else (4 if side>0 else 5)
                props = dict(n=name,c='motorway_link' if link else 'motorway',l=2 if link else lanes,o=1)
                if link and side>0:
                    props.update(n=street,destination=street)
                if any(x<=(a+b)/2<=y for x,y in decks):
                    props.update(b=1,ly=1,g=[int(a>0),int(b<end)],ease=18)
                extra.append((substring(line,a,b),props))
        splits = [(substring(target,a,b),style) for a,b in pairwise(sorted(junctions))]
        lines[k] = splits[0]
        extra.extend(splits[1:])
    lines[boulevard] = substring(cross,0,north),cstyle
    extra.append((substring(cross,north,cross.length),cstyle))
    return lines+extra
