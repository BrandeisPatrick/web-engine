// KitMix: which of the building kit's designs a building gets (BuildingKit.js draws them, Buildings.js places them).
// The kit holds several designs of each thing a street wall carries: windows, shop fronts, entrances, cornices, what
// stands on the parapet, balconies. Each building picks one of each by a hash of its seed, by weight, from the lists its
// wall material and its age allow (KIT_MIX), so a street of one facade style is not a street of one window. A city turns
// weights up or down by piece name (BuildingBuilder style.kitMix), and the pieces of one city's streets are at 0
// everywhere else (KIT_LOCAL):
//
//   style: { massing: true, kitMix: { 'win-tripartite': 3, 'chi-terracotta-cornice': 2, 'cornice-corbel': 0 } }
//
// Pure data and functions: no draws from the builder's generators, nothing here knows a city.
import { FACADE, PBR } from './FacadeTextures.js';

/** Weights of the pieces that belong to one city's streets: none unless its style.kitMix asks. */
export const KIT_LOCAL = {
  'chi-terracotta-cornice': 0, 'chi-bay-window': 0, 'atl-loft-window': 0, 'atl-glass-canopy': 0, 'ny-stoop': 0, 'ny-castiron-column': 0,
};

const W = {
  sash: ['win-double-hung', 3], georgian: ['win-georgian', 1.5], segmental: ['win-segmental', 2], hooded: ['win-hooded', 1.5],
  eared: ['win-eared', 1.5], casement: ['win-casement', 1.2], tripartite: ['win-tripartite', 2],
  jack: ['win-jack', 1.8], steel: ['win-steel', 1.2], mullion: ['win-mullion', 1.4], guard: ['win-guard', 1.2],
};
/**
 * [piece, weight] lists. `window`: by facade layer (FACADE) and wall (kitWall); a layer without a list keeps
 * kitWindow's. `shop`: the family of a building's shop fronts, by age (SHOP). `door`: the entrance bay by use and age.
 * `house`: a house's windows, by wall. `curtain`: a glass tower's wall (KitTower.js: each with its `-tall`, some `-deep`), `slot`:
 * the spandrels of a tall slot, `band` the face of the wall between ribbon windows. `base`: the ground-floor bay of a street wall without a shop, by use and age (base-brick only on brick: kitChoices).
 * `cornice`, `course`, `top` (what stands on the parapet along the walls), `crest` (over the middle of the street front),
 * `bay` (projecting bays), `balcony`, `panel` (under the windows), `awning`: by wall, or by 'old' / 'new'.
 * 'none' is a choice like any other.
 */
