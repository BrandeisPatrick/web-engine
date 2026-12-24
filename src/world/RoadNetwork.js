// Road network: carriageway ribbons with procedural lane markings / crosswalks / stop lines (shader), sized by the world
// standard (standard.js via roadStyle: lanes, shoulders paved outside the edge lines, parking lanes, 4.5 m minimum),
// sidewalks with kerbs, minor paths, elevated decks (profile solved over the bridge graph) with
// barriers and piers, and rail tracks. A deck's barrier stands, drawn and with its collider (`barriers`), wherever the
// drop beside its edge is more than BRIDGE.drop, and nowhere another road goes on at its height (barrierRuns). With a
// GroundSurface (Terrain.js) everything follows the real terrain: ground roads get a smoothed centre-line profile (junction nodes pinned so crossing roads
// agree) whose corridors flatten the ground surface; ribbons, sidewalks, paths and rails are sampled
// from that surface; elevated decks start at the real ground at their grounded ends. A deck is raised only where
// something passes under it (docs/WORLD_STANDARD.md section 2, figures in standard.js BRIDGE): a street, ramp or lower
// deck, a service road, a railway track (clear height + deck depth, at most a 6 % grade, no sag between two
// crossings), or water (the water rule, kept for every deck joined to one over water). A way tagged bridge whose deck
// lies on the ground along its whole length is built as an ordinary road of its class (prepare() solves the decks
// once dry, then parses again). Long suspended bridges can hold their decks level over the water (`deckHolds`
// option, e.g. a bay crossing's upper / lower decks).
// Freeway merges, exits and lane-count changes (RoadMerges.js, run in prepare()): no junction box where a ramp joins;
// the carriageway widens / narrows along the road (segEdges, carriageway) and a chevron gore fills the wedge (gores()).
// The road surface is not drawn here: build() registers each piece of it (a ribbon, a gore, the cutting's floor) with
// `paving` (RoadPaving.js), which draws and trims it per tile near the camera (MapWorld _buildRoads), each piece from
// its own packed numbers (packRibbon); meshes() makes the rest (sidewalks, structures, rails, tactile pads). Once the
// world is loaded, dropPlan() lets go of the plan but what play reads (MapWorld's first update).
// Road vertex buffer (RoadBuf.v), read by the road shader: aRoad = (ac across, s along, hw, pw), aRoad2 = (lanes,
// oneway, mode, eR), aRoad3 = (eL, flags: 1 white left edge + 2 kerbed + 4 deck + 8 x a driveway's apron in dm + 2048 a ramp (a link road), left /
// right shoulder), aInt = junction data, aRoad4 = the marks (RoadMarkings.js: the next junction's code for traffic
// arriving along the way, the previous one's against it, the road's own). mode = markings (0 none, 1 street, 2 freeway), 3 gore (chevrons; ac across the
// strip, s from the nose) or 4 a car park laid out in bays (MapWorld ground.lots: ac / s a layout's frame, oneway the lot's tone). eR / eL: extra carriageway width (m) beyond the lane frame
// on the right / left (> 0 an extra lane with a dotted line, < 0 a lane closing); the lane lines and edge lines follow
// them, so the edge lines stay continuous through a taper. Traffic follows list[].tpts (the lane frame's shift and a
// ramp's run along its extra lane; TrafficSim.roadsFrom).
import * as THREE from 'three';
import { SegmentHash, PackedSegments, MinHeap } from '../physics/spatial.js';
import { foldRibbon, unfoldRibbon } from './RibbonPack.js';
import { clamp, signedArea, pointInPoly } from './geom.js';
import { shapeMerges, profileAt, throughLanes, GORE_W } from './RoadMerges.js';
import { ROAD, LINK, MIN_PAVED, MIN_PAVED_TWO_WAY, MIN_MAP_LANE, MAX_MAP_WIDTH, BRIDGE, RANK, BIKE, GROUND, CUT, VIADUCT, INTERSTATE } from './standard.js';
import { easeProfile } from './DeckProfile.js';
import { planCut, cutSurface, settleFloor, evenPaving, cutMeshes, bridgeOver, isFreeway, canLower, lineBoxes, deckBoxes, pastEnd } from './Cutting.js';
import { CutSurface } from './Terrain.js';
import { HELD } from './TerrainPages.js';
import { junctionMarks, laneUse, MARKING_STYLES } from './RoadMarkings.js';
import { railDecks } from './RailDecks.js';
import { computeBounds } from '../render/Bounds.js';
import { releaseArray } from '../render/Memory.js';
import { RoadPaving } from './RoadPaving.js';

/** Kerb faces darken toward the road: grime and splash at the foot (vertex colour of the bottom edge). */
const KERB_FOOT = [0.42, 0.41, 0.39];
const NORMAL = [0, 1, 0]; // scratch: the ground's normal
// A sidewalk strip's step (drawStrip): five quads between two cross-sections, 20 vertices: the kerb's top, the walk, the
// kerb's face, its arris, the back. STEP_AT: where each one's point lies in STEP.at (4 points of 6 numbers a section, two
// sections: the kerb line, the arris, the kerb's back, the frontage); STEP_COL: its colour's place in STEP.col (the
// stone's tone, the walk, the kerb's foot, a face). Scratch, not a call a vertex: a city has seven million.
const STEP_AT = Uint8Array.of(6, 30, 36, 12, 12, 36, 42, 18, 0, 24, 24, 0, 0, 24, 30, 6, 18, 42, 42, 18), STEP_COL = Uint8Array.of(0, 0, 0, 0, 3, 3, 3, 3, 6, 6, 9, 9, 9, 9, 0, 0, 9, 9, 9, 9);
const STEP = { at: new Float64Array(48), pos: new Float64Array(60), nor: new Float64Array(60), y: new Float64Array(20), w: new Float64Array(20), kerb: new Float64Array(20), front: new Float64Array(20),
  col: Float64Array.of(0, 0, 0, 0.72, 0.71, 0.68, ...KERB_FOOT, 0.75, 0.74, 0.71) };
const hash01 = (x, z) => { const h = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return h - Math.floor(h); };

export const RBIT = { ROAD: 1, BUILDING: 2, WATER: 4, PARK: 8, SERVICE: 16, SIDEWALK: 32, PROP: 64, SETBACK: 128 };

const MINOR = new Set(['pedestrian', 'footway', 'path', 'cycleway', 'track', 'steps', 'bridleway']);
const MAJOR = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'road']);

/**
 * A map road's section by the world standard (standard.js ROAD / LINK): lanes, laneW (each lane's width), sh [left,
 * right] shoulders (paved, outside the lane frame; a two-way road gets the right figure both sides), parkW (parking
 * lane each side), hw (half the paved width = lanes + shoulders + parking lanes), sidewalk (each side, outside hw; the
 * map's `sw` where the bake took it out to the building line, standard.js FRONTAGE).
 * A street's bike lanes (map `bk`, standard.js BIKE) are shoulders: lanes | bike lane | parking lane | kerb.
 * The ribbon is centred on the map's line; the lane frame sits (sh[0] - sh[1]) / 2 to its right. A map width `w`
 * (or the bake's fitted one, tools/fit-roads.mjs) wins when it gives MIN_MAP_LANE a lane; parking lanes, then
 * shoulders give way to it.
 */
export function roadStyle(r) {
  const cls = r.c || 'residential';
  if (MINOR.has(cls)) {
    const w = cls === 'pedestrian' ? clamp(r.w || 7, MIN_PAVED, 20) : cls === 'steps' ? 2.5 : cls === 'track' ? MIN_PAVED : clamp(r.w || 2.4, 1.2, 6);
    return { cls, base: cls, minor: true, hw: w / 2, lanes: 0, laneW: 0, sh: [0, 0], oneway: false, parkW: 0, markings: 0, sidewalk: 0, major: false, drivable: cls === 'pedestrian' || cls === 'track' };
  }
  const link = cls.endsWith('_link');
  const base = link ? cls.slice(0, -5) : cls;
  const oneway = !!r.o;
  const S0 = ROAD[base === 'service' && /^(alley|driveway)$/.test(r.sv) ? r.sv : cls] || (link ? LINK : ROAD.residential);
  const S = oneway && r.ex && S0.oneway ? { ...S0, ...S0.oneway } : S0;
  const lanes = r.l || S.lanes[oneway ? 1 : 0];
  const lane = lanes === 1 && S.solo ? S.solo : S.lane;
  let sL = oneway ? S.shoulder[0] : S.shoulder[1], sR = S.shoulder[1], park = r.b ? 0 : S.park;
  const markings = base === 'motorway' || base === 'trunk' ? 2 : base === 'service' || base === 'living_street' ? 0 : 1;
  if (r.bk && markings === 1 && !r.b) { const bw = [0, BIKE.lane, BIKE.track]; sL += bw[r.bk[0]] || 0; sR += bw[r.bk[1]] || 0; } // bike lanes
  let w = lanes * lane + sL + sR + 2 * park;
  if (r.w >= lanes * MIN_MAP_LANE && r.w < MAX_MAP_WIDTH) w = r.w;
  w = Math.max(w, oneway ? MIN_PAVED : MIN_PAVED_TWO_WAY);
  if (w - lanes * lane < 2 * park - 1e-6) park = 0; // a narrower width loses its parking lanes, then its shoulders, then lane width
  const k = sL + sR > 0 ? clamp((w - 2 * park - lanes * lane) / (sL + sR), 0, 1) : 0;
  sL *= k; sR *= k;
  return {
    cls, base, link, minor: false, oneway, lanes, laneW: (w - 2 * park - sL - sR) / lanes, sh: [sL, sR], parkW: park, hw: w / 2,
    markings, sidewalk: r.b ? 0 : S.walk && (r.sw || S.walk), major: MAJOR.has(base), drivable: true,
  };
}

// ------------------------------------------------------------------ materials
export { createRoadMaterial } from './RoadMaterial.js';

/** Yellow truncated-dome tactile warning pads (uv: 0.5 m tiles of 8 x 8 domes). */
let _tactileMat = null;
export function createTactileMaterial() {
  if (_tactileMat) return _tactileMat;
  let map = null;
  try {
    const S = 128, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d');
    g.fillStyle = '#c99a1c'; g.fillRect(0, 0, S, S);
    const cell = S / 8;
    for (let i = 0; i < 8; i++) for (let k = 0; k < 8; k++) {
      const x = (i + 0.5) * cell, y = (k + 0.5) * cell, r = cell * 0.32;
      g.fillStyle = 'rgba(70,50,8,0.55)'; g.beginPath(); g.arc(x + 1.2, y + 1.6, r, 0, 7); g.fill();
      const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
      gr.addColorStop(0, '#f6d35a'); gr.addColorStop(1, '#d8a628');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 4;
  } catch { map = null; }
  _tactileMat = new THREE.MeshStandardMaterial({ map, color: map ? 0xffffff : 0xd8a628, roughness: 0.62, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  return _tactileMat;
}

// ------------------------------------------------------------------ buffers
// Vertex attributes are typed arrays that double when full (`n` vertices in use, `cap` room), not plain arrays grown by
// push: at a city's load those were hundreds of MB of large arrays copied on growth, garbage that outlived the young
// collections (heap high-water, and a long full collection later in the drive). Float64 where the build reads values
// back (positions, normals; every attribute of the road buffer, which RoadPaving's trim mixes), so the mesh is what plain
// arrays made, to the bit; the rest Float32, as the mesh holds them. Road tiles keep their small index lists as arrays.
/** Room for `n` more vertices in buffer B (attrs: [name, size, array type]): every attribute doubled when full (the old
 *  copy handed back at once: at Atlanta's load 0.5 GB of them waited for a full collection). */
function room(B, attrs, n) {
  if (B.n + n <= B.cap) return;
  const cap = Math.max(2 * B.cap, B.n + n, 256);
  for (const [k, d, T] of attrs) { const a = new T(cap * d), old = B[k]; if (old) { a.set(old.subarray(0, B.n * d)); releaseArray(old); } B[k] = a; }
  B.cap = cap;
}
/** The first n vertices' values of attribute A (size d) as a mesh attribute: Float32, a copy of exactly what is used. */
const attr = (A, n, d) => new THREE.BufferAttribute(A instanceof Float32Array ? (A.length === n * d ? A : A.slice(0, n * d)) : new Float32Array(A.subarray(0, n * d)), d);
/** A buffer builds once: after it, the arrays its mesh did not take handed back at once (Atlanta: about 0.3 GB). */
function spent(B, g) { const kept = new Set(Object.values(g.attributes).map((a) => a.array)); for (const [k] of B.attrs) if (!kept.has(B[k])) releaseArray(B[k]); }

const ROAD_ATTRS = [['pos', 3, Float64Array, 'position'], ['nor', 3, Float64Array, 'normal'], ['uv', 2, Float64Array, 'uv'], ['r', 4, Float64Array, 'aRoad'], ['r2', 4, Float64Array, 'aRoad2'], ['r3', 4, Float64Array, 'aRoad3'], ['int', 4, Float64Array, 'aInt'], ['r4', 3, Float64Array, 'aRoad4']]; // (the last: the mesh's name for it)
class RoadBuf {
  constructor() { this.idx = []; this.n = 0; this.cap = 0; room(this, ROAD_ATTRS, 0); }
  get attrs() { return ROAD_ATTRS; }
  /**
   * x3: [eR, eL, flags] (RoadMerges.js profile, RoadMaterial.js flags; default none); sh: [left, right] shoulders;
   * x4: the marks (RoadMarkings.js codes; default none).
   * @param {number[]} [x4]
   */
  v(x, y, z, ac, s, hw, pw, lanes, ow, mode, ip, rp, inx, rn, n, x3, sh, x4) {
    if (this.n === this.cap) room(this, ROAD_ATTRS, 1);
    const i = this.n, a = 2 * i, b = 3 * i, c = 4 * i, P = this.pos, N = this.nor;
    P[b] = x; P[b + 1] = y; P[b + 2] = z;
    if (n) { N[b] = n[0]; N[b + 1] = n[1]; N[b + 2] = n[2]; } else { N[b] = 0; N[b + 1] = 1; N[b + 2] = 0; }
    this.uv[a] = x / 8; this.uv[a + 1] = z / 8;
    const R = this.r, R2 = this.r2, R3 = this.r3, I = this.int, R4 = this.r4;
    R[c] = ac; R[c + 1] = s; R[c + 2] = hw; R[c + 3] = pw;
    R2[c] = lanes; R2[c + 1] = ow; R2[c + 2] = mode; R2[c + 3] = x3 ? x3[0] : 0;
    R3[c] = x3 ? x3[1] : 0; R3[c + 1] = x3 ? x3[2] : 0; R3[c + 2] = sh ? sh[0] : 0; R3[c + 3] = sh ? sh[1] : 0;
    I[c] = ip; I[c + 1] = rp; I[c + 2] = inx; I[c + 3] = rn;
    R4[b] = x4 ? x4[0] : 0; R4[b + 1] = x4 ? x4[1] : 0; R4[b + 2] = x4 ? x4[2] : 0;
    return this.n++;
  }
  /** A copy of the vertices from n0 on and the triangles from index i0 on, for put(). */
  take(n0, i0) { return { n: this.n - n0, idx: Int32Array.from({ length: this.idx.length - i0 }, (_, k) => this.idx[i0 + k] - n0), at: ROAD_ATTRS.map(([k, d]) => this[k].slice(n0 * d, this.n * d)) }; }
  /** take()'s copy added to this buffer. */
  put({ n, idx, at }) {
    const n0 = this.n;
    room(this, ROAD_ATTRS, n);
    ROAD_ATTRS.forEach(([k, d], j) => this[k].set(at[j], n0 * d));
    for (let k = 0; k < idx.length; k++) this.idx.push(idx[k] + n0);
    this.n += n;
  }
  /** Attribute k's values in use (a view). @param {string} k */
  values(k) { const d = ROAD_ATTRS.find((e) => e[0] === k)[1]; return this[k].subarray(0, this.n * d); }
  build(mat) {
    if (!this.n) return null;
    const g = new THREE.BufferGeometry(), n = this.n;
    for (const [k, d, , name] of ROAD_ATTRS) g.setAttribute(name, attr(this[k], n, d));
    g.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    computeBounds(g); spent(this, g);
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix();
    return m;
  }
}

const SOLID_ATTRS = [['pos', 3, Float64Array], ['nor', 3, Float64Array], ['uv', 2, Float32Array], ['col', 3, Float32Array]];

// The sidewalks alone can have ten million indices. Grow the two triangle lists in
// private storage, returning each old allocation immediately. Callers that read or
// replace idx or idxD still get an ordinary, editable array.
class Triangles {
  constructor() { this.data = new Uint32Array(0); this.length = 0; }
  push(a, b, c) {
    const i = this.length;
    if (i === this.data.length) {
      const old = this.data;
      this.data = new Uint32Array(Math.max(768, i * 2));
      this.data.set(old);
      releaseArray(old);
    }
    this.data[i] = a; this.data[i + 1] = b; this.data[i + 2] = c;
    this.length += 3;
  }
  /** Room for n more triangles, no more. */
  reserve(n) {
    const old = this.data; if (this.length + 3 * n <= old.length) return;
    this.data = new Uint32Array(this.length + 3 * n); this.data.set(old.subarray(0, this.length)); releaseArray(old);
  }
}
const indices = (list) => list instanceof Triangles ? list.data.subarray(0, list.length) : list;
function editable(list) {
  if (Array.isArray(list)) return list;
  const out = list.length ? Array.from(indices(list)) : [];
  if (list instanceof Triangles) releaseArray(list.data);
  return out;
}
function copyIndices(list, dst, offset) {
  dst.set(indices(list), offset);
  if (!(list instanceof Triangles)) return list;
  releaseArray(list.data);
  // Preserve read access until the finished mesh itself is trimmed. A later
  // request for an editable array copies the view and never detaches the mesh.
  return dst.subarray(offset, offset + list.length);
}

/**
 * Generic buffer: position, normal, uv, color. Triangles added while `detail` is set (the walk's faces: tag; a car
 * park's wheel stops) are the low relief: kept apart (idxD) and built last, as MeshChunker's triangle class 1
 * (geometry.userData.triClass, classStarts), for a TileBatch (MeshChunker.js detailFar) to draw near the camera only.
 */
export class SolidBuf {
  #base = new Triangles();
  #faces = new Triangles();
  constructor(uvScale = 1) { this.detail = false; this.n = 0; this.cap = 0; this.uvScale = uvScale; room(this, this.attrs, 0); }
  /** @returns {number[]} */
  get idx() { return this.#base = editable(this.#base); }
  set idx(a) { this.#base = a; }
  /** @returns {number[]} */
  get idxD() { return this.#faces = editable(this.#faces); }
  set idxD(a) { this.#faces = a; }
  get attrs() { return SOLID_ATTRS; }
  v(x, y, z, nx, ny, nz, c, u, w) {
    if (this.n === this.cap) room(this, this.attrs, 1);
    if (u === undefined) {
      if (Math.abs(ny) >= 0.5) { u = x / this.uvScale; w = z / this.uvScale; }
      else { u = (x * Math.abs(nz) + z * Math.abs(nx)) / this.uvScale; w = y / this.uvScale; }
    }
    const i = this.n, b = 3 * i, P = this.pos, N = this.nor, C = this.col;
    P[b] = x; P[b + 1] = y; P[b + 2] = z; N[b] = nx; N[b + 1] = ny; N[b + 2] = nz;
    this.uv[2 * i] = u; this.uv[2 * i + 1] = w; C[b] = c[0]; C[b + 1] = c[1]; C[b + 2] = c[2];
    return this.n++;
  }
  /** Triangle with automatic winding so the face normal agrees with (nx,ny,nz) of its first vertex. */
  tri(a, b, c) { this.wind(this.pos, this.nor, 3 * a, 3 * b, 3 * c, a, b, c); }
  /** tri() of vertices a, b, c, whose positions and normals are at i, j, k of P and N. */
  wind(P, N, i, j, k, a, b, c) {
    const ax = P[i], ay = P[i + 1], az = P[i + 2];
    const ux = P[j] - ax, uy = P[j + 1] - ay, uz = P[j + 2] - az;
    const vx = P[k] - ax, vy = P[k + 1] - ay, vz = P[k + 2] - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, I = this.detail ? this.#faces : this.#base;
    if (nx * N[i] + ny * N[i + 1] + nz * N[i + 2] >= 0) I.push(a, b, c); else I.push(a, c, b);
  }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  /** Vertical or arbitrary quad from 4 points with explicit normal (cLow: the colour of p0 and p1). */
  quadP(p0, p1, p2, p3, n, c, cLow = c) {
    const a = this.v(p0[0], p0[1], p0[2], n[0], n[1], n[2], cLow), b = this.v(p1[0], p1[1], p1[2], n[0], n[1], n[2], cLow);
    const cc = this.v(p2[0], p2[1], p2[2], n[0], n[1], n[2], c), d = this.v(p3[0], p3[1], p3[2], n[0], n[1], n[2], c);
    this.quad(a, b, cc, d);
  }
  box(cx, y0, cz, sx, sy, sz, ang, c) {
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const P = [[-sx / 2, -sz / 2], [sx / 2, -sz / 2], [sx / 2, sz / 2], [-sx / 2, sz / 2]].map(([x, z]) => [cx + x * ca - z * sa, cz + x * sa + z * ca]);
    const y1 = y0 + sy;
    for (let i = 0; i < 4; i++) {
      const a = P[i], b = P[(i + 1) % 4];
      const mx = (a[0] + b[0]) / 2 - cx, mz = (a[1] + b[1]) / 2 - cz, l = Math.hypot(mx, mz) || 1;
      this.quadP([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], [mx / l, 0, mz / l], c);
    }
    this.quadP([P[0][0], y1, P[0][1]], [P[1][0], y1, P[1][1]], [P[2][0], y1, P[2][1]], [P[3][0], y1, P[3][1]], [0, 1, 0], c);
    this.quadP([P[0][0], y0, P[0][1]], [P[1][0], y0, P[1][1]], [P[2][0], y0, P[2][1]], [P[3][0], y0, P[3][1]], [0, -1, 0], c);
    return P;
  }
  /** Room for n more vertices and this many triangles (faces: the detail's), known ahead: nothing copied as they come, and none when it is built. */
  reserve(n, tris, faces) {
    room(this, this.attrs, n);
    if (this.#base instanceof Triangles) this.#base.reserve(tris);
    if (this.#faces instanceof Triangles) this.#faces.reserve(faces);
  }
  /** The WALK kind of what follows (WalkBuf's vertices): a face (WALK.face) is detail. @param {number} [kind] */
  tag(kind = 0) { this.detail = (kind & WALK.face) !== 0; }
  /** Move selected triangles to a separate mesh. Compact in order so both detail ranges remain stable. */
  extractTriangles(select) {
    const out = [];
    for (const list of [this.#base, this.#faces]) {
      const I = indices(list);
      let w = 0;
      for (let i = 0; i < I.length; i += 3) {
        const a = I[i], b = I[i + 1], c = I[i + 2];
        if (select(a, b, c)) out.push(a, b, c);
        else { I[w++] = a; I[w++] = b; I[w++] = c; }
      }
      list.length = w;
    }
    return out;
  }
  build(mat, { cast = false, receive = true } = {}) {
    if (!this.n) return null;
    const g = new THREE.BufferGeometry(), n = this.n, split = this.#base.length, count = split + this.#faces.length;
    g.setAttribute('position', attr(this.pos, n, 3));
    g.setAttribute('normal', attr(this.nor, n, 3));
    g.setAttribute('uv', attr(this.uv, n, 2));
    g.setAttribute('color', attr(this.col, n, 3));
    if (this.aux) g.setAttribute('aWalk', attr(this.aux, n, 3));
    const I = n > 65535 ? new Uint32Array(count) : new Uint16Array(count);
    this.#base = copyIndices(this.#base, I, 0);
    this.#faces = copyIndices(this.#faces, I, split);
    g.setIndex(new THREE.BufferAttribute(I, 1));
    if (count > split) Object.assign(g.userData, { triClass: new Uint8Array(count / 3).fill(1, split / 3), classStarts: [0, split, count] });
    computeBounds(g); spent(this, g);
    const m = new THREE.Mesh(g, mat);
    m.castShadow = cast; m.receiveShadow = receive; m.matrixAutoUpdate = false; m.updateMatrix();
    return m;
  }
}

/**
 * The sidewalks' buffer for the walk material (Ground.js). uv = (along, across) / 6: metres along the street and out
 * from its paved edge on the tops (a corner: in its first arm's frame), (along, height) on the
 * faces; aWalk = (metres to the kerb line, metres to the frontage, kind): kind is the WALK value tag() set for the
 * vertices that follow, plus WALK.main on a main street's sidewalk (its brick band).
 */
export const WALK = { strip: 0, ramp: 1, corner: 3, face: 4, main: 8 };
// The largest buffer of a city's load (Atlanta: millions of vertices). Nothing reads its positions and normals back but
// tri(), and that only the last few vertices' (a corner has under 60): they are Float32 as in the mesh,
// and the last WALK_LAST vertices' doubles, which decide a winding, are kept beside them.
const WALK_ATTRS = [['pos', 3, Float32Array], ['nor', 3, Float32Array], ['uv', 2, Float32Array], ['col', 3, Float32Array], ['aux', 3, Float32Array]];
const WALK_LAST = 256; // (a power of two)
class WalkBuf extends SolidBuf {
  constructor() { super(6); this.kind = 0; this.lastP = new Float64Array(3 * WALK_LAST); this.lastN = new Float64Array(3 * WALK_LAST); }
  get attrs() { return WALK_ATTRS; }
  /** @param {number} [kind] */
  tag(kind = 0) { super.tag(kind); this.kind = kind; }
  /** @param {number[]} [a] [metres to the kerb line, metres to the frontage] */
  v(x, y, z, nx, ny, nz, c, u, w, a) {
    if (this.n === this.cap) room(this, WALK_ATTRS, 1);
    if (u === undefined) {
      if (Math.abs(ny) >= 0.5) { u = x / 6; w = z / 6; } else { u = (x * Math.abs(nz) + z * Math.abs(nx)) / 6; w = y / 6; }
    }
    const i = this.n, b = 3 * i, l = 3 * (i & (WALK_LAST - 1)), P = this.pos, N = this.nor, C = this.col, A = this.aux, LP = this.lastP, LN = this.lastN;
    P[b] = LP[l] = x; P[b + 1] = LP[l + 1] = y; P[b + 2] = LP[l + 2] = z; N[b] = LN[l] = nx; N[b + 1] = LN[l + 1] = ny; N[b + 2] = LN[l + 2] = nz;
    this.uv[2 * i] = u; this.uv[2 * i + 1] = w; C[b] = c[0]; C[b + 1] = c[1]; C[b + 2] = c[2];
    A[b] = a ? a[0] : 0; A[b + 1] = a ? a[1] : 0; A[b + 2] = this.kind;
    return this.n++;
  }
  tri(a, b, c) { const M = WALK_LAST - 1; this.wind(this.lastP, this.lastN, 3 * (a & M), 3 * (b & M), 3 * (c & M), a, b, c); }
}

// ------------------------------------------------------------------ polyline helpers
/**
 * Arc lengths, segment directions and the mitre per vertex of a polyline. a0 / a1: the direction ([dx, dz], unit) of
 * the road that goes on before its first / after its last vertex (a deck piece joined to the next: its end mitred to
 * the joint; w its half width); without, an end is square to its own segment.
 */
export function prep(pts, a0 = null, a1 = null, w = 0, M = null) {
  const n = pts.length;
  const d = [], s = [0];
  for (let i = 0; i < n - 1; i++) {
    const dx = pts[i + 1][0] - pts[i][0], dz = pts[i + 1][1] - pts[i][1];
    const L = Math.hypot(dx, dz) || 1e-6;
    d.push([dx / L, dz / L, L]);
    s.push(s[i] + L);
  }
  // miter (right-pointing) per vertex
  const m = [];
  for (let i = 0; i < n; i++) {
    const a = i === 0 && a0 ? a0 : d[Math.max(0, i - 1)], b = i === n - 1 && a1 ? a1 : d[Math.min(n - 2, i)];
    const na = [-a[1], a[0]], nb = [-b[1], b[0]];
    let mx = na[0] + nb[0], mz = na[1] + nb[1];
    const l = Math.hypot(mx, mz);
    if (l < 1e-3) { mx = nb[0]; mz = nb[1]; } else { mx /= l; mz /= l; }
    const k = 1 / Math.max(0.5, mx * nb[0] + mz * nb[1]);
    m.push([mx * k, mz * k]);
  }
  // M: a cross-section's own line at a vertex (a branch over the deck it leaves takes that deck's: their cross-sections
  // are one there), where the road runs within 45 degrees of that deck
  if (M) for (let i = 0; i < n; i++) if (M[i]) {
    const b = d[Math.min(n - 2, i)], c = M[i][0] * -b[1] + M[i][1] * b[0];
    if (Math.abs(c) > 0.7) m[i] = [M[i][0] / c, M[i][1] / c]; else M[i] = null;
  }
  // At a skew joint, ease the cross-sections back over three times the mitre reach. Twice left a 1.1 cm
  // wheel step on the Connector even without viaduct dressing. Keep short segments clear of the end mitre.
  for (const [j0, a, sg] of [[0, a0, 1], [n - 1, a1, -1]]) {
    let j = j0;
    while (M && M[j + sg] && j + sg > 0 && j + sg < n - 1) j += sg;
    const dj = d[sg > 0 ? j : j - 1], F = a ? 3 * w * Math.abs(m[j][0] * dj[0] + m[j][1] * dj[1]) : 0;
    for (let i = j + sg; i > 0 && i < n - 1 && Math.abs(s[i] - s[j]) < F; i += sg) {
      const u = Math.abs(s[i] - s[j]) / F;
      m[i] = [m[j][0] * (1 - u) + m[i][0] * u, m[j][1] * (1 - u) + m[i][1] * u];
    }
  }
  return { d, s, m, L: s[n - 1] };
}
export function samplePolyline(pts, pp, s) {
  // returns [x, z, dirx, dirz, segIndex, t]
  const S = pp.s;
  let i = 0;
  if (s <= 0) i = 0; else if (s >= pp.L) i = pts.length - 2;
  else { let lo = 0, hi = S.length - 1; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (S[mid] <= s) lo = mid; else hi = mid; } i = lo; }
  i = clamp(i, 0, pts.length - 2);
  const t = clamp((s - S[i]) / (pp.d[i][2] || 1), 0, 1);
  return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t, pp.d[i][0], pp.d[i][1], i, t];
}
export function subdivide(pts, maxLen, flags) {
  const out = [], fl = [];
  for (let i = 0; i < pts.length; i++) {
    out.push(pts[i]); fl.push(flags ? flags[i] : 0);
    if (i + 1 < pts.length) {
      const L = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
      const n = Math.floor(L / maxLen);
      for (let k = 1; k <= n; k++) {
        const t = k / (n + 1);
        out.push([pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t]); fl.push(0);
      }
    }
  }
  return { pts: out, flags: fl };
}
/**
 * Deck subdivision: `coarse` m spacing, `fine` m inside the ramp-foot zones (zone[0] m from the start, zone[1] m
 * from the end; see RoadNetwork.footZone), with a vertex exactly where each zone ends. Keeps the input point
 * objects for the original vertices (R.dints matches them by identity). Returns { pts, flags, s } (s: arc length).
 */
function subdivideDeck(pts, flags, pp, zone, extra = [], fine = 4, coarse = 18) {
  const L = pp.L, za = Math.min(zone[0] || 0, L), zb = Math.min(zone[1] || 0, L);
  // no two cuts within 0.5 m (a zone's end first): crossingCuts gives the same place twice where one street ends 2 m
  // before the next begins, and a zero-length segment doubles prep's mitre there (the deck flared to twice its width)
  const cuts = [];
  const add = (c) => { if (cuts.every((q) => Math.abs(q - c) > 0.5)) cuts.push(c); };
  if (za > 0 && za < L) add(za);
  if (zb > 0 && L - zb > 0) add(L - zb);
  extra.forEach(add);
  const inZone = (s) => (za > 0 && s < za + 1e-6) || (zb > 0 && s > L - zb - 1e-6);
  const out = [], fl = [], ss = [];
  for (let i = 0; i < pts.length; i++) {
    out.push(pts[i]); fl.push(flags ? flags[i] : 0); ss.push(pp.s[i]);
    if (i + 1 >= pts.length) continue;
    const s0 = pp.s[i], s1 = pp.s[i + 1], a = pts[i], b = pts[i + 1];
    const at = (s) => { const t = (s - s0) / Math.max(1e-9, s1 - s0); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); fl.push(0); ss.push(s); };
    const bps = [s0, ...cuts.filter((c) => c > s0 + 0.5 && c < s1 - 0.5).sort((p, q) => p - q), s1];
    for (let k = 0; k + 1 < bps.length; k++) {
      const p = bps[k], q = bps[k + 1], maxLen = inZone((p + q) / 2) ? fine : coarse;
      const n = Math.floor((q - p) / maxLen);
      for (let j = 1; j <= n; j++) at(p + ((q - p) * j) / (n + 1));
      if (k + 2 < bps.length) at(q);
    }
  }
  return { pts: out, flags: fl, s: ss };
}
/** Part of a polyline between arc lengths s0 and s1 (interpolated end points, the original vertices between). */
function subPolyline(pts, pp, s0, s1) {
  const out = [samplePolyline(pts, pp, s0).slice(0, 2)];
  for (let i = 1; i < pts.length - 1; i++) if (pp.s[i] > s0 + 0.05 && pp.s[i] < s1 - 0.05) out.push(pts[i]);
  out.push(samplePolyline(pts, pp, s1).slice(0, 2));
  return out;
}
/** Copy of pts with extra vertices at arc positions ss (only strictly inside segments). */
function insertVertices(pts, pp, ss) {
  const add = ss.filter((s) => s > 0.05 && s < pp.L - 0.05).sort((a, b) => a - b);
  if (!add.length) return pts;
  const out = [pts[0]];
  let k = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    while (k < add.length && add[k] < pp.s[i + 1] - 0.05) {
      if (add[k] > pp.s[i] + 0.05) { const t = (add[k] - pp.s[i]) / pp.d[i][2]; out.push([pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t]); }
      k++;
    }
    out.push(pts[i + 1]);
  }
  return out;
}
const key = (p) => `${Math.round(p[0] * 10)},${Math.round(p[1] * 10)}`;
/** The same as a number, a third of the time in a map: the maps of one step, a node of the network (nodeKey). */
const keyAt = (i, k) => (i + 33554432) * 67108864 + k + 33554432, keyOf = (p) => keyAt(Math.round(p[0] * 10), Math.round(p[1] * 10));
const pairKey = (i, j) => i * 67108864 + j; // two deck nodes in order (easeChains)
/**
 * Carriageway edges per segment i of a polyline from the road's profile (RoadMerges.js): [left, right, frame shift]
 * at vertex i, then the same at vertex i + 1 (offsets along the miter, + right), then what the two shoulders gain at
 * each where two ways' widths are eased into each other (a joint). null: no profile (+-hw).
 */
function segEdges(R, pp) {
  if (!R.prof) return null;
  const hw = R.st.hw, out = [];
  const at = (s, b) => { const [f, eL, eR, sL, sR] = profileAt(R, s, b); return [f - hw - eL, f + hw + eR, f, sL, sR]; }, joint = R.prof.some((c) => c.j);
  for (let i = 0; i + 1 < pp.s.length; i++) { const a = at(pp.s[i], 1), b = at(pp.s[i + 1], -1); out.push([...a.slice(0, 3), ...b.slice(0, 3), ...(joint ? [a[3], a[4], b[3], b[4]] : [])]); }
  return out;
}
const plainEdges = (hw) => [-hw, hw, 0, -hw, hw, 0];
/**
 * A ribbon part's inputs (ribbonPart's arguments after rank) packed into one Float64Array, so that the road surface's
 * plan holds no road objects (RoadPaving: ribbon() draws a tile's part from these numbers): a header, then the points,
 * their arc lengths and mitres, the heights, the deck's foot zone, the edges, the junctions, the white edge and a deck's
 * cross-sections (conform).
 */
const RB_HEAD = 14;
/**
 * Strips across a deck where its cross-section follows what it lies on (conform): ROWS + 1 heights, left edge to right,
 * at these shares of its width (closest at the edges, where the ground bends to a twin carriageway or a side street).
 */
const ACROSS = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1], ROWS = ACROSS.length - 1;
/** What dropPlan keeps (with every number, text and function). */
const PLAN_KEPT = new Set(['paving', 'segHash', 'deckHash', 'minimap', 'minimapClass', 'minimapLanes', 'surface', 'raster', 'bounds', 'markStyle']);
/** A polyline as numbers x, z, x, z ... in an array many share (packLines); points(): the [x, z] list it was. */
class PackedLine {
  constructor(A, from, n) { this.A = A; this.from = from; this.length = n; }
  points() { const out = new Array(this.length); for (let i = 0, o = this.from; i < this.length; i++, o += 2) out[i] = [this.A[o], this.A[o + 1]]; return out; }
}
/** Lines [[x, z]...] packed where they lie in the list (Atlanta's roads: 12 MB as arrays, 2 packed: to a millimetre, they are only drawn on the corner map). */
function packLines(L) {
  const A = new Float32Array(L.reduce((n, l) => n + (l.points ? 0 : 2 * l.length), 0));
  let o = 0;
  for (let i = 0; i < L.length; i++) { const l = L[i], from = o; if (l.points) continue; for (const p of l) { A[o++] = p[0]; A[o++] = p[1]; } L[i] = new PackedLine(A, from, l.length); }
}
function packRibbon(pts, pp, hs, st, ints, zone, E, white, kerb, apron, use, hx = null) {
  const n = pts.length, nI = ints.length, nW = white ? white.length : -1, nE = E ? E[0].length : 0; // (nE: 6 numbers a segment, 10 with joints)
  const F = new Float64Array(RB_HEAD + 5 * n + (hs ? n : 0) + (zone ? n : 0) + nE * (n - 1) + 4 * nI + 2 * Math.max(nW, 0) + (hx ? (ROWS + 1) * n : 0));
  F.set([n, nI, (hs ? 1 : 0) + (zone ? 2 : 0) + (E ? 4 : 0) + (kerb ? 8 : 0) + (st.link ? 16 : 0) + (hx ? 32 : 0) + (nE > 6 ? 64 : 0), nW, st.hw, st.lanes, st.oneway ? 1 : 0, st.markings, st.parkW, st.sh[0], st.sh[1], apron, use, 0]);
  let o = RB_HEAD;
  for (let i = 0; i < n; i++) { F[o++] = pts[i][0]; F[o++] = pts[i][1]; F[o++] = pp.s[i]; F[o++] = pp.m[i][0]; F[o++] = pp.m[i][1]; }
  if (hs) for (let i = 0; i < n; i++) F[o++] = hs[i];
  if (zone) for (let i = 0; i < n; i++) F[o++] = zone[i] ? 1 : 0;
  if (E) for (let i = 0; i + 1 < n; i++) for (let k = 0; k < nE; k++) F[o++] = E[i][k];
  for (const q of ints) { F[o++] = q.s; F[o++] = q.r ?? NaN; F[o++] = q.a || 0; F[o++] = q.b || 0; }
  for (let k = 0; k < nW; k++) { F[o++] = white[k][0]; F[o++] = white[k][1]; }
  if (hx) for (let i = 0; i < n; i++) for (let k = 0; k <= ROWS; k++) F[o++] = hx[i] ? hx[i][k] : hs[i];
  return F;
}
/** The box of points [[x, z]...] as x0, z0, x1, z1 (a paving part's cover). */
export function boxOf(Q) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const [x, z] of Q) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  return [x0, z0, x1, z1];
}
/** The drawn quad of segment i (as ribbon() draws it): its left and right corners at the start, then at the end. */
function segQuad(pts, pp, E, i, hw) {
  const a = pts[i], b = pts[i + 1], ma = pp.m[i], mb = pp.m[i + 1], e = E ? E[i] : plainEdges(hw);
  return [[a[0] + ma[0] * e[0], a[1] + ma[1] * e[0]], [a[0] + ma[0] * e[1], a[1] + ma[1] * e[1]], [b[0] + mb[0] * e[3], b[1] + mb[1] * e[3]], [b[0] + mb[0] * e[4], b[1] + mb[1] * e[4]]];
}
/**
 * Height of a deck segment's drawn surface at (x, z): its quad's two triangles as ribbon() draws them (left start, left
 * end, right start; right start, left end, right end), ha along the start and hb along the end; NaN off the quad. A
 * wheel reads what is drawn: no plateau past a vertex, no other segment's slope on the inside of a bend.
 */
export function deckTop(s, x, z) {
  const [p0, p1, p2, p3] = s.q;
  const tri = (a, b, c, ya, yb, yc) => {
    const den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    const u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (z - c[1])) / den, v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (z - c[1])) / den;
    return u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6 ? u * ya + v * yb + (1 - u - v) * yc : NaN;
  };
  if (s.ya) { // (its cross-sections follow the ground: ribbon()'s strips)
    const on = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    let a = p0, b = p2;
    for (let c = 0; c < ROWS; c++) {
      const a1 = on(p0, p1, ACROSS[c + 1]), b1 = on(p2, p3, ACROSS[c + 1]);
      let h = tri(a, b, a1, s.ya[c], s.yb[c], s.ya[c + 1]);
      if (h !== h) h = tri(a1, b, b1, s.ya[c + 1], s.yb[c], s.yb[c + 1]);
      if (h === h) return h;
      a = a1; b = b1;
    }
    return NaN;
  }
  const h = tri(p0, p2, p1, s.ha, s.hb, s.ha);
  return h === h ? h : tri(p1, p2, p3, s.ha, s.hb, s.hb);
}
/** The height a deck goes on at past its end and beside its edge: its middle's, or where its cross-section follows the ground (conform) that at `lat` (m right of its middle). */
export function deckPast(s, t, lat) {
  const at = (Y) => { const u = clamp(lat / s.hw / 2 + 0.5, 0, 1); let k = 0; while (k < ROWS - 1 && ACROSS[k + 1] < u) k++; return Y[k] + ((Y[k + 1] - Y[k]) * (u - ACROSS[k])) / (ACROSS[k + 1] - ACROSS[k]); };
  const a = s.ya ? at(s.ya) : s.ha, b = s.ya ? at(s.yb) : s.hb;
  return a + (b - a) * t;
}
/** A deck's depth, road surface to underside (standard 2.3). */
export const deckDepth = (R) => (/^(motorway|trunk)/.test(R.st.cls) ? BRIDGE.depth.freeway : BRIDGE.depth.other);
/** SegmentHash entry geometry of segment i: the carriageway's middle line and half width (the wider end's). */
function carriageway(pts, pp, E, i, hw) {
  const a = pts[i], b = pts[i + 1];
  if (!E) return { ax: a[0], az: a[1], bx: b[0], bz: b[1], hw };
  const e = E[i], ma = pp.m[i], mb = pp.m[i + 1], ca = (e[0] + e[1]) / 2, cb = (e[3] + e[4]) / 2;
  return { ax: a[0] + ma[0] * ca, az: a[1] + ma[1] * ca, bx: b[0] + mb[0] * cb, bz: b[1] + mb[1] * cb, hw: Math.max(e[1] - e[0], e[4] - e[3]) / 2 };
}
// ramp-foot zones (RoadNetwork.footZone): sampling step, give-up gap to the next street / service road, reach from a
// grounded end (m), and the lift of a deck pinned to a street it runs over (its ribbon draws on top of the street's
// instead of z-fighting)
// what a pier may not stand on
const PIER_BLOCK = RBIT.ROAD | RBIT.SERVICE | RBIT.SIDEWALK | RBIT.BUILDING;
/**
 * How a road's ribbon follows hilly ground with few triangles (ribbon): across its width it may leave the ground by
 * RIBBON_OFF m before a row takes more points; along it a row is left out where the strip without it stays within
 * RIBBON_ROW m of its height and RIBBON_LINE m of its line, strips up to RIBBON_LONG m.
 */
const RIBBON_OFF = 0.02, RIBBON_ROW = 0.01, RIBBON_LINE = 0.02, RIBBON_LONG = 48;
const EDGES = [0, 1], MIDDLE = [0, 0.5, 1], FIVE = [0, 0.25, 0.5, 0.75, 1];
/** On hills: a deck this close to the ground (m) has the ground graded to it, the road going on past its end meets it over RUN m (embank); its cross-sections where it follows the ground are ROW m apart (conform; STEEP: how fast one may leave the next, m a metre); a cutting's floor less than MOUTH m under the ground goes with it (mouths);
 * the graded ground lies UNDER m below a deck but at its feet, so that no corner of its triangles comes through. */
const BANK = 0.6, RUN = 16, ROW = 2.5, STEEP = 0.03, MOUTH = 0.6, UNDER = 0.03, SAG = 0.08;
const smooth01 = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const FOOT_STEP = 0.5, FOOT_GAP = 15, FOOT_GAP_SERVICE = 30, FOOT_MAX = 60, ZONE_LIFT = 0.02;

// ------------------------------------------------------------------ network
/** Heights laid out along a way ({ s, h }: arc length, m) at the points of its polyline P. */
function along(P, { s, h }) {
  let d = 0, k = 0;
  return P.map((p, i) => {
    if (i) d += Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]);
    while (k + 2 < s.length && s[k + 1] < d) k++;
    return h[k] + (h[k + 1] - h[k]) * clamp((d - s[k]) / (s[k + 1] - s[k] || 1), 0, 1);
  });
}

