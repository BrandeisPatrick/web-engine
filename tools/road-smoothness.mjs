// Road smoothness (docs/WORLD_STANDARD.md rule 1.12): walks both wheel tracks of every lane of every drivable road
// (ground and deck) every 0.5 m and reads the surface a wheel sits on (MapWorld.getGroundHeight as the car's physics
// asks it, with the top of any low collider under the wheel) and the surface drawn there (the road mesh). Reports per
// city the steps and grade changes a car feels and where the wheels read a height other than the one drawn; and, seen
// from above (rule 1.13), the bends sharper than ALIGN.bend degrees in a metre per km by class and the notches where
// one road goes on as another (bends()).
//   node --import ./test/helpers/dom-shim.mjs tools/road-smoothness.mjs <city.json>... [--prepare=<module>:<export>]
//     [--roads=<module>:<export>] [--list=N]
// --roads: the game's road options (e.g. samples/chicago-drive/dress.js:CHI_ROADS); test/road-smoothness.mjs runs the
// four cities with theirs.

import { samplePolyline } from '../src/world/RoadNetwork.js';
import { ALIGN } from '../src/world/standard.js';
import { alignGroup } from './align-roads.mjs';
import { roadGeometry } from './road-overlaps.mjs';
import { hills } from './checks/hills.mjs';

/** Sample spacing along a lane (m), a car's length for the grade change (m), the deck step the physics uses (m), half the track (m). */
export const SMOOTH = { ds: 0.5, car: 4.5, deckStep: 0.35, track: 0.85 };

/** Road mesh height lookup: (x, z, near) -> the height of the road triangle over (x, z) closest to `near`, or null. */
function meshHeights(world) {
  const g = roadGeometry(world);
  if (!g) return () => null;
  const P = g.attributes.position.array, idx = g.index ? g.index.array : Uint32Array.from({ length: P.length / 3 }, (_, i) => i);
  const C = 8, cells = new Map();
  for (let t = 0; t < idx.length / 3; t++) {
    const a = idx[3 * t], b = idx[3 * t + 1], c = idx[3 * t + 2];
    const x0 = Math.min(P[3 * a], P[3 * b], P[3 * c]), x1 = Math.max(P[3 * a], P[3 * b], P[3 * c]);
    const z0 = Math.min(P[3 * a + 2], P[3 * b + 2], P[3 * c + 2]), z1 = Math.max(P[3 * a + 2], P[3 * b + 2], P[3 * c + 2]);
    if (!(x1 - x0 < 400 && z1 - z0 < 400)) continue;
    for (let i = Math.floor(x0 / C); i <= Math.floor(x1 / C); i++) for (let k = Math.floor(z0 / C); k <= Math.floor(z1 / C); k++) {
      const key = i * 100003 + k; const l = cells.get(key); if (l) l.push(t); else cells.set(key, [t]);
    }
  }
  return (x, z, near) => {
    const l = cells.get(Math.floor(x / C) * 100003 + Math.floor(z / C));
    if (!l) return null;
    let best = null;
    for (const t of l) {
      const a = idx[3 * t], b = idx[3 * t + 1], c = idx[3 * t + 2];
      const X0 = P[3 * a], Z0 = P[3 * a + 2], X1 = P[3 * b], Z1 = P[3 * b + 2], X2 = P[3 * c], Z2 = P[3 * c + 2];
      const den = (Z1 - Z2) * (X0 - X2) + (X2 - X1) * (Z0 - Z2);
      if (Math.abs(den) < 1e-9) continue;
      const w0 = ((Z1 - Z2) * (x - X2) + (X2 - X1) * (z - Z2)) / den, w1 = ((Z2 - Z0) * (x - X2) + (X0 - X2) * (z - Z2)) / den, w2 = 1 - w0 - w1;
      if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue;
      const y = w0 * P[3 * a + 1] + w1 * P[3 * b + 1] + w2 * P[3 * c + 1];
      if (best === null || Math.abs(y - near) < Math.abs(best - near)) best = y;
    }
    return best;
  };
}

/** What a wheel sits on at (x, z) from near height y: the ground or a deck (getGroundHeight), or a low box's top. */
function wheelAt(world, x, z, y, out) {
  let h = world.getGroundHeight(x, z, y, SMOOTH.deckStep), box = false;
  const lim = y + SMOOTH.deckStep;
  for (const b of world.colliders.query(x, z, 0.1, out)) if (x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && b.maxY <= lim && b.maxY > h) { h = b.maxY; box = true; }
  out.length = 0;
  return { h, box };
}

