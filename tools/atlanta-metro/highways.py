"""Atlanta's freeways: carriageways, interchanges, exits and which road passes over which.

Each freeway is traced by its route number on both OSM carriageways. Both sides are then laid out
around the middle of the two, because the survey's gaps and lane shifts are too narrow once the
outer map is compressed. Interchanges are drawn for play, a trumpet where a freeway ends on another
and a cloverleaf where both go on, with one bridge place each. Over and under come from the OSM levels.
"""
import json
import math
from collections import defaultdict
from itertools import pairwise

import networkx as nx
from shapely import STRtree
from shapely.geometry import LineString, Point
from shapely.ops import substring

from corridors import node, survey
from express import at, curve, ease, shift, tangent, unit
from routes import MOUTHS, NODES, plain, project, smooth

I20, CONNECTOR = 'Ralph David Abernathy Freeway', 'Downtown Connector'
METRES = 111319.49, 111319.49*math.cos(math.radians(33.7606))
HALF = 10.75                 # from the median to a carriageway's centre, three lanes
DECK = 155                   # half a bridge interval: 6 % grades with room for the vertical curves


def ll(lat, lon):
    return (lon+84.3905)*METRES[1], (33.7606-lat)*METRES[0]


# key: title, route numbers in OSM, lanes, controls (survey frame)
FREEWAYS = {
    'I-285': ('The Perimeter', 'I 285', 4, [ll(33.80,-84.4925), ll(33.8915,-84.4595), ll(33.912,-84.3575), ll(33.892,-84.259),
              ll(33.8135,-84.2525), ll(33.7115,-84.2355), ll(33.66,-84.33), ll(33.6345,-84.3965), ll(33.62,-84.46), ll(33.6985,-84.4995), ll(33.80,-84.4925)]),
    'I-75N': ('Interstate 75', 'I 75', 4, [ll(33.7985,-84.3975), ll(33.8915,-84.4595)]),
    'I-20W': (I20, 'I 20', 3, [ll(33.7455,-84.3945), ll(33.7655,-84.4925)]),
    'I-20E': (I20, 'I 20', 3, [ll(33.7433,-84.3855), ll(33.7115,-84.2355)]),
    'I-75S': ('Interstate 75', 'I 75|I 85|Downtown Connector', 4, [ll(33.7402,-84.3920), ll(33.69,-84.403), ll(33.6345,-84.3965)]),
    'I-85S': ('Interstate 85', 'I 85', 3, [ll(33.69,-84.403), ll(33.625,-84.4465)]),
    'GA-166': ('Langford Parkway', 'GA 166', 3, [ll(33.6985,-84.3990), ll(33.6985,-84.4995)]),
}
REFS = {**{k: v[1].split('|') for k, v in FREEWAYS.items()}, 'I-85N': ['I 85'], 'GA-400': ['GA 400'], 'US-78': ['US 78'], 'I-75S': ['I 75', 'I 85']}

# freeway, street, which side of the street has ramps: 'lo' towards the start of the freeway, 'hi' away from it
EXITS = [
    ('I-85N', 'North Druid Hills Road', 'both'), ('I-85N', 'Clairmont Road', 'both'), ('I-85N', 'Chamblee Tucker Road', 'both'),
    ('I-75N', 'Northside Drive Northwest', 'lo'), ('I-75N', 'Howell Mill Road Northwest', 'hi'), ('I-75N', 'Northside Parkway Northwest', 'hi'),
    ('GA-400', 'Sidney Marcus Boulevard', 'hi'),
    ('US-78', 'Mountain Industrial Boulevard', 'both'),
    ('I-20W', 'Northside Drive Southwest', 'lo'), ('I-20W', 'Joseph E. Lowery Boulevard', 'both'), ('I-20W', 'Martin Luther King Junior Drive Southwest', 'both'), ('I-20W', 'Hamilton E Holmes Drive', 'both'),
    ('I-20E', 'Boulevard Southeast', 'both'), ('I-20E', 'Moreland Avenue Southeast', 'both'), ('I-20E', 'Glenwood Avenue Southeast', 'hi'), ('I-20E', 'Candler Road', 'both'),
    ('I-75S', 'University Avenue', 'both'), ('I-75S', 'Cleveland Avenue', 'both'), ('I-75S', 'Central Avenue', 'both'),
    ('I-85S', 'Metropolitan Parkway Southwest', 'hi'), ('I-85S', 'Virginia Avenue', 'both'),
    ('GA-166', 'Lee Street Southwest', 'both'), ('GA-166', 'Campbellton Road Southwest', 'lo'),
    ('I-285', 'James Jackson Parkway', 'both'), ('I-285', 'Marietta Boulevard Northwest', 'both'), ('I-285', 'Paces Ferry Road', 'both'), ('I-285', 'Cobb Parkway', 'lo'),
    ('I-285', 'Northside Drive', 'both'), ('I-285', 'Roswell Road', 'both'), ('I-285', 'Ashford Dunwoody Road', 'both'),
    ('I-285', 'Peachtree Industrial Boulevard', 'both'), ('I-285', 'Buford Highway', 'both'), ('I-285', 'Lavista Road', 'both'),
    ('I-285', 'Lawrenceville Highway', 'lo'), ('I-285', 'East Ponce de Leon Avenue', 'hi'), ('I-285', 'Memorial Drive Southeast', 'both'),
    ('I-285', 'Covington Highway', 'both'), ('I-285', 'Glenwood Avenue Southeast', 'both'), ('I-285', 'Candler Road', 'both'),
    ('I-285', 'Moreland Avenue Southeast', 'both'), ('I-285', 'Jonesboro Road Southeast', 'both'), ('I-285', 'Central Avenue', 'lo'),
    ('I-285', 'Main Street', 'both'), ('I-285', 'Camp Creek Parkway', 'both'), ('I-285', 'Cascade Road Southwest', 'both'),
    ('I-285', 'Martin Luther King Junior Drive Southwest', 'both'), ('I-285', 'Donald Lee Hollowell Parkway Northwest', 'both'),
]
# Past the Perimeter (grow.py): where a freeway goes on to, the street it ends on there, the interchange with
# I-285 as a cloverleaf (which road is on top, metres from the crossing to its right turns: along I-285, along it), and its exits.
# (Interstate 85 south meets it almost side by side: no room for four loops, it still ends there.)
ONWARD = {      # controls in the survey frame, the last one past the street
    'I-75N': ([(-7669,-15734), (-8773,-18063), (-11226,-20580)], 'South Marietta Parkway', 'I-285', {}),
    'I-85N': ([(13553,-15632), (16915,-16853), (21408,-19558)], 'Indian Trail Lilburn Road', 'I-285',
              dict(D=520, far={'I-85N+in': 400, 'I-85N-out': 400, 'I-285+out': 1000, 'I-285-in': 1000})),
    'I-20W': ([(-12667,-661), (-14932,-1352)], 'Fulton Industrial Boulevard', 'I-20W',
              dict(D=500, far={'I-285+out': 820, 'I-20W+in': 620, 'I-20W-in': 620})),
    'I-20E': ([(16011,5458), (22546,6384)], 'Panola Road', 'I-20E', dict(D=600)),
    'I-75S': ([(-746,15917), (2177,19844)], 'Central Avenue', 'I-285', {}),
    'GA-400': ([(3012,-19246), (3184,-21848), (5022,-27073)], 'Northridge Road', None, {}),
}
# How far before the old end the new course starts, where it turns too sharply for the usual 60 m.
ONWARD_BACK = {'I-20W': 260}
# An exit in the way of a cloverleaf: the street has one on Interstate 285 next to it.
ONWARD_CLOSED = {('I-20W', 'Martin Luther King Junior Drive Southwest')}
ONWARD_EXITS = [('I-75N', 'Windy Hill Road', 'hi'), ('I-75N', 'Delk Road', 'both'), ('I-85N', 'Jimmy Carter Boulevard', 'both'),
                ('GA-400', 'Abernathy Road Northeast', 'hi'), ('I-20E', 'Wesley Chapel Road', 'hi'), ('I-75S', 'Forest Parkway', 'hi')]
