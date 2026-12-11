// The city demos' extra clustered lights, written after MapWorld's street lamps in the world's ClusteredLights every
// frame (desktop tier; phones have no clustered lights and the kit makes none). The lamp pool (NearestLights, mode
// 'clustered') writes lights 0..pushed-1 and sets the count only when the camera moved 4 m; attach() wraps the
// ClusteredLights instance's update() so that, every frame just before the cluster assignment, these lights are
// written from index `pushed` on and the count raised to cover them. Allocation-free per frame. Sources, in order:
//   - slots: a city's own list, set(i, x, y, z, range, r, g, b) / spot(i, ..., dx, dy, dz, cosInner, cosOuter) / off(i)
//     each frame (Miami's neon and its hero car); a slot not set stays as it was until off(i)
//   - after dark (darkness > 0.3) only: `signs` within signRange of the camera ([{ x, y, z, range, r, g, b, decay? }]),
//     the traffic signals' phase colours (`signals: true`), the headlights and tail lamps of the `cars` nearest moving
//     cars, and the player's car (`player.clusterLamps(cl, n)`: the kit's engine cars)
import * as THREE from 'three';

export class CityLights {
  /** @param {{ slots?: number }} [o]  slots: how many slot lights a city may set (0: none) */
  constructor({ slots = 0 } = {}) {
    this.max = slots; this.n = 0;
    this.d = new Float32Array(Math.max(1, slots) * 14); this.on = new Uint8Array(Math.max(1, slots)); this.spotF = new Uint8Array(Math.max(1, slots));
    this.signs = []; this.signals = []; this.signRange = 260; this.cars = 0; this.player = null;
    this.enabled = true; this.signsOn = true; this.carsOn = true;
    this.count = 0; this.signCount = 0; this.carCount = 0;
    this._pose = {}; this._cam = new THREE.Vector3();
    this._dd = new Float32Array(4096); this._ii = new Int32Array(4096);
  }

  set(i, x, y, z, range, r, g, b) { const o = i * 14, d = this.d; d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = range; d[o + 4] = r; d[o + 5] = g; d[o + 6] = b; this.on[i] = 1; this.spotF[i] = 0; this.n = Math.max(this.n, i + 1); }
  spot(i, x, y, z, range, r, g, b, dx, dy, dz, ci, co) { this.set(i, x, y, z, range, r, g, b); const o = i * 14, d = this.d; d[o + 7] = dx; d[o + 8] = dy; d[o + 9] = dz; d[o + 10] = ci; d[o + 11] = co; this.spotF[i] = 1; }
  off(i) { this.on[i] = 0; }

  /**
   * Hook into the world's ClusteredLights (after MapWorld.load). `signals: true` lights the traffic signals: one light
   * per (junction, phase group) at the mean of its heads.
   * @param {object} world  a loaded MapWorld with `clustered`
   * @param {{ signs?: any[], signRange?: number, cars?: number, signals?: boolean }} [o]
   */
  attach(world, { signs = [], signRange = 260, cars = 0, signals = false } = {}) {
    this.world = world; this.cl = world.clustered;
    this.signs = signs; this.signRange = signRange; this.cars = cars;
    if (signals && world.props && world.props.bulbs) {
      const bulbs = world.props.bulbs, m4 = new THREE.Matrix4(), v = new THREE.Vector3();
      for (const sig of world.props.signals) {
        for (const g of [0, 1]) {
          let x = 0, y = 0, z = 0, n = 0;
          for (const h of sig.heads) { if (h.group !== g) continue; bulbs.getMatrixAt(h.idx[1], m4); v.setFromMatrixPosition(m4); x += v.x; y += v.y; z += v.z; n++; }
          if (n) this.signals.push({ sig, group: g, x: x / n, y: y / n - 0.8, z: z / n });
        }
      }
    }
    const orig = this.cl.update.bind(this.cl);
    this.cl.update = (camera) => { if (camera) this._write(camera); return orig(camera); };
    return this;
  }

