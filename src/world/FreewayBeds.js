// FreewayBeds: what lies between and beside the carriageways on a cutting's floor (docs/WORLD_STANDARD.md section 5,
// figures in standard.js INTERSTATE), a city's opt-in (MapWorld `roadside: { interstate: true }`; only a map with a
// cutting has any). By rule from the road network, never from coordinates:
//   shoulders   an asphalt strip along both edges of every carriageway and ramp on the floor, out to its barrier
//               (pieces of the road surface: RoadPaving trims them at every other road; RoadMaterial mode -2)
//   regions     the ground a barrier closes off: everything farther than `line` m from any paving, where the room holds
//               a bed. Its outline is the barrier's line, so the barrier follows every edge at one distance, runs on
//               under the bridges, closes to a V where two carriageways meet and ends at a retaining wall: no gap leads
//               a car in, and none of it can stand in a lane, whatever widths the map gives the roads
//   medians     opposite carriageways up to `median` m apart keep the one barrier on their middle line (Roadside.js);
//               where the gap opens wider the region's two sides part from it over `part` m
//   steps       a retaining wall where the floor climbs steeply between two of them (FreewaySteps.js; the wall kit's:
//               MapWorld adds beds.steps' runs to the cutting's)
//   beds        inside a region, `set` m or more off the paving: a kerb, a bank of grass, ground cover or gravel, trees
//               and shrubs; at least `width` m wide, its ends rounded, none under a deck, none by a column
//
//   const beds = buildBeds(world);  // (MapWorld) after net.build(), before the road surface's tiles: planBeds(net, ...)
//   beds.lines      [{ P: [[x, z], ...], closed, style }]  barrier lines, the region on their right (Roadside lays them)
//   beds.trees      [[x, z, kind, its own draws], ...] / beds.shrubs [[x, z, 'shrub', scale, yaw], ...] for Props
//   beds.lift(x, z) the bed's height over the floor (0 outside); beds.region(x, z) m inside a region (< 0 outside)
//   beds.mesh(createBedMaterial(...)) -> one mesh (kerbs and ground), for MeshChunker
//
// How: distance fields (exact lateral distances from the roads' own edges, 1 m lattice, only on the pages the floor
// touches): to the paving, to the walls and other solid things, to the decks overhead and to the columns. A region and
// a bed are level sets of their minimum, opened (eroded, then grown back) by half the least width.
import * as THREE from 'three';
import { RBIT } from './RoadNetwork.js';
import { buildChains, freewayRoads, planMedians } from './Roadside.js';
import { LAWN } from './Ground.js';
import { INTERSTATE as I } from './standard.js';
import { MedianFloor } from './MedianFloor.js';
import { planSteps, stepBoxes } from './FreewaySteps.js';
import { rampFences } from './FreewayFurniture.js';
import { clamp, pointInRing } from './geom.js';
import { DRAW_LATE } from './drawOrder.js';
import { computeBounds } from '../render/Bounds.js';

const FAR = 14; // m the distance fields reach
const hash = (a, b, k) => { let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(k | 0, 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const noise = (x, z, k) => { const i = Math.floor(x), j = Math.floor(z), f = smooth(0, 1, x - i), g = smooth(0, 1, z - j); return (hash(i, j, k) * (1 - f) + hash(i + 1, j, k) * f) * (1 - g) + (hash(i, j + 1, k) * (1 - f) + hash(i + 1, j + 1, k) * f) * g; };

/** Plan the beds of a loading MapWorld (its net built): FreewayBeds, or null without a cutting. */
export function buildBeds(world, { light = false } = {}) {
  const { net, surface } = world, cut = surface && surface.cut;
  if (!cut) return null;
  const freeway = freewayRoads(net), { chains, of } = buildChains(net, freeway);
  const beds = planBeds(net, { cut, top: (x, z) => net.top(x, z), raster: world.raster, chains, of, freeway, light });
  beds.medians = planMedians(net, { chains, of, beds }); // (and beds.median, the floor beside them: before a tile is drawn)
  net.interstate = beds; cut.beds = beds; // (the gores' islands ask the one, at load: Verge.js; the cutting's floor the other, as long as it is played: Cutting.js)
  return beds;
}

const STEP_Q = 126; // the distances play keeps are in steps of 1/126 m (a metre from one point to the next fits a byte)

/** A 1 m lattice over a box, in pages of 64 x 64; `pages` ([i0, k0]) are those that hold some of the floor. */
class Lattice {
  constructor(x0, z0, nx, nz, pages) {
    Object.assign(this, { x0, z0, nx, nz, pages, pw: Math.ceil(nx / 64) });
    this.slot = new Int16Array(this.pw * Math.ceil(nz / 64)).fill(-1); pages.forEach(([i, k], n) => { this.slot[(k >> 6) * this.pw + (i >> 6)] = n; }); // (which page lies there, -1 none)
    this.floor = new Uint8Array(16 * pages.length); // (the blocks of 16 x 16 with floor within 4 m: 1, within 2 m: 2)
  }
  open(i, k) { return this.slot[(k >> 6) * this.pw + (i >> 6)] >= 0; }
  /** Marks in `M` (16 a page) with the bits v the blocks of 16 x 16 that hold a point within r of (i, k). */
  block(M, i, k, r, v = 1) {
    for (let a = -r; a <= r; a += 2 * r) for (let b = -r; b <= r; b += 2 * r) {
      const x = i + a, z = k + b; if (x < 0 || z < 0 || x >= this.nx || z >= this.nz) continue;
      const n = this.slot[(z >> 6) * this.pw + (x >> 6)]; if (n >= 0) M[16 * n + ((z >> 4) & 3) * 4 + ((x >> 4) & 3)] |= v;
    }
  }
}

/** Floats on a Lattice, each page made when first written; `init` elsewhere. */
class Field {
  constructor(B, init) { this.B = B; this.init = init; this.pages = new Array(B.pages.length).fill(null); }
  /** Page n to write to. */
  page(n) { return this.pages[n] || (this.pages[n] = new Float32Array(4096).fill(this.init)); }
  get(i, k) {
    const B = this.B; if (i < 0 || k < 0 || i >= B.nx || k >= B.nz) return this.init;
    const n = B.slot[(k >> 6) * B.pw + (i >> 6)], p = n < 0 ? null : this.pages[n];
    return p === null ? this.init : p[((k & 63) << 6) | (i & 63)];
  }
  set(i, k, v) { this.page(this.B.slot[(k >> 6) * this.B.pw + (i >> 6)])[((k & 63) << 6) | (i & 63)] = v; }
  /** Every number to the steps play keeps it in (Steps; a number over 0 stays over 0): the load and a tile streamed in later read the same, bit for bit. */
  round(q = STEP_Q) { for (const p of this.pages) if (p) for (let j = 0; j < 4096; j++) if (p[j] !== this.init) p[j] = (Math.round(p[j] * q) || (p[j] > 0 ? 1 : 0)) / q; return this; }
  has(i, k) { return i >= 0 && k >= 0 && i < this.B.nx && k < this.B.nz && this.B.open(i, k); }
  /** Whether the page at (i0, k0) or one a step on from it (right, down) holds anything but `init`. */
  wrote(i0, k0) { const { pw, slot } = this.B, p = i0 >> 6, q = k0 >> 6, at = (a, b) => { const n = a < pw && b * pw + a < slot.length ? slot[b * pw + a] : -1; return n >= 0 && this.pages[n] !== null; }; return at(p, q) || at(p + 1, q) || at(p, q + 1) || at(p + 1, q + 1); }
  at(x, z) { return bilinear(this, x, z); }
}

/**
 * A Field of distances for reading only, to 4 mm, what play keeps of it, and of its pages only the blocks of 16 x 16 that
 * `keep(n, block)` names and that hold anything but `init`: a distance changes by at most a metre from one point to the next, so a
 * block kept holds the first of each row in two bytes and the steps along it in one (a block with a jump in it: two each).
 */
class Steps {
  constructor(F, keep, q = STEP_Q) {
    const B = this.B = F.B, at = this.at_ = new Int32Array(16 * B.pages.length).fill(-1), v = new Int16Array(256), all = [], big = []; this.init = F.init; this.q = q; // at_: 2 * its first byte in data, or 2 * its first number in jumps + 1
    F.pages.forEach((p, n) => { if (p) for (let b = 0; b < 16; b++) if (keep(n, b)) {
      const o = (b >> 2) * 1024 + (b & 3) * 16; let any = false, jump = false;
      for (let j = 0; j < 256; j++) { const w = p[o + 64 * (j >> 4) + (j & 15)]; if (w !== F.init) any = true; v[j] = Math.round(clamp(w * q, -32767, 32767)); if (j & 15 && Math.abs(v[j] - v[j - 1]) > 127) jump = true; }
      if (!any) continue;
      if (jump) { at[16 * n + b] = 2 * big.length + 1; for (const w of v) big.push(w); continue; }
      at[16 * n + b] = 2 * all.length;
      for (let k = 0; k < 16; k++) { all.push(v[16 * k] & 255, v[16 * k] >> 8); for (let i = 1; i < 16; i++) all.push(v[16 * k + i] - v[16 * k + i - 1]); }
    } });
    this.data = Int8Array.from(all); this.jumps = Int16Array.from(big);
  }
  get(i, k) {
    const B = this.B; if (i < 0 || k < 0 || i >= B.nx || k >= B.nz) return this.init;
    const n = B.slot[(k >> 6) * B.pw + (i >> 6)], o = n < 0 ? -1 : this.at_[16 * n + ((k >> 4) & 3) * 4 + ((i >> 4) & 3)]; if (o < 0) return this.init;
    if (o & 1) return Math.fround(this.jumps[(o >> 1) + ((k & 15) << 4) + (i & 15)] / this.q);
    const D = this.data, a = (o >> 1) + 17 * (k & 15); let y = (D[a] & 255) | (D[a + 1] << 8); for (let j = i & 15; j > 0; j--) y += D[a + 1 + j];
    return Math.fround(y / this.q);
  }
  at(x, z) { return bilinear(this, x, z); }
}

/** A Field of whole numbers (-1: none) for reading only: each block kept has its own short list of them, a point four bits (eight in a block with more than 16). */
class Listed {
  constructor(F, keep) {
    const B = this.B = F.B, at = this.at_ = new Int32Array(32 * B.pages.length).fill(-1), list = [], data = []; // at_: [first byte * 2 + (1: eight bits), first in the list] of each block
    F.pages.forEach((p, n) => { if (p) for (let b = 0; b < 16; b++) if (keep(n, b)) {
      const o = (b >> 2) * 1024 + (b & 3) * 16, l0 = list.length, is = new Map(), v = new Uint8Array(256);
      for (let k = 0; k < 16; k++) for (let i = 0; i < 16; i++) { const q = p[o + 64 * k + i]; let c = is.get(q); if (c === undefined) { is.set(q, (c = is.size)); list.push(q); } v[16 * k + i] = c; }
      if (is.size === 1 && list[l0] < 0) { list.length = l0; continue; }
      const wide = is.size > 16; at[2 * (16 * n + b)] = 2 * data.length + (wide ? 1 : 0); at[2 * (16 * n + b) + 1] = l0;
      if (wide) for (const c of v) data.push(c); else for (let j = 0; j < 256; j += 2) data.push(v[j] | (v[j + 1] << 4));
    } });
    this.list = Int32Array.from(list); this.data = Uint8Array.from(data);
  }
  /** The rows (n numbers each) of `rows` that are named here, the names renumbered to them. */
  only(rows, n) {
    const is = new Map(), out = [];
    this.list = Int32Array.from(this.list, (q) => { if (q < 0) return q; let c = is.get(q); if (c === undefined) { is.set(q, (c = is.size)); for (let j = 0; j < n; j++) out.push(rows[q * n + j]); } return c; });
    if (is.size < 32768) this.list = Int16Array.from(this.list);
    return Float32Array.from(out);
  }
  get(i, k) {
    const B = this.B; if (i < 0 || k < 0 || i >= B.nx || k >= B.nz) return -1;
    const n = B.slot[(k >> 6) * B.pw + (i >> 6)]; if (n < 0) return -1;
    const h = 2 * (16 * n + ((k >> 4) & 3) * 4 + ((i >> 4) & 3)), o = this.at_[h]; if (o < 0) return -1;
    const j = ((k & 15) << 4) + (i & 15), c = o & 1 ? this.data[(o >> 1) + j] : (this.data[(o >> 1) + (j >> 1)] >> ((j & 1) * 4)) & 15;
    return this.list[this.at_[h + 1] + c];
  }
}

/** The floor in front of walls (a Map: lattice point -> m) for reading only: its points in order, found by halving. */
class Front {
  constructor(M) { const K = [...M.keys()].sort((a, b) => a - b); this.size = K.length; this.k = Int32Array.from(K); this.y = Float32Array.from(K, (q) => M.get(q)); }
  get(q) { const K = this.k; let a = 0, b = K.length - 1; while (a <= b) { const m = (a + b) >> 1; if (K[m] < q) a = m + 1; else if (K[m] > q) b = m - 1; else return this.y[m]; } return undefined; }
}

/** A Field's or its kept form's value between its points. */
function bilinear(F, x, z) {
  const u = x - F.B.x0, w = z - F.B.z0, i = Math.floor(u), k = Math.floor(w), f = u - i, g = w - k;
  return (F.get(i, k) * (1 - f) + F.get(i + 1, k) * f) * (1 - g) + (F.get(i, k + 1) * (1 - f) + F.get(i + 1, k + 1) * f) * g;
}

/** fn(i, k, x, z) for the lattice points of F's pages in a box. */
function each(F, x0, z0, x1, z1, fn) {
  const B = F.B, i0 = Math.max(0, Math.ceil(x0 - B.x0)), i1 = Math.min(B.nx - 1, Math.floor(x1 - B.x0)), k0 = Math.max(0, Math.ceil(z0 - B.z0)), k1 = Math.min(B.nz - 1, Math.floor(z1 - B.z0));
  for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) if (B.open(i, k)) fn(i, k, B.x0 + i, B.z0 + k);
}

/**
 * Lower F (FAR at most everywhere) to the distance from the strip a -> b, its half widths la, ra at a and lb, rb at b
 * (left, right of the way it runs). Row by row, only the points it can reach: FAR past its ends and its widest side.
 */
function strip(F, ax, az, bx, bz, la, ra, lb, rb, own = null, id = 0) {
  const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz); if (L < 1e-6) return;
  const ux = dx / L, uz = dz / L, m = Math.max(la, ra, lb, rb) + FAR, { x0, z0, nx, nz, pw, slot } = F.B, far = FAR + 0.01, wide = m + 0.01;
  const k1 = Math.min(nz - 1, Math.floor(Math.max(az, bz) + m - z0)), left = Math.min(ax, bx) - m, right = Math.max(ax, bx) + m;
  for (let k = Math.max(0, Math.ceil(Math.min(az, bz) - m - z0)); k <= k1; k++) {
    const h = z0 + k - az; let lo = left, hi = right; // (x)
    if (Math.abs(uz) > 1e-6) { const a = ax + (h * ux - wide) / uz, b = ax + (h * ux + wide) / uz; lo = Math.max(lo, Math.min(a, b)); hi = Math.min(hi, Math.max(a, b)); }
    if (Math.abs(ux) > 1e-6) { const a = ax + (-far - h * uz) / ux, b = ax + (L + far - h * uz) / ux; lo = Math.max(lo, Math.min(a, b)); hi = Math.min(hi, Math.max(a, b)); }
    const i1 = Math.min(nx - 1, Math.floor(hi - x0)), row = (k >> 6) * pw, rk = (k & 63) << 6;
    for (let i = Math.max(0, Math.ceil(lo - x0)); i <= i1;) {
      const n = slot[row + (i >> 6)], last = Math.min(i1, i | 63); if (n < 0) { i = last + 1; continue; }
      const page = F.page(n), ids = own && own.page(n);
      for (; i <= last; i++) {
        const w = x0 + i - ax, s = w * ux + h * uz, t = s <= 0 ? 0 : s >= L ? 1 : s / L, lat = w * -uz + h * ux;
        const e = lat >= 0 ? ra + (rb - ra) * t : la + (lb - la) * t, out = Math.abs(lat) - e, past = s < 0 ? -s : s > L ? s - L : 0;
        const d = past > 0 ? (out > 0 ? Math.sqrt(past * past + out * out) : past) : out, c = rk | (i & 63);
        if (d < page[c]) { page[c] = d; if (ids) ids[c] = id; }
      }
    }
  }
}

