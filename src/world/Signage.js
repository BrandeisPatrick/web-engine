// Signage: the shop signs of a city's street level, drawn in code into one canvas atlas (Storefronts.js places them as
// quads in its merged street-level mesh: no draw call of its own). Every invented name is ORIGINAL (no real brand,
// logo or trademark); a real name from the map (an OSM shop / amenity `name`) is set in plain letters, no logo.
//
//   const atlas = buildShopSignAtlas({ size: 2048, names: [{ name: 'Joe\'s Diner', cat: 'food' }, ...] });
//   atlas.fascia(cat, r)  -> slot of an invented fascia of that category (r in 0..1 picks one), or null
//   atlas.named(name)     -> slot of a real name (one of `names` that got a cell), or null
//   atlas.blade(word)     -> slot of a vertical blade sign ('HOTEL', 'BAR', 'CAFE', ..., BLADE_WORDS), or null
//   atlas.plaque(r)       -> slot of a small lobby plaque (a street number over OFFICES / RESIDENCES / LOBBY)
//   atlas.texture (THREE.CanvasTexture, sRGB, mipmapped; null without a canvas: headless), atlas.size
//   slot = { uv: [u0, v0, u1, v1] (v up, three's flipY), light: [r, g, b] (linear mean colour of its letters) }
//
// Layout of the atlas (S = size, 2048 or 1024; k = S / 2048): the 36 invented fascias (SHOP_SIGNS) at 512k x 128k
// (four a row, y 0..1152k), up to NAMED_SLOTS (48) real names at 256k x 64k (eight a row, y 1152k..1536k: half the
// resolution, sharp to about 6 m; the caller orders `names`, nearest first), 16 plaques of 256k x 64k (y 1536k), 16
// blades of 128k x 384k (y 1664k).
// Styles: painted (serif gold leaf or cream on a dark board), modern (bold sans on a colour), lightbox (dark letters
// on a lit panel), neon (tubes on black). The material decides how they light up at night (Storefronts.js: the bright
// parts of a sign glow).
//
// signCategory(poi): the sign / interior category of a map POI ({ k: 'shop' | 'amenity' | 'office' | 'tourism', v }):
// one of SIGN_CATEGORIES, 'office' or 'hotel'. CATEGORY_INTERIOR maps a category to the shop interior the glass shows
// (Storefronts.js INTERIOR ids), CATEGORY_BLADE to the word of its blade sign.
import * as THREE from 'three';

/** Shop categories with invented fascias (a POI's category picks the fascia, the interior and the blade word). */
export const SIGN_CATEGORIES = ['food', 'cafe', 'bar', 'grocery', 'pharmacy', 'clothes', 'bank', 'salon', 'electronics', 'books', 'general', 'lease'];

