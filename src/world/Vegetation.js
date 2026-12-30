// Vegetation renderer. Props.js decides WHERE trees go; this module decides what they look like.
// Contract (keep it): buildTreeMeshes(placements, { groundAt, colliders, seed, rules, mix, foliageLight, species, leaves, hero, leafTint })
//   placements: [{ x, z, s (scale 0.7..1.5), hue (0..1 random), kind: 'osm'|'street'|'park',
//                  ctx: { road?: name, cls?: road class, side?, dx?, dz?, park?: park kind (an 'osm' tree with a park
//                  kind takes that park's mix) } }]
//   rules (optional, the game's species rules per road): [{ road: RegExp | (name) => bool, species: 'palm',
//          share: 0..1 (street trees of that road get `species` with this probability, else `other`), other?,
//          radius: m (OSM tree nodes within this distance of such a street tree get `species` with p = share) }]
//          - first matching rule wins; none by default (every street uses the per-class mixes).
//   mix (optional): overrides of the species mixes (MIX keys: residential, minor, major, osm, forest, park, garden, open)
//   species (optional, default 'default'): the species set, 'default', 'southeast', 'subtropical' or 'north' (VegModels.js; each
//          its own mixes). The last two wear a plant sheet (`leaves`: tools/blender/vegetation/plant_sheet.py):
//          a trunk, limbs, sprays and leaves of their own per species, a hero level, and planting in place of the round
//          shrubs and grass (VegPlants.js); their fades reach at most SHEET_REACH times the plain distances
//   plantSheet (optional): a plant sheet for the planting alone, beside another set's trees (its own second atlas); that
//          set's fades and shadows are then a plant sheet's too (SHEET_REACH, the shadow from the far level)
//   planting (optional, with a plant sheet): [[x, z, 'hedge' | 'clump' | 'tuft', scale, yaw, tile?, height?], ...] placed by the
//          game or by Props.js (a tile of the sheet: 0 and 1 the flowering shrubs, 2 leaves only, 3 grass)
//   leaves (optional): an image of baked branches for the atlas's leaf regions (VegTextures.js makeVegAtlas)
//   hero (optional, not in 'default'): a hero level within HERO_FADE of the camera (VegModels.js crown), cross-faded
//          with the regular level by complementary dither
//   leafTint (optional): a species' own leaf colour where it has no season tint, { round: [r, g, b, weight] }: like the
//          season tints, the leaf's luminance x rgb x 2.4 mixed in by weight (a city's climate or light: Miami's dusk)
//   reach (optional, default 1): every fade distance (trees, hero level, shrubs, grass) times this (MapWorld `reach`)
//   max (optional, default 12000): the most trees drawn; the placements past it are left out
//   thinTo (optional): about as many trees, taken evenly over the map where more are placed (thinned: by a hash of the
//   place, so a tree stays or goes the same on every load), instead of a list cut off at max
//   impostorCell (m, optional): batch distant trees by location and size the near buffers by local density
//   keep(x, z) (optional): omit a tree, its collider and pit without changing the species of its neighbours
//   occlusion (optional, with view): an OcclusionCuller; the trees hidden behind its walls are not submitted to the view
//   view (optional): the main perspective camera. Only trees inside its padded frustum are submitted to
//   the colour pass. Shadow maps and other cameras retain the full surrounding stand.
//   undergrowth (optional): the trees of a freeway verge's woods (park kind 'wood') stand in shrub masses and tall grass
//   micro (optional): createMicroDetail's (render/MicroDetail.js, MapWorld `micro`): bark's fibres and fine cracks within a few metres
//   returns { group: THREE.Object3D|null, count, update(dt, camPos, darkness, time) }
//
// Species (all procedural, see VegModels.js): London plane (2 variants), ficus/Brisbane-box-like round tree,
// coast live oak, Canary Island date palm, Monterey cypress, pine; plus park shrubs and grass tufts.
// Autumn / flowering colour variants via a per-instance tint.
// LOD: per-species InstancedMesh holds only trees within ~220 m of the camera (re-partitioned when the camera
// moves > 20 m; with the hero level 205 m, every 10 m); every tree also has a baked billboard impostor (one instanced
// draw for all species). The two cross-fade with complementary screen-space dither between 150 and 185 m, so nothing
// pops. Near trees cast alpha-tested shadows (custom depth material with the same wind), each shadow map only those
// whose crown reaches its box across the sun (the near set ordered by it, shadowCount); impostors don't.
import * as THREE from 'three';
import { mulberry32, hashStr } from './geom.js';
import { makeVegAtlas, makeSheetAtlas, VEG_REGIONS, VEG_ATLAS_SIZE } from './VegTextures.js';
import { planting } from './VegPlants.js';
import { getVegModels, SPECIES as SPECIES_DEFAULT, SPECIES_SE, SPECIES_SUBTROPICAL, SPECIES_NORTH } from './VegModels.js';
import { createVegMaterial, createImpostorMaterial, applyFoliageLighting } from './VegMaterials.js';
import { bakeImpostors as bakeAtlas, bakeImpostorsLater, impostorViews, DEFAULT_RINGS } from '../render/Impostors.js';
import { shadowCount } from './ShadowPasses.js';
import { movingCaster } from '../render/ShadowCache.js';
import { applyPatches } from '../render/MaterialPatches.js';
import { microDetail } from '../render/MicroDetail.js';
import { visiblePrefix } from '../render/Culling.js';

// Tree impostor bake: the engine's generic baker (render/Impostors.js). Every species is rendered from 20
// directions (8 azimuths at 10 and 45 deg elevation, 4 at 80 deg) into an albedo atlas (sRGB, AO baked, alpha)
// and an object-space normal atlas, in a short-lived offscreen WebGL context.
export const IMP_VIEWS = 20;
const VIEWS = impostorViews(DEFAULT_RINGS);
export function impostorView(v) { return VIEWS[v]; }
/**
 * models: [{ geo, center: Vector3, radius }] in species order. atlasLevels: mip levels of the foliage atlas.
 * Returns { albedo, normal, layout: {cols, cellU, cellV, pad} } or null if WebGL is unavailable.
 * @param {{ cols?: number, cellPx?: number, texSize?: number, ss?: number }} [size]
 */
export function bakeVegImpostors(models, atlasLevels, size = {}) {
  return bakeAtlas(models, treeBakeOptions(atlasLevels, size));
}

function treeBakeOptions(map, { cols = 12, cellPx = 170, texSize = 2048, ss = 2 } = {}) {
  return { rings: DEFAULT_RINGS, map, cols, cellPx, texSize, ss, label: 'trees', name: 'vegImpostor', failNote: ', near-only vegetation' };
}

function treeViews(names, models, atlas, smallAtlas, bake) {
  const trees = names.map(name => ({ geo: models[name].geo }));
  const size = smallAtlas ? { texSize: 1024, cellPx: 85, ss: 1 } : names.length > 7 ? { cols: 13, cellPx: 157 } : undefined;
  return bake(trees, treeBakeOptions(atlas.levels, size));
}

// The distant views depend only on the species and leaves. Make them
// before placement when another scene shares the main thread. A failed
// bake still supplies the leaf texture for the near models.
export async function prepareTreeViews({ species = 'default', leaves = null, smallAtlas = false }, seed = 1) {
  if (typeof document === 'undefined') return null;
  const set = SETS[species] || SETS.default;
  const models = getVegModels(SETS[species] ? species : 'default');
  const atlas = set.sheet ? makeSheetAtlas(leaves) : makeVegAtlas(seed + 3, leaves);
  const baked = await treeViews(set.species, models, atlas, smallAtlas, bakeImpostorsLater);
  return { atlas, baked };
}

