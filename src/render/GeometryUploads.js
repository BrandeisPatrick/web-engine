// Static geometry sent to the GPU before it is first in view. three uploads a mesh's arrays at its first draw: a streamed
// world's tiles behind the camera wait for it on the JS heap (a city: 40 to 70 MB), and turning round uploads all of
// them within one frame. Here each geometry added goes up a slice a frame, and the arrays render/Memory.js is to release
// are handed back then.
//
//   const up = new GeometryUploads(renderer)
//   up.add(root)          every static geometry under root that releaseStaticGeometry(root) took (its arrays go at the
//                         upload), not uploaded yet; one drawn or disposed of before its turn is left out
//   up.step(bytes = 1e6)  the next geometries, up to about `bytes` (at least one); true while more wait
//   up.pending            geometries that wait
//
// The upload is three's own: proxies of the geometries are drawn with an empty draw range into a 1 x 1 target, one
// render call a step. The first step compiles one small program: MapWorld.trimMemory takes it during the load.
import * as THREE from 'three';

const waits = (a) => !!a && !a.isInterleavedBufferAttribute && !a.isInstancedBufferAttribute && a.usage === THREE.StaticDrawUsage && !!a.array && a.array.byteLength > 0;
/** Bytes geometry g still has to upload before its arrays are released. */
function waiting(g) {
  let n = 0;
  for (const k in g.attributes) if (waits(g.attributes[k])) n += g.attributes[k].array.byteLength;
  return waits(g.index) ? n + g.index.array.byteLength : n;
}

export class GeometryUploads {
  /** @param {THREE.WebGLRenderer} renderer */
  constructor(renderer) {
    this.renderer = renderer;
    /** @type {Set<THREE.BufferGeometry>} */ this._queue = new Set();
    this._gone = (e) => { this._queue.delete(e.target); e.target.removeEventListener('dispose', this._gone); };
    this._scene = new THREE.Scene(); this._scene.matrixWorldAutoUpdate = false;
    this._camera = new THREE.Camera();
    this._material = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false });
    this._target = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
    /** @type {THREE.Mesh[]} */ this._proxies = [];
    this._empty = new THREE.BufferGeometry();
  }

  get pending() { return this._queue.size; }

  /** @param {THREE.Object3D} root */
  add(root) {
    root.traverse((/** @type {any} */ o) => {
      const g = o.isMesh && !o.isBatchedMesh && o.geometry;
      if (!g || !g.userData.cpuReleased || this._queue.has(g) || !waiting(g)) return;
      this._queue.add(g); g.addEventListener('dispose', this._gone);
    });
  }

  step(bytes = 1e6) {
    if (!this._queue.size) return false;
    const R = this.renderer, S = this._scene, list = [];
    let n = 0;
    for (const g of this._queue) {
      const b = waiting(g); // (0: drawn meanwhile)
      if (b && n && n + b > bytes) break;
      this._queue.delete(g); g.removeEventListener('dispose', this._gone);
      if (!b) continue;
      let p = this._proxies[list.length];
      if (!p) { p = this._proxies[list.length] = new THREE.Mesh(this._empty, this._material); p.frustumCulled = false; p.matrixAutoUpdate = false; }
      list.push([p, g, g.drawRange.start, g.drawRange.count]);
      p.geometry = g; g.setDrawRange(0, 0); S.add(p); n += b;
    }
    if (!list.length) return this._queue.size > 0;
    const target = R.getRenderTarget(), face = R.getActiveCubeFace(), mip = R.getActiveMipmapLevel(), { calls, triangles, points, lines } = R.info.render;
    R.setRenderTarget(this._target);
    R.render(S, this._camera);
    R.setRenderTarget(target, face, mip);
    Object.assign(R.info.render, { calls, triangles, points, lines }); // (nothing was drawn)
    for (const [p, g, start, count] of list) { p.geometry = this._empty; g.setDrawRange(start, count); }
    S.clear();
    return this._queue.size > 0;
  }

  dispose() {
    for (const g of this._queue) g.removeEventListener('dispose', this._gone);
    this._queue.clear(); this._material.dispose(); this._target.dispose(); this._empty.dispose();
  }
}
