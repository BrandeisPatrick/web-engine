// ChunkCuller: frustum + distance culling for many static chunk objects (merged meshes, groups), driving
// object.visible so hidden chunks cost nothing in the render traversal (three skips invisible subtrees).
//   - world bounding spheres are computed once at add() (chunks are static; call refresh(obj) after moving one)
//   - distance culling is re-evaluated for at most `budget` chunks per frame (round-robin), with a 5% hysteresis
//     band; a camera jump > `teleportDistance` forces a full pass that frame
//   - frustum culling runs every frame on the distance-visible chunks (6 plane tests each). Shadow casters are
//     only distance-culled by default, because hiding them would also remove shadows they cast into view from
//     outside the frustum (three frustum-tests them per shadow camera anyway); `frustumHidesShadowCasters: true`
//     overrides that
// update() is allocation-free.
//
//   const culler = new ChunkCuller({ maxDistance: 1500, budget: 128 });
//   for (const m of chunkMeshes) culler.add(m);            // or add(m, { maxDistance: 600 })
//   per frame: culler.update(camera);  culler.stats -> { total, visible, tested }
import * as THREE from 'three';

const instanceClip = new THREE.Matrix4(), instanceView = new THREE.Frustum(), limit = new THREE.Sphere();

/**
 * Draw through the last visible instance. The prefix keeps every original
 * instance ID, so window lights and tints stay fixed when the camera turns.
 * Spheres are packed as xyzw in object space (w is the radius), or xyzw
 * positions with one conservative radius for the entire batch.
 */
export function visiblePrefix(camera, object, spheres, count, radius = 0, matrices = null) {
  if (camera.isArrayCamera) return count;
  instanceClip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(object.matrixWorld);
  instanceView.setFromProjectionMatrix(instanceClip, camera.coordinateSystem, camera.reversedDepth);
  while (count) {
    const j = count - 1, k = j * 4;
    if (!matrices || matrices[j * 16 + 15] !== 0) {
      limit.center.fromArray(spheres, k);
      limit.radius = (radius || spheres[k + 3]) + .1; // allow for float rounding
      if (instanceView.intersectsSphere(limit)) break;
    }
    count--;
  }
  return count;
}

export class ChunkCuller {
  /**
   * @param {object} [o]
   * @param {number} [o.maxDistance=Infinity]  default per-chunk draw distance (camera to sphere surface, m)
   * @param {number} [o.budget=128]            chunks whose distance is re-evaluated per frame
   * @param {boolean} [o.frustum=true]
   * @param {boolean} [o.frustumHidesShadowCasters=false]
   * @param {number} [o.teleportDistance=100]  camera jump that forces a full distance pass
   * @param {number} [o.padding=0]             added to every bounding radius (m)
   */
  constructor(o = {}) {
    this.maxDistance = o.maxDistance ?? Infinity;
    this.budget = Math.max(1, o.budget ?? 128);
    this.frustumOn = o.frustum !== false;
    this.hideCasters = !!o.frustumHidesShadowCasters;
    this.teleportDistance = o.teleportDistance ?? 100;
    this.padding = o.padding ?? 0;
    this.chunks = [];        // { obj, sphere, maxDist, near (distance-visible), selfFrustum }
    this._cursor = 0;
    this._frustum = new THREE.Frustum();
    this._pv = new THREE.Matrix4();
    this._last = new THREE.Vector3(Infinity, 0, 0);
    this.stats = { total: 0, visible: 0, tested: 0 };
  }

  /** Register a chunk. opts: { maxDistance, radius, center (world) } override the computed bounds. */
  add(obj, opts = {}) {
    const c = { obj, sphere: new THREE.Sphere(), maxDist: opts.maxDistance ?? this.maxDistance, near: true, selfFrustum: false, opts };
    this._bounds(c);
    c.selfFrustum = this.frustumOn && (this.hideCasters || !this._castsShadow(obj));
    if (c.selfFrustum) obj.frustumCulled = false; // we test it; skip three's second test
    this.chunks.push(c);
    this.stats.total = this.chunks.length;
    return c;
  }
  remove(obj) {
    const i = this.chunks.findIndex((c) => c.obj === obj);
    if (i < 0) return false;
    const c = this.chunks[i];
    if (c.selfFrustum) obj.frustumCulled = true;
    obj.visible = true;
    this.chunks.splice(i, 1);
    this.stats.total = this.chunks.length;
    return true;
  }
  /** Recompute a chunk's world bounds (after it moved). */
  refresh(obj) { const c = this.chunks.find((q) => q.obj === obj); if (c) this._bounds(c); }

