// VehicleModel: a car modelled in Blender (tools/blender/, written by tools/blender/export_game.py) as a vehicle type,
// used exactly like the code-built ones: createCarVisual(type) for the player's car, the traffic's far / mid / HD levels,
// makeVehicleGeometry / makeVehicleParts, VEHICLE_SPECS.
//
//   await loadVehicleModel('saloon', { base: import.meta.env.BASE_URL + 'vehicles/' });   // three files, once
//   const visual = createCarVisual('saloon', { color: 0x1f3f7c });                      // as any HD type
//   new MapWorld({ ..., traffic: { count, mix: { saloon: 0.2 } } });                      // in the traffic mix
//
// Files: <base><type>/hero.glb (as modelled), mid.glb (no interior, <= 10k triangles), far.glb (one mesh, <= 1.5k), each
// with the root extras L, W, H, WB, track, wheelR, ohF (the car contract: tools/blender/README.md; metres, +Y up, facing
// -Z, tyres on y = 0, origin mid-wheelbase, wheel nodes Wheel{Front,Rear}{L,R} at the wheel centres).
// Origin: the engine's, the middle of the body's length (as every code-built type and carSpecFor): the file's
// mid-wheelbase origin moves by -(front + L / 2) in z, so the spec { L, W, H, Hc = H, WB, wheelR, track, ohF } puts the
// controller's axles, the traffic's colliders and the wheels in the same place.
// Each glTF material becomes vertex data of the vehicle material (createVehicleMaterial; no textures): its colour,
// roughness, metalness and clear coat; `Paint 1` is the paint (instance colour, the atlas flake); `Headlight*` lamp 1,
// `Brakelight*` lamp 2 (tail + brake), `Signallight*` lamp 3; `License` gets the atlas plate on its UVs; `Livery` (the
// side panels of a van: own UVs) is painted like `Paint 1` for now but keeps its UVs and a mark of its own at every
// level (LIVERY below), the seam for a livery texture picked per car; a transparent material is
// glass (HD: the blended glass group, its opacity as alpha; mid / far: a window is dark opaque glass, a clear lamp cover
// is left out so the lamp shows, a red cover is the tail lamp). Interior: nodes named *interior*. HD wheels: the parts
// under each wheel node in the wheel's frame, `*BrakePad*` as the caliper (steers, does not spin). Reverse lamps (no
// contract material): the inner third of each side's Brakelight parts.
// The files are meshopt-compressed (EXT_meshopt_compression, export_game.py): three's MeshoptDecoder, imported on first use.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { TexBuilder, registerVehicleType } from './Vehicles.js';
import { addTrafficType } from './TrafficSim.js';

const LEVELS = ['hero', 'mid', 'far'];
const WHEEL = /^Wheel(Front|Rear)(L|R)$/;
const KEY = { FrontL: 'FL', FrontR: 'FR', RearL: 'RL', RearR: 'RR' };
// a livery keeps its UVs and its own mark through every level: no atlas tile (-1) with the otherwise unused 31 tiles per
// unit, i.e. aUvT.z = 992 in the HD / mid packing (aUvT.xy its UVs), aLivery = (u, v, 1) in the far level
const LIVERY = 31;
const GLASS_MID = { c: [0.016, 0.019, 0.022], rough: 0.04, metal: 0.35, cc: 1 };

/**
 * Fetch a model car's three files and register it (see registerVehicleModel).
 * @param {string} type  the car's folder name (e.g. 'saloon')
 * @param {{ base: string, traffic?: { amax?: number, pal?: string } }} o  base: the folder of the car folders, with a
 *   trailing slash; traffic: its record in TRAFFIC_TYPES (share 0; a fleet `mix` brings it in)
 */
export async function loadVehicleModel(type, { base, traffic } = { base: '' }) {
  const files = await Promise.all(LEVELS.map(async (l) => {
    const r = await fetch(`${base}${type}/${l}.glb`);
    if (!r.ok) throw new Error(`loadVehicleModel: ${base}${type}/${l}.glb: ${r.status}`);
    return r.arrayBuffer();
  }));
  return registerVehicleModel(type, { hero: files[0], mid: files[1], far: files[2] }, { traffic });
}

