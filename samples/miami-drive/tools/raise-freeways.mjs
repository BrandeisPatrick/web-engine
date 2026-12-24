// Miami's freeways on the mainland run above the streets nearly everywhere: on viaducts, and between them on walled
// banks the map draws as plain ground road. The map tags only the spans over a street `bridge`, some of them ending 10 m
// past it, and a deck cannot come down from 6.7 m in 10 m (docs/WORLD_STANDARD.md 2.1b, 2.4). This step tags the ground
// pieces between and beside those spans as bridge too. The engine then finds one height for the whole run: a deck lies on
// the ground where nothing passes under it, climbs at the standard's grade before a crossing and stays up between two
// that are close together. A ramp's last metres before a street stay ground road (the junction is the street's), as far
// as the two pavings lie on each other. Two decks side by side may lie at two heights, each with a barrier on its edge:
// their shoulders give way until there is room for both (GAP), never a lane; two carriageways facing each other that
// still lie too close move apart, each by half (SHIFT at most). Four things go first:
//   - an express lane (a carriageway mapped apart that runs along another the same way with only posts between) is not
//     built: the two would be two decks on each other's paving, and the main lanes beside it carry the traffic,
//   - a ramp mapped on the ground that passes under a freeway's bridge on the map's first layer stays on the ground up to
//     UNDER m past it (a higher one clears it as a deck),
//   - a carriageway has two lanes at least and LANES at most: the map's 5 to 7 on I-95 count the lanes of the ramps beside it, which the
//     engine lays itself (RoadMerges.js),
//   - what the first leaves with nothing to go on to (a slip road into the express lanes) is left out too.
// The metro (Metrorail, Metromover) runs on a guideway of its own the game does not build yet: its few pieces mapped on
// the ground, stubs between two bridges, go out with it, or every freeway over one would climb to clear a train.
// Run after the bake or `--add`, before tools/map-edits.mjs (its edits name the ways as this step leaves them; `gr` marks a
// way it leaves on the ground).
// Run it again with --after-edits once the edits are in: it reads which ends are on the ground anew, leaves out what the
// edits left dangling and takes its `gr` marks off.
//   node samples/miami-drive/tools/raise-freeways.mjs samples/public/miami/map/city.json [--west-of=-4300] [--after-edits]
import fs from 'node:fs';
import { isMain } from '../../../tools/cli.mjs';
import { besideOverlaps, lanesWidth } from '../../../tools/fit-roads.mjs';
import { roadStyle } from '../../../src/world/RoadNetwork.js';

const FREE = /^motorway/, LINK = /^motorway_link$/, FOOT = [30, 90], WALK = /^(footway|path|cycleway|steps|pedestrian|corridor)$/;
const METRO = /^(subway|light_rail|monorail)$/;
const LANES = 4, SHIFT = 3, UNDER = 25, CLIMB = 130; // m (CLIMB: 8 m at 6 %)
const GAP = 1.8; // m between two decks' paved widths: a barrier 0.45 m wide on each, its collider a staircase on a slant
const LAYER = 1.34; // the layer of every freeway deck on the map's first: 8.7 m over land, clear of a train (8.6): no hump where one passes under
const EASE = 26; // m: how far a deck's change of grade is rounded (RoadNetwork easeChains reads `ease`)
const pk = (p) => `${Math.round(p[0] * 10)},${Math.round(p[1] * 10)}`;
const len = (P) => P.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - P[i][0], p[1] - P[i][1]), 0);

/** Way r cut d metres from its start (end = 0) or its end (1): [the part before the cut, the part after]. */
function cut(r, end, d) {
  const at = end ? len(r.p) - d : d;
  let s = 0, i = 0, l = 0;
  for (; i + 2 < r.p.length; i++) { l = Math.hypot(r.p[i + 1][0] - r.p[i][0], r.p[i + 1][1] - r.p[i][1]); if (s + l > at) break; s += l; }
  l = Math.hypot(r.p[i + 1][0] - r.p[i][0], r.p[i + 1][1] - r.p[i][1]);
  const t = (at - s) / l, q = [r.p[i][0] + (r.p[i + 1][0] - r.p[i][0]) * t, r.p[i][1] + (r.p[i + 1][1] - r.p[i][1]) * t].map((v) => Math.round(v * 10) / 10);
  const near = (p) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1.5;
  const A = r.p.slice(0, i + 1).filter((p, j) => j === 0 || !near(p)), B = r.p.slice(i + 1).filter((p, j, a) => j === a.length - 1 || !near(p));
  const keep = (P) => { const x = P.map((p, j) => [p, j]).filter(([p]) => (r.x || []).some((k) => r.p[k] === p)).map(([, j]) => j); return x.length ? { x } : {}; };
  const { x, ...o } = r; void x;
  const a = [...A, q], b = [[...q], ...B];
  return [{ ...o, p: a, ...keep(a) }, { ...o, p: b, ...keep(b) }];
}

