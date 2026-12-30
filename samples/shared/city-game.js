// The city drive kit: everything the city demos do the same way, so a city is a settings object plus its own look
// modules. startCity(city) makes the GameShell (loading bar, start card, pause card with volume, assist, the car
// choice and the quality tiers), resolves the quality tiers (the city's overrides), builds the Engine, the MapWorld
// from the baked map (traffic, streaming and clustered lamps from the tier), PostFX (the city's grade), the player's
// car (city-car.js: one seam for every kind of car), input (keyboard, gamepad, touch), the chase camera, the car
// sounds, the loose props (cones, drums, barriers, the city's own), the edge wall, the street names and R back on the
// nearest street, the full map on M (city-map.js, from the HUD's corner map; a MAP button on touch screens), the extra
// clustered lights (city-lights.js), the bench harness (window.__sample: the city's poses,
// the world held still for captures, live frames as played) and the page contract. See ENGINE.md "A city" for how to
// add a city.
//
//   import { startCity } from '../shared/city-game.js';
//   startCity({ name: 'my-city', map: { url }, world: (game) => ({ atmosphere, spawn, buildings, ... }), ... });
//
// The settings (every one optional unless marked):
//   name*            page name: bench name, saved settings key, log tag (`tag`, default name)
//   shell*           { title, subtitle, controls, touchHelp, loading }: the GameShell's cards and the first loading label
//   theme()          the HUD palette as the engine theme (before the shell, so its cards use it)
//   quality          { storageKey, overrides: { desktop, mobile }, adjust?(choice) }: resolveQuality's; `world.streamSpawn` is the
//                    streaming spawn radius, `world.heightReach` its height reach, `world.buildingTile` / `buildingCell`
//                    the building tiles' / detail cells' size (m, MapWorld buildings.tileSize / cellSize),
//                    `world.windowShadows` / `world.looseShadows` false: no shadow from the window units / the loose
//                    props, `world.farCull` MapWorld's; a city adds its own groups (S.nyc, S.car, ...)
//   engine           Engine options over the kit's ({ far, fov })
//   textures(game)   TextureSets.configure options (the city's texture folder)
//   map*             { url, prepare?(json, flag) }: the baked city.json; prepare: fetched first and changed before MapWorld
//                    `area` ({} or phoneArea's sizes: { reach, crowd, small }): phones download and build only the
//                    regions round the car, and a drive on loads the next (travel/area.js; ?phone: any device as one).
//                    It needs the world's spawn as { at: { x, z, heading } } (bake frame)
//   travel           a city whose map has `starts`: destinations on the full map, a route on the corner map, "Start
//                    here" ({ title, names }: travel/travel.js), and ?start=<id or name-with-dashes>, ?to=<the same>
//   landmarks        folder URL of hand-built landmarks (city-landmarks.js, imported only then; ?nolandmarks: none):
//                    the map records they replace are claimed in prepare, the models placed after the world loaded
//   time             the city's own hour (hours or a preset name). The player picks another on the start and pause
//                    cards ("Time of day": the city's own, Morning, Noon, Golden hour, Dusk, Night; saved, TIME_CHOICES);
//                    ?time= (or ?t=: hours or a preset name) wins over the saved one. Everything that depends on the hour
//                    follows it in play: lamps (the desktop tier's clustered lights after dark: a tier without them by day
//                    switches its lamps with the hour, world.setLightMode), windows, signs, headlights, traffic lamps,
//                    the moon's shadow schedule, exposure and grade; both sides are compiled under the loading bar
//   headlights       optional player beam settings (city-car.js). Both spot and cluster use slope (down/forward)
//                    and inner/outer half angles in radians. Spot takes intensity and decay, cluster takes rgb
//                    intensities and near (metres of fade-in from the lamp). Optional rear overrides the red
//                    cluster spots' aim, half angles, running and braking gains, setback and reach.
//   clock(flag)      true: the clock runs by default (a setting of its own; Atlanta). "Clock running" on the
//                    pause card (saved, default still): a day in about 24 minutes, slower round sunrise and sunset, the
//                    hour small on the corner map; ?clock=<minutes a day> (0: still) wins over the setting
//   signs            folder URL of the city's sign atlas (tools/sign-atlas.mjs; world/Signs.js, ?nosigns: none): its
//                    brands on the facade kit's shop fronts, its places' names on their towers (game.signs; the city's
//                    dress adds LED screens or its own boards)
//   world*(game)     MapWorld look options (atmosphere, spawn, buildings, props, vegetation, water, plugins, pbrSize,
//                    filler, verge: Verge.js's ground beside the roads, ?noverge: not; ground: Ground.js's sidewalks, lawns
//                    and car parks, ?noground: not; edges: Edges.js's options on a map with an outline, its designed
//                    ends, ?noedges: none; streaming: MapWorld streaming options over the tier's radii, e.g. far,
//                    the far city's boxes, ?nofar: none, nor the far cars of traffic(game)'s far); may be async. The
//                    kit sets data, terrain, physics, traffic, streaming and lights. ?map=<url> (the dev server only):
//                    the city on another baked map, a trial bake
//   traffic(game)    traffic options over the kit's (mix; the density, area and far cars per tier are the city's
//                    CITY_TRAFFIC in fleet.js; a tier's world.traffic: a count, or { freeway, street } cars per lane-km)
//   roadside         false (or ?noroadside): no freeway kit (world/Roadside.js: barriers, rails, gantries, lights, gore barrels along the
//                    map's freeways; loaded beside the map, phones without its near level and with fewer small pieces;
//                    the world's own `roadside` object adds Roadside options, e.g. Atlanta `{ dressed: true }`);
//                    a city whose world sets roads.cut also loads the retaining-wall kit (world/WallKit.js, ?nowalls: not)
//                    the four cities dress their streets with the street kit on the desktop tier, each by its own look
//                    (STREET_KIT, world/StreetKit.js LOOKS; ?nostreetkit: the engine's procedural furniture, as on phones)
//   models(game)     the Blender cars to load (vehicle types, samples/public/vehicles/<type>/): before the world and the
//                    cars, so the traffic `mix` and `cars` can name them
//   people           { place, streets, placeAt? }: the pedestrians (city-people.js; none without it); ?nopeople, ?people=<n>
//   lightSlots       CityLights slots the city sets itself (city-lights.js); lights: CityLights.attach options
//   load(game)       before the loading bar: add assets / load systems to game.engine
//   postfx(game)     PostFX look options (grade, look, lut, ao, bloom, autoExposure, taa)
//   shadows          { nearEvery: n, betweenFar }: the near shadow map every n-th frame while the sun is down;
//                    betweenFar: on the frames the far map skips (Atmosphere farInterval 2)
//   start(game)      the car's start { x, z, h }; default the map's spawn
//   dress(game)      the city's look after the world loaded (async). Returns { update(dt), beforeRender(), info(),
//                    memTrim } or nothing; the kit keeps it as game.dress and sweeps memTrim (createMemoryTrim) once
//                    the car and props exist, before the warm-up (their CPU arrays go after their upload)
//   clearLoad        true: the load's garbage collected before the start card on the desktop tier (a city whose load
//                    leaves gigabytes: else V8 does it in play, a quarter of a second in one frame)
//   cars*            car defs (city-car.js), or ({ desk, Q, S, params }) => defs (a tier's own list); the first the
//                    default; with more than one the kit's car cards choose (start and pause card, a saved setting)
//   car              the default car id
//   input            { actions, touch, assist (default true) }: VehicleInput's (DRIVE_ACTIONS / DRIVE_TOUCH by default)
//   onInput(game)    per frame after input: the city's own keys
//   rig              { options, tune(rig), frameCar(rig, player) }: ChaseRig setup and framing on a car change
//   hud*(game)       the HUD: { update(dt, game), flash, minimap? (cityMinimap: the full map on M draws from it) }; the
//                    frame rate is for developers, shown only with ?profile
//   sound(game)      the car sound: { bus, update(dt, car) }; default driveSound (EngineAudio per engine car, road,
//                    wind and squeal loops, impacts)
//   props(game)      LooseProps spots; propTypes: their types; roadWorks: a road name: road works in its parking
//                    lane ahead of the start
//   life             building sites, road works, sirens, markets ...: the city's mix (its life.js; street-life.js; game.life);
//                    ?nolife: none, ?life=<seed>: other places
//   streets          { keep(road, style), name(x, z), reset(game), decks }: which roads name the HUD and take R.
//                    decks keeps the car and the street name on the current level at a grade separation.
//   trimMemory       MapWorld.trimMemory options, applied after placing signs
//   messages         { reset, edge }: the flash after R; with `edge` the map's edge is a wall and this the warning
//   bench*(game)     { poses, after(cam), quiet(), live: { begin(atmoF), frame(dt), end(reshow) }, settings }
//   ready(game)      after the page is ready (window.__<city> for the console)
// game: everything above made (engine, scene, camera, renderer, world, physics, atmo, postfx, lights, player, start,
// placeCar, hideCar, setCar, input, rig, hud, sound, audio, sfx, loose, shell, harness, dress, Q, S, desk, lookName,
// params, flag, held, street).
import { Vector3 } from 'three';
import { Engine, createBenchHarness, readBenchParams, resolveQuality, defineTier, loadJob, lateJob, loadJobsSettled, clearGarbage } from '@vibe/engine/core';
import { DEFAULT_SUN, PostFX, TextureSets, TextureCompress, compressTextures } from '@vibe/engine/render';
import { VehicleInput, VEHICLE_ACTIONS, CAR_TOUCH_LAYOUT, PAD_BUTTONS as B } from '@vibe/engine/input';
import { ChaseRig } from '@vibe/engine/camera';
import { GameShell, injectStyle, UIDom } from '@vibe/engine/ui';
import { AudioBus, SoundBank, NoiseVoice } from '@vibe/engine/audio';
import { MapWorld, roadStyle, isFreeway, LooseProps, LOOSE_TYPES, roadworks, loadRoadsideKit, loadWallKit, loadBuildingKit, loadStreetKit, loadSigns, Signs } from '@vibe/engine/world';
import { CityLights } from './city-lights.js';
import { createPlayerCar, loadCarModels, heroLoad } from './city-car.js';
import { CITY_TRAFFIC } from './fleet.js';
import { peopleKit, cityPeople } from './city-people.js';
import { cityMap } from './city-map.js';
import { retryDownloads } from './retry.js';
import { fetchCityData } from './city-data.js';
import { phoneArea, areaDrive, openArea, AREA_STREAMING } from './travel/area.js';
import { travelControls } from './travel/travel.js';
import { findPlace } from './travel/routes.js';
import { FOCUS } from './cities.js';
import { cityLife } from './street-life.js';

