// The in-page half of test/browser/detail-metric.mjs, imported by URL into a page served by the Vite dev server (so
// `three` is the page's own instance). Nothing here runs in the game: it measures what a frame shows.
//
//   frameDraws(renderer, render, isMain)  one frame's draws by pass: triangles and draw calls of the main pass (the
//                                         camera's scene pass), the shadow passes and the rest (post quads, other
//                                         scenes), the objects the main pass drew and the size of its target
//   idPass(renderer, scene, camera, objects, [w, h], label)
//                                         the scene once more into a float target, every drawn material swapped for a
//                                         clone that writes (draw call, instance, triangle) per pixel; the distinct
//                                         triples are the visible triangles. Also each pixel's texture class (below)
//   selfTest()                            a known scene (grid half hidden, instanced, batched, skinned, a custom vertex
//                                         shader, cut-outs, a zero-alpha blend, a magnified and a minified texture)
//                                         drawn by its own renderer: every count against the one it must be
//
// The clone keeps the original material whole (its onBeforeCompile patches, defines, vertex shader, alpha test, side,
// depth state), so a vertex moved by a shader (wind, impostors facing the camera, skinning, instancing, batching) and
// a fragment discarded by a cut-out land where they do in the frame; only blending is off and alpha to coverage
// becomes the plain alpha test. The old main() of each shader runs first and the new one overwrites the colour.
//
// Triangle ids. WebGL2 has no gl_PrimitiveID, so every indexed draw of the pass is replayed de-indexed: its indices and
// the vertices they reach are read back from the GPU buffers (getBufferSubData; the engine drops most CPU arrays after
// upload) into a temporary vertex array object that keeps the original's attribute layout, instanced attributes
// untouched, and drawn with drawArrays*, so gl_VertexID / 3 is the triangle's index in the draw. A BatchedMesh's
// multi-draw becomes one multiDrawArrays over its ranges laid end to end (gl_DrawID stays the item). Each draw call
// gets its own id through a uniform that three.js does not know about (set at the GL level, so its cache is not
// involved). Exact for triangles; morph targets (read by gl_VertexID in three r180) would be misplaced (counted in
// `morph`). Points and lines are not triangles: they are left out (and do not occlude).
//
// Transparent and blended surfaces are drawn last without blending, so they own the pixels they cover; a fragment
// whose blended contribution is nil (alpha under 0.002, or an additive colour that dark) is discarded first.
//
// Texture class (alpha channel): 1 the surface samples no mipmapped texture there (flat or analytic shading, such as
// the road), 2 it samples at least one and some sample takes a mip level of 0 or more, 3 every mipmapped texture it
// samples there is magnified (mip level below 0: one texel covers more than a pixel, the surface wants a finer level
// than exists). Every texture()/texture2D()/textureLod()/textureGrad() call on a sampler2D or sampler2DArray uniform of
// the fragment shader is instrumented; the level is the GL one with anisotropy (lambda = log2(rho_max / N), N =
// min(ceil(rho_max / rho_min), the texture's anisotropy)) from the same derivatives the sample uses. A texture counts
// when its minification filter uses mipmaps and it has them (generated or uploaded); render targets and data
// textures without mips (light lists, shadow maps, screen copies) do not.
import * as THREE from 'three';

export { THREE };

const MAIN = /\bvoid\s+main\s*\(\s*(?:void)?\s*\)/g; // every one: an included chunk may hold a wrapper main in a dead #if (GBuffer's)
const MIP = new Set([THREE.NearestMipmapNearestFilter, THREE.NearestMipmapLinearFilter, THREE.LinearMipmapNearestFilter, THREE.LinearMipmapLinearFilter]);

/**
 * Triangles and draw calls of one frame by pass (renderBufferDirect hooked while `render` runs).
 * @param {THREE.WebGLRenderer} renderer
 * @param {() => void} render  draws one frame
 * @param {(scene: THREE.Object3D, camera: THREE.Camera) => boolean} isMain  the main pass's scene and camera
 * @returns {{ main: { tris: number, draws: number }, shadow: { tris: number, draws: number }, other: { tris: number, draws: number },
 *   objects: Set<THREE.Object3D>, size: [number, number] | null }}
 */
