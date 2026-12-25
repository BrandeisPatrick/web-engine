// Neon Coast: a dusk drive through Miami, from the beach over the causeways to the mainland, on the city kit (samples/shared/city-game.js: the game shell, quality
// tiers, engine, world, post-processing, input, camera, loose props, the bench harness). The engine's showcase for
// asset quality (a 90s coupe with clear-coated paint, glass, lamps that light the road: car.js on car-glb.js /
// car-model.js, spec.js), driving feedback (chase camera with an impact kick, synth engine / tyres / wind / surf in
// audio.js, skid marks, smoke, sparks, rumble) and physics (VehicleController on an OpenStreetMap city, traffic, props
// knocked about by the car, a beach ramp: props.js). This file is the city's settings; its look is dress.js (the
// grade, the sand, the sky, the roadside, the palms: see there) on world.js (MapWorld's options and the `miami`
// plugin: neon, beach, wet asphalt) and buildings.js, its bench views poses.js, its HUD hud.js.
// Keys beyond the kit's: N mute (M is the kit's map), H the help card (the time of day: the kit's setting, start and pause cards). R puts the car back on the Dune Road or the nearest
// street.
// Query: ?quality=desktop|mobile, ?t=dusk|night|noon|golden|<hours>, ?autostart=1, ?bench=1&size=WxH (window.__sample:
// poses chase / strip / beach / car), ?look=low (the earlier low-key grade), ?exposure=<k>, ?car=concept|sedan,
// ?bld=engine (the generic building builder), ?notraffic, ?noroadside, ?notrim, ?wet=1, ?nofx=1, ?profile=N.
// window.__miami for the console.
import { inputRamp } from '@vibe/engine';
import { PAD_BUTTONS as B } from '@vibe/engine/input';
import { startCity, DRIVE_ACTIONS } from '../shared/city-game.js';
import { plantSheet } from '../shared/plant-sheet.js';
import { cityFleet, drivable } from '../shared/fleet.js';
import { miamiWorldOptions, prepareMiamiData, MIAMI_MAP_URL } from './world.js';
import { BASE, miamiPostFX, miamiPlugins, loadMiami, miamiStart, dressMiami, createHero, miamiProps, miamiSound, duneReset, duneName } from './dress.js';
import { miamiBench } from './poses.js';
import { MIAMI_TYPES } from './props.js';
import { HUD, applyTheme } from './hud.js';
import { LIFE } from './life.js';

const MIAMI_FLEET = cityFleet('miami-drive');
const HERO = { id: 'coupe', name: 'Corsa Vela', blurb: 'The hero car. A V8 grand tourer, its own sound and lights.', create: createHero };

// input: the kit's driving actions with this car's pedal and steering ramps, its own handbrake and help keys and mute
// (touch: the kit's controls; the help line is on the pause card)
// the fleet by the length of road round the player (the map is too large for a fixed one), and cars far down the freeways
const TRAFFIC = {
  desktop: { area: { recycleRadius: 400, spawnRadius: 330, minCars: 16, anticipate: true, populateOnJump: true }, far: { spacing: 260, max: 180 } },
  mobile: { area: { recycleRadius: 260, spawnRadius: 200, minCars: 9, anticipate: true, populateOnJump: true }, far: { spacing: 300, max: 100 } },
};
const PEDAL = inputRamp(0.14, 0.07), STEER = inputRamp(0.2, 0.09), A = DRIVE_ACTIONS;
const ACTIONS = {
  ...A, throttle: { ...A.throttle, smoothing: PEDAL }, brake: { ...A.brake, smoothing: PEDAL }, steer: { ...A.steer, smoothing: STEER },
  handbrake: { type: 'button', bindings: ['Space', { padButton: B.B }, { padButton: B.RB }, { virtual: 'hb' }] },
  toggleHelp: { type: 'button', bindings: ['KeyH', { padButton: B.BACK }] },
  mute: { type: 'button', alwaysOn: true, bindings: ['KeyN'] },
};