// [name, line under it, letters, board, style]; style: p painted serif, m modern sans, l lightbox, n neon
/** Invented shop names per category (original: no real brand). */
export const SHOP_SIGNS = {
  food: [
    ['PEACH & PINE', 'KITCHEN · BAR', '#f3e2b4', '#1f3327', 'p'], ['OLD MILL GRILL', 'STEAKS · SEAFOOD', '#e9c46a', '#2a1a12', 'p'],
    ['NOODLE HOUSE', 'RAMEN · DUMPLINGS', '#ffffff', '#b3261e', 'm'], ['TACO LOCO', 'TACOS · MARGARITAS', '#ffd23f', '#1d5c4a', 'm'],
    ['GOLDEN LANTERN', 'CHINESE KITCHEN', '#ffcf4a', '#5a0f0f', 'n'], ['PIZZERIA TONI', 'WOOD FIRED', '#f6efe2', '#24432c', 'p'],
    ['SOUTHERN TABLE', 'BREAKFAST · LUNCH', '#2a2420', '#efe6d2', 'l'], ['BURGER STAND', 'OPEN LATE', '#ff5a36', '#0d0d0d', 'n'],
  ],
  cafe: [
    ['DAILY GRIND', 'COFFEE · PASTRY', '#f2e8d8', '#3b2a20', 'p'], ['CAFÉ LUMEN', 'ESPRESSO BAR', '#20262c', '#f4f1ea', 'l'],
    ['BEAN COUNTER', 'COFFEE ROASTERS', '#ffffff', '#2d6a6a', 'm'], ['SUGAR & FLOUR', 'BAKERY', '#f7d6dc', '#5b2a3a', 'p'],
  ],
  bar: [
    ['THE TIPSY OWL', 'COCKTAILS', '#ffb347', '#120c08', 'n'], ['RED FOX TAVERN', 'CRAFT BEER', '#e6c27a', '#3a1410', 'p'],
    ['BLUE NOTE LOUNGE', 'LIVE JAZZ', '#7ec8ff', '#05080d', 'n'],
  ],
  grocery: [
    ['CORNER MARKET', 'GROCERY · DELI', '#ffffff', '#1f6b3a', 'm'], ['FRESH MART', 'OPEN 7 DAYS', '#c8102e', '#f5f5f0', 'l'],
    ['CITY DELI', 'SANDWICHES · SALADS', '#f5e6c8', '#23301f', 'p'],
  ],
  pharmacy: [['PHARMACY', 'PRESCRIPTIONS', '#ffffff', '#1d5fa8', 'm'], ['WELLCARE', 'DRUGS · 24 HOURS', '#d61f2c', '#f4f4f2', 'l']],
  clothes: [
    ['THREADS', 'MEN · WOMEN', '#ffffff', '#111111', 'm'], ['HARBOR & CO', 'CLOTHING', '#e8d9b5', '#1c2638', 'p'],
    ['SOLE SHOES', 'FOOTWEAR', '#1a1a1a', '#e9e4da', 'l'], ['VELVET', 'BOUTIQUE', '#f0c8d0', '#3a1630', 'p'],
  ],
  bank: [['FIRST CIVIC BANK', 'ATM INSIDE', '#ffffff', '#123a6b', 'm'], ['GUILD SAVINGS', 'BANKING · LOANS', '#d9c08a', '#16261c', 'p']],
  salon: [['SHEAR GENIUS', 'HAIR STUDIO', '#1b1b1b', '#f1e7e4', 'l'], ['NAIL BAR', 'MANICURE · SPA', '#ffffff', '#b0567a', 'm']],
  electronics: [['PHONE FIX', 'REPAIRS · CASES', '#ffffff', '#e0592a', 'm'], ['BYTE SHOP', 'ELECTRONICS', '#5ef0ff', '#05070a', 'n']],
  books: [['PAPER LANTERN', 'BOOKS · GIFTS', '#efe3c2', '#2b3a4a', 'p'], ['SOUVENIRS', 'GIFTS · CARDS', '#ffffff', '#7a2a6a', 'm']],
  general: [['MAIN STREET GOODS', 'HOME · GARDEN', '#f2ecdc', '#3c4a3a', 'p'], ['DISCOUNT', 'EVERYTHING $1', '#ffe14a', '#c4161c', 'm'], ['OPEN', 'COME IN', '#ff3b3b', '#0b0b0b', 'n']],
  lease: [['FOR LEASE', 'RETAIL SPACE · 404 555 0142', '#1a1a1a', '#f6f6f2', 'l']],
};
/** Blade sign words (vertical, two-sided). */
export const BLADE_WORDS = ['HOTEL', 'BAR', 'CAFE', 'DINER', 'GRILL', 'PIZZA', 'DELI', 'BOOKS', 'DRUGS', 'BANK', 'SALON', 'SHOES', 'OPEN', 'TAVERN', 'PARKING', 'LIQUOR'];
const BLADE_COL = ['#ff4030', '#ffb050', '#ff9a3c', '#78c8ff', '#ffa040', '#ff5a2a', '#ffe0a0', '#e8d9b5', '#ffffff', '#d9c08a', '#f0a0c0', '#ffffff', '#ff2f2f', '#ffc070', '#ffd040', '#ff6040'];
/** Interior the glass of a shop of this category shows (Storefronts.js INTERIOR ids). */
export const CATEGORY_INTERIOR = { general: 0, food: 1, cafe: 2, bar: 3, grocery: 4, pharmacy: 5, clothes: 6, bank: 7, salon: 8, electronics: 9, books: 0, hotel: 10, office: 10, lease: 11 };
/** Blade word of a category (null: none). */
export const CATEGORY_BLADE = { food: ['DINER', 'GRILL', 'PIZZA'], cafe: ['CAFE'], bar: ['BAR', 'TAVERN', 'LIQUOR'], grocery: ['DELI'], pharmacy: ['DRUGS'], clothes: ['SHOES'], bank: ['BANK'], salon: ['SALON'], books: ['BOOKS'], hotel: ['HOTEL'], general: ['OPEN'], electronics: null, lease: null, office: null };
/** Real names the atlas holds (the rest of a city's named shops show their category's invented fascia). */
export const NAMED_SLOTS = 48;
const PLAQUES = ['100', '121', '200', '215', '230', '40', '55', '303', '1010', '88', '160', '250', '12', '75', '400', '618'];
const PLAQUE_USE = ['OFFICES', 'LOBBY', 'RESIDENCES', 'ENTRANCE'];

