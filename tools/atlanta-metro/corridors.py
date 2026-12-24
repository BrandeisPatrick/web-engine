"""Major surface roads beyond the first corridors, traced on the same OSM graph.

Controls are hints in the game frame, near vertices of the named street. A road starts and
ends on another road (joined to the nearest one), on the local street network ('local') or just
past a freeway ('free': cut back to the far ramp terminal by highways.py). Roads that cross each
other share a junction: the local streets of this bake are flat, so only freeways have levels.
"""
import math
from collections import defaultdict
from itertools import pairwise

import networkx as nx
from shapely.geometry import LineString, Point
from shapely.ops import substring

from routes import NODES, plain, project, smooth


def survey(p):
    """The survey position of a point in the game frame: the inverse of project()."""
    r = math.hypot(*p)
    lo, hi = r, 3*r + 1
    for _ in range(60):
        mid = (lo+hi)/2
        d = max(0, mid-4250)
        k = mid if not d else 4250 + .38*d + .62*480*(1 - math.exp(-d/480))
        lo, hi = (mid, hi) if k < r else (lo, mid)
    return tuple(x*lo/max(r, .001) for x in p)


N = lambda k: project(NODES[k])
# title, other OSM names on the way, class, lanes, start, end, controls
CORRIDORS = [
    ('Northside Drive Northwest', '', 'trunk', 4, 'local', 'join', [(-1610,-3930), (-1524,-4515), (-1240,-5900), (-1158,-6274)]),
    ('Northside Parkway Northwest', 'Northside Drive Northwest', 'primary', 4, 'join', 'join', [(-1158,-6274), (-1300,-6232), (-1800,-6200), (-2440,-6450), (-2450,-6800), (-2706,-7069), (-3300,-7070)]),
    ('Cobb Parkway', 'Cobb Parkway South|Cobb Parkway Southeast|Northside Parkway Northwest', 'primary', 4, 'join', 'free', [(-3300,-7070), (-3660,-7300), (-3600,-7560), (-3900,-7740), (-4177,-7818), (-4420,-8080)]),
    ('West Paces Ferry Road Northwest', '', 'secondary', 4, 'local', 'join', [(-60,-6480), (-1300,-6620), (-2000,-6670), (-2440,-6530)]),
    ('Paces Ferry Road', 'West Paces Ferry Road Northwest|Paces Ferry Road Northwest|Paces Ferry Road Southeast', 'secondary', 2, 'join', 'free', [(-2440,-6500), (-2620,-6500), (-3000,-6700), (-3700,-6780), (-4060,-6810), (-4210,-7010), (-4720,-6870), (-4838,-6762), (-5060,-6600)]),
    ('Howell Mill Road Northwest', '', 'secondary', 2, 'local', 'join', [(-1990,-3320), (-2330,-4010), (-1930,-4572), (-1870,-4980), (-1900,-5250), (-1720,-5700), (-1880,-6080), (-2380,-6330), (-2360,-6410)]),
    ('Marietta Boulevard Northwest', 'South Atlanta Road Southeast|Atlanta Road Southeast', 'secondary', 4, 'local', 'free', [(-3300,-1960), (-3680,-2300), (-3480,-3000), (-3630,-3900), (-3560,-4500), (-4350,-4850), (-4420,-5250), (-5300,-5400), (-5460,-5580), (-5660,-5740)]),
    ('Martin Luther King Junior Drive Southwest', 'Martin Luther King Junior Drive', 'secondary', 4, 'local', 'free', [(-3480,760), (-4000,740), (-4480,850), (-4760,1010), (-5200,1000), (-5500,730), (-5650,740), (-6000,500), (-6240,480), (-6430,700), (-6612,539), (-6850,300)]),
    ('Hamilton E Holmes Drive', 'Hamilton E Holmes Drive Northwest|Hamilton E Holmes Drive Southwest|James Jackson Parkway Northwest', 'secondary', 4, 'join', 'join', [(-5650,740), (-5688,303), (-5770,-300), (-5820,-870), (-5790,-1350)]),
    ('James Jackson Parkway', 'James Jackson Parkway Northwest|South Cobb Drive', 'secondary', 4, 'join', 'free', [(-5790,-1350), (-5860,-1650), (-5600,-2600), (-5450,-3800), (-5420,-4080), (-5791,-4538), (-5890,-4800)]),
    ('Donald Lee Hollowell Parkway Northwest', '', 'primary', 4, 'local', 'free', [(-2560,-1420), (-3400,-1300), (-4050,-1210), (-4450,-1230), (-4870,-1600), (-5400,-1500), (-5700,-1270), (-6100,-1660), (-6408,-1967), (-6570,-2300)]),
    ('Joseph E. Boone Boulevard Northwest', 'Collier Drive Northwest', 'secondary', 2, 'local', 'join', [(-2690,-320), (-3400,-330), (-4500,-350), (-5450,-300), (-5770,-290)]),
    ('Cascade Avenue Southwest', 'Ralph David Abernathy Boulevard|Cascade Road|Cascade Road Southwest', 'secondary', 2, 'local', 'join', [(-3550,2420), (-3870,2360), (-4010,2370), (-4050,2800), (-4550,3370)]),
    ('Cascade Road Southwest', 'Cascade Road|Cascade Avenue Southwest', 'secondary', 2, 'join', 'free', [(-4550,3370), (-5030,3160), (-5480,3200), (-6100,3000), (-6661,2690), (-6950,2620)]),
    ('Lee Street Southwest', 'Main Street', 'primary', 4, 'local', 'join', [(-2260,3280), (-2870,4000), (-2880,4180), (-2790,5000), (-2722,5245), (-2720,5400)]),
    ('Main Street', 'Lee Street Southwest|Roosevelt Highway|East Point Street|South Main Street', 'primary', 4, 'join', 'free', [(-2720,5400), (-3000,5500), (-3200,5780), (-3130,6000), (-3150,6250), (-3320,7000), (-3310,7480), (-3800,7830), (-4250,8130), (-4450,8320), (-4926,8336), (-5200,8320)]),
    ('Campbellton Road Southwest', 'Campbellton Road|Mount Gilead Road Southwest|Greenbriar Parkway Southwest', 'secondary', 4, 'join', 'free', [(-2880,4180), (-4000,4220), (-4900,4350), (-5400,4310), (-5700,4650), (-5790,4770), (-5712,4880), (-5705,4960)]),
    ('Northside Drive Southwest', '', 'primary', 4, (-1353.7,1400), 'local', [(-1353.7,1400), (-1560,1900), (-1640,2330)]),
    ('Joseph E. Lowery Boulevard', '', 'secondary', 2, 'local', 'local', [(-2500,1300), (-2508,2115), (-2500,2460)]),
    ('Boulevard Southeast', '', 'secondary', 4, 'local', 'local', [(2060,1480), (2070,1932), (2070,2260)]),
    ('Metropolitan Parkway Southwest', 'Metropolitan Parkway', 'primary', 4, 'local', 'join', [(-1630,3180), (-1600,4220), (-1270,5568), (-1200,6030), (-1130,6220)]),
    ('Dogwood Drive', 'Metropolitan Parkway Southwest|North Central Avenue', 'primary', 4, 'join', 'join', [(-1130,6220), (-1160,6400), (-1080,6980), (-1190,7130)]),
    ('Central Avenue', 'North Central Avenue|South Central Avenue|Porsche Avenue|Old Dixie Road|Crown Road Southeast|Crown Road', 'primary', 4, 'join', 'free', [(-1190,7130), (-700,7380), (-324,7486), (-60,7640), (90,8000), (20,8200), (139,8364), (230,8500)]),
    ('University Avenue', 'McDonough Boulevard Southeast|University Avenue Southwest', 'secondary', 4, 'join', 'join', [(-1600,4210), (-1000,4260), (-416,4281), (-60,4390), (210,4310), (480,4530)]),
    ('Jonesboro Road Southeast', 'McDonough Boulevard Southeast|Jonesboro Road', 'secondary', 4, 'join', 'free', [(480,4530), (900,5250), (1700,5800), (1410,6280), (1341,7470), (1480,7780)]),
    ('Cleveland Avenue', 'East Cleveland Avenue|Cleveland Avenue Southwest|Cleveland Avenue Southeast|Irene Kidd Parkway|West Cleveland Avenue', 'secondary', 4, 'join', 'join', [(-3150,6200), (-2920,6170), (-2560,6100), (-1860,6150), (-1381,6216), (-538,6283), (100,6290), (760,6290), (1390,6270)]),
    ('Moreland Avenue Southeast', 'Moreland Avenue', 'trunk', 4, 'local', 'free', [(3825,1100), (3819,1706), (3600,3200), (3100,4500), (2740,5400), (2700,5750), (2880,6250), (2965,6600), (3060,6820)]),
    ('McDonough Boulevard Southeast', '', 'secondary', 2, 'join', 'join', [(480,4530), (1500,4760), (2700,4900), (2930,4850)]),
    ('Pryor Road', 'Pryor Street|Pryor Street Southwest|Pryor Road Southwest', 'secondary', 2, 'local', 'join', [(-270,3180), (-208,3392), (-270,4270)]),
    ('Hank Aaron Drive', 'Hank Aaron Drive Southwest|Hank Aaron Drive Southeast', 'secondary', 2, 'local', 'join', [(240,3350), (230,3900), (210,4290)]),
    ('Memorial Drive Southeast', 'Memorial Drive', 'primary', 4, 'local', 'free', [(4830,1340), (5500,1200), (6340,1050), (6900,850), (7200,420), (7700,-400), (7780,-650), (7950,-1000), (8144,-1157), (8330,-1500)]),
    ('Covington Highway', 'East College Avenue|North Avondale Road|Covington Road|North Avondale Road Southeast', 'primary', 4, 'local', 'free', [(6500,-920), (6700,-1080), (7190,-1130), (7580,-900), (7780,-600), (7800,-200), (8130,50), (8503,519), (8800,900)]),
    ('Glenwood Avenue Southeast', 'Glenwood Road', 'secondary', 2, 'local', 'free', [(4600,2060), (4889,1974), (5200,1850), (6400,1640), (7690,1490), (8502,1488), (8800,1480)]),
    ('Candler Road', 'South Candler Street|Candler Road Southeast|Flat Shoals Road|Flat Shoals Parkway', 'secondary', 4, 'local', 'free', [(6355,-100), (6380,500), (6340,1000), (6430,1650), (6805,3261), (6710,3700), (6810,4010), (6902,4104), (7030,4400)]),
    ('North Druid Hills Road', 'North Druid Hills Road Northeast', 'secondary', 4, N('ndhC'), 'join', [N('ndhC'), (5600,-3920), (6050,-3620), (6300,-3700), (6690,-3480)]),
    ('Lawrenceville Highway', 'North Druid Hills Road', 'primary', 4, 'join', 'free', [(6690,-3480), (6980,-4120), (7386,-4296), (7650,-4560)]),
    ('Lavista Road', '', 'secondary', 2, N('lavC'), 'free', [N('lavC'), (6080,-4480), (6500,-4880), (6600,-5180), (7100,-5430), (7416,-5349), (7700,-5370)]),
    ('Buford Highway', '', 'primary', 6, N('dorf'), 'join', [N('dorf'), (5739,-8444), (5900,-8600), (6100,-8830)]),
    ('Oakcliff Road', 'Oakcliff Extended|Winters Chapel Road|New Peachtree Road', 'secondary', 2, 'join', 'join', [(6100,-8830), (5950,-9150), (5750,-9550), (5910,-9700)]),
    ('Peachtree Industrial Boulevard', 'Winters Chapel Road', 'trunk', 4, 'join', N('auto'), [(5910,-9700), (5300,-9520), (5170,-9300), (5108,-8994), N('auto')]),
    ('Mount Vernon Highway', 'Mount Vernon Road|Mount Vernon Highway Northeast', 'secondary', 2, 'local', 'join', [(1180,-9930), (1618,-10060), (1840,-10160), (2080,-10420), (2480,-10620)]),
    ('Ashford Dunwoody Road Northeast', 'Ashford Dunwoody Road', 'secondary', 4, 'local', 'join', [(2590,-9880), (2560,-10100), (2480,-10620)]),
    ('Roswell Road', 'Roswell Road Northeast', 'primary', 4, N('springs'), 'join', [N('springs'), (520,-10200), (570,-10420)]),
    ('Abernathy Road Northeast', 'Abernathy Road', 'primary', 4, 'join', 'join', [(570,-10420), (1000,-10410), (1300,-10270), (1560,-10230), (1840,-10170)]),
    ('Virginia Avenue', 'North Central Avenue|Central Avenue', 'secondary', 4, 'join', 'join', [(-3270,6990), (-2380,7076), (-1600,7160), (-1430,7050), (-1250,7100)]),
    ('Camp Creek Parkway', '', 'primary', 4, 'join', 'free', [(-3310,7520), (-3800,7300), (-4170,7230), (-4600,7050), (-5300,6860), (-5670,6634), (-5880,6640)]),
    ('Mountain Industrial Boulevard', 'North Hairston Road', 'primary', 4, 'join', 'free', [(9520,-3880), (9480,-4060), (9348,-4388), (9300,-4650)]),
    ('Northside Drive', 'Northside Drive Northwest', 'secondary', 2, 'join', 'free', [(-1158,-6274), (-1050,-6700), (-2040,-7850), (-1950,-8400), (-2133,-9018), (-2100,-9300)]),
    ('Chamblee Tucker Road', '', 'secondary', 2, N('i85'), 'free', [N('i85'), (6100,-7280), (6300,-7330)]),
]
# Past the Perimeter (grow.py). The roads that bake.py ends just beyond it go on: title -> controls after the last one, end.
ONWARD = {
    'Cobb Parkway': ([(-4637,-8324), (-4928,-8661), (-5273,-9063), (-5659,-9699), (-5866,-10211)], 'join'),
    'Paces Ferry Road': ([(-5442,-6670)], 'join'),
    'Marietta Boulevard Northwest': ([(-5656,-5834), (-5565,-6146), (-5442,-6670), (-5593,-7002), (-6194,-7297), (-6415,-7944)], 'join'),
    'James Jackson Parkway': ([(-5728,-4462), (-5853,-4824), (-6049,-5492), (-6571,-6163), (-7031,-6839), (-7191,-7824)], 'join'),
    'Lawrenceville Highway': ([(9592,-6089), (11277,-7324)], 'join'),
    'Covington Highway': ([(8833,847), (9005,1485), (9102,1613), (10224,2070), (10734,2175)], 'join'),
    'Glenwood Avenue Southeast': ([(9005,1485)], 'join'),
    'Candler Road': ([(7460,4865), (8164,4852)], 'join'),
    'Moreland Avenue Southeast': ([(4257,8886)], 'join'),
    'Jonesboro Road Southeast': ([(1598,7982), (2065,8857), (2116,9045), (2565,9645), (2481,10352)], 'join'),
    'Central Avenue': ([(379,8886), (496,9460), (667,10102), (594,10333), (628,10398)], 'join'),
    'Main Street': ([(-5702,8301), (-6284,8629), (-6688,8807)], 'join'),
    'Camp Creek Parkway': ([(-9361,1918)], 'join'),
    'Cascade Road Southwest': ([(-9155,1747)], 'join'),
    'Martin Luther King Junior Drive Southwest': ([(-7031,-30), (-7169,-375), (-7466,-653)], 'join'),
}
ONWARD_NAMES = {     # more names of the same road out there
    'Cobb Parkway': 'Cobb Parkway South', 'Marietta Boulevard Northwest': 'Atlanta Road|South Atlanta Road|West Atlanta Road', 'Lawrenceville Highway': '',
    'Central Avenue': 'Old Dixie Highway', 'Candler Road': 'Flat Shoals Parkway',
}
DRAWN = '*'      # the controls are the road: the survey's one-way pairs make no way through there
OUTER = [
    ('Windy Hill Road', '', 'secondary', 4, 'join', 'join', [(-7191,-7824), (-6415,-7944), (-5222,-8335), (-4850,-8563), (-4311,-8554), (-3910,-8767), (-3738,-8838)]),
    ('Spring Road', '', 'secondary', 4, 'join', 'join', [(-6194,-7297), (-4257,-7889)]),
    ('Delk Road', 'South Cobb Drive', 'secondary', 4, 'join', 'join', [(-5532,-9372), (-4929,-9455), (-4214,-9530), (-3839,-9637)]),
    ('South Marietta Parkway', '', 'secondary', 4, 'join', 'join', [(-5866,-10211), (-5527,-10140), (-5097,-10472)]),
    ('Powers Ferry Road', '', 'secondary', 4, 'join', 'join', [(-3738,-8838), (-3774,-9377), (-3839,-9637), (-4361,-10018), (-5097,-10472)]),
    ('Roswell Road', '', 'primary', 4, 'join', 'join', [(598,-10386), (1233,-11152), (1849,-12239), (1804,-12903)]),
    ('Spalding Drive', 'Dalrymple Road', 'secondary', 2, 'join', 'join', [(1233,-11152), (1505,-11180), (1718,-11229), (2063,-11442), (2370,-11777), (4158,-11410), (4707,-11401), (5638,-11214)]),
    ('Northridge Road', '', 'secondary', 4, 'join', 'join', [(1849,-12239), (2178,-12263), (2302,-12259)]),
    ('Dunwoody Place', '', 'secondary', 4, 'join', 'join', [(2178,-12263), (2208,-12580), (1804,-12903)]),
    ('Roberts Drive', '', 'tertiary', 2, 'join', 'join', [(2302,-12259), (2370,-11777)]),
    ('Mount Vernon Road', '', 'secondary', 2, 'join', 'join', [(2480,-10620), (4707,-11401)]),
    ('Winters Chapel Road', '', 'secondary', 2, 'join', 'join', [(5910,-9700), (5638,-11214)]),
    ('Buford Highway', '', 'primary', 4, 'join', 'join', [(6114,-8797), (6660,-9328), (7764,-9531), (8286,-9886), (8460,-10043)]),
    ('Jimmy Carter Boulevard', '', 'primary', 4, 'join', 'join', [(7764,-9531), (8265,-8973), (8547,-8377), (8673,-7974), (9040,-7630), (9341,-7030), (9592,-6089)]),
    ('Beaver Ruin Road', '', 'secondary', 4, 'join', 'join', [(8460,-10043), (9558,-9335)]),
    ('Indian Trail Lilburn Road', '', 'secondary', 4, 'join', 'join', [(9558,-9335), (9865,-8806), (10382,-8245), (11277,-7324)]),
    ('Singleton Road', '', 'secondary', 2, 'join', 'join', [(8673,-7974), (10382,-8245)]),
    ('Wesley Chapel Road', '', 'secondary', 4, 'join', 'join', [(9102,1613), (8973,2591), (8946,2804), (8795,3307), (8548,3865), (8164,4852)]),
    ('Panola Road', '', 'secondary', 4, 'join', 'join', [(10734,2175), (10603,3090), (10376,3791), (10037,5123), (9595,6075)]),
    ('Snapfinger Road', '', 'secondary', 2, 'join', 'join', [(8795,3307), (9282,4383), (9595,6075)]),
    ('Riverdale Road', DRAWN, 'secondary', 4, 'join', 'join', [(-4061,7941), (-3985,7990), (-3890,8110), (-3800,8200), (-3700,8240), (-3587,8250), (-3400,8255), (-3208,8256), (-3070,8310), (-2960,8410), (-2895,8560),
        (-2870,8640), (-2800,8720), (-2700,8762), (-2600,8795), (-2520,8830), (-2480,8890), (-2475,8960), (-2457,9009)]),
    ('Riverdale Road', '', 'secondary', 4, 'join', 'join', [(-2457,9009), (-1964,9602)]),
    ('Terminal Parkway', DRAWN, 'secondary', 4, 'join', 'join', [(-3208,8256), (-3225,8170), (-3320,8110), (-3352,7990), (-3307,7910), (-3235,7795), (-3186,7731)]),
    ('North Terminal Parkway', DRAWN, 'tertiary', 2, 'join', 'join', [(-3186,7731), (-3110,7746), (-2990,7756), (-2925,7762), (-2893,7785), (-2880,7850)]),
    ('South Terminal Parkway', DRAWN, 'tertiary', 2, 'join', 'join', [(-2880,7850), (-2868,7930), (-2895,7962), (-2960,7962), (-3060,7946), (-3180,7925), (-3307,7910)]),
    ('Forest Parkway', '', 'secondary', 4, 'join', 'join', [(-2457,9009), (-1814,8910), (-1007,8963), (379,8886), (1489,8876), (2116,9045), (3015,9135), (4257,8886)]),
    ('Morrow Road', '', 'secondary', 2, 'join', 'join', [(667,10102), (2481,10352)]),
    ('Flat Shoals Road', '', 'secondary', 2, 'join', 'join', [(-1964,9602), (-3801,10012), (-4612,10185), (-5290,10228), (-5652,10027), (-5916,9898), (-6300,9823)]),
    ('Mallory Road', '', 'tertiary', 2, 'join', 'join', [(-6300,9823), (-6688,8807)]),
    ('Fulton Industrial Boulevard', '', 'primary', 4, 'join', 'join', [(-6498,-2168), (-7295,-888), (-7466,-653), (-8386,349), (-9155,1747), (-9361,1918)]),
]
# Replaced by the I-285 interchanges at Doraville: this street runs along the freeway itself.
DROPPED = {('dorf','auto')}