# Where the survey's level cannot be kept in the compressed frame: see grade().
LEVELS = {
    # Hammond Drive is a bridge over Georgia 400. The ramps to the Perimeter start right there and cannot
    # climb out of a cutting and over Interstate 285 in the shorter distance here.
    ('GA-400', 'Hammond Drive'): 1, ('I-285', 'Hammond Drive'): 1,
    # Langford Parkway climbs over the Perimeter 390 m past Campbellton Road, too close to pass under it first.
    ('GA-166', 'Campbellton Road Southwest'): 1,
}


class Path:
    """One carriageway or ramp in its direction of travel, with the places that cut it into roads."""
    def __init__(self, key, points, style, group=None):
        self.key, self.group = key, group or key
        self.line = points if isinstance(points, LineString) else LineString(points)
        self.styles = [(0, style)]
        self.nodes = {0: node(self.line.coords[0]), self.line.length: node(self.line.coords[-1])}
        self.gores, self.decks, self.events = [], [], []
        self.raised = [False, False]          # the end continues a deck of another road
        self.pins = []
        self.open = [False, False]            # the end runs on into the downtown map
        self.city = 0                         # 1 / -1: starts / ends on a deck of the downtown map

    def extend(self, before=(), after=()):
        """Run on over an interchange, keeping what is already marked."""
        old = self.line.length
        self.line = LineString([*before, *self.line.coords, *after])
        d = self.line.project(Point(self.nodes[0])) if len(before) else 0
        inside = {s+d: p for s, p in self.nodes.items() if .01 < s < old-.01}
        self.styles = [(0 if not i else s+d, t) for i, (s, t) in enumerate(self.styles)]
        self.gores = [s+d for s in self.gores]
        self.nodes = {0: node(self.line.coords[0]), **inside, self.line.length: node(self.line.coords[-1])}

    def mark(self, s, gore=False):
        near = min(self.nodes, key=lambda v: abs(v-s))
        if abs(near-s) < .5: s = near
        elif min(abs(near-s), 99) < 9: raise ValueError(('nodes too close', self.key, near, s))
        else: self.nodes[s] = node(self.line.interpolate(s).coords[0])
        if gore: self.gores.append(s)
        return self.nodes[s]

    def restyle(self, s, **change):
        """From s on. Later changes keep their own values."""
        base = max((v for v in self.styles if v[0] <= s), key=lambda v: v[0])[1]
        self.styles = sorted([v for v in self.styles if v[0] != s] + [(s, {**base, **change})], key=lambda v: v[0])

    def style(self, s):
        return max((v for v in self.styles if v[0] <= s), key=lambda v: v[0])[1]

    def pieces(self):
        L = self.line.length
        # Next to a deck the height of a ramp follows the freeway's, so it needs as many points.
        dense = [(0, 130)]*self.raised[0] + [(L-130, L)]*self.raised[1] if len(self.gores) == 0 else []
        for a, b in dense:
            extra = [a + k*4 for k in range(int((b-a)/4)+1)]
            marks = sorted({*(self.line.project(Point(q)) for q in self.line.coords), *(max(0, min(L, v)) for v in extra)})
            thin = [marks[0]]
            for v in marks[1:]:
                if v-thin[-1] > 1.6: thin.append(v)
            thin[-1] = L
            self.line = LineString([self.line.interpolate(v).coords[0] for v in thin])
            L = self.line.length
        cuts = dict(self.nodes)
        for s in [s for s, _ in self.styles] + [e for d in self.decks for e in d[:2]]:
            if min(abs(s-c) for c in cuts) > .5: cuts[s] = node(self.line.interpolate(s).coords[0])
        for a, b in pairwise(sorted(cuts)):
            if b-a < 8: raise ValueError(('short piece', self.key, a, b, sorted(cuts)))
            p = [q for q in substring(self.line, a, b).coords[1:-1] if min(math.dist(q, cuts[a]), math.dist(q, cuts[b])) > 3]
            style = dict(self.style((a+b)/2))
            for i, j, ly in self.decks:
                if i-.5 <= a and b <= j+.5:
                    style.update(b=1, ly=ly, g=[int(abs(a-i) < .5 and not (a < .5 and self.raised[0])), int(abs(b-j) < .5 and not (b > L-.5 and self.raised[1]))], ease=18)
            yield LineString([cuts[a], *p, cuts[b]]), style


def trace(net, refs, controls):
    """Vertices of one carriageway, following the route number from control to control."""
    refs = set(refs)
    def good(d): return d['k'] == 'motorway' and (refs & set(d['ref'].split(';')) or d['n'] in refs) and 'Express Lanes' not in d['n']
    known = {u for e in net.freeway.edges(data=True) if good(e[2]) for u in e[:2]}
    near = [sorted(known, key=lambda q: math.dist(q, p))[:24] for p in controls]
    cost = lambda u, v, d: d['d']*(1 if good(d) else 6)
    # Best total over the vertices near each control, on the right side of the road.
    best = {p: (3*math.dist(p, controls[0]), [p]) for p in near[0]}
    for i in range(1, len(controls)):
        reach, step = math.dist(controls[i-1], controls[i])*2.2+3000, {}
        for p, (sofar, way) in best.items():
            dist, paths = nx.single_source_dijkstra(net.freeway, p, cutoff=reach, weight=cost)
            for q in near[i]:
                if q not in dist: continue
                total = sofar + dist[q] + 3*math.dist(q, controls[i])
                if q not in step or total < step[q][0]: step[q] = total, way + paths[q][1:]
        # Only the closest few are worth following further.
        best = dict(sorted(step.items(), key=lambda v: v[1][0])[:5])
    return min(best.values(), key=lambda v: v[0])[1]


def median(net, refs, controls):
    """The middle of the two carriageways in the game frame, smoothed for high speed."""
    there, back = (LineString([project(p) for p in trace(net, refs, c)]) for c in (controls, controls[::-1]))
    n = math.ceil(there.length/22)
    pts = []
    for i in range(n+1):
        p = at(there, there.length*i/n)
        q = back.interpolate(back.project(Point(p))).coords[0]
        pts.append(((p[0]+q[0])/2, (p[1]+q[1])/2))
    # Sweep through the bends. The survey's are tighter in the compressed frame.
    m, closed = len(pts), math.dist(controls[0], controls[-1]) < 1
    if closed: m -= 1
    swept = []
    for i in range(m):
        reach = 6 if closed else min(6, i, m-1-i)
        w = [(k, math.exp(-(k*22/48)**2/2)) for k in range(-reach, reach+1)]
        total = sum(v for _, v in w)
        swept.append(tuple(sum(pts[(i+k) % m if closed else i+k][a]*v for k, v in w)/total for a in (0, 1)))
    if closed: swept.append(swept[0])
    return LineString(swept).simplify(.25)


