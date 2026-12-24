# Works kit

Construction machines and sites, road works, service vehicles and the city's events, built in Blender from code: no
downloaded models, no brand, no maker's shape or name. The engine draws them as `samples/public/works/kit.glb` (desktop) and
`lite.glb` (phones) through `src/world/WorksKit.js`; `src/world/StreetLife.js` puts them on the street.

```
python3.13 -m venv /tmp/bpy && /tmp/bpy/bin/pip install bpy==5.3.1 numpy
PYTHONDONTWRITEBYTECODE=1 /tmp/bpy/bin/python tools/blender/works/works_kit.py --        # both files, about 10 s
  --only excBase,excHouse --out /tmp/w     some pieces, elsewhere
npm run dev, then /dev/works.html?family=machines   or ?only=foodTruck   or ?scene=building    (samples/dev/works.js)
node tools/checks/works-shots.mjs /tmp/w "scene=works" "-9,6,34>-2,0.5,4"                pictures of it, headless
```

| Module | What it builds |
|---|---|
| `base.py` | the kit's materials, the piece registry, wheels, lorry cabs, chassis, lattice booms, lettering |
| `machines.py` | excavator, wheel loader, tipper, mixer, flat lorry, tower crane, mobile crane |
| `sites.py` | hoarding, gate, scaffolding, steel frame, core, cabins, skip, generator, light tower, stacks of material, trench, plates, arrow board, signs, the loose cones, drums and barriers |
| `events.py` | fire engine, ambulance, refuse lorry, delivery van, food truck, market stall, stage, film gear, race arch, parade floats, flags, helicopter, airship, pigeons, hydrant, steam stack |
| `works_kit.py` | builds both levels, checks the triangle caps and file sizes, exports and compresses |

Rules. The frame is the game's: metres, +Y up, a piece's front to -Z, its foot on y = 0. A loose piece (`l...`) has its
origin at the middle of its physics box (`half`). Two levels: near, and `<piece>_far` (the same builder with plainer
shapes, collapsed to its cap). The colour is in the vertex colours, with the street kit's baked wear; roughness and
metalness are the material's; what a lamp does is the material's name (`WorksKit.js` CODES: beacon, red, blue, hazard, arrow,
work light, headlight, tail light, aviation light, window, kitchen, flag). `Works Tint` and `Works TintCloth` take the instance
colour. A plate has two faces 4 mm apart: the engine draws front faces only.

Joints (a part's origin; `StreetLifeScenes.js` turns them):

| Part | Sits at |
|---|---|
| `excHouse` on `excBase` | (0, 1.02, 0), turns about Y |
| `excBoom` on `excHouse` | (0.05, 0.62, -0.55), about X |
| `excStick` on `excBoom` | (0, 0.35, -5.6), about X; `excBucket` on `excStick` at (0, -2.7, 0) |
| `loaderArm` on `loader` | (0, 1.75, -1.55), about X |
| `tipperBed` on `tipper` | (0, 1.2, 3.35), about X; `mixerDrum` on `mixer` at (0, 2.05, -1.15), leaning back 0.14 rad, about Z |
| `craneTop` on 3 m `craneMast` sections | the top of the mast, about Y; the trolley at y = 1.82 under the jib |
| `mobHouse` on `mobileCrane` | (0, 1.5, 1.3), about Y; `mobBoom` on it at (0, 0.95, 1.4), about X, its tip at z = -24.2 |
| `rotor` on `heli` | (0, 2.35, 0.1); `pigeonWing` on `pigeon` at (+-0.045, 0.17, 0) |
