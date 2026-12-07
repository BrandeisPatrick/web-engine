// WallKit: the retaining-wall kit (samples/public/roadside/wall-kit.glb, made by tools/blender/roadside/wall_kit.py)
// placed by rule along a cutting's walls (Cutting.js wallRuns; MapWorld `walls`, with `roads.cut`).
//
//   const kit = await loadWallKit(import.meta.env.BASE_URL + 'roadside/');   // the .glb and its textures beside it
//   new MapWorld({ ..., roads: { cut: true }, walls: { kit, near: desktop } }); // world.walls after load
//
// The rules (planWall): the face as a strip on the face tile, cut at every panel (about 6 m) and pour lift (3 m) so
// each pour takes its own tone, cropped to the wall's height as it changes along a ramp; pilasters at the panel joints
// stacked to the height (none under 1 m); coping along the top; the foot barrier where a carriageway runs beside the
// wall (Roadside drops its guardrail there: barrierAt); on top the parapet with its rail where a street or sidewalk runs
// within 10 m of the edge, the chain-link fence elsewhere, nothing across a street's deck; weep drains with rust,
// streaks under the coping's joints, the grime band on the barrier, patches, vines over the top here and there, a
// light every 35 m or so where the wall stands 5 m or more. Every choice is seeded from its position.
// The other concrete over the cutting (Cutting.js net.cutConcrete: decks' faces and undersides, piers, the slabs of
// street decks at ground height; wallSite adds the undersides of raised buildings) takes the face tile's plain band.
// Colliders: the walls' are Cutting.js's (behind the face, which stands on the outline); the foot barrier's here (boxes).
//
// Drawing: two BatchedMeshes (draw calls). The opaque one (the face tile and the trim sheet in one material, chosen per
// vertex: aKit 0 trim, 1 face, 2 plain band, 3 lamp lens, 4 an underside: plain grey, flat) casts shadows, from the face and the near level only; the cards one (stains, grime, patches, vines
// and the fence's chain link: aKit 0 blended mark, 1 alpha-tested vine, 2 chain link) is blended after the wall with a
// polygon offset and casts none. The walls are cut into SECTION m sections, each drawn as one instance with the face
// strip: within NEAR every piece at its near level; from NEAR the far levels: the barrier, one quad per pilaster
// stack and the grime band at every distance, the rest of the far levels to MID (past it they would be thinner than a
// pixel and a half at 3440x1440). near: false (phones) never builds the near level: the far levels everywhere. The near
// level is kept as a plan (piece, matrix) per section and built only for the SLOTS sections nearest the camera.
//
// Kit frame (each node's userData says what a piece is and how it is placed): metres, Y up, the wall runs along -Z
// from z = 0, its face is the plane x = 0 looking +X toward the road. Sides of the pilaster, cap, drain and light
// carry normals turned toward the road on purpose (the sun shadow's bias): they are transformed, never recomputed.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RBIT } from './RoadNetwork.js';
import { deckAt, isFreeway, lineBoxes } from './Cutting.js';

const PANEL = 6, LIFT = 3, POUR = 0.813;  // the face tile (m); POUR: the foot barrier's top, the tile's v = 0
const SECTION = 30, NEAR = 60, MID = 200; // section length, near level within, far levels of the small pieces within (m)
const SLOTS = 24, NOSHADOW = 8; // aKit + NOSHADOW: a far level's vertex, left out of the shadow map // sections at their near level at once (each built when the camera comes near, into a reserved slot)
const hash = (x, z, k = 0) => { const h = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return h - Math.floor(h); };

/**
 * Fetch the kit: every piece's near and far level ({ geo, mat } per material) and its extras (meta).
 * @param {string} base  folder URL with a trailing slash
 */
