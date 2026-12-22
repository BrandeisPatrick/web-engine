"""Select connected city blocks from the public streets in the same OSM extract.

All distances used for snapping and the space reserved for roads are in game metres.
A street must lead back to the city in both directions, including on one-way blocks.
"""
from collections import Counter, defaultdict
from itertools import pairwise
import json
import math

import networkx as nx
from shapely import STRtree, prepare, unary_union
from shapely.geometry import Point, LineString, Polygon, box
from shapely.ops import substring

from routes import CITY, MOUTHS, project, plain, smooth

CLASSES = {'residential', 'unclassified', 'tertiary', 'secondary', 'primary', 'trunk'}
# Limits are in the uncompressed survey frame, before project(). Leave room for
# Piedmont Park, the Tech campus, the Sweet Auburn storefronts and Grant Park.
CITY_AREAS = [
    (-3100, -3980, 3970, 3460),
    (-3460, -3560, -1520, -1890),   # West Midtown
    (-3570, 340, -990, 2890),       # West End and the university centre
    (3140, -1910, 5340, 3290),      # Little Five Points to East Atlanta
    (720, -4390, 3020, -2010),      # Ansley Park and Virginia-Highland
    (4760, -3360, 6940, -1700),     # Emory Village
    (4460, -2110, 6830, 690),       # Druid Hills, Candler Park
    (6420, -2630, 9860, 350),       # Decatur and the MARTA corridor
    (-150, -10680, 3180, -8300),    # Buckhead Village, Lenox
    (-380, -19300, 2500, -16600),   # Sandy Springs
    (3090, -19000, 6200, -16600),   # Perimeter
    (5710, -12100, 8410, -9560),    # Buford Highway near Clairmont
    (7070, -15060, 10070, -12540),  # Chamblee
    (9610, -16780, 11850, -14650),  # Doraville
    (18850, -6500, 20970, -4200),   # Stone Mountain Village
]


def xy(p):
    return tuple(round(v, 1) for v in p)


def pieces(g):
    if g.geom_type == 'LineString' and g.length > .4:
        yield g
    elif hasattr(g,'geoms'):
        for component in g.geoms:
            yield from pieces(component)


def street(tags):
    name = tags.get('name')
    k = tags.get('highway')
    if not name or k not in CLASSES: return
    one = tags.get('oneway') in ('yes','1','true','-1') or tags.get('junction') == 'roundabout'
    raw = tags.get('lanes','')
    n = int(raw) if raw.isdigit() else 1 if one else 2
    opts = dict(n=name,c=k,l=min(3,max(1,n)) if one else (4 if n>=4 else 2))
    if one: opts['o'] = 1
    both = tags.get('cycleway:both', tags.get('cycleway'))
    bike = [dict(lane=1, track=2, opposite_lane=1).get(tags.get('cycleway:'+side, both),0)
            for side in ('left','right')]
    if any(bike):
        if one and not tags.get('cycleway:left'): bike[0] = 0
        opts['bk'] = bike
    return opts


def untraced(net, p):
    """The stretches of a way that no main street already follows."""
    run = [tuple(p[0])]
    for a, b in pairwise(map(tuple, p)):
        if (a, b) in net.edges:
            if len(run) > 1: yield run
            run = [b]
        else: run.append(b)
    if len(run) > 1: yield run


