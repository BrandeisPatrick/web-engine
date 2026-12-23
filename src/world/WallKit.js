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
// within 10 m of the edge, the chain-link fence elsewhere, nothing across a street's deck (under it the abutment's seat
// the girders' bearings stand on, the coping upside down, streaks under it, the pilasters stopped below it); weep
// drains with rust, streaks under the coping's joints, the grime band on the barrier, patches, vines over the top here
// and there, a light every 35 m or so where the wall stands 5 m or more. Every choice is seeded from its position.
// A street's deck over the cutting at ground height (Cutting.js net.cutDecks; planDeck): along each barrier, on the
// line of its collider and nowhere else (no junction or ramp's mouth crossed), the fascia beam (deck-fascia, a 3 m
// module under each parapet: its anchor plates under the rail posts) with a drain's outlet and a streak here and there,
// the parapet with its rail (drawn at every distance) and road spray on its inner face, the chain-link fence on it, and
// where the barrier stops the fascia's end closed (deck-fascia-end) under an end post (two pilasters under their
// caps); where another deck stands over a stretch of it or within 1.3 m (a gore's point, a ramp joining) only its
// face, in that deck's shade. Under it precast girders (deck-girder) 2.0 to 2.4 m apart from abutment to abutment, an
// end block on a bearing where one lands on the cutting's wall (deck-girder-end), stopped at the edge girder of a
// wider deck it meets (no two decks' girders cross), and the slab's underside over them, on to the abutments. The
// girders are near only (beyond, the underside at their bottoms: a row of them far off flickers).
// What is under a deck is in its shade at every hour and the engine's shadow maps do not reach it: the kit's pieces
// there carry normals straight down and their own vertex colours, the quads drawn here (the slab's underside, the
// abutment's wall from the seat to the slab, an end diaphragm, a fascia's face under another deck) are aKit 4, so
// none of it takes the sun.
// The other concrete over the cutting (Cutting.js net.cutConcrete: raised decks' faces and undersides, piers; wallSite
// adds the undersides of raised buildings) takes the face tile's plain band.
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
import { deckAt, isFreeway, lineBoxes, tiles } from './Cutting.js';
import { BRIDGE, PIER } from './standard.js';
import { releaseGeometry } from '../render/Memory.js';
import { computeBounds } from '../render/Bounds.js';
import { markMaterialMaps } from '../render/TextureCompress.js';
import { LevelClock } from '../render/LODGroup.js';
import { CulledBatchedMesh } from '../render/CulledBatch.js';

const PANEL = 6, LIFT = 3, POUR = 0.813;  // the face tile (m); POUR: the foot barrier's top, the tile's v = 0
const SECTION = 30, NEAR = 60, MID = 200, GONE = 1500, DECK_NEAR = 35; // section length, near level within (a deck's: DECK_NEAR, its girders flicker farther off), far levels of the small pieces within, drawn at all within (m)
const SLOTS = 28, NOSHADOW = 8; // aKit + NOSHADOW: a far level's vertex, left out of the shadow map // sections at their near level at once (each built when the camera comes near, into a reserved slot)
const DECK = BRIDGE.depth.other, SLAB = 0.45, EDGE = 0.4; // a street deck's depth, its slab on the girders, the fascia's line outside the paved edge (the parapet's back on the barrier collider's)
const GEND = 0.9, BEAR = 0.08; // a girder's end piece (deck-girder-end): its length out of the abutment, the bearing between it and the seat
const BAY = [0.3, 0.335, 0.34], FLOOR = [0.44, 0.5, 0.49]; // a deck's shade on the plain grey (aKit 4): the slab between the girders and the abutment behind them (the tone the girders' tops take), and what stands for the girders' bottoms far off (a fascia's face under another deck too)
const SHADE = 0.55, PEN = 1.5, FLOOR_LIFT = 0.08; // the light a deck takes from what is under it, the half width of the two box blurs that make its penumbra (m), the floor's shade above the floor
const FLIP = new THREE.Matrix4().makeRotationZ(Math.PI); // a piece upside down and turned to face the wall (the coping as the abutment's seat)
const hash = (x, z, k = 0) => { const h = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return h - Math.floor(h); };

/**
 * Fetch the kit: every piece's near and far level ({ geo, mat } per material) and its extras (meta).
 * @param {string} base  folder URL with a trailing slash
 */
/**
 * @param {string} base the folder of wall-kit.glb and its textures
 * @param {{ half?: boolean }} [o] half: the face's and the trim's colour at half size (a phone: 0.5 MB less to download)
 */
export async function loadWallKit(base, { half = false } = {}) {
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
  const gltf = await new GLTFLoader(half ? new THREE.LoadingManager().setURLModifier((u) => u.replace(/(wall-(?:face|trim)_diff)\.jpg$/, '$1-half.jpg')) : undefined)
    .setMeshoptDecoder(MeshoptDecoder).loadAsync(`${base}wall-kit.glb`);
  const pieces = {}, mats = {};
  for (const node of gltf.scene.children) {
    const [name, far] = node.userData.name.split('.'), level = [];
    node.traverse((m) => { if (m.isMesh) { level.push({ geo: m.geometry, mat: m.material.name }); mats[m.material.name] = m.material; } });
    (pieces[name] ||= { meta: node.userData })[far ? 'far' : 'near'] = level;
  }
  for (const m of Object.values(mats)) for (const k of ['map', 'normalMap', 'aoMap']) if (m[k]) m[k].anisotropy = 8; // seen along the wall
  markMaterialMaps(gltf.scene);
  return { pieces, mats };
}

// ------------------------------------------------------------------ geometry buffers
const SLOT = { WallTrim: [0, 0], WallFace: [0, 1], Lamp: [0, 3], Stain: [1, 0], Vines: [1, 1], ChainLink: [1, 2] }; // [mesh, aKit]
class Buf {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; this.kit = []; this.idx = []; }
  v(x, y, z, nx, ny, nz, u, w, t, k) { this.pos.push(x, y, z); this.nor.push(nx, ny, nz); this.uv.push(u, w); this.col.push(t[0], t[1], t[2]); this.kit.push(k); return this.pos.length / 3 - 1; }
  /** A kit geometry through matrix m (normals by its normal matrix), u moved by du, its colours times tint (a deck's shade). */
  geo(g, m, nm, k, du = 0, tint = 1) {
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color, o = this.pos.length / 3, p = new THREE.Vector3(), n = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) {
      p.fromBufferAttribute(P, i).applyMatrix4(m); n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
      this.v(p.x, p.y, p.z, n.x, n.y, n.z, U.getX(i) + du, U.getY(i), C ? [C.getX(i) * tint, C.getY(i) * tint, C.getZ(i) * tint] : tint === 1 ? WHITE : [tint, tint, tint], k); // a piece's own colours: the light left under a deck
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
// a section's face strip while it waits for its near level: its normals and colours in 16 bits (exact to 1 in 16,000), its
// indices as small as they go (Atlanta: 4,300 of them, 8 MB in place of 13)
const scaled = (T, a, by) => { const o = new T(a.length); for (let i = 0; i < a.length; i++) o[i] = Math.round(a[i] * by); return o; };
const over = (a, by) => { const o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] / by; return o; };
const lean = (b) => ({ pos: new Float32Array(b.pos), nor: scaled(Int16Array, b.nor, 32767), uv: new Float32Array(b.uv), col: scaled(Uint16Array, b.col, 16384),
  kit: new Uint8Array(b.kit), idx: b.pos.length > 3 * 65535 ? new Uint32Array(b.idx) : new Uint16Array(b.idx) });
