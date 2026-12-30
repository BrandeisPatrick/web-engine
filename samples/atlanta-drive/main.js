// Atlanta Drive. Downtown and the outlying streets share one route graph.
// Peachtree is the default. ?start=emory or another place id moves the start.
// On iOS the 3D scene covers one area at a time. M opens the whole map.
// Map data and the projection are described in samples/public/atlanta/CREDITS.md.
import { startCity, driveSound } from '../shared/city-game.js';
import { atlantaEngine } from './engines.js';
import { atlantaQuality } from './mobile.js';
import { metroMix, registerMetroFleet } from './traffic-fleet.js';
import { cityFleet, drivable } from '../shared/fleet.js';
import { ATL, ATL_TIME, atlantaClock, atlantaWorld, prepareAtlanta, atlantaPostFX, dressAtlanta } from './dress.js';
import { atlantaBench } from './poses.js';
import { HUD, applyTheme } from './hud.js';
import { arrival, loadingView } from './arrival.js';
import { finishCar } from './coachwork.js';
import EDGES from './edges.json'; // designed ends for the original downtown map only
import { LIFE } from './life.js';

const F = cityFleet('atlanta-drive'); // Atlanta's Blender cars (samples/shared/fleet.js)
const requestedCar = new URLSearchParams(location.search).get('car');

// Share the moving fleet's geometry with the closest parked cars.
const parked = { sedan: 'saloon', suv: 'crossover', pickup: 'pickup-crew', hatchback: 'nori-hatch' };

// Aim the core at the tarmac. The top rim (outer - atan(slope)) sits
// 0.72 degrees above level, below the rear glass of a nearby car.
const lowBeam = { slope: 0.78, inner: 0.605, outer: 0.675 };
// Keep the default chase view sharp at speed if the system asks for less
// motion. Decide before warm-up, so a disabled pass uses no render targets.
const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// A phone builds an area round the car: it takes the downtown map without what that area leaves out (metro/regions.js).
const map = { url: `${ATL}map/city.json.gz`, prepare: prepareAtlanta };

