// The building facade kit (world/BuildingKit.js) and where Buildings.js puts it: every piece the rules can name is in the
// file with a mid level, with the kit off a fixed street of buildings builds exactly as before (a hash of every buffer),
// with it on the street gets frontages, window units, signs and awnings, each piece on its own wall inside it (a bay
// piece inside its wall, a window inside the opening the wall cuts for it, roof plant on its roof) and above the ground.
// node test/building-kit.mjs
import fs from 'node:fs';
import * as THREE from 'three';
import { BuildingBuilder, createFacadeMaterials } from '../src/world/Buildings.js';
import { MapWorld } from '../src/world/MapWorld.js';
import { FACADE } from '../src/world/FacadeTextures.js';
import { mulberry32, hashStr } from '../src/world/geom.js';
import { parseBuildingKit, kitWindow, kitFrontage, kitUse, KIT_STRIDE } from '../src/world/BuildingKit.js';

let failures = 0;
const check = (name, ok, got = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${got !== '' ? `  (${got})` : ''}`); };
const b = fs.readFileSync(new URL('../samples/public/buildings/building-kit.glb', import.meta.url));
const kit = await parseBuildingKit(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));

// ---- the rules name only pieces the file has
const named = new Set(['sign-fascia', 'awning-shed', 'blade-sign', 'gooseneck-lamp', 'shutters', 'window-ac', 'flower-box']);
for (const win of Object.values(FACADE)) for (const prewar of [false, true]) { const w = kitWindow({ win, prewar }); if (w) named.add(w); }
for (const use of ['shop', 'office', 'res', 'industrial', 'garage']) for (const door of [false, true]) for (const tall of [false, true]) for (let h = 0; h < 1; h += 0.01) for (const p of kitFrontage(use, door, h, tall) || []) named.add(p);
const missing = [...named].filter((n) => !kit.pieces[n] || !kit.pieces[n].mid);
check(`every piece the rules name has a mid level (${named.size})`, !missing.length, missing.join(' '));
check('every ground-floor use is one the rules know', ['retail', 'office', 'apartments', 'industrial'].every((t) => kitUse({ cat: 'office' }, t)));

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
check('kit given without style.massing: ignored', hash(build({ kit, style: { storeProb: { prewar: 0.9, other: 0.7 } } })) === hash(build({ style: { storeProb: { prewar: 0.9, other: 0.7 } } })));

// ---- kit on
const B = build({ kit });
const RUN = /^(cornice|string-course|parapet-coping|water-table)/;
const by = {}, bad = [];
for (const c of B.cells) {
  const A = c.kit.a;
  for (let i = 0; i < c.kit.n; i++) {
    const o = i * KIT_STRIDE, name = kit.names[A[o]], meta = kit.pieces[name].meta, x = A[o + 1], y = A[o + 2], z = A[o + 3];
    by[name] = (by[name] || 0) + 1;
    // every piece of this street is on a z = 0 wall facing the street; its x span (origin, then -X = +x... X runs to -x)
    const W = (meta.W || 0) + A[o + 6], blk = blocks.find((q) => x >= q.x0 - 0.5 && x <= q.x0 + q.w + 0.5);
    const slack = name === 'blank-bay' ? 0.31 : name === 'shutters' ? 0.53 : 0.01;
    const x0 = /blade|lamp|ac$/.test(name) ? x : x - W, x1 = x; // X = up x n = (-1, 0, 0) here: the piece spans [x - W, x]
    if (RUN.test(name)) { // a run along any wall: on its block's outline, facing out, its modules (x scale) inside the wall
      const ox = A[o + 4], oz = A[o + 5], kx = A[o + 16], b2 = blocks.find((q) => x >= q.x0 - 1e-3 && x <= q.x0 + q.w + 1e-3);
      const side = b2 && [[0, -1, z, x - b2.x0], [1, 0, x - b2.x0 - b2.w, z], [0, 1, z - 18, b2.x0 + b2.w - x], [-1, 0, x - b2.x0, 18 - z]].find((q) => q[0] === ox && q[1] === oz);
      if (!side || Math.abs(side[2]) > 1e-3 || side[3] < -1e-3 || (!name.endsWith('-corner') && side[3] - kx < -1e-3)) bad.push(`${name}@${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(2)}`);
      continue;
    }
    if (name.startsWith('roof-')) { if (!blk || x < blk.x0 || x > blk.x0 + blk.w || z < 0 || z > 18 || y < 5) bad.push(`${name}@${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(2)}`); continue; } // on its roof
    if (Math.abs(z) > (name === 'fe-drop-ladder' ? 1.1 + 1e-3 : 1e-3) || A[o + 4] !== 0 || A[o + 5] !== -1 || !blk || x0 < blk.x0 - slack || x1 > blk.x0 + blk.w + slack || y < -1e-3) bad.push(`${name}@${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(2)}`);
  }
}
check('kit on: pieces on their own wall, inside it, above the ground', !bad.length, bad.slice(0, 4).join(' '));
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
  const doors = new Set(['office', 'res', 'industrial', 'garage'].flatMap((u) => [false, true].flatMap((t) => kitFrontage(u, true, 0.5, t))));
  const shop = new Set(Array.from({ length: 100 }, (_, i) => kitFrontage('shop', false, i / 100, false)).flat());
  const nd = Object.entries(got).filter(([n]) => doors.has(n)).reduce((a, [, v]) => a + v, 0);
  check('style.entrances: an entrance on buildings without a shop, never a shop front', nd > 0 && nd <= blocks.length && !Object.keys(got).some((n) => shop.has(n) && !doors.has(n)), JSON.stringify(got));
  const boxes = E.cells.reduce((n, c) => n + c.kit.boxes.length, 0); // this street's walls are square to the axes: one box a stoop
  check('style.entrances: a collider for every stoop', got['stoop-door'] > 0 && boxes === got['stoop-door'], `${boxes} for ${got['stoop-door'] || 0} stoops`);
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
  for (const c of S0.cells) for (let j = 0; j < c.kit.n; j++) if (c.kit.a[j * KIT_STRIDE] === kit.index['stoop-door']) sx = c.kit.a[j * KIT_STRIDE + 1];
  const si = blocks.findIndex((bd) => sx >= bd.x0 - 1 && sx <= bd.x0 + bd.w + 1), key = si >= 0 ? probe.cellIndex(fps[si].c[0], fps[si].c[1]) : -1;
  const ids = list.map((_, i) => i).filter((i) => i !== si && probe.cellIndex(fps[i].c[0], fps[i].c[1]) === key);
  const added = [];
  const W = {
    bounds: region, _bopts: bopts, data: { buildings: list }, _footprints: fps, mat: { facadeSet: createFacadeMaterials({}, {}, { relief: true }) }, _localizeBuildings() {},
    buildingKit: { plans: new Map(), add(k, plan) { this.plans.set(k, plan); }, remove(k) { this.plans.delete(k); } }, colliders: { add: (...b) => added.push(b) }, _kitPlan: MapWorld.prototype._kitPlan,
  };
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
if (failures) { console.log(`${failures} failed`); process.exit(1); }
