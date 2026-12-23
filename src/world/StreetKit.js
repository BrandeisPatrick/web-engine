// StreetKit: the street furniture kit (samples/public/street/, built by tools/blender/street/; its README is the contract)
// drawn by Props.js in place of Furniture.js's procedural pieces, and the rules that dress a street with the pieces
// Furniture.js never had. The desktop tier of a city turns it on; phones keep the procedural pieces.
//
//   const kit = await loadStreetKit(import.meta.env.BASE_URL + 'street/', 'chicago'); // kit.glb (+ kit-near.glb), in its paint
//   new MapWorld({ ..., street: { kit, city: 'chicago' } });   // Props draws every type the kit has from it, by its rules
//
// Levels: near (kit-near.glb, nodes `<piece>`; the mid level until that file exists or when a near node carries no vertex
// colours), mid and far (kit.glb, nodes `<piece>_mid` / `<piece>_far`). A piece's geometry is Furniture.js's vertex layout
// (position, normal, color, aSurf: roughness, metalness, night glow, paint mask), indexed; glass and chain-link (the
// kit's `Street Glass` and `Street Wire`) go to a see-through geometry (rgba colour) drawn by a second, blended mesh.
// Lenses glow at night (lamp glass brighter than screens); a signal's lenses stay dark (Props' lens discs show its
// phase). The vertex colours carry the kit's baked wear: the trash can, news box, A-frame, café chairs, wheeled bin and
// pastel bench take the instance colour on their main paint (the faces of its hue) times that wear. The kit's levels
// share the near level's seen colours (tools/blender/street/levels.py matches and checks them at build), so they are
// drawn as they are.
//
// A city's street look (LOOKS, streetLook(city)): the paint of its poles and signal heads, repainted when the kit is
// parsed for that city (a material of a piece takes the city's colour times the wear it had: no cost when drawn), how
// its signals are mounted, its benches, wheeled bins and lot edges, and its own pieces:
//   atlanta         the kit as built (galvanised poles, mast arms); brick planter walls, the rapid-bus shelter
//   new-york        the kit as built; iron lot fences, tree guards, sheds, newsstands, subway stairs, bags out at night
//   chicago         the Loop's dark paint on lamp and signal poles, black signal and pedestrian heads, the signals on
//                   the corner poles (no mast arm over the street), no wooden utility poles (the wires run in the
//                   alleys), black and blue carts, iron lot fences, tree guards; concrete planters down the medians of
//                   divided streets and an ornate iron railing where the ground beside a street meets the river
//   miami           pale poles under the cobra heads and the mast arms, yellow signal heads, pastel benches of many
//                   colours, coral-stone walls round the lots, a concrete ring round a sidewalk tree where the walk is wide
//
// dressStreets(props) (Props.build calls it with the kit on): what a real street has beyond Furniture.js's pieces, by
// rule from the map, seeded (the same street on every load), each on a free sidewalk spot (Props.spot: off carriageways,
// crossings, driveways and bus boarding areas) and off decks:
//   hydrants        each block face: one near a corner, then every 90 to 150 m (none within 75 m of another)
//   pay stations    one on most block faces of busy streets with a parking lane
//   loading zones   a pole on most block faces with a parking lane (every Midtown block face)
//   bins, racks     on shop frontage (buildings whose use is retail or commercial, or unlabelled on a busy street):
//                   a bin every 45 m or so, pairs of U racks, café umbrellas where the walk is wide, a bike-share row
//                   with its kiosk on busy streets with a wide walk (250 m apart)
//   bus stops       a flag pole, bench and bin between the shelters on busy streets; a bin beside each shelter
//                   (Atlanta's main streets: Props puts the 6 m rapid-bus shelter where the walk has room)
//   cabinets        a telecom cabinet near one corner of each signalled junction; pedestals on residential streets
//   standpipes      on the wall of tall buildings, beside the frontage
//   house kerbs     a pair of wheeled bins now and then (collection day)
//   building sites  a row of barricades along the frontage (New York: a sidewalk shed where it fits)
//   bollards        along plaza edges that face a road
//   fences          along the street edges of half the parking lots, just outside the outline and out of every bay
//                   (lot entrances left open); lot lights in big lots
//                   (in a lot laid out in bays, P.lots: on the head lines between back-to-back rows, on a bay line;
//                   past an outer head, or on it where the next layout's bays begin); none reaching into a street
//   dumpsters       in half the lots, against an edge that backs onto a building, a wheeled bin or two beside it
//                   (never on a laid-out lot's bays, aisles or cross aisles)
//   sidewalk trees  a grate square to the kerb; a guard on it in New York and Chicago; Miami: a concrete ring round
//                   the trunk where the walk is 3 m or wider
//   city pieces     New York (every street a shopping street): sidewalk sheds in front of building works and many
//                   towers, newsstands and subway stairs near the corners of wide streets, bags out against the walls
//                   at night; Atlanta: brick planter walls on downtown frontage; Chicago: median planters, the river
//                   railing; Miami: pastel benches, coral walls round lots
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RBIT, samplePolyline } from './RoadNetwork.js';
import { mulberry32, pointInPoly, ringBounds, signedArea } from './geom.js';
import { GROUND } from './standard.js';

/** Pieces whose main paint takes the instance colour (Props' bin, news box, board, chair and bench colours). */
const TINT = new Set(['trashCan', 'newsBox', 'aframe', 'cafeSet', 'wheeledBin', 'pastelBench', 'curbMailbox']);
const SEE = new Set(['Street Glass', 'Street Wire']);

// ------------------------------------------------------------------ the cities' looks
const DARK = [['Street Galv', 0x222425, 0.45, 0.3]], PALE = [['Street Galv', 0xd6d1c4, 0.5, 0.15]];
/**
 * A city's street look (see the header). paint: piece -> [[kit material, colour (sRGB), roughness, metalness]], the
 * faces of that material repainted when the kit is parsed for the city; signals: 'post' (the heads on the corner poles)
 * or the mast arms over wide approaches; bench and benchColors: the bench piece and its instance colours; bins: the
 * wheeled bins' colours; fence: a car park's street edge (else a low wall, chain-link or hedge by lot); guards: tree
 * guards on the grates; utilityPoles: false for none; median, river: the piece down a median, along a river's edge;
 * ring: the piece round a sidewalk tree where the walk is wide; wires: utility poles along the larger streets outside
 * downtown too, kerbs: mailboxes and bins before the houses (Neighbourhood.js).
 */
export const LOOKS = {
  atlanta: { wires: true, kerbs: true },
  'new-york': { fence: 'fenceIron', guards: true },
  chicago: {
    paint: {
      cobra: DARK, cobraRes: DARK, mastPole: DARK, mastArm: DARK, pedPole: DARK,
      sigHead: [['Street Plastic', 0x1d1e1f, 0.5, 0.1]], pedHead: [['Street Paint', 0x1d1e1f, 0.5, 0.2]],
    },
    signals: 'post', utilityPoles: false, fence: 'fenceIron', guards: true, bins: [0x1c1d1e, 0x1c1d1e, 0x24467a],
    median: 'medianPlanter', river: 'ornateRailing',
  },
  miami: {
    paint: { cobra: PALE, cobraRes: PALE, mastPole: PALE, mastArm: PALE, sigHead: [['Street Plastic', 0xc89e22, 0.45, 0.1]] },
    bench: 'pastelBench', benchColors: [0x8ac6be, 0x92c4dc, 0xe8a9b8, 0xecd68a, 0xeab48e, 0xbba6de],
    fence: 'coralWall', ring: 'palmRing',
  },
};
/**
 * The look of a city (LOOKS), or the kit as built.
 * @param {string | null | undefined} city
 * @returns {Record<string, any>}
 */
