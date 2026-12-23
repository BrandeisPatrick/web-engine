// Terrain: real elevation heightfield + the ground surface the world is built on + polygon draping.
//
// `Terrain` loads a terrain.json (contract below; baked by tools/bake-terrain.mjs from AWS Terrarium tiles):
// heights in MSL metres, stored in the city.json BAKE frame. MapWorld shifts all map data by
// `world.offset` so spawn is (0,0); call `setOffset(world.offset)` and query in WORLD coordinates.
// Water stays a flat plane at the world's water level (-0.6 by default), so terrain y == metres above sea level.
//   terrain.json: { origin: [x0, z0], cell, nx, nz, h: Int16 decimetres row-major (z rows, then x),
//                   outer?: { origin, cell, nx, nz, h } coarse grid, source?, datum?, frame? }
// or the same grids packed (terrain-codec.js), a file ending in .bin or .bin.gz. With `smooth` set there the heights
// between the grid's points follow a quadratic spline, so that a hill has no creases along the grid's lines.
//
// `GroundSurface` is the height field the visible ground is actually built from: a nested lattice
// (5 m in the detailed district, 10 m over the filler ring, 20 m to the horizon) initialised from the
// terrain, with ground-level road corridors flattened to their smoothed centre-line profile (flat
// cross-slope, gentle intersections). It is sampled with the SAME two-triangles-per-cell interpolation
// the ground mesh uses, so heightAt() is exactly the rendered ground. Once attached
// (`terrain.attachSurface`) Terrain.heightAt returns the surface; Terrain.rawHeightAt the plain DEM.
// `CutSurface` is a cutting's open ground (Cutting.js) the surface answers inside: its outline and its floor lattice,
// paged (a PagedRaster of heights, pages only along the lowered freeway). `sampleLevel(level, x, z, top?)` samples a
// lattice level (a paged one with `top`); `groundQuery(world.groundData())` answers the world's ground in a Worker.
import * as THREE from 'three';
import { clamp, landPoly, landAt } from './geom.js';
import { PagedRaster } from '../physics/spatial.js';
import { decodeTerrain } from './terrain-codec.js';

const smooth01 = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

export class Terrain {
  constructor() {
    this.ready = false;
    this.offset = { x: 0, z: 0 };
    this.fine = null;   // {x0,z0,cell,nx,nz,h:Float32Array (metres)}
    this.outer = null;
    this.surface = null;
    this.info = null;
  }