def offset(line, side, half=HALF, city=None, blend=140, taper=(0, 0)):
    """A carriageway: half metres right of the median in its own direction. It leaves the downtown
    map at the point city, or both sides narrow to one point at a street (taper)."""
    n = math.ceil(line.length/11)
    pts = []
    for j in range(n+1):
        s = line.length*j/n
        x, z = at(line, s)
        dx, dz = unit(at(line, s-14), at(line, s+14))
        w = (half(s) if callable(half) else half) * (ease(s/126) if taper[0] else 1) * (ease((line.length-s)/126) if taper[1] else 1)
        p = (x - side*dz*w, z + side*dx*w)
        if city:
            if j == 0: first = p
            f = 1 - ease(s/blend)
            p = p[0] + (city[0]-first[0])*f, p[1] + (city[1]-first[1])*f
        pts.append(p)
    if city: pts[0] = city
    return LineString(pts if side > 0 else pts[::-1]).simplify(.5)


def leave(line, s, run=130, off=23, side=1, along=False):
    """Points of a ramp that drifts off to one side of a carriageway from s on, or runs on beside it."""
    out = []
    for i in range(9):
        u = i/8
        t = s + run*u
        dx, dz = unit(at(line, t-20), at(line, t+20))
        out.append(shift(at(line, t), (-dz*side, dx*side), off*(ease(u) if along else u*(.34+.66*u))))
    return out


def join(line, s, run=130, off=23, side=1, along=False):
    back = LineString(line.coords[::-1])
    return leave(back, line.length-s, run, off, -side, along)[::-1]


def spline(*knots):
    """Smooth arcs through (point, direction) knots, close to circular between them."""
    pts = [knots[0][0]]
    for (p, u), (q, v) in pairwise(knots):
        k = .36*math.dist(p, q)
        n = max(4, math.ceil(math.dist(p, q)/9))
        pts += curve(p, shift(p, u, k), shift(q, v, -k), q, n)[1:]
    return pts


def end_knot(pts): return pts[-1], unit(pts[-3], pts[-1])
def start_knot(pts): return pts[0], unit(pts[0], pts[2])


def section(line, a, b):
    """Part of a line, without vertices that almost touch its new ends."""
    p = list(substring(line, a, b).coords)
    return LineString([p[0], *[q for q in p[1:-1] if min(math.dist(q, p[0]), math.dist(q, p[-1])) > 1.4], p[-1]])


def points(g):
    return [q.coords[0] for q in getattr(g, 'geoms', [g]) if q.geom_type == 'Point']


def link(a, b, *knots):
    """leave() points, free knots, join() points as one line."""
    mid = spline(end_knot(a), *knots, start_knot(b))
    return LineString([*a, *mid[1:-1], *b]).simplify(.3)


def slip(line, s, junction, entering, off=21, turn=None, run=150):
    """A ramp to a street that first keeps beside the main line. turn swings it away from the freeway at the street."""
    a = join(line, s, run, off) if entering else leave(line, s, run, off)
    p = a[0] if entering else a[-1]
    u = unit(junction, p) if entering else unit(p, junction)
    if turn is not None:
        x, z = tangent(line, line.project(Point(junction)))
        k = turn if entering else -turn
        u = unit((0,0), (x - k*z, z + k*x))
    end = junction, u
    return LineString([*spline(end, start_knot(a))[:-1], *a] if entering else [*a, *spline(end_knot(a), end)[1:]]).simplify(.3)


