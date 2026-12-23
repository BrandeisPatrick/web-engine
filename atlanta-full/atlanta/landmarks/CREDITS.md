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

The second set (the copper-roofed tower, the theatre, the wheel, the northern pair, the wedge and the
museum) was made the same way in `tools/blender/landmarks/atlanta_sites.py`, which names at each builder what was read
and looked at and what was taken from it: the buildings' encyclopedia articles for heights, floors, years and
materials, and photographs on Wikimedia Commons under Creative Commons licences or in the public domain, viewed and
not kept. Outlines the map file leaves out come from OpenStreetMap's data for Georgia (© OpenStreetMap contributors,
ODbL 1.0). Their detailing (street fronts, entrances, the marquee, railings, lacing, the tiles `enamel` and
`bands`) was drawn the same way, from numbers, with blank boards and no lettering.

The three shopping streets (`virginia-highland.glb`, `little-five-points.glb`, `inman-park.glb`) come from
`tools/blender/landmarks/atlanta_streets.py`: every building on its own outline from OpenStreetMap (© OpenStreetMap
contributors, ODbL 1.0), in the real order and widths. What kind of buildings they are was read in public pages and
put into our own words: [the district's shopping nodes](https://en.wikipedia.org/wiki/Virginia%E2%80%93Highland_commercial_districts)
(brick shops of the 1920s, the north-west corner of 1925), [Fire Station 19](https://en.wikipedia.org/wiki/Fire_Station_19_(Atlanta,_Georgia))
(1925, bungalow style, an arched engine door), [the theatre on Euclid Avenue](https://en.wikipedia.org/wiki/Variety_Playhouse)
(a brick cinema of 1940 with a neon marquee) and [Little Five Points in the National Park Service's guide](https://www.nps.gov/nr/travel/Atlanta/ihd.htm)
(shops of the early 1920s with party walls and tile roofs). The streetcar barn of 1889 at Inman Park (brick below,
shingles above, a broad gable over arched doors, a corner turret) was drawn from general knowledge of it, with no page or
picture open. Heights, colours, awnings, patios, the painted walls and
the old painted signs are likenesses of the type, not a survey of the real buildings. No picture was copied and no
real business is named: the shops, the cinema and the film on its marquee are invented. The rooms in the shop windows
are the repository's own renders (`samples/public/buildings/shops.webp`).
The third set (the warehouse, `warehouse-yard`: the court, the roof, the shed and the bridge round it, and `marquee-row`:
the shopping strip of 1939) was made the same way in `tools/blender/landmarks/atlanta_ponce.py`, which lists the pages
read and says at each builder what was taken from them. The roof's rides, the painted walls, the crest over the marquee,
the lit signs' shapes and every colour on a banner are our own.

Rebuild everything: `blender -b --factory-startup -P tools/blender/landmarks/landmarks.py`, then
`npm run landmarks:clusters`.

| File | What | Licence |
|---|---|---|
| Every file in this folder | `tower-spire.glb`, `tower-stepped.glb`, `tower-twin.glb`, `tower-cylinder.glb`, `capitol.glb`, `stadium.glb`, `tower-copper.glb`, `theatre.glb`, `warehouse.glb`, `wheel.glb`, `tower-squares.glb`, `tower-arches.glb`, `wedge.glb`, `museum.glb`, `virginia-highland.glb`, `little-five-points.glb`, `inman-park.glb` (each three levels of detail; the twin tower, the eight of the second set and the three streets a fourth for their street fronts), their cluster hierarchies `<name>.clod.glb`, `capitol-dense.clod.glb` and `<name>-dense.clod.glb` for those twelve (the desktop's), `tile_plain_lit.png` and `tile_shops_lit.png` (the night masks of the glow cell and of the shop windows), `tile_{piers,punched,mirror,curtain,stone,limestone,gold,panel,cushion,ribbed,brick,stripes,enamel,bands,plain,bond,shops}_{diff,nor,arm}.jpg` (the repeating tiles they share), `landmarks.json` (where each model stands, which map records it replaces and, where the map has none, its site); made in this repository | MIT (the repository licence) |
| Every file in this folder | `tower-spire.glb`, `tower-stepped.glb`, `tower-twin.glb`, `tower-cylinder.glb`, `capitol.glb`, `stadium.glb`, `tower-copper.glb`, `theatre.glb`, `warehouse.glb`, `wheel.glb`, `tower-squares.glb`, `tower-arches.glb`, `wedge.glb`, `museum.glb`, `warehouse-yard.glb`, `marquee-row.glb` (each three levels of detail; the twin tower and the ten of the second and the third set a fourth for their street fronts), their cluster hierarchies `<name>.clod.glb`, `capitol-dense.clod.glb` and `<name>-dense.clod.glb` for those eleven (the desktop's), `tile_plain_lit.png` (the night mask of the glow cell), `tile_{piers,punched,mirror,curtain,stone,limestone,gold,panel,cushion,ribbed,brick,stripes,enamel,bands,plain}_{diff,nor,arm}.jpg` (the repeating tiles they share), `landmarks.json` (where each model stands, which map records it replaces and, where the map has none, its site); made in this repository | MIT (the repository licence) |
