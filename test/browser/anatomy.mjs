// Frame and load anatomy of the city demos: the measurements behind a structural performance plan (where a frame's
// time goes, what is drawn that nobody sees, what a load does). Measurement only: nothing here is a pass / fail gate.
//
//   node test/browser/anatomy.mjs [page ...] [--skip=load,poses,drive] [--frames=24]
//   (default pages: nyc-night miami-drive; run it through the machine's GPU lock: it times the GPU)
//
// Per page, on the dev server in headless Chrome on the real GPU (desktop tier):
//   load   a fresh load to ready (?autostart=1, 1920x1080) with a sampling CPU profile: every request (bytes, start,
//          end), main-thread self time by source file and by function, long tasks, workers started, WebGL uploads
//          (texture / buffer bytes and the main-thread ms inside the calls), shader compiles, GPU memory allocated
//          (live textures, buffers and renderbuffers, from the allocation calls) and the JS heap after a GC
//   poses  the bench poses at 2268x1473 (?bench=1): the draws of 8 held frames by pass and by object (path names,
//          material, program, triangles, instances); an ID-buffer render (each draw and instance writes its id;
//          per-object vertex animation is not reproduced, cut-out foliage draws solid) that counts what is fully
//          hidden; per triangle on the CPU: outside the frustum, back-facing, smaller than a pixel; overdraw (shaded
//          fragments per pixel, depth test as drawn); the cost of each pass (the frame's ms
//          saved with that pass's draws skipped; main-thread ms per segment from timestamps); the frame against
//          resolution and TAA render scale; the ms of each category with its objects taken out of every pass; the
//          extra cost of the facade and road shaders over a plain standard material
//   drive  played with W held (?autostart=1, 1920x1080): frame intervals, per-system CPU (engine.profiler), per
//          pass CPU (PostFX timing), a CPU profile with the long frames attributed to functions, GL calls and
//          uploads per frame, shader compiles in play, then main-thread ms per pass and the draw / visibility anatomy
//          sampled along the drive
// Writes test/browser/out/anatomy-<page>.json (ignored) and prints the tables. Takes about 3 minutes per page.
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot, headlessArgs, parseArgs, startVite, resolvePage, launchChrome, watchErrors, loadSample, withTimeout, onSignals, formatTable } from './playwright.config.mjs';

const args = parseArgs();
const PAGES = args._.length ? args._ : ['nyc-night', 'miami-drive'];
const SKIP = new Set(String(args.skip || '').split(',').filter(Boolean));
const FRAMES = Number(args.frames) || 24;
const BENCH = { w: 2268, h: 1473 }, PLAY = { w: 1920, h: 1080 };
// categories by object path (names from the scene root down) and material, first match wins
const CATS = [
  ['people', /pedestrian|people|person|\bman\b|woman|suit|armature/i],
  ['vehicles', /traffic|vehicle|parked-cars|\bcar\b|saloon|taxi|coupe|player/i],
  ['trees', /\bveg|\btrees?\b|palm|foliage|impostor|shrub|hedge/i],
  ['lamps', /lamp|light-pool|lightpool/i],
  ['signs', /signage|sign-|\bsigns\b|neon|screen|billboard|marquee/i],
  ['props', /street-kit|furniture|contact-shadow|loose|signal|bench|hydrant|pole|cone|barrier|ramp|steam|vent|gpuParticles|tyre/i],
  ['buildings', /build|facade|roof|crown|window|wall|tower|struct|filler|district|ground-?floor|shop|awning|kit/i],
  ['roads', /road|sidewalk|kerb|curb|street|asphalt|crosswalk|tactile|rail|marking|lane|dune/i],
  ['props', /\bprops?\b/i],
  ['ground+water', /ground|water|park|pond|beach|shore|sand|ocean|sea|terrain|bay|riprap/i],
  ['sky+air', /sky|cloud|sun|moon|star|airglow|glow|flare|haze|beam/i],
];
const catOf = (p) => { for (const [c, re] of CATS) if (re.test(p)) return c; return 'other'; };

