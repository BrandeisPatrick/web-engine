// BuildingKit: the Blender building facade kit (samples/public/buildings/building-kit.glb, made by
// tools/blender/buildings/; its contract is that folder's README) on the street walls of the buildings near the car.
//
//   const kit = await loadBuildingKit(import.meta.env.BASE_URL + 'buildings/');
//   new MapWorld({ ..., buildings: { kit, style: { massing: true } } });     // world.buildingKit after load
//
// Buildings.js decides what goes where (BuildingBuilder opts.kit, with style.massing): while it builds a detail cell's
// near level it records a plan (KitPlan: piece, position, wall normal, stretch, tints) for every street wall it gives
// real openings: a frontage piece per ground-floor bay by what the building is (kitFrontage: shops on a retail street,
// a lobby or a pair of doors under an office, a stoop on a residential block, a dock or a garage door on an industrial
// or parking building), the window unit of its style in each opening above (kitWindow) with shutters, an air
// conditioner or a flower box here and there, and the shop fronts' sign band, awning, blade sign and lamps where
// storefront() draws them (same spans, same colours).
// BuildingKit draws the plans of the cells whose near level is built: one InstancedMesh per piece and level (a draw call
// each while it has a piece in range), the levels chosen every 0.25 s (or 4 m of travel) by the horizontal distance
// from the camera to each piece: within KIT_NEAR the near level (the mid one while the kit has no separate near), to
// KIT_MID the mid level, beyond nothing. What a piece replaces stays in the engine's near level and takes over beyond
// KIT_MID: the facade shaders hide it within KIT_MID of the same camera point (uKitEye, uKitMid, createFacadeMaterials'
// shared uniforms; 0 = no kit): a window unit's reveals, sill and lintel (its pane, the engine's glass with the room
// behind it, stays: the kit's window glass is left out), a shop bay's whole unit, the shop's old sign, awning and
// blade sign and the massing entrance (RelBuf vertices carrying their piece's anchor). The pieces with nothing behind
// them (lamps, the window add-ons, a blank bay) fade out by dither over the last FADE metres.
//
// The kit frame (README "Frames"): X = up x n, Y up, Z = n (the wall's outward normal), so a placement is a rotation
// about Y; the stretch rule runs in the vertex shader on per-vertex band weights (aSt) and per-instance size changes
// (iS: dW, dH, the reveal scale behind z = 0, the seed). A piece with `mirror` also loads mirrored ('<name>~m').
// One material: the file's plain material colours as vertex colours tinted per instance (stone and concrete take the
// building's trim colour, brick trim its wall colour, paint, timber, canvas and sign faces the piece's own), the sheet
// as its map once the file carries one; Glass a dark reflective pane lit at night by seed, Emissive the lamps.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FACADE } from './FacadeTextures.js';
import { clamp } from './geom.js';
import { GBUFFER_CHUNK_TAILS } from '../render/GBuffer.js';

/** Level distances (m, horizontal): near level within KIT_NEAR, mid to KIT_MID (past it a 4 cm muntin is under a pixel). */
export const KIT_NEAR = 30, KIT_MID = 60;
const FADE = 10;
const MATS = ['Stone', 'BrickTrim', 'Concrete', 'PaintedMetal', 'DarkMetal', 'Aluminium', 'Timber', 'Glass', 'Canvas', 'Emissive', 'SignFace'];
const PANE = /^(win-|atl-loft-window)/; // window units: the engine's pane stays, the kit's glass is left out
const DEEP = -0.4; // a bay piece whose opening stays this shallow does too (the engine's shop glass, its room behind)

// ------------------------------------------------------------------ loading
/** Fetch and parse the kit (building-kit.glb in the folder). @param {string} base folder URL with a trailing slash */
export async function loadBuildingKit(base) {
  const r = await fetch(`${base}building-kit.glb`);
  if (!r.ok) throw new Error(`loadBuildingKit: ${base}building-kit.glb: ${r.status}`);
  return parseBuildingKit(await r.arrayBuffer());
}

/**
 * The kit's pieces: { pieces: { [name]: { meta, near, mid, far, pane } } (geometries or null; near null where the file's
 * near node is mid's mesh; pane: its glass left out, the engine's pane behind it: window units and the bays whose
 * opening is shallow), names, index (name -> number), map (the sheet, once the file has one) }.
 * @param {ArrayBuffer} buf
 */