/** How far from its end a ramp's paving lies on (or within 1 m of) the paving of a street it meets there (m, 30 to 90). */
function footOf(r, end, streets) {
  const P = end ? [...r.p].reverse() : r.p, hw = roadStyle(r).hw + 1, on = streets.get(pk(P[0])) || [], L = len(P);
  const all = new Set(on); for (const q of on) for (const p of [q.p[0], q.p.at(-1)]) for (const m of streets.get(pk(p)) || []) all.add(m); // (the street goes on as another way)
  let last = 0, s = 0;
  for (let i = 0; i + 1 < P.length; i++) {
    const l = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]);
    for (let u = 0; u < l; u += 2) {
      const x = P[i][0] + (P[i + 1][0] - P[i][0]) * u / l, z = P[i][1] + (P[i + 1][1] - P[i][1]) * u / l;
      for (const q of all) { const w = roadStyle(q).hw + hw; for (let k = 0; k + 1 < q.p.length; k++) if (segDist(x, z, q.p[k], q.p[k + 1]) < w) { last = Math.max(last, s + u); break; } }
    }
    s += l;
  }
  return Math.min(Math.max(FOOT[0], last + 2), FOOT[1], L);
}
const segDist = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z); };

const near2 = (x, z, P) => { let b = { d: Infinity }; for (let k = 0; k + 1 < P.length; k++) { const [a, c] = [P[k], P[k + 1]], dx = c[0] - a[0], dz = c[1] - a[1], l = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l)), qx = a[0] + dx * t, qz = a[1] + dz * t, d = Math.hypot(qx - x, qz - z); if (d < b.d) { const L = Math.sqrt(l); b = { d, x: qx, z: qz, ux: dx / L, uz: dz / L, end: (k === 0 && t === 0) || (k + 2 === P.length && t === 1) }; } } return b; };
const boxOf = (P) => P.reduce((b, [x, z]) => [Math.min(b[0], x), Math.min(b[1], z), Math.max(b[2], x), Math.max(b[3], z)], [Infinity, Infinity, -Infinity, -Infinity]);
const apart = (a, b, d) => b[0] > a[2] + d || b[2] < a[0] - d || b[1] > a[3] + d || b[3] < a[1] - d;

