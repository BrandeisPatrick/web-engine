// A reference picture with traced light, beside the game's own frame (lab/baked-light, docs/PILOT.md "Light"): how much
// of what a view lacks is LIGHT, and how much is models and textures. For each view of a city page it takes
//   A   the game's frame as it ships (settled, auto exposure adapted, then held: TAA converged over 40 still frames);
//   B   the same frame with only the diffuse light replaced: albedo / pi x traced irradiance (sun with traced
//       visibility, the sky with true occlusion, five bounces), same albedo, specular, exposure, tone mapping and
//       post. The screen-space AO pass is off in B (the traced light carries its own occlusion);
//   B2  B with the eye adaptation left free.
// How: (1) the lit materials get a chained onBeforeCompile (nothing in src/ changes; a uniform switches the mode) that
// writes, into a 6-target float buffer, the view position, the shading and the face normal, the albedo the shader used
// (material.diffuseColor) and the direct and indirect diffuse light it computed; (2) the scene's triangles as the
// vertex shaders really place them, by transform feedback of gl_Position at every draw (instancing, quantised and
// shader-made geometry included; BatchedMesh by its own matrices), within --near m and the large far ones;
// (3) tools/checks/light-ref-trace.cpp (built on demand with clang++) traces the irradiance at the pixels' own world
// positions; (4) the same materials read it back by gl_FragCoord in the game's own G-buffer pass, so everything after
// the light is the page's own pipeline. Also printed: the units check (an open flat plane high above the city, the
// game's sun + sky against the traced ones) and the table of the game's indirect light over the traced one by kind of
// surface. Materials the patch cannot reach keep the game's light in B and are listed.
//   node tools/checks/light-ref.mjs <out-folder> [--page=atlanta-drive] [--query="&pilot&t=noon"] [--views=shops,walk]
//     [--tag=noon] [--spp=64] [--near=260] [--leaf=0.5] [--through=0.7] [--size=1280x800] [--nofilter]
// Run it in the picture lane with a longer limit: GPU_LIMIT=1500 tools/team/gpu-share.sh node tools/checks/light-ref.mjs ...
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { openPage, parseArgs, repoRoot } from './lib.mjs';

/** The views (bake frame): a car pose for the chase camera, or a camera on foot (heights above the ground). */
export const VIEWS = {
  shops: { car: [265.6, 205, 178] },
  cross: { car: [345, 100.5, 270] },
  walk: { cam: [276.5, 1.7, 215], look: [275.5, 1.2, 300], fov: 62 },
  'tower-foot': { cam: [262, 1.7, 150], look: [292, 9, 184], fov: 62 },
};

