// Road surfaces drawn on top of each other: every place where two triangles of the road surface (carriageway ribbons,
// gores, car parks, a cutting's floor; RoadPaving.js, its tiles' meshes merged) cover the same ground within `tol` m of height,
// which the depth test cannot order: the two fight for the pixels and the spot flashes as the camera (or TAA's jitter)
// moves. Two kinds:
//   visible  at least one of the two draws something of its own there (lane lines, wear, crosswalks, chevrons,
//            shoulders: the road shader's `box` factor is not 0), so the fight shows,
//   shared   both are plain asphalt there (the junction box several ribbons share by design, RoadMaterial.js `box`,
//            or a car park / cutting floor): the two draw the same colour, so the fight cannot be seen.
// Samples the ground on a lattice (`cell` m), joins the samples that fight into places, and reports each place's area
// and centre in the bake frame (world + offset). checkMapOverlaps(path, options) checks any city.json; from a shell:
//   node --import ./test/helpers/dom-shim.mjs tools/road-overlaps.mjs <city.json>... [--prepare=<module>:<export>] [--cut]
//     [--list=N] [--json=f]
// test/road-overlaps.mjs holds the four cities to it.

import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { smoothstep } from '../src/world/geom.js';
import { hills } from './checks/hills.mjs';

/** A loaded MapWorld's road surface as one geometry (its tiles' meshes, 'roads', world space, merged), or null. */
export function roadGeometry(world) {
  const list = [];
  world.group.traverse((m) => { if (m.isMesh && m.name === 'roads') list.push(m.geometry); });
  return list.length ? mergeGeometries(list) : null;
}

/** Lattice step (m), height tolerance (m), smallest place reported (m2). */
export const OVERLAP = { cell: 0.25, tol: 0.03, minArea: 0.5 };

/**
 * Overlaps in a loaded MapWorld's road surface.
 * @param {object} world  MapWorld after load()
 * @param {{ cell?: number, tol?: number, minArea?: number, cells?: boolean }} [o]  cells: also return the lattice's hits (res.cells)
 * @returns {{ visible: object[], shared: object[], area: { visible: number, shared: number } }} places: { x, z (bake
 *   frame), area (m2), dy (largest height difference, m), kind: 'park' a car park, its bays (or a cutting's floor) and a road,
 *   'gore' a gore's chevrons, 'unmarked' a road without markings (service road, driveway, alley) on a marked one, 'side'
 *   two ribbons away from any junction box, 'edge' two ribbons where one is in a junction box and the other is not
 *   (its soft edge, a skewed junction), 'freeway' two freeway or ramp ribbons (a merge or an exit)
 */
