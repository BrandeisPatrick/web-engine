"""Neighbourhood streets between the corridors, from the same OSM extract.

Runs after neighborhoods.py and never moves a road that is already there: the finished main roads and blocks are
fixed, a new street is cut at their curbs and tied to a junction on their centre line. The outer map is squeezed
to 38 % along the radius, so not every real street has room. The long and important ones are taken first, and a
street that would run beside a taken one, closer than a row of houses needs, is left out.
All distances are in game metres.
"""
from collections import Counter, defaultdict
from itertools import pairwise
import heapq
import json
import math
import re

import networkx as nx
from shapely import STRtree, prepare, unary_union
from shapely.geometry import LineString, Point, Polygon

from neighborhoods import chains, connected, junctions, paired_streets, pieces, street, xy
from routes import CITY, plain, project
from shapely.ops import substring

BESIDE = 54                 # two streets side by side: a lot on each side of a shared back fence
RANK = dict(trunk=3, primary=3, secondary=3, tertiary=2.4, unclassified=1.4, residential=1)
MOUNTAIN = Point(11391, -2622).buffer(760)      # Stone Mountain Park keeps its loop road
CAMPUS = Point(4850, -2700).buffer(330)         # the modelled quad of Emory


def curb(t):
    return max(8, t['l']*1.85+3)


def modelled(root):
    """Ground of the hand-built streets and landmarks."""
    marks = json.loads((root/'samples/public/atlanta/landmarks/landmarks.json').read_text())['landmarks']
    for m in marks.values():
        ring = (m.get('site') or {}).get('ring')
        if ring and len(ring) > 2: yield Polygon(ring).buffer(14)
    # The dressed blocks of samples/atlanta-drive/metro/districts.js: shops, their parking and their fountains.
    rows = (root/'samples/atlanta-drive/metro/districts.js').read_text().split('const rows = [')[1].split('].map(')[0]
    for row in re.findall(r'^\s*\[([^\]]+)\]', rows, re.M):
        px, pz, tx, tz, side, back, width = map(float, row.split(',')[:7])
        nx, nz = side*-tz, side*tx          # from the road toward the fronts
        size = math.hypot(tx, tz)
        far = LineString([(px+nx*5/size, pz+nz*5/size), (px+nx*(back+30)/size, pz+nz*(back+30)/size)])
        yield far.buffer(width/2+12, cap_style='flat')


class Beside:
    """Directions of the streets taken so far, to find a new one that runs along them."""
    def __init__(self, reach):
        self.reach, self.cells = reach, defaultdict(list)

    def add(self, line):
        for a, b in pairwise(line.segmentize(18).coords):
            size = math.dist(a, b)
            if size < .1: continue
            m = (a[0]+b[0])/2, (a[1]+b[1])/2
            self.cells[math.floor(m[0]/self.reach), math.floor(m[1]/self.reach)].append((m, ((b[0]-a[0])/size, (b[1]-a[1])/size)))

    def share(self, line):
        """How much of a line lies along another street."""
        hit = total = 0
        for a, b in pairwise(line.segmentize(18).coords):
            size = math.dist(a, b)
            if size < .1: continue
            total += size
            x, z = (a[0]+b[0])/2, (a[1]+b[1])/2
            u, v = (b[0]-a[0])/size, (b[1]-a[1])/size
            i, j = math.floor(x/self.reach), math.floor(z/self.reach)
            if any(math.dist(m, (x, z)) < self.reach and abs(u*d[0]+v*d[1]) > .8
                   for p in range(i-1, i+2) for q in range(j-1, j+2) for m, d in self.cells.get((p, q), ())):
                hit += size
        return hit/max(total, .1)


def candidates(file, net, scope, fixed, onward):
    """Every unused named street of the area. onward: the streets that the corridors follow too, past the corridors' ends."""
    drawn = defaultdict(list)
    for l, t in fixed if onward else (): drawn[plain(t['n'])].append(l.buffer(30, quad_segs=2))
    drawn = {n: unary_union(b) for n, b in drawn.items()}
    for row in open(file):
        if '"highway":' not in row or '"name":' not in row: continue
        wid, t, p = json.loads(row)
        if (wid in net.ways and not onward) or not (style := street(t)): continue
        line = LineString([project(q) for q in p])
        if not scope.intersects(line): continue
        if (own := drawn.get(plain(style['n']))) is not None:
            # (the other carriageway of a divided road, and the stretch that is there)
            for part in pieces(line.difference(own)):
                yield from ((q, style) for q in pieces(part.intersection(scope)))
            continue
        yield from ((part, style) for part in pieces(line.intersection(scope)))


