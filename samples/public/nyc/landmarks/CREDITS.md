# New York landmarks: credits

Every file in this folder was made in this repository (https://github.com/BrandeisPatrick/web-engine) and is under
the repository's licence (MIT). Nothing in it was downloaded, scanned or traced from photographs: the models are
built from numbers by `tools/blender/landmarks/landmarks.py` (`newyork.py`,
`newyork_sites.py`), standing on the building footprints of
`../map/city.json` (© OpenStreetMap contributors, ODbL 1.0, see `../CREDITS.md`), at heights and with forms taken
from public descriptions of the buildings (height, shape, materials). The tiles and the night masks are painted with
numpy in the same script. The models carry no logos, lettering, numerals or signs (a screen is a field of colour
with bars, blocks or stripes of a second colour), and their files and nodes have neutral names.

Rebuild everything: `blender -b --factory-startup -P tools/blender/landmarks/landmarks.py -- --city nyc`.

| File | What | Licence |
|---|---|---|
| Every file in this folder | `phone.glb`, `tower-tapered-spire.glb`, `tower-crystal-spire.glb`, `tower-lattice-mast.glb`, `tower-wedge-screens.glb`, `tower-rod-mast.glb`, `tower-deco-slab.glb`, `tower-arched-tiers.glb`, `tower-braced-wedge.glb`, `tower-sweep.glb`, `tower-green-tiers.glb`, `tower-four-blades.glb`, `tower-dark-gold.glb`, `tower-slim-gothic.glb`, `low-marquee-hall.glb` (each three levels of detail), `tile_{office,fluted,plain}_{diff,nor,arm}.jpg` (the repeating tiles they share), `tile_{office,fluted,plain}_lit.png` (the night masks: which texels are window glass, a number per window, the light), `landmarks.json` (where each model stands, which map records it replaces, the night layer's settings); made in this repository | MIT (the repository licence) |
