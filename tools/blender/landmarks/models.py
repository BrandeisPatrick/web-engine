"""What every city's landmark set shares: the city's map records and plan geometry on them, the level budgets, and
the choice of city. A city's set is a module named after it (atlanta.py, chicago.py) that builds its models with
these helpers and mesh.Mesh; use(city) loads the city's map and its module, after which this module carries the set:

  CITY, MAP            the city's name and the path of its samples/public/<city>/map/city.json
  LANDMARKS            name -> dict(replaces = the map name (or a list of names) whose records the model stands for,
                       height = the real height to the highest point, kind = a key of BUDGETS, build = fn(lod) -> Mesh,
                       origin_is = how the origin was found; detail = a triangle budget: the landmark has a fourth
                       level, build('detail'), for a person at its foot; skirt = how deep its walls run below the
                       ground when not mesh.SKIRT; site = dict(ring, solid) for a landmark the map has no record of,
                       or only a part of (landmarks.py; replaces is then [] or that part's name); apart = True: faces laid
                       over each other (murals, shop pictures, bands) are kept a few centimetres apart (Mesh.apart), so
                       that they do not flicker))
  ORIGINS              name -> (x, z): the model's origin in the bake frame (x east, z south), at ground level
  PICTURES             what pictures.py needs of the city: the skyline camera and where each near view stands

Everything is in the game frame (mesh.py) relative to the landmark's origin. The model is not rotated: the engine
places it at (origin.x, ground, origin.z) with no turn, so footprint points keep their bake coordinates minus the
origin.
"""
import importlib
import json
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
GROUND = (0.0, 0.8, 80.0, 1.0)      # Mesh.grade of a tower: its foot stands among other buildings, in less sky
BUDGETS = {'tower': {'near': 6000, 'mid': 1500, 'far': 300}, 'large': {'near': 12000, 'mid': 1500, 'far': 300},
           'street': {'near': 12000, 'mid': 1500, 'far': 500}}     # a street is some thirty buildings, a dozen triangles each
CITY = MAP = None
LANDMARKS, ORIGINS, PICTURES = {}, {}, {}
_records = None
MODULES = {'nyc': 'newyork'}       # a city whose module is not named after its folder in samples/public


def use(city):
    """Load the city's map and its set (the module `city`); returns that module."""
    global CITY, MAP, _records, LANDMARKS, ORIGINS, PICTURES
    CITY, MAP, _records = city, os.path.join(REPO, 'samples', 'public', city, 'map', 'city.json'), None
    mod = importlib.import_module(MODULES.get(city, city))
    LANDMARKS, ORIGINS, PICTURES = mod.LANDMARKS, mod.ORIGINS, mod.PICTURES
    return mod


def all_records():
    global _records
    if _records is None:
        _records = json.load(open(MAP))['buildings']
    return _records


def names(replaces):
    return [replaces] if isinstance(replaces, str) else list(replaces)


def records(name):
    """The records with the name (or any of the names in a list)."""
    ns = names(name)
    return [b for b in all_records() if b.get('n') in ns]


def local(ring, origin):
    return [(x - origin[0], z - origin[1]) for x, z in ring]


def turned(rot, c=(0.0, 0.0)):
    """(a, b) in a frame turned by rot about c -> (x, z)."""
    cs, sn = math.cos(rot), math.sin(rot)
    return lambda a, b: (c[0] + a * cs - b * sn, c[1] + a * sn + b * cs)


def centre(ring):
    xs, zs = [p[0] for p in ring], [p[1] for p in ring]
    return (min(xs) + max(xs)) / 2, (min(zs) + max(zs)) / 2


def inside(p, ring):
    hit = False
    for a, b in zip(ring, ring[1:] + ring[:1]):
        if (a[1] > p[1]) != (b[1] > p[1]) and p[0] < a[0] + (p[1] - a[1]) * (b[0] - a[0]) / (b[1] - a[1]):
            hit = not hit
    return hit


def edges(ring):
    """Per edge of an outward ring: (a, b, length, midpoint, outward normal)."""
    out = []
    for a, b in zip(ring, ring[1:] + ring[:1]):
        L = math.dist(a, b) or 1e-9
        out.append((a, b, L, ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), (-(b[1] - a[1]) / L, (b[0] - a[0]) / L)))
    return out


def bbox_centre(name, pred=lambda b: True):
    """The centre of the bounding box of the records with the name that pass pred, rounded to 0.1 m."""
    pts = [p for b in records(name) if pred(b) for p in b['p']]
    return (round((min(p[0] for p in pts) + max(p[0] for p in pts)) / 2, 1),
            round((min(p[1] for p in pts) + max(p[1] for p in pts)) / 2, 1))
