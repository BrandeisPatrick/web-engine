// BuildingDesign: a building's own design, written by someone (or an AI) who has looked the real building up, in place of
// the style Buildings.js draws by chance. Opt-in: BuildingBuilder style.designs (MapWorld buildings.style.designs) is a
// design file, { city, center: { lat, lon }, areas: { <name>: [[x, z], ...] }, records: [record, ...] }
// (samples/public/<city>/map/designs.json; written with tools/building-designs.mjs; ENGINE.md "Building designs").
// A record:
//   n, at       the key: the map's name (left out when the map has none, or when the name is a business's, a hotel's
//               or a shop's: no brand names) and the footprint's centroid [x, z] in the bake frame (m), as
//               BuildingBuilder.footprint(b).c gives it. A named record takes every footprint of its name within 150 m
//               (a building's parts), one without a name the footprint whose centroid is within 6 m, whatever its name;
//               the nearest record wins. A footprint no record takes keeps the style it drew, exactly as before.
//   year, style the era (a year, about; before 1940 is pre-war masonry detail) and the style family (STYLES; for people)
//   wall        WALLS; colour '#rrggbb' the wall as seen (for 'glass' the glass's tint); trim '#rrggbb' (cornice,
//               courses, sills, the base) or left out
//   windows     WINDOWS (near the car with the building kit 'arched' is round-headed, 'punched' and 'pairs' pre-war
//               double-hung); bay: the window rhythm (m), or left out: 4 m before 1940 (each bay is a window
//               unit of the kit, and those units are what the designs cost), else WINDOWS' own
//   ground      'shops' | 'lobby' | 'blank'; top: 'cornice' | 'parapet' | 'crown' (a cornice and bands);
//               ornament 0 (none) to 3 (rich): reveal depth, lintels, string courses; condition 'fine' | 'worn' | 'vacant'
//   source      'lookup' (the pages of url, one address or a list, say so), 'data' (the map's tags) or 'inferred' (a
//               plain guess from district, neighbours, height); confidence 'high' (a source for the year and for the
//               look), 'medium' (for one of the two) or 'low' (for neither); why: one line, what is not known included
// designStyle consumes no random draws: the style's draws stay in number and order with or without a record.
import * as THREE from 'three';
import { FACADE, PBR } from './FacadeTextures.js';
import { clamp } from './geom.js';

export const STYLES = ['victorian', 'romanesque-revival', 'early-skyscraper', 'beaux-arts', 'renaissance-revival', 'gothic-revival',
  'georgian-revival', 'commercial', 'art-deco', 'moderne', 'mid-century-modern', 'brutalist', 'postmodern', 'contemporary',
  'contemporary-glass', 'industrial', 'craftsman'];
/** wall -> the PBR set (designStyle picks the facade's category from the era, use and windows) */
export const WALLS = {
  brick: PBR.BRICK_RED, 'brick-brown': PBR.BRICK_DARK, 'brick-buff': PBR.BRICK_PAINTED, 'brick-painted': PBR.BRICK_PAINTED,
  stone: PBR.GRANITE, terracotta: PBR.CONCRETE_PANEL, stucco: PBR.STUCCO_A, concrete: PBR.CONCRETE_ROUGH,
  precast: PBR.CONCRETE_PANEL, metal: PBR.PLAIN, glass: PBR.PLAIN, wood: PBR.WOOD_SIDING,
};
/** windows -> [facade layer, bay width m] */
export const WINDOWS = {
  punched: [FACADE.PUNCHED, 3], pairs: [FACADE.PAIR, 3.2], arched: [FACADE.CLASSIC, 3], small: [FACADE.SMALL, 2.6],
  sash: [FACADE.VICTORIAN, 2.3], slots: [FACADE.VERTICAL, 2.4], ribbon: [FACADE.RIBBON, 3.2], grid: [FACADE.OFFICE_MODERN, 3.2],
  storey: [FACADE.MODERN_RES, 3.4], industrial: [FACADE.INDUSTRIAL, 4], garage: [FACADE.GARAGE, 3.2], glass: [-1, 1.5], none: [-1, 3.2],
};
export const DESIGN_ENUMS = {
  style: STYLES, wall: Object.keys(WALLS), windows: Object.keys(WINDOWS), ground: ['shops', 'lobby', 'blank'], top: ['cornice', 'parapet', 'crown'],
  condition: ['fine', 'worn', 'vacant'], confidence: ['high', 'medium', 'low'], source: ['lookup', 'data', 'inferred'],
};

