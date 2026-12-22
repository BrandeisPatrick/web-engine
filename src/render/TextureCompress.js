// GPU-compressed textures for what the browser paints at load. The facade arrays, the livery atlas, the tree and
// impostor atlases and the sign canvases are made in the page (canvas, typed arrays), so no tool can ship them
// compressed: they sat in GPU memory as RGBA8, 4 bytes a texel plus mips. Here a fragment shader encodes them into
// GPU block formats at load: one 4 x 4 block per output texel of an integer render target (RGBA32UI: one 128-bit
// block, or two 64-bit blocks side by side), every mip level of every layer drawn into one target per layer, read
// back once (async: a pixel-pack buffer and a fence), and the texture becomes a compressed one in place (the same
// THREE.Texture object, so every material and uniform that holds it keeps working).
//
//   markCompressible(texture, kind)   kind: 'rgb' (alpha unused) | 'rgba' | 'rg' (two data channels, normal xy) | 'r'
//                                     the owner says what the channels mean; nothing happens until compressTextures
//   markMaterialMaps(root)            the maps of every material under a loaded model or kit, kinds by slot
//   compressTextures(renderer, { only })  -> Promise<stats>: encodes every texture marked so far (in place; only: these of
//                                     them, or 'images': those from image files), when TextureCompress.options.enabled; a
//                                     game awaits it under its loading screen (the city demos: before Engine.warmUp)
//   compressTexture(renderer, texture, kind, { keep })  one texture now; keep: the blocks stay on the CPU (tests)
//   compressFormats(renderer)         -> { family, exposed, reason }: what this browser can sample compressed
//   TextureCompress.options / .stats / .configure(o)
//
// Formats per device (compressFormats): 'bc' where WEBGL_compressed_texture_s3tc (+ _srgb) is exposed, desktops and
// Apple silicon: rgb BC1 (4 bits a texel), rgba BC3 (8), rg BC5 (8, needs EXT_texture_compression_rgtc), r BC4 (4).
// 'etc' where only WEBGL_compressed_texture_etc is (every WebGL2 phone: ETC2 / EAC are core in OpenGL ES 3.0 and
// native on Adreno, Mali, PowerVR and Apple GPUs): rgb ETC2 RGB (4), rgba ETC2 + EAC alpha (8), rg EAC RG11 (8),
// r EAC R11 (4). BC comes first when both are exposed: ANGLE on desktop GPUs exposes ETC2 by decompressing it to
// RGBA8 (no memory saved) while BC is native there; no WebGL query tells the two apart, so the native family wins.
// ASTC (iOS, Apple silicon) is not encoded: every device that has it has ETC2 natively too, and ASTC 4x4 is 8 bits a
// texel even for RGB. options.family 'etc' forces the phone formats where they are exposed (a desktop preview).
//
// Encoders (one GLSL ES 3.00 program per kind and family; colour in sRGB space for sRGB textures, as the hardware
// decodes them): BC1 = principal axis of the block, endpoints at its extremes inset by 1/16, 565 rounding, two
// least-squares refinements of the endpoints from the indices (kept when they lower the error), a near-flat block
// tries the bracketing single-colour pair; BC4 = min / max endpoints, eight-step indices (exact rounding). ETC2 RGB =
// both flips, differential mode (individual when the two halves' colours are too far apart for it), the best of the
// eight intensity tables per half, and the planar mode (a least-squares plane: smooth gradients); EAC = per table
// the multiplier that spans the block (and one either side), the base that centres it, nearest modifiers.
//
// Sources: a 2D texture (CanvasTexture, image, DataTexture, custom mip chains included) is uploaded as usual and its
// GPU levels are read (texelFetch); a DataArrayTexture is encoded layer by layer through one 2D scratch texture from
// its CPU data, so the uncompressed array never reaches the GPU (an array already uploaded, its data freed, is left).
// Sizes must be multiples of 4. Texture objects that share a source (clone(), GLTFLoader's per-channel copies) are
// converted together when all of them are marked; one left unmarked would upload nothing: mark every holder. A
// texture compressed cannot be redrawn (a canvas painted again): mark only textures painted once, before the load ends.
//
// In a worker (options.worker, BC only: a phone keeps to one WebGL context): textureCompress.worker.js runs this same
// encoder on a small context of its own, so the main thread neither uploads the texels nor waits for the blocks. It gets
// the arrays whose pixels nobody else holds (freeAfterUpload's `own`: handed over, not copied) and copies of the images
// that came from files; canvases and mip chains painted here stay here. The worker starts when it is configured; while it
// is not up (or where there is none) everything is encoded here, and what it cannot do it gives back.
//
// options.measure (or ?texpsnr in the page URL) adds a pass per texture (level 0 of each layer): the blocks are
// uploaded and sampled by the GPU, compared with the source, and the PSNR per channel (dB, sRGB space for colour)
// goes into stats.textures[i].psnr: the encoder's error as the hardware decodes it.
import * as THREE from 'three';
import { releaseArray } from '../core/arrays.js';
import { workerPool } from '../core/WorkerPool.js';

/** Options (configure before the textures are marked) and what compressTextures has done so far. */
export const TextureCompress = {
  options: {
    enabled: false,     // markCompressible queues textures only when true (a game turns it on, e.g. a tier's textures.compress)
    /** @type {'auto'|'bc'|'etc'} */
    family: 'auto',     // 'etc' forces the phone formats where exposed, 'bc' the desktop ones
    measure: false,     // PSNR per texture (an extra GPU pass each; ?texpsnr in the URL turns it on)
    log: true,          // one console line at the last compressTextures call
    early: true,        // false: the calls made before the load's last one (`more`) leave all to it
    worker: false,      // a worker with a WebGL context of its own encodes what can be handed to it (header "In a worker")
  },
  /** @type {CompressStats|null} */
  stats: null,
  /** @param {Partial<typeof TextureCompress.options>} o */
  configure(o = {}) { Object.assign(this.options, o); encoder(); return this; },
};

/**
 * @typedef {object} CompressedEntry
 * @property {string} name
 * @property {string} kind
 * @property {string} format
 * @property {number} width
 * @property {number} height
 * @property {number} layers
 * @property {number} levels
 * @property {number} beforeMB  RGBA8 with its mips
 * @property {number} afterMB
 * @property {number} ms        wall time from the start of its encode to the blocks on the CPU
 * @property {number[]} [psnr]  per channel (dB), options.measure only
 */
/**
 * @typedef {object} CompressStats
 * @property {string|null} family
 * @property {string[]} exposed
 * @property {CompressedEntry[]} textures
 * @property {{ texture: string, why: string }[]} skipped
 * @property {number} beforeMB
 * @property {number} afterMB
 * @property {number} ms
 * @property {number} fences  GPU readbacks (one gl.fenceSync each)
 */

