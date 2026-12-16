// Shared by tools/checks/light-ref.mjs (a view's frame beside the same frame with traced light) and
// tools/checks/light-bake.mjs (the stored light volume): the code run in the page (the light probe of the lit
// materials, the scene's triangles as drawn, the sky and the lights), the tool's file server for the page, the sky
// the tracer uses, and the tracer's build. docs/CHECKS.md "light-ref" and "light-bake".
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { repoRoot } from './lib.mjs';

/** The views (bake frame): a car pose for the chase camera, or a camera on foot (heights above the ground). */
// ------------------------------------------------------------------------------------------------ in the page
/* eslint-disable no-undef */
export async function install(port) {
  const THREE = await import(performance.getEntriesByType('resource').map((x) => x.name).find((u) => /\/deps\/three\.js/.test(u)));
  const h = window.__sample, game = h.game, E = h.engine, R = E.renderer, gl = R.getContext(), scene = E.scene, cam = E.camera, world = game.world, postfx = game.postfx;
  const put = async (name, buf) => { // in parts of 32 MB (the browser's debugging pipe carries a request's body as one string)
    const u8 = buf instanceof ArrayBuffer ? new Uint8Array(buf) : new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength), PART = 1 << 25;
    for (let at = 0; at === 0 || at < u8.length; at += PART) { const r = await fetch(`http://127.0.0.1:${port}/put?name=${name}${at ? '&append=1' : ''}`, { method: 'POST', body: u8.subarray(at, at + PART) }); if (!r.ok) throw new Error(`put ${name}`); }
  };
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
    if (cap.stations) { // a bake: each triangle from the station nearest to it (one level of detail a place, no doubles)
      const gx = (ax + bx + cx) / 3, gz = (az + bz + cz) / 3; let best = -1, bd = Infinity;
      for (let i = 0; i < cap.stations.length; i++) { const dx = gx - cap.stations[i][0], dz = gz - cap.stations[i][1], d = dx * dx + dz * dz; if (d < bd) { bd = d; best = i; } }
      if (best !== cap.station) return;
    }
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
    if (cap.stations && /^car-/.test(label(o))) return false; // a bake: not the player's car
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
  const openPlane = () => { // the game's own light on a grey plane 700 m up, nothing above it
    const lv = world.lightVolume, was = lv && lv.enabled; if (was) lv.enabled = false; // (the engine's own light: no stored box reaches up there)
    const g = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x808080, roughness: 1, metalness: 0 }));
    g.position.set(cam.position.x, cam.position.y + 700, cam.position.z); g.receiveShadow = false; g.frustumCulled = false; scene.add(g); g.updateMatrixWorld(true);
    if (postfx.syncGBuffer) postfx.syncGBuffer();
    if (g.material.defines === undefined || g.material.defines.ENGINE_GBUFFER === undefined) g.material.defines = { ...(g.material.defines || {}), ENGINE_GBUFFER: 1 };
    chainAll();
    const c2 = new THREE.PerspectiveCamera(30, 1, 0.5, 100); c2.position.copy(g.position); c2.position.y += 12; c2.up.set(0, 0, -1); c2.lookAt(g.position); c2.updateMatrixWorld(true);
    probe(c2, 32, 32); const P = probe(c2, 32, 32), i = (16 * 32 + 16) * 4, alb = [P[3][i], P[3][i + 1], P[3][i + 2]];
    scene.remove(g); g.geometry.dispose(); g.material.dispose(); chained.delete(g.material);
    if (was) { lv.enabled = true; lv.update(game.atmo); }
    return { wrote: P[0][i + 3], albedo: alb, direct: [0, 1, 2].map((k) => P[4][i + k] * Math.PI / alb[k]), indirect: [0, 1, 2].map((k) => P[5][i + k] * Math.PI / alb[k]), normal: [P[1][i], P[1][i + 1], P[1][i + 2]] };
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
      if (!v.cam) return; // { start: true }
      const gy = (x, z) => Math.max(0, world.getGroundHeight(x - o.x, z - o.z) || 0);
      const at = [v.cam[0] - o.x, gy(v.cam[0], v.cam[2]) + v.cam[1], v.cam[2] - o.z], to = [v.look[0] - o.x, gy(v.look[0], v.look[2]) + v.look[1], v.look[2] - o.z];
      cam.lookAt = function () { cam.position.set(...at); cam.fov = v.fov || 62; cam.updateProjectionMatrix(); Object.getPrototypeOf(cam).lookAt.call(cam, ...to); };
    },
    /** Resolves when the page's stored light has arrived: its regions' names, bytes fetched and bytes on the GPU; null when the page has none. */
    async storedReady() { const lv = world.lightVolume; if (!lv) return null; await lv.load(); return { regions: lv.loaded.map((r) => `${r.name}-${r.tier} ${r.nx}x${r.nz}x${r.layers}`), ...lv.stats }; },
    /** The page's stored light (world.lightVolume) on or off, the game running; false when the page has none. */
    stored(on) { const lv = world.lightVolume; if (!lv) return false; lv.enabled = on; h.resume(); return true; },
    /**
     * The settled view's frame cost with the page's stored light off and on, in turn, `rounds` times: ms a frame from
     * the harness's GPU-synchronised bench (frames as played), the median of five runs each. Instead of hold(): no
     * material is patched.
     */
    time(rounds = 3) {
      const lv = world.lightVolume, med = (a) => a.sort((x, y) => x - y)[a.length >> 1], out = { off: [], on: [] };
      h.freeze();
      for (let r = 0; r < rounds; r++) for (const on of [false, true]) {
        lv.enabled = on; lv.update(game.atmo); frames(3);
        const ms = []; for (let i = 0; i < 5; i++) ms.push(h.bench(24));
        out[on ? 'on' : 'off'].push(+med(ms).toFixed(3));
      }
      return out;
    },
    /** Stop the loop on the settled frame; the patched programs compile here. */
    async hold() {
      h.freeze(); cam.updateMatrixWorld(true);
      for (const c of document.querySelectorAll('canvas')) if (c !== R.domElement) c.style.visibility = 'hidden';
      chainAll(); frames(3); chainAll(); frames(2);
      return { size: [postfx.internalWidth, postfx.internalHeight, R.domElement.width, R.domElement.height], chained: [...chained.values()].filter((x) => x === true).length, bypass: [...bypass], unlit: [...unlit.keys()], blended: [...blended.keys()] };
    },
    /**
     * The probe of the held view, the triangles, the albedo samples and the camera: sent to the tool's server.
     * o.station = [i, [[x, z], ...]] (bake frame; a bake): no view probe, and of what the four wide looks draw only the
     * triangles nearer to station i than to any other are kept; they add to the earlier stations' (o.last sends them).
     */
    async gather(o) {
      const bnc = (d, f0) => Math.min(0.95, d + f0 + (1 - f0) * 0.05); // what a surface sends on: its diffuse colour plus what it mirrors, as diffuse
      const w = postfx.internalWidth, hgt = postfx.internalHeight, t0 = performance.now(), st = o.station;
      if (!st) { const P = probe(cam, w, hgt); for (let i = 0; i < 6; i++) await put(`probe${i}.bin`, P[i]); }
      const camInfo = { world: cam.matrixWorld.elements.slice(), proj: cam.projectionMatrix.elements.slice(), pos: cam.position.toArray(), fov: cam.fov, w, h: hgt, off: [world.offset.x, world.offset.z] };
      // the triangles: the view as it is (its own levels of detail), then four wide looks around for what the view's culling hides
      if (!st || st[0] === 0) Object.assign(cap, { chunks: [], n: 0, total: 0, matIds: new Map(), names: [], notes: new Map(), drawn: 0, skippedBig: 0 });
      Object.assign(cap, { seenPrev: new Set(), near: o.near, station: st ? st[0] : -1, stations: st ? st[1].map(([x, z]) => [x - world.offset.x, z - world.offset.z]) : null });
      const occ = world.occlusion, occOn = occ && occ.enabled; if (occ) occ.enabled = false;
      const keep = { q: cam.quaternion.clone(), fov: cam.fov, look: cam.lookAt, aspect: cam.aspect };
      if (!st) capturePass();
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
      if (!st || o.last) {
        const tris = new Float32Array(cap.n * 9), tm = new Uint16Array(cap.n);
        let at = 0; for (const c of cap.chunks) { tris.set(c.f.subarray(0, c.n * 9), at * 9); tm.set(c.m.subarray(0, c.n), at); at += c.n; }
        cap.chunks = []; cap.stations = null;
        await put('tris.bin', tris); await put('trimat.bin', tm);
      }
      // albedo samples from the wide looks: world position, normal, albedo
      const S = [];
      for (const X of extra) { const M = X.M; for (let i = 0; i < X.pos.length; i += 4) { if (X.pos[i + 3] < 0.5) continue; const x = -X.pos[i], y = -X.pos[i + 1], z = -X.pos[i + 2], nx = X.nrm[i], ny = X.nrm[i + 1], nz = X.nrm[i + 2];
        S.push(M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14], M[0] * nx + M[4] * ny + M[8] * nz, M[1] * nx + M[5] * ny + M[9] * nz, M[2] * nx + M[6] * ny + M[10] * nz, bnc(X.alb[i], X.alb[i + 3]), bnc(X.alb[i + 1], X.sg[i + 3]), bnc(X.alb[i + 2], X.sb[i + 3])); } }
      await put(st ? `albedo-wide-${st[0]}.bin` : 'albedo-wide.bin', new Float32Array(S));
      return { cam: camInfo, tris: cap.n, seen: cap.total, firstPass: first, draws: cap.drawn, mats: cap.names, notes: [...cap.notes], ms: Math.round(performance.now() - t0) };
    },
    /**
     * For a bake: at each of n even steps from the sun's rise to its set, where the sun stands (`sunAt`; `sunDir`: the key light, the moon or a
     * twilight key when it is not the sun) and the game's light from the sky on an open flat plane (`open.indirect`), the clock put back; the sun's model, the map's offset and the
     * ground's lowest and highest point over a box [x0, z0, x1, z1] (bake frame), with its heights every 8 m.
     */
    bakeInfo(n, box) {
      const A = game.atmo, h0 = A.hours, M = A.sunModel, hours = [], o = world.offset, g = [Infinity, -Infinity];
      for (let i = 0; i < n; i++) { A.setTime(M.rise + (M.set - M.rise) * i / (n - 1)); hours.push({ ...lights(), sunDir: A.lightDir.toArray(), sunAt: A.sunDir.toArray(), open: openPlane() }); }
      A.setTime(h0);
      const heights = []; // the ground every 8 m, rows along x from the box's corner (what a region's heights are chosen from)
      for (let z = box[1]; z <= box[3]; z += 4) for (let x = box[0]; x <= box[2]; x += 4) { const y = world.getGroundHeight(x - o.x, z - o.z) || 0; if (y < g[0]) g[0] = y; if (y > g[1]) g[1] = y; if ((x - box[0]) % 8 === 0 && (z - box[1]) % 8 === 0) heights.push(+y.toFixed(1)); }
      return { hours, sun: { rise: M.rise, set: M.set }, off: [o.x, o.z], ground: g, heights };
    },
    /** The sun, the sky map and the open-plane check: the game's own light on a flat plane with nothing above it. */
    async light(SW, SH) {
      const L = lights();
      await put('skyraw.bin', sky(SW, SH));
      L.open = openPlane();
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
export const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
export const bounce = (d, f0) => Math.min(0.95, d + f0 + (1 - f0) * 0.05); // what a surface sends on: its diffuse colour plus what it mirrors, as diffuse
export const f32 = (file) => { const b = fs.readFileSync(file); return new Float32Array(b.buffer, b.byteOffset, b.byteLength >> 2); };
export const pct = (a, p) => (a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))] : NaN);

