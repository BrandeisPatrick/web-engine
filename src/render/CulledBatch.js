// CulledBatchedMesh: a THREE.BatchedMesh whose per-pass cost follows the instances drawn, not the instances held.
// three's BatchedMesh, in every pass that draws it (the view and each shadow cascade), walks all of its instances,
// recomputes the world bounding sphere of every visible one from its matrix and geometry, frustum-tests it, rewrites
// the draw list and re-uploads the whole draw-list texture (Atlanta's street furniture: 40 k instances, a 160 KB
// texture, every pass). This class keeps instead:
//   - the instances on (visible and active), in id order, rebuilt only after a visibility change, an add or a delete;
//   - each instance's world bounding sphere, recomputed only after its matrix or geometry changed (addInstance,
//     setMatrixAt, setGeometryIdAt, setGeometryAt);
//   - one draw list per camera (the view, each shadow camera; one shared list when perObjectFrustumCulled is off), with
//     its own draw-list texture, uploaded only when that camera's list changed, and only as many rows as it uses.
//     Measured on an M4 Mac mini (Chrome over Metal), against three's one texture re-uploaded at each camera switch
//     (the view's upload lands in the middle of its pass): phones' New York views 0.05-0.5 ms a frame faster and
//     Atlanta's desktop view 0.35 ms (measured while WallKit culled per pass on the desktop too), New York's desktop views 0.5 ms slower (its parked cars and street furniture
//     together; a texture per pass kind, view and shadows, measured the same as one per camera; cause not found).
// The draws are the ones three makes: the same instances (same sphere arithmetic, same frustum), in the same order
// (sortObjects off: by id). Use it where three's BatchedMesh is used with sortObjects off; with sortObjects on (or an
// ArrayCamera) it falls back to three's own pass. Its users: Props (street furniture, its glass, parked cars),
// Roadside, WallKit, NYC's street kit.
//
//   const bm = new CulledBatchedMesh(maxInstances, maxVertices, maxIndices, material);   // sortObjects off already
//   bm.addInstance(bm.addGeometry(geo)); ...                                             // as THREE.BatchedMesh
//   bm.settle((id) => [near, mid, far]);   // nothing moves again: 64 to 100 bytes an instance off the JS heap
import * as THREE from 'three';
import { viewPlanes, boxInPlanes, Pose } from './Culling.js';

const _m = new THREE.Matrix4(), _s = new THREE.Sphere(), _frustum = new THREE.Frustum();
// three r180 asks a batch for `colorTexture`, which it never sets (the field is _colorsTexture), so a batch without colours
// looked changed at every draw and its program was looked up again: a parameter object and a long key, 100 times a frame
// in Atlanta (80 of them road tiles), a gigabyte of garbage a minute
if (!('colorTexture' in THREE.BatchedMesh.prototype)) Object.defineProperty(THREE.BatchedMesh.prototype, 'colorTexture', { configurable: true, get() { return this._colorsTexture; } });

// three works out a batched geometry's box and sphere through a Vector3 for every index of it (a third of a second at the
// first frame of a big city): the same numbers off the arrays, both at once, for geometry as batches hold it; the rest as three does
for (const name of ['getBoundingBoxAt', 'getBoundingSphereAt']) {
  const own = THREE.BatchedMesh.prototype[name];
  THREE.BatchedMesh.prototype[name] = function (id, target) { fillBounds(this, id); return own.call(this, id, target); };
}
function fillBounds(bm, id) {
  const info = id < bm._geometryCount ? bm._geometryInfo[id] : null;
  if (!info || info.boundingBox !== null || info.boundingSphere !== null || !(info.count > 0)) return;
  const p = bm.geometry.attributes.position, A = p.array, I = bm.geometry.index && bm.geometry.index.array, e = info.start + info.count;
  if (!(A instanceof Float32Array) || p.isInterleavedBufferAttribute || p.itemSize !== 3) return;
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity, r2 = 0;
  for (let i = info.start; i < e; i++) {
    const o = 3 * (I ? I[i] : i), x = A[o], y = A[o + 1], z = A[o + 2];
    if (!(x - x === 0 && y - y === 0 && z - z === 0)) return; // (not a number: three's own way)
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
  }
  const cx = (x0 + x1) * 0.5, cy = (y0 + y1) * 0.5, cz = (z0 + z1) * 0.5;
  for (let i = info.start; i < e; i++) { const o = 3 * (I ? I[i] : i), dx = cx - A[o], dy = cy - A[o + 1], dz = cz - A[o + 2], d = dx * dx + dy * dy + dz * dz; if (d > r2) r2 = d; }
  info.boundingBox = new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));
  info.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), Math.sqrt(r2));
}