// ------------------------------------------------------------------------------------------------ in the page
/* eslint-disable no-undef */
async function install(port) {
  const THREE = await import(performance.getEntriesByType('resource').map((x) => x.name).find((u) => /\/deps\/three\.js/.test(u)));
  const h = window.__sample, game = h.game, E = h.engine, R = E.renderer, gl = R.getContext(), scene = E.scene, cam = E.camera, world = game.world, postfx = game.postfx;
  const put = async (name, buf) => { const r = await fetch(`http://127.0.0.1:${port}/put?name=${name}`, { method: 'POST', body: buf }); if (!r.ok) throw new Error(`put ${name}`); };
  const U = { mode: { value: 0 }, tex: { value: null }, sunDir: { value: new THREE.Vector3() }, sunE: { value: new THREE.Vector3() } };
  const DECL = `
uniform int engineRefMode; uniform highp sampler2D engineRefTex; uniform vec3 engineRefSunDir; uniform vec3 engineRefSunE;
layout(location = 3) out highp vec4 engineRefO3; layout(location = 4) out highp vec4 engineRefO4; layout(location = 5) out highp vec4 engineRefO5;
vec3 engineRefDir = vec3( 0.0 ), engineRefInd = vec3( 0.0 ), engineRefAlb = vec3( 0.0 ), engineRefN = vec3( 0.0 ), engineRefSpec = vec3( 0.0 );
`;
  const MID = `
engineRefDir = reflectedLight.directDiffuse; engineRefInd = reflectedLight.indirectDiffuse; engineRefAlb = material.diffuseColor; engineRefN = normal; engineRefSpec = material.specularColor;
if ( engineRefMode == 2 ) {
	ivec2 rs = textureSize( engineRefTex, 0 ); int rw = rs.x / 2; ivec2 pc = ivec2( gl_FragCoord.xy ), bp = pc;
	float zf = vViewPosition.z, best = 1e9;
	for ( int dy = - 1; dy <= 1; dy ++ ) for ( int dx = - 1; dx <= 1; dx ++ ) {
		ivec2 q = clamp( pc + ivec2( dx, dy ), ivec2( 0 ), ivec2( rw - 1, rs.y - 1 ) );
		vec4 zz = texelFetch( engineRefTex, q + ivec2( rw, 0 ), 0 );
		float e = abs( zz.r - zf ) + ( dx == 0 && dy == 0 ? 0.0 : 0.003 * zf );
		if ( zz.g > 0.5 && e < best ) { best = e; bp = q; }
	}
	if ( best < 0.03 * zf + 0.03 ) {
		vec4 t = texelFetch( engineRefTex, bp, 0 );
		reflectedLight.indirectDiffuse = material.diffuseColor * RECIPROCAL_PI * t.rgb;
		reflectedLight.directDiffuse = material.diffuseColor * RECIPROCAL_PI * engineRefSunE * clamp( dot( normal, engineRefSunDir ), 0.0, 1.0 ) * t.a;
	}
}
`;
  const TAIL = `
if ( engineRefMode == 1 ) {
	gl_FragColor = vec4( vViewPosition, 1.0 );
	engineGbNormal = vec4( engineRefN, 1.0 );
	engineGbVelocity = vec4( normalize( cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ) ), 1.0 );
	engineRefO3 = vec4( engineRefAlb, engineRefSpec.r ); engineRefO4 = vec4( engineRefDir, engineRefSpec.g ); engineRefO5 = vec4( engineRefInd, engineRefSpec.b );
}
`;
  const A0 = '#include <clipping_planes_pars_fragment>', A1 = 'vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;', A2 = '#include <dithering_fragment>';
  const chained = new Map(), bypass = new Map(), unlit = new Map(), blended = new Map();
  const label = (o) => { const p = []; for (let q = o; q; q = q.parent) if (q.name) p.unshift(q.name); return p.join('/').replace(/\d+([,_x-]\d+)+/g, '#').slice(0, 70) || o.type; };
  const chain = (m, o) => {
    if (chained.has(m)) return;
    if (!m.defines || m.defines.ENGINE_GBUFFER === undefined) { chained.set(m, false); if (o.visible) blended.set(`${label(o)} (${m.type}${m.name ? ' ' + m.name : ''})`, 1); return; } // not a G-buffer writer: blended over, keeps its light
    const prev = m.onBeforeCompile, ownKey = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey'), prevKey = m.customProgramCacheKey, name = `${label(o)} (${m.type}${m.name ? ' ' + m.name : ''})`;
    if (!m.isMeshStandardMaterial) { chained.set(m, false); unlit.set(name, 1); return; }
    m.onBeforeCompile = function (shader, renderer) {
      prev.call(this, shader, renderer);
      const fs = shader.fragmentShader;
      if (!fs.includes(A0) || !fs.includes(A1) || !fs.includes(A2)) { bypass.set(name, [fs.includes(A0), fs.includes(A1), fs.includes(A2)].join()); chained.set(m, false); return; }
      shader.fragmentShader = fs.replace(A0, A0 + DECL).replace(A1, MID + A1).replace(A2, A2 + TAIL);
      Object.assign(shader.uniforms, { engineRefMode: U.mode, engineRefTex: U.tex, engineRefSunDir: U.sunDir, engineRefSunE: U.sunE });
    };
    m.customProgramCacheKey = ownKey ? function () { return `${prevKey.call(this)}|lightref`; } : function () { return `${prev.toString()}|lightref`; };
    m.needsUpdate = true;
    chained.set(m, true);
  };
  const chainAll = () => scene.traverse((o) => { if (o.isMesh || o.isPoints || o.isLine || o.isSprite) for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m) chain(m, o); });
  // every program linked from now on can feed gl_Position back (the chained materials compile anew)
  const tfProgs = new WeakSet(), link = gl.linkProgram.bind(gl);
  gl.linkProgram = (p) => { gl.transformFeedbackVaryings(p, ['gl_Position'], gl.INTERLEAVED_ATTRIBS); tfProgs.add(p); link(p); };

  // ---- the probe: one render into six float targets
  const withHidden = (fn) => { // only the patched materials draw
    const off = []; scene.traverse((o) => { if (o.isMesh || o.isPoints || o.isLine || o.isSprite) for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m && m.visible && chained.get(m) !== true) { m.visible = false; off.push(m); } });
    try { return fn(); } finally { for (const m of off) m.visible = true; }
  };
  const probe = (camera, w, hgt) => {
    const rt = new THREE.WebGLRenderTarget(w, hgt, { count: 6, type: THREE.FloatType, format: THREE.RGBAFormat, depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const ca = R.getClearAlpha(), prevT = R.getRenderTarget(), out = [];
    U.mode.value = 1;
    withHidden(() => { R.setRenderTarget(rt); R.setClearAlpha(0); R.clear(); R.render(scene, camera); });
    for (let i = 0; i < 6; i++) { const b = new Float32Array(w * hgt * 4); R.readRenderTargetPixels(rt, 0, 0, w, hgt, b, undefined, i); out.push(b); }
    U.mode.value = 0; R.setClearAlpha(ca); R.setRenderTarget(prevT); rt.dispose();
    return out;
  };

  // ---- the triangles, as drawn
  const cap = { on: false, target: null, cur: null, chunks: [], mats: [], n: 0, total: 0, seenPrev: new Set(), seenNow: new Set(), ibuf: new Map(), tfb: gl.createBuffer(), tfSize: 0, matIds: new Map(), names: [], notes: new Map(), near: 260, far: 1500, drawn: 0, skippedBig: 0 };
  const note = (k) => cap.notes.set(k, (cap.notes.get(k) || 0) + 1);
  const rbd = R.renderBufferDirect;
  R.renderBufferDirect = function (camera, sc, geometry, material, object, group) { cap.cur = { object, material, group }; return rbd.call(this, camera, sc, geometry, material, object, group); };
  const CH = 1 << 20;
  const pushTri = (ax, ay, az, bx, by, bz, cx, cy, cz, mat) => {
    const e = cam.position, mx = (ax + bx + cx) / 3 - e.x, my = (ay + by + cy) / 3 - e.y, mz = (az + bz + cz) / 3 - e.z, d2 = mx * mx + my * my + mz * mz;
    cap.total++;
    if (d2 > cap.near * cap.near) {
      if (d2 > cap.far * cap.far) return;
      const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az, nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (nx * nx + ny * ny + nz * nz < 1600) return; // far: only triangles over 20 m2
    }
    if (!(d2 >= 0)) return;
    let c = cap.chunks[cap.chunks.length - 1];
    if (!c || c.n === CH) { c = { f: new Float32Array(CH * 9), m: new Uint16Array(CH), n: 0 }; cap.chunks.push(c); }
    const f = c.f, i = c.n * 9; f[i] = ax; f[i + 1] = ay; f[i + 2] = az; f[i + 3] = bx; f[i + 4] = by; f[i + 5] = bz; f[i + 6] = cx; f[i + 7] = cy; f[i + 8] = cz;
    c.m[c.n++] = mat; cap.n++;
  };
  const matOf = (o, m) => {
    let id = cap.matIds.get(m);
    if (id === undefined) { id = cap.names.length; cap.matIds.set(m, id); const veg = m.alphaTest > 0 && /veg|tree|trees/.test(label(o)); cap.names.push({ name: label(o), leaf: veg }); }
    return id;
  };
  const want = (o, m) => {
    if (chained.get(m) !== true && !(m.defines && m.defines.ENGINE_GBUFFER !== undefined)) return false;
    if (m.alphaTest > 0 && !/veg|tree|trees/.test(label(o))) { note('skipped cut-out overlay: ' + label(o)); return false; } // decals, sign faces: thin cards on a surface
    return true;
  };
  const indexData = (type) => {
    const eb = gl.getParameter(gl.ELEMENT_ARRAY_BUFFER_BINDING);
    let all = cap.ibuf.get(eb);
    if (!all) { all = new Uint8Array(gl.getBufferParameter(gl.ELEMENT_ARRAY_BUFFER, gl.BUFFER_SIZE)); gl.getBufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, all); cap.ibuf.set(eb, all); }
    return { all, T: type === gl.UNSIGNED_INT ? Uint32Array : type === gl.UNSIGNED_SHORT ? Uint16Array : Uint8Array };
  };
  const dai = gl.drawArraysInstanced.bind(gl);
  const grab = (mode, count, type, offset, inst, indexed) => {
    const c = cap.cur;
    if (!c || mode !== gl.TRIANGLES || count < 3 || inst < 1) return;
    const o = c.object, m = c.material;
    if (!want(o, m) || cap.seenPrev.has(o.uuid)) return;
    cap.seenNow.add(o.uuid);
    if (!tfProgs.has(gl.getParameter(gl.CURRENT_PROGRAM))) { note('no feedback program: ' + label(o)); return; }
    let v0 = offset, nV = count, idx = null;
    if (indexed) {
      const { all, T } = indexData(type);
      idx = new T(all.buffer, offset, count);
      let lo = Infinity, hi = -1;
      for (let i = 0; i < count; i++) { const v = idx[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
      v0 = lo; nV = hi - lo + 1;
    }
    if (nV * inst > 3e7) { cap.skippedBig++; note('too large: ' + label(o)); return; }
    const need = nV * inst * 16;
    gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, cap.tfb);
    if (need > cap.tfSize) { cap.tfSize = Math.max(need, cap.tfSize * 2, 1 << 22); gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER, cap.tfSize, gl.DYNAMIC_READ); }
    gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, null);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, cap.tfb);
    gl.enable(gl.RASTERIZER_DISCARD); gl.beginTransformFeedback(gl.POINTS);
    dai(gl.POINTS, v0, nV, inst);
    gl.endTransformFeedback(); gl.disable(gl.RASTERIZER_DISCARD);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
    const out = new Float32Array(nV * inst * 4);
    gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, cap.tfb); gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER, 0, out); gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, null);
    // clip -> view -> world (a perspective projection: w = -z)
    const P = cap.proj, M = cap.world, p00 = P[0], p11 = P[5], p02 = P[8], p12 = P[9], W = new Float32Array(nV * inst * 3);
    for (let i = 0, j = 0; i < out.length; i += 4, j += 3) {
      const vz = -out[i + 3], vx = (out[i] - p02 * vz) / p00, vy = (out[i + 1] - p12 * vz) / p11;
      W[j] = M[0] * vx + M[4] * vy + M[8] * vz + M[12]; W[j + 1] = M[1] * vx + M[5] * vy + M[9] * vz + M[13]; W[j + 2] = M[2] * vx + M[6] * vy + M[10] * vz + M[14];
    }
    const mat = matOf(o, m), tn = (count / 3) | 0;
    for (let k = 0; k < inst; k++) {
      const base = k * nV - v0;
      for (let t = 0; t < tn; t++) {
        const a = ((idx ? idx[3 * t] : v0 + 3 * t) + base) * 3, b = ((idx ? idx[3 * t + 1] : v0 + 3 * t + 1) + base) * 3, cc = ((idx ? idx[3 * t + 2] : v0 + 3 * t + 2) + base) * 3;
        pushTri(W[a], W[a + 1], W[a + 2], W[b], W[b + 1], W[b + 2], W[cc], W[cc + 1], W[cc + 2], mat);
      }
    }
    cap.drawn++;
  };
  const grabBatch = (type) => {
    const c = cap.cur, o = c && c.object;
    if (!o || !o.isBatchedMesh || !want(o, c.material) || cap.seenPrev.has(o.uuid) || cap.seenNow.has(o.uuid)) return;
    cap.seenNow.add(o.uuid);
    const prog = gl.getParameter(gl.CURRENT_PROGRAM), loc = gl.getAttribLocation(prog, 'position');
    if (loc < 0 || gl.getVertexAttrib(loc, gl.VERTEX_ATTRIB_ARRAY_TYPE) !== gl.FLOAT) { note('batch without float positions: ' + label(o)); return; }
    const vb = gl.getVertexAttrib(loc, gl.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING), stride = (gl.getVertexAttrib(loc, gl.VERTEX_ATTRIB_ARRAY_STRIDE) || 12) / 4, off = gl.getVertexAttribOffset(loc, gl.VERTEX_ATTRIB_ARRAY_POINTER) / 4;
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    const raw = new Uint8Array(gl.getBufferParameter(gl.ARRAY_BUFFER, gl.BUFFER_SIZE)); gl.getBufferSubData(gl.ARRAY_BUFFER, 0, raw); gl.bindBuffer(gl.ARRAY_BUFFER, null);
    const f = new Float32Array(raw.buffer, 0, raw.byteLength >> 2), ix = o.geometry.index ? indexData(type) : null, I = ix ? new ix.T(ix.all.buffer) : null;
    const mm = new THREE.Matrix4(), mat = matOf(o, c.material), e = cam.position, s = new THREE.Sphere();
    for (let i = 0; i < o._instanceInfo.length; i++) {
      const info = o._instanceInfo[i];
      if (!info || !info.visible || !info.active) continue;
      const g = o._geometryInfo[info.geometryIndex];
      o.getMatrixAt(i, mm); mm.premultiply(o.matrixWorld);
      if (g.boundingSphere) { s.copy(g.boundingSphere).applyMatrix4(mm); if (s.center.distanceTo(e) - s.radius > cap.far) continue; }
      const q = mm.elements, cnt = Math.min(g.count, o._cap ? o._cap[i] : Infinity), tn = (cnt / 3) | 0;
      const V = (vi, k) => { const p = vi * stride + off, x = f[p], y = f[p + 1], z = f[p + 2]; return q[k] * x + q[4 + k] * y + q[8 + k] * z + q[12 + k]; };
      for (let t = 0; t < tn; t++) {
        const a = I ? I[g.start + 3 * t] : g.start + 3 * t, b = I ? I[g.start + 3 * t + 1] : g.start + 3 * t + 1, cc = I ? I[g.start + 3 * t + 2] : g.start + 3 * t + 2;
        pushTri(V(a, 0), V(a, 1), V(a, 2), V(b, 0), V(b, 1), V(b, 2), V(cc, 0), V(cc, 1), V(cc, 2), mat);
      }
    }
    cap.drawn++;
  };
  const hook = (obj, name, fn) => { const o = obj[name].bind(obj); obj[name] = function (...a) { if (cap.on && R.getRenderTarget() === cap.target) return fn(...a); return o(...a); }; };
  hook(gl, 'drawElements', (mode, count, type, offset) => grab(mode, count, type, offset, 1, true));
  hook(gl, 'drawArrays', (mode, first, count) => grab(mode, count, 0, first, 1, false));
  hook(gl, 'drawElementsInstanced', (mode, count, type, offset, n) => grab(mode, count, type, offset, n, true));
  hook(gl, 'drawArraysInstanced', (mode, first, count, n) => grab(mode, count, 0, first, n, false));
  const md = R.extensions.get('WEBGL_multi_draw');
  if (md) { hook(md, 'multiDrawElementsWEBGL', (mode, counts, co, type) => grabBatch(type)); hook(md, 'multiDrawArraysWEBGL', () => grabBatch(0)); }
  const capturePass = () => { // one render with the camera as it stands; nothing is rasterised
    cam.updateMatrixWorld(true);
    cap.proj = cam.projectionMatrix.elements.slice(); cap.world = cam.matrixWorld.elements.slice(); cap.ibuf = new Map(); cap.seenNow = new Set();
    const rt = cap.target = new THREE.WebGLRenderTarget(8, 8), au = R.shadowMap.autoUpdate, prevT = R.getRenderTarget();
    R.shadowMap.autoUpdate = false; cap.on = true;
    try { withHidden(() => { R.setRenderTarget(rt); R.render(scene, cam); }); } finally { cap.on = false; R.shadowMap.autoUpdate = au; R.setRenderTarget(prevT); rt.dispose(); cap.target = null; }
    for (const u of cap.seenNow) cap.seenPrev.add(u);
  };
  const worldStep = () => { for (let i = 0; i < 4; i++) world.update(0, cam.position); };

  // ---- the sky the game lights with: the environment scene as a lat-long radiance map (row 0 = zenith)
  const sky = (SW, SH) => {
    const N = 128, rt = new THREE.WebGLRenderTarget(N, N, { type: THREE.FloatType, format: THREE.RGBAFormat }), c = new THREE.PerspectiveCamera(90, 1, 0.1, 2000);
    const dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], ups = [[0, 1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1], [0, 1, 0], [0, 1, 0]];
    const tm = R.toneMapping, prevT = R.getRenderTarget(), faces = [];
    R.toneMapping = THREE.NoToneMapping;
    for (let i = 0; i < 6; i++) {
      c.up.set(...ups[i]); c.lookAt(...dirs[i]); c.updateMatrixWorld(true);
      R.setRenderTarget(rt); R.clear(); R.render(game.atmo.envScene, c);
      const b = new Float32Array(N * N * 4); R.readRenderTargetPixels(rt, 0, 0, N, N, b);
      faces.push({ vp: new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse).elements.slice(), b });
    }
    R.toneMapping = tm; R.setRenderTarget(prevT); rt.dispose();
    const out = new Float32Array(SW * SH * 3);
    for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) {
      const th = (y + 0.5) / SH * Math.PI, ph = ((x + 0.5) / SW - 0.5) * 2 * Math.PI, d = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
      for (const F of faces) {
        const m = F.vp, w = m[3] * d[0] + m[7] * d[1] + m[11] * d[2], cx = m[0] * d[0] + m[4] * d[1] + m[8] * d[2], cy = m[1] * d[0] + m[5] * d[1] + m[9] * d[2];
        if (w <= 0 || Math.abs(cx) > w || Math.abs(cy) > w) continue;
        const px = Math.min(N - 1, Math.floor((cx / w * 0.5 + 0.5) * N)), py = Math.min(N - 1, Math.floor((cy / w * 0.5 + 0.5) * N)), i = (py * N + px) * 4, o = (y * SW + x) * 3;
        out[o] = F.b[i]; out[o + 1] = F.b[i + 1]; out[o + 2] = F.b[i + 2];
        break;
      }
    }
    return out;
  };
  const lights = () => {
    const A = game.atmo, sun = A.sun, d = sun.position.clone().sub(sun.target.position).normalize();
    return { sunDir: d.toArray(), sunE: sun.color.clone().multiplyScalar(sun.intensity).toArray(), envIntensity: scene.environmentIntensity ?? 1, hemiSky: A.hemi.color.clone().multiplyScalar(A.hemi.intensity).toArray(), hemiGround: A.hemi.groundColor.clone().multiplyScalar(A.hemi.intensity).toArray(), hours: A.hours, sunEl: A.sunEl * 180 / Math.PI };
  };
  const frames = (n, dt = 0) => { for (let i = 0; i < n; i++) E.renderFn(scene, cam, dt); };
  const shown = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));

  window.__LR = {
    /** Place the view and let the game run (the caller waits, then calls hold). */
    place(v) {
      delete cam.lookAt; h.resume();
      const o = world.offset;
      if (v.car) { game.placeCar(v.car[0] - o.x, v.car[1] - o.z, -v.car[2] * Math.PI / 180); game.rig.snap(); return; }
      const s = game.start; game.placeCar(s.x, s.z, s.h); game.rig.snap();
      const gy = (x, z) => Math.max(0, world.getGroundHeight(x - o.x, z - o.z) || 0);
      const at = [v.cam[0] - o.x, gy(v.cam[0], v.cam[2]) + v.cam[1], v.cam[2] - o.z], to = [v.look[0] - o.x, gy(v.look[0], v.look[2]) + v.look[1], v.look[2] - o.z];
      cam.lookAt = function () { cam.position.set(...at); cam.fov = v.fov; cam.updateProjectionMatrix(); Object.getPrototypeOf(cam).lookAt.call(cam, ...to); };
    },
    /** Stop the loop on the settled frame; the patched programs compile here. */
    async hold() {
      h.freeze(); cam.updateMatrixWorld(true);
      for (const c of document.querySelectorAll('canvas')) if (c !== R.domElement) c.style.visibility = 'hidden';
      chainAll(); frames(3); chainAll(); frames(2);
      return { size: [postfx.internalWidth, postfx.internalHeight, R.domElement.width, R.domElement.height], chained: [...chained.values()].filter((x) => x === true).length, bypass: [...bypass], unlit: [...unlit.keys()], blended: [...blended.keys()] };
    },
    /** The probe of the held view, the triangles, the albedo samples and the camera: sent to the tool's server. */
    async gather(o) {
      o.bounce = (d, f0) => Math.min(0.95, d + f0 + (1 - f0) * 0.05); // what a surface sends on: its diffuse colour plus what it mirrors, as diffuse
      const w = postfx.internalWidth, hgt = postfx.internalHeight, t0 = performance.now();
      const P = probe(cam, w, hgt);
      for (let i = 0; i < 6; i++) await put(`probe${i}.bin`, P[i]);
      const camInfo = { world: cam.matrixWorld.elements.slice(), proj: cam.projectionMatrix.elements.slice(), pos: cam.position.toArray(), fov: cam.fov, w, h: hgt, off: [world.offset.x, world.offset.z] };
      // the triangles: the view as it is (its own levels of detail), then four wide looks around for what the view's culling hides
      Object.assign(cap, { chunks: [], n: 0, total: 0, seenPrev: new Set(), matIds: new Map(), names: [], notes: new Map(), near: o.near, drawn: 0, skippedBig: 0 });
      const occ = world.occlusion, occOn = occ && occ.enabled; if (occ) occ.enabled = false;
      const keep = { q: cam.quaternion.clone(), fov: cam.fov, look: cam.lookAt, aspect: cam.aspect };
      capturePass();
      const first = cap.n, extra = [];
      delete cam.lookAt;
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(keep.q); fwd.y = 0; fwd.normalize();
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2, d = new THREE.Vector3(fwd.x * Math.cos(a) - fwd.z * Math.sin(a), 0, fwd.x * Math.sin(a) + fwd.z * Math.cos(a));
        cam.fov = 120; cam.updateProjectionMatrix(); Object.getPrototypeOf(cam).lookAt.call(cam, cam.position.x + d.x, cam.position.y + 0.25, cam.position.z + d.z); cam.updateMatrixWorld(true);
        worldStep(); capturePass();
        const Q = probe(cam, 480, 300), M = cam.matrixWorld.elements.slice(); // albedo samples of what is around
        extra.push({ M, pos: Q[0], nrm: Q[1], alb: Q[3], sg: Q[4], sb: Q[5] });
      }
      cam.quaternion.copy(keep.q); cam.fov = keep.fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
      if (keep.look !== Object.getPrototypeOf(cam).lookAt) cam.lookAt = keep.look;
      worldStep(); if (occ) occ.enabled = occOn;
      const tris = new Float32Array(cap.n * 9), tm = new Uint16Array(cap.n);
      let at = 0; for (const c of cap.chunks) { tris.set(c.f.subarray(0, c.n * 9), at * 9); tm.set(c.m.subarray(0, c.n), at); at += c.n; }
      cap.chunks = [];
      await put('tris.bin', tris); await put('trimat.bin', tm);
      // albedo samples from the wide looks: world position, normal, albedo
      const S = [];
      for (const X of extra) { const M = X.M; for (let i = 0; i < X.pos.length; i += 4) { if (X.pos[i + 3] < 0.5) continue; const x = -X.pos[i], y = -X.pos[i + 1], z = -X.pos[i + 2], nx = X.nrm[i], ny = X.nrm[i + 1], nz = X.nrm[i + 2];
        S.push(M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14], M[0] * nx + M[4] * ny + M[8] * nz, M[1] * nx + M[5] * ny + M[9] * nz, M[2] * nx + M[6] * ny + M[10] * nz, o.bounce(X.alb[i], X.alb[i + 3]), o.bounce(X.alb[i + 1], X.sg[i + 3]), o.bounce(X.alb[i + 2], X.sb[i + 3])); } }
      await put('albedo-wide.bin', new Float32Array(S));
      return { cam: camInfo, tris: cap.n, seen: cap.total, firstPass: first, draws: cap.drawn, mats: cap.names, notes: [...cap.notes], ms: Math.round(performance.now() - t0) };
    },
    /** The sun, the sky map and the open-plane check: the game's own light on a flat plane with nothing above it. */
    async light(SW, SH) {
      const L = lights();
      await put('skyraw.bin', sky(SW, SH));
      const g = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x808080, roughness: 1, metalness: 0 }));
      g.position.set(cam.position.x, cam.position.y + 700, cam.position.z); g.receiveShadow = false; g.frustumCulled = false; scene.add(g); g.updateMatrixWorld(true);
      if (postfx.syncGBuffer) postfx.syncGBuffer();
      if (g.material.defines === undefined || g.material.defines.ENGINE_GBUFFER === undefined) g.material.defines = { ...(g.material.defines || {}), ENGINE_GBUFFER: 1 };
      chainAll();
      const c2 = new THREE.PerspectiveCamera(30, 1, 0.5, 100); c2.position.copy(g.position); c2.position.y += 12; c2.up.set(0, 0, -1); c2.lookAt(g.position); c2.updateMatrixWorld(true);
      probe(c2, 32, 32); const P = probe(c2, 32, 32), i = (16 * 32 + 16) * 4, alb = [P[3][i], P[3][i + 1], P[3][i + 2]];
      scene.remove(g); g.geometry.dispose(); g.material.dispose(); chained.delete(g.material);
      L.open = { wrote: P[0][i + 3], albedo: alb, direct: [0, 1, 2].map((k) => P[4][i + k] * Math.PI / alb[k]), indirect: [0, 1, 2].map((k) => P[5][i + k] * Math.PI / alb[k]), normal: [P[1][i], P[1][i + 1], P[1][i + 2]] };
      return L;
    },
    /** A: the game's frame, held. */
    async shotA() { U.mode.value = 0; postfx.history && postfx.history.reset(); frames(48); await shown(); this._LA = this.metered(); return this._LA; },
    /** The eye adaptation's metered log2 luminance of the last frame's scene, and the exposure factor the game takes from it. */
    metered() {
      const b = new Uint16Array(4), ep = postfx.exposurePass, t = R.getRenderTarget(); R.readRenderTargetPixels(ep.rtA, 0, 0, 1, 1, b); R.setRenderTarget(t);
      const L = THREE.DataUtils.fromHalfFloat(b[0]), u = postfx.uniforms.uAE.value;
      return { L, ae: u.y > 0 ? Math.min(u.w, Math.max(u.z, Math.pow(u.x / Math.pow(2, L), u.y))) : 1 };
    },
    /** B3: B with one exposure factor, so that the frame's metered average shows as bright as A's did. */
    async shotB3() {
      const a = this._LA, b = this.metered(), m = Math.pow(2, a.L) * a.ae / (Math.pow(2, b.L) * b.ae);
      this._es = postfx.exposureScale; postfx.exposureScale *= m; postfx.history && postfx.history.reset(); frames(48); await shown();
      return { A: a, B: b, factor: m, stops: Math.log2(m) };
    },
    /** A float RGBA picture (0..1) from the tool's server as a PNG, sent back. */
    async png(name, w, hgt, outName) {
      const f = new Float32Array(await (await fetch(`http://127.0.0.1:${port}/get?name=${name}`)).arrayBuffer()), c = new OffscreenCanvas(w, hgt), g = c.getContext('2d'), im = g.createImageData(w, hgt);
      for (let i = 0; i < f.length; i++) im.data[i] = Math.max(0, Math.min(255, f[i] * 255));
      g.putImageData(im, 0, 0); await put(outName, await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer()); return true;
    },
    /** B: the traced light in the game's frame (name: the texture on the tool's server, 2W x H RGBA float). */
    async shotB(name, sunDir, sunE) {
      const w = postfx.internalWidth, hgt = postfx.internalHeight, buf = new Float32Array(await (await fetch(`http://127.0.0.1:${port}/get?name=${name}`)).arrayBuffer());
      if (U.tex.value) U.tex.value.dispose();
      const t = new THREE.DataTexture(buf, 2 * w, hgt, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
      U.tex.value = t; U.sunDir.value.set(...sunDir).transformDirection(cam.matrixWorldInverse); U.sunE.value.set(...sunE);
      this._ao = postfx.aoPass.enabled; postfx.aoPass.enabled = false;
      U.mode.value = 2; postfx.history && postfx.history.reset(); frames(48); await shown(); return true;
    },
    /** B2: as B, the eye adaptation left to settle on the new picture. */
    async shotB2() { frames(150, 1 / 30); frames(24); await shown(); return true; },
    release() { U.mode.value = 0; if (this._ao !== undefined) postfx.aoPass.enabled = this._ao; if (this._es !== undefined) { postfx.exposureScale = this._es; this._es = undefined; } },
    /** Where two pictures of one size differ most: the [x, y, w, h] window (fractions) with the largest mean change. */
    async crop(a, b, f) {
      const load = async (n) => createImageBitmap(await (await fetch(`http://127.0.0.1:${port}/get?name=${n}`)).blob());
      const [ia, ib] = await Promise.all([load(a), load(b)]), W = ia.width, H = ia.height, c = new OffscreenCanvas(W, H), g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(ia, 0, 0); const da = g.getImageData(0, 0, W, H).data; g.drawImage(ib, 0, 0); const db = g.getImageData(0, 0, W, H).data;
      const B = 16, bw = Math.floor(W / B), bh = Math.floor(H / B), S = new Float64Array((bw + 1) * (bh + 1));
      for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { let s = 0; for (let yy = 0; yy < B; yy++) for (let xx = 0; xx < B; xx++) { const i = ((y * B + yy) * W + x * B + xx) * 4; s += Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]); } S[(y + 1) * (bw + 1) + x + 1] = s + S[y * (bw + 1) + x + 1] + S[(y + 1) * (bw + 1) + x] - S[y * (bw + 1) + x]; }
      const cw = Math.round(bw * f), chh = Math.round(bh * f); let best = -1, bx = 0, by = 0, tot = S[bh * (bw + 1) + bw] / (bw * bh * B * B * 3);
      for (let y = 0; y + chh <= bh; y++) for (let x = 0; x + cw <= bw; x++) { const s = S[(y + chh) * (bw + 1) + x + cw] - S[y * (bw + 1) + x + cw] - S[(y + chh) * (bw + 1) + x] + S[y * (bw + 1) + x]; if (s > best) { best = s; bx = x; by = y; } }
      return { crop: [bx / bw, by / bh, cw / bw, chh / bh], mean: tot, cropMean: best / (cw * chh * B * B * 3) };
    },
  };
  return true;
}
/* eslint-enable no-undef */