export const streetLook = (city) => (city && LOOKS[city]) || {};

// ------------------------------------------------------------------ loading
const isGlb = (b) => b && b.byteLength > 12 && new Uint32Array(b, 0, 1)[0] === 0x46546c67; // 'glTF'

/**
 * Fetch and parse the kit: kit.glb (mid and far) and, when the folder has it, kit-near.glb (a missing file, or a dev
 * server's page in its place, leaves the mid level close to the car).
 * @param {string} base  folder URL with a trailing slash
 * @param {string|null} [city]  the city whose paint the poles and heads take (LOOKS); none: the kit as built
 */
export async function loadStreetKit(base, city = null) {
  const get = (f) => fetch(base + f).then((r) => (r.ok ? r.arrayBuffer() : null), () => null);
  const [mid, near] = await Promise.all([get('kit.glb'), get('kit-near.glb')]);
  if (!isGlb(mid)) throw new Error(`loadStreetKit: ${base}kit.glb`);
  return parseStreetKit({ mid, near: isGlb(near) ? near : null, city });
}

/**
 * Parse the kit's files: per piece its extras (meta), a geometry per level [near, mid, far] in Furniture.js's layout
 * (null: no such level), the see-through parts per level (clear) and the default colour of a tinted piece (paint); the
 * pieces a city repaints (LOOKS paint) in its colours.
 * @param {{ mid: ArrayBuffer, near?: ArrayBuffer | null, city?: string | null }} files
 * @returns {Promise<{ pieces: Record<string, { meta: any, geo: (THREE.BufferGeometry|null)[], clear: (THREE.BufferGeometry|null)[], paint: THREE.Color|null }>, near: boolean }>}
 */
export async function parseStreetKit({ mid, near = null, city = null }) {
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const [M, N] = await Promise.all([loader.parseAsync(mid, ''), near ? loader.parseAsync(near, '') : null]);
  const pieces = {};
  for (const n of M.scene.children) {
    const m = /^(.+)_(mid|far)$/.exec(n.userData.name || n.name);
    if (!m) continue;
    const P = pieces[m[1]] || (pieces[m[1]] = { meta: { ...n.userData, name: m[1] }, geo: [null, null, null], clear: [null, null, null], paint: null, nodes: [] });
    P.nodes[m[2] === 'mid' ? 1 : 2] = n;
  }
  if (N) for (const n of N.scene.children) { const P = pieces[n.userData.name || n.name]; if (P && coloured(n)) P.nodes[0] = n; }
  const paint = streetLook(city).paint || {};
  for (const [name, P] of Object.entries(pieces)) {
    if (TINT.has(name) && P.nodes[1]) P.paint = dominantPaint(P.nodes[1]);
    const coat = paint[name] && P.nodes[1] ? repaint(P.nodes[1], paint[name]) : null;
    for (let k = 0; k < 3; k++) if (P.nodes[k]) [P.geo[k], P.clear[k]] = level(P.nodes[k], P, coat);
    if (!P.geo[0]) { P.geo[0] = P.geo[1]; P.clear[0] = P.clear[1]; }
    delete P.nodes;
  }
  return { pieces, near: !!N };
}

const coloured = (n) => { let ok = true; n.traverse((m) => { if (m.isMesh && !m.geometry.attributes.color) ok = false; }); return ok; };

/** Every triangle of a level: fn(material name, colour of its first corner r, g, b, area). */
function eachFace(node, fn) {
  node.updateMatrixWorld(true);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  node.traverse((m) => {
    const col = m.isMesh && m.geometry.attributes.color;
    if (!col) return;
    const p = m.geometry.attributes.position, ix = m.geometry.index, w = m.matrixWorld;
    for (let t = 0; t < ix.count; t += 3) {
      const i = ix.getX(t);
      a.fromBufferAttribute(p, i).applyMatrix4(w);
      b.fromBufferAttribute(p, ix.getX(t + 1)).applyMatrix4(w).sub(a);
      c.fromBufferAttribute(p, ix.getX(t + 2)).applyMatrix4(w).sub(a);
      fn(m.material.name, col.getX(i), col.getY(i), col.getZ(i), b.cross(c).length() / 2);
    }
  });
}

const HSL = { h: 0, s: 0, l: 0 }, TMP = new THREE.Color();
const hsl = (r, g, b) => TMP.setRGB(r, g, b, THREE.LinearSRGBColorSpace).getHSL(HSL, THREE.LinearSRGBColorSpace);
/** A paint or plastic colour of the main paint's hue: the worn variants of the paint (wear shifts lightness and saturation). */
const isPaint = (paint, r, g, b) => { const { h, s } = hsl(r, g, b), d = Math.abs(h - paint.h); return s >= 0.08 && Math.min(d, 1 - d) < 25 / 360; };

/** The main paint of a tinted piece: the mean colour of the largest area of paint and plastic faces of one hue. */
function dominantPaint(node) {
  const bins = new Map();
  eachFace(node, (mat, r, g, b, ar) => {
    if (!/Paint|Plastic/.test(mat) || hsl(r, g, b).s < 0.08) return;
    const k = Math.round(HSL.h * 36) % 36, o = bins.get(k) || [0, 0, 0, 0];
    bins.set(k, o); o[0] += r * ar; o[1] += g * ar; o[2] += b * ar; o[3] += ar;
  });
  let o = null;
  for (const v of bins.values()) if (!o || v[3] > o[3]) o = v;
  return o ? new THREE.Color(o[0] / o[3], o[1] / o[3], o[2] / o[3]) : null;
}

/**
 * A city's coat for a piece (LOOKS paint): per material its colour (linear), the mean brightness (r + g + b) of that
 * material's faces on the mid level (a face's wear is its brightness over this) and its finish.
 */
function repaint(node, spec) {
  const coat = new Map(), sum = new Map();
  eachFace(node, (mat, r, g, b, ar) => { const o = sum.get(mat) || [0, 0]; sum.set(mat, o); o[0] += (r + g + b) * ar; o[1] += ar; });
  for (const [mat, hex, rough, metal] of spec) { const o = sum.get(mat); if (o) coat.set(mat, { c: new THREE.Color(hex), ref: o[0] / o[1], rough, metal }); }
  return coat;
}