/**
 * Parse a model car's files (ArrayBuffers of hero.glb, mid.glb, far.glb) and register it as vehicle type `type`.
 * @param {string} type @param {{ hero: ArrayBuffer, mid: ArrayBuffer, far: ArrayBuffer }} files
 * @param {{ traffic?: { amax?: number, pal?: string } }} [o]
 * @returns {Promise<{ type: string, spec: object, tris: { hero: number, mid: number, far: number } }>}
 */
export async function registerVehicleModel(type, files, { traffic } = {}) {
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const scenes = {};
  for (const l of LEVELS) scenes[l] = (await loader.parseAsync(files[l], '')).scene;
  let root = null;
  scenes.hero.traverse((n) => { if (!root && Number.isFinite(n.userData.WB)) root = n; });
  if (!root) throw new Error(`registerVehicleModel(${type}): no root node with the measured extras (L, W, H, WB, ...)`);
  const X = root.userData, r3 = (v) => Math.round(v * 1000) / 1000;
  const spec = { L: X.L, W: X.W, H: X.H, Hc: X.H, WB: X.WB, wheelR: X.wheelR, track: X.track, ohF: X.ohF };
  const M = new THREE.Matrix4().makeTranslation(0, 0, -r3(-X.WB / 2 - X.ohF + X.L / 2)); // file -> engine frame
  for (const s of Object.values(scenes)) s.updateMatrixWorld(true);
  const tris = {};
  for (const l of LEVELS) { let t = 0; scenes[l].traverse((n) => { if (n.isMesh) t += (n.geometry.index ? n.geometry.index.count : n.geometry.attributes.position.count) / 3; }); tris[l] = t; }
  registerVehicleType(type, spec, (level) => build(level === 'hd' ? scenes.hero : scenes[level], M, level));
  addTrafficType(type, traffic);
  return { type, spec, tris };
}

/** A glTF material as a vertex material (Vehicles.js PartBuilder), or null to leave the part out. */
function vertexMaterial(m, level) {
  const name = m.name || '', c = m.color ? [m.color.r, m.color.g, m.color.b] : [0.5, 0.5, 0.5];
  const s = { c, rough: m.roughness ?? 0.5, metal: m.metalness ?? 0, cc: m.clearcoat || 0 };
  if (/^Paint 1/.test(name)) return { ...s, c: [1, 1, 1], paint: 1, cc: 1, tex: 0, ts: 14 };
  if (/^Livery/.test(name)) return { ...s, c: [1, 1, 1], paint: 1, cc: 1, tex: -1, ts: LIVERY };
  if (/^License/.test(name)) return { ...s, tex: 8, ts: 1 };
  const lamp = /^Headlight/.test(name) ? 1 : /^Brakelight/.test(name) ? 2 : /^Signallight/.test(name) ? 3 : 0;
  if (!(m.transparent || /Glass/.test(name))) return { ...s, lamp };
  const red = c[0] > 4 * c[1] && c[0] > 0.05;
  if (level === 'hd') return { ...s, metal: m.opacity, cc: 1, lamp: lamp || (red ? 2.4 : 0), glassy: true };
  if (/Glass/.test(name)) return GLASS_MID;
  return red ? { ...s, rough: 0.15, metal: 0.1, cc: 1, lamp: 2 } : null;
}

const _m = new THREE.Matrix4(), _w = new THREE.Matrix4(), _v = new THREE.Vector3(), _n = new THREE.Vector3(), _nm = new THREE.Matrix3();

