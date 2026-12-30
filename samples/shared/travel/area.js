// Phones build only the area round the car, most of all on iOS and after an interrupted launch, and a drive out of it
// loads the next one (the page again, at a checkpoint in history.state, in the map's own frame). Two ways in:
//   areaDrive(game, { key, area, retry, saved })   the drive on a map already in memory (Atlanta: metro/recovery.js):
//       configure(map, at) cuts the map's layers to the area in place and returns its test near([x, z]); roads: every
//       road for the overview and the route guide; minimap(data), jump(place), update(pos, heading, target, city), ready()
//   phoneArea(q, { sizes, overrides, saved, phone })   the city kit's choice for `map.area` (city-game.js): the area's
//       size on this device, or null (a computer: the whole map). ?phone gives any device an Android phone's
//   openArea(url, drive, { at, start })            the area from region files (world/MapRegions.js, made of city.json by
//       vite.config.js): downloads the index and the regions it touches only -> the map as city.json gives it. Away from
//       the area the overview and the route guide know the main roads only (motorway, trunk, primary: the index's)
import { tierSettings } from '@vibe/engine/core';
import { MapRegions, roadStyle } from '@vibe/engine/world';
import { fetchCityData } from '../city-data.js';
import { findPlace } from './routes.js';

/** Metres each way from the area's middle, and the most roads in it: phones, and iOS (its page dies sooner). */
export const AREA = { reach: 4200, crowd: 6600, small: { reach: 2100, crowd: 2600 }, retry: 1250 };

/** The checkpoint of city `key` left by the page before, if it is this drive's and under two minutes old. */
function checkpoint(key, saved = history.state?.[key]) {
  const age = saved ? Date.now() - saved.at : Infinity;
  return saved && saved.url === location.href && age >= 0 && age < 120000 &&
    [saved.x, saved.z, saved.heading, saved.y, saved.hours].every(Number.isFinite) ? saved : null;
}

export function phoneArea(q, { sizes = {}, overrides = {}, saved, phone = false, env = navigator, coarse = matchMedia('(pointer: coarse)').matches }) {
  const mac = /Macintosh/i.test(env.userAgent) && !/(?:Chrome|Chromium|Firefox|Edg)\//i.test(env.userAgent); // an iPad in desktop browsing mode says it is one
  const apple = /iPhone|iPod|iPad/i.test(env.userAgent) || (mac && (env.maxTouchPoints > 1 || coarse));
  const retry = !!(q.crashed || q.contextLosses > 0), S = { ...AREA, ...sizes, small: { ...AREA.small, ...sizes.small } };
  if ((phone || ((retry || saved) && q.recommended === 'mobile')) && q.tier !== 'mobile') {
    q.tier = 'mobile'; q.settings = tierSettings('mobile', overrides.mobile); q.lighter = true;
  }
  if (q.tier !== 'mobile' || (q.recommended !== 'mobile' && !retry && !phone)) return null;
  // (a drive that goes on in the next area keeps its size)
  const small = apple || retry || !!(saved && saved.small), W = q.settings.world || (q.settings.world = {});
  W.streamRadius = Math.min(W.streamRadius ?? 360, retry ? 300 : 360); W.streamSpawn = Math.min(W.streamSpawn ?? 300, retry ? 240 : 300);
  if (retry) { W.trafficHd = false; q.settings.shadows.singleMapSize = 512; }
  if (small) q.settings.engine.maxPixelRatio = 1;
  return { ...(small ? { ...S.small, ...(retry && { reach: S.retry }) } : { reach: S.reach, crowd: S.crowd }), small, retry };
}

/** The road and street streaming of a world that holds an area only (MapWorld `streaming`). */
export const AREA_STREAMING = { rasterRadius: 820, roadTile: 512, roadCell: 256, roadRadius: 820, roadKeep: 160, walkCell: 160, walkRadius: 380, streamColliders: true };

export async function openArea(url, drive, { at, start }) {
  const map = await MapRegions.open(url, (u) => fetchCityData(`${u}.gz`)), I = map.index, S = map.size;
  const place = drive.resume ? null : findPlace(I.map.starts || [], start);
  if (place) Object.assign(at, { x: place.p[0], z: place.p[1], heading: place.h, name: place.name });
  if (drive.resume) Object.assign(at, { x: drive.resume.x, z: drive.resume.z, heading: drive.resume.heading });
  // the area's size by the index's count of roads, before a region is downloaded (a region's share by its overlap)
  const over = (i, b0, b1) => Math.max(0, Math.min((i + 1) * S, b1) - Math.max(i * S, b0)) / S;
  const fit = drive.fit(at, (b) => Object.entries(I.regions).reduce((n, [key, r]) => {
    const [i, j] = key.split('_').map(Number);
    return n + (r.n.roads || 0) * over(i, b.minX, b.maxX) * over(j, b.minZ, b.maxZ);
  }, 0));
  await Promise.all(Object.keys(I.regions).filter((key) => { const [i, j] = key.split('_').map(Number); return over(i, fit.minX, fit.maxX) && over(j, fit.minZ, fit.maxZ); }).map((key) => map.get(key)));
  const city = structuredClone(map.assemble()), near = drive.configure(city, at, fit);
  if (city.ends) city.ends = city.ends.filter((e) => near(e.p));
  return city;
}

