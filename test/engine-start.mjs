// Headless checks for the Engine's start-up and failure paths (src/core/Engine.js, header "Start-up" and "Lost WebGL
// context"), run on stand-in engines through Engine.prototype (Node has no WebGL): warmUp() draws its frames at dt 0
// with the systems' per-frame phases and no fixed step (systems: false = renderFn only), precompiles first (12 dry
// frames whose draws are recorded, not issued, then compileAsync of the drawn pairs and of the scene; `states` cycled
// through the dry frames and undone; then every object of the scene, hidden ones too, drawn once as a stand-in into a
// 1x1 viewport of the pass's target with the shadow pass on: the uploads, pipelines and shadow programs under the
// loading screen),
// waits on a GPU fence by polling clientWaitSync(sync, 0, 0) between tasks (never a blocking wait) with a timeout and a
// fallback without fences, and resolves (lost: true) instead of rejecting when the context is lost; a lost context
// stops the loop once, records the loss for the session and calls onContextLost; a frame that throws is logged with
// console.error and passed to onFrameError, or takes the lost path when the context is gone; start() does nothing
// after a loss; with adaptive resolution's scales the first warm frame is drawn below 1. Run: node test/engine-start.mjs
import { Engine } from '../src/core/Engine.js';
import { CloudMap } from '../src/render/CloudMap.js';
import { DuskSky } from '../samples/miami-drive/sky.js';
import { Vector3 } from 'three';
import { CONTEXT_LOSS_KEY, contextLosses } from '../src/core/Quality.js';

