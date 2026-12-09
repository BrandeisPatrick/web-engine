// Dev-only (not in the build; /dev/long-map.html): the city kit on the synthetic long map of
// test/fixtures/long-map.mjs, dressed as Atlanta (its roads with the cutting, ground, trees, grade, Blender cars and
// HUD; the tiers' world numbers as samples/atlanta-drive/main.js sets them), so that what a map's length costs is
// measured on the world Atlanta would grow into. tools/checks/long-map.mjs drives it.
// URL: ?km=20 (length) &angle=0 (degrees: the map turned, its bounding box grown) and the kit's own (?quality=mobile,
// ?autostart=1, ?notraffic, ...). Bench pose `stand`: the chase camera's view up the freeway from the start.
import { startCity } from '../shared/city-game.js';
import { cityFleet, drivable } from '../shared/fleet.js';
import { ATL_TIME, atlantaWorld, atlantaPostFX, dressAtlanta } from '../atlanta-drive/dress.js';
import { HUD, applyTheme } from '../atlanta-drive/hud.js';
import { longMap } from '../../test/fixtures/long-map.mjs';

const q = new URLSearchParams(location.search);
const map = longMap({ km: +(q.get('km') || 20), angle: +(q.get('angle') || 0) }), st = map.starts[0];
const F = cityFleet('atlanta-drive');

startCity({
  name: 'long-map', tag: 'long-map',
  shell: { title: 'Long map', subtitle: `${map.comment}.`, controls: [['W S', 'Drive, brake'], ['A D', 'Steer']], loading: 'Laying the freeway…' },
  theme: applyTheme,
  quality: {
    storageKey: 'vibe.quality.long-map',
    overrides: { // atlanta-drive's (traffic: its 110 and the kit's 50 freeway cars, which the kit gives Atlanta by name)
      desktop: {
        engine: { maxPixelRatio: 1.5, adaptiveResolution: true },
        shadows: { cascades: 2, kernel: 'fast', farInterval: 4 },
        postfx: { ssr: false, volumetric: { scale: 0.25, steps: 10, maxDistance: 260, intensity: 0.45, density: 1 } },
        lights: { clustered: false },
        world: { streamRadius: 900, streamSpawn: 600, traffic: 160, trafficHd: { count: 8, radius: 40, tris: 320000, midCount: 24, midRadius: 90, midTris: 230000, parked: true }, occlusion: false },
        atl: { textures: 'textures', pbrSize: 2048, treeShadows: true, treeHero: true, casterHeight: 320, trees: 16000 },
      },
      mobile: {
        engine: { maxPixelRatio: 1.25, adaptiveResolution: true },
        shadows: { cascades: 1, kernel: 'fast', singleMapSize: 1024, single: 100 },
        lights: { clustered: false },
        world: { streamRadius: 450, streamSpawn: 400, traffic: 36, trafficHd: { count: 0, midCount: 8, midRadius: 30, parked: true } },
        atl: { textures: 'textures-512', pbrSize: 512, treeShadows: false, treeHero: true, casterHeight: 160 },
      },
    },
  },
  engine: { far: 3200, fov: 62 },
  textures: ({ S }) => ({ base: `${import.meta.env.BASE_URL}nyc/${S.atl.textures}/`, manifestIds: true }),
  map: { url: URL.createObjectURL(new Blob([JSON.stringify(map)], { type: 'application/json' })) },
  time: ATL_TIME,
  world: async (game) => ({ ...await atlantaWorld(game), spawn: { at: { x: st.x, z: st.z, heading: st.h } } }),
  models: ({ desk }) => (desk ? F.types : F.cars.map((c) => c.type)),
  traffic: ({ desk }) => ({ mix: { pickup: 0.08, bus: 0.03, police: 0.02, ...F.mix() }, area: { recycleRadius: desk ? 340 : 260, spawnRadius: desk ? 270 : 200 } }),
  postfx: atlantaPostFX,
  dress: dressAtlanta,
  cars: F.cars.map(drivable),
  rig: { options: { thinKinds: [2, 3, 'vehicle'], feel: 'road' } },
  hud: (game) => new HUD(game),
  messages: { edge: 'EDGE OF THE MAP · R TO TURN BACK' },
  bench: (game) => ({
    poses: {
      stand: (cam) => { // 9 m behind the start, 2.6 m up, looking 200 m up the freeway
        const o = game.world.offset, x = st.x - o.x, z = st.z - o.z, fx = -Math.sin(st.h), fz = -Math.cos(st.h), y = game.world.getGroundHeight(x, z);
        cam.position.set(x - 9 * fx, y + 2.6, z - 9 * fz); cam.up.set(0, 1, 0); cam.lookAt(x + 200 * fx, y + 4, z + 200 * fz);
        cam.fov = 62; cam.updateProjectionMatrix();
        game.hideCar();
      },
    },
  }),
});
