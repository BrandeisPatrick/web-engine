// The drawn ground of a paged surface (TerrainPages.js): one batched mesh whose detail follows the camera.
//
// The ground is a quadtree of square nodes, each a grid of 32 x 32 cells. The smallest nodes are the surface's own pages
// (5 m cells, 160 m across), and those are its exact triangles: what is draped on the ground (roads, lawns, car parks)
// lies on them as it does on GroundSurface's mesh. A node twice as wide has cells twice as wide. A node is split while the
// camera is nearer than `reach` times its size, so a cell stays about the same size on the screen: some 100 nodes cover
// the view to the horizon in one multi-draw, where the 5 m lattice of the same area would be 4 million triangles.
//
// Far nodes must not rise through what lies on the exact ground: lawns, car parks, roads. A far node is worked out on a
// lattice twice as fine as its own cells, and a cell that would pass over the points in between is lowered under them;
// one that a road crosses is lowered until it is under that road (its corridor's own profile, or the floor where it runs
// in a cutting). Every far node lies a little low as well. Skirts round each node close the hairline gaps between two sizes.
//
// Lawns (`lawns`: the map's parks) are drawn with the node they lie on, on that node's own triangles: a second batch, so
// they are never pierced by the ground, are culled with it, and take no more triangles far away than it does.
//
// Where the map has a coast (`coast`: the outlines of its land and piers) the ground ends at it: each point carries its
// distance to the outline (aSea, positive out at sea, in units of its node's cell), and the material leaves out what lies
// past it, so the shore is the map's own line wherever it crosses a cell. A node wholly at sea draws nothing.
//
// With `parts` a node and its lawns are drawn by sixteenths (8 x 8 cells), those in sight: CulledBatchedMesh `parts`.
//
// The nodes have a fixed set of slots of equal size in the batch, so moving the camera uploads the few nodes that changed
// and allocates nothing. A cutting (Cutting.js) opens the exact nodes: cells it covers are left out, those its outline
// crosses are drawn by one small mesh of their own (`edge`), and nodes along it stay exact further out.
import * as THREE from 'three';
import { CulledBatchedMesh } from '../render/CulledBatch.js';
import { PAGE, SEGMENT, pageIndex } from './TerrainPages.js';
import { drapePolygon } from './Terrain.js';
import { DRAW_LATE } from './drawOrder.js';
import { ringBounds } from './geom.js';
import { outsideCut, tiles } from './Cutting.js';

/** The ground past the coast is not drawn (aSea, absent on the material's other meshes: 0, drawn). Over the material's own patches. */
function endAtSea(material) {
  if (material.userData.endAtSea) return;
  material.userData.endAtSea = true;
  const prev = material.onBeforeCompile, key = material.customProgramCacheKey;
  material.onBeforeCompile = (sh, r) => {
    prev.call(material, sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSea; varying float vSea;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSea = aSea;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSea;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vSea > 0.0) discard;');
  };
  material.customProgramCacheKey = () => `${key.call(material)}|sea`;
  material.needsUpdate = true;
}

const N = PAGE, V = N + 1;           // cells and points along a node
const X = V + 2;                     // points worked out along it: one more on each side
const Y = 2 * X - 1;                 // and with those half way between (a far node)
const VERTS = V * V + 4 * V, INDEX = N * N * 6 + 4 * N * 6;
const UV = 1 / 6;                    // the ground's texture repeats every 6 m (MapWorld's ground buffer)
const SEA = 1.6;                     // aSea reaches its full 1 this many cells from the coast
const LAWN = { verts: 1800, index: 8400, uv: 1 / 4, lift: 0.03 }; // a node's lawns at most; their texture every 4 m

