// Chicago's look on the city kit (samples/shared/city-game.js): a clear cold late morning. A low autumn sun from the
// south-south-east (crisp shadows down the north-south streets), a hard blue sky with few clouds and little haze, a
// cool neutral grade; steel and glass towers beside older masonry (the engine's building styles, more pre-war than
// Midtown's glass); the river 3 m below the street between walls, grey-green, and Lake Michigan east of the shore
// (both from tools/bake-lake-el.mjs: MapWorld land polygons, so the engine's water, seawalls and rock banks); the L
// (el.js) over Lake, Wabash, Van Buren and Wells. Also the car's start: Lake Street under the L, heading east for
// Wabash, which runs north to its bridge over the river (about 25 s).
import { DEFAULT_LOOKS } from '@vibe/engine/render';
import { DEFAULT_GRADE } from '@vibe/engine';
import { KIT_WEIGHTS } from './kit-mix.js';
import { plantSheet } from '../shared/plant-sheet.js';
import { buildEl } from './el.js';
import { buildGate } from './gate.js';
import { inLoop } from './districts.js';

export const MAP_URL = `${(import.meta.env && import.meta.env.BASE_URL) || '/'}chicago/map/city.json.gz`; // Node (test/world-bridges.mjs): no env
/** MapWorld roads: the world standard's bridge rules decide the decks (section 2; the map's own edits: map-edits.json), the
 *  river's bridges are movable bridges at street level (no more height over the water than over land); the railways
 *  cross the streets on steel girder decks (standard 2.1d: the tracks out of LaSalle Street Station over Harrison and Polk); worn roads. */
export const CHI_ROADS = { bridgeRules: true, cut: { at: [81.25, -362.2] }, bascule: true, rail: 'steel', wear: true };
// the sun in late October over the Loop (41.9 N): up at 7.2, down at 17.9, 36 deg at noon; 10.75 h is late morning
export const CHICAGO_SUN = { rise: 7.2, set: 17.9, maxElevation: 36, nightDepth: 35, nightRate: 13, azimuthStart: 108, azimuthSpan: 144 };
export const MORNING = 10.75;

/** The engine's day looks, clearer: a deeper blue (less turbidity), few clouds, thin cirrus, little haze. */
function clearLooks() {
  return DEFAULT_LOOKS.map((k) => (k.el < 9 ? k : { ...k, turb: k.turb * 0.82, haze: k.haze * 0.55, mist: k.mist * 0.45, cover: 0.12, cirrus: 0.16 }));
}

// the sidewalks (world/Ground.js walkStyle): 5 ft flags of pale concrete, concrete kerbs, tree pits
const WALK = { flag: 1.524, kerb: 'concrete', tone: [0.39, 0.385, 0.37] };

/** MapWorld's look options: the sun, the river level, the buildings. */
export async function chicagoWorld({ camera, S, params, desk, area, flag = (k) => params.has(k) }) {
  // desktop: the northern streets' own trees and planting on the plant sheet (Vegetation.js 'north'; ?noplants: the old ones)
  const plants = await plantSheet({ desk, flag, camera }, 'north', `${import.meta.env.BASE_URL}nyc/plants/sheet.webp`);
  return {
    filler: false, // past the outline the edge's own houses, shops and canopy stand (edges)
    // the roads closed where they leave the map, a fence between them, the land going on past it (world/Edges.js; ?noedges)
    edges: flag('noedges') ? false : { inset: 6, thin: !desk },
    atmosphere: { camera, shadows: S.shadows, sun: CHICAGO_SUN, looks: clearLooks(), maxCasterHeight: 450 },
    waterLevel: -3, // the river runs between walls about 3 m below the street
    // the world origin: Lake Street at Dearborn (bake frame), pinned so the bench poses and the start stay put when the box changes
    spawn: { at: { x: 81.25, z: -362.2, heading: -1.5677, name: 'West Lake Street' } },
    // the Loop: older masonry (the commercial-style blocks, terracotta) beside steel and glass, no Victorian rows;
    // shop fronts on most street-facing ground floors
    buildings: { style: { oldProb: (x, z) => (inLoop(x, z) ? 0.5 : z > -3300 && z < -1100 && x > -900 ? 0.55 : 0.7), victorianProb: (x, z) => (inLoop(x, z) ? 0.01 : 0.08), storeProb: { prewar: 0.85, other: 0.7, curtain: 0.6 }, kitMix: KIT_WEIGHTS } }, // (kitMix: which of the building kit's designs it wears)
    // bridges by the standard; worn roads (the city kit applies wear on the desktop tier) with depth: lips at patches,
    // potholes, manhole covers and kerb inlets as geometry (WORLD_STANDARD 10; ?norelief: flat)
    roads: { ...CHI_ROADS, relief: !flag('norelief') },
    verge: true, // grass or concrete beside every road, kerbed islands behind the exits' gores (WORLD_STANDARD 6)
    // concrete flags and tree pits, mown lawns, car parks in bays, chipped kerbs, leaves and grit in the gutters
    // (WORLD_STANDARD 7 and 10; ?noground, ?noworn, ?nolitter leave them out)
    ground: { walk: WALK, lawn: true, lots: true, worn: !flag('noworn'), litter: !flag('nolitter'), blades: desk && !flag('noblades') },
    vegetation: { max: 120000, impostorCell: 1400, ...(plants || { mix: { garden: [['round', 0.4], ['oak', 0.35], ['planeB', 0.25]] } }), // (no palms or cypresses in its gardens)
      ...(!desk && { thinTo: 45000 }) }, // the street trees and the parks' (districts.js), about 86,000: only those near are drawn as models
    // (a city this wide: road surface in sections, on a phone only the near ones and the sidewalks near; far buildings
    // in smaller squares; the raster's far pages packed)
    streaming: { far: { cell: desk ? 1300 : 1100, trim: !desk }, rasterRadius: desk ? 900 : 820, roadTile: desk ? 1024 : 512, roadCell: 256, shellCell: 40,
      ...(desk && { maxReach: 650, openRadius: 800, streamColliders: true, keep: 110, detailMargin: 70, detailKeep: 50 }), ...(!desk && !area && { roadRadius: 1100, roadKeep: 160, walkCell: 320, walkRadius: 380, maxReach: 500, openRadius: 350, detailKeep: 70, detailMargin: 85, keep: 140 }) }, // the city past the streamed tiles as a box per building (world/FarBuildings.js; ?nofar)
  };
}

