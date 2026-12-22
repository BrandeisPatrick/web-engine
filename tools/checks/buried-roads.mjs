// Roads under the ground (docs/WORLD_STANDARD.md rule 2.1c: no ground, lawn or plaza inside a cutting's walls; a road
// that is not lowered sits on the ground). Walks every drivable road of a city built headless as its game builds it,
// every STEP m along and across its paved width, and reads what is drawn of the ground there and just beside its edges:
// the ground mesh, the parks' grass, ponds, car parks and plazas (not decks, footbridges, buildings or furniture). Two
// faults, each judged against the road's own surface:
//   under  ground drawn over the road by more than TOL m: the road is buried (its cars look sunk in a lawn)
//   drop   ground drawn beside the paved edge higher than the road by more than KERB m with no wall between (a
//          cutting's retaining wall, any wall or barrier collider; under a street's deck the wall stops at the deck)
//          and no bank (the cutting's floor climbing to the ground's height where the ground begins): the road lies in
//          a hole with no side to it. A cutting's wall lower than KERB is drawn with no collider
// Samples within 10 m of a worse one are one place; places in the bake frame (x east, z south), worst first.
//   node --import ./test/helpers/dom-shim.mjs tools/checks/buried-roads.mjs <city | city.json>... [--list=N]
// A city name builds with its game's options (cityWorld); any other city.json with the defaults. test/buried-roads.mjs
// holds the four cities to it (npm test, npm run map:check).
import { deckAt } from '../../src/world/Cutting.js';
import { RBIT, deckPast } from '../../src/world/RoadNetwork.js';
import { isMain } from '../cli.mjs';
import { cityMap, parseArgs } from './lib.mjs';
import { hills } from './hills.mjs';

/**
 * Sample spacing along and across a road (m), the height a layer may lie over it (m), the step down beside it that
 * needs no wall (m: Cutting.js gives a wall a collider from 0.4 m), how far out its side is read (m); on real hills the
 * land beside a road may climb `slope` m a metre more before it counts as a step.
 */
export const BURIED = { step: 2, across: 3, tol: 0.3, kerb: 0.4, beside: [0.5, 2, 3.5, 5], slope: 0.1 };

/** The ground's meshes (MapWorld.js); the car parks and plazas are the road mesh's modes 4 and 5 (a car park without bays: mode 0, no lanes). */
const GROUND = new Set(['ground', 'ground-cut', 'parks', 'ponds']);

/**
 * Each city's world as its game builds it (the options that decide where a road is and what ground is drawn): its map
 * step before the world, its roads, the verge and the ground.
 */
export async function cityWorld(name) {
  if (name === 'atlanta') {
    const { prepareAtlanta, ATL_ROADS } = await import('../../samples/atlanta-drive/dress.js');
    return { prepare: prepareAtlanta, roads: ATL_ROADS, verge: true, ground: { lawn: true, lots: true } };
  }
  if (name === 'chicago') return { roads: (await import('../../samples/chicago-drive/dress.js')).CHI_ROADS, verge: true };
  if (name === 'nyc') return { roads: { bridgeRules: true }, verge: true, ground: { lawn: true, lots: true } };
  if (name === 'miami') return { roads: { bridgeRules: true }, verge: true };
  return { verge: true };
}

/**
 * The ground drawn at (x, z): its highest triangle there (m), -Infinity where none is (a cutting, past the map); with
 * `floor` a cutting's floor counts too (the road mesh's mode -1). A paged ground (GroundLod.js) is drawn as the surface's
 * own triangles near the camera, so it is read from the surface: its nodes and lawns, and the cells a cutting splits.
 */
