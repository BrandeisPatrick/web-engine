// Roadside: the freeway kit (samples/public/roadside/, built by tools/blender/roadside/) placed by rule along a city's
// freeways (docs/WORLD_STANDARD.md section 5, figures in standard.js ROADSIDE): median barrier, guardrail with
// terminals, sign gantries with guide panels painted in code, exit gore signs with impact barrels, light poles,
// speed limit and merge signs, delineators on ramp curves. Read from the road network at load: which carriageways
// are freeways, where they run on a deck (RoadNetwork.deckClearance: then nothing of the barrier kind, the deck has
// its own), merges, exits and gores (RoadMerges.js), junctions.
//
//   const kit = await loadRoadsideKit(import.meta.env.BASE_URL + 'roadside/');      // two .glb, three sheet pictures
//   new MapWorld({ ..., roadside: { kit, near: true, thin: false } });              // world.roadside after load
//   world.roadside.spots / looseTypes: the gore barrels for LooseProps (the car knocks them over)
//
// Drawing: three BatchedMeshes (draw calls), two for every piece at every level of detail (the sheet material; a
// per-vertex glow marks the reflectors and lamp glass, lit at night): the pieces within lod.shadow cast shadows from
// the one, the rest are drawn by the other; one for the sign faces (a canvas atlas).
// Each placed piece is one instance whose geometry follows the camera (near level within lod.near, mid within
// lod.mid, far beyond, hidden past its size class's distance), switched at most every 0.25 s. near: false (phones)
// never uses the near level; thin: true drops the delineators and draws everything to 70 % of the distance; reach
// (MapWorld's, default 1) multiplies the level and draw distances.
// Colliders (MapWorld's static ColliderGrid): runs of barrier and rail as thin axis-aligned boxes along the run
// (kind 6), gantry feet and light poles one box each (kind 3). No guardrail where a retaining wall's foot barrier
// (WallKit.js, `walls`) already stands beside the carriageway. The lamp heads join the engine's lamp light pool
// (Props.lampHeads); MapWorld keeps the engine's own lamp poles off these roads (Props skipLamps).
//
// Kit contract (the modelling agents' notes): metres, +Y up, pieces stand on y = 0; a module runs from z = 0 toward
// -Z along the travel direction; a sign's face points +Z; guardrail's traffic face at x = -0.464; a node with several
// materials loads as a Group; three.js strips the dot from node names, so pieces are found by userData.name.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RBIT, samplePolyline } from './RoadNetwork.js';
import { profileAt } from './RoadMerges.js';
import { BRIDGE, CUT, INTERSTATE, ROADSIDE as RS } from './standard.js';
import { MedianFloor } from './MedianFloor.js';
import { clamp, pointInRing } from './geom.js';
import { planExits, mirrorPiece } from './Exits.js';
import { drawInterstate, furnish, furniture, masts } from './FreewayFurniture.js';
import { corridor, drawRule, homeGrid } from './Corridor.js';
import { markCompressible } from '../render/TextureCompress.js';
import { LevelClock } from '../render/LODGroup.js';
import { CulledBatchedMesh } from '../render/CulledBatch.js';
import { newCanvas, shrinkText } from './SignText.js';

const GLOW = { Roadside: 0, Reflector: 1, Lamp: 2 };
const CLASS = (p) => (/^(high-mast|billboard)/.test(p) ? 'mast' : /^(gantry|light)/.test(p) ? 'big' : /^sign/.test(p) ? 'sign' : /^(guardrail|median)/.test(p) ? 'run' : /^(noise|camera)/.test(p) ? 'big' : 'small');

// ------------------------------------------------------------------ loading
/**
 * Fetch and parse the kit (kit-hero.glb, kit.glb and the sheet pictures beside them).
 * @param {string} base  folder URL with a trailing slash
 */
export async function loadRoadsideKit(base) {
  const get = async (f) => { const r = await fetch(base + f); if (!r.ok) throw new Error(`loadRoadsideKit: ${base}${f}: ${r.status}`); return r.arrayBuffer(); };
  const [hero, mid] = await Promise.all([get('kit-hero.glb'), get('kit.glb')]);
  return parseRoadsideKit({ hero, mid }, { base });
}

/**
 * Parse the kit's two files: per piece its extras (meta) and a geometry per level (position, normal, uv, aGlow:
 * 0 sheet, 1 reflector, 2 lamp glass), the sign face (SignFace plate, uv 0..1, top at v = 0) and one material.
 * base: load the sheet pictures from there (none: an untextured material, e.g. in Node).
 * @param {{ hero: ArrayBuffer, mid: ArrayBuffer }} files @param {{ base?: string }} [o]
 */
export async function parseRoadsideKit(files, { base = '' } = {}) {
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.register(() => ({ name: 'roadside-sheet', loadTexture: () => Promise.resolve(null) })); // one sheet, loaded below
  const [hero, mid] = await Promise.all([loader.parseAsync(files.hero, ''), loader.parseAsync(files.mid, '')]);
  const pieces = {};
  const level = (node) => {
    node.updateMatrixWorld(true);
    const parts = [], face = [];
    node.traverse((m) => {
      if (!m.isMesh) return;
      const g = new THREE.BufferGeometry();
      for (const k of ['position', 'normal', 'uv']) { const a = m.geometry.attributes[k], n = a.itemSize, f = new Float32Array(a.count * n); for (let i = 0; i < a.count; i++) for (let j = 0; j < n; j++) f[i * n + j] = a.getComponent(i, j); g.setAttribute(k, new THREE.BufferAttribute(f, n)); }
      g.setIndex(m.geometry.index ? Array.from(m.geometry.index.array) : [...Array(g.attributes.position.count).keys()]);
      g.applyMatrix4(m.matrixWorld);
      if (m.material.name === 'SignFace') { face.push(g); return; }
      g.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(GLOW[m.material.name] || 0), 1));
      parts.push(g);
    });
    const geo = parts.length ? mergeGeometries(parts) : null;
    return { geo, face: face.length ? mergeGeometries(face) : null };
  };
  for (const n of hero.scene.children) {
    const name = n.userData.name || n.name, h = level(n);
    pieces[name] = { meta: n.userData, geo: [h.geo, null, null], face: h.face };
  }
  for (const n of mid.scene.children) {
    const [name, lv] = (n.userData.name || n.name).split('.');
    if (pieces[name] && (lv === 'mid' || lv === 'far')) pieces[name].geo[lv === 'mid' ? 1 : 2] = level(n).geo;
  }
  if (pieces['guardrail-terminal']) pieces['guardrail-terminal-l'] = mirrorPiece(pieces['guardrail-terminal']); // the left-hand end (Exits.js)
  const material = new THREE.MeshStandardMaterial({ name: 'roadside', roughness: 1, metalness: 1 });
  if (base) {
    const L = new THREE.TextureLoader();
    const [map, normalMap, arm] = await Promise.all(['sheet_diff', 'sheet_nor', 'sheet_arm'].map((f) => L.loadAsync(`${base}${f}.jpg`)));
    for (const t of [map, normalMap, arm]) { t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; markCompressible(t, 'rgb'); }
    map.colorSpace = THREE.SRGBColorSpace;
    Object.assign(material, { map, normalMap, aoMap: arm, roughnessMap: arm, metalnessMap: arm });
  } else { material.roughness = 0.7; material.metalness = 0.2; }
  return { pieces, material, hero: hero.scene };
}

/** The sheet material with lamp glass (glow 2), reflectors (glow 1, brightest facing the view: retroreflection) and what
 *  lies flat on the road (glow -1 or less): drawn a few pixels nearer than it is, as the road's own polygon offset is. */
function patchMaterial(m) {
  const u = { uLamp: { value: 0 }, uRefl: { value: 0 } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow;\nvarying float vGlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = max( aGlow, 0.0 );')
      .replace('#include <project_vertex>', `#include <project_vertex>
if ( aGlow < -0.5 ) {
  vec4 flatAt = vec4( transformed, 1.0 );
  #ifdef USE_BATCHING
  flatAt = batchingMatrix * flatAt;
  #endif
  gl_Position.z -= aGlow * 0.0056 / projectionMatrix[ 1 ][ 1 ] * projectionMatrix[ 3 ][ 2 ] * max( gl_Position.w, 0.0 ) / max( cameraPosition.y - ( modelMatrix * flatAt ).y, 0.3 );
}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uLamp, uRefl;\nvarying float vGlow;')
      .replace('#include <map_fragment>', '#include <map_fragment>\nif ( vGlow > 1.5 ) diffuseColor.rgb = vec3( 0.95, 0.92, 0.85 );')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
if ( vGlow > 1.5 ) totalEmissiveRadiance += vec3( 1.0, 0.85, 0.6 ) * uLamp;
else if ( vGlow > 0.5 ) totalEmissiveRadiance += diffuseColor.rgb * uRefl * pow( max( dot( normal, normalize( vViewPosition ) ), 0.0 ), 4.0 );`);
  };
  m.customProgramCacheKey = () => 'roadside-2';
  m.userData.u = u;
  return m;
}

// ------------------------------------------------------------------ which roads are freeways
const key = (p) => `${Math.round(p[0] * 10)},${Math.round(p[1] * 10)}`;
const carriageway = (R) => !R.st.minor && !R.filler && R.st.oneway && !R.st.sidewalk && /^(motorway|trunk)$/.test(R.st.base);

/** The road network's freeway carriageways and ramps (standard.js ROADSIDE, WORLD_STANDARD 5.1): a Set of its roads. */
export function freewayRoads(net) {
  const cw = net.roads.filter(carriageway), out = new Set();
  const trunk = new Map(); // name -> [length, junctions]
  for (const R of cw) if (!R.st.link && R.st.base === 'trunk') {
    const t = trunk.get(R.r.n) || [0, 0];
    t[0] += R.pp0.L; t[1] += R.ints.length + (R.xints ? R.xints.length : 0); trunk.set(R.r.n, t);
  }
  const keys = new Set();
  for (const R of cw) {
    if (R.st.link) { if (R.st.base === 'motorway') out.add(R); continue; }
    const t = trunk.get(R.r.n);
    if (R.st.base === 'motorway' || (R.r.n && t && t[0] / Math.max(1, t[1]) >= RS.trunkJunction)) { out.add(R); for (const p of R.pts) keys.add(key(p)); }
  }
  for (const R of out) if (R.st.link) for (const p of [R.pts[0], R.pts[R.pts.length - 1]]) keys.add(key(p));
  // a trunk ramp that touches a freeway (or its gore meets one), then ramps that touch those
  for (let grown = true; grown;) {
    grown = false;
    for (const R of cw) {
      if (out.has(R) || !R.st.link) continue;
      const ends = [R.pts[0], R.pts[R.pts.length - 1]];
      if (!ends.some((p) => keys.has(key(p))) && !(R.gores || []).some((G) => G.pts.some((g) => g.main && out.has(g.main.R)))) continue;
      out.add(R); grown = true; for (const p of ends) keys.add(key(p));
    }
  }
  return out;
}

