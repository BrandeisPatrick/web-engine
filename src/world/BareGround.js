// The bare ground of the verge class (Verge.js): concrete, gravel, rough grass and the trees of the open ground, by the
// map's land use, the buildings near and the roads' clearance (docs/WORLD_STANDARD.md section 8, figures in standard.js
// VERGE and LAND). Plain data in and out and no three.js, so a Web Worker runs the same code (load.worker.js): it reads
// 1 m of raster over the whole map, a second of Atlanta's load.
//   const { data, grav, rough, own, plant } = bareGround(landUse(world, grid));   (landUse: Verge.js, what it reads)
// Building density and road clearance come through sum tables of the raster, kept as a band of rows (memory with the
// box's width).
import { releaseArray } from '../core/arrays.js';
import { PagedRaster } from '../physics/spatial.js';
import { VERGE as V, LAND } from './standard.js';
import { mulberry32 } from './geom.js';

/**
 * Scan the 1 m raster once for the three land tests: the cells of any building
 * (12 bits, a box is smaller than BAND squared), of buildings that pave the
 * ground round them, which a house with a garden does not (11 bits, boxes up to
 * 45 m), and of roads (9 bits, boxes up to 22 m). The integral image can overflow,
 * but subtracting its four corners modulo 2^32 recovers the exact packed
 * counts for a box. Only the last BAND rows need to be kept.
 */
const BAND = 64;
const built = (n) => n & 4095, paves = (n) => (n >>> 12) & 2047, road = (n) => n >>> 23;
function sumTable(r, bits) {
  const W = r.w + 1, T = new Uint32Array(W * BAND), line = new Uint8Array((r.w + 3) & ~3), four = new Uint32Array(line.buffer); // four: its cells four at a time (most of a map's box is empty)
  const worth = Uint32Array.from({ length: 256 }, (_, v) => (v & bits.building ? (v & bits.garden ? 1 : 4097) : 0) + (v & bits.road ? 8388608 : 0));
  let n = 0; // rows 0 .. n - 1 of the table made (row k: the cells above row k of the raster), the last BAND of them kept
  const row = (k) => {
    if (k < n - BAND) n = 0;
    for (; n <= k; n++) {
      const o = (n % BAND) * W, p = ((n + BAND - 1) % BAND) * W;
      if (!n) { T.fill(0, o, o + W); continue; }
      let s = 0;
      r.row(n - 1, line);
      for (let i = 0; i < r.w; i += 4) {
        const a = o + i + 1, b = p + i + 1, e = Math.min(4, r.w - i);
        if (e === 4 && !four[i >> 2]) { T[a] = T[b] + s; T[a + 1] = T[b + 1] + s; T[a + 2] = T[b + 2] + s; T[a + 3] = T[b + 3] + s; }
        else for (let j = 0; j < e; j++) { s += worth[line[i + j]]; T[a + j] = T[b + j] + s; }
      }
    }
    return (k % BAND) * W;
  };
  const cl = (v, n) => Math.max(0, Math.min(n, v));
  /** The table's rows at the bottom and top of the boxes of this radius along z: good while no taller box is asked for. */
  const rows = (z, radius) => {
    const k0 = cl(Math.floor((z - radius - r.minZ) / r.res), r.h), k1 = cl(Math.floor((z + radius - r.minZ) / r.res), r.h);
    if (k1 - k0 >= BAND) throw new Error(`sumTable: a box ${k1 - k0} rows tall (at most ${BAND - 1})`);
    return { a: row(k0), c: row(k1), radius };
  };
  const at = (x, { a, c, radius }) => {
    const i0 = cl(Math.floor((x - radius - r.minX) / r.res), r.w), i1 = cl(Math.floor((x + radius - r.minX) / r.res), r.w);
    return T[c + i1] - T[a + i1] - T[c + i0] + T[a + i0];
  };
  return { rows, at, count: (x, z, radius) => at(x, rows(z, radius)) };
}

/** Fill rings (even-odd: holes included) into the grid g of nx x nz cells of C m from (x0, z0) with v. */
function fillCells(g, nx, nz, x0, z0, C, rings, v) {
  let a = Infinity, b = -Infinity;
  for (const r of rings) for (const p of r) { a = Math.min(a, p[1]); b = Math.max(b, p[1]); }
  for (let k = Math.max(0, Math.floor((a - z0) / C)); k < Math.min(nz, Math.ceil((b - z0) / C)); k++) {
    const z = z0 + (k + 0.5) * C, xs = [];
    for (const r of rings) for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; if ((p[1] > z) !== (q[1] > z)) xs.push(p[0] + ((z - p[1]) * (q[0] - p[0])) / (q[1] - p[1])); }
    xs.sort((m, n) => m - n);
    for (let j = 0; j + 1 < xs.length; j += 2)
      for (let i = Math.max(0, Math.ceil((xs[j] - x0) / C - 0.5)); i < Math.min(nx, Math.ceil((xs[j + 1] - x0) / C - 0.5)); i++) g[k * nx + i] = v;
  }
}

/** Smooth value noise in 0..1 over cells of s m (the woods' clumps). */
function clumps(x, z, s) {
  const h = (i, k) => { let q = Math.imul(i, 374761393) ^ Math.imul(k, 668265263); q = Math.imul(q ^ (q >>> 13), 1274126177); return ((q ^ (q >>> 16)) >>> 0) / 4294967296; };
  const u = x / s, v = z / s, i = Math.floor(u), k = Math.floor(v), f = u - i, g = v - k, a = f * f * (3 - 2 * f), e = g * g * (3 - 2 * g);
  return (h(i, k) * (1 - a) + h(i + 1, k) * a) * (1 - e) + (h(i, k + 1) * (1 - a) + h(i + 1, k + 1) * a) * e;
}

