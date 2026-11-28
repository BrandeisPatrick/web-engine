// Storefronts: the street level of a MapWorld city as real geometry, streamed around the camera. A MapWorld plugin:
//
//   import { MapWorld, storefronts } from '@vibe/engine/world';
//   new MapWorld({ ..., buildings: { style: { ..., storeDressing: false } }, plugins: [storefronts({ radius: 220 })] });
//   world.storefronts -> the Storefronts instance (group, material, atlas, stats(), counts)
//
// What it builds, on every street-facing wall (the builder's own test: road or sidewalk 4.5 m out, MapWorld's raster)
// of the buildings the engine builds (generic and described; footprints claimed by a game's plugin, `_lm`, are left
// alone) within `radius` of the camera:
//   shop fronts   where the building's style has one (buildingStyle().store, the same seeded pick the builder makes),
//                 a map POI (a shop / amenity node within 8 m of the wall) says there is one, or, without map POIs,
//                 on a share (`shops`) of the other street walls of mid-rise offices, apartments and masonry: a stone pilaster
//                 between bays, a stall riser with a polished cap, glazing bars and a transom over the shop's interior
//                 (an interior-mapped room behind the glass by category: shelves and goods, tables, a counter, a bar
//                 with bottles, rails of clothes, lit ceiling panels), a recessed doorway (returns, threshold, a framed
//                 glass door with a kick plate and a push bar), a fascia board with a moulded cap, the shop's sign
//                 (Signage.js atlas: invented names by category, or the POI's real name) and two downlights in its
//                 soffit, a striped or plain retractable awning on folding arms now and then, a blade sign on brackets;
//   closed        a roller shutter (housing, guide rails, slats, bottom rail with a handle and padlocks), an empty
//                 shop FOR LEASE, a steel service door with a louvre and a caged bulkhead light, a loading-dock
//                 shutter with bumper posts on the big blocks, a narrow street door to the floors above;
//   lobbies       on the widest street wall of office, hotel and apartment buildings (or at a map entrance node
//                 tagged main): stone portal piers and lintel, a cantilevered canopy with a bronze edge, downlights
//                 and tie rods, a revolving door or a pair of bronze-framed glass doors, glazed side lights onto a lit
//                 lobby, a plaque; smaller buildings get a framed entry door with a lamp and a number plaque;
//   offices       the other street walls of office towers: stone piers on a granite plinth, tall glass onto a lit
//                 lobby between them, a transom, a head band, sconces (the lobby entrance cut into it);
//   the wall      a granite base course on plain street walls, wall lights (gooseneck lamps over shop fronts,
//                 sconces by doors), standpipe connections on tall blocks, drainpipes on low ones, louvred vents,
//                 a few security cameras;
//   described     (BuildingDescriptors.js) ground use retail: shop fronts on the street walls at the descriptor's
//                 ground-floor height; lobby: wall lamps and a plaque by the builder's entrance canopy; parking decks:
//                 a PARKING blade sign and a height bar at the entrance.
// Floor heights come from the builder's own style pick (buildingStyle): under the facade grammar (style.grammar) the
// ground floor is facadePlan(st, h).gH and the fronts keep between its piers (grammarCols: solid corner piers, a wider
// pier every few bays on long walls); without it, a floor of h / round(h / floorH). Map points (opt-in data, read when present):
// world.pois / data.pois ({ x, z, k: 'shop'|'amenity'|'office'|'tourism', v, n?, a? }) and world.entrances /
// data.entrances ([x, z, t], t = 1 main), in the world or the bake frame (detected from the building raster).
//
// One merged mesh per tile (`cell` m squares of building centroids) on one material: no shadow casting, receives
// shadows; MeshStandardMaterial with vertex colour (sRGB bytes), per-vertex roughness / metalness / glow / pattern
// (aMat), and a per-vertex aux vec4 (half floats) for the patterns that need more: shop glass (the room's local
// coordinates, width, category and seed) and signs (atlas uv, glow, kind). Patterns: slats, stone, fabric, stripes,
// brushed metal, glass with a room behind it, a sign from the atlas. Night (world.atmo.windowGlow): downlights, lamps,
// shop interiors and sign letters light up (uniforms in material.userData.uniforms: uShopDay / uShopNight for the
// interior's light by day / night, uSignDay / uSignNight for the signs).
// Streaming: a TileStreamer of its own (instance.streamer, layer 'storefronts'), updated from the plugin's update with
// the camera: tiles within `radius` of the camera (its height above the ground counted as distance) are built in
// `budgetMs` a frame (at once within `urgentRadius`: start, teleports), freed `keep` m further; instance.busy while
// work is pending (a still waits for it). The engine's own shop-front boards and awnings (Buildings.js storefront())
// stand in the same place: pass buildings.style.storeDressing = false with this plugin (warned once otherwise).
// Seeded and deterministic (per building: its index and name).
import * as THREE from 'three';
import { RBIT } from './RoadNetwork.js';
import { BuildingBuilder, buildingStyle, facadePlan, DEFAULT_BUILDING_STYLE } from './Buildings.js';
import { inferDescriptor, resolveDescriptor } from './BuildingDescriptors.js';
import { TileStreamer } from './TileStreamer.js';
import { mulberry32, hashStr, clamp } from './geom.js';
import { buildShopSignAtlas, signCategory, CATEGORY_INTERIOR, CATEGORY_BLADE, SHOP_SIGNS } from './Signage.js';

/** Plugin defaults (storefronts(options)). */
export const STOREFRONT_DEFAULTS = {
  radius: 220,     // m: tiles within this of the camera are built (phones: ~150)
  keep: 40,        // m: hysteresis before a tile is freed
  cell: 96,        // m: tile size (building centroids)
  atlasSize: 2048, // sign atlas (1024 on phones)
  shops: 0.3,      // share of other street walls of mid-rise offices / apartments / masonry with shop fronts anyway (no map POIs)
  awnings: 0.45,   // share of open shops with an awning
  blades: 0.14,    // share of shops with a blade sign
  closed: 0.12,    // share of shop bays behind a roller shutter
  lease: 0.05,     // share of empty shops (FOR LEASE)
  clutter: 1,      // share of the wall clutter (standpipes, drainpipes, vents, cameras)
  names: true,     // real names from map POIs on signs
  budgetMs: 1.5,    // build time per frame
  urgentRadius: 90, // m: missing tiles this close are built at once (start, teleports)
  lights: 24,      // at night, the nearest lit fronts as lights of the world's ClusteredLights (world.clustered), 0 = none
  lightIntensity: 14,
  skip: null,      // (building, index) => true: leave this building alone (one the game dresses itself)
  seed: 7151,
};

// ------------------------------------------------------------------ vertex materials
// aMat: x roughness, y metalness, z glow (0..4, emissive = vertex colour x glow, dimmed by day), w pattern
export const PAT = { PLAIN: 0, SLATS: 1, STONE: 2, FABRIC: 3, METAL: 4, STRIPES: 5, GLASS: 6, STRIPES_UNDER: 7, SIGN: 8 };
const MAT = {
  paint: [0.55, 0, 0, PAT.PLAIN], gloss: [0.32, 0, 0, PAT.PLAIN], metal: [0.38, 0.85, 0, PAT.METAL], bronze: [0.32, 0.9, 0, PAT.METAL],
  steel: [0.5, 0.75, 0, PAT.METAL], stone: [0.34, 0, 0, PAT.STONE], rough: [0.85, 0, 0, PAT.STONE], fabric: [0.9, 0, 0, PAT.FABRIC],
  stripes: [0.9, 0, 0, PAT.STRIPES], stripesUnder: [0.9, 0, 0, PAT.STRIPES_UNDER], slats: [0.42, 0.7, 0, PAT.SLATS], louvre: [0.6, 0.5, 0, PAT.SLATS],
  rubber: [0.9, 0, 0, PAT.PLAIN], glass: [0.06, 0, 0, PAT.GLASS], sign: [0.45, 0, 0, PAT.SIGN],
};
const glow = (k) => [0.6, 0, k, PAT.PLAIN];
/** sRGB hex -> [r, g, b] 0..1 (sRGB: the vertex colours are stored as sRGB bytes and decoded in the shader). */
const C = (h) => { const n = parseInt(h.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
const mul = (c, k) => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)];

// shop front palettes (sRGB)
const FRAME = ['#1b1c1d', '#2a2622', '#3b3d3f', '#5a4a36', '#14261c', '#6e7072', '#2b1a14'].map(C);
const RISER = ['#1c1c1c', '#3a3632', '#4c4844', '#2a2d33', '#5a3e2c', '#6d6a64', '#2f3a35'].map(C);
const PILASTER = ['#8a8379', '#6f6a63', '#a29a8c', '#4f4c49', '#b8ae9c', '#7c6a5c'].map(C);
const AWNING = [['#7a1a1a', '#e8e0d0'], ['#1a4a32', '#e8e0d0'], ['#1c2c58', '#e8e0d0'], ['#161616', '#161616'], ['#8a6a24', '#8a6a24'], ['#3a1028', '#e8e0d0'], ['#7a1a1a', '#7a1a1a'], ['#2c5f6a', '#2c5f6a'], ['#c86a1e', '#efe7d6']].map(([a, b]) => [C(a), C(b)]);
const BASE_STONE = ['#55524e', '#6a655e', '#3e3c3a', '#7a7268'].map(C);

/** Interior ids the shop glass shows (Signage.js CATEGORY_INTERIOR). */
export const INTERIOR = { RETAIL: 0, FOOD: 1, CAFE: 2, BAR: 3, GROCERY: 4, PHARMACY: 5, CLOTHES: 6, BANK: 7, SALON: 8, ELECTRONICS: 9, LOBBY: 10, EMPTY: 11, DOOR: 12 };