let fences = 0; // readbacks issued, for CompressStats.fences
const KINDS = ['rgb', 'rgba', 'rg', 'r'];
// per family and kind: three's format (a constant, or a WebGL constant's name three resolves on the context), bytes a
// block, the extension it needs, its name
const FORMATS = {
  bc: {
    rgb: { format: THREE.RGB_S3TC_DXT1_Format, bytes: 8, ext: 'WEBGL_compressed_texture_s3tc', name: 'BC1' },
    rgba: { format: THREE.RGBA_S3TC_DXT5_Format, bytes: 16, ext: 'WEBGL_compressed_texture_s3tc', name: 'BC3' },
    rg: { format: THREE.RED_GREEN_RGTC2_Format, bytes: 16, ext: 'EXT_texture_compression_rgtc', name: 'BC5' },
    r: { format: THREE.RED_RGTC1_Format, bytes: 8, ext: 'EXT_texture_compression_rgtc', name: 'BC4' },
  },
  etc: {
    rgb: { format: THREE.RGB_ETC2_Format, bytes: 8, ext: 'WEBGL_compressed_texture_etc', name: 'ETC2' },
    rgba: { format: THREE.RGBA_ETC2_EAC_Format, bytes: 16, ext: 'WEBGL_compressed_texture_etc', name: 'ETC2+EAC' },
    // three has no EAC R11 / RG11 format: the name of the GL constant, which three's convert() looks up on the context
    // (set there from the extension by compressFormats)
    rg: { format: 'COMPRESSED_RG11_EAC', bytes: 16, ext: 'WEBGL_compressed_texture_etc', name: 'EAC RG11' },
    r: { format: 'COMPRESSED_R11_EAC', bytes: 8, ext: 'WEBGL_compressed_texture_etc', name: 'EAC R11' },
  },
};

/** @type {Map<THREE.Texture, string>} */
const pending = new Map();

/**
 * Queue `texture` for compressTextures (nothing when TextureCompress.options.enabled is false). `kind` says what its
 * channels hold: 'rgb' colour or data with the alpha unused (it decodes as 1), 'rgba', 'rg' (two data channels: blue 0,
 * alpha 1 after decoding), 'r'. Returns the texture.
 * @template {THREE.Texture} T
 * @param {T} texture
 * @param {'rgb'|'rgba'|'rg'|'r'} kind
 * @returns {T}
 */
export function markCompressible(texture, kind) {
  if (!KINDS.includes(kind)) throw new Error(`markCompressible: kind '${kind}' (want ${KINDS.join(', ')})`);
  if (TextureCompress.options.enabled && texture && !texture.isCompressedTexture) {
    if (!pending.has(texture)) texture.addEventListener('dispose', () => pending.delete(texture));
    if (pending.get(texture) !== 'rgba') pending.set(texture, kind); // a texture whose alpha one user needs keeps it
  }
  return texture;
}

/**
 * Mark the maps of every material under `root` (a loaded model or kit): `map` 'rgba' where the material uses its alpha
 * (transparent, alphaTest, alphaHash), else 'rgb'; normalMap, roughnessMap, metalnessMap, aoMap, emissiveMap 'rgb' (three's
 * shaders read their xyz or one of r, g, b). Returns root.
 * @template {THREE.Object3D} T
 * @param {T} root
 * @returns {T}
 */
export function markMaterialMaps(root) {
  if (!TextureCompress.options.enabled || !root) return root;
  const seen = new Set();
  root.traverse((o) => {
    for (const m of /** @type {any[]} */ ([]).concat(/** @type {any} */ (o).material || [])) {
      if (!m || seen.has(m)) continue;
      seen.add(m);
      for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) {
        if (!m[k]) continue;
        if (!m[k].name) m[k].name = `${m.name || 'material'}.${k}`; // GLTF textures often come unnamed: the stats say which
        markCompressible(m[k], k === 'map' && (m.transparent || m.alphaTest > 0 || m.alphaHash) ? 'rgba' : 'rgb');
      }
    }
  });
  return root;
}

/**
 * What this renderer can sample compressed: `family` 'bc' | 'etc' | null (see header), `exposed` the compressed
 * texture extensions the browser lists, `reason` when null.
 * @param {THREE.WebGLRenderer} renderer
 * @param {'auto'|'bc'|'etc'} [want]
 * @returns {{ family: 'bc'|'etc'|null, exposed: string[], reason: string }}
 */
export function compressFormats(renderer, want = TextureCompress.options.family) {
  const gl = renderer.getContext();
  const exposed = (gl.getSupportedExtensions() || []).filter((e) => /compressed_texture|texture_compression/i.test(e));
  const has = (e) => exposed.includes(e) && !!renderer.extensions.get(e);
  const bc = has('WEBGL_compressed_texture_s3tc') && has('WEBGL_compressed_texture_s3tc_srgb');
  const etc = has('WEBGL_compressed_texture_etc');
  if (etc) { // EAC R11 / RG11 by name for three's convert() (see FORMATS)
    const x = renderer.extensions.get('WEBGL_compressed_texture_etc');
    for (const k of ['COMPRESSED_R11_EAC', 'COMPRESSED_RG11_EAC']) if (!(k in gl)) Object.defineProperty(gl, k, { value: x[k] });
  }
  if (typeof WebGL2RenderingContext === 'undefined' || !(gl instanceof WebGL2RenderingContext)) return { family: null, exposed, reason: 'not WebGL2' };
  const family = want === 'etc' ? (etc ? 'etc' : null) : want === 'bc' ? (bc ? 'bc' : null) : bc ? 'bc' : etc ? 'etc' : null;
  return { family, exposed, reason: family ? '' : `no ${want === 'auto' ? 'BC or ETC2' : want.toUpperCase()} formats exposed` };
}