export async function loadWallKit(base) {
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${base}wall-kit.glb`);
  const pieces = {}, mats = {};
  for (const node of gltf.scene.children) {
    const [name, far] = node.userData.name.split('.'), level = [];
    node.traverse((m) => { if (m.isMesh) { level.push({ geo: m.geometry, mat: m.material.name }); mats[m.material.name] = m.material; } });
    (pieces[name] ||= { meta: node.userData })[far ? 'far' : 'near'] = level;
  }
  for (const m of Object.values(mats)) for (const k of ['map', 'normalMap', 'aoMap']) if (m[k]) m[k].anisotropy = 8; // seen along the wall
  return { pieces, mats };
}

// ------------------------------------------------------------------ geometry buffers
const SLOT = { WallTrim: [0, 0], WallFace: [0, 1], Lamp: [0, 3], Stain: [1, 0], Vines: [1, 1], ChainLink: [1, 2] }; // [mesh, aKit]
class Buf {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; this.kit = []; this.idx = []; }
  v(x, y, z, nx, ny, nz, u, w, t, k) { this.pos.push(x, y, z); this.nor.push(nx, ny, nz); this.uv.push(u, w); this.col.push(t[0], t[1], t[2]); this.kit.push(k); return this.pos.length / 3 - 1; }
  /** A kit geometry through matrix m (normals by its normal matrix), u moved by du. */
  geo(g, m, nm, k, du = 0) {
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, o = this.pos.length / 3, p = new THREE.Vector3(), n = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) {
      p.fromBufferAttribute(P, i).applyMatrix4(m); n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
      this.v(p.x, p.y, p.z, n.x, n.y, n.z, U.getX(i) + du, U.getY(i), WHITE, k);
    }
    const I = g.index; for (let i = 0; i < I.count; i++) this.idx.push(o + I.getX(i));
  }
  quad(a, b, c, d) { this.idx.push(a, b, c, a, c, d); }
  build() { return join([this]); }
}
const WHITE = [1, 1, 1];
/** Buffers (Buf or the same fields typed) one after another as one geometry, or null when they hold no triangle. */
function join(B) {
  const nv = B.reduce((n, b) => n + b.pos.length / 3, 0), ni = B.reduce((n, b) => n + b.idx.length, 0);
  if (!ni) return null;
  const g = new THREE.BufferGeometry(), idx = new Uint32Array(ni);
  for (const [name, k, n] of [['position', 'pos', 3], ['normal', 'nor', 3], ['uv', 'uv', 2], ['color', 'col', 3], ['aKit', 'kit', 1]]) {
    const a = new Float32Array(nv * n); let o = 0;
    for (const b of B) { a.set(b[k], o); o += b[k].length; }
    g.setAttribute(name, new THREE.BufferAttribute(a, n));
  }
  let o = 0, v = 0;
  for (const b of B) { for (let i = 0; i < b.idx.length; i++) idx[o++] = b.idx[i] + v; v += b.pos.length / 3; }
  return g.setIndex(new THREE.BufferAttribute(idx, 1));
}
const EMPTY = () => { const b = new Buf(); b.v(0, 0, 0, 0, 1, 0, 0, 0, WHITE, 0); b.idx.push(0, 0, 0); return b.build(); }; // a slot's placeholder

// ------------------------------------------------------------------ the rules
/**
 * A wall run as straight legs for the kit (the outline is straight already: Cutting.js), walked so the kit's frame
 * (X the normal, Y up, Z back along the run) is a rotation. run: [[x, z, foot, top, nx, nz]] (Cutting.js wallRuns,
 * one normal per outline edge). -> [{ pts: [[x, z, foot, top]] (<= 8 m apart), n: [nx, nz] }]
 */
export function wallLegs(run) {
  let P = run.map((p) => p.slice(0, 4)), N = run.slice(0, -1).map((p) => [p[4], p[5]]); // N: a normal per step
  if ((P[1][0] - P[0][0]) * N[0][1] - (P[1][1] - P[0][1]) * N[0][0] < 0) { P.reverse(); N.reverse(); }
  const legs = [];
  for (let i = 0; i < N.length; i++) {
    const l = legs[legs.length - 1];
    if (l && N[i][0] === l.n[0] && N[i][1] === l.n[1]) l.pts.push(P[i + 1]); else legs.push({ pts: [P[i], P[i + 1]], n: N[i] });
  }
  return legs;
}

/**
 * One wall's legs (wallLegs) -> pieces and face quads into the section buffers. at: the site's answers at a point of
 * the wall (barrier: a carriageway runs beside its foot; street: a street or sidewalk within 10 m behind its top; deck:
 * a street's deck over it; mouth: it stands on a lowered way's own paving). put(piece, s, matrix, du) places one piece (s: metres along the run, for the section);
 * face(s, ends, n, pour, tone, warm) a face quad.
 */
function planWall(legs, at, put, face) {
  const up = new THREE.Vector3(0, 1, 0), m = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
  let s0 = 0, lastJoint = -Infinity, fenceEnd = null;
  const endFence = () => { if (fenceEnd) { put('wall-fence-post', fenceEnd.s, fenceEnd.m); fenceEnd = null; } };
  for (const leg of legs) {
    const P = leg.pts, A = P[0], B = P[P.length - 1], L = Math.hypot(B[0] - A[0], B[1] - A[1]);
    if (L < 1e-3) continue;
    const dx = (B[0] - A[0]) / L, dz = (B[1] - A[1]) / L, [nx, nz] = leg.n, arc = [0];
    for (let i = 1; i < P.length; i++) arc.push(arc[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    const h = (s, j) => { let i = 0; while (i < P.length - 2 && arc[i + 1] < s) i++; const t = Math.min(1, Math.max(0, (s - arc[i]) / (arc[i + 1] - arc[i] || 1))); return P[i][j] + (P[i + 1][j] - P[i][j]) * t; };
    const pt = (s) => [A[0] + dx * s, A[1] + dz * s];
    /** kit frame at s, y; along: [metres, rise] the piece's -Z spans (sheared, so verticals stay vertical); tall: Y scale; out: off the face */
    const frame = (s, y, along = null, tall = 1, out = 0) => {
      const [x, z] = pt(s), Lk = along ? along[2] : 1;
      X.set(nx, 0, nz); Y.copy(up).multiplyScalar(tall);
      if (along) Z.set(-dx * along[0] / Lk, -along[1] / Lk, -dz * along[0] / Lk); else Z.set(-dx, 0, -dz);
      return m.makeBasis(X, Y, Z).setPosition(x + nx * out, y, z + nz * out).clone();
    };
    // a pilaster at a joint, stacked from the barrier (or the foot) to under the cap, at least 3 m from the last
    const joint = (a) => {
      const S = s0 + a, f = h(a, 2), t = h(a, 3);
      if (t - f < 1 || S - lastJoint < 3) return;
      lastJoint = S;
      const [x, z] = pt(a), y0 = f + (at.barrier(x, z, nx, nz, f) ? POUR : 0), shift = Math.floor(hash(x, z, 70) * 6);
      for (let k = 0, y = y0; y < t - 0.45; k++, y += 1) put('wall-pilaster', S, frame(a, y, null, Math.min(1, t - 0.25 - y)), ((k + shift) % 6) / 6);
      put('wall-pilaster-far', S, frame(a, y0, null, t - 0.25 - y0));
      if (!at.deck(x, z)) put('wall-pilaster-cap', S, frame(a, t));
    };
    const n = Math.max(1, Math.round(L / PANEL)), len = L / n;
    for (let j = 0; j < n; j++) {
      const a0 = j * len, a1 = a0 + len, am = (a0 + a1) / 2, [mx, mz] = pt(am), S = s0 + am;
      const f0 = h(a0, 2), f1 = h(a1, 2), t0 = h(a0, 3), t1 = h(a1, 3), hm = h(am, 3) - h(am, 2), r = (k) => hash(mx, mz, k);
      const span = (y0, y1, Lk) => [len, y1 - y0, Lk];
      const deck = at.deck(mx, mz), foot = hm >= 1 && at.barrier(mx, mz, nx, nz, (f0 + f1) / 2), pour = foot ? POUR : 0;
      const street = hm > 1 && !deck && at.street(mx, mz, nx, nz);
      joint(a0);
      if (j === n - 1) joint(a1);
      // the face: columns at the module's ends and the run's points inside it, rows at the pour lifts
      const cols = [a0, ...arc.filter((s) => s > a0 + 0.01 && s < a1 - 0.01), a1], flip = r(1) < 0.5;
      const rowsAt = (s) => { const f = h(s, 2), t = h(s, 3), T6 = Math.max(f, t - 0.6), c = (y) => Math.min(Math.max(y, f), T6); return [f, c(f + pour + 1.2), c(f + pour + LIFT), c(f + pour + 2 * LIFT), T6, t]; };
      const R0 = rowsAt(a0);
      for (let k = 0; k < 5; k++) {
        const lift = Math.max(0, Math.floor(((R0[k] + R0[k + 1]) / 2 - f0 - pour) / LIFT)), tone = 0.84 + 0.26 * r(10 + lift), warm = 0.05 * (r(20 + lift) - 0.5);
        for (let c = 0; c + 1 < cols.length; c++) {
          const Ra = c ? rowsAt(cols[c]) : R0, Rb = rowsAt(cols[c + 1]);
          if (Ra[k + 1] - Ra[k] < 0.01 && Rb[k + 1] - Rb[k] < 0.01) continue;
          face(S, [[cols[c], Ra], [cols[c + 1], Rb]].map(([s, R]) => [pt(s), R[k], R[k + 1], h(s, 2), h(s, 3), flip ? 1 - (s - a0) / PANEL : (s - a0) / PANEL]), [nx, nz], pour, tone, warm);
        }
      }
      // the foot: barrier and the grime band on it
      if (foot) { put('wall-barrier', S, frame(a0, f0, span(f0, f1, 6))); put('wall-grime', S, frame(a0, f0 + POUR, span(f0, f1, 6))); }
      // a ramp's mouth: where the outline closes across a lowered way's own paving the wall is the last few cm of the
      // ramp coming up to the ground, so only its face is drawn (a coping there lay across the road like a kerb)
      if (hm < 0.03 || (hm < 1 && [0.25, 0.5, 0.75].some((u) => at.mouth(...pt(a0 + len * u), h(a0 + len * u, 2))))) { endFence(); continue; }
      // the top: coping, then a parapet (a street or sidewalk behind) or the fence; nothing under a street's deck
      if (deck) { endFence(); } else {
        put('wall-coping', S, frame(a0, t0, span(t0, t1, 6)));
        if (hm > 1) {
          const k = Math.max(1, Math.round(len / 3));
          for (let i = 0; i < k; i++) {
            const b0 = a0 + (len * i) / k, b1 = b0 + len / k, y0 = h(b0, 3), y1 = h(b1, 3), fm = frame(b0, y0, [len / k, y1 - y0, 3]);
            if (street) { endFence(); put('wall-parapet', S, fm, (Math.round(b0 / 3) % 2) * 0.5); } else { put('wall-fence', S, fm); fenceEnd = { s: S, m: frame(b1, y1) }; }
          }
        } else endFence();
        // water leaves the top at the coping's joints: a short streak under one in three, a long stain now and then
        for (let i = 1; i < 4; i++) {
          const s = a0 + (len * i) / 4, q = r(30 + i), t = h(s, 3), hh = t - h(s, 2);
          if (hh > 4.5 && q < 0.06) put('wall-stain', S, frame(s, t - 0.02)); else if (hh > 1.8 && q < 0.36) put('wall-streak', S, frame(s, t - 0.02));
        }
        // vines over the top from the verge, in clumps (over a parapet they hang from its top, 0.80 up and 0.13 back)
        if (hm > 2.2 && r(40) < 0.2) for (let i = 0, c = 1 + (r(41) < 0.4); i < c; i++) {
          const s = a0 + len * (0.25 + 0.5 * r(42 + i)), v = 'abc'.split('').filter((q) => hm - 1 > { a: 3, b: 2.25, c: 1.5 }[q]);
          if (v.length) put(`wall-vine-${v[Math.floor(r(44 + i) * v.length)]}`, S, street ? frame(s, h(s, 3) + 0.8, null, 1, -0.13) : frame(s, h(s, 3)));
        }
      }
      // a patch on one panel in three: a repair anywhere, paint within reach of the ground, a damp bloom low down
      if (r(50) < 1 / 3) {
        const kind = 'abc'[Math.floor(r(51) * 3)], s = a0 + len * (0.3 + 0.4 * r(52)), y = h(s, 2) + pour + { a: 2.6 + 1.2 * r(53), b: 1.4, c: 0.9 }[kind];
        if (y + 0.9 < h(s, 3)) put(`wall-patch-${kind}`, S, frame(s, y));
      }
      // a light about every 35 m (5 m of wall or more), else a weep drain about every 12 m: each with rust under it, clear of the joints
      const s = a0 + len * (0.3 + 0.4 * r(60)), f = h(s, 2), t = h(s, 3), yd = f + pour + 1.8;
      if (t - f >= 5 && r(62) < len / 35) { const y = Math.min(f + pour + 3.8, t - 1.2); put('wall-light', S, frame(s, y)); put('wall-rust', S, frame(s, y - 0.18)); }
      else if (t - f > 3 && r(61) < len / 12 && yd < t - 1) { put('wall-drain', S, frame(s, yd)); put('wall-rust', S, frame(s, yd - 0.23)); }
    }
    s0 += L;
  }
  endFence();
}

// ------------------------------------------------------------------ materials
/** The opaque material: the trim sheet's, with the face tile's maps beside it (aKit picks; 2 tiles the face's plain band). */
function opaqueMaterial(mats) {
  const T = mats.WallTrim, F = mats.WallFace, m = T.clone();
  m.vertexColors = true;
  const u = { uFaceMap: { value: F.map }, uFaceNor: { value: F.normalMap }, uFaceArm: { value: F.aoMap }, uLamp: { value: 0 } };
  // one set of maps per fragment, chosen by aKit (face or trim: a branch, not a mix of both); the trim's roughness,
  // metalness and occlusion are one ARM texture, fetched once
  const C = THREE.ShaderChunk, pick = (face, trim) => `(onFace ? textureGrad(uFace${face}, fUv, fGx, fGy) : textureGrad(${trim}, vMapUv, tGx, tGy))`;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aKit;\nvarying float vKit;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvKit = mod(aKit, 8.0);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uFaceMap, uFaceNor, uFaceArm;\nuniform float uLamp;\nvarying float vKit;')
      .replace('#include <map_fragment>', `bool onFace = vKit > 0.5 && vKit < 2.5;
float kPlain = step(1.5, vKit) * step(vKit, 2.5), kLamp = step(2.5, vKit) * step(vKit, 3.5), kUnder = step(3.5, vKit);
vec2 tGx = dFdx(vMapUv), tGy = dFdy(vMapUv), fUv = vec2(vMapUv.x, mix(vMapUv.y, 0.775 + 0.19 * fract(vMapUv.y), kPlain));
vec2 fGx = tGx * vec2(1.0, mix(1.0, 0.19, kPlain)), fGy = tGy * vec2(1.0, mix(1.0, 0.19, kPlain));
float fSoft = 1.0 + 0.8 * clamp(max(length(fGx), length(fGy)) * float(textureSize(uFaceMap, 0).x) - 1.0, 0.0, 1.0); // the ribs a mip softer once a pixel spans a texel: no crawl along a far wall
fGx *= fSoft; fGy *= fSoft;
vec4 fArm = mix(${pick('Arm', 'roughnessMap')}, vec4(1.0, 0.9, 0.0, 1.0), kUnder);
${C.map_fragment.replace('texture2D( map, vMapUv )', pick('Map', 'map'))}
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.92, 0.85), kLamp);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.52, 0.55), kUnder); // an underside: plain shaded concrete`)
      .replace('#include <normal_fragment_maps>', `${C.normal_fragment_maps.replace('texture2D( normalMap, vNormalMapUv )', pick('Nor', 'normalMap'))}
normal = normalize(mix(normal, nonPerturbedNormal, kUnder));`)
      .replace('#include <roughnessmap_fragment>', C.roughnessmap_fragment.replace('texture2D( roughnessMap, vRoughnessMapUv )', 'fArm'))
      .replace('#include <metalnessmap_fragment>', C.metalnessmap_fragment.replace('texture2D( metalnessMap, vMetalnessMapUv )', 'fArm'))
      .replace('#include <aomap_fragment>', C.aomap_fragment.replace('texture2D( aoMap, vAoMapUv )', 'fArm'))
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.85, 0.6) * uLamp * kLamp;');
  };
  m.customProgramCacheKey = () => 'wall-kit-opaque';
  m.userData.u = u;
  return m;
}