// ------------------------------------------------------------------ merged geometry
const toHalf = THREE.DataUtils.toHalfFloat;
const NOAUX = [0, 0, 0, 0];
/** Merged geometry with explicit normals (triangles wound to agree with the normal), packed small on output. */
export class StorefrontKit {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.a = []; this.i = []; }
  get tris() { return this.i.length / 3; }
  get verts() { return this.p.length / 3; }
  _v(v, N, col, mat, aux) {
    this.p.push(v[0], v[1], v[2]); this.n.push(N[0], N[1], N[2]); this.c.push(col[0], col[1], col[2]);
    this.m.push(mat[0], mat[1], mat[2], mat[3]); this.a.push(aux[0], aux[1], aux[2], aux[3]);
  }
  /** Quad A B C D (any winding) facing N; aux: null or one vec4 per corner. */
  quad(A, B, C, D, N, col, mat, aux = null) {
    const b = this.p.length / 3;
    this._v(A, N, col, mat, aux ? aux[0] : NOAUX); this._v(B, N, col, mat, aux ? aux[1] : NOAUX); this._v(C, N, col, mat, aux ? aux[2] : NOAUX); this._v(D, N, col, mat, aux ? aux[3] : NOAUX);
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    if (cx * N[0] + cy * N[1] + cz * N[2] >= 0) this.i.push(b, b + 1, b + 2, b, b + 2, b + 3); else this.i.push(b, b + 2, b + 1, b, b + 3, b + 2);
  }
  tri(A, B, C, N, col, mat) {
    const b = this.p.length / 3;
    this._v(A, N, col, mat, NOAUX); this._v(B, N, col, mat, NOAUX); this._v(C, N, col, mat, NOAUX);
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    if (cx * N[0] + cy * N[1] + cz * N[2] >= 0) this.i.push(b, b + 1, b + 2); else this.i.push(b, b + 2, b + 1);
  }
  /**
   * The packed geometry, positions relative to (ox, oy, oz): position f32, normal i8, color u8 (sRGB), aMat u8
   * (x rough, y metal, z glow / 4, w pattern / 255), aAux f16. Null when empty.
   */
  geometry(ox = 0, oy = 0, oz = 0) {
    const nv = this.p.length / 3;
    if (!nv) return null;
    const P = new Float32Array(nv * 3), N = new Int8Array(nv * 3), Cc = new Uint8Array(nv * 3), M = new Uint8Array(nv * 4), A = new Uint16Array(nv * 4);
    for (let v = 0; v < nv; v++) {
      const k = v * 3, q = v * 4;
      P[k] = this.p[k] - ox; P[k + 1] = this.p[k + 1] - oy; P[k + 2] = this.p[k + 2] - oz;
      for (let j = 0; j < 3; j++) { N[k + j] = Math.round(clamp(this.n[k + j], -1, 1) * 127); Cc[k + j] = Math.round(clamp(this.c[k + j], 0, 1) * 255); }
      M[q] = Math.round(clamp(this.m[q], 0, 1) * 255); M[q + 1] = Math.round(clamp(this.m[q + 1], 0, 1) * 255);
      M[q + 2] = Math.round(clamp(this.m[q + 2] / 4, 0, 1) * 255); M[q + 3] = this.m[q + 3];
      for (let j = 0; j < 4; j++) A[q + j] = toHalf(this.a[q + j]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(N, 3, true));
    g.setAttribute('color', new THREE.BufferAttribute(Cc, 3, true));
    g.setAttribute('aMat', new THREE.BufferAttribute(M, 4, true));
    g.setAttribute('aAux', new THREE.Float16BufferAttribute(A, 4));
    g.setIndex(nv > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

// ------------------------------------------------------------------ facade frames and solids
/**
 * Frame of a wall from a to b ([x, z]) with the outward normal (nx, nz): s along the wall (T = (-nz, nx), the
 * direction the glass shader assumes), y up (absolute), o out of the wall. s0 = the s of `a`.
 */
function wallFrame(a, b, nx, nz) {
  const tx = -nz, tz = nx;
  const s0 = 0, L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  // a runs along T: start at whichever end has the smaller projection
  const flip = (b[0] - a[0]) * tx + (b[1] - a[1]) * tz < 0;
  const o = flip ? b : a;
  const P = (s, y, oo) => [o[0] + tx * s + nx * oo, y, o[1] + tz * s + nz * oo];
  return { P, L, s0, flip, ax: o[0], az: o[1], tx, tz, nx, nz, T: [tx, 0, tz], N: [nx, 0, nz], U: [0, 1, 0], mT: [-tx, 0, -tz], mN: [-nx, 0, -nz], mU: [0, -1, 0] };
}
/** Box in a wall frame: s0..s1, y0..y1, o0..o1; faces: f front, t top, b bottom, l / r ends, k back. */
function box(K, F, s0, s1, y0, y1, o0, o1, col, mat, faces = 'ftblr') {
  const { P } = F;
  if (faces.includes('f')) K.quad(P(s0, y0, o1), P(s1, y0, o1), P(s1, y1, o1), P(s0, y1, o1), F.N, col, mat);
  if (faces.includes('k')) K.quad(P(s0, y0, o0), P(s1, y0, o0), P(s1, y1, o0), P(s0, y1, o0), F.mN, col, mat);
  if (faces.includes('t')) K.quad(P(s0, y1, o0), P(s1, y1, o0), P(s1, y1, o1), P(s0, y1, o1), F.U, col, mat);
  if (faces.includes('b')) K.quad(P(s0, y0, o0), P(s1, y0, o0), P(s1, y0, o1), P(s0, y0, o1), F.mU, col, mat);
  if (faces.includes('l')) K.quad(P(s0, y0, o0), P(s0, y0, o1), P(s0, y1, o1), P(s0, y1, o0), F.mT, col, mat);
  if (faces.includes('r')) K.quad(P(s1, y0, o0), P(s1, y0, o1), P(s1, y1, o1), P(s1, y1, o0), F.T, col, mat);
}
/** Square bar of side w between two world points (4 sides, open ends). */
function bar(K, A, B, w, col, mat) {
  const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], L = Math.hypot(d[0], d[1], d[2]) || 1;
  const e = [d[0] / L, d[1] / L, d[2] / L];
  let u = Math.abs(e[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let s = [e[1] * u[2] - e[2] * u[1], e[2] * u[0] - e[0] * u[2], e[0] * u[1] - e[1] * u[0]]; const sl = Math.hypot(s[0], s[1], s[2]); s = [s[0] / sl, s[1] / sl, s[2] / sl];
  u = [s[1] * e[2] - s[2] * e[1], s[2] * e[0] - s[0] * e[2], s[0] * e[1] - s[1] * e[0]];
  const h = w / 2, off = (a, b) => [(a[0] + b[0]) * h, (a[1] + b[1]) * h, (a[2] + b[2]) * h];
  const ns = [-s[0], -s[1], -s[2]], nu = [-u[0], -u[1], -u[2]];
  const corners = [off(s, u), off(ns, u), off(ns, nu), off(s, nu)];
  for (let k = 0; k < 4; k++) {
    const c0 = corners[k], c1 = corners[(k + 1) % 4], nn = [c0[0] + c1[0], c0[1] + c1[1], c0[2] + c1[2]], nl = Math.hypot(nn[0], nn[1], nn[2]) || 1;
    K.quad([A[0] + c0[0], A[1] + c0[1], A[2] + c0[2]], [A[0] + c1[0], A[1] + c1[1], A[2] + c1[2]], [B[0] + c1[0], B[1] + c1[1], B[2] + c1[2]], [B[0] + c0[0], B[1] + c0[1], B[2] + c0[2]], [nn[0] / nl, nn[1] / nl, nn[2] / nl], col, mat);
  }
}
/** Vertical cylinder (arc a0..a1, 0 = the wall normal) at (cs, co) in a wall frame, open ends unless capTop. */
function cyl(K, F, cs, co, y0, y1, r, n, col, mat, a0 = 0, a1 = Math.PI * 2, capTop = false) {
  const { P } = F;
  const at = (a, y) => P(cs + Math.sin(a) * r, y, co + Math.cos(a) * r);
  for (let i = 0; i < n; i++) {
    const t0 = a0 + ((a1 - a0) * i) / n, t1 = a0 + ((a1 - a0) * (i + 1)) / n, tm = (t0 + t1) / 2;
    const nn = [F.T[0] * Math.sin(tm) + F.N[0] * Math.cos(tm), 0, F.T[2] * Math.sin(tm) + F.N[2] * Math.cos(tm)];
    K.quad(at(t0, y0), at(t1, y0), at(t1, y1), at(t0, y1), nn, col, mat);
    if (capTop) K.tri(at(t0, y1), at(t1, y1), P(cs, y1, co), F.U, col, mat);
  }
}
/** Shop glass s0..s1 x y0..y1 at o, over a room: { s0 (room's left edge, s), y0 (its floor), w, cat, seed }. */
function glass(K, F, s0, s1, y0, y1, o, room) {
  if (s1 - s0 < 0.05 || y1 - y0 < 0.05) return;
  const id = room.cat + clamp(room.seed, 0, 0.98);
  const ax = (s, y) => [s - room.s0, y - room.y0, room.w, id];
  K.quad(F.P(s0, y0, o), F.P(s1, y0, o), F.P(s1, y1, o), F.P(s0, y1, o), F.N, [0, 0, 0], MAT.glass, [ax(s0, y0), ax(s1, y0), ax(s1, y1), ax(s0, y1)]);
}
/**
 * A sign quad from the atlas, on the wall plane at o (faces N), s0..s1 x y0..y1; reads left to right for someone
 * facing the wall. kind 0 lit letters, 2 a plaque (metal, unlit).
 */
function signQuad(K, F, s0, s1, y0, y1, o, slot, glowK = 1, kind = 0) {
  const [u0, v0, u1, v1] = slot.uv, iu = (u1 - u0) * 0.004, iv = (v1 - v0) * 0.01;
  const a = (u, v) => [u, v, glowK, kind];
  // T points to the viewer's left: the text starts at s1
  K.quad(F.P(s0, y0, o), F.P(s1, y0, o), F.P(s1, y1, o), F.P(s0, y1, o), F.N, [1, 1, 1], MAT.sign, [a(u1 - iu, v0 + iv), a(u0 + iu, v0 + iv), a(u0 + iu, v1 - iv), a(u1 - iu, v1 - iv)]);
}
/** A blade sign at s, its inner edge e0 off the wall, w wide, y0..y1: two faces (normals +-T), a frame, two brackets. */
function bladeSign(K, F, s, e0, w, y0, y1, slot, frameCol) {
  const e1 = e0 + w, t = 0.05, [u0, v0, u1, v1] = slot.uv;
  const a = (u, v) => [u, v, 1.2, 1];
  // +T face: text runs out from the wall; -T face: toward it
  K.quad(F.P(s + t, y0, e0), F.P(s + t, y0, e1), F.P(s + t, y1, e1), F.P(s + t, y1, e0), F.T, [1, 1, 1], MAT.sign, [a(u0, v0), a(u1, v0), a(u1, v1), a(u0, v1)]);
  K.quad(F.P(s - t, y0, e0), F.P(s - t, y0, e1), F.P(s - t, y1, e1), F.P(s - t, y1, e0), F.mT, [1, 1, 1], MAT.sign, [a(u1, v0), a(u0, v0), a(u0, v1), a(u1, v1)]);
  box(K, F, s - t - 0.01, s + t + 0.01, y0 - 0.05, y0, e0 - 0.03, e1 + 0.03, frameCol, MAT.metal, 'tblr');
  box(K, F, s - t - 0.01, s + t + 0.01, y1, y1 + 0.05, e0 - 0.03, e1 + 0.03, frameCol, MAT.metal, 'tblrf');
  box(K, F, s - t - 0.01, s + t + 0.01, y0 - 0.05, y1 + 0.05, e1, e1 + 0.03, frameCol, MAT.metal, 'flr');
  for (const y of [y0 + 0.25, y1 - 0.25]) bar(K, F.P(s, y, 0.0), F.P(s, y, e0), 0.04, frameCol, MAT.metal);
}

// ------------------------------------------------------------------ pieces
/** A gooseneck lamp over a shop front at s, mounted at y (a lit lens under a shallow shade). */
function gooseneck(K, F, s, y) {
  const dark = C('#141414');
  box(K, F, s - 0.08, s + 0.08, y - 0.12, y + 0.12, 0, 0.03, dark, MAT.metal, 'ftblr');
  bar(K, F.P(s, y, 0.03), F.P(s, y + 0.16, 0.32), 0.03, dark, MAT.metal);
  bar(K, F.P(s, y + 0.16, 0.32), F.P(s, y + 0.04, 0.55), 0.03, dark, MAT.metal);
  const c = F.P(s, y + 0.04, 0.55), r = 0.15, ys = y - 0.06;
  const ring = [[-r, -r], [r, -r], [r, r], [-r, r]].map(([a, b]) => F.P(s + a, ys, 0.55 + b));
  for (let k = 0; k < 4; k++) {
    const A = ring[k], B = ring[(k + 1) % 4], mx = (A[0] + B[0]) / 2 - c[0], mz = (A[2] + B[2]) / 2 - c[2], ml = Math.hypot(mx, mz) || 1;
    K.tri(A, B, c, [(mx / ml) * 0.6, 0.8, (mz / ml) * 0.6], dark, MAT.metal);
  }
  const lens = [[-r * 0.6, -r * 0.6], [r * 0.6, -r * 0.6], [r * 0.6, r * 0.6], [-r * 0.6, r * 0.6]].map(([a, b]) => F.P(s + a, ys - 0.004, 0.55 + b));
  K.quad(ring[0], ring[1], ring[2], ring[3], [0, -1, 0], dark, MAT.metal);
  K.quad(lens[0], lens[1], lens[2], lens[3], [0, -1, 0], C('#ffcf96'), glow(1.4));
}
/** A wall sconce (a box lantern with a lit glass) at s, y. */
function sconce(K, F, s, y, col = C('#1a1a1a')) {
  box(K, F, s - 0.07, s + 0.07, y - 0.2, y + 0.2, 0, 0.04, col, MAT.metal, 'ftblr');
  box(K, F, s - 0.09, s + 0.09, y - 0.14, y + 0.16, 0.04, 0.2, C('#ffe2b0'), glow(1.1), 'ftblr');
  box(K, F, s - 0.11, s + 0.11, y + 0.16, y + 0.2, 0.02, 0.22, col, MAT.metal, 'ftblr');
}

/** Pick from an array with r in 0..1. */
const pick = (a, r) => a[Math.min(a.length - 1, Math.floor(r * a.length))];

/**
 * One shop bay between s0 and s1 (pilasters outside it): the front by `shop.type` ('open', 'lease', 'closed',
 * 'service', 'dock', 'door'), the fascia and its sign. z = { g, gLow, yG (glass head), yF (fascia top), big }.
 */
function shopBay(K, F, s0, s1, z, shop, R, ctx) {
  if (ctx.fronts) { const c = F.P((s0 + s1) / 2, z.g, 0); ctx.fronts.push({ type: shop.type, x: c[0], y: z.g, z: c[2], nx: F.nx, nz: F.nz, w: s1 - s0 }); }
  const { g, gLow, yG, yF } = z, oG = 0.28, oF = 0.42, w = s1 - s0, counts = ctx.counts, atlas = ctx.atlas, O = ctx.o;
  const frameC = shop.frame, rise = shop.riser, board = shop.board;
  const room = { s0, y0: g, w, cat: shop.interior, seed: R() };
  if (shop.type === 'door') {
    // a narrow street door to the floors above: a solid panelled door in a stone surround, a transom light, a number
    const a = s0 + Math.max(0.25, (w - 1.1) / 2), b = a + 1.1, top = g + 2.45, stone = shop.pil, inf = mul(stone, 0.92);
    box(K, F, s0, a - 0.16, gLow - 0.1, yF, 0, 0.06, inf, MAT.stone, 'f'); box(K, F, b + 0.16, s1, gLow - 0.1, yF, 0, 0.06, inf, MAT.stone, 'f');
    box(K, F, a - 0.16, b + 0.16, top + 0.42, yF, 0, 0.06, inf, MAT.stone, 'f');
    box(K, F, a - 0.16, a, g, top + 0.25, 0, 0.14, stone, MAT.stone, 'flr'); box(K, F, b, b + 0.16, g, top + 0.25, 0, 0.14, stone, MAT.stone, 'flr');
    box(K, F, a - 0.16, b + 0.16, top + 0.25, top + 0.42, 0, 0.18, stone, MAT.stone, 'ftblr');
    box(K, F, a, b, g, top - 0.5, 0.0, 0.03, mul(board, 0.8), MAT.gloss, 'f');
    for (const [y0, y1] of [[g + 0.25, g + 0.95], [g + 1.15, top - 0.65]]) box(K, F, a + 0.12, b - 0.12, y0, y1, 0.03, 0.05, mul(board, 0.95), MAT.gloss, 'ftblr');
    box(K, F, a, b, top - 0.5, top - 0.44, 0.0, 0.06, frameC, MAT.metal, 'ftb');
    glass(K, F, a + 0.04, b - 0.04, top - 0.44, top + 0.2, 0.02, { s0: a, y0: g, w: b - a, cat: INTERIOR.DOOR, seed: room.seed });
    box(K, F, b - 0.2, b - 0.12, g + 1.0, g + 1.12, 0.03, 0.09, C('#b8a060'), MAT.bronze, 'ftblr');
    signQuad(K, F, a + 0.05, b - 0.05, top + 0.26, top + 0.39, 0.181, atlas.plaque(R()), 0, 2);
    sconce(K, F, b + 0.45, g + 2.2);
    counts.doors++;
    return;
  }
  // fascia board and its cap (the cap runs the whole run: shopRun), a bead along its foot
  if (!shop.lone) {
    box(K, F, s0, s1, yG, yF - 0.02, 0, oF, board, MAT.gloss, 'fb');
    box(K, F, s0, s1, yG + 0.03, yG + 0.1, oF, oF + 0.025, mul(board, 1.5), MAT.metal, 'ftb');
  }
  // the sign
  if (shop.slot && w > 1.6) {
    const fh = yF - yG - 0.14, sw = Math.min(w - 0.5, fh * 4), sh = sw / 4, sm = (s0 + s1) / 2, ym = (yG + yF) / 2 + 0.02;
    if (sw > 1.0) { signQuad(K, F, sm - sw / 2, sm + sw / 2, ym - sh / 2, ym + sh / 2, oF + 0.006, shop.slot, 1); counts.signs++; }
  }
  if (shop.type === 'display') {
    const yR = g + 0.5;
    box(K, F, s0, s1, gLow - 0.12, yR, 0, oG + 0.06, rise, MAT.stone, 'f');
    box(K, F, s0, s1, yR, yR + 0.05, 0, oG + 0.1, mul(rise, 1.35), MAT.stone, 'ftb');
    glass(K, F, s0, s1, yR + 0.05, yG, oG, room);
    box(K, F, s0, s1, yG - 0.05, yG, oG - 0.03, oG + 0.05, frameC, MAT.metal, 'fb');
    box(K, F, s0, s1, yG - 0.5, yG - 0.44, oG - 0.03, oG + 0.05, frameC, MAT.metal, 'ftb');
    counts.shops++;
  } else if (shop.type === 'open' || shop.type === 'lease') {
    const lease = shop.type === 'lease';
    if (lease) room.cat = INTERIOR.EMPTY;
    // doorway: one end or the middle (a POI / entrance point puts it there), recessed to the wall line
    const dw = w > 6.5 && R() < 0.4 ? 1.7 : 1.05;
    const pos = shop.doorAt != null ? clamp(shop.doorAt - dw / 2, s0 + 0.25, s1 - 0.25 - dw) : null, r = R();
    const ds = pos != null ? pos : r < 0.35 ? s0 + 0.25 : r < 0.7 ? s1 - 0.25 - dw : (s0 + s1) / 2 - dw / 2, de = ds + dw;
    const yR = g + 0.45 + R() * 0.2, yT = yG - 0.45;
    for (const [a, b] of [[s0, ds - 0.05], [de + 0.05, s1]]) {
      if (b - a < 0.3) continue;
      box(K, F, a, b, gLow - 0.12, yR, 0, oG + 0.06, rise, MAT.stone, 'f');
      box(K, F, a - 0.02, b + 0.02, yR, yR + 0.05, 0, oG + 0.1, mul(rise, 1.35), MAT.stone, 'ftb');
      glass(K, F, a, b, yR + 0.05, yG, oG, room);
      const nb = Math.max(1, Math.round((b - a) / 1.6));
      for (let i = 1; i < nb; i++) { const sm = a + ((b - a) * i) / nb; box(K, F, sm - 0.025, sm + 0.025, yR + 0.05, yG, oG - 0.03, oG + 0.05, frameC, MAT.metal, 'flr'); }
      box(K, F, a, b, yT, yT + 0.06, oG - 0.03, oG + 0.05, frameC, MAT.metal, 'ftb'); // transom bar
      box(K, F, a, b, yG - 0.05, yG, oG - 0.03, oG + 0.05, frameC, MAT.metal, 'fb'); // head
      box(K, F, a - 0.03, a + 0.02, yR + 0.05, yG, oG - 0.03, oG + 0.05, frameC, MAT.metal, 'fl'); box(K, F, b - 0.02, b + 0.03, yR + 0.05, yG, oG - 0.03, oG + 0.05, frameC, MAT.metal, 'fr');
      if (lease && b - a > 1.5) { const sm = (a + b) / 2; signQuad(K, F, sm - 0.55, sm + 0.55, g + 1.2, g + 1.475, oG + 0.004, atlas.fascia('lease', 0), 0.6); }
    }
    // the recess: returns, a tiled threshold, the door at the wall line, a transom light over it
    box(K, F, ds - 0.05, ds, g, yG, 0.02, oG + 0.05, frameC, MAT.metal, 'fr');
    box(K, F, de, de + 0.05, g, yG, 0.02, oG + 0.05, frameC, MAT.metal, 'fl');
    K.quad(F.P(ds, g + 0.02, 0.02), F.P(de, g + 0.02, 0.02), F.P(de, g + 0.02, oG + 0.06), F.P(ds, g + 0.02, oG + 0.06), F.U, C('#8a8078'), MAT.stone);
    box(K, F, ds, de, gLow - 0.12, g + 0.02, oG + 0.02, oG + 0.08, C('#6a625a'), MAT.stone, 'f');
    const dh = g + 2.2;
    const leaves = dw > 1.5 ? [[ds, (ds + de) / 2], [(ds + de) / 2, de]] : [[ds, de]];
    for (const [a, b] of leaves) {
      glass(K, F, a + 0.07, b - 0.07, g + 0.16, dh - 0.07, 0.04, room);
      box(K, F, a, a + 0.07, g, dh, 0.02, 0.08, frameC, MAT.metal, 'flr'); box(K, F, b - 0.07, b, g, dh, 0.02, 0.08, frameC, MAT.metal, 'flr');
      box(K, F, a + 0.07, b - 0.07, dh - 0.07, dh, 0.02, 0.08, frameC, MAT.metal, 'fb');
      box(K, F, a + 0.07, b - 0.07, g, g + 0.16, 0.02, 0.08, C('#8a7650'), MAT.bronze, 'ft'); // kick plate
      box(K, F, a + 0.18, b - 0.18, g + 1.0, g + 1.04, 0.08, 0.12, C('#c8c4bc'), MAT.steel, 'ftb'); // push bar
    }
    box(K, F, ds, de, dh, dh + 0.08, 0.02, 0.08, frameC, MAT.metal, 'ftb');
    glass(K, F, ds + 0.04, de - 0.04, dh + 0.08, yG - 0.03, 0.03, room);
    // two downlights in the fascia soffit
    for (const u of [0.25, 0.75]) { const sm = s0 + w * u; K.quad(F.P(sm - 0.07, yG - 0.005, 0.12), F.P(sm + 0.07, yG - 0.005, 0.12), F.P(sm + 0.07, yG - 0.005, 0.26), F.P(sm - 0.07, yG - 0.005, 0.26), F.mU, C('#ffe0b8'), glow(1.6)); }
    // retractable awning: fabric sagging between the arms, a valance, folding arms
    if (!lease && R() < (shop.awning ?? O.awnings) && w > 2.2) { awning(K, F, s0, s1, yG, R); counts.awnings++; }
    if (lease) counts.lease++; else counts.shops++;
  } else if (shop.type === 'service' || shop.type === 'dock') {
    // the bay walled in (stone up to the fascia; a lone door on a plain wall: a surround), a steel service door or a
    // loading-dock shutter in it
    if (shop.lone) box(K, F, s0, s1, gLow - 0.1, g + 2.55, 0, 0.08, mul(shop.pil, 0.9), MAT.rough, 'ftlr');
    else box(K, F, s0, s1, gLow - 0.1, yG, 0, 0.08, mul(shop.pil, 0.9), MAT.rough, 'f');
    const steel = C(R() < 0.5 ? '#4a4e50' : '#5a3a2a');
    if (shop.type === 'dock') {
      const a = (s0 + s1) / 2 - 1.8, b = (s0 + s1) / 2 + 1.8, yt = Math.min(yG - 0.1, g + 3.3);
      box(K, F, a - 0.08, a, g, yt, 0.08, 0.18, steel, MAT.steel, 'fl'); box(K, F, b, b + 0.08, g, yt, 0.08, 0.18, steel, MAT.steel, 'fr');
      K.quad(F.P(a, g + 0.12, 0.1), F.P(b, g + 0.12, 0.1), F.P(b, yt - 0.25, 0.1), F.P(a, yt - 0.25, 0.1), F.N, C('#7a7e80'), MAT.slats);
      box(K, F, a - 0.1, b + 0.1, yt - 0.25, yt + 0.05, 0.08, 0.36, steel, MAT.steel, 'ftb');
      box(K, F, a, b, g + 0.04, g + 0.12, 0.1, 0.16, C('#222222'), MAT.steel, 'ft');
      for (const s of [a - 0.45, b + 0.45]) { box(K, F, s - 0.09, s + 0.09, g, g + 1.0, 0.25, 0.43, C('#d8b030'), MAT.paint, 'ftlr'); box(K, F, s - 0.095, s + 0.095, g + 0.6, g + 0.75, 0.245, 0.435, C('#151515'), MAT.paint, 'flr'); }
      counts.docks++;
    } else {
      const a = s0 + 0.3 + R() * Math.max(0, w - 1.6), b = a + 1.0;
      box(K, F, a - 0.07, a, g, g + 2.25, 0.08, 0.16, steel, MAT.steel, 'fl'); box(K, F, b, b + 0.07, g, g + 2.25, 0.08, 0.16, steel, MAT.steel, 'fr');
      box(K, F, a - 0.07, b + 0.07, g + 2.18, g + 2.25, 0.08, 0.16, steel, MAT.steel, 'ft');
      box(K, F, a, b, g, g + 2.18, 0.08, 0.11, mul(steel, 0.85), MAT.steel, 'f');
      box(K, F, b - 0.16, b - 0.06, g + 1.0, g + 1.06, 0.11, 0.16, C('#a8a49c'), MAT.steel, 'ftb'); // lever handle
      box(K, F, a + 0.15, b - 0.15, g + 1.55, g + 1.95, 0.11, 0.13, C('#5a5c5a'), MAT.louvre, 'f'); // louvre
      if (g + 2.95 < yG - 0.05 || shop.lone) {
        box(K, F, (a + b) / 2 - 0.12, (a + b) / 2 + 0.12, g + 2.55, g + 2.75, 0.08, 0.24, C('#1a1a1a'), MAT.metal, 'ftblr'); // bulkhead light
        K.quad(F.P((a + b) / 2 - 0.1, g + 2.55, 0.1), F.P((a + b) / 2 + 0.1, g + 2.55, 0.1), F.P((a + b) / 2 + 0.1, g + 2.55, 0.22), F.P((a + b) / 2 - 0.1, g + 2.55, 0.22), F.mU, C('#ffe8c0'), glow(1.2));
      }
      counts.service++;
    }
  } else {
    // roller shutter: housing, guide rails, slats, bottom rail with a handle and padlock boxes
    const a = s0, b = s1, yH = yG - 0.3, oS = 0.27, sc = C(R() < 0.6 ? '#8a8c8a' : R() < 0.5 ? '#6a7072' : '#7a6a58');
    box(K, F, a, b, gLow - 0.1, g + 0.02, 0, oS + 0.1, mul(rise, 1.1), MAT.stone, 'ft');
    box(K, F, a, b, yH, yG, 0, 0.38, mul(sc, 0.8), MAT.steel, 'fb');
    box(K, F, a, a + 0.07, g, yH, 0.2, 0.36, mul(sc, 0.7), MAT.steel, 'flr'); box(K, F, b - 0.07, b, g, yH, 0.2, 0.36, mul(sc, 0.7), MAT.steel, 'flr');
    K.quad(F.P(a + 0.07, g + 0.1, oS), F.P(b - 0.07, g + 0.1, oS), F.P(b - 0.07, yH, oS), F.P(a + 0.07, yH, oS), F.N, mul(sc, 0.8 + 0.2 * R()), MAT.slats);
    box(K, F, a + 0.07, b - 0.07, g + 0.02, g + 0.1, oS - 0.02, oS + 0.05, mul(sc, 0.6), MAT.steel, 'ftb');
    const m = (a + b) / 2;
    box(K, F, m - 0.12, m + 0.12, g + 0.1, g + 0.14, oS + 0.02, oS + 0.06, C('#2a2a2a'), MAT.steel, 'ftb');
    for (const s of [a + 0.35, b - 0.35]) { box(K, F, s - 0.05, s + 0.05, g + 0.03, g + 0.15, oS + 0.05, oS + 0.11, C('#9a9488'), MAT.steel, 'ftblr'); box(K, F, s - 0.035, s + 0.035, g + 0.15, g + 0.22, oS + 0.07, oS + 0.09, C('#c0bcb0'), MAT.steel, 'ftlr'); }
    counts.closed++;
  }
}

/** A retractable awning over a bay (s0..s1) hung under the fascia at yG. */
function awning(K, F, s0, s1, yG, R) {
  const [ca, cb] = pick(AWNING, R()), out = 1.25 + R() * 0.4, drop = 0.45 + R() * 0.25, ya = yG + 0.02;
  const nS = Math.max(2, Math.round((s1 - s0 - 0.5) / 1.6)), nD = 2, sA = s0 + 0.15, sB = s1 - 0.15, striped = ca !== cb;
  const fm = striped ? MAT.stripes : MAT.fabric, fu = striped ? MAT.stripesUnder : MAT.fabric;
  const at = (i, j) => { const u = i / nS, v = j / nD, s = sA + (sB - sA) * u; const sag = 0.07 * Math.sin(Math.PI * v) * (0.6 + 0.4 * Math.sin(Math.PI * (((u * (sB - sA)) / 2.2) % 1))); return F.P(s, ya - drop * v - sag, 0.05 + out * v); };
  const L = Math.hypot(out, drop), nrm = [(F.N[0] * drop) / L, out / L, (F.N[2] * drop) / L], und = [-nrm[0], -nrm[1], -nrm[2]];
  for (let i = 0; i < nS; i++) {
    for (let j = 0; j < nD; j++) {
      K.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), nrm, ca, fm);
      K.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), und, mul(ca, 0.6), fu);
    }
    const v0 = at(i, nD), v1 = at(i + 1, nD), hy = 0.24;
    K.quad(v0, v1, [v1[0], v1[1] - hy, v1[2]], [v0[0], v0[1] - hy, v0[2]], F.N, ca, fm);
    K.quad(v0, v1, [v1[0], v1[1] - hy, v1[2]], [v0[0], v0[1] - hy, v0[2]], F.mN, mul(ca, 0.6), fu);
  }
  box(K, F, sA - 0.02, sB + 0.02, ya - 0.05, ya + 0.07, 0.01, 0.13, C('#2a2a2a'), MAT.metal, 'ftb'); // roller cassette
  for (const s of [sA + 0.15, sB - 0.15]) {
    const A = F.P(s, ya - 0.95, 0.03), M = F.P(s + (s < (sA + sB) / 2 ? 0.35 : -0.35), ya - 0.62, out * 0.55), B = F.P(s, ya - drop * 0.98, out * 0.98);
    bar(K, A, M, 0.035, C('#3a3a3a'), MAT.metal); bar(K, M, B, 0.035, C('#3a3a3a'), MAT.metal);
  }
  void cb;
}