  /** Fetch terrain.json. Never throws: on failure the terrain stays flat (heightAt -> 0). */
  async load(url) {
    try {
      if (!url) {
        const base = (import.meta.env && import.meta.env.BASE_URL) || '/';
        url = `${base}map/terrain.json`;
      }
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      if (/\.bin(\.gz)?(?:[?#]|$)/i.test(url)) this.setGrids(await unpack(new Uint8Array(await res.arrayBuffer())));
      else this.setData(await res.json());
    } catch (e) {
      console.warn('[Terrain] terrain.json unavailable, using flat ground:', e.message || e);
      this.ready = false;
    }
    return this;
  }

  setData(j) {
    const grid = (g) => {
      if (!g || !Array.isArray(g.h) || !(g.nx > 1) || !(g.nz > 1) || g.h.length !== g.nx * g.nz) return null;
      const h = new Float32Array(g.h.length);
      for (let i = 0; i < h.length; i++) h[i] = g.h[i] / 10;
      return { x0: g.origin[0], z0: g.origin[1], cell: g.cell, nx: g.nx, nz: g.nz, h, x1: g.origin[0] + (g.nx - 1) * g.cell, z1: g.origin[1] + (g.nz - 1) * g.cell };
    };
    this.fine = grid(j);
    this.outer = grid(j.outer);
    this.info = { source: j.source, datum: j.datum, frame: j.frame };
    this.ready = !!(this.fine || this.outer);
  }

  /** Packed grids (terrain-codec.js decodeTerrain). */
  setGrids({ fine, outer, info, smooth = false }) {
    const grid = (g) => g && { ...g, h: Float32Array.from(g.h, (v) => v / 10), x1: g.x0 + (g.nx - 1) * g.cell, z1: g.z0 + (g.nz - 1) * g.cell };
    this.fine = grid(fine); this.outer = grid(outer); this.info = info || {}; this.smooth = smooth;
    this.ready = !!(this.fine || this.outer);
    return this;
  }

  setOffset(o) { this.offset = { x: (o && o.x) || 0, z: (o && o.z) || 0 }; }
  attachSurface(s) { this.surface = s; }

  /** DEM height (MSL metres, bilinear, clamped at the edges) at WORLD (x,z). 0 when not loaded. */
  rawHeightAt(x, z) {
    if (!this.ready) return 0;
    const bx = x + this.offset.x, bz = z + this.offset.z;
    const F = this.fine, O = this.outer, bilinear = this.smooth ? spline : linear;
    if (F && bx >= F.x0 && bx <= F.x1 && bz >= F.z0 && bz <= F.z1) {
      const hf = bilinear(F, bx, bz);
      if (!O) return hf;
      // blend into the coarse grid over the last 150 m so there is no seam at the fine-grid edge
      const e = Math.min(bx - F.x0, F.x1 - bx, bz - F.z0, F.z1 - bz);
      if (e >= 150) return hf;
      return bilinear(O, bx, bz) + (hf - bilinear(O, bx, bz)) * smooth01(e / 150);
    }
    if (O) return bilinear(O, bx, bz);
    return bilinear(F, bx, bz);
  }

  /** rawHeightAt on n x n points `step` apart from WORLD (x0, z0), row by row into `out`: many times faster than one by one. */
  fill(x0, z0, step, n, out) {
    const F = this.fine, O = this.outer, bx = x0 + this.offset.x, bz = z0 + this.offset.z, w = (n - 1) * step;
    if (this.ready && this.smooth) {
      if (F && bx >= F.x0 + 150 && bx + w <= F.x1 - 150 && bz >= F.z0 + 150 && bz + w <= F.z1 - 150) return splines(F, bx, bz, step, n, out);
      if (O && (!F || bx > F.x1 || bx + w < F.x0 || bz > F.z1 || bz + w < F.z0)) return splines(O, bx, bz, step, n, out);
    }
    for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) out[k * n + i] = this.rawHeightAt(x0 + i * step, z0 + k * step);
    return out;
  }

  /** Ground height at WORLD (x,z): the built ground surface when attached, else the DEM; 0 if not loaded. */
  heightAt(x, z) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return 0;
    if (this.surface) return this.surface.heightAt(x, z);
    return this.rawHeightAt(x, z);
  }

  /** Unit normal of heightAt at (x,z) written to out ({x,y,z} or THREE.Vector3). */
  normalAt(x, z, out = { x: 0, y: 1, z: 0 }) {
    if (this.surface) { const n = this.surface.normalAt(x, z); out.x = n[0]; out.y = n[1]; out.z = n[2]; return out; }
    const e = 4;
    const dx = (this.heightAt(x + e, z) - this.heightAt(x - e, z)) / (2 * e);
    const dz = (this.heightAt(x, z + e) - this.heightAt(x, z - e)) / (2 * e);
    const l = Math.hypot(dx, 1, dz);
    out.x = -dx / l; out.y = 1 / l; out.z = -dz / l;
    return out;
  }
}

/** A gzipped file's bytes (a server that sets Content-Encoding has unzipped it already) as terrain grids. */
async function unpack(bytes) {
  if (bytes[0] === 31 && bytes[1] === 139) bytes = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  return decodeTerrain(bytes);
}

/** Quadratic B-spline over the grid's points: no creases, and never past the heights round it. */
function spline(G, x, z) {
  const fx = (x - G.x0) / G.cell, fz = (z - G.z0) / G.cell, h = G.h, n = G.nx;
  const i = clamp(Math.round(fx), 1, n - 2), k = clamp(Math.round(fz), 1, G.nz - 2), a = clamp(fx - i, -0.5, 0.5), b = clamp(fz - k, -0.5, 0.5);
  const u0 = 0.5 * (0.5 - a) * (0.5 - a), u1 = 0.75 - a * a, u2 = 0.5 * (0.5 + a) * (0.5 + a), r = k * n + i;
  return 0.5 * (0.5 - b) * (0.5 - b) * (u0 * h[r - n - 1] + u1 * h[r - n] + u2 * h[r - n + 1])
    + (0.75 - b * b) * (u0 * h[r - 1] + u1 * h[r] + u2 * h[r + 1])
    + 0.5 * (0.5 + b) * (0.5 + b) * (u0 * h[r + n - 1] + u1 * h[r + n] + u2 * h[r + n + 1]);
}

/** spline() on a square lattice: the weights along x are the same for every row, those along z for every column. */
function splines(G, x0, z0, step, n, out) {
  const h = G.h, nx = G.nx, c = G.cell, at = new Int32Array(n), U = new Float64Array(n * 3);
  for (let i = 0; i < n; i++) {
    const f = (x0 + i * step - G.x0) / c, j = clamp(Math.round(f), 1, nx - 2), a = clamp(f - j, -0.5, 0.5);
    at[i] = j; U[i * 3] = 0.5 * (0.5 - a) * (0.5 - a); U[i * 3 + 1] = 0.75 - a * a; U[i * 3 + 2] = 0.5 * (0.5 + a) * (0.5 + a);
  }
  const lo = at[0] - 1, hi = at[n - 1] + 1, row = new Float64Array(hi - lo + 1);
  for (let k = 0; k < n; k++) {
    const f = (z0 + k * step - G.z0) / c, j = clamp(Math.round(f), 1, G.nz - 2), b = clamp(f - j, -0.5, 0.5), r = j * nx;
    const v0 = 0.5 * (0.5 - b) * (0.5 - b), v1 = 0.75 - b * b, v2 = 0.5 * (0.5 + b) * (0.5 + b);
    for (let i = lo; i <= hi; i++) row[i - lo] = v0 * h[r - nx + i] + v1 * h[r + i] + v2 * h[r + nx + i];
    for (let i = 0, o = k * n; i < n; i++, o++) { const q = at[i] - lo; out[o] = U[i * 3] * row[q - 1] + U[i * 3 + 1] * row[q] + U[i * 3 + 2] * row[q + 1]; }
  }
  return out;
}

function linear(G, x, z) {
  const fx = (x - G.x0) / G.cell, fz = (z - G.z0) / G.cell;
  const i = clamp(Math.floor(fx), 0, G.nx - 2), k = clamp(Math.floor(fz), 0, G.nz - 2);
  const tx = clamp(fx - i, 0, 1), tz = clamp(fz - k, 0, 1);
  const h = G.h, r = k * G.nx + i;
  const a = h[r], b = h[r + 1], c = h[r + G.nx], d = h[r + G.nx + 1];
  return (a + (b - a) * tx) * (1 - tz) + (c + (d - c) * tx) * tz;
}

// ====================================================================== ground surface
/**
 * Nested lattice height field. levels: [{minX,minZ,maxX,maxZ,cell}] finest first; each cell must be
 * twice the previous one. Rects are snapped outward to the next coarser cell so every finer level's
 * boundary lies on coarser lattice lines (no T-junction cracks: boundary vertices are made linear).
 * Each cell is split along its (x0,z0)-(x1,z1) diagonal.
 */
export class GroundSurface {
  constructor(terrain, levels, { minHeight = 0 } = {}) {
    this.terrain = terrain;
    this.minHeight = minHeight;
    const L = levels.map((l) => ({ ...l }));
    for (let i = 0; i < L.length; i++) {
      const snap = i + 1 < L.length ? L[i + 1].cell : L[i].cell;
      const l = L[i];
      if (i > 0) { // contain the finer level
        const f = L[i - 1];
        l.minX = Math.min(l.minX, f.x0); l.minZ = Math.min(l.minZ, f.z0); l.maxX = Math.max(l.maxX, f.x1); l.maxZ = Math.max(l.maxZ, f.z1);
      }
      l.x0 = Math.floor(l.minX / snap) * snap; l.z0 = Math.floor(l.minZ / snap) * snap;
      l.x1 = Math.ceil(l.maxX / snap) * snap; l.z1 = Math.ceil(l.maxZ / snap) * snap;
      l.nx = Math.round((l.x1 - l.x0) / l.cell) + 1; l.nz = Math.round((l.z1 - l.z0) / l.cell) + 1;
      l.h = new Float32Array(l.nx * l.nz);
      l.index = i;
    }
    this.levels = L;
  }

