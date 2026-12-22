"""What the signs and lanes of a freeway say, from OpenStreetMap: speed limits, HOV lanes, exits and turn lanes.

The game's carriageways are simplified and shortened, so a value is looked up by place and direction of travel:
survey() takes a point of the map back to where it is in reality. docs/ATLANTA_METRO.md lists the format.
"""
from collections import Counter, defaultdict
from itertools import pairwise
import json
import math
import re

from shapely import STRtree
from shapely.geometry import LineString, Point

from corridors import survey
from routes import CITY, project

ROAD = re.compile(r' (Road|Street|Avenue|Parkway|Pkwy|Drive|Boulevard|Highway|Freeway|Terrace|Place|Circle|Connector|Way)( (North|South|East|West))?$')
# Places a sign may name besides streets. Businesses, stadiums and offices are left out.
PLACES = set('''Atlanta,Augusta,Birmingham,Chattanooga,Greenville,Macon,Montgomery,Columbus,Tampa,Athens,Cumming,Roswell,Decatur,Doraville,
Chamblee,Tucker,Snellville,Stone Mountain,Stone Mountain Park,Sandy Springs,Dunwoody,Buckhead,Midtown,Downtown,Downtown Atlanta,West End,East Point,College Park,
Hapeville,Forest Park,Marietta,Smyrna,Vinings,Norcross,Clarkston,Avondale Estates,Lawrenceville,Adamsville,Grant Park,Atlanta Airport,
Boulevard,Jonesboro,Emory University,Georgia Tech,State Capitol,Atlanta University Center'''.replace('\n', '').split(','))
FIXES = {'Chanblee': 'Chamblee', 'Campbelton': 'Campbellton', 'Snelllville': 'Snellville', 'Brimingham': 'Birmingham', 'Shaols': 'Shoals', 'Pkwy': 'Parkway',
         'Ashford-Dunwoody': 'Ashford Dunwoody', 'Chamblee-Tucker': 'Chamblee Tucker', 'DeLeon': 'de Leon', 'Capital Avenue': 'Capitol Avenue'}
COMPASS = 'North|South|East|West'


def texts(value):
    """Street and place names, at most three."""
    out = []
    for name in re.split('[;,|]', value or ''):
        name = name.strip()
        for a, b in FIXES.items(): name = name.replace(a, b)
        if (name in PLACES or ROAD.search(name)) and name not in out and 'Porsche' not in name: out.append(name)
    return out[:3]


def refs(value):
    """Route numbers with their direction: I-285 West."""
    out = []
    for text in re.split('[;,|]', value or ''):
        text = text.replace('_', ' ').replace('-', ' ')
        number = re.search(r'\b(I|US|GA) (\d+)( Spur| Alternate| Connector| Loop)?', text)
        if not number: continue
        way = re.search(rf'\b({COMPASS})(bound)?\b', text, re.I)
        name = f'{number[1]}-{number[2]}{number[3] or ""}' + (' '+way[1].title() if way else '')
        if name not in out: out.append(name)
    return out[:3]


def arrows(value, lanes, street=False):
    """turn:lanes for the lanes the game draws, left to right: l, t and r, together where a lane has a choice."""
    if not value: return None
    letters = lambda lane: ''.join(k for k, word in (('l', 'left'), ('t', 'through'), ('r', 'right')) if re.search(rf'(?<!to_){word}', lane))
    marks = [letters(lane) for lane in value.split('|')]
    if not any(marks): return None
    while len(marks) > lanes:
        # Lanes that say nothing special go first, then one of two alike, then two become one.
        spare = next((i for i, m in enumerate(marks) if m in ('', 't')), None) if not street else None
        if spare is None: spare = next((i for i, (a, b) in enumerate(pairwise(marks)) if a == b), None)
        if spare is None:
            marks[1] = ''.join(k for k in 'ltr' if k in marks[0]+marks[1])
            spare = 0
        marks.pop(spare)
    if not street:
        marks = ['']*(lanes-len(marks)) + marks
        if not any('r' in m or 'l' in m for m in marks): return None
    elif len(marks) < lanes: return None
    return '|'.join(marks)