/**
 * A lobby entrance centred at sc on a wall: portal piers and lintel, a canopy (when `canopy`) with downlights and tie
 * rods, a revolving door or a pair of glass doors, side lights onto the lobby, a transom bar, a plaque, two sconces.
 * w = the doors' opening width (3.6..6), gTop = the ground floor's top above g.
 */
function lobby(K, F, sc, w, z, R, ctx, { canopy = true, hotel = false } = {}) {
  const { g, gLow } = z, counts = ctx.counts;
  if (ctx.fronts) { const c = F.P(sc, g, 0); ctx.fronts.push({ type: 'lobby', x: c[0], y: g, z: c[2], nx: F.nx, nz: F.nz, w }); }
  const s0 = sc - w / 2, s1 = sc + w / 2, yC = g + clamp(z.gH - 0.55, 3.1, 4.3), bronze = C(R() < 0.5 ? '#6a4a28' : '#3a3c3e');
  const stone = pick(PILASTER, R()), d = 2.2 + R() * 0.8;
  // portal piers and a stone lintel
  box(K, F, s0 - 0.5, s0, gLow - 0.1, yC + 0.85, 0, 0.2, stone, MAT.stone, 'flr'); box(K, F, s1, s1 + 0.5, gLow - 0.1, yC + 0.85, 0, 0.2, stone, MAT.stone, 'flr');
  box(K, F, s0 - 0.5, s1 + 0.5, yC + 0.3, yC + 0.85, 0, 0.2, stone, MAT.stone, 'ftb');
  box(K, F, s0, s1, yC - 0.02, yC + 0.3, 0, 0.1, mul(stone, 0.8), MAT.stone, 'fb');
  if (canopy) {
    box(K, F, s0 - 0.3, s1 + 0.3, yC, yC + 0.3, 0.2, d, C('#1c1c1e'), MAT.metal, 'tblr');
    box(K, F, s0 - 0.33, s1 + 0.33, yC - 0.02, yC + 0.32, d, d + 0.05, bronze, MAT.bronze, 'ftblr');
    for (let s = s0; s <= s1 + 0.01; s += Math.max(0.8, w / Math.max(1, Math.round(w / 0.9)))) for (let e = 0.7; e < d - 0.2; e += 0.8) K.quad(F.P(s - 0.06, yC - 0.005, e - 0.06), F.P(s + 0.06, yC - 0.005, e - 0.06), F.P(s + 0.06, yC - 0.005, e + 0.06), F.P(s - 0.06, yC - 0.005, e + 0.06), F.mU, C('#ffe4c0'), glow(2.2));
    for (const s of [s0, s1]) bar(K, F.P(s, yC + 0.3, d - 0.1), F.P(s, yC + 2.1, 0.2), 0.035, C('#2a2a2a'), MAT.steel);
  }
  if (hotel && ctx.atlas && ctx.atlas.blade('HOTEL') && z.h > yC - g + 6) { bladeSign(K, F, s1 + 1.1, 0.3, 0.8, yC + 1.3, yC + 4.3, ctx.atlas.blade('HOTEL'), C('#1c1c1c')); counts.blades++; }
  const room = { s0: s0 - 0.5, y0: g, w: w + 1, cat: INTERIOR.LOBBY, seed: R() };
  const revolving = w >= 4 && R() < 0.5;
  if (revolving) {
    const r = 1.0;
    cyl(K, F, sc, 0.15, g + 2.25, g + 2.45, r + 0.05, 16, bronze, MAT.bronze, 0, Math.PI * 2, true);
    // the drum's curved glass: the lobby through it
    for (const [a0, a1] of [[Math.PI * 0.3, Math.PI * 0.7], [Math.PI * 1.3, Math.PI * 1.7]]) cyl(K, F, sc, 0.15, g + 0.02, g + 2.25, r, 6, C('#121518'), [0.08, 0.2, 0, PAT.PLAIN], a0, a1);
    const a0 = R() * Math.PI / 2;
    for (let k = 0; k < 4; k++) { const a = a0 + (k * Math.PI) / 2; const E = F.P(sc + Math.sin(a) * r * 0.97, 0, 0.15 + Math.cos(a) * r * 0.97); bar(K, [E[0], g + 0.05, E[2]], [E[0], g + 2.2, E[2]], 0.05, bronze, MAT.bronze); bar(K, F.P(sc, g + 1.0, 0.15), [E[0], g + 1.0, E[2]], 0.04, bronze, MAT.bronze); }
    bar(K, F.P(sc, g + 0.02, 0.15), F.P(sc, g + 2.25, 0.15), 0.08, bronze, MAT.bronze);
    glass(K, F, sc - 1.0, sc + 1.0, g + 0.05, g + 2.25, 0.03, room);
  } else {
    for (const sg of [-1, 1]) {
      const a = sg < 0 ? sc - 0.92 : sc + 0.02, b = a + 0.9;
      glass(K, F, a + 0.08, b - 0.08, g + 0.12, g + 2.3, 0.03, room);
      box(K, F, a, a + 0.08, g, g + 2.4, 0.02, 0.08, bronze, MAT.bronze, 'flr'); box(K, F, b - 0.08, b, g, g + 2.4, 0.02, 0.08, bronze, MAT.bronze, 'flr');
      box(K, F, a, b, g + 2.3, g + 2.4, 0.02, 0.08, bronze, MAT.bronze, 'ftb'); box(K, F, a, b, g, g + 0.12, 0.02, 0.08, bronze, MAT.bronze, 'ft');
      bar(K, F.P(sg < 0 ? b - 0.18 : a + 0.18, g + 0.8, 0.14), F.P(sg < 0 ? b - 0.18 : a + 0.18, g + 1.6, 0.14), 0.035, C('#d0b888'), MAT.bronze);
    }
  }
  // side lights to the piers, a transom over the whole entrance, a granite step
  const sideA = revolving ? sc - 1.05 : sc - 0.95, sideB = revolving ? sc + 1.05 : sc + 0.95;
  for (const [a, b] of [[s0 + 0.05, sideA], [sideB, s1 - 0.05]]) {
    if (b - a < 0.4) continue;
    glass(K, F, a, b, g + 0.35, yC - 0.05, 0.04, room);
    box(K, F, a, b, gLow - 0.1, g + 0.35, 0, 0.1, stone, MAT.stone, 'ft');
    const nb = Math.max(1, Math.round((b - a) / 1.2));
    for (let i = 0; i <= nb; i++) { const sm = a + ((b - a) * i) / nb; box(K, F, sm - 0.03, sm + 0.03, g + 0.35, yC, 0.02, 0.09, bronze, MAT.bronze, 'flr'); }
  }
  glass(K, F, sideA, sideB, g + 2.52, yC - 0.05, 0.03, room);
  box(K, F, s0, s1, g + 2.45, g + 2.52, 0.02, 0.09, bronze, MAT.bronze, 'ftb');
  box(K, F, s0 - 0.5, s1 + 0.5, gLow - 0.15, g + 0.02, 0.2, 0.75, mul(stone, 0.75), MAT.stone, 'ftlr'); // the step
  // the plaque on the left pier, sconces on the piers
  if (ctx.atlas) signQuad(K, F, s0 - 0.46, s0 - 0.04, g + 1.45, g + 1.66, 0.205, ctx.atlas.plaque(R()), 0, 2);
  sconce(K, F, s1 + 0.25, g + 2.3, bronze); sconce(K, F, s0 - 0.25, g + 2.6, bronze);
  counts.lobbies++;
}