def contracted(g, anchors):
    """The graph with one edge per block: {node: {node: (line, style)}}, the shortest where two run between the same nodes."""
    blocks = defaultdict(dict)
    for line, style in chains(g, anchors):
        a, b = line.coords[0], line.coords[-1]
        if a == b: continue
        if b not in blocks[a] or line.length < blocks[a][b][0].length:
            blocks[a][b] = blocks[b][a] = (line, style)
    return blocks


class Grower:
    """Adds one path at a time, from road to road through the emptiest place left. There are no dead ends to cut back."""
    def __init__(self, blocks, fixed, anchors, spacing):
        self.blocks, self.spacing = blocks, spacing
        self.net, self.beside = set(anchors), Beside(BESIDE)
        self.near = defaultdict(list)           # taken roads by cell, for clearances
        self.dots = defaultdict(list)           # points along them, for the distance to the nearest
        self.taken, self.shares, self.epoch = [], {}, Counter()
        for l, t in fixed: self.keep(l, t)

    CELL = 128

    def around(self, line, pad):
        x0, z0, x1, z1 = line.bounds
        return [(i, j) for i in range(math.floor((x0-pad)/self.CELL), math.floor((x1+pad)/self.CELL)+1)
                for j in range(math.floor((z0-pad)/self.CELL), math.floor((z1+pad)/self.CELL)+1)]

    def keep(self, line, style):
        self.beside.add(line)
        for c in self.around(line, 0): self.near[c].append((line, curb(style)))
        for c in self.around(line, BESIDE): self.epoch[c] += 1
        for x, z in line.segmentize(20).coords: self.dots[math.floor(x/self.CELL), math.floor(z/self.CELL)].append((x, z))

    def distance(self, p, most=300):
        i, j, best = math.floor(p[0]/self.CELL), math.floor(p[1]/self.CELL), most
        for ring in range(0, 4):
            if (ring-1)*self.CELL > best: break
            for a in range(i-ring, i+ring+1):
                for b in range(j-ring, j+ring+1):
                    if max(abs(a-i), abs(b-j)) != ring: continue
                    for q in self.dots.get((a, b), ()):
                        if (d := math.dist(p, q)) < best: best = d
        return best

    def cost(self, a, b):
        line, style = self.blocks[a][b]
        key = (a, b) if a < b else (b, a)
        now = sum(self.epoch[c] for c in self.around(line, 0))
        old = self.shares.get(key)
        if not old or old[0] != now: old = self.shares[key] = now, self.beside.share(line)
        return line.length * (1 + 9*old[1]) / (1 + .2*(RANK[style['c']]-1))

    def route(self, start, closed, goals=(), limit=2600):
        """The cheapest way from a junction to the roads taken so far, or to one of the goals."""
        if start in self.net: return [start]
        best, back, heap = {start: 0}, {}, [(0, start)]
        while heap:
            d, u = heapq.heappop(heap)
            if d > best[u]: continue
            if u in self.net or u in goals:
                path = [u]
                while path[-1] != start: path.append(back[path[-1]])
                return path[::-1]
            if d > limit: return None
            for v in self.blocks.get(u, ()):
                if (v in closed and not (v in goals and u != start)) or d >= best.get(v, math.inf): continue
                e = d + self.cost(u, v)
                if e < best.get(v, math.inf):
                    best[v], back[v] = e, u
                    heapq.heappush(heap, (e, v))
        return None

    def path(self, a, b):
        for u, v in ((a, b), (b, a)):
            one = self.route(u, {v})
            if not one: continue
            two = self.route(v, set(one))
            if two: return one[::-1]+two
        for u, v in ((a, b), (b, a)):       # a neighbourhood with a single way in: a loop at the end of it
            one = self.route(u, {v})
            if one and (two := self.route(v, set(one), set(one))): return one[::-1]+two
        return None

    def fault(self, path):
        """The first block of a path that has no room, and nothing when all of it fits."""
        lines = [self.blocks[u][v] for u, v in pairwise(path)]
        for i, (l, t) in enumerate(lines):
            if not l.is_simple: return i
            width, ends = curb(t), (l.coords[0], l.coords[-1])
            others = {id(o): (o, w) for c in self.around(l, 24) for o, w in self.near.get(c, ())}
            for o, u in lines[:i]: others[id(o)] = o, curb(u)
            for o, w in others.values():
                if l.distance(o) >= (width+w)*.92: continue
                # A junction of its own on the other road, or one that both share.
                shared = [p for p in ends if o.distance(Point(p)) < .06]
                if any(sharp(l, piece, p) for p in shared for piece in sides(o, p)): return i
                rest = l.difference(unary_union([Point(p).buffer(36) for p in shared])) if shared else l
                if not rest.is_empty and rest.distance(o) < (width+w)*.92: return i
        return None

    def grow(self):
        seeds = []
        done = set()
        for a in self.blocks:
            for b, (l, t) in self.blocks[a].items():
                if a < b:
                    m = l.interpolate(.5, normalized=True).coords[0]
                    seeds.append((-self.distance(m)*(1+.25*(RANK[t['c']]-1)), a, b, m, RANK[t['c']]))
        heapq.heapify(seeds)
        while seeds:
            score, a, b, m, rank = heapq.heappop(seeds)
            if b not in self.blocks.get(a, ()) or (a, b) in done: continue
            d = self.distance(m)
            now = -d*(1+.25*(rank-1))
            if d < self.spacing(m)/2: continue
            if now > score+4:
                heapq.heappush(seeds, (now, a, b, m, rank))
                continue
            for _ in range(24):
                if b not in self.blocks.get(a, ()): break
                path = self.path(a, b)
                if not path: break
                bad = self.fault(path)
                if bad is not None:
                    self.shut(path[bad], path[bad+1])
                    continue
                for u, v in pairwise(path):
                    line, style = self.blocks[u][v]
                    if (min(u, v), max(u, v)) in done: continue
                    done.add((min(u, v), max(u, v)))
                    self.taken.append((line, style))
                    self.keep(line, style)
                self.net.update(path)
                break
        return self.taken

    def shut(self, a, b):
        self.blocks[a].pop(b, None)
        self.blocks[b].pop(a, None)


