// Road smoothness (docs/WORLD_STANDARD.md rule 1.12): walks both wheel tracks of every lane of every drivable road
// (ground and deck) every 0.5 m and reads the surface a wheel sits on (MapWorld.getGroundHeight as the car's physics
// asks it, with the top of any low collider under the wheel) and the surface drawn there (the road mesh). Reports per
// city the steps and grade changes a car feels and where the wheels read a height other than the one drawn.
//   node --import ./test/helpers/dom-shim.mjs tools/road-smoothness.mjs <city.json>... [--prepare=<module>:<export>]
//     [--roads=<module>:<export>] [--list=N]
// --roads: the game's road options (e.g. samples/chicago-drive/dress.js:CHI_ROADS); test/road-smoothness.mjs runs the
// four cities with theirs.

/** Sample spacing along a lane (m), a car's length for the grade change (m), the deck step the physics uses (m), half the track (m). */
export const SMOOTH = { ds: 0.5, car: 4.5, deckStep: 0.35, track: 0.85 };

/** Road mesh height lookup: (x, z, near) -> the height of the road triangle over (x, z) closest to `near`, or null. */
function meshHeights(world) {
  let mesh = null;
  world.group.traverse((m) => { if (m.isMesh && m.name === 'roads') mesh = m; });
  if (!mesh) return () => null;
  const g = mesh.geometry, P = g.attributes.position.array, idx = g.index ? g.index.array : Uint32Array.from({ length: P.length / 3 }, (_, i) => i);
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
 * Every wheel track of a loaded MapWorld's drivable roads, sampled every SMOOTH.ds m: per sample the wheels' surface
 * hP, the drawn road hD (NaN: no road drawn there) and whether a collider's top carries the wheel.
 * @returns {{ lines: { name: string, cls: string, bridge: boolean, hP: Float64Array, hD: Float64Array, X: Float64Array, Z: Float64Array, box: Uint8Array }[] }}
 */
export function roadSmoothness(world, o = {}) {
  const { ds } = { ...SMOOTH, ...o };
  const drawn = meshHeights(world), tmp = [], lines = [];
  for (const E of world.net.list) {
    if (E.st.minor || E.filler || !E.st.lanes) continue;
    for (const Q of tracks(E)) {
      const S = [0];
      for (let i = 1; i < Q.length; i++) S.push(S[i - 1] + Math.hypot(Q[i].x - Q[i - 1].x, Q[i].z - Q[i - 1].z));
      const L = S[S.length - 1], n = Math.floor(L / ds) + 1;
      if (n < 3) continue;
      const hP = new Float64Array(n), hD = new Float64Array(n), X = new Float64Array(n), Z = new Float64Array(n), box = new Uint8Array(n);
      let y = null, i = 0;
      for (let k = 0; k < n; k++) {
        const s = k * ds;
        while (i < Q.length - 2 && S[i + 1] < s) i++;
        const t = Math.min(1, Math.max(0, (s - S[i]) / (S[i + 1] - S[i] || 1))), a = Q[i], b = Q[i + 1];
        const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, ref = a.h + (b.h - a.h) * t;
        const w = wheelAt(world, x, z, Math.min(y ?? ref, ref), tmp);
        hP[k] = y = w.h; X[k] = x; Z[k] = z; box[k] = w.box ? 1 : 0;
        const d = drawn(x, z, w.h);
        hD[k] = d === null ? NaN : d;
      }
      lines.push({ name: E.name || E.st.cls, cls: E.st.cls, bridge: !!E.bridge, hP, hD, X, Z, box });
    }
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
  const put = (list, l, i, v) => list.push({ v, x: +(l.X[i] + off.x).toFixed(1), z: +(l.Z[i] + off.z).toFixed(1), name: l.name, cls: l.cls, bridge: l.bridge, box: !!l.box[i] });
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
  for (const p of s) if (!out.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < r)) out.push(p);
  return out;
}

export async function checkMapSmoothness(path, o = {}) {
  const fs = await import('node:fs');
  const THREE = await import('three');
  const { MapWorld } = await import('@vibe/engine/world');
  let map = JSON.parse(fs.readFileSync(path, 'utf8'));
  if (o.prepare) map = o.prepare(map) || map;
  const world = new MapWorld({ scene: new THREE.Scene(), renderer: null, terrain: false, data: { map, farlandUrl: false }, traffic: false, streaming: false, physics: false, roads: o.roads, verge: true });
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
  }
}