export async function parseBuildingKit(buf) {
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buf, '');
  gltf.scene.updateMatrixWorld(true);
  const pieces = {};
  let map = null;
  for (const node of gltf.scene.children) {
    const [name, lv = 'near'] = String(node.userData.name || node.name).split('.');
    const src = [];
    let z0 = 0;
    node.traverse((m) => { if (m.isMesh) { src.push(m); map = map || m.material.map || null; m.geometry.computeBoundingBox(); z0 = Math.min(z0, m.geometry.boundingBox.min.z); } });
    const P = (pieces[name] ||= { meta: node.userData, near: null, mid: null, far: null, pane: false });
    if (lv === 'mid') P.pane = PANE.test(name) || (!!node.userData.opening && z0 > DEEP);
    P[lv] = src;
  }
  for (const P of Object.values(pieces)) for (const lv of ['near', 'mid', 'far']) if (P[lv]) P[lv] = levelGeometry(P[lv], P.meta, P.pane);
  for (const P of Object.values(pieces)) if (P.near && P.mid && same(P.near, P.mid)) P.near = null;
  for (const [name, P] of Object.entries(pieces)) if (P.meta.mirror) pieces[`${name}~m`] = { meta: P.meta, near: mirror(P.near, P.meta), mid: mirror(P.mid, P.meta), far: mirror(P.far, P.meta), pane: P.pane };
  const names = Object.keys(pieces);
  return { pieces, names, index: Object.fromEntries(names.map((n, i) => [n, i])), map };
}

const weight = (v, s, L) => (Array.isArray(s) && L - s[0] - s[1] > 1e-3 ? clamp((v - s[0]) / (L - s[0] - s[1]), 0, 1) : 0);
/** A level's meshes as one geometry: position, normal, uv, color (the material's), aMat (its index in MATS), aSt (stretch weights). */
function levelGeometry(src, meta, pane) {
  const parts = [];
  for (const m of src) {
    const k = MATS.indexOf(m.material.name);
    if (pane && k === 7) continue;
    const A = m.geometry.attributes, n = A.position.count, g = new THREE.BufferGeometry();
    for (const [key, s] of [['position', 3], ['normal', 3], ['uv', 2]]) {
      const a = A[key], f = new Float32Array(n * s);
      if (a) for (let i = 0; i < n; i++) for (let j = 0; j < s; j++) f[i * s + j] = a.getComponent(i, j);
      g.setAttribute(key, new THREE.BufferAttribute(f, s));
    }
    g.setIndex(m.geometry.index ? Array.from(m.geometry.index.array) : [...Array(n).keys()]);
    g.applyMatrix4(m.matrixWorld);
    const c = m.material.color, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(n).fill(Math.max(0, k)), 1));
    parts.push(g);
  }
  if (!parts.length) return null;
  const g = mergeGeometries(parts), p = g.attributes.position, st = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { st[i * 2] = weight(p.getX(i), meta.sx, meta.W); st[i * 2 + 1] = weight(p.getY(i), meta.sy, meta.H); }
  g.setAttribute('aSt', new THREE.BufferAttribute(st, 2));
  g.computeBoundingBox();
  return g;
}
function same(a, b) {
  const p = a.attributes.position.array, q = b.attributes.position.array;
  return p.length === q.length && p.every((v, i) => v === q[i]);
}
/** x -> W - x (the door on the other side): normals and the stretch weight turned, the winding reversed. */
function mirror(g, meta) {
  if (!g) return null;
  const m = g.clone(), p = m.attributes.position, n = m.attributes.normal, s = m.attributes.aSt, I = m.index.array;
  for (let i = 0; i < p.count; i++) { p.setX(i, meta.W - p.getX(i)); n.setX(i, -n.getX(i)); s.setX(i, 1 - s.getX(i)); }
  for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; }
  m.computeBoundingBox();
  return m;
}