export function areaDrive(game, { key, saved, area = null, retry = false }) {
  const resume = saved === null ? null : checkpoint(key, saved);
  area ||= retry ? { ...AREA.small, reach: AREA.retry } : AREA.small;
  let minX, minZ, maxX, maxZ;
  const outside = (x, z) => x < minX || z < minZ || x > maxX || z > maxZ;
  let moving = false;
  if (resume) {
    game.time = String(resume.hours);
    game.params.set('time', game.time);
    if (resume.surface) game.params.set('surface', resume.surface);
    if (resume.start) game.params.set('start', resume.start);
    else game.params.delete('start');
    game.params.delete('to');
    if (resume.to) game.params.set('to', resume.to);
    if (resume.city) game.params.set('route', 'city');
    else game.params.delete('route');
  }

  function move(x, z, heading, y, to, city, start) {
    if (moving) return;
    const { world, shell } = game;
    const drive = { at: Date.now(), url: location.href, x: x + world.offset.x, z: z + world.offset.z,
      heading, y, hours: world.atmo.hours, to, city, start, small: area.reach <= AREA.small.reach,
      surface: shell.rows.querySelector('#ui-shell-pavement')?.value };
    history.replaceState({ ...history.state, [key]: drive }, '');
    moving = true;
    // Let the old GPU resources go before allocating the next scene. Only
    // active driving or an explicit destination selection can transition.
    shell.pause('travel');
    location.reload();
  }

  return {
    resume,
    /** The area's box round `at`: ahead of the car, smaller while `count(box)` finds more roads in it than the crowd. */
    fit(at, count) {
      if (import.meta.env?.DEV && !resume && game.drives?.box) return { ...game.drives.box };
      // Leave room behind for a U-turn and put more of the budget ahead
      // of the car. A failed load gets a smaller region even on an iPad.
      const ahead = retry ? 320 : 640, x = at.x - Math.sin(at.heading) * ahead, z = at.z - Math.cos(at.heading) * ahead;
      const box = (r) => ({ minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r });
      let reach = area.reach;
      // Downtown packs many more ways into one kilometre than the suburbs.
      // Budget those ways before the road solver allocates its working graph.
      while (reach > 1500 && count(box(reach)) > area.crowd) reach -= 200;
      return box(reach);
    },
    configure(map, at, fit = null) {
      if (resume) Object.assign(at, { x: resume.x, z: resume.z, heading: resume.heading });
      const { x, z } = at, b = map.bounds;
      this.bounds = { minX: b.minX - x, maxX: b.maxX - x, minZ: b.minZ - z, maxZ: b.maxZ - z };
      // Keep every crossing in the overview, even far beyond the 3D scenery.
      // prepareMapData shifts and merges the local roads in place.
      this.roads = map.roads.map(r => ({ c: r.c, n: r.n, o: r.o, b: r.b, l: r.l,
        p: r.p.map(([a, b]) => [a - x, b - z]) }));
      const box = map.bounds = fit || this.fit(at, (b) => map.roads.reduce((n, r) => n +
        r.p.some(p => p[0] > b.minX && p[0] < b.maxX && p[1] > b.minZ && p[1] < b.maxZ), 0));
      const overlap = 440;
      minX = box.minX - x + overlap; maxX = box.maxX - x - overlap;
      minZ = box.minZ - z + overlap; maxZ = box.maxZ - z - overlap;
      const near = ([a, b]) => a >= box.minX && a <= box.maxX && b >= box.minZ && b <= box.maxZ;
      // Keep whole ways and rings, including long spans that cross the box
      // without either endpoint in it. Preserve junction indices and decks.
      const intersects = ({ p }) => p.some(near) || (p.some(v => v[0] >= box.minX) && p.some(v => v[0] <= box.maxX)
        && p.some(v => v[1] >= box.minZ) && p.some(v => v[1] <= box.maxZ));
      for (const k of ['rail', 'parks', 'parking', 'plazas', 'pads', 'water', 'buildings', 'roads']) {
        if (map[k]) map[k] = map[k].filter(intersects);
      }
      for (const k of ['trees', 'signals', 'lamps']) if (map[k]) map[k] = map[k].filter(near);
      return near;
    },
    minimap(data) {
      const rails = (data.roads || []).flatMap((p, i) => data.roadClasses?.[i] === 'rail' ? [p] : []); // (a city's own: the area's)
      return { ...data, maxDim: 1536, bounds: this.bounds, roads: [...this.roads.map(r => r.p), ...rails],
        roadClasses: [...this.roads.map(r => r.c), ...rails.map(() => 'rail')], roadLanes: [...this.roads.map(r => roadStyle(r).lanes), ...rails.map(() => 0)] };
    },
    jump(dest) {
      const [x, z] = dest.p;
      if (!outside(x, z)) return false;
      move(x, z, dest.h, 1e4, null, false, dest.id || dest.name.toLowerCase().replaceAll(' ', '-'));
      return true;
    },
    update(p, heading, target, city) {
      if (game.shell.state !== 'playing' || !outside(p.x, p.z)) return;
      const to = target && (target.id || target.name.toLowerCase().replaceAll(' ', '-'));
      move(p.x, p.z, heading, p.y, to, city);
    },
    ready() {
      if (!resume) return;
      const state = { ...history.state };
      delete state[key];
      history.replaceState(state, '');
      game.placeCar(0, 0, resume.heading, resume.y);
      game.rig.snap();
      game.shell.startButton.textContent = 'Continue';
    },
  };
}