/** Lower F to the distance from a thin line a -> b. */
const thin = (F, ax, az, bx, bz) => strip(F, ax, az, bx, bz, 0, 0, 0, 0);

/**
 * The level set F > 0 opened by r: eroded by r, grown back, so nothing narrower than 2 r is left and corners are round.
 * Returns a Field whose zero line is the opened outline (F itself deeper than r inside).
 */
function opened(F, r) {
  const B = F.B, G = new Field(B, -1), n = Math.ceil(r + 1);
  F.pages.forEach((P, j) => { if (P) for (let c = 0; c < 4096; c++) if (P[c] > r) G.page(j)[c] = P[c]; });
  const put = (x, z) => { // a point of the eroded outline: the ground within r of it is inside
    for (let k = Math.ceil(z) - n; k <= Math.floor(z) + n; k++) for (let i = Math.ceil(x) - n; i <= Math.floor(x) + n; i++) {
      if (!G.has(i, k) || F.get(i, k) > r) continue;
      const d = r - Math.hypot(i - x, k - z); if (d > G.get(i, k)) G.set(i, k, d);
    }
  };
  for (const [i0, k0] of B.pages) {
    if (!F.wrote(i0, k0)) continue;
    const P = F.pages[B.slot[(k0 >> 6) * B.pw + (i0 >> 6)]], k1 = Math.min(k0 + 64, B.nz), i1 = Math.min(i0 + 64, B.nx);
    if (P === null && !(F.init - r > -2)) continue;
    for (let k = k0, c = 0; k < k1; k++, c = (k - k0) << 6) for (let i = i0; i < i1; i++, c++) {
      const a = (P === null ? F.init : P[c]) - r;
      if (!(a > -2)) continue;
      const b = (P !== null && i < i1 - 1 ? P[c + 1] : F.get(i + 1, k)) - r, d = (P !== null && k < k1 - 1 ? P[c + 64] : F.get(i, k + 1)) - r;
      if (a > 0 !== b > 0) put(i + a / (a - b), k);
      if (a > 0 !== d > 0) put(i, k + a / (a - d));
    }
  }

  return G;
}

/** The connected parts of F > 0: part(list of [i, k]) -> keep it? Those not kept are set to -1. Returns their count. */
function parts(F, keep) {
  const B = F.B, seen = new Field(B, 0), st = []; let n = 0;
  B.pages.forEach(([pi, pk], p) => { const P = F.pages[p]; if (P) for (let k0 = pk; k0 < Math.min(pk + 64, B.nz); k0++) for (let i0 = pi, c = (k0 & 63) << 6; i0 < Math.min(pi + 64, B.nx); i0++, c++) {
    if (!(P[c] > 0) || seen.get(i0, k0)) continue;
    const cells = []; st.push(i0, k0); seen.set(i0, k0, 1);
    while (st.length) {
      const k = st.pop(), i = st.pop(); cells.push(i, k);
      for (let j = 0; j < 4; j++) { const a = i + (j === 0 ? 1 : j === 1 ? -1 : 0), b = k + (j === 2 ? 1 : j === 3 ? -1 : 0); if (F.has(a, b) && F.get(a, b) > 0 && !seen.get(a, b)) { seen.set(a, b, 1); st.push(a, b); } }
    }
    if (keep(cells)) n++; else for (let j = 0; j < cells.length; j += 2) F.set(cells[j], cells[j + 1], -1);
  } });
  return n;
}

/**
 * The zero line of F on a lattice of `step` cells: polylines with the inside (F > 0) on their right, seen from above
 * with x east and z south; closed ones repeat no point ({ P: [[x, z]], closed }).
 */
export function outline(F, step = 1) {
  const B = F.B, S = new Map(), W = B.nx + 2, key = (i, k, e) => (k * W + i) * 2 + e, at = new Map();
  const cell = (i, k) => {
    const v = [F.get(i, k), F.get(i + step, k), F.get(i + step, k + step), F.get(i, k + step)];
    const c = (v[0] > 0 ? 1 : 0) | (v[1] > 0 ? 2 : 0) | (v[2] > 0 ? 4 : 0) | (v[3] > 0 ? 8 : 0);
    if (!c || c === 15) return;
    const E = [key(i, k, 0), key(i + step, k, 1), key(i, k + step, 0), key(i, k, 1)]; // top, right, bottom, left
    const pt = (e) => {
      if (at.has(E[e])) return;
      const [a, b] = [[0, 1], [1, 2], [3, 2], [0, 3]][e], t = v[a] / (v[a] - v[b]);
      at.set(E[e], e === 0 ? [i + t * step, k] : e === 1 ? [i + step, k + t * step] : e === 2 ? [i + t * step, k + step] : [i, k + t * step]);
    };
    const seg = (a, b) => { pt(a); pt(b); S.set(E[a], E[b]); };
    // the inside on the right of a -> b (x right, z down: right of (dx, dz) is (-dz, dx))
    const mid = v[0] + v[1] + v[2] + v[3] > 0;
    switch (c) {
      case 1: seg(0, 3); break; case 2: seg(1, 0); break; case 4: seg(2, 1); break; case 8: seg(3, 2); break;
      case 3: seg(1, 3); break; case 6: seg(2, 0); break; case 12: seg(3, 1); break; case 9: seg(0, 2); break;
      case 14: seg(3, 0); break; case 13: seg(0, 1); break; case 11: seg(1, 2); break; case 7: seg(2, 3); break;
      case 5: if (mid) { seg(0, 1); seg(2, 3); } else { seg(0, 3); seg(2, 1); } break;
      case 10: if (mid) { seg(3, 0); seg(1, 2); } else { seg(1, 0); seg(3, 2); } break;
    }
  };
  for (const [i0, k0] of B.pages) if (F.wrote(i0, k0)) for (let k = k0; k < k0 + 64; k += step) for (let i = i0; i < i0 + 64; i += step) cell(i, k);
  const into = new Set(S.values()), out = [], done = new Set();
  const walk = (s, closed) => { const P = []; for (let e = s; e !== undefined && !done.has(e); e = S.get(e)) { done.add(e); const p = at.get(e); P.push([B.x0 + p[0], B.z0 + p[1]]); } if (P.length > 1) out.push({ P, closed }); };
  for (const s of S.keys()) if (!into.has(s)) walk(s, false);
  for (const s of S.keys()) if (!done.has(s)) walk(s, true);
  return out;
}