const city = {
  name: 'atlanta-drive', tag: 'atlanta',
  // Let a drive link suggest a starting vehicle on the first visit.
  // A returning driver's saved choice still wins.
  car: F.cars.find(c => c.id===requestedCar)?.id,
  headlights: {
    spot: { ...lowBeam, intensity: 260, decay: 1.38 },
    cluster: { ...lowBeam, rgb: [324, 306, 277], near: 12 },
    rear: { slope: .93, inner: .52, outer: 1.31, running: .12, braking: .68, reach: 3.9, setback: .055 },
  },
  shell: {
    title: 'Atlanta', subtitle: 'From Peachtree Street to Stone Mountain.', loading: history.state?.atlantaDrive ? 'Loading the next area…' : 'Planting the city in a forest…',
    controls: [['W S', 'Drive, brake'], ['A D', 'Steer'], ['Space', 'Handbrake'], ['R', 'Back on the street']],
    touchHelp: 'Left thumb steers. Right thumb: GAS, BRK (brake) and HB (handbrake)',
  },
  theme: applyTheme,
  // ---------------------------------------------------------------- quality tiers (this demo's budgets as overrides)
  quality: {
    storageKey: 'vibe.quality.atlanta',
    adjust(q) {
      atlantaQuality(q, this.overrides, { userAgent: navigator.userAgent, maxTouchPoints: navigator.maxTouchPoints,
        coarse: matchMedia('(pointer: coarse)').matches, continuing: history.state?.atlantaDrive,
        phone: new URLSearchParams(location.search).has('phone') });
      if (q.settings.atl.regional) map.url = `${ATL}map/metro/city.json.gz`;
    },
    overrides: {
      desktop: {
        engine: { maxPixelRatio: 1.5, adaptiveResolution: true }, // 2268x1473 on a 14" Retina, as the other cities
        // the low sun: long shadows down the streets (the far map every 4th frame: the traffic's shadows keep up)
        shadows: { cascades: 2, kernel: 'fast', farInterval: 4 },
        // A short reflection trace puts the actual shop windows, traffic,
        // painted signs and tree crowns into the polished parts of the road.
        // A centred pattern keeps each subpixel sample inside narrow illuminated openings.
        postfx: { ssr: { scale: 0.48, maxPixels: 520000, steps: 23, refine: 4, maxDistance: 112,
            thickness: 0.43, thicknessScale: 0.001, maxRoughness: 0.37, edgeFade: 0.135, jitter: false, denoise: 2.5 },
          motionBlur: reduceMotion ? 0 : { strength: .61, shutter: 1/36, maxBlur: 24, samples: 8 },
          taa: { stillGamma: 2.1, gamma: 0.82, blend: 0.905, motionBlend: 0.60, stableReflections: true },
          jitterPattern: [[-7, -1], [1, -5], [5, 3], [-3, 7], [-5, -3], [3, -7], [7, 1], [-1, 5]].map(([x, y]) => [x / 38, y / 38]),
          // Sample the gaps between near trees and bridge columns more closely.
          // Shorter history keeps a shaft from following the car out of shade.
          volumetric: { scale: 0.25, maxPixels: 150000, steps: 16, maxDistance: 126,
            blend: 0.81, intensity: 0.84, g: 0.74, density: 1.85 } },
        lights: { clustered: false }, // the lamps are off at this hour: the headlights' one spot light
        world: { streamRadius: 900, streamSpawn: 600, trafficHd: { count: 10, radius: 50, tris: 450000, midCount: 32, midRadius: 120, midTris: 440000, parked },
          farCull: { rails: 1200, lenses: 1200, decals: 450 } }, // what is under half a pixel past these (m)
        // trees: the most drawn (the vegetation's default 12,000 left the parks' last and the bare ground's woods out)
        atl: { textures: 'textures', pbrSize: 2048, treeShadows: true, treeHero: true, casterHeight: 320, trees: 16000 },
      },
      mobile: {
        engine: { maxPixelRatio: 1.25, adaptiveResolution: true },
        shadows: { cascades: 1, kernel: 'fast', singleMapSize: 1024, single: 100 },
        lights: { clustered: false },
        // 400 m building tiles independent of city extent, their towers seen as far as
        // before, no shadow from the window units and the loose props (the shells' and the ground's cover them at 1024),
        // 350 m detail cells (the near level switches nearer its real distance), no railings past 800 m, signal lenses
        // past 700 m, painted decals and kerb pads past 260 m or sidewalks and structures past 1.5 km (under a pixel), no edge past 1 km
        world: { streamRadius: 450, streamSpawn: 400, buildingTile: 400, heightReach: 4, windowShadows: false, looseShadows: false, buildingCell: 350, farCull: { rails: 800, structures: 1500, edges: 1000, lenses: 700, decals: 260 }, trafficHd: { count: 0, midCount: 12, midRadius: 45, parked } },
        // phones: trees without shadows, a shorter shadow reach (the triangle budget), the hills in coarser steps
        // (GroundLod.js: larger cells nearer, less far) and the exact banks of a cutting only close by
        atl: { textures: 'textures-512', pbrSize: 512, treeShadows: false, treeHero: true, casterHeight: 160, ground: { reach: 0.7, far: 2400, cutReach: 450 } },
      },
    },
  },
  engine: { far: 3200, fov: 62 },
  // the wall, road and ground photo sets New York ships (Poly Haven, CC0): each role's folder is the manifest's id
  textures: ({ S }) => ({ base: `${import.meta.env.BASE_URL}nyc/${S.atl.textures}/`, manifestIds: true }),
  // ---------------------------------------------------------------- the city
  people: { place: 'mild', streets: { main: 7, side: 3, home: 0.7 } }, // the pedestrians (shared/city-people.js)
  map,
  // The full city has tens of thousands of tree and edge placements. Only the finished
  // meshes and colliders are needed during a drive. ?keepcpu retains the editing data.
  trimMemory: { dropPlacement: true },
  clearLoad: true, // (some 2 GB of the load's garbage, cleared before the start card)
  landmarks: `${ATL}landmarks/`, // the hand-built landmarks (samples/shared/city-landmarks.js)
  signs: `${ATL}signs/`, // its brands and places (names.json; world/Signs.js): the shop fronts, the towers' names
  time: ATL_TIME,
  clock: atlantaClock,
  world: async (game) => {
    loadingView(game, ATL);
    const base = atlantaWorld(game);
    if (import.meta.env.DEV && game.params.get('map')) return { ...await base, edges: { designed: EDGES.ends } };
    const { metroWorld } = await import('./metro/index.js');
    const extend = await metroWorld(game);
    return extend(await base);
  },
  models: ({ desk }) => (desk ? F.types : F.cars.map((c) => c.type)), // phones: only the car the player drives
  // Procedural vehicles share the same traffic slots and three levels of detail.
  traffic: () => {
    registerMetroFleet();
    return { mix: F.mix(metroMix) };
  },
  lightSlots: 24, // near shop and entrance downlights, written by the street plugin
  postfx: atlantaPostFX,
  dress: dressAtlanta,
  // ---------------------------------------------------------------- the drive
  cars: () => F.cars.map(c => drivable({ ...c, engine: atlantaEngine(c), color: c.id === 'pickup-crew' ? 0x295775 : c.color })),
  sound: game => driveSound(game, { surfaces: true }),
  rig: {
    // Keep the horizon steady at speed. The suspension and follow spring
    // still respond to the road. Only impacts get a short camera kick.
    options: {
      thinKinds: [2, 3, 'vehicle'], relativeAim: true, shakeScale: 0,
      feel: reduceMotion ? { surge: 0, sway: 0, tilt: 0, heave: 0 } : 'road',
      traumaShake: reduceMotion ? { pitch: 0, yaw: 0, roll: 0 } : { pitch: .007, yaw: .007, roll: .008 },
    },
    // A closer tracking shot in town. Keep the tires in frame at rest and
    // open up the lens with road speed for the longer sight lines on I-85.
    frameCar(rig, player) {
      finishCar(player);
      const { spec, game } = player;
      const tall = Math.max(0, Math.min(1, (spec.height - 1.38) / .58));
      // The speed readout sits below the bumper on a touch screen.
      const touch = game.input.touch?.visible;
      const base = spec.length * .5 + (touch ? 3.93 : 3.35) + tall * .52;
      Object.assign(rig, { distMin: base, distMax: base + .57 + .62*tall, heightMin: 1.96 + .43*tall,
        heightMax: 2.29 + .46*tall, fovMin: touch ? 51 : 45.5, fovMax: (touch ? 56 : 51) + 5*tall, speedForMax: 70 });
    },
  },
  hud: (game) => new HUD(game),
  roadWorks: 'Fort Street Northeast',
  streets: { keep: (r, st) => !r.b && !st.minor, decks: true },
  messages: { edge: 'ROAD ENDS · R TO TURN BACK' },
  life: LIFE, // building sites, road works, sirens, markets (../shared/street-life.js; ?nolife)
  bench: atlantaBench,
  ready: (game) => {
    game.metro?.recovery?.ready();
    arrival(game,reduceMotion);
    window.__atlanta = { ...game, ...game.dress, atmo: game.world.atmo, quality: game.Q };
  },
};

// The review drive is available only on the dev server. Production builds omit its module.
if (import.meta.env.DEV && (new URLSearchParams(location.search).has('lightshow') || new URLSearchParams(location.search).get('drive') === 'atl-lightshow')) {
  import('./lightshow/index.js').then(({ lightShow }) => startCity(lightShow(city)));
} else startCity(city);
