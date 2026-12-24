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
// or parking building, and in every bay between a ground floor of its own: a rusticated stone or brick base with barred
// windows, a lobby's glass, planters, loft windows, service bays, side doors: KIT_MIX.base), the window unit of its style in each opening above (kitWindow) with shutters, an air
// conditioner or a flower box here and there, the shop fronts' sign band (its frame: the engine's sign face stays in
// it), awning, blade sign and lamps where storefront() draws them (same spans, same colours), the cornice, string
// courses, coping and water table along every wall whose corners turn square or run straight (kitRun, by the metre,
// a corner piece on each square convex corner), fire escapes, balconies and bay windows. Which design of a window, a
// shop front, a cornice, a crest or a balcony a building wears: KitMix.js (weights by wall and age, a city's own in
// style.kitMix); where the ones that stand out from the wall go (crests, projecting bays, pilasters, galleries, what
// stands on the sidewalk): KitDress.js.
// BuildingKit draws the plans of the cells whose near level is shown: one mesh per piece and level (all made at the
// start, so engine.warmUp() uploads them and links their programs), a placement's numbers read from a sheet every plan
// near the camera is sent to once (render/InstanceSheet.js), each pass drawing the list of those it needs: the groups of
// neighbours on a wall (kitGroups) in its frustum and, for the view, not hidden behind the buildings (the world's
// OcclusionCuller); a shadow pass only what casts. The levels go by the horizontal distance to each piece's anchor (KIT_LEVELS: the near
// level, then the mid level without what is thinner than 1.5 px there; beyond KIT_FAR nothing) from a camera point,
// uKitEye, moved every 0.25 s or 4 m of travel. What a piece replaces stays in the engine's near level and takes over beyond
// KIT_FAR: the facade shaders hide it within KIT_FAR of the same camera point (uKitEye, uKitMid, createFacadeMaterials'
// shared uniforms; 0 = no kit): a window unit's reveals, sill and lintel (its pane, the engine's glass with the room
// behind it, stays: the kit's window glass is left out), a shop bay's whole unit, and the near level's relief vertices
// that carry their piece's anchor (RelBuf.kh): the shop's old sign frame, awning and blade sign, the massing entrance,
// the runs (each wall's by its midpoint), fire escapes, balconies, bay windows, roof boxes. The pieces with nothing behind
// them (lamps, the window add-ons, a blank bay) fade out by dither over the last FADE metres.
//
// The kit frame (README "Frames"): X = up x n, Y up, Z = n (the wall's outward normal), so a placement is a rotation
// about Y; the stretch rule runs in the vertex shader on per-vertex band weights (aSt) and per-instance size changes
// (iS: dW, dH, the reveal scale behind z = 0, the seed). A piece with `mirror` also loads mirrored ('<name>~m').
// One material: the file's plain material colours as vertex colours tinted per instance, the texture sheet
// (loadBuildingKit: colour as a neutral multiplier with the wear, normal, arm absolute; mipmapped, anisotropy 4) on all
// but glass, lamps and sign faces, (stone and concrete take the
// building's trim colour, brick trim is the wall's own brick, red, dark or painted; paint, aluminium, timber, canvas and sign faces are the piece's own colour,
// canvas striped with tint C every 0.42 m), the sheet
// as its map once the file carries one; Glass a dark reflective pane, a ground-floor bay's with a shop behind it (ShopWindows.js), some of the others with a lit room after dark (ROOM), Emissive the lamps.
// With the facades' micro uniforms (MapWorld `micro`, render/MicroDetail.js): grain and timber's wood near the camera.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FACADE } from './FacadeTextures.js';
import { KIT_MIX, SHOP, mixList, kitOrder } from './KitMix.js';
import { GLSL_SHOPS, SHOP_ATLAS, SHOP_KINDS } from './ShopWindows.js';
import { clamp } from './geom.js';
import { releaseArray } from '../core/arrays.js';
import { GBUFFER_CHUNK_TAILS } from '../render/GBuffer.js';
import { markCompressible } from '../render/TextureCompress.js';
import { LevelClock } from '../render/LODGroup.js';
import { applyPatches } from '../render/MaterialPatches.js';
import { microDetail } from '../render/MicroDetail.js';
import { InstanceSheet, InstanceList, GLSL_SHEET } from '../render/InstanceSheet.js';
import { viewPlanes, boxInPlanes, eightsOf, Pose } from '../render/Culling.js';

/**
 * Level distances (m, horizontal from the camera): the near level within the first, then the mid level with the parts
 * thinner than 1.5 px at the level's far end left out (a 4 cm bar at 35 m, 10 cm at 90 m: KIT_PX metres a metre of
 * distance at the bench's 60 degrees and 1473 px), nothing past the last (KIT_FAR), where the engine's own takes over.
 */
export const KIT_LEVELS = [35, 50, 70, 100, 140, 200, 300], KIT_FAR = KIT_LEVELS[KIT_LEVELS.length - 1];
/** Bytes a frame of plans the camera comes near (KIT_AHEAD) that go to the GPU before they are in range (a warm frame, dt 0: all). */
export const KIT_UPLOAD = 1 << 18;
/**
 * From here (a ring's near edge) a piece draws its far level (a cornice module 6 triangles, not mid's 74), and a window
 * unit or frontage bay without one nothing: the engine's unit takes over (the facade shaders' uKitUnit). For a unit the
 * distance is foreshortened, d / cos(the angle between its wall's normal and the way to the camera): a wall seen
 * nearly edge-on puts the unit's jambs and reveals under a pixel and its pane in slits that flashed under TAA's
 * jitter, where the engine's unit draws the reveal as its share of the pixel (Buildings.js KIT_HIDE, the same rule).
 */
const KIT_FAR_FROM = 50;
const KIT_PX = 1.17e-3, FADE = 15;
const MATS = ['Stone', 'BrickTrim', 'Concrete', 'PaintedMetal', 'DarkMetal', 'Aluminium', 'Timber', 'Glass', 'Canvas', 'Emissive', 'SignFace', 'Planting', 'Citrus', 'Fruit']; // Planting: a flower box's Canvas too, untinted; Citrus, Fruit: a grocer's crates
const PANE = /^(win-|atl-loft-window)/; // window units: the engine's pane stays, the kit's glass is left out
const DEEP = -0.4; // a bay piece whose opening stays this shallow does too (the engine's shop glass, its room behind)
const FACE = /^sign-fascia$/; // the sign band's face is the engine's (its colour and pattern): the kit draws the frame