/** Drop the express lanes, then every freeway way that ends or starts in nothing because of it -> how many. */
function dropExpress(d, west) {
  const main = d.roads.filter((r) => r.c === 'motorway' && r.o && r.p[0][0] < west).map((r) => ({ r, bb: boxOf(r.p), hw: roadStyle(r).hw, L: len(r.p) })), out = new Set();
  for (const A of main) {
    let on = 0, n = 0;
    for (let i = 0; i + 1 < A.r.p.length; i++) {
      const [a, b] = [A.r.p[i], A.r.p[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
      for (let u = 2; u < l; u += 6) {
        const x = a[0] + ux * u, z = a[1] + uz * u; n++;
        if (main.some((B) => B !== A && roadStyle(B.r).lanes > roadStyle(A.r).lanes && !out.has(B.r) && !apart(A.bb, B.bb, 12) && (() => { const q = near2(x, z, B.r.p); return !q.end && q.d < A.hw + B.hw + 1.5 && q.ux * ux + q.uz * uz > 0.95; })())) on++;
      }
    }
    if (n && on / n > 0.6 && A.L > 20) out.add(A.r);
  }
  const at = new Map(), was = new Map(), count = (M, r, v) => { for (const p of [r.p[0], r.p.at(-1)]) M.set(pk(p), (M.get(pk(p)) || 0) + v); };
  const ends = d.roads.filter((r) => !WALK.test(r.c));
  for (const r of ends) { for (const p of r.p) was.set(pk(p), (was.get(pk(p)) || 0) + 1); }
  for (const [k, v] of was) at.set(k, v);
  const go = [...out]; void count;
  while (go.length) {
    const r = go.pop();
    for (const p of r.p) at.set(pk(p), at.get(pk(p)) - 1);
    for (const e of [r.p[0], r.p.at(-1)]) if (at.get(pk(e)) === 1) { // one way left there: it now ends in nothing
      const q = ends.find((w) => !out.has(w) && FREE.test(w.c) && (pk(w.p[0]) === pk(e) || pk(w.p.at(-1)) === pk(e)));
      if (q) { out.add(q); go.push(q); }
    }
  }
  d.roads = d.roads.filter((r) => !out.has(r));
  return out.size;
}

/** The stretch [s0, s1] of ground way r that passes under bridges `over` (m along it, UNDER past them), or null. */
function passes(r, over) {
  let s = 0, lo = Infinity, hi = -Infinity;
  const own = new Set(r.p.map(pk)), bb = boxOf(r.p), B = over.filter((q) => !apart(bb, q.bb, 1) && !q.r.p.some((p) => own.has(pk(p))));
  for (let i = 0; i + 1 < r.p.length; i++) {
    const [a, b] = [r.p[i], r.p[i + 1]], rx = b[0] - a[0], rz = b[1] - a[1], l = Math.hypot(rx, rz);
    for (const q of B) for (let j = 0; j + 1 < q.r.p.length; j++) {
      const [c, e] = [q.r.p[j], q.r.p[j + 1]], sx = e[0] - c[0], sz = e[1] - c[1], den = rx * sz - rz * sx;
      if (Math.abs(den) < 1e-9) continue;
      const t = ((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / den, u = ((c[0] - a[0]) * rz - (c[1] - a[1]) * rx) / den;
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1) { lo = Math.min(lo, s + t * l); hi = Math.max(hi, s + t * l); }
    }
    s += l;
  }
  return hi >= lo ? [lo - UNDER, hi + UNDER] : null;
}

/** Move the freeways' decks that face each other apart until GAP lies between their pavings, SHIFT m at most -> the farthest move. */
function spread(d, west) {
  const W = d.roads.filter((r) => r.b && FREE.test(r.c) && r.p[0][0] < west).map((r) => ({ r, hw: roadStyle(r).hw })), set = new Set(W.map((w) => w.r)), node = new Map();
  for (const r of d.roads) for (const p of r.p) { const k = pk(p); if (!node.has(k)) node.set(k, { x: p[0], z: p[1], x0: p[0], z0: p[1], at: [], fast: true }); const n = node.get(k); n.at.push(p); if (!set.has(r)) n.fast = false; }
  for (const w of W) w.n = w.r.p.map((p) => node.get(pk(p)));
  let far = 0;
  for (let it = 0; it < 6; it++) {
    const box = new Map(W.map((w) => [w, boxOf(w.n.map((n) => [n.x, n.z]))])), push = new Map();
    for (const A of W) if (!A.r.c.endsWith('_link')) for (const B of W) {
      if (A === B || B.r.c.endsWith('_link') || apart(box.get(A), box.get(B), 30) || A.n.some((n) => B.n.includes(n))) continue;
      const P = B.n.map((n) => [n.x, n.z]);
      A.n.forEach((n, i) => {
        const q = near2(n.x, n.z, P), a = A.n[Math.max(0, i - 1)], b = A.n[Math.min(A.n.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, lack = A.hw + B.hw + GAP - q.d;
        if (q.end || lack < 0.05 || q.d < 1 || ((b.x - a.x) * q.ux + (b.z - a.z) * q.uz) / l > -0.9) return;
        const g = push.get(n), k = [(n.x - q.x) / q.d * lack / 2, (n.z - q.z) / q.d * lack / 2, lack];
        if (!g || g[2] < lack) push.set(n, k);
      });
    }
    for (const [n, [x, z]] of push) if (n.fast) {
      n.x += x; n.z += z;
      const m = Math.hypot(n.x - n.x0, n.z - n.z0); if (m > SHIFT) { n.x = n.x0 + (n.x - n.x0) * SHIFT / m; n.z = n.z0 + (n.z - n.z0) * SHIFT / m; }
      far = Math.max(far, Math.hypot(n.x - n.x0, n.z - n.z0));
    }
  }
  for (const n of node.values()) if (n.x !== n.x0 || n.z !== n.z0) for (const p of n.at) { p[0] = Math.round(n.x * 10) / 10; p[1] = Math.round(n.z * 10) / 10; }
  return Math.round(far * 10) / 10;
}

/** A carriageway that goes on as another gains or loses one lane there, not two or three (a taper no deck's edge holds) -> any changed. */
function stepLanes(d, west) {
  let any = false;
  const all = d.roads.filter((r) => FREE.test(r.c) && r.p[0][0] < west), into = new Map(), out = new Map();
  for (const r of all) { if (LINK.test(r.c) && r.l > 2) { r.l = 2; delete r.w; any = true; } into.set(pk(r.p.at(-1)), [...(into.get(pk(r.p.at(-1))) || []), r]); out.set(pk(r.p[0]), [...(out.get(pk(r.p[0])) || []), r]); }
  // (a piece too short for a taper has the lanes of what it joins)
  for (const r of all) {
    const a = into.get(pk(r.p[0])) || [], b = out.get(pk(r.p.at(-1))) || [];
    if (r.c !== 'motorway' || len(r.p) > 60 || !a.length || !b.length) continue;
    const l = Math.max(...[...a, ...b].filter((q) => q.c === 'motorway').map((q) => q.l || 2), 2);
    if ((r.l || 2) > l) { r.l = l; delete r.w; any = true; }
  }
  for (let k = 0; k < 6; k++) {
    let more = false;
    const M = d.roads.filter((r) => r.c === 'motorway' && r.o && r.p[0][0] < west), from = new Map(M.map((r) => [pk(r.p[0]), r]));
    for (const a of M) {
      const b = from.get(pk(a.p.at(-1))); if (!b) continue;
      const [lo, hi] = (a.l || 2) < (b.l || 2) ? [a, b] : [b, a];
      if ((hi.l || 2) - (lo.l || 2) > 1) { hi.l = (lo.l || 2) + 1; delete hi.w; more = any = true; }
    }
    if (!more) break;
  }
  return any;
}

/** Room for two barriers between decks side by side, out of their shoulders -> how many gave way. */
function shoulders(d, west) {
  let n = 0;
  const decks = d.roads.filter((r) => r.b && FREE.test(r.c) && r.p[0][0] < west), wide = new Map(decks.map((r) => [{ ...r, ly: 1, w: 2 * roadStyle(r).hw + GAP }, r]));
  for (const { r: q, over } of besideOverlaps({ roads: [...wide.keys()] })) {
    const r = wide.get(q), w = 2 * roadStyle(r).hw, to = Math.max(lanesWidth(r), Math.floor((w - over) * 10) / 10);
    if (to < w - 0.05) { r.w = to; n++; }
  }
  return n;
}

/** Which ends of the freeways' decks are on the ground, and how far their grades are rounded, their layer: read again after the edits. */
function ends(d, west) {
  // a ramp left with an end on no road (an edit took what it led to) goes, unless that end is at the map's edge
  const edge = (p) => (d.charted || []).some((R) => R.some((a, i) => segDist(p[0], p[1], a, R[(i + 1) % R.length]) < 3));
  for (let more = true; more;) {
    const at = new Map(); for (const r of d.roads) if (!WALK.test(r.c)) for (const p of r.p) at.set(pk(p), (at.get(pk(p)) || 0) + 1);
    const n = d.roads.length;
    d.roads = d.roads.filter((r) => !(LINK.test(r.c) && r.p[0][0] < west && [r.p[0], r.p.at(-1)].some((p) => at.get(pk(p)) < 2 && !edge(p))));
    more = d.roads.length < n;
  }
  // an end is on the ground (`g`) where a way that is no bridge meets it
  const ground = new Set();
  for (const r of d.roads) if (!r.b && !WALK.test(r.c)) for (const p of r.p) ground.add(pk(p));
  for (const r of d.roads) if (r.b && FREE.test(r.c) && Math.min(r.p[0][0], r.p.at(-1)[0]) < west) r.g = [+ground.has(pk(r.p[0])), +ground.has(pk(r.p.at(-1)))];
  for (const r of d.roads) if (r.b && FREE.test(r.c) && Math.min(r.p[0][0], r.p.at(-1)[0]) < west) { r.ease = EASE; if ((r.ly || 1) === 1) r.ly = LAYER; const w = 2 * roadStyle({ ...r, w: undefined }).hw; if (r.w > w) delete r.w; } // (w: an edit took lanes off it)
}

/** Tag the freeways' ground pieces west of `west` (bake frame) as bridges, in place -> { tagged, cut }. */
export function raiseFreeways(d, { west = -4300, after = false } = {}) {
  const n = { tagged: 0, cut: 0, narrowed: 0, under: 0, express: 0, moved: 0, lanes: 0 }, street = new Map();
  for (const r of d.roads) if (!FREE.test(r.c) && !WALK.test(r.c)) for (const p of r.p) (street.get(pk(p)) || street.set(pk(p), []).get(pk(p))).push(r);
  for (const r of d.roads) if (WALK.test(r.c) && r.p[0][0] < west) { // (two points of a footpath closer than 0.5 m: one)
    const P = r.p.filter((p, i) => i === 0 || i === r.p.length - 1 || (Math.hypot(p[0] - r.p[i - 1][0], p[1] - r.p[i - 1][1]) >= 0.6 && Math.hypot(p[0] - r.p.at(-1)[0], p[1] - r.p.at(-1)[1]) >= 0.6));
    if (P.length < r.p.length && P.length > 1) { if (r.x) { r.x = r.x.map((k) => P.indexOf(r.p[k])).filter((k) => k >= 0); if (!r.x.length) delete r.x; } r.p = P; }
  }
  d.rail = (d.rail || []).filter((r) => !METRO.test(r.k));
  if (after) { ends(d, west); for (const r of d.roads) delete r.gr; return n; }
  n.express = dropExpress(d, west);
  for (const r of d.roads) if (r.c === 'motorway' && r.p[0][0] < west && !((r.l || 2) <= LANES && r.l !== 1)) { r.l = r.l === 1 ? 2 : LANES; delete r.w; }
  stepLanes(d, west);
  const out = [], over = d.roads.filter((r) => r.b && FREE.test(r.c) && !(r.ly > LAYER)).map((r) => ({ r, bb: boxOf(r.p) }));
  for (let r of d.roads) {
    if (LINK.test(r.c) && !r.b && !r.gr && r.p[0][0] < west) {
      const u = passes(r, over);
      if (u) { // ground under the bridge; the rest a deck where it is long enough to climb and goes on to a freeway
        const L = len(r.p), e0 = street.has(pk(r.p[0])), e1 = street.has(pk(r.p.at(-1)));
        n.under++;
        if (!e0 && u[0] > CLIMB) { const [a, b] = cut(r, 0, u[0]); out.push({ ...a, b: 1, ly: 1 }); n.tagged++; r = b; }
        if (!e1 && L - u[1] > CLIMB) { const [a, b] = cut(r, 1, L - u[1]); out.push({ ...b, b: 1, ly: 1 }); n.tagged++; r = a; }
        out.push({ ...r, gr: 1 });
        continue;
      }
    }
    if (r.gr || !FREE.test(r.c) || r.b || !(r.p[0][0] < west && r.p.at(-1)[0] < west)) { out.push(r); continue; }
    const ends = [0, 1].map((e) => street.has(pk(e ? r.p.at(-1) : r.p[0]))), L = len(r.p), foot = ends.map((on, e) => (on ? footOf(r, e, street) : 0));
    if (L < foot[0] + foot[1] + 12 * (ends[0] || ends[1])) { out.push({ ...r, gr: 1 }); continue; } // a short slip road: ground
    if (ends[0]) { const [a, b] = cut(r, 0, foot[0]); out.push({ ...a, gr: 1 }); r = b; n.cut++; }
    if (ends[1]) { const [a, b] = cut(r, 1, foot[1]); out.push({ ...b, gr: 1 }); r = a; n.cut++; }
    r.b = 1; r.ly = 1; out.push(r); n.tagged++;
  }
  d.roads = out;
  ends(d, west);
  n.narrowed += shoulders(d, west);
  n.moved = spread(d, west);
  // two that still lie on each other: the wider one gives up a lane
  for (let k = 0; k < 6; k++) {
    const W = new Map(d.roads.filter((r) => r.b && r.c === 'motorway' && r.p[0][0] < west).map((r) => [{ ...r, ly: 1, w: 2 * roadStyle(r).hw + 0.9 }, r])), done = new Set();
    for (const { r: q, o, over } of besideOverlaps({ roads: [...W.keys()] })) {
      const [a, b] = [W.get(q), W.get(o)], r = (b.l || 2) > (a.l || 2) ? b : a;
      if (over < 0.2 || done.has(r) || done.has(a) || done.has(b) || (r.l || 2) < 3) continue;
      r.l--; r.w = lanesWidth({ ...r, w: undefined }); done.add(r); n.lanes++;
    }
    if (!stepLanes(d, west) && !done.size) break;
    shoulders(d, west);
  }
  return n;
}

if (isMain(import.meta.url)) {
  const file = process.argv[2], west = process.argv.find((a) => a.startsWith('--west-of='));
  const d = JSON.parse(fs.readFileSync(file, 'utf8')), n = raiseFreeways(d, { ...(west && { west: +west.slice(10) }), after: process.argv.includes('--after-edits') });
  fs.writeFileSync(file, JSON.stringify(d));
  console.log(`${file}: ${n.express} express lanes and their slip roads left out, ${n.under} ways kept on the ground under a bridge, ${n.tagged} freeway pieces tagged bridge, ${n.cut} ramps' last metres left on the ground, ${n.narrowed} decks narrowed beside another, the farthest moved ${n.moved} m, ${n.lanes} a lane narrower`);
}