def node(p):
    return tuple(round(v, 1) for v in p)


def route(net, controls, names):
    """Vertices of the shortest way along the named streets through the controls."""
    names = {plain(n) for n in names if n}
    known = [v for n in names for v in net.points[n]]
    marks = []
    for p in controls:
        q = survey(p)
        marks.append(min(known, key=lambda v: math.dist(q, v)))
    path = [marks[0]]
    for (a, b), hint in zip(pairwise(marks), controls[1:]):
        if a == b: continue
        leg = nx.shortest_path(net.graph, a, b, weight=lambda u, v, d: d['d'] * (1 if d['n'] in names else 2 if d['k'].endswith('_link') else 5))
        path += leg[1:]
    # A control on the opposite carriageway or a side street would leave a spur.
    clean = []
    for p in path:
        if p in clean: del clean[clean.index(p):]
        clean.append(p)
    for u, v in pairwise(clean):
        net.edges.add((u, v))
        net.edges.add((v, u))
    far = [(round(d), p) for m, p in zip(marks, controls) if (d := math.dist(project(m), p)) > 40]
    return clean, far


def rounded(pts):
    for _ in range(3):
        pts = [pts[0], *(((a[0]*(1-k)+b[0]*k), (a[1]*(1-k)+b[1]*k)) for a, b in pairwise(pts) for k in (.25, .75)), pts[-1]]
    return pts


