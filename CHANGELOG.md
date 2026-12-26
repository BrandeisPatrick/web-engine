# Changelog

## Unreleased
- Graphics levels for players: Low, Medium, High and Ultra, and single options (resolution, shadows, reflections, light shafts,
  contact shadows, glow, motion blur; in the cities also view distance, and traffic and people), on a Graphics card opened from
  the start and pause cards of every demo and starter. Most changes show at once; a city reloads for the others and comes back to the same
  place. The level is picked by the graphics card's name and eases off by itself when the frames do not hold 30 a second.
  `resolveQuality()` gives `preset` and `graphics`; new `GraphicsControl`, `GraphicsMenu`, `engine.setMaxPixelRatio`, `engine.onTooSlow`,
  `postfx.set('ao', ...)`. The tiers and the page flags are as they were.
- The walking starter is new to look at: a realistic person who blinks and looks about (Microsoft Rocketbox, MIT), trees with
  limbs and single leaves, blades of grass, a gravel path with edging stones, and a lamp, a bench, a fence, boulders, a litter bin and a
  fingerpost modelled in Blender. The driving starter has the Blender crossover, the same trees, meadow grass, gravel verges and
  split-rail fences. Both can be made from the plain scenery without any of those files as before.
- `finishPerson`, `PersonFace`, `ContactShadows` (world/Person.js), `loadParkKit` (world/ParkKit.js), `loadGravel`, `loadPlantSheet`;
  `parkCorner` and `countryRoad` take `plants`, `kit` and `fine` and return `grassAt`; `groundCover` takes `lawn` and `gravel`;
  `LawnBlades` takes `stripes`, `tall` and `tint`. `tools/bake-avatars.mjs` bakes people, `tools/blender/park/` the park.
- The web page starter shows the Blender crossover (`loadVehicleModel('crossover')`), and its road the same trees, fences, gravel and
  asphalt as the driving starter's, with the desktop picture's settings.
- Fixed: dark specks round far trees. The haze skipped the sky between their leaves (`PostFX`, at every level).
- Fixed: a reload from the Graphics card started a player on Low at the start again; they now come back to the same place.
- Fixed: `web-engine test` called a page not ready when its embedded scene was further down than the screen reaches.
- Fixed: by day every lit traffic signal was white. Red, amber and green now keep their colour in the sun.
- Fixed: at dusk, Miami's sky was displaced in the player's car's reflections: the dome was drawn from where the camera stands.
- `createStage`: up to two pixels per point, and softer, finer shadows.
- Fixed: the player's car in Miami could turn black. Single pavement and road pixels at the horizon came out as not-a-number (0 / 0 in
  the relief), and the car's live reflection spread them over all of it. The same fault is fixed in every shader that had it.
- `Atmosphere({ streetShade })`: by day the shade between buildings is lit less blue. On in the four cities; Chicago's roads were
  blue at noon.
- The front page is new: one picture and two buttons first, the prompt for an agent and the starter it begins from, a car to turn beside
  its code, the test commands, the four cities and the two small demos, and what is in the engine.
- 3D scenes in ordinary web pages: `embedScene` (`@vibe/engine/web`) shows a picture first, loads the scene once the page has
  loaded and it is near the screen, stops it off screen, has a pause button, respects reduced motion and data saver, and
  keeps the picture when anything fails. `createStage` (`@vibe/engine/stage`) is a ready studio for one object. A third
  starter, `samples/starter-web/`, is a product page with both.
- A command line for coding agents, `web-engine`: `new` makes a project from a starter, `test` opens the page in a real browser
  and checks that it loads, shows something, that every key and control does something, that it fits a phone and plays there, that it behaves as a web page, and that the built site works as well, `play` presses keys and
  returns the game's state, what changed and a picture (`--phone` with fingers on the on-screen controls, `--pilot` with a function that plays to the end), `poster` makes a scene's first picture, `docs` finds the lines about a
  task. JSON answers and fixed exit codes. The page contract gains `state`, `keys`, `reset` and `step(seconds)`.
- The engine installs from a file on the project's site (`engine-<version>.tgz`), a few MB in place of the repository's history.
- `GameShell.end({ title, lines, button, again })`: a card for the end of a game (`shell.state` can now be `'ended'`). `car.hit`: what the car ran into. `CAR_TOUCH_LAYOUT`: on-screen
  controls for a car on the ground (the default ones are a flying car's). `createStage` has a softer light and `stage.view()`.
- The front page presents the engine; the four cities are the games made with it. AGENTS.md is a third of its length: the
  commands and the API by task have their own pages (`docs/COMMANDS.md`, `docs/API_BY_TASK.md`).
- The starters' field and road are drawn in pieces: on a machine without a GPU the grass covered the road near the car.
- All four city demos are far larger. Everything the old maps had is still where it was.
  - Atlanta: 254 km² in place of 131, on past I-285 along I-75, I-85, I-20 and GA-400, with the airport's grounds, the ballpark district and
    neighbourhood streets, houses and shops between the corridors.
  - Chicago: 81 km² in place of 6.6, from Wrigleyville to Bronzeville and from the lake to Western Avenue: 79,000 buildings,
    the "L" with 49 more platforms, 13 places to start.
  - Miami: 90 km², 59 of them land, in place of 6.8: the beach, downtown, Brickell, Wynwood, Little Havana and the
    causeways, 38,000 buildings, 15 places to start.
  - New York: 42 km² in place of 2.3, Manhattan from the Battery to 110th Street with the Brooklyn, Manhattan, Williamsburg and
    Queensboro bridges: 47,500 buildings, 800 km of streets on their real ground, FDR Drive, the West Side Highway, 19
    places to start.
  - Phones download and build the part round the car. Ground on real heights ends at the coast, the bake cuts shore parks at
    the water, and map edits gain `viaduct`, `width` and `pier`.
  - Not built: the river tunnels, and a number of interchange ramps in Chicago, Miami and New York (each city's
    `map-edits.json` says which and why).
- Open roofs (filling stations, carports, shelters: 1,074 in the four cities) stand on posts, a filling station's canopy with a
  truck's clearance, where they hung 2 m up in the air (`fitCanopies`, `canopyPosts`).
- A large streamed city holds less memory, drawn the same: Atlanta 668 to 596 MB at the skyline view. What is built and not in
  view yet goes to the GPU 1 MB a frame (`render/GeometryUploads.js`, `MapWorld` with `trimMemory`) in place of waiting on the
  heap for its first draw, which also spreads the upload a turn of the camera used to make in one frame; the packed collision
  boxes lie on a grid of 1/1024 m, 13 bytes a box in place of 25. Boxes added on the way (a building's walls as its street
  comes near) are packed again a few updates later: a drive over Atlanta's outer districts and back held 17 MB more than
  at its start, now none. The road segments and the building outlines are whole numbers of 1/65536 and 1/1024 m (18 MB
  less): 556 to 538 MB at the airport view.
- A building site in New York no longer wears the shop fronts, sign and lights of the building it replaces, and a market's keepers
  stand between their table and the cartons.
- Miami at dusk has its haze over the far shore, its shining water and its sky's light on the streets again as played. They had been
  missing on both tiers since the start-up warms both sides of the day (the bench pages were right): the sky was baked in a
  warm-up frame that records its draws without issuing them. `renderer.dry` is true in such a frame, for whatever draws a
  map once and remembers it; the cloud map and the Miami car's reflections wait for a real frame too.
- Chicago starts to play with 0.7 GB in use in place of 2.6: `clearGarbage` may take up to 2,560 MB, not 1,024, which there ended
  before the browser had collected (three loads of three on an M2 MacBook Air; the other cities stop as early as before).
- Miami starts to play with 0.7 GB in use in place of 2.2: the load's garbage is cleared before the start card, as in the other
  cities (`clearLoad`; measured on an M2 MacBook Air, three loads, the load as long as before).
- The pictures of the demos weigh 11 % less with the same pixels: 512 JPEG files packed again without loss, 56.2 to 49.9 MB.
- Atlanta with all of this entry's detail fits its 600 MB: 616 to 654 MB at the bench views to 569 to 597. A field of instances kept
  the arrays it was made from (`InstanceField`: its draw hooks shared the constructor's scope), the street scenes' models
  stay on the GPU only, a tree's turn is 16 bits a number and its tint a byte a channel, a plant is a turn and three sizes.
- The four cities with all of it, the built game at the bench views (six a city), headless Chrome without a GPU; frame time
  has not been measured:

  | City | Desktop: heap MB | draw calls | million triangles | download MB | Phone: heap MB | draw calls | million triangles | download MB |
  |---|---|---|---|---|---|---|---|---|
  | Atlanta | 569-597 | 150-322 | 0.7-1.2 | 35 | 201-205 | 181-239 | 0.7-0.8 | 9.6 |
  | Chicago | 424-450 | 139-270 | 0.6-0.8 | 23 | 116-142 | 38-251 | 0.1-0.8 | 5 |
  | New York | 450-485 | 129-215 | 0.5-1.0 | 36 | 213-236 | 36-223 | 0.2-1.4 | 7.6 |
  | Miami | 372-409 | 242-423 | 0.6-1.8 | 39 | 134-146 | 76-266 | 0.2-0.8 | 6 |

  New York's phone view of the square is over its 1.3 million triangles on every other frame, the one that redraws the far shadow
  (1.36; 1.04 on the others; before this work 1.39 and 1.07).
- A red light is red at night. The signals' lamps were as strong as in the sun at every hour and burnt out to white after dark;
  they dim with it now (`Props.update`), the pedestrians' too (New York's own levels for those are gone).
- The street pieces near the start (lamp posts, signal arms, hydrants) are drawn from the first frame: freeing the memory of
  their placement switched off those an earlier update had shown, till the car left and came back (`test/street-kit.mjs`).
- No more buildings open to an alley: a wall a taller neighbour stands against is left out, and that was asked at three points
  of it, so a neighbour along most of a long wall took all of it (355 walls in the four cities with over 5 m open; now asked
  every 2.5 m, `test/party-walls.mjs`).
- A city's start survives a brief network error: a download the server answers with "busy" or the connection drops is asked
  for again, twice (`samples/shared/retry.js`). One 503 for one picture used to stop the city.
- Eye adaptation no longer sticks on a dark frame: a pixel that is not a number is left out of the metering, and never
  stays in the adapted value (`ExposurePass`).
- The desktop tier draws what shows, not whole tiles (ENGINE.md "Drawing only what shows"). Submitted by the bench
  views, before and after, in thousands of triangles / draw calls (counted in headless Chrome; shadow: thousands of
  triangles, where the view redrew a shadow map in both runs). Draw calls rise in five views, by up to 52:

  | View | View pass before | after | Shadow before | after |
  |---|---|---|---|---|
  | Atlanta downtown | 2145 / 296 | 478 / 138 | 218 | 95 |
  | Atlanta merge | 2016 / 289 | 1114 / 253 | 523 | 249 |
  | Atlanta skyline | 1820 / 260 | 1113 / 201 | 267 | 121 |
  | Chicago el | 1457 / 238 | 244 / 135 | 35 | 24 |
  | Chicago bridge | 1397 / 219 | 285 / 146 | 56 | 31 |
  | Chicago lake | 1291 / 185 | 311 / 138 | 178 | 128 |
  | New York avenue | 1785 / 187 | 348 / 169 | | |
  | New York square | 1877 / 208 | 545 / 217 | 436 | 217 |
  | New York sidewalk | 1741 / 191 | 420 / 186 | | |
  | Miami chase | 2558 / 277 | 1056 / 298 | | |
  | Miami strip | 2712 / 281 | 826 / 262 | | |
  | Miami beach | 1501 / 194 | 773 / 246 | | |
  | Miami car | 2404 / 262 | 1093 / 292 | | |
  | Miami biscayne | 2146 / 253 | 1336 / 249 | | |
  | Miami brickell | 2020 / 262 | 532 / 180 | | |
  | Miami wynwood | 2352 / 250 | 955 / 142 | | |
  | Miami havana | 2584 / 301 | 1014 / 161 | | |
  | Miami causeway | 1494 / 261 | 847 / 280 | | |
  | Miami i95 | 2220 / 276 | 920 / 215 | | |
  | Miami midbeach | 1521 / 271 | 467 / 135 | | |
  | Miami dolphin | 2115 / 257 | 1150 / 233 | | |

  Three heavier Miami streets, not bench views, at noon, one frame with its shadows and post passes: (-8000, 1413) 4670 / 587
  to 907 / 295, (-6266, -2290) 3700 / 397 to 967 / 279, (-5106, 300) 3770 / 443 to 1262 / 328. The before counts may hold a
  refresh of the far shadow map; with every shadow map drawn anew in one frame the new ones are at most 1831 / 407.

  Heap: see "The four cities with all of it" above.
  - It costs main-thread time. Making the lists takes 3.4 to 3.6 ms a frame in Atlanta on the test machine (a cloud
    machine without a GPU), above the 1 ms aimed at. A whole frame's script time, without the GPU's draws, median (p95):
    Atlanta downtown 11.4 (31.4) to 13.6 (31.1) ms, merge 15.6 (28.7) to 17.2 (29.0), skyline 19.5 (30.0) to 18.9 (26.8);
    Chicago 6.2-8.0 to 8.5-11.4; New York 11.8-15.3 to 15.2-17.6; Miami 9.6-16.3 to 11.5-17.2.
  - Occlusion runs in every city, and works in a street: a finer test, two walls that share a corner hide together, and the
    test is asked for parts of tiles, single windows, facade pieces, lamps and trees, not only for whole meshes. The wrong
    wall that kept it off in Chicago is fixed: a party wall that is not drawn, a tower's open lobby and an open parking
    deck counted as solid (Buildings.js).
  - New: `render/InstanceSheet.js`, `render/InstanceField.js`, `render/PartDraw.js`, `world/WindowSheet.js`, `MapWorld.inSight`.
    `BuildingKit` keeps its pieces in a texture and draws by lists; a change of level no longer sends 3 to 7 MB over frames.
  - The pictures are the old ones but for wind, clouds, glints and a few hairline cracks that let hidden walls through (at
    most 86 of 834,624 pixels clearly different in Atlanta and Chicago with the clock stopped); on the phone tier in Chicago, to the byte.
  - For new pieces: a window unit's new attribute must also go into `WindowSheet.js`; a wall drawn with a hole needs no
    occluder there (Buildings.js); a game's static group goes through `world.inSight`.
  - Not measured: the frame time on a Mac. Each frame sends a few small list textures before it is drawn; the freeway
    walls (WallKit) stay out of it, whose changing lists once cost a 43 to 66 ms frame. Run `played-frame --highway`.
- Glass towers, houses, side walls and roofs are modelled too. The building kit grew from 161 to 221 Blender pieces
  (`tools/blender/buildings/glass.py`, `homes.py`, `upper.py`; 3.9 MB, desktop only). A glass tower wears one of six curtain
  walls near the car (caps, blades, steel sections, sunshades, deep frames, rods), a lobby with a revolving door and clad
  columns, and blades round its top (`KitTower.js`). Tall window slots have a spandrel at each floor and a ground floor
  under them, and the bands between ribbon windows are precast panels, fluted concrete or ribbed metal. On a hill the
  ground floor's bays step up with the street. A house has real windows, a front door, a porch or a portico, gutters, gable vents, dormers and sometimes a
  garage (`KitHouse.js`). A side wall that shows down an alley has windows, back doors, ducts, ladders and condensers
  (`BuildingBuilder.sideWall`). There are eight more window designs, chairs and plants on balconies, and terraces, planters,
  fans, dishes and phone antennas on roofs. Miami's generated buildings have weights of their own (`samples/miami-drive/kit-mix.js`). `/dev/building-kit.html?kinds=towers` and `?kinds=houses` show them.
- Miami, Chicago and New York have their own trees near the car, in place of round blobs of a few big leaves (desktop).
  Miami: live oak, gumbo limbo with its copper bark, laurel fig, sea grape, royal poinciana in flower, royal, coconut and
  cabbage palms. Chicago and New York: honey locust, London plane, pin oak, linden, ginkgo, elm and callery pear. Each has a
  trunk, limbs and sprays of its own leaves; a palm's fronds near the car are leaflets of real geometry. All of it, leaf by
  leaf, is modelled in Blender from code (`tools/blender/vegetation/plant_sheet.py`, one 0.6 to 0.7 MB picture a set) and
  drawn by `vegetation: { species: 'subtropical' | 'north', leaves, hero: true }`. `?noplants` shows the old trees.
- Planting along the streets by rule (`Planting.js`, desktop, all four cities): clipped hedges and flowering shrubs at the
  feet of buildings that stand on a lawn and inside the parks' street edges, low plants in the open tree pits, real shrubs
  in the sidewalks' planters and pots, tall grass past the freeways' edges and
  along grassed banks. Atlanta keeps its own trees and wears the northern sheet for the planting alone (`plantSheet`).
  A map that wants more plants than there are (Atlanta: 480,000 for 140,000) has them spread evenly over it, its banks first.
  A game that strews the trees' own shrub or grass itself asks `trees.plantModel('shrub' | 'grass')`: Atlanta's verge grass,
  wild shrubs, flowers and granite went missing with the sheet, as they looked for a mesh that is no longer made.
- Trees of a plant sheet cost less than the blobs did: they fall to their far level at 48 m and to a picture at 213 m, whatever
  the tier's `reach`, and cast their shadow through the far level alone. Chicago's Grant Park view went from 6.1 to 2.6
  million triangles.
- Miami's beach is pale sand by day (it was brown gravel), trodden near the camera, with a broken line of weed at the last
  tide's edge.
- Grass blades as geometry on every lawn within 12 m of the camera, in all four cities (`ground: { blades: true }`,
  `LawnBlades.js`, desktop, one draw; `?noblades` leaves them out).
- `/dev/plants.html`: every tree of a set and its planting in a row, in seconds, for judging a change.
- People walk in all four cities. They are new figures built in Blender from code (`tools/blender/people/`, 99 parts): eight
  sculpted faces, hair, hands with fingers, clothes with folds, collars and pockets, bags, umbrellas, a pushchair, a dog on
  a lead, workers with vest and helmet. Each person is put together at run time from the parts, in their own colours,
  height and build, so neighbours differ (`dressPerson`). They dress for the place: coats in Chicago, beach wear on Ocean
  Drive. They walk on the sidewalks by how busy the street and the hour are, wait at the signals and cross on WALK, stand at
  the bus shelters, sit on benches and at café tables, talk and look at their phones. They step aside for a car and are
  never shown being hit. The whole crowd is one draw call per pass (`PeopleCrowd`, `StreetPeople`; `samples/public/people/`:
  2.6 MB, phones 0.34 MB). `?nopeople` leaves them out, `?people=<n>` sets how many. `/dev/people.html` shows the kit. They replace
  New York's downloaded figures (`samples/nyc-night/pedestrians.js`).
- The cities have something going on. Building sites with hoarding, a rising steel frame, a tower crane that slews and lifts,
  and an excavator that digs; road works that close a lane, with cones, drums and an arrow board; vans double parked,
  scaffolding, food trucks, markets, a stage, a film shoot, a race and a parade on shut streets, steam stacks, an open
  hydrant, broken-down cars, pigeons that fly up, a news helicopter, an airship, and fireworks over the water at night. The
  places are picked from each city's map by rule and by seed, each city with its own mix (`samples/<city>/life.js`,
  `src/world/StreetLife.js`; `?nolife` leaves it out): 3,000 places in Chicago, 2,441 in New York, 2,045 in Miami and 565
  in Atlanta, 600 of them building sites. 86 new pieces, modelled in Blender from code (`tools/blender/works/`).
- The traffic merges past a closed lane, keeps out of shut streets, and pulls over for a fire engine or an ambulance with its
  siren on; a refuse lorry makes its round (`TrafficSim` options `closures`, `closed`, `roles`; off unless set).
- `LooseProps` can hand its poses to the caller to draw (`draw`), MapWorld takes a plan from the prepared map (`life`), and
  the sound kit has ten street sounds (`LIFE_SOUNDS`).
- Maps can grow far past what the Overpass servers and a phone allow. The map tools read a downloaded OpenStreetMap extract
  (`tools/osm-extract.py`, `OSM_EXTRACT=<file>`), `bake-map --add` bakes the coast again over a larger outer square, and a
  city bakes in a minute. With `map.area` a phone downloads and builds only the regions round the car, and a drive on
  loads the next ones; with `travel` a city's start places are destinations on the full map, with a route and "Start
  here" (both were Atlanta's alone: `samples/shared/travel/`). Every city's map is served gzipped.
- `npm run deploy` leaves the folders published on their own (`atlanta-full/`, the public Atlanta game, and `four-cities/`)
  as they are: it deleted them before. `node tools/deploy-pages.mjs --dry` lists what a deploy would change.
- The generated buildings differ far more. The building kit grew from 96 to 148 pieces, modelled in Blender (`tools/blender/buildings/`:
  `window_styles.py`, `shopfronts.py`, `trim_styles.py`): 14 more windows (hooded, eared, arched in stone, georgian,
  three-part, steel sash, french doors), 16 shop fronts, entrances and sidewalk pieces (timber, steel, deco and arched
  fronts, a grocer's stand, porticos, planters, café tables), and 22 of trim and roof (terracotta, corbelled and deco
  cornices, crests, balustrades, spandrel panels, curved and boxed balconies, a steel tank, a pergola, chimneys). Each
  building picks one design of each by its wall and age, each city with its own weights (`style.kitMix`,
  `samples/<city>/kit-mix.js`; rules in the new `KitMix.js` and `KitDress.js`). A shop has its own bays, door and paint.
- Buildings on a large map have their near detail everywhere. The detail cells were always 8 x 8, whatever the map's size,
  and a cell shows real windows, doors, shops and trim by the distance to its middle: on Miami's 15 km map the cells were
  2 km wide, and most streets never got any of it. Tiles are now at most 500 m wide and cells at most 360 m (MapWorld).
- Miami lets go of the load's placement lists and packs its collision boxes after the load, as the other three cities do
  (`trimMemory: { dropPlacement: true }`): its 887,003 boxes lay unpacked, 59 MB of the heap.
- Miami's car is no longer solid black at some places by day. One window's ceiling lights could come out as NaN (a
  derivative taken inside a branch), and one such pixel in the car's live reflection spread over all of it (Buildings.js).
- Buildings behind a lawn, a forecourt or a car park have fronts. Only a wall with the sidewalk within 4.5 m got real windows,
  doors, shops and trim, so most buildings away from the old centres were flat boxes with drawn windows; now a wall that
  sees its street within 28 m does (`BuildingBuilder.facesStreet`, desktop).
- Buildings without a shop have a ground floor. Their upper windows ran down to the sidewalk; now an old office stands on a
  rusticated stone base, a brick block of flats on brick with barred windows and basement lights, a tower on a lit lobby, a
  modern block behind planters, a workshop on loft windows, with service bays and side doors between (13 new Blender
  pieces, 161 in all: `tools/blender/buildings/ground.py`; `KIT_MIX.base`). Brick fronts get panelled piers and corbelled
  bands, and the kit's brick is the wall's own (red, dark or painted) instead of one red. Fire connections, cameras, meters
  and vents, modelled before and never placed, stand on the walls (`kitFittings`).
- Windows mirror the street. Each pane shows the sky over the roofs opposite and under them those walls and their windows,
  sunlit by day and lit at night, from the neighbours' height and distance the walls already know (`style.massing`). They
  were one flat grey.
- Miami's mainland (Brickell, Downtown, Wynwood, Little Havana and the rest) wears the building kit and the massing; both
  were off outside South Beach.
- New York's streets past the Times Square blocks have the kit's shop fronts too (`style.frontages`; `?nokitfronts`), and
  Miami's hotels crests, friezes, iron balconies, roof plant, planters and café tables. After dark a kit bay window
  shows a lit room in place of one flat colour.
- `/dev/building-kit.html`: a street of eighty generated buildings wearing the kit, for judging a change or a weight (`?mix=`) in seconds.
- The city picker is back: the landing page offers all four cities, with new pictures and download sizes, and the pause card
  has "Change city" (`FOCUS = null` in `samples/shared/cities.js`; a city's id there opens that one directly again).
- New York stands on its real ground: 7 to 23 m above the sea, up from the Hudson (`map/terrain.bin.gz`, 9 KB, USGS
  elevation baked by the new `tools/city-terrain.mjs`; `?noterrain` shows it flat). `npm test` builds it on its hills too.
  Its roof pieces, sheds and car shadows follow the slope. Chicago and Miami Beach stay flat: their streets climb 7 and
  2 m over the whole map.
- `style.storeSills` (buildings, opt-in; New York): on a sloping street a shop front's sill climbs with the sidewalk. Without
  it the front becomes plain wall as soon as the street covers its sill (the street stands more than 0.3 m over the
  building's base at 28 % of Midtown's wall bays).
- A deck barrier's collider reaches its full height beside a bend on a slope (`RoadNetwork.deckStructure`: up to a few cm
  short there), and a bridge foot out over a river no longer stops a hilly map from building.
- Chicago, Miami and New York brought up to Atlanta's level: 15, 14 and 14 hand-built landmarks in place of six each
  (`tools/blender/landmarks/{chicago,miami,newyork}_sites.py` on shared pieces, `towers.py`), the street surface with depth
  (`roads.relief`, `ground.worn`, `ground.litter`), the buildings past the streamed tiles (`streaming.far`), and in Chicago
  and Miami sidewalks, lawns and car parks of their own (their walk styles in the demos' own files), in Chicago cars on the
  lakefront drive past the simulated ones. `?norelief`, `?noworn`, `?nolitter`, `?nofar` and `?noground` leave a part out.
  Phones load one small file of the landmarks' mid and far levels (`landmarks/phone.glb`) in place of one per building.
  Chicago's mart, whose body the map lacks, stands again.
- Shop windows show a shop. The display glass was a dark pane with a sky reflection over it; behind it now are twelve
  small shops modelled in Blender (a cafe, a bakery, a barber, a book shop, an empty one with paper on its glass, ...),
  lit by day under the awnings and at night, sliding behind the glass as the car passes, with an OPEN card on the door. The
  shop fits the brand on the sign over it. One picture (`buildings/shops.webp`), no triangles and no draw calls
  (`world/ShopWindows.js`; the desktop tier, with the building kit).
- Atlanta's trees have natural crowns: a dozen or two leaf masses with sky between them, light on top and dark below,
  instead of a ball of round cards; sprays of leaves break the outline, and the loblolly pines carry flat pads of
  needles at their branch ends, in separate layers over a long bare trunk. The leaf cards are baked anew
  (`leaf_cards.py`: seven separate sprays to a branch, no filled outline) and the tree near the car draws the same
  sprays as cards of their own, so the levels match where they change (`VegModels.js` crown, `LEAF_SPRAYS`). Trunks,
  places and colliders are as they were, and so are the other cities' trees. The South-East set no longer builds the
  default set's trees for its shrub and grass.
- The saloon, the crossover and the coupe have a level of their own for the driven car (`player.glb`), as the pickup has: a
  rounder body and wheels (ridged tyre with lugs over its shoulder, rounded spokes, drilled disc, caliper with pistons), tail
  lamps with cells, bulbs and a reversing lamp, plate lamps, parking sensors, framed reflectors, tail pipes with a dark bore,
  finer wipers, mirrors with a repeater, handles and aerial. The desktop tier loads it for the picked car only; traffic,
  phones and Atlanta's default first load fetch none of the three (New York's default car is the saloon: 0.76 MB more). The pickup's own level has the new wheel and tail pipe.
  `VehicleModel.js` knows a `*BrakePad*` part of several materials as the caliper (it steers, it does not spin).
  The wheel-arch liners of the saloon, crossover and coupe face the wheel on both sides, at every level drawn near (through
  the left arches one saw into the cabin). In Atlanta the seams drawn round the parking sensors have a sensor in them, and
  the saloon's valance no longer lies across its tail pipes. `tools/checks/car-ab.mjs` takes `--cars=` (several cars in one
  page load) and its pictures load the city streamed: all of Atlanta at once no longer fits in a tab.
- Atlanta has three of its shopping streets building by building: Virginia-Highland, Little Five Points and Inman Park,
  on their real outlines (`tools/blender/landmarks/atlanta_streets.py`), with invented shops whose windows match their
  signs. A landmark with `lazy: <metres>` in `landmarks.json` is fetched when the camera comes near, not in the first
  load; `Signs.add` takes a brand a board asks for (`wants`) and the kinds 'flag', 'tall' and 'wall'.
- A landmark with `apart: True` in its Blender module has the faces laid over each other (murals, shop pictures, bands) kept
  2.5 cm apart near the camera and more in the far levels (`Mesh.apart`): on one plane they flicker against each other.
- Atlanta's intown neighbourhoods have their real houses: 3,444 houses and 801 garages of Virginia-Highland, Inman Park,
  Little Five Points, Druid Hills and Ansley Park where they stand, with their real width, depth, wings and fronts, in
  place of boxes and invented lots (`map/homes.json.gz`, 67 KB, desktop only; `tools/atlanta-metro/homes.mjs`). The houses
  in the downtown map get their wings too, 126 of them drawn as plain blocks before. The side of a corner house towards its
  second street is dressed like the front, and a gap along a street is a garden behind a hedge, a fence or a low wall.
- The brick market on Ponce de Leon Avenue is modelled again and has its surroundings (`tools/blender/landmarks/atlanta_ponce.py`):
  bricks at their real size, the tower with arched windows and a copper roof, the white twin-arch entrance, shop fronts at
  the street, a roof garden with rides; round it the court with its food hall and the trail's bridge over the avenue
  (`warehouse-yard`), and the shopping strip of 1939 at North Highland (`marquee-row`). The last two are `lazy`: fetched
  when the player comes near.
- Atlanta's freeways and streets carry what stands along them (`world/Corridor.js` and
  `world/Neighbourhood.js`, numbers in `world/standard.js`): 45 km of
  noise walls where homes stand near, billboards on one column, advance exit signs over the road, cameras, ramp meters,
  service and regulatory signs, tyre treads on the shoulders, numbered utility poles with their wires, hydrants and bus
  stops. Longest stretch of freeway without a piece: 300 m (1 km before).
- `world/Lots.js`: building lots as turned boxes (`LotIndex`, `lotBox`, `lotRing`, `facedStreets`), out of the Atlanta sample,
  so that `tools/atlanta-metro/homes.mjs` and the game share them. A building lower than 2 m has no far box.
- Atlanta's bungalows, Tudors and Queen Annes are built like the real ones: open eaves with rafter tails and braces, five
  kinds of porch post, grouped windows, five bungalow roofs, round doors, corbelled chimneys, granite walls along the walk,
  with parts modelled in Blender (`tools/blender/houses/`). Houses stand on their hills instead of in them: steps, walks and
  planting follow the ground.
- The ground beside houses with a garden stays lawn in a dense block: `Verge.js` paves built-up blocks and the foot of
  buildings, and a house the map marks with `garden` (Atlanta's) counts for neither. Other maps' ground is bit for bit the same.
- `style.fineDist` (BuildingBuilder, off): a third level for district models, `fine`, for parts only seen from close by.
  `style.modelFor` also gets `groundAt`.
- Atlanta's first load on the desktop tier takes 23.6 s instead of 32.9 (Apple M2, production build, a fresh Chrome
  profile, means of three), with the same city: every vertex, instance and collider is bit for bit what it was. The road,
  terrain, bridge and street furniture passes look things up by number instead of by text, keep what they read twice and
  make fewer short-lived arrays; the sky's horizon table and the made textures are read back without waiting for the GPU
  (`render/readLater.js`); the shader programs of both sides of the day go to the driver at once
  (`engine.linkAhead({ states })`), 16 fewer than before (shadow programs that never drew).
  With everything new in this list (streets, houses, trees, street details) it is 23.8 s, against 32.2 for the version
  before measured in turns with it.
- `spareJob(fn)` (core): work in steps of a few ms that a game can start without, done while the load waits for the GPU
  and then behind the start card (packing the colliders and raster pages far from the start): `engine.spareMs` a frame,
  3, and 16 while a `GameShell` card covers the game. The adaptive resolution does not count that time.
- Atlanta stands on its real hills: ground heights from USGS elevation data under the whole metro map (`terrain.bin.gz`,
  `tools/atlanta-metro/terrain.mjs`), streets, bridges, houses and trees on them. `?noterrain` shows the city flat.
- Atlanta's freeways have more on them: shoulders with rumble strips, planted medians and beds behind their own barriers,
  retaining walls between carriageways at different heights, high light masts at the interchanges, a double line beside
  the car pool lane, and fences on the ramps (`roadside: { interstate: true }`, `FreewayBeds.js`, `FreewaySteps.js`).
- A freeway that changes width between two pieces of the map eases over instead of stepping: lanes, lines, shoulders and
  barriers follow one taper (101 joints in Atlanta stepped by more than 0.3 m, now none). Kerbed trunk streets still step.
- Atlanta's freeway lanes and ramps are clear by half a car and have their clear height under the bridges, but for five
  places listed in the test: traffic uses a lane only once it is open, a ramp named after the freeway it flies over clears
  it, a merge on a bridge runs at the bridge's height, no median lamp stands under a bridge. Checked lane by lane in
  `test/freeway-lanes.mjs`.
- No pause three seconds into a drive in Atlanta: a `CulledBatchedMesh` sends only the slot that changed. three.js kept every
  slot filled at the load on its list, so the first change after the load sent the whole ground again (15 MB, 0.2 s).
- `clearGarbage()` (core) and the city kit's `clearLoad`: a big load's garbage collected before the start card. Atlanta's
  2 GB went in play before, two minutes into a drive on the desktop tier, in one frame of 0.25 s. The load takes 0.7 s more.
- `LooseProps` takes `settle` (metres): props sleep until the car comes that near. Atlanta's 685 barrels and cones no longer
  all drop onto the ground in the first frame (the city kit: 90 m).
- Dusk in Atlanta changes evenly while the clock runs: the light no longer jumps a few degrees up when the afterglow takes
  over from the sun, which lit trees in a tower's shade at once, and its shadows and the haze's shafts fade
  (`Atmosphere` `twilightKey: { soft }`, off by default).
- `?phone` on an Atlanta link loads on a computer what an Android phone loads (`npm run perf -- atlanta-drive-mobile --query=phone`).
- The larger Atlanta loaded in 24 s on the desktop tier (Apple M4, before the first item above; the smaller map: 18.5 s), two thirds of what it
  first took: repeated height, cutting and nearest-road reads are kept or ruled out early, and what needs no scene is made in workers (`core/WorkerPool.js`,
  `world/load.worker.js`: procedural texels, the verge's bare ground, the road tiles at the start, the split into tiles;
  photo layers and texture blocks in their own). `lateJob` (core): work done while the GPU finishes the warm frames.
- The road surface on hills takes about half the triangles: a road's ribbon leaves out the rows on an even grade and has
  points across only where the ground bends (`RoadNetwork.ribbon`), and car parks and plazas are laid in blocks where
  the ground is even (`DrapeFlat.js`); within 2 cm of what every row and cell gave, without gaps.
- The ground and the roads are drawn after what stands on them (`world/drawOrder.js`), in every city: Atlanta at 3440x1440
  takes 1.5 ms a frame less. The sky's cloud map is marched in half as many columns a frame, faster while a clock runs.
- three.js r180 looked up the shader program of every batch without colours again at each draw (it reads `colorTexture`, a
  field no batch has): 108 look-ups a frame in Atlanta, now 9. That and the search for the parked cars near the camera made
  half of the garbage of a drive (3 of 6 GB a minute). `CulledBatch.js` gives batches the field; `Traffic` rules far cars out first.
- The temporary arrays of a streamed road tile, building cell and kit plan go back when the tile is built, not at the next
  collection.
- `CulledBatchedMesh.settle()`: a batch whose instances never move again keeps their matrices and colours on the GPU only,
  and every batch's draw lists are as long as what is drawn. Used for street furniture, the freeway kit and road pieces.
- The nearby cars' shapes go to the GPU while the game loads (`Traffic`), not when a car of that type first comes near,
  and leave the JS heap then; so do the landmarks' vertices.
- `loadWallKit(base, { half })`: the wall kit's largest pictures at half size; the city kit asks for them on phones.
- Map files can be packed (`packMap` / `unpackMap`, `tools/pack-map.mjs`): number tables and road points by column, as
  steps; Atlanta's metro map is 40 % smaller to download with the same content.
- Atlanta's map is held packed. In play the desktop heap is 528 MB (budget 600; the smaller map: 499), an Android phone's
  280 MB (budget 350): buildings' heights, colliders, road segments, wall plans, trees and road ribbons are kept as
  packed numbers, and what only the load needs is let go. Trees: 69 bytes each, looked up by cell round the camera.
- Android phones build the area round the car (6 to 8 km across), as iPhones already did with a smaller one, instead of
  the whole metro: under half the load time and heap of the full map (`samples/atlanta-drive/mobile.js`).
- Atlanta's sky has cumulus clouds with real depth: flat bases, domed tops, billows lit by the sun and shading each
  other (`Atmosphere` `cloudStyle: 'cumulus'`, `src/render/CloudMap.js`). They are marched into a map of the sky over
  256 frames, so a frame reads one texel. The drive starts at 17:33 with the sun 13 degrees up instead of at dusk.
- Atlanta's bridges are smooth cast concrete with soft weathering (`roads.concrete: 'cast'`) in place of a scan of
  patched, corrugated panels that repeated every 2.7 m on girders, piers and walls. Undersides are concrete too, not paving.
  Its garages, workshops and concrete offices got the same (`enableFacadeDetail` `cast`).
- The highway drive (`played-frame.mjs --highway`) drives at most 7 km a way, on a long freeway the part nearest the
  map's centre: Atlanta's joined freeways now run on for 80 km.
- Placing the car, loose props and roadworks no longer assumes that no ground is higher than 50 m (`city-game.js`,
  `LooseProps.js`): parts of Atlanta are.
- Every tree the planter places in Atlanta is drawn. The limit of 48,000 dated from the smaller map and left out most
  yard, street and park trees. Houses have more tall trees behind them.
- The cutting's rim, ponds, kerb pads and painted decals are culled in tiles, far signal lenses and walls are
  skipped: 0.3 to 0.55 million triangles a frame less on the desktop tier, 0.1 to 0.4 million on the phone tier.
- A landmark stands on the ground at its entrance (`entrance` in `landmarks.json`) or near the top of the ground along
  its outline, with its foundation filled downhill.
- Atlanta's houses differ by neighborhood. Nine new forms join the ten there were: shotgun house, Queen Anne, folk
  cottage, split-level, two-storey suburban, estate, modern infill, townhouse row and fourplex. Twenty regions set
  their own mix, colours, fences and trees, and blend at the edges.
- Atlanta has 269 roadside stores near where such businesses are mapped: gas stations under three invented brands,
  drive-through coffee and burgers, pharmacies, grocery strips and a red discount store, each with its car park.
  `node samples/atlanta-drive/tools/place-stores.mjs` places them again after a map change. A car park in the map data can set
  `open` to stay unfenced along the street.
- Atlanta has eight more landmark buildings: the copper-roofed tower in Midtown, the striped theatre with
  the onion dome on Peachtree, the brick mail-order warehouse on Ponce de Leon Avenue, the observation wheel by
  the park, the wedge-shaped block of 1897, the white museum and the pair of crowned towers in Sandy Springs. They
  were first models; a detailing pass then gave them street fronts (shop bays with sashes, doors on steps, awnings
  and blank boards), entrances, a marquee with a lit coffered soffit and a ticket booth, portal tracery and a
  balcony, brick piers and spandrels with depth, the wheel's deck rails, stairs and booths, crown lacing, a low
  parking deck between the northern pair, cornice brackets and a doorway at the wedge's point, and the museum's
  panel joints, atrium posts, ramp rails and roof scoops. The white of the museum and the pair is darker and matte
  (two new tiles: `enamel`, jointed panels with a tone each, and `bands`, a precast spandrel under a ribbon of
  glass); the brick and stripe tiles carry courses. Each of the eight has a `detail` level for the desktop
  (`<id>-dense.clod.glb`, 4,550 to 10,026 triangles, 1,218,044 bytes together); the files a phone fetches grew
  from 2,063,889 to 2,310,007 bytes. `landmarks.json` can give a landmark a `site` (the ring it claims and what
  the car hits), for buildings the map has no record of, and a `skirt`, how far its walls run below the ground.
- Atlanta Drive has all of I-285 and every freeway inside it: I-75, I-85, I-20, GA 400, US 78 and
  Langford Parkway, with ramps between them and at 47 street interchanges. New main streets include Cobb Parkway,
  Northside Drive, Howell Mill Road, Donald Lee Hollowell Parkway, Moreland Avenue, Metropolitan Parkway,
  Memorial Drive, Candler Road and Covington Highway. The map grows from 83.1 to 130.9 km² and from 28 to 32
  destinations. The new ones are Cobb Parkway, Spaghetti Junction, Cascade Heights and Hapeville. The links
  `?start=top-end` and `?start=brookwood` begin on I-285 and I-75.
- The Atlanta map carries speed limits, car pool lanes, turn arrows, exit numbers and sign texts, walls and
  guard rails for its freeways. docs/ATLANTA_METRO.md has the format.
- A bridge keeps its height past the point where a ramp joins it. The deck could step by 4 m there
  (`RoadNetwork.js`). No bridge in the four cities changed.
- On touchscreens Atlanta places MAP beside the minimap and wraps long street names. Short
  screens use the minimap's compass and leave room between the accelerator and reset buttons.
- City start cards keep the time selector outside the car choices. On narrow phones all four
  Atlanta cars fit in two rows.
- The Atlanta pilot adds the Rondelle and Whitlock lobbies, furnished shop windows, a cinema, open
  parking decks, Woodruff Park's fountain, transit stops and fittings along the Connector. The Asset
  Library has 22 reusable pieces under `/assets/?q=peachtree+pilot`. The optional lighting maps
  include the new structures. Low lamps can share a streetlight pool at their own brightness.
- The Torval pickup has new wheels, a toolbox, a step bumper, a detailed tailgate and a rolled
  exhaust. All three files used by the mobile tier are smaller.
- The southbound approach to the Dobbs viaduct curves up under Ellis. The pickup now crosses the
  joint without bottoming its suspension in the 22 m/s drive check.
- Both Atlanta pilot starts now use the same integrated build. The Downtown Connector spans John Wesley
  Dobbs Avenue in both directions, the northbound exit signs point to Fort Street and the approaches
  connect to the cutting under Ellis Street. Deck gantry placement and wider lane paint follow the pilot options.
- Morning, noon, golden hour, dusk and night follow each city's sun path. Atlanta and Chicago aim street lamps
  down on both tiers. New York fades its night colour grade as daylight returns.
- The pickup's distant bumper keeps its paint. The desktop player model adds headrests, projectors and dampers.
- The street surface as a shape (pilot, `atlanta-drive/?pilot`; docs/WORLD_STANDARD.md section 10): MapWorld
  `roads: { relief: true }` gives the road depth near the camera on both tiers. New `src/world/RoadRelief.js`: lips at
  patches, trenches, cuts and the gutter pan, the street's fall to the gutter in the normal, a damp line and silt at
  the kerb's foot, and ravelling, alligator cracks and small potholes from one relief layer drawn on the GPU at load
  (`MaterialSynth.js` `synthRelief`), read once per pixel and not at all past its fade; on the detail tier a
  pothole's floor is found along the view ray. New `src/world/RoadPieces.js` (`world.pieces`): manhole covers in a
  frame and a collar of patched asphalt, water valves and kerb inlets (a grate, a hood with a dark throat) as real
  geometry in one batch, in place of the flat covers, and with `ground: { litter: true }` leaf drifts and loose leaves
  in the gutter under the street trees and grit before the corners; every piece is decided by a hash of its own
  position. `ground: { worn: true }` chips the kerbs' arrises. Nothing is downloaded; without the options nothing is
  compiled or built. Figures: `SURFACE` and `PIECES` in `standard.js`. New checks: `tools/checks/piece-shots.mjs`
  (close pictures of each kind of piece) and `tools/checks/view-cost.mjs` (what an option costs at street views,
  variants alternated).
- The freeway surface (pilot, the Downtown Connector part; docs/WORLD_STANDARD.md section 10.1). With concrete and
  relief enabled, three faults fixed in `RoadMaterial.js` and `RoadNetwork.js`: a ramp (`*_link`) on a concrete
  freeway is asphalt from edge to edge, one road (its lane was pale concrete between two strips of black asphalt; the
  ribbon's flag 2048); a freeway's lane lines are 15 cm wide (they were a street's 10), worn a third as much as a
  street's, and on concrete they and the right edge line sit on a black band, which runs on for a dash's length
  behind each dash (white on pale grey alone left six lanes reading as one slab); a concrete slab's tone stays within 15 % of the mean (it was 25 %) and a joint is overbanded
  with tar slab by slab (tiles of another shade without readable joints, and black lines from barrier to barrier,
  looked like seams between pieces of road). The normal freeway paint stays in place with relief disabled. With `roads: { relief: true }` a concrete freeway
  gets its own depth: sawn joints as grooves with stained concrete beside them, slabs cracked and sealed, with a
  broken corner or patched in asphalt, the oil band down each lane in place of dark wheel paths, the slabs' edge over
  a cracked asphalt shoulder, a deck as one pour, raised markers in the lane lines' gaps at every distance; as placed
  pieces a deck's expansion joints (at its ends and every 32 m, in place of the detail tier's drawn ones), grates in
  the right shoulder and, with `ground: { litter: true }`, what is swept to the edges and into the gores.
  `test/browser/flicker-move.mjs --pose=<name>` starts its paths from another bench pose (the freeway).
- Day and night in every city (the city kit, `samples/shared/city-game.js`): a "Time of day" on the start and pause
  cards (the city's own hour, Morning, Noon, Golden hour, Dusk, Night; saved; `?time=` / `?t=` still win) and a "Clock
  running" switch (saved, default still; Atlanta's `?pilot` runs it by default; `?clock=<minutes a day>`): a day in about
  24 minutes, slower round sunrise and sunset, the hour small on the corner map. Everything that depends on the hour
  follows it in play: lamps, windows, signs, the car's and traffic's lamps, the moon's shadow schedule, exposure and
  grade. The desktop tier of Atlanta and Chicago makes its clustered lights at every hour and switches its lamps with
  the hour (the pool by day, the cluster after dark: before, the hour chose once at load). The other side of the day is
  compiled under the loading bar by a warm-up of its own, so crossing dusk compiles nothing. The presets follow sun elevation in each city. New York's night stars and facade light follow the hour (they were read once from `?t=night`). Miami's 1 to 4 keys are
  gone (the setting is the one way). New: `GameShell.addSelect(key, label, options, { start })` and `startSide()`;
  `Atmosphere.setTime(h, { async, env })` for a clock's small steps (0.1 to 0.3 ms: the horizon colour from
  `atmo.horizonTable()`, read back once while nothing is played, in place of a read back that waits on the GPU, 15 to
  300 ms; the environment map every 8th step, PMREM's background program kept so it links nothing). `tools/checks/shots.mjs --time=`
  picks the hour on the pause card. `VITE_CACHE_DIR` gives a dev server its own pre-bundled deps (worktrees sharing one
  `node_modules` re-optimised each other's).
- The crew-cab pickup, detailed (docs/PILOT.md "Car"): a pressed tailgate with a rolled top lip, a handle in a sunk
  bezel and the invented maker's word TORVAL in raised letters; tail lamps with a light pipe, brake fins, an amber
  cell and a reversing lamp behind a fluted cover; body-colour bumpers that are black where they tuck under, the
  rear one a step with a pad, parking sensors, reflectors and plate lamps; a hitch receiver, a larger exhaust tip,
  rail caps, a grille of blades over a perforated mesh with the word on its spine. Its surfaces come from the
  vehicle atlas, drawn on the player's GPU: plastic grain, sprayed bed liner, ribbed rubber, perforated mesh,
  leather (four new tiles; a model names a tile by a material's extras, `tools/blender/README.md`).
- A level of its own for the car the player drives: `player.glb` beside `hero.glb`, `mid.glb` and `far.glb`
  (`loadVehicleModel(type, { player: true })`, `makeVehicleParts(type, { lod: 'player' })`; `export_game.py
  --player`). The desktop tier loads it for the driven car only; traffic and phones draw the hero level, and the
  pickup's three files a phone downloads are smaller than before. `tools/checks/car-ab.mjs`: the driven car in the
  game against its older files, pictures and frame cost.
- The pilot's landmark: Atlanta's twin tower (`tower-twin`) is rebuilt to be seen from its sidewalk. Its street
  fronts, base and crowns were designed after reading public descriptions and looking at openly licensed photographs
  (the sources and what was taken from them, in words, are in the notes of `tools/blender/landmarks/atlanta.py`,
  section 3; nothing is traced or copied and the model carries no name or lettering of the building). West street: an
  entrance front set back between two wings, one great round arch from the ground in two stepped orders with gridded
  glass, a porch 3.6 m deep with three double bronze doors (posts, stiles, kick plates, brass pulls) under a canopy,
  a lit lobby behind them (a room 4 m deep with a desk, columns and ceiling lights; no pane is drawn in the doors),
  pilasters on plinth blocks, lanterns, rusticated courses cut on the stone tile's own joints, shop arches and side doors with rooms behind them,
  two tiers of tall arched windows, round windows, an entablature and a cornice. Avenue side: an open loggia of
  paired piers with a brick floor, lit ceiling panels and lanterns in front of arched doorways, a great window above.
  Shafts: the punched windows are real openings 0.35 m deep up to the first belt (75 m), the tile above. Crowns: on
  each shaft a set-back open pavilion of square piers and arches with a lit core, corner turrets, a pyramid and a
  finial, over a parapet with a grille frieze and a plain band that carries the tower's invented name.
  New in the landmark tools: `Front` (mesh.py), a wall line with real openings (reveals, mouldings, stepped orders,
  mullions, V-jointed courses); a fourth level, `detail`, for a landmark seen from its sidewalk (`detail=<budget>` in
  its record; `tools/cluster-lod.mjs` builds the desktop's dense hierarchy from it); a night layer kept to the tiles a
  city names (`LIT.tiles`; Atlanta: the plain tile's glow cell, so lobbies, lanterns and crowns light at night and
  every window stays as it was). A place in names.json can hang its crown name under a height (`records.top`).
  `tools/checks/shots.mjs --ms=N` times each view.
  The desktop draws the detail level (22,197 triangles, `tower-twin-dense.clod.glb`, 519,988 bytes); the phone the
  hierarchy of a rebuilt near level (4,603 triangles, 81 fewer than before: the porch, the doors, the lobby room, the
  loggia and the crowns, with the stone tile's painted joints and panes in place of the cut courses, mullions,
  mouldings and deep shaft windows). Landmark files a phone fetches: 1,448,336 to 1,439,380 bytes; the desktop's
  1,746,848 to 2,121,944. Frame cost, the old tower and the new by turns, three page loads each, the median of seven
  runs a load (`tools/checks/pilot-landmark/ab-foot.sh`; `?pilot`, no traffic): desktop at 2268x1473, at the tower's
  foot 12.13, 12.10, 12.57 to 12.55, 12.29, 12.42 ms, at the entrance 14.10, 15.11, 14.13 to 14.29, 14.25, 14.59 ms,
  the bench view `downtown` 13.47, 18.33, 13.12 to 12.86, 12.65, 12.55 ms; phone tier at 1280x720, foot 3.02, 3.09,
  3.08 to 3.05, 4.08, 3.12 ms, entrance 3.81, 3.82, 3.83 to 4.03, 6.02, 3.88 ms, `downtown` 3.12, 3.11, 3.09 to
  3.09, 5.11, 3.12 ms (the second page load of the new tower on the phone tier and of the old on the desktop were
  disturbed). On the integrated build a fresh mobile-tier entrance view measured 4.25 ms
  (4.42, 4.25, 4.22, 4.18 and 4.34 ms). The lobby glow is emissive only.
- Stored light for the pilot region, unfinished and a trial behind `atlanta-drive/?pilot&light`
  (`render/LightVolume.js`, docs/LIGHT_VOLUME.md): in the Peachtree and Connector boxes the indirect light comes from a 3D
  texture baked by `tools/checks/light-bake.mjs` (the sky each place sees and the light its surroundings send back by
  the hour). The noon study still shows errors under overhangs.
  Without `&light`: no file fetched, the module not loaded.
- A light reference for any view (`tools/checks/light-ref.mjs`, docs/CHECKS.md): the game's frame beside the same
  frame with its diffuse light traced (sun, sky, five bounces), a units check and a table of where the game's indirect
  light is most wrong. A dev tool: nothing in `src/` changes.
- The pilot region (docs/PILOT.md): one part of downtown Atlanta, Peachtree Street from Andrew Young International
  Boulevard to the park, is finished first on both tiers before anything is spread over a city. `atlanta-drive/?pilot`
  starts there; its fixed views are `tools/checks/data/atlanta-pilot-cars.json` and `atlanta-pilot-shots.json`.
  The region has a freeway part too: 700 m of the Downtown Connector from the Andrew Young International Boulevard
  bridge to Edgewood Avenue, with its ramps (`?pilot=highway` starts on it, southbound; its views are named `fw-`).
- Fixed: Atlanta's southbound Connector over Auburn and Edgewood Avenues lay on the ground with the streets through it,
  a building's wall against its left edge and no barrier: the bridge tag starting 15 m short of Auburn Avenue was taken
  for a ramp's foot on that street. It is a deck now, with its barriers (one 0.9 m gap at its mitred start closed too);
  `test/world-bridges.mjs` fails on a freeway bridge on the ground with a street through it, and lists the two
  at-grade crossings a cutting cannot climb to in time (John Wesley Dobbs Avenue, Leonard Tate Street).
- Fixed: a delineator stood in front of a guardrail's terminal at the John Wesley Dobbs Avenue exit (26 such posts in
  Atlanta). No delineator stands within 1.6 m of a guardrail now; `test/verge.mjs` checks it.
- Pilot, freeway part (`?pilot`, Atlanta only, docs/PILOT.md): `roads.viaduct` (the freeway's viaducts with girders,
  bents and walled approaches, WORLD_STANDARD rule 2.6c), `roadside.dressed` (exit direction signs at the gores, guide
  and street-name panels on the street bridges, the names of the streets under a viaduct on its barrier, no light gap
  of twice the spacing; rule 5.10) and Vegetation `undergrowth` (the freeway verge's woods in shrub masses and tall
  grass, desktop only). Kit pieces reused: no new file, nothing more for a phone to download.
- Fixed: Atlanta's world settings threw on the dev pages that pass no query (`samples/dev/landmarks.js`,
  `wall-kit.js`), since the pilot's start read the query unguarded.
- Building designs: a real building can carry its own design, looked up and written by someone (here an AI) in place of
  the style `pickStyle` draws by chance. A design file (`samples/public/<city>/map/designs.json`, ENGINE.md "Building
  designs") holds one small record per building: year, style family, wall material and colour, trim, window type and
  rhythm, ground floor, top, ornament, condition, where it came from (`source`; `url`, the pages that say so), how sure
  (`confidence`) and one line in our own words, what is not known included; it is keyed by the map's name and the
  footprint's centroid, so it survives a re-bake. New `src/world/BuildingDesign.js` maps a record onto the existing
  grammar (facade layer, PBR set and tint, trim, base, sills, lintels, cornice, string courses, shop fronts, curtain
  glass) after the style's draws, which stay in number and order: every building without a record keeps its look
  exactly. Opt-in as `BuildingBuilder` / MapWorld `buildings.style.designs`; Atlanta's desktop tier reads its file,
  `?nodesign` leaves it out. The first area is Peachtree Street from Ellis Street to Five Points with the
  Fairlie-Poplar district beside it (buildings from 1890 to 2015): 70 records for 73 footprints. 59 were looked up
  (National Register nominations and the district's dated map, encyclopedias, openly licensed photos from the street),
  2 come from the map's tags, 9 stay plain guesses; 43 high (a source for the year and for the look), 18 medium (for one
  of the two), 9 low. The first version, written from memory, had 5 high, and the lookups turned a brick office block
  into limestone, a 1970s concrete front into an Art Deco one of 1939 and a "dark metal" hall into pale marble. A name
  that is only a company's is left out of its record, which takes the building by position.
  `tools/building-designs.mjs` lists a region's buildings with their map facts for whoever writes the records (`list`,
  `--missing`), cuts a city into batches (`cells`) and checks a file against the map (`check`); `test/building-designs.mjs`
  holds it in `npm test`, with no record on a building a landmark model stands in for. `tools/checks/sameness.mjs`
  measures how alike street-facing neighbours look: drawn by chance none of 45 pairs share window type, wall and
  colour family (47 looks among 70 buildings), designed 1 of 45 (44 looks); the real district's
  rows of brick and stone are more alike than the dice, and chance had drawn a building's own window, wall and colour
  family for 1 of the 70. Cost at 2268x1473, off and on alternating, six page loads each: the downtown view 13.06 to
  13.15 ms, a view up Peachtree between the designed fronts 16.40 to 16.70 ms (the wanted 0.1 ms is kept at the first,
  not at the second): the kit's window units, spread over all the pre-war fronts, so a pre-war bay is 4 m unless its
  record says otherwise (with 3 m bays the second view took 0.47 ms more). `tools/checks/shots.mjs` now prints each
  view's draw calls and triangles.
- Micro detail near the camera (`render/MicroDetail.js`; ENGINE.md "Micro detail near the camera"): within a few
  metres the sidewalks and concrete show sand, aggregate and bug holes, the lawns their blades (a few dry), the trees'
  bark fibres and fine cracks, the facades and the building kit's stone, brick and concrete their grain and the timber
  its wood. One 4-layer array (512 px a layer, about a millimetre a texel) is drawn on the GPU at load
  (MaterialSynth.js `synthMicro`), nothing downloaded; each pixel fades it out by its footprint (full up to 4 mm a
  pixel, none from 9 mm), and a glossy pixel keeps less of its relief (a wet street's water film). MapWorld's `micro`
  option; on the city demos' desktop tier, `?micro=0` leaves it out, `?micro=1` adds it on phones. At most 0.15 ms a
  desktop bench view (New York's avenue; the others 0 to 0.13), 5.3 MB of GPU texture, 30 to 50 ms at load.
- `applyPatches` (render/MaterialPatches.js) leaves the vertex shader alone when no patch has a vertex part or asks
  for the world position. It expanded `#include <project_vertex>` for every patch set, so a patch chained after one
  (night New York's wet streets and street surface anchor there) lost its world-position varying without a word: the
  sidewalks' stains and puddles drew as one flat tone.
- Checks: `tools/checks/street-shots.mjs --aim` (pictures on foot of the sidewalk, a wall, a tree's bark and a lawn
  nearest each shot, from 3 and 8 m), `tools/checks/micro-layers.mjs` (the micro layers as a picture),
  `texture-budget.mjs --query` (more page parameters per run), `pictures.mjs sheet` `cols` and `aspect`;
  `?synth=all` (every texture-array layer drawn on the GPU, no photo set fetched) for the phone-layer A/B.
- Chicago's materials are drawn on the GPU at load (`render/MaterialSynth.js`; ENGINE.md "Materials synthesised at
  load"). Chicago downloads no photo sets, so every facade, roof and ground layer of its texture arrays was painted in
  JS at 256 px and nearest-tiled up to 1024: bricks half a metre long, concrete in visible squares. Now each layer is
  drawn at the array's size from the tile's real size in metres (modular bricks with their joints, precast panels,
  granite, board-formed concrete, felt, stucco, lap siding, corrugated sheet, slate), with the normal its height
  implies, roughness and AO, and read back into the same arrays. On by default in Chicago on both tiers; `?synth=0`
  paints the layers in JS as before, `?synth=1` turns it on in another city. The tintable concretes are held to the
  photo sets' neutral mean (the lab version measured it at a size whose texel widths differed and came out up to a
  fifth too bright), and the concrete's board grain is toned down to read as cast concrete. Measured on the M4 Mac
  mini, base 291d6565 against the tip, alternated: the GPU ms of Chicago's six bench poses the same (within 0.03 ms
  in the quiet pair of runs), the texture memory the same (the same arrays: 72 MB desktop, 55 MB phone after
  compression), nothing more downloaded; the arrays are ready about 90 ms later (main thread 14 to about 130 ms, the
  painters' 200 ms in workers gone) and the page's ready time within load-to-load noise on both tiers. A 2,048 px
  desktop array was tried and not kept: 0.7 s more to ready, 90 MB more GPU memory and 300 MB more heap at ready, for
  texels finer than the screen's pixels past about 5 m. `test/browser/texture-compress.mjs` checks the synthesiser
  (two layers drawn on the GPU, sized, not blank, the tinted one at the neutral mean).
- The dirt band at the foot of every wall (all cities) is smooth noise of the same mean darkness instead of hash cells
  that read as 20 x 11 cm blocks up close (`src/world/Buildings.js`, the facade shader and the massing's foot).
- A trial of three other looks for the generated buildings, off unless asked for: `?buildings=stylized`, `clean` or
  `illustrated` on any city (`samples/shared/building-looks.js`; `game.buildingLook.set(name)` switches them in the
  page). Stylized snaps each wall's own colour to a small palette with no photo texture, clean keeps the real materials
  and takes the patches and stains out of them, illustrated is a bold palette with ink lines and painted glass. Shader
  and colour work on the facade materials, a city's own set of them (Miami's) and the building kit's pieces; New York
  and Miami have palettes of their own. Same geometry, tiles and textures, nothing more downloaded. The engine's part
  is one opt-in style hook, `farTint` (`src/world/Buildings.js`), so the far city's boxes take the same colours.
  `test/building-looks.mjs` checks that every shader patch point is still there. No look is slower than today's
  buildings (GPU time, alternating runs, against the default): Atlanta 12.17 ms, the looks 0.02 to 0.06 ms less; night New York
  16.10 ms, stylized and illustrated 0.4 to 0.5 ms less; Atlanta and Miami on the phone tier within 0.04 ms.
- `tools/checks/shots.mjs` takes `--quality=mobile`, `--size=WxH` and `--stream` (tiles streamed as in play).
- The road plan is let go of after the load, all but what play reads (`RoadNetwork.dropPlan`, at MapWorld's first
  update; ENGINE.md "Sectors"). It is still solved whole at load (its junctions, decks and cuts cross any tile line);
  then each part of the road surface keeps its own numbers in one Float64Array, decoded inside the tile's build steps,
  and the roads under the wheels are read from `PackedSegments` (physics: 8 numbers a segment, the cells as sorted
  keys, the same answers as `SegmentHash`); the parts' index, the decks' hash and the minimap's lines stay. The edge's
  and the freeway kit's lists of roads go too. Every tile drawn again after the drop is the same to the bit and the
  ground reads give the same answers in the four cities (`test/road-overlaps.mjs`); the pictures, the frames and a
  tile's build time are the base's. The heap as played (headless) 185 to 55 MB in Atlanta, 146 to 47 on the 15 km2
  metro map, 62.5 to 38.2 on the 20 km long map; in the browser Atlanta's heap at ready 488 to 439 MB on the desktop
  tier, 308 to 259 on the phone (the other cities 12 to 32 MB less); the load's peak the same, as the plan is still
  solved whole. `tools/checks/map-scale.mjs` builds the lane graph before the drop, as a browser's load does.
- The road surface is built per tile near the camera only (`src/world/RoadPaving.js`; ENGINE.md "Sectors"). It was
  one buffer for the whole map, cut by `RoadNetwork.trimUnder` and kept as one mesh: now every piece of it (ribbons,
  gores, a cutting's floor, car parks, plazas, the roads past the outline) registers a part and the boxes it covers,
  and a 'roads' layer of the tile streamer builds each 2,048 m tile within `roadReach(camera)` (the far plane's corner
  plus 64 m: every road that can be seen) in steps of 0.5 ms and frees it, GPU buffers and all, 256 m past that
  (streaming `roadTile`, `roadRadius`, `roadKeep`). A tile's triangles are the whole-map build's to the bit, so the
  pictures are the same (21 of the 26 bench views to the bit, Miami's five within two base runs' difference); draw
  calls up to 3 % more. The load's peak (headless) 1,463 to 1,332 MB on the 15 km2 metro map, 846 to 820 on the 20 km
  long map, 1,576 to 1,548 in Atlanta; the long map's road surface on the GPU 17.2 to 5.1 MB (Atlanta's and the metro
  map's tiles are all within reach of the middle); the frames the same; Atlanta's heap at ready 8 MB more (the parts).
  `trimUnder`, `roadBuf` and the whole-map path are gone; `roadGeometry(world)` in `tools/road-overlaps.mjs` merges
  the tiles for the road checks.
- A frame sends less (lab: the frame sends far more than it shows). `tools/checks/draw-census.mjs` (docs/CHECKS.md)
  counts each bench pose's draws, sub-draws and triangles by system and pass and times `render(scene)`: three's
  BatchedMesh walked every instance in every pass and re-uploaded its whole draw list, and each streamed map tile was a
  mesh of its own (Atlanta downtown: 340 draw calls, 3.1 ms to send a frame).
  - `CulledBatchedMesh` (`render/CulledBatch.js`) for Props, Roadside, WallKit and NYC's street kit: the instances on,
    each world sphere and a draw list per camera kept until they change (the draws are three's, checked by
    `test/culled-batch.mjs`). WallKit culls per pass on phones only, as before: culled on the desktop too, Atlanta's
    Connector at the 30 cap had a 43-66 ms frame in a cutting in four drives of five (none in three without).
  - `TileBatch` (`world/MeshChunker.js`): a static map layer's tiles as one multi-draw, culled, ordered, detailed and
    hidden behind walls (`OcclusionCuller.hiddenBox`) per pass as the tile meshes were. Its vertices are world space:
    about one level of 255 in under 1 % of the pixels moves (float32 rounding, the far edges).
  - The memory trim releases a finished batch's vertex arrays once uploaded (`geometry.userData.ownArrays`: TileBatch,
    WallKit); without it the TileBatches held 148 MB of Atlanta's desktop heap.
  - Base 536b9e7 against the tip, M4 Mac mini, two or three runs each: `render(scene)` per bench pose 8-55 % less
    (Atlanta 3.1 to 1.6-1.8 ms desktop, 1.2 to 0.5-0.7 ms phone); draw calls 3-8 % fewer in New York, up to 48 % in
    Atlanta; played routes' render submit on the desktop tier 0.3-0.45 ms less in New York, about 0.5 in Chicago,
    1.4-1.6 in Atlanta (Miami within its run-to-run spread), on phones 0.1-0.8 ms less with tick p99 0.1-0.7 ms lower;
    bench GPU ms the same within 0.25 ms except New York's desktop (0.6-0.85 ms more, the per-camera draw-list
    textures: header of `render/CulledBatch.js`); visible triangles per GPU ms 4-5 % down in New York's desktop views,
    the rest within 2.5 %.
- Shop signs with the cities' invented brands (`src/world/Signs.js`, ENGINE.md "Signs", standard 9.7). Each city's
  sign atlas (`tools/sign-atlas.mjs`, now for Atlanta, New York, Chicago and Miami, with a band and a blade panel for
  every brand with a projecting sign, a neon brand's logo traced as tubes and each brand's kind and flags in
  `signs.json`) goes on the facade kit's sign bands and blades (BuildingKit exposes `signFace` and `version`): one
  brand per shop, a chain on about a quarter of the shops, none twice in a few blocks, a few bands plain. Lit at night
  as lightboxes (a white or cream one as a routed face: its letters glow through a dark face), lit letters on dark
  bands and halo-lit letters, each face's light held under what the night grade clips to white (a lightbox keeps its
  colour and letters); bars, diners and late shops as neon tubes in saturated colours with a glow, a rare stutter and
  now and then a dead letter, New York's tall blades as the brand's word in tubes, a letter a row. Each place's name
  on its tower. LED screens with invented ads composed in the shader (no video) on New York's 7th Avenue corner and
  Miami's Collins Avenue, on walls drivers see from the road 25 to 60 m off (no building taller than the line of
  sight, street tree or sign in the way): each a dark cabinet with a thin frame filling one rectangle of a wall
  between its bay and floor lines, a bay in from the corner, over its neighbours' roofs, up to 14 m wide, a plain wall
  first (Miami's on the party walls its blocks leave plain; `MapWorld.facadeGrid` gives the engine's bays and floors).
  New York keeps its painted neon fascias as they were (three renamed for the name check); its blades show the city's
  brands; the brands go only where a city has no lit board of its own. `?time=dusk` (or `night`, or hours) shows a day
  city after sunset with its lamps on (its dusk is New York's, 19.25 h); `?nosigns` leaves the signs out. Names
  lettered in game code (Miami's neon, New York's screen ads and marquees, New York's fascias) pass the name check
  (`test/names.mjs`; twelve renamed). Atlanta, New York and Chicago ship their atlas as two WebPs the browser decodes
  (colour lossy, Chicago's at quality 0.6 for its download budget; alpha lossless), joined at load into one texture,
  mipmapped on the GPU and compressed with the textures painted at load: those pages load no Basis transcoder for it
  (Miami's page loads one anyway and keeps a KTX2 atlas; `tools/sign-atlas.mjs --format`). `test/signs.mjs`;
  `tools/checks/street-shots.mjs` takes street pictures from the chase camera (`road`: the car on the street).
- Roads curve as they are driven (standard 1.13; docs/stories/14-roads-that-zigzag.md). The owner found many of
  Atlanta's roads zigzag where the real ones curve: the bake kept OpenStreetMap's straight pieces and the engine drew
  them as given, and ended each way square to itself where a street goes on as another way.
  - `tools/align-roads.mjs` (run by the bake after the fit; on a baked map: `node tools/align-roads.mjs <city.json>`)
    chains ways into through routes and spreads each corner along the road as an easing curve (clothoid in and out)
    over up to 40 to 120 m by class (`ALIGN` in `src/world/standard.js`), the line moved at most 1 m (2 m on motorways
    and trunk roads) and pulled back exactly onto every junction node and way end (crossings and the edit lists' way
    names stay put), the pull easing in and out between them. Kept as corners: a junction's of 30 degrees or more, and
    one too tight for its road's width. A route the curve brings nearer a building, the carriageway beside it, the
    other way of a gore where their pavings overlap, or a road a deck runs along above or below it is laid with less
    room, or left as mapped. Service ways and decks keep their mapped lines (an eased deck in Chicago left a drop
    without a barrier). The map is marked `aligned`; `--add` eases only the new roads.
  - A `mapped` step in a city's edit list keeps a route on the line the map draws; `tools/align-roads.mjs` and the
    bake read it. Atlanta's list keeps Spring Street NW and the northbound Downtown Connector beside the cutting
    (eased, each moved under 0.3 m and the heights the cutting solves moved by up to 20 cm) and an on-ramp to the
    Connector at (699, -298) (eased, 40 m of its edge had no rail or delineator). `CITY_PAGE` and `mapEdits` moved
    from `tools/checks/lib.mjs` (which re-exports them) to `tools/map-edits.mjs`.
  - `RoadNetwork.joinEnds`: where a ground road goes on as another turning under 45 degrees, both ends are mitred to
    the joint (the outside of the bend was a wedge of open ground, the inside paved twice), as decks were.
  - The gate: `bends()` in `tools/road-smoothness.mjs` counts a bend wherever a drawn centre line turns over 5 degrees
    in a metre outside a junction, per km by class, and the notches; `test/road-smoothness.mjs` (`npm test`,
    `map:check`'s `smooth`) fails a main road class (motorway to tertiary) over 3 bends a km. Bends per km before and
    after: Atlanta trunk 4.1 to 0.4, tertiary 3.7 to 0.8, primary 2.8 to 1.3, secondary 2.7 to 0.6, motorway 0.8 to
    0.6, ramps 20.6 to 11.3, streets 11.0 to 6.4; Chicago tertiary 5.5 to 1.2, secondary 1.7 to 0.3, trunk 2.0 to 1.3,
    ramps 28.6 to 17.6, streets 23.4 to 12.1; Miami trunk 4.9 to 1.6, tertiary 3.6 to 0; New York's main roads 0.9 to
    0, ramps 13.3 to 8.0; Miami's ramps (35.9 to 26.3) are mostly kept as mapped by the gore guard. Notches: 313 to
    235, 106 to 57, 9 to 2, 40 to 28 (left: service ways, deck ends, turns of 45 degrees or more). The four maps
    eased: Atlanta 570 routes (102 km), Chicago 188, New York 33, Miami 81; the line moved at most 1.03 m. Gzipped
    size: Atlanta +43 KB (8.3 %), Chicago +12 KB, New York +1 KB, Miami +5 KB. Not done: banking.
- Fewer cars in Atlanta, more detail on the ones near, and a full map on M (the owner drove Atlanta: "way too many
  cars", the traffic cars lacked detail, and asked for a map on M).
  - Traffic as busy as the roads around the player: `TrafficSim` / `Traffic` / MapWorld `traffic` take
    `density: { freeway, street }`, cars per lane-km of freeway (motorway, trunk) and of street within the recycle
    radius, in place of `count`; the pool is what the busiest place of the map asks, the cars a place does not need
    wait unused. New cars go evenly over the lanes of the area (they bunched near the camera, placed evenly in
    distance), each class kept to its share (a `count` is shared by lane-km too). "On a freeway" is the player's own
    lane, not a freeway within 40 m of the camera (which sent 90 % of the respawns onto the Downtown Connector beside
    the start and queued it). The kit's `FREEWAY_CARS` is gone; a city's density, area and far cars per tier are
    `CITY_TRAFFIC` in `samples/shared/fleet.js` (Atlanta; the other cities keep their counts, `world.traffic`).
    Atlanta: desktop 4 freeway / 2.5 street, far cars 280 m apart up to 180 (were 160 cars, 70 m, 700); phone 2 / 1.2,
    300 m, 100 (were 36 cars, 100 m, 360). Cars seen (`tools/checks/traffic-count.mjs`): desktop 96 to 37 at the
    Downtown start and 81 to 29 on the Connector, phone 41 to 20 and 35 to 16.
  - Parked cars: 25 to 55 % of a kerb's spots (was 45 to 85 %), at most 10 in a 256 m square (was 901 a map, filled
    in map order: some districts full, the rest bare), and none on another way's driving lanes (with the whole map
    filled, three stood across Ted Turner Drive and Pratt Street, where two ways meet with no junction between them).
  - Blender cars only in Atlanta's traffic: a city's `cityFleet(name).mix(own)` sets every type it does not name to 0
    once its Blender cars are loaded (a type a mix left out kept its default share: about 70 % of Atlanta's traffic
    was code-built bodies); New York and Chicago pass their cabs, buses and police as `own`, Miami's desktop has its
    Blender cars only (its phones load none and keep the code-built ones). `typeCounts` gives the rounding to the largest share, not
    the sedan. The box truck and bus have no close-up model (none is drawn in Atlanta now).
  - Atlanta's detail rings, with the cars fewer: desktop HD up to 10 cars / 450,000 triangles within 50 m (was 8 /
    320,000 / 40 m), mid 32 / 440,000 within 120 m (24 / 230,000 / 90 m); phone mid 12 within 45 m (8 / 30 m).
  - The full map (`samples/shared/city-map.js`, every city): M, or the MAP button at the top of a touch screen, opens
    the corner map's picture north up over the screen, the roads redrawn sharp when zoomed past it; drag or the
    arrow keys pan, the wheel, a pinch or + and - zoom; the streets' names, the player's arrow and the map's starts.
    The game pauses as under the pause card; M, Esc or the close button resume. Nothing of it runs while closed.
    Miami's mute moved from M to N.
  - Checks: `tools/checks/traffic-count.mjs` (new; docs/CHECKS.md) counts the cars a driver sees by source and
    distance; `traffic-flow.mjs` reads a city's density; both build the world through `cityWorld` in `lib.mjs`.
- Lean pass (refactor; the bench pictures the same to the bit, Miami's within its own load-to-load noise):
  one `smoothstep` / `clamp` / `lerp` (render/noise.js, through world/geom.js) in place of the copies in eleven world,
  render and tool modules; one level clock for the kits placed by distance (`LevelClock`, render/LODGroup.js:
  BuildingKit, WallKit, Roadside); one sign-text core
  (world/SignText.js: the font, a canvas maker, text shrunk to a width) for Roadside, Edges, Furniture and Liveries.
  TextureCompress hands an owned array texture's RGBA source back (`releaseArray`) when it compresses it, instead of
  leaving it to the GC. The world entry exports `MapRegions`. The package leaves out `tools/map/` (it runs
  `tools/checks/`, which it does not ship). The map pipeline runs split (into `.cache/map/<city>/regions/`, never
  `samples/public/`), must-keep (Atlanta's manifest names its list; a city without one skips it), schema
  (`test/map-contracts.mjs`), budget and inspect (`--gpu`); map-scale stays out of it (not a per-city tool).
- Cached shadow map (ENGINE.md "Cached shadow map"; `new Atmosphere({ shadows: { cache: true } })`, on in the city
  kit's desktop tier, `?set=shadows.cache:false` or `:true` for the A/B): the near cascade draws its static casters into
  a cache 15 % wider on every side only when they change, and every frame starts from a copy of it
  (`blitFramebuffer`) with only the moving casters drawn on top (traffic, the player's car, loose props, trees,
  pedestrians: `movingCaster(object)`, layer 2). Redrawn when the texel-snapped box moves past the margin, the sun
  turns more than 0.25 degrees, a streamed tile with casters comes or goes, or a game invalidates a changed caster.
  - Before (the per-pass study at 72f514e, Atlanta, desktop 2268x1473): the shadow maps 5.4 ms on their own, 2.4 ms
    on top of the scene, 1.05 M shadow triangles a frame, trees about a third of them.
  - After, the bench views on the desktop tier (M4), cache off to on: Atlanta (golden sun) downtown 15.63 to 13.45 ms,
    merge 14.24 to 11.87, skyline 13.57 to 11.64 (1.9 to 2.4 ms saved); the near map's triangles a frame 662k to 157k,
    817k to 429k, 653k to 185k. The trees stay in the moving pass (116k to 392k triangles, 0.1 to 0.3 ms of it): the
    cache takes out the static share, not the trees'. Chicago ('pcf', the colour copied) 1.05, 0.28 and 0.00 ms saved;
    nyc-night by day (`&t=16`) -0.17 to +0.10 ms; night New York and Miami unchanged (the cache is left out, below).
    A frame that rebuilds the cache costs about what a frame without it does (+1.9 to 2.6 ms).
  - The drive (Atlanta, desktop, render scale pinned at 1, vsync off, 60 s, two runs each): median 15.25 to 15.0 ms,
    p99 39.8 to 31.4 ms, frames over 33 ms 117 to 27 a run; 44 to 68 rebuilds a minute (box about 50, tiles about 9).
  - The pictures: every bench view of the four cities the same to the bit with the cache on and off (Chicago's second
    view at most 0.67 of 255 on any pixel); Atlanta's day and night on both tiers; a 600 m fly-through on the desktop
    tier and 400 m on the phone, every third frame drawn with and without the cache, the same to the bit. nyc-night by
    day over 400 m: 9 of 200 frames differ, at most 0.44 % of the pixels over 8 (the image guard allows 1 %), where a
    caster that changes with distance (a fire escape's level near the car) reaches the cache about 12 m late.
  - Under the 'fast' kernel the street kit's pieces and the pedestrians still read three's packed colour map (no
    kernel define): a rebuild checks the receivers in the cache's volume (`readsPackedShadow`, shadowKernel.js) and
    copies the colour too while one does. A 4096 map's cache is about 110 MB with the depth alone, 180 MB with the
    colour.
  - Not on the phone tier: its one 1024 map costs 0.23 ms in all; the bench views gained 0.15 to 0.20 ms, but
    Atlanta's drive (1280x720, scale 1, vsync off, two runs each) ran slower with it, median 4.9 to 5.45 ms, the p99
    the same. Not under a night schedule either (`shadows.nearEvery` > 1, night New York and Miami): with the near
    map drawn every other frame the copy every frame cost 0.1 to 0.5 ms more than it saved.
  - Checks: `test/shadow-cache.mjs` (rebuilds by reason, a freed tile leaving the cache without its casters, the
    colour rule); `played-frame --route` reports the cache's rebuilds a minute by reason.
- Sectors, second part (step 7 of growing the maps; ENGINE.md "Sectors"): the colliders are kept per sector from the
  load on, the ground raster's far pages packed, and the load's large arrays handed back at once instead of at a full
  collection a minute into the drive.
  - `ColliderGrid.page(size, true)` keeps every box in its sector as it is added and every sector live until the first
    `focus`, which lets go of the far ones; a streamed `MapWorld` pages its grid when it is made, so its first
    `update()` no longer packs every box (98 ms headless in Atlanta; the first focus takes 5 ms).
  - `PagedRaster.pack(x, z, radius, max)` keeps the byte pages past `radius` run-length packed (a city's about 13
    times smaller, the long map's about 50) and a read or write opens one again; a streamed `MapWorld` packs one a frame
    past `streaming.rasterRadius` (1,500 m).
  - `releaseArray(a)` (render/Memory.js) detaches an array nothing else reads, handing its memory back at once. Used
    for each texture map decoded into the PBR arrays and for the two arrays once uploaded (`freeAfterUpload(t, own)`,
    `makeDataArrayTexture(..., { own })`), a grown buffer's old copy (roads, sidewalks and structures, the vehicles'
    part builders, the map edge's pieces) and a road buffer's arrays once its mesh is built. The map edge's pieces
    grow float32 arrays instead of plain arrays, a paged terrain level samples without a closure per point, and the
    wall kit's batched meshes drop their arrays after the upload on the desktop tier too.
  - The static vertex arrays dropped after their upload no longer wait for a full collection: a geometry whose arrays
    nothing else views (`userData.ownArrays`: every MeshChunker tile, the wall kit's batches) hands them back at its
    upload, and `chunkMesh(mesh, { release: true })` (MapWorld's chunking; not a full build's buildings) hands back
    the merged mesh's arrays once its tiles are cut. The four cities build the same meshes to the bit.
  - In the browser, Atlanta (built copies of the base, 72f514e, and the tip; two pairs alternated): the phone's heap
    high-water mark while loading 1,181 and 1,173 MB to 718 and 773, the desktop's 1,933 and 1,751 to 1,414 and 1,402;
    the desktop heap at ready, as the drive starts with it, 1,943 and 1,748 MB to 839 and 803 (its ArrayBuffers 1,494
    and 1,445 to 471 and 463); after GC 399 to 371 and 366 MB on the desktop, 260 to 255 and 257 on the phone;
    standing 383 to 347 and 255 to 246. Ready in the same time (11.1 and 8.3 s): the world's phases take 0.1 to 0.3 s
    longer (handing memory back is paid at once) and the warm-up as much less. The phone's heap at ready is 585 and 644
    MB against 477 and 483: the base's load went high enough for a full collection before ready, the tip's does not, so
    its highway drive starts with the same heap (626 MB against 622) and the first full collection, about 100 s in,
    frees 444 MB against 411 (no frame over 50 ms in either; the longest 37.2 and 35.5 ms against 45.8 and 35.9).
    The desktop's highway drive starts with 871 MB of heap instead of 1,804 (at most 1,247 instead of 2,074) and its
    first full collection frees 512 MB instead of 1,404; median 13.4 and 13.3 ms (13.4 and 13.4), triangles at most
    5.3 and 5.8 M (the same), and it fails as the base does: one frame over 50 ms in the first leg as that collection
    runs (60.5 ms, 73.2 before) and two render stalls in the second (102.2 and 83.4 ms; 106.9 and 53.7, the longest at
    the same place). `npm run perf`'s 25 views draw the same pictures (the same hashes, draw calls and triangles) at
    the same frame times; Atlanta's bench heap 509 to 474 MB, its phone's 301 to 290.
  - Checks: `tools/checks/long-map.mjs` reads the heap at ready before a GC beside after it, `--arrays` sums every
    array of 1 MB and up the load made by where and what of it is still in memory at ready, `--held` lists the
    arrays the meshes hold and every typed array the world reaches, `--query` adds a city's switches to the URL;
    `world-load.mjs --sectors` loads as a streamed world does and `--held` lists the meshes' arrays.
  - Not done in this part: the road build per sector, the placement of ground, verge, props, kits and trees with
    sector seeds, and the colliders made per sector (ENGINE.md "Sectors", "Not yet", says what each needs).
- Detail per millisecond, the headline number of the rendering work (`test/browser/detail-metric.mjs`, docs/CHECKS.md
  "detail per millisecond"): per bench pose, the triangles that own a pixel of the main pass for each GPU millisecond,
  from an ID pass that keeps every material's shaders and replays indexed draws de-indexed from the GPU buffers; with
  the waste (submitted / visible, per group), the texture memory the page allocated and the share of magnified pixels.
  A known scene is counted first and must come out exact. A measurement: the budgets and the picture guard are the
  gates, as before.
  - First reading (2026-12-10, M4, the game at 72f514e): visible triangles per GPU ms (waste in brackets) per pose.
    Atlanta desktop: downtown 1,117 (151), merge 693 (231), skyline 1,271 (110); textures 1,020 MB, render targets
    388 MB. Atlanta phone: 2,587 (114), 1,951 (146), 2,441 (108); 274 and 33 MB. New York at night: avenue 1,023
    (120), square 1,728 (69), sidewalk 651 (188); 1,025 and 406 MB. Miami: chase 4,433 (29), strip 2,010 (78), beach
    1,219 (73), car 3,604 (34); 536 and 478 MB. Chicago: el 316 (322), bridge 852 (126), lake 951 (118); 437 and 400
    MB. The geometric mean of the 16 poses: 1,362. Magnified pixels: under 3 % on the phone, 1 to 32 % on the desktop.
  - Where the triangles go unseen: every view submits 0.8 to 2.6 million triangles and shows 4,600 to 65,000 of them.
    Whole-map meshes drawn in one call show almost nothing: Atlanta's roads 97 to 822 visible of 202,000, the
    sidewalks, waterfronts and Chicago's el deck 0 to 10 of 86,000 to 160,000 in some poses. The props are the
    largest load (Atlanta downtown on the desktop: 10,300 visible of 652,000), then the buildings' near detail (1,300
    of 617,000). Miami, whose near car and palms are detailed and on screen, shows the most per millisecond.
- Textures compressed at load (the texel budget; ENGINE.md "Textures compressed at load"): the textures a city makes
  in the page (the facade arrays, the window layers, the tree and impostor atlases, the livery and sign atlases, the
  kits' sheets) are encoded on the GPU into block formats under the loading screen, BC on desktops and Macs, ETC2 /
  EAC on phones, and become compressed textures in place.
  - `render/TextureCompress.js` (new): fragment-shader encoders into an integer render target, one 4 x 4 block a
    texel, every mip level, one readback a texture (arrays layer by layer, four in flight): BC1 (principal axis,
    then a least-squares refinement of the end points), BC3, BC4 and BC5; ETC2 RGB (individual, differential and
    planar modes, both flips), ETC2 + EAC, EAC R11 and RG11. `markCompressible(texture, kind)`,
    `markMaterialMaps(root)`, `compressTextures(renderer)`, `compressFormats(renderer)`. The owners mark their
    textures: TextureSets, FacadeTextures, VegTextures, Impostors, Liveries, Furniture, Roadside, WallKit,
    BuildingKit, the landmarks, night New York's signs and street kit.
  - The tiers' `textures.compress` (on for both); `?set=textures.compress:false` is the A/B, `:etc` the phone
    formats on a desktop that lists them, `?texpsnr` logs each texture's error.
  - Apple M4, headless Chrome, the bench views: GPU textures on the desktop tier 1,345 to 559 MB (Atlanta) and
    1,356 to 584 MB (night New York), on the phone tier 302 to 117 MB and 266 to 123 MB; the heap 5 MB lower, the
    download the same. Each texture's error as the GPU decodes it: median 41 dB (BC, both tiers), 40 dB (ETC2, phone
    tier), the lowest a kit's normal sheet at 27 dB. The bench views' pictures against the uncompressed ones: 0.03
    to 1.4 % of pixels off by more than 8 of 255 (BC; ETC2 up to 2.6 %), mostly the leaves' alpha-tested edges and
    sign outlines; no 4 x 4 blocks in the close shots of facades, signs and van liveries. The load: 0.3 to 0.55 s
    longer on the desktop tier (the encoding 1.0 to 1.2 s), 0.25 to 0.5 s on the phone tier (ETC2 the slower), all
    under the loading screen; no long frame after it; the played frame as before (night New York median 12.6 ms,
    Atlanta 14.7, no shader compiled after ready). The GPU frame
    is cheaper in every bench pose (`perf-ab`, base and tip alternated twice): 0.38 to 0.65 ms on Atlanta's desktop
    tier (3 to 4 %), 0.19 to 0.27 ms on night New York's, 0.06 to 0.08 ms on the phone tiers (2 %).
  - Left as they were, from the pictures: the ground sets' normal maps (BC1's coarse normals sparkle on night New
    York's wet road) and the shop interiors (a room's photo seen up close shows the blocks).
  - The phone tier keeps its 512 photo sets. Compressed, the 1024 sets would fit its memory (about 145 MB for Atlanta,
    against 302 today and 458 uncompressed) and sharpen facades seen at a grazing angle, but they double the
    download (19.5 MB against the phone budget of 10); KTX2 twins (Miami's are 61 % of their JPGs) would still be
    about 15 MB. `?set=atl.textures:textures,atl.pbrSize:1024` shows it.
  - Checks: `test/browser/texture-compress.mjs` (in `npm run check`: known pictures through every format the
    browser lists, decoded by reference decoders in the test, error bounds, every mip level at its byte size);
    `tools/checks/texture-budget.mjs` (new: GPU memory, heap, download, load time and pictures with and without);
    phone-start leaves the compressor's readbacks out of its one-warm-up fence count.
- Cluster LOD (ENGINE.md "Cluster LOD"): a model's levels of detail built as a hierarchy of clusters and drawn at the
  cut where every part's error stays under a pixel threshold, in place of hand-made levels switched by distance.
  Atlanta's six landmarks are drawn with it (`?noclod`: the three levels).
  - `tools/cluster-lod.mjs` on meshoptimizer 0.22 (now a dev dependency): clusters of up to 128 triangles, groups of
    4 to 8 simplified to half with their borders locked, up to a few root clusters; each group's sphere and error
    grow up the hierarchy. `npm run landmarks:clusters` builds Atlanta's set: 39 to 138 ms a landmark (544 ms the
    capitol tessellated once), 4 to 8 levels, 41 to 144 clusters, 931 KB for the six `<id>.clod.glb` against 697 KB
    for the three-level files (which the game no longer downloads); the desktop's capitol tessellated once (4x its
    triangles) adds 298 KB.
  - `render/ClusterLOD.js` (`ClusterLODBatch`, `readClusterLOD`): one mesh per material over every landmark (one draw
    call each, as before; no multi-draw, so no hidden sub-draws), its index rewritten from the first changed cluster
    when the cut changes; frustum culling per cluster; hysteresis; the shadow from a cut of its own, 4 times coarser.
    The tier's `lod.error`: 2 px desktop, 1.5 px phones.
  - Fixed on the way: the three levels' shadow caster (`samples/shared/city-landmarks.js`) matched no mesh, so no
    city's landmarks cast a shadow on the desktop (the sun came through the stadium onto its own canopy). It casts
    now, in all four cities, and the numbers below compare both paths casting.
  - Atlanta, M4, the same build with and without `?noclod` (both casting), 2 rounds of 3 runs over the 3 bench poses
    and a foot and a 500 m view of each landmark (15 views; `tools/checks/cluster-ab.mjs`):
    - Desktop (2268x1473): at 2 px the same GPU time as the three levels (+0.02 ms mean, -0.03 median, 7 views of 15
      slower; the spread between rounds is 0.13 ms); at 1 px +0.07 ms mean for pictures within 0.3 % of 2 px's, so
      the tier takes 2. Draw calls the same within 2, triangles within 0.4 %, no multi-draw sub-draws added (the
      frame's 4,300 to 5,800 come from other systems, equal in both). Pictures: 0 to 0.05 % of pixels differ at the
      bench poses, under 1 % at the landmarks (the stadium's foot 7.9 %: a faint difference in its wall's shading).
    - Phones (1280x720, 1.5 px): the same (+0.00 ms mean over four repeats of the 15 views); they now draw a
      landmark's finest cut near it where they drew the middle level (7 to 31 % of pixels at the foot views: the
      stepped tower's granite base and piers instead of a flat texture).
    - Pops: walking the camera past the capitol from 900 m before to 150 m past, every 6 m, the change of detail
      alone changes at most 0.48 % of the full-size picture on the desktop (0.20 % at 1 px) and 0.37 % on phones;
      no step over 0.5 %. `?set=lod.error:1` buys the smaller steps for about 0.05 ms.
    - Density: the capitol tessellated once (4x its triangles, 35,232) costs +0.01 ms over the 15 views against the
      plain one (at 1 px; +0.13 ms at its foot, where the cut holds 1.7 times the triangles).
    - CPU: the update takes 0.01 to 0.04 ms a frame (at most 0.7 ms); copies of the six driven past at 120 m/s:
      890 clusters 0.03 ms, 3,560 0.07, 14,240 0.26, 56,960 1.4 ms (p99 2.2 ms, one update of 17 ms).
    - Memory: the landmarks' buffers are 5.3 MB on the desktop with the dense capitol (3.3 MB without; the levels:
      5.1 MB with their caster), 2.4 MB on phones (0.7 MB: phones never loaded the near level).
  - Checks: `test/cluster-lod.mjs` in `npm test` (monotone errors, the finest cut is the model, every cut sealed at
    group borders, the file reads back as built, culling, hysteresis, the shadow's cut);
    `tools/checks/cluster-ab.mjs` (docs/CHECKS.md) for the numbers above.
- Sectors, first part (step 7 of growing the maps; ENGINE.md "Streaming", "Sectors"): the static colliders are kept
  per 256 m sector and live only near the camera, and the load makes much less long-lived garbage.
  - `ColliderGrid.page(size)` packs every box into the sector of its centre (about 70 bytes a box instead of about
    400 with the dynamics' copy); `focus(x, z, radius, keep)` holds live the sectors whose boxes come within `radius`,
    lets go of the far ones in one rebuild when they are as many as the rest, and bumps `epoch` (the dynamics and their
    coupling re-adopt the grid). `count` is every box. A streamed `MapWorld` pages its colliders at its first
    `update()` (`streaming.sector`, `colliderRadius`, `colliderKeep`; `sector: 0` keeps them all live). Atlanta,
    headless: 164,615 boxes, about 10,000 live on a drive across, the longest focus 4 ms, 41 MB less heap.
  - At its first `update()` a `MapWorld` lets go of what only the load and the game's dressing read: Props' placement
    grids, kerb and rail hashes, furniture, panel and decal lists (`Props.dropPlacement`), the bare ground's and the
    outline's tree lists, the freeway kit's plan. With the colliders paged, the heap after the load as played,
    headless: Atlanta 290 to 204 MB, the 20 km long map 150 to 78 MB.
  - The road, sidewalk and structure buffers grow typed arrays instead of plain arrays by `push` (every mesh the
    same to the bit: the four cities' builds fingerprint the same); `SegmentHash.forEachNear` computes the lateral
    offset and distance only for a callback that takes them; a scanline's crossings sort in place; the cutting's flood
    fill builds no arrays. Atlanta, headless: the old garbage freed by full collections while loading 1,065 to 354 MB,
    the heap's high-water mark 1,000 to 439 MB.
  - In the browser: Atlanta's heap after GC at ready 474 to 396 MB (desktop tier) and 330 to 261 MB (phone), the
    load's allocations 9.7 to 8.3 GB and 8.8 to 7.5 GB; the phone's highway drive starts with 594 MB of heap instead
    of 1,274, and its first full collection frees 405 MB instead of 1,004; the long map's heap grows 9.6 MB a km
    instead of 12.4 (desktop), 5.5 instead of 8.0 (phone). The bench views, base and tip back to back: the same
    pictures, draw calls and triangles in all 26 poses, the times within noise (score 147.2 and 146.6), the heap
    lower in every view (Atlanta 556 to 509 MB, its phone tier 341 to 301).
  - Checks: `tools/checks/world-load.mjs` (new) builds a city's world in Node and gives the load by phase, the
    collections and the old garbage, a fingerprint of everything built, and by function what was allocated, promoted
    and kept (`--sectors`: the colliders paged); `tools/checks/long-map.mjs` measures a city page too (`--page`), by
    function (`--heap`, `--cpu`), and serves a saved build (`--dist`).
- A divided road's junction works as one junction, in all four cities (Atlanta's Boulevard queued at Freedom Parkway
  in every Midtown drive; docs/cities/atlanta.md). A road built as two one-way carriageways makes a street it crosses
  two junctions a median apart; the signal stood on one of them, and the traffic took in whatever lay within 20 m of
  its centre.
  - `Props.buildSignals` reads such a road whole: one signal box over both crossings, centred between the
    carriageways, its poles at the box's outer corners; a second cluster of the map's signal nodes inside a box makes
    no second signal. The traffic takes the layout from Props (`buildSignalInfos({ props })`; its own copy of the
    clustering and the fallback from the drawn heads are gone).
  - The lane graph (`TrafficSim`) gives a junction the signal whose box holds it (not the nearest within 20 m, which
    also took in side streets a few metres off), and with it any junction joined to it by a lane too short to hold a
    car (8 m). A way through such a lane is one movement: the connector into it takes on the crossings of those out of
    it, so a car goes in only when it can clear both and never waits in the median for a car it would cross. A median
    that holds a car has its own stop line.
  - Trunk roads and ramps stop at a signal where a street crosses them; before, nothing of trunk class or above did
    (Freedom Parkway crossed Boulevard on Boulevard's green). Freeway lanes, and ramp stubs too short to stop on, still
    do not.
  - After 12 s of waiting a car ignores a reservation only when its holder stands and is not moving off: one that had
    just reserved from a standstill counted as stuck, so two cars could take crossing paths at once (the parkway's
    opposed left turns in Boulevard's median locked for good).
  - Divided junctions: Atlanta 19, Chicago 62, New York 2, Miami 23. Before, 73 of them took both crossings into one
    signal with nothing to hold a car between (the Boulevard fault), 10 gave each crossing a signal of its own on its
    own clock and 19 left a crossing with no signal; 4 have one junction in the lane graph. Signals: Atlanta 263 to
    262, Chicago 188 to 179, Miami 61 to 60. Signal heads: Atlanta 2050 to 2084, Chicago 1682 to 1877, New York 1280
    to 1287, Miami 278 to 293 (poles at the outer corners find a sidewalk more often).
  - The traffic, 10 minutes at three points a city with three seeds (`tools/checks/traffic-flow.mjs`, new; the means,
    before and after): Atlanta 3.6 and 3.9 m/s, 43 and 34 % of cars standing, 262 and 286 junction entries a minute,
    7.0 and 2.1 cars stuck over 5 s inside a junction; Chicago 3.3 and 3.8 m/s, 50 and 43 %, 397 and 457, 22.2 and
    11.7; New York 3.4 and 3.5 m/s, 33 and 33 %, 229 and 230, 9.9 and 9.0; Miami 5.4 and 5.6 m/s, 14 and 13 %, 318
    and 322, 2.0 and 0.4. Where a trunk street meets signals it now waits at them (Miami's 5th Street: 12 and 13 %
    standing).
  - `test/browser/traffic-shots.mjs --run=<s>` lets the traffic run at the first shot before the pictures (a place
    away from the bench poses); a shot may be given in the bake frame (`"bake": true`).
- Highway speed (step 6 of the plan to grow the maps past their squares): Atlanta's city reaches the horizon from the
  Connector. Measured first with a new judged drive (`played-frame.mjs --highway`, docs/CHECKS.md "The highway drive":
  the Connector at up to 30 m/s both ways, both tiers): the phone held the 30 cap inside its budgets, but past the
  streamed tiles the map was empty (the farthest building in view a median 1.4 km up the road, the farthest car 0.3 to
  0.5 km, none past 600 m); tiles came in 860 m ahead and no near level came late, so nothing needed to load earlier.
  - The far city (MapWorld `streaming: { far }`, `world/FarBuildings.js`): every district building is also a box (its
    footprint's smallest enclosing rectangle shrunk to its area, foot to top, in the colour its walls show from afar,
    `BuildingBuilder.farColour`, with painted windows that light at night), one instanced draw per 1.6 km square, hidden
    while its tile is built. Atlanta: 4,820 boxes, 48,200 triangles in all.
  - Cars to the horizon (MapWorld `traffic: { far }`, `world/FarTraffic.js`): past the simulated fleet, cars that ride
    the motorway lanes of the lane graph at their lane's speed, drawn from 420 m to 2.6 km in one instanced draw (24
    triangles a car); where a road ends a car comes in again at a freeway's start, out of view. Atlanta: 692 on the
    desktop, 348 on a phone. `?nofar` leaves both out.
  - After, on the phone: buildings to 3.2 and 3.4 km, cars to 2.5 and 1.2 km (86 and 48 in view past 600 m), the same
    frame (median 33.3 ms), triangles 1.24 M of 1.3, heap 333 and 343 MB of 350, download 9.4 MB. The desktop: buildings
    to 3.1 and 3.4 km, cars to 2.6 and 1.1 km, median 15.5 and 14.6 ms of 20.
  - Not fixed: the first leg's one long frame on the phone (64 ms; 56 before) is V8's first full collection after the
    load, about 100 s into the drive, freeing the 1 GB the load left behind; the cure is a load that leaves less
    garbage. The desktop's other frames over 50 ms are the render waiting on the GPU with vsync off, before and after.
  - `played-frame.mjs` also reports where the props, street kit and freeway kit came into view, `--dist` serves a saved
    build (the before run) and `--query` adds to the page's URL. `test/far-city.mjs` checks the boxes and the far cars.
  - Bench views (`npm run perf`): Atlanta's desktop pictures are unchanged (in its three views the far city stands
    behind the near blocks), with 7 or 8 more draw calls and 24,000 to 36,000 more triangles and the same times as the
    run before the far city; the phone's views draw 6 to 8 more calls, triangles 1.16 / 0.95 / 0.96 M (1.18 / 0.93 /
    0.92), heap 341 MB (339), the same download. The other cities draw the same pictures in the same times.
- No road under the ground (rule 2.1c). In Atlanta the lawns, parks, car parks and plazas lay over long stretches of
  the cutting: Freedom Parkway east of Boulevard ran up to 6 m under an unbroken lawn, and so did parts of the
  Connector, its ramps and the Northeast Expressway. A draped layer dropped only the triangles whose centre lay inside
  the cutting, and on flat ground a triangle is the ground's whole 500 m cell. `outsideCut` (`Cutting.js`) now cuts
  every draped layer along the cutting's outline, as the ground already was (ponds too, and the land of a city drawn
  from land polygons, which had no hole for a cutting at all). New check `tools/checks/buried-roads.mjs`, held by `test/buried-roads.mjs`
  (`npm test`, `map:check`'s `buried` gate): no ground drawn over a road, none over it beside its edge without a wall or
  bank. Atlanta read 138 places of the first and 159 of the second (car parks drawn into the cutting beside a road), now
  none but one known (a 0.5 m wall beside the Spring Techwood Connector's deck with no collider; docs/CHECKS.md);
  Chicago, New York and Miami none before or after.
- Atlanta's stage 1 (step 5 of the plan to grow the maps past their squares; docs/cities/atlanta.md): the whole
  Downtown Connector from the I-20 crossing to the 17th Street bridge, Midtown, and Freedom Parkway with the fork round
  the park and Ponce de Leon Avenue, added to the core with `--add` (`samples/atlanta-drive/area.json`). The map is
  charted over 14.0 km² (the core's square: 7.8), with 344 km of road (192), 24 km of freeway (14), 4942 buildings
  (2028) and 274 ends; 1.9 MB, 532 KB compressed (0.9 MB, 265 KB). The Downtown spawn is unchanged; the other three
  starts are moved onto the lane going their way.
  - 17 new edits in `samples/atlanta-drive/map-edits.json` (35): I-20 on its deck over the cutting and over Capitol
    Avenue with no ramps; Fulton Street the south turn-round (the southbound exit onto it, the northbound on-ramp kept
    20 m off the carriageway so it stays under the deck); 10th Street's northbound exit in Williams Street's place from
    5th to 8th Street; the 17th Street exit leaving where the carriageway turns west, where the northbound Connector
    ends; the fork's loop gone; a 226 m roof record over the parkway removed (a building at that height over a road
    stops every car); the Beltline Eastside Trail left out for 54 m across the fork, where the parkway runs in its
    cutting; slip roads, a ramp ending in the air and a driveway that loops back on itself dropped.
  - `tools/map-edits.mjs` steps `shape`, a way redrawn along new points between two junctions, and `gap`, a way's
    part between two points left out. `--add` moves the map's
    end onto a junction its edge missed by under 0.5 m (Brownstones Circle had a 0.4 m stub there; `test/bake-area.mjs`
    has the case).
  - Traffic joins an on-ramp whose lane carries on as an added lane (`RoadNetwork.trafficPath`): the ramp's path now
    ends where the main road's own traffic line is, which is still drifting back to the centre line there. Before, the
    two missed each other by 2.5 m, and every car from the ramp stopped 43 m past the nose for good (Atlanta's Fulton
    Street on-ramp; Miami's one such ramp, at (-499, 442), joins now too). Chicago's and New York's lane graphs are
    unchanged.
  - The bake fills the land the parts enclose: the core, the parkway, the fork and Ponce de Leon Avenue make a ring,
    so the 1.7 km² inside it (two pieces round Boulevard, North Avenue and North Highland Avenue: 36 km of road, 1110
    buildings) is charted though no part names it. It is kept, and the nine designed closures it put inside the map
    are out of `samples/atlanta-drive/edges.json` (Boulevard, Highland Avenue, Randolph Street, Ralph McGill Boulevard,
    North Avenue, Monroe Drive and North Highland Avenue run on); Piedmont Avenue north's is on the outline.
  - Bumps a driver felt, fixed in the engine (`test/road-smoothness.mjs` passes with no new exemption):
    - The cutting's outline and floor cells (`Cutting.js`) are laid from a point fixed in the bake frame (MapWorld
      `roads.cut: { at: [x, z] }`, the bake centre by default; Atlanta's is its Downtown spawn, the grid the game
      always had), not from the world's origin: a mouth is the same whatever the world is built round and however
      large the map. The Connector's mouth under Leonard Tate Street read 6.8 cm round the test's origin and 2.6 cm
      round the spawn; it now reads 3.9 cm round both and on the core map, under the cutting's 5 cm.
    - A deck's clearance samples (`RoadNetwork.solveBridges`) split an exact 6 m between two cuts in two at any
      origin; a rounding made it three round the spawn and left Leonard Tate's deck ends 28 cm off the street.
    - The cutting's outline keeps a road's paving for the margin past an end where another road goes on.
    - A lowered main line a street joins stays up until its cutting would clear the street's paving: Ralph McGill
      Boulevard's last 6 m were a deck 8 to 10 cm under the street, and in the game Boulevard crossed the parkway's
      junction on three short decks (now at street level, as the city's must-keep list has it).
    - A deck's underside colliders stay under the deck over the whole reach of their box: on I-20's 7 % descent a box
      round a diagonal piece stood 1.1 cm into the lane past the piece's end. Eight of Chicago's known places were
      the same fault and are out of the test's list.
    - The freeway kit keeps a median open under a street's deck at the median's height (`Roadside.js`): the game
      had a median barrier across Jackson Street's deck over the parkway's cutting, which the test, built round
      another origin, never saw until the cells stopped moving with it.
    - Pictures (`npm run perf`): New York and Chicago unchanged, Miami within its run-to-run noise. In Atlanta's
      three views the roads, the cutting and the decks are unchanged; parked cars, street trees, furniture and road
      litter are re-rolled, because the props draw from one random stream along the road list, which lost the short
      deck pieces fixed above.
  - What it costs, with the edge (`npm run perf`, the same three views): desktop 13.5 to 15.7 ms of 20, heap 580 MB
    (372; budget 600); phone 3.7 to 4.3 ms of 5 (2.7 to 3.0), triangles up to 1.86 M (1.12 M; budget 1.3 M), heap
    400 MB (261; budget 350), download 10.15 MB (10): the phone is over budget on all three (the next entry brings it
    back under). Load 9.6 s desktop, 6.8 s phone (6.4 and 4.4 s on the old map). The played frame passes (median
    15.2 ms, longest 40 ms). Scripted
    drives the length of the Connector (Fulton Street's on-ramp to the 17th Street exit) and from Midtown to the
    parkway's fork stop only behind traffic (docs/cities/atlanta.md section 6).
- Atlanta's phone tier back under its budgets on the bigger map (`?quality=mobile`). Bench views: triangles 1.86 / 1.48
  / 1.61 M to 1.18 / 0.93 / 0.92 M (budget 1.3 M), draw calls 238 / 247 / 256 to 217 / 196 / 186, heap 400 to 339 MB
  (350), download 10.15 to 9.36 MB (10). The 60 s scripted drive (`played-frame --route --quality=mobile`): triangles
  1.83 M mean, 2.02 M at most to 1.17 and 1.25 M, draw calls 289 mean, 328 at most to 230 and 271, heap after two
  collections 389 to 333 MB. Measured first by system: the sidewalks' and structures' tiles were drawn out to the 3.2 km
  far plane (109 k triangles and 53 draws past 1.5 km at the drive's start), the wall kit drew every wall of the map in
  every pass (225 k triangles), the 7 x 7 building tiles had grown to 770 m (each pass drew a whole tile's shells), the
  signal lenses, railings and the edge are whole-map meshes, and the heap held 28 MB of the overhead wires' build
  buffers and 25 MB of the wall kit's vertex arrays.
  - The wall kit on a phone (`near: false`) culls per section in every pass and drops its vertex arrays after the upload
    (`releaseGeometry`, render/Memory.js); the props drop the wires' build buffers on every tier (`wireChunks`).
  - MapWorld `buildings.tileSize` / `cellSize` (m) size the building tiles and detail cells by the map instead of a fixed
    grid; `buildings.windowShadows: false` takes the window units out of the shadow map; `farCull: { rails, structures,
    edges, lenses }` hides the railings', the sidewalks' and structures' tiles, the edge's meshes and the signal lenses
    past those distances. The city kit maps them from the tier: `world.buildingTile`, `buildingCell`, `heightReach`,
    `windowShadows`, `looseShadows`, `farCull`. Atlanta's phone: 400 m tiles, 350 m cells, height reach 4 (its towers
    seen as far as before), no window or loose-prop shadows, railings to 800 m, lenses to 700 m, sidewalks and
    structures to 1.5 km, the edge to 1 km. The bench pictures change in under 0.2 % of the pixels.
  - Phones load the hero level of the car they drive only (`loadVehicleModel(type, { hero: false })`, city-car.js
    `heroLoad`): another car's comes when it is picked (0.79 MB less to download in Atlanta, 0.55 MB in Chicago, 0.26 MB
    in New York; Miami's phone loads no Blender car).
  - The desktop tier draws the same pictures (`npm run perf`: every desktop pose's hash as before, Miami's two that
    differ from load to load aside); its heap is 10 MB lower in New York and 25 MB in Atlanta (the wires' buffers).
- One city in focus (the owner: "pause all other maps", "hide the map selection screen"): `FOCUS` in
  `samples/shared/cities.js` names Atlanta, so the landing page opens Atlanta instead of the picker and the pause card
  has no "Change city". The other cities still build and run at their own URLs; `FOCUS = null` brings the picker back.
  `test/browser/city-picker.mjs` checks whichever is set.
- The edge of a map with an outline (step 4 of the plan to grow the maps, `world/Edges.js`, MapWorld `edges`; ENGINE.md
  "A map that is not a square"): no road runs into a bare wall. Each road end on the outline is closed on the edge
  wall's line (road-works barriers and a ROAD CLOSED sign across a street, a concrete barrier across a freeway) and
  drawn on, empty, a short way past it; traffic turns round before the barrier. A board fence stands on the wall's line
  between the roads, and past the outline the land goes on as the city's outskirts out to 1400 m (700 m on a phone): a
  tree line, houses in rows along the roads drawn on and along a street grid carrying on the map's own, shops and car
  parks on the main roads near the outline, round tree clumps, and a tree canopy on the ground (Shore's ground,
  `uVergeOut`) that thickens further out. Atlanta's designed ends from docs/cities/atlanta.md section 4 are in
  `samples/atlanta-drive/edges.json`: the Connector's two work-zone tapers into exits (a drum every 6 m, arrow boards
  where each starts and halfway, ALL TRAFFIC MUST EXIT on both shoulders 40 and 220 m before it), concrete barriers
  under the 17th Street and Fulton Street bridges, I-20 running on into the backdrop, and the street closures. The four
  committed maps are box maps and build as before (the edge is built only with `charted`). On the Atlanta trial bake:
  385 k triangles (236 k on a phone); in a driver's view +11 to +31 draw calls and +0.26 ms a frame on the desktop (a
  phone +3 to +18 and +0.1 ms), from 300 m up and higher +49 to +63 draws and up to +1 ms (a phone +0.4 ms); +17 MB of
  heap. `?noedges` leaves it out; `?map=<url>` (dev server only) runs a city on another bake, such as a trial one.
  `test/map-edges.mjs`.
- A map that is not a square (`city.json` v2, step 3 of the plan to grow the maps past their squares, Atlanta first):
  the engine reads an outline instead of a square. New fields, additions only: `charted` (the outline's rings),
  `parts`, `ends`, `starts`, `ground`, and `outer` as a box (ENGINE.md "A map that is not a square"). A map without
  `charted` is charted over its `bounds` and builds as before: on the four cities the raster's cells and bytes, the
  props, colliders, filler, outer lots, verge, corner map data and ground heights are identical to the last commit.
  - `MapData.Charted` (`world.charted`, `world.isCharted(x, z)`): inside, the distance to the outline, the edge wall's
    collider boxes; `world.starts`, `ends`, `parts`, `ground` in the world frame; `outerBake(data)`.
  - The 1 m raster is a `PagedRaster` (physics): pages on a 512 m grid fixed to the bake centre, cut to the box at its
    edges, allocated only within 60 m of the outline. Atlanta today: 8.53 MB either way (36 pages); a core with a
    13 km arm 1 km wide (a 3.1 x 15.8 km box): 29.9 MB in 121 of 224 pages instead of 51.3 MB. `groundData()` posts
    the pages.
  - The city kit's edge wall: collider runs 6 m inside the outline with inward face normals (`charted.walls(6)`, the
    cutting's `lineBoxes`) in place of four boxes inside `bounds`; the edge message counts the distance to the outline.
  - The filler ring and the outer lots form a band round a v2 map's outline; the far land is built outside the outer
    box (a box now, not only a centred square).
  - The corner map draws a v2 map's outline and its uncharted land as paper (`Minimap` `fills.paper`, `fills.outline`;
    `getMinimapData().charted`).
  - `test/map-outline.mjs` (in `npm test`), the L-shaped fixture `test/fixtures/map-outline.json`, the viewer
    `/dev/map-outline.html` and its pictures (`node test/browser/map-outline.mjs`).
- What a longer map costs, measured before the maps grow past their squares: `test/fixtures/long-map.mjs` writes a
  synthetic map of one freeway any number of km long (an interchange every 2 to 3 km, buildings along both sides),
  `/dev/long-map.html?km=20` drives it dressed as Atlanta, and `tools/checks/long-map.mjs` (docs/CHECKS.md)
  measures it per length and tier: the load by phase, the heap, the raster, colliders, what goes to the traffic
  worker, the frame standing and driving. First reading, 5 to 20 km: the phone tier's heap grows about 11 MB a km and
  meets its 350 MB at about 24 km, first of everything (about 8 km on a map turned 45 degrees, where the raster and the
  cutting's mask grow with the square of the length); the frame barely moves; the traffic worker gets 0.03 MB a km and
  no raster. Turned 45 degrees, 20 km does not load: the cutting's 1 m mask over the lowered freeway's bounding box
  overflows an array.
- The map builder learns outlines, the first step of growing the maps past their squares (Atlanta first).
  `tools/bake-map.mjs --area area.json` bakes the union of an area's parts (the core box, districts drawn as a ring or
  a circle, corridors a drive width each side of a highway's own centre lines, found by its `ref`) and cuts by that
  outline instead of the box, fetching only the 900 m pieces it touches; `--area area.json --add city.json` stitches
  new parts onto a baked map, its roads, buildings, edits and coordinates left byte for byte, each way the old box cut
  going on from its cut point. The map is `city.json` v2: `charted` (the outline), `parts`, `ends` (every road that
  leaves it, with its heading out, class and name), `starts` and `ground`; a map without `charted` is charted to its
  bounds. `docs/MAP_GUIDE.md` "Shapes"; `test/bake-area.mjs` on a made-up world. A bake without `--area` is the bake
  it was: the four cities' commands give the same `city.json` byte for byte on the same Overpass answers, apart from
  the facilities below. `--bridge-ext` is gone (every city's was `0,0`; a long bridge is now a corridor part), and with
  it the default San Francisco bake's bridge extension.
- Facilities (step F1): every bake keeps what the places are, beside `uses`: a building's `f` (the shops, offices and
  services in it), `pois` (points in no building, no names), `grounds` (a campus's, a hospital's, a stadium's, a
  school's own ground), `stations` and `platforms` (MAP_GUIDE "Facilities").
- The buffers that still grew with a map's box now follow its outline (the plan to grow the maps past their
  squares): a long arm at an angle costs its length, not its box. On the four cities nothing changes: the raster,
  verge (classes, texture, trees, islands), colliders, corner map data, ground heights, the worker's ground query and
  Atlanta's cutting (outline, floor heights, normals) are identical to the last commit, and the 26 bench pictures are
  within perf's limits of their goldens (19 the same picture, Miami's other seven off by the load-to-load noise the
  last commit shows too).
  - The cutting's floor lattice (2 m) and the 1 m mask its outline is traced from are `PagedRaster`s in 128 m pages
    made only where a lowered way writes (`PagedRaster` gains `set`, `rect`, `type`, `init`); the mask's distances are
    worked out over 512 m blocks of those pages with a 42 m margin (exact where they are read), its specks removed by
    a flood that stops at 40 cells. `CutSurface(data, top)` and `sampleLevel(level, x, z, top)` read a lattice point on
    no page as the ground's height.
  - The verge's two sum tables (building and road counts, over the box: 125 MB each on a 20 km straight map) are a
    band of 64 rows that moves down with the queries, the same counts; its land use (woods, rough grass, aprons) covers
    charted land only, so the tree budget goes inside the outline (a map without an outline: as before).
  - The long-map fixture is a v2 map with its strip as the outline, so a turned map shows what still grows with the
    box.
  On the long map (`tools/checks/long-map.mjs`, phone tier, heap after GC; the commit before, same fixture, in
  brackets): turned 45 degrees 195 MB at 5 km (227), 280 at 10 km (398) and 477 at 20 km (did not load), 17 to 20 MB
  a km instead of 34; at 10 km the high-water mark while loading about half (555 MB, 1,157) and the load 4.2 s (6.7).
  Straight, the heap per km is unchanged (about 10.5 MB) and the high-water mark at 20 km a little lower (630 MB, 669),
  but the load takes about 0.3 s (7 %) longer at 20 km (the paged cutting and the third pass of the sum band).
- Logos for Atlanta's invented brands and places (the owner: "The logo should mimic real logos"; asked to choose:
  real-looking, but invented). Before, most brands were one template, a shared icon in a rounded box beside the name in
  a stock font, and 25 shapes served every brand.
  - `samples/atlanta-drive/logos.js`: a recipe per brand (67) and per place without a brand (51), each one idea drawn
    for it: 27 pure wordmarks, 15 symbols with a wordmark, 6 monograms, 6 emblems, 6 scripts and 7 stacked lockups
    among the brands; a brand's mark is its own vector paths, its lettering one system typeface worked on (tracking,
    slant, small caps, two tones, a letter replaced by a shape, cuts, rules, swashes, plates). `names.json` keeps the
    names, colours and sign shapes; a brand's place takes the brand's colours.
  - `tools/logo-draw.mjs` draws a recipe; `tools/sign-atlas.mjs` gives each sign shape the lockup that suits it (side
    by side on a fascia, stacked on a pylon over tenant panels or a fuel brand's prices, the emblem on a disc, the
    mark over the name on a blade) and adds a canopy fascia per fuel brand. The atlas keeps its sizes, 2048 and 1024
    (1,096,635 and 445,841 bytes, the index 20,225; before 1,004,993, 414,076 and 19,905).
  - `src/world/Marks.js` is down to the eleven shapes of the van liveries, which keep their look (a livery brand's
    sign matches its van).
  - The name check also judges logos: the deny list has 98 looks of real chains' logos (kind of business,
    colours, shapes: a red and yellow shell for fuel, a green roundel with a figure for coffee, yellow arches, a red
    bullseye, a red or green cross anywhere); a logo of that business with those colours and those shapes fails. Writing
    the looks sent five of the first drawings back, two of them stopped by the check itself: a purple and amber
    two-tone wordmark (a parcel carrier's), a red disc monogram on a shop (a convenience chain's), a red cluster of
    rounds for an insurer, a green and red script, and a purple inn with a moon, all recoloured or redrawn. The
    looks a logo declares are words its author wrote, so the sheets still need a person's eye. The
    test builds a logo to every look and fails if one gets through.
- Invented names, lettering and marks (world standard section 9; the owner: "avoid direct naming of the brand, but we
  can use some off brand naming"). Real names stay only for geography; companies, universities, hospitals, hotels,
  stadiums and teams get invented ones.
  - `samples/atlanta-drive/names.json`: 78 named places of Atlanta's map (its six landmarks, every building over
    100 m, each campus, hospital, hotel, arena and station), each with a name, a crown's short form, two colours and a
    mark, keyed to its map records like a landmark (names near a point, or a campus area); 67 brand families of its own
    (22 national) plus the 22 van liveries as brands.
  - `src/world/Marks.js`: the 25 plain shapes marks are built from (the liveries' eleven and fourteen more); the
    liveries draw with it. Three livery names the check caught are renamed: Fresh Basket to Green Crate (a grocer's
    name two letters from a real one), Easy Lift to Easy Carry (sounds like a ride-hailing brand), and Crumb Street's
    ring-and-dot mark is now a sun.
  - `tools/checks/names.mjs` (in `npm test`: `test/names.mjs`): every name against `tools/checks/data/deny-names.txt`
    (755 real companies, institutions, teams and venues; the only real brand names in the repository, read by the check
    alone, never shipped) by spelling distance, a changed vowel and sound; the file's ids, colours, marks, references,
    no brand's mark on another's place, a third national, every place matched to map records. The test also makes
    1,382 one-letter, swapped-letter and vowel variants of the denied names and fails if one gets through.
  - `tools/sign-atlas.mjs`: draws a city's words and marks into one sign atlas per tier at build time
    (`samples/public/atlanta/signs/`: 2048 square, 1.0 MB, and 1024, 0.4 MB, KTX2 UASTC with alpha, and the index
    `signs.json`), and `--sheet` writes a picture sheet of every sign for a person to look at. Not placed in the world
    yet. `compress-textures.mjs` exports its encoder for a picture a tool draws (`encodeKtx2`).
  - The landmark sets' "no logos or lettering" wording now says the models stay unlettered and signs come from the
    invented names.
- Deck forks, ramps side by side and the last rough places of rule 1.12 (the owner: "The road is not very flat.
  Sometimes also it looks flat, but it's not very flat."). Before and after, per place:
  - Where a ramp leaves a deck (a fork, three deck pieces at one node) each branch was rounded on its own and ended
    square to itself, so the two pavings lay over each other at two heights: steps of 8.7 cm on the bus terminal's
    ramps in New York (now 1.6), 11.2 cm on Miami's causeway (none), 5.6 cm on Atlanta's Connector (4.1, one place of
    four), 2.3 cm on Lake Shore Drive (none), and two pieces meeting on a gentle bend stepped up to 4.1 cm (Atlanta 3,
    Miami 2, Chicago 1: none now). The fork's trunk (the two pieces that run on most nearly straight) is now rounded
    as one chain and mitred to each other, as are two pieces that turn under 45 degrees; the other branch starts on the
    trunk's mitre line and, where its paving overlaps the trunk's and it runs within 45 degrees of it, lies at the
    trunk's height at each station, its cross-sections square to the trunk (`RoadNetwork.solveBridges`, `easeChains`,
    `prep`).
  - Not fixed: Chicago's Taylor Street, where the street's deck turns 78 degrees into a narrower service deck, keeps its
    33.8 cm step and 7.7 %. Mitred, their surfaces met (2.3 cm), but the wider deck's end stood open beside the
    narrower one and its outer wedge twisted on the 7 % grade (`test/deck-barriers.mjs` failed), so a sharper turn
    keeps square ends.
  - Lake Shore Drive's exit to Randolph: 35 to 6.5 m/s2 on the drive. A merge's lane was read with an exact test at
    its ends, so a lane ending on a vertex flipped with the world's offset: the page (offset at the spawn) had a
    wedge-shaped hole in the deck that Node did not (`profileAt` compares within a micrometre).
  - Atlanta's cutting: two ramps whose pavings overlap were tied to one height sample by sample, however far apart
    along, so one ran deeper beside the other than its grade allowed (6.1 cm). The tie between them is now as long as
    the way along the ramp: steps over 1 cm 17 to 13 (worst 4.7 cm), changes of grade over 5 % 18 to 12;
    `test/road-smoothness.mjs` fails the cutting over 5 cm (was 7). Williams Street's gore keeps its 9.4 % (under
    10 %): it sits on the main line's 6 % descent and the ramp turns to its 8 % climb at the nose, so rounding it
    further means moving where the street crosses.
  - New York's Park Avenue (rule 0, `map-edits.json`): its centre lanes stay on the ground from 40th to 41st Street
    and end at a junction there; no viaduct. On the game's flat ground its 6.2 m climb in 58 m needs at least 11.7 %
    (rule 2.1b: 10 %) and it only led to the map's edge; the real one works because the ground falls toward Grand
    Central, which the map does not hold. Chicago's West Kinzie Street stays on the ground to the map's west edge (it
    started up its river bridge 8 m before the edge, the bridge past it). Park Avenue's 7.4 % and 6.9 % changes of
    grade and 1.1 cm steps and Kinzie's 5.6 % are gone; the routes `park-centre-north`, `park-centre-south` and
    `41st-across-park` replace the viaduct's.
  - A deck's barrier no longer stands on another road's paving at its height: a fork's inner edge ran 0.6 m into the
    other branch for 2 m from the point their edges share (`barrierRuns`; New York 17 colliders fewer, Miami 14,
    Atlanta 4, Chicago 1).
  - Night New York's kerb piles read the street, not a deck over it: a pile of bags stood on the bus terminal's ramp,
    and the car placed at `pabt-deck`'s start rested on its collider (216 m/s2 standing still). A sidewalk planter's
    collider is sliced along the street like the kit's turned pieces (`pieceColliders`): one box round a planter on a
    diagonal street reached 0.27 m into Park Avenue's tunnel road once the Park edit moved the placements.
  - The test's list of known places went from 43 to 23; every route of the four cities DRIVES.
- Miami's desktop heap after load is back from 760 to 295 MB (272 MB without the building kit; budget 600). The
  object that told the kit whether a tile showed its near version was a closure made inside the callback that took a
  building worker's result, so through its scope it kept that whole result alive with the tile's plan: every tile's
  near, far and L1 vertex buffers, 448 MB that the GPU already had (a heap snapshot: 616 MB of array buffers, 133 MB
  without the kit). `BuildingKit.add(key, plan, lod, far)` now also takes the Object3D of a city's own near version
  as `lod` (the plan draws while it is visible), and Miami passes the tile's near mesh. Atlanta, Chicago and New York
  pass their cells' `THREE.LOD` and kept nothing of the kind, but their plans held up to twice their placements
  (`KitPlan` doubles its array as it grows; New York's 164 plans held 59 MB for 40): `add` cuts a plan's array to its
  placements. Desktop heap at the bench size: New York 424 to 404 MB, Atlanta 378 to 374, Chicago 382 to 377. Same
  pieces, levels, draw calls and triangles; the bench poses' pictures are identical in the three cities, and Miami's
  differ from before by what two loads of the old code differ by (mean 0.01 of 255).
- The rough spots rule 1.12 left: Atlanta's cutting floor and Lake Shore Drive's exit to Randolph. In the cutting steps
  over 1 cm went from 53 to 17 (the worst 216 cm to 6.1 cm) and changes of grade over 5 % from 70 to 18 (138 % to
  9.4 %); `test/road-smoothness.mjs` now fails the cutting over 7 cm or 10 % (it was not judged). On the drives
  the largest jolt in Atlanta fell from 178 to 54 m/s2 (John Wesley Dobbs's exit 178 to 8, Irwin Street's on-ramp 142
  to 5, MLK's 71 to 3; the wheels bottomed at most 4 times on a route, was 21), on Lake Shore Drive's exit to Randolph
  from 265 to 35 and on Miami's flyover from 325 to 13; all 83 routes of the four cities still clean. The causes (`Cutting.js`, `MapWorld.getGroundHeight`, rule 2.1c):
  - A lowered way's outline was cut from its centre line's rectangles: a bend's outer wedge left slivers of street
    level inside the floor, the 2 m floor lattice read the nearest centre line of any way, and a way's end that a road
    goes on from at the ground still ran open past it. The outline and the floor now follow each piece's mitred slab,
    a floor cell takes the way whose paving it lies in (the main line over a ramp), and only an end nothing goes on
    from runs open.
  - A wall moved in off a street beside the cutting moved in even when no move cleared it (a street across the
    cutting), standing in the lanes; it moves in now only where that clears it. A service road the map runs 230 m along
    the southbound Connector's shoulder at North Avenue is not built (`map-edits.json`): the wall stepped round it.
  - The floor's grades met at kinks, up to 14 % at the ramps' feet (the wheels bottomed 10 to 19 times). Each chain
    (the main line through its splits, a ramp from its gore to its street) is rounded by a 20 m vertical curve
    (`CUT.curve`), held where a street meets it, at its gore, beside another ramp's paving and at a mouth at street
    level, never steeper than its grade (a ramp stays up past its curve, as a real one does).
  - Freeway paving past its way's end lifted a street deck over a lowered piece that does not go there (Leonard Tate
    Street, `RoadNetwork` deck lift).
  - Lake Shore Drive's barrier where the exit lane opens stands 0.2 to 0.3 m outside the deck's drawn quad, and that
    strip read the ground 8 m below (265 m/s2 on `lsd-sb-off-randolph`). A deck is read beside its quad out to its
    barrier (`DECK_EDGE`, 0.5 m) where no other deck is drawn at about its height.
- Chicago's LaSalle Street Station reads as one (rule 2.1d, `RailDecks.js`). Three things the steel decks left:
  - The concourse past the buffer stops was a roof 2.5 m over the street, in front of the platforms' roofs 6.3 m
    higher. A roof just past a terminus's buffer stops (6 m) is now its head house, as the real concourse is at track
    level: a station building from the ground to the platforms' roof line, 9.75 m (`railPlan.heads`).
  - South of Polk Street the station's crossover ladder stayed 6.3 m up to 280 m past Polk, its exits came down
    apart (nine pairs of tracks side by side up to 3 m different in height) and one span was 71 m with no ground for
    a pier. The cause: the no-sag rule found the highest point past a raised stretch's end by flooding the track
    graph both ways at every switch, so the ladder led round to the Polk bridge behind it. It now follows the way a
    train runs on, never back through a switch's other branch. And a terminus's throat lies level across (a track
    stands at least at a raised track of its kind beside it, 1 to 8 m apart), so the tracks come down together: level
    at 5.5 m while the alley beside them lies under the west deck's edge, then down at 3.5 % to the ground 210 m
    before the Roosevelt Road bridge. The real map agrees: the tracks between Polk and Roosevelt carry no bridge tag,
    and 9th and 10th Streets end at the alley (no level crossing).
  - 4.3 of 25.3 km raised (was 4.7), no span over 48 m, no raised tracks side by side at different heights; Chicago's
    map 12 thousand triangles fewer (1.668 to 1.656 million) and 952 fewer colliders, the same meshes. Atlanta is
    unchanged: the same heights on all 82 tracks (it has no terminus on a viaduct), no head house.
- Roads are as flat as they are drawn (docs/WORLD_STANDARD.md rule 1.12, new; rule 2.4's vertical curves). The
  owner's report: "The road is not very flat. Sometimes also it looks flat, but it's not very flat." Walking both wheel
  tracks of every lane every 0.5 m as the car's physics reads them, on into the next road where a lane runs on, places
  with a step over 1 cm went, before and after: New York 14 to 4, Atlanta 221 to 64 (outside its cutting 162 to 11),
  Chicago 261 to 12, Miami 151 to 6; places where the grade changes over 5 % in a car length (4.5 m): New York 10 to 7,
  Atlanta 85 to 71 (outside its cutting 15 to 1), Chicago 131 to 2, Miami 15 to 1. The steepest change of grade fell
  from 12 % to 7.4 % in New York (Park Avenue), to 7.7 % in Chicago (two decks drawn over each other) and from 12.5 %
  to 5 % in Miami. On the scripted drives the largest jolt on Atlanta's Connector deck fell from 26.7 to under
  7.4 m/s2, and Peachtree Street's from 11.8 to 0. What is left is listed by reason in the new check (two decks drawn
  over each other where a ramp leaves or two pieces meet on a bend, kinks where three deck pieces meet, climbs rounded
  only part of the way, a lower deck's barrier in Lake Shore Drive's lanes) and Atlanta's cutting, printed and not
  judged. The causes:
  - A deck was read at its centre line's height held level past each vertex: at a crest the top stood 0.6 m on at its
    height, a step of the grade times 0.6 m in every lane (3.6 cm at 6 %, 5.6 cm on Park Avenue). A wheel now reads a
    deck from its own drawn triangles (`deckTop`; the deck hash keeps each piece's quad, `q`), and a bend's outer
    wedge is part of its deck (it was a hole down to the slab).
  - A deck's straight grades met at kinks (a foot, a top, a crest over a crossing): Chicago's street bridges and Miami's
    ramps changed grade by 12 % at once. Each chain of deck pieces is now rounded by a vertical curve
    (`easeProfile`, `src/world/DeckProfile.js`; `BRIDGE.ease`), the longest chain first, measured along the deck drawn,
    pinned where it is held, where a street meets it on the ground or where it meets a chain already rounded, level onto
    the ground past an end on the ground, and never lower than what passes under it; where rounding in full would climb
    too steep it is rounded part of the way, along the whole chain or only where it must, whichever kinks less.
  - Miami's flyover landed on the ground between its two bridges, down at 6 % and up at 7 % from one point (12.5 %, the
    car bottomed 11 times): a deck on the ground where no street meets it is rounded over now.
  - A deck drawn on the ground read the sidewalk's lift under it (Miami's ramp: 12 cm); a grounded deck node and a
    ramp-foot zone stood up to 0.25 m off their street (a 20 cm step at a zone's end in Chicago), and a zone spanning
    Atlanta's cutting read 2 cm above the same zone off it (a 2 cm step on Peachtree, Courtland and four more streets
    over the Connector): grounded nodes lie on their street and a zone reads at the street's height.
- `tools/road-smoothness.mjs` (any `city.json`) and `test/road-smoothness.mjs` (the four cities, in `npm test` and as
  `map:check`'s `smooth` gate) hold rule 1.12; on the code before this change the test failed in all four cities. The
  scripted drives (`tools/checks/drive.mjs`) report each route's `ride`: the largest jolt and pitch rate, with where, and
  the steps a wheel ran out of travel. The largest left were there before and are not the rule's yet: Atlanta's cutting
  floor at its ramps' feet (50 to 177 m/s2) and Lake Shore Drive's southbound exit to Randolph in Chicago (265 m/s2).
- The four cities' HUDs show players what a shipped driving game shows. The frame-rate readout ("43 fps") beside the
  compass of Atlanta, Chicago and New York is gone; developers get it back with `?profile` (the flag that already
  dumps the profiler's table, `?profile=<s>`; F3's overlay is unchanged). The street lines are larger: the cross street
  and compass line 9 to 11 px, the street 13 to 14 px, and on touch screens the street panel is drawn 1.25 times larger
  and 10 px further from the RST button. On a 740x360 phone held sideways the cross street measured 7.2 px and now
  11 px (the street 10.4 to 14 px); on a 1920x1080 desktop 10.8 to 13.2 px (13.75 px on a 3440x1440 display, where
  the HUD's scale stops at 1.25). Miami: its phone speedometer is drawn 0.52 of its size, not 0.36, and moved left of RST, without
  the "RPM x1000" caption; its unit and gear read 11.4 px (were 4 and 7.9), its street and "Miami Beach" 12 and 11.2 px
  (were 10.4 and 7.2); on the desktop the gauge's "RPM x1000" and "KM/H" go from 6.7 and 7.4 to 10.1 px. Nothing
  overlaps the touch controls at 740x360 with a notch's insets.
- Miami's buildings take the building kit on the desktop. Its own buildings (`buildings.js`, massing off) place the
  kit's Miami pieces with their near version: the deco eyebrows over windows and in bands (a half-round nose, a drip
  groove, capped ends; a corner piece where two banded walls meet square) in the wall's colour a shade darker, rounded
  deco balconies with speed lines on the middle bays of deco flats with French doors behind, breeze-block screens on
  the MiMo stair walls (over a dark stair) and at the ends of their full-length balconies, and rounded corner
  balconies round the square corners of their ribbon-window faces. A tile's pieces draw while the tile shows its near
  version, at any distance (`BuildingKit.add`'s new `far`, `Infinity` here: past `KIT_FAR` a piece keeps its last
  level), so they hand over with Miami's own near and far shells. Phones keep Miami's own (no kit download). Bench
  views on the desktop: chase 224 to 229 draw calls and 1.68 to 1.82 M triangles, strip 245 to 252 and 1.76 to
  1.90 M, beach 142 to 146 and 0.70 to 0.77 M, car 207 to 212 and 1.51 to 1.66 M (23 k kit instances, 163 k
  triangles); phones unchanged. Atlanta, Chicago and New York place exactly what they did. The kit's `mia-eyebrow`
  gains end caps and its near nose and drip (near 48 triangles, mid 16), `mia-eyebrow-corner` the near profile.
- The wall kit casts its shadow into the cutting again. The statement that turned it on had slipped into a comment,
  so since the kit replaced the plain walls nothing cast the walls' shade. The opaque mesh and its near sections cast
  from the face and the near level (`shadowMaterial` leaves the far level out); the cards cast none. Its cost at
  Atlanta's bench views: on the desktop 1 to 6 draw calls, 38 to 47 k triangles and 0.05 to 0.11 ms (15.2 ms at the
  most, of 20); on phones 1 call, 37 to 39 k triangles and 0.05 to 0.06 ms (3.1 ms at the most, of 5). The Atlanta
  figures in the two entries below include it.
- Trees cast only into the shadow maps they can reach. Each species' near set is ordered by how close across the sun
  a crown comes to the camera, and each shadow map draws only the prefix that can reach its box (`shadowCount`): the
  desktop's near cascade, 120 m wide, drew the trees of an 800 m disc. With the hero level (Atlanta) the near set
  reaches 20 m past the trees' fade, not 35, as it is redone every 10 m. Atlanta's `piedmont-driver` view (the rail
  work's picture set, at 1280x800) 3.57 to 3.12 M triangles (the desktop limit is 3.5 M), `washington-driver` 3.45 to
  2.86 M, with the kerbs' change below; both pictures are the same to the pixel.
- Far kerbs are no longer drawn. The sidewalks' kerb faces, arrises, back faces and corner faces and the car parks'
  wheel stops (`SolidBuf.detail`, kept as triangle class 1 of the sidewalks / structures tiles) are drawn only on the
  tiles within 160 m x MapWorld `reach` of the camera (`detailWithin` in MeshChunker.js), in the view and the shadow
  maps; farther, a 0.17 m kerb face is two thirds of a pixel or less. They were most of the phone tier's concrete, 90 %
  of it over 400 m away. With the trees' change above, the mobile bench views (1280x720): Atlanta downtown 1.31 to
  1.15 M triangles, merge 1.36 to 1.09 M, skyline 1.19 to 0.93 M (the limit is 1.3 M); Chicago 1.15-1.27 M to
  1.08-1.18 M; New York 0.83-0.91 M to 0.80-0.87 M; Miami 0.47-0.93 M to 0.43-0.87 M. The desktop bench views
  (2268x1473): Atlanta 2.67-2.98 M to 2.08-2.40 M, Chicago 2.18-2.25 M to 2.00-2.13 M, New York 0.4 to 0.5 % fewer,
  Miami 1.4 to 4.9 % fewer. Draw calls are the same but for the wall kit's; the 13 mobile pictures differ in at most
  0.03 % of their pixels.
- Chicago and Miami dress their streets with the Blender street kit too (the desktop tier; `?nostreetkit` leaves it
  out), each in its own look: `LOOKS` in `world/StreetKit.js` (`streetLook(city)`; `loadStreetKit(base, city)`
  repaints the poles and signal heads as it parses the kit, the baked wear kept, so the look costs nothing to draw; no
  new models). Chicago: dark lamp and signal poles with black heads, the signals on the corner poles (no mast arm over
  the street) with a second head facing the far side, no wooden utility poles, black and blue carts, iron lot fences
  and tree guards, concrete planters down the median between a one-way pair, an iron railing where a street's walk
  meets the river. Miami: pale poles under the cobra heads and mast arms, yellow signal heads, pastel benches in six
  colours, coral-stone lot walls, a concrete ring round a sidewalk tree where the walk is 3 m or wider.
  `test/street-kit.mjs` runs on all four cities and checks each city's own pieces and paint. At the desktop bench
  views (2268x1473) Chicago draws 225 to 297 calls and 2.18 to 2.25 M triangles (before: 227 to 300, 2.17 to 2.25 M),
  Miami 142 to 245 calls as before and 0.74 to 1.81 M triangles (before: 0.76 to 1.84 M).
- The four city games fit a phone held sideways. Checked at 667x375, 740x360, 844x390 and 932x430 with touch and a
  notched phone's safe-area insets emulated; before, at every size:
  - The start card hid Play below the fold (Atlanta, New York, Miami) and the pause card was a 780 px column in a
    356 px card. On a phone held sideways (landscape, at most 500 px tall) `GameShell`'s cards now have two columns:
    the title and Play or Resume on the left, the car cards and settings on the right (the settings scroll by
    themselves). Any card element of class `ui-shell-side` goes right. The pause card's car cards drop their blurbs
    there.
  - The HUD was drawn at 0.45 of its size: street names at 4 to 6 px, Miami's gauge labels at 2.6 px. `UILayer` no
    longer scales below `autoScale.touchMin` (0.8) on a touch-first screen; the street names are 10 px, the smallest
    text 7.2 px. The speed on touch is 1.4 times larger, Miami's own phone scale is gone.
  - On a notched phone the corner map sat under the notch, GAS and RST under the other side, and the street name under
    the pause button. HUD corners (theme `ui-tl` and the others) keep to the safe-area insets, the shell's cards and
    the street panels too, and `VehicleInput` takes `touchOptions` (as `CharacterInput`): the cities pass
    `{ safeArea: true }`.
  - RST sat 9 px above GAS at 740x360. It moves up under the pause button (68 px from GAS at 844x390, 38 px at
    740x360 with a home indicator, 39 px below pause) and grows from 42 to 46 px.
  - Miami's "?" button lay on the stick and was 42 px; it is gone with its touch help rows (the pause card has the
    help line), and so is Miami's own turn-your-phone notice, which the shell's replaced. The pause card's switches,
    slider, car cards and "Change city" are 44 px targets on touch.
  - `GameShell({ landscape: true })` also asks for fullscreen and a landscape lock in the start and Resume taps where
    the browser has them (Android Chrome: the address bar stops taking the screen; iPhone Safari has neither).
  - `GameShell({ soundNote })`: "This game has sound" on the loading screen and under Play in the four cities, an open
    item from the owner (so a player can turn the volume down first).
  - The city picker shows the four cities in one row on a phone held sideways.
  `test/browser/shell.mjs` part 7 checks Atlanta at the four sizes: no overlap, nothing in the insets, 44 px buttons,
  RST 30 px or more from GAS and pause, HUD text 7 px or more, Play and Resume without scrolling, the sound line, the
  fullscreen and lock calls. Desktop cards are unchanged.
- On a phone held upright the four city games ask to be turned sideways: `GameShell({ landscape: true })` puts a
  "turn your phone sideways" notice over everything (the loading screen too), pauses play under it and resumes once
  the phone is turned; a game the player paused stays paused. `test/browser/shell.mjs` checks it (part 6).
- The four city games have one camera, the chase view: the camera switch is gone (the CAM touch button, the C key,
  the gamepad's Y and the help line), because the owner found it caused trouble. RST moves into CAM's corner. The
  engine's `VehicleInput` keeps its `toggleCamera` action for other games.
- On phones the page no longer zooms by accident while driving: iPhone Safari ignores `user-scalable=no`, so the first
  shown `TouchControls` cancels its pinch and same-spot double-tap zoom.
- Driving no longer hitches: on the 60 s route drive no frame is over 50 ms in any of the four cities at 1920x1080 or
  3440x1440, and no program is linked in play; `played-frame` passes in all four (longest 37, 33, 33, 28 ms for
  New York, Miami, Chicago, Atlanta; it failed New York at 108 ms and Chicago at 73 ms). Route longest at 1080p, before
  and after: Atlanta 36-63 to 36 ms, Chicago 37-38 to 34, New York 25-26 to 22, Miami 22-32 to 30; at 3440x1440
  Atlanta 97-98 to 30, Chicago 78-99 to 43, Miami 41-43 to 41, New York 31 to 30. Tick p99 at 1080p 15.0 to 13.7 ms
  in the slowest city (New York); Miami's rose from 6.2 to 7.8 (its tile builds now share frames). The causes:
  - The building kit re-sent every instance buffer (3-7 MB) in one frame every 0.25 s or 4 m, into buffers the GPU
    was still drawing from, each upload waiting 10-30 ms (New York: 79-108 ms frames). `BuildingKit` keeps two sets of
    instance buffers per mesh, writes a choice into the one not drawn, sends only the instances that changed,
    `KIT_UPLOAD` (1 MB) a frame, and switches every mesh in the frame its last bytes go; all its meshes are made with
    the kit. What is drawn once a choice has arrived is the old kit's, instance for instance (600 choices, none differ).
  - A mesh first seen in play (after a reset, round a corner) uploaded its buffers there on a busy GPU (Chicago's
    rails: 99 ms at 3440x1440), and a caster first casting linked its shadow program (Atlanta's building kit: 34 ms at
    1080p, 67 ms at 3440x1440). `engine.warmUp()` now draws every mesh, line and points object of each scene pass's
    scene, hidden ones too, once with no instances into a 1x1 viewport of each of its targets and every shadow map
    (ENGINE.md "Start-up"): buffers, textures, pipelines and shadow programs are made under the loading screen. Each
    draws as a new object of its class: drawn as `Object.create(object)`, every object got a V8 map of its own and
    three's render submission was 1.2-2 ms slower in every frame after.
  - The wall kit filled a near section into a reserved range of its BatchedMesh's buffers, at the reserved size, while
    the GPU drew from them (Atlanta at 3440x1440: 86 ms); each near slot is a pair of meshes with buffers of their own.
    Pictures from the driver's seat (three in Atlanta, two in Chicago) are unchanged but for 0.008 % and 0.002 % of
    two Atlanta freeway views: single pixels on the near wall panels' ribs, now drawn by the plain mesh program.
  - Miami built a near (L2) building tile in one frame (13-27 ms); it builds `L2_MS` (4 ms) a frame now, and the pond
    and bay programs of the other refraction state compile in the warm-up (the dress's `warm` state), not at the line.
- `played-frame --route` reports `>50` (frames over 50 ms, `over50`) and `missed30 %` (intervals over 41.7 ms: a tick
  of the 30 cap missed, `missed30Pct`); metric/metrics.json's route_hitches and route_wide_missed_pct read them.
- Atlanta's railways cross on bridges (docs/WORLD_STANDARD.md rule 2.1d, `src/world/RailDecks.js`, MapWorld
  `roads: { rail: true }`). A track's bridge piece used to be left out, so six freight tracks stopped at a 116 to 119 m
  gap over the Downtown Connector, two at 23 m gaps over Piedmont Avenue and two at 25 m gaps over Jesse Hill Jr Drive,
  and seven tracks crossed North Avenue NW, Hill Street and Grant Street at grade where the map has those streets
  passing under them. Each track now rides a deck where the map puts it over something (a road, the cutting, water, a
  lower track), clear of it by the standard's clear height plus its depth, climbing at 3.5 % and holding its level to
  a portal or the map's edge: a railway's slab between plate girders on wall piers, MARTA's box girder with parapets
  on columns and caps, piers only on free ground, low sides down to the ground as walls. The bake keeps metro track
  outside tunnels and marks a track above the ground (`ly`) and an end where it goes under (`pt`); Atlanta's map was
  re-baked with `--update` (94 tracks, 21 bridge pieces, 24 portal ends), which brought in MARTA's East line on its
  697 m and 842 m bridge pieces and its West and South lines at grade. Two portal blocks stand where the raised tracks
  go under at Washington Street; MARTA's South line runs into Garnett station with none. `test/rail-crossings.mjs`
  (map:check gate `rail`, in `npm test`) lists every gap in a track with its length and what it crosses, a track on
  the ground where the map puts it over, a rail deck or road deck under its clear height and a deck collider over a
  carriageway under it; Atlanta's six new drive
  routes pass under the crossings. Triangles in the views near the tracks rise by 17 to 44 thousand (desktop size), draw
  calls by up to 3.
- Chicago's railways cross on steel bridges (rule 2.1d, `CHI_ROADS.rail: 'steel'`). The tracks out of LaSalle Street
  Station stopped at eight 127 to 128 m gaps over West Harrison Street and ten 19 m gaps over West Polk Street, where the
  map has the streets passing under them. They now ride decks 6.3 m over the ground from the buffer stops to past Polk
  and come down at 3.5 % before the Roosevelt Road bridge over them: 4.7 of Chicago's 25.3 km of mapped track raised,
  over 18 roads. The look (MapWorld `roads.rail: 'steel'`, RoadNetwork `railDecks`): black steel through girders with
  a stiffener every 1.8 m, on a steel floor on cross beams every 2.4 m, older concrete piers; Atlanta keeps its
  concrete. Two generic changes in `RailDecks.js`: a raised track holds its level to any dead end it reaches still in
  the air (a terminus on its viaduct; before, only to a portal or the map's edge, so the station's tracks dropped to
  the ground at the buffer stops), and a canopy (a raised roof, the map's `mh`) over or beside a raised track rides its
  deck (five of the station's platform canopies). Atlanta is unchanged: the same heights on all 82 of its tracks, no
  canopy lifted. No re-bake: Chicago's `rail` holds only surface rail, and a re-bake would bring in 74 pieces of the L
  that `el.js` already draws. `test/rail-crossings.mjs` judges Chicago too (0 gaps on its 8 lines), and
  `test/world-bridges.mjs` and `test/roadside.mjs` build Chicago with the decks; three new drive routes run under them
  (Harrison, Polk, Financial Place beside the tracks), and all 22 of Chicago's routes are clean. The bench views are
  far from the station: desktop up to 10 thousand more triangles and 2 more draw calls, mobile within 6 thousand
  triangles and the same draw calls.
- The city ground is drawn again under the engine desktop tier's shadows ('pcss', three cascades). With the verge's
  three photos (freeway exits) and clustered lights its material bound 12 texture units of its own, and 'pcss' at
  three cascades binds 6 more, past the 16 a fragment shader has: the program failed to link, the ground was skipped
  and `useProgram` raised GL error 0x502 (feature-matrix's 'desktop tier' and 'pcss x3' rows; the city demos draw
  'fast' or 'pcf' at two cascades and were not touched). `Shore.js` now reads its three land photos from one array
  texture (10 units); both rows pass (0.83 and 0.40 changed against their references).
- A lit traffic signal lens shows at every distance. Past the street kit's mid level (about 177 m) the far signal
  housing stood in front of the lens and hid it, and under TAA a lens smaller than a pixel faded out. `Props.js` moves
  the lens 0.25 m forward there, draws it with a polygon offset and keeps it at least 2 pixels across. From a
  driver's seat in front of 16 lit heads, the heads whose lens shows at 230 m and 330 m: Atlanta at night 0 and 0
  before, 13 and 13 now; Atlanta by day 2 and 1, now 13 and 13; New York at night and by day 0 and 0, now 16 and 14
  (the heads still missed are missed with the kit hidden too: something else in the way, or out of sight).
- feature-matrix's bloom rows ('bloom' and 'bloom off') look at a street lamp head: night New York's new `glow` view
  (?lookposes=1) stands 12 m short of the lamp head nearest ahead of the sidewalk view. The sidewalk view held one
  light over the bloom threshold, an open shop under an arcade, until the building-read pass closed that shop, and
  'bloom off' measured nothing (0.0075 where it needs 0.02); a lamp head is in every map, and 'bloom off' now
  changes the picture by 0.31 (full run).
- `MapWorld` vegetation takes `leafTint` (a species' leaf colour and amount, near models and impostors alike), and
  Miami tints its broadleaf (`round`) trees a deep, muted green. Since the road-flicker fix moved the street trees,
  round trees stand in smoke's `strip` view and their yellow-green leaves read lime under the dusk light: lime 6.6
  (desktop) and 7.0 (phone) of the picture where the look gate allows 4 off the palette; now 1.1 and under 1.
- Night New York's `sidewalk` bench view picks a shop with no street tree on its line of sight. After the map
  rebake moved the shop fronts, a street tree stood in front of the camera and on the phone tier its crown filled the
  frame: 55 % of the picture under 40 (smoke allows 10 to 51), now 45 %. The phone tier's view moved (the desktop
  tier's shop has no tree in the way and keeps its view), so the perf bench's phone sidewalk numbers move with it.
- A car park's hedge, low wall or fence along a street edge stands just outside the lot's outline (its lot side 0.1 m
  out; behind the kerb where the outline runs into the street, standard 1.11) and keeps out of every bay that counts
  (`StreetKit.js`: a module run's faces stay out of the bays, which also covers two car parks mapped over each other).
  It stood 0.35 m inside the outline while the bays are laid out up to it: in Atlanta 74 of 1,759 edge modules reached
  more than 0.1 m into a bay (up to 1.34 m, a low wall of one car park in the bays of the one mapped over it), in
  Chicago with the kit on 3 of 1,118; now none (1,611 and 1,091 modules: lot entrances, crossings and furniture on the
  sidewalk behind the outline leave more gaps). `test/street-kit.mjs` checks it in all four cities (Chicago and Miami
  with the kit on). docs/WORLD_STANDARD.md rule 7.8.
- The street kit's levels are drawn as built: `StreetKit.js` no longer scales a mid or far level's colours per material
  to the near level's mean, now that the kit's build matches the levels' seen colours (`levels.py`). With the scaling
  the mid level read 0.994 to 1.019 of the near level's brightness (a signal head and an A-frame, two each in Atlanta
  and night New York, the same view with the level forced), without it 0.991 to 1.002; the far signal head keeps its
  ochre backplate either way (darker and greyer with the scaling).
- Street furniture stays off the carriageway (docs/WORLD_STANDARD.md section 1 rule 11): no collider of a pole, bin,
  shelter, hedge or wall reaches 0.2 m into a street. Placement looked at the 1 m raster at a piece's middle, so near
  a junction, a bend or a car park drawn into the street pieces stood in the lane: Atlanta had 23 boxes 0.25 m or more
  in (14 of them car-park walls and hedges, a mailbox 3.3 m into Peters Street; 9 more with the kit off, lamps on the
  Downtown Connector among them), New York 18 (17 bollards, one 2.75 m into 6th Avenue), Chicago 14 (acorn lamps
  1.3 m into Lake Shore Drive), Miami 5; now none. `Props.intoRoad` measures from the centre line, round the outside
  of a bend and square at a street's ends where its ribbon stops (a round end over the next piece's walk made two
  Atlanta bus shelters and one in New York look 0.8 to 1.7 m in; they stand behind the kerb), and `Props.offRoad`
  checks a piece's boxes along its whole length: `spot`, the kit's pieces and runs, kerb lamps, signal poles, bus
  shelters. A car park's hedge, wall or fence sets back behind the kerb where the lot's outline runs into the street.
  `test/street-kit.mjs` checks all four cities (Atlanta with the kit off too).
- A lot light past a layout's outer head that fell in the next layout's bays (17 of Atlanta's 321 more than 0.05 m
  in, up to 0.27 m) stands on its own layout's head line at a bay corner instead, and one more than 0.05 m into a bay
  is never placed (it was 0.3 m); Atlanta's car parks have 381 lot lights, the ones that were left out now on the head
  line. `test/street-kit.mjs` builds its cities as the pages do (verge, car parks in bays) and checks it.
- Night New York's bench views no longer flicker standing still past `test/browser/flicker.mjs`'s budgets (avenue
  failed at every render scale, square at all three by 0.01 to 0.03 of mean second difference). Two causes, each
  found by turning one thing off:
  - Ambient occlusion was laid on the resolved frame, computed from this frame's jittered depth, so it alternated with
    the jitter at every silhouette (leaves, kerbs, poles). PostFX's new `taa.ao` applies it inside the TAA resolve to
    every current-frame tap, with the final pass's rules, and the final pass skips its own; the city demos' desktop
    tier turns it on. Scale 1: avenue 0.391 / 43.2 flashes per 10 000 pixels -> 0.318 / 33.0, square 0.374 / 46.5
    -> 0.319 / 40.9 (AO off entirely: 0.320 / 34.3, 0.315 / 40.4).
  - The building kit's window units (and frontage bays) met the engine's at 50 m, measured flat. On a wall seen
    nearly edge-on inside 50 m the kit's jambs and reveals cut the engine's lit pane into slits under a pixel that
    flashed with the jitter (`?nobuildingkit`: avenue 0.251 / 24.2). Both sides now measure the distance
    foreshortened, over the cosine between the view and the wall (`BuildingKit.update`, `Buildings.js` `KIT_HIDE`),
    so such a wall shows the engine's band-limited unit; fewer kit instances, no new work per frame. Avenue 0.318 /
    33.0 -> 0.253 / 24.2. Converged stills change only on walls seen edge-on: their panes read as the engine draws
    them farther off (night New York's lit panes whole instead of in slits; Chicago's and Atlanta's lose the kit's
    light frames and shop-bay depth there).
  flicker.mjs, scales 1 / 0.87 / 0.75, before -> after: avenue 0.391 / 43.2, 0.397 / 46.0, 0.387 / 43.1 -> 0.253 /
  24.2, 0.248 / 24.8, 0.230 / 25.0; square 0.374 / 46.5, 0.371 / 47.0, 0.367 / 50.2 -> 0.318 / 40.6, 0.304 / 41.3,
  0.293 / 41.7; sidewalk 0.297 / 26.3, 0.280 / 27.3, 0.280 / 32.5 -> 0.251 / 23.7, 0.226 / 23.4, 0.216 / 27.8.
  flicker-move (moving): Atlanta drive 0.776 / 33.7 -> 0.700 / 24.6, turn 0.622 / 24.3 -> 0.589 / 20.2; New York
  drive 0.504 / 24.6 -> 0.459 / 20.9, turn 0.627 / 16.5 -> 0.623 / 16.1.
- Swaying leaves no longer flicker under TAA. The trees' wind (sway and flutter) moved every leaf in the vertex shader
  but was left out of the G-buffer velocity, so TAA looked for each leaf's history where the camera alone would have
  put it, found other pixels there and threw the history away every frame. The wind now writes its motion since the
  last frame drawn (`VegMaterials.js`, `uTimePrev` rolled once per G-buffer pass in `Vegetation.js`): no per-tree
  work, no draws or triangles. `flicker-move` (fixed as below), Atlanta's downtown drive: 0.822 mean second
  difference and 40.9 flashes per 10 000 pixels before, 0.776 / 33.7 after (the leaves with no wind at all: 0.878
  / 35.6, the fix 0.880 / 36.1, the old code 0.926 / 43.3, measured before the ring fix: the sway no longer adds
  flicker). Stills are unchanged (converged frames identical to the pixel).
- `test/browser/flicker-move.mjs` measured swaying leaves as flicker: its reference pass restarted the world clock at
  the time before `live.begin` set it to the pose's, so the two passes saw the wind 0.75 s apart. It now reads the
  time after `live.begin`. It also re-picks the detailed-car rings round the moving camera (`Traffic.refreshHD`), as
  play does, so a parked car is no longer drawn at two levels at once; and `--query=...` adds to the page's URL (as
  `nobuildingkit`). With both fixes, b2bfbbc / dd52246 read: Atlanta drive 0.626 / 0.822, turn 0.604 / 0.619;
  New York drive 0.511 / 0.509, turn 0.408 / 0.627 (the merger read 0.810 / 1.246 and 0.600 / 0.664 for the two
  drives). New York's turn rose because its `square` pose moved to another corner (the pose search reads the
  colliders and signs the map wave changed), not with the building kit (`?nobuildingkit` 0.630).
- A street piece turned off the axes no longer has a collider out in the street. Its collider was one axis-aligned box
  round the turned footprint: New York's subway stair (2.3 x 5.7 m), turned 30 degrees with Manhattan's grid, got a
  4.9 x 6.1 m box whose corner stood 1.9 m into the Park Avenue Tunnel road's 4.5 m carriageway, and the
  park-viaduct-north drive hit it at (659, 645) every time once the wider sidewalks (rule 1.9) gave the stair room
  there. A free piece is now boxed in slices along its longer side, short enough that no box reaches more than 0.2 m
  past its long faces (`StreetKit.pieceColliders`, as parked cars in `Props.js`); the plain bus shelter's collider
  goes through it too (it reached up to 1.8 m past its kerb face on Manhattan's avenues). `test/street-kit.mjs` checks
  the stair and both shelters at every angle.
- The scripted drive's speed for a turn counts the turn still to make from where the car points
  (`tools/checks/drive.mjs`). It counted from the start of the segment the car was on, so a bend half driven fell out
  of it: on New York's park-viaduct-south, halfway round the right-hand bend at the viaduct's foot, the speed it allowed
  jumped from 13 to 17 m/s, the car floored it with the wheel still turned, ran wide and cut the inside of the jog that
  follows, clipping a post at (659, 630). Whether the car turned in depended on where the gearbox's shift cut fell; the
  stronger brakes of the car-physics change (7175a9e) moved the run's speeds so that it never did (four drives in four
  hit there). With the turn counted from the car, four in four are clean on that world (the route's largest distance
  from its line 3.1 to 3.3 m, against 7.4 to 7.6 with the hit). The car's physics is unchanged: its shorter braking
  stays.
- The verge stays off the context ring past the map's box: in New York its 80 m band past the box drew grass and
  concrete over the ring's painted streets and yards (seen from above at the Park Avenue Viaduct). The ground shader
  now draws the verge there only where the ring paints no street grid (`Shore.js`, WORLD_STANDARD 6 rule 1).
- Parked cars leave a lane to drive (docs/WORLD_STANDARD.md section 1 rule 10, `PARK_CLEAR` 3.3 m in standard.js).
  New York's one-lane side streets (8 m: one 3.2 m lane between two parking lanes) had cars parked on both sides, and
  a scripted drive down West 39th Street hit them twice at 22 m/s. A one-lane street now parks on its right side only,
  its left parking lane empty, so the way to drive is 5.6 m; a street of two lanes or more keeps both sides. A parked
  car also stays inside its parking lane on a bend: on the inside of one the next stretch of road came up to 1.9 m
  nearer than the lane's edge (five cars in Atlanta's McGill Park Avenue and Centennial Olympic Park Drive). And its
  collider stays there too: a car parked at an angle to the axes is boxed in axis-aligned slices, and three slices of
  a 30-degree car (every parked car in Manhattan's grid) still reached 0.6 m into the driving lane, where the West 39th
  drive struck them. The slices are now short enough to bulge no more than 0.2 m (about ten for Manhattan's cars;
  `Props.js`). `test/ground.mjs` holds both cities to it, colliders included (with three slices: 2,691 slices in
  New York's lanes, 904 in Atlanta's). West 39th Street joins New York's drive routes (`street-w39th-w`, clean).
- Roof plant reads as rooftop equipment from the street, not pale boxes. A bulkhead or lift overrun is the building's
  masonry a shade darker than its walls (brick on brick buildings, the kit's new `roof-stair-bulkhead-brick` and
  `roof-lift-overrun-brick`; otherwise its walls' colour; it took the trim's pale tint before), under a stone coping
  with its shadow line, the bulkhead's steel door under a hood with a lamp and louvred vents high on its sides, the
  overrun's vents on three sides; their mid and far levels carry these shapes, the louvres as the texture sheet's
  grille cards. Air handlers (coil grilles, access panels, fans) and cooling towers are galvanised grey; the water
  tank has timber staves bound by hoops on a braced steel stand. A tall building's bulkhead with the kit is a stair's
  height (3.4 m, its door scaled to 5 m before), and `roofLine` no longer stands a water tank inside a bulkhead.
  `test/building-kit.mjs`'s stoop collider check runs on a street with a stoop (it passed as 0 = 0).
- Roof lines break against the sky. With the building kit (Atlanta, Chicago) the roof plant is the kit's models
  instead of boxes (air handlers, lift overruns, stair bulkheads, hatches, water tanks, antenna masts, skylights;
  `rooftopPiece` scales each by its rule), and low and mid-rise roofs get a stair bulkhead from 3 floors, a lift
  overrun from 5, a water tank on about a third of pre-war 4-16 floor roofs and a mast on some 45-85 m towers, the
  tall ones just behind the longest street wall so they read over the parapet from across the street; masonry street
  walls get a raised parapet panel (sometimes stepped) or end piers with coping. Seeded by hash, so the rest of a
  building (its shops, fire escapes, signs) is drawn as before. Roof pieces draw their mid level from the car (never
  seen from within reach) and keep a box past the kit's reach only when 2.5 m or taller.
- Night New York's side streets: a pre-war walk-up in five has no shop front (`storeProb.prewar` 0.8) and takes the
  kit's stoop (a pre-war building up to 30 m) or door instead (style `entrances`), and half the stone and stucco
  walk-ups get a fire escape too (style `walkupEscapes`; brick ones had theirs). A stoop on a wall off the axes (all
  of Manhattan's grid) is no longer left out: its colliders run along its front and sides as a slanted barrier's
  (`lineBoxes`).
- `test/dyn-soft.mjs`'s retained-heap check takes the least of three 500-step runs (a background compile inside one
  window read 1.38 KB of its 1 KB about one run in three; a leak grows every run).
- Every raised deck holds a car (standard 2.5). A deck's barriers in every city had no collider: only Atlanta's
  street decks over the cutting had one, 0.9 m tall, so a car running wide went through Chicago's Lake Shore Drive
  beside the Randolph exit and off Miami's causeway exit ramp. Now every deck edge with more than 0.5 m of drop
  beside it carries a barrier with a collider 1.1 m over the deck (`BRIDGE.barrier`, `BRIDGE.drop`,
  `RoadNetwork.barrierRuns`), drawn where it stands; openings only where another road goes on at the deck's height (a
  gore stays open only where its ramp is at the deck's height, and a road's round end past its last point is no
  longer taken for paving); ends in the air and the part of a wider deck's end beside a narrower road are closed; a
  deck on the ground beside a drop (a river bank) gets its barriers too; the gore's end barrier has a collider.
  Open deck edge before and after: Atlanta 4259 m and 0, Chicago 8091 and 0, New York 1439 and 0, Miami 2341 and 0.
  `test/deck-barriers.mjs` (in `npm test` and `npm run map:check`) counts them and drives the saloon into a sample
  at 20 and 40 m/s; `test/world-bridges.mjs` now also fails on a deck barrier's collider across a driving line and
  drops its Atlanta-only opening count, which the new suite covers in every city.
- A car glancing off a slanted barrier or wall slides along it instead of stopping dead. Such a wall is a staircase
  of axis-aligned collider boxes, and the car was pushed off along a box's own face, so it caught on their corners
  (New York's deck barriers at 20 m/s and 5 degrees: 9 % of its speed kept after 1.5 s). Each piece now carries the
  wall's normal (`Cutting.lineBoxes`, `ColliderGrid.add`) and `obbVsAabb` pushes along it, except on a hit on the
  wall's end: 92 % kept; `test/deck-barriers.mjs` checks the median glance in each city keeps 75 %.
- A glance off a barrier no longer spins the car. A wall hit's yaw kick took no account of the angle, so a 5 degree
  glance at 20 m/s spun the car at 1.0 to 1.3 rad/s (up to 2), and on New York's 4.5 m bus ramp deck it crossed
  into the far barrier. The step's kick now turns the car no faster than to the wall's line in 0.25 s
  (`VehicleController` `GLANCE_T`): 0.35 rad/s, the car ends about 1 degree off the barrier's line; 10 degree hits
  0.75 rad/s, 45 degree hits unchanged. `test/deck-barriers.mjs` holds the median glance to 0.5 rad/s.
- The road that goes on from a deck holds a car all the way (standard 2.5). The ground under a ground road's paving
  over the map's water is that paving (`MapWorld.getGroundHeight`): Miami's Terminal Island street left its deck over
  1 m of water, 0.65 m down. A ramp-foot zone with any part of its width over a cutting is deck (`RoadNetwork`: it
  checked only the centre line): two Atlanta streets met their decks with a 2 m strip 6.2 m over the cutting.
  `test/deck-barriers.mjs` now counts such a spot as a `hole`, not an opening.
- Every scripted drive route ends at least 16 m inside the map's edge: Atlanta's `pair-nb-spring-edge` and two
  more ended past the edge wall (6 m in), so the car met it as the route finished; nine ends moved, and
  `tools/checks/drive.mjs` fails a route that ends within 16 m of the edge.
- Where the bridge rules meet the exits: a main road's deck whose foot is the node a ground ramp leaves (or joins)
  stays on the ground to the ramp's gore nose before it climbs (standard 2.4, `RoadNetwork.footZone`), and a gore on
  a deck's ground part is a ground gore (in the ground hash, no deck underside, no barrier across its end). Chicago's
  Lake Shore Drive climbed from the node its Randolph Drive exit leaves, with the exit lane and the gore on the deck:
  the deck hung up to 0.8 m over the ramp's left lane at 0.3 to 2.3 m (a scripted car rode 1.2 m up on it) and the
  ramp's left edge had 134 m with nothing guiding it (`test/verge.mjs`: 258 m of 3,048 m of ramp edge unguided, over
  its 5 %). Now 132 m, the longest stretch 28 m; Lake Shore Drive still clears Randolph Drive.
  `test/road-overlaps.mjs`, `test/roadside.mjs` and `tools/verge-check.mjs` build Chicago, New York and Miami with
  their games' bridge options, as `test/world-bridges.mjs` does.
- Footpaths stop at the carriageway (standard rule 1.7). The plain ribbons of footpaths, cycleways and pedestrian
  ways are drawn 2.5 cm over the road, so where the map runs one across a street or along a street's bike lane it lay
  on the lanes: 10,200 m2 in Atlanta (mostly cycleways mapped over the streets' bike lanes), 860 m2 in New York
  (Broadway's plaza across the cross streets at Times Square). They are now drawn after the roads and cut where a
  carriageway runs. `test/ground.mjs` checks it.
- Plazas no longer pave over roads (standard rule 7.6). A plaza was drawn over the road, so where the map's
  plaza overlapped a road the pavers covered its lanes: in New York 17,900 m2 of them, 6,100 m2 across 7th Avenue at
  Times Square, whose `place=square` outline takes in the avenue and its cross streets, and about 5 m of 6th Avenue's
  lanes and the cross streets beside the plazas north of 47th Street. Plazas are now the lowest road surface, in the
  road buffer over the footpaths that cross them (the road material's mode 5: square pavers 0.75 m along each plaza's longest side;
  New York lays its dark granite running bond on them, as on its pedestrian streets), so a road, a car park's bays and
  an earlier plaza keep the ground where they overlap (rule 1.7); Atlanta's five duplicate plazas are drawn once. Drawn
  on both tiers; the walk material's plaza pavers are gone. `test/ground.mjs` checks no plaza lies on a road.
- The bare ground has its own surfaces in Atlanta and New York (standard section 8, `LAND` in standard.js). Atlanta
  left 28 % of its box (219 ha) between the mapped surfaces as plain lawn or concrete; the real map says it is 49 ha of
  yards, 20 ha of commercial grounds, 16 ha of campus, 18 ha of construction and brownfield, and 106 ha nothing at all.
  The bake now keeps the land use (`uses`: yard, campus, grounds, works, site, vacant; `bakeUses`, also by
  `--update`, which now makes its cache folder) and the verge class paints it: yards and campuses lawn with trees,
  commercial grounds a concrete apron 12 m out from a building and lawn beyond, works and sites gravel worn to bare
  earth, vacant land (and unmapped ground 30 m from any building) rough grass past a 6 m mown strip along the road,
  with woods in clumps; ground a land use speaks for is drawn so even where the land class reads natural. Atlanta:
  22.3 ha gravel, 25.5 ha rough grass, 2,025 trees planted; New York: 2.9 ha gravel, 1 ha rough grass, 60 trees. The
  vegetation's 12,000-tree cap is a city option now (`vegetation.max`): Atlanta's desktop tier draws 16,000 (it already
  placed 13,600, so its parks' last trees were left out); the phone tier keeps 12,000. The map's land use moves with it into the spawn's frame (`prepareMapData`). The verge class is
  smoothed 1-2-1 (no 4 m stair steps at a surface's edge). Mapped car-park aisles that cross or crowd each other no longer lay bays over one another: the
  longest come first, a later one keeps only the stretches no earlier module covers. `ground-vs-osm.mjs` adds the
  bare ground by land-use tag and what our land use makes of it; `test/ground.mjs` checks the planted trees stay off
  parks, car parks, plazas and water and their distance from roads.
- Streets have their bike lanes and car parks their mapped aisles, in Atlanta and New York (standard rule 1.8, rule
  7.8). The bake keeps each street's bike lanes from its `cycleway` tags (`roads[].bk`) and each car park's mapped
  aisles on it (`parking[].a`, which the ground's car parks lay their rows along); `roadStyle` widens a street by its
  bike lanes (`BIKE` in standard.js: 1.8 m painted, 3.0 m a track behind a hatched buffer, parking at the kerb beyond)
  and the road shader paints their lines, buffer hatching, green and a bicycle. Atlanta: 158 of its 224 car parks
  have their 532 mapped aisles; 126 street pieces have bike lanes, 8.0 of their 9.4 km wide enough to draw. New York:
  3 car parks with aisles, 180 street pieces (15.0 km), the avenues' and cross streets' protected lanes, 7th Avenue
  now 21.4 m paved where it was 18.4. The bake also keeps greenery and shrubbery as parks (Atlanta 312 to 368 parks).
  `tools/bake-map.mjs --update <city.json>` re-bakes a map's parks, car parks, plazas, bike lanes and sidewalk widths
  in place from its own centre and box (roads, buildings and edits stay; the roads it widens are fitted again: 9 in
  Atlanta, 5 in New York); both maps were updated with it. `geom.clipRing` clips a ring to a convex polygon.
  `map:check` passes for both. New check `tools/checks/ground-vs-osm.mjs` (our bare ground against what the real map
  has there); `draw-map.mjs` draws car parks with the game's bays, sidewalks, footpaths and bike lanes.
- Sidewalks reach the building line where buildings line a street (standard rule 1.9, `FRONTAGE`): the bake's fit
  (`tools/fit-roads.mjs` walkWidths, also run by `--update`) gives such a street a sidewalk (`roads[].sw`, read by
  `roadStyle`) of the gap a quarter of its points fall under, between its class's figure and 6.0 m; the kerb does not
  move. New York: 199 street pieces, the avenues 4.8 to 5.0 m on average (were 3.4), the cross streets 3.9 m (were
  2.7), room for the street kit and the sidewalk furniture. Atlanta: 120 pieces, 10.7 of 94 km.
- Road markings read from the map (docs/WORLD_STANDARD.md rule 1.6; `world/RoadMarkings.js`, MapWorld
  `roads.markings`: `'nyc'`, `'atlanta'` or the default). Each approach to a junction paints what the map says about
  it: turn arrows in its lanes for the turns the roads leaving it and their one-way rules allow (left from the left
  lane, right from the right lane, straight on from any; symbols, no lettering), a stop bar where a signal stands or
  it meets a higher road (as TrafficSim decides who stops), a yield line of triangles at the end of a ramp or slip
  road, nothing on the road with priority; lane lines run solid for the last 15 m and end at the bar. New York has its
  ladder crosswalks, red bus lanes in the outer lane of its avenues and main cross streets (5th to 10th, Madison,
  34th and 42nd Streets: by class, lanes and one-way share of each street) and "don't block the box" hatching at its
  seven biggest signalised crossings (42nd Street at 5th to 9th and Madison, 34th at 7th), drawn from world position so
  the ribbons sharing a box draw it alike; Atlanta continental bars on its main streets and two lines across the
  rest. On the detail tier the asphalt has cast-iron valve boxes and manholes (one with a square of newer patch), trench
  cuts across one side or both and tar-sealed cracks, all placed by a hash of their position. Chicago and Miami get
  the junction marks in the default style. All in the road shader from one more ribbon attribute (`aRoad4`, 12 bytes
  a vertex: Atlanta +1.75 MB, New York +0.41 MB of vertex data): no draw call or triangle added (road mesh Atlanta
  153,356 vertices and 80,221 triangles, New York 35,333 and 18,130, as before). New test `test/road-markings.mjs`.
- The ground where the driver looks, in Atlanta and New York (docs/WORLD_STANDARD.md section 7; `world/Ground.js`,
  `MapWorld({ ground: { walk, lawn, lots } })`, `?noground` leaves it out). Sidewalks in concrete flags laid from
  the kerb (1.5 m; New York's 5 ft) with tooled joints, a tone per pour, now and then a replaced, cracked, settled
  or asphalt-patched flag, a broom finish close up, a polished walking line, grime along the building line, gum and
  stains; utility covers in Atlanta's walks (New York's street kit has its own) and a red brick band along the kerb
  on its main streets; granite kerbs with a rounded arris and a darker foot; the corners and their ramps in the same
  flags; plazas in pavers. Under each street tree standing in an Atlanta sidewalk a cast-iron grate or a mulched pit
  in a brick border. Parks and the mown verge a fresh lawn green that varies over tens of metres, mowing stripes in
  the parks (Atlanta's olive lawns, and dress.js's own tint for them, are gone). Car parks laid out in bays (2.7 x
  5.5 m on 7.3 m aisles) along their mapped aisles where the map has them, else in rows along the lot's long side
  (Atlanta 193 of 224 lots, 10,095 bays, 158 lots along their mapped aisles; New York 9 lots, 177 bays): worn white lines, oil under each bay, polished aisles, concrete wheel stops in the rows' outer bays, one
  accessible bay in 25 with its hatched aisle (a plain symbol, no lettering); `world.lots` lists every layout's bays
  (`lot`: its car park) for what stands in them. In every city a driveway or alley now cuts the sidewalk square and its ribbon draws a
  concrete apron across the walk: the physics already drove the car at road height there, while the sidewalk was
  drawn 17 cm up (Atlanta 11,514 m2 of it, now 1,277; New York 1,333, now 340; `test/ground.mjs`). Drawn in shaders
  and one canvas atlas made at load: no download. The phone tier keeps the plain sidewalks; lawns and car parks are
  drawn on both. Chicago and Miami are unchanged but for the driveways. Cost at the desktop bench views (against
  `?noground`, measured before the car parks took their mapped aisles): Atlanta +49 to +60 draw calls and +46k to +59k triangles (the sidewalks are a mesh of their own, one
  more draw per tile in each pass; wheel stops and decals), New York +6 to +9 and +1k.
- Atlanta's and New York's streets are dressed with the Blender street kit (the desktop tier; `world/StreetKit.js`,
  `loadStreetKit`, `MapWorld({ street: { kit, city } })`; `?nostreetkit` leaves it out; phones, Chicago and Miami keep
  Furniture.js's pieces). Every furniture type is drawn from the kit at three levels by distance (the near level from
  `street/kit-near.glb` when the folder has it, else the mid level; near within 53 m, mid to 177 m, far beyond, nothing
  drawn thinner than 1.5 px), its glass and chain-link in one more, blended draw call (the shelter's own glass mesh
  goes). The street is dressed as a real one by seeded rules: hydrants every 90 to 150 m of each block face, pay
  stations on busy streets with a parking lane, bins, pairs of U racks and café umbrellas on shop frontage, standpipes
  on towers, a telecom cabinet at each signalled junction, a second street-name post at the corners, bus stop flags
  with bench and bin between the shelters, bollards on plaza edges facing a road, fences or low walls on the street
  edges of half the parking lots and lights in the big ones, a grate under every sidewalk tree (a guard on it in New
  York), a loading-zone pole on most block faces with a parking lane, bike-share rows with their kiosk on busy streets
  with a wide walk, wheeled bins at house kerbs, a dumpster and wheeled bins against a wall in half the parking lots,
  barricades along building sites, a parking sign every block or so (was every 70 to 150 m); New York has a shop on
  every ground floor, sidewalk sheds, newsstands and subway stairs where the walk is wide and bags out against the
  walls, Atlanta brick planter walls and the 6 m rapid-bus shelter at stops on main streets where the walk has room.
  The kit's colours: its vertex colours carry the baked wear, so a tinted piece's paint (the faces of its main
  paint's hue) takes the instance colour times that wear, and each mid and far level is scaled per material to the
  near level's mean where the parts match (a signal head's back read grey at mid).
  Nothing stands in a crossing (kerb to building line on every junction arm), on a driveway or in a bus boarding
  strip; lamps keep 4.6 m from a junction and off driveways (seeded in sequence, so the trees and parked cars after
  them fall differently than with the kit off); poles, hydrants, bollards, cabinets, pay stations, bins, dumpsters,
  barricades, shelters and fence runs have colliders. Night New York's Jersey barriers stand where a plaza leaves the
  carriageway, never on it (a plaza's line often ends on the cross street's centre line: a row stood across West 39th
  Street at Broadway). Furniture.js: the utility pole is slimmer (27 cm at the foot, was 32), lamp, signal and
  pedestal pole bases, hydrant, bollard, bin, rack and meter stand on the pavement (were sunk up to 0.3 m), the
  bench's front legs no longer reach under it, and the collection box is a neutral dark paint (was a postal blue).
  `test/street-kit.mjs` checks the rules on both cities. Cost in a dense downtown view (desktop, 1440 x 900, with the
  detail pass's near level and the placements above): the furniture in view is 100 k triangles in Atlanta (50 k with the
  kit off) and 59 k in New York (26 k), 2 and 0 more draw calls. `npm run perf` on the tip with the building kit
  merged (a run that waited out a busy machine): Atlanta 9.4 to 15.2 ms, New York 16.5 to 17.4 ms, 183 to 301 draw
  calls, at most 1.76 M triangles, heap 306 and 327 MB, inside the desktop budget.
  Where it meets the ground and the desktop tier: in a car park laid out in bays (`world.lots`, passed to Props as
  `lots`) the lot lights stand on the head lines between back-to-back rows, on a bay line (else just past the outer
  heads), and the dumpster and its bins keep off the bays, aisles and cross aisles (they had stood in them: Atlanta
  139 lights in a bay and 106 in an aisle, 37 of 50 dumpsters; now 16 dumpsters in Atlanta and 1 in New York, all
  against a wall outside the bays); `reach` (2 on the desktop tier) carries each kit piece as far again as its type's
  distance, still never thinner than 1.5 px.
- Buildings read older and less alike from the car. Atlanta's walls have their age (`enableFacadeDetail` `grime`: soot
  and splash at the foot, the ground floor a shade darker, rain streaks under the cornices, dirt washed down from the
  sills, more on some buildings than others) and each building its own shade (`variety`); night New York has the shade
  too, about two thirds of its shops lit at 1 a.m. (was half) and its roller shutters bare steel or painted. The relief
  near the car (piers, fins, egg-crate frames) no longer shows its wall texture smeared into stripes on its side faces.
  Two shop bays that meet share one pier (was two side by side); industrial ground floors get loft doors
  (`win-industrial-door`) between their garage doors.
- Fixed: the building facade kit drew on only one district tile's part of a detail cell that two or more tiles share
  (their plans had one key and replaced each other), so the walls there kept open window holes with nothing in them
  (Atlanta's "red stripes": the building behind seen through a grey brick front) and night New York kept the engine's
  plain cornices. Each streamed detail tile now keeps its own plan and stoop colliders. Night New York's near walls take
  the relief material, so the engine's cornices, runs and copings hide where the kit draws theirs (they were drawn
  twice). From 50 m the kit draws a piece's far level where it has one (`KIT_FAR_FROM`: a cornice module 6
  triangles, was mid's 74) and window units and shop bays give way to the engine's (they have no far level), so the
  extra pieces stay within 3.5 M triangles with night New York's kit out to 300 m again.
- Atlanta's wall grime is twice as strong from 30 to 75 m off, where streaks and drips are a pixel or two; up close it
  is as before. Night New York's landmark towers have an office floor of their own glass over the street fronts (was
  a blank lit panel 7 m high) and the shops at their feet are all open.
- The building facade kit is on the street walls near the car in Atlanta and Chicago (the desktop tier;
  `world/BuildingKit.js`, `loadBuildingKit`, `MapWorld({ buildings: { kit } })` with style.massing; `?nobuildingkit`
  leaves it out): a shop front, door, lobby, stoop, garage door or loading dock in each ground-floor bay by what the
  building is, the window unit of its style in every opening with shutters, air conditioners and flower boxes here
  and there in a joinery colour by facade (cream or white sash on brick, bronze on offices, painted on houses), the shops'
  sign frames round their painted faces, awnings, blade signs and lamps as modelled pieces, cornices, string courses,
  coping and water tables by the metre with corner pieces, fire escapes, balconies, bay windows, quoins up pre-war
  corners, downpipes, lamps by entrances, and the stair bulkheads and cooling towers of the roof plant. To 300 m from
  the camera, the thinnest parts left out with distance (nothing under 1.5 px), beyond it the engine's own as before,
  which the facade shaders hide where the kit draws. Night New York has it above its own shop fronts (Buildings.js
  `style.kit: 'upper'`): the window units of each opening in place of windowkit.js's frames, cornices, string courses,
  coping, quoins and fire escapes, its lit rooms as bright as before. Phones and Miami (its own district buildings) are unchanged, and so is every building
  with the kit off (`test/building-kit.mjs`).
- First models of a building facade kit, made in Blender from code (`tools/blender/buildings/`, one command rebuilds
  it; `samples/public/buildings/building-kit.glb`, 465 KB): 92 pieces in five families (ground-floor bays, signs and
  awnings; window units, balconies and fire-escape floors; trim by the metre with its corners and wall clutter; roof
  plant; pieces for New York, Chicago, Miami and Atlanta), each with a mid and, where it stands out of the wall, a
  far level, plain named materials and a stretch rule. The contract for the engine (frame, origins, sizes, triangles,
  the near targets and where Buildings.js must change) is in the folder's README.md. No engine code uses it yet.
- Atlanta's street bridges have no gap at their ends and North Avenue's is straight. A deck's barrier, its collider
  and the kit on it (parapet, fence, fascia, end post) now run on to 1 m past the cutting's wall wherever the deck's
  edge has the cutting beside it: before, a deck piece whose middle stood past the wall got no barrier, and about 20
  deck ends had an opening 2 to 8 m wide a car could leave the deck through (also the 9 m gap over the island under
  North Avenue, closed by the island's wall only). Junctions and ramp mouths on a deck stay open. North Avenue's
  deck flared to twice its width in a chevron with a wall plate across it: its centre line had the same point twice
  (two crossing cuts at one place), and a zero-length step doubles `prep`'s mitre. No road's centre line now has
  two points closer than 0.5 m: `subdivideDeck` drops a cut within 0.5 m of another, and Cutting.js `split` cuts a
  way at a vertex within 0.5 m instead of beside it. The baked maps have none; built, Atlanta had 3 (North Avenue,
  Ellis Street 0.34 m, a ramp 0.12 m) and Chicago 10 on 7 decks (Roosevelt Road, the Eisenhower, Lake Shore Drive,
  two service decks), which flared there too. North Avenue (a trunk street) was also lifted 0.4 m with a freeway's
  deck depth over the cutting, so its east part was a plain raised deck with blank barrier boxes; a street's deck
  over a cutting now takes a street deck's depth (the cutting is cut for it), so it lies flat and the wall kit
  dresses it like the others (girders, fascia, shade). `test/world-bridges.mjs` checks both: no opening wider than
  a car and a margin off a deck over the cutting, and no centre-line points closer than 0.5 m in any city. Atlanta
  bench views within 0.07 ms of before, draw calls unchanged, heap unchanged.
- New York's six landmarks are detailed (the second Blender pass, on the first models of the entry below), for the
  street at night and for the skyline. Every tower's street front is its lobby: lit glass from the pavement behind
  posts under a lintel, each storey lit from its ceiling, with the edge of a floor across it at shop height, so the
  game's own shop fronts stand in a storey of their own; a front over 26 m long has a brighter doorway under a
  canopy hung on two rods. The tapering tower: steel fins and a coping where each volume stops, two bands of plant, a lit rim on
  every volume, a crown of five lines of light, a spire on a plinth. The faceted tower on the park: a line of light
  along the top edge of every facet, plant bands, fins and copings on its low buildings, a spire with platforms.
  The square tower: real piers on its masonry faces and fins on its glass, a coping on every setback, four steel
  sign frames with braced ends round the crown, a lattice mast in three sections with lit legs, a drum of screens
  on its corner. The wedge on the square: a grid of screens in dark cabinets on steel rails (rows of one or two,
  every screen a field of one deep colour with bars, blocks or stripes of a second; no pictures, no letters), a
  ribbon of light over the shop signs, a ball on a mast; the two bays where the game deals the square's corner
  screen hold one tall, nearly dark screen, so that screen plays in the grid and not in front of another screen.
  The rod tower: a band of pale rods to every floor standing half a metre off smoked glass on steel uprights and
  running on past the roof (with a back, so it stands against the sky from behind too), cross braces in the notched
  corners, a low building with fins. The deco slab: real fluted piers the whole height, a line of warm light under
  a coping on every setback, a lit loggia behind the piers under the roof, a colonnade of lit lobby bays.
  Two new tiles replace `curtain` and `piers` in this set (still three tiles, so no draw call more): `office`
  (office glass whose night mask lights the panes in runs: a length of office, a pair, one room) and `fluted`
  (fluted stone piers with a narrow window of dull glass; on its side it is the rod screen).
  The walls (`newyork.py` `walls`): a wall is drawn along every run of an edge that no taller part covers, and its
  foot follows what stands outside it, leaning where that leans. The first models left out a whole edge when its
  middle was covered and started every wall at the lowest of three samples, which left see-through gaps beside the
  leaning faces and the setbacks (summed over 32 views round each near model: 4,300 m2 on the tapering tower,
  13,200 on the faceted one, 49,500 on the deco slab; now 110, 80 and 170, hairlines at corners).
  The levels: every level keeps the outline of the level above it, walls stay on the claimed map outlines, and no
  two faces are closer than the game's depth buffer tells apart at the level's range (24 bits with the near plane
  at 0.1 m: 0.1 m at 400 m, 0.9 m at 1200 m, 2.6 m at the map's far corner): a face in front of another stands
  that far off it, or the two are laid side by side on one plane. Near 1,014 to 5,731 triangles a model (budget
  6,000), mid 474 to 1,289 (1,500), far 120 to 293 (300); the set downloads 746 KB (first models 242 KB, budget
  1 MB). Atlanta's, Chicago's and Miami's sets rebuild byte for byte.
- Atlanta's street bridges over the lowered freeway now shade what is under them, and stand on piers. Before, a
  driver went under a deck in full light, with the yellow walls lit right through. Now there is a band of shade: the
  floor, the median barrier and the walls under a deck are darker, with a soft edge about 1.5 m wide. The sun is under
  4 degrees up, so a real shadow from the deck falls 70 to 100 m away. The band is therefore built as contact shade:
  - `deckShade` in WallKit.js turns the decks' footprints into a blurred cover mask.
  - Wall faces, coping, the barrier and the other kit pieces under a deck get it through their vertex colours.
  - Roadside pieces (the median barrier, rails) get it through an instance colour.
  - The floor gets multiply decals in the kit's card batch (a new card kind 3), placed on the cutting's floor cells.
  - The real sun shadow comes from hidden concrete inside each deck: a box inside the slab and a wall inside each
    parapet, in RoadNetwork's solid buffer, which already casts. The wall kit's two batches now receive shadows.
  - Nothing new casts but that concrete. Small pieces (lamps, rails, girders) are left out.

  Piers (DeckPiers.js `cutPiers`, standard 2.6b, `PIER` in standard.js):
  - A pier stands on the freeway's median, on the barrier's line, first. Then, where a span is still over 36 m, it
    goes on an island between the main lanes and a ramp.
  - Never in a lane, on a shoulder or on a ramp. The cap must keep 3 m of clear height over the floor, and the base
    must stay 0.3 m off any paving.
  - Each pier is a cap beam under the girders on 2 to 4 round columns, with a 1.07 m crash wall near a paved edge or
    a plinth farther off.
  - It is built from three new kit pieces made in Blender (`deck-pier-cap`, `deck-pier-column`, `deck-pier-wall`),
    stretched and sized by code to the deck's width and skew, in the deck's shade, near and far levels, through the
    kit's existing batches: no new draw call.
  - There are 12 pier lines with 33 columns. Each column and the base have colliders.
  - `test/world-bridges.mjs` adds "cutting piers on a driven surface" (0) and lists the spans that stay long, with
    no ground for a pier: medians under 1 m wide (Courtland, Peachtree, Ralph McGill), a median that narrows to
    paving under the cap's end (West Peachtree), and decks that run almost along the freeway.
  - The wall kit grows from 52,880 to 60,092 bytes. The pier pieces add about 1,200 triangles where all 12 are in
    view.
  - Without the kit, the piers are plain boxes in the solid buffer.

  The cities without a cutting are unchanged.
- Chicago's bridges follow the world standard (section 2), and `test/world-bridges.mjs` judges Chicago as it does
  Atlanta (`RULE_CITIES`): its decks went from 246 to 53. Chicago opts in to the bridge rules (`CHI_ROADS` in
  `samples/chicago-drive/dress.js`: `roads: { bridgeRules: true, bascule: true }`) and has a designed map,
  `samples/chicago-drive/map-edits.json` (rule 0), applied to its `city.json`. By family: the river bridges stay bridges,
  a gentle climb from each bank; the streets that stand over Chicago's lower levels east of Michigan Avenue (Upper
  Wacker, Upper Columbus, Stetson, South Water, Randolph, Cityfront Plaza, North Water, Illinois) are the street level
  and lie on the ground (they stood 6 m up on the water rule of the Columbus Drive bridge they join, with 28 % and 59 %
  climbs where they met the ground), and the ramps, garage levels and driveways that led only to the lower levels are
  not built, nor is the lower Randolph Drive that ran between Randolph Street's carriageways (on one level the two
  overlapped, its parked cars in the Street's lanes), nor the two Bridge Powerhouses under Lake Shore Drive, and the
  river bridge's bridgehouses and the towers beside them are cut back to the edge of the drive's paving (a car on the
  Illinois Street exit's deceleration lane ran into the north-east bridgehouse at deck height); Lake Shore Drive is one deck on layer 1 (its lower deck is not built: it stood 13 m up), level at 8 m from
  the map's north edge over Grand Avenue, the river and Wacker Drive to Randolph Drive and down in the park south of it,
  with its Illinois Street and Randolph Street exits; the ramps to its lower deck and the two Randolph Drive on-ramps
  are not built (their merge lanes lay along the viaduct: northbound one would have climbed 8 m in 25 m, the southbound
  one ran on the ground under the edge of the drive's ramp down); Roosevelt Road west of the river crosses
  the rail yard on the ground at a level crossing (rule 2.1b: the yard reaches to within 30 m of Canal Street, so no
  deck over it can come down; it climbed and fell at 38 to 44 % over the yard's Inspection Building, which is now cut
  back from the street); the Eisenhower Expressway's viaduct beyond the map's west edge is not built (it ends at the edge, inside the
  Old Post Office), nor are the Post Office's ramps over it; Columbus Drive's bridge, which ended 7 m short of Upper
  Wacker Drive, meets it. No deck end is left in the air. `roads.bascule` (RoadNetwork, MapWorld): a
  city's bridges over water are movable bridges at street level, so a deck over water targets no more height than over
  land (without it Lake Shore Drive climbed toward the 52 m a freeway gets over a bay). `tools/map-edits.mjs` gains the
  steps `bridge` (a way is a bridge on a layer), `snap` (a way's end closes a gap onto a node) and `split` (every building of a
  name, or the one standing at a point, loses a band along a street built through it; none is left if the band covers
  it).
- New York and Miami build their bridges by the world standard (`roads: { bridgeRules: true }`), each with an edit
  list for the places the rules cannot settle (`samples/nyc-night/map-edits.json`, `samples/miami-drive/map-edits.json`,
  applied to their `city.json`), and `test/world-bridges.mjs` now fails on their findings (it printed 14 in New York
  and 3 in Miami). New York: the bus terminal's ramps clear Dyer Avenue, West 40th Street and 9th Avenue (6.2 m, were
  6.0; where three of them meet over no street they come down to 4.8 m); the Park Avenue Viaduct climbs from East 40th Street over East 41st Street, the one-storey shop under it and
  East 42nd Street (11 % up to East 41st Street, listed with its reason; it rose out of the ground through the shop's roof); its west
  leg, which both starts and ends at the map's edge and no road reaches, is not built; West 38th and 39th Street stay
  on the ground over the Lincoln Tunnel Expressway, which stays on the ground (rule 2.1b would have lifted it).
  Miami: the flyover from the eastbound MacArthur Causeway to Alton Road starts its climb where the causeway's exit
  reaches the shore (55 m earlier than mapped; at most 8 %), clears 5th Street and Alton Road at 6.6 m (it was 2.8 and
  4.0 m, a 15 % climb) and comes down in Alton Road's median at 6 %; the left turn across the median at 6th Street,
  which passed 2.5 m under its landing, is not built. `tools/map-edits.mjs` gains an `extend` step (a bridge way takes in
  the ground way that continues it, so one deck climbs over both). A traffic signal whose 7 m mast or arm a road
  deck passes low over now stands on a 4.7 m pedestal pole (standard 2 rule 7): the mast at Alton Road and 5th Street
  came up through the new flyover and stopped a car on it; 2 poles in Miami, 5 in Chicago, none in Atlanta or New York
  (poles under Chicago's elevated railway keep their masts). Street trees and props near the changed decks reshuffle.
  Bench views alternated before and after the decks (before the signal rule and the merge): no change beyond noise.
- Traffic cars near the player are drawn richer. The detail rings now run on a triangle allowance instead of fixed
  counts: moving and parked cars share one list, nearest first, a car outside the view counts three times as far (the
  cars in front get the detail), and each ring stops at its radius, its car count or its triangles of that level,
  whichever comes first (`hd: { count, radius, tris, midCount, midRadius, midTris, behind }`), so the richer Blender
  models coming will simply fill it with fewer cars. The city demos' desktop tier: the model's hero level for up to 8
  cars / 320,000 triangles within 40 m (was 3 moving plus 3 parked within 18 m, 22 m in Miami), its mid level for up
  to 24 / 230,000 within 90 m (was 10 plus 10 within 50 m, 60 m in Miami): a car 20-25 m ahead is now a hero car, not
  a mid one. The HD level's wheels roll with the car's speed and its front wheels steer with its yaw rate (`aWheel`
  on the HD geometry; brake, steer, roll and the paint in one per-instance vec4, so the HD draw with velocity stays at
  15 vertex attributes). Every moving car in view within 80 m and every parked car within 50 m has a soft contact
  shadow under it (one instanced draw). The number of cars is unchanged in every city and tier; phones keep their
  mid ring (moving and parked together now, so its count doubled to 8 where parked cars share it).
- The standard is a steady 30 frames a second, on every tier (the owner's decision: detail first, no 60 mode). The
  desktop tier sets `engine.frameRate: 30` like the mobile tier; the 'auto' mode (60, dropping to 30 when it could not
  hold: `AUTO_FPS`, `frameRateDroppedAt`, the session memory) and the pause card's "Frame rate" row with its saved
  `fps` setting are gone. `engine.setFrameRate(fps)` is a plain cap (0 uncapped); `?fps=30|0` still forces one and
  headless scripts still run uncapped. The desktop bench views' budgets follow (`bench/budgets.json`, the owner's
  numbers): 20 ms, 500 draw calls, 3.5 M triangles, 600 MB heap, 60 MB assets; the played-frame medians 20 ms.
- The city demos spend the room on detail the engine already builds, on the desktop tier only (`CITY_DESKTOP` in
  `samples/shared/city-game.js`, data under each city's overrides; the starters and phones are unchanged): MapWorld's
  new `reach` option at 2 (street furniture, signs, road decals, parked cars' near level, trees with their hero
  level, shrubs, grass and the freeway kit reach twice as far; Miami's building rings and near palms too), the
  buildings' near level (real openings, window units) to 600 m and 12 floors instead of 300 m and 4, a 4096 near
  shadow map over 60 m instead of 2048 over 45, ambient occlusion at 10 samples over up to 0.6 M pixels, 16x
  anisotropic filtering; Atlanta and New York 2048 procedural PBR maps, Chicago soft shadows and 16 AO samples.
  Measured at 2268x1473 the desktop views went from 7 to 12 ms to about 8 to 15.5 ms, leaving 4 to 6 ms of the 20
  for the street and facade kits; the near shadow map is most of the cost (3.4 ms in Atlanta's low sun), `reach` and
  the buildings' near level cost 0.1 to 0.8 ms. `?set=group.key:value,...` changes any tier setting of a city for an
  A/B.
- A street kit's first models (`tools/blender/street/`, `samples/public/street/kit.glb`): every furniture type of
  `src/world/Furniture.js` remade in Blender from code in the same frame and size, and the pieces a North American
  block has besides (cabinets, standpipe, pay station, newsstand, bike-share dock, tree grates, dumpster, bins, fences,
  walls, hedges, a parking-lot set, and New York, Chicago, Miami and Atlanta pieces), at a middle and a far level,
  with a dimension table and source for every figure and the contract (frames, origins, levels, materials, budgets)
  in `tools/blender/street/README.md`. Not placed by the engine yet.
- The street kit's detail pass: a near level for the first 30 m (`samples/public/street/kit-near.glb`, nodes
  `<piece>`), for all 76 pieces (cobra heads with a bolted arm plate, LED optics, fins and a photocell;
  fluted cast-iron and bronze posts with doors, scrolls, prismatic globes and crowned lanterns; mast and pedestal poles
  on base plates with anchor nuts and gussets; signal heads with sectioned doors, hinges, domed lenses in gaskets,
  lipped visors and a louvred, bordered backplate; the pedestrian head's egg-crate visor; the push button station;
  perforated square posts, pipe caps, band clamps with carriage bolts, the cast post-top fitting for street blades, a
  framed bus stop flag and a timetable case with a bezel and drip hood; hydrants with flange bolts, capped nozzles
  and a pentagonal nut; slatted bins under a domed lid; benches of chamfered boards screwed to cast ends on bolted
  pads; bolted bike racks; news boxes, collection boxes, meters and pay stations with doors, bezels, keys, slots and
  solar panels; a bus shelter with base plates, glass in rails, a frosted band, framed posters, a perforated seat and
  roof glazing bars; planters and pots with a coping and shrubs of foliage clumps; a newsstand with shelves of goods
  in its window, a shutter housing, counter brackets and magazine ledges; bistro chairs of tube and slats, cast tables,
  a market umbrella with sagging panels, a valance, ribs and stretchers; A-frame boards in timber frames; bike-share
  docks with latch slots and status lights, the station kiosk; slotted tree grates and finialled tree guards; railings
  with posts on bolted plates, handrails and capped posts; the subway entrance's fluted lamp posts and globes; the
  sidewalk shed's I-beams, joists, sills, braces and studded parapet; the steam stack's collars and lip; brick planter
  walls laid brick by brick under a coping; the Atlanta rapid-bus shelter's curved ribs, purlins, gutters, slatted
  bench, padded lean rail and real-time display; wood utility poles with drying checks, a dark foot, step bolts,
  tags, a ground wire in its guard, a telecom riser and strand clamp, a crossarm on V-braces with pin insulators, and
  on the transformer pole the can's lugs, bushings and hanger, a fuse cutout, an arrester and the primary leads;
  cabinets and pedestals with door leaves, hinges, padlocks, louvres, labels and the pad-mount's cooling fins; the
  standpipe's escutcheon, swivel inlets, caps and chains; a ribbed dumpster with a rolled rim, fork pockets and ribbed
  lids on hinges; the wheeled bin's domed lid, comb bar, axle housing and treaded wheels; rubbish bags with folds and
  tied necks; pallets of uneven boards on notched stringers; open dairy crates; a striped barricade on spreaders with a
  sandbag; a crowd barrier with rounded corners, couplers and rubber feet; chain-link posts in footings with loop
  caps, ties and a rail sleeve, the end post's tension bands and bar, the gate's hinges and fork latch; iron fence
  pickets with flared spears under a ball-finial post; dog-eared fence boards of differing tone, nailed; a cast low
  wall with tie holes, a control joint and coping; a hedge with a leafy, uneven skin; wheel stops with anchor pins,
  drain notches and tape; the lot light's pier, anchor bolts, handhole, arm plate and finned shoebox head; the ticket
  machine's framed screen, button, card slot, grille, door and louvres; a barrier gate with its hub, clamp and a red
  and white boom; the stall sign's cap and clamps; Chicago's median planter with a chamfered curb, shrubs and grass
  tufts and its railing's ring band on collars; Miami's fluted palm ring with river stones, the coral-stone wall of
  pitted, rough-faced blocks and the pastel bench's chamfered slats screwed to concrete ends),
  and wear baked into the near and mid vertex colours (occlusion, cavity dirt, edge wear, ground dirt). No texture
  sheet: the engine's `weathering` patch gives the surface breakup without UVs (README "Materials"). The push
  button's sign now faces the pedestrian; the pedestrian head and push button have a far level; the pay station's
  solar panel lies on its hood; the shelter's and the newsstand's middle levels gained their main parts (rails,
  stile, feet, light housing; the window recess, shutter housing), the cabinets their door leaves, the barricade its
  spreaders, the timber fence's boards rest on their rails, the palm ring's soil faces up (it was inside out); no bar
  thinner than 3 cm in the middle level (the subway entrance's middle level is a third lighter).
- Detail pass on the building facade kit (`tools/blender/buildings/`, `samples/public/buildings/`, 1.5 MB of
  geometry with all levels and a 2.5 MB texture sheet): every piece has its own near level, 58,000 triangles over the
  94 pieces (mid 13,600): shopfronts with beads, mullion caps, panelled stall risers, door hardware and pier
  surrounds; double-hung, arched and Victorian windows with box frames, horns, putty bevels, moulded sills and
  lintels, the arch in separate voussoirs; fire escapes with flat-bar decks, channels, bolted braces and caged
  ladders; cornices with dentils, modillions or scrolled consoles; bevelled quoins, fluted pilasters; roof tanks with
  hoops and a caged ladder, condensers with fan guards; New York stoops and cast-iron columns, Atlanta loft windows
  and porches. Mid keeps nothing thinner than 3 cm; far runs are the profile's outline. One painted 2048 texture
  sheet (`sheet_diff.jpg`, `sheet_nor.jpg`, `sheet_arm.jpg`, 256 px a metre, painted with numpy by the same command)
  with real UVs: awning canvas is stripe-able, coping and other trim by the metre meet without a mark at module
  joints. New pieces `single-door-canopy` and `win-industrial-door` (loft doors); a mitre rule bends corner pieces
  to any angle. The contract changes are listed in the folder's README.md.
- The street kit's levels match: no piece changes colour or shape when the engine switches it between near, mid and far.
  The build checks it (`tools/blender/street/levels.py`: each level drawn from five sides over the near level's box; the
  seen colour of every material and of the whole piece, and the outline from the front and the side, against the near
  level's) and evens out what levels cannot share (the near level's bake on many small parts, a far level with no bake)
  by scaling each material's colours, never past a real difference. A broken contract rule now fails the build command
  (Blender exited 0). The materials' colour factors are white (they were 0.8 grey: a plain GLTFLoader drew the kit 20 %
  dark). Fixed in the models: the café chairs' seats and back slats are timber at every level (paint at mid); the
  A-frame's mid level has the near level's frame round its boards (its sides were darker); the sidewalk shed's mid and
  far decks are the near level's painted timber (they were 1.3 to 1.4 times lighter); the pedestrian head's lens is the
  size the near level's louvres leave; the bench's far level has its cast iron ends (it was a timber block); the
  newsstand's far level has the goods, the dim inside and the magazine ledges; the lamps' far lenses have the near
  level's size and shape (path of gold, double globe, acorn, cobra heads, subway lamps; most were boxes); far levels
  that were a box or two are turned and shaped like the near level (mast and pedestal poles, the signal head with its
  backplate and lenses, the pedestrian head and push button, bus stop and loading zone poles with both sign faces, the
  café umbrella with its chairs, railings with pickets, the median planter, palm ring, steam stack, pastel bench, brick
  planter wall, transit shelter); the utility poles have their telecom riser and ground wire at every level, pin
  insulators at far; the standpipe's caps keep their chains at mid. The utility pole's middle wire now meets a post
  insulator on each face, held by a band (near and mid). Edge wear no longer pales whole faces of a plain box. Far
  levels are larger (2,380 triangles for all 76 pieces, was 1,409); the kit's download grows from 1.17 to 1.21 MB. Not
  done: leaf cards for the shrubs and hedge, and a stair going down in the subway entrance's well (the piece stands on y
  = 0 and the placing code cuts the opening).
- No two road surfaces lie on each other any more, in any of the four cities: as the roads are built, every spot
  covered by two surfaces at the same height keeps only the one that owns it and the other is cut away there
  (standard 1.7, `RoadNetwork.trimUnder`: a marked road over a gore, over an unmarked road, over a car park or a
  cutting's floor; then the higher class, the wider, the first built). Before, car parks draped under streets,
  service roads on the street they leave, New York's filler streets across mapped ones and ramp edges on freeways
  fought for the pixels and flashed as the camera moved. `tools/road-overlaps.mjs` counted 2,433 such places in
  Atlanta, 2,498 in Chicago, 957 in New York and 1,225 in Miami; now none (`test/road-overlaps.mjs`). What is left
  of a cut triangle is welded into its outline and triangulated again, so the road mesh grows little (Atlanta 86,300
  to 96,600 triangles, Chicago 104,400 to 116,400, New York 65,400 to 70,900, Miami 55,000 to 60,400), and the
  corners no triangle uses any more are dropped. The cut takes about 0.06 to 0.12 s of a city's load and allocates
  20 to 45 MB (a first version took 0.2 to 0.5 s, 0.7 to 1.7 GB, and left Atlanta at 145,000 triangles).
- The flashing patch on Atlanta's North Avenue at Piedmont Avenue is gone. The map splits North Avenue east of the
  junction into two one-way carriageways around a 41 m eye whose pavings lay on top of each other and on the junction
  box at the same height, so the two surfaces fought for the pixels. A short split like that (both ends at the same
  two junctions, nothing joining in between, at most 150 m long, an island under 4 m between the paved edges) is now
  one two-way road on the line between them with the lanes added up, as the world loads (standard 1.7,
  `mergeShortSplits`, `SPLIT`): 11 in Atlanta, 7 in Chicago, 2 in Miami. The ribbons that share a junction box now
  draw exactly the same asphalt there (the resurfaced-section tone and the roughness patches stay out of the box), so
  their overlap cannot be seen. `tools/road-overlaps.mjs` lists every spot where two road surfaces lie on each other
  in any `city.json`.
- Cars stop like cars, and the traffic follows the player like a car. Measured first (no browser, every drivable car
  and the vans' own body spec): from 100 km/h the taxi and the pickup needed 47 m and the others 38 to 44 m, because
  their `brakeDecel` sat below their tyre grip (full pedal was brake-limited, not ABS-limited) and the tyres braked no
  harder than they cornered; braking hard in a bend swapped ends (40 to 60 degrees of sideslip in a gentle 0.3 g bend
  at 80 km/h: the rear braked to its limit while unloaded); the handbrake slowed a car at only 0.17 g (Space barely
  braked). Now: `muLong` (longitudinal over lateral peak grip; `ROAD_CAR_SPEC` 1.15, the Roadster 1), every car's
  `brakeDecel` above its grip, `rearBrakeRelief` (0.7: the rear brakes give way by the rear tyres' lateral use), and a
  handbrake that locks the rear wheels into sliding friction against their velocity (`handbrakeForce`;
  `handbrakeGrip` is gone). 100-0 km/h: coupe and interceptor 33 m, saloon, sedan and the Miami car 35.5 to 37 m,
  crossover 38, taxi and pickup 40, vans 42, step van 45 (`carSpecFor` gives a body 2 m tall or more light-truck
  tyres: `mu` 0.9, 0.84 from 2.7 m); full deceleration 0.1 s after the key; at most 7 degrees of sideslip braking in
  a bend; the handbrake 0.3 to 0.45 g and still a handbrake turn. Cornering grip and 0-100 are unchanged. The
  traffic (`TrafficSim`) took the player for a standing obstacle it saw only 25 m ahead: behind a player at a steady
  50 km/h it surged between 41 and 59 km/h, braking at 9 m/s^2 for 2.7 s of 27; toward a stopped player it slammed
  on at 9 m/s^2 from 50 or 72 km/h, and from 97 km/h it was frozen in place 0.65 m short by the safety rule. It now
  follows the player at the player's speed (from its positions between updates) and sees it along its planned path
  as far as a comfortable stop needs (up to 130 m): the same stops peak at 1.8 to 5.4 m/s^2, the follower holds
  50 km/h within 1 %. Targets as data: `test/fixtures/drive-targets.json`; new suites `test/drive-targets.mjs` (every
  car, one table) and `test/traffic-brakes.mjs` (ten scripted scenes); `nyc-cars` and `miami-car` no longer hold
  their own braking bands; `test/camera-feel-ref.json` re-recorded (the rigs are unchanged, the car they follow brakes
  harder). The traffic step costs the same (0.14 ms per update for 250 cars, before and after).
- The eight model cars carry their detail down the street (`feat/car-detail`). Up close they were already detailed;
  what read as cheap was every car past the nearest three: the mid level (the next ten, out to about 50 m) and the far
  level were a collapse of the whole hero model, which dented and blotched the panels, tore the lamps into shards and
  left the wheels as out-of-round black lumps. Both levels are now built for their distance
  (`tools/blender/export_game.py`, `tools/blender/README.md`):
  - **Wheels** are made again from the wheel's own numbers at each level (`lib/wheel.py` `build_level`): round, with
    spokes, a brake disc and a caliper at mid (24 segments), a rim of bright and dark wedges at far (10 segments);
    the vans' steel wheels keep their dish, hub and vent holes.
  - **Bodies**: each material's sheet of the skin is collapsed on its own with its edges held, left and right alike,
    and every corner takes its normal from the hero skin, so a panel shades as one smooth surface and window, lamp and
    trim outlines stay exactly where the hero has them. At mid the shut lines come back as dark ribbons over the skin
    (doors, bonnet, boot, fuel flap), a tail lamp is the lamp itself with its amber indicator and white reverse
    areas, and the cabin is seat backs and headrests as boxes (`<car>_interior_mid`; hidden behind the engine's
    opaque mid glass until that is drawn see-through). At far a lamp unit is its housing's colour with each head lamp
    and indicator a bright spot where the hero has it, glass and lenses are backed, the mirrors, the grille and the
    bumpers are one solid each, the plates one quad each, and the paint with a van's livery panel is one sheet (no
    gap between them in the middle of a side). A point the collapse throws off the surface is put back on it (the
    corner of the shuttle's rear bumper stood 14 cm out at mid and covered its reflectors). A corner takes the mean of
    the hero's normals round it (`BROAD`: within 8 cm on the mid level's paint, 20 cm at far): a corner that landed on
    a pressing, a closed shut line or a plate recess folded the panel's shading, an X across the vans' sides and a
    crease up their rear doors.
  - The mid level's limit rises from 10,000 to 16,000 triangles (`test/vehicle-model.mjs`); hero stays under 60,000,
    far under 1,500. Large flat triangles take their own normal, so an edge's rounding does not shade across a door.
  - **Hero**: tyres, sidewalls and brake discs carry UVs laid out as the engine's own wheel and take the vehicle
    atlas's tread, sidewall marking and disc machining (`Tyre Tread`, `Tyre Wall`, `Brake Disc`: `TILE` in
    `src/world/VehicleModel.js`); the high stop lamp of the crossover, the pickup and the three vans is a real brake
    lamp (`Brakelight High`: lit with the brakes, left out of the tail-lamp box); the pickup, the vans and the step van
    name their reverse lamps (`Reverselight`: the loader lights those when reversing; a car without keeps the inner
    third of each tail lamp).
  - `tools/blender/build_cars.sh` builds, exports or pictures all eight; `tools/blender/level_views.py` draws each
    level as the engine does, from the views a driver has of another car, and both levels of a switch at its distance.
  - `test/browser/traffic-shots.mjs` takes in-game pictures with the traffic near from saved camera poses, and can
    serve the model files of another commit, so a change to the cars is judged on the same shots.
  - Download: the eight cars' 24 files were 4,103,520 bytes and are 4,584,584 (+481,064, 12 %); mid is about 15,400
    triangles a car (was 9,650), hero and far as before.
  - Still weak: at the far level (drawn from 50 m) a sheet's edge is collapsed with the sheet, so a thin gap can open
    beside a lamp or a window's corner; thinning the outlines alike on both sides and pinning them was tried and
    closed every gap, but bent the vans' roofs and crumpled the saloon, and was taken back. The interior boxes of the
    mid level wait for a see-through mid glass in the engine.
- The street bridges over Atlanta's lowered freeway read as structure (the detailing pass on the entry below).
  Everything under a deck is in its shade: the girders, the slab between them, the fascia's back and the abutment's
  wall over the seat carry normals straight down and their own vertex colours (darker up in the bays, a little
  bounce on the bottom flanges), so the low sun that lit the girders yellow no longer reaches them and the lit fascia
  outside is the bright thing; no shader, material or draw call changed (`geo.Parts.shade`, a flat `WShade` strip on
  the trim sheet, `Buf.geo` reads a piece's colours). `deck-girder` is a precast I-section (top flange into the slab,
  web, bottom bulb with chamfers); each line runs from abutment to abutment, lands on the seat with an end block on a
  bearing pad, stained toward the wall (`deck-girder-end`), and stops at the edge girder of a wider deck it meets, so
  no two decks' girders cross and none pokes out past a fascia; a loose end is closed by a diaphragm. `deck-fascia`
  is a 3 m module with a stepped section, joints, form marks, an anchor plate with a rust weep under each rail post
  and here and there a cast-iron drain outlet with a streak below (`deck-scupper`); its end is closed where a
  barrier stops (`deck-fascia-end`), it goes on to the abutment where the barrier stops short of the wall (no
  parapet there: no collider stands there), and where another deck stands over it or within 1.3 m only its face is
  drawn, in shade. The girders stay near level only; phones keep the far levels. Atlanta desktop bench views within
  0.05 ms of before (inside the run-to-run spread), draw calls unchanged, about +1,700 triangles a view, heap
  +1.4 MB, download +0.04 MB. Colliders and the cities without a cutting are unchanged.
- New York's and Miami's six landmarks stand in their drives, first models from the landmark pipeline
  (`landmarks.py -- --city nyc` with `newyork.py`, `-- --city miami` with `miami.py`, on new shared plan helpers in
  `shapes.py`: the map's parts as masses, a skillion part as a face that leans in). New York: the tapering tower with
  the spire, the faceted glass tower on the park, the square tower with the frame crown and lattice mast, the wedge in
  screens with its ball, the tower in the pale screen with a mast, the deco slab. Miami: the tiered sand tower with a
  lantern, the white oval tower, the curved glass slab, the three bayfront slabs, the old hall's stepped tower, the
  deco hotel with its fin. Both cities are driven at dusk, so the landmarks have a night layer: beside each tile with
  windows a small mask (`tile_<t>_lit.png`: window glass, a number per window, the light), and in
  `city-landmarks.js` (`lightLandmarks`) an emissive term on the same uniforms as the generated buildings' windows
  (the atmosphere's window glow, the lit share, the gain), so the towers' windows come on with the city's; crown
  lights, beacons, screens and neon glow in their own colour. A set without a night layer (Atlanta, Chicago) loads
  and compiles exactly as before (its files rebuild unchanged). New York's rooftop gear and water towers and
  Miami's Ocean Drive neon keep off the landmarks' records; the street screens and shop fronts round the square are
  dealt as before, on the landmarks' walls (skipping those records re-dealt them and moved the square's bench view). The dev page takes `?city=nyc|miami`.
- Miami's six landmarks are detailed (the second Blender pass, on the first models of the entry above), for the
  street at dusk and for the skyline. The condo towers have balconies with depth: at the near level the glass wall
  stands back behind the slab edges and railings under a soffit a floor, between piers; the lower levels show the
  same floor painted flat (a new `balconies` tile). Lobbies are lit glass in a steel frame behind piers. The tiered
  sand tower: glazed bays on the stepped ends of its three wings, and on the shaft a lit loggia behind columns, a
  roof of barrel tiles, a lit lantern behind twelve columns under a ring beam, a tiled cone and a finial. The white oval
  tower: balconies round its curves, glass up the faces of the core on the land side, a glass penthouse inside an
  open ring on columns that stand on the roof's edge, the ring lit inside. The curved glass slab: glass-railed
  balconies on the two long faces between broad white end walls with a glazed slot, which stand on above the roof
  and carry a curved roof plane over a glass penthouse. The three bayfront slabs: balcony floors between piers
  over three open parking decks (parapets, columns, the dark of the deck, a strip of light), plain ends with a
  glazed slot, dark joints at the cores, a canopy with a lit edge at the tower's entrance. The old hall:
  round-headed windows opened at the street, sash windows in reveals, cornices, barrel tiles on every step of the
  tower, an arched loggia, a lit cupola, a balcony over the entrance (a new `stucco` tile: a row each of deco,
  sash and round-headed windows and of roof tiles). The deco hotel: two rounded street corners with a window round
  them, a porch behind pylons with a terrace wall, lit lobby windows and a door in a blue frame under a lit
  transom, a canopy with a neon edge, eyebrows over every row of windows, a banded parapet stepped up to the fin,
  and the fin in three steps with plain bands and lines of neon up its front and edges (no name, no lettering).
  The towers' windows light by homes: on the `balconies` and `glazing` masks a home's rooms come on together and
  a quarter of the homes stay dark (`LIT.frac` 0.8, from 1.0), and every wall starts its pattern somewhere else.
  A model has one outline at all three levels (the slabs' far level alone is simplified, to 2 m), so its walls,
  their uvs and the windows that light are the same on both sides of a switch; walls stay on the claimed map
  outlines (the first models' stood up to 0.4 m outside). A light or a frame in front of a wall stands 0.12 m off it
  at the near level and lies in the wall's plane at the lower ones (the cupola's openings, the fin's neon), so no
  two faces are closer than the depth buffer tells apart at their level's range. The set stays four tiles
  (`balconies`, `glazing` and `stucco` for `slabs`, `curtain` and `punched`). Near 1,374 to 5,597 triangles, mid 172
  to 989, far 133 to 293; the set is a 0.74 MB download (0.26 MB). Atlanta's, Chicago's and New York's sets rebuild
  byte for byte.
- Miami's dune road skips shader work whose result is exactly 0: its ragged edge only near the edge, its crack fbm only
  on a crack and its centre line's wear only on the line. Desktop bench views, alternated A/B in one page load: chase
  -0.2 to -0.3 ms, car -0.5 ms. The pictures are the same within load-to-load noise; the other cities do not use it.
- `loadVehicleModel` registers the cars in the order it was called, not in the order their files finished
  downloading: the traffic's type list (and with it which car each vehicle is) and the livery cells were different from
  load to load, so New York's `avenue` bench view drew one of several fleets (160 or 161 draw calls) and
  `npm run perf` failed at random on "the image changed". Fetches still run in parallel.
- No street tree or lamp pole under Chicago's L: `city.json` `el` (an elevated railway a game builds, one polyline per
  track) is part of the map contract, shifted with the rest by `prepareMapData`, and `Props.underDeck` keeps tree
  crowns, lamp poles, feature lamps and utility poles out of a band 6 m each side of its tracks (its girders and the
  cross girders of its bents out to the kerbs, lowest steel about 4 m up), as it does under road decks. Feature lamps
  and utility poles now keep out from under road decks too. Parked cars still stand under it. Reshuffles the seeded
  prop layout.
- The street bridges over Atlanta's lowered freeway are dressed from the wall kit (they had flat tan boxes for
  barriers, a flat face and one flat grey underside). On the deck: the kit's parapet with its rail, road spray on its
  inner face, the chain-link fence on it, an end post (two pilasters under their caps) where a barrier stops. From the
  freeway: a fascia beam along each edge with water streaks, girders about 2.4 m apart under the slab
  (near level only; farther away a row of them flickered, so the underside is drawn at their bottoms), and the
  abutment's seat on the wall under the deck (the coping upside down) with streaks below it; the wall's pilasters stop
  under it. Everything stands on the line of the barrier's collider (`Cutting.js` hands the decks to `WallKit.js` as
  `net.cutDecks`), so nothing crosses a junction or a ramp's mouth. Two new first-model kit pieces, `deck-fascia` and
  `deck-girder` (`tools/blender/roadside/wall_pieces.py`). A deck's sections come to their near level within 35 m and
  are no bigger than a wall's (28 near slots); phones get the far levels without the deck's fence and blended marks.
  Atlanta desktop bench views +0.02 to +0.14 ms, draw calls unchanged, heap +4 MB, download +0.01 MB. Cities without a
  cutting are unchanged.
- Chicago's six landmarks are detailed (the second Blender pass, on the first models of the entry below), for the
  street and for the skyline. The bundled tower: a deep fin on every column line, louvred plant bands, a row of glass
  boxes standing out of a recessed floor under the top band, collars, ring platforms and dishes on the masts, and at
  its foot the lower buildings in black steel frames, a granite plaza wall and an entrance hall under a glass vault
  with a canopy. The setback tower: stainless fins with depth, a ribbed plant screen under every setback, a spire in
  five lengths, two floors of glass over a terrace under a canopy on the river side. The round twins: balcony bays
  with railings, an open garage of 17 ramp turns with parked cars behind the slab edges, a dark recessed floor,
  rooftop plant (a new `decks` tile). The deco exchange: wings that step at 35, 51 and 62 m inside the map's outlines
  (they stood as tall as the flanks), real piers, a crest on every setback, tall windows and a clock on the street
  front, standing-seam roofs, a plain robed figure on top. The clock tower: pilasters and cornices, balustrades and
  corner obelisks, dials with tick marks and hands (no numerals), a colonnade and a ribbed dome; it now also stands
  for the block north of it (`replaces.name` lists both), joined by two bridges over the court. The diamond tower: the
  top plane faces the right way (it falls from the cut north-west corner to the south-east tip; the first model's
  fell the other way and crossed a notch of the outline), one outline at all three levels (mid 353 and far 65
  triangles, from 28 and 14), a cleft with bright edge lines, diamond panes, a glass base. Every level keeps the
  outline of the level above it (pictures at 380 / 420 m and 1,150 / 1,250 m) and walls stay on the claimed map
  outlines. The set is six tiles (`ribbed` and `decks` in, `slabs` out).
- Atlanta's spire tower: the mid level's crown has the near level's girders (ten rings and two rafters a face, a
  little heavier) in place of five fat rings, so the crown no longer changes at the 400 m switch. Only that model's
  file changed.
- Chicago's six landmarks stand in the drive, first models from the same pipeline (`tools/blender/landmarks/`, now
  one set per city: `landmarks.py -- --city chicago`, the city's models in `chicago.py` on the shared helpers of
  `models.py`; Atlanta's files rebuild unchanged): the bundled tower with two masts, the setback tower with the spire,
  the round twins, the deco exchange with its pyramid, the clock tower and the diamond-topped tower. A landmark may
  replace several map names (`replaces.name` a list: the twins). The dev page takes `?city=`, the picture script and
  the Node test go over every city with a landmarks folder.
- Wall kit: nothing but the face where a cutting's wall crosses a lowered way's own paving (a ramp's mouth, the last
  few cm of the ramp coming up to the ground): a coping lay across the road there like a kerb (`at.mouth`).
  A ramp's mouth is open over its own paving for 5 m past where it goes below the ground (its floor there at the
  ground's height), so the road's straight pieces over the cutting's edge no longer dip under the open ground (a strip
  of grass showed across the ramp at Spring Street and wedges at three other mouths); a street over such a stretch is
  not carried on a deck (three 6-8 m decks at ground height over a mouth are gone, one service deck of 7 m is new).
- Cuttings, the follow-up to the wall kit: the outline's walls run straight (the 1 m raster straightened to within
  1 m, steps of up to 1.5 m taken out, each wall moved out to the farthest point it covers but never over a street,
  sidewalk or building beside it), so the wall kit's face, the ground's edge and the colliders are one line: the
  colliders stand within 0.15 m of the face (they stood up to 1.5 m in front of it, an invisible wall), the top edge
  reads as one straight coping, and no ground ledge hangs over the cutting. The foot barrier has its own collider.
  Every street deck over the cutting has a collider behind each barrier, from just under its surface (a car drove
  through the parapet of a deck at street level and fell into the cutting); that deck's slab and parapets are built with the cutting's walls, kit or
  not, and stop at a junction on the deck (they ran across the crossing street's or the ramp's paving, and the new
  collider shut five street junctions; `test/world-bridges.mjs` now fails on a wall's collider in any driving line).
  The grade check reads the ground a car drives on (it read the ground from before the cut, flat over every lowered
  way) and found three Atlanta ramps at 9-11 %: two ramps that join run level with each other where their pavings
  overlap (the one coming in dipped below the join, and the floor beside the other followed it), and a ramp's mouth
  is no longer cut short where the outline's wall was kept off the ramp's own paving (a 7-12 cm step at the ground). Guardrail (Roadside, every city): none along the strip where a ramp runs beside another carriageway's paving
  (within 6 m; that strip is painted), so a rail starts only after the two have drawn apart; a one-lane ramp's rail
  stands 1.2 m past its paving (0.5 m before), and a guardrail's colliders stand back so their road side is the
  rail's (on a run at an angle to the axes a box's corner stood up to 1 m out into the road). Atlanta keeps 7.8 km of rail (8.8 km before), Chicago 5.1 (5.4),
  Miami 0.19 (0.30).
- Wall kit: a section coming near fills its near level one per frame (it waits at its far level for its turn; a camera
  that jumps fills them all at once), so driving no longer hitches when several fill together. Undersides over the
  cutting (decks, raised buildings) are plain shaded concrete, without the face tile's warm streaks.
- Buildings read as buildings from the driver's seat (Buildings.js `style.massing`, opt-in; the city kit turns it on
  for the desktop tier, phones keep the old geometry; New York and Miami, which dress their own buildings, say
  `massing: false`: it cost them 0.2 ms a bench pose, on pages already at the edge of their frame budget). Measured first: the near detail already
  follows the car (every Atlanta building within 150 m of the Connector, Peachtree Street or the Old Fourth Ward is in
  a detail cell showing its near level), so what read as boxes was the massing, the tops and the light: one prism per
  footprint with a 0.7-1.6 m parapet whose window texture ran through it and an 8 cm coping, no ground floor on a
  building without shops, every floor of a glass tower alike, every shaded face lit the same, and the opaque band at
  the top of a glass tower never built (its line sat inside the `!curtain` branch). Now, in the merged base chunks (no
  new draw call): a glass tower 30 m and up ends in a louvred crown band (its top floor and the parapet), from 60 m a
  crown screen 3-9 m high that hides the plant, its plant room is louvred too, and it stands on a recessed lobby
  (glass 1.8 m in, stone columns at the face, a soffit); towers get corner piers; parapets are a plain attic band
  under a coping that grows with them (to 0.4 m out and 0.6 m deep); every other building gets a stone base course
  and, without shop fronts, glass doors under a canopy on its longest street wall. In the shader
  (`createFacadeMaterials(tex, pbr, { massing })`, the `FACADE_MASSING` define): a louvred mechanical floor every 12-24 floors up
  a glass tower (band-limited, its mean at a distance), and the street-canyon light: the lowest 16 m of every wall
  get less sky light and a warm bounce from the street.
- Buildings, second pass (same `style.massing`): depth on every floor near the car, as geometry. A building's facade
  type (`facadeType`) picks its relief: glass with full-height fins, glass with sunshades at each floor line, ribbon
  windows between spandrel bands, a concrete egg-crate grid, precast piers and ledges, brick piers, a residential
  tower's balconies on every floor, floor bands, steel columns; one box per bay or floor line, 0.3-1.5 m deep, on street
  fronts and towers, appended to each detail cell's near walls mesh (`RelBuf`, the `FACADE_RELIEF` define; no new
  draw call, and the shadow passes draw only the walls part, so relief casts no shadow), folding each box into its
  wall in the vertex shader before it is thinner than a pixel and a half. Buildings named parking, deck or garage are open decks near the
  car (slab bands at each floor, a dark inside, parked cars; in the relief buffer, so only their roof casts a shadow). Houses get a gable or hip roof, a chimney, a
  foundation course and a porch (deck, steps, posts, roof, door). Roofs over 15 m carry a metal plant screen (opaque), a stair
  bulkhead and cooling towers, each placed by name (`rooftopPiece`, `opts.roofKit`) so a Blender kit can replace it.
  Light and age: the 16 m canyon darkening is replaced by sky occlusion baked per wall end from the neighbours'
  heights and distances (`BuildingHeights`, a 2 m raster of every top; no per-frame cost), and rain streaks run under
  sills and ledges; the sky term dims only diffuse light, by at most 30 % and in the lowest 10 m, never glass or upper floors. Entrances
  now also go on shop buildings of three floors and up, and with the base course and a tower's base band they are near
  level relief; towers 40 m and up get corner piers; the attic band is on street walls only. Room found first: a wall
  hidden by a neighbour as tall (a party wall) is not built. A cell draws relief only where it draws near walls,
  windows or a deck anyway. Cost against 647ec15 at the Atlanta and Chicago bench poses (1920x1080): at most +32k
  triangles (Chicago el), +0.1 to +0.3 ms, at most +4 draw calls (Chicago lake); New York and Miami keep `massing:
  false` and are unchanged.
- Bridge rules are a stage a city opts into (`roads.bridgeRules`, implied by `roads.cut`): Atlanta builds its bridges
  by the full standard; New York, Chicago and Miami keep their mapped decks at their layer heights (as at the four-city
  round) until their own pass, so the Lincoln Tunnel Expressway stays under West 38th and 39th Street.
  `test/world-bridges.mjs` judges the cities on the rules and prints the others.
- Atlanta's retaining walls wear the Blender wall kit (`WallKit.js`, `MapWorld({ walls: { kit, near } })`, loaded only
  by a city that turns cuttings on): the ribbed face cut to each wall's height in panels that differ, pilasters at the
  joints, coping, the foot barrier beside a carriageway, a parapet with rail near a street or the chain-link fence
  elsewhere, nothing under a deck, drains, streaks, grime, patches, vines and lights on the tall walls, all seeded from
  position. Deck and raised-building undersides over
  the cutting take its plain concrete, and a street's deck over the cutting at its ground height, which had no
  structure and showed the sky from below, gets a slab and parapets; Roadside's guardrail stays off where a wall's barrier stands. Two draw calls,
  near and far levels (the near level built for the sections near the camera only), the far level casts no shadow;
  phones get the far level everywhere. `?nowalls` leaves it out.
- Atlanta's designed map (world standard rule 0): the Downtown Connector's interchanges as a level designer would
  build them, written as an edit list in `samples/atlanta-drive/map-edits.json` (each edit: what the map says, what
  the game builds, why, and its steps on the map's ways) and applied to the baked `city.json` by
  `node tools/map-edits.mjs <city.json> <edits.json>` (run it again after a re-bake; an applied step is skipped). The
  map's 29 ramps (145 pieces, 15 km) become 14 the game builds (75 pieces, 6.6 km): on and off at Spring Street,
  Williams Street, Pine Street, Courtland Street, Freedom Parkway, John Wesley Dobbs Avenue, Irwin Street, Edgewood
  Avenue and Martin Luther King Jr. Drive. Not built: ramps that lead only off the map, the collectors beside both
  carriageways, a loop ramp, ramp decks across the cutting; two ramps cross the Spring Techwood Connector at a
  junction, the Irwin Street exit ends at Irwin Street beside its on-ramp, and Courtland Street SE crosses Decatur
  Street at a junction instead of a 36 % viaduct. Atlanta now has no deck steeper than 6 %.
- Cuttings: a ramp under street decks stays down between them like the main line (no hump), and stays up beside a
  street it runs along or joins until its cutting clears that street's paving; a ramp stays level with the main line
  while their pavings overlap (a merge's lane and taper included); the floor under a main carriageway at full depth is
  its own height out to one floor cell (2 m) past its edge, so the step to a ramp beside it falls outside its
  lanes, and a ramp's piece at street level is no floor (no blend toward a ramp beside it). A ramp's walls stand 3 m
  past its paving (`CUT.shoulder`), a carriageway's 1.5 m.
- `test/world-bridges.mjs` checks the grade a car drives on every road over 5 m steps (a deck, the ground or a
  cutting's floor): a ramp no steeper than 8 % (`CUT.rampGrade`), nothing steeper than 12 % (`BRIDGE.hardGrade`).
  Judged for Atlanta; printed for Chicago (13 roads, decks up to 59 %), New York (1) and Miami (1), a later stage.
- World standard rule 0: the real map is the reference and the standard's logic decides what is built; where they
  conflict, the map is simplified, merged, moved or dropped by data steps with a reason each.
- Cuttings cost less: the floor is drawn in 8 m cells and the ground in its lattice cells, each cell cut by only the
  outline edges that cross it; the ground cells the outline splits are one mesh of their own (`ground-cut`) so the
  ground's tiling gains no draw calls. `wallRuns()` in `Cutting.js` gives each retaining wall run as a polyline with
  its foot and top heights (what a wall kit places along); the walls are drawn from it.
- Traffic joins its lanes by a ground road's real surface height where a cutting lowers it (a street's deck over a
  lowered ramp no longer joins the ramp below it).
- Cuttings (world standard rule 2.1c), opted in by Atlanta (`roads: { cut: true }`): where a street's bridge crosses
  the freeway, the freeway is lowered 6.2 m into an open cutting with a paved floor, retaining walls, a barrier and
  colliders, and the street stays flat; where the freeway's own way is a bridge it keeps its viaduct. The ground
  surface carries the cutting (`CutSurface` in `Terrain.js`, built by `src/world/Cutting.js`), so cars, traffic,
  props, the roadside kit and the map read the floor. `test/world-bridges.mjs` checks it. Other cities keep rule 2.1b.
- Cuttings are holes with a footprint (rule 2.1c): every road over one that is not lowered is carried across on a
  flat deck at its ground height (`bridgeOver` in `Cutting.js` cuts its way into pieces 3 m past the edge), a
  ramp climbs to its street at no more than 8 % (`CUT.rampGrade`) and a street deck over a crossing it leaves short
  is lifted by the rest; the main line's viaducts are raised as a whole; a lowered way that ends at the map's edge
  stays open through it; no park, plaza or car park is draped on the floor. A building raised over a road the
  cutting lowers sits at street level, and every raised building in every city gets a plain concrete underside.
- Bridges follow the world standard (docs/WORLD_STANDARD.md section 2): a deck is raised only where a street, ramp,
  lower deck, service road, track, low roof or water passes under it, at its clear height plus its depth, level over
  what it crosses; a bridge way that ends up on the ground is built as an ordinary road (Atlanta 39 of 93, Chicago 91
  of 214, New York 4 of 12, Miami none). Barriers stand outside the paved width; piers keep off roads, sidewalks,
  tracks and buildings; no tree or lamp stands in a deck; service ramps inside buildings are not built.
  `RoadNetwork` takes `buildings`; `BRIDGE` gains `clear.roof` (0.5 m) and `lowRoof` (12 m: a taller footprint under a
  deck is the map's overlap, not something to climb). New `test/world-bridges.mjs` checks every baked city. Pinned
  counts in `test/world-build.mjs`: colliders 7986 to 8275, trees 1202 to 1546 (the tree stream shifts once a tree
  under a deck is dropped). A deck between two things it passes over does not sag: along pieces joined end to end it
  comes down at no more than the grade and stays level where it cannot touch down (the Gulch viaducts dipped to the
  ground between the tracks); a street or track under a deck gets a deck vertex at each edge, so the climb starts there.
  `test/world-bridges.mjs` also fails on a sag and prints, without failing, the decks steeper than the grade.
  No cliff where a climb meets a deck held up by something else: the sag fill counts as a clearance bound when a
  piece's grounded ends are pinned, a climb that meets a higher deck gets the grade that deck needs (Chicago's ramp off
  the lakefront deck was a 238 % cliff, now an even 23 %; Courtland Street SE and East South Water Street are back
  under 6 %), two layers' decks over the water meet at the grade, and a deck the map's box cuts off keeps its height
  to the edge (`RoadNetwork` takes `bounds`).
  Rule 2.1b, where a bridge cannot climb (`BRIDGE.maxGrade` 10 %, `BRIDGE.raiseReach` 400 m): a street bridge that
  cannot reach its clear height over a freeway, a track or a service road within 10 % is built on the ground, and
  the freeway it crossed becomes the bridge, raised up to 400 m along it with every ramp that joins it (Atlanta's
  Downtown Connector is one viaduct through downtown, Baker, Piedmont, Ralph McGill, Courtland, Andrew Young, Ellis
  and the Gulch viaducts are streets on the ground); a street bridge crossing a raised freeway goes on the ground
  too. Over water, another street, a lower deck or a roof, or in a freeway structure, a bridge keeps climbing and is
  listed. Rails are flush in the street at a level crossing; a pier never stands on a lower deck. `RoadNetwork.swap`
  names the ways moved; `test/world-bridges.mjs` fails on a deck steeper than 10 % with no reason and on a street
  put on the ground under a deck that does not clear it.
- Atlanta's six hand-built landmarks stand in the drive (`samples/shared/city-landmarks.js`, the kit setting
  `landmarks`): the four towers, the capitol and the stadium replace the generated blocks of the map records they
  stand for (121 records claimed before the world is built: every record with the landmark's name within its
  footprint radius and any other whose centre lies inside those outlines; they stay on the corner map). One
  mesh per tile (one material each, textures loaded once across the six files) holds every level, its index buffer
  rewritten when a level changes; the level
  follows the camera's distance (near to 400 m, mid to 1,200 m, 2.5 % hysteresis), phones never load the near level
  and cast no shadow from them. The claimed outlines are the colliders. `/dev/landmarks.html` loads through the same
  module. Other cities load none of it.
- The road reads as worn from the driver's seat, and a downtown freeway has traffic on it. Seen at 1.2 m in a lane,
  the earlier detail pass (sealed cracks, paving joints, rumble strips, markers) is mostly too fine to read at speed;
  what read were the patches, the tyre tracks on asphalt and the concrete's sawn joints, and the concrete freeway was
  otherwise clean from edge to edge. Added as an option, `wear` (`createRoadMaterial(..., { wear })`, the define
  `ROAD_WEAR`, detail tier only; off, it compiles to nothing): a city sets `roads: { wear: true }` in its world
  options (MapWorld passes it on; the city kit turns `detail` off on phones, which turns the wear off with it). Atlanta and Chicago have
  it; New York, Miami and every phone tier compile none of it (it cost them 0.07-0.14 ms a view). It draws wheel
  paths that come and go along the lane, a paler crown between them and a blotchy oil-drip stripe down the middle
  (milder on streets), tyre rubber in the last 25 m before a stop line, a tar-sealed paving seam beside a street's
  lane line in stretches; on concrete a wider spread of slab tone, the odd replaced slab (paler, clean), transverse
  joints overbanded with tar in stretches and tining grooves as relief within a few metres; lane paint worn per dash
  and in blotches where tyres cross it; a band of road dust along freeway edges and past a street's gutter pan,
  darkest in a soft contact band at the barrier, wall or kerb; and roughness in patches about 10 m long, so the low
  sun's streak breaks up. With it, a city without asphalt photos (Chicago) has the procedural
  canvas's repair rectangles flattened: tiled every 8 m and tripled in brightness by Chicago's road colour, they stood
  in every lane as hard pale boxes. Every term is band-limited by its
  pixel footprint (`node test/browser/flicker.mjs` passes). Traffic: the respawns never ran in Atlanta, Chicago and
  New York. Nothing gave `Traffic` a camera, so the simulation had no view frustum and counted every point within
  340 m as in view, which with those cities' 250-270 m spawn radius was every candidate; the fleet stayed where it
  spawned at load. `Traffic` now takes the camera MapWorld's system gives the atmosphere. Respawns favour freeways:
  a share appears far ahead in view on a freeway (170-360 m, grown in over 0.6 s so nothing pops) and is kept there
  to 640 m, and with the camera on a freeway most respawns go to it, ahead and just behind. Atlanta's desktop tier
  has 160 cars instead of 110 (`FREEWAY_CARS` in the city kit; `?traffic=<cars>` sets the count of any city).
- Roads under something are on the map, and through roads keep their lanes. The bake dropped every way tagged
  `covered`, `tunnel` or below ground, so Atlanta's Downtown Connector stopped under each street deck and under the
  Civic Center station (bridge piers stood in the holes), and streets stopped under railways and buildings in every
  city; `tools/fit-roads.mjs` cut the Connector to one 4.5 m lane under the station and Chicago's streets to one lane
  under the elevated stations. Now a short run of a through road under something is kept (`u: 1`; `UNDER_KEPT`,
  `COVERED_RUN` 300 m, met by a road under nothing at every end, no lower deck), and a road of tertiary class and up
  keeps its lanes: a building on them is raised 5 m over the road (crossing its centre line, on a freeway, or a
  low one from a side, `BUILDING.span`). A one-way `trunk` is an expressway (shoulders, no sidewalk) only when the
  map says `expressway` or `motorroad` (`ex: 1`, `roadStyle`): Alton Road, North Avenue, Northside Drive, Piedmont
  Avenue and Juniper Street are main streets with sidewalks again, and the roadside kit leaves them alone. The four
  `city.json` were patched, not re-baked (the bake's new `bakeRoads` on the same boxes' roads fetched on 6 December;
  see each CREDITS): Atlanta 32 pieces (1,076 m), Chicago 12 (880 m: the Eisenhower under the old post office and its
  loop ramps, Ida B. Wells Drive, Harrison Street), New York 1 (West 41st Street, 111 m); 19 ways back to their
  lanes, 11 buildings raised. A run that meets a lower level is judged along its own street (its name, ended on the
  ground, at a street kept, or at a junction under a road above, where it is moved up onto that road): Chicago's
  Illinois Street, Hubbard Street, Grand Avenue and Rush Street reach Michigan Avenue at street level instead of
  stopping one block short, and Post Place reaches Wacker Drive (17 pieces, 449 m; Lower Michigan, Lower Wacker and
  the other lower levels stay out; nothing changes in the other three cities). A piece kept under something is
  no longer dropped when shorter than 2 m, and the fit no longer cuts back a road's end where such a piece goes on. `test/world-standard.mjs` checks that no freeway-class way is narrower than its lanes and
  that no motorway end meets nothing. The corner map draws ramps as thin as service roads, so a freeway reads as one
  road.
- Freeways have their roadside: `src/world/Roadside.js` places the Blender roadside kit (`samples/public/roadside/`)
  along every freeway of Atlanta, Chicago and Miami by the rules in docs/WORLD_STANDARD.md section 5 (`ROADSIDE`
  in `standard.js`): median barriers, guardrail with terminals, sign gantries and cantilevers 200 m before each exit
  with plain-text guide panels painted in code, an exit sign and five impact barrels (LooseProps, knocked over) at
  each gore, light poles every 60 m (their heads in the lamp pool; the engine's own lamp poles leave these roads),
  speed limit and merge signs, delineators on ramp curves (desktop). Nothing of the barrier kind on a deck (read at
  run time with the new read-only `RoadNetwork.deckClearance(R, s)`). Three draw calls (BatchedMesh), three levels by
  distance, shadows only from the pieces near the car (`ROADSIDE.lod.shadow`); no gantry under a building that
  spans the road; barriers, rails, towers and poles collide. `MapWorld({ roadside: { kit, near, thin } })`; the city demos
  load it (`?noroadside` leaves it out; Night NYC opts out). `test/roadside.mjs` checks the placement on the three
  cities.
- The road surface reads as a road from the driver's seat (`src/world/RoadMaterial.js`, moved out of RoadNetwork.js).
  The photo asphalt's cracks, tiled every 3 m, lined up into one endless crack down each lane: texels much darker than
  their neighbourhood are lifted out, and sealed transverse cracks (wandering, broken, glossy) and longitudinal paving
  joints beside the lane lines take their place. Patches, tyre tracks and resurfaced sections now differ in roughness
  and relief as well as tone (a derivative bump, near the camera only), so a low sun or a lamp picks them out. Kerbed
  streets get a 0.45 m concrete gutter pan with joints, kerb faces darken toward the road and vary stone to stone;
  freeways get lighter shoulders with rumble strips, raised reflective markers on the lane lines and an oil band down
  each lane and a ragged verge; decks a steel finger joint every 32 m. Atlanta's motorways are
  concrete slabs with sawn joints (`roads: { freeway: 'concrete' }`). The phone tier keeps the tone, patches, gutter
  and shoulders and skips the rest (`roads.detail`); a city without photo asphalt (Miami's phone tier) is twice as
  light. New York's street layer drops its own joints and transverse cracks (the engine draws them now).
  `test/browser/flicker-move.mjs` also runs on atlanta-drive (`--page=atlanta-drive`: downtown, merge, skyline).
- Atlanta's trees are the South-East's and have a hero level. `buildTreeMeshes` (MapWorld `vegetation`) takes
  `species: 'southeast'` (willow oak, water oak, southern magnolia, crape myrtle in flower, dogwood, loblolly pine,
  with their own street, park, wood and OSM mixes; `SPECIES_SE`), `leaves` (an image of baked twig cards and a bark
  strip that `makeVegAtlas(seed, leaves)` draws over its leaf regions and its dark bark) and `hero: true` (within 42 m of the camera a model with
  three times the cards at 0.62 of the size and three times the twigs, cross-faded with the regular level between 30
  and 42 m by complementary dither; `createVegMaterial`'s `near` fade). The cards are modelled leaf by leaf in Blender
  (`tools/blender/vegetation/leaf_cards.py`, `samples/public/atlanta/trees/leaf-cards.webp`, 0.36 MB): each species' own
  leaf outline with a petiole, a folded midrib and painted veins, a few worn and yellowed leaves, twigs that taper to
  buds, pale shoot tips on the water oak's card (the flower tint turns them into blossom on a crape myrtle, which
  wears that card), loblolly needles in sheathed threes with cones; the bark is a relief of plates and furrows with
  lichen and a mossy foot that wraps left to right. A tree point
  in `city.json` may carry a park kind (`[x, z, 'wood']`) and then takes that park's mix. Atlanta's Connector woods
  stand only on the outside of each carriageway and 4 m clear of every freeway and ramp (none in the median any more).
  New York, Miami and Chicago draw exactly as before.
- Frame rate as a console game offers it (`Engine` `frameRate` / `setFrameRate`, header "Frame rate"): 60, 30
  (substeps raised so the simulation keeps real time) or 'auto', 60 that drops to 30 for the browser session when 60
  cannot hold with no lower resolution step left to try: on the lowest, or holding after a step down that bought no
  time (`AUTO_FPS`: two 5 s windows of such ticks over 5 % late after the first 5 s; no climb back; Miami at
  3440 x 1440 settles at 30 in 12 s, where a held step made it 42 s in some loads). Desktop tier 'auto', mobile 30; the pause card has a "Frame rate" row (Auto / 60 / 30); `?fps=` overrides
  it (the demos' old `?fps=<n>` cap is gone); an automated browser runs uncapped. `test/frame-rate.mjs`;
  `played-frame --route --fps=` reports the mode, the drop, late and even ticks and simulated seconds per second.
  Since replaced by the steady 30 standard above: no 'auto' or 60 mode and no frame-rate choice for the player.
- Every road in the four cities follows the world standard (`src/world/standard.js`, docs/WORLD_STANDARD.md):
  `roadStyle` reads lane widths, default lane counts, shoulders, parking lanes and sidewalks from it (its own table
  and guesses are gone). A one-lane freeway ramp is 8.2 m paved (a 4.6 m lane, 1.2 m and 2.4 m shoulders; was 3.7 m),
  a main-road ramp 5.5 m, a service road 6.0 m two-way and 4.5 m one-way (was 3.0), an alley or driveway 5.0 / 4.5 m
  (was 2.9); nothing drivable is under 4.5 m. Freeways get shoulders (1.2 m left, 3.0 m right), and so does a
  one-way trunk carriageway, an expressway (0.6 m and 2.4 m, no sidewalk; Atlanta 32, Miami 46, Chicago 34, NYC
  none; a two-way trunk stays a main road with 3.4 m sidewalks): paved, outside the lane frame and its edge lines
  (road shader `aRoad3`, traffic lanes, merges: ramp traffic drifts off the main road's shoulder into the acceleration lane, which keeps the ramp's paved width). `tools/fit-roads.mjs` (run by the bake,
  and once on the four baked maps) fits the roads between the buildings on the map data, so nothing is added at load:
  car-park lanes are dropped (NYC 12, Miami 124 were still in), ways mostly inside a building dropped (Atlanta 25,
  NYC 2, Miami 2, Chicago 8), driveway ends trimmed at the wall (43 / 11 / 17 / 127), roads narrowed to what fits
  (parking lanes first, then shoulders, then lanes; 222 / 9 / 65 / 194), service roads with no room for 4.5 m dropped
  (15 / 0 / 10 / 39), a building a street runs under raised to 5 m over it (4 / 1 / 0 / 8), freeway shoulders
  narrowed beside another carriageway. `test/world-standard.mjs` checks the four cities. Chicago's phone tier
  draws its parked cars in Props' light batch (`trafficHd.parked: false`) and narrows its shadow map to 60 m (was
  80): its `el` view is 1.25 M triangles (1.3 M ceiling), with more parked cars on kerbs the dropped driveways freed.
- The city picker's Chicago card says 3.5 MB (was 2.8): the first-play download with the enlarged map, as
  `tools/city-cards.mjs` measures it (the card picture is unchanged).
- `MapWorld` cuts the rails and the waterfront's seawalls and pier dressing into 320 m tiles, as it does the buildings
  and sidewalks: each was one mesh across the whole map, drawn whenever any of it was in view (in Chicago's `el` view,
  looking north up Wells Street, the harbours 1.5 km behind the camera cost 250 k triangles). Shore's rule that hides
  the pier dressing beyond 1.6 km now applies per tile. Pictures unchanged in every city's desktop bench views; the
  roads stay one mesh (their coplanar patches and markings depend on its draw order). Chicago's phone tier also
  narrows its single shadow map to 80 m around the camera (was 130 m): long shadows past about 120 m ahead are gone on
  a phone, the nearer ones are sharper. Chicago's phone `el` view is 1.27 M triangles (1.3 M ceiling; it was 1.56 M
  with the enlarged map).
- Chicago's map grows from the 1.6 km square to the part of town a driver expects: east to the lake with Lake Shore
  Drive, the harbours and the base of Navy Pier, north to Grand Avenue, south to Roosevelt Road at the south end of
  Grant Park (x -800..1500, z -1100..1750 m around the same centre; 2,035 buildings, was 1,134). `tools/bake-map.mjs`
  takes `--box minX,minZ,maxX,maxZ` for a rectangle (buildings fetched in pieces of 900 m or less); the square bakes
  are unchanged. The spawn is pinned to Lake Street at Dearborn, so the start and the bench poses stay where they were;
  the filler ring keeps off Navy Pier and the water works' park (Grant Park is in the map now). Map download 0.74 to
  1.39 MB; the desktop bench views stay within every budget (el 1.51 M triangles of 1.6 M); on the phone tier the
  frame time stays within (el 2.9 ms of 5) but the triangles go over the 1.3 M ceiling (el 1.56 M, was 1.26 M).
- Chicago's lake shore is the lake's own OpenStreetMap water area (`bake-lake-el.mjs`), not a shore guessed from the
  parks: Navy Pier, the water works' landfill, the river mouth, the breakwaters, Monroe and Burnham harbours and
  Northerly Island now stand where they are. The lake is flooded on the 2 m mask from the east corners up to the shore
  ways and the banks of the river and harbours (every water area over 2 ha), and never enters those, so a gap in a bank
  cannot let it into the town. No street is left in the water without a deck. The 1.6 km box ends west of the shore,
  so the corner map shows the lake only once the area grows.
- `tools/bake-map.mjs` keeps a building whose centre is within 30 m outside the box (was: inside it), so towers on the
  edge stay: Chicago gets back River Point (222 m), the Blue Cross-Blue Shield Tower and Library Tower (1,080 to 1,134
  buildings; the farthest wall is 62 m past the edge). Chicago rebaked from fresh OSM data with this rule, then
  `bake-lake-el.mjs` as before; the Willis Tower is 442 m (was capped at 400).
- `tools/bake-map.mjs` drops parking aisles and drive-throughs (`service=parking_aisle|drive-through`): lanes inside car
  parks, drawn as streets in the city and on the corner map. Taken out of Chicago's (40) and Atlanta's (961) maps in
  place; Atlanta's load-time filter in `prepareAtlanta` is gone.
- `tools/bake-map.mjs`: a height from `building:levels` is 3.2 m a level to the 8th, then 4.05 m a level for
  non-residential buildings (`levelHeight`, also used for `building:min_level`, so stacked parts stay joined). Measured
  on OSM buildings of 8+ levels with both tags: offices run 3.9-4.05 m a level in Chicago and Atlanta (3.5 in New
  York), so towers known only by their levels came out about 20 % short. The height cap is 450 m (was 400: the Willis
  Tower is 442 m). Chicago's and Atlanta's maps were rescaled in place where the old rule made the height (193 and 159
  buildings; Truist Plaza 193 to 237 m, the Civic Opera House 145 to 177 m); New York and Miami are unchanged.
- The cities' corner map draws each road at a width from its lanes, not its class: every carriageway was its
  class's full width (a motorway 18 m plus a 5 m casing), so a freeway's several one-way carriageways and ramps
  merged into one band (at Atlanta's spawn the Downtown Connector filled about half the map), and service roads were
  street-wide. Now 2.5 m + 2 m a lane, at most five lanes (a one-way carriageway counts its own lanes), service roads
  2.5 m; colours and draw order stay. `getMinimapData()` gives each road's `roadLanes`; `Minimap` takes
  `data.roadWidths` (added to the strokes' widths) and a dash per stroke. Chicago's L (city.json `el`, 68 tracks) is
  on its corner map as a dashed railway. The pale blue strokes on Chicago's map are real roads in its trunk colour:
  the ramps in Wacker Drive's median down to Lower Wacker (trunk_link; the lower level is not baked) and the
  Eisenhower Expressway; drawn 16-18 m wide they read as water, now they are narrow ramps between the carriageways.
- Atlanta's map: a phantom freeway is gone. `prepareAtlanta` joined the Downtown Connector's gaps with pieces that
  shared their end points with the carriageways beside them, and `prepareMapData` shifts every road's points in place,
  so those 8 points moved twice (by the spawn offset, 1.3 km to the north-west): a fan of motorway ran diagonally
  across downtown, drawn as asphalt in the city and as orange bands on the corner map. The joins now copy their
  points. Also dropped at load: Atlanta's 953 parking aisles and drive-throughs (49 km, beside 121 km of streets),
  which drew every surface car park as a block of streets in the city and on the corner map. Bench views (desktop):
  draw calls 204-211 to 210-219, triangles 2-3 % fewer; minimap polylines 3585 to 2624.
- The city kit's bench `settle()` puts the world clock back after its streaming updates. Each update moved
  `world.time` 16 ms, and the count depends on how long the pose's tiles took to build, so the tree wind (and water)
  showed a different moment on every load: Atlanta `downtown` (desktop) read mean 0.37 to 0.89 between fresh loads
  (0.9 to 3.6 % of pixels over 8, all in the street trees' crowns), over the image limit in some perf runs. Now four
  fresh loads give the same hash (mean 0.000). Atlanta's golden images show the trees at the fixed moment.
- Traffic builds every ring type's shared HD / mid geometry at load (`Traffic.warmHD`, under the loading screen),
  not in the frame a car of that type first comes near: one HD build is 21-54 ms of script. That build was both
  played-frame hitches: Atlanta 0.3 s after ready and Chicago at 6.4 s (not its motion blur: the profile of that
  frame is the build). The ring meshes still appear in the frame they did (the picture guard holds). Longest played
  frame, five runs: chicago-drive 39-68 ms (2 of 5 over 50) to 18-23 ms, but one run had a 72 ms frame at 0.0 s after
  ready, another moment; atlanta-drive 49-54 ms (3 of 5 over 50) to 20-22 ms. The cost is at load: about half a
  second in the cities with more code-built types in the mix (perf, desktop, three alternating rounds with and
  without the builds: new york 3.9-4.0 to 4.4-4.8 s, miami 4.5 to 5.0-5.3 s), 0.2-0.4 s in chicago and atlanta, and
  21-24 MB more JS heap on desktop (the geometry play would have built type by type, up front). Tried and dropped:
  the builds as a `late` load job, one per task in the load's waits; in the same three rounds it read new york
  4.4-4.9 s and miami 4.9-5.1 s, no gain over the plain block for a new core option.
- Miami's buildings are built in Web Workers. The plugin (`samples/miami-drive/buildings.js`) claims its footprints
  on the main thread as before, then hands the tiles to up to four module workers (`buildings.worker.js`, the same
  `buildTiles` code from `building-geometry.js` on the same data, the world's ground from the new `world.groundData()` /
  `groundQuery()`)
  and the load goes on; the meshes join the group in the old order when the workers answer. The geometry is
  byte-identical (the picture guard holds). Without `Worker`, with `?bldworkers=0`, or when a worker fails, a job runs
  on the main thread. Main-thread time of the buildings falls from 1.60-1.67 s to 0.42-0.52 s and Miami is ready
  about 0.9 s sooner (5.47-5.54 to 4.55-4.61 s on the dev server, three loads each). New in core: `loadJob(promise)`
  registers load work running off the main thread, and `engine.warmUp()` waits for every registered job
  (`loadJobsSettled()`) before it compiles. `GeoBuf.pack()` / `GeoBuf.from()` carry a filled buffer from a worker.
- `GpuParticleSystem` runs its compute pass on the first update even with nothing alive (0 rows), so its two programs
  compile in `engine.warmUp()`'s dry frames. Before, they compiled at the first spawn: in play when Night NYC's steam
  had not puffed before the loading screen closed (`played-frame`: 4 compiles in play in 2 of 6 runs).
- Occlusion culling (`OcclusionCuller`, render layer; MapWorld `occlusion`, tier key `world.occlusion`: on for
  desktop, off for phones; `?noocclusion=1` off in the city kit). Each streamed building tile records its outer walls;
  every frame the walls facing the camera, in tiles inside the view and big enough to cover a screen tile, are
  rasterised on the CPU into a 192-wide grid of farthest wall depths, and the main camera skips an object whose whole
  box lies behind it. Conservative: the picture is the same hash with it on and off in every city pose (Night NYC's
  square pose differs from itself between two captures, culler or not), shadows are untouched. New York hides 59-81 of
  136-163 tested objects (mostly far building tiles); GPU 12.07 / 12.0 / 12.8 -> 11.8 / 11.58 / 12.19 ms (`npm run
  perf`, against the baseline); the played frame's median 10.6 -> 9.9 ms (`played-frame`, three runs each). Main
  thread: 1.0-1.2 ms per frame (3.8-4.5 ms with Chrome's 4x CPU throttle). Off on phones: there it was 3.8-4.7 ms at
  4x for 0.1-0.2 ms of GPU. Miami's own buildings (samples/miami-drive/buildings.js) record no walls yet: there it
  hides nothing. Off in Chicago for now: driving its poses, one view under the L lost a few pixels of a building's
  near-level walls with it on (cause not found). Atlanta and New York: no picture change in 20 moved and turned
  views per pose. Off in Atlanta too: it saved nothing there (downtown -0.25, merge +0.06, skyline -0.06 ms of GPU),
  so New York is the one city that runs it.
- `engine.warmUp()` compiles every program the first frames use at once, under the loading screen. 12 dry frames
  record each draw (material, object, bound target, shadow and post passes) without issuing it, then one
  `renderer.compileAsync` per target, plus the whole scene under each target a scene pass draws into (objects off
  screen or hidden compile too), so the driver links them in parallel off the main thread. Before, `compileAsync(scene,
  camera)` compiled for the screen, not for the G-buffer target the scene pass draws into: most programs still
  compiled one by one in the warm frames. Once all are linked each program's first use (three's info-log check) runs
  there too: a program no warm frame drew blocked its first frame in play. Main-thread time blocked on programs at load
  falls from 0.59 to 0.17-0.28 s (New York) and 0.86-0.90 to 0.44 s (Miami); Miami is ready about 0.45 s sooner (6.05
  to 5.6 s, three loads each), New York about as before (its warm-up waits on the GPU, not on shaders). The longest
  frame of a played drive falls from 125-150 ms to 23-33 ms in both cities. New `states` option: functions that switch
  on a state play reaches (a pass that comes on at speed) and return its undo, compiled in the dry frames too
  (`GameShell.ready({ states })` passes them on). The city kit's motion blur uses it and is now kept and toggled with
  `enabled` instead of removed and re-created at 22 m/s, which compiled its four programs in play. `played-frame` now drives both cities (Miami past 22 m/s) and reports the longest frame, the frames over
  50 ms and the top speed. It now fails on any frame over 50 ms (`bench/budgets.json` "played", `longest`) in place of
  the p95 budget, which with vsync off measured frame pacing (long and short frames alternating while the GPU queue
  drains), not heavy frames; the p95 is still printed.
- City picker: the landing page (`samples/index.html`) shows the cities as cards (picture, name, one line, "about N MB")
  and downloads nothing of any city until one is picked; the page is plain HTML with no engine import. The list is data,
  `samples/shared/cities.js`; `node tools/city-cards.mjs` writes each existing city's picture
  (`samples/public/cities/<id>.jpg`, 640x360) and its first-play download (desktop tier, the measure of perf's `assetMB`)
  into it; a city without a page shows "Coming soon". The cities' pause card has "Change city" back to the picker.
  `test/browser/city-picker.mjs` (in `npm run check`) proves a city's page fetches nothing of another.
- Chicago, the fourth city demo (`samples/chicago-drive/`, on the city kit): the Loop on a clear cold late morning,
  baked from OpenStreetMap around 41.8825, -87.6297 (1.6 km, outer ring 5 km). The river and Lake Michigan are water:
  `samples/chicago-drive/tools/bake-lake-el.mjs` turns the baked map's river rings and a shoreline (east of the
  lakefront parks, the bake found no coastline) into MapWorld land polygons, so the engine draws the water, seawalls
  and rock banks; every street over the river is a drivable deck (the Lake Street bridge, dropped by the bake as a
  construction site, is put back; Lower Wacker Drive's one street-level piece is dropped). The elevated "L" over Lake,
  Wabash, Van Buren and Wells (`el.js`): riveted columns at the kerb lines with cross girders, plate girders, ties and
  rails per track, two draws, a collider per column, from the subway-on-bridge ways of the raw rail data. The car
  starts on Lake Street under the L. Bench views `el`, `bridge`, `lake`; in `bench/budgets.json`, smoke and the quick
  check's `check-page`.
- Bridge decks over water (MapWorld `surfaceAt`): the tyres read asphalt on a deck, not the water under it (a car on a
  river bridge used to bog down to a stop as if driving in the river).
- Park trees (Props): none under a bridge deck lower than 6 m (the raster marks only a deck's ramp feet, so a park
  running under a deck end planted a trunk, and its collider, in the carriageway).
- Seawalls (Shore.js `Waterfront`): the coping, bollards and promenade railing stop where a street leaves the bank for
  a bridge deck, instead of running across the street (Chicago's river bridges).
- Atlanta, the third city demo (`samples/atlanta-drive/`, on the city kit): downtown Atlanta from OpenStreetMap at
  golden hour. Fort Street runs from the start straight into the Downtown Connector's northbound on-ramp (about 25 s);
  its acceleration lane merges into the freeway with the towers on the left and the city's tallest tower ahead, and an
  exit leaves for Pine Street. The look: a low warm sun from the west-south-west, hazier air at low sun (the
  Atmosphere's looks), a warm environment toward the sun (`lowSunEnv`), a warm grade, and street trees on every street
  with a sidewalk plus woods on the Connector's verges (tree points added to the map as it loads, drawn by the engine's
  instanced trees). Road works in Fort Street's parking lane, the corner map, the shared Blender saloon and vans, both
  quality tiers (on phones the trees cast no shadow, for the triangle budget), bench poses `downtown`, `merge`, `skyline`. The map loader (`prepareAtlanta`) joins the Connector's
  carriageways where the bake dropped them under the Baker Street / Piedmont Avenue overpasses (covered ways); the
  copied bake leaves out four keys nothing reads (`samples/public/atlanta/CREDITS.md`). In `smoke`, `check-page` (the
  quick check), `played-frame` (driven, W held) and `bench/budgets.json` (New York's budgets).
- The city demos share one kit, `samples/shared/city-game.js`: `startCity(settings)` makes the shell, quality tiers,
  engine, MapWorld, PostFX, car, input, chase camera, sound, loose props, edge wall, street names, the bench harness and
  the page contract; a city is its settings (`main.js`, about 100 lines each, was 955 and 760) plus its look
  (`dress.js`), bench views (`poses.js`) and HUD. `city-car.js` is the one place the player's car is made (an engine
  car from `createCarVisual`, or a city's own through `create(game)`, as Miami's coupe); `city-lights.js` replaces
  Night NYC's `lights.js` and Miami's `ExtraLights`. ENGINE.md "A city" says how to add one. Changes on the way:
  Miami gets the game shell's start and pause cards (quality tiers there, no gear menu or timed help card), traffic
  that brakes for the car, and R back on the nearest street off the Dune Road; Night NYC's bench setting
  `lights.lamps` is `lights.mode`; `?memlog` is gone.
  The Blender cars are one list, `samples/shared/fleet.js` (type, traffic share, player-car def): the kit loads them
  before the world (`models`), the cities take their traffic shares and car defs from it (Miami: desktop only).
  `GameShell.ready()` no longer waits up to 1.5 s for loop frames on a bench run, where the page holds the loop (both
  cities' bench loads were 1.5 s longer for it).
- Three more Blender cars as vehicle types, not yet in any city: `coupe` (two-door fastback, 52k triangles),
  `crossover` (compact and tall, 50k; the `suv.py` model) and `pickup-crew` (full-size crew cab with an open bed and
  22 inch wheels, 56k; `pickup.py`), named so beside the code-built `suv` and `pickup`. Each is 0.37 to 0.41 MB
  (hero, mid, far), drives on `carSpecFor` (1,520, 1,750 and 2,600 kg, the cap) and is in the catalogue.
  `export_game.py` keeps the plates whole in the mid level (the collapse took them out of the coupe and the pickup)
  and mirrors each right wheel part from its left twin (two separate collapses left the pickup's right wheels out of
  round). Measured in New York's desktop traffic with the saloon's share split, the car count unchanged: one extra
  type added 1 draw call at each bench view, three extra types 1 to 3 (it adds a mesh only for each ring its cars
  are in: at most about 11 draws with cars in every ring and three shadow cascades), triangles within 1 %. `samples/dev/vehicles.html?lineup=cars` lines up every Blender car
  (`&lod=mid|far`).
- Each city carries its own set of Blender cars: `CITY_FLEETS` and `cityFleet(name)` in `samples/shared/fleet.js`
  (New York: saloon, crossover, the two cargo vans and the step van; Miami: coupe, crossover, saloon, pickup, shuttle
  van). The coupe (V8, about 4.7 s to 100 km/h), the crossover (turbo four) and the pickup (heavy, tall V8) are player
  cars on the car cards of the cities that carry them; the vans stay traffic only. The car cards are the kit's
  (`city-game.js`), and Miami's desktop tier offers its fleet beside the hero coupe. The player's and the traffic's
  tail lamps are spot lights that point back, so they no longer light the inside of an open pickup bed.
- A fourth liveried body: `step-van` (walk-in delivery van, Blender; 37k / 9.7k / 1.5k triangles, 0.49 MB), with
  seven company liveries and the plain ones (55 body x livery looks). The atlas is 4 x 14 cells at the same 2048 x
  4096 (42.7 MiB on the GPU); the step van's rear band takes only the name. The car contract gains an optional
  `trackRear` (root extra) for rear wheels at another track (the step van's duals); `carSpecFor` passes it on as
  `halfTrackRear`, and without it nothing changes.
- Vans with liveries: three van bodies modelled in Blender (`van-cargo-high`, `van-cargo-low`, `van-shuttle`) and 27
  invented liveries (`Liveries.js`, world): couriers, parcel and grocery delivery, a plumber, an electrician, a florist,
  a bakery, a laundry, a locksmith, movers, airport, hotel, parking, campus and community shuttles, a rental van, a
  utility crew, a food supplier, a few plain fleet vans. 43 distinct van looks (body x livery). Each livery is data
  (paint, accents, one of six layouts, one of eleven geometric marks, text) drawn at load into one canvas atlas, a cell
  per body and livery at the panels' real sizes; the hero and mid levels sample it, the far level shows its average
  colour; the cell rides in the instance colour (no new attribute or draw). Traffic picks a van's livery by a stable
  hash of the vehicle (plain vans the most common); `createCarVisual(type, { livery })` for a player's van. The vans
  are in New York's and Miami's desktop traffic (`?vans=n`: n times their share). Atlas: 42.7 MiB on the GPU (2048 x 4096 with mips;
  `setLiveryAtlasWidth(1024)`: 10.7 MiB), made only when a van loads. `samples/dev/vehicles.html?lineup=1` lines them
  up; `test/liveries.mjs`; pictures: `node test/browser/liveries.mjs`.
- No shader compile when the first traffic car comes near in play: `MapWorld.load` makes two empty one-car meshes
  with the detail ring's materials (`Traffic.warmHD`), so the warm-up compiles those programs (nyc-night compiled 6
  in play); the ring meshes stay lazy.
- The Blender cars' files are meshopt-compressed: `export_game.py` runs gltfpack (new dev dependency `gltfpack`,
  0.35 MB) after its checks, keeping float positions and UVs, every name, material, extras and attribute; the saloon
  goes from 1.42 MB to 0.37 MB, the vans from 1.6 to 2.6 MB to 0.42 to 0.70 MB. `loadVehicleModel` decodes it (three's
  `MeshoptDecoder`, imported on first use).
- Cars modelled in Blender drive in the engine. `tools/blender/export_game.py` turns a built car into three game files
  (`samples/public/vehicles/<type>/`: the model as built, a 10k-triangle mid level without the interior, a
  1.5k-triangle far level as one mesh; decimated in Blender, plain glTF) and `loadVehicleModel(type)` (world,
  `VehicleModel.js`) registers them as a vehicle type: `createCarVisual(type)` drives it as the player's car (steering,
  rolling wheels, head / tail / brake / reverse lamps, `setColor`, a spec from its measurements) and the traffic draws
  it like a code-built car (far level instanced with its colour and brake lamps, mid and hero levels in the near
  rings). The origin is the engine's (middle of the body's length). A `Livery` material keeps its UVs and its own mark
  through every level (the seam for liveries). The first car is the saloon (54k triangles, 1.4 MB): New York's default
  car (a turbo six, 0-100 km/h in 6.2 s, 211 km/h) and in New York's and Miami's desktop traffic.
  `test/vehicle-model.mjs`; `test/car-visual.mjs` and `test/nyc-cars.mjs` cover it too. The vehicle viewer
  (`samples/dev/vehicles.html`) lists every catalogued Blender car.
- Freeway merges and exits (world/RoadMerges.js, used by `RoadNetwork`). Where a ramp meets a oneway motorway or
  trunk road there is no junction box any more: the ramp's end is bent to land beside the road, a 180 m acceleration
  lane plus a 90 m taper follows a merge, a 75 m taper plus a 120 m deceleration lane comes before an exit (a merge
  followed by an exit within 450 m shares one weaving lane), and a painted gore with chevrons fills the wedge. US paint:
  the white right edge line runs on through the taper, a wide dotted line marks the extra lane, the ramp's left edge
  is white along the gore. Lane-count changes between consecutive pieces taper over 90 m instead of stepping. On
  decks the ramp meets the main deck at its height and the barriers open at the gore (one barrier across its wide
  end). Traffic: ramp cars run along the extra lane, then move across on a connector that waits for a gap in the
  right lane; exits are taken only from the right lane. Fixed on the way: a car's pose jumped up to 1.6 m when it
  passed a zero-length connector (TrafficSim `_back`). `test/road-merges.mjs` on the synthetic freeway
  `test/fixtures/road-merges.json`; pictures with `node test/browser/road-merges.mjs` (`samples/dev/road-merges.html`).
- Lit building windows flash less. A window a few pixels wide is all edge, so its hard glass, wall and reveal
  edges flashed under TAA's jitter, standing still or moving. Window and blind edges, curtain-wall mullions, spandrels
  and floor lines are now box-filtered over the pixel. The room's light is weighted by the glass's share of the pixel
  (the facade data texture's alpha is now a glass mask, mip-mapped). Windows under a few pixels glow with their
  building's mean instead of one room picked per pixel. Night NYC's own lit patterns, casts, curtains, shop fronts
  and mirrored lamp highlights follow suit, and so do Miami's far facades and glass block. On nyc-night, window pixels
  flash about 30 % less standing still (1.39 -> 1.08 mean second difference, 157 -> 106 flashes per 10 000) and
  about 20 % less driving or at a distance, at +0.1 to +0.5 ms a frame on the desktop tier. `test/browser/flicker-move.mjs`
  measures flicker along a moving camera path against a converged reference.
- Objects the car knocks over are now an engine module, `LooseProps` (world), and Night NYC has road works. Traffic
  cones, a channelizer `drum` (an orange barrel with reflective bands) and an empty plastic road `barrier` (2 m, 32 kg)
  are made in code; a game adds its own types. They are box bodies on a main-thread `DynamicsWorld` that fall asleep
  once settled, drawn through `PoseInterpolator` (Miami's props were drawn at whole steps and juddered), and `couple(car)`
  resolves the car's hits (a cone costs the car about 0.05 m/s at 50 km/h, a barrier about eight times more).
  `roadworks()` lays out a lane closure: a taper of cones, barriers along the lane, drums across the end. Miami's props
  move onto it (its own types as extra types; its cones now show their white collars, which the old geometry never
  had, and their spin is damped, so a hit cone no longer hops for over ten seconds). Night NYC closes 7th Avenue's
  right-hand parking lane about 100 m ahead of the start, with a knock and a light rumble on a hit.
  `test/loose-props.mjs`: hits, rest and sleep, determinism, reset, the closure's layout, no allocation per step.
- A corner map in both city demos: framed, bottom-left (top-left on touch screens), turning with the car, with water,
  land, parks, building blocks and the roads by class (motorways and trunk roads widest and brightest, side streets
  thin), the traffic as small car blips, a north marker, and a view that widens with speed. One helper,
  `samples/shared/city-minimap.js`, mounts it from `world.getMinimapData()` in a palette; Miami's hand wiring (the
  round map and its bezel) is replaced by it in its neon colours, with the Dune Road added (the map data lacks it), and Night NYC, which had no map, gets it in the
  default palette (its speed moves bottom-right, the map credit bottom-centre; on touch screens the street goes top
  right and the speed bottom-centre). `Minimap` (ui) gains, all opt-in: `frame` ('rounded' or 'circle': the map is
  clipped to it and blips held at its edge), `fills` (water, land, parks and building rings from the data),
  `classStrokes` (road widths and colours per class), typed blips (`addMarker({ kind: 'car' | 'goal' | 'dot', yaw,
  visible })`) and `setRoute(points)`. Without the new options it draws what it drew before (only blips wholly off
  the canvas are now skipped), and `update` no longer builds two strings per frame: `test/minimap.mjs` holds the old
  look, the new options and 0 bytes allocated per update. `MapWorld.getMinimapData()` counts piers as land.
- The Miami car no longer spins when a steer key is held through a fast bend. At the limit the tyre model was neutral
  (the force is linear in the load), so holding A or D at 60 km/h or faster, throttle held or lifted, swung the tail
  round within 2 s (84 degrees of sideslip at 100 km/h). A new spec field `rearGrip` (VehicleController, default 1, so
  every other car is unchanged) scales the rear's grip; the Miami car's 1.1 lets the nose run wide first (3 degrees of
  slide at 100 km/h, 0.95 g), and full throttle, a lift or the handbrake still bring the tail out and it comes back
  (a power slide at 50 km/h: 22 degrees, was a spin). Its high-speed lock floor `steerBase` went from 0.065 to 0.02
  rad and `steerSlipGain` from 0.85 to 0.3: full key at 100 km/h turns the wheels 3.4 degrees (was 5.9, about four
  times what the grip can use), so the turn-in no longer darts. `test/miami-car.mjs` holds these (a held key at 60,
  100 and 140 km/h never slides past 15 degrees, the turn-in at 140 km/h peaks under 1.7x the settled yaw rate, the
  lock at 100 km/h is 2.5 to 4.5 degrees); its earlier targets all still pass.
- Cars sound like combustion engines. New `EngineAudio` (audio): a four-stroke cycle per oscillator (frequency rpm /
  120) holding one exhaust pulse per cylinder, the pulses a little uneven (a crossplane V8's bank pattern for eight
  cylinders), so the firing harmonics carry an engine's half orders; a sharp wave on load and a soft one off it, a
  random cycle-to-cycle pitch wobble (a lumpy idle), exhaust rasp (noise in bursts at each firing), intake roar, a soft
  clip and a low-pass that open with revs and load, pipe resonances, pops on a lift at high revs; no sample files. New
  `Gearbox` (physics): revs, gear and shifts for a VehicleController (which has no gearbox): an automatic that shifts up
  early at part throttle and late at full, down when braking (with a blip), never hunts, slips first gear at a launch,
  and cuts the torque for 0.12 s at an upshift under load (`gb.cut`, taken off the throttle: the shift is felt).
  `test/gearbox.mjs`; `test/browser/sound-check.mjs` now also checks the engine: the strongest tone on the firing
  frequency or a low harmonic of it, the firing harmonics carrying most of the sound, the pitch dropping at each
  upshift, an audible idle, no clicks. `dsp.fft` is exported.
- The Miami car's sound is that engine as a V8 (it was a buzzy straight-six recipe: locked oscillators through a
  resonant sweeping filter, plus a turbo whistle and blow-off, which went with it): the pitch sits on the firing
  frequency, drops 20 to 31 % at each upshift, and the six-speed now cruises 100 km/h in sixth at 1800 rpm (it ran in
  third at about 4500 rpm, and a launch held one flat note at 4250 rpm for 2 s). Its gearbox is the engine's `Gearbox`
  (`spec.js` `GEARBOX`: ratios without the old leading 0, idle 750, redline 6200), with the torque cut on the page
  (0-100 km/h 5.5 s, was 5.4).
- starter-drive's car has an engine: `VehicleAudio` (an electric whine, silent at a standstill) is replaced by
  `EngineAudio` as a four-cylinder on the default `Gearbox` (five speeds), engine bus 0.5; the sound-check scene uses
  the same. `VehicleAudio` itself is unchanged (the electric car with thrusters). AGENTS.md, ENGINE.md and HOWTO
  "Car sounds" describe the new pair.
- Night NYC is a driving game now; walking is gone from it. The page starts with your car on 7th Avenue, about 400 m
  north of Times Square, facing down the avenue, in the same city and the same dusk look. You pick the car on the
  start card, or change it in the pause card, and the choice is saved. There are three cars, slow to fast, each an
  HD body from the engine (`createCarVisual`) with its own physics over the body's spec, in one data file
  (`samples/nyc-night/cars.js`): a yellow cab (slow and heavy, soft springs; 0-100 km/h in 12.0 s, 156 km/h), a sedan
  (balanced; 7.8 s, 196 km/h) and an interceptor (a black-and-white police sedan with all-wheel drive, stiff and
  sharp; 4.7 s, 250 km/h). A held steer key no longer spins any of them (more rear grip, less lock at speed, as the
  Miami car). The drive has what the other driving pages have: the steering assist, a chase camera with
  the road feel, skid marks and tyre smoke, each car's own engine voice and gearbox (`EngineAudio` on a `Gearbox`: a four-cylinder cab with four gears, a
  six-cylinder sedan with five, a V8 interceptor with six, with the torque cut at each shift) over road, wind and tyre
  sounds and the city's hum (`CityAmbience`), a speed readout, gamepad
  rumble on a hit, keyboard, gamepad and touch controls (stick, GAS, BRK, HB, CAM, RST), and a `GameShell` (loading
  bar, start card, pause with volume, the assist, the car and the quality tiers) in place of the old help overlay and
  gear button. R (pad X, RST) puts the car back on the nearest street, standing, facing along it (with the traffic on a
  one-way street).
- Headlights that light the street: on the desktop tier the car's lamps are one clustered spot from the middle of the
  nose (reach 60 m) and its tail lamps two small red lights that brighten when it brakes (`lights.js`); one spot pair
  measured 0.5 ms a frame at 1920x1080, one spot half that. On the mobile tier one real spot light sits between the
  lamps; it is always in the scene, dark while the car is out of view, so no material's program changes.
- What a fast car found in the city, checked in the page: 300 runs at 144 to 259 km/h into the streets in random
  directions hit something 283 times and never ended inside a building (the 120 Hz step and the collision sweep hold
  at 70 m/s); the traffic's cars stay solid (rear-ending them at 90 km/h never passes through them), and the traffic
  now brakes for the player's car and never drives into it (`Traffic.setPlayer`). Kerbs are climbed through the
  suspension. The edge of the baked map, where the streets end on bare ground, is a wall 6 m inside it, and a message
  says to turn back. People stay on the sidewalks (they never cross a road); when the car comes onto the sidewalk at
  them they step aside within it, and one the car would still reach steps out of the scene; nobody is shown being
  hit, and nothing reacts to an impact (`pedestrians.js`). Streaming and the traffic area needed no change: the
  streamer had nothing pending during full-throttle runs, and recycled traffic reappears outside the view.
- The cost: the played frame (1920x1080, vsync off) while driving down 7th Avenue is a median of 10.8 ms and a 95th
  percentile of 21.5 ms (budget 12 / 24); the walk page standing at its start read 8.6 / 16.8. Most of the difference
  is the view (the chase camera on the avenue looks down the long street at the square); the car itself (body, lights,
  shadow) costs about 0.5 ms. `npm run perf` is unchanged within its noise, except the pictures noted below.
- The bench poses are where they were and the car is out of every pose. The `sidewalk` pose no longer has the walker
  in it: its picture changed by a mean of 0.689 / 255 with 1.42 % of pixels over 8 on the desktop tier, and 0.294 /
  1.19 % on the mobile tier, over perf's image guard (0.35 / 1 %). The golden pictures and the baseline wait for the
  owner's decision; `avenue` and `square` are unchanged.
- Tests: `test/nyc-cars.mjs` (Node, in `npm test`) drives the three cars: 0-100 km/h and top speed in their class,
  braking from 100 km/h, a 25 m corner at 45 km/h held within 1 m of the line, a steer key held 4 s at 60, 100 and
  140 km/h (throttle held or lifted) with the slide under 15 degrees, every gear used flat out and a 100 km/h cruise in
  top gear under 3600 rpm, and the interceptor at most half the
  cab's 0-100 time and 60 to 120 km/h faster. `test/browser/nyc-drive.mjs` (in `npm run check`) loads the page with
  `?autostart=1`, checks the player is a car, holds W and checks it drives down the avenue, picks another car, then
  for each car checks its engine voice is the only one on the engine bus, audible at idle and louder or higher under
  full throttle (an analyser on the bus), and fails on any console error. The played-frame check holds W on nyc-night, so its budget is now met while driving.
  The feature matrix's moving row moves the camera and the car (it moved the walker). The page's title, README,
  AGENTS.md, ENGINE.md, the samples index and the asset catalogue call it a drive.

## 1.3.0 — 2026-11-22 — Automatic resolution draws fewer pixels before it shrinks the canvas; no shader compiled in play; every rendering option checked on the GPU; a smaller Miami car
- Automatic resolution draws fewer pixels before it shrinks the canvas. On the desktop tier (TAA), when frames run
  long the engine now lowers the 3D scene's internal size (PostFX `renderScale`) to 87 % and then 75 % and TAA rebuilds
  a full-size picture; only below 75 % does it lower the pixel ratio, as before. `Engine` options `renderScales`
  (the desktop tier's `engine.renderScales: [1, 0.87, 0.75]`) and the hook `engine.onRenderScale = (s) =>
  postfx.set('renderScale', s)` (the demos and starters set it); without the hook, or on the mobile tier (no TAA, no
  `renderScales`), only the pixel ratio steps, unchanged. The holds and back-off apply to the whole ladder
  (`test/adaptive-resolution.mjs`). The first step compiles nothing in play: with `onRenderScale` set before
  `engine.warmUp()`, the last warm frame is drawn at 87 % and the scale set back, so the upscaling shaders compile
  under the loading screen (nyc-night: the first step was 4 shader compiles, 2 links and a 26-31 ms frame, now 0, 0
  and 15-18 ms; the warm-up time did not grow measurably, 1.1-1.3 s either way; `test/engine-start.mjs`).
- The upscaling resolve (`TAAPass`, renderScale < 1 only; scale 1 is byte for byte the same shader and picture) weighs
  every internal sample as scale 1 does: the per-frame weight, the clip box and the reconstruction window follow the
  number of internal samples per output pixel, and disocclusion is tested against the depth range of the pixel's
  footprint instead of its closest depth (thin and silhouette pixels flashed whenever the coarser frame missed them).
  Still views at 0.87 and 0.75 now flicker no more than at full size (nyc-night 1280x720, mean second difference /
  flashes per 10 000 px, avenue / square / sidewalk): 0.75 went from 0.368 / 35.1, 0.437 / 59.1, 0.405 / 41.0 to
  0.235 / 24.2, 0.317 / 49.5, 0.283 / 32.6 (scale 1: 0.299 / 27.0, 0.320 / 43.9, 0.307 / 32.4); 0.87 from 0.360 /
  32.6, 0.377 / 51.0, 0.359 / 37.2 to 0.293 / 26.3, 0.317 / 46.4, 0.292 / 32.0. `test/browser/flicker.mjs` now holds
  0.87 and 0.75 to the same budgets (0.67 still fails square's flashes, so the ladder stops at 0.75). The price: the
  history keeps each frame a little longer at lower scales (the same weight per sample), and thin lines and small
  text soften slightly at 0.75.
- A change of `renderScale` keeps the TAA history (it is at the output size), so a step shows no pop: the frame of
  the switch changes 1.6 to 2.5 x as much as an ordinary still frame, against 4.7 to 8.8 x when the history restarted.
  Frame time on the M4 at 2268x1473: nyc-night 11.8-12.8 ms at full size, 1.2-1.4 ms less at 0.87, 2.5-2.9 ms less at
  0.75; miami-drive's strip 11.3, 10.2, 9.3 ms.
- The played-frame check (`test/browser/played-frame.mjs`, in `npm run check:full`) also fails on a shader compiled in
  play: it counts `compileShader` and `linkProgram` from the moment the page reports ready to the end of its window
  (the 3 s of play and the 6 s measured), and names the three.js programs made then (the material's name, else its
  program cache key). It found one on miami-drive: the car's `exhaust` particles compiled their program on the first
  played frame, at the first idle puff. `ParticleSystem` (render) hid its mesh while empty, so `engine.warmUp()` never
  drew it; an empty system now stays visible (drawing no instances) until it has been drawn once. nyc-night had none.
- A feature-matrix browser test, `test/browser/feature-matrix.mjs`, in `npm run check:full` after smoke (about 1.5
  minutes on an M4; 3 minutes with a cold shader cache). It draws every rendering option on the GPU on nyc-night, one
  page load per shadow cascade count, and restores the state after each of its 34 rows: AO off and from G-buffer
  normals, SSR, volumetric light, bloom, TAA against FXAA, `renderScale` 0.75, depth of field, motion blur on a still
  and on a moving frame, the forward path with MSAA and with FXAA, clustered lights off, kernels 'pcf' / 'fast' /
  'pcss' x 1 to 4 cascades (in the late-morning square, where the sun's shadows show), both tiers' own defaults, the
  camera and walker travelling with TAA accumulating, a portrait canvas, pixel ratio 1.5, two forced adaptive steps
  (render scale 1 -> 0.87, then pixel ratio 1.5 -> 1.25 at scale 0.75) and the return to the first picture. Per row:
  no console, page, shader or `gl.getError()` error, smoke's not-black / not-blown-out / no-cast limits, two captures
  within perf's image guard, and a change against the row's reference inside a measured range (an unchanged picture
  fails as a dead option; motion blur on a still frame, PCSS at 4 cascades (it falls back to PCF) and the restored
  canvas must equal theirs). It found no engine bug: every option compiles and changes the picture on ANGLE / Metal.
  Shown to fail on a GLSL error in the DoF shader and on a 'fast' kernel made to draw PCF. Rows that fail on a known
  bug go in the script's KNOWN_FAILING table (empty). The look gate's limits (`PAGE_LOOK`, `lookFailure`) moved from
  smoke.mjs to playwright.config.mjs so both use them. ENGINE.md no longer says smoke compares poses with stored
  hashes (it never did).
- miami-drive's car downloads 6.3 MB less. `samples/public/miami/models/car-concept.glb` is meshopt-compressed
  (EXT_meshopt_compression, made with gltfpack 1.3, `-cc -ce ext -kn -km -ke -vpf -vnf -vtf -vn 12 -vt 14`: float
  positions, normals and UVs at 14 / 12 / 14 bits, node names, materials and extras kept, no simplification): 9.49 ->
  3.17 MB, the same 213,347 triangles, 97 meshes, 29 materials and 14 images. `samples/miami-drive/car-glb.js` gives
  its loader three's MeshoptDecoder, imported when the car loads (about 5 ms of decode); the phone tier has no car
  file and is unchanged. The picture is the same: the car and chase poses and two close views at 1920x1080 differ from
  1.2.0 by a mean of 0.005 to 0.026 of 255 (two loads of 1.2.0 differ by up to 0.01), a few pixels on the headlight's
  LED glints, and `npm run perf`'s image guard passes on every pose; its count of miami-drive's assets goes from 26.5
  to 20.5 MB. Ready about 1 s sooner on a 50 Mbit/s connection (9.65 -> 8.66 s), the same on localhost. The owner
  chose it from side-by-side pictures on 2026-11-20. Shown in the same comparison and not taken: KTX2 for nyc-night's
  texture sets (the same picture, but 1.6 MB more to download, because its JPG normal maps are smaller than UASTC;
  only the GPU memory falls, 224 -> 176 MB), `renderScale` 0.87 and 0.75 (10 to 25 % more frames a second at
  2268x1473; thin lines soften, visibly at 0.75) and the forward path with FXAA (no wet-street reflections).
- CI: `test/ragdoll.mjs`'s sampled-allocation check failed in about half the runs on GitHub (Node 26.13; never on
  Node 26.0 locally), on `main` too since the suites run in parallel: 280 B in 3000 `update()` calls, held to 0 B. It
  now names what allocated (one unoptimised call of `Matrix4.multiplyMatrices` under `updateWorldMatrix`, a one-off
  while V8 re-tiers the function) and is held per update like the gate above it and the other suites' sampled
  checks: under 1 B / update (it read 0.09), where an allocation per update is at least 16.
- `SSRPass.render()` with `denoise` on no longer allocates in any V8 tiering state. `test/ssr-ao.mjs`'s gate
  `alloc: SSR render() (denoise)` failed about 1 run in 5 on GitHub (Node 26.13) and left `main` red: 32 B per frame,
  the same on every try of a failing process. The blur set its direction with `uDir.value.set(1 / w, 0)` and
  `set(0, 1 / ht)`; when TurboFan compiled `render()` without inlining `Vector2.set` (it decides by its inlining
  budget and the feedback it has, which a loaded machine changes), it boxed both doubles for the call, 2 x 16 B a
  frame. The pass now keeps one direction vector per blur pass, rewritten only when the target's size changes, and
  points the uniform at one or the other. A second, shorter allocation went too: `render()` called `_ensureBlur()`
  every frame, and its closure gave it a context that unoptimised code allocates on entry (40 B a frame until it
  tiered up; CI's "try 2: 72 B" was both); the call is now guarded in `render()`. Reproduced on Node 26.0 under load
  (3 of 24 runs of the old code read 32 B, 0 of 24 now) and with `--no-turbo-inlining` (32 B before, 0 B now, also with
  `--no-sparkplug --no-maglev`). The suite's allocation gates now sample a failing reading's allocations and name the
  function that allocated, with its callers.
- `CameraHistory.begin()` no longer allocates in any V8 tiering state. It set the TAA jitter with
  `uJitter.value.set(s[i], s[i + 1])`, two doubles read from a Float64Array and boxed for the call (32 B a frame)
  whenever TurboFan compiled `begin()` without inlining `Vector2.set`, the mechanism of the `SSRPass` entry above; it
  now writes the two fields directly, the same values. `test/ssr-ao.mjs`'s gate `alloc: SSR render() (interval 2:
  traced + reused frames)` had not failed on GitHub yet but read 31 B per frame under `--no-turbo-inlining`; 0 B now.
- CI: `test/tyre-fx.mjs`'s gate `alloc: TyreFx.update(), smoke only` failed about 1 run in 10 on GitHub reading
  -6.06 B per call: its window's `heapUsed` came out 12 KB below the floor, and the gate failed only because a
  negative reading is out of range. `heapUsed` can fall without a GC while a concurrent compile job is running: in a
  probe on Node 26.0 (a GC-free window opened right after queueing a TurboFan job), 5 of 720 windows read 11 to 340 KB
  lower at their end (old and trusted space), none with `--no-concurrent-recompilation`, and the sweeping flags
  (`--no-concurrent-sweeping`, `--single-threaded-gc`) made no difference. Not reproduced in the suite itself, here or
  under load. The allocation helper (`test/helpers/alloc.mjs`) now waits for pending compile jobs before each window
  (0 of 720 probe windows read low then), and a window below its floor, or whose floor windows held a GC, is invalid like a
  window with a GC: listed in the reading's notes, re-warmed and retried, and after the last try the reading is NaN
  and the gate fails. It is never clamped to 0. A new suite, `test/alloc-helper.mjs`, checks this on loops whose floor
  reads above their window. A probe on a GitHub runner (the suite 300 times, 3 at a time, with each helper) failed
  2 of 300 with the old helper (-5.65 B, and 0.9 B against the gate's 0.5 B) and 0 of 300 with the new one, which
  retried one window that read 181 KB below its floor: the wait does not remove every such window, the retry handles
  them. The 0.9 B failure was the suite's own: it took its readings with the default 1 B budget, so a single noisy
  window between the gate's 0.5 B and 1 B was not retried. Each reading is now taken with its gate's budget.

## 1.2.0 — 2026-11-18 — Far glass towers stop flickering; the city demos play at their drawn speed; phones lighter after a crash; two test levels
- Far glass towers no longer flicker (nyc-night: "the buildings flash when you walk"). The curtain walls' mullions
  and transoms have two rounded faces (normals tilted either side of the centre line) and reflect the city as polished
  metal. Where a mullion is about a pixel wide (a tower down the street, seen at a grazing angle) both faces fell in
  one pixel and TAA's jitter standing still, or the motion when walking, picked one or the other each frame, so the
  bright reflection flashed on and off along the whole facade. The faces now flatten as a mullion gets under a pixel
  and a half wide (flat under two thirds of a pixel; `src/world/Buildings.js`, both quality tiers, every MapWorld city).
  Measured on nyc-night's sidewalk view, a scripted walk at 1600x900 (4 s at walking pace, the same frames before and
  after): on the glass tower down the street one-frame flashes 159 -> 60 per 10 000 pixel-frames and the mean flicker
  1.23 -> 0.70 / 255; standing still the whole view flickers 0.364 -> 0.298, its brightest flicker (99.9th percentile)
  20.9 -> 14.8. The other views change by a few % at most. The static captures change where far curtain walls show
  (perf image guard: up to 0.34 mean / 0.9 % of pixels on nyc-night-mobile on its own; together with the rest of
  this release nyc-night-mobile's square read 0.365, over the 0.35 limit, from the far tower's moiré going away, and
  the owner accepted the new pictures on 2026-11-18, baseline 137.1; docs/BEFORE-AFTER.md, first section). What it was not
  (toggled on the same walks): SSR's every-other-frame trace (interval 1 flickers a little more, `SSRPass` header),
  the moon's every-other-frame near shadow map, volumetrics, bloom, the lamp and sign light lists, the glass's own
  pane-to-pane variation. New check `test/browser/flicker.mjs` in `npm run check:full`: nyc-night's bench views
  standing still, each held to a flicker budget (it fails on the old mullions). AGENTS.md, README.
- The played frame: the city demos played at 60 to 70 fps on an M4 that draws them at 85 to 115, because the main
  thread kept stopping to wait for the GPU. three (r180) reads `UNPACK_ROW_LENGTH`, `UNPACK_SKIP_PIXELS` and
  `UNPACK_SKIP_ROWS` with `gl.getParameter` on every upload of a texture with `updateRanges`, and the engine uploads
  two such textures every frame (the clustered light lists, the GPU steam's spawn rows); in Chrome each read waits
  until the GPU process has run everything queued before it, about 11 waits and 10 ms a frame on nyc-night, so the CPU
  and the GPU took turns instead of overlapping. The Engine now puts a pixel-store shadow on its context
  (`src/core/PixelStoreShadow.js`, `engine.pixelStore`, `shadowPixelStore(gl)` from core for a page with its own
  renderer): those reads are answered from what `pixelStorei` set, every call still reaches the GPU with the same
  values, and the shadow starts over on `webglcontextrestored`. Measured on an M4 (production build, headless Chrome,
  vsync off, median frame interval over 10 s): nyc-night 13.8 -> 8.4 ms at 1920x1080 (70 -> 114 fps) and 16.7 -> 11.6
  ms at 2268x1473 (60 -> 84 fps); miami-drive 15.2 -> 11.3 ms at 1920x1080 (65 -> 86 fps). The starters and the
  mobile tier are unchanged. `npm run perf` scores main and this change alike (134.6 and 134.8 in one session) and its
  image guard passes. The picture is the same: of the perf captures, from two loads of each build, every pose that
  differs between main and this change also differs between two loads of main, in the same places (palms and verge
  on the chase, the strip's traffic, the surf, nyc's avenue) by the same amounts, or matches main on another load.
  A CPU profile and a count of every call that reads back from the context, after the fix: no other read in the frame
  costs time (the profiler's GPU timer reads, `GPU_DISJOINT_EXT` and `getQueryParameter`, are answered without a
  wait, 0.07 ms a frame). `test/pixel-store.mjs` pins the shadow (one read per value, the same values and the same
  calls as without it over 20000 random calls, lost and restored contexts, three's upload sequence).
- A played-frame check in `npm run check:full` (`test/browser/played-frame.mjs`, about 30 s): nyc-night and
  miami-drive from the production build at 1920x1080, vsync off; the median and p95 frame interval against
  `bench/budgets.json` "played" (median / p95: 12 / 24 and 13 / 28 ms) and no `getParameter` round trip for the
  unpack state in the frame; on main it fails (about 11 and 6 round trips a frame, medians of 15-17 ms). `npm run
  perf` times GPU-synchronised renders and could not see the stall. AGENTS.md, README, bench/README.md.
- Adaptive resolution (`src/core/Engine.js`, header): every step is judged at the next check. A step down that did not
  make the frame faster (a stalled frame does not get faster with fewer pixels; before, nyc-night slid to a pixel
  ratio of 1.0 and miami-drive to 1.25 on a 14-inch MacBook Pro and stayed there) is undone and not retried for 30 s,
  doubling to 240 s; a step up that put the frame over budget is undone the same way. Where the interval cannot show
  room (vsync: 16.7 ms on a 60 Hz screen however light the frame) a frame that fits climbs as a probe, so the ratio
  comes back on 60 Hz screens too (before, under vsync it only ever came down). `test/adaptive-resolution.mjs` runs
  the controller on modelled frames. In a 1512x982 window at DPR 2 both city demos now hold their full 2268x1473
  (miami-drive: before 1890x1227 at 61 fps, now 2268x1473 at 66 fps; nyc-night 84 fps), the starters 3024x1964.
- Pacing, measured with Chrome's 60 Hz frame-rate limit on: nyc-night and miami-drive at 1920x1080 and 2268x1473 drop
  0 or 1 frame in 600 (mean interval 16.67 ms, p95 under 19), so the periodic jobs stay where they are. Frame by frame:
  nyc-night renders the near shadow map and the SSR trace on odd frames and the far map (every 8th) on an even one;
  miami-drive the far map and a car-probe face together on every 4th frame and SSR on the odd ones; the heaviest kind
  of frame is within 1 to 2 ms of the lightest, and moving the probe off the far map's frame would not lower the
  heaviest (the SSR frames). 120 Hz could not be emulated in headless Chrome. With vsync off the intervals alternate
  long and short (miami-drive's p95 reads 21 ms for a median of 11): that is not seen with the 60 Hz limit on.
  `npm test` runs 58 suites.
- Two test levels, one command each (`test/check.mjs`): `npm run check` for every change (`npm test`, the type check,
  the build, check-page on both starters, sound-check, shell, howto; about 1.5 minutes on an M4) and
  `npm run check:full` before `npm run deploy` or a release (the quick level, then smoke, phone-start, drive-feel,
  car-camera, perf; about 6.5 minutes). Each stops at the first failing step and ends with a table of step, result
  and seconds.
  `npm test` runs the suites in parallel (81 s to 40 s on an M4); the five whose time or retained-heap limits a busy
  machine can break (core, car-visual, dyn-joints, dyn-soft, dyn-buoyancy) run one by one after the pool. No check
  changed. AGENTS.md "Commands", README, ENGINE.md.
- Phones: lighter after a crash. iOS kills a tab for memory without any event, so no lost context was counted and the
  next load was as heavy as the one that died. On a device recommended mobile the first `resolveQuality()` of a page
  load now runs a boot check (`bootCheck`, core/Quality.js): a marker in localStorage, `vibe.boot:<path>`, set at boot
  and cleared after 15 s of frames the loop drew (`bootHealthy()`, called from the Engine's frame loop), on `pagehide`
  and while the page is hidden. Still there at the next boot (and under 10 minutes old): the previous run died, which
  counts as one lost context, so the load takes the lost-context lighter path (on a phone the pixel ratio capped at 1)
  and the tab stays lighter as after a lost context; one console warning, `crashed: true` and a reason ending in
  '; lighter after a crash'. No marker on desktop-recommended devices (two tabs of one page would read each other's).
  Storage errors (private mode) are caught. `npm test` (test/quality.mjs) and `phone-start.mjs` (new step (d), or
  `--crash` alone) check it; not run on a real iPhone.
- One download per texture file: a set that is both a `loadTextureSet` set and a `makeTextureArray` layer (the world
  layer's ground grass, `leafy_grass`) was fetched twice, by two loaders with no shared cache. Loads that overlap in
  time now share each file's download (render/TextureSets.js `fetchBody`, nothing kept after the load wave), and a
  texture root's `manifest.json` is fetched once per page. Bytes to ready: nyc-night 21.2 to 20.0 MB (desktop tier) and
  8.6 to 8.3 MB (mobile), miami-drive 28.6 to 26.9 MB (desktop). Left: the KTX2 transcoder (`basis_transcoder.js` and
  `.wasm`) is still fetched by each of the texture-array workers on miami-drive's desktop tier.
- No stall on the first key or the start click: `AudioBus.prepare()` creates the AudioContext before the gesture,
  suspended (the first one of a browser session takes 115-150 ms), and runs `onPrepare` jobs (a `SoundBank` renders its
  waiting loops ahead: `bank.prepare()`); `start()` takes the context and resumes it inside the gesture, as iOS needs.
  `GameShell.ready()` runs it under its loading bar; miami-drive calls it at boot. starter-drive's first key went from
  179 to 6 ms of main-thread work (234 to 17 at 4x CPU throttle), its start click from 174 to 6 (238 to 19),
  starter-walk's first key from 173 to 2 and miami-drive's from 142 to 9 (headless Chrome on an M4). Same samples,
  same graph; sound-check unchanged. The cost moved under the loading screen: on this Mac nothing there takes long
  enough to hide it, so the starters' card shows about 0.1 s later (0.2 s at 4x CPU throttle) and miami-drive's
  first frame about 0.1 s later; on a phone, where the shaders compile for far longer, the context is created while
  they compile (not measured on a phone).

## 1.1.0 — 2026-11-17 — Sound, game shell, drive feel, car and camera kits; the open look; phone start-up; Halloween retired
- The open look is the default in nyc-night and miami-drive: the owner chose it on 2026-11-17 after comparing the two
  looks side by side (docs/BEFORE-AFTER.md, first section; the sheets are `docs/before-after/nyc-night-looks.jpg` and
  `miami-drive-looks.jpg`). The earlier low-key grade is `?look=low`; `?look=open` is still accepted. One line per
  demo picks the look (`LOOK` in each `main.js`); `samples/nyc-night/look.js`'s functions keep 'low' as their parameter
  default (the asset catalogue's snippets). The smoke look gate (`test/browser/smoke.mjs`) now holds the open look,
  limits measured on every pose on both tiers: nyc-night mean luminance 44..75, at most 51 % of the frame under 40;
  miami-drive mean 54..100, at most 36 % under 40 (both floors halfway to the low-key frames, so a frame that dark
  fails); over160 at most 3 / 4 %, over240 at most 0.2 %; warm and cool hues allowed (azure, blue, violet with the
  warm family), at most 4 % in any other hue, and a new `hue` limit (20 / 35 %) for a cast in one hue. Two new smoke
  pages, `nyc-night-low` and `miami-drive-low`, load `?look=low` on one pose and check only for a black or blown-out
  frame. `npm run perf`'s image guard flags every NYC and Miami pose as changed (on purpose) until the owner accepts
  the new pictures. Docs: README, AGENTS.md, ENGINE.md, HOWTO, bench/README.md.
- Halloween (Midnight Candy Run) is retired: `samples/halloween/`, `samples/public/halloween/` and its tests
  (`test/halloween-enemies.mjs`, `test/halloween-depth.mjs`, `test/browser/halloween.mjs`,
  `test/browser/halloween-media.mjs`) are removed, and the game is kept on the branch `archive/halloween` (the round's
  Halloween work and the phone start-up fix included). It is gone from the samples index, the smoke pages and look
  gate, phone-start, the perf views (`bench/budgets.json`) and baseline (its two views only; every other pose's numbers
  unchanged), the asset registry and catalogue (its texture sets, props, characters and their thumbnails), the deploy
  script, README, AGENTS.md, ENGINE.md, HOWTO and docs/BEFORE-AFTER.md (with its images). Engine code in `src/` is
  unchanged. `npm test` runs 56 suites; `npm run perf` scores NYC and Miami only (14 poses).
- Merge of the phone start-up fix into the round, for pages with a `GameShell`: `shell.ready()` now runs
  `engine.warmUp()` under the shell's own loading bar ("Compiling shaders…"; with `?bench=1` the demos' 12
  renderFn-only frames), then `engine.start()`, waits until the loop has drawn, and only then shows the start card
  (compileAsync + a frame stays as the fallback for an engine without `warmUp`); `shell.warm` keeps the warm-up's
  result. The starters end `boot()` with `await shell.ready()` and no longer start the engine themselves: one loading
  screen, one warm-up. `shell.error(text)` shows a boot error on that loading screen (the starters' `boot().catch`).
  A lost WebGL context on the start or pause card: the shell steps aside for the engine's Reload notice (cards, pause
  button and loading screen go, the canvas stays veiled, inputs off, the bus paused, `shell.lost`), and start, pause,
  resume, the keys and auto-pause do nothing; the shell calls `engine.start()` only once, in `ready()`, and never
  `stop()`. Tests: test/browser/phone-start.mjs also checks, on the starters, one loading screen, one GPU fence before
  the fade, the start card only after a loop frame, and the notice on top of the shell after a loss on the title card;
  test/browser/shell.mjs loses the context while paused. Docs: AGENTS.md "The start-up", HOWTO "Start without a
  stall" and "Loading, a start screen and pause", ENGINE.md. `npm test` runs 58 suites.
- Phone start-up fix (the NYC walk showed a black canvas under the HUD on iPhones, "not reliably"). Two causes: the
  first live frame compiled every program and built every Metal pipeline (ANGLE) after the loading screen had started
  to fade (on the live NYC page in Chrome on an M4 the first frame reached the canvas 0.9 s after the fade began; in
  WebKit with an iPhone profile the first live frame took 1.2 s even after a render-only warm-up, because the first
  update switches on the NearestLights pool and every lit material recompiled), and a lost WebGL context (iOS drops it
  under GPU memory pressure) left the loop throwing every frame on a black canvas.
  - core: `engine.warmUp({ frames = 4, systems = true, timeout, compile })`: compileAsync, then warm frames (every
    system's per-frame phases at dt 0, no fixed step, then renderFn at dt 0), then a GPU fence polled without blocking.
    `systems: false` draws renderFn only. Not counted in frameCount, the profiler or adaptive resolution.
  - core: lost context: the loop stops, `engine.contextLost`, the loss is counted in sessionStorage
    (`recordContextLoss`, `contextLosses`, `clearContextLosses`, `CONTEXT_LOSS_KEY`) and `engine.onContextLost(event)`
    runs; the default (`showContextLost`) shows "The graphics were reset by the device, probably low on memory." with
    a Reload button. `start()` does nothing after a loss.
  - core: `resolveQuality()` steps a recommended tier down one rung per recorded loss (desktop -> mobile -> mobile
    with `engine.maxPixelRatio` capped at `LOST_MAX_PIXEL_RATIO` = 1); never over `?quality=` or a stored choice. New
    fields `lighter` and `contextLosses`; `reason` ends in '; lighter after a graphics reset'.
  - core: a frame that throws is caught, logged with console.error (each one) and passed to `engine.onFrameError`; the
    default (`showFrameError`) shows the first as a line at the bottom of the page. `engine.showNotice(text, { button,
    onButton, kind, id })` is the plain-DOM message both use (the ui theme's CSS variables when present).
  - core: `createBenchHarness(engine, { quality })` keeps the page's resolveQuality() result as `harness.quality`
    (and in `report()`).
  - Demos and starters: the loading label reads "Compiling shaders…", `await engine.warmUp()`, then `engine.start()`
    and the fade. Under `?bench=1` the demos warm up with 12 renderFn-only frames (their renderFn's every-2nd / 3rd /
    4th-frame counters keep their phase, so the perf goldens and counters are unchanged). The starters gained a
    LoadingScreen (which also shows a boot error) and pass `quality: Q` to the harness; Halloween takes its pixel-ratio
    cap from the tier (same values) and has the page contract in play mode too (a pose-less harness).
  - Tests: test/engine-start.mjs (warmUp, lost context, frame errors on stand-in engines; `npm test` runs 48 suites),
    lost-context checks in test/quality.mjs, test/browser/phone-start.mjs (every demo and starter in play mode: the
    loading screen stays until a frame is drawn, no long frame after it, not black; a forced loseContext() shows the
    Reload notice with no further errors; Reload comes up lighter; starter-walk also as an iPhone).
  - Docs: ENGINE.md "Start-up, lost context, frame errors" and the lighter step under "Quality tiers"; AGENTS.md "The
    start-up"; docs/HOWTO.md "Start without a stall".
- Look options (render / world, all off by default; the picture is unchanged without them): `weathering()` material
  patch (`src/render/MaterialPatches.js`: macro value / hue / roughness breakup, grime from the ground, rain streaks,
  dust, optional fading and chips; `GLSL_WEATHERING`, `bakeWeathering`, `weatheringAt`, `WEATHERING_DEFAULTS`; test
  `surface-detail`); Atmosphere `cloudStyle: 'lit'` (a soft cloud deck lit by its relief), `twilightKey` (the
  afterglow stays the key light after sunset) and `lowSunEnv` (warmer, brighter environment light at low sun);
  `applyFoliageLighting` / `applyFoliageLightingTo` and `buildTreeMeshes({ foliageLight })` (leaves lit as leaves);
  `enableFacadeDetail` on `createFacadeMaterials` (dim rooms, street spill, panes that differ, shades, weathered
  curtain walls); PostFX `look: { aoLit, aoTint, lift }` (AO on the ambient only, its tint, a lifted floor black);
  `NearestLights({ spot })` (clustered lamps as downward spots: round pools). HOWTO "Weathered walls and props";
  AGENTS rows for each; `npm test` runs 56 suites.
- Demos: each default look stays inside the smoke look gate, and each has `?look=open`, a brighter two-temperature
  alternative the gate does not check. NYC: cool sky and shade against warm lamps, lamp spots, lifted darks, glass
  that reflects the street, lit and dim rooms, wall drips and damp, lit street trees, weathered street kit. Miami:
  a soft lit cloud deck, the afterglow key, lit foliage, aged stucco with dirt runs, shrubs, the neon tubes off
  (`?neon=1`), AO on the ambient. Halloween: regraded inside the gate, the candy's coloured halos cut to small warm glints, smoother carved pumpkin edges and breathing candle light, the green window and blue door calmed, inscriptions, shaped capstones and clapboard (desktop), AO on the ambient, `?look=open` with a small black lift. Starters: lit clouds (drive also the low-sun fill), AO on the ambient, weathered posts and lamp, broad patches on the walk's ground.
- Starter fixes: starter-walk's lamp glows again (glass emissive 8, over the dusk bloom threshold; it was 1.6) and
  pools at intensity 12 over the dark gravel and earth (docs: 8 to 12 for a garden lamp); `parkCorner` /
  `countryRoad` boulders are one smooth-shaded mesh with fracture faces, mottled vertex colour, a dark foot, stone
  grain and `weathering()`; `countryRoad`'s asphalt sits 6 mm up (was 20 mm, above the car's contact shadow) with
  world-space patching, and starter-drive textures it with `asphalt_02` and a firmer contact shadow; `GameShell`'s
  pause button shows on every device by default (`pauseButton: true`; `'auto'` is the old touch-only), so
  `?autostart=1` still has a visible way to pause and reach the tiers; `test/browser/howto.mjs` takes its headlight
  captures with the loop frozen and the car hidden (deterministic).
- Demo fixes: Halloween's lantern halo sits clear of the rind (a lantern seen close no longer shows a dark hexagon).
  NYC: the shop light moved out of the awning valance (no white blob), the lamp highlight on shop glass is capped to a
  small point, tighter street-lamp pools, pedestrian signal lenses at a night level, and the A-frame sign stands on its
  feet. Miami: the dusk cloud deck stops early where the sky is certainly clear and reads its noise lattice from a
  table baked once (same picture), the lifeguard huts drop faces nobody sees, and the beach is back at its baseline
  cost. Street furniture (`src/world/Furniture.js`): the bench backrest and its iron uprights recline instead of
  leaning over the seat, the bistro chairs' backs lean away from the table, the utility pole's braces rise from the
  pole to the crossarm, and the A-frame's chalk panel and lines follow their board.
- Fix pass (after the look pass): street lamps as shielded spots: `ClusteredLights.setSpot(..., near)` and
  `NearestLights({ spot: { near } })` (m, default 0 = off, 0.25 m steps) fade a spot in over its first `near` m along
  its axis, so a lamp's own pole and the wall at head height stay unlit; `near` is packed into the stored decay
  (decay + 8 x round(near x 4)), so a shielded spot's decay must stay below 8. nyc-night's lamps are 44 degree cones,
  twice as bright, with a 5 m shield (a quarter less in `?look=open`, whose exposure is higher). `src/world/Scenery.js` (world): `countryRoad`,
  `parkCorner`, `groundCover` (a grass-ground patch: broad lush / dry / bare patches and gravel paths) and
  `paintedLines`; the starters now drive a country road with a lay-by and walk a park corner (test `scenery`;
  catalogue entries `engine-country-road`, `engine-park-corner`). Thinner, wispier tyre smoke (`TyreFx`), a matte
  walker, louder footsteps, lighter dry asphalt. NYC: near panes no longer mirror loose lit windows, dim rooms lit low
  and deep, shop interiors with a counter and pendant lamps, true-width tar and cracks, no gutter litter across junction
  boxes, more garbage piles and trash cans. Miami: a soft key glint on facades, softer wet-sand edge and neutral dusk
  sand, fibrous street-palm bark, lifeguard huts with form and aged paint, readable far window rows; the open look
  less pink. Halloween: readable moonlit village ground, night jack-o'-lanterns, a fill on shaded walls, muted
  signposts, 400 real lane stones (desktop), leaf-sized litter. The steering-assist allocation gate now gives its
  32 B budget to the measurement as well (it retried every window against 1 B and failed when the last one held a
  GC). The Halloween bench snaps the lantern lights to full at each pose (the knoll's lantern in 'house' rendered
  unlit). `npm test` runs 57 suites.
- Sound kit (audio): `SoundBank` with 18 named sounds rendered in plain JavaScript (`SOUND_PRESETS`), `Footsteps`, a
  voice policy (`VoicePool`), the 'safe' master chain and `setPaused` / `setMuffle` / `duck` on `AudioBus`,
  `audioSelfTest` / `analyseMix` / `encodeWav`, and the `samples/sound-check/` page (a card per sound, the measured
  ten-second mix, a WAV download). Every sound and the mix are measured; no one has listened yet. `VehicleAudio`
  gains `wind` / `tyres` options (default on). Tests: `audio-dsp`, `audio-voices`, `audio-bank`; smoke runs the page's
  self-test.
- GameShell (ui): loading bar that keeps moving, start card over the blurred scene, pause card with volume, game
  toggles / sliders and quality tiers, saved settings (`createSettings`); the start click is the audio gesture; touch
  controls hide while a card is up. `LoadingScreen({ compositor: true })`. `QualityMenu` exports its tier rows
  (`buildTierRows`, `chooseTier`). Tests: `shell` (Node), `test/browser/shell.mjs` (now on starter-walk's own shell
  with its real `AudioBus({ master: 'safe' })`).
- Drive feel: `SteeringAssist` (opt-in through `VehicleInput { assist }` and `update(dt, car)`), `TyreFx` (skid marks
  and thin smoke from tyre sliding heat; puffs rise as they grow so the road does not cut them), `VehicleHaptics`
  (gamepad rumble), and `VehicleController` tyre outputs (`steerLimit`, slip angles and peaks, `wheels[i].slideHeat`);
  dynamics unchanged bit for bit. Tests: `steering-assist`, `tyre-fx`, `test/browser/drive-feel.mjs`.
- Car and camera: `createCarVisual(type)` (world), an HD car with wheels on the physics, lamps and a contact shadow,
  whose `spec` is `ROAD_CAR_SPEC` resized to the body; `rig.addTrauma(x)` on every rig, `ChaseRig({ feel: 'road' })`,
  `landingDip` / `sprintFov` and `rig.land(speed)` on the character rigs; all off by default (main's poses, pinned).
  Tests: `car-visual`, `camera-feel`, `test/browser/car-camera.mjs`. Asset catalogue entry `engine-car-visual`.
- Starters: both open with the game shell (title, controls, start click, Esc / P pause with volume and quality,
  saved). starter-drive drives the hatchback with the steering assist on (pause-card toggle), skid marks and smoke,
  the road-feel chase camera with a short shake and a thud on a hit, the motor, road roar, wind and squeal; a 30 m
  asphalt apron over the first 120 m, distance haze, marker posts (two instanced meshes). starter-walk has footsteps,
  a landing thump with a camera dip, a dusk bed, a hooded lamp that hums and pools light, a contact shadow under the
  walker and distance haze. New HOWTO recipes: "Loading, a start screen and pause", "Car sounds", "Steering assist,
  skid marks and smoke"; "Play a sound" and "Drive a car" rewritten. Browser scripts that press keys load the
  starters with `?autostart=1`. `npm test` runs 55 suites.
- input: `VehicleInput.enabled` (get / set), the InputMap's `enabled` as on CharacterInput: false silences every
  vehicle action (additive; nothing else changes). Tested in test/character-input.mjs.
- docs/HOWTO.md: new recipes "Get in and out of a vehicle" (two inputs, two rigs with `active: false` /
  `activate()`, `interact` made alwaysOn, an OUT touch button, the parked car on the handbrake), "Headlights" (two
  clustered spots re-aimed per frame on desktop, one real SpotLight with its target on the body on mobile; the Miami
  demo's values) and the lamps tier switch (ClusteredLights on desktop, a NearestLights pool on mobile); "Clustered
  lights" names the `setLight` arguments and adds a street lamp; "Drive a car" has the van spec; "Add a sample page"
  says `Object.assign` copies fields by value. Each is a marked region of test/howto/recipes.js, run by
  test/howto.mjs (van) or test/browser/howto.mjs (now three page loads: desktop, mobile, get in / out; the headlight
  checks compare captures with the lights on and off: brighter ahead, unchanged behind). starter-drive's page contract
  also exposes `body`.
- ENGINE.md: "Quality tiers" has a table of both tiers' values, checked against `QUALITY_TIERS` by test/docs.mjs; the
  input section lists the default keys, gamepad buttons and touch controls of CharacterInput and VehicleInput.
- AGENTS.md: the engine's procedural vehicles and furniture face -Z; the page contract's `Object.assign` trap; two
  API rows (drive and walk on one page, headlights).
- Asset catalogue: docs/ASSETS.md gives every snippet in full and each entry's description (folded under its table;
  the "Use" column shows the line that makes the asset); NYC texture sets lead with `nyc/textures/` and say what
  `nyc/textures-512/` is; engine vehicle and furniture entries state their facing, origin and size, and their
  snippets switch the lamps on (`userData.u.uDark` / `userData.u.uNight`), with the affected thumbnails re-rendered.
- Types (JSDoc): `buildTreeMeshes` options (`groundAt(x, z)`) and result (`TreeMeshes`, `update(dt, cameraPos,
  darkness, time)`); `createFurnitureMaterial` / `createPanelMaterial` / `createVehicleMaterial` type their
  `userData.u` uniforms. test/types/check.ts uses them.
- Starters: `samples/starter-walk/` (a third-person walker: animated GLB, CharacterController, CharacterInput,
  ThirdPersonRig, AnimationController blend tree, textured ground, a NearestLights lamp, Atmosphere, PostFX, quality
  tiers, a HUD readout, a jump sound) and `samples/starter-drive/` (a box car on VehicleController with ROAD_CAR_SPEC,
  VehicleInput, ChaseRig, a textured road with post colliders, Atmosphere, PostFX, quality tiers, a speed readout):
  one main.js each (~140 lines), public imports only, listed on samples/index.html under "Starters" and in the smoke
  test (desktop and mobile tiers; a page without poses must draw something).
- vite.config.js finds every `samples/<name>/index.html` (except `public`, `shared`, `dev`): a new sample needs no
  registration.
- physics: `ROAD_CAR_SPEC`, an ordinary road car (1.35 t, ~110 kW, 0-100 km/h ~7.5 s, ~190 km/h, no thrusters, no
  damage), a partial spec merged over ROADSTER_SPEC; VehicleController's JSDoc says the default spec is the flying
  Roadster and lists the main spec fields. Types: `VehicleSpec`, `VehicleControls`.
- `PhysicsWorld.addStaticBox` also takes `{ min: [x, y, z], max: [x, y, z], kind }` or `{ center, size, kind }`
  (arrays or {x, y, z}); the positional form is unchanged.
- core: `PoseInterpolator(source)`: render interpolation between fixed steps (`save()` before each step,
  `apply(object3d, alpha)` per frame, `snap()` after a teleport) for anything with `position` (+ `quaternion`).
- render: `NearestLights` moved to the render layer (it depends on three.js only) and exported from
  `@vibe/engine/render`; `@vibe/engine/world` and `src/world/NearestLights.js` re-export it. Its `intensity` is
  documented (three's PointLight candela; the demos' values: 7.5-8 for lanterns, up to 260 for city street lamps).
- `loadTextureSet` accepts the manifest's role key ('grass') as well as the set id ('leafy_grass'), takes
  `basisPath` and `quiet` options, and prints one console warning per set when the manifest does not list it (naming
  the ids and roles it has) or the albedo is missing (naming the URL tried), instead of returning null silently.
  `loadTextureManifest(base, { quiet })` warns once per root whose manifest cannot be fetched; the world layer's own
  loads stay quiet.
- AnimationController: a state whose clip name is not in the clips throws an error listing every clip name (and
  suggests the one ending with the requested name); `play()` of an unknown node lists the states and trees.
- GBuffer / PostFX `track()`: the shared-material note is now a console.info saying a copy was made and nothing needs
  doing (was a warning).
- Types (JSDoc): loadTextureSet options and result (`TextureSetOptions`, `TextureSetResult`, `TextureManifest`),
  AnimationController descriptors (`AnimationStateSpec`, `BlendTreeSpec`), `AddBodyOptions`, `Engine.renderFn(scene,
  camera, dt)` / `onResize(width, height, pixelRatio)`, Atmosphere's options (`AtmosphereOptions`; legacy parameters
  optional) and `update(cameraPosition, dt?)`, `PostFX.track(object3d, opts?)`, `GltfAsset` (`assets.get<GltfAsset>`),
  `resolveQuality()` (`QualityChoice`, `TierSettings` with room for a game's own groups), VehicleController's spec /
  controls / `step` / `reset`, `CameraRig.setTarget` and the rigs' states (`ChaseTargetState`,
  `ThirdPersonTargetState`), `VehicleAudioState`; test/types/check.ts uses each as a game would.
- PostFX `renderScale` (option, `set('renderScale', s)` / `get`, s in [0.5, 1], default 1 = unchanged: no new define,
  every shader text pinned to the previous one): temporal upscaling, in effect only under TAA (else 1, the request
  kept). The scene / G-buffer target, exposure, AO, SSR, volumetrics and the camera jitter run at the drawing buffer
  x s (`internalWidth` / `internalHeight`, `renderScaleInEffect`, `onInternalResize(w, h)` for the clustered-light
  tile mapping and the scene copy); the TAA resolve upscales (define `TAA_UPSCALE`: each output pixel windows the
  internal 3x3 by the distance from where each texel sampled the scene this frame, the history at output resolution,
  the variance clip from the internal neighbourhood, and a per-frame weight that grows when the nearest sample lands
  on the pixel centre, so detail above the internal resolution accumulates from the jitter; `TAAPass.setUpscale`,
  `upscaleWindow`, `upscaleProximity`, `taaUpscaleMeanWeight`); the final pass, motion blur and DoF map their depth /
  G-buffer reads to the internal texel (`FINAL_UPSCALE`, `MB_UPSCALE`, `DOF_UPSCALE`). Resizes, TAA off / on, live
  scale changes and G-buffer rebuilds restart the history. Measured on the city demos' desktop poses at 2268x1473
  (converged captures against scale 1, alternating in-page A/B): s 0.87 saves 1.0-1.4 ms a frame, 0.8 1.6-2.3,
  0.75 1.9-2.9 (miami beach about half) at 96-99 % of the sharpness (a bilinear upscale of a native 0.75 frame:
  50-60 %), but nyc-night's square and sidewalk exceed the perf image guard at every scale (0.38 / 0.53 mean at
  0.87, mostly wet-road sparkle, the LED billboard and foliage shaded at the lower resolution) and the per-pixel
  flicker at rest is 8-64 % above scale 1 on every pose; a TAA blend of 0.96 under upscaling brings miami-drive to
  about scale 1's flicker but not its car pose's sharpness. So the demos stay at scale 1. nyc-night and miami-drive
  now size the world's clustered lights / scene copy from PostFX's internal size (identical at scale 1).
- Bench harness: `converged(frames = 48, scale, into)` captures a pose as TAA converges at rest (the sample's new
  `converge: { begin, end }` hook: TAA jittered and accumulating from a reset history, everything else as `quiet()`
  holds it), then returns to the held state; repeated converged captures hash equal and leave held captures as they
  were (the smoke test checks both on every pose). The three demos pass the hook.
- ClusteredLights `cutoff` (constructor option and property, default 0 = unchanged): a point light is clustered, and
  lights a fragment, only out to its reach, where its brightest channel x three's distance attenuation falls to the
  cutoff (same units: linear colour x intensity / m^decay), never beyond its range. Above twice the cutoff it lights as
  before; between twice the cutoff and the cutoff it fades to 0 (cut hard, every light ended in a ring: about 2.5 /
  255 on nyc-night's pavement at 0.03). A cut light stores -(decay + 1) in row 1 w and its range and the cutoff in row
  2 xy (fetched only for such a light). Spots keep their range. Measured on nyc-night (desktop): the clustered loop
  costs 0.8-1.85 ms a frame, of which the BRDF only ~0.3 ms and the CPU clustering and upload < 0.05 ms: the cost is
  lights listed far out where they add next to nothing. nyc-night's desktop tier uses `lights.cutoff` 0.0025: in-page
  A/B 0.11 / 0.45 / 0.44 ms saved on avenue / square / sidewalk, static captures 0.012 / 0.004 / 0.005 / 255 mean and
  < 0.1 % of pixels over 2 / 255 (0.03 saves 0.22 / 0.69 / 0.79 ms but takes soft far highlights off the wet pavement,
  up to 7 / 255). miami-drive does not use it: at 0.01 and above a street lamp's highlight leaves the car's roof, and
  at 0.0025 nothing measurable is saved.
- Atmosphere `shadows.farInterval` (2 cascades; default 2 = unchanged, the far map on even frames): the far map
  re-renders every farInterval-th frame, and above 2 also as soon as its box is 0.1 half sizes off (a pose, a quick
  turn: the box leads the view). Where the NYC live frame's own work goes (in-page A/B, ms a frame by pose): all of
  `live.frame` 1.0-1.6; `world.update` 0.5-0.9, of which the Atmosphere update (the far-map schedule) 0.45-0.8;
  signage, facade grade, air glow and car shadows ~0; the GPU steam step <= 0.1; the clustered light list's CPU work
  and upload <= 0.07. nyc-night's desktop tier uses 8 (in-page A/B, 7 rounds: 0.29 / 0.31 / 0.66 ms saved on avenue /
  square / sidewalk), miami-drive's 4 (0.15-0.18 ms on every pose; 8 would save 0.1 ms more); static captures
  unchanged. In motion, moving casters beyond the near map (traffic) cast at 60 / farInterval Hz instead of 30 Hz:
  faint moonlight shadows on nyc-night, but under miami-drive's dusk sun every 8th frame would let a car's shadow trail
  it by up to ~1.8 m, hence 4 there.
- halloween bench page (`?bench=1`): deterministic between loads and days. The title's three ghosts rose at graves
  drawn with Math.random, so a pose drew 0-6 cloth meshes more or less from load to load (graveyard: 49, 53 or 55
  draw calls) and full baseline updates refused; the bench page now draws them from a fixed stream, one where every
  pose draws what the recorded baseline did. Its night's seed (candy and porch layout, rng.js) was the date: the
  bench page now shows one fixed night (`BENCH_SEED`, 20261113, the date of the current golden images) unless the URL
  names a `seed`.
- SSR `interval` (SSRPass option and `postfx.set('ssr.interval', n)`, integer 1..4, default 1 = unchanged): trace and
  denoise every n-th frame and reuse the buffer in between; the TAA composite (new define `TAA_SSR_REUSE`) reads the
  reused buffer where each pixel's surface was when it was traced (G-buffer velocity x frames since, plus the jitter
  change). A trace is forced after a history reset / pose / cut, a skipped frame, a resize, `reset()` (PostFX calls it
  when TAA's history restarts, so held bench captures are this frame's own trace) and any option change; without TAA
  the interval is 1 in effect (the request is kept). `ssrPass.age` / `tracedJitter`, `taaPass.resetPending` are new.
  nyc-night and miami-drive use interval 2 on the desktop tier: 0.3-0.5 ms a frame saved on nyc-night, 0.25-0.4 ms on
  miami-drive (in-page A/B), static captures unchanged; in motion the reused frames lag one frame where reflected
  content moves differently from its surface (wet-street highlights walking forward), and SSR's cost now falls on
  every other frame.
- Surface shaders skip work whose weight is zero (the picture is unchanged): the sidewalk / kerb material
  (`MapWorld`) reads its cast-concrete scan only where a face is not flat (`textureGrad`, gradients taken outside the
  branch); nyc-night's facade lamp wash skips each lamp beyond its fall-off reach, and its street surface runs the
  long-crack, oil-blot and paint-chip noises only where their zone or the paint is non-zero.
- nyc-night: the facade lamp wash takes the 4 nearest lamp heads, not 12 (8 on mobile): the loop costs every wall
  pixel whether a lamp reaches it or not, and the lamps stand 60 m and more apart with a 17 m pool, so the 5th
  nearest is a pool of a few pixels over 100 m away.
- Bench harness (`createBenchHarness`, `src/core/Bench.js`): an optional `live: { dt, begin, frame, end }` hook group.
  With it, `bench()` (and so `run()`, `report()` and `npm run perf`) measures frames as played: `begin()` undoes what
  `quiet()` holds (TAA and volumetric jitter and history, eye adaptation), each warm-up and timed frame is
  `frame(dt)` (the play loop's render-side work: atmosphere and shadow-cascade schedules, clustered light lists, GPU
  steam, the car probe; no gameplay, physics, traffic or streaming) and then the render, warm-up is at least 12
  frames (whole 12-frame cycles until 150 ms ran, while the GPU clocks up), and `end()` (puts back exactly what the
  frames moved), `quiet()` and warm frames (as many renders in all as a held bench, modulo 12: renderFn's shadow-map
  cadences end in the same phase) return the harness to the capture state: captures after a bench hash equal to
  captures before it, and `info()` counts the same passes. The three demos pass one. Measured ms rise (a held frame
  resolved TAA from a fresh history and skipped the far cascade, light uploads, particles and the probe); the
  pictures do not change. Without `live`, `bench()` is unchanged.
- nyc-night: in play the moon's near shadow map is tied to the frames between the far map's (it was a counter of its
  own that happened to alternate with it; with both maps on the same frames the bench read about 0.7 ms more).
- `TextureSets.options.maxAnisotropy` caps the texture arrays and `loadTextureSet` maps (unset = the GPU maximum, as
  before); the two city demos pass the desktop tier's `textures.anisotropy` (8): 16x on grazing streets costs GPU time.
- Atmosphere `shadows: { skipUnlit: true }` (on in both quality tiers; Halloween passes the tier's): the directional
  light loop skips RE_Direct where the light is black at the pixel (cascade lights, full shadow), which adds exactly 0
  there; `installSkipUnlitChunk` (`render/shadowSkipUnlit.js`), `test/skip-unlit.mjs`. Off, the shaders are unchanged.
- `world/Shore.js` reads its texture sets from the shared texture root (`textureBase()`, so `TextureSets.options.base`
  applies) and no longer requests a set the root's `manifest.json` does not list: a game that ships its own sets gets
  no 404 per map (the two city demos logged eight each), and the procedural stand-in is used at once. Without a
  manifest the maps are tried as before. `sharedTextureManifest(base)` (one request per root per page, used by
  `loadPbrTextures` and the shore) and `manifestListsSet(manifest, id)` are exported from `@vibe/engine/render`;
  `test/texture-manifest.mjs`. The rendered frames are unchanged (pixel differences at load-to-load noise).
- `samples/index.html` declares an empty icon (no favicon 404).
- `test/vehicles-hd.mjs`: the build-time check is a blow-up guard (1500 ms), not a machine-speed limit.
- `samples/nyc-night`: the desktop tier caps the pixel ratio at 1.5 (2268x1473 on a 14-inch MacBook Pro), as
  `samples/miami-drive` already did; `bench/budgets.json` measures the two city demos' desktop views at that size
  (10.7-11.6 ms and 6.3-11.5 ms against the 12 ms budget; native 3024x1964 was 16.5-18.1 and 10.0-16.9).
- `SSRPass` denoise: where the centre and all eight taps of the reflection buffer are 0 the blur writes 0 without
  reading the full-resolution depth and normal (fewer reads, the same output).

## 1.1.0-beta.1 — 2026-11-12 — NYC and Miami demos, quality tiers, asset detail
A pre-release from the `feat/nyc-miami-demos` branch. Before / after captures: `docs/BEFORE-AFTER.md`. Known open
point: the two city demos' desktop tier misses its 12 ms frame budget at 3024x1964 (15-19 ms on an Apple M4); the
mobile tier, memory and download sizes are inside every budget (`npm run perf`). This release also carries the
"Halloween 2026" section below, which had not been released.
- High-detail vehicles (`src/world/Vehicles.js`): `makeVehicleGeometry(type, { lod: 'hd' | 'mid' })` for the eight car
  types. `'hd'` (36-40 k triangles): the same profiles as LOD 0 resampled into a smooth body with deliberate hard
  edges and shut lines, recessed head and tail lamp units with ribbed cells, a grille, mirrors, handles, wipers,
  blended glass over a modelled interior, tyres with tread and three rim designs over discs and calipers, a floor pan
  and exhaust. `'mid'` (8-9 k): the same body at fewer stations, opaque glass, no interior. One shared, indexed,
  packed geometry per type and level (about 1.5 MB / 0.4 MB), built on first use. `makeVehicleParts(type, { lod })`
  returns body, glass, interior, the four wheels and calipers and their pivots for a drivable car;
  `createVehicleMaterial({ hd, glass, envIntensity })`; `getVehicleAtlas()` (plates, tyre lettering, tread, paint
  flake, lens patterns, generated once). LOD 0 and LOD 1 are byte-identical (pinned in `test/vehicles-hd.mjs`).
- `Traffic` / `MapWorld({ traffic })`: opt-in `hd: { count, radius, midCount, midRadius, parked, shadowProxy }` draws
  the nearest moving and parked cars at the high-detail level and a second ring at the mid level, with hysteresis,
  G-buffer velocity for TAA and low-poly shadow proxies; `traffic.refreshHD(position)`, `prepareHD()`, `hdStats()`.
  Also opt-in: `mix` (fleet share per vehicle type) and `area` (recycle / spawn radii, for denser streets from the
  same fleet).
- `src/render/Memory.js` (`releaseStaticGeometry`, `releaseTextureData`, `createMemoryTrim`) and
  `world.trimMemory(renderer)`: opt-in, one-way release of CPU copies after upload (static vertex arrays, the
  per-vertex arrays of instanced shapes, data and compressed texture pixels, the road network's build buffers).
  Tested in `test/memory.mjs`.
- `Buildings.js`: `buildingStyle(...)` (the style a building resolves to, for code that dresses the engine's facades),
  `style.storeProb` and `style.storeDressing: false`; all default to the previous output.
- `TextureSets.options.base` and `options.manifestIds` (a sample's own texture folder, and its own scan per role).
- KTX2 texture compression runs in this repository: `ktx2-encoder`, `jpeg-js` and `ktx-parse` are devDependencies
  (`tools/compress-textures.mjs`); the Miami demo ships compressed sets beside the JPG fallbacks.
- Night NYC walk (`samples/nyc-night`): Midtown baked from OpenStreetMap at late dusk (`?t=night` for full night);
  a damp street surface with scanned asphalt, cracks, seams, patches, worn paint, granite kerbs, manholes, plates and
  tree pits; photoscanned street furniture (hydrants, cans, garbage-bag piles, barriers); facades with scanned
  masonry, grime, graded light, sparse lit windows, window frames and air-conditioners placed from the real window
  layout; shop fronts, shutters and lobbies as geometry; tower crowns and rooftop plant; original LED screens and
  neon as clustered lights; lamp cones and haze halos; steam; a walker (first and third person) and pedestrians.
- Miami drive (`samples/miami-drive`): South Beach baked from OpenStreetMap at dusk (`?t=13` for daylight); a dune
  road with a 2k scanned surface, a parallax bank, stones, shrubs, grass and detailed palms; 2,001 buildings built
  from their footprints as Art Deco hotels, mid-century slabs, towers and shops with recessed windows, balconies,
  lobbies, signs and weathered stucco; a calibrated dusk sky with procedural cumulus; the hero car (the Khronos
  "Car Concept" sample model, CC-BY 4.0, on the desktop tier; a generated sedan on phones) on the engine's
  `VehicleController` with a tested road-car spec (`test/miami-car.mjs`), a live reflection probe, synth engine
  sound, skid marks, smoke, knockable props and a minimap HUD.
- The look gate: `npm run smoke` fails a sample pose whose tone or palette leaves its limits (low-key exposure,
  nothing clipped, one hue family), measured by `window.__sample.look()`.
- Performance ratchet: `npm run perf` (`test/browser/perf.mjs`) measures every sample view (page x quality tier at a
  fixed size, `bench/budgets.json`) and reduces the result to one score, 100 x the geometric mean of frame budget /
  measured ms over every pose; it compares with the committed `bench/baseline/<machine>.json`, guards the picture
  (golden images of the baseline, load-to-load noise calibrated), the draw-call / triangle / heap / asset counters and
  the run's own noise, and records kept, accepted and dropped changes in `bench/LOG.md`. `--costs` adds the pixel share
  of the frame and the cost of every on / off knob. `bench/README.md` documents it; `bench/LOOP.md` is the runbook for
  an optimisation loop.
- Bench harness (`src/core/Bench.js`): `look()` / `lookStats(capture)` (tone and palette statistics of a frame:
  luminance mean / median / percentiles, shares of dark and bright pixels, mean saturation, saturated share per hue),
  gated per page and pose in `npm run smoke`; `report()` and `?perfreport=1` (an on-device measurement of every pose
  with a copyable JSON result, for phones and tablets).
- `SSRPass`: opt-in `denoise` (a separable depth- and normal-aware blur of the reflection buffer, radius by roughness;
  default 0 = off, output unchanged).
- Samples replaced: the four test samples `canyon-run`, `city`, `character` and `sandbox` are removed (they are in
  git history: `main` at fc73161). Two demos take their place: `samples/nyc-night/` ("Night NYC walk": buildings and
  night lighting) and `samples/miami-drive/` ("Miami drive": assets, driving feel and physics). `samples/halloween/`
  (Midnight Candy Run) stays. `vite.config.js`, `samples/index.html`, the browser smoke / bench scripts and
  `bench/release-sweep.js` list the three; the smoke script also runs `nyc-night-mobile`, `miami-drive-mobile` and
  `halloween-mobile` (the same page with `?quality=mobile`), and reports the Halloween game (no bench harness:
  `window.__game`) as loaded-and-skipped, failing on console errors.
- Quality tiers (`src/core/Quality.js`, exported from `@vibe/engine/core`): two presets, `desktop` (Macs, laptops and
  desktops with a real GPU) and `mobile` (phones and tablets), as plain option groups a sample spreads into Engine /
  Atmosphere / PostFX / MapWorld (`QUALITY_TIERS`, `tierSettings(tier, overrides)` deep-merges without touching the
  presets, `defineTier(tier, patch)` adds a game's own keys). `recommendTier()` picks from the device (phone or tablet
  user agent, an iPad reporting a Mac, a coarse multi-touch screen, a software or weak integrated GPU, 4 GB or 4 cores
  and below: mobile). `resolveQuality()` takes `?quality=desktop|mobile` (legacy `high` / `low` map to them), else the
  stored choice (`storeTier`, localStorage `vibe.quality` or a game's own key), else the recommendation. Node-safe:
  it checks `window` before `localStorage`, so Node 22+ prints no ExperimentalWarning. Tested in `test/quality.mjs`.
- `QualityMenu` (`src/ui/QualityMenu.js`, exported from `@vibe/engine/ui`): a settings gear and panel listing both
  tiers, the device's pick tagged "Recommended"; a change stores the tier and reloads (or calls `onChange`);
  `addRow(label, control)` for a game's own settings.
- Midnight Candy Run uses the tiers: its light look (`LOW`) is the mobile tier, picked by `resolveQuality` (phones and
  tablets as before; `?quality=low|high` still work), and the title's gear / the pause screen's GRAPHICS button open
  the quality panel, centred over the screen, never during play. The look of each tier is unchanged.
- Midnight Candy Run look remaster (no rule, balance, layout, collider or pickup change; `?look=classic` keeps the
  first look): a cool, desaturated moonlit night with a violet lean where the lanterns, windows and candy are the
  saturated accents, exposure kept off the clip (a 384 px procedural moon with maria and craters, smaller halos with a
  tighter core, lit windows that show a room); CC0 Poly Haven ground scans (grass, leaf litter, the lane's gravel) on
  the terrain with normal maps on desktop (`samples/public/halloween/CREDITS.md`, 5.4 MB, phones load 435 KB of 512 px
  albedo); pools of light from the porch lamps and the gate's candles on the ground and facades (desktop); a
  two-layer tree line at 4x the resolution; denser, drier grass; weathered prop grain; desktop on the G-buffer path
  with TAA; quieter HUD pills. `?bench=1` builds the world without a round and exposes the bench harness
  (`window.__sample`: gate, graveyard, village, house), and the smoke test gates its look (`PAGE_LOOK.halloween`).
- Midnight Candy Run remaster, round 2 (objects; same rules): CC0 material scans on the props (boards, slate,
  masonry, lichened stone, bark; normal maps on desktop) chosen per part by a `surf` vertex attribute (props.js SURF,
  looks.js patchSurfaces), rust on the iron; pumpkins with a skin (streaks, scars, a waxy sheen) and finer decor
  pumpkins; candy in cellophane with crinkles and a small sharp highlight; trees with rounder trunks and a third level
  of branches (desktop); clumped grass, leaf drifts against fences, walls, graves and trunks, twigs, mushrooms, stones
  along the lane, puddles (ground cover, instanced); sample-side cumulus puffs with a silver rim toward the moon
  (`samples/halloween/clouds.js`); ghost sheets thinner at the silhouette; a contact shadow under the kid. Desktop adds
  5.8 MB of scans, phones 0.58 MB; the phones' frame time is unchanged (props without the procedural detail fetch).
  `?bench=1&closeups=1` adds look-development close-ups (not in the smoke / perf views).
- Midnight Candy Run remaster, round 3: the cumulus billboards are off by default (`?clouds=1`; the sky shader's
  cover is back to 0.36). Desktop under its 12 ms budget at 3024x1964 (gate 14.6 -> 11.8 ms): grass and the small
  dressing fold away with distance, the ground's normal maps and second sample only within ~30 m (normals at 2x
  anisotropy), the lamp pools limited to the 3 nearest, AO at 0.4 MP; the bench registers cost knobs for
  `perf.mjs --costs` (G-buffer / TAA, volumetrics, grass, cover, mist, pools, ground normals, bloom, AO). Objects
  (desktop unless noted): smooth jack-o'-lanterns (a spline-resampled profile, ~3.4k triangles) each with its own
  build (squat, tall, lopsided), carved faces that show the lit hollow through a deeper cut, a lid seam; smoother decor
  pumpkins; carved epitaphs on the slab gravestones (R.I.P., names and dates, a winged skull, a willow; one
  instanced decal); porch lamps as lanterns with muntins and a small flame core (both tiers); chimney pots, sagging
  gutters and downpipes on the cottages; slate rows follow the roof's slope (the east cottage); a faint sky fill on
  boards and masonry facing away from the moon; per-part material kinds on the witch (weave on cloth, strands on the
  braids). Phones: frame time equal to the classic look within 0.02 ms.
- The Roadster repository is retired: the README no longer links it, and `tools/README.md` marks its San Francisco
  defaults as historical. Older entries below that mention Roadster or the removed samples are kept as they were.

## Halloween 2026 (first released in 1.1.0-beta.1)
Phone touch options for the input layer, all opt-in (without them the touch controls are placed and behave exactly as
in 1.0.0), driven by the new Halloween game sample (`samples/halloween/`, "Midnight Candy Run").
- `TouchControls`: `safeArea: true` measures every offset from `env(safe-area-inset-*)` (notch, home indicator);
  per-entry `portrait: { ... }` overrides re-applied on rotation (`relayout()`; listeners only when an entry has one);
  `floating: true` sticks whose base jumps under the thumb anywhere in their `zone` and returns on release;
  `setProgress(id, p)` draws a cooldown ring on a button (no string built per call), `setLabel(id, text)`, `get(id)`.
  New helpers `isPortrait()`, `resolveTouchEntry(entry, portrait)`, `touchEdge(px, edge, safeArea)` (pure, tested in
  `test/character-input.mjs`).
- `CharacterInput`: `touchOptions` (passed to TouchControls, e.g. `{ safeArea: true }`); touchpad entries take the
  safe-area insets and `portrait` overrides too; `touchReveal: { hideOnKey, onChange }` shows hidden touch controls on
  the first real touch (a laptop with a touchscreen) and hides them on a key press; `touchShown`.
- `TouchControls` button entries take `hitSlop: px` (opt-in): an invisible ring that far around the button presses it
  too, so a thumb that lands a little off still hits; the drawn button and its bounding box keep their size (portrait
  overrides apply; `setLabel` keeps the ring).
- `CharacterInput` touchpad entries take `slop: px` (opt-in, default 0): a drag only turns the view once the finger has
  moved that far from where it landed (the travel up to there is dropped), so a tap that slides does not look around.
- `isTouchDevice({ multiTouch: true })` also counts a coarse multi-touch device with a fine pointer attached (an iPad
  with a keyboard / trackpad: iPadOS Safari reports a Mac user agent; a phone with a stylus). Without the option the
  rule is unchanged.
- `Atmosphere({ moonScatter })` (default 0 = off): at night the post fog glows toward the moon with that amount, and
  the new `scatterDir` / `scatterColor` fields (the `sunDir` / `sunColor` objects themselves without the option)
  follow the moon, so PostFX's fog glow and its volumetric pass light the night mist with moonlight shafts instead of
  going dark. PostFX and VolumetricPass read the new fields (falling back to `sunDir` / `sunColor`); without the
  option the output is unchanged, and by day nothing differs with it (`test/volumetric.mjs`).
- Halloween visuals pass (`samples/halloween/`): a deep indigo sky with moon-lit cloud edges and bats crossing the
  moon; less flat ambient and a stronger moon key; ground mist that glows toward the moon (desktop: volumetric moon
  shafts); world-space stone / bark / grass detail on the props and terrain (`looks.js`), contact shading and moss
  baked at the ground; stone gate pillars with candle lanterns, a porch lantern, halos over the lit windows, the crypt
  and the cauldron; denser grass that sways in the wind; the kid with a moonlit rim, a self fill that keeps its colours
  readable, a cape and hat tip that swing with the run, a lean and a landing squash; translucent ghosts with a cyan rim
  and a wispy hem, and (desktop) the nearest ghost casting a cold light; a two-ripple BOO shockwave and glow flashes on
  smashes, scares and big pops; a warmer, more contrasted night grade. Phones keep the same budget: no G-buffer, TAA,
  SSR or volumetrics, the 1.5 pixel-ratio cap and adaptive resolution; the hidden meshes (ghost sheets, shards, BOO
  rings) are drawn once at load so their GPU resources upload before play.
- Samples: `samples/halloween/` (third-person candy hunt: CharacterController + AnimationController, XPBD cloth ghosts on
  kinematic heads, fracturePieces pumpkin shards on the DynamicsWorld, NearestLights lantern lights, night Atmosphere +
  PostFX, synth music / SFX, phone-first touch HUD); `test/browser/halloween.mjs` drives it on desktop and in phone
  emulation (iPhone / Pixel / small / tall, portrait, landscape, rotation, safe-area insets, two-thumb input,
  backgrounding, five rounds with flat resource counts, `--perf` under 4x CPU throttling) and saves screenshots to the
  gitignored `test/browser/out/halloween/`.
- Midnight Candy Run gameplay pass from a bot playtest (phones first): desktop START captures the mouse (Esc frees it),
  the arrow keys turn; catches cost 10 % (2..12) and say "GRAB IT BACK!", the pack backs off, at most two chasers on
  phones; a stick dead zone with full speed at 3/4 deflection, BOO / JUMP hit rings, BOO lowest in portrait and glowing
  while a ghost is in reach; candy respawns ahead of the camera, a wider pull on phones, an edge marker for an
  off-screen big pop, ghost chevrons for chasers behind the kid, a directional moan, a steeper portrait camera, a
  first-session BOO lesson, and three more graveyard exits with a fence a jump clears (it was a 6 m wall, one gate).
- Midnight Candy Run gameplay round 2 (phones first, no engine change): ranks retuned from the bots for the new economy
  (0 / 40 / 90 / 160 / 260 / 420; the first is now "Little Pumpkin"), the next rank's threshold on the candy pill,
  rank-up and "NEW BEST!" call-outs, the pace against the best run in the clock line every 20 s and a rank ladder on
  the results; the Witching Hour finale (the last 30 s: candy x2, every lantern relit, a candy rain, catches capped at
  6, orange ghost auras, the countdown under the clock); a small camera shake, an FOV punch on BOO and a hitstop
  (gentler on phones, no motion with prefers-reduced-motion) and outlined call-outs; sweet streaks (a meter on the
  candy pill, +3 every 10th quick pickup); sharing a score (Web Share on phones, else the clipboard); a faint ring
  showing BOO's reach while a ghost is inside it; ghosts stay a veil at the lens; on touchscreens a push straight into
  a gravestone, tree or fence slides round it.
- Midnight Candy Run environment pass (`samples/halloween/environment.js`, phones first): the night escalates with the
  round clock from a breezy 11:57 to a storm at midnight. Wind gusts bend the grass and the dead trees (and their
  shadows) and blow autumn leaves through the view; the kid kicks leaves up as it runs; clouds thicken and race across
  the moon, which dims the graveyard while one covers it, and turns blood red in the last seconds; the ground mist
  thickens, mist banks drift, a grave breathes out mist as a ghost rises; soft sheet lightning with thunder in the
  last minutes; crows on the gate, the scarecrow, the crypt and the stones lift off when the kid runs near (or a BOO /
  thunder) and glide back later; flames gutter in the gusts, the house windows blink near midnight; the gate's leaves
  swing and creak; wind, thunder, caws and the creak are synthesized on the game's AudioBus. All GPU-animated from a
  few uniforms: three new draws (leaves and crows in one, the mist, the clouds over the moon), the trees and the gate
  through the props mesh, the lamps through light groups of the existing glow mesh, and the moon and its halo merged
  into one quad (one draw fewer); no per-frame allocation, its own seeded random stream; `heightAt` measures only the
  path segments near the point (same values, less work per spark). `prefers-reduced-motion` slows it and keeps the
  lightning a dim, slow swell. The Witching Hour calls `env.setFinale(true)`: the storm, the lightning and the blood
  moon at their peak (until Play Again or the title). No engine changes.
- `ClothMesh(store, cloth, material, { subdivide: k })` (opt-in, default 1 = unchanged): draws a k times finer grid
  through the particles, a Catmull-Rom surface (tensor product, borders extrapolated linearly) whose every k-th vertex
  is a particle, so a coarse cloth folds smoothly instead of in facets; refined once per `capture()` into scratch
  allocated once (linear in the particles, so interpolating refined grids is exact); `subdivide`, `gridX`, `gridY`.
  `test/cloth-mesh.mjs`.
- Midnight Candy Run assets pass (`samples/halloween/`, models only, all still built in code: no model, texture or
  sound files). The kid: chibi proportions, a toon face (glossy eyes with catchlights, blush, freckles, a smile),
  bangs and two braids that stick out sideways, a floppy brim and a bent drooping hat tip, a pleated cape with a
  crimson lining and stars, trumpet sleeves, a zigzag hem, curly-toed boots, the pail merged into the one skinned mesh
  (a per-vertex glow; three draws fewer), its own run / walk / idle / jump clips and a landing pose. Jack-o'-lanterns:
  ribbed (crisp creases per pixel), a curved stem and a curly vine, a carved face with depth (a mask texture of three
  faces and a parallax march into the cut), shards shaded with the ribs and with fibres and seeds. Ghosts: a round
  head and a hanging skirt on the same cloth (pinned lower on a taller dome, 2x subdivided), a scalloped hem, a cute
  face at twice the texel density (a radial uv warp). Candy: bow-tie wrappers, candy-corn kernels, a chunky swirl
  lollipop, hand-shaded. Props from reusable builders in the new `props.js` (gravestones, ironwork, gnarled trees, the
  house, the crypt, the scarecrow, the cauldron, hay bales, decor pumpkins), still merged into one mesh. The layout,
  colliders and hit radii are unchanged.
- Midnight Candy Run trick-or-treat porches (`samples/halloween/porches.js`, design pass 2, phones first, no engine
  change): six lit porches; stepping onto a lit doormat is a treat (a knock, the door swings open, 8 candies pour out
  onto the lane side, the lamp dark for 40 s and fading back up over its last 3 s), a BOO on the mat a trick (14, dark
  60 s, and a resident ghost drops from the chimney 0.6 s later and chases), the haunted porch trick-only (22, two
  residents, 70 s); a porch that relights lays a trail of 5 candies along the lane (in place of ordinary respawns; a dry
  view still gets its candy in view); treating or tricking all five lane porches pays the Full Round (+25), each visited
  porch keeping a lit jack-o'-lantern on its post (no HUD); the Witching Hour relights every porch at once and its candy
  rain drops from 20 to 12. Residents come from the ghost pool (`ghosts.summon`: a dormant ghost from the chimney, else
  the nearest wandering one; it takes a chase slot). Until the map pass builds the cottages (`porch-spots.js` stands in
  for its `PORCHES`), each porch is a stand-in front built from the `props.js` kit (one merged mesh, its glowing parts
  in another, the doors one instanced mesh: three draws; the stub turns P1 and P6 along the axes, as the stand-in walls
  collide as boxes). Hints go through paced call-outs (`hud.say`: one per 2.5 s, duplicates and stale ones dropped; a
  trick, a catch or the Witching Hour hold the screen a second against a streak's), once-per-device lessons in `taught`
  (localStorage `midnight-candy-run.taught.*`; "BOO AT THE DOOR / = TRICK!" with BOO glowing at an opening door until
  the first trick), "A GHOST RISES..." once a round; ranks v2 (0 / 60 / 140 / 230 / 360 / 520, retuned on the phone
  bots); the results show porches n/5, tricks, BOOs, catches and the best streak.
- Midnight Candy Run map v2 (`samples/halloween/world.js` + the new `village.js`, design pass 1, no engine change):
  the same 100 x 100 m square as a village. A lane ring with four spokes from the spawn's green (3 m of dirt) replaces
  the five radial paths; a 4.5 m knoll (a term of `heightAt`) carries the haunted house on its plateau; a creek crosses
  the south third (z 19..22.5, its bed 1.2 m down, bank walls in 4 m pieces: falling in is allowed, a JUMP gets out,
  "JUMP OUT!" once) with three plank footbridges and candle lanterns; five cottages (the gatekeeper's by the green,
  Porch Row along the lane behind picket fences with gate gaps, the east cottage) and the haunted house are the porch
  houses (`PORCHES`, which `porch-spots.js` now exports: each house leaves a 1.12 x 2.14 m doorway with a vestibule for
  the porch logic's door, its lamp and railing are light groups of the merged glow mesh); the witch's hollow (the
  cauldron in a ring of standing stones), the Bale Yard's stacked stair to a 2.2 m platform, the hollow oak, the well,
  a signpost; the graveyard as it was. New `props.js` builders (cottages, footbridges, bank walls and reeds, standing
  stones, bale blocks, the well, the signpost, the hollow oak, a bench, picket fences, path stones, small
  jack-o'-lanterns, doormats); everything static is still the one props mesh and the one glow mesh, plus the creek's
  water (one additive mesh with the moon's glint and low mist). 34 lanterns; candy spawns by zone share (the lane 30 %,
  the graveyard 22, the patch 13, porch approaches 10, the creek's bed 8, the knoll 7, anywhere 10); `world.js` exports
  `HAND_SPOTS`, `BRIDGES`, `CREEK`, `POP_SPOTS`, `SECRETS`, `CAULDRON`, `VANTAGE`, `THIEF_DEN` for the later passes.
  Every collider is an axis-aligned box (every house faces along an axis). Spilled candy lands on a deck, a bridge or a
  bale (`Candy` `floorAt`); the dry-view candy's clear run ignores what a jump clears; lit windows dim near the camera;
  the touch slide-around follows a wall through the boxes that continue it (a picket fence into a cottage front) and
  takes an open way out of an inside corner (a bot stood 85 s in the graveyard's corner pushing at the gatekeeper's lit
  mat beyond it).
- Midnight Candy Run enemies (design pass 3, phones first, no engine change, no new light, physics body or HUD box):
  **grave hands** (`samples/halloween/hands.js`) at ten fixed spots (the graveyard aisle, among the graves, and where
  the creek's three bridges: the map's `HAND_SPOTS` through `hand-spots.js`): hidden 7..12 s (3..6 s in the Witching
  Hour), a 0.8 s telegraph (a crimson soil ring, dirt puffs, a crack, the fingertips poking out), then two bony hands
  stand 2.5 s; at most 4 out at once, awake from 0:40. A grounded kid in reach (0.9 m, feet under 0.6 m) is grabbed:
  held 1.0 s (`cc.hold`, the kid wiggles), then let go with 3 candies spilled round it. JUMP clears them, BOO within 4 m
  sends them down; a grab always ends (its timer, a BOO, a ghost's catch, midnight), never while safe, and not again for
  1.2 s. One instanced mesh drawn only while some are out; the ring and puffs use the shared glows and sparks. **The
  candy thief** (`thief.js`): a raccoon in a little bedsheet with eye holes and a pink sack that swells and glows with
  its loot (one skinned mesh, 13 bones posed in code). It comes out of its den at 1:00 ("A CANDY THIEF!" and an edge
  marker while off screen), runs at 5 m/s to the cluster of candy the kid is heading for and eats one every 0.5 s (sack
  max 20; it takes nothing within 12 m of a lit porch's mat, whose trail stays the kid's), keeps 6 m from the kid and
  bolts (6.5 m/s, zigzag) when the kid comes within 4 m; cornered, its touch snatches 5. BOO within 7.5 m stuns it 1.8 s
  (stars); a touch then TAGS it: its sack + 5 spill out ("TAGGED! +N") and it runs home for 25 s. The Witching Hour
  brings it back with 10 in its sack. Lessons once per device: "JUMP THE HANDS!" at the first telegraph in view, "BOO
  IT, / THEN TAG IT!" when it is in reach; BOO glows with the thief in reach. Sounds: the crack, the hands bursting out,
  a grab's rattle, the chitter, the stun's stars, the tag's chimes. The results add TAGS. `test/halloween-enemies.mjs`
  (headless, in `npm test`) pins their rules and their allocation per frame (none for the hands; for the thief only the
  boxed arguments of two engine calls).
- Midnight Candy Run: the far-candy move into a dry view (`relocateFar`) fires below `CANDY_TARGET` too, after 2.4 s
  of a dry view (was 3.6 s, and only with the full target resting, which play keeps a few under, so it never fired).
- Midnight Candy Run depth and replay (design pass 4, phones first, no engine change, no new light, physics body or HUD
  box). **Potions** (`samples/halloween/potions.js`): the cauldron's brew cycles green / violet / pink every 3 s;
  walking into its ring while it glows takes the colour showing, and the brew goes dark for 30 s (fading up over its
  last 3). ZOOM runs 8.5 m/s for 8 s, SNEAK hides the kid from the ghosts (no chase, no catch: chasers drop to
  wandering), the grave hands (no grab) and the thief (no bolting; a stunned one is still tagged) for 8 s, SWEET TOOTH
  pulls candy from 7 m and picks it up at 1.2 m for 12 s; one at a time (a new one replaces), the pail's light and an
  aura round the kid take its colour and blink in its last 2 s; "WALK INTO / THE BREW" once per device. The brew's
  colour is the glow mesh's one tinted light group (its parts and its halo; `world.glowTint`). **Stomp chains**
  (`chain.js`): a stomp within 1.6 s of the last pays 7, 10, 13 ("CHAIN ×2!"). **Secrets** (`secrets.js`, no markers):
  BOO by the well (an echo, 4 candies), BOO at the crypt's door (it sinks into the plinth: its own small mesh, the map's
  crypt is built without its leaf; 12 + a pop, a ghost rises at it), walking into the hollow oak (8 + a pop; the
  Witching Hour refills it); each once a round. **Fixed big pops** on the knoll's plateau and the Bale Yard's platform,
  back 45 s after they are taken (`Candy.fixed`: not field candy, not the roaming pop's cap or edge marker; five pop
  beams, culled off screen). **Badges** (`badges.js`, results only, kept on the device: Full Round, Trickster,
  Untouchable, Chain King, Tagger, Explorer, Potion Master; up to 3 new ones named, a locked one's four-word hint) and
  the results' BEST CHAIN. **Tonight's Patch** (`rng.js`): the night's seed (the local date, or `?seed=<n>` from a
  shared link) lays out each round's candy (`candySpot`, kinds, the dry-view and pop draws), the porches' relight
  jitter (+-2 s, new) and the grave hands' cycles, re-seeded every round; the title shows "TONIGHT'S PATCH · NOV 1"
  (a friend's: "A FRIEND'S PATCH"), the results and the title keep tonight's best (`midnight-candy-run.daily.<seed>`),
  the share carries the date and the seed. Tuning on the phone bots: mercy after 2 catches in 30 s (was 3), with one
  chaser at a time and the pack calm 8 s after each catch while it lasts; a dry view's respawns land 6..14 m ahead, 0.8
  of them (were 9..22 m, 0.6); the final ranks 0 / 60 / 140 / 240 / 360 / 560 (were 230 and 520). `test/halloween-depth.mjs` (headless, in `npm test`) pins the rules, the seed and no allocation per frame
  for the potions and the secrets; the browser suite adds the pass-4 checks and two page loads of one seed.

## 1.0.0 — 2026-10-30
The release of the 1.0 roadmap (phases 0.5.0 - 0.9.0, ENGINE.md): a general engine with its graphics and physics pushed as
far as the phases took them, measured. No engine behaviour changes against 0.9.0: the source changes are JSDoc comments,
two namespace imports of three and one rest parameter. Canyon Run's eight day poses capture pixel-identical to 0.8.0 in
the app's browser at both sizes, `npm run smoke` passes on all 12 pages (every pose it printed hashes as in earlier
runs), and the car-sim / world-build pins are untouched since 0.4.0.
- Package: the TypeScript declarations emitted from the JSDoc ship with the package (`types/`, emitted by `prepack`)
  and are exported for the root and every subpath (`"types"`, `exports[*].types`); a strict TypeScript consumer
  compiles against them with `skipLibCheck` off (`test/types/check.ts`, `npm run types:check`, run by CI). JSDoc fixes
  in 20 source files for that (option bags and overrides that emitted wrong or incomplete types; the two a consumer
  hit first: the `Cloth.grid` / `Rope.chain` option lists and `Events.emit` with its four positional args optional;
  no runtime change). The package description and keywords say what the engine is now.
- CI runs on Node 26, the V8 the allocation budgets are calibrated on (0.9.0 note), and runs `types:check`.
- Docs: README and ENGINE.md consolidated for 1.0 (the stale SMAA and Rapier-backend claims gone; "Engine API" is the
  real one; "Rapier plug-in contract" states the DynamicsWorld surface a replacement must provide; "Measurement
  protocol" covers the 1.0 sweep, whose plan is `bench/release-sweep.js`).
- Measured (1.0): every sample page, every pose, at 3024x1964 and 2560x1440, engine defaults against everything on, in
  the desktop app's browser (`bench/results/2026-10-30-*-p6-*.json`; tables in ENGINE.md "Measured (1.0)").
  Defaults within 0.1-0.8 ms of the 0.5.0 baseline (Canyon Run straight 8.25 ms at 3024x1964, city street 12.54,
  character idle 5.34, sandbox stack 5.25); G-buffer + TAA +2.4-2.8 ms at 3024x1964 on Canyon Run and cheaper than
  the 4x MSAA default at 2560x1440 (7.32 vs 7.59); everything on (SSR, volumetrics, DoF, motion blur, G-buffer AO
  normals, PCSS) +8-10 ms at 3024x1964 and +4-5 ms at 2560x1440 on every page (Canyon Run 17.18 / 11.57, city
  18.72 / 12.91, character 13.43 / 8.79, sandbox 12.73 / 8.70); the night city with every lamp clustered 21.1 / 14.2.

## 0.9.0 — 2026-10-29
Unified XPBD (phase 5 of the 1.0 roadmap, ENGINE.md "Unified XPBD (0.9.0)"): particles, cloth, ropes, soft bodies,
particle-rigid coupling, buoyancy, pre-fractured bodies, character dynamics and ragdolls, all on the 0.6.0 solver; a
world without `maxParticles` steps bit-identically to 0.8.0 (pinned), every sample pose of 0.8.0 hashes the same.
- Physics: `DynamicsWorld({ maxParticles, particleDamping })` with `world.particles` (ParticleStore), `world.constraints`
  (distance / bending / attachment / tether), `addParticleSolver` plugins (`{ beginStep, solvePositions, solveVelocities,
  endStep, serialize, restore }`), `isActive`, `particleAabb`, `recollidePairs(ids, n)` (narrowphase + contact setup
  for pairs a plugin unglued in its beginStep; beginStep only); plugins also work on worlds without particles;
  `Cloth.grid`, `Rope.chain`; serialize / from carry particles and plugins; the worker client runs particles in-thread.
- Physics: `SoftBody.lattice` / `tetrahedralize` / `SoftBody.skin` / `VolumeConstraints` (tet volume + global pressure).
- Physics: `ParticleCollider` (particles vs bodies / static boxes / heightfield / trimeshes, two-way, friction) and
  `Buoyancy` (sample-point volumes, drag, `fluid.heightAt`), `closestPointOnShape`.
- Physics: `fracturePieces`, `FracturedBody` (glue joints with breakForce 15 kN, compliance 5e-7, breakStress,
  `impactBreak`), `FractureMesh`; the joint solver bounds a breaking joint's rows at breakForce per substep.
- Physics: `CharacterController.attachDynamics` (push light bodies, ride moving platforms; bit-identical without it).
- Anim: `Ragdoll.fromSkeleton` / activate / update / deactivate, `AnimationController.resync()`.
- Samples: sandbox `?scene=cloth|rope|soft|buoyancy|destructible` (+ `render/SoftMeshes.js`), character crates /
  elevator / ragdoll (K) / mantle with hand IK, poses `push` / `ragdoll`; smoke pages for the five scenes.
- Tests: `dyn-cloth` (181), `dyn-soft` (112), `dyn-buoyancy` (126), `dyn-fracture` (139), `character-dyn` (97),
  `ragdoll` (108); `npm test` runs 31 suites.
- Physics fix: a sphere or capsule rolling on the ground gained spin exponentially (0.6.0 stored contact points as
  material anchors that rotated with the body); contact anchors of bodies whose top-level shape is a sphere or a
  capsule are now re-seated on the surface every substep (a compound of spheres keeps the old anchors). Rolling
  scenes change (the sandbox stack ball), the box-only pins do not.
- Measured (Node 26, M4, ms per 1/120 s step with 4 substeps): cloth 32x32 0.40, 64x64 1.63; 1000 bodies + 200 rope
  particles 3.23; three soft cubes 0.89; 200 floating boxes on a wave 1.93; a 40-piece glued wall 3.29 (the joint
  tree), 3.09 after the hit. Destruction is local (a hole and a few thrown pieces; 90-98 % of a wall stays glued):
  a full collapse needs CCD, a 1.0+ item.

## 0.8.0 — 2026-10-29
Screen-space and volumetric rendering (phase 4 of the 1.0 roadmap, ENGINE.md "Render pipeline (0.8.0)"): reflections,
volumetric sun light, water refraction, motion blur, depth of field and 3D-LUT grading, composed by `PostFX` in the
order Scene -> Exposure -> AO -> SSR -> Volumetric -> TAA -> MotionBlur -> DoF -> Bloom -> Final. Every option is off
by default and the default output is byte-identical to 0.7.0 (shader texts pinned by sha1 with the new blocks under
absent defines; `npm run smoke` hashes every default pose equal to the 0.7.0 gate).
- Render: `PostFX({ ssr, volumetric, motionBlur, dof, lut, ao: { normals } })`, `postfx.set(path, value)` /
  `postfx.get(path)` for every knob (`'ssr'`, `'ssr.<opt>'`, `'volumetric'`, `'volumetric.<opt>'`, `'motionBlur'`,
  `'dof'`, `'lut'`, `'lut.strength'`, `'ao.normals'`, ...), passes created / removed / disposed at runtime,
  `colorSource` = the last enabled of TAA -> MotionBlur -> DoF; FinalPass hooks `FINAL_SSR` / `FINAL_VOLUMETRIC` /
  `FINAL_LUT`, TAA hook `TAA_SSR` (the reflection composited into every 3x3 tap so the variance clip keeps it).
- Render: `SSRPass` — half-resolution screen-space reflections on the G-buffer normal / roughness (perspective-correct
  march, bisection, premultiplied output `col * (1 - a) + rgb`); the specular share of metals is a capped heuristic
  until an F0 nibble lands in the G-buffer (0.9.0), no roughness blur yet, `jitter` off by default (the TAA hook
  cannot converge a jittered march). Canyon Run at 3024x1964: +0.5 ms (0.33-0.37 at 2560x1440), the city's shore
  +1.6 ms (the bay mirrors the warehouse: 1.44 mean change); `steps` / `scale` move it by < 0.1 ms.
- Render: `AOPass({ normals: 'gbuffer' })` — GTAO on the G-buffer normal instead of depth-reconstructed normals.
- Render: `VolumetricPass` — quarter-resolution shadowed sun in-scatter through the final pass's own haze + mist
  layers (Henyey-Greenstein, closed-form optical depth, cascade shadow taps on compare-mode or packed maps, the
  cascade walk of `shadowCascade.js`), temporally accumulated with a 2x2 depth-aware disocclusion; output per unit sun
  irradiance, composited as `sunColor * sun.intensity * intensity * r` after the fog (the analytic sun glow is dropped
  while it is on). Physical units: faint in thin desert air and inside a shadowed canyon; `density` / `intensity` are
  the look knobs. +0.4-0.8 ms at 3024x1964 (scale 0.5: +1.1-1.9), +0.3-0.5 at 2560x1440.
- Render: `MotionBlurPass` (McGuire tile-max reconstruction on the G-buffer velocity, camera reprojection elsewhere,
  exact pass-through when static, `shutter` for frame-rate-independent streaks) and `DoFPass` (signed thin-lens CoC,
  half-resolution far / near gathers, exact pass-through in focus, `circleOfConfusion()`); `Lut.js` (`LUT_GLSL`,
  `identityLut`, `lutFromFunction`, `lutLookup`) with the Assets `lut` value applied in the final pass. Motion blur
  costs 2.0-2.1 ms at 3024x1964 (1.3 at 2560x1440) even on a static frame (the velocity / tile passes are
  bandwidth), DoF 2.6 ms (1.7; `scale` 1 +6.2), the LUT 0 ms; `ao.normals: 'gbuffer'` < 0.1 ms.
- Render: `SceneCopy` — the opaque scene's colour + depth copied mid-frame from a mesh's `onBeforeRender` (one copy
  per frame, target / viewport restored), for refractive materials; needs a single-sampled scene target.
- World: `createWaterMaterial({ refraction })`, `MapWorld({ water: { refraction } })`, `world.setWaterRefraction`: the
  bay sees the scene behind its surface (slope-driven distortion, Beer-Lambert absorption, murk, depth foam);
  refraction off is byte-identical (shader hashes pinned); world-build pins untouched. +0.6-0.7 ms at 3024x1964
  (+0.4-0.5 at 2560x1440), the mid-frame target switch, paid whenever the bay draws.
- Samples: `?ssr=1 ?volumetric=1 ?motionblur=<s> ?dof=1[&focus=&fstop=] ?lut=warm|bleach|identity ?aonormals=gbuffer`
  on every sample (`samples/shared/fx-flags.js`, harness settings `postfx.<path>`); Canyon Run `?lamps=1` (118
  trackside lamps on `ClusteredLights`, +0.3-0.5 ms at night at 3024x1964, pose `night-lamps`, setting
  `lamps.enabled`), `?gpuparticles=1[&devilscollide=1]`
  (dust devils on `GpuParticleSystem`, seeded, pose `devils`); city `?water=refraction` + pose `shore`; procedural
  `.cube` LUTs under `samples/public/luts`; `npm run smoke` adds `canyon-night` and `city-water`.
- Tests: `ssr-ao`, `volumetric` (130), `blur-dof-lut` (128), `water` (117), `postfx-options` 141 -> 264; `npm test`
  runs 25 suites.

## 0.7.0 — 2026-10-29
Render foundations (phase 3 of the 1.0 roadmap, ENGINE.md "Render pipeline (0.7.0)"): a G-buffer path with TAA,
clustered lighting for hundreds of lights, 2-4 shadow cascades with a PCSS kernel, and GPU particles. Every knob is
opt-in and the forward path renders bit-identically to 0.6.0 (same-page A/B diffs 0 / 0.0005 mean).
- Render: `PostFX({ gbuffer: false, aa: 'auto' | 'msaa' | 'fxaa' | 'taa', taa: { blend, clamp, sharpen, filter,
  historyFormat, stableDepth }, jitter })` — the MRT scene pass (`GBuffer`: colour + octahedral normal / roughness /
  metalness / flags + velocity), `CameraHistory` jitter and matrices, `TAAPass` (Catmull-Rom history, variance
  clip, velocity or depth reprojection), `postfx.set(path, value)` knobs, `atmosphere: null` support. Canyon Run at
  3024x1964 (FXAA default): G-buffer + FXAA +0.3-0.5 ms with identical colour, G-buffer + TAA +2.2-2.5 ms (10.65 /
  11.09 / 11.38 / 7.83 ms vs 8.25 / 8.62 / 8.80 / 5.60); at 2560x1440 (4x MSAA default) the G-buffer path is
  cheaper than MSAA: + FXAA -1.2-1.7 ms, + TAA -0.2-0.4 ms. `taa.{stableDepth, reject, snap, velocityFirst}` are
  measured knobs, all off (≤ 0.15 ms either way on static poses).
  `InstancedPool({ velocity: true })` + `postfx.trackPool(pool)` and `postfx.track(mesh)` give moving objects their
  own velocity (PostFX keeps the lists and replays them whenever the G-buffer is rebuilt).
- Render: `ClusteredLights` — up to 1024 point / spot lights in a froxel grid, +2 texture units, a global chunk
  patch under `ENGINE_CLUSTERED` calling three's own `RE_Direct`: 8 clustered lights match 8 real PointLights
  pixel-exactly. World: `MapWorld({ lights: { clustered: true, clusteredRange } })` and `NearestLights({ mode:
  'clustered' })` light every lamp in range instead of the nearest 8: the night city with every lamp within 220 m
  costs +0.6 / +1.0 / 0.0 ms over the pool at 3024x1964 (11.69 / 12.43 / 11.28 vs 11.12 / 11.46 / 11.29).
  `world.setLightMode` switches at runtime; `npm run smoke` runs the clustered night page.
- Render: `shadows.cascades: 1-4` (middle cascades, round-robin updates; 3: +0.2-0.5 ms, 4: +0.3-0.9 ms, pixel
  change 0.003-0.017 mean) and `kernel: 'pcss'` (blocker search + contact-hardening penumbra: 9.1-10.5 ms vs
  'fast' 8.2-8.8 and 'pcf' 9.9-10.9 in Canyon Run at 3024x1964); `atmo.shadowCascadeInfo(out)`; the 2-cascade
  'pcf' chunk text is byte-identical to 0.6.0 (pinned by `test/shadows.mjs`).
- Render: `GpuParticleSystem` — the `ParticleSystem` API over GPUComputationRenderer (65k particles, deterministic
  slots, depth collision), matches the CPU system to 1e-5 m; 0.2 ms CPU for 65k live + 4096 spawns per frame.
- Samples: `?gbuffer=1`, `?aa=`, `?cascades=`, `?shadows=pcss` on every sample (the car, the character and the
  sandbox's instanced bodies are velocity sources); city `?clustered[&range=]`;
  harness `quiet` hooks reset the TAA history and converge 32 frames so captures reproduce.
- Tooling: samples freeze the loop at `setReady()` under `?bench=1` and every harness setting has a getter, so
  captures reproduce across page loads (Canyon Run's car poses differed by up to 0.28 mean before) and
  `__sample.run(plan)` restores knobs between settings (see ENGINE.md "Measurement protocol"); `npm run smoke`
  gains a `city-clustered` night page with an in-page clustered-lights check.
- Tests: `gbuffer-chunks` (251 checks), `clustered` (93), `shadows`, `postfx-options` (141), `gpu-particles`
  (63), `world-lights` (63); `npm test` runs 21 suites.

## 0.6.0 — 2026-10-29
Unified XPBD rigid-body dynamics (phase 2 of the 1.0 roadmap, ENGINE.md "Physics" / "DynamicsWorld"): a pure-JS,
deterministic, Node-testable solver that plugs into the existing `PhysicsWorld` so the vehicle and character
controllers collide with rigid bodies without changes. Opt-in: nothing moves unless a game creates a
`DynamicsWorld`; `npm test` keeps the roadster model bit-identical and the 0.5.0 samples render identically.
- Physics: `DynamicsWorld` — bodies (dynamic / static / kinematic) with sphere, capsule, box, convex hull, static
  triangle mesh and compound shapes; substepped XPBD with manifold contacts, Coulomb friction with persistent
  anchors, restitution, damping, islands and sleeping, kinematic targets that push, forces / impulses, `began` /
  `ended` contact events, ray / shape casts and overlaps, `serialize() / from()` (bit-identical). Joints: fixed,
  ball, hinge (limits, motor, servo), slider, distance (spring / rope), d6 (swing cone, twist), `breakForce`,
  solved exactly per joint tree. `attachToPhysicsWorld(dyn, physics)` bridges bodies into the query hub as
  `kind: 'rigid'` records (layer bit 25). `DynamicsClient` runs the same API in a module Worker (`worker: true`)
  or in-thread. `PhysicsDebug` (render layer) draws shapes, contacts and joints. 7 new headless suites
  (`test/dyn-*.mjs`, 600+ checks: analytic contacts to 1e-15, pendulum period within 0.2 %, chain gap 1e-6 m,
  10-stack drift 3e-15 m, 1000-body pit determinism hash, worker round trip bit-identical).
- Samples: `samples/sandbox/` at `/sandbox/` — scenes `stack`, `joints`, `chain`, `ragdoll`, `car` (the roadster
  controller among crates, `?solid=0` bulldozes them through a kinematic proxy) and `bench1000` (`?bodies=`);
  `?worker=1`, `?debug=1` (F4), `?substeps=`, `?seed=`, bench poses `overview` / `close`. Measured on the M4 in
  Chrome: 1000 mixed bodies 6.5 ms per step falling, 9.5 ms with 960 awake at 60 Hz, worker 10.7 ms off-thread
  with 0.5 ms on the main thread; 5 ragdolls sleep within 17 s; bench poses reset + hand-step so captures
  reproduce across loads.
- Physics: `PhysicsWorld` reserves `layerOf('rigid')` = bit 25; `CharacterController` and the rigs are unchanged
  (bridged bodies are walls to them; two-way coupling is phase 5).

## 0.5.0 — 2026-10-29
General-engine foundations (phase 1 of the 1.0 roadmap, ENGINE.md "Core services", "Character stack",
"Measurement protocol"): the services a non-driving game needs, a third-person character stack, and the tooling
that turns the manual measurement protocol into scripts. Every addition is opt-in; `Engine`, Canyon Run and the
city page render pixel-identically to 0.4.0 (captures hash-equal across page loads with the pinned protocol) and
`npm test` keeps the roadster vehicle model bit-identical.
- Core: `Events` (typed emitter, positional `emit`, allocation-free, safe add/remove during emit), `Clock`
  (`engine.clock`: `timeScale`, `paused`, `step(n)`; the Engine scales the system dt and the fixed accumulator,
  the profiler and adaptive resolution keep the wall dt), `Entity` / `EntitySystem` (thin component layer over
  `Object3D`, dense per-phase arrays), `Engine` systems gain `priority` (ordering) and `engine.setSystemEnabled(s, false)` (skip);
  defaults reproduce 0.4.0 exactly. `test/core.mjs` (107 checks).
- Core: `Assets` loader registry (cache, URL dedupe, refcounts, weighted progress, `assets.system()` for
  `engine.load`) with `registerRenderLoaders` (glTF + KTX2 / Draco / meshopt, texture, HDR with PMREM, `.cube`
  LUT -> `Data3DTexture`) and `registerAudioLoader` / `SamplePlayer` (decoded samples through the existing bus and
  positional emitters; decoding runs in an OfflineAudioContext before the bus starts, so loading never waits for
  a gesture; `disposeInstance(root)` frees a clone's skeletons). `test/assets.mjs` (119 checks).
- Core: `MathDet` deterministic math (`mulberry32`, `hashU32 / hashF64 / hashF64Array`, `detAtan2 / detAcos /
  detAsin / detAtan` from + - * / sqrt only, max error 4.4e-16) for simulation code that must be bit-identical on
  every JS engine.
- Physics: `CharacterController`, a kinematic capsule over the `PhysicsWorld` query API: step climbing, slope
  limit, wall slide, ground snapping, coyote time, jump buffering (the jump edge is detected internally), vehicle
  shove, crouch via `setHeight(h, world)` / `canStand` with auto-crouch under a ceiling; no trig in the step path;
  `test/character-sim.mjs` (134 range checks incl. a golden determinism hash, 12000 steps in ~6 ms).
- Camera: `ThirdPersonRig` and `FirstPersonRig` on `CameraRig` (damped follow, ChaseRig-style collision pull-in,
  ground clamp, `turn(dyaw, dpitch)` in radians, yaw basis for camera-relative movement, head bob).
  `test/rigs.mjs` (83 checks).
- Input: `CharacterInput` (`CHARACTER_ACTIONS` + touch layout; look deltas in radians, live only under pointer
  lock or a right-button hold), `PointerLock` (`request() -> Promise<boolean>`, `releasedByUser`) and
  `InputMap.readSources(name, out)` (per-kind raw sums of an action's bindings). `test/character-input.mjs`
  (45 checks).
- Anim (new layer, `@vibe/engine/anim`): `AnimationController` (states, 1D blend trees with cycle sync,
  transition table, markers, `end` / `loop` / `marker` events, root motion extracted from the hips with the
  horizontal track neutralised on cloned clips; a finished one-shot holds its last frame by default), `TwoBoneIK`,
  `CCDIK` / `makeIKChain` over three's CCDIKSolver. `test/anim.mjs` (78 checks).
- Samples: `samples/` is now a multi-page vite root (`/`, `/canyon-run/`, `/city/`, `/character/`; the dev-only
  `/city` plugin is gone, `vite build` emits every page). New `samples/character/`: third-person playground with
  the CC0 RobotExpressive glTF (`node tools/fetch-models.mjs`, never committed) or a procedural rigged fallback
  built in code, Entity components for motor / animator / facing, pointer-lock mouse look, three rigs.
- Tooling: `createBenchHarness` (`window.__sample` on every sample: poses, GPU-synced bench, captures, diffs,
  `run(plan)`), `npm run smoke` (headless Chrome: boot, no console errors, two equal captures per pose) and
  `npm run bench` (headed Chrome, writes `bench/results/*.json`) through Playwright; `npm test` = `test/all.mjs`;
  `npm run types` emits `types/` from the JSDoc; GitHub Actions CI runs test + build + types.
- Measurement protocol: captures reproduce across page loads only with the sky time, cloud offset, wind time and
  dither-fade view position pinned, exposure frozen and poses run in a fixed order from a fresh load (a stale
  `uViewPos` alone moved 2-5 % of Canyon Run's pixels). The harness hooks in both samples do this.

## 0.4.0 — 2026-10-28
MacBook pass (Apple M-series, Retina 2x, ProMotion): measured in the desktop app's Chromium at a 14-inch MacBook Pro's
pixel count (3024x1964) with `Profiler.benchThroughput`, pixel diffs read back from the framebuffer. Canyon Run's
driving view went from 15.9 to 8.2 ms, the chase view from 17.1 to 8.7 and the aerial view from 20.6 to 8.8 ms, with every
quality-affecting knob measured by full-resolution pixel diff (ENGINE.md, "MacBook pass").
- Render: `PostFX` clears the scene target after the shadow maps (`lateClear`, default on: identical output, ~1 ms
  saved on Apple GPUs where the early clear stored and reloaded the whole multisampled target), caps the AO buffers at
  `ao.maxPixels` (default 0.6 Mpx) with a depth-aware upsample in the final pass (`ao.upsample: 'depth'`, default)
  and compact RG16F AO buffers (`ao.compact`, default on): -1.3 to -2.5 ms at Retina, full-resolution pixel change
  <= 0.04 / 255 mean. `setAOResolution({ scale, maxPixels, upsample })`. The final pass skips chromatic-aberration
  taps and the sun-scatter pow when they are off, and reads the exposure once per vertex (identical output).
- Render: `msaaMaxPixels` (default Infinity): `msaa: 'auto'` uses FXAA above that drawing-buffer pixel count; the 4x
  resolve (colour + depth blit, unavoidable in WebGL2) costs 2.7 ms at 3024x1964 and 4x -> 2x saves only 0.4. Visible
  on high-frequency facades (17 % of pixels change by > 2 / 255 in the city), so it is opt-in; Canyon Run sets 4e6
  (`?msaamax=`).
- Render: opt-in `'fast'` directional shadow kernel (`Atmosphere({ shadows: { kernel: 'fast' } })`,
  `atmo.setShadowKernel('fast' | 'pcf')` at runtime, `render/shadowKernel.js`): 5 hardware-compare taps per lookup
  (a DepthTexture with LEQUAL compare on the same shadow render) instead of three's 17 unpacked taps, the same
  penumbra width: -2 ms at 3024x1964, full-resolution pixel change <= 0.015 / 255 mean. Falls back to 'pcf' with a
  warning when the shadow type is not PCF or another shadow-casting directional light exists. Canyon Run uses it
  (`?shadows=pcf` to compare).
- Core: `Engine({ targetFps })` (live `engine.targetFps`, default 0 = every rAF callback): paces ticks from the
  rAF stream (60 on a 120 Hz ProMotion display ticks every second callback), `engine.refreshRate` (display Hz,
  estimated from the raw callbacks; F3 overlay and `?profile=` table), adaptive resolution with a frame budget of
  1000 / min(targetFps, max(refreshRate, 60)) ms when capped and the original 60 fps budget when not (a 120 Hz
  display keeps full resolution at 60 fps as before; targetFps 120 chases 120 fps at lower resolution). Canyon Run:
  `?fps=60`.
- Textures: the procedural fallback layers of `makeTextureArray` are generated in a module-worker pool
  (`render/proceduralTextures.worker.js`, `render/proceduralPbr.js`; `TextureSets.configure({ proceduralWorkers })`,
  `?procworkers=0`), byte-identical to the in-thread path (checked by hash): main-thread cost per layer 24-68 ms ->
  3-5 ms; in-thread in Node and as the fallback. Stats gain `procIn`, `workerMs`, `procMs`; `makeTextureArray`
  takes `free: false` to keep the CPU copies.
- Dev: `samples/city/` renders the procedural city in the browser at http://localhost:5190/city (served by a
  vite.config.js plugin, dev only; `?t=`, `?traffic=`, `?notraffic`, `?nostream=1`, `?nofx=1`, `?profile=`), so the
  world layer can be seen and measured without the game repository.
- Canyon Run: the terrain splat shader skips fetches whose weight is provably zero (no dirt fetches on steep walls where
  the rock weight is exactly 1, no rock fetches where it is 0; output-neutral, 1 LSB in < 100 of 5.5 M pixels), moves the
  biplanar gradients out of the per-pixel branch (the old code computed them inside it from neighbours that skipped
  it: wrong mips along the wall foot, up to 17 / 255) and gains live detail uniforms (`uDetail` fades, projection
  cut): with the sample's defaults the terrain costs 4.2 ms instead of 7.7 at 3024x1964, pixel change mean <= 0.03 / 255.
- Textures: with little else to overlap, Canyon Run's end-to-end load is unchanged by the worker path (a fresh worker's
  cold JIT makes a layer ~2x slower off-thread); the city's 15-layer facade array keeps its main thread free for the
  rest of its build (15 ms instead of ~130 ms on the main thread).

First pass, 2026-10-27 (same branch; measured on the same M4, see ENGINE.md "Optimisation pass (2026-10-27)"):
- Perf: `bakeImpostors` box-filters the 2x supersampled cells on the GPU (alpha-weighted, one small readback per row)
  instead of on the CPU, and sizes the atlas to the rows its cells need (power of two) instead of the full square, so
  the dilate / mip post-processing and the texture memory scale with the model count. Canyon Run's 80-view bake:
  273-302 ms -> 137-148 ms on a fresh page load, 141 -> 64 ms warm (Apple M4); atlas texels within +-1 of the CPU
  filter. Phase times (context, render, downsample, post) are printed with the bake line and returned via `timing`.
- Perf: merged static meshes get a local origin. `chunkMesh` tiles (`chunkGeometry({ localOrigin })`, on by default
  in `chunkMesh`) and the city's building shells (`MapWorld`, after the plugin hooks; streamed tiles on attach) sit at
  their XZ centre with local vertices, so three.js's front-to-back sort of opaque objects orders them by distance
  instead of creation order (every merged mesh sat at the world origin: identical sort keys). World positions are
  unchanged (<= 0.06 mm, float32). Measured no difference on Apple GPUs (tile-based: opaque overdraw is already
  free); it is for immediate-mode GPUs. New helper `localizeMeshOrigin(mesh)`. Plugins that edit merged building
  geometry by world coordinates still run before the change (tiling step).
- Headless: `Atmosphere` accepts `renderer: null` (lights, sun direction, darkness; no PMREM / sky cube / horizon
  sampling / flare), so `MapWorld` builds in Node as documented; `bakeImpostors` returns null without WebGL instead
  of throwing into a warning. New `test/world-build.mjs` (run by `npm test` through `test/helpers/dom-shim.mjs`, a
  no-op canvas shim) builds the procedural city headless and pins its stats, colliders, physics queries, building
  origins and 10 s of deterministic traffic.
- Perf (bit-identical, content-hash checked): `paintCanvas` hands painters a reusable `[r, g, b]` (no per-texel
  array), `pnoise` without its per-call closure, the mip chain's colour-space branch hoisted out of the texel loop,
  `fillTransparent` / `dilateRGB` without a per-texel offsets array, procedural texture-array layers tiled as 32-bit
  texels. About 10 % on the procedural painters; a per-cell corner cache for `pnoise` and an octave-major cloud fBm
  measured no faster and were not kept.
- Canyon Run: terrain chunks placed at their chunk centre (same local-origin reasoning; physics and visuals unchanged).
- ENGINE.md: "Optimisation pass (2026-10-27)" - the method and the numbers behind the above, including where a
  2560x1440 frame of the sample goes and what did not help (depth pre-pass, draw order on Apple GPUs).

## 0.3.1 — 2026-10-21
- Standalone repository (`inbrowser-game-engine`): the Canyon Run sample, `test/car-sim.mjs` and ENGINE.md moved in
  from the game; `npm run dev` / `npm run build` serve and build the sample, `npm test` runs the physics checks.
  The game ([roadster](https://github.com/BrandeisPatrick/roadster)) embeds this repository as a submodule.

## 0.3.0 — 2026-10-19
- Physics: `VehicleController` is a sprung body — per-wheel spring / damper / anti-roll suspension with bump stops, body
  pitch and roll about the CG (`cgHeight`, `pitchInertia`, `rollInertia`, `suspensionDamping`, `antiRoll`), tyre-radius
  support sampling (kerbs are climbed over several steps), axle loads from the springs. New outputs `wheels[i].y`,
  `.contact`, `bottomed`, `flightArmed`.
- Physics: flight must be armed by a lift input (`flightArmThrust`); a crest jump is ballistic (`mode` stays `'ground'`,
  no hover assist). Step-height boxes are supports, not walls, for the body box. Moving boxes (`vx`, `vz`) shove with
  their velocity. `reset()` / `hold` fit the body to the ground plane (no first-step snap on a hill).
- Physics: `PhysicsWorld.fromWorld({ deckStep })` forwards a deck acceptance height to `world.getGroundHeight(x, z, y, step)`.
- World: `MapWorld.pavingLift` / `carriagewayAt` (exact asphalt ribbon +0.05 with end caps and an edge ramp, sidewalk
  slabs +0.17), `MapWorld.surfaceAt` + `SURFACES` (asphalt / paving / grass / ground / water), `ROAD_LIFT`,
  `SIDEWALK_LIFT`. `RoadNetwork` ground segments carry `ext: hw`.
- World: deck solver pins grounded ends to the ground with the grade a piece needs, and keeps decks 4.6 m above the
  streets they cross. Parked cars at an angle become three collider slices; signal poles never stand on a carriageway.
- Game: the Roadster's body mesh rides on the physical suspension; wheels follow their contact points. The Canyon Run
  buggy does the same.
- Dev: `dev/drive-sim.mjs` drives the car along 23 real streets headless and reports snaps, hops, flickers, impacts.

## 0.2.0 — 2026-10-18
- Fix: chase-camera shake used g-force with a 0.3 g baseline, so a car at rest (1 g) trembled at 6–15 Hz; now only load above 1.15 g shakes, at lower frequencies, default `shakeScale` 0.6 (0 disables).
- Fix: fixed-step judder — vehicles interpolate between physics steps (`alpha`); traffic is 'thin' for camera occlusion.
- Packaged as an npm workspace (`@vibe/engine`) with subpath exports per layer.
- World layer: `MapWorld` with plugin hooks, data contracts (city/terrain/farland JSON), parameterised bakers in `tools/`.
- KTX2/Basis texture pipeline (`tools/compress-textures.mjs`, `TextureSets` KTX2 path with JPG/procedural fallback).
- Traffic simulation core split for Worker execution; tile streaming (`TileStreamer`) around the camera.
- Physics: `PhysicsWorld` (static grid, heightfield, dynamic providers, raycast/sphereCast, surfaces), `VehicleController`
  spec object (`flight`, `airControl`, `normalClamp`, `hold`, per-wheel load), fixes found by the Canyon Run sample.
- Render: Atmosphere (sun/clouds/stars, 2-cascade shadows), PostFX (HDR, eye adaptation, GTAO, bloom, fog, grading),
  InstancedPool / LODGroup / ChunkCuller / Impostors / Decals / Particles, noise.
- Input (action maps, gamepad, touch), camera rigs (chase/orbit/free-fly with occlusion), audio bus + synth, UI widgets.

## 0.1.0 — 2026-10-17
- Core loop + profiler extracted from the Roadster flying-car game.