// ------------------------------------------------------------------ the encoders (GLSL ES 3.00)
const VERT = /* glsl */`
in vec3 position;
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const COMMON = /* glsl */`
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uSrc;
uniform int uLevel;
uniform ivec2 uSize;   // the level's size in texels
uniform ivec2 uOrigin; // the level's corner in the target
uniform bool uSrgb;
vec4 px[16];           // the block's texels, 0..255, row-major (i = y * 4 + x)
vec3 toSrgb(vec3 l) { l = clamp(l, 0.0, 1.0); return mix(l * 12.92, 1.055 * pow(l, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, l)); }
void load(ivec2 b) {
  for (int i = 0; i < 16; i++) {
    vec4 c = texelFetch(uSrc, min(b * 4 + ivec2(i & 3, i >> 2), uSize - 1), uLevel);
    if (uSrgb) c.rgb = toSrgb(c.rgb);
    px[i] = floor(c * 255.0 + 0.5);
  }
}
// a 64-bit word as (low, high) 32 bits: OR v in at bit 'at' (0 = the least significant)
uvec2 put(uvec2 w, uint v, int at) {
  if (at >= 32) w.y |= v << uint(at - 32);
  else { w.x |= v << uint(at); if (at > 0) w.y |= v >> uint(32 - at); }
  return w;
}
uint bswap(uint v) { return (v << 24) | ((v & 0xff00u) << 8) | ((v >> 8) & 0xff00u) | (v >> 24); }
`;

const BC = /* glsl */`
vec3 exp565(uint c) { uint r = c >> 11, g = (c >> 5) & 63u, b = c & 31u; return vec3(float((r << 3) | (r >> 2)), float((g << 2) | (g >> 4)), float((b << 3) | (b >> 2))); }
uint q565(vec3 c) {
  c = clamp(floor(c * vec3(31.0, 63.0, 31.0) / 255.0 + 0.5), vec3(0.0), vec3(31.0, 63.0, 31.0));
  return (uint(c.r) << 11) | (uint(c.g) << 5) | uint(c.b);
}
// indices (2 bits per texel, texel i at bit 2i) and squared error of endpoints a (index 0) and b (index 1)
float bc1Fit(uint ca, uint cb, out uint idx) {
  vec3 a = exp565(ca), b = exp565(cb), p2 = (2.0 * a + b) / 3.0, p3 = (a + 2.0 * b) / 3.0;
  float err = 0.0; idx = 0u;
  for (int i = 0; i < 16; i++) {
    vec3 c = px[i].rgb, d0 = c - a, d1 = c - b, d2 = c - p2, d3 = c - p3;
    float e = dot(d0, d0); uint k = 0u;
    float e1 = dot(d1, d1); if (e1 < e) { e = e1; k = 1u; }
    float e2 = dot(d2, d2); if (e2 < e) { e = e2; k = 2u; }
    float e3 = dot(d3, d3); if (e3 < e) { e = e3; k = 3u; }
    idx |= k << uint(2 * i); err += e;
  }
  return err;
}
// the endpoints that fit the indices best (least squares); false when every texel has the same weight
bool bc1Refine(uint idx, out vec3 a, out vec3 b) {
  float aa = 0.0, bb = 0.0, ab = 0.0; vec3 ax = vec3(0.0), bx = vec3(0.0);
  for (int i = 0; i < 16; i++) {
    uint k = (idx >> uint(2 * i)) & 3u;
    float w = k == 0u ? 1.0 : k == 1u ? 0.0 : k == 2u ? 2.0 / 3.0 : 1.0 / 3.0, v = 1.0 - w;
    aa += w * w; bb += v * v; ab += w * v; ax += w * px[i].rgb; bx += v * px[i].rgb;
  }
  float det = aa * bb - ab * ab;
  if (abs(det) < 1e-3) return false;
  a = (ax * bb - bx * ab) / det; b = (bx * aa - ax * ab) / det;
  return true;
}
uvec2 bc1() {
  vec3 mu = vec3(0.0), lo = vec3(255.0), hi = vec3(0.0);
  for (int i = 0; i < 16; i++) { mu += px[i].rgb; lo = min(lo, px[i].rgb); hi = max(hi, px[i].rgb); }
  mu /= 16.0;
  mat3 cov = mat3(0.0);
  for (int i = 0; i < 16; i++) { vec3 d = px[i].rgb - mu; cov += mat3(d * d.x, d * d.y, d * d.z); }
  vec3 ax = hi - lo;
  if (dot(ax, ax) < 1e-6) ax = vec3(1.0);
  for (int it = 0; it < 6; it++) { vec3 n = cov * ax; float l = length(n); if (l < 1e-6) break; ax = n / l; }
  ax = normalize(ax);
  float t0 = 1e9, t1 = -1e9;
  for (int i = 0; i < 16; i++) { float t = dot(px[i].rgb - mu, ax); t0 = min(t0, t); t1 = max(t1, t); }
  vec3 e0 = mu + ax * t1, e1 = mu + ax * t0, ins = (e0 - e1) / 16.0;
  uint ca = q565(e0 - ins), cb = q565(e1 + ins), idx;
  float err = bc1Fit(ca, cb, idx);
  for (int it = 0; it < 2; it++) {
    vec3 a, b;
    if (!bc1Refine(idx, a, b)) break;
    uint na = q565(a), nb = q565(b), ni;
    if (na == ca && nb == cb) break;
    float e = bc1Fit(na, nb, ni);
    if (e >= err) break;
    err = e; ca = na; cb = nb; idx = ni;
  }
  if (all(lessThanEqual(hi - lo, vec3(8.0)))) { // near flat: the 565 pair whose 2/3 point brackets the mean
    vec3 q = floor(mu * vec3(31.0, 63.0, 31.0) / 255.0), m = vec3(31.0, 63.0, 31.0);
    vec3 A = min(q + 1.0, m), B = q;
    uint sa = (uint(A.r) << 11) | (uint(A.g) << 5) | uint(A.b), sb = (uint(B.r) << 11) | (uint(B.g) << 5) | uint(B.b), si;
    float e = bc1Fit(sa, sb, si);
    if (e < err) { err = e; ca = sa; cb = sb; idx = si; }
  }
  if (ca < cb) { uint t = ca; ca = cb; cb = t; idx ^= 0x55555555u; } // four-colour mode: colour 0 > colour 1
  else if (ca == cb) idx = 0u;
  return uvec2(ca | (cb << 16), idx);
}
// BC4 of channel ch: endpoints min / max, eight steps
uvec2 bc4(int ch) {
  float lo = 255.0, hi = 0.0;
  for (int i = 0; i < 16; i++) { lo = min(lo, px[i][ch]); hi = max(hi, px[i][ch]); }
  uvec2 w = uvec2(uint(hi) | (uint(lo) << 8), 0u);
  if (hi <= lo) return w;
  float s = 7.0 / (hi - lo);
  for (int i = 0; i < 16; i++) {
    uint k = uint(floor((px[i][ch] - lo) * s + 0.5));
    w = put(w, k == 7u ? 0u : k == 0u ? 1u : 8u - k, 16 + 3 * i);
  }
  return w;
}
uvec2 bc64() { // rgb: BC1, r: BC4
#ifdef KIND_R
  return bc4(0);
#else
  return bc1();
#endif
}
uvec4 bc128() { // rgba: BC4 alpha + BC1 colour (BC3), rg: BC4 red + BC4 green (BC5)
#ifdef KIND_RG
  return uvec4(bc4(0), bc4(1));
#else
  return uvec4(bc4(3), bc1());
#endif
}
`;

const ETC = /* glsl */`
const ivec2 ETAB[8] = ivec2[8](ivec2(2, 8), ivec2(5, 17), ivec2(9, 29), ivec2(13, 42), ivec2(18, 60), ivec2(24, 80), ivec2(33, 106), ivec2(47, 183));
// the pixel j (0..7) of half 'sub' for a flip: flip 0 halves are 2 x 4 (left, right), flip 1 4 x 2 (top, bottom)
ivec2 halfPx(int flip, int sub, int j) { return flip == 0 ? ivec2(2 * sub + (j & 1), j >> 1) : ivec2(j & 3, 2 * sub + (j >> 2)); }
// best intensity table for a half with base colour b (0..255): its error, table and the two index bit planes
float etcHalf(vec3 b, int flip, int sub, out uint table, out uint msb, out uint lsb) {
  float best = 1e30; table = 0u; msb = 0u; lsb = 0u;
  for (int t = 0; t < 8; t++) {
    float s = float(ETAB[t].x), L = float(ETAB[t].y), e = 0.0; uint m = 0u, l = 0u;
    vec3 c0 = clamp(b + s, 0.0, 255.0), c1 = clamp(b + L, 0.0, 255.0), c2 = clamp(b - s, 0.0, 255.0), c3 = clamp(b - L, 0.0, 255.0);
    for (int j = 0; j < 8; j++) {
      ivec2 p = halfPx(flip, sub, j);
      vec3 c = px[p.y * 4 + p.x].rgb, d0 = c - c0, d1 = c - c1, d2 = c - c2, d3 = c - c3;
      float ek = dot(d0, d0); uint k = 0u; // raw codes: 0 +small, 1 +large, 2 -small, 3 -large
      float x = dot(d1, d1); if (x < ek) { ek = x; k = 1u; }
      x = dot(d2, d2); if (x < ek) { ek = x; k = 2u; }
      x = dot(d3, d3); if (x < ek) { ek = x; k = 3u; }
      uint at = uint(p.x * 4 + p.y);
      m |= (k >> 1) << at; l |= (k & 1u) << at; e += ek;
    }
    if (e < best) { best = e; table = uint(t); msb = m; lsb = l; }
  }
  return best;
}
vec3 exp5(ivec3 c) { return vec3((c << 3) | (c >> 2)); }
vec3 exp4(ivec3 c) { return vec3((c << 4) | c); }
// ETC2 RGB as a big-endian 64-bit word (high, low): differential / individual with both flips, and planar
uvec2 etc2() {
  float best = 1e30; uvec2 out64 = uvec2(0u);
  for (int flip = 0; flip < 2; flip++) {
    vec3 avg[2];
    for (int s = 0; s < 2; s++) { vec3 a = vec3(0.0); for (int j = 0; j < 8; j++) { ivec2 p = halfPx(flip, s, j); a += px[p.y * 4 + p.x].rgb; } avg[s] = a / 8.0; }
    ivec3 b1 = ivec3(floor(avg[0] * 31.0 / 255.0 + 0.5)), b2 = ivec3(floor(avg[1] * 31.0 / 255.0 + 0.5));
    ivec3 d = clamp(b2 - b1, -4, 3);
    bool clamped = any(notEqual(d, b2 - b1));
    b2 = b1 + d;
    uint t1, t2, m1, l1, m2, l2;
    float e = etcHalf(exp5(b1), flip, 0, t1, m1, l1) + etcHalf(exp5(b2), flip, 1, t2, m2, l2);
    if (e < best) {
      best = e;
      uvec3 du = uvec3(d + 8) & 7u, u1 = uvec3(b1); // the deltas as 3-bit two's complement
      out64 = uvec2((u1.r << 27) | (du.r << 24) | (u1.g << 19) | (du.g << 16) | (u1.b << 11) | (du.b << 8) | (t1 << 5) | (t2 << 2) | 2u | uint(flip),
        ((m1 | m2) << 16) | l1 | l2);
    }
    if (clamped) { // too far apart for the differential mode: 4-bit colours per half
      ivec3 a1 = ivec3(floor(avg[0] * 15.0 / 255.0 + 0.5)), a2 = ivec3(floor(avg[1] * 15.0 / 255.0 + 0.5));
      e = etcHalf(exp4(a1), flip, 0, t1, m1, l1) + etcHalf(exp4(a2), flip, 1, t2, m2, l2);
      if (e < best) {
        best = e;
        uvec3 u1 = uvec3(a1), u2 = uvec3(a2);
        out64 = uvec2((u1.r << 28) | (u2.r << 24) | (u1.g << 20) | (u2.g << 16) | (u1.b << 12) | (u2.b << 8) | (t1 << 5) | (t2 << 2) | uint(flip),
          ((m1 | m2) << 16) | l1 | l2);
      }
    }
  }
  // planar: c(x, y) = O + x (H - O) / 4 + y (V - O) / 4, least squares, 6 / 7 / 6 bits
  vec3 mu = vec3(0.0), sx = vec3(0.0), sy = vec3(0.0);
  for (int i = 0; i < 16; i++) { float x = float(i & 3) - 1.5, y = float(i >> 2) - 1.5; mu += px[i].rgb; sx += x * px[i].rgb; sy += y * px[i].rgb; }
  mu /= 16.0; sx /= 20.0; sy /= 20.0;
  vec3 O = mu - 1.5 * sx - 1.5 * sy, H = O + 4.0 * sx, V = O + 4.0 * sy, M = vec3(63.0, 127.0, 63.0);
  ivec3 qo = ivec3(clamp(floor(O * M / 255.0 + 0.5), vec3(0.0), M)), qh = ivec3(clamp(floor(H * M / 255.0 + 0.5), vec3(0.0), M)), qv = ivec3(clamp(floor(V * M / 255.0 + 0.5), vec3(0.0), M));
  ivec3 eo = ivec3((qo.r << 2) | (qo.r >> 4), (qo.g << 1) | (qo.g >> 6), (qo.b << 2) | (qo.b >> 4));
  ivec3 eh = ivec3((qh.r << 2) | (qh.r >> 4), (qh.g << 1) | (qh.g >> 6), (qh.b << 2) | (qh.b >> 4));
  ivec3 ev = ivec3((qv.r << 2) | (qv.r >> 4), (qv.g << 1) | (qv.g >> 6), (qv.b << 2) | (qv.b >> 4));
  float e = 0.0;
  for (int i = 0; i < 16; i++) {
    int x = i & 3, y = i >> 2;
    vec3 c = vec3(clamp((x * (eh - eo) + y * (ev - eo) + 4 * eo + 2) >> 2, 0, 255)) - px[i].rgb;
    e += dot(c, c);
  }
  if (e < best) {
    uvec3 o = uvec3(qo), h = uvec3(qh), v = uvec3(qv);
    uint hi = (o.r << 25) | ((o.g >> 6) << 24) | ((o.g & 63u) << 17) | ((o.b >> 5) << 16) | (((o.b >> 3) & 3u) << 11) | ((o.b & 7u) << 7)
      | ((h.r >> 1) << 2) | (h.r & 1u) | 2u;
    uint lo = (h.g << 25) | (h.b << 19) | (v.r << 13) | (v.g << 6) | v.b;
    // the unused bits make red and green not overflow and blue overflow: the planar mode (ETC2)
    int r = int((hi >> 27) & 31u), dr = int((hi >> 24) & 7u); dr -= (dr & 4) << 1;
    if (r + dr < 0) hi |= 1u << 31;
    int g = int((hi >> 19) & 31u), dg = int((hi >> 16) & 7u); dg -= (dg & 4) << 1;
    if (g + dg < 0) hi |= 1u << 23;
    uint bx = (hi >> 11) & 3u, by = (hi >> 8) & 3u;
    hi |= bx + by >= 4u ? 7u << 13 : 1u << 10;
    out64 = uvec2(hi, lo);
  }
  return out64;
}
const ivec4 EAC[16] = ivec4[16](ivec4(-15, -9, -6, -3), ivec4(-13, -10, -7, -3), ivec4(-13, -8, -5, -2), ivec4(-13, -6, -4, -2),
  ivec4(-12, -8, -6, -3), ivec4(-11, -9, -7, -3), ivec4(-11, -8, -7, -4), ivec4(-11, -8, -5, -3), ivec4(-10, -8, -6, -2),
  ivec4(-10, -8, -5, -2), ivec4(-10, -8, -4, -2), ivec4(-10, -7, -5, -2), ivec4(-10, -7, -4, -3), ivec4(-10, -3, -2, -1),
  ivec4(-9, -8, -6, -4), ivec4(-9, -7, -5, -3));