/** The grade: clear and crisp. The day keyframes a touch cooler, a little more contrast, less vignette. */
export function chicagoPostFX({ S }) {
  const grade = DEFAULT_GRADE.map((g) => (g.el < 10 ? g : { ...g, wb: [1.0, 1.0, 1.0], con: g.con + 0.04, vig: 0.2, sh: [-0.002, 0.001, 0.004] }));
  return {
    grade, ao: { radius: 1.2, thickness: 1.2, samples: 6, maxPixels: 0.3e6 },
    look: { aoLit: 0.75, aoTint: [0, 0.02, 0.05] },
    ...(S.postfx.aa === 'taa' || S.postfx.taa ? { taa: { ...(S.postfx.taa || {}), sharpen: 0.25 } } : {}),
  };
}

/** The car's start: Lake Street (one way, eastbound) under the L at Dearborn, 240 m before Wabash, where the L turns
 *  south and Wabash runs north to its bridge over the river. */
export function chicagoStart(game) {
  const { world } = game, place = startPlaces(game);
  if (place) return place;
  let best = null, bd = Infinity;
  const want = { x: 40 - world.offset.x, z: -362 - world.offset.z }; // bake frame: Lake Street at Dearborn
  for (const r of world.data.roads) {
    if (!r || !/^(West|East) Lake Street$/.test(r.n || '') || !r.o || !r.p) continue;
    for (let i = 0; i < r.p.length - 1; i++) {
      const a = r.p[i], b = r.p[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
      for (let t = 0; t < L; t += 4) {
        const x = a[0] + dx * t, z = a[1] + dz * t, d = Math.hypot(x - want.x, z - want.z);
        if (d < bd) { bd = d; best = { x: x - dz * 1.8, z: z + dx * 1.8, h: Math.atan2(-dx, -dz) }; } // a lane right of the centreline
      }
    }
  }
  if (!best) { const sp = world.getSpawn(); best = { x: sp.position.x, z: sp.position.z, h: sp.headingRad }; }
  return best;
}

/** The map's named places (area.json `starts`) on the start and pause cards too (the full map has them with routes:
 *  main.js `travel`): a pick moves the car there, on a phone by loading the area round it. The place picked last is
 *  where the next drive starts, unless the link names one. */
function startPlaces(game) {
  const { world, shell, area, picked } = game, places = world.starts || [];
  if (places.length < 2 || !shell || !shell.addSelect) return null;
  const at = (name) => { const p = places.find((q) => q.name === name); return p && { x: p.p[0], z: p.p[1], h: p.h }; };
  shell.addSelect('place', 'Start at', places.map((p) => [p.name, p.name]), { start: true });
  // (the spawn is the world's origin: a place asked for by link stands there)
  const here = picked || area ? places.reduce((a, b) => (Math.hypot(...b.p) < Math.hypot(...a.p) ? b : a)) : null;
  if (here) shell.settings.set('place', here.name);
  let now = shell.settings.get('place');
  shell.settings.on('place', (name) => { const p = at(name); if (name === now || !p || !game.placeCar) return; now = name; if (area && area.jump(places.find((q) => q.name === name))) return; game.start = p; game.placeCar(p.x, p.z, p.h); game.rig.snap(); });
  return !here && !game.params.has('bench') && now !== places[0].name ? at(now) : null;
}

export async function dressChicago(game) {
  const { world, scene, renderer, physics, flag, desk } = game;
  const openTrack = import.meta.env?.DEV && game.drives?.active?.id === 'chi-el' && game.drives.line;
  const el = flag('noel') ? null : buildEl({ world, physics, scene, renderer, rails: desk, openTrack }); // phones: no rails (a third of its triangles)
  if (el) console.info('[chicago] L', el.stats);
  // the road's albedo: with no photo sets the asphalt is the kit's procedural canvas alone (about 0.03, a tyre's), made
  // as a patch layer under a photo set; x3 gives a dry street's mid grey (about 0.09). Lane paint is mixed in after, unchanged
  if (world.mat && world.mat.road) world.mat.road.color.setRGB(3.15, 3, 2.8); // a touch warm: dry asphalt, not the sky's blue
  // the traffic's paint picks up the clear sky
  if (world.traffic && world.traffic.material) world.traffic.material.envMapIntensity = 1.4;
  if (!flag('nogate')) buildGate({ world, physics, scene });
  const near = () => el && el.update(game.camera.position.x, game.camera.position.z);
  if (el) { const c = game.start || game.player?.vc?.position; if (c) el.update(c.x, c.z); }
  return { el, update: near, beforeRender: near, info: () => (el ? `L ${el.stats.bents} bents, ${el.stats.built} of ${el.stats.cells} squares` : 'no L') };
}
