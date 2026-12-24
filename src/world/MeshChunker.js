// Spatial chunking of merged static meshes. A city merged into a few huge meshes is cheap on draw calls but can
// never be culled: every pass (main view AND each shadow cascade) shades all of it. chunkMesh() splits a merged
// mesh into tiles on an XZ grid (a triangle goes to the tile of its centroid; tile bounds are computed from the
// real vertices, so culling stays exact), giving three.js per-tile frustum culling in every pass for the price
// of one draw call per visible tile. Optional per-location tile size (small tiles where the camera usually is,
// large ones toward the horizon). Pure geometry: no material, shader or behaviour changes.
// With `batch: true` the tiles go into one TileBatch instead of a Group: a multi-draw (render/CulledBatch.js) that
// culls, orders and draws the tiles as the separate meshes were, for one draw call per pass instead of one per tile
// (Atlanta's sidewalks, structures, rails and edge: 150-200 draws a frame in the view; each draw costs the main thread
// 4-7 us in three's submission). Its tiles keep world-space vertices at an identity matrix, so a material patch that
// reads modelMatrix * transformed still gets world positions (float32: 0.1 mm at 2 km from the origin; against tile
// meshes with local origins the picture differs by that rounding, about one level in under 1 % of the pixels).
//
//   import { chunkMesh } from '../engine/src/world/MeshChunker.js';
//   const group = chunkMesh(mesh, { cell: 320 });                 // Group of tile meshes (same name/material/flags)
//   const group = chunkMesh(mesh, { cellAt: (x, z) => Math.hypot(x, z) < 1500 ? 320 : 1280 });
//   parent.remove(mesh); parent.add(group);                       // or replaceWithChunks(mesh, opts)
//   const batch = chunkMesh(mesh, { cell: 320, batch: true });     // TileBatch: one draw per pass
//   batch.detailFar = 160;                                         // a tile's triangles past class 0 only within 160 m
//   culler.add(batch.tileProxy(i), { center, radius, maxDistance }) // a tile hidden by a ChunkCuller (render/Culling.js)
//   const split = splitAhead(mesh, opts, pool);                    // the batch's split in a worker (null: no worker), ...
//   chunkMesh(mesh, { ...opts, batch: true, split: await split }); // ... and the batch made of it
import * as THREE from 'three';
import { releaseArray } from '../render/Memory.js';
import { computeBounds, setBounds } from '../render/Bounds.js';
import { classStarts, gather, sortTiles, splitTiles, tileName } from './tileSplit.js';
import { viewPlanes, boxInPlanes } from '../render/Culling.js';
import { CulledBatchedMesh } from '../render/CulledBatch.js';

/**
 * Split a BufferGeometry into tiles. Non-indexed geometry is treated as a triangle soup; geometry groups and
 * interleaved attributes are not supported (returns null). Degenerate triangles (repeated indices or three
 * identical positions, e.g. faces collapsed by a later edit) are dropped.
 * @param {THREE.BufferGeometry} geo
 * @param {object} [o]
 * @param {number} [o.cell=256]  tile size (m)
 * @param {(x:number, z:number) => number} [o.cellAt]  tile size at a location (overrides `cell`; sizes should be
 *        powers of two times a base so tiles nest)
 * @param {{ x: number, z: number, to: [number, number][] }} [o.bands]  the same as data (splitAhead): [[d, size], ...], each
 *        size up to d m from (x, z) along the farther axis, the last one beyond
 * @param {number} [o.minTris=0]  tiles with fewer triangles are merged into one "rest" tile
 * @param {number} [o.restCell]  m, gather sparse tiles into local squares instead of one city-wide tile
 * @param {Uint8Array} [o.triClass]  per source triangle class 0..255 (default geo.userData.triClass): each tile
 *        stores its triangles ordered by class and geometry.userData.classStarts[c] = first index of class c, so a
 *        pass can draw a class prefix with drawRange (e.g. shadowDrawRange)
 * @param {boolean} [o.localOrigin=false]  store each tile's vertices relative to the tile's XZ bounds centre and
 *        return it as `center` [x, 0, z] (chunkMesh places the tile mesh there, so world positions are unchanged).
 *        three.js sorts opaque objects front to back by object position: tiles at the origin all sort equal and
 *        draw in creation order, tiles at their own centre draw near to far (less overdraw, earlier depth rejects)
 * @returns {{geometry: THREE.BufferGeometry, tris: number, key: string, center: number[]|null}[] | null}
 */
