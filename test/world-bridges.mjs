// Bridges against the world standard (docs/WORLD_STANDARD.md section 2) over the four baked cities, built headless
// by MapWorld as the demos build them (Atlanta with its own map preparation: the Connector's gaps joined, the street
// trees). Run: node --import ./test/helpers/dom-shim.mjs test/world-bridges.mjs. Fails when
//   - a raised deck has nothing under it: a piece in the air with no street, ramp, lower deck, service road, track or
//     water under it and no node shared with another deck in the air (a deck joined to one over water keeps the
//     water rule),
//   - a deck is lower than its clear height (BRIDGE.clear) plus its depth over what it crosses (centre lines crossing;
//     not its own way going on, one of its name along it; not a way it shares a node with, not within 30 m of a grounded end's ramp foot: the street
//     a ramp lands on, or a track that flat ground cannot clear there),
//   - a deck sags: a node lower than the deck coming down at the grade from its high points on both sides,
//   - a tree stands in a deck (a trunk within 1 m of a deck less than 15 m over the ground), or a deck in the air
//     passes over a building (up to BRIDGE.lowRoof tall) taller than its underside (outside the ramp feet),
//   - a deck is steeper than BRIDGE.maxGrade with no reason: water, a lower deck or a low roof under its structure, a
//     freeway that cannot climb either, a street it cannot climb over (standard 2.1b), or it climbs to a deck held up
//     by something else,
//   - a street built on the ground by rule 2.1b crosses a deck that does not clear it (no ramp-foot exemption),
//   - in a city with cuttings (rule 2.1c, Atlanta): a freeway main line's own bridge (the map's tag) lies on the ground
//     with a street crossing it at grade (not at a node they share),
//   - in a city with cuttings (Atlanta): the two decks of one freeway side by side (INTERSTATE.twin: `run` m or more, both
//     off the ground) differ by more than TWIN.most in height (over TWIN.level printed), except where the lower one is within TWIN.foot of as high
//     as it can be, coming down to its own foot at the grade,
//   - in a city with cuttings (rule 2.1c, Atlanta): a freeway is not its clear height and a deck's depth under a street's
//     deck that crosses it, or rides a deck the swap raised; the ground is not open over a lowered freeway (its floor
//     at the freeway's height), a pier stands in a carriageway, or a pier under a deck over the cutting (its columns,
//     base or cap) over the paving of a road under it,
//   - in any city: a wall's or a deck barrier's collider stands in a road's driving line (a barrier ran across a
//     junction; not at an end nothing goes on from, which its barrier closes; that every deck edge with a drop beside
//     has one: test/deck-barriers.mjs),
//   - a ramp a car drives on is steeper than CUT.rampGrade, or any road than BRIDGE.hardGrade, over 5 m (the deck, the
//     ground or a cutting's floor; judged in RULE_CITIES, printed for the others),
//   - in any city: a road's centre line (as mapped, as a deck, on the ground) has two points closer than 0.5 m (prep's
//     mitre doubles at a zero-length step: the road flares to twice its width there).
// On a hilly map (--terrain) three limits are the land's: a deck may cross a hollow (HILL.hollow m under the straight line
// between its ends, with no road in it), a deck's grade is read over 5 m (it is cut into rows 0.6 m long where it follows
// the ground), and a driveway or a ramp may be as steep as HILL says.
import * as THREE from 'three';
import { MapWorld, RBIT } from '@vibe/engine/world';
import { BRIDGE, CUT, INTERSTATE, PIER } from '../src/world/standard.js';
import { prepareAtlanta, ATL_ROADS } from '../samples/atlanta-drive/dress.js';
import { CHI_ROADS } from '../samples/chicago-drive/dress.js';
import { mapCities } from './helpers/cities.mjs';
import { hills } from '../tools/checks/hills.mjs';

