// Night NYC drive: the engine's showcase for buildings and light, driven, on the city kit (samples/shared/city-game.js:
// the game shell, quality tiers, engine, world, post-processing, the car, input, camera, sound, loose props, the bench
// harness). A car of your choice (cars.js: a yellow cab, a sedan, an interceptor; picked on the start card or in the
// pause card, saved) on 7th Avenue in Midtown Manhattan baked from OpenStreetMap (samples/public/nyc/map/city.json,
// tools/bake-map.mjs around 40.7565, -73.9865, 1.5 km), after the rain. This file is the city's settings; its look is
// dress.js (wet asphalt, signage, street frontage, crowns, steam, people: see there), its grade look.js, its bench
// views poses.js, its HUD hud.js. Every street lamp, sign, the nearest cars' lamps, the traffic signals and the
// player's lamps are clustered lights on the desktop tier (shared/city-lights.js; phones: one spot light for the
// headlights). Road works in 7th Avenue's parking lane ahead of the start (cones, drums, barriers to knock over); the
// edge of the baked map is a wall (the city past it is a low context ring); R puts the car back on the nearest street.
// Quality tiers (core/Quality.js): 'desktop' (G-buffer, TAA, SSR, volumetrics, clustered lights) and 'mobile'
// (forward, FXAA, 8-lamp pool, smaller textures / radius / traffic); ?quality=desktop|mobile forces one.
// Query: ?autostart=1 (no start card), ?bench=1&size=WxH (window.__sample: poses avenue / square / sidewalk; with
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
import { duskLooks, nightGrade, nightLook, nightLut, NYC_SUN, DUSK_HOURS } from './look.js';
import { HUD, applyTheme } from './hud.js';