class Highways:
    def __init__(self, net, file, streets, onward=()):
        """onward: the keys of ONWARD that go on past the Perimeter."""
        self.net, self.streets, self.paths, self.onward = net, streets, [], onward
        self.medians, self.cross, self.titles = {}, {}, {}
        self.levels = levels(file)
        self.layout()
        self.interchanges()
        for spec in EXITS + [e for e in ONWARD_EXITS if e[0] in onward]:
            if spec[0] not in onward or spec[:2] not in ONWARD_CLOSED: self.exit(*spec)
        for s in streets:
            if s.free: self.trim(s)

    # ---- main lines
    def add(self, key, points, style, group=None):
        p = Path(key, points, style, group)
        self.paths.append(p)
        return p

    def freeway(self, key, title, lanes, line, half=HALF, cities=(None, None), blend=140, taper=(0, 0)):
        style = dict(n=title, c='motorway', l=lanes, o=1)
        there, back = offset(line, 1, half, cities[0], blend, taper), offset(line, -1, half, cities[1], blend, taper)
        if key in self.onward:
            # The part to the Perimeter as it was, the rest from 60 m short of it.
            line, rest = self.further(key, line)
            taper, wide = (0, 1), half(1e6) if callable(half) else half
            one, two = offset(rest, 1, wide, taper=taper), offset(rest, -1, wide, taper=taper)
            seam = lambda l, r: LineString([q for q in l.coords if rest.project(Point(q)) < 45] + [q for q in r.coords if rest.project(Point(q)) > 75])
            there = seam(there, one)
            back = LineString(seam(LineString(back.coords[::-1]), LineString(two.coords[::-1])).coords[::-1])
        self.medians[key], self.titles[key] = line, title
        a = self.add(key+'+', there, style, key)
        b = self.add(key+'-', back, style, key)
        a.open[0] = b.open[1] = bool(cities[0])
        for p, first, last in ((a, *taper), (b, *taper[::-1])):
            # Two lanes where the freeway feeds an ordinary street.
            L = p.line.length
            if first: p.styles = [(0, dict(style, c='motorway_link', l=2)), (155, style)]
            if last: p.restyle(L-155, c='motorway_link', l=2)
        return a, b

    def layout(self):
        net = self.net
        def cut(line, a, b): return substring(line, line.project(Point(a)), line.project(Point(b)))
        road = {}
        for key, (title, refs, lanes, controls) in FREEWAYS.items():
            road[key] = median(net, refs.split('|'), controls)
        gate, far = NODES['gateF'], project(NODES['gateN'])
        east = net.express('Stone Mountain Freeway', NODES['us78'], gate)
        # Turn onto the park approach instead of continuing to Snellville.
        tail = east.length - 345
        p = at(east, tail)
        east = LineString([*substring(east, 0, tail).coords[:-1], *curve(p, shift(p, tangent(east, tail), 225), (far[0]-10, far[1]-203), far, 19)])
        road['US-78'] = east
        road['I-85N'] = net.express('Northeast Expressway', (-150,-3586), survey((6495,-7799)))
        road['GA-400'] = net.express('T Harvey Mathis Parkway', NODES['ga400'], survey(self.street('Mount Vernon Highway', (1618,-10060))), 'Turner McDonald Parkway')
        ring = road['I-285']
        def meet(k, near):
            """End a freeway exactly on the median of the one it runs into."""
            x = min(points(road[k].intersection(ring)), key=lambda q: math.dist(q, near), default=None)
            return x or ring.interpolate(ring.project(Point(near))).coords[0]
        for k in ('I-75N', 'I-85N', 'I-20W', 'I-20E', 'I-75S', 'I-85S', 'GA-166'):
            line = road[k]
            x = meet(k, line.coords[-1])
            d = line.project(Point(x))
            body = [q for q in substring(line, 0, d).coords if math.dist(q, x) > 40]
            road[k] = LineString([*body, x])
        # Interstate 20 crosses at 45 degrees in the survey, too sharp for the short ramps here.
        line = substring(road['I-20W'], 0, road['I-20W'].project(Point(-5890,150)))
        x = ring.intersection(LineString([(-6230,-140), (-6900,-275)])).coords[0]
        road['I-20W'] = smooth([*line.coords, (-6230,-140), x], 90, 1)
        for p in self.freeway('I-285', FREEWAYS['I-285'][0], 4, ring, 12.5):
            seam = node(p.line.coords[0])
            p.line = LineString([seam, *p.line.coords[1:-1], seam])
            p.nodes = {0: seam, p.line.length: seam}
        # Wider between the carriageways where Interstate 75 leaves from the median.
        half = lambda s: HALF + 6.6*(1-ease((s-520)/200))
        self.freeway('I-85N', 'Northeast Expressway', 3, road['I-85N'], half, cities=(MOUTHS['i85n'], MOUTHS['i85s']), blend=340)
        self.freeway('US-78', 'Stone Mountain Freeway', 3, east, taper=(1, 1))
        for k, a, b in (('I-20W', (-341.4,1676.4), (-346.7,1695.5)), ('I-20E', (462.4,1919.9), (467,1903.4))):
            mid = (a[0]+b[0])/2, (a[1]+b[1])/2
            body = [q for q in cut(road[k], mid, road[k].coords[-1]).coords if math.dist(q, mid) > 60]
            pair = self.freeway(k, I20, 3, smooth([mid, *body], 40, .4), cities=(a, b))
            if k == 'I-20W': pair[0].city, pair[1].city, pair[0].raised[0], pair[1].raised[1] = 1, -1, True, True
        a, b = (-145.8,2274.2), (-108.2,2269.9)
        mid = (a[0]+b[0])/2, (a[1]+b[1])/2
        body = [q for q in cut(road['I-75S'], mid, road['I-75S'].coords[-1]).coords if math.dist(q, mid) > 60]
        self.freeway('I-75S', CONNECTOR, 4, smooth([mid, *body], 40, .4), 12.5, cities=(a, b))
        start = LineString(road['I-75S'].coords).intersection(road['GA-166'])
        x = min(points(start), key=lambda q: math.dist(q, (-1055,5569)))
        west = road['GA-166']
        west = substring(west, west.project(Point(x)), west.length)
        self.freeway('GA-166', FREEWAYS['GA-166'][0], 3, LineString([x, *[q for q in west.coords[1:] if math.dist(q, x) > 40]]))
        # Interstate 85 leaves the Connector south of Langford Parkway.
        # Bend it 25 m wider past Metropolitan Parkway: the decks there and over Cleveland Avenue
        # need 250 m between them to come down to the ground and climb again.
        line = LineString([shift(q, (-.55,-.83), 25*max(0, 1-(math.dist(q, (-1300,6140))/330)**2)**2) for q in road['I-85S'].segmentize(12).coords]).simplify(.1)
        self.freeway('I-85S', 'Interstate 85', 3, substring(line, line.project(Point(-890,6066)), line.length))
        line = road['GA-400']
        if 'GA-400' in self.onward: self.freeway('GA-400', 'Georgia 400', 3, substring(line, 170, line.length-20))
        else:
            # It ends at the junction with Mount Vernon Highway.
            last = self.streets_near('Mount Vernon Highway', line.coords[-1])
            self.freeway('GA-400', 'Georgia 400', 3, LineString([*substring(line, 170, line.length-20).coords, last]), taper=(0, 1))
        line = road['I-75N']
        self.freeway('I-75N', 'Interstate 75', 4, substring(line, line.project(Point(-610,-4395)), line.length), 12.5)

    def further(self, key, line):
        """The median past the Perimeter, up to the junction with the street the freeway ends on there: the whole of it,
        and the new part with the last metres of the old one."""
        controls, street, _, _ = ONWARD[key]
        out = median(self.net, REFS[key], [survey(at(line, line.length-700)), *controls])
        out = substring(out, out.project(Point(line.coords[-1]))+140, out.length)
        road = min((s for s in self.streets if s.style['n'] == street and s.line.intersects(out)), key=lambda s: s.line.distance(Point(out.coords[-1])))
        hit = min(points(road.line.intersection(out)), key=lambda q: out.project(Point(q)))
        last = road.mark(road.line.project(Point(hit)))
        back = ONWARD_BACK.get(key, 60)
        old = substring(line, 0, line.length-back)
        rest = smooth([*substring(line, line.length-back-60, line.length-back).coords, *substring(out, 0, out.project(Point(hit))-30).coords, last], 90, .8)
        rest = substring(rest, rest.project(Point(old.coords[-1])), rest.length)
        return LineString([*old.coords, *rest.coords[1:]]), LineString([old.coords[-1], *rest.coords[1:]])

    def street(self, name, near):
        """A point on a main street (game frame)."""
        s = min((s for s in self.streets if s.style['n'] == name), key=lambda s: s.line.distance(Point(near)))
        return s.line.interpolate(s.line.project(Point(near))).coords[0]

    def streets_near(self, name, near):
        s = min((s for s in self.streets if s.style['n'] == name), key=lambda s: s.line.distance(Point(near)))
        return s.mark(s.line.project(Point(near)))

    def path(self, key): return next(p for p in self.paths if p.key == key)

    # ---- where freeways meet
    def ramp(self, key, line, title, lanes=1, group=None):
        return self.add(key, line, dict(n=title, c='motorway_link', l=lanes, o=1, destination=title), group)

    def trumpet(self, bar, stem, end='hi', variant='A', over='stem', e=62, dn=(335, 335), ds=335, loop=56):
        """The stem ends on the bar. One loop, one long left turn around it, two right turns. Variant A puts the
        loop on the left behind the bar (bar to stem), B on the right (stem to bar)."""
        X = self.medians[stem].coords[-1 if end == 'hi' else 0]
        inn, out = (self.path(stem+k) for k in ('+-' if end == 'hi' else '-+'))
        plus, minus = self.path(bar+'+'), self.path(bar+'-')
        d = unit(at(inn.line, inn.line.length-40), inn.line.coords[-1])
        r = -d[1], d[0]
        t = tangent(plus.line, plus.line.project(Point(X)))
        near, far = (plus, minus) if t[0]*r[0]+t[1]*r[1] > 0 else (minus, plus)
        m = 1 if variant == 'A' else -1
        P = lambda x, y: (X[0] + r[0]*x*m + d[0]*y, X[1] + r[1]*x*m + d[1]*y)
        U = lambda x, y: (r[0]*x*m + d[0]*y, r[1]*x*m + d[1]*y)
        F = far.line if m > 0 else LineString(far.line.coords[::-1])
        sx, back = F.project(Point(X)), lambda s: s if m > 0 else F.length-s
        a = leave(F, sx+e, 95, 24, m)
        rel = a[-1][0]-X[0], a[-1][1]-X[1]
        px, py = (rel[0]*r[0]+rel[1]*r[1])*m, rel[0]*d[0]+rel[1]*d[1]
        h, top, big = HALF, py + 2*loop, loop + 30
        small = min(loop, max(35, -px-h-10))
        inner = spline(end_knot(a), (P(px-loop, py+loop), U(0,1)), (P(px, top), U(1,0)), (P(-h-small, top), U(1,0)),
                       (P(-h, top-small), U(0,-1)), (P(-h, 14), U(0,-1)))
        q = P(px-big*.87, py+loop+big*.5)
        s3 = sx - (px - big*.87) + 105 + 120
        b = join(F, s3, 120, 24, m)
        first = max(16, top+30-100)
        outer = spline((P(h, 14), U(0,1)), (P(h, first), U(0,1)), (P(h-100, top+30), U(-1,0)), (P(px, top+30), U(-1,0)),
                       (q, U(-.5,-.87)), start_knot(b))
        inner, outer = [*a[:-1], *inner], [*outer, *b[1:]]
        lanes, name, other = 4 if stem == 'I-75N' or stem == 'I-75S' else 3, self.titles[stem], self.titles[bar]
        inn_end = inn.line.length
        thin = lambda p: list(LineString(p).simplify(.3).coords)
        if m > 0: out.extend(before=thin(inner)); inn.extend(after=thin(outer))
        else: out.extend(before=thin(outer[::-1])); inn.extend(after=thin(inner[::-1]))
        out_start = out.line.project(Point(P(-h if m > 0 else h, 0)))
        for s in (sx+e, s3): far.mark(back(s), True)
        # The two right turns.
        si, so, sn = inn_end-ds, out_start+ds, near.line.project(Point(X))
        one = self.ramp(f'{stem}>{bar}:in', link(leave(inn.line, si), join(near.line, sn+dn[0])), other, 1, stem)
        two = self.ramp(f'{stem}>{bar}:out', link(leave(near.line, sn-dn[1]), join(out.line, so)), name, 1, bar)
        for path, d in ((inn, si), (out, so), (near, sn+dn[0]), (near, sn-dn[1])): path.mark(d, True)
        # The right turn takes the outer lane with it, and two lanes go on over the bar as a ramp.
        main = dict(n=name, c='motorway', l=lanes, o=1)
        inn.restyle(si, l=lanes-1)
        inn.restyle(inn_end-165, n=other, c='motorway_link', l=2, destination=other)
        away = [v for v in out.styles if v[0] > so]
        out.styles = [(0, dict(n=name, c='motorway_link', l=2, o=1, destination=name)), (out_start+165, dict(main, l=lanes-1)), (so, main), *away]
        self.stack(stem if over == 'stem' else bar, bar if over == 'stem' else stem)

    def stack(self, upper, lower): self.cross[upper, lower] = 1

    def cloverleaf(self, a, b, over, e=52, D=440, far={}):
        """Two freeways that both go on: four loops inside four right turns."""
        X = points(self.medians[a].intersection(self.medians[b]))[0]
        sides = [self.path(k+s) for k in (a, b) for s in '+-']
        made = []
        for c in sides:
            t = tangent(c.line, c.line.project(Point(X)))
            r = -t[1], t[0]
            P = lambda x, y: (X[0] + r[0]*x + t[0]*y, X[1] + r[1]*x + t[1]*y)
            U = lambda x, y: (r[0]*x + t[0]*y, r[1]*x + t[1]*y)
            for o in sides:
                if o.group == c.group: continue
                u = tangent(o.line, o.line.project(Point(X)))
                turn = u[0]*r[0] + u[1]*r[1]
                s, v = c.line.project(Point(X)), o.line.project(Point(X))
                if turn < 0:     # to the left: a loop of 270 degrees to the right
                    # A circle through both ramp ends, centred on the bisector of the corner.
                    for f in range(e, 260, 8):
                        p, q = leave(c.line, s+f, 75, 22), join(o.line, v-f, 75, 22)
                        if math.dist(p[-1], q[0]) > 100: break
                    half = shift(p[-1], (q[0][0]-p[-1][0], q[0][1]-p[-1][1]), .5)
                    mid = unit(X, half)
                    centre = shift(half, mid, 27)
                    w = math.dist(centre, p[-1])
                    turn = lambda a: (mid[0]*math.cos(a)-mid[1]*math.sin(a), mid[0]*math.sin(a)+mid[1]*math.cos(a))
                    line = link(p, q, *[(shift(centre, turn(a), w), turn(a+math.pi/2)) for a in (-1.1, 0, 1.1)])
                    made.append((c, s+f, o, v-f, line))
                else:
                    D1, D2 = far.get(c.key+'in', D), far.get(o.key+'out', D)
                    p, q = leave(c.line, s-D1, 120, 26), join(o.line, v+D2, 120, 26)
                    half = (p[-1][0]+q[0][0])/2, (p[-1][1]+q[0][1])/2
                    line = link(p, q, (half, unit(p[-1], q[0])))
                    made.append((c, s-D1, o, v+D2, line))
        for i, (c, s, o, v, line) in enumerate(made):
            self.ramp(f'{a}x{b}:{i}', line, self.titles[o.group], 1, c.group)
            c.mark(s, True); o.mark(v, True)
        self.stack(over, b if over == a else a)

    def interchanges(self):
        self.brookwood()
        self.south_split()
        self.buckhead()
        self.trumpet('I-75S', 'GA-166', end='lo', variant='A', over='stem', dn=(225, 335), ds=520)
        for stem, variant, over in (('I-75N', 'B', 'bar'), ('I-85N', 'B', 'bar'), ('I-20E', 'A', 'bar'), ('I-75S', 'B', 'bar'), ('I-85S', 'A', 'bar'), ('I-20W', 'B', 'stem')):
            if stem in self.onward: self.cloverleaf('I-285', stem, ONWARD[stem][2], **ONWARD[stem][3])
            else: self.trumpet('I-285', stem, variant=variant, over=over)
        self.trumpet('I-285', 'GA-166', variant='A', over='stem', ds=305)
        self.cloverleaf('I-285', 'GA-400', 'I-285', D=520, far={'GA-400-in': 565, 'GA-400+out': 565})
        self.cloverleaf('I-285', 'US-78', 'I-285')

    def brookwood(self):
        """Interstate 75 runs up the median of Interstate 85, then under its southbound side."""
        north, south, mid = self.path('I-85N+'), self.path('I-85N-'), self.medians['I-85N']
        n75, s75 = self.path('I-75N+'), self.path('I-75N-')
        a = leave(north.line, 100, 150, 17.3, -1, True)
        lane = [at(mid, s) for s in range(290, 400, 12)]
        way = [*a[:-1], *lane]
        n75.extend(before=[*way, *spline(end_knot(way), start_knot(list(n75.line.coords)))[1:-1]])
        n75.restyle(0, c='motorway_link', l=2, destination='Interstate 75')
        n75.styles = [n75.styles[0], (330, dict(n='Interstate 75', c='motorway', l=2, o=1)), (900, dict(n='Interstate 75', c='motorway', l=4, o=1)),
                      *[v for v in n75.styles if v[0] > 900]]
        north.mark(100, True)
        north.pins.append((16, 32, 1))        # up from the cutting in Midtown
        north.open[0] = False
        north.styles[0:1] = [(0, dict(north.styles[0][1], l=5)), (100, north.styles[0][1])]
        s = south.line.length - 140
        b = join(south.line, s, 170, 26)
        end = s75.line.length
        s75.extend(after=[*spline(end_knot(list(s75.line.coords)), start_knot(b))[1:-1], *b])
        s75.restyle(end-420, l=2)
        s75.restyle(s75.line.length-200, c='motorway_link', l=2, n=CONNECTOR, destination=CONNECTOR)
        south.mark(s, True)
        south.restyle(s, l=5)
        self.stack('I-85N', 'I-75N')

    def south_split(self):
        """Interstate 85 joins the Connector from the west: a right exit and a left turn over it."""
        down, up = self.path('I-75S+'), self.path('I-75S-')
        west, east = self.path('I-85S+'), self.path('I-85S-')
        s = down.line.project(Point(-835,5834))
        a = leave(down.line, s, 130, 26)
        west.extend(before=[*a, *spline(end_knot(a), (( -752,5985), unit((0,0), (.02,1))), start_knot(list(west.line.coords)))[1:-1]])
        west.styles = [(0, dict(n='Interstate 85', c='motorway_link', l=2, o=1, destination='Interstate 85')), (330, west.styles[0][1])]
        down.mark(s, True)
        t = up.line.project(Point(-890,5735))
        b = join(up.line, t, 130, 26)
        end = east.line.length
        east.extend(after=[*spline(end_knot(list(east.line.coords)), ((-640,6058), unit((0,0),(1,-.06))), ((-486,5925), unit((0,0),(-.1,-1))), start_knot(b))[1:-1], *b])
        east.restyle(end-60, c='motorway_link', l=2, n=CONNECTOR, destination=CONNECTOR)
        up.mark(t, True)
        # (each with the taper at its far end, where Interstate 75 goes on past the Perimeter)
        down.styles = [(d, dict(v, n='Interstate 75') if d > s else v) for d, v in down.styles]
        down.restyle(s, n='Interstate 75')
        up.styles = [(d, dict(v, n='Interstate 75')) for d, v in up.styles if d < t] + [(t, up.styles[-1][1])]
        self.titles['I-75S'] = 'Interstate 75'
        self.stack('I-85S', 'I-75S')

    def buckhead(self):
        """Georgia 400 begins on Interstate 85: northbound on a bridge over it, southbound beside it."""
        north, south, mid = self.path('I-85N+'), self.path('I-85N-'), self.medians['I-85N']
        up, down = self.path('GA-400+'), self.path('GA-400-')
        def beside(line, a, b, off):
            return [shift(at(line, s), (-tangent(line, s)[1], tangent(line, s)[0]), off) for s in range(int(a), int(b), 14)]
        # Both links pass Piedmont Road and Lindbergh Drive next to the main lines.
        s, first = (north.line.project(Point(p)) for p in ((1545,-4930), (2075,-5120)))
        way = [*leave(north.line, s, 150, 25, along=True), *beside(north.line, s+165, first, 25)]
        up.extend(before=[*way, *spline(end_knot(way), start_knot(list(up.line.coords)))[1:-1]])
        style = dict(n='Georgia 400', c='motorway', l=3, o=1)
        up.styles = [(0, dict(style, c='motorway_link', l=2, destination='Georgia 400')), (up.line.project(Point(2085,-5640)), style),
                     (up.line.length-155, dict(style, c='motorway_link', l=2))]
        north.mark(s, True)
        t, last = (south.line.project(Point(p)) for p in ((1545,-4960), (2000,-5110)))
        way = [*beside(south.line, last, t-160, 25), *join(south.line, t, 150, 25, along=True)]
        end = down.line.length
        down.extend(after=[*spline(end_knot(list(down.line.coords)), start_knot(way))[1:-1], *way])
        down.restyle(end-60, c='motorway_link', l=2, n='Northeast Expressway', destination='Northeast Expressway')
        south.mark(t, True)
        self.stack('GA-400', 'I-85N')

    # ---- streets
    def exit(self, key, name, sides):
        """A half diamond on one or both sides of a street. Ramps end 82 m out, or at the junction there."""
        mid = self.medians[key]
        found = [(s, x) for s in self.streets if s.style['n'] == name for x in points(s.line.intersection(mid))
                 or points(s.line.intersection(self.path(key+'+').line))]
        if not found:
            print('No crossing', key, name)
            return
        street, x = found[0]
        a, above = street.line.project(Point(x)), self.street_level(key, name, x) > 0
        for p in (self.path(key+'+'), self.path(key+'-')):
            hit = min(points(p.line.intersection(street.line)), key=lambda q: math.dist(q, x), default=None)
            if not hit:
                print('Only one side crosses', key, name)
                continue
            d = p.line.project(Point(hit))
            u, v = tangent(p.line, d), tangent(street.line, a)
            sine = u[0]*v[1] - u[1]*v[0]
            reach = 82/max(.62, abs(sine))
            near = [s for s in street.nodes if s not in (0,) and not (street.free and s == street.line.length)
                    and .72*reach < math.copysign(1, sine)*(s-a) < 1.7*reach]
            c = min(near, key=lambda s: abs(s-a)) if near else a + math.copysign(reach, sine)
            for entering in (False, True):
                side = 'hi' if (p.key[-1] == '+') == entering else 'lo'
                if sides not in ('both', side): continue
                # A shorter ramp where another one follows closely, a longer one to leave before a cutting starts.
                station = min((d + (r if entering else -r) for r in (327 if above else 350, 262)), key=lambda s: -min([330, *[abs(s-g) for g in p.gores]]))
                junction = street.at(c)
                title = p.style(station)['n'] if entering else name
                beside = lambda l: min(p.line.distance(Point(q)) for q in l.coords if abs(p.line.project(Point(q))-d) < 165)
                run = 118 if abs(station-d) > 300 else 92
                off = 21 + 10*(1-abs(sine))
                far = lambda l: [q for q in points(l.intersection(street.line)) if math.dist(q, junction) > 2]
                # Past its first 26 m the ramp is off the street's paving, or the solver lifts it over that street.
                hugs = lambda l: any(street.line.distance(Point(q)) < 10 for q in (l if entering else LineString(l.coords[::-1])).segmentize(4).coords
                                     if 26 < math.dist(q, junction) < 90)
                # A slanted street: set off along the freeway, clear of the street.
                line, spare = None, None
                for further in (0, 50, 100, 150):
                    if further and near: break
                    at = c + math.copysign(further, c-a)
                    junction = street.at(at)
                    ways = [slip(p.line, station + (further if entering else -further), junction, entering, off, turn, run) for turn in (None, 0, .25, .5, -.2, -.4)]
                    line = next((l for l in ways if not far(l) and not hugs(l) and beside(l) >= 12), None)
                    if line: break
                    spare = spare or next((l for l in ways if not far(l)), None)
                if not line and spare:
                    line, at, further, junction = spare, c, 0, street.at(c)
                    print('A ramp hugs its street', key, name, side)
                if further and line:
                    station += further if entering else -further
                    print('A ramp', further, 'm further along', key, name, side)
                if line is None:
                    print('No room for a ramp', key, name, side)
                    continue
                street.mark(at)
                if beside(line) < 12: print('Tight ramp', key, name, side, round(beside(line), 1))
                self.ramp(f'{key}/{name}:{side}{p.key[-1]}', line, title, 1, key)
                p.mark(station, True)

    def trim(self, s):
        """End a road just past a freeway at its last ramp."""
        last = max(d for d in s.nodes if d < s.line.length-.5)
        hits = [s.line.project(Point(x)) for m in self.medians.values() for x in points(m.intersection(s.line))]
        if not hits or last < max(hits):
            print('No far ramp', s.style['n'], s.nodes[s.line.length])
            return
        s.line = substring(s.line, 0, last)
        end = s.nodes[last]
        s.nodes = {d: p for d, p in s.nodes.items() if d < last-.1}
        s.nodes[s.line.length] = end

    # ---- over and under
    def street_level(self, key, name, p):
        """1: the freeway is above this street in the survey, -1: the street is above."""
        k = key.split('/')[0].split('>')[0].split('x')[0].rstrip('+-')
        if (k, name) in LEVELS: return LEVELS[k, name]
        refs = set(REFS.get(k, ()))
        best = None
        for q, ref, street, level in self.levels:
            d = math.dist(p, q)
            cost = d + (0 if refs & ref else 60) + (0 if street == plain(name) else 90)
            if cost < 190 and (best is None or cost < best[0]): best = cost, level
        return best[1] if best else 1

    def inner(self):
        """Freeways that the local grid near downtown passes over or under."""
        return [(self.path(k+'+').line, self.path(k+'-').line) for k in ('I-20W', 'I-20E', 'I-75S')]

    def reserve(self):
        """Lines and areas that keep local streets away."""
        inner = {id(l) for pair in self.inner() for l in pair}
        mains = [p.line for p in self.paths if id(p.line) not in inner]
        # A street has no junctions on its bridge over a freeway.
        zones = []
        for s in self.streets:
            for p in self.paths:
                for x in points(p.line.intersection(s.line)):
                    if min(p.line.project(Point(x)), p.line.length-p.line.project(Point(x))) < 1: continue
                    d = s.line.project(Point(x))
                    zones.append(substring(s.line, max(0, d-42), min(s.line.length, d+42)).buffer(15, cap_style='flat'))
        return mains, zones

    def grade(self, lines):
        """Decks for every crossing. Returns all roads: the given streets, bridges cut out, and the freeways."""
        tree = STRtree([l for l, _ in lines])
        spots = []       # one per street and place: members are (path, s, block, d)
        for p in self.paths:
            p.events, p.tall = [], []
            for j in tree.query(p.line, predicate='intersects'):
                line, style = lines[j]
                for x in points(p.line.intersection(line)):
                    s, d = p.line.project(Point(x)), line.project(Point(x))
                    if min(s, p.line.length-s) < 1: continue      # a ramp ends on its street
                    spot = next((t for t in spots if t['n'] == style['n'] and math.dist(t['x'], x) < 130), None)
                    if not spot:
                        rank = ['residential', 'unclassified', 'tertiary', 'secondary', 'primary', 'trunk'].index(style['c'])
                        spot = dict(n=style['n'], x=x, rank=rank, members=[], fixed=False, key=p.key)
                        spots.append(spot)
                    u, v = tangent(p.line, s), tangent(line, d)
                    slant = max(.3, abs(u[0]*v[1]-u[1]*v[0]))
                    side = {4: 7.2, 6: 11}.get(style['l'], 5)
                    room = (13 + side*math.sqrt(1-min(1, slant)**2))/slant + 3.5
                    spot['members'].append((p, s, j, d, room))
        for t in spots:
            t['up'] = self.street_level(t['key'], t['n'], t['x']) > 0
            if not t['up'] and not self.spans(t, lines):
                t['up'] = t['fixed'] = True
            t['room'] = max(m[4] for m in t['members'])
            for p, s, *_ in t['members']: p.events.append((s, t))
        # Freeways over freeways.
        stacked = []
        ptree = STRtree([p.line for p in self.paths])
        for i, p in enumerate(self.paths):
            for j in ptree.query(p.line, predicate='intersects'):
                q = self.paths[j]
                if j <= i: continue
                for x in points(p.line.intersection(q.line)):
                    if any(math.dist(x, n) < 6 for n in [*p.nodes.values(), *q.nodes.values()]): continue
                    if (p.group, q.group) in self.cross: up, low = p, q
                    elif (q.group, p.group) in self.cross: up, low = q, p
                    else:
                        print('Freeways touch', p.key, q.key, node(x))
                        continue
                    a, b = up.line.project(Point(x)), low.line.project(Point(x))
                    stacked.append((up, a, low, b))
                    up.events.append((a, dict(n=low.key, up=True, fixed=True, rank=9)))
                    low.events.append((b, dict(n=up.key, up=None, fixed=True, rank=9)))
        self.settle(spots, lines)
        for p in self.paths: p.decks = self.decks(p, [(s, 1) for s, t in p.events if t['up']])
        for up, a, low, b in stacked:
            if any(i < b < j for i, j, _ in low.decks): up.tall.append(a)
        for p in self.paths:
            if p.tall: p.decks = self.decks(p, [(s, 2 if min(abs(s-a) for a in p.tall) < 1 else 1) for s, t in p.events if t['up']])
        self.descend()
        for k in self.medians: self.returns(k)
        out, bridged = [], defaultdict(list)
        for t in spots:
            if t['up']: continue
            for j in {m[2] for m in t['members']}:
                bridged[j].append(self.span(t, j))
        for j, (line, style) in enumerate(lines):
            cuts = [0]
            for a, b in sorted(bridged.get(j, ())): cuts += [a, b]
            cuts.append(line.length)
            for k, (a, b) in enumerate(pairwise(cuts)):
                if j not in bridged: out.append((line, style))
                else: out.append((section(line, a, b), dict(style, b=1, ly=1, g=[1,1]) if k % 2 else style))
        self.spots = spots
        for p in self.paths: out += p.pieces()
        return out

    def spans(self, t, lines):
        """Whether the street has room for its bridge between two junctions."""
        for j in {m[2] for m in t['members']}:
            a, b = self.span(t, j)
            if a < 9 or b > lines[j][0].length-9: return False
        return True

    @staticmethod
    def span(t, j):
        """The part of a street that hangs over a freeway, longer where they cross at a slant."""
        d = [m[3:] for m in t['members'] if m[2] == j]
        return min(d-r for d, r in d), max(d+r for d, r in d)

    def settle(self, spots, lines):
        """A freeway climbs at 6 %. Where two crossings are too close for the levels of the survey, the
        smaller street takes the level of the other."""
        self.changed = []
        for _ in range(60):
            worst = None
            for p in self.paths:
                events = sorted(p.events, key=lambda e: e[0])
                for (a, t), (b, u) in pairwise(events):
                    if {t['up'], u['up']} != {True, False}: continue
                    if b-a < 290 and (worst is None or b-a < worst[0]): worst = b-a, p, t, u
            if not worst: return
            gap, p, t, u = worst
            free = [v for v in (t, u) if not v['fixed']]
            if not free:
                print('Levels too close', p.key, t['n'], u['n'], round(gap))
                t['up'] = u['up'] = True
                continue
            low = min(free, key=lambda v: (v['rank'], v['n']))
            other = u if low is t else t
            low['up'] = other['up']
            low['fixed'] = True
            if not low['up'] and not self.spans(low, lines):
                low['up'] = True
                print('No room for either level', p.key, low['n'], other['n'], round(gap))
            self.changed.append((p.key, low['n'], 'over' if low['up'] else 'under', other['n'], round(gap)))

    def decks(self, p, climbs):
        L, out = p.line.length, []
        reach = lambda ly: DECK + 130*(ly-1)
        spans = [(max(0, s-reach(ly)), min(L, s+reach(ly)), ly, s) for s, ly in climbs]
        if p.city: spans.append((0, 150, 1, 0) if p.city > 0 else (L-150, L, 1, L))
        for a, b, ly, s in sorted(spans):
            if out and a < out[-1][1]+96: out[-1] = [out[-1][0], max(b, out[-1][1]), max(ly, out[-1][2]), out[-1][3], s]
            else: out.append([a, b, ly, s, s])
        fixed = sorted({*p.nodes, *[v for v, _ in p.styles]})
        for d in out:
            # Start or end at a ramp when that leaves room to climb, and never just next to one.
            for v in fixed:
                if d[0] < v <= d[3]-108 and v-d[0] < 46: d[0] = v
                if d[4]+108 <= v < d[1] and d[1]-v < 46: d[1] = v
            for g in p.gores:
                if 0 < d[0]-g < 60: d[0] = g
                if 0 < g-d[1] < 60: d[1] = g
                # Past a ramp in the air the deck needs its full length to come down smoothly.
                if d[0]+20 < g <= d[3]: d[0] = max(0, min(d[0], g-160))
                if d[4] <= g < d[1]-20: d[1] = min(L, max(d[1], g+160))
            if p.key[:-1] not in self.medians:
                # A ramp climbs next to its freeway from the start.
                if d[0] < 160: d[0] = 0
                if L-d[1] < 160: d[1] = L
            for k in (0, 1):
                near = min(fixed, key=lambda v: abs(v-d[k]))
                if abs(near-d[k]) < 14: d[k] = near
        return [tuple(d[:3]) for d in out if d[1]-d[0] > 20]

    def returns(self, key):
        """Where a freeway is back at street level after passing under a street: a short bridge over nothing,
        side by side on both carriageways. Between streets within 900 m of each other it stays down."""
        mid = self.medians[key]
        pair = [self.path(key+'+'), self.path(key+'-')]
        for p in pair: p.decks += p.pins
        marks = []       # per side: (station on the median, level, spot)
        for p in pair: marks.append(sorted(((mid.project(Point(at(p.line, s))), t['up'], t) for s, t in p.events), key=lambda m: m[0]))
        streets = {id(m[2]): m[2] for side in marks for m in side if m[1] is False}
        for spot in streets.values():
            where = [m[0] for side in marks for m in side if m[2] is spot]
            first = 125 + round(2*spot['room'])
            for k in (1, -1):
                edge = max(where) if k > 0 else min(where)
                go = []
                for p, side in zip(pair, marks):
                    ahead = sorted(((m-edge)*k, up) for m, up, t in side if (m-edge)*k > 0 and t is not spot)
                    rest = mid.length-edge if k > 0 else edge
                    town = k < 0 and (p.open[0] if p.key[-1] == '+' else p.open[1])
                    if ahead and ahead[0][1] is False and ahead[0][0] < 900 or not ahead and town and rest < 900: continue
                    go.append(p)
                for d in range(first, first+60, 3):
                    c = edge + k*(d+7)
                    if not 12 < c < mid.length-12: break
                    q = Point(at(mid, c))
                    spans = []
                    for p in go:
                        s = p.line.project(q)
                        if p.line.distance(q) > 40: continue
                        cuts = sorted({*p.nodes, *[v for v, _ in p.styles], *[e for i in p.decks for e in i[:2]]})
                        if any(i-8 < s+7 and s-7 < j+8 for i, j, _ in p.decks): continue
                        if not 18 < s < p.line.length-18 or any(s-16 < v < s+16 for v in cuts): break
                        spans.append((p, s))
                    else:
                        for p, s in spans: p.decks.append((s-7, s+7, 1))
                        break

    def descend(self):
        """Ramps that leave a deck or land on one come down on a deck of their own."""
        gores = defaultdict(list)
        for p in self.paths:
            for s in p.gores: gores[p.nodes[s]].append((p, s))
        self.aloft = []
        for _ in range(2):
            for p in self.paths:
                L = p.line.length
                for end, s in ((0, 0), (1, L)):
                    for q, v in gores.get(p.nodes[s], ()):
                        hit = next(((i, j, ly) for i, j, ly in q.decks if i+2 < v < j-2), None)
                        if q is p or not hit or p.raised[end]: continue
                        i, j, ly = hit
                        run = min(190, max(70, min(j-v, v-i)+20))
                        p.raised[end] = True
                        self.aloft.append((p.key, q.key, node(p.nodes[s]), round(min(j-v, v-i))))
                        new = [0, run, ly] if not end else [L-run, L, ly]
                        rest = []
                        for d in p.decks:
                            if d[0] < new[1]+96 and d[1] > new[0]-96: new = [min(d[0], new[0]), max(d[1], new[1]), max(d[2], ly)]
                            else: rest.append(d)
                        if new[1] > L-14: new[1] = L
                        if new[0] < 14: new[0] = 0
                        p.decks = sorted([*rest, tuple(new)])