const _none = new Int32Array(0);
const GAP = 3 * 40; // indices of a hidden stretch drawn rather than skipped: a draw costs more
const _flat = new Float64Array(24), _all = new Float64Array(6), AHEAD = {}, shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
const MAX_LISTS = 16; // cameras remembered (view, cascades, probes); past that the lists start over

export class CulledBatchedMesh extends THREE.BatchedMesh {
  /**
   * @param {number} maxInstanceCount
   * @param {number} maxVertexCount
   * @param {number} [maxIndexCount]
   * @param {THREE.Material} [material]
   */
  constructor(maxInstanceCount, maxVertexCount, maxIndexCount = maxVertexCount * 2, material) {
    super(maxInstanceCount, maxVertexCount, maxIndexCount, material);
    this.sortObjects = false;
    this._sizeArrays(maxInstanceCount);
    this._settled = false;
    this._on = new Int32Array(0); this._vis = this._on; this._onN = 0; this._onVer = 0; this._geoVer = 0;
    /** For a subclass: (ids, n, camera) => n reorders (or drops) a pass's draws in place; _cap[id] caps an instance's index count (bump _geoVer on a change). */
    this._arrange = null; /** Set by _arrange: a pass's draws as stretches of instances' indices, in place of (ids, n): { ids, starts, counts }. */ this._runs = null; /** @type {Int32Array|null} */ this._cap = null;
    /** @type {Map<THREE.Camera|null, { tex: THREE.DataTexture, starts: Int32Array, counts: Int32Array, n: number, onVer: number, geoVer: number }>} */
    this._lists = new Map();
    /** An OcclusionCuller (render/Culling.js): the view leaves out the instances hidden behind its walls (a batch that is only moved, not turned or scaled). @type {import('./Culling.js').OcclusionCuller|null} */
    this.occlusion = null;
    /** Each geometry's triangles in stretches with a box each, drawn by those in sight (_stretches): geometry id g's are at[g] .. at[g + 1] of `of`, 8 numbers each: the box, the first index in the geometry, the indices. @type {{ of: Float32Array, at: Int32Array }|null} */
    this.parts = null;
    this._ownIndirect = this._indirectTexture;
  }

  _sizeArrays(n) {
    const sph = new Float64Array(n * 4), stale = new Uint8Array(n).fill(1);
    if (this._sph) { sph.set(this._sph.subarray(0, Math.min(this._sph.length, sph.length))); stale.set(this._stale.subarray(0, Math.min(this._stale.length, n))); }
    this._sph = sph; this._stale = stale;
  }

  _initializeGeometry(reference) {
    super._initializeGeometry(reference);
    // three notes every slot filled as a range to send, and its first upload (the whole array) leaves the notes: the next
    // change of one slot would send all of them again (Atlanta's ground: 15 MB in one frame, 200 ms)
    const g = this.geometry;
    for (const a of [...Object.values(g.attributes), g.index]) if (a) a.onUpload(a.clearUpdateRanges);
  }

  addInstance(geometryId) { const id = super.addInstance(geometryId); this._stale[id] = 1; this._geoVer++; return id; }

  setMatrixAt(id, matrix) {
    if (this._settled) throw new Error(`${this.name || 'CulledBatchedMesh'}: setMatrixAt after settle()`);
    super.setMatrixAt(id, matrix); this._stale[id] = 1; return this;
  }

