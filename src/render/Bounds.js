// A geometry's bounding box and sphere, the numbers three.js works out (computeBoundingBox, computeBoundingSphere), read
// straight from the position array: a big merged mesh's took three's per-vertex calls a tenth of a second and more
// (Atlanta's load: 0.4 s in all).
//   computeBounds(geometry)          sets boundingBox and boundingSphere
//   setBounds(geometry, numbers)     from pointBounds' numbers (core/arrays.js; a worker's); null: as computeBounds
import * as THREE from 'three';
import { pointBounds } from '../core/arrays.js';

/** @param {THREE.BufferGeometry} g @param {number[] | null} b */
export function setBounds(g, b) {
  if (!b) { g.computeBoundingBox(); g.computeBoundingSphere(); return; } // (three says what is wrong with them)
  g.boundingBox = new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5]));
  g.boundingSphere = new THREE.Sphere(g.boundingBox.getCenter(new THREE.Vector3()), b[6]);
}

/** @param {THREE.BufferGeometry} g */
export function computeBounds(g) {
  const p = /** @type {any} */ (g.attributes.position), morphs = g.morphAttributes && g.morphAttributes.position;
  setBounds(g, p && p.itemSize === 3 && !p.isInterleavedBufferAttribute && !morphs && p.array instanceof Float32Array ? pointBounds(p.array) : null);
}
