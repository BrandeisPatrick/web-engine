// Night NYC's look on the city kit (samples/shared/city-game.js): what makes Midtown after the rain, built after the
// world loads. The sky and a real night city as the environment (a CC0 HDRI, its blues tamed), wet streets (wet.js),
// signage and shop light (signage.js), contact shadows under the traffic (carshadows.js), street trees lit as leaves,
// shop fronts and lobbies (groundfloors.js), window frames and AC units (windowkit.js), tower crowns (crowns.js),
// water tanks and sidewalk sheds (structures.js), the street kit (street.js), the street lamps' pools, the facade
// light (facades.js), wall relief and grime (walls.js), roof lines (rooftops.js), light in the air (airglow.js), steam
// from vents (steam.js), the city's hum (CityAmbience) and people on the sidewalks who step clear of the car
// (pedestrians.js), and the East River bridges' towers and cables (bridges.js) and
// Central Park's wall (parkwall.js). Also the square and the car's start on
// 7th Avenue.
import * as THREE from 'three';
import { Assets } from '@vibe/engine/core';
import { registerRenderLoaders, applyPatches, weathering } from '@vibe/engine/render';
import { CityAmbience } from '@vibe/engine/audio';
import { roadStyle, applyFoliageLightingTo, screenSpots } from '@vibe/engine/world';
import { makeStreetsWet, makeCityEnv } from './wet.js';
import { buildSignage, updateSignage, quietBuildingSigns } from './signage.js';
import { Steam } from './steam.js';
import { Pedestrians } from './pedestrians.js';
import { buildStructures } from './structures.js';
import { CarShadows } from './carshadows.js';
import { buildStreet } from './street.js';
import { gradeFacades } from './facades.js';
import { dressWalls } from './walls.js';
import { buildGroundFloors, Kit, groundMaterial, kitMeshes } from './groundfloors.js';
import { buildWindowKit } from './windowkit.js';
import { buildCrowns } from './crowns.js';
import { AirGlow } from './airglow.js';
import { buildRooftops } from './rooftops.js';
import { buildBridges } from './bridges.js';
import { buildParkWall } from './parkwall.js';
import { geo } from './geo.js';
import { cityDuskSky, OPEN_DUSK_SKY, NYC_SUN, DUSK_HOURS } from './look.js';

export const NYC = `${import.meta.env.BASE_URL}nyc/`;
const DEG = Math.PI / 180;
const INTERIORS = ['comfy_cafe', 'decor_shop', 'gear_store', 'warm_bar', 'warm_restaurant_night', 'cinema_lobby'];

/** The bowtie of Times Square, between 43rd and 47th. */
export const squareOf = (world) => geo(world, 40.7576, -73.9857);
/** How far from the square signage.js and groundfloors.js dress the ground floors (desktop); past it they are the building kit's. */
const SHOP_RADIUS = 560;
const SQUARE_BAKE = geo(null, 40.7576, -73.9857);
/** Buildings.js style.storeDressing: the walls the engine dresses (bake frame), the desktop's. */
export const kitFronts = (x, z) => Math.hypot(x - SQUARE_BAKE.x, z - SQUARE_BAKE.z) > SHOP_RADIUS + 5;

// the people's models (with the world) and the photographed interiors and night environment (in parallel with it)
let assets = null, images = null;
export function loadNyc(game) {
  const { engine, renderer, S } = game;
  assets = new Assets({ base: NYC });
  registerRenderLoaders(assets, renderer, { ktx2: false, meshopt: false });
  if (S.nyc.pedestrians) for (const [k, f] of [...(game.desk ? [['man', 'BusinessMan']] : []), ['suit', 'ManInSuit'], ['woman', 'Woman']]) // (phones: two of the three, for the download)
    assets.add(k, { type: 'gltf', url: `models/${f}.glb`, weight: 1 });
  engine.addSystem(assets.system({ loadWeight: 1 }), 'assets');
  // photographed interiors for the open shops (Poly Haven CC0 indoor HDRIs, tone-mapped to 512 x 256 equirect JPGs) and
  // the night environment for glass, cars and the damp street (a CC0 urban night HDRI, dimmed)
  const loadImage = (url) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = url; });
  images = { interiors: Promise.all(INTERIORS.map((k) => loadImage(`${NYC}env/${k}.jpg`))), env: loadImage(`${NYC}env/modern_buildings_night.jpg`) };
}

