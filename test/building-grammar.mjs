// The facade grammar of the generic building builder (Buildings.js style.grammar, opt-in), headless:
//   - no new random draws: add() consumes the same draws with the grammar on or off, buildingStyle() gives the style
//     add() built (same draws, same category / layer / material / shop front), the grammar's fields are in it, and
//     the fields the builder had before are unchanged by it (but the base zone it adds);
//   - facadePlan: the ground floor at its own height, the texture floors restarting above it, the top zone;
//   - geometry: finite, deterministic (two builds, the same bytes), a wall's bands where facadePlan puts them (ground
//     floor line, v = 1 on it, the shop layer below it, the window bands flagged for window variety), solid end piers,
//     the water table, more roof plant, near-level window units with furniture flags (none with furniture: false);
//   - MapWorld: `buildings.style.grammar` on the procedural city.
// The grammar off is pinned byte for byte by test/building-descriptors.mjs.
// Run: node --import ./test/helpers/dom-shim.mjs test/building-grammar.mjs
import * as THREE from 'three';
import { BuildingBuilder, MapWorld, buildingStyle, facadePlan, MODE, FACADE, PBR, UNIT_WINDOW_TRIS, UNIT_WINDOW_FURNISHED_TRIS } from '@vibe/engine/world';
import { mulberry32 } from '@vibe/engine/render';
import { hashBuildingMeshes } from './helpers/building-hash.mjs';

const out = console.log.bind(console);
let failures = 0, checks = 0;
const ok = (cond, name, detail = '') => { checks++; if (!cond) { failures++; out(`FAIL  ${name}${detail ? '  ' + detail : ''}`); } };
for (const k of ['info', 'log', 'warn']) console[k] = () => {};
const rect = (x, z, w, d) => [[x, z], [x + w, z], [x + w, z + d], [x, z + d]];
const NOMATS = { facade: null, windows: null, depth: null, winDepth: null };
const REGION = { minX: -700, maxX: 700, minZ: -700, maxZ: 700 };
const group = (bb) => { const g = new THREE.Group(); for (const m of bb.build(NOMATS)) g.add(m); return g; };
const counting = (seed) => { const r = mulberry32(seed), f = () => { f.n++; return r(); }; f.n = 0; return f; };
const modeOf = (w) => Math.floor(w / 64 + 0.001), pbrOf = (w) => w - 64 * modeOf(w);

// a tagged set (as building-descriptors.mjs's, plus street walls: streetAt is everywhere)
const TYPES = ['yes', 'office', 'apartments', 'hotel', 'parking', 'church', 'warehouse', 'house', 'retail', 'industrial', 'commercial', 'residential'];
function taggedSet() {
  const roofs = ['', '', '', 'gabled', 'hipped', 'flat'], mats = ['', '', 'brick', 'glass', 'stone'];
  const R = mulberry32(4243), list = [];
  for (let i = 0; i < 300; i++) {
    const x = (i % 20) * 60 - 600, z = Math.floor(i / 20) * 60 - 600, w = 8 + R() * 44, d = 8 + R() * 40;
    const b = { p: rect(x, z, w, d), h: 4 + R() ** 2.5 * 120, t: TYPES[Math.floor(R() * TYPES.length)] };
    const r0 = roofs[Math.floor(R() * roofs.length)]; if (r0) b.r = r0;
    const m0 = mats[Math.floor(R() * mats.length)]; if (m0) b.m = m0;
    if (R() < 0.3) b.lv = Math.max(1, Math.round(b.h / 3.4));
    if (R() < 0.08) b.mh = Math.min(b.h - 2, 4);
    if (R() < 0.08 && w > 24 && d > 24) b.hl = [[[x + 7, z + 7], [x + w - 7, z + 7], [x + w - 7, z + d - 7], [x + 7, z + d - 7]]];
    if (i % 50 === 49) b.lod = 1;
    list.push(b);
  }
  return list;
}
const OPTS = (style) => ({ baseGrid: [3, 3], detailGrid: [4, 4], lodDist: 300, detailFloors: 4, style: { storeProb: { prewar: 0.8, other: 0.5 }, ...style } });
const build = (style) => {
  const bb = new BuildingBuilder(REGION, OPTS(style));
  let draws = 0;
  const per = [];
  taggedSet().forEach((b, i) => { const r = counting(i * 7919 + 13); bb.add(b, r); per.push(r.n); draws += r.n; });
  return { bb, draws, per };
};