export const MAX_TREES = 12000;
const MAX_SHRUBS = 6000, MAX_GRASS = 24000;
// The shader moves a unit quad to the tree's centre and turns it to face the
// camera. Give each cell bounds for the *rotated* quads, not the unit plane.
// No per-frame copies. All original instance values survive, including tint.
export function impostorBatches(geometry, species, cell) {
  if (!(cell > 0) || !geometry.instanceCount) return [geometry];
  const cells = new Map(), { iPos, iScl } = geometry.attributes;
  for (let i = 0; i < geometry.instanceCount; i++) {
    const k = Math.floor(iPos.getX(i) / cell) + ',' + Math.floor(iPos.getZ(i) / cell);
    let slots = cells.get(k);
    if (!slots) cells.set(k, slots = []);
    slots.push(i);
  }
  if (cells.size <= 1) return [geometry];
  const result = [], p = new THREE.Vector3(), ball = new THREE.Sphere();
  for (const slots of cells.values()) {
    const g = new THREE.InstancedBufferGeometry(), box = new THREE.Box3();
    g.setIndex(geometry.index);
    for (const [name, a] of Object.entries(geometry.attributes)) {
      if (!a.isInstancedBufferAttribute) { g.setAttribute(name, a); continue; }
      const from = slots[0], together = slots[slots.length - 1] - from === slots.length - 1; // (byCell: a part of the arrays, no copy)
      const b = new THREE.InstancedBufferAttribute(together ? a.array.subarray(from * a.itemSize, (from + slots.length) * a.itemSize) : new a.array.constructor(slots.length * a.itemSize), a.itemSize, a.normalized);
      if (!together) for (let i = 0; i < slots.length; i++) b.copyAt(i, a, slots[i]);
      g.setAttribute(name, b);
    }
    for (const i of slots) {
      const s = species[iScl.getZ(i)], h = iScl.getY(i), w = iScl.getX(i);
      // Maximum distance from the trunk base to any corner, including
      // horizontal displacement of an asymmetric tree's bounding sphere.
      const radius = Math.hypot(s.cx*w, s.cy*h, s.cz*w) + s.r*Math.hypot(w, h);
      g.userData.reach = Math.max(g.userData.reach || 0, radius);
      ball.set(p.fromBufferAttribute(iPos, i), radius);
      box.union(ball.getBoundingBox(_impostorBounds));
    }
    g.boundingBox = box;
    g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    g.instanceCount = slots.length;
    result.push(g);
  }
  return result;
}
const _impostorBounds = new THREE.Box3();
/** The trees' arrays [array, numbers a tree], at places P (x, y, z, w), put cell by cell as impostorBatches takes them (each cell's in their order). */
function byCell(P, n, cell, arrays) {
  const cells = new Map(), of = new Uint32Array(n), at = [];
  for (let i = 0; i < n; i++) {
    const k = Math.floor(P[i * 4] / cell) * 4194304 + Math.floor(P[i * 4 + 2] / cell); // (a cell's number: cells are tens of metres)
    let c = cells.get(k);
    if (c === undefined) { cells.set(k, c = at.length); at.push(0); }
    at[of[i] = c]++;
  }
  let sum = 0; for (let c = 0; c < at.length; c++) { const m = at[c]; at[c] = sum; sum += m; }
  for (let i = 0; i < n; i++) of[i] = at[of[i]]++; // where tree i goes
  for (const [A, size] of arrays) { const old = A.slice(); for (let i = 0; i < n; i++) for (let k = 0, s = i * size, d = of[i] * size; k < size; k++) A[d + k] = old[s + k]; }
}
/** Tree i as matrix k of D: turned by its quaternion in Q (parts of Q16), w wide and h high at (x, y, z) (Matrix4.compose). */
function treeAt(D, k, Q, i, w, h, x, y, z) {
  const t = k * 16, a = Q[i * 4] / Q16, b = Q[i * 4 + 1] / Q16, c = Q[i * 4 + 2] / Q16, d = Q[i * 4 + 3] / Q16, a2 = a + a, b2 = b + b, c2 = c + c;
  const xx = a * a2, xy = a * b2, xz = a * c2, yy = b * b2, yz = b * c2, zz = c * c2, wx = d * a2, wy = d * b2, wz = d * c2;
  D[t] = (1 - (yy + zz)) * w; D[t + 1] = (xy + wz) * w; D[t + 2] = (xz - wy) * w; D[t + 3] = 0;
  D[t + 4] = (xy - wz) * h; D[t + 5] = (1 - (xx + zz)) * h; D[t + 6] = (yz + wx) * h; D[t + 7] = 0;
  D[t + 8] = (xz + wy) * w; D[t + 9] = (yz - wx) * w; D[t + 10] = (1 - (xx + yy)) * w; D[t + 11] = 0;
  D[t + 12] = x; D[t + 13] = y; D[t + 14] = z; D[t + 15] = 1;
}
/** Item i of A (4 numbers: its turn about Y, its size along, up and across) standing at (x, y, z), as matrix k of D. */
function mat4At(D, k, A, i, x, y, z) {
  const t = k * 16, s = i * 4, c = Math.cos(A[s]), n = Math.sin(A[s]), a = A[s + 1], b = A[s + 3];
  D[t] = c * a; D[t + 1] = 0; D[t + 2] = -n * a; D[t + 3] = 0;
  D[t + 4] = 0; D[t + 5] = A[s + 2]; D[t + 6] = 0; D[t + 7] = 0;
  D[t + 8] = n * b; D[t + 9] = 0; D[t + 10] = c * b; D[t + 11] = 0;
  D[t + 12] = x; D[t + 13] = y; D[t + 14] = z; D[t + 15] = 1;
}

const SHEET_REACH = 1.15;                   // a plant sheet's species: the most their fades take of `reach`
const PLANT_F = { clump: { start: 55, end: 75 }, hedge: { start: 70, end: 95 }, tuft: { start: 34, end: 48 } };
const TREE_F = { start: 150, end: 185 };   // fades (m) at reach 1
const SHRUB_F = { start: 95, end: 125 };
const GRASS_F = { start: 48, end: 68 };
const HERO_F = { start: 30, end: 42 };
// the micro detail's bark (render/MicroDetail.js): across, the strip's share of the way round (VegModels.js tube: once round
// a trunk, 0.6 and 0.3 round a limb and a twig) x 2.5 m, whole tiles of 0.5 m round a trunk; along, the strip's 1000 px = 9 m
const BARK_UV = (() => {
  const S = VEG_ATLAS_SIZE, [a, b, c] = ['barkPlane', 'barkDark', 'barkPalm'].map((k) => VEG_REGIONS[k]), x = `vMapUv.x * ${S}.0`;
  const pick = (f) => `(${x} < ${a.x + a.w + 8}.0 ? ${f(a)}.0 : ${x} < ${b.x + b.w + 8}.0 ? ${f(b)}.0 : ${f(c)}.0)`;
  return `vec2((${x} - ${pick((r) => r.x)}) * 2.5 / ${pick((r) => r.w)}, (vMapUv.y * ${S}.0 - ${a.y}.0) * ${(9 / a.h).toFixed(4)})`;
})();
const SHEET_BARK_UV = (() => { // (a plant sheet's four strips: two by two at the right)
  const S = VEG_ATLAS_SIZE;
  return `vec2((vMapUv.x * ${S}.0 - (vMapUv.x * ${S}.0 < 1884.0 ? 1740.0 : 1892.0)) * 2.5 / 136.0, mod(vMapUv.y * ${S}.0 - 12.0, 1024.0) * 0.009)`;
})();
const MARGIN = 35;          // near-set radius = fade end + margin (camera may move this far before a re-partition lands)
const REPART_DIST = 20;     // metres of camera travel that trigger a re-partition
const HERO_MARGIN = 10;     // with a hero level: its set reaches HERO_FADE.end + this, re-partitioned every this many metres

