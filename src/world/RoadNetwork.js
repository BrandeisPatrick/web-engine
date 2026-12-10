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
// Road vertex buffer (RoadBuf.v), read by the road shader: aRoad = (ac across, s along, hw, pw), aRoad2 = (lanes,
// oneway, mode, eR), aRoad3 = (eL, flags: 1 white left edge + 2 kerbed + 4 deck + 8 x a driveway's apron in dm, left /
// right shoulder), aInt = junction data, aRoad4 = the marks (RoadMarkings.js: the next junction's code for traffic
// arriving along the way, the previous one's against it, the road's own). mode = markings (0 none, 1 street, 2 freeway), 3 gore (chevrons; ac across the
// strip, s from the nose) or 4 a car park laid out in bays (MapWorld ground.lots: ac / s a layout's frame, oneway the lot's tone). eR / eL: extra carriageway width (m) beyond the lane frame
// on the right / left (> 0 an extra lane with a dotted line, < 0 a lane closing); the lane lines and edge lines follow
// them, so the edge lines stay continuous through a taper. Traffic follows list[].tpts (the lane frame's shift and a
// ramp's run along its extra lane; TrafficSim.roadsFrom).
import * as THREE from 'three';
import { SegmentHash, MinHeap } from '../physics/spatial.js';
import { clamp, signedArea, pointInPoly } from './geom.js';
import { shapeMerges, profileAt, GORE_W } from './RoadMerges.js';
import { ROAD, LINK, MIN_PAVED, MIN_PAVED_TWO_WAY, MIN_MAP_LANE, MAX_MAP_WIDTH, BRIDGE, RANK, BIKE, GROUND, CUT } from './standard.js';
import { easeProfile } from './DeckProfile.js';
import { planCut, cutSurface, cutMeshes, bridgeOver, isFreeway, lineBoxes, pastEnd } from './Cutting.js';
import { CutSurface } from './Terrain.js';
import { junctionMarks, laneUse, MARKING_STYLES } from './RoadMarkings.js';
import { railDecks } from './RailDecks.js';
import { releaseArray } from '../render/Memory.js';

/** Kerb faces darken toward the road: grime and splash at the foot (vertex colour of the bottom edge). */
const KERB_FOOT = [0.42, 0.41, 0.39];
const hash01 = (x, z) => { const h = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return h - Math.floor(h); };

export const RBIT = { ROAD: 1, BUILDING: 2, WATER: 4, PARK: 8, SERVICE: 16, SIDEWALK: 32, PROP: 64 };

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
// back (positions, normals; every attribute of the road buffer, which trimUnder mixes), so the mesh is what plain
// arrays made, to the bit; the rest Float32, as the mesh holds them. Indices stay plain arrays (small integers).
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

const ROAD_ATTRS = [['pos', 3, Float64Array], ['nor', 3, Float64Array], ['uv', 2, Float64Array], ['r', 4, Float64Array], ['r2', 4, Float64Array], ['r3', 4, Float64Array], ['int', 4, Float64Array], ['r4', 3, Float64Array]];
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
  /** Attribute k's values in use (a view). @param {string} k */
  values(k) { const d = ROAD_ATTRS.find((e) => e[0] === k)[1]; return this[k].subarray(0, this.n * d); }
  build(mat) {
    if (!this.n) return null;
    const g = new THREE.BufferGeometry(), n = this.n;
    g.setAttribute('position', attr(this.pos, n, 3));
    g.setAttribute('normal', attr(this.nor, n, 3));
    g.setAttribute('uv', attr(this.uv, n, 2));
    g.setAttribute('aRoad', attr(this.r, n, 4));
    g.setAttribute('aRoad2', attr(this.r2, n, 4));
    g.setAttribute('aRoad3', attr(this.r3, n, 4));
    g.setAttribute('aInt', attr(this.int, n, 4));
    g.setAttribute('aRoad4', attr(this.r4, n, 3));
    g.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere(); spent(this, g);
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix();
    return m;
  }
}

const SOLID_ATTRS = [['pos', 3, Float64Array], ['nor', 3, Float64Array], ['uv', 2, Float32Array], ['col', 3, Float32Array]];
/**
 * Generic buffer: position, normal, uv, color. Triangles added while `detail` is set (the walk's faces: tag; a car
 * park's wheel stops) are the low relief: kept apart (idxD) and built last, as MeshChunker's triangle class 1
 * (geometry.userData.triClass, classStarts), for a TileBatch (MeshChunker.js detailFar) to draw near the camera only.
 */