export function frameDraws(renderer, render, isMain) {
  const r = renderer, info = r.info.render, orig = r.renderBufferDirect;
  const out = { main: { tris: 0, draws: 0 }, shadow: { tris: 0, draws: 0 }, other: { tris: 0, draws: 0 }, objects: new Set(), size: null };
  r.renderBufferDirect = function (cam, scene, geo, mat, obj) {
    const t0 = info.triangles, c0 = info.calls;
    orig.apply(this, arguments);
    const k = !scene ? 'shadow' : isMain(scene, cam) ? 'main' : 'other';
    out[k].tris += info.triangles - t0; out[k].draws += info.calls - c0;
    if (k !== 'main') return;
    out.objects.add(obj);
    if (!out.size) { const rt = r.getRenderTarget(), gl = r.getContext(); out.size = rt ? [rt.width, rt.height] : [gl.drawingBufferWidth, gl.drawingBufferHeight]; }
  };
  try { render(); } finally { r.renderBufferDirect = orig; }
  return out;
}

// ------------------------------------------------------------------------------------------------- the ID material
const FS_HEAD = /* glsl */`
flat in highp ivec2 engIdV;
uniform float engDrawId;
uniform float engTransp;
float engLod = -1e9;
bool engArt = false;
float engLambda(vec2 sz, vec2 dx, vec2 dy, float a) {
	float px = length(dx * sz), py = length(dy * sz), hi = max(px, py), lo = max(min(px, py), 1e-20);
	return log2(max(hi / min(ceil(hi / lo), a), 1e-20));
}
void engNote(float l, float a) { if (a > 0.0) { engArt = true; engLod = max(engLod, l); } }
vec4 engT(sampler2D s, float a, vec2 uv) { engNote(engLambda(vec2(textureSize(s, 0)), dFdx(uv), dFdy(uv), a), a); return texture(s, uv); }
vec4 engT(sampler2D s, float a, vec2 uv, float b) { engNote(engLambda(vec2(textureSize(s, 0)), dFdx(uv), dFdy(uv), a) + b, a); return texture(s, uv, b); }
vec4 engTL(sampler2D s, float a, vec2 uv, float l) { engNote(l, a); return textureLod(s, uv, l); }
vec4 engTG(sampler2D s, float a, vec2 uv, vec2 dx, vec2 dy) { engNote(engLambda(vec2(textureSize(s, 0)), dx, dy, a), a); return textureGrad(s, uv, dx, dy); }
vec4 engT(sampler2DArray s, float a, vec3 uv) { engNote(engLambda(vec2(textureSize(s, 0).xy), dFdx(uv.xy), dFdy(uv.xy), a), a); return texture(s, uv); }
vec4 engT(sampler2DArray s, float a, vec3 uv, float b) { engNote(engLambda(vec2(textureSize(s, 0).xy), dFdx(uv.xy), dFdy(uv.xy), a) + b, a); return texture(s, uv, b); }
vec4 engTL(sampler2DArray s, float a, vec3 uv, float l) { engNote(l, a); return textureLod(s, uv, l); }
vec4 engTG(sampler2DArray s, float a, vec3 uv, vec2 dx, vec2 dy) { engNote(engLambda(vec2(textureSize(s, 0).xy), dx, dy, a), a); return textureGrad(s, uv, dx, dy); }
`;
const fsTail = (out) => /* glsl */`
void main() {
	engMainF();
	vec4 engO = ${out};
	if (engTransp > 0.5 && (engTransp > 1.5 ? max(max(engO.r, engO.g), engO.b) * engO.a : engO.a) < 0.002) discard;
	${out} = vec4(engDrawId, float(engIdV.x), float(engIdV.y), engArt ? (engLod < 0.0 ? 3.0 : 2.0) : 1.0);
}
`;
const VS_TAIL = /* glsl */`
void main() {
	engMainV();
#ifdef USE_BATCHING
	engIdV = ivec2(gl_DrawID, gl_VertexID / 3);
#else
	engIdV = ivec2(gl_InstanceID, gl_VertexID / 3);
#endif
}
`;
const resolveIncludes = (s) => s.replace(/^[ \t]*#include +<([\w\d./]+)>/gm, (m, n) => (THREE.ShaderChunk[n] === undefined ? m : resolveIncludes(THREE.ShaderChunk[n])));
// anisotropy of a texture that counts for the texture class (0: it does not, see the header)
function artAniso(t, cap) {
  if (!t || !t.isTexture || t.isRenderTargetTexture || t.isDepthTexture || !MIP.has(t.minFilter)) return 0;
  if (!(t.generateMipmaps || (t.mipmaps && t.mipmaps.length > 1))) return 0;
  return Math.max(1, Math.min(t.anisotropy || 1, cap));
}

function instrument(sh, c, transp, renderer) {
  const glsl3 = c.glslVersion === THREE.GLSL3;
  let fs = resolveIncludes(sh.fragmentShader);
  const out = glsl3 ? (/\bout\s+(?:(?:highp|mediump|lowp)\s+)?vec4\s+(\w+)\s*;/.exec(fs) || [])[1] : 'gl_FragColor';
  if (c.isRawShaderMaterial || !out || !fs.match(MAIN) || !sh.vertexShader.match(MAIN)) { c.userData.engBad = true; return; }
  const cap = renderer.capabilities.getMaxAnisotropy(), names = new Set(), decl = [];
  for (const m of fs.matchAll(/\buniform\s+(?:(?:highp|mediump|lowp)\s+)?(?:sampler2D|sampler2DArray)\s+(\w+)\s*;/g)) names.add(m[1]);
  for (const name of names) {
    const u = sh.uniforms[name], v = (u && u.value) || (c[name] && c[name].isTexture ? c[name] : null);
    sh.uniforms[`engA_${name}`] = { value: artAniso(v, cap) };
    decl.push(`uniform float engA_${name};`);
    fs = fs.replace(new RegExp(`\\b(texture2D|texture|textureLod|textureGrad)\\s*\\(\\s*${name}\\s*,`, 'g'),
      (m, f) => `${f === 'textureLod' ? 'engTL' : f === 'textureGrad' ? 'engTG' : 'engT'}(${name}, engA_${name},`);
  }
  sh.uniforms.engTransp = { value: transp };
  sh.fragmentShader = `${FS_HEAD}${decl.join('\n')}\n${fs.replace(MAIN, 'void engMainF()')}${fsTail(out)}`;
  sh.vertexShader = `flat out highp ivec2 engIdV;\n${sh.vertexShader.replace(MAIN, 'void engMainV()')}${VS_TAIL}`;
}

const clones = new WeakMap();
// the ID clone of a material (one per material, kept for the page's life: its program is compiled once)
function idMaterial(m) {
  let c = clones.get(m);
  if (c) return c;
  const ud = m.userData, u = m.uniforms;
  m.userData = {}; if (u) m.uniforms = {}; // Material.copy JSON-clones userData; ShaderMaterial.copy clones every texture
  try { c = m.clone(); } finally { m.userData = ud; if (u) m.uniforms = u; }
  c.userData = { ...ud }; // the original's, shallow (an onBeforeCompile may read it)
  if (u) c.uniforms = { ...u };
  c.defines = Object.fromEntries(Object.entries(m.defines || {}).filter(([k]) => !k.startsWith('ENGINE_GBUFFER'))); // no G-buffer outputs
  c.blending = THREE.NoBlending; c.alphaToCoverage = false;
  const transp = m.blending === THREE.AdditiveBlending ? 2 : (m.transparent || m.blending !== THREE.NormalBlending) && m.blending !== THREE.NoBlending ? 1 : 0;
  const obc = m.onBeforeCompile, key = m.customProgramCacheKey();
  c.onBeforeCompile = function (sh, r) { obc.call(this, sh, r); instrument(sh, c, transp, r); };
  c.customProgramCacheKey = () => `detail-id|${key}`;
  if (Object.prototype.hasOwnProperty.call(m, 'onBeforeRender')) c.onBeforeRender = (...a) => m.onBeforeRender(...a);
  c.userData.engId = true;
  clones.set(m, c);
  return c;
}

// ------------------------------------------------------------------------------------------- de-indexed GL draws
const TYPE_BYTES = { 0x1400: 1, 0x1401: 1, 0x1402: 2, 0x1403: 2, 0x1404: 4, 0x1405: 4, 0x1406: 4, 0x140b: 2 };
const PACKED = new Set([0x8d9f, 0x8368]); // INT_2_10_10_10_REV, UNSIGNED_INT_2_10_10_10_REV

// While installed, every TRIANGLES draw of a material that is an ID clone (state.cur) gets an id and is replayed
// de-indexed (see the header). Returns { draws, uninstall() }: draws[id] = { obj, tris, inst, span }.
function interceptDraws(gl, state) {
  const md = gl.getExtension('WEBGL_multi_draw');
  const saved = [], draws = [null], locs = new WeakMap(), bufIds = new WeakMap(), cache = new Map();
  let nextBuf = 1;
  const bid = (b) => { let i = bufIds.get(b); if (!i) bufIds.set(b, i = nextBuf++); return i; };
  const orig = {
    da: gl.drawArrays, dai: gl.drawArraysInstanced, de: gl.drawElements, dei: gl.drawElementsInstanced,
    mda: md && md.multiDrawArraysWEBGL, mde: md && md.multiDrawElementsWEBGL,
  };
  const live = (mode) => mode === gl.TRIANGLES && state.cur && state.cur.mat.userData.engId;
  const tag = (meta) => {
    const prog = gl.getParameter(gl.CURRENT_PROGRAM);
    let loc = locs.get(prog);
    if (loc === undefined) locs.set(prog, loc = gl.getUniformLocation(prog, 'engDrawId'));
    if (loc) gl.uniform1f(loc, draws.length);
    meta.obj = state.cur.obj;
    draws.push(meta);
  };
  const skip = () => state.cur.mat.userData.engBad || state.cur.obj.morphTargetInfluences;
  const attribs = () => {
    const out = [], n = gl.getParameter(gl.MAX_VERTEX_ATTRIBS);
    for (let loc = 0; loc < n; loc++) {
      if (!gl.getVertexAttrib(loc, gl.VERTEX_ATTRIB_ARRAY_ENABLED)) continue;
      out.push({
        loc, buf: gl.getVertexAttrib(loc, gl.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING), size: gl.getVertexAttrib(loc, gl.VERTEX_ATTRIB_ARRAY_SIZE),
        type: gl.getVertexAttrib(loc, gl.VERTEX_ATTRIB_ARRAY_TYPE), norm: gl.getVertexAttrib(loc, gl.VERTEX_ATTRIB_ARRAY_NORMALIZED),
        stride: gl.getVertexAttrib(loc, gl.VERTEX_ATTRIB_ARRAY_STRIDE), int: gl.getVertexAttrib(loc, gl.VERTEX_ATTRIB_ARRAY_INTEGER),
        div: gl.getVertexAttrib(loc, gl.VERTEX_ATTRIB_ARRAY_DIVISOR), off: gl.getVertexAttribOffset(loc, gl.VERTEX_ATTRIB_ARRAY_POINTER),
      });
    }
    return out;
  };
  const pointer = (a, stride, off) => {
    if (a.int) gl.vertexAttribIPointer(a.loc, a.size, a.type, stride, off); else gl.vertexAttribPointer(a.loc, a.size, a.type, a.norm, stride, off);
  };
  // the bound VAO's indexed ranges as a de-indexed VAO (cached for the pass: shared geometry is read once)
  function deindexed(counts, offsets, type) {
    const ebo = gl.getParameter(gl.ELEMENT_ARRAY_BUFFER_BINDING), attrs = attribs();
    const key = `${bid(ebo)}|${type}|${counts.join(',')}|${offsets.join(',')}|${attrs.map((a) => [a.loc, bid(a.buf), a.size, a.type, a.norm, a.stride, a.int, a.div, a.off].join(':')).join(';')}`;
    let e = cache.get(key);
    if (e) return e;
    const bpe = type === gl.UNSIGNED_INT ? 4 : type === gl.UNSIGNED_SHORT ? 2 : 1, Arr = bpe === 4 ? Uint32Array : bpe === 2 ? Uint16Array : Uint8Array;
    let total = 0, lo = Infinity, hi = 0;
    for (let i = 0; i < counts.length; i++) { total += counts[i]; lo = Math.min(lo, offsets[i]); hi = Math.max(hi, offsets[i] + counts[i] * bpe); }
    const span = new Arr((hi - lo) / bpe);
    gl.getBufferSubData(gl.ELEMENT_ARRAY_BUFFER, lo, span);
    const idx = new Uint32Array(total);
    let k = 0, vmin = Infinity, vmax = 0;
    for (let i = 0; i < counts.length; i++) {
      const s = (offsets[i] - lo) / bpe;
      for (let j = 0; j < counts[i]; j++) { const v = span[s + j]; idx[k++] = v; if (v < vmin) vmin = v; if (v > vmax) vmax = v; }
    }
    const reads = new Map(); // one read per buffer and draw (interleaved attributes share one)
    for (const a of attrs) {
      if (a.div) continue;
      a.es = PACKED.has(a.type) ? 4 : a.size * TYPE_BYTES[a.type]; a.st = a.stride || a.es;
      const r = reads.get(a.buf) || { b0: Infinity, b1: 0 };
      r.b0 = Math.min(r.b0, a.off + vmin * a.st); r.b1 = Math.max(r.b1, a.off + vmax * a.st + a.es);
      reads.set(a.buf, r);
    }
    for (const [buf, r] of reads) {
      gl.bindBuffer(gl.COPY_READ_BUFFER, buf);
      r.b1 = Math.min(r.b1, gl.getBufferParameter(gl.COPY_READ_BUFFER, gl.BUFFER_SIZE));
      r.u8 = new Uint8Array(Math.max(0, r.b1 - r.b0));
      gl.getBufferSubData(gl.COPY_READ_BUFFER, r.b0, r.u8);
    }
    gl.bindBuffer(gl.COPY_READ_BUFFER, null);
    const vao = gl.createVertexArray(), bufs = [];
    gl.bindVertexArray(vao);
    for (const a of attrs) {
      gl.enableVertexAttribArray(a.loc);
      if (a.div) { gl.bindBuffer(gl.ARRAY_BUFFER, a.buf); pointer(a, a.stride, a.off); gl.vertexAttribDivisor(a.loc, a.div); continue; }
      const r = reads.get(a.buf), base = a.off - r.b0, es = a.es, st = a.st, out = new Uint8Array(total * es);
      if (es % 4 === 0 && st % 4 === 0 && base % 4 === 0) {
        const s32 = new Uint32Array(r.u8.buffer, 0, r.u8.byteLength >> 2), o32 = new Uint32Array(out.buffer), w = es >> 2, sw = st >> 2, bw = base >> 2;
        for (let i = 0; i < total; i++) { const s = bw + idx[i] * sw, d = i * w; for (let c = 0; c < w; c++) o32[d + c] = s32[s + c]; }
      } else {
        for (let i = 0; i < total; i++) { const s = base + idx[i] * st, d = i * es; for (let c = 0; c < es; c++) out[d + c] = r.u8[s + c]; }
      }
      const nb = gl.createBuffer(); bufs.push(nb);
      gl.bindBuffer(gl.ARRAY_BUFFER, nb); gl.bufferData(gl.ARRAY_BUFFER, out, gl.STATIC_DRAW);
      pointer(a, es, 0); gl.vertexAttribDivisor(a.loc, 0);
    }
    const firsts = new Int32Array(counts.length);
    for (let i = 1; i < counts.length; i++) firsts[i] = firsts[i - 1] + counts[i - 1];
    e = { vao, bufs, total, firsts, counts: Int32Array.from(counts) };
    cache.set(key, e);
    return e;
  }
  const replay = (counts, offsets, type, inst, multi) => {
    const prev = gl.getParameter(gl.VERTEX_ARRAY_BINDING), e = deindexed(counts, offsets, type);
    gl.bindVertexArray(e.vao);
    if (multi) orig.mda.call(md, gl.TRIANGLES, e.firsts, 0, e.counts, 0, counts.length);
    else if (inst > 0) orig.dai.call(gl, gl.TRIANGLES, 0, e.total, inst);
    else orig.da.call(gl, gl.TRIANGLES, 0, e.total);
    gl.bindVertexArray(prev);
    return e.total;
  };
  const on = (obj, name, fn) => { saved.push([obj, name, Object.prototype.hasOwnProperty.call(obj, name), obj[name]]); obj[name] = fn; };
  on(gl, 'drawArrays', function (mode, first, count) {
    if (!live(mode)) return orig.da.apply(gl, arguments);
    if (skip()) { draws.skipped += count / 3; return undefined; }
    tag({ tris: count / 3, inst: 1, span: Math.ceil((first + count) / 3) });
    return orig.da.apply(gl, arguments);
  });
  on(gl, 'drawArraysInstanced', function (mode, first, count, n) {
    if (!live(mode)) return orig.dai.apply(gl, arguments);
    if (skip()) { draws.skipped += n * count / 3; return undefined; }
    tag({ tris: n * count / 3, inst: n, span: Math.ceil((first + count) / 3) });
    return orig.dai.apply(gl, arguments);
  });
  on(gl, 'drawElements', function (mode, count, type, offset) {
    if (!live(mode)) return orig.de.apply(gl, arguments);
    if (skip()) { draws.skipped += count / 3; return undefined; }
    tag({ tris: count / 3, inst: 1, span: Math.ceil(count / 3) });
    replay([count], [offset], type, 0, false);
    return undefined;
  });
  on(gl, 'drawElementsInstanced', function (mode, count, type, offset, n) {
    if (!live(mode)) return orig.dei.apply(gl, arguments);
    if (skip()) { draws.skipped += n * count / 3; return undefined; }
    tag({ tris: n * count / 3, inst: n, span: Math.ceil(count / 3) });
    replay([count], [offset], type, n, false);
    return undefined;
  });
  if (md) {
    on(md, 'multiDrawArraysWEBGL', function (mode, firsts, fo, counts, co, n) {
      if (!live(mode)) return orig.mda.apply(md, arguments);
      let tris = 0, end = 0;
      for (let i = 0; i < n; i++) { tris += counts[co + i] / 3; end = Math.max(end, firsts[fo + i] + counts[co + i]); }
      if (skip()) { draws.skipped += tris; return undefined; }
      tag({ tris, inst: n, span: Math.ceil(end / 3) });
      return orig.mda.apply(md, arguments);
    });
    on(md, 'multiDrawElementsWEBGL', function (mode, counts, co, type, offsets, oo, n) {
      if (!live(mode)) return orig.mde.apply(md, arguments);
      const c = Array.from(counts.slice(co, co + n)), o = Array.from(offsets.slice(oo, oo + n)), total = c.reduce((s, x) => s + x, 0);
      if (skip()) { draws.skipped += total / 3; return undefined; }
      tag({ tris: total / 3, inst: n, span: Math.ceil(total / 3) });
      replay(c, o, type, 0, true);
      return undefined;
    });
  }
  draws.skipped = 0;
  return {
    draws,
    uninstall() {
      for (let i = saved.length - 1; i >= 0; i--) { const [obj, name, own, fn] = saved[i]; if (own) obj[name] = fn; else delete obj[name]; }
      for (const e of cache.values()) { gl.deleteVertexArray(e.vao); for (const b of e.bufs) gl.deleteBuffer(b); }
      cache.clear();
    },
  };
}

// ----------------------------------------------------------------------------------------------------- the ID pass
/**
 * Render `objects` (the main pass's, from frameDraws) once more with ID materials and count what shows.
 * @param {THREE.WebGLRenderer} renderer
 * @param {THREE.Scene} scene
 * @param {THREE.Camera} camera
 * @param {Set<THREE.Object3D>} objects
 * @param {[number, number]} size  the main pass's target size
 * @param {(obj: THREE.Object3D) => string} [label]  a group name per object, for the breakdown
 * @returns {{ visible: number, submitted: number, skipped: number, draws: number, pixels: number, covered: number,
 *   textured: number, magnified: number, groups: Object<string, { submitted: number, visible: number }> }}
 */
export function idPass(renderer, scene, camera, objects, [W, H], label = () => 'all') {
  const r = renderer, gl = r.getContext();
  const swapped = [], hidden = [];
  scene.traverse((o) => {
    if (!(o.isMesh || o.isLine || o.isPoints || o.isSprite)) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (objects.has(o) && (o.isMesh || o.isSprite) && !mats.some((m) => m.wireframe)) {
      swapped.push([o, o.material]);
      o.material = Array.isArray(o.material) ? o.material.map(idMaterial) : idMaterial(o.material);
    } else { hidden.push([o, o.layers.mask]); o.layers.mask = 0; }
  });
  const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType, depthBuffer: true, stencilBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
  const state = { cur: null }, hook = interceptDraws(gl, state), orig = r.renderBufferDirect;
  r.renderBufferDirect = function (cam, sc, geo, mat, obj) {
    const prev = state.cur; state.cur = { mat, obj };
    try { orig.apply(this, arguments); } finally { state.cur = prev; }
  };
  const keep = { target: r.getRenderTarget(), autoClear: r.autoClear, color: r.getClearColor(new THREE.Color()), alpha: r.getClearAlpha(),
    shadows: r.shadowMap.autoUpdate, shadowNeeds: r.shadowMap.needsUpdate, bg: scene.background };
  const px = new Float32Array(W * H * 4);
  try {
    r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = false; scene.background = null;
    r.setRenderTarget(rt); r.setClearColor(0x000000, 0); r.autoClear = false; r.clear(true, true, true);
    r.render(scene, camera);
    r.readRenderTargetPixels(rt, 0, 0, W, H, px);
  } finally {
    r.renderBufferDirect = orig; hook.uninstall();
    for (const [o, m] of swapped) o.material = m;
    for (const [o, mask] of hidden) o.layers.mask = mask;
    scene.background = keep.bg; r.shadowMap.autoUpdate = keep.shadows; r.shadowMap.needsUpdate = keep.shadowNeeds;
    r.setRenderTarget(keep.target); r.autoClear = keep.autoClear; r.setClearColor(keep.color, keep.alpha);
    rt.dispose();
  }
  // key = base(draw) + instance * span(draw) + triangle: distinct keys are distinct visible triangles
  const D = hook.draws, base = new Float64Array(D.length + 1);
  for (let i = 1; i < D.length; i++) base[i + 1] = base[i] + D[i].inst * D[i].span;
  const keys = new Float64Array(W * H);
  let n = 0, textured = 0, magnified = 0;
  for (let p = 0; p < px.length; p += 4) {
    const d = px[p];
    if (!(d >= 1) || d >= D.length) continue;
    keys[n++] = base[d] + px[p + 1] * D[d].span + px[p + 2];
    const cls = px[p + 3];
    if (cls >= 2) { textured++; if (cls >= 3) magnified++; }
  }
  const sorted = keys.subarray(0, n).sort(), vis = new Uint32Array(D.length);
  let visible = 0, d = 1;
  for (let i = 0; i < n; i++) {
    if (i > 0 && sorted[i] === sorted[i - 1]) continue;
    while (d + 1 < D.length && sorted[i] >= base[d + 1]) d++;
    vis[d]++; visible++;
  }
  const groups = {};
  let submitted = 0;
  for (let i = 1; i < D.length; i++) {
    const g = groups[label(D[i].obj)] ||= { submitted: 0, visible: 0 };
    g.submitted += D[i].tris; g.visible += vis[i]; submitted += D[i].tris;
  }
  return { visible, submitted, skipped: D.skipped, draws: D.length - 1, pixels: W * H, covered: n, textured, magnified, groups };
}

// ----------------------------------------------------------------------------------------------------- self-test
/**
 * The known scene (see the header): its own renderer and a 512 x 256 orthographic view in pixels.
 * @returns {{ ok: boolean, checks: { what: string, got: number, want: number }[] }}
 */
export function selfTest() {
  const W = 512, H = 256, canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const r = new THREE.WebGLRenderer({ canvas, antialias: false });
  r.setPixelRatio(1); r.setSize(W, H, false);
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(0, W, H, 0, -100, 100);
  cam.position.z = 50; cam.updateMatrixWorld();
  const basic = (o) => new THREE.MeshBasicMaterial({ color: 0x808080, ...o });
  const at = (o, x, y, z = 0) => { o.position.set(x, y, z); scene.add(o); return o; };
  const tex = (n, mip) => {
    const t = new THREE.DataTexture(new Uint8Array(n * n * 4).fill(200), n, n);
    if (mip) { t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; }
    t.needsUpdate = true;
    return t;
  };
  // a 16 x 16 grid of 16 px cells (512 triangles); its right half under an opaque, non-indexed quad (2)
  at(new THREE.Mesh(new THREE.PlaneGeometry(256, 256, 16, 16), basic()), 128, 128);
  at(new THREE.Mesh(new THREE.PlaneGeometry(128, 256).toNonIndexed(), basic()), 192, 128, 1);
  // over the visible half: a quad cut out everywhere (alpha test) and a blended one of alpha 0 (0 each, no occlusion)
  at(new THREE.Mesh(new THREE.PlaneGeometry(32, 32), basic({ opacity: 0.2, alphaTest: 0.5 })), 16, 16, 2);
  at(new THREE.Mesh(new THREE.PlaneGeometry(32, 32), basic({ transparent: true, opacity: 0, depthWrite: false })), 48, 48, 2);
  // instanced: 4 quads, the 4th behind the 1st (6)
  const inst = at(new THREE.InstancedMesh(new THREE.PlaneGeometry(24, 24), basic(), 4), 0, 0);
  [[280, 40, 0], [320, 40, 0], [360, 40, 0], [280, 40, -1]].forEach((p, i) => inst.setMatrixAt(i, new THREE.Matrix4().makeTranslation(...p)));
  // batched (multi-draw): quad, 6-wedge disc, quad, and a half-size disc behind the first quad (2 + 6 + 2)
  const bm = at(new THREE.BatchedMesh(4, 64, 64, basic()), 0, 0), gq = bm.addGeometry(new THREE.PlaneGeometry(24, 24)), gd = bm.addGeometry(new THREE.CircleGeometry(14, 6));
  [[gq, 420, 0], [gd, 460, 0], [gq, 498, 0], [gd, 420, -1, 0.5]].forEach(([g, x, z, s = 1]) => bm.setMatrixAt(bm.addInstance(g), new THREE.Matrix4().makeTranslation(x, 40, z).scale(new THREE.Vector3(s, s, s))));
  // skinned: a quad at x = -300, its bone moved +600 (2; 0 if skinning were lost)
  const sg = new THREE.PlaneGeometry(24, 24).translate(-300, 100, 0), nv = sg.attributes.position.count;
  sg.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(nv * 4), 4));
  sg.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(nv * 4).map((v, i) => (i % 4 ? 0 : 1)), 4));
  const sk = at(new THREE.SkinnedMesh(sg, basic()), 0, 0), bone = new THREE.Bone();
  sk.add(bone); sk.bind(new THREE.Skeleton([bone])); bone.position.x = 600; sk.frustumCulled = false;
  // a custom vertex shader moves its quad on screen (2; 0 if the vertex shader were replaced)
  const sm = new THREE.ShaderMaterial({ vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position + vec3(650.0, 0.0, 0.0), 1.0); }', fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }' });
  const cv = at(new THREE.Mesh(new THREE.PlaneGeometry(24, 24).translate(-300, 150, 0), sm), 0, 0); cv.frustumCulled = false;
  // texture classes: 8 px texture over 64 x 64 px (magnified, 4096 px), 256 px over 32 x 32 px (minified, 1024 px)
  at(new THREE.Mesh(new THREE.PlaneGeometry(64, 64), basic({ map: tex(8, true) })), 416, 112);
  at(new THREE.Mesh(new THREE.PlaneGeometry(32, 32), basic({ map: tex(256, true) })), 480, 208);
  scene.updateMatrixWorld();
  try {
    const rt = new THREE.WebGLRenderTarget(W, H);
    const f = frameDraws(r, () => { r.setRenderTarget(rt); r.render(scene, cam); r.setRenderTarget(null); }, (s, c) => s === scene && c === cam);
    rt.dispose();
    const v = idPass(r, scene, cam, f.objects, f.size);
    const checks = [
      { what: 'visible triangles', got: v.visible, want: 256 + 2 + 6 + 10 + 2 + 2 + 2 + 2 },
      { what: 'submitted triangles, main pass', got: f.main.tris, want: 512 + 2 + 2 + 2 + 8 + 16 + 2 + 2 + 2 + 2 },
      { what: 'submitted triangles, ID pass', got: v.submitted, want: f.main.tris },
      { what: 'magnified pixels', got: v.magnified, want: 64 * 64 },
      { what: 'textured pixels', got: v.textured, want: 64 * 64 + 32 * 32 },
    ];
    return { ok: checks.every((c) => c.got === c.want), checks };
  } finally {
    r.dispose(); r.forceContextLoss();
  }
}
