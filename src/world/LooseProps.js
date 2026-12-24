// LooseProps: light objects a car knocks over (traffic cones, channelizer drums, plastic road barriers, and any types a
// game adds) as box bodies on their own main-thread DynamicsWorld, drawn as one InstancedMesh per type through
// PoseInterpolator; `roadworks()` lays out a lane closure of them.
//
//   const loose = new LooseProps({ scene, physics, spots: roadworks({ x, z, heading, width: 2.4 }) });
//   fixedUpdate(dt): car.step(dt, controls, physics); const hit = loose.couple(car); loose.step(dt);
//   update(dt, alpha): loose.render(alpha);
//   if (hit > 1) sfx.play('impact.wood', { at: loose.hitPosition, gain: Math.min(1, hit / 12) });
//
// API
//   LOOSE_TYPES   { cone, drum, barrier }: each { mass (kg), half: [x, y, z] (m, box half extents; long axis Z),
//                 e (restitution of a car hit), geometry() -> vertex-coloured BufferGeometry centred on the box }.
//                 Pass `types: { ...LOOSE_TYPES, crate: {...} }` to add a game's own.
//   new LooseProps({ scene, physics, spots: [{ type, x, z, y?, yaw? }], types = LOOSE_TYPES, castShadow = true })
//                 physics: the PhysicsWorld (ground and static colliders the props stand on and hit); y defaults to
//                 the ground height there. draw: (body, matrix) => void draws them in the caller's own way (StreetLife's
//                 batch) in place of the InstancedMeshes; scene and castShadow are not read then. Bodies start awake and fall asleep where they settle.
//   step(dt)      the fixed step (after couple). Asleep props cost an isAwake read each.
//   couple(car)   a VehicleController (position, quaternion, velocity, spec.obb, spec.mass) against the props: returns
//                 the strongest hit's closing speed this step (m/s, 0 when none); hitPosition / hitType say where and what
//   render(alpha = 1)  instance matrices of the props that moved, blended between the last two steps
//   reset()       every prop back on its spot, asleep;  awake (count);  bodies [{ id, type, slot }];  dispose()
//   roadworks({ x, z, heading, width = 2.4, length = 30, side = 1 }) -> spots   a lane closure (below)
//
// Coupling: the VehicleController treats DynamicsWorld bodies bridged into its PhysicsWorld as immovable walls (ENGINE.md:
// the vehicle does not couple both ways), so these bodies are NOT bridged. couple() runs after each car step: it
// tests each nearby prop's box (projected on the car's axes) against the car's body box, and resolves a hit as an
// impulse between the car and a prop a few kg to a few tens of kg: the prop takes J = m (1 + e) v_rel along the
// contact normal plus a lift and an off-centre spin, the car loses J / M (a light prop costs a little speed, a barrier
// more), and the prop is pushed out of the box so it is not hit twice. Deterministic for a given input (the "random"
// spin comes from the body id). The props' spin is damped (angularDamping 1), so a cone hit at 50 km/h flies a few
// metres high and settles within seconds instead of hopping on its spin. Nothing allocated per step or frame once warm
// (a hit's impulse costs a few boxed doubles in DynamicsWorld; test/loose-props.mjs).
import * as THREE from 'three';
import { DynamicsWorld } from '../physics/dynamics/DynamicsWorld.js';
import { box as boxShape } from '../physics/dynamics/shapes.js';
import { PoseInterpolator } from '../core/PoseInterpolator.js';
import { movingCaster } from '../render/ShadowCache.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const ORANGE = [1.0, 0.28, 0.03], WHITE = [0.9, 0.9, 0.9], BLACK = [0.1, 0.1, 0.1];

/**
 * Vertex colours per triangle by the height of its centre (non-indexed, no uv: the parts merge).
 * @param {THREE.BufferGeometry} g
 * @param {(y: number) => number[]} colorAt  rgb for a triangle centred at height y
 */
