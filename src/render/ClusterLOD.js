// Cluster LOD at run time: models whose levels of detail were built as a cluster hierarchy (tools/cluster-lod.mjs) are
// drawn at the cut where every piece is as coarse as it can be with its error under a threshold in pixels, instead of
// switching hand-made levels by distance.
//
// The rule (Nanite's): every cluster was made by simplifying a group (its producer; none for the model's own triangles)
// and is replaced, with its group's other clusters, by the clusters of its consumer group (none at the roots). A group
// is "taken" when its error in metres, projected from the nearest point of its bounding sphere, is at most `threshold`
// pixels; a cluster is drawn when its producer is taken (or it has none) and its consumer is not (or it has none).
// Errors and spheres grow up the hierarchy, so the drawn clusters are one consistent cut: each part of the surface
// once, and no cracks, because a group's border was locked when it was simplified. Hysteresis: a group already
// refined coarsens again only under `threshold x (1 - hysteresis)`; a group taken forces its children taken, so the
// cut stays consistent. The drawn clusters are then culled by the camera's frustum.
//
// Drawing: one mesh per material over every model added (one draw call each, as the hand-made levels had), its index
// buffer rewritten with the drawn clusters' triangles when the cut changes, from the first cluster that changed
// (WebGL2 without WEBGL_multi_draw, and ANGLE on Metal, which issues a multi-draw as separate draws: one call per
// cluster would be hundreds of calls). Materials and shader patches are untouched; only index ranges change. The
// attributes keep their loaded types (8-bit normals and colours), the index is 16-bit where a mesh has under 65,536
// vertices. With `shadow` one positions-only mesh over every material (corners welded) casts the shadow of a cut of
// its own, `shadowError` times coarser (4: a shadow map's texel covers several pixels; not frustum-culled: casters
// outside the view still cast into it), and draws nothing in camera passes.
//
//   const lods = await readClusterLOD(gltf);                          // per mesh with extras.clusterLod: { name, prims, lod }
//   const batch = new ClusterLODBatch({ threshold: 2, shadow: true }); // tier: 2 px desktop, 1.5 px phones; shadowError 4
//   batch.add(lods[0], matrix); ...; scene.add(batch.build());
//   per frame, after the camera moved: batch.update(camera, heightInPixels)   -> stats
//   a model that arrives in play: const work = batch.steps(); work.next() until done, a few ms a frame, then batch.group
//   batch.stats: { clusters, triangles (drawn in view), casterTriangles (the shadow's cut), uploads (indices written),
//                  ms (this update), msMax }
import * as THREE from 'three';

/**
 * @typedef {object} ClusterHierarchy  one model's hierarchy (tools/cluster-lod.mjs, mesh extras `clusterLod`)
 * @property {number} G  groups
 * @property {number} C  clusters
 * @property {number} M  materials (primitives), in primitive order
 * @property {Float32Array} groups   G x [cx, cy, cz, r, error (m)]
 * @property {Float32Array} spheres  C x [cx, cy, cz, r]: each cluster's own bounds (culling)
 * @property {Int32Array} links      C x [producer group, consumer group], -1: none
 * @property {Uint32Array} offsets   M x (C + 1): material m's cluster c is indices [off[m][c], off[m][c + 1])
 */

/**
 * The cluster hierarchies of a loaded glTF: one per mesh with `extras.clusterLod`, as { name, prims: [{ geometry,
 * material }] (primitive order), lod: ClusterHierarchy }. The geometry's index holds every level, cluster after cluster.
 * @param {{ parser: any }} gltf  GLTFLoader's result
 */
export async function readClusterLOD(gltf) {
  const { parser } = gltf, out = [];
  for (const [i, def] of parser.json.meshes.entries()) {
    const x = def.extras && def.extras.clusterLod;
    if (!x) continue;
    const [obj, buf] = await Promise.all([parser.getDependency('mesh', i), parser.getDependency('bufferView', x.table)]);
    const { groups: G, clusters: C, materials: M } = x, meshes = obj.isMesh ? [obj] : obj.children;
    out.push({
      name: def.name, prims: meshes.map((m) => ({ geometry: m.geometry, material: m.material })),
      lod: { G, C, M, groups: new Float32Array(buf, 0, G * 5), spheres: new Float32Array(buf, G * 20, C * 4), links: new Int32Array(buf, G * 20 + C * 16, C * 2), offsets: new Uint32Array(buf, G * 20 + C * 24, M * (C + 1)) },
    });
  }
  return out;
}

const STEP = 2048; // corners copied or welded in one step of the build