// ------------------------------------------------------------------ the rules (Buildings.js places by them)
/** What a building's ground floor is for: 'shop', 'office', 'res', 'industrial' or 'garage'. */
export function kitUse(st, t = '') {
  if (st.store) return 'shop';
  if (st.cat === 'garage') return 'garage';
  if (st.cat === 'industrial' || st.win === FACADE.INDUSTRIAL) return 'industrial';
  if (st.cat === 'res' || st.cat === 'victorian' || /^(apartments|residential|house|detached|terrace|dormitory|semidetached_house)$/.test(t)) return 'res';
  return 'office';
}
/** The window unit for a facade layer (FACADE), or null where the engine's own stays (VERTICAL: no piece yet; GARAGE). */
export function kitWindow(st) {
  switch (st.win) {
    case FACADE.PAIR: case FACADE.SMALL: return 'win-double-hung';
    case FACADE.PUNCHED: return st.prewar ? 'win-double-hung' : 'win-punched-modern';
    case FACADE.CLASSIC: return 'win-arched';
    case FACADE.RIBBON: return 'win-ribbon';
    case FACADE.INDUSTRIAL: return 'win-industrial';
    case FACADE.MODERN_RES: return 'win-sliding-door';
    case FACADE.VICTORIAN: return 'win-victorian';
    case FACADE.OFFICE_MODERN: return 'win-punched-modern';
  }
  return null;
}
/**
 * The frontage pieces to try, in order, for a ground-floor bay (h: the bay's hash 0..1; door: the building's entrance
 * bay; tall: a tower). [] keeps the bay's windows.
 */
export function kitFrontage(use, door, h, tall) {
  if (use === 'shop') return [h < 0.05 ? 'roller-shutter' : h < 0.09 ? 'service-door' : h < 0.45 ? 'display-bay' : h < 0.62 ? 'shop-bay-door' : h < 0.8 ? 'shop-bay-door~m' : 'restaurant-bay', 'display-bay'];
  if (door) return { office: tall ? ['lobby-entrance', 'double-door-canopy', 'shop-bay-door'] : ['double-door-canopy', 'shop-bay-door'], res: ['stoop-door', 'double-door-canopy', 'shop-bay-door'], industrial: ['loading-dock', 'garage-door'], garage: ['garage-door'] }[use];
  if (use === 'industrial' && h < 0.35) return ['garage-door'];
  if (use === 'office' && h < 0.15) return ['blank-bay'];
  return [];
}
/**
 * A bay piece in a bay bw wide with hAvail metres above its floor: { W, H } (the stretched size; a fixed piece keeps its
 * own, centred in the bay) or null when it does not fit.
 */
export function kitFit(meta, top, bw, hAvail) {
  const Wr = meta.Wr || [meta.W, meta.W], Hr = meta.Hr || [meta.H, meta.H];
  const W = clamp(bw, Wr[0], Wr[1]), H = clamp(hAvail, Hr[0], Hr[1]);
  return W <= bw + 1e-6 && (meta.Hr ? H : top) <= hAvail + 1e-6 ? { W, H } : null;
}
/** A point (x, y) of a piece's nominal frame stretched to W, H (README "the stretch rule"). */
export const kitStretch = (meta, x, y, W, H) => [x + (W - meta.W) * weight(x, meta.sx, meta.W), y + (H - meta.H) * weight(y, meta.sy, meta.H)];

// ------------------------------------------------------------------ the plan
const S = 16; // floats a placement: piece, x, y, z, ox, oz, dW, dH, z scale, y scale, seed (< 0 fades), anchor x, z, tints A B C
/** A detail cell's placements (Buildings.js writes it; BuildingKit draws it), and colliders for what stands out on the sidewalk. */
export class KitPlan {
  constructor() { this.a = new Float32Array(S * 256); this.n = 0; this.box = [Infinity, Infinity, -Infinity, -Infinity]; this.boxes = []; }
  put(p, x, y, z, ox, oz, dW, dH, zs, ky, seed, ax, az, tA, tB, tC) {
    if ((this.n + 1) * S > this.a.length) { const b = new Float32Array(this.a.length * 2); b.set(this.a); this.a = b; }
    this.a.set([p, x, y, z, ox, oz, dW, dH, zs, ky, seed, ax, az, tA, tB, tC], this.n++ * S);
    const B = this.box; B[0] = Math.min(B[0], ax); B[1] = Math.min(B[1], az); B[2] = Math.max(B[2], ax); B[3] = Math.max(B[3], az);
  }
}
/** A tint (bytes) as one float: r * 65536 + g * 256 + b. */
export const kitTint = (t) => t[0] * 65536 + t[1] * 256 + t[2];