// ------------------------------------------------------------------------------------- in-page (before any script)
function install() {
  const A = window.__anat = { gl: {}, phase: 'load', count: false, frame: null, long: [], workers: [], mem: { tex: new Map(), buf: new Map(), rb: new Map() } };
  const ph = () => A.gl[A.phase] || (A.gl[A.phase] = { calls: {}, ms: {}, texBytes: 0, bufBytes: 0 });
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) A.long.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true }); } catch { /* no longtask */ }
  const W0 = window.Worker;
  window.Worker = function (url, o) { A.workers.push([String(url).replace(location.origin, ''), Math.round(performance.now())]); return new W0(url, o); };
  window.Worker.prototype = W0.prototype;
  const BPP = { 0x8058: 4, 0x8c43: 4, 0x881a: 8, 0x8814: 16, 0x822f: 4, 0x822d: 2, 0x8229: 1, 0x822b: 2, 0x88f0: 4, 0x81a6: 4, 0x8cac: 4, 0x81a5: 2, 0x822e: 4, 0x8c3a: 4, 0x8051: 4, 0x8230: 8, 0x8c3d: 4, 0x8d62: 2 };
  const bpp = (f, type) => BPP[f] || (type === 0x140b ? 8 : type === 0x1406 ? 16 : 4);
  const G = window.WebGL2RenderingContext && WebGL2RenderingContext.prototype;
  if (!G) return;
  let unit = 0; const bound = {}, bufBound = {}; let rbBound = null;
  const faceKey = (t) => (t >= 0x8515 && t <= 0x851a ? 0x8513 : t);
  const texAlloc = (target, bytes, a) => { const t = bound[`${unit}:${faceKey(target)}`]; if (!t) return; let e = A.mem.tex.get(t); if (!e) A.mem.tex.set(t, e = { b: {} }); e.b[target] = bytes; e.d = `${[...a].slice(2, 6).filter((x) => typeof x === 'number').map((x) => (x > 4096 ? `0x${x.toString(16)}` : x)).join(' ')}`; };
  const dims = (s) => [s.width || s.videoWidth || s.displayWidth || 0, s.height || s.videoHeight || s.displayHeight || 0];
  const SIZE = {
    texImage2D: (a) => { const [w, h] = a.length >= 8 ? [a[3], a[4]] : dims(a[5]); const b = w * h * bpp(a[2], a.length >= 8 ? a[7] : a[4]); if (a[1] === 0) texAlloc(a[0], b * 4 / 3, a); return b; },
    texImage3D: (a) => { const b = a[3] * a[4] * a[5] * bpp(a[2], a[8]); if (a[1] === 0) texAlloc(a[0], b * 4 / 3, a); return b; },
    texStorage2D: (a) => { const b = a[3] * a[4] * bpp(a[2]) * (a[1] > 1 ? 4 / 3 : 1); texAlloc(a[0], a[0] === 0x8513 ? b * 6 : b, a); return 0; },
    texStorage3D: (a) => { const b = a[3] * a[4] * a[5] * bpp(a[2]) * (a[1] > 1 ? 4 / 3 : 1); texAlloc(a[0], b, a); return 0; },
    compressedTexImage2D: (a) => { const b = a[6] && a[6].byteLength ? a[6].byteLength : a[6] || 0; if (a[1] === 0) texAlloc(a[0], b * 4 / 3, a); return b; },
    compressedTexImage3D: (a) => (a[7] && a[7].byteLength) || 0,
    texSubImage2D: (a) => { const [w, h] = a.length >= 9 ? [a[4], a[5]] : dims(a[6]); return w * h * 4; },
    texSubImage3D: (a) => a[5] * a[6] * a[7] * 4,
    compressedTexSubImage2D: (a) => (a[8] && a[8].byteLength) || 0,
    compressedTexSubImage3D: (a) => (a[10] && a[10].byteLength) || 0,
    bufferData: (a) => { const b = typeof a[1] === 'number' ? a[1] : a[1] ? a[1].byteLength : 0; const buf = bufBound[a[0]]; if (buf) A.mem.buf.set(buf, b); return b; },
    bufferSubData: (a) => (a[4] !== undefined ? a[4] * (a[2].BYTES_PER_ELEMENT || 1) : a[2] ? a[2].byteLength : 0),
  };
  const TIMED = ['compileShader', 'linkProgram', 'getProgramParameter', 'getShaderParameter', 'generateMipmap', 'readPixels', 'finish', 'getError', 'clientWaitSync', ...Object.keys(SIZE)];
  const COUNTED = ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'useProgram', 'bindFramebuffer', 'bindTexture', 'bindVertexArray', 'bindBuffer',
    ...Object.keys(G).filter((k) => /^uniform(\d|Matrix)/.test(k))];
  for (const n of TIMED) {
    const o = G[n]; if (typeof o !== 'function') continue;
    G[n] = function () {
      const t0 = performance.now(), r = o.apply(this, arguments), dt = performance.now() - t0, P = ph();
      P.calls[n] = (P.calls[n] || 0) + 1; P.ms[n] = (P.ms[n] || 0) + dt;
      if (SIZE[n]) { const b = SIZE[n](arguments) || 0; if (/^buffer/.test(n)) P.bufBytes += b; else P.texBytes += b; if (A.frame) A.frame.upload += b; }
      if (A.frame && (n === 'compileShader' || n === 'linkProgram')) A.frame.compile++;
      return r;
    };
  }
  for (const n of COUNTED) {
    const o = G[n]; if (typeof o !== 'function') continue;
    const k = /^uniform/.test(n) ? 'uniform' : /^draw/.test(n) ? 'draw' : n;
    G[n] = function () { if (A.count) A.count[k] = (A.count[k] || 0) + 1; if (A.frame && k === 'draw') A.frame.draws++; return o.apply(this, arguments); };
  }
  const wrap = (n, f) => { const o = G[n]; G[n] = function () { f(arguments); return o.apply(this, arguments); }; };
  wrap('activeTexture', (a) => { unit = a[0]; });
  wrap('bindTexture', (a) => { bound[`${unit}:${a[0]}`] = a[1]; });
  wrap('bindBuffer', (a) => { bufBound[a[0]] = a[1]; });
  wrap('bindRenderbuffer', (a) => { rbBound = a[1]; });
  wrap('renderbufferStorage', (a) => { if (rbBound) A.mem.rb.set(rbBound, a[2] * a[3] * bpp(a[1])); });
  wrap('renderbufferStorageMultisample', (a) => { if (rbBound) A.mem.rb.set(rbBound, a[3] * a[4] * bpp(a[2]) * Math.max(1, a[1])); });
  wrap('deleteTexture', (a) => A.mem.tex.delete(a[0]));
  wrap('deleteBuffer', (a) => A.mem.buf.delete(a[0]));
  wrap('deleteRenderbuffer', (a) => A.mem.rb.delete(a[0]));
  A.memory = () => {
    if (typeof window.gc === 'function') { window.gc(); window.gc(); }
    let tex = 0; const big = []; for (const e of A.mem.tex.values()) { let t = 0; for (const b of Object.values(e.b)) t += b; tex += t; big.push([Math.round(t / 1048576), e.d]); }
    big.sort((x, y) => y[0] - x[0]);
    let buf = 0; for (const b of A.mem.buf.values()) buf += b;
    let rb = 0; for (const b of A.mem.rb.values()) rb += b;
    const r = window.__sample.engine.renderer;
    return { heapMB: performance.memory ? performance.memory.usedJSHeapSize / 1048576 : null, texMB: tex / 1048576, textures: A.mem.tex.size, bufMB: buf / 1048576, buffers: A.mem.buf.size, rbMB: rb / 1048576, biggestTextures: big.slice(0, 15), info: r.info.memory, programs: r.info.programs.length };
  };
}

