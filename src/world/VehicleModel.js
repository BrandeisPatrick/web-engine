// VehicleModel: a car modelled in Blender (tools/blender/, written by tools/blender/export_game.py) as a vehicle type,
// used exactly like the code-built ones: createCarVisual(type) for the player's car, the traffic's far / mid / HD levels,
// makeVehicleGeometry / makeVehicleParts, VEHICLE_SPECS.
//
//   await loadVehicleModel('saloon', { base: import.meta.env.BASE_URL + 'vehicles/' });   // three files, once
//   await loadVehicleModel('saloon', { base, hero: false });   // mid and far only (a phone's traffic): 'hd' builds from mid
//                                                              // until a later full load registers the hero level
//   await loadVehicleModel('pickup-crew', { base, player: true }); // also player.glb: the car the player drives
//   const visual = createCarVisual('saloon', { color: 0x1f3f7c });                      // as any HD type
//   new MapWorld({ ..., traffic: { count, mix: { saloon: 0.2 } } });                      // in the traffic mix
//
// Files: <base><type>/hero.glb (as modelled), mid.glb (seats as boxes, <= 16k triangles), far.glb (one mesh, <= 1.5k), and
// for a car that has one player.glb (the car with its fine parts, for the one the player drives: createCarVisual draws
// it once loaded, the traffic never; a phone does not download it), each
// with the root extras L, W, H, WB, track, wheelR, ohF and an optional trackRear (the car contract: tools/blender/README.md; metres, +Y up, facing
// -Z, tyres on y = 0, origin mid-wheelbase, wheel nodes Wheel{Front,Rear}{L,R} at the wheel centres).
// Origin: the engine's, the middle of the body's length (as every code-built type and carSpecFor): the file's
// mid-wheelbase origin moves by -(front + L / 2) in z, so the spec { L, W, H, Hc = H, WB, wheelR, track, ohF } puts the
// controller's axles, the traffic's colliders and the wheels in the same place.
// Each glTF material becomes vertex data of the vehicle material (createVehicleMaterial; no textures): its colour,
// roughness, metalness and clear coat; `Paint 1` is the paint (instance colour, the atlas flake); `Headlight*` lamp 1,
// `Brakelight*` lamp 2 (tail + brake), `Signallight*` lamp 3; `License` gets the atlas plate on its UVs, `Tyre Tread`,
// `Tyre Wall` and `Brake Disc` the atlas tread, sidewall and disc on theirs (TILE below); any other material whose
// extras name a tile (`tile`: the atlas tile, `per`: tiles per metre; Vehicles.js getVehicleAtlas) gets that surface
// box-mapped: grain on plastic, the bed's liner, flutes and prisms on a lamp cover; `Livery` (the
// side panels and rear doors of a van: own UVs) keeps its UVs and a mark of its own at every level (LIVERY below): with
// the root extras `livery: { left: [w, h], right, rear }` the body registers its cells in the livery atlas
// (Liveries.js; the strips its Livery faces cover too) and a van's instance colour picks one; without a livery it is
// painted like `Paint 1`; a transparent material is
// glass (HD: the blended glass group, its opacity as alpha; mid / far: a window is dark opaque glass, a clear lamp cover
// is left out so the lamp shows, a red cover is the tail lamp). Interior: nodes named *interior*. HD wheels: the parts
// under each wheel node in the wheel's frame, `*BrakePad*` as the caliper (steers, does not spin). Reverse lamps: each
// side's `Reverselight*` parts; a model without them: the inner third of each side's Brakelight parts (not of
// `Brakelight High*`, the high stop lamp).
// The files are meshopt-compressed (EXT_meshopt_compression, export_game.py): three's MeshoptDecoder, imported on first use.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { TexBuilder, registerVehicleType } from './Vehicles.js';
import { addTrafficType } from './TrafficSim.js';
import { registerLiveryBody } from './Liveries.js';

