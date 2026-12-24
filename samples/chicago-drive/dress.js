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

export const MAP_URL = `${(import.meta.env && import.meta.env.BASE_URL) || '/'}chicago/map/city.json`; // Node (test/world-bridges.mjs): no env
/** MapWorld roads: the world standard's bridge rules decide the decks (section 2; the map's own edits: map-edits.json), the
 *  river's bridges are movable bridges at street level (no more height over the water than over land); the railways
 *  cross the streets on steel girder decks (standard 2.1d: the tracks out of LaSalle Street Station over Harrison and Polk); worn roads. */
export const CHI_ROADS = { bridgeRules: true, bascule: true, rail: 'steel', wear: true };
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
export async function chicagoWorld({ camera, S, params, desk = false, flag = (k) => params.has(k) }) {
  return {
    filler: !params.has('nofiller'),
    // Navy Pier and the water works' park east of the box: open, so the context ring builds no lots there (bake frame)
    clearZones: [[1700, -1280, 260], [1750, -1070, 200], [2050, -1070, 200], [2350, -1070, 200], [2580, -1070, 150]].map(([x, z, r]) => ({ x, z, r })),
    atmosphere: { camera, shadows: S.shadows, sun: CHICAGO_SUN, looks: clearLooks(), maxCasterHeight: 450 },
    waterLevel: -3, // the river runs between walls about 3 m below the street
    // the world origin: Lake Street at Dearborn (bake frame), pinned so the bench poses and the start stay put when the box changes
    spawn: { at: { x: 81.25, z: -362.2, heading: -1.5677, name: 'West Lake Street' } },
    // the Loop: older masonry (the commercial-style blocks, terracotta) beside steel and glass, no Victorian rows;
    // shop fronts on most street-facing ground floors
    buildings: { style: { oldProb: () => 0.5, victorianProb: () => 0.01, storeProb: { prewar: 0.85, other: 0.7, curtain: 0.6 }, kitMix: KIT_WEIGHTS } }, // (kitMix: which of the building kit's designs it wears)
    // bridges by the standard; worn roads (the city kit applies wear on the desktop tier) with depth: lips at patches,
    // potholes, manhole covers and kerb inlets as geometry (WORLD_STANDARD 10; ?norelief: flat)
    roads: { ...CHI_ROADS, relief: !flag('norelief') },
    verge: true, // grass or concrete beside every road, kerbed islands behind the exits' gores (WORLD_STANDARD 6)
    // concrete flags and tree pits, mown lawns, car parks in bays, chipped kerbs, leaves and grit in the gutters
    // (WORLD_STANDARD 7 and 10; ?noground, ?noworn, ?nolitter leave them out)
    ground: { walk: WALK, lawn: true, lots: true, worn: !flag('noworn'), litter: !flag('nolitter'), blades: desk && !flag('noblades') },
    // desktop: the northern streets' own trees and planting on the plant sheet (Vegetation.js 'north'; ?noplants: the old ones)
    vegetation: { ...await plantSheet({ desk, flag, camera }, 'north', `${import.meta.env.BASE_URL}nyc/plants/sheet.webp`) },
    streaming: { far: true }, // the city past the streamed tiles as a box per building (world/FarBuildings.js; ?nofar)
  };
}

/** The grade: cool and crisp. The day keyframes with a cooler white balance, a little more contrast, less vignette. */
export function chicagoPostFX({ S }) {
  const grade = DEFAULT_GRADE.map((g) => (g.el < 10 ? g : { ...g, wb: [0.975, 0.995, 1.035], con: g.con + 0.03, sat: g.sat * 0.97, vig: 0.2, sh: [-0.006, 0.0, 0.01] }));
  return {
    grade, ao: { radius: 1.2, thickness: 1.2, samples: 6, maxPixels: 0.3e6 },
    look: { aoLit: 0.75, aoTint: [0, 0.02, 0.05] },
    ...(S.postfx.aa === 'taa' || S.postfx.taa ? { taa: { ...(S.postfx.taa || {}), sharpen: 0.25 } } : {}),
  };
}

/** The car's start: Lake Street (one way, eastbound) under the L at Dearborn, 240 m before Wabash, where the L turns
 *  south and Wabash runs north to its bridge over the river. */
export function chicagoStart({ world }) {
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

export async function dressChicago(game) {
  const { world, scene, renderer, physics, flag, desk } = game;
  const el = flag('noel') ? null : buildEl({ world, physics, scene, renderer, rails: desk }); // phones: no rails (a third of its triangles)
  if (el) console.info('[chicago] L', el.stats);
  // the road's albedo: with no photo sets the asphalt is the kit's procedural canvas alone (about 0.03, a tyre's), made
  // as a patch layer under a photo set; x3 gives a dry street's mid grey (about 0.09). Lane paint is mixed in after, unchanged
  if (world.mat && world.mat.road) world.mat.road.color.setRGB(3.15, 3, 2.8); // a touch warm: dry asphalt, not the sky's blue
  // the traffic's paint picks up the clear sky
  if (world.traffic && world.traffic.material) world.traffic.material.envMapIntensity = 1.4;
  return { el, info: () => (el ? `L ${el.stats.bents} bents` : 'no L') };
}
