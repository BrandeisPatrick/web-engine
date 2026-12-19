// FarTraffic: the cars past the simulated fleet, so a freeway is busy up to the horizon. Traffic.js keeps its fleet
// within a few hundred metres of the camera (TrafficSim's recycle radius; a freeway car in view to 640 m), and past
// that the road was empty. The cars here are not simulated: each rides the freeway lanes of TrafficSim's lane graph
// (the motorway carriageways, not their ramps; minRank 5 adds the trunk roads, which in a city are often avenues with
// signals the far cars would not stop at) at the lane's speed (a share of the road's by the lane's place across it,
// the same for every car on that lane, so they keep their gaps), on through the straight-on connector at a node, and
// where its road ends comes in again at the start of a freeway (a lane no freeway lane runs into: the map's edge, or
// where a road becomes a freeway), out of view; so the cars keep their spacing along the whole road instead of
// draining from the roads' starts (a car put back anywhere left the first kilometres of a carriageway empty after a
// minute). A car is drawn only between `near` and `far` m of the camera, grown in over
// the first `fade` m past `near`, so it never stands where the simulated fleet drives. The cars in view are packed
// into one InstancedMesh each frame (one draw; a body and a cabin, 24 triangles; no shadow), in the fleet's paint
// colours, their head and tail lamps lit with the darkness.
//
//   const far = new FarTraffic({ sim, spacing: 90, near: 420, fade: 80, far: 2600, max: 500, minRank: 6, seed });
//   group.add(far.group);  per frame: far.update(dt, cameraPos, frustum, dark 0..1)
//   far.count  cars;  far.drawn  cars drawn this frame;  far.inView(test, x, z) -> { farthest, bands } (highway check)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sampleLane } from './TrafficSim.js';
import { pickVehicleColor } from './Vehicles.js';
import { mulberry32 } from './geom.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const _up = new THREE.Vector3(0, 1, 0), _sph = new THREE.Sphere();
const _pt = { x: 0, y: 0, z: 0, dx: 0, dz: 1 };

/** A far car: a body and a cabin facing -Z, aLamp 1 on the body's front face, 2 on its back. */
function carGeometry() {
  const part = (w, h, l, y, z, lamps) => {
    const g = new THREE.BoxGeometry(w, h, l).translate(0, y + h / 2, z);
    g.deleteAttribute('uv');
    const n = g.attributes.normal, a = new Float32Array(n.count);
    if (lamps) for (let i = 0; i < n.count; i++) a[i] = n.getZ(i) < -0.9 ? 1 : n.getZ(i) > 0.9 ? 2 : 0;
    g.setAttribute('aLamp', new THREE.BufferAttribute(a, 1));
    return g;
  };
  return mergeGeometries([part(1.85, 0.85, 4.5, 0.3, 0, true), part(1.6, 0.6, 2.4, 1.15, 0.25, false)]);
}

function farCarMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.2 });
  const u = { uDark: { value: 0 } };
  m.userData.u = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aLamp;\nvarying float vLamp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLamp = aLamp;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uDark;\nvarying float vLamp;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += (vec3(1.0, 0.92, 0.78) * 5.0 * (1.0 - step(1.5, vLamp)) * step(0.5, vLamp) + vec3(1.0, 0.06, 0.02) * 4.0 * step(1.5, vLamp)) * uDark;`);
  };
  m.customProgramCacheKey = () => 'far-traffic-1';
  return m;
}

export class FarTraffic {
  /**
   * @param {{ sim: any, spacing?: number, near?: number, fade?: number, far?: number, max?: number, minRank?: number, seed?: number }} o
   *   sim: TrafficSim (its lanes); spacing: m between the cars of a lane, on average (wider when `max` cars cannot fill
   *   the lanes at it); near / fade / far: m from the camera where the cars are drawn (grown in over fade); minRank:
   *   the lanes ridden (TrafficSim's road ranks: 6 motorway, 5 trunk)
   */
  constructor({ sim, spacing = 90, near = 420, fade = 80, far = 2600, max = 500, minRank = 6, seed = 5 }) {
    this.near = near; this.fade = fade; this.far = far;
    const lanes = this.lanes = sim.lanes, rnd = this._rnd = mulberry32(seed);
    const main = (L) => !!L && !L.off && !L.conn && L.rank >= minRank && !(L.edge && L.edge.st && L.edge.st.link);
    // where a car goes at a lane's end: the straight-on connectors to another freeway lane (else any), then that lane
    this.next = new Array(lanes.length).fill(null);
    for (const L of lanes) {
      if (L.conn) { if (main(lanes[L.dst]) && main(lanes[L.src])) this.next[L.id] = [L.dst]; continue; }
      if (!main(L)) continue;
      const c = L.outs.map((id) => lanes[id]).filter((C) => C && !C.off && main(lanes[C.dst]));
      const s = c.filter((C) => C.turn === 'S');
      if (c.length) this.next[L.id] = (s.length ? s : c).map((C) => C.id);
    }
    // each lane's speed: the road's, a share of it by the lane's place across the carriageway (0.86 to 1.02), the same
    // for every car on it and on the lanes it runs on into (a connector: its lane's), so the cars keep their gaps
    this.v = new Float32Array(lanes.length);
    const vOf = (L) => (L.v0 || 20) * (0.86 + (0.16 * (L.k || 0)) / Math.max(1, (L.n || 1) - 1));
    for (const L of lanes) this.v[L.id] = L.conn ? (lanes[L.src] ? vOf(lanes[L.src]) : vOf(L)) : vOf(L);
    const pool = lanes.filter(main);
    // the starts: freeway lanes no freeway lane runs into
    const fed = new Set();
    for (const L of pool) for (const c of this.next[L.id] || []) fed.add(lanes[c].dst);
    this.entries = pool.filter((L) => !fed.has(L.id));
    this.t = 0; this.inAt = new Float32Array(lanes.length).fill(-1e9); // when a start last let a car in (s)
    let total = 0; this.cum = new Float64Array(pool.length);
    pool.forEach((L, i) => { total += L.len; this.cum[i] = total; });
    this.pool = pool; this.total = total;
    const gap = this.gap = Math.max(spacing, (1.05 * total) / Math.max(1, max));
    const lane = [], at = [];
    for (const L of pool) for (let s = gap * rnd(); s < L.len && lane.length < max; s += gap * (0.6 + 0.8 * rnd())) { lane.push(L.id); at.push(s); }
    const n = this.count = lane.length;
    this.lane = Int32Array.from(lane); this.s = Float32Array.from(at);
    this.rgb = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pickVehicleColor(rnd, 'car', _c); this.rgb[i * 3] = _c.r; this.rgb[i * 3 + 1] = _c.g; this.rgb[i * 3 + 2] = _c.b; }
    this.drawn = 0; this.pos = new Float32Array(Math.max(1, n) * 3);
    this.group = new THREE.Group(); this.group.name = 'far-traffic';
    this.mesh = null;
    if (!n) return;
    const mesh = this.mesh = new THREE.InstancedMesh(carGeometry(), farCarMaterial(), n);
    mesh.name = 'far-traffic';
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.setColorAt(0, _c.setRGB(1, 1, 1));
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false;
    this.group.add(mesh);
    this._cam = new THREE.Vector3(); this._frustum = null;
  }

  /** Retain only the sampled paths that a distant car can reach. Otherwise
   * one freeway entry keeps every street alive through its junctions. */
  detachGraph() {
    const source = this.lanes;
    const paths = new Array(source.length);
    const keep = id => {
      if (!paths[id]) {
        const { len, x, z, cum, hy, hk } = source[id];
        paths[id] = { id, len, x, z, cum, hy, hk };
      }
      return paths[id];
    };
    this.pool = this.pool.map(p => keep(p.id));
    this.entries = this.entries.map(p => keep(p.id));
    for (const choices of this.next) if (choices) for (const id of choices) keep(id);
    this.lanes = paths;
  }

  /** The start of a freeway out of the view (or past `far`), tried a few times; then any freeway lane. */
  _respawn(i) {
    const P = this.pool, C = this.cum, E = this.entries, r = this._rnd;
    for (let k = 0; k < 12; k++) {
      let L;
      if (k < 6 && E.length) {
        L = E[Math.floor(r() * E.length)];
        if (this.t - this.inAt[L.id] < (0.6 * this.gap) / this.v[L.id]) continue; // its last car still near the start
      } else {
        const u = r() * this.total;
        let lo = 0, hi = C.length - 1;
        while (lo < hi) { const mid = (lo + hi) >> 1; if (C[mid] < u) lo = mid + 1; else hi = mid; }
        L = P[lo];
      }
      const s = k < 6 && E.length ? r() * Math.min(L.len, 40) : r() * L.len;
      sampleLane(L, s, _pt);
      this.lane[i] = L.id; this.s[i] = s;
      const d = Math.hypot(_pt.x - this._cam.x, _pt.z - this._cam.z);
      if (d > this.far || !this._frustum || !this._frustum.intersectsSphere(_sph.set(_p.set(_pt.x, _pt.y, _pt.z), 4))) { this.inAt[L.id] = this.t; return; }
    }
  }

  /** Per frame: move the cars along their lanes, pack the ones in view between near and far. */
  update(dt, cam, frustum = null, dark = 0) {
    const M = this.mesh;
    if (!M) return;
    this._cam.copy(cam); this._frustum = frustum; this.t += dt;
    M.material.userData.u.uDark.value = dark;
    const lanes = this.lanes, N = this.next, V = this.v, LA = this.lane, S = this.s, RGB = this.rgb, POS = this.pos;
    const near = this.near, fade = this.fade, far2 = this.far * this.far, near2 = near * near;
    const E = M.instanceMatrix.array, CO = M.instanceColor.array;
    let k = 0;
    for (let i = 0; i < this.count; i++) {
      let L = lanes[LA[i]], s = S[i] + V[L.id] * dt;
      for (let hop = 0; s > L.len; hop++) {
        const nx = N[L.id];
        if (!nx || hop > 8) { this._respawn(i); L = lanes[LA[i]]; s = S[i]; break; }
        s -= L.len; L = lanes[nx.length === 1 ? nx[0] : nx[(i + L.id) % nx.length]];
      }
      LA[i] = L.id; S[i] = s;
      _pt.y = 0; sampleLane(L, s, _pt);
      const dx = _pt.x - cam.x, dz = _pt.z - cam.z, d2 = dx * dx + dz * dz;
      if (d2 < near2 || d2 > far2) continue;
      const y = _pt.y;
      if (frustum && !frustum.intersectsSphere(_sph.set(_p.set(_pt.x, y + 1, _pt.z), 3))) continue;
      const g = Math.min(1, (Math.sqrt(d2) - near) / fade);
      _m.compose(_p.set(_pt.x, y, _pt.z), _q.setFromAxisAngle(_up, Math.atan2(-_pt.dx, -_pt.dz)), _s.set(g, g, g));
      _m.toArray(E, k * 16);
      CO[k * 3] = RGB[i * 3]; CO[k * 3 + 1] = RGB[i * 3 + 1]; CO[k * 3 + 2] = RGB[i * 3 + 2];
      POS[k * 3] = _pt.x; POS[k * 3 + 1] = y; POS[k * 3 + 2] = _pt.z;
      k++;
    }
    this.drawn = M.count = k;
    if (k) {
      M.instanceMatrix.clearUpdateRanges(); M.instanceMatrix.addUpdateRange(0, k * 16); M.instanceMatrix.needsUpdate = true;
      M.instanceColor.clearUpdateRanges(); M.instanceColor.addUpdateRange(0, k * 3); M.instanceColor.needsUpdate = true;
    }
  }

  /**
   * The cars drawn this frame that pass test(x, y, z, r) (a view test): the farthest one's distance from (x, z) and
   * how many stand 0-150, 150-300, 300-600 and past 600 m away.
   */
  inView(test, x, z) {
    const P = this.pos, bands = [0, 0, 0, 0];
    let farthest = 0;
    for (let k = 0; k < this.drawn; k++) {
      const px = P[k * 3], py = P[k * 3 + 1], pz = P[k * 3 + 2];
      if (!test(px, py + 1, pz, 2)) continue;
      const d = Math.hypot(px - x, pz - z);
      if (d > farthest) farthest = d;
      bands[d < 150 ? 0 : d < 300 ? 1 : d < 600 ? 2 : 3]++;
    }
    return { farthest, bands };
  }

  dispose() {
    if (!this.mesh) return;
    this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose();
  }
}
