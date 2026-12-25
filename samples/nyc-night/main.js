// Night NYC drive: the engine's showcase for buildings and light, driven, on the city kit (samples/shared/city-game.js:
// the game shell, quality tiers, engine, world, post-processing, the car, input, camera, sound, loose props, the bench
// harness). A car of your choice (cars.js: a yellow cab, a sedan, an interceptor; picked on the start card or in the
// pause card, saved) in Manhattan from the Battery to 110th Street, river to river, with the Brooklyn, Manhattan,
// Williamsburg and Queensboro bridges and their landings, baked from OpenStreetMap (samples/public/nyc/map/city.json;
// area.json: what is in it and the places a drive can start, starts.js; map-edits.json: where the game builds something
// else than the map), after the rain. It starts on 7th Avenue in Midtown. This file is the city's settings; its look is
// dress.js (wet asphalt, signage, street frontage, crowns, steam, people: see there), the brownstones, cast iron and
// brick outside Midtown districts.js, the bridges' towers and cables bridges.js, its grade look.js, its bench
// views poses.js, its HUD hud.js. Every street lamp, sign, the nearest cars' lamps, the traffic signals and the
// player's lamps are clustered lights on the desktop tier (shared/city-lights.js; phones: one spot light for the
// headlights). Road works in 7th Avenue's parking lane ahead of the start (cones, drums, barriers to knock over); the
// edge of the map is a wall (edges closed at the outline, blocks and water past it); R puts the car back on the nearest street.
// Quality tiers (core/Quality.js): 'desktop' (G-buffer, TAA, SSR, volumetrics, clustered lights) and 'mobile'
// (forward, FXAA, 8-lamp pool, smaller textures / radius / traffic); ?quality=desktop|mobile forces one.
// Query: ?autostart=1 (no start card), ?start=<place> (dumbo, soho: starts.js), ?bench=1&size=WxH (window.__sample:
// poses avenue / square / sidewalk / fidi / soho / village / uptown / dumbo / drive / park / bridge; with
// ?lookposes=1 also road / kerb / shop / shutter / facade), ?t=night|<hours>, ?look=low (the earlier low-key grade),
// ?notraffic, ?nohd, ?nostream=1, ?nofiller, ?nostreet, ?nowalls, ?keepcpu, ?nofx=1, ?cascades=N, ?touch=1,
// ?profile=N. window.__nyc for the console.
import { startCity } from '../shared/city-game.js';
import { plantSheet } from '../shared/plant-sheet.js';
import { CARS, DEFAULT_CAR, NYC_FLEET } from './cars.js';
import { drivable } from '../shared/fleet.js';
import { KIT_WEIGHTS } from './kit-mix.js';
import { NYC, loadNyc, dressNyc, nycStart, kitFronts } from './dress.js';
import { nycBench } from './poses.js';
import { oldShare, prepareNyc } from './districts.js';
import { startPlaces, savedStart } from './starts.js';
import { duskLooks, nightGrade, nightLook, nightLut, NYC_SUN, DUSK_HOURS } from './look.js';
import { HUD, applyTheme } from './hud.js';
import { LIFE } from './life.js';

