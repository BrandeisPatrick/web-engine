// Neon Coast's look on the city kit (samples/shared/city-game.js): the dusk grade (two looks), the world's plugins
// (world.js: neon, beach, wet asphalt; buildings.js: the district's buildings), the hero car's model (car-glb.js on
// desktop, car-model.js's code-built sedan on phones), the sand and the beach ramp in the physics ground, the
// photographic dusk sky (sky.js), the roadside from free scans (roadside.js), the near palms (palm.js), lit foliage,
// faint casters under the moon, the heap trim over the whole scene, water refraction only near the beach, the props
// (props.js: cones, café sets, bins, the beach stack) and the car's sound (audio.js).
import { lutFromFunction, DEFAULT_GRADE, loadTextureSet, loadTextureManifest } from '@vibe/engine';
import { createMemoryTrim } from '@vibe/engine/render';
import { applyFoliageLightingTo, vegUV, screenSpots } from '@vibe/engine/world';
import { miamiPlugin } from './world.js';
import { muralsPlugin } from './districts.js';
import { miamiBuildingsPlugin } from './buildings.js';
import { buildCarModel } from './car-model.js';
import { loadCarGlb } from './car-glb.js';
import { HeroCar } from './car.js';
import { addRamps, rampHeight } from './props.js';
import { CarAudio } from './audio.js';
import { DuskSky } from './sky.js';
import { buildRoadside } from './roadside.js';
import { buildNearPalms, canaryBark } from './palm.js';

export const BASE = import.meta.env.BASE_URL;
const nextFrame = () => new Promise((r) => setTimeout(r, 0));
let plugin = null, model = null; // made by miamiWorld / loadMiami, read by the rest

// ------------------------------------------------------------------ the grade: two looks
// 'open' (the default since 2026-11-17, chosen by the owner from side-by-side pictures; the smoke look gate holds it):
// a brighter dusk, exposure up, eye adaptation on, a softer toe and natural saturation, cooler shadows, a little more
// lifted black; still a calm dusk, not daylight. ?look=low: the earlier low-key grade, the frame after sunset a
// near-silhouette lit by the sky: fixed low exposure (no eye adaptation brightening the dark), neutral-warm blacks (no
// teal / blue split toning), restrained saturation. Both: bloom only on lamp cores (high threshold, small radius), a
// slight vignette and fine grain. The exposure is the look knob (?exposure= overrides; phones: no SSR / volumetrics,
// a brighter, smoother road under the afterglow key).
export function miamiPostFX({ params, desk, lookName, S }) {
  const OPEN = lookName === 'open';
  const exposure = +(params.get('exposure') || (OPEN ? (desk ? 1.1 : 1.0) : (desk ? 0.62 : 0.55)));
  const grade = DEFAULT_GRADE.map((g) => {
    const dusk = g.el < 6 && g.el > -20;
    return {
      ...g,
      aeS: OPEN ? 0.7 : 0,
      exp: dusk ? g.exp * exposure : g.exp,
      sat: dusk ? (OPEN ? 0.93 : 0.85) : g.sat, con: dusk ? g.con + (OPEN ? 0.02 : 0.04) : g.con,
      wb: dusk ? (OPEN ? [1.015, 1.0, 0.975] : [1.04, 1.0, 0.94]) : g.wb, // (open: less pink-orange over the whole frame)
      sh: dusk ? (OPEN ? [-0.004, 0.0, 0.008] : [0.004, 0.001, -0.004]) : g.sh, hi: dusk ? [0.01, 0.004, -0.01] : g.hi, split: dusk ? 0.6 : g.split,
      bT: dusk ? 4.5 : g.bT, bS: dusk ? 0.2 : g.bS, bR: dusk ? 0.28 : g.bR,
      vig: dusk ? (OPEN ? 0.42 : 0.5) : g.vig, grain: dusk ? 0.03 : g.grain,
    };
  });
  const lut = duskLut(OPEN);
  return {
    grade, ao: { radius: 1.4, thickness: 1.2, samples: 6, maxPixels: 0.45e6 }, bloom: { strength: 0.2, radius: 0.28, threshold: 4.5 },
    lut: { texture: lut.texture, size: lut.size, strength: 1 }, autoExposure: OPEN,
    // AO on the ambient only (lit pixels keep their light), a cool tint in what AO leaves, a floor black lifted a
    // little (in ?look=low a third of the open look's), TAA sharpened back after its blend
    look: { aoLit: 0.8, aoTint: [0, 0.03, 0.07], lift: OPEN ? [0.006, 0.0085, 0.011] : [0.002, 0.0028, 0.0037] },
    ...(S.postfx.aa === 'taa' || S.postfx.taa ? { taa: { ...(S.postfx.taa || {}), sharpen: 0.25 } } : {}),
  };
}
/** A filmic display LUT: a toe (the darks sink without crushing; shorter in the open look), warm-neutral shadows, a soft shoulder. */
function duskLut(OPEN) {
  const k = OPEN ? 0.012 : 0.025, grey = OPEN ? 0.25 : 0.5;
  return lutFromFunction(17, (r, g, b, out) => {
    const c = [r, g, b];
    for (let i = 0; i < 3; i++) {
      const v = Math.min(1, Math.max(0, c[i]));
      const toe = v * v / (v + k) * (1 + k);              // a short toe: the darks keep their value and colour
      out[i] = Math.min(1, toe < 0.8 ? toe : 0.8 + (toe - 0.8) * 0.6);
    }
    const l = 0.2126 * out[0] + 0.7152 * out[1] + 0.0722 * out[2], sh = Math.max(0, 1 - l * 2.4);
    // the darks go towards a neutral grey (photographic shadows carry little chroma)
    for (let i = 0; i < 3; i++) out[i] = out[i] + (l - out[i]) * grey * sh;
  }, `miami-dusk-${OPEN ? 'open' : 'low'}`);
}