  setColorAt(id, color) {
    if (this._settled) throw new Error(`${this.name || 'CulledBatchedMesh'}: setColorAt after settle()`);
    return super.setColorAt(id, color);
  }

  /**
   * The instances stand where they are, in their colours, from now on (they still show, hide and change level): their
   * culling spheres are worked out here, each round every geometry the instance may take, and the matrices and colours
   * leave the JS heap at their upload (the GPU keeps its copy; Atlanta's desktop: 32 MB). Call it once, before the
   * first draw; setMatrixAt and setColorAt throw afterwards, and getMatrixAt has nothing to read once uploaded.
   * @param {(id: number) => number[]} [levels]  the geometry ids instance id may take (-1: none); the same array for
   *   every instance of a kind. Default: the geometry it has
   * @param {CulledBatchedMesh} [twin]  a batch drawing the same instances from this one's textures and spheres
   */
  settle(levels, twin) {
    if (this._settled) return;
    const info = this._instanceInfo, S = new Float32Array(this._sph.length), round = new Map(), own = [];
    for (let id = 0; id < info.length; id++) {
      if (!info[id].active) continue;
      const g = info[id].geometryIndex, L = levels ? levels(id) : (own[g] ||= [g]);
      let s = round.get(L);
      if (!s) { // (round all of them, in the instance's own frame)
        round.set(L, s = new THREE.Sphere().makeEmpty());
        for (const v of L) if (v >= 0) s.union(this.getBoundingSphereAt(v, _s));
      }
      this.getMatrixAt(id, _m); _s.copy(s).applyMatrix4(_m);
      S[id * 4] = _s.center.x; S[id * 4 + 1] = _s.center.y; S[id * 4 + 2] = _s.center.z; S[id * 4 + 3] = _s.radius + 0.002; // (32-bit positions: to 1 mm at 10 km)
    }
    this._sph = S; this._stale.fill(0); this._settled = true;
    if (twin) { twin._sph = S; twin._stale = this._stale; twin._settled = true; }
    // three's own draw list, as long as the instances held, is not drawn from here (a list per camera is)
    for (const b of twin ? [this, twin] : [this]) { b._ownIndirect.image.data = new Uint32Array(0); if (!b._lists.size) b._multiDrawStarts = b._multiDrawCounts = _none; }
    for (const t of [this._matricesTexture, this._colorsTexture]) if (t) t.onUpdate = () => { t.image.data = new Float32Array(0); t.onUpdate = null; };
    // one record for all the instances of a geometry that are on, one for those off (three keeps an object an instance:
    // Atlanta's street pieces are a million, 24 MB); _state gives an instance the other one
    for (const b of twin ? [this, twin] : [this]) { const I = b._instanceInfo; for (let id = 0; id < I.length; id++) if (I[id].active) I[id] = b._state(I[id].visible, I[id].geometryIndex); }
  }

  /** The record every settled instance of a geometry shares, on or off. */
  _state(visible, geometryIndex) {
    const k = 2 * geometryIndex + (visible ? 1 : 0), S = this._states ||= [];
    return (S[k] ||= Object.freeze({ visible, active: true, geometryIndex }));
  }

  setVisibleAt(id, visible) {
    const I = this._instanceInfo[id];
    if (!this._settled || !I || !I.active) return super.setVisibleAt(id, visible);
    if (I.visible !== visible) { this._instanceInfo[id] = this._state(visible, I.geometryIndex); this._visibilityChanged = true; }
    return this;
  }

  setGeometryIdAt(id, geometryId) {
    if (this._instanceInfo[id] && this._instanceInfo[id].geometryIndex !== geometryId) { if (!this._settled) this._stale[id] = 1; this._geoVer++; }
    if (this._settled && this._instanceInfo[id]?.active) { this.validateGeometryId(geometryId); this._instanceInfo[id] = this._state(this._instanceInfo[id].visible, geometryId); return this; }
    return super.setGeometryIdAt(id, geometryId);
  }

  setGeometryAt(geometryId, geometry) { const r = super.setGeometryAt(geometryId, geometry); if (this._stale) { this._stale.fill(1); this._geoVer++; } return r; }