function paint(g, colorAt) {
  g = g.index ? g.toNonIndexed() : g;
  if (g.attributes.uv) g.deleteAttribute('uv');
  const p = g.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i += 3) {
    const rgb = colorAt((p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3);
    for (let k = 0; k < 3; k++) c.set(rgb, (i + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
const lathe = (rys) => new THREE.LatheGeometry(rys.map(([r, y]) => new THREE.Vector2(r, y)), 16);

/** Traffic cone, 0.72 m: a black base and an orange body with two white reflective collars. */
function coneGeometry() {
  const base = paint(new THREE.BoxGeometry(0.34, 0.04, 0.34).translate(0, -0.34, 0), () => BLACK);
  const body = paint(lathe([[0.14, -0.32], [0.1, 0], [0.087, 0.09], [0.068, 0.16], [0.057, 0.22], [0.03, 0.34]]),
    (y) => ((y > 0 && y < 0.09) || (y > 0.16 && y < 0.22) ? WHITE : ORANGE));
  return mergeGeometries([base, body]);
}
/** Channelizer drum, 1 m by 0.6 m: a black ballast ring, an orange barrel with two white bands, a cap. */
function drumGeometry() {
  const ring = paint(lathe([[0.3, -0.5], [0.3, -0.44], [0.25, -0.42]]), () => BLACK);
  const body = paint(lathe([[0.27, -0.44], [0.27, -0.1], [0.265, 0.05], [0.26, 0.2], [0.255, 0.32], [0.25, 0.46], [0.2, 0.5]]),
    (y) => ((y > -0.1 && y < 0.05) || (y > 0.2 && y < 0.32) ? WHITE : ORANGE));
  const cap = paint(new THREE.CircleGeometry(0.2, 16).rotateX(-Math.PI / 2).translate(0, 0.5, 0), () => ORANGE);
  return mergeGeometries([ring, body, cap]);
}
/** Plastic road barrier, 2 x 0.5 x 0.9 m (long along Z): a tapered profile in three slices, orange with a white band. */
function barrierGeometry() {
  const slice = (pts, rgb) => {
    const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    return paint(new THREE.ExtrudeGeometry(s, { depth: 1.94, bevelEnabled: false }).translate(0, 0, -0.97), () => rgb);
  };
  return mergeGeometries([
    slice([[-0.25, -0.45], [0.25, -0.45], [0.2, -0.1], [0.18, 0.12], [-0.18, 0.12], [-0.2, -0.1]], ORANGE),
    slice([[-0.18, 0.12], [0.18, 0.12], [0.16, 0.3], [-0.16, 0.3]], WHITE),
    slice([[-0.16, 0.3], [0.16, 0.3], [0.12, 0.45], [-0.12, 0.45]], ORANGE),
  ]);
}

/** @typedef {{ mass: number, half: number[], e: number, geometry: () => THREE.BufferGeometry }} LooseType */
/** The engine's loose props: a cone flies, a drum tumbles, an empty barrier slides and tips. @type {Record<string, LooseType>} */
export const LOOSE_TYPES = {
  cone: { mass: 3.5, half: [0.17, 0.36, 0.17], e: 0.35, geometry: coneGeometry },
  drum: { mass: 9, half: [0.29, 0.5, 0.29], e: 0.2, geometry: drumGeometry },
  barrier: { mass: 32, half: [0.25, 0.45, 1.0], e: 0.25, geometry: barrierGeometry },
};

/** @typedef {{ type: string, x: number, z: number, y?: number, yaw?: number }} LooseSpot */

const _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), _p = new THREE.Vector3(), _n = new THREE.Vector3(), _w = new THREE.Vector3(), _m = new THREE.Matrix4();
const _o = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() }, ONE = new THREE.Vector3(1, 1, 1);

export class LooseProps {
  /**
   * @param {{ scene: THREE.Object3D, physics: import('../physics/PhysicsWorld.js').PhysicsWorld, spots: LooseSpot[],
   *   types?: Record<string, LooseType>, castShadow?: boolean, cell?: number, settle?: number, contacts?: number, draw?: ((body: any, matrix: THREE.Matrix4) => void) | null }} o
   *   cell: group the same type by its starting cell (metres) for frustum culling on large maps.
   *   Groups share geometry and follow their members' actual positions even outside that cell.
   *   settle: a prop first drops onto the ground when the car of couple() is this near (metres), and sleeps until then:
   *   for hundreds of them over a large map. Default: all of them in the first steps.
   */
  constructor({ scene, physics, spots, types = LOOSE_TYPES, castShadow = true, cell = 0, settle = Infinity, contacts = 8192, draw = null }) {
    this.scene = scene; this.draw = draw;
    this.types = types; this.settle = settle;
    const maxBodies = Math.max(64, spots.length);
    this.dyn = new DynamicsWorld({ physics, substeps: 2, maxBodies, maxContacts: contacts, sleep: { linear: 0.08, angular: 0.08, time: 0.6 } });
    /** @type {{ id: number, type: string, batch: string, slot: number, T: LooseType, pose: { position: THREE.Vector3, quaternion: THREE.Quaternion }, smooth: PoseInterpolator, start: number[], awake: boolean, draw: boolean, fresh: boolean }[]} */
    this.bodies = [];
    /** @type {Record<string, THREE.InstancedMesh>} */
    this.meshes = {};
    this.dirtyBounds = [];
    /** Where and what the strongest hit of the last couple() was. */
    this.hitPosition = new THREE.Vector3();
    this.hitType = '';
    const key = s => cell > 0 ? s.type + '/' + Math.floor(s.x / cell) + '/' + Math.floor(s.z / cell) : s.type;
    const counts = new Map(), geos = new Map();
    for (const s of spots) {
      if (!types[s.type]) throw new Error(`LooseProps: unknown type '${s.type}' (known: ${Object.keys(types).join(', ')})`);
      const id = key(s);
      if (!counts.has(id)) counts.set(id, { type: s.type, n: 0 });
      counts.get(id).n++;
    }
    this.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.05, side: THREE.DoubleSide, name: 'loose-props' });
    for (const [id, { type: t, n }] of draw ? [] : counts) {
      if (!geos.has(t)) geos.set(t, types[t].geometry());
      const mesh = new THREE.InstancedMesh(geos.get(t), this.material, n);
      mesh.castShadow = castShadow; mesh.receiveShadow = true; mesh.name = `loose-${t}`; movingCaster(mesh);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = cell > 0;
      mesh.count = 0;
      scene.add(mesh);
      this.meshes[id] = mesh;
    }
    for (const s of spots) {
      const T = types[s.type], h = T.half;
      const y = (s.y ?? physics.getGroundHeight(s.x, s.z)) + h[1] + 0.01;
      _q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, s.yaw || 0);
      const id = this.dyn.addBody({ shape: boxShape(h[0], h[1], h[2]), position: [s.x, y, s.z], quaternion: [_q.x, _q.y, _q.z, _q.w], mass: T.mass, friction: 0.6, restitution: 0.15, angularDamping: 1, kind: 'prop' });
      const pose = { position: new THREE.Vector3(s.x, y, s.z), quaternion: _q.clone() };
      const batch = key(s);
      this.bodies.push({ id, type: s.type, batch, slot: draw ? this.bodies.length : this.meshes[batch].count++, T, pose, smooth: new PoseInterpolator(pose), start: [s.x, y, s.z, _q.x, _q.y, _q.z, _q.w], awake: true, draw: true, fresh: settle < Infinity });
      if (settle < Infinity) { this.dyn.sleep(id); this.bodies[this.bodies.length - 1].awake = false; }
    }
    this.render(1);
    if (cell > 0) for (const mesh of Object.values(this.meshes)) mesh.computeBoundingSphere();
  }

  /** Bodies awake now. */
  get awake() { let n = 0; for (const b of this.bodies) if (this.dyn.isAwake(b.id)) n++; return n; }

  /** The fixed step: the world, then the poses of the props that were awake (one more step after they fall asleep). */
  step(dt) {
    this.dyn.step(dt);
    for (const b of this.bodies) {
      const a = this.dyn.isAwake(b.id);
      if (!a && !b.awake) continue;
      b.smooth.save();
      this.dyn.getPose(b.id, b.pose.position, b.pose.quaternion);
      b.awake = a; b.draw = true;
    }
  }

  /**
   * The car against the props (see the header). Call after the car's step, before step().
   * @param {import('../physics/VehicleController.js').VehicleController} car  (reads position, quaternion, spec.obb and
   *   spec.mass; takes the hits' J / M from velocity)
   * @returns {number} the strongest hit's closing speed (m/s), 0 when none
   */
  couple(car) {
    const S = car.spec, P = car.position, Q = car.quaternion, V = car.velocity, M = S.mass;
    const hx = S.obb.half[0], hy = S.obb.half[1], hz = S.obb.half[2], cy = S.obb.centerY;
    let strongest = 0;
    const qi = _q.copy(Q).invert(), lp = _p, nrm = _n, w = _w;
    for (const b of this.bodies) { // the poses step() keeps (no query call: its computed arguments would be boxed)
      const bp = b.pose.position, wx = bp.x, wy = bp.y, wz = bp.z, h = b.T.half, id = b.id;
      if (b.fresh && Math.abs(wx - P.x) < this.settle && Math.abs(wz - P.z) < this.settle) { b.fresh = false; this.dyn.wake(id); }
      if (Math.abs(wx - P.x) > 4 || Math.abs(wz - P.z) > 4 || wy < P.y - 1 || wy > P.y + 3) continue;
      lp.set(wx - P.x, wy - P.y - cy, wz - P.z).applyQuaternion(qi);
      // the prop's box in the car frame: its half extent along each car axis (R = car^-1 * prop)
      _m.makeRotationFromQuaternion(_r.copy(b.pose.quaternion).premultiply(qi));
      const e = _m.elements;
      const ex = Math.abs(e[0]) * h[0] + Math.abs(e[4]) * h[1] + Math.abs(e[8]) * h[2];
      const ey = Math.abs(e[1]) * h[0] + Math.abs(e[5]) * h[1] + Math.abs(e[9]) * h[2];
      const ez = Math.abs(e[2]) * h[0] + Math.abs(e[6]) * h[1] + Math.abs(e[10]) * h[2];
      const ox = hx + ex - Math.abs(lp.x), oz = hz + ez - Math.abs(lp.z), oy = hy + ey - Math.abs(lp.y);
      if (ox <= 0 || oz <= 0 || oy <= 0) continue;
      // contact normal (car frame): the axis of least penetration, then to world
      if (ox < oz) nrm.set(Math.sign(lp.x), 0, 0); else nrm.set(0, 0, Math.sign(lp.z));
      nrm.applyQuaternion(Q);
      this.dyn.getVelocity(id, w, null);
      const vrel = (V.x - w.x) * nrm.x + (V.z - w.z) * nrm.z;
      if (vrel <= 0.2) continue;
      const J = b.T.mass * (1 + b.T.e) * vrel;
      const seed = ((id * 2654435761) >>> 0) / 4294967296 - 0.5;
      // the impulse at a point above the centre and off to one side: the prop tumbles
      this.dyn.applyImpulse(id, wx + seed * 0.2, wy + h[1] * 0.5, wz - seed * 0.2, nrm.x * J, J * (0.18 + 0.12 * Math.min(1, vrel / 15)), nrm.z * J);
      V.x -= nrm.x * J / M; V.z -= nrm.z * J / M; // the car pays J / M along the normal
      const push = (ox < oz ? ox : oz) + 0.02; // out of the box along the normal: the next step does not hit it again
      this.dyn.setPose(id, wx + nrm.x * push, wy, wz + nrm.z * push);
      if (vrel > strongest) { strongest = vrel; this.hitPosition.set(wx, wy, wz); this.hitType = b.type; }
    }
    return strongest;
  }

  /** Instance matrices of the props that moved, blended by the engine's alpha. @param {number} [alpha] */
  render(alpha = 1) {
    for (const b of this.bodies) {
      if (!b.draw) continue;
      if (b.awake) b.smooth.apply(_o, alpha); else b.smooth.apply(_o, 1); // asleep: its final pose, then nothing until it wakes
      // (an if, not `b.awake ? alpha : 1`: TurboFan boxes that double-or-Smi for the call, 16 B per prop)
      _m.compose(_o.position, _o.quaternion, ONE);
      if (this.draw) { this.draw(b, _m); if (!b.awake) b.draw = false; continue; }
      const mesh = this.meshes[b.batch];
      mesh.setMatrixAt(b.slot, _m);
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.frustumCulled && mesh.boundingSphere && !mesh.boundingSphere.isEmpty()) {
        mesh.boundingSphere.makeEmpty();
        this.dirtyBounds.push(mesh);
      }
      if (!b.awake) b.draw = false;
    }
    // Reuse the existing spheres. Rebuild each changed group once, even if many members moved.
    for (let i = 0; i < this.dirtyBounds.length; i++) this.dirtyBounds[i].computeBoundingSphere();
    this.dirtyBounds.length = 0;
  }

  /** Every prop back on its spot, standing still and asleep. */
  reset() {
    for (const b of this.bodies) {
      const s = b.start;
      this.dyn.setPose(b.id, s[0], s[1], s[2], s[3], s[4], s[5], s[6]);
      this.dyn.setVelocity(b.id, 0, 0, 0, 0, 0, 0);
      this.dyn.sleep(b.id);
      b.pose.position.set(s[0], s[1], s[2]); b.pose.quaternion.set(s[3], s[4], s[5], s[6]);
      b.smooth.snap(); b.awake = false; b.draw = true;
    }
    this.render(1);
  }

  /** Remove the meshes and free their geometry and material. */
  dispose() {
    const geos = new Set();
    for (const t in this.meshes) { const m = this.meshes[t]; this.scene.remove(m); geos.add(m.geometry); m.dispose(); }
    for (const g of geos) g.dispose();
    this.material.dispose();
  }
}