// keyboard (W S / arrows, A D, Space or X handbrake, R back on the street, B look back), gamepad (RT / LT,
// left stick, B / right-stick click handbrake, X reset) and touch: the engine's driving actions without the
// flight ones (a ground car) and without the camera switch (one chase view; the owner found it caused trouble).
// Touch is the engine's road car layout, clear of the notch and the home indicator (safeArea)
const { throttle, brake, steer, lookBack, reset } = VEHICLE_ACTIONS;
export const DRIVE_ACTIONS = { throttle, brake, steer, lookBack, reset, handbrake: { type: 'button', bindings: ['Space', 'KeyX', { padButton: B.B }, { padButton: B.RS }, { virtual: 'hb' }] } };
export const DRIVE_TOUCH = CAR_TOUCH_LAYOUT;

/** The default car sound: the engine's sound kit on a 'safe' master; each engine car brings its own EngineAudio. */
export function driveSound(game, { bus = new AudioBus({ master: 'safe', volume: 0.7 }), surfaces = false } = {}) {
  bus.setBusVolume('engine', surfaces ? 0.61 : 0.5);
  const sfx = game.sfx = new SoundBank(bus, { listener: game.camera });
  const roar = sfx.loop('road.roar', { gain: 0 }), wind = sfx.loop('wind.rush', { gain: 0 }), squeal = sfx.loop('tyre.squeal', { gain: 0 });
  let grit, ground, travel = 0;
  if (surfaces) bus.onStart(ctx => {
    const out = bus.bus('effects');
    grit = new NoiseVoice(ctx, { type: 'pink', seconds: 2.83, out, filters: [
      { type: 'bandpass', frequency: 1750, Q: 0.69 }, { type: 'lowpass', frequency: 4600 },
    ] });
    ground = new NoiseVoice(ctx, { type: 'brown', seconds: 3.61, out, filters: [
      { type: 'highpass', frequency: 40 }, { type: 'lowpass', frequency: 185, Q: 1.1 },
    ] });
  });
  return {
    bus,
    update(dt, car) { // roar and wind by speed, squeal by wheel slip
      const c = car.vc, v = c.speed, w = Math.min(v / 55, 1), slide = Math.min(Math.max((c.wheelSlip - 0.15) * 1.4, 0), 1) * Math.min(v / 6, 1);
      // Cross-fade by the fraction of wheels on a soft surface. The pitch
      // and texture follow wheel speed, while wind follows actual motion.
      let soft = 0, gravel = 0;
      if (grit && bus.live) {
        for (const tyre of c.wheels || []) {
          if (!tyre.contact) continue;
          if (tyre.tag === 'grass' || tyre.tag === 'ground') soft += 0.25;
          if (tyre.tag === 'ground') gravel += 0.25;
        }
        const speed = Math.min(1, (Math.abs(c.wheelSpeed) + v) / 36);
        travel = (travel + v * dt) % 1000;
        const uneven = 1 + 0.22 * Math.sin(travel * 3.18) + 0.13 * Math.cos(travel * 1.76);
        const roll = c.grounded ? (0.16 + 0.17 * slide) * soft * speed * uneven : 0;
        ground.set('gain', 0.69 * roll); ground.set('rate', 0.64 + 0.39 * speed);
        grit.set('gain', (1.65 + 1.1 * gravel) * roll); grit.set('rate', 0.58 + 0.71 * speed);
      }
      roar.setGain(c.grounded ? 0.22 * Math.min(v / 30, 1) * (1 - 0.72 * soft) : 0).setRate(0.8 + 0.6 * Math.min(v / 50, 1));
      wind.setGain((surfaces ? 0.23 : 0.3) * w * w).setRate(0.9 + 0.3 * w);
      squeal.setGain(c.grounded ? 0.22 * slide * (1 - soft) : 0).setRate(0.96 + 0.08 * slide);
      sfx.update(dt);
    },
  };
}

// The city demos' detail on the desktop tier (core/Quality.js defineTier, under each city's own overrides; the starters
// keep the plain tier), which the standard 30 frames a second makes room for: how far the near levels reach (MapWorld
// `reach`: furniture, signs, parked cars, trees, the freeway kit; Miami's building rings and palms), the buildings' near
// level (its distance, the floors with real openings), sharper near shadows over a longer reach, finer ambient
// occlusion applied before the TAA resolve (taa.ao: it accumulates with the colour instead of following the jitter),
// sharper textures at grazing angles, the micro detail within a few metres (MapWorld `micro`: sand and bug holes, lawn
// blades, bark, grain; ?micro=0 leaves it out, ?micro=1 adds it on the phone tier)
const CITY_DESKTOP = {
  world: { reach: 2, buildingLod: 600, detailFloors: 12, micro: true },
  shadows: { nearMapSize: 4096, cache: true }, // cache: the near map's static casters (not on phones: ENGINE.md)
  postfx: { ao: { samples: 10, maxPixels: 0.6e6 }, taa: { ao: true } },
  textures: { anisotropy: 16 },
};
// The kit's own graphics options (core/Graphics.js: patches over a city's settings; both need a reload) and what Ultra adds
// besides the levels: motion blur at speed in every city, two streets of cars at the near level
const far = (o, k) => Object.fromEntries(Object.entries(o || {}).map(([n, v]) => [n, typeof v === 'number' ? Math.round(v * k) : v]));
const CITY_OPTIONS = {
  viewDistance: {
    medium: ({ world: w }) => ({ world: { reach: 1.2, buildingLod: Math.round(w.buildingLod * 0.65), detailFloors: 8, streamRadius: Math.round(w.streamRadius * 0.8), farCull: far(w.farCull, 0.75) } }),
    ultra: ({ world: w }) => ({ world: { reach: w.reach * 1.5, buildingLod: Math.round(w.buildingLod * 1.5), detailFloors: 20, streamRadius: Math.round(w.streamRadius * 1.25), farCull: far(w.farCull, 1.6),
      ...(w.trafficHd && { trafficHd: { count: Math.round(w.trafficHd.count * 1.6), radius: Math.round(w.trafficHd.radius * 1.4), tris: Math.round(w.trafficHd.tris * 1.6),
        midCount: Math.round(w.trafficHd.midCount * 1.5), midRadius: Math.round(w.trafficHd.midRadius * 1.4), midTris: Math.round(w.trafficHd.midTris * 1.5) } }) } }),
  },
  traffic: { label: 'Traffic and people', low: { world: { crowd: 0.35 } }, medium: { world: { crowd: 0.65 } }, ultra: { world: { crowd: 1.35 } } },
};
const CITY_ULTRA = { postfx: { motionBlur: { strength: 0.5, samples: 12, maxBlur: 24 } } };
// where the car was when the player asked for a reload (the Graphics card): the page comes back there, once, if it does so soon
const PLACE = 'vibe.place:';
function placeBefore(name) {
  try {
    const p = JSON.parse(sessionStorage.getItem(PLACE + name) || 'null'); sessionStorage.removeItem(PLACE + name);
    return p && Date.now() - p.at < 180000 && [p.x, p.z, p.h, p.y, p.hours].every(Number.isFinite) ? p : null;
  } catch { return null; }
}
/** Invert Atmosphere.sunPosition. The city default can itself be an engine preset (Miami). */
export function solarHours(model) {
  const { rise, set, maxElevation, nightRate, nightDepth } = { ...DEFAULT_SUN, ...model };
  const arc = (deg) => (set - rise) * Math.asin(Math.min(1, deg / maxElevation)) / Math.PI;
  const after = (deg) => set + Math.min(deg, nightDepth) / nightRate;
  return { morning: rise + arc(25), noon: (rise + set) / 2, golden: set - arc(4), dusk: after(4), night: after(30) };
}
export const TIME_CHOICES = [['city', "The city's own"], ['morning', 'Morning'], ['noon', 'Noon'], ['golden', 'Golden hour'], ['dusk', 'Dusk'], ['night', 'Night']];
// the street furniture kit (world/StreetKit.js) on the desktop tier, by page: the city whose rules and paint dress its
// streets (?nostreetkit: the engine's procedural pieces, as phones draw them)
const STREET_KIT = { 'atlanta-drive': 'atlanta', 'nyc-night': 'new-york', 'chicago-drive': 'chicago', 'miami-drive': 'miami' };