def candidates(file, net, streets, highways):
    scope = unary_union([box(*b) for b in CITY_AREAS])
    prepare(scope)
    # The large roads already in the game own the space for their lanes. Clip
    # small streets at the curb, then project their last vertex onto the centre.
    core = Polygon(CITY['charted'][0])
    main = [b for s in streets for b in s.blocks()]
    mains, zones = highways.reserve()
    express = [l.buffer(17,quad_segs=2) for l in mains] + zones
    widths = [max(8,t['l']*1.85+3) for l,t in main]
    reserved = unary_union([core, *express, *[l.buffer(w,quad_segs=3) for (l,t),w in zip(main,widths)]])
    prepare(reserved)
    ends = defaultdict(list)
    for e in CITY['ends']:
        if e['c'] in CLASSES and e.get('n'):
            ends[plain(e['n'])].append(tuple(e['p']))
    near = STRtree([l for l,t in main])
    # Merge minor opposite approaches at the same crossroad. Do not widen small
    # angled junctions into acute traffic islands that a vehicle cannot follow.
    cuts = [{0:xy(l.coords[0]),l.length:xy(l.coords[-1])} for l,t in main]
    joins = set(MOUTHS.values())
    anchors = set()
    # A new main road carries on as a street of the same name.
    starts = defaultdict(list)
    beside = defaultdict(list)
    for s in streets:
        if s.key[0]!='new': continue
        for name in {plain(n) for n in s.names if n}:
            starts[name].extend(s.local)
            beside[name].append(s.line.buffer(26,quad_segs=2))
    beside = {n:unary_union(b) for n,b in beside.items()}
    def snap(u,road):
        q = Point(u)
        name = plain(road['n'])
        for p in starts[name]:
            if math.dist(u,p) <= 29:
                anchors.add(p)
                return p
        if not reserved.intersects(q.buffer(.55)): return u
        for end in sorted(ends[name],key=lambda p:math.dist(p,u)):
            if math.dist(u,end) <= 16:
                anchors.add(end)
                joins.add(end)
                return end
        i = near.nearest(q)
        line,opts = main[i]
        if plain(opts['n']) == name or line.distance(q) > widths[i]+1: return u
        d = line.project(q)
        closest = min(cuts[i], key=lambda a:abs(a-d))
        if abs(d-closest)<18:
            d = closest
        else:
            cuts[i][d] = xy(line.interpolate(d).coords[0])
        p = cuts[i][d]
        anchors.add(p)
        return p

    graph = nx.DiGraph()
    lengths = Counter()
    through = set(ends)
    for row in open(file):
        if '"highway":' not in row or '"name":' not in row: continue
        wid,t,p = json.loads(row)
        if wid in net.ways or not (style:=street(t)): continue
        original = LineString(p)
        if not scope.intersects(original): continue
        if t.get('oneway')=='-1': p.reverse()
        name = plain(style['n'])
        for part in (k for run in untraced(net,p) for k in pieces(LineString(run).intersection(scope))):
            l = LineString([project(pt) for pt in part.coords])
            if name in beside:
                # The other carriageway of a divided road is already part of it.
                l = l.difference(beside[name])
            for seg in pieces(l.difference(reserved) if reserved.intersects(l) else l):
                pts = [xy(a) for a in seg.coords]
                pts[0] = snap(pts[0],style)
                pts[-1] = snap(pts[-1],style)
                lengths[plain(style['n'])] += seg.length
                for a,b in pairwise(pts):
                    if a==b: continue
                    graph.add_edge(a,b,style=style)
                    if not style.get('o'): graph.add_edge(b,a,style=style)
    # Prefer streets that cross several blocks, leaving short side streets for
    # the town centres. Without this filter every cul-de-sac is a separate mesh.
    def keep(u,v,name):
        x,z = (u[0]+v[0])/2,(u[1]+v[1])/2
        small = z < -5200 or x>5300 or (x>4250 and z<-2220)
        return name in through or lengths[name] >= (215 if small else 585)
    graph.remove_edges_from([(u,v) for u,v,t in graph.edges(data='style')
                             if t['c'] in ('residential','unclassified') and not keep(u,v,plain(t['n']))])
    # The two short Moreland railway decks are absent from the extract. Close
    # their surveyed approach gaps to make Little Five Points reachable from
    # East Atlanta without sending drivers west to the downtown grid.
    for u,v in [((3815.7,38.1),(3816.5,118.3)), ((3828.3,110.),(3828.3,36.5))]:
        if u in graph and v in graph and not graph.out_degree(u):
            graph.add_edge(u,v,style=dict(n='Moreland Avenue Northeast',c='trunk',o=1,l=2))
    return graph, main, cuts, anchors, joins