/** The opaque mesh's shadow: the depth material with the far levels' vertices moved out of the map (only the face and the near level cast). */
function shadowMaterial() {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aKit;')
      .replace('#include <project_vertex>', `#include <project_vertex>\nif (aKit > ${NOSHADOW - 0.5}) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);`);
  };
  m.customProgramCacheKey = () => 'wall-kit-shadow';
  return m;
}

/** The cards material: the marks' (blended, polygon offset), vines alpha-tested on it, the chain link's texture beside it. */
function cardsMaterial(mats) {
  const m = mats.Stain.clone(), u = { uChain: { value: mats.ChainLink.map } };
  Object.assign(m, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aKit;\nvarying float vKit;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvKit = mod(aKit, 8.0);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uChain;\nvarying float vKit;')
      .replace('#include <map_fragment>', `${THREE.ShaderChunk.map_fragment.replace('texture2D( map, vMapUv )', 'mix(texture2D( map, vMapUv ), texture2D( uChain, vMapUv ), step(1.5, vKit))')}
if (vKit > 0.5 && vKit < 1.5) { if (diffuseColor.a < 0.5) discard; diffuseColor.a = 1.0; }`);
  };
  m.customProgramCacheKey = () => 'wall-kit-cards';
  return m;
}

// ------------------------------------------------------------------ the engine side
const TIERS = ['base', 'far', 'mid'];
const FAR = new Set(['wall-barrier', 'wall-grime', 'wall-pilaster-far']); // far levels drawn at every distance; light: none (its lens is too small)

