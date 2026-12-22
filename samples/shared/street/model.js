// Small, authored street models. Metres, local +Z out of the shop, +X to a visitor's right.
// Each model has three additive layers. Only the large shapes need to be seen from the next block.
// Instances share their geometry and the entire street uses one batch, plus one for shop glass.
import * as THREE from 'three';

export const TAU = 2 * Math.PI;
export const surface = (color, rough = 0.72, metal = 0, night = 0, day = 0, tile = null) => ({ color, rough, metal, night, day, tile });
export const metal = (color, rough = 0.34) => surface(color, rough, 0.68);
export const lit = (color, night = 1.2, day = 0.1) => surface(color, 0.38, 0.1, night, day);
export const glass = { color: 0x88abb6, glass: true };
export const enamel = surface(0x19282b, 0.45, 0.34);
export const brass = metal(0xd7a864);
export const trim = metal(0x645041);
export const ink = 0x171b1f;
export const cream = 0xede0c8;
export const lamp = lit(0xffda92, 2.4, 0.32);

const plain = { u0: 0.992, v0: 0.008, u1: 0.992, v1: 0.008 };
const up = new THREE.Vector3(0, 1, 0), forward = new THREE.Vector3(0, 0, 1);
const paint = new THREE.Color(), a = new THREE.Vector3(), b = new THREE.Vector3();
const key = (m) => m.glass ? 3 : 0;

class Layer {
  constructor() {
    this.xyz = []; this.rgb = []; this.n = []; this.uv = []; this.surf = []; this.index = [];
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.xyz, 3));
    g.setAttribute('normal', new THREE.Int8BufferAttribute(this.n, 3, true));
    g.setAttribute('color', new THREE.Uint8BufferAttribute(this.rgb, 3, true));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aFinish', new THREE.Uint8BufferAttribute(this.surf, 4, true));
    g.setIndex(this.index);
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

