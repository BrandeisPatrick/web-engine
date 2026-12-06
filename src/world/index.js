// World layer: data-driven big static worlds. MapWorld composes everything from a city.json + terrain.json (+ farland.json)
// with game options and plugins; the systems are usable on their own too. Nothing here imports src/ (game code).
export { MapWorld, DEFAULT_WATER_LEVEL, DEFAULT_STREAMING, ROAD_LIFT, SIDEWALK_LIFT, SURFACES } from './MapWorld.js';
export { TileStreamer } from './TileStreamer.js';
export { MAP_KEYS, assetBase, validateMapData, loadMapData, prepareMapData, findSpawn, generateProceduralCity } from './MapData.js';
export { Terrain, GroundSurface, sampleLevel, drapePolygon, clipConvex, latticeSplit } from './Terrain.js';
export { RoadNetwork, RBIT, roadStyle, createRoadMaterial, createTactileMaterial, SolidBuf, samplePolyline, quadUp, DEFAULT_DECK_HOLD } from './RoadNetwork.js';
export { STREET_PRESETS, resolveStreetStyle, streetRoadUniforms, streetWalkUniforms, createTactileNormalMap, CROSSWALK, crosswalkCode, KIND as STREET_KIND } from './StreetStyle.js';
export {
  BuildingBuilder, TileBuildingBuilder, NullBuf, GeoBuf, createFacadeMaterials, enableFacadeDetail, MODE, enc, tintBytes, tintOf, insetRing, offsetRing, longAxis, UNIT_WINDOW_TRIS, DEFAULT_BUILDING_STYLE, buildingStyle,
  facadePlan, UNIT_WINDOW_FURNISHED_TRIS,
} from './Buildings.js';
// per-building descriptors (a city's landmarks.json): what a building is, matched to its OSM footprint, or inferred
export {
  ARCHETYPES, PLANS, FACADE_SYSTEMS, FACADE_MATERIALS, CROWN_TYPES, CROWN_MATERIALS, GROUND_USES,
  validateLandmarks, validateDescriptor, resolveDescriptor, applyBuildingDescriptors, inferDescriptor, describedRoofHeight, signRuns,
} from './BuildingDescriptors.js';
export { buildDescribed, planRing, packGrid, packGridSeed, packSurf, rgb555, tintFor } from './BuildingForms.js';
export { FACADE, WIN_RECTS, makeFacadeTextures, PBR, PBR_SETS, GROUND_SETS, loadPbrTextures } from './FacadeTextures.js';
// the street level as geometry (shop fronts, lobbies, doors, signs), streamed round the camera: a MapWorld plugin
export { storefronts, Storefronts, StorefrontKit, createStorefrontMaterial, STOREFRONT_DEFAULTS, INTERIOR, PAT } from './Storefronts.js';
export { buildShopSignAtlas, signCategory, SIGN_CATEGORIES, SHOP_SIGNS, BLADE_WORDS, CATEGORY_INTERIOR, CATEGORY_BLADE, NAMED_SLOTS } from './Signage.js';
// opt-in surface detail on the facade materials: weathered walls without tiling, glass mirroring the street, membrane
// roofs, lit floors at dusk (a chained shader patch; the geometry is unchanged)
export { enableWallDetail, dominantAxis, NO_TILE_AXES } from './WallDetail.js';
export { Props } from './Props.js';
export { buildStreetKit, STREETKIT_STYLES } from './StreetKit.js';
/** @typedef {import('./StreetKit.js').StreetKitHandle} StreetKitHandle  what buildStreetKit resolves to */
export {
  FM, FURNITURE_META, FURNITURE_TYPES, makeFurnitureGeometry, makeShelterGlassGeometry, makePanelGeometry, makeDecalGeometry,
  createFurnitureMaterial, createPanelMaterial, createShelterGlassMaterial, formatStreetName, buildSignAtlas, DEFAULT_SIGN_STYLE,
  FurnBuilder, FURN_TILES, getFurnitureAtlas, makeLoosePropGeometry, LOOSE_PROP_TYPES,
} from './Furniture.js';
export { PartBuilder, VM, VEHICLE_SPECS, VEHICLE_TYPES, VEHICLE_HD_TYPES, DEFAULT_BUS_LIVERY, makeVehicleGeometry, makeVehicleParts, getVehicleAtlas, geometryBytes, pickVehicleColor, createVehicleMaterial } from './Vehicles.js';
// a drivable HD car matched to its VehicleController spec (wheels, lamps, contact shadow)
export { createCarVisual, carSpecFor } from './CarVisual.js';
/** @typedef {import('./CarVisual.js').CarVisual} CarVisual  what createCarVisual returns */
/** @typedef {import('./CarVisual.js').CarVisualOptions} CarVisualOptions */
/** @typedef {import('./CarVisual.js').CarVisualUpdateOptions} CarVisualUpdateOptions */
// a small believable place to start in: a country road, a park corner, ground cover, road paint (the starters use them)
export { countryRoad, parkCorner, groundCover, paintedLines, COVER_MAX_SEGMENTS } from './Scenery.js';
/** @typedef {import('./Scenery.js').SceneryResult} SceneryResult */
/** @typedef {import('./Scenery.js').CoverPath} CoverPath */
// people: finish a rigged character (smooth normals, one draw call, wrap / rim light, cloth colours, culling bounds),
// per-person variety, and soft contact shadows under a crowd's feet in one draw call
export { finishPerson, personLight, personVariety, clothMatrix, smoothNormals, mergePersonParts, ContactShadows, DEFAULT_PERSON_LIGHT, personClips, PersonFace, BLINK_OFFSET } from './People.js';
/** @typedef {import('./People.js').FinishPersonOptions} FinishPersonOptions */
export { Traffic } from './Traffic.js';
export { TrafficSim, TRAFFIC_TYPES, POSE_STRIDE, buildSignalInfos, playerInfoFrom, typeCounts } from './TrafficSim.js';
export { buildTreeMeshes, bakeVegImpostors, IMP_VIEWS, impostorView, DENSE_TREE_FADE, VegetationDefaults, configureVegetation } from './Vegetation.js';
export { SPECIES, getVegModels, getDenseVegModels, DENSE_VARIANTS } from './VegModels.js';
export { makeVegAtlas, vegUV, VEG_ATLAS_SIZE, VEG_REGIONS, makeVegDenseAtlas, denseUV, DENSE_ATLAS_SIZE, DENSE_REGIONS } from './VegTextures.js';
export { createVegMaterial, createImpostorMaterial as createVegImpostorMaterial, applyFoliageLighting, applyFoliageLightingTo, DEFAULT_FOLIAGE_LIGHT } from './VegMaterials.js';
export {
  Water, WAVES, NWAVES, waveHeight, waveSlope, waveUniforms, WAVE_GLSL, makeWaterNormalMap, makeNoiseTexture, shoreSegments, buildShoreField, createWaterMaterial,
  // refraction (0.8.0): the scene behind the surface from a render/SceneCopy (MapWorld({ water: { refraction } }))
  setWaterSceneTextures, setWaterRefraction, updateWaterRefraction, waterRefractionOn, WATER_REFRACTION_DEFAULTS, WATER_REFRACTION_UNIFORMS,
} from './Water.js';
export { Waterfront, createGroundMaterial, bakeLandClass, buildFarLand, shoreTextures } from './Shore.js';
export { Boats, ferryGeometry, shipGeometry, sailboatGeometry, fishingBoatGeometry, launchGeometry, createBoatMaterial } from './Boats.js';
export { hashStr, signedArea, pointInRing, pointInPoly, ringBounds, centroid, sanitizeRing, polylineLength, RingIndex } from './geom.js';
// helpers for big static worlds (tiled culling, per-pass shadow casters, real-light pools)
export { chunkGeometry, chunkMesh, replaceWithChunks, chunkStats, localizeMeshOrigin } from './MeshChunker.js';
export { shadowCount, shadowDrawRange, skipShadowPasses, shadowFrustum, NEAR_SHADOW_LAYER } from './ShadowPasses.js';
// NearestLights lives in the render layer (three.js only); re-exported here for existing importers
export { NearestLights } from '../render/NearestLights.js';
export { clamp } from './geom.js';