const LEVELS = ['hero', 'mid', 'far', 'player'];
const WHEEL = /^Wheel(Front|Rear)(L|R)$/;
const KEY = { FrontL: 'FL', FrontR: 'FR', RearL: 'RL', RearR: 'RR' };
// a livery keeps its UVs and its own mark through every level: no atlas tile (-1) with the otherwise unused 31 tiles per
// unit, i.e. aUvT.z = 992 in the HD / mid packing (aUvT.xy its UVs), aLivery = (u, v, 1) in the far level
const LIVERY = 31;
const GLASS_MID = { c: [0.016, 0.019, 0.022], rough: 0.04, metal: 0.35, cc: 1 };
// materials whose own UVs address a tile of the vehicle atlas, laid out as the code-built wheel's (Vehicles.js wheelHD)
const TILE = { 'Tyre Tread': 1, 'Tyre Wall': 2, 'Brake Disc': 3 };

let registered = Promise.resolve(); // registrations in call order: the traffic types and livery cells are the same every load
/**
 * Fetch a model car's three files and register it (see registerVehicleModel). Fetches run in parallel; the cars are
 * registered in the order of the calls, not of the downloads (the traffic's type order and with it which car each
 * vehicle is would otherwise change from load to load).
 * @param {string} type  the car's folder name (e.g. 'saloon')
 * @param {{ base: string, traffic?: { amax?: number, pal?: string }, hero?: boolean, player?: boolean }} o  base: the
 *   folder of the car folders, with a trailing slash; traffic: its record in TRAFFIC_TYPES (share 0; a fleet `mix`
 *   brings it in); hero: false leaves hero.glb out (the mid level stands in for 'hd'); player: true also loads
 *   player.glb (a car that has one: the level createCarVisual draws)
 */
export function loadVehicleModel(type, { base, traffic, hero = true, player = false } = { base: '' }) {
  const files = Promise.all(LEVELS.map(async (l) => {
    if (l === 'hero' ? !hero : l === 'player' && !player) return null;
    const r = await fetch(`${base}${type}/${l}.glb`);
    if (!r.ok) throw new Error(`loadVehicleModel: ${base}${type}/${l}.glb: ${r.status}`);
    return r.arrayBuffer();
  }));
  const done = registered.then(() => files).then((f) => registerVehicleModel(type, { hero: f[0], mid: f[1], far: f[2], player: f[3] }, { traffic }));
  registered = done.catch(() => {});
  return done;
}

/**
 * Parse a model car's files (ArrayBuffers of hero.glb, mid.glb, far.glb and, for the driven car, player.glb) and
 * register it as vehicle type `type`; without hero the mid level is the 'hd' one too, without player the 'hd' level
 * is the 'player' one.
 * @param {string} type @param {{ hero: ArrayBuffer | null, mid: ArrayBuffer, far: ArrayBuffer, player?: ArrayBuffer | null }} files
 * @param {{ traffic?: { amax?: number, pal?: string } }} [o]
 * @returns {Promise<{ type: string, spec: object, tris: { hero: number, mid: number, far: number, player: number } }>}
 */
export async function registerVehicleModel(type, files, { traffic } = {}) {
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const scenes = {};
  for (const l of LEVELS) if (files[l]) scenes[l] = (await loader.parseAsync(files[l], '')).scene;
  const hero = scenes.hero || scenes.mid;
  let root = null;
  hero.traverse((n) => { if (!root && Number.isFinite(n.userData.WB)) root = n; });
  if (!root) throw new Error(`registerVehicleModel(${type}): no root node with the measured extras (L, W, H, WB, ...)`);
  const X = root.userData, r3 = (v) => Math.round(v * 1000) / 1000;
  const spec = { L: X.L, W: X.W, H: X.H, Hc: X.H, WB: X.WB, wheelR: X.wheelR, track: X.track, ohF: X.ohF, ...(X.trackRear && { trackRear: X.trackRear }) };
  const M = new THREE.Matrix4().makeTranslation(0, 0, -r3(-X.WB / 2 - X.ohF + X.L / 2)); // file -> engine frame
  for (const s of Object.values(scenes)) s.updateMatrixWorld(true);
  const tris = {};
  for (const l of LEVELS) { let t = 0; if (scenes[l]) scenes[l].traverse((n) => { if (n.isMesh) t += (n.geometry.index ? n.geometry.index.count : n.geometry.attributes.position.count) / 3; }); tris[l] = t; }
  registerVehicleType(type, spec, (level) => (level === 'hd' || level === 'player' ? build((level === 'player' && scenes.player) || hero, M, 'hd') : build(scenes[level], M, level)));
  if (X.livery) registerLiveryBody(type, X.livery, liveryStrips(hero));
  addTrafficType(type, traffic);
  return { type, spec, tris };
}

