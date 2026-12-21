// A synthetic metro map for measuring what a map's area costs the engine (tools/checks/map-scale.mjs; the long map,
// test/fixtures/long-map.mjs, measures its length): a v2 city.json (MapData.js contract, bake frame: x east, z south)
// of `km2` square km with a square outline, at Atlanta's densities (about 350 buildings and 25 km of road a km2, its
// mix of road classes and of short ways, building sizes and outlines, parks, car parks, plazas, land use, signals and
// points of interest).
//  - Main roads on a grid about 360 m apart (trunk with a cycleway beside it, primary, secondary, tertiary), split at
//    every street that meets them, a signal on each approach where two cross.
//  - Freeways as Atlanta's Connector (three lanes each way, one-way carriageways 20 m apart): two spokes crossing at
//    the centre and, from 36 km2, a ring halfway out (a square with round corners); a diamond interchange where every
//    third main road crosses (the street on a bridge, four ramps meeting it at signals), a street bridge at the others;
//    where two freeways cross, the east-west spoke and the ring pass over.
//  - Between the main roads a district per cell: downtown towers near the centre, then houses (with sheds and
//    alleys), mid-rise, industry and parks at random, with local streets, driveways, footways and steps, car parks
//    (with aisles), plazas, grass and land use.
//  - `backdrop` (0 to 1): the share of the cells that keep only their main roads, the land between the districts of a
//    metro map (docs/bigmaps/scale.md). Downtown is never backdrop.
// Deterministic: the main roads are laid from the centre outwards and each cell draws from its own seed, so the same
// options give the same map and a larger map holds a smaller one's middle (all but the ring and the cells at the edge).
// Rail and water are left out (inland, no tracks). `starts[0]` is a main road near the centre, heading north.
//   import { metroMap } from '../../test/fixtures/metro-map.mjs'; const map = metroMap({ km2: 50 });
//   node test/fixtures/metro-map.mjs <km2> [seed] [backdrop] > map.json      (any tool that reads a city.json)
import { mulberry32 } from '../../src/world/geom.js';

const D = 360;   // m: the main roads' mean spacing
const X0 = 10;   // m: a carriageway's centre line from its freeway's
const RC = 250;  // m: the ring's corner radius
const KERB = { main: 12, local: 6, none: 0 }; // m: a block's edge from the centre line of what bounds it
const r1 = (v) => Math.round(v * 10) / 10;
const hash = (...n) => n.reduce((h, v) => Math.imul(h ^ (v | 0), 2654435761) >>> 0, 0x9e3779b9);
const pick = (r, list) => list[Math.floor(r() * list.length)];
const span = (r, [a, b]) => a + (b - a) * r();

/** A district: local street spacing (grid: both ways, else one way), buildings (frontage, depth, gap, height, types),
 *  per building slot the share of car parks, plazas and grass, per block driveways, footways and steps. */
const DISTRICTS = {
  downtown: { street: 130, grid: true, cls: 'tertiary', w: [30, 80], d: [25, 50], gap: [3, 10], h: (r) => 20 + 190 * r() ** 3, t: ['office', 'commercial', 'yes', 'apartments', 'hotel', 'parking'], lv: 0.7, n: 0.6, lot: 0.2, plaza: 0.14, grass: 0.1, drive: 3, foot: 3, steps: 2, use: 'campus' },
  mid: { street: 140, grid: true, cls: 'residential', w: [16, 62], d: [14, 40], gap: [3, 9], h: (r) => 8 + 40 * r() ** 2, t: ['apartments', 'commercial', 'retail', 'yes', 'office', 'residential', 'yes', 'university'], lv: 0.45, n: 0.35, lot: 0.18, plaza: 0.03, grass: 0.18, drive: 4, foot: 2, steps: 1, use: 'grounds' },
  houses: { street: 100, grid: false, cls: 'residential', alley: true, shed: 0.4, w: [10, 16], d: [10, 16], gap: [5, 10], h: (r) => 4.5 + 4.5 * r(), t: ['house', 'house', 'detached', 'yes', 'terrace'], lv: 0.2, n: 0.1, lot: 0.02, plaza: 0, grass: 0.08, drive: 3, foot: 0.5, steps: 0.3, use: 'yard' },
  industry: { street: 200, grid: false, cls: 'unclassified', w: [40, 140], d: [30, 80], gap: [8, 20], h: (r) => 6 + 10 * r(), t: ['industrial', 'warehouse', 'yes', 'commercial', 'roof'], lv: 0.1, n: 0.15, lot: 0.35, plaza: 0, grass: 0.1, drive: 6, foot: 0.5, steps: 0.2, use: 'works' },
  park: { park: true },
};
const MIX = [['houses', 0.28], ['mid', 0.42], ['industry', 0.16], ['park', 0.14]];
const POI = ['bench', 'cafe', 'restaurant', 'bus_stop', 'bank', 'pharmacy', 'artwork', 'fast_food', 'parking_entrance', 'billboard'];