export function roadOverlaps(world, o = {}) {
  const { cell, tol, minArea } = { ...OVERLAP, ...o };
  const g = roadGeometry(world);
  if (!g) return { visible: [], shared: [], area: { visible: 0, shared: 0 } };
  const P = g.attributes.position.array, R = g.attributes.aRoad.array, R2 = g.attributes.aRoad2.array, I = g.attributes.aInt.array;
  const idx = g.index ? g.index.array : Uint32Array.from({ length: P.length / 3 }, (_, i) => i);
  const nT = idx.length / 3;
  // tiles of T m: triangles by bounding box
  const T = 64, tiles = new Map();
  for (let t = 0; t < nT; t++) {
    const a = idx[3 * t], b = idx[3 * t + 1], c = idx[3 * t + 2];
    const x0 = Math.min(P[3 * a], P[3 * b], P[3 * c]), x1 = Math.max(P[3 * a], P[3 * b], P[3 * c]);
    const z0 = Math.min(P[3 * a + 2], P[3 * b + 2], P[3 * c + 2]), z1 = Math.max(P[3 * a + 2], P[3 * b + 2], P[3 * c + 2]);
    if (!(x1 - x0 < 400 && z1 - z0 < 400)) continue; // a degenerate sliver
    for (let i = Math.floor(x0 / T); i <= Math.floor(x1 / T); i++) for (let k = Math.floor(z0 / T); k <= Math.floor(z1 / T); k++) {
      const key = i * 100003 + k; let l = tiles.get(key); if (!l) tiles.set(key, (l = { i, k, t: [] })); l.t.push(t);
    }
  }
  const N = Math.round(T / cell), K = 6;
  const cnt = new Uint8Array(N * N), tri = new Int32Array(N * N * K), ys = new Float32Array(N * N * K), boxv = new Float32Array(N * N * K);
  const hits = { visible: new Map(), shared: new Map() }; // lattice key -> { dy, kind }
  for (const tile of tiles.values()) {
    cnt.fill(0);
    const ox = tile.i * T, oz = tile.k * T;
    for (const t of tile.t) {
      const v = [idx[3 * t], idx[3 * t + 1], idx[3 * t + 2]];
      const X = v.map((q) => P[3 * q]), Y = v.map((q) => P[3 * q + 1]), Z = v.map((q) => P[3 * q + 2]);
      const den = (Z[1] - Z[2]) * (X[0] - X[2]) + (X[2] - X[1]) * (Z[0] - Z[2]);
      if (Math.abs(den) < 1e-9) continue;
      const i0 = Math.max(0, Math.ceil((Math.min(...X) - ox) / cell - 0.5)), i1 = Math.min(N - 1, Math.floor((Math.max(...X) - ox) / cell - 0.5));
      const k0 = Math.max(0, Math.ceil((Math.min(...Z) - oz) / cell - 0.5)), k1 = Math.min(N - 1, Math.floor((Math.max(...Z) - oz) / cell - 0.5));
      // the shader's box factor at a vertex mix (s along, the nearer junction's distance and radius)
      const q0 = v[0];
      const ip = I[4 * q0], rp = I[4 * q0 + 1], inx = I[4 * q0 + 2], rn = I[4 * q0 + 3];
      const hw = R[4 * q0 + 2], mode = R2[4 * q0 + 2];
      const S = v.map((q) => R[4 * q + 1]);
      for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
        const x = ox + (i + 0.5) * cell, z = oz + (k + 0.5) * cell;
        const w0 = ((Z[1] - Z[2]) * (x - X[2]) + (X[2] - X[1]) * (z - Z[2])) / den, w1 = ((Z[2] - Z[0]) * (x - X[2]) + (X[0] - X[2]) * (z - Z[2])) / den, w2 = 1 - w0 - w1;
        if (w0 < 1e-4 || w1 < 1e-4 || w2 < 1e-4) continue; // on an edge (within a mm or so), not inside: two triangles sharing an edge through a cell centre are not on each other
        const c = k * N + i, n = cnt[c];
        if (n >= K) continue;
        const s = w0 * S[0] + w1 * S[1] + w2 * S[2];
        let box;
        if (mode > 2.5 || R2[4 * q0] < 0.5) box = 1; // gore chevrons; a car park, its bays (mode 4) or a cutting's floor (no lanes: its own tone and wear)
        else if (!(hw > 0.5)) box = 0;
        else {
          const dP = s - ip, dN = inx - s, dI = dP < dN ? dP : dN, rA = Math.abs(dP < dN ? rp : rn);
          box = rA >= 0.01 ? smoothstep(rA - 0.4, rA + 1.0, dI) : 1;
        }
        tri[c * K + n] = t; ys[c * K + n] = w0 * Y[0] + w1 * Y[1] + w2 * Y[2]; boxv[c * K + n] = box; cnt[c] = n + 1;
      }
    }
    for (let c = 0; c < N * N; c++) {
      const n = cnt[c]; if (n < 2) continue;
      let vis = -1, sh = -1, kind = 'side';
      for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
        const dy = Math.abs(ys[c * K + a] - ys[c * K + b]);
        if (dy > tol) continue;
        const ta = tri[c * K + a], tb = tri[c * K + b];
        const ma = R2[4 * idx[3 * ta] + 2], mb = R2[4 * idx[3 * tb] + 2], la = R2[4 * idx[3 * ta]], lb = R2[4 * idx[3 * tb]];
        const ba = boxv[c * K + a], bb = boxv[c * K + b];
        if (ba > 0.02 || bb > 0.02) {
          vis = Math.max(vis, dy);
          kind = (ma > 2.5 && ma < 3.5) || (mb > 2.5 && mb < 3.5) ? 'gore' : la < 0.5 || lb < 0.5 ? 'park' : (ma < 0.5) !== (mb < 0.5) ? 'unmarked' : ma > 1.5 && mb > 1.5 ? 'freeway' : ba > 0.98 && bb > 0.98 ? 'side' : 'edge';
        }
        else sh = Math.max(sh, dy);
      }
      const key = (tile.i * N + (c % N) + 5e5) * 1e6 + (tile.k * N + Math.floor(c / N) + 5e5);
      if (vis >= 0) hits.visible.set(key, { dy: vis, kind });
      else if (sh >= 0) hits.shared.set(key, { dy: sh, kind: 'box' });
    }
  }
  const off = world.offset || { x: 0, z: 0 };
  const group = (m) => { // 8-connected places
    const seen = new Set(), out = [];
    for (const key of m.keys()) {
      if (seen.has(key)) continue;
      const st = [key]; seen.add(key);
      let n = 0, sx = 0, sz = 0, dy = 0; const kinds = {};
      while (st.length) {
        const q = st.pop(), gi = Math.floor(q / 1e6), gk = q - gi * 1e6, h = m.get(q);
        n++; sx += gi - 5e5; sz += gk - 5e5; dy = Math.max(dy, h.dy); kinds[h.kind] = (kinds[h.kind] || 0) + 1;
        for (let di = -1; di <= 1; di++) for (let dk = -1; dk <= 1; dk++) { const r = (gi + di) * 1e6 + gk + dk; if (m.has(r) && !seen.has(r)) { seen.add(r); st.push(r); } }
      }
      const area = n * cell * cell;
      if (area < minArea) continue;
      const kind = Object.entries(kinds).sort((a, b) => b[1] - a[1])[0][0];
      out.push({ x: +((sx / n + 0.5) * cell + off.x).toFixed(1), z: +((sz / n + 0.5) * cell + off.z).toFixed(1), area: +area.toFixed(1), dy: +dy.toFixed(3), kind });
    }
    return out.sort((a, b) => b.area - a.area);
  };
  const visible = group(hits.visible), shared = group(hits.shared);
  const res = { visible, shared, area: { visible: +visible.reduce((a, p) => a + p.area, 0).toFixed(1), shared: +shared.reduce((a, p) => a + p.area, 0).toFixed(1) } };
  if (o.cells) res.cells = { ...hits, cell, key: (x, z) => (Math.floor((x - off.x) / cell) + 5e5) * 1e6 + Math.floor((z - off.z) / cell) + 5e5 }; // per lattice cell (bake frame)
  return res;
}