// ------------------------------------------------------------------------------------------------ in Node
const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const bounce = (d, f0) => Math.min(0.95, d + f0 + (1 - f0) * 0.05); // what a surface sends on: its diffuse colour plus what it mirrors, as diffuse
const f32 = (file) => { const b = fs.readFileSync(file); return new Float32Array(b.buffer, b.byteOffset, b.byteLength >> 2); };
const pct = (a, p) => (a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))] : NaN);

/** The lat-long sky the tracer uses: the environment x its intensity, the sun's disc taken out (its energy goes to the sun), plus the hemisphere light's sky half. */
function buildSky(raw, SW, SH, L) {
  const sky = new Float32Array(raw.length), s = L.sunDir, ring = [0, 0, 0, 0], disc = [0, 0, 0], cosIn = Math.cos(3 * Math.PI / 180), cosOut = Math.cos(6 * Math.PI / 180);
  const dir = (x, y) => { const th = (y + 0.5) / SH * Math.PI, ph = ((x + 0.5) / SW - 0.5) * 2 * Math.PI; return [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph), Math.sin(th) * (Math.PI / SH) * (2 * Math.PI / SW)]; };
  for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) { const d = dir(x, y), c = d[0] * s[0] + d[1] * s[1] + d[2] * s[2], i = (y * SW + x) * 3; if (c < cosIn && c > cosOut && d[1] > 0) { ring[0] += raw[i]; ring[1] += raw[i + 1]; ring[2] += raw[i + 2]; ring[3]++; } }
  const rm = ring[3] ? [ring[0] / ring[3], ring[1] / ring[3], ring[2] / ring[3]] : [0, 0, 0];
  let up = [0, 0, 0], brightest = [0, 0, 0, -1];
  for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) {
    const d = dir(x, y), c = d[0] * s[0] + d[1] * s[1] + d[2] * s[2], i = (y * SW + x) * 3;
    const l = lum(raw[i], raw[i + 1], raw[i + 2]); if (l > brightest[3]) brightest = [d[0], d[1], d[2], l];
    for (let k = 0; k < 3; k++) {
      let v = raw[i + k];
      if (c >= cosIn && ring[3]) { if (d[1] > 0) disc[k] += Math.max(0, v - rm[k]) * d[3]; v = Math.min(v, rm[k]); }
      v = v * L.envIntensity + (d[1] > 0 ? L.hemiSky[k] / Math.PI : 0);
      sky[i + k] = v;
      if (d[1] > 0) up[k] += v * d[1] * d[3];
    }
  }
  const sunE = L.sunE.map((v, k) => v + disc[k] * L.envIntensity);
  return { sky, sunE, discE: disc.map((v) => v * L.envIntensity), openSky: up, brightest };
}