// ------------------------------------------------------------------ chains: carriageways joined end to start
/** The chains of freeway roads F (freewayRoads), their edges sampled every metre: { chains, of: Map(road -> { ch, c0 }) }. */
export function buildChains(net, F) {
  const starts = new Map();
  for (const R of F) { const k = key(R.pts[0]); (starts.get(k) || starts.set(k, []).get(k)).push(R); }
  const dir = (R, end) => { const P = R.pts, n = P.length, a = end ? P[n - 2] : P[0], b = end ? P[n - 1] : P[1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  const next = new Map(), prev = new Map();
  for (const R of F) {
    const d = dir(R, 1); let best = null, bd = 0.3;
    for (const Q of starts.get(key(R.pts[R.pts.length - 1])) || []) {
      if (Q === R || Q.st.link !== R.st.link || prev.has(Q)) continue;
      const q = dir(Q, 0), dot = d[0] * q[0] + d[1] * q[1];
      if (dot > bd) { bd = dot; best = Q; }
    }
    if (best) { next.set(R, best); prev.set(best, R); }
  }
  const chains = [], of = new Map(), done = new Set();
  const walk = (R0) => {
    const ch = { id: chains.length, link: R0.st.link, segs: [], L: 0 };
    for (let R = R0; R && !done.has(R); R = next.get(R)) { done.add(R); ch.segs.push({ R, c0: ch.L }); of.set(R, { ch, c0: ch.L }); ch.L += R.pp0.L; }
    chains.push(ch);
  };
  for (const R of F) if (!prev.has(R)) walk(R);
  for (const R of F) if (!done.has(R)) walk(R); // loops
  // 1 m samples: road, arc, centre, direction, edges (left / right of the centre line), deck clearance, junction, gaps
  for (const ch of chains) {
    const n = Math.max(2, Math.floor(ch.L) + 1), A = (T) => new T(n);
    Object.assign(ch, { n, R: new Array(n), s: A(Float32Array), x: A(Float64Array), z: A(Float64Array), dx: A(Float32Array), dz: A(Float32Array), eL: A(Float32Array), eR: A(Float32Array), dk: A(Float32Array), junc: A(Uint8Array), openL: A(Uint8Array), openR: A(Uint8Array) });
    let k = 0;
    for (let i = 0; i < n; i++) {
      const c = Math.min(i, ch.L - 0.01);
      while (k < ch.segs.length - 1 && ch.segs[k + 1].c0 <= c) k++;
      const R = ch.segs[k].R, s = clamp(c - ch.segs[k].c0, 0, R.pp0.L);
      const [x, z, dx, dz] = samplePolyline(R.pts, R.pp0, s), hw = R.st.hw;
      const [f, eL, eR] = R.prof ? profileAt(R, s) : [0, 0, 0];
      ch.R[i] = R; ch.s[i] = s; ch.x[i] = x; ch.z[i] = z; ch.dx[i] = dx; ch.dz[i] = dz;
      ch.eL[i] = hw + eL - f; ch.eR[i] = f + hw + eR;
      ch.dk[i] = net.deckClearance(R, s);
      for (const q of R.ints.concat(R.xints || [])) if (Math.abs(q.s - s) < Math.abs(q.r) + RS.rail.junction) ch.junc[i] = 1;
      for (const g of R.open || []) if (s > g.s0 - 2 && s < g.s1 + 2) (g.side > 0 ? ch.openR : ch.openL)[i] = 1;
    }
  }
  return { chains, of };
}

/** [[i0, i1]] runs of samples where ok(i), at least minLen samples long. */
function runs(n, ok, minLen) {
  const out = [];
  for (let i = 0; i < n;) {
    if (!ok(i)) { i++; continue; }
    let j = i; while (j + 1 < n && ok(j + 1)) j++;
    if (j - i >= minLen) out.push([i, j]);
    i = j + 1;
  }
  return out;
}
const SPAN = 8; // segments of a road's line in one box
/** A road's line for paved(): per segment ax, az, dx, dz and its length squared, and the box of every SPAN of them. */
const lineOf = (R) => {
  const P = R.pts, n = P.length - 1, G = new Float64Array(5 * n), B = new Float64Array(4 * Math.ceil(n / SPAN));
  for (let i = 0; i < n; i++) {
    const [ax, az] = P[i], [bx, bz] = P[i + 1], dx = bx - ax, dz = bz - az, o = 5 * i, q = 4 * Math.floor(i / SPAN);
    G[o] = ax; G[o + 1] = az; G[o + 2] = dx; G[o + 3] = dz; G[o + 4] = dx * dx + dz * dz || 1e-9;
    if (i % SPAN === 0) { B[q] = B[q + 1] = Infinity; B[q + 2] = B[q + 3] = -Infinity; }
    B[q] = Math.min(B[q], ax, bx); B[q + 1] = Math.min(B[q + 1], az, bz); B[q + 2] = Math.max(B[q + 2], ax, bx); B[q + 3] = Math.max(B[q + 3], az, bz);
  }
  return { P, n, G, B, seg: 0 };
};
const lines = new WeakMap();
let lastRoad = null, lastLine = null; // (asked point after point along a road; let go once a plan is made: a road holds the whole network)
/** How far (x, z) lies inside road R's paved width (centre line, lane frame shift, extra lanes); <= 0 outside or past its ends. */
function paved(R, x, z) {
  let line = R === lastRoad && lastLine.P === R.pts ? lastLine : lines.get(R);
  if (!line || line.P !== R.pts) lines.set(R, (line = lineOf(R)));
  lastRoad = R; lastLine = line;
  const { n, G, B } = line, toSeg = (i) => { const o = 5 * i, t = clamp(((x - G[o]) * G[o + 2] + (z - G[o + 1]) * G[o + 3]) / G[o + 4], 0, 1), rx = x - G[o] - G[o + 2] * t, rz = z - G[o + 1] - G[o + 3] * t; return rx * rx + rz * rz; };
  // a distance the nearest point is within: the segment's that was nearest last time (the points come a metre or less
  // apart); from further off, the nearest box's. Then in the line's order (the first segment on ties) what a coordinate
  // alone does not rule out
  let limit = toSeg(line.seg);
  if (!(limit < 400)) {
    let near = 0, d0 = Infinity;
    for (let q = 0, b = 0; q < B.length; q += 4, b++) { const u = Math.max(B[q] - x, x - B[q + 2], 0), v = Math.max(B[q + 1] - z, z - B[q + 3], 0), d = u + v; if (d < d0) { d0 = d; near = b; } }
    for (let i = near * SPAN, e = Math.min(n, i + SPAN); i < e; i++) limit = Math.min(limit, toSeg(i));
  }
  limit = Math.sqrt(limit) + 1e-6;
  let best = Infinity, s = 0, lat = 0, end = false;
  for (let b = 0, q = 0; q < B.length; q += 4, b++) {
    if (B[q] - x > limit || x - B[q + 2] > limit || B[q + 1] - z > limit || z - B[q + 3] > limit) continue;
    for (let i = b * SPAN, o = 5 * i, e = Math.min(n, i + SPAN); i < e; i++, o += 5) {
      const ax = G[o], az = G[o + 1], dx = G[o + 2], dz = G[o + 3], L2 = G[o + 4];
      const t = clamp(((x - ax) * dx + (z - az) * dz) / L2, 0, 1);
      const rx = x - ax - dx * t, rz = z - az - dz * t;
      if (Math.abs(rx) > limit || Math.abs(rz) > limit || Math.abs(rx) >= best || Math.abs(rz) >= best) continue;
      const d = Math.hypot(rx, rz);
      if (d < best) {
        const len = Math.sqrt(L2);
        best = d; line.seg = i;
        s = R.pp0.s[i] + t * len;
        lat = ((x - ax) * -dz + (z - az) * dx) / len;
        end = (i === 0 && t === 0) || (i === n - 1 && t === 1);
      }
    }
  }
  if (end) return 0;
  if (!R.prof) return lat >= 0 ? R.st.hw - lat : R.st.hw + lat;
  const [f, eL, eR] = profileAt(R, s);
  return lat >= 0 ? f + R.st.hw + eR - lat : R.st.hw + eL - f + lat;
}
// Each concrete module is straight, even when the median curves. Fit
// overlapping boxes to that chord. The end points contribute |dx*dz|/L
// to the projected half-width. Reserve at least 2 cm of pad per end,
// including at 45 degrees where a square pad projects by sqrt(2).
function medianBoxes(boxes, a, b, width, height, kind, down = 0) { // (down: m its wall goes on under it)
  const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz);
  if (!L) return;
  const nx = -dz / L, nz = dx / L, half = width / 2;
  const reach = Math.abs(dx * dz) / L;
  const count = Math.max(1, Math.ceil(reach / (half - Math.min(half / 4, 0.02) * Math.SQRT2)));
  const pad = (half - reach / count) / (Math.abs(nx) + Math.abs(nz));
  let x = a[0], y = a[1], z = a[2];
  for (let i = 1; i <= count; i++) {
    const t = i / count, u = a[0] + dx * t, v = a[1] + (b[1] - a[1]) * t, w = a[2] + dz * t;
    boxes.push([Math.min(x, u) - pad, Math.min(y, v) - 0.2 - down, Math.max(x, u) + pad, Math.max(y, v) + height,
      Math.min(z, w) - pad, Math.max(z, w) + pad, kind, nx, nz]);
    x = u; y = v; z = w;
  }
}

const yawOf = (dx, dz) => Math.atan2(-dx, -dz);

// A deck sample can be a metre inside the pavement and does not include the parapet. Use the
// approach edge of its actual paving quad. A slight turn keeps the sign parallel to a shallow
// skew. For an oblique crossing keep it readable and leave room behind BOTH ends of the panel.
function bridgeMount(decks, sg, x, z, dx, dz, panel) {
  const face = panel.face_z, yaw = yawOf(dx, dz);
  const fallback = { x: x - dx * 1.56, z: z - dz * 1.56, yaw, stand: [1.46, 1.46] };
  if (!sg.q) return fallback;
  const q = sg.q;
  const side = (q[0][0] - q[1][0]) * dx + (q[0][1] - q[1][1]) * dz < 0 ? 0 : 1;
  const [ax, az] = q[side], [bx, bz] = q[side + 2];
  const length = Math.hypot(bx - ax, bz - az);
  if (length < 0.01) return fallback;
  let nx = (az - bz) / length, nz = (bx - ax) / length;
  if (nx * dx + nz * dz > 0) { nx = -nx; nz = -nz; }
  const approach = -(nx * dx + nz * dz);
  if (approach < 0.25) return fallback;
  const a = yaw + clamp(Math.atan2(dx * nz - dz * nx, approach), -0.42, 0.42);
  const s = Math.sin(a), c = Math.cos(a), half = panel.W / 2;
  // A panel may straddle a bend or a second adjoining deck. In the panel's frame the nearest
  // parapet is the outer envelope of all the paving edges, expanded by their thickness. Find
  // the distance out to that envelope at each bracket and over the width of the cabinet.
  const project = ([u, v]) => [(u - x) * c - (v - z) * s, (u - x) * s + (v - z) * c];
  const reach = (u, v, du, dv, at, radius) => {
    // Offset the segment along its outward normal. Past either end the offset is a circular cap.
    const t = Math.abs(du) < 1e-6 ? +(dv > 0)
      : clamp((at - u + Math.sign(du) * dv * radius / Math.hypot(du, dv)) / du, 0, 1);
    const h = radius * radius - (at - u - du * t) ** 2;
    return h < 0 ? -Infinity : v + dv * t + Math.sqrt(h);
  };
  const r = BRIDGE.barrier[0], bracket = 0.327 * panel.W;
  let front = -Infinity, left = -Infinity, right = -Infinity;
  // forEachNear extends a road to its sides only. Here an end of the sign can be on
  // another segment beyond the end of the one at its centre.
  for (const other of decks.segs) {
    if (!other.q || Math.min(other.ha, other.hb) > Math.max(sg.ha, sg.hb) + 0.6 ||
      Math.max(other.ha, other.hb) < Math.min(sg.ha, sg.hb) - 0.6) continue;
    const near = other.hw + half + 2;
    if (x < Math.min(other.ax, other.bx) - near || x > Math.max(other.ax, other.bx) + near ||
      z < Math.min(other.az, other.bz) - near || z > Math.max(other.az, other.bz) + near) continue;
    for (const i of [0, 1]) {
      const [u, v] = project(other.q[i]), [w, h] = project(other.q[i + 2]), du = w - u, dv = h - v;
      // The closest point over an interval is below the most forward end, clamped to the interval.
      const extent = reach(u, v, du, dv, clamp(dv > 0 ? w : u, -half, half), r + 0.416);
      if (!Number.isFinite(extent) || Math.abs(extent) > half + 3) continue;
      front = Math.max(front, extent);
      left = Math.max(left, reach(u, v, du, dv, -bracket, r));
      right = Math.max(right, reach(u, v, du, dv, bracket, r));
    }
  }
  if (!Number.isFinite(front)) return fallback;
  const arm = v => Number.isFinite(v) ? front - v : 1.46;
  return { x: x + s * (front - face), z: z + c * (front - face), yaw: a, stand: [arm(left), arm(right)] };
}
/** local (lx, lz) of a piece turned by yaw -> world offset [x, z] */
const rot = (yaw, lx, lz) => [lx * Math.cos(yaw) + lz * Math.sin(yaw), -lx * Math.sin(yaw) + lz * Math.cos(yaw)];

// ------------------------------------------------------------------ the plan
/** A line u m off the centre folds on itself here (turn radius under 2 |u| over +-2 m: a kink at a road's end). */
function kinked(ch, i, u) { const a = Math.max(0, i - 2), b = Math.min(ch.n - 1, i + 2); return Math.acos(clamp(ch.dx[a] * ch.dx[b] + ch.dz[a] * ch.dz[b], -1, 1)) * Math.abs(u) * 2 > (b - a); }

/**
 * The barriers between opposite carriageways close together: { med: chain -> { gap (m to the partner's edge, -1 none),
 * own (1: laid from this chain), runs [[i0, i1]] }, medU(ch, i) m right of the centre line, medY(ch, i) the height it
 * stands at }. With `beds`: planned with them (FreewayBeds.js buildBeds), before a floor tile is drawn, and beds.median
 * is the floor beside those that stand between two heights.
 */
export function planMedians(net, { chains, of, beds = null }) {
  const isDeck = (ch, i) => ch.dk[i] > RS.deck, at = (ch, i, u) => [ch.x[i] - ch.dz[i] * u, ch.z[i] + ch.dx[i] * u], tight = kinked;
  const yAt = (ch, i, x, z) => net.surfaceAt(ch.R[i], ch.s[i], x, z) + (isDeck(ch, i) ? 0.05 : 0);
  const medGap = beds ? INTERSTATE.median : RS.median.gap;
  const med = new Map(); // chain -> { gap: Float32Array (-1 none), own: Uint8Array }
  for (const ch of chains) {
    if (ch.link) continue;
    const gap = new Float32Array(ch.n).fill(-1), own = new Uint8Array(ch.n);
    for (let i = 0; i < ch.n; i++) {
      if (isDeck(ch, i) || ch.junc[i] || ch.openL[i] || tight(ch, i, ch.eL[i] + 6)) continue;
      const [lx, lz] = at(ch, i, -ch.eL[i]), ex = lx + ch.dz[i] * (medGap + 0.5), ez = lz - ch.dx[i] * (medGap + 0.5);
      const line = [Math.min(lx, ex), Math.min(lz, ez), Math.max(lx, ex), Math.max(lz, ez)]; // what may lie along the line below, asked once
      if (!net.segHash.someIn(...line, 0, (sg) => { const o = of.get(sg.road); return !o || o.ch !== ch; })) continue;
      const decks = net.deckHash.someIn(...line, 1, (sg) => !of.has(sg.road)), beside = net.segHash.along(...line, (sg) => { const o = of.get(sg.road); return !o || o.ch !== ch; });
      let px = 0, pz = 0, partner = null, other = false, asked = null; // (asked: the road asked about last at this point: it comes with several segments)
      const over = (sg) => {
        if (other) return;
        const road = sg.road, o = of.get(road), l = Math.hypot(sg.bx - sg.ax, sg.bz - sg.az) || 1, dot = ((sg.bx - sg.ax) * ch.dx[i] + (sg.bz - sg.az) * ch.dz[i]) / l;
        if (!(o && !o.ch.link && dot < -0.7)) other = true;
        else if (road !== asked) { asked = road; if (paved(road, px, pz) > 0) partner = road; }
      };
      for (let k = 0.5; k <= medGap + 0.5 && gap[i] < 0; k += 0.75) {
        px = lx + ch.dz[i] * k; pz = lz - ch.dx[i] * k;
        // (a street's deck at the median's height, over a cutting beside it: the barrier would close the street)
        let low = false;
        if (decks) net.deckHash.forEachNear(px, pz, 1, (sg, t) => { if (!of.has(sg.road) && sg.ha + (sg.hb - sg.ha) * t - net.gh(px, pz) < 1.5) low = true; });
        if (low) break;
        partner = asked = null;
        beside(px, pz, over);
        if (other) break;
        if (partner) { // back to its true paved edge, 0.1 m at a time
          let e = k; while (e > 0 && paved(partner, lx + ch.dz[i] * (e - 0.1), lz - ch.dx[i] * (e - 0.1)) > 0) e -= 0.1;
          if (e <= 0 && paved(partner, lx, lz) > 0.1) break; // the two overlap here (a lane opening): no room
          gap[i] = Math.max(0, e); own[i] = of.get(partner).ch.id > ch.id ? 1 : 0;
        }
      }
    }
    med.set(ch, { gap, own, runs: [] });
  }
  // halfway between the widest own edge and the nearest partner edge within 6 m (a road joint can step either):
  // never into either carriageway; NaN where they leave no room for a barrier
  const medU = (ch, i) => {
    const M = med.get(ch), g = M.gap, U = M.u || (M.u = new Float64Array(ch.n).fill(Infinity)); // (each asked for many times; no answer is +Infinity)
    if (U[i] !== Infinity) return U[i];
    let lo = 0, hi = Infinity;
    for (let k = Math.max(0, i - 6); k <= Math.min(ch.n - 1, i + 6); k++) { lo = Math.max(lo, ch.eL[k]); if (g[k] >= 0) hi = Math.min(hi, ch.eL[k] + g[k]); }
    return (U[i] = hi - lo >= BRIDGE.barrier[0] ? -(lo + hi) / 2 : NaN);
  };
  // the height that barrier stands at: the surface's; in a cutting with FreewayBeds, between carriageways at two heights,
  // the upper one's (the floor's lattice joins them with a ragged bank)
  const level1 = new Map(); // (each asked for many times)
  const medY1 = (ch, i) => {
    let L = level1.get(ch); if (!L) level1.set(ch, (L = new Float64Array(ch.n).fill(NaN)));
    return Number.isNaN(L[i]) ? (L[i] = medY0(ch, i)) : L[i];
  };
  const medY0 = (ch, i) => {
    const u = medU(ch, i), [x, z] = at(ch, i, u), y = yAt(ch, i, x, z), g = med.get(ch).gap[i];
    if (!(g >= 0) || !beds.cut.inside(x, z)) return y;
    const ya = net.gh(...at(ch, i, 0.4 - ch.eL[i])), yb = net.gh(...at(ch, i, -ch.eL[i] - g - 0.4)), M = INTERSTATE.gear.median, [a, b] = M.level, d = Math.abs(ya - yb), t = d > M.deep - 0.4 ? 0 : clamp((d - a) / (b - a), 0, 1); // (further apart: a wall's business, FreewaySteps.js)
    return y + (Math.max(ya, yb, y) - y) * t;
  };
  // the floor beside it there (MedianFloor.js): each half at its own carriageway's edge, all of it where the two differ by level[0]
  const floorRow = (ch, i) => {
    const u = medU(ch, i), g = med.get(ch).gap[i], [x, z] = at(ch, i, u), nx = -ch.dz[i], nz = ch.dx[i];
    const edge = (e, s) => { const y = beds.cut.floorAt(...at(ch, i, e)), v = beds.cut.floorAt(...at(ch, i, e + s * 1.5 * CUT.cell)); return Math.abs(v - y) > 0.12 ? v : y; }; // (as the ribbon's edge has it: RoadNetwork.js ribbon)
    const ya = edge(-ch.eL[i], 1), yb = edge(-ch.eL[i] - g, -1), M = INTERSTATE.gear.median, d = Math.abs(ya - yb);
    return [x, z, nx, nz, ya, yb, Math.max(-ch.eL[i] - u, u + ch.eL[i] + g), g >= 0 && d < M.deep - 0.4 && beds.cut.inside(x, z) ? clamp((d - M.level[0] / 2) / (M.level[0] / 2), 0, 1) : 0];
  };
  const medY = (ch, i) => {
    if (!beds) { const [x, z] = at(ch, i, medU(ch, i)); return yAt(ch, i, x, z); }
    let s = 0, n = 0; for (let k = -4; k <= 4; k++) if (i - Math.abs(k) >= 0 && i + Math.abs(k) < ch.n && !Number.isNaN(medU(ch, i + k)) && !Number.isNaN(medU(ch, i - k))) { s += medY1(ch, i + k); n++; }
    return s / n - INTERSTATE.gear.median.sunk;
  };
  for (const ch of chains) {
    const M = med.get(ch); if (!M) continue;
    // (a wide median's region starts where its two barriers part: the run ends there at full height)
    const open = (i) => !beds || !(beds.region(...at(ch, i, medU(ch, i))) > 0 || beds.solid.at(...at(ch, i, medU(ch, i))) < 0); // (nor behind the wall between two levels: FreewaySteps.js)
    M.runs = runs(ch.n, (i) => M.gap[i] >= 0 && M.own[i] && !Number.isNaN(medU(ch, i)) && open(i), RS.median.minRun);
    if (beds) for (const [i0, i1] of M.runs) for (const [a, b] of runs(ch.n, (i) => i >= i0 && i <= i1 && floorRow(ch, i)[7] > 0, 12)) { // (every 4 m; let go over its last 4 m)
      const F = []; for (let i = a; i <= b; i += i + 4 > b && i < b ? b - i : 4) { const r = floorRow(ch, i); r[7] *= Math.min(1, (i - a) / 4, (b - i) / 4); F.push(r); }
      (beds.median || (beds.median = new MedianFloor())).add(F);
    }
  }
  lastRoad = lastLine = null;
  return { med, medU, medY };
}

/**
 * Where every piece goes (pure data; MapWorld runs it through Roadside). meta: the kit's per-piece extras.
 * -> { items: [{ p, x, y, z, yaw, pitch, sz, face? }], faces: Map(key -> face spec), boxes: [[minX, minY, maxX, maxY,
 * minZ, maxZ, kind, nx?, nz?]], lamps: [[x, y, z]], spots: LooseSpot[], counts, hidden: [the barrier pieces of a bed left
 * out on a steep bank: { p, x, z, yaw, sz, g (its grade), aslope, boxes: [from, to] of its collider in boxes }] }
 * @param {import('./RoadNetwork.js').RoadNetwork} net @param {{ meta: Record<string, any>, raster?: any, raised?: { ring: number[][], minX: number, maxX: number, minZ: number, maxZ: number }[] | null, freeway?: Set<any>, thin?: boolean, walls?: { barrierAt: Function } | null, exits?: boolean, dressed?: boolean, beds?: any, exitSigns?: Map<string, any> | null, homes?: ((x: number, z: number) => number) | null, trees?: any }} o
 */
export function planRoadside(net, { meta, raster = null, raised = null, freeway = freewayRoads(net), thin = false, walls = null, exits: withExits = true, dressed = false, beds = null, exitSigns = null, homes = null, trees = null }) {
  const { chains, of } = beds || buildChains(net, freeway); // (beds: FreewayBeds.js, planned with the same chains)
  const items = [], boxes = [], lamps = [], spots = [], faces = new Map(), hidden = [];
  const counts = { gantries: 0, cantilevers: 0, barrierM: 0, railM: 0, lights: 0, speedSigns: 0, mergeSigns: 0, goreSigns: 0, barrels: 0, delineators: 0, colliders: 0 };
  const isDeck = (ch, i) => ch.dk[i] > RS.deck;
  const tight = kinked;
  const yAt = (ch, i, x, z) => net.surfaceAt(ch.R[i], ch.s[i], x, z) + (isDeck(ch, i) ? 0.05 : 0);
  const at = (ch, i, u) => [ch.x[i] - ch.dz[i] * u, ch.z[i] + ch.dx[i] * u]; // u: metres to the right of the centre line
  /** Something in the way at (x, z) within r: a building, water, another road, or a deck lower than top + 2 m overhead. */
  const blocked = (ch, x, z, r = 0.4, top = 1.5) => {
    if (raster && raster.any(x, z, r, RBIT.BUILDING | RBIT.WATER)) return true;
    if (lowDeck(x, z, r, top)) return true;
    let hit = false;
    // another road, or the chain's own pavement where its line kinks or a ramp joins at an angle
    net.segHash.forEachNear(x, z, r, (sg) => { const o = of.get(sg.road); if (!hit && (!o || o.ch !== ch || paved(sg.road, x, z) > -r)) hit = true; });
    return hit;
  };
  /** A deck (a road's or a track's) overhead at (x, z) lower than top + 2 m above the ground. */
  const lowDeck = (x, z, r, top) => {
    const g = net.gh(x, z), f = (sg, t) => { if (sg.ha + (sg.hb - sg.ha) * t - g < top + 2) hit = true; };
    let hit = false;
    net.deckHash.forEachNear(x, z, r, f);
    if (net.railDeckHash) net.railDeckHash.forEachNear(x, z, r, f);
    return hit;
  };
  const add = (p, x, y, z, yaw, o = {}) => { items.push({ p, x, y, z, yaw, pitch: 0, sz: 1, ...o }); return items[items.length - 1]; };
  const box = (cx, cz, hx, hz, y0, y1, kind) => { boxes.push([cx - hx, y0, cx + hx, y1, cz - hz, cz + hz, kind]); };
  const poleBox = (x, z, y, h, r) => box(x, z, r, r, y - 0.2, y + h, 3);
  const taken = []; // [x, z, r]: gantries and gores keep lights and signs away
  const near = (x, z) => taken.some((t) => (t[0] - x) ** 2 + (t[1] - z) ** 2 < t[2] * t[2]);

  /** Lay a run of modules on samples i0..i1 at lateral u(i): seq = [{ p, L, flip }] ends, mid piece repeated between. */
  const lay = (ch, i0, i1, u, mid, head = [], tail = [], kind = 6, half = 0.3, bodyU = 0, rev = false, h = null) => { // (h(i): its height, else the surface's)
    const P = [], Q = [], I = (k) => (rev ? i1 - k : i0 + k); // rev: the run from i1 back to i0 (a rail facing traffic on its left)
    for (let k = 0; k <= i1 - i0; k++) {
      const i = I(k), [x, z] = at(ch, i, u(i)), [bx, bz] = bodyU ? at(ch, i, u(i) + bodyU) : [x, z];
      P.push([x, h ? h(i) : yAt(ch, i, x, z), z]); Q.push([bx, bz, yAt(ch, i, bx, bz)]);
    }
    return layLine(P, Q, mid, head, tail, kind, half, false, !!h);
  };
  /** Lay a run of modules along the points P ([x, y, z]); Q ([x, z, y]): the line of its colliders (a rail's body). */
  const layLine = (P, Q, mid, head, tail, kind, half, bank = false, raised = false) => { // (bank: round a bed, over the floor's steps; raised: it may stand over the floor, on a footing)
    const A = [0]; for (let k = 1; k < P.length; k++) A.push(A[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][2] - P[k - 1][2]));
    const len = A[A.length - 1];
    let k0 = 0; // (the pieces come in order: from the last one's place)
    const pt = (a) => { let k = k0; while (k > 0 && A[k] >= a) k--; while (k < A.length - 2 && A[k + 1] < a) k++; k0 = k; const t = clamp((a - A[k]) / (A[k + 1] - A[k] || 1), 0, 1); return P[k].map((v, j) => v + (P[k + 1][j] - v) * t); };
    const median = mid === 'median-barrier', FOOT = INTERSTATE.gear.median.gap;
    const feet = []; // the stretches on a footing
    const piece = (p, a0, a1, flip) => {
      const [b0, b1] = flip ? [a1, a0] : [a0, a1], q0 = pt(b0), q1 = pt(b1);
      const dx = q1[0] - q0[0], dz = q1[2] - q0[2], l = Math.hypot(dx, dz) || 1;
      const n0 = boxes.length; let over = 0; // (m the floor falls away under it)
      if (raised) for (const q of [q0, q1, q0.map((v, j) => (v + q1[j]) / 2)]) for (const s of [-0.35, 0, 0.35]) { const x = q[0] - dz / l * s, z = q[2] + dx / l * s; over = Math.max(over, q[1] - (beds.median && beds.cut.inside(x, z) ? beds.level(x, z) : net.gh(x, z))); }
      if (median) medianBoxes(boxes, q0, q1, meta[mid].W || 2 * half, meta[mid].H, kind, over > FOOT ? over : 0);
      const g = (q1[1] - q0[1]) / l, mx = (q0[0] + q1[0]) / 2, mz = (q0[2] + q1[2]) / 2;
      if (over > FOOT) feet.push([a0, a1]);
      if (!bank) add(p, q0[0], q0[1], q0[2], yawOf(dx / l, dz / l), { pitch: Math.asin(clamp(g, -0.3, 0.3)), sz: l / meta[p].L });
      // on a bank steeper than 2 in 3 (concrete: 1 in 3) only the collider: Atlanta's floor drops 6 m from a ramp to the carriageway beside it. Part way up one too
      else if (Math.abs(g) < (median ? 0.35 : 0.67) && !beds.aslope(mx, mz, dz / l, -dx / l)) add(p, q0[0], q0[1], q0[2], yawOf(dx / l, dz / l), Math.abs(g) < 0.3 ? { pitch: Math.asin(g), sz: l / meta[p].L } : { pitch: Math.atan(g), sz: l * Math.hypot(1, g) / meta[p].L, run: l }); // (run: m along the ground, the piece stretched along the slope)
      else hidden.push({ p, x: q0[0], z: q0[2], yaw: yawOf(dx / l, dz / l), sz: l / meta[p].L, g, aslope: beds.aslope(mx, mz, dz / l, -dx / l), boxes: [n0, boxes.length] });
    };
    let a = 0;
    for (const e of head) { piece(e.p, a, a + meta[e.p].L, e.flip); a += meta[e.p].L; }
    const end = len - tail.reduce((t, e) => t + meta[e.p].L, 0), Lm = meta[mid].L, nm = Math.max(1, Math.round((end - a) / Lm)), step = (end - a) / nm;
    for (let k = 0; k < nm; k++) piece(mid, a + k * step, a + (k + 1) * step, false);
    a = end;
    for (const e of tail) { piece(e.p, a, a + meta[e.p].L, e.flip); a += meta[e.p].L; }
    for (let k = 0; k < feet.length;) { // one piece under up to four modules, as long as they lie in a line
      let e = k + 1; const f = feet[k];
      const line = (b) => { const p = pt(f[0]), q = pt(b); for (const t of [0.25, 0.5, 0.75]) { const m = pt(f[0] + (b - f[0]) * t); if (Math.hypot(p[0] + (q[0] - p[0]) * t - m[0], p[2] + (q[2] - p[2]) * t - m[2]) > 0.02 || Math.abs(p[1] + (q[1] - p[1]) * t - m[1]) > 0.04) return false; } return true; };
      while (e < feet.length && e < k + 4 && Math.abs(feet[e][0] - feet[e - 1][1]) < 0.01 && line(feet[e][1])) e++;
      const p = pt(f[0]), q = pt(feet[e - 1][1]), dx = q[0] - p[0], dz = q[2] - p[2], l = Math.hypot(dx, dz) || 1;
      add('median-footing', p[0], p[1], p[2], yawOf(dx / l, dz / l), { pitch: Math.asin(clamp((q[1] - p[1]) / l, -0.3, 0.3)), sz: l / meta['median-footing'].L }); counts.footings = (counts.footings || 0) + 1; k = e;
    }
    if (median) return len;
    // A rail faces traffic on its left only. Set its boxes back by
    // the distance each step's outer corner projects into the road.
    const limit = 0.5;
    const B = [];
    for (const q of Q) {
      const [x, z] = q, p = B[B.length - 1];
      if (p) { const dx = x - p[0], dz = z - p[1], n = Math.ceil(Math.abs(dx * dz) / (Math.hypot(dx, dz) || 1) / limit); for (let k = 1; k < n; k++) B.push(p.map((v, j) => v + (q[j] - v) * k / n)); }
      B.push(q);
    }
    for (let k = 0; k < B.length - 1;) {
      let j = k + 1;
      while (j + 1 < B.length) { const dx = B[j + 1][0] - B[k][0], dz = B[j + 1][1] - B[k][1], l = Math.hypot(dx, dz); if (l > 14 || Math.abs(dx * dz) / l > limit) break; j++; }
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (let q = k; q <= j; q++) { x0 = Math.min(x0, B[q][0]); x1 = Math.max(x1, B[q][0]); z0 = Math.min(z0, B[q][1]); z1 = Math.max(z1, B[q][1]); y0 = Math.min(y0, B[q][2]); y1 = Math.max(y1, B[q][2]); }
      const dx = B[j][0] - B[k][0], dz = B[j][1] - B[k][1], l = Math.hypot(dx, dz) || 1;
      const e = kind === 6 ? Math.abs(dx * dz) / l + half * (Math.abs(dx) + Math.abs(dz) - l) / l : 0;
      const sx = -dz / l * e, sz = dx / l * e;
      boxes.push([x0 - half + sx, y0 - 0.2, x1 + half + sx, y1 + meta[mid].H, z0 - half + sz, z1 + half + sz, kind]);
      k = j;
    }
    return len;
  };

  // ---- median barrier: halfway between opposite main carriageways close together on the ground
  const { med, medU, medY } = (beds && beds.medians) || planMedians(net, { chains, of, beds });
  for (const ch of chains) {
    const M = med.get(ch); if (!M) continue;
    const joins = (i) => beds && [2, 4, 6].some((d) => [i - d, i + d].some((k) => k >= 0 && k < ch.n && beds.region(...at(ch, k, medU(ch, i))) > 0));
    for (const [i0, i1] of M.runs) {
      const end = beds && !thin && meta['crash-cushion'] && i1 - i0 > 30 ? 'crash-cushion' : 'median-barrier-taper'; // (an interstate's: a cushion before the end, 5.13)
      counts.barrierM += lay(ch, i0, i1, (i) => medU(ch, i), 'median-barrier', joins(i0) ? [] : [{ p: end, flip: true }], joins(i1) ? [] : [{ p: end }], undefined, undefined, 0, false, beds && ((i) => medY(ch, i)));
    }
  }

  // ---- the barriers round an interstate's beds (FreewayBeds.js): concrete along the medians, guardrail elsewhere
  if (beds) for (const L of beds.lines) {
    const y = (x, z) => net.gh(x, z), P = [], half = L.style ? 0.3 : 0.28, fore = L.style ? 0 : 0.19;
    for (let k = 0; k + 1 < L.P.length; k++) { // (a point every metre at least: the floor's height under it)
      const [a, b] = [L.P[k], L.P[k + 1]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])));
      for (let j = 0; j < n; j++) P.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]);
    }
    P.push(L.P[L.P.length - 1]);
    // the region lies on the line's right: a rail faces left, its body between the line and the road
    const Q = fore ? P.map((p, k) => { const a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = p[0] + (b[1] - a[1]) / l * fore, z = p[1] - (b[0] - a[0]) / l * fore; return [x, z, y(x, z)]; }) : P.map((p) => [p[0], p[1], y(p[0], p[1])]);
    const m = layLine(P.map((p) => [p[0], y(p[0], p[1]), p[1]]), Q, L.style ? 'median-barrier' : 'guardrail', [], [], 6, half, true);
    if (L.style) counts.barrierM += m; else counts.railM += m;
    counts.bedM = (counts.bedM || 0) + m;
  }
  /** How far off the edge of side (1 right, -1 left) something stands clear behind a bed's barrier at sample i (0: none there). */
  const behind = (ch, i, side) => (beds ? beds.behind(...at(ch, i, side > 0 ? ch.eR[i] : -ch.eL[i]), -ch.dz[i] * side, ch.dx[i] * side) : 0);

  // ---- gantries and gores at exits, merge warnings before on-ramps
  const exitMiles = new Map(); // chain -> [[sample, mile]]: the numbered exits along it
  const exits = [], ahead = [], merges = []; // ahead: each exit's gore start on its main chain, for the dressed signs; merges: each entrance's on its ramp's
  for (const Rr of net.roads) for (const G of Rr.gores || []) {
    const m0 = G.pts[0].main, last = G.pts[G.pts.length - 1];
    if (!m0 || !freeway.has(Rr) || !of.has(m0.R)) continue;
    if (G.merge) {
      const o = of.get(Rr), xg = Math.abs(last.x - G.pts[0].x), Lr = Rr.pp0.L;
      if (!o) continue;
      const g0 = o.c0 + Lr - xg, i = Math.round(Math.max(g0 - RS.merge.before, 8)); // a short ramp: as early as it can
      merges.push({ ch: o.ch, c: g0 });
      if (i > g0 - 10 || i >= o.ch.n) continue;
      const ch = o.ch, dk = isDeck(ch, i), [x, z] = at(ch, i, dk ? ch.eR[i] - 0.2 : ch.eR[i] + (behind(ch, i, 1) || 1.6));
      if (!dk && blocked(ch, x, z, 0.5, 3.5)) continue;
      add('sign-diamond', x, yAt(ch, i, x, z) + (dk ? 0.9 : 0), z, yawOf(ch.dx[i], ch.dz[i]), { face: 'merge' });
      counts.mergeSigns++;
      continue;
    }
    exits.push({ Rr, G, m0, last });
  }
  for (const { Rr, G, m0, last } of exits) {
    const info = exitSigns && exitSigns.get(key(Rr.r.p[0])); // the map's exit here: its number, routes and streets
    // gore: an exit sign at its wide end, five impact barrels in front of it
    const C = G.chain, L = (c) => { const P = G.pts; let k = 0; while (k < P.length - 2 && P[k + 1].c < c) k++; const t = clamp((c - P[k].c) / (P[k + 1].c - P[k].c || 1), 0, 1); return P[k].L + (P[k + 1].L - P[k].L) * t; };
    const cG = last.c, side = G.side, mR = last.main || m0, hw = last.e ?? G.hw; // (hw: the main road's edge at the gore)
    const gap = (c) => { const l = L(c); return [l - G.hwR - hw, (hw + l - G.hwR) / 2]; };
    const [sx, sz] = C.off(cG - 0.3, side * gap(cG - 0.3)[1]), [, , gdx, gdz] = C.at(cG);
    const sy = net.surfaceAt(mR.R, mR.s, sx, sz);
    let street = false; net.segHash.forEachNear(sx, sz, 0.5, (sg) => { if (sg.road && !freeway.has(sg.road)) street = true; }); // a crossing street
    if (!street && (sy - net.gh(sx, sz) > RS.deck || !lowDeck(sx, sz, 0.5, 3.1))) { add('sign-gore', sx, sy + 0.05, sz, yawOf(gdx, gdz), { face: `gore:${side}${info && info.n ? `:${info.n}` : ''}` }); counts.goreSigns++; }
    taken.push([sx, sz, 30]);
    for (const [c, n] of [[cG - 1.4, 2], [cG - 2.5, 2], [cG - 3.6, 1]]) {
      const [w, u] = gap(c), k = w > 2.2 ? n : 1;
      for (let j = 0; j < k; j++) { const [bx, bz] = C.off(c, side * (u + (k > 1 ? (j - 0.5) * 1.05 : 0))); spots.push({ type: 'impactBarrel', x: bx, z: bz, yaw: 0 }); counts.barrels++; }
    }
    // gantry: `before` m upstream of the gore's start on the main carriageway
    const o = of.get(m0.R), ch = o.ch, c0 = o.c0 + m0.s - G.pts[0].c;
    if (info && parseInt(info.n, 10)) (exitMiles.get(ch) || exitMiles.set(ch, []).get(ch)).push([Math.round(c0), parseInt(info.n, 10)]);
    const dest = (info && info.sign) || (dressed && Rr.r.destination) || destination(net, Rr, freeway, of), i0 = Math.round(c0 - RS.gantry.before);
    ahead.push({ ch, c: c0, dest, side });
    for (const i of i0 >= 10 ? [i0, i0 - 40, i0 + 40, i0 + 80] : [Math.round(c0 - 60)]) { // nearby if the place is taken
      if (i >= 10 && i < Math.min(ch.n, c0 - 30) && placeGantry(ch, i, side, dest, m0.R.r.n || '')) break;
    }
  }

  /**
   * A gantry over the carriageway at sample i, or a cantilever: the exit's panel over its lane and the road's own, or a
   * message sign. bar (Corridor.js, after the lights): where one barrier stands between the carriageways the left tower
   * stands on it; plate: the distance on a small panel in place of the road's, and no cantilever.
   */
  function placeGantry(ch, i, side, dest, road, message = null, { bar = false, plate = '' } = {}) {
    const dx = ch.dx[i], dz = ch.dz[i], yaw = yawOf(dx, dz), dk = isDeck(ch, i), eL = ch.eL[i], eR = ch.eR[i], R = ch.R[i];
    // On a bridge the tower straddles the barrier at the edge of the deck.
    const cl = dk ? BRIDGE.barrier[0] / 2 : RS.gantry.clear, W = meta['gantry-panel-large'].W, lane = R.st.laneW, sh = R.st.sh;
    const onBar = bar && !dk && med.get(ch) && med.get(ch).gap[i] >= 0 && !Number.isNaN(medU(ch, i));
    const uL = onBar ? medU(ch, i) : -(eL + ((!dk && behind(ch, i, -1)) || cl)), uR = eR + ((!dk && behind(ch, i, 1)) || cl);
    const P = (u) => at(ch, i, u);
    const leftOk = dk || (onBar ? !lowDeck(...P(uL), 1.2, 8) && !litNear(...P(uL), 5) : false) || (!onBar && !blocked(ch, ...P(uL), 1.2, 8) && !(med.get(ch) && med.get(ch).gap[i] >= 0));
    const rightOk = dk || (!blocked(ch, ...P(uR), 1.2, 8) && !(bar && litNear(...P(uR), 5)));
    const ex = side > 0 ? eR - sh[1] - lane / 2 : -(eL - sh[0] - lane / 2);
    const exitFace = `${dest.includes('|') ? 'guide' : 'exit'}:${dest}:${side}`, thruFace = `thru:${road}:${compass(dx, dz)}`;
    // open sky over the span and RS.gantry.sky metres of road each side: no building standing on the road or
    // spanning it overhead (a raised part, MapWorld.raised)
    const over = (x, z) => (raised || []).some((b) => x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && pointInRing(x, z, b.ring));
    const under = (u0, u1) => {
      const K = Math.round(RS.gantry.sky / 3);
      for (let u = u0; u <= u1; u += 2) for (let k = -K; k <= K; k++) {
        const a = k * 3;
        if (a && (u < -eL + 0.5 || u > eR - 0.5)) continue; // off the paved width: only the span itself
        const [x0, z0] = P(u), x = x0 + a * dx, z = z0 + a * dz;
        if ((!(dressed && dk) && raster && raster.any(x, z, 0.5, RBIT.BUILDING)) || over(x, z)) return true; // (a deck stands over a building's foot beside it)
      }
      return false;
    };
    if (leftOk && rightOk && !under(uL, uR)) {
      const span = uR - uL, n = Math.max(1, Math.round(span / meta['gantry-truss'].L)), sz = span / (n * meta['gantry-truss'].L);
      const [xl, zl] = P(uL), [xr, zr] = P(uR), yl = yAt(ch, i, xl, zl), yr = yAt(ch, i, xr, zr), y = (yl + yr) / 2;
      for (const [x, z, yy] of [[xl, zl, yl], [xr, zr, yr]]) {
        add('gantry-tower', x, yy, z, yaw);
        // The two round footings follow the road. A single bounding box
        // around the rotated pair could clip a car in the adjacent lane.
        const half = (meta['gantry-tower'].truss_depth ?? 1.22) / 2;
        for (const a of [-half, half]) box(x + a * dx, z + a * dz, 0.38, 0.38, yy - 0.2, yy + 7.8, 3);
      }
      for (let k = 0; k < n; k++) { const [x, z] = P(uL + k * meta['gantry-truss'].L * sz); add('gantry-truss', x, y, z, yaw - Math.PI / 2, { sz }); }
      if (message) { const [mx, mz] = P((eR - eL) / 2); add('gantry-message', mx, y, mz, yaw, { face: message }); counts.messages = (counts.messages || 0) + 1; taken.push([...P(0), 25]); return true; }
      const lo = uL + 0.6 + W / 2, hi = uR - 0.6 - W / 2, ue = clamp(ex, lo, hi);
      const [ax, az] = P(ue); add('gantry-panel-large', ax, y, az, yaw, { face: exitFace });
      const ut = side > 0 ? ue - W - 0.6 : ue + W + 0.6;
      if (plate) {
        const w = meta['gantry-panel-small'].W, up = ue - Math.sign(side) * (W / 2 + 0.3 + w / 2);
        if (up - w / 2 > uL + 0.4 && up + w / 2 < uR - 0.4) { const [tx, tz] = P(up); add('gantry-panel-small', tx, y, tz, yaw, { face: `dist:${plate}` }); }
      } else if (road && ut >= lo - 1e-6 && ut <= hi + 1e-6) { const [tx, tz] = P(ut); add('gantry-panel-large', tx, y, tz, yaw, { face: thruFace }); }
      counts.gantries++;
    } else if (!message && !plate && rightOk && side > 0 && !dk && !under(eR - 8, uR)) {
      const [x, z] = P(uR), y = yAt(ch, i, x, z), px = meta['gantry-cantilever'].panel_x;
      add('gantry-cantilever', x, y, z, yaw);
      poleBox(x, z, y, 7.9, 0.35);
      const lx = clamp(-(uR - eR + sh[1] + lane / 2), px[1] + W / 2, px[0] - W / 2), [ox, oz] = rot(yaw, lx, 0);
      add('gantry-panel-large', x + ox, y, z + oz, yaw, { face: exitFace });
      counts.cantilevers++;
    } else return false;
    const [cx, cz] = P(0); taken.push([cx, cz, 25]);
    return true;
  }

  if (dressed) dressSigns();

  /**
   * The dressed signs (WORLD_STANDARD 5.10; MapWorld roadside.dressed): an exit direction sign over the exit lane at its
   * gore (a gantry, else a cantilever), guide panels on the fascia of every street bridge over a main carriageway (the
   * next exit within RS.dressed.next m, the freeway's name and direction, the bridge's street on a smaller panel), and
   * the name of every street a carriageway's deck passes over on a panel on its barrier.
   */
  function dressSigns() {
    const D = RS.dressed;
    for (const { ch, c, dest, side } of ahead) {
      const i = Math.round(c) - D.gore, Rm = ch.R[Math.max(0, Math.min(ch.n - 1, i))];
      for (const j of [i, i - 15, i - 30]) if (j >= 10 && j < ch.n && placeGantry(ch, j, side, dest, Rm.r.n || '')) break;
    }
    const over = (ch, i, u) => { // a street's deck over (u m right of the centre line at sample i): its road and surface height
      const [x, z] = at(ch, i, u), y = yAt(ch, i, x, z);
      let hit = null;
      net.deckHash.forEachNear(x, z, 0, (sg, t) => { const h = sg.ha + (sg.hb - sg.ha) * t; if (!of.has(sg.road) && !freeway.has(sg.road) && h > y + 4 && (!hit || h < hit.h)) hit = { R: sg.road, h, sg }; });
      return hit;
    };
    for (const ch of chains) {
      if (ch.link) continue;
      // bridge-mounted panels: per street deck over the carriageway, its first sample under it from the approach
      const done = []; // [street, sample]: one set per bridge (a street's deck in pieces)
      for (let i = 1; i < ch.n; i++) {
        const b = over(ch, i, 0);
        if (!b || over(ch, i - 1, 0) || done.some((d) => (d[0] === b.R.r.n || !b.R.r.n || !d[0]) && i - d[1] < 40)) continue;
        done.push([b.R.r.n, i]);
        const name = b.R.r.n || '', dx = ch.dx[i], dz = ch.dz[i], eL = ch.eL[i], eR = ch.eR[i];
        const next = ahead.filter((a) => a.ch === ch && a.c > i + 20 && a.c < i + D.next).sort((p, q) => p.c - q.c)[0];
        const L = meta['gantry-panel-large'], Sm = meta['gantry-panel-small'];
        // the panel's face just in front of the fascia at its own lateral place (a skewed bridge's fascia runs across)
        const mount = (p, u, face) => {
          let k = i; while (k > Math.max(0, i - 12) && over(ch, k - 1, u)) k--;
          while (k < Math.min(ch.n - 1, i + 12) && !over(ch, k, u)) k++;
          const h = over(ch, k, u); if (!h) return;
          const [x, z] = at(ch, k, u), y = h.h - BRIDGE.depth.other + 0.05 - meta[p].bottom_y;
          const m = bridgeMount(net.deckHash, h.sg, x, z, dx, dz, meta[p]);
          add(p, m.x, y, m.z, m.yaw, { face, stand: m.stand });
          counts.bridgeSigns = (counts.bridgeSigns || 0) + 1;
        };
        const width = eL + eR, road = ch.R[i].r.n || '';
        if (next && width > 2 * L.W + 2) {
          const ue = clamp(next.side > 0 ? eR - L.W / 2 - 0.6 : -eL + L.W / 2 + 0.6, -eL + L.W / 2, eR - L.W / 2);
          mount('gantry-panel-large', ue, `${next.dest.includes('|') ? 'guide' : 'exit'}:${next.dest}:${next.side}`);
          if (road) mount('gantry-panel-large', ue - next.side * (L.W + 0.6), `thru:${road}:${compass(dx, dz)}`);
        } else if (road) mount('gantry-panel-large', (eR - eL) / 2, `thru:${road}:${compass(dx, dz)}`);
        if (name && width > L.W + Sm.W + 3) mount('gantry-panel-small', -eL + Sm.W / 2 + 0.8, `name:${name}`);
        taken.push([...at(ch, i, 0), 20]);
      }
      // the streets a deck passes over: their name on a panel standing on the right barrier, facing the traffic
      if (!meta['sign-wide']) continue;
      const seen = new Set();
      for (let i = 30; i < ch.n - 5; i++) {
        if (!isDeck(ch, i) || ch.dk[i] < 4) continue;
        let st = null;
        net.segHash.forEachNear(ch.x[i], ch.z[i], 0, (sg) => { const R = sg.road; if (!st && R.r.n && !freeway.has(R) && !R.bridge && !R.st.minor && R.st.base !== 'service') st = R; });
        if (!st || seen.has(st.r.n)) continue;
        seen.add(st.r.n);
        const k = i - D.under, [x, z] = at(ch, k, ch.eR[k] + BRIDGE.barrier[0] / 2);
        if (k < 0 || !isDeck(ch, k)) continue;
        add('sign-wide', x, yAt(ch, k, x, z) + BRIDGE.barrier[1] - 0.05, z, yawOf(ch.dx[k], ch.dz[k]), { face: `name:${st.r.n}` });
        counts.bridgeSigns = (counts.bridgeSigns || 0) + 1;
      }
    }
  }

  // ---- guardrail along the right edge of every ground-level carriageway and ramp (a one-lane ramp's further out: a car
  // drifts wide on it), not along the strip where a ramp splits from or joins another freeway's paving
  const rail = new Map();
  /** Another freeway carriageway's paving within RS.rail.gore of (x, z). */
  const gore = (ch, x, z) => { let hit = false; net.segHash.forEachNear(x, z, RS.rail.gore, (sg) => { const o = of.get(sg.road); if (!hit && o && o.ch !== ch && paved(sg.road, x, z) > -RS.rail.gore) hit = true; }); return hit; };
  for (const ch of chains) {
    const ok = new Uint8Array(ch.n), face = ch.link ? RS.rail.ramp : RS.rail.face, bedded = beds && beds.flare(ch, 1);
    for (let i = 0; i < ch.n; i++) {
      if (bedded && bedded[i] >= 1) continue; // (a bed's barrier stands there)
      if (isDeck(ch, Math.max(0, i - 3)) || isDeck(ch, i) || isDeck(ch, Math.min(ch.n - 1, i + 3)) || ch.openR[i] || ch.junc[i] || tight(ch, i, ch.eR[i] + 1)) continue;
      const [x, z] = at(ch, i, ch.eR[i] + face + 0.5);
      ok[i] = blocked(ch, x, z, 0.5) || lowDeck(x, z, 1, 1.5) || (walls && walls.barrierAt(x, z, 2.5)) || gore(ch, x, z) ? 0 : 1; // (a metre clear of another road's deck; a wall's barrier is the rail)
    }
    for (const [i0, i1] of runs(ch.n, (i) => ok[i], RS.rail.minRun)) {
      counts.railM += lay(ch, i0, i1, (i) => ch.eR[i] + (bedded && bedded[i] ? beds.ease(ch, i, 1, face + 0.464, bedded[i]) : face + 0.464), 'guardrail', [{ p: 'guardrail-terminal' }], [], 6, 0.28, -0.19);
    }
    rail.set(ch, ok);
  }

  // ---- lights: twin arms on the median barrier, single arms at the right edge (on a deck: on its barrier)
  const lit = new Map(), LIT = 25, litKey = (i, k) => i * 65536 + k, tall = beds ? masts({ net, raster, chains, med, medU, at, near, add, poleBox, counts, lamps, beds, paved }) : [], optics = INTERSTATE.gear.lamp;
  const light = (p, x, y, z, yaw, pole) => {
    const i = Math.floor(x / LIT), k = Math.floor(z / LIT);
    for (let a = i - 1; a <= i + 1; a++) for (let b = k - 1; b <= k + 1; b++) { const L = lit.get(litKey(a, b)); if (L && L.some((q) => (q[0] - x) ** 2 + (q[1] - z) ** 2 < LIT * LIT)) return false; }
    if (near(x, z) || tall.some((q) => (q[0] - x) ** 2 + (q[1] - z) ** 2 < INTERSTATE.gear.mast.apart ** 2)) return false;
    const L = lit.get(litKey(i, k)); if (L) L.push([x, z]); else lit.set(litKey(i, k), [[x, z]]);
    add(p, x, y, z, yaw);
    for (const h of meta[p].lamp_heads) { const [ox, oz] = rot(yaw, h[0], h[2]); lamps.push(beds ? [x + ox, y + h[1], z + oz, 1, optics] : [x + ox, y + h[1], z + oz]); }
    if (pole) poleBox(x, z, y, 10, 0.25);
    counts.lights++;
    return true;
  };
  /** A deck over a pole that stands on (x, z) at height y, within its arms' reach. */
  const underDeck = (x, z, y) => { let on = false; net.deckHash.forEachNear(x, z, 3, (sg, t, lat) => { const h = sg.ha + (sg.hb - sg.ha) * t; if (Math.abs(lat) < sg.hw + 3 && h > y + 2 && h < y + 12) on = true; }); return on; };
  function litNear(x, z, r) { const i = Math.floor(x / LIT), k = Math.floor(z / LIT); for (let a = i - 1; a <= i + 1; a++) for (let b = k - 1; b <= k + 1; b++) { const L = lit.get(litKey(a, b)); if (L && L.some((q) => (q[0] - x) ** 2 + (q[1] - z) ** 2 < r * r)) return true; } return tall.some((q) => (q[0] - x) ** 2 + (q[1] - z) ** 2 < r * r); }
  const lightAt = (ch, i, M) => {
    const yaw = yawOf(ch.dx[i], ch.dz[i]);
    if (M && M.gap[i] >= 0) {
      if (!M.own[i] || Number.isNaN(medU(ch, i))) return M.own[i] ? false : null; // (the partner's chain lights it)
      const [x, z] = at(ch, i, medU(ch, i)), y = medY(ch, i);
      return !underDeck(x, z, y) && light('light-twin', x, y, z, yaw, true); // (not up through a bridge over it)
    } else if (ch.dk[i] > 3) {
      const [x, z] = at(ch, i, ch.eR[i] - 0.18);
      let other = false; // another deck beside this one (two ramps' decks side by side): no barrier there to stand on
      net.deckHash.forEachNear(x, z, 0, (sg) => { const o = of.get(sg.road); if ((!o || o.ch !== ch) && paved(sg.road, x, z) > -0.35) other = true; });
      return !other && light('light-single', x, yAt(ch, i, x, z) + 0.9, z, yaw, false);
    }
    const [x, z] = at(ch, i, ch.eR[i] + ((!isDeck(ch, i) && behind(ch, i, 1)) || RS.light.setback));
    return !isDeck(ch, i) && !blocked(ch, x, z, 0.6, 14) && light('light-single', x, yAt(ch, i, x, z), z, yaw, true);
  };
  for (const ch of chains) {
    const M = med.get(ch);
    for (let i = Math.round(RS.light.spacing / 2); i < ch.n; i += RS.light.spacing) {
      // dressed: a pole that cannot stand at its place moves up to `shift` m along (no dark gap of twice the spacing)
      if (lightAt(ch, i, M) !== false || !dressed) continue;
      for (const d of RS.light.shift) if (i + d >= 0 && i + d < ch.n && lightAt(ch, i + d, M)) break;
    }
  }

  // ---- speed limit signs on the main carriageways
  for (const ch of chains) {
    if (ch.link) continue;
    for (let i = RS.speed.first; i < ch.n - 20; i += RS.speed.spacing) {
      if (isDeck(ch, i)) continue;
      const [x, z] = at(ch, i, ch.eR[i] + (behind(ch, i, 1) || 2.6));
      if (near(x, z) || blocked(ch, x, z, 0.5, 3.1)) continue;
      add('sign-rect', x, yAt(ch, i, x, z), z, yawOf(ch.dx[i], ch.dz[i]), { face: `speed:${ch.R[i].r.ms || RS.speed.mph[ch.R[i].st.base] || 55}` });
      counts.speedSigns++;
    }
  }

  // ---- delineators along ramp curves, outside the curve where no rail stands
  if (!thin) for (const ch of chains) {
    if (!ch.link) continue;
    for (let i = 8; i < ch.n - 8; i += RS.delineator.spacing) {
      const a = i - 6, b = i + 6, cr = ch.dx[a] * ch.dz[b] - ch.dz[a] * ch.dx[b], ang = Math.acos(clamp(ch.dx[a] * ch.dx[b] + ch.dz[a] * ch.dz[b], -1, 1));
      if (ang < 12 / RS.delineator.radius || isDeck(ch, i) || ch.junc[i]) continue;
      const side = cr > 0 ? -1 : 1;
      if (side > 0 && (rail.get(ch)[i] || ch.openR[i])) continue;
      if (side < 0 && ch.openL[i]) continue;
      const [x, z] = at(ch, i, side > 0 ? ch.eR[i] + 0.6 : -(ch.eL[i] + 0.6));
      if (blocked(ch, x, z, 0.3)) continue;
      add('delineator', x, yAt(ch, i, x, z), z, yawOf(ch.dx[i], ch.dz[i]));
      counts.delineators++;
    }
  }
  // ---- exits and entrances (Exits.js): rail on the island side behind a gore and outside ramp curves, chevron boards, delineators
  if (withExits) planExits({ net, chains, of, freeway, meta, thin, walls, rail, items, counts, at, yAt, isDeck, tight, blocked, lowDeck, lay, add, paved, beds, behind });
  // ---- an interstate's small furniture: markers, call boxes, inlets, reflectors, screens, message signs (FreewayFurniture.js)
  if (beds) furnish({ net, chains, med, medU, medY, at, yAt, isDeck, blocked, lowDeck, near, behind, add, box, counts, thin, beds, placeGantry, exitMiles });
  // ---- what stands beside it: noise walls, cameras, ramp meters, rule and service signs, treads (Corridor.js)
  if (beds && !thin && meta['camera-pole']) corridor({ net, raster, chains, freeway, meta, at, yAt, isDeck, blocked, lowDeck, near, behind, add, boxes, poleBox, counts, beds, walls, homes, trees, items, ahead, merges, taken, placeGantry, paved });
  counts.barrierM = Math.round(counts.barrierM); counts.railM = Math.round(counts.railM); counts.colliders = boxes.length;
  for (const it of items) if (it.face && !faces.has(it.face)) faces.set(it.face, it.p);
  lastRoad = lastLine = null;
  return { items, faces, boxes, lamps, spots, counts, hidden, chains: chains.length };
}