/** Category of a map POI { k, v } (OSM key and value): a SIGN_CATEGORIES entry, 'office' or 'hotel'. */
export function signCategory(poi) {
  const k = poi && poi.k, v = String((poi && poi.v) || '').toLowerCase();
  if (k === 'office') return 'office';
  if (k === 'tourism') return /^(hotel|hostel|motel|guest_house|apartment)$/.test(v) ? 'hotel' : 'books';
  if (k === 'amenity') {
    if (/^(restaurant|fast_food|food_court)$/.test(v)) return 'food';
    if (v === 'cafe' || v === 'ice_cream') return 'cafe';
    if (v === 'bar' || v === 'pub' || v === 'nightclub') return 'bar';
    if (v === 'bank' || v === 'bureau_de_change') return 'bank';
    if (v === 'pharmacy' || v === 'clinic' || v === 'doctors' || v === 'dentist') return 'pharmacy';
    return 'general';
  }
  if (/^(supermarket|convenience|deli|greengrocer|butcher|alcohol|beverages|wine|seafood|cheese|grocery|food)$/.test(v)) return 'grocery';
  if (/^(bakery|pastry|confectionery|coffee|tea|chocolate)$/.test(v)) return 'cafe';
  if (/^(clothes|shoes|fashion|boutique|jewelry|bag|fashion_accessories|tailor|leather|watches)$/.test(v)) return 'clothes';
  if (/^(hairdresser|beauty|cosmetics|massage|tattoo|nail_salon|barber|perfumery)$/.test(v)) return 'salon';
  if (/^(mobile_phone|electronics|computer|hifi|video_games|camera|telecommunication)$/.test(v)) return 'electronics';
  if (/^(books|gift|stationery|art|music|musical_instrument|toys|souvenir|newsagent|frame|craft|antiques)$/.test(v)) return 'books';
  if (/^(chemist|medical_supply|optician|hearing_aids|herbalist)$/.test(v)) return 'pharmacy';
  return 'general';
}

