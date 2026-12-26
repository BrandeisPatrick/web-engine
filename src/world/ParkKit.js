// ParkKit: the props of a park corner modelled in Blender (tools/blender/park, one file: samples/public/park/kit.glb): a
// cast-iron lantern on a fluted post, a slatted bench, a split-rail fence, boulders, edging stones, a litter bin, a
// fingerpost, pebbles, fallen leaves, mushrooms. Scenery.js places them (parkCorner / countryRoad `kit`); by hand:
//
//   const kit = await loadParkKit(import.meta.env.BASE_URL + 'park/kit.glb');
//   scene.add(kit.build([['bench', 2, -4, Math.PI / 2], ['lantern', 3, -6], ['boulderA', -2, -7, 1.2, 0.8, -0.1]]));
//   //                   piece, x, z, yaw = 0, scale = 1, y = 0
//   scene.add(kit.build(kit.fence([[5, 8], [5, -20]], { seed: 3 })));
//   kit.lit.emissiveIntensity = 6;            // the lantern's bulb (kit.pieces.lantern.meta.lamp: where its light belongs)
//
// Every piece has a near level (a few thousand triangles) and a _mid one (a sixth of it): build(list, { fine: false }) takes
// the second, for a phone or for things nobody walks up to. build() merges what it is given into one mesh per material
// (timber, iron, stone, ... at most nine), so place a whole corner with one call; static, no per-piece culling.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mulberry32 } from './geom.js';

/**
 * @typedef {[piece: string, x: number, z: number, yaw?: number, scale?: number | [number, number, number], y?: number, lean?: number, pitch?: number]} ParkPlace
 *   a piece at x, z (metres), turned by yaw (0 as modelled: a bench's seat faces -Z), scaled, raised by y, leaning by `lean`
 *   (radians, sideways) and `pitch` (forwards)
 */
/**
 * @typedef {object} ParkPiece
 * @property {Record<string, any>} meta  what the model says of itself: `min`, `max` (metres), a lantern's `lamp`, a bench's `seat`
 * @property {Array<{ geometry: THREE.BufferGeometry, material: THREE.MeshStandardMaterial }>} near
 * @property {Array<{ geometry: THREE.BufferGeometry, material: THREE.MeshStandardMaterial }>} mid
 */

// what casts no shadow: glass and the light in it, and things as flat as the ground
const FLAT = new Set(['pebbles', 'leaves']), CLEAR = /Glass|Bulb/;

/** The park's props, ready to place. Make one with loadParkKit. */
export class ParkKit {
  /** @param {THREE.Object3D} scene  the file's scene: one node per piece and level */
  constructor(scene) {
    /** @type {Record<string, ParkPiece>} */
    this.pieces = {};
    /** @type {Record<string, THREE.MeshStandardMaterial>} by the file's names without 'Park ': Timber, Iron, Stone, Glass, Bulb, ... */
    this.materials = {};
    for (const n of scene.children) {
      const name = n.userData.name || n.name, mid = name.endsWith('_mid'), id = mid ? name.slice(0, -4) : name;
      const P = this.pieces[id] || (this.pieces[id] = { meta: {}, near: [], mid: [] }), parts = mid ? P.mid : P.near;
      n.updateMatrixWorld(true);
      n.traverse((m) => {
        if (!m.isMesh) return;
        const key = m.material.name.replace(/^Park /, ''), mat = this.materials[key] || (this.materials[key] = m.material);
        parts.push({ geometry: plain(m.geometry, m.matrixWorld), material: mat });
      });
      if (!mid) P.meta = n.userData;
    }
    for (const P of Object.values(this.pieces)) if (!P.mid.length) P.mid = P.near;
    const { Glass, Bulb } = this.materials;
    if (Glass) { Glass.depthWrite = false; Glass.opacity = 0.3; }
    /** The lantern's bulb: set its emissiveIntensity (0 by day; about 6 glows through a dusk bloom). */
    this.lit = Bulb || null;
  }

  /**
   * The pieces in one group: one merged mesh per material.
   * @param {ParkPlace[]} list
   * @param {{ fine?: boolean, shadows?: boolean }} [o]  fine false: the lighter level of every piece
   */
  build(list, { fine = true, shadows = true } = {}) {
    const group = new THREE.Group(), by = new Map(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), s = new THREE.Vector3();
    group.name = 'parkKit';
    for (const [id, x, z, yaw = 0, scale = 1, y = 0, lean = 0, pitch = 0] of list) {
      const P = this.pieces[id];
      if (!P) throw new Error(`ParkKit: no piece '${id}' (it has ${Object.keys(this.pieces).join(', ')})`);
      m.compose(p.set(x, y, z), q.setFromEuler(e.set(pitch, yaw, lean)), Array.isArray(scale) ? s.set(...scale) : s.setScalar(scale));
      for (const part of fine ? P.near : P.mid) {
        const key = part.material.name + (FLAT.has(id) ? ' flat' : '');
        if (!by.has(key)) by.set(key, { material: part.material, flat: FLAT.has(id), at: [] });
        by.get(key).at.push([part.geometry, m.clone()]);
      }
    }
    for (const [key, { material, flat, at }] of by) {
      const mesh = new THREE.Mesh(merged(at), material);
      mesh.name = key; mesh.receiveShadow = true;
      mesh.castShadow = shadows && !flat && !CLEAR.test(material.name);
      group.add(mesh);
    }
    return group;
  }