// ------------------------------------------------------------------ drawing
const VERT_HEAD = /* glsl */`
attribute vec2 aSt; attribute float aMat; attribute vec4 iS; attribute vec3 iA; attribute vec3 iB; attribute vec3 iC;
uniform vec3 uKitEye; uniform float uKitMid;
varying float vMat; varying float vSeed; varying float vFade;`;
const VERT_BODY = /* glsl */`
transformed.x += iS.x * aSt.x; transformed.y += iS.y * aSt.y;
if (transformed.z < 0.0) transformed.z *= iS.z;
vMat = aMat; vSeed = abs(iS.w);
vFade = iS.w < 0.0 ? 1.0 - smoothstep(uKitMid - ${FADE.toFixed(1)}, uKitMid, distance(instanceMatrix[3].xz, uKitEye.xz)) : 1.0;`;
const DITHER = /* glsl */`
if (vFade < 0.999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > vFade) discard;`;

function kitMaterial(map, U) {
  const u = { uKitEye: U.uKitEye, uKitMid: U.uKitMid, uLamp: { value: 0 }, uNight: { value: 0 } };
  const m = new THREE.MeshStandardMaterial({ name: 'building-kit', vertexColors: true, map: map || null });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>${VERT_HEAD}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>${VERT_BODY}`)
      .replace('#include <color_vertex>', `#include <color_vertex>
{ int k = int(aMat + 0.5); vColor.rgb *= k == 0 || k == 2 ? iA : k == 1 ? iC : k == 3 || k == 6 || k == 8 || k == 10 ? iB : vec3(1.0); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uLamp, uNight;\nvarying float vMat; varying float vSeed; varying float vFade;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>${DITHER}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
int kM = int(vMat + 0.5);
if (kM == 7) diffuseColor.rgb = vec3(0.02, 0.025, 0.03);`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = kM == 7 ? 0.05 : kM == 5 ? 0.35 : kM == 3 || kM == 4 ? 0.5 : kM == 6 || kM == 10 ? 0.6 : 0.88;${GBUFFER_CHUNK_TAILS.roughnessmap_fragment}`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = kM == 5 ? 0.8 : kM == 4 ? 0.6 : kM == 3 ? 0.25 : 0.0;${GBUFFER_CHUNK_TAILS.metalnessmap_fragment}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
if (kM == 9) totalEmissiveRadiance += vec3(1.0, 0.82, 0.55) * uLamp;
if (kM == 7) totalEmissiveRadiance += vec3(1.0, 0.74, 0.46) * uNight * 0.6 * step(0.4, fract(vSeed * 7.31));`);
  };
  m.customProgramCacheKey = () => 'building-kit';
  m.userData.u = u;
  return m;
}
function kitDepth(U) {
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  d.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uKitEye: U.uKitEye, uKitMid: U.uKitMid });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>${VERT_HEAD}`).replace('#include <begin_vertex>', `#include <begin_vertex>${VERT_BODY}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFade;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>${DITHER}`);
  };
  d.customProgramCacheKey = () => 'building-kit-depth';
  return d;
}

export class BuildingKit {
  /**
   * @param {{ kit: any, uniforms: any }} o  kit: loadBuildingKit's; uniforms: createFacadeMaterials' shared uniforms
   *   (uKitEye, uKitMid: the facade shaders hide what the kit replaces)
   */
  constructor({ kit, uniforms }) {
    this.kit = kit; this.U = uniforms;
    this.group = new THREE.Group(); this.group.name = 'building-kit';
    this.material = kitMaterial(kit.map, uniforms); this.depth = kitDepth(uniforms);
    this.plans = new Map(); this.meshes = []; // piece index * 2 + (near level ? 1 : 0) -> InstancedMesh
    this.counts = { plans: 0, placements: 0, instances: 0, meshes: 0, triangles: 0 };
    this._cam = new THREE.Vector3(1e9, 0, 0); this._t = 0; this._dirty = true;
    uniforms.uKitMid.value = KIT_MID;
  }

  /**
   * A detail cell's plan (its near level was built; lod: the cell's THREE.LOD, the plan is drawn while its near level
   * is) / gone (its near level was freed).
   */
  add(key, plan, lod = null) { if (plan && plan.n) { this.plans.set(key, { plan, lod, lv: 0 }); this._dirty = true; } }
  remove(key) { if (this.plans.delete(key)) this._dirty = true; }

