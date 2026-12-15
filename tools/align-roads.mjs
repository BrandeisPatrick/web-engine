// Road centre lines a driver can follow (docs/WORLD_STANDARD.md rule 1.13). OpenStreetMap draws a curve as a few
// straight pieces and the bake's simplification keeps their corners, so a street zigzags and a ramp is a polygon; the
// engine draws the line as given. This pass lays each road's centre line (service ways and decks apart) out again on
// the map data, as road design does: ways are chained into through routes where one goes on as another (two way ends
// meet and nothing else); each corner is spread along the route as an easing curve (curvature rising and falling
// linearly: a clothoid in and out) over at most ALIGN.reach m by class, short enough that the line moves at most
// ALIGN.shift m off the mapped one (ALIGN.wide on motorways and trunk roads); then the line is pulled back exactly onto
// every junction node and way end (the pull easing in and out between them), so crossings, the map's ends and
// map-edits.json's way names (a way's class and its two ends) stay put. Kept as corners: a junction's of ALIGN.hard
// degrees or more, and one whose curve would be tighter than half the road's width + ALIGN.room (its inner edge would
// fold). A route laid nearer a building or a carriageway beside it than the mapped line (tools/fit-roads.mjs's
// measures), or nearer the way across a gore where their pavings overlap (a ramp and the carriageway it leaves or
// joins, running the same way: in a cutting the ramp climbs beside it), or nearer a road at another level that a deck
// runs along over or under, is laid again at a smaller shift, and left as mapped if that is not enough. So is a route
// with a way named in a `mapped` step of the city's edit list (samples/<page>/map-edits.json, read by mappedWays):
// where the easing breaks a gate no rule here foresees. The new line has a vertex every ALIGN.step degrees of turn or
// ALIGN.sag m off the chord, at ALIGN.precision m; junction nodes and way ends keep their mapped values. Run once on a
// map, after tools/fit-roads.mjs (the bake runs it there). tools/map-edits.mjs finds its ways by class and ends, which
// this keeps, so the edits apply after it as before (a "shape" edit's points are drawn as given). `aligned` in
// city.json marks a map it has run on, and a second run leaves it as it is.
//   node tools/align-roads.mjs samples/public/atlanta/map/city.json [more city.json ...]
import fs from 'node:fs';
import { roadStyle } from '../src/world/RoadNetwork.js';
import { ALIGN } from '../src/world/standard.js';
import { roadOverlaps, besideOverlaps } from './fit-roads.mjs';
import { isMain } from './cli.mjs';
import { mapEdits, wayName } from './map-edits.mjs';

const DEG = Math.PI / 180, DS = 0.5, GAP = 0.6; // integration step, the least distance between two new vertices (m)
const key = (p) => `${Math.round(p[0] * 10)},${Math.round(p[1] * 10)}`;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** The class group a route is chained within (its ALIGN.reach). */
export const alignGroup = (c) => (c.endsWith('_link') ? 'link' : c === 'living_street' || c === 'road' ? 'residential' : c === 'busway' ? 'tertiary' : c);
/** The easing's share of a corner's turn at u (the window's place, -1/2 to 1/2): curvature rising, then falling, linearly. */
const ease = (u) => (u <= -0.5 ? 0 : u >= 0.5 ? 1 : u < 0 ? 2 * (u + 0.5) ** 2 : 1 - 2 * (0.5 - u) ** 2);

/**
 * Through routes: the drivable ways chained where exactly two way ends of one class group meet and no other road
 * touches the node. Each { ways: [{ r, fwd, i0 }] (i0: the way's first vertex in the route), pts, pin, g, hw }; pin[i]:
 * a vertex that stays put (a way's end, a junction flag, a node another road shares).
 */