  update(camera) {
    const ch = this.chunks, n = ch.length;
    if (!n) return;
    camera.updateMatrixWorld();
    const cp = _cp.setFromMatrixPosition(camera.matrixWorld);
    this._pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this._frustum.setFromProjectionMatrix(this._pv, camera.coordinateSystem);
    const jumped = this._last.distanceToSquared(cp) > this.teleportDistance * this.teleportDistance;
    this._last.copy(cp);
    // distance: budgeted round-robin (full pass after a jump)
    const count = jumped ? n : Math.min(n, this.budget);
    for (let k = 0; k < count; k++) {
      if (this._cursor >= n) this._cursor = 0;
      const c = ch[this._cursor++];
      const d = cp.distanceTo(c.sphere.center) - c.sphere.radius;
      c.near = d < c.maxDist * (c.near ? 1.05 : 1);
    }
    // frustum: every frame for distance-visible chunks
    let vis = 0;
    for (let i = 0; i < n; i++) {
      const c = ch[i];
      const v = c.near && (!c.selfFrustum || this._frustum.intersectsSphere(c.sphere));
      if (c.obj.visible !== v) c.obj.visible = v;
      if (v) vis++;
    }
    this.stats.visible = vis; this.stats.tested = count;
  }

  _bounds(c) {
    const o = c.opts, obj = c.obj;
    obj.updateWorldMatrix(true, true);
    if (o.center && o.radius) c.sphere.set(c.sphere.center.copy(o.center), o.radius);
    else if (obj.geometry && !obj.isInstancedMesh) {
      if (!obj.geometry.boundingSphere) obj.geometry.computeBoundingSphere();
      c.sphere.copy(obj.geometry.boundingSphere).applyMatrix4(obj.matrixWorld);
    } else {
      _box.setFromObject(obj);
      if (_box.isEmpty()) c.sphere.set(c.sphere.center.setFromMatrixPosition(obj.matrixWorld), 0);
      else _box.getBoundingSphere(c.sphere);
    }
    if (o.radius && !o.center) c.sphere.radius = o.radius;
    c.sphere.radius += this.padding;
  }
  _castsShadow(obj) { let s = false; obj.traverse((q) => { if (q.castShadow) s = true; }); return s; }
}
const _cp = new THREE.Vector3(), _box = new THREE.Box3();

// OcclusionCuller: the main camera's draws of objects fully hidden behind registered occluders are skipped. The
// occluders are vertical wall rectangles (a building builder records each outer wall it emits: mesh.userData.occluders,
// 6 floats per wall x0, z0, x1, z1, y0, y1 in the mesh's geometry space, facing (z1 - z0, x0 - x1)). Every frame, on the
// first draw of the camera, the walls of the visible occluder meshes facing the camera are rasterised on the CPU into a
// coarse tile grid (`cols` tiles across) that keeps, per tile, the farthest depth of the nearest wall covering the whole
// tile; then each drawn object's bounds (geometry box, or the bounding sphere's box for instanced / skinned / batched
// meshes) are tested: hidden when every tile its screen rectangle touches holds a wall nearer than its nearest point.
// It uses this frame's camera (jitter included), so an object that comes into view is drawn in the same frame, and it
// only ever skips what the depth test would have rejected: the picture is unchanged. Shadow and other passes are
// untouched (only draws with `camera` and a scene skip), so a hidden object still casts its shadow.
// Valid while every registered wall is drawn opaque whenever its mesh is visible (anything drawn instead of the mesh
// must cover the same walls: MapWorld's building tiles, whose LOD levels both hold every wall), and meshes are only
// translated. Objects with frustumCulled = false or a material without depthTest are never skipped.
//
//   const occ = new OcclusionCuller();  occ.attach(renderer, camera);  occ.add(mesh) / occ.remove(mesh)
//   occ.stats -> { occluders, walls, tested, hidden, ms }   (this frame; ms: main-thread time, build and tests)
//   occ.hiddenBox(camera, box)  a world box hidden in this render (a batch's own pieces: world/MeshChunker.js TileBatch)
//   occ.enabled = false (A/B)
export class OcclusionCuller {
  /**
   * @param {object} [o]
   * @param {number} [o.cols=192]     tiles across the screen (rows follow the aspect)
   * @param {number} [o.range=1500]  walls farther than this (m) are not rasterised
   * @param {number} [o.margin=0.5]  added to every tested box (m): vertex animation within three's own bounds slack
   */
  constructor(o = {}) {
    this.cols = o.cols ?? 192;
    this.range = o.range ?? 1500;
    this.margin = o.margin ?? 0.5;
    this.enabled = true;
    this.camera = null;
    this.meshes = new Set();
    this.stats = { occluders: 0, walls: 0, tested: 0, hidden: 0, ms: 0 };
    this._renderer = null; this._orig = null; this._frame = -1;
    this._rows = 0; this._occ = new Float32Array(0);
    this._memo = new Map();
    this._world = new WeakMap(); // mesh -> { t: [x, y, z] of matrixWorld, w: world walls }
    this._poly = new Float32Array(24); this._tmp = new Float32Array(24);
  }
  attach(renderer, camera) {
    this.detach();
    const self = this, orig = renderer.renderBufferDirect;
    this._renderer = renderer; this._orig = orig; this.camera = camera;
    renderer.renderBufferDirect = function (cam, scene, geometry, material, object, group) {
      if (cam === self.camera && scene !== null && self.enabled && cam.isPerspectiveCamera && self._hidden(cam, object)) return;
      orig.call(this, cam, scene, geometry, material, object, group);
    };
    return this;
  }
  detach() {
    if (this._renderer) this._renderer.renderBufferDirect = this._orig;
    this._renderer = null; this._orig = null;
  }
  add(mesh) { if (mesh.userData.occluders) this.meshes.add(mesh); }
  remove(mesh) { this.meshes.delete(mesh); this._world.delete(mesh); }