// ---------------------------------------------------------------------------------- in-page analysis (after ready)
async function analysis() {
  const A = window.__anat, h = window.__sample, e = h.engine, r = e.renderer, gl = r.getContext(), sc = e.scene;
  // the page's own three (the dev server's pre-bundled module, imported again by its URL: the same instance)
  const G = window.__nyc || window.__miami, fx = G.postfx;
  const THREE = await import(performance.getEntriesByType('resource').map((x) => x.name).find((u) => /\/deps\/three\.js/.test(u)));
  const pathOf = (o) => { const a = []; for (let p = o; p && p !== sc; p = p.parent) a.push(p.name || (p.isInstancedMesh ? 'InstancedMesh' : p.type)); return a.reverse().join('/'); };
  const lights = new Map(); let li = 0;
  sc.traverse((o) => { if (o.isLight && o.castShadow && o.shadow) lights.set(o.shadow.camera, `${o.name || o.type}#${li++}@${o.shadow.mapSize.x}`); });
  const passOf = (cam, scene, mat) => (!scene ? `shadow ${lights.get(cam) || '?'}` : !scene.isScene ? `post ${mat.name || mat.type}` : cam === e.camera ? 'scene' : `scene ${cam.name || cam.type}`);
  const orig = r.renderBufferDirect;
  // ---- the draws of `n` frames of fn()
  A.draws = (fn, n = 8) => {
    const recs = new Map(); A.count = {};
    r.renderBufferDirect = function (cam, scene, geo, mat, obj, grp) {
      const t0 = r.info.render.triangles, pass = passOf(cam, scene, mat);
      orig.apply(this, arguments);
      const p = pathOf(obj), prog = r.properties.get(mat).currentProgram, k = `${pass}|${p}|${mat.uuid}|${geo.uuid}|${grp ? grp.start : ''}`;
      let x = recs.get(k);
      if (!x) recs.set(k, x = { pass, path: p, mat: `${mat.type}:${mat.name || ''}`, matId: mat.uuid.slice(0, 8), prog: prog ? prog.id : -1, geo: geo.uuid.slice(0, 8), inst: obj.isInstancedMesh ? obj.count : obj.isBatchedMesh ? -1 : 1, draws: 0, tris: 0, transparent: !!mat.transparent, shadow: !!obj.castShadow });
      x.draws++; x.tris += r.info.render.triangles - t0;
    };
    try { for (let i = 0; i < n; i++) fn(); } finally { r.renderBufferDirect = orig; }
    const gl1 = Object.fromEntries(Object.entries(A.count).map(([k, v]) => [k, v / n])); A.count = false;
    for (const x of recs.values()) { x.draws /= n; x.tris /= n; }
    return { recs: [...recs.values()], gl: gl1, programs: r.info.programs.length };
  };
  // ---- ID buffer, overdraw and the per-triangle classification of the main view, as the camera stands now
  const VS = `flat out int vInst;
void main() { vec4 p = vec4(position, 1.0);
#ifdef USE_INSTANCING
  p = instanceMatrix * p; vInst = gl_InstanceID;
#else
  vInst = 0;
#endif
  gl_Position = projectionMatrix * modelViewMatrix * p; }`;
  const mats = new Map();
  const matFor = (kind, m) => {
    const dw = m.depthWrite && !m.transparent, k = `${kind}${m.side}${m.transparent ? 1 : 0}${dw ? 1 : 0}${m.depthTest ? 1 : 0}`;
    let x = mats.get(k);
    if (!x) {
      x = new THREE.ShaderMaterial({ uniforms: { uId: { value: 0 } }, vertexShader: VS, side: m.side, transparent: false, depthWrite: dw, depthTest: m.depthTest,
        fragmentShader: kind === 'id'
          ? 'uniform float uId; flat in int vInst; void main() { int id = int(uId); gl_FragColor = vec4(float(id & 255), float((id >> 8) & 255), float(vInst & 255), float((vInst >> 8) & 255)) / 255.0; }'
          : `flat in int vInst; void main() { gl_FragColor = vec4(${m.transparent ? '0.0, 1.0' : '1.0, 0.0'}, 0.0, 0.0); }` });
      if (kind === 'count') { x.blending = THREE.CustomBlending; x.blendSrc = THREE.OneFactor; x.blendDst = THREE.OneFactor; }
      mats.set(k, x);
    }
    return x;
  };
  const half = (u) => { const ex = (u >> 10) & 31, f = u & 1023; return ex === 0 ? f / 16777216 : (1 + f / 1024) * 2 ** (ex - 15); };
  A.view = () => {
    const size = r.getDrawingBufferSize(new THREE.Vector2()), W = size.x, H = size.y, cam = e.camera;
    cam.updateMatrixWorld();
    const list = [];
    const run = (kind, rt) => {
      r.renderBufferDirect = function (c, scene, geo, mat, obj, grp) {
        if (!scene || !scene.isScene || c !== cam) return;
        const m = matFor(kind, mat);
        if (kind === 'id') { list.push({ obj, geo, grp, mat, path: pathOf(obj) }); m.uniforms.uId.value = list.length; m.uniformsNeedUpdate = true; }
        orig.call(this, c, scene, geo, m, obj, grp);
      };
      const prevRT = r.getRenderTarget(), prevAuto = r.autoClear, cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(), sm = r.shadowMap.autoUpdate;
      r.shadowMap.autoUpdate = false; r.setRenderTarget(rt); r.setClearColor(0, 0); r.autoClear = false; r.clear(true, true, true);
      const bg = sc.background; sc.background = null;
      try { r.render(sc, cam); } finally { r.renderBufferDirect = orig; sc.background = bg; r.setRenderTarget(prevRT); r.autoClear = prevAuto; r.setClearColor(cc, ca); r.shadowMap.autoUpdate = sm; }
    };
    const idRT = new THREE.WebGLRenderTarget(W, H, { depthBuffer: true }), px = new Uint8Array(W * H * 4);
    run('id', idRT); r.readRenderTargetPixels(idRT, 0, 0, W, H, px); idRT.dispose();
    const drawPx = new Float64Array(list.length + 1), inst = new Map();
    for (let i = 0; i < px.length; i += 4) {
      const id = px[i] | (px[i + 1] << 8); if (!id) continue;
      drawPx[id]++; if (list[id - 1].obj.isInstancedMesh) { const k = id * 65536 + (px[i + 2] | (px[i + 3] << 8)); inst.set(k, (inst.get(k) || 0) + 1); }
    }
    const cRT = new THREE.WebGLRenderTarget(W, H, { depthBuffer: true, type: THREE.HalfFloatType }), hp = new Uint16Array(W * H * 4);
    run('count', cRT); r.readRenderTargetPixels(cRT, 0, 0, W, H, hp); cRT.dispose();
    let op = 0, tr = 0; for (let i = 0; i < hp.length; i += 4) { op += half(hp[i]); tr += half(hp[i + 1]); }
    // per triangle: outside the frustum (all three vertices beyond one clip plane), back-facing, under 1 px of area
    const PV = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), M = new THREE.Matrix4(), IM = new THREE.Matrix4();
    const rows = list.map((d, i) => {
      const { obj, geo, grp } = d, pos = geo.attributes.position, idx = geo.index;
      const row = { path: d.path, mat: `${d.mat.type}:${d.mat.name || ''}`, px: drawPx[i + 1], inst: obj.isInstancedMesh ? obj.count : 1, instSeen: 0, tris: 0, off: 0, back: 0, sub: 0, tiny: 0 };
      if (obj.isInstancedMesh) for (let k = 0; k < obj.count; k++) if (inst.has((i + 1) * 65536 + k)) row.instSeen++;
      if (!pos || obj.isBatchedMesh || obj.isPoints || obj.isLine) return row;
      const arr = pos.isInterleavedBufferAttribute ? pos.data.array : pos.array, st = pos.isInterleavedBufferAttribute ? pos.data.stride : pos.itemSize, of = pos.isInterleavedBufferAttribute ? pos.offset : 0;
      const nIdx = idx ? idx.count : pos.count;
      const s0 = Math.max(geo.drawRange.start, grp ? grp.start : 0), s1 = Math.min(nIdx, geo.drawRange.start + geo.drawRange.count, grp ? grp.start + grp.count : Infinity);
      const nI = row.inst, step = Math.max(1, Math.ceil(nI * Math.max(1, (s1 - s0) / 3) / 300000)), w8 = step;
      const clip = new Float32Array(pos.count * 4), side = d.mat.side;
      for (let k = 0; k < nI; k += step) {
        M.multiplyMatrices(PV, obj.matrixWorld);
        if (obj.isInstancedMesh) { obj.getMatrixAt(k, IM); M.multiply(IM); }
        const m = M.elements;
        for (let v = 0; v < pos.count; v++) {
          const x = arr[v * st + of], y = arr[v * st + of + 1], z = arr[v * st + of + 2];
          clip[v * 4] = m[0] * x + m[4] * y + m[8] * z + m[12]; clip[v * 4 + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
          clip[v * 4 + 2] = m[2] * x + m[6] * y + m[10] * z + m[14]; clip[v * 4 + 3] = m[3] * x + m[7] * y + m[11] * z + m[15];
        }
        for (let t = s0; t + 2 < s1; t += 3) {
          const a = (idx ? idx.array[t] : t) * 4, b = (idx ? idx.array[t + 1] : t + 1) * 4, c = (idx ? idx.array[t + 2] : t + 2) * 4;
          row.tris += w8;
          let out = false;
          for (let ax = 0; ax < 3 && !out; ax++) {
            if (clip[a + ax] > clip[a + 3] && clip[b + ax] > clip[b + 3] && clip[c + ax] > clip[c + 3]) out = true;
            else if (clip[a + ax] < -clip[a + 3] && clip[b + ax] < -clip[b + 3] && clip[c + ax] < -clip[c + 3]) out = true;
          }
          if (out) { row.off += w8; continue; }
          if (clip[a + 3] <= 0 || clip[b + 3] <= 0 || clip[c + 3] <= 0) continue; // crosses the eye plane: on screen, large
          const ax = clip[a] / clip[a + 3] * W / 2, ay = clip[a + 1] / clip[a + 3] * H / 2, bx = clip[b] / clip[b + 3] * W / 2, by = clip[b + 1] / clip[b + 3] * H / 2;
          const cx = clip[c] / clip[c + 3] * W / 2, cy = clip[c + 1] / clip[c + 3] * H / 2;
          const area = ((bx - ax) * (cy - ay) - (cx - ax) * (by - ay)) / 2;
          if (side === THREE.FrontSide && area < 0) row.back += w8; else if (side === THREE.BackSide && area > 0) row.back += w8;
          const aa = Math.abs(area);
          if (aa < 1) row.sub += w8; else if (aa < 4) row.tiny += w8;
        }
      }
      return row;
    });
    return { W, H, rows, overdraw: { opaque: op / (W * H), transparent: tr / (W * H) } };
  };
  // ---- main-thread time per render-target segment (timestamps at every target change). A GPU wait between segments
  // does not work here: on ANGLE / Metal a readback waits only for the work that wrote what it reads, and timer
  // queries bracket submission, so the GPU cost of a pass is measured by knocking its draws out (A.knock)
  A.segments = async (run) => {
    const acc = {}, origRT = r.setRenderTarget, origFn = e.renderFn;
    let cur = 'between renders (systems, idle)', t = performance.now(), named = false, n = 0;
    const cut = (next) => { const n = performance.now(); acc[cur] = (acc[cur] || 0) + n - t; t = n; cur = next; named = false; };
    r.setRenderTarget = function (rt) { cut(`target ${rt ? `${rt.texture && rt.texture.name ? rt.texture.name : 'rt'} ${rt.width}x${rt.height}` : 'screen'}`); return origRT.apply(this, arguments); };
    r.renderBufferDirect = function (cam, scene, geo, mat) { if (!named) { cur = passOf(cam, scene, mat); named = true; } return orig.apply(this, arguments); };
    e.renderFn = function () { n++; cut('render start'); const x = origFn.apply(this, arguments); cut('between renders (systems, idle)'); return x; };
    let res;
    try { res = await run(); } finally { r.setRenderTarget = origRT; r.renderBufferDirect = orig; e.renderFn = origFn; }
    for (const k of Object.keys(acc)) acc[k] /= n || 1;
    return { acc, res, n };
  };
  // the draws of one pass (a passOf label prefix) skipped while fn runs
  A.knock = (prefix, fn) => {
    r.renderBufferDirect = function (cam, scene, geo, mat) { if (!passOf(cam, scene, mat).startsWith(prefix)) orig.apply(this, arguments); };
    try { return fn(); } finally { r.renderBufferDirect = orig; }
  };
  // ---- objects of a category out of every pass (layers), or a plain material on them
  A.meshes = (re) => { const out = []; const R = new RegExp(re, 'i'); sc.traverse((o) => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && R.test(pathOf(o))) out.push(o); }); return out; };
  A.without = (re, fn) => { const ms = A.meshes(re), keep = ms.map((o) => o.layers.mask); ms.forEach((o) => { o.layers.mask = 0; }); try { return fn(); } finally { ms.forEach((o, i) => { o.layers.mask = keep[i]; }); } };
  A.plain = (re, fn) => {
    const ms = A.meshes(re), keep = ms.map((o) => o.material), plain = new THREE.MeshStandardMaterial({ color: 0x777777, roughness: 0.8 });
    ms.forEach((o) => { o.material = Array.isArray(o.material) ? o.material.map(() => plain) : plain; });
    try { return fn(); } finally { ms.forEach((o, i) => { o.material = keep[i]; }); plain.dispose(); }
  };
  A.fx = fx; A.ready = true;
}