// ---------------------------------------------------------------- no new random draws, buildingStyle matches add()
{
  const off = build({}), on = build({ grammar: true });
  ok(off.draws === on.draws && off.per.every((n, i) => n === on.per[i]), 'add() consumes the same random draws with the grammar on or off', `${off.draws} vs ${on.draws}`);
  const S = OPTS({ grammar: true }).style, S0 = OPTS({}).style;
  let same = 0, fields = 0, core = 0, n = 0;
  const list = taggedSet();
  for (let i = 0; i < list.length; i++) {
    const b = list[i], F = on.bb.footprint(b);
    if (!F || b.lod) continue;
    const ctx = { xb: F.c[0], zb: F.c[1] };
    const r1 = counting(i * 7919 + 13), r0 = counting(i * 7919 + 13);
    const st = buildingStyle(b, F.h, F.area, r1, ctx, S), s0 = buildingStyle(b, F.h, F.area, r0, ctx, S0);
    n++;
    if (r1.n === r0.n && r1() === r0()) same++;
    if (st.grammar && st.groundH > 0 && st.groundH <= F.h + 1e-9 && Number.isInteger(st.upperFloors) && 'topWin' in st && 'endPier' in st && 'waterTable' in st) fields++;
    if (['cat', 'win', 'pbr', 'floorH', 'bayW', 'store', 'prewar', 'curtain', 'trimPbr', 'roofPbr'].every((k) => st[k] === s0[k]) && st.tint.join() === s0.tint.join()) core++;
  }
  ok(same === n, 'buildingStyle consumes the same draws with the grammar on or off', `${same} of ${n}`);
  ok(fields === n, 'buildingStyle returns the grammar\'s fields (groundH, upperFloors, topWin, endPier, waterTable, ...)', `${fields} of ${n}`);
  ok(core === n, 'the grammar leaves the style\'s own fields as they were (category, layer, material, tint, floor height, shop front)', `${core} of ${n}`);
  // the style add() built is buildingStyle's (the builder's debug samples: category, wall set, window layer, shop front)
  let match = 0, m = 0;
  for (let i = 0, k = 0; i < list.length; i++) {
    const b = list[i], F = on.bb.footprint(b);
    if (!F || b.lod) continue;
    const s = on.bb.samples.find((q) => q.x === +F.c[0].toFixed(1) && q.z === +F.c[1].toFixed(1));
    if (!s || s.described) continue;
    const st = buildingStyle(b, F.h, F.area, mulberry32(i * 7919 + 13), { xb: F.c[0], zb: F.c[1] }, S);
    m++; k++;
    if (s.cat === st.cat && s.pbr === st.pbr && s.win === st.win && s.store === st.store) match++;
  }
  ok(m > 150 && match === m, 'buildingStyle gives the style add() built (grammar on)', `${match} of ${m}`);
}

// ---------------------------------------------------------------- facadePlan
{
  const st = buildingStyle({ p: rect(0, 0, 40, 20), h: 34, t: 'office' }, 34, 800, mulberry32(3), null, { grammar: true });
  const G = facadePlan(st, 34);
  ok(facadePlan(buildingStyle({ p: rect(0, 0, 40, 20), h: 34, t: 'office' }, 34, 800, mulberry32(3)), 34) === null, 'facadePlan: null without the grammar');
  ok(G && G.gH === st.groundH && G.gH >= 4.2 && G.gH <= 5.5 && G.floors === 1 + st.upperFloors, 'facadePlan: an office\'s ground floor 4.2 to 5.5 m, its floors', JSON.stringify(G && { gH: G.gH, fh: G.fh, floors: G.floors }));
  ok(Math.abs(G.v(G.gH) - 1) < 1e-9 && Math.abs(G.v(34) - G.floors) < 1e-9 && Math.abs(G.rowY(G.floors) - 34) < 1e-6 && G.fh > 2.6 && G.fh < 4.6, 'facadePlan: v = 1 on the ground floor line, one per floor above, the floors fill the height');
  ok(G.topY != null && Math.abs(G.topY - G.rowY(G.floors - st.topFloors)) < 1e-6, 'facadePlan: the top zone is the top floor(s) of a building of 6 floors or more');
  const res = buildingStyle({ p: rect(0, 0, 20, 12), h: 18, t: 'apartments', lv: 6 }, 18, 240, mulberry32(11), null, { grammar: true, storeProb: { other: 0 } }), R = facadePlan(res, 18);
  ok(R.floors === 6 && R.gH > R.fh && R.gH < 1.4 * res.floorH, 'facadePlan: housing\'s ground floor a little taller than its floors; building:levels kept', JSON.stringify({ cat: res.cat, gH: R.gH, fh: R.fh, floors: R.floors }));
  const low = buildingStyle({ p: rect(0, 0, 10, 10), h: 4.5, t: 'retail' }, 4.5, 100, mulberry32(5), null, { grammar: true });
  ok(facadePlan(low, 4.5).floors === 1 && low.groundH === 4.5, 'facadePlan: a one-storey shop is all ground floor');
}