  /** Whether a world-space box is hidden behind the occluders for the camera's draws in this render (false for another camera). */
  hiddenBox(cam, box) {
    if (!this._renderer || !this.enabled || cam !== this.camera || !cam.isPerspectiveCamera) return false;
    this._frameOf(cam);
    const t0 = performance.now(), h = this._testBox(cam, _box.copy(box).expandByScalar(this.margin));
    this.stats.ms += performance.now() - t0;
    return h;
  }

  _frameOf(cam) { const f = this._renderer.info.render.frame; if (f !== this._frame) { this._frame = f; this._build(cam); } }

  _hidden(cam, obj) {
    this._frameOf(cam);
    let h = this._memo.get(obj);
    if (h === undefined) { const t0 = performance.now(); h = this._test(cam, obj); this._memo.set(obj, h); this.stats.ms += performance.now() - t0; }
    return h;
  }

  _build(cam) {
    const t0 = performance.now(), V = cam.matrixWorldInverse.elements, P = cam.projectionMatrix.elements, M = cam.matrixWorld.elements;
    const cols = this.cols, rows = Math.max(1, Math.round(cols * P[0] / P[5])), n = cols * rows;
    if (this._occ.length !== n) this._occ = new Float32Array(n);
    const occ = this._occ.fill(Infinity), cx = M[12], cz = M[14], r2 = this.range * this.range;
    const k2 = (P[0] * cols * 0.5) ** 2; // tiles per metre at 1 m depth, squared
    this._rows = rows; this._memo.clear();
    let walls = 0, meshes = 0;
    _fr.setFromProjectionMatrix(_pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (const mesh of this.meshes) {
      if (!visibleChain(mesh)) continue;
      const bb = boundsOf(mesh); // a tile wholly outside the view: none of its walls covers a tile
      if (bb && !_fr.intersectsBox(_box.copy(bb).applyMatrix4(mesh.matrixWorld))) continue;
      const w = this._worldWalls(mesh);
      meshes++;
      for (let i = 0; i < w.length; i += 6) {
        const x0 = w[i], z0 = w[i + 1], x1 = w[i + 2], z1 = w[i + 3], y0 = w[i + 4], y1 = w[i + 5];
        const nx = z1 - z0, nz = x0 - x1;
        if ((cx - x0) * nx + (cz - z0) * nz <= 0) continue; // seen from behind (inside the building): no cover
        const ex = Math.max(Math.min(cx, Math.max(x0, x1)), Math.min(x0, x1)) - cx, ez = Math.max(Math.min(cz, Math.max(z0, z1)), Math.min(z0, z1)) - cz;
        const d2 = ex * ex + ez * ez, m = Math.min(nx * nx + nz * nz, (y1 - y0) * (y1 - y0)) * k2;
        if (d2 > r2 || m < d2) continue; // too far, or its shorter side spans under about a tile: skipped (culls less, safe)
        walls++;
        this._wall(V, P, cam, cols, rows, occ, w, i); // the wall by index: doubles passed as arguments are boxed (garbage)
      }
    }
    const s = this.stats;
    s.occluders = meshes; s.walls = walls; s.tested = 0; s.hidden = 0; s.ms = performance.now() - t0;
  }

  // one wall: clip to the near plane, then per tile row the x range the polygon covers over the whole row, and per
  // tile the farthest depth of the wall's plane over the tile (1 / depth is affine on the screen: its minimum is at a
  // corner)
  _wall(V, P, cam, cols, rows, occ, w, i0) {
    const x0 = w[i0], z0 = w[i0 + 1], x1 = w[i0 + 2], z1 = w[i0 + 3], y0 = w[i0 + 4], y1 = w[i0 + 5], nx = z1 - z0, nz = x0 - x1;
    const p = this._poly;
    let k = 0;
    for (let c = 0; c < 4; c++) {
      const x = c === 0 || c === 3 ? x0 : x1, z = c === 0 || c === 3 ? z0 : z1, y = c < 2 ? y0 : y1;
      p[k++] = V[0] * x + V[4] * y + V[8] * z + V[12]; p[k++] = V[1] * x + V[5] * y + V[9] * z + V[13]; p[k++] = V[2] * x + V[6] * y + V[10] * z + V[14];
    }
    const m = clipNear(p, 4, this._tmp, cam);
    if (m < 3) return;
    const q = this._tmp; // clipped polygon (view space) -> tile coordinates in place
    let minY = Infinity, maxY = -Infinity, minX = Infinity, maxX = -Infinity;
    for (let i = 0; i < m; i++) {
      const vx = q[i * 3], vy = q[i * 3 + 1], vz = q[i * 3 + 2], iw = -1 / vz;
      const X = ((P[0] * vx + P[8] * vz + P[12]) * iw * 0.5 + 0.5) * cols, Y = ((P[5] * vy + P[9] * vz + P[13]) * iw * 0.5 + 0.5) * rows;
      q[i * 3] = X; q[i * 3 + 1] = Y;
      if (Y < minY) minY = Y; if (Y > maxY) maxY = Y; if (X < minX) minX = X; if (X > maxX) maxX = X;
    }
    const r0 = Math.max(0, Math.ceil(minY)), r1 = Math.min(rows, Math.floor(maxY));
    if (r1 <= r0 || maxX - minX < 1 || maxX <= 0 || minX >= cols) return; // covers no whole tile
    // the wall's plane in view space: n . X = c (c < 0 for a wall facing the camera); 1 / depth = (n . d) / c along the
    // ray d = ((ndcX + P8) / P0, (ndcY + P9) / P5, -1), written as a X + b Y + e in tile coordinates
    const wx = V[0] * nx + V[8] * nz, wy = V[1] * nx + V[9] * nz, wz = V[2] * nx + V[10] * nz;
    const cc = wx * p[0] + wy * p[1] + wz * p[2];
    if (cc >= 0) return;
    const a = (2 * wx) / (cols * P[0] * cc), b = (2 * wy) / (rows * P[5] * cc), e = (wx * (P[8] - 1) / P[0] + wy * (P[9] - 1) / P[5] - wz) / cc;
    for (let ty = r0; ty < r1; ty++) {
      let l0 = -Infinity, rr0 = Infinity;
      for (let s = 0; s < 2; s++) { // the polygon's x span at the row's bottom and top edges; covered = their overlap
        const yy = ty + s;
        let lo = Infinity, hi = -Infinity;
        for (let i = 0, j = m - 1; i < m; j = i++) {
          const Ya = q[i * 3 + 1], Yb = q[j * 3 + 1];
          if ((Ya - yy) * (Yb - yy) > 0 || Ya === Yb) continue;
          const X = q[i * 3] + ((yy - Ya) * (q[j * 3] - q[i * 3])) / (Yb - Ya);
          if (X < lo) lo = X; if (X > hi) hi = X;
        }
        if (lo > l0) l0 = lo; if (hi < rr0) rr0 = hi;
      }
      const c0 = Math.max(0, Math.ceil(l0)), c1 = Math.min(cols, Math.floor(rr0));
      const yb = b > 0 ? ty : ty + 1;
      for (let tx = c0; tx < c1; tx++) {
        const inv = a * (a > 0 ? tx : tx + 1) + b * yb + e;
        if (inv <= 0) continue;
        const d = 1 / inv, o = ty * cols + tx;
        if (d < occ[o]) occ[o] = d;
      }
    }
  }

  _test(cam, obj) {
    if (!obj.frustumCulled || !(obj.isMesh || obj.isLine || obj.isPoints)) return false;
    const mat = obj.material;
    if (Array.isArray(mat)) { for (const x of mat) if (!x.depthTest) return false; } else if (!mat || !mat.depthTest) return false;
    const box = boundsOf(obj);
    if (!box) return false;
    return this._testBox(cam, _box.copy(box).expandByScalar(this.margin).applyMatrix4(obj.matrixWorld));
  }

  /** b: a world box (margin added): hidden when every grid tile its screen rectangle touches has a wall nearer than it. */
  _testBox(cam, b) {
    this.stats.tested++;
    const V = cam.matrixWorldInverse.elements, P = cam.projectionMatrix.elements, cols = this.cols, rows = this._rows, occ = this._occ;
    let minD = Infinity, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let c = 0; c < 8; c++) {
      const x = c & 1 ? b.max.x : b.min.x, y = c & 2 ? b.max.y : b.min.y, z = c & 4 ? b.max.z : b.min.z;
      const vx = V[0] * x + V[4] * y + V[8] * z + V[12], vy = V[1] * x + V[5] * y + V[9] * z + V[13], vz = V[2] * x + V[6] * y + V[10] * z + V[14];
      if (-vz < cam.near) return false; // reaches the near plane
      if (-vz < minD) minD = -vz;
      const iw = -1 / vz, X = ((P[0] * vx + P[8] * vz + P[12]) * iw * 0.5 + 0.5) * cols, Y = ((P[5] * vy + P[9] * vz + P[13]) * iw * 0.5 + 0.5) * rows;
      if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y;
    }
    const tx0 = Math.max(0, Math.floor(x0)), tx1 = Math.min(cols - 1, Math.floor(x1)), ty0 = Math.max(0, Math.floor(y0)), ty1 = Math.min(rows - 1, Math.floor(y1));
    if (tx1 < tx0 || ty1 < ty0) return false;
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0, o = ty * cols + tx0; tx <= tx1; tx++, o++) if (!(occ[o] < minD)) return false;
    this.stats.hidden++;
    return true;
  }

  _worldWalls(mesh) {
    const e = mesh.matrixWorld.elements;
    let c = this._world.get(mesh);
    if (c && c.t[0] === e[12] && c.t[1] === e[13] && c.t[2] === e[14]) return c.w;
    const src = mesh.userData.occluders, lo = (mesh.geometry && mesh.geometry.userData.localOrigin) || ZERO3, w = new Float32Array(src.length);
    for (let i = 0; i < src.length; i += 6) { // translation only (see the header)
      w[i] = src[i] - lo[0] + e[12]; w[i + 1] = src[i + 1] - lo[2] + e[14]; w[i + 2] = src[i + 2] - lo[0] + e[12]; w[i + 3] = src[i + 3] - lo[2] + e[14];
      w[i + 4] = src[i + 4] - lo[1] + e[13]; w[i + 5] = src[i + 5] - lo[1] + e[13];
    }
    this._world.set(mesh, c = { t: [e[12], e[13], e[14]], w });
    return w;
  }
}
const ZERO3 = [0, 0, 0];
function visibleChain(o) { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; }
function boundsOf(obj) {
  if (obj.boundingSphere !== undefined) { // InstancedMesh / SkinnedMesh / BatchedMesh: the sphere three culls with
    if (obj.boundingSphere === null) obj.computeBoundingSphere();
    const s = obj.boundingSphere;
    return s.isEmpty() ? null : _sb.set(_sb.min.copy(s.center).subScalar(s.radius), _sb.max.copy(s.center).addScalar(s.radius));
  }
  const g = obj.geometry;
  if (!g) return null;
  if (!g.boundingBox) g.computeBoundingBox();
  return g.boundingBox.isEmpty() ? null : g.boundingBox;
}
// Sutherland-Hodgman against the plane z = -cam.near, keeping z <= that (in front of the near plane): n xyz triples in -> out
function clipNear(src, n, out, cam) {
  const zc = -cam.near;
  let m = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, az = src[i * 3 + 2], bz = src[j * 3 + 2], ain = az <= zc, bin = bz <= zc;
    if (ain) { out[m * 3] = src[i * 3]; out[m * 3 + 1] = src[i * 3 + 1]; out[m * 3 + 2] = az; m++; }
    if (ain !== bin) {
      const t = (zc - az) / (bz - az);
      out[m * 3] = src[i * 3] + t * (src[j * 3] - src[i * 3]); out[m * 3 + 1] = src[i * 3 + 1] + t * (src[j * 3 + 1] - src[i * 3 + 1]); out[m * 3 + 2] = zc; m++;
    }
  }
  return m;
}
const _sb = new THREE.Box3(), _fr = new THREE.Frustum(), _pm = new THREE.Matrix4();