// corners welded by position: at(x, y, z) -> the position's number, a new one added to `pos` (count: how many so far). An
// open hash on the floats' bits: a string per corner took several times as long, and a landmark loaded in play has a frame's time
function welder(corners) {
  const size = 2 << Math.ceil(Math.log2(Math.max(corners, 1))), slot = new Int32Array(size).fill(-1), pos = new Float32Array(corners * 3);
  const f = new Float32Array(3), b = new Int32Array(f.buffer), W = { pos, count: 0, at };
  function at(x, y, z) {
    f[0] = x + 0; f[1] = y + 0; f[2] = z + 0; // (-0 is 0)
    let h = Math.imul(b[0], 0x9e3779b1) ^ Math.imul(b[1], 0x85ebca6b) ^ Math.imul(b[2], 0xc2b2ae35);
    h ^= h >>> 15;
    for (let i = h & (size - 1); ; i = (i + 1) & (size - 1)) {
      const w = slot[i];
      if (w < 0) { slot[i] = W.count; pos.set(f, W.count * 3); return W.count++; }
      if (pos[w * 3] === f[0] && pos[w * 3 + 1] === f[1] && pos[w * 3 + 2] === f[2]) return w;
    }
  }
  return W;
}

const _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _i = new THREE.Matrix3(), _f = new THREE.Frustum(), _v = new THREE.Vector3(), _s = new THREE.Vector3();

/** Many cluster-LOD models drawn as one mesh per material; the cut chosen per model per update. */
export class ClusterLODBatch {
  /**
   * @param {object} [o]
   * @param {number} [o.threshold=1]   error allowed on screen, pixels of the drawing buffer's height (phones: 1.5)
   * @param {number} [o.hysteresis=0.25]  a refined group coarsens again under threshold x (1 - hysteresis)
   * @param {boolean} [o.shadow=false]  a positions-only mesh casts the shadow; the material meshes cast none
   * @param {number} [o.shadowError=4]  the shadow's cut allows this many times `threshold` (shadow maps are coarser)
   * @param {boolean} [o.cull=true]    frustum-cull clusters (off: draw the whole cut)
   */
  constructor({ threshold = 1, hysteresis = 0.25, shadow = false, shadowError = 4, cull = true } = {}) {
    Object.assign(this, { threshold, hysteresis, shadow, shadowError, cull });
    /** @type {Array<any>} */ this.objects = [];
    this.group = new THREE.Group(); this.group.name = 'cluster-lod';
    this.stats = { clusters: 0, triangles: 0, casterTriangles: 0, uploads: 0, ms: 0, msMax: 0 };
  }

  /**
   * Add a model (one of readClusterLOD's) at `matrix` (its scale's largest axis scales the errors). Before build().
   * @param {{ prims: Array<{ geometry: THREE.BufferGeometry, material: THREE.Material }>, lod: ClusterHierarchy }} model
   * @param {THREE.Matrix4} [matrix]
   * @returns {number} the object's index
   */
  add({ prims, lod }, matrix = new THREE.Matrix4()) {
    const k = matrix.getMaxScaleOnAxis(), groups = lod.groups.slice(), spheres = lod.spheres.slice();
    for (const [a, n] of [[groups, 5], [spheres, 4]]) for (let i = 0; i < a.length; i += n) {
      _v.fromArray(a, i).applyMatrix4(matrix).toArray(a, i); a[i + 3] *= k;
      if (n === 5) a[i + 4] *= k;
    }
    // each group's children (the producers of the clusters it consumes), to keep a taken group's subtree taken
    const kids = Array.from({ length: lod.G }, () => new Set());
    for (let c = 0; c < lod.C; c++) { const p = lod.links[c * 2], q = lod.links[c * 2 + 1]; if (p >= 0 && q >= 0) kids[q].add(p); }
    this.objects.push({ prims, lod, matrix: matrix.clone(), groups, spheres, kids: kids.map((s) => Int32Array.from(s)), taken: new Uint8Array(lod.G), cast: new Uint8Array(lod.G) });
    return this.objects.length - 1;
  }

  /** The meshes (one per material, and the shadow caster): a Group to add to the scene. The models' geometries are copied and let go. */
  build() {
    const work = this.steps();
    while (!work.next().done);
    return this.group;
  }