/** The lat-long sky the tracer uses: the environment x its intensity, the sun's disc taken out (its energy goes to the sun), plus the hemisphere light's sky half. */
export function buildSky(raw, SW, SH, L) {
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

/** A packed region (light-bake.mjs pack) from its files: `base` is the path without `-<tier>.json`. */
export function readVolume(base, tier) {
  const head = JSON.parse(fs.readFileSync(`${base}-${tier}.json`, 'utf8'));
  return { ...head, texels: new Uint8Array(zlib.gunzipSync(fs.readFileSync(path.join(path.dirname(base), head.data)))) };
}

/**
 * The stored light as render/LightVolume.js's shader reads it, on the CPU (a check of the store, not of the shader): at
 * p (bake frame) for a face looking along n at `hours`. { k: 0 outside .. 1 inside the box, seen: the share of the open
 * sky's light the face sees, sky: what is not sky sends back of the sky's light (a share of it, for a face that sees
 * none), sun: the same of the sun's, as radiance per unit of its irradiance, leaning by the hour }.
 */
export function volumeLight(v, p, n, hours, { edge = 32, reach = 0.5, far = 0 } = {}) { // far: 2 for a tree's leaves and bark, as the shader
  const gx = (p[0] - v.box[0]) / v.cell, gz = (p[2] - v.box[1]) / v.cell, cl = (x, a, b) => Math.min(b, Math.max(a, x));
  let k = edge > 0 ? cl(Math.min(gx, v.nx - 1 - gx, gz, v.nz - 1 - gz) * v.cell / edge, 0, 1) : 1; k = k * k * (3 - 2 * k);
  if (!(k > 0)) return { k: 0, seen: 1, sky: 0, sun: 0 };
  const x = cl(gx + n[0] * (reach + far / v.cell), 0, v.nx - 1), z = cl(gz + n[2] * (reach + far / v.cell), 0, v.nz - 1), l = cl(Math.log(Math.max((p[1] + (reach ? (v.up ?? 0.25) + far : 0) * n[1] - v.y0 - v.lift) / v.rise + 1, 0.01)) / Math.log(v.base), 0, v.layers - 1);
  const x0 = Math.min(v.nx - 2, Math.floor(x)), z0 = Math.min(v.nz - 2, Math.floor(z)), l0 = Math.min(v.layers - 2, Math.floor(l)), fx = x - x0, fz = z - z0, fl = l - l0, t = new Float64Array(8), half = v.nx * v.nz * v.layers * 4;
  for (let c = 0; c < 8; c++) { const w = (c & 1 ? fx : 1 - fx) * (c & 2 ? fz : 1 - fz) * (c & 4 ? fl : 1 - fl), i = (((l0 + (c >> 2)) * v.nz + z0 + ((c >> 1) & 1)) * v.nx + x0 + (c & 1)) * 4; for (let j = 0; j < 4; j++) { t[j] += w * v.texels[i + j] / 255; t[4 + j] += w * v.texels[half + i + j] / 255; } }
  const qx = n[0] * n[0], qz = n[2] * n[2], side = 0.5 * (qx * (n[0] > 0 ? t[1] : t[2]) + qz * (n[2] > 0 ? t[3] : t[4])) / Math.max(qx + qz, 1e-4), seen = cl(side + n[1] * (n[1] > 0 ? t[0] - side : side), 0, 1);
  const m = v.sun.length - 1, f = cl((hours - v.day[0]) / (v.day[1] - v.day[0]), 0, 1) * m, a = Math.min(m - 1, Math.floor(f)), u = f - a;
  let sky = 0, sun = 0, ln = 1;
  for (let j = 0; j < 3; j++) { const c = v.lo[j] + v.range[j] * t[5 + j]; sky += c * v.sky[j]; sun += c * (v.sun[a][j] * (1 - u) + v.sun[a + 1][j] * u); ln += (v.lean[a][j] * (1 - u) + v.lean[a + 1][j] * u) * n[j]; }
  return { k, seen, sky: Math.max(0, sky), sun: Math.max(0, sun) * Math.max(0, ln) };
}

/** The tracer, built on demand into `dir` (clang++): its path. */
export function tracer(dir) {
  const bin = path.join(dir, 'trace'), src = path.join(repoRoot, 'tools/checks/light-ref-trace.cpp');
  if (!fs.existsSync(bin) || fs.statSync(bin).mtimeMs < fs.statSync(src).mtimeMs) execFileSync('clang++', ['-O3', '-std=c++17', '-o', bin, src], { stdio: 'inherit' });
  return bin;
}

/** A file server on 127.0.0.1 for the page: POST /put?name= writes into the job folder (`at.job`), GET /get?name= reads from it or from `root`. */
export async function serve(root) {
  const at = { job: root, port: 0, close: () => server.close() };
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'), name = path.basename(u.searchParams.get('name') || '');
    res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Access-Control-Allow-Headers', '*'); res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    if (req.method === 'OPTIONS') { res.end(); return; }
    if (u.pathname === '/put') { const w = fs.createWriteStream(path.join(at.job, name), { flags: u.searchParams.get('append') ? 'a' : 'w' }); req.pipe(w); w.on('finish', () => res.end('ok')); return; }
    const f = [path.join(at.job, name), path.join(root, name)].find((p) => fs.existsSync(p));
    if (!f) { res.statusCode = 404; res.end(); return; }
    fs.createReadStream(f).pipe(res);
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  at.port = server.address().port;
  return at;
}
