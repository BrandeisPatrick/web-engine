// Atlanta's touch map, route changes and recovery at a grade separation.
// node test/browser/atlanta-city.mjs [--all]  (--all visits every destination)
import assert from 'node:assert/strict';
import { parseArgs, startVite, launchChrome, loadSample, resolvePage, watchErrors } from './playwright.config.mjs';

const args = parseArgs(), vite = await startVite(), browser = await launchChrome();
try {
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  const errors = watchErrors(page);
  const query = '?autostart=1&clock=0&quality=mobile&touch=1&notraffic=1';
  const session = await loadSample(page, vite.base + await resolvePage(vite, 'atlanta-drive') + query, errors);
  assert.equal(session.status, 'ready', session.note);

  const map = page.locator('.cmap'), select = map.locator('select');
  const open = async () => {
    await page.locator('.cmap-btn').tap();
    await select.waitFor({ state: 'visible' });
  };
  const apply = async (name) => {
    await map.getByRole('button', { name, exact: true }).tap();
    await map.waitFor({ state: 'hidden' });
  };
  const route = () => page.evaluate(() => window.__sample.game.hud.minimap.map.route);
  await open();
  const names = await select.locator('option').allTextContents();
  assert.equal(new Set(names).size, 27);
  await select.selectOption({ label: 'Stone Mountain' });
  await apply('Route');
  const express = await route();
  assert.ok(express.length > 3);
  await open();
  await map.getByRole('button', { name: 'City streets' }).tap();
  await apply('Update');
  const local = await route();
  assert.ok(local.length > 3);
  assert.notDeepEqual(local, express);
  await open();
  await apply('End route');
  assert.equal(await route(), null);
  console.log('PASS  add, change and cancel a route to Stone Mountain');

  for (const name of args.all ? names : ['Emory University', 'Stone Mountain', 'Buford Highway', 'Sandy Springs', 'Downtown']) {
    await open();
    await select.selectOption({ label: name });
    await apply('Start here');
    await page.waitForFunction((name) => {
      const g = window.__sample.game, car = g.player.vc, p = g.world.starts.find(s => s.name === name).p;
      return Math.hypot(car.position.x - p[0], car.position.z - p[1]) < 1 &&
        car.wheels.every(w => w.contact && w.tag === 'asphalt');
    }, name, { timeout: 10000 });
    console.log('PASS  four wheels on asphalt at', name);
  }

  // The first two probes are 6.2 m apart vertically. At the third, the outer lane
  // is nearer the centreline of the ramp overhead than the centre of the freeway.
  const samples = await page.evaluate(async () => {
    const h = window.__sample, { game: g, engine: e } = h, w = g.world, o = w.offset;
    e.stop();
    const x = 1034 - o.x, z = 46 - o.z;
    await w.streamer.prewarm({ x, z, y: 3, h: 3 }, { radius: 430 });
    const probe = () => {
      for (let i = 0; i < 18; i++) e.tick(1 / 30);
      const car = g.player.vc;
      return { street: g.street[0], y: car.position.y, paved: car.wheels.every(w => w.contact && w.tag === 'asphalt') };
    };
    const result = [];
    for (const [px, pz, level, heading] of [[x, z, -6.15, 0.535], [x, z, 0.05, 2.02], [1047.08 - o.x, 44.88 - o.z, -6.15, 0.535]]) {
      g.placeCar(px, pz, heading, level);
      g.rig.snap();
      await h.settle();
      const before = probe();
      g.resetCar();
      result.push({ level, pair: [before, probe()] });
    }
    return result;
  });
  for (const { level, pair } of samples) {
    for (const s of pair) {
      assert.match(s.street, level > 0 ? /^Andrew Young International Boulevard/ : /^Downtown Connector/);
      assert.ok(s.paved && Math.abs(s.y - level) < 0.4, JSON.stringify(s));
    }
  }
  assert.deepEqual(errors, []);
  console.log('PASS  Downtown Connector and Andrew Young Boulevard retain their street and elevation after recovery');
  await page.close();
} finally {
  await browser.close();
  await vite.close();
}