def sides(o, p):
    """The one or two directions a road takes from a point on it."""
    d = o.project(Point(p))
    if d > 2: yield LineString([p, *substring(o, max(0, d-30), d-1).coords[::-1]])
    if d < o.length-2: yield LineString([p, *substring(o, d+1, min(o.length, d+30)).coords])


def tie(chosen, fixed, reserved, cuts, anchors, reach=26):
    """The street graph of the new area, tied to junctions on the fixed roads."""
    near = STRtree([l for l, _ in fixed])
    def snap(u, name):
        q = Point(u)
        # A street that goes on past the end of its own first part.
        for i in near.query(q, predicate='dwithin', distance=reach):
            line, t = fixed[i]
            if plain(t['n']) != name: continue
            for d in (0, line.length):
                p = cuts[i][d]
                if math.dist(p, u) <= reach: anchors.add(p); return p
        if not reserved.intersects(q.buffer(.55)): return u
        best = min((i for i in near.query(q, predicate='dwithin', distance=24) if plain(fixed[i][1]['n']) != name),
                   key=lambda i: fixed[i][0].distance(q)-curb(fixed[i][1]), default=None)
        if best is None or fixed[best][0].distance(q) > curb(fixed[best][1])+1: return u
        line = fixed[best][0]
        d = line.project(q)
        close = min(cuts[best], key=lambda a: abs(a-d))
        if abs(d-close) < 20: d = close
        else: cuts[best][d] = xy(line.interpolate(d).coords[0])
        anchors.add(cuts[best][d])
        return cuts[best][d]
    g = nx.DiGraph()
    for part, style in chosen:
        # The surrounding roads are flat and two-way here. A lone one-way street would only be a dead end.
        style = {k: v for k, v in style.items() if k not in ('o', 'bk')}
        style['l'] = 4 if style['l'] >= 4 else 2
        name = plain(style['n'])
        for seg in pieces(part.difference(reserved)):
            pts = [xy(p) for p in seg.simplify(.6).coords]
            pts[0], pts[-1] = snap(pts[0], name), snap(pts[-1], name)
            for a, b in pairwise(pts):
                if a == b: continue
                g.add_edge(a, b, style=style)
                g.add_edge(b, a, style=style)
    return g


def sharp(line, other, p):
    """Two roads that leave a junction side by side would lie on each other's paving."""
    def way(l):
        a = l if math.dist(l.coords[0], p) < .05 else LineString(l.coords[::-1])
        q = a.interpolate(min(24, a.length)).coords[0]
        s = max(.01, math.dist(p, q))
        return (q[0]-p[0])/s, (q[1]-p[1])/s
    u, v = way(line), way(other)
    return u[0]*v[0]+u[1]*v[1] > math.cos(math.radians(34))