  /** build() in steps of STEP corners (well under a millisecond each), for a model that arrives while the game runs: next() until done. */
  * steps() {
    const slots = new Map(); // material -> { parts: [[object, prim]], ... }
    for (const o of this.objects) {
      o.slot = o.prims.map(({ material }) => { if (!slots.has(material)) slots.set(material, { material, parts: [] }); return slots.get(material); });
      o.prims.forEach((p, m) => o.slot[m].parts.push([o, m]));
    }
    this.slots = [...slots.values()];
    let casterI = 0;
    for (const s of this.slots) {
      let nv = 0, ni = 0;
      for (const [o, m] of s.parts) { nv += o.prims[m].geometry.attributes.position.count; ni += o.prims[m].geometry.index.count; }
      // the attributes keep the loaded types (normals and colours in 8 bits), the index 16 bits under 65,536 vertices
      const g = new THREE.BufferGeometry(), Index = nv > 65535 ? Uint32Array : Uint16Array, src = new Index(ni);
      for (const k of ['position', 'normal', 'uv', 'color']) {
        const a0 = s.parts[0][0].prims[s.parts[0][1]].geometry.attributes[k];
        if (a0) g.setAttribute(k, new THREE.BufferAttribute(new /** @type {any} */ (a0.array.constructor)(nv * a0.itemSize), a0.itemSize, a0.normalized));
      }
      let v = 0, i = 0;
      for (const [o, m] of s.parts) {
        const geo = o.prims[m].geometry, n = geo.attributes.position.count, idx = geo.index.array;
        const turned = !_n.getNormalMatrix(o.matrix).equals(_i); // normals kept bit for bit under a translation
        const normals = _n.clone();
        for (const k in g.attributes) {
          const a = geo.attributes[k], dst = g.attributes[k], w = a.itemSize;
          for (let from = 0; from < n; from += STEP) {
            const to = Math.min(n, from + STEP);
            for (let j = from; j < to; j++) for (let c = 0; c < w; c++) dst.setComponent(v + j, c, a.getComponent(j, c));
            if (k === 'position') for (let j = from; j < to; j++) { _v.fromBufferAttribute(dst, v + j).applyMatrix4(o.matrix); dst.setXYZ(v + j, _v.x, _v.y, _v.z); }
            if (k === 'normal' && turned) for (let j = from; j < to; j++) { _v.fromBufferAttribute(dst, v + j).applyMatrix3(normals).normalize(); dst.setXYZ(v + j, _v.x, _v.y, _v.z); }
            yield;
          }
        }
        for (let j = 0; j < idx.length; j++) src[i + j] = idx[j] + v;
        (o.base ||= [])[m] = i;
        v += n; i += idx.length;
        yield;
      }
      g.setIndex(new THREE.BufferAttribute(new Index(ni), 1).setUsage(THREE.DynamicDrawUsage));
      g.setDrawRange(0, 0);
      const mesh = new THREE.Mesh(g, s.material);
      mesh.name = `cluster-lod-${s.material.name || this.slots.indexOf(s)}`;
      mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.receiveShadow = true; mesh.visible = false;
      Object.assign(s, { mesh, src, runs: [], prev: [], at: [], n: 0, casterI });
      casterI += ni;
      this.group.add(mesh);
    }
    if (this.shadow) { // the caster: every slot's positions welded (flat shading repeats each corner), one index
      const src = new Uint32Array(casterI), weld = welder(this.slots.reduce((n, s) => n + s.mesh.geometry.attributes.position.count, 0));
      for (const s of this.slots) {
        const p = s.mesh.geometry.attributes.position, remap = new Uint32Array(p.count);
        for (let j = 0; j < p.count; j++) {
          remap[j] = weld.at(p.getX(j), p.getY(j), p.getZ(j));
          if (j % STEP === STEP - 1) yield;
        }
        for (let j = 0; j < s.src.length; j++) src[s.casterI + j] = remap[s.src[j]];
        yield;
      }
      const g = new THREE.BufferGeometry(), Index = weld.count > 65535 ? Uint32Array : Uint16Array;
      g.setAttribute('position', new THREE.BufferAttribute(weld.pos.slice(0, weld.count * 3), 3));
      g.setIndex(new THREE.BufferAttribute(new Index(casterI), 1).setUsage(THREE.DynamicDrawUsage));
      g.setDrawRange(0, 0);
      const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
      mesh.name = 'cluster-lod-shadow'; mesh.castShadow = true; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false;
      // onBeforeRender runs in camera passes only (a shadow pass calls onBeforeShadow): there it draws nothing
      let keep = 0;
      mesh.onBeforeRender = (r, sc, cam, geo) => { keep = geo.drawRange.count; geo.drawRange.count = 0; };
      mesh.onAfterRender = (r, sc, cam, geo) => { geo.drawRange.count = keep; };
      this.caster = { mesh, src: Index === Uint32Array ? src : Uint16Array.from(src), runs: [], prev: [], at: [], n: 0 };
      this.group.add(mesh);
    }
    for (const o of this.objects) o.prims = null; // copied: the loaded geometries are let go
  }

