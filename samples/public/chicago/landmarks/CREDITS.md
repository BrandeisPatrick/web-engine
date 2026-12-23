# Chicago landmarks: credits

Every file in this folder was made in this repository (https://github.com/BrandeisPatrick/web-engine) and is under
the repository's licence (MIT). Nothing in it was downloaded, scanned or traced from photographs: the models are
built from numbers by `tools/blender/landmarks/landmarks.py` (`chicago.py`,
`chicago_sites.py`), standing on the building footprints of
`../map/city.json` (© OpenStreetMap contributors, ODbL 1.0, see `../CREDITS.md`), at heights and with forms taken
from public descriptions of the buildings (height, floor count, shape, materials). The tiles are painted with numpy in
the same script. The models carry no logos, lettering or signs, and their files and nodes have neutral names.

Rebuild everything: `blender -b --factory-startup -P tools/blender/landmarks/landmarks.py -- --city chicago`.

| File | What | Licence |
|---|---|---|
| Every file in this folder | `phone.glb`, `tower-antennas.glb`, `tower-setback-spire.glb`, `tower-round-twins.glb`, `tower-deco-pyramid.glb`, `tower-clock.glb`, `tower-diamond.glb`, `tower-white-slab.glb`, `tower-chevron.glb`, `tower-three-stems.glb`, `tower-wave.glb`, `tower-lantern.glb`, `tower-pinnacles.glb`, `tower-swept.glb`, `tower-river-curve.glb`, `mart.glb` (each three levels of detail), `tile_{piers,punched,curtain,ribbed,decks,balconies,plain}_{diff,nor,arm}.jpg` (the repeating tiles they share), `landmarks.json` (where each model stands and which map records it replaces); made in this repository | MIT (the repository licence) |
