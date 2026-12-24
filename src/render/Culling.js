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

const _vm = new THREE.Matrix4(), _vf = new THREE.Frustum(), _pl = new Float64Array(24);
/** The six planes of a camera's frustum as numbers (nx, ny, nz, constant). */
export function viewPlanes(camera, out = _pl) {
  _vf.setFromProjectionMatrix(_vm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
  for (let i = 0; i < 6; i++) { const p = _vf.planes[i]; out[i * 4] = p.normal.x; out[i * 4 + 1] = p.normal.y; out[i * 4 + 2] = p.normal.z; out[i * 4 + 3] = p.constant; }
  return out;
}
/** 0: the box R[o..o+5] is outside the planes; 1: it crosses some; 2: it is inside all of them. */
export function boxInPlanes(P, R, o) {
  let all = 2;
  for (let i = 0; i < 24; i += 4) {
    const a = P[i], b = P[i + 1], c = P[i + 2], w = P[i + 3];
    if (a * (a > 0 ? R[o + 3] : R[o]) + b * (b > 0 ? R[o + 4] : R[o + 1]) + c * (c > 0 ? R[o + 5] : R[o + 2]) + w < 0) return 0;
    if (all === 2 && a * (a > 0 ? R[o] : R[o + 3]) + b * (b > 0 ? R[o + 1] : R[o + 4]) + c * (c > 0 ? R[o + 2] : R[o + 5]) + w < 0) all = 1;
  }
  return all;
}

/**
 * The pose a list was made for: same(camera) while the camera stands and looks as then, a jitter of its lens (TAA's, under
 * two pixels) aside. set(camera, out) also gives the planes of a view 1 % wider, so the list holds under that jitter.
 */
/**
 * The boxes of each eight rows in turn of a table of boxes (`stride` numbers a row, its box first): what a list asks about
 * before the eight themselves. { of: 6 numbers each, lit: whether each showed when last asked }
 */
export function eightsOf(R, stride) {
  const n = Math.floor(R.length / stride / 8), of = new Float32Array(n * 6);
  for (let g = 0; g < n; g++) for (let c = 0; c < 3; c++) {
    let a = Infinity, b = -Infinity;
    for (let o = g * 8 * stride, e = o + 8 * stride; o < e; o += stride) { if (R[o + c] < a) a = R[o + c]; if (R[o + 3 + c] > b) b = R[o + 3 + c]; }
    of[g * 6 + c] = a; of[g * 6 + 3 + c] = b;
  }
  return { of, lit: new Uint8Array(n) };
}

let _epoch = 0; // counts what makes every list out of date whatever its camera (hiding switched on or off)
export class Pose {
  constructor() { this.e = -1; this.v = new Float64Array(16); this.p = new Float64Array(4); }
  same(camera) {
    const V = camera.matrixWorldInverse.elements, P = camera.projectionMatrix.elements, v = this.v, p = this.p;
    if (this.e !== _epoch) return false;
    for (let i = 0; i < 16; i++) if (V[i] !== v[i]) return false;
    return P[0] === p[0] && P[5] === p[1] && Math.abs(P[8] - p[2]) < 0.004 && Math.abs(P[9] - p[3]) < 0.004;
  }
  set(camera, out) {
    const P = camera.projectionMatrix.elements;
    this.e = _epoch;
    this.v.set(camera.matrixWorldInverse.elements); this.p[0] = P[0]; this.p[1] = P[5]; this.p[2] = P[8]; this.p[3] = P[9];
    if (!out) return out;
    if (!camera.isPerspectiveCamera) return viewPlanes(camera, out);
    P[0] *= 0.99; P[5] *= 0.99;
    viewPlanes(camera, out);
    P[0] = this.p[0]; P[5] = this.p[1];
    return out;
  }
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

// OcclusionCuller: the main camera's draws of what is fully hidden behind registered occluders are skipped. The
// occluders are vertical wall rectangles (a building builder records each outer wall it emits: mesh.userData.occluders,
// 6 floats per wall x0, z0, x1, z1, y0, y1 in the mesh's geometry space, facing (z1 - z0, x0 - x1)). Once per camera
// pose the walls of the visible occluder meshes facing the camera are rasterised on the CPU into a coarse tile grid
// (`cols` tiles across) that keeps, per tile, the farthest depth of the nearest cover of the whole tile: one wall, or two
// that meet in the tile at a corner they share. A box or a sphere is hidden when every tile its screen rectangle
// touches holds a cover nearer than its nearest point.
// The grid is made from the pose the frame is drawn from (TAA's jitter left out: it moves a wall and what is behind it
// alike), so an object that comes into view is drawn in the same frame, and it only ever skips what the depth test would
// have rejected: the picture is unchanged. Shadow and other passes are untouched (only draws with `camera` and a scene
// skip), so a hidden object still casts its shadow.
// Valid while every registered wall is drawn opaque, no deeper than `recess` behind its face (a window's pane, a
// doorway), whenever its mesh is visible (anything drawn instead of the mesh must cover the same walls: MapWorld's
// building tiles, whose LOD levels both hold every wall), and meshes are only translated. Objects with
// frustumCulled = false or a material without depthTest are never skipped.
//
//   const occ = new OcclusionCuller();  occ.attach(renderer, camera);  occ.add(mesh) / occ.remove(mesh)
//   occ.stats -> { occluders, walls, tested, hidden, ms, builds }   (this pose; ms: main-thread time, build and tests)
//   occ.hiddenBox(camera, box)  a world box hidden in this render (a batch's own pieces: world/MeshChunker.js TileBatch)
//   if (occ.ready(camera)) ... occ.hides(x0, y0, z0, x1, y1, z1), occ.hidesSphere(x, y, z, r)   (the same for many
//                       pieces at once, world space, without the margin; before the render too: a system that writes its
//                       lists in update() asks with the camera where it will be drawn from)
//   occ.asks(seen, k)   whether a list has to ask for its piece k now: one hidden the last time (seen[k] 0) every time, so that
//                       it is drawn in the frame it shows; one that showed every eighth, so what goes out of sight is drawn a
//                       few frames longer. seen: a byte a piece, the list's own, set by what hides() answered. All after a jump.
//   occ.enabled = false (A/B)
const NB = 96, NEAR = 8;
const wallDist2 = (x, z, x0, z0, x1, z1) => { // from the point to the box round the wall, seen from above
  const a = x0 < x1 ? x0 : x1, b = x0 < x1 ? x1 : x0, c = z0 < z1 ? z0 : z1, d = z0 < z1 ? z1 : z0, ex = x < a ? a - x : x > b ? x - b : 0, ez = z < c ? c - z : z > d ? z - d : 0;
  return ex * ex + ez * ez;
};
const BLOCK = 8; // tiles across a block of the coarse level (its farthest cover)
export class OcclusionCuller {
  /**
   * @param {object} [o]
   * @param {number} [o.cols=160]     tiles across the screen (rows follow the aspect)
   * @param {number} [o.range=1500]  walls farther than this (m) are not rasterised
   * @param {number} [o.margin=0.5]  added to every tested object (m): vertex animation within three's own bounds slack
   * @param {number} [o.recess=1]    how far behind its face (m) a wall may be open: what is deeper is hidden
   */
  constructor(o = {}) {
    this.cols = o.cols ?? 160;
    this.range = o.range ?? 1500;
    this.margin = o.margin ?? 0.5;
    this.recess = o.recess ?? 1;
    this._on1 = true;
    this.camera = null;
    this.meshes = new Set();
    /** What draws by a list of its own for each pass ({ prepare(renderer, camera) }): prepare() has the view's made before the frame. */
    this.lists = new Set();
    /** The frustum prepare() makes the lists for (a percent wider than the view), for its lists. */
    this.planes = new Float64Array(24); this._ahead = new Pose(); this._made = this._other = false;
    this.stats = { occluders: 0, walls: 0, tested: 0, hidden: 0, ms: 0, builds: 0 };
    this._renderer = null; this._orig = null; this._frame = -1;
    this._rows = 0; this._occ = new Float32Array(0);
    // a tile's half covers: the corner (its key) where a wall that covers the tile's left (right) part ends, and its depth
    this._lk = new Int32Array(0); this._ld = this._occ; this._rk = this._lk; this._rd = this._occ;
    this._far = this._occ; this._bw = 0; // the blocks' farthest cover
    this._V = new Float64Array(16); this._P = new Float64Array(16); this._near = 0; this._stale = true; this._on = []; this._seen = -2;
    this._at = { x: 0, z: 0, k2: 0, stale: true, n: 0, c: [], i: [] }; // _choose's: per mesh its walls (c) and which of them (i)
    this._memo = new Map();
    this._world = new WeakMap(); // mesh -> { t: [x, y, z] of matrixWorld, w: world walls, k: their corners' keys }
    this._poly = new Float32Array(24); this._tmp = new Float32Array(24); this._ends = new Float64Array(8);
    this.tick = 0; this.jump = true; this._was = new Float64Array(6); // asks()'s
    this._near2 = Array.from({ length: NB }, () => ({ n: 0, c: [], i: [] })); // a build's walls by distance: whose (_worldWalls), which
  }
  /** false: nothing is hidden (an A/B at runtime); every list is made again. */
  get enabled() { return this._on1; }
  set enabled(v) { if (!!v !== this._on1) { this._on1 = !!v; _epoch++; this.jump = this._stale = true; } }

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
  /**
   * The view's lists made now and sent to the GPU, by the camera's pose (after everything of the frame has moved): in the
   * middle of a pass an upload splits it in two on Apple's GPUs. What changes after it is made again as it is drawn.
   */
  prepare() {
    const cam = this.camera, r = this._renderer;
    if (!cam || !r || !this.enabled) return;
    cam.updateWorldMatrix(true, false);
    this.ready(cam); this._ahead.set(cam, this.planes);
    for (const l of this.lists) l.prepare(r, cam);
    this._made = true;
  }

  /**
   * Hooks a scene's renders, before three looks at what is visible: the view's lists made again if its camera moved since
   * prepare(), and for another camera (a mirror, a cube) what the view alone has hidden shown (a list's showAll()).
   */
  watch(scene) {
    const prev = scene.onBeforeRender, self = this;
    scene.onBeforeRender = function (renderer, sc, camera, target) {
      prev.call(this, renderer, sc, camera, target);
      if (!self._made) return;
      if (camera === self.camera && self.enabled) { if (self._other || !self._ahead.same(camera)) { self._other = false; self.prepare(); } }
      else if (!self._other) { self._other = true; for (const l of self.lists) if (l.showAll) l.showAll(); }
    };
    return this;
  }
  add(mesh) { if (mesh.userData.occluders) { this.meshes.add(mesh); this._stale = this._at.stale = true; } }
  remove(mesh) { if (this.meshes.delete(mesh)) this._stale = this._at.stale = true; this._world.delete(mesh); }

  /** Whether a world-space box is hidden behind the occluders for the camera's draws in this render (false for another camera). */
  hiddenBox(cam, box) {
    if (!this._renderer || !this.ready(cam)) return false;
    const t0 = performance.now(), m = this.margin, a = box.min, b = box.max, h = this.hides(a.x - m, a.y - m, a.z - m, b.x + m, b.y + m, b.z + m);
    this.stats.ms += performance.now() - t0;
    return h;
  }

  asks(seen, k) { return this.jump || seen[k] === 0 || ((this.tick + k) & 7) === 0; }

  /** Whether none of the eight in block g of `E` (eightsOf) can show. */
  dark(E, g) {
    if (!this.asks(E.lit, g)) return false;
    const o = g * 6, B = E.of, h = this.hides(B[o], B[o + 1], B[o + 2], B[o + 3], B[o + 4], B[o + 5]);
    E.lit[g] = +!h;
    return h;
  }

  /** The grid made for `cam` as it stands (its matrixWorldInverse up to date): hides() and hidesSphere() answer for it. */
  ready(cam) {
    if (!this.enabled || cam !== this.camera || !cam.isPerspectiveCamera) return false;
    if (this._moved(cam)) this._build(cam);
    return true;
  }

  // another pose or lens than the grid's (but for a jitter of the projection, or a lens a percent wider: Pose), or other occluders
  _moved(cam) {
    if (this._stale || cam.near !== this._near) return true;
    const V = cam.matrixWorldInverse.elements, P = cam.projectionMatrix.elements, v = this._V, p = this._P;
    for (let i = 0; i < 16; i++) if (V[i] !== v[i]) return true;
    if (Math.abs(P[0] / p[0] - 1) > 0.015 || Math.abs(P[5] / p[5] - 1) > 0.015 || Math.abs(P[8] - p[8]) > 0.01 || Math.abs(P[9] - p[9]) > 0.01) return true;
    // the occluders drawn: a tile hidden or shown since (looked at once a render)
    const f = this._renderer ? this._renderer.info.render.frame : -1;
    if (f === this._seen) return false;
    this._seen = f;
    let k = 0;
    for (const m of this.meshes) if (visibleChain(m) !== this._on[k++]) return true;
    return false;
  }

  _hidden(cam, obj) {
    const f = this._renderer.info.render.frame;
    if (f !== this._frame) { this._frame = f; this._memo.clear(); if (this._moved(cam)) this._build(cam); }
    let h = this._memo.get(obj);
    if (h === undefined) { const t0 = performance.now(); h = this._test(obj); this._memo.set(obj, h); this.stats.ms += performance.now() - t0; }
    return h;
  }

  _build(cam) {
    const t0 = performance.now(), V = this._V, P = this._P, M = cam.matrixWorld.elements;
    { // a jump, or a turn of more than some 15 degrees
      const w = this._was;
      this.tick = (this.tick + 1) & 0xffff;
      this.jump = (M[12] - w[0]) ** 2 + (M[13] - w[1]) ** 2 + (M[14] - w[2]) ** 2 > 100 || M[8] * w[3] + M[9] * w[4] + M[10] * w[5] < 0.96;
      w[0] = M[12]; w[1] = M[13]; w[2] = M[14]; w[3] = M[8]; w[4] = M[9]; w[5] = M[10];
    }
    V.set(cam.matrixWorldInverse.elements); P.set(cam.projectionMatrix.elements); this._near = cam.near; this._stale = false;
    const cols = this.cols, rows = Math.max(1, Math.round(cols * P[0] / P[5])), n = cols * rows;
    if (this._occ.length !== n) {
      this._occ = new Float32Array(n); this._ld = new Float32Array(n); this._rd = new Float32Array(n); this._lk = new Int32Array(n); this._rk = new Int32Array(n);
      this._bw = Math.ceil(cols / BLOCK); this._far = new Float32Array(this._bw * Math.ceil(rows / BLOCK));
    }
    this._occ.fill(Infinity); this._lk.fill(0); this._rk.fill(0);
    const cx = M[12], cz = M[14], r2 = this.range * this.range, k2 = (P[0] * cols * 0.5) ** 2; // tiles per metre at 1 m depth, squared
    this._rows = rows; this._memo.clear();
    let walls = 0;
    _fr.setFromProjectionMatrix(_pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), cam.coordinateSystem, cam.reversedDepth);
    const Lp = _fr.planes[1].normal, Rp = _fr.planes[0].normal, lw = -_fr.planes[1].constant, rw = -_fr.planes[0].constant;
    // the walls that may count from about here, all round: chosen again every NEAR metres (a dense city has ten thousands)
    const A = this._at;
    let q = 0, same = !A.stale && (cx - A.x) ** 2 + (cz - A.z) ** 2 < NEAR * NEAR && A.k2 === k2;
    for (const mesh of this.meshes) { const on = visibleChain(mesh); if (this._on[q] !== on) { this._on[q] = on; same = false; } q++; }
    if (this._on.length !== q) { this._on.length = q; same = false; }
    if (!same) this._choose(cx, cz, k2, r2);
    for (let g = 0; g < A.n; g++) {
      const c = A.c[g], w = c.w, I = A.i[g];
      for (let e = 0, i; (i = I[e]) >= 0; e++) {
        const x0 = w[i], z0 = w[i + 1], x1 = w[i + 2], z1 = w[i + 3], y0 = w[i + 4], y1 = w[i + 5], nx = z1 - z0, nz = x0 - x1;
        if ((cx - x0) * nx + (cz - z0) * nz <= 0) continue; // seen from behind (inside the building): no cover
        const la = Lp.x * x0 + Lp.z * z0, lb = Lp.x * x1 + Lp.z * z1, ra = Rp.x * x0 + Rp.z * z0, rb = Rp.x * x1 + Rp.z * z1;
        if ((la > lb ? la : lb) + (Lp.y > 0 ? Lp.y * y1 : Lp.y * y0) < lw || (ra > rb ? ra : rb) + (Rp.y > 0 ? Rp.y * y1 : Rp.y * y0) < rw) continue; // beside the view
        const d2 = wallDist2(cx, cz, x0, z0, x1, z1), l2 = nx * nx + nz * nz, h2 = (y1 - y0) * (y1 - y0);
        if ((l2 < h2 ? l2 : h2) * k2 < d2) continue; // its shorter side spans under about a tile: skipped (culls less, safe)
        // near to far, by eighths of an octave: most far walls then stand behind what is covered already
        const b = Math.min(NB - 1, Math.max(0, (Math.log2(d2 + 1) * 4) | 0)), L = this._near2[b];
        let n = L.n; if (n === L.c.length) L.c.push(null), L.i.push(0);
        L.c[n] = c; L.i[n] = i; L.n = n + 1;
      }
    }
    for (const L of this._near2) { for (let k = 0; k < L.n; k++) { if (this._wall(cam, L.c[k], L.i[k])) walls++; L.c[k] = null; } L.n = 0; }
    // the coarse level: a block's farthest cover (Infinity: some tile of it is open)
    const occ = this._occ, far = this._far, bw = this._bw;
    for (let y = 0, b = 0; y < rows; y += BLOCK) for (let x = 0; x < cols; x += BLOCK, b++) {
      let f = 0;
      for (let ty = y, ye = Math.min(rows, y + BLOCK), xe = Math.min(cols, x + BLOCK); ty < ye && f < Infinity; ty++) for (let o = ty * cols + x, e = ty * cols + xe; o < e; o++) if (occ[o] > f) f = occ[o];
      far[b] = f;
    }
    this._bw = bw;
    const s = this.stats;
    s.occluders = A.n; s.walls = walls; s.tested = 0; s.hidden = 0; s.builds++; s.ms = performance.now() - t0;
  }

  /** The walls that may cover a tile from within NEAR metres of (cx, cz), whatever the camera's direction: per mesh their places, -1 after the last. */
  _choose(cx, cz, k2, r2) {
    const A = this._at;
    A.x = cx; A.z = cz; A.k2 = k2; A.stale = false; A.n = 0;
    for (const mesh of this.meshes) {
      if (!visibleChain(mesh)) continue;
      const c = this._worldWalls(mesh), w = c.w;
      let I = A.i[A.n], n = 0;
      if (!I || I.length < w.length / 6 + 1) I = A.i[A.n] = new Int32Array(w.length / 6 + 1);
      for (let i = 0; i < w.length; i += 6) {
        const x0 = w[i], z0 = w[i + 1], x1 = w[i + 2], z1 = w[i + 3], nx = z1 - z0, nz = x0 - x1, l2 = nx * nx + nz * nz, f = (cx - x0) * nx + (cz - z0) * nz;
        if (f <= 0 && f * f > NEAR * NEAR * l2) continue; // behind it, and still there NEAR metres on
        const d = Math.max(0, Math.sqrt(wallDist2(cx, cz, x0, z0, x1, z1)) - NEAR), h = w[i + 5] - w[i + 4];
        if (d * d > r2 || Math.min(l2, h * h) * k2 < d * d) continue;
        I[n++] = i;
      }
      if (!n) continue;
      I[n] = -1; A.c[A.n++] = c;
    }
  }

  // one wall: clip to the near plane, then per tile row the x range the polygon covers over the whole row, and per
  // tile the farthest depth, over the tile, of the wall's plane `recess` behind its face (1 / depth is affine on the
  // screen: its minimum is at a corner). Where an upright end of the wall crosses the row within one tile, that tile is
  // half covered, up to the corner's line: the wall that goes on from the same corner covers the rest of it.
  _wall(cam, c, i0) {
    const V = this._V, P = this._P, cols = this.cols, rows = this._rows, occ = this._occ, w = c.w;
    const x0 = w[i0], z0 = w[i0 + 1], x1 = w[i0 + 2], z1 = w[i0 + 3], y0 = w[i0 + 4], y1 = w[i0 + 5], nx = z1 - z0, nz = x0 - x1;
    const p = this._poly;
    let k = 0;
    for (let c = 0; c < 4; c++) {
      const x = c === 0 || c === 3 ? x0 : x1, z = c === 0 || c === 3 ? z0 : z1, y = c < 2 ? y0 : y1;
      p[k++] = V[0] * x + V[4] * y + V[8] * z + V[12]; p[k++] = V[1] * x + V[5] * y + V[9] * z + V[13]; p[k++] = V[2] * x + V[6] * y + V[10] * z + V[14];
    }
    const m = clipNear(p, 4, this._tmp, cam);
    if (m < 3) return false;
    const q = this._tmp; // clipped polygon (view space) -> tile coordinates in place
    let minY = Infinity, maxY = -Infinity, minX = Infinity, maxX = -Infinity;
    for (let i = 0; i < m; i++) {
      const vx = q[i * 3], vy = q[i * 3 + 1], vz = q[i * 3 + 2], iw = -1 / vz;
      const X = ((P[0] * vx + P[8] * vz + P[12]) * iw * 0.5 + 0.5) * cols, Y = ((P[5] * vy + P[9] * vz + P[13]) * iw * 0.5 + 0.5) * rows;
      q[i * 3] = X; q[i * 3 + 1] = Y;
      if (Y < minY) minY = Y; if (Y > maxY) maxY = Y; if (X < minX) minX = X; if (X > maxX) maxX = X;
    }
    const r0 = Math.max(0, Math.ceil(minY)), r1 = Math.min(rows, Math.floor(maxY));
    if (r1 <= r0 || maxX <= 0 || minX >= cols) return false; // covers no whole tile
    { // nothing new where nearer walls cover all of it
      let d = Infinity; for (let i = 2; i < 12; i += 3) if (-p[i] < d) d = -p[i];
      let open = d < this._near;
      const xa = minX > 0 ? Math.floor(minX) : 0, xb = maxX < cols ? Math.floor(maxX) : cols - 1;
      for (let ty = r0; ty < r1 && !open; ty++) for (let o = ty * cols + xa, e = ty * cols + xb; o <= e; o++) if (occ[o] > d) { open = true; break; }
      if (!open) return false;
    }
    // the wall's plane in view space: n . X = c (c < 0 for a wall facing the camera); 1 / depth = (n . d) / c along the
    // ray d = ((ndcX + P8) / P0, (ndcY + P9) / P5, -1), written as a X + b Y + e in tile coordinates
    const wx = V[0] * nx + V[8] * nz, wy = V[1] * nx + V[9] * nz, wz = V[2] * nx + V[10] * nz;
    let cc = wx * p[0] + wy * p[1] + wz * p[2];
    if (cc >= 0) return false;
    cc -= this.recess * Math.sqrt(nx * nx + nz * nz);
    const a = (2 * wx) / (cols * P[0] * cc), b = (2 * wy) / (rows * P[5] * cc), e = (wx * (P[8] - 1) / P[0] + wy * (P[9] - 1) / P[5] - wz) / cc;
    // its two upright ends on the screen: x at the bottom, y, slope; which one is the wall's right
    const E = this._ends;
    for (let s = 0; s < 2; s++) {
      const lo = s ? 3 : 0, hi = s ? 6 : 9, zl = p[lo + 2], zh = p[hi + 2];
      if (-zl < this._near || -zh < this._near) { E[s * 4 + 1] = Infinity; E[s * 4 + 2] = -Infinity; continue; }
      const Xl = ((P[0] * p[lo] + P[8] * zl + P[12]) / -zl * 0.5 + 0.5) * cols, Yl = ((P[5] * p[lo + 1] + P[9] * zl + P[13]) / -zl * 0.5 + 0.5) * rows;
      const Xh = ((P[0] * p[hi] + P[8] * zh + P[12]) / -zh * 0.5 + 0.5) * cols, Yh = ((P[5] * p[hi + 1] + P[9] * zh + P[13]) / -zh * 0.5 + 0.5) * rows;
      E[s * 4] = Xl; E[s * 4 + 1] = Yl; E[s * 4 + 2] = Yh; E[s * 4 + 3] = (Xh - Xl) / (Yh - Yl);
    }
    const K = c.k, k0 = K[i0 / 3], k1 = K[i0 / 3 + 1]; // (seen from its front a wall runs from right to left: p0 is its right end)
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
      if (!(rr0 > 0) || !(l0 < cols)) continue;
      const c0 = Math.max(0, Math.ceil(l0)), c1 = Math.min(cols, Math.floor(rr0));
      const yb = b * (b > 0 ? ty : ty + 1) + e;
      for (let tx = c0, o = ty * cols + c0; tx < c1; tx++, o++) {
        const inv = a * (a > 0 ? tx : tx + 1) + yb;
        if (inv <= 0) continue;
        const d = 1 / inv;
        if (d < occ[o]) occ[o] = d;
      }
      for (let s = 0; s < 2; s++) { // the tile each end's line crosses this row in
        const Yl = E[s * 4 + 1], Yh = E[s * 4 + 2];
        if (!(Yl <= ty && Yh >= ty + 1)) continue;
        const xa = E[s * 4] + (ty - Yl) * E[s * 4 + 3], xb = xa + E[s * 4 + 3], tx = Math.floor(Math.min(xa, xb));
        if (tx < 0 || tx >= cols || Math.max(xa, xb) > tx + 1) continue;
        const right = xa + xb > l0 + rr0; // the wall's right end: the tile's left part is covered, from its left edge on
        if (right ? l0 > tx : rr0 < tx + 1) continue;
        const inv = a * (a > 0 ? tx : tx + 1) + yb;
        if (inv <= 0) continue;
        const d = 1 / inv, o = ty * cols + tx, key = s ? k1 : k0;
        const mk = right ? this._lk : this._rk, md = right ? this._ld : this._rd, ok = right ? this._rk : this._lk, od = right ? this._rd : this._ld;
        if (!mk[o] || d < md[o]) { mk[o] = key; md[o] = d; }
        if (ok[o] === key) { const f = d > od[o] ? d : od[o]; if (f < occ[o]) occ[o] = f; }
      }
    }
    return true;
  }

  _test(obj) {
    if (!obj.frustumCulled || !(obj.isMesh || obj.isLine || obj.isPoints)) return false;
    const mat = obj.material;
    if (Array.isArray(mat)) { for (const x of mat) if (!x.depthTest) return false; } else if (!mat || !mat.depthTest) return false;
    const box = boundsOf(obj);
    if (!box) return false;
    const { min: a, max: b } = _box.copy(box).expandByScalar(this.margin).applyMatrix4(obj.matrixWorld);
    return this.hides(a.x, a.y, a.z, b.x, b.y, b.z);
  }

  /** A world box (no margin added) hidden from the grid's pose (ready()): every tile its screen rectangle touches has a cover nearer than it. */
  hides(ax, ay, az, bx, by, bz) {
    this.stats.tested++;
    const V = this._V, P = this._P, cols = this.cols, rows = this._rows, near = this._near;
    // its nearest depth, and first the tile its middle is in: most of what shows, shows there
    const V2 = V[2], V6 = V[6], V10 = V[10], mx = (ax + bx) * 0.5, my = (ay + by) * 0.5, mz = (az + bz) * 0.5, md = -(V2 * mx + V6 * my + V10 * mz + V[14]);
    const minD = md - (V2 < 0 ? -V2 : V2) * (bx - mx) - (V6 < 0 ? -V6 : V6) * (by - my) - (V10 < 0 ? -V10 : V10) * (bz - mz);
    if (minD < near) return false; // reaches the near plane
    {
      const X = ((P[0] * (V[0] * mx + V[4] * my + V[8] * mz + V[12]) / md - P[8]) * 0.5 + 0.5) * cols, Y = ((P[5] * (V[1] * mx + V[5] * my + V[9] * mz + V[13]) / md - P[9]) * 0.5 + 0.5) * rows;
      if (X >= 0 && X < cols && Y >= 0 && Y < rows && !(this._occ[(Y | 0) * cols + (X | 0)] < minD)) return false;
    }
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let c = 0; c < 8; c++) {
      const x = c & 1 ? bx : ax, y = c & 2 ? by : ay, z = c & 4 ? bz : az;
      const vz = V2 * x + V6 * y + V10 * z + V[14];
      const vx = V[0] * x + V[4] * y + V[8] * z + V[12], vy = V[1] * x + V[5] * y + V[9] * z + V[13];
      const iw = -0.5 / vz, X = ((P[0] * vx + P[8] * vz + P[12]) * iw + 0.5) * cols, Y = ((P[5] * vy + P[9] * vz + P[13]) * iw + 0.5) * rows;
      if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y;
    }
    return this._covered(x0, x1, y0, y1, minD);
  }

  /** The same for a world sphere. */
  hidesSphere(x, y, z, r) {
    this.stats.tested++;
    const V = this._V, P = this._P, cols = this.cols, rows = this._rows;
    const d = -(V[2] * x + V[6] * y + V[10] * z + V[14]), dn = d - r, df = d + r;
    if (dn < this._near) return false;
    const vx = V[0] * x + V[4] * y + V[8] * z + V[12], vy = V[1] * x + V[5] * y + V[9] * z + V[13];
    const xl = vx - r, xh = vx + r, yl = vy - r, yh = vy + r, w = 0.5 * cols, h = 0.5 * rows; // (the box round it in view space)
    return this._covered((P[0] * xl / (xl < 0 ? dn : df) - P[8] + 1) * w, (P[0] * xh / (xh > 0 ? dn : df) - P[8] + 1) * w,
      (P[5] * yl / (yl < 0 ? dn : df) - P[9] + 1) * h, (P[5] * yh / (yh > 0 ? dn : df) - P[9] + 1) * h, dn);
  }

  // every tile the rectangle (tile coordinates) touches holds a cover nearer than minD: whole blocks first
  _covered(x0, x1, y0, y1, minD) {
    const cols = this.cols, rows = this._rows, occ = this._occ, far = this._far, bw = this._bw;
    const tx0 = x0 > 0 ? Math.floor(x0) : 0, tx1 = x1 < cols ? Math.floor(x1) : cols - 1, ty0 = y0 > 0 ? Math.floor(y0) : 0, ty1 = y1 < rows ? Math.floor(y1) : rows - 1;
    if (tx1 < tx0 || ty1 < ty0) return false;
    if (!(occ[ty0 * cols + tx0] < minD && occ[ty1 * cols + tx1] < minD)) return false;
    for (let by = ty0 >> 3, be = ty1 >> 3; by <= be; by++) for (let bx = tx0 >> 3, bz = tx1 >> 3; bx <= bz; bx++) {
      if (far[by * bw + bx] < minD) continue;
      const xe = Math.min(tx1, bx * BLOCK + BLOCK - 1), ye = Math.min(ty1, by * BLOCK + BLOCK - 1);
      for (let ty = Math.max(ty0, by * BLOCK); ty <= ye; ty++) for (let o = ty * cols + Math.max(tx0, bx * BLOCK), e = ty * cols + xe; o <= e; o++) if (!(occ[o] < minD)) return false;
    }
    this.stats.hidden++;
    return true;
  }

  _worldWalls(mesh) {
    mesh.updateWorldMatrix(true, false); // (a tile attached in this update has not been through a render yet)
    const e = mesh.matrixWorld.elements;
    let c = this._world.get(mesh);
    if (c && c.t[0] === e[12] && c.t[1] === e[13] && c.t[2] === e[14]) return c;
    const src = mesh.userData.occluders, lo = (mesh.geometry && mesh.geometry.userData.localOrigin) || ZERO3, n = src.length, w = new Float32Array(n), k = new Int32Array(n / 3);
    for (let i = 0; i < n; i += 6) { // translation only (see the header)
      w[i] = src[i] - lo[0] + e[12]; w[i + 1] = src[i + 1] - lo[2] + e[14]; w[i + 2] = src[i + 2] - lo[0] + e[12]; w[i + 3] = src[i + 3] - lo[2] + e[14];
      w[i + 4] = src[i + 4] - lo[1] + e[13]; w[i + 5] = src[i + 5] - lo[1] + e[13];
      k[i / 3] = corner(src[i], src[i + 1]); k[i / 3 + 1] = corner(src[i + 2], src[i + 3]); // (the ring's own numbers: the same for both walls)
    }
    this._world.set(mesh, c = { t: [e[12], e[13], e[14]], w, k });
    return c;
  }
}
// a corner's key: its position's bits mixed into a number that is not 0
const _cf = new Float32Array(2), _ci = new Int32Array(_cf.buffer);
function corner(x, z) { _cf[0] = x; _cf[1] = z; let h = Math.imul(_ci[0], 73856093) ^ Math.imul(_ci[1], 19349663); h ^= h >>> 15; return Math.imul(h, 0x2c1b3c6d) || 1; }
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
