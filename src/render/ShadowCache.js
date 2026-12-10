// Cached shadow maps (Atmosphere `shadows.cache`). A cascade's static casters are drawn into a cache only when what
// they show changed; every frame the cascade's map starts as a copy of the cache and only the moving casters are
// drawn on top. Buildings, walls, kits, props and bridges stop costing shadow-map time every frame; the traffic, the
// player's car, loose props and trees in the wind still do.
//
// How (three r180's WebGLShadowMap, hooked in two places; no material, chunk or shader changes):
//   - renderer.shadowMap.render is wrapped. A cached light that three would render this frame is drawn in two passes of
//     three's own shadow renderer. When the cache is out of date, a proxy light draws every caster but the moving ones
//     (castShadow off on them for that pass) into the cache: the cascade's frame, its box `margin` x its half size wider
//     on every side at the same texel size. Then the light itself draws only the moving casters: the main camera's
//     layers are MOVING_SHADOW_LAYER alone for that pass, so three's own per-object layer test skips everything else.
//   - light.shadow.updateMatrices, which three calls after binding and clearing the map and before drawing into it,
//     copies the cache into the map (blitFramebuffer: the depth, and the packed colour while anything reads it: the
//     'pcf' / 'pcss' kernels, or under 'fast' a receiver in the cache's volume whose material lacks the kernel's define,
//     readsPackedShadow) from the texel offset of the cascade's box within the cache's.
// Atmosphere keeps the cascade on the cache's frame: while a cache is valid the box still follows the camera in whole
// texels, but at the cache's sun direction (direction()) and light-space depth (place()), so the copy is exact and a
// held camera draws the same picture as without the cache. The cache is redrawn (`rebuilds`, counted by reason) when:
//   first   there is none yet, another scene or children array was rendered (Engine.warmUp's stand-ins), or the cache
//           was switched back on
//   box     the box moved more than `margin` x its half size from the cache's centre (or 50 m along the light), or the
//           light's distance from it changed (Atmosphere.maxCasterHeight)
//   sun     the light turned more than `sunAngle` degrees from the cache's (until then the cascade keeps the cache's)
//   size    the box's half size, the map size, the depth range or the kernel's need for the packed colour changed
//   any other: invalidate(reason, box): a static caster inside `box` (THREE.Box3, world) came, went or changed (null:
//           anywhere); MapWorld sends 'tiles' for every streamed tile it attaches or frees
// A moving caster has to say so: movingCaster(object) puts it and everything under it on MOVING_SHADOW_LAYER (the
// engine's traffic, cars, loose props, trees in the wind, fracture pieces and instanced pools do). One left off is
// drawn into the cache where it stood, and that shadow stays until the next rebuild.
//
//   const cache = new ShadowCache(renderer, { margin: 0.15 }); cache.add(light);   (Atmosphere does this)
//   cache.enabled = false: every light renders as before (an A/B at runtime); cache.rebuilds; cache.dispose()
import * as THREE from 'three';
import { readsPackedShadow } from './shadowKernel.js';

/** Layer of the shadow casters that move (traffic, cars, loose props, trees in the wind): drawn every frame. */
export const MOVING_SHADOW_LAYER = 2;
const MOVING = 1 << MOVING_SHADOW_LAYER;

/** Put `root` and every object under it on MOVING_SHADOW_LAYER (a cached shadow map draws it every frame). */
export function movingCaster(root) {
  root.traverse((o) => o.layers.enable(MOVING_SHADOW_LAYER));
  return root;
}

/** margin: the cache's extra width on each side, as a fraction of the cascade's half size; sunAngle: degrees. */
export const DEFAULT_SHADOW_CACHE = { margin: 0.15, sunAngle: 0.25 };

/**
 * The light-space axes of a cascade whose light shines from direction L (unit, toward the light): fwd (= -L), right
 * and up, the x and y of three's shadow camera looking along fwd (lookAt with +Y up), so whole steps along right and
 * up are whole texels of the map. Fills and returns fwd.
 */
export function lightAxes(L, fwd, right, up) {
  fwd.copy(L).negate();
  right.crossVectors(fwd, _y);
  if (right.lengthSq() < 1e-12) right.set(1, 0, 0); // straight down (three's lookAt nudges the direction instead)
  right.normalize();
  up.crossVectors(right, fwd).normalize();
  return fwd;
}

export class ShadowCache {
  /**
   * @param {THREE.WebGLRenderer} renderer
   * @param {{ margin?: number, sunAngle?: number }} [o]  DEFAULT_SHADOW_CACHE
   */
  constructor(renderer, o = {}) {
    this.renderer = renderer;
    this.margin = Math.max(0, o.margin ?? DEFAULT_SHADOW_CACHE.margin);
    this.cosAngle = Math.cos((o.sunAngle ?? DEFAULT_SHADOW_CACHE.sunAngle) * Math.PI / 180);
    /** The kernel reads the packed colour ('pcf' / 'pcss'; Atmosphere.setShadowKernel sets it): always copy it too. */
    this.colour = true;
    /** Rebuilds of the caches, by reason (header). */
    this.rebuilds = {};
    /** Frames a cached light was drawn from its cache. */
    this.copies = 0;
    this._on = true;
    this._entries = new Map();
    const sm = renderer.shadowMap;
    this._base = sm.render;
    this._render = (lights, scene, camera) => this.render(lights, scene, camera);
    sm.render = this._render;
  }

