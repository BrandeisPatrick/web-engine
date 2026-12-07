# Atlanta landmarks: credits

Every file in this folder was made in this repository (https://github.com/BrandeisPatrick/web-engine) and is under
the repository's licence (MIT). Nothing in it was downloaded, scanned or traced from photographs: the models are
built from numbers by `tools/blender/landmarks/landmarks.py`, standing on the building footprints of `../map/city.json`
(© OpenStreetMap contributors, ODbL 1.0, see `../CREDITS.md`), at heights and with forms taken from public
descriptions of the buildings (height, floor count, shape, materials). The tiles are painted with numpy in the same
script. The models carry no logos, lettering or signs, and their files and nodes have neutral names.

Rebuild everything: `blender -b --factory-startup -P tools/blender/landmarks/landmarks.py`.

| File | What | Licence |
|---|---|---|
| Every file in this folder | `tower-spire.glb`, `tower-stepped.glb`, `tower-twin.glb`, `tower-cylinder.glb`, `capitol.glb`, `stadium.glb` (each three levels of detail), `tile_{piers,punched,mirror,curtain,stone,limestone,gold,panel,cushion,ribbed,plain}_{diff,nor,arm}.jpg` (the repeating tiles they share), `landmarks.json` (where each model stands and which map records it replaces); made in this repository | MIT (the repository licence) |