/** A polyline drawn with as few points as stay within tol of it. */
function simple(P, tol) {
  const keep = new Uint8Array(P.length); keep[0] = keep[P.length - 1] = 1;
  const st = [0, P.length - 1];
  while (st.length) {
    const b = st.pop(), a = st.pop(), dx = P[b][0] - P[a][0], dz = P[b][1] - P[a][1], L2 = dx * dx + dz * dz || 1e-9;
    let m = -1, md = tol * tol;
    for (let i = a + 1; i < b; i++) { const t = clamp(((P[i][0] - P[a][0]) * dx + (P[i][1] - P[a][1]) * dz) / L2, 0, 1), d = (P[i][0] - P[a][0] - dx * t) ** 2 + (P[i][1] - P[a][1] - dz * t) ** 2; if (d > md) { md = d; m = i; } }
    if (m > 0) { keep[m] = 1; st.push(a, m, m, b); }
  }
  return P.filter((_, i) => keep[i]);
}

/**
 * Plan the shoulders, regions and beds of a cutting's floor (see the header); registers the shoulders with net.paving.
 * @param {any} net  the built RoadNetwork
 * @param {{ cut: any, top: (x: number, z: number) => number, raster?: any, chains: any[], of: Map<any, any>, freeway?: Set<any> | null, light?: boolean }} o
 *   chains, of: Roadside's freeway chains; light: a phone's (no shrubs, fewer trees, a coarser bed mesh)
 */