export function chunkGeometry(geo, o = {}) {
  const from = splitSource(geo, o);
  if (!from) return null;
  const S = sortTiles(from, o);
  if (!S) return [];
  const { keys, start, order } = S, P = from.attributes.position.array, I = from.index, cls = from.triClass, nV = P.length / 3;
  const remap = new Int32Array(nV), stamp = new Int32Array(nV).fill(-1);
  const names = Object.keys(geo.attributes);
  const out = [];
  let maxT = 0; for (let j = 0; j < keys.length; j++) maxT = Math.max(maxT, start[j + 1] - start[j]);
  const src = new Int32Array(maxT * 3), idx = new Uint32Array(maxT * 3); // tile vertex -> source vertex; the tile's indices
  const local = !!o.localOrigin;
  for (let j = 0; j < keys.length; j++) {
    const t0 = start[j], t1 = start[j + 1];
    // vertex remap for this tile
    let nv = 0, w = 0;
    for (let q = t0; q < t1; q++) {
      const t = order[q] * 3;
      for (let e = 0; e < 3; e++) {
        const v = I ? I[t + e] : t + e;
        if (stamp[v] !== j) { stamp[v] = j; remap[v] = nv; src[nv++] = v; }
        idx[w++] = remap[v];
      }
    }
    // tile origin: the XZ centre of its vertex bounds (y stays world: object-space heights are unchanged)
    let cx = 0, cz = 0;
    if (local) {
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let v = 0; v < nv; v++) { const s0 = src[v] * 3, x = P[s0], z = P[s0 + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
      cx = (x0 + x1) * 0.5; cz = (z0 + z1) * 0.5;
    }
    const g = new THREE.BufferGeometry();
    for (const name of names) {
      const A = geo.attributes[name], sz = A.itemSize, dst = gather(A.array, sz, src, nv);
      if (local && name === 'position' && sz === 3) for (let v = 0; v < nv; v++) { const s0 = src[v] * 3, d0 = v * 3; dst[d0] = P[s0] - cx; dst[d0 + 2] = P[s0 + 2] - cz; }
      const B = new THREE.BufferAttribute(dst, sz, A.normalized);
      B.name = A.name; B.usage = A.usage;
      g.setAttribute(name, B);
    }
    const index = nv > 65535 ? new Uint32Array(w) : new Uint16Array(w); index.set(idx.subarray(0, w));
    g.setIndex(new THREE.BufferAttribute(index, 1));
    computeBounds(g);
    const { triClass, ...ud } = geo.userData || {}; void triClass;
    g.userData = ud; ud.ownArrays = true; // (fresh arrays: render/Memory.js hands them back at their upload)
    if (local) g.userData.localOrigin = [cx, 0, cz];
    if (cls) g.userData.classStarts = classStarts(S, cls, j); // first index of each class in this tile
    out.push({ geometry: g, tris: t1 - t0, key: tileName(keys[j]), center: local ? [cx, 0, cz] : null });
  }
  for (const a of [order, remap, stamp, src, idx]) releaseArray(a);
  return out;
}

/** Whether a mesh can become a TileBatch: one material, no render hooks of its own. */
const canBatch = (mesh) => !Array.isArray(mesh.material) && ['onBeforeRender', 'onAfterRender', 'onBeforeShadow', 'onAfterShadow'].every((f) => mesh[f] === THREE.Object3D.prototype[f]);

/** A geometry as tileSplit.js takes it, or null: groups or interleaved attributes. */
function splitSource(geo, o) {
  if (!geo || !geo.attributes.position || (geo.groups && geo.groups.length > 1)) return null;
  const attributes = {};
  for (const k in geo.attributes) {
    const { array, itemSize, isInterleavedBufferAttribute } = geo.attributes[k];
    if (isInterleavedBufferAttribute) return null;
    attributes[k] = { array, itemSize };
  }
  return { attributes, index: geo.index ? geo.index.array : null, triClass: o.triClass || (geo.userData && geo.userData.triClass) || null };
}

/**
 * Split a mesh for a TileBatch in a worker of `pool` (core/WorkerPool.js over load.worker.js, started ahead). The
 * mesh's arrays go to the worker (transferred, not copied: Atlanta's sidewalks are 400 MB), so from here on the mesh is
 * empty: only chunkMesh(mesh, { ...o, batch: true, split: await it }) may follow, and a worker that fails takes the mesh
 * with it (it rejects; a slow machine has two minutes). Null: no worker is up, or not a geometry to split; chunkMesh does
 * it all then.
 * @param {THREE.Mesh} mesh
 * @param {{ cell?: number, bands?: any, minTris?: number, restCell?: number, triClass?: Uint8Array }} o  chunkGeometry's
 * @param {ReturnType<typeof import('../core/WorkerPool.js').workerPool>} pool
 * @returns {Promise<any> | null}
 */
export function splitAhead(mesh, { cell, bands, minTris, restCell, triClass, parts }, pool) {
  const src = pool && pool.ready && canBatch(mesh) ? splitSource(mesh.geometry, { triClass }) : null;
  if (!src) return null;
  const own = new Set();
  const give = (a) => { if (a.byteLength < a.buffer.byteLength) a = a.slice(); own.add(a.buffer); return a; }; // (a part of a shared buffer: a copy)
  for (const k in src.attributes) src.attributes[k].array = give(src.attributes[k].array);
  if (src.index) src.index = give(src.index);
  return pool.run({ job: 'split', src, o: { cell, bands, minTris, restCell, parts } }, [...own], 120000);
}

/**
 * Tile a static mesh. Returns a Group (named like the mesh) of tile meshes sharing the mesh's material(s),
 * custom depth / distance materials, shadow flags, render order, layers, matrix and userData; or the mesh itself
 * when it cannot be split (or would yield a single tile). Each tile mesh sits at its own XZ centre with local
 * vertices (chunkGeometry localOrigin, default on here: the world result is identical and the renderer's
 * front-to-back sort of opaque objects then orders the tiles by distance); localOrigin: false keeps world-space
 * tiles at the group origin. With `batch: true`, a TileBatch of the tiles instead (one tile is enough), or the mesh
 * when it cannot be split or carries render hooks of its own.
 * @param {THREE.Mesh} mesh
 * @param {object} [o] chunkGeometry options + dispose (default true: dispose the source geometry) + release (the
 *        source's arrays handed back at once, render/Memory.js releaseArray: only when nothing else reads them)
 *        + batch + split (splitAhead's result, for a batch)
 * @returns {THREE.Object3D}
 */
export function chunkMesh(mesh, o = {}) {
  if (!mesh || !mesh.isMesh || mesh.isInstancedMesh || mesh.isBatchedMesh || mesh.isSkinnedMesh) return mesh;
  const batch = !!o.batch && canBatch(mesh);
  let split = null, tiles;
  if (batch) { const from = o.split ? null : splitSource(mesh.geometry, o); split = o.split || (from && splitTiles(from, o)); tiles = split && split.tiles; }
  else tiles = chunkGeometry(mesh.geometry, { localOrigin: true, ...o });
  if (!tiles || tiles.length < (batch ? 1 : 2)) return mesh;
  mesh.updateMatrix();
  const g = batch ? new TileBatch(split, mesh.geometry, mesh.material) : new THREE.Group();
  g.name = mesh.name;
  g.userData = { ...mesh.userData, chunked: tiles.length };
  g.matrix.copy(mesh.matrix); g.matrix.decompose(g.position, g.quaternion, g.scale);
  g.matrixAutoUpdate = mesh.matrixAutoUpdate;
  const flags = (m) => {
    for (const k of ['customDepthMaterial', 'customDistanceMaterial', 'castShadow', 'receiveShadow', 'renderOrder', 'visible']) m[k] = mesh[k];
    m.layers.mask = mesh.layers.mask;
  };
  if (batch) {
    flags(g); g.perObjectFrustumCulled = mesh.frustumCulled;
    // The submeshes keep the source frame. Do not rebase the combined
    // array after computing the tile bounds in that frame.
    const origin = mesh.geometry.userData.localOrigin;
    if (origin) g.geometry.userData.localOrigin = origin;
  }
  else for (const t of tiles) {
    const m = new THREE.Mesh(t.geometry, mesh.material);
    m.name = mesh.name;
    flags(m); m.frustumCulled = mesh.frustumCulled;
    m.onBeforeRender = mesh.onBeforeRender; m.onAfterRender = mesh.onAfterRender;
    m.onBeforeShadow = mesh.onBeforeShadow; m.onAfterShadow = mesh.onAfterShadow;
    m.userData = mesh.userData;
    if (t.center) m.position.set(t.center[0], t.center[1], t.center[2]);
    m.matrixAutoUpdate = false; m.updateMatrix();
    g.add(m);
  }
  const src = mesh.geometry;
  if (o.dispose !== false) src.dispose();
  if (o.release) { for (const k in src.attributes) releaseArray(src.attributes[k].array); if (src.index) releaseArray(src.index.array); }
  return g;
}

const _eye = new THREE.Vector3(), _c = new THREE.Vector4(), _pv = new THREE.Matrix4(), _b = new THREE.Box3();
const _shellView = new THREE.Frustum();

/**
 * Cull the base shells of one streamed district. The mesh has a single
 * material and owns its indices and render hooks. Keep the existing vertex
 * attributes and material. The view and each shadow pass select one range.
 * Where indices fit in 16 bits we can afford two orderings in the same
 * space as the builder's 32-bit index buffer, one along each street axis.
 * @param {THREE.Mesh} mesh
 * @param {number} size cell width in metres
 */
export function shellRanges(mesh, size) {
  const geo = mesh.geometry, idx = geo.index, pos = geo.attributes.position;
  if (!idx || !idx.count || !(size > 0)) return mesh;
  const p = pos.array, a = idx.array, n = idx.count;
  const bins = new Map(), groups = [], groupFor = new Uint32Array(n / 3);
  for (let i = 0; i < n; i += 3) {
    const u = 3 * a[i], v = 3 * a[i + 1], w = 3 * a[i + 2];
    const x = Math.floor((p[u] + p[v] + p[w]) / (3 * size));
    const z = Math.floor((p[u + 2] + p[v + 2] + p[w + 2]) / (3 * size));
    const key = x * 65536 + z;
    let cell = bins.get(key);
    if (!cell) {
      cell = { id: groups.length, x, z, count: 0, endX: 0, endZ: 0, bounds: new THREE.Box3() };
      groups.push(cell); bins.set(key, cell);
    }
    // The centre chooses the cell. Include all three corners in the
    // bounds so a long wall across the cell boundary stays visible.
    const { min, max } = cell.bounds;
    min.x = Math.min(min.x, p[u], p[v], p[w]); max.x = Math.max(max.x, p[u], p[v], p[w]);
    min.y = Math.min(min.y, p[u + 1], p[v + 1], p[w + 1]); max.y = Math.max(max.y, p[u + 1], p[v + 1], p[w + 1]);
    min.z = Math.min(min.z, p[u + 2], p[v + 2], p[w + 2]); max.z = Math.max(max.z, p[u + 2], p[v + 2], p[w + 2]);
    cell.count += 3;
    groupFor[i / 3] = cell.id;
  }
  if (groups.length < 2) return mesh;
  const dual = pos.count < 65535 && a instanceof Uint32Array;
  const indices = dual ? new Uint16Array(2 * n) : new a.constructor(n);
  const ordered = groups.slice();
  let offset = 0;
  for (const c of ordered.sort((a, b) => a.x - b.x || a.z - b.z)) { c.endX = offset; offset += c.count; }
  if (dual) for (const c of ordered.sort((a, b) => a.z - b.z || a.x - b.x)) { c.endZ = offset; offset += c.count; }
  for (let i = 0; i < n; i += 3) {
    const c = groups[groupFor[i / 3]];
    indices[c.endX++] = a[i]; indices[c.endX++] = a[i + 1]; indices[c.endX++] = a[i + 2];
    if (dual) { indices[c.endZ++] = a[i]; indices[c.endZ++] = a[i + 1]; indices[c.endZ++] = a[i + 2]; }
  }
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  function reset() { geo.setDrawRange(0, n); }
  function trim(cam) {
    if (cam.isArrayCamera) { reset(); return; }
    _pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).multiply(mesh.matrixWorld);
    _shellView.setFromProjectionMatrix(_pv, cam.coordinateSystem, cam.reversedDepth);
    let x0 = n, x1 = 0, z0 = 2 * n, z1 = n;
    for (const c of groups) if (_shellView.intersectsBox(c.bounds)) {
      x0 = Math.min(x0, c.endX - c.count); x1 = Math.max(x1, c.endX);
      if (dual) { z0 = Math.min(z0, c.endZ - c.count); z1 = Math.max(z1, c.endZ); }
    }
    if (!x1) geo.setDrawRange(0, 0);
    else if (dual && z1 - z0 < x1 - x0) geo.setDrawRange(z0, z1 - z0);
    else geo.setDrawRange(x0, x1 - x0);
  }
  // Submit the first frame even if the district is behind the driver.
  // A zero-length draw still uploads the tile, which frees the CPU copy
  // when memory trimming is on. Resume whole-tile culling after upload.
  const cull = mesh.frustumCulled;
  mesh.frustumCulled = false;
  mesh.onBeforeRender = (renderer, scene, camera) => trim(camera);
  mesh.onBeforeShadow = (renderer, object, camera, shadow) => trim(shadow);
  mesh.onAfterShadow = reset;
  mesh.onAfterRender = () => { mesh.frustumCulled = cull; reset(); };
  reset();
  return mesh;
}
const ALL = 0x7fffffff, GAP = 3 * 40;
/**
 * A tiled static mesh as one multi-draw (chunkMesh's batch). Per pass it draws the tiles in the camera's frustum: the
 * view's near to far, as three.js orders separate opaque meshes (the clip-space depth of the tile's bounding-sphere
 * centre, then tile order; far to near for a transparent material), a shadow pass's in tile order (three draws shadow casters in scene
 * order). detailFar (m): a tile's triangles past class 0 (geometry.userData.classStarts) are drawn only while the view
 * camera is within it of the tile's bounds, in every pass (a shadow pass judges by the view's camera, not the light's).
 * tileProxy(i): an object whose `visible` shows or hides tile i, for render/Culling.js ChunkCuller. occlusion: an
 * OcclusionCuller (render/Culling.js) that skips the view's tiles hidden behind its walls, as it skipped tile meshes.
 * With chunkMesh's `parts` (m) each pass draws, of a tile in it, the stretches of its triangles whose squares of that
 * size are in the frustum and not hidden (a mesh that is not moved).
 */