const a = parseArgs(), out = a._[0];
if (!out) { console.log('usage: node tools/checks/light-ref.mjs <out-folder> [--page=atlanta-drive] [--query="&pilot&t=noon"] [--views=shops,walk] [--tag=noon] [--spp=64] [--near=260] [--leaf=0.5] [--size=1280x800] [--nofilter]'); process.exit(1); }
const O = path.resolve(out), tag = typeof a.tag === 'string' ? a.tag : 'golden', size = (typeof a.size === 'string' ? a.size : '1280x800').split('x').map(Number);
const views = (typeof a.views === 'string' ? a.views : Object.keys(VIEWS).join(',')).split(','), spp = +a.spp || 64, near = +a.near || 260, leaf = +a.leaf || 0.5, through = a.through === undefined ? 0.7 : +a.through, SW = 256, SH = 128;
fs.mkdirSync(O, { recursive: true });
const bin = path.join(O, 'trace');
if (!fs.existsSync(bin) || fs.statSync(bin).mtimeMs < fs.statSync(path.join(repoRoot, 'tools/checks/light-ref-trace.cpp')).mtimeMs) execFileSync('clang++', ['-O3', '-std=c++17', '-o', bin, path.join(repoRoot, 'tools/checks/light-ref-trace.cpp')], { stdio: 'inherit' });

