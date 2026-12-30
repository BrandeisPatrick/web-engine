// Runs every headless suite (`npm test`): each file is a standalone Node script that exits non-zero on failure; suites
// that build world geometry need the no-op canvas shim. The suites run in parallel, a pool of (CPUs - 1) processes
// (`--jobs=N` to change it, `--jobs=1` runs them one by one), and each suite's output is printed in one block when it
// ends. `slow` suites start first, so the longest one does not start last. `gb` is a suite's peak memory where it is
// over 1.5 (a whole city built; read with process.resourceUsage()): only as many run at once as the machine holds. `alone` suites run one at a time after the
// pool, on a quiet machine, because a loaded one moves a reading they hold to a tight limit:
//   - CPU work timed against a limit under 10x its idle reading (on an M4 with every suite in the pool, car-visual's
//     sedan build took 172 of its 400 ms, 78 idle; every other timed check stayed at least 6x under its limit);
//   - a retained heap (heapUsed after gc, one reading) held to a few KB: heapUsed counts code space, and under load a
//     background compile can finish inside the window (dyn-soft read 1.38 KB of its 1 KB once, -0.08 otherwise).
//     The GC-free windows of test/helpers/alloc.mjs count bytes per call over hundreds of calls or more: they held.
// Mark a new suite `alone` by the same rules. Add new suites here, keep car-sim first (it is the determinism gate for
// the roadster vehicle model).
import { spawn } from 'node:child_process';
import { closeSync, existsSync, mkdtempSync, openSync, readFileSync, rmSync } from 'node:fs';
import { availableParallelism, tmpdir, totalmem } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const SHIM = here('./helpers/dom-shim.mjs');
// A suite over the four baked maps runs once a city, each in a process of its own: maps this size do not fit one after
// the other in one process's memory.
const eachCity = (file, more = {}) => Object.entries({ atlanta: 1.5, chicago: 5.4, miami: 3.9, nyc: 3.8 }).map(([city, gb]) => ({ file, shim: true, args: [`--city=${city}`], name: `${file} on ${city}`, gb, ...more }));
const NYC_HILLS = ['--city=nyc', `--terrain=${here('../samples/public/nyc/map/terrain.bin.gz')}`]; // the ground its page draws
const SUITES = [
  { file: 'car-sim.mjs' },
  { file: 'world-build.mjs', shim: true },
  // open roofs (filling stations, carports): their heights and posts
  { file: 'canopies.mjs', shim: true },
  // the city kit's downloads try again when a server is busy or the connection drops
  { file: 'retry.mjs' },
  { file: 'world-lights.mjs', shim: true },
  ...eachCity('world-bridges.mjs'),
  // rail crossings (standard 2.1d): no gap in a track over a road, a cutting or water; rail decks at their clear height
  ...eachCity('rail-crossings.mjs'),
  // every raised deck holds a car (standard 2.5): a barrier collider wherever a drop is beside a deck's edge, the city car driven into them
  ...eachCity('deck-barriers.mjs'),
  // a map's own word on which freeway ways go down into a cutting or up a viaduct, and a ramp's barriers over one (world/Cutting.js)
  { file: 'cut-flags.mjs', shim: true },
  // freeway merges, exits and lane tapers (world/RoadMerges.js): lane lengths, flush tapers, gores, edges, decks, traffic
  { file: 'road-merges.mjs' },
  // road markings read from the map (world/RoadMarkings.js, standard 1.6): turns, stop bars, yield lines, box, bus lane
  { file: 'road-markings.mjs' },
  // a hilly map's ground (world/TerrainPages.js, GroundLod.js): packed heights, pages, level pads, no holes, nothing pierced
  { file: 'terrain.mjs', shim: true },
  // New York as its page builds it, on its real ground (the runs without it build every map flat)
  ...['world-bridges.mjs', 'deck-barriers.mjs', 'buried-roads.mjs', 'road-smoothness.mjs'].map((file) => ({ file, shim: true, args: NYC_HILLS, name: `${file} on New York's hills`, gb: 4.6 })),
  // the pedestrians (world/People.js, StreetPeople.js): the kit's files, dressing, the clips' feet, walks, crossings, clear of cars
  { file: 'people.mjs', shim: true },
  { file: 'road-pieces.mjs' },
  { file: 'road-relief.mjs' },
  // the map builder's outlines (tools/bake-map.mjs --area, --add): the cut, the ends, the facilities, an add that moves nothing
  { file: 'bake-area.mjs' },
  // its data from a downloaded extract in place of the servers, and a coast that grows with the map
  { file: 'osm-local.mjs' },
  // the synthetic metro map of tools/checks/map-scale.mjs: the same seed the same map, Atlanta's densities
  { file: 'metro-map.mjs' },
  // the world standard on the four baked cities: road widths, ramps, car-park lanes, buildings off the paved width
  { file: 'world-standard.mjs' },
  // one surface on each spot of road (standard 1.7) on the four baked cities, as their games build them
  ...eachCity('road-overlaps.mjs', { slow: true }),
  // no road under the ground (standard 2.1c): no ground, lawn, car park or plaza drawn over a road or over it beside its edge without a wall
  ...eachCity('buried-roads.mjs', { slow: true }),
  // every lane as flat as it is drawn (standard 1.12): steps and kinks along the wheel tracks of the four baked cities
  ...eachCity('road-smoothness.mjs', { slow: true }),
  // the freeway kit (world/Roadside.js) on the baked cities: placed where freeways are, out of every carriageway
  ...eachCity('roadside.mjs'),
  // every freeway lane and through path clear by half a car, every deck over one at its clear height, no path turning back
  { file: 'freeway-lanes.mjs', shim: true },
  { file: 'freeway-beds.mjs', shim: true },
  { file: 'atlanta-details.mjs', shim: true },
  { file: 'atlanta-metro.mjs' },
  { file: 'atlanta-mobile.mjs' },
  { file: 'atlanta-lightshow.mjs' },
  { file: 'city-drives.mjs' },
  { file: 'atlanta-regions.mjs' },
  { file: 'city-area.mjs' }, // the same for every city: the regions round the car, starts, routes
  { file: 'atlanta-frontages.mjs' },
  { file: 'atlanta-graphics.mjs' },
  { file: 'atlanta-architecture.mjs' },
  { file: 'atlanta-homes.mjs', shim: true },
  { file: 'atlanta-spacing.mjs' },
  // gas stations, drive-throughs and large stores: map/sites.json against the maps, the models at both levels
  { file: 'atlanta-sites.mjs' },
  { file: 'atlanta-traffic.mjs', shim: true },
  ...eachCity('verge.mjs'),
  // a map that is not a square (city.json v2): the paged raster, the charted area and its edge wall, the v2 fields, a fixture built
  { file: 'map-outline.mjs', shim: true },
  // its edge (world/Edges.js): closures on the wall's line, the fence, designed ends, traffic cut, roads drawn on, land past it
  { file: 'map-edges.mjs', shim: true },
  { file: 'must-keep.mjs' }, // a city's must-keep list on its map (tools/checks/must-keep.mjs): Atlanta's holds, a road taken out fails, one-way and length on the road graph
  // the far city past the streamed tiles: a box per building hidden while its tile is built, far cars along the motorways
  { file: 'far-city.mjs' },
  { file: 'tile-prewarm.mjs' },
  { file: 'map-regions.mjs' }, // the map as an index plus region files (tools/split-map.mjs, world/MapRegions.js): the four cities split and assembled again
  { file: 'layers.mjs' }, // engine, toolchain and game kept apart (docs/bigmaps/layers.md): no layer crossing past test/fixtures/layer-baseline.json
  { file: 'map-contracts.mjs' }, // every file between the map stages and the engine against its versioned schema (tools/map/schemas/), a broken copy of each fails naming the field
  { file: 'map-pipeline.mjs' }, // the map toolchain (tools/map/run.mjs): status, dry run, cached stages that re-run only on a changed input, the generated tool docs
  // the ground where the driver looks (world/Ground.js) on Atlanta and New York: car park bays, accessible bays,
  // decals off the surface, no sidewalk at kerb height over a driveway
  { file: 'ground.mjs', shim: true, gb: 4.2 },
  // the building facade kit (world/BuildingKit.js): its rules name only pieces it has, kit off builds as before, pieces inside their walls
  { file: 'building-kit.mjs' },
  { file: 'building-looks.mjs' }, // ?buildings=<look>: every shader patch point found in the facade sets, the kit and the cities' own patches
  { file: 'party-walls.mjs' },
  // the street furniture kit (world/StreetKit.js) in Props: pieces for every Furniture.js type, nothing in a carriageway,
  // crossing or driveway, colliders, the same placement on every build, the kit off as before
  { file: 'street-kit.mjs', shim: true, gb: 6.1 },
  // Atlanta's landmark models against its map: names, origins, files, no generated block left inside one
  { file: 'landmarks.mjs' },
  // cluster LOD (tools/cluster-lod.mjs, render/ClusterLOD.js): errors monotone up the hierarchy, the finest cut is the
  // model, every cut sealed (no crack at a group border), the file reads back as built, culling and hysteresis
  { file: 'cluster-lod.mjs' },
  // world standard 9: Atlanta's invented names against the deny list (spelling and sound), keyed to its map; the deny
  // list read by no game file
  { file: 'names.mjs' },
  // the brands' signs (world/Signs.js): kit sign faces proud of the frame, one brand per shop, chains a few times,
  // neon bands, every city's atlas complete, tower names and LED screens placed
  { file: 'signs.mjs' },
  { file: 'building-designs.mjs' },
  // alone: 1e6 event emits in 21 ms idle, limit 150 (44 under load)
  { file: 'core.mjs', alone: true },
  // the Engine's start-up and failure paths: warmUp (dt 0, no fixed step, GPU fence polled), lost context, frame errors
  { file: 'engine-start.mjs' },
  // the pixel-store shadow on the Engine's context: unpack getParameter answered in the page, the same calls and values
  { file: 'pixel-store.mjs' },
  // adaptive resolution on modelled frames: a stalled frame keeps its ratio, steps that do not help are undone and
  // back off, the ratio climbs back (also under vsync, by probes)
  { file: 'adaptive-resolution.mjs' },
  { file: 'frame-rate.mjs' },
  { file: 'look-stats.mjs' },
  { file: 'memory.mjs' },
  // render/CulledBatch.js: the same draws as three's BatchedMesh in every pass, a draw list uploaded only when it changed;
  // MeshChunker's TileBatch: the same draws, order and detail as separate tile meshes
  { file: 'occlusion.mjs' },
  { file: 'part-draw.mjs' },
  { file: 'kit-draw.mjs' },
  { file: 'lenses.mjs', shim: true }, // signal lenses in the view and in sight, one by one
  { file: 'culled-batch.mjs' },
  // the load's worker jobs (core/WorkerPool.js, world/load.worker.js) on real threads against the page's own path, and its
  // shortcuts (bounds, hash questions, kept road parts, claims, a traffic worker still building) against the plain way
  { file: 'load-workers.mjs', shim: true },
  { file: 'load-shortcuts.mjs', shim: true },
  // Vegetation's near split: the cells round the camera give the whole walk's set; thinTo leaves trees out evenly
  { file: 'near-trees.mjs' },
  { file: 'planting.mjs' },
  { file: 'map-pack.mjs' },
  { file: 'hill-surfaces.mjs' },
  // the allocation gates' helper (test/helpers/alloc.mjs): a window below its floor is retried, and fails when it stays
  { file: 'alloc-helper.mjs' },
  { file: 'texture-manifest.mjs' },
  // world: the high-detail vehicle level (lod 'hd'), with LOD 0 / 1 pinned byte-identical
  { file: 'vehicles-hd.mjs', shim: true },
  // createCarVisual: every HD type, wheels on the physics within 1 cm, a 10 s drive, lamps, contact shadow
  // (alone: each type builds in under 400 ms, 78 idle, 172 under load)
  { file: 'car-visual.mjs', alone: true },
  { file: 'vehicle-model.mjs' },
  // van liveries: the data, the weighted picker, a cell per (body, livery) on the real van files, the instance colour
  { file: 'liveries.mjs' },
  // the starters' scenery (world/Scenery.js): country road, park corner, ground cover, road paint; colliders, determinism
  { file: 'scenery.mjs' },
  // one well-made person (world/Person.js), its baker and the baked avatar (samples/public/avatars)
  { file: 'person.mjs' },
  { file: 'park-kit.mjs' },
  // quality tiers (desktop / mobile): device recommendation, ?quality= / stored precedence, preset merge
  { file: 'quality.mjs' },
  { file: 'graphics.mjs' },
  // ui: the game shell's state machine and saved settings (the DOM half is test/browser/shell.mjs)
  { file: 'shell.mjs' },
  // ui: the Minimap on a recording canvas: the old look without the new options, fills, road classes, frames, blips,
  // the route, no allocation per update
  { file: 'minimap.mjs' },
  { file: 'assets.mjs' },
  { file: 'rigs.mjs' },
  // camera feel: options off = main's poses (camera-feel-ref.json), road feel, trauma, landing dip, sprint FOV
  { file: 'camera-feel.mjs' },
  { file: 'character-input.mjs' },
  // drive feel: steering assist with and without on ROAD_CAR_SPEC (lock, handbrake catch, slalom, turning circle), rumble values
  { file: 'steering-assist.mjs' },
  // the Gearbox: shifts through the gears with a torque cut and a rev drop, cruise in top gear, braking down to first
  { file: 'gearbox.mjs' },
  { file: 'anim.mjs' },
  { file: 'character-sim.mjs' },
  // dynamics (0.6.0): shapes -> broadphase -> narrowphase -> xpbd/joints -> world -> queries/bridge -> worker protocol
  { file: 'dyn-shapes.mjs' },
  { file: 'dyn-broadphase.mjs' },
  { file: 'dyn-narrowphase.mjs' },
  // alone: retained heap over 4800 substeps under 4 KB
  { file: 'dyn-joints.mjs', alone: true },
  { file: 'dyn-world.mjs', slow: true },
  { file: 'dyn-bridge.mjs', shim: true },
  { file: 'dyn-serialize.mjs' },
  // world: LooseProps (cones, drums, barriers a car knocks over) and roadworks(): hits, rest, determinism, allocation
  { file: 'loose-props.mjs' },
  // a city's street life: where its sites stand on the four maps (no open lane blocked), every scene built; the traffic's merges, shut streets, siren
  { file: 'street-life.mjs', shim: true },
  { file: 'street-life-traffic.mjs' },
  // render (0.7.0)
  { file: 'gpu-particles.mjs', shim: true },
  // skid marks and tyre smoke from wheels[i].slideHeat (TyreFx): clean corner leaves nothing, a slide marks and smokes
  { file: 'tyre-fx.mjs', shim: true },
  { file: 'clustered.mjs' },
  { file: 'shadows.mjs' },
  // cached shadow maps (shadows.cache): rebuilds by reason, the copy offset, moving casters, a freed tile's casters gone
  { file: 'shadow-cache.mjs' },
  // directional lights black at the pixel skip their BRDF (shadows.skipUnlit)
  { file: 'skip-unlit.mjs' },
  { file: 'postfx-options.mjs' },
  // the weathering material patch: builds, deterministic, zero is identity, unpatched materials unchanged
  { file: 'surface-detail.mjs' },
  // PostFX renderScale (temporal upscaling): sizes, defines, scale-1 texts pinned, sequences, allocation
  { file: 'render-scale.mjs' },
  { file: 'gbuffer-chunks.mjs' },
  // render (0.8.0): screen-space reflections + AO normals, volumetrics, motion blur / DoF / LUT, water refraction
  { file: 'ssr-ao.mjs' },
  { file: 'volumetric.mjs' },
  { file: 'blur-dof-lut.mjs' },
  { file: 'water.mjs', shim: true },
  // physics (0.9.0): particles / cloth / rope, soft bodies, coupling + buoyancy, fracture, character dynamics, ragdoll
  { file: 'dyn-cloth.mjs', slow: true },
  { file: 'cloth-mesh.mjs' },
  // alone: retained heap over 500 steps under 1 KB
  { file: 'dyn-soft.mjs', alone: true },
  // alone: the cloth collider step in under 20 ms (4 idle); the hooks' retained heap under 4 KB
  { file: 'dyn-buoyancy.mjs', alone: true },
  { file: 'dyn-fracture.mjs', slow: true },
  { file: 'character-dyn.mjs' },
  { file: 'ragdoll.mjs', shim: true },
  // the Miami drive sample: its road-car spec (samples/miami-drive/spec.js) on the VehicleController
  { file: 'miami-car.mjs' },
  // the Night NYC drive sample: its engine options (traffic fleet mix and the spawn area, TrafficSim) and its cars
  // (samples/nyc-night/cars.js) on the VehicleController
  { file: 'nyc-traffic-mix.mjs' },
  { file: 'nyc-cars.mjs' },
  // how every drivable car brakes, turns and pulls, and how the traffic stops (targets: test/fixtures/drive-targets.json)
  { file: 'drive-targets.mjs' },
  { file: 'traffic-brakes.mjs' },
  { file: 'ramp-heights.mjs' },
  // the asset catalogue (tools/catalog-assets.mjs): every samples/public file covered, entries resolvable, credits
  // complete, catalog.json and docs/ASSETS.md current
  { file: 'asset-catalog.mjs' },
  // agent usability: ROAD_CAR_SPEC, loadTextureSet role keys / warnings, missing-clip errors, addStaticBox object
  // forms, NearestLights from the render layer, PoseInterpolator
  { file: 'agent-usability.mjs' },
  // audio (sound kit): the DSP and every preset measured (peak, DC, ends / loop seam, centroid band, seeds), the voice
  // policy and the mixer graphs on a fake AudioContext, SoundBank / analyseMix without Web Audio
  { file: 'audio-dsp.mjs' },
  { file: 'audio-voices.mjs' },
  { file: 'audio-bank.mjs' },
  // the command line for agents (tools/agent) and the scenes embedded in web pages (src/web), without a browser
  { file: 'agent-tools.mjs' },
  { file: 'embed.mjs' },
  // the docs (README.md, ENGINE.md, AGENTS.md, docs/HOWTO.md) name only paths, links and exports that exist
  { file: 'docs.mjs' },
  // the Node-capable recipes of docs/HOWTO.md (test/howto/recipes.js) run and do what they say
  { file: 'howto.mjs' },
];
const jobs = /^--jobs=(\d+)$/.exec(process.argv.find((a) => a.startsWith('--jobs=')) || '');
const JOBS = Math.max(1, jobs ? +jobs[1] : availableParallelism() - 1);
const logs = mkdtempSync(join(tmpdir(), 'vibe-test-'));
const failures = [];
let ran = 0;