  /** Terrain height used before corridors (clamped so land never dips to the water). */
  baseAt(x, z) { return Math.max(this.minHeight, this.terrain.rawHeightAt(x, z)); }

  init() {
    for (const l of this.levels) {
      for (let k = 0; k < l.nz; k++) for (let i = 0; i < l.nx; i++) l.h[k * l.nx + i] = this.baseAt(l.x0 + i * l.cell, l.z0 + k * l.cell);
    }
  }

  /**
   * Flatten ground-level road corridors. list: [{pts:[[x,z],...], hs:[h...], core, blend}]. Vertices
   * within `core` metres of a centre line take the line's height (weighted average where corridors
   * overlap); the weight fades to 0 over the next `blend` metres.
   */
  applyCorridors(list) {
    for (const l of this.levels) {
      const N = l.nx * l.nz;
      const sw = new Float32Array(N), swh = new Float32Array(N), mw = new Float32Array(N);
      const c = l.cell;
      for (const C of list) {
        const P = C.pts, H = C.hs, core = C.core, R = C.core + C.blend;
        for (let s = 0; s + 1 < P.length; s++) {
          const ax = P[s][0], az = P[s][1], bx = P[s + 1][0], bz = P[s + 1][1];
          const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
          if (L2 < 1e-6) continue;
          const i0 = Math.max(0, Math.ceil((Math.min(ax, bx) - R - l.x0) / c)), i1 = Math.min(l.nx - 1, Math.floor((Math.max(ax, bx) + R - l.x0) / c));
          const k0 = Math.max(0, Math.ceil((Math.min(az, bz) - R - l.z0) / c)), k1 = Math.min(l.nz - 1, Math.floor((Math.max(az, bz) + R - l.z0) / c));
          if (i0 > i1 || k0 > k1) continue;
          const ha = H[s], hb = H[s + 1];
          for (let k = k0; k <= k1; k++) {
            const z = l.z0 + k * c;
            for (let i = i0; i <= i1; i++) {
              const x = l.x0 + i * c;
              let t = ((x - ax) * dx + (z - az) * dz) / L2;
              t = t < 0 ? 0 : t > 1 ? 1 : t;
              const px = ax + dx * t - x, pz = az + dz * t - z;
              const d = Math.sqrt(px * px + pz * pz);
              if (d >= R) continue;
              const w = d <= core ? 1 : 1 - smooth01((d - core) / C.blend);
              const j = k * l.nx + i;
              sw[j] += w; swh[j] += w * (ha + (hb - ha) * t);
              if (w > mw[j]) mw[j] = w;
            }
          }
        }
      }
      for (let j = 0; j < N; j++) {
        if (!(sw[j] > 0)) continue;
        const road = swh[j] / sw[j];
        l.h[j] = Math.max(this.minHeight, l.h[j] + (road - l.h[j]) * mw[j]);
      }
    }
  }