/**
 * The bare ground by its land use (section 8), a byte a cell: `data` concrete (built-up blocks and the aprons), `grav`
 * gravel, `rough` rough grass, `own` the ground it says something about (drawn as the verge whatever the land class's
 * urban weight), and `plant` the trees of its open ground: [[x, z, park kind]].
 * @param {any} use  Verge.js landUse's (from another thread: the raster's plain copy)
 */
export function bareGround({ grid: { x0, z0, nx, nz, C }, bounds: b, mapped, uses, aprons = [], covers, rails, outline, within, raster, bits }) {
  const kinds = Object.keys(LAND), VA = LAND.vacant, r = raster && !raster.row ? Object.assign(Object.create(PagedRaster.prototype), raster) : raster; // (a copy from another thread)
  const data = new Uint8Array(nx * nz), grav = new Uint8Array(nx * nz), rough = new Uint8Array(nx * nz), own = new Uint8Array(nx * nz);
  const use = new Uint8Array(nx * nz), plant = [], rnd = mulberry32(911);
  for (const u of uses) fillCells(use, nx, nz, x0, z0, C, u.rings, u.kind + 1);
  // covered: parks, car parks, plazas, water, and 4 m either side of a track
  for (const o of covers) fillCells(use, nx, nz, x0, z0, C, o, 255);
  for (const p of rails) for (let s = 0; s + 1 < p.length; s++) {
    const [ax, az] = p[s], [bx, bz] = p[s + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 2);
    for (let j = 0; j <= n; j++) for (const [di, dk] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const i = Math.floor((ax + (bx - ax) * j / n - x0) / C) + di, k = Math.floor((az + (bz - az) * j / n - z0) / C) + dk;
      if (i >= 0 && k >= 0 && i < nx && k < nz) use[k * nx + i] = 255;
    }
  }
  // (a tip of a park narrower than a cell holds no cell's middle: each tree is held against the outlines themselves)
  const boxes = covers.map((o) => { const X = o[0].map((p) => p[0]), Z = o[0].map((p) => p[1]); return [Math.min(...X), Math.max(...X), Math.min(...Z), Math.max(...Z)]; });
  const holds = (o, x, z) => { let c = false; for (const q of o) for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > z) !== (q[j][1] > z) && x < ((q[j][0] - q[i][0]) * (z - q[i][1])) / (q[j][1] - q[i][1]) + q[i][0]) c = !c; return c; };
  const covered = (x, z) => boxes.some((B, i) => x > B[0] && x < B[1] && z > B[2] && z < B[3] && holds(covers[i], x, z));
  const { count, rows, at } = r ? sumTable(r, bits) : { count: () => 0, rows: () => null, at: () => 0 };
  const D = V.block.radius, full = V.block.density * (2 * D) ** 2;
  // Scan the outline at the same cell centres the loop will query. The spare
  // channel is overwritten below, avoiding a map-sized temporary allocation.
  if (outline) fillCells(own, nx, nz, x0, z0, C, outline, 1);
  for (let k = 0; k < nz; k++) for (let i = 0, z = z0 + (k + 0.5) * C, far = rows(z, VA.clear), block = rows(z, D), foot = rows(z, V.foot); i < nx; i++) { // (the tallest boxes first)
    const c = k * nx + i, x = x0 + (i + 0.5) * C, near = paves(at(x, block));
    const inside = outline ? own[c] !== 0 : !within || within(x, z);
    own[c] = 0;
    if (near && (near >= full || paves(at(x, foot)))) data[c] = 255;
    if (!mapped || !inside || use[c] === 255 || x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) continue;
    const kind = use[c] ? kinds[use[c] - 1] : built(at(x, far)) ? null : 'vacant';
    if (!kind) continue;
    const L = LAND[kind];
    own[c] = 255;
    if (L.apron && paves(count(x,z,L.apron))) data[c] = 255;
    if (L.gravel) grav[c] = 255;
    if (kind === 'vacant' && !road(count(x,z,VA.mown))) rough[c] = 255;
    if (!L.tree || data[c] || road(count(x,z,L.road)) || built(count(x,z,2))) continue;
    let edge = false; // no tree in a cell beside a park, car park, plaza, water or track (its crown would stand over it)
    for (let dk = -1; dk <= 1; dk++) for (let di = -1; di <= 1; di++) if (use[Math.min(nz - 1, Math.max(0, k + dk)) * nx + Math.min(nx - 1, Math.max(0, i + di))] === 255) edge = true;
    if (edge) continue;
    if (rnd() < L.tree * C * C * (kind !== 'vacant' ? 1 : clumps(x, z, VA.clump) > VA.share ? 1 : 0.06)) {
      const p = [x + (rnd() - 0.5) * C, z + (rnd() - 0.5) * C, L.mix];
      if (!covered(p[0], p[1])) plant.push(p);
    }
  }
  for (const p of aprons) for (const a of [data, own]) fillCells(a, nx, nz, x0, z0, C, [p], 255);
  releaseArray(use);
  return { data, grav, rough, own, plant };
}
