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
import * as THREE from 'three';

const _m = new THREE.Matrix4(), _s = new THREE.Sphere(), _frustum = new THREE.Frustum();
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
    this._on = new Int32Array(0); this._vis = this._on; this._onN = 0; this._onVer = 0; this._geoVer = 0;
    /** For a subclass: (ids, n, camera) => n reorders (or drops) a pass's draws in place; _cap[id] caps an instance's index count (bump _geoVer on a change). */
    this._arrange = null; /** @type {Int32Array|null} */ this._cap = null;
    /** @type {Map<THREE.Camera|null, { tex: THREE.DataTexture, starts: Int32Array, counts: Int32Array, n: number, onVer: number, geoVer: number }>} */
    this._lists = new Map();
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

  setMatrixAt(id, matrix) { super.setMatrixAt(id, matrix); this._stale[id] = 1; return this; }

  setGeometryIdAt(id, geometryId) {
    if (this._instanceInfo[id] && this._instanceInfo[id].geometryIndex !== geometryId) { this._stale[id] = 1; this._geoVer++; }
    return super.setGeometryIdAt(id, geometryId);
  }

  setGeometryAt(geometryId, geometry) { const r = super.setGeometryAt(geometryId, geometry); if (this._stale) { this._stale.fill(1); this._geoVer++; } return r; }

  deleteGeometry(geometryId) { this._geoVer++; return super.deleteGeometry(geometryId); }

  optimize() { this._geoVer++; return super.optimize(); }

  setInstanceCount(n) { super.setInstanceCount(n); this._sizeArrays(n); this._dropLists(); this._ownIndirect = this._indirectTexture; return this; }

  dispose() { this._dropLists(); this._indirectTexture = this._ownIndirect; super.dispose(); return this; }

  _dropLists() { for (const L of this._lists.values()) L.tex.dispose(); this._lists.clear(); }

  /** The instances on, in id order (after a visibility change, an add or a delete). */
  _collect() {
    const info = this._instanceInfo;
    if (this._on.length < info.length) this._on = new Int32Array(info.length);
    const on = this._on;
    let n = 0;
    for (let i = 0; i < info.length; i++) if (info[i].visible && info[i].active) on[n++] = i;
    this._onN = n; this._onVer++;
    this._visibilityChanged = false;
  }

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
      this._dropLists(); this._indirectTexture = this._ownIndirect;
      return super.onBeforeRender(renderer, scene, camera, geometry, material, group);
    }
    if (this._visibilityChanged) this._collect();
    const cull = this.perObjectFrustumCulled, key = cull ? camera : null;
    let L = this._lists.get(key);
    if (!L) {
      if (this._lists.size >= MAX_LISTS) this._dropLists();
      const max = this._maxInstanceCount;
      L = { tex: null, starts: new Int32Array(max), counts: new Int32Array(max), n: -1, onVer: -1, geoVer: -1 };
      this._lists.set(key, L);
    }
    const on = this._on, onN = this._onN;
    this._fit(L, onN);
    const ids = L.tex.image.data;
    let n = 0, changed = false;
    if (cull || this._arrange) {
      const vis = this._vis.length >= onN ? this._vis : (this._vis = new Int32Array(this._on.length));
      if (cull) {
        // the frustum in the batch's frame, and each instance's world sphere as three computes it (matrix x geometry sphere)
        _m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(this.matrixWorld);
        _frustum.setFromProjectionMatrix(_m, camera.coordinateSystem, camera.reversedDepth);
        const P = _frustum.planes, S = this._sph, stale = this._stale, info = this._instanceInfo;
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
          for (let p = 0; p < 6; p++) { const pl = P[p], nn = pl.normal; if (nn.x * x + nn.y * y + nn.z * z + pl.constant < r) { inside = false; break; } }
          if (inside) vis[n++] = id;
        }
      } else { vis.set(on.subarray(0, onN)); n = onN; }
      if (this._arrange) n = this._arrange(vis, n, camera);
      if (n !== L.n) changed = true;
      for (let k = 0; k < n; k++) if (ids[k] !== vis[k]) { ids[k] = vis[k]; changed = true; }
    } else if (L.onVer !== this._onVer) {
      ids.set(on.subarray(0, onN)); n = onN; changed = true;
    } else n = L.n;
    L.onVer = this._onVer;
    if (changed) L.tex.needsUpdate = true;
    if (changed || L.geoVer !== this._geoVer) {
      const index = geometry.getIndex(), bpe = index === null ? 1 : index.array.BYTES_PER_ELEMENT, info = this._instanceInfo, G = this._geometryInfo, cap = this._cap;
      for (let k = 0; k < n; k++) { const id = ids[k], g = G[info[id].geometryIndex]; L.starts[k] = g.start * bpe; L.counts[k] = cap && cap[id] < g.count ? cap[id] : g.count; }
      L.geoVer = this._geoVer;
    }
    L.n = n;
    this._indirectTexture = L.tex; this._multiDrawStarts = L.starts; this._multiDrawCounts = L.counts; this._multiDrawCount = n;
  }
}
