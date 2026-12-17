// Atlanta drive: downtown Atlanta at golden hour, the third city on the kit (samples/shared/city-game.js: the game shell,
// quality tiers, engine, world, post-processing, the car, input, camera, sound, loose props, the bench harness). The
// map is OpenStreetMap baked around 33.7606, -84.3905 (2.8 km: Peachtree Street, Centennial Olympic Park, the State
// Capitol, the Downtown Connector; samples/public/atlanta/CREDITS.md). The drive: Fort Street north from Edgewood
// Avenue in the Old Fourth Ward runs straight into the northbound on-ramp of the Downtown Connector (about 25 s), whose
// acceleration lane merges into the freeway (world/RoadMerges.js) with the downtown towers on the left and the tallest,
// the city's tallest tower, ahead; a deceleration lane leaves for Pine Street. Road works in Fort Street's parking lane
// ahead of the start (cones, drums, barriers to knock over); the edge of the baked map is a wall; R puts the car back
// on the nearest street. This file is the settings; the look is dress.js (late-afternoon sun, haze, trees, the grade),
// the bench views poses.js, the HUD hud.js.
// Query: ?quality=desktop|mobile, ?t=golden|<hours>, ?autostart=1, ?bench=1&size=WxH (window.__sample: poses downtown /
// merge / skyline), ?notraffic, ?nostream=1, ?nofx=1, ?profile=N, ?nodesign (the buildings' looks drawn by chance in
// place of their designs, map/designs.json), ?pilot (start in the pilot region, the clock running: docs/PILOT.md; ?pilot=highway:
// on its freeway). window.__atlanta for
// the console.
import { startCity } from '../shared/city-game.js';
import { cityFleet, drivable } from '../shared/fleet.js';
import { ATL, ATL_TIME, atlantaClock, atlantaWorld, prepareAtlanta, atlantaPostFX, dressAtlanta } from './dress.js';
import { atlantaBench } from './poses.js';
import { HUD, applyTheme } from './hud.js';
import EDGES from './edges.json'; // the designed road ends (world/Edges.js; a box map ignores them)

const F = cityFleet('atlanta-drive'); // Atlanta's Blender cars (samples/shared/fleet.js)

startCity({
  name: 'atlanta-drive', tag: 'atlanta',
  shell: {
    title: 'Atlanta', subtitle: 'Golden hour downtown. Take the Connector.', loading: 'Planting the city in a forest…',
    controls: [['W S', 'Drive, brake'], ['A D', 'Steer'], ['Space', 'Handbrake'], ['R', 'Back on the street']],
    touchHelp: 'Left thumb steers; GAS, BRK and HB on the right',
  },
  theme: applyTheme,
  // ---------------------------------------------------------------- quality tiers (this demo's budgets as overrides)
  quality: {
    storageKey: 'vibe.quality.atlanta',
    overrides: {
      desktop: {
        engine: { maxPixelRatio: 1.5, adaptiveResolution: true }, // 2268x1473 on a 14" Retina, as the other cities
        // the low sun: long shadows down the streets (the far map every 4th frame: the traffic's shadows keep up)
        shadows: { cascades: 2, kernel: 'fast', farInterval: 4 },
        // a dry city: no screen-space reflections; light shafts in the low sun
        postfx: { ssr: false, volumetric: { scale: 0.25, steps: 10, maxDistance: 260, intensity: 0.45, density: 1 } },
        lights: { clustered: false }, // the lamps are off at this hour: the headlights' one spot light
        // occlusion off: measured, it saves nothing here (open streets and a freeway hide little) and costs main-thread time
        world: { streamRadius: 900, streamSpawn: 600, trafficHd: { count: 10, radius: 50, tris: 450000, midCount: 32, midRadius: 120, midTris: 440000, parked: true }, occlusion: false },
        // trees: the most drawn (the vegetation's default 12,000 left the parks' last and the bare ground's woods out)
        atl: { textures: 'textures', pbrSize: 2048, treeShadows: true, treeHero: true, casterHeight: 320, trees: 16000 },
      },
      mobile: {
        engine: { maxPixelRatio: 1.25, adaptiveResolution: true },
        shadows: { cascades: 1, kernel: 'fast', singleMapSize: 1024, single: 100 },
        lights: { clustered: false },
        // a 5 km map: 400 m building tiles (not 770 m: the map's own size over a 7 x 7 grid), their towers seen as far as
        // before, no shadow from the window units and the loose props (the shells' and the ground's cover them at 1024),
        // 350 m detail cells (the near level switches nearer its real distance), no railings past 800 m, signal lenses
        // past 700 m or sidewalks and structures past 1.5 km (under a pixel), no edge past 1 km
        world: { streamRadius: 450, streamSpawn: 400, buildingTile: 400, heightReach: 4, windowShadows: false, looseShadows: false, buildingCell: 350, farCull: { rails: 800, structures: 1500, edges: 1000, lenses: 700 }, trafficHd: { count: 0, midCount: 12, midRadius: 45, parked: true } },
        // phones: trees without shadows, a shorter shadow reach (the triangle budget)
        atl: { textures: 'textures-512', pbrSize: 512, treeShadows: false, treeHero: true, casterHeight: 160 },
      },
    },
  },
  engine: { far: 3200, fov: 62 },
  // the wall, road and ground photo sets New York ships (Poly Haven, CC0): each role's folder is the manifest's id
  textures: ({ S }) => ({ base: `${import.meta.env.BASE_URL}nyc/${S.atl.textures}/`, manifestIds: true }),
  // ---------------------------------------------------------------- the city
  map: { url: `${ATL}map/city.json`, prepare: prepareAtlanta },
  landmarks: `${ATL}landmarks/`, // the six hand-built buildings (samples/shared/city-landmarks.js)
  signs: `${ATL}signs/`, // its brands and places (names.json; world/Signs.js): the shop fronts, the towers' names
  time: ATL_TIME,
  clock: atlantaClock,
  world: async (game) => ({ ...(await atlantaWorld(game)), edges: { designed: EDGES.ends } }),
  models: ({ desk }) => (desk ? F.types : F.cars.map((c) => c.type)), // phones: only the car the player drives
  // the Blender cars only (the box truck and bus have no close-up model); how many, and the far cars along the freeways
  // to the horizon (world/FarTraffic.js), per tier: CITY_TRAFFIC in samples/shared/fleet.js
  traffic: () => ({ mix: F.mix() }),
  lightSlots: 24, // near shop and entrance downlights, written by the pilot plugin
  postfx: atlantaPostFX,
  dress: dressAtlanta,
  // ---------------------------------------------------------------- the drive
  cars: ({ params }) => F.cars.map((c) => drivable(params.has('pilot') && params.get('pilot') !== '0' && c.id === 'pickup-crew' ? { ...c, color: 0x295775 } : c)),
  rig: { options: { thinKinds: [2, 3, 'vehicle'], feel: 'road' } },
  hud: (game) => new HUD(game),
  roadWorks: 'Fort Street Northeast',
  streets: { keep: (r, st) => !r.b && !st.minor },
  messages: { edge: 'EDGE OF DOWNTOWN · R TO TURN BACK' },
  bench: atlantaBench,
  ready: (game) => { window.__atlanta = { ...game, ...game.dress, atmo: game.world.atmo, quality: game.Q }; },
});
