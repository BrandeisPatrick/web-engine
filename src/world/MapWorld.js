// MapWorld: a composable city world built from map data (city.json contract, MapData.js) on a real terrain
// (terrain.json, Terrain.js): ground + water + shore, road network, buildings, street furniture, vegetation, parked
// and moving traffic, distant relief (farland.json), physically based sky / sun / fog (render/Atmosphere.js).
// Everything game-specific - which data to load, district style rules, species / lamp / boat rules, hand-made
// structures - comes in through options and plugins (see the constructor and ENGINE.md "MapWorld").
//
//   const world = new MapWorld({ scene, renderer, data: { mapUrl, terrainUrl, farlandUrl }, plugins: [...], ... });
//   await world.load((p, label) => ...);
//   per frame: world.update(dt, camera.position)   (or engine.addSystem(world.system({ camera })))
//   queries:   getGroundHeight(x, z, y?), queryColliders(x, z, r), getSpawn(), isLand(x, z), isCharted(x, z),
//              getMinimapData(), sunDirection, stats
//   the map's shape (MapData.js, city.json v2): charted (the area: has, edge, walls), parts, ends, starts, ground
//
// Plugins: { name, beforeBuildings?(ctx), afterBuildings?(ctx), afterProps?(ctx), clearZones?(), chunk?(world),
//            update?(dt, cameraPos, darkness, world), instance? }. Phase hooks get
//   ctx = { world, data, net, colliders, mat, tex, groundAt, renderer, offset }
// and may return an Object3D (added to world.group). After a hook, world[name] = plugin.instance ?? plugin (null if
// the hook threw; a failed plugin is skipped from then on). Order: beforeBuildings (after the road network, before
// the building builder: claim footprints with `_lm`), afterBuildings (merged buildings exist, their colliders are
// registered right after: edit merged geometry here), afterProps (street furniture exists, traffic comes next).
// clearZones() -> [{ x, z, r }] (bake frame) keeps the low-detail filler lots off those sites; chunk(world) ->
// [{ mesh, cell }] extra meshes tiled by the final MeshChunker pass. update runs after the props, before traffic.
// A plugin may build in Web Workers while the load goes on (core loadJob: warmUp waits for it); world.groundData() and
// groundQuery(data) (Terrain.js) give such a worker the world's _groundAt. The load itself hands what needs no scene to
// two (load.worker.js, `loadWorkers`): procedural texels, the verge's bare ground, the road tiles at the start, the split
// of the merged meshes; without workers, or when one fails, the same code runs in the page.
// Streaming (default with a renderer; `streaming: false` / ?nostream=1 = everything at load): building geometry is
// built per tile around the camera by a TileStreamer (world.streamer, world.buildingTiles), and so is the road surface
// (RoadPaving.js; streaming.roadTile squares within the camera's far plane: world.roadLayer); the static colliders are
// kept per sector as they are added and, from the first update on, live only near the camera (streaming.sector,
// ColliderGrid.page); the ground raster's far pages are kept packed (streaming.rasterRadius, PagedRaster.pack).
// Phase hooks then see only the tiles built at load (within streaming.spawnRadius of the spawn, plus pinned ones):
// a plugin that edits merged building geometry needs its tiles pinned (streaming.pin), or they are rebuilt unedited.
// streaming.far (opt-in): every district building is also a box in the far city (FarBuildings.js, world.farBuildings),
// shown while its tile is not built, so the city reaches the horizon past the tiles' radius.
// Traffic simulates in a Web Worker by default (Traffic.js / TrafficSim.js / traffic.worker.js).
// Lamp lights: the 8 nearest visible lamps are real PointLights (NearestLights pool, ENGINE.md Conventions); opt-in
// `lights: { clustered: true }` makes every lamp within clusteredRange of the camera a render/ClusteredLights light
// instead (world.clustered; the world updates it per frame from atmo.camera; call world.setSize on resize).
// Water refraction (opt-in, `water: { refraction: true | {...} }`, 0.8.0): the bay and pond materials see the scene
// behind their surface through a mid-frame render/SceneCopy.js (world.sceneCopy, half resolution) attached to the bay
// and pond meshes; it needs a single-sampled scene target (PostFX gbuffer: true or aa: 'fxaa', see Water.js);
// world.setSize forwards the drawing-buffer size, world.setWaterRefraction(on) switches it at runtime.
// Coordinates: world = bake frame - world.offset (the spawn point is the origin).
import * as THREE from 'three';
import { Atmosphere, TIME_PRESETS } from '../render/Atmosphere.js';
import { applyPatches } from '../render/MaterialPatches.js';
import { createMicroDetail, prepareMicroDetail, microDetail } from '../render/MicroDetail.js';
import { compressTextures } from '../render/TextureCompress.js';
import { makeAsphaltTexture, makePavingTexture, makeGroundTexture, makeGrassTexture } from '../render/TextureSets.js';
import { ColliderGrid, polygonToBoxes, PagedRaster } from '../physics/spatial.js';
import { PhysicsWorld } from '../physics/PhysicsWorld.js';
import { makeFacadeTextures, loadPbrTextures, PBR } from './FacadeTextures.js';
import { BuildingBuilder, TileBuildingBuilder, BuildingHeights, createFacadeMaterials, releaseTileBuffers } from './Buildings.js';
import { TileStreamer } from './TileStreamer.js';
import { RoadNetwork, createRoadMaterial, RBIT, SolidBuf, deckTop, deckPast, boxOf } from './RoadNetwork.js';
import { createRoadRelief, prepareRoadRelief } from './RoadRelief.js';
import { RoadPieces } from './RoadPieces.js';
import { pavedAt } from './Planting.js';
import { LawnBlades } from './LawnBlades.js';
import { createWalkMaterial, walkStyle, LAWN, layoutLot, lotDetail, GroundDecals, treePits } from './Ground.js';
import { BRIDGE, GROUND } from './standard.js';
import { Props } from './Props.js';
import { Roadside, exitSigns } from './Roadside.js';
import { KeepOut } from './StreetKit.js';
import { Walls, wallSite, deckCasters } from './WallKit.js';
import { cutPiers, solidPiers } from './DeckPiers.js';
import { buildVerge, vergeAhead } from './Verge.js';
import { buildBeds, createBedMaterial } from './FreewayBeds.js';
import { Edges } from './Edges.js';
import { FarBuildings } from './FarBuildings.js';
import { MAX_TREES } from './Vegetation.js';
import { BuildingKit } from './BuildingKit.js';
import { Terrain, GroundSurface, drapePolygon } from './Terrain.js';
import { drapeFlat } from './DrapeFlat.js';
import { PagedSurface } from './TerrainPages.js';
import { GroundLod } from './GroundLod.js';
import { DRAW_LATE } from './drawOrder.js';
import { outsideCut, tiles, wallRuns } from './Cutting.js';
import { loadMapData, prepareMapData, generateProceduralCity, assetBase } from './MapData.js';
import { mulberry32, signedArea, sanitizeRing, pointInRing, ringBounds, hashStr, clamp, lerp, landPoly, landAt, clipRing, gridAngles, quadOf } from './geom.js';
import { Traffic } from './Traffic.js';
import { createWaterMaterial, makeWaterNormalMap, setWaterRefraction as setMaterialRefraction, setWaterSceneTextures, updateWaterRefraction } from './Water.js';
import { loadJob, spareJob } from '../core/LoadJobs.js';
import { nextTask } from '../core/nextTask.js';
import { workerPool } from '../core/WorkerPool.js';
import { SceneCopy } from '../render/SceneCopy.js';
import { OcclusionCuller, ChunkCuller } from '../render/Culling.js';
import { CulledBatchedMesh } from '../render/CulledBatch.js';
import { meshParts, installPartDraw } from '../render/PartDraw.js';
import { instanceField } from '../render/InstanceField.js';
import { WindowSheet } from './WindowSheet.js';
import { createMemoryTrim, releaseStaticGeometry } from '../render/Memory.js';
import { GeometryUploads } from '../render/GeometryUploads.js';
import { Waterfront, createGroundMaterial } from './Shore.js';
import { chunkMesh, replaceWithChunks, localizeMeshOrigin, shellRanges, splitAhead } from './MeshChunker.js';

export const DEFAULT_WATER_LEVEL = -0.6;
/** Asphalt ribbons are drawn this far above the ground mesh (RoadNetwork yBase); the physics ground follows. */
export const ROAD_LIFT = 0.05;
/** Sidewalk slabs / kerb tops above the ground mesh (RoadNetwork sidewalkStrip yTop: the standard's kerb height). */
export const SIDEWALK_LIFT = GROUND.kerb.h;
const ROAD_EDGE_RAMP = 0.35; // m outside a ribbon edge over which the asphalt lift fades to the ground
const DECK_EDGE = 0.5; // m beside a deck hash entry's half width read as the deck (getGroundHeight: out to its barrier)
/** Tyre surfaces by ground class: grip multiplier, rolling-resistance multiplier, tag (see surfaceAt). */
export const SURFACES = Object.freeze({
  asphalt: { mu: 1, crr: 1, tag: 'asphalt' },
  paving: { mu: 0.95, crr: 1.3, tag: 'paving' },
  grass: { mu: 0.7, crr: 6, tag: 'grass' },
  ground: { mu: 0.85, crr: 3, tag: 'ground' },
  water: { mu: 0.12, crr: 30, tag: 'water' },
});
/** The generator a building's build draws from (record bd, its index i in data.buildings): its style and every detail. */
const buildingRnd = (bd, i) => mulberry32(((hashStr(String(bd.n || '')) * 1e9) ^ (i * 2654435761)) >>> 0);

/**
 * Streaming defaults (MapWorld `streaming` option). Building tiles = the district's base chunks (baseGrid cells) +
 * fillerCell squares of the context ring; each holds the shells (+ far-LOD shells) of the buildings centred in it. A
 * child 'detail' tile per detail cell of a district tile adds the near-LOD detail (real openings, window units) to its
 * parent's THREE.LOD inside the detail radius. See TileStreamer.js for the scheduler.
 */
export const DEFAULT_STREAMING = {
  radius: 900,          // m: tiles within this (+ reach, + altitude) are built at level 1
  keep: 250,            // m: hysteresis before a built tile is freed
  heightReach: 2.5,     // extra radius per metre of the tile's tallest building (skylines are seen from far away)...
  maxReach: 900,        // ...capped
  altitudeScale: 6,     // extra radius per metre of camera height above the ground (flight)
  openRadius: 1200,     // extra radius while the camera is over open water (nothing hides the skyline)
  detailMargin: 150,    // m: a cell's near detail is built this far before its LOD switch distance (lodDist * 1.05)
  detailKeep: 100,      // m: hysteresis before the near detail is freed again
  spawnRadius: 500,     // m: the loading screen waits for the tiles within this radius of the spawn
  budgetMs: 3,          // build time per frame
  maxConcurrent: 2,
  uploadBytesPerFrame: 6e6,
  aheadBytesPerFrame: 1e6, // of what is built and not in view yet (trimMemory; render/GeometryUploads.js)
  urgentRadius: 200,    // m: tiles this close with nothing built (teleport, reset) are built at once
  lookAhead: 1.5,       // s of camera travel that steer priorities
  fillerCell: 640,      // m: tile size in the filler ring
  fillerRadius: 3000,   // m: the low context ring is cheap (~5 MB) and seen across the bay / from the hills: keep it wide
  fillerKeep: 500,
  pin: null,            // (building, data) => true: its tile is built at load and never freed (plugin-edited geometry)
  far: false,           // true or { cell }: every district building is also a box (FarBuildings.js) shown while its tile is not built
  sector: 256,          // m: the sector grid. The static colliders are kept per sector, packed, as they are added, and
  streamColliders: false, // add building boxes to the paged grid when a tile first becomes resident
  colliderRadius: 320,  // from the first update on live only where their sector's boxes come within this of the camera
  colliderKeep: 160,    // (ColliderGrid.page, focus), let go of past this much more. 0: every collider stays live
  rasterRadius: 1500,   // m: the ground raster's 512 m pages farther than this from the camera kept packed (PagedRaster.pack,
                        // one a frame; a tile build or query there opens one again). 0: none packed
  roadTile: 2048,       // m: the road surface's tiles (RoadPaving.js; a whole number of sectors), built where they come
  roadRadius: 0,        // within this of the camera (0: roadReach(camera), every road that can be seen),
  roadKeep: 256,        // freed past this much more
  roadCell: 0,          // m: cull smaller sections within each road tile in one multi-draw (0: draw whole tiles)
  walkCell: 0,          // m: stream detailed sidewalks in cells instead of building the entire city's mesh
  walkRadius: 480,      // m from the camera to keep sidewalk cells loaded
  shellCell: 0,         // m: cull building shells inside a streamed district in the view and shadow passes
};
/** m: how far a tile's road surface reaches out of its square (a triangle belongs to the tile its centre is in). */
const ROAD_OVERHANG = 64;
const disposeRoad = m => m.isBatchedMesh ? m.dispose() : m.geometry.dispose();
/**
 * How far (m, along the ground) a perspective camera can see a road: to its far plane's corners (far x |(1, tan(fov /
 * 2) x aspect, tan(fov / 2))|: at the edge of the screen the far plane stands well past `far`), + ROAD_OVERHANG.
 * Atlanta's (far 3200, fov 62) at 16:9: 5.1 km. Infinity for a camera without a field of view.
 * @param {{ far: number, fov?: number, aspect?: number }} cam
 */
export function roadReach(cam) {
  if (!cam || !(cam.fov > 0)) return Infinity;
  const v = Math.tan((cam.fov * Math.PI) / 360);
  return cam.far * Math.hypot(1, v, v * Math.max(1, cam.aspect || 1)) + ROAD_OVERHANG;
}

/** The widest a district tile and a detail cell of the buildings get (m) unless buildings.tileSize / cellSize say. */
const TILE_MAX = 500, CELL_MAX = 360;
/** Streaming options: o.streaming (false | true | {...}); off headless (no renderer) and with ?nostream=1. */
function streamingOptions(o) {
  if (o.streaming === false || !o.renderer) return null;
  try { const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null; if (q && q.has('nostream') && q.get('nostream') !== '0') return null; } catch { /* no location */ }
  return { ...DEFAULT_STREAMING, ...(o.streaming && typeof o.streaming === 'object' ? o.streaming : {}) };
}
/** Building shell meshes that get a local origin at the tiling step (Buildings.js GeoBuf.build names). */
const PARTED = { seawalls: 30, 'pier-dressing': 30, 'beach-sand': 60, 'beach-sand-north': 60, 'dune-road-surface': 40 }; // m: merged meshes drawn by parts of that size (render/PartDraw.js)
const FIELDS = { 'context-blocks': 160, 'edge-houses': 120, 'edge-shops': 120, 'edge-clumps': 120, riprap: 60 }; // m: the squares an InstanceField of them is drawn by
const ROAD_PART = 72; // m: the squares a road tile is drawn by (TileBatch parts)
const BUILDING_SHELL_NAMES = new Set(['buildings', 'buildings-far', 'buildings-near-walls']);
const DETAIL_FAR = 160; // m at reach 1: the concrete's detail (SolidBuf.detail) is drawn on the tiles within this of the camera

const geoBytes = (g) => { let b = 0; if (!g) return 0; for (const k in g.attributes) b += g.attributes[k].array.byteLength; if (g.index) b += g.index.array.byteLength; return b; };
/** Free the GPU buffers of a streamed object tree (materials are shared; window units share their unit attributes). */
function disposeStreamed(obj) {
  let freed = 0;
  obj.traverse((m) => {
    const g = m.geometry; if (!g) return;
    if (g.isInstancedBufferGeometry) { for (const k of ['position', 'normal', 'aOff', 'aPart']) g.deleteAttribute(k); g.setIndex(null); }
    freed += geoBytes(g);
    if (m.isBatchedMesh) m.dispose();
    else g.dispose();
  });
  return freed;
}

