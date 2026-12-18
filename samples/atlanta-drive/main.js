// Atlanta Drive. Downtown and the outlying street network are one continuous
// world. Peachtree is the starting point. M opens the map and full location list.
// ?start=emory (or another place id) moves the start, never the map boundary.
// Map data and the projection are described in samples/public/atlanta/CREDITS.md.
import { startCity, driveSound } from '../shared/city-game.js';
import { atlantaEngine } from './engines.js';
import { metroMix, registerMetroFleet } from './traffic-fleet.js';
import { cityFleet, drivable } from '../shared/fleet.js';
import { ATL, ATL_TIME, atlantaClock, atlantaWorld, prepareAtlanta, atlantaPostFX, dressAtlanta } from './dress.js';
import { atlantaBench } from './poses.js';
import { HUD, applyTheme } from './hud.js';
import EDGES from './edges.json'; // designed ends for the original downtown map only

const F = cityFleet('atlanta-drive'); // Atlanta's Blender cars (samples/shared/fleet.js)

// Aim the core at the tarmac. The top rim (outer - atan(slope)) sits
// 0.72 degrees above level, below the rear glass of a nearby car.
const lowBeam = { slope: 0.78, inner: 0.605, outer: 0.675 };

startCity({
  name: 'atlanta-drive', tag: 'atlanta',
  headlights: {
    spot: { ...lowBeam, intensity: 260, decay: 1.38 },
    cluster: { ...lowBeam, rgb: [324, 306, 277], near: 12 },
  },
  shell: {
    title: 'Atlanta', subtitle: 'From Peachtree Street to Stone Mountain.', loading: 'Planting the city in a forest…',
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
        // A centred pattern keeps each subpixel sample inside narrow illuminated openings.
        postfx: { ssr: false, taa: { stillGamma: 2.1, gamma: 0.82, blend: 0.905, motionBlend: 0.60 },
          jitterPattern: [[-7, -1], [1, -5], [5, 3], [-3, 7], [-5, -3], [3, -7], [7, 1], [-1, 5]].map(([x, y]) => [x / 38, y / 38]),
          // Sample the gaps between near trees and bridge columns more closely.
          // Shorter history keeps a shaft from following the car out of shade.
          volumetric: { scale: 0.25, maxPixels: 150000, steps: 16, maxDistance: 126,
            blend: 0.81, intensity: 0.84, g: 0.74, density: 1.85 } },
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
        // 400 m building tiles independent of city extent, their towers seen as far as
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
  map: { url: `${ATL}map/city.json.gz`, prepare: prepareAtlanta },
  // The full city has tens of thousands of tree and edge placements. Only the finished
  // meshes and colliders are needed during a drive. ?keepcpu retains the editing data.
  trimMemory: { dropPlacement: true },
  landmarks: `${ATL}landmarks/`, // the six hand-built buildings (samples/shared/city-landmarks.js)
  signs: `${ATL}signs/`, // its brands and places (names.json; world/Signs.js): the shop fronts, the towers' names
  time: ATL_TIME,
  clock: atlantaClock,
  world: async (game) => {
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
  rig: { options: { thinKinds: [2, 3, 'vehicle'], feel: 'road' } },
  hud: (game) => new HUD(game),
  roadWorks: 'Fort Street Northeast',
  streets: { keep: (r, st) => !r.b && !st.minor, decks: true },
  messages: { edge: 'ROAD ENDS · R TO TURN BACK' },
  bench: atlantaBench,
  ready: (game) => { window.__atlanta = { ...game, ...game.dress, atmo: game.world.atmo, quality: game.Q }; },
});
