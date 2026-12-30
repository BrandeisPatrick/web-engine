// node docs/drives/check-lightshow.mjs [--small] [--all-frames]
// Drive the normal Play button and physics on the dev page. Skip most draws on
// software renderers, keeping every input, simulation and chime update.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { headlessArgs, pageTotals, startVite, watchErrors } from '../../test/browser/playwright.config.mjs';
import { readMetro } from '../../samples/atlanta-drive/tools/maps.mjs';

const budget = JSON.parse(readFileSync(new URL('../../bench/budgets.json', import.meta.url))).views['atlanta-drive-mobile'];
const [width, height] = budget.size.split('x').map(Number);
const small = process.argv.includes('--small');
const every = process.argv.includes('--all-frames') ? 1 : 60;
const roads = readMetro().roads.filter(r => r.n === 'Stone Mountain Park Loop');
const path = roads.find(r => r.p.some(([x]) => x > 11800)).p;
const server = process.env.VITE_URL ? { base: process.env.VITE_URL, close() {} } : await startVite();
// On Linux with Mesa, EGL can use llvmpipe when SwiftShader stalls compiling the city.
const renderer = process.env.EGL_PLATFORM === 'surfaceless'
  ? ['--use-gl=angle', '--use-angle=gl-egl', '--ozone-platform=headless', '--ignore-gpu-blocklist', '--enable-precise-memory-info']
  : headlessArgs;
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROME || undefined,
    args: [...renderer, '--js-flags=--expose-gc'] });
  const page = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true,
    ...(small && { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1' }) });
  const errors = watchErrors(page);
  await page.addInitScript(() => performance.setResourceTimingBufferSize(20000));
  await page.goto(server.base + '/atlanta-drive/?lightshow&quality=mobile&phone&car=pickup-crew', { timeout: 120000 });
  await page.waitForFunction(() => window.__sample?.ready, null, { timeout: 720000 });
  await page.evaluate(() => window.__sample.engine.stop());
  await page.getByRole('button', { name: 'Play', exact: true }).tap();
  const result = await page.evaluate(({ path, every }) => {
    const g = window.__sample.game, engine = g.engine, car = g.player.vc;
    engine.stop();
    if (g.shell.state !== 'playing' || !g.audio.ctx) throw new Error('Start tap did not unlock the game and audio');
    const centres = g.dress.lightShow.arches;
    const rings = [];
    // Each glass chime starts a fundamental and two overtones. Observe the
    // fundamental on the real audio graph without replacing the sound.
    const ctx = g.audio.ctx, oscillator = ctx.createOscillator.bind(ctx);
    ctx.createOscillator = () => {
      const node = oscillator(), start = node.start.bind(node);
      node.start = (...args) => {
        if ([523.25, 659.25, 784, 880, 1046.5].some(f => Math.abs(f - node.frequency.value) < .1)) {
          const a = centres[rings.length];
          rings.push(a ? Math.hypot(car.position.x - a.x, car.position.z - a.z) : Infinity);
        }
        return start(...args);
      };
      return node;
    };

    let s = 0;
    const line = path.map(([x, z], i) => {
      if (i) s += Math.hypot(x - path[i - 1][0], z - path[i - 1][1]);
      return { x: x - g.world.offset.x, z: z - g.world.offset.z, s };
    });
    const clamp = (n, lo, hi) => Math.max(lo, Math.min(n, hi));
    let at = 243;
    g.city.onInput = () => {
      // Nearest point along the road, then steer at the right lane 10 m ahead.
      const p = car.position;
      let best = Infinity;
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1], b = line[i], len = b.s - a.s;
        if (!len || b.s < at - 15 || a.s > at + 15) continue;
        const u = (b.x - a.x) / len, v = (b.z - a.z) / len;
        const t = clamp((p.x - a.x) * u + (p.z - a.z) * v, 0, len);
        const dist = Math.hypot(p.x - a.x - u * t, p.z - a.z - v * t);
        if (dist < best) { best = dist; at = a.s + t; }
      }
      const next = at + 10, i = line.findIndex(p => p.s > next), a = line[i - 1], b = line[i];
      const u = (b.x - a.x) / (b.s - a.s), v = (b.z - a.z) / (b.s - a.s);
      const dx = a.x + u * (next - a.s) - v * 1.65 - p.x, dz = a.z + v * (next - a.s) + u * 1.65 - p.z;
      const side = dx * Math.cos(car.heading) - dz * Math.sin(car.heading);
      const turn = 2 * (car.spec.axleRear - car.spec.axleFront) * side / (dx * dx + dz * dz);
      g.input.steer = clamp(turn / Math.max(.17, car.steerLimit), -1, 1);
      g.input.throttle = clamp(.04 + (35 / 3.6 - car.speed) * .44, 0, .65);
      g.input.brake = clamp((car.speed - 10) * .32, 0, 1);
    };
    const render = engine.renderFn, skip = () => {};
    let impact = 0, drawCalls = 0, triangles = 0, frames = 0;
    for (; frames < 2250 && at < 890; frames++) {
      engine.renderFn = frames % every === 0 ? render : skip;
      engine.tick(1 / 30);
      impact = Math.max(impact, car.impact);
      drawCalls = Math.max(drawCalls, g.renderer.info.render.calls);
      triangles = Math.max(triangles, g.renderer.info.render.triangles);
    }
    return { at, reach: g.S.atl.area.reach, frames, impact, rings, drawCalls, triangles };
  }, { path, every });
  const totals = await page.evaluate(pageTotals);
  console.log({ ...result, rings: result.rings.length, ...totals });
  assert.deepEqual(errors, []);
  assert.equal(result.reach, small ? 2100 : 4200);
  assert.ok(result.at >= 890 && result.impact < 3, 'clear the finale without a collision');
  assert.equal(result.rings.length, 27);
  assert.ok(result.rings.every(d => d < 5), 'one chime under each arch');
  for (const metric of ['drawCalls', 'triangles', 'heapMB', 'assetMB']) {
    const value = result[metric] ?? totals[metric];
    assert.ok(value > 0 && value <= budget[metric], metric + ' = ' + value);
  }
} finally {
  await browser?.close();
  await server.close();
}