/**
 * The wheel tracks of a road list entry (RoadNetwork.list): per lane two lines SMOOTH.track either side of its middle,
 * offset by the ribbon's own mitres (and a merge's lane frame and taper), each [{ x, z, h }] with h the road's surface.
 */
function tracks(E) {
  const { pts, pp, st } = E, n = pts.length, out = [];
  const pw = st.parkW || 0, [sL, sR] = st.sh;
  for (let j = 0; j < st.lanes; j++) for (const w of [-SMOOTH.track, SMOOTH.track]) {
    let line = [];
    for (let i = 0; i < n; i++) {
      const s = pp.s[i], left = E.edge ? -E.edge(s, -1) : -st.hw, right = E.edge ? E.edge(s, 1) : st.hw;
      const a = left + pw + sL, b = right - pw - sR, o = a + ((j + 0.5) * (b - a)) / st.lanes + w;
      if (b - a < st.lanes) { if (line.length > 1) out.push(line); line = []; continue; } // (a profile with no lanes left: no track)
      const p = { x: pts[i][0] + pp.m[i][0] * o, z: pts[i][1] + pp.m[i][1] * o, h: E.hs[i] + 0.05 }, q = line[line.length - 1];
      // (a track folded back inside a bend tighter than its offset is not a wheel's path: split there)
      if (q && (p.x - q.x) * pp.d[i - 1][0] + (p.z - q.z) * pp.d[i - 1][1] <= 0) { if (line.length > 1) out.push(line); line = []; }
      line.push(p);
    }
    if (line.length > 1) out.push(line);
  }
  return out;
}

/**
 * Tracks joined where one runs on into another (a way's end into the next way's start, straight through a junction:
 * ends within 1 m facing each other within 25 degrees, each end to its nearest such), so a kink or a step where two
 * roads meet is walked like one inside a road. Each point keeps its road (`part`).
 */
function joined(T) {
  const end = (Q, k) => { const a = k ? Q[Q.length - 1] : Q[0], b = k ? Q[Q.length - 2] : Q[1], L = Math.hypot(a.x - b.x, a.z - b.z) || 1; return { Q, k, x: a.x, z: a.z, dx: (a.x - b.x) / L, dz: (a.z - b.z) / L }; };
  // (k 1: the track's last point; walked from there it runs reversed)
  const ends = new Map(T.map((Q) => [Q, [end(Q, 0), end(Q, 1)]])), E = [...ends.values()].flat(), grid = new Map(), cell = (x, z) => `${Math.floor(x)},${Math.floor(z)}`;
  for (const e of E) (grid.get(cell(e.x, e.z)) || grid.set(cell(e.x, e.z), []).get(cell(e.x, e.z))).push(e);
  const best = new Map();
  for (const e of E) {
    let b = null, bd = 1;
    for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) for (const f of grid.get(cell(e.x + i, e.z + k)) || []) {
      const d = Math.hypot(f.x - e.x, f.z - e.z);
      if (f.Q !== e.Q && d < bd && e.dx * f.dx + e.dz * f.dz < -0.9) { b = f; bd = d; }
    }
    if (b) best.set(e, b);
  }
  const next = new Map(); // an end -> the end it joins (both ways nearest)
  for (const [e, f] of best) if (best.get(f) === e) next.set(e, f);
  const seen = new Set(), out = [];
  // from an end that joins nothing, into its track (then any track left: a loop)
  const free = T.flatMap((Q) => ends.get(Q).filter((e) => !next.has(e)));
  for (const [Q0, k0] of [...free.map((e) => [e.Q, e.k]), ...T.map((Q) => [Q, 0])]) {
    if (seen.has(Q0)) continue;
    let line = [], Q = Q0, k = k0;
    while (Q && !seen.has(Q)) {
      seen.add(Q);
      const P = k ? [...Q].reverse() : Q, a = line.at(-2), b = line.at(-1);
      let j = 0; // (where the next track starts behind this one's end, the two overlap: on from where it passes it)
      if (b) while (j < P.length - 1 && (P[j].x - b.x) * (b.x - a.x) + (P[j].z - b.z) * (b.z - a.z) <= 0) j++;
      // (the two ends, square to their own roads, lie apart on a bend: one point between them, not a sideways jog)
      if (b) { line[line.length - 1] = { x: (b.x + P[j].x) / 2, z: (b.z + P[j].z) / 2, h: (b.h + P[j].h) / 2, road: b.road }; j++; }
      line = line.concat(P.slice(j));
      const f = next.get(ends.get(Q)[1 - k]);
      Q = f && f.Q; k = f && f.k;
    }
    out.push(line);
  }
  return out;
}