/** A glTF material as a vertex material (Vehicles.js PartBuilder; uv: its part keeps the file's UVs), or null to leave the part out. */
function vertexMaterial(m, level) {
  const name = m.name || '', c = m.color ? [m.color.r, m.color.g, m.color.b] : [0.5, 0.5, 0.5];
  const s = { c, rough: m.roughness ?? 0.5, metal: m.metalness ?? 0, cc: m.clearcoat || 0 };
  if (Number.isFinite(m.userData.tile)) { s.tex = m.userData.tile; s.ts = m.userData.per || 1; } // its surface from the atlas
  if (/^Paint 1/.test(name)) return { ...s, c: [1, 1, 1], paint: 1, cc: 1, tex: 0, ts: 14 };
  if (/^Livery/.test(name)) return { ...s, c: [1, 1, 1], paint: 1, cc: 1, tex: -1, ts: LIVERY, uv: true };
  if (/^License/.test(name)) return { ...s, tex: 8, ts: 1, uv: true };
  const lamp = /^Headlight/.test(name) ? 1 : /^Brakelight/.test(name) ? 2 : /^Signallight/.test(name) ? 3 : 0;
  if (!(m.transparent || /Glass/.test(name))) return TILE[name] ? { ...s, tex: TILE[name], ts: 1, uv: true } : { ...s, lamp };
  const red = c[0] > 4 * c[1] && c[0] > 0.05;
  if (level === 'hd') return { ...s, metal: m.opacity, cc: 1, lamp: lamp || (red ? 2.4 : 0), glassy: true };
  if (/Glass/.test(name)) return GLASS_MID;
  return red ? { ...s, rough: 0.15, metal: 0.1, cc: 1, lamp: 2 } : null;
}

const BANDS = ['rear', 'right', 'left']; // the Livery UV contract's bands, v (up) 0..1/3, 1/3..2/3, 2/3..1
/**
 * Per band, the v ranges (band-local, tallest first) the Livery faces cover across at least 85 % of the width: the
 * whole band on a cargo van, the parts below and above the windows on the shuttle (where Liveries.js puts the text).
 */
function liveryStrips(scene) {
  const NU = 48, NV = 30, cov = BANDS.map(() => new Uint8Array(NU * NV));
  scene.traverse((n) => {
    if (!n.isMesh || !/^Livery/.test(n.material.name || '') || !n.geometry.attributes.uv) return;
    const U = n.geometry.attributes.uv, idx = n.geometry.index, cnt = idx ? idx.count : U.count;
    for (let i = 0; i + 2 < cnt; i += 3) {
      const q = [0, 1, 2].map((k) => { const j = idx ? idx.getX(i + k) : i + k; return [U.getX(j), 1 - U.getY(j)]; });
      const b = Math.min(2, Math.floor((q[0][1] + q[1][1] + q[2][1])));
      const P = q.map(([u, v]) => [u * NU, (v * 3 - b) * NV]);
      const e = (a, c, x, y) => (c[0] - a[0]) * (y - a[1]) - (c[1] - a[1]) * (x - a[0]);
      for (let y = Math.max(0, Math.floor(Math.min(P[0][1], P[1][1], P[2][1]))); y < Math.min(NV, Math.max(P[0][1], P[1][1], P[2][1])); y++) {
        for (let x = Math.max(0, Math.floor(Math.min(P[0][0], P[1][0], P[2][0]))); x < Math.min(NU, Math.max(P[0][0], P[1][0], P[2][0])); x++) {
          const d0 = e(P[0], P[1], x + 0.5, y + 0.5), d1 = e(P[1], P[2], x + 0.5, y + 0.5), d2 = e(P[2], P[0], x + 0.5, y + 0.5);
          if ((d0 >= 0 && d1 >= 0 && d2 >= 0) || (d0 <= 0 && d1 <= 0 && d2 <= 0)) cov[b][y * NU + x] = 1;
        }
      }
    }
  });
  const out = {};
  BANDS.forEach((side, b) => {
    const runs = []; let start = -1;
    for (let y = 0; y <= NV; y++) {
      let c = 0; if (y < NV) for (let x = 0; x < NU; x++) c += cov[b][y * NU + x];
      if (y < NV && c >= 0.85 * NU) { if (start < 0) start = y; } else if (start >= 0) { runs.push([start / NV, y / NV]); start = -1; }
    }
    out[side] = runs.sort((p, q) => q[1] - q[0] - (p[1] - p[0]));
  });
  return out;
}

