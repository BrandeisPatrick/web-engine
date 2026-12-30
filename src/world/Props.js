// Street furniture placed from the road network (all instanced, everything stands on `groundAt(x,z)`):
// street lights (cobra heads on arterials, per-street styles from the `streets.lampStyle` rule - e.g. ornate
// trident standards or twin globes - extra `streets.featureLamps` standards, acorn lamps at OSM lamp nodes) + 8 real PointLights at night on the lamps nearest the view (engine
// NearestLights: only lamps whose light can reach the frustum compete; >8 forward lights cost ~0.4-0.8 ms each
// on Apple GPUs, and the 16 nearest-by-distance lamps of old were mostly behind / under the camera; opt-in `lights.clustered`:
// every lamp within lights.clusteredRange of the camera becomes a render/ClusteredLights light instead); traffic signals (mast
// arms over wide approaches, pedestal poles otherwise, visored heads with backplates, pedestrian heads
// with walk / flashing-hand phases, push buttons, illuminated street-name signs) driven by the phase
// Traffic.js reads (`signals[].state`); trees (placement here, rendering in Vegetation.js); parked cars
// (Vehicles.js); signs (stop / all-way, green street-name blades, one-way, speed limit, street
// cleaning, no parking, bus stop); hydrants, bins, benches, bike racks, news boxes, mailboxes, meters,
// planters, bollards, bus shelters with glass roofs, manholes / storm drains (road decals) and wooden
// utility poles with sagging wires.
//
// Draw calls: one BatchedMesh for all furniture (per-instance frustum + distance culling), one for parked
// cars (LOD swap), signal lenses, sign panels (atlas), road decals, shelter glass (+ shadow passes).
//
// City-specific placement is passed in by the game (all optional; road-name predicates are RegExp or (name, road) => bool):
//   streets.lampStyle(name, road)   -> furniture lamp type for a (non-bridge) road, or null for the generic cobra rule
//   streets.featureLamps            [{ road, style, step = 28 }] extra lamp standards along those roads (split carriageways)
//   streets.boulevard(name, road)   car-free kerbs (no parked cars / meters / cleaning signs), dense furniture + cafés
//   streets.startClearance          optional kerb parking setback around the named start points (metres)
//   streets.promenade(name, road)   dense bins / bollards / benches
//   streets.utilityPoles(name, road) false = wiring underground on that residential street (default true)
//   signStyle                       Furniture.js buildSignAtlas style (posters, manhole text, blade colours)
//   trees                           buildTreeMeshes options (Vegetation.js: rules, mix, species, leaves, hero)
//   reach                           (default 1) the furniture's, signs', decals' and parked cars' near distances x this
//   lensReach                       m (a phone's): only the signal lenses within it drawn (`bulbs` keeps them all, hidden)
//   lights                          { clustered: ClusteredLights, clusteredRange = 220, clusteredFade = 30 } lamp lights
//                                   in a cluster list (NearestLights mode 'clustered'); default: the 8-PointLight pool
//   skipLamps(st)                   true: no lamp poles on that road (MapWorld: the freeways, lit by Roadside.js)
//   kit, city                       the street kit (StreetKit.js loadStreetKit) and the city it dresses ('atlanta',
//                                   'new-york', 'chicago', 'miami'): every type the kit has is drawn from it at three
//                                   levels (near / mid / far by distance, see LOD), nothing stands in a crossing, a
//                                   driveway or a bus boarding area, and dressStreets adds what Furniture.js never had;
//                                   the city's look (StreetKit.js LOOKS) sets how its signals are mounted, its benches
//                                   and whether it has wooden utility poles
//   lots                            car parks laid out in bays (MapWorld world.lots): the kit's lot lights stand on their
//                                   head lines, its dumpsters and bins off their bays and aisles
//   plant                           [[x, z, park kind]]: trees for the bare ground (Verge.js, standard section 8)
//   bedded                          { trees, shrubs } of a freeway's beds (FreewayBeds.js), placed before every other tree
//   covers                          false: no manhole or storm-drain decals (RoadPieces.js places covers and inlets)
import * as THREE from 'three';
import { RBIT, samplePolyline } from './RoadNetwork.js';
import { pointInPoly, ringBounds, signedArea, mulberry32, hashStr, clamp } from './geom.js';
import { buildTreeMeshes, prepareTreeViews } from './Vegetation.js';
import { nextTask } from '../core/nextTask.js';
import { placePlanting, pavedAt } from './Planting.js';
import { BRIDGE, NEIGHBOURHOOD, PARK_CLEAR } from './standard.js';
import { SegmentHash } from '../physics/spatial.js';
import { NearestLights } from '../render/NearestLights.js';
import { makeVehicleGeometry, VEHICLE_SPECS, pickVehicleColor, createVehicleMaterial } from './Vehicles.js';
import {
  FURNITURE_META, makeFurnitureGeometry, makeShelterGlassGeometry, makePanelGeometry, makeDecalGeometry,
  createFurnitureMaterial, createPanelMaterial, createShelterGlassMaterial, buildSignAtlas,
} from './Furniture.js';
import { dressStreets, crossingZones, pieceColliders, pieceBoxes, streetLook } from './StreetKit.js';
import { arterialPoles, hang, homeKerbs, arterialKerbs, utilityMarks, joinSpans, looseEnds, trunkGrid, wireSpans } from './Neighbourhood.js';
import { LevelClock } from '../render/LODGroup.js';
import { CulledBatchedMesh } from '../render/CulledBatch.js';
import { Pose } from '../render/Culling.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Euler();
const _q2 = new THREE.Quaternion(), _n = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const TREE_SEED = 1234;
const EL_REACH = 6; // m each side of an elevated railway's track that its steel spans (Props.underDeck)

function setTRS(mesh, i, x, y, z, yaw, sx = 1, sy = 1, sz = 1) {
  _q.setFromAxisAngle(UP, yaw);
  _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
  mesh.setMatrixAt(i, _m);
}
// yaw that rotates local +X onto direction (ux, uz)
const yawX = (ux, uz) => Math.atan2(-uz, ux);
// yaw that rotates local -Z onto direction (ux, uz)
const yawNegZ = (ux, uz) => Math.atan2(-ux, -uz);
// yaw that rotates local +Z (a panel's front normal) onto direction (ux, uz)
const yawFace = (ux, uz) => Math.atan2(ux, uz);
// local (lx, lz) rotated by yaw
const rotXZ = (yaw, lx, lz) => [lx * Math.cos(yaw) + lz * Math.sin(yaw), -lx * Math.sin(yaw) + lz * Math.cos(yaw)];

class PointGrid { // cheap proximity test for placed props
  constructor(cell = 8) { this.cell = cell; this.m = new Map(); }
  k(i, j) { return i * 100003 + j; }
  add(x, z) { const k = this.k(Math.floor(x / this.cell), Math.floor(z / this.cell)); let a = this.m.get(k); if (!a) { a = []; this.m.set(k, a); } a.push(x, z); }
  near(x, z, r) {
    const c = this.cell, i0 = Math.floor((x - r) / c), i1 = Math.floor((x + r) / c), j0 = Math.floor((z - r) / c), j1 = Math.floor((z + r) / c);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const a = this.m.get(this.k(i, j)); if (!a) continue;
      for (let q = 0; q < a.length; q += 2) if ((a[q] - x) ** 2 + (a[q + 1] - z) ** 2 < r * r) return true;
    }
    return false;
  }
}

function distToInt(ints, s) {
  let best = Infinity, r = 0;
  for (const it of ints) { const d = Math.abs(it.s - s); if (d < best) { best = d; r = it.r; } }
  return [best, r];
}
/** Distance from (x, z) to polyline P, which passes within `best` m of it. */
function lineDist(P, x, z, best) {
  for (let i = 0; i + 1 < P.length; i++) {
    const A = P[i], B = P[i + 1], ax = A[0], az = A[1], far = best + 1e-6; // (a hair more than best: no rounding matters)
    if ((ax - x > far && B[0] - x > far) || (x - ax > far && x - B[0] > far) || (az - z > far && B[1] - z > far) || (z - az > far && z - B[1] > far)) continue; // both ends on one side, too far
    const dx = B[0] - ax, dz = B[1] - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    const rx = ax + dx * t - x, rz = az + dz * t - z;
    if (Math.abs(rx) >= best || Math.abs(rz) >= best) continue;
    best = Math.min(best, Math.hypot(rx, rz));
  }
  return best;
}

const POINT_LIGHTS = 8; // real lamp PointLights (see header)