  /** false: every light renders as three does (the cascades follow the sun and the camera freely again). */
  get enabled() { return this._on; }
  set enabled(v) {
    v = !!v;
    if (v && !this._on) for (const e of this._entries.values()) e.dirty = 'first';
    this._on = v;
  }

  /** Cache a directional light's shadow map (Atmosphere: the near cascade, or the single map). */
  add(light) {
    if (this._entries.has(light)) return;
    const proxy = new THREE.DirectionalLight();
    proxy.name = `${light.name}.shadowCache`;
    const e = {
      light, proxy, rt: null, dirty: 'first', copy: false, frustum: new THREE.Frustum(), dir: new THREE.Vector3(),
      x: 0, y: 0, z: 0, d: 0, half: 0, size: 0, k: 0, near: 0, far: 0, need: true, colour: true, scene: null, children: null, ox: 0, oy: 0,
    };
    this._entries.set(light, e);
    const cache = this, s = light.shadow, own = Object.getPrototypeOf(s).updateMatrices;
    s.updateMatrices = function (l, vp) { own.call(this, l, vp); if (e.copy) cache._copy(e); };
  }

  /** Whether `light` is cached now (added, and the cache on). */
  has(light) { return this._on && this._entries.has(light); }

  /** The direction a cached light's cascade uses: the cache's, until `dir` turned more than sunAngle from it. */
  direction(light, dir) {
    const e = this._entries.get(light);
    if (!e.dirty && e.dir.dot(dir) < this.cosAngle) e.dirty = 'sun';
    return e.dirty ? dir : e.dir;
  }

  /**
   * The light-space depth a cached light's cascade box keeps, given its new centre (px, py: right / up of lightAxes,
   * texel-snapped; pz: along fwd) and half size: the cache's while the box stays within the margin, else pz (and the
   * cache is redrawn at the next render).
   */
  place(light, px, py, pz, half) {
    const e = this._entries.get(light), lim = e.k * (2 * half / light.shadow.mapSize.x) + 1e-6;
    if (!e.dirty && (half !== e.half || light.shadow.mapSize.x !== e.size)) e.dirty = 'size';
    if (!e.dirty && (Math.abs(px - e.x) > lim || Math.abs(py - e.y) > lim || Math.abs(pz - e.z) > 50)) e.dirty = 'box';
    return e.dirty ? pz : e.z;
  }

  /**
   * A static caster inside `box` (THREE.Box3, world space; null: anywhere) came, went or changed: every cache whose
   * volume it touches is redrawn at its light's next render, counted under `reason`.
   */
  invalidate(reason = 'caster', box = null) {
    for (const e of this._entries.values()) if (!e.dirty && (!box || e.frustum.intersectsBox(box))) e.dirty = reason;
  }

  /** The wrapped renderer.shadowMap.render (header). */
  render(lights, scene, camera) {
    const sm = this.renderer.shadowMap, base = this._base;
    if (!this._on || !sm.enabled || (!sm.autoUpdate && !sm.needsUpdate) || !lights.length || sm.type === THREE.VSMShadowMap) return base.call(sm, lights, scene, camera);
    const rest = _rest;
    rest.length = 0;
    try {
      for (let i = 0; i < lights.length; i++) {
        const l = lights[i], e = this._entries.get(l);
        if (!e) { rest.push(l); continue; }
        if (!l.shadow.autoUpdate && !l.shadow.needsUpdate) continue;
        this._check(e, scene);
        if (e.dirty) this._rebuild(e, scene, camera);
        const mask = camera.layers.mask;
        camera.layers.mask = MOVING;
        e.copy = true;
        try { this._draw(l, scene, camera); } finally { camera.layers.mask = mask; e.copy = false; }
        this.copies++;
      }
      if (rest.length) this._draw(rest, scene, camera);
    } finally { rest.length = 0; sm.needsUpdate = false; }
  }

  // three's shadow render of `lights` (a light or an array) as if the frame wanted it
  _draw(lights, scene, camera) {
    const sm = this.renderer.shadowMap;
    let arr = lights;
    if (!Array.isArray(lights)) { arr = _one; _one[0] = lights; }
    sm.needsUpdate = true;
    this._base.call(sm, arr, scene, camera);
    _one[0] = null;
  }