  /** Make each finer level's boundary vertices linear between the coarser lattice points (crack-free). */
  finalize() {
    // coarse -> fine, so a finer level copies boundary values that are already final
    for (let li = this.levels.length - 2; li >= 0; li--) {
      const l = this.levels[li], C = this.levels[li + 1];
      const at = (i, k) => k * l.nx + i;
      // even boundary vertices coincide with coarse vertices: copy them, odd ones = average
      const fix = (i, k) => {
        const x = l.x0 + i * l.cell, z = l.z0 + k * l.cell;
        const ci = Math.round((x - C.x0) / C.cell), ck = Math.round((z - C.z0) / C.cell);
        if (Math.abs(C.x0 + ci * C.cell - x) < 1e-6 && Math.abs(C.z0 + ck * C.cell - z) < 1e-6) l.h[at(i, k)] = C.h[ck * C.nx + ci];
      };
      for (let i = 0; i < l.nx; i++) { fix(i, 0); fix(i, l.nz - 1); }
      for (let k = 0; k < l.nz; k++) { fix(0, k); fix(l.nx - 1, k); }
      for (let i = 1; i < l.nx - 1; i += 2) for (const k of [0, l.nz - 1]) l.h[at(i, k)] = (l.h[at(i - 1, k)] + l.h[at(i + 1, k)]) / 2;
      for (let k = 1; k < l.nz - 1; k += 2) for (const i of [0, l.nx - 1]) l.h[at(i, k)] = (l.h[at(i, k - 1)] + l.h[at(i, k + 1)]) / 2;
    }
  }

  /** Height of the ground before any cutting (Cutting.js): the lattice alone. */
  topAt(x, z) { return sampleLevel(this.levelAt(x, z), x, z); }

  levelAt(x, z) {
    const L = this.levels;
    for (let i = 0; i < L.length; i++) { const l = L[i]; if (x >= l.x0 && x <= l.x1 && z >= l.z0 && z <= l.z1) return l; }
    return L[L.length - 1];
  }
  cellAt(x, z) { return this.cut && this.cut.inside(x, z) ? this.cut.level.cell : this.levelAt(x, z).cell; }

  /** Height of the ground mesh at (x,z) (triangle interpolation identical to the mesh): a cutting's floor inside one. */
  heightAt(x, z) { return this.cut && this.cut.inside(x, z) ? this.cut.floorAt(x, z) : sampleLevel(this.levelAt(x, z), x, z); }