startCity({
  name: 'nyc-night', tag: 'nyc',
  roadside: false, // a few hundred metres of expressway at the map's edge: not worth the kit's load and frame
  shell: {
    title: 'Night NYC', subtitle: 'Midtown after the rain. Pick a car.', loading: 'Baking the city…',
    controls: [['W S', 'Drive, brake'], ['A D', 'Steer'], ['Space', 'Handbrake'], ['R', 'Back on the street']],
    touchHelp: 'Left thumb steers; GAS, BRK and HB on the right',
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
        world: { streamRadius: 900, streamSpawn: 600, traffic: 110, trafficHd: { count: 8, radius: 40, tris: 320000, midCount: 24, midRadius: 90, midTris: 230000, parked: true } },
        nyc: { pedestrians: 16, signRange: 150, cars: 16, steam: 1, textures: 'textures', pbrSize: 2048, maxScreens: 90, gpuParticles: true },
      },
      mobile: {
        engine: { maxPixelRatio: 1.25, adaptiveResolution: true },
        shadows: { cascades: 1, kernel: 'fast', singleMapSize: 1024 },
        lights: { clustered: false },
        world: { streamRadius: 450, streamSpawn: 400, traffic: 36, trafficHd: { count: 0, midCount: 8, midRadius: 30, parked: true } },
        nyc: { pedestrians: 6, signRange: 0, cars: 0, steam: 0.45, textures: 'textures-512', pbrSize: 512, maxScreens: 60, gpuParticles: false },
      },
    },
  },
  engine: { far: 3200, fov: 62 },
  textures: ({ S }) => ({ base: `${NYC}${S.nyc.textures}/`, manifestIds: true }), // the roles' folders: texture-sets.json ids (walls.js)
  // ---------------------------------------------------------------- the city
  map: { url: `${NYC}map/city.json` },
  landmarks: `${NYC}landmarks/`, // the fourteen hand-built buildings, windows lit with the city's (samples/shared/city-landmarks.js)
  signs: `${NYC}signs/`, // its brands (names.json; world/Signs.js) on the shop boards signage.js hangs, LED screens on an avenue corner
  time: DUSK_HOURS, // late dusk (the afterglow down the cross streets); ?t=night = 1 a.m.
  world: async ({ camera, S, desk, lookName, params, flag }) => ({
    filler: !params.has('nofiller'), // the low context ring beyond the baked square (A/B: ?nofiller)
    atmosphere: {
      camera, shadows: S.shadows, sun: NYC_SUN, looks: duskLooks(lookName), // every hour's (the hour can change in play)
      moonScatter: desk ? 0.35 : 0.2, moonIntensity: 0.14, // a weak moon: its building shadows edge the lamp pools softly, not as hard bright slabs
      moon: { azimuth: 200, elevation: 48 }, maxCasterHeight: 420, skyGain: 0.2,
    },
    spawn: { road: /^7th Avenue$/ },
    // decks by the world standard (section 2; the map's designed places: map-edits.json); ladder crosswalks, red bus
    // lanes, "don't block the box" (RoadMarkings.js); a street surface with depth: lips at patches, manhole covers and
    // kerb inlets as geometry (WORLD_STANDARD 10; ?norelief: flat)
    roads: { bridgeRules: true, markings: 'nyc', relief: !flag('norelief') },
    // Midtown: shop fronts on nearly every street-facing ground floor (Buildings.js storeProb, opt-in; shop fronts: groundfloors.js)
    // massing off: crowns.js, rooftops.js and groundfloors.js dress the towers, and the engine's massing cost 0.2 ms a
    // bench pose on a page already at the edge of 60 frames a second at 3440x1440
    buildings: { style: { oldProb: () => 0.42, victorianProb: () => 0.01, storeProb: { prewar: 0.8, other: 0.95, curtain: 0.92, anyType: true }, storeDressing: desk && !flag('nokitfronts') ? kitFronts : false, frontages: true, kitMix: KIT_WEIGHTS, storeSills: true, massing: false, kit: 'upper', walkupEscapes: 0.5, entrances: true } }, // the facade kit's windows, trim and fire escapes on the desktop tier (BuildingKit.js); shop fronts stay groundfloors.js's, a walk-up in five has none (its stoop or door: the kit's)
    // Midtown's real ground: 7 to 23 m above the sea, up from the Hudson (tools/city-terrain.mjs; ?noterrain: flat, for a comparison)
    terrain: flag('noterrain') ? false : { paged: true }, terrainUrl: `${NYC}map/terrain.bin.gz`,
    pbrSize: S.nyc.pbrSize,
    verge: true, // grass or concrete beside every road, kerbed islands behind the exits' gores (WORLD_STANDARD 6)
    // 5 ft flags, mown lawns, car parks in bays, chipped kerbs, leaves and grit in the gutters (WORLD_STANDARD 7 and 10;
    // ?noground, ?noworn, ?nolitter leave them out)
    ground: { walk: 'nyc', lawn: true, lots: true, worn: !flag('noworn'), litter: !flag('nolitter'), blades: desk && !flag('noblades') },
    // desktop: the northern streets' own trees and planting on the plant sheet (Vegetation.js 'north'; ?noplants: the old ones)
    vegetation: { ...await plantSheet({ desk, flag, camera }, 'north', `${NYC}plants/sheet.webp`) },
    streaming: { far: true }, // the city past the streamed tiles as a box per building (world/FarBuildings.js; ?nofar)
  }),
  // cabs; a walking game's fleet: kept within ~300 m of the camera (denser streets, same fleet)
  models: ({ desk }) => (desk ? NYC_FLEET.types : NYC_FLEET.cars.map((c) => c.type)), // New York's Blender cars (the saloon is the default car); phones: only the drivable ones
  traffic: ({ desk }) => ({ mix: NYC_FLEET.mix({ taxi: 0.3, police: 0.02, bus: 0.04, pickup: 0.02 }), area: { recycleRadius: desk ? 320 : 260, spawnRadius: desk ? 250 : 200 } }),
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
  messages: { edge: 'EDGE OF MIDTOWN · R TO TURN BACK' },
  bench: nycBench,
  ready: (game) => { // window.__nyc: the game (not `player`: the drive test checks there is no walker), its look, the car as `drive`
    const N = window.__nyc = {
      ...game, ...game.dress, atmo: game.world.atmo, extra: game.lights, quality: game.Q, CAR_START: game.start, motor: () => game.player.motor,
      drive: { get id() { return game.player.def.id; }, get def() { return game.player.def; }, get visual() { return game.player.visual; }, get car() { return game.player.vc; }, get spec() { return game.player.spec; }, get gearbox() { return game.player.gearbox; } },
    };
    delete N.player;
  },
});
