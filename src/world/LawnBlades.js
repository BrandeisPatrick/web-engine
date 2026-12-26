// Grass blades as geometry on every lawn round the camera: a park's, a verge's, a yard's. A square of cells moves with the
// camera; a cell on grass holds one tuft of blades, the same tuft each time it comes near, that grows out of the lawn
// over the last metres of the radius (nothing pops, nothing is dithered). One draw, no texture, no alpha: a blade is
// one or three triangles in the lawn's own colour (Ground.js LAWN at its root), so its foot is lost in the ground under it.
//   const blades = new LawnBlades({ kindAt, heightAt, radius: 12 });   scene.add(blades.mesh);
//   blades.update(camera.position, time);      kindAt(x, z): 0 no grass, 1 mown, 2 rough (taller, some of it straw)
// Cost: up to about 2,900 tufts of 60 triangles with nothing but lawn round the camera; about 100 cells looked at for each
// 1.2 m of travel, at most BUDGET a frame.
import * as THREE from 'three';
import { LAWN } from './Ground.js';
import { mulberry32 } from './geom.js';

const CELL = 0.4, BLOCK = 3, BUDGET = 1600;
const h2 = (i, j, k) => { let h = Math.imul(i, 0x27d4eb2d) ^ Math.imul(j, 0x165667b1) ^ Math.imul(k, 0x9e3779b1); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };

/** A cell's blades, 1 high (scaled in the shader): eight bent ones of three triangles, 36 of one between them.
 *  position (its y the height), aB = (height along the blade, its shade, its lean x and z). */
function tuftGeometry() {
  const rnd = mulberry32(19), P = [], B = [], I = [], S = CELL * 0.56;
  for (let k = 0; k < 44; k++) {
    const x = (rnd() * 2 - 1) * S, z = (rnd() * 2 - 1) * S, t = rnd() * 6.28, w = 0.006 + rnd() * 0.005, l = 0.2 + rnd() * 0.65, d = rnd() * 6.28, h = 0.6 + rnd() * 0.55, v = 0.78 + rnd() * 0.44, n = P.length / 3;
    const cx = Math.cos(t) * w, cz = Math.sin(t) * w, lx = Math.cos(d) * l, lz = Math.sin(d) * l;
    for (const [s, q] of k < 8 ? [[-1, 0], [1, 0], [-0.8, 0.55], [0.8, 0.55], [0, 1]] : [[-1, 0], [1, 0], [0, 1]]) { P.push(x + cx * s, q * h, z + cz * s); B.push(q, v, lx * q * q * h, lz * q * q * h); }
    if (k < 8) I.push(n, n + 1, n + 3, n, n + 3, n + 2, n + 2, n + 3, n + 4); else I.push(n, n + 1, n + 2);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 4)); g.setIndex(I);
  return g;
}

export class LawnBlades {
  /**
   * @param {object} o
   * @param {(x: number, z: number) => number} o.kindAt  0 no grass, 1 mown, 2 rough
   * @param {(x: number, z: number) => number} o.heightAt  the ground's height
   * @param {number} [o.radius=12]  metres round the camera
   * @param {number} [o.stripes=1]  how much of a mower's stripes the lawn shows (as its ground's gLawn; groundCover's `lawn` has 0)
   * @param {number[]} [o.tint]  a colour (linear) times the lawn's, as groundCover's `lawn`
   * @param {number} [o.tall=1]  the blades' height, times a mown lawn's 6 to 11 cm
   */
  constructor({ kindAt, heightAt, radius = 12, stripes = 1, tall = 1, tint = [1, 1, 1] }) {
    this.kindAt = kindAt; this.heightAt = heightAt; this.radius = radius;
    const M = this.M = Math.ceil((2 * radius) / CELL / BLOCK + 1) * BLOCK, n = M * M;
    this.cx = new Int32Array(n).fill(0x7fffffff); this.cz = new Int32Array(n); this.y = new Float32Array(n); this.kind = new Uint8Array(n);
    this.at = { i: Infinity, j: Infinity, busy: false };
    const g = tuftGeometry();
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aG', this.a); g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), radius + 1);
    this.U = { uEye: { value: new THREE.Vector3() }, uReach: { value: radius }, uWindT: { value: 0 }, uLawn: { value: new THREE.Vector2(stripes, tall) }, uTint: { value: new THREE.Vector3(...tint) } };
    const m = this.material = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, side: THREE.DoubleSide, name: 'lawnBlades' });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aB; attribute vec4 aG; uniform vec3 uEye; uniform float uReach, uWindT; uniform vec2 uLawn; varying vec4 vBl; varying float vRough;`)
        .replace('#include <begin_vertex>', `