export const KIT_MIX = {
  window: {
    [FACADE.PAIR]: {
      brick: [W.sash, W.georgian, W.segmental, W.hooded, W.eared, W.casement, W.jack],
      stone: [W.sash, W.eared, W.hooded, W.georgian, W.steel], stucco: [W.sash, W.georgian, W.casement, W.eared, W.steel],
      modern: [W.sash, W.casement, ['win-georgian', 1], ['win-ptac', 1.4]],
    },
    [FACADE.SMALL]: {
      brick: [W.sash, W.segmental, W.georgian, W.hooded, ['win-casement', 0.8], W.jack], stone: [W.sash, W.georgian, W.eared, W.steel],
      stucco: [W.sash, W.casement, W.georgian, ['win-eared', 1], W.steel], modern: [W.sash, W.casement, ['win-ptac', 1.6], ['win-steel', 0.8]],
    },
    [FACADE.PUNCHED]: {
      brick: [W.sash, W.georgian, W.tripartite, W.casement, ['win-eared', 1], W.jack, W.mullion], stone: [W.sash, W.tripartite, W.casement, ['win-eared', 1], W.mullion, W.steel],
      stucco: [W.sash, W.georgian, W.tripartite, W.casement, W.steel],
      modern: [['win-punched-modern', 2.2], ['win-box-frame', 1.6], ['win-fins', 1.2], ['win-casement', 0.8], ['win-splay', 2], ['win-ptac', 1.4], ['win-grid', 1]],
    },
    [FACADE.CLASSIC]: {
      brick: [['win-arched', 1.4], ['win-arched-stone', 1], ['win-pedimented', 1], W.tripartite, W.guard, W.mullion], stone: [['win-arched-stone', 2.4], ['win-pedimented', 1.8], W.tripartite, W.guard, W.mullion],
      stucco: [['win-arched-stone', 2], ['win-pedimented', 1.4], W.tripartite, W.guard],
    },
    [FACADE.RIBBON]: { modern: [['win-ribbon', 2], ['win-ribbon-shade', 1], ['win-ribbon-fin', 1.4]] },
    [FACADE.INDUSTRIAL]: { any: [['win-industrial', 2], ['atl-loft-window', 2]] },
    [FACADE.MODERN_RES]: { modern: [['win-sliding-door', 2], ['win-french-door', 1.2], ['win-res-panel', 1.8], ['win-grid', 1.2]] },
    [FACADE.VICTORIAN]: { any: [['win-victorian', 2], ['win-gable', 1.4]] },
    [FACADE.OFFICE_MODERN]: { modern: [['win-punched-modern', 2], ['win-fins', 1.6], ['win-box-frame', 1.2], ['win-splay', 1.6], ['win-grid', 1.2]] },
  },
  house: {
    brick: [['house-brick', 2.4], ['house-shutter', 1.6], ['win-jack', 1], ['win-georgian', 0.6]], siding: [['house-sash', 2.4], ['house-craft', 2], ['house-shutter', 1], ['win-gable', 0.8]],
    any: [['house-sash', 1.6], ['house-craft', 1.6], ['house-shutter', 1.4], ['win-casement', 0.8]],
  },
  curtain: { any: [['cw-cap', 2.2], ['cw-fin', 1.8], ['cw-ibeam', 1.4], ['cw-shade', 1], ['cw-box', 1.4], ['cw-baguette', 1]] },
  band: { any: [['band-panel', 2], ['band-fluted', 1.4], ['band-metal', 1.2]] },
  slot: { stone: [['slot-deco', 2], ['slot-fluted', 1]], brick: [['slot-deco', 1], ['slot-grid', 1]], any: [['slot-fluted', 2], ['slot-grid', 1.4], ['slot-deco', 0.6]] },
  shop: {
    old: [['aluminium', 2], ['timber', 3], ['deco', 1.3], ['arch', 1.2], ['steel', 0.8], ['ny-castiron-column', 1]],
    new: [['aluminium', 3], ['steel', 2.4], ['deco', 0.5], ['timber', 0.5]],
  },
  door: {
    office: { tall: [['lobby-entrance', 3], ['double-door-canopy', 1.2], ['entrance-deco', 0.8]], old: [['entrance-deco', 1.4], ['entrance-portico', 1.6], ['office-arch-door', 1.6], ['double-door-canopy', 1]], new: [['double-door-canopy', 2.4], ['single-door-canopy', 1], ['entrance-canopy', 0.8]] },
    res: { tall: [['entrance-canopy', 2.4], ['lobby-entrance', 1], ['entrance-deco', 1]], old: [['stoop-door', 2.6], ['ny-stoop', 2.6], ['entrance-portico', 1.4], ['entrance-canopy', 1], ['entrance-deco', 1]], new: [['double-door-canopy', 1.6], ['entrance-canopy', 1.6], ['stoop-door', 1.2], ['single-door-canopy', 0.6]] },
  },
  base: {
    office: { tall: [['base-lobby', 3], ['base-stone', 1.2]], old: [['base-stone', 3], ['base-brick', 1.4]], new: [['base-lobby', 3], ['base-planter', 0.8]] },
    res: { tall: [['base-planter', 1.4], ['base-lobby', 1.2], ['base-stone', 0.6]], old: [['base-brick', 3], ['base-stone', 1.6], ['none', 0.5]], new: [['base-planter', 2.4], ['base-lobby', 0.8], ['none', 0.4]] },
    industrial: { any: [['base-loft', 1]] },
  },
  cornice: {
    brick: [['cornice-bracketed', 2], ['cornice-classic', 1.2], ['cornice-corbel', 2.6], ['cornice-dentil', 1.6], ['chi-terracotta-cornice', 1]],
    stone: [['cornice-classic', 2.4], ['cornice-dentil', 2], ['cornice-bracketed', 1], ['cornice-deco', 1.4], ['chi-terracotta-cornice', 2]],
    stucco: [['cornice-dentil', 2], ['cornice-classic', 1.6], ['cornice-deco', 1.2], ['cornice-bracketed', 1]],
    siding: [['cornice-bracketed', 3], ['cornice-dentil', 1]], modern: [['cornice-modern', 1]],
  },
  course: { stone: [['string-course', 2], ['string-fret', 1.2]], brick: [['string-course', 2.4], ['string-fret', 0.6], ['brick-band', 2]], any: [['string-course', 1]] },
  top: { stone: [['none', 4], ['balustrade', 1]], stucco: [['none', 6], ['balustrade', 1]], any: [['none', 1]] },
  crest: {
    brick: [['none', 7], ['crest-arch', 1.6], ['crest-pediment', 0.8]], stone: [['none', 6], ['crest-pediment', 1.2], ['crest-deco', 1]],
    stucco: [['none', 6], ['crest-deco', 1], ['crest-pediment', 0.7]], any: [['none', 1]],
  },
  bay: { brick: [['none', 6], ['bay-window', 0.8], ['chi-bay-window', 3]], stone: [['none', 8], ['bay-window', 0.6], ['chi-bay-window', 3]], any: [['none', 1]] },
  balcony: { modern: [['balcony-panel', 1.5], ['balcony-glass', 2], ['balcony-rail', 1.5], ['balcony-box', 1]], any: [['balcony-rail', 1]] },
  juliet: { any: [['none', 1], ['juliet-rail', 1]] },
  curved: { stone: [['none', 4], ['balcony-curved', 1]], stucco: [['none', 4], ['balcony-curved', 1]], any: [['none', 1]] },
  panel: { brick: [['none', 4], ['spandrel-brick', 1.4], ['spandrel-iron', 0.4]], stone: [['none', 4], ['spandrel-deco', 1], ['spandrel-iron', 0.8]], modern: [['none', 1.6], ['spandrel-metal', 1.6]], any: [['none', 1]] },
  pier: { brick: [['none', 1], ['brick-pier', 1.8]], stone: [['none', 1.4], ['pilaster', 1]], any: [['none', 1]] },
  awning: { old: [['awning-shed', 3], ['awning-dome', 1]], new: [['awning-shed', 2.4], ['canopy-rods', 1], ['atl-glass-canopy', 1]] },
  tank: { any: [['tank', 2], ['tank-steel', 1]] },
};
/** The pieces of each shop-front family: a display bay, and a bay with its door (a door that may hang either side). */
export const SHOP = {
  aluminium: { bay: 'display-bay', door: 'shop-bay-door', turn: true }, timber: { bay: 'shop-timber', door: 'shop-timber-door' },
  deco: { bay: 'shop-deco', door: 'shop-deco-door' }, steel: { bay: 'shop-steel', door: 'shop-steel-door', turn: true },
  arch: { bay: 'shop-arch', door: 'office-arch-door' }, 'ny-castiron-column': { bay: 'shop-steel', door: 'shop-timber-door', column: 'ny-castiron-column' },
};
/** Shop-front paint: greens, reds, blues, mustard, a cream; the last three (black, greys, bronze) are half of the steel and aluminium fronts. */
export const SHOP_PAINT = [[0.07, 0.24, 0.15], [0.4, 0.06, 0.06], [0.07, 0.14, 0.34], [0.55, 0.32, 0.06], [0.82, 0.77, 0.64], [0.06, 0.28, 0.31], [0.46, 0.15, 0.05], [0.24, 0.33, 0.27], [0.07, 0.07, 0.075], [0.16, 0.17, 0.18], [0.3, 0.27, 0.23]];