// The panel shader clips individual signs exactly at uCull. On large maps avoid submitting the
// whole city's vertices first. Keep nearby panels together in the existing buffers and only
// upload the drawn prefix. The guard band covers the camera travel between culling updates.
function nearbyPanels(mesh, cam) {
  const m = mesh.instanceMatrix, a = m.array, u = mesh.geometry.attributes;
  const limit = (mesh.material.userData.u.uCull.value + 24) ** 2;
  const attrs = [m, u.aUvA, u.aUvB, u.aGlow];
  let count = 0, changed = false;
  for (let i = 0; i < m.count; i++) {
    if ((a[16 * i + 12] - cam.x) ** 2 + (a[16 * i + 14] - cam.z) ** 2 > limit) continue;
    if (i !== count) {
      for (const { array, itemSize: n } of attrs) {
        for (let j = 0; j < n; j++) {
          const src = i * n + j, dst = count * n + j;
          const v = array[dst]; array[dst] = array[src]; array[src] = v;
        }
      }
      changed = true;
    }
    count++;
  }
  if (count && (changed || count > mesh.count)) for (const attr of attrs) {
    attr.clearUpdateRanges();
    attr.addUpdateRange(0, count * attr.itemSize);
    attr.needsUpdate = true;
  }
  mesh.count = count;
}
const SHELTER_BOX = { min: [-2.1, 0, -0.78], max: [2.1, 2.7, 0.78] }; // the plain bus shelter's collider (pieceColliders)
const PLANTER_BOX = { min: [-0.7, 0, -0.3], max: [0.7, 0.62, 0.3] }; // a sidewalk planter's, along the street (one box round it turned reached 0.27 m into Park Avenue's tunnel road)
const KERB_REACH = 0.2; // m a furniture collider may reach over the kerb: what a box round a turned piece bulges (standard 1.11)
const square = (x, z, h) => [[x - h, z - h, x + h, z + h]]; // a pole's or a bin's collider box on the ground (Props.offRoad)
// distance (m) beyond which a furniture type is hidden (per-instance culling in the BatchedMesh)
const CULL = {
  cobra: 800, cobraRes: 650, pathOfGold: 700, doubleGlobe: 600, acorn: 400, mastPole: 700, mastArm: 700, pedPole: 550,
  sigHead: 480, pedHead: 260, signPost: 380, hydrant: 220, bollard: 200, trashCan: 230, bench: 230, bikeRack: 170,
  newsBox: 190, mailbox: 220, meter: 160, shelter: 480, utilityPole: 1000, utilityPoleTx: 1000, planter: 260,
  aframe: 150, cafeSet: 180, pot: 200, busStopPole: 380, lotLight: 600, newsstand: 400, sidewalkShed: 500, transitShelter: 480,
  treeGrate: 120, wheeledBin: 200, curbMailbox: 170, wireSpan: 420, rubbishBags: 180, barricade: 220, bikeDock: 220,
};
// The kit's levels (StreetKit.js): PX is 1.5 px at the city camera (62 degrees over 1440 px). A level gives way to the
// next well past where the two differ by less than that (near and mid within 6 cm: 53 m; mid and far within 20 cm:
// 177 m; the desktop tier has the triangles), and a piece is not drawn where it would be thinner (kitCull).
const PX = (1.5 * 62 * Math.PI) / 180 / 1440;
const LOD = { near: 0.06 / PX, mid: 0.2 / PX };
const NEAR = { utilityPole: 0.7, utilityPoleTx: 0.7 }; // a share of LOD.near: the hardware that differs sits 10 m up, thin against the sky, and a street has a line of them
// The kit's far signal and pedestrian heads are solid out to their visors' and hood's mouths (0.37 and 0.6 m in front),
// over the lenses Props lights (at the near and mid levels' 0.15 and 0.53 m): from just inside the mid -> far switch
// (culling lags the camera by up to 4 m) the lens discs move 0.25 m forward, onto the far housing's face, and win its
// depth by four steps of the depth buffer at any range. Out there a lens is smaller than a pixel, which TAA's clamp
// takes out: a disc is drawn at least 2 px across (uLensPx: the view's pixel at 1 m), a lit signal's glare.
function farLenses(mesh) {
  const m = mesh.material, uLensPx = { value: 0 }, size = new THREE.Vector2();
  m.polygonOffset = true; m.polygonOffsetUnits = -4;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uLensPx = uLensPx;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uLensPx;').replace('#include <begin_vertex>', `#include <begin_vertex>
	float lensD = distance( ( modelMatrix * instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz, cameraPosition );
	transformed.xy *= max( 1.0, lensD * uLensPx / ( 0.105 * length( instanceMatrix[ 0 ].xyz ) ) );
	if ( lensD > ${(0.95 * LOD.mid).toFixed(1)} ) transformed.z -= 0.25;`);
  };
  mesh.onBeforeRender = (r, s, cam) => {
    const t = r.getRenderTarget();
    uLensPx.value = cam.isPerspectiveCamera ? 2 * Math.tan((cam.fov * Math.PI) / 360) / (t ? t.height : r.getDrawingBufferSize(size).y) : 0;
  };
}
/** lensReach (a phone): a drawn copy of the lenses, filled with the near ones by updateCulling; bulbs stays, hidden. */
function lensReach(P, bulbs) {
  if (!P.lensReach || !bulbs.instanceColor) return false;
  const N = P.lensNear = new THREE.InstancedMesh(bulbs.geometry, bulbs.material, bulbs.count);
  N.instanceColor = bulbs.instanceColor.clone(); N.count = 0; N.frustumCulled = false; N.name = 'signal-lenses';
  N.onBeforeRender = bulbs.onBeforeRender; // the kit's far lenses (farLenses)
  P._lensAt = new Int32Array(bulbs.count).fill(-1); bulbs.visible = false;
  return true;
}

/**
 * The view's lenses alone in the drawn copy (OcclusionCuller.lists): a head's in the frustum and not hidden behind the
 * buildings, by the camera's pose; the copy goes to the GPU when other heads are in sight.
 */
function lensesInSight(P, occlusion) {
  const B = P.bulbs;
  if (!B || !B.instanceColor) return null;
  if (!P.lensNear) { P.lensReach = Infinity; lensReach(P, B); P.group.add(P.lensNear); }
  const M = B.instanceMatrix.array, units = [], junctions = []; // a head's lenses, a pedestrian's one: round which, the first, how many; a junction's: x, y, z, radius, past its last unit
  for (const s of P.signals) {
    const u0 = units.length;
    for (const h of s.heads) units.push(h.idx[1], h.idx[0], 3);
    for (const p of s.peds) units.push(p.idx, p.idx, 1);
    const box = new THREE.Box3(), ball = new THREE.Sphere();
    for (let u = u0; u < units.length; u += 3) box.expandByPoint(_p.set(M[units[u] * 16 + 12], M[units[u] * 16 + 13], M[units[u] * 16 + 14]));
    if (units.length > u0) { box.getBoundingSphere(ball); junctions.push(ball.center.x, ball.center.y, ball.center.z, ball.radius, units.length); }
  }
  const U = Int32Array.from(units), J = Float64Array.from(junctions), N = P.lensNear, planes = new Float64Array(24), pose = new Pose(), near2 = P.lensReach ** 2, at = P._lensAt;
  const seen = new Uint8Array(units.length / 3);
  let list = new Int32Array(B.count), was = new Int32Array(B.count), drawn = -1;
  P.lensView = {
    prepare(renderer, camera) {
      if (pose.same(camera)) return;
      pose.set(camera, planes);
      const E = camera.matrixWorld.elements, occ = occlusion.ready(camera) ? occlusion : null;
      let n = 0;
      for (let u = 0, j = 0, end = 0; u < U.length; u += 3) {
        if (u === end) { // the next junction, all of it beside the view: on to the one after
          end = J[j + 4];
          const r = J[j + 3] + 1 + 0.004 * Math.hypot(J[j] - E[12], J[j + 2] - E[14]);
          let on = true;
          for (let p = 0; p < 24 && on; p += 4) on = planes[p] * J[j] + planes[p + 1] * J[j + 1] + planes[p + 2] * J[j + 2] + planes[p + 3] >= -r;
          j += 5;
          if (!on) { u = end - 3; continue; }
        }
        const o = U[u] * 16, x = M[o + 12], y = M[o + 13], z = M[o + 14], d2 = (x - E[12]) ** 2 + (z - E[14]) ** 2;
        if (d2 > near2) continue;
        const r = 1 + 0.004 * Math.sqrt(d2); // (a far disc is drawn at least two pixels across: farLenses)
        let on = true;
        for (let p = 0; p < 24 && on; p += 4) on = planes[p] * x + planes[p + 1] * y + planes[p + 2] * z + planes[p + 3] >= -r;
        if (!on) continue;
        if (occ && occ.asks(seen, u / 3)) { if (occ.hidesSphere(x, y, z, r)) { seen[u / 3] = 0; continue; } seen[u / 3] = 1; }
        for (let i = U[u + 1], e = i + U[u + 2]; i < e; i++) list[n++] = i;
      }
      let same = n === drawn;
      for (let k = 0; k < n && same; k++) same = list[k] === was[k];
      if (same) return;
      for (let k = 0; k < drawn; k++) at[was[k]] = -1;
      const C = B.instanceColor.array, m = N.instanceMatrix.array, c = N.instanceColor.array;
      for (let k = 0; k < n; k++) {
        const i = list[k];
        at[i] = k;
        for (let e = 0; e < 16; e++) m[k * 16 + e] = M[i * 16 + e];
        for (let e = 0; e < 3; e++) c[k * 3 + e] = C[i * 3 + e];
      }
      [list, was] = [was, list]; N.count = drawn = n;
      for (const [a, w] of [[N.instanceMatrix, 16], [N.instanceColor, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, n) * w); a.needsUpdate = true; }
    },
  };
  return P.lensView;
}

/** A kit piece's draw distance: its type's (CULL x reach), less where its second-largest size falls under 1.5 px; a sign post and a mast arm go as far as what they carry. */
function kitCull(type, meta, reach = 1) {
  const c = (CULL[type] || 300) * reach, e = meta.max.map((v, i) => v - meta.min[i]).sort((a, b) => b - a);
  return type === 'signPost' || type === 'mastArm' ? c : Math.min(c, e[1] / PX);
}
const CHAIR_COLS = [0x1d4d3a, 0x161616, 0x8a1c1c, 0x2a3f6b, 0x7a7d80, 0x4b3621];
const BOARD_COLS = [0x1b1b1b, 0x5a3a22, 0x24452f, 0x7a1f1f, 0x1f3354];
const RANK = { motorway: 6, trunk: 5, primary: 4, secondary: 3, tertiary: 2, unclassified: 1, residential: 1, road: 1, living_street: 0 };
const PARK_CAP = 10;        // parked cars at most in a 256 m square (a cap per map filled the map's first roads only)
const PARKED = [['sedan', 0.34], ['hatchback', 0.18], ['suv', 0.27], ['pickup', 0.08], ['minivan', 0.08], ['taxi', 0.01], ['police_sedan', 0.004]];
const HYDRANT_TOPS = [[0xf2f2ee, 0.35], [0x1f4fa8, 0.25], [0xc62026, 0.18], [0x161616, 0.12], [0xe8b81e, 0.1]];
const NEWS_COLS = [0xc62026, 0x1f4fa8, 0xe8b81e, 0xf2f2ee, 0x1d6b3a, 0x161616, 0x2c8fc9];
const POSTERS = ['poster0', 'poster1', 'poster2', 'poster3', 'poster4', 'poster5'];

/** Instances of one furniture type, collected before the BatchedMesh is built. */
class FurnitureSet {
  constructor() { this.types = new Map(); this.n = 0; }
  add(type, x, y, z, yaw = 0, o = null) {
    let L = this.types.get(type); if (!L) { L = []; this.types.set(type, L); }
    L.push({ x, y, z, yaw, o }); this.n++;
  }
  count(type) { const L = this.types.get(type); return L ? L.length : 0; }
}

const roadRule = (v, dflt) => (typeof v === 'function' ? v : v instanceof RegExp ? (name) => v.test(name) : () => dflt);

export class Props {
  constructor({ net, raster, colliders, data, isLand, groundAt, seed = 7, streets = null, signStyle = null, trees = null, lights = null, skipLamps = null, reach = 1, lensReach = 0, kit = null, city = null, lots = null, plant = null, bedded = null, covers = true, reserve = null, clearOf = null }) {
    this.reserve = reserve; this.clearOf = clearOf; // (clearOf: a StreetKit KeepOut no car parks in, the street life's ground)
    this.covers = covers; // false: no manhole or storm-drain decals (MapWorld: RoadPieces.js places covers and inlets)
    this.kit = kit; this.city = city; this.look = kit ? streetLook(city) : {}; // the city's look with the kit (StreetKit.js LOOKS)
    this.lots = lots || []; // car parks laid out in bays (MapWorld world.lots, Ground.js layoutLot): the kit's lot pieces keep off them
    this.net = net; this.raster = raster; this.colliders = colliders; this.data = data; this.isLand = isLand;
    this.gy = groundAt || (() => 0);
    this.seed = seed;
    const S = streets || {};
    this.streets = {
      lampStyle: typeof S.lampStyle === 'function' ? S.lampStyle : () => null,
      featureLamps: (S.featureLamps || []).filter((f) => f && f.road && f.style),
      boulevard: roadRule(S.boulevard, false), promenade: roadRule(S.promenade, false), utilityPoles: roadRule(S.utilityPoles, true),
      parkingMeters: roadRule(S.parkingMeters, true),
      startClearance: Math.max(0, S.startClearance || 0),
    };
    this.signStyle = signStyle; this.treeOpts = { ...trees, reach }; this.plant = plant || []; this.bedded = bedded;
    this.reach = reach; // furniture, sign, decal and parked-car near distances times this (MapWorld `reach`)
    this.lensReach = lensReach;
    this.lightOpts = lights;
    this.skipLamps = skipLamps || (() => false);
    this.rnd = mulberry32(seed);
    this.group = new THREE.Group();
    this.group.name = 'props';
    this.boxes = []; // the planters and pots, for a plant sheet's shrubs in them: [x, z, the rim's height]
    this.lampHeads = [];      // [x,y,z,gain?], relative to a 260 cd street lamp
    this.signals = [];        // {heads:[{idx:[r,y,g], group}], peds:[{idx, group}], offset, state}
    this.pointLights = [];
    this._cull = new LevelClock(kit ? 0.25 : 0.5, kit ? 4 : 6); // throttles updateCulling to camera movement
    this.counts = {};
    this.F = new FurnitureSet();
    this.panels = [];         // sign faces: {x,y,z,yaw,w,h,a,b,glow,pitch}
    this.decals = [];         // road decals: {x,y,z,yaw,w,h,a,nrm}
    this.shelterMats = [];
  }

  /** Give the browser a chance to handle input between tree atlas rows. */
  async buildLater() {
    const views = await prepareTreeViews(this.treeOpts, TREE_SEED);
    await nextTask();
    return this.build(views);
  }

  /** @param {Awaited<ReturnType<typeof prepareTreeViews>>} [views] */
  build(views = null) {
    this.grid = new PointGrid(8);
    if (this.kit) this.keep = crossingZones(this.net); // kept clear: crossings, then bus boarding strips (tryShelter)
    // an elevated railway (city.json `el`, built by the game): its girders and the cross girders of its bents span the
    // street under it out to the kerbs, the lowest steel about 4 m up; a band EL_REACH m each side of a track
    this.elHash = new SegmentHash(16);
    for (const t of this.data.el || []) for (let i = 0; t.p && i < t.p.length - 1; i++) {
      const [ax, az] = t.p[i], [bx, bz] = t.p[i + 1];
      this.elHash.add({ ax, az, bx, bz, ha: this.gy(ax, az) + 4, hb: this.gy(bx, bz) + 4, hw: EL_REACH });
    }
    this.buildStreetLights();
    this.buildSignals();
    const c0 = this.colliders.count || 0;
    this.buildTrees(views);
    // tree trunks (trees.js registers kind-2 colliders): signs / meters keep clear of them
    this.treeGrid = new PointGrid(8);
    if (this.colliders.scan) this.colliders.scan(c0, (x0, _, x1, __, z0, z1, kind) => { if (kind === 2) this.treeGrid.add((x0 + x1) / 2, (z0 + z1) / 2); });
    this.poleGrid = new PointGrid(8);
    for (const p of this._sigPolePts || []) { this.grid.add(p[0], p[1]); this.poleGrid.add(p[0], p[1]); }
    this.buildParkedCars();
    this.buildFeatureLamps();
    this.buildStreetFurniture();
    this.buildFrontage();
    // every tree's trunk (treeGrid: only those with a collider), for the poles and kerb pieces and then the freeways' walls (Corridor.js)
    if (this.look.wires || this.look.kerbs) this.trunks = trunkGrid((this.trees && this.trees.placements) || []);
    this.buildUtilityPoles();
    this.buildPlazaFurniture();
    if (this.kit) this.counts.streetKit = dressStreets(this);
    if (this.look.kerbs) { homeKerbs(this); arterialKerbs(this); utilityMarks(this); }
    if (this.trees && this.trees.plant) { // hedges, beds and grasses by rule (Planting.js), for the species sets that wear a plant sheet
      const P = this.treeOpts.plants || {}, paved = pavedAt(this.data.plazas);
      this.trees.plant(placePlanting({ raster: this.raster, net: this.net, grassAt: P.grassAt || (() => null), free: P.free || undefined, isLand: this.isLand || undefined, buildings: this.data.buildings, parks: this.data.parks, waters: this.data.water, paved, trees: this.trees.placements, planters: this.boxes }), (x, z) => this.rasterFree(x, z, 0.5, RBIT.SIDEWALK | RBIT.ROAD | RBIT.SERVICE) && !paved(x, z));
    }
    this.boxes = null;
    this.finishFurniture();
    this.buildPointLights();
    return this.group;
  }

  /**
   * Let go of what only placement reads: the point grids, the kerb and rail hashes, the crossings kept clear, the
   * furniture, panel and decal lists (their meshes hold them), the bare ground's trees. build() and a game's dressing
   * read them (night New York's street kit); MapWorld calls this at its first update (Atlanta: about 25 MB).
   */
  dropPlacement() {
    this.grid = this.trunks = this.treeGrid = this.poleGrid = this.kerbHash = this.elHash = this.keep = this.F = this._sigPolePts = null;
    this.panels = this.decals = this.plant = this.bedded = this.lots = null;
  }

  /** MapWorld.trimMemory: the furniture stands where it is: its matrices and colours leave the heap at their upload (CulledBatch.js settle). */
  trim() {
    const F = this.furniture;
    if (!F) return;
    const of = new Int32Array(F.n), pane = new Int32Array(F.n);
    for (let i = 0; i < F.n; i++) { of[F.ids[i]] = F.ty[i]; if (F.cid[i] >= 0) pane[F.cid[i]] = F.ty[i]; }
    F.mesh.settle((id) => F.lv[of[id]].g);
    if (F.glass) F.glass.settle((id) => F.lv[pane[id]].c);
    for (let i = 0; i < F.n; i++) { F.mesh.setVisibleAt(F.ids[i], false); if (F.cid[i] >= 0) F.glass.setVisibleAt(F.cid[i], false); } // (updateCulling shows the near ones; every piece on once would size the draw lists for the whole map)
    F.vis.fill(-2); this._cull.t = 0; // (those an update showed before this too: none of them is on now)
  }

  rasterFree(x, z, r, bits) { return !this.raster || !this.raster.any(x, z, r, bits); }

  /**
   * How far (m) (x, z) lies inside a street's carriageway, or 0: its table half width from the centre line, round the
   * outside of a bend but square at the street's ends, where its ribbon stops (segHash runs each piece on past its ends
   * over the corner walks of a junction or a change of width). Ground streets, not service roads.
   */
  intoRoad(x, z) {
    if (!this.kerbHash) {
      this.kerbHash = new SegmentHash(16);
      for (const R of this.net.list) if (!R.bridge && !R.st.minor && R.st.base !== 'service') for (let i = 0, n = R.pts.length - 1; i < n; i++) {
        const [ax, az] = R.pts[i], [bx, bz] = R.pts[i + 1];
        this.kerbHash.add({ ax, az, bx, bz, hw: R.st.hw, ext: R.st.hw, a0: i === 0, b1: i === n - 1 });
      }
    }
    let m = 0;
    this.kerbHash.forEachNear(x, z, 0, (sg) => {
      const dx = sg.bx - sg.ax, dz = sg.bz - sg.az, u = ((x - sg.ax) * dx + (z - sg.az) * dz) / (dx * dx + dz * dz);
      if ((u < 0 && sg.a0) || (u > 1 && sg.b1)) return;
      const t = u < 0 ? 0 : u > 1 ? 1 : u;
      m = Math.max(m, sg.hw - Math.hypot(sg.ax + dx * t - x, sg.az + dz * t - z));
    });
    return m;
  }
  /** Standard 1.11: collider boxes [minX, minZ, maxX, maxZ] on the ground keep off the carriageway, no corner KERB_REACH m into it. */
  offRoad(B) { return B.every(([x0, z0, x1, z1]) => Math.max(this.intoRoad(x0, z0), this.intoRoad(x0, z1), this.intoRoad(x1, z0), this.intoRoad(x1, z1)) < KERB_REACH); }

  /** A bridge deck or (with `rail`) an elevated railway or a track's deck within `pad` m of (x, z) lower than `reach` m over the ground: something that tall would stand in it (standard section 2 rule 7). */
  underDeck(x, z, pad, reach, rail = true) {
    let hit = false;
    const low = (s, t) => { if (s.ha + (s.hb - s.ha) * t < this.gy(x, z) + reach) hit = true; };
    if (this.net && this.net.deckHash) this.net.deckHash.forEachNear(x, z, pad, low);
    if (rail && this.elHash) this.elHash.forEachNear(x, z, pad, low);
    if (rail && this.net && this.net.railDeckHash) this.net.railDeckHash.forEachNear(x, z, pad, low);
    return hit;
  }

  // -------------------------------------------------------------- street lights
  buildStreetLights() {
    const P = [];
    for (const R of this.net.list) {
      const st = R.st;
      if (R.filler || st.minor || this.skipLamps(st)) continue;
      const name = R.name || '';
      const style = R.bridge ? 'cobra' : this.streets.lampStyle(name, R)
        || (/^(primary|secondary|tertiary|trunk|motorway)$/.test(st.base) ? 'cobra' : 'cobraRes');
      if (R.bridge) {
        if (!/^(motorway|trunk)/.test(st.cls)) continue;
        for (let s = 20, k = 0; s < R.pp.L - 5; s += 42, k++) {
          const [x, z, dx, dz, si, t] = samplePolyline(R.pts, R.pp, s);
          const h = R.hs[si] + (R.hs[si + 1] - R.hs[si]) * t;
          const g = R.hg ? R.hg[si] + (R.hg[si + 1] - R.hg[si]) * t : 0;
          if (h - g < 3) continue;
          const side = k % 2 ? 1 : -1, off = (R.edge ? R.edge(s, side) : st.hw) + BRIDGE.barrier[0] / 2; // on the barrier, past an extra lane
          // a deck overhead (the Bay Bridge lower deck): no 9 m pole through it (bridge.js hangs ceiling lamps)
          let roof = false;
          this.net.deckHash.forEachNear(x - dz * off * side, z + dx * off * side, 0.5, (sg, tt) => { if (sg.ha + (sg.hb - sg.ha) * tt > h + 2.5) roof = true; });
          if (roof) continue;
          P.push([x - dz * off * side, h + BRIDGE.barrier[1], z + dx * off * side, dz * side, -dx * side, true, style]);
        }
        continue;
      }
      if (!st.sidewalk && st.markings !== 2) continue;
      const spacing = st.sidewalk ? 30 : 45;
      for (const side of [-1, 1]) {
        for (let s = side > 0 ? 8 : 23; s < R.pp.L - 3; s += spacing) {
          const [di, ri] = distToInt(R.ints, s), clr = this.kit ? 4.6 : 2; // kit: past the crosswalk's landing
          let ss = s;
          if (di < ri + clr) ss = s + (ri + clr - di) + 0.5;
          if (ss > R.pp.L - 2) continue;
          const [x, z, dx, dz] = samplePolyline(R.pts, R.pp, ss);
          const off = st.hw + (st.sidewalk ? 0.55 : 1.2);
          const px = x - dz * off * side, pz = z + dx * off * side;
          if (!this.rasterFree(px, pz, 0.6, RBIT.BUILDING | RBIT.ROAD | RBIT.WATER) || (this.kit && !this.rasterFree(px, pz, 1.2, RBIT.SERVICE)) || !this.offRoad(square(px, pz, 0.22))) continue; // the kit: off driveways
          if (this.grid.near(px, pz, 12) || this.underDeck(px, pz, 1, 11)) continue; // a 9 m pole and its head under a deck
          this.grid.add(px, pz);
          // arm points toward the carriageway
          P.push([px, this.gy(px, pz) + 0.17, pz, dz * side, -dx * side, false, style]);
        }
      }
    }
    const n = P.length;
    this.counts.lamps = n;
    const styles = {};
    for (const p of P) {
      const style = p[6];
      styles[style] = (styles[style] || 0) + 1;
      // cobra arms reach over the road; a twin-globe crossarm (alongKerb) runs along the kerb
      const yaw = FURNITURE_META[style] && FURNITURE_META[style].alongKerb ? yawX(-p[4], p[3]) : yawX(p[3], p[4]);
      this.F.add(style, p[0], p[1], p[2], yaw);
      const L = FURNITURE_META[style].light, [lx, lz] = rotXZ(yaw, L[0], L[2]);
      this.lampHeads.push([p[0] + lx, p[1] + L[1], p[2] + lz]);
      if (!p[5]) this.colliders.add(p[0] - 0.22, p[1] - 0.2, p[0] + 0.22, p[1] + 8, p[2] - 0.22, p[2] + 0.22, 3);
    }
    this.counts.lampStyles = styles;
  }

  /**
   * Extra lamp standards (streets.featureLamps: [{ road, style, step }]) along streets whose split carriageways
   * defeat the generic pass (e.g. a grand boulevard's ornate standards).
   */
  buildFeatureLamps() {
    const rules = this.streets.featureLamps;
    if (!rules.length) return;
    const lampGrid = new PointGrid(16);
    for (const h of this.lampHeads) lampGrid.add(h[0], h[2]);
    for (const rule of rules) this.buildFeatureLampRule(rule, lampGrid);
  }
  buildFeatureLampRule(rule, lampGrid) {
    const match = roadRule(rule.road, false), style = rule.style, step = rule.step || 28;
    const meta = FURNITURE_META[style] || FURNITURE_META.pathOfGold;
    let n = 0;
    for (const R of this.net.list) {
      const st = R.st;
      if (R.filler || R.bridge || st.minor || !match(R.name || '', R)) continue;
      for (const side of [-1, 1]) for (let s = side > 0 ? 6 : 20; s < R.pp.L - 3; s += step) {
        const [di, ri] = distToInt(R.ints, s);
        if (di < ri + (this.kit ? 4.6 : 2)) continue;
        const [x, z, dx, dz] = samplePolyline(R.pts, R.pp, s);
        for (const off of [st.hw + 0.55, st.hw + 1.1, st.hw + 1.8]) {
          const px = x - dz * off * side, pz = z + dx * off * side;
          if (lampGrid.near(px, pz, 14) || !this.spot(px, pz, 0.5, 1.2, false) || this.underDeck(px, pz, 1, 8)) continue;
          if (this.raster && this.raster.any(px, pz, 0.4, RBIT.ROAD | RBIT.SERVICE)) continue;
          const y = this.baseY(px, pz);
          this.F.add(style, px, y, pz, yawX(dz * side, -dx * side));
          this.lampHeads.push([px, y + meta.light[1], pz]);
          lampGrid.add(px, pz); this.grid.add(px, pz);
          this.colliders.add(px - 0.3, y - 0.2, px + 0.3, y + 7.5, pz - 0.3, pz + 0.3, 3);
          n++;
          break;
        }
      }
    }
    this.counts.lamps += n; this.counts.lampStyles[style] = (this.counts.lampStyles[style] || 0) + n;
  }

  // -------------------------------------------------------------- traffic signals
  // One signal per junction: the map's signal nodes within 22 m of each other (a junction's nodes and stop lines) are
  // clustered and its two crossing roads read from the road segments within 3 m of them. A road that is a pair of
  // one-way carriageways (a divided road) counts whole (roadSpan): the junction is one box over both crossings, the
  // poles stand at its outer corners and the traffic (TrafficSim.buildSignalInfos) gives every node in it the one signal.
  buildSignals() {
    const pts = (this.data.signals || []).filter((p) => p && isFinite(p[0]) && isFinite(p[1]));
    const clusters = [];
    for (const p of pts) {
      let c = clusters.find((c) => (c.x - p[0]) ** 2 + (c.z - p[1]) ** 2 < 22 * 22);
      if (c) { c.n++; c.x += (p[0] - c.x) / c.n; c.z += (p[1] - c.z) / c.n; c.pts.push(p); }
      else clusters.push({ x: p[0], z: p[1], n: 1, pts: [p] });
    }
    this.sigGrid = new PointGrid(32);
    for (const p of pts) this.sigGrid.add(p[0], p[1]);
    this._sigPolePts = [];
    const heads = [], peds = [];
    let divided = 0;
    for (const c of clusters) {
      const found = [];
      for (const p of c.pts) {
        this.net.segHash.forEachNear(p[0], p[1], 3, (seg) => {
          const R = seg.road;
          if (!R || R.st.minor || R.st.base === 'service') return;
          const dx = seg.bx - seg.ax, dz = seg.bz - seg.az, L = Math.hypot(dx, dz) || 1;
          found.push({ R, hw: R.st.hw, dir: [dx / L, dz / L], ow: R.st.oneway, seg, name: (R.r && R.r.n) || '' });
        });
      }
      if (!found.length) continue;
      found.sort((a, b) => b.hw - a.hw);
      const A0 = found[0], B0 = found.find((f) => Math.abs(f.dir[0] * A0.dir[0] + f.dir[1] * A0.dir[1]) < 0.8);
      if (!B0) continue;
      const c0 = lineIntersect(A0.seg, B0.seg) || [c.x, c.z];
      if ((c0[0] - c.x) ** 2 + (c0[1] - c.z) ** 2 > 30 * 30) continue;
      // each road whole: a divided road's other carriageway is found beside the crossing (40 m round it)
      const near = [];
      this.net.segHash.forEachNear(c0[0], c0[1], 40, (seg) => { const st = seg.road && seg.road.st; if (!seg.zone && st && st.oneway && !st.minor && st.base !== 'service') near.push(seg); });
      const A = roadSpan(A0, near), B = roadSpan(B0, near);
      // junction centre: intersection of the two centre lines
      const cen = lineIntersect(A.seg, B.seg) || c0;
      // the signal nodes of a divided road's two crossings may cluster apart: the second makes no second signal
      if (this.signals.some((s) => inBox(s, cen[0], cen[1]))) continue;
      if (A.pair || B.pair) divided++;
      // the junction for the traffic: its centre, the roads' directions (the phase groups) and half widths (its box)
      const sig = { heads: [], peds: [], offset: this.rnd() * 60, state: -1, ped: -1, x: cen[0], z: cen[1], a: A.dir, b: B.dir, ha: A.hw, hb: B.hw };
      this.sigGrid.add(cen[0], cen[1]);
      const addPole = (road, other, sgn, group) => {
        // pole on the far-right corner for traffic travelling sgn*dir along `road`
        const f = [road.dir[0] * sgn, road.dir[1] * sgn], r = [-f[1], f[0]];
        const px = cen[0] + r[0] * (road.hw + 0.8) + f[0] * (other.hw + 1.2);
        const pz = cen[1] + r[1] * (road.hw + 0.8) + f[1] * (other.hw + 1.2);
        // never on a carriageway: a third road through the junction (a diagonal avenue) or a wider piece of the
        // crossing street can put the computed corner inside the asphalt, where the pole would block traffic
        if (!this.rasterFree(px, pz, 0.3, RBIT.BUILDING | RBIT.WATER) || !this.rasterFree(px, pz, 0.45, RBIT.ROAD | RBIT.SERVICE) || !this.offRoad(square(px, pz, 0.3))) return;
        const by = this.gy(px, pz) + 0.17; // pole base (sidewalk top)
        this._sigPolePts.push([px, pz, by, 0]);
        const armLen = Math.max(2.5, Math.min(road.arm, 11));
        const armYaw = yawX(-r[0], -r[1]), face = [-f[0], -f[1]];
        // a mast (7 m, its arm across the approach) only where no road deck passes low over pole or arm (standard 2, rule 7),
        // and not in a city whose signals stand on the corner poles (Chicago's)
        const mast = armLen >= 6 && this.look.signals !== 'post' && !this.underDeck(px, pz, 1, 9, false) && !this.underDeck(px - r[0] * armLen, pz - r[1] * armLen, 1, 9, false);
        this._sigPolePts[this._sigPolePts.length - 1][3] = mast ? 0.2 : 0.1; // pole radius at blade height
        if (mast) { // mast arm over wide approaches, heads hung above each lane group
          this.F.add('mastPole', px, by, pz, armYaw);
          this.F.add('mastArm', px, by + 6.3, pz, armYaw, { sx: armLen });
          this.colliders.add(px - 0.3, by - 0.2, px + 0.3, by + 7.0, pz - 0.3, pz + 0.3, 3);
          const nh = Math.max(1, Math.min(3, Math.round(armLen / 3.4)));
          for (let k = 0; k < nh; k++) {
            const d = armLen - 0.6 - k * 3.3;
            if (d < 1) break;
            heads.push({ x: px - r[0] * d, z: pz - r[1] * d, y: by + 6.2, face, group, sig });
          }
          heads.push({ x: px - r[0] * 0.5, z: pz - r[1] * 0.5, y: by + 4.6, face, group, sig }); // near-side pole head
          if (other.name && armLen >= 5) { // internally lit street-name sign (cross street) on the arm
            const d = Math.min(2.4, armLen * 0.4);
            this.panels.push({ x: px - r[0] * d, y: by + 6.3 + 0.36, z: pz - r[1] * d, yaw: yawFace(face[0], face[1]), w: 2.1, h: 0.4, a: 'name:' + other.name, b: 'name:' + other.name, glow: 1 });
          }
        } else { // pedestal pole with a side-mounted head
          this.F.add('pedPole', px, by, pz, armYaw);
          this.colliders.add(px - 0.2, by - 0.2, px + 0.2, by + 4.7, pz - 0.2, pz + 0.2, 3);
          heads.push({ x: px - r[0] * 0.46, z: pz - r[1] * 0.46, y: by + 4.45, face, group, sig });
          // a city's corner posts (no mast arms) carry a second head, for the crossing street's traffic that has this
          // corner on its far left: two heads on every approach
          if (this.look.signals === 'post' && !(other.ow && r[0] * other.dir[0] + r[1] * other.dir[1] < 0)) heads.push({ x: px - f[0] * 0.6, z: pz - f[1] * 0.6, y: by + 4.45, face: [-r[0], -r[1]], group: 1 - group, sig });
        }
        // pedestrian heads for the two crosswalks at this corner: across `road` (walk with `other`), across `other`
        peds.push({ x: px, y: by, z: pz, face: [-r[0], -r[1]], group: 1 - group, sig });
        peds.push({ x: px, y: by, z: pz, face, group, sig });
      };
      addPole(A, B, 1, 0); addPole(A, B, -1, 0); addPole(B, A, 1, 1); addPole(B, A, -1, 1);
      this.signals.push(sig);
    }
    this.counts.signals = this.signals.length; this.counts.signalsDivided = divided;
    if (!heads.length) return;
    for (const h of heads) this.F.add('sigHead', h.x, h.y, h.z, yawNegZ(h.face[0], h.face[1]));
    for (const p of peds) this.F.add('pedHead', p.x, p.y, p.z, yawNegZ(p.face[0], p.face[1]));
    const bulbGeo = new THREE.CircleGeometry(0.105, 8).rotateY(Math.PI);
    const lz = this.kit ? 0.152 : 0.128, ls = this.kit ? 1.33 : 1, pz = this.kit ? 0.537 : 0.525; // the kit's lenses: 0.15 m, out to 0.147 m (near level's domes), the hand's to 0.53
    this.bulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const bulbs = new THREE.InstancedMesh(bulbGeo, this.bulbMat, heads.length * 3 + peds.length);
    if (this.kit) farLenses(bulbs);
    bulbs.name = 'signal-lenses';
    const off = new THREE.Color(0.025, 0.025, 0.025);
    let bi = 0;
    for (const h of heads) {
      const yaw = yawNegZ(h.face[0], h.face[1]);
      const idx = [];
      for (let k = 0; k < 3; k++) {
        setTRS(bulbs, bi, h.x + h.face[0] * lz, h.y - 0.6 + 0.335 * (1 - k), h.z + h.face[1] * lz, yaw, ls, ls, 1);
        bulbs.setColorAt(bi, off);
        idx.push(bi++);
      }
      h.sig.heads.push({ idx, group: h.group });
    }
    for (const p of peds) {
      setTRS(bulbs, bi, p.x + p.face[0] * pz, p.y + 2.75, p.z + p.face[1] * pz, yawNegZ(p.face[0], p.face[1]), 1.2, 1.2, 1);
      bulbs.setColorAt(bi, off);
      p.sig.peds.push({ idx: bi++, group: p.group });
    }
    this.bulbs = bulbs;
    bulbs.instanceMatrix.needsUpdate = true; bulbs.computeBoundingSphere(); bulbs.castShadow = false;
    if (bulbs.instanceColor) bulbs.instanceColor.needsUpdate = true;
    this.group.add(bulbs);
    if (lensReach(this, bulbs)) this.group.add(this.lensNear);
    this.counts.signalHeads = heads.length; this.counts.pedHeads = peds.length;
    this._colors = {
      off: new THREE.Color(0.025, 0.025, 0.025),
      // as bright as the film curve (ACES) keeps a colour: three times this, and every lamp in the sun was white
      red: new THREE.Color(1.5, 0.05, 0.02), yellow: new THREE.Color(1.35, 0.55, 0.01), green: new THREE.Color(0.02, 0.95, 0.24),
      walk: new THREE.Color(0.9, 0.95, 0.9), dont: new THREE.Color(1.1, 0.31, 0.01),
    };
  }

  updateSignals(time) {
    if (!this.bulbs) return;
    const C = this._colors;
    let dirty = false;
    for (const s of this.signals) {
      const t = (time + s.offset) % 40;
      // 0..16 A green, 16..19 A yellow, 19..20 all red, 20..36 B green, 36..39 B yellow, 39..40 all red
      const st = t < 16 ? 0 : t < 19 ? 1 : t < 20 ? 2 : t < 36 ? 3 : t < 39 ? 4 : 5;
      if (st !== s.state) {
        s.state = st; dirty = true;
        for (const h of s.heads) {
          const a = h.group === 0;
          let light; // 0 red 1 yellow 2 green
          if (st === 0) light = a ? 2 : 0; else if (st === 1) light = a ? 1 : 0; else if (st === 3) light = a ? 0 : 2;
          else if (st === 4) light = a ? 0 : 1; else light = 0;
          this._lens(h.idx[0], light === 0 ? C.red : C.off);
          this._lens(h.idx[1], light === 1 ? C.yellow : C.off);
          this._lens(h.idx[2], light === 2 ? C.green : C.off);
        }
      }
      // pedestrians walk with their parallel traffic: WALK, then flashing hand until the green ends
      const blink = Math.floor(t * 2) % 2 ? 1 : 2;
      const pa = t < 7 ? 0 : t < 16 ? blink : 1, pb = t >= 20 && t < 27 ? 0 : t >= 27 && t < 36 ? blink : 1;
      const key = pa * 3 + pb;
      if (key !== s.ped && s.peds.length) {
        s.ped = key; dirty = true;
        for (const p of s.peds) { const v = p.group === 0 ? pa : pb; this._lens(p.idx, v === 0 ? C.walk : v === 1 ? C.dont : C.off); }
      }
    }
    if (dirty && this.bulbs.instanceColor) this.bulbs.instanceColor.needsUpdate = true;
    if (dirty && this.lensNear) this.lensNear.instanceColor.needsUpdate = true;
  }

  /** With an occlusion culler (MapWorld): what is hidden behind the buildings left out of the view. */
  occlude(occlusion) { const L = lensesInSight(this, occlusion); if (L) occlusion.lists.add(L); }

  /** Lens i's colour, in the drawn copy too while it is near (lensReach). */
  _lens(i, c) {
    this.bulbs.setColorAt(i, c);
    if (this.lensNear && this._lensAt[i] >= 0) this.lensNear.setColorAt(this._lensAt[i], c);
  }

  // -------------------------------------------------------------- trees
  /** @param {Awaited<ReturnType<typeof prepareTreeViews>>} [views] */
  buildTrees(views = null) {
    const T = []; // [x, z, scale, hue]
    const rnd = this.rnd;
    const blocked = RBIT.BUILDING | RBIT.ROAD | RBIT.WATER | RBIT.SERVICE;
    const tryAdd = (x, z, s, minGap = 4, kind = 'osm', ctx = null, own = null) => {
      if (!isFinite(x) || !isFinite(z)) return false;
      if (!this.rasterFree(x, z, 0.8, own ? RBIT.BUILDING | RBIT.WATER : blocked)) return false;
      if (this.raster && this.raster.any(x, z, 1.6, RBIT.BUILDING)) return false;
      if (this.grid.near(x, z, minGap)) return false;
      if (this.isLand && !this.isLand(x, z)) return false;
      if (this.underDeck(x, z, 3, 22)) return false; // no crown through a deck (trees up to ~20 m), no trunk on a deck's carriageway
      this.grid.add(x, z);
      T.push([x, z, s, own ? own[1] : rnd(), kind, ctx]);
      return true;
    };
    // Authored beds use the same map coordinates as trees. Leave them
    // out of the tree spacing and species draws so nearby trees keep their identity.
    const shrubs = [];
    // a freeway's beds: first (past the cap the last are left out), on ground the raster counts as road (their plan keeps
    // them off the paving), each tree with its own five draws: no other tree of the city changes for them
    if (this.bedded) {
      for (const [x, z, k, own] of this.bedded.trees) tryAdd(x, z, 0.75 + own[0] * 0.6, 5, 'park', { park: k, own }, own);
      for (const p of this.bedded.shrubs) if (this.rasterFree(p[0], p[1], 0.7, RBIT.BUILDING | RBIT.WATER)) shrubs.push(p);
    }
    for (const p of this.data.trees || []) if (p) {
      if (p[2] === 'shrub') {
        if (this.rasterFree(p[0], p[1], .7, blocked | RBIT.SIDEWALK)) shrubs.push(p);
      } else tryAdd(p[0], p[1], 0.8 + rnd() * 0.5, 2.5, 'osm', { road: null, park: p[2] });
    }
    // street trees
    for (const R of this.net.list) {
      const st = R.st;
      if (R.filler || R.bridge || st.minor || st.sidewalk < 2.5) continue;
      const prob = { residential: 0.85, living_street: 0.8, tertiary: 0.7, unclassified: 0.7, secondary: 0.55, primary: 0.4, trunk: 0.3 }[st.base] ?? 0;
      if (!prob) continue;
      for (const side of [-1, 1]) {
        if (rnd() > prob + 0.15) continue;
        for (let s = 5 + rnd() * 5; s < R.pp.L - 4; s += 8 + rnd() * 4) {
          if (rnd() > prob) continue;
          const [di, ri] = distToInt(R.ints, s);
          if (di < ri + 5) continue;
          const [x, z, dx, dz] = samplePolyline(R.pts, R.pp, s);
          const off = st.hw + 1.0;
          tryAdd(x - dz * off * side, z + dx * off * side, 0.7 + rnd() * 0.45, 4, 'street', { road: R.name || R.n || null, cls: st.base, side, dx, dz });
        }
      }
    }
    // parks
    const dens = { park: 1 / 110, garden: 1 / 90, wood: 1 / 30, forest: 1 / 30, scrub: 1 / 80, grass: 1 / 300, village_green: 1 / 200, recreation_ground: 1 / 250, common: 1 / 150, playground: 1 / 400, dog_park: 1 / 300 };
    for (const pk of this.data.parks || []) {
      if (!pk || !pk.p || pk.p.length < 3) continue;
      const d = dens[pk.k] ?? 1 / 200;
      const area = Math.abs(signedArea(pk.p));
      let n = Math.min(450, Math.floor(area * d));
      if (n < 1 && area > 60 && rnd() < area * d) n = 1;
      const bb = ringBounds(pk.p);
      for (let i = 0, tries = 0; i < n && tries < n * 6; tries++) {
        const x = bb.minX + rnd() * (bb.maxX - bb.minX), z = bb.minZ + rnd() * (bb.maxZ - bb.minZ);
        if (!pointInPoly(x, z, pk.p, pk.hl)) continue;
        if (this.raster && this.raster.any(x, z, 1.2, RBIT.SIDEWALK)) continue;
        if (tryAdd(x, z, 0.8 + rnd() * 0.7, 3.5, 'park', { park: pk.k || null })) i++;
      }
    }
    // the bare ground's trees (Verge.js, standard section 8): yards, campuses, grounds, woods on vacant land
    for (const [x, z, k] of this.plant) tryAdd(x, z, 0.75 + rnd() * 0.6, k === 'wood' ? 3 : 5, 'park', { park: k });
    // ---- rendering is delegated to trees.js (species, LOD, wind); placement stays here
    const placements = T.map(([x, z, s, hue, kind, ctx]) => ({ x, z, s, hue, kind, ctx }));
    this.trees = buildTreeMeshes(placements, { ...this.treeOpts, shrubs, groundAt: this.gy, colliders: this.colliders, seed: TREE_SEED }, views);
    this.counts.trees = this.trees.count;
    if (this.trees.group) this.group.add(this.trees.group);
  }

  // -------------------------------------------------------------- parked cars
  buildParkedCars() {
    const C = [], per = new Map(); // per: the cars in each 256 m square
    const rnd = this.rnd;
    for (const R of this.net.list) {
      const st = R.st;
      if (R.filler || R.bridge || st.minor || !(st.parkW > 0)) continue;
      if (this.streets.boulevard(R.name || '', R)) continue; // car-free boulevard
      const narrow = st.lanes * st.laneW + st.sh[0] + st.sh[1] < PARK_CLEAR; // standard 1 rule 10: the right side only
      for (const side of [-1, 1]) {
        if (side < 0 && narrow) continue;
        if (rnd() < 0.12) continue;
        const occ = 0.25 + rnd() * 0.3;
        for (let s = 6 + rnd() * 4; s < R.pp.L - 5; s += 6.3) {
          if (rnd() > occ) continue;
          const [di, ri] = distToInt(R.ints, s);
          if (di < ri + 7.5) continue;
          const [x, z, dx, dz] = samplePolyline(R.pts, R.pp, s);
          const off = st.hw - st.parkW * 0.5 - 0.05;
          const px = x - dz * off * side, pz = z + dx * off * side;
          // inside its parking lane: its middle and both ends 1 m or more from the lane's inner edge and from the kerb
          // (on the inside of a bend the next segment comes nearer; on the outside its ends run out to the kerb)
          if ([-2.2, 0, 2.2].some((e) => { const d = lineDist(R.pts, px + dx * e, pz + dz * e, off + 4); return d < st.hw - st.parkW + 1 || d > st.hw - 0.9; })) continue;
          // and off every other way's driving lanes (where two ways meet with no junction between them)
          let cross = false;
          for (const e of [-2.2, 0, 2.2]) this.net.segHash.forEachNear(px + dx * e, pz + dz * e, 1, (sg, t, lat) => { const Q = sg.road; if (Q && Q !== R && !sg.zone && Math.abs(lat) < sg.hw - (Q.st.parkW || 0) + 1) cross = true; });
          // nor half over the kerb of one that runs nearer to it than its own (a narrower way going on beside this one's end)
          this.net.segHash.forEachNear(px, pz, 1, (sg, t, lat) => { const Q = sg.road, l = Math.abs(lat); if (Q && Q !== R && !sg.zone && Q.st.parkW > 0 && t > 0 && t < 1 && l < off - 0.05 && l <= sg.hw && l > sg.hw - 0.8) cross = true; });
          if (cross) continue;
          if (this.raster && this.raster.any(px, pz, 1.2, RBIT.SERVICE | RBIT.BUILDING | RBIT.WATER)) continue;
          if (this.grid.near(px, pz, 2.5)) continue;
          if (this.clearOf && [-2.4, 0, 2.4].some((e) => this.clearOf.hit(px + dx * e, pz + dz * e))) continue;
          const sq = Math.floor(px / 256) * 65536 + Math.floor(pz / 256), m = per.get(sq) || 0;
          if (m >= PARK_CAP) continue;
          // Keep room for the opening camera on either flank of the car.
          // Apply the rule at every start, independent of which one was used.
          const clear = this.streets.startClearance;
          if (clear && this.data.starts?.some(({p}) => p && (px-p[0])**2 + (pz-p[1])**2 < clear*clear)) continue;
          per.set(sq, m + 1);
          const fwd = st.oneway || side > 0 ? 1 : -1;
          C.push([px, pz, dx * fwd, dz * fwd, R]);
        }
      }
    }
    // Occupied stalls share the kerbside fleet, grades, LODs and collision
    // shapes. Keep their random choices independent of the street furniture.
    const curb = C.length, lotRandom = mulberry32(this.seed ^ 0x74ab);
    for (const lot of this.data.parking || []) {
      if (!Array.isArray(lot?.cars)) continue;
      for (const car of lot.cars) {
        if (!Array.isArray(car) || car.length !== 4 || !car.every(Number.isFinite)) continue;
        const [x, z, fx, fz] = car, length = Math.hypot(fx, fz);
        if (length > 1e-6 && Number.isFinite(length)) C.push([x, z, fx / length, fz / length]);
      }
    }
    const n = C.length;
    this.counts.parkedCars = n;
    if (!n) return;
    // one BatchedMesh: every parked type at two LODs (swapped by distance in update())
    const types = PARKED.map(([t]) => t), wsum = PARKED.reduce((a, b) => a + b[1], 0);
    const geos = types.map((t) => [makeVehicleGeometry(t), makeVehicleGeometry(t, { lod: 1 })]);
    for (const pair of geos) for (const g of pair) { g.deleteAttribute('uv'); }
    let maxV = 0; for (const pair of geos) for (const g of pair) maxV += g.attributes.position.count;
    const mat = patchParkedMaterial(createVehicleMaterial({ brake: false, lamps: false }));
    this.parkedMat = mat;
    const cars = new CulledBatchedMesh(n, maxV, maxV, mat);
    cars.name = 'parked-cars';
    const gids = geos.map(([a, b]) => [cars.addGeometry(a), cars.addGeometry(b)]);
    const col = new THREE.Color();
    const _qp = new THREE.Quaternion(), XA = new THREE.Vector3(1, 0, 0);
    // typeNames: type index -> vehicle type (read by Traffic's opt-in HD swap of the nearest parked cars)
    const P = this.parked = { mesh: cars, ids: new Int32Array(n), type: new Uint8Array(n), x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n), st: new Int8Array(n).fill(-2), gids, typeNames: types };
    C.forEach(([x, z, fx, fz, R], i) => {
      const random = i < curb ? rnd : lotRandom;
      let r = random() * wsum, ti = 0; while (ti < PARKED.length - 1 && r > PARKED[ti][1]) { r -= PARKED[ti][1]; ti++; }
      const spec = VEHICLE_SPECS[types[ti]];
      const yaw = yawNegZ(fx, fz);
      // sit on the street, pitched to its grade (nose up when the street climbs ahead)
      const y = this.gy(x, z) + 0.05;
      const grade = (this.gy(x + fx * 2, z + fz * 2) - this.gy(x - fx * 2, z - fz * 2)) / 4;
      _q.setFromAxisAngle(UP, yaw).multiply(_qp.setFromAxisAngle(XA, Math.atan(grade)));
      _m.compose(_p.set(x, y, z), _q, _s.set(1, 1, 1));
      const id = cars.addInstance(gids[ti][1]);
      cars.setMatrixAt(id, _m);
      const kind = types[ti] === 'taxi' ? 'taxi' : types[ti].startsWith('police') ? 'police' : 'car';
      cars.setColorAt(id, pickVehicleColor(random, kind, col));
      P.ids[i] = id; P.type[i] = ti; P.x[i] = x; P.y[i] = y; P.z[i] = z;
      // colliders: a car parked at an angle to the axes is reported as thin AABB slices along its length, each short
      // enough to bulge no more than 0.2 m past the car's side (a slice of length sl bulges afx * afz * sl: three
      // slices of a 30-degree car still reached 0.6 m into the driving lane, where a car on West 39th Street struck
      // them); axis-aligned cars keep one box. Shrunk a little.
      const hl = spec.L / 2 - 0.2, hw = spec.W / 2 - 0.05, afx = Math.abs(fx), afz = Math.abs(fz);
      const dy = Math.abs(grade) * hl;
      let ns = Math.max(1, Math.ceil((afx * afz * 2 * hl) / 0.2)), sl, sx, sz;
      // on the inside of a bend, where the driving lane comes nearer to the car's ends, thinner still until none is in it
      for (let k = 0; ; k++, ns *= 2) {
        sl = (2 * hl) / ns; sx = afx * sl * 0.5 + afz * hw; sz = afz * sl * 0.5 + afx * hw;
        if (!R || k === 3) break;
        const lane = R.st.hw - R.st.parkW - 0.1, inLane = (o) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].some(([a, b]) => lineDist(R.pts, x + fx * o + a * sx, z + fz * o + b * sz, lane + 1) < lane);
        let clear = true;
        for (let j = 0; j < ns && clear; j++) clear = !inLane(-hl + sl * (j + 0.5));
        if (clear) break;
      }
      for (let k = 0; k < ns; k++) {
        const o = -hl + sl * (k + 0.5), cx = x + fx * o, cz = z + fz * o;
        this.colliders.add(cx - sx, y - dy, cx + sx, y + spec.H + dy, cz - sz, cz + sz, 4);
      }
    });
    cars.frustumCulled = false;
    cars.castShadow = true; cars.receiveShadow = true;
    this.group.add(cars);
  }

  // -------------------------------------------------------------- street furniture
  /** Free sidewalk spot: not on a road / driveway / water, rb m square off the carriageway, clear of buildings and other props. */
  spot(x, z, rb = 0.4, gap = 0.8, walk = true) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
    if (this.reserve && this.reserve(x, z, rb)) return false;
    const r = this.raster;
    if (r) {
      if (r.get(x, z) & (RBIT.ROAD | RBIT.SERVICE | RBIT.WATER)) return false;
      if (r.any(x, z, rb, RBIT.BUILDING)) return false;
      if (walk && this._swBits && !(r.get(x, z) & RBIT.SIDEWALK)) return false;
    }
    if (gap > 0 && this.grid.near(x, z, gap)) return false;
    if (!this.offRoad(square(x, z, rb))) return false;
    if (this.isLand && !this.isLand(x, z)) return false;
    if (this.keep && (this.keep.hit(x, z) || (r && r.any(x, z, 1.2, RBIT.SERVICE)))) return false; // kit: crossings, bus boarding, driveways
    return true;
  }
  baseY(x, z) { return this.gy(x, z) + (this.raster && (this.raster.get(x, z) & RBIT.SIDEWALK) ? 0.17 : 0.06); }
  /** Post + sign face (+ optional plaque under it). yaw: panel front normal. */
  sign(x, y, z, key, yaw, w, h, cy, back = 'back', plaque = null) {
    if ((this.treeGrid && this.treeGrid.near(x, z, 1.3)) || (this.poleGrid && this.poleGrid.near(x, z, 1.0))) return false;
    this.F.add('signPost', x, y, z, 0, { sy: cy + h / 2 + 0.04 });
    if (this.kit) { this.F.add('signBracket', x, y + cy, z, yaw); this.collide(x, y, z, 0.05, 0.05, cy); }
    const fx = Math.sin(yaw) * 0.045, fz = Math.cos(yaw) * 0.045;
    this.panels.push({ x: x + fx, y: y + cy, z: z + fz, yaw, w, h, a: key, b: back });
    if (plaque) this.panels.push({ x: x + fx, y: y + cy - h / 2 - 0.13, z: z + fz, yaw, w: 0.46, h: 0.155, a: plaque, b: 'back' });
    this.grid.add(x, z);
    return true;
  }
  /** Nearest signal pole [x, z, baseY, radius] within r of (x, z), or null. */
  nearestPole(x, z, r) {
    let best = null, bd = r * r;
    for (const p of this._sigPolePts || []) { const d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < bd) { bd = d; best = p; } }
    return best;
  }
  collide(x, y, z, hx, hz, h, kind = 3) { this.colliders.add(x - hx, y - 0.2, x + hx, y + h, z - hz, z + hz, kind); }
  decal(x, z, yaw, w, h, key) {
    if (!this.covers && (key === 'manhole' || key === 'drain')) return;
    const e = 0.6, gx = (this.gy(x + e, z) - this.gy(x - e, z)) / (2 * e), gz = (this.gy(x, z + e) - this.gy(x, z - e)) / (2 * e);
    this.decals.push({ x, y: this.gy(x, z) + 0.05 + 0.012, z, yaw, w, h, a: key, nrm: [-gx, 1, -gz] });
  }

  buildStreetFurniture() {
    const rnd = mulberry32((this.seed * 7919) ^ 0x51f3), F = this.F, net = this.net;
    const r = this.raster;
    this._swBits = !!r && r.has(RBIT.SIDEWALK, 61);
    const at = (R, s, lat) => {
      const [x, z, dx, dz] = samplePolyline(R.pts, R.pp, clamp(s, 0, R.pp.L));
      return { x: x - dz * lat, z: z + dx * lat, dx, dz, cx: x, cz: z };
    };
    const pick = (list) => { let t = 0; for (const e of list) t += e[1]; let u = rnd() * t; for (const e of list) { u -= e[1]; if (u <= 0) return e[0]; } return list[list.length - 1][0]; };
    const col = (hex) => new THREE.Color(hex);
    const cnt = { stop: 0, blades: 0, oneway: 0, speed: 0, parkSigns: 0, hydrants: 0, trash: 0, mailboxes: 0, newsBoxes: 0, bikeRacks: 0, benches: 0, planters: 0, meters: 0, bollards: 0, shelters: 0, manholes: 0, drains: 0 };
    const nameGrid = new PointGrid(16);
    const shelters = this.stops = [], speeds = [];
    const toRoadYaw = (p, side) => yawNegZ(side * p.dz, -side * p.dx);   // local -Z toward the carriageway
    const awayYaw = (p, side) => yawNegZ(-side * p.dz, side * p.dx);     // local -Z toward the buildings

    for (const R of net.list) {
      const st = R.st;
      if (R.filler || R.bridge || st.minor) continue;
      const L = R.pp.L, name = R.name || '', hw = st.hw, sw = st.sidewalk || 0;
      const drivable = st.base !== 'service' && st.base !== 'busway';
      const commercial = /^(primary|secondary|tertiary|unclassified)$/.test(st.base);
      const blvd = this.streets.boulevard(name, R), prom = this.streets.promenade(name, R);
      const rk = RANK[st.base] ?? 1;

      // ---------------- per intersection
      for (const it of R.ints) {
        const c = at(R, it.s, 0);
        const nearSig = this.sigGrid && this.sigGrid.near(c.cx, c.cz, 26);
        let maxOther = -1, cross = null;
        net.segHash.forEachNear(c.cx, c.cz, 1.2, (seg) => {
          const r2 = seg.road; if (!r2 || r2.st.minor) return;
          const ddx = seg.bx - seg.ax, ddz = seg.bz - seg.az, l = Math.hypot(ddx, ddz) || 1;
          if (Math.abs((ddx * c.dx + ddz * c.dz) / l) > 0.9) return; // parallel: this road
          if (r2.st.base !== 'service') maxOther = Math.max(maxOther, RANK[r2.st.base] ?? 1);
          const nm = (r2.r && r2.r.n) || '';
          if (!cross || (nm && !cross.name)) cross = { dx: ddx / l, dz: ddz / l, name: nm };
        });
        // stop signs (minor approach / low-class all-way, as traffic.js controls them)
        if (drivable && !nearSig && maxOther >= 0 && rk < 5 && (rk < maxOther || (rk <= 2 && maxOther <= 2))) {
          const allWay = rk <= 2 && maxOther <= 2;
          for (const dir of st.oneway ? [1] : [1, -1]) {
            const s = it.s - dir * (it.r + 4.6); if (s < 1 || s > L - 1) continue;
            const p = at(R, s, dir * (hw + 0.55));
            if (!this.spot(p.x, p.z, 0.3, 0.5, false)) continue;
            this.sign(p.x, this.baseY(p.x, p.z), p.z, 'stop', yawFace(-p.dx * dir, -p.dz * dir), 0.76, 0.76, 2.5, 'back', allWay ? 'allway' : null);
            cnt.stop++;
          }
        }
        // green street-name blades on a corner post (one per junction)
        if (name && cross && cross.name && cross.name !== name && !nameGrid.near(c.cx, c.cz, 20)) {
          // a signal pole on a corner of this junction carries the blades (bracket-mounted, off the pole)
          const pole = this.nearestPole(c.cx, c.cz, it.r + hw + 4);
          if (pole) {
            const [px, pz, by, pr] = pole;
            const ux = c.cx - px, uz = c.cz - pz; // toward the junction centre: blades hang away from it
            for (const [d, k, y] of [[[c.dx, c.dz], name, 3.0], [[cross.dx, cross.dz], cross.name, 3.22]]) {
              const sg = d[0] * ux + d[1] * uz > 0 ? -1 : 1, o = pr + 0.47;
              this.panels.push({ x: px + d[0] * o * sg, y: by + y, z: pz + d[1] * o * sg, yaw: yawFace(-d[1], d[0]), w: 0.9, h: 0.17, a: 'name:' + k, b: 'name:' + k });
            }
            nameGrid.add(c.cx, c.cz); cnt.blades++; cnt.bladesOnSignals = (cnt.bladesOnSignals || 0) + 1;
          } else {
            let n = 0;
            for (const [ds, side] of [[1, 1], [-1, -1], [1, -1], [-1, 1]]) {
              const s = it.s + ds * (it.r + (this.kit ? 0.3 : 1.0)); if (s < 0.5 || s > L - 0.5) continue;
              const p = at(R, s, side * (hw + 0.6));
              if (!this.spot(p.x, p.z, 0.3, 0.6, sw > 0) || this.poleGrid.near(p.x, p.z, 2.5) || this.treeGrid.near(p.x, p.z, 1.4)) continue;
              const y = this.baseY(p.x, p.z);
              F.add('signPost', p.x, y, p.z, 0, { sy: this.kit ? 3.3 : 3.36 });
              if (this.kit) { F.add('signBladeBracket', p.x, y + 3.3, p.z, yawX(p.dx, p.dz)); this.collide(p.x, y, p.z, 0.05, 0.05, 3.3); }
              this.panels.push({ x: p.x, y: y + 3.0, z: p.z, yaw: yawFace(-p.dz, p.dx), w: 0.9, h: 0.17, a: 'name:' + name, b: 'name:' + name });
              this.panels.push({ x: p.x, y: y + 3.22, z: p.z, yaw: yawFace(-cross.dz, cross.dx), w: 0.9, h: 0.17, a: 'name:' + cross.name, b: 'name:' + cross.name });
              this.grid.add(p.x, p.z); nameGrid.add(c.cx, c.cz); cnt.blades++;
              if (++n === (this.kit ? 2 : 1)) break; // the kit: a second post on another corner
            }
          }
        }
        // ONE WAY (parallel to the street, arrow along the traffic) for the cross street
        if (st.oneway && drivable && st.base !== 'motorway' && !st.link && maxOther >= 0) {
          const s = it.s + it.r + (this.kit ? 4.9 : 1.6); // the kit: past the crosswalk's landing
          if (s < L - 0.5) {
            const p = at(R, s, hw + 0.55);
            if (this.spot(p.x, p.z, 0.3, 0.5, false)) { this.sign(p.x, this.baseY(p.x, p.z), p.z, 'oneR', yawFace(-p.dz, p.dx), 0.9, 0.3, 2.45, 'oneL'); cnt.oneway++; }
          }
        }
        // speed limit after the junction, one per ~400 m per direction of a named street
        if (drivable && commercial && sw > 0) {
          for (const dir of st.oneway ? [1] : [1, -1]) {
            const s = it.s + dir * (it.r + 16); if (s < 2 || s > L - 2) continue;
            let p = at(R, s, dir * (hw + 0.55));
            // If a reserved entrance occupies the usual position, keep the speed sign on this
            // approach, a few metres earlier. It still has to pass the same spot test.
            if (this.reserve?.(p.x, p.z, 0.3)) p = at(R, s - 3.6 * dir, dir * (hw + 0.55));
            if (speeds.some((q) => q.name === name && (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < 380 * 380 && q.dx * p.dx * dir + q.dz * p.dz * dir > 0.5)) continue;
            if (!this.spot(p.x, p.z, 0.3, 0.6)) continue;
            this.sign(p.x, this.baseY(p.x, p.z), p.z, rk >= 3 ? 'speed30' : 'speed25', yawFace(-p.dx * dir, -p.dz * dir), 0.6, 0.75, 2.2);
            speeds.push({ name, x: p.x, z: p.z, dx: p.dx * dir, dz: p.dz * dir }); cnt.speed++;
          }
        }
        // bus shelter on the far side of the junction (~every 300 m per direction on arterials)
        if (drivable && sw >= 2.7 && /^(primary|secondary|tertiary)$/.test(st.base)) {
          for (const dir of st.oneway ? [1] : [1, -1]) this.tryShelter(R, it.s + dir * (it.r + 10), dir, at, shelters, cnt, rnd);
        }
        // storm drains in the gutter before the corners
        if (drivable && sw > 0) for (const side of [-1, 1]) for (const ds of [-1, 1]) {
          if (rnd() > 0.42) continue;
          const s = it.s + ds * (it.r + 4.8); if (s < 1 || s > L - 1) continue;
          const p = at(R, s, side * (hw - 0.3));
          if (r && !(r.get(p.x, p.z) & RBIT.ROAD)) continue;
          this.decal(p.x, p.z, yawX(p.dx, p.dz), 0.95, 0.42, 'drain'); cnt.drains++;
        }
        if (drivable && rnd() < 0.3) { this.decal(c.cx + (rnd() - 0.5) * 2, c.cz + (rnd() - 0.5) * 2, rnd() * 6.28, 0.76, 0.76, 'manhole'); cnt.manholes++; }
        // corner furniture
        if (sw <= 0) continue;
        // (the kit: 3 m further out, past the crosswalk's landing, and denser: bins, mailboxes, news boxes)
        const kx = this.kit ? 3 : 0;
        for (const side of [-1, 1]) for (const ds of [-1, 1]) {
          const S = (d) => it.s + ds * (it.r + d + kx);
          const inRange = (s) => s > 0.5 && s < L - 0.5;
          const kerb = (d, lat) => { const s = S(d); return inRange(s) ? at(R, s, side * (hw + lat)) : null; };
          let p;
          if (rnd() < 0.32 && (p = kerb(3.2, 0.6)) && this.spot(p.x, p.z, 0.3, 0.9)) {
            const y = this.baseY(p.x, p.z);
            F.add('hydrant', p.x, y, p.z, toRoadYaw(p, side), { color: col(pick(HYDRANT_TOPS)) });
            this.grid.add(p.x, p.z); this.collide(p.x, y, p.z, 0.18, 0.18, 0.85); cnt.hydrants++;
          }
          if (!commercial) continue;
          if (rnd() < (blvd || prom ? 0.8 : this.kit ? 0.6 : 0.35) && (p = kerb(2.0, 0.65)) && this.spot(p.x, p.z, 0.35, 0.9)) {
            const y = this.baseY(p.x, p.z);
            F.add('trashCan', p.x, y, p.z, rnd() * 6.28, { color: col(rnd() < 0.8 ? 0x14402a : 0x1b1d1f) });
            this.grid.add(p.x, p.z); this.collide(p.x, y, p.z, 0.3, 0.3, 1.04); cnt.trash++;
          }
          if (rnd() < (this.kit ? 0.14 : 0.07) && (p = kerb(4.4, 0.6)) && this.spot(p.x, p.z, 0.4, 1.0)) {
            const y = this.baseY(p.x, p.z);
            F.add('mailbox', p.x, y, p.z, awayYaw(p, side));
            this.grid.add(p.x, p.z); this.collide(p.x, y, p.z, 0.3, 0.3, 1.25); cnt.mailboxes++;
          }
          if (rnd() < (this.kit ? 0.25 : 0.12)) {
            const k = 2 + Math.floor(rnd() * 3);
            for (let j = 0; j < k; j++) {
              if (!(p = kerb(5.8 + j * 0.56, 0.55)) || !this.spot(p.x, p.z, 0.3, 0.45)) continue;
              const y = this.baseY(p.x, p.z);
              F.add('newsBox', p.x, y, p.z, awayYaw(p, side), { color: col(NEWS_COLS[Math.floor(rnd() * NEWS_COLS.length)]) });
              this.grid.add(p.x, p.z); this.collide(p.x, y, p.z, 0.25, 0.25, 1.1); cnt.newsBoxes++;
            }
          }
          if (rnd() < (blvd ? 0.4 : 0.14)) {
            const k = 1 + Math.floor(rnd() * 3);
            for (let j = 0; j < k; j++) {
              if (!(p = kerb(8 + j * 1.1, 0.7)) || !this.spot(p.x, p.z, 0.3, 0.6)) continue;
              F.add('bikeRack', p.x, this.baseY(p.x, p.z), p.z, yawX(p.dx, p.dz));
              this.grid.add(p.x, p.z); cnt.bikeRacks++;
            }
          }
          if (blvd || prom) for (let j = 0; j < 3; j++) {
            if (!(p = kerb(1.0 + j * 1.4, 0.35)) || !this.spot(p.x, p.z, 0.15, 0.5)) continue;
            const y = this.baseY(p.x, p.z);
            F.add('bollard', p.x, y, p.z, 0); this.grid.add(p.x, p.z); this.collide(p.x, y, p.z, 0.1, 0.1, 0.95); cnt.bollards++;
          }
        }
      }

      if (sw <= 0) { if (drivable) this.roadDecals(R, at, rnd, cnt); continue; }
      // ---------------- mid-block
      const ints = R.ints.map((it) => it.s).sort((a, b) => a - b);
      const bounds = [0, ...ints, L];
      for (let k = 0; k < bounds.length - 1; k++) { // hydrant mid-block on long blocks
        if (bounds[k + 1] - bounds[k] < 120 || rnd() > 0.6) continue;
        const side = rnd() < 0.5 ? -1 : 1, p = at(R, (bounds[k] + bounds[k + 1]) / 2, side * (hw + 0.6));
        if (!this.spot(p.x, p.z, 0.3, 0.9)) continue;
        const y = this.baseY(p.x, p.z);
        F.add('hydrant', p.x, y, p.z, toRoadYaw(p, side), { color: col(pick(HYDRANT_TOPS)) });
        this.grid.add(p.x, p.z); this.collide(p.x, y, p.z, 0.18, 0.18, 0.85); cnt.hydrants++;
      }
      for (const side of [-1, 1]) {
        // parking meters, one per stall on commercial parking lanes
        if (/^(secondary|tertiary)$/.test(st.base) && st.parkW > 0 && !blvd && this.streets.parkingMeters(name, R)) {
          for (let s = 11.15; s < L - 5; s += 6.3) {
            const [di, ri] = distToInt(R.ints, s);
            if (di < ri + 7.5 || rnd() > 0.6) continue;
            const p = at(R, s, side * (hw + 0.5));
            if (!this.spot(p.x, p.z, 0.15, 0.7) || this.treeGrid.near(p.x, p.z, 1.1)) continue;
            F.add('meter', p.x, this.baseY(p.x, p.z), p.z, toRoadYaw(p, side));
            this.grid.add(p.x, p.z); cnt.meters++;
          }
        }
        // parking regulation signs, mounted across the sidewalk so the parking lane can read them
        const parkKey = st.parkW > 0 && !blvd ? 'clean' : /^(primary|secondary|tertiary)$/.test(st.base) ? 'noPark' : null;
        if (parkKey && drivable) {
          const step = (parkKey === 'clean' ? 70 : 150) * (this.kit ? 0.6 : 1); // the kit: a plate on a pole every block or so
          for (let s = 25 + rnd() * 20; s < L - 10; s += step + rnd() * 20) {
            const [di, ri] = distToInt(R.ints, s);
            if (di < ri + 6) continue;
            const p = at(R, s, side * (hw + 0.45));
            if (!this.spot(p.x, p.z, 0.25, 0.8)) continue;
            this.sign(p.x, this.baseY(p.x, p.z), p.z, parkKey, yawFace(p.dx, p.dz), 0.4, 0.6, 2.15, parkKey);
            cnt.parkSigns++;
          }
        }
        // benches (boulevards / promenades, occasional elsewhere)
        const benchStep = blvd || prom ? 45 : commercial && sw >= 3.4 ? 90 : 0;
        if (benchStep) for (let s = 20 + rnd() * 20; s < L - 10; s += benchStep) {
          if (!(blvd || prom) && rnd() > 0.25) continue;
          const [di, ri] = distToInt(R.ints, s);
          if (di < ri + 6) continue;
          const p = at(R, s, side * (hw + sw * 0.62));
          const q = at(R, s - 0.85, side * (hw + sw * 0.62)), q2 = at(R, s + 0.85, side * (hw + sw * 0.62));
          if (!this.spot(p.x, p.z, 0.45, 1.6) || !this.spot(q.x, q.z, 0.3, 0) || !this.spot(q2.x, q2.z, 0.3, 0)) continue;
          const hx = Math.abs(p.dx) * 0.9 + Math.abs(p.dz) * 0.3, hz = Math.abs(p.dz) * 0.9 + Math.abs(p.dx) * 0.3;
          if (!this.offRoad([[p.x - hx, p.z - hz, p.x + hx, p.z + hz]])) continue; // a second carriageway close behind the walk
          const y = this.baseY(p.x, p.z), L = this.look; // a city's own bench with the kit (Miami's pastel benches)
          F.add(L.bench || 'bench', p.x, y, p.z, toRoadYaw(p, side), L.benchColors ? { color: col(L.benchColors[Math.floor(rnd() * L.benchColors.length)]) } : null);
          this.grid.add(p.x, p.z); this.grid.add(q.x, q.z); this.grid.add(q2.x, q2.z);
          this.collide(p.x, y, p.z, hx, hz, 0.85); cnt.benches++;
        }
        // planters on wide downtown sidewalks (building side)
        if (commercial && sw >= 3.4) for (let s = 15 + rnd() * 15; s < L - 8; s += 35) {
          if (rnd() > (blvd ? 0.4 : 0.2)) continue;
          const [di, ri] = distToInt(R.ints, s);
          if (di < ri + 5) continue;
          const lat = hw + sw - 0.6, p = at(R, s, side * lat), q = at(R, s - 0.7, side * lat), q2 = at(R, s + 0.7, side * lat);
          if (!this.spot(p.x, p.z, 0.4, 1.6) || !this.spot(q.x, q.z, 0.3, 0) || !this.spot(q2.x, q2.z, 0.3, 0)) continue;
          const y = this.baseY(p.x, p.z);
          F.add('planter', p.x, y, p.z, yawX(p.dx, p.dz), { color: new THREE.Color().setHSL(0.24 + rnd() * 0.08, 0.35 + rnd() * 0.2, 0.42 + rnd() * 0.12) });
          this.grid.add(p.x, p.z); this.grid.add(q.x, q.z); this.grid.add(q2.x, q2.z);
          pieceColliders(this.colliders, PLANTER_BOX, p.x, y, p.z, yawX(p.dx, p.dz)); cnt.planters++; this.boxes.push([p.x, p.z, 0.72]);
        }
      }
      if (drivable) this.roadDecals(R, at, rnd, cnt);
    }
    Object.assign(this.counts, cnt);
  }

  /**
   * Shop-front life on commercial streets, on the paving between the kerb furniture and the building line:
   * café tables with chairs, A-frame boards, potted shrubs flanking doors (all instanced furniture).
   */
  buildFrontage() {
    const r = this.raster;
    if (!r || !this._swBits) return;
    const rnd = mulberry32((this.seed * 31337) ^ 0x7a11), F = this.F;
    const cnt = { cafeSets: 0, aframes: 0, pots: 0 };
    const col = (hex) => new THREE.Color(hex);
    for (const R of this.net.list) {
      const st = R.st;
      if (R.filler || R.bridge || st.minor || !st.sidewalk) continue;
      if (!/^(primary|secondary|tertiary|unclassified|residential)$/.test(st.base)) continue;
      const busy = /^(primary|secondary|tertiary)$/.test(st.base) ? 1 : 0.35, blvd = this.streets.boulevard(R.name || '', R);
      const L = R.pp.L, hw = st.hw, sw = st.sidewalk;
      for (const side of [-1, 1]) {
        for (let s = 5 + rnd() * 8; s < L - 5; s += 6 + rnd() * 10) {
          if (rnd() > 0.42 * busy) continue;
          const [di, ri] = distToInt(R.ints, s);
          if (di < ri + 5) continue;
          const [x, z, dx, dz] = samplePolyline(R.pts, R.pp, s);
          const nx = -dz * side, nz = dx * side;
          // building line: first building cell behind the kerb, reached over continuous paving
          let bl = 0;
          for (let d = hw + 1.0; d <= hw + sw + 7.6; d += 0.4) {
            const v = r.get(x + nx * d, z + nz * d);
            if (v & RBIT.BUILDING) { bl = d; break; }
            if (!(v & RBIT.SIDEWALK) || (v & (RBIT.ROAD | RBIT.SERVICE))) break;
          }
          if (!bl) continue;
          const room = bl - (hw + 1.1); // clear walking width between the kerb-side furniture zone and the wall
          const P = (d, t = 0) => [x + nx * d + dx * t, z + nz * d + dz * t];
          const ok = (p, rb, gap) => this.spot(p[0], p[1], rb, gap) && !this.treeGrid.near(p[0], p[1], 1.4) && !this.poleGrid.near(p[0], p[1], 1.2);
          const k = rnd();
          if (k < (blvd ? 0.38 : 0.26) && room >= 3.0) {
            // café: 1-2 bistro sets along the wall, chairs facing each other along the street
            const n = 1 + Math.floor(rnd() * 2), c = col(CHAIR_COLS[Math.floor(rnd() * CHAIR_COLS.length)]);
            for (let j = 0; j < n; j++) {
              const p = P(bl - 1.05, (j - (n - 1) / 2) * 1.9);
              if (!ok(p, 0.5, 1.1)) continue;
              const y = this.baseY(p[0], p[1]);
              F.add('cafeSet', p[0], y, p[1], yawX(dx, dz) + (rnd() - 0.5) * 0.3, { color: c });
              this.grid.add(p[0], p[1]); this.collide(p[0], y, p[1], 0.75, 0.75, 0.8); cnt.cafeSets++;
            }
          } else if (k < 0.7 && room >= 2.0) {
            // A-frame board near the door, boards facing along the sidewalk
            const p = P(bl - 0.75 - rnd() * 0.4, (rnd() - 0.5) * 2);
            if (!ok(p, 0.35, 1.0)) continue;
            const y = this.baseY(p[0], p[1]);
            F.add('aframe', p[0], y, p[1], yawFace(dx, dz) + (rnd() - 0.5) * 0.25, { color: col(BOARD_COLS[Math.floor(rnd() * BOARD_COLS.length)]) });
            this.grid.add(p[0], p[1]); cnt.aframes++;
          } else if (room >= 1.6) {
            // pair of potted shrubs flanking an entrance
            const c = new THREE.Color().setHSL(0.24 + rnd() * 0.07, 0.4 + rnd() * 0.2, 0.3 + rnd() * 0.1);
            for (const t of [-1.05, 1.05]) {
              const p = P(bl - 0.45, t);
              if (!ok(p, 0.32, 0.8)) continue;
              const y = this.baseY(p[0], p[1]);
              F.add('pot', p[0], y, p[1], rnd() * 6.28, { color: c });
              this.grid.add(p[0], p[1]); this.collide(p[0], y, p[1], 0.3, 0.3, 1.3); cnt.pots++; this.boxes.push([p[0], p[1], 0.6]);
            }
          }
        }
      }
    }
    Object.assign(this.counts, cnt);
  }

  roadDecals(R, at, rnd, cnt) {
    const st = R.st, lim = Math.max(0, st.hw - st.parkW - 1.0);
    for (let s = 12 + rnd() * 25; s < R.pp.L - 6; s += 38 + rnd() * 30) {
      const p = at(R, s, (rnd() * 2 - 1) * lim);
      if (this.raster && !(this.raster.get(p.x, p.z) & RBIT.ROAD)) continue;
      this.decal(p.x, p.z, rnd() * 6.28, 0.76, 0.76, 'manhole'); cnt.manholes++;
    }
  }

  /** Bus shelter on the right of travel direction `dir` at arc position s (far side of a junction). */
  tryShelter(R, s, dir, at, shelters, cnt, rnd) {
    const st = R.st, name = R.name || '', L = R.pp.L, r = this.raster;
    if (s < 3 || s > L - 3) return;
    const clear = (us, ls) => !r || us.every((u) => ls.every((l) => { const q = at(R, s + u, dir * l); return !(r.get(q.x, q.z) & (RBIT.ROAD | RBIT.SERVICE | RBIT.WATER)) && !r.any(q.x, q.z, 0.3, RBIT.BUILDING); }));
    // Atlanta with the kit: the rapid-bus shelter (6 m) on main streets where the walk has room for it and a way behind it
    const big = this.city === 'atlanta' && !!this.kit?.pieces.transitShelter && /^(primary|secondary)$/.test(st.base) && clear([-3, -1.5, 0, 1.5, 3], [st.hw + 0.6, st.hw + 2.7, st.hw + 3.9]);
    const lat = st.hw + (big ? 1.8 : 1.35), hl = big ? 3 : 2, p = at(R, s, dir * lat), tx = p.dx * dir, tz = p.dz * dir;
    for (const q of shelters) {
      const d2 = (q.x - p.x) ** 2 + (q.z - p.z) ** 2;
      if (d2 < 60 * 60 || (q.name === name && d2 < 300 * 300 && q.tx * tx + q.tz * tz > 0.5)) return;
    }
    if (!big && !clear([-2.1, 0, 2.1], [st.hw + 0.6, st.hw + 2.1])) return;
    if (this._swBits && r && !(r.get(p.x, p.z) & RBIT.SIDEWALK)) return;
    if (this.grid.near(p.x, p.z, hl + 0.4)) return;
    if (this.keep && this.keep.hit(p.x, p.z)) return; // another junction's crossing lies there
    const [di, ri] = distToInt(R.ints, s);
    if (di < ri + hl + 1) return;
    const ends = [at(R, s - hl, dir * lat), at(R, s + hl, dir * lat)];
    // A six-metre roof can obstruct a reserved entrance or a sign even
    // when the stop's centre is clear of the approach.
    if (this.reserve && [p, ...ends].some(q => this.reserve(q.x, q.z, 1.4))) return;
    if (this.keep && this.keep.hit(p.x, p.z)) return; // another street's crossing beside this one
    const y = Math.min(this.baseY(p.x, p.z), ...ends.map((q) => this.baseY(q.x, q.z))); // legs reach the low end
    const yaw = yawNegZ(dir * p.dz, -dir * p.dx); // open side (local -Z) toward the kerb
    const box = big ? this.kit.pieces.transitShelter.meta : SHELTER_BOX;
    if (!this.offRoad(pieceBoxes(box, p.x, p.z, yaw))) return; // its whole length behind the kerb, where the street widens or bends too
    const W = (lx, lz) => { const [ox, oz] = rotXZ(yaw, lx, lz); return [p.x + ox, p.z + oz]; };
    const ax = Math.cos(yaw), az = -Math.sin(yaw); // local +X in world
    if (big) this.F.add('transitShelter', p.x, y, p.z, yaw);
    else {
      this.F.add('shelter', p.x, y, p.z, yaw);
      _q.setFromAxisAngle(UP, yaw); _m.compose(_p.set(p.x, y, p.z), _q, _s.set(1, 1, 1));
      this.shelterMats.push(_m.clone());
      const k1 = POSTERS[Math.floor(rnd() * POSTERS.length)], k2 = POSTERS[Math.floor(rnd() * POSTERS.length)];
      let [px, pz] = W(2.08 + 0.092, 0.05);
      this.panels.push({ x: px, y: y + 1.25, z: pz, yaw: yawFace(ax, az), w: 1.12, h: 1.75, a: k1, b: 'back', glow: 1.2 });
      [px, pz] = W(2.08 - 0.092, 0.05);
      this.panels.push({ x: px, y: y + 1.25, z: pz, yaw: yawFace(-ax, -az), w: 1.12, h: 1.75, a: k2, b: 'back', glow: 1.2 });
    }
    const [bx, bz] = W(-hl - 0.6, -0.5); // bus-stop flag on its own post
    if (this.spot(bx, bz, 0.2, 0, false)) this.sign(bx, this.baseY(bx, bz), bz, 'bus', yawFace(ax, az), 0.42, 0.72, 2.35, 'bus');
    if (this.keep) { const q = at(R, s, dir * (st.hw + 0.4)); this.keep.add(q.x, q.z, tx, tz, hl + 6, 0.9); } // the kit: the boarding strip at the kerb
    for (let u = -hl; u <= hl; u++) for (const v of [-0.75, 0, 0.7]) { const [gx, gz] = W(u, v); this.grid.add(gx, gz); }
    pieceColliders(this.colliders, box, p.x, y, p.z, yaw);
    shelters.push({ x: p.x, z: p.z, name, tx, tz, hl }); cnt.shelters++;
  }

  // -------------------------------------------------------------- utility poles + wires (residential streets)
  buildUtilityPoles() {
    const rnd = mulberry32((this.seed * 104729) ^ 0x2b1d);
    const ends = looseEnds();
    let poles = 0;
    for (const R of this.net.list) {
      const st = R.st, name = R.name || '';
      if (R.filler || R.bridge || st.minor || !st.sidewalk) continue;
      if (!/^(residential|unclassified|living_street)$/.test(st.base) || !this.streets.utilityPoles(name, R) || this.look.utilityPoles === false) continue;
      if (hashStr(name || String(R.pts[0])) > 0.7) continue; // most downtown wiring is underground
      const side = hashStr(name + '#') < 0.5 ? -1 : 1;
      let prev = null, last = null; // last: the last pole of a line that ended (its onward end is loose: joinSpans)
      for (let s0 = 6 + rnd() * 6; s0 < R.pp.L - 4; s0 += 34 + rnd() * 6) {
        let x, z, dx, dz, px, pz, ok = false;
        for (const d of this.look.wires ? NEIGHBOURHOOD.pole.shift : [0]) { // (where something stands: a little on or back)
          const s = s0 + d, [di, ri] = distToInt(R.ints, s);
          if (di < ri + 2.5 || (d && (s < 3 || s > R.pp.L - 3))) continue;
          [x, z, dx, dz] = samplePolyline(R.pts, R.pp, s);
          px = x - dz * side * (st.hw + 0.42); pz = z + dx * side * (st.hw + 0.42);
          if (this.spot(px, pz, 0.35, d ? 0.75 : 1.5) && !(this.trunks && this.trunks.near(px, pz, 1.6)) && !this.underDeck(px, pz, 1, 11)) { ok = true; break; }
        }
        if (!ok) { prev = null; continue; }
        const y = this.baseY(px, pz), yaw = yawX(-dz, dx);
        this.F.add(rnd() < 0.12 ? 'utilityPoleTx' : 'utilityPole', px, y, pz, yaw);
        this.grid.add(px, pz); this.collide(px, y, pz, 0.17, 0.17, 11); poles++;
        const p = { x: px, y, z: pz, dx, dz };
        if (prev && Math.hypot(px - prev.x, pz - prev.z) < 55) hang(this, prev, p);
        else { if (last) ends.add(name, last, last.dx, last.dz); ends.add(name, p, -dx, -dz); }
        prev = last = p;
      }
      if (last) ends.add(name, last, last.dx, last.dz);
    }
    this.counts.utilityPoles = poles;
    if (this.look.wires) arterialPoles(this, ends);
    joinSpans(this, ends);
  }

  // -------------------------------------------------------------- plazas: OSM lamps, bollards at pedestrian streets
  buildPlazaFurniture() {
    const F = this.F;
    let acorn = 0, bol = 0;
    for (const p of this.data.lamps || []) {
      if (!p || !isFinite(p[0]) || !isFinite(p[1])) continue;
      if (!this.spot(p[0], p[1], 0.5, 8, false)) continue;
      const y = this.baseY(p[0], p[1]);
      F.add('acorn', p[0], y, p[1], 0);
      this.lampHeads.push([p[0], y + FURNITURE_META.acorn.light[1], p[1]]);
      this.grid.add(p[0], p[1]); this.collide(p[0], y, p[1], 0.15, 0.15, 4.6); acorn++;
    }
    for (const R of this.net.list) {
      if (R.st.cls !== 'pedestrian' || R.pts.length < 2) continue;
      for (const end of [0, 1]) {
        const a = end ? R.pts[R.pts.length - 1] : R.pts[0], b = end ? R.pts[R.pts.length - 2] : R.pts[1];
        let road = false;
        this.net.segHash.forEachNear(a[0], a[1], 4, (seg) => { if (seg.road && !seg.road.st.minor && seg.road.st.base !== 'service') road = true; });
        if (!road) continue;
        const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l;
        const n = clamp(Math.floor((R.st.hw * 2) / 1.5), 2, 6);
        for (let k = 0; k < n; k++) {
          const o = (k - (n - 1) / 2) * 1.5, x = a[0] + ux * 1.4 - uz * o, z = a[1] + uz * 1.4 + ux * o;
          if (!this.spot(x, z, 0.15, 0.6, false)) continue;
          const y = this.baseY(x, z);
          F.add('bollard', x, y, z, 0); this.grid.add(x, z); this.collide(x, y, z, 0.1, 0.1, 0.95); bol++;
        }
      }
    }
    this.counts.acornLamps = acorn; this.counts.bollards = (this.counts.bollards || 0) + bol;
  }

  // -------------------------------------------------------------- meshes
  finishFurniture() {
    // ---- one BatchedMesh for every furniture type (and the wires' spans); with the kit each type it has at three levels, its
    // glass and chain-link in a second, blended one (the same instances)
    this.furnMat = createFurnitureMaterial();
    this.headMat = this.furnMat; // lamp heads glow through the furniture material's night emission
    /** Where people may sit: [x, y, z, yaw, 0 a bench (seat toward local -Z) or 1 a café set (two chairs along local X)] (StreetPeople.js). */
    this.seats = [];
    for (const t of ['bench', 'pastelBench', 'cafeSet']) for (const f of this.F.types.get(t) || []) this.seats.push([f.x, f.y, f.z, f.yaw, t === 'cafeSet' ? 1 : 0]);
    const K = this.kit ? this.kit.pieces : null;
    const entries = [];
    for (const [type, list] of this.F.types) {
      if (type === 'wireSpan') { entries.push({ type, geo: wireSpans(), clear: [], paint: null, list, cull: CULL.wireSpan * this.reach }); continue; }
      const P = K && K[type];
      entries.push({ type, geo: P ? P.geo : [makeFurnitureGeometry(type)], clear: P ? P.clear : [], paint: P ? P.paint : null, list, cull: P ? kitCull(type, P.meta, this.reach) : (CULL[type] || 300) * this.reach });
    }
    // the kit's geometries are indexed: the procedural ones beside them get an index too (BatchedMesh: all or none)
    const indexed = (g) => {
      if (!K || !g || g.index) return g;
      const h = g.clone();
      const count = g.attributes.position.count;
      const seq = count > 65535 ? new Uint32Array(count) : new Uint16Array(count);
      for (let i = 0; i < count; i++) seq[i] = i;
      h.setIndex(new THREE.BufferAttribute(seq, 1));
      h.userData = g.userData;
      return h;
    };
    for (const e of entries) e.geo = e.geo.map(indexed);
    const make = (geos, n, mat, name) => {
      const ids = new Map(); let V = 0, I = 0;
      for (const g of geos) if (g && !ids.has(g)) { ids.set(g, -1); V += g.attributes.position.count; I += g.index ? g.index.count : 0; }
      const bm = new CulledBatchedMesh(n, V, I || V, mat);
      for (const g of ids.keys()) ids.set(g, bm.addGeometry(g));
      // Resolve even the far-off pieces' bounds before trimMemory drops
      // the batch's private arrays. LOD changes swap ids, never geometry.
      const box = new THREE.Box3(), sphere = new THREE.Sphere();
      for (const id of ids.values()) {
        bm.getBoundingBoxAt(id, box);
        bm.getBoundingSphereAt(id, sphere);
      }
      bm.geometry.userData.ownArrays = true;
      bm.name = name; bm.frustumCulled = false;
      this.group.add(bm);
      return { bm, gid: (g) => (g ? ids.get(g) : -1) };
    };
    let maxI = 0, nClear = 0;
    for (const e of entries) { maxI += e.list.length; if (e.clear.some(Boolean)) nClear += e.list.length; }
    const counts = {};
    if (maxI) {
      const { bm, gid } = make(entries.flatMap((e) => e.geo), maxI, this.furnMat, 'street-furniture');
      bm.castShadow = true; bm.receiveShadow = true;
      let see = null;
      if (nClear) {
        see = make(entries.flatMap((e) => e.clear), nClear, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.1, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }), 'street-furniture-glass');
        see.bm.castShadow = false; see.bm.receiveShadow = false; see.bm.renderOrder = 2;
      }
      const cx = new Float32Array(maxI), cy = new Float32Array(maxI), cz = new Float32Array(maxI), r2 = new Float32Array(maxI), ids = new Int32Array(maxI);
      const ty = new Uint16Array(maxI), cid = new Int32Array(maxI).fill(-1), lv = [];
      let k = 0, tris = 0;
      entries.forEach((e, ei) => {
        // per entry its geometry ids at [near, mid, far] (a missing level: the next one in, then out), and its glass's
        const g = [0, 1, 2].map((i) => gid(e.geo[i] || e.geo[1] || e.geo[0]));
        lv.push({ g, c: [0, 1, 2].map((i) => (see ? see.gid(e.clear[i]) : -1)), n: (LOD.near * (NEAR[e.type] || 1)) ** 2 });
        counts[e.type] = (counts[e.type] || 0) + e.list.length;
        tris += (e.geo[1] || e.geo[0]).userData.tris * e.list.length;
        for (const it of e.list) {
          const id = bm.addInstance(g[1]);
          const o = it.o || {};
          _q.setFromEuler(_e.set(o.pitch || 0, it.yaw, 0, 'YXZ'));
          _m.compose(_p.set(it.x, it.y, it.z), _q, _s.set(o.sx || 1, o.sy || 1, o.sz || 1));
          bm.setMatrixAt(id, _m);
          if (o.color || e.paint) bm.setColorAt(id, o.color || e.paint);
          if (see && e.clear.some(Boolean)) { const c = see.bm.addInstance(lv[ei].c[1] >= 0 ? lv[ei].c[1] : lv[ei].c.find((v) => v >= 0)); see.bm.setMatrixAt(c, _m); cid[k] = c; }
          ids[k] = id; ty[k] = ei; cx[k] = it.x; cy[k] = it.y; cz[k] = it.z; r2[k] = e.cull * e.cull; k++;
        }
      });
      // vis: the level drawn (0 near, 1 mid, 2 far; -1 hidden; -2 not yet set)
      this.furniture = { mesh: bm, ids, cx, cy, cz, r2, vis: new Int8Array(maxI).fill(-2), n: maxI, ty, lv, glass: see && see.bm, cid };
      this.counts.furnitureInstances = maxI; this.counts.furnitureTris = tris;
    }
    this.counts.furniture = counts;

    // ---- sign atlas, panels, road decals
    const names = new Set();
    for (const p of this.panels) for (const k of [p.a, p.b]) if (k && k.startsWith('name:')) names.add(k.slice(5));
    this.atlas = buildSignAtlas([...names], this.signStyle || undefined);
    const uvOf = (k) => (k && k.startsWith('name:') ? this.atlas.nameUV(k.slice(5)) : this.atlas.uv(k || 'back'));
    const makeInst = (list, geo, mat, name, decal) => {
      const n = list.length;
      if (!n) return null;
      const g = geo.clone();
      const A = new Float32Array(n * 4), Bv = new Float32Array(n * 4), G = new Float32Array(n);
      const mesh = new THREE.InstancedMesh(g, mat, n);
      list.forEach((p, i) => {
        A.set(uvOf(p.a), i * 4); Bv.set(uvOf(p.b || p.a), i * 4); G[i] = p.glow || 0;
        if (decal) {
          _n.set(p.nrm[0], p.nrm[1], p.nrm[2]).normalize();
          _q.setFromUnitVectors(UP, _n).multiply(_q2.setFromAxisAngle(UP, p.yaw));
          _m.compose(_p.set(p.x, p.y, p.z), _q, _s.set(p.w, 1, p.h));
        } else {
          _q.setFromEuler(_e.set(p.pitch || 0, p.yaw, 0, 'YXZ'));
          _m.compose(_p.set(p.x, p.y, p.z), _q, _s.set(p.w, p.h, 1));
        }
        mesh.setMatrixAt(i, _m);
      });
      g.setAttribute('aUvA', new THREE.InstancedBufferAttribute(A, 4));
      g.setAttribute('aUvB', new THREE.InstancedBufferAttribute(Bv, 4));
      g.setAttribute('aGlow', new THREE.InstancedBufferAttribute(G, 1));
      mesh.name = name; mesh.castShadow = false; mesh.receiveShadow = true;
      mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere();
      this.group.add(mesh);
      return mesh;
    };
    this.panelMat = createPanelMaterial(this.atlas.texture, { cull: 420 * this.reach });
    this.decalMat = createPanelMaterial(this.atlas.texture, { decal: true, cull: 140 * this.reach });
    this.panelMesh = makeInst(this.panels, makePanelGeometry(), this.panelMat, 'sign-panels', false);
    this.decalMesh = makeInst(this.decals, makeDecalGeometry(), this.decalMat, 'road-decals', true);
    this.counts.signPanels = this.panels.length; this.counts.decals = this.decals.length;
    // ---- bus shelter glazing (the kit's shelter has its own)
    if (this.shelterMats.length && !(K && K.shelter)) {
      const glass = new THREE.InstancedMesh(makeShelterGlassGeometry(), createShelterGlassMaterial(), this.shelterMats.length);
      this.shelterMats.forEach((m, i) => glass.setMatrixAt(i, m));
      glass.name = 'shelter-glass'; glass.castShadow = false; glass.receiveShadow = false; glass.renderOrder = 2;
      glass.instanceMatrix.needsUpdate = true; glass.computeBoundingSphere();
      this.group.add(glass);
    }
  }

  // -------------------------------------------------------------- lights
  buildPointLights() {
    const L = this.lightOpts; // clustered: no PointLights, lamps within clusteredRange go to the cluster list
    this.lightPool = new NearestLights({
      count: POINT_LIGHTS, color: 0xffc98a, distance: 48, decay: 2, parent: this.group, yOffset: -0.35, name: 'lamp-light',
      poolSpot: L?.poolSpot,
      ...(L?.clustered ? { mode: 'clustered', clustered: L.clustered, clusteredRange: L.clusteredRange, clusteredFade: L.clusteredFade } : null),
    });
    this.pointLights = this.lightPool.lights;
    this._lampN = -1;
  }

  /** Distance culling and the kit's levels of the furniture instances + parked-car LOD (throttled to camera movement). */
  updateCulling(dt, cam) {
    if (!this._cull.due(dt, cam)) return;
    if (this.panelMesh && this.panelMesh.instanceMatrix.count > 1024) nearbyPanels(this.panelMesh, cam);
    if (this.decalMesh && this.counts.utilityMarks) nearbyPanels(this.decalMesh, cam);
    const F = this.furniture;
    if (F) {
      const { mesh, ids, cx, cy, cz, r2, vis, n, ty, lv, glass, cid } = F, n2 = LOD.mid ** 2;
      for (let i = 0; i < n; i++) {
        const dx = cx[i] - cam.x, dy = cy[i] - cam.y, dz = cz[i] - cam.z, d2 = dx * dx + dz * dz + dy * dy;
        const v = d2 < r2[i] ? (d2 < lv[ty[i]].n ? 0 : d2 < n2 ? 1 : 2) : -1, o = vis[i];
        if (v === o) continue;
        vis[i] = v;
        const L = lv[ty[i]];
        if (v < 0 || o < 0) mesh.setVisibleAt(ids[i], v >= 0);
        if (v >= 0 && (o < 0 || L.g[v] !== L.g[o])) mesh.setGeometryIdAt(ids[i], L.g[v]);
        if (cid[i] >= 0) { const c = v < 0 ? -1 : L.c[v]; glass.setVisibleAt(cid[i], c >= 0); if (c >= 0) glass.setGeometryIdAt(cid[i], c); }
      }
    }
    const N = this.lensNear;
    if (N && !this.lensView) { // the lenses within lensReach into the drawn copy
      const B = this.bulbs, M = B.instanceMatrix.array, C = B.instanceColor.array, at = this._lensAt, r2 = this.lensReach ** 2;
      let k = 0;
      for (let i = 0; i < B.count; i++) {
        if ((M[i * 16 + 12] - cam.x) ** 2 + (M[i * 16 + 14] - cam.z) ** 2 > r2) { at[i] = -1; continue; }
        N.instanceMatrix.array.set(M.subarray(i * 16, i * 16 + 16), k * 16); N.instanceColor.array.set(C.subarray(i * 3, i * 3 + 3), k * 3);
        at[i] = k++;
      }
      N.count = k;
      for (const [a, w] of [[N.instanceMatrix, 16], [N.instanceColor, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, k * w); a.needsUpdate = true; } // (the drawn ones, not a megabyte)
    }
    const P = this.parked, near2 = (42 * this.reach) ** 2;
    if (P) {
      const { mesh, ids, type, x, y, z, st, gids } = P;
      for (let i = 0; i < ids.length; i++) {
        const d2 = (x[i] - cam.x) ** 2 + (z[i] - cam.z) ** 2 + (y[i] - cam.y) ** 2;
        const s = d2 < near2 ? 0 : d2 < 520 * 520 ? 1 : -1;
        if (s === st[i]) continue;
        if (s < 0) mesh.setVisibleAt(ids[i], false);
        else {
          if (st[i] < 0) mesh.setVisibleAt(ids[i], true);
          mesh.setGeometryIdAt(ids[i], gids[type[i]][s]);
        }
        st[i] = s;
      }
    }
  }

  /** Hide furniture instance k for good (k: its index over this.F.types in order, as this.furniture's arrays): a game's own piece takes its place. */
  hideFurniture(k) {
    const F = this.furniture;
    F.r2[k] = -1; F.vis[k] = -1; F.mesh.setVisibleAt(F.ids[k], false);
    if (F.cid[k] >= 0) F.glass.setVisibleAt(F.cid[k], false);
  }

  /**
   * @param {number} dt @param {THREE.Vector3} cam camera position @param {number} darkness 0..1 @param {number} time
   * @param {{position, frustum, direction}} [view] camera frustum + view direction (World.update): the lamp lights
   *        go to lamps the view can see
   */
  update(dt, cam, darkness, time, view) {
    this.updateSignals(time);
    if (this.trees && this.trees.update) this.trees.update(dt, cam, darkness, time);
    const on = darkness > 0.3;
    const night = darkness > 0.05 ? 0.4 + darkness * 4 : 0;
    if (this.furnMat) this.furnMat.userData.u.uNight.value = night;
    // the signals' lamps: the levels of a sunlit street (Props._colors), half that after dark, where the exposure is higher
    if (this.bulbMat) this.bulbMat.color.setScalar(1 - 0.45 * clamp(darkness / 0.5, 0, 1));
    if (this.panelMat) this.panelMat.userData.u.uNight.value = darkness > 0.05 ? 0.15 + darkness * 1.6 : 0;
    if (this.parkedMat) { const u = this.parkedMat.userData.pu; u.uDarkP.value = clamp((darkness - 0.12) / 0.45, 0, 1); u.uTimeP.value = time || 0; }
    if (cam) this.updateCulling(dt || 0, cam);
    const P = this.lightPool;
    if (!P) return;
    if (this.lampHeads.length !== this._lampN) { this._lampN = this.lampHeads.length; P.setPositions(this.lampHeads); } // the bridge adds deck lamps later
    const v = view || (cam ? (this._view || (this._view = { position: null })) : null);
    if (v && !view) v.position = cam;
    P.update(dt || 0, v, on ? 260 * Math.min(1, darkness * 1.3) : 0);
  }
}

/**
 * Parked cars: no lit lamps, but the tail-lamp lenses glint red in the night (retro-reflectors catching the
 * street lights) and a police light bar idles with a slow alternating red / blue flash.
 */
function patchParkedMaterial(m) {
  const pu = { uDarkP: { value: 0 }, uTimeP: { value: 0 } };
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    Object.assign(sh.uniforms, pu);
    sh.vertexShader = sh.vertexShader
      .replace('uniform float uDark;', 'uniform float uDark; uniform float uDarkP; uniform float uTimeP;')
      .replace('vLampE = vec3( 0.0 );', `vLampE = vec3( 0.0 );
if ( aLamp > 1.5 && aLamp < 2.5 ) vLampE = vec3( 1.0, 0.02, 0.01 ) * ( 0.02 + uDarkP * 0.16 );
else if ( aLamp > 4.5 ) {
  float ph = sin( uTimeP * 3.3 );
  float on = aLamp < 5.5 ? smoothstep( 0.2, 0.7, ph ) : smoothstep( 0.2, 0.7, -ph );
  vLampE = ( aLamp < 5.5 ? vec3( 1.0, 0.04, 0.03 ) : vec3( 0.06, 0.2, 1.0 ) ) * on * ( 0.6 + uDarkP * 3.0 );
}`);
  };
  m.customProgramCacheKey = () => 'roadster-vehicle-parked-1';
  m.userData.pu = pu;
  return m;
}

/**
 * A road at a signal's junction: itself, or with its twin when it is one carriageway of a divided road (`near`: one-way
 * ground segments round the crossing; the twin is one of another way of the same road, by name or else by class, beside
 * it, parallel, the other way, up to 40 m to its left as traffic keeps right). { dir, hw: half width to the outer edge,
 * arm: its signal arms' length, ow, name, seg: a segment on its centre line (a pair's: midway between the
 * carriageways), pair }.
 */
function roadSpan(X, near) {
  const [dx, dz] = X.dir, ax = X.seg.ax, az = X.seg.az;
  let T = null, off = 40;
  if (X.ow) for (const s of near) {
    const ex = s.bx - s.ax, ez = s.bz - s.az, l = Math.hypot(ex, ez) || 1;
    const n = s.road.r && s.road.r.n; // the same road: its name, or unnamed, its class
    if (s.road === X.R || (X.name && n ? n !== X.name : s.road.st.cls !== X.R.st.cls) || (ex * dx + ez * dz) / l > -0.95) continue;
    const o = ((s.ax + s.bx) / 2 - ax) * dz - ((s.az + s.bz) / 2 - az) * dx; // to the left of travel
    if (o > (X.hw + s.road.st.hw) / 2 && o <= off) { T = s.road; off = o; }
  }
  if (!T) return { dir: X.dir, hw: X.hw, arm: X.ow ? X.hw * 1.6 : X.hw * 0.95, ow: X.ow, name: X.name, seg: X.seg };
  const w = Math.max(X.hw, T.st.hw), cx = ax + dz * off / 2, cz = az - dx * off / 2;
  return { dir: X.dir, hw: off / 2 + w, arm: w * 1.6, ow: false, name: X.name, seg: { ax: cx, az: cz, bx: cx + dx, bz: cz + dz }, pair: true };
}

/** (x, z) lies in signal s's junction: within both its roads' half widths of their centre lines. */
const inBox = (s, x, z) => Math.abs((x - s.x) * s.a[1] - (z - s.z) * s.a[0]) <= s.ha && Math.abs((x - s.x) * s.b[1] - (z - s.z) * s.b[0]) <= s.hb;

function lineIntersect(s1, s2) {
  const x1 = s1.ax, z1 = s1.az, x2 = s1.bx, z2 = s1.bz, x3 = s2.ax, z3 = s2.az, x4 = s2.bx, z4 = s2.bz;
  const d = (x1 - x2) * (z3 - z4) - (z1 - z2) * (x3 - x4);
  if (Math.abs(d) < 1e-6) return null;
  const t = ((x1 - x3) * (z3 - z4) - (z1 - z3) * (x3 - x4)) / d;
  return [x1 + t * (x2 - x1), z1 + t * (z2 - z1)];
}
