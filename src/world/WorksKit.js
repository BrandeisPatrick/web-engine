// WorksKit: the works kit (samples/public/works/, built by tools/blender/works/: construction machines and sites, road
// works, service vehicles, markets, a stage, a film shoot, a parade ...) and the batch that draws it in at most three
// draws a pass, however many scenes stand near the camera. StreetLife.js places the pieces.
//
//   const kit = await loadWorksKit(import.meta.env.BASE_URL + 'works/', { lite: phone });
//   const batch = new WorksBatch(kit); scene.add(batch.group);
//   const h = batch.add('excHouse', matrix, { moving: true, color: 0xffcc00 });   // -> handle
//   batch.set(h, matrix);  batch.remove(h);
//   per frame: batch.update(dt, cameraPosition, night);                          // levels by distance, lamps, flags
//
// A piece has two levels, near (`<piece>`) and far (`<piece>_far`); lite.glb holds the far level only (phones). Its
// vertices take 24 bytes: position, normal (int8), colour (uint8, the square root of the linear one) and aSurf (uint8:
// roughness, metalness, CODES / 255, instance-colour mask). The code says what the engine does with a face: lamps that
// turn, flash, chase or light after dark, and cloth that waves. Glass-like parts (netting, wire, a turning rotor) go to a
// second, blended batch. What moves is in a batch of its own tagged movingCaster (the cached shadow map).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CulledBatchedMesh } from '../render/CulledBatch.js';
import { movingCaster } from '../render/ShadowCache.js';
import { releaseGeometry } from '../render/Memory.js';

/** What a material of the kit does (aSurf.z x 255). */
export const CODES = {
  'Works Beacon': 1, 'Works Red': 2, 'Works Blue': 3, 'Works Hazard': 4, 'Works Arrow': 5, 'Works Lamp': 6, 'Works Head': 7,
  'Works Tail': 8, 'Works Aviation': 9, 'Works Window': 10, 'Works Kitchen': 11, 'Works Flag': 12, 'Works FlagTint': 12,
};
const TINT = new Set(['Works Tint', 'Works TintCloth', 'Works FlagTint']);
const SEE = { 'Works Net': 0.6, 'Works Mesh': 0.5, 'Works Blur': 0.28, 'Street Wire': 0.4, 'Street Glass': 0.3 };

/**
 * Fetch and parse the kit.
 * @param {string} base  folder URL with a trailing slash
 * @param {{ lite?: boolean }} [o]  lite: the phones' file (far levels of the pieces they draw)
 */
export async function loadWorksKit(base, { lite = false } = {}) {
  const url = base + (lite ? 'lite.glb' : 'kit.glb'), r = await fetch(url), b = r.ok ? await r.arrayBuffer() : null;
  if (!b || b.byteLength < 12 || new Uint32Array(b, 0, 1)[0] !== 0x46546c67) throw new Error(`loadWorksKit: ${url}`);
  return parseWorksKit(b, { lite });
}

/**
 * Parse a kit file: per piece its extras and per level [near, far] its geometry and its see-through part (null: none).
 * @param {ArrayBuffer} glb @param {{ lite?: boolean }} [o]
 * @returns {Promise<{ pieces: Record<string, WorksPiece>, lite: boolean }>}
 * @typedef {{ name: string, meta: any, geo: (THREE.BufferGeometry|null)[], see: (THREE.BufferGeometry|null)[], r: number }} WorksPiece
 */
export async function parseWorksKit(glb, { lite = false } = {}) {
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(glb, '');
  scene.updateMatrixWorld(true);
  /** @type {Record<string, WorksPiece>} */
  const pieces = {};
  for (const n of scene.children) {
    const id = n.userData.name || n.name, far = /_far$/.test(id), name = far ? id.slice(0, -4) : id;
    const P = pieces[name] || (pieces[name] = { name, meta: {}, geo: [null, null], see: [null, null], r: 1 });
    if (!far || !P.meta.min) P.meta = n.userData;
    [P.geo[+far], P.see[+far]] = level(n);
  }
  for (const P of Object.values(pieces)) {
    if (!P.geo[0] && !P.see[0]) { P.geo[0] = P.geo[1]; P.see[0] = P.see[1]; }
    const a = P.meta.min || [-1, 0, -1], b = P.meta.max || [1, 1, 1];
    P.r = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 2;
  }
  return { pieces, lite };
}

