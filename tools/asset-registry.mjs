// Hand-kept part of the asset catalogue: the assets made in code, the downloaded files that no manifest describes,
// and the files under samples/public that are not assets. tools/catalog-assets.mjs merges this with the texture-set
// manifests and the CREDITS.md files, checks everything, and writes samples/public/catalog/catalog.json and
// docs/ASSETS.md. Edit this file, then run `node tools/catalog-assets.mjs` (and `node tools/render-asset-thumbs.mjs
// --only=<id>` for a new or changed entry's thumbnail).
//
// Entry fields (code entries):
//   id, name, category (CATEGORIES), module (repo path), export (the exported name the snippet uses; `symbol` instead
//   for something the module does not export), usedBy (demo ids), via ('MapWorld': a demo gets it through the engine's
//   MapWorld rather than calling it), tags, description, facts (static facts; measured ones come from
//   tools/asset-measurements.json), snippet (runs in samples/assets/runtime.js: see its header for the conventions),
//   preview ({ mode, result, frames, az, el, zoom, ... }), reusable (false: cannot be created outside its demo without
//   changing the demo; give `reason`).
// File entries add files (repo paths) and credit: { file: CREDITS.md path, row: text that finds the table row or
//   paragraph, plus any of author / licence / source / url the row does not state }.

import * as THREE from 'three';
import { VEHICLE_SPECS } from '../src/world/Vehicles.js';
import { makeFurnitureGeometry } from '../src/world/Furniture.js';
import { readFileSync } from 'node:fs';

export const DEMOS = {
  'atlanta-drive': 'Atlanta drive',
  'nyc-night': 'Night NYC drive',
  'miami-drive': 'Miami drive',
  'chicago-drive': 'Chicago drive',
};

export const CATEGORIES = {
  vehicle: 'Vehicle', character: 'Character', building: 'Building', prop: 'Prop', vegetation: 'Vegetation', boat: 'Boat',
  'texture-set': 'Texture set', texture: 'Texture', road: 'Road and ground', water: 'Water', sign: 'Sign', sky: 'Sky',
  environment: 'Environment', effect: 'Effect', grade: 'Colour grade', map: 'Map data', sound: 'Sound',
};

/** Files under samples/public that are not catalogue entries, with the reason. A path ending in / covers a folder. */
export const IGNORE = [
  { path: 'samples/public/avatars/LICENSE-Rocketbox.md', reason: 'the licence of the avatars there; it must go wherever they go' },
  { path: 'samples/public/catalog/', reason: 'the catalogue itself (catalog.json and the thumbnails)' },
  { path: 'samples/public/atlanta/jackson.webp', reason: 'a screenshot of Atlanta Drive from Jackson Street Bridge, shown only while the city loads' },
  { path: 'samples/public/atlanta/light/', reason: 'the stored light of the downtown districts (docs/LIGHT_VOLUME.md), baked from this repository\'s own scene by tools/checks/light-bake.mjs and fetched only with ?light' },
  { path: 'samples/public/llms.txt', reason: 'the front page for AI agents (llmstxt.org): what the engine is and where its guides are' },
  { path: 'samples/public/share.jpg', reason: 'the picture shown with a shared link to the front page: not an asset' },
  { path: 'samples/public/cities/', reason: 'the landing page\'s city card pictures, screenshots of the city pages written by tools/city-cards.mjs: not assets' },
  { path: 'samples/public/miami/basis/', reason: 'Basis Universal transcoder (from three/examples/jsm/libs/basis, Apache-2.0): a runtime library for the KTX2 textures, not an asset' },
  { path: 'samples/public/miami/textures-lite/manifest.json', reason: 'phone-tier texture manifest of the Miami drive: it lists no sets (procedural layers)' },
];

// ------------------------------------------------------------------------------------------------ file assets
const B = 'import.meta.env.BASE_URL';
const gltfModel = (o) => ({
  snippet: `import * as THREE from 'three';
import { Assets } from '@vibe/engine/core';
import { registerRenderLoaders } from '@vibe/engine/render';
const assets = new Assets({ base: ${B} + '${o.base}' });
registerRenderLoaders(assets, renderer, { ktx2: false, meshopt: false });
assets.add('${o.key}', { type: 'gltf', url: '${o.url}' });
await assets.load();
const gltf = assets.get('${o.key}');
const person = gltf.instantiate();                  // a skinning-safe clone (geometry and materials shared)
scene.add(person);
const mixer = new THREE.AnimationMixer(person);
mixer.clipAction(gltf.animations.find((c) => ${o.walk})).play();
// every frame: mixer.update(dt);`,
  ...o.rest,
});

const STREET_KIT = [
  // [id, name, mesh names, Poly Haven id, author]
  ['hydrant', 'Fire hydrant', ['hydrant', 'hydrant_aged'], 'fire_hydrant', 'Gonçalo Felício'],
  ['can', 'Trash can', ['can', 'can_rust'], 'metal_trash_can', 'GurJas Studios'],
  ['bag', 'Garbage bag', ['bag', 'bagclear'], 'trashbag', 'Benny Weimer'],
  ['barrier', 'Jersey barrier', ['barrier'], 'concrete_road_barrier_02', 'Amal Kumar'],
  ['ubox', 'Signal controller box', ['ubox'], 'utility_box_01', 'James Ray Cock'],
  ['crate', 'Milk crate', ['crate'], 'plastic_crate_02', 'Fabi_G'],
  ['box', 'Cardboard box', ['box'], 'cardboard_box_01', 'Rahul Chaudhary'],
  ['manhole', 'Manhole cover (scan)', ['manhole'], 'water_manhole_cover', 'Raunox'],
];
const STREET_FILES = ['street.gltf', 'street.bin', 'atlas_diff.jpg', 'atlas_nor.jpg', 'atlas_arm.jpg', 'atlas512/atlas_diff.jpg', 'atlas512/atlas_nor.jpg', 'atlas512/atlas_arm.jpg']
  .map((f) => `samples/public/nyc/street/${f}`);

const streetKit = ([key, name, meshes, pid, author]) => ({
  id: `nyc-street-${key}`, name, category: 'prop', usedBy: ['nyc-night'], files: STREET_FILES, gltfMeshes: meshes,
  credit: { file: 'samples/public/nyc/CREDITS.md', row: `| ${pid} |`, author, licence: 'CC0 1.0', url: `https://polyhaven.com/a/${pid}` },
  tags: ['street kit', 'poly haven', 'scan', 'new york', ...meshes],
  description: `${name} from the Night NYC drive's street kit: a Poly Haven scan merged, simplified and UV-packed into one shared atlas by samples/nyc-night/tools/bake-street.mjs (meshes ${meshes.map((m) => `'${m}'`).join(', ')}${meshes[0] === 'manhole' ? '' : ', each with a _lod1'} in street.gltf). The demo places them along its streets (streetkit.js).`,
  snippet: `import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const dir = ${B} + 'nyc/street/';                    // atlas512/ holds the phone atlas
const gltf = await new GLTFLoader().loadAsync(dir + 'street.gltf');
const tex = (f, srgb) => new THREE.TextureLoader().loadAsync(dir + f).then((t) => { t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; return t; });
const [map, normalMap, arm] = await Promise.all([tex('atlas_diff.jpg', true), tex('atlas_nor.jpg'), tex('atlas_arm.jpg')]);
const material = new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap: arm, metalnessMap: arm, aoMap: arm, roughness: 0.85, metalness: 1 });
material.normalScale.set(1, -1);
const mesh = new THREE.Mesh(gltf.scene.getObjectByName('${meshes[0]}').geometry, material);
scene.add(mesh);`,
});

const NYC_ENV = [
  ['comfy_cafe', 'Comfy Cafe', 'Sergej Majboroda', 'shop interior'],
  ['decor_shop', 'Decor Shop', 'Sergej Majboroda', 'shop interior'],
  ['gear_store', 'Gear Store', 'Dimitrios Savva, Jarod Guest', 'shop interior'],
  ['warm_bar', 'Warm Bar', 'Greg Zaal, Jarod Guest', 'shop interior'],
  ['warm_restaurant_night', 'Warm Restaurant (Night)', 'Greg Zaal, Jarod Guest', 'shop interior'],
  ['cinema_lobby', 'Cinema Lobby', 'Sergej Majboroda', 'lobby interior'],
  ['modern_buildings_night', 'Modern Buildings (Night)', 'Greg Zaal', 'night environment'],
];
const envEntry = ([pid, name, author, use]) => ({
  id: `nyc-env-${pid}`, name: `${name} panorama`, category: 'environment', usedBy: ['nyc-night'],
  files: [`samples/public/nyc/env/${pid}.jpg`],
  credit: { file: 'samples/public/nyc/CREDITS.md', row: `\`env/${pid}.jpg\``, author, licence: 'CC0 1.0', url: `https://polyhaven.com/a/${pid}` },
  tags: ['hdri', 'panorama', 'equirectangular', 'poly haven', use],
  facts: { projection: 'equirectangular, tone-mapped to sRGB JPEG (the HDR is not committed)', use },
  description: pid === 'modern_buildings_night'
    ? 'Night city panorama: the Night NYC drive turns it into the scene environment (PMREM) for glass, cars and the damp street.'
    : `Small interior panorama: the Night NYC drive stacks these into an atlas and shows them as parallax interiors behind its shop windows (signage.js buildInteriorAtlas).`,
  snippet: `import * as THREE from 'three';
const tex = await new THREE.TextureLoader().loadAsync(${B} + 'nyc/env/${pid}.jpg');
tex.mapping = THREE.EquirectangularReflectionMapping;
tex.colorSpace = THREE.SRGBColorSpace;
scene.background = tex;
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromEquirectangular(tex).texture;`,
  preview: { mode: 'env' },
});

const LUTS = [
  ['warm', 'Warm grade', 'a warm procedural grade'],
  ['bleach', 'Bleach bypass grade', 'a desaturated, contrasty procedural grade'],
  ['identity', 'Identity LUT', 'the identity: applying it must leave the image unchanged (a test gate)'],
];
const lutEntry = ([name, title, what]) => ({
  id: `lut-${name}`, name: title, category: 'grade', usedBy: [], files: [`samples/public/luts/${name}.cube`],
  credit: { selfMade: true },
  tags: ['lut', '.cube', '3d lut', 'post'],
  facts: { format: 'Adobe .cube, 16 x 16 x 16, display-referred sRGB in and out' },
  description: `3D LUT made for the engine's samples (generated, no outside source): ${what}. No demo loads it by default; samples/shared/fx-flags.js loadLut can (?lut=${name}), but no page imports that module today.`,
  snippet: `import { parseCubeLUT, PostFX } from '@vibe/engine/render';
const lut = parseCubeLUT(await (await fetch(${B} + 'luts/${name}.cube')).text());
// then: new PostFX(renderer, scene, camera, { ..., lut: { texture: lut.texture, size: lut.size, strength: 1 } })`,
  preview: { mode: 'lut', result: 'lut' },
});