export class GroundLod {
  /**
   * @param {import('./TerrainPages.js').PagedSurface} surface
   * @param {THREE.Material} material
   * @param {{ reach?: number, far?: number, cutReach?: number, perFrame?: number, parts?: boolean }} [o]  reach: a node is split when nearer
   *   than this times its size; far: metres drawn; cutReach: metres within which a cutting's ground stays exact;
   *   perFrame: nodes built in one update; parts: nodes drawn by sixteenths
   * @param {{ list: Array<{ ring: number[][], holes: number[][][] }>, material: THREE.Material }} [lawns]
   * @param {number[][][]} [coast]  rings of the land and the piers: outside all of them is the sea (none: land everywhere).
   *   `material` is patched for it
   */
  constructor(surface, material, { reach = 1, far = 3600, cutReach = 850, perFrame = 2, parts = false } = {}, lawns = null, coast = null) {
    this.surface = surface; this.reach = reach; this.far = far; this.cutReach = cutReach; this.perFrame = perFrame;
    const L = surface.level;
    this.size = N * L.cell;
    this.top = 0; while (this.top < 4 && Math.max(surface.px, surface.pz) > (2 << this.top)) this.top++;
    this.nodes = new Map();          // key -> { slot, used }
    this.at = null; this.tick = 0; this.built = 0;
    this._cut = surface.cut ? this._openings(surface.cut) : null;
    // enough slots for what one position draws, and those half built for the next
    const rings = Math.ceil((2 * reach + 1.4) ** 2) * 4;
    this.slots = Math.min(400, Math.ceil(rings * this.top + ((2 * far) / (this.size << this.top) + 2) ** 2 + (this._cut ? 60 * cutReach / 850 : 0)));
    const m = this.mesh = new CulledBatchedMesh(this.slots, this.slots * VERTS, this.slots * INDEX, material);
    m.name = 'ground'; m.receiveShadow = true; m.castShadow = false; m.frustumCulled = false; m.userData.lod = this; m.renderOrder = DRAW_LATE.ground;
    const g = this._geo = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this._pos = new Float32Array(VERTS * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this._nor = new Int8Array(VERTS * 4), 4, true));
    g.setAttribute('uv', new THREE.BufferAttribute(this._uv = new Float32Array(VERTS * 2), 2));
    if (coast && coast.length) {
      this.coast = coast.map((ring) => ({ ring, b: ringBounds(ring) }));
      g.setAttribute('aSea', new THREE.BufferAttribute(this._sea = new Int8Array(VERTS), 1, true));
      endAtSea(material);
    }
    this._whole = nodeIndex(null);
    g.setIndex(new THREE.BufferAttribute(this._ix = this._whole.slice(), 1));
    this.free = [];
    for (let s = 0; s < this.slots; s++) { const id = m.addInstance(m.addGeometry(g, VERTS, INDEX)); m.setVisibleAt(id, false); this.free.push(id); }
    if (parts) m.parts = partTable(this.slots);
    this._h = new Float64Array(X * X); this._low = new Float64Array(X * X); this._twice = new Float64Array(Y * Y); this._y = new Float64Array(V * V);
    this.shown = new Set();
    this.lawns = lawns && lawns.list.length ? this._lawnBatch(lawns) : null;
  }

  // ------------------------------------------------------------------ the lawns
  _lawnBatch({ list, material }) {
    const S = this.surface, n = Math.max(8, Math.ceil(this.slots * 0.3)), m = new CulledBatchedMesh(n, n * LAWN.verts, n * LAWN.index, material);
    m.name = 'parks'; m.receiveShadow = true; m.castShadow = false; m.frustumCulled = false; m.userData.lod = this; m.renderOrder = DRAW_LATE.ground;
    const g = new THREE.BufferGeometry(), at = (T, k, norm) => new THREE.BufferAttribute(new T(LAWN.verts * k), k, norm);
    g.setAttribute('position', at(Float32Array, 3)); g.setAttribute('normal', at(Int8Array, 4, true)); g.setAttribute('uv', at(Float32Array, 2));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(LAWN.index), 1));
    const free = [];
    for (let s = 0; s < n; s++) { const id = m.addInstance(m.addGeometry(g, LAWN.verts, LAWN.index)); m.setVisibleAt(id, false); free.push(id); }
    if (this.mesh.parts) m.parts = partTable(n);
    const items = list.map((q) => ({ ...q, b: ringBounds(q.ring) }));
    const index = pageIndex(S.px * S.pz, items.length, (i, o) => { const b = items[i].b; S._pageBox(b.minX, b.minZ, b.maxX, b.maxZ, o); }).fill(S.px);
    return { mesh: m, geo: g, free, items, index, seen: new Uint32Array(items.length), mark: 0, over: 0 };
  }

  /** The lawns on node (lv, j, k), just built: a slot of their batch, -1 without any. */
  _drapeLawns(lv, j, k, x0, z0, c) {
    const S = this.surface, B = this.lawns, I = B.index, L = S.level, mark = ++B.mark, P = B.geo.attributes.position.array, Q = B.geo.attributes.normal.array, U = B.geo.attributes.uv.array, ix = B.geo.index.array;
    const y = this._y, H = this._h, x1 = x0 + N * c, z1 = z0 + N * c;
    const on = { levels: [{ index: 0, cell: c, x0, z0, nx: V, nz: V, x1, z1, at: (i, q) => y[q * V + i] }], normalAt: (x, z, out) => {
      const a = Math.max(1, Math.min(V, Math.round((x - x0) / c) + 1)), b = Math.max(1, Math.min(V, Math.round((z - z0) / c) + 1)), r = b * X + a, dx = (H[r + 1] - H[r - 1]) / (2 * c), dz = (H[r + X] - H[r - X]) / (2 * c), l = Math.hypot(dx, 1, dz);
      out[0] = -dx / l; out[1] = 1 / l; out[2] = -dz / l; return out;
    } };
    let nv = 0, ni = 0;
    const put = { vert: (x, h, z, n) => {
      if (nv < LAWN.verts) {
        P[nv * 3] = x; P[nv * 3 + 1] = h; P[nv * 3 + 2] = z; Q[nv * 4] = n[0] * 127; Q[nv * 4 + 1] = n[1] * 127; Q[nv * 4 + 2] = n[2] * 127;
        U[nv * 2] = x * LAWN.uv; U[nv * 2 + 1] = z * LAWN.uv;
      }
      return nv++;
    }, tri: (a, b, d) => { if (a < LAWN.verts && b < LAWN.verts && d < LAWN.verts && ni + 3 <= LAWN.index) { ix[ni++] = a; ix[ni++] = b; ix[ni++] = d; } else B.over++; } };
    const sink = S.cut ? outsideCut(S.cut, put) : put, side = 1 << lv, lift = LAWN.lift * side;
    for (let pk = k * side; pk < Math.min(S.pz, (k + 1) * side); pk++) for (let pj = j * side; pj < Math.min(S.px, (j + 1) * side); pj++) {
      const p = pk * S.px + pj;
      for (let q = I.at[p]; q < I.at[p + 1]; q++) {
        const i = I.list[q], { ring, holes, b } = B.items[i];
        if (B.seen[i] === mark || b.maxX < x0 || b.minX > x1 || b.maxZ < z0 || b.minZ > z1 || Math.min(b.maxX - b.minX, b.maxZ - b.minZ) < c * 0.2) continue;
        B.seen[i] = mark;
        drapePolygon(on, ring, holes, lift, sink);
      }
    }
    if (!ni) return -1;
    ix.fill(0, ni);
    let slot = B.free.pop();
    if (slot === undefined) { // of the node longest out of use that has some; that node goes too
      let old = null, at = this.tick;
      for (const [q, n] of this.nodes) if (n.lawn >= 0 && n.used < at && !this.shown.has(q)) { old = q; at = n.used; }
      if (old === null) { B.over += ni / 3; return -1; }
      const n = this.nodes.get(old);
      slot = n.lawn; this.free.push(n.slot); this.nodes.delete(old);
    }
    B.geo.boundingSphere = B.geo.boundingBox = null;
    const id = B.mesh.getGeometryIdAt(slot);
    if (B.mesh.parts) this._lawnParts(B.mesh.parts.of, id * 16 * 8, x0, z0, c, P, ix, ni);
    B.mesh.setGeometryAt(id, B.geo);
    return slot;
  }

  // the lawns' triangles by the sixteenth of the node their middle is in, and those sixteenths' rows at `at` of `of`
  _lawnParts(of, at, x0, z0, c, P, ix, ni) {
    const to = this._sorted || (this._sorted = new Uint16Array(LAWN.index)), n = this._counts || (this._counts = new Int32Array(17)), w = (N / 4) * c;
    const square = (t) => Math.max(0, Math.min(3, Math.floor(((P[ix[t] * 3 + 2] + P[ix[t + 1] * 3 + 2] + P[ix[t + 2] * 3 + 2]) / 3 - z0) / w))) * 4 + Math.max(0, Math.min(3, Math.floor(((P[ix[t] * 3] + P[ix[t + 1] * 3] + P[ix[t + 2] * 3]) / 3 - x0) / w)));
    n.fill(0);
    for (let t = 0; t < ni; t += 3) n[square(t) + 1] += 3;
    for (let q = 0; q < 16; q++) n[q + 1] += n[q];
    for (let q = 0; q < 16; q++) { const o = at + q * 8; of[o] = of[o + 1] = of[o + 2] = Infinity; of[o + 3] = of[o + 4] = of[o + 5] = -Infinity; of[o + 6] = n[q]; of[o + 7] = n[q + 1] - n[q]; }
    for (let t = 0; t < ni; t += 3) {
      const q = square(t), o = at + q * 8;
      for (let e = 0; e < 3; e++) { const v = ix[t + e]; to[n[q]++] = v; for (let k = 0; k < 3; k++) { const x = P[v * 3 + k]; if (x < of[o + k]) of[o + k] = x; if (x > of[o + 3 + k]) of[o + 3 + k] = x; } }
    }
    ix.set(to.subarray(0, ni));
  }

  _show(e, on) { this.mesh.setVisibleAt(e.slot, on); if (e.lawn >= 0) this.lawns.mesh.setVisibleAt(e.lawn, on); }

  // ------------------------------------------------------------------ the cutting
  /** Per page the outline touches: which cells the page's node leaves out. Builds `edge`, the pieces of the split cells. */
  _openings(cut) {
    const S = this.surface, L = S.level, c = L.cell, pages = new Set(), out = new Map(), pos = [], idx = [];
    for (const ring of cut.data.rings) for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (c * 0.5)));
      for (let j = 0; j <= n; j++) for (const [dx, dz] of [[-0.01, -0.01], [0.01, 0.01]]) {
        const pj = Math.floor((a[0] + (b[0] - a[0]) * j / n + dx - L.x0) / this.size), pk = Math.floor((a[1] + (b[1] - a[1]) * j / n + dz - L.z0) / this.size);
        if (pj >= 0 && pk >= 0 && pj < S.px && pk < S.pz) pages.add(pk * S.px + pj);
      }
    }
    for (const p of pages) {
      const x0 = L.x0 + (p % S.px) * this.size, z0 = L.z0 + Math.floor(p / S.px) * this.size, skip = new Uint8Array(N * N).fill(1);
      tiles(cut, { x0, z0, x1: x0 + this.size, z1: z0 + this.size }, (P, inside) => {
        if (inside) return;
        if (P.length === 4 && Math.abs(P[1][0] - P[0][0] - c) < 1e-6 && Math.abs(P[2][0] - P[3][0] - c) < 1e-6 && Math.abs(P[2][1] - P[1][1] - c) < 1e-6) {
          skip[Math.round((P[0][1] - z0) / c) * N + Math.round((P[0][0] - x0) / c)] = 0;
          return;
        }
        const o = pos.length / 3;
        for (const [x, z] of P) pos.push(x, S.topAt(x, z), z);
        for (let i = 1; i + 1 < P.length; i++) idx.push(o, o + i + 1, o + i); // (tiles' corners run clockwise from above)
      }, c);
      out.set(p, skip);
    }
    const nor = new Float32Array(pos.length), uv = new Float32Array(pos.length / 3 * 2), n = [0, 1, 0];
    for (let i = 0; i < pos.length; i += 3) {
      const e = c, dx = (S.topAt(pos[i] + e, pos[i + 2]) - S.topAt(pos[i] - e, pos[i + 2])) / (2 * e), dz = (S.topAt(pos[i], pos[i + 2] + e) - S.topAt(pos[i], pos[i + 2] - e)) / (2 * e), l = Math.hypot(dx, 1, dz);
      n[0] = -dx / l; n[1] = 1 / l; n[2] = -dz / l;
      nor.set(n, i); uv[i / 3 * 2] = pos[i] * UV; uv[i / 3 * 2 + 1] = pos[i + 2] * UV;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    this.edgeGeometry = pos.length ? g : null;
    return out;
  }

  _touchesCut(lv, j, k) {
    const m = this._cutAt || (this._cutAt = []), S = this.surface;
    let set = m[lv];
    if (!set) { set = m[lv] = new Set(); for (const p of this._cut.keys()) set.add(((Math.floor(p / S.px) >> lv) << 12) + ((p % S.px) >> lv)); }
    return set.has((k << 12) + j);
  }

  // ------------------------------------------------------------------ choosing the nodes
  /** The camera is at (x, z). now: build everything this position needs at once (a load, a jump). */
  update(x, z, now = false) {
    const A = this.at;
    if (!now && A && !this.pending && Math.abs(x - A.x) + Math.abs(z - A.z) < 6) return;
    if (A && Math.hypot(x - A.x, z - A.z) > 240) { // a jump: all of it at once, in the slots of what was in view
      now = true;
      for (const key of this.shown) { const e = this.nodes.get(key); if (e) this._show(e, false); }
      this.shown.clear();
    }
    if (A) { A.x = x; A.z = z; } else { this.at = { x, z }; now = true; }
    this.tick++;
    this.budget = now ? Infinity : this.perFrame; this.pending = false;
    const next = this._next || (this._next = new Set());
    next.clear();
    const S = this.surface, n = 1 << this.top;
    for (let k = 0; k * n < S.pz; k++) for (let j = 0; j * n < S.px; j++) this._visit(this.top, j, k, x, z, next);
    for (const key of this.shown) if (!next.has(key)) { const e = this.nodes.get(key); if (e) this._show(e, false); }
    for (const key of next) if (!this.shown.has(key)) this._show(this.nodes.get(key), true);
    this._next = this.shown; this.shown = next;
  }

  _dist(lv, j, k, x, z) {
    const s = this.size * (1 << lv), L = this.surface.level, x0 = L.x0 + j * s, z0 = L.z0 + k * s;
    return Math.hypot(Math.max(x0 - x, 0, x - x0 - s), Math.max(z0 - z, 0, z - z0 - s));
  }

  /** Put what covers node (lv, j, k) into `next`; a node is split only once all four of its parts are built. */
  _visit(lv, j, k, x, z, next) {
    const S = this.surface;
    if ((j << lv) >= S.px || (k << lv) >= S.pz) return;
    const d = this._dist(lv, j, k, x, z);
    if (d > this.far) return;
    if (lv === this.top) this._node(lv, j, k, true); // (kept, so there is always something to fall back on)
    if (lv > 0 && d < Math.max(this.reach * this.size * (1 << lv), this._cut && this._touchesCut(lv, j, k) ? this.cutReach : 0)) {
      let ready = true;
      for (let q = 0; q < 4; q++) {
        const a = j * 2 + (q & 1), b = k * 2 + (q >> 1);
        if ((a << (lv - 1)) < S.px && (b << (lv - 1)) < S.pz && !this._node(lv - 1, a, b)) ready = false;
      }
      if (ready) return this._parts(lv, j, k, x, z, next);
    }
    // further off than it was: its parts stay until it is built
    if (this._node(lv, j, k) || !(lv > 0 && this._hasParts(lv, j, k)) && this._node(lv, j, k, true)) next.add(keyOf(lv, j, k));
    else this._parts(lv, j, k, x, z, next);
  }

  _parts(lv, j, k, x, z, next) { for (let q = 0; q < 4; q++) this._visit(lv - 1, j * 2 + (q & 1), k * 2 + (q >> 1), x, z, next); }

  _hasParts(lv, j, k) {
    const S = this.surface;
    for (let q = 0; q < 4; q++) {
      const a = j * 2 + (q & 1), b = k * 2 + (q >> 1);
      if ((a << (lv - 1)) < S.px && (b << (lv - 1)) < S.pz && !this.nodes.has(keyOf(lv - 1, a, b))) return false;
    }
    return true;
  }

  /** The built node, building it if this update still may (or `must`); null when it has to wait. */
  _node(lv, j, k, must = false) {
    const key = keyOf(lv, j, k), e = this.nodes.get(key);
    if (e) { e.used = this.tick; return e; }
    if (this.budget <= 0 && !must) { this.pending = true; return null; }
    let slot = this.free.pop();
    if (slot === undefined) { // the slot longest out of use
      let old = null, at = this.tick;
      for (const [q, n] of this.nodes) if (n.used < at && !this.shown.has(q)) { old = q; at = n.used; }
      if (old === null) { this.full = true; return null; }
      const n = this.nodes.get(old);
      slot = n.slot; this.nodes.delete(old);
      if (n.lawn >= 0) this.lawns.free.push(n.lawn);
    }
    this.budget--; this.built++;
    const n = { slot, used: this.tick, lawn: this._build(slot, lv, j, k) };
    this.nodes.set(key, n);
    return n;
  }

  // ------------------------------------------------------------------ building one
  _build(slot, lv, j, k) {
    const S = this.surface, L = S.level, st = 1 << lv, c = L.cell * st, i0 = (j * N - 1) * st, k0 = (k * N - 1) * st, x0 = L.x0 + (i0) * L.cell, z0 = L.z0 + (k0) * L.cell, H = this._h, D = this._low;
    D.fill(0);
    if (lv) { this._between(x0, z0, c); this._under(lv, x0, z0, c); } else for (let b = 0; b < X; b++) for (let a = 0; a < X; a++) H[b * X + a] = S.at(i0 + a, k0 + b);
    const P = this._pos, Q = this._nor, U = this._uv, sink = lv ? 0.1 * st : 0;
    let o = 0;
    const put = (a, b, drop) => {
      const r = b * X + a, x = x0 + a * c, z = z0 + b * c, dx = (H[r + 1] - H[r - 1]) / (2 * c), dz = (H[r + X] - H[r - X]) / (2 * c), l = 127 / Math.hypot(dx, 1, dz);
      P[o * 3] = x; P[o * 3 + 1] = H[r] - D[r] - sink - drop; P[o * 3 + 2] = z;
      Q[o * 4] = Math.round(-dx * l); Q[o * 4 + 1] = Math.round(l); Q[o * 4 + 2] = Math.round(-dz * l);
      U[o * 2] = x * UV; U[o * 2 + 1] = z * UV;
      o++;
    };
    for (let b = 1; b <= V; b++) for (let a = 1; a <= V; a++) { put(a, b, 0); this._y[o - 1] = P[o * 3 - 2]; }
    const skirt = 0.6 + 0.12 * c;
    for (let e = 0; e < 4; e++) for (let i = 1; i <= V; i++) put(e === 0 ? i : e === 1 ? V : e === 2 ? V + 1 - i : 1, e === 0 ? 1 : e === 1 ? i : e === 2 ? V : V + 1 - i, skirt);
    let ix = this._whole;
    if (!lv && this._cut) {
      const skip = this._cut.get(k * S.px + j);
      if (skip) ix = nodeIndex(skip);
      else if (S.cut.inside(x0 + c * (N / 2 + 1), z0 + c * (N / 2 + 1))) ix = new Uint16Array(INDEX);
    }
    if (this.coast && this._shore(x0 + c, z0 + c, c)) ix = new Uint16Array(INDEX);
    this._ix.set(ix);
    const g = this._geo;
    g.boundingSphere = g.boundingBox = null;
    const m = this.mesh, id = m.getGeometryIdAt(slot);
    m.setGeometryAt(id, g);
    if (m.parts) for (let q = 0, of = m.parts.of; q < 16; q++) {
      const a = (q & 3) * (N / 4), b = (q >> 2) * (N / 4), r = (id * 16 + q) * 8;
      let y0 = Infinity, y1 = -Infinity;
      for (let d = b; d <= b + N / 4; d++) for (let e = a; e <= a + N / 4; e++) { const y = P[(d * V + e) * 3 + 1]; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      of[r] = x0 + (a + 1) * c; of[r + 1] = y0 - skirt; of[r + 2] = z0 + (b + 1) * c; of[r + 3] = x0 + (a + 1 + N / 4) * c; of[r + 4] = y1; of[r + 5] = z0 + (b + 1 + N / 4) * c;
      of[r + 6] = PARTS[q]; of[r + 7] = PARTS[q + 1] - PARTS[q];
    }
    return this.lawns ? this._drapeLawns(lv, j, k, x0 + c, z0 + c, c) : -1;
  }

  /** aSea of the node whose points start at (x0, z0), c apart; true when all of it is sea. */
  _shore(x0, z0, c) {
    const A = this._sea, x1 = x0 + N * c, z1 = z0 + N * c, m = SEA * c, near = [], dry = new Uint8Array(V * V), xs = [];
    for (const { ring, b } of this.coast) {
      if (b.maxX < x0 - m || b.maxZ < z0 - m || b.minZ > z1 + m || b.minX > x1 + m) continue;
      const n = ring.length, E = [];
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const p = ring[j], q = ring[i];
        if (Math.max(p[1], q[1]) < z0 - m || Math.min(p[1], q[1]) > z1 + m) continue;
        E.push(p, q);
        if (Math.max(p[0], q[0]) > x0 - m && Math.min(p[0], q[0]) < x1 + m) near.push(p, q);
      }
      for (let k = 0; k < V; k++) { // inside the ring: its crossings west of the point, odd
        const z = z0 + k * c;
        xs.length = 0;
        for (let e = 0; e < E.length; e += 2) { const p = E[e], q = E[e + 1]; if ((p[1] > z) !== (q[1] > z)) xs.push(p[0] + ((q[0] - p[0]) * (z - p[1])) / (q[1] - p[1])); }
        if (!xs.length) continue;
        xs.sort((u, v) => u - v);
        for (let i = 0, o = 0; i < V; i++) { const x = x0 + i * c; while (o < xs.length && xs[o] < x) o++; if (o & 1) dry[k * V + i] = 1; }
      }
    }
    let wet = true;
    if (!near.length) { const d = dry[0]; A.fill(d ? -127 : 127); return !d; }
    for (let k = 0; k < V; k++) for (let i = 0; i < V; i++) {
      const x = x0 + i * c, z = z0 + k * c, land = dry[k * V + i];
      let best = m * m;
      for (let e = 0; e < near.length; e += 2) {
        const p = near[e], q = near[e + 1], dx = q[0] - p[0], dz = q[1] - p[1], t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz || 1))), d = (p[0] + dx * t - x) ** 2 + (p[1] + dz * t - z) ** 2;
        if (d < best) best = d;
      }
      const v = Math.max(1, Math.round((Math.sqrt(best) / m) * 127));
      A[k * V + i] = land ? -v : v;
      if (land) wet = false;
    }
    for (let e = 0; e < 4; e++) for (let i = 0; i < V; i++) A[V * V + e * V + i] = A[e === 0 ? i : e === 1 ? i * V + N : e === 2 ? N * V + N - i : (N - i) * V]; // (the skirts hang from the edge points)
    return wet;
  }

  /** A far node's heights, and how far each has to go down for its cells to lie under the ground's points half way between. */
  _between(x0, z0, c) {
    const H = this._h, D = this._low, F = this.surface.sample(x0, z0, c / 2, Y, this._twice);
    for (let b = 0; b < X; b++) for (let a = 0; a < X; a++) H[b * X + a] = F[(b * Y + a) * 2];
    const low = (p, q, over) => { if (over > D[p]) D[p] = over; if (over > D[q]) D[q] = over; };
    for (let b = 0; b < X; b++) for (let a = 0; a < X; a++) {
      const t = b * X + a, f = (b * Y + a) * 2;
      if (a + 1 < X) low(t, t + 1, (H[t] + H[t + 1]) / 2 - F[f + 1]);
      if (b + 1 < X) low(t, t + X, (H[t] + H[t + X]) / 2 - F[f + Y]);
      if (a + 1 < X && b + 1 < X) low(t, t + X + 1, (H[t] + H[t + X + 1]) / 2 - F[f + Y + 1]); // (the diagonal both triangles share)
    }
  }

  /** How far each point of a far node has to go down to lie under the roads that cross its cells. */
  _under(lv, x0, z0, c) {
    const S = this.surface, I = S.segIndex;
    if (!I || !I.list.length) return;
    const H = this._h, D = this._low, G = S.segs, cut = S.cut, box = [0, 0, 0, 0], w = (X - 1) * c;
    S._pageBox(x0, z0, x0 + w, z0 + w, box);
    const each = Math.max(1, 1 << (lv - 1)); // (a road's segments are 5 m: every one for 10 m cells, every eighth for 80 m)
    for (let pk = box[1]; pk <= box[3]; pk++) for (let pj = box[0]; pj <= box[2]; pj++) {
      const p = pk * S.px + pj;
      for (let q = I.at[p]; q < I.at[p + 1]; q += each) {
        const o = I.list[q] * SEGMENT, ax = G[o], az = G[o + 1], dx = G[o + 4] - ax, dz = G[o + 5] - az, l = Math.hypot(dx, dz), y = (G[o + 2] + G[o + 6]) / 2, r = S.wide[2 * S.wideOf[I.list[q]]];
        for (let s = -1; s <= 1; s++) {
          const x = ax + dx / 2 - dz / l * r * s, z = az + dz / 2 + dx / l * r * s, fx = (x - x0) / c, fz = (z - z0) / c, a = Math.floor(fx), b = Math.floor(fz);
          if (a < 0 || b < 0 || a >= X - 1 || b >= X - 1) continue;
          const tx = fx - a, tz = fz - b, t = b * X + a, m = tx >= tz ? t + 1 : t + X, u = tx >= tz ? 1 - tx : 1 - tz, v = tx >= tz ? tx - tz : tz - tx;
          const want = cut && cut.inside(x, z) ? Math.min(y, cut.floorAt(x, z) - 0.5) : y;
          const over = H[t] * u + H[m] * v + H[t + X + 1] * (1 - u - v) - want;
          if (over > 0) { if (over > D[t]) D[t] = over; if (over > D[m]) D[m] = over; if (over > D[t + X + 1]) D[t + X + 1] = over; }
        }
      }
    }
  }

  get triangles() { return this.shown.size * INDEX / 3; }
  dispose() { this.mesh.dispose(); this._geo.dispose(); if (this.lawns) { this.lawns.mesh.dispose(); this.lawns.geo.dispose(); } if (this.edgeGeometry) this.edgeGeometry.dispose(); }
}

