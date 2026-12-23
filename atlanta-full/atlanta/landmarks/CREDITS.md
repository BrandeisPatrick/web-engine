# Atlanta landmarks: credits

Every file in this folder was made in this repository (https://github.com/BrandeisPatrick/web-engine) and is under
the repository's licence (MIT). Nothing in it was downloaded, scanned or traced from photographs: the models are
built from numbers by `tools/blender/landmarks/landmarks.py`, standing on the building footprints of `../map/city.json`
(© OpenStreetMap contributors, ODbL 1.0, see `../CREDITS.md`), at heights and with forms taken from public
descriptions of the buildings (height, floor count, shape, materials). The tiles are painted with numpy in the same
script. The models carry no logos, lettering or signs, and their files and nodes have neutral names. The twin
tower's street fronts and crowns were designed after reading public descriptions and looking at openly licensed
photographs of the building; the sources are named in the notes of `tools/blender/landmarks/atlanta.py` (section 3),
and what was taken from them is written there in words. No picture was copied, traced or used as a texture.

The second set (the copper-roofed tower, the theatre, the warehouse, the wheel, the northern pair, the wedge and the
museum) was made the same way in `tools/blender/landmarks/atlanta_sites.py`, which names at each builder what was read
and looked at and what was taken from it: the buildings' encyclopedia articles for heights, floors, years and
materials, and photographs on Wikimedia Commons under Creative Commons licences or in the public domain, viewed and
not kept. Outlines the map file leaves out come from OpenStreetMap's data for Georgia (© OpenStreetMap contributors,
ODbL 1.0). Their detailing (street fronts, entrances, the marquee, railings, lacing, the tiles `enamel` and
`bands`) was drawn the same way, from numbers, with blank boards and no lettering.

Rebuild everything: `blender -b --factory-startup -P tools/blender/landmarks/landmarks.py`, then
`npm run landmarks:clusters`.

| File | What | Licence |
|---|---|---|
| Every file in this folder | `tower-spire.glb`, `tower-stepped.glb`, `tower-twin.glb`, `tower-cylinder.glb`, `capitol.glb`, `stadium.glb`, `tower-copper.glb`, `theatre.glb`, `warehouse.glb`, `wheel.glb`, `tower-squares.glb`, `tower-arches.glb`, `wedge.glb`, `museum.glb` (each three levels of detail; the twin tower and the eight of the second set a fourth for their street fronts), their cluster hierarchies `<name>.clod.glb`, `capitol-dense.clod.glb` and `<name>-dense.clod.glb` for those nine (the desktop's), `tile_plain_lit.png` (the night mask of the glow cell), `tile_{piers,punched,mirror,curtain,stone,limestone,gold,panel,cushion,ribbed,brick,stripes,enamel,bands,plain}_{diff,nor,arm}.jpg` (the repeating tiles they share), `landmarks.json` (where each model stands, which map records it replaces and, where the map has none, its site); made in this repository | MIT (the repository licence) |