  deleteInstance(id) { if (this._settled && this._instanceInfo[id]) this._instanceInfo[id] = { ...this._instanceInfo[id] }; return super.deleteInstance(id); }

  deleteGeometry(geometryId) { this._geoVer++; return super.deleteGeometry(geometryId); }

  optimize() { this._geoVer++; return super.optimize(); }

  setInstanceCount(n) { super.setInstanceCount(n); this._sizeArrays(n); this._dropLists(); this._ownIndirect = this._indirectTexture; return this; }

  dispose() { this._dropLists(); this._indirectTexture = this._ownIndirect; super.dispose(); return this; }

  _dropLists() { for (const L of this._lists.values()) L.tex.dispose(); this._lists.clear(); }

  /** The instances on, in id order (after a visibility change, an add or a delete). */
  _collect() {
    const info = this._instanceInfo;
    let on = this._on, n = 0;
    for (let i = 0; i < info.length; i++) if (info[i].visible && info[i].active) {
      if (n === on.length) { on = new Int32Array(Math.min(info.length, Math.max(256, 2 * n))); on.set(this._on); this._on = on; } // (as long as the most ever on: a map's 200 k pieces, a few thousand near)
      on[n++] = i;
    }
    this._onN = n; this._onVer++;
    this._visibilityChanged = false;
  }

  /**
   * The stretches of the triangles of instances ids[0 .. n - 1] to draw in place of whole instances (_runs), from `parts`:
   * those in the camera's frustum and, given an occlusion culler, not hidden. For a batch whose instances stand where
   * their geometry says (identity matrices, not moved).
   */
  _stretches(ids, n, cam, occlusion) {
    const { of, at } = this.parts, P = this._ahead && occlusion ? occlusion.planes : viewPlanes(cam), info = this._geometryInfo, cap = this._cap, occ = occlusion && this.material.depthTest && occlusion.ready(cam) ? occlusion : null;
    const R = this._runs || (this._runs = { ids: new Int32Array(256), starts: new Int32Array(256), counts: new Int32Array(256) });
    const seen = occ ? this.parts.seen || (this.parts.seen = new Uint8Array(of.length / 8)) : null, box = this.parts.box, eights = this.parts.eights, lit = eights && (this.parts.lit || (this.parts.lit = new Uint8Array(eights.length / 6)));
    let m = 0;
    for (let k = 0; k < n; k++) {
      const id = ids[k], within = !!box && boxInPlanes(P, box, id * 6) === 2, i0 = info[id].start, last = cap ? cap[id] : 0x7fffffff;
      let from = -1, to = -1;
      for (let q = at[id], e = at[id + 1]; q <= e; q++) {
        const o = q * 8;
        if (eights && q < e && (q & 7) === 0 && q + 8 <= e) { // eight neighbours at once: none of them in sight
          const g = q >> 3, b = g * 6;
          if ((!within && !boxInPlanes(P, eights, b)) || (occ && occ.asks(lit, g) && (lit[g] = +!occ.hides(eights[b], eights[b + 1] - 0.1, eights[b + 2], eights[b + 3], eights[b + 4] + 0.1, eights[b + 5])) === 0)) { q += 7; continue; }
        }
        if (q < e) {
          if (of[o + 6] >= last || (!within && !boxInPlanes(P, of, o))) continue;
          if (occ && occ.asks(seen, q)) { if (occ.hides(of[o], of[o + 1] - 0.1, of[o + 2], of[o + 3], of[o + 4] + 0.1, of[o + 5])) { seen[q] = 0; continue; } seen[q] = 1; }
        }
        if (q < e && from >= 0 && of[o + 6] - to < GAP) { to = of[o + 6] + of[o + 7]; continue; } // (a short gap is drawn: a draw costs more)
        if (from >= 0) {
          if (m === R.ids.length) for (const a of ['ids', 'starts', 'counts']) { const b = new Int32Array(2 * m); b.set(R[a]); R[a] = b; }
          R.ids[m] = id; R.starts[m] = i0 + from; R.counts[m++] = to - from;
        }
        if (q < e) { from = of[o + 6]; to = from + of[o + 7]; }
      }
    }
    return m;
  }

