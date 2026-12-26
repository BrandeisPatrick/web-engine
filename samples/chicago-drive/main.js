// Chicago on a clear cold morning: a drive on the city kit (samples/shared/city-game.js: the game shell, quality tiers,
// engine, world, post-processing, the car, input, camera, sound, loose props, the bench harness). Baked from
// OpenStreetMap (samples/public/chicago/map/city.json, tools/bake-map.mjs around 41.8825, -87.6297, its outline
// area.json): the Loop, and round it the city from Wrigleyville to Bronzeville and from the lake to Western Avenue,
// 16.7 km north to south. The lake, the river's branches and the elevated "L" come from the same data
// (tools/bake-lake-el.mjs), what is made of the expressways and railways is tools/design.mjs and map-edits.json. What
// says Chicago from a car: the river under its bridges (every street deck over it drivable), the lake at the end of
// the streets east and along Lake Shore Drive, and the L (el.js: steel bents at the kerbs, girders, the tracks; the
// car drives under it). This file is the city's settings; its look is dress.js, its bench views poses.js, its HUD
// hud.js. The car starts on Lake Street under the L, or at the place picked on the start card or the full map (?start=<name-with-dashes>); the map's
// edge is closed with barriers; R puts the car back on the nearest street.
// Query: ?quality=desktop|mobile, ?autostart=1, ?bench=1&size=WxH (window.__sample: poses.js), ?start=<name>, ?phone,
// ?t=<hours>|<preset>, ?notraffic, ?nostream=1, ?noel, ?nofx=1, ?profile=N. window.__chicago for the console.
import { startCity } from '../shared/city-game.js';
import { cityFleet, drivable } from '../shared/fleet.js';
import { MAP_URL, MORNING, chicagoWorld, chicagoPostFX, chicagoStart, dressChicago } from './dress.js';
import { prepareChicago } from './districts.js';
import { chicagoBench } from './poses.js';
import { HUD, applyTheme } from './hud.js';
import { LIFE } from './life.js';

const F = cityFleet('chicago-drive'); // Chicago's Blender cars (samples/shared/fleet.js)

startCity({
  name: 'chicago-drive', tag: 'chicago',
  shell: {
    title: 'Chicago', subtitle: 'From Wrigleyville to Bronzeville on a clear cold morning.', loading: 'Raising the L…',
    controls: [['W S', 'Drive, brake'], ['A D', 'Steer'], ['Space', 'Handbrake'], ['R', 'Back on the street']],
    touchHelp: 'Left thumb steers. Right thumb: GAS, BRK (brake) and HB (handbrake)',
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
        world: { streamRadius: 580, streamSpawn: 480, traffic: { freeway: 3.5, street: 2.2 }, buildingLod: 340, buildingTile: 400, heightReach: 3, buildingCell: 320, // 400 m tiles, 320 m cells of near detail, that detail to 340 m, whole buildings to 580 m and boxes past it: the heap
          farCull: { rails: 1000, structures: 1400, edges: 1600, lenses: 700, decals: 350 }, // what is under half a pixel past these (m)
          trafficHd: { count: 8, radius: 40, tris: 320000, midCount: 24, midRadius: 90, midTris: 230000, parked: true } },
      },
      mobile: {
        engine: { maxPixelRatio: 1.25, adaptiveResolution: true },
        shadows: { cascades: 1, kernel: 'fast', singleMapSize: 1024, single: 60 }, // 60 m and the parked cars below in Props' batch: the el view near 1.25 M triangles (ceiling 1.3 M)
        lights: { clustered: false },
        world: { streamRadius: 450, streamSpawn: 400, traffic: { freeway: 2, street: 1.2 },
          // 400 m building tiles, 350 m detail cells, no shadow from window units; what is under a pixel past these (m) left out
          buildingTile: 400, heightReach: 4, windowShadows: false, looseShadows: false, buildingCell: 350, farCull: { rails: 600, structures: 550, edges: 1000, lenses: 400, decals: 220 },
          trafficHd: { count: 0, midCount: 4, midRadius: 30, parked: false } },
      },
      ultra: { postfx: { volumetric: { intensity: 0.6, density: 1.2 } } }, // the sun through the tracks of the L (off below Ultra)
    },
  },
  engine: { far: 3600, fov: 62 },
  // ---------------------------------------------------------------- the city
  people: { place: 'cold', streets: { main: 10, side: 6, home: 1.5 } }, // the pedestrians (shared/city-people.js)
  map: { url: MAP_URL, prepare: prepareChicago, area: {} }, // the districts' walls and trees (districts.js); phones: only the regions round the car
  travel: { title: 'Chicago', names: { Pilsen: 'Pilsen, 18th Street', 'Museum Campus': 'the Museum Campus' } }, // the starts as destinations on the full map
  trimMemory: { dropPlacement: true }, // the placements' editing data is not needed on the drive (?keepcpu retains it)
  clearLoad: true, // the load's garbage, cleared before the start card
  landmarks: `${import.meta.env.BASE_URL}chicago/landmarks/`, // the fifteen hand-built buildings (samples/shared/city-landmarks.js)
  signs: `${import.meta.env.BASE_URL}chicago/signs/`, // its brands and places (names.json; world/Signs.js): the shop fronts, the towers' names
  // no photo sets, nothing to download: every facade and ground layer drawn on the GPU at load (render/MaterialSynth.js)
  textures: () => ({ base: `${import.meta.env.BASE_URL}miami/textures-lite/`, synth: true }),
  time: MORNING,
  world: chicagoWorld,
  models: ({ desk }) => (desk ? F.types : F.cars.map((c) => c.type)), // phones: only the drivable cars
  // far: cars on the lakefront drive (a trunk road: minRank 5) past the simulated ones (world/FarTraffic.js; ?nofar)
  traffic: ({ desk }) => ({ mix: F.mix({ taxi: 0.08, bus: 0.05, pickup: 0.03 }), area: { recycleRadius: desk ? 340 : 260, spawnRadius: desk ? 270 : 200, minCars: desk ? 16 : 9, anticipate: true, populateOnJump: true }, far: { spacing: 280, max: desk ? 160 : 60, minRank: 5 } }),
  postfx: chicagoPostFX,
  start: chicagoStart,
  dress: dressChicago,
  // ---------------------------------------------------------------- the drive
  cars: F.cars.map(drivable),
  rig: { options: { thinKinds: [2, 3, 'vehicle', 'el'], feel: 'road' } },
  hud: (game) => new HUD(game),
  roadWorks: 'West Lake Street',
  streets: { keep: (r, st) => !r.b && !st.minor, decks: true },
  messages: { edge: 'ROAD ENDS · R TO TURN BACK' },
  life: LIFE, // building sites, road works, sirens, markets (../shared/street-life.js; ?nolife)
  bench: chicagoBench,
  // (what only the load read of the map; ?keepcpu keeps it)
  ready: (game) => { if (!game.params.has('keepcpu')) for (const k of ['pois', 'uses', 'grounds', 'platforms', 'stations', 'signals', 'lamps', 'parking', 'plazas']) if (game.world.data[k]) game.world.data[k] = []; const { player, ...rest } = game; window.__chicago = { ...rest, ...game.dress, car: player, atmo: game.world.atmo, quality: game.Q }; },
});