// ------------------------------------------------------------------------------------------------ Blender cars
// One line per car type that tools/blender/export_game.py wrote to samples/public/vehicles/<type>/ (its CREDITS.md
// covers every car there): [type, name, demos that use it, the file of its own level for the driven car if it has one].
const MODEL_CARS = [
  ['saloon', 'Saloon (four-door, Blender)', ['nyc-night', 'miami-drive'], 'player'],
  ['van-cargo-high', 'Panel van, high roof (Blender; liveries)', ['nyc-night', 'miami-drive']],
  ['van-cargo-low', 'Panel van, low roof (Blender; liveries)', ['nyc-night', 'miami-drive']],
  ['van-shuttle', 'Shuttle van with side windows (Blender; liveries)', ['nyc-night', 'miami-drive']],
  ['coupe', 'Coupe (two-door fastback, Blender)', [], 'player'],
  ['crossover', 'Crossover (compact, tall, Blender)', [], 'player'],
  ['pickup-crew', 'Pickup (full-size crew cab, open bed, Blender)', ['atlanta-drive'], 'player'],
  ['step-van', 'Step van, walk-in delivery (Blender; liveries)', ['nyc-night']],
];
const modelCar = ([type, name, usedBy, own]) => ({
  id: `vehicle-model-${type}`, name, category: 'vehicle', usedBy,
  files: ['hero', 'mid', 'far', ...(own ? [own] : [])].map((l) => `samples/public/vehicles/${type}/${l}.glb`),
  credit: { file: 'samples/public/vehicles/CREDITS.md', row: 'Every car in this folder', author: 'the repository', licence: 'MIT (the repository licence)', source: 'made for this repository', url: 'https://github.com/BrandeisPatrick/web-engine' },
  tags: ['car', 'glb', 'blender', 'drivable', 'traffic', 'lod', 'player', ...(type === 'pickup-crew' ? ['peachtree street', 'torval'] : [])],
  facts: { type, levels: `${own ? 'player (the driven car on the desktop tier: the hero with its small parts and finer rounds), ' : ''}hero (as modelled), mid (<= 16,000 triangles: round spoked wheels, shut lines, seats as boxes), far (<= 1,500, one mesh)` },
  description: `A car modelled in Blender from code (tools/blender/cars/), registered as vehicle type '${type}' by loadVehicleModel (src/world/VehicleModel.js): from then on createCarVisual('${type}') drives it as the player's car (wheels that steer and roll, head / tail / brake / reverse lamps, setColor, visual.spec for VehicleController) and a traffic mix ({ ${type}: share }) draws its far level instanced and its mid and hero levels in the near rings. Faces -Z, origin on the ground at the middle of the body's length, like every engine vehicle. samples/dev/vehicles.html shows it on a turntable.${/van-/.test(type) ? ` A van: its side panels and rear doors (material \`Livery\`) wear one of the invented liveries in src/world/Liveries.js that fit it (traffic picks one per van; createCarVisual('${type}', { livery: id })); vehicles.html?lineup=1 lines them up.` : ''}`,
  snippet: `import { loadVehicleModel, createCarVisual } from '@vibe/engine/world';
await loadVehicleModel('${type}', { base: ${B} + 'vehicles/'${own ? ', player: true' : ''} });   // ${own ? 'player.glb, ' : ''}hero.glb, mid.glb, far.glb
const visual = createCarVisual('${type}', { color: ${type === 'pickup-crew' ? '0x295775' : '0x1f3f7c'} });
scene.add(visual.root);
visual.update(0, null, { darkness: 0 });`,
  preview: { az: 140, el: 16 },
});

export const FILE_ENTRIES = [
  ...MODEL_CARS.map(modelCar),
  {
    id: 'roadside-kit', name: 'Freeway roadside kit (Blender)', category: 'prop', usedBy: ['miami-drive', 'chicago-drive'], via: 'MapWorld',
    files: ['kit-hero.glb', 'kit.glb', 'sheet_diff.jpg', 'sheet_nor.jpg', 'sheet_arm.jpg', 'wall-kit.glb', 'wall-face_diff.jpg', 'wall-face_diff-half.jpg', 'wall-trim_diff-half.jpg', 'wall-face_nor.jpg', 'wall-face_arm.jpg',
      'wall-trim_diff.jpg', 'wall-trim_nor.jpg', 'wall-trim_arm.jpg', 'wall-paving_diff.jpg', 'wall-paving_nor.jpg', 'wall-paving_arm.jpg', 'wall-cards.webp', 'chainlink.png'].map((f) => `samples/public/roadside/${f}`),
    credit: { file: 'samples/public/roadside/CREDITS.md', row: 'Every file in this folder', author: 'the repository', licence: 'MIT (the repository licence)', source: 'made for this repository', url: 'https://github.com/BrandeisPatrick/web-engine' },
    tags: ['freeway', 'barrier', 'guardrail', 'gantry', 'sign', 'light', 'glb', 'blender', 'lod', 'roadside'],
    facts: { pieces: 22, levels: 'near (kit-hero.glb), mid and far (kit.glb), one texture sheet', wallPieces: 30 },
    description: 'Concrete median barrier, guardrail with terminals, sign gantry (towers, truss, panels, cantilever), light poles, signs, impact barrel, delineator and street pieces, modelled in Blender from code (tools/blender/roadside/). Roadside.js (world) loads it once and places it by rule along every freeway of a baked city (docs/WORLD_STANDARD.md section 5): the city demos pass it to MapWorld (atlanta-drive, chicago-drive, miami-drive; ?noroadside leaves it out). Guide panels and signs are painted in code, plain text only. Beside it, the retaining-wall kit for freeway cuttings (wall-kit.glb, placed by WallKit.js (world) on every retaining wall of a city that turns cuttings on, atlanta-drive; tools/blender/roadside/wall_kit.py; samples/dev/wall-kit.js assembles a wall by its placing rules): a ribbed cast-concrete face tile that repeats both ways, pilaster, cap, coping, foot barrier, chain-link fence, parapet with rail, drain outlet, wall light, kudzu and ivy cards, an abutment slope with its paving and wing wall, the fascia beam of a street deck with its end and drain outlet, its precast girder and the end of the girder on a bearing, a pier\'s cap beam, round column and crash wall (placed by DeckPiers.js on the median or an island under a deck; the bridges over the cutting; what stands under a deck carries its shade in normals and vertex colours), and blended marks that code scatters so no two panels match (water streaks, rust weeps, patches, road spray); near and far levels, its own trim sheet.',
    snippet: `import * as THREE from 'three';
import { loadRoadsideKit } from '@vibe/engine/world';
const kit = await loadRoadsideKit(${B} + 'roadside/');   // { pieces: { name: { meta, geo: [near, mid, far], face } }, material }
['median-barrier', 'guardrail-terminal', 'guardrail', 'light-single', 'sign-rect', 'impact-barrel', 'delineator', 'sign-diamond'].forEach((p, i) => {
  const m = new THREE.Mesh(kit.pieces[p].geo[0], kit.material);
  m.position.x = i * 2.6 - 9;
  scene.add(m);
});`,
    preview: { az: 20, el: 12 },
  },
  {
    id: 'people-kit', name: 'People kit (Blender)', category: 'character', usedBy: ['atlanta-drive', 'nyc-night', 'chicago-drive', 'miami-drive'], via: 'loadPeople',
    files: ['samples/public/people/people.glb', 'samples/public/people/people-lite.glb'],
    credit: { file: 'samples/public/people/CREDITS.md', row: 'Every file in this folder', author: 'the repository', licence: 'MIT (the repository licence)', source: 'made for this repository', url: 'https://github.com/BrandeisPatrick/web-engine' },
    tags: ['character', 'person', 'pedestrian', 'crowd', 'rigged', 'animated', 'dog', 'glb', 'blender', 'lod'],
    facts: { levels: 'near, mid, low, far (meshes <part>.<level>); people-lite.glb: no near level', clips: '25: walks, a run, standing, waiting, phone, talking, sitting, side steps, a dog', bakedWith: 'python tools/blender/people/people_kit.py (bpy)' },
    description: 'The pedestrians of the city demos, built in Blender from code (tools/blender/people/; the contract is its README.md): eight sculpted faces, hair, beards and hats, hands with fingers, clothes cut on two bodies with folds, collars, pockets and cuffs, shoes, bags, a safety vest and helmet, an umbrella, a phone, a pushchair and a dog, on one skeleton with 25 clips. World/People.js puts a person together from the parts (dressPerson), in their own colours and build, and draws the whole crowd in one multi-draw (PeopleCrowd); StreetPeople.js walks them round a city. The vertex colours are data (shade, colour slot, build, seams), so the meshes need that shader.',
    snippet: `import { loadPeople, PeopleCrowd, dressPerson } from '@vibe/engine/world';
const kit = await loadPeople(${B} + 'people/');
const crowd = new PeopleCrowd(kit, { max: 8 });
scene.add(crowd.mesh);
let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
for (let i = 0; i < 5; i++) crowd.add({ look: dressPerson(rnd, { place: 'mild', parts: kit.parts }), x: i * 0.95 - 1.9, heading: Math.PI, clip: i % 2 ? 'idle' : 'walk' });
crowd.update(1, camera.position);   // per frame: crowd.update(dt, camera.position)`,
    preview: { az: 20, el: 6 },
  },
  {
    id: 'street-kit', name: 'Street kit (Blender)', category: 'prop', usedBy: ['atlanta-drive', 'nyc-night', 'chicago-drive', 'miami-drive'], via: 'MapWorld',
    files: ['samples/public/street/kit-near.glb', 'samples/public/street/kit.glb'],
    credit: { file: 'samples/public/street/CREDITS.md', row: 'Every file in this folder', author: 'the repository', licence: 'MIT (the repository licence)', source: 'made for this repository', url: 'https://github.com/BrandeisPatrick/web-engine' },
    tags: ['street furniture', 'lamp', 'signal', 'sign', 'hydrant', 'bench', 'bus shelter', 'fence', 'parking', 'glb', 'blender', 'lod'],
    facts: { levels: 'near (kit-near.glb, nodes <piece>), mid and far (kit.glb, nodes <piece>_mid, <piece>_far)', bakedWith: 'blender -b --factory-startup -P tools/blender/street/street_kit.py' },
    description: 'The first models of a modelled street kit, built in Blender from code (tools/blender/street/; the contract with every piece\'s frame, size, origin, triangles and placement is its README.md): every furniture type of src/world/Furniture.js remade in the same frame and size (the five lamp styles, signal mast, arm, pedestal pole, signal and pedestrian heads, sign post and plates, hydrant, bollard, bin, bench, bike rack, news box, collection box, meter, bus shelter, planter, pot, A-frame, cafe set, utility poles) and what a North American block has besides (push button, sign brackets, bus-stop and loading-zone poles, telecom and electric cabinets, standpipe connection, pay station, cafe umbrella, newsstand, bike-share dock, tree grate and guard, dumpster, wheeled bin, bags, pallet, crates, barricades, fences and gate, low wall, hedge, a parking-lot set, and New York, Chicago, Miami and Atlanta pieces). Twelve plain materials by surface family, colour and baked wear (occlusion, cavity dirt, edge wear, ground dirt) in the vertex colours, no texture sheet, blank sign plates for the engine to paint, no marks. A detailed near level for the first 30 m (kit-near.glb: bolted base plates, handholes, fluted cast shafts, LED heads with optics, sectioned signal heads with visors and louvred backplates, ...); the mid and far levels keep the near level\'s colours and outline (checked when the kit is built), so no piece changes when its level switches. MapWorld({ street: { kit } }) draws it in place of Furniture.js\'s pieces and dresses the streets by rule (src/world/StreetKit.js).',
    snippet: `import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(${B} + 'street/kit.glb');
['cobra', 'hydrant', 'trashCan', 'bench', 'newsBox', 'mailbox', 'shelter', 'dumpster', 'newsstand'].forEach((n, i) => {
  const m = gltf.scene.getObjectByName(n + '_mid');       // n + '_far': the far level
  m.position.x = i * 3.2 - 13;
  scene.add(m);
});`,
    preview: { az: 20, el: 12 },
  },
  {
    id: 'works-kit', name: 'Works kit (Blender)', category: 'prop', usedBy: ['atlanta-drive', 'nyc-night', 'chicago-drive', 'miami-drive'], via: 'MapWorld',
    files: ['samples/public/works/kit.glb', 'samples/public/works/lite.glb'],
    credit: { file: 'samples/public/works/CREDITS.md', row: 'Every file in this folder', author: 'the repository', licence: 'MIT (the repository licence)', source: 'made for this repository', url: 'https://github.com/BrandeisPatrick/web-engine' },
    tags: ['construction', 'crane', 'excavator', 'scaffolding', 'road works', 'fire engine', 'ambulance', 'food truck', 'market', 'stage', 'parade', 'helicopter', 'glb', 'blender', 'lod'],
    facts: { pieces: 86, levels: 'near (<piece>) and far (<piece>_far); lite.glb: the far level of the pieces phones draw', bakedWith: 'python tools/blender/works/works_kit.py -- (bpy 5.3.1)' },
    description: 'What a city\'s street life is made of, built in Blender from code (tools/blender/works/, the contract in its README.md): excavator, wheel loader, tipper, concrete mixer, flat lorry, tower crane and mobile crane, split at their joints; hoarding, gate, scaffolding with netting and a fan, steel frame, floors, lift core, site cabins, skip, generator, light tower, stacks of material; trench, plates, arrow board, signs, cones, drums and barricades; fire engine, ambulance, refuse lorry, delivery van; food truck, market stall, canopy, stage, film camera and lamps, race arch, parade floats, flags; helicopter, airship, pigeons, open hydrant, steam stack. Colour and wear in the vertex colours, no textures; plain words only on signs, no brands. StreetLife.js (world) places and moves them (WorksKit.js draws them in three draws a pass).',
    snippet: `import * as THREE from 'three';
import { loadWorksKit, WorksBatch } from '@vibe/engine/world';
const kit = await loadWorksKit(${B} + 'works/'), batch = new WorksBatch(kit, { near: 4 });
[['mixer', -9], ['mobileCrane', -4], ['fireEngine', 1.5], ['foodTruck', 6], ['arrowBoard', 10]].forEach(([n, x]) => batch.add(n, new THREE.Matrix4().makeTranslation(x, 0, 0), { color: 0xe8c14a }));
batch.update(0, new THREE.Vector3(0, 2, -14), 0);        // per frame: update(dt, camera.position, night 0..1)
scene.add(batch.group);`,
    preview: { az: 200, el: 14 },
  },
  {
    id: 'building-kit', name: 'Building facade kit (Blender)', category: 'building', usedBy: ['atlanta-drive', 'chicago-drive', 'nyc-night', 'miami-drive'], via: 'MapWorld',
    files: ['building-kit.glb', 'sheet_diff.jpg', 'sheet_nor.jpg', 'sheet_arm.jpg', 'shops.webp'].map((f) => `samples/public/buildings/${f}`),
    credit: { file: 'samples/public/buildings/CREDITS.md', row: 'Every file in this folder', author: 'the repository', licence: 'MIT (the repository licence)', source: 'made for this repository', url: 'https://github.com/BrandeisPatrick/web-engine' },
    tags: ['facade', 'shopfront', 'window', 'cornice', 'balcony', 'fire escape', 'rooftop', 'glb', 'blender', 'lod', 'kit'],
    facts: { levels: 'near (<piece>), mid (<piece>.mid), far (<piece>.far, absent where the shader facade carries it)', sheet: '2048 x 2048, 256 px a metre (colour, normal, occlusion / roughness / metalness)', bakedWith: 'blender -b --factory-startup -P tools/blender/buildings/building_kit.py' },
    description: 'A facade kit for the buildings Buildings.js generates, modelled in Blender from code (tools/blender/buildings/, the contract in its README.md): ground-floor bays (shop with a recessed door, display window, and without a shop a stone, brick, lobby-glass, planter, loft or service bay, double door with canopy, office lobby, stoop, garage, loading dock, roller shutter, service door, blank bay, restaurant, corner entrance), sign fascia, blade sign, awnings, canopy, lamp; window units for every facade style with shutters, air conditioner, flower box and Juliet rail; balconies and fire-escape floors that stack; cornices, string course, coping, water table and their corners, quoins, pilaster, wall clutter; roof plant (air handler, condenser, cooling tower, water tank, bulkhead and lift overrun in plain or brick masonry, vents, duct, dish, mast, skylight, hatch, solar rack, billboard frame, plant screen); several designs of most of them (fourteen more windows by wall and age, timber, steel, deco and arched shop fronts, porticos, corbelled, deco and terracotta cornices, crests, balustrades, spandrel panels, curved and boxed balconies, a steel tank, a pergola, chimneys), of which each building picks one (world/KitMix.js); planters, menu boards and café sets for the sidewalk; curtain walls, tall-slot spandrels, a lobby and a crown for glass towers (what stands proud of the engine\'s glass); windows, doors, porches, a dormer, vents, gutters and a garage for houses; ducts, ladders and condensers for side walls, terraces and plant for roofs; and pieces for New York, Chicago, Miami and Atlanta. Wall pieces sit on the wall face z = 0 looking +Z, +X to the right seen from the street, origin at their left end; bays and windows stretch by a stated rule. Each piece has a near level (chamfered edges, hardware and mouldings), a mid and a far one; plain named materials unwrapped on one painted texture sheet (sheet_*.jpg beside it; awning canvas has stripe-able UVs). The engine places it on the street walls near the car (world/BuildingKit.js, loadBuildingKit); Miami places its own pieces on its own buildings (samples/miami-drive/building-geometry.js). Sign faces are blank (SignFace, uv 0..1), glass a separate material for the engine to replace. shops.webp is what the engine shows behind the ground floors\' glass: twelve small shops (clothing, grocer, bakery, cafe, books, flowers, barber, diner, office, hardware, bar, empty), a room and a window display each, modelled and rendered by tools/blender/buildings/shops.py (world/ShopWindows.js).',
    snippet: `import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(${B} + 'buildings/building-kit.glb');
const piece = (n) => gltf.scene.children.find((o) => o.userData.name === n);   // '<piece>' near, '<piece>.mid', '<piece>.far'
let x = -5;
for (const n of ['shop-bay-door', 'display-bay', 'stoop-door', 'double-door-canopy']) {
  const m = piece(n).clone();
  m.position.x = x;
  x += m.userData.W + 0.3;
  scene.add(m);
}`,
    preview: { az: 0, el: 10 },
  },
  {
    id: 'miami-coral_gravel', name: 'Coral Gravel', category: 'texture-set', usedBy: ['miami-drive'],
    files: ['diff', 'nor_gl', 'rough'].map((m) => `samples/public/miami/roadside/coral_gravel_${m}.jpg`),
    credit: { file: 'samples/public/miami/CREDITS.md', row: '| Coral Gravel |', licence: 'CC0 1.0' },
    tags: ['poly haven', 'pbr', 'gravel', 'roadside'],
    facts: { maps: 'albedo, normal (OpenGL, 512 px), roughness (256 px)' },
    description: 'Poly Haven gravel scan for the Miami drive\'s road shoulders (roadside.js).',
    snippet: `import * as THREE from 'three';
const loader = new THREE.TextureLoader(), base = ${B} + 'miami/roadside/';
const [map, normalMap, roughnessMap] = await Promise.all(['diff', 'nor_gl', 'rough'].map((m) => loader.loadAsync(base + 'coral_gravel_' + m + '.jpg')));
map.colorSpace = THREE.SRGBColorSpace;
const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap }));
scene.add(ball);`,
  },
  {
    id: 'miami-car-concept', name: 'Car Concept (hero car)', category: 'vehicle', usedBy: ['miami-drive'],
    files: ['samples/public/miami/models/car-concept.glb'],
    credit: { file: 'samples/public/miami/CREDITS.md', row: '"Car Concept" by Eric Chadwick', author: 'Eric Chadwick (Darmstadt Graphics Group); based on a CC0 model by Unity Fan', licence: 'CC-BY 4.0 (attribution required)', source: 'Khronos glTF Sample Assets', url: 'https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept' },
    tags: ['car', 'glb', 'pbr', 'khronos', 'hero'],
    description: 'The Miami drive\'s desktop hero car. CC-BY 4.0: credit "Car Concept by Eric Chadwick, © 2024 Darmstadt Graphics Group GmbH" wherever it is shown. The Khronos and 3D Commerce logos were removed from the file. loadCarGlb (samples/miami-drive/car-glb.js) re-rigs it: wheels split out, tinted glass, paint colour, lamps as uniforms.',
    snippet: `import { loadCarGlb } from '../miami-drive/car-glb.js';
const car = await loadCarGlb({ url: ${B} + 'miami/models/car-concept.glb', paint: 0x4c0a20 });
scene.add(car.root);
for (const w of car.wheels) scene.add(w.root);   // the wheels are not children of root
car.lamps.uHead.value = 1;`,
    preview: { result: 'car', az: 140, el: 14 },
  },
  {
    id: 'miami-rock_07', name: 'Rock 07 (two LODs)', category: 'prop', usedBy: ['miami-drive'],
    files: ['samples/public/miami/roadside/rock_07_lo.glb', 'samples/public/miami/roadside/rock_07_hi.glb'],
    credit: { file: 'samples/public/miami/CREDITS.md', row: '| Rock 07 |', licence: 'CC0 1.0' },
    tags: ['rock', 'scan', 'poly haven', 'glb', 'lod', 'roadside'],
    description: 'Poly Haven rock scan decimated to two levels (rock_07_lo.glb, rock_07_hi.glb), scattered as pebbles and rocks along the Miami drive\'s road (roadside.js).',
    snippet: `import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const gltf = await new GLTFLoader().loadAsync(${B} + 'miami/roadside/rock_07_hi.glb');   // or rock_07_lo.glb
scene.add(gltf.scene);`,
  },
  {
    id: 'miami-shrub_04', name: 'Shrub 04 (three LODs)', category: 'vegetation', usedBy: ['miami-drive'],
    files: ['samples/public/miami/roadside/shrub_04.glb', 'samples/public/miami/roadside/shrub_04_mid.glb', 'samples/public/miami/roadside/shrub_04_lo.glb'],
    credit: { file: 'samples/public/miami/CREDITS.md', row: '| Shrub 04 |', licence: 'CC0 1.0' },
    tags: ['shrub', 'bush', 'scan', 'poly haven', 'glb', 'lod', 'roadside'],
    description: 'Poly Haven shrub scan at three levels (5,623 / 1,561 / 529 triangles): the Miami drive bakes impostors from the full one and draws the other two near the road (roadside.js; desktop only).',
    snippet: `import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const gltf = await new GLTFLoader().loadAsync(${B} + 'miami/roadside/shrub_04_mid.glb');   // shrub_04.glb, shrub_04_lo.glb
scene.add(gltf.scene);`,
  },
  ...[
    ['BusinessMan', 'Business Man', 'business', 'JFrLIKqvCH', 'One of the Night NYC drive\'s pedestrians before the people kit.', "c.name === 'CharacterArmature|Walk'"],
    ['ManInSuit', 'Man in Suit', 'suit', 'mQnGoME1ez', 'A light one for crowds; the walker of starter-walk until it had a realistic person.', "c.name === 'HumanArmature|Man_Walk'"],
    ['Woman', 'Animated Woman', 'woman', '9kF7eTDbhO', 'One of the Night NYC drive\'s pedestrians before the people kit.', "c.name === 'Armature|Walking'"],
  ].map(([file, name, key, pp, use, walkRe]) => gltfModel({
    base: 'nyc/', key, url: `models/${file}.glb`, walk: walkRe,
    rest: {
      id: `nyc-${file}`, name, category: 'character', usedBy: ['nyc-night'], files: [`samples/public/nyc/models/${file}.glb`],
      credit: { file: 'samples/public/nyc/models/CREDITS.md', row: `\`${file}.glb\``, source: 'Quaternius via poly.pizza', url: `https://poly.pizza/m/${pp}` },
      tags: ['character', 'person', 'rigged', 'animated', 'glb', 'quaternius', 'low poly'],
      description: `Rigged, animated low-poly character by Quaternius (CC0). ${use} Its walk and idle clips play through an AnimationMixer.`,
      preview: { az: 30, el: 10, frames: 20, result: 'gltf' },
    },
  })),
  gltfModel({
    base: 'avatars/', key: 'man', url: 'man-grey-jacket.glb', walk: "c.name === 'Walk'",
    rest: {
      id: 'avatar-man-grey-jacket', name: 'Man in a grey jacket (Rocketbox)', category: 'character', usedBy: ['starter-walk'], files: ['samples/public/avatars/man-grey-jacket.glb'],
      credit: { file: 'samples/public/avatars/CREDITS.md', row: '`man-grey-jacket.glb`', author: 'Rocketbox, Microsoft Research', licence: 'MIT (Copyright (c) 2020 Microsoft; keep LICENSE-Rocketbox.md with it)', source: 'Microsoft Rocketbox Avatar Library', url: 'https://github.com/microsoft/Microsoft-Rocketbox' },
      tags: ['character', 'person', 'rigged', 'animated', 'glb', 'realistic', 'rocketbox', 'face'],
      description: 'A realistic adult in a jacket and jeans: the walker of starter-walk. 1K atlas for body and head, a packed normal and roughness map, 60 joints with fingers, eyes, eyelids and jaw, clips Idle, Walk (1.35 m/s) and Run. finishPerson (world) fits and lights him, PersonFace makes him blink and look. Baked by tools/bake-avatars.mjs, which lists 21 more people of the library.',
      preview: { az: 30, el: 10, frames: 20, result: 'gltf' },
    },
  }),
  {
    id: 'park-kit', name: 'Park kit: lamp, bench, fence, stones (Blender)', category: 'prop', usedBy: ['starter-walk', 'starter-drive'], files: ['samples/public/park/kit.glb'],
    credit: { file: 'samples/public/park/CREDITS.md', row: '`kit.glb`', author: 'the repository', licence: 'MIT (the repository licence)', source: 'made for this repository', url: 'https://github.com/BrandeisPatrick/web-engine' },
    tags: ['blender', 'park', 'lantern', 'lamp', 'bench', 'fence', 'boulder', 'rock', 'stones', 'litter bin', 'signpost', 'mushrooms', 'leaves', 'timber', 'cast iron'],
    facts: { pieces: 'lantern, bench, fencePost, fenceRailA / B, boulderA / B / C, edgeA / B / C, litterBin, signpost, pebbles, leaves, mushrooms; the larger ones at two levels', bakedWith: 'python tools/blender/park/park_kit.py' },
    description: 'The furniture and stones of a park corner modelled in Blender from code: a cast-iron lantern with a glowing bulb, a slatted bench, a split-rail fence, boulders, edging stones and small things on the ground. parkCorner and countryRoad place them (`kit`), or place them yourself.',
    snippet: `import { loadParkKit } from '@vibe/engine/world';
const kit = await loadParkKit(${B} + 'park/kit.glb');
scene.add(kit.build([['lantern', -1.3, 0], ['bench', 0.2, 0.1, Math.PI], ['litterBin', 1.5, 0], ['boulderB', 2.3, 0.1, 0.8, 0.9]])); // piece, x, z, yaw, scale
scene.add(kit.build(kit.fence([[-2, -0.9], [2.8, -0.9]])));
kit.lit.emissiveIntensity = 6;   // the lantern's bulb`,
    preview: { az: 20, el: 10 },
  },
  {
    id: 'park-gravel', name: 'Path gravel', category: 'texture', usedBy: ['starter-walk', 'starter-drive'], files: ['samples/public/park/gravel_diff.webp', 'samples/public/park/gravel_nor.webp'],
    credit: { file: 'samples/public/park/CREDITS.md', row: '`gravel_diff.webp`', author: 'Rob Tuytel (Poly Haven), sewn anew for this repository', licence: 'CC0 1.0', source: 'Poly Haven', url: 'https://polyhaven.com/a/coral_gravel' },
    tags: ['gravel', 'path', 'ground', 'stones', 'pbr', 'tileable'],
    facts: { size: '1024 x 1024, 1.6 m', maps: 'colour, normal (OpenGL)', bakedWith: 'python tools/blender/park/gravel.py' },
    description: 'Plain gravel for paths and verges, sewn from the stony parts of the Coral Gravel photograph (image quilting), so that no pale crust gives the repeat away. loadGravel (world) loads both maps for groundCover({ gravel }).',
    snippet: `import * as THREE from 'three';
import { loadGravel } from '@vibe/engine/world';
const { map, normalMap } = await loadGravel(${B} + 'park/');   // or groundCover({ paths, gravel: await loadGravel(...) })
scene.add(new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), new THREE.MeshStandardMaterial({ map, normalMap, roughness: 0.95 })));`,
    preview: { mode: 'flat' },
  },
  ...STREET_KIT.map(streetKit),
  ...NYC_ENV.map(envEntry),
  ...LUTS.map(lutEntry),
  {
    id: 'nyc-map', name: 'Midtown Manhattan map', category: 'map', usedBy: ['nyc-night'], files: ['samples/public/nyc/map/city.json', 'samples/public/nyc/map/terrain.bin.gz'],
    credit: { file: 'samples/public/nyc/CREDITS.md', row: '`map/city.json`', author: 'OpenStreetMap contributors', licence: 'ODbL 1.0 (attribution required: "© OpenStreetMap contributors")', source: 'OpenStreetMap (Overpass API), baked by tools/bake-map.mjs', url: 'https://www.openstreetmap.org/copyright' },
    tags: ['openstreetmap', 'osm', 'city', 'roads', 'buildings', 'manhattan', 'times square'],
    facts: { area: '1.5 km square around 40.7565, -73.9865 (Times Square), outer ring 4 km', bakedWith: 'tools/bake-map.mjs --lat 40.7565 --lon -73.9865 --size 1500 --outer 4000' },
    description: 'Baked OpenStreetMap data (roads, buildings, parks, water) for the engine\'s MapWorld: the Night NYC drive builds its city from it. terrain.bin.gz is the ground under it: USGS elevation read from the public Terrain Tiles, smoothed and packed by tools/city-terrain.mjs.',
    snippet: `import { loadMapData } from '@vibe/engine/world';
const map = await loadMapData(${B} + 'nyc/map/city.json');
// a whole city: new MapWorld({ scene, renderer, camera, data: { mapUrl: ${B} + 'nyc/map/city.json', farlandUrl: false } })`,
    preview: { mode: 'card', result: 'map', label: 'Map data', note: 'OpenStreetMap, ODbL' },
  },
  {
    id: 'miami-map', name: 'South Beach map', category: 'map', usedBy: ['miami-drive'], files: ['samples/public/miami/map/city.json'],
    credit: { file: 'samples/public/miami/CREDITS.md', row: '`map/city.json`', author: 'OpenStreetMap contributors', licence: 'ODbL 1.0 (attribution required: "© OpenStreetMap contributors")', source: 'OpenStreetMap (Overpass API), baked by tools/bake-map.mjs', url: 'https://www.openstreetmap.org/copyright' },
    tags: ['openstreetmap', 'osm', 'city', 'roads', 'buildings', 'miami', 'beach'],
    facts: { area: '2.6 km square around 25.7785, -80.1365 (South Beach, Miami Beach)', bakedWith: 'tools/bake-map.mjs --lat 25.7785 --lon -80.1365 --size 2600' },
    description: 'Baked OpenStreetMap data for the engine\'s MapWorld: the Miami drive builds South Beach from it (plus its own beach and buildings plugins).',
    snippet: `import { loadMapData } from '@vibe/engine/world';
const map = await loadMapData(${B} + 'miami/map/city.json');`,
    preview: { mode: 'card', result: 'map', label: 'Map data', note: 'OpenStreetMap, ODbL' },
  },
  {
    id: 'chicago-map', name: 'Chicago Loop map', category: 'map', usedBy: ['chicago-drive'], files: ['samples/public/chicago/map/city.json'],
    credit: { file: 'samples/public/chicago/CREDITS.md', row: '`map/city.json`', author: 'OpenStreetMap contributors', licence: 'ODbL 1.0 (attribution required: "© OpenStreetMap contributors")', source: 'OpenStreetMap (Overpass API), baked by tools/bake-map.mjs and samples/chicago-drive/tools/bake-lake-el.mjs', url: 'https://www.openstreetmap.org/copyright' },
    tags: ['openstreetmap', 'osm', 'city', 'roads', 'buildings', 'chicago', 'loop', 'river', 'lake', 'elevated railway'],
    facts: { area: '1.6 km square around 41.8825, -87.6297 (the Loop), outer ring 5 km', bakedWith: 'tools/bake-map.mjs --lat 41.8825 --lon -87.6297 --size 1600 --outer 5000 --bridge-ext 0,0, then samples/chicago-drive/tools/bake-lake-el.mjs' },
    description: 'Baked OpenStreetMap data for the engine\'s MapWorld, with the river and Lake Michigan as land polygons and the elevated railway tracks (`el`): the Chicago drive builds the Loop from it.',
    snippet: `import { loadMapData } from '@vibe/engine/world';
const map = await loadMapData(${B} + 'chicago/map/city.json');`,
    preview: { mode: 'card', result: 'map', label: 'Map data', note: 'OpenStreetMap, ODbL' },
  },
  {
    id: 'atlanta-map', name: 'Atlanta map and metro routes', category: 'map', usedBy: ['atlanta-drive'], files: ['samples/public/atlanta/map/city.json', 'samples/public/atlanta/map/designs.json', 'samples/public/atlanta/map/metro.json.gz', 'samples/public/atlanta/map/lots.json.gz', 'samples/public/atlanta/map/homes.json.gz', 'samples/public/atlanta/map/terrain.bin.gz', 'samples/public/atlanta/map/sites.json'],
    credit: { file: 'samples/public/atlanta/CREDITS.md', row: '`map/city.json`', author: 'OpenStreetMap contributors', licence: 'ODbL 1.0 (attribution required: "© OpenStreetMap contributors")', source: 'OpenStreetMap (Overpass and Geofabrik Georgia), baked by tools/bake-map.mjs and tools/atlanta-metro/', url: 'https://www.openstreetmap.org/copyright' },
    tags: ['openstreetmap', 'osm', 'city', 'roads', 'buildings', 'atlanta', 'freeway', 'downtown connector'],
    facts: { area: 'Atlanta and connected neighborhoods, with outlying distances compressed for play', bakedWith: 'tools/bake-map.mjs --lat 33.7606 --lon -84.3905 --size 2800 --outer 9000 --bridge-ext 0,0 --keep-outlines 0.6' },
    description: 'Atlanta Drive uses baked OpenStreetMap streets, footprints, and the Downtown Connector. The metro.json.gz extension connects city streets with Emory, Stone Mountain, Buford Highway, and Sandy Springs, and lots.json.gz has the mapped lots and those along the neighbourhood streets between them. homes.json.gz has the real houses and garages of five intown neighborhoods as boxes with wings (tools/atlanta-metro/homes.mjs), loaded on the desktop tier. terrain.bin.gz is the ground under both: USGS elevation read from the public Terrain Tiles, smoothed and packed by tools/atlanta-metro/terrain.mjs. designs.json beside it, written in this repository and keyed by the map\'s names and positions, gives 70 real buildings of Peachtree Street and the Fairlie-Poplar district their own design (era, wall and colour, windows, ground floor, top), read by BuildingBuilder style.designs (ENGINE.md "Building designs"). sites.json, written by samples/atlanta-drive/tools/place-stores.mjs, places the gas stations, drive-throughs and large stores.',
    snippet: `import { loadMapData } from '@vibe/engine/world';
const map = await loadMapData(${B} + 'atlanta/map/city.json');`,
    preview: { mode: 'card', result: 'map', label: 'Map data', note: 'OpenStreetMap, ODbL' },
  },
  {
    id: 'atlanta-landmarks', name: 'Atlanta landmark buildings (Blender)', category: 'building', usedBy: ['atlanta-drive'],
    files: [
      ...['tower-spire', 'tower-stepped', 'tower-twin', 'tower-cylinder', 'capitol', 'stadium', 'tower-copper', 'theatre', 'warehouse', 'wheel', 'tower-squares', 'tower-arches', 'wedge', 'museum', 'warehouse-yard', 'marquee-row'].flatMap((n) => [`samples/public/atlanta/landmarks/${n}.glb`, `samples/public/atlanta/landmarks/${n}.clod.glb`]),
      ...['capitol', 'tower-twin', 'tower-copper', 'theatre', 'warehouse', 'wheel', 'tower-squares', 'tower-arches', 'wedge', 'museum', 'warehouse-yard', 'marquee-row'].map((n) => `samples/public/atlanta/landmarks/${n}-dense.clod.glb`),
      'samples/public/atlanta/landmarks/tile_plain_lit.png',
      ...['piers', 'punched', 'mirror', 'curtain', 'stone', 'limestone', 'gold', 'panel', 'cushion', 'ribbed', 'brick', 'stripes', 'enamel', 'bands', 'plain'].flatMap((t) => ['diff', 'nor', 'arm'].map((m) => `samples/public/atlanta/landmarks/tile_${t}_${m}.jpg`)),
      'samples/public/atlanta/landmarks/landmarks.json',
    ],
    credit: { file: 'samples/public/atlanta/landmarks/CREDITS.md', row: 'Every file in this folder', author: 'the repository', licence: 'MIT (the repository licence)', source: 'made for this repository', url: 'https://github.com/BrandeisPatrick/web-engine' },
    tags: ['skyscraper', 'tower', 'landmark', 'capitol', 'dome', 'stadium', 'theatre', 'warehouse', 'observation wheel', 'museum', 'glb', 'blender', 'lod', 'atlanta', 'peachtree street'],
    facts: { models: 16, levels: 'near (towers <= 6,000 triangles, capitol and stadium <= 12,000), mid (~1,500), far (~300), three nodes per file; eleven a fourth, detail, for a person at their foot (the twin tower 22,197 triangles; the eight detailed in the second pass 4,550 to 10,026; the warehouse\'s surroundings 13,142 and the strip of 1939 3,072, both fetched only when the player comes near: shop fronts, doors, railings, tracery, lacing)', clusterLod: '<id>.clod.glb: the near level as a cluster hierarchy (4 to 8 levels, 12 to 144 clusters of <= 128 triangles); capitol-dense.clod.glb: the capitol tessellated once (4x the triangles); <id>-dense.clod.glb for the twin tower, the eight of the second pass and the two loaded by distance: their detail levels, the desktop\'s', nightLayer: 'tile_plain_lit.png: the glow cell (the twin tower\'s lobbies, lanterns and crowns)', bakedWith: 'blender -b --factory-startup -P tools/blender/landmarks/landmarks.py; npm run landmarks:clusters' },
    description: 'Sixteen models of Atlanta\'s landmark buildings and places modelled in Blender from code (tools/blender/landmarks/), each at its place in atlanta/map/city.json and at its real height: a granite tower with an open gilded pyramid and obelisk, a stepped granite tower, a twin-shafted tower with an arched entrance front, a loggia and open arcaded crowns, a round glass hotel with a lift tube, the domed state capitol and a faceted stadium with a pinwheel roof; and, detailed in a second pass (street fronts, entrances, a marquee with a lit soffit, railings, crown lacing), a pink granite tower under a copper pyramid, a striped theatre with an onion dome and minarets, a brick mail-order warehouse of nine floors with its tower, stepped parapets, neon blade and roof sign, an observation wheel, a pair of banded towers with open crowns in the northern suburbs, a wedge-shaped office block of the 1890s and a white panelled museum; and two fetched when the player comes near (lazy in landmarks.json): what lies round the warehouse (the court with its hall, the roof\'s fairground, the goods shed, the trail\'s plate girder bridge over the avenue between painted walls) and a streamlined shopping strip of 1939 with a picture house and a corner diner. The models carry no lettering or marks: their crowns and boards come from the invented names in samples/atlanta-drive/names.json (docs/WORLD_STANDARD.md section 9). Each file holds three levels (nodes <name>, <name>.mid, <name>.far) in the bake frame with no rotation; landmarks.json gives each origin and the map records it stands in for, and for a building the map does not have, or only a part of, its site (the ring it claims and what the car hits). The near level has real depth (piers proud of the glass, colonnades, cornices, columns with capitals, the pyramid\'s open girders), the lower levels keep the same masses and leave the rest to small repeating tiles (wrap in u and v). A level is one material and one draw call for each tile it uses (two to five): each material\'s tint and a baked shade are in the vertex colours; landmarks.json also gives the distances the levels were built for. Beside each file, <id>.clod.glb is its near level built into a cluster hierarchy (tools/cluster-lod.mjs; capitol-dense.clod.glb the capitol tessellated once, for the desktop): the Atlanta drive draws those (render/ClusterLOD.js: one batch over those that load with the city, the cut chosen by the error on screen, one draw call per tile, colliders from the outlines; ?noclod the three levels by distance); samples/dev/landmarks.html shows them under its sky.',
    snippet: `import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const names = ['capitol', 'tower-twin', 'tower-spire', 'tower-stepped', 'tower-cylinder'];   // and 'stadium'
for (const [i, n] of names.entries()) {
  const gltf = await loader.loadAsync(${B} + 'atlanta/landmarks/' + n + '.glb');
  const near = gltf.scene.getObjectByName(n);           // n + '.mid', n + '.far': the other levels
  near.position.x = i * 90 - 180;
  scene.add(near);
}`,
    preview: { az: 20, el: 10 },
  },
  {
    id: 'atlanta-streets', name: 'Atlanta shopping streets (Blender)', category: 'building', usedBy: ['atlanta-drive'],
    files: [
      ...['virginia-highland', 'little-five-points', 'inman-park'].flatMap((n) => ['.glb', '.clod.glb', '-dense.clod.glb'].map((e) => `samples/public/atlanta/landmarks/${n}${e}`)),
      ...['bond', 'shops'].flatMap((t) => ['diff', 'nor', 'arm'].map((m) => `samples/public/atlanta/landmarks/tile_${t}_${m}.jpg`)),
      'samples/public/atlanta/landmarks/tile_shops_lit.png',
    ],
    credit: { file: 'samples/public/atlanta/landmarks/CREDITS.md', row: 'Every file in this folder', author: 'the repository', licence: 'MIT (the repository licence)', source: 'made for this repository', url: 'https://github.com/BrandeisPatrick/web-engine' },
    tags: ['street', 'shops', 'storefront', 'brick', 'awning', 'cinema', 'marquee', 'fire station', 'patio', 'string lights', 'mural', 'glb', 'blender', 'lod', 'atlanta'],
    facts: { models: 3, levels: 'detail (desktop: 13,557, 11,862 and 7,407 triangles), near (phones: 3,287, 3,258 and 1,879), mid (<= 772), far (<= 428), four nodes per file', clusterLod: '<id>.clod.glb (near) and <id>-dense.clod.glb (detail)', loading: 'lazy: 420 in landmarks.json: the game fetches a street when the camera comes within 420 m', nightLayer: 'tile_shops_lit.png: the rooms behind the shop windows', bakedWith: 'blender -b --factory-startup -P tools/blender/landmarks/landmarks.py -- --city atlanta --only virginia-highland,little-five-points,inman-park --game; npm run landmarks:clusters' },
    description: 'Three of Atlanta\'s shopping streets, building by building, modelled in Blender from code (tools/blender/landmarks/atlanta_streets.py): the crossing of North Highland and Virginia Avenue with its brick rows of the 1920s, the cut corner, the pub\'s row, two terraces with umbrellas and strings of bulbs, and the fire station of 1925 with its arched engine door; and Euclid Avenue at Little Five Points with its painted shops, the cinema of 1940 with a pylon and marquee, two murals and the plaza; and Inman Park\'s corner of Edgewood and Elizabeth with its patio and the streetcar barn of 1889. Every building stands on its real outline at its own floor height, so the rows step with the hill; the fronts have recessed doors, transom lights, display windows, awnings, corbelled, stepped, gabled or tiled parapets, lamps and blank sign boards (the game hangs invented brands on them). Heights and colours are likenesses, not a survey. Origin: a point on the middle of the street at its ground; x east, z south, metres.',
    snippet: `import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const n = 'virginia-highland';                                  // or 'little-five-points', 'inman-park'
const gltf = await loader.loadAsync(${B} + 'atlanta/landmarks/' + n + '.glb');
scene.add(gltf.scene.children.find((c) => c.userData.name === n + '.detail')); // n, n + '.mid', n + '.far': the other levels`,
    preview: { az: 160, el: 24 },
  },
  {
    id: 'chicago-landmarks', name: 'Chicago landmark buildings (Blender)', category: 'building', usedBy: ['chicago-drive'],
    files: [
      ...['tower-antennas', 'tower-setback-spire', 'tower-round-twins', 'tower-deco-pyramid', 'tower-clock', 'tower-diamond',
        'tower-white-slab', 'tower-chevron', 'tower-three-stems', 'tower-wave', 'tower-lantern', 'tower-pinnacles', 'tower-swept', 'tower-river-curve', 'mart'].map((n) => `samples/public/chicago/landmarks/${n}.glb`),
      ...['piers', 'punched', 'curtain', 'ribbed', 'decks', 'balconies', 'plain'].flatMap((t) => ['diff', 'nor', 'arm'].map((m) => `samples/public/chicago/landmarks/tile_${t}_${m}.jpg`)),
      'samples/public/chicago/landmarks/phone.glb', 'samples/public/chicago/landmarks/landmarks.json',
    ],
    credit: { file: 'samples/public/chicago/landmarks/CREDITS.md', row: 'Every file in this folder', author: 'the repository', licence: 'MIT (the repository licence)', source: 'made for this repository', url: 'https://github.com/BrandeisPatrick/web-engine' },
    tags: ['skyscraper', 'tower', 'landmark', 'clock tower', 'pyramid', 'glb', 'blender', 'lod', 'chicago'],
    facts: { models: 15, levels: 'near (<= 6,000 triangles; the round twins, the wave and the mart <= 12,000), mid (<= 1,500), far (<= 300), three nodes per file; phone.glb: every mid and far level, all a phone loads', bakedWith: 'blender -b --factory-startup -P tools/blender/landmarks/landmarks.py -- --city chicago' },
    description: 'Fifteen of the Loop\'s and the river\'s landmark buildings modelled in Blender from code (tools/blender/landmarks/chicago.py and chicago_sites.py on the shared helpers), each on its footprints in chicago/map/city.json at its real height: nine black tubes bundled three by three that stop at four heights under two white masts, a glass tower that steps back three times to a spire, a pair of round towers with scalloped balconies over a spiral garage, a stone tower with a steep metal pyramid and a figure on top, a white terracotta clock tower with a domed top (and the block north of it, joined by two bridges) and a tower whose top is one steep plane cut into a diamond with a cleft; then a white granite slab, a tower under stacked chevrons and a spire, three glass stems of waving floors, a tower of rippling balcony slabs, a stone tower under a glass drum that is a lantern, a granite tower of five tiers with turrets and two spires, a slab that sweeps out to its foot, a green glass tower curved along the river and the wide limestone mart with its corner turrets. Detailed for the street and the skyline: fins and piers with real depth, louvred plant bands, railings on the balconies and cars on the open garage decks, clock dials with tick marks and hands, balustrades, a ribbed dome, standing-seam roofs, canopies and plaza walls at the feet; every level keeps the outline of the level above it and stays on the map outlines the game uses as colliders. No lettering, marks or numerals on the models: signs come from invented names (docs/WORLD_STANDARD.md section 9). Each file holds three levels (nodes <name>, <name>.mid, <name>.far) in the bake frame with no rotation; landmarks.json gives each origin and the map records it stands in for (the round twins replace two names). A level is one material and one draw call for each tile it uses (seven tiles for the set): each material\'s tint and a baked shade are in the vertex colours. The Chicago drive places them in place of the generated blocks (samples/shared/city-landmarks.js); samples/dev/landmarks.html?city=chicago shows them under its sky.',
    snippet: `import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const names = ['tower-clock', 'tower-round-twins', 'tower-diamond', 'tower-deco-pyramid'];   // and 'tower-setback-spire', 'tower-antennas'
for (const [i, n] of names.entries()) {
  const gltf = await loader.loadAsync(${B} + 'chicago/landmarks/' + n + '.glb');
  const near = gltf.scene.getObjectByName(n);           // n + '.mid', n + '.far': the other levels
  near.position.x = i * 110 - 165;
  scene.add(near);
}`,
    preview: { az: 20, el: 10 },
  },
  {
    id: 'nyc-landmarks', name: 'New York landmark buildings (Blender)', category: 'building', usedBy: ['nyc-night'],
    files: [
      ...['tower-tapered-spire', 'tower-crystal-spire', 'tower-lattice-mast', 'tower-wedge-screens', 'tower-rod-mast', 'tower-deco-slab',
        'tower-arched-tiers', 'tower-braced-wedge', 'tower-sweep', 'tower-green-tiers', 'tower-four-blades', 'tower-dark-gold', 'tower-slim-gothic', 'low-marquee-hall'].map((n) => `samples/public/nyc/landmarks/${n}.glb`),
      ...['office', 'fluted', 'plain'].flatMap((t) => ['diff', 'nor', 'arm'].map((m) => `samples/public/nyc/landmarks/tile_${t}_${m}.jpg`)),
      ...['office', 'fluted', 'plain'].map((t) => `samples/public/nyc/landmarks/tile_${t}_lit.png`),
      'samples/public/nyc/landmarks/phone.glb', 'samples/public/nyc/landmarks/landmarks.json',
    ],
    credit: { file: 'samples/public/nyc/landmarks/CREDITS.md', row: 'Every file in this folder', author: 'the repository', licence: 'MIT (the repository licence)', source: 'made for this repository', url: 'https://github.com/BrandeisPatrick/web-engine' },
    tags: ['skyscraper', 'tower', 'landmark', 'spire', 'night', 'lit windows', 'glb', 'blender', 'lod', 'new york'],
    facts: { models: 14, levels: 'near (<= 6,000 triangles; a few <= 12,000), mid (<= 1,500), far (<= 300), three nodes per file; phone.glb: every mid and far level, all a phone loads', nightLayer: 'tile_<t>_lit.png per tile with windows', bakedWith: 'blender -b --factory-startup -P tools/blender/landmarks/landmarks.py -- --city nyc' },
    description: 'Fourteen of Midtown\'s landmark buildings round Times Square modelled in Blender from code (tools/blender/landmarks/newyork.py and newyork_sites.py on the shared helpers), each on its footprints in nyc/map/city.json at its real height: a glass tower whose faces lean in to a crown of lines of light and a spire, a faceted glass tower on the park with a line of light on every top edge and a spire, a square tower with masonry piers, a crown of steel sign frames, a lattice mast and a drum of screens on its corner, the narrow wedge with a grid of screens on steel rails and a ball on its mast, a glass tower behind bands of pale rods that stand off the glass, a limestone slab with real piers, a line of light under every setback and a lit loggia; then a slender ivory tower of terraced tiers with lit arches, two leaning glass wedges in a net of steel, a white slab whose faces sweep out to the pavement, a sea-green deco tower, a tower between four stone blades, a black brick tower with a gilt crown, a slim brick tower under a lantern and a green roof, and a radio hall with a neon marquee. Detailed for the street at night: lit lobbies behind posts with mullions, doorways under canopies, copings and steel fins with depth, plant bands; the massing, setbacks and tapers are the map\'s parts. No lettering, marks or screen content on the models (signs come from invented names, docs/WORLD_STANDARD.md section 9): a screen is a field of colour with bars, blocks or stripes of a second. Each file holds three levels (nodes <name>, <name>.mid, <name>.far) in the bake frame with no rotation; landmarks.json gives each origin and the map records it stands in for. A level is one material and one draw call for each tile it uses: each material\'s tint and a baked shade are in the vertex colours. Beside each tile with windows a night mask (tile_<t>_lit.png: window glass, a number per window, the light) that samples/shared/city-landmarks.js (lightLandmarks) turns into lit windows that come on with the city\'s generated buildings; crown lights, beacons, screens and neon glow in their own colour. The drive places them in place of the generated blocks; samples/dev/landmarks.html?city=nyc shows them under its sky.',
    snippet: `import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const names = ['tower-wedge-screens', 'tower-deco-slab', 'tower-rod-mast', 'tower-lattice-mast'];
for (const [i, n] of names.entries()) {
  const gltf = await loader.loadAsync(${B} + 'nyc/landmarks/' + n + '.glb');
  const near = gltf.scene.getObjectByName(n);           // n + '.mid', n + '.far': the other levels
  near.position.x = i * 110 - 165;
  scene.add(near);
}`,
    preview: { az: 20, el: 10 },
  },
  {
    id: 'miami-landmarks', name: 'Miami landmark buildings (Blender)', category: 'building', usedBy: ['miami-drive'],
    files: [
      ...['tower-tiered-crown', 'tower-oval-glass', 'tower-curved-glass', 'slab-trio', 'tower-deco-hall', 'low-deco-fin',
        'tower-sail', 'tower-steps', 'tower-disc', 'tower-gateway', 'tower-coral', 'low-deco-trio', 'low-deco-tee', 'low-villa'].map((n) => `samples/public/miami/landmarks/${n}.glb`),
      ...['balconies', 'glazing', 'stucco', 'plain'].flatMap((t) => ['diff', 'nor', 'arm'].map((m) => `samples/public/miami/landmarks/tile_${t}_${m}.jpg`)),
      ...['balconies', 'glazing', 'stucco', 'plain'].map((t) => `samples/public/miami/landmarks/tile_${t}_lit.png`),
      'samples/public/miami/landmarks/phone.glb', 'samples/public/miami/landmarks/landmarks.json',
    ],
    credit: { file: 'samples/public/miami/landmarks/CREDITS.md', row: 'Every file in this folder', author: 'the repository', licence: 'MIT (the repository licence)', source: 'made for this repository', url: 'https://github.com/BrandeisPatrick/web-engine' },
    tags: ['tower', 'condo', 'landmark', 'art deco', 'neon', 'night', 'lit windows', 'glb', 'blender', 'lod', 'miami'],
    facts: { models: 14, levels: 'near (<= 6,000 triangles; a few <= 12,000), mid (<= 1,500), far (<= 300), three nodes per file; phone.glb: every mid and far level, all a phone loads', nightLayer: 'tile_<t>_lit.png per tile with windows', bakedWith: 'blender -b --factory-startup -P tools/blender/landmarks/landmarks.py -- --city miami' },
    description: 'Fourteen of South Beach\'s landmark buildings modelled in Blender from code (tools/blender/landmarks/miami.py and miami_sites.py on the shared helpers), each on its footprint in miami/map/city.json at its real height: a sand tower of three wings under a loggia, a tiled roof and a lit lantern on columns, a white tower of balconies round its curves under an open ring on columns, a bent slab of glass-railed balconies between two white end walls that carry a curved roof plane, three bayfront slabs over open parking decks round a taller tower, the old hall with round-headed windows, tiled roofs and a tower that steps in twice to a lit cupola, and a deco hotel with a porch behind pylons, eyebrows round two rounded corners and a blue fin with neon edge lines; then a balcony tower between two white sails, a curved tower that steps down three times, a round one under a ring on columns, twin slabs over open parking decks, a coral slab with a raised middle, two more deco hotels (three towers in mint, a blue upright over a lit canopy) and a white villa with arches, tiled roofs and a domed observatory. Detailed for the street and the skyline: on the near level the balconies have real slab edges, railings and soffits in front of a glass wall set back, windows sit in reveals, arches are open; every level keeps the outline of the level above it (the towers one outline at all three) and walls stay on the map outlines the game uses as colliders. No lettering, marks or signs on the models: signs come from invented names (docs/WORLD_STANDARD.md section 9). Each file holds three levels (nodes <name>, <name>.mid, <name>.far) in the bake frame with no rotation; landmarks.json gives each origin and the map records it stands in for. A level is one material and one draw call for each tile it uses: each material\'s tint and a baked shade are in the vertex colours. Beside each tile with windows a night mask (tile_<t>_lit.png: window glass, a number per window, the light; on the condo towers a home\'s windows light together and a quarter of the homes stay dark) that samples/shared/city-landmarks.js (lightLandmarks) turns into lit windows that come on with the city\'s generated buildings; lobbies, the loggia, the lantern, the ring, the cupola, porch lights and neon glow in their own colour. The drive places them in place of the generated blocks; samples/dev/landmarks.html?city=miami shows them under its sky.',
    snippet: `import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const names = ['low-deco-fin', 'tower-deco-hall', 'slab-trio', 'tower-tiered-crown'];
for (const [i, n] of names.entries()) {
  const gltf = await loader.loadAsync(${B} + 'miami/landmarks/' + n + '.glb');
  const near = gltf.scene.getObjectByName(n);           // n + '.mid', n + '.far': the other levels
  near.position.x = i * 110 - 165;
  scene.add(near);
}`,
    preview: { az: 20, el: 10 },
  },
  {
    id: 'atlanta-leaf-cards', name: 'South-Eastern leaf cards (Blender)', category: 'texture', usedBy: ['atlanta-drive'], files: ['samples/public/atlanta/trees/leaf-cards.webp'],
    credit: { file: 'samples/public/atlanta/CREDITS.md', row: '`trees/leaf-cards.webp`', author: 'the repository', licence: 'MIT (the repository licence)', source: 'made for this repository', url: 'https://github.com/BrandeisPatrick/web-engine' },
    tags: ['leaves', 'twigs', 'atlas', 'blender', 'trees', 'oak', 'magnolia', 'pine', 'atlanta'],
    facts: { size: '1280 x 1120: 2 x 2 tiles of 560 px and a 160 px bark strip', tiles: 'willow oak, water oak, southern magnolia, loblolly pine, furrowed bark', bakedWith: 'blender -b --factory-startup -P tools/blender/vegetation/leaf_cards.py' },
    description: 'Branches modelled leaf by leaf in Blender and rendered from above (EEVEE, transparent), seven sprays of leaves to a tile, each clear of the others so that a near tree can use it as a card of its own (the pine: one flat bough of needle brushes): makeVegAtlas draws them over the vegetation atlas\'s leaf regions, so the trees of buildTreeMeshes({ species: \'southeast\', leaves }) and their impostors wear them. The Atlanta drive loads it in dress.js.',
    snippet: `import * as THREE from 'three';
import { makeVegAtlas } from '@vibe/engine/world';
const leaves = new Image(); leaves.src = ${B} + 'atlanta/trees/leaf-cards.webp'; await leaves.decode();
const atlas = makeVegAtlas(1, leaves);
const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: atlas.texture, transparent: true }));
scene.add(sheet);`,
    preview: { mode: 'flat', studio: false },
  },
  {
    id: 'miami-plants', name: 'South Florida plant sheet (Blender)', category: 'texture', usedBy: ['miami-drive'], files: ['samples/public/miami/plants/sheet.webp'],
    credit: { file: 'samples/public/miami/CREDITS.md', row: '`plants/sheet.webp`', author: 'the repository', licence: 'MIT (the repository licence)', source: 'made for this repository', url: 'https://github.com/BrandeisPatrick/web-engine' },
    tags: ['leaves', 'atlas', 'blender', 'trees', 'hedge', 'flowers', 'grass', 'bark', 'palm', 'miami'],
    facts: { size: '2048 x 2048', tiles: 'live oak, gumbo limbo, laurel fig, sea grape, royal poinciana, a cabbage palm\'s fan, a feather frond, hibiscus, bougainvillea, cocoplum hedge, fountain grass, four barks', bakedWith: 'python tools/blender/vegetation/plant_sheet.py -- --set miami' },
    description: 'South Florida\'s trees and shrubs modelled leaf by leaf in Blender and rendered from above. The whole vegetation atlas of buildTreeMeshes({ species: \'subtropical\', leaves, hero: true }) (SHEET_REGIONS in VegTextures.js); the game loads it with samples/shared/plant-sheet.js.',
    snippet: `import * as THREE from 'three';
const map = await new THREE.TextureLoader().loadAsync(${B} + 'miami/plants/sheet.webp'); map.colorSpace = THREE.SRGBColorSpace;
const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map, transparent: true }));
scene.add(sheet);`,
    preview: { mode: 'flat', studio: false },
  },
  {
    id: 'north-plants', name: 'Northern street plant sheet (Blender)', category: 'texture', usedBy: ['nyc-night', 'chicago-drive', 'starter-walk', 'starter-drive'], files: ['samples/public/nyc/plants/sheet.webp'],
    credit: { file: 'samples/public/nyc/CREDITS.md', row: '`plants/sheet.webp`', author: 'the repository', licence: 'MIT (the repository licence)', source: 'made for this repository', url: 'https://github.com/BrandeisPatrick/web-engine' },
    tags: ['leaves', 'atlas', 'blender', 'trees', 'hedge', 'flowers', 'grass', 'bark', 'plane', 'new york', 'chicago'],
    facts: { size: '2048 x 2048', tiles: 'honey locust, London plane, pin oak, linden, ginkgo, elm, hydrangea, salvia and coneflowers, privet hedge, feather reed grass, four barks', bakedWith: 'python tools/blender/vegetation/plant_sheet.py -- --set north' },
    description: 'The street trees and planting of Chicago and New York modelled leaf by leaf in Blender and rendered from above. The whole vegetation atlas of buildTreeMeshes({ species: \'north\', leaves, hero: true }) (SHEET_REGIONS in VegTextures.js); the game loads it with samples/shared/plant-sheet.js.',
    snippet: `import * as THREE from 'three';
const map = await new THREE.TextureLoader().loadAsync(${B} + 'nyc/plants/sheet.webp'); map.colorSpace = THREE.SRGBColorSpace;
const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map, transparent: true }));
scene.add(sheet);`,
    preview: { mode: 'flat', studio: false },
  },
  {
    id: 'atlanta-signs', name: 'City sign atlases (invented names)', category: 'sign', usedBy: ['atlanta-drive', 'nyc-night', 'chicago-drive', 'miami-drive'], files: [...['atlanta', 'nyc', 'chicago'].flatMap((c) => ['2048.webp', '2048-a.webp', '1024.webp', '1024-a.webp', 'json'].map((f) => `samples/public/${c}/signs/signs${f === 'json' ? '.json' : `-${f}`}`)), ...['signs-2048.ktx2', 'signs-1024.ktx2', 'signs.json'].map((f) => `samples/public/miami/signs/${f}`)],
    credit: { file: 'samples/public/atlanta/CREDITS.md', row: '`signs/`', author: 'the repository', licence: 'MIT (the repository licence)', source: 'made for this repository', url: 'https://github.com/BrandeisPatrick/web-engine' },
    tags: ['signs', 'lettering', 'logos', 'atlas', 'webp', 'ktx2', 'names', 'brands', 'neon', 'shop signs', 'atlanta', 'new york', 'chicago', 'miami'],
    facts: { size: '2048 x 2048 (desktop) and 1024 x 1024 (phones) per city: WebP colour (lossy, quality 0.8; Chicago 0.6) and alpha (lossless), sRGB, joined and mipmapped at load (Atlanta, New York, Chicago); KTX2 UASTC + Zstd, sRGB, alpha, mips (Miami, whose page loads the Basis transcoder)', cells: 'every brand\'s sign, band, blade flag and neon tubes, every place\'s crown and board of the city\'s names.json, indexed in signs.json', madeWith: 'node tools/sign-atlas.mjs --city <atlanta|nyc|chicago|miami>' },
    description: 'Each city\'s invented names and logos (docs/WORLD_STANDARD.md section 9) drawn at build time by tools/sign-atlas.mjs from samples/<city>/names.json and logos.js and the shared chains (samples/shared/brands/): each brand\'s logo, drawn for it (wordmarks, symbols, monograms, emblems, scripts, stacked lockups), on its sign shape (fascia band, lightbox, pylon with tenant panels or fuel prices, disc, blade, channel letters, banner, a fuel brand\'s canopy), a blade or disc brand\'s band and square blade panel, a neon brand\'s logo traced as tubes (and a neon blade brand\'s word in tubes, a letter a row), and each named place\'s crown (its logo as cut-out letters) and board. RGB is the sign by day, alpha its shape (a tube\'s cross-section in a neon cell); signs.json gives each cell\'s UVs (brand:, front:, flag:, neon:, neonv:, canopy:, crown:, board:), each brand\'s kind, shape, colours and shop, neon and ad flags, each place\'s map records and the tube letters\' spans. Signs.js (world) puts them on the shop fronts of the facade kit, the towers and the LED screens of the four cities (ENGINE.md "Signs").',
    snippet: `import * as THREE from 'three';
import { TextureSets } from '@vibe/engine/render';
import { loadSigns } from '@vibe/engine/world';
TextureSets.configure({ basisPath: ${B} + 'miami/basis/' }); // miami/'s atlas is KTX2
const { texture: map } = await loadSigns(${B} + 'atlanta/signs/', { renderer, tier: 'desktop' }); // or nyc/, chicago/, miami/
const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map, transparent: true }));
scene.add(sheet);`,
    preview: { mode: 'flat', studio: false },
  },
];

