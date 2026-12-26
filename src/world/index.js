// World layer: data-driven big static worlds. MapWorld composes everything from a city.json + terrain.json (+ farland.json)
// with game options and plugins; the systems are usable on their own too. Nothing here imports src/ (game code).
export { MapWorld, DEFAULT_WATER_LEVEL, DEFAULT_STREAMING, ROAD_LIFT, SIDEWALK_LIFT, SURFACES } from './MapWorld.js';
export { TileStreamer } from './TileStreamer.js';
export { MAP_KEYS, assetBase, validateMapData, loadMapData, prepareMapData, findSpawn, generateProceduralCity, outerBake, Charted } from './MapData.js';
export { packMap, unpackMap } from './MapPack.js';
// a large map as an index plus region files, loaded by region as the car comes (docs/bigmaps/regions.md)
export { MapRegions } from './MapRegions.js';
export { Terrain, GroundSurface, sampleLevel, drapePolygon, clipConvex, latticeSplit, groundQuery } from './Terrain.js';
export { RoadNetwork, RBIT, roadStyle, createRoadMaterial, createTactileMaterial, SolidBuf, samplePolyline, quadUp, DEFAULT_DECK_HOLD, WALK } from './RoadNetwork.js';
export { BRIDGE, VIADUCT } from './standard.js';
export { isFreeway } from './Cutting.js';
// the ground where the driver looks: the sidewalks' walk material and its city styles, mown lawns, car parks in bays
export { createWalkMaterial, walkStyle, WALK_STYLES, LAWN, layoutLot } from './Ground.js';
export {
  BuildingBuilder, TileBuildingBuilder, BuildingHeights, NullBuf, GeoBuf, createFacadeMaterials, enableFacadeDetail, MODE, enc, tintBytes, tintOf, insetRing, offsetRing, longAxis, UNIT_WINDOW_TRIS, DEFAULT_BUILDING_STYLE, buildingStyle, footing,
} from './Buildings.js';
export { FACADE, WIN_RECTS, makeFacadeTextures, PBR, PBR_SETS, GROUND_SETS, loadPbrTextures } from './FacadeTextures.js';
export { Props } from './Props.js';
// the freeway kit placed by rule (median barrier, guardrail, gantries, gore barrels, lights, signs)
export { Roadside, loadRoadsideKit, parseRoadsideKit, planRoadside, freewayRoads } from './Roadside.js';
export { Edges } from './Edges.js';
// the far city past the streamed tiles: a box per building, cars along the motorways to the horizon
export { FarBuildings, enclosingRect } from './FarBuildings.js';
export { FarTraffic } from './FarTraffic.js';
export { Walls, loadWallKit, wallSite } from './WallKit.js';
export { BuildingKit, loadBuildingKit, parseBuildingKit, KitPlan, kitTint, KIT_LEVELS, KIT_FAR, KIT_STRIDE } from './BuildingKit.js';
export { SHOP_KINDS, SHOP_ATLAS, SHOP_LOBBY, SHOP_NONE, shopKind, shopCode } from './ShopWindows.js';
export { loadStreetKit, parseStreetKit } from './StreetKit.js';
export { ParkKit, loadParkKit } from './ParkKit.js';
export { planStreetLife } from './StreetLifePlan.js';
export { StreetLife, demoLife } from './StreetLife.js';
export { loadWorksKit, parseWorksKit, WorksBatch, createWorksMaterial, fromVehicle, CODES as WORKS_CODES } from './WorksKit.js';
export {
  FM, FURNITURE_META, FURNITURE_TYPES, makeFurnitureGeometry, makeShelterGlassGeometry, makePanelGeometry, makeDecalGeometry,
  createFurnitureMaterial, createPanelMaterial, createShelterGlassMaterial, formatStreetName, buildSignAtlas, DEFAULT_SIGN_STYLE,
} from './Furniture.js';
export { PartBuilder, VM, registerCarVariant, VEHICLE_SPECS, VEHICLE_TYPES, VEHICLE_HD_TYPES, DEFAULT_BUS_LIVERY, makeVehicleGeometry, makeVehicleParts, getVehicleAtlas, geometryBytes, pickVehicleColor, createVehicleMaterial } from './Vehicles.js';
// a drivable HD car matched to its VehicleController spec (wheels, lamps, contact shadow)
export { createCarVisual, carSpecFor } from './CarVisual.js';
export { loadVehicleModel, registerVehicleModel } from './VehicleModel.js';
// van liveries: made-up companies' colours, names and marks, drawn into one atlas (traffic picks one per van)
export { LIVERIES, LIVERY_BODIES, pickLivery, liveryHash, liveryColor, liveryById, setLiveryAtlasWidth, getLiveryAtlas } from './Liveries.js';
export { MARKS, drawMark, circ, ring, poly, star, rrect, arcBand } from './Marks.js';
// a city's invented brands on its shop fronts, towers and LED screens, from its sign atlas (tools/sign-atlas.mjs)
export { loadSigns, Signs, screenSpots, SIGN_MODES } from './Signs.js';
/** @typedef {import('./CarVisual.js').CarVisual} CarVisual  what createCarVisual returns */
/** @typedef {import('./CarVisual.js').CarVisualOptions} CarVisualOptions */
/** @typedef {import('./CarVisual.js').CarVisualUpdateOptions} CarVisualUpdateOptions */
// a small believable place to start in: a country road, a park corner, ground cover, road paint (the starters use them)
export { countryRoad, parkCorner, groundCover, paintedLines, loadPlantSheet, loadGravel, COVER_MAX_SEGMENTS } from './Scenery.js';
/** @typedef {import('./Scenery.js').SceneryResult} SceneryResult */
/** @typedef {import('./Scenery.js').CoverPath} CoverPath */
/** @typedef {import('./Scenery.js').SceneryPlants} SceneryPlants */
// light objects a car knocks over (cones, drums, barriers) and a road-works lane closure of them
export { LooseProps, LOOSE_TYPES, roadworks } from './LooseProps.js';
/** @typedef {import('./LooseProps.js').LooseType} LooseType */
/** @typedef {import('./LooseProps.js').LooseSpot} LooseSpot */
// pedestrians from the Blender people kit: the kit, the crowd in one multi-draw, the wardrobe, and people walking a city's streets
export { loadPeople, parsePeople, PeopleCrowd, dressPerson, PLACES } from './People.js';
export { StreetPeople, PEOPLE_DENSITY } from './StreetPeople.js';
/** @typedef {import('./People.js').PeopleKit} PeopleKit */
/** @typedef {import('./People.js').PersonLook} PersonLook */
// one detailed person near the camera (a hero): fit, light as cloth and skin, a face that lives, soft shadows under the feet
export { finishPerson, personLight, personVariety, personClips, clothMatrix, smoothNormals, mergePersonParts, PersonFace, ContactShadows, DEFAULT_PERSON_LIGHT, BLINK_OFFSET } from './Person.js';
/** @typedef {import('./Person.js').FinishPersonOptions} FinishPersonOptions */
export { Traffic } from './Traffic.js';
export { TrafficSim, addTrafficType, TRAFFIC_TYPES, POSE_STRIDE, buildSignalInfos, playerInfoFrom, typeCounts } from './TrafficSim.js';
export { buildTreeMeshes, bakeVegImpostors, IMP_VIEWS, impostorView } from './Vegetation.js';
export { SPECIES, getVegModels } from './VegModels.js';
export { placePlanting } from './Planting.js';
export { LawnBlades } from './LawnBlades.js';
export { makeVegAtlas, vegUV, VEG_ATLAS_SIZE, VEG_REGIONS } from './VegTextures.js';
export { createVegMaterial, createImpostorMaterial as createVegImpostorMaterial, applyFoliageLighting, applyFoliageLightingTo, DEFAULT_FOLIAGE_LIGHT } from './VegMaterials.js';
export {
  Water, WAVES, NWAVES, waveHeight, waveSlope, waveUniforms, WAVE_GLSL, makeWaterNormalMap, makeNoiseTexture, shoreSegments, buildShoreField, createWaterMaterial,
  // refraction (0.8.0): the scene behind the surface from a render/SceneCopy (MapWorld({ water: { refraction } }))
  setWaterSceneTextures, setWaterRefraction, updateWaterRefraction, waterRefractionOn, WATER_REFRACTION_DEFAULTS, WATER_REFRACTION_UNIFORMS,
} from './Water.js';
export { Waterfront, createGroundMaterial, bakeLandClass, buildFarLand, shoreTextures } from './Shore.js';
export { Boats, ferryGeometry, shipGeometry, sailboatGeometry, fishingBoatGeometry, launchGeometry, createBoatMaterial } from './Boats.js';
export { lotsOverlap, lotBox, LotIndex, lotOutline, lotMetres, lotRing, LOT_UNIT, faced, facedStreets } from './Lots.js';
export { hashStr, signedArea, pointInRing, pointInPoly, ringBounds, centroid, sanitizeRing, polylineLength, RingIndex } from './geom.js';
// helpers for big static worlds (tiled culling, per-pass shadow casters, real-light pools)
export { chunkGeometry, chunkMesh, replaceWithChunks, chunkStats, localizeMeshOrigin } from './MeshChunker.js';
export { shadowCount, shadowDrawRange, skipShadowPasses, shadowFrustum, NEAR_SHADOW_LAYER } from './ShadowPasses.js';
// NearestLights lives in the render layer (three.js only); re-exported here for existing importers
export { NearestLights } from '../render/NearestLights.js';
export { clamp } from './geom.js';