// ------------------------------------------------------------------------------------------------ in-page phases
async function posePhase({ frames, cats }) {
  const A = window.__anat, h = window.__sample, fx = A.fx, med = (a) => a.sort((x, y) => x - y)[a.length >> 1];
  const bench = () => med([h.bench(frames), h.bench(frames), h.bench(frames)]);
  const out = { poses: {} };
  for (const pose of h.poses) {
    h.pose(pose); await h.settle();
    const o = out.poses[pose] = { ms: bench() };
    try {
      o.draws = A.draws(() => h.render(), 12);
      o.view = A.view();
      h.pose(pose); await h.settle();
      o.segCpu = await A.segments(() => h.bench(frames));
      o.knock = {};
      for (const pass of [...new Set(o.draws.recs.map((x) => x.pass))]) { A.knock(pass, () => h.bench(4)); o.knock[pass] = Math.round((o.ms - A.knock(pass, bench)) * 100) / 100; }
      o.cats = {};
      for (const [c, re] of cats) o.cats[c] = r2(o.ms - A.without(re, bench));
      o.plain = {};
      for (const c of ['buildings', 'roads']) { const re = cats.find((x) => x[0] === c)[1]; A.plain(re, () => h.bench(4)); o.plain[c] = r2(o.ms - A.plain(re, bench)); }
      o.scale = {};
      if (fx && fx.history) { for (const s of [0.87, 0.75]) { fx.set('renderScale', s); h.bench(4); o.scale[`taa ${s}`] = bench(); } fx.set('renderScale', 1); }
      const { w, h: H } = h.size;
      for (const k of [0.87, 0.75, 0.5]) { h.resize(Math.round(w * k), Math.round(H * k)); h.pose(pose); await h.settle(); o.scale[`buffer ${k}`] = bench(); }
      h.resize(w, H);
    } catch (err) { o.error = String(err.stack || err); }
  }
  return out;
  function r2(v) { return Math.round(v * 100) / 100; }
}