export class MapWorld {
  /**
   * @param {object} o
   * @param {THREE.Scene} o.scene
   * @param {THREE.WebGLRenderer|null} o.renderer  (null: headless data-only use, e.g. Node sims)
   * @param {object} [o.data]  { mapUrl, terrainUrl, farlandUrl, map (preloaded city.json object), terrain (preloaded heights: terrain-codec.js decodeTerrain) }
   *        defaults `${BASE_URL}map/city.json`, `.../terrain.json`, `.../farland.json`; farlandUrl false = none
   * @param {boolean} [o.forceProcedural=false]  skip the map + terrain, build the procedural fallback city
   * @param {boolean|object} [o.terrain=true]  false = flat ground; { paged: true, maxPages, lod: GroundLod options }: the ground of a
   *        large map, worked out page by page where it is read (TerrainPages.js) and drawn at the detail the distance needs
   * @param {object} [o.procedural]  generateProceduralCity names ({ waterfrontName, center })
   * @param {object} [o.atmosphere]  render/Atmosphere.js options (sun model, looks, shadows, ...)
   * @param {number|string} [o.timeOfDay='golden']  hours 0..24 or a TIME_PRESETS name
   * @param {number} [o.waterLevel=-0.6]  flat water plane height (m); land never dips below 0
   * @param {number} [o.pbrSize=1024]  PBR texture-set resolution
   * @param {object} [o.spawn]  MapData.findSpawn options ({ road, at })
   * @param {boolean} [o.filler=true]  low-detail context ring (filler buildings + outer lots) around the district
   * @param {Array<{x,z,r}>} [o.clearZones]  extra bake-frame circles kept free of filler lots
   * @param {object} [o.roads]  RoadNetwork options ({ deckHolds, cut, bridgeRules, bascule }, rail: the tracks' decks, RailDecks.js: true, or 'steel' for steel girders) and the road surface's (RoadMaterial.js: detail = false
   *   for a phone's cheaper surface, freeway: 'concrete' for concrete motorways, concrete: 'cast' for bridges of smooth cast concrete, wear: true for worn roads, markings:
   *   the city's marking style, 'nyc' or 'atlanta' (RoadMarkings.js MARKING_STYLES: crosswalks, bus lanes, box hatching);
   *   cut: true, or { at: [x, z] }: the bake-frame point the cutting's cells are laid from (the bake centre by default),
   *   relief: true for a street surface with depth (WORLD_STANDARD 10: lips at patches and cuts, the crown and gutter as
   *   a shape, cracking and potholes from a relief layer drawn at load, RoadRelief.js; manhole covers, valves and kerb
   *   inlets as placed pieces in place of the flat ones, RoadPieces.js, world.pieces). 'async' requests the same
   *   surface with a non-blocking readback while the rest of the world loads.
   *   viaduct: true: a freeway's deck reads as a built viaduct (girders under its slab, bents with a cap beam, low
   *   approaches closed by walls down to the ground and an abutment face: RoadNetwork.deckStructure; WORLD_STANDARD 2.6c)
   * @param {object} [o.buildings]  BuildingBuilder options ({ style, baseGrid (or tileSize: m), detailGrid (or cellSize: m), lodDist, detailFloors, maxWindows, windowShadows,
   *        kit: loadBuildingKit's, with style.massing (or style.kit 'upper': above the ground floor only): the facade kit on the street walls near the car, world.buildingKit })
   * @param {(data: any, world: any) => any} [o.life]  a city's street life: called once the map is prepared (the world's frame), returns
   *   planStreetLife's plan: `clear` ground keeps parked cars, trees and furniture off, `traffic` goes to TrafficSim
   * @param {object} [o.props]  Props options ({ seed, streets, signStyle }); reserve(x, z, radius)
   *   keeps sidewalk furniture out of a custom frontage, in the map's bake frame
   * @param {object} [o.vegetation]  Vegetation options (buildTreeMeshes: { rules, mix, species, leaves, hero });
   *   keep(x, z) receives bake-frame coordinates, e.g. to leave a canopy or plaza free of trunks.
   *   asyncImpostors waits for tree texture rows asynchronously during loading.
   * @param {number} [o.reach=1]  how far the near levels reach: street furniture, signs, decals, parked cars' near
   *        level, trees (and their hero level), shrubs, grass, the freeway kit and the sidewalks' kerb faces and the
   *        car parks' wheel stops (DETAIL_FAR), every distance x this
   * @param {object} [o.roadside]  the freeway kit (Roadside.js): { kit: loadRoadsideKit's, near = true, thin = false };
   *        world.roadside after load (spots / looseTypes: the gore barrels for LooseProps); interstate: true (a map with
   *        a cutting) plans its floor's shoulders, planted beds and their barriers (FreewayBeds.js, world.beds)
   * @param {object} [o.street]  the street furniture kit (StreetKit.js): { kit: loadStreetKit's, city: 'atlanta' | 'new-york' |
   *        'chicago' | 'miami' }: Props draws its pieces at three levels and dresses the streets by rule (dressStreets)
   * @param {object} [o.walls]  the retaining-wall kit on a cutting's walls (WallKit.js; with roads.cut): { kit: loadWallKit's,
   *        near = true (false: the far levels only, phones) }; world.walls after load
   * @param {boolean} [o.verge]  the verge (Verge.js): grass or concrete by context in place of the bare base ground, kerbed
   *        islands behind the exits' gores; world.verge after load
   * @param {object|boolean} [o.edges]  a map with an outline only (Edges.js): its edge, { inset = 6 (the edge wall's),
   *        designed: the city's designed ends, thin: false (phones: a sparser tree line and land past the outline) };
   *        world.edges after load (spots: the work zones' drums for LooseProps)
   * @param {object} [o.ground]  the ground where the driver looks (Ground.js, WORLD_STANDARD 7): { walk: a WALK_STYLES
   *        name or style (the sidewalks' own material: flags, kerb, band, wear; the detail tier only), lawn: true (the parks
   *        and the verge a fresh mown green), lots: true (car parks laid out in bays: lines, wheel stops, accessible bays;
   *        world.lots until the first update), worn: true (chipped kerb arrises), litter: true (leaves in the gutter under the street
   *        trees, grit before the corners: RoadPieces.js, world.pieces; WORLD_STANDARD 10) }
   * @param {boolean} [o.micro]  micro detail near the camera (render/MicroDetail.js): the sidewalks' and concrete's sand
   *        and bug holes, the lawns' blades, the trees' bark, the facades' and the building kit's grain within a few metres,
   *        from a small array drawn on the GPU at load (world.micro: its texture and shared uniforms); default off
   * @param {object|number|false} [o.traffic]  Traffic options ({ count, density, seed, busLivery, worker, mix }) or a vehicle count; false = none.
   *        mix (opt-in): { typeName: share } fleet shares (TrafficSim typeCounts, e.g. { taxi: 0.3 }); default unchanged
   *        area (opt-in): { recycleRadius, spawnRadius } m around the camera the fleet is kept in (default 700 / 620)
   *        hd (opt-in): true | { count = 3, radius = 18, midCount = 8, midRadius = 45, parked = true } nearest cars (moving + parked) at the
   *        Vehicles.js HD / mid levels (Traffic.js); default off
   *        far (opt-in): true | { spacing = 90, near = 420, fade = 80, far = 2600, max = 500, minRank = 6 } cars past the
   *        simulated fleet along the motorways, drawn from near to far m (FarTraffic.js); default off
   *        worker: simulate in a Web Worker (default: browsers with Worker support unless ?noworker=1; Node: in-thread)
   * @param {object} [o.shore]  Waterfront options ({ ferryDock, islandFill, boats, farland })
   * @param {object} [o.chunk]  tile sizes (m) of the final static-mesh tiling ({ buildings: 320, structures: 320, ground: 640 })
   * @param {number} [o.loadWorkers=2]  Web Workers for the load's work that needs no scene (load.worker.js); 0: all in the page
   * @param {Array<object>} [o.plugins]  see header
   * @param {boolean} [o.physics=false]  true: build `world.physics` (PhysicsWorld.fromWorld) at the end of load()
   * @param {object|boolean} [o.streaming]  building tiles built around the camera instead of all at load (default on
   *        with a renderer; false or ?nostream=1 = build everything at load): DEFAULT_STREAMING fields
   * @param {object} [o.lights]  lamp lights: { clustered: false | true | ClusteredLights, clusteredRange = 220,
   *        clusteredFade = 30, cluster: ClusteredLights constructor options, poolSpot: optional downward pool cone { cosInner, cosOuter } }. clustered false (default): the 8-PointLight
   *        pool. true: the world creates a render/ClusteredLights.js instance (world.clustered, loaded only then) and
   *        every lamp within clusteredRange (m) of the camera is a cluster light; an instance is used as is (the world
   *        neither creates nor disposes it). The world installs the cluster chunks (if three's light chunks changed:
   *        warning, PointLight pool), sizes the instance to the drawing buffer at load, sets the clustered define on
   *        the scene's lit materials after load (syncClustered: objects added later follow), calls
   *        clustered.update(atmo.camera) at the end of update() and forwards setSize(). Clustered mode needs
   *        `world.atmo.camera` (world.system({ camera }) sets it after load, or `atmosphere: { camera }`): without
   *        it the lamps do not light (warned once at night). setLightMode('pool' | 'clustered') switches at runtime.
   * @param {{ regions: string[], tier?: 'desktop' | 'mobile', edge?: number }} [o.lightVolume]  the stored light of baked
   *        regions (render/LightVolume.js, loaded only then; world.lightVolume): its code goes into three's light chunks
   *        before the materials compile, its files are fetched at the first played frame, and until they arrive and
   *        outside the baked boxes the light is the engine's own. Without the option nothing changes.
   * @param {object} [o.water]  { refraction: false | true | { strength, absorption, murk, foamDepth, maxDepth } }
   *        (Water.js WATER_REFRACTION_DEFAULTS). Refraction creates world.sceneCopy (render/SceneCopy.js, scale 0.5),
   *        attaches it to the bay mesh and the ponds (drawn after the opaque city from then on: renderOrder 1) and
   *        gives both water materials its textures; it needs a single-sampled scene target (PostFX gbuffer: true or
   *        aa: 'fxaa'; on the MSAA path the copy is skipped, warned once, and the water stays opaque).
   *        setWaterRefraction(on) switches it at runtime (creating the copy on first use).
   * @param {{ rails?: number, structures?: number, edges?: number, lenses?: number, decals?: number }} [o.farCull]  a phone's: the
   *        railings', the sidewalks' and structures' tiles and the edge's meshes (closures, fence, the land past the
   *        outline) hidden past these distances (m; render/Culling.js ChunkCuller, world.farCuller), and the signal
   *        lenses (Props lensReach)
   * @param {object|boolean} [o.occlusion]  true or OcclusionCuller options (render/Culling.js): the camera's draws of
   *        objects hidden behind the streamed buildings' walls are skipped (world.occlusion; needs streaming and
   *        world.system({ camera }), which attaches it after load). Same picture, fewer draws.
   */
  constructor(o = {}) {
    this.scene = o.scene;
    this.renderer = o.renderer || null;
    this.opts = o;
    this.urls = {
      map: (o.data && o.data.mapUrl) || o.mapUrl || `${assetBase()}map/city.json`,
      terrain: (o.data && o.data.terrainUrl) || o.terrainUrl || undefined,
      farland: o.data && o.data.farlandUrl !== undefined ? o.data.farlandUrl : undefined,
    };
    this.waterLevel = o.waterLevel ?? DEFAULT_WATER_LEVEL;
    this.plugins = (o.plugins || []).filter(Boolean);
    this.group = new THREE.Group();
    this.group.name = 'world';
    this.colliders = new ColliderGrid(32);
    this._colOut = [];
    this.time = 0;
    this.source = 'none';
    this.stats = {};
    this._spawn = { position: new THREE.Vector3(0, 0, 0), headingRad: 0 };
    this._sunOut = new THREE.Vector3(0, 1, 0);
    this.bounds = { minX: -800, maxX: 800, minZ: -800, maxZ: 800 };
    this.landPolys = [];
    this.terrain = null;   // heightfield: { heightAt(x,z) } (Terrain.js)
    this.traffic = null;
    this.roadside = null;  // Roadside.js (o.roadside)
    this.beds = null;      // FreewayBeds.js (o.roadside.interstate, a map with a cutting)
    this.edges = null;     // Edges.js (o.edges, a map with an outline)
    this.walls = null;     // WallKit.js (o.walls)
    this.verge = null;     // Verge.js (o.verge)
    this.lots = [];        // car parks laid out in bays (o.ground.lots; Ground.js layoutLot)
    this.buildingKit = null; // BuildingKit.js (o.buildings.kit)
    /** @type {{ texture: THREE.DataArrayTexture, uniforms: object } | null} micro detail near the camera (o.micro; render/MicroDetail.js) */
    this.micro = null;
    this.physics = null;
    for (const p of this.plugins) if (p.name && !(p.name in this)) this[p.name] = null;
    this._failed = new Set();
    this.loaded = false;
    this.streamOpts = streamingOptions(o);
    if (this.streamOpts && this.streamOpts.sector > 0) this.colliders.page(this.streamOpts.sector, true); // every sector live until the first update's focus
    this.streamer = null;
    this.windows = null; // WindowSheet.js (streaming)
    this.roadLayer = null;          // the streamer's 'roads' layer (_buildRoads); roadLoad: its tiles built at load
    this._camera = null;            // the camera the world is drawn with (system()): the road surface's reach
    this.occlusion = o.occlusion && this.streamOpts ? new OcclusionCuller(typeof o.occlusion === 'object' ? o.occlusion : {}) : null;
    this.clustered = null;   // render/ClusteredLights.js instance (o.lights.clustered), null = PointLight pool
    this._CL = null; this._clusterOn = false; this._clusterNoCam = false;
    /** @type {SceneCopy|null} render/SceneCopy.js instance once water refraction was on (o.water.refraction) */
    this.sceneCopy = null;
    this._refraction = false; this._ponds = null; this._pondOrder = 0; this._dbSize = null;
  }