/** The world's plugins: neon, beach and wet asphalt (world.js), the district's buildings (buildings.js; ?bld=engine: the generic builder). */
export async function miamiPlugins({ renderer, S, Q, flag, params, lights }) {
  const sand = await loadTextureManifest(`${BASE}miami/textures/`).then((m) => loadTextureSet('coast_sand_01', { renderer, base: `${BASE}miami/textures/`, manifest: m })).catch(() => null);
  const engineBld = params.get('bld') === 'engine';
  plugin = miamiPlugin({ lights, lod: S.car.lod, sand, maxLights: 20, boardwalkLamps: false, wet: flag('wet'), decoTrim: engineBld });
  return [plugin, engineBld ? null : miamiBuildingsPlugin({ tier: Q.tier, reach: S.world.reach }), flag('nomurals') ? null : muralsPlugin()];
}

/** The hero model, built while the world loads: ?car=concept (the Khronos Car Concept glTF, desktop) or ?car=sedan (the generated sedan). */
export function loadMiami({ engine, params, desk, S }) {
  engine.addSystem({
    async load(progress) {
      progress(0.1, 'Building the car…'); await nextFrame();
      if ((params.get('car') || (desk ? 'concept' : 'sedan')) === 'concept' && desk) {
        model = await loadCarGlb({ url: `${BASE}miami/models/car-concept.glb`, paint: 0x4c0a20 })
          .catch((e) => { console.warn('[miami] car glb unavailable, using the generated sedan', e); return null; });
      }
      if (!model) model = buildCarModel({ lod: S.car.lod, paint: 0x5c0c18 });
      progress(1, 'Ready');
    },
  }, 'car-load');
}

/** The drive starts on the Dune Road, 70 m short of its first crest, northbound towards the afterglow. */
export function miamiStart({ world }) {
  if (!plugin.duneRoad) { const sp = world.getSpawn(); return { x: sp.position.x, z: sp.position.z, h: sp.headingRad }; }
  const s = plugin.duneRoad.start(70);
  return { x: s.x, z: s.z, h: s.heading, dir: s.dir };
}