const compass = (dx, dz) => (Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'EAST' : 'WEST') : dz > 0 ? 'SOUTH' : 'NORTH'); // bake frame: x east, z south

/**
 * The map's numbered exits (`exits`: { p, n, to, r, x }, bake frame) by the place their ramp starts, in the world's
 * frame -> Map(key -> { n, sign: 'number|line|line|line' }); those without a ramp in the game (x) are left out.
 */
export function exitSigns(data, offset) {
  if (!data || !data.exits) return null;
  const out = new Map();
  for (const e of data.exits) {
    if (e.x) continue;
    const route = (e.r || []).slice(0, 2).join('  '), to = (e.to || []).filter(Boolean).slice(0, route ? 1 : 2);
    if (route || to.length) out.set(key([e.p[0] - offset.x, e.p[1] - offset.z]), { n: e.n || '', sign: [e.n || '', route, ...to].join('|') });
  }
  return out;
}

/** The name of the street an exit ramp leads to: the named non-freeway road at (or nearest) its far end. */
function destination(net, Rr, freeway, of) {
  const o = of.get(Rr), seg = o.ch.segs[o.ch.segs.length - 1].R, p = seg.pts[seg.pts.length - 1], k = key(p);
  let best = '', bd = 40;
  for (const R of net.roads) {
    if (freeway.has(R) || R.st.minor || !R.r.n) continue;
    if (R.pts.some((q) => key(q) === k)) return R.r.n;
  }
  net.segHash.forEachNear(p[0], p[1], 40, (sg, t, lat, d) => { const R = sg.road; if (R && R.r && R.r.n && !freeway.has(R) && d < bd) { bd = d; best = R.r.n; } });
  return best;
}