def levels(file):
    """Every place in the survey where a freeway and a named street cross: position, routes, street, level."""
    def layer(t):
        try: v = int(t.get('layer', '0').split(';')[0])
        except ValueError: v = 0
        return v or int(t.get('bridge', 'no') != 'no') - int(t.get('tunnel', 'no') not in ('no', 'building_passage'))
    fast, slow = [], []
    for row in open(file):
        if '"highway":' not in row: continue
        _, t, p = json.loads(row)
        kind = t.get('highway', '')
        if len(p) < 2: continue
        if kind == 'motorway': fast.append((LineString(p), t))
        elif 'name' in t and kind in ('trunk', 'primary', 'secondary', 'tertiary', 'residential', 'unclassified'): slow.append((LineString(p), t))
    tree = STRtree([l for l, _ in slow])
    out = []
    for l, t in fast:
        for j in tree.query(l, predicate='crosses'):
            other, u = slow[j]
            above = layer(t) - layer(u)
            for x in points(l.intersection(other)):
                if above: out.append((project(x), set(t.get('ref', '').split(';')), plain(u['name']), int(math.copysign(1, above))))
    return out


if __name__ == '__main__':
    import sys
    from corridors import network
    from routes import Network, surface
    net = Network(sys.argv[1])
    streets = network(net, list(surface(net)))
    hw = Highways(net, sys.argv[1], streets)
    roads = [dict(t, p=[node(p) for p in l.coords]) for l, t in hw.grade([b for s in streets for b in s.blocks()])]
    json.dump(dict(roads=roads), open(sys.argv[2], 'w'))
    for c in hw.changed: print('level', *c)
    print('ramps on decks', len(hw.aloft), hw.aloft)
    print('high', [(p.key, [node(at(p.line, a)) for a in p.tall]) for p in hw.paths if p.tall])
