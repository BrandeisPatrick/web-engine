// StreetLife: what goes on in a city, built round the camera from a plan (StreetLifePlan.js: where) and scenes
// (StreetLifeScenes.js: what): building sites with their machines at work, road works, vans double parked, food trucks,
// markets, a stage, a film shoot, a street race or a parade on a shut street, steam, an open hydrant, pigeons that fly
// up; and what comes and goes of itself: a siren and a refuse truck driven by the traffic (TrafficSim `roles`), a news
// helicopter, a blimp, fireworks after dark.
//
//   // before the world: the plan, made by MapWorld from its own prepared map
//   const world = new MapWorld({ ..., life: (data, w) => (plan = planStreetLife(data, { seed, mix, charted: w.charted })) });
//   // once it is loaded
//   const life = new StreetLife({ world, physics, plan, kit: await loadWorksKit(base), renderer, camera, sfx });
//   scene.add(life.group);
//   fixed step, after the car's:   const hit = life.couple(car); life.step(dt);     (as LooseProps)
//   per frame, after the world:    life.update(dt, camera.position, darkness, alpha, player)
//
// people: life.people() lists a place for each person of the scenes built now, for whoever draws them; none is drawn
// here. life.peopleVersion goes up when the list changes. A place: { id, kind, pose, x, y, z, yaw, site, path, speed }: kind
// 'worker' (vest and helmet), 'adult', 'child', 'driver', 'server', 'musician', 'runner', 'marcher'; pose what they do
// ('standing', 'digging', 'flagging', 'welding', 'queueing', 'running', ...); (x, y, z) their feet, world frame; yaw 0 faces
// -Z; path [[x, z], ...] and speed (m/s): they go along it, over and over, from where they stand. The list is never on a
// lane open to traffic.
//
// Cost: three draws a pass for every piece of every scene (WorksBatch), one or two for the particles while there are any.
// A scene is built within `reach` metres of the camera and taken down 45 m past it, at most one a frame; its machines
// move within 170 m, its loose things wake within 60. Deterministic: the plan by its seed, a scene by its site's.
import * as THREE from 'three';
import { WorksBatch, fromVehicle } from './WorksKit.js';
import { SCENES, LOOSE } from './StreetLifeScenes.js';
import { LooseProps } from './LooseProps.js';
import { makeVehicleGeometry } from './Vehicles.js';
import { RBIT } from './RoadNetwork.js';
import { mulberry32 } from './geom.js';
import { GpuParticleSystem } from '../render/GpuParticles.js';

/** Particles by name: [system 0 soft / 1 glowing, life, size0, size1, alpha, rgb0, rgb1, drag, gravity]. */
export const PUFFS = {
  dust: [0, 1.5, 0.25, 1.5, 0.34, [0.42, 0.36, 0.28], [0.5, 0.45, 0.38], 1.6, -0.1],
  spill: [0, 0.8, 0.16, 0.3, 0.85, [0.13, 0.09, 0.055], [0.16, 0.115, 0.075], 0.2, 9],
  steam: [0, 3.4, 0.35, 2.6, 0.3, [0.85, 0.86, 0.88], [0.8, 0.82, 0.85], 0.5, -0.25],
  water: [0, 0.8, 0.1, 0.42, 0.42, [0.72, 0.8, 0.88], [0.85, 0.9, 0.95], 0.25, 9],
  confetti: [0, 3.2, 0.09, 0.09, 1, null, null, 1.6, 2],
  spark: [1, 0.75, 0.05, 0.02, 1, [7, 3.6, 1.0], [3, 0.6, 0.05], 0.4, 9],
};
const TMP = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _s = new THREE.Vector3(), _v = new THREE.Vector3();
const HUES = [[6, 1.2, 0.5], [6, 4, 0.8], [0.8, 2.6, 7], [1.2, 6, 1.6], [5.5, 1, 5], [6, 5.4, 4.4]], CONFETTI = [[0.8, 0.1, 0.1], [0.9, 0.7, 0.1], [0.1, 0.35, 0.8], [0.1, 0.6, 0.25], [0.85, 0.85, 0.85]];