// ------------------------------------------------------------------------------------------------ engine: vehicles
const VEH = {
  sedan: ['Sedan', 'car'], hatchback: ['Hatchback', 'car'], suv: ['SUV', 'car'], pickup: ['Pickup truck', 'car'], minivan: ['Minivan', 'car'],
  police: ['Police SUV', 'police'], taxi: ['Taxi', 'taxi'], police_sedan: ['Police sedan', 'police'], boxtruck: ['Box truck', 'truck'], bus: ['City bus', 'bus'],
};
const HD = new Set(['sedan', 'hatchback', 'suv', 'pickup', 'minivan', 'police', 'taxi', 'police_sedan']);
const vehicleEntry = ([type, [name, palette]]) => ({
  id: `engine-vehicle-${type}`, name, category: 'vehicle', module: 'src/world/Vehicles.js', export: 'makeVehicleGeometry',
  usedBy: type === 'police_sedan' ? [] : ['nyc-night', 'miami-drive'], via: type === 'police_sedan' ? null : 'MapWorld',
  tags: ['car', 'traffic', 'procedural', 'lod', type, palette],
  facts: { lods: HD.has(type) ? "0, 1, 'mid', 'hd' (two draw groups: body, glass)" : "0, 1 ('hd' returns the LOD 0 build)", paint: `pickVehicleColor palette '${palette}'` },
  description: `${name} built in code by the engine (src/world/Vehicles.js). Faces -Z like VehicleController, with its origin on the ground between the axles, so it goes on a controller's body with no flip or offset; ${VEHICLE_SPECS[type].L} x ${VEHICLE_SPECS[type].W} x ${VEHICLE_SPECS[type].H} m long x wide x high (VEHICLE_SPECS.${type}, wheelbase ${VEHICLE_SPECS[type].WB} m)${HD.has(type) ? '; for wheels that roll and steer, makeVehicleParts gives body, glass and wheels apart' : ''}. MapWorld's traffic and parked cars use it${type === 'police_sedan' ? ' (this type is not in the traffic mix: TrafficSim leaves it out)' : ''}; samples/dev/vehicles.html shows every type. Paint comes from the instance colour; the lamps glow with the material's userData.u.uDark uniform (0 day .. 1 night, set in the snippet).`,
  snippet: HD.has(type) ? `import * as THREE from 'three';
import { makeVehicleGeometry, createVehicleMaterial, pickVehicleColor } from '@vibe/engine/world';
const geometry = makeVehicleGeometry('${type}', { lod: 'hd' });          // shared and cached: do not modify
const body = createVehicleMaterial({ hd: true, brake: false }), glass = createVehicleMaterial({ hd: true, glass: true, brake: false });
const car = new THREE.InstancedMesh(geometry, [body, glass], 1);
car.setMatrixAt(0, new THREE.Matrix4());
car.setColorAt(0, pickVehicleColor(Math.random, '${palette}', new THREE.Color()));
for (const m of [body, glass]) m.userData.u.uDark.value = 1;          // lamps on: 0 day .. 1 night
scene.add(car);` : `import * as THREE from 'three';
import { makeVehicleGeometry, createVehicleMaterial, pickVehicleColor } from '@vibe/engine/world';
const geometry = makeVehicleGeometry('${type}', { lod: 0 });
const material = createVehicleMaterial({ brake: false });
material.userData.u.uDark.value = 1;                                     // lamps on: 0 day .. 1 night
const car = new THREE.InstancedMesh(geometry, material, 1);
car.setMatrixAt(0, new THREE.Matrix4());
car.setColorAt(0, pickVehicleColor(Math.random, '${palette}', new THREE.Color()));
scene.add(car);`,
  preview: { az: 140, el: 16, seedRandom: true },
});