// ------------------------------------------------------------------ loading
/** Fetch and parse the kit (building-kit.glb in the folder). @param {string} base folder URL with a trailing slash */
export async function loadBuildingKit(base) {
  const r = await fetch(`${base}building-kit.glb`);
  if (!r.ok) throw new Error(`loadBuildingKit: ${base}building-kit.glb: ${r.status}`);
  const L = new THREE.TextureLoader();
  const [kit, shops, ...sheet] = await Promise.all([r.arrayBuffer().then(parseBuildingKit), ...['shops.webp', 'sheet_diff.jpg', 'sheet_nor.jpg', 'sheet_arm.jpg'].map((f) => L.loadAsync(`${base}${f}`))]);
  for (const t of sheet) { t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; markCompressible(t, 'rgb'); } // mipmapped, as the roadside kit's sheet
  sheet[0].colorSpace = THREE.SRGBColorSpace;
  kit.sheet = { map: sheet[0], normalMap: sheet[1], arm: sheet[2] };
  shops.flipY = false; shops.colorSpace = THREE.SRGBColorSpace; shops.anisotropy = 4;
  kit.shops = markCompressible(shops, 'rgba'); // what shows behind shop glass (ShopWindows.js): this kit's and the facades' (createFacadeMaterials o.shops)
  return kit;
}

/**
 * The kit's pieces: { pieces: { [name]: { meta, near, mid, far, pane, signFace, levels } } (geometries or null; near null
 * where the file's near node is mid's mesh; pane: its glass left out, the engine's pane behind it: window units and the
 * bays whose opening is shallow; signFace: where its sign face is, [x0, y0, z0, x1, y1, z1] in the piece's nominal
 * frame (the box of its SignFace parts; null without one), for what draws on it (world/Signs.js); levels: the geometry drawn in each of KIT_LEVELS' rings, the same object where a ring leaves
 * nothing more out, null where nothing is left), names, index (name -> number), map (the sheet, once the file has one) }.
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
    const P = (pieces[name] ||= { meta: node.userData, near: null, mid: null, far: null, pane: false, signFace: null });
    if (lv === 'mid') P.pane = PANE.test(name) || (!!node.userData.opening && z0 > DEEP);
    if (lv === 'near' || !P.signFace) for (const m of src) if (m.material.name === 'SignFace') P.signFace = signBox(m, lv === 'near' ? P.signFace : null);
    P.face = FACE.test(name);
    P[lv] = src;
  }
  for (const P of Object.values(pieces)) for (const lv of ['near', 'mid', 'far']) if (P[lv]) P[lv] = levelGeometry(P[lv], P.meta, P.pane, P.face);
  for (const P of Object.values(pieces)) if (P.near && P.mid && same(P.near, P.mid)) P.near = null;
  // how far a window unit's surround reaches past its opening: a hood, a sill, a panel (kitWinFits keeps neighbours clear)
  for (const P of Object.values(pieces)) if (P.meta.reveal && P.meta.W) { const b = (P.near || P.mid).boundingBox; P.over = { x: Math.max(0, -b.min.x, b.max.x - P.meta.W), top: Math.max(0, b.max.y - P.meta.H), bot: Math.max(0, -b.min.y) }; }
  for (const [name, P] of Object.entries(pieces)) if (P.meta.mirror || name === 'fe-stair') pieces[`${name}~m`] = { meta: P.meta, near: mirror(P.near, P.meta), mid: mirror(P.mid, P.meta), far: mirror(P.far, P.meta), pane: P.pane };
  for (const P of Object.values(pieces)) {
    P.levels = [P.meta.family === 'roof' ? P.mid || P.near : P.near || P.mid]; // roof plant: seen from the street below, never from within reach
    const unit = P.unit = !!(P.meta.reveal || P.meta.opening); // what the engine's window unit stands in for (flags 4, 8)
    for (let l = 1; l < KIT_LEVELS.length; l++) P.levels.push(KIT_LEVELS[l - 1] >= KIT_FAR_FROM && (P.far || unit) ? P.far : P.mid && withoutThin(P.mid, KIT_LEVELS[l] * KIT_PX, P.levels[l - 1]));
  }
  const names = Object.keys(pieces);
  return { pieces, names, index: Object.fromEntries(names.map((n, i) => [n, i])), sheet: null, shops: null }; // sheet, shops: loadBuildingKit's (colour, normal, arm; the shop windows' picture)
}

/** The box [x0, y0, z0, x1, y1, z1] (the piece's nominal frame) of a SignFace mesh, grown by `b`'s. */
function signBox(m, b) {
  const q = m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld), [a, c] = [q.min.toArray(), q.max.toArray()];
  return b ? [...a.map((v, i) => Math.min(v, b[i])), ...c.map((v, i) => Math.max(v, b[i + 3]))] : [...a, ...c];
}
const weight = (v, s, L) => (Array.isArray(s) && L - s[0] - s[1] > 1e-3 ? clamp((v - s[0]) / (L - s[0] - s[1]), 0, 1) : 0);
/** A level's meshes as one geometry: position, normal, uv, color (the material's), aMat (its index in MATS), aSt (stretch weights). */
function levelGeometry(src, meta, pane, face) {
  const parts = [];
  for (const m of src) {
    let k = MATS.indexOf(m.material.name);
    if (k === 8 && meta.name === 'flower-box') k = 11;
    if ((pane && k === 7) || (face && k === 10)) continue;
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
    if (k === 7 && meta.kind === 'bay' && meta.opening) for (let i = 0; i < n; i++) g.attributes.uv.setXY(i, meta.W, meta.H); // a ground-floor bay's glass: the piece's size, for the shop behind it (glass takes no sheet)
    parts.push(g);
  }
  if (!parts.length) return null;
  const g = mergeGeometries(parts), p = g.attributes.position, st = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { st[i * 2] = weight(p.getX(i), meta.sx, meta.W); st[i * 2 + 1] = weight(p.getY(i), meta.sy, meta.H); }
  g.setAttribute('aSt', new THREE.BufferAttribute(st, 2));
  g.computeBoundingBox();
  return g;
}
/**
 * g without its parts (pieces joined by shared corners) whose middle extent is under th metres; prev (the ring before's
 * geometry) where that leaves the same triangles, null where it leaves none.
 */
