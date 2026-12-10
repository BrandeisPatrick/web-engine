// Liveries: made-up companies' colours, names and marks on the side panels and rear doors of the vans modelled in
// Blender (tools/blender/cars/van.py: van-cargo-high, van-cargo-low, van-shuttle; stepvan.py: step-van, whose rear
// panel is a thin band over the roll-up door: there only the name, on the paint). A few van bodies times many liveries
// make the variety: every livery that fits a body is one look of that body.
//
//   LIVERIES                      the data: { id, name, kind, paint, accent, accent2, panel, ink, layout, mark, lines,
//                                 fits, plain } (sRGB hex strings), all invented
//   pickLivery(type, h)           a livery for a body type from h in [0, 1) (weighted: plain vans common, no company
//                                 dominates), or null if none fits; liveryHash(seed, id) is the traffic's stable h
//   liveryColor(type, livery, out) the instance colour that draws it: the paint, red + 2 x (cell + 1) when the body has
//                                 an atlas cell for it (createVehicleMaterial decodes it; a plain paint stays < 2)
//   setLiveryAtlasWidth(px)       the atlas size for a tier (default 2048 x 4096; phones 1024 x 2048)
//
// The atlas: ONE canvas texture drawn at load time from this data (no image downloads): 4 x 14 cells, one per (body,
// livery that fits it), each laid out like the body's UV contract: three bands, top to bottom LEFT side, RIGHT side,
// REAR doors (the mesh's first UV set: v 2/3..1, 1/3..2/3, 0..1/3; u left to right as seen from outside), each band
// drawn at its panel's real size in metres (the model's root extras `livery: { left: [w, h], ... }`), so marks are
// round and text is not stretched on any body. Text goes in the panel's tallest strip that the Livery faces cover
// (the shuttle's side windows cut its panels in two: the name below them, the tagline above). Mip-mapped; a small
// gutter around each band. registerLiveryBody(type, panels) (VehicleModel.js does it for a model with a `Livery`
// material and the extras) adds the body's cells and redraws. The vehicle material (Vehicles.js) samples the cell on
// `Livery` faces at the hero and mid levels; the far level paints them the cell's average colour (uLivAvg).
// Cost: no draw call, attribute or instance value more (the cell rides in the instance colour); the atlas is
// 2048 x 4096 RGBA with mips, 42.7 MiB on the GPU (1024 x 2048: 10.7 MiB), 55 of its 56 cells used.
import * as THREE from 'three';
import { markCompressible } from '../render/TextureCompress.js';

export const LIVERY_COLS = 4, LIVERY_ROWS = 14, LIVERY_CELLS = LIVERY_COLS * LIVERY_ROWS;
/** Gutters, as a share of a cell's width (u) and of a band's height (v); the shader insets by the same. */
export const LIVERY_GUTTER = [0.02, 0.06];

const HIGH = 'van-cargo-high', LOW = 'van-cargo-low', SHUTTLE = 'van-shuttle', STEP = 'step-van';
const CARGO = [HIGH, LOW], VANS = [HIGH, LOW, SHUTTLE], ALL = [...VANS, STEP];
/** The van bodies the liveries are drawn for. */
export const LIVERY_BODIES = ALL;
/** Pick weight of a plain livery against 1 for a company: plain vans are the common ones. */
const PLAIN_WEIGHT = 2;