// ---------------------------------------------------------------- geometry
{
  const a = build({ grammar: true }), b = build({ grammar: true });
  const ha = hashBuildingMeshes(group(a.bb)), hb = hashBuildingMeshes(group(b.bb));
  ok(ha.hash === hb.hash, 'the grammar is deterministic (two builds, the same bytes)', `${ha.hash} ${hb.hash}`);
  let bad = 0; group(a.bb).traverse((m) => { if (m.isMesh) for (const v of m.geometry.attributes.position.array) if (!Number.isFinite(v)) bad++; });
  ok(bad === 0, 'the grammar\'s geometry is finite');
  const plain = build({}), hp = hashBuildingMeshes(group(plain.bb));
  ok(ha.hash !== hp.hash && a.bb.stats.baseTris > plain.bb.stats.baseTris, 'the grammar changes the generic buildings (base buffers gain bands, piers, ledges, roof plant)');
  ok(a.bb.stats.baseTris < plain.bb.stats.baseTris * 1.6, 'the grammar costs under 60 % more base triangles on the tagged set', `${a.bb.stats.baseTris} vs ${plain.bb.stats.baseTris}`);
  ok(a.bb.stats.windowTris === a.bb.stats.windows * UNIT_WINDOW_FURNISHED_TRIS && plain.bb.stats.windowTris === plain.bb.stats.windows * UNIT_WINDOW_TRIS, 'the near level draws the furnished window unit under the grammar');
  const unitTris = (bb) => { let t = 0; group(bb).traverse((m) => { if (m.isMesh && m.name === 'building-windows' && !t) t = m.geometry.index.count / 3; }); return t; };
  ok(unitTris(a.bb) === UNIT_WINDOW_FURNISHED_TRIS && unitTris(plain.bb) === UNIT_WINDOW_TRIS, 'the window units have the triangles their constants say', `${unitTris(a.bb)} ${unitTris(plain.bb)}`);
}

