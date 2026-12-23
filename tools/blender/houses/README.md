# tools/blender/houses: the small parts of Atlanta's houses

Posts, braces, chimney tops and stones, modelled from numbers and written as plain vertex lists. The houses themselves are
code (`samples/shared/architecture/`): it decides where a part stands, how tall it is and what it is painted, and
`parts.js` writes it into the streamed batch of its map cell. So a part costs no draw call, no material and no file of its
own in play, and it wears the same brick, boards and stone as the wall beside it.

```bash
blender -b --factory-startup -P tools/blender/houses/house_kit.py -- [--no-render] [--out dir]
```

builds every part, measures its ambient occlusion with rays against its own mesh, writes
`samples/shared/architecture/parts.json` (59 KB, 11 KB gzipped, inside the game's script) and renders
`house_kit.png` into `--out` (default `tools/blender/out/houses`, git-ignored). The script is the source; the JSON is its output.

| Part | Triangles | What | Stretches |
|---|---:|---|---|
| `battered` | 72 | tapered bungalow post on its plinth, with a cap | shaft, above 0.6 m |
| `twin` | 46 | two slim posts under one cap | shaft, above 0.6 m |
| `coping` | 20 | the stone on a brick porch pier | |
| `turned` | 128 | Queen Anne porch post: square foot, turned rings, square head | above 1.5 m |
| `tuscan` | 164 | round column with base and capital | above 1.2 m |
| `brace` | 32 | knee brace under a gable's overhang | |
| `scroll` | 40 | sawn bracket between a post and the frieze | |
| `tail` | 12 | the end of a rafter under open eaves | leans with the roof |
| `stack` | 82 | corbelled top of a chimney | sides move out to the stack's size |
| `pot` | 76 | clay chimney pot | |
| `granite`, `granite2` | 42 | 1.5 m of coursed granite retaining wall, two patterns | along the wall |
| `block` | 34 | the stone at the end of that wall, by steps and drives | |
| `rocker` | 154 | porch rocking chair | |
| `swing` | 90 | porch swing on its chains | chains, to the ceiling |
| `finial` | 45 | turned point on a turret or a gable | |

**Contract.** Metres, +Y up, +Z out of the house towards the street, origin where the part meets what carries it. In the
JSON: `size` and `cut` in millimetres, `slots` the names of its paints, `v` eight numbers a corner (position in mm, normal
in 127ths, shade in hundredths, slot), `f` its faces as corner lists. `cut` is the height above which a part is moved, not
scaled, so a taller porch has a longer shaft and the same capital. A new part needs a function in `house_kit.py` and a call
of `part(g, name, x, y, z, { slot: finish }, options)`.

Parts are for close range: they go into the `fine` buffer of the building tiles (`style.fineDist`, 140 m in Atlanta,
`src/world/Buildings.js`) and phones do not draw them. What stands for a part further off is a plain core in the low tile
(a post's shaft, a chimney's courses, one block for a wall), a little thinner than the part, so that the two never fight.