// ------------------------------------------------------------------ sign faces (a canvas atlas)
const GREEN = '#0b6b3c', ABBR = { Street: 'St', Avenue: 'Ave', Boulevard: 'Blvd', Drive: 'Dr', Road: 'Rd', Parkway: 'Pkwy', Place: 'Pl', Expressway: 'Expy', Northeast: 'NE', Northwest: 'NW', Southeast: 'SE', Southwest: 'SW' };
const shortName = (n) => String(n || '').split(/\s+/).map((w, i, a) => {
  if (i === 0 && w === 'Boulevard') return w; // Atlanta's Boulevard SE is a street name in its own right
  if (i > 0 && i === a.length - 1 && /^(North|South|East|West)$/.test(w)) return w[0];
  return ABBR[w] || w;
}).join(' ');
function arrow(ctx, x, y, s, ang) { // a thick arrow pointing at angle ang (0 up, + clockwise)
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.beginPath();
  ctx.moveTo(0, -s); ctx.lineTo(s * 0.6, -s * 0.25); ctx.lineTo(s * 0.2, -s * 0.25); ctx.lineTo(s * 0.2, s); ctx.lineTo(-s * 0.2, s); ctx.lineTo(-s * 0.2, -s * 0.25); ctx.lineTo(-s * 0.6, -s * 0.25);
  ctx.closePath(); ctx.fill(); ctx.restore();
}
function drawFace(ctx, k, w, h) {
  const [kind, a, b] = k.split(':');
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (drawInterstate(ctx, kind, a, b, w, h) || drawRule(ctx, kind, a, w, h)) return;
  if (kind === 'speed') {
    ctx.fillStyle = '#f2f2ee'; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = '#111'; ctx.lineWidth = w * 0.04; ctx.strokeRect(w * 0.06, w * 0.06, w * 0.88, h - w * 0.12);
    ctx.fillStyle = '#111'; shrinkText(ctx, 'SPEED', w / 2, h * 0.2, w * 0.8, h * 0.15); shrinkText(ctx, 'LIMIT', w / 2, h * 0.38, w * 0.8, h * 0.15); shrinkText(ctx, a, w / 2, h * 0.68, w * 0.8, h * 0.36);
    return;
  }
  if (kind === 'merge') { // yellow diamond with a merging lane symbol
    ctx.fillStyle = '#f2c200'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#111'; ctx.lineWidth = w * 0.03; ctx.beginPath(); ctx.moveTo(w / 2, w * 0.05); ctx.lineTo(w * 0.95, h / 2); ctx.lineTo(w / 2, h * 0.95); ctx.lineTo(w * 0.05, h / 2); ctx.closePath(); ctx.stroke();
    ctx.fillStyle = '#111'; arrow(ctx, w * 0.46, h * 0.5, h * 0.24, 0);
    ctx.lineWidth = w * 0.07; ctx.strokeStyle = '#111'; ctx.beginPath(); ctx.moveTo(w * 0.66, h * 0.74); ctx.quadraticCurveTo(w * 0.62, h * 0.55, w * 0.49, h * 0.47); ctx.stroke();
    return;
  }
  if (kind === 'chevron') { // a curve's chevron board: black chevron on yellow, pointing the way the road turns
    ctx.fillStyle = '#f2c200'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#111'; ctx.save(); ctx.translate(w / 2, h / 2); ctx.scale(+a > 0 ? 1 : -1, 1); ctx.beginPath();
    ctx.moveTo(-w * 0.34, -h * 0.4); ctx.lineTo(-w * 0.02, -h * 0.4); ctx.lineTo(w * 0.34, 0); ctx.lineTo(-w * 0.02, h * 0.4); ctx.lineTo(-w * 0.34, h * 0.4); ctx.lineTo(0, 0);
    ctx.closePath(); ctx.fill(); ctx.restore();
    return;
  }
  ctx.fillStyle = GREEN; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#f4f4f0'; ctx.lineWidth = Math.max(3, h * 0.025); const m = h * 0.045; ctx.strokeRect(m, m, w - 2 * m, h - 2 * m);
  ctx.fillStyle = '#f4f4f0';
  if (kind === 'name') {
    const name = shortName(a), words = name.split(' ');
    if (words.length > 2 && name.length > 15) {
      // Balance the lengths of the two lines, keeping the street suffix with its direction.
      let split = 1;
      for (let i = 2; i <= words.length - 2; i++) {
        if (Math.abs(words.slice(0, i).join(' ').length - name.length / 2) < Math.abs(words.slice(0, split).join(' ').length - name.length / 2)) split = i;
      }
      shrinkText(ctx, words.slice(0, split).join(' '), w / 2, h * 0.34, w * 0.84, h * 0.27, '600');
      shrinkText(ctx, words.slice(split).join(' '), w / 2, h * 0.68, w * 0.84, h * 0.27, '600');
    } else shrinkText(ctx, name, w / 2, h * 0.52, w * 0.84, h * 0.46, '600');
    return;
  }
  if (kind === 'gore') { shrinkText(ctx, 'EXIT', w / 2, h * (b ? 0.26 : 0.36), w * 0.8, h * (b ? 0.26 : 0.36)); if (b) { shrinkText(ctx, b, w * 0.4, h * 0.67, w * 0.52, h * 0.34); arrow(ctx, w * 0.8, h * 0.66, h * 0.15, (+a > 0 ? 1 : -1) * Math.PI / 4); return; } arrow(ctx, w / 2, h * 0.72, h * 0.17, (+a > 0 ? 1 : -1) * Math.PI / 4); return; }
  if (kind === 'guide') { // an exit of the map: its number on a tab, its routes, its streets, the arrow
    const [n, ...rest] = a.split('|'), L = rest.filter(Boolean).map(shortName), top = n ? 0.3 : 0.1, step = 0.66 / Math.max(2, L.length + 0.1);
    if (n) { ctx.beginPath(); ctx.moveTo(m, h * 0.25); ctx.lineTo(w - m, h * 0.25); ctx.stroke(); shrinkText(ctx, `EXIT ${n}`, +b > 0 ? w * 0.72 : w * 0.28, h * 0.155, w * 0.42, h * 0.15); }
    L.forEach((l, i) => shrinkText(ctx, l, w * 0.44, h * (top + step * (i + 0.5)), w * 0.74, h * Math.min(0.2, step * 0.7), '600'));
    arrow(ctx, w * 0.9, h * 0.72, h * 0.13, (+b > 0 ? 1 : -1) * Math.PI / 4);
    return;
  }
  if (kind === 'exit') {
    const name = shortName(a) || 'Exit', words = name.split(' ');
    const lines = words.length > 2 && name.length > 14 ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')] : [name];
    lines.forEach((l, i) => shrinkText(ctx, l, w / 2, h * (lines.length > 1 ? 0.25 + i * 0.22 : 0.33), w * 0.86, h * 0.2, '600'));
    shrinkText(ctx, 'EXIT', w * 0.36, h * 0.77, w * 0.5, h * 0.2);
    arrow(ctx, w * 0.74, h * 0.76, h * 0.13, (+b > 0 ? 1 : -1) * Math.PI / 4);
    return;
  }
  shrinkText(ctx, shortName(a), w / 2, h * 0.36, w * 0.86, h * 0.22, '600'); // thru: the freeway's name and direction
  shrinkText(ctx, b, w / 2, h * 0.68, w * 0.7, h * 0.17);
  arrow(ctx, w * 0.12, h * 0.68, h * 0.1, 0); arrow(ctx, w * 0.88, h * 0.68, h * 0.1, 0);
}

