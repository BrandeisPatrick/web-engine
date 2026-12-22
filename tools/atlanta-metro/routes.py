"""Corridors selected on the OSM road graph, in the original Atlanta bake frame.

A control is a hint near an intersection in the Georgia extract (metres east, south).
Each leg follows the connected ways, including short unnamed connectors. Combine parallel
ways on surface streets. Keep two distinct one-way carriageways on the freeways. Local
widths, lane counts, signal timing, interchange layout and short splices are for play.
"""
import json
import math
import re
from collections import defaultdict, Counter
from pathlib import Path
from itertools import pairwise

import networkx as nx
from shapely.geometry import LineString, Point
from shapely.ops import substring

BASE = Path(__file__).resolve().parents[2] / 'samples/public/atlanta/map'
CITY = json.loads((BASE / 'city.json').read_text())
# Keep the original projection inside downtown. Ease to 38% radial scale
# outside it. Road widths, cars and the height of a floor always stay in metres.
def project(p):
    r = math.hypot(*p)
    d = max(0, r - 4250)
    scale = 1 if not d else (4250 + .38*d + .62*480*(1 - math.exp(-d/480))) / r
    return tuple(round(x*scale, 2) for x in p)


# The first six controls are the actual boundary vertices in city.json. The others
# tie the street graph together, with the same point even at a divided junction.
MOUTHS = {
    'north': (411.6, -3497.3), 'pied': (1232.1, -3109.5),
    'briar': (3844.7, -1544.4), 'ponce': (3973.4, -1503.5),
    'i85n': (-112.7, -3589), 'i85s': (-189.1, -3583.8),
}
NODES = {**MOUTHS,
    'brook': (-247, -4790), 'peachL': (277, -6931), 'buck': (981, -8774),
    'rosP': (725, -10432), 'rosG': (1094, -15786), 'rosH': (1063, -17646),
    'rosJ': (1056, -18314), 'springs': (1053, -18502),
    'circle': (709, -18452), 'circleH': (564, -17644), 'blue': (841, -18286),
    'circleG': (720, -18267), 'green': (1054, -18205),
    'glenH': (2451, -17626), 'hwyH': (3021,-17631), 'ashH': (4748, -17823),
    'piedA': (2275, -5283), 'piedL': (2136, -6772), 'piedM': (2165, -7260),
    'ga400': (2776.2, -7200.3), 'i85': (10938, -13117), 'spring': (3183, -7058),
    'piedP': (1772, -9245), 'lenox': (2642, -10025), 'brookhaven': (4596, -10922),
    'ashP': (5802, -12776), 'peachC': (7168, -14282), 'chamP': (7361, -14464),
    'auto': (9427, -16732), 'dorf': (10731, -15805), 'chamblee': (9466, -13925),
    'clairB': (7275, -10847), 'ndhB': (4664, -8125), 'lenB': (3485, -7244),
    'lavL': (3595, -6438), 'lavB': (5154, -6135), 'ndhL': (7256, -6358),
    'lavC': (8008, -6624), 'ndhR': (5622, -7457), 'briarC': (7274, -8560),
    'ndhC': (7653, -5807), 'ndhN': (4851, -3384), 'briarCl': (5046, -5071),
    'emory': (6015, -3101), 'eagle': (5796, -3349), 'eagleCl': (6407, -3855),
    'clifton': (6438, -3143), 'cliftonP': (5519, -1457), 'scott': (7022, -1504),
    'decatur': (8697, -1668), 'clairS': (8007, -2703), 'clairN': (7781, -3308),
    'scottN': (9292, -3664), 'eastN': (11714, -3674), 'us78': (10650, -4986),
    'village': (20302, -5683), 'park': (21221, -5729), 'gate': (22145, -5756),
    'trail': (23131, -5898), 'east': (23696.7, -4796.8), 'south': (22173, -4336),
    'west': (20926, -5235), 'gateN': (22078, -6617), 'gateF': (22078, -7072),
}
# name, control sequence, lane count, class, bike lane type, optional OSM name alternatives
STREETS = [
    ('Peachtree Street Northeast','north brook',4,'secondary',1),
    ('Peachtree Road','brook peachL buck piedP lenox brookhaven ashP',4,'primary',0),
    ('Peachtree Boulevard','ashP peachC chamP auto',4,'primary',0,'Peachtree Road|Peachtree Industrial Boulevard'),
    ('Roswell Road','buck rosP rosG rosH green rosJ springs',4,'primary',0),
    ('Sandy Springs Circle','springs circle circleG circleH',2,'tertiary',1),
    ('Hammond Drive','circleH rosH glenH hwyH ashH',4,'secondary',1),
    ('Johnson Ferry Road','circle rosJ',2,'secondary',0),
    ('Galambos Way','circleG blue green',2,'residential',0,'Blue Stone Road|Mount Vernon Highway'),
    ('Glenridge Drive','rosG glenH',2,'secondary',1,'Johnson Ferry Road'),
    ('Ashford Dunwoody Road','ashH ashP',4,'secondary',0),
    ('Piedmont Avenue Northeast','pied piedA',4,'secondary',1),
    ('Piedmont Road Northeast','piedA piedL piedM piedP rosP',4,'primary',0),
    ('Lindbergh Drive','peachL piedL lavL',2,'secondary',0),
    ('Lavista Road','lavL lavB ndhL lavC',2,'secondary',1),
    ('Sidney Marcus Boulevard','piedM ga400 spring',4,'primary',0),
    ('Lenox Road','lenB lenox',4,'secondary',0),
    ('Buford Highway','spring lenB ndhB clairB chamblee dorf',6,'primary',0),
    ('Motors Industrial Way','dorf auto',4,'secondary',0),
    ('Chamblee Tucker Road','chamP chamblee i85',2,'secondary',1),
    ('North Druid Hills Road','brookhaven ndhB ndhR ndhL ndhC',4,'secondary',0),
    ('Briarcliff Road Northeast','briar ndhN briarCl lavB ndhR briarC',2,'secondary',1),
    ('Clairmont Road','clairN ndhC lavC briarC clairB peachC',4,'primary',0),
    ('Clairemont Avenue','decatur clairS clairN',2,'secondary',1,'Clairmont Road'),
    ('Clifton Road Northeast','briarCl eagleCl clifton cliftonP',2,'secondary',1),
    ('North Decatur Road','ndhN emory clifton clairN scottN eastN',2,'secondary',1,'North Decatur Road;Oxford Road'),
    ('Dowman Drive','emory eagle',2,'tertiary',0),
    ('Eagle Row','eagle eagleCl',2,'tertiary',1),
    ('Ponce de Leon Avenue Northeast','ponce cliftonP scott',4,'primary',0,'West Ponce de Leon Avenue'),
    ('West Ponce de Leon Avenue','scott decatur',2,'secondary',1),
    ('East Ponce de Leon Avenue','decatur eastN village',2,'secondary',2),
    ('Scott Boulevard','scott clairS scottN us78',4,'primary',0,'Lawrenceville Highway'),
    ('James B. Rivers Drive','village park',2,'secondary',0,'James B. Rivers Memorial Drive'),
    ('Stone Mountain Park Loop','park gate trail east south west park',2,'tertiary',1,'Robert E. Lee Boulevard'),
    ('North Gate Road','gate gateN',2,'secondary',0),
]