/** One level of a piece: [opaque geometry in the furniture layout, see-through geometry (rgba)], each indexed or null. */
function level(node, P, coat = null) {
  node.updateMatrixWorld(true);
  const solid = [], clear = [], signal = P.meta.family === 'signals', paint = P.paint;
  node.traverse((m) => {
    if (!m.isMesh) return;
    const src = m.geometry, mat = m.material, see = SEE.has(mat.name), lens = mat.name === 'Street Lens', n = src.attributes.position.count;
    const g = new THREE.BufferGeometry();
    for (const k of ['position', 'normal']) {
      const a = src.attributes[k], f = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) f[i * 3 + j] = a.getComponent(i, j);
      g.setAttribute(k, new THREE.BufferAttribute(f, 3));
    }
    g.setIndex(Array.from(src.index.array)); // the kit's meshes are indexed (contract)
    g.applyMatrix4(m.matrixWorld);
    const col = src.attributes.color; // the colour is in the vertex colours (contract; the factors are white)
    const C = new Float32Array(n * (see ? 4 : 3)), S = new Float32Array(n * 4);
    // lamp glass glows brighter than a screen; a signal's lenses stay dark under Props' phase discs
    let emit = 0;
    if (lens && !signal) { const c0 = col ? col.getX(0) + col.getY(0) + col.getZ(0) : 3; emit = c0 > 2.1 ? 0.8 : 0.3; }
    const glass = mat.name === 'Street Glass', pl = paint && paint.r + paint.g + paint.b;
    const tint = paint && /Paint|Plastic/.test(mat.name) && paint.getHSL({}, THREE.LinearSRGBColorSpace);
    const cc = coat && coat.get(mat.name); // the city's colour, times each face's wear
    for (let i = 0; i < n; i++) {
      let r = col ? col.getX(i) : 1, gg = col ? col.getY(i) : 1, b = col ? col.getZ(i) : 1, w = 0;
      if (lens && signal) r = gg = b = 0.03;
      // the main paint (its hue, worn lighter, darker, dirtier): grey at the wear's brightness, times the instance colour
      if (tint && isPaint(tint, r, gg, b)) { r = gg = b = Math.min((r + gg + b) / pl, 1.5); w = 1; }
      if (cc) { const k = Math.min((r + gg + b) / cc.ref, 1.5); r = cc.c.r * k; gg = cc.c.g * k; b = cc.c.b * k; }
      // glass at the engine's shelter glass (a lit pale pane at 0.3 reads as frosted)
      if (see) C.set(glass ? [r * 0.7, gg * 0.7, b * 0.7, 0.2] : [r, gg, b, mat.opacity], i * 4);
      else { C.set([r, gg, b], i * 3); S.set([cc ? cc.rough : mat.roughness ?? 0.6, cc ? cc.metal : mat.metalness ?? 0, emit, w], i * 4); }
    }
    g.setAttribute('color', new THREE.BufferAttribute(C, see ? 4 : 3));
    if (!see) g.setAttribute('aSurf', new THREE.BufferAttribute(S, 4));
    (see ? clear : solid).push(g);
  });
  const merge = (L) => { if (!L.length) return null; const g = L.length > 1 ? mergeGeometries(L) : L[0]; g.computeBoundingSphere(); g.userData.tris = g.index.count / 3; return g; };
  return [merge(solid), merge(clear)];
}

// ------------------------------------------------------------------ keep-out areas
/** Oriented rectangles (crossings, bus boarding areas) in a coarse grid: hit(x, z). */
export class KeepOut {
  constructor(cell = 16) { this.c = cell; this.m = new Map(); }
  /** Centre (x, z), unit axis (ux, uz), half length along it hl, half width across hw. */
  add(x, z, ux, uz, hl, hw) {
    const q = [x, z, ux, uz, hl, hw], e = hl + hw, c = this.c;
    for (let i = Math.floor((x - e) / c); i <= Math.floor((x + e) / c); i++) for (let j = Math.floor((z - e) / c); j <= Math.floor((z + e) / c); j++) {
      const k = i * 100003 + j; let a = this.m.get(k); if (!a) this.m.set(k, a = []); a.push(q);
    }
  }
  hit(x, z) {
    const a = this.m.get(Math.floor(x / this.c) * 100003 + Math.floor(z / this.c));
    if (a) for (const q of a) { const dx = x - q[0], dz = z - q[1]; if (Math.abs(dx * q[2] + dz * q[3]) < q[4] && Math.abs(dz * q[2] - dx * q[3]) < q[5]) return true; }
    return false;
  }
}

/** Where people cross: every arm of every junction (crosswalks are painted |r| + 1 to |r| + 4 m out), kerb to building line. */
export function crossingZones(net) {
  const K = new KeepOut();
  for (const R of net.list) {
    const st = R.st;
    if (R.filler || R.bridge || st.minor) continue;
    for (const it of R.xints && R.xints.length ? R.ints.concat(R.xints) : R.ints) for (const ds of [-1, 1]) {
      const s = it.s + ds * (Math.abs(it.r) + 2.5);
      if (s < 0 || s > R.pp.L) continue;
      const [x, z, dx, dz] = samplePolyline(R.pts, R.pp, s);
      K.add(x, z, dx, dz, 1.9, st.hw + (st.sidewalk || 0) + 0.3);
    }
  }
  return K;
}

// ------------------------------------------------------------------ colliders
const rot = (yaw, lx, lz) => [lx * Math.cos(yaw) + lz * Math.sin(yaw), -lx * Math.sin(yaw) + lz * Math.cos(yaw)];
/**
 * Static boxes for a placed piece from its extras' box (kind 3): a module run (scaled sx along +X) in slices of about
 * 1 m so a diagonal fence is not one fat box; a free piece turned off the axes in slices along its longer side, short
 * enough that no box reaches more than 0.2 m past the piece's long faces (one box round a 4.6 m subway stair turned
 * 30 degrees reached 1.9 m into the street beside it). Props boxes its plain bus shelters the same way.
 */
export function pieceColliders(colliders, meta, x, y, z, yaw, sx = 1) {
  for (const [x0, z0, x1, z1] of pieceBoxes(meta, x, z, yaw, sx)) colliders.add(x0, y + meta.min[1] - 0.2, x1, y + meta.max[1], z0, z1, 3);
}
/** pieceColliders' boxes on the ground: [minX, minZ, maxX, maxZ] each (Props.offRoad holds them off the carriageway). */
export function pieceBoxes(meta, x, z, yaw, sx = 1) {
  const [x0, , z0] = meta.min, [x1, , z1] = meta.max, L = (x1 - x0) * sx, D = z1 - z0, alongZ = meta.kind !== 'module' && D > L;
  const n = meta.kind === 'module' ? Math.max(1, Math.round(L)) : Math.max(1, Math.ceil((Math.abs(Math.sin(yaw) * Math.cos(yaw)) * Math.max(L, D)) / 0.2));
  const B = [];
  for (let k = 0; k < n; k++) {
    const a = alongZ ? x0 * sx : x0 * sx + (L * k) / n, b = alongZ ? x1 * sx : x0 * sx + (L * (k + 1)) / n;
    const c = alongZ ? z0 + (D * k) / n : z0, d = alongZ ? z0 + (D * (k + 1)) / n : z1;
    let mx = Infinity, Mx = -Infinity, mz = Infinity, Mz = -Infinity;
    for (const [lx, lz] of [[a, c], [b, c], [a, d], [b, d]]) { const [ox, oz] = rot(yaw, lx, lz); mx = Math.min(mx, ox); Mx = Math.max(Mx, ox); mz = Math.min(mz, oz); Mz = Math.max(Mz, oz); }
    B.push([x + mx, z + mz, x + Mx, z + Mz]);
  }
  return B;
}