def connected(g, anchors):
    # A single temporary hub represents the connected downtown + corridor map.
    # Retain only nodes that can both be reached from it and drive back to it.
    key = 'city'
    g.add_node(key)
    for u in list(g):
        if u in anchors:
            g.add_edge(key,u)
            g.add_edge(u,key)
    active = nx.descendants(g,key) & nx.ancestors(g,key)
    g.remove_nodes_from(set(g)-active)
    todo = list(g)
    while todo:
        u = todo.pop()
        if u not in g or u in anchors: continue
        neighbours = set(g.pred[u]) | set(g.succ[u])
        if len(neighbours)<2:
            g.remove_node(u)
            todo.extend(neighbours)
    return g


def chains(g,anchors,shape=False):
    # One continuous street per block, in legal driving order. Drop redundant
    # OSM shape points and smooth only the bend between preserved junctions.
    neighbours = {a:set(g.pred[a])|set(g.succ[a]) for a in g}
    def boundary(u):
        if u in anchors or len(neighbours[u])!=2: return True
        a,b = sorted(neighbours[u])
        if (a in g.pred[u]) != (b in g.succ[u]) or (b in g.pred[u]) != (a in g.succ[u]): return True
        return (g.get_edge_data(a,u) or g[u][a]) != (g.get_edge_data(u,b) or g[b][u])
    ends = {a for a in g if boundary(a)}
    visited = set()
    for a in sorted(ends):
        for b in sorted(g.succ[a]):
            if (a,b) in visited: continue
            style = g[a][b]['style']
            path = [a,b]
            while path[-1] not in ends:
                path.append(next(iter(neighbours[path[-1]] - {path[-2]})))
            for u,v in pairwise(path):
                visited.add((u,v))
                if not style.get('o'): visited.add((v,u))
            if a==path[-1] or len(path)<2: continue
            yield (smooth(path,size=10,tolerance=1.1) if shape else LineString(path).simplify(.24)),style


def junctions(lines,anchors):
    """Consolidate short traffic islands and join planar crossings.

    Grade separation is retained for the freeway system. Local streets are
    flattened in this bake, including a few railway bridges on the west side.
    """
    search = STRtree([l for l,t in lines])
    splits = defaultdict(list)
    for i,(l,t) in enumerate(lines):
        for j in search.query(l,predicate='crosses'):
            if i>=j: continue
            other = lines[j][0]
            geom = l.intersection(other)
            for point in getattr(geom,'geoms',[geom]):
                if point.geom_type=='Point':
                    splits[i].append(l.project(point))
                    splits[j].append(other.project(point))
    links = []
    for i,(l,style) in enumerate(lines):
        for a,b in pairwise(sorted({0,*splits[i],l.length})):
            if b-a<.01: continue
            seg = substring(l,a,b) if i in splits else l
            path = list(seg.coords)
            u,v = xy(path[0]),xy(path[-1])
            if u!=v:
                links.append((seg.length,u,v,path[1:-1],style))

    # Use existing anchor positions verbatim, averaging other small clusters.
    parent = {}
    def root(u):
        if u not in parent: return u
        parent[u] = root(parent[u])
        return parent[u]
    for d,a,b,_,_ in sorted(links,key=lambda l:l[0]):
        if d>=13: break
        a,b = root(a),root(b)
        if a==b or a in anchors and b in anchors: continue
        if b in anchors: a,b=b,a
        parent[b]=a
    g = nx.DiGraph()
    for d,a,b,path,t in links:
        u,v = root(a),root(b)
        if u==v: continue
        pts = [u,*[p for p in path if min(math.dist(p,u),math.dist(p,v))>4],v]
        if not LineString(pts).is_simple: continue
        for p,q in pairwise(pts):
            if g.has_edge(q,p):
                other = g[q][p]['style']
                if other.get('o') and t.get('o'):
                    t = dict(t,l=2)
                    del t['o']
            g.add_edge(p,q,style=t)
            if not t.get('o'): g.add_edge(q,p,style=t)
    connected(g,anchors)
    return list(chains(g,anchors)), g