export function routes(roads) {
  const use = new Map(), at = (p) => { const k = key(p); let u = use.get(k); if (!u) use.set(k, (u = { ends: [], n: 0 })); return u; };
  for (const r of roads) r.p.forEach((p, i) => { const u = at(p); u.n++; if (i === 0 || i === r.p.length - 1) u.ends.push(r); });
  // (service ways, driveways, alleys and car-park roads, keep their mapped lines: driven slowly, and easing them
  // would add half again to a map's road vertices; so do decks: the bridge rules solve a deck's heights, barriers and
  // openings from its line, and an eased deck left a drop without a barrier in Chicago)
  const drive = new Set(roads.filter((r) => r.p.length >= 2 && !roadStyle(r).minor && r.c !== 'service' && !r.b)), done = new Set(), out = [];
  const next = (r, p) => {
    const u = use.get(key(p)), q = u.n === 2 && u.ends.length === 2 ? u.ends.find((o) => o !== r) : null;
    return q && drive.has(q) && alignGroup(q.c) === alignGroup(r.c) ? q : null;
  };
  for (const r0 of drive) {
    if (done.has(r0)) continue;
    let r = r0, fwd = true;
    for (const seen = new Set([r0]); ;) { // back to the route's first way
      const p = fwd ? r.p[0] : r.p[r.p.length - 1], q = next(r, p);
      if (!q || seen.has(q)) break;
      seen.add(q); fwd = key(q.p[q.p.length - 1]) === key(p); r = q;
    }
    const R = { ways: [], pts: [], pin: [], g: alignGroup(r.c), hw: 0 };
    for (;;) {
      done.add(r);
      const n = r.p.length, P = fwd ? r.p : [...r.p].reverse(), X = new Set((r.x || []).map((i) => (fwd ? i : n - 1 - i)));
      R.ways.push({ r, fwd, i0: R.pts.length ? R.pts.length - 1 : 0 });
      P.forEach((p, i) => { if (!(i === 0 && R.pts.length)) { R.pts.push(p); R.pin.push(i === 0 || i === n - 1 || X.has(i) || use.get(key(p)).n > 1 ? 1 : 0); } });
      R.hw = Math.max(R.hw, roadStyle(r).hw);
      const end = P[n - 1], q = next(r, end);
      if (!q || done.has(q)) break;
      fwd = key(q.p[0]) === key(end); r = q;
    }
    out.push(R);
  }
  return out;
}

/**
 * Route R's line with its corners eased (the header), the line moved at most `shift` m: { pts, at } (at[i]: old vertex
 * i's index in pts where it is kept), or null when no corner is eased.
 */