/** A building's wall for the mix: 'brick', 'stone', 'stucco', 'siding', or 'modern' (what is not pre-war). */
export function kitWall(st) {
  if (st.pbr === PBR.WOOD_SIDING) return 'siding';
  if (!st.prewar) return 'modern';
  if (st.pbr === PBR.BRICK_RED || st.pbr === PBR.BRICK_DARK || st.pbr === PBR.BRICK_PAINTED) return 'brick';
  return st.pbr === PBR.STUCCO_A || st.pbr === PBR.STUCCO_B ? 'stucco' : 'stone';
}
/** A list of KIT_MIX's by key, or its 'any', or none. */
export const mixList = (table, key) => (table && (table[key] || table.any)) || [];
/**
 * A list's piece by weight at h (0..1): city: the style's kitMix; ok(name): whether it fits (one that does not is left
 * out). null when nothing is left.
 */
export function kitPick(list, h, city = null, ok = null) {
  let sum = 0;
  const w = list.map(([n, k]) => { const v = k * ((city && city[n]) ?? KIT_LOCAL[n] ?? 1); const u = v > 0 && (n === 'none' || !ok || ok(n)) ? v : 0; sum += u; return u; });
  if (!(sum > 0)) return null;
  let t = h * sum;
  for (let i = 0; i < w.length; i++) if (w[i] > 0 && (t -= w[i]) < 0) return list[i][0];
  for (let i = w.length - 1; i >= 0; i--) if (w[i] > 0) return list[i][0];
  return null;
}
/** The pick first, then the rest by weight: what to try where a bay is too narrow or too low for it. */
export function kitOrder(list, h, city = null) {
  const first = kitPick(list, h, city), wt = ([n, k]) => k * ((city && city[n]) ?? KIT_LOCAL[n] ?? 1);
  return first === null ? [] : [first, ...list.filter((e) => e[0] !== first && wt(e) > 0).sort((a, b) => wt(b) - wt(a)).map((e) => e[0])];
}
/** A building's choices: a hash 0..1 of its seed and a key (no draws from its generators). */
export const khash = (seed, k) => {
  let h = (Math.floor(seed * 4294967296) ^ Math.imul(k + 1, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};
/**
 * The shop behind bay i of a street wall of n bays: one to three bays, a door in one of them, a shop-front family (the
 * building's, `family`, or for one shop in four another off `list`), a trade and a paint. key: the wall's.
 */
export function kitTenant(seed, key, i, n, family, list, city = null) {
  const at = (k) => khash(seed, 600 + key * 16 + k);
  let a = 0, k = 0, w = 1;
  for (; ; k += 5) { w = Math.min(1 + Math.floor(at(k) * 3), n - a); if (i < a + w || w < 1) break; a += w; }
  const t = at(k + 1), own = at(k + 2);
  return {
    first: a, bays: w, entry: i === a + Math.floor(at(k + 3) * w), shop: own < 0.75 ? family : kitPick(list, (own - 0.75) * 4, city) || family,
    trade: t < 0.05 ? 'closed' : t < 0.17 ? 'cafe' : t < 0.25 ? 'grocer' : null, paint: at(k + 4),
  };
}