/** One canvas for every face: shelves of cells sized to each face's aspect. -> { texture, uv: Map(key -> [u0, v0, u1, v1]) } */
function buildAtlas(faces, pieces, maxSize) {
  const shelves = (W) => {
    const cells = []; let x = 0, y = 0, row = 0;
    for (const [k, p] of faces) {
      const f = pieces[p].face; f.computeBoundingBox();
      const bb = f.boundingBox, asp = (bb.max.x - bb.min.x) / (bb.max.y - bb.min.y), h = p.startsWith('billboard') ? 400 : p.startsWith('gantry') ? 200 : p === 'marker-mile' ? 96 : 150, w = Math.round(h * asp);
      if (x + w > W) { x = 0; y += row + 4; row = 0; }
      cells.push([k, x, y, w, h]); x += w + 4; row = Math.max(row, h);
    }
    return { W, H: THREE.MathUtils.ceilPowerOfTwo(Math.max(64, y + row)), cells };
  };
  // (a metro's signs, hundreds of them, on a wider sheet: one 32 times as tall as wide shrank to nothing at maxSize)
  let sheet = shelves(1024);
  for (let W = 2048; W <= 4096 && sheet.H > Math.min(maxSize, 8192); W *= 2) sheet = shelves(W);
  const { W, H, cells } = sheet;
  // Keep the shelf layout and normalized UVs at every resolution.
  const scale = Math.min(1, maxSize / Math.max(W, H));
  const canvas = newCanvas(W * scale, H * scale);
  const ctx = canvas.getContext('2d'), uv = new Map();
  ctx.scale(scale, scale);
  for (const [k, cx, cy, w, h] of cells) { ctx.save(); ctx.translate(cx, cy); drawFace(ctx, k, w, h); ctx.restore(); uv.set(k, [cx / W, cy / H, (cx + w) / W, (cy + h) / H]); }
  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = false; texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
  return { texture: markCompressible(texture, 'rgb'), uv }; // opaque sign faces
}
/** A sign face plate with its uv (0..1 over the face) moved into the atlas cell r, top of the face at the cell's top. */
function faceGeometry(f, r) {
  const g = f.clone(), uv = g.attributes.uv, p = g.attributes.position;
  let top = 0; for (let i = 1; i < p.count; i++) if (p.getY(i) > p.getY(top)) top = i;
  const flipV = uv.getY(top) > 0.5;
  let right = 0; for (let i = 1; i < p.count; i++) if (p.getX(i) > p.getX(right)) right = i;
  const flipU = uv.getX(right) < 0.5;
  for (let i = 0; i < uv.count; i++) {
    const u = flipU ? 1 - uv.getX(i) : uv.getX(i), v = flipV ? 1 - uv.getY(i) : uv.getY(i);
    uv.setXY(i, r[0] + (r[2] - r[0]) * clamp(u, 0, 1), r[1] + (r[3] - r[1]) * clamp(v, 0, 1));
  }
  return g;
}