export function easeRoute(R, shift) {
  const P = R.pts, n = P.length;
  if (n < 3) return null;
  const s = [0], h = [], th = new Float64Array(n);
  for (let i = 0; i + 1 < n; i++) { const dx = P[i + 1][0] - P[i][0], dz = P[i + 1][1] - P[i][1]; s.push(s[i] + Math.hypot(dx, dz)); h.push(Math.atan2(dz, dx)); }
  for (let i = 1; i + 1 < n; i++) th[i] = wrap(h[i] - h[i - 1]);
  const reach = ALIGN.reach[R.g] || ALIGN.reach.residential, kink = ALIGN.kink * DEG, fold = R.hw + ALIGN.room;
  // stations along the line: every old vertex (at[i]) and DS steps between
  const u = [], seg = [], at = new Int32Array(n);
  for (let i = 0; i + 1 < n; i++) {
    const m = Math.max(1, Math.ceil((s[i + 1] - s[i]) / DS)); at[i] = u.length;
    for (let k = 0; k < m; k++) { u.push(s[i] + ((s[i + 1] - s[i]) * k) / m); seg.push(i); }
  }
  at[n - 1] = u.length; u.push(s[n - 1]); seg.push(n - 2);
  const old = (k) => { const i = seg[k], t = (u[k] - s[i]) / (s[i + 1] - s[i] || 1); return [P[i][0] + (P[i + 1][0] - P[i][0]) * t, P[i][1] + (P[i + 1][1] - P[i][1]) * t]; };
  const q = new Array(u.length), L = new Float64Array(n);
  const hard = []; for (let i = 0; i < n; i++) if (i === 0 || i === n - 1 || (R.pin[i] && Math.abs(th[i]) >= ALIGN.hard * DEG)) hard.push(i);
  for (let j = 0; j + 1 < hard.length; j++) {
    const a = hard[j], b = hard[j + 1], K = [], pins = [a];
    for (let i = a + 1; i < b; i++) { if (Math.abs(th[i]) > kink) K.push(i); if (R.pin[i]) pins.push(i); }
    pins.push(b);
    // each corner's window: as long as the class allows, short enough that the turning inside it moves the line
    // at most `shift` (a window's line cuts in by about its length / 8 times the range of the turning in it)
    const range = (lo, hi) => { let c = 0, mn = 0, mx = 0; for (const i of K) if (s[i] >= lo && s[i] <= hi) { c += th[i]; mn = Math.min(mn, c); mx = Math.max(mx, c); } return mx - mn; };
    for (const i of K) {
      let l = Math.min(reach, 2 * (s[i] - s[a]), 2 * (s[b] - s[i]));
      while (l > 2 * DS && (l / 8) * range(s[i] - l / 2, s[i] + l / 2) > shift) l *= 0.85;
      L[i] = l;
    }
    // integrate the eased heading from a, pull the line onto every pin, then shrink each window that leaves the line
    // more than `shift` off, turns it at a pin or tilts it pulling it on, and again; what still breaks a rule is left
    // as mapped
    for (let it = 0; ; it++) {
      for (const i of K) if (L[i] < 2 * DS || 2 * Math.abs(th[i]) * fold > L[i]) L[i] = 0; // a curve too tight: a corner
      if (it === 12) K.forEach((i) => { L[i] = 0; });
      q[at[a]] = [P[a][0], P[a][1]];
      for (let k = at[a]; k < at[b]; k++) {
        const x = (u[k] + u[k + 1]) / 2;
        let v = h[a];
        for (let i = a + 1; i < b; i++) if (th[i]) v += th[i] * (L[i] ? ease((x - s[i]) / L[i]) : x > s[i] ? 1 : 0);
        q[k + 1] = [q[k][0] + Math.cos(v) * (u[k + 1] - u[k]), q[k][1] + Math.sin(v) * (u[k + 1] - u[k])];
      }
      // (the misses taken before any is pulled; smoothstep weights: no kink at a pin, the tilt checked below)
      const miss = pins.map((i) => [P[i][0] - q[at[i]][0], P[i][1] - q[at[i]][1]]);
      for (let m = 0; m + 1 < pins.length; m++) {
        const k0 = at[pins[m]], k1 = at[pins[m + 1]], [e0, e1] = [miss[m], miss[m + 1]];
        for (let k = k0 + (m ? 1 : 0); k <= k1; k++) {
          const t = (u[k] - u[k0]) / (u[k1] - u[k0] || 1), w = t * t * (3 - 2 * t);
          q[k] = [q[k][0] + e0[0] + (e1[0] - e0[0]) * w, q[k][1] + e0[1] + (e1[1] - e0[1]) * w];
        }
      }
      if (!K.some((i) => L[i])) break;
      const bad = [];
      for (let k = at[a]; k <= at[b]; k++) { const o = old(k); if (Math.hypot(q[k][0] - o[0], q[k][1] - o[1]) > shift + 0.02) bad.push(u[k]); }
      for (const i of pins.slice(1, -1)) {
        const k = at[i], g0 = Math.atan2(q[k][1] - q[k - 1][1], q[k][0] - q[k - 1][0]), g1 = Math.atan2(q[k + 1][1] - q[k][1], q[k + 1][0] - q[k][0]);
        if (Math.abs(wrap(g1 - g0)) > (L[i] ? 0 : Math.abs(th[i])) + ALIGN.step * DEG) bad.push(s[i]);
      }
      for (let m = 0; m + 1 < pins.length; m++) { // the pull tilts the line at most ALIGN.step between two pins
        const a0 = pins[m], b0 = pins[m + 1], e = Math.hypot(miss[m + 1][0] - miss[m][0], miss[m + 1][1] - miss[m][1]);
        if (1.5 * e > ALIGN.step * DEG * (s[b0] - s[a0])) bad.push(s[a0], s[b0]);
      }
      if (!bad.length) break;
      for (const i of K) if (L[i] && bad.some((x) => Math.abs(x - s[i]) <= L[i] / 2 + DS)) L[i] *= 0.7;
    }
  }
  if (!L.some((l) => l > 0)) return null;
  // the new vertices: every pin as mapped, a corner kept as it was, and one wherever the line has turned ALIGN.step
  // since the last or bowed ALIGN.sag off its chord (none within GAP of another)
  const vert = new Map(); for (let i = 0; i < n; i++) vert.set(at[i], i);
  const fixed = (i) => i !== undefined && (R.pin[i] || (!L[i] && Math.abs(th[i]) > kink));
  const f = 1 / ALIGN.precision, r = (v) => Math.round(v * f) / f, dir = (k) => Math.atan2(q[k + 1][1] - q[k][1], q[k + 1][0] - q[k][0]);
  const pts = [P[0]], idx = [0], keep = new Int32Array(n).fill(-1); keep[0] = 0;
  let e = 0, he = dir(0), rng = 0;
  const put = (k) => { const i = vert.get(k); pts.push(fixed(i) ? (R.pin[i] ? P[i] : [r(q[k][0]), r(q[k][1])]) : [r(q[k][0]), r(q[k][1])]); idx.push(k); if (fixed(i)) keep[i] = pts.length - 1; e = k; he = k < u.length - 1 ? dir(k) : 0; rng = 0; };
  for (let k = 1; k < u.length; k++) {
    const i = vert.get(k);
    if (fixed(i) || k === u.length - 1) {
      if (pts.length > 1 && !fixed(vert.get(idx[idx.length - 1])) && u[k] - u[idx[idx.length - 1]] < GAP) { pts.pop(); idx.pop(); }
      put(k); continue;
    }
    rng = Math.max(rng, Math.abs(wrap(dir(k) - he)));
    if ((rng > ALIGN.step * DEG || ((u[k + 1] - u[e]) * rng) / 8 > ALIGN.sag) && u[k] - u[e] >= GAP) put(k);
  }
  return { pts, at: keep };
}