/** Start a city demo (module top level). Returns the game object, filled in as the page boots. */
export function startCity(city) {
  if (import.meta.env.DEV) {
    const params = new URLSearchParams(location.search);
    if (params.has('drive') || params.has('drives')) {
      return import('./drives/index.js').then(({ preview }) => launchCity(preview(city)));
    }
  }
  return launchCity(city);
}

function launchCity(city) {
  retryDownloads(); // (a busy server or a dropped connection: asked again)
  const params = new URLSearchParams(location.search);
  const flag = (k) => params.has(k) && params.get(k) !== '0';
  // ?map=<url> (the dev server only): the city on another baked map, a trial bake (its settings and look as they are)
  if (import.meta.env.DEV && params.get('map')) city.map = { ...city.map, url: params.get('map') };
  defineTier('desktop', CITY_DESKTOP);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, own = city.quality?.overrides || {};
  const Q = resolveQuality({ storageKey: city.quality?.storageKey, options: { ...CITY_OPTIONS, ...city.quality?.options },
    overrides: { ...own, ultra: { ...own.ultra, postfx: { ...(calm ? {} : CITY_ULTRA.postfx), ...own.ultra?.postfx } } } });
  city.quality?.adjust?.(Q);
  const area = city.map.area ? phoneArea(Q, { sizes: city.map.area, overrides: city.quality?.overrides, saved: history.state?.[city.name], phone: params.has('phone') }) : null;
  const S = Q.settings, desk = Q.tier === 'desktop';
  if (!desk && Q.graphics.tier !== 'mobile') { Q.graphics.rebuild('low'); Q.preset = 'low'; } // (a phone after a crash: adjust / phoneArea took the lighter tier)
  if (area) Q.graphics.remove('resolution', 'shadows'); // a phone's area counts on the memory of its own sizes
  const storageKey = import.meta.env.DEV && city.roadTrips ? city.name + '.trips' : city.name;
  const back = !area && !params.has('bench') ? placeBefore(storageKey) : null; // (an area may not hold the place: it has its own way back)
  // the city's traffic on this tier (fleet.js): cars per lane-km of freeway and street, the area, the far cars
  const CT = (CITY_TRAFFIC[city.name] || {})[Q.tier];
  if (CT) S.world.traffic = CT.density;
  if (S.world.crowd) { const t = S.world.traffic, k = S.world.crowd; S.world.traffic = typeof t === 'number' ? Math.round(t * k) : { ...t, freeway: t.freeway * k, street: t.street * k }; }
  // A/B knobs: ?cascades=1..4, ?shadowkernel=fast|pcf|pcss, ?shadownear=<m> (near cascade half size), ?traffic=<cars>
  if (params.has('cascades')) S.shadows.cascades = +params.get('cascades') || 1;
  if (params.has('shadowkernel')) S.shadows.kernel = params.get('shadowkernel');
  if (params.has('shadownear')) S.shadows.near = +params.get('shadownear');
  // ?set=group.key:value,...: any tier setting (number, true / false or text), e.g. ?set=world.reach:1.2,shadows.nearMapSize:2048
  for (const kv of (params.get('set') || '').split(',').filter(Boolean)) {
    const [path, v] = kv.split(':'), keys = path.split('.'), last = keys.pop();
    let o = S; for (const k of keys) o = o[k] = o[k] || {};
    o[last] = v === 'true' ? true : v === 'false' ? false : Number.isFinite(+v) ? +v : v;
  }
  // Middle cascades can cover the next block. Tighten the near map for sharper car and
  // street-level shadows (2.9, 2.2 or 1.8 cm per texel on the city's 4096 map).
  if (desk && S.shadows.near == null) {
    S.shadows.near = S.shadows.cascades >= 4 ? 36 : S.shadows.cascades === 3 ? 45 : 60;
  }
  // ?traffic=<cars>: a fixed fleet of that many in place of the density (?set=world.traffic.street:2 changes one)
  if (params.has('traffic')) S.world.traffic = Math.max(0, +params.get('traffic') || 0);
  // the desktop tier of a city without clustered lamps by day (unless ?set= says) makes them anyway and switches its
  // lamps with the hour (lampSwitch: the pool by day, the cluster after dark; boot's lamps())
  const lampSwitch = desk && !S.lights.clustered && !/lights\.clustered/.test(params.get('set') || '');
  if (lampSwitch) S.lights.clustered = true;
  if (city.theme) city.theme();
  const clockKey = city.clock && city.clock(flag) ? 'runningClock' : 'clock'; // a clock running by default: a setting of its own
  const cars = typeof city.cars === 'function' ? city.cars({ desk, Q, S, params }) : city.cars, assist = !city.input || city.input.assist !== false;
  const shell = new GameShell({
    landscape: true, soundNote: 'This game has sound',
    ...(!FOCUS && { back: { href: `${import.meta.env.BASE_URL}#cities`, label: 'Change city' } }), // unless one city is in focus (cities.js)
    ...city.shell, quality: Q, storageKey,
    onReload: (g) => { // the Graphics card's reload: back at the same place
      const { player, world } = game, p = player && player.vc.position;
      try { if (p) sessionStorage.setItem(PLACE + storageKey, JSON.stringify({ at: Date.now(), x: p.x + world.offset.x, z: p.z + world.offset.z, y: p.y, h: player.vc.heading, hours: world.atmo.hours })); } catch { /* the start again */ }
      g.reload();
    },
    ...(city.shell.controls && { controls: [...city.shell.controls, ['M', 'Map']] }),
    defaults: { ...(assist ? { assist: true } : {}), ...(cars.length > 1 ? { car: city.car || cars[0].id } : {}), time: 'city', [clockKey]: clockKey === 'runningClock' },
  });
  // the hour: ?time= (or ?t=) wins over the saved "Time of day" (a bench page reads the link only; boot's hourOf)
  const T = params.get('time') ?? params.get('t'), bench = params.has('bench');
  // the clock: ?clock=<minutes a day> wins over the setting (never on a bench page without it)
  const clock = { running: params.has('clock') ? +params.get('clock') > 0 : !bench && !!shell.settings.get(clockKey), dayMinutes: +params.get('clock') || 24, key: clockKey };
  const game = {
    city, params, flag, Q, S, shell, assist, desk, cars, held: false, street: ['', ''], lampSwitch, lampsClustered: lampSwitch, clock,
    back, time: T ?? (bench ? null : back && clock.running ? String(back.hours) : shell.settings.get('time')), // a TIME_CHOICES value, hours, or a preset name (null: the city's own)
    lookName: params.get('look') === 'low' ? 'low' : 'open', // the demos' looks: 'open' (default) or ?look=low
  };
  if (area) game.area = areaDrive(game, { key: city.name, area, retry: area.retry });
  const tag = `[${city.tag || city.name}]`;
  boot(game, tag).catch((err) => { console.error(`${tag} boot failed`, err); shell.error(`Failed to start: ${err.message}`); });
  return game;
}

// the car cards: a row in the shell's start card (its side column, above Play) and at the top of its pause card, bound to the saved
// setting `car`: a click sets it, and both rows follow it
const CARDS_CSS = `
.city-cars{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:18px 0 0;text-align:left}
.city-cars:has(>.city-car:nth-child(4)){grid-template-columns:repeat(2,minmax(0,1fr))}
.city-car{padding:10px 10px 9px;border-radius:12px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.05);
  color:var(--ui-text);font:inherit;cursor:pointer;text-align:left;display:flex;flex-direction:column;justify-content:flex-start}
.city-car b{display:block;font-size:13px;font-weight:600;letter-spacing:.03em;color:#fff}
.city-car span{display:block;margin-top:4px;font-size:11px;line-height:1.35;font-weight:300;color:var(--ui-mute)}
.city-car[aria-checked="true"]{border-color:rgba(var(--ui-accent-rgb),.95);background:rgba(var(--ui-accent-rgb),.2)}
.ui-shell-rows .city-cars{margin:4px 0 12px}
@media (orientation:landscape) and (max-height:500px){
  .city-cars{margin:4px 0 8px}
  .ui-shell-rows .city-car{min-height:44px;justify-content:center}
  .ui-shell-rows .city-car span{display:none}
}
@media (orientation:landscape) and (max-height:500px) and (max-width:760px), (max-height:356px){
  .city-cars{grid-template-columns:repeat(2,minmax(0,1fr))}
  .city-car{min-height:44px;justify-content:center}
  .city-car span{display:none}
}
`;
function carCards(shell, cars) {
  injectStyle('city-cars', CARDS_CSS);
  const { el } = UIDom;
  for (const [parent, before] of [[shell.startSide(), shell.startSide().firstChild], [shell.rows, shell.rows.firstChild]]) {
    const box = el('div', 'city-cars'); // (the start card's side column: its right column held sideways)
    box.setAttribute('role', 'radiogroup'); box.setAttribute('aria-label', 'Car');
    for (const c of cars) {
      const b = el('button', 'city-car', box);
      b.type = 'button'; b.setAttribute('role', 'radio'); b.dataset.car = c.id;
      el('b', '', b, c.name); el('span', '', b, c.blurb || '');
      b.addEventListener('click', () => shell.settings.set('car', c.id));
    }
    parent.insertBefore(box, before);
    shell.settings.on('car', (id) => { for (const b of box.children) b.setAttribute('aria-checked', String(b.dataset.car === id)); });
  }
}