/**
 * Deck hold rule (RoadNetwork opts.deckHolds): the longest named motorway / trunk bridge matching `name` that runs
 * more than `minWet` m over water (and is longer than `minLen`) is the hold axis; its parallel decks are held at
 * `top` m (lower deck - layer <= 1 - `lowerGap` m below) from `anchorage` m inland of the first shore (s = 0 at the
 * end nearer the map origin) to the next shore reached at least `farShore` m later; decks within `maxOffset` m of
 * the axis are held. Beyond the anchorage they ramp down to the ground at the normal grade.
 */
export const DEFAULT_DECK_HOLD = { top: 58, lowerGap: 9, anchorage: 146, minWet: 800, minLen: 1200, farShore: 1500, maxOffset: 45 };

/**
 * Whether the road of hash segment sg is R's own way going on (or its other carriageway) for a deck running along (ux, uz):
 * of its name, and along it. One of its name that crosses it is a road under it like any other: a loop ramp carries the
 * name of the freeway it flies over (the Perimeter's at I-20).
 */
function goesOn(R, sg, ux, uz) {
  if (!R.r.n || sg.road.r.n !== R.r.n) return false;
  const dx = sg.bx - sg.ax, dz = sg.bz - sg.az;
  return Math.abs(dx * ux + dz * uz) > 0.7 * Math.hypot(dx, dz);
}

export class RoadNetwork {
  /**
   * @param {{ roads: object[], rail?: object[], buildings?: object[], raster: object, isWater: Function, surface: object, bounds?: object, deckHolds?: object[], cut?: boolean | string, cutAt?: number[], bridgeRules?: boolean, bascule?: boolean, railDecks?: boolean | string, walk?: boolean, walkCell?: number, signals?: number[][], markings?: string, sector?: number, viaduct?: boolean }} o
   *   roads, rail, buildings (city.json arrays; a deck clears a building's roof), raster (Raster with RBIT bits), isWater(x, z), surface (GroundSurface), bounds (the map's box),
   *   deckHolds: [{ name: RegExp, ...DEFAULT_DECK_HOLD }] suspended decks held level over the water (none by default)
   *   cut: the freeways ride in cuttings under the streets ('kit': a wall kit draws the walls); bridgeRules: the standard's bridge rules decide the decks (cut implies it)
   *   cutAt: [x, z] the cutting's cells are laid from ([0, 0]; MapWorld: a point fixed in the bake frame, so they stay put whatever the world is built round)
   *   bascule: the city's bridges over water are movable bridges at street level (Chicago's river): over the water a deck targets no more height than over land
   *   railDecks: the tracks cross roads, a cutting, water and lower tracks on decks (RailDecks.js, standard 2.1d; 'steel': steel girders on cross beams); else a track's bridge piece is left out
   *   walk: the sidewalks, kerbs and corners in their own buffer for the walk material (Ground.js; meshes(..., walkMat))
   *   walkCell: optional grid size (m) for streaming sidewalks after layout
   *   signals: the map's traffic signals [[x, z]]; markings: the city's marking style (RoadMarkings.js MARKING_STYLES)
   *   sector: the grid (m) the road surface's pieces are indexed on (`paving`, RoadPaving.js; MapWorld: streaming.sector)
   *   viaduct: a freeway's deck drawn as a built viaduct: girders under the slab, bents (a cap beam on its columns), its
   *   low approaches walled down to the ground with an abutment face where it rises clear (VIADUCT, standard 2.6c)
   */
  constructor({ roads, rail, buildings, raster, isWater, surface, bounds, deckHolds = [], cut = false, cutAt = null, bridgeRules = false, bascule = false, railDecks = false, viaduct = false, walk = false, walkCell = 0, signals = [], markings = 'default', sector = 256 }) {
    this.bascule = bascule;
    this.viaduct = viaduct;         // a freeway's deck as a built viaduct (deckStructure, VIADUCT)
    this.railDecks = railDecks;     // the tracks' decks (RailDecks.js): this.railPlan, this.railDeckHash once built
    this.signals = signals || [];   // the map's traffic signals [[x, z]] and the city's marking style (RoadMarkings.js)
    this.markStyle = MARKING_STYLES[markings] || MARKING_STYLES.default;
    this.markBoxes = [];            // the junctions hatched ("don't block the box"), RoadMarkings.js
    this.rules = bridgeRules || cut; // standard 2.1-2.1b decide which bridges are built (a city that opts in)
    this.cut = cut;                 // standard 2.1c: a street's bridge over a freeway stays level, the freeway is lowered (Cutting.js)
    this.cutAt = cutAt;
    this.cutReq = [];               // [{ w, x, z, ext, ux, uz }] where a street's deck crosses freeway way w (the decide probe)
    this.walls = [];                // a cutting's wall colliders [minX, minY, maxX, maxY, minZ, maxZ, nx, nz] (Cutting.lineBoxes)
    this.deckHolds = (deckHolds || []).filter((h) => h && h.name).map((h) => ({ ...DEFAULT_DECK_HOLD, ...h }));
    this.heldDecks = [];
    this.input = roads || [];
    this.surface = surface || null; // GroundSurface (heightAt/normalAt/baseAt) or null = flat
    this.corridors = [];            // ground-road profiles for GroundSurface.applyCorridors
    this.railIn = rail || [];
    this.buildingsIn = buildings || [];
    this.raster = raster;           // Raster with RBIT bits (city area)
    this.bounds = bounds || null;   // the map's box {minX, maxX, minZ, maxZ}: a deck cut off there keeps its height
    this.isWater = isWater || (() => false);
    this.paving = new RoadPaving({ cell: sector, newBuf: () => new RoadBuf() }); // the road surface, built per tile (RoadPaving.js)
    this.solid = new SolidBuf(6);   // paths, bridge structure, piers (concrete); the sidewalks too without `walk`
    this.walk = walk ? new WalkBuf() : this.solid; // sidewalks, kerbs, corners (Ground.js's walk material)
    this.walkTiles = walkCell > 0 ? new Map() : null;
    this.walkCell = walkCell;
    this.railBuf = new SolidBuf(1);
    this.deckHash = new SegmentHash(16);
    this.segHash = new SegmentHash(16); // ground-level drivable carriageways
    this.list = [];                 // processed roads for props: {pts, pp, st, ints:[{s,r}], bridge, hs, filler}
    this.piers = [];                // collider boxes [minX,minY,maxX,maxY,minZ,maxZ]
    this.barriers = [];             // decks' barrier colliders (the same form)
    this.minimap = [];
    this.minimapClass = [];
    this.minimapLanes = [];
    this.minors = [];               // minor paths [st, pts, pp], drawn once every carriageway is in segHash (minorRibbons)
  }

  /** Ground surface height / normal (0 / up without a surface). */
  gh(x, z) { return this.surface ? this.surface.heightAt(x, z) : 0; }
  /** Ground height before a cutting (Cutting.js): where a deck, a building or the open ground stands. */
  top(x, z) { return this.surface ? this.surface.topAt(x, z) : 0; }
  /** A point's node in the network (a ramp's gore vertices alias the main road's). */
  nodeKey(p) { const k = keyOf(p); return this._alias.get(k) || k; }
  gn(x, z, out = [0, 1, 0]) { if (this.surface) return this.surface.normalAt(x, z, out); out[0] = out[2] = 0; out[1] = 1; return out; }
  /** SolidBuf vertex on the ground surface + yOff, with the surface normal. */
  vg(S, x, z, yOff, c, u, w, a) { const n = this.gn(x, z, NORMAL); return S.v(x, this.gh(x, z) + yOff, z, n[0], n[1], n[2], c, u, w, a); }
  quadG(S, p0, p1, p2, p3, yOff, c) { S.quad(this.vg(S, p0[0], p0[1], yOff, c), this.vg(S, p1[0], p1[1], yOff, c), this.vg(S, p2[0], p2[1], yOff, c), this.vg(S, p3[0], p3[1], yOff, c)); }

  /** Parse roads, intersections, raster and ground-road height profiles (-> this.corridors). */
  prepare() { for (const step of this.preparing()) void step; }
  /** prepare() in steps of a few hundred ms: a load lets the page's other work in between them (decoded pictures, workers' answers). */
  *preparing() {
    this._prepared = true;
    this.hilly = this._hilly(); // (real ground heights: freeways are laid out on it, decks run straight over its dips)
    if (this.hilly) this.levelSites();
    this.indoor = this.rules ? this.indoorRamps() : new Set();
    this.parse(new Set());
    yield;
    // a way tagged bridge with nothing under it is an ordinary road of its class (sidewalks included): solve the
    // decks once, then parse again with those ways' bridge tags cleared. A bridge that cannot climb over what it
    // crosses within BRIDGE.maxGrade is built on the ground too, and the freeway it crossed rides a deck over it
    // (standard 2.1b): its whole freeway network becomes deck, solved again, and whatever of it lies on the ground
    // is an ordinary road again. A city that has not opted in (bridgeRules) builds every bridge the map tags.
    const ground = this.rules ? this.solveBridges(this.roads, true, true) : new Set(), { flat, raise } = this.rules ? this.swap : (this.swap = { flat: new Set(), raise: new Set() });
    yield;
    // Reconsider short mainline spans after the adjoining approaches have been raised.
    // With their original feet pinned, both ends can fall within the 30 m landing zone.
    for (const r of raise) if (r.keepDeck) ground.delete(r);
    for (const r of flat) ground.add(r);
    if (raise.size) { this.parse(ground, raise); yield; for (const r of this.solveBridges(this.roads, true)) ground.add(r); yield; }
    if (ground.size) this.parse(ground, raise);
    this.groundedBridges = ground.size;
    const roads = this.roads;

    // ---- raster of ground-level carriageways (needed before sidewalks / piers); a ramp-foot zone is paving too
    if (this.raster) {
      for (const R of roads) {
        if (R.st.minor || R.filler) continue;
        if (R.bridge) { for (const poly of R.zonePolys) this.raster.fillPolygon([poly], RBIT.ROAD); continue; }
        const pp = prep(R.pts), E = segEdges(R, pp);
        const bit = R.st.base === 'service' ? RBIT.SERVICE : RBIT.ROAD;
        for (let i = 0; i < R.pts.length - 1; i++) {
          const [p0, p1, p2, p3] = segQuad(R.pts, pp, E, i, R.st.hw);
          this.raster.fillPolygon([[p0, p2, p3, p1]], bit);
        }
      }
    }

    // a city with cuttings: the freeway goes down under the streets' decks (standard 2.1c); its open ground is
    // road to the props and trees
    if (this.cut && this.surface) {
      yield;
      this.cutPlan = planCut(this);
      yield;
      const d = cutSurface(this, this.cutPlan);
      if (d) {
        this.surface.cut = new CutSurface(d, (x, z) => this.surface.topAt(x, z));
        this.lowKeys = new Set([...this.cutPlan.lowered.values()].flatMap((l) => l.pts.map((p) => this.nodeKey(p))));
        if (this.raster) this.raster.fillPolygon(d.rings, RBIT.ROAD);
        // every other road over it goes across on a deck
        const over = bridgeOver(this, this.surface.cut, this.cutPlan);
        yield;
        if (over) { this.input = over; this.parse(ground, raise); yield; }
      }
    }
    // Trial bridge layouts don't need intersection paint, geometric crossings or
    // sidewalk corners. Build those once after the final road selection.
    this._junctions(this.roads);
    this.joinEnds(this.roads);
    this.groundProfiles(this.roads);
    // (on hills the decks' approaches raise the ground: known before the ground is drawn, MapWorld.load)
    if (this.hilly && this.surface.paged) { yield; this.surface.applyCorridors(this.corridors); this.settle(); }
  }

  /** The cutting's floor as it meets the graded ground, then the heights of the decks (on hills with the ground of their approaches). */
  settle() {
    if (this._settled) return;
    this._settled = true;
    if (this.cutPlan && this.surface) { settleFloor(this); evenPaving(this); }
    this.solveBridges(this.roads);
  }