// ------------------------------------------------------------------ drawing
const SANS = '"Helvetica Neue", Helvetica, Arial, sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';
function fit(g, text, maxW, size, weight, family) {
  let s = size;
  do { g.font = `${weight} ${s}px ${family}`; if (g.measureText(text).width <= maxW) break; s -= 2; } while (s > 8);
  return s;
}
function txt(g, text, x, y, maxW, size, color, { weight = '800', family = SANS, glow = 0, glowColor = null } = {}) {
  fit(g, text, maxW, size, weight, family);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  if (glow) { g.shadowColor = glowColor || color; g.shadowBlur = glow; }
  g.fillStyle = color; g.fillText(text, x, y);
  g.shadowBlur = 0;
}
/** A fascia sign (w x h cell, 4:1): [name, sub, letters, board, style]. */
function drawFascia(g, w, h, [name, sub, fg, bg, style]) {
  const k = h / 128;
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  if (style === 'p') { // painted board: a moulded border, serif letters (gold leaf: a darker outline under them)
    g.strokeStyle = fg; g.globalAlpha = 0.55; g.lineWidth = 3 * k; g.strokeRect(9 * k, 9 * k, w - 18 * k, h - 18 * k); g.globalAlpha = 1;
    g.fillStyle = 'rgba(0,0,0,0.35)'; fit(g, name, w - 60 * k, 62 * k, '700', SERIF); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, w / 2 + 2 * k, h * 0.42 + 2 * k);
    txt(g, name, w / 2, h * 0.42, w - 60 * k, 62 * k, fg, { weight: '700', family: SERIF });
    g.globalAlpha = 0.85; txt(g, sub, w / 2, h * 0.79, w - 90 * k, 18 * k, fg, { weight: '600', family: SERIF }); g.globalAlpha = 1;
  } else if (style === 'l') { // lightbox: a white / pale panel, dark letters, a thin dark frame
    g.fillStyle = '#1a1a1a'; g.fillRect(0, 0, w, h); g.fillStyle = bg; g.fillRect(5 * k, 5 * k, w - 10 * k, h - 10 * k);
    txt(g, name, w / 2, h * 0.42, w - 50 * k, 64 * k, fg, { weight: '800' });
    txt(g, sub, w / 2, h * 0.8, w - 70 * k, 19 * k, fg, { weight: '600' });
  } else if (style === 'n') { // neon tubes on black
    g.strokeStyle = fg; g.globalAlpha = 0.5; g.lineWidth = 3 * k; g.strokeRect(7 * k, 7 * k, w - 14 * k, h - 14 * k); g.globalAlpha = 1;
    txt(g, name, w / 2, h * 0.42, w - 44 * k, 62 * k, '#ffffff', { weight: '800', glow: 16 * k, glowColor: fg });
    txt(g, name, w / 2, h * 0.42, w - 44 * k, 62 * k, fg, { weight: '800' });
    g.globalAlpha = 0.85; txt(g, sub, w / 2, h * 0.8, w - 70 * k, 19 * k, '#e8e8e8', { weight: '600' }); g.globalAlpha = 1;
  } else { // modern: bold sans on a colour, a lighter rule
    txt(g, name, w / 2, h * 0.43, w - 44 * k, 66 * k, fg, { weight: '900' });
    g.fillStyle = fg; g.globalAlpha = 0.45; g.fillRect(w * 0.3, h * 0.66, w * 0.4, 2 * k); g.globalAlpha = 0.9;
    txt(g, sub, w / 2, h * 0.81, w - 80 * k, 18 * k, fg, { weight: '700' }); g.globalAlpha = 1;
  }
}
function drawBlade(g, w, h, word, col) {
  const k = w / 128;
  g.fillStyle = '#0d0c0e'; g.fillRect(0, 0, w, h);
  g.strokeStyle = col; g.lineWidth = 4 * k; g.globalAlpha = 0.7; g.strokeRect(6 * k, 6 * k, w - 12 * k, h - 12 * k); g.globalAlpha = 1;
  const n = word.length, step = (h - 30 * k) / n, size = Math.min(w * 0.7, step * 0.9);
  for (let i = 0; i < n; i++) {
    const y = 15 * k + step * (i + 0.5);
    txt(g, word[i], w / 2, y, w - 18 * k, size, '#ffffff', { weight: '900', glow: 12 * k, glowColor: col });
    txt(g, word[i], w / 2, y, w - 18 * k, size, col, { weight: '900' });
  }
}
function drawPlaque(g, w, h, num, use, kind) {
  const k = h / 64;
  const [bg, fg, edge] = kind === 0 ? ['#b8904a', '#2a1c0c', '#7a5a28'] : kind === 1 ? ['#c9cccd', '#151515', '#7c8082'] : ['#121416', '#e8e4da', '#40464a'];
  g.fillStyle = edge; g.fillRect(0, 0, w, h); g.fillStyle = bg; g.fillRect(3 * k, 3 * k, w - 6 * k, h - 6 * k);
  txt(g, num, w / 2, h * 0.4, w - 30 * k, 30 * k, fg, { weight: '700', family: SERIF });
  txt(g, use, w / 2, h * 0.78, w - 40 * k, 11 * k, fg, { weight: '700' });
}

/** A real name's fascia style from its category and a hash (letters / board colours of the invented ones). */
function realStyle(name, cat, i) {
  const list = SHOP_SIGNS[cat] || SHOP_SIGNS.general;
  const s = list[(i * 7 + name.length) % list.length];
  let sub = { food: 'RESTAURANT', cafe: 'COFFEE', bar: 'BAR', grocery: 'MARKET', pharmacy: 'PHARMACY', clothes: 'CLOTHING', bank: 'BANK', salon: 'SALON', electronics: 'ELECTRONICS', books: 'SHOP', hotel: 'HOTEL', general: 'SHOP', lease: '' }[cat] || '';
  if (name.toUpperCase().includes(sub)) sub = '';
  return [name.toUpperCase().slice(0, 28), sub, s[2], s[3], s[4]];
}

/**
 * Draw the shop-sign atlas.
 * @param {{ size?: number, names?: Array<{ name: string, cat: string }> }} [o]  size 2048 (desktop) or 1024 (phones)
 * @returns {{ texture: THREE.CanvasTexture|null, size: number, fasciaSlots: number, invented: number, realNames: number,
 *   fascia: (cat: string, r: number) => object|null, named: (name: string) => object|null, blade: (word: string) => object|null, plaque: (r: number) => object }}
 */