/** A small entry door (apartments, small offices) at sc: framed glass door, side light, a lamp, a number plaque, a stoop. */
function entryDoor(K, F, sc, z, R, ctx) {
  const { g, gLow } = z, frameC = pick(FRAME, R()), stone = pick(PILASTER, R());
  const a = sc - 0.55, b = sc + 0.55, top = g + 2.4;
  box(K, F, a - 0.25, b + 0.25, gLow - 0.12, g + 0.16, 0, 0.6, mul(stone, 0.8), MAT.stone, 'ftlr'); // stoop
  box(K, F, a - 0.18, a, g, top + 0.15, 0, 0.12, stone, MAT.stone, 'flr'); box(K, F, b, b + 0.18, g, top + 0.15, 0, 0.12, stone, MAT.stone, 'flr');
  box(K, F, a - 0.18, b + 0.18, top + 0.15, top + 0.32, 0, 0.16, stone, MAT.stone, 'ftblr');
  glass(K, F, a + 0.08, b - 0.08, g + 0.25, top - 0.08, 0.03, { s0: a, y0: g, w: b - a, cat: INTERIOR.DOOR, seed: R() });
  box(K, F, a, a + 0.08, g + 0.16, top, 0.02, 0.07, frameC, MAT.metal, 'flr'); box(K, F, b - 0.08, b, g + 0.16, top, 0.02, 0.07, frameC, MAT.metal, 'flr');
  box(K, F, a, b, top - 0.08, top, 0.02, 0.07, frameC, MAT.metal, 'fb'); box(K, F, a, b, g + 0.16, g + 0.25, 0.02, 0.07, frameC, MAT.metal, 'ft');
  box(K, F, b - 0.2, b - 0.14, g + 1.0, g + 1.3, 0.07, 0.11, C('#c8c4bc'), MAT.steel, 'ftblr');
  // a small canopy and a lamp
  box(K, F, a - 0.35, b + 0.35, top + 0.32, top + 0.42, 0, 0.9, C('#202022'), MAT.metal, 'ftblr');
  K.quad(F.P(sc - 0.1, top + 0.315, 0.35), F.P(sc + 0.1, top + 0.315, 0.35), F.P(sc + 0.1, top + 0.315, 0.55), F.P(sc - 0.1, top + 0.315, 0.55), F.mU, C('#ffe2b8'), glow(2));
  if (ctx.atlas) signQuad(K, F, b + 0.26, b + 0.62, g + 1.5, g + 1.68, 0.03, ctx.atlas.plaque(R()), 0, 2);
  sconce(K, F, a - 0.4, g + 2.1, frameC);
  ctx.counts.doors++;
}

/** Wall clutter along a plain street wall a..b: base course, a standpipe, a drainpipe, a camera, a vent. */
function plainWall(K, F, a, b, z, R, ctx, { h, base = true, drain = false } = {}) {
  const { g, gLow } = z, counts = ctx.counts;
  if (base && b - a > 0.5) box(K, F, a + 0.02, b - 0.02, gLow - 0.15, g + 0.45, 0, 0.05, pick(BASE_STONE, R()), MAT.rough, 'ftlr');
  if (R() > ctx.o.clutter) return;
  if (h > 25 && R() < 0.6 && b - a > 2) {
    const s = R() < 0.5 ? a + 0.45 : b - 0.45, br = C('#a8843e');
    box(K, F, s - 0.18, s + 0.18, g + 0.62, g + 0.74, 0.05, 0.2, br, MAT.bronze, 'ftblr');
    for (const d of [-0.11, 0.11]) box(K, F, s + d - 0.05, s + d + 0.05, g + 0.6, g + 0.76, 0.2, 0.27, C('#c8a458'), MAT.bronze, 'ftblr');
    box(K, F, s - 0.04, s + 0.04, gLow, g + 0.62, 0.05, 0.13, C('#7a2a1a'), MAT.paint, 'flr');
    counts.standpipes++;
  }
  if (drain) {
    const s = R() < 0.5 ? a + 0.14 : b - 0.14, top = g + Math.min(h - 0.3, 14), pc = C(R() < 0.5 ? '#2e3030' : '#4a443c');
    box(K, F, s - 0.05, s + 0.05, g + 0.3, top, 0.04, 0.14, pc, MAT.metal, 'flr');
    for (let y = g + 1.5; y < top; y += 2.2) box(K, F, s - 0.07, s + 0.07, y, y + 0.05, 0.02, 0.16, pc, MAT.metal, 'ftblr');
    box(K, F, s - 0.06, s + 0.06, gLow, g + 0.3, 0.04, 0.24, pc, MAT.metal, 'ftlr');
    counts.drains++;
  }
  if (R() < 0.3 && b - a > 3) {
    const s = a + 1 + R() * (b - a - 2), y = g + Math.min(3.6, z.gH - 0.4);
    box(K, F, s - 0.04, s + 0.04, y, y + 0.08, 0, 0.2, C('#d4d4d0'), MAT.paint, 'ftblr');
    box(K, F, s - 0.07, s + 0.07, y - 0.1, y + 0.02, 0.12, 0.42, C('#e4e4e0'), MAT.gloss, 'ftblr');
    K.quad(F.P(s - 0.04, y - 0.08, 0.425), F.P(s + 0.04, y - 0.08, 0.425), F.P(s + 0.04, y, 0.425), F.P(s - 0.04, y, 0.425), F.N, C('#ff2010'), glow(0.6));
    counts.cameras++;
  }
  if (R() < 0.35 && b - a > 2) {
    const s = a + 0.8 + R() * Math.max(0.1, b - a - 1.6), y = g + 0.7 + R() * 1.2;
    box(K, F, s - 0.35, s + 0.35, y, y + 0.45, 0, 0.06, C('#6a6c6a'), MAT.louvre, 'ftblr');
    counts.vents++;
  }
}

/**
 * Shop fronts along a run a..b of a street wall: pilasters, bays, the fascia cap over the whole run, lamps, blades.
 * slots: forced bays [{ s, poi?, type?, cat?, name? }] (map points); lobbyAt: s of a lobby in the run (or null).
 */
/**
 * An office ground floor along a run a..b: stone piers on a granite plinth, tall glass between them onto a lit lobby,
 * a transom, a head band, the lobby entrance (lobbyAt) cut into it, sconces on some piers.
 */
function officeFront(K, F, a, b, z, R, ctx, { lobbyAt = null, lobbyW = 0, h = 20, skip = null, top: topY = null, piers = null } = {}) {
  const { g, gLow } = z, Lr = b - a;
  if (Lr < 3) { plainWall(K, F, a, b, z, R, ctx, { h }); return; }
  const top = topY ?? Math.min(z.yF, g + 5.2), stone = piers || pick(PILASTER, R()), dark = pick(FRAME, R()), band = 0.4 + R() * 0.25;
  const pw = 0.5 + R() * 0.3, target = 3 + R() * 1.6, oP = 0.32, oG = 0.12;
  const runs = [];
  if (lobbyAt != null) {
    const l0 = clamp(lobbyAt - lobbyW / 2 - 0.55, a, b), l1 = clamp(lobbyAt + lobbyW / 2 + 0.55, a, b);
    if (l0 - a > 1.2) runs.push([a, l0]);
    lobby(K, F, lobbyAt, lobbyW, z, R, ctx, { canopy: h > 18 });
    if (b - l1 > 1.2) runs.push([l1, b]);
  } else if (skip) {
    if (skip[0] - a > 1.2) runs.push([a, Math.min(b, skip[0])]);
    if (b - skip[1] > 1.2) runs.push([Math.max(a, skip[1]), b]);
  } else runs.push([a, b]);
  for (const [ra, rb] of runs) {
    const n = Math.max(1, Math.round((rb - ra) / target)), bw = (rb - ra) / n;
    box(K, F, ra, rb, top - band, top, 0, oP + 0.06, mul(stone, 0.92), MAT.stone, 'ftblr'); // head band
    box(K, F, ra, rb, gLow - 0.15, g + 0.32, 0, oP - 0.04, mul(stone, 0.62), MAT.rough, 'ft'); // plinth
    const room = { s0: ra, y0: g, w: rb - ra, cat: INTERIOR.LOBBY, seed: R() };
    for (let k = 0; k <= n; k++) {
      const x = ra + k * bw, p0 = k === 0 ? ra : x - pw / 2, p1 = k === n ? rb : x + pw / 2;
      box(K, F, p0, p1, gLow - 0.15, top - band, 0, oP, stone, MAT.stone, 'flr');
      if (k > 0 && k < n && k % 3 === 1 && R() < 0.6) { sconce(K, F, x, g + 2.6, dark); ctx.counts.lamps++; }
    }
    for (let k = 0; k < n; k++) {
      const s0 = ra + k * bw + (k === 0 ? pw : pw / 2), s1 = ra + (k + 1) * bw - (k === n - 1 ? pw : pw / 2);
      if (s1 - s0 < 0.4) continue;
      const yT = g + Math.min(2.9, top - band - g - 0.5);
      glass(K, F, s0, s1, g + 0.32, top - band, oG, room);
      box(K, F, s0, s1, yT, yT + 0.08, oG - 0.02, oG + 0.06, dark, MAT.metal, 'ftb'); // transom
      box(K, F, s0, s1, g + 0.32, g + 0.4, oG - 0.02, oG + 0.06, dark, MAT.metal, 'ft'); // sill
      const nm = Math.max(1, Math.round((s1 - s0) / 1.5));
      for (let i = 1; i < nm; i++) { const sm = s0 + ((s1 - s0) * i) / nm; box(K, F, sm - 0.03, sm + 0.03, g + 0.4, top - band, oG - 0.02, oG + 0.06, dark, MAT.metal, 'flr'); }
    }
  }
  ctx.counts.offices = (ctx.counts.offices || 0) + 1;
}