export function metroMap({ km2 = 15, seed = 1, backdrop = 0 } = {}) {
  const H = Math.round(Math.sqrt(km2) * 500), R = H >= 3000 ? Math.round(H / 2) : 0;
  const map = { v: 2, source: 'synthetic', comment: `Synthetic metro map, ${km2} km2, seed ${seed}, backdrop ${backdrop} (test/fixtures/metro-map.mjs)`, center: { lat: 33.7606, lon: -84.3905 },
    size: 2 * H, outer: { minX: -H - 3000, maxX: H + 3000, minZ: -H - 3000, maxZ: H + 3000 }, bounds: { minX: -H, maxX: H, minZ: -H, maxZ: H },
    buildings: [], roads: [], water: [], land: [], piers: [], parks: [], parking: [], plazas: [], rail: [], trees: [], signals: [], lamps: [], uses: [], pois: [],
    charted: [[[-H, -H], [-H, H], [H, H], [H, -H]]], parts: [{ name: 'Metro', kind: 'core' }], ground: 'land' };
  const road = (p, c, o = {}) => { if (p.length > 1) map.roads.push({ p: p.map(([x, z]) => [r1(x), r1(z)]), c, ...o }); };
  const ring = (pts) => pts.map(([x, z]) => [r1(x), r1(z)]);
  const tees = new Map(); // a line ('x' + its x: north-south, 'z' + its z: east-west) -> where ways meet it (its other coordinate)
  const tee = (key, t) => (tees.get(key) || tees.set(key, new Set()).get(key)).add(r1(t));

  // ---- the main roads' lines (the same on both axes), from the centre out: k > 0 east / south
  const lines = [];
  for (const s of [1, -1]) for (let k = s, v = s * D * (0.5 + 0.2 * mulberry32(hash(seed, k))()); Math.abs(v) < H - 120; k += s, v += s * D * (0.8 + 0.4 * mulberry32(hash(seed, k))())) {
    if (!R || Math.abs(Math.abs(v) - R) > (Math.abs(v) < R ? RC + 60 : 160)) lines.push({ v: Math.round(v), k });
  }
  lines.sort((a, b) => a.v - b.v);
  const MV = lines.map((l) => l.v), isMain = new Set(MV);

  // ---- freeways: { axis: 'v' (north-south at x = c) | 'h' (east-west at z = c), c, u0, u1 (along: z for 'v', -x for
  // 'h'), over: the along positions where it passes over another freeway }. T(f) maps (across, along) to [x, z].
  const T = (f) => (f.axis === 'v' ? (a, u) => [f.c + a, u] : (a, u) => [-u, f.c + a]);
  const fw = [{ axis: 'v', c: 0, u0: -H, u1: H, n: 'Spoke North-South', over: [] }, { axis: 'h', c: 0, u0: -H, u1: H, n: 'Spoke East-West', over: [0] }];
  if (R) for (const s of [1, -1]) fw.push({ axis: 'v', c: s * R, u0: -(R - RC), u1: R - RC, n: `Ring ${s > 0 ? 'East' : 'West'}`, over: [0] }, { axis: 'h', c: s * R, u0: -(R - RC), u1: R - RC, n: `Ring ${s > 0 ? 'South' : 'North'}`, over: [0] });
  const nobuild = []; // [x0, z0, x1, z1]: the freeways' clearance (60 m) and their interchanges' (170 m)
  const box = (f, a0, u0, a1, u1) => { const [x0, z0] = T(f)(a0, u0), [x1, z1] = T(f)(a1, u1); nobuild.push([Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)]); };
  const bridges = new Map(); // main line value -> [{ t: the freeway's line along this road, inter }]
  for (const f of fw) {
    const at = T(f), fwx = fw.filter((g) => g.axis !== f.axis).map((g) => (f.axis === 'v' ? g.c : -g.c)).filter((u) => u > f.u0 && u < f.u1);
    const ix = [];
    for (const { v, k } of lines) { // main roads across this freeway: v is z on a 'v' freeway, x on an 'h' one (along -x)
      const u = f.axis === 'v' ? v : -v;
      if (u <= f.u0 + 60 || u >= f.u1 - 60) continue;
      const inter = Math.abs(k) % 3 === 0 && u > f.u0 + 500 && u < f.u1 - 500 && fwx.every((c) => Math.abs(u - c) > 700);
      if (inter) ix.push(u);
      (bridges.get(v) || bridges.set(v, []).get(v)).push({ t: f.c, inter });
    }
    box(f, -60, f.u0, 60, f.u1);
    for (const u of ix) box(f, -170, u - 330, 170, u + 330);
    // the carriageways, split at the ramps and the decks: northbound (traffic to -along) at +X0, southbound at -X0
    const nodes = [...ix.flatMap((u) => [u - 300, u + 300]), ...f.over.flatMap((u) => [u - 130, u + 130])];
    for (const d of [1, -1]) {
      const N = [f.u0, ...nodes, f.u1].sort((a, b) => d * (b - a));
      for (let i = 0; i < N.length - 1; i++) {
        const mid = (N[i] + N[i + 1]) / 2, deck = f.over.some((u) => Math.abs(mid - u) < 130);
        road([at(d * X0, N[i]), at(d * X0, N[i + 1])], 'motorway', { l: 3, o: 1, n: f.n, x: [...(i > 0 || f.u0 > -H ? [0] : []), ...(i < N.length - 2 || f.u1 < H ? [1] : [])], ...(deck && { b: 1, ly: 1, g: [1, 1] }) });
      }
    }
    for (const u of ix) for (const sd of [1, -1]) { // ramps: off before the interchange, on after it, as the carriageway on this side runs
      const off = [[sd * X0, u + sd * 300], [sd * 24, u + sd * 227], [sd * 48, u + sd * 153], [sd * 85, u + sd * 80], [sd * 120, u + sd * 27], [sd * 140, u]];
      road(off.map(([a, w]) => at(a, w)), 'motorway_link', { l: 1, o: 1, x: [0, 5] });
      road(off.map(([a, w]) => at(a, 2 * u - w)).reverse(), 'motorway_link', { l: 1, o: 1, x: [0, 5] });
      map.signals.push(at(sd * 140, u).map(r1));
    }
  }
  if (R) for (const sx of [1, -1]) for (const sz of [1, -1]) { // the ring's corners: each carriageway on its quarter circle
    const cx = sx * (R - RC), cz = sz * (R - RC);
    nobuild.push([Math.min(cx, sx * (R + 60)), Math.min(cz, sz * (R + 60)), Math.max(cx, sx * (R + 60)), Math.max(cz, sz * (R + 60))]);
    for (const d of [1, -1]) { // d: the vertical side's carriageway at x = sx R + d X0 (outer when d = sx)
      const rr = RC + d * sx * X0, P = [];
      for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI / 2; P.push([cx + sx * rr * Math.cos(a), cz + sz * rr * Math.sin(a)]); }
      road(-d === sz ? P : P.reverse(), 'motorway', { l: 3, o: 1, n: 'Ring', x: [0, 8] }); // from the vertical side when its traffic runs into the corner
    }
  }
  const open = (x, z) => !nobuild.some((b) => x > b[0] && x < b[2] && z > b[1] && z < b[3]);
  const clear = (x, z) => Math.abs(x) < H - 18 && Math.abs(z) < H - 18 && open(x, z);
  const rectClear = (x0, z0, x1, z1) => clear(x0, z0) && clear(x1, z0) && clear(x0, z1) && clear(x1, z1) && clear((x0 + x1) / 2, (z0 + z1) / 2);

  // ---- the cells between the main roads and spokes: a district each (main roads come last: they split where ways meet them)
  const XS = [...new Set([-H, ...MV, 0, H])].sort((a, b) => a - b);
  const kind = (v) => (isMain.has(v) ? 'main' : 'none');
  for (let i = 0; i < XS.length - 1; i++) for (let j = 0; j < XS.length - 1; j++) {
    const x0 = XS[i], x1 = XS[i + 1], z0 = XS[j], z1 = XS[j + 1], rnd = mulberry32(hash(seed, x0, z0, 3));
    const down = Math.abs((x0 + x1) / 2) < 700 && Math.abs((z0 + z1) / 2) < 700;
    if (!down && rnd() < backdrop) continue;
    let u = rnd(), k = 'downtown';
    if (!down) for (const [name, w] of MIX) { k = name; if ((u -= w) < 0) break; }
    cell(DISTRICTS[k], { x: [x0, x1], z: [z0, z1], kx: [kind(x0), kind(x1)], kz: [kind(z0), kind(z1)] }, rnd);
  }

  /** One cell: its local streets (across it at the district's spacing, cut where they run into a freeway's clearance),
   *  then its blocks; the streets are laid last, split where driveways meet them. */
  function cell(K, C, rnd) {
    const [x0, x1] = C.x, [z0, z1] = C.z, k0 = KERB[C.kx[0]], k1 = KERB[C.kx[1]], j0 = KERB[C.kz[0]], j1 = KERB[C.kz[1]];
    if (K.park) {
      const a = x0 + k0 + 4, b = x1 - k1 - 4, c = z0 + j0 + 4, d = z1 - j1 - 4;
      if (!rectClear(a, c, b, d)) return;
      map.parks.push({ p: outline(a, c, b, d, 4), k: 'park' });
      road([[a + 20, c + 20], [b - 20, c + 20], [b - 20, d - 20], [a + 20, d - 20], [a + 20, c + 20]], 'footway');
      road([[a + 20, (c + d) / 2], [b - 20, (c + d) / 2]], 'footway'); road([[(a + b) / 2, c + 20], [(a + b) / 2, d - 20]], 'path');
      for (let n = ((b - a) * (d - c)) / 2500; n > 0; n--) map.trees.push([r1(span(rnd, [a + 25, b - 25])), r1(span(rnd, [c + 25, d - 25]))]);
      return;
    }
    map.uses.push({ p: outline(x0 + k0, z0 + j0, x1 - k1, z1 - j1, 5), k: K.use });
    const along = rnd() < 0.5, split = (a, b, s) => { const n = Math.max(0, Math.round((b - a) / s) - 1), out = []; for (let q = 1; q <= n; q++) out.push(r1(a + ((b - a) * q) / (n + 1))); return out; };
    const xs = K.grid || !along ? split(x0, x1, K.street) : [], zs = K.grid || along ? split(z0, z1, K.street) : [];
    const X = [x0, ...xs, x1], Z = [z0, ...zs, z1], KX = [C.kx[0], ...xs.map(() => 'local'), C.kx[1]], KZ = [C.kz[0], ...zs.map(() => 'local'), C.kz[1]];
    for (let a = 0; a < X.length - 1; a++) for (let b = 0; b < Z.length - 1; b++) {
      block(K, { x: [X[a], X[a + 1]], z: [Z[b], Z[b + 1]], kx: [KX[a], KX[a + 1]], kz: [KZ[b], KZ[b + 1]] }, rnd);
    }
    for (const x of xs) street('x', x, z0, z1, Z, C.kz, K.cls);
    for (const z of zs) street('z', z, x0, x1, X, C.kx, K.cls);
  }
  /** A local street on line `v` of `axis` from a to b (the cell's sides, of kinds `ends`: into a main road, a junction;
   *  to the map's edge, an end), split at the cross streets `cross` and where driveways meet it; left out within a
   *  freeway's clearance (sampled every 10 m). */
  function street(axis, v, a, b, cross, ends, c) {
    const P = (t) => (axis === 'x' ? [v, t] : [t, v]), cuts = [...new Set([...cross.slice(1, -1), ...(tees.get(axis + v) || [])])].sort((p, q) => p - q);
    let run = [];
    const flush = () => {
      if (run.length > 1 && run[run.length - 1] - run[0] > 15) {
        const t0 = run[0], t1 = run[run.length - 1], j0 = t0 === a && ends[0] === 'main', j1 = t1 === b && ends[1] === 'main', ts = [t0, ...cuts.filter((t) => t > t0 + 1 && t < t1 - 1), t1];
        for (let i = 0; i < ts.length - 1; i++) road([P(ts[i]), P(ts[i + 1])], c, { x: [...(i > 0 || j0 ? [0] : []), ...(i < ts.length - 2 || j1 ? [1] : [])] });
        if (j0) tee((axis === 'x' ? 'z' : 'x') + a, v);
        if (j1) tee((axis === 'x' ? 'z' : 'x') + b, v);
      }
      run = [];
    };
    for (let q = 0, n = Math.ceil((b - a) / 10); q <= n; q++) { const t = q === n ? b : a + q * 10; if (open(...P(t))) run.push(t); else flush(); }
    flush();
  }
  /** A block between four lines: two rows of buildings along its long sides (car parks, plazas, grass and sheds
   *  among them), an alley down a house block's middle, driveways from its streets, footways, steps, a point of interest. */
  function block(K, B, rnd) {
    const x0 = B.x[0] + KERB[B.kx[0]], x1 = B.x[1] - KERB[B.kx[1]], z0 = B.z[0] + KERB[B.kz[0]], z1 = B.z[1] - KERB[B.kz[1]];
    const wide = x1 - x0 >= z1 - z0, L = wide ? x1 - x0 : z1 - z0, S = wide ? z1 - z0 : x1 - x0;
    if (L < 20 || S < 16) return;
    const P = (s, t) => (wide ? [x0 + s, z0 + t] : [x0 + t, z0 + s]);
    const rect = (s0, t0, s1, t1) => { const [ax, az] = P(s0, t0), [bx, bz] = P(s1, t1); return [Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz)]; };
    const dmax = Math.max(6, S / 2 - (K.alley ? 8 : 2));
    for (const side of [0, 1]) for (let s = span(rnd, K.gap); s < L - K.w[0];) { // the rows: frontage along s, depth along t
      const w = Math.min(L - s, span(rnd, K.w)), d = Math.min(dmax, span(rnd, K.d)), t0 = side ? S - 3 - d : 3, r = rect(s, t0, s + w, t0 + d), u = rnd();
      if (rectClear(...r)) {
        if (u < K.lot && w > 20) lot(...r, rnd);
        else if (u < K.lot + K.plaza) map.plazas.push({ p: outline(...r, 4) });
        else if (u < K.lot + K.plaza + K.grass) map.parks.push({ p: outline(...r, 2), k: pick(rnd, ['grass', 'greenery', 'garden', 'playground', 'shrubbery']) });
        else {
          building(K, r, rnd);
          if (K.shed && rnd() < K.shed) { const ts = side ? t0 - 9 : t0 + d + 3, sr = rect(s + 1, ts, s + 1 + span(rnd, [4, 7]), ts + span(rnd, [4, 6])); if (rectClear(...sr)) map.buildings.push({ p: ring([[sr[0], sr[1]], [sr[2], sr[1]], [sr[2], sr[3]], [sr[0], sr[3]]]), h: r1(2.5 + rnd()), t: pick(rnd, ['shed', 'garage']) }); }
        }
      }
      s += w + span(rnd, K.gap);
    }
    if (K.alley && rectClear(...rect(4, S / 2 - 3, L - 4, S / 2 + 3))) road([P(4, S / 2), P(L / 2, S / 2), P(L - 4, S / 2)], 'service', { sv: 'alley' });
    // driveways from a street on a long side (meeting it on its centre line), car park and footway stubs, steps
    const sides = [[0, wide ? 'z' + B.z[0] : 'x' + B.x[0], wide ? B.kz[0] : B.kx[0]], [1, wide ? 'z' + B.z[1] : 'x' + B.x[1], wide ? B.kz[1] : B.kx[1]]];
    for (let q = 0; q < K.drive + rnd(); q++) {
      const [side, key, k] = pick(rnd, sides), s = span(rnd, [6, L - 6]), kerb = KERB[k], depth = span(rnd, [18, Math.max(20, Math.min(S / 2, 50))]);
      const tl = side ? S + kerb : -kerb, t1 = side ? S - depth : depth, [lx, lz] = P(s, tl), [ix, iz] = P(s, t1);
      if (k === 'none' || !clear(lx, lz) || !clear(ix, iz)) continue;
      tee(key, wide ? lx : lz);
      road([[lx, lz], P(s, side ? S : 0), [ix, iz]], 'service', { x: [0], ...(rnd() < 0.4 && { sv: pick(rnd, ['driveway', 'parking_aisle']) }) });
    }
    for (let q = 0; q < K.foot + rnd(); q++) { const s = span(rnd, [4, L - 4]), t = span(rnd, [4, S - 4]), l = span(rnd, [15, 50]), a = P(s, t), b = P(Math.min(L - 2, s + l), t); if (clear(...a) && clear(...b)) road([a, b], 'footway', rnd() < 0.3 ? { sv: 'crossing' } : {}); }
    for (let q = 0; q < K.steps + rnd() - 0.5; q++) { const s = span(rnd, [4, L - 12]), a = P(s, 1.5), b = P(s + 8, 1.5); if (clear(...a) && clear(...b)) road([a, b], 'steps'); }
    if (rnd() < 0.3 && rectClear(x0, z0, x1, z1)) map.uses.push({ p: outline(x0, z0, x1, z1, 3), k: pick(rnd, ['site', 'grounds', 'campus']) });
    for (let q = rnd() * 2; q > 0.6; q--) { const [px, pz] = P(span(rnd, [0, L]), span(rnd, [0, S])); map.pois.push([r1(px), r1(pz), pick(rnd, POI)]); }
  }
  function building(K, [x0, z0, x1, z1], rnd) {
    const h = r1(K.h(rnd)), b = { p: footprint(x0, z0, x1, z1, rnd), h, t: pick(rnd, K.t) };
    if (rnd() < K.lv) b.lv = Math.max(1, Math.round(h / 3.4));
    if (rnd() < K.n) b.n = `${100 + Math.floor(rnd() * 900)} ${pick(rnd, ['Peachtree', 'Spring', 'Juniper', 'Piedmont', 'Ponce', 'Edgewood', 'Auburn', 'Courtland'])} ${pick(rnd, ['Street', 'Avenue', 'Place', 'Building'])}`;
    map.buildings.push(b);
  }
  function lot(x0, z0, x1, z1, rnd) {
    const a = [], n = 1 + Math.floor((z1 - z0) / 18);
    for (let q = 1; q <= n; q++) { const z = z0 + ((z1 - z0) * q) / (n + 1); a.push(ring([[x0 + 6, z], [x1 - 6, z]])); }
    map.parking.push({ p: outline(x0, z0, x1, z1, rnd() < 0.5 ? 2 : 3), a });
  }
  /** A building's outline in its box: a rectangle, an L, a notched front, or a jagged block of many points (Atlanta's mix: 8.7 points on average). */
  function footprint(x0, z0, x1, z1, rnd) {
    const u = rnd(), w = x1 - x0, d = z1 - z0, xm = x0 + w * span(rnd, [0.4, 0.7]), zm = z0 + d * span(rnd, [0.4, 0.7]);
    if (u < 0.28) return ring([[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);
    if (u < 0.56) return ring([[x0, z0], [x1, z0], [x1, zm], [xm, zm], [xm, z1], [x0, z1]]);
    if (u < 0.78) { const a = x0 + w * 0.3, b = x0 + w * 0.7, zn = z0 + d * 0.25; return ring([[x0, z0], [a, z0], [a, zn], [b, zn], [b, z0], [x1, z0], [x1, z1], [x0, z1]]); }
    const P = [], k = 2 + Math.floor(rnd() * 4); // jagged: k small steps along each side
    for (const [ax, az, bx, bz, nx, nz] of [[x0, z0, x1, z0, 0, 1], [x1, z0, x1, z1, -1, 0], [x1, z1, x0, z1, 0, -1], [x0, z1, x0, z0, 1, 0]]) {
      for (let q = 0; q < k; q++) { const f = q / k, g = (q + 0.5) / k, e = q % 2 ? Math.min(w, d) * 0.06 : 0; P.push([ax + (bx - ax) * f + nx * e, az + (bz - az) * f + nz * e], [ax + (bx - ax) * g + nx * e, az + (bz - az) * g + nz * e]); }
    }
    return ring(P);
  }
  /** A rectangle as a ring of 4 x `k` points (land use, parks, car parks: their outlines carry more points than a box). */
  function outline(x0, z0, x1, z1, k) {
    const P = [];
    for (const [ax, az, bx, bz] of [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]]) for (let q = 0; q < k; q++) P.push([ax + ((bx - ax) * q) / k, az + ((bz - az) * q) / k]);
    return ring(P);
  }

  // ---- the main roads: pieces between the ways that meet them, a bridge over each freeway, ramp terminals at the
  // interchanges, a cycleway beside each trunk road
  const CLS = (k) => { const u = mulberry32(hash(seed, k, 7))(); return u < 0.14 ? ['trunk', 4] : u < 0.22 ? ['primary', 4] : u < 0.73 ? ['secondary', 4] : ['tertiary', 2]; };
  for (const axis of ['x', 'z']) for (const { v, k } of lines) {
    const [c, l] = CLS(axis === 'x' ? k : -k), n = `${Math.abs(k)} ${axis === 'x' ? (k < 0 ? 'West Avenue' : 'East Avenue') : (k < 0 ? 'North Street' : 'South Street')}`;
    const P = (t) => (axis === 'x' ? [v, t] : [t, v]); // t: along this road (z for a north-south road, x for an east-west one)
    const cut = new Map([...MV, ...(tees.get(axis + v) || [])].map((t) => [t, 'j'])); // t -> 'j' junction, 'b' a bridge's start, 'e' its end, 't' a ramp terminal
    for (const { t, inter } of (bridges.get(v) || [])) {
      for (const q of cut.keys()) if (Math.abs(q - t) < 115) cut.delete(q); // (nothing meets the road over the freeway)
      cut.set(t - 110, 'b'); cut.set(t + 110, 'e');
      if (inter) { cut.set(t - 140, 't'); cut.set(t + 140, 't'); }
    }
    const ts = [-H, ...[...cut.keys()].filter((t) => t > -H + 1 && t < H - 1), H].sort((a, b) => a - b);
    for (let i = 0; i < ts.length - 1; i++) {
      const a = ts[i], b = ts[i + 1];
      if (cut.get(a) === 'b') { road([P(a), P(b)], c, { l, n, b: 1, ly: 1, g: [1, 1] }); continue; }
      const m = Math.max(1, Math.ceil((b - a) / 100)), p = [];
      for (let j = 0; j <= m; j++) p.push(P(a + ((b - a) * j) / m));
      road(p, c, { l, n, x: [...(i > 0 ? [0] : []), ...(i < ts.length - 2 ? [m] : [])] });
      if (c === 'trunk' && b - a > 40 && cut.get(a) !== 'e' && cut.get(b) !== 'b') { const o = (t) => (axis === 'x' ? [v + 10, t] : [t, v + 10]); if (clear(...o(a + 15)) && clear(...o(b - 15))) road([o(a + 15), o(b - 15)], 'cycleway'); }
    }
    if (axis === 'x') for (const t of MV) for (const [dx, dz] of [[0, -12], [12, 0], [0, 12], [-12, 0]]) map.signals.push([v + dx, t + dz]);
  }

  map.uses.sort((a, b) => (b.p[2][0] - b.p[0][0]) * (b.p[2][1] - b.p[0][1]) - (a.p[2][0] - a.p[0][0]) * (a.p[2][1] - a.p[0][1])); // largest first
  map.starts = [{ name: 'Centre', p: [lines.find((q) => q.v > 0).v, 60], h: 0 }];
  return map;
}

if (globalThis.process && import.meta.url === `file://${process.argv[1]}`) process.stdout.write(JSON.stringify(metroMap({ km2: +(process.argv[2] || 15), seed: +(process.argv[3] || 1), backdrop: +(process.argv[4] || 0) })));