export class StreetLife {
  /**
   * @param {object} o
   * @param {any} o.world  the MapWorld (heights, the sidewalk raster, traffic, isLand)
   * @param {any} o.physics  its PhysicsWorld
   * @param {any} o.plan  planStreetLife's
   * @param {any} o.kit  loadWorksKit's
   * @param {THREE.WebGLRenderer} [o.renderer]  for the particles (none without it)
   * @param {any} [o.sfx]  a SoundBank with LIFE_SOUNDS (audio) defined
   * @param {{ heli?: boolean, blimp?: [number, number] | null, fireworks?: boolean }} [o.air]  blimp: the point it circles
   * @param {{ type: string, piece: string, role: string }[]} [o.roles]  the TrafficSim roles, in the order given to it
   * @param {number} [o.reach]  metres  @param {boolean} [o.phone]  @param {string} [o.city]  @param {boolean} [o.castShadow]
   */
  constructor({ world, physics, plan, kit, renderer = null, sfx = null, air = {}, roles = [], reach = 300, phone = false, city = '', castShadow = true }) {
    Object.assign(this, { world, physics, plan, kit, sfx, air, roles, reach, phone, city });
    const paint = [[0.05, 0.09, 0.2], [0.35, 0.03, 0.03], [0.3, 0.31, 0.32], [0.1, 0.16, 0.09]];
    if (!kit.pieces.car) kit.pieces.car = { name: 'car', meta: { min: [-0.95, 0, -2.4], max: [0.95, 1.5, 2.4] }, geo: [fromVehicle(makeVehicleGeometry('sedan'), paint[plan.sites.length % 4]), fromVehicle(makeVehicleGeometry('sedan', { lod: 1 }), paint[plan.sites.length % 4])], see: [null, null], r: 2.6 };
    this.batch = new WorksBatch(kit, { max: phone ? 700 : 3000, moving: phone ? 200 : 900, near: phone ? 0.4 : 1, castShadow });
    this.group = this.batch.group;
    /** @type {Map<number, any>} */
    this.live = new Map();
    this.hitPosition = new THREE.Vector3(); this.hitType = '';
    this.peopleVersion = 0; this._people = null;
    this.t = 0; this._scan = 0; this.cam = new THREE.Vector3(1e9, 0, 0); this.car = null; this.darkness = 0;
    this.fx = null;
    if (renderer && !phone && GpuParticleSystem.isSupported(renderer)) {
      const light = world.atmo ? { lit: true, litAmbient: 0.4, sun: world.atmo } : {};
      this.fx = [new GpuParticleSystem(renderer, { max: 4096, stagingPerFrame: 512, blending: 'normal', name: 'life-puffs', ...light }), new GpuParticleSystem(renderer, { max: 8192, stagingPerFrame: 2048, blending: 'additive', streak: 0.03, name: 'life-sparks' })];
      for (const f of this.fx) { f.mesh.visible = false; this.group.add(f.mesh); }
      this._fxT = [0, 0];
    }
    // sites by cell, to look at only the near ones
    this.cells = new Map();
    for (const s of plan.sites) { const k = Math.floor(s.x / 128) * 65536 + Math.floor(s.z / 128); let a = this.cells.get(k); if (!a) this.cells.set(k, (a = [])); a.push(s); }
    physics.addDynamicProvider(this._provider = (x, z, r, out) => this.queryColliders(x, z, r, out));
    this._flyers();
    this.units = roles.map(() => null);
  }

  // ---------------------------------------------------------------- scenes
  _ground(x, z) {
    const W = this.world, y = W.getGroundHeight ? W.getGroundHeight(x, z) : 0, R = W.raster;
    return R && (R.get(x, z) & (RBIT.SIDEWALK | RBIT.ROAD)) === RBIT.SIDEWALK ? y + 0.15 : y;
  }