  /**
   * The places of a split-rail fence along a polyline of [x, z] points: posts about 2.4 m apart, each a little out of true,
   * two rails between neighbours. `skip(x, z)` true leaves a post out, and the rails to it (a gate).
   * @param {Array<[number, number]>} line
   * @param {{ seed?: number, spacing?: number, skip?: ((x: number, z: number) => boolean) | null }} [o]
   * @returns {ParkPlace[]}
   */
  fence(line, { seed = 1, spacing = 2.4, skip = null } = {}) {
    const out = [], rnd = mulberry32(seed), posts = [], heights = this.pieces.fencePost.meta.rails || [0.45, 0.98];
    for (let i = 0; i + 1 < line.length; i++) {
      const [ax, az] = line[i], [bx, bz] = line[i + 1], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / spacing));
      for (let k = 0; k <= n; k++) if (k < n || i + 2 === line.length) posts.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]);
    }
    const yaw = (a, b) => Math.atan2(-(b[1] - a[1]), b[0] - a[0]), gone = posts.map(([x, z]) => !!(skip && skip(x, z)));
    posts.forEach((p, i) => {
      if (gone[i]) return;
      const a = posts[Math.max(0, i - 1)], b = posts[Math.min(posts.length - 1, i + 1)], y = -0.02 - rnd() * 0.05;
      out.push(['fencePost', p[0], p[1], yaw(a, b) + (rnd() < 0.5 ? Math.PI : 0) + (rnd() - 0.5) * 0.08, 1, y, (rnd() - 0.5) * 0.04, (rnd() - 0.5) * 0.05]);
      const q = posts[i + 1];
      if (!q || gone[i + 1]) return;
      const L = Math.hypot(q[0] - p[0], q[1] - p[1]), t = yaw(p, q);
      // (each rail lies in the posts' mortises: the same height at both ends, give or take; a rail turned end for end is another rail)
      for (const h of heights) {
        const back = rnd() < 0.5, id = rnd() < 0.5 ? 'fenceRailA' : 'fenceRailB', from = back ? q : p;
        out.push([id, from[0], from[1], back ? t + Math.PI : t, [L, 1, 1], h + y, 0]);
      }
    });
    return out;
  }
}

/** A geometry as plain arrays in the piece's own frame: position, normal, uv (zeros where the material has no picture), colour. */
function plain(geo, matrix) {
  const g = new THREE.BufferGeometry(), n = geo.attributes.position.count, at = (name, size, d) => {
    const a = geo.attributes[name], out = new Float32Array(n * size);
    for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) out[i * size + k] = a ? a.getComponent(i, k) : d;
    return new THREE.BufferAttribute(out, size);
  };
  g.setAttribute('position', at('position', 3, 0)); g.setAttribute('normal', at('normal', 3, 0));
  g.setAttribute('uv', at('uv', 2, 0)); g.setAttribute('color', at('color', 3, 1));
  g.setIndex(new THREE.BufferAttribute(Uint32Array.from(geo.index.array), 1));
  g.applyMatrix4(matrix);
  return g;
}

/** Copies of geometries, each under its matrix, as one: normals in 4 bytes and colours in 4 (a park corner is 80 000 vertices). */
function merged(at) {
  let nv = 0, ni = 0;
  for (const [g] of at) { nv += g.attributes.position.count; ni += g.index.count; }
  const pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), uv = new Float32Array(nv * 2), col = new Uint8Array(nv * 4), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  const v = new THREE.Vector3(), N = new THREE.Matrix3(); let o = 0, w = 0;
  for (const [g, m] of at) {
    const P = g.attributes.position, G = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color, X = g.index.array, n = P.count;
    N.getNormalMatrix(m);
    for (let i = 0; i < n; i++) {
      const j = o + i;
      v.fromBufferAttribute(P, i).applyMatrix4(m); pos[j * 3] = v.x; pos[j * 3 + 1] = v.y; pos[j * 3 + 2] = v.z;
      v.fromBufferAttribute(G, i).applyMatrix3(N).normalize(); nor[j * 4] = Math.round(v.x * 127); nor[j * 4 + 1] = Math.round(v.y * 127); nor[j * 4 + 2] = Math.round(v.z * 127);
      uv[j * 2] = U.getX(i); uv[j * 2 + 1] = U.getY(i);
      for (let k = 0; k < 3; k++) col[j * 4 + k] = Math.round(Math.min(1, C.getComponent(i, k)) * 255);
      col[j * 4 + 3] = 255;
    }
    for (let i = 0; i < X.length; i++) idx[w++] = X[i] + o;
    o += n;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); out.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingSphere(); out.computeBoundingBox();
  return out;
}

/**
 * Load the kit (samples/public/park/kit.glb, 0.8 MB: 15 props and one sheet of timber, stone and leaves).
 * @param {string} url
 * @returns {Promise<ParkKit>}
 */
export async function loadParkKit(url) {
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
  const kit = new ParkKit(gltf.scene);
  for (const m of Object.values(kit.materials)) for (const t of [m.map, m.normalMap]) if (t) t.anisotropy = 8;
  return kit;
}