  /** Smooth normal (central differences over one lattice cell). */
  normalAt(x, z, out = [0, 1, 0]) {
    const C = this.cut && this.cut.inside(x, z) ? this.cut : null, e = C ? C.level.cell : this.levelAt(x, z).cell, H = C ? (x, z) => C.floorAt(x, z) : (x, z) => this.topAt(x, z);
    const dx = (H(x + e, z) - H(x - e, z)) / (2 * e);
    const dz = (H(x, z + e) - H(x, z - e)) / (2 * e);
    const l = Math.hypot(dx, 1, dz);
    out[0] = -dx / l; out[1] = 1 / l; out[2] = -dz / l;
    return out;
  }
}

/**
 * MapWorld's ground height (_groundAt: the ground surface over land, the water level over the water) from
 * world.groundData(), e.g. in a Worker: the same code on a copy of the same data, so the same heights.
 * @returns {(x: number, z: number) => number}
 */
export function groundQuery(d) {
  const surface = Object.assign(Object.create(GroundSurface.prototype), { levels: d.levels, minHeight: d.minHeight, cut: null });
  if (d.cut) surface.cut = new CutSurface(d.cut, (x, z) => surface.topAt(x, z));
  const raster = d.raster && Object.assign(Object.create(PagedRaster.prototype), d.raster), land = d.land.map(landPoly), piers = d.piers.map(landPoly);
  const terrain = new Terrain(); terrain.attachSurface(surface);
  return (x, z) => (landAt(x, z, raster, d.waterBit, land, piers) ? terrain.heightAt(x, z) : d.water);
}

const COARSE = 64; // m, CutSurface's squares

/**
 * Where the ground is open over a cutting (Cutting.js) and the height of its floor, as plain data a Worker can
 * receive: level ({x0, z0, cell, nx, nz, h}: the floor lattice, sampled like the ground's; h a PagedRaster of heights
 * with pages only near the lowered ways), strips (the outline cut into horizontal bands: z bounds, and per band the x of
 * each crossing edge at its top and bottom, sorted). top(x, z): the ground's height, what a lattice point on no page
 * holds (GroundSurface.topAt).
 */
export class CutSurface {
  constructor(d, top) {
    this.data = d; this.level = { ...d.level, h: Object.assign(Object.create(PagedRaster.prototype), d.level.h) };
    this.z = d.z; this.xa = d.xa; this.xb = d.xb; this.at = d.at; this.top = top;
    this.coarse = this._coarse();
  }
  /**
   * The outline on squares of COARSE m: 0 a square wholly outside it, 2 wholly inside, 1 one an edge comes near. Most
   * questions about a map with a freeway across it are answered here, without its band's edges.
   */
  _coarse() {
    const { z: Z, xa, xb, at } = this, C = COARSE;
    if (Z.length < 2) return null;
    let a = Infinity, b = -Infinity; for (let j = 0; j < xa.length; j++) { a = Math.min(a, xa[j], xb[j]); b = Math.max(b, xa[j], xb[j]); }
    const x0 = Math.floor(a / C) - 1, z0 = Math.floor(Z[0] / C) - 1, nx = Math.floor(b / C) + 2 - x0, nz = Math.floor(Z[Z.length - 1] / C) + 2 - z0, s = new Uint8Array(nx * nz);
    if (!(nx > 0)) return null;
    for (let k = 0; k + 1 < Z.length; k++) for (let j = at[k]; j < at[k + 1]; j++) {
      const i1 = Math.floor((Math.max(xa[j], xb[j]) + 0.5) / C) - x0, k1 = Math.floor((Z[k + 1] + 0.5) / C) - z0;
      for (let q = Math.floor((Z[k] - 0.5) / C) - z0; q <= k1; q++) for (let i = Math.floor((Math.min(xa[j], xb[j]) - 0.5) / C) - x0; i <= i1; i++) s[q * nx + i] = 1;
    }
    for (const g of this.data.rings || []) for (let j = 0; j < g.length; j++) { // (an edge at one z crosses no band: along it too)
      const p = g[j], r = g[(j + 1) % g.length]; if (p[1] !== r[1]) continue;
      for (let q = Math.floor((p[1] - 0.5) / C) - z0; q <= Math.floor((p[1] + 0.5) / C) - z0; q++) for (let i = Math.floor((Math.min(p[0], r[0]) - 0.5) / C) - x0; i <= Math.floor((Math.max(p[0], r[0]) + 0.5) / C) - x0; i++) if (q >= 0 && i >= 0 && q < nz && i < nx) s[q * nx + i] = 1;
    }
    for (let q = 0; q < nz; q++) for (let i = 0; i < nx; i++) if (!s[q * nx + i] && this.inside((x0 + i + 0.5) * C, (z0 + q + 0.5) * C)) s[q * nx + i] = 2;
    // (its own field first: V8 keeps objects of the same first fields as one family, and when another { x0, z0, ... } with
    // fractions came to be, it compiled and threw away the code that reads this one ten thousand times in one load)
    return { squares: s, x0, z0, nx, nz };
  }
  /** True where nothing of a box lies inside the outline, judged by its squares (false: something may). */
  clear(minX, minZ, maxX, maxZ) {
    const G = this.coarse;
    if (!G) return this.z.length < 2;
    const i0 = Math.max(0, Math.floor(minX / COARSE) - G.x0), i1 = Math.min(G.nx - 1, Math.floor(maxX / COARSE) - G.x0);
    for (let q = Math.max(0, Math.floor(minZ / COARSE) - G.z0), e = Math.min(G.nz - 1, Math.floor(maxZ / COARSE) - G.z0); q <= e; q++) for (let i = i0; i <= i1; i++) if (G.squares[q * G.nx + i]) return false;
    return true;
  }
  /** Band index of z, or -1 outside every band. */
  band(z) {
    const Z = this.z;
    if (!(z >= Z[0] && z < Z[Z.length - 1])) return -1;
    let lo = 0, hi = Z.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (Z[m] <= z) lo = m; else hi = m; }
    return lo;
  }
  /** Inside the outline (even-odd over every ring). */
  inside(x, z) {
    const G = this.coarse;
    if (G) {
      const i = Math.floor(x / COARSE) - G.x0, q = Math.floor(z / COARSE) - G.z0;
      if (!(i >= 0 && q >= 0 && i < G.nx && q < G.nz)) return false;
      const s = G.squares[q * G.nx + i];
      if (s !== 1) return s === 2;
    }
    const k = this.band(z);
    if (k < 0) return false;
    const t = (z - this.z[k]) / (this.z[k + 1] - this.z[k]);
    let n = 0;
    for (let j = this.at[k]; j < this.at[k + 1]; j++) if (this.xa[j] + (this.xb[j] - this.xa[j]) * t < x) n++;
    return (n & 1) === 1;
  }
  /** The floor's height at (x, z) (also just outside the outline, where the wall's foot is drawn); lines: MedianFloor.js, evenPaving. */
  floorAt(x, z) { let y = sampleLevel(this.level, x, z, this.top); if (this.lines) for (const l of this.lines) y = l.at(x, z, 0, y); return y; }
}