  /** Build a site's scene now (update() does it by distance). */
  open(site) {
    if (this.live.has(site.id)) return this.live.get(site.id);
    const { batch, physics } = this, self = this, rnd = mulberry32(site.seed), ux = site.ux, uz = site.uz, rx = -uz, rz = ux, yaw0 = Math.atan2(-ux, -uz);
    const A = { site, handles: [], boxes: [], ticks: [], people: [], sounds: [], spots: [], loose: null, dyn: null, t: 0, y: this._ground(site.x, site.z) };
    const wx = (x, z) => site.x + rx * x - ux * z, wz = (x, z) => site.z + rz * x - uz * z;
    const S = {
      site, rnd, phone: this.phone, city: this.city, jit: (a) => (rnd() * 2 - 1) * a,
      at(x, z, yaw = 0, y = 0, level = false) {
        const X = wx(x, z), Z = wz(x, z), a = yaw0 + yaw, sx = Math.sin(a), sz = Math.cos(a);
        let g = self._ground(X, Z), pitch = 0;
        if (level) g = A.y; else { const f = self._ground(X - sx * 1.6, Z - sz * 1.6), b = self._ground(X + sx * 1.6, Z + sz * 1.6); pitch = Math.abs(f - b) < 1 && Math.abs(f + b - 2 * g) < 0.1 ? Math.atan((f - b) / 3.2) : 0; }
        return new THREE.Matrix4().compose(_p.set(X, g + y, Z), _q.setFromEuler(_e.set(pitch, a, 0)), _s.set(1, 1, 1));
      },
      put(name, x, z, { yaw = 0, y = 0, scale = null, free = false, level = false, ...o } = {}) {
        const P = self.kit.pieces[name]; if (!P) return null;
        const m = S.at(x, z, yaw, y, level);
        if (free) { const a = P.meta.min, b = P.meta.max, e = m.elements; if (self._blocked(e[12], e[14], Math.min(1.3, Math.max(0.25, Math.min(b[0] - a[0], b[2] - a[2]) / 2)), e[13])) return null; }
        if (scale) m.scale(_s.set(scale[0], scale[1], scale[2]));
        const h = batch.add(name, m, o); if (h) A.handles.push(h);
        return h;
      },
      set(h, m) { if (h) batch.set(h, m); },
      box(x0, z0, x1, z1, h) { // in slices along its longer side, so that a turned one keeps to its outline
        const L = Math.abs(x1 - x0), D = Math.abs(z1 - z0), skew = Math.abs(ux * uz), n = Math.max(1, Math.min(24, Math.ceil((skew * Math.max(L, D)) / 0.3))), long = L > D;
        for (let i = 0; i < n; i++) {
          const a = long ? x0 + ((x1 - x0) * i) / n : x0, b = long ? x0 + ((x1 - x0) * (i + 1)) / n : x1, c = long ? z0 : z0 + ((z1 - z0) * i) / n, d = long ? z1 : z0 + ((z1 - z0) * (i + 1)) / n;
          const X = [wx(a, c), wx(b, c), wx(a, d), wx(b, d)], Z = [wz(a, c), wz(b, c), wz(a, d), wz(b, d)], y = self._ground((X[0] + X[3]) / 2, (Z[0] + Z[3]) / 2);
          A.boxes.push({ minX: Math.min(...X), maxX: Math.max(...X), minZ: Math.min(...Z), maxZ: Math.max(...Z), minY: y - 0.3, maxY: y + h, kind: 3 });
        }
      },
      loose(type, x, z, yaw = 0) { const X = wx(x, z), Z = wz(x, z), y = self._ground(X, Z); if (self.kit.pieces[type] && !self._blocked(X, Z, 0.3, y)) A.spots.push({ type, x: X, z: Z, y, yaw: yaw0 + yaw }); },
      person(kind, pose, x, z, yaw = 0, y = 0, { path = null, speed = 0 } = {}) {
        const X = wx(x, z), Z = wz(x, z);
        A.people.push({ id: `${site.id}.${A.people.length}`, kind, pose, x: X, y: (y > 1.5 ? A.y : self._ground(X, Z)) + y, z: Z, yaw: yaw0 + yaw, site: site.id, scene: site.kind, path: path && path.map(([a, b]) => [wx(a, b), wz(a, b)]), speed });
      },
      tick(fn, r = 170) { A.ticks.push([fn, r * r]); },
      dyn(fn, n) { A.dyn = [fn, n]; },
      puff(kind, x, y, z, vx = 0, vy = 0, vz = 0) { const X = wx(x, z), Z = wz(x, z); self.puff(kind, X, (y > 2.8 || site.plaza ? A.y : self._ground(X, Z)) + y, Z, rx * vx - ux * vz, vy, rz * vx - uz * vz); },
      puffAt(kind, x, y, z) { self.puff(kind, x, y, z, S.jit(0.4), 0.3, S.jit(0.4)); },
      sound(name, x, y, z, gain) { A.sounds.push({ name, gain, at: { x: wx(x, z), y: A.y + y, z: wz(x, z) }, loop: null }); },
      shot(name, x, y, z, gain) { if (self.sfx) self.sfx.play(name, { at: { x: wx(x, z), y: A.y + y, z: wz(x, z) }, gain }); },
      near() { const c = self.car; if (!c) return null; const dx = c.x - site.x, dz = c.z - site.z; return [dx * rx + dz * rz, -(dx * ux + dz * uz), c.speed || 0]; },
      wx, wz,
    };
    SCENES[site.kind](S);
    if (A.spots.length) {
      A.loose = new LooseProps({ scene: this.group, physics, spots: A.spots, types: /** @type {any} */ (LOOSE), settle: 60, contacts: 1024, draw: (b, m) => { if (b.h === undefined) { b.h = batch.add(b.type, m, { moving: true }); if (b.h) A.handles.push(b.h); } else if (b.h) batch.set(b.h, m); } });
    }
    A.S = S;
    for (const [fn] of A.ticks) fn(0, 0); // (its machines in their places at once)
    this.live.set(site.id, A);
    if (A.people.length) { this._people = null; this.peopleVersion++; }
    return A;
  }

