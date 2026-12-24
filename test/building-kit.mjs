// The building facade kit (world/BuildingKit.js) and where Buildings.js puts it: every piece the rules can name is in the
// file with a mid level, with the kit off a fixed street of buildings builds exactly as before (a hash of every buffer),
// with it on the street gets frontages, window units, signs and awnings, each piece on its own wall inside it (a bay
// piece inside its wall, a window inside the opening the wall cuts for it, roof plant on its roof) and above the ground.
// node test/building-kit.mjs
import fs from 'node:fs';
import * as THREE from 'three';
import { BuildingBuilder, BuildingHeights, createFacadeMaterials } from '../src/world/Buildings.js';
import { MapWorld } from '../src/world/MapWorld.js';
import { FACADE } from '../src/world/FacadeTextures.js';
import { mulberry32, hashStr } from '../src/world/geom.js';
import { parseBuildingKit, kitWindow, kitFrontage, kitUse, KIT_STRIDE, BuildingKit, KitPlan } from '../src/world/BuildingKit.js';
import { KIT_MIX, KIT_LOCAL, SHOP, kitPick, kitTenant } from '../src/world/KitMix.js';
import { KIT_WEIGHTS as ATL } from '../samples/atlanta-drive/kit-mix.js';
import { KIT_WEIGHTS as CHI } from '../samples/chicago-drive/kit-mix.js';
import { KIT_WEIGHTS as NYC } from '../samples/nyc-night/kit-mix.js';
import { KIT_WEIGHTS as MIA } from '../samples/miami-drive/kit-mix.js';
import { pointInRing } from '../src/world/geom.js';
import { SHOP_KINDS, SHOP_ATLAS, SHOP_LOBBY, shopKind } from '../src/world/ShopWindows.js';