const nextFrame = () => new Promise((r) => setTimeout(r, 0));
const _cam = new Vector3();

async function boot(game, tag) {
  const { city, params, flag, S, shell, assist } = game;
  const carDef = (id) => game.cars.find((c) => c.id === id) || game.cars.find((c) => c.id === city.car) || game.cars[0];
  const t0 = performance.now();
  shell.setProgress(0, game.area?.resume ? 'Loading the next area…' : city.shell.loading || 'Loading…');
  const engine = game.engine = new Engine({
    container: document.getElementById('app'), fixedHz: 120, maxSubsteps: 4, renderer: { antialias: flag('nofx') },
    // ?profile=<s>: the profiler's table in the console after s seconds (any ?profile: the HUD's frame rate)
    profile: params.get('profile') ? +params.get('profile') : false, ...city.engine, ...S.engine, // the tier's 30 cap; ?fps=0|30 (measuring only): GameShell
  });
  const { scene, camera, renderer } = Object.assign(game, { scene: engine.scene, camera: engine.camera, renderer: engine.renderer });
  if (city.textures) TextureSets.configure(city.textures(game));
  // ?synth=0|1|all: the layers with no photo set (all: every layer, no photo set fetched) drawn on the GPU at load or
  // painted in JS (render/MaterialSynth.js), for an A/B
  if (params.has('synth')) TextureSets.configure({ synth: params.get('synth') === 'all' ? 'all' : flag('synth') });
  // desktop: the tier's anisotropy (CITY_DESKTOP above); mobile keeps the GPU's
  if (game.desk) TextureSets.configure({ maxAnisotropy: S.textures.anisotropy });
  // the textures painted at load into GPU blocks before the first frame (?set=textures.compress:false for the A/B; 'etc' or
  // 'bc' forces a family where exposed)
  const cz = S.textures.compress;
  TextureCompress.configure({ enabled: !!cz, family: cz === 'etc' || cz === 'bc' ? cz : 'auto', early: S.textures.compressEarly !== false, worker: game.desk && !params.has('noencoder') });
  game.sound = city.sound ? city.sound(game) : driveSound(game);
  game.audio = game.sound.bus;
  game.lights = S.lights.clustered ? new CityLights({ slots: city.lightSlots || 0 }) : null;

  // ---------------------------------------------------------------- the world
  const marks = city.landmarks && !flag('nolandmarks') ? await (await import('./city-landmarks.js')).cityLandmarks(city.landmarks, game) : null;
  const prepare = city.map.prepare && ((map) => city.map.prepare(map, flag));
  const prepareMap = marks ? marks.prepare(prepare) : prepare;
  // the map (prepare: fetched here and changed first), the city's world options (they may load) and its Blender cars
  // (vehicle types for the traffic and the player) side by side
  // (a city with cuttings, roads.cut, also loads the retaining-wall kit, world/WallKit.js; ?nowalls leaves it out; the
  // desktop tier's massing, or a style's kit: 'upper', the building facade kit, world/BuildingKit.js; ?nobuildingkit leaves it out)
  const streetCity = game.desk && !flag('nostreetkit') ? STREET_KIT[city.name] : null;
  // ?buildings=<look>: a trial of other building looks (building-looks.js; game.buildingLook.set(name) switches them)
  const bLooks = params.get('buildings') ? await import('./building-looks.js') : null;
  const lookP = Promise.resolve(city.world(game)), startId = params.get('start');
  // the whole map, or on a phone the regions round the start (city.map.area); ?start=<a start's id or name-with-dashes>
  const loadMap = async () => {
    if (game.area) {
      const l = await lookP;
      if (!l.spawn?.at) throw new Error('map.area needs the world\'s spawn as { at: { x, z, heading } } (bake frame)');
      l.spawn = { ...l.spawn, at: { ...l.spawn.at } };
      const m = await openArea(city.map.url.replace(/city\.json(\.gz)?$/, 'area/index.json'), game.area, { at: l.spawn.at, start: startId });
      game.picked = !!game.area.resume || !!findPlace(m.starts || [], startId); // (a place asked for: not the city's own `start`)
      return m;
    }
    const m = await fetchCityData(city.map.url), place = city.travel && (game.back ? { p: [game.back.x, game.back.z], h: game.back.h } : findPlace(m.starts || [], startId));
    if (place) { game.picked = true; const l = await lookP; l.spawn = { ...l.spawn, at: { x: place.p[0], z: place.p[1], heading: place.h, name: place.name } }; }
    return m;
  };
  const [map, [look, walls, bkit], , kit, street] = await Promise.all([
    prepareMap || game.area || city.travel || /\.gz$/.test(city.map.url) ? loadMap().then((m) => ({ map: prepareMap ? prepareMap(m) : m })) : { mapUrl: city.map.url },
    lookP.then((l) => Promise.all([l, l.roads && l.roads.cut && !flag('nowalls') ? loadWallKit(`${import.meta.env.BASE_URL}roadside/`, { half: !game.desk }) : null,
      game.desk && (((l.buildings || {}).style || {}).massing !== false || ((l.buildings || {}).style || {}).kit) && !flag('nobuildingkit') ? loadBuildingKit(`${import.meta.env.BASE_URL}buildings/`) : null])),
    loadCarModels(city.models && city.models(game), carDef(shell.settings.get('car')).type, game.desk), // phones: the others' hero levels when picked; the desktop: a car's player level
    city.roadside === false || flag('noroadside') ? null : loadRoadsideKit(`${import.meta.env.BASE_URL}roadside/`),
    streetCity ? loadStreetKit(`${import.meta.env.BASE_URL}street/`, streetCity) : null,
  ]);
  // Optional corridors load alongside the city's assets, after its local map edits and landmark claims.
  if (look.extendMap) { look.extendMap(map.map); delete look.extendMap; if (marks) marks.claim(map.map); } // and the plots under a landmark
  const CT = (CITY_TRAFFIC[city.name] || {})[game.Q.tier]; // the city's area and far cars on this tier
  const EDGE = 6; // a wall just inside the charted outline (beyond it there are no streets to drive): runs of boxes along each edge
  const presets = solarHours(look.atmosphere?.sun);
  const hourOf = game.hourOf = (v) => (v == null || v === 'city' ? city.time : Number.isFinite(+v) ? +v : Object.hasOwn(presets, v) ? presets[v] : v);
  const shaded = city.name === 'atlanta-drive' || city.name === 'chicago-drive';
  const cone = { cosInner: 0.89, cosOuter: 0.36 };
  const life = cityLife(game); // building sites, road works, sirens, markets (street-life.js; ?nolife: none)
  const world = game.world = new MapWorld({
    scene, renderer, terrain: false, physics: true,
    data: { ...map, farlandUrl: false }, life: life && life.plan,
    timeOfDay: hourOf(game.time),
    // ?nofar: neither the far city's boxes nor the far cars (the city's streaming.far and traffic far), for an A/B
    traffic: flag('notraffic') || !S.world.traffic ? false : { ...(typeof S.world.traffic === 'number' ? { count: S.world.traffic } : { density: S.world.traffic }), seed: 11, hd: params.has('nohd') ? false : S.world.trafficHd || false, ...(CT && { area: CT.area, far: CT.far }), ...(city.traffic && city.traffic(game)), ...(flag('nofar') && { far: null }) },
    occlusion: S.world.occlusion && !params.has('noocclusion'),
    lights: S.lights.clustered ? { clustered: true, clusteredRange: S.lights.clusteredRange, cluster: { maxLights: 1024, zFar: 420, cutoff: S.lights.cutoff || 0 } } : shaded ? { poolSpot: cone } : undefined,
    walls: walls ? { kit: walls, near: game.desk } : undefined,
    // the tier's detail: how far the near levels reach (furniture, parked cars, trees, the freeway kit), the buildings'
    // near level (its distance, the floors with real openings)
    reach: S.world.reach, buildingLod: S.world.buildingLod, farCull: S.world.farCull,
    micro: params.has('micro') ? flag('micro') : !!S.world.micro, // the micro detail near the camera (render/MicroDetail.js)
    street: street ? { kit: street, city: streetCity } : undefined,
    ...(game.area && { filler: false }), // (no low-detail blocks round an area: the city goes on there, past what a phone draws)
    ...look,
    atmosphere: { streetShade: 0.55, ...look.atmosphere }, // the shade between buildings is not lit by blue sky alone
    // the freeway kit with the city's own roadside options (look.roadside: e.g. dressed, Atlanta)
    roadside: kit ? { kit, near: game.desk, thin: !game.desk, ...look.roadside } : undefined,
    // the tier's streaming radii and the city's own streaming options (look.streaming: e.g. far, the far city's boxes)
    streaming: params.has('nostream') ? false : { radius: S.world.streamRadius, spawnRadius: S.world.streamSpawn, ...(S.world.heightReach && { heightReach: S.world.heightReach }), ...(game.area && AREA_STREAMING), ...look.streaming, ...(flag('nofar') && { far: false }) },
    verge: !!look.verge && !flag('noverge'), // grass or concrete beside the roads, kerbed exit islands (world/Verge.js)
    // a map with an outline: its roads closed at the edge wall and drawn on past it, a fence between them, the land going
    // on past the outline (world/Edges.js; a box map ignores it); ?noedges leaves it out
    edges: flag('noedges') ? undefined : { inset: EDGE, thin: !game.desk, ...look.edges },
    ground: flag('noground') ? undefined : look.ground, // sidewalks, lawns, car parks (world/Ground.js)
    roads: { detail: S.world.detail >= 1, ...look.roads }, // the phone tier draws the cheaper road surface
    // the desktop tier turns on the buildings' massing (Buildings.js style.massing: crowns, lobbies, piers, attic
    // parapets, base courses, entrances, mechanical floors, the street-canyon light); a city's own style can say false
    buildings: { detailFloors: S.world.detailFloors, tileSize: S.world.buildingTile, cellSize: S.world.buildingCell, windowShadows: S.world.windowShadows, ...look.buildings, kit: bkit, style: { massing: game.desk, ...(look.buildings && look.buildings.style), ...(bLooks && bLooks.lookStyle(params.get('buildings'), city.tag)) } },
  });
  if (game.area) world.overview = (data) => game.area.minimap(data);
  engine.addSystem(world.system({ camera, loadWeight: 6 }), 'world');
  if (city.load) city.load(game);
  const peopleP = peopleKit(game); // the pedestrians' models, fetched meanwhile
  // the brands' signs (world/Signs.js), fetched while the world is built
  const signsP = city.signs && !flag('nosigns') ? loadSigns(city.signs, { renderer, tier: game.desk ? 'desktop' : 'phone', anisotropy: game.desk ? 8 : 4 }).catch((e) => console.warn(`${tag} no signs`, e)) : null;
  try {
    await engine.load((p, label) => shell.setProgress(p, label));
  } catch (e) {
    if (!e.key) throw e;
    console.warn(`${tag} an asset failed to load`, e);
  }
  game.loadWorldMs = Math.round(performance.now() - t0);
  shell.setProgress(0.97, 'Dressing the streets…');
  await nextFrame();
  const physics = game.physics = world.physics, atmo = game.atmo = world.atmo;
  if (marks) game.landmarks = await marks.place(game);
  // the brands' signs: the shop fronts on the facade kit (the desktop's), the places' names on their towers
  const SG = await signsP;
  if (SG) {
    const signs = game.signs = world.signs = new Signs({ ...SG, kit: world.buildingKit, range: 260 });
    signs.crowns(world);
    if (world.landmarks && world.landmarks.hang) world.landmarks.hang(signs);
    scene.add(signs.group); world.plugins.push(signs);
  }
  // the world's textures into GPU blocks, while the GPU has nothing else to do and the rest is set up here
  const encoded = TextureCompress.options.enabled && compressTextures(renderer, { more: true });
  // the road network's build buffers go, and the static world meshes drop their CPU arrays (?keepcpu: an A/B)
  const trim = params.has('keepcpu') ? null : world.trimMemory(renderer, city.trimMemory);
  if (game.lights && world.clustered) game.lights.attach(world, city.lights && city.lights(game)); else game.lights = null;

  // ---------------------------------------------------------------- post-processing (?nofx=1: none)
  let postfx = null;
  if (!flag('nofx')) {
    try {
      const { width, height } = engine.size;
      const cf = (city.postfx && city.postfx(game)) || {}; // the city's look; the tier's AO quality over its AO
      postfx = new PostFX(renderer, scene, camera, { atmosphere: atmo, width, height, pixelRatio: engine.pixelRatio, ...S.postfx, ...cf, ao: { ...cf.ao, ...S.postfx.ao } });
      postfx.aoPass.enabled = !!S.passes.ao; postfx.bloomPass.enabled = S.passes.bloom !== false;
      postfx.setTimeOfDay(atmo.darkness);
    } catch (e) { console.warn(`${tag} post-processing unavailable`, e); atmo.setFogMode('scene'); postfx = null; }
  }
  game.postfx = postfx;
  const autoExposure = postfx ? postfx.autoExposure : false;
  // the near shadow map: under a sun below the horizon its caster is the moon, faint, so it renders every n-th frame
  // (three refreshes a shadow matrix only when it renders the map, so the pair stays consistent); the shadow cache is
  // left out then (a map drawn every other frame costs less than the cache's copy every frame: measured on nyc-night)
  const nearShadow = atmo.sun.shadow, every = (city.shadows && city.shadows.nearEvery) || 1;
  let shadowFrame = 0, cacheOn = !!S.shadows.cache;
  engine.renderFn = (sc, cam, dt) => {
    const low = atmo.sunDir.y < 0;
    nearShadow.autoUpdate = !low;
    if (low && (shadowFrame++ % every) === 0) nearShadow.needsUpdate = true;
    if (atmo.shadowCache) atmo.shadowCache.enabled = cacheOn && !(low && every > 1);
    if (D.beforeRender) D.beforeRender();
    if (game.held && postfx && postfx.taaPass) postfx.taaPass._reset = true; // bench captures: a fresh TAA history each frame
    if (postfx) postfx.render(dt); else { renderer.render(sc, cam); atmo.renderFlare(renderer, cam); }
    if (game.player.afterRender) game.player.afterRender();
  };
  // the clustered light grid and the scene copy map gl_FragCoord of the scene target: its size is PostFX's internal
  // size (the drawing buffer x renderScale under TAA), which PostFX reports on every change
  engine.onResize = (w, h, pr) => { if (postfx) postfx.setSize(w, h, pr); else world.setSize(w, h, pr); };
  if (postfx) {
    engine.onRenderScale = (s) => postfx.set('renderScale', s); // adaptive resolution: TAA's internal scale first
    postfx.onInternalResize = (w, h) => world.setSize(w, h, 1);
    postfx.onInternalResize(postfx.internalWidth, postfx.internalHeight);
  } else world.setSize(engine.size.width, engine.size.height, engine.pixelRatio);
  // motion blur only when it shows (speed): the pass costs ~1.3 ms even on a static frame. Kept and toggled (enabled),
  // not removed: removing it freed its programs and targets, and each time the car passed 22 m/s they were made again
  // in the middle of a frame (a 125-150 ms freeze). The warm-up compiles it (a warmUp state); the bench knob
  // 'postfx.motionBlur' > 0 keeps it on at rest
  const blurOn = (on) => { const p = postfx && postfx.motionBlurPass; if (p && p.enabled !== on) p.enabled = on; }; // the pass a knob made, too
  let blurKnob = false;
  const blur = () => !!(postfx && postfx.motionBlurPass); // (the Graphics card can add and remove it)
  blurOn(false);

  // ---------------------------------------------------------------- the city's look, the start, the car
  const sp = world.getSpawn();
  game.start = city.start && !game.picked ? city.start(game) : { x: sp.position.x, z: sp.position.z, h: sp.headingRad };
  const D = game.dress = (city.dress && await city.dress(game)) || {};
  { const kit = await peopleP; if (kit) cityPeople(game, kit); } // the pedestrians (city-people.js; ?nopeople)
  if (bLooks && world.mat.facadeSet) game.buildingLook = bLooks.applyBuildingLook(game, params.get('buildings'));
  // (y: the decks above it are not stood on, a car going back under a bridge; none: the highest surface)
  game.placeCar = (x, z, h, y) => game.player.reset(x, physics.getGroundHeight(x, z, y), z, h);
  game.hideCar = () => { if (game.player.hide) game.player.hide(); else game.player.root.visible = false; };
  const canvas = renderer.domElement;
  const ia = city.input || {};
  const input = game.input = new VehicleInput(canvas, { actions: ia.actions || DRIVE_ACTIONS, touch: params.has('touch') ? params.get('touch') !== '0' : 'auto', touchLayout: ia.touch || DRIVE_TOUCH, touchOptions: { safeArea: true }, assist });
  const hud = game.hud = city.hud(game);
  // the destinations of a city with `travel`: its panel on the full map, the route on the corner map (travel/travel.js)
  const travel = game.travel = hud.travel || (city.travel && world.starts.length ? travelControls(game, hud.minimap, city.travel) : null);
  game.fullMap = cityMap({ minimap: hud.minimap, world, shell, player: () => game.player.vc, touch: !!(input.touch && input.touch.visible), travel });
  const rig = game.rig = new ChaseRig(camera, canvas, { physics, canopyFromCollider: null, flightFraming: false, ...(city.rig && city.rig.options) });
  if (city.rig && city.rig.tune) city.rig.tune(rig);
  shell.use({ engine, postfx, audio: game.audio, inputs: [input] });
  if (assist) { shell.addToggle('assist', 'Steering assist'); shell.settings.on('assist', (on) => { input.assist.enabled = !!on; }); }
  // the car (city-car.js), swapped from the cards: the new one at the old one's place, standing
  const cars = game.cars;
  game.setCar = (id) => {
    const def = carDef(id), old = game.player;
    if (old && def.id === old.def.id) return;
    const at = old ? { x: old.vc.position.x, z: old.vc.position.z, h: old.vc.heading } : game.start;
    if (old) old.dispose();
    const p = game.player = createPlayerCar(def, game);
    p.def = def;
    game.placeCar(at.x, at.z, at.h);
    if (game.lights) game.lights.player = p;
    city.rig?.frameCar?.(rig, p);
    rig.setTarget(p.root, () => p.state); rig.snap();
  };
  game.setCar(cars.length > 1 ? shell.settings.get('car') : cars[0].id);
  rig.activate(); rig.snap();
  if (cars.length > 1) {
    carCards(shell, cars);
    shell.settings.on('car', (id) => {
      if (id === game.player.def.id) return;
      const swap = () => { if (shell.settings.get('car') === id) { game.setCar(id); hud.flash.show(game.player.def.name.toUpperCase()); } };
      const hero = heroLoad(carDef(id).type); // a phone loads the car's hero level first, the desktop its player level
      if (hero) hero.then(swap, (e) => console.warn(`${tag} car`, e)); else swap();
    });
  }
  // ---------------------------------------------------------------- the hour: Time of day, the clock, the lamps
  // a lampSwitch tier's lamps: the cluster after dark (Props lights the lamps over darkness 0.3), the pool by day (the
  // player's headlights: then the phones' one spot light, city-car.js; after dark a cluster spot, clusterLamps)
  const lamps = () => {
    const on = atmo.darkness > 0.3;
    if (lampSwitch && on !== game.lampsClustered) { game.lampsClustered = on; world.setLightMode(on ? 'clustered' : 'pool'); }
  };
  const { lampSwitch, clock } = game;
  // Shield the underside of elevated tracks and foliage above the lamp heads.
  const pool = world.props?.lightPool;
  if (pool && shaded) {
    pool.spot = { ...cone, near: 6 };
    pool.reach = 24;
    for (const light of pool.lights) light.distance = pool.reach;
  }
  /** The hour (hours, a preset name, or null: the city's own); the world, PostFX and the moon's shadow follow it. */
  const setHour = game.setHour = (v, step) => { v = hourOf(v); atmo.setTime(typeof v === 'number' ? v : atmo.timePresets[v] ?? atmo.hours, step); lamps(); showHour(); };
  injectStyle('city-clock', '.city-clock{position:absolute;top:6px;right:9px;font-size:11px;letter-spacing:.08em;color:#fff;opacity:.8;font-variant-numeric:tabular-nums;pointer-events:none}');
  const clockEl = hud.minimap ? UIDom.el('div', 'city-clock', hud.minimap.panel.el) : null;
  const showHour = () => {
    if (!clockEl) return;
    clockEl.hidden = !clock.running;
    const m = Math.floor(atmo.hours * 60) % 1440;
    clockEl.textContent = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  };
  lamps(); showHour();
  shell.addSelect('time', 'Time of day', TIME_CHOICES, { start: true });
  shell.addToggle(clock.key, 'Clock running');
  let follow = false; // (settings.on calls at once with the value: the link's hour stays until the player picks)
  shell.settings.on('time', (v) => { if (follow) setHour(v); });
  shell.settings.on(clock.key, (v) => { if (follow) { clock.running = !!v; if (v) atmo.horizonTable(); showHour(); } }); // switched in a pause
  follow = true;
  // a day in clock.dayMinutes (24), at 40 % of the pace with the sun within 2 deg of the horizon, back to the full
  // pace by 12 deg; the sky, sun and fog move every STEP hours of the clock (the horizon from Atmosphere.horizonTable, made
  // under the loading bar or when the clock is switched on: no read back in play),
  // the environment map every ENV_STEPS steps (Atmosphere.setTime async, env)
  const STEP = 1 / 120, ENV_STEPS = 8;
  let clockAcc = 0, clockN = 0;
  engine.addSystem({
    earlyUpdate(dt) {
      if (!clock.running || !dt || harness.frozen) return;
      const el = Math.abs(atmo.sunEl) * 180 / Math.PI, k = Math.min(1, Math.max(0, (el - 2) / 10));
      clockAcc += dt * (0.4 + 0.6 * k * k * (3 - 2 * k)) * 24 / (clock.dayMinutes * 60);
      if (clockAcc >= STEP) { setHour(atmo.hours + clockAcc, { async: true, env: ++clockN % ENV_STEPS === 0 }); clockAcc = 0; }
    },
  }, 'clock');

  // the traffic brakes for the player's car and never drives into it (TrafficSim)
  if (world.traffic) world.traffic.setPlayer(() => (game.player.root.visible ? game.player.root : null));

  // ---------------------------------------------------------------- loose props, the map's edge, the streets
  const RS = world.roadside; // the gore barrels of the freeway kit (and the drums of the edge's work zones, world.edges)
  const spots = [...(city.props ? city.props(game) : []), ...(city.roadWorks ? roadWorksAhead(game, city.roadWorks) : []), ...(RS ? RS.spots : []), ...(world.edges ? world.edges.spots : [])];
  const loose = game.loose = spots.length ? new LooseProps({ scene, physics, spots, types: { ...(city.propTypes || LOOSE_TYPES), ...(RS && RS.looseTypes) }, castShadow: S.world.looseShadows !== false, cell: look.props?.looseCell, settle: 90 }) : null;
  if (life) { await life.ready(); life.keepOff(spots); }
  const msg = { reset: 'BACK ON THE STREET', ...city.messages };
  const top = world.terrain.ready ? 160 : 40; // (over the highest ground of a hilly map)
  if (msg.edge && world.streamOpts?.streamColliders) world.charted.streamWalls(physics.grid, EDGE, -20, top);
  else if (msg.edge) for (const b of world.charted.walls(EDGE, -20, top)) physics.grid.add(b[0], b[1], b[2], b[3], b[4], b[5], 'edge', b[6], b[7]);
  const sc = city.streets || {}, cut = sc.decks && world.surface?.cut;
  const streets = streetIndex(world.data.roads, sc.keep || ((r, st) => !r.b && !st.minor), cut);
  const resetCar = game.resetCar = () => {
    const c = game.player.vc;
    const p = c.position;
    const at = sc.reset?.(game) || (sc.decks && recoverDeck(world, p, c.heading)) ||
      streets.reset(p.x, p.z, c.heading, p.y) || game.start;
    game.placeCar(at.x, at.z, at.h, sc.decks ? p.y : undefined); rig.snap();
  };

  // ---------------------------------------------------------------- systems (phase order = registration order)
  let edgeT = 0, streetT = 1, travelT = 0;
  engine.addSystem({
    earlyUpdate(dt) {
      input.update(dt, game.player.vc); // with the car: steer comes out assisted (the pause card's toggle)
      if (input.reset) { resetCar(); hud.flash.show(msg.reset); }
      rig.setLookBack(input.lookBack);
      if (city.onInput) city.onInput(game);
      game.player.drive(input);
    },
    fixedUpdate(dt) {
      const p = game.player;
      p.fixedUpdate(dt);
      if (loose) { const hit = loose.couple(p.vc); loose.step(dt); if (p.knock) p.knock(hit, loose); }
      if (life) life.fixed(dt, p);
    },
    update(dt, alpha) {
      const p = game.player;
      if (!harness.frozen) p.root.visible = true; // (the bench poses hide it)
      p.update(dt, alpha, atmo.darkness);
      if (loose) loose.render(alpha);
      rig.update(dt);
      if (life && !harness.frozen) life.update(dt, alpha, p);
      if (p.afterRig) p.afterRig(dt);
    },
    lateUpdate(dt) {
      const p = game.player, c = p.vc;
      game.sound.update(dt, p);
      if (blur()) blurOn(blurKnob || c.speed > 22);
      if ((travelT += dt) > 0.25) { // the route on the way, and a phone's next area
        travelT = 0;
        if (travel && !hud.travel) hud.minimap.note(travel.update()); else if (!travel && game.area) game.area.update(c.position, c.heading);
      }
      if (!msg.edge) return; // near the wall at the map's edge: say so (R)
      const C = world.charted, m = C.has(c.position.x, c.position.z) ? C.edge(c.position.x, c.position.z, EDGE + 12) : 0;
      edgeT -= dt;
      if (m < EDGE + 12 && edgeT <= 0) { hud.flash.show(msg.edge); edgeT = 4; }
    },
  }, 'car');
  engine.addSystem({
    lateUpdate(dt) {
      // the near map on the frames between the far map's (Atmosphere: far on its even frames), never both in one frame
      if (city.shadows && city.shadows.betweenFar) shadowFrame = (atmo._frame & 1) ^ 1;
      camera.updateMatrixWorld();
      if (D.update) D.update(dt);
      if (trim) trim.update(dt);
      if (game.held && !harness.frozen) { // a resumed loop after bench poses: TAA / volumetric jitter back on
        game.held = false;
        if (postfx && postfx.history) postfx.set('jitter', true);
        if (postfx && postfx.volumetric) { postfx.set('volumetric.jitter', true); postfx.set('volumetric.temporal', true); }
      }
    },
  }, 'fx');
  engine.addSystem({
    lateUpdate(dt) {
      const p = game.player.vc.position;
      streetT += dt;
      if (streetT > 0.4) {
        streetT = 0;
        const deck = sc.decks && world.deckAt(p.x, p.z, p.y, 1);
        const n = sc.name?.(p.x, p.z) || (deck && (deck.name || 'Ramp'));
        game.street = n ? [n, null] : streets.at(p.x, p.z, p.y);
      }
      hud.update(dt, game);
    },
  }, 'hud');

  // ---------------------------------------------------------------- bench harness (window.__sample)
  // bench frames as played (Bench.js `live`): of the play loop's systems, kept: world.update with the traffic, the
  // boats and the streamer held (the atmosphere's cascade schedule, lamps, signals, the clustered light list and its
  // upload) and what the city's live.frame adds. Left out: the player's car, input, the camera rig (the camera stays at
  // the pose), traffic, boats and streaming (held: they move vehicles and tiles), the heap trim and the HUD.
  // end() puts back what the frames moved, as after() left it.
  const Bn = city.bench(game), live = Bn.live || {};
  let shownT = 0, atmoF = 0, shadowF = 0; // shownT: the world time after()'s last update showed; atmoF: the atmosphere's frame count then
  const holdTraffic = (fn) => { const T = world.traffic, tu = T && T.update; if (T) T.update = () => {}; fn(); if (T) T.update = tu; };
  const worldStep = (dt) => { // world.update with the traffic, the boats and the streamer held
    const St = world.streamer, Bo = world.waterfront && world.waterfront.boats, bu = Bo && Bo.update;
    if (Bo) Bo.update = () => {};
    world.streamer = null;
    holdTraffic(() => world.update(dt, _cam.copy(camera.position)));
    world.streamer = St;
    if (Bo) Bo.update = bu;
  };
  const stillSky = () => { const su = atmo.sky.material.uniforms; su.uTime.value = 0; su.uCloudOffset.value.set(0.13, 0.41); };
  const fx = (fn) => (postfx ? fn(postfx) : undefined);
  const harness = game.harness = createBenchHarness(engine, {
    name: city.name, quality: game.Q, poses: Bn.poses,
    after(cam) {
      // the world past its throttles (culling, LODs, light lists) with the traffic held: its worker answers
      // asynchronously, and an answer landing between two captures would move the cars; then a frame at dt 0, which
      // sends at once what play sends over frames (the building kit's instances)
      holdTraffic(() => { for (let i = 0; i < 3; i++) world.update(1, cam.position); world.update(0, cam.position); });
      if (world.traffic && world.traffic.refreshHD) world.traffic.refreshHD(cam.position); // the detailed-car rings round the posed camera
      if (life) life.update(0, 1); // (the scenes round the posed camera)
      if (Bn.after) Bn.after(cam);
      if (game.people) game.people.scatter(cam.position.x, cam.position.z, 4711); // the same people for the same view
      stillSky();
      shownT = world.time; world.time = 0;
    },
    // building tiles stream in asynchronously after a camera jump: update (traffic held) until the streamer is idle;
    // the world clock (tree wind, water) is put back, so the shown time does not depend on how long the tiles took
    async settle() {
      const St = world.streamer; if (!St) return;
      const t = world.time;
      let idle = 0;
      for (let k = 0; k < 2400 && idle < 3; k++) { // (a jump across the city on a slow machine: 1,000 and more)
        if (game.people) game.people.held = true;
        holdTraffic(() => world.update(0.016, camera.position));
        if (game.people) game.people.held = false;
        await new Promise((r) => setTimeout(r, 25));
        idle = St.stats.pending || St.stats.building || world.landmarks?.pending ? 0 : idle + 1; // (and the landmarks loaded by distance)
      }
      if (world.rest) world.rest(); // (as after standing here for some seconds)
      world.time = t;
    },
    // captures must hash equal frame to frame: no exposure drift, TAA / volumetric held still (no jitter) and converged
    // from a clean history; a held history still drifts a little, so while held each frame resolves TAA from a fresh
    // history (renderFn: taaPass._reset): the same shader and cost, bit-stable
    quiet() {
      if (Bn.quiet) Bn.quiet();
      if (postfx) { postfx.autoExposure = false; postfx.setTimeOfDay(atmo.darkness); }
      if (postfx && postfx.history) {
        game.held = true;
        postfx.set('jitter', false);
        if (postfx.volumetric) { postfx.set('volumetric.jitter', false); postfx.set('volumetric.temporal', false); }
        if (postfx.ssr) postfx.set('ssr.jitter', false);
        postfx.history.reset();
        for (let i = 0; i < 48; i++) postfx.render(0);
        postfx.render(0);
      }
    },
    live: {
      begin() { // what quiet() holds, as in play: TAA and the volumetric march jittered and accumulating, eye adaptation
        game.held = false; world.time = shownT; atmoF = atmo._frame;
        shadowF = shadowFrame; shadowFrame = atmoF & 1; // a fixed phase: the same schedule every run and load
        if (postfx) postfx.autoExposure = autoExposure;
        if (postfx && postfx.history) postfx.set('jitter', true);
        if (postfx && postfx.volumetric) { postfx.set('volumetric.jitter', true); postfx.set('volumetric.temporal', true); }
        if (postfx && postfx.ssr) postfx.set('ssr.jitter', S.postfx.ssr.jitter !== false);
        if (live.begin) live.begin(atmoF);
      },
      frame(dt) { worldStep(dt); if (live.frame) live.frame(dt); },
      end() {
        // as after()'s three updates (dt 0, at the shown time): signals, lamps, the light list, the cascades' schedule
        const reshow = () => { world.time = shownT; atmo._frame = atmoF - 3; for (let i = 0; i < 3; i++) worldStep(0); world.time = 0; };
        if (live.end) live.end(reshow); else reshow();
        stillSky();
        shadowFrame = shadowF;
      },
    },
    // converged captures (Bench.converged): TAA jittered and accumulating from a reset history, everything else as
    // quiet() holds it; quiet() afterwards holds the frame again
    converge: {
      begin() {
        if (!postfx || !postfx.history) return;
        game.held = false;
        postfx.set('jitter', true);
        postfx.history.reset(); postfx.taaPass.reset();
      },
    },
    settings: {
      'postfx.ssr': { get: () => !!(postfx && postfx.ssr), set: (v) => fx((f) => { if (f.gbuffer) f.set('ssr', v ? S.postfx.ssr || true : false); }) },
      'postfx.ssr.denoise': { get: () => (postfx && postfx.ssr ? postfx.get('ssr.denoise') : 0), set: (v) => fx((f) => { if (f.ssr) f.set('ssr.denoise', +v); }) },
      'postfx.volumetric': { get: () => !!(postfx && postfx.volumetric), set: (v) => fx((f) => f.set('volumetric', v ? S.postfx.volumetric || true : false)) },
      'postfx.motionBlur': { get: () => (postfx && postfx.motionBlurPass?.enabled ? postfx.motionBlur : 0), set: (v) => fx((f) => { if (f.gbuffer) { f.set('motionBlur', v); blurKnob = v > 0; } }) },
      'postfx.ao': { get: () => !!(postfx && postfx.aoPass.enabled), set: (v) => fx((f) => { f.aoPass.enabled = !!v; }) },
      'postfx.bloom': { get: () => !!(postfx && postfx.bloomPass.enabled), set: (v) => fx((f) => { f.bloomPass.enabled = !!v; }) },
      'postfx.aa': { get: () => (postfx ? postfx.aa : null), set: (v) => fx((f) => f.set('aa', v)) },
      'postfx.lut': { get: () => (postfx && postfx.lut ? postfx.lut.strength : 0), set: (v) => fx((f) => { if (f.lut) f.set('lut.strength', +v); }) },
      'shadows.kernel': { get: () => atmo.shadowKernel, set: (v) => atmo.setShadowKernel(v) },
      'shadows.cache': { get: () => cacheOn, set: (v) => { cacheOn = !!v; } },
      'lights.mode': { get: () => (world.props && world.props.lightPool ? world.props.lightPool.mode : null), set: (v) => world.setLightMode(v) },
      'time': { get: () => atmo.timeOfDay, set: (v) => { setHour(v); if (postfx) postfx.setTimeOfDay(atmo.darkness); } },
      ...Bn.settings,
    },
  });
  const bp = readBenchParams(location.search);
  if (bp.enabled && bp.size) harness.resize(bp.size.w, bp.size.h);

  // the programs, pipelines and uploads of the first frames, drawn under the loading bar (shell.ready: Engine warmUp,
  // dt 0, nothing moves) and finished on the GPU, so the first live frame does not stall; then the loop starts and the
  // start card shows. Bench: renderFn only, 12 frames, and the loop held until the poses (the city as loaded)
  // (the textures made or marked since, by the setup or a job, after the world's)
  if (encoded) { await loadJobsSettled(); await encoded; game.textureCompress = await compressTextures(renderer); }
  if (D && D.memTrim) D.memTrim.sweep();
  if (bp.enabled) engine.start = () => engine;
  const wallStates = world.walls?.near ? [() => world.walls.warmCaster()] : [];
  // warm-up states: motion blur on; the sun's lens flare on screen (its programs draw only when the sun is in view:
  // Atlanta linked three of them 32 s into a drive); the look's own (dress `warm`)
  if (life) wallStates.push(...life.warm());
  const states = [...wallStates, ...((D && D.warm) || [])];
  if (blur()) states.push(() => { blurOn(true); return () => blurOn(false); });
  if (atmo.flare) states.push(() => { const f = atmo.flare, p = f.position.clone(), v = f.visible; f.position.copy(camera.position).addScaledVector(camera.getWorldDirection(new Vector3()), 1000); f.visible = true; f.updateMatrixWorld(); return () => { f.position.copy(p); f.visible = v; f.updateMatrixWorld(); }; });
  // the other side of the day, warmed up first (by day the night's lamps, lights and the programs they make; by night the
  // day's): an hour crossing dusk or dawn in play then compiles nothing. A warm-up of its own: the engine's warm-up states
  // compile a material as it is after them, and the hour changes defines and the light set (not on a bench page)
  if (import.meta.env?.DEV && game.drives?.active && !clock.running && !bp.enabled) {
    // A guided drive opens at a fixed hour. The regular shell warm-up
    // covers that lighting. Save the other lighting pass while the
    // highway is still drawing and both scenes share the phone's GPU.
    await loadJobsSettled();
  } else if (!bp.enabled) {
    const h = atmo.hours, horizon = atmo.horizon; // (its colour given to both changes: a read back would wait for all the GPU has queued)
    const table = clock.running ? atmo.horizonTable(undefined, { later: true }) : null;
    table?.catch(() => {}); // (loadJob, below, says it if it fails)
    await loadJobsSettled();
    // this hour's programs sent off first, so that the driver links both sides at once, beside the load's last work here
    engine.linkAhead({ states });
    setHour(atmo.darkness > 0.3 ? 'noon' : 'night', { horizon });
    // Both batches use the same context. Let the GPU keep working while the CPU switches
    // back to the chosen hour. The fence in shell.ready covers both sets of draws.
    await engine.warmUp({ waitForGPU: false, states: wallStates });
    if (table) loadJob(table);
    setHour(h, { horizon });
  }
  // a big city's load garbage collected under the loading bar (core/clearGarbage.js), where there is the memory for it:
  // once everything is uploaded, while the GPU works off the warm frames (the spare jobs still to run, core/LoadJobs.js,
  // hand back what they are done with themselves)
  let last;
  if (city.clearLoad && game.desk && !bp.enabled && (navigator.deviceMemory ?? 8) >= 8) {
    let cleared = null;
    const clear = () => { cleared ||= clearGarbage().then((r) => { game.cleared = r; }); };
    lateJob(clear);
    last = () => { clear(); return cleared; };
  }
  await shell.ready({ ...(states.length && { states }), last });
  if (bp.enabled) { delete engine.start; harness.freeze(); }
  const warm = shell.warm || {};
  game.loadMs = Math.round(performance.now() - t0);
  console.info(`${tag} ready in ${game.loadMs} ms (world ${game.loadWorldMs} ms, warm-up ${warm.ms} ms: compile ${warm.compileMs}, fence ${warm.fence}) · tier ${game.Q.tier} (${game.Q.source}${game.Q.lighter ? ', lighter after a graphics reset' : ''}) · ${world.stats.lamps} lamps · ${world.stats.vehicles} vehicles · car ${game.player.def.id}${D.info ? ` · ${D.info()}` : ''}`);
  if (game.area) game.area.ready();
  if (game.back) { // the picture changed, not the place
    const b = game.back; game.placeCar(b.x - world.offset.x, b.z - world.offset.z, b.h, b.y); rig.snap();
    shell.startButton.textContent = 'Continue';
  }
  if (city.ready) city.ready(game);
  // page contract (the browser tests): window.__sample with `ready`; the shell for the start-up checks; the game for
  // played-frame.mjs --route (it drives the car along the streets and times the world's parts)
  window.__sample = Object.assign(harness, { shell, game }).setReady();
}