def paired_streets(blocks):
    """Collapse traffic islands whose two roads would overlap after projection.

    Only combine opposite one-way blocks with the same two junctions and
    street name. Retain the shorter centreline, avoiding a folded slip lane
    where a small island has been pinched into a junction (East Trinity).
    """
    ways = {(line.coords[0],line.coords[-1]): i for i,(line,t) in enumerate(blocks) if t.get('o')}
    degree = Counter(p for line,_ in blocks for p in (line.coords[0],line.coords[-1]))
    merged = set()
    for i,(line,t) in enumerate(blocks):
        if i in merged: continue
        a,b = line.coords[0],line.coords[-1]
        j = ways.get((b,a))
        if t.get('o') and j is not None and j > i and min(degree[a],degree[b]) > 2:
            other,u = blocks[j]
            short = min(line,other,key=lambda l:l.length)
            gap = line.hausdorff_distance(other)
            folded = short.length < 30 and max(line.length,other.length) > short.length*1.8
            if t['n']==u['n'] and (gap < 1.7*(t['l']+u['l'])+1 or (folded and gap<15)):
                merged.add(j)
                degree[a] -= 1
                degree[b] -= 1
                line = short
                t = dict(t,l=4 if t['l']+u['l']>=4 else 2)
                del t['o']
        yield line,t


def across(blocks, highways):
    """Blocks that do not simply go over or under an inner freeway: they run along it or end on it."""
    tracks = highways.inner()
    bad = set()
    for i,(line,_) in enumerate(blocks):
        for pair in tracks:
            if line.distance(pair[0]) > 14 and line.distance(pair[1]) > 14: continue
            hits = [[q for q in pieces_of(line.intersection(p))] for p in pair]
            ends = [Point(line.coords[k]).distance(p) for k in (0,-1) for p in pair]
            inside = line.intersection(pair[0].buffer(11).union(pair[1].buffer(11))).length
            if len(hits[0])!=1 or len(hits[1])!=1 or min(ends)<15 or inside>75: bad.add(i)
    return bad


def pieces_of(g):
    return [q for q in getattr(g,'geoms',[g]) if q.geom_type=='Point']


def neighborhoods(file,net,streets,highways):
    """All surface streets: the main ones, cut at every junction, and the blocks of the neighborhoods."""
    g,main,cuts,anchors,joins = candidates(file,net,streets,highways)
    connected(g,anchors)
    blocks,g = junctions(list(chains(g,anchors,shape=True)),anchors)
    blocks,g = junctions(blocks,anchors)
    while bad := across(blocks,highways):
        for i in bad:
            for a,b in pairwise(blocks[i][0].coords):
                for u,v in ((a,b),(b,a)):
                    if g.has_edge(u,v): g.remove_edge(u,v)
        connected(g,anchors)
        blocks = list(chains(g,anchors))
    blocks = list(paired_streets(blocks))
    roads = []
    for (line,style),points in zip(main,cuts):
        marks = sorted(d for d,u in points.items() if d in (0,line.length) or u in g)
        for a,b in pairwise(marks):
            p = list(substring(line,a,b).coords)
            roads.append((LineString([points[a], *p[1:-1], points[b]]),style))
    # A main road may end at a junction, a ramp or the downtown map, never in a field.
    known = {tuple(e['p']) for e in CITY['ends']}
    ramps = {q for p in highways.paths for q in p.nodes.values()}
    while True:
        degree = Counter(p for l,_ in roads+blocks for p in (l.coords[0],l.coords[-1]))
        loose = [i for i,(l,t) in enumerate(roads) if any(degree[p]<2 and p not in known and p not in ramps for p in (l.coords[0],l.coords[-1]))]
        if not loose: break
        for i in loose: print('Cut back', roads[i][1]['n'], round(roads[i][0].length), roads[i][0].coords[0], roads[i][0].coords[-1])
        roads = [r for i,r in enumerate(roads) if i not in loose]
    access = joins & set(g)
    print('Local network',len(blocks),'blocks',len(access),'old joins',
          round(sum(l.length for l,t in blocks)/1000,1),'km')
    return roads+blocks