/**
 * Check any baked map: build its world headless as a city's game does (MapWorld, flat ground) and list its overlaps.
 * Needs the DOM shim (test/helpers/dom-shim.mjs) loaded first.
 * @param {string} path  a city.json
 * @param {{ prepare?: (map: object) => object | void, roads?: object, cell?: number, tol?: number, minArea?: number, after?: (world: any) => any }} [o]
 *   prepare: the city's own map step before the world is built (Atlanta: prepareAtlanta); roads: the MapWorld `roads`
 *   options its game passes (Atlanta: { cut: true }); after: run on the world once its overlaps are read
 * @returns {Promise<ReturnType<typeof roadOverlaps>>}
 */
export async function checkMapOverlaps(path, o = {}) {
  const fs = await import('node:fs');
  const THREE = await import('three');
  const { MapWorld } = await import('@vibe/engine/world');
  let map = JSON.parse(fs.readFileSync(path, 'utf8'));
  if (o.prepare) map = o.prepare(map) || map;
  const world = new MapWorld({ scene: new THREE.Scene(), renderer: null, ...hills({ map, farlandUrl: false }), traffic: false, streaming: false, physics: false, roads: o.roads });
  await world.load(() => {});
  const r = roadOverlaps(world, o);
  if (o.after) await o.after(world);
  return r;
}

/** One line of counts, then the largest visible places. */
export function formatOverlaps(name, r, list = 15) {
  const by = (l) => Object.entries(l.reduce((a, p) => ((a[p.kind] = (a[p.kind] || [0, 0])), (a[p.kind][0]++), (a[p.kind][1] += p.area), a), {})).map(([k, [n, m]]) => `${k} ${n}/${Math.round(m)} m2`).join(', ');
  const out = [`${name}: visible ${r.visible.length} places, ${r.area.visible} m2 (${by(r.visible) || 'none'}); shared (plain, same colour) ${r.shared.length} places, ${r.area.shared} m2`];
  for (const p of r.visible.slice(0, list)) out.push(`  ${String(p.area).padStart(7)} m2  dy ${p.dy.toFixed(3)}  ${p.kind.padEnd(6)}  bake (${p.x}, ${p.z})`);
  return out.join('\n');
}

// node --import ./test/helpers/dom-shim.mjs tools/road-overlaps.mjs <city.json>... [--prepare=<module>:<export>] [--cut] [--list=N] [--json=f]
if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2), paths = args.filter((a) => !a.startsWith('--'));
  const opt = (k, d) => { const a = args.find((q) => q.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
  const list = +opt('list', 15), json = opt('json', null), pre = opt('prepare', null), all = {};
  let prepare;
  if (pre) { const [m, e] = pre.split(':'); prepare = (await import((await import('node:path')).resolve(m)))[e]; }
  const log = console.log;
  for (const k of ['info', 'log', 'warn']) console[k] = () => {};
  for (const path of paths) {
    const r = await checkMapOverlaps(path, { prepare, roads: args.includes('--cut') ? { cut: true } : undefined });
    all[path] = r;
    log(formatOverlaps(path, r, list));
  }
  if (json) (await import('node:fs')).writeFileSync(json, JSON.stringify(all));
}