export class TileBatch extends CulledBatchedMesh {
  /**
   * @param {{ attributes: Record<string, any>, index: any, tiles: any[] }} split  tileSplit.splitTiles', world-space (its arrays become the batch's)
   * @param {THREE.BufferGeometry} source  what was split: its attributes' kinds
   * @param {THREE.Material} material
   */
  constructor({ attributes, index, tiles, parts = null }, source, material) {
    super(tiles.length, attributes.position.length / 3, index.length, material);
    this.isTileBatch = true;
    this.frustumCulled = false;
    /** @type {number} m; Infinity: every tile's detail at every distance */
    this.detailFar = Infinity;
    const n = tiles.length, box = new THREE.Box3();
    /** @type {THREE.Box3[]} */
    this.boxes = [];
    this._key = new Float64Array(n); this._cs1 = new Int32Array(n).fill(-1); this._cap = new Int32Array(n).fill(ALL);
    this._centre = new Float64Array(n * 3);
    // the arrays as addGeometry would have filled them tile by tile, without its copy
    for (const k in attributes) this.geometry.setAttribute(k, new THREE.BufferAttribute(attributes[k], source.attributes[k].itemSize, source.attributes[k].normalized));
    this.geometry.setIndex(new THREE.BufferAttribute(index, 1));
    this._geometryInitialized = true;
    this._nextVertexStart = this._maxVertexCount; this._nextIndexStart = this._maxIndexCount;
    for (const t of tiles) {
      const one = new THREE.BufferGeometry();
      if (!t.bounds) one.setAttribute('position', new THREE.BufferAttribute(attributes.position.subarray(3 * t.v0, 3 * (t.v0 + t.nv)), 3, source.attributes.position.normalized));
      setBounds(one, t.bounds);
      const { boundingBox, boundingSphere } = one, c = boundingSphere.center, cs = t.classStarts;
      this._geometryInfo.push({
        vertexStart: t.v0, vertexCount: t.nv, reservedVertexCount: t.nv, indexStart: t.i0, indexCount: t.ni, reservedIndexCount: t.ni,
        start: t.i0, count: t.ni, boundingBox, boundingSphere, active: true,
      });
      const id = this.addInstance(this._geometryCount++);
      this.boxes.push(boundingBox.clone()); box.union(boundingBox);
      this._centre[id * 3] = c.x; this._centre[id * 3 + 1] = c.y; this._centre[id * 3 + 2] = c.z;
      if (cs && cs.length > 2) this._cs1[id] = cs[1];
    }
    this.geometry.boundingBox = box; this.geometry.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    this.geometry.userData.ownArrays = true; // finished: a world's trimMemory (render/Memory.js) hands its arrays back after the upload
    this._shadow = false; this._view = null;
    /** @type {{ of: Float32Array, at: Int32Array }|null} */
    this.parts = parts;
    /** @type {import('../render/Culling.js').OcclusionCuller|null} */
    this.occlusion = null;
    this._arrange = (ids, n, cam) => this._order(ids, n, cam);
  }