export async function dressMiami(game) {
  const { world, scene, renderer, camera, engine, flag, desk, lookName, S } = game, atmo = world.atmo, physics = world.physics;
  console.info('[miami] world', world.stats, 'plugin', plugin.stats, 'car', model.stats);
  // ---------------------------------------------------------------- physics: the ground gets the sand and the ramps
  const spawn = world.getSpawn();
  const ramps = [];
  if (plugin.beachRows && plugin.beachRows.length) { // the ramp on the beach nearest the spawn's z, pointing north along the sand
    let best = plugin.beachRows[0];
    for (const R of plugin.beachRows) if (Math.abs(R.z - spawn.position.z) < Math.abs(best.z - spawn.position.z)) best = R;
    const rx = best.x0 + (best.x1 - 22 - best.x0) * 0.42, rz = best.z + 30;
    ramps.push({ x: rx, z: rz, yaw: 0, len: 9, width: 4.5, height: 1.5, y: plugin.sandHeight(rx, rz) });
  }
  const baseGround = (x, z, y) => world.getGroundHeight(x, z, y, 0.35);
  physics.setHeightfield((x, z, y) => {
    let h = baseGround(x, z, y);
    const s = plugin.sandHeight ? plugin.sandHeight(x, z) : -Infinity;
    if (s > -Infinity && (y === undefined || y < s + 3)) h = Math.max(h, s);
    if (ramps.length) { const r = rampHeight(ramps, x, z); if (r > 0) h += r; }
    return h;
  });
  const SAND = { mu: 0.74, crr: 5, tag: 'sand' }, ASPHALT = { mu: 1, crr: 1, tag: 'asphalt' }, GRAVEL = { mu: 0.82, crr: 2.2, tag: 'gravel' };
  physics.setSurfaceProvider((x, z, out, y) => {
    const rs = plugin.duneRoad ? plugin.duneRoad.surfaceAt(x, z) : null;
    if (rs === 'road') return ASPHALT;
    if (rs === 'gravel') return GRAVEL;
    if (plugin.sandHeight && plugin.sandHeight(x, z) > -Infinity && rampHeight(ramps, x, z) === 0) return SAND;
    return world.surfaceAt(x, z, out, y);
  });
  addRamps(scene, ramps);
  // LED screens on the strip (world/Signs.js: the brands' ads), on Collins Avenue nearest the start, above and clear of
  // the city's own blade signs and marquees: on the walls Miami's own builder leaves plain (its party walls, the plan's
  // edges, buildings.js), above the neighbour's roof, or on the engine's buildings (a hut, a landmark: none)
  const own = (world.miami ? world.miami.signs : []).map((s) => ({ x: s.x, z: s.z, r: s.w / 2 + 0.3, y0: s.y - s.h / 2, y1: s.y + s.h / 2 }));
  const plans = new Map((world.plugins.find((p) => p.name === 'miamiBuildings')?.list || []).map((B) => [B.i, B]));
  const facade = (b, i, engine) => {
    if (b._lm !== 'miami-bld') return engine(b, i);
    const B = plans.get(i);
    return B ? { fp: B.fp, plain: (party, k) => B.edges[k]?.kind === 'party', any: false } : null;
  };
  if (game.signs) game.signs.screens(screenSpots(world, { road: /^Collins Avenue$/, at: game.start, radius: 1500, count: 4, gap: 90, base: 7, avoid: own, facade }));
  // the photographic dusk sky (sky.js), its glow at the Dune Road's vanishing point
  const dir = game.start.dir;
  const sky = await new DuskSky({ scene, renderer, atmo, glowAzimuth: dir ? Math.atan2(dir[0], -dir[1]) : 0, exposure: 0.84 }).load()
    .catch((e) => { console.warn('[miami] dusk sky unavailable', e); return null; });
  if (sky) { sky.update(camera); engine.addSystem({ lateUpdate: () => sky.update(camera) }, 'sky'); }
  // the roadside from free scans (roadside.js): gravel ground, scanned pebbles / rocks, scrub and grass impostors
  const roadside = plugin.duneRoad && !flag('noroadside') ? await buildRoadside({ road: plugin.duneRoad, base: `${BASE}miami/roadside/`, roadBase: `${BASE}miami/road/`, renderer, scene, lod: S.car.lod })
    .catch((e) => { console.warn('[miami] roadside scans unavailable', e); return null; }) : null;
  // memory: the engine's heap trim (render/Memory.js) over the whole scene: static meshes drop their vertex arrays and
  // data / compressed textures >= 1 MB (KTX2 mip chains, the 2k road / bank scans, the impostor atlases) drop their
  // pixels once uploaded; re-swept every 3 s for late content (?notrim: off)
  const memTrim = flag('notrim') ? { update() {}, sweep() {} } : createMemoryTrim(scene, { renderer });
  engine.addSystem({ lateUpdate: (dt) => memTrim.update(dt || 0) }, 'memory-trim');
  // the detailed near palms (palm.js, desktop): placed where the cheap coconut palms stand, dithered in within 52 m x the
  // tier's reach
  const nearPalms = desk && plugin.palmInstances && plugin.palmInstances.length ? buildNearPalms(plugin.palmInstances, { near: 52 * S.world.reach, fade: plugin.palmFade }) : null;
  if (nearPalms) { scene.add(nearPalms.group); console.info('[miami] near palms', nearPalms.stats); engine.addSystem({ lateUpdate: (dt) => nearPalms.update(camera, game.held ? 0 : dt || 1 / 60) }, 'near-palms'); }
  // lit foliage (VegMaterials.js applyFoliageLighting): the scrub, grass and palm fronds take the afterglow key through
  // their leaves and on their edges, and more sky light, instead of reading as black cut-outs; re-applied with the
  // caster pass below (tiles stream in), a no-op on materials already patched. The open look: less light through the
  // leaves and a cooler tint than ?look=low (under its higher exposure the street palms went yellow-green)
  const OPEN = lookName === 'open';
  const FOLIAGE = /^(roadside-plants|roadside-grass|near-palms|coconut-palms|veg-|dune-scrub|dune-grass)/;
  const FOLIAGE_MAT = /^(nearPalmTrunk|coconutTrunk)$/; // trunks stay solid
  const isFoliage = (m, o) => { if (FOLIAGE_MAT.test(m.name)) return false; for (let x = o; x; x = x.parent) if (FOLIAGE.test(x.name)) return true; return false; };
  const FOLIAGE_OPTS = OPEN ? { wrap: 0.5, translucency: 0.2, rim: 0.8, ambient: 0.3, tint: [0.92, 0.74, 0.6] } : { wrap: 0.5, translucency: 0.35, rim: 1.0, ambient: 0.3, tint: [1.0, 0.72, 0.55] };
  // the street palms' bark: fibrous grey-brown with fine rings instead of the atlas's leaf-base lattice (palm.js),
  // before the lit-foliage pass wraps the same material
  const litFoliage = () => { canaryBark(scene, vegUV('barkPalm'), OPEN ? { frond: vegUV('frond'), frondTint: [0.8, 0.86, 0.9] } : {}); applyFoliageLightingTo(scene, FOLIAGE_OPTS, isFoliage); };
  litFoliage();
  if (roadside) { console.info('[miami] roadside', roadside.stats); engine.addSystem({ lateUpdate: (dt) => roadside.update(camera, atmo.darkness, game.held ? 0 : dt || 1 / 60) }, 'roadside'); } // (the wind holds still for captures)
  // below the horizon the moon is the caster: its shadows are faint, so trees, buildings and street furniture stop
  // casting (the car, the props and the palms by the beach still do); re-applied every 60 frames (tiles stream in)
  const caster = { low: null, t: 0 }; // t: frames since the last full pass
  const casterRe = /^(veg-|buildings|building-|context-blocks|street-furniture|parked-cars|deco-trim|sidewalks)/;
  const syncCasters = (force) => {
    const low = atmo.sunDir.y < 0;
    if (!force && low === caster.low) return;
    caster.low = low;
    let changed = false;
    scene.traverse((o) => {
      if (!(o.isMesh || o.isInstancedMesh || o.isBatchedMesh) || !casterRe.test(o.name)) return;
      if (o.userData.cast0 === undefined) o.userData.cast0 = o.castShadow;
      const v = low ? false : o.userData.cast0;
      if (o.castShadow !== v) { o.castShadow = v; changed = true; }
    });
    if (changed && atmo.shadowCache) atmo.shadowCache.invalidate('caster'); // static casters the cache holds
    if (force) litFoliage();
  };
  // water refraction (the scene copy costs ~0.6-1 ms whenever the sea draws) only near the beach, with hysteresis; the
  // warm-up draws the other state too (its pond and bay programs linked in play the first time the car crossed the line)
  const warm = [];
  if (game.postfx && S.postfx.gbuffer && plugin.beachRows) {
    warm.push(() => { const on = world.waterRefraction; world.setWaterRefraction(!on); return () => world.setWaterRefraction(on); });
    const near = (p) => { const rows = plugin.beachRows, z0 = rows[0].z, st = plugin.beachStep || 2; const R = rows[Math.max(0, Math.min(rows.length - 1, Math.round((p.z - z0) / st)))]; return R ? Math.abs(p.x - (R.x1 - 22)) : 1e9; };
    plugin.refractionAt = (p) => world.setWaterRefraction(near(p) < 240); // the bench poses use it too
    plugin.refractionAt(camera.position);
    engine.addSystem({ lateUpdate() { const d = near(camera.position), on = world.waterRefraction; if (on && d > 260) world.setWaterRefraction(false); else if (!on && d < 220) world.setWaterRefraction(true); } }, 'refraction-range');
  }
  return {
    plugin, ramps, sky, roadside, nearPalms, memTrim, caster, warm,
    beforeRender() { if (caster.low === null || ++caster.t >= 60) { caster.t = 0; syncCasters(true); } else syncCasters(false); },
    info: () => `props ${game.loose ? game.loose.bodies.length : 0} · neon ${plugin.stats.signs} signs`,
  };
}