/**
 * Every wheel track of a loaded MapWorld's drivable roads, joined where one road runs on into the next, sampled every
 * SMOOTH.ds m: per sample the wheels' surface hP, the drawn road hD (NaN: no road drawn there), whether a collider's
 * top carries the wheel and its road (parts[part[i]]).
 * @returns {{ lines: { parts: { name: string, cls: string, bridge: boolean }[], part: Uint16Array, hP: Float64Array, hD: Float64Array, X: Float64Array, Z: Float64Array, box: Uint8Array }[] }}
 */
export function roadSmoothness(world, o = {}) {
  const { ds } = { ...SMOOTH, ...o };
  const drawn = meshHeights(world), tmp = [], lines = [], T = [];
  for (const E of world.net.list) {
    if (E.st.minor || E.filler || !E.st.lanes) continue;
    const road = { name: E.name || E.st.cls, cls: E.st.cls, bridge: !!E.bridge };
    for (const Q of tracks(E)) T.push(Q.map((p) => ({ ...p, road })));
  }
  for (const Q of joined(T)) {
    const S = [0];
    for (let i = 1; i < Q.length; i++) S.push(S[i - 1] + Math.hypot(Q[i].x - Q[i - 1].x, Q[i].z - Q[i - 1].z));
    const L = S[S.length - 1], n = Math.floor(L / ds) + 1;
    if (n < 3) continue;
    const hP = new Float64Array(n), hD = new Float64Array(n), X = new Float64Array(n), Z = new Float64Array(n), box = new Uint8Array(n), part = new Uint16Array(n), parts = [];
    let y = null, i = 0;
    for (let k = 0; k < n; k++) {
      const s = k * ds;
      while (i < Q.length - 2 && S[i + 1] < s) i++;
      const t = Math.min(1, Math.max(0, (s - S[i]) / (S[i + 1] - S[i] || 1))), a = Q[i], b = Q[i + 1];
      const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, ref = a.h + (b.h - a.h) * t;
      const w = wheelAt(world, x, z, Math.min(y ?? ref, ref), tmp);
      hP[k] = y = w.h; X[k] = x; Z[k] = z; box[k] = w.box ? 1 : 0;
      let d = drawn(x, z, w.h); const road = t < 0.5 ? a.road : b.road;
      // (a lane that runs off the slanted end of a wider deck: a wheel is held a few cm past the drawn edge)
      if (d !== null && Math.abs(d - w.h) > SMOOTH.deckStep) for (const e of [-0.1, 0.1]) { const q = drawn(x + (b.x - a.x) * e / (S[i + 1] - S[i] || 1), z + (b.z - a.z) * e / (S[i + 1] - S[i] || 1), w.h); if (q !== null && Math.abs(q - w.h) < 0.1) d = q; }
      hD[k] = d === null ? NaN : d;
      if (parts.at(-1) !== road) parts.push(road);
      part[k] = parts.length - 1;
    }
    lines.push({ parts, part, hP, hD, X, Z, box });
  }
  return { lines };
}

/**
 * The bumps on the lines: steps (a rise between neighbouring samples unlike the rise on both sides of it, m: a kink in
 * the grade is no step), grade changes over a car length (the grade ahead minus the grade behind), and wheel heights off
 * the drawn road (m; v null: nothing drawn). Each list holds the samples over its floor: { v, x, z (bake frame), name,
 * cls, bridge, box }. Steps and grades only where the road is drawn under every sample they read (a lane that runs
 * off its road, where a deck narrows, is not a bump; it is listed as drawn null).
 */