// layouts: plain (paint only, a small door text), stripes (two along the bottom), skirt (a lower block), band (a
// panel-coloured band holding the name), swoosh (a wedge rising to the front), split (the rear part in the accent)
// marks: arrow, chevron, leaf, bolt, drop, wave, key, ring, sun, bubble, house
const L = (id, name, kind, o) => ({ id, name, kind, accent2: o.accent, panel: o.paint, ink: '#ffffff', lines: [], plain: false, ...o });
/** @type {{ id: string, name: string, kind: string, paint: string, accent: string, accent2: string, panel: string, ink: string, layout: string, mark: string|null, lines: string[], fits: string[], plain: boolean, serif?: boolean }[]} */
export const LIVERIES = [
  // plain fleet vans
  L('plain-white', 'Plain white', 'plain', { paint: '#efefeb', accent: '#efefeb', layout: 'plain', mark: null, fits: ALL, plain: true }),
  L('plain-silver', 'Plain silver', 'plain', { paint: '#b4b7bb', accent: '#b4b7bb', layout: 'plain', mark: null, fits: ALL, plain: true }),
  L('plain-grey', 'Plain grey', 'plain', { paint: '#5f6368', accent: '#5f6368', layout: 'plain', mark: null, fits: ALL, plain: true }),
  L('fleet-white', 'Fleet white, door number', 'plain', { paint: '#ecece7', accent: '#ecece7', ink: '#2b2d31', layout: 'plain', mark: null, lines: ['FLEET 24'], fits: ALL, plain: true }),
  L('hire-silver', 'Silver, hire number', 'plain', { paint: '#c4c6c9', accent: '#c4c6c9', ink: '#24262a', layout: 'plain', mark: null, lines: ['ON HIRE  555-0114'], fits: ALL, plain: true }),
  // any body
  L('roadly', 'Roadly Van Rental', 'rental', { paint: '#f2f2ee', accent: '#2f9e5b', accent2: '#1d3557', ink: '#1d3557', layout: 'stripes', mark: 'ring', lines: ['ROADLY', 'Van rental  -  by the day'], fits: VANS }),
  // shuttles
  L('skyport', 'Skyport Shuttle', 'airport shuttle', { paint: '#f4f4f0', accent: '#1b5fa8', accent2: '#6cc3e8', ink: '#1b5fa8', layout: 'swoosh', mark: 'arrow', lines: ['SKYPORT', 'Airport shuttle  -  all terminals'], fits: [SHUTTLE] }),
  L('grand-palms', 'Grand Palms Hotel', 'hotel shuttle', { paint: '#1f4d3b', accent: '#c9a85a', ink: '#f3e7c4', layout: 'stripes', mark: 'leaf', lines: ['GRAND PALMS', 'Hotel guest shuttle'], fits: [SHUTTLE], serif: true }),
  L('harborview', 'Harborview Inn', 'hotel shuttle', { paint: '#1c2b4a', accent: '#dfe6ee', panel: '#dfe6ee', ink: '#1c2b4a', layout: 'band', mark: 'wave', lines: ['HARBORVIEW INN', 'Courtesy shuttle'], fits: [SHUTTLE], serif: true }),
  L('park-ride', 'Park & Ride Lot C', 'parking shuttle', { paint: '#e9e9e4', accent: '#e2742b', accent2: '#3a3d42', ink: '#3a3d42', layout: 'skirt', mark: 'chevron', lines: ['PARK & RIDE', 'Lot C  -  every 10 min'], fits: [SHUTTLE] }),
  L('campus-loop', 'Campus Loop', 'campus shuttle', { paint: '#7a1f2b', accent: '#f0ece4', ink: '#f0ece4', layout: 'split', mark: 'sun', lines: ['CAMPUS LOOP', 'Free student shuttle'], fits: [SHUTTLE] }),
  L('sunrise', 'Sunrise Community Rides', 'community shuttle', { paint: '#f6efe2', accent: '#e39b3a', accent2: '#b5462f', ink: '#7a3b22', layout: 'swoosh', mark: 'sun', lines: ['SUNRISE', 'Community ride service'], fits: [SHUTTLE] }),
  // cargo vans, both heights
  L('swiftline', 'Swiftline Couriers', 'courier', { paint: '#13807a', accent: '#f4d35e', accent2: '#0b4f4b', layout: 'swoosh', mark: 'arrow', lines: ['SWIFTLINE', 'Same-day courier'], fits: [...CARGO, STEP] }),
  L('parcelhop', 'ParcelHop', 'parcel delivery', { paint: '#ecece8', accent: '#7bbf3a', accent2: '#2b2d31', ink: '#2b2d31', layout: 'skirt', mark: 'chevron', lines: ['PARCELHOP', 'Parcels  -  next day'], fits: [...CARGO, STEP] }),
  L('northside', 'Northside Plumbing', 'plumber', { paint: '#ffffff', accent: '#1d4e89', accent2: '#3fa7d6', ink: '#1d4e89', layout: 'split', mark: 'drop', lines: ['NORTHSIDE', 'Plumbing & heating  555-0147'], fits: CARGO }),
  L('bright-volt', 'Bright Volt Electric', 'electrician', { paint: '#24262a', accent: '#f2c230', ink: '#f2c230', layout: 'stripes', mark: 'bolt', lines: ['BRIGHT VOLT', 'Electricians  555-0163'], fits: CARGO }),
  // tall cargo vans
  L('fresh-basket', 'Fresh Basket', 'grocery delivery', { paint: '#2e7d32', accent: '#f6c945', panel: '#f7f5ec', ink: '#2e7d32', layout: 'band', mark: 'leaf', lines: ['FRESH BASKET', 'Groceries to your door'], fits: [HIGH, STEP] }),
  L('easy-lift', 'Easy Lift Movers', 'movers', { paint: '#f08a24', accent: '#263a5c', ink: '#263a5c', layout: 'split', mark: 'house', lines: ['EASY LIFT', 'Movers  -  local & long distance'], fits: [HIGH] }),
  L('metro-utility', 'Metro Utility', 'utility crew', { paint: '#f4f4f0', accent: '#ff6a13', accent2: '#3a3d42', ink: '#3a3d42', layout: 'stripes', mark: 'bolt', lines: ['METRO UTILITY', 'Field crew 12'], fits: [HIGH] }),
  L('harbor-foods', 'Harbor Foods', 'food supplier', { paint: '#ffffff', accent: '#0f5c8c', panel: '#0f5c8c', ink: '#ffffff', layout: 'band', mark: 'wave', lines: ['HARBOR FOODS', 'Restaurant supply'], fits: [HIGH, STEP] }),
  L('citrus-grove', 'Citrus Grove', 'juice wholesaler', { paint: '#f6a21a', accent: '#3a7d2c', panel: '#fff6e0', ink: '#3a7d2c', layout: 'band', mark: 'sun', lines: ['CITRUS GROVE', 'Fresh juice wholesale'], fits: [HIGH, STEP] }),
  L('clearview', 'Clearview Glass', 'glaziers', { paint: '#2f6f9f', accent: '#dbe9f3', accent2: '#173a55', ink: '#ffffff', layout: 'skirt', mark: 'house', lines: ['CLEARVIEW', 'Windows & glass'], fits: [HIGH] }),
  // short cargo vans
  L('petal-stem', 'Petal & Stem', 'florist', { paint: '#f3d6dc', accent: '#5a8f4e', accent2: '#b0456b', ink: '#5a8f4e', layout: 'swoosh', mark: 'leaf', lines: ['Petal & Stem', 'Florist'], fits: [LOW], serif: true }),
  L('crumb-street', 'Crumb Street Bakery', 'bakery', { paint: '#f2e6cf', accent: '#8a2d3b', panel: '#8a2d3b', ink: '#f2e6cf', layout: 'band', mark: 'ring', lines: ['CRUMB STREET', 'Bakery  -  baked at dawn'], fits: [LOW, STEP], serif: true }),
  L('bubble-wash', 'Bubble Wash', 'laundry', { paint: '#dff1fb', accent: '#2a7fc1', accent2: '#8fd0f2', ink: '#2a7fc1', layout: 'skirt', mark: 'bubble', lines: ['BUBBLE WASH', 'Laundry pickup & delivery'], fits: [LOW, STEP] }),
  L('keystone', 'Keystone Locksmiths', 'locksmith', { paint: '#7d1d1d', accent: '#f0f0f0', ink: '#f0f0f0', layout: 'stripes', mark: 'key', lines: ['KEYSTONE', 'Locksmiths  -  24 h'], fits: [LOW] }),
  L('pixel-fix', 'Pixel Fix', 'repairs', { paint: '#20406a', accent: '#39c0c8', accent2: '#e8eef4', ink: '#e8eef4', layout: 'swoosh', mark: 'ring', lines: ['PIXEL FIX', 'Phone & laptop repair'], fits: [LOW] }),
];
const BY_ID = new Map(LIVERIES.map((l) => [l.id, l]));
/** @param {string} id */
export const liveryById = (id) => BY_ID.get(id) || null;

