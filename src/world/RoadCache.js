// RoadCache: the road surface's material layers (RoadMaterial.js: paint, cracks, patches, wear, relief) drawn once into
// texture levels around the camera and read by the road shader, instead of computed for every road pixel every frame
// (runtime virtual texturing on a clipmap). Opt-in: MapWorld `roads.cache` (city-game: ?set=world.roadCache:true).
//
//   const cache = new RoadCache(renderer, roadMaterial, roadMesh);  // gives the material the define ROAD_CACHE
//   cache.update(cameraPos);                                         // each world update, before the frame renders
//
// Space: world XZ, seen from above (grid y = -z). LEVELS square levels of SIZE texels a side; level k's texel is
// TEXEL x 2^k (level 0: 7.8 mm, about a desktop pixel 6 m ahead of the chase camera; level 5: 25 cm). Each level is
// centred on the camera and read out to GUARD texels short of its edge: +-3.5 m, 7 m ... 112 m; past that the road
// computes its layers as before. Toroidal: a texel's place is its world grid cell modulo SIZE (REPEAT addressing), so
// a camera that moved STEP texels redraws only the strips of the level that came into it (a level centred on a STEP
// multiple: the camera at most STEP texels off its centre). Two mips a level, mip 1 drawn directly at twice the texel,
// which is the next level's grid: the shader's level fraction runs through the trilinear filter into the next level.
// Two RGBA8 arrays (albedo in sRGB, coverage; roughness factor / 2, relief, height, paint or metalness), coverage premultiplied
// (the clear is 0), so the filtered road edge divides out: 2 x 6 x (1024^2 + 512^2) x 4 B = 60 MiB, with the write's
// depth buffer (1024^2 x 2 B) 62 MiB of GPU memory.
// Where two roads lie one over the other the cache holds the highest (the writes are depth tested from above: a deck
// over a street, a street crossing Atlanta's lowered freeway, the freeway over its paved bed 10 cm down) with its
// height; a pixel of the other computes its layers as before (RoadMaterial.js). A level the camera
// jumped out of (a bench pose, a respawn) is filled whole, one a frame from the nearest; the shader reads only the
// levels from 0 up that are filled (uRcL.x).
// The write: the road's own program as roadCacheParts() makes it (the city's patches on it included), through a
// top-down orthographic camera, into a framebuffer of the engine's own (each strip scissored and cleared first). The
// road's triangles are indexed again by TILE-metre cell (attributes shared with the road mesh): a strip draws the
// cells under it.
// Not for a city whose patches change the layers themselves (nyc-night's wet street: its look sets roads.cache false).
import * as THREE from 'three';
import { roadCacheParts } from './RoadMaterial.js';

export const RC = { levels: 6, size: 1024, texel: 1 / 128, guard: 64, step: 32, tile: 32 };

/**
 * The grid rectangles [x0, x1, y0, y1) (texels of a level) to redraw when a level's centre moves from a to b (STEP
 * multiples; a null: the whole level): the columns and the rows that came in (their corner twice).
 * @param {{x: number, y: number}|null} a
 * @param {{x: number, y: number}} b
 * @param {number} [n]  texels a side
 * @returns {number[][]}
 */
export function cacheStrips(a, b, n = RC.size) {
  const h = n / 2, all = [b.x - h, b.x + h, b.y - h, b.y + h];
  if (!a || Math.abs(b.x - a.x) >= n || Math.abs(b.y - a.y) >= n) return [all];
  const out = [];
  if (b.x !== a.x) out.push(b.x > a.x ? [a.x + h, b.x + h, all[2], all[3]] : [b.x - h, a.x - h, all[2], all[3]]);
  if (b.y !== a.y) out.push(b.y > a.y ? [all[0], all[1], a.y + h, b.y + h] : [all[0], all[1], b.y - h, a.y - h]);
  return out;
}

/**
 * A grid rectangle in pieces that do not wrap the texture: [x0, x1, y0, y1, tx, ty], (tx, ty) the texel of (x0, y0).
 * @param {number[]} r  [x0, x1, y0, y1), at most n wide and high
 * @param {number} [n]
 * @returns {number[][]}
 */
export function wrapRect(r, n = RC.size) {
  const out = [], md = (v) => ((v % n) + n) % n;
  for (let x = r[0]; x < r[1];) {
    const x1 = Math.min(r[1], x + n - md(x));
    for (let y = r[2]; y < r[3];) { const y1 = Math.min(r[3], y + n - md(y)); out.push([x, x1, y, y1, md(x), md(y)]); y = y1; }
    x = x1;
  }
  return out;
}

const cellKey = (cx, cz) => (cz + 32768) * 65536 + cx + 32768; // ascending: by row (z), then column (x)

/**
 * The geometry's triangles indexed again by cell (T m, by centroid; rows of cells in order): the new index, the cells
 * (key -> { start, count, world bounds }), the cells a triangle may reach past its own (margin), the height range.
 * @param {THREE.BufferGeometry} g  indexed
 * @param {THREE.Matrix4} mw  its world matrix
 * @param {number} [T]
 */