/** A part that keeps the file's UVs (the plate, a livery), v up as modelled: its triangles into B (TexBuilder). */
function withUv(B, g, vm, m) {
  const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, idx = g.index, n = idx ? idx.count : P.count;
  _nm.getNormalMatrix(m);
  const at = (k) => { const a = _v.fromBufferAttribute(P, k).applyMatrix4(m).toArray(); a.uv = [U.getX(k), 1 - U.getY(k), 0]; return a; };
  const nr = (k) => (N ? _n.fromBufferAttribute(N, k).applyMatrix3(_nm).normalize().toArray() : undefined);
  B.uv = (p) => p.uv;
  for (let i = 0; i + 2 < n; i += 3) {
    const a = idx ? idx.getX(i) : i, b = idx ? idx.getX(i + 1) : i + 1, c = idx ? idx.getX(i + 2) : i + 2;
    B.tri(at(a), at(b), at(c), vm, nr(a), nr(b), nr(c));
  }
  B.uv = null;
}

/** The far level's geometry gets aLivery (u, v, 1 on the livery) when the model has one (Vehicles.js LOD 0 layout). */
function withLiveryAttribute(B) {
  const build = B.build.bind(B);
  B.build = (layout) => {
    const g = build(layout), n = B.U.length / 2, a = new Float32Array(n * 3);
    let any = false;
    for (let i = 0; i < n; i++) if (B.X[i * 2] === -1 && B.X[i * 2 + 1] === LIVERY) { a[i * 3] = B.U[i * 2]; a[i * 3 + 1] = B.U[i * 2 + 1]; a[i * 3 + 2] = 1; any = true; }
    if (any) g.setAttribute('aLivery', new THREE.BufferAttribute(a, 3));
    return g;
  };
  return B;
}

/** Fresh builders of one level, in the engine's frame: { B, G, I, wheels, calipers, pivots, reverse } (Vehicles.js hdBuild). */
function build(scene, M, level) {
  const hd = level === 'hd';
  const out = { B: new TexBuilder(), G: new TexBuilder(), I: new TexBuilder(), wheels: null, calipers: null, pivots: null, reverse: null };
  if (hd) { out.wheels = {}; out.calipers = {}; out.pivots = {}; }
  if (level === 'far') withLiveryAttribute(out.B);
  const tail = { [-1]: new THREE.Box3(), 1: new THREE.Box3() };
  scene.traverse((n) => {
    if (!n.isMesh) return;
    const vm = vertexMaterial(n.material, level);
    if (!vm) return;
    let wheel = null, interior = false;
    for (let p = n; p; p = p.parent) { if (!wheel && WHEEL.test(p.name)) wheel = p; if (/interior/i.test(p.name)) interior = true; }
    let B = vm.glassy ? out.G : interior ? out.I : out.B;
    _m.multiplyMatrices(M, n.matrixWorld);
    if (hd && wheel) {
      const k = KEY[WHEEL.exec(wheel.name).slice(1).join('')];
      if (!out.wheels[k]) {
        const p = new THREE.Vector3().setFromMatrixPosition(_w.multiplyMatrices(M, wheel.matrixWorld));
        out.pivots[k] = [p.x, p.y, p.z]; out.wheels[k] = new TexBuilder(); out.calipers[k] = new TexBuilder();
      }
      B = /BrakePad/.test(n.name) ? out.calipers[k] : out.wheels[k];
      _m.multiplyMatrices(_w.copy(wheel.matrixWorld).invert(), n.matrixWorld);
    }
    if (vm.tex != null && vm.tex !== 0 && n.geometry.attributes.uv) withUv(B, n.geometry, vm, _m); else B.geo(n.geometry, vm, _m);
    if (hd && /^Brakelight/.test(n.material.name || '')) { // per side, vertex by vertex (one part may hold both lamps)
      const P = n.geometry.attributes.position;
      for (let i = 0; i < P.count; i++) { _v.fromBufferAttribute(P, i).applyMatrix4(_m); tail[_v.x < 0 ? -1 : 1].expandByPoint(_v); }
    }
  });
  if (hd) out.reverse = [tail[-1], tail[1]].filter((b) => !b.isEmpty()).map((b) => {
    const w = (b.max.x - b.min.x) / 3, [x0, x1] = b.max.x + b.min.x < 0 ? [b.max.x - w, b.max.x] : [b.min.x, b.min.x + w];
    return [x0, b.min.y, x1, b.max.y, b.max.z]; // CarVisual's reverse-lamp box: x0, y0, x1, y1, rear z
  });
  return out;
}