  /**
   * Where one ground road goes on as another (their two ends meet, no other road there) turning under 45 degrees, each
   * end is mitred to the joint (R.a0 / R.a1, prep's), not square to itself: square ends at a bend leave a wedge of
   * ground open on its outside (standard 1.13). A sharper turn keeps square ends, as decks do, and so do service ways
   * (a driveway's short pieces round a sharp bend folded: a 1.4 cm step in Atlanta).
   */
  joinEnds(roads) {
    const ends = new Map(), inner = new Set();
    for (const R of roads) {
      if (R.st.minor || R.filler) continue;
      const P = R.pts, n = P.length;
      for (let i = 1; i + 1 < n; i++) inner.add(keyOf(P[i]));
      if (R.st.cls === 'service') continue;
      for (const e of [0, 1]) { const k = keyOf(P[e ? n - 1 : 0]); (ends.get(k) || ends.set(k, []).get(k)).push([R, e]); }
    }
    for (const [k, l] of ends) {
      if (l.length !== 2 || inner.has(k) || l.some(([R]) => R.bridge)) continue;
      const out = l.map(([R, e]) => { // each road's direction out of it at the joint
        const P = R.pts, n = P.length, a = P[e ? n - 2 : 1], b = P[e ? n - 1 : 0], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        return [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
      });
      if (out[0][0] * out[1][0] + out[0][1] * out[1][1] > -Math.SQRT1_2) continue;
      l.forEach(([R, e], j) => { const d = out[1 - j]; if (e) R.a1 = [-d[0], -d[1]]; else R.a0 = d; });
    }
  }

  /**
   * Service ways tagged bridge that serve the inside of a building (a car park's or an arena's ramps): more than
   * half their length inside building footprints (the raster), or joined only to such ways. Not built.
   */
  indoorRamps() {
    const out = new Set(), R = this.raster;
    if (!R) return out;
    const svc = this.input.filter((r) => r && r.b && r.c === 'service' && Array.isArray(r.p) && r.p.length > 1);
    for (const r of svc) {
      let n = 0, inside = 0;
      for (let i = 0; i + 1 < r.p.length; i++) {
        const a = r.p[i], b = r.p[i + 1], k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2));
        for (let j = 0; j < k; j++) { n++; if (R.get(a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k) & RBIT.BUILDING) inside++; }
      }
      if (inside > n / 2) out.add(r);
    }
    const at = new Map(); // a service bridge's end -> the ways through it
    for (const r of svc) for (const p of [r.p[0], r.p[r.p.length - 1]]) at.set(keyOf(p), []);
    if (at.size) for (const r of this.input) if (r && Array.isArray(r.p)) for (const p of r.p) at.get(keyOf(p))?.push(r);
    for (let grew = true; grew; ) {
      grew = false;
      for (const r of svc) {
        if (out.has(r)) continue;
        const touch = [r.p[0], r.p[r.p.length - 1]].flatMap((p) => at.get(keyOf(p)).filter((q) => q !== r));
        if (touch.length && touch.every((q) => out.has(q))) { out.add(r); grew = true; }
      }
    }
    return out;
  }

  /**
   * Roads, merges, intersections, junctions and ramp-foot zones from the input; `ground`: input ways built as ground
   * roads; `raise`: freeway ways built as decks below every street's bridge (layer 0.5).
   */
  parse(ground, raise = new Set()) {
    const roads = [];
    for (let r of this.input) {
      if (!r || !Array.isArray(r.p) || r.p.length < 2 || this.indoor.has(r)) continue;
      const src = r;
      if (ground.has(r)) r = { ...r, b: 0, ly: 0 };
      else if (raise.has(r)) r = { ...r, b: 1, ly: this.cut ? r.ly || 1 : 0.5, g: null }; // its map ends (g) were the old bridge's; with cuttings the map's own viaduct, carried on
      const pts = r.p.filter((p) => p && isFinite(p[0]) && isFinite(p[1]));
      if (pts.length < 2) continue;
      // drop zero-length steps
      const P = [pts[0]], F = [r.x && r.x.includes(0) ? 1 : 0];
      const xs = new Set(r.x || []);
      for (let i = 1; i < pts.length; i++) {
        const l = P[P.length - 1];
        if (Math.hypot(pts[i][0] - l[0], pts[i][1] - l[1]) < 0.05) { if (xs.has(i)) F[F.length - 1] = 1; continue; }
        P.push(pts[i]); F.push(xs.has(i) ? 1 : 0);
      }
      if (P.length < 2) continue;
      const st = roadStyle(r);
      roads.push({ r, src, pts: P, flags: F, st, bridge: !!(r.b || (r.ly > 0 && /^(motorway|trunk)/.test(st.cls))) && !st.minor, filler: !!r.filler });
    }
    this.roads = roads;
    // ---- freeway merges / exits / lane-count tapers (RoadMerges.js): bends ramp ends, adds vertices and profiles
    const mg = shapeMerges(roads, { joints: !!this.cut });
    this.alias = mg.alias; this.tnodes = mg.tnodes;
    this.merges = { merges: mg.merges, exits: mg.exits, laneChanges: mg.laneChanges, skipped: mg.skipped, ...(mg.joints && { joints: mg.joints }) };

    this._alias = new Map(); // (alias by keyOf: nodeKey)
    for (const [k, m] of mg.alias) this._alias.set(...[k, m].map((v) => keyAt(...v.split(',').map(Number))));
    for (const R of roads) if (R.bridge) R.pp0 = prep(R.pts); // (every other road's: _junctions, once the roads are chosen)
    this.footZones(roads);
  }

  _junctions(roads) {
    // ---- intersections: crossing half-widths per flagged node
    const nodes = new Map();
    for (let ri = 0; ri < roads.length; ri++) {
      const R = roads[ri];
      if (R.st.minor || R.filler) continue;
      R.flags.forEach((f, i) => {
        if (!f) return;
        const k = keyOf(R.pts[i]);
        let e = nodes.get(k); if (!e) { e = []; nodes.set(k, e); }
        const dirs = [];
        if (i > 0) dirs.push(Math.atan2(R.pts[i][1] - R.pts[i - 1][1], R.pts[i][0] - R.pts[i - 1][0]));
        if (i < R.pts.length - 1) dirs.push(Math.atan2(R.pts[i + 1][1] - R.pts[i][1], R.pts[i + 1][0] - R.pts[i][0]));
        e.push({ ri, i, hw: R.st.hw, walk: R.st.sidewalk || 0, dirs, bridge: R.bridge, service: R.st.base === 'service' });
      });
    }
    const lineAngle = (a, b) => { let d = Math.abs(a - b) % Math.PI; return Math.min(d, Math.PI - d); };
    for (const R of roads) {
      R.ints = []; R.xints = [];
      R.pp0 = prep(R.pts);
      if (R.st.minor || R.filler) continue;
      const pp = R.pp0;
      R.flags.forEach((f, i) => {
        if (!f) return;
        const e = nodes.get(keyOf(R.pts[i]));
        if (!e) return;
        // a bend between two ways of a street (plus only footpaths at the node) is not an intersection
        if (e.reduce((a, o) => a + o.dirs.length, 0) < 3) return;
        const myDir = Math.atan2(R.pts[Math.min(i + 1, R.pts.length - 1)][1] - R.pts[Math.max(0, i - 1)][1], R.pts[Math.min(i + 1, R.pts.length - 1)][0] - R.pts[Math.max(0, i - 1)][0]);
        let r = 0, w = 0; // the crossing's half width; its sidewalk (a driveway's apron, the road shader)
        for (const o of e) {
          if (roads[o.ri] === R || o.service) continue;
          if (o.dirs.some((a) => lineAngle(a, myDir) > 0.45)) { r = Math.max(r, o.hw); w = Math.max(w, o.walk); }
        }
        if (r > 0) R.ints.push({ s: pp.s[i], r, i, w });
      });
    }
    this.markBoxes = junctionMarks(roads, nodes, keyOf, this.signals, this.markStyle); // what each approach paints
    laneUse(roads, this.markStyle);
    // junctions (for the sidewalk corners): flagged nodes where at least one road got an intersection
    this.junctions = [];
    for (const e of nodes.values()) {
      const members = [];
      for (const o of e) {
        const R = roads[o.ri];
        const it = R.ints.find((q) => q.i === o.i);
        members.push({ R, s: R.pp0.s[o.i], r: it ? it.r : 0 });
      }
      if (members.some((m) => m.r > 0) && members.length >= 2) {
        const p = roads[e[0].ri].pts[e[0].i];
        this.junctions.push({ x: p[0], z: p[1], members });
      }
    }
    this.findGeometricJunctions(roads);
  }

  /**
   * Junctions OSM gives no shared node for: a road ending on (or inside) another carriageway without a
   * shared vertex, and centre lines crossing mid-segment. Stored as R.xints [{s, r, x, z}] - they fade the
   * lane markings, get crosswalks (no stop line), cut the sidewalks and get corners. The OSM `ints` (used by
   * props and the traffic controls) stay as they were.
   */
  findGeometricJunctions(roads) {
    const G = roads.filter((R) => !R.bridge && !R.st.minor && !R.filler && R.st.base !== 'service');
    const C = 24, grid = new Map(), segs = [];
    const ck = (i, k) => (i + 4096) * 8192 + (k + 4096);
    for (const R of G) {
      const P = R.pts, pp = R.pp0;
      for (let i = 0; i < P.length - 1; i++) {
        const a = P[i], b = P[i + 1], id = segs.length;
        segs.push({ R, a, b, s0: pp.s[i], L: pp.d[i][2], dx: pp.d[i][0], dz: pp.d[i][1] });
        const i0 = Math.floor((Math.min(a[0], b[0]) - 2) / C), i1 = Math.floor((Math.max(a[0], b[0]) + 2) / C);
        const k0 = Math.floor((Math.min(a[1], b[1]) - 2) / C), k1 = Math.floor((Math.max(a[1], b[1]) + 2) / C);
        for (let x = i0; x <= i1; x++) for (let z = k0; z <= k1; z++) { const k = ck(x, z); let l = grid.get(k); if (!l) grid.set(k, (l = [])); l.push(id); }
      }
    }
    const near = (R, s, d) => R.ints.some((q) => Math.abs(q.s - s) < d) || R.xints.some((q) => Math.abs(q.s - s) < d);
    let n = 0;
    const add = (A, sA, B, sB, x, z) => {
      if (near(A, sA, 3) || near(B, sB, 3)) return;
      A.xints.push({ s: sA, r: B.st.hw, x, z }); B.xints.push({ s: sB, r: A.st.hw, x, z });
      this.junctions.push({ x, z, members: [{ R: A, s: sA, r: B.st.hw }, { R: B, s: sB, r: A.st.hw }], geo: true });
      n++;
    };
    // (1) centre lines crossing mid-segment
    const seen = new Set();
    for (const l of grid.values()) {
      for (let p = 0; p < l.length; p++) for (let q = p + 1; q < l.length; q++) {
        const A = segs[l[p]], B = segs[l[q]];
        if (A.R === B.R || (A.R.r.ly || 0) !== (B.R.r.ly || 0)) continue;
        const pk = l[p] < l[q] ? l[p] * 1048576 + l[q] : l[q] * 1048576 + l[p];
        if (seen.has(pk)) continue; seen.add(pk);
        if (Math.abs(A.dx * B.dx + A.dz * B.dz) > 0.9) continue;
        const den = A.dx * B.dz - A.dz * B.dx;
        const ex = B.a[0] - A.a[0], ez = B.a[1] - A.a[1];
        const t = (ex * B.dz - ez * B.dx) / den, u = (ex * A.dz - ez * A.dx) / den;
        if (t < 0 || t > A.L || u < 0 || u > B.L) continue;
        add(A.R, A.s0 + t, B.R, B.s0 + u, A.a[0] + A.dx * t, A.a[1] + A.dz * t);
      }
    }
    // (2) a road ending on / inside another carriageway without a shared vertex
    for (const R of G) {
      const P = R.pts, pp = R.pp0, L = pp.L;
      for (const end of [0, 1]) {
        const s = end ? L : 0;
        if (near(R, s, 3)) continue;
        const p = end ? P[P.length - 1] : P[0], d = end ? pp.d[pp.d.length - 1] : pp.d[0];
        const ox = end ? d[0] : -d[0], oz = end ? d[1] : -d[1]; // outward
        let best = null;
        const ci = Math.floor(p[0] / C), cz = Math.floor(p[1] / C);
        for (let x = ci - 1; x <= ci + 1; x++) for (let z = cz - 1; z <= cz + 1; z++) {
          const l = grid.get(ck(x, z)); if (!l) continue;
          for (const id of l) {
            const S = segs[id];
            if (S.R === R || (S.R.r.ly || 0) !== (R.r.ly || 0) || Math.abs(S.dx * ox + S.dz * oz) > 0.9) continue;
            const den = ox * S.dz - oz * S.dx;
            const ex = S.a[0] - p[0], ez = S.a[1] - p[1];
            const u = (ex * S.dz - ez * S.dx) / den, t = (ex * oz - ez * ox) / den;
            if (t < -0.5 || t > S.L + 0.5) continue;
            const lim = S.R.st.hw + 1.5;
            if (u < -lim || u > lim || (best && Math.abs(u) >= Math.abs(best.u))) continue;
            best = { S, u, t: clamp(t, 0, S.L) };
          }
        }
        if (!best) continue;
        const S = best.S;
        add(R, end ? L + best.u : -best.u, S.R, S.s0 + best.t, p[0] + ox * best.u, p[1] + oz * best.u);
      }
    }
    for (const R of roads) R.xints.sort((a, b) => a.s - b.s);
    this.geoJunctions = n;
  }

  /** Smoothed centre-line height profile of every ground-level carriageway (5 m samples). */
  groundProfiles(roads) {
    this.corridors = [];
    const even = [];
    for (const R of roads) {
      if (R.bridge && this.cutPlan?.laid.size) this.straightDeck(R);
      if (R.bridge || R.st.minor) continue;
      const n0 = R.pts.length;
      const sd = subdivide(R.pts, 5, R.flags.map((f, i) => (f || i === 0 || i === n0 - 1 ? 1 : 0)));
      R.gpts = sd.pts;
      if (!this.surface) continue;
      const pin = sd.flags, n = R.gpts.length;
      const raw = R.gpts.map((p) => this.surface.baseAt(p[0], p[1])), laid = this.cutPlan?.laid.get(R.src); // (a freeway as planCut laid it out)
      const h = laid ? along(R.gpts, laid) : raw.slice(), tmp = new Float64Array(n);
      // [1 2 1]/4 relaxation x12 (~12 m sigma) with junction nodes / ends pinned to the terrain
      for (let it = 0; it < 12 && n > 2 && !laid; it++) {
        for (let i = 0; i < n; i++) tmp[i] = pin[i] || i === 0 || i === n - 1 ? raw[i] : 0.25 * h[i - 1] + 0.5 * h[i] + 0.25 * h[i + 1];
        for (let i = 0; i < n; i++) h[i] = tmp[i];
      }
      R.ghs = h;
      if (this.hilly) even.push([R, h, raw, pin, !!laid]);
      const extra = R.prof ? Math.max(0, ...segEdges(R, prep(R.gpts)).map((e) => Math.max(-e[0], e[1], -e[3], e[4]) - R.st.hw)) : 0;
      const off = laid ? h.reduce((m, v, i) => Math.max(m, Math.abs(v - raw[i])), 0) : 0; // (a bank or a hillside cut away is no steeper than 1 in 3)
      this.corridors.push({ pts: R.gpts, hs: h, core: R.st.hw + extra + (R.st.sidewalk || 0) + 3, blend: Math.max(8, Math.min(24, off * 3)) });
    }
    if (even.length) this.evenGrades(roads, even);
  }

  /**
   * On hills the ground profiles are smoothed through the junctions too (pinned to the ground there, every crossing
   * was a kink in the grade): the same passes with one height a node, from the roads that run through it, or from the
   * ways that meet end to end there; a road that ends on another takes its height. Held on the ground: a freeway as
   * planCut laid it out, a deck's foot, a dead end. list: [R, its heights (changed in place), the ground's, pins, laid].
   */
  evenGrades(roads, list) {
    const at = new Map(), deck = new Set();
    for (const R of roads) if (R.bridge) for (const p of R.pts) deck.add(this.nodeKey(p));
    const A = list.map(([R, h, raw, pin, laid]) => {
      const n = h.length, N = R.gpts.map((p, i) => {
        if (!pin[i] && i && i < n - 1) return null;
        const k = this.nodeKey(p);
        let q = at.get(k);
        if (!q) at.set(k, (q = { y: raw[i], in: 0, end: 0, held: deck.has(k), s: 0, w: 0 }));
        if (laid) { q.held = true; q.y = h[i]; } else if (i && i < n - 1) q.in++; else q.end++;
        return q;
      });
      if (!laid) for (let i = 0; i < n; i++) h[i] = raw[i];
      return laid ? null : { h, N, t: new Float64Array(n) };
    }).filter(Boolean);
    for (let it = 0; it < 12; it++) {
      for (const q of at.values()) q.s = q.w = 0;
      for (const { h, N, t } of A) for (let i = 0, n = h.length; i < n; i++) {
        const a = h[i - 1], b = h[i + 1], q = N[i];
        if (q && !q.held) { if (i && i < n - 1) { q.s += (a + b) / 2; q.w++; } else if (!q.in && q.end > 1 && n > 1) { q.s += i ? a : b; q.w++; } }
        else if (!q) t[i] = 0.25 * a + 0.5 * h[i] + 0.25 * b;
      }
      for (const q of at.values()) if (q.w) q.y = (q.y + q.s / q.w) / 2;
      for (const { h, N, t } of A) for (let i = 0; i < h.length; i++) h[i] = N[i] ? N[i].y : t[i];
    }
  }

  /**
   * Where a street on the ground crosses deck R at grade: near the deck's own foot, where nothing lifts it over what it
   * crosses (solveBridges' exemption, 30 m past the foot zone). There the deck has the street's height. [[s0, s1], ...]
   */
  gradeSpans(R) {
    if (R._spans) return R._spans;
    const out = R._spans = [], L = R.pp0.L, a = R.gend[0] ? R.zone[0] + 30 : -1, b = R.gend[1] ? L - R.zone[1] - 30 : L + 1, nm = R.r.n || '', low = this.cutPlan?.lowered;
    for (let s = 1; s < L; s += 1) {
      if (s > a && s < b) continue;
      const [x, z] = samplePolyline(R.pts, R.pp0, s), [qx, qz] = samplePolyline(R.pts, R.pp0, s - 1);
      let on = false;
      this.footStreets.forEachNear(x, z, 0, (sg, t, lat) => {
        if (on || Math.abs(lat) > sg.hw || (nm && sg.road.r.n === nm) || low?.has(sg.road.src)) return;
        const l = Math.hypot(sg.bx - sg.ax, sg.bz - sg.az) || 1;
        if (Math.abs((x - qx) * (sg.bx - sg.ax) + (z - qz) * (sg.bz - sg.az)) / l < 0.8) on = true;
      });
      if (!on) continue;
      const last = out[out.length - 1];
      if (last && s - last[1] < 1.5) last[1] = s; else out.push([s, s]);
    }
    return out;
  }

  /**
   * A level site (a store's lot) lies at the mean height of the land round it, up to 2.5 m over or under the street its
   * driveways come from 8 m away: they stood at 30 %, and the street's own paving bent up to them. The site moves to
   * where they run no steeper than DRIVE (the mean of their bounds, where two streets disagree), with a longer bank.
   */
  levelSites() {
    const S = this.surface, sites = S.pads?.filter((q) => q.free) || [], DRIVE = 0.08;
    if (!sites.length) return;
    const on = ([x, z], { p, b }) => x > b[0] && x < b[2] && z > b[1] && z < b[3] && pointInPoly(x, z, p), lim = new Map();
    for (const r of this.input) if (r?.c === 'service' && r.p?.length > 1 && !r.b) for (const [a, b] of [[r.p[0], r.p[r.p.length - 1]], [r.p[r.p.length - 1], r.p[0]]]) {
      const q = sites.find((q) => on(b, q) && !on(a, q));
      if (!q) continue;
      const y = S.terrain.rawHeightAt(a[0], a[1]), up = DRIVE * r.p.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - r.p[i - 1][0], p[1] - r.p[i - 1][1]) : 0), 0);
      (lim.get(q) || lim.set(q, []).get(q)).push(clamp(q.y, y - up, y + up));
    }
    if (!lim.size) return;
    S.setPads(S.pads.map((q) => { const l = lim.get(q), y = l ? l.reduce((s, v) => s + v, 0) / l.length : q.y; return { p: q.p, y, blend: Math.max(q.blend, Math.min(30, 6 * Math.abs(y - q.y))) }; }));
  }

  _hilly() {
    if (!this.surface) return false;
    let lo = Infinity, hi = -Infinity;
    for (const r of this.input) if (r && Array.isArray(r.p) && r.p[0]) { const h = this.surface.baseAt(r.p[0][0], r.p[0][1]); if (h < lo) lo = h; if (h > hi) hi = h; }
    return hi - lo > 0.01;
  }

  /**
   * On hills a street's deck over a cutting, on the ground at both ends, runs straight from one to the other (R.over:
   * solveBridges' line) instead of over every rise the ground had there, and the ground at its ends is graded to it.
   */
  straightDeck(R) {
    const P = R.pts, a = P[0], b = P[P.length - 1], cut = this.surface?.cut;
    if (!cut || !R.gend[0] || !R.gend[1] || R.st.link || isFreeway(R.src) || !P.some((p, i) => i && cut.inside((p[0] + P[i - 1][0]) / 2, (p[1] + P[i - 1][1]) / 2))) return;
    const L = R.pp0.L, at = [0, ...this.gradeSpans(R).flat(), L], ys = at.map((s) => this.surface.baseAt(...samplePolyline(P, R.pp0, s)));
    R.over = true;
    const { pts, s } = subdivideDeck(P, R.flags, R.pp0, [0, 0], at.slice(1, -1));
    const y = (v) => { let i = 0; while (i < at.length - 2 && at[i + 1] < v) i++; return ys[i] + (ys[i + 1] - ys[i]) * clamp((v - at[i]) / (at[i + 1] - at[i] || 1), 0, 1); };
    this.corridors.push({ pts, hs: s.map(y), core: R.st.hw + 3, blend: 8 });
  }

  /**
   * The approaches of the decks on real ground: where a deck lies less than BANK m over the ground (or a little under
   * it), the ground is graded to it, so it ends on an embankment and not in the slope or with a bare edge beside a
   * drop; up to twice BANK the fill falls back to the ground. That ground is the deck's alone (hold: the corridors
   * beside it, a ramp's or the next street's, drew it 0.3 m over the deck or under it), and past the deck's end the road
   * that goes on from it takes the difference up over RUN m. Where the deck meets a street that crosses its line the
   * street keeps its own ground, and the deck lies down on that (conform).
   */
  embank(decks) {
    const S = this.surface, extra = [], on2 = new Map(); // on2: a node -> the ground roads through it
    for (const Q of this.roads) if (!Q.bridge && !Q.st.minor) Q.pts.forEach((p, i) => { const k = this.nodeKey(p), l = on2.get(k); if (l) l.push([Q, i]); else on2.set(k, [[Q, i]]); });
    // the ground road going on from deck R's end e: its points for RUN m and their distance from the end, or null
    const onward = (R, e) => {
      const P = R.dpts, n = P.length, p = P[e ? n - 1 : 0], q = P[e ? n - 2 : 1], l = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, u = [(p[0] - q[0]) / l, (p[1] - q[1]) / l];
      let best = null, dot = 0.7;
      for (const [Q, i] of on2.get(this.nodeKey(p)) || []) for (const d of [-1, 1]) {
        const g = Q.pts[i + d]; if (!g) continue;
        const v = ((g[0] - Q.pts[i][0]) * u[0] + (g[1] - Q.pts[i][1]) * u[1]) / (Math.hypot(g[0] - Q.pts[i][0], g[1] - Q.pts[i][1]) || 1);
        if (v > dot) { dot = v; best = [Q, i, d]; }
      }
      if (!best) return null;
      const [Q, i, d] = best, out = [], at = [];
      for (let k = i, s = 0; Q.pts[k + d] && s < RUN; k += d) {
        const a = Q.pts[k], b = Q.pts[k + d], L = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(1, Math.ceil(L / 4));
        for (let j = 1; j <= m && s + (L * j) / m <= RUN + 2; j++) { out.push([a[0] + (b[0] - a[0]) * j / m, a[1] + (b[1] - a[1]) * j / m]); at.push(s + (L * j) / m); }
        s += L;
      }
      return out.length ? { pts: out, at } : null;
    };
    for (const R of decks) {
      const P = R.dpts, pts = [], hs = [], on = [], hold = [], E = segEdges(R, { s: R.ds }), wide = Math.max(R.st.hw, ...(E || []).map((e) => Math.max(e[1] - e[0], e[4] - e[3]) / 2));
      // (on the middle of its paving: a freeway's lanes lie up to 4 m to one side of its line, and the bank reached that
      // much further under the opposite carriageway)
      const mid = (i, t) => { const [ax, az] = P[i], dx = P[i + 1][0] - ax, dz = P[i + 1][1] - az, l = Math.hypot(dx, dz) || 1, e = E && E[i], c = e ? ((e[0] + e[1]) * (1 - t) + (e[3] + e[4]) * t) / 2 : 0; return [ax + dx * t - (dz / l) * c, az + dz * t + (dx / l) * c]; };
      const L = R.ds[R.ds.length - 1], go = [0, 1].map((e) => (R.gend[e] ? onward(R, e) : null)), own = R.st.base === 'service' ? 0 : R.st.link ? 0.2 : 1; // (a driveway bends no street's ground)
      const meets = R.foot.filter(([a, b]) => !(a < 0.1 && b < 0.1 && go[0]) && !(a > L - 0.1 && go[1])); // where a street crosses its line
      const free = (s) => own * Math.min(1, ...meets.map(([a, b]) => smooth01((Math.max(a - s, s - b) - 1) / 8)));
      // a road on the ground within reach of a freeway's bank (a ramp running beside the deck) keeps its own ground: no
      // bank there but at the deck's feet, where its slab, 1.65 m deep, covers what stands open
      const near = [];
      if (own === 1 && isFreeway(R.src)) for (let s = 0; s <= L; s += 4) {
        if (R.foot.some(([a, b]) => s > a - 24 && s < b + 24)) continue;
        let i = 0; while (i < R.ds.length - 2 && R.ds[i + 1] < s) i++;
        const [x, z] = mid(i, (s - R.ds[i]) / (R.ds[i + 1] - R.ds[i] || 1));
        let by = false;
        this.footStreets.forEachNear(x, z, wide + HELD + 2, (sg, tt, lat) => { if (Math.abs(lat) - sg.hw > wide - 0.5) by = true; });
        if (by) near.push(s);
      }
      const clearOf = (s) => near.reduce((m, q) => Math.min(m, smooth01((Math.abs(q - s) - 4) / 12)), 1);
      for (let i = 0; i + 1 < P.length; i++) {
        const m = Math.max(1, Math.ceil((R.ds[i + 1] - R.ds[i]) / 4)), last = i + 2 === P.length;
        for (let k = 0; k < m + (last ? 1 : 0); k++) {
          const [x, z] = mid(i, k / m), y = R.hs[i] + (R.hs[i + 1] - R.hs[i]) * k / m;
          const g = this.isWater(x, z) ? -Infinity : this.top(x, z), d = y - g, s = R.ds[i] + (R.ds[i + 1] - R.ds[i]) * k / m;
          const off = Math.min(1, ...R.foot.map(([u, v]) => smooth01(Math.max(u - s, s - v) / 8))), bank = BANK * (2 - off), by = near.length ? clearOf(s) : 1; // (0: at a foot, where the ground has to reach the deck)
          pts.push([x, z]); on.push(d < 2 * bank && by > 0); const v = (d < bank ? y : d < 2 * bank ? g + 2 * bank - d : g) - UNDER * off; hs.push(by < 1 && g > -Infinity ? g + (v - g) * by : v);
          hold.push(free(s) * by * clamp(2 - d / bank, 0, 1));
        }
      }
      // (runs, a point past each end: there the ground has its own height again)
      for (let i = 0; i < pts.length; i++) {
        if (!on[i]) continue;
        let a = i, b = i;
        while (b + 1 < pts.length && on[b + 1]) b++;
        i = b;
        if (a > 0 && hs[a - 1] > -Infinity) a--;
        if (b + 1 < pts.length && hs[b + 1] > -Infinity) b++;
        if (b <= a) continue;
        const run = { pts: pts.slice(a, b + 1), hs: hs.slice(a, b + 1), hold: hold.slice(a, b + 1), core: wide + HELD, blend: 8 };
        for (const e of [0, 1]) {
          const G = go[e];
          if (!G || (e ? b < pts.length - 1 : a > 0)) continue;
          const end = e ? pts.length - 1 : 0, off = hs[end] - this.top(...pts[end]), tail = G.at.map((s) => 1 - smooth01(s / RUN));
          const h = G.pts.map((p, k) => this.top(p[0], p[1]) + off * tail[k]), w = tail.map((t) => t * own);
          if (e) { run.pts.push(...G.pts); run.hs.push(...h); run.hold.push(...w); }
          else { run.pts.unshift(...G.pts.reverse()); run.hs.unshift(...h.reverse()); run.hold.unshift(...w.reverse()); }
        }
        extra.push(run);
      }
    }
    if (!extra.length) return;
    const was = decks.map((R) => R.dpts.map((p) => this.top(p[0], p[1])));
    this.corridors.push(...extra);
    const floor = this.mouths();
    if (S.paged) S.applyCorridors(this.corridors); else { S.applyCorridors(extra); S.finalize(); }
    floor();
    decks.forEach((R, j) => { R.hg = R.hg.map((g, i) => (this.isWater(...R.dpts[i]) ? g : g + this.top(...R.dpts[i]) - was[j][i])); });
  }

  /** The cutting's floor near the ground's height (its mouths, Cutting.js settleFloor) as it is now -> a function that moves it with the ground there. */
  mouths() {
    const S = this.surface;
    if (!S.cut) return () => {};
    const G = S.cut.level, { x0, z0, cell, h } = G, parts = [];
    h.pages.forEach((pg, j) => { if (pg) { const p = j % h.pw, q = (j - p) / h.pw; parts.push([pg, h.cx[p], h.cz[q], h.sw[p], h.rows(q)]); } });
    const move = (pg) => (n, t, y) => { const f = 1 - (t - pg[n]) / MOUTH; if (f > 0) pg[n] += (y - t) * Math.min(1, f); }; // (t, y: the ground there before and after)
    if (S.paged) {
      const held = S.held(parts.map(([, i, k, w, rows]) => [x0 + i * cell, z0 + k * cell, x0 + (i + w - 1) * cell, z0 + (k + rows - 1) * cell]));
      return () => { const moved = held(); for (const [pg, i, k, w, rows] of parts) moved(G, i, k, w, rows, move(pg)); };
    }
    const tops = ([, i, k, w, rows]) => { const T = new Float64Array(w * rows); for (let r = 0, n = 0; r < rows; r++) for (let c = 0; c < w; c++, n++) T[n] = S.topAt(x0 + (i + c) * cell, z0 + (k + r) * cell); return T; };
    const was = parts.map(tops);
    return () => parts.forEach((q, j) => { const f = move(q[0]), now = tops(q); now.forEach((y, n) => f(n, was[j][n], y)); });
  }

  /**
   * On hills a deck is level across and what it meets is not: where a deck lies on the ground (its ends, a street that
   * crosses it at grade; R.foot) or on the deck of a greater road (a branch, a twin beside it), its cross-sections take
   * that surface's heights, and over the next metres go back to its own (R.hx: per vertex the ROWS + 1 heights from its
   * left edge to its right, null where it is level). lay(R): its mitres.
   */
  conform(decks, lay) {
    const laid = new SegmentHash(16), rank = (R) => (RANK[R.st.base] || 0) - (R.st.link ? 0.5 : 0);
    let from = new Float64Array(0);
    for (const R of [...decks].sort((a, b) => rank(b) - rank(a) || b.st.hw - a.st.hw || b.pp0.L - a.pp0.L)) {
      // a vertex every ROW m, and every 0.6 m where the deck comes onto or off another's edge; those that turn out level again go
      let P, F, S, Z, H, G, own = R.dpts.map(() => true), n, pp, E;
      const row = (i) => { const e = E ? (i < n - 1 ? E[i] : E[n - 2].slice(3)) : [-R.st.hw, R.st.hw]; return ACROSS.map((t) => { const w = e[0] + (e[1] - e[0]) * t; return [P[i][0] + pp.m[i][0] * w, P[i][1] + pp.m[i][1] * w]; }); };
      const cutUp = (parts) => {
        const A = R.dpts, M = R.mit, was = own;
        P = []; F = []; S = []; Z = []; H = []; G = []; own = [];
        const N = [], mix = (a, b, t) => a + (b - a) * t;
        A.forEach((p, i) => {
          P.push(p); F.push(R.dflags[i]); S.push(R.ds[i]); Z.push(R.dzone[i]); H.push(R.hs[i]); G.push(R.hg[i]); N.push(M ? M[i] : null); own.push(was[i]);
          const q = A[i + 1], m = q ? parts(i, Math.hypot(q[0] - p[0], q[1] - p[1])) : 1, a = M && M[i], b = q && M && M[i + 1], c = a && b && a[0] * b[0] + a[1] * b[1] < 0 ? -1 : 1;
          for (let k = 1; k < m; k++) {
            const t = k / m;
            P.push([mix(p[0], q[0], t), mix(p[1], q[1], t)]); F.push(0); S.push(mix(R.ds[i], R.ds[i + 1], t)); Z.push(R.dzone[i] && R.dzone[i + 1]); H.push(mix(R.hs[i], R.hs[i + 1], t)); G.push(mix(R.hg[i], R.hg[i + 1], t)); own.push(false);
            if (a && b) { const x = mix(a[0], b[0] * c, t), z = mix(a[1], b[1] * c, t), j = Math.hypot(x, z) || 1; N.push([x / j, z / j]); } else N.push(null);
          }
        });
        Object.assign(R, { dpts: P, dflags: F, ds: S, dzone: Z, hs: H, hg: G, mit: M && N });
        n = P.length; pp = lay(R); E = segEdges(R, pp);
      };
      cutUp((i, l) => Math.max(1, Math.round(l / ROW)));
      const onto = P.map((_, i) => row(i).map(([x, z]) => { let on = 0; laid.forEachNear(x, z, 0.5, (g) => { if (Math.abs(deckTop(g, x, z) - H[i]) < 1) on = 1; }); return on; }).join(''));
      cutUp((i, l) => (onto[i] !== onto[i + 1] ? Math.max(1, Math.floor(l / 0.6)) : 1));
      const off = new Array(n).fill(null);
      // (at a cutting's mouth its floor, a few cm under the street level)
      const cut = this.surface.cut, land = (x, z) => { const y = this.top(x, z), f = cut?.inside(x, z) ? cut.floorAt(x, z) : y; return y - f < 0.1 ? f : y; };
      const ground = (i) => row(i).map(([x, z]) => (this.isWater(x, z) ? 0 : land(x, z) - H[i])), most = (o) => Math.max(...o.map(Math.abs));
      // (a piece of a few metres between two feet lies on the ground all along)
      const flat = R.gend[0] && R.gend[1] && pp.L < 12 && !this.surface.cut?.inside(...P[n >> 1]) && P.every((_, i) => most(ground(i)) < 0.5);
      const foot = (i) => flat || Z[i] || R.foot.some(([a, b]) => S[i] > a - 0.1 && S[i] < b + 0.1);
      // what row i lies on, point by point: the end of the piece it goes on from, a greater road's deck, the ground (at a
      // foot)
      const hit = new Uint8Array(n), lies = P.map(() => new Uint8Array(ROWS + 1)); // (points of row i on another deck: how many, which)
      const under = (i, k, x, z) => {
        let y = NaN;
        laid.forEachNear(x, z, 0.5, (g) => { const h = deckTop(g, x, z) - H[i]; if (Math.abs(h) < 1 && !(Math.abs(y) <= Math.abs(h))) y = h; });
        if (y === y) { hit[i]++; lies[i][k] = 1; return y; }
        return foot(i) && !this.isWater(x, z) ? land(x, z) - H[i] + (Z[i] ? ZONE_LIFT : 0) : NaN;
      };
      for (let i = 0; i < n; i++) {
        const Q = row(i), J = i === 0 ? R.join[0] : i === n - 1 ? R.join[1] : null;
        const o = J && J.R.set ? J.R.set[J.e](Q).map((y) => y - H[i]) : Q.map(([x, z], k) => under(i, k, x, z));
        if (J && J.R.set) hit[i] = ROWS + 1;
        if (o.some((v) => v === v)) off[i] = o;
      }
      // where only a corner of a row is on that deck yet, no more than STEEP m a metre from the row further in
      const near = (i, j) => { const w = STEEP * Math.abs(S[i] - S[j]); off[i] = off[i].map((v, k) => (off[j][k] === off[j][k] ? clamp(v, off[j][k] - w, off[j][k] + w) : v)); };
      for (let i = 0; i < n; i++) if (hit[i]) {
        let b = i; while (b + 1 < n && hit[b + 1]) b++;
        let c = i; for (let j = i; j <= b; j++) if (hit[j] > hit[c]) c = j;
        for (let j = c - 1; j >= i; j--) if (hit[j] <= ROWS / 2 && !foot(j)) near(j, j + 1);
        for (let j = c + 1; j <= b; j++) if (hit[j] <= ROWS / 2 && !foot(j)) near(j, j - 1);
        i = b;
      }
      // from a foot on along the ground (a foot out over a river lies on nothing), as far as that comes nearer to the deck and
      // to the edge of a cutting
      for (let i = 0; i < n; i++) if (foot(i) && off[i]) for (const d of [-1, 1]) for (let j = i + d, w = most(off[i]); j >= 0 && j < n && !foot(j) && !hit[j]; j += d) {
        const o = ground(j), v = most(o);
        if (v > Math.max(0.03, w) || (cut && row(j).every(([x, z]) => cut.inside(x, z)))) break;
        off[j] = o; w = v;
      }
      // every other point: between the ones that lie on something the nearer counting more, and with the distance from
      // them (7 m, or as many as STEEP takes) back to the deck's own height
      if (from.length < 3 * n * (ROWS + 1)) from = new Float64Array(6 * n * (ROWS + 1));
      const at = P.map((_, i) => (off[i] || lies[i].some(Boolean) ? row(i) : null)), hx = off.map((o, i) => {
        if (o && o.every((v) => v === v)) return o;
        const Q = at[i] || row(i), A = [];
        let m = 0; // the points round it that lie on something, x, z and height, the ones before it first
        for (const d of [-1, 1]) for (let j = d < 0 ? i : i + 1; j >= 0 && j < n && Math.abs(S[j] - S[i]) < 40; j += d) if (off[j]) for (let c = 0; c <= ROWS; c++) {
          const v = off[j][c]; if (v === v) { from[m++] = at[j][c][0]; from[m++] = at[j][c][1]; from[m++] = v; }
        }
        for (let k = 0; k < Q.length; k++) {
          const [p, q] = Q[k]; let s = 0, u = 0, l = Infinity;
          for (let j = 0; j < m; j += 3) { const e = Math.hypot(p - from[j], q - from[j + 1]), w = 1 / (e * e + 1e-4); s += w * from[j + 2]; u += w; l = Math.min(l, e); }
          A[k] = [s, u, l];
        }
        return A[0][1] ? A.map(([v, w, e], k) => (o && o[k] === o[k] ? o[k] : (v / w) * (1 - smooth01(e / Math.max(7, Math.abs(v / w) / STEEP))))) : null;
      });
      // the ground beside or between that would stand through the deck lifts it there, STEEP m a metre up to it from around
      const lift = [];
      for (let i = 0; i < n; i++) if (!foot(i)) row(i).forEach(([x, z], k) => {
        const y = land(x, z), g = y - H[i], v = g - (hx[i] ? hx[i][k] : 0) + 0.005; // (in a cutting only at its mouth, where its floor is that ground)
        if (v > 0 && v < 0.4 && g > -0.4 && !(cut?.inside(x, z) && y !== cut.floorAt(x, z)) && !this.isWater(x, z)) lift.push([i, k, x, z, v]);
      });
      if (lift.length) {
        const up = new Map();
        for (const [i, , x, z, v] of lift) for (const d of [-1, 1]) for (let j = d < 0 ? i : i + 1; j >= 0 && j < n && Math.abs(S[j] - S[i]) * STEEP < v && !(foot(j) || hit[j] > ROWS); j += d) {
          if (!up.has(j)) up.set(j, new Float64Array(ROWS + 1));
          const u = up.get(j); row(j).forEach(([p, q], k) => { u[k] = Math.max(u[k], v - STEEP * Math.hypot(p - x, q - z)); });
        }
        for (const [j, u] of up) hx[j] = Array.from(u, (v, k) => v + (hx[j] ? hx[j][k] : 0));
      }
      const bent = hx.map((o, i) => !!o && (Z[i] || most(o) > 0.002)), keep = own.map((v, i) => v || bent[i] || bent[i - 1] || bent[i + 1]);
      const pick = (A) => A.filter((_, i) => keep[i]), d = [];
      for (let i = 0; i < n - 1; i++) if (keep[i]) d.push(pp.d[i].slice()); else d[d.length - 1][2] += pp.d[i][2];
      const X = hx.map((o, i) => (bent[i] ? o.map((v) => H[i] + v) : null));
      H.forEach((y, i) => { if (bent[i]) H[i] = X[i][ROWS / 2]; });
      Object.assign(R, { dpts: pick(P), dflags: pick(F), ds: pick(S), dzone: pick(Z), hs: pick(H), hg: pick(G), hx: bent.some(Boolean) ? pick(X) : null, dpp: { d, s: pick(pp.s), m: pick(pp.m), L: pp.L } });
      // (its two ends, for the pieces that go on from them: the heights there at the points Q)
      R.set = [0, 1].map((e) => { const k = e ? R.hs.length - 1 : 0, p = R.dpts[k], m = R.dpp.m[k], hw = R.st.hw, x = R.hx && R.hx[k], y = R.hs[k]; return (Q) => Q.map(([u, v]) => (x ? deckPast({ ya: x, yb: x, hw }, 0, (u - p[0]) * m[0] + (v - p[1]) * m[1]) : y)); });
      this.deckSegs(R, (g) => laid.add({ ...g, ha: g.ha - 0.05, hb: g.hb - 0.05, ya: g.ya && g.ya.map((y) => y - 0.05), yb: g.yb && g.yb.map((y) => y - 0.05) }));
    }
  }

  /** Deck R's segments as a wheel reads them (deckHash's entries). */
  deckSegs(R, fn) {
    const pp = R.dpp, E = segEdges(R, pp);
    for (let i = 0; i < R.dpts.length - 1; i++) {
      // a ramp-foot zone is street, not deck (segHash, in build()), unless it spans a cutting (anywhere across it: one
      // side over the cutting's edge is a hole in a street)
      const g = carriageway(R.dpts, pp, E, i, R.st.hw), gx = g.bx - g.ax, gz = g.bz - g.az, gl = Math.hypot(gx, gz) || 1;
      if (R.dzone[i] && R.dzone[i + 1] && !(this.cut && [0, 0.5, 1].some((f) => [-1, 0, 1].some((k) => R.hs[i] - this.gh(g.ax + gx * f - (gz / gl) * k * g.hw, g.az + gz * f + (gx / gl) * k * g.hw) > 1)))) continue;
      // q: the drawn quad, read by deckTop (ya, yb: its cross-sections, conform); ext reaches its corners past the ends
      // (a bend's outer wedge), and no further on hills: past its end the road that goes on falls away from its height
      const q = segQuad(R.dpts, pp, E, i, R.st.hw), past = (p, o, k) => (k * ((p[0] - o[0]) * gx + (p[1] - o[1]) * gz)) / gl;
      const on = (j) => this.hilly && R.gend[j ? 1 : 0] && (j === 0 || j === R.dpts.length - 1), ea = on(i) ? 0 : Math.max(past(q[0], [g.ax, g.az], -1), past(q[1], [g.ax, g.az], -1)), eb = on(i + 1) ? 0 : Math.max(past(q[2], [g.bx, g.bz], 1), past(q[3], [g.bx, g.bz], 1));
      const ext = Math.max(this.hilly ? 0.05 : 0.6, ea, eb);
      const xa = R.hx && R.hx[i], xb = R.hx && R.hx[i + 1], y = (x, h) => (x || new Array(ROWS + 1).fill(h)).map((v) => v + 0.05);
      fn({ ...g, ha: R.hs[i] + 0.05, hb: R.hs[i + 1] + 0.05, hw: g.hw - 0.1, ext, road: R, q, name: R.r.n, oneWay: !!R.r.o, ...((xa || xb) && { ya: y(xa, R.hs[i]), yb: y(xb, R.hs[i + 1]) }) });
    }
  }

  build() {
    if (!this._prepared) this.prepare();
    const roads = this.roads;
    // ---- bridge deck heights
    this.settle();
    // ---- sidewalk corners, kerb ramps, tactile pads (sets the per-side sidewalk cuts)
    this.buildCorners();
    // ---- driveways and alleys: where one crosses a sidewalk, the sidewalk stops at flared sides (sidewalks()) and its
    // ribbon draws a concrete apron there (the road shader, from the junction's sidewalk width)
    this.svcHash = new SegmentHash(16);
    for (const R of roads) {
      if (R.st.base !== 'service' || R.bridge || R.filler) continue;
      const P = R.gpts || R.pts;
      for (let i = 0; i + 1 < P.length; i++) this.svcHash.add({ ax: P[i][0], az: P[i][1], bx: P[i + 1][0], bz: P[i + 1][1], hw: R.st.hw });
    }

    // ---- geometry (decks last: their piers keep off every sidewalk)
    const decks = [];
    this.strips = this.walk !== this.solid ? [] : null; // (drawStrips)
    for (const R of roads) {
      const st = R.st;
      if (st.minor) { this.minorPath(R); continue; }
      let pts = R.bridge ? R.dpts : (R.gpts || R.pts);
      const ints = R.bridge ? R.dints : R.ints;
      // markings also stop / get crosswalks at the geometric junctions (negative radius: no stop line);
      // those sit mid-segment, so the polyline gets a vertex there (the ribbon reads junctions per vertex)
      let mints = ints;
      if (!R.bridge && R.xints && R.xints.length) {
        mints = ints.concat(R.xints.map((q) => ({ s: q.s, r: -q.r }))).sort((a, b) => a.s - b.s);
        pts = insertVertices(pts, prep(pts), R.xints.map((q) => q.s));
      }
      const pp = R.bridge ? R.dpp : prep(pts, R.a0, R.a1, st.hw), E = segEdges(R, pp);
      const apron = st.base === 'service' && !R.bridge ? Math.max(0, ...R.ints.map((q) => q.w || 0)) : 0;
      const lowered = !R.bridge && this.cutPlan?.lowered.has(R.src);
      this.ribbonPart(st.markings ? 2 : 1, (RANK[st.base] || 0) + (st.link ? -0.5 : 0), pts, pp, R.bridge ? R.hs : null, st, mints, R.bridge ? R.dzone : null, R.prof ? E : null, R.whiteEdge, !R.bridge && !R.filler && st.sidewalk > 0, apron, R.use, lowered, R.bridge ? R.hx : null);
      if (R.bridge) decks.push([R, pts, pp, E]);
      else if (!R.filler) this.sidewalks(R, pts, pp);
      // hs: per-point height such that the drivable surface is hs + 0.05 (decks AND ground roads)
      const hs = R.bridge ? R.hs : pts.map((p) => this.gh(p[0], p[1]));
      if (!R.bridge) {
        // ext: hw -> round end caps, so the outside wedge of a bend and the junction interior count as carriageway
        for (let i = 0; i < pts.length - 1; i++) this.segHash.add({ ...carriageway(pts, pp, E, i, st.hw), ha: hs[i] + 0.05, hb: hs[i + 1] + 0.05, ext: st.hw, road: R });
      } else {
        // a ramp-foot zone is ground carriageway (asphalt lift, sidewalk cut), not deck: see footZones
        for (let i = 0; i < pts.length - 1; i++) if (R.dzone[i] && R.dzone[i + 1]) this.segHash.add({ ...carriageway(pts, pp, E, i, st.hw), ha: hs[i] + 0.05, hb: hs[i + 1] + 0.05, ext: 0.6, road: R, zone: true });
      }
      const entry = { pts, pp, st, ints, bridge: R.bridge, hs, hg: R.bridge ? R.hg : null, hx: R.bridge && R.hx || null, zone: R.bridge ? R.zone : null, filler: R.filler, name: R.r.n }; // (zone: a deck's foot zones, m from each end; hx: conform's)
      // with a profile: the distance (m) from the centre line to the carriageway's edge on `side` (+1 right / -1 left)
      if (R.prof) entry.edge = (s, side) => { const [f, eL, eR] = profileAt(R, s); return side > 0 ? f + st.hw + eR : st.hw + eL - f; };
      if (R.prof || R.head || R.tail) Object.assign(entry, this.trafficPath(R, pts, pp, hs));
      this.list.push(entry);
      if (!R.filler) {
        // The traffic graph and both maps read the same finished centreline. Keep
        // only one copy, stripping extra coordinates from extended input points.
        this.minimap.push(pts.every(p => p.length === 2) ? pts : pts.map(p => [p[0], p[1]]));
        this.minimapClass.push(st.cls); this.minimapLanes.push(st.lanes);
      }
    }
    this.drawStrips();
    this.minorRibbons();
    for (const d of decks) this.deckStructure(...d);
    if (this.surface && this.surface.cut) this.walls = cutMeshes(this, this.surface.cut, (x, z) => this.top(x, z)); // (its floor: tier 0, under its roads)
    this.gores(); // tier 1.5: in the wedge the two roads leave
    this.rails();
  }

  /**
   * The road surface's piece for a ribbon (paving: who keeps the ground, then a part that draws it), covered segment
   * by segment. tier: 2 a road with markings, 1 without; rank: its class (a ramp half a class below); the rest:
   * ribbon()'s inputs, packed (packRibbon).
   */
  ribbonPart(tier, rank, pts, pp, hs, st, ints, zone = null, E = null, white = null, kerb = false, apron = 0, use = 0, lowered = false, hx = null) {
    const V = this.paving, F = packRibbon(pts, pp, hs, st, ints, zone, E, white, kerb, apron, use, hx);
    F[13] = lowered ? 1 : 0; // keep this after the cutting plan has been freed
    const P = foldRibbon(F), g = V.part(V.piece(tier, rank, st.hw), (B) => this.ribbon(B, unfoldRibbon(P)));
    for (let i = 0; i + 1 < pts.length; i++) V.cover(g, ...boxOf(segQuad(pts, pp, E, i, st.hw)));
    return g;
  }

  /** Drivable surface height - 0.05 of road R at arc s (its deck's solved profile, or the ground at (x, z)). */
  surfaceAt(R, s, x, z) {
    if (!R.bridge || !R.hs) return this.gh(x, z);
    const S = R.ds; let i = 0; while (i < S.length - 2 && S[i + 1] < s) i++;
    return R.hs[i] + (R.hs[i + 1] - R.hs[i]) * clamp((s - S[i]) / (S[i + 1] - S[i] || 1), 0, 1);
  }

  /**
   * Traffic's polyline of a road with a profile or a merge (RoadMerges.js): the lane frame's shift applied (not at
   * the nodes where it starts), and a ramp's path along the extra lane into / out of the main road (R.tail / R.head,
   * ending / starting on a main road vertex, where that road's own traffic line is: shifted as it is there, so that
   * TrafficSim joins them; an added lane's frame is still drifting back there). -> { tpts, ths } (ths: heights for
   * TrafficSim, decks only).
   */
  trafficPath(R, pts, pp, hs) {
    const shift = (Q, p, s, m) => { const f = Q.prof && !this.tnodes.has(key(p)) ? profileAt(Q, s)[0] : 0; return f && m ? [p[0] + m[0] * f, p[1] + m[1] * f] : p; };
    // Keep the common vertex for connecting roads. A wide carriageway
    // can be several metres off that vertex at a taper. Follow its
    // actual stripe through the join instead of steering to the node.
    const main = R.st.base === 'motorway' && R.st.oneway && !R.st.link && R.prof;
    const lanePts = [];
    const tp = pts.map((p, i) => {
      const m = pp.m[i], q = shift(R, p, pp.s[i], m);
      if (main && q === p && m) {
        const f = profileAt(R, pp.s[i], i === pts.length - 1 ? -1 : 1)[0];
        if (Math.abs(f) > 1e-5) lanePts[i] = [p[0] + m[0] * f, p[1] + m[1] * f];
      }
      return q;
    });
    const th = R.bridge ? hs.slice() : null;
    const joint = (q) => shift(q.R, q.p, q.s, q.R.pp0.m[q.R.pts.findIndex((p) => key(p) === key(q.p))]);
    const ext = (list, node) => list.map((q) => ({ p: q === node ? joint(q) : q.p, h: q === node && !q.R.bridge ? 0 : this.surfaceAt(q.R, q.s, q.p[0], q.p[1]) }));
    const head = R.head ? ext(R.head, R.head[0]) : [], tail = R.tail ? ext(R.tail, R.tail[R.tail.length - 1]) : [];
    const tpts = head.map((q) => q.p).concat(tp, tail.map((q) => q.p));
    const runs = throughLanes(R, pp.s, !!this.merges?.joints);
    if (runs && head.length + tail.length) { // (a ramp's path beside the main road belongs to its first or last run)
      for (const r of runs) { r.start += head.length; r.end += head.length; }
      runs[0].start = 0; runs[runs.length - 1].end = tpts.length - 1;
    }
    return {
      tpts,
      // A closure can replace tpts later. Its indices then no longer
      // refer to the original taper.
      ...((runs || lanePts.length || head.length || tail.length) && {
        taper: { pts: tpts, runs, lanePts, rampStart: !!head.length, rampEnd: !!tail.length,
          // a ground ramp whose path beside the main road lies on that road's deck: at the deck's height there
          hs: this.cut && !R.bridge && (R.head || []).concat(R.tail || []).some((q) => q.R.bridge) ? head.map((q, i) => q.h || this.gh(...tpts[i])).concat(tp.map((p) => this.gh(p[0], p[1])), tail.map((q, i) => q.h || this.gh(...tpts[head.length + tp.length + i]))) : null },
      }),
      ths: th && head.map((q) => q.h).concat(th, tail.map((q) => q.h)),
    };
  }

  /**
   * Gores (RoadMerges.js): the paved, chevron-painted strip between a ramp and the main road from the nose to where
   * they are GORE_W apart (road material, mode 3: ac across the strip, s from the nose, signed so the chevrons
   * point at oncoming traffic), a part of the road surface each (paving: one piece, tier 1.5). On a deck: a slab
   * under it and a barrier across its wide end.
   */
  gores() {
    const S = this.solid, V = this.paving, pc = V.piece(1.5);
    this.goreCount = 0;
    /** Each gore's rows, nose first: [main side x, z, ramp side x, z, their heights] (RoadPieces.js: what collects there). */
    this.goreRows = [];
    for (const R of this.roads) for (const G of R.gores || []) {
      const M = G.pts.map((g) => g.main), deck = M.some((m) => m && m.R.bridge && this.deckClearance(m.R, m.s) > 0.25); // (a deck's foot zone is ground)
      // the ramp side follows the ramp ribbon's own edge (its miter at the bent vertex)
      const rp = R.bridge ? R.dpts : (R.gpts || R.pts), rpp = R.bridge ? R.dpp : prep(rp), at = new Map(rp.map((p, i) => [key(p), i]));
      const row = G.pts.map((g, k) => {
        const c = G.chain.off(g.c, G.side * g.L), i = at.get(key(c)), m = M[k] || M[k - 1];
        const a = G.chain.off(g.c, G.side * (g.e ?? G.hw)), b = i === undefined ? G.chain.off(g.c, G.side * (g.L - G.hwR)) : [rp[i][0] - rpp.m[i][0] * G.side * G.hwR, rp[i][1] - rpp.m[i][1] * G.side * G.hwR];
        const y = (p) => (deck && m ? this.surfaceAt(m.R, m.s, p[0], p[1]) : this.gh(p[0], p[1])) + 0.05;
        return { a, b, ya: y(a), yb: y(b), w: Math.hypot(b[0] - a[0], b[1] - a[1]), s: G.merge ? g.x : -g.x };
      });
      this.goreRows.push({ deck, rows: row.map((o) => [o.a[0], o.a[1], o.b[0], o.b[1], o.ya, o.yb]) });
      const g = V.part(pc, this.goreEmit(row, deck));
      for (let k = 0; k + 1 < row.length; k++) { const Q = [row[k].a, row[k].b, row[k + 1].a, row[k + 1].b]; V.cover(g, ...boxOf(Q)); }
      for (let k = 0; k + 1 < row.length; k++) {
        const q = row[k], r = row[k + 1];
        const mid = (o) => [(o.a[0] + o.b[0]) / 2, (o.a[1] + o.b[1]) / 2];
        const seg = { ax: mid(q)[0], az: mid(q)[1], bx: mid(r)[0], bz: mid(r)[1], ha: (q.ya + q.yb) / 2, hb: (r.ya + r.yb) / 2, hw: Math.max(q.w, r.w) / 2, ext: 0.3, road: R };
        if (deck) {
          this.deckHash.add({ ...seg, hw: seg.hw + 0.1, name: R.r.n, oneWay: !!R.r.o });
          S.quadP([q.a[0], q.ya - 1.65, q.a[1]], [r.a[0], r.ya - 1.65, r.a[1]], [r.b[0], r.yb - 1.65, r.b[1]], [q.b[0], q.yb - 1.65, q.b[1]], [0, -1, 0], [0.42, 0.41, 0.4]);
        } else {
          this.segHash.add(seg);
          if (this.raster) this.raster.fillPolygon([[q.a, r.a, r.b, q.b]], RBIT.ROAD);
        }
      }
      const o = row[row.length - 1];
      if (deck && o.w > 0.5 && row.length > 1) { // barrier across the gore's wide end (where both decks' own barriers start), with its collider
        const ang = Math.atan2(o.b[1] - o.a[1], o.b[0] - o.a[0]), y0 = Math.min(o.ya, o.yb) - 1.65, [, bh, top] = BRIDGE.barrier;
        S.box((o.a[0] + o.b[0]) / 2, y0, (o.a[1] + o.b[1]) / 2, o.w, Math.max(o.ya, o.yb) + bh - y0, 0.35, ang, [0.75, 0.74, 0.7]);
        const nx = -Math.sin(ang), nz = Math.cos(ang), f = Math.sign((row[row.length - 2].a[0] - o.a[0]) * nx + (row[row.length - 2].a[1] - o.a[1]) * nz) || 1; // toward the gore
        const fore = (p) => [p[0] + nx * f * 0.3, p[1] + nz * f * 0.3]; // (lineBoxes stands its boxes 0.3 m behind the line: on the box's middle)
        lineBoxes(fore(o.a), fore(o.b), [nx * f, nz * f], (x, z, u) => [y0, o.ya + (o.yb - o.ya) * u + top + (this.hilly ? 0.1 : 0)], this.barriers); // (on hills the two decks lie up to 0.1 m apart there)
      }
      this.goreCount++;
    }
  }

  /**
   * A gore's paving part: its rows ({ a, b, ya, yb, w, s }) as quads. The part keeps them packed, 8 numbers a row
   * (Atlanta's 18 gores held 1.5 MB of heap as row objects and the plan's scratch around them).
   */
  goreEmit(row, deck) {
    const F = new Float64Array(8 * row.length);
    row.forEach((o, k) => F.set([o.a[0], o.a[1], o.b[0], o.b[1], o.ya, o.yb, o.w, o.s], 8 * k));
    return (B) => {
      const v = (k, e) => { // row k's left (e 0) or right (e 1) corner
        const o = 8 * k, x = F[o + 2 * e], z = F[o + 2 * e + 1], w = F[o + 6];
        return B.v(x, F[o + 4 + e], z, e ? w / 2 : -w / 2, F[o + 7], w / 2, 0, 0, 0, 3, 0, 0, 0, 0, deck ? null : this.gn(x, z));
      };
      for (let k = 0; k + 1 < F.length / 8; k++) { const a0 = v(k, 0), b0 = v(k, 1), a1 = v(k + 1, 0), b1 = v(k + 1, 1); upTri(B, a0, a1, b0); upTri(B, b0, a1, b1); }
    };
  }

  // ---------------------------------------------------------------- carriageway ribbon
  /**
   * A carriageway's ribbon from its packed numbers F (packRibbon of ribbonPart's arguments): E: segEdges (none: +-hw);
   * white: [[s0, s1]] where the left edge line is white (a gore beside it); kerb: a kerbed street (its gutter pan);
   * apron: a driveway's concrete apron this deep past each junction's edge (m, its sidewalk); use: the road's own marks
   * (RoadMarkings.js laneUse).
   */
  ribbon(B, F) {
    const n = F[0], nI = F[1], f = F[2], nW = F[3], hw = F[4], lanes = F[5], ow = F[6], mode = F[7], pw = F[8], sh = [F[9], F[10]];
    const hs = f & 1, zone = f & 2, kerb = f & 8, link = f & 16, apron = F[11], use = F[12];
    const cut = F[13] && this.surface?.cut;
    // offsets: the heights, the foot zone, the edges (wE a segment), the junctions (s, r, a, b), the white edge (s0, s1)
    const H = RB_HEAD + 5 * n, Z = H + (hs ? n : 0), E = Z + (zone ? n : 0), wE = f & 64 ? 10 : 6, I = E + (f & 4 ? wE * (n - 1) : 0), W = I + 4 * nI;
    const X = f & 32 ? W + 2 * Math.max(nW, 0) : 0, yBase = 0.05;
    // decks: flat cross-section at the solved deck height; ground roads: sampled from the ground
    // surface (whose road corridors are flattened to the centre-line profile) so it never pokes through;
    // a deck's ramp-foot zone (zone[k]) is ground too, ZONE_LIFT above the street it runs over (on hills in its own
    // cross-sections already, conform)
    const flat = (k) => hs && (X || !(zone && F[Z + k]));
    // A shoulder can meet the retaining wall just outside its simplified outline.
    // Sample the floor across that section. A single corner at street height would
    // pull every lane up through the bridge and cut a hole in its upper surface.
    const floor = (k) => cut && cut.inside(F[RB_HEAD + 5 * k], F[RB_HEAD + 5 * k + 1]);
    // On hills two carriageways side by side can lie a storey apart, and the floor steps between them within a cell of
    // its lattice: a main line's edge has the height a cell further in (its floor is level across).
    const edge = (x, z, k) => {
      const y = cut.floorAt(x, z), dx = F[RB_HEAD + 5 * k] - x, dz = F[RB_HEAD + 5 * k + 1] - z, q = this.hilly && !link ? (1.5 * CUT.cell) / Math.hypot(dx, dz) : 1;
      const v = q < 1 ? cut.floorAt(x + dx * q, z + dz * q) : y;
      return Math.abs(v - y) > 0.12 ? v : y;
    };
    /**
     * Row k as the segment before it (b 1) or after it (b 0) draws it: its edges' offsets l and r, the lane frame's
     * shift, the edges' places a and b, and its heights: all at ts, the shares of the width it is read at. fine: the
     * points it takes itself: 0 its edges (the surface is even across), 1 the middle too, 2 every one of ts: where a
     * road beside it bends the ground, or a deck's own cross-section bends.
     */
    const row = (k, b) => {
      const e = E + wE * (k - b) + 3 * b, l = f & 4 ? F[e] : -hw, r = f & 4 ? F[e + 1] : hw, o = RB_HEAD + 5 * k;
      const P = (t) => { const w = l + (r - l) * t; return [F[o] + F[o + 3] * w, F[o + 1] + F[o + 4] * w]; };
      const ts = hs ? (X ? ACROSS : EDGES) : this.hilly || this.surface?.cut ? FIVE : EDGES, h = [], z = ts.length - 1, level = flat(k), low = !hs && floor(k);
      for (let c = 0; c <= z; c++) {
        const t = ts[c], w = l + (r - l) * t, px = F[o] + F[o + 3] * w, pz = F[o + 1] + F[o + 4] * w;
        h.push((level ? (X ? F[X + (ROWS + 1) * k + c] : F[H + k]) : hs ? this.top(px, pz) + ZONE_LIFT : low ? (t === 0 || t === 1 ? edge(px, pz, k) : cut.floorAt(px, pz)) : this.gh(px, pz)) + yBase);
      }
      const R = { l, r, shift: f & 4 ? F[e + 2] : 0, sL: f & 64 ? F[e + 6 - b] : 0, sR: f & 64 ? F[e + 7 - b] : 0, a: P(0), b: P(1), ts, h, y0: h[0], y1: h[z], fine: 0 }, off = (i, j, m) => Math.abs(h[m] - (h[i] + h[j]) / 2) > RIBBON_OFF;
      if (ts === ACROSS) R.fine = h.some((v, c) => Math.abs(v - h[0] - (h[z] - h[0]) * ts[c]) > RIBBON_ROW) ? 2 : 0;
      else if (ts === FIVE) R.fine = off(0, 2, 1) || off(2, 4, 3) ? 2 : off(0, 4, 2) ? 1 : 0;
      return R;
    };
    // every row: [as the segment before it draws it, as the one after it does] (one, where its edges run on)
    const rows = [];
    for (let k = 0; k < n; k++) {
      const D = k ? row(k, 1) : null, A = k < n - 1 && !(D && f & 4 && [0, 1, 2].every((c) => F[E + wE * k + c] === F[E + wE * (k - 1) + 3 + c]) && !(f & 64 && [6, 7].some((c) => F[E + wE * k + c] !== F[E + wE * (k - 1) + 2 + c]))) && !(D && !(f & 4)) ? row(k, 0) : D;
      rows.push([D || A, A]);
    }
    // a row beside a finer one takes its points too: the strip between them follows the bend, and the points end
    // between two even rows
    const own = rows.map(([D, A]) => Math.max(D.fine, A.fine)), fine = own.map((v, k) => Math.max(v, own[k - 1] || 0, own[k + 1] || 0));
    const shares = (R, k) => (fine[k] === 2 ? R.ts : fine[k] ? MIDDLE : EDGES);
    const whiteAt = (k) => { const s = (F[RB_HEAD + 5 * k + 2] + F[RB_HEAD + 5 * k + 7]) / 2; for (let q = 0; q < nW; q++) if (s > F[W + 2 * q] && s < F[W + 2 * q + 1]) return 1; return 0; };
    const sAt = (k) => F[RB_HEAD + 5 * k + 2], close = (a, b, c, t, d) => Math.abs(a + (b - a) * t - c) <= d;
    /** Whether row k (M) lies on the straight strip from row A (at arc length sA) to row C (at sC). */
    const onStrip = (A, sA, M, k, C, sC) => {
      const t = (sAt(k) - sA) / (sC - sA || 1);
      return close(A.y0, C.y0, M.y0, t, RIBBON_ROW) && close(A.y1, C.y1, M.y1, t, RIBBON_ROW) && close(A.shift, C.shift, M.shift, t, RIBBON_ROW) && close(A.sL, C.sL, M.sL, t, RIBBON_ROW) && close(A.sR, C.sR, M.sR, t, RIBBON_ROW)
        && M.ts.every((u, c) => Math.abs(M.h[c] - (A.y0 + (C.y0 - A.y0) * t) * (1 - u) - (A.y1 + (C.y1 - A.y1) * t) * u) <= RIBBON_OFF)
        && close(A.a[0], C.a[0], M.a[0], t, RIBBON_LINE) && close(A.a[1], C.a[1], M.a[1], t, RIBBON_LINE)
        && close(A.b[0], C.b[0], M.b[0], t, RIBBON_LINE) && close(A.b[1], C.b[1], M.b[1], t, RIBBON_LINE);
    };
    for (let i = 0, j; i < n - 1; i = j) {
      j = i + 1;
      const A = rows[i][1];
      const sA = sAt(i), wh = nW > 0 ? whiteAt(i) : 0, foot = (k) => zone && F[Z + k];
      // on hills a road has a row every few metres: those on one straight strip are left out (RIBBON_ROW, RIBBON_LINE)
      if (this.hilly && !fine[i] && !foot(i)) {
        while (j < n - 1 && !fine[j] && !fine[j + 1] && j - i < 24 && sAt(j + 1) - sA < RIBBON_LONG && !foot(j) && !foot(j + 1) && rows[j][0] === rows[j][1] && (nW > 0 ? whiteAt(j) : 0) === wh) {
          let stop = false;
          for (let q = 0; q < nI && !stop; q++) stop = Math.abs(F[I + 4 * q] - sAt(j)) < 1e-6 || (F[I + 4 * q] > sAt(j) && F[I + 4 * q] < sAt(j + 1) - 1e-6);
          if (stop) break;
          const C = rows[j + 1][0], sC = sAt(j + 1);
          for (let k = i + 1; k <= j && !stop; k++) stop = !onStrip(A, sA, rows[k][0], k, C, sC);
          if (stop) break;
          j++;
        }
      }
      const D = rows[j][0], s0 = sA, s1 = sAt(j);
      // previous intersection: last with s <= s0; next: first with s >= s1 (their offsets)
      let prev = -1, next = -1;
      for (let q = nI - 1; q >= 0; q--) if (F[I + 4 * q] <= s0 + 1e-6) { prev = I + 4 * q; break; }
      for (let q = 0; q < nI; q++) if (F[I + 4 * q] >= s1 - 1e-6) { next = I + 4 * q; break; }
      const sp = prev >= 0 ? F[prev] : -1e5, rp = prev >= 0 ? F[prev + 1] : 0, sn = next >= 0 ? F[next] : 1e5, rn = next >= 0 ? F[next + 1] : 0;
      // profile: ac runs over the lane frame (its shift removed); [eR, eL, white]: the carriageway beyond the frame
      // flags (RoadMaterial.js): 1 white left edge, 2 kerbed street (gutter pan, drains), 4 bridge deck (joints), 8 x a
      // driveway's apron depth in decimetres, 2048 a ramp (asphalt where the freeway is concrete)
      const flags = wh + (kerb ? 2 : 0) + (hs && !(zone && (F[Z + i] || F[Z + j])) ? 4 : 0) + 8 * Math.round(apron * 10) + (link ? 2048 : 0);
      const x4 = [next >= 0 ? F[next + 2] : 0, prev >= 0 ? F[prev + 3] : 0, use]; // the marks (RoadMarkings.js)
      const points = (R, k, s) => {
        const la = R.l - R.shift, ra = R.r - R.shift, x = f & 4 ? [ra - hw - R.sR, -la - hw - R.sL, flags] : [0, 0, flags];
        // (a shoulder of another width, eased: as on a road that has it, the lanes where they were)
        const eased = R.sL || R.sR, w = eased ? hw + (R.sL + R.sR) / 2 : hw, off = eased ? (R.sR - R.sL) / 2 : 0, sd = eased ? [sh[0] + R.sL, sh[1] + R.sR] : sh;
        const ts = shares(R, k), level = flat(k), out = [];
        for (let i = 0; i < ts.length; i++) {
          const t = ts[i], c = R.ts.indexOf(t), px = R.a[0] + (R.b[0] - R.a[0]) * t, pz = R.a[1] + (R.b[1] - R.a[1]) * t;
          out.push(B.v(px, R.h[c], pz, la + (ra - la) * t - off, s, w, pw, lanes, ow, mode, sp, rp, sn, rn, level ? null : this.gn(px, pz, NORMAL), x, sd, x4));
        }
        return out;
      };
      // the two rows joined point by point, whichever is behind across the road first: no gap where one has more points
      const a = points(A, i, s0), b = points(D, j, s1), ta = shares(A, i), tb = shares(D, j);
      for (let p = 0, q = 0; p < a.length - 1 || q < b.length - 1;) {
        if (q === b.length - 1 || (p < a.length - 1 && ta[p + 1] <= tb[q + 1])) { upTri(B, a[p], b[q], a[p + 1]); p++; } else { upTri(B, a[p], b[q], b[q + 1]); q++; }
      }
    }
  }

  // ---------------------------------------------------------------- sidewalks with kerbs
  // The street layout needs the complete sidewalk mask for placement and grip.
  // Store only the inputs to the mesh builders until a tile enters view.
  _walkTile(x, z) {
    const i = Math.floor(x / this.walkCell), j = Math.floor(z / this.walkCell), key = i + ',' + j;
    let tile = this.walkTiles.get(key);
    if (!tile) {
      tile = { i, j, minX: x, maxX: x, minZ: z, maxZ: z, strips: [], corners: [] };
      this.walkTiles.set(key, tile);
    }
    tile.minX = Math.min(tile.minX, x); tile.maxX = Math.max(tile.maxX, x);
    tile.minZ = Math.min(tile.minZ, z); tile.maxZ = Math.max(tile.maxZ, z);
    return tile;
  }

  // Each in-flight build owns its buffers. It only reads the finished raster.
  * walkMeshes(tile, mat, detailed) {
    const builder = Object.create(this);
    builder.walkTiles = null;
    builder.replayWalk = true;
    builder.walk = detailed ? new WalkBuf() : new SolidBuf(6);
    builder.tactile = new SolidBuf(1);
    let n = 0;
    for (const c of tile.corners) {
      builder.cornerPatch(c.junction, c.a, c.b, c.th);
      if (!(++n % 12)) yield;
    }
    for (const s of tile.strips) {
      builder.sidewalkStrip(s.pts, s.pp, s.a, s.b, s.side, s.hw, s.sw, s.capA, s.capB, s.main);
      if (!(++n % 16)) yield;
    }
    const walk = builder.walk.build(mat, { cast: true });
    const pads = builder.tactile.n && builder.tactile.build(createTactileMaterial());
    if (walk) walk.name = 'sidewalks';
    if (pads) pads.name = 'tactile';
    return [walk, pads].filter(Boolean);
  }

  /** Sidewalk cut intervals on `side` around every junction (corner patches override the default cut). */
  sidewalkCuts(R, side) {
    const out = [];
    for (const it of R.xints && R.xints.length ? R.ints.concat(R.xints) : R.ints) {
      const r = Math.abs(it.r) + 0.2, ov = R.cutOv && R.cutOv.get(cutKey(it.s, side));
      const b = ov && ov.b !== undefined ? ov.b : r, f = ov && ov.f !== undefined ? ov.f : r;
      out.push([it.s - b, it.s + f, !!(ov && ov.b !== undefined), !!(ov && ov.f !== undefined)]);
    }
    return out;
  }
  sidewalks(R, pts, pp) {
    const st = R.st, sw = st.sidewalk;
    if (!sw) return;
    const hw = st.hw, L = pp.L, step = 1, main = sw >= ROAD.secondary.walk, raster = this.raster, BLOCKED = RBIT.ROAD | RBIT.WATER;
    // the road's points a metre apart, for both sides (samplePolyline's at rising s: the segment is found going on from
    // the last one's; x, z and the direction)
    const S = pp.s, line = [];
    for (let s = 0, i = 0; s <= L + 1e-6; s += step) {
      const sq = Math.min(s, L);
      if (sq >= L) i = pts.length - 2; else while (i < pts.length - 2 && S[i + 1] <= sq) i++;
      const p = pts[i], q = pts[i + 1], d = pp.d[i], t = clamp((sq - S[i]) / (d[2] || 1), 0, 1);
      line.push(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, d[0], d[1]);
    }
    for (const side of [-1, 1]) {
      const cuts = this.sidewalkCuts(R, side);
      // per metre: 1 sidewalk, 2 a driveway or alley crossing it, 0 neither (a junction's cut, a road, water)
      const at = [];
      for (let s = 0, o = 0; o < line.length; s += step, o += 4) {
        const x = line[o], z = line[o + 1], dx = line[o + 2], dz = line[o + 3], nx = -dz * side, nz = dx * side;
        let k = 1;
        for (let c = 0; c < cuts.length && k; c++) if (s > cuts[c][0] && s < cuts[c][1]) k = 0;
        if (k && raster && (raster.get(x + nx * (hw + 0.9), z + nz * (hw + 0.9)) & BLOCKED || raster.get(x + nx * (hw + sw - 0.3), z + nz * (hw + sw - 0.3)) & BLOCKED)) k = 0;
        if (k && this.driveOver(x, z, dx, dz, side, hw, sw)) k = 2;
        at.push(k);
      }
      // intervals
      let start = -1;
      for (let k = 0; k <= at.length; k++) {
        if (k < at.length && at[k] === 1) { if (start < 0) start = k; continue; }
        if (start >= 0) {
          let a = start === 0 ? 0 : start * step - step * 0.5, b = k === at.length ? L : Math.min(L, (k - 1) * step + step * 0.5);
          // a driveway at an end: the strip ends square on its ribbon's edge (the drop kerb: the ribbon's apron)
          if (start > 0 && at[start - 1] === 2) a = this.driveEdge(pts, pp, side, hw, sw, (start - 1) * step, start * step);
          if (k < at.length && at[k] === 2) b = this.driveEdge(pts, pp, side, hw, sw, k * step, (k - 1) * step);
          // snap the ends exactly onto the junction cuts so kerbs and corner patches meet without a gap
          let capA = true, capB = true;
          for (const [c0, c1, , pf] of cuts) if (a > c0 && a < c1 + step * 1.01) { a = c1; if (pf) capA = false; }
          for (const [c0, c1, pb] of cuts) if (b < c1 && b > c0 - step * 1.01) { b = c0; if (pb) capB = false; }
          if (b - a > 1.0) this.sidewalkStrip(pts, pp, a, b, side, hw, sw, capA, capB, main);
          start = -1;
        }
      }
    }
  }
  /**
   * Whether a driveway or an alley crosses R's sidewalk on `side` at arc s: a service road's ribbon covers both the
   * kerb and the middle of the walk there (one running along the sidewalk does not cut it).
   */
  driveAt(pts, pp, s, side, hw, sw) { const [x, z, dx, dz] = samplePolyline(pts, pp, s); return this.driveOver(x, z, dx, dz, side, hw, sw); }
  /** driveAt for the point (x, z) of R, which runs along (dx, dz) there. */
  driveOver(x, z, dx, dz, side, hw, sw) {
    const nx = -dz * side, nz = dx * side;
    let hit = false;
    const crosses = (sg) => { const ex = sg.bx - sg.ax, ez = sg.bz - sg.az; if (Math.abs(ex * dx + ez * dz) < 0.87 * Math.hypot(ex, ez)) hit = true; };
    const kerb = hw + 0.15, middle = hw + 0.3 + (sw - 0.3) / 2;
    this.svcHash.forEachNear(x + nx * kerb, z + nz * kerb, 0, crosses);
    if (!hit) return false;
    hit = false;
    this.svcHash.forEachNear(x + nx * middle, z + nz * middle, 0, crosses);
    return hit;
  }
  /** Where between arc s0 (a driveway crosses) and s1 (it does not) the driveway's ribbon ends, to 2 cm. */
  driveEdge(pts, pp, side, hw, sw, s0, s1) {
    for (let k = 0; k < 6; k++) { const m = (s0 + s1) / 2; if (this.driveAt(pts, pp, m, side, hw, sw)) s0 = m; else s1 = m; }
    return s1;
  }
  /**
   * Outer edge of the paving at a sidewalk point: downtown sidewalks run to the building line, so the paving
   * extends (up to 7 m) to a building just behind the standard sidewalk, never onto roads / water / parks.
   * (x,z) centre-line point, (nx,nz) unit normal toward the sidewalk, d0 standard outer offset.
   */
  frontage(x, z, nx, nz, d0) {
    const r = this.raster;
    if (!r) return d0;
    for (let d = d0 + 0.5; d <= d0 + 7.01; d += 0.5) {
      const v = r.get(x + nx * d, z + nz * d);
      // A house with a garden keeps the standard walk and a separate path.
      if (v & RBIT.SETBACK) return d0;
      if (v & RBIT.BUILDING) return d + 0.35;
      if (v & (RBIT.ROAD | RBIT.SERVICE | RBIT.WATER | RBIT.PARK)) return Math.max(d0, d - 0.9);
    }
    return d0;
  }
  /**
   * One run of sidewalk from arc a to b on `side`: kerb face with a rounded arris, kerb top, walk to the frontage, the
   * back face, and end caps where no corner patch continues it (capA / capB). main: a main street's (its brick band).
   */
  sidewalkStrip(pts, pp, a, b, side, hw, sw, capA = true, capB = true, main = false) {
    // sub-polyline between s=a and s=b (<= 2.5 m steps so the frontage edge follows the buildings)
    let sub = [];
    const pa = samplePolyline(pts, pp, a), pb = samplePolyline(pts, pp, b);
    sub.push([pa[0], pa[1]]);
    for (let i = 1; i < pts.length - 1; i++) if (pp.s[i] > a + 0.05 && pp.s[i] < b - 0.05) sub.push(pts[i]);
    sub.push([pb[0], pb[1]]);
    if (sub.length < 2) return;
    // outer (frontage) offset per vertex, measured along the unit normal; miter-scaled like the kerb
    const extOf = (sb, qq) => {
      const out = [];
      for (let i = 0; i < sb.length; i++) {
        const m = qq.m[i], ml = Math.hypot(m[0], m[1]) || 1;
        out.push(this.frontage(sb[i][0], sb[i][1], m[0] / ml * side, m[1] / ml * side, (hw + sw) * ml) / ml);
      }
      return out;
    };
    let q = prep(sub), ext = extOf(sub, q);
    // refine where the building line jumps between vertices (one midpoint level)
    if (this.raster && ext.some((e, i) => i > 0 && Math.abs(e - ext[i - 1]) > 0.6)) {
      const s2 = [sub[0]];
      for (let i = 1; i < sub.length; i++) {
        if (Math.abs(ext[i] - ext[i - 1]) > 0.6 && q.d[i - 1][2] > 1.2) s2.push([(sub[i][0] + sub[i - 1][0]) / 2, (sub[i][1] + sub[i - 1][1]) / 2]);
        s2.push(sub[i]);
      }
      if (s2.length > sub.length) { sub = s2; q = prep(sub); ext = extOf(sub, q); }
    }
    const n = sub.length, M = q.m;
    if (this.raster && !this.replayWalk) {
      // each step's quad: the kerb line at i and i + 1, the frontage at i + 1 and i
      const to = (o, i, d) => { o[0] = sub[i][0] + M[i][0] * d * side; o[1] = sub[i][1] + M[i][1] * d * side; };
      let k0 = [0, 0], k1 = [0, 0], o0 = [0, 0], o1 = [0, 0];
      to(k0, 0, hw); to(o0, 0, ext[0]);
      for (let i = 0; i < n - 1; i++) {
        to(k1, i + 1, hw); to(o1, i + 1, ext[i + 1]);
        this.raster.fillPolygon([[k0, k1, o1, o0]], RBIT.SIDEWALK);
        [k0, k1, o0, o1] = [k1, k0, o1, o0];
      }
    }
    if (this.walkTiles) {
      const tile = this._walkTile(pa[0], pa[1]);
      for (const [x, z] of sub) {
        tile.minX = Math.min(tile.minX, x); tile.maxX = Math.max(tile.maxX, x);
        tile.minZ = Math.min(tile.minZ, z); tile.maxZ = Math.max(tile.maxZ, z);
      }
      tile.strips.push({ pts, pp, a, b, side, hw, sw, capA, capB, main });
      return;
    }
    // a section: x, z, the mitre there, the arc from a, the frontage; at the end the way the strip runs at both ends
    const F = new Float64Array(6 * n + 4), d0 = q.d[0], d1 = q.d[q.d.length - 1];
    for (let i = 0, o = 0; i < n; i++, o += 6) { F[o] = sub[i][0]; F[o + 1] = sub[i][1]; F[o + 2] = M[i][0]; F[o + 3] = M[i][1]; F[o + 4] = q.s[i]; F[o + 5] = ext[i]; }
    F[6 * n] = d0[0]; F[6 * n + 1] = d0[1]; F[6 * n + 2] = d1[0]; F[6 * n + 3] = d1[1];
    if (this.strips) this.strips.push([F, a, side, hw, capA, capB, main]); else this.drawStrip(F, a, side, hw, capA, capB, main);
  }
  /**
   * The strips build() put by, into the walk's own buffer in one go: by then their number of vertices is known, so its
   * arrays are made once, as large as the mesh's, which takes them as they are (not grown by doubling and copied at
   * the end: Atlanta has 7.2 million, 0.4 GB).
   */
  drawStrips() {
    const L = this.strips; this.strips = null;
    if (!L || !L.length) return;
    let steps = 0, caps = 0;
    for (const [F, , , , capA, capB] of L) { steps += (F.length - 4) / 6 - 1; caps += (capA ? 1 : 0) + (capB ? 1 : 0); }
    this.walk.reserve(20 * steps + 4 * caps, 4 * steps, 6 * steps + 2 * caps);
    for (const s of L) this.drawStrip(...s);
  }
  /** One strip's mesh (F: sidewalkStrip's sections). */
  drawStrip(F, a, side, hw, capA, capB, main) {
    const S = this.walk, K = GROUND.kerb, n = (F.length - 4) / 6, G = STEP.at, P = STEP.pos, N = STEP.nor, C = STEP.col, W = STEP.w, KD = STEP.kerb, FD = STEP.front;
    const yTop = K.h, yRoad = 0.04, ar = K.arris, kerbW = K.w, kind = main ? WALK.main : 0;
    // the ground under a cross-section of the strip, read once for the faces on both sides of it: the kerb line, the
    // arris, the kerb's back, the frontage, each its x, z, height and normal (the kerb line's is not used)
    const across = (i, g) => {
      const s = 6 * i, x0 = F[s], z0 = F[s + 1], mx = F[s + 2], mz = F[s + 3];
      for (let j = 0, o = g; j < 4; j++, o += 6) {
        const d = j === 0 ? hw : j === 1 ? hw + ar : j === 2 ? hw + kerbW : F[s + 5], x = x0 + mx * d * side, z = z0 + mz * d * side;
        G[o] = x; G[o + 1] = z; G[o + 2] = this.gh(x, z);
        if (j) { const N = this.gn(x, z, NORMAL); G[o + 3] = N[0]; G[o + 4] = N[1]; G[o + 5] = N[2]; }
      }
    };
    // what a step's 20 vertices (STEP_AT) have in common along the strip; uv in metres (/ 6 as SolidBuf(6))
    const Y = STEP.y; Y.fill(yTop); Y[8] = Y[9] = yRoad; Y[10] = Y[11] = Y[12] = Y[13] = yTop - ar; Y[16] = Y[17] = -0.4;
    W[0] = W[1] = KD[0] = KD[1] = ar; W[2] = W[3] = W[4] = W[5] = KD[2] = KD[3] = KD[4] = KD[5] = kerbW;
    for (let j = 8; j < 20; j++) W[j] = Y[j];
    room(S, S.attrs, 20 * (n - 1)); // (S may be the structures' buffer)
    const pos = S.pos, nor = S.nor, uv = S.uv, col = S.col, aux = S.aux;
    across(0, 0);
    const i0x = G[0], i0z = G[1], i0y = G[2], o0x = G[18], o0z = G[19], o0y = G[20]; // (for the cap at a)
    for (let i = 0; i < n - 1; i++) {
      const p = 6 * i, q = p + 6, sA = a + F[p + 4], sB = a + F[q + 4], wA = F[p + 5] - hw, wB = F[q + 5] - hw;
      if (i) G.copyWithin(0, 24, 48);
      across(i + 1, 24);
      // faces toward the road (f) and the frontage; the arris rolls from the face's normal to the top's
      const dx = F[q] - F[p], dz = F[q + 1] - F[p + 1], l = Math.hypot(dx, dz) || 1, fx = dz / l * side, fz = -dx / l * side;
      N[24] = N[27] = N[30] = N[33] = fx; N[25] = N[28] = N[31] = N[34] = 0; N[26] = N[29] = N[32] = N[35] = fz;
      N[36] = N[39] = fx * 0.92; N[37] = N[40] = 0.38; N[38] = N[41] = fz * 0.92; N[42] = N[45] = fx * 0.38; N[43] = N[46] = 0.92; N[44] = N[47] = fz * 0.38;
      N[48] = N[51] = N[54] = N[57] = -fx; N[49] = N[52] = N[55] = N[58] = 0; N[50] = N[53] = N[56] = N[59] = -fz;
      // kerb top (a tone per stone) and walk; kerb face, arris, back face
      const kt = 0.97 + 0.06 * hash01(G[0], G[1]); C[0] = 0.82 * kt; C[1] = 0.81 * kt; C[2] = 0.78 * kt;
      W[6] = KD[6] = KD[17] = KD[18] = wB; W[7] = KD[7] = KD[16] = KD[19] = wA;
      FD[0] = wA - ar; FD[1] = wB - ar; FD[2] = FD[5] = wB - kerbW; FD[3] = FD[4] = wA - kerbW;
      const n0 = S.n;
      for (let j = 0, b = 0, o = 3 * n0, t = 2 * n0; j < 20; j++, b += 3, o += 3, t += 2) {
        const g = STEP_AT[j], c = STEP_COL[j], turn = j & 3;
        P[b] = G[g]; P[b + 1] = G[g + 2] + Y[j]; P[b + 2] = G[g + 1];
        if (j < 8) { N[b] = G[g + 3]; N[b + 1] = G[g + 4]; N[b + 2] = G[g + 5]; } // tops: the ground's normal
        pos[o] = P[b]; pos[o + 1] = P[b + 1]; pos[o + 2] = P[b + 2]; nor[o] = N[b]; nor[o + 1] = N[b + 1]; nor[o + 2] = N[b + 2];
        uv[t] = (turn === 1 || turn === 2 ? sB : sA) / 6; uv[t + 1] = W[j] / 6;
        col[o] = C[c]; col[o + 1] = C[c + 1]; col[o + 2] = C[c + 2];
        if (aux) { aux[o] = KD[j]; aux[o + 1] = FD[j]; aux[o + 2] = j < 8 ? kind : WALK.face + kind; }
      }
      S.n += 20;
      S.tag(kind);
      for (let j = 0; j < 20; j += 4) {
        if (j === 8) S.tag(WALK.face + kind);
        S.wind(P, N, 3 * j, 3 * j + 3, 3 * j + 6, n0 + j, n0 + j + 1, n0 + j + 2); S.wind(P, N, 3 * j, 3 * j + 6, 3 * j + 9, n0 + j, n0 + j + 2, n0 + j + 3);
      }
    }
    // end caps (not where a corner patch continues the paving)
    S.tag(WALK.face + kind);
    const faceC = [0.75, 0.74, 0.71], cap = (ix, iz, iy, ox, oz, oy, w, nx, nz) => S.quad(S.v(ix, iy + yRoad, iz, nx, 0, nz, faceC, 0 / 6, yRoad / 6), S.v(ox, oy + yRoad, oz, nx, 0, nz, faceC, w / 6, yRoad / 6), S.v(ox, oy + yTop, oz, nx, 0, nz, faceC, w / 6, yTop / 6), S.v(ix, iy + yTop, iz, nx, 0, nz, faceC, 0 / 6, yTop / 6));
    const e = 6 * n;
    if (capA) cap(i0x, i0z, i0y, o0x, o0z, o0y, F[5] - hw, F[e] * -1, F[e + 1] * -1);
    if (capB) cap(G[24], G[25], G[26], G[42], G[43], G[44], F[e - 1] - hw, F[e + 2], F[e + 3]);
    S.tag(); // no longer the faces (the detail) on the shared buffer
  }

  // ---------------------------------------------------------------- sidewalk corners, kerb ramps, tactile pads
  /**
   * Fill every junction corner between two sidewalked arms with paving: kerb line + rounded kerb return,
   * a kerb ramp (flared, with a yellow tactile pad) where each crosswalk lands, and the outer corner at the
   * building line. Sets R.cutOv so the straight sidewalk strips start exactly where the patch ends.
   */
  buildCorners() {
    this.tactile = new SolidBuf(1);
    this.cornerCount = 0; this.rampCount = 0;
    if (!this.junctions) return;
    const ppOf = (R) => R._ppg || (R._ppg = prep(R.gpts || R.pts));
    for (const J of this.junctions) {
      if (J.members.some((m) => m.R.bridge || m.R.filler || m.R.st.minor)) continue;
      const arms = [];
      for (const m of J.members) {
        const R = m.R, pts = R.gpts || R.pts, pp = ppOf(R), L = pp.L;
        const all = R.xints && R.xints.length ? R.ints.concat(R.xints) : R.ints;
        for (const dir of [1, -1]) {
          const room = dir > 0 ? L - m.s : m.s;
          if (room < 1.5) continue;
          let gap = Infinity;
          for (const q of all) { const d = (q.s - m.s) * dir; if (d > 0.5 && d < gap) gap = d; }
          const q = samplePolyline(pts, pp, clamp(m.s + dir * Math.min(6, room), 0, L));
          let dx = q[0] - J.x, dz = q[1] - J.z; const l = Math.hypot(dx, dz);
          if (l < 0.5) continue;
          dx /= l; dz /= l;
          arms.push({ R, pts, pp, s: m.s, dir, dx, dz, ang: Math.atan2(dz, dx), hw: R.st.hw, sw: R.st.sidewalk || 0, r: Math.abs(m.r), avail: Math.min(room - 0.5, gap * 0.5 - 0.3) });
        }
      }
      if (arms.length < 2) continue;
      arms.sort((a, b) => a.ang - b.ang);
      for (let k = 0; k < arms.length; k++) {
        const A = arms[k], B = arms[(k + 1) % arms.length];
        let th = B.ang - A.ang; if (th <= 1e-6) th += Math.PI * 2;
        try { this.cornerPatch(J, A, B, th); } catch (e) { /* degenerate corner: keep the plain cut */ }
      }
    }
  }
  /** Point on arm's real polyline at distance t from the junction, offset `o` toward its `side`. */
  armPoint(arm, t, o, side) {
    const q = samplePolyline(arm.pts, arm.pp, clamp(arm.s + arm.dir * t, 0, arm.pp.L));
    return [q[0] - q[3] * o * side, q[1] + q[2] * o * side];
  }
  cornerPatch(J, A, B, th) {
    if (!A.sw || !B.sw || !(A.r > 0) || !(B.r > 0)) return;
    if (!this.replayWalk && A.R === B.R && A.dir === B.dir) return;
    const sideA = A.dir > 0 ? 1 : -1, sideB = B.dir > 0 ? -1 : 1;
    const N = [J.x, J.z];
    const dA = [A.dx, A.dz], mA = [-A.dz, A.dx], dB = [B.dx, B.dz], mB = [-B.dz, B.dx];
    const hA = A.hw, hB = B.hw;
    // arm frames: A offsets toward +mA, B toward -mB (both into the corner)
    const pA = (t, o) => [N[0] + dA[0] * t + mA[0] * o, N[1] + dA[1] * t + mA[1] * o];
    const pB = (t, o) => [N[0] + dB[0] * t - mB[0] * o, N[1] + dB[1] * t - mB[1] * o];
    const open = th >= 2.8;
    // kerb ramps centred on each arm's crosswalk (the road shader paints it |r| + 1 .. |r| + 4 out)
    const depA = Math.min(1.2, A.sw - 0.5), depB = Math.min(1.2, B.sw - 0.5);
    let rampA = depA > 0.6 ? { c0: A.r + 1.4, c1: A.r + 3.6, f0: A.r + 0.9, f1: A.r + 4.1, dep: depA } : null;
    let rampB = depB > 0.6 ? { c0: B.r + 1.4, c1: B.r + 3.6, f0: B.r + 0.9, f1: B.r + 4.1, dep: depB } : null;
    let tKA = 0, tKB = 0, T = 0, rc = 0, K = null, u = null;
    if (!open) {
      const rhs = [-mB[0] * hB - mA[0] * hA, -mB[1] * hB - mA[1] * hA];
      const det = -dA[0] * dB[1] + dB[0] * dA[1];
      if (Math.abs(det) < 1e-4) return;
      tKA = (-rhs[0] * dB[1] + dB[0] * rhs[1]) / det;
      tKB = (dA[0] * rhs[1] - dA[1] * rhs[0]) / det;
      if (tKA < -0.5 || tKB < -0.5 || tKA > 40 || tKB > 40) return;
      const tanH = Math.tan(th / 2);
      // kerb return radius: up to 2 m, but the ramps (when there is room for them) stay on the straight kerb
      let Tlim = 2.0 / tanH;
      if (rampA && rampA.f0 - tKA - 0.1 < 0.6 / tanH) rampA = null;
      if (rampB && rampB.f0 - tKB - 0.1 < 0.6 / tanH) rampB = null;
      if (rampA) Tlim = Math.min(Tlim, rampA.f0 - tKA - 0.1);
      if (rampB) Tlim = Math.min(Tlim, rampB.f0 - tKB - 0.1);
      T = Math.max(0, Tlim); rc = T * tanH;
      if (rc < 0.25) { rc = 0; T = 0; }
      K = pA(tKA, hA);
      const ux = dA[0] + dB[0], uz = dA[1] + dB[1], ul = Math.hypot(ux, uz) || 1;
      u = [ux / ul, uz / ul];
    }
    // strip starts + frontage widths (iterate once: the outer corner may push the start out)
    let tSA = Math.max(open ? A.r + 0.5 : tKA + T + 0.3, rampA ? rampA.f1 + 0.3 : 0);
    let tSB = Math.max(open ? B.r + 0.5 : tKB + T + 0.3, rampB ? rampB.f1 + 0.3 : 0);
    let eA = hA + A.sw, eB = hB + B.sw, O = null, tOA = 0, tOB = 0;
    const outer = () => {
      const rhs = [-mB[0] * eB - mA[0] * eA, -mB[1] * eB - mA[1] * eA];
      const det = -dA[0] * dB[1] + dB[0] * dA[1];
      tOA = (-rhs[0] * dB[1] + dB[0] * rhs[1]) / det; tOB = (dA[0] * rhs[1] - dA[1] * rhs[0]) / det;
      O = pA(tOA, eA);
    };
    const front = () => {
      const fa = this.armPoint(A, tSA, 0, sideA), fb = this.armPoint(B, tSB, 0, sideB);
      const qa = samplePolyline(A.pts, A.pp, clamp(A.s + A.dir * tSA, 0, A.pp.L)), qb = samplePolyline(B.pts, B.pp, clamp(B.s + B.dir * tSB, 0, B.pp.L));
      eA = this.frontage(fa[0], fa[1], -qa[3] * sideA, qa[2] * sideA, hA + A.sw);
      eB = this.frontage(fb[0], fb[1], -qb[3] * sideB, qb[2] * sideB, hB + B.sw);
    };
    front();
    if (!open) {
      outer();
      if (tOA > tSA - 0.2 || tOB > tSB - 0.2) { tSA = Math.max(tSA, tOA + 0.3); tSB = Math.max(tSB, tOB + 0.3); front(); outer(); }
    }
    if (tSA > A.avail || tSB > B.avail) return;
    // ---- outline: kerb (with ramp notches) from A's strip end round to B's, then the outer edge back
    const kerb = [], contour = []; // kerb: {p, h}; contour: {p, k (on the kerb)}
    const yTop = 0.17, yLow = 0.055;
    const K2 = (p, h) => { kerb.push({ p, h }); contour.push({ p, k: true }); };
    const PAk = this.armPoint(A, tSA, hA, sideA), PBk = this.armPoint(B, tSB, hB, sideB);
    K2(PAk, yTop);
    const notchA = rampA ? [[rampA.f1, 0, yTop], [rampA.c1, 0, yLow], [rampA.c0, 0, yLow], [rampA.f0, 0, yTop]] : [];
    for (const [t, , h] of notchA) {
      kerb.push({ p: pA(t, hA), h });
      if (h === yLow) contour.push({ p: pA(t, hA + rampA.dep), k: false });
      else contour.push({ p: pA(t, hA), k: true });
    }
    if (!open) {
      if (rc > 0) {
        const C = [K[0] + u[0] * rc / Math.sin(th / 2), K[1] + u[1] * rc / Math.sin(th / 2)];
        const TA = pA(tKA + T, hA), TB = pB(tKB + T, hB);
        const a0 = Math.atan2(TA[1] - C[1], TA[0] - C[0]);
        let a1 = Math.atan2(TB[1] - C[1], TB[0] - C[0]);
        let sw = a1 - a0; while (sw > Math.PI) sw -= 2 * Math.PI; while (sw < -Math.PI) sw += 2 * Math.PI;
        const ns = Math.max(2, Math.ceil(Math.abs(sw) / 0.22));
        for (let i = 0; i <= ns; i++) { const a = a0 + (sw * i) / ns; K2([C[0] + Math.cos(a) * rc, C[1] + Math.sin(a) * rc], yTop); }
      } else K2(K, yTop);
    } else {
      // open side (T junction far side, a bend's outside): round the junction centre
      const a0 = Math.atan2(mA[1], mA[0]), sw = th - Math.PI;
      K2(pA(0, hA), yTop);
      const ns = sw > 0.05 ? Math.ceil(sw / 0.22) : 0;
      for (let i = 1; i < ns; i++) { const a = a0 + (sw * i) / ns, rr = hA + (hB - hA) * (i / ns); K2([N[0] + Math.cos(a) * rr, N[1] + Math.sin(a) * rr], yTop); }
      K2(pB(0, hB), yTop);
    }
    const notchB = rampB ? [[rampB.f0, 0, yTop], [rampB.c0, 0, yLow], [rampB.c1, 0, yLow], [rampB.f1, 0, yTop]] : [];
    for (const [t, , h] of notchB) {
      kerb.push({ p: pB(t, hB), h });
      if (h === yLow) contour.push({ p: pB(t, hB + rampB.dep), k: false });
      else contour.push({ p: pB(t, hB), k: true });
    }
    K2(PBk, yTop);
    const outerPts = [this.armPoint(B, tSB, eB, sideB)];
    if (!open) { if (tOA < tSA - 0.05 && tOB < tSB - 0.05) outerPts.push(O); }
    else {
      outerPts.push(pB(0, eB));
      const a0 = Math.atan2(-mB[1], -mB[0]), sw = th - Math.PI, ns = sw > 0.05 ? Math.ceil(sw / 0.22) : 0;
      for (let i = 1; i < ns; i++) { const a = a0 - (sw * i) / ns, rr = eB + (eA - eB) * (i / ns); outerPts.push([N[0] + Math.cos(a) * rr, N[1] + Math.sin(a) * rr]); }
      outerPts.push(pA(0, eA));
    }
    outerPts.push(this.armPoint(A, tSA, eA, sideA));
    for (const p of outerPts) contour.push({ p, k: false });
    // ---- validate: a simple polygon, clear of carriageways and water
    const P2 = contour.map((c) => c.p);
    for (let i = 0; i < P2.length; i++) if (!isFinite(P2[i][0]) || !isFinite(P2[i][1])) return;
    if (Math.abs(signedArea(P2)) < 1 || selfIntersects(P2)) return;
    if (this.raster) {
      const probes = [pA(Math.max(0.5, tSA - 0.5), hA + 1.0), pB(Math.max(0.5, tSB - 0.5), hB + 1.0)];
      if (!open) probes.push(rc > 0 ? [K[0] + u[0] * (rc / Math.sin(th / 2) + 0.4), K[1] + u[1] * (rc / Math.sin(th / 2) + 0.4)] : [K[0] + u[0] * 1.2, K[1] + u[1] * 1.2]);
      else { const bx = mA[0] - mB[0], bz = mA[1] - mB[1], bl = Math.hypot(bx, bz); if (bl > 0.1) probes.push([N[0] + bx / bl * ((hA + hB) / 2 + 1.0), N[1] + bz / bl * ((hA + hB) / 2 + 1.0)]); }
      for (const p of probes) if (this.raster.get(p[0], p[1]) & (RBIT.ROAD | RBIT.WATER)) return;
    }
    let faces;
    try { faces = THREE.ShapeUtils.triangulateShape(P2.map((p) => new THREE.Vector2(p[0], p[1])), []); } catch { return; }
    if (!faces || faces.length < P2.length - 2) return;
    // ---- commit: cut overrides for the strips, geometry, raster
    if (!this.replayWalk) {
      setCut(A.R, A.s, sideA, A.dir, tSA); setCut(B.R, B.s, sideB, B.dir, tSB);
      if (this.raster) this.raster.fillPolygon([P2], RBIT.SIDEWALK);
      this.cornerCount++;
    }
    if (this.walkTiles) {
      // Do not retain the road graph through a junction's members or arms.
      this._walkTile(J.x, J.z).corners.push({ junction: { x: J.x, z: J.z }, a: { ...A, R: null }, b: { ...B, R: null }, th });
      return;
    }
    const S = this.walk, main = Math.max(A.sw, B.sw) >= ROAD.secondary.walk ? WALK.main : 0;
    const kerbC = [0.82, 0.81, 0.78], walkC = [0.72, 0.71, 0.68], faceC = [0.75, 0.74, 0.71];
    // the top in arm A's frame (its strip's along / across), with each corner's distance to the kerb and the frontage
    const kerbLine = kerb.map((k) => k.p);
    S.tag(WALK.corner + main);
    const base = contour.map((c) => {
      const ex = c.p[0] - N[0], ez = c.p[1] - N[1];
      const kd = c.k ? 0 : distToLine(c.p, kerbLine), fd = outerPts.includes(c.p) ? 0 : distToLine(c.p, outerPts);
      return this.vg(S, c.p[0], c.p[1], yTop, c.k ? kerbC : walkC, (A.s + A.dir * (ex * dA[0] + ez * dA[1])) / 6, (ex * mA[0] + ez * mA[1] - hA) / 6, [kd, fd]);
    });
    for (const f of faces) S.tri(base[f[0]], base[f[1]], base[f[2]]);
    // a vertical face from p (height y0 to y1 over the ground), uv (metres along the face, height) / 6
    S.tag(WALK.face + main);
    const face = (pa, pb, ya0, ya1, yb0, yb1, nr, c, cLow, u0, u1) => {
      const ga = this.gh(pa[0], pa[1]), gb = this.gh(pb[0], pb[1]);
      S.quad(S.v(pa[0], ga + ya0, pa[1], nr[0], 0, nr[2], cLow, u0 / 6, ya0 / 6), S.v(pb[0], gb + yb0, pb[1], nr[0], 0, nr[2], cLow, u1 / 6, yb0 / 6),
        S.v(pb[0], gb + yb1, pb[1], nr[0], 0, nr[2], c, u1 / 6, yb1 / 6), S.v(pa[0], ga + ya1, pa[1], nr[0], 0, nr[2], c, u0 / 6, ya1 / 6));
    };
    let along = 0;
    // kerb faces (toward the junction centre), tapering down into the ramps
    for (let i = 0; i + 1 < kerb.length; i++) {
      const a = kerb[i], b = kerb[i + 1];
      if (Math.max(a.h, b.h) < 0.07) continue;
      const ex = b.p[0] - a.p[0], ez = b.p[1] - a.p[1], el = Math.hypot(ex, ez);
      if (el < 0.02) continue;
      let nx = ez / el, nz = -ex / el;
      if (nx * (N[0] - (a.p[0] + b.p[0]) / 2) + nz * (N[1] - (a.p[1] + b.p[1]) / 2) < 0) { nx = -nx; nz = -nz; }
      face(a.p, b.p, 0.04, a.h, 0.04, b.h, [nx, 0, nz], faceC, KERB_FOOT, along, along + el);
      along += el;
    }
    // outer (building side) face
    for (let i = 0; i + 1 < outerPts.length; i++) {
      const a = outerPts[i], b = outerPts[i + 1], ex = b[0] - a[0], ez = b[1] - a[1], el = Math.hypot(ex, ez);
      if (el < 0.02) continue;
      let nx = ez / el, nz = -ex / el;
      if (nx * (N[0] - (a[0] + b[0]) / 2) + nz * (N[1] - (a[1] + b[1]) / 2) > 0) { nx = -nx; nz = -nz; }
      face(a, b, -0.4, yTop, -0.4, yTop, [nx, 0, nz], faceC, faceC, along, along + el);
      along += el;
    }
    // ramps (sloped quad + flared sides) and tactile pads
    S.tag(WALK.ramp + main);
    for (const [ramp, P, h] of [[rampA, pA, hA], [rampB, pB, hB]]) {
      if (!ramp) continue;
      const g = (p) => this.gh(p[0], p[1]);
      const V = (p, y) => [p[0], g(p) + y, p[1]];
      const k0 = P(ramp.c0, h), k1 = P(ramp.c1, h), i0 = P(ramp.c0, h + ramp.dep), i1 = P(ramp.c1, h + ramp.dep);
      quad3(S, V(k0, yLow), V(k1, yLow), V(i1, yTop), V(i0, yTop), [0.7, 0.69, 0.66]);
      tri3(S, V(P(ramp.f1, h), yTop), V(k1, yLow), V(i1, yTop), walkC);
      tri3(S, V(P(ramp.f0, h), yTop), V(k0, yLow), V(i0, yTop), walkC);
      // tactile warning pad (truncated domes, yellow) on the lower 0.6 m of the ramp
      const pad = (t, o) => { const p = P(t, h + o); return [p[0], g(p) + yLow + (o / ramp.dep) * (yTop - yLow) + 0.006, p[1]]; };
      const t0 = ramp.c0 + 0.12, t1 = ramp.c1 - 0.12, o0 = 0.06, o1 = 0.66;
      const c = [1, 1, 1], U = this.tactile;
      const ux = (t1 - t0) / 0.5, vy = (o1 - o0) / 0.5;
      const v = [pad(t0, o0), pad(t1, o0), pad(t1, o1), pad(t0, o1)];
      const nrm = triNormal(v[0], v[1], v[2]);
      const ids = [[0, 0], [ux, 0], [ux, vy], [0, vy]].map((w, i) => U.v(v[i][0], v[i][1], v[i][2], nrm[0], nrm[1], nrm[2], c, w[0], w[1]));
      U.quad(ids[0], ids[1], ids[2], ids[3]);
      this.rampCount++;
    }
  }
  minorPath(R) {
    const st = R.st, pts = this.surface ? subdivide(R.pts, 5).pts : R.pts, pp = prep(pts);
    this.minors.push([st, pts, pp]);
    if (st.cls === 'pedestrian') this.list.push({ pts, pp, st, ints: [], bridge: false, hs: pts.map((p) => this.gh(p[0], p[1])), hg: null, filler: false, name: R.r.n });
  }
  /**
   * The minor paths' ribbons (concrete a hair over the ground), cut where they would lie on a ground carriageway, which
   * keeps the ground there (docs/WORLD_STANDARD.md 1.7): a footpath across a street, a cycleway mapped over a street's
   * bike lane, Broadway's plaza across a cross street. Tested every 0.5 m at the centre and both edges.
   */
  minorRibbons() {
    const S = this.solid, H = this.segHash;
    const onRoad = (x, z) => { let on = false; H.forEachNear(x, z, 0, (sg) => { if (!sg.zone) on = true; }); return on; };
    for (const [st, pts, pp] of this.minors) {
      const hw = st.hw, c = st.cls === 'pedestrian' ? [0.78, 0.75, 0.70] : st.cls === 'cycleway' ? [0.55, 0.42, 0.38] : st.cls === 'steps' ? [0.7, 0.7, 0.68] : [0.66, 0.64, 0.6];
      const y = st.cls === 'pedestrian' ? 0.075 : 0.065;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], [ux, uz, L] = pp.d[i], n = [-uz, ux], k = Math.max(1, Math.ceil(L / 0.5));
        const at = (j) => [a[0] + ux * L * j / k, a[1] + uz * L * j / k];
        const off = (j) => { const [x, z] = at(j); return !onRoad(x, z) && !onRoad(x + n[0] * hw, z + n[1] * hw) && !onRoad(x - n[0] * hw, z - n[1] * hw); };
        // each run of samples off the carriageways; a run's ends at the path's own vertices keep their mitres
        let j0 = -1;
        for (let j = 0; j <= k; j++) {
          const ok = off(j);
          if (ok && j0 < 0) j0 = j;
          if (j0 < 0 || (ok && j < k)) continue;
          const j1 = ok ? j : j - 1;
          if (j1 > j0) {
            const p = at(j0), q = at(j1), mp = j0 === 0 ? pp.m[i] : n, mq = j1 === k ? pp.m[i + 1] : n;
            this.quadG(S, [p[0] - mp[0] * hw, p[1] - mp[1] * hw], [q[0] - mq[0] * hw, q[1] - mq[1] * hw], [q[0] + mq[0] * hw, q[1] + mq[1] * hw], [p[0] + mp[0] * hw, p[1] + mp[1] * hw], y, c);
          }
          j0 = -1;
        }
      }
    }
    this.minors.length = 0;
  }

  // ---------------------------------------------------------------- bridges
  /** Height of the building under (x, z) (0: none; the raster's building bit first, then the footprints near it). */
  roofAt(x, z) {
    if (this.raster && !(this.raster.get(x, z) & RBIT.BUILDING)) return 0;
    if (!this.roofGrid) {
      this.roofGrid = new Map();
      for (const b of this.buildingsIn) {
        if (!b || !Array.isArray(b.p) || b.p.length < 3) continue;
        let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
        for (const q of b.p) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); }
        for (let i = Math.floor(x0 / 64); i <= Math.floor(x1 / 64); i++) for (let k = Math.floor(z0 / 64); k <= Math.floor(z1 / 64); k++) {
          const c = keyAt(i, k), l = this.roofGrid.get(c); if (l) l.push(b); else this.roofGrid.set(c, [b]);
        }
      }
    }
    let h = 0;
    for (const b of this.roofGrid.get(keyAt(Math.floor(x / 64), Math.floor(z / 64))) || []) if ((b.h || 0) > h && pointInPoly(x, z, b.p, b.hl)) h = b.h;
    return h;
  }

  /**
   * Arc lengths along a bridge piece where a street, track or low roof under it begins and ends (0.5 to 1.5 m
   * outside), so the deck has a vertex there: it is level over what it crosses and climbs from the edge, not from the
   * vertex before (which could be 18 m back, a climb several times the grade near a ramp foot).
   */
  crossingCuts(R, rails) { // not on ramps (R.st.link): a vertex there broke the merge lanes (test/road-merges.mjs)
    const L = R.pp0.L, cuts = [];
    let hit = false, s = 0;
    const street = (sg, t, lat) => {
      if (hit || Math.abs(lat) > sg.hw) return;
      const [ax, az] = samplePolyline(R.pts, R.pp0, Math.max(0, s - 0.5)), [bx, bz] = samplePolyline(R.pts, R.pp0, Math.min(L, s + 0.5)), l = Math.hypot(bx - ax, bz - az) || 1;
      if (!goesOn(R, sg, (bx - ax) / l, (bz - az) / l)) hit = true;
    }, track = (sg, t, lat) => { if (Math.abs(lat) <= sg.hw) hit = true; };
    for (let was = false; s <= L; s += 1) {
      const [x, z] = samplePolyline(R.pts, R.pp0, s);
      hit = false;
      this.footStreets.forEachNear(x, z, 0, street);
      if (!hit) rails.forEachNear(x, z, 0, track);
      if (!hit) { const roof = this.roofAt(x, z); hit = roof > 0 && roof <= BRIDGE.lowRoof; }
      if (s > 0 && hit !== was) cuts.push(hit ? s - 1.5 : s + 0.5);
      was = hit;
    }
    return cuts.filter((c) => c > 0.5 && c < L - 0.5);
  }

  /** Where another deck crosses R at an angle in one junction of decks: [[arc s on R, how far each side the two share paving]]. */
  deckCrossings(R, B) {
    const at = this._deckAt?.B === B ? this._deckAt.at : (this._deckAt = { B, at: new Map() }).at;
    if (!at.size) for (const Q of B) if (!Q.st.link) Q.pts.forEach((p, i) => { const k = keyOf(p), l = at.get(k); if (l) l.push([Q, i]); else at.set(k, [[Q, i]]); });
    const dir = (Q, i) => { const a = Q.pts[Math.max(0, i - 1)], b = Q.pts[Math.min(Q.pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
    const out = [];
    R.pts.forEach((p, i) => {
      const l = at.get(keyOf(p)), d = dir(R, i);
      if (!l || l.length < 3) return;
      let w = 0;
      for (const [Q, j] of l) { const q = dir(Q, j), c = Math.abs(d[0] * q[0] + d[1] * q[1]); if (Q !== R && c < 0.8 && (Q.st.base !== 'service' || R.st.base === 'service')) w = Math.max(w, Q.st.hw / Math.sqrt(1 - c * c)); }
      if (w) out.push([R.pp0.s[i], w + 1]);
    });
    return out;
  }

  /** Rail tracks a deck must clear (not street-running, not on a bridge themselves): SegmentHash, hw 2.5 m. */
  railHash() {
    const H = new SegmentHash(32);
    for (const r of this.railIn) {
      if (!r || r.e || r.b || r.ly > 0 || !Array.isArray(r.p)) continue; // (not a track the map puts over the ground)
      for (let i = 0; i + 1 < r.p.length; i++) H.add({ ax: r.p[i][0], az: r.p[i][1], bx: r.p[i + 1][0], bz: r.p[i + 1][1], hw: 2.5, r });
    }
    return H;
  }

  /**
   * Deck heights over the bridge graph. dry: return the set of input ways whose deck lies on the ground; decide: also
   * set this.swap (standard 2.1b): { flat: bridge ways built on the ground, raise: freeway ways built as decks, kept:
   * street bridges left steep over a street }.
   */
  solveBridges(roads, dry = false, decide = false) {
    this.heldDecks = [];
    const streets = this.footStreets; // ground carriageways (segHash is filled later, in the ribbon pass)
    const nodeIdx = new Map(), nodes = [];
    const rails = this.railHash();
    const nodeOf = (p) => {
      const k = this.nodeKey(p); // a ramp's gore vertices share the main road's deck height
      let i = nodeIdx.get(k);
      if (i === undefined) { i = nodes.length; nodeIdx.set(k, i); nodes.push({ p, adj: [], target: -Infinity, grounded: false, g: 0 }); }
      return i;
    };
    const B = roads.filter((R) => R.bridge);
    // a deck vertex a street shares (a ramp meeting a street at grade, as a raised freeway's ramp may) is on the ground
    const atGrade = new Set(), onGround = new Set();
    for (const Q of roads) if (!Q.bridge) {
      const street = !Q.st.minor && !Q.st.link && !/^(motorway|trunk)/.test(Q.st.cls);
      for (const p of Q.pts) { const k = keyOf(p); onGround.add(k); if (street) atGrade.add(k); }
    }
    for (const R of B) {
      // the deck is subdivided finely inside a ramp-foot zone (footZones), with a vertex exactly where the zone
      // ends, so the climb starts at the carriageway edge
      const flat = R.flatAt = this.hilly && !R.st.link ? this.deckCrossings(R, B) : [], spans = this.hilly ? this.gradeSpans(R) : [];
      const sd = subdivideDeck(R.pts, R.flags, R.pp0, R.zone, R.st.link ? [] : this.crossingCuts(R, rails).concat(flat.flatMap(([s, w]) => [s - w, s + w]).concat(spans.flat()).filter((s) => s > 0.5 && s < R.pp0.L - 0.5)));
      R.dpts = sd.pts; R.dflags = sd.flags; R.ds = sd.s;
      const L = R.pp0.L, hill = this.hilly && !R.st.link && !isFreeway(R.src) ? 1.35 : 1; // (a street's deck on hills may be as steep as the street)
      R.dzone = R.ds.map((s) => (R.zone[0] > 0 && s <= R.zone[0] + 1e-6) || (R.zone[1] > 0 && s >= L - R.zone[1] - 1e-6));
      R.wet = R.dpts.some((p) => this.isWater(p[0], p[1]));
      R.dn = R.dpts.map((p) => nodeOf(p)); R.dnSet = new Set(R.dn);
      R.dpts.forEach((p, i) => {
        // absolute heights: ground under the node (0 over the bay, as before). build() runs after the corridors
        // flattened the surface, so this is the ground the mesh ends up at.
        // over a cutting a deck stands at street level, unless it lands on the lowered freeway (a ramp's bridge; a street's
        // deck only with an end: a vertex of the freeway may lie right under it)
        const lands = isFreeway(R.src) || i === 0 || i === R.dpts.length - 1;
        nodes[R.dn[i]].g = this.isWater(p[0], p[1]) ? 0 : this.lowKeys && !(lands && this.lowKeys.has(this.nodeKey(p))) ? this.top(p[0], p[1]) : this.gh(p[0], p[1]);
        if (i > 0) {
          const L = Math.hypot(p[0] - R.dpts[i - 1][0], p[1] - R.dpts[i - 1][1]);
          const m = flat.some(([s, w]) => R.ds[i - 1] > s - w - 0.6 && R.ds[i] < s + w + 0.6) ? 0.02 : hill; // (level across a deck that crosses it)
          nodes[R.dn[i]].adj.push([R.dn[i - 1], L, m]); nodes[R.dn[i - 1]].adj.push([R.dn[i], L, m]); // [node, length, grade multiplier]
        }
      });
      if (R.gend[0]) nodes[R.dn[0]].grounded = true;
      if (R.gend[1]) nodes[R.dn[R.dn.length - 1]].grounded = true;
      R.dpts.forEach((p, i) => { if (i && i < R.dn.length - 1 && atGrade.has(keyOf(p))) nodes[R.dn[i]].grounded = true; });
      if (spans.length) R.ds.forEach((s, i) => { if (spans.some(([u, v]) => s > u - 0.1 && s < v + 0.1)) nodes[R.dn[i]].level = true; }); // (a street crosses it at grade there)
      R.dpts.forEach((p, i) => { if (onGround.has(keyOf(p))) nodes[R.dn[i]].street = true; }); // (a ground road meets it: easeChains)
    }
    // targets: a deck lies on the ground unless something passes under it (the clearance bounds below lift it).
    // A deck that crosses water, and every deck joined to it without touching the ground, keeps today's water
    // rule: its height over the water, the layer clearance (6 m a layer, 8 m for a freeway) over land
    const at = new Map();
    for (const R of B) for (const i of R.dn) if (!nodes[i].grounded) { const l = at.get(i); if (l) l.push(R); else at.set(i, [R]); }
    const wet = B.filter((R) => R.wet);
    for (const R of wet) for (const i of R.dn) for (const Q of at.get(i) || []) if (!Q.wet) { Q.wet = true; wet.push(Q); }
    for (const R of B) {
      const motor = /^(motorway|trunk)/.test(R.st.cls), ly = Math.max(1, R.r.ly || 1);
      const base = R.wet || !this.rules ? (motor ? Math.max(8, 6.5 * ly) : 6 * ly) : 0; // (not opted in: every deck at its layer over land)
      const held = R.src.vh ? R.src.vh + Math.min(...R.dn.map((i) => nodes[i].g)) : -Infinity; // (a viaduct of the map's: level, vh over the lowest ground under it, standard 2.1)
      R.dpts.forEach((p, i) => {
        const nd = nodes[R.dn[i]];
        nd.target = Math.max(nd.target, held, nd.g + (this.isWater(p[0], p[1]) && !this.bascule ? (motor ? 44 + 8 * ly : 14) : base));
        if (R.wet) nd.land = Math.max(nd.land ?? -Infinity, nd.g + base);
      });
    }
    // ramp-foot zones: the deck is part of the street it runs over (grounded at the street's height, as a wheel reads
    // it; only its ribbon is drawn ZONE_LIFT above, so the two do not z-fight: lifted here, a zone spanning Atlanta's
    // cutting read 2 cm above the same zone off it)
    for (const R of B) {
      const n = R.dn.length;
      for (let i = 0; i < n; i++) {
        if (!R.dzone[i] || (i === 0 && R.gend[0]) || (i === n - 1 && R.gend[1])) continue;
        nodes[R.dn[i]].zone = nodes[R.dn[i]].grounded = true;
      }
    }
    // the chains of pieces joined end to end (at a node no third piece touches)
    const touch = new Map();
    for (const R of B) for (const i of R.dnSet) touch.set(i, (touch.get(i) || 0) + 1);
    const endAt = new Map();
    for (const R of B) for (const i of [R.dn[0], R.dn[R.dn.length - 1]]) { const l = endAt.get(i); if (l) l.push(R); else endAt.set(i, [R]); }
    // (a ramp that runs back beside the road it leaves shares its gore's nodes: on hills the two legs' heights differ
    // there, so it is a chain of its own)
    const back = (a, b) => this.hilly && a.dn.filter((i) => b.dnSet.has(i)).length > 1;
    const next = (R, i) => { const l = endAt.get(i); return touch.get(i) === 2 && l && l.length === 2 && l[0] !== l[1] && !back(l[0], l[1]) ? (l[0] === R ? l[1] : l[0]) : null; };
    const done = new Set(), chains = [];
    for (const R0 of B) {
      if (done.has(R0)) continue;
      // walk back to the chain's first piece, then forward collecting its nodes in order
      let R = R0, i = R.dn[0];
      for (let Q; (Q = next(R, i)) && Q !== R0;) { i = Q.dn[0] === i ? Q.dn[Q.dn.length - 1] : Q.dn[0]; R = Q; }
      const d = [];
      for (let at = i; R && !done.has(R);) {
        done.add(R);
        const ns = R.dn[0] === at ? R.dn : [...R.dn].reverse();
        d.push(...(d.length ? ns.slice(1) : ns));
        at = ns[ns.length - 1]; R = next(R, at);
      }
      chains.push(d);
    }
    // on hills a deck runs straight from where it leaves the ground to where it is back on it, over the dips between; over
    // a cutting (R.over) that line is its ground too, not the rises the ground had there. (Only a bridge of the map's: a
    // freeway raised over one street, 2.1b, is a road on the ground up to where it climbs: straight, 2 km of Georgia 400
    // stood up to 13 m over a valley with nothing in it)
    if (this.hilly) {
      const span = new Set(B.filter((R) => R.src.b).flatMap((R) => R.dn)), over = new Set(B.filter((R) => R.over).flatMap((R) => R.dn));
      for (const d of chains) {
        let s = 0, a = -1, sa = 0; const S = [];
        d.forEach((i, k) => {
          if (k) s += Math.hypot(nodes[i].p[0] - nodes[d[k - 1]].p[0], nodes[i].p[1] - nodes[d[k - 1]].p[1]);
          S.push(s);
          if (!nodes[i].grounded && !nodes[i].level) return;
          if (a >= 0) for (let j = a + 1; j < k; j++) {
            const n = nodes[d[j]], v = nodes[d[a]].g + (nodes[i].g - nodes[d[a]].g) * (S[j] - sa) / (s - sa || 1);
            if (n.land !== undefined || !span.has(d[j])) continue; // (over the water: its own rule)
            if (over.has(d[j])) n.target += v - n.g, n.g = v; else n.target = Math.max(n.target, v);
          }
          a = k; sa = s;
        });
      }
    }
    const { grade, maxGrade, clear: CL, depth: DEPTH } = BRIDGE;
    const N = nodes.length;
    const relaxDown = (h, fixed, gr = grade) => { // min-plus: h[j] <= h[i] + gr * L
      const heap = new MinHeap();
      for (let i = 0; i < N; i++) if (Number.isFinite(h[i])) heap.push(h[i], i);
      while (heap.size) {
        const i = heap.pop(); const ki = heap.lastKey;
        if (ki > h[i] + 1e-9) continue;
        for (const [j, L, gm] of nodes[i].adj) {
          const cand = h[i] + gr * (gm || 1) * L;
          if (cand < h[j] - 1e-6 && !(fixed && fixed[j])) { h[j] = cand; heap.push(cand, j); }
        }
      }
    };
    const relaxUp = (lo) => { // max-minus: lo[j] >= lo[i] - grade * L
      const heap = new MinHeap();
      for (let i = 0; i < N; i++) if (lo[i] > -Infinity) heap.push(-lo[i], i);
      while (heap.size) {
        const i = heap.pop(); const ki = -heap.lastKey;
        if (ki < lo[i] - 1e-9) continue;
        for (const [j, L, gm] of nodes[i].adj) {
          const cand = lo[i] - grade * (gm || 1) * L;
          if (cand > lo[j] + 1e-6) { lo[j] = cand; heap.push(-cand, j); }
        }
      }
    };
    // a deck over the water joined to a higher layer's comes down from its height over land at the grade (no cliff
    // where the two layers' targets meet)
    const tg = Float64Array.from(nodes, (n) => n.land ?? -Infinity);
    relaxUp(tg);
    nodes.forEach((n, i) => { if (n.land !== undefined && !n.grounded && tg[i] > n.target) n.target = tg[i]; });
    // suspended bridges (deckHolds): hold the decks level between the anchorage and the far shore
    const hold = new Map();
    for (const rule of this.deckHolds) for (const [i, v] of this.holdDecks(B, nodes, rule)) hold.set(i, v);
    // reachability from the grounded ends alone: a held height never exceeds it (no cliff at a ramp foot)
    const ug = new Float64Array(N).fill(Infinity);
    nodes.forEach((n, i) => { if (n.grounded) ug[i] = n.g; });
    relaxDown(ug);
    const fixed = new Uint8Array(N), pin = new Float64Array(N);
    for (const [i, v] of hold) { if (nodes[i].grounded) continue; fixed[i] = 1; pin[i] = Math.min(v, ug[i]); }
    // upper envelope: targets, limited to `grade` from grounded ends / held decks
    const h = new Float64Array(N);
    nodes.forEach((n, i) => { h[i] = n.grounded ? n.g : fixed[i] ? pin[i] : n.target; });
    relaxDown(h, fixed);
    // lower envelope from grounded ends and held decks (grounded ends sit at different terrain heights,
    // and a held deck must ramp down at most `grade` instead of dropping off a cliff)
    const lo = new Float64Array(N).fill(-Infinity);
    nodes.forEach((n, i) => { if (n.grounded) lo[i] = n.g; else if (fixed[i]) lo[i] = pin[i]; });
    relaxUp(lo);
    for (let i = 0; i < N; i++) { if (lo[i] > h[i]) h[i] = lo[i]; if (fixed[i]) h[i] = pin[i]; }
    // ---- what passes under a deck lifts it (standard section 2): a deck's surface clears a street or ramp
    // (BRIDGE.clear.road), a service road (.service) or a railway track (.rail) by that clear height plus its own
    // depth. Deck nodes get that lower bound, propagated at the grade; samples within 30 m of the piece's own
    // grounded end (the ramp merging into that street; measured from the end of its ramp-foot zone, which is part
    // of the street; on flat ground a track there cannot be cleared either) and over the deck's own ground
    // continuation are exempt. A low building the map puts under a deck is cleared by BRIDGE.clear.roof. Footpaths do not lift a deck. A deck
    // on a lower layer is passed over like a street, at its solved height (a second pass, below).
    const clear = new Float64Array(N).fill(-Infinity);
    const mids = new Map();
    /** The freeway ways and ramps that pass under deck R's centre line, outside its ramp feet (not those only beside it). */
    const passing = (R) => {
      let m = mids.get(R); if (m) return m;
      mids.set(R, m = new Set());
      const P = R.dpts, a = R.gend[0] ? R.zone[0] + 30 : -1, b = R.gend[1] ? R.pp0.L - R.zone[1] - 30 : R.pp0.L + 1;
      for (let i = 0; i + 1 < P.length; i++) {
        const dx = P[i + 1][0] - P[i][0], dz = P[i + 1][1] - P[i][1], l = Math.hypot(dx, dz) || 1, n = Math.max(1, Math.ceil(l / 3));
        for (let k = 0; k <= n; k++) {
          const s = R.ds[i] + (l * k) / n; if (s < a || s > b) continue;
          streets.forEachNear(P[i][0] + (dx * k) / n, P[i][1] + (dz * k) / n, 0, (sg, t, lat) => { if (isFreeway(sg.road.src) && Math.abs(lat) <= sg.hw && !goesOn(R, sg, dx / l, dz / l)) m.add(sg.road); });
        }
      }
      return m;
    };
    /** The places deck R is asked what passes under it: fn(its segment, x, z, arc length, near a grounded end, ux, uz along it). */
    const places = (R, fn) => {
      // (an end on another deck's last metres beside a cutting, bridgeOver's reach past its edge, is as good as on the ground)
      const Lp = R.pp0.L, foot = (i) => !!this.cut && (at.get(i) || []).some((Q) => Q !== R && Q.pp0.L < CUT.over + 1 && (Q.gend[0] || Q.gend[1]));
      const exA = R.gend[0] ? R.zone[0] + 30 : foot(R.dn[0]) ? 27 : -1, exB = R.gend[1] ? Lp - R.zone[1] - 30 : foot(R.dn[R.dn.length - 1]) ? Lp - 27 : Lp + 1;
      for (let i = 0; i + 1 < R.dpts.length; i++) {
        const a = R.dpts[i], b = R.dpts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (L < 1e-6) continue;
        const n = Math.max(1, Math.ceil(L / 3 - 1e-6)); // (a whole 6 m between two crossing cuts is 2 at any origin)
        for (let k = 0; k <= n; k++) { const t = k / n, s = R.ds[i] + L * t; fn(i, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, s, s < exA || s > exB, (b[0] - a[0]) / L, (b[1] - a[1]) / L); }
      }
    };
    // both ends of the segment over the crossing get the full bound: the deck is level over what it crosses
    const bound = (R, i, need) => { if (need > clear[R.dn[i]]) clear[R.dn[i]] = need; if (need > clear[R.dn[i + 1]]) clear[R.dn[i + 1]] = need; };
    /** What passes under deck R: fn(its segment, x, z, [way, need, way, need, ...] of what a bridge can swap with, the need of what it cannot, ux, uz). */
    const under = (R, fn) => {
      const d = deckDepth(R), own = isFreeway(R.src), street = !/^(motorway|trunk)/.test(R.st.cls) && !R.st.link, on = [];
      let x = 0, z = 0, ex = false, ux = 0, uz = 0;
      // (a street's deck over a cutting is a street deck's depth, a trunk's too: the cutting is cut for it, CUT.depth)
      // near a grounded end only a freeway under a street's deck counts (a street never lands on a freeway; with
      // cuttings, any freeway or ramp passing under a street's deck, not ending there: it is lowered); a freeway's paving
      // stops at its way's end (the way going on from it is a segment of its own)
      const road = (sg, tt, lat) => {
        if (Math.abs(lat) > sg.hw) return;
        const low = this.cut && !own && canLower(sg.road.src);
        if (ex && !(((street && sg.road.st.cls === 'motorway') || (low && !sg.road.pts.some((p, i, P) => (i === 0 || i === P.length - 1) && Math.hypot(p[0] - x, p[1] - z) < 15))) && pastEnd(sg, x, z) <= 0.5)) return;
        if (!goesOn(R, sg, ux, uz)) on.push(sg.road.src, this.gh(x, z) + (sg.road.st.base === 'service' ? CL.service : CL.road) + (low ? DEPTH.other : d));
      }, track = (sg, t, lat) => { if (Math.abs(lat) <= sg.hw) on.push(sg.r, this.gh(x, z) + CL.rail + d); };
      places(R, (i, px, pz, s, near, vx, vz) => {
        x = px; z = pz; ex = near; ux = vx; uz = vz; if (on.length) on.length = 0;
        streets.forEachNear(x, z, 0, road);
        let need = -Infinity;
        if (!ex) {
          rails.forEachNear(x, z, 0, track);
          const roof = this.roofAt(x, z);
          if (roof > 0 && roof <= BRIDGE.lowRoof) { need = this.gh(x, z) + roof + CL.roof + d; R.hard = true; }
        }
        if (on.length || need > -Infinity) fn(i, x, z, on, need, ux, uz);
      });
    };
    // with cuttings: a freeway or a ramp that passes under a deck clears its two edges as well, where the land rises
    // across it (not in the probe pass, which decides what is a bridge at all)
    const edges = (R) => {
      const mid = passing(R); if (!mid.size) return;
      const d = isFreeway(R.src) ? deckDepth(R) : DEPTH.other;
      places(R, (i, x, z, s, ex, ux, uz) => {
        if (ex) return;
        const w = profileAt(R, s);
        for (const q of [w[0] - R.st.hw - w[1], w[0] + R.st.hw + w[2]]) {
          const px = x - uz * q, pz = z + ux * q;
          streets.forEachNear(px, pz, 0, (sg, t, lat) => { if (mid.has(sg.road) && Math.abs(lat) <= sg.hw) bound(R, i, this.gh(px, pz) + CL.road + d); });
        }
      });
    };
    // decide (standard 2.1b): a structure (pieces joined in the air) that cannot climb over a crossing within maxGrade
    // of its grounded ends anywhere: comp maps each piece to its structure's set of such ways (probe pass)
    const comp = new Map(), seen = new Set();
    for (const R0 of B) {
      if (seen.has(R0)) continue;
      const ways = { cant: new Set(), all: new Set() }, st = [R0];
      seen.add(R0);
      while (st.length) { const R = st.pop(); comp.set(R, ways); for (const i of R.dn) for (const Q of at.get(i) || []) if (!seen.has(Q)) { seen.add(Q); st.push(Q); } }
    }
    let reach = null;
    if (decide) {
      reach = new Float64Array(N).fill(Infinity);
      nodes.forEach((n, i) => { if (n.grounded) reach[i] = n.g; });
      relaxDown(reach, null, maxGrade);
    }
    // what passes under never changes while the heights are solved: read once (the probe's pass keeps its bounds for the one after it)
    let read = false;
    const lift = (probe) => {
      if (!this.rules) return; // not opted in: what passes under does not lift a deck over its mapped layer
      for (const R of B) {
        if (!read) {
          const c = comp.get(R), street = !isFreeway(R.src);
          under(R, (i, x, z, on, need, ux, uz) => {
            for (let k = 0; k < on.length; k += 2) {
              const w = on[k], v = on[k + 1];
              bound(R, i, v);
              if (!probe) continue;
              // a city with cuttings lowers the freeway under a street's deck instead (standard 2.1c)
              if (this.cut && street && canLower(w)) { this.cutReq.push({ w, x, z, ext: R.st.hw + 3, ux, uz, by: R.src }); continue; }
              c.all.add(w); if (v > need && v > Math.max(reach[R.dn[i]], reach[R.dn[i + 1]]) + 0.05) c.cant.add(w);
            }
            bound(R, i, need);
          });
        }
        if (!probe && this.cut) edges(R);
      }
      read = true;
      if (!probe) raised();
    };
    const raised = () => { // the decks up to their bounds; false when none had to rise
      let any = false;
      for (let i = 0; i < N; i++) if (clear[i] > h[i] + 0.05 && !fixed[i] && !nodes[i].grounded) { lo[i] = Math.max(lo[i], clear[i]); any = true; }
      if (any) {
        relaxUp(lo);
        for (let i = 0; i < N; i++) if (lo[i] > h[i] && !fixed[i]) h[i] = lo[i];
      }
      return any;
    };
    if (decide) {
      lift(true);
      // a street's structure that cannot climb over a freeway, a track or a service road goes on the ground, and the
      // freeways it crossed are raised (with their freeway ways up to BRIDGE.raiseReach beyond, so the climb starts out
      // there); then so does every street structure crossing a raised way. Over water, a lower deck or a low roof,
      // with a freeway in it, or over a street it cannot climb over (two streets: listed), a structure keeps its deck
      const wet = (r) => r.p.some((p) => this.isWater(p[0], p[1]));
      const tracks = new Set(this.railIn), street = (w) => !tracks.has(w) && !isFreeway(w) && w.c !== 'service';
      const flat = new Set(), raise = new Set(), S = [...new Set(comp.values())].map((c) => ({ ...c, P: B.filter((R) => comp.get(R) === c) }));
      const ok = (c) => !c.P.some((R) => R.wet || R.hard || isFreeway(R.src)) && ![...c.cant].some(street);
      // freeway ways that touch: a shared point (a gore aliases a ramp to its road), or a ramp's end beside another's
      // carriageway (a merge the map left unjoined)
      const adj = new Map(), link = (a, b) => { if (a === b) return; for (const [x, y] of [[a, b], [b, a]]) (adj.get(x) || adj.set(x, new Set()).get(x)).add(y); };
      const pt = new Map(), H = new SegmentHash(32), k = (p) => this.nodeKey(p);
      const F = roads.filter((R) => isFreeway(R.src) && !wet(R.src));
      for (const R of F) {
        for (const p of R.pts) { const l = pt.get(k(p)); if (l) { for (const q of l) link(q, R.src); l.push(R.src); } else pt.set(k(p), [R.src]); }
        for (let i = 0; i + 1 < R.pts.length; i++) H.add({ ax: R.pts[i][0], az: R.pts[i][1], bx: R.pts[i + 1][0], bz: R.pts[i + 1][1], hw: R.st.hw + 2, r: R.src });
      }
      for (const R of F) if (R.st.link) for (const p of [R.pts[0], R.pts[R.pts.length - 1]]) H.forEachNear(p[0], p[1], 0, (sg, t, lat) => { if (Math.abs(lat) <= sg.hw) link(R.src, sg.r); });
      const grow = (seeds, keep = new Set()) => { // the raised network: freeway ways within BRIDGE.raiseReach along it of a seed, and their ramps (not those in keep)
        const d = new Map(), heap = [...seeds].filter((r) => !wet(r) && !keep.has(r) && !r.down).map((r) => [0, r]);
        while (heap.length) {
          heap.sort((a, b) => b[0] - a[0]);
          const [dr, r] = heap.pop();
          if (d.has(r)) continue;
          d.set(r, dr); raise.add(r);
          const len = r.p.reduce((L, p, i) => L + (i ? Math.hypot(p[0] - r.p[i - 1][0], p[1] - r.p[i - 1][1]) : 0), 0);
          // a ramp of a raised way is raised with it (a ramp on the ground would pin the deck at its gore)
          for (const q of adj.get(r) || []) if (!d.has(q) && !keep.has(q) && !q.down && (dr + len <= BRIDGE.raiseReach || /_link$/.test(q.c))) heap.push([dr + len, q]);
        }
      };
      // a city with cuttings: the main line's own bridges ride their viaduct, raised with the freeway around them so
      // they come down at the grade, short of every way a street's deck crosses (that one goes down into the cutting)
      if (this.cut) grow(F.filter((R) => R.src.b && !R.st.link).map((R) => R.src), new Set(this.cutReq.map((q) => q.w)));
      for (let round = 0; round < 3; round++) {
        const seeds = [];
        for (const c of S) {
          if (c.flat || !ok(c) || !(round ? [...c.all].some((w) => raise.has(w)) : c.cant.size)) continue;
          c.flat = true;
          for (const R of c.P) flat.add(R.src);
          for (const w of c.all) if (isFreeway(w) && !raise.has(w)) seeds.push(w);
        }
        if (!seeds.length) break;
        grow(seeds);
      }
      // kept: street structures that cannot climb over a street (standard 2.1b lists them)
      const kept = new Set(S.filter((c) => !c.flat && [...c.cant].some(street)).flatMap((c) => c.P.map((R) => R.src)));
      this.swap = { flat, raise, kept };
    }
    lift();
    // why a structure may climb steeper than BRIDGE.maxGrade (standard 2.1b): R.why on each of its pieces
    for (const c of new Set(comp.values())) {
      const P = B.filter((R) => comp.get(R) === c), kept = this.swap && this.swap.kept;
      const why = P.some((R) => R.wet) ? 'water' : P.some((R) => R.hard) ? 'a lower deck or roof'
        : P.some((R) => /^(motorway|trunk)/.test(R.st.cls) || R.st.link) ? 'a freeway that cannot climb' : kept && P.some((R) => kept.has(R.src)) ? 'a street it cannot climb over' : '';
      for (const R of P) R.why = why;
    }
    // decks over decks: the lower deck's solved height, one pass per layer above the first (a raised freeway is 0.5)
    let over = null; // (every place of a deck with a lower one under it: the deck, its segment, the lower one's two nodes, the place between them)
    const stack = () => { // false when no deck had to rise
      if (!this.rules || !B.some((R) => (R.r.ly || 1) !== 1)) return false;
      if (!over) {
        over = [];
        const H = new SegmentHash(32), least = B.reduce((m, R) => Math.min(m, R.r.ly || 1), Infinity);
        for (const R of B) for (let i = 0; i + 1 < R.dpts.length; i++) H.add({ ax: R.dpts[i][0], az: R.dpts[i][1], bx: R.dpts[i + 1][0], bz: R.dpts[i + 1][1], hw: R.st.hw, ly: R.r.ly || 1, road: R, i });
        for (const R of B) {
          const ly = R.r.ly || 1;
          if (ly > least) places(R, (i, x, z, s, ex) => { if (!ex) H.forEachNear(x, z, 0, (sg, t, lat) => { if (Math.abs(lat) <= sg.hw && sg.ly < ly && !sg.road.dn.some((d) => R.dnSet.has(d))) over.push(R, i, sg.road.dn[sg.i], sg.road.dn[sg.i + 1], t); }); });
        }
      }
      for (let k = 0; k < over.length; k += 5) {
        const R = over[k], ha = h[over[k + 2]], need = ha + (h[over[k + 3]] - ha) * over[k + 4] + CL.road;
        if (need > -Infinity) { R.hard = true; bound(R, over[k + 1], need + deckDepth(R)); }
      }
      return raised();
    };
    for (let pass = 0; pass < 3 && stack(); pass++);
    // a deck between two things it passes over does not sag between them (standard 2.4): along each chain of pieces
    // joined end to end (at a node no third piece touches) it comes down from each high point at no more than the
    // grade, so it touches down between them only where the gap is long enough, and stays level where it cannot;
    // grounded and held nodes break a chain
    // a chain end that touches nothing else and is not on the ground (where the map's box cuts the way) keeps the
    // chain's height to the edge instead of diving to the ground
    const bx = this.bounds, cut = (p) => bx && Math.min(p[0] - bx.minX, bx.maxX - p[0], p[1] - bx.minZ, bx.maxZ - p[1]) < 3;
    const free = chains.map((d) => [d[0], d[d.length - 1]].filter((i) => touch.get(i) === 1 && !nodes[i].grounded && !fixed[i] && cut(nodes[i].p)));
    const between = chains.map((d) => Float64Array.from({ length: Math.max(0, d.length - 1) }, (_, k) => { const a = nodes[d[k]].p, b = nodes[d[k + 1]].p; return Math.hypot(b[0] - a[0], b[1] - a[1]); })); // (m from each node of a chain to the next)
    const most = chains.reduce((m, d) => Math.max(m, d.length), 0), L = new Float64Array(most), Rr = new Float64Array(most);
    const fill = () => { // a chain raised where it shares nodes with another (a ramp's gore on the main road) moves the other: again
      if (!this.rules) return false; // not opted in: no sag rule, a deck keeps its own heights
      chains.forEach((d, c) => { if (free[c].length) { const top = Math.max(...d.map((i) => h[i])); for (const i of free[c]) h[i] = top; } });
      for (let pass = 0, moved = true; pass < 4 && moved; pass++) {
        moved = false;
        for (let c = 0; c < chains.length; c++) {
          const d = chains[c], len = between[c], n = d.length, hard = (k) => nodes[d[k]].grounded || fixed[d[k]];
          for (let k = 0; k < n; k++) L[k] = k && !hard(k) ? Math.max(h[d[k]], L[k - 1] - grade * len[k - 1]) : h[d[k]];
          for (let k = n - 1; k >= 0; k--) Rr[k] = k < n - 1 && !hard(k) ? Math.max(h[d[k]], Rr[k + 1] - grade * len[k]) : h[d[k]];
          for (let k = 0; k < n; k++) if (!hard(k) && Math.min(L[k], Rr[k]) > h[d[k]] + 1e-6) { h[d[k]] = Math.min(L[k], Rr[k]); moved = true; }
          // where it cannot touch down it stays level: each run in the air rises to the lower of its highest points
          const up = (k) => !hard(k) && h[d[k]] - nodes[d[k]].g > 0.25;
          for (let a = 0; a < n; a++) {
            if (!up(a)) continue;
            let b = a; while (b + 1 < n && up(b + 1)) b++;
            for (let k = a, m = -Infinity; k <= b; k++) L[k] = m = Math.max(m, h[d[k]]);
            for (let k = b, m = -Infinity; k >= a; k--) Rr[k] = m = Math.max(m, h[d[k]]);
            for (let k = a; k <= b; k++) { const v = Math.min(L[k], Rr[k]); if (Math.abs(v - h[d[k]]) > 1e-6) { h[d[k]] = v; moved = true; } }
            a = b;
          }
        }
      }
    };
    // filled before the grounded ends are pinned, what the fill raised is a clearance bound: a ramp leaving a deck held level climbs to it
    // (not up to its old height and then a cliff), and the climb's grade (below) counts it
    const h0 = h.slice();
    fill();
    for (let pass = 0; pass < 3 && stack(); pass++) fill(); // a lower deck the fill held up lifts the deck over it
    const h1 = h.slice(), c1 = clear.slice(); // (as the fill leaves them)
    // the two decks of one freeway side by side lie level (INTERSTATE.twin): each rises to the other where something
    // passes under only one of them, as far as its own feet can climb to at the grade
    const twin = dry || !this.cut ? [] : this.twinNodes(B), top = new Float64Array(twin.length && N);
    const reaches = () => { top.fill(Infinity); nodes.forEach((n, i) => { if (n.grounded) top[i] = n.g; else if (fixed[i]) top[i] = pin[i]; }); relaxDown(top); };
    if (twin.length) reaches();
    const level = () => {
      lo.fill(-Infinity);
      let any = false;
      for (const [i, a, b, t] of twin) {
        const v = Math.min(h[a] + (h[b] - h[a]) * t, top[i]);
        if (v > h[i] + 0.02 && !fixed[i] && !nodes[i].grounded) { lo[i] = Math.max(lo[i], v); any = true; }
      }
      if (any) { relaxUp(lo); for (let i = 0; i < N; i++) if (lo[i] > h[i] && !fixed[i] && !nodes[i].grounded) h[i] = lo[i]; }
      return any;
    };
    for (let pass = 0; pass < 6 && level(); pass++) { fill(); if (stack()) fill(); }
    const need = clear.slice(); // (what passes under; the fill's holds below are not: a vertical curve may round them)
    for (let i = 0; i < N; i++) if (h[i] > h0[i] + 0.05 && h[i] > clear[i]) clear[i] = h[i];
    // ---- grounded ends must meet the ground. The grade limit alone leaves a ramp foot in the air (or buried)
    // when a piece's other end is too far up / down for 6 % over its length (Harrison Street over the freeway cut
    // climbs 10 %: the deck started 2 m above the street, a cliff cars fell off). Such a piece gets the grade it
    // needs over its climb (the part between its grounded runs: foot + ramp-foot zone), its grounded runs are
    // pinned to the ground, and the envelopes are solved again.
    let repin = false;
    const climbs = []; // [piece, shoulder, first, last node of the climb]
    const setMul = (a, b, mul) => {
      for (const e of nodes[a].adj) if (e[0] === b) e[2] = Math.max(e[2] || 1, mul);
      for (const e of nodes[b].adj) if (e[0] === a) e[2] = Math.max(e[2] || 1, mul);
    };
    for (const R of B) {
      const n = R.dn.length, s = R.ds;
      let a = 0; while (a < n && nodes[R.dn[a]].grounded) a++;           // nodes 0 .. a-1: grounded run at the start
      let b = n - 1; while (b >= 0 && nodes[R.dn[b]].grounded) b--;     // nodes b+1 .. n-1: grounded run at the end
      const whole = a > b;                                               // no climb: the piece lies on the ground
      const sa = Math.max(0, a - 1), sb = Math.min(n - 1, b + 1);       // shoulders: the climb runs between them
      for (let e = 0; e < 2; e++) {
        const run = e === 0 ? [0, a - 1] : [b + 1, n - 1];
        if (run[0] > run[1]) continue;
        let off = 0, need = 0, sh = 0, top = 0;
        for (let i = run[0]; i <= run[1]; i++) if (!fixed[R.dn[i]]) off = Math.max(off, Math.abs(h[R.dn[i]] - nodes[R.dn[i]].g));
        if (!whole) {
          // the grade the climb needs from this shoulder: to the far shoulder's height, and to every clearance
          // bound along the climb (a bound the grade cannot reach from the pinned shoulder would be a cliff, also
          // where the end itself sits on the ground: a ramp leaving a deck held up by what passes under it). Only
          // the climb up to the bound that needs it gets that grade (not the deck another piece shares beyond it)
          sh = e === 0 ? sa : sb; top = e === 0 ? sb : sa;
          const gsh = nodes[R.dn[sh]].g;
          need = Math.abs(h[R.dn[top]] - gsh) / Math.max(1, s[sb] - s[sa]);
          for (let j = sa + 1; j < sb; j++) {
            const c = clear[R.dn[j]], v = (c - gsh) / Math.max(1, Math.abs(s[j] - s[sh]));
            if (v > need) { need = v; top = j; }
          }
        }
        if (off < 0.25 && need <= grade * 1.01) continue;
        if (need > grade) for (let i = Math.min(sh, top) + 1; i <= Math.max(sh, top); i++) setMul(R.dn[i - 1], R.dn[i], (need / grade) * 1.02);
        if (!whole) climbs.push([R, sh, sa, sb]);
        for (let i = run[0]; i <= run[1]; i++) { const ni = R.dn[i]; if (!fixed[ni]) { fixed[ni] = 1; pin[ni] = nodes[ni].g; } }
        repin = true;
      }
    }
    // a climb that meets a deck another piece holds higher than its grade reaches gets the grade that deck needs: again
    for (let pass = 0, more = repin; pass < 3 && more; pass++) {
      nodes.forEach((n, i) => { h[i] = fixed[i] ? pin[i] : n.grounded ? n.g : n.target; });
      relaxDown(h, fixed);
      lo.fill(-Infinity);
      nodes.forEach((n, i) => { if (n.grounded) lo[i] = n.g; else if (fixed[i]) lo[i] = pin[i]; if (clear[i] > lo[i] && !fixed[i] && !n.grounded) lo[i] = clear[i]; });
      relaxUp(lo);
      for (let i = 0; i < N; i++) { if (lo[i] > h[i]) h[i] = lo[i]; if (fixed[i]) h[i] = pin[i]; }
      fill();
      more = false;
      for (const [R, sh, a, b] of climbs) {
        const s = R.ds, gsh = h[R.dn[sh]];
        let need = 0, top = sh;
        for (let j = a; j <= b; j++) { const v = (h[R.dn[j]] - gsh) / Math.max(1, Math.abs(s[j] - s[sh])); if (v > need) { need = v; top = j; } }
        let mul = Infinity;
        for (let i = Math.min(sh, top) + 1; i <= Math.max(sh, top); i++) for (const e of nodes[R.dn[i]].adj) if (e[0] === R.dn[i - 1]) mul = Math.min(mul, e[2] || 1);
        if (need > grade * mul * 1.01) { for (let i = Math.min(sh, top) + 1; i <= Math.max(sh, top); i++) setMul(R.dn[i - 1], R.dn[i], (need / grade) * 1.02); more = true; }
      }
    }
    if (!repin) fill();
    else if (twin.length) { // (pinned to their feet and climbing steeper, the two are level no longer: again)
      const was = h.slice();
      reaches();
      for (let pass = 0; pass < 6 && level(); pass++) fill();
      for (let i = 0; i < N; i++) if (h[i] > was[i] + 0.02 && h[i] > clear[i]) clear[i] = h[i];
    }
    if (twin.length) this.twins = twin.map(([i, , , , , R]) => ({ R, x: nodes[i].p[0], z: nodes[i].p[1], g: nodes[i].g, top: top[i] })); // (how high each may climb: test/world-bridges.mjs)
    // dry run (prepare): the pieces that lie on the ground along their whole length, built as ordinary roads
    // (on hills also one over a dip too shallow for a bridge, with nothing passing under it)
    const near = (R) => (this.hilly && R.dn.every((i) => need[i] === -Infinity) ? 1.5 : 0.25);
    if (dry) return new Set(B.filter((R) => !R.wet && R.dn.every((i) => h[i] - nodes[i].g < near(R))).map((R) => R.src));
    // the pieces that go on from each other at a node (R.join[end]: the other's end there): the two ends at a joint that
    // turns under 45 degrees, or at a fork the two that run on most nearly straight, its trunk. Their ends are mitred to
    // each other (R.dpp), not square to their own pieces (a bend's wedge was drawn twice inside, a step, and not at all
    // outside), and the trunk is rounded as one (easeChains). A sharper turn keeps square ends: a mitre there twisted
    // the outer wedge on a grade and left the wider piece's end beside the narrower one open (Chicago's Taylor Street)
    const ends = new Map();
    for (const R of B) {
      R.join = [null, null]; R.lean = [null, null]; R.fmit = [];
      R.end = [0, 1].map((e) => {
        const k = e ? R.dn.length - 1 : 0, p = R.dpts[k], q = R.dpts[e ? k - 1 : 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
        const E = { R, e, p, dx: (q[0] - p[0]) / l, dz: (q[1] - p[1]) / l }; // (dx, dz: from the node into the piece)
        const L = ends.get(R.dn[k]); if (L) L.push(E); else ends.set(R.dn[k], [E]);
        return E;
      });
    }
    for (const [i, L] of ends) {
      let best = null;
      for (const a of L) for (const b of L) {
        const v = a.dx * b.dx + a.dz * b.dz + (a.R.st.link ? 1 : 0) + (b.R.st.link ? 1 : 0); // (a ramp is the branch where the road goes on)
        if (a.R !== b.R && Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1]) < 0.05 && a.dx * b.dx + a.dz * b.dz < (touch.get(i) === 2 ? -0.7 : -0.8) && !(best && best.v <= v)) best = { a, b, v };
      }
      if (!best) continue;
      best.a.R.join[best.a.e] = best.b; best.b.R.join[best.b.e] = best.a;
      // a branch leaving along the trunk starts on the trunk's mitre: the direction it would come from were the trunk
      // its mirror (prep's a0 / a1), so the three ends share one edge line at their one height
      let ux = best.a.dx - best.b.dx, uz = best.a.dz - best.b.dz;
      const ul = Math.hypot(ux, uz); ux /= ul; uz /= ul;
      for (const E of L) {
        if (E === best.a || E === best.b || Math.hypot(E.p[0] - best.a.p[0], E.p[1] - best.a.p[1]) >= 0.05) continue;
        const tx = E.e ? -E.dx : E.dx, tz = E.e ? -E.dz : E.dz, c = ux * tx + uz * tz; // (t: the branch's way at the node)
        if (Math.abs(c) > 0.7) E.R.lean[E.e] = [2 * c * ux - tx, 2 * c * uz - tz];
      }
    }
    const ease = this.rules ? this.easeChains(chains, nodes, h, fixed, need.map((v, i) => (v > -Infinity ? v : h1[i] > h0[i] + 0.05 && h1[i] > c1[i] ? h1[i] - 0.2 : -Infinity)), B, new Set(twin.map(([i]) => i))) : new Map();
    for (const R of B) {
      R.hs = R.dn.map((i) => h[i]);
      R.hg = R.dn.map((i) => nodes[i].g);
      R.foot = []; // where it is on the ground: [[s0, s1], ...]
      if (this.hilly) {
        R.dn.forEach((i, k) => { if (!nodes[i].grounded) return; if (k && R.dzone[k] && R.dzone[k - 1] && R.foot.length) R.foot[R.foot.length - 1][1] = R.ds[k]; else R.foot.push([R.ds[k], R.ds[k]]); });
        R.foot.push(...this.gradeSpans(R));
      }
      if (ease.size) { // the eased curves' vertices between the nodes
        const P = [R.dpts[0]], F = [R.dflags[0]], S = [R.ds[0]], Z = [R.dzone[0]], H = [R.hs[0]], G = [R.hg[0]];
        for (let k = 0; k + 1 < R.dn.length; k++) {
          const a = R.dpts[k], b = R.dpts[k + 1];
          for (const [t, y] of ease.get(pairKey(R.dn[k], R.dn[k + 1])) || []) {
            P.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); F.push(0); S.push(R.ds[k] + (R.ds[k + 1] - R.ds[k]) * t);
            Z.push(R.dzone[k] && R.dzone[k + 1]); H.push(y); G.push(R.hg[k] + (R.hg[k + 1] - R.hg[k]) * t);
          }
          P.push(b); F.push(R.dflags[k + 1]); S.push(R.ds[k + 1]); Z.push(R.dzone[k + 1]); H.push(R.hs[k + 1]); G.push(R.hg[k + 1]);
        }
        Object.assign(R, { dpts: P, dflags: F, ds: S, dzone: Z, hs: H, hg: G });
      }
      R.mit = R.fmit.length ? R.ds.map((v) => { const f = R.fmit.find(([fs]) => Math.abs(fs - v) < 1e-3); return f ? f[1] : null; }) : null;
    }
    const lay = (R) => {
      const [J0, J1] = R.join, w = R.st.hw + (R.prof ? Math.max(...[profileAt(R, 0, 1), profileAt(R, R.ds[R.ds.length - 1], -1)].map(([f, eL, eR]) => Math.max(0, eL, eR) + Math.abs(f))) : 0);
      // Spread the skew over a longer run on each side of a short forced span.
      const skew = R.src.keepDeck || R.join.some((j) => j?.R.src.keepDeck);
      return prep(R.dpts, J0 ? [-J0.dx, -J0.dz] : R.lean[0], J1 ? [J1.dx, J1.dz] : R.lean[1], skew ? w * 3 : w, R.mit);
    };
    if (this.hilly) { this.embank(B); this.conform(B, lay); }
    for (const R of B) {
      const pp = this.hilly ? R.dpp : (R.dpp = lay(R));
      R.dints = [];
      R.dflags.forEach((f, i) => { if (f) { const it = R.ints.find((q) => q.i !== undefined && R.pts[q.i] === R.dpts[i]); if (it) R.dints.push({ s: pp.s[i], r: it.r }); } });
      this.deckSegs(R, (g) => this.deckHash.add(g));
    }
    this.bridgeCount = B.length;
  }

  /**
   * The nodes of a freeway's decks with the opposite carriageway's deck beside them: [node, the two nodes of the twin's
   * piece, the place between them, m between their edges, its piece]. INTERSTATE.twin: one name, both one way and against each other, `gap` m apart
   * between their edges, side by side for `run` m.
   */
  twinNodes(B) {
    const { gap, run } = INTERSTATE.twin, M = B.filter((R) => R.r.o && !R.st.link && /^(motorway|trunk)$/.test(R.st.cls)), H = new SegmentHash(32), at = new Map(), out = [];
    for (const R of M) for (let i = 0; i + 1 < R.dpts.length; i++) H.add({ ax: R.dpts[i][0], az: R.dpts[i][1], bx: R.dpts[i + 1][0], bz: R.dpts[i + 1][1], hw: R.st.hw, ext: 4, road: R, i }); // (ext: past the outside of a bend no segment lies square to the node)
    for (const R of M) R.dpts.forEach((p, k) => {
      const a = R.dpts[Math.max(0, k - 1)], b = R.dpts[Math.min(R.dpts.length - 1, k + 1)], dx = b[0] - a[0], dz = b[1] - a[1];
      let best = null;
      H.forEachNear(p[0], p[1], gap[1] + R.st.hw + 20, (sg, t, lat) => {
        const ex = sg.bx - sg.ax, ez = sg.bz - sg.az, x = sg.ax + ex * t, z = sg.az + ez * t, g = Math.abs(lat) - sg.hw - R.st.hw;
        if (sg.road.r.n !== R.r.n || g < gap[0] || g > gap[1] || dx * ex + dz * ez > -0.9 * Math.hypot(dx, dz) * Math.hypot(ex, ez)) return;
        if (Math.hypot(x - p[0], z - p[1]) < Math.abs(lat) + 1 && !(best && best[4] <= g)) best = [R.dn[k], sg.road.dn[sg.i], sg.road.dn[sg.i + 1], t, g, R];
      });
      if (best) at.set(best[0], best);
    });
    const seen = new Set(), next = new Map(); // (the run: along the pieces, on through the ways that join them)
    for (const R of M) for (let k = 1; k < R.dn.length; k++) for (const [i, j] of [[R.dn[k - 1], R.dn[k]], [R.dn[k], R.dn[k - 1]]]) if (at.has(i) && at.has(j)) (next.get(i) || next.set(i, []).get(i)).push([j, R.ds[k] - R.ds[k - 1]]);
    for (const i0 of at.keys()) {
      if (seen.has(i0)) continue;
      const Q = [i0]; let L = 0; seen.add(i0);
      for (let q = 0; q < Q.length; q++) for (const [j, l] of next.get(Q[q]) || []) { L += l / 2; if (!seen.has(j)) { seen.add(j); Q.push(j); } }
      if (L >= run) for (const i of Q) out.push(at.get(i));
    }
    return out;
  }

  /**
   * Vertical curves (standard 2.4) along each chain of deck pieces (solveBridges; a fork's trunk, R.join, is one chain),
   * the longest first (a single piece only for its foot); a branch from a deck already rounded takes that deck's height
   * and cross-sections (R.fmit) as far as their pavings overlap. The solved heights (a grounded node on its street)
   * sampled every BRIDGE.ease.step m along the deck drawn and eased (DeckProfile.js) with the chain's ends, its held
   * nodes, a node on the ground where a street
   * meets it and a node an earlier chain has eased pinned (level ground goes on past an end on the ground; a node on the
   * ground where no street meets it, a deck landing between two bridges, is rounded over), never lower than `low`
   * (what passes under it; a hold that keeps a deck from sagging between two crossings 0.2 m below it, inside the sag
   * rule) or the ground there; over 5 m no steeper than the solve's steepest grade allows (BRIDGE.maxGrade,
   * BRIDGE.hardGrade where the solve already climbs past that, a ramp's CUT.rampGrade) and nowhere more than 0.3 m
   * higher, else only part of the way (the solved and the eased heights blended, along the whole chain or only where it
   * is too steep or high: whichever leaves the smaller change of grade over a car length). A deck beside its twin (side:
   * twinNodes) is rounded from the same heights as the twin. The free nodes get their
   * eased height in h; returns Map(pairKey(i, j) -> [[t, height]]): the vertices to add between consecutive nodes i and j
   * (the curve to within 3 mm).
   */
  easeChains(chains, nodes, h, fixed, low, B, side = new Set()) {
    // A kept deck and its ramps share a short easing interval. The fitted
    // road height must survive a headless build that omits the girders.
    const shortBlend = this.viaduct || B.some(r => r.src.keepDeck);
    const { step } = BRIDGE.ease, out = new Map(), done = new Map(), links = new Set(), seg = new Map(), laid = new SegmentHash(16); // done: node -> the chain that rounded it
    // seg: the piece between two nodes and their places in it (the length between them along the deck drawn: a merge's
    // lane frame puts a node's own point metres off it)
    // (a merging ramp shares its road's last nodes: there the road's own piece counts)
    for (const R of [...B].sort((a, b) => b.st.link - a.st.link)) R.dn.forEach((i, k) => { if (R.st.link) links.add(i); if (k) seg.set(pairKey(R.dn[k - 1], i), [R, k - 1, k]).set(pairKey(i, R.dn[k - 1]), [R, k, k - 1]); });
    const along = (j, i, t) => { // the deck drawn a share t of the way from node j to node i: [x, z, its paved half width, the length from j to i, the piece, the place on it]
      const [R, a, b] = seg.get(pairKey(j, i)), p = R.dpts[a], q = R.dpts[b], [f, eL, eR] = R.prof ? profileAt(R, R.ds[a] + (R.ds[b] - R.ds[a]) * t) : [0, 0, 0];
      const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1;
      return [p[0] + dx * t, p[1] + dz * t, R.st.hw + Math.max(0, eL, eR) + Math.abs(f), Math.abs(R.ds[b] - R.ds[a]), R, R.ds[a] + (R.ds[b] - R.ds[a]) * t];
    };
    // a fork's trunk (solveBridges, R.join) is one chain
    const D = chains.map((d) => d.slice()), endOf = (d, e) => {
      const g = seg.get(e ? pairKey(d[d.length - 1], d[d.length - 2]) : pairKey(d[0], d[1]));
      return g && (g[1] === 0 ? g[0].end[0] : g[1] === g[0].dn.length - 1 ? g[0].end[1] : null);
    };
    for (let more = true; more;) {
      more = false;
      const at = new Map(); // a piece's end -> [its chain, the chain's end]
      D.forEach((d, c) => { if (d.length > 1) for (const e of [0, 1]) { const E = endOf(d, e); if (E) at.set(E, [c, e]); } });
      for (const [E, [c, e]] of at) {
        const o = E.R.join[E.e] && at.get(E.R.join[E.e]);
        if (!o || o[0] === c) continue;
        if (this.hilly) { // (a branch that runs back beside the trunk: a chain of its own, as in solveBridges)
          const on = new Set(D[c]); if (D[o[0]].filter((i) => on.has(i)).length > 1) continue; }
        D[c] = (e ? D[c] : D[c].reverse()).concat((o[1] ? D[o[0]].reverse() : D[o[0]]).slice(1)); D[o[0]] = [];
        more = true; break;
      }
    }
    nodes.forEach((nd, i) => { if (nd.grounded) h[i] = nd.g; }); // a grounded node (a foot, a ramp-foot zone) lies on its street (the solve leaves it up to 0.25 m off)
    const steep = (s, H) => { // the steepest grade over 5 m
      let w = 0;
      for (let i = 0, j = 0; i < s.length; i++) { while (j < s.length - 1 && s[j] - s[i] < 5) j++; if (s[j] - s[i] >= 4) w = Math.max(w, Math.abs(H[j] - H[i]) / (s[j] - s[i])); }
      return w;
    };
    // the ground a deck may not dip under; on hills by SAG over a cutting (there it is only a height the land once had, and
    // the freeway's floor keeps its clear height under it)
    const land = nodes.map((nd) => (this.hilly && !nd.grounded && this.surface?.cut?.inside(nd.p[0], nd.p[1]) && nd.g - this.surface.cut.floorAt(nd.p[0], nd.p[1]) > 2 ? nd.g - SAG : nd.g));
    // the height e samples past a chain's end i on the ground (j: the node before): level there on flat ground, on hills
    // the street's, which runs on at its own grade
    const past = (i, j, e) => {
      if (!this.hilly || !nodes[i].grounded) return h[i];
      const a = along(i, j, 0), b = along(i, j, Math.min(1, 2 / (a[3] || 1))), l = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, x = a[0] + ((a[0] - b[0]) / l) * e * step, z = a[1] + ((a[1] - b[1]) / l) * e * step;
      return this.isWater(x, z) ? h[i] : h[i] + clamp(this.top(x, z) - this.top(a[0], a[1]), -BRIDGE.hardGrade * e * step, BRIDGE.hardGrade * e * step);
    };
    // on hills: a node a few metres from another deck's foot stays as solved (raised, that deck would jump up to it)
    const byFoot = (d, i) => this.hilly && nodes[i].adj.length > 2 && nodes[i].adj.some(([j, L]) => nodes[j].grounded && L < 10 && !d.includes(j));
    // (and by as much over a crossing, to round its crest: real approaches climb 7 % to it; not over the lowered freeway,
    // whose floor is dug to that height)
    const sag = nodes.map((nd) => (this.hilly && ![[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6]].some(([x, z]) => this.surface?.cut?.inside(nd.p[0] + x, nd.p[1] + z)) ? SAG : 0));
    const low0 = (i) => nodes[i].grounded || h[i] < nodes[i].g + 0.01; // on the ground
    const beside = new SegmentHash(32); // the solved heights and bounds of the decks beside a twin (side)
    if (side.size) for (const R of B) if (!R.st.link) for (let k = 1; k < R.dn.length; k++) {
      const [i, j] = [R.dn[k - 1], R.dn[k]], [p, q] = [R.dpts[k - 1], R.dpts[k]];
      if (side.has(i) || side.has(j)) beside.add({ ax: p[0], az: p[1], bx: q[0], bz: q[1], hw: R.st.hw, ext: 4, ha: h[i], hb: h[j], la: low[i] - sag[i], lb: low[j] - sag[j], R });
    }
    for (const d of D.filter((d) => d.length).sort((a, b) => b.length - a.length)) { // longest first: a main line before what joins or runs beside it
      const n = d.length;
      if (n < 3 && !(n === 2 && (low0(d[0]) || low0(d[1])))) continue; // (one piece: only its foot to round)
      const s = [], P = [], pin = [], lb = [], node = [], O = [];
      const put = (x, v, p, b, o = null) => { s.push(x); P.push(v); pin.push(p); lb.push(Math.min(b, v)); O.push(o); };
      if (low0(d[0])) for (let e = 2; e >= 1; e--) put(-e * step, past(d[0], d[1], e), 1, -Infinity);
      let at = 0;
      for (let k = 0; k < n; k++) {
        // (on the ground inside a chain where no street meets it, a deck that lands between two bridges: rounded over)
        const i = d[k], nd = nodes[i], hard = k === 0 || k === n - 1 || (low0(i) && (nd.zone || nd.street)) || (fixed[i] && !nd.grounded) || done.has(i) || byFoot(d, i) ? 1 : 0;
        if (k) {
          const j = d[k - 1], L = along(j, i, 0)[3], m = Math.max(1, Math.round(L / step));
          if (L < 0.05) { node.push(s.length - 1); pin[s.length - 1] |= hard; continue; } // (a node on the last one: one sample)
          const both = low[j] > -Infinity && low[i] > -Infinity;
          for (let q = 1; q < m; q++) { const t = q / m; put(at + L * t, h[j] + (h[i] - h[j]) * t, 0, Math.max(land[j] + (land[i] - land[j]) * t, both ? low[j] - sag[j] + (low[i] - sag[i] - low[j] + sag[j]) * t : -Infinity), along(j, i, t)); }
          at += L;
        }
        node.push(s.length);
        put(at, h[i], hard, Math.max(land[i], low[i] - sag[i]), k ? along(d[k - 1], i, 1) : along(i, d[1], 0));
      }
      if (low0(d[n - 1])) for (let e = 1; e <= 2; e++) put(at + e * step, past(d[n - 1], d[n - 2], e), 1, -Infinity);
      // (on hills a deck may have to rise over a crossing a few metres from its foot: straight up to it there, else the
      // curve ran along the ground up to the crossing and stepped up 0.2 m)
      if (this.hilly) for (let k = 0; k + 1 < n; k++) if (s[node[k + 1]] - s[node[k]] < 12 && [[k, k + 1], [k + 1, k]].some(([a, b]) => low0(d[a]) && low[d[b]] > P[node[b]] - 0.05)) for (let q = node[k]; q <= node[k + 1]; q++) lb[q] = P[q];
      // beside its twin (solveBridges): the higher of the two solved profiles at every sample, and what the other deck
      // clears, so both are rounded over one crest (heights passed on from node to node cut its corners: a sharper one),
      // come to at 1.5 % from where the two are not level
      const two = d.some((i) => side.has(i));
      if (two) {
        const to = new Float64Array(s.length), lo = to.map(() => -Infinity);
        for (let q = 0; q < s.length; q++) if (O[q] && !pin[q]) {
          const [x, z, w, , R] = O[q], a = O[q + 1] || O[q - 1], u = O[q + 1] ? 1 : -1, dx = (a?.[0] - x) * u, dz = (a?.[1] - z) * u;
          let e = Infinity;
          beside.forEachNear(x, z, INTERSTATE.twin.gap[1] + w, (g, t, lat) => {
            const gx = g.bx - g.ax, gz = g.bz - g.az, v = g.ha + (g.hb - g.ha) * t - P[q];
            if (g.R === R || g.R.r.n !== R.r.n || Math.abs(lat) >= e || Math.abs(lat) < w || !(Math.abs(v) < 0.5) || !(Math.abs(dx * gx + dz * gz) > 0.9 * Math.hypot(dx, dz) * Math.hypot(gx, gz))) return;
            e = Math.abs(lat); to[q] = Math.max(0, v); lo[q] = g.la > -Infinity && g.lb > -Infinity ? g.la + (g.lb - g.la) * t : -1e9; // (-1e9: beside it, and it clears nothing there)
          });
        }
        for (let q = 1; q < to.length; q++) to[q] = Math.min(to[q], to[q - 1] + 0.015 * (s[q] - s[q - 1]));
        for (let q = to.length - 2; q >= 0; q--) to[q] = Math.min(to[q], to[q + 1] + 0.015 * (s[q + 1] - s[q]));
        for (let q = 0; q < to.length; q++) { P[q] += to[q]; if (lo[q] > -Infinity) lb[q] = Math.max(lb[q], Math.min(lo[q] - 0.15, P[q]), P[q] - 0.25); } // (0.15: it clears nothing there itself; 0.25: nor does either sag between two crossings)
      }
      // The through deck can share a node with an exit. The ramp limit belongs to
      // the branch, otherwise the crossing fixes the whole through chain at its uneased grades.
      const through = O.some((a) => a?.[4].src.keepDeck), ramp = d.some((i) => links.has(i));
      // Longer approaches can start rounding the grade sooner. Short city
      // spans retain their original profile, as do all unannotated decks.
      let len = shortBlend && (through || ramp) ? 8 : BRIDGE.ease.len;
      if (this.hilly && O.some((a) => a && isFreeway(a[4].src) && !a[4].st.link)) len = Math.max(len, CUT.curve); // (a viaduct comes down to a hill and climbs again: 12 % of grade to round)
      for (const segment of O) if (segment?.[4].src.ease > len) len = Math.min(30,segment[4].src.ease);
      const g0 = steep(s, P), steepApproach = (through && g0 > 0.09) || g0 > BRIDGE.maxGrade + 0.002;
      const cap = Math.max(g0, Math.min(steepApproach ? BRIDGE.hardGrade : BRIDGE.maxGrade, !through && ramp ? CUT.rampGrade : 1));
      // a branch from a deck already rounded (an end on it) follows that deck's surface as far as their pavings overlap,
      // up to a held node: one surface where they share the road, the branch's own grade from where they part (pin 2: a
      // node there moves). There its cross-sections are the deck's (R.fmit: prep draws them square to the deck), each at
      // the deck's height at its station: one height across both pavings
      for (const e of [0, 1]) {
        const by = done.get(e ? d[n - 1] : d[0]), feet = node.filter((q, k) => nodes[d[k]].grounded).map((q) => s[q]);
        if (!by) continue;
        const dir = e ? -1 : 1;
        let off = -1; // the last sample on that deck
        for (let q = node[e ? n - 1 : 0] + (e ? -1 : 1); O[q] && pin[q] !== 1 && feet.every((f) => Math.abs(f - s[q]) > 2 * len); q += e ? -1 : 1) {
          const [x, z, w, , R, at] = O[q];
          let y = NaN, N = null;
          laid.forEachNear(x, z, w, (g, t) => { // (its paving within w of the deck's, t: the station square to it)
            const v = g.ha + (g.hb - g.ha) * t;
            if (g.c === by && Math.abs(v - P[q]) < 2 && !(Math.abs(y - P[q]) <= Math.abs(v - P[q]))) { y = v; N = [g.az - g.bz, g.bx - g.ax].map((c) => c / Math.hypot(g.bx - g.ax, g.bz - g.az)); }
          });
          if (y !== y) break;
          P[q] = y; pin[q] = 2; lb[q] = Math.min(lb[q], y); R.fmit.push([at, N]);
          off = q;
        }
        // on a slope the crossing deck is level across where the branch was solved to be well on its way down (or up): it
        // starts from the crossing's edge instead, at a grade it can hold, not with a step
        if (off >= 0 && O[off + dir] && Math.abs(P[off + dir] - P[off]) > (this.hilly ? 0.01 : 0.4)) for (let q = off + dir; O[q] && pin[q] !== 1; q += dir) {
          const d = 0.075 * Math.abs(s[q] - s[off]), v = Math.min(P[off] + d, Math.max(P[off] - d, P[q]));
          if (v === P[q]) break;
          P[q] = Math.max(v, lb[q]);
        }
      }
      // too steep (over 5 m) or more than 0.3 m higher (1 m on hills, whose sags are deeper): part of the way, the whole chain's curve blended with its solved
      // heights to within both; or that only where it is, the rest eased in full again: whichever leaves the smaller
      // change of grade over a car length
      const E = easeProfile(s, P, pin, lb, len, this.hilly || two), g1 = steep(s, E), up = Math.max(...E.map((v, q) => v - P[q]));
      const rise = this.hilly ? 1 : 0.3, f = Math.min(1, g1 > cap ? (cap - g0) / (g1 - g0) : 1, up > rise ? rise / up : 1), part = E.map((v, q) => P[q] + Math.max(0, f) * (v - P[q]));
      const fix = Uint8Array.from(pin), Pf = Float64Array.from(P);
      let S = E;
      for (let r = 0; r < 50 && f < 1; r++) {
        let more = false;
        const hold = (q) => { if (!fix[q]) { fix[q] = 1; Pf[q] = part[q]; more = true; } };
        for (let a = 0, b = 0; a < s.length; a++) {
          while (b < s.length - 1 && s[b] - s[a] < 5) b++;
          if (s[b] - s[a] >= 4 && Math.abs(S[b] - S[a]) / (s[b] - s[a]) > cap + 1e-4) for (let q = a; q <= b; q++) hold(q);
        }
        S.forEach((v, q) => { if (v - P[q] > rise) hold(q); });
        if (!more) break;
        S = easeProfile(s, Pf, fix, lb, len, this.hilly || two);
      }
      const kink = (H) => { // the largest change of grade over 4.5 m
        let w = 0;
        for (let i = 0, a = 0, b = 0; i < s.length; i++) {
          while (s[i] - s[a] > 4.5) a++;
          while (b < s.length - 1 && s[b] - s[i] < 4.5) b++;
          if (a < i && i < b) w = Math.max(w, Math.abs((H[b] - H[i]) / (s[b] - s[i]) - (H[i] - H[a]) / (s[i] - s[a])));
        }
        return w;
      };
      if (f < 1 && kink(part) <= kink(S)) S = part;
      for (const i of d) if (!done.has(i)) done.set(i, d);
      for (let k = 0; k < n; k++) if (pin[node[k]] !== 1) h[d[k]] = S[node[k]];
      for (let q = 0; q + 1 < s.length; q++) { const a = O[q], b = O[q + 1]; if (a && b) laid.add({ ax: a[0], az: a[1], bx: b[0], bz: b[1], ha: S[q], hb: S[q + 1], hw: Math.max(a[2], b[2]), c: d }); }
      for (let k = 0; k + 1 < n; k++) { // the vertices between nodes k and k + 1: the curve to within 3 mm
        const a = node[k], b = node[k + 1], v = [];
        if (b <= a || out.has(pairKey(d[k], d[k + 1]))) continue;
        for (let p = a; p < b;) {
          let q = p + 1;
          const near = () => { for (let r = p + 1; r <= q; r++) if (!(Math.abs(S[r] - S[p] - ((S[q + 1] - S[p]) * (s[r] - s[p])) / (s[q + 1] - s[p])) < 0.003)) return false; return true; };
          while (q < b && near()) q++;
          if (q < b) v.push([(s[q] - s[a]) / (s[b] - s[a]), S[q]]);
          p = q;
        }
        if (v.length) { out.set(pairKey(d[k], d[k + 1]), v); out.set(pairKey(d[k + 1], d[k]), v.map(([t, y]) => [1 - t, y]).reverse()); }
      }
    }
    return out;
  }

  /**
   * Ramp-foot zone of a bridge piece at its grounded end `end` (0 = start, 1 = end): the arc length from that end
   * over which the deck is part of the street it runs over. OSM ends a ramp's bridge way where the span ends, a
   * few metres past (or inside) the street the ramp meets, and the approach beyond is a ground road here; so the
   * deck used to climb at the grade from a foot inside / beside the carriageway, hanging 0.5-1.3 m over it for
   * 20-30 m (cars drove through the slab). Walking from the foot in FOOT_STEP steps (at most FOOT_MAX m), the zone
   * runs to the last sample whose centre line lies inside another road's ground carriageway (not a same-name road,
   * not the deck's own continuation: a segment at the foot node leaving along the deck's direction): a street
   * within FOOT_GAP m of the foot / the previous hit, a service road (driveway, parking aisle: crossed at grade
   * like a ramp's own foot) within FOOT_GAP_SERVICE m; and on to the nose of a ramp's gore on the deck near its foot
   * (an exit's diverge, an entrance's merge: on the ground with the ramp). The deck is pinned to the ground inside the
   * zone and starts its climb at the carriageway edge. Returns 0 when the foot is clear of every other carriageway.
   */
  footZones(roads) {
    const groundKeys = new Set();
    for (const R of roads) if (!R.bridge && !R.st.minor) for (const p of R.pts) groundKeys.add(keyOf(p));
    for (const [k, m] of this._alias) if (groundKeys.has(m)) groundKeys.add(k); // a ramp landing beside a ground road
    const streets = new SegmentHash(32);
    for (const G of roads) {
      if (G.bridge || G.st.minor) continue;
      for (let i = 0; i + 1 < G.pts.length; i++) streets.add({ ax: G.pts[i][0], az: G.pts[i][1], bx: G.pts[i + 1][0], bz: G.pts[i + 1][1], hw: G.st.hw, ext: G.st.hw, road: G });
    }
    this.footStreets = streets;
    this.footZoneCount = 0;
    const gores = new Map(); // way -> the ground ramps' gores on its line (footZone: asked once a deck end, not over every road)
    for (const G of this.roads) for (const g of (!G.bridge && G.gores) || []) for (const R of new Set(g.chain.segs.map((q) => q.R))) { const l = gores.get(R); if (l) l.push(g); else gores.set(R, [g]); }
    for (const R of roads) {
      if (!R.bridge) continue;
      const g = R.r.g || [0, 0], L = R.pp0.L;
      R.gend = [!!(g[0] || groundKeys.has(keyOf(R.pts[0]))), !!(g[1] || groundKeys.has(keyOf(R.pts[R.pts.length - 1])))];
      R.zone = [R.gend[0] ? this.footZone(R, streets, 0, gores.get(R)) : 0, R.gend[1] ? this.footZone(R, streets, 1, gores.get(R)) : 0];
      // zone outlines for the raster (one quad per segment of the zone's part of the centre line)
      R.zonePolys = [];
      const spans = [];
      if (R.zone[0] + R.zone[1] >= L - 1e-6) spans.push([0, L]);
      else { if (R.zone[0] > 0) spans.push([0, R.zone[0]]); if (R.zone[1] > 0) spans.push([L - R.zone[1], L]); }
      for (const [s0, s1] of spans) {
        const sub = subPolyline(R.pts, R.pp0, s0, s1), pp = prep(sub), hw = R.st.hw;
        for (let i = 0; i + 1 < sub.length; i++) {
          const a = sub[i], b = sub[i + 1], ma = pp.m[i], mb = pp.m[i + 1];
          R.zonePolys.push([[a[0] - ma[0] * hw, a[1] - ma[1] * hw], [b[0] - mb[0] * hw, b[1] - mb[1] * hw], [b[0] + mb[0] * hw, b[1] + mb[1] * hw], [a[0] + ma[0] * hw, a[1] + ma[1] * hw]]);
        }
        this.footZoneCount++;
      }
    }
  }

  footZone(R, streets, end, gores) {
    const pts = R.pts, pp = R.pp0, L = pp.L, nm = R.r.n || '', street = !/^(motorway|trunk)/.test(R.st.cls) && !R.st.link, main = this.cut && R.st.cls === 'motorway';
    const fp = end ? pts[pts.length - 1] : pts[0], fk = keyOf(fp);
    const d = end ? pp.d[pp.d.length - 1] : pp.d[0];
    let last = -1;
    for (let u = 0; u <= Math.min(L, FOOT_MAX) + 1e-9; u += FOOT_STEP) {
      const gap = u - Math.max(last, 0);
      if (gap > FOOT_GAP_SERVICE) break;
      const [x, z] = samplePolyline(pts, pp, end ? L - u : u);
      let over = false;
      streets.forEachNear(x, z, 0, (sg, t, lat) => {
        if (over || Math.abs(lat) > sg.hw) return;
        const G = sg.road;
        // a street never lands on a freeway; with cuttings (standard 2.1c) a freeway's own bridge rides its deck over the
        // street, raised with the freeway around it: a main line's bridge tag starting just short of a street it crosses
        // (Atlanta's viaduct over Auburn Avenue, 15 m in) is no foot on that street (it lay on the ground, the street through it)
        if ((nm && (G.r.n || '') === nm) || (G.st.cls === 'motorway' && street) || (main && !/^motorway/.test(G.st.cls) && !G.pts.some((p) => keyOf(p) === fk))) return;
        if (gap > FOOT_GAP && G.st.base !== 'service') return;
        if (keyOf([sg.ax, sg.az]) === fk || keyOf([sg.bx, sg.bz]) === fk) {
          const l = Math.hypot(sg.bx - sg.ax, sg.bz - sg.az) || 1;
          if (Math.abs(((sg.bx - sg.ax) * d[0] + (sg.bz - sg.az) * d[1]) / l) > 0.7) return;
        }
        over = true;
      });
      if (over) last = u;
    }
    // a ground ramp's exit or entrance whose gore lies on this deck near its foot (a main road climbing from the node a ramp leaves):
    // the deck stays on the ground to the gore's nose, so the exit lane and the gore are on the ground with the ramp
    // (it climbed from the node with them on it and hung over the ramp's lane)
    if (!R.st.link) for (const g of gores || []) {
      const [x, z] = g.chain.at(g.pts[g.pts.length - 1].c); // the nose's point on the main road's line
      let best = Infinity, sn = 0;
      for (let i = 0; i + 1 < pts.length; i++) {
        const a = pts[i], l = pp.s[i + 1] - pp.s[i] || 1, t = clamp(((x - a[0]) * pp.d[i][0] + (z - a[1]) * pp.d[i][1]) / l, 0, 1);
        const dd = Math.hypot(a[0] + pp.d[i][0] * l * t - x, a[1] + pp.d[i][1] * l * t - z);
        if (dd < best) { best = dd; sn = pp.s[i] + l * t; }
      }
      const u = end ? L - sn : sn;
      if (best < 1 && u < FOOT_MAX * 3) last = Math.max(last, u + 2);
    }
    return last < 0 ? 0 : Math.min(L, last + FOOT_STEP * 0.5);
  }

  /** One deckHolds rule (see DEFAULT_DECK_HOLD): returns Map(nodeIndex -> held deck height). */
  holdDecks(B, nodes, rule) {
    const hold = new Map();
    const { top, lowerGap, anchorage, minWet, minLen, farShore, maxOffset } = rule;
    const len = (p) => { let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return L; };
    let axis = null, best = 0;
    for (const R of B) {
      if (!/^(motorway|trunk)$/.test(R.st.base) || !rule.name.test(R.r.n || '')) continue;
      const pts = R.dpts;
      let wet = 0;
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i];
        if (this.isWater((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) wet += Math.hypot(b[0] - a[0], b[1] - a[1]);
      }
      if (wet > minWet && len(pts) > minLen && wet > best) { best = wet; axis = pts; }
    }
    if (!axis) return hold;
    let pts = axis.map((p) => [p[0], p[1]]);
    if (Math.hypot(pts[0][0], pts[0][1]) > Math.hypot(pts[pts.length - 1][0], pts[pts.length - 1][1])) pts.reverse(); // s = 0 at the end nearer the origin
    const pp = prep(pts), L = pp.L;
    let shore = null, far = L;
    for (let s = 0; s < L; s += 4) {
      const [x, z] = samplePolyline(pts, pp, s);
      const w = this.isWater(x, z);
      if (shore === null) { if (w) shore = s; } else if (!w && s > shore + farShore) { far = s; break; }
    }
    if (shore === null) return hold;
    const s0 = shore - anchorage, s1 = far;
    const project = (x, z) => {
      let bs = 0, bu = Infinity, bd = null;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], d = pp.d[i];
        const t = clamp((x - a[0]) * d[0] + (z - a[1]) * d[1], 0, d[2]);
        const u = Math.hypot(a[0] + d[0] * t - x, a[1] + d[1] * t - z);
        if (u < bu) { bu = u; bs = pp.s[i] + t; bd = d; }
      }
      return [bs, bu, bd];
    };
    for (const R of B) {
      if (!/^(motorway|trunk)$/.test(R.st.base)) continue;
      const lower = (R.r.ly || 1) <= 1;
      R.dpts.forEach((p, i) => {
        const [s, u, d] = project(p[0], p[1]);
        if (u > maxOffset || s < s0 || s > s1) return;
        const q = R.dpts[Math.min(i + 1, R.dpts.length - 1)], r = R.dpts[Math.max(0, i - 1)];
        const dx = q[0] - r[0], dz = q[1] - r[1], l = Math.hypot(dx, dz) || 1;
        if (Math.abs((dx * d[0] + dz * d[1]) / l) < 0.95) return; // parallel decks only (not ramps)
        hold.set(R.dn[i], lower ? top - lowerGap : top);
      });
    }
    this.heldDecks.push({ name: String(rule.name), s0, s1, shore, top, lower: top - lowerGap, nodes: hold.size });
    return hold;
  }

  /**
   * Where a deck's edge carries a barrier (docs/WORLD_STANDARD.md 2.5): along its paved edge a -> b (surface heights ya,
   * yb; n the outward normal) the stretches [t0, t1] with a drop of more than BRIDGE.drop just past the barrier. None
   * where another road's paving lies there at the deck's height or less than the drop below it (a junction, a fork, a
   * ramp's mouth: the opening is that road's paved width), where open(t) and the ramp beside is at the deck's height
   * (a gore, whose slab is built later), or beside a higher deck that reaches down past a car on this one (its own edge
   * carries the barrier), or where the barrier itself would stand on another road's paving at the deck's height (a
   * fork's inner edge, which runs into the other branch from the point their edges share). Every 0.5 m.
   */
  barrierRuns(R, a, b, ya, yb, [nx, nz], open = null) {
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.5)), o = BRIDGE.barrier[0] + 0.3, runs = [];
    let from = -1;
    for (let k = 0; k <= n; k++) {
      let need = false;
      if (k < n) {
        const t = (k + 0.5) / n, x = a[0] + (b[0] - a[0]) * t + nx * o, z = a[1] + (b[1] - a[1]) * t + nz * o, y = ya + (yb - ya) * t;
        const xi = x - nx * (o - 0.05), zi = z - nz * (o - 0.05);
        let land = this.isWater(x, z) ? -Infinity : this.gh(x, z), held = false;
        const paved = (sg, u) => { if (sg.road !== R && pastEnd(sg, xi, zi) === 0 && Math.abs(sg.ha + (sg.hb - sg.ha) * u - y) <= BRIDGE.drop) held = true; };
        this.deckHash.forEachNear(xi, zi, 0, paved); this.segHash.forEachNear(xi, zi, 0, paved);
        const f = (sg, u) => {
          // (a road's paving stops at its end; the deck's own, past its end, is no ground: across a mitred end the probe
          // 0.75 m out lay 0.1 m past its first segment's start and left a 0.9 m crack at Atlanta's viaduct by Edgewood Avenue)
          const pe = pastEnd(sg, x, z);
          if (pe > 0.5 || (sg.road === R && pe > 0)) return;
          const h = sg.ha + (sg.hb - sg.ha) * u;
          if (h <= y + BRIDGE.drop) land = Math.max(land, h);
          else if (!sg.road.bridge || h - deckDepth(sg.road) < y + 1) held = true;
        };
        this.deckHash.forEachNear(x, z, 0, f); this.segHash.forEachNear(x, z, 0, f);
        if (open && open(t)) { // beside a gore: open where the ramp across it is at the deck's height
          const g = (sg, u) => { if (sg.road !== R && Math.abs(sg.ha + (sg.hb - sg.ha) * u - y) <= BRIDGE.drop) held = true; };
          this.deckHash.forEachNear(x, z, GORE_W, g); this.segHash.forEachNear(x, z, GORE_W, g);
        }
        need = !held && y - land > BRIDGE.drop;
      }
      if (need && from < 0) from = k / n; else if (!need && from >= 0) { runs.push([from, k / n]); from = -1; }
    }
    return runs;
  }

  /** E: segEdges (profile) or null. R.open: barrier gaps beside a gore; R.joined: ends that meet a main road. */
  deckStructure(R, pts, pp, E = null) {
    const S = this.solid, hs = R.hs, hw = R.st.hw, hg = R.hg || hs.map(() => 0);
    if (E) R.edges = E; // (a merge's lane and taper on it: Cutting.js lays its barriers at the ground's height by them)
    const concrete = [0.62, 0.61, 0.58], under = [0.42, 0.41, 0.4], barrier = [0.75, 0.74, 0.7];
    const depth = deckDepth(R), [bw, bh, top] = BRIDGE.barrier;
    const girders = this.viaduct && depth === BRIDGE.depth.freeway, girder = [0.56, 0.55, 0.52], wall = [0.66, 0.64, 0.6], wallFoot = [0.5, 0.48, 0.45];
    const n = pts.length;
    const edge = (i, d) => [pts[i][0] + pp.m[i][0] * d, pts[i][1] + pp.m[i][1] * d];
    const mix = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    // an edge of the deck: its barrier (inner face on the line in0 -> in1, the paved edge; outer face on o0 -> o1) and
    // the barrier's collider over each run [t0, t1] (barrierRuns), the slab's bare edge between them; skew: how far along
    // the road (m) the edge's points lie from the centre line's they take their height from (a bend's mitre)
    const side = (in0, in1, o0, o1, h0, h1, nIn, nOut, runs, flat = false, skew = 0) => {
      let t = 0;
      for (const [t0, t1] of [...runs, [1, 1]]) {
        const a = mix(in0, in1, t0), b = mix(in0, in1, t1), oa = mix(o0, o1, t0), ob = mix(o0, o1, t1), ya = h0 + (h1 - h0) * t0, yb = h0 + (h1 - h0) * t1;
        if (t0 > t && !flat) { const p = mix(in0, in1, t), y = h0 + (h1 - h0) * t; S.quadP([p[0], y - depth, p[1]], [a[0], ya - depth, a[1]], [a[0], ya + 0.05, a[1]], [p[0], y + 0.05, p[1]], nOut, concrete); }
        if (t1 <= t0) break;
        S.quadP([oa[0], ya - depth, oa[1]], [ob[0], yb - depth, ob[1]], [ob[0], yb + bh, ob[1]], [oa[0], ya + bh, oa[1]], nOut, concrete);
        S.quadP([a[0], ya + 0.04, a[1]], [b[0], yb + 0.04, b[1]], [b[0], yb + bh, b[1]], [a[0], ya + bh, a[1]], nIn, barrier);
        S.quadP([a[0], ya + bh, a[1]], [b[0], yb + bh, b[1]], [ob[0], yb + bh, ob[1]], [oa[0], ya + bh, oa[1]], [0, 1, 0], barrier);
        const L = Math.hypot(in1[0] - in0[0], in1[1] - in0[1]) || 1;
        for (const [p, q, y, s] of [[a, oa, ya, t0 > 0 ? -1 : 0], [b, ob, yb, t1 < 1 ? 1 : 0]]) { // where it stops at an opening, its end
          if (s) S.quadP([p[0], y + 0.04, p[1]], [q[0], y + 0.04, q[1]], [q[0], y + bh, q[1]], [p[0], y + bh, p[1]], [(in1[0] - in0[0]) * s / L, 0, (in1[1] - in0[1]) * s / L], barrier);
        }
        const g = Math.abs(yb - ya) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1) * (1 + skew); // the grade: a box (up to 2 m long) reaches its height at both its ends, and that of the road across from it
        deckBoxes(a, b, [nIn[0], nIn[2]], (x, z, u) => { const y = ya + (yb - ya) * u; return [y - depth - g, y + 0.05 + top + g]; }, this.barriers); // (top: over the surface)
        t = t1;
      }
    };
    const overWater = (i) => [0, 0.5, 1].some((t) => [-1, 1].some((sg) => { const [x, z] = mix(edge(i, (hw + 0.75) * sg), edge(i + 1, (hw + 0.75) * sg), t); return this.isWater(x, z); })); // (a movable bridge at the street's height)
    for (let i = 0; i < n - 1; i++) {
      // a piece on the ground (over the water's edge, beside a lower deck) has only its barriers; over a cutting none of it (Cutting.js)
      const h0 = hs[i], h1 = hs[i + 1], flat = h0 - hg[i] < 0.25 && h1 - hg[i + 1] < 0.25;
      // (on hills a deck level with the ground along its middle can stand over it at an edge)
      if (flat && this.cut && !(this.hilly && !this.surface.cut?.inside((pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2)) && !overWater(i)) continue;
      const dx = pp.d[i][0], dz = pp.d[i][1];
      const right = [-dz, 0, dx], left = [dz, 0, -dx];
      const e = E ? E[i] : plainEdges(hw), s0 = pp.s[i], s1 = pp.s[i + 1], along = (q, j) => Math.abs((q[0] - pts[j][0]) * dx + (q[1] - pts[j][1]) * dz);
      for (const sg of [-1, 1]) {
        // the barrier stands outside the paved width: its inner face on the carriageway's edge
        const d0 = e[sg > 0 ? 1 : 0], d1 = e[sg > 0 ? 4 : 3], nOut = sg > 0 ? right : left, nIn = sg > 0 ? left : right;
        const in0 = edge(i, d0), in1 = edge(i + 1, d1), gore = R.open && ((t) => R.open.some((g) => g.side === sg && s0 + (s1 - s0) * t > g.s0 && s0 + (s1 - s0) * t < g.s1));
        side(in0, in1, edge(i, d0 + bw * sg), edge(i + 1, d1 + bw * sg), h0, h1, nIn, nOut, this.barrierRuns(R, in0, in1, h0 + 0.05, h1 + 0.05, [nOut[0], nOut[2]], gore), flat, Math.max(along(in0, i), along(in1, i + 1)));
      }
      if (flat) continue;
      // underside
      const l0 = edge(i, e[0] - bw), l1 = edge(i + 1, e[3] - bw), r0 = edge(i, e[1] + bw), r1 = edge(i + 1, e[4] + bw);
      if (!girders) { S.quadP([l0[0], h0 - depth, l0[1]], [l1[0], h1 - depth, l1[1]], [r1[0], h1 - depth, r1[1]], [r0[0], h0 - depth, r0[1]], [0, -1, 0], under); continue; }
      // a viaduct: the slab's soffit, girders under it every VIADUCT.girder m across, and where the deck stands low over
      // the ground (an approach) its sides walled down to the ground, an abutment face where it rises clear
      const sl = VIADUCT.slab, g0 = hg[i], g1 = hg[i + 1], c0 = h0 - g0, c1 = h1 - g1;
      S.quadP([l0[0], h0 - sl, l0[1]], [l1[0], h1 - sl, l1[1]], [r1[0], h1 - sl, r1[1]], [r0[0], h0 - sl, r0[1]], [0, -1, 0], under);
      const w0 = e[1] - e[0] + 2 * bw, ng = Math.max(2, Math.round((w0 - 1.2) / VIADUCT.girder) + 1), gw = VIADUCT.web / 2;
      for (let k = 0; k < ng; k++) {
        const u0 = e[0] - bw + 0.6 + (w0 - 1.2) * k / (ng - 1), u1 = e[3] - bw + 0.6 + (e[4] - e[3] + 2 * bw - 1.2) * k / (ng - 1);
        const a0 = edge(i, u0 - gw), a1 = edge(i + 1, u1 - gw), b0 = edge(i, u0 + gw), b1 = edge(i + 1, u1 + gw);
        S.quadP([a0[0], h0 - depth, a0[1]], [a1[0], h1 - depth, a1[1]], [a1[0], h1 - sl, a1[1]], [a0[0], h0 - sl, a0[1]], left, girder);
        S.quadP([b0[0], h0 - depth, b0[1]], [b1[0], h1 - depth, b1[1]], [b1[0], h1 - sl, b1[1]], [b0[0], h0 - sl, b0[1]], right, girder);
        S.quadP([a0[0], h0 - depth, a0[1]], [a1[0], h1 - depth, a1[1]], [b1[0], h1 - depth, b1[1]], [b0[0], h0 - depth, b0[1]], [0, -1, 0], girder);
      }
      if (Math.max(c0, c1) < VIADUCT.wall && Math.min(c0, c1) > depth - 0.2) {
        for (const [p0, p1, n] of [[l0, l1, left], [r0, r1, right]]) S.quadP([p0[0], g0 - 0.3, p0[1]], [p1[0], g1 - 0.3, p1[1]], [p1[0], h1 - depth, p1[1]], [p0[0], h0 - depth, p0[1]], n, wall, wallFoot);
      }
      for (const [lo, hi, a, b, y, g, n] of [[c0, c1, l0, r0, h0, g0, [dx, 0, dz]], [c1, c0, l1, r1, h1, g1, [-dx, 0, -dz]]]) {
        if (lo < VIADUCT.wall && hi >= VIADUCT.wall && lo > depth - 0.2) S.quadP([a[0], g - 0.3, a[1]], [b[0], g - 0.3, b[1]], [b[0], y - sl, b[1]], [a[0], y - sl, a[1]], n, wall, wallFoot);
      }
    }
    // the ends (not where it joins a main road): closed by a barrier where nothing goes on from them at their height
    // (one in the air: clipped at the map edge or unconnected; one on the ground: where the road it meets is narrower
    // and a drop is beside it), a bare end face elsewhere in the air
    for (const i of [0, n - 1]) {
      if (R.joined && R.joined[i ? 1 : 0]) continue;
      const e = E ? (i ? E[n - 2].slice(3) : E[0]) : plainEdges(hw), d = i === 0 ? pp.d[0] : pp.d[n - 2], sg = i === 0 ? -1 : 1, u = [d[0] * sg, d[1] * sg];
      const l = edge(i, e[0] - bw), r = edge(i, e[1] + bw), ol = [l[0] + u[0] * bw, l[1] + u[1] * bw], or = [r[0] + u[0] * bw, r[1] + u[1] * bw];
      side(l, r, ol, or, hs[i], hs[i], [-u[0], 0, -u[1]], [u[0], 0, u[1]], this.barrierRuns(R, l, r, hs[i] + 0.05, hs[i] + 0.05, u), hs[i] - hg[i] < 0.25);
    }
    // piers + slab colliders
    const L = pp.L;
    const over = (s) => this.isWater(...samplePolyline(pts, pp, s).slice(0, 2));
    const spacing = (s) => (over(s) ? 70 : 32), rails = this._railHash || (this._railHash = this.railHash());
    for (let s = 14; s < L - 4; ) {
      const [x, z, dx, dz, si, t] = samplePolyline(pts, pp, s);
      const hh = hs[si] + (hs[si + 1] - hs[si]) * t;
      const gg = hg[si] + (hg[si + 1] - hg[si]) * t;
      if (hh - gg > 4.2) {
        const water = this.isWater(x, z);
        const cols = girders && hw > 10 ? [-(hw - 2.8), 0, hw - 2.8] : hw > 7.5 ? [-(hw - 2.6), hw - 2.6] : [0];
        const cs = water ? 3.2 : girders ? VIADUCT.column : hw > 7.5 ? 1.5 : 1.7;
        const ang = Math.atan2(dz, dx);
        let placed = 0;
        for (const off of cols) {
          let cx = x - dz * off, cz = z + dx * off, okp = false;
          for (const sh of [0, 4, -4, 8, -8]) {
            const px = cx + dx * sh, pz = cz + dz * sh;
            // never on a paved width, a sidewalk, a track, another deck below this one or in a building
            let track = false;
            rails.forEachNear(px, pz, cs, () => { track = true; });
            this.deckHash.forEachNear(px, pz, cs, (sg, t) => { if (sg.road !== R && sg.ha + (sg.hb - sg.ha) * t < hh - 0.5) track = true; });
            this.segHash.forEachNear(px, pz, cs, (sg, t, lat) => { if (!sg.zone && Math.abs(lat) < sg.hw + cs * 0.75) track = true; }); // a carriageway the raster missed
            if (!track && (!this.raster || !this.raster.any(px, pz, cs * 0.7 + 0.3, PIER_BLOCK))) { cx = px; cz = pz; okp = true; break; }
          }
          if (!okp) continue;
          const yb = water ? -3 : this.gh(cx, cz) - 0.5;
          const top = hh - depth - (girders ? VIADUCT.cap[1] - 0.05 : 0);
          S.box(cx, yb, cz, cs, top - yb, cs, ang, [0.6, 0.59, 0.56]);
          const ext = cs * 0.75;
          this.piers.push([cx - ext, yb, cx + ext, top, cz - ext, cz + ext]);
          placed++;
        }
        if (girders && placed) { // the bent's cap beam under the girders, the deck's width
          S.box(x, hh - depth - VIADUCT.cap[1], z, VIADUCT.cap[0], VIADUCT.cap[1], hw * 2 + bw * 2 - 0.4, ang, [0.6, 0.59, 0.56]);
        } else if (placed === 2) { // cross beam
          S.box(x, hh - depth - 1.1, z, 1.4, 1.1, hw * 2 - 2, ang, [0.58, 0.57, 0.54]);
        }
      }
      s += spacing(s);
    }
    const hAt = (s) => { const P = samplePolyline(pts, pp, Math.max(0, Math.min(L, s))); return hs[P[4]] + (hs[P[4] + 1] - hs[P[4]]) * P[5]; };
    for (let s = 0; s < L; s += 6) {
      const s1 = Math.min(L, s + 6);
      const A = samplePolyline(pts, pp, s), Bp = samplePolyline(pts, pp, s1);
      const ha = hAt(s), hb = hAt(s1);
      const ga = hg[A[4]] + (hg[A[4] + 1] - hg[A[4]]) * A[5], gb = hg[Bp[4]] + (hg[Bp[4] + 1] - hg[Bp[4]]) * Bp[5];
      const hmin = Math.min(ha, hb);
      if (Math.min(ha - ga, hb - gb) < 4.5) continue;
      const xs = [], zs = [];
      for (const P of [A, Bp]) for (const sg of [-1, 1]) { xs.push(P[0] - P[3] * hw * sg); zs.push(P[1] + P[2] * hw * sg); }
      // its top under the deck everywhere the box reaches (a piece on the slant reaches 2 hw |dx dz| past its ends: on a
      // grade the deck there is lower)
      const e = 2 * hw * Math.abs(A[2] * A[3]), b = [Math.min(...xs), hmin - depth, Math.max(...xs), Math.min(hmin, hAt(s - e), hAt(s1 + e)) - 0.35, Math.min(...zs), Math.max(...zs)];
      // (on hills a ramp beside this deck can lie that much lower: not in its paving, where the box's corners reach over it)
      if (this.hilly) for (let k = 0; k < 25; k++) this.deckHash.forEachNear(b[0] + (b[2] - b[0]) * (k % 5) / 4, b[4] + (b[5] - b[4]) * Math.floor(k / 5) / 4, 0.5, (sg, t) => { const y = sg.ha + (sg.hb - sg.ha) * t; if (sg.road !== R && y > b[1] - 0.5 && y < b[3] + 0.4) b[3] = y - 0.4; });
      if (b[3] > b[1]) this.piers.push(b);
    }
  }

  // ---------------------------------------------------------------- rails
  /**
   * The tracks' ballast and rails. With railDecks the tracks' plan (RailDecks.js) gives each track's height (its bed's
   * top, T) and builds its decks: a segment on a deck has its ballast and rails on it; else a track's bridge piece is
   * left out. On the ground: street-running rails, and a level crossing, sit flush in the asphalt (worn steel heads);
   * ballasted track stands proud. this.railDrawn: the tracks as drawn ({ r, pts, T }, T null: on the ground).
   */
  rails() {
    const S = this.railBuf, ballast = [0.45, 0.42, 0.38];
    const plan = this.railDecks ? (this.railPlan = railDecks(this)) : null;
    const list = this.railDrawn = plan ? [...plan.draw] : [];
    for (const r of this.railIn) {
      if (!r || !Array.isArray(r.p) || r.p.length < 2 || (plan ? !r.e : r.b)) continue;
      let pts = r.p.filter((p) => p && isFinite(p[0]) && isFinite(p[1]));
      if (pts.length < 2) continue;
      if (this.surface) pts = subdivide(pts, 5).pts;
      list.push({ r, pts, T: null, deck: null });
    }
    for (const { r, pts, T, deck } of list) {
      const pp = prep(pts), G = (p) => this.gh(p[0], p[1]);
      const flush = pts.slice(1).map((b, i) => {
        if (r.e) return true;
        if (deck && deck[i]) return false;
        const x = (pts[i][0] + b[0]) / 2, z = (pts[i][1] + b[1]) / 2;
        let on = false;
        if (this.footStreets) this.footStreets.forEachNear(x, z, 0, (sg, t, lat) => { if (Math.abs(lat) <= sg.hw + 1.7) on = true; });
        return on;
      });
      for (let i = 0; i < pts.length - 1; i++) {
        if (flush[i]) continue;
        const a = pts[i], b = pts[i + 1], ma = pp.m[i], mb = pp.m[i + 1], w = 1.7;
        const q = [[a[0] - ma[0] * w, a[1] - ma[1] * w], [b[0] - mb[0] * w, b[1] - mb[1] * w], [b[0] + mb[0] * w, b[1] + mb[1] * w], [a[0] + ma[0] * w, a[1] + ma[1] * w]];
        if (deck && deck[i]) this.solid.quadP([q[0][0], T[i] + 0.12, q[0][1]], [q[1][0], T[i + 1] + 0.12, q[1][1]], [q[2][0], T[i + 1] + 0.12, q[2][1]], [q[3][0], T[i] + 0.12, q[3][1]], [0, 1, 0], ballast);
        else this.quadG(this.solid, q[0], q[1], q[2], q[3], 0.12, ballast);
      }
      for (const g of [-0.7175, 0.7175]) {
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i], b = pts[i + 1], ma = pp.m[i], mb = pp.m[i + 1], embedded = flush[i], on = deck && deck[i];
          const y0 = embedded ? 0.045 : 0.2, y1 = embedded ? 0.066 : y0 + 0.07, steel = embedded ? [0.36, 0.36, 0.37] : [0.55, 0.55, 0.56];
          const p0 = [a[0] + ma[0] * (g - 0.035), a[1] + ma[1] * (g - 0.035)], p1 = [b[0] + mb[0] * (g - 0.035), b[1] + mb[1] * (g - 0.035)];
          const q0 = [a[0] + ma[0] * (g + 0.035), a[1] + ma[1] * (g + 0.035)], q1 = [b[0] + mb[0] * (g + 0.035), b[1] + mb[1] * (g + 0.035)];
          const dx = pp.d[i][0], dz = pp.d[i][1];
          const gp0 = on ? T[i] : G(p0), gp1 = on ? T[i + 1] : G(p1), gq0 = on ? T[i] : G(q0), gq1 = on ? T[i + 1] : G(q1);
          if (on) S.quadP([p0[0], gp0 + y1, p0[1]], [p1[0], gp1 + y1, p1[1]], [q1[0], gq1 + y1, q1[1]], [q0[0], gq0 + y1, q0[1]], [0, 1, 0], steel);
          else this.quadG(S, p0, p1, q1, q0, y1, steel);
          S.quadP([p0[0], gp0 + y0, p0[1]], [p1[0], gp1 + y0, p1[1]], [p1[0], gp1 + y1, p1[1]], [p0[0], gp0 + y1, p0[1]], [dz, 0, -dx], steel);
          S.quadP([q0[0], gq0 + y0, q0[1]], [q1[0], gq1 + y0, q1[1]], [q1[0], gq1 + y1, q1[1]], [q0[0], gq0 + y1, q0[1]], [-dz, 0, dx], steel);
        }
      }
    }
  }

  /**
   * After the load (MapWorld's first update): the plan let go of but what a game reads while it is played. Kept: the
   * road surface's parts (`paving`: each draws from its own packed numbers, a tile at a time), the ground roads and
   * the decks under the wheels (`segHash` packed for reading, PackedSegments; `deckHash`'s segments the fields a
   * wheel reads), the corner map's lines (`minimap`) and the ground (`surface`, `raster`). Every other object
   * (the roads, their junctions, the hashes and plans the load placed things by) goes.
   */
  dropPlan() {
    if (this.segHash && !(this.segHash instanceof PackedSegments)) this.segHash = this.segHash.pack();
    for (const s of this.deckHash.segs) s.road = null;
    packLines(this.minimap);
    for (const k of Object.keys(this)) if (!PLAN_KEPT.has(k) && this[k] && typeof this[k] === 'object') this[k] = null;
  }

  /**
   * The network's meshes but the road surface (built per tile: paving.build, MapWorld); walkMat: the sidewalks'
   * material when they have their own buffer (`walk`).
   */
  meshes(roadMat, concreteMat, railMat, walkMat = concreteMat) {
    const out = [];
    if (roadMat.userData.markBoxes) roadMat.userData.markBoxes(this.markBoxes); // the hatched boxes (RoadMarkings.js)
    const b = this.solid.build(concreteMat, { cast: true, receive: true }); if (b) { b.name = 'sidewalks+structures'; out.push(b); }
    const w = this.walk !== this.solid && this.walk.build(walkMat, { cast: true, receive: true }); if (w) { w.name = 'sidewalks'; out.push(w); }
    const c = this.railBuf.build(railMat); if (c) { c.name = 'rails'; out.push(c); }
    if (this.tactile && this.tactile.n) {
      const t = this.tactile.build(createTactileMaterial(), { cast: false, receive: true });
      if (t) { t.name = 'tactile-pads'; out.push(t); }
    }
    return out;
  }

  /** Read only: how far road R's deck stands above the ground under it at arc s (0 on the ground; Roadside.js). */
  deckClearance(R, s) {
    if (!R.bridge || !R.hs || !R.hg) return 0;
    const S = R.ds; let i = 0; while (i < S.length - 2 && S[i + 1] < s) i++;
    const t = clamp((s - S[i]) / (S[i + 1] - S[i] || 1), 0, 1);
    return (R.hs[i] - R.hg[i]) * (1 - t) + (R.hs[i + 1] - R.hg[i + 1]) * t;
  }
}