export function roadCells(g, mw, T = RC.tile) {
  const P = g.attributes.position, src = g.index.array, n = src.length / 3, e = mw.elements;
  const wx = new Float32Array(P.count), wz = new Float32Array(P.count);
  let y0 = Infinity, y1 = -Infinity, reach = 0;
  for (let v = 0; v < P.count; v++) {
    const x = P.getX(v), y = P.getY(v), z = P.getZ(v), wy = e[1] * x + e[5] * y + e[9] * z + e[13];
    wx[v] = e[0] * x + e[4] * y + e[8] * z + e[12]; wz[v] = e[2] * x + e[6] * y + e[10] * z + e[14];
    y0 = Math.min(y0, wy); y1 = Math.max(y1, wy);
  }
  const of = new Float64Array(n), cells = new Map();
  for (let t = 0; t < n; t++) {
    const a = src[3 * t], b = src[3 * t + 1], c = src[3 * t + 2];
    const x0 = Math.min(wx[a], wx[b], wx[c]), x1 = Math.max(wx[a], wx[b], wx[c]), z0 = Math.min(wz[a], wz[b], wz[c]), z1 = Math.max(wz[a], wz[b], wz[c]);
    reach = Math.max(reach, x1 - x0, z1 - z0);
    const k = of[t] = cellKey(Math.floor((x0 + x1) / 2 / T), Math.floor((z0 + z1) / 2 / T));
    const C = cells.get(k);
    if (!C) cells.set(k, { k, start: 0, count: 3, x0, x1, z0, z1 });
    else { C.count += 3; C.x0 = Math.min(C.x0, x0); C.x1 = Math.max(C.x1, x1); C.z0 = Math.min(C.z0, z0); C.z1 = Math.max(C.z1, z1); }
  }
  let s = 0;
  for (const C of [...cells.values()].sort((p, q) => p.k - q.k)) { C.start = s; s += C.count; C.count = 0; }
  const index = new Uint32Array(3 * n);
  for (let t = 0; t < n; t++) {
    const C = cells.get(of[t]), o = C.start + C.count;
    index[o] = src[3 * t]; index[o + 1] = src[3 * t + 1]; index[o + 2] = src[3 * t + 2]; C.count += 3;
  }
  return { index, cells, margin: Math.ceil(reach / 2 / T), y0, y1, T };
}

/**
 * The index runs [start, count] of the cells (roadCells) whose triangles reach the world rectangle, neighbours merged.
 * @returns {number[][]}
 */
export function cellRuns({ cells, margin: M, T }, x0, x1, z0, z1) {
  const out = [];
  for (let cz = Math.floor(z0 / T) - M, cz1 = Math.floor(z1 / T) + M; cz <= cz1; cz++) {
    for (let cx = Math.floor(x0 / T) - M, cx1 = Math.floor(x1 / T) + M; cx <= cx1; cx++) {
      const C = cells.get(cellKey(cx, cz)), last = out[out.length - 1];
      if (!C || C.x1 < x0 || C.x0 > x1 || C.z1 < z0 || C.z0 > z1) continue;
      if (last && last[0] + last[1] === C.start) last[1] += C.count; else out.push([C.start, C.count]);
    }
  }
  return out;
}