// ------------------------------------------------------------------ the engine side
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

export class Roadside {
  /**
   * @param {{ kit: any, net: import('./RoadNetwork.js').RoadNetwork, raster?: any, raised?: any[] | null, near?: boolean, thin?: boolean, walls?: any, exits?: boolean, reach?: number, dressed?: boolean, beds?: import('./FreewayBeds.js').FreewayBeds | null, exitSigns?: Map<string, any> | null, buildings?: any[] | null, maxSignSize?: number }} o
   *   buildings: the map's (noise walls stand before homes: Corridor.js); kit: loadRoadsideKit's; raised: MapWorld's raised building parts (no gantry under one); near: false never draws the near level (phones); thin: no delineators, 70 % distances; walls: WallKit.js Walls (no rail at their barriers); exits: false leaves out Exits.js (island rails, curve rails, chevrons, edge delineators); reach: level and draw distances x this (the exits' pieces too); dressed: the dressed signs (planRoadside dressSigns: exit direction signs at the gores, panels on the street bridges, street names on the decks)
   */
  constructor({ kit, net, raster = null, raised = null, near = true, thin = false, walls = null, exits = true, reach = 1, dressed = false, beds = null, exitSigns = null, buildings = null, maxSignSize = Infinity }) {
    this.maxSignSize = maxSignSize; this.buildings = beds && !thin ? buildings : null;
    this.kit = kit; this.net = net; this.raster = raster; this.raised = raised; this.near = near; this.thin = thin; this.walls = walls; this.exits = exits; this.reach = reach; this.dressed = dressed; this.beds = beds; this.exitSigns = exitSigns;
    /** The freeway roads (MapWorld gives Props `skipLamps` from it: the kit lights them; let go of at its first update). */
    this.freeway = beds ? beds.freeway : freewayRoads(net);
    this.lampless = new Set([...this.freeway].map((R) => R.st));
    this.spots = []; this.counts = {}; this.group = new THREE.Group(); this.group.name = 'roadside';
    this._clock = new LevelClock();
  }