// one building: a 34 m office with a shop front on every wall (streetAt everywhere), 44 x 20 m
function one(b, style = {}, opts = {}) {
  const bb = new BuildingBuilder(REGION, { baseGrid: [1, 1], detailGrid: [1, 1], lodDist: 300, detailFloors: 4, ...opts, style: { storeProb: { prewar: 1, other: 1 }, grammar: true, ...style } });
  const rnd = mulberry32(opts.seed ?? 21);
  const F = bb.footprint(b), st = buildingStyle(b, F.h, F.area, mulberry32(opts.seed ?? 21), { xb: F.c[0], zb: F.c[1] }, bb.style);
  bb.add(b, rnd);
  return { bb, st, G: facadePlan(st, F.h), B: bb.base[0], cell: bb.cells[0] };
}
{
  // find a seed that gives an office with a shop front and a top zone
  let r = null;
  for (let s = 1; s < 400 && !r; s++) { const t = one({ p: rect(0, 0, 44, 20), h: 34, t: 'office' }, {}, { seed: s, maxWindows: 0 }); if (t.st.cat === 'office' && t.st.store && t.G.topY != null && t.st.basePbr >= 0) r = t; }
  ok(!!r, 'an office with a shop front, a base zone and a top zone');
  if (r) {
    const { B, G, st } = r, I = B.info, P = B.pos, Fv = B.fuv;
    let atLine = 0, vOne = 0, shopBelow = 0, shopAbove = 0, flagged = 0, wallV = 0, pier = 0, topLayer = 0, basePbr = 0;
    for (let i = 0; i < B.n; i++) {
      const y = P[i * 3 + 1], w = I[i * 4 + 3], mode = modeOf(w), wall = B.gy[i * 2] > 0 && Math.abs(B.nor[i * 3 + 1]) < 20;
      if (!wall || y < -0.5) continue;
      if (mode === MODE.WALL) {
        wallV++;
        if (Math.abs(y - G.gH) < 1e-4) { atLine++; if (Math.abs(Fv[i * 2 + 1] - 1) < 1e-5) vOne++; }
        if (I[i * 4 + 1] === FACADE.STOREFRONT) { if (y <= G.gH + 1e-4) shopBelow++; else shopAbove++; }
        if (I[i * 4 + 2] >= 2000) flagged++;
        if (I[i * 4] === st.topWin && y > G.topY - 1e-4 && pbrOf(w) === st.topPbr) topLayer++;
        if (y < G.gH - 0.01 && pbrOf(w) === st.basePbr) basePbr++;
      }
      if (mode === MODE.WALLONLY && pbrOf(w) === st.pbr) pier++;
    }
    ok(atLine > 0 && vOne === atLine, 'the wall bands meet on the ground floor line, v = 1 there (the window layer restarts on it)', `${vOne} of ${atLine}`);
    ok(shopBelow > 0 && shopAbove === 0, 'the shop layer covers the ground floor and nothing above it');
    ok(flagged === wallV, 'every window band carries the window-variety seed (seed + 2)', `${flagged} of ${wallV}`);
    ok(topLayer > 0, 'the top zone has its own window layer / material');
    ok(basePbr > 0, 'the base zone is in the base material');
    ok(pier > 0, 'solid end piers (wall only) stand at the corners');
    // the water table: a ledge with its top on the base zone's top
    let wt = 0;
    for (let i = 0; i < B.n; i++) if (B.nor[i * 3 + 1] > 100 && Math.abs(P[i * 3 + 1] - G.baseTop) < 1e-4 && pbrOf(I[i * 4 + 3]) === st.basePbr && modeOf(I[i * 4 + 3]) === MODE.PLAIN) wt++;
    ok(wt >= 8, 'a water table on the base zone', String(wt));
  }
  // the near level: window furniture on an old residential block (frames, rails, air conditioners); none with furniture: false
  let o = null;
  for (let s = 1; s < 600 && !o; s++) { const t = one({ p: rect(0, 0, 36, 14), h: 22, t: 'apartments', m: 'brick' }, {}, { seed: s }); if (t.st.prewar && (t.st.win === FACADE.PAIR || t.st.win === FACADE.PUNCHED) && t.cell.wins.n > 20) o = t; }
  ok(!!o, 'an old brick block with real openings in the near level');
  if (o) {
    const W = o.cell.wins, flags = []; for (let i = 0; i < W.n; i++) flags.push(W.I[i * 4 + 1] | 0);
    ok(flags.filter((f) => f & 4).length > W.n * 0.4 && flags.some((f) => f & 64), 'window furniture: sash frames and rails on most windows', JSON.stringify(flags.slice(0, 12)));
    ok(flags.every((f) => (f & 32) === 0 || (f & ~32 & ~3) === 0), 'a boarded window shows its plywood only');
    let ac = 0, n = 0;
    for (let s = 1; s < 120; s++) { const t = one({ p: rect(0, 0, 36, 14), h: 22, t: 'apartments', m: 'brick' }, {}, { seed: s }); const Wn = t.cell.wins; for (let i = 0; i < Wn.n; i++) { n++; if ((Wn.I[i * 4 + 1] | 0) & 8) ac++; } }
    ok(ac > 0 && ac < n * 0.3, 'air conditioners in some windows of old housing', `${ac} of ${n}`);
    const nf = one({ p: rect(0, 0, 36, 14), h: 22, t: 'apartments', m: 'brick' }, { grammar: { furniture: false } }, { seed: 1 });
    let extra = 0; for (let i = 0; i < nf.cell.wins.n; i++) if ((nf.cell.wins.I[i * 4 + 1] | 0) & ~3) extra++;
    ok(extra === 0 && !nf.bb.furnished, 'furniture: false: no furniture flags, the plain window unit');
  }
  // roof plant: a big low office roof gains plant with the grammar (roofPlant, drawn from the seed: the same draws)
  let more = 0, above = 0;
  const RP = BuildingBuilder.prototype.roofPlant;
  for (let s = 1; s <= 20; s++) {
    const b = { p: rect(0, 0, 60, 40), h: 18, t: 'office' };
    const g = one(b, {}, { seed: s, maxWindows: 0 });
    BuildingBuilder.prototype.roofPlant = () => {};
    const p = one(b, {}, { seed: s, maxWindows: 0 });
    BuildingBuilder.prototype.roofPlant = RP;
    if (g.B.tris > p.B.tris + 20) more++;
    let top = 0; for (let k = 1; k < g.B.n * 3; k += 3) top = Math.max(top, g.B.pos[k]);
    if (top < 18 + 8) above++;
  }
  ok(more >= 15, 'more roof plant on big flat roofs (hatches, ducts, bulkheads, cooling towers, solar rows, dishes)', `${more} of 20`);
  ok(above === 20, 'the roof plant stays low on the roof', `${above} of 20`);
}

// ---------------------------------------------------------------- MapWorld
{
  const load = async (style) => { const w = new MapWorld({ scene: new THREE.Scene(), renderer: null, forceProcedural: true, traffic: false, streaming: false, buildings: style ? { style } : undefined }); await w.load(() => {}); return w; };
  const plain = await load(null), g = await load({ grammar: true });
  const hp = hashBuildingMeshes(plain.group), hg = hashBuildingMeshes(g.group);
  ok(g.stats.buildings === plain.stats.buildings && hg.tris > hp.tris && hg.tris < hp.tris * 1.8, 'MapWorld buildings.style.grammar: the same buildings, more geometry (under 1.8x)', `${hp.tris} -> ${hg.tris}`);
}

out(failures ? `\n${failures} of ${checks} building grammar check(s) FAILED` : `All ${checks} building grammar checks passed.`);
process.exit(failures ? 1 : 0);