// ------------------------------------------------------------------------------------------------ engine: furniture
const FURN = {
  cobra: ['Cobra-head street light', 'street light', '9 m arterial cobra head; the arm points along +X'],
  cobraRes: ['Residential street light', 'street light', '7.6 m residential cobra head'],
  pathOfGold: ['Path of Gold lamp', 'street light', 'ornate trident lamp post with gold lanterns'],
  doubleGlobe: ['Double-globe promenade lamp', 'street light', 'twin-globe lamp; the crossarm runs along the kerb'],
  acorn: ['Acorn lamp', 'street light', 'plaza lamp post'],
  mastPole: ['Signal mast pole', 'traffic signal', '7 m pole for a mast arm'],
  mastArm: ['Signal mast arm', 'traffic signal', 'unit length along +X: scale X to the span'],
  pedPole: ['Signal pedestal pole', 'traffic signal', '4.6 m pole'],
  sigHead: ['Traffic signal head', 'traffic signal', 'three-section head with visors, facing -Z'],
  pedHead: ['Pedestrian signal head', 'traffic signal', 'walk / don\'t walk head with push button'],
  signPost: ['Sign post', 'sign', 'unit height: scale Y'],
  hydrant: ['Fire hydrant', 'street item', ''],
  bollard: ['Bollard', 'street item', ''],
  trashCan: ['Trash can', 'street item', 'green or black by instance colour'],
  bench: ['Bench', 'street item', ''],
  bikeRack: ['Bike rack', 'street item', ''],
  newsBox: ['Newspaper box', 'street item', ''],
  mailbox: ['Mailbox', 'street item', 'neutral dark paint, no marks'],
  meter: ['Parking meter', 'street item', ''],
  shelter: ['Bus shelter', 'street item', 'frame only; the glass is makeShelterGlassGeometry + createShelterGlassMaterial'],
  utilityPole: ['Utility pole', 'street item', 'wire attachment points in FURNITURE_META'],
  utilityPoleTx: ['Utility pole with transformer', 'street item', ''],
  aframe: ['A-frame sandwich board', 'frontage', ''],
  cafeSet: ['Cafe table and chairs', 'frontage', ''],
  pot: ['Shrub pot', 'frontage', ''],
  planter: ['Planter', 'frontage', ''],
};
// what the source header (src/world/Furniture.js) says about each frame; checked against the geometry's bounds
const FURN_FRAME = {
  cobra: 'the arm reaches along +X from the pole', cobraRes: 'the arm reaches along +X from the pole',
  doubleGlobe: 'the crossarm runs along X', mastArm: 'unit length along +X from the origin', signPost: 'unit height',
  sigHead: 'faces -Z', pedHead: 'faces -Z, the head 1 to 3 m up on the pole side',
  bench: 'the seat faces -Z', shelter: 'open side towards -Z', meter: 'the front faces -Z', newsBox: 'the front faces -Z',
  mailbox: 'the front faces -Z', utilityPole: 'the crossarm runs along X', utilityPoleTx: 'the crossarm runs along X',
};
const GLOWS = new Set(['cobra', 'cobraRes', 'pathOfGold', 'doubleGlobe', 'acorn', 'meter', 'shelter']); // parts with night emission
const furnitureSize = (type) => {
  const g = makeFurnitureGeometry(type);
  if (!g.boundingBox) g.computeBoundingBox();
  const s = g.boundingBox.getSize(new THREE.Vector3());
  return [s.x, s.y, s.z].map((v) => (v < 1 ? v.toFixed(2) : v.toFixed(1))).join(' x ');
};
const furnitureEntry = ([type, [name, group, note]]) => ({
  id: `engine-furniture-${type}`, name, category: type === 'signPost' ? 'sign' : 'prop', module: 'src/world/Furniture.js', export: 'makeFurnitureGeometry',
  usedBy: ['nyc-night', 'miami-drive'], via: 'MapWorld',
  tags: ['street furniture', group, 'procedural', type],
  facts: { type, origin: 'on the ground' },
  description: `${name} built in code by the engine (src/world/Furniture.js)${note ? `: ${note}` : ''}. ${type === 'sigHead' ? 'Origin at the hanger, the head hangs below it' : type === 'mastArm' ? 'Origin at one end of the arm (x = 0), on its axis' : 'Origin on the ground (pavement top)'}, +Y up${FURN_FRAME[type] ? `, ${FURN_FRAME[type]}` : ''}; ${furnitureSize(type)} m along X x Y x Z. MapWorld's Props places street furniture along the map's roads; one cached geometry per type, vertex coloured, painted parts take the instance colour${GLOWS.has(type) ? "; lamp heads and screens glow with the material's userData.u.uNight uniform (0 day .. 1 night, set in the snippet)" : ''}.`,
  snippet: `import * as THREE from 'three';
import { makeFurnitureGeometry, createFurnitureMaterial } from '@vibe/engine/world';
const geometry = makeFurnitureGeometry('${type}');                       // cached: shared by every caller
const item = new THREE.InstancedMesh(geometry, createFurnitureMaterial(), 1);
item.setMatrixAt(0, new THREE.Matrix4());
item.setColorAt(0, new THREE.Color(${type === 'trashCan' ? '0x2f5d3a' : type === 'bench' ? '0x2e4a35' : '0xffffff'}));       // paint of the painted parts${GLOWS.has(type) ? `
item.material.userData.u.uNight.value = 1;                               // ${/^(meter|shelter)$/.test(type) ? 'screen' : 'lamp head'} on: 0 day .. 1 night` : ''}
scene.add(item);`,
  preview: { az: type === 'cobra' || type === 'cobraRes' || type === 'mastArm' ? 20 : type === 'sigHead' || type === 'pedHead' ? 215 : 35, el: 14 },
});

// ------------------------------------------------------------------------------------------------ engine: others
const SPECIES_NAMES = { planeA: 'London plane tree', planeB: 'London plane tree (variant)', round: 'Round-crowned tree', oak: 'Coast live oak', palm: 'Canary date palm', cypress: 'Monterey cypress', pine: 'Pine' };
const treeEntry = ([sp, name]) => ({
  id: `engine-tree-${sp}`, name, category: 'vegetation', module: 'src/world/Vegetation.js', export: 'buildTreeMeshes',
  usedBy: ['nyc-night', 'miami-drive'], via: 'MapWorld',
  tags: ['tree', 'procedural', 'wind', 'impostor', sp],
  facts: { species: sp, lod: 'instanced mesh near, baked billboard impostors far (150-185 m cross-fade)' },
  description: `${name} built in code by the engine (src/world/VegModels.js), with wind sway and a baked impostor for distance. MapWorld plants street, park and OSM trees with buildTreeMeshes; a mix override picks the species.`,
  snippet: `import { buildTreeMeshes } from '@vibe/engine/world';
const trees = buildTreeMeshes([{ x: 0, z: 0, s: 1, hue: 0.5, kind: 'park', ctx: { park: 'park' } }], { mix: { park: [['${sp}', 1]] } });
scene.add(trees.group);
// every frame: trees.update(dt, camera.position, 0, t);`,
  preview: { frames: 4, az: 30, el: 10, zoom: 1.05 },
});