def plain(n):
    return re.sub(r' (North|South)(east|west)$', '', n)


class Network:
    def __init__(self, file):
        self.graph = nx.Graph()
        self.freeway = nx.DiGraph()
        self.points = defaultdict(list)
        self.segments = {}
        for line in open(file):
            if '"highway"' not in line:
                continue
            i, tag, p = json.loads(line)
            kind = tag.get('highway')
            if not kind or kind.split('_')[0] not in ('motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living'):
                continue
            name = plain(tag.get('name', ''))
            q = [tuple(v) for v in p]
            self.points[name].extend(q)
            for a, b in pairwise(q):
                if a != b:
                    self.graph.add_edge(a, b, d=math.dist(a,b), n=name, k=kind, ref=tag.get('ref',''), wid=i)
                    if kind.startswith('motorway'):
                        self.freeway.add_edge(a,b,d=math.dist(a,b),n=name,k=kind,ref=tag.get('ref',''),wid=i)
        self.ways = set()
        self.uses = Counter()

    def trace(self, a, b, names, debug=False):
        names = set(map(plain, names))
        def snap(p):
            return min((v for k in sorted(names) for v in self.points[k]), key=lambda v: math.dist(p, v))
        first, last = snap(a), snap(b)

        def cost(u, v, d):
            return d['d'] * (1 if d['n'] in names else 2 if d['k'].endswith('_link') else 5)

        path = nx.shortest_path(self.graph, first, last, weight=cost)
        for u, v in pairwise(path):
            attrs = self.graph[u][v]
            self.ways.add(attrs['wid'])
            self.uses[attrs['n']] += attrs['d']
        # Clear turn pockets and traffic islands before tying into a single junction centre.
        pts = [a, *[p for p in path if min(math.dist(p, a), math.dist(p, b)) > 24], b]
        if debug or max(math.dist(a, first), math.dist(b,last)) > 48 or LineString(pts).length > math.dist(a,b)*1.85:
            print('trace', a,b, round(math.dist(a,first)), round(math.dist(b,last)), round(LineString(pts).length), sorted(set(self.graph[u][v]['n'] for u,v in pairwise(path))))
        return pts

    def express(self, title, start, end, *aliases):
        # Match the outbound side, even when the nearest vertex is on the inbound side.
        names = {title, *aliases}
        pts = set(p for n in names for p in self.points[n] if p in self.freeway)
        def near(x):
            return sorted(pts, key=lambda p: math.dist(p,x))[:18]
        def cost(u,v,d):
            return d['d'] if d['n'] in names else d['d']*6
        best = float('inf')
        for p in near(start):
            if math.dist(p,start) > 350: break
            distances, paths = nx.single_source_dijkstra(self.freeway, p, cutoff=math.dist(start,end)*1.55, weight=cost)
            for q in near(end):
                total = distances.get(q, float('inf')) + 3*(math.dist(p,start)+math.dist(q,end))
                if total < best:
                    best = total
                    choice = paths[q]
        if not math.isfinite(best): raise ValueError(title)
        for u,v in pairwise(choice): self.ways.add(self.freeway[u][v]['wid'])
        line = LineString([project(start), *[project(p) for p in choice if min(math.dist(p,start),math.dist(p,end))>90], project(end)])
        return smooth(line.coords,65,3.8)