function shopRun(K, F, a, b, z, R, ctx, { slots = [], lobbyAt = null, lobbyW = 0, prewar = false, h = 10, sparse = false, door = false } = {}) {
  const O = ctx.o, counts = ctx.counts, Lr = b - a;
  if (Lr < 2.4) {
    // a short wall (a corner cut, a narrow front): a display window between two piers under the fascia cap
    if (Lr < 1) { plainWall(K, F, a, b, z, R, ctx, { h }); return; }
    const pil = pick(PILASTER, R()), pw = Math.min(0.36, Lr * 0.15);
    box(K, F, a, b, z.yF - 0.02, z.yF + 0.12, 0, 0.56, mul(pil, 0.95), MAT.stone, 'ftblr');
    box(K, F, a, a + pw, z.gLow - 0.15, z.yF - 0.02, 0, 0.48, pil, MAT.stone, 'flr'); box(K, F, b - pw, b, z.gLow - 0.15, z.yF - 0.02, 0, 0.48, pil, MAT.stone, 'flr');
    shopBay(K, F, a + pw, b - pw, z, { type: 'display', interior: CATEGORY_INTERIOR[pick(['clothes', 'books', 'general', 'food'], R())], slot: null, board: pick([C('#1b1b1b'), C('#22262a'), C('#2a2420')], R()), frame: pick(FRAME, R()), riser: pick(RISER, R()), pil }, R, ctx);
    return;
  }
  const pil = pick(PILASTER, R()), pw = 0.42;
  // bay boundaries: about 5.5 to 7.5 m, a lobby takes its own stretch
  const target = 5.2 + R() * 2.4;
  const cuts = [];
  if (lobbyAt != null) {
    const l0 = clamp(lobbyAt - lobbyW / 2 - 0.55, a, b), l1 = clamp(lobbyAt + lobbyW / 2 + 0.55, a, b);
    if (l0 - a > 2.4) cuts.push([a, l0, false]); else if (l0 > a) plainWall(K, F, a, l0, z, R, ctx, { h, base: true });
    cuts.push([l0, l1, true]);
    if (b - l1 > 2.4) cuts.push([l1, b, false]); else if (b > l1) plainWall(K, F, l1, b, z, R, ctx, { h, base: true });
  } else cuts.push([a, b, false]);
  const yF = z.yF, yG = z.yG;
  let doorUsed = !door;
  for (const [ra, rb, isLobby] of cuts) {
    if (isLobby) { lobby(K, F, (ra + rb) / 2, lobbyW, z, R, ctx, { canopy: h > 18 }); continue; }
    const n = Math.max(1, Math.round((rb - ra - pw) / target)), bw = (rb - ra) / n;
    // the fascia cap over the whole run, the pilasters rising into it
    box(K, F, ra, rb, yF - 0.02, yF + 0.12, 0, 0.56, mul(pil, 0.95), MAT.stone, 'ftblr');
    for (let k = 0; k <= n; k++) {
      const x = ra + k * bw, p0 = k === 0 ? ra : x - pw / 2, p1 = k === n ? rb : x + pw / 2;
      box(K, F, p0, p1, z.gLow - 0.15, yF - 0.02, 0, 0.48, pil, MAT.stone, k === 0 ? 'flr' : k === n ? 'flr' : 'flr');
      box(K, F, p0 - 0.02, p1 + 0.02, z.gLow - 0.15, z.g + 0.35, 0, 0.52, mul(pil, 0.7), MAT.stone, 'ftlr'); // plinth
    }
    for (let k = 0; k < n; k++) {
      const s0 = ra + k * bw + (k === 0 ? pw : pw / 2), s1 = ra + (k + 1) * bw - (k === n - 1 ? pw : pw / 2);
      if (s1 - s0 < 1) continue;
      // a forced shop (a map POI / entrance in this bay)
      const f = slots.find((q) => q.s >= s0 - 0.2 && q.s <= s1 + 0.2 && !q.used);
      if (f) f.used = true;
      let type, cat = null, name = null;
      if (f && f.type) type = f.type; else if (f) type = 'open';
      else if (!doorUsed && n >= 2 && k === (n > 2 ? 1 : 0) && R() < 0.6) { type = 'door'; doorUsed = true; }
      else {
        const r = R();
        type = r < O.closed ? 'closed' : r < O.closed + O.lease + (sparse ? 0.15 : 0) ? 'lease' : r < O.closed + O.lease + (sparse ? 0.15 : 0) + 0.06 ? 'service' : 'open';
        if (type === 'service' && h > 24 && s1 - s0 > 5 && R() < 0.4) type = 'dock';
      }
      cat = f && f.cat ? f.cat : pick(['food', 'food', 'cafe', 'bar', 'grocery', 'pharmacy', 'clothes', 'clothes', 'bank', 'salon', 'electronics', 'books', 'general'], R());
      name = f && f.name ? f.name : null;
      const slot = type === 'lease' ? null : (name && ctx.atlas && ctx.atlas.named(name)) || (ctx.atlas ? ctx.atlas.fascia(cat, R()) : null);
      // the fascia board in the sign's own board colour (painted / modern), a dark board behind lightboxes and neon
      const e = slot && slot.e, style = e ? e[4] : 'p';
      const board = type === 'lease' ? C('#3a3a38') : e && (style === 'p' || style === 'm') ? C(e[3]) : pick([C('#1b1b1b'), C('#22262a'), C('#2a2420')], R());
      const shop = { type, interior: CATEGORY_INTERIOR[cat] ?? 0, slot: type === 'door' || type === 'service' || type === 'dock' ? null : slot, board, frame: pick(FRAME, R()), riser: pick(RISER, R()), pil, doorAt: f && f.door ? f.s : null };
      shopBay(K, F, s0, s1, z, shop, R, ctx);
      // a gooseneck lamp over every other bay, a blade sign now and then
      if (type !== 'door' && R() < 0.5 && z.h > yF - z.g + 1.2) { gooseneck(K, F, (s0 + s1) / 2, yF + 0.35); counts.lamps++; }
      const bl = CATEGORY_BLADE[cat];
      if (bl && type === 'open' && R() < O.blades * (prewar ? 2 : 1) && ctx.atlas && h > yF - z.g + 3.2) {
        const word = pick(bl, R()), sl = ctx.atlas.blade(word);
        if (sl) { const s = R() < 0.5 ? s0 + 0.1 : s1 - 0.1; bladeSign(K, F, s, 0.3, 0.6, yF + 0.5, yF + 2.3, sl, C('#1c1c1c')); counts.blades++; }
      }
    }
  }
}

// ------------------------------------------------------------------ the material
const FRAG_COMMON = /* glsl */`
uniform sampler2D uSignAtlas;
uniform float uNight;
uniform float uShopDay;
uniform float uShopNight;
uniform float uSignDay;
uniform float uSignNight;
varying vec4 vGMat;
varying vec4 vGAux;
varying vec3 vGPos;
varying vec3 vGNrm;
float sfH(vec2 p) { p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
float sfN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(sfH(i), sfH(i + vec2(1.0, 0.0)), f.x), mix(sfH(i + vec2(0.0, 1.0)), sfH(i + vec2(1.0, 1.0)), f.x), f.y); }
// interiors: retail, food, cafe, bar, grocery, pharmacy, clothes, bank, salon, electronics, lobby, empty, door
const vec3 SF_WALL[13] = vec3[13](vec3(0.78, 0.76, 0.72), vec3(0.62, 0.42, 0.28), vec3(0.5, 0.36, 0.24), vec3(0.24, 0.07, 0.05), vec3(0.86, 0.86, 0.84),
  vec3(0.82, 0.87, 0.92), vec3(0.74, 0.7, 0.68), vec3(0.66, 0.63, 0.57), vec3(0.88, 0.82, 0.8), vec3(0.07, 0.075, 0.09), vec3(0.58, 0.52, 0.44), vec3(0.56, 0.55, 0.53), vec3(0.42, 0.4, 0.37));
const vec3 SF_FLOOR[13] = vec3[13](vec3(0.42, 0.4, 0.37), vec3(0.26, 0.16, 0.1), vec3(0.32, 0.21, 0.13), vec3(0.1, 0.06, 0.04), vec3(0.58, 0.58, 0.55),
  vec3(0.62, 0.62, 0.62), vec3(0.36, 0.31, 0.28), vec3(0.42, 0.38, 0.32), vec3(0.52, 0.52, 0.52), vec3(0.12, 0.12, 0.13), vec3(0.3, 0.27, 0.24), vec3(0.32, 0.32, 0.3), vec3(0.22, 0.21, 0.2));
const vec3 SF_LIGHT[13] = vec3[13](vec3(1.0, 0.95, 0.88), vec3(1.0, 0.8, 0.58), vec3(1.0, 0.82, 0.62), vec3(1.0, 0.6, 0.4), vec3(0.9, 0.96, 1.0),
  vec3(0.92, 0.97, 1.0), vec3(1.0, 0.92, 0.84), vec3(1.0, 0.94, 0.86), vec3(1.0, 0.95, 0.92), vec3(0.8, 0.88, 1.0), vec3(1.0, 0.84, 0.64), vec3(0.6, 0.62, 0.64), vec3(1.0, 0.88, 0.7));
const float SF_SHELF[13] = float[13](0.85, 0.0, 0.45, 0.95, 1.0, 0.95, 0.75, 0.0, 0.25, 0.55, 0.0, 0.0, 0.0);
const float SF_FURN[13] = float[13](0.0, 1.0, 2.0, 2.0, 0.0, 2.0, 3.0, 2.0, 3.0, 2.0, 2.0, 0.0, 0.0);
// a room behind shop glass: pe = entry point (x along the front from the room's left edge, y above its floor, z 0),
// r = view ray (x along the front, y up, z into the room). Returns the lit colour; lamp = ceiling panel / screen glow
vec3 sfRoom(vec3 pe, vec3 r, float W, int ci, float seed, out float lamp) {
  float H = ci == 12 ? 2.7 : 3.3, D = ci == 12 ? 1.7 : 3.4 + 3.2 * seed;
  vec3 rr = vec3(abs(r.x) < 1e-4 ? 1e-4 : r.x, abs(r.y) < 1e-4 ? 1e-4 : r.y, max(r.z, 0.05));
  pe.x = clamp(pe.x, 0.01, W - 0.01); pe.y = clamp(pe.y, 0.01, H - 0.01);
  float tx = rr.x > 0.0 ? (W - pe.x) / rr.x : -pe.x / rr.x;
  float ty = rr.y > 0.0 ? (H - pe.y) / rr.y : -pe.y / rr.y;
  float tz = D / rr.z;
  float t = min(tx, min(ty, tz));
  vec3 h = pe + rr * t;
  lamp = 0.0;
  vec3 c = SF_WALL[ci];
  float face = t == tz ? 0.0 : (t == ty ? (rr.y > 0.0 ? 3.0 : 2.0) : 1.0);
  float shade = 1.0;
  if (face < 1.5) {
    float u = face < 0.5 ? h.x : h.z + (rr.x > 0.0 ? 7.0 : 0.0);
    float sh = SF_SHELF[ci];
    if (sh > 0.0 && h.y > 0.22 && h.y < 2.15) {
      float rowH = ci == 3 ? 0.36 : 0.42;
      float fy = fract((h.y - 0.22) / rowH), row = floor((h.y - 0.22) / rowH);
      float cols = ci == 3 ? 11.0 : ci == 6 ? 9.0 : 7.0;
      vec2 cell = vec2(floor(u * cols), row) + vec2(seed * 31.0 + face * 5.0, 0.0);
      float ht = ci == 6 ? 0.92 : 0.28 + 0.6 * sfH(cell + 1.7);
      float filled = step(fy, ht) * step(0.12, fract(u * cols)) * step(1.0 - sh, sfH(cell + 4.1));
      vec3 pc = 0.1 + 0.72 * vec3(sfH(cell + 2.1), sfH(cell + 3.3), sfH(cell + 5.7));
      if (ci == 3) pc = mix(vec3(0.12, 0.3, 0.08), vec3(0.6, 0.42, 0.12), sfH(cell + 6.1)); // bottles
      if (ci == 9) { pc = vec3(0.05); }
      c = mix(c, pc, filled);
      c = mix(c, vec3(0.22, 0.21, 0.2), step(fy, 0.05) * step(0.001, sh)); // the shelf boards
    }
    if (ci == 9 && face < 0.5 && h.y > 1.3 && h.y < 2.1) { float sx = fract(h.x / 1.1 + seed); float scr = step(0.1, sx) * step(sx, 0.85); c = mix(c, vec3(0.2, 0.45, 0.8) * (0.6 + 0.6 * sfH(vec2(floor(h.x / 1.1), 3.0))), scr); lamp += scr * 0.6; }
    if (ci == 10) {
      vec2 jp = vec2(u / 1.2, h.y / 0.6);
      c *= 0.9 + 0.1 * sfH(floor(jp) + seed * 9.0);
      c *= 1.0 - 0.25 * (1.0 - smoothstep(0.0, 0.04, min(fract(jp.x), fract(jp.y))));
      if (face < 0.5 && mod(h.x + seed * 5.0, 7.2) < 3.0 && h.y > 0.5) c = mix(vec3(0.3, 0.18, 0.09), vec3(0.4, 0.26, 0.14), step(0.5, fract(h.x * 6.0))); // wood slat panel
      if (face < 0.5 && abs(mod(h.x + 2.0 + seed * 3.0, 6.0) - 0.6) < 0.45 && h.y < 1.5 - 0.5 * abs(mod(h.x + 2.0 + seed * 3.0, 6.0) - 0.6)) c = vec3(0.1, 0.22, 0.08) * (0.6 + 0.8 * sfN(vec2(h.x, h.y) * 9.0)); // a plant
    }
    if (ci == 8 && h.y > 0.9 && h.y < 2.0) { float mx = fract(u / 1.4 + seed); float mir = step(0.2, mx) * step(mx, 0.8); c = mix(c, vec3(0.9, 0.92, 0.95), mir); }
    if (ci == 2 && face < 0.5 && h.y > 1.7 && h.y < 2.4 && abs(h.x - W * 0.5) < W * 0.3) { c = vec3(0.04); if (fract(h.y * 9.0) < 0.3 && fract(h.x * 1.3) < 0.7) c = vec3(0.85); } // menu board
    c *= mix(0.55, 1.0, smoothstep(0.06, 0.12, h.y)); // skirting
  } else if (face < 2.5) {
    vec2 tl = floor(vec2(h.x, h.z) * (ci == 4 || ci == 5 ? 3.0 : 2.0));
    c = SF_FLOOR[ci] * (0.86 + 0.14 * mod(tl.x + tl.y, 2.0));
  } else {
    c = vec3(0.82);
    vec2 pq = fract(vec2(h.x / 1.6 + seed, h.z / 1.6));
    float panel = ci == 1 || ci == 2 || ci == 3 || ci == 10 ? step(length(pq - 0.5), 0.09) : step(abs(pq.x - 0.5), 0.3) * step(abs(pq.y - 0.5), 0.1);
    lamp = panel * (ci == 11 ? 0.0 : 1.0);
    shade = 0.75;
  }
  // furniture: tables (food, cafe), a counter (cafe, bar, pharmacy, bank, electronics, lobby), clothes rails
  float furn = SF_FURN[ci];
  if (furn > 0.5) {
    // a counter across the room in front of the back wall
    if (furn > 1.5 && furn < 2.5) {
      // a counter (its front at z0, its top at 1.05 m), one per shop, one every 12 m along a long lobby
      float per = W > 14.0 ? 12.0 : 1e4, z0 = D - 1.7, x0 = W > 14.0 ? 4.0 + 3.0 * seed : W * (0.12 + 0.2 * seed), x1 = W > 14.0 ? x0 + 4.0 : W * (0.62 + 0.3 * seed);
      vec3 cc = ci == 10 ? vec3(0.26, 0.17, 0.1) : ci == 3 ? vec3(0.18, 0.08, 0.05) : vec3(0.36, 0.3, 0.26);
      float tf0 = (z0 - pe.z) / rr.z;
      vec3 q = pe + rr * tf0;
      float xm = mod(q.x, per);
      if (tf0 > 0.0 && tf0 < t && q.y < 1.05 && xm > x0 && xm < x1) { c = cc; t = tf0; h = q; face = 4.0; shade = 0.75; }
      else if (rr.y < 0.0) {
        float tt = (1.05 - pe.y) / rr.y; vec3 q2 = pe + rr * tt; float xm2 = mod(q2.x, per);
        if (tt > 0.0 && tt < t && q2.z > z0 && q2.z < z0 + 0.65 && xm2 > x0 && xm2 < x1) { c = cc * 1.5 + 0.06; t = tt; h = q2; face = 4.0; shade = 0.95; }
      }
    }
    // table tops on a 1.7 m grid (rays going down through the plane y = 0.75)
    if (furn < 1.5 || ci == 2) {
      float tt = (0.75 - pe.y) / rr.y;
      if (rr.y < 0.0 && tt > 0.0 && tt < t) { vec3 q = pe + rr * tt; vec2 cg = fract(vec2(q.x / 1.7 + seed, q.z / 1.7)); if (length(cg - 0.5) < 0.24 && q.z > 0.6) { c = vec3(0.3, 0.2, 0.13); t = tt; h = q; face = 4.0; shade = 0.9; } }
    }
    // clothes rails: a band of garments hanging from 1.5 m along the side walls' line
    if (furn > 2.5) {
      float tt = (1.45 - pe.y) / rr.y;
      if (rr.y < 0.0 && tt > 0.0 && tt < t) { vec3 q = pe + rr * tt; if (abs(fract(q.z / 2.2 + seed) - 0.5) < 0.12 && q.z > 0.7) { vec2 cl = vec2(floor(q.x * 8.0), floor(q.z / 2.2)); c = 0.1 + 0.6 * vec3(sfH(cl + 1.1), sfH(cl + 2.2), sfH(cl + 3.3)); t = tt; h = q; face = 4.0; } }
    }
  }
  // the light: brighter near the front and under the ceiling lamps, a little falloff into the corners
  float depth = clamp(h.z / D, 0.0, 1.0);
  shade *= mix(1.0, 0.62, depth) * mix(0.8, 1.0, smoothstep(0.0, 1.2, h.y));
  return c * shade * SF_LIGHT[ci];
}
`;