const BOATS = [
  ['ferryGeometry', 'Bay ferry', '42 m two-deck ferry with nav lights', 'ferryGeometry()'],
  ['shipGeometry', 'Container ship', '210 m ship with stacked containers', 'shipGeometry()'],
  ['sailboatGeometry', 'Sailboat', '11 m sloop; sailboatGeometry(colour, false) furls the main', 'sailboatGeometry()'],
  ['fishingBoatGeometry', 'Fishing boat', '14 m', 'fishingBoatGeometry()'],
  ['launchGeometry', 'Motor launch', '9 m', 'launchGeometry()'],
];
const boatEntry = ([fn, name, note, call]) => ({
  id: `engine-boat-${fn.replace('Geometry', '')}`, name, category: 'boat', module: 'src/world/Boats.js', export: fn,
  usedBy: [], tags: ['boat', 'ship', 'procedural', 'water'],
  facts: { note },
  description: `${name} built in code by the engine (src/world/Boats.js): ${note}. Bow towards -Z. MapWorld moves ferries, the ship and sailboats along routes and moors small boats at piers when a map defines them; neither city demo does, so no demo shows it today.`,
  snippet: `import * as THREE from 'three';
import { ${fn}, createBoatMaterial } from '@vibe/engine/world';
const boat = new THREE.Mesh(${call}, createBoatMaterial());
scene.add(boat);`,
  preview: { az: 130, el: 14 },
});