const full = (b) => ({ ...b, nor: over(b.nor, 32767), col: over(b.col, 16384) });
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
    // (under a street's deck it stops under the seat)
    const joint = (a) => {
      const S = s0 + a, [x, z] = pt(a), dk = at.deck(x, z), f = h(a, 2), t = h(a, 3) - (dk ? DECK + BEAR : 0);
      if (t - f < 1 || S - lastJoint < 3) return;
      lastJoint = S;
      const y0 = f + (at.barrier(x, z, nx, nz, f) ? POUR : 0), shift = Math.floor(hash(x, z, 70) * 6);
      for (let k = 0, y = y0; y < t - 0.45; k++, y += 1) put('wall-pilaster', S, frame(a, y, null, Math.min(1, t - 0.25 - y)), ((k + shift) % 6) / 6);
      put('wall-pilaster-far', S, frame(a, y0, null, t - 0.25 - y0));
      if (!dk) put('wall-pilaster-cap', S, frame(a, t));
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
      const cols = [a0, ...arc.filter((s) => s > a0 + 0.01 && s < a1 - 0.01), ...(at.shadeCols ? at.shadeCols(pt, a0, a1) : []), a1].sort((p, q) => p - q), flip = r(1) < 0.5;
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
      // under a street's deck the abutment's seat the girders' bearings stand on (the coping upside down, 0.37 m proud)
      // in 1.5 m lengths, water run down from the seat here and there (never at a ramp's mouth: the wall there is
      // under 1 m)
      if (hm > DECK + 1) for (let i = 0, k = Math.max(1, Math.round(len / 1.5)); i < k; i++) {
        const b0 = a0 + (len * i) / k, b1 = b0 + len / k, [x, z] = pt((b0 + b1) / 2), y0 = h(b0, 3) - DECK - BEAR, y1 = h(b1, 3) - DECK - BEAR;
        if (!at.deck(x, z)) continue;
        put('wall-coping', S, frame(b0, y0, [len / k, y1 - y0, 6]).multiply(FLIP));
        const q = hash(x, z, 80), below = (y0 + y1) / 2 - 0.25 - h((b0 + b1) / 2, 2);
        if (below > 4.5 && q < 0.12) put('wall-stain', S, frame((b0 + b1) / 2, y0 - 0.27)); else if (below > 1.8 && q < 0.45) put('wall-streak', S, frame((b0 + b1) / 2, y0 - 0.27));
      }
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

/** A convex quad of `within` with its box (a centimetre out), which most stretches never reach; any other as it is. */
function boxed(Q) {
  let s = 0;
  for (let i = 0; i < 4; i++) {
    const a = Q[i], b = Q[(i + 1) % 4], c = Q[(i + 2) % 4], t = Math.sign((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]));
    if (!t || (s && t !== s)) return Q;
    s = t;
  }
  const xs = Q.map((p) => p[0]), zs = Q.map((p) => p[1]);
  Q.box = [Math.min(...xs) - 0.01, Math.min(...zs) - 0.01, Math.max(...xs) + 0.01, Math.max(...zs) + 0.01];
  return Q;
}
/** The stretch [t0, t1] of a -> b inside the convex polygon Q ([x, z] points, either way round), or null. */
function within(a, b, Q) {
  const B = Q.box;
  if (B && ((a[0] < B[0] && b[0] < B[0]) || (a[0] > B[2] && b[0] > B[2]) || (a[1] < B[1] && b[1] < B[1]) || (a[1] > B[3] && b[1] > B[3]))) return null;
  let t0 = 0, t1 = 1, area = 0;
  Q.forEach((p, i) => { const q = Q[(i + 1) % Q.length]; area += p[0] * q[1] - q[0] * p[1]; });
  for (let i = 0; i < Q.length; i++) {
    const p = Q[i], q = Q[(i + 1) % Q.length], ex = (q[0] - p[0]) * Math.sign(area), ez = (q[1] - p[1]) * Math.sign(area);
    const da = ex * (a[1] - p[1]) - ez * (a[0] - p[0]), db = ex * (b[1] - p[1]) - ez * (b[0] - p[0]); // < 0: outside this edge
    if (da < 0 && db < 0) return null;
    if (da < 0) t0 = Math.max(t0, da / (da - db)); else if (db < 0) t1 = Math.min(t1, da / (da - db));
  }
  return t0 <= t1 ? [t0, t1] : null;
}

const REACH = 48; // m: more than anything of a deck goes past its own corners (a girder on to an abutment: 16.5)
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], lat = (C, Lp, h, u) => [C[0] + ((Lp[0] - C[0]) * u) / h, C[1] + ((Lp[1] - C[1]) * u) / h];
/** Every deck's pieces in plan, out to its edge girders' faces: [[left, right] at its start, [right, left] at its end], its deck, its half width. */
const deckPlans = (decks) => decks.flatMap((d, j) => d.map(([L0, R0, L1, R1, , , h]) => { const C0 = mid(L0, R0), C1 = mid(L1, R1), u = h + EDGE - 0.5; return [boxed([lat(C0, L0, h, u), lat(C0, L0, h, -u), lat(C1, L1, h, -u), lat(C1, L1, h, u)]), j, h]; }));

/**
 * A street's deck over the cutting (decks[i] of Cutting.js net.cutDecks: its pieces [L0, R0, L1, R1, y0, y1, hw, rails])
 * -> along each barrier (rail), on its line and nowhere else (so nothing is drawn where Cutting.js put no barrier: a
 * junction, a ramp's mouth), the fascia beam and on it the parapet with its rail, module for module (the fascia's
 * anchor plates under the rail posts), the chain-link fence, a drain's outlet here and there with water down the web
 * under it, road spray on the parapet's inner face, and where the barrier stops (not where another rail of the deck
 * goes on) the fascia's end closed under an end post. A module another deck stands over, or closer to than 1.3 m, is
 * only its face in that deck's shade.
 * Under it girders 2.0 to 2.4 m apart, the outer ones behind the fascias, each line from abutment to abutment: on to
 * the cutting's wall from an end short of it (at.inside), back to it from one past it, an end block on its bearing
 * there (deck-girder-end) before the abutment's wall, in shade from the seat to the slab; stopped at the edge girder
 * of a wider deck it meets (of two alike, the earlier), so no two decks' girders cross; an end on neither closed by
 * an end diaphragm. The slab's underside over them, on to the abutments too, and for the far level at their bottoms:
 * under(S, quad, tier, tone).
 * near: false (phones) leaves out the fence, streaks and spray (blended: a phone's overdraw) and what only shows with
 * the girders: the slab's underside over them and the abutment's wall.
 */