/** MapWorld's settings (`area`: a phone holds only the regions round the car, which streams its own way). */
const nycWorld = async ({ camera, S, desk, lookName, params, flag, area }) => ({
  filler: !area && !params.has('nofiller'), // the low context ring beyond the baked square (A/B: ?nofiller)
  atmosphere: {
    camera, shadows: S.shadows, sun: NYC_SUN, looks: duskLooks(lookName), // every hour's (the hour can change in play)
    moonScatter: desk ? 0.35 : 0.2, moonIntensity: 0.14, // a weak moon: its building shadows edge the lamp pools softly, not as hard bright slabs
    moon: { azimuth: 200, elevation: 48 }, maxCasterHeight: 420, skyGain: 0.2,
  },
  spawn: { at: { x: -17.2, z: 14.1, heading: 2.637 } }, // 7th Avenue at the square (the world's origin: everything seeded by place stays where it was)
  // decks by the world standard (section 2; the map's designed places: map-edits.json); ladder crosswalks, red bus
  // lanes, "don't block the box" (RoadMarkings.js); a street surface with depth: lips at patches, manhole covers and
  // kerb inlets as geometry (WORLD_STANDARD 10; ?norelief: flat)
  roads: { bridgeRules: true, markings: 'nyc', relief: !flag('norelief') },
  // Midtown: shop fronts on nearly every street-facing ground floor (Buildings.js storeProb, opt-in; shop fronts: groundfloors.js)
  // massing off: crowns.js, rooftops.js and groundfloors.js dress the towers, and the engine's massing cost 0.2 ms a
  // bench pose on a page already at the edge of 60 frames a second at 3440x1440
  buildings: { tileSize: desk ? 380 : 400, cellSize: desk ? 190 : 200, style: { oldProb: oldShare, victorianProb: () => 0.01, storeProb: { prewar: 0.8, other: 0.95, curtain: 0.92, anyType: true }, storeDressing: desk && !flag('nokitfronts') ? kitFronts : false, frontages: true, kitMix: KIT_WEIGHTS, storeSills: true, massing: false, kit: 'upper', walkupEscapes: 0.5, entrances: true } }, // the facade kit's windows, trim and fire escapes on the desktop tier (BuildingKit.js); shop fronts stay groundfloors.js's, a walk-up in five has none (its stoop or door: the kit's)
  // Midtown's real ground: 7 to 23 m above the sea, up from the Hudson (tools/city-terrain.mjs; ?noterrain: flat, for a comparison)
  terrain: flag('noterrain') ? false : { paged: true }, terrainUrl: `${NYC}map/terrain.bin.gz`,
  pbrSize: S.nyc.pbrSize,
  verge: true, // grass or concrete beside every road, kerbed islands behind the exits' gores (WORLD_STANDARD 6)
  // 5 ft flags, mown lawns, car parks in bays, chipped kerbs, leaves and grit in the gutters (WORLD_STANDARD 7 and 10;
  // ?noground, ?noworn, ?nolitter leave them out)
  ground: { walk: 'nyc', lawn: true, lots: true, worn: !flag('noworn'), litter: !flag('nolitter'), blades: desk && !flag('noblades') },
  // the city past the streamed tiles as a box per building (world/FarBuildings.js; ?nofar). The rest holds a map this
  // size in memory: a building's collider boxes come with its tile (the grid stands 29 degrees off the axes, so each is
  // many small boxes), the ground raster past 1.1 km stays packed, roads and shells are culled by cells
  streaming: { far: { cell: 900, trim: !desk }, ...(!area && { streamColliders: true, rasterRadius: 1100, roadTile: 1024, roadCell: 256, shellCell: 40 }),
    ...(params.has('bench') && { budgetMs: 40, maxConcurrent: 8, uploadBytesPerFrame: 6e7 }) }, // (a bench pose jumps kilometres: its tiles are built before the capture)
  // the city's mapped street trees, and Central Park's; desktop: the northern streets' own trees and planting on the plant
  // sheet (Vegetation.js 'north'; ?noplants: the old ones)
  vegetation: { max: desk ? 30000 : 12000, impostorCell: 1400, ...await plantSheet({ desk, flag, camera }, 'north', `${NYC}plants/sheet.webp`) },
  edges: { thin: true }, // the bridges' landings and 110th Street: roads closed at the outline, blocks going on past it
});