export function planBeds(net, { cut, top, raster = null, chains, of, freeway = null, light = false }) {
  const t0 = performance.now(), floor = (x, z) => cut.floorAt(x, z);
  // ---- the lattice: pages of 64 m that hold some of the floor
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const R of cut.data.rings) for (const [x, z] of R) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const G = cut.level; // (on the floor's own lattice: a bed lies parallel to it)
  x0 = G.x0 + G.cell * (Math.floor((x0 - G.x0) / G.cell) - 4); z0 = G.z0 + G.cell * (Math.floor((z0 - G.z0) / G.cell) - 4);
  const nx = Math.ceil(x1 - x0) + 9, nz = Math.ceil(z1 - z0) + 9, pw = Math.ceil(nx / 64), pages = [];
  const rim = new Uint8Array(pw * Math.ceil(nz / 64)); // (a page the outline stays 8 m clear of is all floor or none: one point tells)
  for (const R of cut.data.rings) for (let j = 0; j < R.length; j++) {
    const a = R[j], b = R[(j + 1) % R.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 8));
    for (let t = 0; t <= n; t++) {
      const x = a[0] + (b[0] - a[0]) * t / n - x0, z = a[1] + (b[1] - a[1]) * t / n - z0;
      for (let q = Math.max(0, (z - 16) >> 6); q <= (z + 16) >> 6 && q * 64 < nz; q++) for (let p = Math.max(0, (x - 16) >> 6); p <= Math.min(pw - 1, (x + 16) >> 6); p++) rim[q * pw + p] = 1;
    }
  }
  for (let q = 0; q * 64 < nz; q++) for (let p = 0; p < pw; p++) {
    let hit = false;
    if (!rim[q * pw + p]) hit = cut.inside(x0 + p * 64 + 32, z0 + q * 64 + 32); else
    for (let k = -4; k <= 68 && !hit; k += 6) for (let i = -4; i <= 68 && !hit; i += 6) hit = cut.inside(x0 + p * 64 + i, z0 + q * 64 + k);
    if (hit) pages.push([p * 64, q * 64]);
  }
  const B = new Lattice(x0, z0, nx, nz, pages);

  // ---- distances: to the paving (negative in it), to walls and solid things, to the outline where no wall stands, to
  // the decks overhead, to the columns
  const paveF = new Field(B, FAR), solid = new Field(B, FAR), rimF = new Field(B, FAR), deckF = new Field(B, FAR), lowF = new Field(B, FAR), pierF = new Field(B, FAR), own = new Field(B, -1);
  const ph = Math.ceil(nz / 64), by = new Uint8Array((pw + 2) * (ph + 2)); for (const [i, k] of pages) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) by[((k >> 6) + b) * (pw + 2) + (i >> 6) + a] = 1;
  const S = I.sample, near = (x, z) => { const i = (Math.round(x - x0) >> 6) + 1, k = (Math.round(z - z0) >> 6) + 1; return i >= 0 && k >= 0 && i < pw + 2 && k < ph + 2 && by[k * (pw + 2) + i] === 1; }; // (on a page or beside one)
  const refs = []; // [chain, sample]: whose edge a lattice point lies nearest
  for (const ch of chains) for (let a = 0; a < ch.n - 1; a += S) {
    const b = Math.min(ch.n - 1, a + S);
    if (!near(ch.x[a], ch.z[a])) continue;
    if (ch.dk[a] > I.foot && ch.dk[b] > I.foot) continue; // (a deck: from the deck hash, below)
    refs.push([ch, a]);
    let [l0, r0, l1, r1] = [ch.eL[a], ch.eR[a], ch.eL[b], ch.eR[b]]; // (a step in the width where two roads meet: the wider all along)
    if (Math.abs(l0 - l1) > 0.4) l0 = l1 = Math.max(l0, l1); if (Math.abs(r0 - r1) > 0.4) r0 = r1 = Math.max(r0, r1);
    strip(paveF, ch.x[a], ch.z[a], ch.x[b], ch.z[b], l0, r0, l1, r1, own, refs.length - 1);
  }
  for (const sg of net.segHash.segs) { // the other roads on the floor, painted gores, and a deck's foot
    if (!near(sg.ax, sg.az) && !near(sg.bx, sg.bz)) continue;
    const o = of.get(sg.road); if (o && sg.hw >= sg.road.st.hw - 0.01) continue;
    if (Math.min(sg.ha - floor(sg.ax, sg.az), sg.hb - floor(sg.bx, sg.bz)) > I.head) continue; // (a street beside the cutting)
    let up = false; // (a street on ground left standing in a median, between its two bridges)
    for (const t of [0, 0.25, 0.5, 0.75, 1]) { const x = sg.ax + (sg.bx - sg.ax) * t, z = sg.az + (sg.bz - sg.az) * t; if (cut.inside(x, z) && sg.ha + (sg.hb - sg.ha) * t - floor(x, z) > 1.5) up = true; }
    if (up) continue;
    strip(paveF, sg.ax, sg.az, sg.bx, sg.bz, sg.hw, sg.hw, sg.hw, sg.hw);
  }
  const decks = [...net.deckHash.segs, ...(net.railDeckHash ? net.railDeckHash.segs : [])];
  for (const sg of decks) {
    if (!near(sg.ax, sg.az) && !near(sg.bx, sg.bz)) continue;
    const c = Math.min(sg.ha - floor(sg.ax, sg.az), sg.hb - floor(sg.bx, sg.bz)), hw = sg.hw + 0.4;
    if (c < I.foot) strip(paveF, sg.ax, sg.az, sg.bx, sg.bz, sg.hw, sg.hw, sg.hw, sg.hw);
    else { strip(deckF, sg.ax, sg.az, sg.bx, sg.bz, hw, hw, hw, hw); if (c < I.head) strip(lowF, sg.ax, sg.az, sg.bx, sg.bz, hw, hw, hw, hw); } // (too low to drive under: no region there, its barrier runs past)
  }
  for (const ring of cut.data.rings) for (let j = 0; j < ring.length; j++) {
    const a = ring[j], b = ring[(j + 1) % ring.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / 4));
    for (let q = 0; q < n; q++) {
      const p = [a[0] + (b[0] - a[0]) * q / n, a[1] + (b[1] - a[1]) * q / n], r = [a[0] + (b[0] - a[0]) * (q + 1) / n, a[1] + (b[1] - a[1]) * (q + 1) / n], mx = (p[0] + r[0]) / 2, mz = (p[1] + r[1]) / 2;
      thin(top(mx, mz) - floor(mx, mz) > I.wall ? solid : rimF, p[0], p[1], r[0], r[1]);
    }
  }
  for (const b of net.piers) if (near(b[0], b[4])) { const r = (b[2] - b[0]) / 2, z = (b[4] + b[5]) / 2; strip(pierF, b[0] + 0.01, z, b[2] - 0.01, z, (b[5] - b[4]) / 2, (b[5] - b[4]) / 2, (b[5] - b[4]) / 2, (b[5] - b[4]) / 2); void r; }
  pages.forEach(([i0, k0], n) => { // outside the floor: solid
    const edge = rim[(k0 >> 6) * pw + (i0 >> 6)] === 1, k1 = Math.min(k0 + 64, nz), i1 = Math.min(i0 + 64, nx);
    let S = solid.pages[n], R = rimF.pages[n];
    for (let k = k0; k < k1; k++) for (let i = i0, c = (k & 63) << 6, z = z0 + k; i < i1; i++, c++) {
      const x = x0 + i;
      if (edge && !cut.inside(x, z)) { S ||= solid.page(n); R ||= rimF.page(n); S[c] = -Math.min(S[c], FAR); R[c] = -Math.min(R[c], FAR); continue; }
      if (!(i & 1) && !(k & 1)) { B.block(B.floor, i, k, 4); B.block(B.floor, i, k, 2, 2); }
      if (raster && raster.any(x, z, 1, RBIT.BUILDING | RBIT.WATER)) { S ||= solid.page(n); S[c] = Math.min(S[c], 0); }
    }
  });

  // ---- medians up to I.median m wide: one barrier on the middle line, no region; where the gap opens the region's
  // sides part from that line over I.part m
  const gapF = new Field(B, FAR); let singleM = 0;
  for (const ch of chains) {
    if (ch.link) continue;
    const gap = new Float32Array(ch.n).fill(Infinity);
    for (let i = 0; i < ch.n; i++) {
      if (ch.dk[i] > I.foot || !near(ch.x[i], ch.z[i])) continue;
      const lx = ch.x[i] + ch.dz[i] * ch.eL[i], lz = ch.z[i] - ch.dx[i] * ch.eL[i];
      for (let u = 1; u < I.median + 22; u++) {
        const px = lx + ch.dz[i] * u, pz = lz - ch.dx[i] * u, a = Math.round(px - x0), b = Math.round(pz - z0), d = paveF.get(a, b);
        if (solid.get(a, b) < 0) break;
        if (d > 0) continue;
        const o = own.get(a, b); if (o < 0) break;
        const [c2, j] = refs[o]; if (c2 === ch) { if (u < 3) continue; break; }
        if (c2.link || c2.dx[j] * ch.dx[i] + c2.dz[j] * ch.dz[i] > -0.7) break;
        gap[i] = u + d; break; // (d <= 0: back to the edge)
      }
    }
    for (let i = 0; i < ch.n; i++) {
      if (!(gap[i] < I.median + 22)) continue;
      let w = 0; // the half width the region may have here: none in a narrow median, opening out after it
      if (gap[i] > I.median) { let k = 1; for (; k <= I.part; k++) if (gap[i - k] <= I.median || gap[i + k] <= I.median) break; if (k > I.part) continue; w = (gap[i] / 2 - I.line) * smooth(0, 1, k / I.part); } else singleM++;
      const m = ch.eL[i] + gap[i] / 2;
      for (let u = -gap[i] / 2 - 1; u <= gap[i] / 2 + 1; u += 0.5) {
        const a = Math.round(ch.x[i] + ch.dz[i] * (m + u) - x0), b = Math.round(ch.z[i] - ch.dx[i] * (m + u) - z0);
        if (!gapF.has(a, b)) continue;
        const off = Math.abs((x0 + a - ch.x[i]) * ch.dz[i] - (z0 + b - ch.z[i]) * ch.dx[i] - m), v = w - off;
        if (v < gapF.get(a, b)) gapF.set(a, b, w > 0 ? v : Math.min(v, -0.5));
      }
    }
  }

  // ---- walls where the floor climbs steeply beside a carriageway: solid from their face back to the bank's top
  const sideOf = (x, z) => { const o = own.get(Math.round(x - x0), Math.round(z - z0)); if (o < 0) return 1; const [ch, j] = refs[o]; return !ch.link && (x - ch.x[j]) * -ch.dz[j] + (z - ch.z[j]) * ch.dx[j] < 0 ? -1 : 1; };
  const front = new Map(); // (the floor in front of a wall, by lattice point: level up to its foot)
  const wallIn = 0.3; // m a region and a bed run on behind a wall's face
  const bedAt = (i, k) => Math.min(paveF.get(i, k) - I.set, Math.min(solid.get(i, k), lowF.get(i, k)) + wallIn, rimF.get(i, k) - I.rim - 0.7, gapF.get(i, k) - 0.7, deckF.get(i, k) - I.under, pierF.get(i, k) - I.pier);
  const planted = (x, z) => { // whether a bed will lie there: in the ground wide enough for one (opened, below)
    const i = Math.round(x - x0), k = Math.round(z - z0), w = I.width / 2; if (!(bedAt(i, k) > 0)) return false;
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const v = bedAt(i + a, k + b); if (v > w && v * v > a * a + b * b) return true; }
    return false;
  };
  const steps = planSteps({ chains, near, floor, cut, top, paveF, side: sideOf,
    planted });
  if (steps.length) { // (the paving's own height up to its wall: what the wheels, the road and the floor's pieces read)
    const flat = new MedianFloor(); (cut.lines ||= []).push(flat);
    for (const { pave: P } of steps) flat.add(P.map(([x, z, nx, nz, y], k) => [x, z, nx, nz, y, NaN, 3.5, k && k + 1 < P.length ? 1 : 0]));
  }
  for (const { run, cap } of steps) for (let k = 0; k + 1 < run.length; k++) {
    const [a, b, c, d] = [run[k], run[k + 1], cap[k], cap[k + 1]]; thin(solid, a[0], a[1], b[0], b[1]);
    each(solid, Math.min(a[0], b[0]) - 4, Math.min(a[1], b[1]) - 4, Math.max(a[0], b[0]) + 4, Math.max(a[1], b[1]) + 4, (i, k2, x, z) => {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / (L * L), v = (x - a[0]) * a[4] + (z - a[1]) * a[5], q = k2 * nx + i, y = a[2] + (b[2] - a[2]) * clamp(t, 0, 1); // (v: m in front of the face)
      if (t > -0.35 && t < 1.35 && v > -1.1 && v < 3.6 && !(front.get(q) <= y)) front.set(q, Math.fround(y));
    });
    each(solid, Math.min(a[0], b[0], c[2], d[2]), Math.min(a[1], b[1], c[3], d[3]), Math.max(a[0], b[0], c[2], d[2]), Math.max(a[1], b[1], c[3], d[3]), (i, k2, x, z) => {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / (L * L), v = -((x - a[0]) * a[4] + (z - a[1]) * a[5]); // (v: m behind the face)
      if (t < 0 || t > 1 || v < 0) return;
      const w = Math.hypot(c[2] - c[0], c[3] - c[1]) * (1 - t) + Math.hypot(d[2] - d[0], d[3] - d[1]) * t; if (v < w) solid.set(i, k2, -Math.max(0.05, Math.min(v, FAR)));
    });
  }
  stepBoxes(steps, net.walls);

  // ---- regions and beds
  const reg0 = new Field(B, -1), bed0 = new Field(B, -1);
  const none = new Float32Array(4096).fill(FAR); // (a page nothing was written to)
  pages.forEach(([i0, k0], n) => {
    const at = (F) => F.pages[n] || none, P = at(paveF), S = at(solid), L = at(lowF), R = at(rimF), G = at(gapF), C = at(pierF), D = at(deckF), k1 = Math.min(k0 + 64, nz), i1 = Math.min(i0 + 64, nx);
    let reg = null, bed = null;
    for (let k = k0; k < k1; k++) for (let i = i0, q = (k & 63) << 6; i < i1; i++, q++) {
      const p = P[q]; if (p < 0.5) continue;
      const w = Math.min(S[q], L[q]); if (w < -1) continue;
      const r = R[q], g = G[q], c = C[q];
      let v = Math.min(Math.min(p - I.line, w + wallIn), Math.min(r - I.rim, g));
      if (c < 1.2 && p > 0.9) v = Math.max(v, Math.min(0.55 - c, p - 0.75, w + wallIn)); // (out round a column that stands nearer the road)
      if (!reg) { reg = reg0.page(n); bed = bed0.page(n); }
      reg[q] = v;
      bed[q] = Math.min(Math.min(p - I.set, w + wallIn, r - I.rim - 0.7), Math.min(g - 0.7, D[q] - I.under, c - I.pier)); // (bedAt)
    }
  });
  const bedF = opened(bed0, I.width / 2);
  const bedN = parts(bedF, (c) => c.length / 2 >= I.area);
  const regF = opened(reg0, I.sliver);
  const regN = parts(regF, (c) => { for (let j = 0; j < c.length; j += 2) if (bedF.get(c[j], c[j + 1]) > 0) return true; return false; });
  bedF.pages.forEach((P, n) => { const R = regF.pages[n]; if (P) for (let q = 0; q < 4096; q++) if (P[q] > 0 && !(R && R[q] > 0)) P[q] = -1; });

  // ---- the barrier's lines: the regions' outlines, but not along a wall
  const lines = [];
  const behind = (x, z) => steps.some(({ run, cap }) => run.some((a, k) => { // on the level ground behind such a wall, at one of its ends: the upper road reaches it
    const b = run[k + 1]; if (!b || Math.abs(a[0] - x) + Math.abs(a[1] - z) > 40) return false;
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / L, v = -((x - a[0]) * a[4] + (z - a[1]) * a[5]);
    return t > (k ? 0 : -1.5) && t < L + (k + 2 < run.length ? 0 : 1.5) && v > wallIn + 0.3 && v < Math.hypot(cap[k][2] - cap[k][0], cap[k][3] - cap[k][1]) + 1.5;
  }));
  for (const L of outline(regF)) {
    const P = L.P, n = P.length, ok = P.map(([x, z]) => solid.at(x, z) > 0.05 || behind(x, z));
    const wantC = P.map(([x, z]) => { // concrete along the left of a main carriageway (a median), a rail elsewhere
      const o = own.get(Math.round(x - x0), Math.round(z - z0)); if (o < 0) return 0;
      const [ch, j] = refs[o]; return !ch.link && (x - ch.x[j]) * -ch.dz[j] + (z - ch.z[j]) * ch.dx[j] < 0 ? 1 : 0;
    });
    // a style holds for 20 m at least: the majority round each point
    const st = wantC.map((_, i) => { let s = 0; for (let k = -20; k <= 20; k++) s += (L.closed ? wantC[(i + k + n) % n] : wantC[clamp(i + k, 0, n - 1)]) ? 1 : -1; return s > 0 ? 1 : 0; });
    const from = L.closed ? Math.max(0, ok.findIndex((v, i) => !v || st[i] !== st[(i + n - 1) % n])) : 0, tot = L.closed ? n + 1 : n;
    for (let q = 0; q < tot;) { // (a piece of a few metres takes the style of the longer one beside it: too short to stand alone, it would leave a gap)
      if (!ok[(from + q) % n]) { q++; continue; }
      const S = []; while (q < tot && ok[(from + q) % n]) { const v = st[(from + q) % n], l = S[S.length - 1]; if (l && l.v === v) l.b = ++q; else S.push({ v, a: q, b: ++q }); }
      S.forEach((g, k) => { if (g.b - g.a >= 8) return; const o = [S[k - 1], S[k + 1]].filter(Boolean).sort((x, y) => (y.b - y.a) - (x.b - x.a))[0]; if (o) for (let j = g.a; j < g.b; j++) st[(from + j) % n] = o.v; });
    }
    let run = null;
    const end = () => { if (run && run.P.length > 3) { let l = 0; for (let i = 1; i < run.P.length; i++) l += Math.hypot(run.P[i][0] - run.P[i - 1][0], run.P[i][1] - run.P[i - 1][1]); if (l > 2.5) { run.P = simple(run.P, 0.04); run.length = l; lines.push(run); } } run = null; };
    for (let q = 0; q < tot; q++) {
      const i = (from + q) % n;
      if (!ok[i]) { end(); continue; }
      if (run && run.style !== st[i]) { run.P.push(P[i]); end(); }
      if (!run) run = { P: [], style: st[i] };
      run.P.push(P[i]);
    }
    end();
  }

  // the upper carriageway's barrier along the top of such a wall, where no region has one
  let stepM = 0;
  for (const { run, high } of steps) {
    for (let k = 1; k < run.length; k++) stepM += Math.hypot(run[k][0] - run[k - 1][0], run[k][1] - run[k - 1][1]);
    let P = [];
    const end = () => {
      if (P.length > 4) {
        const back = (q) => { const w = run.reduce((m, p) => (Math.hypot(p[0] - q[0], p[1] - q[1]) < Math.hypot(m[0] - q[0], m[1] - q[1]) ? p : m)); return !(regF.at(q[0], q[1]) > -0.95) && Math.hypot(w[0] - q[0], w[1] - q[1]) < 12 ? [[w[0], w[1]]] : []; }; // (a free end turns back to the wall)
        P = [...back(P[0]), ...P, ...back(P[P.length - 1])];
        let l = 0; for (let i = 1; i < P.length; i++) l += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); lines.push({ P: simple(P, 0.05), closed: false, style: 1, length: l });
      }
      P = [];
    };
    for (const q of [...high, null]) if (q && !(regF.at(q[0], q[1]) > -0.1)) P.push(q); else end(); // (up to the line of a region it meets: no gap between the two)
  }

  const frames = new Float32Array(7 * refs.length); // x, z (from the lattice's corner), dx, dz, s, eL, eR of each piece of edge
  refs.forEach(([ch, i], j) => frames.set([ch.x[i] - x0, ch.z[i] - z0, ch.dx[i], ch.dz[i], i, ch.eL[i], ch.eR[i]], 7 * j));
  for (const F of [solid, bedF, paveF, deckF]) F.round();
  const beds = new FreewayBeds({ frames, B, net, cut, paveF, solid, deckF, pierF, own, bedF, regF, lines, light, front, chains, of, freeway });
  shoulders(net, chains, near, beds);
  beds.steps = steps; beds.twins = []; beds.twinM = twins(net, chains, of, beds.twins);
  beds.fences = rampFences(net, chains);
  beds.plant(raster);
  let area = 0; for (const P of bedF.pages) if (P) for (let q = 0; q < 4096; q++) if (P[q] > 0) area++;
  beds.stats = { beds: bedN, regions: regN, area, lines: lines.length, lineM: Math.round(lines.reduce((s, l) => s + l.length, 0)), singleM, stepM: Math.round(stepM), twinM: beds.twinM, trees: beds.trees.length, shrubs: beds.shrubs.length, ms: Math.round(performance.now() - t0) };
  return beds;
}