class Street:
    def __init__(self, key, line, style, free=None, local=()):
        self.key, self.line, self.style, self.free, self.local = key, line, style, free, set(local)
        self.names = [style['n']]
        self.nodes = {0: node(line.coords[0]), line.length: node(line.coords[-1])}

    def mark(self, d, p=None):
        """A junction at d, or the existing one within 14 m of it."""
        near = min(self.nodes, key=lambda s: abs(s-d))
        if abs(near-d) >= 14: self.nodes[near := d] = p or self.at(d)
        return self.nodes[near]

    def at(self, d):
        """Where mark(d) puts a junction."""
        near = min(self.nodes, key=lambda s: abs(s-d))
        return self.nodes[near] if abs(near-d) < 14 else node(self.line.interpolate(d).coords[0])

    def blocks(self):
        for a, b in pairwise(sorted(self.nodes)):
            p = list(substring(self.line, a, b).coords)
            yield LineString([self.nodes[a], *p[1:-1], self.nodes[b]]), self.style


def onward():
    """CORRIDORS going on past the Perimeter, and the roads out there. The old part is laid as it was, to the point where
    it ended, and the new part goes on from there: merged() makes one road of them."""
    more = []
    for title, alias, kind, lanes, first, last, controls in CORRIDORS:
        if last == 'free' and title in ONWARD:
            last, (further, end) = 'join', ONWARD[title]
            names = '|'.join(n for n in (alias, ONWARD_NAMES.get(title)) if n)
            more.append((title, names, kind, lanes, 'join', end, [controls[-1], *further]))
        yield title, alias, kind, lanes, first, last, controls
    yield from more
    yield from OUTER