/**
 * A lane closure of loose props: a taper of five cones from the kerb edge out to the traffic edge, then barriers end
 * to end along the traffic edge, then drums across the end. (x, z) is the closed lane's centre where the taper
 * starts; the closure runs `length` m along `heading` (yaw: 0 faces -Z). side 1: the kerb is on the right (traffic
 * passes on the left), -1 mirrored.
 * @param {{ x: number, z: number, heading: number, width?: number, length?: number, side?: number }} o
 * @returns {LooseSpot[]}
 */
export function roadworks({ x, z, heading, width = 2.4, length = 30, side = 1 }) {
  const fx = -Math.sin(heading), fz = -Math.cos(heading), rx = -fz, rz = fx; // forward and right
  const spots = [], edge = width / 2 - 0.3, taper = Math.min(12, length * 0.4);
  const at = (type, s, u, yaw = heading) => spots.push({ type, x: x + fx * s + rx * u * side, z: z + fz * s + rz * u * side, yaw });
  for (let i = 0; i < 5; i++) at('cone', (i / 4) * taper, edge - (2 * edge * i) / 4);
  const n = Math.max(1, Math.floor((length - taper - 3) / 2.05));
  for (let i = 0; i < n; i++) at('barrier', taper + 2 + i * 2.05, -edge + 0.05);
  for (let i = 0; i < 3; i++) at('drum', taper + 2 + n * 2.05 + 0.5, -edge + (edge * 2 * i) / 2);
  return spots;
}