const TINTS = {
  autumn: [[1.0, 0.74, 0.2], [1.0, 0.5, 0.12], [0.88, 0.27, 0.12]],
  flower: [[0.66, 0.5, 1.0], [1.0, 0.56, 0.74], [1.0, 0.94, 0.86]],
};
const MIX = {
  residential: [['planeA', 0.3], ['planeB', 0.2], ['round', 0.5]],
  minor: [['planeA', 0.35], ['planeB', 0.25], ['round', 0.4]],
  major: [['planeA', 0.45], ['planeB', 0.35], ['round', 0.2]],
  osm: [['planeA', 0.3], ['planeB', 0.25], ['round', 0.33], ['oak', 0.12]],
  forest: [['pine', 0.45], ['cypress', 0.4], ['oak', 0.15]],
  park: [['cypress', 0.22], ['pine', 0.18], ['oak', 0.25], ['planeA', 0.12], ['planeB', 0.08], ['round', 0.15]],
  garden: [['round', 0.35], ['oak', 0.2], ['planeB', 0.15], ['cypress', 0.15], ['palm', 0.15]],
  open: [['oak', 0.3], ['round', 0.3], ['planeA', 0.2], ['cypress', 0.1], ['pine', 0.1]],
};
// the South-East: willow and water oaks along the streets, crape myrtles and magnolias between, loblolly pine woods
const MIX_SE = {
  residential: [['willowOak', 0.4], ['waterOak', 0.25], ['crapeMyrtle', 0.2], ['magnolia', 0.1], ['dogwood', 0.05]],
  minor: [['willowOak', 0.45], ['waterOak', 0.25], ['crapeMyrtle', 0.18], ['magnolia', 0.12]],
  major: [['willowOak', 0.55], ['waterOak', 0.2], ['crapeMyrtle', 0.15], ['magnolia', 0.1]],
  osm: [['willowOak', 0.34], ['waterOak', 0.22], ['crapeMyrtle', 0.16], ['magnolia', 0.12], ['dogwood', 0.06], ['loblolly', 0.1]],
  forest: [['loblolly', 0.5], ['waterOak', 0.2], ['willowOak', 0.15], ['dogwood', 0.1], ['magnolia', 0.05]],
  park: [['willowOak', 0.3], ['waterOak', 0.2], ['magnolia', 0.15], ['dogwood', 0.15], ['loblolly', 0.1], ['crapeMyrtle', 0.1]],
  garden: [['crapeMyrtle', 0.3], ['dogwood', 0.25], ['magnolia', 0.25], ['waterOak', 0.2]],
  open: [['willowOak', 0.3], ['waterOak', 0.3], ['loblolly', 0.25], ['magnolia', 0.15]],
  bed: [['loblolly', 0.6], ['crapeMyrtle', 0.4]], // (a freeway's planted beds, FreewayBeds.js: two kinds, the lightest near the camera)
};
// South Florida: palms down the avenues, live oaks, gumbo limbos and poincianas between; the parks' figs and sea grapes
const MIX_SUBTROPICAL = {
  residential: [['liveOak', 0.28], ['coconutPalm', 0.2], ['royalPalm', 0.12], ['gumboLimbo', 0.16], ['cabbagePalm', 0.12], ['poinciana', 0.12]],
  minor: [['royalPalm', 0.28], ['coconutPalm', 0.24], ['liveOak', 0.24], ['cabbagePalm', 0.12], ['gumboLimbo', 0.12]],
  major: [['royalPalm', 0.55], ['coconutPalm', 0.2], ['liveOak', 0.17], ['cabbagePalm', 0.08]],
  osm: [['coconutPalm', 0.32], ['royalPalm', 0.2], ['liveOak', 0.18], ['cabbagePalm', 0.14], ['gumboLimbo', 0.1], ['laurelFig', 0.06]],
  forest: [['seaGrape', 0.3], ['cabbagePalm', 0.28], ['liveOak', 0.22], ['gumboLimbo', 0.2]],
  park: [['liveOak', 0.24], ['laurelFig', 0.16], ['coconutPalm', 0.2], ['gumboLimbo', 0.14], ['cabbagePalm', 0.12], ['poinciana', 0.08], ['seaGrape', 0.06]],
  garden: [['coconutPalm', 0.3], ['poinciana', 0.2], ['gumboLimbo', 0.2], ['cabbagePalm', 0.15], ['seaGrape', 0.15]],
  open: [['liveOak', 0.28], ['coconutPalm', 0.24], ['cabbagePalm', 0.2], ['gumboLimbo', 0.18], ['royalPalm', 0.1]],
};
// Chicago and New York: honey locusts, lindens, planes and pears along the streets, elms and oaks in the parks
const MIX_NORTH = {
  residential: [['honeyLocust', 0.22], ['linden', 0.2], ['planeTree', 0.18], ['pinOak', 0.14], ['pear', 0.14], ['elm', 0.07], ['ginkgo', 0.05]],
  minor: [['honeyLocust', 0.3], ['planeTree', 0.2], ['linden', 0.18], ['pear', 0.16], ['ginkgo', 0.08], ['pinOak', 0.08]],
  major: [['honeyLocust', 0.42], ['planeTree', 0.22], ['linden', 0.16], ['pear', 0.12], ['ginkgo', 0.08]],
  osm: [['honeyLocust', 0.26], ['planeTree', 0.22], ['linden', 0.16], ['pinOak', 0.14], ['elm', 0.1], ['pear', 0.07], ['ginkgo', 0.05]],
  forest: [['pinOak', 0.4], ['elm', 0.3], ['linden', 0.3]],
  park: [['elm', 0.3], ['pinOak', 0.22], ['planeTree', 0.2], ['linden', 0.16], ['honeyLocust', 0.08], ['pear', 0.04]],
  garden: [['pear', 0.4], ['honeyLocust', 0.3], ['ginkgo', 0.15], ['linden', 0.15]],
  open: [['honeyLocust', 0.3], ['elm', 0.25], ['linden', 0.25], ['pinOak', 0.2]],
};
const SETS = {
  default: { species: SPECIES_DEFAULT, mix: MIX }, southeast: { species: SPECIES_SE, mix: MIX_SE, hero: true },
  subtropical: { species: SPECIES_SUBTROPICAL, mix: MIX_SUBTROPICAL, hero: true, sheet: true }, north: { species: SPECIES_NORTH, mix: MIX_NORTH, hero: true, sheet: true },
};
// [season tint, share, first of its colours]: crape myrtles in flower (pink, white), a few oaks turning
const SEASON_SE = { crapeMyrtle: ['flower', 0.5, 1], willowOak: ['autumn', 0.03, 0], waterOak: ['autumn', 0.03, 0] };
const STREET_CLASS = { residential: 'residential', living_street: 'residential', tertiary: 'minor', unclassified: 'minor', secondary: 'major', primary: 'major', trunk: 'major' };
const PARK_CLASS = { forest: 'forest', wood: 'forest', scrub: 'forest', park: 'park', common: 'park', recreation_ground: 'park', village_green: 'park', dog_park: 'park', garden: 'garden', bed: 'bed' };

function pick(list, r) {
  let s = 0; for (const e of list) s += e[1];
  let x = r * s;
  for (const e of list) { x -= e[1]; if (x <= 0) return e[0]; }
  return list[list.length - 1][0];
}

class PtGrid {
  constructor(cell) { this.c = cell; this.m = new Map(); }
  key(i, j) { return i * 73856093 ^ j * 19349663; }
  add(x, z, v = 1) { const k = this.key(Math.floor(x / this.c), Math.floor(z / this.c)); let a = this.m.get(k); if (!a) this.m.set(k, (a = [])); a.push(x, z, v); }
  count(x, z, r, max = 99) {
    let n = 0; const c = this.c;
    for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++) for (let j = Math.floor((z - r) / c); j <= Math.floor((z + r) / c); j++) {
      const a = this.m.get(this.key(i, j)); if (!a) continue;
      for (let q = 0; q < a.length; q += 3) if ((a[q] - x) ** 2 + (a[q + 1] - z) ** 2 < r * r && ++n >= max) return n;
    }
    return n;
  }
}

/**
 * The placements thinned to about `to`, evenly over the map: each stays by a hash of its place (to the centimetre). The
 * street trees (ctx.cls: a road's class) and a freeway bed's (ctx.own) all stay, unless they alone are more: they stand
 * beside the car.
 */
export function thinned(placements, to) {
  if (!(to > 0) || placements.length <= to) return placements;
  const stays = (p) => !!(p.ctx && (p.ctx.cls || p.ctx.own));
  let street = 0;
  for (const p of placements) if (stays(p)) street++;
  const all = street < to, share = all ? (to - street) / (placements.length - street) : to / placements.length;
  return placements.filter((p) => {
    if (all && stays(p)) return true;
    let h = Math.imul(Math.round(p.x * 100), 0x27d4eb2d) ^ Math.imul(Math.round(p.z * 100), 0x165667b1);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); h ^= h >>> 15;
    return (h >>> 0) / 4294967296 < share;
  });
}

/**
 * Points in square cells, for what must look at those round the camera only: near(x, z, r) sets the runs `from` and `to`
 * (it returns how many) of `ids` that hold every point within r of (x, z), and few others. 4 bytes a point.
 */
export class PointCells {
  /** @param {Float32Array} P  a point's x and z at i * stride and i * stride + 2 */
  constructor(P, stride, n, cell = 128) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < n * stride; i += stride) { const x = P[i], z = P[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    if (!(x1 - x0 + z1 - z0 < Infinity)) x0 = x1 = z0 = z1 = 0; // (none)
    while ((x1 - x0) / cell * ((z1 - z0) / cell) > 4 * n + 1024) cell *= 2; // few points far apart
    this.cell = cell; this.x0 = x0; this.z0 = z0;
    const nx = this.nx = Math.floor((x1 - x0) / cell) + 1, nz = this.nz = Math.floor((z1 - z0) / cell) + 1;
    const start = this.start = new Uint32Array(nx * nz + 1), ids = this.ids = new Int32Array(n);
    const at = (i) => Math.floor((P[i * stride + 2] - z0) / cell) * nx + Math.floor((P[i * stride] - x0) / cell);
    for (let i = 0; i < n; i++) start[at(i) + 1]++;
    for (let c = 0; c < nx * nz; c++) start[c + 1] += start[c];
    const fill = start.slice(0, nx * nz);
    for (let i = 0; i < n; i++) ids[fill[at(i)]++] = i;
    this.from = new Int32Array(nz); this.to = new Int32Array(nz);
  }
  near(x, z, r) {
    const { cell, nx, nz, start, from, to } = this, cx = x - this.x0, cz = z - this.z0;
    let m = 0;
    for (let k = Math.max(0, Math.floor((cz - r) / cell)); k < nz && k * cell <= cz + r; k++) {
      const dz = Math.max(k * cell - cz, cz - (k + 1) * cell, 0), w = Math.sqrt(Math.max(0, r * r - dz * dz)) + 0.01; // half the circle's width at this row
      const i0 = Math.max(0, Math.floor((cx - w) / cell)), i1 = Math.min(nx - 1, Math.floor((cx + w) / cell));
      if (i0 > i1) continue;
      from[m] = start[k * nx + i0]; to[m] = start[k * nx + i1 + 1];
      if (to[m] > from[m]) m++;
    }
    return m;
  }
}