// A translated and turned frame writing straight into the model. No mesh or material per part.
export class Frame {
  constructor(model, x = 0, y = 0, z = 0, angle = 0, level = 0) {
    this.model = model; this.desk = model.desk;
    this.x = x; this.y = y; this.z = z; this.angle = angle; this.level = level;
    this.c = Math.cos(angle); this.s = Math.sin(angle);
  }
  at(x, y, z, angle = 0, level = this.level) {
    return new Frame(this.model, this.x + this.c * x + this.s * z, this.y + y, this.z - this.s * x + this.c * z, this.angle + angle, level);
  }
  get close() { return this.at(0, 0, 0, 0, 1); }
  get fine() { return this.at(0, 0, 0, 0, 2); }
  print(tile, night = 0, day = 0) {
    const t = this.model.tiles[tile];
    if (!t) throw Error('Missing street artwork ' + tile);
    return surface(0xffffff, 0.58, 0.04, night, day, t);
  }
  // Corners in counterclockwise order, starting at the lower left. Either one shade or a value per corner.
  face(points, material, shade = 1) {
    const layer = this.model.layers[this.level + key(material)];
    const first = layer.xyz.length / 3, { u0, u1, v0, v1 } = material.tile || plain;
    const [p, q, r] = points;
    a.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    b.set(r[0] - p[0], r[1] - p[1], r[2] - p[2]);
    a.cross(b).normalize();
    const nx = Math.round((a.x * this.c + a.z * this.s) * 127), ny = Math.round(a.y * 127), nz = Math.round((a.z * this.c - a.x * this.s) * 127);
    paint.setHex(material.color ?? material);
    for (let i = 0; i < points.length; i++) {
      const [x, y, z] = points[i], k = 255 * (typeof shade === 'number' ? shade : shade[i]);
      layer.xyz.push(this.x + this.c * x + this.s * z, this.y + y, this.z - this.s * x + this.c * z);
      layer.n.push(nx, ny, nz);
      layer.rgb.push(Math.min(255, paint.r * k + 0.5), Math.min(255, paint.g * k + 0.5), Math.min(255, paint.b * k + 0.5));
      layer.uv.push(i === 1 || i === 2 ? u1 : u0, i < 2 ? v0 : v1);
      layer.surf.push((material.rough ?? 0.72) * 255, (material.metal || 0) * 255, (material.night || 0) * 63, (material.day || 0) * 255);
      if (i >= 2) layer.index.push(first, first + i - 1, first + i);
    }
  }
  panel(x, y, z, w, h, mat, shade = 1) {
    const l = x - w / 2, r = x + w / 2, t = y + h / 2, d = y - h / 2;
    this.face([[l, d, z], [r, d, z], [r, t, z], [l, t, z]], mat, shade);
  }
  box(x, y, z, w, h, d, mat, faces = 'frbltu') {
    const l = x - w / 2, r = x + w / 2, t = y + h / 2, v = y - h / 2, f = z + d / 2, g = z - d / 2;
    const A = [l, v, f], B = [r, v, f], C = [r, t, f], D = [l, t, f], E = [l, v, g], F = [r, v, g], G = [r, t, g], H = [l, t, g];
    if (faces.includes('f')) this.face([A, B, C, D], mat);
    if (faces.includes('r')) this.face([B, F, G, C], mat);
    if (faces.includes('b')) this.face([F, E, H, G], mat);
    if (faces.includes('l')) this.face([E, A, D, H], mat);
    if (faces.includes('t')) this.face([D, C, G, H], mat);
    if (faces.includes('u')) this.face([E, F, B, A], mat, 0.74);
  }
  // The foundation of a front `w` m wide, for the end of it where the street falls away.
  plinth(w, d = 0.9, z = 0.44, drop = 1.3, mat = 0x8b867c) { this.box(0, -drop / 2, z, w, drop, d, mat, 'frlt'); }
  // Radius at the bottom and top. The ends are optional so stacked castings can omit buried faces.
  round(x, y, z, r, h, mat, n = 10, top = r, caps = 't') {
    const ring = (r, y) => Array.from({ length: n }, (_, i) => [x + r * Math.sin(i * TAU / n), y, z + r * Math.cos(i * TAU / n)]);
    const bot = ring(r, y - h / 2), rim = ring(top, y + h / 2);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      this.face([bot[i], bot[j], rim[j], rim[i]], mat, [0.83, 0.83, 1, 1]);
    }
    if (caps.includes('t')) this.face(rim, mat);
    if (caps.includes('b')) this.face(bot.reverse(), mat, 0.75);
  }
  // A square or rectangular extrusion between arbitrary points.
  beam(p, q, w, mat, h = w) {
    const dir = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize();
    const side = new THREE.Vector3().crossVectors(Math.abs(dir.y) > 0.99 ? forward : up, dir).normalize();
    const normal = new THREE.Vector3().crossVectors(dir, side);
    const end = (v) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, t]) =>
      new THREE.Vector3(...v).addScaledVector(side, w * u * 0.5).addScaledVector(normal, h * t * 0.5).toArray());
    const A = end(p), B = end(q);
    for (let i = 0; i < 4; i++) this.face([A[i], A[(i + 1) % 4], B[(i + 1) % 4], B[i]], mat);
    this.face(A.reverse(), mat); this.face(B, mat);
  }
}

