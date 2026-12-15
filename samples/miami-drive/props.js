// Miami's loose props on the engine's LooseProps (world): its cones plus the café sets (chairs, tables with parasols),
// bins, crates, a stack of cardboard boxes and beach loungers and umbrellas, made here as extra types; and the beach
// ramps (height bumps both the car and the props stand on).
//
//   const props = new LooseProps({ scene, physics, spots, types: MIAMI_TYPES }); addRamps(scene, ramps);
//   fixedUpdate: car step; props.couple(car.vc); props.step(dt) · update: props.render(alpha)
import * as THREE from 'three';
import { LOOSE_TYPES } from '@vibe/engine/world';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const tint = (g, rgb) => { g = g.index ? g.toNonIndexed() : g; if (g.attributes.uv) g.deleteAttribute('uv'); const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set(rgb, i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };
function chairGeometry() {
  const P = [];
  const metal = [0.75, 0.76, 0.78], seat = [0.08, 0.5, 0.55];
  P.push(tint(new THREE.BoxGeometry(0.42, 0.04, 0.42).translate(0, 0.02, 0), seat));
  P.push(tint(new THREE.BoxGeometry(0.42, 0.4, 0.04).translate(0, 0.22, 0.2), seat));
  for (const [x, z] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) P.push(tint(new THREE.CylinderGeometry(0.015, 0.015, 0.42, 6).translate(x, -0.21, z), metal));
  return mergeGeometries(P);
}
function tableGeometry() {
  const P = [];
  P.push(tint(new THREE.CylinderGeometry(0.38, 0.38, 0.04, 20).translate(0, 0.35, 0), [0.92, 0.9, 0.86]));
  P.push(tint(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 8).translate(0, 0.0, 0), [0.2, 0.2, 0.22]));
  P.push(tint(new THREE.CylinderGeometry(0.22, 0.24, 0.04, 16).translate(0, -0.35, 0), [0.2, 0.2, 0.22]));
  // a café parasol through the table: pole, ribs and an eight-panel canopy in alternating stripes with a scalloped hem
  P.push(tint(new THREE.CylinderGeometry(0.02, 0.02, 1.95, 6).translate(0, 1.3, 0), [0.85, 0.85, 0.82]));
  const pan = 8, Rr = 1.15;
  for (let k = 0; k < pan; k++) {
    const a0 = (k / pan) * Math.PI * 2, a1 = ((k + 1) / pan) * Math.PI * 2, am = (a0 + a1) / 2;
    const g = new THREE.BufferGeometry();
    const tip = [0, 2.42, 0], e0 = [Math.cos(a0) * Rr, 2.0, Math.sin(a0) * Rr], e1 = [Math.cos(a1) * Rr, 2.0, Math.sin(a1) * Rr];
    const sag = [Math.cos(am) * Rr * 0.97, 2.06, Math.sin(am) * Rr * 0.97];
    const hem = [Math.cos(am) * Rr * 0.96, 1.9, Math.sin(am) * Rr * 0.96];
    g.setAttribute('position', new THREE.Float32BufferAttribute([...tip, ...e1, ...sag, ...tip, ...sag, ...e0, ...e0, ...sag, ...hem, ...sag, ...e1, ...hem], 3));
    g.computeVertexNormals();
    P.push(tint(g, k % 2 ? [0.95, 0.94, 0.9] : [0.1, 0.55, 0.6]));
  }
  return mergeGeometries(P.map((g) => { if (!g.attributes.normal) g.computeVertexNormals(); return g; }));
}
function loungerGeometry() {
  const P = [], wood = [0.92, 0.9, 0.86], cloth = [0.12, 0.6, 0.7];
  P.push(tint(new THREE.BoxGeometry(0.62, 0.05, 1.3).translate(0, -0.02, 0.3), cloth));                         // flat part
  P.push(tint(new THREE.BoxGeometry(0.62, 0.05, 0.7).rotateX(-0.75).translate(0, 0.12, -0.6), cloth));        // back rest
  for (const [x, z] of [[-0.28, -0.75], [0.28, -0.75], [-0.28, 0.85], [0.28, 0.85]]) P.push(tint(new THREE.BoxGeometry(0.04, 0.18, 0.04).translate(x, -0.12, z), wood));
  return mergeGeometries(P);
}
function parasolGeometry() { // a folded beach umbrella
  const P = [tint(new THREE.CylinderGeometry(0.02, 0.02, 2.2, 6), [0.9, 0.9, 0.86])];
  P.push(tint(new THREE.CylinderGeometry(0.03, 0.11, 1.0, 8).translate(0, 0.55, 0), [0.95, 0.45, 0.2]));
  return mergeGeometries(P);
}
function binGeometry() {
  const P = [];
  P.push(tint(new THREE.CylinderGeometry(0.27, 0.24, 0.92, 18).translate(0, -0.04, 0), [0.1, 0.42, 0.32]));
  P.push(tint(new THREE.CylinderGeometry(0.29, 0.29, 0.1, 18).translate(0, 0.45, 0), [0.08, 0.08, 0.09]));
  return mergeGeometries(P);
}