const _q = new THREE.Quaternion(), _q4 = [0, 0, 0, 0], _e = new THREE.Euler(), Q16 = 32767; // (a quaternion's numbers in 16 bits each)

const ruleTest = (r, name) => (typeof r.road === 'function' ? !!r.road(name) : r.road.test(name));

// A near set fits in a disc of radius r, including trees behind the camera
// that can cast a shadow. Cells wider than its diameter limit that disc to
// two neighbouring rows and columns. Count each plant at its cell's four
// corners: one corner is shared by the whole disc. Wrapping the grid bounds
// scratch space on sparse maps. A collision can only raise the estimate.
function localCapacity(r, totals, visit) {
  if (!Number.isFinite(r) || r < 0 || !totals.some(n => n > 128)) return totals;
  const width = Math.ceil(2 * r) + 1, side = 64, mask = side - 1;
  const bins = new Uint32Array(totals.length * side * side), peak = totals.map(() => 0);
  visit((s, x, y, z) => {
    if (!Number.isFinite(x + y + z)) { peak[s] = totals[s]; return; }
    const i = Math.floor(x / width), j = Math.floor(z / width);
    for (let k = 0; k < 2; k++) {
      const row = (s * side + ((j + k) & mask)) * side;
      peak[s] = Math.max(peak[s], ++bins[row + (i & mask)], ++bins[row + ((i + 1) & mask)]);
    }
  });
  return peak;
}

/**
 * @typedef {object} TreeMeshes  what buildTreeMeshes returns
 * @property {THREE.Object3D|null} group  add it to the scene (null with no plants, or outside a page: Node builds the colliders only)
 * @property {number} count  trees planted
 * @property {Array<object>} [placements]  the placements given (MapWorld's tree pits read the street trees')
 * @property {object} [stats]  build statistics (per species counts, buildMs)
 * @property {(dt: number, cameraPos?: THREE.Vector3, darkness?: number, time?: number) => void} update  once per frame:
 *   wind time (seconds; dt is added when `time` is left out) and the near / impostor split around `cameraPos`
 */
/**
 * Plant procedural trees (see the header for the placement fields, rules and mix).
 * @param {Array<{ x: number, z: number, s?: number, hue?: number, kind?: string, ctx?: object }>} placements
 * @param {{ groundAt?: (x: number, z: number) => number, colliders?: any, seed?: number, rules?: any[], mix?: object, foliageLight?: boolean|object, species?: 'default'|'southeast'|'subtropical'|'north', planting?: Array<Array<any>>, plants?: object, plantSheet?: CanvasImageSource|null, leaves?: CanvasImageSource|null, hero?: boolean, leafTint?: Object<string, number[]>, reach?: number, max?: number, thinTo?: number, micro?: { uniforms: object } | null, undergrowth?: boolean, keep?: (x: number, z: number) => boolean, view?: THREE.PerspectiveCamera, occlusion?: import('../render/Culling.js').OcclusionCuller|null, impostorCell?: number, smallAtlas?: boolean, shrubs?: Array<[number, number, 'shrub', number?, number?]> }} [opts]
 *   shrubs: authored beds in world coordinates [x, z, 'shrub', scale, yaw] (yaw in radians).
 *   groundAt(x, z): the ground height under a tree (default 0). foliageLight (default false): applyFoliageLighting
 *   (VegMaterials.js) on the leaves and impostors: true or its options
 * @param {Awaited<ReturnType<typeof prepareTreeViews>>} [prepared]  the same seed and leaf options, baked before placement
 * @returns {TreeMeshes}
 */