const sq = (v) => Math.round(255 * Math.sqrt(Math.min(1, Math.max(0, v))));
function level(node) {
  const solid = [], clear = [];
  node.traverse((m) => {
    if (!m.isMesh) return;
    const g = m.geometry, n = g.attributes.position.count, mats = m.material, name = mats.name, see = SEE[name] || 0;
    const P = new Float32Array(n * 3), N = new Int8Array(n * 4), C = new Uint8Array(n * 4), S = new Uint8Array(n * 4);
    const p = g.attributes.position, q = g.attributes.normal, c = g.attributes.color, v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(m.matrixWorld);
    const code = CODES[name] || 0, rough = Math.round(255 * (mats.roughness ?? 0.6)), metal = Math.round(255 * (mats.metalness ?? 0)), tint = TINT.has(name) ? 255 : 0;
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).toArray(P, i * 3);
      v.fromBufferAttribute(q, i).applyMatrix3(nm).normalize();
      N[i * 4] = Math.round(v.x * 127); N[i * 4 + 1] = Math.round(v.y * 127); N[i * 4 + 2] = Math.round(v.z * 127);
      if (c) { C[i * 4] = sq(c.getX(i)); C[i * 4 + 1] = sq(c.getY(i)); C[i * 4 + 2] = sq(c.getZ(i)); } else C.fill(200, i * 4, i * 4 + 3);
      C[i * 4 + 3] = see ? Math.round(255 * see) : 255;
      S[i * 4] = rough; S[i * 4 + 1] = metal; S[i * 4 + 2] = code; S[i * 4 + 3] = tint;
    }
    const o = new THREE.BufferGeometry();
    o.setAttribute('position', new THREE.BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.BufferAttribute(N, 4, true));
    o.setAttribute('color', new THREE.BufferAttribute(C, 4, true)); o.setAttribute('aSurf', new THREE.BufferAttribute(S, 4, true));
    o.setIndex(Array.from(g.index.array));
    (see ? clear : solid).push(o);
  });
  const merge = (L) => { if (!L.length) return null; const g = L.length > 1 ? mergeGeometries(L) : L[0]; g.computeBoundingSphere(); return g; };
  return [merge(solid), merge(clear)];
}

/**
 * A geometry of the engine's vehicle layout (Vehicles.js makeVehicleGeometry, LOD 0) in the kit's, in one paint: a
 * parked or broken-down car of the scenes. Its indicators flash (hazard), its other lamps stay off.
 * @param {THREE.BufferGeometry} g @param {number[]} paint linear rgb
 */
export function fromVehicle(g, paint) {
  const n = g.attributes.position.count, A = g.attributes, N = new Int8Array(n * 4), C = new Uint8Array(n * 4), S = new Uint8Array(n * 4), P = new Float32Array(n * 3), ix = [];
  for (let i = 0; i < n; i++) {
    P[i * 3] = A.position.getX(i); P[i * 3 + 1] = A.position.getY(i); P[i * 3 + 2] = A.position.getZ(i);
    N[i * 4] = Math.round(127 * A.normal.getX(i)); N[i * 4 + 1] = Math.round(127 * A.normal.getY(i)); N[i * 4 + 2] = Math.round(127 * A.normal.getZ(i));
    const k = A.aPaint ? A.aPaint.getX(i) : 0, lamp = A.aLamp ? Math.round(A.aLamp.getX(i)) : 0;
    [A.color.getX(i), A.color.getY(i), A.color.getZ(i)].forEach((v, j) => { C[i * 4 + j] = sq(v * (1 + (paint[j] - 1) * k)); });
    C[i * 4 + 3] = 255;
    S[i * 4] = Math.round(255 * A.aSurf.getX(i)); S[i * 4 + 1] = Math.round(255 * A.aSurf.getY(i)); S[i * 4 + 2] = lamp === 3 ? 4 : lamp === 2 ? 8 : 0;
    ix.push(i);
  }
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.BufferAttribute(N, 4, true));
  o.setAttribute('color', new THREE.BufferAttribute(C, 4, true)); o.setAttribute('aSurf', new THREE.BufferAttribute(S, 4, true));
  o.setIndex(ix); o.computeBoundingSphere();
  return o;
}