def network(net, segments, verbose=False, corridors=CORRIDORS):
    """Every main street, old and new, with a common junction at each meeting point."""
    streets = [Street(k, l, t) for k, l, t in segments if k not in DROPPED]
    net.edges, net.fresh = set(), set()
    for title, alias, kind, lanes, first, last, controls in corridors:
        if alias == DRAWN:
            alias, far, pts = '', [], rounded(controls)
        else:
            path, far = route(net, controls, [title, *alias.split('|')])
            pts = [project(p) for p in path]
        if far and verbose: print('controls off the road', title, far)
        ends = []
        for spec, p, i in ((first, pts[0], 0), (last, pts[-1], -1)):
            if not isinstance(spec, str):
                ends.append(spec)
            elif spec == 'join':
                road = min(streets, key=lambda s: s.line.distance(Point(p)))
                gap = road.line.distance(Point(p))
                if gap > 115:   # the first of two new roads that continue each other
                    ends.append(p)
                    continue
                d = road.line.project(Point(p))
                snug = min((s for s in road.nodes), key=lambda s: abs(s-d))
                if abs(snug-d) < 34: d = snug
                ends.append(road.mark(d))
            else:
                ends.append(p)
                if spec == 'local': net.fresh.add(node(p))
        body = [p for p in pts if min(math.dist(p, ends[0]), math.dist(p, ends[1])) > 22]
        if corridors is not CORRIDORS and title in ONWARD and any(o.style['n'] == title for o in streets):
            # It goes on from its own first part: leave the points of the other carriageway beside that end out.
            own = next(o for o in reversed(streets) if o.style['n'] == title).line
            body = [p for p in body if math.dist(p, ends[0]) > 110 or own.project(Point(p)) > own.length-.01]
        line = smooth([ends[0], *body, ends[1]])
        style = dict(n=title, c=kind, l=lanes)
        s = Street(('new', len(streets)), line, style, free=last == 'free',
                   local=[node(p) for p, spec in zip(ends, (first, last)) if spec == 'local'])
        s.names += alias.split('|')
        if not line.is_simple: print('loop in', title)
        # Shared junctions where the new road crosses the others.
        for other in streets:
            if not other.line.intersects(line): continue
            x = line.intersection(other.line)
            for g in getattr(x, 'geoms', [x]):
                if g.geom_type != 'Point':
                    print('shared street', title, other.style['n'], g.wkt[:90])
                    continue
                d, e = line.project(g), other.line.project(g)
                p = other.mark(e)
                near = min(s.nodes, key=lambda v: abs(v-d))
                if abs(near-d) >= 14 and p in (s.nodes[0], s.nodes[line.length]):
                    # It overshoots the road it ends on.
                    first = p == s.nodes[0]
                    kept = substring(line, d, line.length) if first else substring(line, 0, d)
                    nodes = {v - (d if first else 0): q for v, q in s.nodes.items() if q != p and (v > d if first else v < d)}
                    s.line = line = LineString([p, *kept.coords[1:]] if first else [*kept.coords[:-1], p])
                    s.nodes = {0: node(line.coords[0]), **nodes, line.length: node(line.coords[-1])}
                    continue
                if abs(near-d) < 14:
                    if s.nodes[near] != p and math.dist(s.nodes[near], p) > .2:
                        print('close junctions', title, other.style['n'], s.nodes[near], p)
                    continue
                s.nodes[d] = p
        streets.append(s)
    if corridors is not CORRIDORS: tie_ends(streets)
    return merged(streets)