let failures = 0;
let judged = true; // a city on the full bridge rules (RULE_CITIES); the others' findings are printed (SEEN), not failed
const check = (name, n, detail = '') => { if (n && judged) failures++; console.error(`${n ? (judged ? 'FAIL' : 'SEEN') : 'PASS'}  ${name.padEnd(58)} ${String(n).padStart(4)}${detail ? `  ${detail}` : ''}`); };
const key = (p) => `${Math.round(p[0] * 10)},${Math.round(p[1] * 10)}`;
const cross = (a, b, c, d) => { // t along a-b where it crosses c-d, or -1
  const rx = b[0] - a[0], rz = b[1] - a[1], sx = d[0] - c[0], sz = d[1] - c[1], den = rx * sz - rz * sx;
  if (Math.abs(den) < 1e-9) return -1;
  const t = ((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / den, u = ((c[0] - a[0]) * rz - (c[1] - a[1]) * rx) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : -1;
};
const inside = ([x, z], r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const segDist = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z); };
const CITIES = { atlanta: prepareAtlanta, nyc: null, chicago: null, miami: null };
// a freeway's own bridge over these streets stays on the ground, the street crossing it at grade: on flat ground the
// Connector cannot climb from its cutting under the street decks to clear them (12.8 m in 130 m); listed until real
// ground heights or a rule settles them
const CLOSE_TO_CUT = new Set(['John Wesley Dobbs Avenue Northeast', 'Leonard Tate Street Southeast']);
const RULE_CITIES = new Set(['atlanta', 'chicago', 'nyc', 'miami']); // on the full bridge rules (roads.cut / bridgeRules): every city; a city on its mapped decks would be printed, not judged
// real hills: a hollow deep enough for a bridge (m); the steepest driveway or alley (the ones that climb from a street cut
// into a slope: 1 m in 7 off Williams Street); the steepest ramp (over 5 m, where one comes out of the cutting onto
// graded ground: 9.5 % at the Spring Techwood ramps, 8 % along the rest of them)
const HILL = { hollow: 2, service: 0.15, ramp: 0.1 };
const TWIN = { level: 0.3, most: 0.5, foot: 0.8, air: 1.5 }; // m (level: the aim, over it listed: a crest or a dip where the two decks' feet or crossings lie apart, each on its own curve there; most: a failure; foot: the crest where a climb at the grade goes level is rounded; air: off the ground, a deck lower than that is on its bank)
for (const k of ['info', 'log']) console[k] = () => {};
const out = console.error;

for (let { city, map } of mapCities(Object.keys(CITIES))) { // one with --city= [--map=]
  const prep = CITIES[city];
  judged = RULE_CITIES.has(city);
  if (prep) map = prep(map) || map;
  const world = new MapWorld({ scene: new THREE.Scene(), renderer: null, ...hills({ map, farlandUrl: false }), traffic: false, streaming: false, physics: false, roads: city === 'atlanta' ? { cut: ATL_ROADS.cut, rail: ATL_ROADS.rail } : city === 'chicago' ? { bridgeRules: CHI_ROADS.bridgeRules, cut: CHI_ROADS.cut, bascule: CHI_ROADS.bascule, rail: CHI_ROADS.rail } : RULE_CITIES.has(city) ? { bridgeRules: true } : undefined });
  await world.load(() => {});
  const net = world.net, o = world.offset, B = net.roads.filter((R) => R.bridge), G = net.roads.filter((R) => !R.bridge && !R.st.minor && !R.filler);
  const at = (p) => `${Math.round(p[0] + o.x)},${Math.round(p[1] + o.z)}`;
  /** Whether Q's segment c-d is deck R's own way going on under its segment a-b: of its name, and along it (a ramp named after
 *  the freeway it flies over crosses it like any other road). */
const goesOn = (R, Q, a, b, c, d) => !!R.r.n && Q.r.n === R.r.n && Math.abs((b[0] - a[0]) * (d[0] - c[0]) + (b[1] - a[1]) * (d[1] - c[1])) > 0.7 * Math.hypot(b[0] - a[0], b[1] - a[1]) * Math.hypot(d[0] - c[0], d[1] - c[1]);
const depth = (R) => (/^(motorway|trunk)/.test(R.st.cls) ? BRIDGE.depth.freeway : BRIDGE.depth.other);
  const up = (R, i) => R.hs[i] - R.hg[i] > 0.5;
  const rails = (net.railIn || []).filter((r) => r && !r.e && !r.b && !(r.ly > 0) && r.p && r.p.length > 1); // on the ground (a raised track and the road decks: test/rail-crossings.mjs)
  const nodesOf = new Map(B.map((R) => [R, new Set(R.dpts.map(key))]));
  const bad = { nothing: [], low: [], tree: [], building: [], sag: [], steep: [], flat: [], over: [], shut: [], pier: [], wall: [], grade: [], pierOn: [], grounded: [] }, steep = [];
  const flat = net.swap.flat, steepest = net.hilly ? BRIDGE.hardGrade : BRIDGE.maxGrade; // (on real hills a street's deck may be as steep as a street)
  const houses = (world.data || map).buildings.filter((q) => q && q.p && q.p.length > 2).map((q) => ({ p: q.p, h: q.h || 0, x0: Math.min(...q.p.map((v) => v[0])), x1: Math.max(...q.p.map((v) => v[0])), z0: Math.min(...q.p.map((v) => v[1])), z1: Math.max(...q.p.map((v) => v[1])) }));
  // (what a deck may cross: the roads whose boxes touch its own, read once a deck and not once a segment)
  const boxOf = (P) => { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const [x, z] of P) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], z); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], z); } return b; };
  const touch = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];
  const groundAll = G.map((Q) => { const QP = Q.gpts || Q.pts; return { Q, QP, box: boxOf(QP) }; }), decksAll = B.map((Q) => ({ Q, box: boxOf(Q.dpts) }));
  for (const R of B) {
    const P = R.dpts, own = nodesOf.get(R), nm = R.r.n || '', L = R.pp0.L, ly = R.r.ly || 1, box = boxOf(P);
    const ground = groundAll.filter((q) => touch(box, q.box) && !q.QP.some((p) => own.has(key(p))));
    const lower = decksAll.filter((q) => touch(box, q.box) && q.Q !== R && (q.Q.r.ly || 1) < ly && ![...nodesOf.get(q.Q)].some((k) => own.has(k)));
    const exA = R.gend[0] ? R.zone[0] + 30 : -1, exB = R.gend[1] ? L - R.zone[1] - 30 : L + 1;
    let under = P.some((p) => net.isWater(p[0], p[1]));
    for (let i = 0; i + 1 < P.length; i++) {
      const a = P[i], b = P[i + 1], SL = R.ds[i + 1] - R.ds[i];
      const hit = (t, need, what) => {
        under = true;
        const s = R.ds[i] + SL * t, top = R.hs[i] + (R.hs[i + 1] - R.hs[i]) * t;
        if (top + 0.05 < need + depth(R) - 0.15) bad.low.push(`${nm || R.st.cls} over ${what} at ${at([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])}: surface ${(top + 0.05).toFixed(1)} m, needs ${(need + depth(R)).toFixed(1)} (s ${s.toFixed(0)})`);
      };
      const exempt = (t) => { const s = R.ds[i] + SL * t; return s < exA || s > exB; };
      const seg = boxOf([a, b]);
      for (const { Q, QP, box: qb } of ground) {
        if (touch(seg, qb)) for (let j = 0; j + 1 < QP.length; j++) {
          const t = goesOn(R, Q, a, b, QP[j], QP[j + 1]) ? -1 : cross(a, b, QP[j], QP[j + 1]);
          if (t >= 0 && !exempt(t)) hit(t, net.gh(a[0], a[1]) + 0.05 + (Q.st.base === 'service' ? BRIDGE.clear.service : BRIDGE.clear.road), Q.r.n || Q.st.cls);
        }
      }
      for (const { Q, box: qb } of lower) {
        if (touch(seg, qb)) for (let j = 0; j + 1 < Q.dpts.length; j++) {
          const t = cross(a, b, Q.dpts[j], Q.dpts[j + 1]);
          if (t < 0 || exempt(t)) continue;
          const u = cross(Q.dpts[j], Q.dpts[j + 1], a, b), hq = Q.hs[j] + (Q.hs[j + 1] - Q.hs[j]) * u + 0.05;
          hit(t, hq + BRIDGE.clear.road, `deck ${Q.r.n || Q.st.cls}`);
        }
      }
      for (const r of rails) for (let j = 0; j + 1 < r.p.length; j++) {
        const t = cross(a, b, r.p[j], r.p[j + 1]);
        if (t >= 0 && !exempt(t)) hit(t, net.gh(a[0], a[1]) + 0.05 + BRIDGE.clear.rail, 'a track');
      }
      // under it without crossing centre lines: alongside a street's or a track's width, over a roof
      for (let k = 0, n = Math.ceil(SL / 2); k <= n && !under; k++) {
        const x = a[0] + ((b[0] - a[0]) * k) / n, z = a[1] + ((b[1] - a[1]) * k) / n;
        if (exempt(k / n)) continue;
        net.footStreets.forEachNear(x, z, 0, (sg, t, lat) => { if (Math.abs(lat) <= sg.hw && !goesOn(R, sg.road, a, b, [sg.ax, sg.az], [sg.bx, sg.bz])) under = true; });
        for (const r of rails) for (let j = 0; j + 1 < r.p.length && !under; j++) if (segDist(x, z, r.p[j], r.p[j + 1]) <= 2.5) under = true;
        const roof = net.roofAt(x, z);
        if (roof > 0 && roof <= BRIDGE.lowRoof) under = true;
      }
      if (up(R, i) && !exempt(0) && world.raster && (world.raster.get(a[0], a[1]) & RBIT.BUILDING)) {
        const bh = Math.max(0, ...houses.filter((q) => a[0] >= q.x0 && a[0] <= q.x1 && a[1] >= q.z0 && a[1] <= q.z1 && inside(a, q.p)).map((q) => q.h));
        if (bh <= BRIDGE.lowRoof && bh > R.hs[i] - depth(R)) bad.building.push(`${nm || R.st.cls} at ${at(a)} (${bh.toFixed(1)} m building under a ${(R.hs[i] - depth(R)).toFixed(1)} m underside)`);
      }
    }
    // sag: a node lower than a deck coming down at the grade from the high points on both sides of it (standard 2.4)
    for (let k = 1; k + 1 < P.length; k++) {
      let l = -Infinity, r = -Infinity;
      for (let j = 0; j < k; j++) l = Math.max(l, R.hs[j] - BRIDGE.grade * (R.ds[k] - R.ds[j]));
      for (let j = k + 1; j < P.length; j++) r = Math.max(r, R.hs[j] - BRIDGE.grade * (R.ds[j] - R.ds[k]));
      if (Math.min(l, r) > R.hs[k] + 0.3) { bad.sag.push(`${nm || R.st.cls} at ${at(P[k])} (${R.hs[k].toFixed(1)} m between ${l.toFixed(1)} and ${r.toFixed(1)})`); break; }
    }
    // steeper than the grade: printed; steeper than BRIDGE.maxGrade: judged, it needs a reason (standard 2.1b)
    let worst = 0, wi = 0;
    if (net.hilly) for (let i = 0, j = 0; i + 1 < P.length; i++) { // (over 5 m: rows 0.6 m long; a shorter piece whole)
      while (j + 1 < P.length && R.ds[j] - R.ds[i] < 5) j++;
      const a = R.ds[j] - R.ds[i] < 4 ? 0 : i, ds = R.ds[j] - R.ds[a], g = ds > 0.5 && !(R.dzone[a] && R.dzone[j]) ? Math.abs(R.hs[j] - R.hs[a]) / ds : 0;
      if (g > worst) { worst = g; wi = i; }
    } else for (let i = 0; i + 1 < P.length; i++) { const ds = R.ds[i + 1] - R.ds[i], g = ds > 0.5 && !(R.dzone[i] && R.dzone[i + 1]) ? Math.abs(R.hs[i + 1] - R.hs[i]) / ds : 0; if (g > worst) { worst = g; wi = i; } }
    const nk = (p) => net.alias.get(key(p)) || key(p); // a ramp's gore vertices are the main road's nodes
    const joined = (i) => up(R, i) && B.some((Q) => Q !== R && Q.dpts.some((q, j) => nk(q) === nk(P[i]) && up(Q, j)));
    // the structure's reason (RoadNetwork R.why), or the piece climbs to a deck held up by something else
    const why = R.why || (joined(R.hs[wi] > R.hs[wi + 1] ? wi : wi + 1) ? 'the deck it joins' : '');
    if (worst > BRIDGE.grade + 0.002) steep.push(`${nm || R.st.cls} at ${at(P[wi])} ${(worst * 100).toFixed(0)} %${worst > BRIDGE.maxGrade + 0.002 ? ` (${why || 'no reason'})` : ''}`);
    if (worst > (net.hilly && R.st.base === 'service' ? HILL.service : steepest) + 0.002 && !why) bad.steep.push(`${nm || R.st.cls} at ${at(P[wi])} ${(worst * 100).toFixed(0)} %`);
    // (a hollow of the land under it: a bridge of the map's over a valley, no road in it)
    if (net.hilly && R.src.b) { const S0 = R.ds[0], S1 = R.ds[P.length - 1]; if (P.some((p, i) => R.hs[0] + (R.hs[P.length - 1] - R.hs[0]) * (R.ds[i] - S0) / (S1 - S0 || 1) - R.hg[i] > HILL.hollow)) under = true; }
    if (!under && !R.wet && R.hs.some((h, i) => up(R, i)) && !P.some((p, i) => joined(i))) bad.nothing.push(`${nm || R.st.cls} at ${at(P[0])} (${L.toFixed(0)} m, top ${Math.max(...R.hs.map((h, i) => h - R.hg[i])).toFixed(1)} m)`);
  }
  for (const Q of G.filter((Q) => flat.has(Q.src))) {
    const QP = Q.gpts || Q.pts;
    for (const R of B.filter((R) => !QP.some((q) => nodesOf.get(R).has(key(q))))) for (let i = 0; i + 1 < R.dpts.length; i++) for (let j = 0; j + 1 < QP.length; j++) {
      const t = cross(R.dpts[i], R.dpts[i + 1], QP[j], QP[j + 1]);
      if (t < 0 || goesOn(R, Q, R.dpts[i], R.dpts[i + 1], QP[j], QP[j + 1])) continue;
      const top = R.hs[i] + (R.hs[i + 1] - R.hs[i]) * t + 0.05, need = net.gh(QP[j][0], QP[j][1]) + 0.05 + BRIDGE.clear.road + depth(R);
      if (top < need - 0.15) bad.flat.push(`${Q.r.n || Q.st.cls} under ${R.r.n || R.st.cls} at ${at(QP[j])}: ${top.toFixed(1)} m, needs ${need.toFixed(1)}`);
    }
  }
  for (const b of world.colliders.boxes || []) {
    if (b.kind !== 2) continue;
    const x = (b.minX + b.maxX) / 2, z = (b.minZ + b.maxZ) / 2;
    let hit = false;
    net.deckHash.forEachNear(x, z, 1, (s, t) => { if (s.ha + (s.hb - s.ha) * t < b.minY + 15) hit = true; });
    if (hit) bad.tree.push(at([x, z]));
  }
  // cuttings (rule 2.1c): the freeway under a street's deck, the ground open over it, no pier in a lane
  for (const q of net.cutReq) {
    let deck = -Infinity;
    net.deckHash.forEachNear(q.x, q.z, 0, (sg, t, lat) => { if (Math.abs(lat) <= sg.hw && !/^(motorway|trunk)/.test(sg.road.st.cls) && !sg.road.st.link) deck = Math.max(deck, sg.ha + (sg.hb - sg.ha) * t); });
    const low = net.roads.some((R) => R.src === q.w && !R.bridge), fwy = net.gh(q.x, q.z) + 0.05;
    if (deck > -Infinity && (!low || fwy > deck - BRIDGE.clear.road - BRIDGE.depth.other + 0.15)) bad.over.push(`${q.w.n || q.w.c} at ${at([q.x, q.z])}: ${low ? fwy.toFixed(1) : 'on a deck'} under a street at ${deck.toFixed(1)}`);
  }
  if (net.cut) for (const R of net.roads) if (R.r.ly === 0.5) bad.over.push(`${R.r.n || R.st.cls} raised at ${at(R.pts[0])}`);
  // a freeway main line's own bridge (the map's tag) with a street crossing it, built on the ground: the street runs
  // through the freeway at grade (Atlanta's viaduct over Auburn and Edgewood Avenues lay on the ground until 2026-12-16)
  const listed = [];
  if (net.cut) for (const R of net.roads) {
    if (R.bridge || !R.src.b || R.st.cls !== 'motorway') continue;
    const own = new Set(R.pts.map(key));
    for (const Q of net.roads) {
      if (Q.bridge || Q.st.minor || /^(motorway|trunk)/.test(Q.st.cls) || Q.st.base === 'service' || (Q.gpts || Q.pts).some((q) => own.has(key(q)))) continue;
      const QP = Q.gpts || Q.pts; let hit = null;
      for (let i = 0; i + 1 < R.pts.length && !hit; i++) for (let j = 0; j + 1 < QP.length && !hit; j++) if (cross(R.pts[i], R.pts[i + 1], QP[j], QP[j + 1]) >= 0) hit = QP[j];
      if (hit) (CLOSE_TO_CUT.has(Q.r.n) ? listed : bad.grounded).push(`${R.r.n || R.st.cls} over ${Q.r.n || Q.st.cls} at ${at(hit)}`);
    }
  }
  // the two decks of a freeway side by side, read off the decks as built every 4 m
  const twins = { m: 0, foot: [], list: [] }, main = (R) => R.bridge && R.r.o && !R.st.link && /^(motorway|trunk)$/.test(R.st.cls);
  if (net.cut) for (const R of B) {
    if (!main(R) || !R.dpts) continue;
    let run = [];
    const lay = () => {
      if (run.length * 4 >= INTERSTATE.twin.run) for (const [x, z, d, h] of run) {
        twins.m += 4;
        if (d > -TWIN.level) continue; // (judged from the lower deck)
        let top = Infinity; // (how high its feet let it climb there: from the solve's nodes round it, at the grade)
        for (const q of net.twins || []) { const v = q.R === R ? Math.hypot(q.x - x, q.z - z) : 99; if (v < 30) top = Math.min(top, q.top + BRIDGE.grade * v); }
        (h > top - TWIN.foot ? twins.foot : twins.list).push([-d, `${R.r.n || R.st.cls} at ${at([x, z])} ${(-d).toFixed(2)} m`, x, z]);
      }
      run = [];
    };
    for (let s = 0, i = 0; s <= R.ds[R.ds.length - 1]; s += 4) {
      while (i < R.ds.length - 2 && R.ds[i + 1] < s) i++;
      const t = (s - R.ds[i]) / (R.ds[i + 1] - R.ds[i] || 1), dx = R.dpts[i + 1][0] - R.dpts[i][0], dz = R.dpts[i + 1][1] - R.dpts[i][1], x = R.dpts[i][0] + dx * t, z = R.dpts[i][1] + dz * t, h = R.hs[i] + (R.hs[i + 1] - R.hs[i]) * t;
      let best = null;
      net.deckHash.forEachNear(x, z, INTERSTATE.twin.gap[1] + R.st.hw, (sg, u, lat) => {
        const g = Math.abs(lat) - sg.hw - R.st.hw, ex = sg.bx - sg.ax, ez = sg.bz - sg.az;
        if (!sg.road || sg.road === R || !main(sg.road) || sg.road.r.n !== R.r.n || g < INTERSTATE.twin.gap[0] || g > INTERSTATE.twin.gap[1] || (best && best[0] <= g)) return;
        if (dx * ex + dz * ez < -0.9 * Math.hypot(dx, dz) * Math.hypot(ex, ez)) best = [g, sg.ha + (sg.hb - sg.ha) * u - 0.05];
      });
      if (best && Math.min(h, best[1]) > net.gh(x, z) + TWIN.air) run.push([x, z, h - best[1], h]); else lay();
    }
    lay();
  }
  for (const l of [twins.list, twins.foot]) l.sort((a, b) => b[0] - a[0]);
  const spots = twins.foot.filter((q) => q[0] > TWIN.most).reduce((S, q) => (S.some((p) => Math.hypot(p[2] - q[2], p[3] - q[3]) < 150) ? S : [...S, q]), []); // (the worst of each stretch)
  const cut = world.surface.cut;
  for (const l of net.cutPlan ? net.cutPlan.lowered.values() : []) l.pts.forEach((p, i) => {
    if (l.h[i] > net.top(p[0], p[1]) - 0.3) return;
    if (!cut || !cut.inside(p[0], p[1]) || Math.abs(net.gh(p[0], p[1]) - l.h[i]) > 0.3) bad.shut.push(`${l.R.r.n || l.R.st.cls} at ${at(p)} (${l.h[i].toFixed(1)} m)`);
  });
  for (const b of net.piers) {
    const x = (b[0] + b[2]) / 2, z = (b[4] + b[5]) / 2, r = (b[2] - b[0]) / 2;
    if (b[1] > net.gh(x, z)) continue; // a deck's underside, not a pier
    net.segHash.forEachNear(x, z, r, (sg, t, lat) => { if (Math.abs(lat) < sg.hw + r - 0.05 && !sg.zone) bad.pier.push(`${sg.road.r.n || sg.road.st.cls} at ${at([x, z])}`); });
  }
  // a cutting's piers (DeckPiers.js): no column, base or cap over the paving of a road under the deck (its lanes and
  // shoulders: the base stands PIER.margin off it, the cap keeps the clear height)
  const PL = net.cutPierPlan || { piers: [], spans: [] };
  for (const p of PL.piers) {
    const L = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]), ux = (p.b[0] - p.a[0]) / L, uz = (p.b[1] - p.a[1]) / L, c = [(p.a[0] + p.b[0]) / 2, (p.a[1] + p.b[1]) / 2];
    const paved = (x, z, pad) => { let on = null; const f = (sg, t, lat) => { if (!on && Math.abs(lat) < sg.hw + pad && sg.ha + (sg.hb - sg.ha) * t < p.y - 1) on = sg.road; }; net.segHash.forEachNear(x, z, pad + 1, f); net.deckHash.forEachNear(x, z, pad + 1, f); return on; };
    const probe = (t0, t1, half, pad, what) => { for (let t = t0; t <= t1; t += 0.2) for (const o of [-half, 0, half]) { const x = c[0] + ux * t - uz * o, z = c[1] + uz * t + ux * o, r = paved(x, z, pad); if (r) return bad.pierOn.push(`${what} of ${p.deck.r.n || p.deck.st.cls} on ${r.r.n || r.st.cls} at ${at([x, z])}`); } };
    probe(-L / 2, L / 2, PIER.cap[0] / 2, -0.05, 'cap');
    probe(-p.e - PIER.wallOver, p.e + PIER.wallOver, PIER.wall[0] / 2, PIER.margin - 0.05, 'base');
    for (const [x, z] of p.cols) for (let a = 0; a < 6.28; a += 0.5) { const r = paved(x + Math.cos(a) * PIER.col / 2, z + Math.sin(a) * PIER.col / 2, PIER.margin - 0.05); if (r) { bad.pierOn.push(`column of ${p.deck.r.n || p.deck.st.cls} on ${r.r.n || r.st.cls}`); break; } }
  }
  // the grade a car drives: every road's surface (a deck's heights, a ground road's, in a cutting its floor), over 5 m
  // steps; a ramp no steeper than CUT.rampGrade, nothing steeper than BRIDGE.hardGrade (judged where RULE_CITIES says)
  const grades = [], wg = new Map(); // (the wall and deck barrier colliders by 8 m cell)
  for (const b of [...(net.walls || []), ...net.barriers]) for (let i = Math.floor(b[0] / 8); i <= Math.floor(b[2] / 8); i++) for (let k = Math.floor(b[4] / 8); k <= Math.floor(b[5] / 8); k++) { const c = `${i},${k}`; if (!wg.has(c)) wg.set(c, []); wg.get(c).push(b); }
  const wallAt = (x, z, y) => (wg.get(`${Math.floor(x / 8)},${Math.floor(z / 8)}`) || []).some((b) => x > b[0] && x < b[2] && z > b[4] && z < b[5] && b[1] < y + 0.6 && b[3] > y + 0.25);
  for (const R of net.roads) {
    if (R.st.minor || R.filler) continue;
    const P = R.bridge ? R.dpts : R.gpts, S = []; // its centre line metre by metre at a car's height: a deck's, or the ground's (in a cutting its floor; R.ghs is the ground before the cut)
    if (!P || (R.bridge && !R.hs)) continue;
    for (let i = 0; i + 1 < P.length; i++) {
      const dx = P[i + 1][0] - P[i][0], dz = P[i + 1][1] - P[i][1], m = Math.ceil(Math.hypot(dx, dz)) || 1;
      for (let k = 0; k <= m; k++) { const x = P[i][0] + dx * k / m, z = P[i][1] + dz * k / m; S.push([x, z, R.bridge ? R.hs[i] + (R.hs[i + 1] - R.hs[i]) * k / m : net.gh(x, z)]); }
    }
    // (not at an end nothing goes on from at its height: a deck's end in the air is closed by its barrier)
    const goesOn = ([x, z, y], [qx, qz]) => { const l = Math.hypot(x - qx, z - qz) || 1; let on = false; const f = (sg, u) => { if (sg.road !== R && Math.abs(sg.ha + (sg.hb - sg.ha) * u - y) < 0.5) on = true; }; net.deckHash.forEachNear(x + (x - qx) / l, z + (z - qz) / l, 0, f); net.segHash.forEachNear(x + (x - qx) / l, z + (z - qz) / l, 0, f); return on; };
    const shut = [!goesOn(S[0], S[1]), !goesOn(S[S.length - 1], S[S.length - 2])];
    const w = S.find(([x, z, y], k) => wallAt(x, z, y) && !(k === 0 && shut[0]) && !(k === S.length - 1 && shut[1])); // one finding a road
    if (w) bad.wall.push(`${R.r.n || R.st.cls} at ${at(w)}`);
    let worst = 0, wi = 0;
    for (let i = 0, j = 0; i < S.length; i++) {
      let s = 0; for (j = i + 1; j < S.length && s < 5; j++) s += Math.hypot(S[j][0] - S[j - 1][0], S[j][1] - S[j - 1][1]);
      if (s >= 4 && Math.abs(S[j - 1][2] - S[i][2]) / s > worst) { worst = Math.abs(S[j - 1][2] - S[i][2]) / s; wi = i; }
    }
    if (worst > (net.hilly && (R.st.link || R.st.base === 'service') ? (R.st.link ? HILL.ramp : HILL.service) : R.st.link ? CUT.rampGrade : BRIDGE.hardGrade) + 0.005) grades.push(`${R.r.n || R.st.cls}${R.bridge ? ' (deck)' : ''} at ${at(S[wi])} ${(worst * 100).toFixed(0)} %`);
  }
  // (known, atlanta on flat ground, which no game draws: a ramp's floor leaves the main line's at 8.6 % over 5 m, facets of
  // the 2 m lattice; read at 8.4 % before the ramp's paving had a vertex every 5 m there)
  const KNOWN = city === 'atlanta' && !net.hilly ? /^motorway_link at 992,983 9 %$/ : null;
  if (RULE_CITIES.has(city)) bad.grade = grades.filter((g) => !(KNOWN && KNOWN.test(g)));
  else out(`      ${city}: ${grades.length} roads steeper than a ramp's ${CUT.rampGrade * 100} % or ${BRIDGE.hardGrade * 100} % (not judged yet): ${grades.slice(0, 8).join('; ')}`);
  // stub segments: in every city, judged or not
  const stubs = [];
  for (const R of net.roads) for (const f of ['pts', 'dpts', 'gpts']) {
    const P = R[f], i = P ? P.findIndex((p, j) => j && Math.hypot(p[0] - P[j - 1][0], p[1] - P[j - 1][1]) < 0.5) : -1;
    if (i > 0) stubs.push(`${R.r.n || R.st.cls} (${f}) at ${at(P[i])}`);
  }
  const show = (l) => (l.length ? l.slice(0, 4).join('; ') + (l.length > 4 ? ` (+${l.length - 4})` : '') : '');
  out(`${city}: ${B.length} decks`);
  check(`${city}: raised decks with nothing under them`, bad.nothing.length, show(bad.nothing));
  check(`${city}: decks under their clear height over what they cross`, bad.low.length, show(bad.low));
  check(`${city}: trees standing in a deck`, bad.tree.length, show(bad.tree));
  check(`${city}: decks in the air through a building`, bad.building.length, show(bad.building));
  check(`${city}: decks that sag between what they pass over`, bad.sag.length, show(bad.sag));
  check(`${city}: decks steeper than ${steepest * 100} % with no reason`, bad.steep.length, show(bad.steep));
  check(`${city}: streets put on the ground under a deck too low`, bad.flat.length, show(bad.flat));
  check(`${city}: freeways not under a street's deck that crosses them`, bad.over.length, show(bad.over));
  check(`${city}: lowered freeway with no open cutting over it`, bad.shut.length, show(bad.shut));
  check(`${city}: a freeway's own bridge on the ground with a street through it`, bad.grounded.length, show(bad.grounded));
  if (listed.length) out(`      ${city}: listed, the freeway climbing out of its cutting too close to the street to clear it (rule 2.1b): ${listed.join('; ')}`);
  if (net.cut) {
    const over = twins.list.filter((q) => q[0] > TWIN.most);
    check(`${city}: twin decks not level (over ${TWIN.most} m)`, over.length, show(over.map((q) => q[1])));
    out(`      ${city}: ${twins.m / 1000} km of deck beside its twin; ${twins.foot.length * 4} m of it lower, coming down to its foot sooner${spots.length ? ` (over ${TWIN.most} m, not judged: ${spots.map((q) => q[1]).join('; ')})` : ''}; ${twins.list.length * 4} m over ${TWIN.level} m apart${twins.list.length ? `, most ${show(twins.list.map((q) => q[1]))}` : ''}`);
  }
  check(`${city}: piers standing in a carriageway`, bad.pier.length, show(bad.pier));
  check(`${city}: walls or deck barriers standing in a driving line`, bad.wall.length, show(bad.wall));
  { const j = judged; judged = true; check(`${city}: road centre lines with points closer than 0.5 m`, stubs.length, show(stubs)); judged = j; }
  if (PL.piers.length || PL.spans.length) {
    check(`${city}: cutting piers on a driven surface`, bad.pierOn.length, show(bad.pierOn));
    const long = PL.spans.filter((q) => q.long);
    out(`      ${city}: ${PL.piers.length} pier lines under ${PL.spans.length} deck spans over the cutting; longest span with no ground for a pier (over ${PIER.span} m): ${long.map((q) => `${q.name} at ${at(q.at)} ${Math.max(...q.spans).toFixed(0)} m`).join('; ')}`);
  }
  if (RULE_CITIES.has(city)) check(`${city}: ramps steeper than ${CUT.rampGrade * 100} %, roads than ${BRIDGE.hardGrade * 100} %`, bad.grade.length, show(bad.grade));
  out(`      ${city}: ${steep.length} decks steeper than ${BRIDGE.grade * 100} % (over ${BRIDGE.maxGrade * 100} %: with the reason): ${steep.join('; ')}`);
}
console.error(failures ? `\n${failures} bridge check(s) FAILED` : '\nAll bridge checks passed.');
process.exit(failures ? 1 : 0);