def smooth(pts, size=16, tolerance=1.65):
    line = LineString(pts).simplify(tolerance)
    # Round the polyline without shifting either end of an intersection.
    pts = list(line.coords)
    out = [pts[0]]
    for a,b,c in zip(pts, pts[1:], pts[2:]):
        d = min(size, math.dist(a,b)*.41, math.dist(b,c)*.41)
        for p in (a,c):
            s = d / max(.01, math.dist(b,p))
            out.append(tuple(x + s*(y-x) for x,y in zip(b,p)))
    out.append(pts[-1])
    return LineString(out).simplify(.54)


def surface(net):
    for title, sequence, lanes, kind, cycle, *alias in STREETS:
        for a,b in pairwise(sequence.split()):
            names = [title] + (alias[0].split('|') if alias else [])
            path = net.trace(NODES[a], NODES[b], names)
            line = smooth([project(p) for p in path])
            yield (a,b), line, dict(n=title, c=kind, l=lanes, **({'bk':[cycle,cycle]} if cycle else {}))


if __name__ == '__main__':
    import sys
    net = Network(sys.argv[1])
    segs = list(surface(net))
    print(len(segs), len(net.ways), round(sum(l.length for k,l,o in segs)))
    for i,(k,l,o) in enumerate(segs):
        if not l.is_simple: print('non-simple', k)
        for j,(k2,l2,_) in enumerate(segs[:i]):
            if l.crosses(l2) or l.overlaps(l2):
                print('crossing',k,k2,str(l.intersection(l2))[:78])