const SKY = { dawn: 7.25, morning: 9.5, noon: 13, afternoon: 15.5, golden: 17.55, sunset: 18.45, dusk: 18.95, night: 22 };
const skyEntry = ([preset, hours]) => ({
  id: `engine-sky-${preset}`, name: `Sky: ${preset}`, category: 'sky', module: 'src/render/Atmosphere.js', export: 'Atmosphere',
  usedBy: ['nyc-night', 'miami-drive'], via: null,
  tags: ['sky', 'time of day', 'sun', 'clouds', 'fog', preset],
  facts: { hours, preset },
  description: `The engine's physical sky at the '${preset}' preset (${hours} h): sun and moon, procedural clouds, stars, fog, hemisphere light, cascaded sun shadows and an environment map from the sky. Every demo runs an Atmosphere (the city demos through MapWorld, with their own sun model and looks).`,
  snippet: `import { Atmosphere } from '@vibe/engine/render';
const atmo = new Atmosphere({ scene, renderer, camera, timeOfDay: '${preset}' });
// every frame: atmo.update(camera.position, dt);`,
  preview: { mode: 'sky', result: 'atmo', frames: 6 },
});

const PROC_TEX = [
  ['makeAsphaltTexture', 'Asphalt (procedural)', 'asphalt with aggregate, patches and cracks; 1024 px, an 8 m tile'],
  ['makePavingTexture', 'Paving (procedural)', 'concrete paving; 512 px'],
  ['makeGroundTexture', 'Ground (procedural)', 'urban ground; 1024 px'],
  ['makeGrassTexture', 'Grass (procedural)', 'grass; 512 px'],
  ['makeWaterNormalTexture', 'Water normal map (procedural)', 'tileable ripple normal map; 512 px'],
];
const procTexEntry = ([fn, name, note]) => ({
  id: `engine-tex-${fn.replace(/^make|Texture$/g, '').toLowerCase()}`, name, category: 'texture', module: 'src/render/TextureSets.js', export: fn,
  usedBy: ['nyc-night', 'miami-drive'], via: 'MapWorld',
  tags: ['procedural', 'canvas', 'tileable', 'fallback'],
  facts: { note },
  description: `Tileable canvas texture painted in code (${note}). MapWorld uses the painters where no photo set is configured.`,
  snippet: `import * as THREE from 'three';
import { ${fn} } from '@vibe/engine/render';
const map = ${fn}(renderer);
map.repeat.set(2, 2);
const tile = new THREE.Mesh(new THREE.PlaneGeometry(3, 2), new THREE.MeshBasicMaterial({ map }));
scene.add(tile);`,
  preview: { mode: 'flat', studio: false },
});

// Reusable pieces from Peachtree Street. Each snippet calls the same builder as the streets in the game.
const peachtree = [
  ['lyric', 'Lyric Cinema', 'building', 'theatre', '', 'Cinema frontage with a two-sided blade sign, a marquee with a changeable letter board, a ticket booth, brass doors and two illustrated film bills.'],
  ['rondelle', 'Rondelle Hotel entrance', 'building', 'rondelle', '', 'Five entrance bays with a deep canopy, inset lighting, decorative flags, a valet stand and a baggage cart. Fits the base of the round hotel.'],
  ['whitlock', 'Whitlock tower entrance', 'building', 'whitlock', '', 'A lobby with an illuminated reception counter, display galleries and a metal entrance canopy. Fits the tower’s lower floors.'],
  ['bookstore', 'Folio & Fern bookshop', 'building', 'shop', "13.2, 'FOLIO & FERN', 'book', 0x255f5b", 'Bookshop frontage with shelves, window displays, a striped awning and a projecting shop sign.'],
  ['coffee', 'Porchlight Coffee', 'building', 'shop', "13.2, 'PORCHLIGHT', 'coffee', 0x1b2f52", 'Coffee house with counters, a modelled espresso machine, stacked cups, lighting and striped awnings.'],
  ['bakery', 'Glazeworks bakery', 'building', 'shop', "12.5, 'GLAZEWORKS', 'donut', 0xcdb4e6", 'Pastel doughnut shop with glazed display cases and a matching overhead sign.'],
  ['taproom', 'Hopvine taproom', 'building', 'shop', "13.2, 'HOPVINE', 'tap', 0x242520", 'A dark shopfront with a back bar, bottles, taps and illuminated trim.'],
  ['creamery', 'Scoop Street ice cream shop', 'building', 'shop', "13.2, 'SCOOP STREET', 'scoop', 0xf6a5c0", 'Pink shopfront with ice cream cases, menu boards and a central glazed entrance.'],
  ['parking', 'Center Parking gate', 'building', 'gatehouse', '', 'Closed shutter, illuminated sign, ticket machine and striped guards. Place against a garage wall.'],
  ['fountain', 'Woodruff Park fountain', 'water', 'fountain', '', 'Tiered stone and bronze fountain with curved water jets, a stepped basin and moving highlights.', 34, 23],
  ['bike', 'City bicycle and stand', 'prop', 'bicycle', '1', 'A bicycle locked to a street stand, with spoked wheels, guards, brake cables, a saddle and a wire basket. Pass 0 for the red diamond frame.', 23, 12],
  ['papers', 'Newspaper dispenser', 'prop', 'dispenser', '0', 'Coin slot, handle and illustrated newspaper behind glass. Select edition and case colour with 0, 1 or 2.'],
  ['books', 'Sidewalk book cart', 'prop', 'bookCart', '', 'Freestanding book display for a shop entrance.'],
  ['patio', 'Café patio set', 'prop', 'patio', 'true', 'Outdoor table, two chairs, drinkware and a ribbed parasol. Pass false to omit the parasol.', 33, 15],
  ['menu', 'Café sandwich board', 'sign', 'sandwichBoard', '', 'Freestanding hinged café menu.'],
  ['meter', 'Parking meter', 'prop', 'meter', '', 'Street meter with a coin slot, status lamps, a lit screen and a printed reverse.'],
  ['grate', 'Tree grate and guard', 'prop', 'treeGuard', '', 'Raised square guard and radial grating for a pavement tree. Centre it on the trunk.', 31, 26],
  ['bench', 'Park bench', 'prop', 'bench', '', 'Freestanding slatted park seat with metal supports.'],
  ['flower-box', 'Flower box', 'vegetation', 'flowerBox', '2.15', 'A trough of individually folded leaves and flowers. The second argument is the length in metres.', 28, 23],
  ['pier', 'Park entrance lantern', 'prop', 'lampPier', '', 'A lantern on a masonry pier for a path or a park gate.'],
  ['park', 'Woodruff Park nameplate', 'sign', 'nameplate', '', 'Framed, lettered stone park sign for the main entrance.'],
  ['notice', 'Park noticeboard', 'sign', 'notice', '', 'A walking map and a poster for a park concert in a freestanding case.'],
].map(([id, name, category, fn, args, description, az = 19, el = 9]) => ({
  id: 'peachtree-' + id, name, category, module: 'samples/shared/street-pieces.js', export: fn,
  usedBy: ['atlanta-drive'], tags: ['peachtree street', 'atlanta', 'street', 'procedural', id],
  facts: { units: 'metres', axes: '+Y up, +Z facing the viewer', levels: 'three additive layers', textures: 'generated in the browser' },
  description: description + ' Use one kit for all the pieces in a scene. The first placement of a name builds its geometry. Later placements with that name share it. Pass { desktop: false } to makeStreetKit for phone detail.',
  snippet: `import { makeStreetKit, ${fn} } from '../shared/street-pieces.js';
const kit = makeStreetKit();
kit.put('${id}', 0, 0, 0, 0, ${args ? `b => ${fn}(b, ${args})` : fn});
scene.add(kit.build());
// every frame: kit.update(null, 0.28, dt);`,
  preview: { az, el, result: 'kit', export: 'street' },
}));

const plans = new URL('../samples/shared/architecture/plans.json', import.meta.url);
const { houses, halls } = JSON.parse(readFileSync(plans, 'utf8'));
const atlantaArchitecture = [...houses, ...halls].map(({ id, name, w, d, description }) => ({
  id: 'atlanta-' + id, name, category: 'building',
  module: 'samples/shared/architecture/kit.js', export: 'makeAtlantaKit',
  tags: ['atlanta architecture', 'atlanta', id, halls.some(h => h.id === id) ? 'emory campus' : 'atlanta house'],
  // MapWorld calls the model on each lot. The snippet builds one in isolation.
  usedBy: ['atlanta-drive'], via: 'MapWorld',
  facts: { units: 'metres', footprint: w + ' × ' + d + ' m', axes: '+Y up, +Z facing the street', levels: 'shell and local detail' },
  description: description + ' Use one kit for the whole street. Change the seed for another finish, light for phone detail, or detail to keep only the outer shell.',
  snippet: `import { makeAtlantaKit } from '../shared/architecture/kit.js';
const kit = await makeAtlantaKit(renderer);
const building = kit.model('${id}');
scene.add(building);`,
  preview: { result: 'building', az: 23, el: 13, zoom: 1.1, orbitFit: true },
}));

// The roadside stores: walls from the architecture kit, signs and fittings from the store kit, in one frame.
const roadsideStores = [
  ['fuel-lodestar', 'Lodestar gas station', 'fuel-6', 'lodestar', 'Six dispensers on three islands under a navy canopy with a teal light band, a price sign on two legs and a convenience store behind.', '46 × 39 m'],
  ['fuel-amberway', 'Amberway gas station', 'fuel-4', 'amberway', 'Four dispensers on two islands under a black and amber canopy, a price sign and a small convenience store.', '36 × 39 m'],
  ['fuel-trailhead', 'Trailhead gas station', 'fuel-4', 'trailhead', 'Four dispensers on two islands under a dark green and orange canopy, a price sign and a small convenience store.', '36 × 39 m'],
  ['coffee-drive', 'Pine Kettle coffee house', 'coffee', '', 'Gabled drive-through coffee house in timber and dark green, with a patio, a menu board, a pick-up window and a clearance bar.', '40 × 33 m'],
  ['burger-drive', 'Smashline burger drive-through', 'burger', '', 'Flat-roofed burger stand with an amber corner blade, a red eyebrow, a patio and a drive-through lane.', '40 × 35 m'],
  ['pharmacy', 'Sagebrook pharmacy', 'pharmacy', '', 'Corner pharmacy with a square entrance tower, a brick base and a covered drive-up window.', '50 × 45 m'],
  ['grocery', 'Sweetgum grocery strip', 'grocery', '', 'Grocery with a gabled brick entrance, produce stands and striped awnings, joined to an arcade of four small shops behind a car park.', '94 × 77 m'],
  ['discount-store', 'Merriday discount store', 'bigbox', '', 'Wide discount store with a tall red entrance frame, red spheres along the walk, cart returns and a car park with five aisles.', '106 × 99 m'],
].map(([id, name, plan, brand, description, footprint]) => ({
  id: 'atlanta-' + id, name, category: 'building', module: 'samples/shared/street-pieces.js', export: 'roadside',
  usedBy: ['atlanta-drive'], tags: ['roadside store', 'atlanta', 'commercial', 'car park', 'procedural', plan],
  facts: { units: 'metres', footprint, axes: '+Y up, +Z to the road, origin on the back edge of the walk', levels: 'three additive layers and two for the walls', textures: 'generated in the browser' },
  description: description + ' roadside() draws the signs, canopies and fittings, site() of the architecture kit the walls, and forecourt() stands in for the paving that the city lays.',
  snippet: `import * as THREE from 'three';
import { makeAtlantaKit } from '../shared/architecture/kit.js';
import { makeStoreKit, roadside, forecourt } from '../shared/street-pieces.js';
const walls = await makeAtlantaKit(renderer);
const kit = makeStoreKit();
kit.put('ground', 0, 0, 0, 0, b => forecourt(b, '${plan}'));
kit.put('${plan}', 0, 0, 0, 0, b => roadside(b, '${plan}'${brand && `, '${brand}'`}));
const store = new THREE.Group();
store.add(walls.site('${plan}'), kit.build());
scene.add(store);`,
  preview: { result: 'store', az: 24, el: 15, zoom: 1.35, orbitFit: true },
}));

