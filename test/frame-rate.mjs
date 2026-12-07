// The Engine's frame-rate mode (src/core/Engine.js, header "Frame rate"), on a stand-in engine (Engine.prototype, Node
// has no WebGL) fed tick intervals: 'auto' drops to 30 only after two bad 5 s windows on the lowest resolution step
// (never in the first 5 s, never on one bad window, never off the lowest step, never for a 144 Hz screen's 20.8 ms
// ticks under the 60 cap), remembers the drop for the session; 30 keeps simulation time (substeps raised).
// Run: node test/frame-rate.mjs
import { Engine, AUTO_FPS, tickPeriod } from '../src/core/Engine.js';
import { Clock } from '../src/core/Clock.js';

let failures = 0;
const results = [];
function check(name, ok, detail = '') {
  if (!ok) failures++;
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `   (${detail})` : ''}`);
}

const store = new Map();
globalThis.sessionStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) };

function engine(mode, { hz = 60, scales = [1, 0.87, 0.75], scale = 0.75, pr = 1 } = {}) {
  const e = Object.create(Engine.prototype);
  Object.assign(e, { fixedDt: 1 / 120, maxSubsteps: 4, _subBase: 4, refreshRate: hz, renderScales: scales, renderScale: scale,
    onRenderScale: () => {}, pixelRatio: pr, maxPR: 1, clock: new Clock(), targetFps: 0, adaptive: true });
  e._resetAdaptive();
  e.setFrameRate(mode);
  return e;
}
/** Feed `secs` of ticks; interval(t) in ms. Returns the time of the drop (s) or 0. */
function feed(e, secs, interval) {
  let t = 0;
  while (t < secs) {
    const ms = interval(t), dt = ms / 1000;
    t += dt; e.clock.advance(dt);
    if (e._fpsJudge && dt < 0.2) e._judgeFps(dt);
    if (e.targetFps === 30) return +t.toFixed(2);
  }
  return 0;
}
// a frame in `k` is late (two periods)
const heavy = (k, per = 1000 / 60) => { let i = 0; return () => (++i % k === 0 ? 2 * per : per); };

store.clear();
{
  const e = engine('auto');
  check('auto starts at 60, 4 substeps', e.targetFps === 60 && e.maxSubsteps === 4, `${e.targetFps} fps, ${e.maxSubsteps}`);
  check('auto: smooth 60 never drops', feed(e, 120, () => 1000 / 60) === 0);
}
{
  const e = engine('auto'), at = feed(e, 60, heavy(10)); // 10 % late on the lowest step
  check('auto: 10 % late on the lowest step drops within warm-up + 2 windows (+1 tick)', at > AUTO_FPS.warm + AUTO_FPS.window && at <= AUTO_FPS.warm + 2 * AUTO_FPS.window + 0.05, `dropped at ${at} s`);
  check('auto: the drop caps at 30 with 8 substeps and is remembered for the session', e.targetFps === 30 && e.maxSubsteps === 8 && store.get('vibe.fps.auto') === '30' && e.frameRateDroppedAt > 0, `${e.targetFps} fps, ${e.maxSubsteps} substeps`);
  const r = engine('auto');
  check('auto: a reload in the same session starts at 30, no judging', r.targetFps === 30 && r._fpsJudge === null && r.frameRateDroppedAt === -1);
  store.clear();
}
{
  check('auto: 10 % late but not on the lowest step does not drop', feed(engine('auto', { scale: 0.87 }), 60, heavy(10)) === 0);
  check('auto: 10 % late at pixel ratio 1.5 on the lowest scale does not drop', feed(engine('auto', { pr: 1.5 }), 60, heavy(10)) === 0);
  const held = engine('auto', { scale: 1 }); Object.assign(held, { _prDownHold: 30, _prFloor: 1 }); // a step down was undone: fewer pixels bought no time
  check('auto: 10 % late at full resolution while the ladder holds an undone step down drops', feed(held, 60, heavy(10)) > 0);
  store.clear();
  const off = engine('auto', { scale: 1 }); off.adaptive = false;
  check('auto: 10 % late with adaptive resolution off drops', feed(off, 60, heavy(10)) > 0);
  store.clear();
  check('auto: 4 % late does not drop', feed(engine('auto'), 120, heavy(25)) === 0);
  const lateOnce = (t) => (t > 10 && t < 15 && Math.floor(t * 60) % 5 === 0 ? 33.3 : 1000 / 60);
  check('auto: one bad window does not drop', feed(engine('auto'), 60, lateOnce) === 0);
  check('auto: the first 5 s are ignored (a start-up hitch)', feed(engine('auto'), 60, (t) => (t < AUTO_FPS.warm ? 50 : 1000 / 60)) === 0);
  check('auto: a 144 Hz screen under the 60 cap (20.8 ms ticks) does not drop', feed(engine('auto', { hz: 144 }), 60, () => 1000 / 48) === 0);
  check('60 and 30 never judge', engine(60)._fpsJudge === null && engine(30)._fpsJudge === null && engine(0).targetFps === 0);
}
{
  const rates = [60, 100, 120, 144].map((hz) => `${hz} Hz: ${(1 / tickPeriod(hz, 60)).toFixed(1)} / ${(1 / tickPeriod(hz, 30)).toFixed(1)}`);
  check('the cap divides the refresh (60 / 30)', tickPeriod(120, 60) === 2 / 120 && tickPeriod(144, 30) === 5 / 144, rates.join(', '));
}
{
  // 30: a whole second of simulation per second of ticks, with jitter (33.3 +- 4 ms) and an 80 ms hitch
  const e = engine(30), S = { n: 0, fixedUpdate() { this.n++; } };
  Object.assign(e, { systems: [S], time: 0, frameCount: 0, _acc: 0, adaptive: false, overlay: null, renderFn: () => {},
    renderer: { info: { reset() {} } }, profiler: { frame: {}, frameBegin() {}, record() {}, begin() {}, end() {}, gpuBegin() {}, gpuEnd() {}, frameEnd() {} } });
  let t = 0, i = 0;
  while (t < 10) { const ms = i === 100 ? 80 : 1000 / 30 + (i % 2 ? 4 : -4); i++; t += ms / 1000; e.tick(ms / 1000); }
  const sim = S.n * e.fixedDt;
  check('30: the simulation keeps real time (jitter and an 80 ms hitch)', Math.abs(sim - t) < 2 * e.fixedDt, `${sim.toFixed(3)} s simulated in ${t.toFixed(3)} s`);
}

console.log(results.join('\n'));
console.log(`\n${results.length - failures}/${results.length} frame-rate checks passed`);
if (failures) process.exit(1);