/** The engine's cone, drum and barrier plus Miami's own (LooseProps types: mass kg, box half extents, restitution, geometry). */
export const MIAMI_TYPES = {
  ...LOOSE_TYPES,
  bin: { mass: 14, half: [0.28, 0.5, 0.28], e: 0.25, geometry: binGeometry },
  crate: { mass: 22, half: [0.36, 0.36, 0.36], e: 0.2, geometry: () => tint(new THREE.BoxGeometry(0.72, 0.72, 0.72), [0.55, 0.38, 0.2]) },
  box: { mass: 4, half: [0.28, 0.24, 0.28], e: 0.3, geometry: () => tint(new THREE.BoxGeometry(0.56, 0.48, 0.56), [0.66, 0.5, 0.32]) },
  chair: { mass: 5, half: [0.22, 0.42, 0.24], e: 0.3, geometry: chairGeometry },
  table: { mass: 9, half: [0.38, 0.37, 0.38], e: 0.25, geometry: tableGeometry },
  lounger: { mass: 11, half: [0.33, 0.2, 0.95], e: 0.25, geometry: loungerGeometry },
  parasol: { mass: 6, half: [0.12, 1.1, 0.12], e: 0.3, geometry: parasolGeometry },
};

/** The ramps' visuals (their heights come from rampHeight through the physics ground). */
export function addRamps(scene, ramps) {
  const group = new THREE.Group(); group.name = 'ramps';
  for (const r of ramps) group.add(rampMesh(r));
  scene.add(group);
  return group;
}

// ------------------------------------------------------------------ ramps
/** Height of the ramps at (x, z) (0 outside): a wedge rising over len to height, with a short flat top, then a drop. */
export function rampHeight(ramps, x, z) {
  let h = 0;
  for (const r of ramps) {
    const dx = x - r.x, dz = z - r.z, c = Math.cos(r.yaw), s = Math.sin(r.yaw);
    // ramp frame: u along the run (0 at the toe, len at the lip), v across
    const u = -(dx * s + dz * c), v = dx * c - dz * s;
    if (Math.abs(v) > r.width / 2 || u < 0 || u > r.len + 0.6) continue;
    const t = Math.min(1, u / r.len), y = r.height * (t * t * 0.35 + t * 0.65);
    h = Math.max(h, y);
  }
  return h;
}
function rampMesh(r) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.85 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x3a2e24, roughness: 0.9 });
  const N = 16, pos = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const u = (i / N) * r.len, t = u / r.len, y = r.height * (t * t * 0.35 + t * 0.65);
    pos.push(-r.width / 2, y + 0.04, -u, r.width / 2, y + 0.04, -u);
    if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const top = new THREE.BufferGeometry(); top.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); top.setIndex(idx); top.computeVertexNormals();
  const deck = new THREE.Mesh(top, wood); deck.castShadow = deck.receiveShadow = true; g.add(deck);
  // planks (dark gaps) and side frames
  for (let i = 1; i < 14; i++) {
    const u = (i / 14) * r.len, t = u / r.len, y = r.height * (t * t * 0.35 + t * 0.65);
    const plank = new THREE.Mesh(new THREE.BoxGeometry(r.width, 0.012, 0.03), dark); plank.position.set(0, y + 0.05, -u); g.add(plank);
  }
  for (const sx of [-1, 1]) {
    const sh = new THREE.Shape(); sh.moveTo(0, 0);
    for (let i = 0; i <= N; i++) { const u = (i / N) * r.len, t = u / r.len; sh.lineTo(u, r.height * (t * t * 0.35 + t * 0.65)); }
    sh.lineTo(r.len, 0); sh.closePath();
    const side = new THREE.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: false });
    side.rotateY(Math.PI / 2); side.translate(sx * r.width / 2 - (sx > 0 ? 0 : 0.08), 0, 0);
    const m = new THREE.Mesh(side, dark); m.castShadow = true; g.add(m);
  }
  g.position.set(r.x, r.y ?? 0, r.z); g.rotation.y = r.yaw;
  return g;
}