  close(id) {
    const A = this.live.get(id); if (!A) return;
    for (const h of A.handles) this.batch.remove(h);
    for (const s of A.sounds) if (s.loop) s.loop.stop(0.3);
    this.live.delete(id);
    if (A.people.length) { this._people = null; this.peopleVersion++; }
  }

  /** Something of the city's stands within r of (x, z), over 0.3 m tall. */
  _blocked(x, z, r, y) { return this.physics.queryStatic(x, z, r, []).some((b) => b.maxY > y + 0.35 && b.minY < y + 2.2); }

  /** A place for each person of the scenes standing now (see the header). */
  people() {
    if (!this._people) { this._people = []; for (const A of this.live.values()) this._people.push(...A.people); }
    return this._people;
  }

  puff(kind, x, y, z, vx, vy, vz) {
    if (!this.fx) return;
    const [k, life, s0, s1, al, c0, c1, drag, grav] = /** @type {any[]} */ (PUFFS[kind]);
    const a = c0 || CONFETTI[Math.floor(Math.abs(x * 97 + z * 57 + this.t * 31) % 5)], b = c1 || a;
    this.fx[k].spawn(x, y, z, vx, vy, vz, life, s0, s1, al, a[0], a[1], a[2], b[0], b[1], b[2], drag, grav);
    this._fxT[k] = Math.max(this._fxT[k], life);
  }

  // ---------------------------------------------------------------- in the air
  _flyers() {
    const b = this.batch, I = new THREE.Matrix4().makeScale(0, 0, 0), a = this.air;
    this.heli = a.heli && b.has('heli') ? { body: b.add('heli', I, { moving: true, far: 1400 }), rotor: b.add('rotor', I, { moving: true, far: 700 }), th: 1, c: null, loop: null } : null;
    this.ship = a.blimp && b.has('blimp') ? { h: b.add('blimp', I, { moving: true, far: 2600, color: 0x9fb8d6 }), th: 0 } : null;
    this.show = a.fireworks ? { t: 20, rnd: mulberry32(77), at: null, up: [] } : null;
  }