/**
 * Height of lattice level l at (x, z), its two triangles per cell as the mesh. l.h: the heights, a Float32Array row by
 * row; with `top`, a PagedRaster of them (a point on a page never made holds top(x, z) as a float32).
 */
export function sampleLevel(l, x, z, top) {
  const fx = (x - l.x0) / l.cell, fz = (z - l.z0) / l.cell;
  const i = clamp(Math.floor(fx), 0, l.nx - 2), k = clamp(Math.floor(fz), 0, l.nz - 2);
  const tx = clamp(fx - i, 0, 1), tz = clamp(fz - k, 0, 1);
  let h00, h10, h01, h11;
  if (l.at) { // (TerrainPages.js)
    h00 = l.at(i, k); h10 = l.at(i + 1, k); h01 = l.at(i, k + 1); h11 = l.at(i + 1, k + 1);
  } else if (top) {
    l.h.square(i, k, FOUR, NaN);
    h00 = FOUR[0]; h10 = FOUR[1]; h01 = FOUR[2]; h11 = FOUR[3];
    if (h00 !== h00) h00 = topPoint(l, i, k, top);
    if (h10 !== h10) h10 = topPoint(l, i + 1, k, top);
    if (h01 !== h01) h01 = topPoint(l, i, k + 1, top);
    if (h11 !== h11) h11 = topPoint(l, i + 1, k + 1, top);
  } else {
    const h = l.h, r = k * l.nx + i;
    h00 = h[r]; h10 = h[r + 1]; h01 = h[r + l.nx]; h11 = h[r + l.nx + 1];
  }
  return tx >= tz ? h00 + (h10 - h00) * tx + (h11 - h10) * tz : h00 + (h11 - h01) * tx + (h01 - h00) * tz;
}

const FOUR = new Float64Array(4);
/** The ground's `top` at point (i, k) of a paged level, where no page holds it (NaN: millions of samples at a city's load). */
function topPoint(l, i, k, top) { return Math.fround(top(l.x0 + i * l.cell, l.z0 + k * l.cell)); }

// ====================================================================== draping
// Drape flat map polygons (land, piers, parks, plazas, parking lots, ponds) onto the GroundSurface
// lattice. Cells fully inside a polygon become the lattice's own two triangles (shared vertices);
// cells crossed by the polygon outline are clipped against each of their two triangles
// (Sutherland-Hodgman, polygon vs convex triangle) and re-triangulated, so every emitted triangle
// lies in exactly one planar ground triangle: draped layers are coplanar with the ground mesh.

const TILE = 16; // cells per pre-clip tile (keeps the per-cell clipping input small)

/**
 * @param {GroundSurface} surface
 * @param {Array<[number,number]>} outer  ring [x,z]
 * @param {Array<Array<[number,number]>>} holes
 * @param {number} yOff  added to the ground height
 * @param {{vert:(x:number,y:number,z:number,n:number[])=>number, tri:(a:number,b:number,c:number)=>void}} sink
 *        tri receives indices already wound counter-clockwise seen from above (+Y normal).
 */