/** The kit's material: `userData.u` { uNight (0 day .. 1 night), uTime (s) }. */
export function createWorksMaterial({ see = false, u = { uNight: { value: 0 }, uTime: { value: 0 } } } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.1, side: see ? THREE.DoubleSide : THREE.FrontSide, name: see ? 'works-see' : 'works' });
  if (see) { m.transparent = true; m.depthWrite = false; }
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aSurf; uniform float uNight; uniform float uTime; varying vec2 vSurfW; varying vec3 vEmitW;')
      .replace('#include <color_vertex>', `
vec3 wkC = color.rgb * color.rgb, wkT = vec3( 1.0 );
float wkId = 0.0;
#ifdef USE_BATCHING_COLOR
wkT = getBatchingColor( getIndirectIndex( gl_DrawID ) ).rgb;
#endif
#ifdef USE_BATCHING
wkId = getIndirectIndex( gl_DrawID );
#endif
wkC *= mix( vec3( 1.0 ), wkT, aSurf.w );
vColor = vec4( wkC, color.a );
vSurfW = aSurf.xy;
float wkK = floor( aSurf.z * 255.0 + 0.5 ), wkP = fract( wkId * 0.6180339 ), wkG = 0.0;
if ( wkK > 0.5 ) {
  if ( wkK < 1.5 ) wkG = pow( max( 0.0, sin( uTime * 7.5 + wkP * 6.28 ) ), 6.0 ) * ( 2.4 + uNight * 4.0 );
  else if ( wkK < 2.5 ) wkG = step( 0.0, sin( uTime * 11.0 ) ) * step( 0.25, fract( uTime * 7.0 ) ) * ( 3.2 + uNight * 4.0 );
  else if ( wkK < 3.5 ) wkG = step( 0.0, -sin( uTime * 11.0 ) ) * step( 0.25, fract( uTime * 7.0 ) ) * ( 4.0 + uNight * 5.0 );
  else if ( wkK < 4.5 ) wkG = step( 0.5, fract( uTime * 1.4 + wkP ) ) * ( 1.6 + uNight * 3.0 );
  else if ( wkK < 5.5 ) wkG = step( 0.95 - floor( mod( uTime * 2.4 + wkP, 5.0 ) ) * 0.5, position.x ) * ( 2.4 + uNight * 3.0 );
  else if ( wkK < 6.5 ) wkG = uNight * 7.0;
  else if ( wkK < 7.5 ) wkG = 0.1 + uNight * 5.0;
  else if ( wkK < 8.5 ) wkG = 0.05 + uNight * 1.2;
  else if ( wkK < 9.5 ) wkG = ( 0.3 + 0.7 * step( 0.4, fract( uTime * 0.5 + wkP ) ) ) * ( 0.6 + uNight * 4.0 );
  else if ( wkK < 10.5 ) wkG = uNight * 1.6;
  else if ( wkK < 11.5 ) wkG = 0.35 + uNight * 0.7;
}
vEmitW = wkC * wkG;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
if ( abs( aSurf.z * 255.0 - 12.0 ) < 0.5 ) transformed.z += sin( position.x * 2.6 - uTime * 4.6 + position.y * 0.8 ) * 0.13 * min( abs( position.x ), 1.2 );`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSurfW; varying vec3 vEmitW;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurfW.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurfW.y;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vEmitW;');
  };
  m.customProgramCacheKey = () => (see ? 'works-see-2' : 'works-2');
  m.userData.u = u;
  return m;
}

const _c = new THREE.Color();

/** @typedef {{ piece: WorksPiece, id: number, see: number, batch: any, level: number, x: number, y: number, z: number, far: number, near: number }} WorksHandle */

export class WorksBatch {
  /**
   * @param {{ pieces: Record<string, WorksPiece>, lite: boolean }} kit
   * @param {{ max?: number, moving?: number, near?: number, far?: number, castShadow?: boolean }} [o]  how many still and moving
   *   pieces at most; near: scales the near level's distance, far: the distance (m) past which nothing is drawn
   */
  constructor(kit, { max = 2600, moving = 700, near = 1, far = 900, castShadow = true } = {}) {
    this.kit = kit; this.nearK = near; this.farAt = far;
    this.group = new THREE.Group(); this.group.name = 'street-life';
    this.uniforms = { uNight: { value: 0 }, uTime: { value: 0 } };
    this.mat = createWorksMaterial({ u: this.uniforms }); this.matSee = createWorksMaterial({ see: true, u: this.uniforms });
    const size = (k) => { let v = 0, i = 0; const seen = new Set(); for (const P of Object.values(kit.pieces)) for (const g of P[k]) if (g && !seen.has(g)) { seen.add(g); v += g.attributes.position.count; i += g.index.count; } return [v, i]; };
    const make = (n, k, mat, name) => {
      const [v, i] = size(k), b = new CulledBatchedMesh(n, Math.max(3, v), Math.max(3, i), mat), ids = new Map();
      for (const P of Object.values(kit.pieces)) for (const g of P[k]) if (g && !ids.has(g)) ids.set(g, b.addGeometry(g));
      b.name = name; b.frustumCulled = false; b.receiveShadow = true; b.castShadow = castShadow && k === 'geo';
      b.userData.ids = ids; this.group.add(b);
      // every piece is in: their bounds worked out now, the vertices only on the GPU once uploaded (the desktop's kit: 9 MB)
      const box = new THREE.Box3(), ball = new THREE.Sphere();
      for (const id of ids.values()) { b.getBoundingBoxAt(id, box); b.getBoundingSphereAt(id, ball); }
      b.geometry.userData.ownArrays = true; releaseGeometry(b.geometry);
      return b;
    };
    this.still = make(max, 'geo', this.mat, 'street-life');
    this.moving = movingCaster(make(moving, 'geo', this.mat, 'street-life-moving'));
    this.see = Object.values(kit.pieces).some((P) => P.see[0] || P.see[1]) ? make(Math.ceil(max / 3), 'see', this.matSee, 'street-life-see') : null;
    /** @type {Set<WorksHandle>} */
    this.items = new Set();
    this.cam = new THREE.Vector3(0, 1e6, 0);
    this._t = 0;
  }

