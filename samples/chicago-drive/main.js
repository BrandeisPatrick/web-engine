// Chicago, the Loop on a clear cold morning: a drive on the city kit (samples/shared/city-game.js: the game shell,
// quality tiers, engine, world, post-processing, the car, input, camera, sound, loose props, the bench harness). The
// Loop baked from OpenStreetMap (samples/public/chicago/map/city.json, tools/bake-map.mjs around 41.8825, -87.6297:
// 2.3 km east-west by 2.85 km, from the South Branch to the lake and from Grand Avenue to Roosevelt Road, with the
// river, Lake Michigan and the elevated "L" added by tools/bake-lake-el.mjs from the same data). The
// three things that say Chicago from a car: the river under its bridges (every street deck over it drivable), the lake
// at the end of the streets east, and the L over Lake, Wabash, Van Buren and Wells (el.js: steel bents at the kerbs,
// girders, the tracks; the car drives under it). This file is the city's settings; its look is dress.js, its bench
// views poses.js, its HUD hud.js. The car starts on Lake Street under the L, heading east for Wabash and its river
// bridge. Road works in Lake Street's parking lane ahead; the edge of the baked map is a wall; R puts the car back on the nearest street.
// Query: ?quality=desktop|mobile, ?autostart=1, ?bench=1&size=WxH (window.__sample: poses el / bridge / lake),
// ?t=<hours>|<preset>, ?notraffic, ?nostream=1, ?noel, ?nofx=1, ?profile=N. window.__chicago for the console.
import { startCity } from '../shared/city-game.js';
import { cityFleet, drivable } from '../shared/fleet.js';
import { MAP_URL, MORNING, chicagoWorld, chicagoPostFX, chicagoStart, dressChicago } from './dress.js';
import { chicagoBench } from './poses.js';
import { HUD, applyTheme } from './hud.js';
import { LIFE } from './life.js';

const F = cityFleet('chicago-drive'); // Chicago's Blender cars (samples/shared/fleet.js)

startCity({
  name: 'chicago-drive', tag: 'chicago',
  shell: {
    title: 'Chicago', subtitle: 'The Loop on a clear cold morning.', loading: 'Raising the L…',
    controls: [['W S', 'Drive, brake'], ['A D', 'Steer'], ['Space', 'Handbrake'], ['R', 'Back on the street']],
    touchHelp: 'Left thumb steers; GAS, BRK and HB on the right',
  },
  theme: applyTheme,
  // ---------------------------------------------------------------- quality tiers (this demo's budgets as overrides)
  quality: {
    storageKey: 'vibe.quality.chicago',
    overrides: {
      desktop: {
        engine: { maxPixelRatio: 1.5, adaptiveResolution: true }, // 2268x1473 on a 14" Retina, as the other cities
        // a high sun: crisp shadows, the far map every 4th frame; soft filtering and the finest AO: the lightest city has the room
        shadows: { cascades: 2, kernel: 'pcf', farInterval: 4 },
        postfx: { ssr: { scale: 0.4, steps: 20, maxRoughness: 0.45, maxDistance: 100, thickness: 0.6, jitter: false, denoise: 4, interval: 2 }, volumetric: false, ao: { samples: 16, maxPixels: 1e6 } },
        lights: { clustered: false }, // daylight: no lamps to light
        // occlusion off: under the L (pose el, 40 m on, turned 0.6 rad left) it hid a detail cell's near walls that show a few pixels; cause not found yet
        world: { streamRadius: 900, streamSpawn: 600, traffic: 90, trafficHd: { count: 8, radius: 40, tris: 320000, midCount: 24, midRadius: 90, midTris: 230000, parked: true }, occlusion: false },
      },
      mobile: {
        engine: { maxPixelRatio: 1.25, adaptiveResolution: true },
        shadows: { cascades: 1, kernel: 'fast', singleMapSize: 1024, single: 60 }, // 60 m and the parked cars below in Props' batch: the el view near 1.25 M triangles (ceiling 1.3 M)
        lights: { clustered: false },
        world: { streamRadius: 450, streamSpawn: 400, traffic: 30, trafficHd: { count: 0, midCount: 4, midRadius: 30, parked: false } },
      },
    },
  },
  engine: { far: 3600, fov: 62 },
  // ---------------------------------------------------------------- the city
  map: { url: MAP_URL },
  landmarks: `${import.meta.env.BASE_URL}chicago/landmarks/`, // the fifteen hand-built buildings (samples/shared/city-landmarks.js)
  signs: `${import.meta.env.BASE_URL}chicago/signs/`, // its brands and places (names.json; world/Signs.js): the shop fronts, the towers' names
  // no photo sets, nothing to download: every facade and ground layer drawn on the GPU at load (render/MaterialSynth.js)
  textures: () => ({ base: `${import.meta.env.BASE_URL}miami/textures-lite/`, synth: true }),
  time: MORNING,
  world: chicagoWorld,
  models: ({ desk }) => (desk ? F.types : F.cars.map((c) => c.type)), // phones: only the drivable cars
  // far: cars on the lakefront drive (a trunk road: minRank 5) past the simulated ones (world/FarTraffic.js; ?nofar)
  traffic: ({ desk }) => ({ mix: F.mix({ taxi: 0.08, bus: 0.05, pickup: 0.03 }), area: { recycleRadius: desk ? 320 : 260, spawnRadius: desk ? 250 : 200 }, far: { spacing: 280, max: desk ? 100 : 60, minRank: 5 } }),
  postfx: chicagoPostFX,
  start: chicagoStart,
  dress: dressChicago,
  // ---------------------------------------------------------------- the drive
  cars: F.cars.map(drivable),
  rig: { options: { thinKinds: [2, 3, 'vehicle', 'el'], feel: 'road' } },
  hud: (game) => new HUD(game),
  roadWorks: 'West Lake Street',
  messages: { edge: 'EDGE OF THE LOOP · R TO TURN BACK' },
  life: LIFE, // building sites, road works, sirens, markets (../shared/street-life.js; ?nolife)
  bench: chicagoBench,
  ready: (game) => { const { player, ...rest } = game; window.__chicago = { ...rest, ...game.dress, car: player, atmo: game.world.atmo, quality: game.Q }; },
});