// What draws a part of the paving lives as long as the map: the two makers below hold numbers only (a closure made
// among the planning would hold all of it: the chains, their roads and with them the whole road plan).

/**
 * Strip j of `beds.strips` (shoulders): at [x, z, first row], how [rows, own, side, link, s of the first row] each; of a
 * row xz, off (x, z), and by [the way out (/ 32767), the width (/ 4096), + 16384 where the floor bends
 * once across it, negative where more, s off the first row's]. One quad across between two flat rows, else two or four, a
 * flatter row's points on its chords. -> emit(RB)
 */
function shoulderPart(beds, j) {
  return (RB) => {
    const { at, how, xz, by } = beds.strips, ox = at[3 * j], oz = at[3 * j + 1], r0 = at[3 * j + 2], [rows, own, side, link, s0] = how.subarray(5 * j, 5 * j + 5);
    const row = (r) => {
      const W = by[4 * r + 2], d = W < 0 ? 1 : W >= 16384 ? 2 : 4, nx = by[4 * r] / 32767, nz = by[4 * r + 1] / 32767, s = s0 + by[4 * r + 3], x = ox + xz[2 * r], z = oz + xz[2 * r + 1], id = [];
      const w0 = (d === 1 ? -W : W % 16384) / 4096, end = beds.median && w0 > 0 ? beds.median.reach(x, z, nx, nz, w0) : null, w = end ? end.w : w0, half = end ? end.side : 0; // (it ends on the line of a median on a footing)
      const y = (k) => beds.level(x + nx * w * k / 4, z + nz * w * k / 4, half), at0 = [y(0), 0, d < 4 ? y(2) : 0, 0, y(4)];
      if (d === 4) at0[2] = (at0[0] + at0[4]) / 2;
      for (const k of [1, 3]) at0[k] = d === 1 ? y(k) : (at0[k - 1] + at0[k + 1]) / 2;
      const at = (k) => { // its point k / 4 across
        if (id[k] === undefined) { const u = w * k / 4, X = x + nx * u, Z = z + nz * u; id[k] = RB.v(X, at0[k] - I.shoulder.down, Z, u, s, 0, w, own, link ? 0 : 1, -2, -1e5, 0, 1e5, 0, null); }
        return id[k];
      };
      return { w, d, at };
    };
    let last = row(r0);
    for (let r = r0 + 1; r < r0 + rows; r++) {
      const q = row(r), d = Math.min(last.d, q.d);
      if (last.w > 0 || q.w > 0) for (let k = 0; k < 4; k += d) {
        const p0 = last.at(k), p1 = last.at(k + d), q0 = q.at(k), q1 = q.at(k + d);
        if (side > 0) RB.idx.push(p0, p1, q0, p1, q1, q0); else RB.idx.push(p0, q0, p1, p1, q0, q1);
      }
      last = q;
    }
  };
}

/** A piece of a viaduct's paved floor: `D` its rows, ten numbers each (twins). -> emit(RB) */
function twinPart(D) {
  return (RB) => {
    let last = null;
    for (let o = 0; o < D.length; o += 10) {
      const [ax, az, mx, mz, bx, bz, ya, yb, s, w] = D.subarray(o, o + 10);
      const ux = (bx - ax) / w, uz = (bz - az) / w, h = Math.min(I.twin.wall[0], w / 4);
      const v = (x, y, z, u, d) => RB.v(x, y - 0.02, z, u, s, 0, d, 0, 0, -1, -1e5, 0, 1e5, 0, null);
      const A = [v(ax, ya, az, 0, 0), v(mx - ux * h, ya, mz - uz * h, w / 2 - h, 0), v(mx + ux * h, yb, mz + uz * h, w / 2 + h, 0), v(bx, yb, bz, w, 0)];
      if (last) for (const k of [0, 2]) RB.idx.push(last[k], A[k], last[k + 1], last[k + 1], A[k], A[k + 1]);
      last = A;
    }
  };
}

/** Rows of numbers without those on the line between their neighbours (each within 4 cm; [8]: where it is, 32 m apart at most). */
function thinned(rows) {
  const out = [rows[0]];
  for (let a = 0; a < rows.length - 1;) {
    let b = a + 1;
    const on = (c) => { const t = (e) => (rows[e][8] - rows[a][8]) / (rows[c][8] - rows[a][8]); for (let e = a + 1; e < c; e++) if (rows[e].some((v, j) => Math.abs(rows[a][j] + (rows[c][j] - rows[a][j]) * t(e) - v) > 0.04)) return false; return true; };
    while (b + 1 < rows.length && rows[b + 1][8] - rows[a][8] <= 32 && on(b + 1)) b++;
    out.push(rows[b]); a = b;
  }
  return out;
}

/** The asphalt strip along both edges of every carriageway on the floor, out to its barrier: pieces of the road surface. */
function shoulders(net, chains, near, beds) {
  const { solid } = beds, floor = (x, z) => beds.level(x, z), at = [], how = [], xz = [], by = []; // (the strips, shoulderPart)
  const V = net.paving, pc = V.piece(I.shoulder.tier), W = I.shoulder.width, N = 32;
  for (const ch of chains) for (const side of [-1, 1]) for (let a = 0; a < ch.n - 1; a += N) {
    const F = []; let own = 0; // (own: the shoulder inside the paved edge)
    for (let i = a; ; i = Math.min(i + 4, a + N, ch.n - 1)) { // x, z of the edge, the way out, the width, s
      const e = side > 0 ? ch.eR[i] : ch.eL[i], nx = -ch.dz[i] * side, nz = ch.dx[i] * side, x = ch.x[i] + nx * e, z = ch.z[i] + nz * e;
      let w = 0; own = Math.max(own, ch.R[i].st.sh[side > 0 ? 1 : 0]);
      if (near(x, z) && !(ch.dk[i] > I.foot)) { const s = solid.at(x + nx * 0.3, z + nz * 0.3); w = s > 0 ? Math.min(W, s + 0.4) : 0; }
      F.push(x, z, nx, nz, w, i);
      if (i >= Math.min(a + N, ch.n - 1)) break;
    }
    let any = false; for (let j = 4; j < F.length; j += 6) if (F[j] > 0) any = true;
    if (!any) continue;
    for (let r = 1; r + 1 < F.length / 6;) { // a row on the line between its neighbours, floor and all, is left out
      const o = 6 * r, p = o - 6, q = o + 6, t = (F[o + 5] - F[p + 5]) / (F[q + 5] - F[p + 5]), on = (j) => F[p + j] + (F[q + j] - F[p + j]) * t; let flat = F[q + 5] - F[p + 5] <= N && Math.abs(on(4) - F[o + 4]) < 0.1; // (its outer edge may stray 10 cm, by the road 4 cm, in height 3 cm: the apron lies 5 cm lower)
      for (const u of [0, 0.5, 1]) {
        if (!flat) break;
        const at = (j) => [F[j] + F[j + 2] * F[j + 4] * u, F[j + 1] + F[j + 3] * F[j + 4] * u], a = at(p), b = at(q), c = at(o), x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
        flat = Math.hypot(x - c[0], z - c[1]) < 0.04 + 0.06 * u && Math.abs(floor(a[0], a[1]) + (floor(b[0], b[1]) - floor(a[0], a[1])) * t - floor(c[0], c[1])) < 0.03;
      }
      if (flat) F.splice(o, 6); else r++;
    }
    while (F.length > 12 && !(F[4] > 0) && !(F[10] > 0)) F.splice(0, 6); // (rows at either end that draw nothing)
    while (F.length > 12 && !(F[F.length - 2] > 0) && !(F[F.length - 8] > 0)) F.length -= 6;
    const rows = F.length / 6;
    const width = (o) => { // (as kept: how the floor bends across the strip there)
      const [x, z, nx, nz, w] = F.slice(o, o + 5), y = [0, 0.25, 0.5, 0.75, 1].map((t) => floor(x + nx * w * t, z + nz * w * t)), W = Math.round(w * 4096), off = (a, m, b) => Math.abs(y[m] - y[a] - (y[b] - y[a]) * (m - a) / (b - a)) > 0.03;
      return !off(0, 1, 4) && !off(0, 2, 4) && !off(0, 3, 4) ? W : !off(0, 1, 2) && !off(2, 3, 4) ? W + 16384 : -W;
    };
    const g = V.part(pc, shoulderPart(beds, at.length / 3));
    at.push(F[0], F[1], xz.length / 2); how.push(rows, own, side, ch.link ? 1 : 0, F[5]);
    for (let j = 0; j < F.length; j += 6) { xz.push(F[j] - F[0], F[j + 1] - F[1]); by.push(Math.round(F[j + 2] * 32767), Math.round(F[j + 3] * 32767), width(j), F[j + 5] - F[5]); }
    let ax = Infinity, az = Infinity, bx = -Infinity, bz = -Infinity;
    for (let r = 0; r < rows; r++) for (const w of [0, F[6 * r + 4]]) { const x = F[6 * r] + F[6 * r + 2] * w, z = F[6 * r + 1] + F[6 * r + 3] * w; ax = Math.min(ax, x); bx = Math.max(bx, x); az = Math.min(az, z); bz = Math.max(bz, z); }
    V.cover(g, ax, az, bx, bz);
  }
  beds.strips = { at: Float64Array.from(at), how: Float32Array.from(how), xz: Float32Array.from(xz), by: Int16Array.from(by) };
}