export function buildTreeMeshes(placements, opts = {}, prepared = null) {
  let { groundAt = () => 0, colliders = null, seed = 1, rules = [], mix = null, foliageLight = false, species = 'default', leaves = null, hero = false, leafTint = {}, reach = 1, max = MAX_TREES, micro = null, undergrowth = false, keep = null, view = null, occlusion = null, impostorCell = 0, smallAtlas = false, thinTo = 0, shrubs = [] } = opts;
  let input = placements;
  const limit = Math.min(input.length, max), past = input.length - limit;
  if (keep) placements = input.filter((p, i) => i < limit && keep(p.x, p.z));
  if (thinTo) placements = thinned(keep ? placements : input.slice(0, limit), thinTo);
  const skips = placements !== input; // (some are left out)
  const n = Math.min(placements.length, limit);
  const SET = SETS[species] || SETS.default, sheet = !!SET.sheet;
  const lean = sheet || !!opts.plantSheet; // the near levels kept near, the shadow cast by the far level alone
  if (lean) reach = Math.min(reach, SHEET_REACH);
  const far = (f) => ({ start: f.start * reach, end: f.end * reach }), near2 = (f) => ({ start: f.start * Math.min(reach, SHEET_REACH), end: f.end * Math.min(reach, SHEET_REACH) });
  const TREE_FADE = far(TREE_F), SHRUB_FADE = far(SHRUB_F), GRASS_FADE = far(GRASS_F), HERO_FADE = far(HERO_F);
  if (!n && !shrubs.length && !(opts.planting && opts.planting.length)) return { group: null, count: 0, placements: [], update() {} };
  const t0 = (globalThis.performance || Date).now();
  const rnd = mulberry32(seed);
  const se = species === 'southeast', SPECIES = SET.species;
  const SPI = Object.fromEntries(SPECIES.map((s, i) => [s, i]));
  const models = getVegModels(SETS[species] ? species : 'default'), plantModels = sheet ? models : planting();
  const heroOn = !!hero && !!SET.hero;
  const MIXES = { ...SET.mix, ...mix };
  const RULES = (rules || []).filter((r) => r && r.road && SPI[r.species] !== undefined);

  // ---------------------------------------------------------- species zones (rules: e.g. palm-lined boulevards)
  const zones = RULES.map(() => new PtGrid(40));
  for (let i = 0; i < n; i++) {
    const p = placements[i], road = p.ctx && p.ctx.road;
    if (!road) continue;
    for (let k = 0; k < RULES.length; k++) if (ruleTest(RULES[k], road)) { zones[k].add(p.x, p.z); break; }
  }

  // ---------------------------------------------------------- species, transforms, colliders
  // Q: a tree's quaternion. With its place, size, tint (a byte a channel) and species 45 bytes a tree, all there is of it: the near trees'
  // matrices are made from them (treeAt), the impostors draw them as they lie (byCell)
  const SP = new Uint8Array(n), Q = new Int16Array(n * 4), TN = new Uint8Array(n * 4);
  const tintAt = (i, ...t) => { for (let k = 0; k < 4; k++) TN[i * 4 + k] = Math.round(Math.min(1, Math.max(0, t[k])) * 255); };
  const IP = new Float32Array(n * 4), IS = new Float32Array(n * 4); // x, y, z, yaw; width, height, species, 0
  const counts = new Array(SPECIES.length).fill(0);
  const parkTrees = [];
  const parkGrid = new PtGrid(16);
  const season = { autumn: 0, flower: 0 };
  // Each removed tree would have drawn a hue (unless supplied) and three rolls. Consume them in place to
  // keep the rest of the city stable, including the random stream the undergrowth receives.
  let cursor = 0;
  function skipTo(p) {
    while (cursor < limit && input[cursor] !== p) {
      const q = input[cursor++]; if (q.hue == null) rnd();
      if (!(q.ctx && q.ctx.own)) { rnd(); rnd(); rnd(); }
    }
  }
  for (let i = 0; i < n; i++) {
    const p = placements[i];
    if (skips) { skipTo(p); cursor++; }
    const { x, z } = p, s = p.s || 1, hue = p.hue ?? rnd();
    const ctx = p.ctx || {};
    const [r1, r2, r3] = ctx.own ? ctx.own.slice(2) : [rnd(), rnd(), rnd()]; // (own: Props.js bedded)
    let sp, blockR = r1;
    if (p.kind === 'street') {
      const road = ctx.road || '';
      const rule = road ? RULES.find((r) => ruleTest(r, road)) : null;
      if (rule) sp = r1 < (rule.share ?? 1) ? rule.species : (rule.other || rule.species);
      else {
        const key = `${road || ctx.cls || 'x'}|${Math.floor(x / 110)}|${Math.floor(z / 110)}`;
        blockR = hashStr(key);
        const mixL = MIXES[STREET_CLASS[ctx.cls] || 'minor'];
        sp = pick(mixL, r1 < 0.85 ? blockR : r2); // one species per block, 15% replacements
      }
    } else if (p.kind === 'park') {
      sp = pick(MIXES[PARK_CLASS[ctx.park] || 'open'] || MIXES.park, r1);
    } else {
      let k = 0;
      for (; k < RULES.length; k++) if (zones[k].count(x, z, RULES[k].radius ?? 30, 1) && r1 < (RULES[k].share ?? 1)) break;
      sp = k < RULES.length ? RULES[k].species : pick(MIXES[ctx.park ? PARK_CLASS[ctx.park] || 'open' : 'osm'], r1);
    }
    const si = SPI[sp], mdl = models[sp];
    SP[i] = si; counts[si]++;
    // seasonal tint (planted blocks share it)
    let tint = null, tr = p.kind === 'street' ? hashStr(`t${blockR}`) : r3;
    if (se) { const sn = SEASON_SE[sp]; if (sn && tr < sn[1]) tint = [sn[0], TINTS[sn[0]][sn[2] + ((r2 * (3 - sn[2])) | 0)], 0.4 + r3 * 0.2]; }
    else if ((sp === 'planeA' || sp === 'planeB') && tr < 0.06) tint = ['autumn', TINTS.autumn[(r2 * 3) | 0], 0.55 + r3 * 0.3];
    else if (sp === 'round' && tr < 0.05) tint = ['autumn', TINTS.autumn[(r2 * 2) | 0], 0.6 + r3 * 0.25];
    else if (sp === 'round' && tr < 0.13) tint = ['flower', TINTS.flower[(hashStr(`f${blockR}`) * 3) | 0], 0.62 + r3 * 0.2];
    else if (sp === 'oak' && tr < 0.03) tint = ['autumn', TINTS.autumn[0], 0.45];
    if (tint) { season[tint[0]]++; tintAt(i, tint[1][0], tint[1][1], tint[1][2], tint[2]); }
    else tintAt(i, ...(leafTint[sp] || [1, 1, 1, 0]));
    // scale
    let base = s;
    if (sp === 'palm' || mdl.palm) base = p.kind === 'park' ? s * 0.85 : 0.88 + (s - 0.7) * 0.4;
    else if (sp === 'oak') base = s * 0.95;
    const sxz = base * (0.92 + 0.16 * r2), sy = base * (0.92 + 0.18 * hue);
    // ground: lowest of 5 samples around the trunk (trunks are buried 0.6 m, so this never floats)
    const rr = Math.max(0.4, mdl.trunkR * sxz * 1.4);
    let y0 = groundAt(x, z);
    for (let k = 0; k < 4; k++) { const g = groundAt(k > 1 ? x : k ? x - rr : x + rr, k < 2 ? z : k > 2 ? z - rr : z + rr); if (Number.isFinite(g) && g < y0) y0 = g; }
    if (!Number.isFinite(y0)) y0 = 0;
    const yaw = hue * Math.PI * 14 + r3 * 6.28;
    const tilt = sp === 'palm' || sp === 'coconutPalm' ? 0.07 : mdl.palm ? 0.03 : 0.025;
    _q.setFromEuler(_e.set((r2 - 0.5) * tilt, yaw, (r3 - 0.5) * tilt, 'YXZ'));
    _q.toArray(_q4);
    for (let k = 0; k < 4; k++) Q[i * 4 + k] = Math.round(_q4[k] * Q16);
    IP[i * 4] = x; IP[i * 4 + 1] = y0; IP[i * 4 + 2] = z; IP[i * 4 + 3] = yaw;
    IS[i * 4] = sxz; IS[i * 4 + 1] = sy; IS[i * 4 + 2] = si; IS[i * 4 + 3] = 0;
    if (colliders && mdl.trunkR > 0) {
      const rc = mdl.trunkR * sxz * 1.1;
      colliders.add(x - rc, y0 - 0.25, x + rc, y0 + mdl.colH * sy, z - rc, z + rc, 2);
    }
    if (p.kind === 'park' && !ctx.own) { parkTrees.push(i); parkGrid.add(x, z); }
  }

  if (skips) skipTo(null);
  // skipTo shares a scope with update(). Do not keep every rejected
  // candidate alive for the lifetime of the rendered trees.
  input = null;
  // ---------------------------------------------------------- shrubs + grass tufts around some park trees
  const SH = [], GR = []; // [x, y, z, yaw, scale]
  const colOut = [];
  const freeSpot = (x, z, yRef, r) => {
    const g = groundAt(x, z);
    if (!Number.isFinite(g) || (yRef != null && Math.abs(g - yRef) > 0.9)) return null;
    if (colliders && colliders.query(x, z, r, colOut).length) return null;
    return g;
  };
  for (const i of parkTrees) {
    const p = placements[i], x = IP[i * 4], z = IP[i * 4 + 2], yRef = IP[i * 4 + 1];
    const interior = parkGrid.count(x, z, 16, 2) >= 2;
    const pk = p.ctx && p.ctx.park, wild = undergrowth && pk === 'wood'; // undergrowth: a freeway verge's woods in shrub masses and tall grass
    const pShrub = wild ? 0.95 : pk === 'garden' ? 0.7 : 0.45;
    if (rnd() < pShrub && SH.length < MAX_SHRUBS * 5) {
      const k = wild ? 3 + ((rnd() * 3) | 0) : 1 + ((rnd() * 3) | 0);
      for (let j = 0; j < k; j++) {
        const a = rnd() * 6.28, d = (wild ? 1.6 : 2.2) + rnd() * (interior || wild ? 4.5 : 2.0);
        const sx = x + Math.cos(a) * d, sz = z + Math.sin(a) * d;
        const g = freeSpot(sx, sz, yRef, 0.8);
        if (g !== null) SH.push(sx, g, sz, rnd() * 6.28, wild ? 1.0 + rnd() * 0.9 : 0.7 + rnd() * 0.7);
      }
    }
    if (rnd() < (wild ? 0.85 : 0.42) && GR.length < MAX_GRASS * 5) {
      const a = rnd() * 6.28, d = 1.2 + rnd() * (interior || wild ? 3.5 : 1.5);
      const cx = x + Math.cos(a) * d, cz = z + Math.sin(a) * d;
      const k = wild ? 16 + ((rnd() * 14) | 0) : 8 + ((rnd() * 12) | 0);
      for (let j = 0; j < k; j++) {
        const b = rnd() * 6.28, e = Math.sqrt(rnd()) * 2.6;
        const gx = cx + Math.cos(b) * e, gz = cz + Math.sin(b) * e;
        if ((gx - x) ** 2 + (gz - z) ** 2 < 0.8) continue;
        const g = freeSpot(gx, gz, yRef, 0.25);
        if (g !== null) GR.push(gx, g, gz, rnd() * 6.28, wild ? 1.1 + rnd() * 0.7 : 0.7 + rnd() * 0.6);
      }
    }
  }
  // Authored beds share the park shrubs' mesh, wind and distance fade.
  // The random undergrowth cap must not cut off the end of a long road.
  SH.length = Math.min(SH.length, MAX_SHRUBS * 5);
  for (const [x, z, , scale = 1, yaw = 0] of shrubs) {
    if (!Number.isFinite(x) || !Number.isFinite(z) || !(scale > 0) || !Number.isFinite(scale) || !Number.isFinite(yaw)) continue;
    const y = freeSpot(x, z, null, .5);
    if (y !== null) SH.push(x, y, z, yaw, scale);
  }
  const nSh = SH.length / 5, nGr = Math.min(MAX_GRASS, GR.length / 5);

  const stats = {
    species: Object.fromEntries(SPECIES.map((s, i) => [s, counts[i]])),
    season, shrubs: nSh, grass: nGr, planting: 0,
    trisPerModel: Object.fromEntries(Object.entries(models).map(([k, v]) => [k, v.hero ? [v.tris, v.hero.tris] : v.tris])),
    impostors: false, buildMs: 0, past, // (past: the placements left out past the cap)
  };
  if (typeof document === 'undefined') { // headless (node sims): colliders only
    stats.buildMs = Math.round((globalThis.performance || Date).now() - t0);
    return { group: null, count: n, stats, placements, update() {} };
  }

  if (impostorCell > 0) byCell(IP, n, impostorCell, [[SP, 1], [Q, 4], [TN, 4], [IS, 4], [IP, 4]]);

  // ---------------------------------------------------------- GPU resources
  const atlas = prepared ? prepared.atlas : sheet ? makeSheetAtlas(leaves) : makeVegAtlas(seed + 3, leaves);
  const U = { uTime: { value: 0 }, uTimePrev: { value: 0 }, uViewPos: { value: new THREE.Vector3(0, -1e6, 0) } };
  // the wind's velocity (G-buffer): uTimePrev is the wind time of the last frame drawn, rolled on the first near draw of
  // each G-buffer pass (three counts every render call), so a frame drawn again without a world step (dt 0: bench
  // captures, converging TAA) shows the leaves still; after a gap of over 0.25 s, or a time set backwards, no motion
  let drawnFrame = -1, drawnTime = NaN;
  const windClock = (renderer) => {
    const rt = renderer.getRenderTarget(), f = renderer.info.render.frame;
    if (!rt || rt.textures.length < 2 || f === drawnFrame) return; // only the G-buffer's pass writes velocity
    const t = U.uTime.value, d = t - drawnTime;
    U.uTimePrev.value = d >= 0 && d < 0.25 ? drawnTime : t;
    drawnFrame = f; drawnTime = t;
  };
  const treeMat = createVegMaterial(atlas.texture, U, { ...TREE_FADE, wind: 1, drop: 0.1, near: heroOn ? HERO_FADE : null, castNear: lean });
  const heroMat = heroOn ? createVegMaterial(atlas.texture, U, { ...HERO_FADE, wind: 1, drop: 0.1 }) : null; // (the same boughs dropped as treeMat's: VegModels.js crown)
  const shrubMat = sheet ? null : createVegMaterial(atlas.texture, U, { ...SHRUB_FADE, wind: 1, drop: 0.12 });
  const grassMat = sheet ? null : createVegMaterial(atlas.texture, U, { ...GRASS_FADE, wind: 1, drop: 0 });
  // the planting's atlas: the trees' own sheet, or a sheet given for the planting alone (plantSheet: another set's trees)
  const plantAtlas = sheet ? atlas : opts.plantSheet ? makeSheetAtlas(opts.plantSheet) : null; opts.plantSheet = null;
  const plantMats = plantAtlas ? Object.fromEntries(Object.entries(PLANT_F).map(([k, f]) => [k, createVegMaterial(plantAtlas.texture, U, { ...near2(f), wind: 1, drop: 0, tiles: true })])) : {};
  for (const m of [treeMat, heroMat, shrubMat, grassMat, ...Object.values(plantMats)]) if (m) applyFoliageLighting(m, foliageLight);
  if (micro) for (const m of [treeMat, heroMat, shrubMat]) if (m) applyPatches(m, [microDetail(micro, { layer: 'bark', uv: sheet ? SHEET_BARK_UV : BARK_UV, strength: sheet ? 'vLeaf < 0.5 && vMapUv.x > 0.845 ? 1.0 : 0.0' : 'vLeaf < 0.5 ? 1.0 : 0.0' })]);
  const group = new THREE.Group(); group.name = 'trees';

  const mkNear = (name, mat, cap, shadow, src = (models[name] || plantModels[name]).geo) => {
    const g = new THREE.BufferGeometry();
    for (const a of ['position', 'normal', 'uv', 'color', 'veg']) g.setAttribute(a, src.getAttribute(a));
    g.setIndex(src.getIndex());
    const tint = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, cap) * 4), 4);
    tint.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aTint', tint);
    const mesh = new THREE.InstancedMesh(g, mat, Math.max(1, cap));
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0; mesh.visible = false;
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1);
    mesh.castShadow = shadow; mesh.receiveShadow = true;
    mesh.onBeforeRender = windClock;
    if (shadow) { mesh.customDepthMaterial = mat.userData.depth; movingCaster(mesh); } // its shadow sways and fades
    mesh.name = `veg-${name}${models[name] && src !== models[name].geo ? '-hero' : ''}`;
    group.add(mesh);
    return { mesh, tint, mat: mesh.instanceMatrix.array, tin: tint.array };
  };
  // If the impostor bake fails the near geometry has to cover 420 m.
  const baked = prepared ? prepared.baked : treeViews(SPECIES, models, atlas, smallAtlas, bakeAtlas);
  const treeFadeEnd = baked ? TREE_FADE.end : 420;
  // The bake was the last CPU reader. All materials share these same
  // texture objects, so an opt-in memory trim can return their pixel buffers.
  for (const t of [atlas.texture, plantAtlas?.texture, baked?.albedo, baked?.normal]) if (t) t.userData.ownPixels = true;
  // Include camera travel until the next repartition.
  const margin = heroOn ? HERO_MARGIN + 10 : MARGIN;
  // Use the rounded positions and distance bounds of repartition. Both
  // levels coexist during the cross-fade and need independent storage.
  const treeCapacity = radius => impostorCell > 0 || lean ? localCapacity(radius, counts, add => {
    for (let i = 0; i < n; i++) add(SP[i], IP[i * 4], IP[i * 4 + 1], IP[i * 4 + 2]);
  }) : counts;
  const limits = treeCapacity(treeFadeEnd + margin);
  const heroLimits = heroOn ? treeCapacity(HERO_FADE.end + HERO_MARGIN) : [];
  const near = SPECIES.map((name, i) => mkNear(name, treeMat, limits[i], true));
  // with a view its trees come first in `near`; the shadow maps' order is another: the trees again, by how near the light's
  // way through the box they stand (repartition), in meshes that only cast
  const casters = view ? SPECIES.map((name, i) => {
    const o = mkNear(name, treeMat, limits[i], true);
    near[i].mesh.castShadow = false; o.mesh.name = `veg-${name}-casters`; o.mesh.receiveShadow = false;
    let n = 0;
    o.mesh.onBeforeRender = () => { n = o.mesh.count; o.mesh.count = 0; };
    o.mesh.onAfterRender = () => { o.mesh.count = n; };
    return o;
  }) : null;
  const heroes = heroOn ? SPECIES.map((name, i) => mkNear(name, heroMat, heroLimits[i], !lean, models[name].hero.geo)) : [];

  // shrub / grass instance data (static per instance; partitioned like trees)
  const mkSmall = (arr, cnt) => {
    const Mx = new Float32Array(cnt * 4), P = new Float32Array(cnt * 3);
    for (let k = 0; k < cnt; k++) {
      const [x, y, z, yaw, sc] = [arr[k * 5], arr[k * 5 + 1], arr[k * 5 + 2], arr[k * 5 + 3], arr[k * 5 + 4]];
      Mx.set([yaw, sc, sc * (0.85 + 0.3 * ((k * 0.618) % 1)), sc], k * 4);
      P[k * 3] = x; P[k * 3 + 1] = y; P[k * 3 + 2] = z;
    }
    return { M: Mx, P, n: cnt, cells: new PointCells(P, 3, cnt, 64) };
  };
  const smallCapacity = ({ P, n }, end) => impostorCell > 0 || lean ? localCapacity(end + margin, [n], add => {
    for (let i = 0; i < n * 3; i += 3) add(0, P[i], P[i + 1], P[i + 2]);
  })[0] : n;
  const shrubData = nSh && !sheet ? mkSmall(SH, nSh) : null;
  const grassData = nGr && !plantAtlas ? mkSmall(GR, nGr) : null;
  const shrubMesh = shrubData ? mkNear('shrub', shrubMat, smallCapacity(shrubData, SHRUB_FADE.end), true) : null;
  const grassMesh = grassData ? mkNear('grass', grassMat, smallCapacity(grassData, GRASS_FADE.end), false) : null;

  const plants = []; // a plant sheet's: { mesh, data, end } per mesh of VegPlants.js planting()
  const plant = (list, clear = () => true) => { // clear(x, z): no path or paving there (for the plants strewn round the parks' trees)
    stats.planting = list.length;
    const of = { clump: [], hedge: [], tuft: [] }; // [x, y, z, yaw, along, up, across, tile]
    if (sheet) for (let k = 0; k < nSh; k++) { const [x, y, z, yaw, sc] = SH.slice(k * 5, k * 5 + 5); if (clear(x, z)) of.clump.push([x, y, z, yaw, sc, sc * (0.85 + 0.3 * ((k * 0.618) % 1)), sc, (k * 0.382) % 1 < 0.6 ? 0 : 1]); }
    for (let k = 0; k < nGr; k++) { const [x, y, z, yaw, sc] = GR.slice(k * 5, k * 5 + 5); if (k % 3 === 0 && clear(x, z)) of.tuft.push([x, y, z, yaw, sc * 0.8, sc * 0.75, sc * 0.8, 0]); }
    SH.length = GR.length = 0;
    for (const [x, z, kind, sc = 1, yaw = 0, tile = 0, h = sc, lift = 0] of list) { const y = groundAt(x, z) + lift; if (of[kind] && Number.isFinite(y)) of[kind].push([x, y - 0.03, z, yaw, kind === 'hedge' ? 1 : sc, h, sc, tile]); }
    for (const [kind, L] of Object.entries(of)) {
      if (!L.length) continue;
      const d = { M: new Float32Array(L.length * 4), P: new Float32Array(L.length * 3), K: new Uint8Array(L.length), n: L.length, cells: null }, end = near2(PLANT_F[kind]).end;
      L.forEach(([x, y, z, yaw, a, h, b, tile], k) => { d.M.set([yaw, a, h, b], k * 4); d.P.set([x, y, z], k * 3); d.K[k] = tile; });
      d.cells = new PointCells(d.P, 3, d.n, 64);
      plants.push({ mesh: mkNear(kind, plantMats[kind], smallCapacity(d, end), kind === 'hedge'), data: d, end });
    }
  };
  if (plantAtlas && !opts.plants) { plant(opts.planting || []); opts.planting = null; } // (plants: the game's placer calls it once the furniture stands)

  // ---------------------------------------------------------- impostors
  if (baked) {
    const ig = new THREE.InstancedBufferGeometry();
    ig.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    ig.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    ig.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    ig.setIndex([0, 1, 2, 0, 2, 3]);
    ig.setAttribute('iPos', new THREE.InstancedBufferAttribute(IP, 4));
    ig.setAttribute('iScl', new THREE.InstancedBufferAttribute(IS, 4));
    ig.setAttribute('aTint', new THREE.InstancedBufferAttribute(TN, 4, true));
    ig.instanceCount = n;
    const spec = baked.models.map(({ cx, cy, cz, radius }) => ({ cx, cy, cz, r: radius }));
    const impMat = createImpostorMaterial(baked.albedo, baked.normal, U, spec, baked.layout, TREE_FADE);
    applyFoliageLighting(impMat, foliageLight);
    for (const geometry of impostorBatches(ig, spec, impostorCell)) {
      const mesh = new THREE.Mesh(geometry, impMat);
      mesh.frustumCulled = geometry !== ig;
      if (geometry !== ig && view) {
        const all = geometry.instanceCount, positions = geometry.attributes.iPos.array;
        mesh.onBeforeRender = (_r, _s, cam) => { geometry.instanceCount = visiblePrefix(cam, mesh, positions, all, geometry.userData.reach); };
        mesh.onAfterRender = () => { geometry.instanceCount = all; };
      }
      mesh.castShadow = false; mesh.receiveShadow = true;
      mesh.name = 'veg-impostors';
      group.add(mesh);
    }
    stats.impostors = true;
  } else {
    // no impostors: keep near models out to a longer range instead
    treeMat.userData.uFade.value.set(380, 420, 1, 0.1);
  }

  // ---------------------------------------------------------- near-set partitioning
  const last = new THREE.Vector3(Infinity, 0, 0);
  let sinceRepart = 1e9;
  const cnt = new Int32Array(SPECIES.length), ccnt = new Int32Array(SPECIES.length), hcnt = new Int32Array(SPECIES.length);
  const viewCount = new Int32Array(SPECIES.length), heroCount = new Int32Array(SPECIES.length), shadeCount = new Int32Array(SPECIES.length);
  const cells = new PointCells(IP, 4, n);
  const deferred = view && heroOn ? new Int32Array(heroLimits.reduce((a, b) => a + b, 0)) : null;
  // Keep a visible prefix of each tree mesh. All nearby instances stay in the buffer so the shadow
  // cameras see trees outside the main view. Only the colour passes use the shorter count.
  const cameraSet = view && treeView(view, SPECIES.map(s => models[s]), heroOn, occlusion);
  if (cameraSet) for (const list of [near, heroes]) list.forEach(({ mesh }, i) => {
    const counts = list === near ? viewCount : heroCount;
    let all = 0;
    mesh.onBeforeRender = (renderer, scene, camera) => {
      windClock(renderer);
      all = mesh.count;
      if (camera === view && !cameraSet.moved()) mesh.count = cameraSet.last((list === near ? near : heroes)[i].mat, counts[i], i, camera);
    };
    mesh.onAfterRender = () => { mesh.count = all; };
  });
  const heroR2 = heroOn ? (HERO_FADE.end + HERO_MARGIN) ** 2 : -1, midMin2 = heroOn ? (HERO_FADE.start - HERO_MARGIN) ** 2 : -1;
  const repartDist = heroOn ? HERO_MARGIN : REPART_DIST;
  // shadow casters first: each species' near set in the order of how close across the sun's direction (seen from above)
  // a tree's crown comes to the camera; a shadow map draws only the prefix that can reach its box (shadowCount: the
  // near cascade's 120 m box drew the whole 800 m disc). The light's axis is the last shadow pass's (sun); none yet, or
  // the sun moved since: every tree casts
  const sun = { x: 0, z: 0, seen: false, to: new THREE.Vector3() }, ord = { x: 0, z: 0, cx: 0, cz: 0, on: false }, SHIFT = 2 ** Math.ceil(Math.log2(n + 1));
  const CKEY = casters ? limits.map(n => new Float64Array(Math.max(1, n))) : null;
  const KEY = limits.map(n => new Float64Array(Math.max(1, n))), LAT = limits.map(n => new Float32Array(Math.max(1, n)));
  const HR = SPECIES.map((s) => { const g = models[s].geo; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox; return Math.hypot(Math.max(-b.min.x, b.max.x), Math.max(-b.min.z, b.max.z)) + 2; }); // + tilt and wind
  (casters || near).forEach((o, si) => shadowCount(o.mesh, (cam, n) => {
    if (!cam.isOrthographicCamera) return n;
    const e = cam.matrixWorld.elements, l = Math.hypot(e[0], e[2]) || 1; // its right axis: across the light
    sun.x = e[0] / l; sun.z = e[2] / l; sun.seen = true; sun.to.set(e[8], e[9], e[10]);
    if (!ord.on || Math.abs(sun.x * ord.x + sun.z * ord.z) < 0.9998) return n; // 1 deg off: up to 9 m across at 450 m
    const b = Math.max(cam.right, -cam.left) / cam.zoom + Math.abs((e[12] - ord.cx) * ord.x + (e[14] - ord.cz) * ord.z) + 10, L = LAT[si];
    // (casters: past shadeCount the trees whose shadow falls out of the view, in an order of their own)
    if (casters && cameraSet.moved()) return n;
    let lo = 0, hi = casters ? Math.min(n, shadeCount[si]) : n;
    while (lo < hi) { const m = (lo + hi) >> 1; if (L[m] <= b) lo = m + 1; else hi = m; }
    return lo;
  }));
  const put = (o, k, i) => {
    const s4 = i * 4, t4 = k * 4, tn = o.tin;
    treeAt(o.mat, k, Q, i, IS[s4], IS[s4 + 1], IP[s4], IP[s4 + 1], IP[s4 + 2]);
    tn[t4] = TN[s4] / 255; tn[t4 + 1] = TN[s4 + 1] / 255; tn[t4 + 2] = TN[s4 + 2] / 255; tn[t4 + 3] = TN[s4 + 3] / 255;
  };
  const flush = (o, c, cx, cy, cz, rad) => {
    o.mesh.count = c; o.mesh.visible = c > 0;
    o.mesh.instanceMatrix.clearUpdateRanges(); o.mesh.instanceMatrix.addUpdateRange(0, Math.max(1, c) * 16); o.mesh.instanceMatrix.needsUpdate = true;
    o.tint.clearUpdateRanges(); o.tint.addUpdateRange(0, Math.max(1, c) * 4); o.tint.needsUpdate = true;
    o.mesh.boundingSphere.center.set(cx, cy, cz); o.mesh.boundingSphere.radius = rad;
  };
  const partSmall = (o, d, fadeEnd, cx, cy, cz) => {
    if (!o) return;
    const R = fadeEnd + margin, R2 = R * R, { P, M: Ms, cells, K } = d, dst = o.mat, runs = cells.near(cx, cz, R);
    let c = 0;
    for (let q = 0; q < runs; q++) for (let j = cells.from[q], j1 = cells.to[q]; j < j1; j++) {
      const k = cells.ids[j], dx = P[k * 3] - cx, dy = P[k * 3 + 1] - cy, dz = P[k * 3 + 2] - cz;
      if (dx * dx + dy * dy + dz * dz > R2) continue;
      if (K) o.tin[c * 4 + 3] = K[k];
      mat4At(dst, c++, Ms, k, P[k * 3], P[k * 3 + 1], P[k * 3 + 2]);
    }
    flush(o, c, cx, cy, cz, fadeEnd + margin + 5);
  };
  function repartition(cx, cy, cz) {
    const R = treeFadeEnd + margin, R2 = R * R, runs = cells.near(cx, cz, R);
    cnt.fill(0); ccnt.fill(0); hcnt.fill(0); viewCount.fill(0); heroCount.fill(0); shadeCount.fill(0);
    if (cameraSet) cameraSet.refresh();
    let nDeferred = 0;
    Object.assign(ord, { on: sun.seen, x: sun.x, z: sun.z, cx, cz });
    for (let q = 0; q < runs; q++) for (let j = cells.from[q], j1 = cells.to[q]; j < j1; j++) {
      const i = cells.ids[j], x = IP[i * 4], y = IP[i * 4 + 1], z = IP[i * 4 + 2], dx = x - cx, dy = y - cy, dz = z - cz, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > R2) continue;
      const si = SP[i];
      const outside = cameraSet && !cameraSet.sees(x, y, z, si, IS[i * 4], IS[i * 4 + 1], d2);
      if (d2 < heroR2) {
        if (outside) deferred[nDeferred++] = i;
        else put(heroes[si], hcnt[si]++, i);
      }
      // (lean: near trees cast through the far level alone, a draw a species in each shadow map saved: what casts holds
      // every tree, those only the hero level shows too)
      const under = d2 < midMin2;
      if (!under || lean) {
        // in the view: those hidden behind buildings last (the draw leaves them out while they are); out of it: those whose
        // shadow falls in it first
        const cls = !cameraSet ? 0 : !outside ? +cameraSet.hidden(x, y, z, si, IS[i * 4], IS[i * 4 + 1]) : !ord.on || cameraSet.shades(x, y, z, si, IS[i * 4], IS[i * 4 + 1], d2, sun.to) ? 2 : 3;
        const across = ord.on ? Math.round(16 * Math.max(0, Math.abs(dx * ord.x + dz * ord.z) - HR[si] * IS[i * 4])) : 0;
        if (cls < 3) shadeCount[si]++;
        if (casters) CKEY[si][ccnt[si]++] = ((cls === 3 ? 1048576 : 0) + across) * SHIFT + i;
        if (!under || !casters) {
          if (cameraSet && cls < 2) viewCount[si]++;
          KEY[si][cnt[si]++] = (cls * 1048576 + across) * SHIFT + i;
        }
      }
    }
    heroCount.set(hcnt);
    for (let j = 0; j < nDeferred; j++) {
      const i = deferred[j], si = SP[i];
      put(heroes[si], hcnt[si]++, i);
    }
    for (let si = 0; si < near.length; si++) {
      const K = KEY[si].subarray(0, cnt[si]);
      K.sort(); // by view, then distance across the sun (16ths of a metre), then the tree
      for (let k = 0; k < K.length; k++) {
        const i = K[k] % SHIFT;
        put(near[si], k, i);
        if (!casters) LAT[si][k] = ((K[k] - i) / SHIFT % 1048576) / 16;
      }
      if (casters) {
        const Q = CKEY[si].subarray(0, ccnt[si]);
        Q.sort();
        for (let k = 0; k < Q.length; k++) { const i = Q[k] % SHIFT; put(casters[si], k, i); LAT[si][k] = ((Q[k] - i) / SHIFT % 1048576) / 16; }
        flush(casters[si], ccnt[si], cx, cy, cz, treeFadeEnd + margin + 30);
      }
      flush(near[si], cnt[si], cx, cy, cz, treeFadeEnd + margin + 30);
    }
    for (let si = 0; si < heroes.length; si++) flush(heroes[si], hcnt[si], cx, cy, cz, HERO_FADE.end + HERO_MARGIN + 30);
    partSmall(shrubMesh, shrubData, SHRUB_FADE.end, cx, cy, cz);
    partSmall(grassMesh, grassData, GRASS_FADE.end, cx, cy, cz);
    for (const p of plants) partSmall(p.mesh, p.data, p.end, cx, cy, cz);
    last.set(cx, cy, cz);
    sinceRepart = 0;
  }

  function update(dt, camPos, darkness, time) {
    U.uTime.value = Number.isFinite(time) ? time : U.uTime.value + (dt || 0);
    if (!camPos) return;
    U.uViewPos.value.copy(camPos);
    sinceRepart += dt || 0;
    const d2 = last.distanceToSquared(camPos);
    const turned = sun.seen && (!ord.on || Math.abs(sun.x * ord.x + sun.z * ord.z) < 0.9998); // the casters' order is for another sun (or none)
    if (cameraSet) view.updateWorldMatrix(true, false);
    if ((d2 > repartDist * repartDist || turned || cameraSet?.moved()) && (sinceRepart > 0.1 || d2 > 60 * 60 || !dt)) repartition(camPos.x, camPos.y, camPos.z);
  }

  stats.buildMs = Math.round(performance.now() - t0);
  console.info('[trees]', n, 'trees', stats);
  return {
    group, count: n, stats, update, placements,
    /** Planting by place (the header's `planting`), once: for a caller that gave `plants` instead. */
    plant: plantAtlas ? (list, clear) => { plant(list, clear); last.set(Infinity, 0, 0); } : null,
    /**
     * The trees' own shrub or grass tuft, for a game that strews some itself (Atlanta's verges): there whether or not the
     * park trees drew any. null for a species set that wears a plant sheet. @param {'shrub' | 'grass'} name
     */
    plantModel(name) { const material = name === 'shrub' ? shrubMat : grassMat; return material && { geometry: models[name].geo, material, onBeforeRender: windClock }; },
    /** debug: current near-instance counts per species */
    get nearCounts() { return Object.fromEntries(SPECIES.map((s, i) => [s, near[i].mesh.count])); },
  };
}