export function bumps(world, lines, floor = { step: 0.005, grade: 0.005, drawn: 0.01 }) {
  const off = world.offset || { x: 0, z: 0 }, k = Math.round(SMOOTH.car / SMOOTH.ds), L = k * SMOOTH.ds, out = { step: [], grade: [], drawn: [] };
  const put = (list, l, i, v) => list.push({ v, x: +(l.X[i] + off.x).toFixed(1), z: +(l.Z[i] + off.z).toFixed(1), ...l.parts[l.part[i]], box: !!l.box[i] });
  for (const l of lines) {
    const h = l.hP, n = h.length, off = (a, b) => { for (let i = Math.max(0, a); i <= Math.min(n - 1, b); i++) if (Number.isNaN(l.hD[i])) return true; return false; };
    for (let i = 1; i + 2 < n; i++) {
      const d = h[i + 1] - h[i], v = Math.min(Math.abs(d - h[i] + h[i - 1]), Math.abs(d - h[i + 2] + h[i + 1]));
      if (v > floor.step && !off(i - 1, i + 2)) put(out.step, l, i, v);
    }
    for (let i = k; i + k < n; i++) {
      if (off(i - k, i + k)) continue;
      const v = (h[i + k] - 2 * h[i] + h[i - k]) / L;
      if (Math.abs(v) > floor.grade) put(out.grade, l, i, v);
    }
    for (let i = 0; i < n; i++) {
      const v = Number.isNaN(l.hD[i]) ? null : h[i] - l.hD[i];
      if (v === null || Math.abs(v) > floor.drawn) put(out.drawn, l, i, v);
    }
  }
  return out;
}

/** Samples within `r` m of a worse one dropped, worst first (null, nothing drawn, counts as worst). */
export function places(list, r = 6) {
  const key = (p) => (p.v === null ? Infinity : Math.abs(p.v)), s = [...list].sort((a, b) => key(b) - key(a)), out = [];
  const cells = new Map(), near = (p, i, k) => cells.get(`${i},${k}`)?.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < r); // (cells r m wide: a kept place within r lies in one of the nine around)
  next: for (const p of s) {
    const i = Math.floor(p.x / r), k = Math.floor(p.z / r);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (near(p, i + a, k + b)) continue next;
    out.push(p);
    const c = `${i},${k}`; if (cells.has(c)) cells.get(c).push(p); else cells.set(c, [p]);
  }
  return out;
}

/**
 * Horizontal smoothness (rule 1.13) of a loaded MapWorld's drawn roads. Bends: each drivable road's centre line read
 * every metre, a turn of over ALIGN.bend degrees in a metre outside a junction's box (a corner where roads cross is a
 * junction's), and a turn of as much where it runs on into the next road (two ends meet, no other road there).
 * Notches: two such ends whose cross-sections lie more than ALIGN.bend degrees apart (square ends at a bend leave a
 * wedge of ground open on its outside). -> { groups: { [class group]: { km, bends } }, bends: [{ x, z, deg, g, name }],
 * notches: [{ x, z, deg, name }] } (bake frame).
 */
export function bends(world) {
  const off = world.offset || { x: 0, z: 0 }, lim = ALIGN.bend, groups = {}, out = { groups, bends: [], notches: [] }, ends = new Map();
  const at = (x, z) => ({ x: +(x + off.x).toFixed(1), z: +(z + off.z).toFixed(1) }), k10 = (p) => `${Math.round(p[0] * 10)},${Math.round(p[1] * 10)}`;
  const dirAt = (E, end) => { const d = E.pp.d[end ? E.pp.d.length - 1 : 0]; return end ? [d[0], d[1]] : [-d[0], -d[1]]; }; // pointing out of the road
  for (const E of world.net.list) {
    if (E.st.minor || E.filler || !E.st.lanes) continue;
    const g = alignGroup(E.st.cls), G = (groups[g] = groups[g] || { km: 0, bends: 0 }), P = E.pts, pp = E.pp, L = pp.L;
    G.km += L / 1000;
    let prev = null;
    for (let s = 0; s + 1 <= L; s += 1) {
      const a = samplePolyline(P, pp, s), b = samplePolyline(P, pp, s + 1), h = Math.atan2(b[1] - a[1], b[0] - a[0]);
      if (prev !== null && !E.ints.some((q) => Math.abs(q.s - s) < Math.abs(q.r) + 1)) {
        const deg = Math.abs(Math.atan2(Math.sin(h - prev), Math.cos(h - prev))) * 180 / Math.PI;
        if (deg > lim) { G.bends++; out.bends.push({ ...at(a[0], a[1]), deg: +deg.toFixed(1), g, name: E.name || E.st.cls }); }
      }
      prev = h;
    }
    for (const end of [0, 1]) { const k = k10(P[end ? P.length - 1 : 0]); (ends.get(k) || ends.set(k, []).get(k)).push({ E, end, g }); }
  }
  const inner = new Set();
  for (const E of world.net.list) if (!E.st.minor && !E.filler && E.st.lanes) for (let i = 1; i + 1 < E.pts.length; i++) inner.add(k10(E.pts[i]));
  for (const [k, list] of ends) {
    if (list.length !== 2 || inner.has(k)) continue;
    const [A, B] = list, da = dirAt(A.E, A.end), db = dirAt(B.E, B.end), p = A.E.pts[A.end ? A.E.pts.length - 1 : 0];
    const turn = Math.acos(Math.max(-1, Math.min(1, -(da[0] * db[0] + da[1] * db[1])))) * 180 / Math.PI;
    if (turn > lim) { const G = groups[A.g]; G.bends++; out.bends.push({ ...at(p[0], p[1]), deg: +turn.toFixed(1), g: A.g, name: A.E.name || A.E.st.cls }); }
    const ma = A.E.pp.m[A.end ? A.E.pp.m.length - 1 : 0], mb = B.E.pp.m[B.end ? B.E.pp.m.length - 1 : 0];
    const cut = Math.acos(Math.min(1, Math.abs(ma[0] * mb[0] + ma[1] * mb[1]) / (Math.hypot(...ma) * Math.hypot(...mb)))) * 180 / Math.PI;
    if (cut > lim) out.notches.push({ ...at(p[0], p[1]), deg: +cut.toFixed(1), name: A.E.name || A.E.st.cls });
  }
  return out;
}