function planDeck(decks, i, plans, at, put, under, near) {
  const deck = decks[i], hw = deck[0][6], w = hw + EDGE - 0.3, g = w - 0.45, n = Math.max(1, Math.round((2 * g) / 2.4)); // w: the fascias' backs; g: the outer girders
  const m = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
  // the kit frame at (x, y, z) for a piece running along (ux, uz), its Lk m stretched to len rising rise (X to the right)
  const kf = (x, y, z, ux, uz, len = 1, rise = 0, Lk = 1, tall = 1) => m.makeBasis(X.set(-uz, 0, ux), Y.set(0, tall, 0), Z.set(-ux * len / Lk, -rise / Lk, -uz * len / Lk)).setPosition(x, y, z).clone();
  // modules of Lk m end to end from A along u for L m rising rise: fn(x, y, z, len, rise, j)
  const along = (A, ya, u, L, rise, Lk, fn) => { const k = Math.max(1, Math.round(L / Lk)); for (let j = 0; j < k; j++) fn(A[0] + (u[0] * L * j) / k, ya + (rise * j) / k, A[1] + (u[1] * L * j) / k, L / k, rise / k, j); };
  // the other decks' pieces it may meet (deckPlans): all that is asked below lies within REACH m of this one's corners
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of deck) for (let k = 0; k < 4; k++) { x0 = Math.min(x0, p[k][0]); x1 = Math.max(x1, p[k][0]); z0 = Math.min(z0, p[k][1]); z1 = Math.max(z1, p[k][1]); }
  const others = []; // [to its edge girders' faces, its girders go through this deck's]
  for (const [Q, j, h] of plans) if (j !== i && (!Q.box || (Q.box[0] <= x1 + REACH && Q.box[2] >= x0 - REACH && Q.box[1] <= z1 + REACH && Q.box[3] >= z0 - REACH))) others.push([Q, h > hw + 0.01 || (h > hw - 0.01 && j < i)]);
  const stops = others.filter((o) => o[1]).map((o) => o[0]), covered = (x, z) => others.some((o) => within([x, z], [x, z], o[0]));
  const rails = deck.flatMap((p) => p[7]).map(([a, b, ya, yb, [nx, nz]]) => { // run so the kit's X looks out (u = (nz, -nx)); on the fascia's line
    if ((b[0] - a[0]) * nz - (b[1] - a[1]) * nx < 0) [a, b, ya, yb] = [b, a, yb, ya];
    return [[a[0] + nx * EDGE, a[1] + nz * EDGE], [b[0] + nx * EDGE, b[1] + nz * EDGE], ya, yb, nx, nz];
  });
  const close = (E) => (q) => Math.hypot(q[0] - E[0], q[1] - E[1]) < 0.5, grown = []; // grown: the barrier ends a fascia goes on from
  const ends = rails.flatMap((r) => [r[0], r[1]]);
  const chains = []; // its pieces in runs end to end
  deck.forEach((p, k) => { const q = deck[k - 1]; if (q && Math.hypot(q[2][0] - p[0][0], q[2][1] - p[0][1]) < 0.05) chains[chains.length - 1].push(p); else chains.push([p]); });
  let S = 0, r = 0;
  // concrete standing in the deck's shade from a to b ([x, z, y]: a on the left of who faces it), lo to hi m under the surface
  const panel = (a, b, lo, hi, tone = BAY) => under(S, [[a[0], a[1], a[2] - lo], [b[0], b[1], b[2] - lo], [b[0], b[1], b[2] - hi], [a[0], a[1], a[2] - hi]], 0, tone);
  for (const ch of chains) {
    const joined = [[ch[0], 0, 2], [ch[ch.length - 1], 2, 0]].map(([p, k, o]) => { // an end that goes on onto another deck
      const E = mid(p[k], p[k + 1]), F = mid(p[o], p[o + 1]), l = Math.hypot(E[0] - F[0], E[1] - F[1]) / 0.5 || 1, on = [E[0] + (E[0] - F[0]) / l, E[1] + (E[1] - F[1]) / l];
      return others.some((q) => within(on, on, q[0]));
    });
    // the chain's line u off its middle: f(s) -> [x, z, y] at s m along it (straight on past its ends), arc: where each
    // piece starts; a, b: its ends, on the cutting's wall where one is near (wall), else the chain's own
    const line = (u) => {
      const e = ch[ch.length - 1], Q = [...ch.map((p) => lat(mid(p[0], p[1]), p[0], hw, u)), lat(mid(e[2], e[3]), e[2], hw, u)], H = [...ch.map((p) => p[4]), e[5]], arc = [0];
      for (let k = 1; k < Q.length; k++) arc.push(arc[k - 1] + Math.hypot(Q[k][0] - Q[k - 1][0], Q[k][1] - Q[k - 1][1]));
      const f = (s) => { let k = 0; while (k < ch.length - 1 && s > arc[k + 1]) k++; const t = (s - arc[k]) / (arc[k + 1] - arc[k] || 1); return [Q[k][0] + (Q[k + 1][0] - Q[k][0]) * t, Q[k][1] + (Q[k + 1][1] - Q[k][1]) * t, H[k] + (H[k + 1] - H[k]) * Math.min(1, Math.max(0, t))]; };
      const on = (s) => at.inside(...f(s));
      const wall = [[0, -1], [arc[ch.length], 1]].map(([s0, out], e) => { // on from an end over the cutting (8 m; not onto another deck), back from one past it (16 m)
        const inn = on(s0), sg = inn ? out : -out;
        if (inn && joined[e]) return null;
        for (let k = 1; k <= (inn ? 16 : 32); k++) if (on(s0 + sg * k * 0.5) !== inn) {
          let a = s0 + sg * (k - 1) * 0.5, b = a + sg * 0.5;
          for (let q = 0; q < 6; q++) { const c = (a + b) / 2; if (on(c) === inn) a = c; else b = c; }
          return (a + b) / 2;
        }
        return null;
      });
      return { f, arc, wall, a: wall[0] ?? 0, b: wall[1] ?? arc[ch.length] };
    };
    const girders = Array.from({ length: n + 1 }, (_, k) => line(-g + (2 * g * k) / n)), LW = line(w), RW = line(-w), C = line(0), edges = [line(hw + EDGE), line(-hw - EDGE)];
    ch.forEach(([L0, R0, L1, R1, y0, y1, , own], j) => {
      const first = j === 0, last = j === ch.length - 1;
      for (const ln of girders) {
        const lo = Math.max(first ? -Infinity : ln.arc[j], ln.a), hi = Math.min(last ? Infinity : ln.arc[j + 1], ln.b), l = hi - lo;
        if (l < 0.05) continue;
        const A = ln.f(lo), B = ln.f(hi), u = [(B[0] - A[0]) / l, (B[1] - A[1]) / l], P = (s) => [A[0] + u[0] * s, A[1] + u[1] * s, A[2] + ((B[2] - A[2]) * s) / l];
        const keep = []; // what is left of it between the decks it stops at
        let t = 0;
        for (const [t0, t1] of stops.map((Q) => within(A, B, Q)).filter(Boolean).sort((p, q) => p[0] - q[0])) { if (t0 > t) keep.push([t, t0]); t = Math.max(t, t1); }
        if (t < 1) keep.push([t, 1]);
        for (const [t0, t1] of keep) {
          let s0 = t0 * l, s1 = t1 * l;
          if (s1 - s0 < 0.3) continue;
          const endA = t0 === 0 && lo === ln.wall[0], endB = t1 === 1 && hi === ln.wall[1]; // on an abutment: the end block on its bearing
          if (s1 - s0 > (endA + endB) * GEND + 0.3) {
            if (endA) { const p = P(s0); put('deck-girder-end', S, kf(p[0], p[2] - SLAB, p[1], u[0], u[1])); s0 += GEND; }
            if (endB) { const p = P(s1); put('deck-girder-end', S, kf(p[0], p[2] - SLAB, p[1], -u[0], -u[1])); s1 -= GEND; }
          }
          const p = P(s0);
          along(p, p[2] - SLAB, u, s1 - s0, ((B[2] - A[2]) * (s1 - s0)) / l, 6, (x, y, z, len, rise) => put('deck-girder', S, kf(x, y, z, u[0], u[1], len, rise, 6)));
        }
      }
      // (the girders are near only: beyond, a row of them flickers, and the underside is drawn at their bottoms)
      for (const [dy, tier, tone] of near ? [[SLAB, 0, BAY], [DECK, 1, FLOOR]] : [[DECK, 1, FLOOR]]) {
        const slab = (...Q) => under(S, Q.map(([x, z, y]) => [x, z, y - dy]), tier, tone); // [left, right] at one end, [right, left] farther on
        slab(LW.f(LW.arc[j]), RW.f(RW.arc[j]), RW.f(RW.arc[j + 1]), LW.f(LW.arc[j + 1]));
        const out = (ln, e) => (ln.wall[e] === null ? ln.arc[e * ch.length] : e ? Math.max(ln.arc[ch.length], ln.b + 0.3) : Math.min(0, ln.a - 0.3)); // on to an abutment, 0.3 m into it
        if (first && Math.min(out(LW, 0), out(RW, 0)) < 0) slab(LW.f(out(LW, 0)), RW.f(out(RW, 0)), RW.f(0), LW.f(0));
        if (last && (out(LW, 1) > LW.arc[ch.length] || out(RW, 1) > RW.arc[ch.length])) slab(LW.f(LW.arc[ch.length]), RW.f(RW.arc[ch.length]), RW.f(out(RW, 1)), LW.f(out(LW, 1)));
      }
      for (const e of [0, 1]) if (e ? last : first) {
        // on an abutment: the wall behind the girders' ends, from the seat to the slab, out to the fascias' lines (the
        // bearing's height shows under a fascia)
        const P = [edges[1], ...girders, edges[0]].map((ln) => ln.wall[e] !== null && ln.f(ln.wall[e] + (e ? -0.05 : 0.05)));
        if (near) for (let k = 0; k + 1 < P.length; k++) if (P[k] && P[k + 1]) panel(P[k + 1 - e], P[k + e], DECK + BEAR, SLAB); // (the far level's underside hides it)
        // a barrier that stops at the deck's end short of the abutment (Cutting.js makes a piece only where its middle
        // is over the cutting): the fascia goes on to the wall, with no parapet (no collider stands there)
        edges.forEach((F, k) => {
          const s0 = F.arc[e * ch.length], s1 = F.wall[e], c = F.f(s0), E = ends.find(close(c)); // from the barrier's own end
          if (s1 === null || (e ? s1 - s0 : s0 - s1) < 0.3 || !E) return;
          const W = F.f(s1 + (e ? 0.1 : -0.1)), [A, B] = (e ? 1 : 0) === k ? [W, [...E, c[2]]] : [[...E, c[2]], W], L = Math.hypot(B[0] - A[0], B[1] - A[1]), u = [(B[0] - A[0]) / L, (B[1] - A[1]) / L]; // run so the kit's X looks out
          along(A, A[2], u, L, B[2] - A[2], 3, (x, y, z, len, dy) => put('deck-fascia', S, kf(x, y, z, u[0], u[1], len, dy, 3), 0, true));
          grown.push(E);
        });
        // on no abutment and no other deck: an end diaphragm across the girders (seen from both sides)
        if (C.wall[e] === null && !joined[e]) { const a = LW.f(LW.arc[e * ch.length]), b = RW.f(RW.arc[e * ch.length]); panel(a, b, DECK, SLAB); panel(b, a, DECK, SLAB); }
      }
      // along each barrier
      for (const _ of own) {
        const [A, B, ya, yb, nx, nz] = rails[r++], L = Math.hypot(B[0] - A[0], B[1] - A[1]), rise = yb - ya;
        if (L < 0.05) continue;
        const u = [(B[0] - A[0]) / L, (B[1] - A[1]) / L], q = (k) => hash(A[0], A[1], k), cov = [];
        along(A, ya, u, L, rise, 3, (x, y, z, len, dy, k) => { // (the parapet stands as on a coping's top: 0.25)
          put('wall-parapet', S, kf(x, y - 0.25, z, u[0], u[1], len, dy, 3), (k % 2) * 0.5, true);
          if (near) put('wall-fence', S, kf(x, y + 0.55, z, u[0], u[1], len, dy, 3));
          // another deck over it or closer than 1.3 m (a gore's point, a ramp joining): its face is in that deck's shade
          cov[k] = covered(x + (u[0] * len) / 2 + nx * 1.8, z + (u[1] * len) / 2 + nz * 1.8);
          if (cov[k]) { panel([x + nx * 0.06, z + nz * 0.06, y], [x + u[0] * len + nx * 0.06, z + u[1] * len + nz * 0.06, y + dy], DECK, 0, FLOOR); return; }
          put('deck-fascia', S, kf(x, y, z, u[0], u[1], len, dy, 3), 0, true);
          if (q(95 + k) > 0.22) return;
          const s = len * (0.4 + 0.2 * q(90 + k)), px = x + u[0] * s, py = y + (dy * s) / len, pz = z + u[1] * s; // a drain's outlet between the posts
          put('deck-scupper', S, kf(px, py, pz, u[0], u[1]));
          if (near) put('wall-streak', S, kf(px + nx * 0.04, py - 0.61, pz + nz * 0.04, u[0], u[1], 1, 0, 1, 0.24));
        });
        put('wall-fence-post', S, kf(B[0], yb + 0.55, B[1], u[0], u[1]));
        // road spray on the parapet's inner face (run back from B, facing the carriageway)
        if (near) along([B[0] - nx * 0.3, B[1] - nz * 0.3], yb, [-u[0], -u[1]], L, -rise, 6, (x, y, z, len, dy) => put('wall-grime', S, kf(x, y, z, -u[0], -u[1], len, dy, 6, 0.8), 0, true));
        // each end no other rail goes on from: an end post (two pilasters back to back under their caps, 1.4 m), and
        // the fascia's section closed where it stops too
        for (const [E, sg, y] of [[A, 1, ya], [B, -1, yb]]) if (ends.filter(close(E)).length < 2) {
          if (!cov[sg > 0 ? 0 : cov.length - 1] && !grown.some(close(E))) put('deck-fascia-end', S, kf(E[0], y, E[1], u[0], u[1]));
          const x = E[0] + u[0] * 0.15 * sg, z = E[1] + u[1] * 0.15 * sg;
          if (L > 0.6) for (const t of [1, -1]) {
            put('wall-pilaster', S, kf(x, y, z, nx * t, nz * t, 1, 0, 1, 1.4));
            put('wall-pilaster-far', S, kf(x, y, z, nx * t, nz * t, 1, 0, 1, 1.4));
            put('wall-pilaster-cap', S, kf(x, y + 1.5, z, nx * t, nz * t));
          }
        }
      }
      S += Math.hypot((L1[0] + R1[0] - L0[0] - R0[0]) / 2, (L1[1] + R1[1] - L0[1] - R0[1]) / 2);
    });
  }
}