  /**
   * Choose every model's cut for `camera` and rewrite the index ranges that changed.
   * @param {THREE.PerspectiveCamera} camera  its world matrix and projection current
   * @param {number} height  the view's height in pixels (the drawing buffer's)
   */
  update(camera, height) {
    const t0 = performance.now(), K = height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)), T = this.threshold;
    _f.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const planes = _f.planes, cam = _s.setFromMatrixPosition(camera.matrixWorld), cx = cam.x, cy = cam.y, cz = cam.z;
    for (const s of this.slots) s.runs.length = 0;
    const cast = this.caster;
    if (cast) cast.runs.length = 0;
    let clusters = 0;
    for (const o of this.objects) {
      const { spheres: sp, taken, cast: shade, lod } = o, { C, M, links, offsets } = lod;
      choose(o, taken, K, T, cx, cy, cz, this.hysteresis);
      if (cast) choose(o, shade, K, T * this.shadowError, cx, cy, cz, this.hysteresis);
      for (let c = 0; c < C; c++) {
        const p = links[c * 2], q = links[c * 2 + 1];
        let seen = (p < 0 || taken[p] === 1) && (q < 0 || taken[q] === 0);
        const casts = cast && (p < 0 || shade[p] === 1) && (q < 0 || shade[q] === 0);
        if (seen && this.cull) for (let j = 0; j < 6 && seen; j++) { const pl = planes[j], n = pl.normal; seen = n.x * sp[c * 4] + n.y * sp[c * 4 + 1] + n.z * sp[c * 4 + 2] + pl.constant >= -sp[c * 4 + 3]; }
        if (!seen && !casts) continue;
        if (seen) clusters++;
        for (let m = 0; m < M; m++) {
          const a = offsets[m * (C + 1) + c], b = offsets[m * (C + 1) + c + 1];
          if (b === a) continue;
          const s = o.slot[m], start = o.base[m] + a, end = o.base[m] + b;
          if (seen) push(s.runs, start, end);
          if (casts) push(cast.runs, s.casterI + start, s.casterI + end);
        }
      }
    }
    let tris = 0, uploads = 0;
    for (const s of this.slots) { uploads += write(s); tris += s.n / 3; }
    if (cast) uploads += write(cast);
    const ms = performance.now() - t0;
    Object.assign(this.stats, { clusters, triangles: tris, casterTriangles: cast ? cast.n / 3 : 0, uploads, ms, msMax: Math.max(this.stats.msMax, ms) });
    return this.stats;
  }

  /** Free the meshes' geometry (and the caster's material). */
  dispose() {
    for (const s of this.slots || []) s.mesh.geometry.dispose();
    if (this.caster) { this.caster.mesh.geometry.dispose(); this.caster.mesh.material.dispose(); }
  }
}

// one model's cut: every group whose error, projected from the nearest point of its sphere, is at most T pixels (a
// group taken last time: until T x (1 - h)) is taken, then every child of a taken group, so the cut stays consistent
function choose({ groups: g, kids, lod }, taken, K, T, cx, cy, cz, h) {
  const lo = T * (1 - h);
  for (let i = 0; i < lod.G; i++) {
    const d = Math.hypot(g[i * 5] - cx, g[i * 5 + 1] - cy, g[i * 5 + 2] - cz) - g[i * 5 + 3];
    taken[i] = d > 0 && g[i * 5 + 4] * K / d <= (taken[i] ? T : lo) ? 1 : 0;
  }
  for (let i = lod.G - 1; i >= 0; i--) if (taken[i]) for (const k of kids[i]) taken[k] = 1;
}

// a run [start, end) of the source index, joined to the last one when they touch
function push(runs, start, end) {
  const n = runs.length;
  if (n && runs[n - 1] === start) runs[n - 1] = end;
  else runs.push(start, end);
}

// copy the runs into the index from the first one that differs from the last update's, upload that part; indices written
function write(s) {
  const { runs, prev, at } = s, n = runs.length;
  let k = 0;
  while (k < n && k < prev.length && runs[k] === prev[k] && runs[k + 1] === prev[k + 1]) k += 2;
  if (k === n && n === prev.length) return 0;
  const index = s.mesh.geometry.index, dst = index.array, src = s.src;
  let o = k ? at[k / 2 - 1] : 0;
  const from = o;
  for (let j = k; j < n; j += 2) { dst.set(src.subarray(runs[j], runs[j + 1]), o); o += runs[j + 1] - runs[j]; at[j / 2] = o; }
  prev.length = n; for (let j = k; j < n; j++) prev[j] = runs[j];
  at.length = n / 2;
  s.n = o;
  const geo = s.mesh.geometry;
  geo.setDrawRange(0, o);
  index.clearUpdateRanges();
  if (o > from) { index.addUpdateRange(from, o - from); index.needsUpdate = true; }
  s.mesh.visible = o > 0;
  return o - from;
}