export function drapePolygon(surface, outer, holes, yOff, sink) {
  if (!outer || outer.length < 3) return 0;
  holes = (holes || []).filter((h) => h && h.length >= 3);
  const rings = [outer, ...holes];
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of outer) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (z < minZ) minZ = z; if (z > maxZ) maxZ = z; }
  const P = []; // vertex positions emitted (for winding)
  const nrm = [0, 1, 0];
  let tris = 0;
  const emit = (x, y, z) => {
    surface.normalAt(x, z, nrm);
    const idx = sink.vert(x, y, z, nrm);
    P[idx] = [x, z];
    return idx;
  };
  const triUp = (a, b, c) => {
    const pa = P[a], pb = P[b], pc = P[c];
    const cy = (pb[1] - pa[1]) * (pc[0] - pa[0]) - (pb[0] - pa[0]) * (pc[1] - pa[1]);
    if (Math.abs(cy) < 1e-9) return;
    if (cy > 0) sink.tri(a, b, c); else sink.tri(a, c, b);
    tris++;
  };

  const L = surface.levels;
  for (let li = 0; li < L.length; li++) {
    const l = L[li], f = li > 0 ? L[li - 1] : null, c = l.cell;
    const i0 = Math.max(0, Math.floor((minX - l.x0) / c)), i1 = Math.min(l.nx - 2, Math.floor((maxX - l.x0) / c));
    const k0 = Math.max(0, Math.floor((minZ - l.z0) / c)), k1 = Math.min(l.nz - 2, Math.floor((maxZ - l.z0) / c));
    if (i0 > i1 || k0 > k1) continue;
    const W = i1 - i0 + 1;
    const inFiner = (i, k) => {
      if (!f) return false;
      const x = l.x0 + (i + 0.5) * c, z = l.z0 + (k + 0.5) * c;
      return x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1;
    };
    // cells touched by the outline
    const edge = new Set();
    for (const r of rings) {
      for (let a = 0; a < r.length; a++) {
        const p = r[a], q = r[(a + 1) % r.length];
        const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
        const n = Math.max(1, Math.ceil(len / (c * 0.2)));
        for (let s = 0; s <= n; s++) {
          const x = p[0] + ((q[0] - p[0]) * s) / n, z = p[1] + ((q[1] - p[1]) * s) / n;
          const ci = Math.floor((x - l.x0) / c), ck = Math.floor((z - l.z0) / c);
          for (let di = -1; di <= 0; di++) for (let dk = -1; dk <= 0; dk++) {
            // a point on a cell border touches both neighbours
            const ii = ci + di, kk = ck + dk;
            if (di && Math.abs(x - (l.x0 + ci * c)) > 1e-6) continue;
            if (dk && Math.abs(z - (l.z0 + ck * c)) > 1e-6) continue;
            if (ii >= i0 && ii <= i1 && kk >= k0 && kk <= k1) edge.add((kk - k0) * W + (ii - i0));
          }
        }
      }
    }
    // lattice vertices of full cells (shared)
    const vmap = new Map();
    const latV = (i, k) => {
      const key = k * l.nx + i;
      let v = vmap.get(key);
      if (v === undefined) { v = emit(l.x0 + i * c, (l.at ? l.at(i, k) : l.h[key]) + yOff, l.z0 + k * c); vmap.set(key, v); }
      return v;
    };
    const tileCache = new Map();
    const xs = [];
    for (let k = k0; k <= k1; k++) {
      // scanline at the row centre for the inside test of untouched cells
      const zc = l.z0 + (k + 0.5) * c;
      xs.length = 0;
      for (const r of rings) for (let a = 0, b = r.length - 1; a < r.length; b = a++) {
        const za = r[a][1], zb = r[b][1];
        if ((za > zc) !== (zb > zc)) xs.push(r[a][0] + ((zc - za) / (zb - za)) * (r[b][0] - r[a][0]));
      }
      xs.sort((p, q) => p - q);
      let ptr = 0;
      for (let i = i0; i <= i1; i++) {
        const xc = l.x0 + (i + 0.5) * c;
        while (ptr < xs.length && xs[ptr] < xc) ptr++;
        if (inFiner(i, k)) continue;
        if (edge.has((k - k0) * W + (i - i0))) {
          clipCell(l, i, k);
        } else if (ptr & 1) {
          const v00 = latV(i, k), v10 = latV(i + 1, k), v11 = latV(i + 1, k + 1), v01 = latV(i, k + 1);
          triUp(v00, v10, v11); triUp(v00, v11, v01);
        }
      }
    }

    function tileRings(ti, tk) {
      const key = tk * 100000 + ti;
      let t = tileCache.get(key);
      if (t) return t;
      const x0 = l.x0 + ti * TILE * c, z0 = l.z0 + tk * TILE * c, x1 = x0 + TILE * c, z1 = z0 + TILE * c;
      const sq = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
      t = rings.map((r) => clipConvex(r, sq));
      tileCache.set(key, t);
      return t;
    }
    function clipCell(l, i, k) {
      const x0 = l.x0 + i * c, z0 = l.z0 + k * c, x1 = x0 + c, z1 = z0 + c;
      const tr = tileRings(Math.floor(i / TILE), Math.floor(k / TILE));
      if (!tr[0] || tr[0].length < 3) return;
      for (const T of [[[x0, z0], [x1, z0], [x1, z1]], [[x0, z0], [x1, z1], [x0, z1]]]) {
        const o = clipConvex(tr[0], T);
        const ao = Math.abs(area(o));
        if (ao < 1e-4) continue;
        const hs = [];
        let skip = false;
        for (let h = 1; h < tr.length; h++) {
          const hc = clipConvex(tr[h], T);
          const ah = Math.abs(area(hc));
          if (ah < 1e-4) continue;
          if (ah >= ao - 1e-3) { skip = true; break; }
          hs.push(hc);
        }
        if (skip) continue;
        const cont = o.map((p) => new THREE.Vector2(p[0], p[1]));
        const hv = hs.map((h) => h.map((p) => new THREE.Vector2(p[0], p[1])));
        let faces;
        try { faces = THREE.ShapeUtils.triangulateShape(cont, hv); } catch { continue; }
        if (!faces || !faces.length) continue;
        const all = cont.concat(...hv);
        const ids = all.map((p) => emit(p.x, sampleLevel(l, p.x, p.y) + yOff, p.y));
        for (const fc of faces) if (fc[0] < ids.length && fc[1] < ids.length && fc[2] < ids.length) triUp(ids[fc[0]], ids[fc[1]], ids[fc[2]]);
      }
    }
  }
  return tris;
}