float eacMod(int t, int j) { int b = EAC[t][3 - (j & 3)]; return float(j < 4 ? b : -b - 1); }
// EAC of channel ch as a big-endian 64-bit word. r11: the 11-bit decode (base * 8 + 4 + modifier * multiplier * 8),
// else the alpha one (base + modifier * multiplier), both seen in 0..255 units
uvec2 eac(int ch, bool r11) {
  float u[16];
  float lo = 1e9, hi = -1e9;
  for (int i = 0; i < 16; i++) {
    float v = px[i][ch];
    u[i] = r11 ? (v * 2047.0 / 255.0 - 4.0) / 8.0 : v;
    lo = min(lo, u[i]); hi = max(hi, u[i]);
  }
  float cl0 = r11 ? -0.5 : 0.0, cl1 = r11 ? 255.375 : 255.0;
  float best = 1e30; uint bb = 0u, bm = 1u, bt = 0u; uvec2 bidx = uvec2(0u);
  for (int t = 0; t < 16; t++) {
    float tlo = eacMod(t, 3), thi = eacMod(t, 7), m0 = (hi - lo) / (thi - tlo);
    for (int k = -1; k <= 1; k++) {
      float m = clamp(floor(m0 + 0.5) + float(k), 1.0, 15.0);
      float base = clamp(floor((hi + lo) * 0.5 - (thi + tlo) * 0.5 * m + 0.5), 0.0, 255.0);
      float e = 0.0; uvec2 idx = uvec2(0u);
      for (int i = 0; i < 16; i++) {
        float be = 1e30; uint bj = 0u;
        for (int j = 0; j < 8; j++) {
          float d = clamp(base + eacMod(t, j) * m, cl0, cl1) - u[i];
          if (d * d < be) { be = d * d; bj = uint(j); }
        }
        e += be;
        int x = i & 3, y = i >> 2;
        idx = put(idx, bj, 45 - 3 * (x * 4 + y));
      }
      if (e < best) { best = e; bb = uint(base); bm = uint(m); bt = uint(t); bidx = idx; }
    }
  }
  return uvec2((bb << 24) | (bm << 20) | (bt << 16) | bidx.y, bidx.x);
}
uvec2 le(uvec2 be) { return uvec2(bswap(be.x), bswap(be.y)); } // big-endian (high, low) -> the bytes' little-endian words
uvec2 bc64() { // rgb: ETC2 RGB, r: EAC R11
#ifdef KIND_R
  return le(eac(0, true));
#else
  return le(etc2());
#endif
}
uvec4 bc128() { // rgba: EAC alpha + ETC2 RGB, rg: EAC R11 red + green
#ifdef KIND_RG
  return uvec4(le(eac(0, true)), le(eac(1, true)));
#else
  return uvec4(le(eac(3, false)), le(etc2()));
#endif
}
`;

const MAIN = /* glsl */`
uniform ivec2 uBlocks; // the level's blocks
out uvec4 oBlock;
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy) - uOrigin;
#ifdef WIDE
  load(t);
  oBlock = bc128();