/**
 * A livery for a body type, from h in [0, 1): weighted among the liveries that fit it (plain ones x PLAIN_WEIGHT).
 * @param {string} type @param {number} h @returns {typeof LIVERIES[number] | null}
 */
export function pickLivery(type, h) {
  let tot = 0;
  for (const l of LIVERIES) if (l.fits.includes(type)) tot += l.plain ? PLAIN_WEIGHT : 1;
  if (!tot) return null;
  let r = h * tot;
  for (const l of LIVERIES) if (l.fits.includes(type)) { r -= l.plain ? PLAIN_WEIGHT : 1; if (r < 0) return l; }
  return LIVERIES.filter((l) => l.fits.includes(type)).pop() || null;
}

/** A stable hash of (seed, vehicle id) in [0, 1). */
export function liveryHash(seed, id) {
  let x = Math.imul((id | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(seed | 0, 0xc2b2ae35);
  x ^= x >>> 16; x = Math.imul(x, 0x7feb352d); x ^= x >>> 15; x = Math.imul(x, 0x846ca68b); x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

// ------------------------------------------------------------------ bodies and cells
const BODIES = new Map(); // type -> { panels: { left: [w, h], right, rear }, strips: { left: [[v0, v1], ...], ... } }
const CELLS = []; // [{ type, livery }], index = cell
/**
 * A van body with a `Livery` material: its panels' sizes in metres and the strips (band-local v ranges, tallest first)
 * its Livery faces cover. Adds a cell per livery that fits it and redraws the atlas if it exists.
 * @param {string} type @param {{ left: number[], right: number[], rear: number[] }} panels
 * @param {{ left?: number[][], right?: number[][], rear?: number[][] }} [strips]
 */
export function registerLiveryBody(type, panels, strips = {}) {
  const fresh = !BODIES.has(type);
  BODIES.set(type, { panels, strips });
  if (fresh) for (const l of LIVERIES) if (l.fits.includes(type)) {
    if (CELLS.length >= LIVERY_CELLS) throw new Error(`registerLiveryBody(${type}): more than ${LIVERY_CELLS} livery cells`);
    CELLS.push({ type, livery: l });
  }
  averageCells();
  if (_atlas) drawAtlas();
}
/** The atlas cell of (body type, livery), or -1. */
export function liveryCell(type, livery) { return CELLS.findIndex((c) => c.type === type && c.livery === livery); }

/**
 * The instance colour (linear) that draws `livery` on a van of `type`: its paint, with the cell in red (+ 2 x (cell + 1));
 * just the paint when the body has no cell for it.
 * @param {string} type @param {typeof LIVERIES[number]} livery @param {THREE.Color} [out]
 */
export function liveryColor(type, livery, out = new THREE.Color()) {
  out.set(livery.paint);
  const c = liveryCell(type, livery);
  if (c >= 0) out.r += 2 * (c + 1);
  return out;
}

// ------------------------------------------------------------------ the atlas
let _atlas = null, _width = 2048, _drawn = 0;
/** Shared uniforms of every vehicle material: the atlas and each cell's average colour (linear) for the far level. */
export const liveryUniforms = { tLivery: { value: null }, uLivAvg: { value: new Float32Array(LIVERY_CELLS * 3) } };

/** The atlas width in pixels (height twice it), before the atlas is first used. Desktop 2048, phones 1024. */
export function setLiveryAtlasWidth(px) {
  _width = px;
  if (_atlas) drawAtlas();
}

const newCanvas = (w, h) => {
  if (typeof document !== 'undefined') { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  return typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : null;
};

/**
 * The livery atlas: a mip-mapped CanvasTexture, drawn when a material first asks for it after a van body registered
 * (pages without vans never make it); null before that or without a canvas (Node). The canvas is freed after upload.
 */
export function getLiveryAtlas() {
  if (!_atlas && BODIES.size && newCanvas(1, 1)) {
    _atlas = new THREE.CanvasTexture(/** @type {HTMLCanvasElement} */ (newCanvas(1, 1)));
    _atlas.colorSpace = THREE.SRGBColorSpace; _atlas.flipY = false; _atlas.anisotropy = 4; _atlas.name = 'livery-atlas';
    _atlas.onUpdate = () => { const c = _atlas.image; c.width = c.height = 1; }; // the GPU copy is all that is needed
    liveryUniforms.tLivery.value = _atlas;
    drawAtlas();
    markCompressible(_atlas, 'rgb'); // Vehicles.js reads .rgb
  }
  return _atlas;
}

function drawAtlas() {
  const c = newCanvas(_width, _width * 2);
  if (_drawn && _drawn !== _width) _atlas.dispose(); // a new size: new GPU storage
  _drawn = _width;
  drawCells(c.getContext('2d'), c.width, c.height);
  _atlas.image = c; _atlas.needsUpdate = true;
}

/** The far level's colour of each cell: its two side bands averaged (drawn small); the paint without a canvas. */
function averageCells() {
  const w = 64, h = 128, c = newCanvas(w, h), A = liveryUniforms.uLivAvg.value, col = new THREE.Color();
  const g = c && c.getContext('2d', { willReadFrequently: true });
  if (g) drawCells(g, w, h);
  const px = g && g.getImageData(0, 0, w, h).data, cw = w / LIVERY_COLS, ch = h / LIVERY_ROWS;
  CELLS.forEach(({ livery }, i) => {
    if (!px) col.set(livery.paint); else {
      const x0 = Math.ceil((i % LIVERY_COLS) * cw), y0 = Math.ceil(Math.floor(i / LIVERY_COLS) * ch), s = [0, 0, 0];
      let n = 0;
      for (let y = y0; y < y0 + Math.floor(ch * 2 / 3); y++) for (let x = x0; x < x0 + Math.floor(cw); x++, n++) for (let k = 0; k < 3; k++) s[k] += px[(y * w + x) * 4 + k];
      col.setRGB(s[0] / n / 255, s[1] / n / 255, s[2] / n / 255, THREE.SRGBColorSpace);
    }
    A[i * 3] = col.r; A[i * 3 + 1] = col.g; A[i * 3 + 2] = col.b;
  });
}

function drawCells(g, W, H) {
  const cw = W / LIVERY_COLS, ch = H / LIVERY_ROWS, bh = ch / 3, [gu, gv] = LIVERY_GUTTER;
  g.clearRect(0, 0, W, H);
  CELLS.forEach(({ type, livery }, i) => {
    const body = BODIES.get(type), x0 = (i % LIVERY_COLS) * cw, y0 = Math.floor(i / LIVERY_COLS) * ch;
    ['left', 'right', 'rear'].forEach((side, t) => {
      const [w, h] = body.panels[side], top = y0 + t * bh;
      g.save();
      g.beginPath(); g.rect(x0, top, cw, bh); g.clip();
      g.fillStyle = livery.paint; g.fillRect(x0, top, cw, bh);
      // centimetres, y up, the panel's corner at the origin; the band's inner rect holds the panel
      g.translate(x0 + gu * cw, top + bh * (1 - gv));
      g.scale(cw * (1 - 2 * gu) / (w * 100), -bh * (1 - 2 * gv) / (h * 100));
      drawPanel(g, livery, side, w * 100, h * 100, (body.strips[side] || [[0, 1]]).map(([a, b]) => [a * h * 100, b * h * 100]));
      g.restore();
    });
  });
}

/**
 * One panel in centimetres (y up, x left to right as seen from outside). side: the front is at x = 0 on the left
 * side, at x = W on the right (marks point forward, the swoosh rises to the front); strips: [y0, y1] in cm, tallest first.
 */
function drawPanel(g, lv, side, W, H, strips) {
  const rear = side === 'rear', dir = side === 'left' ? -1 : 1, xf = dir < 0 ? 0 : W, xr = W - xf;
  const [s0, s1] = strips[0], hs = s1 - s0, P = 2 * W; // P: past the panel's ends (the gutter takes the edge colour)
  const fill = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  if (rear && H < 40) { // a thin band (the step van's, over its roll-up door): the name on the paint (a band's panel colour)
    if (lv.layout === 'band') fill(lv.panel, -P, -P, 3 * P, H + 2 * P);
    if (lv.lines.length) text(g, lv, lv.lines[0], W / 2, H * 0.3, H * (lv.plain ? 0.4 : 0.55), 'center', 0.85 * W, !lv.plain);
    return;
  }
  let a0 = s0, a1 = s1, cx = W / 2, aw = W; // the content area: y range, centre x, width
  const lay = rear && (lv.layout === 'swoosh' || lv.layout === 'split') ? 'skirt' : lv.layout;
  if (lay === 'stripes') {
    fill(lv.accent, -P, s0 + 0.07 * hs, 3 * P, 0.08 * hs); fill(lv.accent2, -P, s0 + 0.18 * hs, 3 * P, 0.035 * hs);
    a0 = s0 + 0.24 * hs;
  } else if (lay === 'skirt') {
    fill(lv.accent, -P, -P, 3 * P, P + s0 + 0.2 * hs); fill(lv.accent2, -P, s0 + 0.225 * hs, 3 * P, 0.03 * hs);
    a0 = s0 + 0.27 * hs;
  } else if (lay === 'band') {
    fill(lv.accent, -P, s0 + 0.1 * hs, 3 * P, 0.8 * hs); fill(lv.panel, -P, s0 + 0.13 * hs, 3 * P, 0.74 * hs);
    a0 = s0 + 0.15 * hs; a1 = s1 - 0.15 * hs;
  } else if (lay === 'swoosh') { // a wedge from high at the rear to low at the front, and a thin line over it
    const wedge = (c, k, dy) => {
      g.fillStyle = c; g.beginPath(); g.moveTo(xr - dir * P, -P); g.lineTo(xr - dir * P, s0 + k * hs + dy);
      g.bezierCurveTo(xr + dir * W * 0.35, s0 + k * hs + dy, xf - dir * W * 0.45, s0 + 0.08 * hs + dy, xf + dir * P, s0 + 0.04 * hs + dy);
      g.lineTo(xf + dir * P, -P); g.closePath(); g.fill();
    };
    wedge(lv.accent2, 0.62, 0.05 * hs); wedge(lv.accent, 0.62, 0);
    a0 = s0 + 0.2 * hs; aw = W * 0.62; cx = xf - dir * aw * 0.55;
  } else if (lay === 'split') { // the rear 30 % in the accent, a slanted edge
    const xe = xr + dir * W * 0.3;
    g.fillStyle = lv.accent; g.beginPath();
    g.moveTo(xr - dir * P, -P); g.lineTo(xe + dir * W * 0.06, -P); g.lineTo(xe + dir * W * 0.06, 0); g.lineTo(xe - dir * W * 0.04, H); g.lineTo(xe - dir * W * 0.04, H + P); g.lineTo(xr - dir * P, H + P);
    g.closePath(); g.fill();
    aw = W * 0.64; cx = xf - dir * aw * 0.52;
  }
  if (rear) { cx = W / 2; aw = W; }
  if (lv.plain) { // a small door text near the front (sides) or low on the right door (rear)
    if (!lv.lines.length) return;
    const f = Math.min(9, 0.16 * hs);
    if (rear) text(g, lv, lv.lines[0], W * 0.72, s0 + 0.3 * hs, f, 'center', W * 0.4, false);
    else text(g, lv, lv.lines[0], xf - dir * 30, s0 + 0.55 * hs, f, dir < 0 ? 'left' : 'right', W * 0.4, false);
    return;
  }
  const ha = a1 - a0, second = strips[1] && strips[1][1] - strips[1][0] > 12 ? strips[1] : null;
  const tag = second ? null : lv.lines[1];
  // the name, the tagline under it (or in the second strip), the mark on the front side of the text block
  let fN = Math.min(rear ? 0.3 * ha : 0.4 * ha, rear ? 17 : 34);
  const meas = (f) => { g.font = font(lv, f, true); const tw = g.measureText(lv.lines[0]).width; g.font = font(lv, f * 0.4, false); return Math.max(tw, tag ? g.measureText(tag).width : 0); };
  const blockH = (f) => f * 0.74 + (tag ? f * 0.3 + f * 0.4 * 0.74 : 0);
  let d = 0, gap = 0, tw = 0;
  for (let k = 0; k < 8; k++) {
    d = lv.mark ? Math.min(ha * 0.82, blockH(fN) * 1.35) : 0; gap = d * 0.28; tw = meas(fN);
    const need = d + gap + tw, room = (rear ? 0.86 : 0.9) * aw;
    if (need <= room) break;
    fN *= room / need;
  }
  const total = d + gap + tw, xl = cx - total / 2, yc = (a0 + a1) / 2;
  // mark toward the front: left side mark first (front at the left), right side mark last
  const markX = dir < 0 || rear ? xl + d / 2 : xl + tw + gap + d / 2, textX = dir < 0 || rear ? xl + d + gap : xl;
  if (lv.mark) drawMark(g, lv.mark, markX, yc, d / 2, rear ? 1 : dir, lv.layout === 'band' ? lv.ink : lv.accent, lv);
  const bh = blockH(fN), top = yc + bh / 2;
  text(g, lv, lv.lines[0], textX, top - fN * 0.74, fN, 'left', Infinity, true);
  if (tag) text(g, lv, tag, textX, top - bh, fN * 0.4, 'left', Infinity, false);
  if (second && lv.lines[1]) {
    const [b0, b1] = second, f = Math.min(0.42 * (b1 - b0), 12);
    text(g, lv, lv.lines[1], W / 2, (b0 + b1) / 2 - f * 0.37, f, 'center', 0.8 * W, false);
  }
}

const font = (lv, f, bold) => `${bold ? '700' : '500'} ${f.toFixed(2)}px ${lv.serif ? 'Georgia, "Times New Roman", serif' : '"Helvetica Neue", Helvetica, Arial, sans-serif'}`;

/** Text with its baseline at (x, y), upright (the panel space is y up), shrunk to maxW. */
function text(g, lv, s, x, y, f, align, maxW, bold) {
  g.save();
  g.font = font(lv, f, bold);
  const w = g.measureText(s).width;
  if (w > maxW) { f *= maxW / w; g.font = font(lv, f, bold); }
  g.translate(x, y); g.scale(1, -1);
  g.fillStyle = lv.ink; g.textAlign = /** @type {CanvasTextAlign} */ (align); g.textBaseline = 'alphabetic';
  g.fillText(s, 0, 0);
  g.restore();
}

/** A geometric mark of radius r at (x, y), pointing to `dir` (+1 / -1 in x) where it has a direction. */
function drawMark(g, name, x, y, r, dir, c, lv) {
  g.save();
  g.translate(x, y); g.scale(r * dir, r);
  g.fillStyle = c; g.strokeStyle = c; g.lineCap = 'round'; g.lineJoin = 'round';
  const poly = (pts) => { g.beginPath(); pts.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.closePath(); g.fill(); };
  const disc = (a, b, rr) => { g.beginPath(); g.arc(a, b, rr, 0, Math.PI * 2); g.fill(); };
  const ring = (a, b, rr, lw) => { g.lineWidth = lw; g.beginPath(); g.arc(a, b, rr, 0, Math.PI * 2); g.stroke(); };
  if (name === 'arrow') poly([[-0.85, -0.2], [0.15, -0.2], [0.15, -0.6], [0.9, 0], [0.15, 0.6], [0.15, 0.2], [-0.85, 0.2]]);
  else if (name === 'chevron') for (const o of [-0.55, 0.15]) poly([[o - 0.3, -0.75], [o, -0.75], [o + 0.45, 0], [o, 0.75], [o - 0.3, 0.75], [o + 0.15, 0]]);
  else if (name === 'leaf') {
    g.beginPath(); g.moveTo(-0.75, -0.75); g.quadraticCurveTo(-0.85, 0.7, 0.8, 0.8); g.quadraticCurveTo(0.7, -0.85, -0.75, -0.75); g.fill();
    g.strokeStyle = lv.panel === lv.paint || lv.layout !== 'band' ? lv.paint : lv.panel; g.lineWidth = 0.09;
    g.beginPath(); g.moveTo(-0.6, -0.6); g.lineTo(0.55, 0.55); g.stroke();
  } else if (name === 'bolt') poly([[0.25, 1], [-0.55, -0.12], [-0.05, -0.12], [-0.3, -1], [0.6, 0.2], [0.08, 0.2], [0.35, 1]]);
  else if (name === 'drop') { disc(0, -0.32, 0.6); poly([[-0.56, -0.12], [0.56, -0.12], [0, 0.98]]); }
  else if (name === 'wave') { g.lineWidth = 0.17; for (const o of [-0.45, 0, 0.45]) { g.beginPath(); for (let k = 0; k <= 24; k++) { const a = -0.85 + 1.7 * k / 24, b = o + 0.16 * Math.sin(a * Math.PI * 1.6); if (k) g.lineTo(a, b); else g.moveTo(a, b); } g.stroke(); } }
  else if (name === 'key') { ring(-0.48, 0, 0.32, 0.17); g.fillRect(-0.16, -0.085, 1.06, 0.17); g.fillRect(0.5, -0.4, 0.14, 0.33); g.fillRect(0.74, -0.32, 0.14, 0.25); }
  else if (name === 'ring') { ring(0, 0, 0.68, 0.26); disc(0, 0, 0.2); }
  else if (name === 'sun') { disc(0, 0, 0.44); g.lineWidth = 0.13; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; g.beginPath(); g.moveTo(Math.cos(a) * 0.62, Math.sin(a) * 0.62); g.lineTo(Math.cos(a) * 0.92, Math.sin(a) * 0.92); g.stroke(); } }
  else if (name === 'bubble') { ring(-0.25, -0.2, 0.5, 0.13); ring(0.5, 0.35, 0.3, 0.11); ring(0.15, 0.78, 0.15, 0.09); }
  else if (name === 'house') {
    poly([[-0.75, -0.85], [-0.75, 0.15], [0, 0.85], [0.75, 0.15], [0.75, -0.85]]);
    g.fillStyle = lv.layout === 'band' ? lv.panel : lv.paint; g.fillRect(-0.18, -0.85, 0.36, 0.6);
  }
  g.restore();
}