  /**
   * The view's list ahead of the frame (OcclusionCuller.prepare), and its texture sent: a 1 % wider view's, kept while the
   * camera stands as it does and nothing of the batch changes, whatever TAA's jitter.
   */
  prepare(renderer, camera) {
    if (this.sortObjects || !shown(this)) return;
    const p = camera.projectionMatrix.elements, a = p[0], b = p[5], has = this._lists.get(this.perObjectFrustumCulled ? camera : null);
    if (has && has.pose && this._still(has, camera)) return;
    const B = this.isTileBatch && this.perObjectFrustumCulled && has && has.pose && !this._visibilityChanged && this.occlusion && this.geometry.boundingBox, e = this.matrixWorld.elements;
    if (B) { // a tile of the world (a road's) all out of sight: no more is asked
      const Q = _all, a = B.min, c = B.max;
      Q[0] = a.x + e[12]; Q[1] = a.y + e[13]; Q[2] = a.z + e[14]; Q[3] = c.x + e[12]; Q[4] = c.y + e[13]; Q[5] = c.z + e[14];
      if (!boxInPlanes(this.occlusion.planes, Q, 0) || this.occlusion.hides(Q[0], Q[1], Q[2], Q[3], Q[4], Q[5])) {
        has.n = 0; has.onVer = this._onVer; has.geoVer = this._geoVer; has.pose.set(camera);
        return;
      }
    }
    p[0] *= 0.99; p[5] *= 0.99; this._ahead = true;
    try { this.onBeforeRender(renderer, AHEAD, camera, this.geometry, this.material); } finally { p[0] = a; p[5] = b; this._ahead = false; }
    const L = this._lists.get(this.perObjectFrustumCulled ? camera : null);
    L.pose = L.pose || new Pose(); L.pose.set(camera);
    if (L.sent !== L.tex || L.sentAt !== L.tex.version) { L.sent = L.tex; L.sentAt = L.tex.version; renderer.initTexture(L.tex); }
  }
  _still(L, camera) { return !this._visibilityChanged && L.onVer === this._onVer && L.geoVer === this._geoVer && L.pose.same(camera); }

  /** A list's draw-list texture holding at least n ids: three's width, as few rows as n needs (a power of two). */
  _fit(L, n) {
    const w = this._ownIndirect.image.width;
    let rows = 1; while (rows * w < n) rows *= 2;
    if (L.tex && L.tex.image.height >= rows) return;
    const tex = new THREE.DataTexture(new Uint32Array(w * rows), w, rows, THREE.RedIntegerFormat, THREE.UnsignedIntType);
    if (L.tex) { tex.image.data.set(L.tex.image.data); L.tex.dispose(); }
    tex.needsUpdate = true;
    L.tex = tex;
  }