const _m = new THREE.Matrix4(), _w = new THREE.Matrix4(), _v = new THREE.Vector3(), _n = new THREE.Vector3(), _nm = new THREE.Matrix3();

/** A part that keeps the file's UVs (the plate, a livery), v up as modelled: its triangles into B (TexBuilder). */
function withUv(B, g, vm, m) {
  const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, idx = g.index, n = idx ? idx.count : P.count;
  _nm.getNormalMatrix(m);
  const at = (k) => { const a = _v.fromBufferAttribute(P, k).applyMatrix4(m).toArray(); a.uv = [U.getX(k), 1 - U.getY(k), 0]; return a; };
  const nr = (k) => (N ? _n.fromBufferAttribute(N, k).applyMatrix3(_nm).normalize().toArray() : undefined);
  B.uv = (p) => p.uv;
  const V = [], W = [], vert = (k) => V[k] || (V[k] = at(k)), norm = N ? (k) => W[k] || (W[k] = nr(k)) : () => undefined; // (each vertex moved once)
  for (let i = 0; i + 2 < n; i += 3) {
    const a = idx ? idx.getX(i) : i, b = idx ? idx.getX(i + 1) : i + 1, c = idx ? idx.getX(i + 2) : i + 2;
    B.tri(vert(a), vert(b), vert(c), vm, norm(a), norm(b), norm(c));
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
  const tail = { [-1]: new THREE.Box3(), 1: new THREE.Box3() }, rev = { [-1]: new THREE.Box3(), 1: new THREE.Box3() };
  scene.traverse((n) => {
    if (!n.isMesh) return;
    const vm = vertexMaterial(n.material, level);
    if (!vm) return;
    let wheel = null, interior = false, pad = false; // (a part of several materials is a group of that name over its meshes)
    for (let p = n; p; p = p.parent) { if (!wheel && WHEEL.test(p.name)) wheel = p; if (/interior/i.test(p.name)) interior = true; if (/BrakePad/.test(p.name)) pad = true; }
    let B = vm.glassy ? out.G : interior ? out.I : out.B;
    _m.multiplyMatrices(M, n.matrixWorld);
    if (hd && wheel) {
      const k = KEY[WHEEL.exec(wheel.name).slice(1).join('')];
      if (!out.wheels[k]) {
        const p = new THREE.Vector3().setFromMatrixPosition(_w.multiplyMatrices(M, wheel.matrixWorld));
        out.pivots[k] = [p.x, p.y, p.z]; out.wheels[k] = new TexBuilder(); out.calipers[k] = new TexBuilder();
      }
      B = pad ? out.calipers[k] : out.wheels[k];
      _m.multiplyMatrices(_w.copy(wheel.matrixWorld).invert(), n.matrixWorld);
    }
    if (vm.uv && n.geometry.attributes.uv) withUv(B, n.geometry, vm, _m); else B.geo(n.geometry, vm, _m);
    const side = hd && /^(Brakelight(?! High)|Reverselight)/.exec(n.material.name || '');
    if (side) { // per side, vertex by vertex (one part may hold both lamps)
      const P = n.geometry.attributes.position, box = side[1] === 'Reverselight' ? rev : tail;
      for (let i = 0; i < P.count; i++) { _v.fromBufferAttribute(P, i).applyMatrix4(_m); box[_v.x < 0 ? -1 : 1].expandByPoint(_v); }
    }
  });
  const own = !rev[-1].isEmpty() || !rev[1].isEmpty(); // CarVisual's reverse-lamp boxes: x0, y0, x1, y1, rear z
  if (hd) out.reverse = (own ? [rev[-1], rev[1]] : [tail[-1], tail[1]]).filter((b) => !b.isEmpty()).map((b) => {
    const w = (b.max.x - b.min.x) / 3, [x0, x1] = own ? [b.min.x, b.max.x] : b.max.x + b.min.x < 0 ? [b.max.x - w, b.max.x] : [b.min.x, b.min.x + w];
    return [x0, b.min.y, x1, b.max.y, b.max.z];
  });
  return out;
}