/** Sutherland-Hodgman: clip ring (any shape) by a convex polygon. Returns ring (may be empty). */
export function clipConvex(ring, clip) {
  if (!ring || ring.length < 3) return [];
  const s = area(clip) > 0 ? 1 : -1;
  let out = ring;
  for (let e = 0; e < clip.length && out.length; e++) {
    const p = clip[e], q = clip[(e + 1) % clip.length];
    const ex = q[0] - p[0], ez = q[1] - p[1];
    const side = (v) => s * (ex * (v[1] - p[1]) - ez * (v[0] - p[0]));
    const inp = out;
    out = [];
    for (let a = 0; a < inp.length; a++) {
      const A = inp[a], B = inp[(a + 1) % inp.length];
      const sa = side(A), sb = side(B);
      if (sa >= 0) out.push(A);
      if ((sa >= 0) !== (sb >= 0)) {
        const t = sa / (sa - sb);
        out.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]);
      }
    }
  }
  // drop consecutive duplicates
  const res = [];
  for (const p of out) {
    const l = res[res.length - 1];
    if (!l || Math.abs(l[0] - p[0]) > 1e-7 || Math.abs(l[1] - p[1]) > 1e-7) res.push(p);
  }
  while (res.length > 1 && Math.abs(res[0][0] - res[res.length - 1][0]) < 1e-7 && Math.abs(res[0][1] - res[res.length - 1][1]) < 1e-7) res.pop();
  return res.length >= 3 ? res : [];
}

function area(r) {
  let a = 0;
  for (let i = 0, n = r.length; i < n; i++) { const p = r[i], q = r[(i + 1) % n]; a += p[0] * q[1] - q[0] * p[1]; }
  return a / 2;
}

/**
 * Points along segment a->b split wherever it crosses a lattice line of the finest level
 * (x = n*c, z = n*c, x - z = n*c), so a wall top sampled at these points follows the ground exactly.
 */
export function latticeSplit(surface, a, b) {
  const c = surface.levels[0].cell;
  const ts = [0, 1];
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const fam = (v0, dv) => {
    if (Math.abs(dv) < 1e-9) return;
    const lo = Math.min(v0, v0 + dv), hi = Math.max(v0, v0 + dv);
    for (let n = Math.ceil(lo / c); n * c <= hi; n++) { const t = (n * c - v0) / dv; if (t > 1e-6 && t < 1 - 1e-6) ts.push(t); }
  };
  fam(a[0], dx); fam(a[1], dz); fam(a[0] - a[1], dx - dz);
  ts.sort((p, q) => p - q);
  const out = [];
  for (const t of ts) { if (out.length && t - out[out.length - 1][2] < 1e-5) continue; out.push([a[0] + dx * t, a[1] + dz * t, t]); }
  return out;
}