export class Walls {
  /**
   * @param {{ kit: any, runs: number[][][], at: { barrier: Function, street: Function, deck: Function, mouth: Function }, concrete?: any, near?: boolean }} o
   *   kit: loadWallKit's; runs: wallRuns; at: the site's answers (wallSite); concrete:
   *   Cutting.js net.cutConcrete; near: false never builds the near level (phones)
   */
  constructor({ kit, runs, at, concrete = null, near = true }) {
    const K = kit.pieces, sections = [], counts = { wallM: 0, sections: 0, pieces: {} };
    this.group = new THREE.Group(); this.group.name = 'wall-kit';
    this.barriers = new Map(); // 16 m cells -> [[ax, az, bx, bz]] foot barrier lines (barrierAt)
    this.boxes = [];           // the foot barriers' colliders [minX, minY, maxX, maxY, minZ, maxZ] (the walls' are Cutting.js's)
    let sec = null;
    const section = (S) => {
      if (!sec || S - sec.s0 >= SECTION) { sec = { s0: S, box: new THREE.Box3(), bufs: [TIERS.map(() => new Buf()), TIERS.map(() => new Buf())], plan: [], nv: [0, 0], ni: [0, 0] }; sections.push(sec); }
      return sec;
    };
    const nm = new THREE.Matrix3(), o = new THREE.Vector3();
    const put = (p, S, m, du = 0) => {
      o.setFromMatrixPosition(m); const sc = section(S);
      counts.pieces[p] = (counts.pieces[p] || 0) + 1;
      nm.getNormalMatrix(m);
      const far = p === 'wall-pilaster-far', piece = K[far ? 'wall-pilaster' : p];
      if (p === 'wall-barrier') { // its line for barrierAt, its collider (the section's lower half stands 0.25 to 0.5 m proud)
        const a = new THREE.Vector3(0, 0, -6).applyMatrix4(m), c = `${Math.floor(o.x / 16)},${Math.floor(o.z / 16)}`, e = m.elements, f = (u) => [u[0] + e[0] * 0.3, u[1] + e[2] * 0.3];
        (this.barriers.get(c) || this.barriers.set(c, []).get(c)).push([o.x, o.z, a.x, a.z]);
        lineBoxes(f([o.x, o.z]), f([a.x, a.z]), [e[0], e[2]], (x, z, t) => [o.y + (a.y - o.y) * t - 0.2, o.y + (a.y - o.y) * t + POUR], this.boxes);
      }
      sc.box.expandByPoint(o);
      if (near && !far && piece.near) {
        sc.plan.push([piece.near, Float32Array.from(m.elements), du]);
        for (const { geo, mat } of piece.near) { const k = SLOT[mat][0]; sc.nv[k] += geo.attributes.position.count; sc.ni[k] += geo.index.count; }
      }
      if ((far || p !== 'wall-pilaster') && p !== 'wall-light') for (const { geo, mat } of piece.far || []) sc.bufs[SLOT[mat][0]][FAR.has(p) ? 1 : 2].geo(geo, m, nm, SLOT[mat][1] + NOSHADOW, du);
    };
    /** a face quad: [[x, z], y0, y1, foot, top, u] at both ends */
    const face = (S, E, [nx, nz], pour, tone, warm) => {
      const sc = section(S), B = sc.bufs[0][0], id = [];
      for (const [[x, z], y0, y1, f, t, u] of E) for (const y of [y0, y1]) {
        const e = tone * (1 - 0.2 * Math.max(0, 1 - (y - f) / (pour + 1.2)) - 0.18 * Math.max(0, 1 - (t - y) / 0.6));
        id.push(B.v(x, y, z, nx, 0, nz, u, -(y - f - pour) / LIFT, [e * (1 + warm), e, e * (1 - warm)], 1));
        sc.box.expandByPoint(o.set(x, y, z));
      }
      B.quad(id[0], id[2], id[3], id[1]);
    };
    for (const run of runs) {
      for (let k = 0; k + 1 < run.length; k++) counts.wallM += Math.hypot(run[k + 1][0] - run[k][0], run[k + 1][1] - run[k][1]);
      sec = null;
      planWall(wallLegs(run), at, put, face);
    }
    // the other concrete over the cutting, in 64 m cells: the face tile's plain band
    if (concrete && concrete.idx.length) {
      const { pos: P, nor: N, col: C, idx: I } = concrete, cells = new Map();
      for (let i = 0; i < I.length; i += 3) {
        const c = `${Math.floor(P[I[i] * 3] / 64)},${Math.floor(P[I[i] * 3 + 2] / 64)}`;
        let s = cells.get(c);
        if (!s) { s = { box: new THREE.Box3(), bufs: [TIERS.map(() => new Buf()), TIERS.map(() => new Buf())], map: new Map(), plan: [], nv: [0, 0], ni: [0, 0] }; cells.set(c, s); sections.push(s); }
        const B = s.bufs[0][0];
        for (let j = 0; j < 3; j++) {
          const v = I[i + j];
          let w = s.map.get(v);
          if (w === undefined) {
            const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], nx = N[v * 3], ny = N[v * 3 + 1], nz = N[v * 3 + 2], t = Math.min(1, 0.55 + 0.6 * C[v * 3 + 1]);
            w = B.v(x, y, z, nx, ny, nz, Math.abs(ny) < 0.5 ? (x * Math.abs(nz) + z * Math.abs(nx)) / PANEL : x / PANEL, Math.abs(ny) < 0.5 ? -y / LIFT : z / LIFT, [t, t, t], ny < -0.5 ? 4 : 2);
            s.map.set(v, w); s.box.expandByPoint(new THREE.Vector3(x, y, z));
          }
          B.idx.push(w);
        }
      }
    }
    // the two BatchedMeshes. Each section is one instance whatever its level (one draw each, in a multi-draw that ANGLE
    // on Metal issues as separate draws): within MID the face with the far levels of every piece, beyond it with the
    // far levels drawn at every distance only, near it a slot (SLOTS reserved instances) with the face and the near level
    const mats = [opaqueMaterial(kit.mats), cardsMaterial(kit.mats)];
    this.material = mats[0];
    this.slots = Array.from({ length: near ? SLOTS : 0 }, () => ({ ids: [-1, -1], geo: [-1, -1] }));
    for (const s of sections) s.base = s.bufs.map(([b]) => ({ pos: Float32Array.from(b.pos), nor: Float32Array.from(b.nor), uv: Float32Array.from(b.uv), col: Float32Array.from(b.col), kit: Float32Array.from(b.kit), idx: Uint32Array.from(b.idx) }));
    this.meshes = mats.map((mat, k) => {
      const geos = sections.map((s) => { const [b, f, m] = s.bufs[k]; return [join([b, f, m]), m.idx.length ? join([b, f]) : null]; });
      let V = 0, I = 0, n = 0, rv = 0, ri = 0;
      for (const g of geos.flat()) if (g) { V += g.attributes.position.count; I += g.index.count; n++; }
      for (const s of sections) if (s.plan.length) { rv = Math.max(rv, s.nv[k] + s.base[k].pos.length / 3); ri = Math.max(ri, s.ni[k] + s.base[k].idx.length); }
      if (rv) { V += rv * this.slots.length; I += ri * this.slots.length; n += this.slots.length; }
      if (!n) return null;
      const bm = new THREE.BatchedMesh(n, V, I, mat);
      bm.sortObjects = bm.perObjectFrustumCulled = bm.frustumCulled = false; // no per-pass culling: three re-uploads the draw list's texture every pass it culls in bm.castShadow = k === 0; bm.receiveShadow = true;
      bm.renderOrder = k; bm.name = k ? 'wall-kit-cards' : 'wall-kit';
      if (!k) bm.customDepthMaterial = shadowMaterial();
      sections.forEach((s, i) => { s.ids = s.ids || [[], []]; s.ids[k] = geos[i].map((g) => { if (!g) return -1; const id = bm.addInstance(bm.addGeometry(g)); bm.setVisibleAt(id, false); return id; }); });
      if (rv) for (const sl of this.slots) { sl.geo[k] = bm.addGeometry(EMPTY(), rv, ri); sl.ids[k] = bm.addInstance(sl.geo[k]); bm.setVisibleAt(sl.ids[k], false); }
      counts.triangles = (counts.triangles || 0) + I / 3;
      this.group.add(bm);
      return bm;
    });
    for (const s of sections) { s.box.expandByScalar(1); if (!s.plan.length) delete s.base; delete s.bufs; delete s.map; s.state = -1; s.slot = null; }
    counts.wallM = Math.round(counts.wallM); counts.sections = sections.length;
    this.sections = sections; this.near = near; this.counts = counts;
    this._cam = new THREE.Vector3(1e9, 0, 0); this._t = 0; this._fill = []; // sections waiting for their near level
  }

  /** A foot barrier's line within r of (x, z) (Roadside leaves its guardrail out there). */
  barrierAt(x, z, r) {
    for (let i = Math.floor((x - r) / 16); i <= Math.floor((x + r) / 16); i++) for (let k = Math.floor((z - r) / 16); k <= Math.floor((z + r) / 16); k++) {
      for (const [ax, az, bx, bz] of this.barriers.get(`${i},${k}`) || []) {
        const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        if (Math.hypot(ax + dx * t - x, az + dz * t - z) <= r) return true;
      }
    }
    return false;
  }

  /** A section's near level into a free slot (built from its plan), or false when none is free. */
  _toSlot(s, on) {
    const sl = on ? this.slots.pop() : s.slot;
    if (!sl) return false;
    if (on) {
      const B = [new Buf(), new Buf()], m = new THREE.Matrix4(), nm = new THREE.Matrix3();
      for (const [level, e, du] of s.plan) { m.fromArray(e); nm.getNormalMatrix(m); for (const { geo, mat } of level) B[SLOT[mat][0]].geo(geo, m, nm, SLOT[mat][1], du); }
      this.meshes.forEach((bm, k) => { if (bm && sl.ids[k] >= 0) { bm.setGeometryAt(sl.geo[k], join([s.base[k], B[k]]) || EMPTY()); bm.setVisibleAt(sl.ids[k], true); } });
      s.slot = sl;
    } else {
      this.meshes.forEach((bm, k) => { if (bm && sl.ids[k] >= 0) bm.setVisibleAt(sl.ids[k], false); });
      this.slots.push(sl); s.slot = null;
    }
    return true;
  }

  /**
   * Per frame: each section's levels (every 0.25 s or 4 m of camera travel), one section's near level filled (a section
   * coming near waits at its far level for its turn: no frame fills more than one; a camera that jumps fills them all
   * at once) and the lights' glow.
   */
  update(dt, cam, darkness = 0) {
    this.material.userData.u.uLamp.value = darkness > 0.05 ? darkness * 8 : 0;
    for (let s; (s = this._fill.shift());) if (s.want === 0 && s.state === 1) { if (this._toSlot(s, true)) this._show(s, 0); break; }
    this._t -= dt;
    const jump = this._cam.distanceToSquared(cam);
    if (this._t > 0 && jump < 16) return;
    this._t = 0.25; this._cam.copy(cam);
    // leaving the near level first, so its slots are free for the sections coming near
    for (const s of this.sections) { const d = s.box.distanceToPoint(cam); s.want = this.near && d < NEAR && s.plan.length ? 0 : d < MID ? 1 : 2; }
    for (const pass of [0, 1]) for (const s of this.sections) {
      if (s.want === s.state || (pass === 0) !== (s.state === 0)) continue;
      if (s.state === 0) this._toSlot(s, false);
      const now = s.want === 0 && jump > 2500 && this._toSlot(s, true);
      if (s.want === 0 && !now && !this._fill.includes(s)) this._fill.push(s);
      this._show(s, now ? 0 : s.want || 1);
    }
  }

  /** A section's one instance at level st: within MID its far levels all, beyond it those drawn at every distance (when it has others), near it its slot. */
  _show(s, st) {
    if (st === s.state) return;
    s.state = st;
    this.meshes.forEach((bm, k) => { if (!bm) return; const [F, D] = s.ids[k], far = D >= 0 ? D : F; if (F >= 0) bm.setVisibleAt(F, st === 1 || (st === 2 && far === F)); if (D >= 0) bm.setVisibleAt(D, st === 2); });
  }
}

