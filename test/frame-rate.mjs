// The Engine's frame-rate cap (src/core/Engine.js, header "Frame rate"), on a stand-in engine (Engine.prototype, Node
// has no WebGL): 30 raises the substeps and keeps simulation time, 0 is uncapped; the pacing rule divides the refresh.
// Run: node test/frame-rate.mjs
import { Engine, tickPeriod } from '../src/core/Engine.js';
import { Clock } from '../src/core/Clock.js';
import { runSpareJobs, spareJob } from '../src/core/LoadJobs.js';
import { forcedFrameRate } from '../src/ui/shellState.js';

let failures = 0;
const results = [];
function check(name, ok, detail = '') {
  if (!ok) failures++;
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `   (${detail})` : ''}`);
}

function engine(fps) {
  const e = Object.create(Engine.prototype);
  Object.assign(e, { fixedDt: 1 / 120, maxSubsteps: 4, _subBase: 4, refreshRate: 60, clock: new Clock(), targetFps: 0, adaptive: false });
  e.setFrameRate(fps);
  return e;
}
{
  const e30 = engine(30), e0 = engine(0), s = engine('30');
  check('30 caps at 30 with 8 substeps', e30.frameRate === 30 && e30.targetFps === 30 && e30.maxSubsteps === 8, `${e30.targetFps} fps, ${e30.maxSubsteps}`);
  check('0 is uncapped with the base substeps', e0.frameRate === 0 && e0.targetFps === 0 && e0.maxSubsteps === 4);
  check('a string (?fps=) is read as a number; nonsense is uncapped', s.targetFps === 30 && engine('x').targetFps === 0 && engine(-5).targetFps === 0);
  e30.setFrameRate(0);
  check('back to uncapped: the base substeps again', e30.targetFps === 0 && e30.maxSubsteps === 4);
}
{
  const rates = [60, 100, 120, 144].map((hz) => `${hz} Hz: ${(1 / tickPeriod(hz, 30)).toFixed(1)}`);
  check('the cap divides the refresh', tickPeriod(120, 30) === 4 / 120 && tickPeriod(144, 30) === 5 / 144, rates.join(', '));
}
{
  check('?fps=30 and ?fps=0 force the cap; none in a browser not automated: the tier\'s', forcedFrameRate('?fps=30') === 30 && forcedFrameRate('?fps=0') === 0 && forcedFrameRate('') === null);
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
{
  // the load's spare jobs, worked off a few ms a frame: their time says nothing about the picture's cost
  const e = engine(0), seen = [];
  Object.assign(e, { systems: [], time: 0, frameCount: 0, _acc: 0, _spare: 0, adaptive: true, overlay: null, renderFn: () => {}, _adapt: (raw) => seen.push(Math.round(raw * 1000)),
    renderer: { info: { reset() {} } }, profiler: { frame: {}, frameBegin() {}, record() {}, begin() {}, end() {}, gpuBegin() {}, gpuEnd() {}, frameEnd() {} } });
  let left = 3; spareJob(() => { const t = performance.now(); while (performance.now() - t < 5); return --left > 0; }); // (three steps of 5 ms, one a frame at 0 ms)
  for (let i = 1; i <= 6; i++) { e.tick(0.02); e._spare = runSpareJobs(0); } // (as _frame does)
  check('spare jobs: the resolution is judged without their time', left === 0 && seen.length === 6 && seen.every((ms, i) => (i > 0 && i < 4 ? ms <= 15 : ms === 20)), `ms seen ${seen.join()}`);
}

console.log(results.join('\n'));
console.log(`\n${results.length - failures}/${results.length} frame-rate checks passed`);
if (failures) process.exit(1);