export const CODE_ENTRIES = [
  ...atlantaArchitecture,
  ...roadsideStores,
  ...peachtree,
  ...Object.entries(VEH).map(vehicleEntry),
  {
    id: 'engine-car-visual', name: 'Drivable car (createCarVisual)', category: 'vehicle', module: 'src/world/CarVisual.js', export: 'createCarVisual',
    usedBy: ['nyc-night'], tags: ['car', 'drivable', 'hd', 'wheels', 'lamps', 'procedural', 'player'],
    facts: { types: "VEHICLE_HD_TYPES (sedan, hatchback, suv, pickup, minivan, police, taxi, police_sedan)", physics: 'visual.spec = ROAD_CAR_SPEC resized to the body' },
    description: 'A drivable HD car in one call: makeVehicleParts body, glass, interior and four wheels that roll, steer and ride the suspension of a VehicleController built from visual.spec (ROAD_CAR_SPEC resized to the body, so the wheels sit where the physics has them), brake / reverse / head lamps and a soft contact shadow. Faces -Z; the origin is on the ground at the middle of the body length, the controller\'s reference point. Call visual.update(dt, car, { darkness }) each frame after placing visual.root on the car\'s pose. The starter-drive page drives one.',
    snippet: `import * as THREE from 'three';
import { createCarVisual } from '@vibe/engine/world';
import { VehicleController } from '@vibe/engine/physics';
const visual = createCarVisual('hatchback', { color: 0x9e1416 });
scene.add(visual.root);
const car = new VehicleController(visual.spec);
visual.update(0, car, { darkness: 0 });`,
    preview: { az: 140, el: 16 },
  },
  {
    id: 'engine-country-road', name: 'Country road (countryRoad)', category: 'road', module: 'src/world/Scenery.js', export: 'countryRoad',
    usedBy: [], tags: ['road', 'lay-by', 'lane lines', 'verge', 'fence', 'utility poles', 'trees', 'procedural', 'starter'],
    description: 'A quiet two-lane road along -Z to start a driving game on, in one call: the asphalt with a lay-by, lane and edge lines, gravel verges, a timber fence, utility poles with wires, a side track with a name sign, trees and a tree line, built from the engine\'s furniture, vegetation and PartBuilder. Static colliders go into a PhysicsWorld when one is given. Call place.update(dt, cameraPos, darkness) each frame (tree wind, the near / far tree split); place.paths feed groundCover, place.surfaces the road texture. starter-drive drives on it.',
    snippet: `import { countryRoad } from '@vibe/engine/world';
const place = countryRoad({ from: 20, to: -140 });
for (const s of place.surfaces) s.mesh.material.color.set(0x34363a); // untextured asphalt (starter-drive puts a texture set on place.surfaces)
scene.add(place.group);
// every frame: place.update(dt, camera.position, 0);`,
    preview: { frames: 4, target: [0, 0, -30], az: 30, el: 22, dist: 60 },
  },
  {
    id: 'engine-park-corner', name: 'Park corner (parkCorner)', category: 'environment', module: 'src/world/Scenery.js', export: 'parkCorner',
    usedBy: [], tags: ['park', 'gravel path', 'bench', 'fence', 'boulders', 'trees', 'procedural', 'starter'],
    description: 'A small park corner to start a walking game in, in one call: a gravel path past a lamp, a bench under it, a fence run, boulders, trees and a tree line. Static colliders (bench, fence, boulders, near trunks) go into a PhysicsWorld when one is given. Call place.update(dt, cameraPos, darkness) each frame; place.paths feed groundCover({ paths }) for the path and the grass patches on your ground. starter-walk is set in one.',
    snippet: `import { parkCorner } from '@vibe/engine/world';
const place = parkCorner({ lamp: [3, -6] });
scene.add(place.group);
// every frame: place.update(dt, camera.position, 0);`,
    preview: { frames: 4, target: [2, 0.4, -6], az: 35, el: 22, dist: 16 },
  },
  ...Object.entries(FURN).map(furnitureEntry),
  ...Object.entries(SPECIES_NAMES).map(treeEntry),
  ...BOATS.map(boatEntry),
  ...Object.entries(SKY).map(skyEntry),
  ...PROC_TEX.map(procTexEntry),
  {
    id: 'engine-water', name: 'Water surface', category: 'water', module: 'src/world/Water.js', export: 'createWaterMaterial',
    usedBy: ['nyc-night', 'miami-drive'], via: 'MapWorld',
    tags: ['water', 'waves', 'gerstner', 'foam', 'reflection', 'refraction'],
    description: 'The engine\'s water: Gerstner swell (CPU and GPU agree, so boats can float), procedural normal and noise maps, shore foam from a distance field, optional refraction. pond: true is the calm open-water version used here; MapWorld passes its own shore field.',
    snippet: `import { Atmosphere } from '@vibe/engine/render';
import { Water, createWaterMaterial, makeWaterNormalMap, makeNoiseTexture } from '@vibe/engine/world';
const atmo = new Atmosphere({ scene, renderer, camera, timeOfDay: 'golden' });   // sky, sun and the environment it reflects
const material = createWaterMaterial({ normalMap: makeWaterNormalMap(renderer, 512), noiseMap: makeNoiseTexture(renderer, 256), pond: true });
const water = new Water({ material, level: 0 });
scene.add(water.build());
// every frame: atmo.update(camera.position, dt); water.update(t, 0);`,
    preview: { mode: 'sky', frames: 6, look: [0, -0.18, -1] },
  },
  {
    id: 'engine-street-signs', name: 'Street sign atlas', category: 'sign', module: 'src/world/Furniture.js', export: 'buildSignAtlas',
    usedBy: ['nyc-night', 'miami-drive'], via: 'MapWorld',
    tags: ['signs', 'atlas', 'street names', 'stop', 'speed limit', 'posters', 'canvas'],
    facts: { size: '2048 x 2048 canvas', icons: 'stop, all-way, speed 25 / 30, no parking, street cleaning, one way, bus, back, manhole, drain, 6 posters; green street-name blades per road name' },
    description: 'Canvas atlas of US street signs and street-name blades, painted in code. MapWorld\'s Props mounts them on sign posts, signal masts and decals (createPanelMaterial with per-instance atlas rectangles).',
    snippet: `import * as THREE from 'three';
import { buildSignAtlas } from '@vibe/engine/world';
const atlas = buildSignAtlas(['Main Street', 'Ocean Drive']);
const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: atlas.texture, transparent: true }));
scene.add(sheet);`,
    preview: { mode: 'flat', studio: false },
  },
  {
    id: 'engine-cloud-texture', name: 'Cloud noise atlas', category: 'texture', module: 'src/render/skyTextures.js', export: 'makeCloudTexture',
    usedBy: ['nyc-night', 'miami-drive'], via: 'Atmosphere',
    tags: ['clouds', 'noise', 'sky', 'procedural'],
    description: 'RGBA cloud noise (cumulus, cirrus, detail) the Atmosphere\'s sky draws its drifting clouds from.',
    snippet: `import * as THREE from 'three';
import { makeCloudTexture } from '@vibe/engine/render';
const clouds = makeCloudTexture(512);
const sheet = new THREE.Mesh(new THREE.PlaneGeometry(3, 2), new THREE.MeshBasicMaterial({ map: clouds.texture }));
scene.add(sheet);`,
    preview: { mode: 'flat', studio: false },
  },
  {
    id: 'engine-vegetation-atlas', name: 'Vegetation atlas', category: 'texture', module: 'src/world/VegTextures.js', export: 'makeVegAtlas',
    usedBy: ['nyc-night', 'miami-drive'], via: 'MapWorld',
    tags: ['leaves', 'bark', 'atlas', 'procedural', 'trees'],
    facts: { size: '2048 x 2048', regions: 'plane, small, cypress, pine, shrub, grass, frond, barkPlane, barkDark, barkPalm' },
    description: 'Leaf, frond, grass and bark atlas painted in code; every engine tree and its impostor samples it.',
    snippet: `import * as THREE from 'three';
import { makeVegAtlas } from '@vibe/engine/world';
const atlas = makeVegAtlas(1);
const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: atlas.texture, transparent: true }));
scene.add(sheet);`,
    preview: { mode: 'flat', studio: false },
  },
  {
    id: 'engine-city-ambience', name: 'City ambience', category: 'sound', module: 'src/audio/Ambience.js', export: 'CityAmbience',
    usedBy: [], tags: ['ambience', 'wind', 'city hum', 'traffic', 'gulls', 'synth'],
    description: 'Synthesised city ambience: wind with gusts, distant city hum and traffic swell (quieter at night), gull calls near water. No demo uses it today. Needs a user gesture before the AudioContext runs.',
    snippet: `import { AudioBus, CityAmbience } from '@vibe/engine/audio';
const bus = new AudioBus({ volume: 0.8 });
bus.unlockOnGesture();                      // audio starts on the first click / key
const ambience = new CityAmbience(bus, { level: 1, gulls: true });
ambience.setEnvironment({ nearWater: 1, darkness: 0.2 });
// every frame: ambience.update(dt, { speedN: 0, altitude: 0 });`,
    preview: { mode: 'card', label: 'Sound', note: 'Synthesised in code' },
  },
  {
    id: 'engine-vehicle-audio', name: 'Electric vehicle sound', category: 'sound', module: 'src/audio/VehicleAudio.js', export: 'VehicleAudio',
    usedBy: [], tags: ['vehicle', 'engine', 'ev', 'motor whine', 'tyres', 'wind', 'synth'],
    description: 'Synthesised vehicle sound: EV motor whine, inverter whistle, thruster roar, tyre slip, wind and impact thumps, plus a city ambience bed. No demo uses it today (the Miami drive has its own CarAudio).',
    snippet: `import { VehicleAudio } from '@vibe/engine/audio';
const audio = new VehicleAudio({ volume: 0.7, topSpeed: 200 });
addEventListener('pointerdown', () => audio.start(), { once: true });   // needs a user gesture
// every frame: audio.update(dt, { speedKmh: 60, rpmLike: 0.4, thrust: 0.5, grounded: true, wheelSlip: 0 });`,
    preview: { mode: 'card', label: 'Sound', note: 'Synthesised in code' },
  },
  {
    id: 'engine-facade-windows', name: 'Facade window styles', category: 'texture', module: 'src/world/FacadeTextures.js', export: 'makeFacadeTextures',
    usedBy: ['nyc-night', 'miami-drive'], via: 'MapWorld',
    tags: ['facade', 'windows', 'buildings', 'texture array', 'procedural'],
    facts: { layers: 'PUNCHED, PAIR, CLASSIC, RIBBON, VERTICAL, INDUSTRIAL, GARAGE, MODERN_RES, STOREFRONT, VICTORIAN, OFFICE_MODERN, SMALL' },
    description: 'Twelve window styles painted in code into texture arrays (albedo and data); the engine\'s building facades pick one per building style. Shown here: the albedo layers side by side.',
    snippet: `import * as THREE from 'three';
import { makeFacadeTextures } from '@vibe/engine/world';
const facade = makeFacadeTextures(renderer);       // { albedo, data: DataArrayTextures, layers }
// facade.albedo feeds createFacadeMaterials(facade, pbr); it is an array texture, so a plain material cannot show it`,
    preview: { mode: 'card', label: 'Texture array', note: 'Used through createFacadeMaterials' },
  },
];

// ------------------------------------------------------------------------------------------------ Miami drive
CODE_ENTRIES.push(
  {
    id: 'miami-sedan', name: 'Corsa Vela sedan', category: 'vehicle', module: 'samples/miami-drive/car-model.js', export: 'buildCarModel', usedBy: ['miami-drive'],
    tags: ['car', 'sdf', 'procedural', 'hero', 'lod', '90s'],
    facts: { lods: "'high' (SDF voxel 1.7 cm), 'low' (3.5 cm)", size: '4.86 x 1.80 x 1.40 m' },
    description: 'An early-90s three-box sedan meshed in code from a signed distance field, with one shader that draws glass, lamps, grille, plate and panel gaps. The Miami drive\'s hero car on phones (and with ?car=sedan). Lamps are uniforms: model.lamps.uHead.value = 1.',
    snippet: `import { buildCarModel } from '../miami-drive/car-model.js';
const car = buildCarModel({ lod: 'high', paint: 0x5c0c18 });
scene.add(car.root);
for (const w of car.wheels) scene.add(w.root);   // the wheels are not children of root`,
    preview: { result: 'car', az: 140, el: 14 },
  },
  {
    id: 'miami-near-palms', name: 'Coconut palm (detailed)', category: 'vegetation', module: 'samples/miami-drive/palm.js', export: 'buildNearPalms', usedBy: ['miami-drive'],
    tags: ['palm', 'tree', 'tropical', 'wind', 'procedural'],
    description: 'Detailed coconut palms (ringed trunk, two crown variants with dead fronds and coconuts, wind) built in code for the Miami drive\'s beach, instanced per 60 m chunk; they dither in near the camera.',
    snippet: `import { buildNearPalms } from '../miami-drive/palm.js';
const palms = buildNearPalms([{ x: 0, y: 0, z: 0, h: 9, yaw: 0.4, lean: 0.12, leanDir: 1 }], { near: 400 });
scene.add(palms.group);
// every frame: palms.update(camera, dt);`,
    preview: { frames: 4, az: 30, el: 8 },
  },
  {
    id: 'miami-dune-road', name: 'Dune road', category: 'road', module: 'samples/miami-drive/dune-road.js', export: 'buildDuneRoad', usedBy: ['miami-drive'],
    tags: ['road', 'asphalt', 'lane markings', 'stones', 'grass', 'procedural'],
    description: 'The Miami drive\'s beach road built in code: a worn two-lane asphalt corridor with a double yellow line, patches, cracks and wheel tracks, plus scattered stones, rocks, scrub and grass tufts. Rows give its centre line; sandHeight its ground.',
    snippet: `import { buildDuneRoad } from '../miami-drive/dune-road.js';
const rows = Array.from({ length: 181 }, (_, i) => ({ z: -180 + 2 * i, x0: 0 }));
const road = buildDuneRoad({ rows, sandHeight: () => 0, lod: 'high' });
scene.add(road.group);`,
    preview: { target: [0, 0, 0], az: 25, el: 16, zoom: 3.2 },
  },
  {
    id: 'miami-dusk-sky', name: 'Dusk sky with cumulus', category: 'sky', module: 'samples/miami-drive/sky.js', export: 'DuskSky', usedBy: ['miami-drive'],
    tags: ['sky', 'dusk', 'clouds', 'procedural'],
    description: 'The Miami drive\'s dusk sky dome with procedural cumulus. It switches itself on when the sun is just below the horizon (it reads atmo.sunDir), so a stand-in with a low sun is enough.',
    snippet: `import * as THREE from 'three';
import { DuskSky } from '../miami-drive/sky.js';
const atmo = { sunDir: new THREE.Vector3(0, -0.02, 1).normalize(), version: 0 };   // or a real engine Atmosphere
const sky = new DuskSky({ scene, renderer, atmo, glowAzimuth: 0, exposure: 1 });
await sky.load();
// every frame: sky.update(camera);`,
    preview: { mode: 'sky', frames: 4, look: [0, 0.12, 1] },
  },
  {
    id: 'miami-car-env', name: 'Car reflection environment', category: 'environment', module: 'samples/miami-drive/car-model.js', export: 'makeCarEnvironment', usedBy: ['miami-drive'],
    tags: ['environment', 'reflections', 'pmrem', 'procedural'],
    description: 'A procedural dusk environment (sky gradient, horizon, glowing lamp and neon cards) baked to a PMREM map for the car paint\'s reflections.',
    snippet: `import { makeCarEnvironment } from '../miami-drive/car-model.js';
scene.environment = makeCarEnvironment(renderer, 0.5);   // darkness 0..1`,
    preview: { mode: 'env' },
  },
  {
    id: 'miami-hotel-signs', name: 'Hotel lettering atlas', category: 'sign', module: 'samples/miami-drive/building-materials.js', export: 'signAtlas', usedBy: ['miami-drive'],
    tags: ['signs', 'lettering', 'art deco', 'atlas', 'canvas'],
    description: 'Canvas atlas of invented hotel names in two styles (cream canopy fascia, coloured roof board) with an emissive map, for the Miami drive\'s buildings.',
    snippet: `import * as THREE from 'three';
import { signAtlas } from '../miami-drive/building-materials.js';
const atlas = signAtlas();
const sheet = new THREE.Mesh(new THREE.PlaneGeometry(1, 2), atlas.material);
scene.add(sheet);`,
    preview: { mode: 'flat' },
  },
  {
    id: 'miami-car-audio', name: 'Petrol car sound', category: 'sound', module: 'samples/miami-drive/audio.js', export: 'CarAudio', usedBy: ['miami-drive'],
    tags: ['car', 'engine', 'turbo', 'tyres', 'surf', 'synth'],
    description: 'The Miami drive\'s synthesised car: engine with firing pulses and intake, turbo whistle and blow-off, tyre squeal, road and wind noise, surf, plus thumps, knocks and backfires.',
    snippet: `import { CarAudio } from '../miami-drive/audio.js';
const audio = new CarAudio({ volume: 0.7 });
audio.bus.unlockOnGesture();                 // starts on the first click / key
// every frame: audio.update(dt, { rpm: 3000, throttle: 0.6, speed: 20, slip: 0, grounded: true, surface: 'asphalt', beach: 0, gear: 3 });`,
    preview: { mode: 'card', label: 'Sound', note: 'Synthesised in code' },
  },
);

const LOOSE = { cone: ['Traffic cone', '0.34 x 0.72 x 0.34 m, 3.5 kg: flies when hit'], drum: ['Channelizer drum', '0.6 x 1.0 x 0.6 m, 9 kg: tumbles when hit'], barrier: ['Plastic road barrier', '0.5 x 0.9 x 2.0 m (long along Z), 32 kg empty: slides and tips when hit'] };
for (const [type, [name, note]] of Object.entries(LOOSE)) {
  CODE_ENTRIES.push({
    id: `engine-loose-${type}`, name, category: 'prop', module: 'src/world/LooseProps.js', export: 'LooseProps', usedBy: ['nyc-night', 'miami-drive'],
    tags: ['physics', 'dynamic', 'knock over', 'road works', 'procedural', type],
    description: `${name} built in code by the engine (src/world/LooseProps.js, LOOSE_TYPES.${type}): ${note}. Vertex coloured, orange with white reflective bands, origin at the centre of its box. LooseProps puts such props on their own DynamicsWorld (one instanced mesh per type, drawn through PoseInterpolator) and couple(car) lets a VehicleController knock them over; roadworks() lays out a lane closure of cones, barriers and drums.`,
    snippet: `import { PhysicsWorld } from '@vibe/engine/physics';
import { LooseProps } from '@vibe/engine/world';
const physics = new PhysicsWorld({ groundLevel: 0 });
const loose = new LooseProps({ scene, physics, spots: [{ type: '${type}', x: 0, z: 0, yaw: 0.5 }] });
// fixed step: const hit = loose.couple(car); loose.step(dt);  every frame: loose.render(alpha);`,
    preview: { az: type === 'barrier' ? 95 : 35, el: 20 },
  });
}