export function buildShopSignAtlas(o = {}) {
  const S = o.size >= 2048 ? 2048 : o.size >= 1024 ? 1024 : 512, k = S / 2048;
  const FW = 512 * k, FH = 128 * k, PW = 256 * k, PH = 64 * k, BW = 128 * k, BH = 384 * k, NY = 1152 * k, PY = 1536 * k, BY = 1664 * k;
  const slots = { fascia: new Map(), named: new Map(), blade: new Map(), plaque: [] };
  const uv = (x, y, w, h) => [x / S, 1 - (y + h) / S, (x + w) / S, 1 - y / S];
  const jobs = [];
  let n = 0;
  for (const cat of SIGN_CATEGORIES) {
    const list = [];
    for (const e of SHOP_SIGNS[cat]) { const x = (n % 4) * FW, y = Math.floor(n / 4) * FH; jobs.push({ kind: 'f', x, y, w: FW, h: FH, e }); list.push({ uv: uv(x, y, FW, FH), light: null, e }); n++; }
    slots.fascia.set(cat, list);
  }
  const invented = n; // 36: rows 0-8
  // real names at half the resolution (256k x 64k, eight a row) in rows 9-11: 48 of them
  let m = 0;
  for (const { name, cat } of o.names || []) {
    if (m >= NAMED_SLOTS) break;
    const key = String(name || '').trim();
    if (!key || slots.named.has(key)) continue;
    const e = realStyle(key, cat || 'general', m), x = (m % 8) * PW, y = NY + Math.floor(m / 8) * PH;
    jobs.push({ kind: 'f', x, y, w: PW, h: PH, e });
    slots.named.set(key, { uv: uv(x, y, PW, PH), light: null, e });
    m++;
  }
  PLAQUES.forEach((num, i) => { const x = (i % 8) * PW, y = PY + Math.floor(i / 8) * PH; jobs.push({ kind: 'p', x, y, w: PW, h: PH, num, use: PLAQUE_USE[i % 4], pk: i % 3 }); slots.plaque.push({ uv: uv(x, y, PW, PH), light: null }); });
  BLADE_WORDS.forEach((word, i) => { const x = i * BW; jobs.push({ kind: 'b', x, y: BY, w: BW, h: BH, word, col: BLADE_COL[i] }); slots.blade.set(word, { uv: uv(x, BY, BW, BH), light: lin(BLADE_COL[i]) }); });
  // the letters' colour (linear) lights a sign's surroundings
  for (const L of slots.fascia.values()) for (const s of L) s.light = lin(s.e[2]);
  for (const s of slots.named.values()) s.light = lin(s.e[2]);
  for (const s of slots.plaque) s.light = [0, 0, 0];

  const out = {
    texture: null, size: S, invented, realNames: m,
    fascia: (cat, r) => { const L = slots.fascia.get(cat) || slots.fascia.get('general'); return L[Math.min(L.length - 1, Math.floor(r * L.length))]; },
    named: (name) => slots.named.get(String(name || '').trim()) || null,
    blade: (word) => slots.blade.get(word) || null,
    plaque: (r) => slots.plaque[Math.min(slots.plaque.length - 1, Math.floor(r * slots.plaque.length))],
  };
  let canvas = null;
  try {
    if (typeof document !== 'undefined') { canvas = document.createElement('canvas'); canvas.width = S; canvas.height = S; }
    else if (typeof OffscreenCanvas !== 'undefined') canvas = new OffscreenCanvas(S, S);
  } catch { canvas = null; }
  const g = canvas && canvas.getContext('2d');
  if (!g) return out;
  g.fillStyle = '#101010'; g.fillRect(0, 0, S, S);
  for (const j of jobs) {
    g.save(); g.beginPath(); g.rect(j.x, j.y, j.w, j.h); g.clip(); g.translate(j.x, j.y);
    if (j.kind === 'f') drawFascia(g, j.w, j.h, j.e);
    else if (j.kind === 'b') drawBlade(g, j.w, j.h, j.word, j.col);
    else drawPlaque(g, j.w, j.h, j.num, j.use, j.pk);
    g.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  out.texture = tex;
  out.canvas = canvas;
  return out;
}
function lin(hex) { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; }
