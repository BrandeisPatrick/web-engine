# Miami landmarks: credits

Every file in this folder was made in this repository (https://github.com/BrandeisPatrick/web-engine) and is under
the repository's licence (MIT). Nothing in it was downloaded, scanned or traced from photographs: the models are
built from numbers by `tools/blender/landmarks/landmarks.py` (`miami.py`,
`miami_sites.py`), standing on the building footprints of
`../map/city.json` (© OpenStreetMap contributors, ODbL 1.0, see `../CREDITS.md`), at heights and with forms taken
from public descriptions of the buildings (height, shape, materials). The tiles and the night masks are painted with
numpy in the same script. The models carry no logos, lettering, numerals or signs (lights and neon are plain lit
colours), and their files and nodes have neutral names.

Rebuild everything: `blender -b --factory-startup -P tools/blender/landmarks/landmarks.py -- --city miami`.

| File | What | Licence |
|---|---|---|
| Every file in this folder | `phone.glb`, `tower-tiered-crown.glb`, `tower-oval-glass.glb`, `tower-curved-glass.glb`, `slab-trio.glb`, `tower-deco-hall.glb`, `low-deco-fin.glb`, `tower-sail.glb`, `tower-steps.glb`, `tower-disc.glb`, `tower-gateway.glb`, `tower-coral.glb`, `low-deco-trio.glb`, `low-deco-tee.glb`, `low-villa.glb` (each three levels of detail), `tile_{balconies,glazing,stucco,plain}_{diff,nor,arm}.jpg` (the repeating tiles they share), `tile_{balconies,glazing,stucco,plain}_lit.png` (the night masks: which texels are window glass, a number per window, the light), `landmarks.json` (where each model stands, which map records it replaces, the night layer's settings); made in this repository | MIT (the repository licence) |