  /** @param {number} i @returns {{ visible: boolean, updateWorldMatrix: () => void }} */
  tileProxy(i) {
    const b = this;
    return { get visible() { return b._instanceInfo[i].visible; }, set visible(v) { b.setVisibleAt(i, v); }, updateWorldMatrix() {} };
  }

  onBeforeShadow(renderer, object, camera, shadowCamera, geometry, depthMaterial, group) {
    this._shadow = true; this._view = camera;
    this.onBeforeRender(renderer, null, shadowCamera, geometry, depthMaterial, group);
    this._shadow = false;
  }

  onBeforeRender(renderer, scene, camera, geometry, material, group) {
    if (!this._shadow) this._view = camera;
    super.onBeforeRender(renderer, scene, camera, geometry, material, group);
  }

  /** A pass's tiles in three's order (those the occlusion culler hides dropped), each tile's detail by the view camera's distance. */
  _order(ids, n, cam) {
    if (!this._shadow) {
      const occ = this.occlusion;
      if (occ && this.perObjectFrustumCulled && this.material.depthTest) { let m = 0; for (let k = 0; k < n; k++) if (!occ.hiddenBox(cam, _b.copy(this.boxes[ids[k]]).applyMatrix4(this.matrixWorld))) ids[m++] = ids[k]; n = m; }
      const K = this._key, C = this._centre;
      _pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      for (let k = 0; k < n; k++) { const id = ids[k]; K[id] = _c.set(C[id * 3], C[id * 3 + 1], C[id * 3 + 2], 1).applyMatrix4(this.matrixWorld).applyMatrix4(_pv).z; }
      const s = this.material.transparent ? -1 : 1;
      ids.subarray(0, n).sort((a, b) => s * (K[a] - K[b]) || a - b);
    }
    const cs1 = this._cs1, cap = this._cap, far = this.detailFar;
    _eye.setFromMatrixPosition(this._view.matrixWorld);
    for (let k = 0; k < n; k++) {
      const id = ids[k];
      if (cs1[id] < 0) continue;
      const c = far !== Infinity && this.boxes[id].distanceToPoint(_eye) > far ? cs1[id] : ALL;
      if (cap[id] !== c) { cap[id] = c; this._geoVer++; }
    }
    const M = this.matrixWorld.elements;
    if (this.parts && !(M[0] === 1 && M[5] === 1 && M[10] === 1 && M[12] === 0 && M[13] === 0 && M[14] === 0)) this.parts = this._runs = null; // (moved: whole tiles)
    return this.parts ? this._stretches(ids, n, cam) : n;
  }