startCity({
  name: 'miami-drive', tag: 'miami',
  shell: {
    title: 'Neon Coast', subtitle: 'Miami at dusk, from the beach to Little Havana.', loading: 'Loading Miami…',
    controls: [['W S', 'Drive, brake / reverse'], ['A D', 'Steer'], ['Space', 'Handbrake'], ['R', 'Back on the road'], ['H', 'Help']],
    touchHelp: 'Left thumb steers. Right thumb: GAS, BRK (brake) and HB (handbrake)',
  },
  theme: applyTheme,
  // ---------------------------------------------------------------- quality tiers (this demo's budgets as overrides)
  quality: {
    overrides: {
      desktop: {
        engine: { maxPixelRatio: 1.5 }, // 2268x1473 on a 14" Retina under TAA (native 3024x1964 is ~18 ms)
        // far map every 4th frame (Atmosphere farInterval), not nyc-night's 8th: under the dusk sun the shadows of
        // traffic beyond the near map show, and at 7.5 Hz they would trail their cars by up to ~1.8 m
        shadows: { cascades: 2, kernel: 'fast', farInterval: 4 },
        postfx: { gbuffer: true, aa: 'taa', ssr: { scale: 0.4, steps: 20, maxRoughness: 0.55, maxDistance: 90, thickness: 0.5, jitter: false, denoise: 4, interval: 2 }, volumetric: { scale: 0.25, steps: 12, intensity: 0.55, density: 1.2 }, motionBlur: { strength: 0.45, samples: 6, maxBlur: 16 } },
        // no lights.cutoff here (ClusteredLights): at 0.01 and above it takes a street lamp's highlight off the car's
        // roof (chase), and at 0.0025, where the picture holds, it saves nothing measurable
        lights: { clustered: true, clusteredRange: 85 },
        world: { streamRadius: 800, streamSpawn: 500, traffic: { freeway: 4, street: 2.6 }, trafficHd: { count: 8, radius: 40, tris: 320000, midCount: 24, midRadius: 90, midTris: 230000, parked: true } },
        // the walls' photos and the vans' liveries are on the GPU before the last compressTextures call and stay
        // uncompressed; compressed early they take 97 MB less there and the walls change by up to 6 / 255
        textures: { compressEarly: false },
        car: { lod: 'high' },
        effects: { particles: 1, decals: 1 },
      },
      mobile: {
        engine: { maxPixelRatio: 1.25 },
        shadows: { cascades: 1, kernel: 'fast', singleMapSize: 1024 },
        postfx: { gbuffer: false, aa: 'fxaa', ssr: false, volumetric: false, motionBlur: 0 },
        lights: { clustered: false },
        world: { streamRadius: 420, streamSpawn: 420, traffic: { freeway: 2, street: 1.2 }, trafficHd: { count: 0, midCount: 8, midRadius: 35, parked: true } },
        textures: { maxSize: 1024 },
        car: { lod: 'low' },
        effects: { particles: 0.35, decals: 0.5 },
      },
    },
  },
  engine: { far: 5000, fov: 60 },
  // the texture sets (Poly Haven, CC0; KTX2 maps, the transcoder with the demo); phones read an empty manifest
  // (textures-lite: every layer procedural) and fetch only the beach sand (~2 MB)
  textures: ({ desk }) => ({ base: desk ? `${BASE}miami/textures/` : `${BASE}miami/textures-lite/`, basisPath: `${BASE}miami/basis/` }),
  // ---------------------------------------------------------------- the city
  people: { // the pedestrians (shared/city-people.js): beach wear within sight of the sand
    place: 'hot', streets: { main: 9, side: 4.5, home: 1, night: 0.6 },
    placeAt: (world) => {
      const line = world.data.roads.filter((r) => r && r.n === 'Ocean Drive' && r.p && !/foot|path/.test(r.c || '')).flatMap((r) => r.p);
      return (x, z) => (line.some((p) => Math.abs(p[0] - x) < 70 && Math.abs(p[1] - z) < 70) ? 'beach' : null);
    },
  },
  map: { url: MIAMI_MAP_URL, prepare: prepareMiamiData, area: {} }, // phones: only the area round the car (samples/shared/travel/area.js)
  travel: { title: 'Greater Miami', names: { Downtown: 'Downtown Miami' } }, // the map's starts (area.json) as destinations on the full map
  landmarks: `${BASE}miami/landmarks/`, // the fourteen hand-built buildings, windows lit with the city's (samples/shared/city-landmarks.js)
  trimMemory: { dropPlacement: true }, // the load's placement lists go and the collision boxes are packed (59 MB of them to about 18; ?keepcpu keeps all)
  clearLoad: true, // (some 2 GB of the load's garbage, cleared before the start card)
  signs: `${BASE}miami/signs/`, // its brands and places (names.json; world/Signs.js): crowns on the towers, LED screens on Collins Avenue (dress.js)
  time: 'dusk',
  // Miami's Blender cars (fleet.js) in the desktop traffic and on the car cards (phones keep the code-built fleet and
  // the hero car and skip their downloads; the mix ignores a type that is not loaded)
  models: ({ desk }) => (desk ? MIAMI_FLEET.types : []),
  traffic: ({ Q }) => ({ ...TRAFFIC[Q.tier], mix: MIAMI_FLEET.mix() }),
  world: async (game) => { const [plugins, sheet] = await Promise.all([miamiPlugins(game), plantSheet(game, 'subtropical', `${BASE}miami/plants/sheet.webp`)]); return miamiWorldOptions({ q: game.S, camera: game.camera, flag: game.flag, plugins, sheet }); },
  lightSlots: 128, // neon 0..95, the car 100..106
  load: loadMiami,
  postfx: miamiPostFX,
  // dusk / night: the moon's near shadow map every 3rd frame (the far cascades are round-robin in the Atmosphere)
  shadows: { nearEvery: 3 },
  start: miamiStart,
  dress: dressMiami,
  // ---------------------------------------------------------------- the drive
  cars: ({ desk }) => [HERO, ...(desk ? MIAMI_FLEET.cars.map(drivable) : [])],
  input: { actions: ACTIONS, assist: false },
  onInput: ({ input, hud, sound }) => {
    const m = input.map;
    if (m.justPressed('mute')) hud.flash.show(sound.toggleMute() ? 'MUTED' : 'SOUND ON');
    if (input.toggleHelp) hud.toggleHelp();
  },
  rig: {
    options: { minY: 0.6, thinKinds: [3, 'vehicle'], shakeScale: 0.7 },
    tune: (rig) => {
      Object.assign(rig, { distMin: 7.6, distMax: 8.8, heightMin: 2.2, heightMax: 2.6, fovMin: 45, fovMax: 70, speedForMax: 62 });
      rig.offsets.hood.set(0, 1.12, -0.6);
      rig.offsets.cockpit.set(-0.36, 1.08, 0.1);
    },
  },
  hud: (game) => new HUD(game),
  sound: miamiSound,
  props: miamiProps, propTypes: MIAMI_TYPES,
  streets: { keep: (r) => !/^(footway|path|cycleway|steps)$/.test(r.c), name: duneName, reset: duneReset },
  messages: { reset: 'BACK ON THE ROAD', edge: 'ROAD ENDS · R TO TURN BACK' },
  life: LIFE, // building sites, road works, sirens, markets (../shared/street-life.js; ?nolife)
  bench: miamiBench,
  ready: (game) => { const { player, loose, ...rest } = game; window.__miami = { ...rest, ...game.dress, car: player, props: loose, atmo: game.world.atmo, quality: game.Q }; },
});