// A bridge can be directly above a different street. Project onto the same deck, facing along
// traffic. On two-way decks keep the driver's direction and place them right of the centreline.
function recoverDeck(world, p, heading) {
  const s = world.deckAt(p.x, p.z, p.y, 1.6);
  if (!s?.q) return null;
  const dx = s.bx - s.ax, dz = s.bz - s.az, len = Math.hypot(dx, dz);
  if (len < 0.01) return null;
  const t = Math.max(0.1, Math.min(0.9, ((p.x - s.ax) * dx + (p.z - s.az) * dz) / (len * len)));
  const dir = !s.oneWay && dx * Math.sin(heading) + dz * Math.cos(heading) > 0 ? -1 : 1;
  const side = s.oneWay ? 0 : dir * Math.max(0, Math.min(1.75, s.hw - 1.35)) / len;
  return { x: s.ax + t * dx - side * dz, z: s.az + t * dz + side * dx, h: Math.atan2(-dx * dir, -dz * dir) };
}

/** Named roads as segments: the street and cross street at a point (HUD) and the nearest street to stand on (R). */
function streetIndex(roads, keep, cut) {
  // the pieces as numbers: 4 a piece in A (ax, az, bx, bz), its name's place in `names`, one way or not (a big map has
  // tens of thousands, and at() walks them all as the car drives)
  const kept = roads.filter((r) => r && r.n && r.p && r.p.length > 1 && keep(r, roadStyle(r))), n = kept.reduce((t, r) => t + r.p.length - 1, 0);
  const A = new Float64Array(4 * n), name = new Uint32Array(n), oneWay = new Uint8Array(n), names = [], nameAt = new Map();
  let m = 0;
  // Under a downtown overpass the nearest line on the map can be the street above.
  // Share the freeway entries for the lower level. Recovery must use the same list.
  const lower = [], all = []; // runs [from, to) of pieces
  const segments = (x, z, y) => lower.length && y < cut.top(x, z) - 1 && cut.inside(x, z) ? lower : all;
  for (const r of kept) {
    const from = m;
    if (!nameAt.has(r.n)) { nameAt.set(r.n, names.length); names.push(r.n); }
    for (let i = 0; i < r.p.length - 1; i++, m++) { [A[4 * m], A[4 * m + 1]] = r.p[i]; [A[4 * m + 2], A[4 * m + 3]] = r.p[i + 1]; name[m] = nameAt.get(r.n); oneWay[m] = r.o ? 1 : 0; }
    if (cut && isFreeway(r)) lower.push([from, m]);
  }
  all.push([0, m]);
  const segT = (o, x, z) => { const dx = A[o + 2] - A[o], dz = A[o + 3] - A[o + 1], L2 = dx * dx + dz * dz || 1; return Math.max(0, Math.min(1, ((x - A[o]) * dx + (z - A[o + 1]) * dz) / L2)); };
  const segD = (o, x, z) => { const t = segT(o, x, z); return Math.hypot(A[o] + (A[o + 2] - A[o]) * t - x, A[o + 1] + (A[o + 3] - A[o + 1]) * t - z); };
  return {
    /** [street within 40 m, the nearest other street within 80 m] */
    at(x, z, y) {
      let a = null, ad = 40, b = null, bd = 80;
      for (const [i0, i1] of segments(x, z, y)) for (let i = i0; i < i1; i++) { const d = segD(4 * i, x, z); if (d < ad) { ad = d; a = name[i]; } }
      if (a !== null) for (let i = 0; i < m; i++) { if (name[i] === a) continue; const d = segD(4 * i, x, z); if (d < bd) { bd = d; b = name[i]; } }
      return [a === null ? null : names[a], b === null ? null : names[b]];
    },
    /** Move along the nearest street with traffic on one-way roads, otherwise in the driver's direction.
     *  Leave the junction by 8 m on surface streets or follow a shorter section in the cutting. */
    reset(x, z, heading, y) {
      const near = segments(x, z, y);
      // A curve in the cutting can consist entirely of short, closely spaced segments.
      const step = near === lower ? 2 : 8;
      let at = -1, bd = Infinity;
      for (const [i0, i1] of near) for (let i = i0; i < i1; i++) { const o = 4 * i, d = segD(o, x, z); if (d < bd && Math.hypot(A[o + 2] - A[o], A[o + 3] - A[o + 1]) > 2.5 * step) { bd = d; at = i; } }
      if (at < 0) return null;
      const best = A.subarray(4 * at, 4 * at + 4), L = Math.hypot(best[2] - best[0], best[3] - best[1]);
      let dx = (best[2] - best[0]) / L, dz = (best[3] - best[1]) / L;
      if (!oneWay[at] && dx * -Math.sin(heading) + dz * -Math.cos(heading) < 0) { dx = -dx; dz = -dz; }
      const t = Math.max(step, Math.min(L - step, segT(4 * at, x, z) * L + step * Math.sign(dx * (best[2] - best[0]) + dz * (best[3] - best[1]))));
      return { x: best[0] + (best[2] - best[0]) * t / L, z: best[1] + (best[3] - best[1]) * t / L, h: Math.atan2(-dx, -dz) };
    },
  };
}