class Survey:
    """The freeways of the extract, by place and direction."""
    def __init__(self, file):
        self.ways, self.exits, self.walls = [], [], []
        for line in open(file):
            if '"highway":"motorway' not in line and '"exit":1' not in line and '"barrier":' not in line: continue
            _, tags, p = json.loads(line)
            if 'exit' in tags: self.exits.append((tuple(p[0]), tags))
            elif 'barrier' in tags and 'highway' not in tags: self.walls.append((tags['barrier'], p))
            elif tags.get('oneway') == 'yes': self.ways.append((tags, [tuple(q) for q in p]))
        self.pieces = [(t, a, b) for t, p in self.ways for a, b in pairwise(p)]
        self.tree = STRtree([LineString([a, b]) for _, a, b in self.pieces])
        self.starts, self.ends = defaultdict(list), defaultdict(list)
        for t, p in self.ways:
            for q in p[:-1]: self.starts[q].append((t, p))
            for q in p[1:]: self.ends[q].append((t, p))

    def near(self, q, u, ramp, reach=70):
        """Tags of the way at q that runs along u."""
        best = None
        for i in self.tree.query(Point(q).buffer(reach)):
            tags, a, b = self.pieces[i]
            if tags['highway'].endswith('_link') != ramp: continue
            size = math.dist(a, b)
            if size < .1 or ((b[0]-a[0])*u[0]+(b[1]-a[1])*u[1])/size < .85: continue
            d = LineString([a, b]).distance(Point(q))
            if d <= reach and (best is None or d < best[0]): best = d, tags
        return best and best[1]

    def along(self, road):
        """The tags met every 30 m of a road, with a weight of one each."""
        line, ramp = LineString(road['p']), road['c'].endswith('_link')
        n = max(1, round(line.length/30))
        for i in range(n):
            s = (i+.5)*line.length/n
            a, b = (survey(line.interpolate(v).coords[0]) for v in (max(0, s-3), min(line.length, s+3)))
            size = math.dist(a, b) or 1
            tags = self.near(((a[0]+b[0])/2, (a[1]+b[1])/2), ((b[0]-a[0])/size, (b[1]-a[1])/size), ramp, 40 if ramp else 70)
            if tags: yield tags


def lanes(real, road):
    """ms: the speed limit in mph. hov: how many lanes on the left are for car pools."""
    met = list(real.along(road))
    out = {}
    speed = Counter(int(m[1]) for t in met if (m := re.match(r'(\d+) mph', t.get('maxspeed', ''))))
    if speed and sum(speed.values()) > .4*len(met): out['ms'] = speed.most_common(1)[0][0]
    if road['c'] == 'motorway' and road['l'] > 2:
        pools = sum(t.get('hov:lanes', '').startswith('designated|') for t in met)
        if pools > .5*len(met): out['hov'] = 1
    return out


