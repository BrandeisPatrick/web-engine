// embedScene (src/web/embed.js) on a small fake page: the picture first, the scene when the page is loaded and the host
// is near, running only on screen, the button, reduced motion, slow connections, no WebGL2, and every failure leaving
// the picture. And the harness's step(): exactly the game time asked for.
import assert from 'node:assert/strict';

const observers = [], tick = () => new Promise((r) => setTimeout(r, 0)), settle = async () => { for (let i = 0; i < 8; i++) await tick(); };
class El {
  constructor(tag) { this.tag = this.tagName = tag; this.children = []; this.style = {}; this.dataset = {}; this.attrs = {}; this.on = {}; this.clientWidth = 800; this.clientHeight = 400; const c = new Set(); this.classList = { add: (x) => c.add(x), contains: (x) => c.has(x), toggle: (x, on) => (on ? c.add(x) : c.delete(x)) }; }
  append(...e) { for (const x of e) { this.children.push(x); x.parent = this; } } prepend(e) { this.children.unshift(e); e.parent = this; } appendChild(e) { this.append(e); return e; }
  insertBefore(e, ref) { const i = this.children.indexOf(ref); this.children.splice(i < 0 ? this.children.length : i, 0, e); e.parent = this; }
  remove() { this.parent?.children.splice(this.parent.children.indexOf(this), 1); }
  setAttribute(k, v) { this.attrs[k] = v; } addEventListener(k, f) { this.on[k] = f; }
  getContext() { return page.gl && { RENDERER: 1, getParameter: () => page.gl, getExtension: () => null }; }
}
const page = { gl: 'A GPU', reduce: false, connection: {} };
const seen = (cls) => class { constructor(fn, o) { this.fn = fn; this.near = !!o?.rootMargin; this.cls = cls; observers.push(this); } observe() { this.live = true; } disconnect() { this.off = true; } };
Object.assign(globalThis, {
  document: { createElement: (t) => new El(t), head: new El('head'), readyState: 'complete' }, window: { requestIdleCallback: (f) => setTimeout(f, 0) }, location: { search: '' },
  getComputedStyle: () => ({ position: 'static' }), matchMedia: () => ({ matches: page.reduce }), IntersectionObserver: seen('i'), ResizeObserver: seen('r'),
});
Object.defineProperty(globalThis, 'navigator', { value: { get connection() { return page.connection; } }, configurable: true });
const { embedScene } = await import('../src/web/index.js');
const { createBenchHarness } = await import('../src/core/Bench.js');

const engine = () => { const e = { log: [], start: () => { e.running = true; }, stop: () => { e.running = false; }, resize() {}, warmUp: async () => { e.log.push('warm'); }, tick: (dt) => e.log.push(dt), dispose: () => { e.gone = true; } }; return e; };
function put(o = {}, env = {}) {
  Object.assign(page, { gl: 'A GPU', reduce: false, connection: {} }, env); observers.length = 0;
  const host = new El('div'), e = engine(), got = {}; host.append(new El('img'));
  const h = embedScene(host, { scene: async () => ({ default: async (ctx) => { got.ctx = ctx; return { engine: e, setMotion: (on) => { got.motion = on; } }; } }), label: 'a car', ...o });
  const come = (near, on = true) => observers.filter((x) => x.cls === 'i' && x.live && !x.off && x.near === near).forEach((x) => x.fn([{ isIntersecting: on }]));
  return { host, e, h, got, come, button: () => host.children.find((c) => c.tag === 'button') };
}
let n = 0; const test = async (what, fn) => { await fn(); n++; console.log(`PASS  ${what}`); };
console.warn = () => {};