float bR = fract(abs(aG.w)), rough = step(2.0, abs(aG.w));
float ang = bR * 47.0, bc = cos(ang), bs = sin(ang);
float bh = uLawn.y * (0.06 + 0.05 * fract(bR * 7.3)) * mix(1.0, 2.6, rough) * (1.0 - smoothstep(uReach * 0.55, uReach, distance(uEye.xz, aG.xz)));
vec2 bl = aB.zw * bh; bl += vec2(0.8, 0.6) * sin(uWindT * 2.1 + aG.x * 0.7 + aG.z * 0.5) * 0.14 * bh * aB.x * aB.x;
vec2 bp = position.xz + bl;
vec3 transformed = aG.xyz + vec3(bp.x * bc + bp.y * bs, position.y * bh - 0.012, - bp.x * bs + bp.y * bc);
vBl = vec4(aG.xz, aB.xy); vRough = rough * step(0.6, fract(bR * 13.7 + aB.y * 5.0));`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vBl; varying float vRough; uniform vec2 uLawn; uniform vec3 uTint;
${LAWN}`).replace('#include <map_fragment>', `
diffuseColor.rgb = mix(gLawn(vec3(0.245), vBl.xy, uLawn.x) * uTint, vec3(0.32, 0.26, 0.13), 0.7 * vRough) * vBl.w * mix(0.55, 1.12, vBl.z);`)
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;');
    };
    m.customProgramCacheKey = () => 'lawn-blades-2';
    this.mesh = new THREE.Mesh(g, m); this.mesh.name = 'lawn-blades'; this.mesh.receiveShadow = true; this.mesh.visible = false;
  }

  get count() { return this.mesh.geometry.instanceCount; }

  update(p, time = 0, budget = BUDGET) {
    this.U.uEye.value.copy(p); this.U.uWindT.value = time;
    const { M, at } = this, bi = Math.round(p.x / CELL / BLOCK), bj = Math.round(p.z / CELL / BLOCK);
    if (bi === at.i && bj === at.j && !at.busy) return;
    at.i = bi; at.j = bj; at.busy = false;
    const i0 = bi * BLOCK - M / 2 | 0, j0 = bj * BLOCK - M / 2 | 0, mod = (v) => ((v % M) + M) % M, A = this.a.array, R2 = (this.radius + BLOCK * CELL) ** 2;
    let n = 0, left = budget;
    for (let j = j0; j < j0 + M; j++) for (let i = i0; i < i0 + M; i++) {
      const s = mod(j) * M + mod(i), x = (i + h2(i, j, 1)) * CELL, z = (j + h2(i, j, 2)) * CELL;
      if ((x - p.x) ** 2 + (z - p.z) ** 2 > R2) continue;
      if (this.cx[s] !== i || this.cz[s] !== j) {
        if (left-- <= 0) { at.busy = true; continue; }
        this.cx[s] = i; this.cz[s] = j; const k = this.kind[s] = this.kindAt(x, z);
        if (k) { const y = this.heightAt(x, z); if (Number.isFinite(y)) this.y[s] = y; else this.kind[s] = 0; }
      }
      const k = this.kind[s]; if (!k) continue;
      A[n * 4] = x; A[n * 4 + 1] = this.y[s]; A[n * 4 + 2] = z; A[n * 4 + 3] = (k > 1 ? 2 : 0) + 0.001 + 0.998 * h2(i, j, 3); n++;
    }
    const g = this.mesh.geometry; g.instanceCount = n; this.mesh.visible = n > 0; g.boundingSphere.center.copy(p);
    this.a.clearUpdateRanges(); this.a.addUpdateRange(0, n * 4); this.a.needsUpdate = true;
  }
}