def exits(real, roads):
    """One entry per numbered or signed exit, at the point where the ramp leaves the game's carriageway."""
    mains = [r for r in roads if r['c'] == 'motorway' and r.get('o')]
    lines = [LineString(r['p']) for r in mains]
    tree = STRtree(lines)
    arrive = {tuple(r['p'][-1]): r for r in mains}
    onward = {tuple(r['p'][0]) for r in mains}
    gores = {tuple(r['p'][0]): r for r in roads if r['c'] == 'motorway_link' and tuple(r['p'][0]) in arrive and tuple(r['p'][0]) in onward}
    found = []
    for q, tags in real.exits:
        ramps = [(t, p) for t, p in real.starts[q] if t['highway'] == 'motorway_link']
        before = next((t for t, p in real.ends[q] if t['highway'] == 'motorway'), None)
        if not ramps or not before: continue
        t, p = ramps[0]
        # The next ways of a ramp often carry the sign.
        for _ in range(3):
            if 'destination' in t or 'destination:ref' in t or 'destination:street' in t: break
            follow = [w for w in real.starts[p[-1]] if w[1][0] == p[-1] and w[0]['highway'] == 'motorway_link']
            if len(follow) != 1: break
            t, p = follow[0]
        to = texts(';'.join(t[k] for k in ('destination:street', 'destination') if k in t))
        route = refs(t.get('destination:ref'))
        number = (tags.get('ref') or t.get('junction:ref') or '').split(';')[0].strip()
        if not re.fullmatch(r'\d+[A-Z]?(-\d+)?', number): number = ''
        if not (number or to or route): continue
        i = ramps[0][1].index(q)
        a, b = q, ramps[0][1][min(i+1, len(ramps[0][1])-1)]
        g, h = project(a), project(b)
        size = math.dist(g, h) or 1
        u = (h[0]-g[0])/size, (h[1]-g[1])/size
        host = None
        for j in tree.query(Point(g).buffer(60)):
            s = lines[j].project(Point(g))
            c, d = (lines[j].interpolate(v).coords[0] for v in (max(0, s-3), min(lines[j].length, s+3)))
            if ((d[0]-c[0])*u[0]+(d[1]-c[1])*u[1])/(math.dist(c, d) or 1) < .7: continue
            off = lines[j].distance(Point(g))
            if off < 60 and (host is None or off < host[0]): host = off, int(j), s, lines[j].interpolate(s).coords[0], ((d[0]-c[0])/(math.dist(c, d) or 1), (d[1]-c[1])/(math.dist(c, d) or 1))
        if not host: continue
        found.append(dict(at=host[3], u=host[4], road=mains[host[1]], n=number, to=to, r=route, turn=before.get('turn:lanes')))
    plain = lambda s: re.sub(r'\W', '', re.sub(r' (Northeast|Northwest|Southeast|Southwest|Road|Street|Avenue|Drive|Boulevard|Parkway|Highway)\b', '', s)).lower()
    titles = {'The Perimeter': 'I-285', 'Interstate 75': 'I-75', 'Interstate 85': 'I-85', 'Northeast Expressway': 'I-85', 'Georgia 400': 'GA-400', 'Stone Mountain Freeway': 'US-78',
              'Langford Parkway': 'GA-166', 'Ralph David Abernathy Freeway': 'I-20', 'Downtown Connector': 'I-75'}
    pairs = []
    for i, e in enumerate(found):
        for g, ramp in gores.items():
            d = math.dist(e['at'], g)
            v = arrive[g]['p'][-2]
            size = math.dist(v, g) or 1
            if d > 460 or ((g[0]-v[0])*e['u'][0]+(g[1]-v[1])*e['u'][1])/size < .4 or arrive[g]['n'] != e['road']['n']: continue
            title = ramp.get('destination') or ramp.get('n') or ''
            same = any(plain(title) and plain(title) == plain(name) for name in e['to']) or any(titles.get(title, '?') == r.split(' ')[0] for r in e['r'])
            if not same and d > 120: continue
            pairs.append((d + 200*(not same), i, g))
    out, taken, used = [], set(), set()
    entry = lambda e, p, **more: {'p': [round(a, 2) for a in p], **({'n': e['n']} if e['n'] else {}), **({'to': e['to']} if e['to'] else {}), **({'r': e['r']} if e['r'] else {}), **more}
    for _, i, g in sorted(pairs, key=lambda x: x[0]):
        if i in taken or g in used: continue
        taken.add(i)
        used.add(g)
        mark = arrows(found[i]['turn'], arrive[g]['l'])
        out.append(entry(found[i], g, **({'tl': mark} if mark else {})))
    for i, e in enumerate(found):
        if i in taken: continue
        # The game has no ramp here.
        if e['n'] and all(math.dist(e['at'], o['p']) > 60 for o in out): out.append(entry(e, e['at'], x=1))
    return sorted(out, key=lambda e: e['p']), len(gores)


def ramp_ends(real, road):
    """The arrows where a ramp meets its street."""
    a, b = (survey(q) for q in road['p'][-2:])
    size = math.dist(a, b)
    if size < .5: return None
    u = (b[0]-a[0])/size, (b[1]-a[1])/size
    best = None
    for tags, p in real.ways:
        if not tags['highway'].endswith('_link') or 'turn:lanes' not in tags: continue
        d = math.dist(p[-1], b)
        if d > 130 or best and d >= best[0]: continue
        v = p[-1][0]-p[-2][0], p[-1][1]-p[-2][1]
        if (v[0]*u[0]+v[1]*u[1])/(math.hypot(*v) or 1) > .5: best = d, tags
    return best and arrows(best[1]['turn:lanes'], road['l'], True)


def describe(real, roads):
    """Add the values to the roads given. Returns the exits on them."""
    begins = {tuple(r['p'][0]) for r in roads if r['c'].startswith('motorway')}
    for r in roads:
        if not r['c'].startswith('motorway'): continue
        r.update(lanes(real, r))
        if r['c'] == 'motorway_link' and tuple(r['p'][-1]) not in begins:
            marks = ramp_ends(real, r)
            if marks: r['tl'] = marks
    return exits(real, roads)


HALF_WIDTH = {1: 4.1, 2: 5.8, 3: 7.65, 4: 9.5}