function groundHeights(world) {
  world.group.updateMatrixWorld(true);
  const T = [], F = [], C = 16, cells = new Map();
  world.group.traverse((m) => {
    if (!m.isMesh || m.userData.lod || !(GROUND.has(m.name) || m.name === 'roads')) return;
    const g = m.geometry, P = g.attributes.position.array, I = g.index ? g.index.array : null, n = I ? I.length : P.length / 3;
    const R2 = m.name === 'roads' ? g.attributes.aRoad2.array : null, e = m.matrixWorld.elements;
    for (let t = 0; t < n; t += 3) {
      const v = [0, 1, 2].map((j) => (I ? I[t + j] : t + j));
      const mode = R2 ? R2[4 * v[0] + 2] : 9, floor = Math.abs(mode + 1) < 0.5;
      if (!(floor || mode > 3.5 || (Math.abs(mode) < 0.5 && R2[4 * v[0]] < 0.5))) continue;
      F.push(floor);
      for (const i of v) { const x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2]; T.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]); }
    }
  });
  for (let t = 0; t < T.length; t += 9) {
    const i0 = Math.floor(Math.min(T[t], T[t + 3], T[t + 6]) / C), i1 = Math.floor(Math.max(T[t], T[t + 3], T[t + 6]) / C);
    const k0 = Math.floor(Math.min(T[t + 2], T[t + 5], T[t + 8]) / C), k1 = Math.floor(Math.max(T[t + 2], T[t + 5], T[t + 8]) / C);
    for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) { const q = i * 65536 + k; const l = cells.get(q); if (l) l.push(t); else cells.set(q, [t]); }
  }
  const S = world.surface.paged ? world.surface : null;
  return (x, z, floor = false) => {
    let best = S && !(S.cut && S.cut.inside(x, z)) ? S.topAt(x, z) + (world.raster.get(x, z) & RBIT.PARK ? 0.03 : 0) : -Infinity;
    for (const t of cells.get(Math.floor(x / C) * 65536 + Math.floor(z / C)) || []) {
      if (F[t / 9] && !floor) continue;
      const X0 = T[t], Z0 = T[t + 2], X1 = T[t + 3], Z1 = T[t + 5], X2 = T[t + 6], Z2 = T[t + 8];
      const den = (Z1 - Z2) * (X0 - X2) + (X2 - X1) * (Z0 - Z2);
      if (Math.abs(den) < 1e-9) continue;
      const a = ((Z1 - Z2) * (x - X2) + (X2 - X1) * (z - Z2)) / den, b = ((Z2 - Z0) * (x - X2) + (X0 - X2) * (z - Z2)) / den;
      if (a < -1e-6 || b < -1e-6 || a + b > 1 + 1e-6) continue;
      best = Math.max(best, a * T[t + 1] + b * T[t + 4] + (1 - a - b) * T[t + 7]);
    }
    return best;
  };
}

/**
 * Is there a wall or barrier collider (MapWorld.colliders, kind 5) across the line a..b, up to at least height y or up
 * to a street's deck over it (a cutting's wall stops under the deck: Cutting.js cutMeshes)?
 */
function wallBetween(world, a, b, y, out) {
  const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, r = Math.hypot(b[0] - a[0], b[1] - a[1]) / 2 + 0.5, top = (x, z) => world.net.top(x, z);
  for (const q of world.colliders.query(mx, mz, r, out)) {
    if (q.kind !== 5 || (q.maxY < y && !deckAt(world.net, top, (q.minX + q.maxX) / 2, (q.minZ + q.maxZ) / 2))) continue;
    let t0 = 0, t1 = 1; // the line clipped to the box grown by 0.3 m (Liang-Barsky)
    const dx = b[0] - a[0], dz = b[1] - a[1];
    for (const [p, d] of [[-dx, a[0] - q.minX + 0.3], [dx, q.maxX + 0.3 - a[0]], [-dz, a[1] - q.minZ + 0.3], [dz, q.maxZ + 0.3 - a[1]]]) {
      if (Math.abs(p) < 1e-12) { if (d < 0) t0 = 2; continue; }
      const t = d / p; if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
    }
    if (t0 <= t1) return true;
  }
  return false;
}

/**
 * The faults of a loaded MapWorld.
 * @returns {{ under: object[], drop: object[], samples: number }} places { kind, v (m: how far the ground is over the
 *   road), x, z (bake frame), name, cls, bridge, n (samples) }, worst first
 */