function finishes(map, clock, flow) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, map });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uStreetNight = clock;
    shader.uniforms.uFlow = flow;
    // A value of one in the daylight byte marks a moving glint. Its phase travels along the
    // fountain jets and the pool rings, without uploading geometry or invalidating cached shadows.
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aFinish; varying vec4 vFinish; uniform float uFlow;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vFinish = aFinish;
        if (aFinish.w > 0.99) {
          float f = 0.5 + 0.5 * cos(aFinish.z * 25.13274 - uFlow);
          vFinish.zw = vec2(0.16, 0.05 + f * f * 0.6);
        }`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vFinish; uniform float uStreetNight;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFinish.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * (vFinish.w + 4.0 * vFinish.z * uStreetNight);');
  };
  m.customProgramCacheKey = () => 'atl-street-finishes';
  return m;
}

export class StreetModels {
  /** groundAt(x, z), world frame: the ground a model stands on (flat without it). */
  constructor(art, desk, offset, groundAt = null) {
    this.art = art; this.desk = desk; this.offset = offset; this.groundAt = groundAt;
    this.clock = { value: 0 }; this.flow = { value: 0 };
    this.sources = new Map(); this.instances = []; this.draws = [];
  }
  /** Height of the ground at a point of the bake frame; along a front `span` m wide, the middle of its two ends. */
  ground(x, z, yaw = 0, span = 0) {
    if (!this.groundAt) return 0;
    const u = x - this.offset.x, v = z - this.offset.z;
    if (!span) return this.groundAt(u, v);
    const a = Math.cos(yaw) * span / 2, b = -Math.sin(yaw) * span / 2;
    return (this.groundAt(u + a, v + b) + this.groundAt(u - a, v - b)) / 2;
  }
  // A name identifies one reusable local model. Placement in the map's bake frame, y above the ground there.
  put(name, x, y, z, yaw, build, distances, span = 0) {
    const g = this.ground(x, z, yaw, span);
    this.place(name, x, g + y, z, yaw, build, distances);
    return g;
  }
  // The same at a height of the world (a bridge's parts, a replacement for placed furniture).
  place(name, x, y, z, yaw, build, distances = [180, 75, 32]) {
    if (!this.sources.has(name)) {
      const model = { layers: Array.from({ length: 6 }, () => new Layer()), desk: this.desk, tiles: this.art.tiles };
      build(new Frame(model));
      this.sources.set(name, model.layers.map((l) => l.index.length ? l.geometry() : null));
    }
    const matrix = new THREE.Matrix4().makeRotationY(yaw).setPosition(x - this.offset.x, y, z - this.offset.z);
    this.instances.push({ name, matrix, distances });
  }
  build() {
    const group = new THREE.Group();
    group.name = 'Atlanta street details';
    const materials = [finishes(this.art.map, this.clock, this.flow),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.31, metalness: 0.12, transparent: true, opacity: 0.23, depthWrite: false })];
    const stats = this.stats = { models: this.sources.size, placements: this.instances.length, vertices: 0, triangles: 0 };
    for (const [pass, material] of materials.entries()) {
      const pieces = [], ids = new Map();
      let vertices = 0, indices = 0;
      for (const { name, matrix, distances } of this.instances) for (let k = 0; k < 3; k++) {
        const g = this.sources.get(name)[pass * 3 + k];
        if (!g) continue;
        if (!ids.has(g)) {
          ids.set(g, -1); vertices += g.attributes.position.count; indices += g.index.count;
        }
        pieces.push({ g, matrix, distance: distances[k] });
      }
      if (!pieces.length) continue;
      stats.vertices += vertices; stats.triangles += indices / 3;
      const batch = new THREE.BatchedMesh(pieces.length, vertices, indices, material);
      batch.name = pass ? 'Atlanta display glass' : 'Atlanta street models';
      batch.sortObjects = !!pass; batch.frustumCulled = false;
      batch.castShadow = !pass && this.desk; batch.receiveShadow = !pass;
      if (pass) batch.renderOrder = 2;
      for (const g of ids.keys()) ids.set(g, batch.addGeometry(g));
      // Every source already has both bounds. After upload this batch
      // only updates the visibility of its placements.
      batch.geometry.userData.ownArrays = true;
      for (const { g, matrix, distance } of pieces) {
        const id = batch.addInstance(ids.get(g)), c = g.boundingSphere.center.clone().applyMatrix4(matrix);
        batch.setMatrixAt(id, matrix);
        const d = distance * (this.desk ? 1 : 0.78) + g.boundingSphere.radius;
        this.draws.push({ batch, id, x: c.x, y: c.y, z: c.z, far: d * d, active: true });
      }
      group.add(batch);
    }
    this.sources.clear(); this.instances.length = 0;
    return group;
  }
  update(p, darkness = 0, dt = 0) {
    this.clock.value = darkness;
    this.flow.value = (this.flow.value + 12 * dt) % TAU;
    for (const d of this.draws) {
      const d2 = p ? (d.x - p.x) ** 2 + (d.z - p.z) ** 2 + (d.y - p.y) ** 2 : 0;
      const active = d2 < d.far * (d.active ? 1.08 : 1);
      if (active !== d.active) d.batch.setVisibleAt(d.id, d.active = active);
    }
  }
}