let failures = 0;
const results = [];
function check(name, ok, detail = '') {
  if (!ok) failures++;
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `   (${detail})` : ''}`);
  return ok;
}

// a browser-like sessionStorage (Quality.js reads it only when `window` exists)
const store = new Map();
globalThis.window = globalThis;
Object.defineProperty(globalThis, 'sessionStorage', {
  value: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
  configurable: true, writable: true,
});

const GL = { SYNC_GPU_COMMANDS_COMPLETE: 0x9117, ALREADY_SIGNALED: 0x911a, TIMEOUT_EXPIRED: 0x911b, CONDITION_SATISFIED: 0x911c, WAIT_FAILED: 0x911d };
/** A fake WebGL2 context: the fence signals after `signalAfter` polls (Infinity: never); `fences: false` = WebGL1. */
function fakeGL({ signalAfter = 2, fences = true } = {}) {
  const gl = { ...GL, lost: false, polls: 0, waits: [], deleted: 0, flushed: 0, isContextLost() { return this.lost; }, flush() { this.flushed++; } };
  if (fences) {
    gl.fenceSync = () => ({ sync: true });
    gl.clientWaitSync = (sync, flags, timeout) => { gl.waits.push([flags, timeout]); return ++gl.polls > signalAfter ? GL.ALREADY_SIGNALED : GL.TIMEOUT_EXPIRED; };
    gl.deleteSync = () => { gl.deleted++; };
  }
  return gl;
}
/** A stand-in engine: Engine's methods on a plain object with a fake renderer, systems that log their calls. */
function fakeEngine(gl, { compileAsync = true } = {}) {
  const log = [], mesh = { id: 3, isMesh: true, geometry: { morphAttributes: {} }, material: { id: 4, name: 'base' } };
  const e = Object.create(Engine.prototype);
  Object.assign(e, {
    scene: { isScene: true, id: 1, children: [mesh], traverse(f) { f(mesh); }, traverseVisible(f) { f(mesh); } }, camera: { isCamera: true, id: 2, layers: {} }, alpha: 0, time: 0, frameCount: 0, systems: [],
    contextLost: false, _running: false, _raf: 0, _notices: new Map(), _errorShown: false, log,
    renderer: { // render() issues one draw of the mesh
      getContext: () => gl, info: { reset() {} }, rt: null, getRenderTarget() { return this.rt; }, setRenderTarget(t) { this.rt = t; },
      autoClear: true, shadowMap: { needsUpdate: false }, vp: [0, 0, 4, 4],
      getViewport(v) { return v.set(...this.vp); }, setViewport(x, y, w, h) { this.vp = x.isVector4 ? x.toArray() : [x, y, w, h]; },
      render(s, c) { for (const o of s.children) if (o.visible !== false) this.renderBufferDirect(c, s, null, o.material, o, null); },
      renderBufferDirect: (c, s, g, m) => log.push(['draw', m.name]),
      ...(compileAsync ? { compileAsync: (s, c) => { log.push(['compile', s === e.scene ? 'scene' : [], c === e.camera]); s.traverse((o) => log.at(-1)[1].push?.(o.material.name)); return Promise.resolve(s); } } : {}),
    },
    renderFn: (s, c, dt) => { log.push(['render', dt]); e.renderer.render(s, c); },
    onContextLost: (ev) => log.push(['lost', ev]),
    onFrameError: (err) => log.push(['error', err.message]),
  });
  const sys = {
    __on: true, earlyUpdate: (dt) => log.push(['early', dt]), fixedUpdate: (dt) => log.push(['fixed', dt]),
    update: (dt, a) => log.push(['update', dt, a]), lateUpdate: (dt, a) => log.push(['late', dt, a]),
  };
  const off = { __on: false, update: () => log.push(['disabled']) };
  e.systems.push(sys, off);
  return e;
}
const count = (log, k) => log.filter((x) => x[0] === k).length;
// the engine's console.warn on a loss, kept out of the output
const warned = [], warn = console.warn;
console.warn = (...a) => warned.push(a.join(' '));
// no rAF in Node: cancelAnimationFrame for Engine.stop()
globalThis.cancelAnimationFrame = globalThis.cancelAnimationFrame || (() => {});

// ================================================================================================= warmUp
{
  const gl = fakeGL({ signalAfter: 2 }), e = fakeEngine(gl);
  const r = await e.warmUp();
  const c0 = e.log.findIndex((x) => x[0] === 'compile'), d0 = e.log.findIndex((x) => x[0] === 'draw');
  check('warmUp: 4 frames by default, after 12 dry frames and the upload draw', r.frames === 4 && count(e.log, 'render') === 16 && count(e.log, 'draw') === 5, JSON.stringify(r));
  check('warmUp: every render at dt 0', e.log.filter((x) => x[0] === 'render').every((x) => x[1] === 0));
  check('warmUp: early / update / late once per frame, at dt 0', count(e.log, 'early') === 16 && count(e.log, 'update') === 16 && count(e.log, 'late') === 16
    && e.log.filter((x) => x[0] === 'early' || x[0] === 'update' || x[0] === 'late').every((x) => x[1] === 0));
  check('warmUp: no fixed step (the simulation does not move)', count(e.log, 'fixed') === 0);
  check('warmUp: a disabled system does not run', count(e.log, 'disabled') === 0);
  check('warmUp: phase order early -> update -> late -> render', e.log.slice(0, 4).map((x) => x[0]).join() === 'early,update,late,render', e.log.slice(0, 4).map((x) => x[0]).join());
  check('warmUp: the dry frames draw nothing; then compileAsync of the drawn pair and of the scene, before the first draw',
    c0 === 12 * 4 && d0 > c0 && JSON.stringify(e.log.slice(c0, c0 + 2)) === '[["compile",["base"],true],["compile","scene",true]]', JSON.stringify(e.log.slice(c0, c0 + 2)));
  check('warmUp: the renderer is restored after the dry frames', e.renderer.render.toString().includes('o.visible'));
  check('warmUp: time and frameCount unchanged', e.time === 0 && e.frameCount === 0);
  check('warmUp: fence signaled after polling', r.fence === 'signaled' && gl.polls === 3 && gl.deleted === 1 && gl.flushed === 1, `${r.fence}, ${gl.polls} polls`);
  check('warmUp: every poll is non-blocking (clientWaitSync(sync, 0, 0))', gl.waits.length > 0 && gl.waits.every(([f, t]) => f === 0 && t === 0));
  check('warmUp: not lost', r.lost === false && e.contextLost === false && count(e.log, 'lost') === 0);
}
{
  // the upload: every object, a hidden one too, drawn once after the compile as a stand-in of its class (shown, not
  // culled, its instance buffer, no instances), into a 1x1 viewport of the pass's target (here the canvas) with the
  // shadow pass on; the scene, the renderer and the object as they were after it
  const e = fakeEngine(fakeGL()), R = e.renderer, im = { id: 8 };
  const hidden = { id: 6, isMesh: true, isInstancedMesh: true, visible: false, frustumCulled: true, count: 9, instanceMatrix: im, geometry: { morphAttributes: {} }, material: { id: 7, name: 'hidden' } };
  const kids = [...e.scene.children, hidden], sc = Object.assign(e.scene, { children: kids, traverse(f) { kids.forEach(f); } });
  const seen = [];
  R.renderBufferDirect = (c, s, g, m, o) => { e.log.push(['draw', m.name]); if (m === hidden.material) seen.push({ vp: R.vp.join(), shadows: R.shadowMap.needsUpdate, clear: R.autoClear, culled: o.frustumCulled, count: o.count, instanced: o.isInstancedMesh && o !== hidden && o.instanceMatrix === im }); };
  await e.warmUp({ frames: 1 });
  const c = e.log.findLastIndex((x) => x[0] === 'compile'), draws = e.log.slice(c).filter((x) => x[0] === 'draw').map((x) => x[1]);
  check('warmUp: after the compile, one upload draw of every object (hidden too), then the warm frame',
    draws.join() === 'base,hidden,base' && JSON.stringify(seen) === '[{"vp":"0,0,1,1","shadows":true,"clear":false,"culled":false,"count":0,"instanced":true}]', `${draws.join()} ${JSON.stringify(seen)}`);
  check('warmUp: the upload leaves the scene, the renderer and the hidden object as they were',
    sc.children === kids && R.rt === null && R.vp.join() === '0,0,4,4' && R.autoClear === true && R.shadowMap.needsUpdate === false && hidden.visible === false && hidden.frustumCulled === true && hidden.count === 9);
}
{
  // a state: its program compiles in the dry frames, and it is off again for the warm frames
  const e = fakeEngine(fakeGL()), mesh = { material: null };
  e.scene.traverse((o) => { mesh.material = o.material; mesh.o = o; });
  const fast = { id: 5, name: 'fast' };
  let undone = 0;
  e.systems = [{ __on: true, lateUpdate: () => { mesh.o.material = mesh.material; } }]; // a system that switches it off: the state goes on after the phases
  const r = await e.warmUp({ states: [() => { mesh.o.material = fast; return () => { mesh.o.material = mesh.material; undone++; }; }] });
  const c = e.log.find((x) => x[0] === 'compile');
  check('warmUp({ states }): the state is drawn in the dry frames and compiled; undone each time; the warm frames draw the base',
    r.frames === 4 && JSON.stringify(c[1]) === '["base","fast"]' && undone === 6 && e.log.filter((x) => x[0] === 'draw').every((x) => x[1] === 'base'), JSON.stringify(c));
}
{
  // the programs sent ahead: compiled, nothing drawn, nothing waited for; the warm-up after it does its own work as ever
  const e = fakeEngine(fakeGL()); e.linkAhead();
  check('linkAhead: 12 dry frames at dt 0, compiled at once, nothing drawn', count(e.log, 'render') === 12 && e.log.every((x) => x[0] !== 'render' || x[1] === 0) && count(e.log, 'compile') === 2 && count(e.log, 'draw') === 0, `${count(e.log, 'render')} frames, ${count(e.log, 'compile')} compiles`);
  const r = await e.warmUp();
  check('linkAhead: the next warmUp compiles and draws as without it', r.frames === 4 && r.fence === 'signaled' && count(e.log, 'compile') === 4 && count(e.log, 'draw') === 5 && e._ahead === false);
  const old = fakeEngine(fakeGL(), { compileAsync: false }); old.linkAhead();
  check('linkAhead: nothing without compileAsync', old.log.length === 0);
}
{
  // renderer.dry: true while the dry frames run, false in the warm ones and after; what bakes a map once waits for those
  const e = fakeEngine(fakeGL()), seen = [];
  e.systems = [{ __on: true, update: () => seen.push(!!e.renderer.dry) }];
  e.linkAhead(); await e.warmUp();
  check('renderer.dry: true in the dry frames only', seen.join() === [...Array(24).fill(true), ...Array(4).fill(false)].join() && e.renderer.dry === false, `${seen.filter(Boolean).length} dry, ${seen.filter((x) => !x).length} drawn`);

  const renderer = { dry: true }, atmo = { sunDir: { y: 0 }, version: 1, sky: { visible: true } }, camera = { position: new Vector3() };
  const sky = new DuskSky({ scene: null, renderer, atmo }), bakes = [];
  sky.mesh = { visible: false, position: new Vector3() }; sky._bake = () => bakes.push(renderer.dry);
  sky.update(camera); sky.update(camera);
  const shown = sky.mesh.visible && !atmo.sky.visible && bakes.length === 0;
  renderer.dry = false; sky.update(camera); sky.update(camera);
  check("Miami's dusk sky: shown in a dry frame, its environment and haze baked in the first real one, once", shown && bakes.join() === 'false', bakes.join());
  atmo.version++; atmo.sunDir.y = 0.9; sky.update(camera); const day = !sky.active && atmo.sky.visible; // noon and back, the last step in a dry frame (the city kit's start)
  atmo.version++; atmo.sunDir.y = 0; renderer.dry = true; sky.update(camera); renderer.dry = false; sky.update(camera);
  check("Miami's dusk sky: baked again after the warm-up of the other side of the day", day && bakes.join() === 'false,false', bakes.join());

  const cloud = new CloudMap({ dry: true }, null, { slices: 4 }), marched = [];
  cloud._march = (i, x0, x1) => marched.push([cloud.renderer.dry, x0, x1]);
  const at = (x) => ({ x, z: 0, y: 0, thr: 0.5, sun: new Vector3(0, 1, 0) });
  cloud.renderer.dry = false; cloud.bake(at(0)); cloud.renderer.dry = true;
  for (let i = 0; i < 12; i++) cloud.update(at(400), 0); // (a car 400 m on: the next map is due)
  cloud.renderer.dry = false;
  for (let i = 0; i < 5; i++) cloud.update(at(400), 0);
  check('CloudMap: no column marched in a dry frame; all of them after', marched.length === 5 && marched.every((x) => !x[0]) && marched.at(-1)[2] === cloud.width, JSON.stringify(marched));
}
{
  const e = fakeEngine(fakeGL());
  const r = await e.warmUp({ frames: 2, systems: false, compile: false });
  check('warmUp({ systems: false }): renderFn only', r.frames === 2 && count(e.log, 'render') === 2 && count(e.log, 'update') === 0 && count(e.log, 'early') === 0 && count(e.log, 'late') === 0);
  check('warmUp({ compile: false }): no compileAsync', count(e.log, 'compile') === 0 && r.compileMs === 0);
}
{
  // adaptive resolution's scales: the last warm frame at the first scale below 1 (its upscaling programs compile
  // there), the others at 1, and back at 1 after it; without the hook every frame at 1
  for (const hook of [true, false]) {
    const e = fakeEngine(fakeGL(), { compileAsync: false }), seen = [];
    Object.assign(e, { renderScale: 1, renderScales: [1, 0.87, 0.75], onRenderScale: hook ? (s) => e.log.push(['scale', s]) : null });
    e.renderFn = () => seen.push(e.renderScale);
    const r = await e.warmUp({ frames: 4, systems: false });
    check(hook ? 'warmUp with scales: the last frame at 0.87, the others at 1, ends at 1 (4 frames)' : 'warmUp with scales, no onRenderScale: every frame at 1',
      r.frames === 4 && seen.join() === (hook ? '1,1,1,0.87' : '1,1,1,1') && e.renderScale === 1
      && e.log.filter((x) => x[0] === 'scale').map((x) => x[1]).join() === (hook ? '0.87,1' : ''), seen.join());
  }
}
{
  const e = fakeEngine(fakeGL({ fences: false }), { compileAsync: false });
  const r = await e.warmUp({ frames: 1 });
  check('warmUp without fences (WebGL1): fence "none", resolves', r.fence === 'none' && r.frames === 1 && !r.lost);
}
{
  const gl = fakeGL({ signalAfter: Infinity }), e = fakeEngine(gl);
  const t0 = performance.now();
  const r = await e.warmUp({ frames: 1, timeout: 60 });
  const ms = performance.now() - t0;
  check('warmUp: a fence that never signals times out', r.fence === 'timeout' && gl.deleted === 1 && ms < 1000, `${r.fence} after ${Math.round(ms)} ms`);
}
{
  // the context is lost after the 2nd frame: resolves lost, stops, records the loss once, calls onContextLost once
  store.clear();
  const gl = fakeGL(), e = fakeEngine(gl);
  let n = 0;
  e.renderFn = () => { e.log.push(['render', 0]); if (++n === 2) gl.lost = true; };
  const r = await e.warmUp({ compile: false });
  check('warmUp: lost context -> resolves { lost: true, fence: "lost" }', r.lost === true && r.fence === 'lost' && r.frames === 2, JSON.stringify(r));
  check('warmUp: lost -> engine.contextLost, onContextLost once', e.contextLost === true && count(e.log, 'lost') === 1);
  check('warmUp: lost -> the loss is recorded for the session', contextLosses() === 1 && store.get(CONTEXT_LOSS_KEY) === '1');
  check('warmUp: lost -> no frame after the loss', count(e.log, 'render') === 2);
}
{
  // a renderFn that throws on a live context rejects; one that throws on a lost context resolves lost
  const e = fakeEngine(fakeGL());
  e.renderFn = () => { throw new Error('shader exploded'); };
  let msg = '';
  try { await e.warmUp({ compile: false }); } catch (err) { msg = err.message; }
  check('warmUp: a frame error on a live context rejects', msg === 'shader exploded');
  const gl = fakeGL(), e2 = fakeEngine(gl);
  e2.renderFn = () => { gl.lost = true; throw new TypeError('WeakMap keys must be objects'); };
  const r = await e2.warmUp({ compile: false });
  check('warmUp: a frame error on a lost context resolves lost', r.lost === true && e2.contextLost === true);
}

// ================================================================================================= lost context, frame errors
{
  store.clear();
  const gl = fakeGL(), e = fakeEngine(gl);
  e._running = true;
  e._contextLost({ type: 'webglcontextlost' });
  e._contextLost({ type: 'webglcontextlost' }); // a second event (or a frame finding it lost) changes nothing
  check('lost: the loop stops, contextLost set', e._running === false && e.contextLost === true);
  check('lost: onContextLost once, with the event', count(e.log, 'lost') === 1 && e.log.find((x) => x[0] === 'lost')[1].type === 'webglcontextlost');
  check('lost: recorded once', contextLosses() === 1);
  let raf = 0;
  globalThis.requestAnimationFrame = () => ++raf;
  e.start();
  check('lost: start() does nothing afterwards', e._running === false && raf === 0);
  delete globalThis.requestAnimationFrame;
}
{
  // frame errors: console.error every time, onFrameError every time; a lost context takes the lost path instead
  const gl = fakeGL(), e = fakeEngine(gl);
  const errs = [], orig = console.error;
  console.error = (...a) => errs.push(a.map(String).join(' '));
  try {
    e._frameError(new Error('boom'));
    e._frameError(new Error('boom again'));
  } finally { console.error = orig; }
  check('frame error: logged with console.error (each one)', errs.length === 2 && /boom/.test(errs[0]) && /boom again/.test(errs[1]));
  check('frame error: onFrameError gets each error', count(e.log, 'error') === 2 && !e.contextLost);
  gl.lost = true;
  store.clear();
  e._frameError(new TypeError('WeakMap keys must be objects'));
  check('frame error on a lost context: the lost path, not an error', e.contextLost && count(e.log, 'lost') === 1 && count(e.log, 'error') === 2 && contextLosses() === 1);
}
{
  // the defaults: showFrameError shows one line for many errors; showContextLost a notice with a Reload button
  const e = Object.create(Engine.prototype);
  e._notices = new Map(); e._errorShown = false;
  const shown = [];
  e.showNotice = (text, o) => { shown.push([text, o]); return null; };
  e.showFrameError(new Error('a')); e.showFrameError(new Error('b'));
  check('showFrameError: the first error only, as an error line', shown.length === 1 && shown[0][0] === 'Error: a' && shown[0][1].kind === 'error');
  shown.length = 0;
  e.showContextLost();
  check('showContextLost: the lost text with a Reload button', shown.length === 1 && /graphics were reset/.test(shown[0][0]) && shown[0][1].button === 'Reload' && typeof shown[0][1].onButton === 'function');
  check('showNotice without a document: null', Engine.prototype.showNotice.call({ _notices: new Map() }, 'x') === null);
}

console.warn = warn;
check('lost: one console.warn per loss', warned.length > 0 && warned.every((w) => /WebGL context lost/.test(w)), `${warned.length}`);
delete globalThis.sessionStorage; delete globalThis.window;
console.log('Engine start-up, lost context, frame errors (src/core/Engine.js)\n');
for (const r of results) console.log(r);
console.log(`\n${failures ? `${failures} FAILED` : 'all passed'} (${results.length} checks)`);
process.exit(failures ? 1 : 0);