  _write(camera) {
    const cl = this.cl, W = this.world, LP = W.props && W.props.lightPool;
    const base = LP && LP.mode === 'clustered' ? LP.pushed : 0;
    let n = base;
    const max = cl.maxLights - 1, d = this.d;
    // ---- the city's slots
    for (let i = 0; i < this.n && n < max; i++) {
      if (!this.on[i]) continue;
      const o = i * 14;
      if (this.spotF[i]) cl.setSpot(n++, d[o], d[o + 1], d[o + 2], d[o + 3], d[o + 4], d[o + 5], d[o + 6], 2, d[o + 7], d[o + 8], d[o + 9], d[o + 10], d[o + 11]);
      else cl.setLight(n++, d[o], d[o + 1], d[o + 2], d[o + 3], d[o + 4], d[o + 5], d[o + 6], 2);
    }
    this.signCount = 0; this.carCount = 0;
    if (!this.enabled || !(W.atmo && W.atmo.darkness > 0.3)) { cl.count = n; this.count = n - base; return; }
    const cam = this._cam.setFromMatrixPosition(camera.matrixWorld);
    // ---- signs
    const R2 = this.signRange * this.signRange;
    if (this.signsOn) {
      for (const l of this.signs) {
        if (n >= max) break;
        const d2 = (l.x - cam.x) ** 2 + (l.z - cam.z) ** 2;
        if (d2 > R2) continue;
        // small lights (shop fronts, wall lights: ranges of 8-10 m) only near the camera, where their pools are seen
        const near = 40 + l.range * 6, dd = Math.sqrt(d2);
        if (dd > near) continue;
        const f = Math.min(1, (this.signRange - dd) / 40, (near - dd) / 25); // fade at the edge of either range
        cl.setLight(n++, l.x, l.y, l.z, l.range, l.r * f, l.g * f, l.b * f, l.decay ?? 2);
        this.signCount++;
      }
    }
    // ---- traffic signals within 160 m: the colour the heads of that phase group show (Props.updateSignals' rule)
    for (const g of this.signals) {
      if (n >= max) break;
      if ((g.x - cam.x) ** 2 + (g.z - cam.z) ** 2 > 25600) continue;
      const st = g.sig.state, a = g.group === 0;
      const light = st === 0 ? (a ? 2 : 0) : st === 1 ? (a ? 1 : 0) : st === 3 ? (a ? 0 : 2) : st === 4 ? (a ? 0 : 1) : 0;
      if (light === 2) cl.setLight(n++, g.x, g.y, g.z, 15, 0.05, 1.5, 0.75, 2);
      else if (light === 1) cl.setLight(n++, g.x, g.y, g.z, 15, 1.7, 1.0, 0.05, 2);
      else cl.setLight(n++, g.x, g.y, g.z, 15, 1.8, 0.07, 0.03, 2);
    }
    // ---- cars: the nearest `cars` active vehicles within 120 m: a headlight spot (one wide spot) and a tail glow
    const T = W.traffic;
    if (this.carsOn && this.cars && T && T.count && n + 2 < max) {
      const P = this._pose, D = this._dd, I = this._ii;
      let m = 0;
      const N = Math.min(T.count, 4096);
      for (let i = 0; i < N; i++) {
        T.pose(i, P);
        if (!P.active) continue;
        const d2 = (P.x - cam.x) ** 2 + (P.z - cam.z) ** 2;
        if (d2 > 14400) continue;
        D[m] = d2; I[m] = i; m++;
      }
      const k = Math.min(this.cars, m); // partial selection of the nearest
      for (let a = 0; a < k; a++) {
        let b = a; for (let j = a + 1; j < m; j++) if (D[j] < D[b]) b = j;
        const td = D[a]; D[a] = D[b]; D[b] = td; const ti = I[a]; I[a] = I[b]; I[b] = ti;
        T.pose(I[a], P);
        const V = T.vehicles && T.vehicles[I[a]], L = V ? V.L : 4.6;
        const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw), hk = 9;
        cl.setSpot(n++, P.x + fx * L * 0.5, P.y + 0.75, P.z + fz * L * 0.5, 28, hk, hk * 0.92, hk * 0.8, 2, fx, -0.12, fz, Math.cos(0.32), Math.cos(0.52));
        const tk = 0.35 + 1.4 * (P.brake || 0);
        // the tail glow faces back (a wide spot): a point light would light the inside of a pickup's open bed
        cl.setSpot(n++, P.x - fx * L * 0.55, P.y + 0.8, P.z - fz * L * 0.55, 6, tk, 0.02 * tk, 0.01 * tk, 2, -fx, -0.3, -fz, Math.cos(1.0), Math.cos(1.45));
        this.carCount++;
        if (n + 2 >= max) break;
      }
    }
    // ---- the player's car (an engine car: its head spot and tail lamps)
    const C = this.player;
    if (C && C.clusterLamps && n + 3 < max) n = C.clusterLamps(cl, n);
    cl.count = n;
    this.count = n - base;
  }
}