  // ================================================================== load
  async load(onProgress) {
    const o = this.opts;
    const t0 = performance.now();
    const phases = {}; let phase = 'start', tPhase = t0; // load profile: ms per progress label (stats.loadPhases)
    const P = (f, label) => {
      const t = performance.now(); phases[phase] = Math.round((phases[phase] || 0) + t - tPhase); phase = label; tPhase = t;
      try { onProgress && onProgress(clamp(f, 0, 1), label); } catch { /* ignore */ }
    };
    P(0.01, 'Loading map data');
    // terrain loads in parallel with the map (never throws; flat if missing)
    const grids = o.data && o.data.terrain, terrainP = Promise.resolve(o.forceProcedural || o.terrain === false ? new Terrain() : grids ? new Terrain().setGrids(grids) : new Terrain().load(this.urls.terrain));
    // CC0 PBR texture sets (public/textures, tools/fetch-textures.mjs) load in parallel; never throws (procedural fallback)
    const pool = workerPool(() => new Worker(new URL('./load.worker.js', import.meta.url), { type: 'module' }), o.loadWorkers ?? 2, { ahead: true }); // (load.worker.js: painted, vergeAhead, _buildRoads, _splitAhead)
    const painted = Promise.all(['asphalt', 'ground', 'water'].map((name) => (pool ? pool.run({ job: 'paint', name }).then((r) => r.data, () => undefined) : undefined)));
    const pbrP = loadPbrTextures(this.renderer, { size: o.pbrSize || 1024 }).catch((e) => { console.warn('[MapWorld] PBR textures failed', e); return null; });
    let data = null;
    if (!o.forceProcedural) {
      try {
        data = o.data && o.data.map ? o.data.map : await loadMapData(this.urls.map);
        this.source = data.source || 'osm';
      } catch (e) {
        console.warn('[MapWorld] city.json unavailable, using procedural fallback:', e.message || e);
        data = null;
      }
    }
    if (!data) { data = generateProceduralCity(1337, o.procedural || {}); this.source = 'procedural'; }
    this.data = data;
    this._prepare(data);
    // (o.life: a city's street life picked from the prepared map, StreetLifePlan.js: the plots it claims, the ground kept clear for it)
    const life = o.life ? o.life(data, this) : null, lifeHit = life && life.clear.length ? new KeepOut(32) : null;
    if (lifeHit) for (const c of life.clear) lifeHit.add(...c);
    P(0.04, 'Terrain');
    this.terrain = await terrainP;
    if (this.source === 'procedural') this.terrain = new Terrain(); // the DEM belongs to the real map: keep the fallback flat
    this.terrain.setOffset(this.offset); // terrain.json is in the bake frame; query in world coordinates
    await nextTask();

    P(0.06, 'Sky and lighting');
    this.atmo = new Atmosphere({ ...(o.atmosphere || {}), scene: this.scene, renderer: this.renderer, timeOfDay: o.timeOfDay ?? (o.atmosphere && o.atmosphere.timeOfDay) ?? 'golden', build: false });
    this.atmo.build();
    await nextTask();

    P(0.12, 'Textures');
    const R = this.renderer;
    const micro = o.micro && R ? prepareMicroDetail(R).catch((e) => console.warn('[MapWorld] micro detail', e)) : null; // (drawn now, read while the roads are planned)
    const relief = o.roads?.relief === 'async' && R
      ? prepareRoadRelief(R, { size: o.roads.detail !== false ? 512 : 256 }).catch(e => console.warn('[MapWorld] road relief', e)) : null;
    const [asphalt, ground, water] = await painted;
    this.tex = {
      asphalt: makeAsphaltTexture(R, asphalt), ground: makeGroundTexture(R, ground), water: makeWaterNormalMap(R, 512, water), facade: makeFacadeTextures(R),
    };
    lazy(this.tex, 'paving', () => makePavingTexture(R)); // (only what has no photo set wears these two)
    lazy(this.tex, 'grass', () => makeGrassTexture(R));
    await nextTask();

    P(0.2, 'Land and water');
    this._buildRaster();
    if (o.filler !== false && this.source !== 'procedural' && this.landPolys.length) this._makeFiller();
    await nextTask();

    P(0.24, 'Terrain surface');
    this._buildSurface();
    const ca = (o.roads && o.roads.cut && o.roads.cut.at) || [0, 0]; // (the bake point a cutting's cells are laid from)
    this.net = new RoadNetwork({ sector: (this.streamOpts && this.streamOpts.sector) || DEFAULT_STREAMING.sector, roads: data.roads, rail: data.rail, buildings: data.buildings, raster: this.raster, isWater: (x, z) => !this.isLand(x, z), surface: this.surface, bounds: this.bounds, deckHolds: (o.roads && o.roads.deckHolds) || [], cut: !!(o.roads && o.roads.cut) && (o.walls && o.walls.kit ? 'kit' : true), cutAt: [ca[0] - this.offset.x, ca[1] - this.offset.z], bridgeRules: !!(o.roads && o.roads.bridgeRules), bascule: !!(o.roads && o.roads.bascule), railDecks: (o.roads && o.roads.rail) || false, viaduct: !!(o.roads && o.roads.viaduct), walk: this._ownWalk(), walkCell: this.streamOpts?.walkCell, signals: data.signals, markings: o.roads && o.roads.markings });
    for (const step of this.net.preparing()) { void step; await new Promise((r) => setTimeout(r, 4)); } // road profiles from the terrain (4 ms between its steps: the photo sets come in, each through several tasks)
    this.surface.applyCorridors(this.net.corridors); // flatten ground under ground-level roads
    this.surface.finalize();
    this.terrain.attachSurface(this.surface);
    await nextTask();

    P(0.32, 'Textures'); // the photo sets, decoded and packed in the background since the start (TextureSets.js)
    this.tex.pbr = (await pbrP) || await loadPbrTextures(R, { size: 256 }).catch(() => null);
    if (this.tex.pbr) console.info(`[MapWorld] PBR texture sets: ${this.tex.pbr.loaded}/${this.tex.pbr.wanted} loaded (rest procedural)`);
    if (this.tex.pbr && this.tex.pbr.albedo) loadJob(compressTextures(this.renderer, { only: [this.tex.pbr.albedo, this.tex.pbr.normal] })); // (where the game compresses them, render/TextureCompress.js: while the load goes on)
    await micro;
    if (relief) await relief; // On a failed read, _makeMaterials draws it synchronously.
    this._makeMaterials();
    await nextTask();

    P(0.33, 'Terrain surface');
    this._buildGroundAndWater();
    await nextTask();

    P(0.34, 'Road network');
    this.net.build();
    if (this.surface.cut) { // piers under the street decks over the cutting (DeckPiers.js): drawn by the wall kit, else as plain concrete
      this.net.cutPierPlan = cutPiers(this.net, this.surface.cut);
      this.net.piers.push(...this.net.cutPierPlan.boxes);
      if (this.net.cut !== 'kit') solidPiers(this.net.solid, this.net.cutPierPlan);
      else if (this.net.cutDecks) deckCasters(this.net.solid, this.net.cutDecks); // the kit's decks cast their shadow from hidden concrete
    }
    this._buildFlatAreas();
    const land = o.verge ? vergeAhead(this, pool) : null; // (every road and building is in the raster now)
    // an interstate's shoulders, planted beds and their barriers in a cutting (FreewayBeds.js; a city's option)
    if (o.roadside && o.roadside.interstate && o.roadside.kit) this.beds = buildBeds(this, { light: !!o.roadside.thin });
    if (this.beds) this.beds.cleared = this.beds.clearUnder(data.buildings, (x, z) => this.surface.topAt(x, z)); // (buildings its viaduct floors would cut through)
    // the map's edge (Edges.js, a map with an outline): closures, the roads drawn on past them, traffic cut at them
    if (o.edges && data.charted) this.edges = new Edges(this, o.edges === true ? {} : o.edges).plan();
    if (this.net.walkTiles) this._streamWalks();
    await this._buildRoads(pool); // the road surface, per tile (RoadPaving.js: one surface on each spot of road)
    if (o.verge) this.verge = buildVerge(this, await land); // the ground beside the roads, the exits' islands (Verge.js)
    for (const m of this.net.meshes(this.mat.road, this.mat.concrete, this.mat.rail, this.mat.walk || this.mat.concrete)) this.group.add(m);
    for (const b of [...this.net.piers, ...this.net.walls, ...this.net.barriers]) this.colliders.add(b[0], b[1], b[2], b[3], b[4], b[5], 5, b[6], b[7]); // (a wall piece's face normal, Cutting.lineBoxes)
    if (this.net.cut === 'kit' && this.surface.cut) { // the wall kit on the cutting's walls (Roadside leaves its rail out at their barriers)
      const top = (x, z) => this.net.top(x, z);
      this.walls = new Walls({ kit: o.walls.kit, near: o.walls.near !== false, ...wallSite(this.net, this.surface.cut, top, [...wallRuns(this.surface.cut, top), ...(this.beds ? this.beds.steps.map((s) => Object.assign(s.run, { low: true })) : [])]), fences: this.beds ? this.beds.fences : [] });
      this.group.add(this.walls.group);
      for (const b of this.walls.boxes) this.colliders.add(b[0], b[1], b[2], b[3], b[4], b[5], 5, b[6], b[7]);
    }
    if (this.beds) {
      const T = this.tex, g = T.pbr && T.pbr.ground && T.pbr.ground.grass, m = this.beds.mesh(createBedMaterial({ grass: g || null, tex: g ? null : T.grass }));
      if (m) this.group.add(m);
    }
    this.deckHash = this.net.deckHash;
    await nextTask();

    P(0.55, 'Buildings');
    const BO = o.buildings || {};
    if (BO.kit && ((BO.style || {}).massing || (BO.style || {}).kit === 'upper')) { this.buildingKit = new BuildingKit({ kit: BO.kit, uniforms: this.mat.facade.userData.uniforms, renderer: this.renderer, occlusion: this.occlusion }); this.group.add(this.buildingKit.group); }
    // the streamed cells' window units as one mesh of those in sight
    if (this.streamOpts && this.renderer) { this.windows = new WindowSheet({ renderer: this.renderer, occlusion: this.occlusion }); this.group.add(this.windows.group); }
    await this._buildBuildings(P);
    await nextTask();

    P(0.86, 'Street furniture');
    const PO = o.props || {}, VO = o.vegetation || {};
    const LO = await this._initClustered(); // null unless o.lights.clustered
    if (o.lightVolume) { // the stored light of baked regions: in the chunks before a material compiles
      const M = await import('../render/LightVolume.js');
      if (M.installLightVolumeChunks()) this.lightVolume = new M.LightVolume({ ...o.lightVolume, offset: this.offset });
    }
    // the freeway kit (Roadside.js): its roads get no engine lamp poles, its own lights join the lamp pool
    const RS = o.roadside && o.roadside.kit ? new Roadside({ exits: !!o.verge, ...o.roadside, reach: o.reach || 1, net: this.net, raster: this.raster, raised: this.raised, walls: this.walls, beds: this.beds, exitSigns: exitSigns(data, this.offset), buildings: data.buildings }) : null;
    this.props = new Props({
      net: this.net, raster: this.raster, colliders: this.colliders, data, isLand: (x, z) => this.isLand(x, z), groundAt: (x, z) => this._groundAt(x, z),
      reserve: (PO.reserve || lifeHit) && ((x, z, r) => (PO.reserve ? PO.reserve(x + this.offset.x, z + this.offset.z, r) : false) || (lifeHit ? lifeHit.hit(x, z) : false)), clearOf: lifeHit,
      seed: PO.seed ?? 4242, streets: PO.streets || null, signStyle: PO.signStyle || null,
      trees: { ...(this.occlusion && { view: this._camera || this.atmo?.camera || null, occlusion: this.occlusion, impostorCell: 480 }), ...VO, micro: this.micro, ...((this.edges || this.beds) && { max: (VO.max || MAX_TREES) + (this.edges ? this.edges.plant.length : 0) + (this.beds ? this.beds.trees.length : 0) }),
        ...(VO.plants && this.verge && { plants: { grassAt: (x, z) => this.verge.grassAt(x, z), free: VO.plants.free && ((x, z) => VO.plants.free(x + this.offset.x, z + this.offset.z)) } }),
        ...((VO.keep || lifeHit) && { keep: (x, z) => !(lifeHit && lifeHit.hit(x, z)) && (!VO.keep || VO.keep(x + this.offset.x, z + this.offset.z)) }) },
      lights: o.lights?.poolSpot ? { ...LO, poolSpot: o.lights.poolSpot } : LO, skipLamps: RS ? (st) => RS.lampless.has(st) : null, reach: o.reach || 1, lensReach: (o.farCull && o.farCull.lenses) || 0,
      covers: !(o.roads && o.roads.relief), // (with the relief the covers are placed pieces: RoadPieces.js)
      kit: o.street ? o.street.kit : null, city: o.street ? o.street.city : null, lots: this.lots, bedded: this.beds, plant: this.edges ? [...this.edges.plant, ...((this.verge && this.verge.plant) || [])] : this.verge && this.verge.plant, // (the tree line before the bare ground's: past the cap the last are left out)
    });
    this.group.add(VO.asyncImpostors ? await this.props.buildLater() : this.props.build());
    if (RS) { this.roadside = RS; this.group.add(RS.build({ colliders: this.colliders, lampHeads: this.props.lampHeads, trees: this.props.trunks || (this.props.trees && this.props.trees.placements) })); }
    if (this.edges) this.group.add(this.edges.build(this.colliders));
    this._buildDecals();
    // what stands in and lies on the street surface (RoadPieces.js): covers and inlets with roads.relief, leaves and
    // grit with ground.litter
    const RR = !!(o.roads && o.roads.relief), LT = !!(o.ground && o.ground.litter);
    if (RR || LT) {
      this.pieces = new RoadPieces({ net: this.net, raster: this.raster, groundAt: (x, z) => this._groundAt(x, z), trees: (this.props.trees && this.props.trees.placements) || [], parked: this.props.parked, covers: RR, litter: LT, reach: o.reach || 1 });
      if (this.pieces.mesh) this.group.add(this.pieces.mesh);
    }
    if (o.ground && o.ground.blades && this.verge) { // grass blades on the lawns round the camera (LawnBlades.js)
      const R = this.raster, V = this.verge, bad = RBIT.ROAD | RBIT.SERVICE | RBIT.SIDEWALK | RBIT.BUILDING | RBIT.WATER, free = o.ground.blades.free, paved = pavedAt(data.plazas);
      this.blades = new LawnBlades({
        heightAt: (x, z) => this._groundAt(x, z),
        kindAt: (x, z) => {
          if (R.get(x, z) & bad || (free && !free(x + this.offset.x, z + this.offset.z)) || !this.isLand(x, z) || paved(x, z)) return 0;
          if (R.get(x, z) & RBIT.PARK) return 1;
          const k = V.grassAt(x, z), c = V.cell * 0.6; // (the ground's shader blends the classes over a cell: none on its fringe)
          if (!k || !V.grassAt(x - c, z - c) || !V.grassAt(x + c, z - c) || !V.grassAt(x - c, z + c) || !V.grassAt(x + c, z + c)) return 0;
          return k === 'rough' ? 2 : 1;
        },
      });
      this.group.add(this.blades.mesh);
    }
    await nextTask();

    // ---- plugins: after the street furniture (e.g. a bridge superstructure that hangs deck lamps)
    for (const pl of this.plugins) {
      if (typeof pl.afterProps !== 'function') continue;
      P(0.90, pl.label || pl.name || 'Plugins');
      this._runHook(pl, 'afterProps');
      await nextTask();
    }

    this._splitAhead(pool); // the merged meshes are finished: in the background while the traffic is planned
    loadJob(compressTextures(this.renderer, { only: 'images' })); // and the kits' pictures into GPU blocks

    // ---- moving traffic (Traffic.js)
    P(0.93, 'Traffic');
    const TO = this._trafficOpts();
    if (TO) {
      try {
        this.traffic = new Traffic({ world: this, data, net: this.net, props: this.props, seed: TO.seed ?? 7, count: TO.count, density: TO.density || null, busLivery: TO.busLivery || null, worker: TO.worker, mix: TO.mix || null, area: life && life.traffic ? { ...TO.area, ...life.traffic } : TO.area || null, hd: TO.hd || null, far: TO.far || null });
        const tg = this.traffic.build();
        if (tg) this.group.add(tg);
      } catch (e) { console.warn('[MapWorld] traffic failed', e); this.traffic = null; }
    }
    await nextTask();

    P(0.96, 'Finalising');
    // the traffic worker builds its sim while the static meshes are tiled and the page sets up (warmUp waits for it)
    if (this.traffic) loadJob(this.traffic.ready).then(() => { this.stats.trafficSim = this.traffic ? this.traffic.mode : 'none'; });
    // the detail ring's programs, compiled by the warm-up under the loading screen, not when the first car comes near in
    // play (6 compiles in nyc-night)
    if (this.traffic) this.traffic.warmHD();
    await this._chunkStatic();
    pool?.close();
    { // spawn on the road surface (ignoring any deck overhead)
      const sp = this._spawn.position;
      sp.y = this.getGroundHeight(sp.x, sp.z, this._groundAt(sp.x, sp.z));
    }
    this.scene.add(this.group);
    if (this._clusterOn) this._CL.syncClustered(this.scene, true); // deep 'childadded' listeners: streamed tiles follow
    this._applyTime();
    this.loaded = true;
    if (o.physics) this.createPhysics();
    this.stats = {
      source: this.source,
      buildings: this.buildingCount, fillerBuildings: this.fillerCount || 0,
      roads: this.net.list.length, bridges: this.net.bridgeCount,
      colliders: this.colliders.count,
      ...this.props.counts,
      roadside: this.roadside ? this.roadside.counts : null, beds: this.beds ? this.beds.stats : null,
      edges: this.edges ? this.edges.counts : null,
      buildingKit: this.buildingKit ? this.buildingKit.counts : null,
      walls: this.walls ? this.walls.counts : null,
      vehicles: this.traffic ? this.traffic.count : 0, trafficSim: this.traffic ? this.traffic.mode : 'none',
      meshes: this.group.children.length,
      terrain: this.terrain.ready ? (this.terrain.info && this.terrain.info.source) || 'terrain.json' : 'flat',
      groundTris: this._groundTris || 0,
      chunkTiles: this._chunkTiles || 0, chunkMs: this._chunkMs || 0,
      streaming: this.streamer ? { ...this.streamLoad, ...this.buildingTiles, ...(this.roadLoad && { roads: this.roadLoad }) } : false,
      loadMs: Math.round(performance.now() - t0),
      loadPhases: phases,
    };
    console.info('[MapWorld] ready', this.stats);
    P(1, 'Ready');
  }

  // ================================================================== clustered lamp lights (o.lights)
  /**
   * o.lights.clustered: load render/ClusteredLights.js (only then: the default build never imports it), install its
   * shader chunks, create (true) or adopt (an instance) world.clustered. Returns the Props `lights` option or null.
   */
  async _initClustered() {
    const L = this.opts.lights;
    if (!L || !L.clustered) return null;
    try {
      const M = await import('../render/ClusteredLights.js');
      if (!M.installClusteredChunks()) throw new Error('clustered chunks unavailable (three.js light chunks changed)');
      this.clustered = L.clustered === true ? new M.ClusteredLights(L.cluster || {}) : L.clustered;
      // the scene target's size until world.setSize (a passed instance too: its default size maps the tiles wrongly)
      if (this.renderer) { const v = this.renderer.getDrawingBufferSize(new THREE.Vector2()); this.clustered.setSize(v.x, v.y); }
      this._CL = M; this._clusterOn = true;
    } catch (e) {
      console.warn('[MapWorld] clustered lights unavailable, lamps use the PointLight pool', e);
      this.clustered = null; this._CL = null; this._clusterOn = false;
      return null;
    }
    return { clustered: this.clustered, clusteredRange: L.clusteredRange, clusteredFade: L.clusteredFade };
  }

  /**
   * Lamp lights at runtime (A/B): 'pool' (8 real PointLights, the default build's look) or 'clustered' (needs
   * world.clustered, i.e. the `lights.clustered` option). Switches the lamp pool, the clustered define on the scene's
   * materials (syncClustered; each material compiles its other program once) and clustered.enabled; switching to
   * 'pool' also runs clustered.update(null), which zeroes the shared light count (engineClParams2.w), so a material
   * that kept the define (outside the scene at the switch, or user-applied) loops over no lights. Returns the mode in effect.
   * @param {'pool'|'clustered'} mode
   */
  setLightMode(mode) {
    const LP = this.props && this.props.lightPool;
    if (!LP) return null;
    if (!this.clustered || (mode !== 'pool' && mode !== 'clustered')) return LP.mode;
    const on = LP.setMode(mode, this.clustered) === 'clustered';
    if (on !== this._clusterOn) {
      this._clusterOn = on; this.clustered.enabled = on;
      this._CL.syncClustered(this.scene, on);
      if (!on) this.clustered.update(null);
    }
    return LP.mode;
  }

  /**
   * Render size for size-dependent world helpers (the clustered light grid: world.clustered.setSize, and the water
   * refraction's scene copy: world.sceneCopy.setSize, both in drawing-buffer pixels, floor(css * pixelRatio) as
   * PostFX). Call it from the resize handler, e.g.
   * engine.onResize = (w, h, pr) => { postfx.setSize(w, h, pr); world.setSize(w, h, pr); }. No-op without either.
   */
  setSize(width, height, pixelRatio = 1) {
    const W = Math.max(1, Math.floor(width * pixelRatio)), H = Math.max(1, Math.floor(height * pixelRatio));
    this._dbSize = [W, H]; // for a scene copy created later (setWaterRefraction)
    if (this.clustered) this.clustered.setSize(W, H);
    if (this.sceneCopy) this.sceneCopy.setSize(W, H);
  }

  /**
   * Water refraction at runtime (A/B; `water.refraction` at construction): toggles the WATER_REFRACTION define of
   * the bay and pond materials (each compiles its other program once), attaches / detaches world.sceneCopy (created
   * on first use: SceneCopy(renderer, { scale: 0.5 }) sized like the last setSize, else the renderer's drawing
   * buffer) to the bay and pond meshes, and draws the ponds after the opaque city while it is on (renderOrder 1).
   * Off detaches the copy: no copy, no extra pass (the copy and its target, i.e. its GPU memory, are kept for the
   * next on). Returns the state in effect (false before the materials exist).
   * @param {boolean} on
   * @returns {boolean}
   */
  setWaterRefraction(on) {
    if (!this.mat || !this.mat.water) return false;
    on = !!on;
    setMaterialRefraction(this.mat.water, on);
    setMaterialRefraction(this.mat.pond, on);
    const meshes = [];
    const bay = this.waterfront && this.waterfront.water ? this.waterfront.water.mesh : null;
    if (bay) meshes.push(bay);
    if (this._ponds) meshes.push(this._ponds);
    if (on) {
      if (!this.sceneCopy) {
        const sz = this._dbSize;
        const copy = this.sceneCopy = new SceneCopy(this.renderer, sz ? { scale: 0.5, width: sz[0], height: sz[1] } : { scale: 0.5 });
        for (const m of [this.mat.water, this.mat.pond]) setWaterSceneTextures(m, copy.color, copy.depth, copy);
        if (this._ponds) { // per-draw refraction uniforms (the bay's Water mesh sets its own), chained: any hook stays
          const pm = this.mat.pond, prev = this._ponds.onBeforeRender;
          this._ponds.onBeforeRender = function (renderer, scene, cam, geometry, material, group) {
            updateWaterRefraction(pm, renderer, cam);
            prev.call(this, renderer, scene, cam, geometry, material, group);
          };
        }
      }
      for (const m of meshes) this.sceneCopy.attach(m);
      if (this._ponds && !this._refraction) { this._pondOrder = this._ponds.renderOrder; this._ponds.renderOrder = 1; }
    } else if (this.sceneCopy) { // target kept
      for (const m of meshes) this.sceneCopy.detach(m);
      if (this._ponds && this._refraction) this._ponds.renderOrder = this._pondOrder;
    }
    this._refraction = on;
    return on;
  }
  /** Whether water refraction is on (see setWaterRefraction). */
  get waterRefraction() { return this._refraction; }

  /** Traffic options normalised from o.traffic (number = count, false = none, object = options). */
  _trafficOpts() {
    const t = this.opts.traffic;
    if (t === false) return null;
    if (t && typeof t === 'object') return t;
    return { count: Number.isFinite(t) ? t : undefined };
  }

  // ================================================================== plugins
  /** @returns {object} */
  _pluginCtx() {
    return { world: this, data: this.data, net: this.net, colliders: this.colliders, mat: this.mat, tex: this.tex, groundAt: (x, z) => this._groundAt(x, z), renderer: this.renderer, offset: this.offset };
  }
  /** Run one phase hook of one plugin: add a returned Object3D, expose world[name], disable the plugin on errors. */
  _runHook(pl, hook) {
    if (this._failed.has(pl)) return;
    try {
      const r = pl[hook](this._pluginCtx());
      if (r && r.isObject3D) this.group.add(r);
      if (pl.name) this[pl.name] = pl.instance ?? pl;
    } catch (e) {
      console.warn(`[MapWorld] plugin ${pl.name || '?'} ${hook} failed`, e);
      this._failed.add(pl);
      if (pl.name) this[pl.name] = null;
    }
  }

  // ================================================================== data prep
  /** Fill / shift the map data (MapData.prepareMapData) and set offset, bounds, outerBox, the spawn and the v2 fields. */
  _prepare(data) {
    const r = prepareMapData(data, this.opts.spawn || {});
    this.offset = r.offset;
    this.bounds = r.bounds;
    this.outerBox = r.outerBox;
    /** @type {import('./MapData.js').Charted} the charted area (city.json `charted`, else the bounds box) */
    this.charted = r.charted;
    this.parts = r.parts; this.ends = r.ends; this.starts = r.starts; this.ground = r.ground; // world frame
    this._spawn = { position: new THREE.Vector3(0, 0, 0), headingRad: r.spawn.headingRad, road: r.spawn.road };
  }

  // ================================================================== materials
  /** Whether the sidewalks have a material of their own (Ground.js; the detail tier). */
  _ownWalk() { return !!(this.opts.ground && this.opts.ground.walk) && !(this.opts.roads && this.opts.roads.detail === false); }