  onBeforeRender(renderer, scene, camera, geometry, material, group) {
    if (this.sortObjects || camera.isArrayCamera) {
      if (this._settled) throw new Error(`${this.name || 'CulledBatchedMesh'}: sorted or drawn for an ArrayCamera after settle()`);
      this._dropLists(); this._indirectTexture = this._ownIndirect;
      return super.onBeforeRender(renderer, scene, camera, geometry, material, group);
    }
    if (this._visibilityChanged) this._collect();
    const cull = this.perObjectFrustumCulled, key = cull ? camera : null;
    let L = this._lists.get(key);
    if (L && L.pose && scene && !this._ahead && this._still(L, camera)) { this._indirectTexture = L.tex; this._multiDrawStarts = L.starts; this._multiDrawCounts = L.counts; this._multiDrawCount = L.n; return; }
    if (!L) {
      if (this._lists.size >= MAX_LISTS) this._dropLists();
      L = { tex: null, starts: _none, counts: _none, n: -1, onVer: -1, geoVer: -1 };
      this._lists.set(key, L);
    }
    const on = this._on, onN = this._onN;
    let n = 0, changed = false;
    if (cull || this._arrange) {
      const vis = this._vis.length >= onN ? this._vis : (this._vis = new Int32Array(this._on.length));
      if (cull) {
        // the frustum in the batch's frame, and each instance's world sphere as three computes it (matrix x geometry sphere)
        _m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(this.matrixWorld);
        _frustum.setFromProjectionMatrix(_m, camera.coordinateSystem, camera.reversedDepth);
        const occ = !this._arrange && this.occlusion && this.material.depthTest && this.occlusion.ready(camera) ? this.occlusion : null, W = this.matrixWorld.elements, wx = W[12], wy = W[13], wz = W[14];
        const P = _flat, S = this._sph, stale = this._stale, info = this._instanceInfo;
        for (let p = 0; p < 6; p++) { const pl = _frustum.planes[p], q = p * 4; P[q] = pl.normal.x; P[q + 1] = pl.normal.y; P[q + 2] = pl.normal.z; P[q + 3] = pl.constant; }
        const seen = occ ? (this._seen && this._seen.length === stale.length ? this._seen : (this._seen = new Uint8Array(stale.length))) : null;
        for (let k = 0; k < onN; k++) {
          const id = on[k], o = id * 4;
          if (stale[id]) {
            this.getMatrixAt(id, _m);
            this.getBoundingSphereAt(info[id].geometryIndex, _s).applyMatrix4(_m);
            S[o] = _s.center.x; S[o + 1] = _s.center.y; S[o + 2] = _s.center.z; S[o + 3] = _s.radius;
            stale[id] = 0;
          }
          const x = S[o], y = S[o + 1], z = S[o + 2], r = -S[o + 3];
          let inside = true;
          for (let q = 0; q < 24; q += 4) if (P[q] * x + P[q + 1] * y + P[q + 2] * z + P[q + 3] < r) { inside = false; break; }
          if (!inside) continue;
          if (occ && occ.asks(seen, id)) { if (occ.hidesSphere(x + wx, y + wy, z + wz, 0.1 - r)) { seen[id] = 0; continue; } seen[id] = 1; }
          vis[n++] = id;
        }
      } else { vis.set(on.subarray(0, onN)); n = onN; }
      if (this._arrange) n = this._arrange(vis, n, camera); else if (this.parts) n = this._stretches(vis, n, camera, scene ? this.occlusion : null);
      const drawn = this._runs ? this._runs.ids : vis;
      if (n !== L.n) changed = true;
      this._fit(L, n);
      const ids = L.tex.image.data;
      for (let k = 0; k < n; k++) if (ids[k] !== drawn[k]) { ids[k] = drawn[k]; changed = true; }
    } else if (L.onVer !== this._onVer) {
      this._fit(L, onN);
      L.tex.image.data.set(on.subarray(0, onN)); n = onN; changed = true;
    } else n = L.n;
    L.onVer = this._onVer; L.pose = this._ahead ? L.pose : null;
    if (changed) L.tex.needsUpdate = true;
    if (changed || L.geoVer !== this._geoVer || this._runs) {
      if (L.starts.length < n) { const room = Math.min(this._runs ? Infinity : this._maxInstanceCount, Math.max(256, 2 ** Math.ceil(Math.log2(n)))); L.starts = new Int32Array(room); L.counts = new Int32Array(room); }
      const ids = L.tex.image.data, index = geometry.getIndex(), bpe = index === null ? 1 : index.array.BYTES_PER_ELEMENT, info = this._instanceInfo, G = this._geometryInfo, cap = this._cap, runs = this._runs;
      if (runs) for (let k = 0; k < n; k++) { L.starts[k] = runs.starts[k] * bpe; L.counts[k] = runs.counts[k]; }
      else for (let k = 0; k < n; k++) { const id = ids[k], g = G[info[id].geometryIndex]; L.starts[k] = g.start * bpe; L.counts[k] = cap && cap[id] < g.count ? cap[id] : g.count; }
      L.geoVer = this._geoVer;
    }
    L.n = n;
    this._indirectTexture = L.tex; this._multiDrawStarts = L.starts; this._multiDrawCounts = L.counts; this._multiDrawCount = n;
  }
}