/** The car's start: 7th Avenue about 400 m north of the square (one way, southbound: the road's point order), facing down the avenue into Times Square. */
export function nycStart({ world }) {
  const SQUARE = squareOf(world);
  let best = null, bs = Infinity;
  for (const r of world.data.roads) {
    if (!r || r.n !== '7th Avenue' || !r.p) continue;
    for (let i = 0; i < r.p.length - 1; i++) {
      const a = r.p[i], b = r.p[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
      for (let t = 4; t < L - 4; t += 4) {
        const x = a[0] + dx * t, z = a[1] + dz * t, d = Math.hypot(x - SQUARE.x, z - SQUARE.z);
        if ((SQUARE.x - x) * dx + (SQUARE.z - z) * dz < 0.9 * d || Math.abs(d - 400) >= bs) continue;
        bs = Math.abs(d - 400); best = { x, z, h: Math.atan2(-dx, -dz) };
      }
    }
  }
  if (!best) { const sp = world.getSpawn(); best = { x: sp.position.x, z: sp.position.z, h: sp.headingRad }; }
  return best;
}

// The night HDRI (a Berlin plaza at blue hour) as this city's environment: its sky is a saturated royal blue and a blue
// floodlight burns on the left. Mirrored in the damp gutters at a grazing angle they showed as electric-blue streaks
// and a bright blue speck. Here the blues are pulled toward the dusk sky's slate blue-violet (half the saturation)
// and the cold highlights are capped; warm lights and the neutral stone are left as they are.
function tameNightEnv(im) {
  const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
  const D = g.getImageData(0, 0, c.width, c.height), d = D.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], gg = d[i + 1], b = d[i + 2], l = 0.2126 * r + 0.7152 * gg + 0.0722 * b;
    const blue = Math.max(0, Math.min(1, (b - Math.max(r, gg)) / 60)); // 0 neutral / warm .. 1 strongly blue
    if (blue <= 0) continue;
    // desaturate (nearly grey: a half-saturated blue building in the panorama showed as a bright blue patch in the
    // glossy gutter puddles, where nothing blue stands), dim the blues a little, hot blues more
    const k = 1 - 0.85 * blue, cap = (1 - 0.2 * blue) * (l > 150 ? 1 - 0.45 * blue * Math.min(1, (l - 150) / 80) : 1);
    d[i] = (l + (r - l) * k + 6 * blue) * cap; d[i + 1] = (l + (gg - l) * k) * cap; d[i + 2] = (l + (b - l) * k) * cap;
  }
  g.putImageData(D, 0, 0);
  return c;
}

