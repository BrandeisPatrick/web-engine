"""Dual carriageways, bridge intervals and merge geometry on the selected OSM traces."""
import math
from itertools import pairwise
from shapely.geometry import LineString, Point
from shapely.ops import substring

from routes import NODES, MOUTHS, project, smooth


def at(line, d):
    return tuple(line.interpolate(max(0, min(d, line.length))).coords[0])


def unit(p, q):
    size = max(.001, math.dist(p, q))
    return (q[0] - p[0])/size, (q[1] - p[1])/size


def tangent(line, d):
    return unit(at(line, d-3), at(line, d+3))


def shift(p, v, distance):
    return tuple(a + b*distance for a,b in zip(p, v))


def ease(t):
    t = max(0, min(t, 1))
    return t*t*(3 - 2*t)


def curve(p, a, b, q, n=14):
    def sample(t):
        u = 1 - t
        return tuple(u**3*i + 3*t*u*u*j + 3*t*t*u*k + t**3*l for i,j,k,l in zip(p,a,b,q))
    return [sample(i/n) for i in range(n+1)]


def lanes(line, right, downtown):
    n = math.ceil(line.length / 11)
    pts = []
    for j in range(n+1):
        s = line.length*j/n
        x,z = at(line, s)
        dx,dz = unit(at(line,s-14),at(line,s+14))
        shift_m = 10.75
        if downtown and s < 340:
            # The existing five-lane approaches diverge at the Brookwood split.
            mouth = MOUTHS['i85n' if right>0 else 'i85s']
            fx,fz = line.coords[0]
            w = ease(s/340)
            pts.append((x + (mouth[0]-fx)*(1-w) - right*dz*shift_m*w, z + (mouth[1]-fz)*(1-w) + right*dx*shift_m*w))
        else:
            width = shift_m*ease(min(s,line.length-s)/126)
            pts.append((x - right*dz*width, z + right*dx*width))
    return LineString(pts if right>0 else pts[::-1]).simplify(.56)


def ramp(line, d, junction, entering):
    # Measure the divergence from the curved mainline, not its chord. That keeps both
    # branches on the right of a bend even when the road turns back towards the ramp.
    e = line.project(Point(junction))
    dx,dz = tangent(line,e)
    base = at(line,e)
    delta = (junction[0]-base[0], junction[1]-base[1])
    along, width = dx*delta[0]+dz*delta[1], dx*delta[1]-dz*delta[0]
    assert width > 0
    def pos(u):
        t = d + (e-d)*(1-(1-u)**1.38)
        f = u*(.34+.66*u)
        dx,dz = unit(at(line,t-25),at(line,t+25))
        if u>.8:
            dx,dz = tangent(line,e)
        return shift(at(line,t),(along*dx-width*dz,along*dz+width*dx),f)
    p = [pos(i/32) for i in range(32)] + [junction]
    return LineString(p[::-1] if entering else p).simplify(.29)


def freeways(net, streets):
    """Build carriageways from the same reference line. Split only at real connections,
    carrying the freeway over intersecting local streets within a 300 m bridge interval."""
    def to(k): return project(NODES[k])
    east = net.express('Stone Mountain Freeway', NODES['us78'], NODES['gateF'])
    # Turn the last part of the eastbound run onto the park approach instead of continuing to Snellville.
    tail = east.length-345
    p = at(east, tail)
    q = to('gateN')
    east = LineString([*substring(east,0,tail).coords[:-1], *curve(p, shift(p,tangent(east,tail),225),
                        (q[0]-10,q[1]-203),q,19)])
    lines = [
        ('Northeast Expressway', net.express('Northeast Expressway', (-150,-3586), NODES['i85'])),
        ('Georgia 400', net.express('T Harvey Mathis Parkway',NODES['ga400'],NODES['hwyH'],'Turner McDonald Parkway')),
        ('Stone Mountain Freeway', east),
    ]
    diamond = [('ndhB','ndhR'), ('briarC','clairB')]
    splits = {}
    for name,median in lines:
        downtown = name == 'Northeast Expressway'
        for side in (1,-1):
            line = lanes(median,side,downtown)
            cuts = {0, line.length}
            decks = []
            for keys,street,opts in streets:
                x = line.intersection(street)
                if x.is_empty: continue
                if not isinstance(x,Point):
                    raise ValueError((name,keys,x))
                d = line.project(x)
                if min(d,line.length-d)<38: continue
                decks.append((d-155,d+155))
                if keys not in diamond or not downtown: continue
                # Half diamonds for each direction. Only the ramp terminals carry signals.
                a = street.project(median.intersection(street))
                dx,dz = tangent(line,d)
                u,v = tangent(street,a)
                c = a + math.copysign(82,dx*v-dz*u)
                assert 45 < c < street.length-45
                junction = at(street,c)
                splits.setdefault(keys,[]).append(c)
                for entering, mark in [(False,d-327),(True,d+327)]:
                    cuts.add(mark)
                    title = name if entering else opts['n']
                    yield ramp(line,mark,junction,entering),dict(c='motorway_link',n=title,l=1,o=1)
            for a,b in decks: cuts.update([a,b])
            # Taper to two lanes where the motorway feeds a regular street. The north end of
            # the existing Connector instead keeps two independent through connections.
            start = not downtown or side<0
            end = not downtown or side>0
            if start: cuts.add(155)
            if end: cuts.add(line.length-155)
            for a,b in pairwise(sorted(cuts)):
                if b-a < 1: raise ValueError((name,a,b))
                link = (start and a==0) or (end and b==line.length)
                style = dict(c='motorway_link' if link else 'motorway', n=name, l=2 if link else 3, o=1)
                if any(i<=(a+b)/2<=j for i,j in decks):
                    style.update(b=1,ly=1,g=[1,1],ease=18)
                yield substring(line,a,b).simplify(.6),style
    for keys,street,opts in streets:
        for a,b in pairwise([0,*sorted(splits.get(keys,[])),street.length]):
            yield substring(street,a,b),opts