const index = new WeakMap();
/** The record of a footprint named `name` ('' for none) whose centroid is (x, z) in the bake frame, or null. */
export function designFor(designs, name, x, z) {
  let ix = index.get(designs);
  if (!ix) {
    ix = new Map();
    for (const r of designs.records || designs) { const k = r.n || ''; if (!ix.has(k)) ix.set(k, []); ix.get(k).push(r); }
    index.set(designs, ix);
  }
  return (name && nearest(ix.get(name), x, z, 150)) || nearest(ix.get(''), x, z, 6);
}
function nearest(list, x, z, r) {
  let best = null;
  if (list) for (const q of list) { const d = Math.hypot(q.at[0] - x, q.at[1] - z); if (d < r) { r = d; best = q; } }
  return best;
}

const c3 = new THREE.Color();
/** A wall colour as a tint on the tintable sets' neutral albedo (0.58 linear): the colour itself where it fits. */
const wallTint = (hex, k = 1) => {
  c3.setStyle(hex, THREE.SRGBColorSpace);
  const m = Math.max(c3.r, c3.g, c3.b, 0.58) / 0.58;
  return [c3.r, c3.g, c3.b].map((v) => clamp(Math.round((v / 0.58 / m) * k * 255), 0, 255));
};
const glassTint = (hex) => { c3.setStyle(hex, THREE.SRGBColorSpace); return [c3.r, c3.g, c3.b].map((v) => clamp(Math.round(v * 255), 0, 255)); };

/** The record `d` onto the style `st` that Buildings.js drew for building b of height h (in place). */
export function designStyle(st, d, b, h) {
  const pre = d.year < 1940, [win, bayW] = WINDOWS[d.windows] || WINDOWS.punched, orn = clamp(d.ornament | 0, 0, 3);
  const wear = d.condition === 'worn' ? 0.9 : d.condition === 'vacant' ? 0.82 : 1;
  st.design = d; st.prewar = pre; st.fireEscape = false; st.balconies = false; st.bays = d.wall === 'wood';
  if (d.windows === 'glass') {
    // the curtain wall of its era: opaque spandrel panels before 1980, spandrel bands to 2000, floor-to-ceiling glass since
    Object.assign(st, { cat: 'glass', curtain: true, win: -1, bayW: d.bay || bayW, floorH: 3.9, pbr: PBR.CONCRETE_PANEL, tint: wallTint('#a9a9a6'), // (the roof's parapet)
      glassVariant: d.year < 1980 ? 2 : d.year < 2000 ? 0 : 1, glassTint: glassTint(d.colour), store: d.ground === 'shops' });
    return st;
  }
  const res = /^(apartments|residential|house|detached|terrace|dormitory|hotel)$/.test(b.t || '');
  st.cat = d.windows === 'garage' ? 'garage' : d.wall === 'wood' ? 'victorian' : pre && d.wall !== 'concrete' && d.wall !== 'metal' ? 'masonry' : res || d.windows === 'storey' ? 'res' : 'office';
  st.curtain = false; st.win = win; st.bayW = d.bay || (pre ? Math.max(4, bayW) : bayW); st.pbr = WALLS[d.wall] ?? PBR.CONCRETE_PANEL;
  st.floorH = { masonry: 3.7, victorian: 3.3, res: 3.1, garage: 3.1 }[st.cat] || 3.8;
  if (b.lv > 0 && h / b.lv > 2.6 && h / b.lv < 6) st.floorH = h / b.lv;
  // brick red and brown keep their own colour (their sets are not neutral): a near-white tint, darkened by wear
  st.tint = st.pbr === PBR.BRICK_RED || st.pbr === PBR.BRICK_DARK ? wallTint('#ffffff', 0.96 * wear) : wallTint(d.colour, wear);
  st.trimPbr = d.wall === 'wood' ? PBR.PLAIN : PBR.CONCRETE_PANEL;
  st.trimTint = d.trim ? wallTint(d.trim, wear) : /^brick/.test(d.wall) ? wallTint('#d8cfbd', wear) : st.tint.map((v) => Math.min(255, Math.round(v * 1.06)));
  st.basePbr = pre ? PBR.GRANITE : -1; st.baseTint = pre ? st.trimTint.map((v) => Math.round(v * 0.78)) : null;
  st.depth = d.windows === 'slots' ? 0.32 : d.windows === 'garage' ? 0.5 : 0.12 + 0.05 * orn;
  st.sill = !/^(ribbon|grid|storey|garage|none)$/.test(d.windows); st.lintel = pre && orn >= 1;
  st.cornice = d.top !== 'parapet' && h > 7;
  st.courses = d.top === 'crown' || orn >= 2 ? (h > 20 ? 2 : 1) : orn === 1 && h > 14 ? 1 : 0;
  st.store = d.ground === 'shops' && d.condition !== 'vacant' && h > 3.6 && !b.mh && st.cat !== 'garage';
  return st;
}