export async function dressNyc(game) {
  const { world, scene, renderer, params, postfx, desk: DESK, lookName: LOOK, S } = game, NY = S.nyc;
  const data = world.data, physics = world.physics;
  const SQUARE = squareOf(world);
  cityDuskSky(world.atmo, LOOK === 'open' ? OPEN_DUSK_SKY : undefined); // (the night's stars and facade light: followHour)
  // the far shores' scrub (Shore.js: a blob a tree on New Jersey's and Queens' open ground, 2 M triangles): nothing of it
  // shows across a river at night
  { const scrub = world.group.getObjectByName('hill-scrub'); if (scrub) { scrub.removeFromParent(); scrub.geometry.dispose(); scrub.material.dispose(); scrub.dispose(); } }
  // ---------------------------------------------------------------- wet streets, signs, steam
  const interiors = (await images.interiors).filter(Boolean);
  // the Atmosphere rebuilds scene.environment from its sky on a time change: put the city back after it
  const pinEnv = () => { if (cityEnv && scene.environment !== cityEnv) { scene.environment = cityEnv; scene.environmentIntensity = 0.32; } };
  let cityEnv = null;
  { // a real night city as the environment (PMREM of the HDRI panorama), dimmed; the procedural one if it failed to load
    const im = await images.env;
    if (im) {
      const t = new THREE.Texture(tameNightEnv(im)); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
      const pm = new THREE.PMREMGenerator(renderer); cityEnv = pm.fromEquirectangular(t).texture; pm.dispose(); t.dispose();
    } else cityEnv = makeCityEnv(renderer);
  }
  const wet = makeStreetsWet(world, { wet: 1, cover: 0.16, env: cityEnv }); // damp, puddles in the gutters and low spots
  quietBuildingSigns(world);
  // lit windows dimmer than the engine's dusk tuning: rooms read as rooms (with the wet street and the signs brighter)
  if (world.mat.facade.userData.uniforms) world.mat.facade.userData.uniforms.uWinGain.value = DESK ? 0.5 : 0.42;
  const signs = buildSignage({ world, square: SQUARE, squareRadius: 210, shopRadius: DESK ? SHOP_RADIUS : 380, maxScreens: NY.maxScreens, lightScale: 0.6, interiors, signs: game.signs });
  // LED screens on the 7th Avenue corner ahead of the start (world/Signs.js: the brands' ads; the square has its own),
  // clear of the city's own signs
  if (game.signs) { const st = nycStart(game); game.signs.screens(screenSpots(world, { road: /^7th Avenue$/, cross: /^West \d+\w* Street$/, at: { x: st.x - Math.sin(st.h) * 140, z: st.z - Math.cos(st.h) * 140 }, radius: 200, count: 4, gap: 30, avoid: signs.own })); }
  scene.add(signs.group);
  // mobile (no TAA, no SSR to darken the glossy street): the signs a little dimmer, so highlights keep their colour
  signs.uniforms.uSignGain.value = DESK ? 1 : 0.8;
  // open shops spill warm light onto the pavement in front (the warm half of the two-temperature night)
  // (signage.js gives them ~1 cd, invisible beside a 9 m street lamp's pool: here a lit shop window's few candela)
  // Where: signage.js puts it 1.6 m out and 2.2 m up, which is inside the awning's valance (1.25-1.6 m out, its hem
  // 2.1-2.3 m up): the inverse square from a few cm lit the stripes there into a white blob with a bloom halo. Here it
  // stands 2.3 m out (0.65 m or more clear of every valance) and 2.3 m up, and falls off as 1 / d (decay 1: the window
  // is a broad source, not a bulb) at 0.475x the level, which keeps its light on the pavement below and on the awning
  // a metre or two away as it was, without a hot spot at the nearest stripe.
  for (const l of signs.lights) if (l.kind === 'shop') {
    const k = (LOOK === 'open' ? 6.5 : 3) / Math.max(0.3, l.r) * 0.475; l.r *= k; l.g *= k * 0.95; l.b *= k * 0.85; l.range = 10;
    l.x = l.sx + l.nx * 1.75; l.z = l.sz + l.nz * 1.75; l.y += 0.1; l.decay = 1;
  }
  if (game.lights) game.lights.signs = signs.lights; // the signs as clustered lights (desktop)
  // cars: contact shadows, and glossy paint that picks up the sky glow and the lamps
  const carShadows = world.traffic ? new CarShadows({ scene, world, max: DESK ? 48 : 24 }) : null;
  if (world.traffic && world.traffic.material) world.traffic.material.envMapIntensity = 2.2;
  // street trees at dusk: a dark foliage albedo (the engine's is a daylight green), lit as leaves (VegMaterials.js
  // applyFoliageLighting: wrap, lamp light through the leaves, a rim against the glow, more sky) instead of black masses
  const isTree = (m, o) => /^veg-/.test(o.name);
  const treeMats = new Set(); // (their albedo comes back by day: followHour)
  world.group.traverse((o) => { if (o.isMesh && isTree(o.material, o) && o.material && o.material.color) { o.material.color.setRGB(0.24, 0.26, 0.21); treeMats.add(o.material); } });
  applyFoliageLightingTo(world.group, { wrap: 0.5, translucency: 0.5, rim: 1.0, ambient: 0.35, tint: [1.0, 0.8, 0.5] }, isTree);
  // shop fronts, lobbies and what is fixed to the wall at street level, as geometry (groundfloors.js)
  const streetKit0 = new Kit(), streetMat = groundMaterial();
  // weathering (MaterialPatches.js) on the street furniture and wall kit: broad value / roughness breakup, rain runs, dust on
  // the tops (no ground grime: the kit is one material over sloping ground)
  applyPatches(streetMat, [weathering({ grime: 0, streaks: 0.25, dust: 0.3, macro: 0.12, seed: 11 })]);
  const ground = buildGroundFloors({ world, scene, signs, kit: streetKit0, material: streetMat, center: SQUARE, radius: DESK ? 220 : 150, lobbyIndex: interiors.length === INTERIORS.length ? INTERIORS.length - 1 : 0, clutter: DESK ? 1 : 0.5 });
  // window frames and AC units placed from the engine's real window layout (windowkit.js)
  const kit = buildWindowKit({ world, scene, kit: streetKit0, material: streetMat, center: SQUARE, frameRadius: DESK ? 150 : 0, acRadius: DESK ? 230 : 140, frames: DESK && !world.buildingKit }); // with the facade kit its window units are the frames
  ground.group.add(world.inSight(kitMeshes(streetKit0, streetMat, { center: SQUARE }))); // a mesh per quadrant round the square: the frustum culls them
  // tower tops: setbacks, crowns, mechanical screens, turrets on the tall blocks (crowns.js; the roof clutter skips them)
  const crowns = buildCrowns({ world, scene, center: SQUARE, radius: DESK ? 950 : 600, max: DESK ? 400 : 160 });
  // rooftop water tanks and sidewalk sheds (their under-deck tubes join the sign lights)
  const structures = buildStructures({ world, scene, square: SQUARE, skip: crowns.crowned, facades: signs.facades, lights: signs.lights, towers: DESK ? 90 : 50, sheds: DESK ? 14 : 8 });
  // the street: worn asphalt, flags, granite kerbs, what is set into them, scanned furniture with contact shadows (street.js)
  if (!params.has('nostreet')) await buildStreet({ world, scene, base: NYC, desk: DESK, center: SQUARE }); // A/B: ?nostreet
  // pedestrian signal lenses (Props: a flat 8-sided disc, unlit colour): the engine's WALK white (1.7) and hand orange
  // (3.0) are daytime levels; under this grade's exposure the WALK disc clipped flat white. Night levels: lit, not blown.
  { const PC = world.props && world.props._colors; if (PC && PC.walk) { PC.walk.setRGB(0.3, 0.34, 0.33); PC.dont.setRGB(1.0, 0.34, 0.03); } }
  // street lamps: sodium-warm pools with real falloff (a little brighter and shorter-reaching than the engine's dusk
  // tuning). Desktop (clustered): each lamp a spot aimed down from the lamp head, so it lays a round pool with a soft rim
  // on the pavement and leaves the wall above its head alone; the cone a real luminaire's (full to ~14 deg off straight
  // down, gone by ~37 deg: a bright core about 4 m across under a 9 m head), twice as bright inside it in ?look=low
  // (1.5x in the open look, whose exposure is higher), and shielded over its first 5 m below the head (near)
  { const LP = world.props && world.props.lightPool; if (LP) { LP.color.setRGB(1.0, 0.62, 0.3).multiplyScalar(DESK ? (LOOK === 'open' ? 4.5 : 6.0) : 1.8); LP.reach = 15; LP.spot = { cosInner: 0.97, cosOuter: 0.8, near: 5 }; if (DESK) LP.yOffset = 0.15; LP._fresh = true; for (const l of LP.lights || []) { l.color.copy(LP.color); l.distance = 15; } } }
  const bridges = buildBridges({ world, scene, desk: DESK }), parkWall = buildParkWall({ world, scene });
  // facade light (facades.js), roof lines and wall clutter (rooftops.js), light in the air (airglow.js)
  const westAz = (NYC_SUN.azimuthStart + NYC_SUN.azimuthSpan * Math.min(1.15, (DUSK_HOURS - NYC_SUN.rise) / (NYC_SUN.set - NYC_SUN.rise))) * DEG;
  const WEST = { x: Math.sin(westAz), z: -Math.cos(westAz) }; // where the afterglow is (the set sun's azimuth)
  const facadeGrade = gradeFacades({ world, west: WEST, lamps: 4, canyon: LOOK === 'open' ? (DESK ? [0.62, 1.25] : [0.72, 1.25]) : (DESK ? [0.45, 1.25] : [0.58, 1.25]), detail: { variety: 0.6 } }); // the canyon floor dark, never black; each building's walls its own shade
  // wall relief in the dusk light, grime, curtains (walls.js; mobile: no streaks under the sills)
  const walls = params.has('nowalls') ? null : dressWalls({ world, west: WEST, sills: DESK }); // A/B: ?nowalls
  const roofs = buildRooftops({ world, scene, center: SQUARE, skip: crowns.crowned, facades: signs.facades, max: DESK ? 900 : 450, ac: 0 }); // window AC units: windowkit.js (real window layout)
  // of all that, what is in sight (MapWorld.inSight)
  for (const o of [structures.group, roofs.group, crowns.group, scene.getObjectByName('nyc-street-kit')]) if (o) world.inSight(o);
  const air = new AirGlow({ scene, world, signs: signs.lights, beacons: roofs.beacons.concat(crowns.beacons), cones: DESK, maxCones: 40, cars: DESK ? 10 : 4 });
  console.info('[nyc] rooftops', roofs.counts, 'airglow', air.counts, 'ground floors', ground.counts, 'window kit', kit.counts, 'crowns', crowns.counts, 'signage', signs.counts, 'bridges', bridges.counts, 'park wall', parkWall.pieces);
  const lampPos = (world.props && world.props.lampHeads) || [];
  // vents: on the carriageway of named streets around the square (seeded), two of them under a striped stack
  const vents = [];
  {
    let s = 12345;
    const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const want = Math.round(10 * NY.steam) || 3;
    const cands = [];
    for (const r of data.roads) {
      if (!r || !r.n || !r.p || r.p.length < 2 || r.b) continue;
      const st = roadStyle(r); if (st.minor) continue;
      for (let i = 0; i < r.p.length - 1; i++) {
        const a = r.p[i], b = r.p[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        for (let d = 20; d < L - 20; d += 55) {
          const x = a[0] + (b[0] - a[0]) * d / L, z = a[1] + (b[1] - a[1]) * d / L;
          const dq = Math.hypot(x - SQUARE.x, z - SQUARE.z);
          if (dq < 380 && dq > 25) cands.push({ x, z, dq, k: R() });
        }
      }
    }
    cands.sort((p, q) => p.k - q.k);
    for (const c of cands) {
      if (vents.length >= want) break;
      if (vents.some((v) => Math.hypot(v.x - c.x, v.z - c.z) < 60)) continue;
      vents.push({ x: c.x, y: world.getGroundHeight(c.x, c.z), z: c.z, stack: vents.length < 2 });
    }
  }
  const steam = new Steam({ scene, renderer, gpu: NY.gpuParticles, vents, lights: signs.lights, lamps: lampPos, budget: NY.steam });
  // the city's hum (CityAmbience, no gulls: no water near Midtown)
  const hum = new CityAmbience(game.audio, { gulls: false, level: 0.8 });
  // the Broadway plaza point nearest the square (the people's first scatter and the sidewalk bench pose's shop front)
  const PLAZA = (() => {
    let best = null, bd = Infinity;
    for (const r of data.roads) {
      if (!r || !/^Broadway$/.test(r.n || '') || !r.p) continue;
      for (let i = 0; i < r.p.length - 1; i++) {
        const a = r.p[i], b = r.p[i + 1];
        for (let t = 0; t <= 1; t += 0.1) {
          const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
          const d = Math.hypot(x - SQUARE.x, z - SQUARE.z);
          if (d < bd && !physics.queryColliders(x, z, 0.6, []).some((c) => c.maxY > world._groundAt(x, z) + 0.6)) { bd = d; best = { x, z }; }
        }
      }
    }
    if (!best) { const sp = world.getSpawn(); best = { x: sp.position.x + 8, z: sp.position.z }; }
    return best;
  })();
  // people on the sidewalks, stepping clear of the car (carInfo)
  const people = [['man', 1.78], ['suit', 1.76], ['woman', 1.66]].map(([k, height]) => assets.peek(k) && { gltf: assets.peek(k), height, textured: k === 'woman' }).filter(Boolean);
  const peds = NY.pedestrians && people.length ? new Pedestrians({ scene, world, sources: people, count: NY.pedestrians, center: SQUARE, radius: 520, seed: 4711, postfx }) : null;
  if (peds) peds.scatter(game.start.x, game.start.z, 4711);
  const carInfo = { x: 0, z: 0, fx: 0, fz: -1, hl: 2.4, hw: 0.95, speed: 0 };
  // the night, in play too (the sun 12 to 20 deg down and lower): a few stars, the sky's share of the facade light down
  // to 0.3; the city's hum by the darkness
  let atmoVer = -1;
  const furniture = world.group.getObjectByName('street-furniture'), crownsOf = [];
  world.group.traverse((o) => { if (/^(veg-|building-kit:)/.test(o.name) && o.castShadow) crownsOf.push(o); });
  world.group.traverse((o) => { if (o.name === 'sidewalks') o.castShadow = false; }); // (15 cm high)
  const followHour = () => {
    const a = world.atmo;
    if (a.version === atmoVer) return;
    atmoVer = a.version;
    const k = THREE.MathUtils.smoothstep(-a.sunEl / DEG, 12, 20);
    // Fade the night grade out as daylight returns, including when the clock is running.
    if (postfx) postfx.set('lut.strength', 1 - THREE.MathUtils.smoothstep(a.sunEl / DEG, -3, 8));
    a.sky.material.uniforms.uStars.value = 0.08 * k;
    facadeGrade.uniforms.uNycGrade.value.z = 1 - 0.7 * k;
    const day = THREE.MathUtils.smoothstep(a.sunEl / DEG, -2, 12);
    for (const m of treeMats) m.color.setRGB(0.24 + 0.66 * day, 0.26 + 0.64 * day, 0.21 + 0.67 * day);
    hum.setEnvironment({ darkness: a.darkness });
    bridges.setDarkness(a.darkness);
// by day; at night only the moon casts them, too faint for 700,000 triangles in a tree-lined street (each piece of
    // furniture has its contact shadow: street.js)
    for (const o of furniture ? [furniture, ...crownsOf] : crownsOf) o.castShadow = a.sunEl > -2 * DEG;
  };
  // the far shores' blocks and the banks' stones: only from within 650 m of the water (inland the streets hide them)
  const shoreline = []; world.group.traverse((o) => { if (/^(context-blocks|riprap|seawalls|pier-dressing)$/.test(o.name)) shoreline.push(o); });
  const nearWater = ({ x, y, z }) => { if (y > 60) return true; for (const r of [150, 350, 650]) for (let a = 0; a < 6.28; a += Math.PI / 6) if (!world.isLand(x + Math.cos(a) * r, z + Math.sin(a) * r)) return true; return false; };
  let shoreAt = null;
  const shore = (p) => { if (shoreAt && Math.hypot(p.x - shoreAt.x, p.z - shoreAt.z) < 60 && Math.abs(p.y - shoreAt.y) < 30) return; shoreAt = { x: p.x, y: p.y, z: p.z }; const on = nearWater(p); for (const o of shoreline) o.visible = on; };
  followHour();
  let time = 0;
  return {
    beforeRender() { followHour(); shore(game.camera.position); },
    SQUARE, PLAZA, WEST, signs, steam, wet, ground, kit, crowns, air, roofs, walls, bridges, facadeGrade, carShadows, peds, lampPos, pinEnv,
    update(dt) {
      time += dt;
      updateSignage(signs, time);
      facadeGrade.update(game.camera); air.update(game.camera);
      steam.update(dt, game.camera);
      bridges.update(game.camera.position);
      if (carShadows) carShadows.update(game.camera.position);
      pinEnv();
      const p = game.player, c = p.vc;
      hum.update(dt, { speedN: Math.min(c.speed / 40, 1) });
      carInfo.x = c.position.x; carInfo.z = c.position.z; carInfo.fx = -Math.sin(c.heading); carInfo.fz = -Math.cos(c.heading);
      carInfo.hl = p.spec.length / 2; carInfo.hw = p.spec.width / 2; carInfo.speed = c.speed;
      if (peds) peds.update(dt, carInfo.x, carInfo.z, carInfo);
    },
    info: () => `${signs.lights.length} sign lights`,
  };
}