/**
 * How much of a street deck stands over (x, z) (Cutting.js net.cutDecks), out to its fascias' faces: 1 under it, 0
 * PEN * 2 m beyond its edge, 0.5 at the edge (two box blurs of a 0.5 m mask: a narrow deck shades less). -> cover(x, z),
 * with cover.boxes the groups of decks' boxes ({ x0, x1, z0, z1 }, 2 m aligned) it covers.
 */
function deckShade(decks) {
  const RES = 0.5, PAD = 2 * PEN + 1, quads = [];
  for (const d of decks) for (const [L0, R0, L1, R1, , , hw] of d) {
    const k = (hw + EDGE + 0.06) / hw, out = (C, P) => [C[0] + (P[0] - C[0]) * k, C[1] + (P[1] - C[1]) * k], C0 = mid(L0, R0), C1 = mid(L1, R1);
    quads.push([out(C0, L0), out(C0, R0), out(C1, R1), out(C1, L1)]);
  }
  // the decks' boxes, grown by the penumbra and merged while they overlap
  let boxes = quads.map((q) => ({ x0: Math.min(...q.map((p) => p[0])) - PAD, x1: Math.max(...q.map((p) => p[0])) + PAD, z0: Math.min(...q.map((p) => p[1])) - PAD, z1: Math.max(...q.map((p) => p[1])) + PAD }));
  for (let merged = true; merged;) {
    merged = false;
    for (let i = 0; i < boxes.length && !merged; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      if (a.x0 > b.x1 || b.x0 > a.x1 || a.z0 > b.z1 || b.z0 > a.z1) continue;
      boxes[i] = { x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1), z0: Math.min(a.z0, b.z0), z1: Math.max(a.z1, b.z1) }; boxes.splice(j, 1); merged = true; break;
    }
  }
  const grids = boxes.map((b) => {
    b.x0 = Math.floor(b.x0 / 2) * 2; b.z0 = Math.floor(b.z0 / 2) * 2; b.x1 = Math.ceil(b.x1 / 2) * 2; b.z1 = Math.ceil(b.z1 / 2) * 2;
    const nx = Math.round((b.x1 - b.x0) / RES), nz = Math.round((b.z1 - b.z0) / RES);
    return { b, nx, nz, a: new Float32Array(nx * nz) };
  });
  const inQuad = (q, x, z) => { let sg = 0; for (let i = 0; i < 4; i++) { const p = q[i], r = q[(i + 1) % 4], c = (r[0] - p[0]) * (z - p[1]) - (r[1] - p[1]) * (x - p[0]); if (c && sg && Math.sign(c) !== sg) return false; sg = sg || Math.sign(c); } return true; };
  for (const q of quads) for (const g of grids) {
    const xs = q.map((p) => p[0]), zs = q.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    if (x0 > g.b.x1 || x1 < g.b.x0 || z0 > g.b.z1 || z1 < g.b.z0) continue;
    const i0 = Math.max(0, Math.floor((x0 - g.b.x0) / RES)), i1 = Math.min(g.nx - 1, Math.floor((x1 - g.b.x0) / RES)), k1 = Math.min(g.nz - 1, Math.floor((z1 - g.b.z0) / RES));
    for (let k = Math.max(0, Math.floor((z0 - g.b.z0) / RES)); k <= k1; k++)
      for (let i = i0; i <= i1; i++)
        if (inQuad(q, g.b.x0 + (i + 0.5) * RES, g.b.z0 + (k + 0.5) * RES)) g.a[k * g.nx + i] = 1;
  }
  const r = Math.round(PEN / RES);
  for (const g of grids) for (let pass = 0; pass < 4; pass++) { // a box blur along x, then z, twice (row by row either way; each cell's samples in order)
    const { nx, nz, a } = g, t = new Float32Array(a.length), X = pass % 2 === 0, n = X ? nx : nz, by = X ? 1 : nx;
    for (let k = 0, o = 0; k < nz; k++) for (let i = 0; i < nx; i++, o++) {
      const c = X ? i : k, e = o + Math.min(r, n - 1 - c) * by; let v = 0;
      for (let q = o - Math.min(r, c) * by; q <= e; q += by) v += a[q];
      if (v) t[o] = v / (2 * r + 1);
    }
    g.a = t;
  }
  const cover = (x, z) => {
    for (const g of grids) {
      const u = (x - g.b.x0) / RES - 0.5, v = (z - g.b.z0) / RES - 0.5;
      if (u < 0 || v < 0 || u > g.nx - 1 || v > g.nz - 1) continue;
      const i = Math.min(g.nx - 2, Math.floor(u)), k = Math.min(g.nz - 2, Math.floor(v)), fu = u - i, fv = v - k, A = g.a, w = g.nx;
      return (A[k * w + i] * (1 - fu) + A[k * w + i + 1] * fu) * (1 - fv) + (A[(k + 1) * w + i] * (1 - fu) + A[(k + 1) * w + i + 1] * fu) * fv;
    }
    return 0;
  };
  cover.boxes = boxes;
  return cover;
}