/**
 * The street-level material (one for every tile): MeshStandardMaterial, vertex colours, per-vertex roughness /
 * metalness / glow / pattern, the glass rooms and the sign atlas. Uniforms in material.userData.uniforms.
 * @param {{ atlas?: THREE.Texture|null }} [o]
 */
export function createStorefrontMaterial(o = {}) {
  const U = {
    uSignAtlas: { value: o.atlas || null }, uNight: { value: 0 },
    uShopDay: { value: 0.4 }, uShopNight: { value: 1.1 }, uSignDay: { value: 0.12 }, uSignNight: { value: 2.4 },
  };
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: 1 });
  m.name = 'storefronts';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aMat;\nattribute vec4 aAux;\nvarying vec4 vGMat;\nvarying vec4 vGAux;\nvarying vec3 vGPos;\nvarying vec3 vGNrm;')
      .replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_COLOR\nvColor.rgb = pow(vColor.rgb, vec3(2.2)); // sRGB bytes\n#endif')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGMat = aMat; vGAux = aAux; vGPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vGNrm = normalize(mat3(modelMatrix) * normal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_COMMON}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float gPat = floor(vGMat.w * 255.0 + 0.5);
float gRough = vGMat.x, gMetal = vGMat.y;
vec3 gEm = vec3(0.0);
vec3 gNw = normalize(vGNrm);
vec2 gT = vec2(dot(vGPos.xz, normalize(vec2(-gNw.z, gNw.x) + 1e-5)), vGPos.y); // along the surface, up
vec2 gSgUv = vGAux.xy, gSgDx = dFdx(gSgUv), gSgDy = dFdy(gSgUv);
float gSlat = 0.0;
if (gPat == 1.0) {
  float ph = fract(gT.y / 0.075); gSlat = ph;
  diffuseColor.rgb *= 0.62 + 0.38 * smoothstep(0.0, 0.18, ph) * (1.0 - 0.5 * smoothstep(0.8, 1.0, ph));
  diffuseColor.rgb *= 0.78 + 0.34 * sfN(gT * vec2(1.3, 0.9));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.08, 0.04), 0.3 * smoothstep(0.7, 0.95, sfN(vec2(gT.x * 9.0, gT.y * 0.6))));
} else if (gPat == 2.0) {
  float v = sfN(gT * vec2(3.0, 5.0)) * 0.6 + sfN(gT * 17.0) * 0.4; diffuseColor.rgb *= 0.84 + 0.32 * v;
  gRough *= 0.8 + 0.5 * sfN(gT * 9.0);
} else if (gPat == 3.0 || gPat == 5.0 || gPat == 7.0) {
  diffuseColor.rgb *= 0.86 + 0.14 * sfN(gT * vec2(60.0, 6.0));
  if (gPat > 4.5) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74, 0.71, 0.64) * (gPat > 6.5 ? 0.45 : 1.0) * (0.86 + 0.14 * sfN(gT * 50.0)), step(0.5, fract(gT.x / 0.62)));
} else if (gPat == 4.0) {
  diffuseColor.rgb *= 0.9 + 0.2 * sfN(vec2(gT.x * 2.0, gT.y * 90.0));
} else if (gPat == 6.0) {
  // shop glass: a room behind it (interior mapping in the front's own frame), a dark pane that reflects the street
  vec3 Tw = vec3(-gNw.z, 0.0, gNw.x);
  vec3 Vw = normalize(vGPos - cameraPosition);
  vec3 rv = vec3(dot(Vw, Tw), Vw.y, -dot(Vw, gNw));
  float lamp = 0.0;
  int ci = int(clamp(floor(vGAux.w + 0.001), 0.0, 12.0));
  vec3 room = sfRoom(vec3(vGAux.x, vGAux.y, 0.0), rv, max(vGAux.z, 0.6), ci, fract(vGAux.w), lamp);
  float L = mix(uShopDay, uShopNight, uNight) * (ci == 11 ? mix(0.55, 0.04, uNight) : ci == 10 ? mix(1.0, 0.55, uNight) : 1.0);
  gEm = room * L + SF_LIGHT[ci] * lamp * L * 2.2;
  diffuseColor.rgb = vec3(0.012);
  gRough = 0.05; gMetal = 0.0;
} else if (gPat == 8.0) {
  // a sign from the atlas (vGAux: uv, glow, kind): painted by day, the bright parts lit at night
  vec3 a = textureGrad(uSignAtlas, gSgUv, gSgDx, gSgDy).rgb;
  diffuseColor.rgb = a;
  gRough = vGAux.w > 1.5 ? 0.3 : 0.42; gMetal = vGAux.w > 1.5 ? 0.85 : 0.0;
  float lum = dot(a, vec3(0.3, 0.59, 0.11));
  gEm = a * smoothstep(0.06, 0.4, lum) * mix(uSignDay, uSignNight, uNight) * vGAux.z;
}
`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
roughnessFactor = gRough;
metalnessFactor = gMetal;
#ifdef ENGINE_GBUFFER
engineGbRoughness = roughnessFactor;
#endif`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if (gPat == 1.0) { vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); normal = normalize(normal + upV * (0.9 * cos(gSlat * 6.2832))); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vGMat.z * 4.0 * mix(0.35, 1.0, uNight) + gEm;');
  };
  m.customProgramCacheKey = () => 'storefronts-1';
  m.userData.uniforms = U;
  return m;
}

// ------------------------------------------------------------------ placement
const isTall = (st, h) => h >= 12 && /^(office|res|masonry|glass|modern)$/.test(st.cat);

/**
 * The street level of the buildings of a MapWorld: built per tile (see the header). Create with storefronts(o).
 */
export class Storefronts {
  constructor(o = {}) {
    this.o = { ...STOREFRONT_DEFAULTS, ...o };
    this.group = new THREE.Group(); this.group.name = 'storefronts';
    this.world = null; this.material = null; this.atlas = null; this.streamer = null; this.layer = null; this.tiles = [];
    this.counts = { shops: 0, lease: 0, closed: 0, service: 0, docks: 0, doors: 0, lobbies: 0, offices: 0, awnings: 0, signs: 0, blades: 0, standpipes: 0, drains: 0, cameras: 0, vents: 0, lamps: 0, parking: 0 };
    this.points = { pois: 0, entrances: 0, frame: null };
  }