  _fly(dt) {
    const c = this.cam, H = this.heli, B = this.ship, t = this.t;
    if (H && H.body) { // it circles over the streets round the car for a while, then away and back
      H.c ||= new THREE.Vector3(c.x, 0, c.z);
      H.c.x += (c.x - H.c.x) * Math.min(1, dt * 0.05); H.c.z += (c.z - H.c.z) * Math.min(1, dt * 0.05);
      const away = Math.max(0, Math.sin(t * 0.021 - 0.9)), r = 210 + 1500 * away * away, w = 24 / r;
      H.th += w * dt;
      const x = H.c.x + Math.cos(H.th) * r, z = H.c.z + Math.sin(H.th) * r, y = c.y + 150 + 18 * Math.sin(t * 0.13) + 120 * away, yaw = Math.PI - H.th; // (heading along the circle)
      const m = TMP.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(-0.1, yaw, -0.22)), _s.set(1, 1, 1));
      this.batch.set(H.body, m);
      this.batch.set(H.rotor, m.clone().multiply(new THREE.Matrix4().makeRotationY(t * 23).setPosition(0, 2.35, 0.1)));
      const near = Math.hypot(x - c.x, y - c.y, z - c.z) < 420;
      H.at = H.at || new THREE.Vector3(); H.at.set(x, y, z);
      if (this.sfx && near && !H.loop) H.loop = this.sfx.loop('life.heli', { at: H.at, gain: 0.5 }); else if (!near && H.loop) { H.loop.stop(1); H.loop = null; }
    }
    if (B && B.h) {
      B.th += (7 / 420) * dt;
      const [x0, z0] = this.air.blimp, x = x0 + Math.cos(B.th) * 420, z = z0 + Math.sin(B.th) * 420;
      this.batch.set(B.h, TMP.compose(_p.set(x, 235 + 6 * Math.sin(t * 0.05), z), _q.setFromEuler(_e.set(0.02, Math.PI - B.th, 0)), _s.set(1, 1, 1)));
    }
    if (this.show && this.fx && this.darkness > 0.55) this._fireworks(dt);
  }

  /** A display over the nearest open water: a minute of rockets, two of rest. */
  _fireworks(dt) {
    const F = this.show, c = this.cam;
    F.t += dt;
    if (F.t > 180) { F.t = 0; F.at = null; }
    if (F.t > 60 && !F.up.length) return;
    if (!F.at && F.t < 60) { // water 180 to 620 m off, the nearest way round
      if ((F.look = (F.look || 0) - dt) > 0) return; F.look = 3;
      for (let r = 180; r < 640 && !F.at; r += 60) for (let k = 0; k < 16; k++) { const x = c.x + r * Math.cos(k * 0.3927), z = c.z + r * Math.sin(k * 0.3927); if (!this.world.isLand(x, z) && !this.world.isLand(x + 25, z) && !this.world.isLand(x - 25, z)) { F.at = [x, z]; break; } }
      if (!F.at) return;
    }
    if (F.t < 60 && (F.next = (F.next || 0) - dt) < 0) { F.next = 0.5 + F.rnd() * 1.6; F.up.push({ x: F.at[0] + (F.rnd() - 0.5) * 50, z: F.at[1] + (F.rnd() - 0.5) * 50, y: 2, v: 58 + F.rnd() * 14, h: 85 + F.rnd() * 55, c: HUES[Math.floor(F.rnd() * HUES.length)], big: F.rnd() }); }
    for (const u of F.up) {
      u.y += u.v * dt;
      this.fx[1].spawn(u.x, u.y, u.z, 0, -6, 0, 0.6, 0.7, 0.1, 1, 5, 3, 1.2, 1, 0.3, 0.1, 0.5, 2); this._fxT[1] = Math.max(this._fxT[1], 0.7);
      if (u.y < u.h) continue;
      const n = 150 + Math.floor(120 * u.big), v = 20 + 14 * u.big, d = u.c;
      for (let i = 0; i < n; i++) { const a = i * 2.39996, y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), k = v * (0.88 + 0.12 * F.rnd()); this.fx[1].spawn(u.x, u.y, u.z, k * r * Math.cos(a), k * y, k * r * Math.sin(a), 2.0 + 0.6 * F.rnd(), 1.25, 0.35, 1, d[0], d[1], d[2], d[0] * 0.25, d[1] * 0.2, d[2] * 0.2, 1.1, 3.2); }
      this._fxT[1] = 3; u.done = true;
      if (this.sfx) this.sfx.play('life.boom', { at: { x: u.x, y: u.y, z: u.z }, gain: 0.9 });
    }
    F.up = F.up.filter((u) => !u.done);
  }

  /** The vehicles the traffic drives for the street life: drawn where it has them. */
  _units() {
    const T = this.world.traffic; if (!T || !this.roles.length || !T.vehicles) return;
    const n0 = T.vehicles.length - this.roles.length, o = this._pose || (this._pose = {});
    if (n0 < 0) return;
    this.roles.forEach((r, i) => {
      T.pose(n0 + i, o);
      let u = this.units[i];
      if (!u) { const h = this.batch.add(r.piece, TMP.makeScale(0, 0, 0), { moving: true, far: 600 }); if (!h) return; u = this.units[i] = { h, on: false, at: new THREE.Vector3(), loop: null }; }
      const near = o.active && Math.hypot(o.x - this.cam.x, o.z - this.cam.z) < 260;
      if (o.active) { this.batch.set(u.h, TMP.compose(_p.set(o.x, o.y, o.z), _q.setFromEuler(_e.set(o.pitch, o.yaw, 0)), _s.set(1, 1, 1))); u.at.set(o.x, o.y + 2, o.z); } else if (u.on) this.batch.set(u.h, TMP.makeScale(0, 0, 0));
      u.on = o.active;
      if (this.sfx && near && !u.loop) u.loop = this.sfx.loop(r.role === 'siren' ? (i % 2 ? 'life.siren2' : 'life.siren') : 'life.diesel', { at: u.at, gain: r.role === 'siren' ? 0.7 : 0.5 }); else if (!near && u.loop) { u.loop.stop(0.6); u.loop = null; }
    });
  }

  // ---------------------------------------------------------------- per step, per frame
  /** The car against the scenes' loose things (LooseProps.couple): the strongest hit's closing speed. */
  couple(car) {
    let best = 0; const p = car.position;
    for (const A of this.live.values()) {
      if (!A.loose || Math.hypot(A.site.x - p.x, A.site.z - p.z) > A.site.L / 2 + 70) continue;
      const v = A.loose.couple(car);
      if (v > best) { best = v; this.hitPosition.copy(A.loose.hitPosition); this.hitType = A.loose.hitType; }
    }
    return best;
  }
  step(dt) { const c = this.cam; for (const A of this.live.values()) if (A.loose && Math.hypot(A.site.x - c.x, A.site.z - c.z) < A.site.L / 2 + 90) A.loose.step(dt); }

  /** @param {number} dt @param {THREE.Vector3} cam @param {number} [darkness] 0..1 @param {number} [alpha] @param {any} [car] { position, speed } */
  update(dt, cam, darkness = 0, alpha = 1, car = null) {
    this.t += dt; this.darkness = darkness;
    this.car = car ? { x: car.position.x, z: car.position.z, speed: car.speed || 0 } : { x: cam.x, z: cam.z, speed: 0 };
    const jump = Math.hypot(cam.x - this.cam.x, cam.z - this.cam.z) > 120;
    this.cam.copy(cam);
    this._scan -= dt;
    if (this._scan <= 0 || jump) { this._scan = 0.4; this._look(jump); }
    if (this.queue && this.queue.length) { const s = this.queue.shift(); if (s) this.open(s); }
    for (const A of this.live.values()) {
      const d2 = (A.site.x - cam.x) ** 2 + (A.site.z - cam.z) ** 2, ext = (A.site.L / 2) ** 2;
      A.t += dt;
      for (const [fn, r2] of A.ticks) if (d2 < r2 + ext) fn(dt, A.t);
      if (A.loose && d2 < 14400 + ext) A.loose.render(alpha);
      if (this.sfx) for (const s of A.sounds) { const near = Math.hypot(s.at.x - cam.x, s.at.z - cam.z) < 75; if (near && !s.loop) s.loop = this.sfx.loop(s.name, { at: s.at, gain: s.gain }); else if (!near && s.loop) { s.loop.stop(0.5); s.loop = null; } }
    }
    this._fly(dt); this._units();
    this.batch.update(dt, cam, Math.min(1, Math.max(0, (darkness - 0.12) / 0.45)));
    if (this.fx) this.fx.forEach((f, i) => { const on = this._fxT[i] > 0; f.mesh.visible = on; if (on) { this._fxT[i] -= dt; f.update(dt, this.world.atmo ? this.world.atmo.camera : undefined); } });
  }

  /** A warm-up state (Engine.warmUp): the particles drawn once, so their programs are not linked in play when the first dust flies. */
  warm() {
    if (!this.fx) return undefined;
    this.puff('steam', this.cam.x, this.cam.y - 40, this.cam.z, 0, 0, 0); this.puff('spark', this.cam.x, this.cam.y - 40, this.cam.z, 0, 0, 0);
    for (const f of this.fx) { f.mesh.visible = true; f.update(1e-3, this.world.atmo ? this.world.atmo.camera : undefined); }
    return () => { for (const f of this.fx) f.mesh.visible = false; };
  }

  /** What to build and what to take down round the camera. all: at once (a jump, the load). */
  _look(all) {
    const c = this.cam, R = this.reach, near = [];
    for (const [id, A] of this.live) if (Math.hypot(A.site.x - c.x, A.site.z - c.z) > R + 45 + A.site.L / 2) this.close(id);
    for (let i = Math.floor((c.x - R) / 128); i <= Math.floor((c.x + R) / 128); i++) for (let k = Math.floor((c.z - R) / 128); k <= Math.floor((c.z + R) / 128); k++) for (const s of this.cells.get(i * 65536 + k) || []) {
      const d = Math.hypot(s.x - c.x, s.z - c.z);
      if (d < R + (s.shut ? s.L / 2 : 0) && !this.live.has(s.id)) near.push([d, s]);
    }
    near.sort((a, b) => a[0] - b[0]);
    if (all) { this.queue = []; for (const [, s] of near) this.open(s); } else this.queue = near.map((e) => e[1]);
  }

  /** The scenes' boxes within r of (x, z), for PhysicsWorld (added as a dynamic provider). */
  queryColliders(x, z, r, out) {
    for (const A of this.live.values()) {
      if (Math.abs(A.site.x - x) > r + 75 + A.site.L / 2 || Math.abs(A.site.z - z) > r + 75 + A.site.L / 2) continue;
      for (const b of A.boxes) if (x + r > b.minX && x - r < b.maxX && z + r > b.minZ && z - r < b.maxZ) out.push(b);
      if (A.dyn) for (let k = 0; k < A.dyn[1]; k++) { // [x, z, width, length, height] in the site's frame
        const q = A.dyn[0](k); if (!q) continue;
        const X = A.S.wx(q[0], q[1]), Z = A.S.wz(q[0], q[1]), hx = (Math.abs(A.site.ux) * q[3] + Math.abs(A.site.uz) * q[2]) / 2, hz = (Math.abs(A.site.uz) * q[3] + Math.abs(A.site.ux) * q[2]) / 2;
        if (x + r > X - hx && x - r < X + hx && z + r > Z - hz && z - r < Z + hz) out.push({ minX: X - hx, maxX: X + hx, minZ: Z - hz, maxZ: Z + hz, minY: A.y - 0.2, maxY: A.y + q[4], kind: 3 });
      }
    }
    return out;
  }

  /** Every site within r of (x, z) not built (the city's start and its own road works come later than the plan). */
  drop(x, z, r) { for (const a of this.cells.values()) for (let i = a.length; i-- > 0;) if (Math.hypot(a[i].x - x, a[i].z - z) < r + a[i].L / 2) { this.close(a[i].id); a.splice(i, 1); } }

  counts() { const by = {}; for (const A of this.live.values()) by[A.site.kind] = (by[A.site.kind] || 0) + 1; return { scenes: by, people: this.people().length, ...this.batch.counts() }; }

  dispose() { for (const id of [...this.live.keys()]) this.close(id); this.physics.removeDynamicProvider(this._provider); if (this.fx) for (const f of this.fx) f.dispose(); this.batch.dispose(); }
}

