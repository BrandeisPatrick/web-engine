# The people kit

Pedestrians for the city demos, made from code: sculpted, dressed, rigged and animated in Blender's Python. They are
ordinary clothed adults. Nobody is a portrait of a real person, and nothing carries a brand or a logo.

```
python3.13 -m venv venv && venv/bin/pip install bpy==5.3.1
PYTHONDONTWRITEBYTECODE=1 venv/bin/python tools/blender/people/people_kit.py --out <folder>
```

It writes `samples/public/people/people.glb` (the desktop's file) and `people-lite.glb` (the phones'). A full build takes
about two minutes on four cores. Built parts are kept in `<folder>/cache` until a source file here changes.

| File | What it holds |
|---|---|
| `sdf.py` | shapes as distance fields in numpy; field to mesh (surface nets), Blender's Decimate, every vertex put back on the field, normals from the field |
| `body.py` | the skeleton (30 bones), the bare figure of the two bodies `m` and `f`, the skin weights, where a fuller build grows |
| `head.py` | one sculpted head with its options and eight faces made from it (`m1` to `m4`, `f1` to `f4`; the fourth of each is a senior), brows, lashes, eyeballs |
| `hair.py` | hair, beards, a headscarf, hats, a hard hat, glasses |
| `clothes.py` | tops, trousers, skirts, dresses, shoes, bags, scarves, the safety vest |
| `carried.py` | phone, cup, umbrella, pushchair, the dog |
| `motion.py` | the clips: poses written as functions of time, legs placed by where the feet stand |
| `parts.py` | every part by name, its triangles per level, and the meshes' colour channels |
| `people_kit.py` | the armature, the export, the checks |

## The contract (what `src/world/People.js` reads)

- **Frame.** Metres, +Y up, the figure faces +Z, feet on y = 0. The rest pose is 1.78 m tall with the arms 35 degrees out.
  A shorter person is the same figure scaled.
- **Meshes** are named `<part>.<near|mid|low|far>`. A part leaves out a level it does not need (a phone has no far level).
  Parts that belong to a body end in `_m` or `_f`; a person takes all of theirs from one body.
- **Levels.** A dressed person is about 16,500 triangles near, 3,000 mid, 480 low and 90 far.
- **One skeleton.** Every bone's rest frame is the world's, so a clip's turns are plain. `propL` and `propR` sit at the
  grips and stay upright: what is held hangs from them. The dog borrows the same bones and has its own clips.
- **Clips** are glTF animations. The root node's extras list them: `clips` is `{ name: [seconds, speed] }`, where speed is
  the walk's own in m/s (0: standing). Play a walk at `speed wanted / speed` and the feet do not slide. `seat` is the
  height of the seat the sitting clips are made for.
- **The vertex colour is not a colour.** r: how open the point is (1 open, 0 deep in a fold). g: slot times 8, which of the
  person's colours the triangle takes (`parts.SLOTS`). b: how far a fuller build pushes the point out; on a face, the blush.
  a: 0.5 + d / 0.06, where d is the metres to the nearest seam; on a face, to the edge of the lips. The shader draws a crisp
  line where d is zero, so a seam is sharp on a coarse mesh. A seam's distance must be positive on the open cloth and
  negative past the line, or false lines appear. On the safety vest the inside of the line is the reflective band.

## Adding a part

Write a function in `clothes.py` or `hair.py` that returns its pieces, name it in `parts.PARTS`, build with
`--only <name> --no-files`, then dress people in it in `dressPerson` (`src/world/People.js`). Look at it on
`/dev/people.html`. A layer over another must leave nothing of the lower one inside it: cut the lower one away
(`vest` and `tank` show how), or it shows through when a person has a fuller build.