startCity({
  name: 'nyc-night', tag: 'nyc',
  shell: {
    title: 'Night NYC', subtitle: 'Manhattan after the rain. Pick a car.', loading: 'Baking the city…',
    controls: [['W S', 'Drive, brake'], ['A D', 'Steer'], ['Space', 'Handbrake'], ['R', 'Back on the street']],
    touchHelp: 'Left thumb steers. Right thumb: GAS, BRK (brake) and HB (handbrake)',
  },
  theme: applyTheme,
  // ---------------------------------------------------------------- quality tiers (this demo's budgets as overrides)
  quality: {
    storageKey: 'vibe.quality.nyc',
    overrides: {
      desktop: {
        engine: { maxPixelRatio: 1.5, adaptiveResolution: true }, // 2268x1473 on a 14" Retina, as miami-drive: native 3024x1964 is 16.5-18 ms, this 10.7-11.6
        shadows: { cascades: 2, kernel: 'fast', farInterval: 8 }, // far map every 8th frame
        postfx: { ssr: { scale: 0.4, steps: 22, refine: 4, maxDistance: 120, thickness: 0.6, maxRoughness: 0.45, edgeFade: 0.2, jitter: false, denoise: 5, interval: 2 }, volumetric: { scale: 0.25, steps: 12, maxDistance: 220, intensity: 1, density: 1 } },
        // cutoff: each point light ends, faded, where it stops showing (ClusteredLights): 0.45 ms a frame on square and
        // sidewalk for <= 0.012 / 255 mean (0.01 would save 0.1 ms more and take a soft far highlight off the pavement)
        lights: { clustered: true, clusteredRange: 200, cutoff: 0.0025 },
        world: { windowShadows: false, // (the frames' and air conditioners' own shadows: 1.6 M triangles in a street of brownstones, a line or two of pixels at night)
          farCull: { rails: 1200, lenses: 700, decals: 450 }, buildingLod: 330, detailFloors: 8, streamRadius: 600, streamSpawn: 600, // (farCull: what is under half a pixel past these metres; the building kit's pieces to 330 m and on eight floors, whole buildings to 600: a street of brownstones went over the triangles at the kit's 600 and 900)
          traffic: { freeway: 8, street: 9.5 }, trafficHd: { count: 8, radius: 40, tris: 320000, midCount: 24, midRadius: 90, midTris: 230000, parked: true } },
        nyc: { signRange: 150, cars: 16, steam: 1, textures: 'textures', pbrSize: 2048, maxScreens: 90, gpuParticles: true },
      },
      mobile: {
        engine: { maxPixelRatio: 1.25, adaptiveResolution: true },
        shadows: { cascades: 1, kernel: 'fast', singleMapSize: 1024 },
        lights: { clustered: false },
        world: { heightReach: 4, buildingLod: 240, windowShadows: false, looseShadows: false, farCull: { rails: 800, structures: 1500, edges: 1000, lenses: 500, decals: 260 }, streamRadius: 450, streamSpawn: 400, traffic: { freeway: 4, street: 4.8 }, trafficHd: { count: 0, midCount: 8, midRadius: 30, parked: true } },
        nyc: { signRange: 0, cars: 0, steam: 0.45, textures: 'textures-512', pbrSize: 512, maxScreens: 60, gpuParticles: false },
      },
    },
  },
  engine: { far: 3200, fov: 62 },
  textures: ({ S }) => ({ base: `${NYC}${S.nyc.textures}/`, manifestIds: true }), // the roles' folders: texture-sets.json ids (walls.js)
  // ---------------------------------------------------------------- the city
  people: { place: 'chilly', streets: { main: 13, side: 8, home: 3, night: 0.75 } }, // the pedestrians (shared/city-people.js)
  map: { url: `${NYC}map/city.json.gz`, prepare: prepareNyc, area: {} }, // phones: only the regions round the car (samples/shared/travel/area.js)
  travel: { title: 'New York' }, // the map's starts (area.json) as destinations on the full map (M), a route on the corner map
  landmarks: `${NYC}landmarks/`, // the fourteen hand-built buildings, windows lit with the city's (samples/shared/city-landmarks.js)
  signs: `${NYC}signs/`, // its brands (names.json; world/Signs.js) on the shop boards signage.js hangs, LED screens on an avenue corner
  time: DUSK_HOURS, // late dusk (the afterglow down the cross streets); ?t=night = 1 a.m.
  world: (game) => {
    savedStart(game);
    if (!game.desk) game.city.roadside = false; // the freeway kit along FDR Drive and the West Side Highway: a megabyte, the desktop's
    return nycWorld(game);
  },
  // cabs; a walking game's fleet: kept within ~300 m of the camera (denser streets, same fleet)
  models: ({ desk }) => (desk ? NYC_FLEET.types : NYC_FLEET.cars.map((c) => c.type)), // New York's Blender cars (the saloon is the default car); phones: only the drivable ones
  traffic: ({ desk }) => ({ mix: NYC_FLEET.mix({ taxi: 0.3, police: 0.02, bus: 0.04, pickup: 0.02 }), area: { recycleRadius: desk ? 320 : 260, spawnRadius: desk ? 250 : 200, minCars: desk ? 16 : 9, anticipate: true, populateOnJump: true }, far: desk ? { spacing: 280, max: 180 } : { spacing: 300, max: 100 } }),
  lights: ({ S }) => ({ signals: true, cars: S.nyc.cars, signRange: S.nyc.signRange }),
  load: loadNyc,
  postfx: ({ desk, lookName }) => {
    const lut = nightLut(24, lookName);
    return {
      ao: { radius: 1.2, thickness: 1.2, samples: 6, maxPixels: 0.25e6 }, look: nightLook(lookName), lut: { texture: lut.texture, size: lut.size, strength: 1 },
      grade: nightGrade({ look: lookName, exposure: lookName === 'open' ? (desk ? 1.8 : 1.65) : (desk ? 1.5 : 1.4) }), // mobile a touch lower: no SSR / TAA there
    };
  },
  // the moon's near shadow map every other frame (the city is static, its shadows faint, the cars move little in 1/60 s)
  shadows: { nearEvery: 2, betweenFar: true },
  start: nycStart,
  dress: dressNyc,
  // ---------------------------------------------------------------- the drive
  cars: CARS.map(drivable), car: DEFAULT_CAR, // spec when the car is made: a Blender car's needs its model
  // the road feel: the camera eases back under acceleration, closes in under braking and leans out in corners; poles,
  // trunks and the traffic only block the view close to the camera
  rig: { options: { thinKinds: [2, 3, 'vehicle'], feel: 'road' } },
  hud: (game) => new HUD(game),
  roadWorks: '7th Avenue',
  streets: { keep: (r, st) => !r.b && (!st.minor || r.n === 'Broadway') },
  messages: { edge: 'EDGE OF THE MAP · R TO TURN BACK' },
  bench: (game) => { startPlaces(game); return nycBench(game); }, // (the car exists, nothing is warmed up yet)
  clearLoad: true, // (gigabytes of the load's garbage, cleared before the start card)
  life: LIFE, // building sites, road works, sirens, markets (../shared/street-life.js; ?nolife)
  ready: (game) => { // window.__nyc: the game (not `player`: the drive test checks there is no walker), its look, the car as `drive`
    // what only the load and the dressing read goes: placement lists, footprints (made again tile by tile), far raster pages
    if (!game.flag('keepcpu')) game.world.trimMemory(game.renderer, { dropPlacement: true });
    const N = window.__nyc = {
      ...game, ...game.dress, atmo: game.world.atmo, extra: game.lights, quality: game.Q, CAR_START: game.start, motor: () => game.player.motor,
      drive: { get id() { return game.player.def.id; }, get def() { return game.player.def; }, get visual() { return game.player.visual; }, get car() { return game.player.vc; }, get spec() { return game.player.spec; }, get gearbox() { return game.player.gearbox; } },
    };
    delete N.player;
  },
});