  has(name) { return !!this.kit.pieces[name]; }

  /**
   * A piece at a matrix. moving: it will be moved (its own shadow pass); color: its instance colour (sRGB hex or Color);
   * far: how far it is drawn (m), default by its size. null when the kit has no such piece or the batch is full.
   * @returns {WorksHandle | null}
   */
  add(name, matrix, { moving = false, color = null, far = 0 } = {}) {
    const P = this.kit.pieces[name], B = moving ? this.moving : this.still, e = matrix.elements;
    if (!P || (P.geo[0] && B.instanceCount >= B.maxInstanceCount) || (P.see[0] && this.see.instanceCount >= this.see.maxInstanceCount)) return null;
    const s = Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[8], e[9], e[10])), r = P.r * (s < 1e-6 ? 1 : Math.min(4, s)); // (set down with no size yet: its own)
    /** @type {WorksHandle} */
    const h = { piece: P, batch: B, id: -1, see: -1, level: -1, x: e[12], y: e[13], z: e[14], near: this.nearK * (28 + 5.5 * r), far: far || Math.min(this.farAt, 60 + 75 * r) };
    if (P.geo[0]) { h.id = B.addInstance(B.userData.ids.get(P.geo[0])); B.setMatrixAt(h.id, matrix); B.setColorAt(h.id, _c.set(color ?? 0xffffff)); }
    if (P.see[0]) { h.see = this.see.addInstance(this.see.userData.ids.get(P.see[0])); this.see.setMatrixAt(h.see, matrix); this.see.setColorAt(h.see, _c.set(0xffffff)); }
    this.items.add(h);
    this._level(h);
    return h;
  }

  set(h, matrix) {
    const e = matrix.elements;
    h.x = e[12]; h.y = e[13]; h.z = e[14];
    if (h.id >= 0) h.batch.setMatrixAt(h.id, matrix);
    if (h.see >= 0) this.see.setMatrixAt(h.see, matrix);
  }

  remove(h) {
    if (!h || !this.items.delete(h)) return;
    if (h.id >= 0) h.batch.deleteInstance(h.id);
    if (h.see >= 0) this.see.deleteInstance(h.see);
  }

  _level(h) {
    const c = this.cam, d = Math.hypot(h.x - c.x, (h.y - c.y) * 0.7, h.z - c.z), k = h.level === 0 ? 1.08 : 1, f = h.level === 2 ? 0.96 : 1;
    const L = d > h.far * f ? 2 : d > h.near * k && (h.piece.geo[1] || h.piece.see[1]) ? 1 : 0;
    if (L === h.level) return;
    const P = h.piece;
    if (h.id >= 0) { h.batch.setVisibleAt(h.id, L < 2 && !!P.geo[L]); if (L < 2 && P.geo[L]) h.batch.setGeometryIdAt(h.id, h.batch.userData.ids.get(P.geo[L])); }
    if (h.see >= 0) { this.see.setVisibleAt(h.see, L < 2 && !!P.see[L]); if (L < 2 && P.see[L]) this.see.setGeometryIdAt(h.see, this.see.userData.ids.get(P.see[L])); }
    h.level = L;
  }

  /** Lamps and flags (dt), and the levels as the camera moves. @param {number} dt @param {THREE.Vector3} cam @param {number} night 0..1 */
  update(dt, cam, night = 0) {
    this.uniforms.uTime.value = (this.uniforms.uTime.value + dt) % 3600;
    this.uniforms.uNight.value = night;
    if ((this._t -= dt) > 0 && cam.distanceToSquared(this.cam) < 64) return;
    this._t = 0.3; this.cam.copy(cam);
    for (const h of this.items) this._level(h);
  }

  /** What stands now: pieces, pieces drawn and their triangles by level. */
  counts() {
    const o = { items: this.items.size, near: 0, far: 0, hidden: 0, tris: 0 };
    for (const h of this.items) {
      if (h.level === 2) { o.hidden++; continue; }
      o[h.level ? 'far' : 'near']++;
      for (const g of [h.piece.geo[h.level], h.piece.see[h.level]]) if (g) o.tris += g.index.count / 3;
    }
    return o;
  }

  dispose() { this.group.removeFromParent(); for (const b of [this.still, this.moving, this.see]) if (b) b.dispose(); this.mat.dispose(); this.matSee.dispose(); this.items.clear(); }
}