def walls(real, roads):
    """Walls and guard rails beside a freeway, as lines the same distance from the game's paving as in reality."""
    mains = [r for r in roads if r['c'] == 'motorway' and r.get('o') and not r.get('b')]
    lines = [LineString(r['p']) for r in mains]
    tree = STRtree(lines)
    paved = STRtree([LineString(r['p']).buffer(HALF_WIDTH.get(r.get('l', 2), 7)+1.2) for r in roads if len(r['p']) > 1])
    out = []
    for kind, p in real.walls:
        run = []
        def close():
            if len(run) > 1:
                line = LineString(run).simplify(.4)
                if line.length > 18: out.append({'k': {'noise_barrier': 'n', 'guard_rail': 'g', 'jersey_barrier': 'j'}.get(kind, 'w'), 'p': [[round(a, 1) for a in q] for q in line.coords]})
            run.clear()
        wall = LineString(p)
        for i in range(int(wall.length/9)+1):
            q = wall.interpolate(i*9)
            a, b = (wall.interpolate(v).coords[0] for v in (max(0, i*9-4), min(wall.length, i*9+4)))
            size = math.dist(a, b) or 1
            u = (b[0]-a[0])/size, (b[1]-a[1])/size
            best = None
            for j in real.tree.query(q.buffer(48)):
                tags, c, d = real.pieces[j]
                if tags['highway'] != 'motorway': continue
                n = math.dist(c, d) or 1
                v = (d[0]-c[0])/n, (d[1]-c[1])/n
                off = LineString([c, d]).distance(q)
                if abs(u[0]*v[0]+u[1]*v[1]) > .85 and off < 48 and (best is None or off < best[0]): best = off, tags, v, c, d
            spot = None
            if best:
                off, tags, v, c, d = best
                foot = LineString([c, d]).interpolate(LineString([c, d]).project(q)).coords[0]
                side = math.copysign(1, -v[1]*(q.x-foot[0]) + v[0]*(q.y-foot[1]))
                gap = min(5.5, max(2.4, off - int(tags.get('lanes', 4))*1.85 - 3))   # (the fill's buildings start 7 m out)
                g = Point(project(foot))
                for j in sorted(tree.query(g.buffer(60)), key=lambda j: lines[j].distance(g)):
                    s = lines[j].project(g)
                    if not 1 < s < lines[j].length-1: continue
                    e, f = (lines[j].interpolate(k).coords[0] for k in (s-1, s+1))
                    n = math.dist(e, f)
                    w = (f[0]-e[0])/n, (f[1]-e[1])/n
                    if w[0]*v[0]+w[1]*v[1] < .8: continue
                    o = side*(HALF_WIDTH.get(mains[j]['l'], 9.5)+gap)
                    m = lines[j].interpolate(s)
                    spot = m.x-w[1]*o, m.y+w[0]*o
                    break
            if spot and (len(paved.query(Point(spot), predicate='intersects')) or run and len(paved.query(LineString([run[-1], spot]), predicate='intersects'))): spot = None
            if spot is None or run and math.dist(run[-1], spot) > 22: close()
            if spot: run.append(spot)
        close()
    return out


def details(file, roads):
    real = Survey(file)
    signs, gores = describe(real, roads)
    # city.json stays as it is. Its freeways get theirs from here, by their place in its list of roads.
    town = [{'l': 3 if r['c'] == 'motorway' else 1, **r, 'k': i} for i, r in enumerate(CITY['roads']) if r['c'].startswith('motorway')]
    known = [set(r) for r in town]
    inner, more = describe(real, town)
    core = [{'i': r['k'], **{k: r[k] for k in ('ms', 'hov', 'tl') if k in r and k not in old}} for r, old in zip(town, known)]
    core = [c for c in core if len(c) > 1]
    signs += [e for e in inner if all(math.dist(e['p'], o['p']) > 40 for o in signs)]
    print('Exits', len(signs), 'with a ramp', sum('x' not in e for e in signs), 'of', gores+more, 'speed limits', sum('ms' in r for r in roads)+sum('ms' in c for c in core),
          'HOV', sum('hov' in r for r in roads)+sum('hov' in c for c in core), 'turn lanes', sum('tl' in e for e in signs)+sum('tl' in r for r in roads)+sum('tl' in c for c in core))
    sides = walls(real, CITY['roads']+roads)
    print('Walls and rails', len(sides), 'km', round(sum(LineString(w['p']).length for w in sides)/1000, 1))
    return dict(exits=signs, core=core, walls=sides)