  /**
   * Place the kit: meshes into this.group (returned), boxes into colliders, lamp heads into lampHeads.
   * trees: the trees placed (Props' placements, or its grid of their trunks), which the noise walls, signs and
   * billboards keep off.
   * @param {{ colliders: { add: Function }, lampHeads: number[][], trees?: any }} o
   */
  build({ colliders, lampHeads, trees = null }) {
    const K = this.beds ? { ...this.kit.pieces, ...furniture() } : this.kit.pieces, meta = Object.fromEntries(Object.entries(K).map(([k, v]) => [k, v.meta]));
    const plan = this.plan = planRoadside(this.net, { meta, raster: this.raster, raised: this.raised, freeway: this.freeway, thin: this.thin, walls: this.walls, exits: this.exits, dressed: this.dressed, beds: this.beds, exitSigns: this.exitSigns, homes: this.buildings && homeGrid(this.buildings), trees });
    this.buildings = null;
    for (const b of plan.boxes) colliders.add(...b);
    for (const h of plan.lamps) lampHeads.push(h);
    this.spots = plan.spots;
    const barrel = K['impact-barrel'].geo[1];
    this.looseTypes = { impactBarrel: { mass: 160, half: [0.47, 0.47, 0.47], e: 0.2, geometry: this.dressed ? bandedBarrel : () => barrelGeometry(barrel) } };
    const items = plan.items, n = items.length;
    this.counts = { ...plan.counts, instances: n };
    if (!n) return this.group;
    // ---- the pieces: two BatchedMeshes with every level of every piece used, the same ids in both; a piece is
    // drawn by the shadow-casting one within its class's shadow range, by the other beyond it (shadow passes
    // draw only the near pieces)
    const used = [...new Set(items.map((it) => it.p))];
    const lv = new Map(); let V = 0, I = 0;
    for (const p of used) for (const g of K[p].geo) if (g) { V += g.attributes.position.count; I += g.index.count; }
    const mat = patchMaterial(this.kit.material);
    const [bm, shade] = [false, true].map((cast) => {
      const m = new CulledBatchedMesh(n, V, I, mat);
      m.frustumCulled = false;
      m.castShadow = cast; m.receiveShadow = true; m.name = cast ? 'roadside-kit-near' : 'roadside-kit';
      this.group.add(m);
      return m;
    });
    for (const p of used) lv.set(p, K[p].geo.map((g, k) => (g && (k > 0 || this.near) ? (shade.addGeometry(g), bm.addGeometry(g)) : -1)));
    // one store for both meshes (the same pieces at the same places): vertices, matrices, culling spheres and, below, colours
    shade.geometry.dispose(); shade.geometry = bm.geometry;
    shade._matricesTexture.dispose(); shade._matricesTexture = bm._matricesTexture;
    shade._sph = bm._sph; shade._stale = bm._stale;
    const far = (p) => RS.lod.far[CLASS(p)] * (this.thin ? 0.7 : 1) * this.reach;
    this.ids = new Int32Array(n); this.state = new Int8Array(n).fill(-2);
    this.pos = new Float32Array(n * 3); this.r2 = new Float32Array(n); this.s2 = new Float32Array(n); this.gid = [];
    items.forEach((it, i) => {
      _q.setFromEuler(_e.set(it.pitch, it.yaw, 0, 'YXZ'));
      _m.compose(_p.set(it.x, it.y, it.z), _q, _s.set(it.k || 1, it.k || 1, it.sz * (it.k || 1)));
      const g = lv.get(it.p), id = bm.addInstance(g[1] >= 0 ? g[1] : g[0]);
      shade.addInstance(g[1] >= 0 ? g[1] : g[0]);
      bm.setMatrixAt(id, _m); bm.setVisibleAt(id, false); shade.setVisibleAt(id, false);
      this.ids[i] = id; this.pos.set([it.x, it.y, it.z], i * 3); this.r2[i] = far(it.p) ** 2; this.s2[i] = RS.lod.shadow[CLASS(it.p)] ** 2; this.gid.push(g);
      it.m = _m.clone();
    });
    // under a street's deck over a cutting the pieces keep the light the deck leaves them (WallKit.js shadeAt), as the
    // walls and the floor there do: the median barrier passing under it darkens with them
    if ((this.walls && this.walls.shadeAt) || this.beds) {
      const c = new THREE.Color(), lit = this.walls && this.walls.shadeAt ? (it) => this.walls.shadeAt(it.x, it.z) : () => 1;
      items.forEach((it, i) => { const t = lit(it), k = it.tint; if (t < 0.995 || k) bm.setColorAt(this.ids[i], k ? c.setRGB(k[0] * t, k[1] * t, k[2] * t) : c.setScalar(t)); }); // (tint: a piece painted over the sheet's white)
      shade._colorsTexture = bm._colorsTexture; // one set of colours, as the matrices
    }
    this.mesh = bm; this.shade = shade; this.material = mat;
    // ---- sign faces: a second BatchedMesh on the atlas
    const signed = [], signOf = [];
    items.forEach((it, i) => { if (it.face) { signed.push(it); signOf.push(i); } });
    if (signed.length) {
      const atlas = buildAtlas(plan.faces, K, this.maxSignSize), geo = new Map();
      let V2 = 0, I2 = 0;
      for (const [k, p] of plan.faces) { const g = faceGeometry(K[p].face, atlas.uv.get(k)); geo.set(k, g); V2 += g.attributes.position.count; I2 += g.index.count; }
      const smat = new THREE.MeshStandardMaterial({ name: 'roadside-signs', map: atlas.texture, emissiveMap: atlas.texture, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.45, metalness: 0 });
      const sm = new CulledBatchedMesh(signed.length, V2, I2, smat), gid = new Map();
      for (const [k, g] of geo) gid.set(k, sm.addGeometry(g));
      this.signIds = new Int32Array(signed.length); this.signOf = new Int32Array(signed.length);
      signed.forEach((it, j) => { const id = sm.addInstance(gid.get(it.face)); sm.setMatrixAt(id, it.m); sm.setVisibleAt(id, false); this.signIds[j] = id; this.signOf[j] = signOf[j]; });
      sm.frustumCulled = false; sm.castShadow = false; sm.receiveShadow = true; sm.name = 'roadside-signs';
      this.signs = sm; this.signMat = smat; this.atlas = atlas;
      this.group.add(sm);
    }
    for (const it of items) delete it.m;
    return this.group;
  }