/** Sidewalk cut override key (junction arc position + side). */
const cutKey = (s, side) => `${Math.round(s * 10)}|${side}`;
function setCut(R, s, side, dir, t) {
  if (!R.cutOv) R.cutOv = new Map();
  const k = cutKey(s, side);
  let e = R.cutOv.get(k); if (!e) { e = {}; R.cutOv.set(k, e); }
  if (dir > 0) e.f = t; else e.b = t;
}
function segX(a, b, c, d) {
  const d1x = b[0] - a[0], d1z = b[1] - a[1], d2x = d[0] - c[0], d2z = d[1] - c[1];
  const den = d1x * d2z - d1z * d2x;
  if (Math.abs(den) < 1e-12) return false;
  const t = ((c[0] - a[0]) * d2z - (c[1] - a[1]) * d2x) / den, u = ((c[0] - a[0]) * d1z - (c[1] - a[1]) * d1x) / den;
  return t > 1e-6 && t < 1 - 1e-6 && u > 1e-6 && u < 1 - 1e-6;
}
/** True if any two non-adjacent edges of the closed ring cross. */
function selfIntersects(P) {
  const n = P.length;
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    if (segX(P[i], P[(i + 1) % n], P[j], P[(j + 1) % n])) return true;
  }
  return false;
}
/** Distance from point p to the polyline P (x, z). */
function distToLine(p, P) {
  let best = Infinity;
  for (let i = 0; i + 1 < P.length; i++) {
    const [ax, az] = P[i], ex = P[i + 1][0] - ax, ez = P[i + 1][1] - az, L2 = ex * ex + ez * ez;
    const t = L2 > 1e-9 ? clamp(((p[0] - ax) * ex + (p[1] - az) * ez) / L2, 0, 1) : 0;
    best = Math.min(best, Math.hypot(ax + ex * t - p[0], az + ez * t - p[1]));
  }
  return P.length === 1 ? Math.hypot(P[0][0] - p[0], P[0][1] - p[1]) : best;
}
function triNormal(a, b, c) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const l = Math.hypot(nx, ny, nz) || 1; if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
  return [nx / l, ny / l, nz / l];
}
/** Up-facing planar quad / triangle from 3D points (normal from the geometry). */
function quad3(S, a, b, c, d, col) { const n = triNormal(a, b, c); S.quad(S.v(...a, ...n, col), S.v(...b, ...n, col), S.v(...c, ...n, col), S.v(...d, ...n, col)); }
function tri3(S, a, b, c, col) { const n = triNormal(a, b, c); S.tri(S.v(...a, ...n, col), S.v(...b, ...n, col), S.v(...c, ...n, col)); }

function upTri(B, a, b, c) {
  const P = B.pos;
  const ax = P[a * 3], az = P[a * 3 + 2];
  const cy = (P[b * 3 + 2] - az) * (P[c * 3] - ax) - (P[b * 3] - ax) * (P[c * 3 + 2] - az);
  if (cy > 0) B.idx.push(a, b, c); else B.idx.push(a, c, b);
}
export function quadUp(S, p0, p1, p2, p3, y, c) {
  const a = S.v(p0[0], y, p0[1], 0, 1, 0, c), b = S.v(p1[0], y, p1[1], 0, 1, 0, c);
  const d = S.v(p2[0], y, p2[1], 0, 1, 0, c), e = S.v(p3[0], y, p3[1], 0, 1, 0, c);
  S.quad(a, b, d, e);
}