#else
  ivec2 b = ivec2(t.x * 2, t.y);
  load(b);
  uvec2 a = bc64();
  uvec2 c = uvec2(0u);
  if (b.x + 1 < uBlocks.x) { load(b + ivec2(1, 0)); c = bc64(); }
  oBlock = uvec4(a, c);
#endif
}`;

// the measure pass: per block, the squared error of the decoded texels against the source (0..255, sRGB for colour)
const ERR = /* glsl */`
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uSrc; uniform sampler2D uDec; uniform ivec2 uSize; uniform bool uSrgb;
out vec4 oErr;
vec3 toSrgb(vec3 l) { l = clamp(l, 0.0, 1.0); return mix(l * 12.92, 1.055 * pow(l, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, l)); }
void main() {
  ivec2 b = ivec2(gl_FragCoord.xy);
  vec4 s = vec4(0.0);
  for (int i = 0; i < 16; i++) {
    ivec2 p = min(b * 4 + ivec2(i & 3, i >> 2), uSize - 1);
    vec4 a = texelFetch(uSrc, p, 0), d = texelFetch(uDec, p, 0);
    if (uSrgb) { a.rgb = toSrgb(a.rgb); d.rgb = toSrgb(d.rgb); }
    vec4 e = (floor(a * 255.0 + 0.5) - d * 255.0);
    s += e * e;
  }
  oErr = s;
}`;

// ------------------------------------------------------------------ the pipeline
/** One encoder program per family and kind, a full-screen triangle, a scene to draw it. Per renderer. */
const kits = new WeakMap();
function kit(renderer) {
  let k = kits.get(renderer);
  if (k) return k;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const mesh = new THREE.Mesh(geo);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(mesh);
  k = { mesh, scene, camera: new THREE.Camera(), mats: new Map() };
  kits.set(renderer, k);
  return k;
}
function encoderMaterial(k, family, kind) {
  const key = `${family}:${kind}`;
  let m = k.mats.get(key);
  if (!m) {
    const wide = FORMATS[family][kind].bytes === 16;
    const defines = `${wide ? '#define WIDE\n' : ''}${kind === 'rg' ? '#define KIND_RG\n' : kind === 'r' ? '#define KIND_R\n' : ''}`;
    m = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: defines + COMMON + (family === 'bc' ? BC : ETC) + MAIN,
      uniforms: { uSrc: { value: null }, uLevel: { value: 0 }, uSize: { value: new THREE.Vector2() }, uOrigin: { value: new THREE.Vector2() }, uBlocks: { value: new THREE.Vector2() }, uSrgb: { value: false } },
      depthTest: false, depthWrite: false,
    });
    k.mats.set(key, m);
  }
  return m;
}

/**
 * The bound RGBA32UI target's pixels, once the GPU is done with them. (three's readRenderTargetPixelsAsync asks the
 * driver first whether it can read the format, and that question waits for all the uploads before it.)
 */
async function readBlocks(gl, w, h) {
  const out = new Uint32Array(w * h * 4), buf = gl.createBuffer();
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf);
  gl.bufferData(gl.PIXEL_PACK_BUFFER, out.byteLength, gl.STREAM_READ);
  gl.readPixels(0, 0, w, h, gl.RGBA_INTEGER, gl.UNSIGNED_INT, 0);
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  for (;;) {
    await new Promise((r) => setTimeout(r, 4));
    const s = gl.clientWaitSync(sync, gl.SYNC_FLUSH_COMMANDS_BIT, 0);
    if (s === gl.WAIT_FAILED) throw new Error('no readback');
    if (s !== gl.TIMEOUT_EXPIRED) break;
  }
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf);
  gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, out);
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  gl.deleteBuffer(buf); gl.deleteSync(sync);
  return out;
}

/**
 * Draw every level of one 2D source into an RGBA32UI target (the levels stacked from row 0) and start its readback.
 * -> { promise of the Uint32Array, rows: [{ y, bw, bh }] per level, width }
 */
function encodeLevels(renderer, k, mat, src, w, h, levels, bytes, srgb, rt) {
  const prevTarget = renderer.getRenderTarget(), prevClear = renderer.autoClear; // (put back at once: other textures are encoded meanwhile)
  const pair = bytes === 8 ? 2 : 1, rows = [];
  let y = 0;
  for (let l = 0; l < levels; l++) {
    const lw = Math.max(1, w >> l), lh = Math.max(1, h >> l), bw = Math.ceil(lw / 4), bh = Math.ceil(lh / 4);
    rows.push({ y, bw, bh }); y += bh;
  }
  const W = Math.ceil(Math.ceil(w / 4) / pair), H = y;
  if (!rt.target || rt.target.width !== W || rt.target.height !== H) {
    if (rt.target) rt.target.dispose();
    rt.target = new THREE.WebGLRenderTarget(W, H, { type: THREE.UnsignedIntType, format: THREE.RGBAIntegerFormat, internalFormat: 'RGBA32UI', depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
  }
  const T = rt.target, u = mat.uniforms;
  k.mesh.material = mat;
  renderer.autoClear = false;
  u.uSrc.value = src; u.uSrgb.value = srgb;
  for (let l = 0; l < levels; l++) {
    const { y: y0, bw, bh } = rows[l];
    u.uLevel.value = l; u.uSize.value.set(Math.max(1, w >> l), Math.max(1, h >> l)); u.uOrigin.value.set(0, y0); u.uBlocks.value.set(bw, bh);
    T.viewport.set(0, y0, Math.ceil(bw / pair), bh);
    renderer.setRenderTarget(T);
    renderer.render(k.scene, k.camera);
  }
  const promise = readBlocks(renderer.getContext(), W, H);
  fences++;
  renderer.setRenderTarget(prevTarget); renderer.autoClear = prevClear;
  return { promise, rows, width: W };
}

/** Copy one layer's levels out of the target's readback into the per-level arrays (layer `layer` of each). */
function scatter(buf, enc, bytes, mips, layer) {
  const src = new Uint8Array(buf.buffer), stride = enc.width * 16;
  enc.rows.forEach(({ y, bw, bh }, l) => {
    const row = bw * bytes, dst = mips[l].data, o = layer * row * bh;
    for (let j = 0; j < bh; j++) dst.set(src.subarray((y + j) * stride, (y + j) * stride + row), o + j * row);
  });
  releaseArray(buf); // this layer's private GPU readback, now copied into the mip chain
}

/** PSNR per channel (dB) of level 0 as the GPU decodes `data` (one layer), against the source `src`. */
async function measure(renderer, k, src, data, w, h, format, colorSpace, mask) {
  const dec = new THREE.CompressedTexture([{ data, width: w, height: h }], w, h, /** @type {any} */ (format));
  dec.colorSpace = colorSpace; dec.minFilter = dec.magFilter = THREE.NearestFilter; dec.generateMipmaps = false; dec.needsUpdate = true;
  if (!k.err) k.err = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: ERR, uniforms: { uSrc: { value: null }, uDec: { value: null }, uSize: { value: new THREE.Vector2() }, uSrgb: { value: false } }, depthTest: false, depthWrite: false });
  const bw = w / 4, bh = h / 4, T = new THREE.WebGLRenderTarget(bw, bh, { type: THREE.FloatType, depthBuffer: false });
  const u = k.err.uniforms;
  u.uSrc.value = src; u.uDec.value = dec; u.uSize.value.set(w, h); u.uSrgb.value = colorSpace === THREE.SRGBColorSpace;
  k.mesh.material = k.err;
  const prevTarget = renderer.getRenderTarget(), prevClear = renderer.autoClear;
  renderer.autoClear = false;
  renderer.setRenderTarget(T);
  renderer.render(k.scene, k.camera);
  fences++;
  const read = renderer.readRenderTargetPixelsAsync(T, 0, 0, bw, bh, new Float32Array(bw * bh * 4));
  renderer.setRenderTarget(prevTarget); renderer.autoClear = prevClear;
  const e = await read;
  T.dispose(); dec.dispose();
  const s = [0, 0, 0, 0];
  for (let i = 0; i < e.length; i += 4) for (let c = 0; c < 4; c++) s[c] += e[i + c];
  return s.map((v, c) => (mask[c] ? Math.round(10 * (10 * Math.log10((255 * 255 * w * h) / Math.max(v, 1e-9)))) / 10 : null)).filter((v) => v !== null);
}

const MASK = { rgb: [1, 1, 1, 0], rgba: [1, 1, 1, 1], rg: [1, 1, 0, 0], r: [1, 0, 0, 0] };
const AT_ONCE = 6; // textures on their way at most (compressTextures)
const mb = (b) => Math.round(b / 1048576 * 100) / 100;
function levelCount(tex, w, h) {
  if (tex.mipmaps && tex.mipmaps.length) return tex.mipmaps.length;
  const mip = tex.generateMipmaps && tex.minFilter !== THREE.NearestFilter && tex.minFilter !== THREE.LinearFilter;
  return mip ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1;
}

/**
 * Encode one texture now and turn it into a compressed texture in place (see header). Resolves to its statistics, or a
 * string saying why it was left as it is. `keep`: the blocks stay in texture.mipmaps[i].data after the upload (tests).
 * @param {THREE.WebGLRenderer} renderer
 * @param {THREE.Texture} tex
 * @param {'rgb'|'rgba'|'rg'|'r'} kind
 * @param {{ family?: 'bc'|'etc'|null, keep?: boolean, measure?: boolean, shared?: THREE.Texture[] }} [o]  shared: other
 *   Texture objects with the same source (they become the same compressed texture)
 * @returns {Promise<CompressedEntry|string>}
 */
export async function compressTexture(renderer, tex, kind, { family, keep = false, measure: meas = TextureCompress.options.measure, shared = [] } = {}) {
  const t0 = performance.now(), p = planTexture(renderer, tex, kind, family);
  if (typeof p === 'string') return p;
  const { mips, psnr } = await encodeTexture(renderer, tex, p, meas);
  return finishTexture(renderer, tex, p, mips, { keep, shared, psnr, t0 });
}

/** @typedef {{ family: string, kind: string, F: { format: any, bytes: number, ext: string, name: string }, w: number, h: number, layers: number, array: boolean, levels: number }} Plan */
/** How `tex` will be encoded, or why it cannot be. @returns {Plan|string} */
export function planTexture(renderer, tex, kind, family) {
  family = family === undefined ? compressFormats(renderer).family : family;
  if (!family) return 'no compressed format';
  const F = FORMATS[family][kind];
  if (!F) return `kind '${kind}'`;
  if (!renderer.extensions.get(F.ext)) return `${F.name} not exposed`;
  if (tex.isCompressedTexture || tex.isRenderTargetTexture) return 'not a plain texture';
  const array = !!tex.isDataArrayTexture, img = /** @type {any} */ (tex.image) || {};
  const w = img.width || img.videoWidth || 0, h = img.height || img.videoHeight || 0, layers = array ? img.depth : 1;
  if (!w || !h || w % 4 || h % 4) return `size ${w}x${h} (multiples of 4 only)`;
  if (tex.type !== THREE.UnsignedByteType || tex.format !== THREE.RGBAFormat) return 'not RGBA8';
  if (array && !img.data) return 'array without its CPU data (uploaded and freed)';
  return { family, kind, F, w, h, layers, array, levels: levelCount(tex, w, h) };
}

/**
 * The blocks of `tex` by Plan p, level by level (each level's layers one after the other), and its PSNR with `meas`.
 * @returns {Promise<{ mips: { data: Uint8Array, width: number, height: number }[], psnr: number[]|null }>}
 */
export async function encodeTexture(renderer, tex, p, meas = false) {
  const { F, w, h, layers, levels, kind } = p, k = kit(renderer), mat = encoderMaterial(k, p.family, kind), srgb = tex.colorSpace === THREE.SRGBColorSpace;
  const mips = [];
  for (let l = 0; l < levels; l++) {
    const lw = Math.max(1, w >> l), lh = Math.max(1, h >> l);
    mips.push({ data: new Uint8Array(Math.ceil(lw / 4) * Math.ceil(lh / 4) * F.bytes * layers), width: lw, height: lh });
  }
  const rt = { target: null };
  let psnr = null, scratch = null;
  try {
    if (!p.array) {
      renderer.initTexture(tex); // uploads it (and its mips) if it was not yet
      const enc = encodeLevels(renderer, k, mat, tex, w, h, levels, F.bytes, srgb, rt);
      scatter(await enc.promise, enc, F.bytes, mips, 0);
      if (meas) psnr = await measure(renderer, k, tex, mips[0].data, w, h, F.format, tex.colorSpace, MASK[kind]);
    } else {
      // layer by layer through a 2D scratch texture with the array's mips (GPU-filtered, as the array's would be)
      scratch = new THREE.DataTexture(null, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
      Object.assign(scratch, { colorSpace: tex.colorSpace, generateMipmaps: levels > 1, minFilter: levels > 1 ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter });
      const n = w * h * 4, sums = [], reads = [];
      for (let l = 0; l < layers; l++) {
        scratch.image.data = tex.image.data.subarray(l * n, (l + 1) * n); scratch.needsUpdate = true;
        renderer.initTexture(scratch);
        const enc = encodeLevels(renderer, k, mat, scratch, w, h, levels, F.bytes, srgb, rt);
        if (!meas) { // up to four layers' readbacks in flight
          reads.push(enc.promise.then((b) => scatter(b, enc, F.bytes, mips, l)));
          if (reads.length > 3) await reads.shift();
          continue;
        }
        scatter(await enc.promise, enc, F.bytes, mips, l);
        const one = mips[0].data.subarray(l * (mips[0].data.length / layers), (l + 1) * (mips[0].data.length / layers));
        sums.push(await measure(renderer, k, scratch, one, w, h, F.format, tex.colorSpace, MASK[kind]));
      }
      await Promise.all(reads);
      // the layers' PSNR from their mean squared error
      if (meas) psnr = sums[0].map((_, c) => Math.round(10 * -10 * Math.log10(sums.reduce((s, q) => s + Math.pow(10, -q[c] / 10), 0) / layers)) / 10);
    }
  } finally {
    if (rt.target) rt.target.dispose();
    if (scratch) { scratch.image.data = null; scratch.dispose(); }
  }
  return { mips, psnr };
}

/** `tex` and `shared` become the compressed texture of these blocks, on the GPU at once -> its CompressedEntry (ms: since t0). */
function finishTexture(renderer, tex, { F, kind, w, h, layers, array, levels }, mips, { keep = false, shared = [], psnr = null, t0 = 0, ms = Math.round(performance.now() - t0) }) {
  if (renderer.getContext().isContextLost()) return 'context lost';
  const name = texName(tex);
  // the texture, and the others that share its source (GLTFLoader's clones), become compressed and are uploaded now
  // (under the loading screen, not at their first draw); then the blocks' CPU copy goes unless `keep`
  for (const t of [tex, ...shared]) { becomeCompressed(t, F.format, mips, array ? layers : 0); renderer.initTexture(t); }
  if (!keep) for (const m of mips) {
    if (m.data.byteLength >= 65536) releaseArray(m.data);
    m.data = null;
  }
  const before = w * h * 4 * layers * mips.reduce((s, m) => s + (m.width * m.height) / (w * h), 0);
  const after = mips.reduce((s, m) => s + Math.ceil(m.width / 4) * Math.ceil(m.height / 4) * F.bytes * layers, 0);
  /** @type {CompressedEntry} */
  const entry = { name, kind, format: F.name, width: w, height: h, layers, levels, beforeMB: mb(before), afterMB: mb(after), ms };
  if (psnr) entry.psnr = psnr;
  return entry;
}

const texName = (tex) => tex.name || (tex.image && tex.image.src ? String(tex.image.src).split('/').pop() : '') || tex.constructor.name;

/**
 * Turn `tex` into a THREE.CompressedTexture / CompressedArrayTexture in place (its prototype too, so clone() and the
 * is* flags answer as one): three makes it a new GL texture at its next upload and drops the old one.
 */
function becomeCompressed(tex, format, mips, depth) {
  const t = /** @type {any} */ (tex), img = t.image;
  if (img && typeof img.close === 'function') img.close(); // an ImageBitmap
  // an array was encoded from its CPU pixels, never uploaded: its owner's "free the CPU copy" hook (freeAfterUpload:
  // releaseArray when it owns them) runs now, on the RGBA image it was set for
  if (depth && t.onUpdate) t.onUpdate(t);
  Object.setPrototypeOf(t, depth ? THREE.CompressedArrayTexture.prototype : THREE.CompressedTexture.prototype);
  t.isCompressedTexture = true;
  if (depth) { t.isCompressedArrayTexture = true; t.layerUpdates = t.layerUpdates || new Set(); t.layerUpdates.clear(); }
  t.isDataTexture = t.isCanvasTexture = false; // a DataTexture's own upload branch comes first in three
  t.image = depth ? { width: mips[0].width, height: mips[0].height, depth } : { width: mips[0].width, height: mips[0].height };
  t.mipmaps = mips;
  t.format = format; t.type = THREE.UnsignedByteType; t.internalFormat = null;
  t.generateMipmaps = false; t.flipY = false; t.premultiplyAlpha = false; t.unpackAlignment = 4;
  t.onUpdate = null; // compressTexture frees the blocks itself
  t.needsUpdate = true;
}

// ------------------------------------------------------------------ in a worker (header "In a worker")
let pool = null;
/** The worker, started the first time the options ask for it (null: none here). */
function encoder() {
  const o = TextureCompress.options;
  if (!pool && o.enabled && o.worker && o.family !== 'etc' && typeof OffscreenCanvas !== 'undefined') {
    pool = workerPool(() => new Worker(new URL('./textureCompress.worker.js', import.meta.url), { type: 'module' }), 1, { ahead: true, timeout: 120000 });
  }
  return pool && o.worker ? pool : null;
}
const isImage = (tex) => { const i = /** @type {any} */ (tex.image); return (typeof ImageBitmap !== 'undefined' && i instanceof ImageBitmap) || (typeof HTMLImageElement !== 'undefined' && i instanceof HTMLImageElement); };

/**
 * One message to the worker for `list` ({ q: { tex, ... }, p: Plan }) -> per item { mips, ms }, or null: not done. An
 * array's pixels go with it and come back with a failure; an image is copied, turned as its upload would turn it.
 */
async function encodeAway(list) {
  const items = await Promise.all(list.map(async ({ q: { tex }, p }) => {
    const { colorSpace, minFilter, generateMipmaps } = tex, o = { kind: p.kind, colorSpace, minFilter, generateMipmaps, width: p.w, height: p.h };
    if (p.array) return { ...o, layers: p.layers, data: tex.image.data };
    const element = !(tex.image instanceof ImageBitmap); // (an upload does not turn a bitmap)
    return { ...o, bitmap: await createImageBitmap(tex.image, { colorSpaceConversion: 'none', premultiplyAlpha: 'none', ...(element && tex.flipY ? { imageOrientation: 'flipY' } : {}) }) };
  }));
  const { done } = await pool.run({ items }, items.map((o) => (o.data ? o.data.buffer : o.bitmap)));
  return done.map((r, i) => {
    if (r.mips) return r;
    if (r.data) list[i].q.tex.image.data = r.data;
    return null;
  });
}

let last = null; // the last call's work

/**
 * run(item) for every item of the list, the next one while the last ones are still on their way (their blocks' way back
 * is a wait of 5 ms and more each), as long as they and it hold no more texels than the biggest one alone does.
 * @template T
 * @param {T[]} list @param {(item: T) => number} texels @param {(item: T, i: number) => Promise<any>} run (never rejects)
 */
export async function overlapped(list, texels, run) {
  const most = Math.max(...list.map(texels)), open = new Set();
  let held = 0;
  for (const [i, q] of list.entries()) {
    const size = texels(q);
    while (open.size && (held + size > most || open.size >= AT_ONCE)) await Promise.race(open);
    held += size;
    const one = run(q, i).then(() => { held -= size; open.delete(one); });
    open.add(one);
  }
  await Promise.all(open);
}

/**
 * Encode every texture marked since the last call (markCompressible), in place, when TextureCompress.options.enabled.
 * Resolves to (and keeps in TextureCompress.stats) what has been done so far: per texture its format, sizes, MB before
 * and after, time (and PSNR with options.measure); textures left as they were in `skipped`. Never throws.
 * Calls do their work one after the other. `only`: these of the marked ones now, the rest at a later call: for what is
 * ready early in a load, encoded while it goes on with other things. 'images': those from image files, which nobody
 * paints again (once nothing clones or marks one of their sources any more). `more`: another call follows (with `only`
 * one does); the last one ends the worker and writes the console line.
 * @param {THREE.WebGLRenderer} renderer
 * @param {{ only?: THREE.Texture[] | 'images' | null, more?: boolean }} [o]
 * @returns {Promise<CompressStats>}
 */
export function compressTextures(renderer, { only = null, more = !!only } = {}) {
  if (more && !TextureCompress.options.early) only = []; // (nothing now)
  // one entry per source: textures that share one (clone()) are converted together, as the first one's kind
  const bySource = new Map(), wanted = Array.isArray(only) && new Set(only.map((t) => t.source));
  for (const [tex, kind] of pending) {
    if (wanted ? !wanted.has(tex.source) : only && !isImage(tex)) continue;
    const g = bySource.get(tex.source); if (g) g.shared.push(tex); else bySource.set(tex.source, { tex, kind, shared: [] });
    pending.delete(tex);
  }
  const before = last, run = (async () => {
    await before;
    const st = await encodeAll(renderer, [...bySource.values()], !more);
    if (!more && pool) pool.close(); // (the load is over: what is marked later is encoded here)
    return st;
  })();
  last = run;
  return run;
}

/** compressTextures of `list` ({ tex, kind, shared }), added to the statistics; log: the console line. */
async function encodeAll(renderer, list, log) {
  const o = TextureCompress.options, t0 = performance.now(), f0 = fences;
  if (typeof location !== 'undefined' && /[?&]texpsnr\b/.test(location.search)) o.measure = true;
  const { family, exposed, reason } = renderer ? compressFormats(renderer) : { family: null, exposed: [], reason: 'no renderer' };
  /** @type {CompressStats} */
  const st = TextureCompress.stats = TextureCompress.stats || { family, exposed, textures: [], skipped: [], beforeMB: 0, afterMB: 0, ms: 0, fences: 0 };
  if (!o.enabled) return st;
  const done = [], here = [], sent = [], away = family === 'bc' && !o.measure ? encoder() : null;
  for (const [i, q] of list.entries()) {
    const p = family ? planTexture(renderer, q.tex, /** @type {any} */ (q.kind), family) : reason;
    if (typeof p === 'string') { done[i] = { texture: texName(q.tex), why: p }; continue; }
    (away && away.ready && (p.array ? q.tex.userData.ownPixels : isImage(q.tex)) ? sent : here).push({ q, p, i });
  }
  if (sent.length) {
    const back = await encodeAway(sent).catch((e) => { console.warn(`[TextureCompress] no worker (${e && e.message ? e.message : e})`); return []; });
    sent.forEach((s, n) => {
      const r = back[n];
      if (r) done[s.i] = finishTexture(renderer, s.q.tex, s.p, r.mips, { shared: s.q.shared, ms: r.ms });
      else if (s.p.array && !s.q.tex.image.data.length) done[s.i] = 'its pixels were lost with the worker';
      else here.push(s);
    });
  }
  await overlapped(here, ({ p }) => p.w * p.h, ({ q, p, i }) => compressTexture(renderer, q.tex, /** @type {any} */ (q.kind), { family: p.family, shared: q.shared })
    .then((r) => { done[i] = r; }, (e) => { done[i] = e && e.message ? e.message : String(e); }));
  for (const [i, q] of list.entries()) if (typeof done[i] === 'string') done[i] = { texture: texName(q.tex), why: done[i] };
  for (const r of done) {
    if ('why' in r) st.skipped.push(r);
    else { st.textures.push(r); st.beforeMB = mb((st.beforeMB + r.beforeMB) * 1048576); st.afterMB = mb((st.afterMB + r.afterMB) * 1048576); }
  }
  st.ms += Math.round(performance.now() - t0); st.fences += fences - f0;
  if (o.log && log && (st.textures.length || st.skipped.length)) {
    console.info(`[TextureCompress] ${st.textures.length} textures ${family ? `to ${family.toUpperCase()}` : ''}: ${st.beforeMB} -> ${st.afterMB} MB in ${st.ms} ms${st.skipped.length ? `; left: ${st.skipped.map((s) => `${s.texture} (${s.why})`).join(', ')}` : ''}`);
    if (o.measure) for (const e of st.textures) console.info(`[TextureCompress] ${JSON.stringify(e)}`); // one line each: tools read them
  }
  return st;
}