/** The point of polyline P nearest q: [distance, x, z, the cosine of its segment's direction with u's]. */
function nearest(P, q, u = [1, 0]) {
  let best = [Infinity, 0, 0, 0];
  for (let i = 0; i + 1 < P.length; i++) {
    const [ax, az] = P[i], dx = P[i + 1][0] - ax, dz = P[i + 1][1] - az, l = Math.hypot(dx, dz) || 1;
    const t = Math.max(0, Math.min(1, ((q[0] - ax) * dx + (q[1] - az) * dz) / (l * l))), x = ax + dx * t, z = az + dz * t;
    const d = Math.hypot(x - q[0], z - q[1]);
    if (d < best[0]) best = [d, x, z, (dx * u[0] + dz * u[1]) / l];
  }
  return best;
}

/** Per road the metres its paved width reaches into a building or into a freeway carriageway beside it (fit-roads). */
function crowding(city) {
  const m = new Map(), up = (r, v) => m.set(r, Math.max(m.get(r) || 0, v));
  for (const o of roadOverlaps(city)) up(o.r, o.over);
  for (const o of besideOverlaps(city)) { up(o.r, o.over); up(o.o, o.over); }
  return m;
}

/**
 * Ways whose pavings lie side by side where besideOverlaps does not look, [A, B, their half widths' sum, stacked]: a
 * ramp and the carriageway it leaves or joins (each freeway way, a one-way carriageway or a ramp, with every drivable
 * way at its level it shares a node with: besideOverlaps leaves out ways that share a node), and a deck with every
 * drivable way at another level its paving could reach over or under (stacked).
 */