  /** MapWorld afterBuildings hook: plan the tiles, draw the sign atlas, join the streamer. */
  attach(ctx) {
    const world = ctx.world, O = this.o;
    this.world = world;
    const BO = world.opts.buildings || {}, style = { ...DEFAULT_BUILDING_STYLE, ...(BO.style || {}) };
    this.style = style; this.infer = !!BO.infer;
    if (style.storeDressing !== false) console.warn('[storefronts] buildings.style.storeDressing is not false: the engine\'s shop-front boards and awnings will stand inside the shop fronts');
    this.groundAt = ctx.groundAt;
    this.probe = new BuildingBuilder(world.bounds, { groundAt: ctx.groundAt, offset: world.offset, grid: false, style: BO.style || null });
    const raster = world.raster;
    this.isStreet = raster ? (x, z) => raster.any(x, z, 1.6, RBIT.ROAD | RBIT.SIDEWALK) : () => true;
    this._points(world);
    // the sign atlas (real names: the named POIs nearest the spawn first)
    const names = [];
    if (O.names) for (const p of this.pois) if (p.n && p.cat !== 'office') names.push({ name: p.n, cat: p.cat, d: Math.hypot(p.x, p.z) });
    names.sort((p, q) => p.d - q.d);
    this.atlas = buildShopSignAtlas({ size: O.atlasSize, names });
    this.material = createStorefrontMaterial({ atlas: this.atlas.texture });
    // tiles: buildings by centroid in `cell` squares
    const list = world.data.buildings, fps = world._footprints || null, cells = new Map(), cs = O.cell;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (!b || b.lod || b._lm || b._dsup || b.water) continue;
      if (O.skip) { try { if (O.skip(b, i)) continue; } catch { /* keep it */ } }
      let F = fps ? fps[i] : undefined;
      if (F === undefined) { try { F = this.probe.footprint(b); } catch { F = null; } }
      if (!F || F.mh > 0.5) continue;
      const key = `${Math.floor(F.c[0] / cs)},${Math.floor(F.c[1] / cs)}`;
      let t = cells.get(key);
      if (!t) cells.set(key, (t = { i: Math.floor(F.c[0] / cs), j: Math.floor(F.c[1] / cs), ids: [], minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity }));
      t.ids.push(i);
      for (const q of F.outer) { if (q[0] < t.minX) t.minX = q[0]; if (q[0] > t.maxX) t.maxX = q[0]; if (q[1] < t.minZ) t.minZ = q[1]; if (q[1] > t.maxZ) t.maxZ = q[1]; }
    }
    this._fps = fps;
    // a streamer of its own (MapWorld's reports its own layers only), updated from the plugin's update
    const S = this.streamer = new TileStreamer({ budgetMs: O.budgetMs, maxConcurrent: 1, urgentRadius: O.urgentRadius, lookAhead: 1.5 });
    const R = O.radius, keep = O.keep;
    this.layer = S.addLayer({
      name: 'storefronts', radius: R, keep,
      want: (t, view, _s, px, pz) => {
        const d = Math.min(TileStreamer.rectDist(t, view.x, view.z), TileStreamer.rectDist(t, px, pz));
        const dv = Math.hypot(d, Math.max(0, view.h || 0));
        t.d = dv; t.prio = dv - R;
        return dv <= R || (t.level >= 1 && dv <= R + keep) ? 1 : 0;
      },
    });
    for (const c of cells.values()) {
      const t = { minX: c.minX - 3, maxX: c.maxX + 3, minZ: c.minZ - 3, maxZ: c.maxZ + 3, ids: c.ids, mesh: null };
      t.build = () => this._build(t);
      t.dispose = () => this._dispose(t);
      this.tiles.push(S.addTile(this.layer, c.i, c.j, t));
    }
    return this.group;
  }

  /** Map points (opt-in city.json data): POIs and entrances, moved into the world frame, in a 16 m hash. */
  _points(world) {
    const d = world.data || {};
    const nz = (a) => (Array.isArray(a) && a.length ? a : null);
    const pois = nz(world.pois) || nz(d.pois) || [], ents = nz(world.entrances) || nz(d.entrances) || [];
    const raw = [];
    for (const p of pois) if (p && Number.isFinite(p.x) && Number.isFinite(p.z)) raw.push({ x: p.x, z: p.z, k: p.k, v: p.v, n: p.n || null, area: !!p.a, ent: false });
    for (const e of ents) if (Array.isArray(e) && Number.isFinite(e[0]) && Number.isFinite(e[1])) raw.push({ x: e[0], z: e[1], main: e[2] === 1, ent: true });
    // world or bake frame? whichever puts more of them on or next to a building
    let shift = null;
    if (raw.length && world.raster && world.offset && (world.offset.x || world.offset.z)) {
      let hw = 0, hb = 0;
      const step = Math.max(1, Math.floor(raw.length / 300));
      for (let k = 0; k < raw.length; k += step) {
        const p = raw[k];
        if (world.raster.any(p.x, p.z, 3, RBIT.BUILDING)) hw++;
        if (world.raster.any(p.x - world.offset.x, p.z - world.offset.z, 3, RBIT.BUILDING)) hb++;
      }
      if (hb > hw) shift = world.offset;
    }
    this.points.frame = raw.length ? (shift ? 'bake' : 'world') : null;
    const H = this.pointHash = new Map(), cs = 16;
    this.pois = [];
    for (const p of raw) {
      if (shift) { p.x -= shift.x; p.z -= shift.z; }
      if (!p.ent) { p.cat = signCategory(p); this.pois.push(p); this.points.pois++; } else this.points.entrances++;
      const key = `${Math.floor(p.x / cs)},${Math.floor(p.z / cs)}`;
      let a = H.get(key); if (!a) H.set(key, (a = [])); a.push(p);
    }
  }
  /** Map points within r of (x, z). */
  _near(x, z, r, out = []) {
    out.length = 0;
    const H = this.pointHash; if (!H || !H.size) return out;
    const cs = 16, i0 = Math.floor((x - r) / cs), i1 = Math.floor((x + r) / cs), j0 = Math.floor((z - r) / cs), j1 = Math.floor((z + r) / cs);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const a = H.get(`${i},${j}`); if (a) for (const p of a) if (Math.hypot(p.x - x, p.z - z) <= r) out.push(p); }
    return out;
  }

  /** The kit of one building (index i) into K. Returns K. */
  dress(K, i) {
    const world = this.world, b = world.data.buildings[i];
    if (!b || b.lod || b._lm || b._dsup) return K;
    let F = this._fps ? this._fps[i] : undefined;
    if (F === undefined) { try { F = this.probe.footprint(b); } catch { F = null; } }
    if (!F || F.mh > 0.5) return K;
    const R = mulberry32((((hashStr(String(b.n || '')) * 1e9) ^ (i * 2246822519)) + this.o.seed) >>> 0);
    const ctx = { o: this.o, counts: this.counts, atlas: this.atlas, fronts: this._fronts || null };
    const D = b.d ? (b.d._r ? b.d : resolveDescriptor(b.d)) : this.infer ? (b._di !== undefined ? b._di : (b._di = inferDescriptor(b, F))) : null;
    if (D && D.form !== 'house') { this._described(K, b, F, D, R, ctx); return K; }
    const rnd = mulberry32(((hashStr(String(b.n || '')) * 1e9) ^ (i * 2654435761)) >>> 0); // the builder's own seed
    const st = buildingStyle(b, F.h, F.area, rnd, { xb: F.c[0] + world.offset.x, zb: F.c[1] + world.offset.z }, this.style);
    if (st.cat === 'shed' || b.water) return K;
    // the ground floor the builder builds: the grammar's (facadePlan: style.grammar), else a floor of h / round(h / floorH)
    const G = st.grammar && (st.win >= 0 || st.curtain) ? facadePlan(st, F.h) : null;
    const floors = Math.max(1, Math.round(F.h / st.floorH)), fh = F.h / floors;
    const gH = Math.max(2.8, G ? G.gH : st.groundH ?? fh);
    if (F.h < 3.2) return K;
    const walls = this._streetWalls(F.outer);
    if (!walls.length) return K;
    // map points on this building's walls: shops (POIs), lobbies / doors (entrances)
    const near = [];
    const marks = walls.map(() => []);
    for (const p of this._near(F.c[0], F.c[1], Math.sqrt(F.area) + 12, near)) {
      let best = -1, bd = p.area ? Infinity : 8, bs = 0;
      walls.forEach((w, k) => {
        const dx = p.x - w.F.ax, dz = p.z - w.F.az, s = dx * w.F.tx + dz * w.F.tz, o = dx * w.F.nx + dz * w.F.nz;
        if (s < -1 || s > w.F.L + 1) return;
        const dd = Math.abs(o) + (p.area ? -w.F.L * 0.05 : 0);
        if (dd < bd) { bd = dd; best = k; bs = clamp(s, 0.5, w.F.L - 0.5); }
      });
      if (best < 0 && p.area) { let wl = 0; walls.forEach((w, k) => { if (w.F.L > wl) { wl = w.F.L; best = k; bs = w.F.L / 2; } }); }
      if (best >= 0) marks[best].push({ s: bs, poi: p.ent ? null : p, ent: p.ent ? p : null });
    }
    const dense = this.points.pois > 0 && this._near(F.c[0], F.c[1], 120, []).filter((p) => !p.ent && p.cat !== 'office').length >= 8;
    // a lobby on the widest street wall of offices / hotels / apartments, or where a main entrance is
    let lobbyWall = -1, lobbyS = 0;
    walls.forEach((w, k) => { for (const m of marks[k]) if (m.ent && m.ent.main && lobbyWall < 0) { lobbyWall = k; lobbyS = m.s; } });
    const hotel = marks.some((m) => m.some((q) => q.poi && q.poi.cat === 'hotel'));
    const office = marks.some((m) => m.some((q) => q.poi && q.poi.cat === 'office'));
    if (lobbyWall < 0 && (isTall(st, F.h) || hotel || office)) {
      let wl = 0; walls.forEach((w, k) => { if (w.F.L > wl) { wl = w.F.L; lobbyWall = k; } });
      if (lobbyWall >= 0) lobbyS = walls[lobbyWall].F.L * (0.35 + 0.3 * R());
    }
    walls.forEach((w, k) => {
      const Fw = w.F, z = this._levels(Fw, F, gH, w.a, w.b);
      const slots = [];
      for (const m of marks[k]) {
        if (m.poi && m.poi.cat !== 'office' && m.poi.cat !== 'hotel') slots.push({ s: m.s, cat: m.poi.cat, name: m.poi.n, door: false });
        else if (m.ent && !m.ent.main) slots.push({ s: m.s, door: true });
      }
      // shops where the style has them, a POI says so, or (the `shops` share) on a mixed-use street wall anyway
      const mixed = /^(office|masonry|res|modern)$/.test(st.cat) && F.h < 60 && Fw.L >= 8;
      const shopsHere = (st.store || slots.some((q) => q.cat) || (mixed && !this.points.pois && R() < this.o.shops)) && Fw.L >= 3;
      const officeHere = !shopsHere && w.b - w.a >= 6 && ((/^(office|glass)$/.test(st.cat) && F.h > 14) || (k === lobbyWall && F.h > 20));
      // the runs between the grammar's piers (solid corner piers, a wider one every few bays on long walls): the glass
      // of a front never runs through a pier
      const segs = (G ? this.probe.grammarCols(Fw, st).filter((c) => !c.pier) : [{ sa: 0, sb: Fw.L }])
        .map((c) => [Math.max(c.sa, w.a), Math.min(c.sb, w.b)]).filter(([p, q]) => q - p > 0.8);
      // the lobby inside one run: the one that holds lobbyS, else the widest
      let lob = k === lobbyWall && segs.length > 0, lobbyW = 0, lobbyAt = null, lseg = null;
      if (lob) {
        lseg = segs.find(([p, q]) => lobbyS >= p && lobbyS <= q) || segs.reduce((p, q) => (q[1] - q[0] > p[1] - p[0] ? q : p));
        lobbyW = Math.min(clamp(Fw.L * 0.22, 3.6, F.h > 30 ? 6.5 : 4.6), lseg[1] - lseg[0] - 1.4);
        if (lobbyW < 3.4) { lob = false; lobbyW = 0; lseg = null; } else lobbyAt = clamp(lobbyS, lseg[0] + lobbyW / 2 + 0.7, lseg[1] - lobbyW / 2 - 0.7);
      }
      if (shopsHere || officeHere) {
        segs.forEach((sg, j) => {
          const zl = lseg === sg ? { lobbyAt, lobbyW } : { lobbyAt: null, lobbyW: 0 };
          if (shopsHere) shopRun(K, Fw, sg[0], sg[1], z, R, ctx, { slots: slots.filter((q) => q.s >= sg[0] - 0.5 && q.s <= sg[1] + 0.5), ...zl, prewar: st.prewar || (b.sd > 0 && b.sd < 1940), h: F.h, sparse: dense && !slots.some((q) => q.cat), door: j === 0 && !lob && F.h > 7 && F.h < 30 && sg[1] - sg[0] > 11 });
          else officeFront(K, Fw, sg[0], sg[1], z, R, ctx, { ...zl, h: F.h });
        });
        if (!segs.length) plainWall(K, Fw, w.a, w.b, z, R, ctx, { h: F.h });
      } else {
        // a plain street wall: base course and clutter, a lobby or an entry door, doors at map entrances
        const cuts = [];
        if (lob) {
          if (F.h > 14) { lobby(K, Fw, lobbyAt, lobbyW, z, R, ctx, { canopy: F.h > 18, hotel }); cuts.push([lobbyAt - lobbyW / 2 - 0.6, lobbyAt + lobbyW / 2 + 0.6]); }
          else { entryDoor(K, Fw, lobbyAt, z, R, ctx); cuts.push([lobbyAt - 0.9, lobbyAt + 0.9]); }
        } else if (/^(res|masonry)$/.test(st.cat) && Fw.L > 8 && segs.length && R() < 0.55) {
          const sg = segs.reduce((p, q) => (q[1] - q[0] > p[1] - p[0] ? q : p));
          const s = clamp(sg[0] + (sg[1] - sg[0]) * (0.25 + 0.5 * R()), sg[0] + 1.2, sg[1] - 1.2);
          entryDoor(K, Fw, s, z, R, ctx); cuts.push([s - 0.9, s + 0.9]);
        }
        for (const q of slots) if (q.door && !cuts.some(([p0, p1]) => q.s > p0 - 1 && q.s < p1 + 1)) { entryDoor(K, Fw, q.s, z, R, ctx); cuts.push([q.s - 0.9, q.s + 0.9]); }
        if (!lob && F.h > 20 && Fw.L > 14 && R() < 0.3) {
          const s = clamp(w.a + (w.b - w.a) * R(), w.a + 1.5, w.b - 1.5);
          if (!cuts.some(([p0, p1]) => s > p0 - 1.5 && s < p1 + 1.5)) {
            shopBay(K, Fw, s - 0.8, s + 0.8, z, { type: 'service', lone: true, pil: pick(PILASTER, R()), frame: pick(FRAME, R()), riser: pick(RISER, R()), board: C('#222222') }, R, ctx);
            cuts.push([s - 0.8, s + 0.8]);
          }
        }
        cuts.sort((p, q) => p[0] - q[0]);
        let s = w.a, first = true;
        for (const [p0, p1] of [...cuts, [w.b, w.b]]) {
          if (p0 - s > 0.5) plainWall(K, Fw, s, Math.min(p0, w.b), z, R, ctx, { h: F.h, drain: first && F.h < 32 && R() < 0.5 });
          s = Math.max(s, p1); first = false;
        }
        // a sconce now and then on long plain walls
        if (w.b - w.a > 10 && R() < 0.5) { const sl = w.a + 2 + R() * (w.b - w.a - 4); if (!cuts.some(([p0, p1]) => sl > p0 - 0.5 && sl < p1 + 0.5)) { sconce(K, Fw, sl, z.g + Math.min(3, gH - 0.6)); this.counts.lamps++; } }
      }
    });
    return K;
  }

  /** Street walls of an outer ring: { F (frame), a, b (the run, inset at concave corners) } with L > 3. */
  _streetWalls(ring) {
    const out = [], n = ring.length;
    for (let k = 0; k < n; k++) {
      const p = ring[(k + n - 1) % n], a = ring[k], b = ring[(k + 1) % n], q = ring[(k + 2) % n];
      const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
      if (L <= 3) continue;
      const nx = dz / L, nz = -dx / L, mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      if (!this.isStreet(mx + nx * 4.5, mz + nz * 4.5)) continue;
      const F = wallFrame(a, b, nx, nz);
      // concave corners (the ring turns right): keep the run clear of the other wall
      const cr = (u, v, w) => (v[0] - u[0]) * (w[1] - v[1]) - (v[1] - u[1]) * (w[0] - v[0]);
      const inA = cr(p, a, b) < -1e-6 ? 0.6 : 0, inB = cr(a, b, q) < -1e-6 ? 0.6 : 0;
      // the run in the frame's s (s = 0 at whichever end T starts)
      const sa = F.flip ? inB : inA, sb = L - (F.flip ? inA : inB);
      if (sb - sa > 1.5) out.push({ F, a: sa, b: sb, k });
    }
    return out;
  }

  /** Street and floor levels along a wall run: g (the sidewalk at the wall), gLow, gH, yG (glass head), yF (fascia top). */
  _levels(F, fp, gH, a, b) {
    const W = this.world, y = fp.base + 1;
    const at = (s) => W.getGroundHeight(...xz(F.P(s, 0, 0.7)), y, 1.6);
    const gs = [at(a + 0.3), at((a + b) / 2), at(b - 0.3)];
    const g = Math.max(...gs), gLow = Math.min(...gs, fp.base);
    const top = gH <= 5.4 ? gH - 0.04 : 0.82 * gH + 0.3;
    const fasc = clamp(0.2 * gH, 0.62, 1.05);
    return { g, gLow, gH, h: fp.h, yF: g + top, yG: g + top - fasc };
  }

  /** Described buildings: retail ground floors, lobby plaques and lamps, the parking entrance. */
  _described(K, b, F, D, R, ctx) {
    if (D.form === 'parking') {
      const walls = this._streetWalls(F.outer); if (!walls.length) return;
      const w = walls.reduce((p, q) => (q.b - q.a > p.b - p.a ? q : p)), z = this._levels(w.F, F, 3.2, w.a, w.b), s = (w.a + w.b) / 2;
      // shops along the deck's street walls (a retail ground floor, or a share of them), either side of the entrance
      for (const q of walls) {
        if (q.b - q.a < 8 || (D.ground.use !== 'retail' && R() > 0.6)) continue;
        const zq = this._levels(q.F, F, 3.4, q.a, q.b);
        if (q === w) { if (s - 4.6 - q.a > 6) shopRun(K, q.F, q.a, s - 4.6, zq, R, ctx, { h: F.h }); if (q.b - s - 4.6 > 6) shopRun(K, q.F, s + 4.6, q.b, zq, R, ctx, { h: F.h }); }
        else shopRun(K, q.F, q.a, q.b, zq, R, ctx, { h: F.h });
      }
      const sl = this.atlas && this.atlas.blade('PARKING');
      if (sl) bladeSign(K, w.F, s + 3.2, 0.25, 0.7, z.g + 2.8, z.g + 5.2, sl, C('#20242a'));
      // a height bar on two posts and a barrier arm
      const yb = z.g + 2.3, yellow = C('#e0b020'), dark = C('#151515');
      for (const e of [s - 2.6, s + 2.6]) box(K, w.F, e - 0.06, e + 0.06, z.gLow, yb + 0.15, 0.6, 0.72, dark, MAT.paint, 'ftblr');
      for (let k = 0; k < 8; k++) box(K, w.F, s - 2.6 + k * 0.65, s - 2.6 + (k + 1) * 0.65, yb, yb + 0.15, 0.6, 0.72, k % 2 ? dark : yellow, MAT.paint, 'fb');
      box(K, w.F, s + 0.6, s + 0.9, z.g, z.g + 1.0, 0.2, 0.55, C('#b8b8b4'), MAT.steel, 'ftblr');
      for (let k = 0; k < 6; k++) box(K, w.F, s + 0.9 + k * 0.45, s + 0.9 + (k + 1) * 0.45, z.g + 0.88, z.g + 0.96, 0.33, 0.41, k % 2 ? C('#d01818') : C('#f0f0f0'), MAT.paint, 'ftblr');
      this.counts.parking++;
      return;
    }
    if (D.form !== 'tiers' || !D.ground.use || D.ground.use === 'plaza' || D.ground.use === 'arcade') return;
    // the builder's ground-floor height (BuildingForms.js tiers)
    const H = F.h, fhWant = D.floorHeightSet ? D.floorHeight : D.floors ? clamp(H / D.floors, 2.7, 6.5) : D.floorHeight || 3.8;
    let gH = clamp(D.ground.height ?? (H > 60 ? 2 * fhWant : H > 22 ? 1.5 * fhWant : fhWant + 0.6), 3, Math.min(D.ground.height ? 40 : 16, H * 0.3));
    if (gH < 2.8 || H - gH < 2.6) return;
    const walls = this._streetWalls(F.outer);
    if (D.ground.use === 'retail') {
      for (const w of walls) if (w.F.L >= 6) shopRun(K, w.F, w.a, w.b, this._levels(w.F, F, gH, w.a, w.b), R, ctx, { h: H, prewar: D.material === 'brick' });
      return;
    }
    // lobby: the builder's entrance (the widest street face among the four longest edges, a canopy at its middle)
    const ring = F.outer, n = ring.length, order = [...Array(n).keys()].sort((p, q) => Math.hypot(ring[(q + 1) % n][0] - ring[q][0], ring[(q + 1) % n][1] - ring[q][1]) - Math.hypot(ring[(p + 1) % n][0] - ring[p][0], ring[(p + 1) % n][1] - ring[p][1]));
    let front = -1;
    for (const k of order.slice(0, 4)) {
      const a = ring[k], c = ring[(k + 1) % n], L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (L > 5 && this.isStreet((a[0] + c[0]) / 2 + ((c[1] - a[1]) / L) * 4.5, (a[1] + c[1]) / 2 - ((c[0] - a[0]) / L) * 4.5)) { front = k; break; }
    }
    if (front < 0) front = order[0];
    const a = ring[front], c = ring[(front + 1) % n], L = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const w = clamp(L * 0.28, 4, 11), yc = clamp(gH - 0.9, 3, 4.6), entrance = L > 7;
    // the lobby's glazing as an office front (piers, plinth, transom, head band) on every street wall, round the entrance
    const metal = D.material === 'glass' || D.material === 'metal', piers = metal ? pick([C('#2a2c2e'), C('#5c5f62'), C('#3a3530')], R()) : pick(PILASTER, R());
    if (D.archetype !== 'cylinder-tower') for (const q of walls) {
      if (q.F.L < 6) continue;
      const zq = this._levels(q.F, F, gH, q.a, q.b);
      officeFront(K, q.F, q.a, q.b, zq, R, ctx, { h: H, top: zq.g + Math.min(gH, 8) - 0.04, piers, skip: q.k === front && entrance ? [L / 2 - w / 2 - 0.9, L / 2 + w / 2 + 0.9] : null });
    }
    if (!entrance) return;
    const Fw = wallFrame(a, c, (c[1] - a[1]) / L, -(c[0] - a[0]) / L), z = this._levels(Fw, F, gH, 0, L);
    sconce(K, Fw, L / 2 - w / 2 - 0.5, z.g + Math.min(yc - 0.4, 2.8)); sconce(K, Fw, L / 2 + w / 2 + 0.5, z.g + Math.min(yc - 0.4, 2.8));
    if (this.atlas) signQuad(K, Fw, L / 2 - w / 2 - 0.95, L / 2 - w / 2 - 0.35, z.g + 1.45, z.g + 1.75, 0.03, this.atlas.plaque(R()), 0, 2);
    box(K, Fw, L / 2 - w / 2 - 1.2, L / 2 - w / 2 - 0.25, z.g + 1.4, z.g + 1.8, 0, 0.025, C('#3a3a3a'), MAT.metal, 'ftblr');
    this.counts.lamps += 2;
  }

  /** Tile build (generator: one building a step); the result attaches one mesh. */
  * _build(t) {
    const K = new StorefrontKit(), fronts = [];
    for (const i of t.ids) {
      this._fronts = fronts;
      try { this.dress(K, i); } catch (e) { console.warn('[storefronts] building', i, e); }
      this._fronts = null;
      yield;
    }
    const cx = (t.minX + t.maxX) / 2, cz = (t.minZ + t.maxZ) / 2;
    const geo = K.geometry(cx, 0, cz);
    let bytes = 0;
    if (geo) for (const k in geo.attributes) bytes += geo.attributes[k].array.byteLength;
    if (geo && geo.index) bytes += geo.index.array.byteLength;
    return {
      bytes,
      attach: () => {
        if (!geo) return;
        const m = new THREE.Mesh(geo, this.material);
        m.name = 'storefronts'; m.position.set(cx, 0, cz); m.castShadow = false; m.receiveShadow = true;
        m.matrixAutoUpdate = false; m.updateMatrix(); m.userData.streamed = true;
        t.mesh = m; t.tris = K.tris; t.fronts = fronts; t.geoBytes = bytes;
        this.group.add(m);
      },
      discard: () => { if (geo) geo.dispose(); },
    };
  }
  _dispose(t) {
    if (!t.mesh) return;
    this.group.remove(t.mesh); t.mesh.geometry.dispose(); t.mesh = null; t.tris = 0; t.fronts = null;
  }

  /** Per frame (MapWorld plugin update): night uniforms; the own streamer when the world has none. */
  update(dt, cameraPos, darkness, world) {
    if (!this.material) return;
    const U = this.material.userData.uniforms, a = world && world.atmo;
    U.uNight.value = a && Number.isFinite(a.windowGlow) ? Math.min(1, Math.max(a.windowGlow, darkness || 0)) : darkness || 0;
    if (cameraPos && this.streamer) {
      const v = this._view || (this._view = { x: 0, y: 0, z: 0, h: 0 });
      v.x = cameraPos.x; v.y = cameraPos.y; v.z = cameraPos.z; v.h = cameraPos.y - (world ? world.getGroundHeight(cameraPos.x, cameraPos.z) : 0);
      this.streamer.update(v, dt);
    }
    if (cameraPos && world && world.clustered && this.o.lights > 0) this._lights(dt, cameraPos, world, a ? a.darkness : darkness);
  }

  /**
   * Night: the nearest lit fronts (open shops, lobbies) light the sidewalk in front of them, as lights appended to the
   * world's ClusteredLights after the lamps (world.props.lightPool.pushed of them; the pool re-pushes only when the
   * camera moved, so the shop lights start there every frame). The candidates are re-picked every 0.3 s (no allocation
   * per frame).
   */
  _lights(dt, cam, world, dark) {
    const cl = world.clustered, LP = world.props && world.props.lightPool;
    const base = LP && LP.mode === 'clustered' ? LP.pushed | 0 : this._clEnd === cl.count ? this._clBase : cl.count;
    if (!(dark > 0.3)) { if (this._clEnd === cl.count && this._clEnd > base) cl.count = base; this._clEnd = -1; return; }
    const N = this.o.lights, L = this._lit || (this._lit = { list: [], d: [], t: 1 });
    L.t += dt;
    if (L.t > 0.3) {
      L.t = 0; L.list.length = 0; L.d.length = 0;
      for (const t of this.tiles) {
        if (!t.fronts || TileStreamer.rectDist(t, cam.x, cam.z) > 90) continue;
        for (const f of t.fronts) {
          if (f.type !== 'open' && f.type !== 'lobby') continue;
          const d = (f.x - cam.x) ** 2 + (f.z - cam.z) ** 2;
          if (L.list.length < N) { L.list.push(f); L.d.push(d); continue; }
          let w = 0; for (let k = 1; k < N; k++) if (L.d[k] > L.d[w]) w = k;
          if (d < L.d[w]) { L.list[w] = f; L.d[w] = d; }
        }
      }
    }
    const k = Math.min(1, (dark - 0.3) / 0.3) * this.o.lightIntensity;
    let n = 0;
    for (const f of L.list) {
      if (base + n >= cl.maxLights) break;
      const lobby = f.type === 'lobby';
      cl.setLight(base + n, f.x + f.nx * 1.4, f.y + 2.3, f.z + f.nz * 1.4, lobby ? 9 : 7.5, k * 1.0, k * (lobby ? 0.78 : 0.82), k * (lobby ? 0.55 : 0.62), 2);
      n++;
    }
    cl.count = base + n; this._clBase = base; this._clEnd = base + n;
  }

  /** Build (synchronously) every tile within r of (x, z), e.g. headless tests and stills. Returns the tiles built. */
  buildNear(x, z, r = this.o.radius) {
    let n = 0;
    for (const t of this.tiles) {
      if (t.level > 0 || TileStreamer.rectDist(t, x, z) > r) continue;
      const it = this._build(t); let s = it.next(); while (!s.done) s = it.next();
      s.value.attach(); t.level = 1; n++;
    }
    return n;
  }

  /**
   * The fronts of the resident tiles within r of (x, z), nearest first: [{ type ('open', 'lease', 'closed', 'service',
   * 'dock', 'door', 'lobby'), x, y (the street at the wall), z, nx, nz (the wall's outward normal), w, d }] (poses).
   */
  frontsNear(x, z, r = 50) {
    const out = [];
    for (const t of this.tiles) if (t.fronts) for (const f of t.fronts) { const d = Math.hypot(f.x - x, f.z - z); if (d <= r) out.push({ ...f, d }); }
    return out.sort((p, q) => p.d - q.d);
  }

  /** True while tiles are waiting to be built or freed (stills wait for it). */
  get busy() { const s = this.streamer && this.streamer.stats; return !!(s && (s.pending || s.building)); }

  /** Resident tiles, their triangles and geometry MB, the atlas MB (with mips); counts: what every build so far placed. */
  stats() {
    let tiles = 0, tris = 0, bytes = 0, meshes = 0;
    for (const t of this.tiles) if (t.mesh) { tiles++; meshes++; tris += t.mesh.geometry.index.count / 3; bytes += t.geoBytes || 0; } // (arrays may be dropped after upload: render/Memory.js)
    return { tiles: this.tiles.length, built: tiles, meshes, tris, MB: +(bytes / 1e6).toFixed(2), atlasMB: this.atlas && this.atlas.texture ? +((this.atlas.size ** 2 * 4 * 4) / 3 / 1e6).toFixed(1) : 0, counts: { ...this.counts }, points: { ...this.points } };
  }

  dispose() {
    for (const t of this.tiles) this._dispose(t);
    if (this.material) this.material.dispose();
    if (this.atlas && this.atlas.texture) this.atlas.texture.dispose();
  }
}
const xz = (p) => [p[0], p[2]];

/**
 * The street-level kit as a MapWorld plugin: { name: 'storefronts', afterBuildings, update, instance }.
 * @param {Partial<typeof STOREFRONT_DEFAULTS>} [o]
 */
export function storefronts(o = {}) {
  const inst = new Storefronts(o);
  return {
    name: 'storefronts', label: 'Shop fronts', instance: inst,
    afterBuildings: (ctx) => inst.attach(ctx),
    update: (dt, cameraPos, darkness, world) => inst.update(dt, cameraPos, darkness, world),
  };
}
void SHOP_SIGNS;