/**
 * A pier under a deck (DeckPiers.js cutPiers): the cap beam along the pier line from fascia to fascia (deck-pier-cap,
 * stretched), the base round the columns (deck-pier-wall, its height the crash wall's or the plinth's), the columns
 * from it to the cap (deck-pier-column, scaled up). Every level drawn at every distance (they are big).
 */
function planPier(p, put) {
  const m = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
  const L = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]), ux = (p.b[0] - p.a[0]) / L, uz = (p.b[1] - p.a[1]) / L;
  const kf = (x, y, z, len, Lk, tall) => m.makeBasis(X.set(-uz, 0, ux), Y.set(0, tall, 0), Z.set(-ux * len / Lk, 0, -uz * len / Lk)).setPosition(x, y, z).clone();
  const c = [(p.a[0] + p.b[0]) / 2, (p.a[1] + p.b[1]) / 2], w = p.e + PIER.wallOver, top = p.y - PIER.cap[1], base = p.floor + p.wall;
  put('deck-pier-cap', 0, kf(p.a[0], p.y, p.a[1], L, 6, 1), 0, true);
  put('deck-pier-wall', 0, kf(c[0] - ux * w, p.floor - 0.05, c[1] - uz * w, 2 * w, 6, p.wall + 0.05), 0, true);
  for (const [x, z] of p.cols) put('deck-pier-column', 0, kf(x, base - 0.05, z, 1, 1, top - base + 0.1), 0, true);
}