// played: rAF intervals, per-system CPU and per-pass CPU per frame, GL calls and uploads per frame
function playWindow(ms) {
  const A = window.__anat, e = window.__sample.engine, P = e.profiler, fx = A.fx;
  return new Promise((resolve) => {
    const frames = [], sys = {}, rec = P.record;
    P.record = function (name, v) { (sys[name] || (sys[name] = [])).push(v); return rec.apply(this, arguments); };
    if (fx) fx.timing = true;
    const pass = {}, end = performance.now() + ms;
    const f = (t) => {
      if (A.frame) {
        frames.push({ ...A.frame, t: A.frame.t0, cpu: P.frame.ms, calls: e.renderer.info.render.calls, tris: e.renderer.info.render.triangles });
        if (fx) for (const [k, v] of Object.entries(fx.timings)) (pass[k] || (pass[k] = [])).push(v);
      }
      A.frame = { t0: performance.now(), draws: 0, upload: 0, compile: 0 };
      if (t < end) requestAnimationFrame(f);
      else { A.frame = null; P.record = rec; if (fx) fx.timing = false; resolve({ frames, sys, pass, renderScale: e.renderScale, pixelRatio: e.pixelRatio }); }
    };
    requestAnimationFrame(f);
  });
}
// a busy marker the CPU profile can find (aligns profile time with performance.now)
function marker() { const t = performance.now(); (function __anatomyMark() { const e = t + 8; while (performance.now() < e); })(); return t; }