export async function checkMapSmoothness(path, o = {}) {
  const fs = await import('node:fs');
  const THREE = await import('three');
  const { MapWorld } = await import('@vibe/engine/world');
  let map = JSON.parse(fs.readFileSync(path, 'utf8'));
  if (o.prepare) map = o.prepare(map) || map;
  const world = new MapWorld({ scene: new THREE.Scene(), renderer: null, ...hills({ map, farlandUrl: false }), traffic: false, streaming: false, physics: false, roads: o.roads, verge: true });
  await world.load(() => {});
  const { lines } = roadSmoothness(world, o);
  return { world, lines, bumps: bumps(world, lines) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2), paths = args.filter((a) => !a.startsWith('--'));
  const opt = (k, d) => { const a = args.find((q) => q.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
  const load = async (v) => { if (!v) return undefined; const [m, e] = v.split(':'); return (await import((await import('node:path')).resolve(m)))[e]; };
  const list = +opt('list', 12), prepare = await load(opt('prepare')), roads = await load(opt('roads'));
  const log = console.log;
  for (const k of ['info', 'log', 'warn']) console[k] = () => {};
  for (const path of paths) {
    const r = await checkMapSmoothness(path, { prepare, roads });
    const samples = r.lines.reduce((a, l) => a + l.hP.length, 0);
    log(`${path}: ${r.lines.length} wheel tracks, ${(samples * SMOOTH.ds / 1000).toFixed(0)} km`);
    const hist = (L, cuts) => cuts.map((c) => `>${c}: ${L.filter((p) => p.v === null || Math.abs(p.v) > c).length}`).join('  ');
    for (const [k, cuts] of [['step', [0.01, 0.02, 0.05]], ['grade', [0.02, 0.05, 0.1]], ['drawn', [0.02, 0.05, 0.2]]]) {
      const P = places(r.bumps[k]);
      log(`-- ${k}: places ${hist(P, cuts)}`);
      for (const p of P.slice(0, list)) log(`  ${String(p.v === null ? 'undrawn' : p.v.toFixed(3)).padStart(8)}  ${p.cls.padEnd(14)} ${p.bridge ? 'deck  ' : 'ground'}${p.box ? ' box' : ''} ${p.name}  at ${p.x},${p.z}`);
    }
    const b = bends(r.world);
    log(`-- bends over ${ALIGN.bend} deg in a metre, per km: ${Object.entries(b.groups).map(([g, G]) => `${g} ${(G.bends / G.km).toFixed(2)}`).join(', ')}; notches ${b.notches.length}`);
    for (const p of [...b.bends].sort((x, y) => y.deg - x.deg).slice(0, list)) log(`  ${String(p.deg).padStart(6)} deg  ${p.g.padEnd(12)} ${p.name}  at ${p.x},${p.z}`);
  }
}