/** The hero car (car.js) on the model loaded with the world; desktop: its live reflection probe. */
export function createHero(game) {
  const { world, scene, S, desk, dress: D } = game;
  const car = new HeroCar({ game, model, lod: S.car.lod, effects: S.effects.particles });
  if (desk) {
    car.enableProbe(scene, 128);
    // the bay / ponds sample the main view's scene copy (refraction): not drawn into the probe; nor the near plants
    const hide = car.probe.hide;
    if (world.waterfront && world.waterfront.water) hide.push(world.waterfront.water.mesh);
    if (world._ponds) hide.push(world._ponds);
    if (D.nearPalms) hide.push(D.nearPalms.group);
    if (D.roadside) hide.push(D.roadside.group);
  }
  if (D.sky) car.sceneEnvWhen = () => D.sky.active; // phones: the paint reflects the graded dome (desktop: the live probe)
  return car;
}

/** Props: cones down Ocean Drive, café sets by the neon, bins, the beach stack past the ramp's landing, the beach's own. */
export function miamiProps({ world, physics, desk, dress: D }) {
  const spawn = world.getSpawn(), sx = -Math.sin(spawn.headingRad), sz = -Math.cos(spawn.headingRad);
  const spots = [];
  const P0 = spawn.position, rx = -sz, rz = sx; // right of the spawn heading
  for (let i = 0; i < 9; i++) spots.push({ type: 'cone', x: P0.x + sx * (45 + i * 5) + rx * (i % 2 ? 1.3 : -1.3), z: P0.z + sz * (45 + i * 5) + rz * (i % 2 ? 1.3 : -1.3) });
  let cafes = 0;
  for (const s of plugin.signs) {
    if (s.kind !== 'h' || cafes >= (desk ? 18 : 8)) continue;
    if ((s.x - P0.x) ** 2 + (s.z - P0.z) ** 2 > 600 * 600) continue;
    const nx = Math.sin(s.yaw), nz = Math.cos(s.yaw), ux = Math.cos(s.yaw), uz = -Math.sin(s.yaw);
    const cx = s.x + nx * 3.2, cz = s.z + nz * 3.2;
    if (physics.queryStatic(cx, cz, 1.2, []).some((b) => b.maxY > physics.getGroundHeight(cx, cz, 50) + 0.4)) continue;
    spots.push({ type: 'table', x: cx, z: cz });
    spots.push({ type: 'chair', x: cx + ux * 0.8, z: cz + uz * 0.8, yaw: s.yaw + Math.PI / 2 });
    spots.push({ type: 'chair', x: cx - ux * 0.8, z: cz - uz * 0.8, yaw: s.yaw - Math.PI / 2 });
    spots.push({ type: 'chair', x: cx + nx * 0.85, z: cz + nz * 0.85, yaw: s.yaw });
    if (cafes % 2 === 0) spots.push({ type: 'bin', x: cx + ux * 2.6, z: cz + uz * 2.6 });
    cafes++;
  }
  if (D.ramps.length) {
    const r = D.ramps[0];
    // a stack of cardboard boxes past the landing and crates beside it
    const bx = r.x + 1.5, bz = r.z - r.len - 58; // just past where a 100 km/h jump lands
    for (let lx = 0; lx < 3; lx++) for (let ly = 0; ly < 4; ly++) for (let lz = 0; lz < 2; lz++) {
      spots.push({ type: 'box', x: bx + (lx - 1) * 0.58, y: (r.y ?? 0) + ly * 0.49, z: bz + (lz - 0.5) * 0.58 });
    }
    for (let k = 0; k < 4; k++) spots.push({ type: 'crate', x: bx + 3 + (k % 2) * 0.75, y: (r.y ?? 0) + Math.floor(k / 2) * 0.73, z: bz + 2 });
    for (let k = 0; k < 6; k++) spots.push({ type: 'cone', x: r.x - 2.6 + (k % 2) * 5.2, z: r.z + 2 + Math.floor(k / 2) * 4 });
  }
  for (const b of plugin.beachProps || []) spots.push(b);
  return spots;
}