// ------------------------------------------------------------------ dressing
const yawX = (ux, uz) => Math.atan2(-uz, ux);      // local +X onto (ux, uz)
const yawNegZ = (ux, uz) => Math.atan2(-ux, -uz);  // local -Z onto (ux, uz)
const yawFace = (ux, uz) => Math.atan2(ux, uz);    // local +Z onto (ux, uz)
const SHOP = /^(retail|commercial|kiosk|retail;office|supermarket|shop)$/;
const TALL = 30; // m: a tower's frontage (standpipes, New York's sheds)
const BINS = [0x2f4a35, 0x2f4a35, 0x3a3d40, 0x24467a]; // wheeled bins: refuse green, grey, recycling blue (LOOKS bins)

/** Buildings by 16 m cell: at(x, z) -> the building record whose footprint holds (x, z), or null. */
function buildingGrid(list) {
  const m = new Map(), c = 16;
  list.forEach((b) => {
    if (!b || !b.p || b.p.length < 3) return;
    const bb = ringBounds(b.p);
    for (let i = Math.floor(bb.minX / c); i <= Math.floor(bb.maxX / c); i++) for (let j = Math.floor(bb.minZ / c); j <= Math.floor(bb.maxZ / c); j++) {
      const k = i * 100003 + j; let a = m.get(k); if (!a) m.set(k, a = []); a.push(b);
    }
  });
  return (x, z) => { for (const b of m.get(Math.floor(x / c) * 100003 + Math.floor(z / c)) || []) if (pointInPoly(x, z, b.p, b.hl)) return b; return null; };
}

/**
 * Place the pieces Furniture.js never had (see the header) through props.F, with colliders and grid points.
 * @param {import('./Props.js').Props} P  @returns {Record<string, number>} counts per piece
 */