  /** The stretches of each tile's triangles to draw (CulledBatch's _runs), from its parts: those in the frustum, in the view not hidden. */
  _stretches(ids, n, cam) {
    const { of, at } = this.parts, P = viewPlanes(cam), info = this._geometryInfo, cap = this._cap, occ = !this._shadow && this.occlusion && this.material.depthTest && this.occlusion.ready(cam) ? this.occlusion : null;
    const R = this._runs || (this._runs = { ids: new Int32Array(256), starts: new Int32Array(256), counts: new Int32Array(256) });
    let m = 0;
    for (let k = 0; k < n; k++) {
      const id = ids[k], i0 = info[id].start, last = cap[id];
      let from = -1, to = -1;
      for (let q = at[id], e = at[id + 1]; q <= e; q++) {
        const o = q * 8;
        if (q < e && (of[o + 6] >= last || !boxInPlanes(P, of, o) || (occ && occ.hides(of[o], of[o + 1] - 0.1, of[o + 2], of[o + 3], of[o + 4] + 0.1, of[o + 5])))) continue;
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
}

/**
 * Move a static mesh's origin to the XZ centre of its geometry: vertices become local, the mesh's position takes
 * the centre, world positions are unchanged (float32 rounding apart). three.js sorts opaque objects front to back
 * by object position, so merged chunks that all sat at the world origin (identical sort keys, drawn in creation
 * order) are then drawn near to far: on immediate-mode GPUs that means less overdraw of expensive shaders and
 * earlier depth rejects (tile-based GPUs such as Apple's already shade each opaque pixel once). Plain (non-instanced)
 * meshes with a position attribute only; a mesh already localised (geometry.userData.localOrigin) is left alone.
 * Anything that later edits the geometry by world coordinates must subtract mesh.position. Returns the mesh.
 */
export function localizeMeshOrigin(mesh) {
  const g = mesh && mesh.geometry;
  if (!mesh || !mesh.isMesh || mesh.isInstancedMesh || !g || g.isInstancedBufferGeometry || !g.attributes.position || (g.userData && g.userData.localOrigin)) return mesh;
  if (!g.boundingBox) g.computeBoundingBox();
  const bb = g.boundingBox;
  if (!Number.isFinite(bb.min.x) || !Number.isFinite(bb.max.x)) return mesh;
  const cx = (bb.min.x + bb.max.x) * 0.5, cz = (bb.min.z + bb.max.z) * 0.5;
  if (!g.userData) g.userData = {};
  if (cx === 0 && cz === 0) { g.userData.localOrigin = [0, 0, 0]; return mesh; }
  const P = g.attributes.position.array;
  for (let i = 0; i < P.length; i += 3) { P[i] -= cx; P[i + 2] -= cz; }
  g.attributes.position.needsUpdate = true;
  bb.min.x -= cx; bb.max.x -= cx; bb.min.z -= cz; bb.max.z -= cz;
  if (g.boundingSphere) { g.boundingSphere.center.x -= cx; g.boundingSphere.center.z -= cz; } else g.computeBoundingSphere();
  g.userData.localOrigin = [cx, 0, cz];
  mesh.position.x += cx; mesh.position.z += cz;
  mesh.updateMatrix();
  return mesh;
}

/** chunkMesh() + swap the result into the mesh's parent at the same position in the child list. */
export function replaceWithChunks(mesh, o = {}) {
  const parent = mesh && mesh.parent;
  const r = chunkMesh(mesh, o);
  if (r === mesh || !parent) return r;
  const i = parent.children.indexOf(mesh);
  parent.remove(mesh);
  parent.add(r);
  // keep the original draw / traversal order
  const c = parent.children; c.splice(c.indexOf(r), 1); c.splice(Math.max(0, i), 0, r);
  return r;
}

/** Sum of triangles / tiles of a chunked group (debug). */
export function chunkStats(obj) {
  let tiles = 0, tris = 0;
  obj.traverse((m) => {
    if (m.isTileBatch) { tiles += m.instanceCount; tris += m._nextIndexStart / 3; } else if (m.isMesh && m.geometry) { tiles++; tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; }
  });
  return { tiles, tris };
}