/** The car's sound (audio.js CarAudio): engine, tyres, road, wind, and the surf louder near the beach. */
export function miamiSound() {
  const audio = new CarAudio({ volume: 0.7 });
  const s = { rpm: 750, load: 0, speed: 0, slip: 0, grounded: true, surface: 'asphalt', beach: 0 }, heroGain = audio.engine.gain;
  return {
    bus: audio.bus, thump: (k) => audio.thump(k), knock: (k) => audio.knock(k), backfire: () => audio.backfire(), toggleMute: () => audio.toggleMute(),
    update(dt, car) {
      const vc = car.vc;
      audio.engine.gain = car.motor ? 0 : heroGain; // a fleet car (city-car.js) has its own engine voice on this bus
      s.rpm = car.gearbox.rpm; s.load = car.gearbox.load; s.speed = vc.speed; s.slip = vc.wheelSlip;
      s.grounded = vc.grounded; s.surface = vc.wheels[2].tag || 'asphalt';
      s.beach = plugin.beachRows ? beachProximity(car.root.position) : 0;
      audio.update(dt, s);
    },
  };
}

function beachProximity(p) {
  const rows = plugin.beachRows, step = plugin.beachStep || 2, z0 = rows[0].z;
  const R = rows[Math.max(0, Math.min(rows.length - 1, Math.round((p.z - z0) / step)))];
  if (!R) return 0;
  const shore = R.x1 - 22;
  return Math.max(0, 1 - Math.abs(p.x - shore) / 160) * (Math.abs(R.z - p.z) < 60 ? 1 : 0.4);
}

/** R on (or near) the Dune Road: back on it at the same point, the way the car pointed; null elsewhere (the kit's nearest street). */
export function duneReset({ player }) {
  const R = plugin.duneRoad, p = player.root.position;
  if (!R || !(R.surfaceAt(p.x, p.z) !== null || (Math.abs(p.x - R.xAt(p.z)) < 25 && p.z > R.z0 && p.z < R.z1))) return null;
  const st = R.start(p.z - R.zCrest), fx = -Math.sin(player.vc.heading), fz = -Math.cos(player.vc.heading);
  if (fx * st.dir[0] + fz * st.dir[1] < 0) { const sb = R.start(p.z - R.zCrest, -1.7); return { x: sb.x, z: sb.z, h: sb.heading + Math.PI }; }
  return { x: st.x, z: st.z, h: st.heading };
}
/** 'Dune Road' while on it (it is not in the map data). */
export const duneName = (x, z) => (plugin.duneRoad && plugin.duneRoad.surfaceAt(x, z) ? 'Dune Road' : null);