  /** MapWorld.trimMemory: the pieces stand where they are: their matrices and colours leave the heap at their upload (CulledBatch.js settle). */
  trim() {
    if (!this.mesh) return;
    const at = new Int32Array(this.ids.length);
    this.ids.forEach((id, i) => { at[id] = i; });
    this.mesh.settle((id) => this.gid[at[id]], this.shade);
    if (this.signs) this.signs.settle();
  }

  /** Per frame: the level of each piece (every 0.25 s or 4 m of camera travel) and the night glow. */
  update(dt, cam, darkness = 0) {
    if (!this.mesh) return;
    const u = this.material.userData.u;
    u.uLamp.value = darkness > 0.05 ? darkness * 8 : 0;
    u.uRefl.value = 0.04 + darkness * 0.9;
    if (this.signMat) this.signMat.emissiveIntensity = darkness * 0.35;
    if (!this._clock.due(dt, cam)) return;
    // state: -1 hidden, else level * 2 + 1 in the shadow-casting mesh, level * 2 in the other
    const { ids, state, pos, r2, s2, gid, mesh, shade } = this, n1 = (RS.lod.near * this.reach) ** 2, n2 = (RS.lod.mid * this.reach) ** 2;
    for (let i = 0; i < ids.length; i++) {
      const d2 = (pos[i * 3] - cam.x) ** 2 + (pos[i * 3 + 1] - cam.y) ** 2 + (pos[i * 3 + 2] - cam.z) ** 2, g = gid[i];
      let s = d2 >= r2[i] ? -1 : d2 < n1 && g[0] >= 0 ? 0 : d2 < n2 || g[2] < 0 ? 1 : 2;
      if (s === 1 && g[1] < 0) s = 0;
      const c = s < 0 ? -1 : s * 2 + (d2 < s2[i] ? 1 : 0), o = state[i];
      if (c === o) continue;
      if (o >= 0) (o & 1 ? shade : mesh).setVisibleAt(ids[i], false);
      if (c >= 0) { mesh.setGeometryIdAt(ids[i], g[s]); shade.setGeometryIdAt(ids[i], g[s]); (c & 1 ? shade : mesh).setVisibleAt(ids[i], true); } // (both: they share the spheres)
      state[i] = c;
    }
    if (this.signs) { const S = this.signIds, O = this.signOf; for (let j = 0; j < S.length; j++) this.signs.setVisibleAt(S[j], state[O[j]] >= 0); }
  }
}

/** A moulded module for the dressed gore. A dark foot, stiffening ribs, reflective bands and a
 * recessed lid. Part of the one moving instance, centred on the same 940 mm collision box. */
function bandedBarrel() {
  const gold = [1, 0.59, 0.014], amber = [0.85, 0.364, 0.015], dark = [0.032, 0.034, 0.038];
  const white = [0.94, 0.94, 0.848], rubber = [0.064, 0.065, 0.068];
  const rows = [
    [0, 0], [0.397, 0, rubber], [0.44, 0.031, dark], [0.44, 0.096, dark], [0.419, 0.118, amber],
    [0.424, 0.244, gold], [0.449, 0.265, amber], [0.449, 0.296, gold], [0.427, 0.307, gold],
    [0.428, 0.398, gold], [0.431, 0.461, white], [0.439, 0.625, dark], [0.443, 0.693, white],
    [0.451, 0.816, gold], [0.47, 0.836, amber], [0.47, 0.884, gold], [0.466, 0.899, rubber],
    [0.466, 0.932, dark], [0.43, 0.94, rubber], [0.388, 0.94, dark], [0.372, 0.914, rubber], [0, 0.914, dark],
  ];
  const g = new THREE.LatheGeometry(rows.map(([r, y]) => new THREE.Vector2(r, y - 0.47)), 16).toNonIndexed();
  const colors = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < colors.length / 3; i++) colors.set(rows[1 + (Math.floor(i / 6) % (rows.length - 1))][2], 3 * i);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.deleteAttribute('uv');
  return g;
}

/** The impact barrel for LooseProps: the kit's mid level, vertex-coloured (yellow body, black lid), centred on its box. */
function barrelGeometry(src) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', src.attributes.position.clone()); g.setAttribute('normal', src.attributes.normal.clone()); g.setIndex(src.index.clone());
  const p = g.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); c.set(y > 0.86 ? [0.06, 0.06, 0.06] : y > 0.55 && y < 0.66 ? [0.85, 0.85, 0.82] : [0.95, 0.66, 0.04], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g.translate(0, -0.47, 0);
}