// Reuse the visibility result while the camera moves a few metres or turns a few degrees. If the
// camera changes after update(), e.g. a late camera rig or a different aspect ratio, draw everything
// until the next partition. Sphere bounds include motion of the leaves and the larger of the two levels.
function treeView(camera, models, hero, occlusion) {
  const frustum = new THREE.Frustum(), vp = new THREE.Matrix4(), pose = new THREE.Matrix4();
  const projection = new THREE.Matrix4(), sphere = new THREE.Sphere();
  const bounds = models.map(m => {
    const box = new THREE.Box3();
    for (const g of hero ? [m.geo, m.hero.geo] : [m.geo]) {
      if (!g.boundingBox) g.computeBoundingBox();
      box.union(g.boundingBox);
    }
    const { min, max } = box;
    return { y: (min.y + max.y) * 0.5, radius: Math.hypot(Math.max(-min.x, max.x), (max.y - min.y) * 0.5, Math.max(-min.z, max.z)) };
  });
  const cy = (y, i, sy) => y + sy * bounds[i].y, rad = (i, sx, sy) => bounds[i].radius * Math.max(sx, sy) + 2, top = new THREE.Vector3(), foot = new THREE.Vector3();
  const now = new THREE.Frustum();
  return {
    /** A tree in the view behind the buildings now. */
    hidden: (x, y, z, i, sx, sy) => !!occlusion && occlusion.ready(camera) && occlusion.hidesSphere(x, cy(y, i, sy), z, rad(i, sx, sy)),
    /** The first `n` trees of a mesh (their matrices, species i), less those at the end of them that are out of sight from `cam`. */
    last(M, n, i, cam) {
      const occ = occlusion && occlusion.ready(cam) ? occlusion : null;
      if (!n) return n;
      now.setFromProjectionMatrix(vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      for (; n > 0; n--) {
        const o = (n - 1) * 16, sx = Math.hypot(M[o], M[o + 1], M[o + 2]), sy = Math.hypot(M[o + 4], M[o + 5], M[o + 6]), r = rad(i, sx, sy);
        sphere.center.set(M[o + 12], cy(M[o + 13], i, sy), M[o + 14]); sphere.radius = r;
        if (now.intersectsSphere(sphere) && !(occ && occ.hidesSphere(M[o + 12], sphere.center.y, M[o + 14], r))) break;
      }
      return n;
    },
    /**
     * Whether the shadow of a tree outside the view may fall in it, before the next partition and the next draw of a
     * middle or far cascade (some frames later): the way from its crown to the ground along the light, 27 degrees of
     * slack beside the view. to: toward the light.
     */
    shades(x, y, z, i, sx, sy, d2, to) {
      const r = rad(i, sx, sy), R = r + 10 + 0.5 * Math.sqrt(d2), len = Math.min(400, (2 * r + 25) / Math.max(0.05, to.y));
      top.set(x, cy(y, i, sy), z); foot.copy(top).addScaledVector(to, -len);
      for (const p of frustum.planes) if (p.distanceToPoint(top) < -R && p.distanceToPoint(foot) < -R) return false;
      return true;
    },
    refresh() {
      pose.copy(camera.matrixWorld); projection.copy(camera.projectionMatrix);
      frustum.setFromProjectionMatrix(vp.multiplyMatrices(projection, camera.matrixWorldInverse));
    },
    moved() {
      const a = camera.matrixWorld.elements, b = pose.elements;
      if ((a[12] - b[12]) ** 2 + (a[13] - b[13]) ** 2 + (a[14] - b[14]) ** 2 > 25) return true;
      // Relative rotation via the trace, including roll. Ignore subpixel projection jitter.
      const trace = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[4] * b[4] + a[5] * b[5] + a[6] * b[6] + a[8] * b[8] + a[9] * b[9] + a[10] * b[10];
      const p = camera.projectionMatrix.elements, q = projection.elements;
      return trace < 2.995 || Math.abs(p[0] - q[0]) > 0.01 || Math.abs(p[5] - q[5]) > 0.01 || Math.abs(p[8] - q[8]) > 0.01 || Math.abs(p[9] - q[9]) > 0.01;
    },
    sees(x, y, z, i, sx, sy, d2) {
      const b = bounds[i];
      sphere.center.set(x, y + sy * b.y, z);
      sphere.radius = b.radius * Math.max(sx, sy) + 7 + 0.1 * Math.sqrt(d2);
      return frustum.intersectsSphere(sphere);
    },
  };
}