/**
 * The paved floor between the two decks of a long viaduct (INTERSTATE.twin): each half level with its own deck, a
 * concrete barrier on the middle line. The decks keep their own barriers, so no car drives on it. Returns m laid; the
 * runs' rows go into `out` for the barrier and the undersides (FreewayBeds.geometry: the paving's surfaces only face up).
 */
function twins(net, chains, of, out) {
  const T = I.twin, V = net.paving, pc = V.piece(I.shoulder.tier), STEP = 4; let total = 0;
  const deckY = (R, x, z) => { let y = NaN, d = 2; net.deckHash.forEachNear(x, z, 1.5, (sg, t, lat) => { const e = Math.abs(lat) - sg.hw; if (sg.road === R && e < d) { d = e; y = sg.ha + (sg.hb - sg.ha) * t; } }); return y; };
  for (const ch of chains) {
    if (ch.link) continue;
    const row = (i) => { // [edge, middle and the other edge (x, z), the two heights], or null
      if (!(ch.dk[i] > 1)) return null;
      const nx = ch.dz[i], nz = -ch.dx[i], x = ch.x[i] + nx * ch.eL[i], z = ch.z[i] + nz * ch.eL[i], ya = deckY(ch.R[i], x, z);
      if (!(ya === ya)) return null;
      let P = null, g = 0;
      const on = (u, R = null) => { let hit = null; net.deckHash.forEachNear(x + nx * u, z + nz * u, 0, (sg) => { const o = of.get(sg.road); if (hit || !o || o.ch === ch || o.ch.link || (R && sg.road !== R)) return; const l = Math.hypot(sg.bx - sg.ax, sg.bz - sg.az) || 1; if (((sg.bx - sg.ax) * ch.dx[i] + (sg.bz - sg.az) * ch.dz[i]) / l < -0.85) hit = sg.road; }); return hit; };
      if (on(0)) return null;
      for (let u = 0.5; u <= T.gap[1] + 0.5 && !P; u += 0.5) { P = on(u); g = u; }
      if (!P || of.get(P).ch.id < ch.id) return null; // (laid once, from the first chain)
      for (let k = 0; k < 5 && on(g - 0.1, P); k++) g -= 0.1;
      const yb = deckY(P, x + nx * g, z + nz * g);
      if (g < T.gap[0] || !(Math.abs(yb - ya) < T.step)) return null;
      const lo = Math.min(ya, yb) - T.clear, hi = Math.max(ya, yb) + T.clear;
      for (const q of [0.2, 0.5, 0.8]) { // clear of the ground and of any other road
        const px = x + nx * g * q, pz = z + nz * g * q; let bad = net.gh(px, pz) > Math.min(ya, yb) - 1;
        const see = (sg, t) => { const h = sg.ha + (sg.hb - sg.ha) * t; if (sg.road && sg.road !== P && sg.road !== ch.R[i] && of.get(sg.road)?.ch !== ch && of.get(sg.road)?.ch !== of.get(P).ch && h > lo && h < hi) bad = true; };
        net.segHash.forEachNear(px, pz, 0.5, see); net.deckHash.forEachNear(px, pz, 0.5, see);
        if (bad) return null;
      }
      return [x, z, x + nx * g / 2, z + nz * g / 2, x + nx * g, z + nz * g, ya, yb, i, g];
    };
    let run = [];
    const lay = () => {
      if ((run.length - 1) * STEP >= T.run) out.push(run);
      if ((run.length - 1) * STEP >= T.run) for (let a = 0; a + 1 < run.length; a += 8) {
        const Q = run.slice(a, a + 9); total += (Q.length - 1) * STEP;
        const g = V.part(pc, twinPart(Float64Array.from(thinned(Q).flat())));
        const X = Q.flatMap((q) => [q[0], q[4]]), Z = Q.flatMap((q) => [q[1], q[5]]);
        V.cover(g, Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z));
      }
      run = [];
    };
    for (let i = 0; i < ch.n; i += STEP) { const r = row(i); if (r) run.push(r); else lay(); }
    lay();
  }
  return total;
}

/** The planned beds (see the header). */
export class FreewayBeds {
  constructor(o) { Object.assign(this, o); this.trees = []; this.shrubs = []; this.stats = {}; }