function sideBySide(roads) {
  const at = new Map(), out = [], drive = roads.filter((r) => r.p.length >= 2 && !roadStyle(r).minor), level = (r) => `${!!r.b} ${r.ly || 0}`;
  for (const r of drive) for (const p of r.p) { const k = key(p); (at.get(k) || at.set(k, new Set()).get(k)).add(r); }
  for (const A of drive) {
    if (!/^(motorway|trunk)/.test(A.c) || !(A.o || A.c.endsWith('_link'))) continue;
    const seen = new Set([A]);
    for (const p of A.p) for (const B of at.get(key(p))) {
      if (seen.has(B) || level(A) !== level(B)) continue;
      seen.add(B); out.push([A, B, roadStyle(A).hw + roadStyle(B).hw, false]);
    }
  }
  const box = new Map(drive.map((r) => [r, r.p.reduce((b, [x, z]) => [Math.min(b[0], x), Math.min(b[1], z), Math.max(b[2], x), Math.max(b[3], z)], [Infinity, Infinity, -Infinity, -Infinity])]));
  for (const A of drive) {
    if (!A.b) continue;
    const a = box.get(A);
    for (const B of drive) {
      const b = box.get(B), hw = roadStyle(A).hw + roadStyle(B).hw;
      if (B === A || level(B) === level(A) || b[0] > a[2] + hw || b[2] < a[0] - hw || b[1] > a[3] + hw || b[3] < a[1] - hw) continue;
      out.push([A, B, hw, true]);
    }
  }
  return out;
}

/**
 * Per way of the side-by-side pairs, the most (m) the two lines came nearer each other than the mapped ones, where
 * their pavings overlap running side by side (every 2 m of A's mapped line within 20 degrees of B's way, the same
 * way for a gore, either way for a deck, from 1 m off it: a gore's ways start on one node; a street crossing A at a
 * junction, or the other carriageway where a divided road splits, is not a gore).
 */
function nearer(pairs, was) {
  const m = new Map(), up = (r, v) => m.set(r, Math.max(m.get(r) || 0, v));
  for (const [A, B, hw, stacked] of pairs) {
    const a0 = was.get(A).p, b0 = was.get(B).p;
    if (A.p === a0 && B.p === b0) continue;
    for (let i = 0; i + 1 < a0.length; i++) {
      const [ax, az] = a0[i], dx = a0[i + 1][0] - ax, dz = a0[i + 1][1] - az, L = Math.hypot(dx, dz);
      for (let s = 0; s < L; s += 2) {
        const q = [ax + (dx * s) / L, az + (dz * s) / L], [d0, , , c] = nearest(b0, q, [dx / L, dz / L]);
        if (d0 >= hw || d0 < 1 || (stacked ? Math.abs(c) : c) < 0.94) continue;
        const [, x, z] = nearest(A.p, q), v = d0 - nearest(B.p, [x, z])[0];
        if (v > 0) { up(A, v); up(B, v); }
      }
    }
  }
  return m;
}

/** The ways the edit list of the city whose city.json is `file` keeps on their mapped lines (its "mapped" steps). */
export const mappedWays = (file) => mapEdits(file).flatMap((e) => e.steps.filter((s) => s[0] === 'mapped').flatMap((s) => s.slice(1)));

/**
 * Lay city's road centre lines out again (the header), in place; a route with a way in `fixed` (a Set: the roads an
 * aligned map had before an area was added to it) or named in `keep` (mappedWays) keeps its line. -> { routes, eased, ways, km, vertices: [before,
 * after], kept: routes left as mapped because the eased line came nearer a building, a carriageway beside it or the
 * way across its gore, shift: the largest move (m) } or null when the map is aligned already.
 */