  // the light's frame now against the cache's: the copy's texel offset, or the reason to redraw
  _check(e, scene) {
    const l = e.light, c = l.shadow.camera, S = l.shadow.mapSize.x, half = (c.right - c.left) / 2, texel = (2 * half) / S;
    if (e.dirty) return;
    if (scene !== e.scene || scene.children !== e.children) { e.dirty = 'first'; return; }
    if (half !== e.half || S !== e.size || c.near !== e.near || c.far !== e.far || this.colour !== e.need) { e.dirty = 'size'; return; }
    _p.setFromMatrixPosition(l.matrixWorld); _t.setFromMatrixPosition(l.target.matrixWorld);
    if (_d.subVectors(_p, _t).normalize().dot(e.dir) < 1 - 1e-12) { e.dirty = 'sun'; return; }
    lightAxes(e.dir, _f, _r, _u);
    const ox = (_t.dot(_r) - e.x) / texel, oy = (_t.dot(_u) - e.y) / texel;
    e.ox = Math.round(ox); e.oy = Math.round(oy);
    // the copy is exact only in whole texels at the cache's depth origin (the light's own place along its direction)
    if (Math.abs(ox - e.ox) > 0.01 || Math.abs(oy - e.oy) > 0.01 || Math.abs(e.ox) > e.k || Math.abs(e.oy) > e.k
      || Math.abs(_p.dot(_f) - e.d) > 1e-3) e.dirty = 'box';
  }

  // the static casters into the cache, from the light's frame now (a box k texels wider on every side)
  _rebuild(e, scene, camera) {
    const l = e.light, s = l.shadow, c = s.camera, S = s.mapSize.x, half = (c.right - c.left) / 2, texel = (2 * half) / S;
    const k = Math.min(Math.round((this.margin * S) / 2), Math.max(0, (this.renderer.capabilities.maxTextureSize - S) >> 1));
    const N = S + 2 * k, P = e.proxy, pc = P.shadow.camera, w = half + k * texel;
    Object.assign(pc, { left: -w, right: w, top: w, bottom: -w, near: c.near, far: c.far });
    pc.up.copy(c.up);
    pc.updateProjectionMatrix();
    P.shadow.mapSize.set(N, N);
    P.matrixWorld.copy(l.matrixWorld);
    P.target.matrixWorld.copy(l.target.matrixWorld);
    P.shadow.updateMatrices(P);
    e.frustum.copy(P.shadow.getFrustum());
    // every caster but the moving ones; the packed colour too if the kernel or a receiver in the volume reads it
    const moving = _moving, fr = e.frustum;
    let colour = this.colour;
    scene.traverse((o) => {
      if (o.castShadow && (o.layers.mask & MOVING)) { o.castShadow = false; moving.push(o); }
      const m = !colour && o.receiveShadow && o.material;
      if (m && (Array.isArray(m) ? m.some(readsPackedShadow) : readsPackedShadow(m)) && (!o.geometry || fr.intersectsObject(o))) colour = true;
    });
    if (!e.rt || e.rt.width !== N || e.colour !== colour) {
      if (e.rt) e.rt.dispose();
      // an R8 target takes the depth material's packed writes when nothing reads them
      e.rt = new THREE.WebGLRenderTarget(N, N, { format: colour ? THREE.RGBAFormat : THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
      e.rt.texture.name = `${l.name}.shadowCache`;
    }
    P.shadow.map = e.rt;
    try { this._draw(P, scene, camera); } finally { for (const o of moving) o.castShadow = true; moving.length = 0; }
    _p.setFromMatrixPosition(l.matrixWorld); _t.setFromMatrixPosition(l.target.matrixWorld);
    e.dir.subVectors(_p, _t).normalize();
    lightAxes(e.dir, _f, _r, _u);
    e.x = _t.dot(_r); e.y = _t.dot(_u); e.z = _t.dot(_f); e.d = _p.dot(_f); e.ox = 0; e.oy = 0;
    Object.assign(e, { half, size: S, k, near: c.near, far: c.far, need: this.colour, colour, scene, children: scene.children });
    this.rebuilds[e.dirty] = (this.rebuilds[e.dirty] || 0) + 1;
    e.dirty = null;
  }

  // inside three's draw of the light, its map bound and cleared: the cache's window at the box's offset into it
  _copy(e) {
    const r = this.renderer, gl = r.getContext(), st = r.state, P = r.properties, S = e.size, x = e.k + e.ox, y = e.k + e.oy;
    st.buffers.depth.setMask(true);
    st.buffers.color.setMask(true);
    st.bindFramebuffer(gl.READ_FRAMEBUFFER, P.get(e.rt).__webglFramebuffer);
    gl.blitFramebuffer(x, y, x + S, y + S, 0, 0, S, S, e.colour ? gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT : gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    st.bindFramebuffer(gl.READ_FRAMEBUFFER, P.get(e.light.shadow.map).__webglFramebuffer);
  }

  /** Unhook the renderer and the lights, free the caches. */
  dispose() {
    const sm = this.renderer.shadowMap;
    if (sm.render === this._render) sm.render = this._base;
    for (const e of this._entries.values()) {
      delete e.light.shadow.updateMatrices;
      if (e.rt) e.rt.dispose();
      e.proxy.dispose();
    }
    this._entries.clear();
  }
}

const _one = [null], _rest = [], _moving = [];
const _p = new THREE.Vector3(), _t = new THREE.Vector3(), _d = new THREE.Vector3(), _f = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3();
const _y = new THREE.Vector3(0, 1, 0);