export function dressStreets(P) {
  const K = P.kit.pieces, r = P.raster, F = P.F, city = P.city || '', look = streetLook(city), rnd = mulberry32((P.seed * 48271) ^ 0x57ee7);
  const pick = (a) => ({ color: new THREE.Color(a[Math.floor(rnd() * a.length)]) }), bin = () => pick(look.bins || BINS);
  const midtown = city === 'new-york'; // every street a shopping street
  const cnt = {}, bAt = buildingGrid(P.data.buildings || []), docks = [];
  const hydrants = new KeepOut(32);
  for (const h of F.types.get('hydrant') || []) hydrants.add(h.x, h.z, 1, 0, 75, 75);
  // a solid piece's colliders keep off the carriageway (standard 1.11)
  const clear = (t, x, z, yaw, sx = 1) => P.offRoad(pieceBoxes(K[t].meta, x, z, yaw, sx));
  const put = (t, x, z, yaw, o = null, solid = true) => {
    if (!K[t] || P.underDeck(x, z, 1, (K[t].meta.max[1] || 1) + 0.5) || (solid && !clear(t, x, z, yaw, (o && o.sx) || 1))) return false;
    const y = P.baseY(x, z);
    F.add(t, x, y, z, yaw, o); P.grid.add(x, z); cnt[t] = (cnt[t] || 0) + 1;
    if (solid) pieceColliders(P.colliders, K[t].meta, x, y, z, yaw, (o && o.sx) || 1);
    return true;
  };
  const free = (x, z, rb, gap) => P.spot(x, z, rb, gap) && !P.treeGrid.near(x, z, 1.2) && !P.poleGrid.near(x, z, 1.0);
  const paved = (x, z, rb) => !r || (!(r.get(x, z) & (RBIT.ROAD | RBIT.SERVICE | RBIT.WATER)) && !r.any(x, z, rb, RBIT.BUILDING));
  const bays = new KeepOut(); // the car parks' bays that count (P.lots): no module run stands in one
  for (const L of P.lots || []) for (const q of L.stalls) if (q.ok) bays.add(q.x, q.z, L.u[0], L.u[1], GROUND.stall.w / 2, GROUND.stall.d / 2);
  /**
   * A run of a module piece along (ux, uz) for length L, its street side (-Z) toward (nx, nz), its origin line through
   * (x, z); each module's footprint is tested at its start, middle and end (test, or: paved, clear of other pieces,
   * keep-out areas and bays, its faces within 5 cm); whole: all or nothing.
   */
  const run = (t, x, z, ux, uz, L, nx, nz, test = null, whole = false) => {
    const p = K[t]; if (!p) return 0;
    const M = p.meta, ml = M.L || M.max[0] - M.min[0], n = Math.floor(L / ml);
    const fwd = uz * nx - ux * nz > 0, yaw = fwd ? yawX(ux, uz) : yawX(-ux, -uz);
    const zc = -(M.min[2] + M.max[2]) / 2, hd = (M.max[2] - M.min[2]) / 2; // footprint centre: zc m toward the street side
    const e = Math.max(0, hd - 0.05), ok = test || ((qx, qz) => paved(qx, qz, Math.max(0.1, hd - 0.2)) && !P.grid.near(qx, qz, hd + 0.4) && !P.keep.hit(qx, qz) && !bays.hit(qx + nx * e, qz + nz * e) && !bays.hit(qx - nx * e, qz - nz * e));
    const c = (a) => [x + ux * a + nx * zc, z + uz * a + nz * zc], org = (k) => (fwd ? k : k + 1) * ml;
    const good = []; // and each module's origin (where the instance stands, on the ground there) off the road, its boxes off the carriageway
    for (let k = 0; k < n; k++) good.push([k, k + 0.5, k + 1].every((f) => ok(...c(f * ml))) && !(r && r.get(x + ux * org(k), z + uz * org(k)) & (RBIT.ROAD | RBIT.SERVICE)) && clear(t, x + ux * org(k), z + uz * org(k), yaw));
    if (!n || (whole && good.includes(false))) return 0;
    let placed = 0;
    for (let k = 0; k < n; k++) {
      const a = org(k);
      if (good[k] && put(t, x + ux * a, z + uz * a, yaw)) { P.grid.add(...c((k + 0.5) * ml)); placed++; }
    }
    return placed;
  };
  // tall things a sidewalk shed must keep clear of (its deck is about 3 m up)
  const tall = new KeepOut(16);
  for (const t of ['cobra', 'cobraRes', 'pathOfGold', 'doubleGlobe', 'acorn', 'mastPole', 'pedPole', 'utilityPole', 'utilityPoleTx', 'shelter']) for (const it of F.types.get(t) || []) tall.add(it.x, it.z, 1, 0, 1.2, 1.2);
  const shedOk = (qx, qz) => paved(qx, qz, 1.0) && !tall.hit(qx, qz) && !P.poleGrid.near(qx, qz, 2.2) && !P.treeGrid.near(qx, qz, 2.2) && !P.keep.hit(qx, qz);

  for (const R of P.net.list) {
    const st = R.st;
    if (R.filler || R.bridge || st.minor || !(st.sidewalk > 0)) continue;
    const L = R.pp.L, hw = st.hw, sw = st.sidewalk, base = st.base;
    const drivable = base !== 'service' && base !== 'busway', busy = /^(primary|secondary|tertiary)$/.test(base);
    const commercial = busy || base === 'unclassified' || midtown;
    const at = (s, lat) => { const [x, z, dx, dz] = samplePolyline(R.pts, R.pp, Math.max(0, Math.min(L, s))); return { x: x - dz * lat, z: z + dx * lat, dx, dz }; };
    /** The building line across the walk from c (on the centre line) toward (nx, nz): its distance, or 0 (none: open ground). */
    const line = (c, nx, nz, open = false) => {
      let d = hw + 1.0;
      for (; r && d <= hw + sw + 7.6; d += 0.4) {
        const v = r.get(c.x + nx * d, c.z + nz * d);
        if (v & RBIT.BUILDING) return d;
        if (!(v & RBIT.SIDEWALK) || (v & (RBIT.ROAD | RBIT.SERVICE))) break;
      }
      return open ? d : 0;
    };
    const ints = R.ints.map((it) => [it.s, Math.abs(it.r)]).sort((a, b) => a[0] - b[0]);
    const bounds = [[0, 0], ...ints, [L, 0]];
    for (const side of [-1, 1]) {
      const toRoad = (p) => yawNegZ(side * p.dz, -side * p.dx), away = (p) => yawNegZ(-side * p.dz, side * p.dx);
      // ---- per block face: hydrants, a pay station
      for (let k = 0; k + 1 < bounds.length; k++) {
        const s0 = bounds[k][0] + bounds[k][1] + 5.2, s1 = bounds[k + 1][0] - bounds[k + 1][1] - 5.2;
        if (s1 - s0 < 8) continue;
        if (drivable) for (let s = s0 + rnd() * 6; s < s1; s += 90 + rnd() * 60) {
          const p = at(s, side * (hw + 0.6));
          if (hydrants.hit(p.x, p.z) || !free(p.x, p.z, 0.3, 0.9)) continue;
          if (put('hydrant', p.x, p.z, toRoad(p))) hydrants.add(p.x, p.z, 1, 0, 75, 75);
        }
        if (busy && st.parkW > 0 && s1 - s0 > 40 && rnd() < 0.6) for (const u of [0.5, 0.35, 0.65]) {
          const p = at(s0 + (s1 - s0) * u, side * (hw + 0.6));
          if (free(p.x, p.z, 0.4, 1.2) && put('payStation', p.x, p.z, away(p))) break;
        }
        // a loading zone on most block faces with a parking lane (all of Midtown's): its pole 0.6 m behind the kerb, the
        // plate toward oncoming traffic
        if (drivable && ((busy && st.parkW > 0) || midtown) && s1 - s0 > 30 && rnd() < 0.55) {
          const p = at(s0 + (s1 - s0) * (0.2 + rnd() * 0.6), side * (hw + 0.6));
          if (free(p.x, p.z, 0.25, 1.0)) put('loadingZonePole', p.x, p.z, yawFace(-side * p.dx, -side * p.dz));
        }
      }
      // ---- frontage: walk the block, read the building behind the walk
      for (let s = 6 + rnd() * 10; s < L - 6; s += 9 + rnd() * 8) {
        let near = false;
        for (const [js, jr] of ints) if (Math.abs(js - s) < jr + 5) near = true;
        if (near) continue;
        const c = at(s, 0), nx = -c.dz * side, nz = c.dx * side;
        const bl = line(c, nx, nz);
        const b = bl ? bAt(c.x + nx * (bl + 0.6), c.z + nz * (bl + 0.6)) : null;
        const use = b ? b.t || 'yes' : '', home = /^(apartments|house|residential|terrace|detached|dormitory)$/.test(use);
        const shop = SHOP.test(use) || (use === 'yes' && busy) || (midtown && !!b && (busy || !home)); // Midtown: shops on nearly every ground floor
        const room = bl ? bl - (hw + 1.1) : 0, P2 = (d, t = 0) => [c.x + nx * d + c.dx * t, c.z + nz * d + c.dz * t];
        // a run of a module piece along the building line, its back `gap` m off the wall
        const wallRun = (t, gap, t0, len, test, whole) => { const [x, z] = P2(bl - gap - K[t].meta.max[2], t0); return run(t, x, z, c.dx, c.dz, len, -nx, -nz, test, whole); };
        const u = rnd();
        if (shop && commercial) {
          if (u < 0.22) { const q = at(s, side * (hw + 0.65)); if (free(q.x, q.z, 0.35, 1.0)) put('trashCan', q.x, q.z, rnd() * 6.28, { color: new THREE.Color(rnd() < 0.8 ? 0x14402a : 0x1b1d1f) }); }
          else if (u < 0.34) for (const t of [-0.45, 0.45]) { const q = at(s + t, side * (hw + 0.7)); if (free(q.x, q.z, 0.3, 0.6)) put('bikeRackU', q.x, q.z, yawX(nx, nz), null, false); }
          else if (u < 0.5 && room >= 3.6) { const [x, z] = P2(bl - 1.5); if (free(x, z, 0.4, 1.6)) put('cafeUmbrella', x, z, yawX(c.dx, c.dz) + (rnd() - 0.5) * 0.4); }
          else if (u < 0.56 && city === 'atlanta' && room >= 3.2 && b && (b.h || 0) > 20 && K.brickPlanterWall) wallRun('brickPlanterWall', 0.3, -2.4, 4.8 + (rnd() < 0.5 ? 2.4 : 0));
          // a bike-share row along the kerb (docks' heads to the street), its kiosk at the end, map to the walk; 250 m apart
          else if (u < 0.62 && busy && room >= 3.0 && K.bikeDock && !docks.some((d) => (d[0] - c.x) ** 2 + (d[1] - c.z) ** 2 < 250 * 250)) {
            const len = (6 + Math.floor(rnd() * 5)) * 0.75, [x, z] = P2(hw + 0.9), [kx, kz] = P2(hw + 0.95, len + 0.8);
            if (free(kx, kz, 0.3, 0.6) && run('bikeDock', x, z, c.dx, c.dz, len, -nx, -nz, (qx, qz) => free(qx, qz, 0.15, 0.5), true)) { put('bikeDockKiosk', kx, kz, yawNegZ(nx, nz)); docks.push([c.x, c.z]); }
          }
          // New York at night: bags out for collection against the wall
          else if (u < 0.68 && midtown && room >= 2.0) { const [x, z] = P2(bl - 0.45); if (free(x, z, 0.2, 0.9)) put('rubbishBags', x, z, yawX(c.dx, c.dz) + (rnd() < 0.5 ? 0 : Math.PI), null, false); }
        }
        if (b && (b.h || 0) > TALL && room >= 1.0 && rnd() < 0.18) {
          const [x, z] = P2(bl - 0.03, (rnd() - 0.5) * 3);
          if (P.spot(x, z, 0, 0.8) && !P.grid.near(x, z, 0.8)) put('standpipe', x, z, yawFace(nx, nz), null, false);
        }
        // New York: sidewalk sheds in front of works and many towers under repair (six or three modules, wall to kerb side)
        if (midtown && K.sidewalkShed && b && !b._shed && (b.t === 'construction' || ((b.h || 0) > 25 && rnd() < 0.2)) && bl - hw >= 3.3) {
          b._shed = 1;
          if (wallRun('sidewalkShed', 0.02, -9.1, 18.3, shedOk, true) || wallRun('sidewalkShed', 0.02, -4.5, 9.15, shedOk, true)) { cnt.shedRuns = (cnt.shedRuns || 0) + 1; b._shed = 2; }
        }
        // a building site without a shed: a row of barricades along its frontage, the walk beside it left open
        if (b && b.t === 'construction' && b._shed !== 2 && !b._works && room >= 1.5) {
          b._works = true;
          for (let t = -2.5; t <= 2.5; t += 1.25) { const [x, z] = P2(bl - 0.7, t); if (free(x, z, 0.3, 0.5)) put('barricade', x, z, yawX(c.dx, c.dz)); }
        }
        if (home && base === 'residential' && rnd() < 0.08) { const q = at(s, side * (hw + sw - 0.35)); if (free(q.x, q.z, 0.3, 1.0)) put('pedestalTelecom', q.x, q.z, away(q)); }
        // collection day: a house's wheeled bins at the kerb, lids opening to the street
        if (home && base === 'residential' && rnd() < 0.12) for (const t of [0, 0.75]) { const q = at(s + t, side * (hw + 0.45)); if (free(q.x, q.z, 0.3, 0.5)) put('wheeledBin', q.x, q.z, toRoad(q) + (rnd() - 0.5) * 0.3, bin()); }
      }
    }
    // ---- New York: newsstands and subway entrances near corners of wide streets, at the kerb, the walk left clear
    if (midtown && busy) for (const [js, jr] of ints) {
      const u = rnd(), side = rnd() < 0.5 ? -1 : 1, ds = rnd() < 0.5 ? -1 : 1;
      const walk = (s) => { const c = at(s, 0); return line(c, -c.dz * side, c.dx * side, true) - hw; }; // kerb to building line
      const kerb = (s) => { const q = at(s, side * (hw + 0.7)); return !P.grid.near(q.x, q.z, 0.55) && !P.poleGrid.near(q.x, q.z, 0.6) && !P.treeGrid.near(q.x, q.z, 0.9); }; // its kerb side clear (hydrants, poles)
      // a newsstand: its back to the kerb 0.5 m in, the window toward the walk
      if (u < 0.25 && walk(js + ds * (jr + 9)) >= 4.6) {
        const s = js + ds * (jr + 9), p = at(s, side * (hw + 1.55));
        if (s > 4 && s < L - 4 && [-2.2, -1.6, 0, 1.6, 2.2].every((t) => { const q = at(s + t, side * (hw + 1.55)); return free(q.x, q.z, 0.6, t ? 0.9 : 2.5) && kerb(s + t); })) put('newsstand', p.x, p.z, yawNegZ(-side * p.dz, side * p.dx));
      // a subway stair: its long side along the kerb 0.6 m in, open toward the corner
      } else if (u < 0.5 && K.subwayEntrance && walk(js + ds * (jr + 9.5)) >= 5.0) {
        const s = js + ds * (jr + 9.5), p = at(s, side * (hw + 1.8));
        if (s > 6 && s < L - 6 && [-3.4, -2.6, -1.3, 0, 1.3, 2.6, 3.4].every((t) => { const q = at(s + t, side * (hw + 1.8)); return free(q.x, q.z, 1.1, t ? 1.0 : 3.0) && kerb(s + t); })) {
          put('subwayEntrance', p.x, p.z, yawFace(-ds * p.dx, -ds * p.dz));
          for (const t of [-2.6, -1.3, 1.3, 2.6]) { const q = at(s + t, side * (hw + 1.8)); P.grid.add(q.x, q.z); }
        }
      }
    }
  }

  // ---- signalled junctions: a telecom cabinet near one corner, on a street that leads away from it
  const cab = new KeepOut(32);
  for (const R of P.net.list) {
    const st = R.st;
    if (R.filler || R.bridge || st.minor || !(st.sidewalk > 1.5)) continue;
    for (const it of R.ints) {
      const [cx, cz, dx, dz] = samplePolyline(R.pts, R.pp, it.s);
      if (!P.sigGrid || !P.sigGrid.near(cx, cz, 20) || cab.hit(cx, cz)) continue;
      const ds = rnd() < 0.5 ? -1 : 1, side = rnd() < 0.5 ? -1 : 1, s = it.s + ds * (it.r + 6.5 + rnd() * 3);
      if (s < 2 || s > R.pp.L - 2) continue;
      const [x, z, ux, uz] = samplePolyline(R.pts, R.pp, s), lat = side * (st.hw + 0.85), px = x - uz * lat, pz = z + ux * lat;
      if (!free(px, pz, 0.5, 1.4)) continue;
      if (put('cabinetTelecom', px, pz, yawNegZ(-side * uz, side * ux))) cab.add(cx, cz, 1, 0, 25, 25);
    }
  }

  // ---- bus stops: a bin beside each shelter; flag, bench and bin between them on busy streets
  for (const q of P.stops || []) {
    const e = (q.hl || 2) + 1, x = q.x + q.tx * e - q.tz * 0.3, z = q.z + q.tz * e + q.tx * 0.3; // past the shelter's downstream end, a little back from the kerb
    if (free(x, z, 0.35, 0.9)) put('trashCan', x, z, 0, { color: new THREE.Color(0x14402a) });
  }
  for (const R of P.net.list) {
    const st = R.st;
    if (R.filler || R.bridge || st.minor || !(st.sidewalk >= 2.2) || !/^(primary|secondary|tertiary)$/.test(st.base)) continue;
    for (const dir of st.oneway ? [1] : [1, -1]) for (let s = 80 + rnd() * 60; s < R.pp.L - 20; s += 260 + rnd() * 80) {
      let [di, ri] = [Infinity, 0];
      for (const it of R.ints) if (Math.abs(it.s - s) < di) { di = Math.abs(it.s - s); ri = Math.abs(it.r); }
      if (di < ri + 8) continue;
      const [x, z, dx, dz] = samplePolyline(R.pts, R.pp, s), tx = dx * dir, tz = dz * dir, lat = dir * (st.hw + 0.6);
      const px = x - dz * lat, pz = z + dx * lat;
      if ((P.stops || []).some((o) => (o.x - px) ** 2 + (o.z - pz) ** 2 < 200 * 200) || !free(px, pz, 0.3, 1.2)) continue;
      if (!put('busStopPole', px, pz, yawX(tx, tz))) continue;
      P.stops.push({ x: px, z: pz, name: R.name || '', tx, tz });
      P.keep.add(px - tx * 6, pz - tz * 6, tx, tz, 7, 0.9); // the boarding strip behind the flag
      const lb = dir * (st.hw + st.sidewalk * 0.7), bx = x - dz * lb - tx * 4, bz = z + dx * lb - tz * 4;
      if (st.sidewalk >= 3 && P.spot(bx, bz, 0.45, 1.6)) put(look.bench || 'bench', bx, bz, yawNegZ(dz * dir, -dx * dir), look.benchColors ? pick(look.benchColors) : null);
      const cx = bx - tx * 1.6, cz = bz - tz * 1.6;
      if (free(cx, cz, 0.35, 0.9)) put('trashCan', cx, cz, 0, { color: new THREE.Color(0x14402a) });
    }
  }

  // ---- plazas: bollards along the edges that face a road
  for (const pl of P.data.plazas || []) {
    const p = pl && pl.p; if (!p || p.length < 3 || !r) continue;
    let n = 0;
    for (let i = 0; i < p.length && n < 24; i++) {
      const a = p[i], b = p[(i + 1) % p.length], ex = b[0] - a[0], ez = b[1] - a[1], l = Math.hypot(ex, ez);
      if (l < 3) continue;
      const ux = ex / l, uz = ez / l; let nx = uz, nz = -ux;
      if (pointInPoly((a[0] + b[0]) / 2 + nx * 0.5, (a[1] + b[1]) / 2 + nz * 0.5, p)) { nx = -nx; nz = -nz; }
      if (!r.any((a[0] + b[0]) / 2 + nx * 3, (a[1] + b[1]) / 2 + nz * 3, 1.5, RBIT.ROAD)) continue;
      for (let t = 0.8; t < l - 0.5 && n < 24; t += 1.6) {
        const x = a[0] + ux * t - nx * 0.5, z = a[1] + uz * t - nz * 0.5;
        if (P.spot(x, z, 0.15, 1.2, false) && put('bollard', x, z, 0)) n++;
      }
    }
  }

  // ---- Chicago: concrete planters down the medians of divided streets (two one-way carriageways with ground between
  // them as wide as a planter and 0.35 m each side, along its whole length), on the median's middle line, clear of the
  // junctions, lamps and trees standing there
  const MP = look.median && K[look.median];
  if (MP) {
    const len = MP.meta.max[0] - MP.meta.min[0], need = MP.meta.max[2] - MP.meta.min[2] + 0.7;
    /** The ground left of a carriageway up to the next one, which runs the other way: [its edge, the other's] in m from the centre line, or null. */
    const median = (R, s) => {
      const [x, z, dx, dz] = samplePolyline(R.pts, R.pp, s), hw = R.st.hw;
      for (let d = hw + 0.25; d < hw + 12; d += 0.25) {
        const qx = x + dz * d, qz = z - dx * d, v = r.get(qx, qz);
        if (v & (RBIT.BUILDING | RBIT.WATER)) return null;
        if (!(v & (RBIT.ROAD | RBIT.SERVICE))) continue;
        let opp = false;
        P.net.segHash.forEachNear(qx + dz * 0.5, qz - dx * 0.5, 0, (sg) => { if (sg.road !== R && sg.road.st.oneway && (sg.bx - sg.ax) * dx + (sg.bz - sg.az) * dz < 0) opp = true; });
        return opp ? [hw, d] : null;
      }
      return null;
    };
    for (const R of P.net.list) {
      const st = R.st;
      if (R.filler || R.bridge || st.minor || !st.oneway || !/^(primary|secondary|tertiary)$/.test(st.base)) continue;
      for (let s = 10 + rnd() * 10; s < R.pp.L - 10; s += len + 12 + rnd() * 10) {
        if (R.ints.some((it) => Math.abs(it.s - s) < Math.abs(it.r) + 12 + len / 2)) continue;
        const m = [s - len / 2, s, s + len / 2].map((u) => median(R, u));
        if (m.some((q) => !q || q[1] - q[0] < need)) continue;
        const [x, z, dx, dz] = samplePolyline(R.pts, R.pp, s), c = (m[1][0] + m[1][1]) / 2, px = x + dz * c, pz = z - dx * c;
        const along = [-0.5, -0.25, 0, 0.25, 0.5].map((f) => [px + dx * len * f, pz + dz * len * f]);
        if (along.some(([qx, qz]) => P.keep.hit(qx, qz) || P.grid.near(qx, qz, 1.1) || P.treeGrid.near(qx, qz, 1.4) || P.poleGrid.near(qx, qz, 1.1))) continue;
        if (put(look.median, px, pz, yawX(dx, dz))) for (const q of along) P.grid.add(...q);
      }
    }
  }

  // ---- Chicago: an ornate iron railing on the river's edge beside a street (the top of its wall): from each side of a
  // street every module's length, across the walk and up to 16 m of open ground to the water; the edge points of a run
  // of at least four joined by modules stretched to the gap, off decks and roads
  const RP = look.river && K[look.river];
  if (RP) {
    const ml = RP.meta.L || 2.4;
    for (const R of P.net.list) {
      const st = R.st;
      if (R.filler || R.bridge || st.minor || /^(motorway|trunk)/.test(st.base) || !(st.sidewalk > 0)) continue;
      for (const side of [-1, 1]) {
        const edge = [];
        for (let s = 0; s <= R.pp.L; s += ml) {
          const [x, z, dx, dz] = samplePolyline(R.pts, R.pp, s), nx = -dz * side, nz = dx * side;
          let e = null;
          for (let d = st.hw + 0.5; d < st.hw + st.sidewalk + 16; d += 0.25) {
            const v = r.get(x + nx * d, z + nz * d);
            if (v & RBIT.WATER) { e = [x + nx * (d - 0.4), z + nz * (d - 0.4)]; break; }
            if (v & (RBIT.ROAD | RBIT.SERVICE | RBIT.BUILDING)) break;
          }
          edge.push(e);
        }
        for (let i = 0; i + 1 < edge.length; i++) {
          let n = 0; while (edge[i + n]) n++;
          if (n >= 4) for (let k = i; k + 1 < i + n; k++) {
            const [ax, az] = edge[k], ex = edge[k + 1][0] - ax, ez = edge[k + 1][1] - az, l = Math.hypot(ex, ez), mx = ax + ex / 2, mz = az + ez / 2;
            const off = [[ax, az], [mx, mz], edge[k + 1]].every(([qx, qz]) => !(r.get(qx, qz) & (RBIT.ROAD | RBIT.SERVICE)) && !P.keep.hit(qx, qz));
            if (l > 0.5 && l < ml * 1.6 && off && !P.grid.near(mx, mz, 0.9) && put(look.river, ax, az, yawX(ex / l, ez / l), { sx: l / ml })) P.grid.add(mx, mz);
          }
          i += n;
        }
      }
    }
  }

  // ---- parking lots: a fence or low wall along the street edges, lot lights in big lots, and in one lot in two a
  // dumpster on an edge that backs onto a building (its service side), its front into the lot, a wheeled bin beside it
  // A lot laid out in bays (P.lots, Ground.js layoutLot: one layout or more, each rows along u, its strips of bays and
  // aisles across v from v0) has its lights on the head lines between back-to-back rows (else just past a layout's
  // outer heads), on a bay line, never in a bay or an aisle, and its dumpster and bins off the bays, aisles and the
  // cross aisles at the rows' ends.
  const fence = look.fence || null, S = GROUND.stall, MOD = 2 * S.d + S.aisle;
  const yard = (x, z, rb) => !r.any(x, z, rb, RBIT.BUILDING | RBIT.ROAD | RBIT.SERVICE | RBIT.WATER | RBIT.SIDEWALK) && !P.grid.near(x, z, rb + 0.6) && !P.treeGrid.near(x, z, rb + 0.6) && !P.poleGrid.near(x, z, rb + 0.4) && !P.keep.hit(x, z);
  const inBays = (Ls, x, z, rb, ends = S.end) => Ls.some((L) => {
    const pu = x * L.u[0] + z * L.u[1], pv = x * L.v[0] + z * L.v[1] - L.v0;
    return pu > L.ext[0] - ends - rb && pu < L.ext[1] + ends + rb && L.strips.some(([a, b]) => pv > a - rb && pv < b + rb);
  });
  const layouts = (P.lots || []).map((o) => ({ o, b: ringBounds(o.stalls.filter((q) => q.ok).map((q) => [q.x, q.z])) })); // (each layout's bays, their box)
  for (const lot of P.data.parking || []) {
    const p = lot && lot.p; if (!p || p.length < 3 || !r) continue;
    const pb = ringBounds(p), Ls = [];
    for (const { o, b } of layouts) if (b.minX < pb.maxX + 1 && b.maxX > pb.minX - 1 && b.minZ < pb.maxZ + 1 && b.maxZ > pb.minZ - 1 && o.stalls.some((q) => q.ok && pointInPoly(q.x, q.z, p))) Ls.push(o);
    const h = Math.abs(signedArea(p)), kind = fence || ['lowWall', 'fenceChainlink', 'hedge'][Math.floor(rnd() * 3)];
    if (rnd() < 0.5 && !lot.open) for (let i = 0; i < p.length; i++) { // half the lots open to the street, and any marked so
      const a = p[i], b = p[(i + 1) % p.length], ex = b[0] - a[0], ez = b[1] - a[1], l = Math.hypot(ex, ez);
      if (l < 4) continue;
      const ux = ex / l, uz = ez / l; let nx = uz, nz = -ux;
      const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      if (pointInPoly(mx + nx * 0.5, mz + nz * 0.5, p)) { nx = -nx; nz = -nz; }
      if (!r.any(mx + nx * 2.5, mz + nz * 2.5, 2, RBIT.SIDEWALK | RBIT.ROAD) || !K[kind]) continue; // not a street edge
      // on the outline, its lot side 0.1 m out: the bays are laid out up to the outline (standard 7.8); behind the kerb
      // where the outline runs into the street (standard 1.11): back as far as its street face reaches in, and the
      // boxes' bulge (1 m slices, turned)
      const out = K[kind].meta.max[2] + 0.1, face = out - K[kind].meta.min[2];
      let back = 0;
      for (let t = 0.6; t <= l - 0.6; t += 0.5) back = Math.max(back, P.intoRoad(a[0] + ux * t + nx * face, a[1] + uz * t + nz * face));
      if (back > 0) back = Math.min(2, back + Math.abs(ux * uz) + 0.05);
      const x0 = a[0] + ux * 0.6 + nx * (out - back), z0 = a[1] + uz * 0.6 + nz * (out - back);
      run(kind, x0, z0, ux, uz, l - 1.2, nx, nz);
    }
    const light = (x, z) => { if (pointInPoly(x, z, p) && P.spot(x, z, 1, 6, false) && !r.any(x, z, 1.5, RBIT.ROAD)) put('lotLight', x, z, rnd() * 6.28); };
    if (h > 3000 && K.lotLight && Ls.length) {
      for (const L of Ls) {
        const heads = [], n = Math.round(L.len / S.w), step = Math.round(34 / S.w);
        for (let m = 1; m < Math.floor(L.used / MOD); m++) heads.push(m * MOD);
        if (!heads.length) heads.push(-0.6, L.used + 0.6);
        for (const hv of heads) for (let k = Math.min(6, n >> 1); k <= n; k += step) {
          const pu = L.u0 + k * S.w, at = (v) => [L.u[0] * pu + L.v[0] * (L.v0 + v), L.u[1] * pu + L.v[1] * (L.v0 + v)];
          let [x, z] = at(hv);
          // past an outer head but in the next layout's bays: back on this layout's head line, at a bay corner
          if ((hv < 0 || hv > L.used) && inBays(Ls, x, z, -0.05, 0)) [x, z] = at(hv < 0 ? 0 : L.used);
          if (!inBays(Ls, x, z, -0.05, 0)) light(x, z); // a head line is the edge of two strips, inside neither
        }
      }
    } else if (h > 3000 && K.lotLight) {
      const bb = ringBounds(p);
      for (let x = bb.minX + 16; x < bb.maxX - 8; x += 34) for (let z = bb.minZ + 16; z < bb.maxZ - 8; z += 34) light(x, z);
    }
    if (K.dumpster && rnd() < 0.5) for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length], ex = b[0] - a[0], ez = b[1] - a[1], l = Math.hypot(ex, ez);
      if (l < 6) continue;
      const ux = ex / l, uz = ez / l, t = l * (0.25 + rnd() * 0.5), mx = a[0] + ux * t, mz = a[1] + uz * t;
      let nx = uz, nz = -ux; // out of the lot
      if (pointInPoly(mx + nx * 0.5, mz + nz * 0.5, p)) { nx = -nx; nz = -nz; }
      const x = mx - nx * 1.3, z = mz - nz * 1.3, yaw = yawNegZ(-nx, -nz);
      if (!r.any(mx + nx * 1.5, mz + nz * 1.5, 1, RBIT.BUILDING) || !pointInPoly(x, z, p) || !yard(x, z, 0.85) || inBays(Ls, x, z, 1.0) || !put('dumpster', x, z, yaw)) continue;
      for (const s of [-1.75, 1.75]) {
        const bx = x + ux * s + nx * 0.36, bz = z + uz * s + nz * 0.36; // backs in line with the dumpster's
        if (rnd() < 0.55 && pointInPoly(bx, bz, p) && yard(bx, bz, 0.42) && !inBays(Ls, bx, bz, 0.42)) put('wheeledBin', bx, bz, yaw + (rnd() - 0.5) * 0.4, bin());
      }
      break;
    }
  }

  // ---- sidewalk trees (their trunks come up through the paving): a grate square to the kerb, a guard on it in New York
  // and Chicago; Miami: a concrete ring round the trunk where the walk is 3 m or wider and the ring clears the kerb
  // and the furniture round it
  for (const a of P.treeGrid.m.values()) for (let i = 0; i < a.length; i += 2) {
    const x = a[i], z = a[i + 1];
    if (!r || !(r.get(x, z) & RBIT.SIDEWALK) || r.any(x, z, 0.62, RBIT.ROAD | RBIT.SERVICE) || P.keep.hit(x, z) || P.underDeck(x, z, 1, 2)) continue;
    let near = null, best = Infinity; // the nearest carriageway
    P.net.segHash.forEachNear(x, z, 8, (sg, t, lat) => { const d = Math.abs(lat) - sg.hw; if (d < best) { best = d; near = sg; } });
    if (!near) continue;
    const yaw = yawX(near.bx - near.ax, near.bz - near.az);
    if (look.ring && near.road && near.road.st.sidewalk >= 3 && !r.any(x, z, 0.9, RBIT.ROAD | RBIT.SERVICE) && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([u, v]) => !P.grid.near(x + u, z + v, 0.45)) && put(look.ring, x, z, yaw)) continue;
    const y = P.baseY(x, z);
    for (const t of look.guards && rnd() < 0.4 ? ['treeGrate', 'treeGuard'] : ['treeGrate']) if (K[t]) { F.add(t, x, y, z, yaw); cnt[t] = (cnt[t] || 0) + 1; }
  }
  return cnt;
}