export function alignRoads(city, fixed = null, keep = []) {
  if (city.aligned && !fixed) return null;
  const hold = new Set([...(fixed || []), ...city.roads.filter((r) => keep.includes(wayName(r)))]);
  const R = routes(city.roads).filter((T) => !T.ways.some(({ r }) => hold.has(r))), was = new Map(city.roads.map((r) => [r, { p: r.p, x: r.x }])), before = crowding(city), pairs = sideBySide(city.roads);
  const verts = () => city.roads.reduce((a, r) => a + r.p.length, 0), v0 = verts();
  const lay = (T, shift) => {
    for (const { r } of T.ways) { r.p = was.get(r).p; if (was.get(r).x) r.x = was.get(r).x; else delete r.x; }
    const E = shift > 0 ? easeRoute(T, shift) : null;
    if (!E) return false;
    for (const { r, fwd, i0 } of T.ways) {
      const n = was.get(r).p.length, a = E.at[i0], b = E.at[i0 + n - 1], p = E.pts.slice(a, b + 1);
      r.p = fwd ? p : p.reverse();
      if (r.x) r.x = r.x.map((j) => (fwd ? E.at[i0 + j] - a : b - E.at[i0 + n - 1 - j])).sort((x, y) => x - y);
    }
    return true;
  };
  const shift = new Map(R.map((T) => [T, /^(motorway|trunk)$/.test(T.g) ? ALIGN.wide : ALIGN.shift]));
  let todo = R, kept = 0; // (shifts step down wide, shift, shift / 2, none: four rounds at most)
  while (todo.length) {
    for (const T of todo) lay(T, shift.get(T));
    const after = crowding(city), near = nearer(pairs, was), worse = (r) => (after.get(r) || 0) > (before.get(r) || 0) + 0.05 || (near.get(r) || 0) > 0.05;
    todo = R.filter((T) => shift.get(T) > 0 && T.ways.some(({ r }) => worse(r)));
    for (const T of todo) { const v = shift.get(T); shift.set(T, v > ALIGN.shift ? ALIGN.shift : v >= ALIGN.shift ? ALIGN.shift / 2 : 0); if (!shift.get(T)) kept++; }
  }
  let eased = 0, ways = 0, km = 0, most = 0;
  for (const T of R) {
    const moved = T.ways.filter(({ r }) => r.p !== was.get(r).p);
    if (!moved.length) continue;
    eased++; ways += moved.length;
    for (const { r } of moved) {
      const o = was.get(r).p;
      for (let i = 1; i < r.p.length; i++) km += Math.hypot(r.p[i][0] - r.p[i - 1][0], r.p[i][1] - r.p[i - 1][1]) / 1000;
      for (const p of r.p) most = Math.max(most, nearest(o, p)[0]);
    }
  }
  city.aligned = 1;
  return { routes: R.length, eased, ways, km: +km.toFixed(1), vertices: [v0, verts()], kept, shift: +most.toFixed(2) };
}

if (isMain(import.meta.url)) {
  for (const file of process.argv.slice(2)) {
    const city = JSON.parse(fs.readFileSync(file, 'utf8')), size = fs.statSync(file).size, n = alignRoads(city, null, mappedWays(file));
    if (!n) { console.log(`${file}: aligned already, left as it is`); continue; }
    const json = JSON.stringify(city);
    fs.writeFileSync(file, json);
    console.log(`${file}: ${n.eased} of ${n.routes} routes eased (${n.ways} ways, ${n.km} km), ${n.kept} left as mapped beside a building or carriageway; vertices ${n.vertices[0]} -> ${n.vertices[1]}; the line moved at most ${n.shift} m; ${(size / 1024).toFixed(0)} -> ${(json.length / 1024).toFixed(0)} KB`);
  }
}