/** Chain link along run [[x, z, y]] (about 3 m apart, y the top it stands on), the kit's X to the walk's right. */
function planFence(run, put) {
  const m = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3();
  const kf = (A, ux, uz, len, rise) => m.makeBasis(X.set(-uz, 0, ux), Y, Z.set(-ux * len, -rise, -uz * len)).setPosition(A[0], A[2], A[1]).clone();
  let S = 0;
  for (let k = 0; k + 1 < run.length; k++) {
    const A = run[k], B = run[k + 1], L = Math.hypot(B[0] - A[0], B[1] - A[1]); if (L < 0.05) continue;
    const u = [(B[0] - A[0]) / L, (B[1] - A[1]) / L];
    put('wall-fence', S, kf(A, u[0], u[1], L / 3, (B[2] - A[2]) / 3)); S += L;
    if (k + 2 === run.length) put('wall-fence-post', S, kf(B, u[0], u[1], 1, 0));
  }
}

/**
 * The street decks' sun shadow (Cutting.js net.cutDecks) as hidden concrete in S (RoadNetwork's solid buffer, which
 * already casts: no draw call of its own): a closed box inside each piece's slab, between the road surface and the
 * kit's slab underside, out to inside its fascias, and a wall inside each parapet up to under its top. Each piece
 * goes 0.5 m on at an end that meets another (no light through the joints).
 */
export function deckCasters(S, decks) {
  const C = [0.5, 0.5, 0.5], mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  for (const d of decks) for (const [L0, R0, L1, R1, y0, y1, hw, rails] of d) {
    const C0 = mid(L0, R0), C1 = mid(L1, R1), l = Math.hypot(C1[0] - C0[0], C1[1] - C0[1]) || 1, tx = (C1[0] - C0[0]) / l * 0.5, tz = (C1[1] - C0[1]) / l * 0.5, k = (hw + EDGE - 0.04) / hw;
    const P = [[C0, L0, -1], [C0, R0, -1], [C1, R1, 1], [C1, L1, 1]].map(([c, e, sg]) => [c[0] + (e[0] - c[0]) * k + tx * sg, c[1] + (e[1] - c[1]) * k + tz * sg]);
    const Y = [y0, y0, y1, y1], lo = (i) => [P[i][0], Y[i] - SLAB + 0.02, P[i][1]], hi = (i) => [P[i][0], Y[i] - 0.1, P[i][1]];
    S.quadP(lo(0), lo(1), lo(2), lo(3), [0, -1, 0], C); S.quadP(hi(0), hi(3), hi(2), hi(1), [0, 1, 0], C);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, n = [P[j][1] - P[i][1], 0, P[i][0] - P[j][0]], nl = Math.hypot(n[0], n[2]) || 1; S.quadP(lo(i), lo(j), hi(j), hi(i), [n[0] / nl, 0, n[2] / nl], C); }
    for (const [a, b, ya, yb, [nx, nz]] of rails) { // inside the parapet (0.15 to 0.40 out from the barrier's line, its top 0.55 up)
      const o = EDGE - 0.13, A = [a[0] + nx * o, a[1] + nz * o], B = [b[0] + nx * o, b[1] + nz * o];
      const q = [[A[0], ya - SLAB + 0.02, A[1]], [B[0], yb - SLAB + 0.02, B[1]], [B[0], yb + 0.5, B[1]], [A[0], ya + 0.5, A[1]]];
      S.quadP(...q, [nx, 0, nz], C); S.quadP(q[1], q[0], q[3], q[2], [-nx, 0, -nz], C);
    }
  }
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
  Object.assign(m, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, vertexColors: true });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aKit;\nvarying float vKit;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvKit = mod(aKit, 8.0);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uChain;\nvarying float vKit;')
      .replace('#include <map_fragment>', `if (vKit > 2.5) { gl_FragColor = vec4(0.0, 0.0, 0.0, vColor.r); return; } // a deck's shade on the floor: what is under it times 1 - alpha
${THREE.ShaderChunk.map_fragment.replace('texture2D( map, vMapUv )', 'mix(texture2D( map, vMapUv ), texture2D( uChain, vMapUv ), step(1.5, vKit))')}
if (vKit > 0.5 && vKit < 1.5) { if (diffuseColor.a < 0.5) discard; diffuseColor.a = 1.0; }`);
  };
  m.customProgramCacheKey = () => 'wall-kit-cards';
  return m;
}

// ------------------------------------------------------------------ the engine side
const TIERS = ['base', 'far', 'mid'];
const FAR = new Set(['wall-barrier', 'wall-grime', 'wall-pilaster-far']); // far levels drawn at every distance; light: none (its lens is too small)

/** A section's near pieces [level, matrix, du, tint] in arrays of all of them (M: a matrix without its last row, 0, 0, 0, 1): an array and a matrix object each held 28 MB on a long map. */
const packPlan = (L) => {
  const M = new Float32Array(12 * L.length), U = new Float64Array(2 * L.length);
  for (let i = 0; i < L.length; i++) {
    const p = L[i], m = p[1], o = 12 * i; U[2 * i] = p[2]; U[2 * i + 1] = p[3];
    for (let c = 0; c < 4; c++) { M[o + 3 * c] = m[4 * c]; M[o + 3 * c + 1] = m[4 * c + 1]; M[o + 3 * c + 2] = m[4 * c + 2]; }
  }
  return { levels: L.map((p) => p[0]), M, U };
};