export class RoadCache {
  /**
   * @param {THREE.WebGLRenderer} renderer
   * @param {THREE.MeshStandardMaterial} material  the road material (createRoadMaterial); gains the define ROAD_CACHE
   * @param {THREE.Mesh} mesh  the road mesh (indexed; static)
   */
  constructor(renderer, material, mesh) {
    this.renderer = renderer;
    const { uniforms, writer } = roadCacheParts(material);
    this.u = uniforms;
    this.aniso = Math.min(16, Math.max(1, material.map ? material.map.anisotropy : 1)); // the photo's own: the shader's level reads it so
    mesh.updateMatrixWorld();
    const C = this.cells = roadCells(mesh.geometry, mesh.matrixWorld), g = this.geometry = new THREE.BufferGeometry();
    for (const k in mesh.geometry.attributes) g.setAttribute(k, mesh.geometry.attributes[k]);
    g.setIndex(new THREE.BufferAttribute(C.index, 1));
    g.boundingSphere = new THREE.Sphere(); // not culled; the renderer's sort would compute it from arrays freed after the upload
    const w = new THREE.Mesh(g, [writer]);
    w.frustumCulled = false; w.matrixAutoUpdate = false; w.matrixWorldAutoUpdate = false; w.matrixWorld.copy(mesh.matrixWorld);
    this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = false; this.scene.add(w);
    const cam = this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.5, C.y1 - C.y0 + 1.5);
    cam.up.set(0, 0, -1); cam.lookAt(0, -1, 0); // screen right +x, up -z: the grid's x and y
    this.top = C.y1 + 1;
    this.target = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }); // three's handle on the framebuffer below
    const tex = () => Object.assign(new THREE.DataArrayTexture(null, RC.size, RC.size, RC.levels), { isRenderTargetTexture: true }); // bound, never uploaded
    uniforms.uRcA.value = tex(); uniforms.uRcB.value = tex();
    this._init();
    renderer.domElement.addEventListener('webglcontextrestored', () => this._init());
    material.defines.ROAD_CACHE = ''; material.needsUpdate = true;
  }

  /** The two texture arrays (immutable, 2 mips), the framebuffer (a 16-bit depth buffer: the highest road wins), every level empty. */
  _init() {
    const R = this.renderer, gl = R.getContext(), st = R.state, ext = R.extensions.get('EXT_texture_filter_anisotropic');
    this.gl = [];
    for (const [t, f] of [[this.u.uRcA.value, gl.SRGB8_ALPHA8], [this.u.uRcB.value, gl.RGBA8]]) {
      const h = gl.createTexture();
      st.bindTexture(gl.TEXTURE_2D_ARRAY, h);
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 2, f, RC.size, RC.size, RC.levels);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.REPEAT);
      if (ext) gl.texParameterf(gl.TEXTURE_2D_ARRAY, ext.TEXTURE_MAX_ANISOTROPY_EXT, this.aniso);
      R.properties.get(t).__webglTexture = h;
      this.gl.push(h);
    }
    st.unbindTexture();
    const fb = gl.createFramebuffer(), depth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, RC.size, RC.size);
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    st.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    st.bindFramebuffer(gl.FRAMEBUFFER, null);
    R.setRenderTargetFramebuffer(this.target, fb);
    this.centre = new Array(RC.levels).fill(null);
    this.valid = 0;
    this.u.uRcL.value.set(0, RC.size, 1 / (this.aniso * this.aniso), 0);
  }

  /**
   * Redraw what the camera's move brought into each level (a level it left, whole: one a frame) and set the shader's
   * centre, origin and filled levels.
   * @param {{x: number, z: number}} p  the camera's position
   */
  update(p) {
    const { levels: L, size: N, texel: t0, step: S } = RC, R = this.renderer;
    let whole = 1, valid = 0, prefix = true, state = null;
    for (let k = 0; k < L; k++) {
      const t = t0 * 2 ** k, gx = p.x / t, gy = -p.z / t, a = this.centre[k];
      if (!a || Math.abs(gx - a.x) >= S || Math.abs(gy - a.y) >= S) {
        const b = { x: S * Math.round(gx / S), y: S * Math.round(gy / S) }, rects = cacheStrips(a, b, N);
        if (rects.length === 1 && rects[0][1] - rects[0][0] === N && rects[0][3] - rects[0][2] === N && whole-- <= 0) { this.centre[k] = null; prefix = false; continue; }
        if (!state) {
          state = { rt: R.getRenderTarget(), face: R.getActiveCubeFace(), mip: R.getActiveMipmapLevel(), auto: R.autoClear, color: R.getClearColor(new THREE.Color()), alpha: R.getClearAlpha() };
          R.autoClear = false; R.setClearColor(0x000000, 0);
        }
        for (let m = 0; m < 2; m++) for (const r of rects) for (const q of wrapRect(m ? r.map((v) => v / 2) : r, N >> m)) this._draw(k, m, t * 2 ** m, q);
        this.centre[k] = b;
      }
      if (prefix) valid++;
    }
    if (state) { R.setRenderTarget(state.rt, state.face, state.mip); R.autoClear = state.auto; R.setClearColor(state.color, state.alpha); }
    const O = N * t0 * 2 ** (L - 1), ox = O * Math.round(p.x / O), oz = O * Math.round(p.z / O); // a whole tiling of every level: the same texels
    this.u.uRcO.value.set(ox, oz);
    this.u.uRcC.value.set(p.x - ox, -(p.z - oz), t0, (N / 2 - RC.guard) * t0);
    this.u.uRcL.value.x = valid;
  }

  /** One piece [x0, x1, y0, y1, tx, ty] of level k's mip m (texel t): cleared, then the road's cells under it drawn. */
  _draw(k, m, t, [x0, x1, y0, y1, tx, ty]) {
    const R = this.renderer, gl = R.getContext(), w = x1 - x0, h = y1 - y0, T = this.target;
    T.viewport.set(tx, ty, w, h); T.scissor.set(tx, ty, w, h); T.scissorTest = true;
    R.setRenderTarget(T);
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.gl[0], m, k);
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, this.gl[1], m, k);
    R.state.buffers.color.setMask(true); R.state.buffers.depth.setMask(true); // the last material drawn may have left them off
    R.clear(true, true, false);
    const wx0 = x0 * t, wx1 = x1 * t, wz0 = -y1 * t, wz1 = -y0 * t, runs = cellRuns(this.cells, wx0, wx1, wz0, wz1);
    if (!runs.length) return;
    this.geometry.clearGroups();
    for (const [s, n] of runs) this.geometry.addGroup(s, n, 0);
    const c = this.camera;
    c.left = -w * t / 2; c.right = w * t / 2; c.bottom = -h * t / 2; c.top = h * t / 2;
    c.position.set((wx0 + wx1) / 2, this.top, (wz0 + wz1) / 2);
    c.updateProjectionMatrix();
    R.render(this.scene, c);
  }
}