def faults(blocks, fixed):
    """New blocks that fold, run into another road, or leave a junction at a needle angle."""
    lines = [l for l, _ in fixed]+[l for l, _ in blocks]
    n, tree, bad = len(fixed), STRtree(lines), set()
    width = [curb(t) for _, t in [*fixed, *blocks]]
    for i, (l, t) in enumerate(blocks):
        if not l.is_simple or l.length < 24: bad.add(i); continue
        ends = l.coords[0], l.coords[-1]
        if ends[0] == ends[1]: bad.add(i); continue
        for j in tree.query(l, predicate='dwithin', distance=26):
            if j == n+i or j > n+i and j-n in bad: continue
            o = lines[j]
            shared = [p for p in ends if min(math.dist(p, o.coords[0]), math.dist(p, o.coords[-1])) < .05]
            if len(shared) == 2 and l.hausdorff_distance(o) < 30: bad.add(i); break
            if any(sharp(l, o, p) for p in shared): bad.add(i); break
            # Clear of each other everywhere but round the junction they share.
            rest = l.difference(unary_union([Point(p).buffer(34) for p in shared])) if shared else l
            if not rest.is_empty and rest.distance(o) < (width[n+i]+width[j])*.9: bad.add(i); break
    return bad


def spacing(p):
    """Metres between streets: a town's blocks near the centre, a suburb's further out."""
    return 170 + 60*max(0, min(1, (math.hypot(*p)-4500)/3500))


def fill(file, net, lines, highways, scope, root, spacing=spacing, onward=False):
    """The given roads, cut at the new junctions, and the new blocks."""
    core = Polygon(CITY['charted'][0]).buffer(16)
    express = []
    for p in highways.paths: express.append(p.line.buffer(27 if 'x' not in p.key else 19, quad_segs=2))
    tree = STRtree([p.line for p in highways.paths])
    for l, _ in lines:       # no junction on a bridge over a freeway or its way up
        for j in tree.query(l, predicate='intersects'):
            for x in getattr((hit := l.intersection(highways.paths[j].line)), 'geoms', [hit]):
                if x.geom_type != 'Point': continue
                d = l.project(x)
                express.append(substring(l, max(0, d-58), min(l.length, d+58)).buffer(24, cap_style='flat'))
    shut = unary_union([core, MOUNTAIN, CAMPUS, *express, *modelled(root)])
    scope = scope.difference(shut)
    prepare(scope)
    fixed = list(lines)
    reserved = unary_union([shut, *[l.buffer(curb(t), quad_segs=3) for l, t in fixed]])
    prepare(reserved)
    cuts = [{0: xy(l.coords[0]), l.length: xy(l.coords[-1])} for l, _ in fixed]
    # Keep the exact ends of the roads: their neighbours name the same point.
    for c, (l, _) in zip(cuts, fixed): c[0], c[l.length] = l.coords[0], l.coords[-1]
    anchors = set()
    g = connected(tie(candidates(file, net, scope, fixed, onward), fixed, reserved, cuts, anchors, 34 if onward else 26), anchors)
    blocks, g = junctions(list(chains(g, anchors, shape=True)), anchors)
    blocks, g = junctions(blocks, anchors)
    grower = Grower(contracted(g, anchors), fixed, anchors & set(g), spacing)
    grower.grow()
    g = nx.DiGraph()
    for line, style in grower.taken:
        for a, b in pairwise(line.coords):
            g.add_edge(a, b, style=style)
            g.add_edge(b, a, style=style)
    def drop(which):
        for i in which:
            for a, b in pairwise(blocks[i][0].coords):
                for u, v in ((a, b), (b, a)):
                    if g.has_edge(u, v): g.remove_edge(u, v)
    split = lambda: [part for (l, t), c in zip(fixed, cuts) for part in cut(l, t, c, g)]
    while True:
        connected(g, anchors)
        blocks = list(chains(g, anchors))
        if not (bad := faults(blocks, split())): break
        print('Fill drops', len(bad), 'blocks that do not fit')
        drop(bad)
    roads = split()
    blocks = [(l, dict(t, fresh=1)) for l, t in blocks]
    print('Fill', len(blocks), 'blocks', round(sum(l.length for l, _ in blocks)/1000, 1), 'km',
          len(roads)-len(fixed), 'new junctions on the old roads', dict(Counter(t['c'] for _, t in blocks)))
    global LAST; LAST = len(roads)
    return roads+blocks


def cut(line, style, marks, g):
    at = sorted(d for d, p in marks.items() if d in (0, line.length) or p in g)
    if len(at) < 3: return [(line, style)]
    out = []
    for a, b in pairwise(at):
        p = [q for q in substring(line, a, b).coords[1:-1] if min(math.dist(q, marks[a]), math.dist(q, marks[b])) > 1.2]
        out.append((LineString([marks[a], *p, marks[b]]), style))
    return out