  /**
   * The map's buildings (records { p, h, mh }) a viaduct's paved floor would cut through, claimed (`_lm`: the builder
   * skips them, no collider): the outline reaches under a twin floor and the roof with what stands on it (`roof` m),
   * over the ground `top` at the outline's lowest point, comes up to it. Returns their indices.
   */
  clearUnder(buildings, top) {
    const cell = 16, grid = new Map(), out = [], T = I.twin; // floor points, every 2 m or closer
    for (const Q of this.twins) for (let k = 0; k + 1 < Q.length; k++) for (let t = 0; t < 1; t += 0.5) {
      const a = Q[k], b = Q[k + 1], n = Math.ceil(a[9] / 2);
      for (let j = 0; j <= n; j++) {
        const u = j / n, f = (i) => (a[i] + (a[i + 4] - a[i]) * u) * (1 - t) + (b[i] + (b[i + 4] - b[i]) * u) * t, x = f(0), z = f(1), key = `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
        (grid.get(key) || grid.set(key, []).get(key)).push([x, z, u < 0.5 ? a[6] : a[7]]);
      }
    }
    if (!grid.size) return out;
    buildings.forEach((bd, i) => {
      if (!bd || bd._lm || !bd.p || bd.p.length < 3) return;
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, roof = null;
      for (const [x, z] of bd.p) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
      for (let a = Math.floor(x0 / cell); a <= Math.floor(x1 / cell); a++) for (let c = Math.floor(z0 / cell); c <= Math.floor(z1 / cell); c++) for (const [x, z, y] of grid.get(`${a},${c}`) || []) {
        if (x < x0 || x > x1 || z < z0 || z > z1 || !pointInRing(x, z, bd.p)) continue;
        roof ??= Math.min(...bd.p.map((q) => top(q[0], q[1]))) + (bd.h || 10);
        if (roof + T.roof > y - T.thick) { bd._lm = 'interstate'; out.push(i); return; }
      }
    });
    return out;
  }

  /**
   * The floor's height, level up to the foot of a wall in front of it and, beside a median on a footing (`median`, a
   * MedianFloor: Roadside.js lays it), up to that line; side: which half's height a point on the line has (+1, -1).
   */
  level(x, z, side = 0) {
    const y0 = this.cut.floorAt(x, z), F = this.front, B = this.B, w = F.size ? F.get(Math.round(z - B.z0) * B.nx + Math.round(x - B.x0)) : undefined, y = w < y0 ? w : y0;
    return this.median ? this.median.at(x, z, side, y) : y;
  }

  /** m inside a barrier's region (<= 0 outside). */
  region(x, z) { return this.regF.at(x, z); }
  /** Whether a barrier's line at (x, z), (nx, nz) toward its road, stands part way up a bank: the road lies well above or below. */
  aslope(x, z, nx, nz) { return Math.abs(this.cut.floorAt(x + nx * (I.line - 0.3), z + nz * (I.line - 0.3)) - this.cut.floorAt(x, z)) > 0.9; }
  /** m inside a bed (<= 0 outside). */
  bed(x, z) { return this.bedF.at(x, z); }

  /** The bed's height over the floor h m inside its edge, p m from the nearest paving's kerb line, d m from a deck. */
  _rise(h, p, d) {
    const free = Math.min(p, d);
    return I.kerb.h + I.bank.h * smooth(0.3, I.bank.run, free) * smooth(0, 3, h + (p > h + 0.5 && d > h + 0.5 ? 3 : 0));
  }
  /** The bed's height over the floor at (x, z), 0 outside every bed. */
  lift(x, z) {
    const h = this.bedF.at(x, z);
    return h > 0 ? this._rise(h, this.paveF.at(x, z) - I.set, this.deckF.at(x, z) - I.under) : 0;
  }

  /**
   * How far off the paving something beside a carriageway stands clear behind this region's barrier: the lateral
   * distance (m from the edge at (x, z), out along (nx, nz)), or 0 where no region borders it.
   */
  behind(x, z, nx, nz) {
    for (let u = I.line + 0.4; u <= I.line + 1.4; u += 0.5) if (this.regF.at(x + nx * u, z + nz * u) > 0) return I.line + 1.2;
    return 0;
  }

  /**
   * Per sample of a chain's side (1 right, -1 left): 1 where a region's barrier borders it, less and less over the
   * INTERSTATE.part m before and after (the edge's own rail swings out to meet it there), 0 elsewhere.
   */
  flare(ch, side) {
    const n = ch.n, out = new Float32Array(n), R = I.part;
    for (let i = 0; i < n; i++) {
      const e = side > 0 ? ch.eR[i] : ch.eL[i], nx = -ch.dz[i] * side, nz = ch.dx[i] * side;
      if (!(ch.dk[i] > I.foot) && this.behind(ch.x[i] + nx * e, ch.z[i] + nz * e, nx, nz)) out[i] = 1;
    }
    let d = Infinity; for (let i = 0; i < n; i++) { d = out[i] === 1 ? 0 : d + 1; if (d && d < R) out[i] = Math.max(out[i], 0.99 * (1 - d / R)); }
    d = Infinity; for (let i = n - 1; i >= 0; i--) { d = out[i] === 1 ? 0 : d + 1; if (d && d < R) out[i] = Math.max(out[i], 0.99 * (1 - d / R)); }
    return out;
  }
  /** How far off the edge a rail stands at flare t: from u to the regions' line, clear of the wall. */
  ease(ch, i, side, u, t) {
    const e = side > 0 ? ch.eR[i] : ch.eL[i], w = this.solid.at(ch.x[i] - ch.dz[i] * side * e, ch.z[i] + ch.dx[i] * side * e);
    return Math.max(u, Math.min(u + (I.line - u) * smooth(0, 1, t), w - 0.4));
  }

  /** Trees every 12 to 20 m where a bed is wide, shrubs in groups; none under or beside a deck. */
  plant(raster) {
    const { B, bedF, paveF, deckF, solid, light } = this, T = I.tree, C = T.every[0], put = [];
    const grid = new Map(), key = (x, z) => `${Math.floor(x / 20)},${Math.floor(z / 20)}`;
    const free = (x, z, r) => { const a = Math.floor(x / 20), b = Math.floor(z / 20); for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) for (const p of grid.get(`${a + i},${b + k}`) || []) if ((p[0] - x) ** 2 + (p[1] - z) ** 2 < r * r) return false; return true; };
    for (const [i0, k0] of B.pages) for (let k = k0; k < k0 + 64; k += 4) for (let i = i0; i < i0 + 64; i += 4) {
      const h1 = hash(i, k, 1), h2 = hash(i, k, 2), x = B.x0 + i + h1 * 3, z = B.z0 + k + h2 * 3, p = paveF.at(x, z) - I.set;
      if (bedF.at(x, z) < T.edge || p < T.edge || solid.at(x, z) < 1.6 || deckF.at(x, z) < T.deck) continue;
      const r = C + (T.every[1] - C) * hash(i, k, 3) * (light ? 1.6 : 1);
      if (!free(x, z, r)) continue;
      const q = [x, z]; put.push(q); const g = key(x, z); (grid.get(g) || grid.set(g, []).get(g)).push(q);
      this.trees.push([x, z, 'bed', [4, 5, 6, 7, 8].map((n) => hash(i, k, n))]); // (its own mix, Vegetation.js; its own draws: every other tree of the city stays the one it is without the beds)
    }
    if (light) return;
    const H = I.shrub;
    for (const [i0, k0] of B.pages) for (let k = k0; k < k0 + 64; k += H.every) for (let i = i0; i < i0 + 64; i += H.every) {
      const x = B.x0 + i + hash(i, k, 11) * H.every, z = B.z0 + k + hash(i, k, 12) * H.every;
      if (bedF.at(x, z) < H.edge || noise(x / 26, z / 26, 7) < H.share) continue;
      const n = 2 + Math.floor(hash(i, k, 13) * 3);
      for (let j = 0; j < n; j++) {
        const a = 2.4 * j + 6.28 * hash(i, k, 14), r = j ? 1.1 + 0.8 * hash(i, k, 20 + j) : 0, sx = x + Math.cos(a) * r, sz = z + Math.sin(a) * r;
        if (bedF.at(sx, sz) < 0.7 || solid.at(sx, sz) < 0.6) continue;
        this.shrubs.push([sx, sz, 'shrub', 0.75 + 0.6 * hash(i, k, 30 + j), 6.28 * hash(i, k, 40 + j)]);
      }
    }
  }

  /**
   * The beds' kerbs and ground as one geometry: position, normal, uv (m / 4, as the lawns'), aBed (what grows: 0 grass
   * .. 1 ground cover; gravel 0..1; concrete 0..1). The kerbs and the sheet are its detail (userData.triClass 1: MeshChunker.js TileBatch
   * detailFar draws them near the camera only).
   */
  geometry() {
    const { B, bedF: F, paveF, solid, deckF, light } = this, floor = (x, z) => this.level(x, z), step = 2, K = I.kerb;
    const pos = [], nor = [], uv = [], att = [], idx = [], fine = [], nodes = new Map(), cuts = new Map(), W = B.nx + 2;
    const height = (x, z, h) => floor(x, z) + this._rise(h, paveF.at(x, z) - I.set, deckF.at(x, z) - I.under);
    const v = (x, y, z, n, a) => { pos.push(x, y, z); nor.push(...n); uv.push((x + 0.8 * y) / 4, (z + 0.8 * y) / 4); att.push(...a); return pos.length / 3 - 1; };
    const ground = (x, z, h) => { // a point of the bed's surface: its normal from the heights round it, what grows there
      const e = 1.2, H = (a, b) => height(a, b, Math.max(0, F.at(a, b))), n = [H(x - e, z) - H(x + e, z), 2 * e, H(x, z - e) - H(x, z + e)], l = Math.hypot(...n);
      const steep = smooth(0.94, 0.82, n[1] / l), w = solid.at(x, z), patch = noise(x / 31, z / 31, 3), ivy = Math.max(smooth(3.2, 1.4, w), smooth(0.62, 0.7, patch), steep), grit = Math.max(smooth(0.5, 0.15, h) * 0.8, smooth(0.78, 0.85, noise(x / 23, z / 23, 9)) * (1 - ivy)) * (1 - steep);
      return v(x, height(x, z, h), z, n.map((q) => q / l), [ivy, grit, 0]);
    };
    const node = (i, k) => { const q = k * W + i; let id = nodes.get(q); if (id === undefined) nodes.set(q, (id = ground(B.x0 + i, B.z0 + k, F.get(i, k)))); return id; };
    const cut = (i, k, e) => { // where the outline crosses the lattice edge from (i, k) along x (e 0) or z (e 1)
      const q = (k * W + i) * 2 + e; let id = cuts.get(q);
      if (id === undefined) { const a = F.get(i, k), b = e ? F.get(i, k + step) : F.get(i + step, k), t = clamp(a / (a - b), 0.02, 0.98); cuts.set(q, (id = ground(B.x0 + i + (e ? 0 : t * step), B.z0 + k + (e ? t * step : 0), 0))); }
      return id;
    };
    const kerbV = new Map(); // the outline's points: [inner top, outer top, outer face top, outer face foot]
    const out = (id) => {
      let q = kerbV.get(id); if (q) return q;
      const x = pos[3 * id], y = pos[3 * id + 1], z = pos[3 * id + 2], e = 1; // out along the field's fall
      let gx = F.at(x - e, z) - F.at(x + e, z), gz = F.at(x, z - e) - F.at(x, z + e); const l = Math.hypot(gx, gz) || 1; gx /= l; gz /= l;
      const X = x + gx * K.w, Z = z + gz * K.w, c = [0, 0, 1];
      kerbV.set(id, (q = [v(x, y, z, [0, 1, 0], c), v(X, y, Z, [0, 1, 0], c), v(X, y, Z, [gx, 0, gz], c), v(X, floor(X, Z) - 0.1, Z, [gx, 0, gz], c)]));
      return q;
    };
    const tri = (a, b, c, to = idx) => { // facing up
      const ax = pos[3 * a], az = pos[3 * a + 2]; if ((pos[3 * b + 2] - az) * (pos[3 * c] - ax) - (pos[3 * b] - ax) * (pos[3 * c + 2] - az) > 0) to.push(a, b, c); else to.push(a, c, b);
    };
    for (const [i0, k0] of B.pages) for (let k = k0; k < k0 + 64; k += step) for (let i = i0; i < i0 + 64; i += step) {
      const f0 = F.get(i, k), f1 = F.get(i + step, k), f2 = F.get(i + step, k + step), f3 = F.get(i, k + step), n = (f0 > 0 ? 1 : 0) + (f1 > 0 ? 1 : 0) + (f2 > 0 ? 1 : 0) + (f3 > 0 ? 1 : 0);
      if (!n) continue;
      if (n === 4) { const a = node(i, k), b = node(i + step, k), c = node(i + step, k + step), d = node(i, k + step); tri(a, b, c); tri(a, c, d); continue; }
      const f = [f0, f1, f2, f3], c = f.map((q) => (q > 0 ? 1 : 0)), N = [() => node(i, k), () => node(i + step, k), () => node(i + step, k + step), () => node(i, k + step)];
      const E = [() => cut(i, k, 0), () => cut(i + step, k, 1), () => cut(i, k + step, 0), () => cut(i, k, 1)];
      const rims = [], poly = (list) => { for (let j = 1; j + 1 < list.length; j++) tri(list[0], list[j], list[j + 1]); };
      const split = c[0] === c[2] && c[1] === c[3] && c[0] !== c[1] && f[0] + f[1] + f[2] + f[3] <= 0;
      if (split) { for (let j = 0; j < 4; j++) if (c[j]) { const a = E[(j + 3) % 4](), b = E[j](); poly([a, N[j](), b]); rims.push([b, a]); } } // two corners apart
      else {
        const list = []; let open = -1;
        for (let j = 0; j < 4; j++) { if (c[j]) list.push(N[j]()); if (c[j] !== c[(j + 1) % 4]) { const e = E[j](); if (c[j]) open = e; else if (open >= 0) { rims.push([open, e]); open = -1; } list.push(e); } }
        if (open >= 0) { const j = [0, 1, 2, 3].find((q) => !c[q] && c[(q + 1) % 4]); rims.push([open, E[j]()]); }
        poly(list);
      }
      for (const [a, b] of rims) {
        const wx = (pos[3 * a] + pos[3 * b]) / 2, wz = (pos[3 * a + 2] + pos[3 * b + 2]) / 2; if (solid.at(wx, wz) < 0.45) continue; // (against a wall: none)
        const p = out(a), q = out(b); tri(p[0], p[1], q[1], fine); tri(p[0], q[1], q[0], fine);
        const nx = nor[3 * p[2]], nz = nor[3 * p[2] + 2], ex = pos[3 * q[2]] - pos[3 * p[2]], ez = pos[3 * q[2] + 2] - pos[3 * p[2] + 2]; // its face, seen from outside
        if (ex * nz - ez * nx > 0) fine.push(p[3], q[3], q[2], p[3], q[2], p[2]); else fine.push(p[3], q[2], q[3], p[3], p[2], q[2]);
      }
    }
    void light;
    { // ---- a coarse sheet a little under the floor by a wall or where the floor bends: what a crack between two pieces of paving or at a wall's foot shows
      // the floor every 4 m, each point asked by up to nine squares: kept by pages of 64 m with the exact place it was
      // worked out at (x0 + i is rounded: the same point can come out a hair apart by another way)
      const U = 16, P4 = Math.ceil(B.nx / 64) + 3, seen4 = new Map(), low4 = (x, z) => {
        const i = Math.round((x - B.x0) / 4) + 16, k = Math.round((z - B.z0) / 4) + 16, p = (k >> 4) * P4 + (i >> 4), q = 3 * (((k & 15) << 4) | (i & 15));
        let P = seen4.get(p); if (!P) seen4.set(p, (P = new Float64Array(768).fill(NaN)));
        if (P[q] !== x || P[q + 1] !== z) { P[q] = x; P[q + 1] = z; P[q + 2] = floor(x, z); }
        return P[q + 2];
      };
      const kept = (M, x, z, make) => { let C = M.get(x); if (!C) M.set(x, (C = new Map())); let w = C.get(z); if (w === undefined) C.set(z, (w = make(x, z))); return w; };
      const lowest = (x, z) => { let y = Infinity; for (let a = -U; a <= U; a += 4) for (let b = -U; b <= U; b += 4) y = Math.min(y, low4(x + a, z + b)); return y; };
      const low = new Map(), corner = (x, z) => kept(low, x, z, lowest);
      const at2 = new Map(), sheet = (x, z) => v(x, corner(x, z) - 0.22, z, [0, 1, 0], [0, 0, 1]), vert = (x, z) => kept(at2, x, z, sheet); // (each corner under the lowest floor of the four cells round it: never through the paving)
      const wall = new Set(); for (const { run } of this.steps || []) for (const p of run) for (let a = -8; a <= 8; a += 8) for (let b = -8; b <= 8; b += 8) wall.add(`${Math.floor((p[0] + a - B.x0) / U)},${Math.floor((p[1] + b - B.z0) / U)}`);
      for (const [i0, k0] of B.pages) for (let k = k0; k < k0 + 64; k += U) for (let i = i0; i < i0 + 64; i += U) {
        const x = B.x0 + i, z = B.z0 + k; let hit = false;
        for (let a = 0; a <= U && !hit; a += 2) for (let b = 0; b <= U && !hit; b += 2) hit = this.cut.inside(x + a, z + b);
        let by = wall.has(`${i / U},${k / U}`); if (hit) for (let a = 0; a <= U && !by; a += 4) for (let b = 0; b <= U && !by; b += 4) by = solid.at(x + a, z + b) < 2;
        if (hit && !by) { // (a floor sloping by more than a road's own grade)
          let hi = -Infinity; for (let a = 0; a <= U; a += 4) for (let b = 0; b <= U; b += 4) hi = Math.max(hi, low4(x + a, z + b));
          hit = hi - Math.min(corner(x, z), corner(x + U, z), corner(x + U, z + U), corner(x, z + U)) > 2.4;
        }
        if (hit) { const q = [vert(x, z), vert(x + U, z), vert(x + U, z + U), vert(x, z + U)]; tri(q[0], q[1], q[2], fine); tri(q[0], q[2], q[3], fine); }
      }
    }
    for (const { cap } of this.steps || []) { // ---- the level ground behind a wall on a bank
      let last = null;
      for (const [x, z, X, Z, y, planted] of cap) {
        const a = planted ? [0.55, 0, 0] : [0, 0, 1], q = [v(x, y - 0.02, z, [0, 1, 0], a), v(X, y + 0.02, Z, [0, 1, 0], a)];
        if (last) { tri(last[0], last[1], q[1]); tri(last[0], q[1], q[0]); }
        last = q;
      }
    }
    const T = I.twin, C = [0, 0, 1]; // ---- a viaduct's median barrier and the undersides of its paved halves
    for (const Q of this.twins || []) {
      let last = null;
      for (const [ax, az, mx, mz, bx, bz, ya, yb, , w] of thinned(Q)) {
        const ux = (bx - ax) / w, uz = (bz - az) / w, h = Math.min(T.wall[0], w / 4), y1 = Math.max(ya, yb) + T.wall[1], a0 = ya - T.thick, b0 = yb - T.thick, up = [0, 1, 0], dn = [0, -1, 0], l = [-ux, 0, -uz], r = [ux, 0, uz];
        const L = [mx - ux * h, mz - uz * h], M = [mx - ux * h * 0.5, mz - uz * h * 0.5], N = [mx + ux * h * 0.5, mz + uz * h * 0.5], R = [mx + ux * h, mz + uz * h];
        const A = [v(L[0], ya - 0.05, L[1], l, C), v(M[0], y1, M[1], l, C), v(M[0], y1, M[1], up, C), v(N[0], y1, N[1], up, C), v(N[0], y1, N[1], r, C), v(R[0], yb - 0.05, R[1], r, C),
          v(bx, b0, bz, dn, C), v(mx, b0, mz, dn, C), v(mx, b0, mz, yb > ya ? r : l, C), v(mx, a0, mz, yb > ya ? r : l, C), v(mx, a0, mz, dn, C), v(ax, a0, az, dn, C)];
        if (last) for (let k = 0; k < A.length; k += 2) {
          const p = last[k], q = last[k + 1], P = A[k], O = A[k + 1], n = nor.slice(3 * P, 3 * P + 3), e1 = [0, 1, 2].map((j) => pos[3 * P + j] - pos[3 * p + j]), e2 = [0, 1, 2].map((j) => pos[3 * O + j] - pos[3 * p + j]); // (seen from its normal's side)
          const d = (e1[1] * e2[2] - e1[2] * e2[1]) * n[0] + (e1[2] * e2[0] - e1[0] * e2[2]) * n[1] + (e1[0] * e2[1] - e1[1] * e2[0]) * n[2];
          if (d > 0) idx.push(p, P, O, p, O, q); else idx.push(p, O, P, p, q, O);
        }
        last = A;
      }
    }
    const g = new THREE.BufferGeometry(), split = idx.length / 3;
    for (const i of fine) idx.push(i);
    g.userData.triClass = new Uint8Array(idx.length / 3).fill(1, split);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aBed', new THREE.Float32BufferAttribute(att, 3));
    g.setIndex(idx.length > 0 && pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
    return g;
  }

  /**
   * The frame a piece of the floor's apron is drawn in, by its corners (x, z) and (X, Z): (x, z) -> [m across from the
   * nearest carriageway's edge, m along it, m to the nearest wall].
   */
  apron(x, z, X, Z) {
    const { x0, z0 } = this.B, mx = (x + X) / 2 - x0, mz = (z + Z) / 2 - z0, o = this.own.get(Math.round(mx), Math.round(mz)), F = this.frames, S = this.solid;
    if (o < 0) return (px, pz) => [px, pz, S.at(px, pz)];
    const j = 7 * o, side = (mx - F[j]) * -F[j + 3] + (mz - F[j + 1]) * F[j + 2] < 0 ? -1 : 1, e = side < 0 ? F[j + 5] : F[j + 6];
    return (px, pz) => { const a = px - x0 - F[j], b = pz - z0 - F[j + 1]; return [side * (a * -F[j + 3] + b * F[j + 2]) - e, F[j + 4] + a * F[j + 2] + b * F[j + 3], S.at(px, pz)]; };
  }

  /** How far the apron is drawn off the floor at (x, z), `wall` m from a wall: 6 cm under it (it runs on under the paving), at the wall's foot level with it, deeper under a bed where the floor bends (`under`: a bed is drawn coarser than the floor). */
  sink(x, z, wall, under) { return wall < 1 ? 0.01 : -0.06 - (under ? 1.4 * smooth(0.4, 2, this.bedF.at(x, z)) : 0); }

  /** Whether a bed lies over the whole of a triangle of the floor ([x, z, ...] corners): the apron is left out under it. */
  covers(a, b, c) {
    const F = this.bedF, B = this.B, lo = (j, o) => Math.floor(Math.min(a[j], b[j], c[j]) - o), hi = (j, o) => Math.ceil(Math.max(a[j], b[j], c[j]) - o);
    if (!(F.at(a[0], a[1]) > 1.5)) return false;
    for (let k = lo(1, B.z0), k1 = hi(1, B.z0); k <= k1; k++) for (let i = lo(0, B.x0), i1 = hi(0, B.x0); i <= i1; i++) if (!(F.get(i, k) > 1.5)) return false; // (a notch round a column too)
    return true;
  }

  /**
   * What only the load reads, let go (MapWorld, at its first update). Play reads lift(), and the road's tiles level(),
   * apron(), sink() and covers(): the beds' own depth and what lies round them, the walls and the nearest edge over the floor.
   */
  drop() {
    if (!this.regF) return;
    const { B, bedF } = this, bed = new Uint8Array(16 * B.pages.length); // the blocks a bed's inside reads
    B.pages.forEach(([i0, k0], n) => { const p = bedF.pages[n]; if (p) for (let j = 0; j < 4096; j++) if (p[j] > 0) B.block(bed, i0 + (j & 63), k0 + (j >> 6), 1); });
    const inBed = (n, b) => bed[16 * n + b] === 1, byFloor = (n, b) => (B.floor[16 * n + b] & 1) > 0, onFloor = (n, b) => (B.floor[16 * n + b] & 2) > 0;
    for (const f of ['bedF', 'paveF', 'deckF']) this[f] = new Steps(this[f], inBed);
    this.solid = new Steps(this.solid, byFloor);
    this.own = new Listed(this.own, onFloor); this.frames = this.own.only(this.frames, 7); this.front = new Front(this.front);
    B.pages = []; B.floor = this.net = this.pierF = this.regF = this.medians = this.chains = this.of = this.freeway = null; this.lines = this.trees = this.shrubs = this.steps = this.twins = this.fences = [];
  }

  /** The beds as one mesh (MapWorld splits it into tiles, MeshChunker). */
  mesh(material) {
    const g = this.geometry(); if (!g.index.count) return null;
    computeBounds(g);
    const m = new THREE.Mesh(g, material); m.name = 'freeway-beds'; m.renderOrder = DRAW_LATE.road; m.receiveShadow = true; m.castShadow = false; m.matrixAutoUpdate = false;
    this.stats.tris = g.index.count / 3;
    return m;
  }
}

/**
 * The beds' ground: the lawns' photo grass (Ground.js LAWN, unmown), a low evergreen cover (ivy) by aBed.x, gravel with
 * leaves in it by aBed.y, the kerbs' concrete by aBed.z.
 * @param {{ grass?: any, tex?: any }} o  grass: the lawn's PBR set { map, normalMap, roughnessMap, size }; tex: without one, a grass texture
 */
export function createBedMaterial({ grass = null, tex = null } = {}) { // (the depth pull is the road's own: on a bank its apron would come out in front)
  const m = new THREE.MeshStandardMaterial({ name: 'freeway-beds', polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, roughness: 1, metalness: 0, map: grass ? grass.map : tex, normalMap: grass ? grass.normalMap : null, roughnessMap: grass ? grass.roughnessMap : null });
  const size = (grass && grass.size) || 2;
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aBed; varying vec3 vBed;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBed = aBed;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vBed; float bRough = 1.0;\n${LAWN}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
{
  vec3 photo = diffuseColor.rgb; vec2 P = vMapUv * ${size.toFixed(2)};
  float lum = dot(photo, vec3(0.3, 0.59, 0.11)) / 0.245, n = lwNoise(P * 0.9), n2 = lwNoise(P * 0.21 + 3.0);
  vec3 lawn = gLawn(photo, P, 0.0) * vec3(0.92, 0.95, 0.9);
  // ivy: dark leaves over their own shade, each clump its own green
  float far = smoothstep(0.02, 0.12, fwidth(P.x) + fwidth(P.y)), leaf = mix(lwNoise(P * 23.0 + n * 2.0), 0.5, far) * 0.6 + lwNoise(P * 5.1) * 0.25 + n * 0.15;
  vec3 ivy = mix(vec3(0.022, 0.05, 0.018), vec3(0.085, 0.15, 0.05), smoothstep(0.25, 0.72, leaf)) * (0.8 + 0.4 * n2) * clamp(0.45 + 0.6 * lum, 0.4, 1.5);
  // gravel: pale stones, needles and leaves blown over them
  float st = lwHash(floor(P * 21.0)), litter = smoothstep(0.52, 0.72, n * 0.6 + n2 * 0.5);
  vec3 grit = mix(vec3(0.25, 0.235, 0.205) * mix(0.6 + 0.75 * st, 0.97, far), vec3(0.17, 0.095, 0.045) * (0.65 + 0.5 * lum), 0.75 * litter);
  float edge = n - 0.5; // (the kinds meet in a ragged line)
  diffuseColor.rgb = mix(mix(lawn, ivy, smoothstep(0.35, 0.65, vBed.x + 0.5 * edge)), grit, smoothstep(0.35, 0.65, vBed.y + 0.5 * edge));
  if (vBed.z > 0.5) { // the kerb: cast concrete, a joint every 3 m, soiled at its foot
    float tone = 0.86 + 0.2 * lwNoise(P * 0.7 + 11.0) + 0.12 * (lwNoise(P * 9.0) - 0.5);
    diffuseColor.rgb = vec3(0.4, 0.385, 0.355) * tone; bRough = 0.9;
  }
}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = max(roughnessFactor, 0.8) * bRough;')
      .replace('#include <normal_fragment_maps>', grass ? '#include <normal_fragment_maps>\nif (vBed.z > 0.5) normal = nonPerturbedNormal;' : '#include <normal_fragment_maps>');
  };
  m.customProgramCacheKey = () => `freeway-beds-2${grass ? 'p' : ''}`;
  return m;
}