function withoutThin(g, th, prev) {
  const I = g.index.array, p = g.attributes.position.array, n = p.length / 3, par = new Int32Array(n).map((_, i) => i);
  const f = (x) => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; };
  const at = new Map();
  for (let i = 0; i < n; i++) { const k = `${p[i * 3].toFixed(4)},${p[i * 3 + 1].toFixed(4)},${p[i * 3 + 2].toFixed(4)}`; if (at.has(k)) par[f(i)] = f(at.get(k)); else at.set(k, i); }
  for (let t = 0; t < I.length; t += 3) { par[f(I[t + 1])] = f(I[t]); par[f(I[t + 2])] = f(I[t]); }
  const box = new Map();
  for (let i = 0; i < n; i++) {
    const r = f(i); let b = box.get(r);
    if (!b) box.set(r, (b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]));
    for (let j = 0; j < 3; j++) { b[j] = Math.min(b[j], p[i * 3 + j]); b[j + 3] = Math.max(b[j + 3], p[i * 3 + j]); }
  }
  const thin = new Set();
  for (const [r, b] of box) if ([b[3] - b[0], b[4] - b[1], b[5] - b[2]].sort((x, y) => x - y)[1] < th) thin.add(r);
  const keep = [];
  for (let t = 0; t < I.length; t += 3) if (!thin.has(f(I[t]))) keep.push(I[t], I[t + 1], I[t + 2]);
  if (!keep.length) return null;
  if (prev && keep.length === prev.index.count) return prev;
  if (keep.length === I.length) return g;
  const o = g.clone(); o.setIndex(keep);
  return o;
}
function same(a, b) {
  const p = a.attributes.position.array, q = b.attributes.position.array;
  return p.length === q.length && p.every((v, i) => v === q[i]);
}
/** x -> W - x (the door on the other side): normals and the stretch weight turned, the winding reversed. */
function mirror(g, meta) {
  if (!g) return null;
  const m = g.clone(), A = m.attributes.aMat, p = m.attributes.position, n = m.attributes.normal, s = m.attributes.aSt, I = m.index.array;
  for (let i = 0; i < p.count; i++) {
    p.setX(i, meta.W - p.getX(i)); n.setX(i, -n.getX(i)); s.setX(i, 1 - s.getX(i));
    if (A.getX(i) === 7) m.attributes.uv.setX(i, -m.attributes.uv.getX(i)); // glass: its door on the other side
  }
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
 * Whether a window unit fills an opening w x h (one, or modules side by side) with its surround clear of the next
 * window's: gapX, gapY the wall between two openings beside and above one another (a surround needs a single unit).
 */
export function kitWinFits(P, w, h, gapX = Infinity, gapY = Infinity) {
  if (!P) return false;
  const m = P.meta, n = kitModules(m, w), mw = w / n, o = P.over || { x: 0, top: 0, bot: 0 };
  return mw >= 0.9 * m.Wr[0] && h >= 0.9 * m.Hr[0] && h <= 1.15 * m.Hr[1] && (n === 1 || o.x < 0.09) && 2 * o.x <= gapX + 0.02 && o.top + o.bot <= gapY - 0.02;
}
/** How many of a window unit stand side by side in an opening w wide. */
export const kitModules = (m, w) => (m.kind === 'run' ? Math.max(1, Math.round(w / m.W)) : Math.ceil(w / (m.Wr[1] * 1.05)));
/**
 * The frontage pieces to try, in order, for a ground-floor bay (h: the bay's hash 0..1). A shop's bay (use 'shop') by its
 * tenant (o.shop: its family in SHOP; o.trade: 'closed', 'cafe', 'grocer' or none; o.entry: the bay with its door); the
 * building's entrance bay (door) by KIT_MIX.door for the use and age (o.age: 'tall', 'old', 'new'; o.city: the style's
 * kitMix); any other bay the building's own ground floor (o.foot, KIT_MIX.base) or a second way in (o.side). [] keeps
 * the bay's windows.
 */
export function kitFrontage(use, door, h, o = {}) {
  if (use === 'shop' && !o.alley) {
    const F = SHOP[o.shop] || SHOP.aluminium, last = ['display-bay'];
    if (o.trade === 'closed') return ['roller-shutter', ...last];
    if (o.entry) return [F.turn && h < 0.5 ? `${F.door}~m` : F.door, F.bay, ...last];
    if (o.trade === 'cafe') return [h < 0.5 ? 'shop-cafe' : 'restaurant-bay', F.bay, ...last];
    if (o.trade === 'grocer') return ['shop-grocer', F.bay, ...last];
    return [h < 0.04 ? 'service-door' : h < 0.09 ? 'restaurant-bay' : F.bay, F.bay, ...last];
  }
  const spare = ['double-door-canopy', 'single-door-canopy', 'shop-bay-door'];
  if (door) return use === 'industrial' ? ['loading-dock', 'garage-door'] : use === 'garage' ? ['garage-door'] : [...kitOrder(mixList(KIT_MIX.door[use], o.age || 'new'), h, o.city), ...spare];
  const base = o.foot ? [o.foot] : []; // the building's own ground floor (KIT_MIX.base), broken by a service bay here and there
  if (o.alley) return door ? [] : h < 0.14 ? ['service-door'] : h < 0.24 ? ['base-service'] : []; // a side wall down an alley: its back doors and its plant
  if (o.side) return ['side-door', 'service-door', ...base];
  if (use === 'industrial') return [...(h < 0.3 ? ['garage-door'] : h < 0.48 ? ['win-industrial-door'] : h < 0.6 ? ['base-service'] : []), ...base];
  if (base.length) return h < 0.06 ? ['base-service', ...base] : base;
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
const [EMPTY, CAFE, GROCER] = ['empty', 'cafe', 'grocer'].map((k) => SHOP_KINDS.indexOf(k));
const S = 18; // floats a placement: piece, x, y, z, ox, oz, dW, dH, z scale behind the face, y scale, seed (< 0 fades; its whole part: a glazed bay's shop, ShopWindows.js shopCode), anchor x, z, tints A B C, x scale, z scale
/** A detail cell's placements (Buildings.js writes it; BuildingKit draws it), and colliders for what stands out on the sidewalk. */
export class KitPlan {
  // shops: the shop bays, in pairs: the placement, its window unit's number in the near level's windows; wins: those
  // windows' iInfo attribute, once they are built (Buildings.js), for BuildingKit.nameShop
  constructor() { this.shops = []; this.wins = null; this.a = new Float32Array(S * 256); this.n = 0; this.box = [Infinity, Infinity, -Infinity, -Infinity]; this.boxes = []; }
  put(p, x, y, z, ox, oz, dW, dH, zs, ky, seed, ax, az, tA, tB, tC, kx = 1, kz = 1) {
    if ((this.n + 1) * S > this.a.length) { const b = new Float32Array(this.a.length * 2); b.set(this.a); releaseArray(this.a); this.a = b; }
    this.a.set([p, x, y, z, ox, oz, dW, dH, zs, ky, seed, ax, az, tA, tB, tC, kx, kz], this.n++ * S);
    const B = this.box; B[0] = Math.min(B[0], ax); B[1] = Math.min(B[1], az); B[2] = Math.max(B[2], ax); B[3] = Math.max(B[3], az);
  }
}
/** A tint (bytes) as one float: r * 65536 + g * 256 + b. */
export const kitTint = (t) => t[0] * 65536 + t[1] * 256 + t[2];

// ------------------------------------------------------------------ drawing
const VERT_HEAD = /* glsl */`
attribute vec2 aSt; attribute float aMat; attribute vec4 iS; attribute vec3 iA; attribute vec3 iB; attribute vec3 iC;
uniform vec3 uKitEye; uniform float uKitMid;
varying float vMat; varying float vSeed; varying float vFade; varying vec3 vStripe; varying float vKx;
#ifdef KIT_SHOPS
flat varying vec4 vShop; varying vec3 vShopAt; varying vec3 vShopRay; // glass: the shop's code (y 0, no shop: a hash), the piece's size and where its door's middle is; where on the piece, and the view ray there, in its frame
#endif`;
const VERT_BODY = /* glsl */`
transformed.x += iS.x * aSt.x; transformed.y += iS.y * aSt.y;
if (transformed.z < 0.0) transformed.z *= iS.z;
vMat = aMat; vSeed = fract(abs(iS.w)); vStripe = iC; vKx = transformed.x;
vFade = iS.w < 0.0 ? 1.0 - smoothstep(uKitMid - ${FADE.toFixed(1)}, uKitMid, distance(instanceMatrix[3].xz, uKitEye.xz)) : 1.0;`;
const VERT_SHOP = /* glsl */`
#ifdef KIT_SHOPS
vShop = vec4(0.0); vShopAt = vec3(0.0); vShopRay = vec3(0.0);
if (aMat > 6.5 && aMat < 7.5) {
  mat4 sm = modelMatrix * instanceMatrix;
  vec3 sr = (sm * vec4(transformed, 1.0)).xyz - cameraPosition;
  vShopAt = transformed; vShopRay = vec3(dot(sr, normalize(sm[0].xyz)), sr.y, -dot(sr, normalize(sm[2].xyz)));
  if (abs(uv.x) > 1.0 && mod(floor(abs(iS.w)), 16.0) < 14.5) {
    vShop = vec4(iS.w < 0.0 ? 12.0 : floor(iS.w), abs(uv) + iS.xy, ${SHOP_ATLAS.door}); if (uv.x < 0.0) vShop.w = vShop.y - vShop.w;
  } else vShop.x = fract(sin(dot(floor(instanceMatrix[3].xyz * 4.0), vec3(12.99, 78.23, 37.72))) * 43758.5); // other glass: a room of its own (ROOM), by this hash
}
#endif`;
export const KIT_STRIDE = S;
const DITHER = /* glsl */`
if (vFade < 0.999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > vFade) discard;`;

// The room behind the kit's glass over the shops (a bay window, a French door) after dark: a floor, a ceiling and a back
// wall 2.4 m in, about as light as the engine's own rooms. d: the look into it, x right, y up, z in (vShopRay).
const ROOM = /* glsl */`
vec3 kitRoom(vec2 p, vec3 d) {
  float tz = 2.4 / max(d.z, 0.02 * length(d)), ty = d.y < 0.0 ? p.y / max(-d.y, 1e-3) : (3.0 - p.y) / max(d.y, 1e-3);
  if (ty < tz) return (d.y < 0.0 ? vec3(0.2, 0.15, 0.11) : vec3(0.7, 0.68, 0.62)) * (1.0 - 0.35 * ty / tz);
  return vec3(0.46, 0.42, 0.36) * (0.7 + 0.3 * smoothstep(0.0, 2.8, p.y + d.y * tz));
}`;

function kitMaterial(sheet, U, shops) {
  const u = { uKitEye: U.uKitEye, uKitMid: U.uKitMid, uLamp: { value: 0 }, uNight: { value: 0 }, ...(shops && { uShops: { value: shops }, uWinGain: U.uWinGain || { value: 1.3 } }) };
  const m = new THREE.MeshStandardMaterial({ name: 'building-kit', vertexColors: true });
  if (sheet) Object.assign(m, { map: sheet.map, normalMap: sheet.normalMap, aoMap: sheet.arm, roughnessMap: sheet.arm, metalnessMap: sheet.arm });
  if (shops) m.defines = { ...m.defines, KIT_SHOPS: '' };
  const OWN = 'kM == 7 || kM == 9 || kM == 10'; // glass, lamps and sign faces take no sheet
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>${VERT_HEAD}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>${VERT_BODY}${VERT_SHOP}`)
      .replace('#include <color_vertex>', `#include <color_vertex>
{ int k = int(aMat + 0.5); if (k == 0 || k == 2) vColor.rgb *= iA; else if (k == 1) vColor.rgb = iC; else if (k == 3 || k == 5 || k == 6 || k == 8 || k == 10) vColor.rgb = iB * (k == 6 ? 0.85 : 1.0); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uLamp, uNight;\nvarying float vMat; varying float vSeed; varying float vFade; varying vec3 vStripe; varying float vKx;'
      + (shops ? `\nuniform float uWinGain;\nflat varying vec4 vShop; varying vec3 vShopAt; varying vec3 vShopRay;\n${GLSL_SHOPS}${ROOM}` : ''))
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>${DITHER}\nint kM = int(vMat + 0.5);`)
      .replace('#include <map_fragment>', `if (!(${OWN})) {\n#include <map_fragment>\n}`) // the sheet's colour: a neutral multiplier with the wear
      .replace('#include <color_fragment>', `#include <color_fragment>
if (kM == 7) diffuseColor.rgb = vec3(0.02, 0.025, 0.03);
#ifdef USE_MAP
if (kM == 8) diffuseColor.rgb = mix(diffuseColor.rgb, vStripe * texture2D(map, vMapUv).rgb, step(0.5, fract(vMapUv.x * 8.0 / 0.42))); // canvas: stripes of tint C 0.42 m wide across the awning (none where C is B)
#else
if (kM == 8) diffuseColor.rgb = mix(diffuseColor.rgb, vStripe, step(0.5, fract(vKx / 0.84)));
#endif`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = kM == 7 ? 0.05 : kM == 5 ? 0.35 : kM == 3 || kM == 4 ? 0.5 : kM == 6 || kM == 10 ? 0.6 : 0.88;
#ifdef USE_ROUGHNESSMAP
if (!(${OWN})) roughnessFactor = texture2D(roughnessMap, vRoughnessMapUv).g; // the sheet's arm: absolute
#endif
${GBUFFER_CHUNK_TAILS.roughnessmap_fragment}`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = kM == 5 ? 0.8 : kM == 4 ? 0.6 : kM == 3 ? 0.25 : 0.0;
#ifdef USE_METALNESSMAP
if (!(${OWN})) metalnessFactor = texture2D(metalnessMap, vMetalnessMapUv).b;
#endif
${GBUFFER_CHUNK_TAILS.metalnessmap_fragment}`)
      .replace('#include <normal_fragment_maps>', `if (!(${OWN})) {\n#include <normal_fragment_maps>\n}`)
      .replace('#include <aomap_fragment>', `if (!(${OWN})) {\n#include <aomap_fragment>\n}${shops ? '\nif (kM == 7 && vShop.y > 0.5) reflectedLight.indirectSpecular *= 0.75; // as the facades\' shop glass: the dark street opposite' : ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
if (kM == 9) totalEmissiveRadiance += vec3(1.0, 0.82, 0.55) * uLamp;
${shops ? `vec2 shQ = vShopAt.xy / max(vShop.yz, vec2(0.1)), shX = dFdx(shQ), shY = dFdy(shQ);
if (kM == 7 && vShop.y > 0.5) { // the shop behind it, as the facades' own shop glass (Buildings.js) shows it
  float shW = smoothstep(0.12, 0.45, max(abs(shX.x) + abs(shY.x), abs(shX.y) + abs(shY.y)));
  vec3 shL = vec3(1.0, 0.84, 0.64) * uWinGain * 1.6 * uNight;
  totalEmissiveRadiance += mix(shopGlass(vShop.x, shQ, vShop.yz, vec2(-vShopAt.z, vShop.w), vShopRay, shX, shY, 1.0 - uNight, shL), shopMean(vShop.x, 1.0 - uNight, shL), shW);
} else if (kM == 7 && uNight > 0.0 && vShop.x > 0.55) totalEmissiveRadiance += vec3(1.0, 0.76, 0.48) * kitRoom(vShopAt.xy, vShopRay) * (0.4 + 0.35 * fract(vShop.x * 13.7)) * uWinGain * uNight;` : 'if (kM == 7) totalEmissiveRadiance += vec3(1.0, 0.74, 0.46) * uNight * 0.6 * step(0.4, fract(vSeed * 7.31));'}`);
  };
  m.customProgramCacheKey = () => 'building-kit';
  m.userData.u = u;
  // micro detail near the camera with the facades' uniforms (createFacadeMaterials o.micro): stone, brick and concrete
  // grain and timber's wood in world metres (a stretched piece's sheet is stretched), a little on painted and dark metal
  if (U.uMicro && sheet) applyPatches(m, [microDetail({ uniforms: U }, { layer: 'kM == 6 ? MICRO_WOOD : MICRO_GRAIN', strength: 'kM <= 2 || kM == 6 ? 0.8 : kM == 3 ? 0.35 : kM == 4 ? 0.25 : 0.0' })]);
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

const TEXELS = 4, F4 = TEXELS * 4, PER = 32; // a placement in the sheet: its S floats but the piece and the anchor; PER: a mesh's number x PER on its vertices' aMat
/**
 * The kit's vertex shader reading a placement from the sheet (render/InstanceSheet.js) in place of instance attributes:
 * instanceMatrix, iS and the three tints as globals filled at the top of main(). aMat carries the mesh's number too: where
 * its run of the pass's list starts is that entry of the list.
 */
function sheetKit(material, uniforms) {
  const prev = material.onBeforeCompile, key = material.customProgramCacheKey;
  material.onBeforeCompile = function (sh, r) {
    prev.call(this, sh, r);
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nmat4 kitAt;\n#define instanceMatrix kitAt')
      .replace(/attribute (vec[34]) (iS|iA|iB|iC);/g, '$1 $2;').replace('attribute float aMat;', 'attribute float aMat;\nfloat kitMat;')
      .replace('void main() {', `${GLSL_SHEET(TEXELS)}
vec3 kitTint(float t) { return vec3(floor(t / 65536.0), mod(floor(t / 256.0), 256.0), mod(t, 256.0)) / 255.0; }
void main() {
{ int m = int(aMat + 0.5) / ${PER}; kitMat = aMat - float(m * ${PER});
  int id = sheetId(sheetId(m) + gl_InstanceID);
  vec4 a = sheetTexel(id, 0), b = sheetTexel(id, 1), c = sheetTexel(id, 2), d = sheetTexel(id, 3); // x y z ox | oz dW dH zs | ky seed kx kz | tints
  kitAt = mat4(b.x * c.z, 0.0, -a.w * c.z, 0.0, 0.0, c.x, 0.0, 0.0, a.w * c.w, 0.0, b.x * c.w, 0.0, a.xyz, 1.0);
  iS = vec4(b.yzw, c.y); iA = kitTint(d.x); iB = kitTint(d.y); iC = kitTint(d.z); }`);
    const at = sh.vertexShader.indexOf('iC = kitTint(d.z); }');
    sh.vertexShader = sh.vertexShader.slice(0, at) + sh.vertexShader.slice(at).replace(/\baMat\b/g, 'kitMat');
  };
  material.customProgramCacheKey = function () { return `${key.call(this)}|sheet`; };
}

const G = 8, GROUP = 12, GROUP_UP = 10; // floats a group (its box, its first placement, placements); metres along a wall and up
/**
 * A plan's placements by where they are on the walls: { order (their numbers in the plan, a group's together), groups
 * (G floats each), box (all of it) }, boxes round the pieces as drawn at any level.
 */
export function kitGroups(plan, kit, bounds = new Map()) {
  const A = plan.a, n = plan.n, by = new Map();
  const reach = (p) => {
    let b = bounds.get(p);
    if (!b) {
      b = [0, 0, 0, 0, 0, 0];
      for (const g of kit.pieces[kit.names[p]].levels) if (g) {
        if (!g.boundingBox) g.computeBoundingBox();
        const { min, max } = g.boundingBox;
        b = [Math.min(b[0], min.x), Math.min(b[1], min.y), Math.min(b[2], min.z), Math.max(b[3], max.x), Math.max(b[4], max.y), Math.max(b[5], max.z)];
      }
      bounds.set(p, b);
    }
    return b;
  };
  for (let i = 0, o = 0; i < n; i++, o += S) {
    const x = A[o + 1], y = A[o + 2], z = A[o + 3], ox = A[o + 4], oz = A[o + 5], b = reach(A[o]), dW = A[o + 6], dH = A[o + 7], kx = A[o + 16], kz = A[o + 17];
    const x0 = (b[0] + Math.min(dW, 0)) * kx, x1 = (b[3] + Math.max(dW, 0)) * kx, z0 = Math.min(b[2] * kz, b[2] * A[o + 8]), z1 = b[5] * kz; // (behind the face scaled by zs, kz taken out again)
    const key = `${Math.round(Math.atan2(ox, oz) * 20)},${Math.round((x * ox + z * oz) / 2)},${Math.floor((x * oz - z * ox) / GROUP)},${Math.floor(y / GROUP_UP)}`;
    let g = by.get(key);
    if (!g) by.set(key, g = { b: [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], ids: [] });
    const B = g.b;
    for (let c = 0; c < 4; c++) {
      const u = c & 1 ? x1 : x0, w = c & 2 ? z1 : z0, px = x + oz * u + ox * w, pz = z - ox * u + oz * w;
      if (px < B[0]) B[0] = px; if (px > B[3]) B[3] = px; if (pz < B[2]) B[2] = pz; if (pz > B[5]) B[5] = pz;
    }
    const y0 = y + (b[1] + Math.min(dH, 0)) * A[o + 9], y1 = y + (b[4] + Math.max(dH, 0)) * A[o + 9];
    if (y0 < B[1]) B[1] = y0; if (y1 > B[4]) B[4] = y1;
    g.ids.push(i);
  }
  const order = new Uint32Array(n), groups = new Float32Array(by.size * G), box = new Float32Array([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
  let k = 0, q = 0;
  for (const { b, ids } of by.values()) {
    for (let i = 0; i < 3; i++) { box[i] = Math.min(box[i], b[i]); box[3 + i] = Math.max(box[3 + i], b[3 + i]); }
    groups.set(b, q); groups[q + 6] = k; groups[q + 7] = ids.length; q += G;
    order.set(ids, k); k += ids.length;
  }
  return { order, groups, box, eights: eightsOf(groups, G) };
}

export class BuildingKit {
  /**
   * @param {{ kit: any, uniforms: any, renderer?: THREE.WebGLRenderer|null, occlusion?: import('../render/Culling.js').OcclusionCuller|null }} o
   *   kit: loadBuildingKit's; uniforms: createFacadeMaterials' shared uniforms (uKitEye, uKitMid: the facade shaders hide
   *   what the kit replaces); renderer: what draws it (none: counted, not drawn); occlusion: the pieces hidden behind
   *   its walls are left out of the view
   */
  constructor({ kit, uniforms, renderer = null, occlusion = null }) {
    this.kit = kit; this.U = uniforms; this.renderer = renderer; this.occlusion = occlusion;
    this.group = new THREE.Group(); this.group.name = 'building-kit';
    this.material = kitMaterial(kit.sheet, uniforms, kit.shops); this.depth = kitDepth(uniforms);
    this._u = { uSheet: { value: null }, uList: { value: null } }; this._ud = { uSheet: { value: null }, uList: { value: null } };
    sheetKit(this.material, this._u); sheetKit(this.depth, this._ud);
    this.sheet = renderer ? new InstanceSheet(renderer, { texels: TEXELS, rows: 128 }) : null;
    this.lists = new Map(); // a camera -> what its pass draws: { ids: InstanceList, count (by mesh), frame }
    this.plans = new Map(); this.meshes = new Map(); // a level's geometry -> its mesh
    // every mesh made now, so the warm-up uploads its geometry and links its programs (a caster's shadow program too:
    // Atlanta at 3440x1440 linked it in play at the first caster, 67 ms)
    this._all = [];
    for (const [name, P] of Object.entries(kit.pieces)) P.levels.forEach((g, l) => { if (g && !this.meshes.has(g)) this._mesh(name, l); });
    const L = KIT_LEVELS.length;
    this._of = new Int16Array(kit.names.length * L).fill(-1); // a piece's mesh in each ring
    this._unit = new Uint8Array(kit.names.length);
    kit.names.forEach((name, p) => { const P = kit.pieces[name]; if (!P) return; this._unit[p] = +!!P.unit; P.levels.forEach((g, l) => { if (g) this._of[p * L + l] = this.meshes.get(g).number; }); });
    this._bounds = new Map(); this._ids = new Uint32Array(4096); this._mesh1 = new Uint16Array(4096);
    const self = this;
    this.counts = { plans: 0, placements: 0, drawn: 0, meshes: 0, triangles: 0, get instances() { return self._inRange(); } }; // instances: in range at their levels, drawn: of those what the last view drew
    this.version = 0; // counts the plans' changes (add, remove): what draws on the kit's pieces (world/Signs.js) rebuilds by it
    this._clock = new LevelClock(); this._dirty = true; this._ver = 0; this._eye = 1; this._pl = new Float64Array(24); // _ver: the changes of what is drawn
    if (occlusion) occlusion.lists.add(this);
    uniforms.uKitMid.value = KIT_FAR; uniforms.uKitUnit.value = KIT_FAR_FROM;
  }

  /**
   * A detail cell's plan (its near level was built; lod: the cell's THREE.LOD, the plan is drawn while its near level
   * is, or the Object3D of a city's own near version, drawn while it is visible: not a closure, which would keep the
   * scope it was made in, a worker's whole result, alive as long as the plan; far: how far from the camera its pieces
   * draw, KIT_FAR, or more for a plan whose near level carries none of what it replaces: past KIT_FAR its pieces keep
   * their last level) / gone (its near level was freed). A plan's array is cut to its placements (KitPlan doubles it
   * as it grows: New York's plans held 59 MB for 40).
   */
  add(key, plan, lod = null, far = KIT_FAR) {
    if (!plan || !plan.n) return;
    if (plan.a.length > plan.n * S) { const a = plan.a; plan.a = a.slice(0, plan.n * S); releaseArray(a); }
    this.remove(key);
    this.plans.set(key, { plan, lod, far, first: -1, named: false, mesh: null, at: null, num: null, eyes: null, shown: null, pieces: [...new Set(Array.from({ length: plan.n }, (_, i) => plan.a[i * S]))], ...kitGroups(plan, this.kit, this._bounds) });
    this._dirty = true; this.version++;
  }
  /**
   * The shop kind (SHOP_KINDS' number) behind the bays of `plan` whose middle keep(x, z, ox, oz) holds: what the sign over
   * them names (world/Signs.js). The kit's pieces and the engine's window units behind them both take it; bays whose
   * windows already gave their arrays away (Memory.js) keep their first. Returns how many bays changed.
   */
  nameShop(plan, kind, keep) {
    const A = plan.a, I = plan.wins, P = plan.shops;
    let n = 0;
    if (!this.kit.shops || !I || !I.array.length || kind < 0) return n;
    for (let i = 0; i < P.length; i += 2) {
      const o = P[i] * S, w = P[i + 1] * 4 + 1, W = this.kit.pieces[this.kit.names[A[o]]].meta.W + A[o + 6], ox = A[o + 4], oz = A[o + 5];
      if (!keep(A[o + 1] + oz * W / 2, A[o + 3] - ox * W / 2, ox, oz)) continue;
      const was = Math.floor(A[o + 10]) % 16, d = kind - was;
      if (!d || (kind === EMPTY && (was === CAFE || was === GROCER))) continue; // not to let with tables or a fruit stand out (KitMix.js kitTenant)
      A[o + 10] += d; I.array[w] += 16 * d; n++;
    }
    if (n) { I.needsUpdate = true; for (const e of this.plans.values()) if (e.plan === plan) e.named = true; }
    return n;
  }
  remove(key) {
    const e = this.plans.get(key);
    if (!e) return;
    if (e.first >= 0) this.sheet.remove(e.first);
    this.plans.delete(key); this._dirty = true; this.version++;
  }

  _mesh(name, l) {
    const P = this.kit.pieces[name], src = P.levels[l], g = new THREE.BufferGeometry(), number = this._all.length, mat = src.attributes.aMat;
    for (const k in src.attributes) g.setAttribute(k, src.attributes[k]);
    const M = new Float32Array(mat.count);
    for (let i = 0; i < M.length; i++) M[i] = mat.getX(i) + number * PER;
    g.setAttribute('aMat', new THREE.BufferAttribute(M, 1)); g.setIndex(src.index);
    const m = new THREE.InstancedMesh(g, this.material, 1);
    m.number = number; m.count = 0; m.near = false;
    m.customDepthMaterial = this.depth;
    m.castShadow = Math.max(P.meta.out || 0, P.meta.P || 0) >= 0.3 && src === P.levels[0]; // what stands out from the wall, at its nearest level
    m.receiveShadow = true; m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false;
    m.name = `building-kit:${name}.${l}`;
    m.onBeforeRender = (r, scene, camera) => { m.count = this._list(camera, camera, false).count[number]; };
    m.onBeforeShadow = (r, o, camera, shadow) => { m.count = this._list(shadow, camera, true).count[number]; };
    this.group.add(m); this._all.push(m);
    this.meshes.set(src, m);
  }

  /**
   * Per frame: the camera point the levels go by (every 0.25 s, 4 m of camera travel or a plan coming or going), the
   * plans near it sent to the GPU, the lamps' glow. What is drawn is chosen in each pass (_list), by groups of
   * neighbours on a wall: those in its frustum, for the view also not hidden behind the buildings.
   */
  update(dt, cam, darkness = 0, glow = 0) {
    const u = this.material.userData.u;
    u.uLamp.value = darkness > 0.05 ? darkness * 6 : 0; u.uNight.value = glow;
    let bytes = dt > 0 ? KIT_UPLOAD : Infinity, placements = 0;
    for (const e of this.plans.values()) {
      const { plan, far: F } = e, B = plan.box, d = Math.max(B[0] - cam.x, cam.x - B[2], B[1] - cam.z, cam.z - B[3]) - F;
      placements += plan.n;
      if (!this.sheet) continue;
      if (e.first < 0) { if (d < 0 || (d < KIT_AHEAD && bytes > 0)) { this._send(e); bytes -= plan.n * F4 * 4; } } // (in range: now; soon: some a frame)
      else if (d > 2 * KIT_AHEAD) { this.sheet.remove(e.first); e.first = -1; e.mesh = e.at = e.num = e.eyes = e.shown = null; }
      else if (e.named) this._send(e);
    }
    this.counts.plans = this.plans.size; this.counts.placements = placements;
    if (!this._clock.due(dt, cam, this._dirty)) return;
    this._dirty = false; this._ver++; this._eye++;
    this.U.uKitEye.value.copy(cam);
    // the meshes any plan in range may draw at the levels its distance allows
    for (const m of this._all) m.near = false;
    const L = KIT_LEVELS.length;
    for (const { plan, far, pieces } of this.plans.values()) {
      const B = plan.box, near = Math.hypot(Math.max(B[0] - cam.x, 0, cam.x - B[2]), Math.max(B[1] - cam.z, 0, cam.z - B[3])), end = Math.hypot(Math.max(cam.x - B[0], B[2] - cam.x), Math.max(cam.z - B[1], B[3] - cam.z));
      if (near >= far) continue;
      for (let l = 0; l < L; l++) if ((l === L - 1 || near < KIT_LEVELS[l]) && (!l || end >= KIT_LEVELS[l - 1])) for (const p of pieces) { const m = this._of[p * L + l]; if (m >= 0) this._all[m].near = true; }
    }
    this.showAll();
  }

  // a plan's placements into the sheet, in its groups' order
  _send(e) {
    this._ver++;
    if (!e.mesh) { // by group, those with a mesh from its camera point (eyes) first: which mesh, which placement, how many
      e.mesh = new Uint16Array(e.plan.n); e.at = new Uint32Array(e.plan.n); e.num = new Uint32Array(e.groups.length / G); e.eyes = new Uint32Array(e.groups.length / G); e.shown = new Uint8Array(e.groups.length / G); }
    const A = e.plan.a, n = e.plan.n, d = new Float32Array(n * F4);
    for (let i = 0, q = 0; i < n; i++, q += F4) {
      const o = e.order[i] * S, kz = A[o + 17];
      d[q] = A[o + 1]; d[q + 1] = A[o + 2]; d[q + 2] = A[o + 3]; d[q + 3] = A[o + 4];
      d[q + 4] = A[o + 5]; d[q + 5] = A[o + 6]; d[q + 6] = A[o + 7]; d[q + 7] = A[o + 8] / kz; // the z scale behind the face, net of kz
      d[q + 8] = A[o + 9]; d[q + 9] = A[o + 10]; d[q + 10] = A[o + 16]; d[q + 11] = kz;
      d[q + 12] = A[o + 13]; d[q + 13] = A[o + 14]; d[q + 14] = A[o + 15];
    }
    if (e.first < 0) e.first = this.sheet.add(d, n); else this.sheet.set(e.first, d, n);
    e.named = false;
  }

  /** The placements in range of the levels' camera point, by level: each(mesh number). */
  _inRange() {
    const c = this.U.uKitEye.value, L = KIT_LEVELS.length;
    let n = 0;
    for (const e of this.plans.values()) if (shows(e)) for (let i = 0, A = e.plan.a; i < e.plan.n; i++) { const l = this._level(A, i * S, c, e.far * e.far); if (l >= 0 && this._of[A[i * S] * L + l] >= 0) n++; }
    return n;
  }

  // the ring of the placement at o from the camera point c, or -1: too far, or the engine's own unit takes over
  _level(A, o, c, m2) {
    const dx = A[o + 11] - c.x, dz = A[o + 12] - c.z, d2 = dx * dx + dz * dz;
    if (d2 >= m2) return -1;
    if (this._unit[A[o]]) { const t = dx * A[o + 4] + dz * A[o + 5]; if (d2 * d2 >= U2 * t * t) return -1; } // t: the distance along the wall's normal; foreshortened past KIT_FAR_FROM: the engine's unit (KIT_HIDE)
    let l = 0;
    while (l < R2.length - 1 && d2 >= R2[l]) l++;
    return l;
  }

  /** The view's list ahead of the frame (OcclusionCuller.prepare). */
  prepare(renderer, camera) {
    for (const e of this.plans.values()) if (e.lod && e.lod.isLOD) e.lod.update(camera);
    const T = this._list(camera, camera, false);
    T.ids.send(renderer);
    // the meshes with a piece in the view, and those that may cast: three spends as much on one with none as on a draw
    for (const m of this._all) m.visible = T.count[m.number] > 0 || (m.castShadow && m.near);
  }

  /** Every mesh that may have a piece near the camera (another camera's render, or no lists made ahead: each pass then draws what it finds). */
  showAll() { for (const m of this._all) m.visible = m.near; }

  /** What a pass draws: made at its first mesh, kept for the others ({ count: instances by mesh number }). */
  _list(camera, view, shadow) {
    const frame = this.renderer ? this.renderer.info.render.frame : 0, u = shadow ? this._ud : this._u;
    let T = this.lists.get(camera);
    if (!T) {
      if (this.lists.size > 15) { for (const t of this.lists.values()) t.ids.dispose(); this.lists.clear(); }
      this.lists.set(camera, T = { ids: new InstanceList(), count: new Int32Array(this._all.length), frame: -1, ver: -1, pose: new Pose() });
    }
    if ((camera !== view && T.frame !== frame) || T.ver !== this._ver || !T.pose.same(camera)) {
      T.frame = frame; T.ver = this._ver;
      T.pose.set(camera, this._pl);
      if (camera !== view) viewPlanes(camera, this._pl);
      this._choose(T, camera, camera === view && this.occlusion && this.occlusion.ready(camera) ? this.occlusion : null, shadow);
    }
    u.uList.value = T.ids.texture; u.uSheet.value = this.sheet && this.sheet.texture;
    return T;
  }

  _choose(T, camera, occ, shadow) {
    const P = this._pl, c = this.U.uKitEye.value, L = KIT_LEVELS.length, of = this._of, all = this._all, count = T.count.fill(0), M = all.length;
    let ids = this._ids, ms = this._mesh1, n = 0;
    for (const e of this.plans.values()) {
      const { plan, groups: R, order, box: b, first, far: F, mesh, at: place, num, eyes, shown, eights: E } = e, EN = E.lit.length, B = plan.box;
      if (first < 0 || !mesh || !shows(e) || c.x < B[0] - F || c.x > B[2] + F || c.z < B[1] - F || c.z > B[3] + F) continue;
      const at = boxInPlanes(P, b, 0), A = plan.a, m2 = F * F;
      if (!at || (occ && occ.hides(b[0], b[1], b[2], b[3], b[4], b[5]))) continue;
      for (let g = 0, inn = at; g < R.length; g += G) {
        if ((g & (8 * G - 1)) === 0) { // eight groups at once
          const k = g / (8 * G);
          inn = at;
          if (k < EN) { if (at === 1) inn = boxInPlanes(P, E.of, k * 6); if (!inn || (occ && occ.dark(E, k))) { g += 7 * G; continue; } }
        }
        if (inn === 1 && !boxInPlanes(P, R, g)) continue;
        const at0 = R[g + 6], q = g / G;
        if (eyes[q] !== this._eye) { // its pieces' meshes at their levels from this camera point
          eyes[q] = this._eye;
          let k = at0;
          for (let i = at0, end = at0 + R[g + 7]; i < end; i++) { const o = order[i] * S, l = this._level(A, o, c, m2), m = l < 0 ? -1 : of[A[o] * L + l]; if (m >= 0) { mesh[k] = m; place[k++] = first + i; } }
          num[q] = k - at0;
        }
        if (!num[q]) continue; // none from here
        if (occ && occ.asks(shown, q)) { if (occ.hides(R[g], R[g + 1], R[g + 2], R[g + 3], R[g + 4], R[g + 5])) { shown[q] = 0; continue; } shown[q] = 1; }
        for (let i = at0, at1 = at0 + num[q]; i < at1; i++) {
          const m = mesh[i];
          if ((shadow && !all[m].castShadow)) continue;
          if (n === ids.length) { const a = new Uint32Array(2 * n), q = new Uint16Array(2 * n); a.set(ids); q.set(ms); this._ids = ids = a; this._mesh1 = ms = q; }
          ids[n] = place[i]; ms[n++] = m; count[m]++;
        }
      }
    }
    // the list: where each mesh's run starts, then the runs
    const I = T.ids, next = this._next && this._next.length === M ? this._next : (this._next = new Int32Array(M));
    I.room(M + n); I.begin();
    let meshes = 0, tris = 0;
    for (let m = 0, k = M; m < M; m++) { next[m] = k; I.put(m, k); k += count[m]; if (count[m]) { meshes++; tris += count[m] * all[m].geometry.index.count / 3; } }
    for (let i = 0; i < n; i++) I.put(next[ms[i]]++, ids[i]);
    I.end();
    if (!shadow) Object.assign(this.counts, { drawn: n, meshes, triangles: tris });
  }
}
const KIT_AHEAD = 60, R2 = KIT_LEVELS.map((d) => d * d), U2 = KIT_FAR_FROM * KIT_FAR_FROM; // KIT_AHEAD: metres past its range a plan is sent to the GPU
/** A plan's cell shows its near level now. */
const shows = (e) => !e.lod || (e.lod.isLOD ? e.lod.getCurrentLevel() === 0 : e.lod.visible);