/**
 * A city's walls for Walls: the runs and the site's answers from its road network. cut: the CutSurface; top(x, z):
 * the ground's height outside it. -> { runs, at, concrete }
 */
export function wallSite(net, cut, top, runs) {
  // the concrete over the cutting: Cutting.js's (decks, piers), and under each building raised over it (Buildings.js
  // sets those at street level) a plain underside 2 cm below its own, across its footprint
  const concrete = net.cutConcrete || { pos: [], nor: [], col: [], idx: [] };
  net.cutConcrete = null; // read once
  for (const b of net.buildingsIn) {
    if (!b || !(b.mh > 0) || !Array.isArray(b.p) || b.p.length < 3) continue;
    const R = b.p.filter((p, i, A) => i < A.length - 1 || p[0] !== A[0][0] || p[1] !== A[0][1]), c = R.reduce((s, p) => [s[0] + p[0] / R.length, s[1] + p[1] / R.length], [0, 0]);
    if (!(cut.inside(c[0], c[1]) && top(c[0], c[1]) - cut.floorAt(c[0], c[1]) > 1)) continue;
    let y = Infinity;
    R.forEach((a, i) => { const e = R[(i + 1) % R.length], n = Math.max(1, Math.ceil(Math.hypot(e[0] - a[0], e[1] - a[1]) / 2.5)); for (let k = 0; k < n; k++) y = Math.min(y, top(a[0] + (e[0] - a[0]) * k / n, a[1] + (e[1] - a[1]) * k / n)); });
    let F; try { F = THREE.ShapeUtils.triangulateShape(R.map((p) => new THREE.Vector2(p[0], p[1])), []); } catch { continue; }
    const o = concrete.pos.length / 3;
    for (const p of R) { concrete.pos.push(p[0], y + 0.03, p[1]); concrete.nor.push(0, -1, 0); concrete.col.push(0.42, 0.42, 0.42); }
    for (const [i, j, k] of F) { // facing down: counter-clockwise in (x, z)
      const [a, b, e] = [R[i], R[j], R[k]], ccw = (b[0] - a[0]) * (e[1] - a[1]) - (b[1] - a[1]) * (e[0] - a[0]) > 0;
      concrete.idx.push(o + i, ...(ccw ? [o + j, o + k] : [o + k, o + j]));
    }
  }
  return {
    runs, concrete,
    at: {
      // a lowered freeway's carriageway within about 3.5 m of the foot
      barrier: (x, z, nx, nz, foot) => {
        let on = false;
        net.segHash.forEachNear(x + nx * 2, z + nz * 2, 2, (sg, t, lat) => { if (!on && isFreeway(sg.road.src) && Math.abs(lat) <= sg.hw + 2 && Math.abs(sg.ha + (sg.hb - sg.ha) * t - foot) < 1.5) on = true; });
        return on;
      },
      // a street or sidewalk 1.5 to 11.5 m behind the top
      street: (x, z, nx, nz) => !!net.raster && net.raster.any(x - nx * 6.5, z - nz * 6.5, 5, RBIT.ROAD | RBIT.SIDEWALK),
      deck: (x, z) => deckAt(net, top, x, z),
      // the wall stands on a lowered freeway's own paving (a ramp's mouth)
      mouth: (x, z, foot) => {
        let on = false;
        net.segHash.forEachNear(x, z, 0, (sg, t) => { if (!on && isFreeway(sg.road.src) && Math.abs(sg.ha + (sg.hb - sg.ha) * t - foot) < 0.5) on = true; });
        return on;
      },
    },
  };
}