await test('the picture first; the scene once the host is near; the loop only on screen', async () => {
  const t = put(); assert.equal(t.h.state, 'poster'); await settle(); assert.equal(t.got.ctx, undefined, 'nothing loaded far from the screen');
  t.come(true); await settle(); assert.equal(t.h.state, 'live'); assert.equal(await t.h.ready, 'live'); assert.deepEqual(t.e.log, ['warm']); assert.ok(!t.e.running, 'near is not on screen');
  t.come(false); assert.ok(t.e.running); t.come(false, false); assert.ok(!t.e.running);
  const layer = t.host.children[1]; assert.equal(layer.attrs.role, 'img'); assert.equal(layer.attrs['aria-label'], 'a car'); assert.equal(t.host.children[0].tag, 'img', 'the picture is still there');
  assert.ok(t.host.children[0].classList.contains('vibe-embed-picture'), 'and hidden under the scene: a see-through canvas would show both');
  t.e.onContextLost(); assert.equal(t.h.state, 'failed'); assert.ok(!t.host.children[0].classList.contains('vibe-embed-picture'), 'and back when the scene is lost');
});
await test('the button pauses and plays', async () => {
  const t = put(); t.come(false); t.come(true); await settle(); assert.equal(t.button().textContent, 'Pause');
  t.button().on.click(); assert.equal(t.h.state, 'paused'); assert.ok(!t.e.running); assert.equal(t.button().textContent, 'Play');
  t.button().on.click(); await settle(); assert.equal(t.h.state, 'live'); assert.ok(t.e.running);
});
await test('"Loading" shows only to someone who asked', async () => {
  for (const start of ['visible', 'click']) {
    let shown = null; const t = put({ start, onState: (s) => { if (s === 'loading') shown = !t.button().hidden; } });
    t.come(true); await settle(); if (start === 'click') { t.button().on.click(); await settle(); }
    assert.equal(t.h.state, 'live'); assert.equal(shown, start === 'click');
  }
});
await test('reduced motion: drawn once and still, until the visitor presses Play', async () => {
  const t = put({}, { reduce: true }); t.come(false); t.come(true); await settle();
  assert.equal(t.h.state, 'still'); assert.ok(!t.e.running); assert.equal(t.got.ctx.still, true); await t.h.play(); assert.ok(t.e.running); assert.equal(t.got.motion, true);
});
await test("start: 'click', data saver and 2G wait for the button", async () => {
  for (const [o, env, state] of [[{ start: 'click' }, {}, 'poster'], [{}, { connection: { saveData: true } }, 'skipped'], [{}, { connection: { effectiveType: '2g' } }, 'skipped']]) {
    const t = put(o, env); t.come(false); t.come(true); await settle(); assert.equal(t.h.state, state); assert.equal(t.got.ctx, undefined); assert.equal(t.button().hidden, false); assert.equal(t.button().textContent, 'View in 3D');
    t.button().on.click(); await settle(); assert.equal(t.h.state, 'live');
  }
});
await test('no WebGL2, a processor that draws, a failed download, an exception: the picture stays, no button', async () => {
  for (const [o, env, state] of [[{}, { gl: null }, 'skipped'], [{}, { gl: 'SwiftShader' }, 'skipped'], [{ scene: async () => { throw new Error('404'); } }, {}, 'failed'], [{ scene: async () => ({ default: () => ({}) }) }, {}, 'failed'], [{ scene: async () => ({}) }, {}, 'failed']]) {
    const t = put(o, env); t.come(true); await settle(); assert.equal(t.h.state, state); assert.ok(t.h.reason); assert.equal(t.h.scene, null); assert.deepEqual(t.host.children.map((c) => c.tag), ['img', 'button', 'p']); assert.equal(t.button().hidden, true);
  }
});
await test('pressed, and there will be no 3D: it says so; not pressed: silence', async () => {
  for (const [o, env, words] of [[{ start: 'click' }, { gl: null }, /cannot show/], [{ start: 'click', scene: async () => { throw new Error('404'); } }, {}, /Reload/]]) {
    const t = put(o, env); t.button().on.click(); await settle(); const note = t.host.children.find((c) => c.tag === 'p'); assert.match(note.textContent, words); assert.equal(t.button().hidden, true);
  }
  const quiet = put({}, { gl: null }); quiet.come(true); await settle(); assert.ok(!quiet.host.children.find((c) => c.tag === 'p').textContent);
});
await test('onState never runs before embedScene has returned, and gets the handle', async () => {
  const seen = []; let h = null; const t = put({ start: 'click', onState: (s, why, given) => { seen.push([s, given === h]); } }); h = t.h; assert.equal(seen.length, 0); await tick(); assert.deepEqual(seen, [['poster', true]]);
});
await test('disposed while loading: the scene is thrown away', async () => {
  const t = put(); t.come(true); await tick(); t.h.dispose(); await settle(); assert.equal(t.h.state, 'disposed'); assert.equal(t.h.scene, null); assert.deepEqual(t.host.children.map((c) => c.tag), ['img']);
});
await test('a wrong call says what is wrong', () => {
  assert.throws(() => embedScene(null, {}), /element/); assert.throws(() => embedScene(new El('div'), { scene: 'x' }), /import/); assert.throws(() => embedScene(new El('div'), { scene: () => {} }), /label/);
});
await test('step() runs exactly the time asked for, stops the loop, and state() adds the page\'s own values', () => {
  let time = 0, ticks = 0, drawn = 0, running = true; const game = { x: 0 };
  const e = { renderer: { getContext: () => ({}), getSize: (v) => v, getPixelRatio: () => 1, info: { render: {} } }, scene: {}, camera: { position: { x: 0, y: 0, z: 0 }, quaternion: { x: 0, y: 0, z: 0, w: 1 }, matrixWorld: { elements: new Array(16).fill(0) }, getWorldDirection: (v) => v.set(0, 0, -1) }, stop: () => { running = false; }, start: () => { running = true; }, get frameCount() { return ticks; }, get time() { return time; }, renderFn: () => { drawn++; },
    tick(dt) { ticks++; time += dt; game.x += dt; this.renderFn?.(); } };
  const h = createBenchHarness(e, { name: 't', state: () => ({ x: game.x }), keys: { go: 'KeyW' }, reset: () => { game.x = 0; } });
  const s = h.step(2); assert.ok(Math.abs(s.x - 2) < 1e-9, `x ${s.x}`); assert.equal(ticks, 120); assert.equal(running, false); assert.equal(drawn, 1, 'only the last tick is drawn');
  h.step(0.5, { draw: 'none' }); assert.equal(drawn, 1); h.step(0.5, { draw: 'all' }); assert.equal(drawn, 31);
  h.reset(); assert.equal(h.state().x, 0); assert.deepEqual(h.keys, { go: 'KeyW' }); assert.equal(h.hasState, true);
});
console.log(`all ${n} checks passed`);