let failures = 0;
const check = (name, ok, got = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${got !== '' ? `  (${got})` : ''}`); };
const b = fs.readFileSync(new URL('../samples/public/buildings/building-kit.glb', import.meta.url));
const kit = await parseBuildingKit(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));

// ---- the rules name only pieces the file has
const named = new Set(['sign-fascia', 'awning-shed', 'blade-sign', 'gooseneck-lamp', 'shutters', 'window-ac', 'flower-box']);
for (const win of Object.values(FACADE)) for (const prewar of [false, true]) { const w = kitWindow({ win, prewar }); if (w) named.add(w); }
const fronts = (use, door, h) => (use === 'shop' ? Object.keys(SHOP).flatMap((shop) => [null, 'cafe', 'grocer', 'closed'].flatMap((trade) => [false, true].flatMap((entry) => kitFrontage(use, door, h, { shop, trade, entry })))) : ['tall', 'old', 'new'].flatMap((age) => kitFrontage(use, door, h, { age, city: Object.fromEntries(Object.keys(KIT_LOCAL).map((n) => [n, 1])) })));
for (const use of ['shop', 'office', 'res', 'industrial', 'garage']) for (const door of [false, true]) for (let h = 0; h < 1; h += 0.01) for (const p of fronts(use, door, h)) named.add(p);
const leaves = (t) => (Array.isArray(t) ? (Array.isArray(t[0]) ? t.map((e) => e[0]) : [t[0]]) : Object.values(t).flatMap(leaves));
const { shop: families, tank: tanks, ...lists } = KIT_MIX;
for (const n of [...leaves(lists), ...Object.keys(KIT_LOCAL)]) if (n !== 'none') named.add(n);
for (const n of kit.names) if (/^(cw-.*(-tall|-deep)|lobby-|tower-crown|house-|wall-(duct|unit|ladder)|balcony-(set|green)|roof-(deck|planter|fan|cells|dish))/.test(n) && !n.endsWith('~m')) named.add(n); // KitTower.js, KitHouse.js, KitDress.js
for (const n of leaves(KIT_MIX.curtain)) named.add(`${n}-tall`);
for (const F of Object.values(SHOP)) for (const n of [F.bay, F.door, F.column]) if (n) named.add(n);
check('the mix: every shop family is one SHOP knows, every city weight a piece, a family or a tank', leaves(families).every((n) => SHOP[n]) && [ATL, CHI, NYC, MIA].every((m) => Object.keys(m).every((n) => kit.pieces[n] || SHOP[n] || leaves(tanks).includes(n))));
{ // by weight, a city's weights on top, a piece that does not fit left out, a city's own pieces at 0 elsewhere
  const L = [['a', 3], ['b', 1], ['ny-stoop', 2]], n = (city, ok) => { const c = {}; for (let i = 0; i < 1000; i++) { const p = kitPick(L, i / 1000, city, ok); c[p] = (c[p] || 0) + 1; } return JSON.stringify(c); };
  check('the mix: picks by weight', n() === '{"a":750,"b":250}' && n({ a: 0, 'ny-stoop': 1 }) === '{"b":334,"ny-stoop":666}' && n(null, (p) => p !== 'a') === '{"b":1000}' && kitPick(L, 0.5, null, () => false) === null, `${n()} ${n({ a: 0, 'ny-stoop': 1 })}`);
  let ok = true;
  for (let s = 0.01; s < 1; s += 0.01) for (const w of [1, 2, 5, 9]) { // each shop: its bays in a row, one door
    const T = Array.from({ length: w }, (_, i) => kitTenant(s, 3, i, w, 'timber', KIT_MIX.shop.old));
    for (let i = 0; i < w; i++) { const t = T[i], own = T.filter((q) => q.first === t.first); ok = ok && i >= t.first && i < t.first + t.bays && own.length === t.bays && own.filter((q) => q.entry).length === 1 && own.every((q) => q.shop === t.shop && q.paint === t.paint) && !!SHOP[t.shop]; }
  }
  check('the mix: every shop has its bays in a row and one door', ok);
}
const missing = [...named].filter((n) => !kit.pieces[n] || !kit.pieces[n].mid);
check(`every piece the rules name has a mid level (${named.size})`, !missing.length, missing.join(' '));
check('every ground-floor use is one the rules know', ['retail', 'office', 'apartments', 'industrial'].every((t) => kitUse({ cat: 'office' }, t)));

{
  // Clearance over a low building under a viaduct belongs to the road deck.
  const facility = { p: [[0, 0], [35, 0], [35, 31], [0, 31]], h: 9.7, t: 'industrial' };
  const countUnits = blocked => {
    let units = 0;
    const B = new BuildingBuilder({ minX: -5, maxX: 40, minZ: -5, maxZ: 40 }, {
      groundAt: () => 3, roofKit: { hvac: () => { units++; } },
      roofBlocked: (x, z, y, r) => blocked && Math.abs(y - 12.7) < 0.001 && r > 0,
    });
    B.add({ ...facility }, mulberry32(851));
    return units;
  };
  check('air handlers fit an open roof but stay clear of the viaduct', countUnits(false) > 0 && countUnits(true) === 0);
}

// ---- a street of buildings: 40 blocks of ten kinds along z = 0, the street at z < 0
const TYPES = [['retail', 8, ''], ['commercial', 14, 'brick'], ['office', 42, ''], ['apartments', 16, ''], ['industrial', 9, ''], ['parking', 12, ''], ['yes', 20, 'brick'], ['office', 24, ''], ['hotel', 30, 'stone'], ['house', 9, '']];
const blocks = Array.from({ length: 40 }, (_, i) => { const [t, h, m] = TYPES[i % TYPES.length], x0 = i * 26, w = 14 + (i % 3) * 4; return { p: [[x0, 0], [x0 + w, 0], [x0 + w, 18], [x0, 18]], h: h + (i % 4), t, m, n: `b${i}`, x0, w }; });
const build = (opts = {}) => {
  const B = new BuildingBuilder({ minX: -20, maxX: 1060, minZ: -40, maxZ: 60 }, { streetAt: (x, z) => z < 0, detailGrid: [4, 1], style: { massing: true, storeProb: { prewar: 0.9, other: 0.7 } }, ...opts });
  blocks.forEach((bd, i) => B.add({ ...bd }, mulberry32(1000 + i)));
  return B;
};
const hash = (B) => {
  let h = 2166136261 >>> 0;
  const eat = (a, n) => { const u = new Uint8Array(a.buffer, a.byteOffset, Math.min(a.byteLength, n * a.BYTES_PER_ELEMENT)); for (let i = 0; i < u.length; i++) h = Math.imul(h ^ u[i], 16777619) >>> 0; };
  for (const q of B.base) { eat(q.pos, q.n * 3); eat(q.info, q.n * 4); eat(q.idx, q.ni); }
  for (const c of B.cells) for (const k of ['near', 'far', 'rel']) { const q = c[k]; eat(q.pos, q.n * 3); eat(q.info, q.n * 4); eat(q.idx, q.ni); }
  for (const c of B.cells) { eat(c.wins.P, c.wins.n * 4); eat(c.wins.I, c.wins.n * 4); }
  return h.toString(16);
};
check('kit off: the street builds as before the kit', hash(build()) === 'd5b5f6f0', hash(build()));
{ // a street climbing 4 %: shop fronts whose sill it covers are wall, or keep their glass over it (style.storeSills)
  const shops = (sills, groundAt = (x) => 0.04 * x) => {
    const B = build({ groundAt, style: { massing: false, storeProb: { prewar: 0.9, other: 0.7 }, storeSills: sills } }), out = { n: 0, low: Infinity, short: Infinity };
    for (const { wins: w } of B.cells) for (let i = 0; i < w.n; i++) if (w.I[i * 4] === FACADE.STOREFRONT) {
      out.n++; out.low = Math.min(out.low, w.P[i * 4 + 1] - groundAt(w.P[i * 4])); out.short = Math.min(out.short, w.D[i * 4 + 3]);
    }
    return out;
  };
  const level = shops(false, () => 0), wall = shops(false), sill = shops(true);
  check('a shop front on a hill: its sill climbs with the street', wall.n < 0.8 * level.n && sill.n > 0.95 * level.n && sill.low > 0.2 && sill.short >= 1.49, `${level.n} on level ground, ${wall.n} on the hill, ${sill.n} with storeSills; lowest sill ${sill.low.toFixed(2)} m over the street, shortest glass ${sill.short.toFixed(2)} m`);
}
check('kit given without style.massing: ignored', hash(build({ kit, style: { storeProb: { prewar: 0.9, other: 0.7 } } })) === hash(build({ style: { storeProb: { prewar: 0.9, other: 0.7 } } })));

// ---- kit on
const B = build({ kit });
const RUN = /^(cornice|string-|brick-band|parapet-coping|water-table|balustrade|chi-terracotta-cornice)/;
const FREE = /^(planter-box|cafe-set|a-board)$/, CREST = /^crest-/; // on the sidewalk before the wall; on the parapet
const by = {}, bad = [];
let sided = 0;
{ // every placement is finite, upright and wider and taller than its piece's fixed margins (else it turns inside out)
  const wrong = new Set();
  for (const c of B.cells) for (let i = 0, A = c.kit.a; i < c.kit.n; i++) {
    const o = i * KIT_STRIDE, name = kit.names[A[o]], m = kit.pieces[name].meta;
    let ok = [9, 16, 17].every((j) => A[o + j] > 1e-3);
    for (let j = 0; j < KIT_STRIDE; j++) ok = ok && Number.isFinite(A[o + j]);
    if (m.W && m.sx && m.sx.length) ok = ok && (A[o + 6] === 0 || m.W + A[o + 6] > m.sx[0] + m.sx[1]);
    if (m.H && m.sy && m.sy.length) ok = ok && (A[o + 7] === 0 || m.H + A[o + 7] > m.sy[0] + m.sy[1]);
    if (!ok) wrong.add(name);
  }
  check('kit on: no piece is squeezed past its margins or turned over', !wrong.size, [...wrong].join(' '));
}
for (const c of B.cells) {
  const A = c.kit.a;
  for (let i = 0; i < c.kit.n; i++) {
    const o = i * KIT_STRIDE, name = kit.names[A[o]], meta = kit.pieces[name].meta, x = A[o + 1], y = A[o + 2], z = A[o + 3];
    by[name] = (by[name] || 0) + 1;
    // every piece of this street is on a z = 0 wall facing the street; its x span (origin, then -X = +x... X runs to -x)
    const W = (meta.W || 0) + A[o + 6], blk = blocks.find((q) => x >= q.x0 - 0.5 && x <= q.x0 + q.w + 0.5);
    const slack = name === 'blank-bay' ? 0.31 : name === 'shutters' ? 0.53 : 0.01;
    const x0 = /blade|lamp|ac$|^balcony-(set|green)$/.test(name) ? x : x - (CREST.test(name) || /^bay-|oriel|chi-bay|pilaster-/.test(name) ? W * A[o + 16] : W), x1 = x; // X = up x n = (-1, 0, 0) here: the piece spans [x - W, x]
    if (RUN.test(name)) { // a run along any wall: on its block's outline, facing out, its modules (x scale) inside the wall
      const ox = A[o + 4], oz = A[o + 5], kx = A[o + 16], b2 = blocks.find((q) => x >= q.x0 - 1e-3 && x <= q.x0 + q.w + 1e-3);
      const side = b2 && [[0, -1, z, x - b2.x0], [1, 0, x - b2.x0 - b2.w, z], [0, 1, z - 18, b2.x0 + b2.w - x], [-1, 0, x - b2.x0, 18 - z]].find((q) => q[0] === ox && q[1] === oz);
      if (!side || Math.abs(side[2]) > 1e-3 || side[3] < -1e-3 || (!name.endsWith('-corner') && side[3] - kx < -1e-3)) bad.push(`${name}@${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(2)}`);
      continue;
    }
    if (name.startsWith('roof-')) { if (!blk || x < blk.x0 || x > blk.x0 + blk.w || z < 0 || z > 18 || y < 5) bad.push(`${name}@${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(2)}`); continue; } // on its roof
    if (FREE.test(name)) { if (!blk || z > -0.3 || z < -1.3 || y < -1e-3 || y > 0.3 || A[o + 5] !== -1) bad.push(`${name}@${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(2)}`); continue; }
    if (/^(lobby-|tower-crown|house-)/.test(name)) { if (!blocks.some((q) => x >= q.x0 - 0.4 && x <= q.x0 + q.w + 0.4 && z >= -0.4 && z <= 18.4) || y < -0.3) bad.push(`${name}@${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(2)}`); continue; } // a tower's lobby stands 1.8 m in, its crown and a house's gables and eaves are on every side
    if (A[o + 4] !== 0) { // a wall round the corner that shows down the gap between two blocks (sideWall): on it, inside it, facing out
      const e = [-1, 1].find((q) => q === A[o + 4]), b3 = blocks.find((q) => Math.abs(x - (e < 0 ? q.x0 : q.x0 + q.w)) < 0.1), zw = [z, z - e * W];
      if (!e || !b3 || Math.min(...zw) < -0.6 || Math.max(...zw) > 18.6 || y < -1e-3) bad.push(`${name}@${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(2)}`);
      sided++;
      continue;
    }
    if (Math.abs(z) > (name === 'fe-drop-ladder' ? 1.1 + 1e-3 : /^(standpipe|camera-dome|meter-bank)$/.test(name) ? 0.091 /* on a stone ground floor's face */ : 1e-3) || A[o + 4] !== 0 || A[o + 5] !== -1 || !blk || x0 < blk.x0 - slack || x1 > blk.x0 + blk.w + slack || y < -1e-3) bad.push(`${name}@${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(2)}`);
  }
}
check('kit on: pieces on their own wall, inside it, above the ground', !bad.length, bad.slice(0, 4).join(' '));
check('kit on: the walls down the gaps between blocks have windows too', sided > 200, sided);
{ // glass towers, tall slots and houses
  const count = (b, re) => b.cells.reduce((n, c) => { for (let i = 0; i < c.kit.n; i++) if (re.test(kit.names[c.kit.a[i * KIT_STRIDE]])) n++; return n; }, 0);
  const one = (b, h, t, m, seed, style = {}) => { const B1 = new BuildingBuilder({ minX: -40, maxX: 100, minZ: -40, maxZ: 60 }, { streetAt: (x, z) => z < 0, detailGrid: [1, 1], kit, style: { massing: true, ...style } }); B1.add({ p: b, h, t, m }, mulberry32(seed)); return B1; };
  const sq = (w, d, z = 0) => [[0, z], [w, z], [w, z + d], [0, z + d]], tower = one(sq(36, 30), 90, 'office', 'glass', 5);
  check('a glass tower: a wall of panels, a lobby with doors and columns, a crown', count(tower, /^cw-[a-z]+(-deep)?$/) > 100 && count(tower, /-tall$/) > 20 && count(tower, /^lobby-doors$/) === 1 && count(tower, /^lobby-(bay|column)$/) > 8 && count(tower, /^tower-crown$/) > 20, `${count(tower, /^cw-/)} panels`);
  const homes = Array.from({ length: 30 }, (_, i) => one(sq(10, 8, 2), 7 + (i % 3), 'house', i % 2 ? 'brick' : '', 50 + i));
  check('a house: one front door each, windows, gutters, a porch, a portico or a garage at most of them', homes.every((b) => count(b, /^house-door$/) <= 1 && count(b, /^(win|house-(sash|craft|brick|shutter))/) >= 2) && homes.filter((b) => count(b, /^house-door$/)).length >= 26 /* the rest are built as small new flats */ && homes.filter((b) => count(b, /porch|portico|garage/)).length > 20 && homes.some((b) => count(b, /^house-gutter$/) > 4), homes.map((b) => count(b, /^house-door$/)).join(''));
  const slots = one(sq(30, 20), 40, 'office', '', 3, { designs: null, oldProb: () => 0 }), any = Array.from({ length: 40 }, (_, i) => one(sq(30, 20), 40, 'office', '', 200 + i, { oldProb: () => 0 }));
  check('tall slots have a spandrel at each slab', any.some((b) => count(b, /^slot-/) > 20) && slots.count === 1);
}
{ // a street without a shop: its ground floors are built, not the upper floors' windows down to the sidewalk
  const count = (b, re) => b.cells.reduce((n, c) => { for (let i = 0; i < c.kit.n; i++) if (re.test(kit.names[c.kit.a[i * KIT_STRIDE]])) n++; return n; }, 0);
  const none = { storeProb: { prewar: 0, other: 0, curtain: 0 } }, plain = build({ kit, style: { massing: true, ...none } }), off = Object.fromEntries(['stone', 'brick', 'lobby', 'planter', 'loft'].map((k) => [`base-${k}`, 0]));
  const without = build({ kit, style: { massing: true, ...none, kitMix: off } }), bases = count(plain, /^base-/), long = new BuildingBuilder({ minX: -20, maxX: 100, minZ: -40, maxZ: 60 }, { streetAt: (x, z) => z < 0 || x < 0, detailGrid: [1, 1], kit, style: { massing: true, ...none } });
  long.add({ p: [[0, 0], [66, 0], [66, 18], [0, 18]], h: 15, t: 'office', m: 'brick' }, mulberry32(5));
  const sides = count(long, /^(side|service)-door/);
  const yard = (n, wall) => { // a block 16 m behind the sidewalk, with a neighbour in front of it or none
    const b = new BuildingBuilder({ minX: -20, maxX: 100, minZ: -40, maxZ: 60 }, { streetAt: (x, z) => z < 0, detailGrid: [1, 1], kit, style: { massing: true, ...none }, heights: new BuildingHeights([{ outer: [[0, 16], [30, 16], [30, 34], [0, 34]], holes: [], h: 15, mh: 0, base: 0 }, ...(wall ? [{ outer: [[0, 4], [30, 4], [30, 9], [0, 9]], holes: [], h: 6, mh: 0, base: 0 }] : [])]) });
    b.add({ p: [[0, 16], [30, 16], [30, 34], [0, 34]], h: 15, t: n, m: 'brick' }, mulberry32(5));
    return count(b, /^(base-|win-)/);
  };
  const cells = (w, d) => { const o = MapWorld.prototype._buildingOpts.call({ opts: {}, bounds: { minX: 0, maxX: w, minZ: 0, maxZ: d }, surface: {} }); return [w / o.detailGrid[0], d / o.detailGrid[1], w / o.baseGrid[0], d / o.baseGrid[1]].map(Math.round); };
  const big = cells(15095, 8060), small = cells(2300, 2850);
  check("a large map's detail cells stay small enough to show (360 m, tiles 500 m), a small one keeps 8 x 8 and 7 x 7", big[0] <= 360 && big[1] <= 360 && big[2] <= 500 && big[3] <= 500 && small.join() === '288,356,329,407', `${big} ; ${small}`);
  check('a building 16 m behind its sidewalk has a front, one behind another building has none', yard('office', false) > 20 && yard('office', true) === 0, `${yard('office', false)} pieces, ${yard('office', true)} behind another`);
  check('no shops: ground floors of their own on the street walls, second doors on some, all of it off by the mix', bases > 20 && sides > 0 && count(without, /^base-(?!service)|^side-/) === 0, `${bases} bays, ${sides} side doors, ${count(without, /^base-(?!service)|^side-/)} with the mix at 0`);
}
const frontage = ['display-bay', 'shop-bay-door', 'shop-bay-door~m', 'restaurant-bay', 'roller-shutter', 'service-door', 'double-door-canopy', 'lobby-entrance', 'stoop-door', 'garage-door', 'loading-dock', 'blank-bay'];
check('kit on: frontages, window units, signs and awnings', frontage.some((n) => by[n]) && by['sign-fascia'] && by['awning-shed'] && Object.keys(by).some((n) => n.startsWith('win-')), JSON.stringify(by));
// a window unit only where the wall cut an opening for it: each opening the engine flags as the kit's (4) has one at its corner
let flagged = 0, matched = 0;
for (const c of B.cells) {
  const P = c.wins.P, I = c.wins.I;
  for (let i = 0; i < c.wins.n; i++) if (I[i * 4 + 1] & 4 || (I[i * 4 + 1] & 8)) {
    flagged++;
    for (let j = 0; j < c.kit.n; j++) if (Math.hypot(c.kit.a[j * KIT_STRIDE + 11] - P[i * 4], c.kit.a[j * KIT_STRIDE + 12] - P[i * 4 + 2]) < 1e-3) { matched++; break; }
  }
}
check('kit on: every unit the kit hides has its piece at the same anchor', flagged > 0 && flagged === matched, `${matched} of ${flagged}`);
// and each relief vertex the kit hides (the old sign, awning, runs, roof boxes) has a piece at its anchor
let hid = 0, found = 0;
for (const c of B.cells) {
  const R = c.rel, at = new Set();
  for (let j = 0; j < c.kit.n; j++) at.add(`${Math.round(c.kit.a[j * KIT_STRIDE + 11] * 100)},${Math.round(c.kit.a[j * KIT_STRIDE + 12] * 100)}`);
  for (let i = 0; i < R.n; i++) if (R.rl[i * 4 + 3] === 1) {
    hid++;
    const ax = Math.round(R.pos[i * 3] * 100) + R.rl[i * 4], az = Math.round(R.pos[i * 3 + 2] * 100) + R.rl[i * 4 + 1];
    if ([-1, 0, 1].some((u) => [-1, 0, 1].some((v) => at.has(`${ax + u},${az + v}`)))) found++;
  }
}
check('kit on: every relief vertex the kit hides has a piece at its anchor', hid > 0 && hid === found, `${found} of ${hid}`);
// ---- what the shop glass shows (ShopWindows.js)
{
  // the shader and the script that paints the picture share its layout
  const py = fs.readFileSync(new URL('../tools/blender/buildings/shops.py', import.meta.url), 'utf8'), A = SHOP_ATLAS;
  const nums = (re) => (py.match(re) || []).slice(1).join(' ').match(/[\d.]+/g).map(Number), dims = fs.readFileSync(new URL('../tools/blender/buildings/dims.py', import.meta.url), 'utf8').match(/DOOR_W, DOOR_H = ([\d.]+)/);
  const kinds = [...py.slice(py.indexOf('\nKINDS = dict(')).matchAll(/^ {4}(\w+)=\((\w+)_room/gm)].map((m) => m[1]);
  check("the shops' picture: its script and the shader agree on kinds, cells and sizes", kinds.join() === SHOP_KINDS.join()
    && nums(/^W, H, D, EYE = (.*?)#/m).join() === [A.W, A.H, A.D, A.eye].join() && nums(/^SHOW_Y0, SHOW_Y1 = (.*?)#/m).join() === [A.y0, A.y1].join()
    && nums(/^ROOM_PX, SHOW_PX = (.*)$/m).join() === [...A.room, ...A.show].join() && nums(/^COLS, SIZE, FLOOR = (\d+, \d+)/m).join() === [A.cols, A.size].join() && Math.abs(0.3 + 0.12 + dims[1] / 2 - A.door) < 1e-6, kinds.join(' '));
  // a bay's code is the same in the kit's piece and in the engine's window unit behind it, neighbours differ, and a sign renames both
  const seen = new Set(), K = new BuildingKit({ kit: { ...kit, shops: {} }, uniforms: createFacadeMaterials({}, { sizes: [] }).uniforms });
  let bays = 0, agree = 0, alike = 0, last = null, renamed = 0, both = 0;
  for (const c of B.cells) {
    const { a: P, shops } = c.kit, I = { array: c.wins.I };
    for (let i = 0; i < shops.length; i += 2) {
      const o = shops[i] * KIT_STRIDE, code = Math.floor(P[o + 10]), w = I.array[shops[i + 1] * 4 + 1];
      bays++; agree += (w >> 4) - 1 === code && code % 16 < SHOP_KINDS.length && (w & 12) !== 0; seen.add(code % 16);
      if (last && Math.hypot(last[0] - P[o + 1], last[1] - P[o + 3]) < 7) alike += last[2] === code; // a shop's own two bays share the kind, not the variant
      last = [P[o + 1], P[o + 3], code];
    }
    c.kit.wins = I;
    renamed += K.nameShop(c.kit, shopKind('coffee'), () => true);
    for (let i = 0; i < shops.length; i += 2) both += Math.floor(P[shops[i] * KIT_STRIDE + 10]) % 16 === 3 && ((I.array[shops[i + 1] * 4 + 1] >> 4) - 1) % 16 === 3;
  }
  check("shop bays: one shop in the kit's glass and in the engine's pane behind it, every kind on the street, neighbours unlike", bays > 20 && agree === bays && seen.size >= 9 && alike < bays * 0.25, `${agree} of ${bays} bays, ${seen.size} kinds, ${alike} like the last`);
  check('a sign names the shop under it, in both', SHOP_KINDS[shopKind('coffee')] === 'cafe' && shopKind('hotel') === SHOP_LOBBY && shopKind('?') < 0 && renamed > 0 && both === bays, `${renamed} renamed, ${both} of ${bays}`);
}
// style.kit 'upper' (night New York: massing off, its own shop fronts): windows, trim and runs, no frontages or add-ons,
// every unit and relief vertex it hides with its piece at the anchor
{
  const U = build({ kit, style: { storeProb: { prewar: 0.9, other: 0.7 }, storeDressing: false, kit: 'upper' } }), got = {};
  let fl = 0, mt = 0, hd = 0, fd = 0;
  for (const c of U.cells) {
    const at = new Set();
    for (let j = 0; j < c.kit.n; j++) { const o = j * KIT_STRIDE, n = kit.names[c.kit.a[o]]; got[n] = (got[n] || 0) + 1; at.add(`${Math.round(c.kit.a[o + 11] * 100)},${Math.round(c.kit.a[o + 12] * 100)}`); }
    const P = c.wins.P, I = c.wins.I;
    for (let i = 0; i < c.wins.n; i++) if (I[i * 4 + 1] & 12) { fl++; if (at.has(`${Math.round(P[i * 4] * 100)},${Math.round(P[i * 4 + 2] * 100)}`)) mt++; }
    for (let i = 0; i < c.rel.n; i++) if (c.rel.rl[i * 4 + 3] === 1) { hd++; const ax = Math.round(c.rel.pos[i * 3] * 100) + c.rel.rl[i * 4], az = Math.round(c.rel.pos[i * 3 + 2] * 100) + c.rel.rl[i * 4 + 1]; if ([-1, 0, 1].some((u) => [-1, 0, 1].some((v) => at.has(`${ax + u},${az + v}`)))) fd++; }
  }
  const names = Object.keys(got);
  check("style.kit 'upper': window units and runs, no frontages, signs or add-ons", names.some((n) => n.startsWith('win-')) && names.some((n) => n.startsWith('cornice') || n.startsWith('string-course')) && !names.some((n) => frontage.includes(n) || /^(sign-|awning|blade|shutters|window-ac|flower)/.test(n)), JSON.stringify(got));
  check("style.kit 'upper': every unit and relief vertex it hides has its piece", fl > 0 && fl === mt && hd === fd, `${mt} of ${fl}, ${fd} of ${hd}`);
}
// style.entrances with 'upper' (night New York's walk-ups without a shop): one entrance at most per building, never a shop
// front
{
  const E = build({ kit, style: { storeProb: { prewar: 0.5, other: 0.3 }, storeDressing: false, kit: 'upper', entrances: true } }), got = {};
  for (const c of E.cells) for (let j = 0; j < c.kit.n; j++) { const n = kit.names[c.kit.a[j * KIT_STRIDE]]; got[n] = (got[n] || 0) + 1; }
  const doors = new Set(['office', 'res', 'industrial', 'garage'].flatMap((u) => Array.from({ length: 50 }, (_, i) => fronts(u, true, i / 50)).flat()));
  const shop = new Set(Array.from({ length: 100 }, (_, i) => fronts('shop', false, i / 100)).flat());
  const nd = Object.entries(got).filter(([n]) => doors.has(n)).reduce((a, [, v]) => a + v, 0);
  check('style.entrances: an entrance on buildings without a shop, never a shop front', nd > 0 && nd <= blocks.length && !Object.keys(got).some((n) => shop.has(n) && !doors.has(n)), JSON.stringify(got));
  const boxes = E.cells.reduce((n, c) => n + c.kit.boxes.length, 0); // this street's walls are square to the axes: one box a stoop, a post or a planter
  const need = Object.entries(got).reduce((n, [p, k]) => { const m = kit.pieces[p].meta; return n + k * ((m.steps ? 1 : 0) + (m.solids ? m.solids.length / 5 : 0)); }, 0);
  check('style.entrances: a collider for every stoop, post and planter', need > 0 && boxes === need, `${boxes} for ${need}`);
}
// one detail cell shared by two district tiles (MapWorld's streamed near detail, _detailBuild and _kitPlan on a stub world):
// each tile keeps its own kit plan and its stoops' colliders (they shared the cell's key once, and the second tile's plan
// replaced the first's: walls with open window holes, stoops a car drove through)
{
  const region = { minX: -20, maxX: 1060, minZ: -40, maxZ: 60 }, style = { storeProb: { prewar: 0.5, other: 0.3 }, storeDressing: false, kit: 'upper', entrances: true }; // the street with a stoop
  const bopts = { streetAt: (x, z) => z < 0, detailGrid: [4, 1], style, kit }, S0 = new BuildingBuilder(region, bopts);
  const seedOf = (bd, i) => mulberry32(((hashStr(String(bd.n || '')) * 1e9) ^ (i * 2654435761)) >>> 0); // as MapWorld's
  blocks.forEach((bd, i) => S0.add({ ...bd }, seedOf(bd, i)));
  const probe = new BuildingBuilder(region, { ...bopts, grid: false });
  const list = blocks.map((bd) => ({ ...bd })), fps = list.map((bd) => probe.footprint(bd));
  let sx = NaN; // the street's stoop: its building is the second tile's, the rest of its cell the first's
  for (const c of S0.cells) for (let j = 0; j < c.kit.n; j++) if (kit.pieces[kit.names[c.kit.a[j * KIT_STRIDE]]].meta.steps) sx = c.kit.a[j * KIT_STRIDE + 1];
  const si = blocks.findIndex((bd) => sx >= bd.x0 - 1 && sx <= bd.x0 + bd.w + 1), key = si >= 0 ? probe.cellIndex(fps[si].c[0], fps[si].c[1]) : -1;
  const ids = list.map((_, i) => i).filter((i) => i !== si && probe.cellIndex(fps[i].c[0], fps[i].c[1]) === key);
  const added = [];
  const W = {
    bounds: region, _bopts: bopts, data: { buildings: list }, _footprints: fps, mat: { facadeSet: createFacadeMaterials({}, {}, { relief: true }) }, _localizeBuildings() {},
    buildingKit: { plans: new Map(), add(k, plan) { this.plans.set(k, plan); }, remove(k) { this.plans.delete(k); } }, colliders: { add: (...b) => added.push(b) }, _kitPlan: MapWorld.prototype._kitPlan,
  };
  // The large map drops the derived footprints once its colliders and skyline are built.
  // The next streamed tile must still assign its detailed buildings to the same cells.
  const visit = (cached) => {
    const world = { ...W, _footprints: cached, _tileAttach(t, out, cells) {
      return { ...t.stats, cells: [...cells], bytes: out.bytes };
    } };
    const build = MapWorld.prototype._tileBuild.call(world, { ids: list.map((_, i) => i) });
    let part; do part = build.next(); while (!part.done);
    return part.value.attach();
  };
  const warm = visit(fps), fresh = visit(null);
  check('streamed buildings: identical geometry counts and cell membership without cached footprints',
    warm.tris > 0 && warm.detailed > 0 && JSON.stringify(warm) === JSON.stringify(fresh));
  const tiles = [ids, [si]].map((part) => {
    const parent = { detailedByCell: new Map([[key, part]]), lods: new Map([[key, { lod: new THREE.LOD(), far: new THREE.Object3D() }]]) };
    const c = { parent, cellKey: key }, g = MapWorld.prototype._detailBuild.call(W, c);
    let r; do r = g.next(); while (!r.done);
    return { c, r: r.value };
  });
  const plans = [];
  for (const { c, r } of tiles) { r.attach(); plans.push(W.buildingKit.plans.get(c)); }
  const boxes = plans.reduce((n, p) => n + (p ? p.boxes.length : 0), 0);
  check('two district tiles sharing a detail cell: each keeps its own kit plan and its stoop colliders', W.buildingKit.plans.size === 2 && plans.every((p) => p && p.n > 0) && plans[0] !== plans[1] && boxes > 0 && added.length === boxes, `${W.buildingKit.plans.size} plans, ${added.length} of ${boxes} colliders, ${ids.length} buildings`);
}
// ---- Miami (samples/miami-drive: its own buildings, the kit's Miami pieces placed by building-geometry.js): a street of
// deco hotels and MiMo slabs, rectangles and L shapes, at z > 0 with the street at z < 0
{
  const { buildTiles, frameOf, PASTELS, WHITES } = await import('../samples/miami-drive/building-geometry.js');
  const list = Array.from({ length: 24 }, (_, i) => {
    const x0 = i * 40, w = 16 + (i % 4) * 4, d = 12 + (i % 3) * 5, kind = i % 2 ? 'mimo' : 'deco', h = kind === 'deco' ? 10 + (i % 4) * 3 : 22 + (i % 3) * 6;
    const outer = i % 5 === 4 ? [[x0, 0], [x0 + w / 2, 0], [x0 + w / 2, d / 2], [x0 + w, d / 2], [x0 + w, d], [x0, d]] : [[x0, 0], [x0 + w, 0], [x0 + w, d], [x0, d]];
    const edges = outer.map((a, e) => { const f = frameOf(a, outer[(e + 1) % outer.length]); return { f, kind: f.oz < -0.5 ? 'front' : 'side' }; });
    return { fp: { outer, holes: [], base: 0, h, c: [x0 + w / 2, d / 2], area: w * d, mh: 0 }, kind, seed: (2654435761 * (i + 7)) >>> 0, h, dDeco: 30, dOcean: 500, onOcean: false, pastel: i % 3 === 0, body: i % 3 === 0 ? PASTELS[i % PASTELS.length] : WHITES[i % WHITES.length], edges, front: edges.findIndex((e) => e.kind === 'front'), nameI: 0 };
  });
  const spec = (on) => ({ lite: false, bounds: { minX: -50, maxX: 1000, minZ: -50, maxZ: 80 }, t0: [list], t1: [list], kit: on ? { index: kit.index } : null });
  const hashB = (...qs) => {
    let h = 2166136261 >>> 0;
    const eat = (a) => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); for (let i = 0; i < u.length; i++) h = Math.imul(h ^ u[i], 16777619) >>> 0; };
    for (const q of qs) { eat(q.pos.subarray(0, q.n * 3)); eat(q.info.subarray(0, q.n * 4)); eat(q.tint.subarray(0, q.n * 3)); eat(q.idx.subarray(0, q.ni)); }
    return h.toString(16);
  };
  const off = buildTiles(spec(false), () => 0), on = buildTiles(spec(true), () => 0), P = on.t0[0].plan, by = {}, bad = [], hOff = hashB(off.t0[0].b0, off.t0[0].bf, off.t1[0].b1);
  check('Miami, kit off: its buildings build as before the kit', hOff === '25a4b39e' && !off.t0[0].plan, hOff);
  for (let i = 0; i < P.n; i++) {
    const o = i * KIT_STRIDE, name = kit.names[P.a[o]], x = P.a[o + 1], y = P.a[o + 2], z = P.a[o + 3];
    const B = list.find((q) => x >= q.fp.outer[0][0] - 2.5 && x <= 2 * q.fp.c[0] - q.fp.outer[0][0] + 2.5), r = B && B.fp.outer;
    by[name] = (by[name] || 0) + 1;
    // on its building: above its ground, under its roof, at most 2 m out from its walls (balconies), never more than a
    // rounded corner's cut inside them, facing level; what stands on a roof clear of its edges
    const dist = r ? Math.min(...r.map((a, k) => { const b = r[(k + 1) % r.length], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); })) : Infinity;
    if (!r || !(y >= -0.01 && y <= B.h && (/^roof-/.test(name) ? pointInRing(x, z, r) && dist > 0.8 && y > 2 : dist <= (pointInRing(x, z, r) ? 1.0 : 2.0)) && Math.abs(Math.hypot(P.a[o + 4], P.a[o + 5]) - 1) < 1e-4)) bad.push(`${name} at ${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(1)}`);
  }
  check('Miami, kit on: eyebrows, their corners, balconies, breeze blocks, crests, friezes, roof plant and what stands before the shops, each on its building', ['mia-eyebrow', 'mia-eyebrow-corner', 'balcony-deco', 'balcony-curved', 'mia-breeze-block', 'mia-corner-balcony', 'crest-deco', 'string-fret', 'cafe-set', 'planter-box', 'a-board', 'roof-condenser', 'roof-solar-rack'].every((n) => by[n] > 0) && !bad.length, `${JSON.stringify(by)} ${bad.slice(0, 3).join(' ')}`);
  check('Miami, kit on: the eyebrows it draws leave the near version, the far version stays', on.t0[0].t0 < off.t0[0].t0 && hashB(on.t0[0].bf) === hashB(off.t0[0].bf), `${off.t0[0].t0} -> ${on.t0[0].t0} triangles`);
  // the plan of a tile drawn while the tile shows its near version, at any distance (BuildingKit.add's far: Infinity)
  const U = { uKitEye: { value: new THREE.Vector3() }, uKitMid: { value: 0 }, uKitUnit: { value: 0 } }, BK = new BuildingKit({ kit, uniforms: U }), cam = new THREE.Vector3(0, 1.5, -420);
  const shown = (lv, far) => { BK.add('t', Object.assign(new KitPlan(), P), { visible: !lv }, far); BK._frame += 3; BK.update(0, cam); return BK.counts.instances; }; // (3 frames after the last choice)
  const [all, cut, none] = [shown(0, Infinity), shown(0, undefined), shown(1, Infinity)];
  check('Miami, kit on: a near tile\'s pieces draw at any distance, none while it shows its far shells', all === P.n && cut < all && none === 0, `${all} of ${P.n}, ${cut} within KIT_FAR, ${none} far`);
}
if (failures) { console.log(`${failures} failed`); process.exit(1); }