// ---------------------------------------------------------------------------------------------------- profiles
function profileStats(profile, from = -Infinity, to = Infinity, offset = 0) {
  const byId = new Map(profile.nodes.map((n) => [n.id, n])), file = {}, fn = {};
  let t = profile.startTime, total = 0;
  const label = (n) => { const u = n.callFrame.url; return u ? u.replace(/^https?:\/\/[^/]+/, '').replace(/\?.*$/, '').replace(/^\/node_modules\/\.vite\/deps\//, 'deps/') : `(${n.callFrame.functionName || 'native'})`.replace(/^\(\((.*)\)\)$/, '($1)'); };
  for (let i = 0; i < profile.samples.length; i++) {
    t += profile.timeDeltas[i];
    const ms = (profile.timeDeltas[i + 1] ?? 0) / 1000, at = t / 1000 - offset;
    if (at < from || at > to) continue;
    const n = byId.get(profile.samples[i]); if (!n || n.callFrame.functionName === '(idle)') continue;
    total += ms;
    const f = label(n); file[f] = (file[f] || 0) + ms;
    const k = `${n.callFrame.functionName || '(anon)'} ${f}:${n.callFrame.lineNumber + 1}`; fn[k] = (fn[k] || 0) + ms;
  }
  const top = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => [k, Math.round(v)]);
  return { busyMs: Math.round(total), files: top(file, 25), functions: top(fn, 25) };
}
function markOffset(profile, markT) { // profile time (ms) of the marker - its performance.now()
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  let t = profile.startTime;
  for (let i = 0; i < profile.samples.length; i++) { t += profile.timeDeltas[i]; const n = byId.get(profile.samples[i]); if (n && n.callFrame.functionName === '__anatomyMark') return t / 1000 - markT; }
  return null;
}

// --------------------------------------------------------------------------------------------------------- run
const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : 0; };
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
let vite = null, browser = null;
onSignals(async () => { if (browser) await browser.close().catch(() => {}); if (vite) await vite.close().catch(() => {}); });
vite = await startVite();
browser = await launchChrome({ headless: true, args: [...headlessArgs, '--js-flags=--expose-gc', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
const outDir = path.join(repoRoot, 'test', 'browser', 'out');
fs.mkdirSync(outDir, { recursive: true });

async function openPage(id, query, size, { profile = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: size.w, height: size.h }, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => { try { performance.setResourceTimingBufferSize(20000); } catch { /* */ } });
  await ctx.addInitScript(install);
  const page = await ctx.newPage(), errors = watchErrors(page), logs = [];
  page.on('console', (m) => { if (/^\[(nyc|miami|engine|world)/i.test(m.text())) logs.push(m.text().slice(0, 300)); });
  const cdp = await ctx.newCDPSession(page);
  if (profile) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start'); }
  const s = await loadSample(page, `${vite.base}${await resolvePage(vite, id)}?${query}`, errors);
  if (s.status !== 'ready') throw new Error(`${id}: ${s.note} ${errors.join(' | ')}`);
  await page.evaluate(analysis);
  return { ctx, page, cdp, errors, logs, loadMs: s.loadMs };
}

function catTable(recs, key = 'tris') {
  const t = {};
  for (const x of recs) {
    const c = x.pass === 'scene' ? catOf(`${x.path} ${x.mat}`) : x.pass.startsWith('shadow') ? `shadow: ${catOf(`${x.path} ${x.mat}`)}` : x.pass;
    const o = t[c] || (t[c] = { what: c, draws: 0, tris: 0, objects: 0, instances: 0, materials: new Set(), programs: new Set() });
    o.draws += x.draws; o.tris += x.tris; o.objects++; o.instances += Math.max(1, x.inst) * x.draws; o.materials.add(x.matId); o.programs.add(x.prog);
  }
  return Object.values(t).map((o) => ({ ...o, draws: r1(o.draws), tris: Math.round(o.tris), materials: o.materials.size, programs: o.programs.size })).sort((a, b) => b[key] - a[key]);
}

for (const id of PAGES) {
  const R = { page: id, date: new Date().toISOString() };
  console.log(`\n================ ${id}`);
  // ---- load
  if (!SKIP.has('load')) try {
    const P = await openPage(id, 'autostart=1&quality=desktop', PLAY, { profile: true });
    const { profile } = await P.cdp.send('Profiler.stop');
    const L = await P.page.evaluate(() => {
      const A = window.__anat;
      return { gl: A.gl.load, long: A.long, workers: A.workers, mem: A.memory(), nav: performance.timeOrigin,
        res: performance.getEntriesByType('resource').map((e) => ({ url: e.name.replace(location.origin, ''), type: e.initiatorType, bytes: e.encodedBodySize || e.transferSize || 0, start: Math.round(e.startTime), end: Math.round(e.responseEnd) })) };
    });
    const ext = (u) => { const m = /\.([a-z0-9]+)(\?|$)/i.exec(u); return /node_modules|@vite|\/src\/|\.js(\?|$)/.test(u) ? 'js (dev modules)' : m ? m[1].toLowerCase() : 'other'; };
    const byType = {};
    for (const x of L.res) { const k = ext(x.url), o = byType[k] || (byType[k] = { type: k, n: 0, MB: 0, first: Infinity, last: 0 }); o.n++; o.MB += x.bytes / 1048576; o.first = Math.min(o.first, x.start); o.last = Math.max(o.last, x.end); }
    R.load = { readyMs: P.loadMs, logs: P.logs, gl: L.gl, long: L.long, workers: L.workers, mem: L.mem, byType: Object.values(byType).map((o) => ({ ...o, MB: r2(o.MB) })).sort((a, b) => b.MB - a.MB),
      biggest: [...L.res].sort((a, b) => b.bytes - a.bytes).slice(0, 25), cpu: profileStats(profile) };
    console.log(`load: ready in ${P.loadMs} ms; ${P.logs.filter((l) => /ready in/.test(l)).join(' ')}`);
    console.log(formatTable(R.load.byType));
    const lt = L.long.reduce((a, [, d]) => a + d, 0);
    console.log(`long tasks: ${L.long.length}, ${lt} ms; longest ${Math.max(0, ...L.long.map((x) => x[1]))} ms; workers ${JSON.stringify(L.workers)}`);
    console.log(`main thread busy ${R.load.cpu.busyMs} ms; by file:\n${formatTable(R.load.cpu.files.map(([f, ms]) => ({ file: f, ms })))}`);
    console.log(`top functions:\n${formatTable(R.load.cpu.functions.slice(0, 15).map(([f, ms]) => ({ fn: f, ms })))}`);
    console.log(`GL during load: ${JSON.stringify(Object.fromEntries(Object.entries(L.gl.ms).map(([k, v]) => [k, `${L.gl.calls[k]} calls ${Math.round(v)} ms`])))}; texture bytes ${r1(L.gl.texBytes / 1048576)} MB, buffer bytes ${r1(L.gl.bufBytes / 1048576)} MB`);
    console.log(`memory after load: ${JSON.stringify(L.mem, (k, v) => (typeof v === 'number' ? r1(v) : v))}`);
    // ---- drive (same page: played from ready)
    if (!SKIP.has('drive')) {
      await P.page.keyboard.down('KeyW');
      await P.page.waitForTimeout(3000);
      await P.cdp.send('Profiler.start');
      const markT = await P.page.evaluate(marker);
      await P.page.evaluate(() => { window.__anat.phase = 'play'; });
      const W = await withTimeout(P.page.evaluate(playWindow, 6000), 40000, 'play window');
      const { profile: pp } = await P.cdp.send('Profiler.stop');
      const off = markOffset(pp, markT) ?? 0;
      const iv = W.frames.slice(1).map((f, i) => f.t - W.frames[i].t), medI = q(iv, 0.5);
      const hitches = [];
      W.frames.slice(1).forEach((f, i) => { const d = iv[i]; if (d > Math.max(25, 2 * medI)) hitches.push({ at: Math.round(W.frames[i].t), ms: r1(d), draws: W.frames[i].draws, uploadKB: Math.round(W.frames[i].upload / 1024), compiles: W.frames[i].compile, cpu: profileStats(pp, W.frames[i].t, f.t, off).functions.slice(0, 4) }); });
      const sys = Object.entries(W.sys).map(([k, v]) => ({ system: k, mean: r2(mean(v)), p95: r2(q(v, 0.95)), max: r2(Math.max(...v)) })).sort((a, b) => b.mean - a.mean);
      const pass = Object.entries(W.pass).map(([k, v]) => ({ pass: k, mean: r2(mean(v)), p95: r2(q(v, 0.95)) })).sort((a, b) => b.mean - a.mean);
      const gl = await P.page.evaluate(() => window.__anat.gl.play);
      R.drive = { intervals: iv.map(r2), renderScale: W.renderScale, pixelRatio: W.pixelRatio, frames: iv.length, median: r2(medI), p95: r2(q(iv, 0.95)), p99: r2(q(iv, 0.99)), max: r2(Math.max(...iv)), cpuFrame: { mean: r2(mean(W.frames.map((f) => f.cpu))), p95: r2(q(W.frames.map((f) => f.cpu), 0.95)) },
        draws: r1(mean(W.frames.map((f) => f.calls))), tris: Math.round(mean(W.frames.map((f) => f.tris))), sys, pass, gl, hitches, cpu: profileStats(pp, -Infinity, Infinity, off) };
      console.log(`\ndrive (render scale ${W.renderScale}, pixel ratio ${W.pixelRatio}): ${iv.length} frames, interval median ${R.drive.median} p95 ${R.drive.p95} p99 ${R.drive.p99} max ${R.drive.max} ms; main-thread frame ${R.drive.cpuFrame.mean} (p95 ${R.drive.cpuFrame.p95}) ms; ${R.drive.draws} draws, ${R.drive.tris} tris`);
      console.log(formatTable(sys)); console.log(formatTable(pass));
      console.log(`main thread busy ${R.drive.cpu.busyMs} ms of 6000; by file:\n${formatTable(R.drive.cpu.files.slice(0, 18).map(([f, ms]) => ({ file: f, ms })))}`);
      console.log(`top functions:\n${formatTable(R.drive.cpu.functions.slice(0, 18).map(([f, ms]) => ({ fn: f, ms })))}`);
      console.log(`GL in play: ${JSON.stringify(Object.fromEntries(Object.entries(gl.ms).map(([k, v]) => [k, `${gl.calls[k]} calls ${Math.round(v)} ms`])))}`);
      console.log(`hitches (> max(25, 2 x median) ms): ${hitches.length}`); for (const x of hitches.slice(0, 12)) console.log(`  ${JSON.stringify(x)}`);
      // main-thread ms per pass over 48 played frames, and the draw / visibility anatomy, at three points of the drive
      R.drive.samples = [];
      for (let k = 0; k < 3; k++) {
        await P.page.waitForTimeout(1000);
        R.drive.samples.push(await withTimeout(P.page.evaluate(async () => {
          const A = window.__anat, e = window.__sample.engine;
          const frames = () => new Promise((res) => { let n = 0; const f = () => (++n < 48 ? requestAnimationFrame(f) : res(n)); requestAnimationFrame(f); });
          const cpu = await A.segments(frames);
          return { pos: e.camera.position.toArray().map((v) => Math.round(v)), cpu: cpu.acc, draws: A.draws(() => e.renderFn(e.scene, e.camera, 0), 1), view: A.view() };
        }), 120000, 'drive sample'));
      }
      await P.page.keyboard.up('KeyW');
    }
    await P.ctx.close();
  } catch (e) { R.loadError = e.message; console.log(`load / drive FAILED: ${e.stack}`); }
  // ---- bench poses
  if (!SKIP.has('poses')) try {
    const P = await openPage(id, `bench=1&size=${BENCH.w}x${BENCH.h}&quality=desktop`, BENCH);
    R.poses = await withTimeout(P.page.evaluate(posePhase, { frames: FRAMES, cats: CATS.map(([c, re]) => [c, re.source]) }), 900000, 'poses');
    await P.ctx.close();
  } catch (e) { R.poseError = e.message; console.log(`poses FAILED: ${e.stack}`); }
  fs.writeFileSync(path.join(outDir, `anatomy-${id}.json`), JSON.stringify(R));
  if (R.drive) for (const S of R.drive.samples) {
    console.log(`\ndrive sample at ${S.pos}, main-thread ms per segment:\n${formatTable(Object.entries(S.cpu).map(([k, ms]) => ({ segment: k, cpu: r2(ms) })).sort((a, b) => b.cpu - a.cpu))}`);
    console.log(formatTable(catTable(S.draws.recs), ['what', 'draws', 'tris', 'objects', 'instances', 'materials', 'programs']));
    visTable(S.view);
  }
  if (R.poses) report(R);
}
await browser.close(); await vite.close();

function report(R) {
  const P = R.poses;
  console.log(`\nposes (${BENCH.w}x${BENCH.h})`);
  for (const [pose, o] of Object.entries(P.poses)) {
    if (o.error) console.log(`\n-- ${R.page} / ${pose}: FAILED ${o.error}`);
    try {
    console.log(`\n-- ${R.page} / ${pose}: ${r2(o.ms)} ms; per frame ${JSON.stringify(o.draws.gl)}; ${o.draws.programs} programs`);
    console.log(formatTable(catTable(o.draws.recs), ['what', 'draws', 'tris', 'objects', 'instances', 'materials', 'programs']));
    visTable(o.view);
    console.log(`overdraw: ${r2(o.view.overdraw.opaque)} opaque + ${r2(o.view.overdraw.transparent)} transparent fragments per pixel`);
    const seg = Object.entries(o.segCpu.acc).map(([k, ms]) => ({ segment: k, cpu: r2(ms), 'ms with its draws knocked out': o.knock[k] ?? '' })).sort((a, b) => b.cpu - a.cpu);
    console.log(`per pass: main-thread ms per frame, and the frame's ms saved without the pass's draws (GPU + CPU):\n${formatTable(seg)}`);
    console.log(`category costs (ms with its objects out of every pass): ${JSON.stringify(o.cats)}; plain-material savings: ${JSON.stringify(o.plain)}; scale: ${JSON.stringify(o.scale)}`);
    } catch (err) { console.log(`(report of ${pose} incomplete: ${err.message})`); }
  }
}

// visibility of the main view by category (the ID buffer and the per-triangle classification)
function visTable(v) {
  const c = {};
  for (const x of v.rows) {
    const k = catOf(`${x.path} ${x.mat}`), a = c[k] || (c[k] = { what: k, draws: 0, hiddenDraws: 0, inst: 0, instSeen: 0, tris: 0, off: 0, back: 0, sub: 0, tiny: 0, hiddenTris: 0, px: 0 });
    a.draws++; a.inst += x.inst; a.instSeen += x.inst > 1 ? x.instSeen : x.px > 0 ? 1 : 0; a.tris += x.tris; a.off += x.off; a.back += x.back; a.sub += x.sub; a.tiny += x.tiny; a.px += x.px;
    if (!x.px) { a.hiddenDraws++; a.hiddenTris += x.tris - x.off; } else if (x.inst > 1) a.hiddenTris += Math.max(0, x.tris * (1 - x.instSeen / x.inst) - x.off); // unseen instances
  }
  const rows = Object.values(c).sort((a, b) => b.tris - a.tris), tot = rows.reduce((s, a) => { for (const k of Object.keys(a)) if (k !== 'what') s[k] = (s[k] || 0) + a[k]; return s; }, { what: 'all' });
  const pct = (a, b) => (b ? `${Math.round(100 * a / b)}%` : '-');
  console.log(formatTable([...rows, tot].map((a) => ({ what: a.what, draws: a.draws, 'hidden draws': pct(a.hiddenDraws, a.draws), instances: a.inst, 'inst seen': pct(a.instSeen, a.inst), tris: Math.round(a.tris), 'off-frustum': pct(a.off, a.tris), 'hidden (in frustum)': pct(a.hiddenTris, a.tris), 'back-facing': pct(a.back, a.tris), '< 1 px': pct(a.sub, a.tris), '1-4 px': pct(a.tiny, a.tris), 'screen %': pct(a.px, v.W * v.H) }))));
}