export class Walls {
  /**
   * @param {{ kit: any, runs: number[][][], at: { barrier: Function, street: Function, deck: Function, mouth: Function }, decks?: any[], concrete?: any, near?: boolean, piers?: any[], cut?: any, fences?: any[] }} o
   *   kit: loadWallKit's; runs: wallRuns; at: the site's answers (wallSite); decks: Cutting.js net.cutDecks (planDeck);
   *   concrete: Cutting.js net.cutConcrete; near: false never builds the near level (phones); piers: DeckPiers.js
   *   cutPiers' piers (planPier); cut: the CutSurface (the floor's shade under the decks); fences: runs of chain link
   */
  constructor({ kit, runs, at, decks = [], concrete = null, near = true, piers = [], cut = null, fences = [] }) {
    const K = kit.pieces, sections = [], counts = { wallM: 0, sections: 0, pieces: {} };
    this.group = new THREE.Group(); this.group.name = 'wall-kit';
    this.barriers = new Map(); // 16 m cells -> [[ax, az, bx, bz]] foot barrier lines (barrierAt)
    this.boxes = [];           // the foot barriers' colliders [minX, minY, maxX, maxY, minZ, maxZ] (the walls' are Cutting.js's)
    let sec = null, low = false, cap = Infinity; // low: a wall between two levels of the floor (run.low): its few cards stay in the batch, at their far level, however near (a near section's cards are two more draws)
    // cap: a deck's section ends at this many near-level vertices (no bigger slot than a wall's)
    // the decks' shade (deckShade): the light a surface keeps under or beside a deck; the wall's face takes a column
    // every metre through the penumbra (planWall), so its edge is where the deck's is
    const cover = deckShade(decks), lit = (x, z) => 1 - SHADE * cover(x, z);
    this.shadeAt = lit;
    at.shadeCols = (pt, a0, a1) => { const out = []; for (let s = Math.ceil(a0) + 0.5; s < a1 - 0.3; s += 1) { const c = cover(...pt(s)); if (c > 0.002 && c < 0.998) out.push(s); } return out; };
    const section = (S) => {
      if (!sec || S - sec.s0 >= SECTION || sec.nv[0] > cap) { sec = { s0: S, low, box: new THREE.Box3(), bufs: [TIERS.map(() => new Buf()), TIERS.map(() => new Buf())], plan: [], nv: [0, 0], ni: [0, 0] }; sections.push(sec); }
      return sec;
    };
    const nm = new THREE.Matrix3(), o = new THREE.Vector3();
    const put = (p, S, m, du = 0, all = false) => { // all: its far level drawn at every distance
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
      const tint = p.startsWith('deck-') ? 1 : lit(o.x, o.z); // (what stands under a deck is in its shade already)
      if (near && !far && piece.near) {
        const level = low ? piece.near.filter((q) => !SLOT[q.mat][0]) : piece.near;
        if (level.length) sc.plan.push([level, m.elements, du, tint]);
        for (const { geo, mat } of level) { const k = SLOT[mat][0]; sc.nv[k] += geo.attributes.position.count; sc.ni[k] += geo.index.count; }
      }
      if ((far || p !== 'wall-pilaster') && p !== 'wall-light') for (const { geo, mat } of piece.far || []) sc.bufs[SLOT[mat][0]][all || FAR.has(p) ? 1 : 2].geo(geo, m, nm, SLOT[mat][1] + NOSHADOW, du, tint);
    };
    /** a face quad: [[x, z], y0, y1, foot, top, u] at both ends */
    const face = (S, E, [nx, nz], pour, tone, warm) => {
      const sc = section(S), B = sc.bufs[0][0], id = [];
      for (const [[x, z], y0, y1, f, t, u] of E) for (const y of [y0, y1]) {
        const e = tone * (1 - 0.2 * Math.max(0, 1 - (y - f) / (pour + 1.2)) - 0.18 * Math.max(0, 1 - (t - y) / 0.6)) * lit(x, z);
        id.push(B.v(x, y, z, nx, 0, nz, u, -(y - f - pour) / LIFT, [e * (1 + warm), e, e * (1 - warm)], 1));
        sc.box.expandByPoint(o.set(x, y, z));
      }
      B.quad(id[0], id[2], id[3], id[1]);
    };
    /** concrete in a deck's shade: a quad [[x, z, y] x 4] (counter-clockwise from its front) of the plain grey with no sun on it (aKit 4, its normal straight down), in the section's base (tier 0) or its far level (1) */
    const under = (S, Q, tier, tone) => {
      const sc = section(S), B = sc.bufs[0][tier];
      B.quad(...Q.map(([x, z, y]) => { sc.box.expandByPoint(o.set(x, y, z)); return B.v(x, y, z, 0, -1, 0, x / PANEL, z / LIFT, tone, 4); }));
    };
    for (const run of runs) {
      for (let k = 0; k + 1 < run.length; k++) counts.wallM += Math.hypot(run[k + 1][0] - run[k][0], run[k + 1][1] - run[k][1]);
      sec = null; low = !!run.low;
      planWall(wallLegs(run), run.low ? { ...at, deck: () => null } : at, put, face); // (low: between two levels of the cutting's floor, no street's deck on it)
    }
    sec = null; low = false;
    cap = 0.92 * Math.max(...sections.map((s) => s.nv[0])) || Infinity;
    const plans = deckPlans(decks);
    decks.forEach((_, i) => { sec = null; const n = sections.length; planDeck(decks, i, plans, at, put, under, near); for (const s of sections.slice(n)) s.near = DECK_NEAR; });
    counts.decks = decks.length;
    // the piers under the decks (planPier), each its own section, near as a deck's
    piers.forEach((p) => { sec = null; const n = sections.length; planPier(p, put); for (const s of sections.slice(n)) s.near = DECK_NEAR; });
    counts.piers = piers.length;
    // chain link on a parapet's top (FreewayFurniture.js rampFences): 3 m modules, a post at the end (blended: none on phones, as over the cutting)
    if (near) for (const run of fences) { sec = null; planFence(run, put); }
    counts.fences = fences.length;
    // the floor in the decks' shade: blended over it, a dark cards quad that keeps lit(x, z) of what is under it (aKit 3:
    // no light of its own, its alpha the shade), in the cutting's floor cells (Cutting.js tiles), a section per group of
    // decks drawn at every distance
    if (cut) for (const box of cover.boxes) {
      sec = null; const sc = section(0), B = sc.bufs[1][0];
      tiles(cut, box, (poly, inside) => {
        if (!inside) return;
        const a = poly.map(([x, z]) => SHADE * cover(x, z)), y = poly.map(([x, z]) => cut.floorAt(x, z));
        if (Math.max(...a) < 0.01 || Math.max(...y) - Math.min(...y) > 0.6) return;
        const id = poly.map(([x, z], k) => { sc.box.expandByPoint(o.set(x, y[k] + FLOOR_LIFT, z)); return B.v(x, y[k] + FLOOR_LIFT, z, 0, 1, 0, 0, 0, [a[k], a[k], a[k]], 3); });
        for (let k = 1; k + 1 < id.length; k++) B.idx.push(id[0], id[k], id[k + 1]);
      }, 2);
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
    // far levels drawn at every distance only; near it a slot (SLOTS pairs of meshes, hidden while free) with the face
    // and the near level, in buffers of its own: filling a reserved range of the BatchedMesh's wrote into buffers the GPU
    // was drawing from, the reserved size each time (Atlanta at 3440x1440: 86 ms)
    const mats = [opaqueMaterial(kit.mats), cardsMaterial(kit.mats)];
    this.material = mats[0];
    for (const s of sections) s.base = s.bufs.map(([b]) => lean(b));
    this.meshes = mats.map((mat, k) => {
      const geos = sections.map((s) => { const [b, f, m] = s.bufs[k]; return [join([b, f, m]), m.idx.length ? join([b, f]) : null]; });
      let V = 0, I = 0, n = 0;
      // (each piece's bounds from its own arrays: the batch keeps them for its culling once its arrays are gone)
      for (const g of geos.flat()) if (g) { V += g.attributes.position.count; I += g.index.count; n++; computeBounds(g); g.boundingBox = null; }
      if (!n) return null;
      const bm = new CulledBatchedMesh(n, V, I, mat);
      // no per-pass culling on the desktop: its draw list changes only with a section's level (culled, every pass's list
      // changed as the car drove a cutting: Atlanta's Connector at the 30 cap had a 43-66 ms frame there); a phone (near:
      // false, the far levels of every wall in the map) culls, or each pass drew the whole map's walls (Atlanta: 225 k
      // triangles a frame, shadow map included)
      bm.frustumCulled = false; bm.perObjectFrustumCulled = !near;
      // the opaque one casts the walls' shadow into the cutting (its face and near level: shadowMaterial); both take the
      // decks', the buildings' and the trees' (a street deck's own comes from hidden slabs: deckCasters)
      bm.castShadow = k === 0; bm.receiveShadow = true;
      bm.renderOrder = k; bm.name = k ? 'wall-kit-cards' : 'wall-kit';
      if (!k) bm.customDepthMaterial = shadowMaterial();
      sections.forEach((s, i) => { s.ids = s.ids || [[], []]; s.ids[k] = geos[i].map((g) => { if (!g) return -1; const id = bm.addInstance(bm.addGeometry(g)); bm.setVisibleAt(id, false); return id; }); });
      // the walls only change visibility from here on (the near level is in the slots' own meshes): the vertex arrays
      // (Atlanta: 25 MB, a long map's cutting 2 MB a km) gone after the upload
      bm.geometry.userData.ownArrays = true; releaseGeometry(bm.geometry);
      counts.triangles = (counts.triangles || 0) + I / 3;
      this.group.add(bm);
      return bm;
    });
    const planned = near && sections.some((s) => s.plan.length);
    this.slots = Array.from({ length: planned ? SLOTS : 0 }, () => mats.map((mat, k) => {
      if (!this.meshes[k]) return null;
      const m = new THREE.Mesh(EMPTY(), mat);
      m.visible = false; m.receiveShadow = true; m.castShadow = k === 0; m.customDepthMaterial = this.meshes[k].customDepthMaterial;
      m.renderOrder = k; m.matrixAutoUpdate = false; m.name = k ? 'wall-kit-cards-near' : 'wall-kit-near';
      this.group.add(m);
      return m;
    }));
    for (const s of sections) { s.box.expandByScalar(1); if (!planned || !s.plan.length) delete s.base; else s.plan = packPlan(s.plan); delete s.bufs; delete s.map; s.state = -1; s.slot = null; }
    counts.wallM = Math.round(counts.wallM); counts.sections = sections.length;
    this.sections = sections; this.near = near; this.counts = counts;
    this._clock = new LevelClock(); this._fill = []; // sections waiting for their near level
  }

  /** Engine.warmUp state. A near section shares the batch's depth material
   * but uses a separate shader. Draw a placeholder in each light setup
   * before the first cut comes into view. The triangle has zero area. */
  warmCaster() {
    const m = this.slots.find(([o]) => o && !o.visible && o.geometry.attributes.position.count === 1)?.[0];
    if (!m) return;
    const cull = m.frustumCulled;
    m.visible = true; m.frustumCulled = false;
    return () => { m.visible = false; m.frustumCulled = cull; };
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

  /** A section's near level into a free slot, the one freed longest ago (built from its plan), or false when none is free. */
  _toSlot(s, on) {
    const sl = on ? this.slots.shift() : s.slot;
    if (!sl) return false;
    if (on) {
      const B = [new Buf(), new Buf()], m = new THREE.Matrix4(), nm = new THREE.Matrix3();
      const { levels, M, U } = s.plan;
      for (let i = 0; i < levels.length; i++) { const level = levels[i], du = U[2 * i], tint = U[2 * i + 1]; for (let k = 0; k < 12; k++) m.elements[Math.floor(k / 3) * 4 + k % 3] = M[12 * i + k]; nm.getNormalMatrix(m); for (const { geo, mat } of level) B[SLOT[mat][0]].geo(geo, m, nm, SLOT[mat][1], du, tint); }
      sl.forEach((x, k) => { if (!x) return; const g = s.low && k ? null : join([full(s.base[k]), B[k]]); x.geometry.dispose(); x.geometry = g || EMPTY(); x.visible = !!g; });
      s.slot = sl;
    } else {
      for (const x of sl) if (x) x.visible = false;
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
    if (!this._clock.due(dt, cam)) return;
    // leaving the near level first, so its slots are free for the sections coming near
    for (const s of this.sections) { const d = s.box.distanceToPoint(cam); s.want = this.near && d < (s.near || NEAR) && s.base ? 0 : d < MID ? 1 : d < GONE ? 2 : 3; }
    for (const pass of [0, 1]) for (const s of this.sections) {
      if (s.want === s.state || (pass === 0) !== (s.state === 0)) continue;
      if (s.state === 0) this._toSlot(s, false);
      const now = s.want === 0 && this._clock.moved > 2500 && this._toSlot(s, true);
      if (s.want === 0 && !now && !this._fill.includes(s)) this._fill.push(s);
      this._show(s, now ? 0 : s.want || 1);
    }
  }

  /** A section's one instance at level st: within MID its far levels all, beyond it those drawn at every distance (when it has others), near it its slot. */
  _show(s, st) {
    if (st === s.state) return;
    s.state = st;
    this.meshes.forEach((bm, k) => { if (!bm) return; const [F, D] = s.ids[k], far = D >= 0 ? D : F; if (F >= 0) bm.setVisibleAt(F, st === 1 || (st === 0 && s.low && k === 1) || (st === 2 && far === F)); if (D >= 0) bm.setVisibleAt(D, st === 2); });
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
  const decks = net.cutDecks || [];
  net.cutDecks = null; // read once
  return {
    runs, concrete, decks, cut, piers: net.cutPierPlan ? net.cutPierPlan.piers : [],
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
      inside: (x, z) => cut.inside(x, z),
      // the wall stands on a lowered freeway's own paving (a ramp's mouth)
      mouth: (x, z, foot) => {
        let on = false;
        net.segHash.forEachNear(x, z, 0, (sg, t) => { if (!on && isFreeway(sg.road.src) && Math.abs(sg.ha + (sg.hb - sg.ha) * t - foot) < 0.5) on = true; });
        return on;
      },
    },
  };
}