  _mesh(p, near) {
    const k = p * 2 + (near ? 1 : 0);
    let m = this.meshes[k];
    if (m) return m;
    const name = this.kit.names[p], P = this.kit.pieces[name], g = near ? P.near : P.mid;
    m = new THREE.InstancedMesh(g, this.material, 32);
    m.customDepthMaterial = this.depth;
    m.castShadow = (P.meta.out || 0) >= 0.3 && (near || !P.near); // what stands out from the wall, at its nearest level
    m.receiveShadow = true; m.frustumCulled = false; m.matrixAutoUpdate = false; m.count = 0;
    m.name = `building-kit:${name}${near ? '' : '.mid'}`;
    this._attrs(m, 32);
    this.group.add(m);
    return (this.meshes[k] = m);
  }
  _attrs(m, cap) {
    const g = m.geometry;
    if (cap > m.instanceMatrix.count) { const a = new Float32Array(cap * 16); a.set(m.instanceMatrix.array); m.instanceMatrix = new THREE.InstancedBufferAttribute(a, 16); }
    for (const [k, s] of [['iS', 4], ['iA', 3], ['iB', 3], ['iC', 3]]) {
      const a = g.getAttribute(k), b = new THREE.InstancedBufferAttribute(new Float32Array(cap * s), s);
      if (a) b.array.set(a.array.subarray(0, Math.min(a.array.length, b.array.length)));
      g.setAttribute(k, b);
    }
    m.cap = cap;
  }

  /** Per frame: the pieces in range and their levels (every 0.25 s, 4 m of camera travel or a plan coming or going), the lamps' glow. */
  update(dt, cam, darkness = 0, glow = 0) {
    const u = this.material.userData.u;
    u.uLamp.value = darkness > 0.05 ? darkness * 6 : 0; u.uNight.value = glow;
    for (const e of this.plans.values()) { const lv = e.lod ? e.lod.getCurrentLevel() : 0; if (lv !== e.lv) { e.lv = lv; this._dirty = true; } }
    this._t -= dt;
    if (!this._dirty && this._t > 0 && this._cam.distanceToSquared(cam) < 16) return;
    this._t = 0.25; this._cam.copy(cam); this._dirty = false;
    this.U.uKitEye.value.copy(cam);
    for (const m of this.meshes) if (m) m.count = 0;
    const { pieces, names } = this.kit, n2 = KIT_NEAR * KIT_NEAR, m2 = KIT_MID * KIT_MID;
    let placements = 0;
    for (const { plan, lv } of this.plans.values()) {
      if (lv) continue; // the cell shows its far shells
      const B = plan.box, A = plan.a;
      placements += plan.n;
      if (cam.x < B[0] - KIT_MID || cam.x > B[2] + KIT_MID || cam.z < B[1] - KIT_MID || cam.z > B[3] + KIT_MID) continue;
      for (let i = 0, o = 0; i < plan.n; i++, o += S) {
        const dx = A[o + 11] - cam.x, dz = A[o + 12] - cam.z, d2 = dx * dx + dz * dz;
        if (d2 >= m2) continue;
        this._put(A, o, d2 < n2 && !!pieces[names[A[o]]].near);
      }
    }
    let inst = 0, meshes = 0, tris = 0;
    for (const m of this.meshes) {
      if (!m) continue;
      m.visible = m.count > 0;
      if (!m.count) continue;
      meshes++; inst += m.count; tris += m.count * m.geometry.index.count / 3;
      for (const a of [m.instanceMatrix, ...['iS', 'iA', 'iB', 'iC'].map((k) => m.geometry.getAttribute(k))]) { a.clearUpdateRanges(); a.addUpdateRange(0, m.count * a.itemSize); a.needsUpdate = true; }
    }
    Object.assign(this.counts, { plans: this.plans.size, placements, instances: inst, meshes, triangles: tris });
  }

  _put(A, o, near) {
    const m = this._mesh(A[o], near), i = m.count++;
    if (i >= m.cap) this._attrs(m, m.cap * 2);
    const ox = A[o + 4], oz = A[o + 5], ky = A[o + 9];
    m.instanceMatrix.array.set([oz, 0, -ox, 0, 0, ky, 0, 0, ox, 0, oz, 0, A[o + 1], A[o + 2], A[o + 3], 1], i * 16);
    const g = m.geometry;
    g.getAttribute('iS').array.set([A[o + 6], A[o + 7], A[o + 8], A[o + 10]], i * 4);
    for (const [k, j] of [['iA', 13], ['iB', 14], ['iC', 15]]) {
      const t = A[o + j], a = g.getAttribute(k).array;
      a[i * 3] = Math.floor(t / 65536) / 255; a[i * 3 + 1] = (Math.floor(t / 256) % 256) / 255; a[i * 3 + 2] = (t % 256) / 255; // linear bytes (Buildings.js tintBytes)
    }
  }
}