let job = O; // the folder the page's files land in
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'), name = path.basename(u.searchParams.get('name') || '');
  res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Access-Control-Allow-Headers', '*'); res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  if (req.method === 'OPTIONS') { res.end(); return; }
  if (u.pathname === '/put') { const w = fs.createWriteStream(path.join(job, name)); req.pipe(w); w.on('finish', () => res.end('ok')); return; }
  const f = [path.join(job, name), path.join(O, name)].find((p) => fs.existsSync(p));
  if (!f) { res.statusCode = 404; res.end(); return; }
  fs.createReadStream(f).pipe(res);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const port = server.address().port;

const t0 = Date.now(), log = (...s) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)} s]`, ...s);
const { page, errors, close } = await openPage(typeof a.page === 'string' ? a.page : 'atlanta-drive', `autostart=1&quality=desktop&nostream=1&notraffic${typeof a.query === 'string' ? a.query : '&pilot'}`, { size });
const report = { tag, views: {} };
try {
  await page.addStyleTag({ content: 'body *{visibility:hidden} canvas{visibility:visible}' });
  await page.evaluate(install, port);
  let light = null;
  for (const name of views) {
    const v = VIEWS[name]; if (!v) { log('no view', name); continue; }
    job = path.join(O, `${tag}-${name}`); fs.mkdirSync(job, { recursive: true });
    await page.evaluate((v) => window.__LR.place(v), v);
    await page.waitForTimeout(3500);
    await page.screenshot({ path: path.join(job, 'live.png') });
    const held = await page.evaluate(() => window.__LR.hold());
    log(name, 'held', JSON.stringify(held).slice(0, 600));
    if (held.size[0] !== size[0] || held.size[1] !== size[1]) throw new Error(`the scene target is ${held.size}, not the page size: render scale or pixel ratio is not 1`);
    if (!light) { // once a page (an hour): the sun, the sky, the units check
      light = await page.evaluate(([w, h]) => window.__LR.light(w, h), [SW, SH]);
      const raw = f32(path.join(job, 'skyraw.bin')), S = buildSky(raw, SW, SH, light);
      Object.assign(light, { sky: S.sky, sunTotal: S.sunE, discE: S.discE, openSky: S.openSky, brightest: S.brightest });
      // the tracer on the same empty scene: one plane pixel under the open sky
      const cj = path.join(O, `${tag}-open`); fs.mkdirSync(cj, { recursive: true });
      fs.writeFileSync(path.join(cj, 'sky.bin'), Buffer.from(S.sky.buffer)); fs.writeFileSync(path.join(cj, 'tris.bin'), ''); fs.writeFileSync(path.join(cj, 'trimat.bin'), ''); fs.writeFileSync(path.join(cj, 'mats.bin'), ''); fs.writeFileSync(path.join(cj, 'albedo.bin'), '');
      fs.writeFileSync(path.join(cj, 'pixels.bin'), Buffer.from(new Float32Array([0, 1000, 0, 0, 1, 0, 0, 1, 0]).buffer));
      fs.writeFileSync(path.join(cj, 'job.json'), JSON.stringify({ width: 1, height: 1, sunDir: light.sunDir, sunE: S.sunE, sunRadiusDeg: 0.27, spp: 65536, sunSamples: 64, bounces: 3, threads: 2, seed: 1, groundY: -1e5, groundAlbedo: [0, 0, 0], skyW: SW, skyH: SH, cells: [0.5, 2, 8], defaultAlbedo: [0, 0, 0] }));
      spawnSync(bin, [cj], { stdio: 'ignore' });
      const o = f32(path.join(cj, 'out.bin')), sl = Math.max(0, light.sunDir[1]);
      const game = { sun: light.open.direct, sky: light.open.indirect }, traced = { sun: S.sunE.map((e) => e * sl * o[3]), sky: [o[0], o[1], o[2]] };
      // the disc's energy sits in the game's "sky" (its environment map) and in the traced "sun": compare the sums
      const gs = [0, 1, 2].map((k) => game.sun[k] + game.sky[k]), ts = [0, 1, 2].map((k) => traced.sun[k] + traced.sky[k]);
      light.check = { game, traced, gameTotal: gs, tracedTotal: ts, ratio: gs.map((g, k) => +(ts[k] / g).toFixed(4)), ratioLum: +(lum(...ts) / lum(...gs)).toFixed(4), skyRatioLum: +((lum(...traced.sky) + lum(...S.discE) * sl) / lum(...game.sky)).toFixed(4), sunRatioLum: +(lum(...light.sunE) * sl / lum(...game.sun)).toFixed(4), brightestVsSun: +(Math.acos(Math.min(1, S.brightest[0] * light.sunDir[0] + S.brightest[1] * light.sunDir[1] + S.brightest[2] * light.sunDir[2])) * 180 / Math.PI).toFixed(2) };
      log('light', JSON.stringify({ hours: light.hours, sunEl: light.sunEl, sunDir: light.sunDir, sunE: light.sunE, discE: S.discE, env: light.envIntensity, hemiSky: light.hemiSky, hemiGround: light.hemiGround, open: light.open }));
      log('UNITS CHECK (open flat plane; traced / game)', JSON.stringify(light.check));
      report.light = { ...light, sky: undefined };
    }
    const G = await page.evaluate((o) => window.__LR.gather(o), { near });
    log(name, `gathered: ${G.tris} triangles kept of ${G.seen} (${G.firstPass} in the view's own pass), ${G.draws} draws, ${G.mats.length} materials, ${G.ms} ms`);
    if (G.notes.length) log(name, 'notes', JSON.stringify(G.notes).slice(0, 1500));
    // ---- the tracer's files
    const W = G.cam.w, H = G.cam.h, N = W * H, M = G.cam.world, P = [0, 1, 2, 3, 4, 5].map((i) => f32(path.join(job, `probe${i}.bin`)));
    const pix = new Float32Array(N * 9), alb = [], eye = G.cam.pos;
    let nValid = 0, sa = [0, 0, 0, 0], ga = [0, 0, 0, 0], minY = Infinity;
    for (let i = 0; i < N; i++) {
      const q = i * 4, o = i * 9;
      if (P[0][q + 3] < 0.5) continue;
      const x = -P[0][q], y = -P[0][q + 1], z = -P[0][q + 2];
      const wx = M[0] * x + M[4] * y + M[8] * z + M[12], wy = M[1] * x + M[5] * y + M[9] * z + M[13], wz = M[2] * x + M[6] * y + M[10] * z + M[14];
      const rot = (b, k) => { const nx = b[q], ny = b[q + 1], nz = b[q + 2], l = Math.hypot(nx, ny, nz) || 1; return (M[k] * nx + M[4 + k] * ny + M[8 + k] * nz) / l; };
      let gx = rot(P[2], 0), gy = rot(P[2], 1), gz = rot(P[2], 2);
      if (gx * (eye[0] - wx) + gy * (eye[1] - wy) + gz * (eye[2] - wz) < 0) { gx = -gx; gy = -gy; gz = -gz; }
      if (!Number.isFinite(wx + wy + wz + gx + gy + gz) || Math.hypot(P[1][q], P[1][q + 1], P[1][q + 2]) < 0.5) continue;
      pix.set([wx, wy, wz, rot(P[1], 0), rot(P[1], 1), rot(P[1], 2), gx, gy, gz], o);
      nValid++; if (wy < minY) minY = wy;
      const r = P[3][q], g = P[3][q + 1], b = P[3][q + 2];
      if ((i % 3) === 0) alb.push(wx, wy, wz, gx, gy, gz, bounce(r, P[3][q + 3]), bounce(g, P[4][q + 3]), bounce(b, P[5][q + 3]));
      sa[0] += r; sa[1] += g; sa[2] += b; sa[3]++;
      if (gy > 0.9) { ga[0] += r; ga[1] += g; ga[2] += b; ga[3]++; }
    }
    const wide = f32(path.join(job, 'albedo-wide.bin')), all = new Float32Array(alb.length + wide.length); all.set(alb); all.set(wide, alb.length);
    const mats = new Float32Array(G.mats.length * 4); G.mats.forEach((m, i) => { mats[i * 4] = m.leaf ? leaf : 1; mats[i * 4 + 1] = -1; });
    const groundY = Math.min(minY, eye[1] - 3) - 1.5;
    const jobSpec = { width: W, height: H, sunDir: light.sunDir, sunE: light.sunTotal, sunRadiusDeg: 0.27, spp, sunSamples: 16, bounces: 5, threads: 8, seed: 1, leafThrough: through, pixelEps: 0.02, groundY, groundAlbedo: ga[3] ? ga.slice(0, 3).map((s) => s / ga[3]) : [0.2, 0.2, 0.2], skyW: SW, skyH: SH, cells: [0.5, 2, 8], defaultAlbedo: sa.slice(0, 3).map((s) => s / Math.max(1, sa[3])) };
    fs.writeFileSync(path.join(job, 'pixels.bin'), Buffer.from(pix.buffer)); fs.writeFileSync(path.join(job, 'albedo.bin'), Buffer.from(all.buffer)); fs.writeFileSync(path.join(job, 'mats.bin'), Buffer.from(mats.buffer));
    fs.writeFileSync(path.join(job, 'sky.bin'), Buffer.from(light.sky.buffer)); fs.writeFileSync(path.join(job, 'job.json'), JSON.stringify(jobSpec));
    fs.writeFileSync(path.join(job, 'gather.json'), JSON.stringify({ ...G, held }));
    log(name, `tracing ${nValid} pixels, ${spp} samples`);
    const tr = spawnSync(bin, [job], { encoding: 'utf8' }); // not through cpu-run.sh: a timing waits for this whole second-lane job, and the tracer waiting for the timing would hold both
    log(name, 'tracer:', (tr.stdout || '').trim().split('\n').slice(-4).join(' | '), (tr.stderr || '').slice(0, 300));
    const T = f32(path.join(job, 'out.bin'));
    // ---- the texture for the page: left half E indirect + sun visibility, right half view depth + valid
    let Ei = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { Ei[i * 3] = T[i * 12]; Ei[i * 3 + 1] = T[i * 12 + 1]; Ei[i * 3 + 2] = T[i * 12 + 2]; }
    if (!a.nofilter) { // a 5 x 5 joint filter of the traced indirect light over pixels of one surface (same normal, same depth): noise only
      const F = new Float32Array(N * 3);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x; if (pix[i * 9 + 3] === 0 && pix[i * 9 + 4] === 0 && pix[i * 9 + 5] === 0) continue;
        const z = P[0][i * 4 + 2], nx = pix[i * 9 + 3], ny = pix[i * 9 + 4], nz = pix[i * 9 + 5]; let s0 = 0, s1 = 0, s2 = 0, sw = 0;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
          const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
          const j = yy * W + xx, d = pix[j * 9 + 3] * nx + pix[j * 9 + 4] * ny + pix[j * 9 + 5] * nz;
          if (d < 0.97 || Math.abs(P[0][j * 4 + 2] - z) > 0.01 * z + 0.01 || T[j * 12 + 8] !== T[i * 12 + 8]) continue;
          s0 += Ei[j * 3]; s1 += Ei[j * 3 + 1]; s2 += Ei[j * 3 + 2]; sw++;
        }
        F[i * 3] = s0 / sw; F[i * 3 + 1] = s1 / sw; F[i * 3 + 2] = s2 / sw;
      }
      Ei = F;
    }
    const tex = new Float32Array(2 * W * H * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, o = (y * 2 * W + x) * 4, o2 = (y * 2 * W + W + x) * 4, ok = pix[i * 9 + 3] !== 0 || pix[i * 9 + 4] !== 0 || pix[i * 9 + 5] !== 0;
      tex[o] = Ei[i * 3]; tex[o + 1] = Ei[i * 3 + 1]; tex[o + 2] = Ei[i * 3 + 2]; tex[o + 3] = T[i * 12 + 3];
      tex[o2] = P[0][i * 4 + 2]; tex[o2 + 1] = ok ? 1 : 0;
    }
    fs.writeFileSync(path.join(job, 'ref.bin'), Buffer.from(tex.buffer));
    // ---- the pictures
    const LA = await page.evaluate(() => window.__LR.shotA()); await page.screenshot({ path: path.join(job, 'A.png') });
    await page.evaluate(([n, d, e]) => window.__LR.shotB(n, d, e), ['ref.bin', light.sunDir, light.sunTotal]); await page.screenshot({ path: path.join(job, 'B.png') });
    await page.evaluate(() => window.__LR.shotB2()); await page.screenshot({ path: path.join(job, 'B2.png') });
    const X3 = await page.evaluate(() => window.__LR.shotB3()); await page.screenshot({ path: path.join(job, 'B3.png') });
    log(name, 'exposure', JSON.stringify(X3));
    await page.evaluate(() => window.__LR.release());
    const C = await page.evaluate(([x, y]) => window.__LR.crop(x, y, 0.3), ['A.png', 'B3.png']), C2 = await page.evaluate(([x, y]) => window.__LR.crop(x, y, 0.3), ['A.png', 'B.png']);
    // ---- the numbers: the game's indirect diffuse light over the traced one, by kind of surface
    const sunL = lum(...light.sunTotal), sd = light.sunDir, kinds = { 'walls in shade': [], 'ground in shade': [], 'ground under trees': [], 'undersides': [], 'foot of walls and things (lowest 0.6 m)': [], 'trees (leaves and bark)': [], 'ground in the sun, open (control)': [], 'walls in the sun (control)': [] };
    const sums = {}; for (const k in kinds) sums[k] = { g: [0, 0, 0], t: [0, 0, 0], gd: 0, td: 0, sky: 0 };
    let noAlb = 0, visG = 0, visT = 0, visN = 0;
    for (let i = 0; i < N; i++) {
      const q = i * 4, o = i * 9; if (pix[o + 3] === 0 && pix[o + 4] === 0 && pix[o + 5] === 0) continue;
      const al = [P[3][q], P[3][q + 1], P[3][q + 2]]; if (Math.min(...al) < 0.02) { noAlb++; continue; }
      const g = [0, 1, 2].map((k) => P[5][q + k] * Math.PI / al[k]), gd = [0, 1, 2].map((k) => P[4][q + k] * Math.PI / al[k]), t = [T[i * 12], T[i * 12 + 1], T[i * 12 + 2]];
      const nl = Math.max(0, pix[o + 3] * sd[0] + pix[o + 4] * sd[1] + pix[o + 5] * sd[2]), td = sunL * nl * T[i * 12 + 3], gdl = lum(...gd), ny = pix[o + 7], shade = td < 0.05 * sunL && gdl < 0.05 * sunL, leafUp = T[i * 12 + 8] > 0.5, down = T[i * 12 + 9];
      const add = (k) => { const S = sums[k]; for (let c = 0; c < 3; c++) { S.g[c] += g[c]; S.t[c] += t[c]; } S.gd += gdl; S.td += td; S.sky += T[i * 12 + 7]; const tl = lum(...t); if (tl > 1e-4) kinds[k].push(lum(...g) / tl); };
      if (T[i * 12 + 10] > 0.5) { add('trees (leaves and bark)'); continue; }
      if (ny > 0.9 && leafUp) add('ground under trees');
      else if (ny > 0.9 && shade) add('ground in shade');
      else if (ny > 0.9 && T[i * 12 + 3] > 0.9 && gdl > 0.5 * sunL * nl && nl > 0.05) add('ground in the sun, open (control)');
      if (ny < -0.5) add('undersides');
      if (Math.abs(ny) < 0.3) { if (down < 0.6) add('foot of walls and things (lowest 0.6 m)'); else if (shade) add('walls in shade'); else if (T[i * 12 + 3] > 0.9 && nl > 0.2) add('walls in the sun (control)'); }
      if (nl > 0.1) { visG += Math.min(1.5, gdl / (sunL * nl)); visT += T[i * 12 + 3]; visN++; }
    }
    const table = {};
    for (const k in kinds) {
      const r = kinds[k].sort((x, y) => x - y), S = sums[k], n = r.length; if (!n) { table[k] = { pixels: 0 }; continue; }
      const m = lum(...S.g) / lum(...S.t), ch = [0, 1, 2].map((c) => S.g[c] / S.t[c] / m);
      table[k] = { pixels: n, share: +(n / nValid).toFixed(3), ratio: +m.toFixed(2), median: +pct(r, 0.5).toFixed(2), p10: +pct(r, 0.1).toFixed(2), p90: +pct(r, 0.9).toFixed(2), colour: ch.map((c) => +c.toFixed(2)), skySeen: +(S.sky / n).toFixed(2), tracedIndirect: +(lum(...S.t) / n).toFixed(3), gameIndirect: +(lum(...S.g) / n).toFixed(3), sunGame: +(S.gd / n).toFixed(3), sunTraced: +(S.td / n).toFixed(3) };
    }
    report.views[name] = { table, exposure: X3, crop: C, cropSameExposure: C2, tris: G.tris, valid: nValid, noAlbedo: noAlb, sunSeen: { game: +(visG / visN).toFixed(3), traced: +(visT / visN).toFixed(3) }, bypass: held.bypass, unlit: held.unlit, blended: held.blended, notes: G.notes, tracer: (tr.stdout || '').trim().split('\n').slice(-6) };
    log(name, 'sun seen (mean, surfaces facing it): game', (visG / visN).toFixed(3), 'traced', (visT / visN).toFixed(3), '| pixels without albedo', noAlb);
    for (const k in table) log(name, k.padEnd(42), JSON.stringify(table[k]));
    log(name, 'largest change, A against B3', JSON.stringify(C), 'A against B', JSON.stringify(C2));
    { // a picture of the reference's parts: sky seen | sun seen over the game's indirect light | the traced one (one scale, square root)
      const hw = W >> 1, hh = H >> 1, D = new Float32Array(W * H * 4); let mx = 0;
      for (let i = 0; i < N; i += 97) { const q = i * 4; mx = Math.max(mx, lum(P[5][q] * Math.PI / Math.max(0.02, P[3][q]), P[5][q + 1] * Math.PI / Math.max(0.02, P[3][q + 1]), P[5][q + 2] * Math.PI / Math.max(0.02, P[3][q + 2]))); }
      for (let y = 0; y < hh; y++) for (let x = 0; x < hw; x++) {
        const i = (H - 1 - y * 2) * W + x * 2, q = i * 4, put4 = (px, py, v) => { const o = (py * W + px) * 4; D[o] = D[o + 1] = D[o + 2] = v; D[o + 3] = 1; };
        put4(x, y, T[i * 12 + 7]); put4(x + hw, y, T[i * 12 + 3]);
        put4(x, y + hh, Math.sqrt(lum(P[5][q] * Math.PI / Math.max(0.02, P[3][q]), P[5][q + 1] * Math.PI / Math.max(0.02, P[3][q + 1]), P[5][q + 2] * Math.PI / Math.max(0.02, P[3][q + 2])) / mx));
        put4(x + hw, y + hh, Math.sqrt(lum(Ei[i * 3], Ei[i * 3 + 1], Ei[i * 3 + 2]) / mx));
      }
      fs.writeFileSync(path.join(job, 'parts.bin'), Buffer.from(D.buffer));
      await page.evaluate(([w, h]) => window.__LR.png('parts.bin', w, h, 'parts.png'), [W, H]); fs.rmSync(path.join(job, 'parts.bin'), { force: true });
    }
    const stops = X3.stops.toFixed(1), limits = `Reference limits: a leaf card stops a ray with chance ${leaf} and passes ${through} of what it reflects to its far side (a stand-in, not measured: trees and the ground under them are the least sure); glass and metal send light on as if matt; mirror light (road sheen, windows) and blended overlays (road cracks and patches, stains, glass) keep the game's own, unshaded, so cracks read pale in B; tree shade is grainy (16 sun samples).`;
    fs.writeFileSync(path.join(job, 'sheet.json'), JSON.stringify({ out: `../${tag}-${name}.png`, title: `${name}, ${tag}. A: the game's frame. B: the same frame, only the diffuse light traced (sun, sky, five bounces, true occlusion), same exposure. ${limits}`, size: 900, cols: 2, aspect: true, panels: [
      { label: 'A  the game as it ships', src: 'A.png' }, { label: 'B  traced diffuse light, exposure held at A\'s', src: 'B.png' },
      { label: 'B2  as B, the game\'s own eye adaptation left free', src: 'B2.png' }, { label: `B3  as B, one exposure factor (${stops} stops) so the frame meters as A did`, src: 'B3.png' },
      { label: 'A  close, where A and B3 differ most', src: 'A.png', crop: C.crop }, { label: 'B3  close', src: 'B3.png', crop: C.crop }] }));
    for (const f of ['probe0.bin', 'probe1.bin', 'probe2.bin', 'probe3.bin', 'probe4.bin', 'probe5.bin', 'tris.bin', 'trimat.bin', 'albedo.bin', 'albedo-wide.bin', 'pixels.bin', 'skyraw.bin', 'out.bin', 'ref.bin']) if (!a.keep) fs.rmSync(path.join(job, f), { force: true });
  }
  if (errors.length) log('page errors:', errors.slice(0, 8).join(' | '));
} finally { await close(); server.close(); }
fs.writeFileSync(path.join(O, `${tag}-report.json`), JSON.stringify(report, null, 1));
log('wrote', path.join(O, `${tag}-report.json`), '- sheets: node tools/checks/pictures.mjs sheet <out>/<tag>-<view>/sheet.json');
process.exit(0);