export class SolidBuf {
  constructor(uvScale = 1) { this.idx = []; this.idxD = []; this.detail = false; this.n = 0; this.cap = 0; this.uvScale = uvScale; room(this, this.attrs, 0); }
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
  tri(a, b, c) {
    const P = this.pos, N = this.nor;
    const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2];
    const ux = P[b * 3] - ax, uy = P[b * 3 + 1] - ay, uz = P[b * 3 + 2] - az;
    const vx = P[c * 3] - ax, vy = P[c * 3 + 1] - ay, vz = P[c * 3 + 2] - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, I = this.detail ? this.idxD : this.idx;
    if (nx * N[a * 3] + ny * N[a * 3 + 1] + nz * N[a * 3 + 2] >= 0) I.push(a, b, c); else I.push(a, c, b);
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
  /** The WALK kind of what follows (WalkBuf's vertices): a face (WALK.face) is detail. @param {number} [kind] */
  tag(kind = 0) { this.detail = (kind & WALK.face) !== 0; }
  build(mat, { cast = false, receive = true } = {}) {
    if (!this.n) return null;
    const g = new THREE.BufferGeometry(), D = this.idxD.length, I = D ? this.idx.concat(this.idxD) : this.idx, n = this.n;
    g.setAttribute('position', attr(this.pos, n, 3));
    g.setAttribute('normal', attr(this.nor, n, 3));
    g.setAttribute('uv', attr(this.uv, n, 2));
    g.setAttribute('color', attr(this.col, n, 3));
    if (this.aux) g.setAttribute('aWalk', attr(this.aux, n, 3));
    g.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(I, 1) : new THREE.Uint16BufferAttribute(I, 1));
    if (D) Object.assign(g.userData, { triClass: new Uint8Array(I.length / 3).fill(1, this.idx.length / 3), classStarts: [0, this.idx.length, I.length] });
    g.computeBoundingSphere(); spent(this, g);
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
const WALK_ATTRS = [...SOLID_ATTRS, ['aux', 3, Float32Array]];
class WalkBuf extends SolidBuf {
  constructor() { super(6); this.kind = 0; }
  get attrs() { return WALK_ATTRS; }
  /** @param {number} [kind] */
  tag(kind = 0) { super.tag(kind); this.kind = kind; }
  /** @param {number[]} [a] [metres to the kerb line, metres to the frontage] */
  v(x, y, z, nx, ny, nz, c, u, w, a) {
    const i = super.v(x, y, z, nx, ny, nz, c, u, w), A = this.aux;
    A[3 * i] = a ? a[0] : 0; A[3 * i + 1] = a ? a[1] : 0; A[3 * i + 2] = this.kind;
    return i;
  }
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
  // past a mitred end (and the lines M gives from it) the cross-sections turn back to the road's own over twice the
  // mitre's reach at the edge (a short segment after a sharp joint is not crossed by the joint's own mitre)
  for (const [j0, a, sg] of [[0, a0, 1], [n - 1, a1, -1]]) {
    let j = j0;
    while (M && M[j + sg] && j + sg > 0 && j + sg < n - 1) j += sg;
    const dj = d[sg > 0 ? j : j - 1], F = a ? 2 * w * Math.abs(m[j][0] * dj[0] + m[j][1] * dj[1]) : 0;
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
/**
 * Carriageway edges per segment i of a polyline from the road's profile (RoadMerges.js): [left, right, frame shift]
 * at vertex i, then the same at vertex i + 1 (offsets along the miter, + right). null: no profile (+-hw).
 */
function segEdges(R, pp) {
  if (!R.prof) return null;
  const hw = R.st.hw, out = [];
  const at = (s, b) => { const [f, eL, eR] = profileAt(R, s, b); return [f - hw - eL, f + hw + eR, f]; };
  for (let i = 0; i + 1 < pp.s.length; i++) out.push([...at(pp.s[i], 1), ...at(pp.s[i + 1], -1)]);
  return out;
}
const plainEdges = (hw) => [-hw, hw, 0, -hw, hw, 0];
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
  const h = tri(p0, p2, p1, s.ha, s.hb, s.ha);
  return h === h ? h : tri(p1, p2, p3, s.ha, s.hb, s.hb);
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
const TRIM_DY = 0.04; // trimUnder: two road surfaces closer than this (m) are at one height
const FOOT_STEP = 0.5, FOOT_GAP = 15, FOOT_GAP_SERVICE = 30, FOOT_MAX = 60, ZONE_LIFT = 0.02;

// ------------------------------------------------------------------ network
/**
 * Deck hold rule (RoadNetwork opts.deckHolds): the longest named motorway / trunk bridge matching `name` that runs
 * more than `minWet` m over water (and is longer than `minLen`) is the hold axis; its parallel decks are held at
 * `top` m (lower deck - layer <= 1 - `lowerGap` m below) from `anchorage` m inland of the first shore (s = 0 at the
 * end nearer the map origin) to the next shore reached at least `farShore` m later; decks within `maxOffset` m of
 * the axis are held. Beyond the anchorage they ramp down to the ground at the normal grade.
 */
export const DEFAULT_DECK_HOLD = { top: 58, lowerGap: 9, anchorage: 146, minWet: 800, minLen: 1200, farShore: 1500, maxOffset: 45 };

export class RoadNetwork {
  /**
   * @param {{ roads: object[], rail?: object[], buildings?: object[], raster: object, isWater: Function, surface: object, bounds?: object, deckHolds?: object[], cut?: boolean | string, cutAt?: number[], bridgeRules?: boolean, bascule?: boolean, railDecks?: boolean | string, walk?: boolean, signals?: number[][], markings?: string }} o
   *   roads, rail, buildings (city.json arrays; a deck clears a building's roof), raster (Raster with RBIT bits), isWater(x, z), surface (GroundSurface), bounds (the map's box),
   *   deckHolds: [{ name: RegExp, ...DEFAULT_DECK_HOLD }] suspended decks held level over the water (none by default)
   *   cut: the freeways ride in cuttings under the streets ('kit': a wall kit draws the walls); bridgeRules: the standard's bridge rules decide the decks (cut implies it)
   *   cutAt: [x, z] the cutting's cells are laid from ([0, 0]; MapWorld: a point fixed in the bake frame, so they stay put whatever the world is built round)
   *   bascule: the city's bridges over water are movable bridges at street level (Chicago's river): over the water a deck targets no more height than over land
   *   railDecks: the tracks cross roads, a cutting, water and lower tracks on decks (RailDecks.js, standard 2.1d; 'steel': steel girders on cross beams); else a track's bridge piece is left out
   *   walk: the sidewalks, kerbs and corners in their own buffer for the walk material (Ground.js; meshes(..., walkMat))
   *   signals: the map's traffic signals [[x, z]]; markings: the city's marking style (RoadMarkings.js MARKING_STYLES)
   */
  constructor({ roads, rail, buildings, raster, isWater, surface, bounds, deckHolds = [], cut = false, cutAt = null, bridgeRules = false, bascule = false, railDecks = false, walk = false, signals = [], markings = 'default' }) {
    this.bascule = bascule;
    this.railDecks = railDecks;     // the tracks' decks (RailDecks.js): this.railPlan, this.railDeckHash once built
    this.signals = signals || [];   // the map's traffic signals [[x, z]] and the city's marking style (RoadMarkings.js)
    this.markStyle = MARKING_STYLES[markings] || MARKING_STYLES.default;
    this.markBoxes = [];            // the junctions hatched ("don't block the box"), RoadMarkings.js
    this.rules = bridgeRules || cut; // standard 2.1-2.1b decide which bridges are built (a city that opts in)
    this.cut = cut;                 // standard 2.1c: a street's bridge over a freeway stays level, the freeway is lowered (Cutting.js)
    this.cutAt = cutAt;
    this.cutReq = [];               // [{ w, x, z, ext }] where a street's deck crosses freeway way w (the decide probe)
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
    this.roadBuf = new RoadBuf();
    this.solid = new SolidBuf(6);   // paths, bridge structure, piers (concrete); the sidewalks too without `walk`
    this.walk = walk ? new WalkBuf() : this.solid; // sidewalks, kerbs, corners (Ground.js's walk material)
    this.railBuf = new SolidBuf(1);
    this.deckHash = new SegmentHash(16);
    this.segHash = new SegmentHash(16); // ground-level drivable carriageways
    this.list = [];                 // processed roads for props: {pts, pp, st, ints:[{s,r}], bridge, hs, filler}
    this.piers = [];                // collider boxes [minX,minY,maxX,maxY,minZ,maxZ]
    this.barriers = [];             // decks' barrier colliders (the same form)
    this.minimap = [];
    this.minimapClass = [];
    this.minimapLanes = [];
    this.tiers = [];                // ground road surfaces by tier, as triangle ranges of the road buffer (trimUnder)
    this.minors = [];               // minor paths [st, pts, pp], drawn once every carriageway is in segHash (minorRibbons)
  }

  /** Ground surface height / normal (0 / up without a surface). */
  gh(x, z) { return this.surface ? this.surface.heightAt(x, z) : 0; }
  /** Ground height before a cutting (Cutting.js): where a deck, a building or the open ground stands. */
  top(x, z) { return this.surface ? this.surface.topAt(x, z) : 0; }
  /** A point's node in the network (a ramp's gore vertices alias the main road's). */
  nodeKey(p) { return this.alias.get(key(p)) || key(p); }
  gn(x, z) { return this.surface ? this.surface.normalAt(x, z, [0, 1, 0]) : [0, 1, 0]; }
  /** SolidBuf vertex on the ground surface + yOff, with the surface normal. */
  vg(S, x, z, yOff, c, u, w, a) { const n = this.gn(x, z); return S.v(x, this.gh(x, z) + yOff, z, n[0], n[1], n[2], c, u, w, a); }
  quadG(S, p0, p1, p2, p3, yOff, c) { S.quad(this.vg(S, p0[0], p0[1], yOff, c), this.vg(S, p1[0], p1[1], yOff, c), this.vg(S, p2[0], p2[1], yOff, c), this.vg(S, p3[0], p3[1], yOff, c)); }

  /** Parse roads, intersections, raster and ground-road height profiles (-> this.corridors). */
  prepare() {
    this._prepared = true;
    this.indoor = this.rules ? this.indoorRamps() : new Set();
    this.parse(new Set());
    // a way tagged bridge with nothing under it is an ordinary road of its class (sidewalks included): solve the
    // decks once, then parse again with those ways' bridge tags cleared. A bridge that cannot climb over what it
    // crosses within BRIDGE.maxGrade is built on the ground too, and the freeway it crossed rides a deck over it
    // (standard 2.1b): its whole freeway network becomes deck, solved again, and whatever of it lies on the ground
    // is an ordinary road again. A city that has not opted in (bridgeRules) builds every bridge the map tags.
    const ground = this.rules ? this.solveBridges(this.roads, true, true) : new Set(), { flat, raise } = this.rules ? this.swap : (this.swap = { flat: new Set(), raise: new Set() });
    for (const r of flat) ground.add(r);
    if (raise.size) { this.parse(ground, raise); for (const r of this.solveBridges(this.roads, true)) ground.add(r); }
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
      this.cutPlan = planCut(this);
      const d = cutSurface(this, this.cutPlan);
      if (d) {
        this.surface.cut = new CutSurface(d, (x, z) => this.surface.topAt(x, z));
        this.lowKeys = new Set([...this.cutPlan.lowered.values()].flatMap((l) => l.pts.map((p) => this.nodeKey(p))));
        if (this.raster) this.raster.fillPolygon(d.rings, RBIT.ROAD);
        // every other road over it goes across on a deck
        const over = bridgeOver(this, this.surface.cut, this.cutPlan);
        if (over) { this.input = over; this.parse(ground, raise); }
      }
    }
    this.joinEnds(this.roads);
    this.groundProfiles(this.roads);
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
      for (let i = 1; i + 1 < n; i++) inner.add(key(P[i]));
      if (R.st.cls === 'service') continue;
      for (const e of [0, 1]) { const k = key(P[e ? n - 1 : 0]); (ends.get(k) || ends.set(k, []).get(k)).push([R, e]); }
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
    const at = new Map(); // point -> ways through it
    for (const r of this.input) if (r && Array.isArray(r.p)) for (const p of r.p) { const k = key(p), l = at.get(k); if (l) l.push(r); else at.set(k, [r]); }
    for (let grew = true; grew; ) {
      grew = false;
      for (const r of svc) {
        if (out.has(r)) continue;
        const touch = [r.p[0], r.p[r.p.length - 1]].flatMap((p) => at.get(key(p)).filter((q) => q !== r));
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
    const mg = shapeMerges(roads);
    this.alias = mg.alias; this.tnodes = mg.tnodes;
    this.merges = { merges: mg.merges, exits: mg.exits, laneChanges: mg.laneChanges, skipped: mg.skipped };

    // ---- intersections: crossing half-widths per flagged node
    const nodes = new Map();
    for (let ri = 0; ri < roads.length; ri++) {
      const R = roads[ri];
      if (R.st.minor || R.filler) continue;
      R.flags.forEach((f, i) => {
        if (!f) return;
        const k = key(R.pts[i]);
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
        const e = nodes.get(key(R.pts[i]));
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
    this.markBoxes = junctionMarks(roads, nodes, key, this.signals, this.markStyle); // what each approach paints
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
    this.footZones(roads);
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
    for (const R of roads) {
      if (R.bridge || R.st.minor) continue;
      const n0 = R.pts.length;
      const sd = subdivide(R.pts, 5, R.flags.map((f, i) => (f || i === 0 || i === n0 - 1 ? 1 : 0)));
      R.gpts = sd.pts;
      if (!this.surface) continue;
      const pin = sd.flags, n = R.gpts.length;
      const raw = R.gpts.map((p) => this.surface.baseAt(p[0], p[1]));
      const h = raw.slice(), tmp = new Float64Array(n);
      // [1 2 1]/4 relaxation x12 (~12 m sigma) with junction nodes / ends pinned to the terrain
      for (let it = 0; it < 12 && n > 2; it++) {
        for (let i = 0; i < n; i++) tmp[i] = pin[i] || i === 0 || i === n - 1 ? raw[i] : 0.25 * h[i - 1] + 0.5 * h[i] + 0.25 * h[i + 1];
        for (let i = 0; i < n; i++) h[i] = tmp[i];
      }
      R.ghs = h;
      const extra = R.prof ? Math.max(0, ...segEdges(R, prep(R.gpts)).map((e) => Math.max(-e[0], e[1], -e[3], e[4]) - R.st.hw)) : 0;
      this.corridors.push({ pts: R.gpts, hs: h, core: R.st.hw + extra + (R.st.sidewalk || 0) + 3, blend: 8 });
    }
  }

  build() {
    if (!this._prepared) this.prepare();
    const roads = this.roads;
    // ---- bridge deck heights
    this.solveBridges(roads);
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
      const t0 = this.roadBuf.idx.length / 3;
      const apron = st.base === 'service' && !R.bridge ? Math.max(0, ...R.ints.map((q) => q.w || 0)) : 0;
      this.ribbon(pts, pp, R.bridge ? R.hs : null, st, mints, R.bridge ? R.dzone : null, R.prof ? E : null, R.whiteEdge, !R.bridge && !R.filler && st.sidewalk > 0, apron, R.use);
      this.tiers.push({ tier: st.markings ? 2 : 1, rank: (RANK[st.base] || 0) + (st.link ? -0.5 : 0), hw: st.hw, t0, t1: this.roadBuf.idx.length / 3 });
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
      const entry = { pts, pp, st, ints, bridge: R.bridge, hs, hg: R.bridge ? R.hg : null, filler: R.filler, name: R.r.n };
      // with a profile: the distance (m) from the centre line to the carriageway's edge on `side` (+1 right / -1 left)
      if (R.prof) entry.edge = (s, side) => { const [f, eL, eR] = profileAt(R, s); return side > 0 ? f + st.hw + eR : st.hw + eL - f; };
      if (R.prof || R.head || R.tail) Object.assign(entry, this.trafficPath(R, pts, pp, hs));
      this.list.push(entry);
      if (!R.filler) { this.minimap.push(pts.map((p) => [p[0], p[1]])); this.minimapClass.push(st.cls); this.minimapLanes.push(st.lanes); }
    }
    this.minorRibbons();
    for (const d of decks) this.deckStructure(...d);
    const tc = this.roadBuf.idx.length / 3;
    if (this.surface && this.surface.cut) this.walls = cutMeshes(this, this.surface.cut, (x, z) => this.top(x, z));
    this.tiers.push({ tier: 0, t0: tc, t1: this.roadBuf.idx.length / 3 }); // a cutting's floor: under its roads
    const tg = this.roadBuf.idx.length / 3;
    this.gores();
    this.tiers.push({ tier: 1.5, t0: tg, t1: this.roadBuf.idx.length / 3 }); // gores: in the wedge the two roads leave
    this.rails();
  }

  /**
   * One surface on each spot of road (docs/WORLD_STANDARD.md 1.7): where two ground road surfaces lie on each other
   * at the same height, the one that keeps the ground draws there and the other is cut away under it (exactly, along
   * the keeper's triangles), so the two never fight for the pixels: a side street stops at the main road's edge, a
   * ramp at the freeway's, a driveway at the street's, a car park under all of them. The keeper: the higher tier
   * (this.tiers: 2 a road with markings, 1.5 a gore, 1 a road without markings: service road, alley, driveway, shared
   * street; 0 a car park, added by MapWorld, or a cutting's floor), then the higher class (RANK; a ramp below its class), then the wider, then the first drawn.
   * Same height: within TRIM_DY at a corner of either (a deck's foot on a street, decks meeting at a junction on a
   * bridge; a cutting's floor 6 cm under its freeway is left as it is). Run once everything is in the road buffer.
   * How, at load (Atlanta about 0.1 s): the keepers' triangles (a ribbon segment's two as one quad) in a grid, each
   * cell highest first, so a triangle stops looking at the first lower one; a cheap test drops a keeper that is apart
   * or not at its height; what is left of a cut triangle is welded into its outline and ear-clipped (as few
   * triangles as the outline needs, TrimScratch); then the triangles and the corners still used are written into
   * the typed arrays the mesh is built from, the new corners mixed from their triangle's. Returns the triangles cut.
   */
  trimUnder() {
    const B = this.roadBuf, T = this.tiers, I = B.idx, P = B.pos, N = I.length / 3;
    this.trimmed = 0;
    if (!T.length || !N) return 0;
    // who keeps the ground: the higher tier, then the higher class (a ramp below its class), the wider, the first drawn
    const pri = new Float64Array(N).fill(NaN);
    T.forEach((S, i) => pri.fill(S.tier * 1e12 + (S.rank || 0) * 1e10 + Math.round((S.hw || 0) * 100) * 1e5 + (1e5 - i), S.t0, S.t1));
    // (helpers return booleans or write into typed arrays: a double returned from a call V8 does not inline is a new
    // heap object, millions of them here)
    const PL = new Float64Array(6); // triangle planes y = PL[o] + PL[o + 1] x + PL[o + 2] z
    const plane = (t, o) => {
      const a = I[3 * t], b = I[3 * t + 1], c = I[3 * t + 2], ax = P[3 * a], az = P[3 * a + 2], bx = P[3 * b] - ax, bz = P[3 * b + 2] - az, cx = P[3 * c] - ax, cz = P[3 * c + 2] - az;
      const d = bx * cz - bz * cx, ya = P[3 * a + 1];
      if (Math.abs(d) < 1e-9) { PL[o] = ya; PL[o + 1] = PL[o + 2] = 0; return; }
      const dyb = P[3 * b + 1] - ya, dyc = P[3 * c + 1] - ya, gx = (cz * dyb - bz * dyc) / d, gz = (bx * dyc - cx * dyb) / d;
      PL[o] = ya - gx * ax - gz * az; PL[o + 1] = gx; PL[o + 2] = gz;
    };
    // two triangles at one height: within TRIM_DY at a corner of either, or crossing between them (a cutting's floor
    // 6 cm under its road is not)
    const near = (t, u) => {
      plane(t, 0); plane(u, 3);
      let lo = Infinity, hi = -Infinity;
      for (let j = 0; j < 3; j++) {
        let v = I[3 * t + j], d = P[3 * v + 1] - (PL[3] + PL[4] * P[3 * v] + PL[5] * P[3 * v + 2]); if (d < lo) lo = d; if (d > hi) hi = d;
        v = I[3 * u + j]; d = PL[0] + PL[1] * P[3 * v] + PL[2] * P[3 * v + 2] - P[3 * v + 1]; if (d < lo) lo = d; if (d > hi) hi = d;
      }
      return lo < TRIM_DY && hi > -TRIM_DY;
    };
    // cutters: a ribbon's two triangles of one segment as one convex quad where they make one (fewer pieces), else
    // each triangle; quad[t] = 1 + 3 * (A's shared edge) + (t + 1's other corner)
    const same = (v, w) => v === w || Math.abs(P[3 * v] - P[3 * w]) < 1e-6 && Math.abs(P[3 * v + 2] - P[3 * w + 2]) < 1e-6;
    const quadCode = (t) => {
      let oi = -1, n = 0;
      for (let j = 0; j < 3; j++) { const v = I[3 * t + 3 + j]; if (!same(v, I[3 * t]) && !same(v, I[3 * t + 1]) && !same(v, I[3 * t + 2])) { oi = j; n++; } }
      if (n !== 1) return 0;
      for (let e = 0; e < 3; e++) {
        let m = 0; for (let j = 0; j < 3; j++) if (j !== oi && (same(I[3 * t + 3 + j], I[3 * t + e]) || same(I[3 * t + 3 + j], I[3 * t + (e + 1) % 3]))) m++;
        if (m < 2) continue;
        const q = [I[3 * t + e], I[3 * t + 3 + oi], I[3 * t + (e + 1) % 3], I[3 * t + (e + 2) % 3]];
        let sg = 0;
        for (let i = 0; i < 4; i++) {
          const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4];
          const x = (P[3 * b] - P[3 * a]) * (P[3 * c + 2] - P[3 * b + 2]) - (P[3 * b + 2] - P[3 * a + 2]) * (P[3 * c] - P[3 * b]);
          if (Math.abs(x) < 1e-9) continue; if (sg && Math.sign(x) !== sg) return 0; sg = Math.sign(x);
        }
        return 1 + 3 * e + oi;
      }
      return 0;
    };
    const quad = new Uint8Array(N), cut0 = new Int32Array(N); let nc = 0;
    let gx0 = Infinity, gz0 = Infinity, gx1 = -Infinity, gz1 = -Infinity;
    // (each loop's body is a function: V8 optimises a function called often, not the inner loop of a long one)
    const addCutter = (S, t) => {
      if (S.tier && t + 1 < S.t1) quad[t] = quadCode(t);
      cut0[nc++] = t;
      for (let j = 0; j < 3 + (quad[t] ? 3 : 0); j++) { const v = I[3 * t + j]; const x = P[3 * v], z = P[3 * v + 2]; if (x < gx0) gx0 = x; if (x > gx1) gx1 = x; if (z < gz0) gz0 = z; if (z > gz1) gz1 = z; }
      return quad[t] ? t + 1 : t;
    };
    for (const S of T) for (let t = S.t0; t < S.t1; t++) t = addCutter(S, t);
    // the cutters' boxes in a grid of C m cells (counted, then filled); per cell the highest priority in it
    const C = 8, NX = Math.floor((gx1 - gx0) / C) + 1, NZ = Math.floor((gz1 - gz0) / C) + 1;
    const box = new Float64Array(4 * nc), start = new Int32Array(NX * NZ + 1), top = new Float64Array(NX * NZ).fill(-Infinity);
    const count = (k) => {
      const t = cut0[k]; let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (let j = 0; j < 3 + (quad[t] ? 3 : 0); j++) { const v = I[3 * t + j]; const x = P[3 * v], z = P[3 * v + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
      box[4 * k] = x0; box[4 * k + 1] = z0; box[4 * k + 2] = x1; box[4 * k + 3] = z1;
      for (let i = Math.floor((x0 - gx0) / C); i <= Math.floor((x1 - gx0) / C); i++) for (let j = Math.floor((z0 - gz0) / C); j <= Math.floor((z1 - gz0) / C); j++) { const g = i * NZ + j; start[g + 1]++; if (pri[t] > top[g]) top[g] = pri[t]; }
    };
    for (let k = 0; k < nc; k++) count(k);
    for (let g = 0; g < NX * NZ; g++) start[g + 1] += start[g];
    const cell = new Int32Array(start[NX * NZ]), fill = start.slice(0, NX * NZ);
    const place = (k) => { for (let i = Math.floor((box[4 * k] - gx0) / C); i <= Math.floor((box[4 * k + 2] - gx0) / C); i++) for (let j = Math.floor((box[4 * k + 1] - gz0) / C); j <= Math.floor((box[4 * k + 3] - gz0) / C); j++) cell[fill[i * NZ + j]++] = k; };
    for (let k = 0; k < nc; k++) place(k);
    const sortCell = (g) => { // highest priority first (insertion: a cell holds few)
      for (let h = start[g] + 1; h < start[g + 1]; h++) { const k = cell[h], q = pri[cut0[k]]; let m = h; while (m > start[g] && pri[cut0[cell[m - 1]]] < q) { cell[m] = cell[m - 1]; m--; } cell[m] = k; }
    };
    for (let g = 0; g < NX * NZ; g++) if (start[g + 1] - start[g] > 1) sortCell(g);
    const cq = new Float64Array(8); // a cutter's corners (x, z), up to four
    const cutterPoly = (k) => {
      const t = cut0[k], q = quad[t];
      if (!q) { for (let j = 0; j < 3; j++) { const v = I[3 * t + j]; cq[2 * j] = P[3 * v]; cq[2 * j + 1] = P[3 * v + 2]; } return 3; }
      const e = ((q - 1) / 3) | 0, oi = (q - 1) % 3;
      for (let j = 0; j < 4; j++) { const v = j === 1 ? I[3 * t + 3 + oi] : I[3 * t + (e + (j ? j - 1 : 0)) % 3]; cq[2 * j] = P[3 * v]; cq[2 * j + 1] = P[3 * v + 2]; }
      return 4;
    };
    // triangle (a, b, c) and the polygon in cq do not overlap: a line along an edge of one has the other on its far
    // side (within EPS_P: a neighbour sharing an edge is apart)
    const apart = (a, b, c, qn) => {
      const xa = P[3 * a], za = P[3 * a + 2], xb = P[3 * b], zb = P[3 * b + 2], xc = P[3 * c], zc = P[3 * c + 2];
      let o = 0; for (let i = 0; i < qn; i++) { const j = (i + 1) % qn; o += cq[2 * i] * cq[2 * j + 1] - cq[2 * j] * cq[2 * i + 1]; }
      o = Math.sign(o) || 1;
      for (let i = 0; i < qn; i++) { // the triangle outside an edge of the polygon
        const j = (i + 1) % qn, ax = cq[2 * i], az = cq[2 * i + 1], ex = cq[2 * j] - ax, ez = cq[2 * j + 1] - az, lim = EPS_P * Math.sqrt(ex * ex + ez * ez);
        if (o * (ex * (za - az) - ez * (xa - ax)) <= lim && o * (ex * (zb - az) - ez * (xb - ax)) <= lim && o * (ex * (zc - az) - ez * (xc - ax)) <= lim) return true;
      }
      const ot = Math.sign((xb - xa) * (zc - za) - (zb - za) * (xc - xa)) || 1;
      for (let e = 0; e < 3; e++) { // the polygon outside an edge of the triangle
        const ax = e === 0 ? xa : e === 1 ? xb : xc, az = e === 0 ? za : e === 1 ? zb : zc, ex = (e === 0 ? xb : e === 1 ? xc : xa) - ax, ez = (e === 0 ? zb : e === 1 ? zc : za) - az, lim = EPS_P * Math.sqrt(ex * ex + ez * ez);
        let all = true; for (let i = 0; i < qn && all; i++) all = ot * (ex * (cq[2 * i + 1] - az) - ez * (cq[2 * i] - ax)) <= lim;
        if (all) return true;
      }
      return false;
    };
    const K = new TrimScratch(), stamp = new Int32Array(nc).fill(-1), drop = new Uint8Array(N);
    let cand = new Int32Array(64);
    const trimOne = (t) => {
      const p = pri[t], a = I[3 * t], b = I[3 * t + 1], c = I[3 * t + 2];
      const x0 = Math.min(P[3 * a], P[3 * b], P[3 * c]), x1 = Math.max(P[3 * a], P[3 * b], P[3 * c]), z0 = Math.min(P[3 * a + 2], P[3 * b + 2], P[3 * c + 2]), z1 = Math.max(P[3 * a + 2], P[3 * b + 2], P[3 * c + 2]);
      const i0 = Math.floor((x0 - gx0) / C), i1 = Math.floor((x1 - gx0) / C), j0 = Math.floor((z0 - gz0) / C), j1 = Math.floor((z1 - gz0) / C);
      let any = false;
      for (let i = i0; i <= i1 && !any; i++) for (let j = j0; j <= j1; j++) if (top[i * NZ + j] >= p) { any = true; break; }
      if (!any) return; // nothing that could keep this ground lies near
      let n = 0;
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (let h = start[i * NZ + j], e = start[i * NZ + j + 1]; h < e; h++) {
        const k = cell[h]; if (stamp[k] === t) continue; stamp[k] = t;
        const u = cut0[k], q = pri[u];
        if (q < p) break; // the rest of the cell is lower
        // a higher surface; on one ribbon over itself (a tight bend) the earlier piece keeps the ground
        if (q === p && (u >= t || (quad[u] && u + 1 === t))) continue;
        if (!(box[4 * k] < x1 && box[4 * k + 2] > x0 && box[4 * k + 1] < z1 && box[4 * k + 3] > z0)) continue;
        if (apart(a, b, c, cutterPoly(k)) || (!near(t, u) && !(quad[u] && near(t, u + 1)))) continue;
        if (n === cand.length) { const m = new Int32Array(2 * n); m.set(cand); cand = m; }
        cand[n++] = k;
      }
      if (!n) return;
      for (let h = 1; h < n; h++) { const k = cand[h]; let m = h; while (m > 0 && cand[m - 1] > k) { cand[m] = cand[m - 1]; m--; } cand[m] = k; } // in cutter order
      K.begin(P, a, b, c);
      for (let h = 0; h < n && K.alive(); h++) K.subtract(cq, cutterPoly(cand[h]));
      if (!K.hit) return;
      drop[t] = 1; this.trimmed++;
      K.emit(I, a, b, c, B.n);
    };
    for (const S of T) for (let t = S.t0; t < S.t1; t++) trimOne(t);
    if (!this.trimmed) return 0;
    // the triangles left, then only the corners they use (a dropped triangle's own corners go with it), and the new
    // corners mixed from their triangle's: straight into the typed arrays the mesh is built from
    let w = 0; const n3 = I.length;
    for (let k = 0; k < n3; k += 3) if (k >= 3 * N || !drop[k / 3]) { I[w] = I[k]; I[w + 1] = I[k + 1]; I[w + 2] = I[k + 2]; w += 3; }
    I.length = w;
    const n0 = B.n, NV = K.nv, map = new Int32Array(n0 + K.nn / 6).fill(-1); let nv = 0;
    for (let k = 0; k < w; k++) map[I[k]] = 0;
    for (let v = 0; v < map.length; v++) if (map[v] === 0) map[v] = nv++;
    const run = (F, d, v) => { // corners v.. kept in a row, moved down as one block: the next corner to look at
      let e = v + 1; while (e < n0 && map[e] === map[e - 1] + 1) e++;
      F.copyWithin(map[v] * d, v * d, e * d); return e;
    };
    const mix = (F, A, d, v) => {
      const m = map[v], r = 6 * (v - n0), a = NV[r], b = NV[r + 1], c = NV[r + 2], w0 = NV[r + 3], w1 = NV[r + 4], w2 = NV[r + 5];
      for (let j = 0; j < d; j++) F[m * d + j] = w0 * A[a * d + j] + w1 * A[b * d + j] + w2 * A[c * d + j];
    };
    for (let q = 0; q < ATTR_K.length; q++) {
      const A = B[ATTR_K[q]], d = ATTR_N[q], F = new Float32Array(Math.max(n0, nv) * d);
      F.set(A.subarray(0, n0 * d)); // the old corners, converted natively, then moved down over the dropped ones run by run
      for (let v = 0; v < n0;) v = map[v] < 0 || map[v] === v ? v + 1 : run(F, d, v);
      for (let v = n0; v < map.length; v++) if (map[v] >= 0) mix(F, A, d, v);
      B[ATTR_K[q]] = F.length === nv * d ? F : F.subarray(0, nv * d);
      releaseArray(A); // the grown buffer's array: handed back at once
    }
    for (let k = 0; k < w; k++) I[k] = map[I[k]];
    B.n = B.cap = nv;
    return this.trimmed;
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
    const tp = pts.map((p, i) => shift(R, p, pp.s[i], pp.m[i]));
    const th = R.bridge ? hs.slice() : null;
    const joint = (q) => shift(q.R, q.p, q.s, q.R.pp0.m[q.R.pts.findIndex((p) => key(p) === key(q.p))]);
    const ext = (list, node) => list.map((q) => ({ p: q === node ? joint(q) : q.p, h: q === node && !q.R.bridge ? 0 : this.surfaceAt(q.R, q.s, q.p[0], q.p[1]) }));
    const head = R.head ? ext(R.head, R.head[0]) : [], tail = R.tail ? ext(R.tail, R.tail[R.tail.length - 1]) : [];
    return {
      tpts: head.map((q) => q.p).concat(tp, tail.map((q) => q.p)),
      ths: th && head.map((q) => q.h).concat(th, tail.map((q) => q.h)),
    };
  }

  /**
   * Gores (RoadMerges.js): the paved, chevron-painted strip between a ramp and the main road from the nose to where
   * they are GORE_W apart (road material, mode 3: ac across the strip, s from the nose, signed so the chevrons
   * point at oncoming traffic). On a deck: a slab under it and a barrier across its wide end.
   */
  gores() {
    const B = this.roadBuf, S = this.solid;
    this.goreCount = 0;
    for (const R of this.roads) for (const G of R.gores || []) {
      const M = G.pts.map((g) => g.main), deck = M.some((m) => m && m.R.bridge && this.deckClearance(m.R, m.s) > 0.25); // (a deck's foot zone is ground)
      // the ramp side follows the ramp ribbon's own edge (its miter at the bent vertex)
      const rp = R.bridge ? R.dpts : (R.gpts || R.pts), rpp = R.bridge ? R.dpp : prep(rp), at = new Map(rp.map((p, i) => [key(p), i]));
      const row = G.pts.map((g, k) => {
        const c = G.chain.off(g.c, G.side * g.L), i = at.get(key(c)), m = M[k] || M[k - 1];
        const a = G.chain.off(g.c, G.side * G.hw), b = i === undefined ? G.chain.off(g.c, G.side * (g.L - G.hwR)) : [rp[i][0] - rpp.m[i][0] * G.side * G.hwR, rp[i][1] - rpp.m[i][1] * G.side * G.hwR];
        const y = (p) => (deck && m ? this.surfaceAt(m.R, m.s, p[0], p[1]) : this.gh(p[0], p[1])) + 0.05;
        return { a, b, ya: y(a), yb: y(b), w: Math.hypot(b[0] - a[0], b[1] - a[1]), s: G.merge ? g.x : -g.x };
      });
      for (let k = 0; k + 1 < row.length; k++) {
        const q = row[k], r = row[k + 1];
        const v = (p, y, ac, o) => B.v(p[0], y, p[1], ac, o.s, o.w / 2, 0, 0, 0, 3, 0, 0, 0, 0, deck ? null : this.gn(p[0], p[1]));
        const a0 = v(q.a, q.ya, -q.w / 2, q), b0 = v(q.b, q.yb, q.w / 2, q), a1 = v(r.a, r.ya, -r.w / 2, r), b1 = v(r.b, r.yb, r.w / 2, r);
        upTri(B, a0, a1, b0); upTri(B, b0, a1, b1);
        const mid = (o) => [(o.a[0] + o.b[0]) / 2, (o.a[1] + o.b[1]) / 2];
        const seg = { ax: mid(q)[0], az: mid(q)[1], bx: mid(r)[0], bz: mid(r)[1], ha: (q.ya + q.yb) / 2, hb: (r.ya + r.yb) / 2, hw: Math.max(q.w, r.w) / 2, ext: 0.3, road: R };
        if (deck) {
          this.deckHash.add({ ...seg, hw: seg.hw + 0.1 });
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
        lineBoxes(fore(o.a), fore(o.b), [nx * f, nz * f], (x, z, u) => [y0, o.ya + (o.yb - o.ya) * u + top], this.barriers);
      }
      this.goreCount++;
    }
  }

  // ---------------------------------------------------------------- carriageway ribbon
  /**
   * E: segEdges (null: +-hw); white: [[s0, s1]] where the left edge line is white (a gore beside it); kerb: a kerbed
   * street (its gutter pan); apron: a driveway's concrete apron this deep past each junction's edge (m, its sidewalk);
   * use: the road's own marks (RoadMarkings.js laneUse).
   */
  ribbon(pts, pp, hs, st, ints, zone = null, E = null, white = null, kerb = false, apron = 0, use = 0) {
    const B = this.roadBuf, n = pts.length;
    const lanes = st.lanes, ow = st.oneway ? 1 : 0, mode = st.markings, hw = st.hw, pw = st.parkW, sh = st.sh;
    const yBase = 0.05;
    let ip = 0;
    for (let i = 0; i < n - 1; i++) {
      const s0 = pp.s[i], s1 = pp.s[i + 1];
      while (ip < ints.length && ints[ip].s < s0 - 1e-6) ip++;
      // previous intersection: last with s <= s0; next: first with s >= s1
      let prev = null, next = null;
      for (let q = ints.length - 1; q >= 0; q--) if (ints[q].s <= s0 + 1e-6) { prev = ints[q]; break; }
      for (let q = 0; q < ints.length; q++) if (ints[q].s >= s1 - 1e-6) { next = ints[q]; break; }
      const sp = prev ? prev.s : -1e5, rp = prev ? prev.r : 0, sn = next ? next.s : 1e5, rn = next ? next.r : 0;
      const a = pts[i], b = pts[i + 1], ma = pp.m[i], mb = pp.m[i + 1], e = E ? E[i] : null;
      const lA = e ? e[0] : -hw, rA = e ? e[1] : hw, lB = e ? e[3] : -hw, rB = e ? e[4] : hw;
      const P0 = [a[0] + ma[0] * lA, a[1] + ma[1] * lA], P1 = [a[0] + ma[0] * rA, a[1] + ma[1] * rA];
      const P2 = [b[0] + mb[0] * lB, b[1] + mb[1] * lB], P3 = [b[0] + mb[0] * rB, b[1] + mb[1] * rB];
      // profile: ac runs over the lane frame (its shift removed); [eR, eL, white]: the carriageway beyond the frame
      // flags (RoadMaterial.js): 1 white left edge, 2 kerbed street (gutter pan, drains), 4 bridge deck (joints), 8 x a
      // driveway's apron depth in decimetres
      const wh = white && white.some(([w0, w1]) => (s0 + s1) / 2 > w0 && (s0 + s1) / 2 < w1) ? 1 : 0;
      const flags = wh + (kerb ? 2 : 0) + (hs && !(zone && (zone[i] || zone[i + 1])) ? 4 : 0) + 8 * Math.round(apron * 10);
      const fA = e ? e[2] : 0, fB = e ? e[5] : 0;
      const xA = [e ? rA - fA - hw : 0, e ? fA - lA - hw : 0, flags], xB = [e ? rB - fB - hw : 0, e ? fB - lB - hw : 0, flags];
      const x4 = [(next && next.a) || 0, (prev && prev.b) || 0, use]; // the marks (RoadMarkings.js)
      // decks: flat cross-section at the solved deck height; ground roads: sampled from the ground
      // surface (whose road corridors are flattened to the centre-line profile) so it never pokes through;
      // a deck's ramp-foot zone (zone[k]) is ground too, ZONE_LIFT above the street it runs over
      const flat = (k) => hs && !(zone && zone[k]);
      const yv = (P, k) => (flat(k) ? hs[k] : hs ? this.top(P[0], P[1]) + ZONE_LIFT : this.gh(P[0], P[1])) + yBase;
      const nv = (P, k) => (flat(k) ? null : this.gn(P[0], P[1]));
      const v0 = B.v(P0[0], yv(P0, i), P0[1], lA - fA, s0, hw, pw, lanes, ow, mode, sp, rp, sn, rn, nv(P0, i), xA, sh, x4);
      const v1 = B.v(P1[0], yv(P1, i), P1[1], rA - fA, s0, hw, pw, lanes, ow, mode, sp, rp, sn, rn, nv(P1, i), xA, sh, x4);
      const v2 = B.v(P2[0], yv(P2, i + 1), P2[1], lB - fB, s1, hw, pw, lanes, ow, mode, sp, rp, sn, rn, nv(P2, i + 1), xB, sh, x4);
      const v3 = B.v(P3[0], yv(P3, i + 1), P3[1], rB - fB, s1, hw, pw, lanes, ow, mode, sp, rp, sn, rn, nv(P3, i + 1), xB, sh, x4);
      upTri(B, v0, v2, v1); upTri(B, v1, v2, v3);
    }
  }

  // ---------------------------------------------------------------- sidewalks with kerbs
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
    const hw = st.hw, L = pp.L, step = 1, main = sw >= ROAD.secondary.walk;
    for (const side of [-1, 1]) {
      const cuts = this.sidewalkCuts(R, side);
      // per metre: 1 sidewalk, 2 a driveway or alley crossing it, 0 neither (a junction's cut, a road, water)
      const at = [];
      for (let s = 0; s <= L + 1e-6; s += step) {
        const sq = Math.min(s, L), [x, z, dx, dz] = samplePolyline(pts, pp, sq);
        const nx = -dz * side, nz = dx * side;
        let k = cuts.some(([a, b]) => s > a && s < b) ? 0 : 1;
        if (k && this.raster) {
          for (const off of [hw + 0.9, hw + sw - 0.3]) {
            const v = this.raster.get(x + nx * off, z + nz * off);
            if (v & (RBIT.ROAD | RBIT.WATER)) { k = 0; break; }
          }
        }
        if (k && this.driveAt(pts, pp, sq, side, hw, sw)) k = 2;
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
  driveAt(pts, pp, s, side, hw, sw) {
    const [x, z, dx, dz] = samplePolyline(pts, pp, s), nx = -dz * side, nz = dx * side;
    let n = 0;
    for (const off of [hw + 0.15, hw + 0.3 + (sw - 0.3) / 2]) {
      let hit = false;
      this.svcHash.forEachNear(x + nx * off, z + nz * off, 0, (sg) => { const ex = sg.bx - sg.ax, ez = sg.bz - sg.az; if (Math.abs(ex * dx + ez * dz) < 0.87 * Math.hypot(ex, ez)) hit = true; });
      if (hit) n++;
    }
    return n === 2;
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
    const extOf = (sb, qq) => sb.map((p, i) => {
      const m = qq.m[i], ml = Math.hypot(m[0], m[1]) || 1;
      return this.frontage(p[0], p[1], m[0] / ml * side, m[1] / ml * side, (hw + sw) * ml) / ml;
    });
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
    const S = this.walk, K = GROUND.kerb;
    const yTop = K.h, yRoad = 0.04, ar = K.arris, kerbW = K.w;
    const kerbC = [0.82, 0.81, 0.78], walkC = [0.72, 0.71, 0.68], faceC = [0.75, 0.74, 0.71];
    const n = sub.length;
    const off = (i, d) => [sub[i][0] + q.m[i][0] * d * side, sub[i][1] + q.m[i][1] * d * side];
    const G = (p) => this.gh(p[0], p[1]);
    // a vertex y over the ground at p; uv in metres (/ 6 as SolidBuf(6)); [to the kerb line, to the frontage]
    const V = (p, y, nr, c, u, w, kd = 0, fd = 0) => { const N = nr || this.gn(p[0], p[1]); return S.v(p[0], G(p) + y, p[1], N[0], N[1], N[2], c, u / 6, w / 6, [kd, fd]); };
    const kind = main ? WALK.main : 0;
    for (let i = 0; i < n - 1; i++) {
      const sA = a + q.s[i], sB = a + q.s[i + 1], wA = ext[i] - hw, wB = ext[i + 1] - hw;
      const i0 = off(i, hw), i1 = off(i + 1, hw), r0 = off(i, hw + ar), r1 = off(i + 1, hw + ar);
      const k0 = off(i, hw + kerbW), k1 = off(i + 1, hw + kerbW), o0 = off(i, ext[i]), o1 = off(i + 1, ext[i + 1]);
      // faces toward the road (fn) and the frontage; the arris rolls from the face's normal to the top's
      const dx = sub[i + 1][0] - sub[i][0], dz = sub[i + 1][1] - sub[i][1], l = Math.hypot(dx, dz) || 1;
      const fn = [dz / l * side, 0, -dx / l * side], bn = [-fn[0], 0, -fn[2]], up = null; // tops: the ground's normal
      const r1n = [fn[0] * 0.92, 0.38, fn[2] * 0.92], r2n = [fn[0] * 0.38, 0.92, fn[2] * 0.38];
      // kerb top (a tone per stone) and walk
      const kt = 0.97 + 0.06 * hash01(i0[0], i0[1]), kc = kerbC.map((v) => v * kt);
      S.tag(kind);
      S.quad(V(r0, yTop, up, kc, sA, ar, ar, wA - ar), V(r1, yTop, up, kc, sB, ar, ar, wB - ar), V(k1, yTop, up, kc, sB, kerbW, kerbW, wB - kerbW), V(k0, yTop, up, kc, sA, kerbW, kerbW, wA - kerbW));
      S.quad(V(k0, yTop, up, walkC, sA, kerbW, kerbW, wA - kerbW), V(k1, yTop, up, walkC, sB, kerbW, kerbW, wB - kerbW), V(o1, yTop, up, walkC, sB, wB, wB, 0), V(o0, yTop, up, walkC, sA, wA, wA, 0));
      // kerb face, arris, back face
      S.tag(WALK.face + kind);
      S.quad(V(i0, yRoad, fn, KERB_FOOT, sA, yRoad), V(i1, yRoad, fn, KERB_FOOT, sB, yRoad), V(i1, yTop - ar, fn, faceC, sB, yTop - ar), V(i0, yTop - ar, fn, faceC, sA, yTop - ar));
      S.quad(V(i0, yTop - ar, r1n, faceC, sA, yTop - ar), V(i1, yTop - ar, r1n, faceC, sB, yTop - ar), V(r1, yTop, r2n, kc, sB, yTop), V(r0, yTop, r2n, kc, sA, yTop));
      S.quad(V(o0, -0.4, bn, faceC, sA, -0.4, wA, 0), V(o1, -0.4, bn, faceC, sB, -0.4, wB, 0), V(o1, yTop, bn, faceC, sB, yTop, wB, 0), V(o0, yTop, bn, faceC, sA, yTop, wA, 0));
    }
    // end caps (not where a corner patch continues the paving)
    S.tag(WALK.face + kind);
    for (const i of [0, n - 1]) {
      if (i === 0 ? !capA : !capB) continue;
      const i0 = off(i, hw), o0 = off(i, ext[i]), w = ext[i] - hw;
      const d = i === 0 ? q.d[0] : q.d[q.d.length - 1], sg = i === 0 ? -1 : 1, nr = [d[0] * sg, 0, d[1] * sg];
      S.quad(V(i0, yRoad, nr, faceC, 0, yRoad), V(o0, yRoad, nr, faceC, w, yRoad), V(o0, yTop, nr, faceC, w, yTop), V(i0, yTop, nr, faceC, 0, yTop));
    }
    S.tag(); // no longer the faces (the detail) on the shared buffer
    if (this.raster) {
      for (let i = 0; i < n - 1; i++) {
        const i0 = off(i, hw), i1 = off(i + 1, hw), o0 = off(i, ext[i]), o1 = off(i + 1, ext[i + 1]);
        this.raster.fillPolygon([[i0, i1, o1, o0]], RBIT.SIDEWALK);
      }
    }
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
    if (A.R === B.R && A.dir === B.dir) return;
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
    setCut(A.R, A.s, sideA, A.dir, tSA); setCut(B.R, B.s, sideB, B.dir, tSB);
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
    if (this.raster) this.raster.fillPolygon([P2], RBIT.SIDEWALK);
    this.cornerCount++;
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
          const c = `${i},${k}`, l = this.roofGrid.get(c); if (l) l.push(b); else this.roofGrid.set(c, [b]);
        }
      }
    }
    let h = 0;
    for (const b of this.roofGrid.get(`${Math.floor(x / 64)},${Math.floor(z / 64)}`) || []) if ((b.h || 0) > h && pointInPoly(x, z, b.p, b.hl)) h = b.h;
    return h;
  }

  /**
   * Arc lengths along a bridge piece where a street, track or low roof under it begins and ends (0.5 to 1.5 m
   * outside), so the deck has a vertex there: it is level over what it crosses and climbs from the edge, not from the
   * vertex before (which could be 18 m back, a climb several times the grade near a ramp foot).
   */
  crossingCuts(R, rails) { // not on ramps (R.st.link): a vertex there broke the merge lanes (test/road-merges.mjs)
    const nm = R.r.n || '', L = R.pp0.L, cuts = [];
    for (let s = 0, was = false; s <= L; s += 1) {
      const [x, z] = samplePolyline(R.pts, R.pp0, s);
      let hit = false;
      this.footStreets.forEachNear(x, z, 0, (sg, t, lat) => { if (Math.abs(lat) <= sg.hw && !(nm && sg.road.r.n === nm)) hit = true; });
      if (!hit) rails.forEachNear(x, z, 0, (sg, t, lat) => { if (Math.abs(lat) <= sg.hw) hit = true; });
      if (!hit) { const roof = this.roofAt(x, z); hit = roof > 0 && roof <= BRIDGE.lowRoof; }
      if (s > 0 && hit !== was) cuts.push(hit ? s - 1.5 : s + 0.5);
      was = hit;
    }
    return cuts.filter((c) => c > 0.5 && c < L - 0.5);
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
      const k = this.alias.get(key(p)) || key(p); // a ramp's gore vertices share the main road's deck height
      let i = nodeIdx.get(k);
      if (i === undefined) { i = nodes.length; nodeIdx.set(k, i); nodes.push({ p, adj: [], target: -Infinity, grounded: false, g: 0 }); }
      return i;
    };
    const B = roads.filter((R) => R.bridge);
    // a deck vertex a street shares (a ramp meeting a street at grade, as a raised freeway's ramp may) is on the ground
    const atGrade = new Set(roads.filter((Q) => !Q.bridge && !Q.st.minor && !Q.st.link && !/^(motorway|trunk)/.test(Q.st.cls)).flatMap((Q) => Q.pts.map(key)));
    const onGround = new Set(roads.filter((Q) => !Q.bridge).flatMap((Q) => Q.pts.map(key)));
    for (const R of B) {
      // the deck is subdivided finely inside a ramp-foot zone (footZones), with a vertex exactly where the zone
      // ends, so the climb starts at the carriageway edge
      const sd = subdivideDeck(R.pts, R.flags, R.pp0, R.zone, R.st.link ? [] : this.crossingCuts(R, rails));
      R.dpts = sd.pts; R.dflags = sd.flags; R.ds = sd.s;
      const L = R.pp0.L;
      R.dzone = R.ds.map((s) => (R.zone[0] > 0 && s <= R.zone[0] + 1e-6) || (R.zone[1] > 0 && s >= L - R.zone[1] - 1e-6));
      R.wet = R.dpts.some((p) => this.isWater(p[0], p[1]));
      R.dn = R.dpts.map((p) => nodeOf(p)); R.dnSet = new Set(R.dn);
      R.dpts.forEach((p, i) => {
        // absolute heights: ground under the node (0 over the bay, as before). build() runs after the corridors
        // flattened the surface, so this is the ground the mesh ends up at.
        // over a cutting a deck stands at street level, unless it lands on the lowered freeway (a ramp's bridge)
        nodes[R.dn[i]].g = this.isWater(p[0], p[1]) ? 0 : this.lowKeys && !this.lowKeys.has(this.nodeKey(p)) ? this.top(p[0], p[1]) : this.gh(p[0], p[1]);
        if (i > 0) {
          const L = Math.hypot(p[0] - R.dpts[i - 1][0], p[1] - R.dpts[i - 1][1]);
          nodes[R.dn[i]].adj.push([R.dn[i - 1], L, 1]); nodes[R.dn[i - 1]].adj.push([R.dn[i], L, 1]); // [node, length, grade multiplier]
        }
      });
      if (R.gend[0]) nodes[R.dn[0]].grounded = true;
      if (R.gend[1]) nodes[R.dn[R.dn.length - 1]].grounded = true;
      R.dpts.forEach((p, i) => { if (i && i < R.dn.length - 1 && atGrade.has(key(p))) nodes[R.dn[i]].grounded = true; });
      R.dpts.forEach((p, i) => { if (onGround.has(key(p))) nodes[R.dn[i]].street = true; }); // (a ground road meets it: easeChains)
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
      R.dpts.forEach((p, i) => {
        const nd = nodes[R.dn[i]];
        nd.target = Math.max(nd.target, nd.g + (this.isWater(p[0], p[1]) && !this.bascule ? (motor ? 44 + 8 * ly : 14) : base));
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
    const decks = new SegmentHash(32);
    // what a street, service road or track under (x, z) needs: [[way, need]] in `on` (a bridge can swap with these);
    // returns the need of what it cannot swap with (a lower deck, a roof: R.hard)
    const under = (R, x, z, s, exA, exB, on) => {
      const nm = R.r.n || '', ly = R.r.ly || 1, d = deckDepth(R);
      const ex = s < exA || s > exB, street = !/^(motorway|trunk)/.test(R.st.cls) && !R.st.link;
      let need = -Infinity;
      // (a street's deck over a cutting is a street deck's depth, a trunk's too: the cutting is cut for it, CUT.depth)
      // near a grounded end only a freeway under a street's deck counts (a street never lands on a freeway; with
      // cuttings, any freeway or ramp passing under a street's deck, not ending there: it is lowered); a freeway's paving
      // stops at its way's end (the way going on from it is a segment of its own)
      streets.forEachNear(x, z, 0, (sg, tt, lat) => { if ((!ex || (((street && sg.road.st.cls === 'motorway') || (this.cut && !isFreeway(R.src) && isFreeway(sg.road.src) && !sg.road.pts.some((p, i, P) => (i === 0 || i === P.length - 1) && Math.hypot(p[0] - x, p[1] - z) < 15))) && pastEnd(sg, x, z) <= 0.5)) && Math.abs(lat) <= sg.hw && !(nm && sg.road.r.n === nm)) on.push([sg.road.src, this.gh(x, z) + (sg.road.st.base === 'service' ? CL.service : CL.road) + (this.cut && !isFreeway(R.src) && isFreeway(sg.road.src) ? DEPTH.other : d)]); });
      if (ex) return -Infinity;
      decks.forEachNear(x, z, 0, (sg, t, lat) => { if (Math.abs(lat) <= sg.hw && sg.ly < ly && !sg.road.dn.some((d) => R.dnSet.has(d))) need = Math.max(need, sg.ha + (sg.hb - sg.ha) * t + CL.road); });
      rails.forEachNear(x, z, 0, (sg, t, lat) => { if (Math.abs(lat) <= sg.hw) on.push([sg.r, this.gh(x, z) + CL.rail + d]); });
      const roof = this.roofAt(x, z);
      if (roof > 0 && roof <= BRIDGE.lowRoof) need = Math.max(need, this.gh(x, z) + roof + CL.roof);
      if (need > -Infinity) R.hard = true;
      return need + d;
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
    const lift = (probe) => {
      if (!this.rules) return; // not opted in: what passes under does not lift a deck over its mapped layer
      for (const R of B) {
        const Lp = R.pp0.L;
        const exA = R.gend[0] ? R.zone[0] + 30 : -1, exB = R.gend[1] ? Lp - R.zone[1] - 30 : Lp + 1;
        for (let i = 0; i + 1 < R.dpts.length; i++) {
          const a = R.dpts[i], b = R.dpts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (L < 1e-6) continue;
          let gm = 1;
          for (const e of nodes[R.dn[i]].adj) if (e[0] === R.dn[i + 1]) gm = e[2] || 1;
          const n = Math.max(1, Math.ceil(L / 3 - 1e-6)); // (a whole 6 m between two crossing cuts is 2 at any origin)
          for (let k = 0; k <= n; k++) {
            const t = k / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
            // both ends of the segment over the crossing get the full bound: the deck is level over what it crosses
            const on = [];
            let need = under(R, x, z, R.ds[i] + L * t, exA, exB, on);
            if (probe) {
              const c = comp.get(R), street = !isFreeway(R.src);
              for (const [w, v] of on) {
                // a city with cuttings lowers the freeway under a street's deck instead (standard 2.1c)
                if (this.cut && street && isFreeway(w)) { this.cutReq.push({ w, x, z, ext: R.st.hw + 3 }); continue; }
                c.all.add(w); if (v > need && v > Math.max(reach[R.dn[i]], reach[R.dn[i + 1]]) + 0.05) c.cant.add(w);
              }
              continue;
            }
            for (const [, v] of on) need = Math.max(need, v);
            if (need > clear[R.dn[i]]) clear[R.dn[i]] = need;
            if (need > clear[R.dn[i + 1]]) clear[R.dn[i + 1]] = need;
          }
        }
      }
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
      const pt = new Map(), H = new SegmentHash(32), k = (p) => this.alias.get(key(p)) || key(p);
      const F = roads.filter((R) => isFreeway(R.src) && !wet(R.src));
      for (const R of F) {
        for (const p of R.pts) { const l = pt.get(k(p)); if (l) { for (const q of l) link(q, R.src); l.push(R.src); } else pt.set(k(p), [R.src]); }
        for (let i = 0; i + 1 < R.pts.length; i++) H.add({ ax: R.pts[i][0], az: R.pts[i][1], bx: R.pts[i + 1][0], bz: R.pts[i + 1][1], hw: R.st.hw + 2, r: R.src });
      }
      for (const R of F) if (R.st.link) for (const p of [R.pts[0], R.pts[R.pts.length - 1]]) H.forEachNear(p[0], p[1], 0, (sg, t, lat) => { if (Math.abs(lat) <= sg.hw) link(R.src, sg.r); });
      const grow = (seeds, keep = new Set()) => { // the raised network: freeway ways within BRIDGE.raiseReach along it of a seed, and their ramps (not those in keep)
        const d = new Map(), heap = [...seeds].filter((r) => !wet(r) && !keep.has(r)).map((r) => [0, r]);
        while (heap.length) {
          heap.sort((a, b) => b[0] - a[0]);
          const [dr, r] = heap.pop();
          if (d.has(r)) continue;
          d.set(r, dr); raise.add(r);
          const len = r.p.reduce((L, p, i) => L + (i ? Math.hypot(p[0] - r.p[i - 1][0], p[1] - r.p[i - 1][1]) : 0), 0);
          // a ramp of a raised way is raised with it (a ramp on the ground would pin the deck at its gore)
          for (const q of adj.get(r) || []) if (!d.has(q) && !keep.has(q) && (dr + len <= BRIDGE.raiseReach || /_link$/.test(q.c))) heap.push([dr + len, q]);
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
    const stack = () => { // false when no deck had to rise
      if (!B.some((R) => (R.r.ly || 1) !== 1)) return false;
      decks.segs.length = 0; decks.cells.clear();
      for (const R of B) for (let i = 0; i + 1 < R.dpts.length; i++) decks.add({ ax: R.dpts[i][0], az: R.dpts[i][1], bx: R.dpts[i + 1][0], bz: R.dpts[i + 1][1], ha: h[R.dn[i]], hb: h[R.dn[i + 1]], hw: R.st.hw, ly: R.r.ly || 1, road: R });
      return lift();
    };
    for (let pass = 0; pass < 3 && stack(); pass++);
    // a deck between two things it passes over does not sag between them (standard 2.4): along each chain of pieces
    // joined end to end (at a node no third piece touches) it comes down from each high point at no more than the
    // grade, so it touches down between them only where the gap is long enough, and stays level where it cannot;
    // grounded and held nodes break a chain
    const touch = new Map();
    for (const R of B) for (const i of R.dnSet) touch.set(i, (touch.get(i) || 0) + 1);
    const endAt = new Map();
    for (const R of B) for (const i of [R.dn[0], R.dn[R.dn.length - 1]]) { const l = endAt.get(i); if (l) l.push(R); else endAt.set(i, [R]); }
    const next = (R, i) => { const l = endAt.get(i); return touch.get(i) === 2 && l && l.length === 2 && l[0] !== l[1] ? (l[0] === R ? l[1] : l[0]) : null; };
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
    // a chain end that touches nothing else and is not on the ground (where the map's box cuts the way) keeps the
    // chain's height to the edge instead of diving to the ground
    const bx = this.bounds, cut = (p) => bx && Math.min(p[0] - bx.minX, bx.maxX - p[0], p[1] - bx.minZ, bx.maxZ - p[1]) < 3;
    const free = chains.map((d) => [d[0], d[d.length - 1]].filter((i) => touch.get(i) === 1 && !nodes[i].grounded && !fixed[i] && cut(nodes[i].p)));
    const fill = () => { // a chain raised where it shares nodes with another (a ramp's gore on the main road) moves the other: again
      if (!this.rules) return false; // not opted in: no sag rule, a deck keeps its own heights
      chains.forEach((d, c) => { if (free[c].length) { const top = Math.max(...d.map((i) => h[i])); for (const i of free[c]) h[i] = top; } });
      for (let pass = 0, moved = true; pass < 4 && moved; pass++) {
        moved = false;
        for (const d of chains) {
          const n = d.length, hard = (k) => nodes[d[k]].grounded || fixed[d[k]];
          const len = (k) => { const a = nodes[d[k]].p, b = nodes[d[k + 1]].p; return Math.hypot(b[0] - a[0], b[1] - a[1]); };
          const L = new Float64Array(n), Rr = new Float64Array(n);
          for (let k = 0; k < n; k++) L[k] = k && !hard(k) ? Math.max(h[d[k]], L[k - 1] - grade * len(k - 1)) : h[d[k]];
          for (let k = n - 1; k >= 0; k--) Rr[k] = k < n - 1 && !hard(k) ? Math.max(h[d[k]], Rr[k + 1] - grade * len(k)) : h[d[k]];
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
    // dry run (prepare): the pieces that lie on the ground along their whole length, built as ordinary roads
    if (dry) return new Set(B.filter((R) => !R.wet && R.dn.every((i) => h[i] - nodes[i].g < 0.25)).map((R) => R.src));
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
    const ease =this.rules ? this.easeChains(chains, nodes, h, fixed, need.map((v, i) => (v > -Infinity ? v : clear[i] - 0.2)), B) : new Map();
    for (const R of B) {
      R.hs = R.dn.map((i) => h[i]);
      R.hg = R.dn.map((i) => nodes[i].g);
      if (ease.size) { // the eased curves' vertices between the nodes
        const P = [R.dpts[0]], F = [R.dflags[0]], S = [R.ds[0]], Z = [R.dzone[0]], H = [R.hs[0]], G = [R.hg[0]];
        for (let k = 0; k + 1 < R.dn.length; k++) {
          const a = R.dpts[k], b = R.dpts[k + 1];
          for (const [t, y] of ease.get(`${R.dn[k]},${R.dn[k + 1]}`) || []) {
            P.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); F.push(0); S.push(R.ds[k] + (R.ds[k + 1] - R.ds[k]) * t);
            Z.push(R.dzone[k] && R.dzone[k + 1]); H.push(y); G.push(R.hg[k] + (R.hg[k + 1] - R.hg[k]) * t);
          }
          P.push(b); F.push(R.dflags[k + 1]); S.push(R.ds[k + 1]); Z.push(R.dzone[k + 1]); H.push(R.hs[k + 1]); G.push(R.hg[k + 1]);
        }
        Object.assign(R, { dpts: P, dflags: F, ds: S, dzone: Z, hs: H, hg: G });
      }
      const [J0, J1] = R.join, w = R.st.hw + (R.prof ? Math.max(...[profileAt(R, 0, 1), profileAt(R, R.ds[R.ds.length - 1], -1)].map(([f, eL, eR]) => Math.max(0, eL, eR) + Math.abs(f))) : 0);
      const M = R.fmit.length ? R.ds.map((v) => { const f = R.fmit.find(([fs]) => Math.abs(fs - v) < 1e-3); return f ? f[1] : null; }) : null;
      const pp = R.dpp = prep(R.dpts, J0 ? [-J0.dx, -J0.dz] : R.lean[0], J1 ? [J1.dx, J1.dz] : R.lean[1], w, M);
      R.dints = [];
      R.dflags.forEach((f, i) => { if (f) { const it = R.ints.find((q) => q.i !== undefined && R.pts[q.i] === R.dpts[i]); if (it) R.dints.push({ s: pp.s[i], r: it.r }); } });
      const E = segEdges(R, pp);
      for (let i = 0; i < R.dpts.length - 1; i++) {
        // a ramp-foot zone is street, not deck (segHash, in build()), unless it spans a cutting (anywhere across it: one
        // side over the cutting's edge is a hole in a street)
        const g = carriageway(R.dpts, pp, E, i, R.st.hw), gx = g.bx - g.ax, gz = g.bz - g.az, gl = Math.hypot(gx, gz) || 1;
        if (R.dzone[i] && R.dzone[i + 1] && !(this.cut && [0, 0.5, 1].some((f) => [-1, 0, 1].some((k) => R.hs[i] - this.gh(g.ax + gx * f - (gz / gl) * k * g.hw, g.az + gz * f + (gx / gl) * k * g.hw) > 1)))) continue;
        // q: the drawn quad, read by deckTop; ext reaches its corners past the ends (a bend's outer wedge)
        const q = segQuad(R.dpts, pp, E, i, R.st.hw), past = (p, o, k) => (k * ((p[0] - o[0]) * gx + (p[1] - o[1]) * gz)) / gl;
        const ext = Math.max(0.6, past(q[0], [g.ax, g.az], -1), past(q[1], [g.ax, g.az], -1), past(q[2], [g.bx, g.bz], 1), past(q[3], [g.bx, g.bz], 1));
        this.deckHash.add({ ...g, ha: R.hs[i] + 0.05, hb: R.hs[i + 1] + 0.05, hw: g.hw - 0.1, ext, road: R, q });
      }
    }
    this.bridgeCount = B.length;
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
   * is too steep or high: whichever leaves the smaller change of grade over a car length). The free nodes get their
   * eased height in h; returns Map(`${i},${j}` -> [[t, height]]): the vertices to add between consecutive nodes i and j
   * (the curve to within 3 mm).
   */
  easeChains(chains, nodes, h, fixed, low, B) {
    const { step, len } = BRIDGE.ease, out = new Map(), done = new Map(), links = new Set(), seg = new Map(), laid = new SegmentHash(16); // done: node -> the chain that rounded it
    // seg: the piece between two nodes and their places in it (the length between them along the deck drawn: a merge's
    // lane frame puts a node's own point metres off it)
    for (const R of B) R.dn.forEach((i, k) => { if (R.st.link) links.add(i); if (k) seg.set(`${R.dn[k - 1]},${i}`, [R, k - 1, k]).set(`${i},${R.dn[k - 1]}`, [R, k, k - 1]); });
    const along = (j, i, t) => { // the deck drawn a share t of the way from node j to node i: [x, z, its paved half width, the length from j to i, the piece, the place on it]
      const [R, a, b] = seg.get(`${j},${i}`), p = R.dpts[a], q = R.dpts[b], [f, eL, eR] = R.prof ? profileAt(R, R.ds[a] + (R.ds[b] - R.ds[a]) * t) : [0, 0, 0];
      const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1;
      return [p[0] + dx * t, p[1] + dz * t, R.st.hw + Math.max(0, eL, eR) + Math.abs(f), Math.abs(R.ds[b] - R.ds[a]), R, R.ds[a] + (R.ds[b] - R.ds[a]) * t];
    };
    // a fork's trunk (solveBridges, R.join) is one chain
    const D = chains.map((d) => d.slice()), endOf = (d, e) => {
      const g = seg.get(e ? `${d[d.length - 1]},${d[d.length - 2]}` : `${d[0]},${d[1]}`);
      return g && (g[1] === 0 ? g[0].end[0] : g[1] === g[0].dn.length - 1 ? g[0].end[1] : null);
    };
    for (let more = true; more;) {
      more = false;
      const at = new Map(); // a piece's end -> [its chain, the chain's end]
      D.forEach((d, c) => { if (d.length > 1) for (const e of [0, 1]) { const E = endOf(d, e); if (E) at.set(E, [c, e]); } });
      for (const [E, [c, e]] of at) {
        const o = E.R.join[E.e] && at.get(E.R.join[E.e]);
        if (!o || o[0] === c) continue;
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
    const low0 = (i) => nodes[i].grounded || h[i] < nodes[i].g + 0.01; // on the ground
    for (const d of D.filter((d) => d.length).sort((a, b) => b.length - a.length)) { // longest first: a main line before what joins or runs beside it
      const n = d.length;
      if (n < 3 && !(n === 2 && (low0(d[0]) || low0(d[1])))) continue; // (one piece: only its foot to round)
      const s = [], P = [], pin = [], lb = [], node = [], O = [];
      const put = (x, v, p, b, o = null) => { s.push(x); P.push(v); pin.push(p); lb.push(Math.min(b, v)); O.push(o); };
      if (low0(d[0])) for (let e = 2; e >= 1; e--) put(-e * step, h[d[0]], 1, -Infinity);
      let at = 0;
      for (let k = 0; k < n; k++) {
        // (on the ground inside a chain where no street meets it, a deck that lands between two bridges: rounded over)
        const i = d[k], nd = nodes[i], hard = k === 0 || k === n - 1 || (low0(i) && (nd.zone || nd.street)) || (fixed[i] && !nd.grounded) || done.has(i) ? 1 : 0;
        if (k) {
          const j = d[k - 1], L = along(j, i, 0)[3], m = Math.max(1, Math.round(L / step));
          if (L < 0.05) { node.push(s.length - 1); pin[s.length - 1] |= hard; continue; } // (a node on the last one: one sample)
          const both = low[j] > -Infinity && low[i] > -Infinity;
          for (let q = 1; q < m; q++) { const t = q / m; put(at + L * t, h[j] + (h[i] - h[j]) * t, 0, Math.max(nodes[j].g + (nd.g - nodes[j].g) * t, both ? low[j] + (low[i] - low[j]) * t : -Infinity), along(j, i, t)); }
          at += L;
        }
        node.push(s.length);
        put(at, h[i], hard, Math.max(nd.g, low[i]), k ? along(d[k - 1], i, 1) : along(i, d[1], 0));
      }
      if (low0(d[n - 1])) for (let e = 1; e <= 2; e++) put(at + e * step, h[d[n - 1]], 1, -Infinity);
      const g0 = steep(s, P), cap = Math.max(g0, Math.min(g0 > BRIDGE.maxGrade + 0.002 ? BRIDGE.hardGrade : BRIDGE.maxGrade, d.some((i) => links.has(i)) ? CUT.rampGrade : 1));
      // a branch from a deck already rounded (an end on it) follows that deck's surface as far as their pavings overlap,
      // up to a held node: one surface where they share the road, the branch's own grade from where they part (pin 2: a
      // node there moves). There its cross-sections are the deck's (R.fmit: prep draws them square to the deck), each at
      // the deck's height at its station: one height across both pavings
      for (const e of [0, 1]) {
        const by = done.get(e ? d[n - 1] : d[0]), feet = node.filter((q, k) => nodes[d[k]].grounded).map((q) => s[q]);
        if (!by) continue;
        for (let q = node[e ? n - 1 : 0] + (e ? -1 : 1); O[q] && pin[q] !== 1 && feet.every((f) => Math.abs(f - s[q]) > 2 * len); q += e ? -1 : 1) {
          const [x, z, w, , R, at] = O[q];
          let y = NaN, N = null;
          laid.forEachNear(x, z, w, (g, t) => { // (its paving within w of the deck's, t: the station square to it)
            const v = g.ha + (g.hb - g.ha) * t;
            if (g.c === by && Math.abs(v - P[q]) < 2 && !(Math.abs(y - P[q]) <= Math.abs(v - P[q]))) { y = v; N = [g.az - g.bz, g.bx - g.ax].map((c) => c / Math.hypot(g.bx - g.ax, g.bz - g.az)); }
          });
          if (y !== y) break;
          P[q] = y; pin[q] = 2; lb[q] = Math.min(lb[q], y); R.fmit.push([at, N]);
        }
      }
      // too steep (over 5 m) or more than 0.3 m higher: part of the way, the whole chain's curve blended with its solved
      // heights to within both; or that only where it is, the rest eased in full again: whichever leaves the smaller
      // change of grade over a car length
      const E = easeProfile(s, P, pin, lb, len), g1 = steep(s, E), up = Math.max(...E.map((v, q) => v - P[q]));
      const f = Math.min(1, g1 > cap ? (cap - g0) / (g1 - g0) : 1, up > 0.3 ? 0.3 / up : 1), part = E.map((v, q) => P[q] + Math.max(0, f) * (v - P[q]));
      const fix = Uint8Array.from(pin), Pf = Float64Array.from(P);
      let S = E;
      for (let r = 0; r < 50 && f < 1; r++) {
        let more = false;
        const hold = (q) => { if (!fix[q]) { fix[q] = 1; Pf[q] = part[q]; more = true; } };
        for (let a = 0, b = 0; a < s.length; a++) {
          while (b < s.length - 1 && s[b] - s[a] < 5) b++;
          if (s[b] - s[a] >= 4 && Math.abs(S[b] - S[a]) / (s[b] - s[a]) > cap + 1e-4) for (let q = a; q <= b; q++) hold(q);
        }
        S.forEach((v, q) => { if (v - P[q] > 0.3) hold(q); });
        if (!more) break;
        S = easeProfile(s, Pf, fix, lb, len);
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
        if (b <= a || out.has(`${d[k]},${d[k + 1]}`)) continue;
        for (let p = a; p < b;) {
          let q = p + 1;
          while (q < b && [...Array(q - p)].every((_, r) => Math.abs(S[p + r + 1] - S[p] - ((S[q + 1] - S[p]) * (s[p + r + 1] - s[p])) / (s[q + 1] - s[p])) < 0.003)) q++;
          if (q < b) v.push([(s[q] - s[a]) / (s[b] - s[a]), S[q]]);
          p = q;
        }
        if (v.length) { out.set(`${d[k]},${d[k + 1]}`, v); out.set(`${d[k + 1]},${d[k]}`, v.map(([t, y]) => [1 - t, y]).reverse()); }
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
    for (const R of roads) if (!R.bridge && !R.st.minor) for (const p of R.pts) groundKeys.add(key(p));
    for (const [k, m] of this.alias) if (groundKeys.has(m)) groundKeys.add(k); // a ramp landing beside a ground road
    const streets = new SegmentHash(32);
    for (const G of roads) {
      if (G.bridge || G.st.minor) continue;
      for (let i = 0; i + 1 < G.pts.length; i++) streets.add({ ax: G.pts[i][0], az: G.pts[i][1], bx: G.pts[i + 1][0], bz: G.pts[i + 1][1], hw: G.st.hw, ext: G.st.hw, road: G });
    }
    this.footStreets = streets;
    this.footZoneCount = 0;
    for (const R of roads) {
      if (!R.bridge) continue;
      const g = R.r.g || [0, 0], L = R.pp0.L;
      R.gend = [!!(g[0] || groundKeys.has(key(R.pts[0]))), !!(g[1] || groundKeys.has(key(R.pts[R.pts.length - 1])))];
      R.zone = [R.gend[0] ? this.footZone(R, streets, 0) : 0, R.gend[1] ? this.footZone(R, streets, 1) : 0];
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

  footZone(R, streets, end) {
    const pts = R.pts, pp = R.pp0, L = pp.L, nm = R.r.n || '', street = !/^(motorway|trunk)/.test(R.st.cls) && !R.st.link;
    const fp = end ? pts[pts.length - 1] : pts[0], fk = key(fp);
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
        if ((nm && (G.r.n || '') === nm) || (G.st.cls === 'motorway' && street)) return; // a street never lands on a freeway
        if (gap > FOOT_GAP && G.st.base !== 'service') return;
        if (key([sg.ax, sg.az]) === fk || key([sg.bx, sg.bz]) === fk) {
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
    if (!R.st.link) for (const G of this.roads) for (const g of (!G.bridge && G.gores) || []) {
      if (!g.chain.segs.some((q) => q.R === R)) continue;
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
          if (pastEnd(sg, x, z) > 0.5) return; // (a road's paving stops at its end)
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
    const concrete = [0.62, 0.61, 0.58], under = [0.42, 0.41, 0.4], barrier = [0.75, 0.74, 0.7];
    const depth = deckDepth(R), [bw, bh, top] = BRIDGE.barrier;
    const n = pts.length;
    const edge = (i, d) => [pts[i][0] + pp.m[i][0] * d, pts[i][1] + pp.m[i][1] * d];
    const mix = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    // an edge of the deck: its barrier (inner face on the line in0 -> in1, the paved edge; outer face on o0 -> o1) and
    // the barrier's collider over each run [t0, t1] (barrierRuns), the slab's bare edge between them
    const side = (in0, in1, o0, o1, h0, h1, nIn, nOut, runs, flat = false) => {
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
        const g = Math.abs(yb - ya) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1); // the grade: a box (up to 2 m long) reaches its height at both its ends
        lineBoxes(a, b, [nIn[0], nIn[2]], (x, z, u) => { const y = ya + (yb - ya) * u; return [y - depth - g, y + 0.05 + top + g]; }, this.barriers); // (top: over the surface)
        t = t1;
      }
    };
    for (let i = 0; i < n - 1; i++) {
      // a piece on the ground (over the water's edge, beside a lower deck) has only its barriers; over a cutting none of it (Cutting.js)
      const h0 = hs[i], h1 = hs[i + 1], flat = h0 - hg[i] < 0.25 && h1 - hg[i + 1] < 0.25;
      if (flat && this.cut) continue;
      const dx = pp.d[i][0], dz = pp.d[i][1];
      const right = [-dz, 0, dx], left = [dz, 0, -dx];
      const e = E ? E[i] : plainEdges(hw), s0 = pp.s[i], s1 = pp.s[i + 1];
      for (const sg of [-1, 1]) {
        // the barrier stands outside the paved width: its inner face on the carriageway's edge
        const d0 = e[sg > 0 ? 1 : 0], d1 = e[sg > 0 ? 4 : 3], nOut = sg > 0 ? right : left, nIn = sg > 0 ? left : right;
        const in0 = edge(i, d0), in1 = edge(i + 1, d1), gore = R.open && ((t) => R.open.some((g) => g.side === sg && s0 + (s1 - s0) * t > g.s0 && s0 + (s1 - s0) * t < g.s1));
        side(in0, in1, edge(i, d0 + bw * sg), edge(i + 1, d1 + bw * sg), h0, h1, nIn, nOut, this.barrierRuns(R, in0, in1, h0 + 0.05, h1 + 0.05, [nOut[0], nOut[2]], gore), flat);
      }
      if (flat) continue;
      // underside
      const l0 = edge(i, e[0] - bw), l1 = edge(i + 1, e[3] - bw), r0 = edge(i, e[1] + bw), r1 = edge(i + 1, e[4] + bw);
      S.quadP([l0[0], h0 - depth, l0[1]], [l1[0], h1 - depth, l1[1]], [r1[0], h1 - depth, r1[1]], [r0[0], h0 - depth, r0[1]], [0, -1, 0], under);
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
        const cols = hw > 7.5 ? [-(hw - 2.6), hw - 2.6] : [0];
        const cs = water ? 3.2 : hw > 7.5 ? 1.5 : 1.7;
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
          const top = hh - depth;
          S.box(cx, yb, cz, cs, top - yb, cs, ang, [0.6, 0.59, 0.56]);
          const ext = cs * 0.75;
          this.piers.push([cx - ext, yb, cx + ext, top, cz - ext, cz + ext]);
          placed++;
        }
        if (placed === 2) { // cross beam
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
      const e = 2 * hw * Math.abs(A[2] * A[3]), top = Math.min(hmin, hAt(s - e), hAt(s1 + e)) - 0.35;
      this.piers.push([Math.min(...xs), hmin - depth, Math.max(...xs), top, Math.min(...zs), Math.max(...zs)]);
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

  /** The network's meshes; walkMat: the sidewalks' material when they have their own buffer (`walk`). */
  meshes(roadMat, concreteMat, railMat, walkMat = concreteMat) {
    const out = [];
    const a = this.roadBuf.build(roadMat); if (a) { a.name = 'roads'; out.push(a); }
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

/** A road buffer vertex mixed from the vertices src by weights w (every attribute is linear across a triangle). */
const ATTR_K = ['pos', 'nor', 'uv', 'r', 'r2', 'r3', 'int', 'r4'], ATTR_N = [3, 3, 2, 4, 4, 4, 4, 3];
const EPS_P = 1e-6; // m: two points closer than this are one, a point closer than this to an edge lies on it
/**
 * Working memory of RoadNetwork.trimUnder, reused for every triangle (typed arrays, no garbage per cut): one triangle
 * (points x, z and their weights of its three corners) cut by convex polygons into convex pieces (Sutherland-Hodgman
 * half-planes), then the pieces welded into outlines (the edges two pieces share cancel) and triangulated again, so a
 * cut triangle becomes as few triangles as its outline needs. Falls back to the convex pieces where an outline is
 * not one clean loop or its triangles do not add up to the pieces' area.
 */
class TrimScratch {
  constructor() {
    this.np = 0; this.X = new Float64Array(0); this.Z = this.X; this.W = this.X; this.growP(1024);
    const buf = () => ({ V: new Int32Array(8192), S: new Int32Array(2048), L: new Int32Array(2048), n: 0, top: 0 });
    this.cur = buf(); this.nxt = buf();
    this.R = new Int32Array(512); this.IN = new Int32Array(512); this.OUT = new Int32Array(512);
    this.E = new Int32Array(8192); this.TRI = new Int32Array(8192); this.LP = new Int32Array(4096); this.LO = new Int32Array(4096);
    this.hit = false; this.ar = 0.5; this.nv = new Float64Array(6 * 4096); this.nn = 0;
  }
  growP(n) {
    const g = (A, k) => { const B = new Float64Array(n * k); B.set(A); return B; };
    this.X = g(this.X, 1); this.Z = g(this.Z, 1); this.W = g(this.W, 3);
    this.rep = new Int32Array(n); this.used = new Uint8Array(n); this.next = new Int32Array(n); this.vmap = new Int32Array(n);
  }
  add(x, z, w0, w1, w2) {
    if (this.np === this.X.length) this.growP(2 * this.np);
    const i = this.np++; this.X[i] = x; this.Z[i] = z; this.W[3 * i] = w0; this.W[3 * i + 1] = w1; this.W[3 * i + 2] = w2;
    return i;
  }
  /** A new point at t along p-s (t passed in, not returned: a double crossing a call is a heap object). */
  mid(p, s, t) {
    if (this.np === this.X.length) this.growP(2 * this.np);
    const i = this.np++, X = this.X, Z = this.Z, W = this.W;
    X[i] = X[p] + (X[s] - X[p]) * t; Z[i] = Z[p] + (Z[s] - Z[p]) * t;
    for (let k = 0; k < 3; k++) W[3 * i + k] = W[3 * p + k] + (W[3 * s + k] - W[3 * p + k]) * t;
    return i;
  }
  push(buf, A, n, off = 0) {
    if (buf.n === buf.S.length) { const g = (X) => { const Y = new Int32Array(2 * X.length); Y.set(X); return Y; }; buf.S = g(buf.S); buf.L = g(buf.L); }
    while (buf.top + n > buf.V.length) { const Y = new Int32Array(2 * buf.V.length); Y.set(buf.V); buf.V = Y; }
    buf.S[buf.n] = buf.top; buf.L[buf.n++] = n; for (let i = 0; i < n; i++) buf.V[buf.top++] = A[off + i];
  }
  /** Signed area of polygon A[off..off+n] into this.ar (not returned: a double crossing a call is a heap object). */
  area(A, off, n) { const X = this.X, Z = this.Z; let s = 0; for (let i = 0; i < n; i++) { const p = A[off + i], q = A[off + (i + 1) % n]; s += X[p] * Z[q] - X[q] * Z[p]; } this.ar = s / 2; }
  big(A, n) { const X = this.X, Z = this.Z; let s = 0; for (let i = 0; i < n; i++) { const p = A[i], q = A[(i + 1) % n]; s += X[p] * Z[q] - X[q] * Z[p]; } return Math.abs(s) > 2e-4; } // area over 1e-4 m2
  /** Start on triangle (a, b, c) of positions P, as one counter-clockwise (x, z) piece. */
  begin(P, a, b, c) {
    this.np = 0; this.hit = false;
    this.add(P[3 * a], P[3 * a + 2], 1, 0, 0); this.add(P[3 * b], P[3 * b + 2], 0, 1, 0); this.add(P[3 * c], P[3 * c + 2], 0, 0, 1);
    const R = this.R; R[0] = 0; R[1] = 1; R[2] = 2; this.area(R, 0, 3); if (this.ar < 0) { R[1] = 2; R[2] = 1; }
    this.cur.n = 0; this.cur.top = 0; this.push(this.cur, R, 3);
  }
  alive() { return this.cur.n > 0; }
  /** Every piece minus convex polygon q (qn corners, x, z pairs). */
  subtract(q, qn) {
    let o = 0; for (let i = 0; i < qn; i++) { const j = (i + 1) % qn; o += q[2 * i] * q[2 * j + 1] - q[2 * j] * q[2 * i + 1]; }
    o = Math.sign(o) || 1;
    const cur = this.cur, nxt = this.nxt; nxt.n = 0; nxt.top = 0;
    for (let g = 0; g < cur.n; g++) if (!this.cutPiece(cur.V, cur.S[g], cur.L[g], q, qn, o, nxt)) this.push(nxt, cur.V, cur.L[g], cur.S[g]);
    this.cur = nxt; this.nxt = cur;
  }
  /** Piece (src[off..off+len]) minus q into dst: false when they do not overlap (dst unchanged). */
  cutPiece(src, off, len, q, qn, o, dst) {
    if (len + qn + 4 > this.R.length) { const n = 2 * (len + qn + 4); this.R = new Int32Array(n); this.IN = new Int32Array(n); this.OUT = new Int32Array(n); }
    let X = this.X, Z = this.Z, R = this.R, rn = len;
    for (let i = 0; i < len; i++) R[i] = src[off + i];
    const n0 = dst.n, t0 = dst.top;
    for (let e = 0; e < qn; e++) {
      const ax = q[2 * e], az = q[2 * e + 1], bx = q[2 * ((e + 1) % qn)], bz = q[2 * ((e + 1) % qn) + 1];
      const IN = this.IN, OUT = this.OUT; let ni = 0, no = 0;
      for (let i = 0; i < rn; i++) {
        const p = R[i], s = R[(i + 1) % rn];
        const fa = o * ((bx - ax) * (Z[p] - az) - (bz - az) * (X[p] - ax)), fb = o * ((bx - ax) * (Z[s] - az) - (bz - az) * (X[s] - ax));
        if (fa >= 0) IN[ni++] = p;
        if (fa <= 0) OUT[no++] = p;
        if ((fa > 0 && fb < 0) || (fa < 0 && fb > 0)) {
          const x = this.mid(p, s, fa / (fa - fb)); X = this.X; Z = this.Z;
          IN[ni++] = x; OUT[no++] = x;
        }
      }
      if (no > 2 && this.big(OUT, no)) this.push(dst, OUT, no);
      if (ni < 3 || !this.big(IN, ni)) { dst.n = n0; dst.top = t0; return false; } // nothing of the piece inside q
      this.IN = R; this.R = R = IN; rn = ni; // what is inside this edge goes on to the next
    }
    this.hit = true;
    return true; // what is left inside q is cut away
  }
  /**
   * Triangles of what is left into index list I, facing up (corners a, b, c of the cut triangle; a new corner gets
   * index n0 + its place in this.nv: its triangle's corners and weights, mixed when the mesh is written).
   */
  emit(I, a, b, c, n0) {
    const cur = this.cur; if (!cur.n) return;
    let nt = this.outline();
    if (nt < 0) { // the convex pieces as fans
      nt = 0;
      for (let g = 0; g < cur.n; g++) for (let i = 1; i + 1 < cur.L[g]; i++) this.tri(nt++, cur.V[cur.S[g]], cur.V[cur.S[g] + i], cur.V[cur.S[g] + i + 1]);
    }
    const vm = this.vmap, X = this.X, Z = this.Z, T = this.TRI; vm.fill(-1, 0, this.np);
    for (let i = 0; i < 3 * nt; i++) {
      const k = T[i]; if (vm[k] >= 0) continue;
      if (k < 3) { vm[k] = k === 0 ? a : k === 1 ? b : c; continue; }
      if (this.nn + 6 > this.nv.length) { const Y = new Float64Array(2 * this.nv.length); Y.set(this.nv); this.nv = Y; }
      vm[k] = n0 + this.nn / 6;
      this.nv[this.nn++] = a; this.nv[this.nn++] = b; this.nv[this.nn++] = c; this.nv[this.nn++] = this.W[3 * k]; this.nv[this.nn++] = this.W[3 * k + 1]; this.nv[this.nn++] = this.W[3 * k + 2];
    }
    for (let i = 0; i < nt; i++) { // as upTri
      const p = T[3 * i], q = T[3 * i + 1], r = T[3 * i + 2];
      if ((Z[q] - Z[p]) * (X[r] - X[p]) - (X[q] - X[p]) * (Z[r] - Z[p]) > 0) I.push(vm[p], vm[q], vm[r]); else I.push(vm[p], vm[r], vm[q]);
    }
  }
  tri(i, p, q, r) { if (3 * i + 3 > this.TRI.length) { const Y = new Int32Array(2 * this.TRI.length); Y.set(this.TRI); this.TRI = Y; } this.TRI[3 * i] = p; this.TRI[3 * i + 1] = q; this.TRI[3 * i + 2] = r; }
  /** The pieces' outline loops, ear-clipped into TRI: the triangle count, or -1 to fall back to the pieces. */
  outline() {
    const cur = this.cur, X = this.X, Z = this.Z, rep = this.rep, used = this.used, np = this.np;
    used.fill(0, 0, np);
    let area = 0;
    for (let g = 0; g < cur.n; g++) { this.area(cur.V, cur.S[g], cur.L[g]); area += this.ar; for (let i = 0; i < cur.L[g]; i++) used[cur.V[cur.S[g] + i]] = 1; }
    for (let k = 0; k < np; k++) { // one point for points at one place
      rep[k] = k; if (!used[k]) continue;
      for (let m = 0; m < k; m++) if (used[m] && rep[m] === m && Math.abs(X[k] - X[m]) < EPS_P && Math.abs(Z[k] - Z[m]) < EPS_P) { rep[k] = m; break; }
    }
    // the pieces' edges, split where another piece's corner lies on them, as from, to pairs
    let E = this.E, ne = 0;
    for (let g = 0; g < cur.n; g++) for (let i = 0, L = cur.L[g], s = cur.S[g]; i < L; i++) {
      const u0 = rep[cur.V[s + i]], v = rep[cur.V[s + (i + 1) % L]]; if (u0 === v) continue;
      const dx = X[v] - X[u0], dz = Z[v] - Z[u0], l2 = dx * dx + dz * dz;
      let u = u0, tc = 0;
      for (;;) { // the next corner lying on u0-v past u, until none
        let best = -1, bt = 1;
        for (let k = 0; k < np; k++) {
          if (!used[k] || rep[k] !== k || k === u0 || k === v) continue;
          const t = ((X[k] - X[u0]) * dx + (Z[k] - Z[u0]) * dz) / l2; if (t <= tc + 1e-12 || t >= bt) continue;
          const cx = (X[k] - X[u0]) * dz - (Z[k] - Z[u0]) * dx; if (cx * cx > EPS_P * EPS_P * l2) continue;
          best = k; bt = t;
        }
        if (best < 0) break;
        if (ne + 2 > E.length) { const Y = new Int32Array(2 * E.length); Y.set(E); this.E = E = Y; }
        E[ne++] = u; E[ne++] = best; u = best; tc = bt;
      }
      if (ne + 2 > E.length) { const Y = new Int32Array(2 * E.length); Y.set(E); this.E = E = Y; }
      E[ne++] = u; E[ne++] = v;
    }
    // an edge two pieces share (once each way) is inside: cancel it
    for (let i = 0; i < ne; i += 2) if (E[i] >= 0) for (let j = i + 2; j < ne; j += 2) if (E[j] === E[i + 1] && E[j + 1] === E[i]) { E[i] = E[j] = -1; break; }
    const nx = this.next; nx.fill(-1, 0, np);
    let left = 0;
    for (let i = 0; i < ne; i += 2) if (E[i] >= 0) { if (nx[E[i]] >= 0) return -1; nx[E[i]] = E[i + 1]; left++; } // a corner two loops touch at: fall back
    // the loops, straight-through corners dropped
    let LP = this.LP, nl = 0, nt = 0, sum = 0, nlo = 0;
    if (LP.length < left + 4) { this.LP = LP = new Int32Array(2 * left + 8); this.LO = new Int32Array(2 * left + 8); }
    const lo = this.LO;
    for (let i = 0; i < ne; i += 2) {
      if (E[i] < 0 || nx[E[i]] < 0) continue;
      const s0 = nl; let k = E[i], steps = 0;
      while (nx[k] >= 0) { LP[nl++] = k; const m = nx[k]; nx[k] = -1; k = m; if (++steps > left) return -1; }
      if (k !== E[i]) return -1; // not closed
      let n = nl - s0;
      for (let changed = true; changed && n >= 3;) {
        changed = false;
        for (let j = 0; j < n && n >= 3; j++) {
          const p = LP[s0 + (j + n - 1) % n], q = LP[s0 + j], r = LP[s0 + (j + 1) % n];
          const cr = (X[q] - X[p]) * (Z[r] - Z[p]) - (Z[q] - Z[p]) * (X[r] - X[p]), l2 = (X[r] - X[p]) ** 2 + (Z[r] - Z[p]) ** 2;
          if (cr * cr <= EPS_P * EPS_P * l2) { LP.copyWithin(s0 + j, s0 + j + 1, s0 + n); n--; j--; changed = true; }
        }
      }
      nl = s0 + n;
      if (n < 3) { nl = s0; continue; }
      this.area(LP, s0, n); if (this.ar < 0) return -1; // a hole: fall back to the pieces
      lo[nlo++] = s0; lo[nlo++] = n;
    }
    for (let h = 0; h < nlo; h += 2) { const r = this.clip(lo[h], lo[h + 1], nt); if (r < 0) return -1; nt = r; }
    const T = this.TRI;
    for (let i = 0; i < nt; i++) { const p = T[3 * i], q = T[3 * i + 1], r = T[3 * i + 2]; sum += ((X[q] - X[p]) * (Z[r] - Z[p]) - (Z[q] - Z[p]) * (X[r] - X[p])) / 2; }
    return Math.abs(sum - area) < 1e-4 + 1e-6 * area ? nt : -1;
  }
  /** Ear clipping of counter-clockwise loop LP[s..s+n] into TRI from nt: the new count, or -1. */
  clip(s, n, nt) {
    const LP = this.LP, X = this.X, Z = this.Z;
    const left = (p, q, r, e) => (X[q] - X[p]) * (Z[r] - Z[p]) - (Z[q] - Z[p]) * (X[r] - X[p]) > e; // r left of p-q by more than e
    while (n > 3) {
      let ok = false;
      for (let j = 0; j < n; j++) {
        const p = LP[s + (j + n - 1) % n], q = LP[s + j], r = LP[s + (j + 1) % n];
        if (!left(p, q, r, 1e-12)) continue;
        let inside = false;
        for (let m = 0; m < n && !inside; m++) {
          const k = LP[s + m]; if (k === p || k === q || k === r) continue;
          inside = left(p, q, k, -1e-12) && left(q, r, k, -1e-12) && left(r, p, k, -1e-12);
        }
        if (inside) continue;
        this.tri(nt++, p, q, r); LP.copyWithin(s + j, s + j + 1, s + n); n--; ok = true; break;
      }
      if (!ok) return -1;
    }
    this.tri(nt++, LP[s], LP[s + 1], LP[s + 2]);
    return nt;
  }
}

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