// One suite, its output into a file (a file is written synchronously, a pipe on macOS is not: a suite's last lines
// before process.exit() could be lost), printed whole when the suite ends.
function run(s) {
  const file = here(`./${s.file}`), name = s.name || s.file;
  if (!existsSync(file)) { console.log(`skip  ${s.file} (missing)`); return; }
  const log = join(logs, `${name}.log`), fd = openSync(log, 'w'), t = performance.now();
  const child = spawn(process.execPath, [...(s.shim ? ['--import', SHIM] : []), file, ...(s.args || [])], { stdio: ['ignore', fd, fd] });
  closeSync(fd);
  return new Promise((done) => child.on('close', (code, signal) => {
    const ms = Math.round(performance.now() - t);
    process.stdout.write(readFileSync(log, 'utf8'));
    ran++;
    if (code !== 0) { failures.push(name); console.log(`FAIL  ${name} (exit ${code ?? signal}, ${ms} ms)`); } else console.log(`ok    ${name} (${ms} ms)`);
    done();
  }));
}
// The suites, at most n at a time and only as many as the memory holds (a suite's `gb`, else 1): the next in the order
// given that fits, any suite when nothing runs.
const ROOM = Math.min(totalmem(), process.constrainedMemory?.() || Infinity) / 2 ** 30 * 0.72;
function pool(suites, n) {
  const queue = [...suites], gb = (s) => s.gb || 1;
  let busy = 0, used = 0;
  return new Promise((done) => {
    const next = () => {
      while (busy < n && queue.length) {
        const i = busy ? queue.findIndex((s) => used + gb(s) <= ROOM) : 0;
        if (i < 0) break;
        const [s] = queue.splice(i, 1), end = () => { busy--; used -= gb(s); next(); };
        busy++; used += gb(s);
        const r = run(s); if (r) r.then(end); else { busy--; used -= gb(s); }
      }
      if (!busy && !queue.length) done();
    };
    next();
  });
}

const t0 = performance.now();
const alone = SUITES.filter((s) => s.alone), rest = SUITES.filter((s) => !s.alone);
await pool([...rest.filter((s) => s.slow), ...rest.filter((s) => !s.slow)], JOBS);
await pool(alone, 1);
rmSync(logs, { recursive: true, force: true });
console.log(`\n${ran - failures.length}/${ran} suites passed in ${Math.round(performance.now() - t0)} ms (${JOBS} at a time, then ${alone.length} alone)`);
if (failures.length) console.log(`failed: ${failures.join(', ')}`);
process.exitCode = failures.length ? 1 : 0; // no process.exit(): it could cut off the output still being written