def tie_ends(streets):
    """Tie an end to a road that was laid after it."""
    for s in streets:
        for d in (0, s.line.length):
            p = s.nodes.get(d)
            if p is None or p in s.local or any(p in o.nodes.values() for o in streets if o is not s): continue
            near = min((o for o in streets if o is not s), key=lambda o: o.line.distance(Point(p)))
            if near.line.distance(Point(p)) > 35: continue
            q = near.mark(near.line.project(Point(p)))
            pts = [c for c in s.line.coords[1:-1] if math.dist(c, q) > 12]
            old = dict(s.nodes)
            s.line = LineString([q, *pts, s.line.coords[-1]] if not d else [s.line.coords[0], *pts, q])
            s.nodes = {0: node(s.line.coords[0]), s.line.length: node(s.line.coords[-1])}
            for v in old.values():
                e = s.line.project(Point(v))
                if min(e, s.line.length-e) > 12: s.nodes[e] = v


def merged(streets):
    """One line for two pieces that only continue each other, so a freeway can cross at the seam."""
    todo = True
    while todo:
        todo = False
        at_end = defaultdict(list)
        for s in streets:
            for d, p in s.nodes.items(): at_end[p].append((s, d))
        for p, users in at_end.items():
            if len(users) != 2 or users[0][0] is users[1][0]: continue
            (a, d), (b, e) = users
            inside = lambda s, v: .01 < v < s.line.length-.01
            if inside(a, d) or inside(b, e) or any(a.style[k] != b.style[k] for k in 'ncl') or p in a.local | b.local: continue
            first, second = (list(s.line.coords) for s in (a, b))
            marks = [list(s.nodes.values()) for s in (a, b)]
            if d < .01: first.reverse()
            if e > .01: second.reverse()
            line = LineString([*first[:-1], p, *second[1:]])
            free = a.free and d < .01 or b.free
            if a.free and d < .01: line = LineString(line.coords[::-1])
            m = Street(a.key, line, a.style, free, a.local | b.local)
            m.names = a.names + b.names
            for q in marks[0]+marks[1]:
                s = line.project(Point(q))
                if q != p and min(s, line.length-s) > .5: m.nodes[s] = q
            streets[streets.index(a)] = m
            streets.remove(b)
            todo = True
            break
    return streets


def loose_ends(streets):
    for s in streets:
        if s.key[0] != 'new': continue
        for p in (s.nodes[0], s.nodes[s.line.length]):
            if p not in s.local and not (s.free and p == s.nodes[s.line.length]) and sum(
                    p in o.nodes.values() for o in streets) < 2:
                yield s.style['n'], p


if __name__ == '__main__':
    import json
    import sys
    from routes import Network, surface
    net = Network(sys.argv[1])
    streets = network(net, list(surface(net)), True)
    roads = [dict(t, p=[node(p) for p in l.coords]) for s in streets for l, t in s.blocks()]
    json.dump(dict(roads=roads), open(sys.argv[2], 'w'))
    new = [s for s in streets if s.key[0] == 'new']
    print(len(new), 'new corridors', round(sum(s.line.length for s in new)/1000, 1), 'km')
    for s in new: print(s.style['n'], round(s.line.length), s.nodes[0], s.nodes[s.line.length], len(s.nodes)-2)
    print('loose', list(loose_ends(streets)))