/** One scene on a flat street, for a dev page: its site as the plan would make it. */
export function demoLife(kind, { kit, renderer = null, camera = null, seed = 1, city = '', atmo = null }) {
  const sizes = { works: [46, 5.7], delivery: [17, 5.7], patch: [26, 2.3], van: [13, 2.3], breakdown: [14, 2.3], foodtrucks: [24, 2.3], film: [34, 2.3], hydrant: [9, 2.3], steam: [8, 2.3], scaffold: [22.5, 1.4], building: [32, 36], market: [8, 17], stage: [12, 15], pigeons: [9, 9], flags: [4, 13], race: [120, 11], parade: [130, 11] };
  const [L, W] = sizes[kind], site = { id: 0, kind, x: 0, z: 0, ux: 0, uz: -1, L, W, lane: 3.3, hw: 5.5, h: 20, seed: seed * 7919 + 13, shut: kind === 'race' || kind === 'parade' };
  const providers = [], physics = { addDynamicProvider: (f) => providers.push(f), removeDynamicProvider() {}, queryStatic: () => [], getGroundHeight: () => 0, groundHeight: () => 0, queryColliders: (x, z, r, out) => out };
  if (atmo && camera) atmo.camera = camera;
  return new StreetLife({ world: { getGroundHeight: () => 0, isLand: () => true, atmo }, physics, plan: { sites: [site] }, kit, renderer, city, reach: 400 });
}