export function buriedRoads(world, o = {}) {
  const { step, across, tol, kerb, beside, slope } = { ...BURIED, ...o }, top = groundHeights(world), off = world.offset || { x: 0, z: 0 }, tmp = [];
  const hits = { under: [], drop: [] };
  let samples = 0;
  // a bank: where the ground begins on the way out from a to b (b on it), the cutting's floor has climbed to its height
  const bank = (a, b) => {
    let p = a, q = b;
    for (let k = 0; k < 16; k++) { const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; if (top(m[0], m[1]) > -Infinity) q = m; else p = m; }
    return top(p[0], p[1], true) >= top(q[0], q[1]) - kerb;
  };
  const put = (kind, v, x, z, E) => hits[kind].push({ kind, v: +v.toFixed(2), x: +(x + off.x).toFixed(1), z: +(z + off.z).toFixed(1), name: E.name || E.st.cls, cls: E.st.cls, bridge: !!E.bridge });
  for (const E of world.net.list) {
    if (E.st.minor || E.filler || !E.st.lanes) continue;
    const { pts, pp, hs, st } = E;
    for (let i = 0; i + 1 < pts.length; i++) {
      const L = pp.s[i + 1] - pp.s[i], n = Math.max(1, Math.ceil(L / step));
      for (let k = i ? 1 : 0; k <= n; k++) {
        const t = k / n, s = pp.s[i] + t * L, h = hs[i] + (hs[i + 1] - hs[i]) * t + 0.05;
        const at = (o) => [pts[i][0] + pp.m[i][0] * o + (pts[i + 1][0] + pp.m[i + 1][0] * o - pts[i][0] - pp.m[i][0] * o) * t,
          pts[i][1] + pp.m[i][1] * o + (pts[i + 1][1] + pp.m[i + 1][1] * o - pts[i][1] - pp.m[i][1] * o) * t];
        // the road as it is drawn there: a deck level across (or as its cross-sections lie, RoadNetwork.conform), a ground road draped on the ground (in a cutting on its floor)
        const c = at(0), cut = world.surface?.cut, low = cut && cut.inside(c[0], c[1]), own = (p, o) => (E.bridge ? (E.hx && (E.hx[i] || E.hx[i + 1]) ? bent(o) : h) : (low ? cut.floorAt(p[0], p[1]) : world.net.gh(p[0], p[1])) + 0.05);
        const eR = E.edge ? E.edge(s, 1) : st.hw, eL = E.edge ? E.edge(s, -1) : st.hw, bent = (o) => deckPast({ ya: E.hx[i] || E.hx[i + 1].map(() => hs[i]), yb: E.hx[i + 1] || E.hx[i].map(() => hs[i + 1]), hw: 0.5 }, t, (o + eL) / (eL + eR) - 0.5) + 0.05, J = Math.max(1, Math.ceil((eL + eR) / across));
        for (let j = 0; j <= J; j++) { // across the paving, 0.3 m in from its edges
          const o = -eL + 0.3 + (j * (eL + eR - 0.6)) / J, p = at(o), g = top(p[0], p[1]), y = own(p, o);
          samples++;
          if (g > y + tol) put('under', g - y, p[0], p[1], E);
        }
        for (const side of [-1, 1]) { // beside each edge: the first ground drawn there, and a wall or bank up to it if it stands over the road
          const e = side > 0 ? eR : -eL, a = at(e), y = own(a, e);
          for (const d of beside) {
            const b = at(e + side * d), g = top(b[0], b[1]);
            if (g === -Infinity) continue;
            if (g > y + kerb + (world.net.hilly ? slope * d : 0) && !wallBetween(world, a, b, g - kerb, tmp) && !bank(a, b)) put('drop', g - y, b[0], b[1], E);
            break;
          }
        }
      }
    }
  }
  const places = (list) => {
    const out = [];
    for (const p of list.sort((a, b) => b.v - a.v)) {
      const q = out.find((r) => Math.hypot(r.x - p.x, r.z - p.z) < 10);
      if (q) q.n++; else out.push({ ...p, n: 1 });
    }
    return out;
  };
  return { under: places(hits.under), drop: places(hits.drop), samples };
}

/**
 * Check any baked map: build its world headless (MapWorld, flat ground, the DOM shim loaded first) with `o` (cityWorld's
 * options: prepare, roads, verge, ground) and list its faults; the world is returned too.
 */
export async function checkBuriedRoads(file, o = {}) {
  const fs = await import('node:fs');
  const THREE = await import('three');
  const { MapWorld } = await import('@vibe/engine/world');
  let map = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (o.prepare) map = o.prepare(map) || map;
  const world = new MapWorld({ scene: new THREE.Scene(), renderer: null, ...hills({ map, farlandUrl: false }), traffic: false, streaming: false, physics: false, roads: o.roads, verge: o.verge, ground: o.ground });
  await world.load(() => {});
  return { world, ...buriedRoads(world, o) };
}

/** One line per fault kind, then its places. */
export function formatBuried(name, r, list = 12) {
  const out = [];
  for (const kind of ['under', 'drop']) {
    const P = r[kind];
    out.push(`${name}: ${P.length} places where ${kind === 'under' ? 'ground is drawn over a road' : 'ground beside a road stands over it with no wall or bank'} (of ${r.samples} samples)`);
    for (const p of P.slice(0, list)) out.push(`  ${p.v.toFixed(2).padStart(6)} m  ${String(p.n).padStart(4)} samples  ${p.cls.padEnd(13)} ${p.name}${p.bridge ? ' (deck)' : ''}  at (${p.x}, ${p.z})`);
  }
  return out.join('\n');
}

if (isMain(import.meta.url)) {
  const a = parseArgs();
  if (!a._.length) { console.log('usage: node --import ./test/helpers/dom-shim.mjs tools/checks/buried-roads.mjs <city | city.json>... [--list=N]'); process.exit(1); }
  const log = console.log;
  for (const k of ['info', 'log', 'warn']) console[k] = () => {};
  for (const arg of a._) {
    const m = cityMap(arg), r = await checkBuriedRoads(m.file, await cityWorld(m.name));
    log(formatBuried(m.name, r, +(a.list || 12)));
  }
}