  _makeMaterials() {
    const T = this.tex;
    // land: urban ground in the district, built-up / street-grid context outside, natural blend (grass, scrub,
    // rock by slope + land class) on the islands and hills - see Shore.js createGroundMaterial
    const GO = this.opts.ground || {};
    // micro detail near the camera (render/MicroDetail.js) on the verge's grass, the walk, the concrete, the lawns, the
    // facades (and so the building kit, which shares their uniforms) and the trees' bark (Props)
    const micro = this.micro = this.opts.micro && this.renderer ? createMicroDetail(this.renderer) : null;
    const mic = (m, o) => (micro ? applyPatches(m, [microDetail(micro, o)]) : m);
    const ground = mic(createGroundMaterial(T.ground, this.renderer, { lawn: !!GO.lawn }), { layer: 'grass', strength: 'gGrass' });
    // open water + ponds: Water.js (shore field / noise uniforms are filled in by the Waterfront)
    const refraction = (this.opts.water && this.opts.water.refraction) || false; // see setWaterRefraction
    const water = createWaterMaterial({ normalMap: T.water, noiseMap: null, refraction });
    const pond = createWaterMaterial({ normalMap: T.water, noiseMap: null, pond: true, refraction });
    const G = (T.pbr && T.pbr.ground) || {};
    const bst = (this.opts.buildings || {}).style || {};
    const fac = createFacadeMaterials(T.facade, T.pbr, { massing: !!bst.massing, relief: bst.kit === 'upper', micro, shops: ((this.opts.buildings || {}).kit || {}).shops }); // relief: what the kit replaces hides where it draws
    const R = this.opts.roads || {};
    this.mat = {
      ground, water, pond,
      // (relief: the street surface as a shape, RoadRelief.js; its layer is drawn on the GPU, so not without a renderer)
      road: createRoadMaterial(T.asphalt, G.asphalt || null, { detail: R.detail !== false, freeway: R.freeway, wear: !!R.wear, interstate: !!(this.opts.roadside && this.opts.roadside.interstate && this.opts.roadside.kit),
        relief: R.relief && this.renderer ? createRoadRelief(this.renderer, { size: R.detail !== false ? 512 : 256 }) : null }),
      concrete: mic(this._makeConcreteMaterial(T, G.sidewalk, R.concrete === 'cast'), { layer: 'grain' }),
      // the sidewalks' own material (Ground.js; the detail tier), else they share the concrete
      walk: this._ownWalk() ? mic(createWalkMaterial(T.pbr, { ...walkStyle(GO.walk === true ? 'default' : GO.walk), worn: !!GO.worn }), { layer: 'grain' }) : null,
      grass: mic(this._makeGrassMaterial(T, G.grass, !!GO.lawn), { layer: 'grass' }),
      rail: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.9 }),
      facade: fac.facade, facadeWin: fac.windows, facadeSet: fac,
    };
  }

  /**
   * Sidewalks / kerbs / bridge concrete: PBR paving on up-facing faces, rough cast concrete on vertical faces.
   * cast (`roads.concrete: 'cast'`): walls, girders, piers and soffits are smooth cast concrete, softly weathered: the
   * scan's own mean colour, its mottling blurred past the edges of its patches and drawn large, and faint rain streaks.
   */
  _makeConcreteMaterial(T, sw, cast = false) {
    if (!sw || !T.pbr) return new THREE.MeshStandardMaterial({ map: T.paving, vertexColors: true, roughness: 0.88, metalness: 0 });
    const rep = 6 / (sw.size || 1.8); // SolidBuf(6) uv = metres / 6
    for (const t of [sw.map, sw.normalMap, sw.roughnessMap]) if (t) t.repeat.set(rep, rep);
    const m = new THREE.MeshStandardMaterial({ map: sw.map, normalMap: sw.normalMap, roughnessMap: sw.roughnessMap, vertexColors: true, roughness: 1, metalness: 0 });
    m.normalScale.set(0.8, 0.8);
    const u = { uPA: { value: T.pbr.albedo }, uPN: { value: T.pbr.normal }, uLayer: { value: PBR.CONCRETE_ROUGH }, uSize: { value: T.pbr.sizes[PBR.CONCRETE_ROUGH] || 2.7 } };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRawUv;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvRawUv = uv;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
uniform highp sampler2DArray uPA; uniform highp sampler2DArray uPN; uniform float uLayer; uniform float uSize;
varying vec2 vRawUv;`)
        .replace('#include <map_fragment>', `
float cUp = ${cast ? '' : 'abs'}(dot(normalize(vNormal), normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)));
float cFlat = smoothstep(0.55, 0.8, cUp);
// the cast-concrete scan only counts where cFlat < 1 (kerb faces, walls): the flat tops skip its read. Inside the
// branch the read takes explicit gradients, taken outside it (implicit ones are undefined in non-uniform flow)
vec2 cWu = vRawUv * 6.0 / uSize, cWx = dFdx(cWu), cWy = dFdy(cWu);
vec4 cWall = vec4(0.0);
if (cFlat < 1.0) ${cast ? `{
	vec2 cM = vRawUv * 6.0; // metres
	cWall = textureLod(uPA, vec3(0.5, 0.5, uLayer), 12.0); // the smallest mip: the scan's mean
	float cSoft = textureLod(uPA, vec3(cM / 8.7, uLayer), 5.0).g, cRain = textureLod(uPA, vec3(cM.x / 3.1, cM.y / 46.0, uLayer), 2.5).g;
	cWall.rgb *= 1.12 * clamp(1.0 + 0.55 * (cSoft / max(cWall.g, 0.02) - 1.0) + 0.3 * (cRain / max(cWall.g, 0.02) - 1.0), 0.6, 1.25);
}` : 'cWall = textureGrad(uPA, vec3(cWu, uLayer), cWx, cWy);'}
#include <map_fragment>
diffuseColor.rgb = mix(cWall.rgb * vec3(1.0, 0.99, 0.97) * cWall.a, diffuseColor.rgb, cFlat);
diffuseColor.rgb *= (0.85 + 0.3 * texture2D(map, vMapUv * 0.071 + 0.13).g) * mix(1.0, 1.55, cFlat); // light concrete sidewalks`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.92, roughnessFactor, cFlat);')
        .replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale * cFlat;');
    };
    m.customProgramCacheKey = () => (cast ? 'roadster-concrete-cast-1' : 'roadster-concrete-pbr-1');
    return m;
  }

  /** Parks: photo grass with a large-scale tone variation that hides the tiling; lawn: a fresh mown green (Ground.js). */
  _makeGrassMaterial(T, gs, lawn = false) {
    const opts = { roughness: 0.96, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 };
    if (!gs) return new THREE.MeshStandardMaterial({ map: T.grass, ...opts });
    const rep = 4 / (gs.size || 2); // SolidBuf(4)
    for (const t of [gs.map, gs.normalMap, gs.roughnessMap]) if (t) t.repeat.set(rep, rep);
    const m = new THREE.MeshStandardMaterial({ map: gs.map, normalMap: gs.normalMap, roughnessMap: gs.roughnessMap, ...opts, roughness: 1 });
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
{
  float mac = texture2D(map, vMapUv * 0.061 + 0.27).g;
  float mac2 = texture2D(map, vMapUv * 0.013 + 0.61).r;
  diffuseColor.rgb *= (0.75 + 0.6 * mac) * mix(vec3(1.0), vec3(1.08, 1.0, 0.82), smoothstep(0.1, 0.3, mac2));
${lawn ? `  diffuseColor.rgb = gLawn(diffuseColor.rgb, vMapUv * ${(gs.size || 2).toFixed(2)}, 1.0);` : ''}
}`);
      if (lawn) sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${LAWN}`);
    };
    m.customProgramCacheKey = () => `roadster-grass-pbr-1${lawn ? 'l' : ''}`;
    return m;
  }

  // ================================================================== land / water
  _buildRaster() {
    // 1 m cells over the bounds box + 60 m, in pages of 512 m on a grid fixed to the bake centre; a v2 map allocates
    // only the pages within 60 m of its outline
    const b = this.bounds, m = 60, d = this.data, C = this.charted;
    this.raster = new PagedRaster(b.minX - m, b.minZ - m, b.maxX + m, b.maxZ + m, 1, {
      pi: Math.round(b.minX - m + this.offset.x), pk: Math.round(b.minZ - m + this.offset.z),
      keep: d.charted ? (x0, z0, x1, z1) => C.touches(x0 - m, z0 - m, x1 + m, z1 + m) : null,
    });
    this.landPolys = [];
    for (const L of d.land) { const r = sanitizeRing(L && L.p); if (r) this.landPolys.push(landPoly(r)); }
    this.pierPolys = [];
    for (const L of d.piers) { const r = sanitizeRing(L && L.p); if (r) this.pierPolys.push(landPoly(r)); }
    if (this.landPolys.length) {
      this.raster.fill(RBIT.WATER);
      for (const L of this.landPolys) this.raster.fillPolygon([L.ring], RBIT.WATER, 'clear');
      for (const L of this.pierPolys) this.raster.fillPolygon([L.ring], RBIT.WATER, 'clear');
    }
    let maxH = 30;
    this.raised = []; // raised parts: { ring, mh, minX, maxX, minZ, maxZ } (Roadside keeps gantries from under them)
    for (const bd of d.buildings) {
      const r = sanitizeRing(bd && bd.p); if (!r) continue;
      if ((bd.mh || 0) > 2.2) { this.raised.push({ ring: r, mh: bd.mh, ...ringBounds(r) }); continue; } // raised parts (skybridges, canopies) do not block the street
      const bits = RBIT.BUILDING | (bd.garden ? RBIT.SETBACK : 0);
      this.raster.fillPolygon([r, ...((bd.hl || []).map((h) => sanitizeRing(h)).filter(Boolean))], bits);
      maxH = Math.max(maxH, Math.min(400, bd.h || 0));
    }
    this.maxBuildingHeight = maxH;
    for (const pk of d.parks) { const r = sanitizeRing(pk && pk.p); if (r) this.raster.fillPolygon([r], RBIT.PARK); }
  }

  /** True when (x,z) is land (incl. piers); false over the water. */
  isLand(x, z) { return landAt(x, z, this.raster, RBIT.WATER, this.landPolys, this.pierPolys); }

  /** True inside the charted area (city.json `charted`, else the bounds box). */
  isCharted(x, z) { return this.charted.has(x, z); }

  /** Nested ground lattice: 5 m over the detailed district, 10 m over the filler ring, 20 m to the horizon. */
  _buildSurface() {
    const b = this.bounds, OB = this.outerBox;
    const TO = this.opts.terrain;
    if (this.terrain.ready && TO && TO.paged) { // a large map's ground, worked out where it is read (TerrainPages.js) and drawn by GroundLod
      const T = this.terrain.outer || this.terrain.fine, o = this.offset;
      this.surface = new PagedSurface(this.terrain, { minX: T.x0 - o.x, minZ: T.z0 - o.z, maxX: T.x1 - o.x, maxZ: T.z1 - o.z }, { minHeight: 0, maxPages: TO.maxPages, pads: this._levelSites() });
      return;
    }
    const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
    const R1 = Math.max(b.maxX - b.minX, b.maxZ - b.minZ) / 2 + 1000 + 250;
    const levels = this.terrain.ready
      ? [
        { minX: b.minX - 60, minZ: b.minZ - 60, maxX: b.maxX + 60, maxZ: b.maxZ + 60, cell: 5 },
        { minX: cx - R1, minZ: cz - R1, maxX: cx + R1, maxZ: cz + R1, cell: 10 },
        { minX: OB.minX - 20, minZ: OB.minZ - 20, maxX: OB.maxX + 20, maxZ: OB.maxZ + 20, cell: 20 },
      ]
      : [{ minX: Math.min(OB.minX, -7000), minZ: Math.min(OB.minZ, -7000), maxX: Math.max(OB.maxX, 7000), maxZ: Math.max(OB.maxZ, 7000), cell: 500 }];
    // land never dips to the water plane: >= 0 m above sea level (0.6 m above the default water level)
    this.surface = new GroundSurface(this.terrain, levels, { minHeight: 0 });
    this.surface.init();
  }

  /** Level ground on a hilly map (paged): the ponds, at the lowest of their shore, and the map's own sites (data.pads). */
  _levelSites() {
    const T = this.terrain, d = this.data, list = [];
    for (const q of d.pads || []) { const p = sanitizeRing(q && q.p); if (p) list.push({ p, y: q.y, blend: q.blend }); }
    for (const w of d.water || []) {
      const p = sanitizeRing(w && w.p); if (!p) continue;
      let y = Infinity; for (const [x, z] of p) y = Math.min(y, T.rawHeightAt(x, z));
      list.push({ p, y, blend: 18 });
    }
    return list;
  }

  /** Ground surface height (no road offset / decks); the water level over the water. */
  _groundAt(x, z) { return this.isLand(x, z) ? this.terrain.heightAt(x, z) + (this.beds ? this.beds.lift(x, z) : 0) : this.waterLevel; }

  /** What _groundAt reads (land / pier rings, the raster's pages, the ground lattice) as plain data a Worker can receive: groundQuery (Terrain.js) answers from it. */
  groundData() {
    const r = this.raster;
    return { land: this.landPolys.map((L) => L.ring), piers: this.pierPolys.map((L) => L.ring), water: this.waterLevel, waterBit: RBIT.WATER,
      raster: r && { ...r }, levels: this.surface.paged ? null : this.surface.levels, // (a paged ground stays on the main thread)
      minHeight: this.surface.minHeight,
      cut: this.surface.cut ? this.surface.cut.data : null };
  }

  _buildGroundAndWater() {
    const G = new SolidBuf(6);
    const white = [1, 1, 1];
    const S = this.surface;
    // (nothing draped inside a cutting's walls: Cutting.js outsideCut)
    const sink = (buf, c) => { const s = { vert: (x, y, z, n) => buf.v(x, y, z, n[0], n[1], n[2], c), tri: (a, b, d) => buf.idx.push(a, b, d) }; return S.cut ? outsideCut(S.cut, s) : s; };
    let tris = 0, cutG = null;
    if (S.paged) {
      const lawns = this.data.parks.map((q) => ({ ring: sanitizeRing(q && q.p), holes: ((q && q.hl) || []).map((h) => sanitizeRing(h)).filter(Boolean) })).filter((q) => q.ring);
      const L = this.groundLod = new GroundLod(S, this.mat.ground, { parts: !!this.occlusion, ...(typeof this.opts.terrain === 'object' && this.opts.terrain.lod) }, { list: lawns, material: this.mat.grass }, this.landPolys.concat(this.pierPolys).map((q) => q.ring)), sp = this._spawn && this._spawn.position;
      L.update(sp ? sp.x : 0, sp ? sp.z : 0, true);
      this.group.add(L.mesh);
      if (L.lawns) this.group.add(L.lawns.mesh);
      if (L.edgeGeometry) { const m = new THREE.Mesh(L.edgeGeometry, this.mat.ground); m.name = 'ground-cut'; m.renderOrder = DRAW_LATE.ground; m.receiveShadow = true; this.group.add(m); }
      tris = L.triangles;
    } else if (this.landPolys.length) {
      for (const L of this.landPolys) tris += drapePolygon(S, L.ring, [], 0, sink(G, white));
      for (const L of this.pierPolys) tris += drapePolygon(S, L.ring, [], 0, sink(G, white));
    } else if (S.cut) {
      // flat ground with a cutting (Cutting.js): the lattice's cells, split along the outline where it crosses one. The
      // split cells are one mesh of their own, left whole (tiling it would add draw calls for a few thousand triangles)
      const l = S.levels[S.levels.length - 1];
      cutG = new SolidBuf(6);
      const poly = (P) => {
        const B = P.length === 4 && Math.abs(P[1][0] - P[0][0] - l.cell) < 1e-6 && Math.abs(P[2][1] - P[1][1] - l.cell) < 1e-6 ? G : cutG;
        const ids = P.map(([x, z]) => B.v(x, S.topAt(x, z), z, 0, 1, 0, white));
        for (let i = 1; i + 1 < ids.length; i++) { B.tri(ids[0], ids[i], ids[i + 1]); tris++; }
      };
      tiles(S.cut, { x0: l.x0, z0: l.z0, x1: l.x0 + (l.nx - 1) * l.cell, z1: l.z0 + (l.nz - 1) * l.cell }, (P, inside) => { if (!inside) poly(P); }, l.cell);
    } else {
      const l = S.levels[S.levels.length - 1];
      tris += drapePolygon(S, [[l.x0, l.z0], [l.x1, l.z0], [l.x1, l.z1], [l.x0, l.z1]], [], 0, sink(G, white));
    }
    this._groundTris = tris;
    const gm = G.build(this.mat.ground); if (gm) { gm.name = 'ground'; gm.renderOrder = DRAW_LATE.ground; this.group.add(gm); }
    const cm = cutG && cutG.build(this.mat.ground); if (cm) { cm.name = 'ground-cut'; cm.renderOrder = DRAW_LATE.ground; this.group.add(cm); }
    // open water, seawalls, piers, rip-rap, boats, distant land (Shore.js / Water.js / Boats.js)
    if (this.landPolys.length) {
      try {
        const SO = this.opts.shore || {};
        this.waterfront = new Waterfront({
          world: this, renderer: this.renderer, level: this.waterLevel, waterMat: this.mat.water, pondMat: this.mat.pond, groundMat: this.mat.ground,
          ferryDock: SO.ferryDock || null, islandFill: SO.islandFill || null, boats: SO.boats || null,
          farland: { ...(SO.farland || {}), ...(this.urls.farland !== undefined ? { url: this.urls.farland } : {}) },
        });
        this.group.add(this.waterfront.build());
      } catch (e) { console.warn('[MapWorld] waterfront failed', e); this.waterfront = null; }
    }
    // ponds / fountains (natural=water inside the city), draped
    const W = new SolidBuf(36);
    for (const w of this.data.water) {
      const r = sanitizeRing(w && w.p); if (!r) continue;
      drapePolygon(S, r, (w.hl || []).map((h) => sanitizeRing(h)).filter(Boolean), 0.07, sink(W, white));
    }
    const wm = W.build(this.mat.pond); if (wm) { wm.name = 'ponds'; this.group.add(wm); }
    this._ponds = wm || null;
    if (this.opts.water && this.opts.water.refraction) this.setWaterRefraction(true);
  }

  _buildFlatAreas() {
    const d = this.data;
    // parks (grass)
    const GS = this.surface;
    // nothing is draped on a cutting's floor (Cutting.js: it is paved wall to wall)
    const open = (s) => (GS.cut ? outsideCut(GS.cut, s) : s);
    const sink = (buf, c) => open({ vert: (x, y, z, n) => buf.v(x, y, z, n[0], n[1], n[2], c), tri: (a, b, e) => buf.idx.push(a, b, e) });
    const Pk = new SolidBuf(4), pkSink = sink(Pk, [1, 1, 1]);
    if (!this.groundLod) for (const pk of d.parks) { // (else drawn with the ground's nodes: GroundLod.js)
      const r = sanitizeRing(pk && pk.p); if (!r) continue;
      drapePolygon(GS, r, (pk.hl || []).map((h) => sanitizeRing(h)).filter(Boolean), 0.03, pkSink);
    }
    const pm = Pk.build(this.mat.grass); if (pm) { pm.name = 'parks'; pm.renderOrder = DRAW_LATE.ground; this.group.add(pm); }
    // parking lots -> asphalt (pieces of the road surface, net.paving). ground.lots: laid out in bays (Ground.js
    // layoutLot: along the lot's mapped aisles, lot.a, else rows in its minimum-area rectangle), each layout's strips
    // (rows of bays, aisles) the lot clipped to them, drawn by the road shader's car park (mode 4) from the layout's
    // frame (ac across the rows, s along them; hw their depth, pw their length; ow the lot's tone); aisles keep the
    // ground over a neighbour's bays, bays over the bare lot (RoadPaving's trim)
    const V = this.net.paving, lotsOn = !!(this.opts.ground && this.opts.ground.lots);
    // a polygon draped on the ground as a piece of the road surface of this tier; vert(B, x, y, z, n): its corner. Its
    // rings are kept packed (x, z pairs) until a tile draws it: as [x, z] arrays Atlanta's lots held 2 MB of heap
    const pack = (q) => Float64Array.from(q.flat()), unpack = (F) => { const o = []; for (let i = 0; i < F.length; i += 2) o.push([F[i], F[i + 1]]); return o; };
    const drape = (tier, r, holes, yOff, vert) => {
      const R = pack(r), H = holes.map(pack), lay = GS.paged ? drapeFlat : drapePolygon; // (hills: in blocks where the ground is even)
      const g = V.part(V.piece(tier), (B) => lay(GS, unpack(R), H.map(unpack), yOff, open({ vert: (x, y, z, n) => vert(B, x, y, z, n), tri: (a, b, e) => B.idx.push(a, b, e) })));
      V.cover(g, ...boxOf(r));
    };
    const free = (x, z) => !(this.raster.get(x, z) & (RBIT.ROAD | RBIT.SERVICE | RBIT.BUILDING | RBIT.SIDEWALK | RBIT.WATER));
    const lotVert = (L, tone) => (B, x, y, z, n) => (!lotsOn ? B.v(x, y, z, 0, 0, 1, 0, 0, 0, 0, -1e5, 0, 1e5, 0, [n[0], n[1], n[2]])
      : B.v(x, y, z, L ? x * L.v[0] + z * L.v[1] - L.v0 : 0, L ? x * L.u[0] + z * L.u[1] - L.u0 : 0, L ? L.used : -1, L ? L.len : 0, 1, tone, 4, -1e5, 0, 1e5, 0, [n[0], n[1], n[2]]));
    d.parking.forEach((pl, i) => {
      const r = sanitizeRing(pl && pl.p); if (!r) return;
      const holes = (pl.hl || []).map((h) => sanitizeRing(h)).filter(Boolean), tone = mulberry32(i * 7919 + 17)();
      drape(0, r, holes, 0.045, lotVert(null, tone)); // cut away under the roads, the bays and an earlier lot
      if (!lotsOn) return;
      for (const L of layoutLot(r, holes, free, pl.a)) {
        L.lot = i; this.lots.push(L);
        const at = (pu, pv) => [L.u[0] * pu + L.v[0] * pv, L.u[1] * pu + L.v[1] * pv];
        for (const [a0, a1, tier] of L.strips) {
          const box = [at(L.ext[0], L.v0 + a0), at(L.ext[1], L.v0 + a0), at(L.ext[1], L.v0 + a1), at(L.ext[0], L.v0 + a1)];
          const outer = clipRing(r, box); if (!outer) continue;
          drape(tier, outer, holes.map((h) => clipRing(h, box)).filter(Boolean), 0.045, lotVert(L, tone));
        }
      }
    });
    // plazas -> pavers (the road material's mode 5) in the road surface, so a road keeps the ground where a plaza
    // overlaps it (tier 0.3, under the roads and a car park's bays and aisles; WORLD_STANDARD rule 7.6: a square whose
    // outline takes in its streets, as Times Square's does, paves only the ground between them); 8 cm up, over the
    // footpaths' ribbons that cross it (minorPath, 6.5 and 7.5 cm); the pavers run along the plaza's longest side
    d.plazas.forEach((pz) => {
      const r = sanitizeRing(pz && pz.p); if (!r) return;
      let u = [1, 0], L = 0;
      r.forEach((a, i) => { const b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > L) { L = l; u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; } });
      drape(0.3, r, (pz.hl || []).map((h) => sanitizeRing(h)).filter(Boolean), 0.08, (B, x, y, z, n) => B.v(x, y, z, z * u[0] - x * u[1], x * u[0] + z * u[1], 0, 0, 0, 0, 5, -1e5, 0, 1e5, 0, [n[0], n[1], n[2]]));
    });
    this._decals = this.lots.length || this.mat.walk ? new GroundDecals() : null; // built after the trees (_buildPits)
    if (this.lots.length) { // wheel stops with the concrete, as its detail (drawn near the camera only: TileBatch detailFar)
      this.net.solid.detail = true;
      lotDetail(this.lots, this.net.solid, this._decals, (x, z) => GS.heightAt(x, z) + 0.045);
      this.net.solid.detail = false;
    }
  }

  /** The ground decals (Ground.js): the accessible bays' marks and, with the walk's `pits`, tree pits under the street trees. */
  _buildDecals() {
    const D = this._decals; this._decals = null;
    if (!D) return;
    if (this.mat.walk && walkStyle(this.opts.ground.walk === true ? 'default' : this.opts.ground.walk).pits && this.props.trees && this.props.trees.placements) {
      const net = this.net, R = this.raster, bad = RBIT.ROAD | RBIT.SERVICE | RBIT.PARK | RBIT.BUILDING | RBIT.WATER;
      this.pitCount = treePits(this.props.trees.placements, D, {
        onWalk: (x, z) => { const v = R.get(x, z); return (v & RBIT.SIDEWALK) && !(v & bad); },
        height: (x, z) => net.gh(x, z) + GROUND.kerb.h,
        dirAt: (x, z) => {
          let best = null, bd = 12;
          net.segHash.forEachNear(x, z, 12, (sg, t, lat, d) => { if (d < bd) { bd = d; best = sg; } });
          if (!best) return null;
          const ex = best.bx - best.ax, ez = best.bz - best.az, l = Math.hypot(ex, ez) || 1;
          return [ex / l, ez / l];
        },
      });
    }
    const m = D.build();
    if (m) this.group.add(m);
  }

  // ================================================================== buildings
  async _buildBuildings(P) {
    if (this.streamOpts) return this._buildBuildingsStreamed(P);
    const b = this.bounds;
    // plugins (e.g. hand-modelled landmarks) claim OSM footprints (`_lm`) so the generic builder skips them
    for (const pl of this.plugins) if (typeof pl.beforeBuildings === 'function') this._runHook(pl, 'beforeBuildings');
    // detail cells ~275 m with the window-unit LOD at 300 m: real openings + instanced window units only near the
    // camera (texture windows are indistinguishable beyond ~250 m); base chunks ~315 m in the district (the four big
    // filler-ring sectors are tiled in _chunkStatic)
    const builder = new BuildingBuilder(b, this._buildingOpts());
    const list = this.data.buildings;
    let n = 0;
    for (let i = 0; i < list.length; i++) {
      const bd = list[i];
      if (!bd) continue;
      if (!bd.lod && this.landPolys.length && Array.isArray(bd.p) && bd.p.length > 2) {
        let sx = 0, sz = 0; for (const q of bd.p) { sx += q[0]; sz += q[1]; }
        if (!this.isLand(sx / bd.p.length, sz / bd.p.length)) bd.water = 1; // bridge towers etc.
      }
      const seedR = buildingRnd(bd, i);
      try { if (builder.add(bd, seedR)) n++; } catch (e) { builder.skipped++; }
      if (i % 600 === 599) { P(0.55 + 0.25 * (i / list.length), 'Buildings'); await nextTask(); }
    }
    this.buildingCount = n - (this.fillerCount || 0);
    for (const m of builder.build(this.mat.facadeSet)) this.group.add(m);
    builder.cells.forEach((c, k) => this._kitPlan(k, c.kit, c.lod));
    this.buildingStats = builder.stats;
    this.buildingSamples = builder.samples;
    console.info('[MapWorld] buildings', builder.stats);
    // plugins that build on the merged buildings (their colliders are registered before the buildings')
    for (const pl of this.plugins) if (typeof pl.afterBuildings === 'function') this._runHook(pl, 'afterBuildings');
    P(0.82, 'Colliders');
    for (const [outer, holes, mh, h, base = 0] of builder.colliders) {
      // ground-standing buildings reach 1 m below their lowest footprint point (see Buildings.js)
      const y0 = base + (mh > 0 ? mh : -1);
      for (const bx of polygonToBoxes(outer, holes)) this.colliders.add(bx[0], y0, bx[2], base + h, bx[1], bx[3], 1);
    }
    this.buildingSkipped = builder.skipped;
  }

  /**
   * Building i's (data.buildings) footprint and facade grid as Buildings.js draws them: { fp (BuildingBuilder.footprint:
   * outer ring, base, h), bayW, fh, windows, curtain, relief } (BuildingBuilder.grid), null for one it does not draw.
   */
  facadeGrid(i) {
    const bd = this.data.buildings[i];
    if (!bd || bd._lm) return null;
    const B = (this._gridProbe ||= new BuildingBuilder(this.bounds, { ...this._buildingOpts(), grid: false }));
    const fp = (this._footprints && this._footprints[i]) || B.footprint(bd);
    return fp ? { fp, ...B.grid(bd, fp, buildingRnd(bd, i)) } : null;
  }

  // ================================================================== buildings, streamed per tile
  /** BuildingBuilder options (shared by the full build and the tile builders). */
  _buildingOpts() {
    const o = this.opts, BO = o.buildings || {}, raster = this.raster, b = this.bounds;
    // a grid of cells m metres wide, or without m of n a side, more on a map where one would be wider than `most`: a cell
    // is built and shown by the distance to its middle, so one of 2 km (8 a side of a 15 km map) hardly ever showed its near detail
    const fit = (m, n, most) => [b.maxX - b.minX, b.maxZ - b.minZ].map((w) => (m ? Math.max(1, Math.round(w / m)) : Math.max(n, Math.ceil(w / most))));
    return {
      // a building stands at street level, also over a cutting (Cutting.js)
      groundAt: (x, z) => (this.isLand(x, z) ? this.surface.topAt(x, z) : this.waterLevel),
      // and a building raised over a road the cutting lowers sits at street level
      lowered: this.surface.cut ? (x, z) => this.surface.cut.inside(x, z) && this.surface.topAt(x, z) - this.surface.cut.floorAt(x, z) > 1 : null,
      // street-facing wall test: road / sidewalk just outside the wall
      streetAt: raster ? (x, z) => raster.any(x, z, 1.6, RBIT.ROAD | RBIT.SIDEWALK) : null,
      roadAt: raster ? (x, z) => raster.any(x, z, 0.3, RBIT.ROAD) : null,
      // Bridge clearances are measured from the bare roof. Keep a stair bulkhead (3.6 m) or
      // an air handler out of the girders, including along the sloping edges of a viaduct.
      roofBlocked: this.deckHash ? (x, z, y, radius) => {
        let blocked = false;
        this.deckHash.forEachNear(x, z, radius, (s, t) => {
          const gap = s.ha + (s.hb - s.ha) * t - y;
          if (gap >= 0 && gap < BRIDGE.depth.freeway + 3.6 + radius * BRIDGE.hardGrade) blocked = true;
        });
        return blocked;
      } : null,
      offset: this.offset, kit: BO.kit || null,
      // tileSize / cellSize (m): the district tiles' and the detail cells' size whatever the map's
      baseGrid: BO.baseGrid || o.baseGrid || fit(BO.tileSize, 7, TILE_MAX), detailGrid: BO.detailGrid || o.detailGrid || fit(BO.cellSize, 8, CELL_MAX),
      lodDist: BO.lodDist || o.buildingLod || 300,
      detailFloors: BO.detailFloors ?? 4, maxWindows: BO.maxWindows ?? 120000, style: BO.style || null, windowShadows: BO.windowShadows,
    };
  }

  /**
   * Streaming: footprints + colliders of every building now (the colliders kept per sector), geometry per tile on demand
   * (TileStreamer): district tiles = the base chunks of the full build (same buildings, same order, same per-building
   * seeds, so a built tile is identical to its chunk), filler-ring tiles = fillerCell squares: shells + far-LOD shells.
   * Detail tiles (one per detail cell of a district tile) add that cell's near-LOD detail (real openings + window units)
   * within lodDist * 1.05 + detailMargin of the cell's LOD point. Only the tiles within spawnRadius (and pinned ones) are
   * built here; plugins' afterBuildings hooks see those.
   */
  async _buildBuildingsStreamed(P) {
    const SO = this.streamOpts, b = this.bounds;
    for (const pl of this.plugins) if (typeof pl.beforeBuildings === 'function') this._runHook(pl, 'beforeBuildings');
    const bopts = this._bopts = this._buildingOpts();
    const probe = new BuildingBuilder(b, { ...bopts, grid: false });
    const list = this.data.buildings, fps = this._footprints = new Array(list.length);
    const groups = new Map(), FC = SO.fillerCell, pin = typeof SO.pin === 'function' ? SO.pin : null;
    let n = 0, skipped = 0;
    for (let i = 0; i < list.length; i++) {
      const bd = list[i];
      if (!bd) continue;
      if (!bd.lod && this.landPolys.length && Array.isArray(bd.p) && bd.p.length > 2) {
        let sx = 0, sz = 0; for (const q of bd.p) { sx += q[0]; sz += q[1]; }
        if (!this.isLand(sx / bd.p.length, sz / bd.p.length)) bd.water = 1; // bridge towers etc.
      }
      if (bd._lm) continue;
      let fp = null;
      try { fp = probe.footprint(bd); } catch { fp = null; }
      if (!fp) { skipped++; continue; }
      fps[i] = fp; n++;
      const [cx, cz] = fp.c, district = probe.inRegion(cx, cz);
      let gi, gj;
      if (district) { const k = probe.baseIndex(cx, cz); gi = k % probe.bnx; gj = Math.floor(k / probe.bnx); } else { gi = Math.floor(cx / FC); gj = Math.floor(cz / FC); }
      const key = (district ? 'd' : 'f') + gi + ',' + gj;
      let g = groups.get(key);
      if (!g) groups.set(key, (g = { district, i: gi, j: gj, ids: [], minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity, maxH: 0, cells: new Set(), pinned: false }));
      g.ids.push(i);
      for (const q of fp.outer) { if (q[0] < g.minX) g.minX = q[0]; if (q[0] > g.maxX) g.maxX = q[0]; if (q[1] < g.minZ) g.minZ = q[1]; if (q[1] > g.maxZ) g.maxZ = q[1]; }
      if (fp.h > g.maxH) g.maxH = fp.h;
      if (district && !bd.lod) g.cells.add(probe.cellIndex(cx, cz));
      if (pin && !g.pinned) { try { g.pinned = !!pin(bd, this.data); } catch { /* ignore */ } }
      if (i % 2000 === 1999) { P(0.55 + 0.05 * (i / list.length), 'Buildings'); await nextTask(); }
    }
    this.buildingCount = n - (this.fillerCount || 0);
    this.buildingSkipped = skipped;
    // style.massing: the buildings' tops for the party walls and the sky occlusion (every footprint is known now)
    if (bopts.style && bopts.style.massing === true) bopts.heights = new BuildingHeights(fps);
    this.buildingSamples = [];
    // ---- the streamer: building tiles (level 1: shells + far-LOD shells) and, per detail cell of a district tile, a
    // child tile with the near-LOD detail (real openings + window units) that attaches to its parent's THREE.LOD
    const S = this._streamerOf(SO);
    const lodDist = bopts.lodDist, detailR = lodDist * 1.05 + SO.detailMargin;
    // THREE.LOD's metric: camera distance to the detail cell's reference point (cell centre, y = 40)
    const cellDist = (t, x, y, z) => Math.hypot(x - t.cx, y - 40, z - t.cz);
    const LD = S.addLayer({ name: 'district', radius: SO.radius, keep: SO.keep });
    const LF = S.addLayer({ name: 'filler', cell: FC, radius: SO.fillerRadius, keep: SO.fillerKeep });
    const LN = S.addLayer({
      name: 'detail', radius: detailR, keep: SO.detailKeep,
      want: (t, view, _s, px, pz) => {
        const m = Math.min(cellDist(t, view.x, view.y, view.z), cellDist(t, px, view.y, pz));
        t.dd = m; t.d = TileStreamer.rectDist(t, view.x, view.z);
        t.prio = m - lodDist; // < 0: the LOD already shows the near level (late)
        return m <= detailR || (t.level >= 1 && m <= detailR + SO.detailKeep) ? 1 : 0;
      },
    });
    const W2 = (b.maxX - b.minX) / probe.dnx / 2, H2 = (b.maxZ - b.minZ) / probe.dnz / 2;
    // the far city: a box per district building, hidden while its tile is built (the tiles stand only near the camera)
    const FB = SO.far ? (this.farBuildings = new FarBuildings(typeof SO.far === 'object' ? SO.far : {})) : null;
    if (FB) {
      for (const g of groups.values()) {
        if (!g.district) continue;
        for (const i of g.ids) {
          const bd = list[i];
          if (bd.h < 2) continue; // a hedge or a garden wall: nothing to see from there
          const seedR = buildingRnd(bd, i); // as the tile's build
          FB.add(i, fps[i], probe.farColour(bd, fps[i], seedR), `${g.i},${g.j}`);
        }
      }
      this.group.add(FB.build());
      if (this.occlusion && this.renderer) FB.inField({ renderer: this.renderer, occlusion: this.occlusion, cell: 120 });
    }
    for (const g of groups.values()) {
      const t = {
        minX: g.minX, maxX: g.maxX, minZ: g.minZ, maxZ: g.maxZ, reach: Math.min(SO.maxReach, SO.heightReach * g.maxH), pinned: g.pinned,
        ids: g.ids, maxH: g.maxH, objs: null, lods: null, detailedByCell: null,
      };
      t.build = () => this._tileBuild(t);
      t.dispose = () => this._tileDispose(t);
      S.addTile(g.district ? LD : LF, g.i, g.j, t);
      if (!g.district) continue;
      for (const key of [...g.cells].sort((a, c) => a - c)) {
        const [cx, cz] = probe.cellCentre(key);
        const c = { parent: t, cellKey: key, cx, cz, minX: cx - W2, maxX: cx + W2, minZ: cz - H2, maxZ: cz + H2, near: null };
        c.build = () => this._detailBuild(c);
        c.dispose = () => this._detailDispose(c);
        S.addTile(LN, key, g.i * 1000 + g.j, c);
      }
    }
    // pop-in instrumentation: how far from the camera tiles appear / near detail arrives
    const log = this.streamLog = { commits: 0, minDist: Infinity, detailCommits: 0, lateDetail: 0 };
    S.onCommit = (t, level, view, from) => {
      if (!view || !this.loaded) return;
      log.commits++;
      if (t.parent) { log.detailCommits++; if (cellDist(t, view.x, view.y, view.z) < lodDist) log.lateDetail++; }
      else if (from === 0) log.minDist = Math.min(log.minDist, TileStreamer.rectDist(t, view.x, view.z));
    };
    // ---- build the spawn neighbourhood now (the loading screen waits only for these)
    const sp = this._spawn.position, gy = this.getGroundHeight(sp.x, sp.z);
    const t0 = performance.now();
    const eager = await S.prewarm({ x: sp.x, y: gy + 3, z: sp.z, h: 3 }, { radius: SO.spawnRadius, onProgress: (f) => P(0.6 + 0.2 * f, 'Buildings') });
    this.streamLoad = { eagerTiles: eager, tiles: S.tiles.length, ms: Math.round(performance.now() - t0) };
    console.info('[MapWorld] buildings streamed:', this.streamLoad, `(${n} buildings, ${S.tiles.filter((t) => t.pinned).length} pinned tiles)`);
    // plugins that build on the merged buildings (their colliders are registered before the buildings')
    for (const pl of this.plugins) if (typeof pl.afterBuildings === 'function') this._runHook(pl, 'afterBuildings');
    if (SO.streamColliders) return;
    P(0.82, 'Colliders');
    for (let i = 0; i < fps.length; i++) {
      const fp = fps[i]; if (!fp) continue;
      // ground-standing buildings reach 1 m below their lowest footprint point (see Buildings.js)
      const y0 = fp.base + (fp.mh > 0 ? fp.mh : -1);
      for (const bx of polygonToBoxes(fp.outer, fp.holes)) this.colliders.add(bx[0], y0, bx[2], fp.base + fp.h, bx[1], bx[3], 1);
    }
  }

  /** The streamer of the tiles (roads, buildings), made by the first that needs it. */
  _streamerOf(SO) {
    return this.streamer || (this.streamer = new TileStreamer({
      budgetMs: SO.budgetMs, maxConcurrent: SO.maxConcurrent, uploadBytesPerFrame: SO.uploadBytesPerFrame,
      lookAhead: SO.lookAhead, urgentRadius: SO.urgentRadius, altitudeScale: SO.altitudeScale,
    }));
  }

  // Register before the road prewarm so jumps and the first frame include both layers.
  _streamWalks() {
    const opts = this.streamOpts, streamer = this._streamerOf(opts);
    const layer = streamer.addLayer({ name: 'walks', radius: opts.walkRadius, keep: opts.roadKeep });
    for (const tile of this.net.walkTiles.values()) {
      tile.build = () => this._walkBuild(tile);
      tile.dispose = () => {
        for (const m of tile.objs || []) { this.group.remove(m); m.geometry.dispose(); }
        tile.objs = null;
      };
      streamer.addTile(layer, tile.i, tile.j, tile);
    }
  }

  * _walkBuild(tile) {
    const meshes = yield* this.net.walkMeshes(tile, this.mat.walk || this.mat.concrete, !!this.mat.walk);
    let bytes = 0;
    for (const m of meshes) {
      m.geometry.userData.ownArrays = true;
      m.userData.streamed = true;
      bytes += geoBytes(m.geometry);
    }
    return {
      bytes,
      attach: () => {
        tile.objs = meshes;
        for (const m of meshes) { this.group.add(m); this._trimTile?.(m); }
      },
      discard: () => { for (const m of meshes) m.geometry.dispose(); },
    };
  }

  // ================================================================== the road surface
  /**
   * The road surface (RoadPaving.js) in square tiles of streaming.roadTile m that hold some of it, each one mesh
   * ('roads', world space, the road material). With streaming: a 'roads' layer of the streamer, a tile built when it
   * comes within the road reach of the camera (roadRadius, else roadReach(camera): every road that can be seen) and
   * freed past roadKeep more; the tiles within reach of the spawn built now, with `pool` drawn here and cut in its
   * workers (RoadPaving.buildAhead). Without (headless, ?nostream): every tile now.
   */
  async _buildRoads(pool = null) {
    const V = this.net.paving, SO = this.streamOpts, T = (SO && SO.roadTile) || DEFAULT_STREAMING.roadTile, k = Math.max(1, Math.round(T / V.cell)), size = k * V.cell;
    const at = new Map();
    for (const [i, j] of V.cellList()) { const ti = Math.floor(i / k), tj = Math.floor(j / k); at.set(`${ti},${tj}`, [ti, tj]); }
    const tiles = [...at.values()].map(([i, j]) => ({ i, j, minX: i * size, maxX: (i + 1) * size, minZ: j * size, maxZ: (j + 1) * size, mesh: null }));
    if (!SO) {
      for (const t of tiles) { const B = V.drain(t.minX, t.minZ, t.maxX, t.maxZ); if (B) this.group.add(t.mesh = this._roadMesh(B, t)); }
      return;
    }
    const S = this._streamerOf(SO), keep = SO.roadKeep, ahead = new Map(); // tile -> what buildAhead came to
    const L = this.roadLayer = S.addLayer({
      name: 'roads', radius: 0, keep,
      want: (t, view, _s, px, pz) => {
        const R = this._roadReach(), d = Math.min(TileStreamer.rectDist(t, view.x, view.z), TileStreamer.rectDist(t, px, pz));
        t.d = d; t.prio = d - R;
        return d <= R || (t.level >= 1 && d <= R + keep) ? 1 : 0;
      },
    });
    for (const t of tiles) {
      t.build = () => ahead.get(t) || this._roadBuild(t);
      t.dispose = () => { if (t.mesh) { if (this.occlusion) this.occlusion.lists.delete(t.mesh); this.group.remove(t.mesh); disposeRoad(t.mesh); t.mesh = null; } };
      S.addTile(L, t.i, t.j, t);
    }
    const sp = this._spawn.position, t0 = performance.now(), R = this._roadReach();
    V.keepDrawn(k);
    if (pool && pool.ready) for (const t of tiles.filter((q) => TileStreamer.rectDist(q, sp.x, sp.z) <= R)) {
      ahead.set(t, V.buildAhead(t, pool, SO.roadCell, this.occlusion ? ROAD_PART : 0).then((r) => this._roadTile(r && r.B, t, r && r.split), () => this._roadTile(V.drain(t.minX, t.minZ, t.maxX, t.maxZ), t))); // (no worker after all: here)
      await nextTask();
    }
    const n = await S.prewarm({ x: sp.x, y: this.getGroundHeight(sp.x, sp.z) + 3, z: sp.z, h: 3 }, { radius: R });
    V.keepDrawn(0); ahead.clear();
    this.roadLoad = { eagerTiles: n, tiles: tiles.length, ms: Math.round(performance.now() - t0) };
  }

  /** m: how far from the camera the road surface's tiles are built (see _buildRoads); Infinity without a camera. */
  _roadReach() {
    const SO = this.streamOpts;
    return SO && SO.roadRadius ? SO.roadRadius : roadReach(this._camera || (this.atmo && this.atmo.camera));
  }

  /**
   * A game's own static things (a group, or one mesh) drawn like the world's, by what of them is in sight: a big mesh by
   * its parts (render/PartDraw.js), an instanced one by squares of `cell` metres (render/InstanceField.js: matrices and
   * colours only), a CulledBatchedMesh without what is hidden. Before their arrays are let go (trimMemory). Nothing in it
   * may move afterwards. On a tier without occlusion it is left as it is.
   * @param {THREE.Object3D} root @param {{ cell?: number, size?: number }} [o]  size: metres, a part's box at most
   */
  inSight(root, { cell = 80, size = 24 } = {}) {
    if (!this.occlusion || !this.renderer || !root) return root;
    const fields = [];
    root.traverse((m) => {
      if (m instanceof CulledBatchedMesh) this._occlude(m);
      else if (m.isInstancedMesh) { if (!m.isSkinnedMesh && m.count * (m.geometry.index || m.geometry.attributes.position).count > 3000 && !Object.values(m.geometry.attributes).some((a) => a.isInstancedBufferAttribute)) fields.push(m); }
      else if (m.isMesh && !m.isBatchedMesh && !m.isSkinnedMesh && !m.drawParts) m.drawParts = meshParts(m.geometry, { size });
    });
    for (const m of fields) instanceField([m], { renderer: this.renderer, occlusion: this.occlusion, cell });
    return root;
  }

  /** A batch whose view leaves out what is hidden behind the buildings, its list made ahead of each frame. */
  _occlude(m) { m.occlusion = this.occlusion; this.occlusion.lists.add(m); }

  /** A road tile's build (generator; RoadPaving.build): its mesh, added on commit. */
  * _roadBuild(t) { return this._roadTile(yield* this.net.paving.build(t.minX, t.minZ, t.maxX, t.maxZ), t); }

  /** A road tile's build result (TileStreamer) from its RoadBuf (null: it has none) and, where a worker made them, its split. */
  _roadTile(B, t, split = null) {
    if (!B) return { bytes: 0 };
    const m = this._roadMesh(B, t, split);
    return {
      bytes: geoBytes(m.geometry),
      attach: () => { t.mesh = m; this.group.add(m); this._trimTile?.(m); },
      discard: () => { if (this.occlusion) this.occlusion.lists.delete(m); disposeRoad(m); },
    };
  }

  /** Road tile t's mesh from its RoadBuf (its arrays its own: render/Memory.js hands them back at the upload). */
  _roadMesh(B, t, split = null) {
    const m = B.build(this.mat.road);
    m.name = 'roads'; m.renderOrder = DRAW_LATE.road; m.geometry.userData.ownArrays = true; m.userData.tile = { minX: t.minX, maxX: t.maxX, minZ: t.minZ, maxZ: t.maxZ };
    // TileBatch culls inside the tile. The first frame uploads even an
    // offscreen tile and releases its static arrays before a U-turn.
    const cell = this.streamOpts?.roadCell;
    if (!cell) { if (this.occlusion) m.drawParts = meshParts(m.geometry, { tris: 200, size: 48 }); return m; }
    const r = chunkMesh(m, { cell, batch: true, release: true, split, parts: this.occlusion ? ROAD_PART : 0 });
    if (r.isTileBatch && this.occlusion) this._occlude(r);
    return r;
  }

  /** Building tile build (level 1): generator, one building / one geometry per slice; nothing touches the scene. */
  * _tileBuild(t) {
    const bld = new TileBuildingBuilder(this.bounds, this._bopts, 'low');
    const list = this.data.buildings, fps = this._footprints, byCell = new Map();
    // Until commit these belong to the job. Cancelled tiles leave no invisible walls.
    const boxes = this.streamOpts?.streamColliders && !t.collidersAdded ? [] : null;
    for (const i of t.ids) {
      const bd = list[i];
      const seedR = buildingRnd(bd, i); // as the full build
      try {
        const fp = fps ? fps[i] : bld.footprint(bd);
        if (boxes && fp) {
          const y0 = fp.base + (fp.mh > 0 ? fp.mh : -1);
          for (const b of polygonToBoxes(fp.outer, fp.holes)) boxes.push(b[0], y0, b[2], fp.base + fp.h, b[1], b[3]);
        }
        if (fp && bld.add(bd, seedR, fp) && bld.lastDetailed) {
          const k = bld.cellIndex(fp.c[0], fp.c[1]);
          let a = byCell.get(k); if (!a) byCell.set(k, (a = [])); a.push(i);
        }
      } catch (e) { bld.skipped++; }
      yield;
    }
    const out = yield* bld.meshes(this.mat.facadeSet);
    const cell = this.streamOpts?.shellCell;
    // Pinning reserves the original geometry for plugin edits. Otherwise
    // one draw per district can skip whole blocks in each shadow pass.
    if (!this.occlusion && cell > 0 && out.base && !t.pinned) shellRanges(localizeMeshOrigin(out.base), cell);
    t.stats = { detailed: bld.detailed, tris: out.tris };
    const attach = () => {
      if (boxes) {
        for (let i = 0; i < boxes.length; i += 6) this.colliders.add(boxes[i], boxes[i+1], boxes[i+2], boxes[i+3], boxes[i+4], boxes[i+5], 1);
        t.collidersAdded = true;
      }
      return this._tileAttach(t, out, byCell);
    };
    return { bytes: out.bytes, attach, discard: () => this._discardOut(out) };
  }

  _discardOut(out) {
    if (out.base) disposeStreamed(out.base);
    for (const e of out.cells) { if (e.far) disposeStreamed(e.far); if (e.near) disposeStreamed(e.near); }
  }

  _tileAttach(t, out, byCell) {
    const lodDist = this._bopts.lodDist;
    t.objs = []; t.lods = new Map(); t.detailedByCell = byCell;
    // tiles attached after load get their local origins here (load-time tiles: _chunkStatic, after the plugin hooks)
    if (this.loaded) { if (out.base) this._localizeBuildings(out.base); for (const e of out.cells) if (e.far) this._localizeBuildings(e.far); }
    if (out.base) { out.base.userData.streamed = true; this.group.add(out.base); t.objs.push(out.base); if (this.occlusion) this.occlusion.add(out.base); }
    if (this.farBuildings) this.farBuildings.show(t.ids, false);
    for (const e of out.cells) {
      // as BuildingBuilder.build: a THREE.LOD at the detail cell centre; far level now, near level from the detail tile
      const lod = new THREE.LOD();
      lod.name = 'buildings-detail'; lod.userData.streamed = true;
      lod.position.set(e.cx, 40, e.cz);
      const far = e.far || new THREE.Object3D();
      lod.addLevel(far, lodDist, 0.05);
      lod.updateMatrix();
      this.group.add(lod); t.objs.push(lod);
      t.lods.set(e.key, { lod, far });
    }
    if (this._trimTile) for (const obj of t.objs) this._trimTile(obj);
    shadowTile(this.atmo, t);
  }

  _tileDispose(t) {
    if (t.objs) shadowTile(this.atmo, t);
    if (this.farBuildings && t.objs) this.farBuildings.show(t.ids, true);
    if (t.objs) for (const o of t.objs) { this.group.remove(o); disposeStreamed(o); if (this.occlusion) this.occlusion.remove(o); }
    t.objs = null; t.lods = null; t.detailedByCell = null;
  }

  /** Detail tile build (near-LOD walls + window units of one detail cell of a built district tile). */
  * _detailBuild(c) {
    const p = c.parent, ids = (p.detailedByCell && p.detailedByCell.get(c.cellKey)) || [];
    const bld = new TileBuildingBuilder(this.bounds, this._bopts, 'near');
    const list = this.data.buildings, fps = this._footprints;
    for (const i of ids) {
      const bd = list[i];
      const seedR = buildingRnd(bd, i);
      try { bld.add(bd, seedR, fps?.[i]); } catch (e) { bld.skipped++; }
      yield;
    }
    const out = yield* bld.meshes(this.mat.facadeSet);
    const e = out.cells.find((q) => q.key === c.cellKey && q.near) || null;
    for (const q of out.cells) if (q !== e && q.near) disposeStreamed(q.near);
    return {
      bytes: out.bytes,
      attach: () => {
        const L = p.lods && p.lods.get(c.cellKey);
        if (!e) return;
        if (!L) { disposeStreamed(e.near); return; }
        this._localizeBuildings(e.near);
        if (this.windows) this.windows.take(c, e.near, L.lod);
        L.lod.addLevel(e.near, 0); c.near = e.near; c.lod = L; shadowTile(this.atmo, c);
        this._kitPlan(c, e.kit, L.lod); // keyed by the detail tile: a cell shared by two district tiles has a plan from each
        this._trimTile?.(e.near);
      },
      discard: () => { if (e) disposeStreamed(e.near); },
    };
  }

  /** A detail tile's building-kit plan to draw (key: the load-time cell or the streamed detail tile), and its colliders (stoops on the sidewalk) once per key. */
  _kitPlan(key, plan, lod) {
    if (!this.buildingKit || !plan) return;
    this.buildingKit.add(key, plan, lod);
    const done = this._kitColliders || (this._kitColliders = new Set());
    if (done.has(key)) return;
    done.add(key);
    for (const b of plan.boxes) this.colliders.add(b[0], b[1], b[2], b[3], b[4], b[5], 1, b[6], b[7]);
  }

  /** Detail tile -> 0: take the near level out of the parent's LOD (far shells stay) and free it. */
  _detailDispose(c) {
    if (!c.near) return;
    if (this.buildingKit) this.buildingKit.remove(c);
    if (this.windows) this.windows.remove(c);
    const L = c.lod, lv = L.lod.levels, i = lv.findIndex((l) => l.object === c.near);
    if (i >= 0) lv.splice(i, 1);
    L.lod.remove(c.near);
    disposeStreamed(c.near);
    L.far.visible = true; L.lod._currentLevel = 0;
    c.near = null; c.lod = null; shadowTile(this.atmo, c);
  }

  /** Building stats of the resident tiles (streaming) or of the full build. */
  get buildingTiles() {
    if (!this.streamer) return null;
    const S = this.streamer, by = { district: [0, 0], filler: [0, 0], detail: [0, 0] };
    for (const t of S.tiles) if (by[t.layer.name]) by[t.layer.name][t.level ? 1 : 0]++;
    return { district: { built: by.district[1], of: by.district[0] + by.district[1] }, detail: { built: by.detail[1], of: by.detail[0] + by.detail[1] }, filler: { built: by.filler[1], of: by.filler[0] + by.filler[1] }, residentMB: +(S.stats.residentBytes / 1e6).toFixed(1) };
  }

  // ================================================================== context ring (low detail)
  /** Bake-frame circles kept free of filler lots: o.clearZones + every plugin's clearZones(). */
  _clearZones() {
    const zones = [...(this.opts.clearZones || [])];
    for (const pl of this.plugins) if (typeof pl.clearZones === 'function') { try { zones.push(...(pl.clearZones() || [])); } catch (e) { console.warn('[MapWorld] clearZones failed', e); } }
    return zones;
  }

  _makeFiller() {
    const d = this.data, b = this.bounds;
    const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
    const halfW = Math.max(b.maxX - b.minX, b.maxZ - b.minZ) / 2;
    const Rout = halfW + 1000;
    // the ring: a disc round the box, a v2 map's a band round its outline (radius: halfW + the distance out of it)
    const ch = d.charted ? this.charted : null;
    const radius = ch ? (x, z) => halfW + (ch.has(x, z) ? 0 : ch.edge(x, z)) : (x, z) => Math.hypot(x - cx, z - cz);
    // dominant street-grid angle per quadrant from the real roads
    const quad = (x, z) => quadOf(x, z, cx, cz), angles = gridAngles(d.roads, cx, cz);
    const rnd = mulberry32(777);
    const BW = 128, BH = 92, street = 9.5;
    const seen = new Set();
    let count = 0;
    const inCity = ch ? (x, z) => radius(x, z) < halfW + 25 : (x, z) => x > b.minX - 25 && x < b.maxX + 25 && z > b.minZ - 25 && z < b.maxZ + 25;
    // keep lots off clear zones (plugin landmark sites etc.); zones are in the bake frame
    const off = this.offset || { x: 0, z: 0 };
    const clear = this._clearZones().map((c) => ({ x: c.x - off.x, z: c.z - off.z, r: c.r }));
    const blocked = (x, z) => clear.some((c) => Math.hypot(x - c.x, z - c.z) < c.r);
    const roofCols = ['#e6e6e2', '#d8d6d0', '#7d7d7b', '#5b5b5c', '#9a968e', '#b9b4aa', '#6e7466'];
    for (let q = 0; q < 4; q++) {
      const th = angles[q], ux = Math.cos(th), uz = Math.sin(th), vx = -uz, vz = ux;
      const N = Math.ceil((ch ? Math.hypot(b.maxX - b.minX, b.maxZ - b.minZ) / 2 + 1000 : Rout) / Math.min(BW, BH)) + 1;
      for (let i = -N; i <= N; i++) for (let k = -N; k <= N; k++) {
        const bx = cx + ux * i * BW + vx * k * BH, bz = cz + uz * i * BW + vz * k * BH;
        if (radius(bx, bz) > Rout) continue;
        const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, c]) => [bx + ux * a * BW / 2 + vx * c * BH / 2, bz + uz * a * BW / 2 + vz * c * BH / 2]);
        if (C.some((p) => quad(p[0], p[1]) !== q)) continue;
        if (C.some((p) => inCity(p[0], p[1])) || inCity(bx, bz)) continue;
        if (!C.every((p) => this.isLand(p[0], p[1])) || !this.isLand(bx, bz)) continue;
        // streets around the block (deduplicated)
        for (let e = 0; e < 4; e++) {
          const p0 = C[e], p1 = C[(e + 1) % 4];
          const kk = `${Math.round((p0[0] + p1[0]) / 4)},${Math.round((p0[1] + p1[1]) / 4)}`;
          if (seen.has(kk)) continue; seen.add(kk);
          d.roads.push({ p: [[p0[0], p0[1]], [p1[0], p1[1]]], c: 'residential', l: 2, filler: 1 });
        }
        // lots
        const dist = radius(bx, bz);
        const t = clamp((dist - halfW) / 1000, 0, 1);
        const hBase = lerp(30, 11, t);
        const iw = BW - 2 * street - 2, ih = BH - 2 * street - 2;
        const nx = 3 + Math.floor(rnd() * 3), nz = 2;
        for (let a = 0; a < nx; a++) for (let c = 0; c < nz; c++) {
          if (rnd() < 0.06) continue;
          const l0 = -iw / 2 + (iw * a) / nx + 0.4, l1 = -iw / 2 + (iw * (a + 1)) / nx - 0.4;
          const m0 = -ih / 2 + (ih * c) / nz + 0.4, m1 = -ih / 2 + (ih * (c + 1)) / nz - 0.4;
          const ring = [[l0, m0], [l1, m0], [l1, m1], [l0, m1]].map(([p, s]) => [bx + ux * p + vx * s, bz + uz * p + vz * s]);
          let h = hBase * (0.45 + rnd() * 1.05);
          if (rnd() < 0.04 * (1 - t)) h += 30 + rnd() * 70;
          else if (rnd() < 0.08) h *= 1.6; // a few mid-rises break up the skyline
          const lc = ring.reduce((a, q) => [a[0] + q[0] / 4, a[1] + q[1] / 4], [0, 0]);
          if (blocked(lc[0], lc[1])) continue;
          const fb = { p: ring, h: Math.round(h * 10) / 10, t: rnd() < 0.55 ? 'apartments' : rnd() < 0.5 ? 'commercial' : 'yes', lod: 1 };
          if (rnd() < 0.6) fb.rc = roofCols[Math.floor(rnd() * roofCols.length)];
          if (h < 13 && rnd() < 0.22) { fb.r = rnd() < 0.6 ? 'gabled' : 'hipped'; fb.rc = rnd() < 0.5 ? '#6a5d55' : '#8c5444'; }
          d.buildings.push(fb);
          count++;
        }
      }
    }
    this.fillerCount = count;
    this._fillerGrid = { cx, cz, Rout, angles, BW, BH, street };
    this._makeOuterLots(angles, cx, cz, Rout, BW, BH, street, inCity, blocked, radius);
  }

  /**
   * Outer land (beyond the filler ring, to the map edge): low context blocks on the same street grid,
   * drawn as one instanced mesh by the Waterfront (Shore.js) instead of full filler buildings. radius(x, z): the
   * filler's distance (a disc's radius, or halfW + the distance out of a v2 map's outline).
   */
  _makeOuterLots(angles, cx, cz, Rout, BW, BH, street, inCity, blocked, radius) {
    const OB = this.outerBox, rnd = mulberry32(4243);
    const lots = this._outerLots = [];
    const quad = (x, z) => quadOf(x, z, cx, cz);
    const maxD = Math.max(...[[OB.minX, OB.minZ], [OB.maxX, OB.minZ], [OB.minX, OB.maxZ], [OB.maxX, OB.maxZ]].map(([x, z]) => Math.hypot(x - cx, z - cz)));
    const inBox = (x, z) => x > OB.minX + 30 && x < OB.maxX - 30 && z > OB.minZ + 30 && z < OB.maxZ - 30;
    // mainland only (the islands get their own treatment in Shore.js)
    let main = null, best = 0;
    for (const L of this.landPolys) { const a = Math.abs(signedArea(L.ring)); if (a > best) { best = a; main = L; } }
    if (!main) return;
    const onMain = (x, z) => (main.idx ? main.idx.contains(x, z) : pointInRing(x, z, main.ring));
    for (let q = 0; q < 4; q++) {
      const th = angles[q], ux = Math.cos(th), uz = Math.sin(th), vx = -uz, vz = ux;
      const N = Math.ceil(maxD / Math.min(BW, BH)) + 1;
      for (let i = -N; i <= N; i++) for (let k = -N; k <= N; k++) {
        const bx = cx + ux * i * BW + vx * k * BH, bz = cz + uz * i * BW + vz * k * BH;
        const dist = radius(bx, bz);
        if (dist <= Rout || !inBox(bx, bz) || quad(bx, bz) !== q || inCity(bx, bz)) continue;
        const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, c]) => [bx + ux * a * BW / 2 + vx * c * BH / 2, bz + uz * a * BW / 2 + vz * c * BH / 2]);
        if (C.some((p) => quad(p[0], p[1]) !== q || !inBox(p[0], p[1]))) continue;
        if (!C.every((p) => onMain(p[0], p[1])) || !onMain(bx, bz) || blocked(bx, bz)) continue;
        const hc = this.terrain ? this.terrain.rawHeightAt(bx, bz) : 0; // headless (dev/traffic-sim.mjs): flat
        if (hc > 150) continue; // the high hills stay natural
        const iw = BW - 2 * street - 4, ih = BH - 2 * street - 4;
        const far = dist > 3300;
        const nx = far ? 1 + Math.floor(rnd() * 2) : 2 + Math.floor(rnd() * 2), nz = far ? 1 : 2;
        for (let a = 0; a < nx; a++) for (let c = 0; c < nz; c++) {
          if (rnd() < 0.08) continue;
          const l0 = -iw / 2 + (iw * a) / nx + 1.2, l1 = -iw / 2 + (iw * (a + 1)) / nx - 1.2;
          const m0 = -ih / 2 + (ih * c) / nz + 1.2, m1 = -ih / 2 + (ih * (c + 1)) / nz - 1.2;
          const lcx = (l0 + l1) / 2, lcz = (m0 + m1) / 2;
          let h = 7 + rnd() * 7;
          if (rnd() < 0.06) h += 10 + rnd() * 22;
          lots.push([bx + ux * lcx + vx * lcz, bz + uz * lcx + vz * lcz, l1 - l0, m1 - m0, th, h, Math.floor(rnd() * 7)]);
        }
      }
    }
  }

  // ================================================================== culling
  /**
   * Split the big merged static meshes into tiles (MeshChunker) so the main view and both shadow cascades cull
   * them per tile instead of shading the whole city in every pass. Runs last: plugins edit the merged building /
   * structure geometry in place while they build; plugin chunk() hooks add their own big meshes.
   */
  async _chunkStatic() {
    const t0 = performance.now(), o = this.opts;
    let tiles = 0;
    for (const { mesh, how } of this._tilePlan()) {
      const split = await this._splits?.get(mesh), r = replaceWithChunks(mesh, split ? { ...how, split } : how);
      tiles += r === mesh ? 1 : r.userData.chunked;
    }
    this._splits = null;
    // the walk's faces (kerb, arris, back, a corner's) and the wheel stops, the concrete's detail, only on the tiles near
    // the camera: past DETAIL_FAR x reach a kerb face (0.17 m) is two thirds of a pixel or less (a phone at 1280x720, the
    // desktop at 2268x1473)
    for (const m of this.group.children) if (m.isTileBatch && (m.name === 'sidewalks+structures' || m.name === 'sidewalks' || m.name === 'freeway-beds')) m.detailFar = DETAIL_FAR * (o.reach || 1);
    if (this.occlusion) this.group.traverse((m) => { if (m instanceof CulledBatchedMesh) this._occlude(m); }); // their tiles and pieces behind walls skipped, as meshes of their own are
    if (this.occlusion) { // the lenses, the waterfront's walls, a beach
      this.props.occlude(this.occlusion);
      this.group.traverse((m) => { if (m.isMesh && !m.isInstancedMesh && !m.isBatchedMesh && PARTED[m.name] && !m.drawParts) m.drawParts = meshParts(m.geometry, { size: PARTED[m.name] }); });
    }
    if (this.occlusion && this.renderer) { // the houses, shops and trees past the edge and the shore's rocks: one draw each, of those in sight
      const by = new Map();
      for (const g of [this.edges && this.edges.group, this.waterfront && this.waterfront.group]) if (g) for (const m of g.children) if (m.isInstancedMesh && FIELDS[m.name]) by.has(m.name) ? by.get(m.name).push(m) : by.set(m.name, [m]);
      for (const [name, list] of by) { const F = instanceField(list, { renderer: this.renderer, occlusion: this.occlusion, cell: FIELDS[name] }); if (F && name === 'riprap') this.waterfront.rockMesh = F.mesh; }
    }
    // farCull (a phone's map): the railings', the sidewalks' and structures' tiles and the edge's meshes hidden past these
    // distances (m), where they are thinner than a pixel or behind the haze ({ rails, structures, edges, decals })
    const F = o.farCull;
    if (F) {
      const FC = this.farCuller = new ChunkCuller({ frustum: false });
      const add = (root, d) => {
        if (root && d) root.traverse((m) => {
          if (m.isTileBatch) {
            m.updateWorldMatrix(true, false);
            for (let i = 0; i < m.instanceCount; i++) { const s = m.getBoundingSphereAt(i, new THREE.Sphere()).applyMatrix4(m.matrixWorld); FC.add(m.tileProxy(i), { maxDistance: d, center: s.center, radius: s.radius }); }
          }
          else if (m.isMesh) FC.add(m, { maxDistance: d });
        });
      };
      for (const m of this.group.children) add(m, m.name === 'rails' ? F.rails : m.name === 'sidewalks+structures' || m.name === 'sidewalks' ? F.structures : m.name === 'tactile-pads' || m.name === 'ground-decals' ? F.decals : 0);
      if (this.edges) add(this.edges.group, F.edges);
    }
    // plugin meshes (e.g. a long bridge's steel: one 3 km mesh -> 400 m pieces, only the near ones reach the shadow maps)
    for (const pl of this.plugins) {
      if (typeof pl.chunk !== 'function' || this._failed.has(pl) || (pl.name && !this[pl.name])) continue;
      for (const e of pl.chunk(this) || []) if (e && e.mesh && e.cell) tiles += replaceWithChunks(e.mesh, { cell: e.cell }).children.length || 1;
    }
    // building shells (base chunks / tiles and the LOD far + near walls) move to their own XZ centre: the renderer's
    // front-to-back sort of opaque objects then draws the nearest shells first instead of in creation order (every
    // merged mesh used to sit at the origin); plugin hooks that edit merged geometry by world coordinates ran above
    this._localizeBuildings(this.group);
    this._chunkTiles = tiles;
    this._chunkMs = Math.round(performance.now() - t0);
  }

  /**
   * The splits of the merged meshes that become one multi-draw each, started in workers (MeshChunker.splitAhead) once
   * nothing edits them any more; _chunkStatic waits for them. The largest first.
   */
  _splitAhead(pool) {
    this._splits = new Map();
    for (const { mesh, how } of this._tilePlan().filter((p) => p.how.batch).sort((a, b) => b.mesh.geometry.attributes.position.count - a.mesh.geometry.attributes.position.count)) {
      const p = splitAhead(mesh, how, pool);
      if (p) { p.catch(() => {}); this._splits.set(mesh, p); } // (a failure is thrown where it is waited for)
    }
  }

  /** The merged meshes to tile, and how: [{ mesh, how (MeshChunker.chunkMesh's options) }]. */
  _tilePlan() {
    const o = this.opts, C = o.chunk || {}, b = this.bounds;
    const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
    const half = Math.max(b.maxX - b.minX, b.maxZ - b.minZ) / 2;
    const ring = (c) => ({ x: cx, z: cz, to: [[half + 60, c], [half + 1100, 2 * c], [Infinity, 8 * c]] });
    // tile size (m) inside the detailed district; x2 in the filler ring, x8 beyond (0 = keep merged). Measured at
    // 1024x768: 320 m building / structure tiles take ~1.4 M triangles out of the shadow passes for ~+50 draw calls
    // in the main pass; the ground (main pass only, fragment-bound) gains little, so its tiles are large.
    const plan = {
      buildings: C.buildings ?? o.chunkBuildings ?? 320,
      'sidewalks+structures': C.structures ?? o.chunkStructures ?? 320,
      sidewalks: C.structures ?? o.chunkStructures ?? 320,
      ground: C.ground ?? o.chunkGround ?? 640,
      // the ground's small flat parts: the cutting's rim, the ponds, the kerb ramps' pads, the painted decals (Ground.js),
      // on a big map 100 to 200 thousand triangles a frame when each was one mesh
      'ground-cut': C.ground ?? o.chunkGround ?? 640, ponds: C.ground ?? o.chunkGround ?? 640, 'tactile-pads': C.structures ?? 320, 'ground-decals': C.structures ?? 320,
      // the rails and the waterfront (Shore's group): one mesh each across the whole map, so all of it was drawn
      // whenever any of it was in view (the harbour behind the camera with the streets ahead). Not the roads: built
      // in tiles already (_buildRoads)
      rails: C.waterfront ?? 320, seawalls: C.waterfront ?? 320, 'pier-dressing': C.waterfront ?? 320,
      // the edge's closures and fence (Edges.js): one mesh all round the outline, of which a view sees a stretch
      'edge-closures': C.structures ?? 320,
      'freeway-beds': 160,
    };
    // the ground, the walk, the structures, the rails and the edge go into one multi-draw each (MeshChunker TileBatch:
    // Atlanta's view drew 150-200 of their tiles a frame, one draw call each); the buildings keep tile meshes (their
    // shadow draw range and the shell's local origin below), the waterfront's too (Shore.js hides pier tiles itself)
    const BATCH = new Set(['sidewalks+structures', 'sidewalks', 'ground', 'ground-cut', 'ponds', 'tactile-pads', 'ground-decals', 'rails', 'edge-closures', 'freeway-beds']);
    const out = [], shore = this.group.children.find((g) => g.name === 'waterfront');
    for (const m of [...this.group.children, ...(shore ? shore.children : []), ...(this.edges ? this.edges.group.children : [])]) {
      const c = m.isMesh && !m.userData.streamed && !m.userData.lod ? plan[m.name] : 0; // streamed building tiles are tile-sized already
      const batch = BATCH.has(m.name);
      if (!c || (!batch && m.geometry.boundingSphere && m.geometry.boundingSphere.radius < c)) continue; // already tile-sized
      // the merged arrays handed back at once (Atlanta's phone: about 0.1 GB), but a full build's buildings (pooled buffers)
      const compact = C.structureRest && (m.name === 'sidewalks' || m.name === 'sidewalks+structures');
      out.push({ mesh: m, how: { bands: ring(c), minTris: compact ? 220 : 64, restCell: compact ? C.structureRest : 0, release: m.name !== 'buildings', batch, parts: batch && this.occlusion && m.name !== 'ground-decals' && m.name !== 'tactile-pads' && m.name !== 'ponds' ? 80 : 0 } }); // (small flat things: whole tiles, their parts cost more to look at than they save)
    }
    return out;
  }

  /** Give the building shell meshes under root a local origin (MeshChunker.localizeMeshOrigin) and, with occlusion, the parts they are drawn by (render/PartDraw.js). */
  _localizeBuildings(root) {
    if (!root) return;
    root.traverse((m) => {
      if (!m.isMesh || !BUILDING_SHELL_NAMES.has(m.name)) return;
      localizeMeshOrigin(m);
      if (this.occlusion && !m.drawParts) m.drawParts = meshParts(m.geometry, { size: m.name === 'buildings-near-walls' ? 24 : 60 });
    });
  }

  // ================================================================== runtime
  _applyTime() {
    const a = this.atmo;
    a.maxBuildingHeight = Math.min(330, this.maxBuildingHeight || 200);
    const u = this.mat.facade.userData.uniforms;
    u.uNight.value = a.windowGlow;
    u.uLitFrac.value = 0.2 + 0.14 * a.darkness;
    this._timeVersion = a.version;
  }

  /** Change time of day at runtime (hours 0..24 or preset name). */
  setTimeOfDay(t) {
    if (!this.atmo) return;
    const h = typeof t === 'number' ? t : (this.atmo.timePresets || TIME_PRESETS)[t];
    if (!Number.isFinite(h)) return;
    this.atmo.setTime(h);
    this._applyTime();
  }
  get timeOfDay() { return this.atmo ? this.atmo.hours : null; }

  /**
   * At the first update, what only the load and the game's dressing read (after which a drive never does): the
   * placement's scratch (Props.dropPlacement), the trees of the bare ground and past the outline (Props has them), the
   * freeway kit's plan (its meshes and colliders hold what it placed), the lists of roads the edge and the freeway kit
   * planned with, and the road plan but what play reads (RoadNetwork.dropPlan). Atlanta: about 165 MB headless.
   */
  _dropLoadScratch() {
    this._played = true;
    if (this._compactColliders) this.colliders.compact(spareJob); // the game's edge walls have been added, too
    this.props.dropPlacement();
    if (this.net) this.net.dropPlan(); // the road plan but what play reads (RoadNetwork.dropPlan)
    this.raised = null;
    if (this.verge) this.verge.plant = null;
    if (this.beds) this.beds.drop();
    if (this.edges) { this.edges.plant = this.edges.traffic = null; for (const c of this.edges.closures) c.e = null; } // (their roads)
    if (this.roadside) this.roadside.plan = this.roadside.freeway = null;
    if (this.walls) this.walls.boxes = [];
    this.lots = []; // (their bays are painted and dressed)
    if (this.surface.settle) this.surface.settle(1000); // (a paged ground: about 5 x 5 km of it at 5 m, 4 MB)
  }

  /** What a few seconds without streaming do, at once: the tile builds' scratch buffers go, and all that is built is on the GPU. */
  rest() {
    releaseTileBuffers(); this._poolFreed = true;
    if (this.uploads) while (this.uploads.step(1e7));
  }

  update(dt, cameraPos) {
    if (!this.loaded) return;
    if (!this._played) this._dropLoadScratch();
    dt = Number.isFinite(dt) ? clamp(dt, 0, 0.25) : 0;
    this.time += dt;
    if (this.streamer && cameraPos) {
      const v = this._streamView || (this._streamView = { x: 0, y: 0, z: 0, h: 0 });
      v.x = cameraPos.x; v.y = cameraPos.y; v.z = cameraPos.z; v.h = cameraPos.y - this.getGroundHeight(cameraPos.x, cameraPos.z);
      v.extra = this.isLand(cameraPos.x, cameraPos.z) ? 0 : this.streamOpts.openRadius;
      const S = this.streamer, SO = this.streamOpts, C = this.colliders;
      S.update(v, dt);
      // the colliders near the camera live, the rest packed per sector (each kept so as it was added; all of them live
      // until this first focus: the load and the game's own additions read every box)
      if (C.paged) C.focus(v.x, v.z, SO.colliderRadius, SO.colliderKeep);
      // the raster's far pages packed, one a frame, looked at again once the camera moved 64 m
      const R = this.raster, P = this._rasterAt || (this._rasterAt = { x: Infinity, z: 0, busy: false });
      if (R && SO.rasterRadius > 0 && (P.busy || Math.abs(v.x - P.x) + Math.abs(v.z - P.z) > 64)) { P.x = v.x; P.z = v.z; P.busy = R.pack(v.x, v.z, SO.rasterRadius, 1) > 0; }
      // tile builds reuse pooled scratch buffers; give them back to the GC after 5 s without streaming work
      this._streamIdle = S.stats.pending || S.stats.building ? 0 : (this._streamIdle || 0) + dt;
      if (this.uploads) this.uploads.step(this.streamOpts.aheadBytesPerFrame);
      if (this._streamIdle > 5 && !this._poolFreed) this.rest(); else if (!this._streamIdle) this._poolFreed = false;
    }
    if (this.groundLod && cameraPos) this.groundLod.update(cameraPos.x, cameraPos.z);
    if (this.atmo.version !== this._timeVersion) this._applyTime();
    if (cameraPos) this.atmo.update(cameraPos);
    if (this.lightVolume) { if (dt > 0) this.lightVolume.load(); this.lightVolume.update(this.atmo); } // (its files: once, after the first played frame)
    if (this.waterfront) this.waterfront.update(dt, cameraPos, this.time, this.atmo);
    else this.mat.water.userData.u.uTime.value = this.time;
    this.props.update(dt, cameraPos, this.atmo.darkness, this.time, this._viewInfo(cameraPos));
    if (this.pieces && cameraPos) this.pieces.update(dt, cameraPos);
    if (this.blades && cameraPos) this.blades.update(cameraPos, this.time);
    if (this.roadside) this.roadside.update(dt, cameraPos, this.atmo.darkness);
    if (this.edges) this.edges.update(this.atmo.darkness);
    if (this.farBuildings) this.farBuildings.update(this.atmo.windowGlow);
    if (this.walls) this.walls.update(dt, cameraPos, this.atmo.darkness);
    if (this.windows) this.windows.update(dt);
    if (this.farCuller && this.atmo.camera) this.farCuller.update(this.atmo.camera);
    if (this.buildingKit && cameraPos) this.buildingKit.update(dt, cameraPos, this.atmo.darkness, this.atmo.windowGlow);
    for (const pl of this.plugins) {
      if (typeof pl.update !== 'function' || this._failed.has(pl) || (pl.name && !this[pl.name])) continue;
      pl.update(dt, cameraPos, this.atmo.darkness, this);
    }
    if (this.traffic) this.traffic.update(dt, cameraPos, this.atmo.darkness);
    if (this._clusterOn) { // after every system pushed its lights (update() refreshes the camera's world matrix)
      if (this.atmo.camera) this.clustered.update(this.atmo.camera);
      else if (!this._clusterNoCam && this.atmo.darkness > 0.3) {
        this._clusterNoCam = true;
        console.warn('[MapWorld] lights.clustered needs world.atmo.camera (world.system({ camera }) or atmosphere: { camera }): the lamps do not light without it');
      }
    }
    if (this.occlusion && cameraPos) this.occlusion.prepare(); // last: the view's lists, from where everything stands now
  }

  /**
   * Engine system adapter: engine.addSystem(world.system({ camera })) loads the world with the engine and updates it
   * in lateUpdate (after the camera has moved). Sets atmo.camera after load (shadow cascades lead the view).
   */
  system({ camera = null, loadWeight = 1, onLoad = null } = {}) {
    const pos = new THREE.Vector3();
    this._camera = camera;
    return {
      loadWeight,
      load: async (progress) => {
        await this.load(progress);
        if (camera && this.atmo) this.atmo.camera = camera;
        if (camera && this.occlusion) { this.occlusion.attach(this.renderer, camera); installPartDraw(this.renderer, camera, this.occlusion); this.occlusion.watch(this.scene); }
        if (onLoad) await onLoad(this);
      },
      lateUpdate: (dt) => this.update(dt, camera ? pos.copy(camera.position) : null),
    };
  }

  /**
   * Opt-in heap trim for a loaded world (render/Memory.js): frees the road network's build buffers and makes the
   * static world meshes and big data / compressed textures drop their CPU copies after upload. One-way: do not call
   * it on a world you still edit, raycast against by mesh or want to survive a lost WebGL context. Returns a system
   * ({ update(dt), sweep(), releasedBytes }): add it to the engine so streamed tiles are swept as they arrive.
   * @param {THREE.WebGLRenderer|null} [renderer]
   * With dropPlacement, release the placement lists and old byte pages once street details are built.
   * Read the raster through its accessors after trimming. Do not hold views into its raw pages.
   * @param {{ interval?: number, minBytes?: number, filter?: (mesh: THREE.Mesh) => boolean, dropPlacement?: boolean }} [o]
   */
  trimMemory(renderer = null, o = {}) {
    if (this.net) { this.net.solid = null; this.net.walk = null; this.net.railBuf = null; this.net.tactile = null; } // build buffers: only read while load() builds the meshes
    // On a large map the normal one-page-per-frame sweep can take tens of
    // seconds. Compress the distant pages at the end of the load, a page a
    // step (core spareJob: the last of them behind the start card), or all
    // at once in play. Reads reopen the original bytes, just like the streaming path.
    const radius = this.streamOpts?.rasterRadius;
    if (radius > 0 && this.raster?.bytes > 48 * 1024 * 1024 && this._spawn) {
      const pack = (max) => { const p = this._streamView || this._spawn.position; return this.raster.pack(p.x, p.z, radius, max, { release: o.dropPlacement }) === max; }; // (round the camera, once it has been somewhere)
      if (this._played) pack(Infinity); else spareJob(() => pack(1)); // (a quarter of a second for Atlanta)
    }
    this.verge?.pack?.();
    if (o.dropPlacement) {
      // The collider grid and skyline are already built. Recreate a building's derived
      // footprint from its original map polygon only while streaming its district.
      this._footprints = null;
      if (this.props?.trees) this.props.trees.placements = [];
      this.pieces?.trim(); this.edges?.trim(); this.props?.trim(); this.roadside?.trim();
      if (this.edges) for (const k of ['pieces', 'houses', 'shops', 'lots', 'clumps']) this.edges[k] = [];
      this.data.trees = [];
      if (this._played) this.colliders.compact();
      else this._compactColliders = true;
    }
    this.traffic?.trimWorkerGraph?.();
    // A newly streamed mesh is often drawn before the next periodic
    // sweep. Register onUpload before its first draw, while it still has
    // a chance to release the static arrays.
    // And what the camera has not seen goes to the GPU a slice a frame (update), not at its first draw: its arrays wait
    // on the heap till then, and turning round would upload all of them in one frame.
    const R = renderer || this.renderer || null, up = R && this.streamer ? (this.uploads = new GeometryUploads(R)) : null;
    this._trimTile = root => { releaseStaticGeometry(root, o); if (up) up.add(root); };
    const trim = createMemoryTrim(this.group, { renderer: R, ...o });
    if (up) { up.add(this.group); up.step(); } // (the first step compiles its program: during the load)
    return trim;
  }

  /** PhysicsWorld view of the world (static collider grid + ground query + traffic boxes). */
  createPhysics(o = {}) {
    const tr = this.traffic;
    this.physics = PhysicsWorld.fromWorld(this, { dynamic: tr && tr.queryColliders ? [(x, z, r, out) => tr.queryColliders(x, z, r, out)] : [], deckStep: 0.35, ...o });
    return this.physics;
  }

  /**
   * This frame's view frustum + direction of the camera the Atmosphere follows (null until the game sets
   * atmo.camera). Built from the camera's current position / quaternion: its matrixWorld is only refreshed by the
   * renderer, i.e. one frame late at update time (the camera state itself is left untouched).
   */
  _viewInfo(cameraPos) {
    const cam = this.atmo && this.atmo.camera;
    if (!cam || !cam.projectionMatrix || !cameraPos) return null;
    const v = this._view || (this._view = { position: new THREE.Vector3(), frustum: new THREE.Frustum(), direction: new THREE.Vector3(), _w: new THREE.Matrix4(), _m: new THREE.Matrix4(), frame: 0 });
    v._w.compose(cam.position, cam.quaternion, cam.scale);
    if (cam.parent) v._w.premultiply(cam.parent.matrixWorld);
    v._m.copy(v._w).invert().premultiply(cam.projectionMatrix);
    v.frustum.setFromProjectionMatrix(v._m);
    v.direction.set(-v._w.elements[8], -v._w.elements[9], -v._w.elements[10]).normalize();
    v.position.copy(cameraPos);
    v.frame++;
    return v;
  }

  /**
   * Height of the drivable surface at (x,z): the terrain ground surface on land (MSL metres; +0.05 on
   * asphalt), the water level over the water (a ground road's paving over it is solid: a shoreline drawn into a road),
   * or the deck height of an elevated road. Optional `y`
   * (current height of the querying object): decks more than `step` m above `y` (default 1.6, the traffic lane
   * bake walks lanes with it) are ignored, so cars can drive UNDER bridges; and where the terrain is far above
   * `y` but a deck is below it (a deck running into a hill, e.g. a tunnel portal) the deck wins. Without `y` the
   * highest surface wins. The vehicle physics passes a wheel's lowest contact height and step 0.35
   * (PhysicsWorld.fromWorld deckStep): a deck a car cannot climb must not become its ground (it used to
   * teleport 1-1.6 m up onto low ramps).
   */
  getGroundHeight(x, z, y, step = 1.6) { return this._groundHeight(x, z, y, step, false, true); }
  /**
   * getGroundHeight(x, z, y) for points one after another along the roads, the same heights (the traffic's bake: every
   * lane of a city each 1.5 m): the ribbon the last point lay in is tried first, and a 32 m square with no deck near is
   * asked for one once. Make one for a run of points and let go of it.
   * @returns {(x: number, z: number, y?: number) => number}
   */
  groundAlong() {
    const S = this.net && this.net.segHash, D = this.deckHash, decks = new Map(), T = 32;
    if (!S || !S.someIn || !D || !D.someIn) return (x, z, y) => this.getGroundHeight(x, z, y);
    let px = 0, pz = 0, road = null, i0 = NaN, k0 = NaN, deck = true;
    // inside segment s's ribbon by a centimetre and between its ends: carriagewayAt is 1 there
    const inside = (s) => {
      const dx = s.bx - s.ax, dz = s.bz - s.az, u = (px - s.ax) * dx + (pz - s.az) * dz, L2 = dx * dx + dz * dz, c = (px - s.ax) * -dz + (pz - s.az) * dx;
      return u >= 0 && u <= L2 && L2 > 1e-3 && s.hw > 0.01 && c * c < (s.hw - 0.01) * (s.hw - 0.01) * L2;
    };
    const take = (s) => { if (!inside(s)) return false; road = s; return true; };
    return (x, z, y) => {
      if (!Number.isFinite(x) || !Number.isFinite(z)) return 0;
      px = x; pz = z;
      const i = Math.floor(x / T), k = Math.floor(z / T);
      if (i !== i0 || k !== k0) {
        const key = i * 1048576 + k;
        deck = decks.get(key); i0 = i; k0 = k;
        if (deck === undefined) decks.set(key, (deck = D.someIn(i * T, k * T, (i + 1) * T, (k + 1) * T, DECK_EDGE + 0.01, () => true)));
      }
      return this._groundHeight(x, z, y, 1.6, (road !== null && inside(road)) || S.someIn(x, z, x, z, 0, take), deck);
    };
  }
  /** getGroundHeight; paved: (x, z) is known to lie on a ground road's carriageway; decks false: no deck is near. */
  _groundHeight(x, z, y, step, paved, decks) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return 0;
    let g = this.waterLevel, bare = -Infinity;
    if (this.isLand(x, z)) {
      g = bare = this.terrain ? this.terrain.heightAt(x, z) : 0;
      g += paved ? ROAD_LIFT : this.pavingLift(x, z);
    } else if (this.net && this.net.segHash) { // a ground road's paving where the map's shoreline runs into it is solid, as drawn
      this.net.segHash.forEachNear(x, z, 0, (s, t, lat, d) => { if (d <= Math.abs(lat) + 1e-3) g = Math.max(g, s.ha + (s.hb - s.ha) * t); }); // (not past a road's end)
    }
    if (decks && this.deckHash) {
      // a deck is read where it is drawn (deckTop); past a segment's end (a short reach that bridges the wedges between
      // two decks' ends) and beside it out to its barrier (DECK_EDGE past the hash's half width: the barrier follows the
      // paved edge, a little outside the drawn quad where a lane opens) only where no drawn deck lies at about that
      // height: a plateau over a crest was a step
      const lim = Number.isFinite(y) ? y + step : Infinity, on = this._deckOn || (this._deckOn = []), past = this._deckPast || (this._deckPast = []);
      on.length = past.length = 0;
      let deck = -Infinity;
      this.deckHash.forEachNear(x, z, DECK_EDGE, (s, t, lat, d) => {
        const h = s.q ? deckTop(s, x, z) : NaN;
        if (h === h) on.push(h); else if (Math.abs(lat) <= s.hw || d <= Math.abs(lat) + 1e-3) past.push(deckPast(s, t, lat));
      });
      for (const h of on) if (h > deck && h <= lim) deck = h;
      const drawn = deck > -Infinity && deck >= bare; // a deck drawn here on the ground is the road, not the sidewalk the raster has under it
      next: for (const h of past) {
        if (!(h > deck && h <= lim)) continue;
        for (const d of on) if (Math.abs(d - h) < 0.5) continue next;
        deck = h;
      }
      if (drawn || deck > g || (deck > -Infinity && g > lim)) g = deck;
    }
    return g;
  }

  /**
   * Height of the paving above the ground mesh at (x,z), matching what RoadNetwork draws: asphalt ribbons sit
   * ROAD_LIFT above the surface (read from the exact ribbon geometry, net.segHash, with a short ramp outside the
   * edge instead of the 1 m raster pixels, which made single wheels hop 5 cm along a lane), sidewalk slabs and
   * kerb tops SIDEWALK_LIFT (raster), bare ground 0.
   */
  pavingLift(x, z) {
    const w = this.carriagewayAt(x, z);
    if (w >= 1) return ROAD_LIFT;
    if (this.beds && !w) { const l = this.beds.lift(x, z); if (l > 0) return l; } // (a freeway's planted bed)
    if (this.raster) {
      const bits = this.raster.get(x, z);
      if ((bits & RBIT.SIDEWALK) && !(bits & (RBIT.ROAD | RBIT.SERVICE))) return SIDEWALK_LIFT;
    }
    return w * ROAD_LIFT;
  }

  /** 1 inside a ground-level carriageway (exact ribbon geometry), fading to 0 over ROAD_EDGE_RAMP outside its edge. */
  carriagewayAt(x, z) {
    const net = this.net;
    if (net && net.segHash) {
      const e = net.segHash.depthAt(x, z, ROAD_EDGE_RAMP); // > 0 inside the carriageway
      return e >= 0 ? 1 : Math.max(0, 1 + e / ROAD_EDGE_RAMP); // fades to 0 over the ramp outside the edge
    }
    return this.raster && (this.raster.get(x, z) & (RBIT.ROAD | RBIT.SERVICE)) ? 1 : 0;
  }

  /**
   * Deck at a contact height, or null under the bridge. Match the drawn surface and the short
   * edges used by getGroundHeight. The default tolerance covers suspension travel at a step.
   * Read-only segment with a centre line, direction and street name, even after dropPlan().
   */
  deckAt(x, z, y, tolerance = 0.35) {
    if (!this.deckHash || !Number.isFinite(y)) return null;
    let best = null, distance = Infinity;
    this.deckHash.forEachNear(x, z, DECK_EDGE, (s, t, lat, d) => {
      const h = s.q ? deckTop(s, x, z) : NaN;
      if (Number.isNaN(h) && Math.abs(lat) > s.hw && d > Math.abs(lat) + 1e-3) return;
      const top = Number.isNaN(h) ? s.ha + (s.hb - s.ha) * t : h;
      if (Math.abs(top - y) <= tolerance && d < distance) { best = s; distance = d; }
    });
    return best;
  }

  /**
   * Tyre surface at (x,z) and optional wheel contact height y (PhysicsWorld.setSurfaceProvider): grip and rolling-
   * resistance multipliers + tag. Asphalt 1/1, sidewalk paving, park grass, bare ground, and the bay: water is
   * not a road (almost no grip, enormous drag), so a car that drives into it bogs down and needs its thrusters.
   */
  surfaceAt(x, z, out, y = undefined) {
    out.mu = 1; out.crr = 1; out.tag = 'asphalt';
    if (!Number.isFinite(x) || !Number.isFinite(z)) return out;
    if (this.deckAt(x, z, y)) return out;
    if (!this.isLand(x, z)) {
      let deck = false; // preserve a 2D lookup over water for callers without a contact height
      if (!Number.isFinite(y) && this.deckHash) this.deckHash.forEachNear(x, z, 0, () => { deck = true; });
      if (deck) return out;
      out.mu = SURFACES.water.mu; out.crr = SURFACES.water.crr; out.tag = 'water'; return out;
    }
    if (this.carriagewayAt(x, z) >= 1) return out;
    const bits = this.raster ? this.raster.get(x, z) : 0;
    if (bits & (RBIT.ROAD | RBIT.SERVICE)) return out;       // junction fills the ribbon test misses
    const S = (bits & RBIT.SIDEWALK) ? SURFACES.paving : (bits & RBIT.PARK) ? SURFACES.grass : SURFACES.ground;
    out.mu = S.mu; out.crr = S.crr; out.tag = S.tag;
    return out;
  }

  /** Static AABB colliders near (x,z): [{minX,minY,maxX,maxY,minZ,maxZ,kind}] (shared objects - read only). */
  queryColliders(x, z, radius) {
    const out = this.colliders.query(x, z, radius, []);
    if (this.traffic) this.traffic.queryColliders(x, z, radius, out);
    return out;
  }

  /** Spawn pose on a wide real road near the district centre. headingRad: rotation.y such that local -Z points along the road. */
  getSpawn() {
    return { position: this._spawn.position.clone(), headingRad: this._spawn.headingRad };
  }

  /** Minimap.setData's input: road polylines and their OSM classes, bounds, land (piers too), park and building rings, a v2 map's outline (`charted`). */
  getMinimapData({ buildingRecords = false } = {}) {
    const net = this.net;
    const parks = (this.data?.parks || []).map((p) => p.p);
    const lots = (this.data?.buildings || []).filter(b => !b.lod && b.p);
    return {
      ...(this.data?.charted ? { charted: this.charted.rings } : {}),
      roads: !net ? [] : this._played ? net.minimap.map((l) => (l.points ? l.points() : l)) : net.minimap, // (packed at the first update: RoadNetwork.dropPlan)
      roadClasses: net ? net.minimapClass : [],
      roadLanes: net ? net.minimapLanes : [], // lanes of each carriageway (a one-way road's own; defaults by class)
      bounds: { ...this.bounds },
      buildings: buildingRecords ? lots : lots.map(b => b.p),
      land: this.landPolys.concat(this.pierPolys || []).map((l) => l.ring), // piers are land (isLand)
      parks,
      spawn: [0, 0],
    };
  }

  get sunDirection() {
    if (!this.atmo) return this._sunOut.set(0, 1, 0);
    return this._sunOut.copy(this.atmo.sunDir);
  }
}

/** o[key], made the first time it is read. */
const lazy = (o, key, make) => Object.defineProperty(o, key, { configurable: true, enumerable: true, get() { const value = make(); Object.defineProperty(o, key, { value, enumerable: true }); return value; } });

// a streamed tile's shadow casters came or went: a cached shadow map over its ground redraws (render/ShadowCache.js)
const _tileBox = new THREE.Box3();
function shadowTile(atmo, t) {
  const C = atmo && atmo.shadowCache;
  if (!C) return;
  _tileBox.min.set(t.minX, -50, t.minZ); _tileBox.max.set(t.maxX, (t.maxH || (t.parent && t.parent.maxH) || 500) + 10, t.maxZ);
  C.invalidate('tiles', _tileBox);
}