const MIAMI_PROPS = { bin: 'Litter bin', crate: 'Wooden crate', box: 'Cardboard box', chair: 'Cafe chair', table: 'Cafe table with parasol', lounger: 'Beach lounger', parasol: 'Beach umbrella' };
for (const [type, name] of Object.entries(MIAMI_PROPS)) {
  CODE_ENTRIES.push({
    id: `miami-prop-${type}`, name, category: 'prop', module: 'samples/miami-drive/props.js', export: 'MIAMI_TYPES', usedBy: ['miami-drive'],
    tags: ['physics', 'dynamic', 'knock over', 'beach', type],
    description: `${name}: a physics prop of the Miami drive (built in code, vertex coloured), one of Miami's extra types for the engine's LooseProps, which the car can knock over. LooseProps needs the engine's PhysicsWorld for ground height and runs its own DynamicsWorld.`,
    snippet: `import { PhysicsWorld } from '@vibe/engine/physics';
import { LooseProps } from '@vibe/engine/world';
import { MIAMI_TYPES } from '../miami-drive/props.js';
const physics = new PhysicsWorld({ groundLevel: 0 });
const props = new LooseProps({ scene, physics, spots: [{ type: '${type}', x: 0, z: 0, yaw: 0.5 }], types: MIAMI_TYPES });
// fixed step: props.couple(car); props.step(dt);  every frame: props.render(alpha);`,
    preview: { az: 35, el: 20 },
  });
}

// ------------------------------------------------------------------------------------------------ Night NYC drive
const NYC_STUB = `const world = {                      // the bits of a MapWorld this builder reads
  data: { buildings: [{ p: [[-12, -8], [12, -8], [12, 8], [-12, 8]], h: 48 }] },
  raster: { any: () => true }, getGroundHeight: () => 0, colliders: { add() {} },
};`;
CODE_ENTRIES.push(
  {
    id: 'nyc-steam', name: 'Street steam', category: 'effect', module: 'samples/nyc-night/steam.js', export: 'Steam', usedBy: ['nyc-night'],
    tags: ['steam', 'particles', 'manhole', 'smoke', 'stack'],
    description: 'Steam from manholes and orange-and-white steam stacks, as engine particles (GPU when available), tinted by nearby lamps and signs.',
    snippet: `import { Steam } from '../nyc-night/steam.js';
const steam = new Steam({ scene, renderer, gpu: false, vents: [{ x: 0, y: 0, z: 0, stack: true }], lights: [], lamps: [] });
steam.preroll(4, camera);
// every frame: steam.update(dt, camera);`,
    preview: { frames: 30, target: [0, 2.6, 0], dist: 13, el: 8 },
  },
  {
    id: 'nyc-signage', name: 'Neon and LED signs', category: 'sign', module: 'samples/nyc-night/signage.js', export: 'buildSignage', usedBy: ['nyc-night'],
    tags: ['neon', 'led screen', 'billboard', 'marquee', 'shop sign', 'animated', 'times square'],
    description: 'Times Square signage built in code: giant LED screen stacks, corner wraps, rooftop screens, theatre marquees and a news ticker, all animated in one shader from a painted atlas (every brand and show invented). It places them on the street-facing walls of the buildings it is given, with the shop signs and blades whose brands, from the city\'s sign atlas, Signs.js (world) draws.',
    snippet: `import { buildSignage, updateSignage } from '../nyc-night/signage.js';
${NYC_STUB}
const signs = buildSignage({ world, square: { x: 0, z: 0 }, squareRadius: 60, shopRadius: 60 });
scene.add(signs.group);
// every frame: updateSignage(signs, t);`,
    preview: { frames: 4, studio: true, az: 20, el: 8 },
  },
  {
    id: 'nyc-sign-atlas', name: 'Times Square sign atlas', category: 'sign', module: 'samples/nyc-night/signage.js', export: 'buildSignAtlas', usedBy: ['nyc-night'],
    tags: ['neon', 'led', 'marquee', 'atlas', 'canvas'],
    facts: { size: '2048 x 1024 canvas', content: '12 LED ads, 4 theatre marquees' },
    description: 'The painted atlas behind the Night NYC drive\'s signs: LED ads and theatre marquees (all names invented; the shop signs come from the city\'s sign atlas).',
    snippet: `import * as THREE from 'three';
import { buildSignAtlas } from '../nyc-night/signage.js';
const atlas = buildSignAtlas();
const map = new THREE.CanvasTexture(atlas.canvas);
map.colorSpace = THREE.SRGBColorSpace;
const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map }));
scene.add(sheet);`,
    preview: { mode: 'flat', studio: false },
  },
  {
    id: 'nyc-shop-interiors', name: 'Shop interiors atlas', category: 'texture', module: 'samples/nyc-night/signage.js', export: 'buildShopAtlas', usedBy: ['nyc-night'],
    tags: ['shop', 'interior', 'window', 'atlas', 'canvas'],
    description: 'Eight shop interiors painted in code (deli, cafe, clothes, pharmacy, electronics, bar, pizza, lobby): the fallback for the parallax shop windows when the panoramas do not load.',
    snippet: `import * as THREE from 'three';
import { buildShopAtlas } from '../nyc-night/signage.js';
const atlas = buildShopAtlas();
const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 1), new THREE.MeshBasicMaterial({ map: atlas.texture }));
scene.add(sheet);`,
    preview: { mode: 'flat', studio: false },
  },
  {
    id: 'nyc-rooftops', name: 'Rooftop plant', category: 'building', module: 'samples/nyc-night/rooftops.js', export: 'buildRooftops', usedBy: ['nyc-night'],
    tags: ['rooftop', 'hvac', 'antenna', 'satellite dish', 'bulkhead', 'parapet'],
    description: 'Rooftop clutter built in code for the buildings it is given: mechanical penthouses, stair bulkheads, HVAC boxes, parapets, antenna masts with beacons, satellite dishes and sign frames (two instanced draws).',
    snippet: `import { buildRooftops } from '../nyc-night/rooftops.js';
${NYC_STUB}
const roofs = buildRooftops({ world, scene, center: { x: 0, z: 0 }, radius: 100, ac: 0 });`,
    preview: { az: 35, el: 30 },
  },
  {
    id: 'nyc-water-tower', name: 'Rooftop water tank', category: 'building', module: 'samples/nyc-night/structures.js', export: 'buildStructures', usedBy: ['nyc-night'],
    tags: ['water tower', 'water tank', 'rooftop', 'new york', 'sidewalk shed'],
    description: 'New York wooden water tanks on steel legs (and green sidewalk sheds, given street facades), built in code and placed on 30 % of the mid-rise roofs it is given.',
    snippet: `import { buildStructures } from '../nyc-night/structures.js';
const world = { data: { buildings: [] }, getGroundHeight: () => 0, colliders: { add() {} } };
for (let i = 0; i < 12; i++) world.data.buildings.push({ p: [[i * 30, 0], [i * 30 + 14, 0], [i * 30 + 14, 14], [i * 30, 14]], h: 30 });
buildStructures({ world, scene, square: { x: 165, z: 7 }, radius: 400, towers: 1, sheds: 0 });`,
    preview: { az: 35, el: 14, zoom: 1 },
  },
  {
    id: 'nyc-shop-fronts', name: 'Shop fronts and lobbies', category: 'building', module: 'samples/nyc-night/groundfloors.js', export: 'buildGroundFloors', usedBy: ['nyc-night'],
    tags: ['storefront', 'awning', 'roller shutter', 'revolving door', 'lobby', 'canopy'],
    description: 'Ground floors built in code along the shop bays that buildSignage finds: open shop fronts with recessed doors and awnings, roller shutters, service doors, loading docks, lobbies with canopies and revolving doors, and wall clutter (standpipes, drainpipes, cameras, wall lights).',
    snippet: `import { buildSignage } from '../nyc-night/signage.js';
import { buildGroundFloors } from '../nyc-night/groundfloors.js';
${NYC_STUB}
const signs = buildSignage({ world, square: { x: 0, z: 0 }, squareRadius: 60, shopRadius: 60 });
const ground = buildGroundFloors({ world, scene, signs, center: { x: 0, z: 0 }, radius: 100 });`,
    preview: { az: 25, el: 10 },
  },
  {
    id: 'nyc-city-env', name: 'City night environment (procedural)', category: 'environment', module: 'samples/nyc-night/wet.js', export: 'makeCityEnv', usedBy: ['nyc-night'],
    tags: ['environment', 'night', 'city lights', 'pmrem', 'procedural'],
    description: 'A night-city reflection environment painted in code (sodium band, coloured light blobs), the fallback when the night panorama does not load.',
    snippet: `import { makeCityEnv } from '../nyc-night/wet.js';
scene.environment = scene.background = makeCityEnv(renderer);`,
    preview: { mode: 'env' },
  },
  {
    id: 'nyc-night-lut', name: 'NYC night grade', category: 'grade', module: 'samples/nyc-night/look.js', export: 'nightLut', usedBy: ['nyc-night'],
    tags: ['lut', 'night', 'grade', 'post'],
    description: 'The Night NYC drive\'s colour grade as a LUT built in code: a long toe, warm hues kept, cool hues desaturated (look.js also has the matching night sky, looks and PostFX grade keyframes).',
    snippet: `import { nightLut } from '../nyc-night/look.js';
const lut = nightLut();
// then: new PostFX(renderer, scene, camera, { ..., lut: { texture: lut.texture, size: lut.size, strength: 1 } })`,
    preview: { mode: 'lut', result: 'lut' },
  },
  {
    id: 'nyc-night-sky', name: 'NYC night sky', category: 'sky', module: 'samples/nyc-night/look.js', export: 'cityNightSky', usedBy: ['nyc-night'],
    tags: ['sky', 'night', 'light pollution', 'stars'],
    description: 'The engine sky retuned for a city night: light-polluted horizon, few stars, darker zenith (cityNightSky plus nightLooks for fog and ambient).',
    snippet: `import { Atmosphere } from '@vibe/engine/render';
import { cityNightSky, nightLooks, NYC_SUN } from '../nyc-night/look.js';
const atmo = new Atmosphere({ scene, renderer, camera, timeOfDay: 22, sun: NYC_SUN, looks: nightLooks() });
cityNightSky(atmo);
// every frame: atmo.update(camera.position, dt);`,
    preview: { mode: 'sky', result: 'atmo', frames: 6 },
  },
);

// ------------------------------------------------------------------------------------------------ not reusable as is
const notReusable = (o) => ({ reusable: false, snippet: null, preview: { mode: 'card', label: CATEGORIES[o.category], note: 'Not reusable as is' }, ...o });
CODE_ENTRIES.push(
  notReusable({ id: 'nyc-window-kit', name: 'Window frames and AC units', category: 'building', module: 'samples/nyc-night/windowkit.js', export: 'buildWindowKit', usedBy: ['nyc-night'], tags: ['windows', 'sash', 'air conditioner'], reason: 'reads a loaded MapWorld\'s private building footprints and style (world._footprints, world._bopts)', description: 'Sash window frames, open and boarded windows and window AC units, laid out to match the engine\'s facade windows.' }),
  notReusable({ id: 'nyc-crowns', name: 'Tower crowns', category: 'building', module: 'samples/nyc-night/crowns.js', export: 'buildCrowns', usedBy: ['nyc-night'], tags: ['skyscraper', 'crown', 'art deco', 'spire'], reason: 'reads a loaded MapWorld\'s footprints and draws with its facade material set (world._footprints, world.mat.facadeSet)', description: 'Skyscraper tops: glass setbacks with mechanical screens, pre-war wedding cakes with copper pyramids, lanterns and turrets, masts with beacons.' }),
  notReusable({ id: 'nyc-facade-grade', name: 'Facade grade and wall dressing', category: 'building', module: 'samples/nyc-night/facades.js', export: 'gradeFacades', usedBy: ['nyc-night'], tags: ['facade', 'weathering', 'shader patch'], reason: 'string-patches the engine\'s facade shader of a loaded MapWorld (gradeFacades, dressWalls in walls.js, quietBuildingSigns in signage.js)', description: 'Canyon ambient grade, lamp wash, sparse lit windows, rain streaks, soot and sill stains on the engine\'s building facades.' }),
  notReusable({ id: 'nyc-street-surface', name: 'Street surface wear and wet streets', category: 'road', module: 'samples/nyc-night/streetsurface.js', export: 'makeStreetSurface', usedBy: ['nyc-night'], tags: ['asphalt', 'cracks', 'puddles', 'sidewalk flags'], reason: 'patches the engine road and sidewalk materials of a loaded MapWorld and reads its road network (makeStreetSurface, wearTactile; makeStreetsWet in wet.js)', description: 'Cracks, tar seal, oil drips, gutter grime, worn paint, sidewalk flags, and damp asphalt with puddles.' }),
  notReusable({ id: 'nyc-street-kit-placement', name: 'Street kit placement', category: 'prop', module: 'samples/nyc-night/streetkit.js', export: 'buildStreetKit', usedBy: ['nyc-night'], tags: ['manholes', 'kerbs', 'grates', 'garbage piles'], reason: 'places the street-kit models and flat insets (manholes, grates, vault doors, kerb stones, garbage piles) along a loaded MapWorld\'s road network; the models themselves are catalogued as files (nyc-street-*)', description: 'Dresses the streets with the scanned street kit and atlas insets.' }),
  notReusable({ id: 'chicago-el', name: 'Elevated railway (the L)', category: 'building', module: 'samples/chicago-drive/el.js', export: 'buildEl', usedBy: ['chicago-drive'], tags: ['elevated railway', 'steel', 'rivets', 'columns', 'girders'], reason: 'built along the `el` tracks of a loaded MapWorld\'s city.json and its road network (the bents stand at the kerbs of the street under the tracks)', description: 'Riveted steel columns at the kerb lines, cross and plate girders, ties and rails over the street, in two draws, with column colliders.' }),
  notReusable({ id: 'miami-buildings', name: 'Miami Beach buildings', category: 'building', module: 'samples/miami-drive/buildings.js', export: 'miamiBuildingsPlugin', usedBy: ['miami-drive'], tags: ['art deco', 'mid-century', 'condo tower', 'hotel'], reason: 'a MapWorld plugin: needs the world context, city.json and the world\'s facade texture arrays', description: 'Art Deco hotels, MiMo slabs, condo towers, shops and Mediterranean houses with windows, balconies, railings, lobbies and lettered signs.' }),
  notReusable({ id: 'miami-beach-dressing', name: 'Beach, huts and neon (Miami plugin)', category: 'prop', module: 'samples/miami-drive/world.js', export: 'miamiPlugin', usedBy: ['miami-drive'], tags: ['lifeguard hut', 'neon', 'sand', 'surf', 'palms'], reason: 'built inside the miamiPlugin MapWorld plugin from internal functions (hut, neonCanvas, coconutPalms, decoFrontage, sandMaterial); world.js also reads import.meta.env at load', description: 'Lifeguard huts, neon blade signs and marquees, deco frontage trim, beach sand with a wet band, surf foam, dune grass and the cheaper far coconut palms.' }),
  notReusable({ id: 'miami-dusk-grade', name: 'Miami dusk grade', category: 'grade', module: 'samples/miami-drive/dress.js', symbol: 'duskLut', usedBy: ['miami-drive'], tags: ['lut', 'dusk', 'grade'], reason: 'a private function of the demo\'s dress.js (miamiPostFX), which reads import.meta.env at load; about 25 lines to copy (lutFromFunction + DEFAULT_GRADE)', description: 'The Miami drive\'s dusk LUT and PostFX grade keyframes.' }),
  notReusable({ id: 'miami-car-effects', name: 'Car effects (skids, smoke, sparks, backfire)', category: 'effect', module: 'samples/miami-drive/car.js', export: 'HeroCar', usedBy: ['miami-drive'], tags: ['skid marks', 'tyre smoke', 'sparks', 'exhaust', 'backfire'], reason: 'part of the HeroCar rig, which needs a driven car (engine VehicleController + PhysicsWorld); the particle presets are a few lines in car.js to copy', description: 'Skid marks (DecalTrail), tyre smoke, sparks, exhaust and backfire flames (ParticleSystem), light pools and a tail glow.' }),
);