const keyOf = (lv, j, k) => (lv * 4096 + k) * 4096 + j;

const partTable = (n) => ({ of: new Float32Array(n * 16 * 8), at: Int32Array.from({ length: n + 1 }, (_, i) => i * 16) });
// a node's index: its sixteenths one after another, each its cells, then its stretch of the skirts; where each starts
const M = N / 4, PARTS = new Int32Array(17);
for (let q = 0; q < 16; q++) PARTS[q + 1] = PARTS[q] + 6 * M * (M + ((q >> 2) === 0) + ((q & 3) === 3) + ((q >> 2) === 3) + ((q & 3) === 0));

/** A node's triangles, wound upward, and its four skirts; skip: the cells left out (0, 0, 0 in their place: nothing drawn). */
function nodeIndex(skip) {
  const I = new Uint16Array(INDEX);
  for (let q = 0; q < 16; q++) {
    const i0 = (q & 3) * M, k0 = (q >> 2) * M;
    let o = PARTS[q];
    for (let k = k0; k < k0 + M; k++) for (let i = i0; i < i0 + M; i++, o += 6) {
      if (skip && skip[k * N + i]) continue;
      const a = k * V + i, b = a + 1, c = a + V + 1, d = a + V;
      I[o] = a; I[o + 1] = c; I[o + 2] = b; I[o + 3] = a; I[o + 4] = d; I[o + 5] = c;
    }
    for (let e = 0; e < 4; e++) for (let i = 0; i < N; i++) {
      const cell = e === 0 ? i : e === 1 ? i * N + N - 1 : e === 2 ? N * N - 1 - i : (N - 1 - i) * N, ci = cell % N, ck = (cell - ci) / N;
      if (ci < i0 || ci >= i0 + M || ck < k0 || ck >= k0 + M) continue;
      if (!(skip && skip[cell])) {
        const at = (n) => (e === 0 ? n : e === 1 ? n * V + N : e === 2 ? N * V + N - n : (N - n) * V), s = V * V + e * V + i;
        I[o] = at(i); I[o + 1] = at(i + 1); I[o + 2] = s + 1; I[o + 3] = at(i); I[o + 4] = s + 1; I[o + 5] = s;
      }
      o += 6;
    }
  }
  return I;
}