/**
 * Road works ahead of the start (LooseProps: cones, barriers and drums the car knocks over) on the road named `name`:
 * its parking lane on the right is closed, which the traffic never drives in, so the road stays open; the first
 * stretch from 90 m ahead (about 10 s from a standing start) that is clear of cross streets and of anything standing
 * in the lane. [] if none fits.
 */
function roadWorksAhead({ world, physics, start }, name) {
  const roads = world.data.roads;
  const st = roadStyle(roads.find((r) => r && r.n === name && r.p) || {});
  const lane = st.parkW || st.laneW, off = st.hw - (st.parkW ? 0 : st.sh[1]) - lane / 2, h = start.h, fx = -Math.sin(h), fz = -Math.cos(h);
  const cross = []; // the centrelines of the other drivable roads, with their half widths
  for (const r of roads) {
    if (!r || !r.p || r.n === name) continue;
    const rs = roadStyle(r); if (rs.minor) continue;
    for (let i = 0; i < r.p.length - 1; i++) cross.push([r.p[i][0], r.p[i][1], r.p[i + 1][0], r.p[i + 1][1], rs.hw + 4]);
  }
  const near = (x, z) => cross.some(([ax, az, bx, bz, w]) => {
    const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(ax + dx * t - x, az + dz * t - z) < w;
  });
  const standing = (x, z) => physics.queryStatic(x, z, 1.4, []).some((b) => b.maxY > physics.getGroundHeight(x, z) + 0.3);
  for (let ahead = 90; ahead < 200; ahead += 5) {
    const spots = roadworks({ x: start.x + fx * ahead + fz * -off, z: start.z + fz * ahead + fx * off, heading: h, width: lane });
    if (!spots.some((p) => near(p.x, p.z) || standing(p.x, p.z))) return spots;
  }
  return [];
}
