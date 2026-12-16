// Four fresh starts from a production build. Check the car, route, download and clock. Report the actual engine
// frame rate with traffic during the first eight seconds of acceleration. Run under gpu-run.sh quiet.sh.
//   node tools/checks/pilot-drive.mjs [dist]
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { serveStatic, launchChrome, watchErrors, loadSample, pageTotals } from './lib.mjs';

const budgets = JSON.parse(fs.readFileSync('bench/budgets.json', 'utf8')).views;
const dist = path.resolve(process.argv[2] || 'dist');
assert.ok(fs.existsSync(path.join(dist, 'atlanta-drive/index.html')), 'Run npm run build first');
const server = await serveStatic(dist);
const browser = await launchChrome();

function state() {
  const { game: g, engine } = window.__sample, p = g.player.vc.position, o = g.world.offset;
  return {
    x: p.x + o.x, z: p.z + o.z, clock: g.clock.running, hour: g.world.atmo.hours,
    tier: g.Q.tier, viaduct: g.world.net.viaduct, target: engine.targetFps,
    player: performance.getEntriesByType('resource').some((e) => e.name.endsWith('/player.glb')),
    volume: !!g.world.lightVolume,
  };
}

async function drive(tier, query, start) {
  const desktop = tier === 'desktop', budget = budgets[desktop ? 'atlanta-drive' : 'atlanta-drive-mobile'];
  const [width, height] = budget.size.split('x').map(Number);
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  try {
    await page.addInitScript(() => performance.setResourceTimingBufferSize(20000));
    const errors = watchErrors(page), url = `${server.base}/atlanta-drive/?${query}&quality=${tier}&autostart=1&fps=30`;
    const session = await loadSample(page, url, errors);
    assert.equal(session.status, 'ready', session.note);
    const { assetMB } = await page.evaluate(pageTotals);
    await page.waitForTimeout(1200);
    const a = await page.evaluate(state);
    await page.keyboard.down('w');
    const fps = await page.evaluate(async () => {
      const e = window.__sample.engine, start = performance.now(), first = e.frameCount;
      await new Promise((ok) => setTimeout(ok, 8000));
      return (e.frameCount - first) * 1000 / (performance.now() - start);
    });
    await page.keyboard.up('w');
    const b = await page.evaluate(state), travel = Math.hypot(b.x - a.x, b.z - a.z);
    const sun = await page.evaluate(() => {
      const g = window.__sample.game;
      return ['morning', 'noon', 'golden', 'dusk', 'night'].map((t) => {
        g.setHour(t);
        return Math.round(g.world.atmo.sunEl * 180 / Math.PI);
      });
    });
    console.log(tier, query, `${assetMB.toFixed(3)} MiB, ${travel.toFixed(1)} m, ${fps.toFixed(2)} fps at ${width}x${height}`);
    assert.deepEqual(errors, []);
    assert.equal(a.tier, tier);
    assert.equal(a.target, 30);
    assert.equal(a.player, desktop);
    assert.ok(a.viaduct && !a.volume && a.clock && a.hour !== b.hour, 'Check pilot flags and clock');
    assert.ok(Math.hypot(a.x - start[0], a.z - start[1]) < 2 && travel > 5, 'Check spawn and driving');
    assert.ok(assetMB > 0 && assetMB <= budget.assetMB, 'First download outside budget');
    assert.deepEqual(sun, [25, 46, 4, -4, -30]);
  } finally { await page.close(); }
}

try {
  for (const tier of ['mobile', 'desktop']) {
    await drive(tier, 'pilot', [265.6, 118]);
    await drive(tier, 'pilot=highway', [943.6, 17.1]);
  }
} finally {
  await browser.close();
  server.close();
}
