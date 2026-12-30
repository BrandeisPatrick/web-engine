// CHROME=/path/to/chromium node docs/drives/check-highway.mjs [--from=atlanta] [--to=miami] [--drive=mia-ocean]
//   [--approach=atl-peachtree] [--fallback] [--full] [--extend] [--retry] [--reset] [--drop] [--touch] [--profile] [--capture=dir]
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { startVite, headlessArgs, watchErrors, parseArgs, pageTotals } from '../../test/browser/playwright.config.mjs';
import { highway, drives, roadCar } from '../../samples/shared/drives/catalog.js';
import { approach, checkInterstates } from './launch.mjs';

const args = parseArgs(), trip = highway(args.from || 'atlanta', args.to || 'miami');
assert.ok(trip, 'Use two different city ids');
if (args.reset) assert.ok(args.fallback && args.retry, 'Use --reset with --fallback --retry');
const server = process.env.VITE_URL ? { base: process.env.VITE_URL, close() {} } : await startVite();
const renderer = process.env.EGL_PLATFORM === 'surfaceless'
  ? ['--use-gl=angle', '--use-angle=gl-egl', '--ozone-platform=headless', '--ignore-gpu-blocklist'] : headlessArgs;
let browser, release;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROME || undefined,
    args: [...renderer, '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
  const [width, height] = (args.size || '960x540').split('x').map(Number);
  const page = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true,
    ...(args.small && { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1' }) });
  const errors = watchErrors(page), t = Date.now();
  await page.addInitScript(() => performance.setResourceTimingBufferSize(20000));
  const log = (...args) => console.log(Math.round((Date.now() - t) / 1000) + 's', ...args);
  page.on('pageerror', e => log(e.message));
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning' && /highway|traffic cars/.test(m.text())) log(m.text().slice(0, 450)); });
  if (args.capture) mkdirSync(args.capture, { recursive: true });
  const picture = name => args.capture && page.screenshot({ path: args.capture + '/' + name + '.jpg', quality: 93, timeout: 90000 });
  if (args.fallback) await page.addInitScript(() => { HTMLCanvasElement.prototype.transferControlToOffscreen = undefined; });
  if (args.extend) {
    // Hold the real page request open beyond the end of the planned
    // road. Nothing in the game knows that the delay is deliberate.
    assert.ok(!args.retry && !args.drop, 'Test a slow request separately from a failed one');
    const waiting = new Promise(resolve => { release = resolve; });
    await page.route('**/' + trip.to.page + '/?*', async route => {
      await waiting;
      await route.continue();
    }, { times: 1 });
  }
  // Playwright tries the most recently registered route first. After
  // simulated failures the last request always loads the real game.
  if (args.drop) {
    await page.route('**/' + trip.to.page + '/?*', request => request.fulfill({
      contentType: 'text/html', body: `<script>
        window.__sample = { ready: true, engine: { stop() {} } };
        new MutationObserver(() => { window.__sample.engine.contextLost = true; })
          .observe(parent.document.querySelector('#fade'), { attributes: true });
      </script>`,
    }), { times: 1 });
  }
  if (args.retry) {
    await page.route('**/' + trip.to.page + '/?*', request => request.fulfill({
      contentType: 'text/html', body: '<div class="ui-loading"><small>Failed to start: test</small></div>',
    }), { times: 1 });
  }
  await page.goto(server.base + '/dev/drives/?quality=mobile&phone&city=' + trip.from.id +
    (args.profile ? '&profile' : '') + (args.car ? '&car=' + args.car : ''));
  if (args.approach) await approach(page, trip, args, log, picture);
  else {
    await page.locator('#to').selectOption(trip.to.id);
    if (args.drive) await page.locator('#onward').selectOption(args.drive);
    await page.locator('#go').tap();
  }
  await page.waitForFunction(() => window.__highway?.s > 0, null, { timeout: 120000 });
  const state = () => page.evaluate(() => ({ ...window.__highway, trip: undefined }));
  log('Driving', await state());
  assert.deepEqual(await page.evaluate(() => [window.__highway.trip.from.id, window.__highway.trip.to.id]), [trip.from.id, trip.to.id]);
  if (args.approach) assert.equal(new URL(page.url()).searchParams.get('leaving'), args.approach);
  if (args.car) assert.equal((await state()).car, roadCar(args.car));
  async function hold(key, condition) {
    await page.keyboard.down(key);
    try {
      await page.waitForFunction(condition, null, { polling: 100, timeout: 180000 });
    } catch (e) {
      log('Control timeout', key, await state(), await page.evaluate(() => [document.activeElement?.tagName,
        document.hidden, document.querySelector('[data-key].down')?.dataset.key]));
      throw e;
    } finally { await page.keyboard.up(key); }
  }
  if (args.touch) {
    const touch = await page.context().newCDPSession(page);
    // The viewport is fixed for this trip. Check the hit targets once,
    // then send real touches without waiting for a layout query between
    // fingers while the destination is compiling its shaders.
    const controls = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-key]')].map(button => {
      const rect = button.getBoundingClientRect();
      const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
      if (document.elementFromPoint(x, y) !== button) throw new Error('Covered control ' + button.dataset.key);
      return [button.dataset.key, { x, y }];
    })));
    assert.deepEqual(Object.keys(controls).sort(), ['brake', 'gas', 'left', 'right']);
    const fingers = async (keys, condition) => {
      const points = keys.map((key, id) => ({ id, ...controls[key] }));
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points });
      try { await page.waitForFunction(condition, null, { polling: 100, timeout: 180000 }); }
      finally { await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
    };
    await page.locator('#cruise').tap();
    await page.waitForFunction(() => !window.__highway.cruise);
    await fingers(['brake'], () => window.__highway.speed < 12);
    await fingers(['right', 'gas'], () => window.__highway.x > 2.4 && window.__highway.speed > 16);
    await picture('highway');
    await fingers(['left', 'gas'], () => window.__highway.x < 1);
    await fingers(['gas'], () => window.__highway.speed > 30);
    await page.locator('#cruise').tap();
    await page.waitForFunction(() => window.__highway.cruise);
    await touch.detach();
  } else {
    await hold('d', () => window.__highway.x > 2.4);
    await picture('highway');
    await hold('a', () => window.__highway.x < 1);
    await hold('w', () => window.__highway.speed > 30);
  }
  log('Steering and throttle', await state());
  if (args.profile) {
    await page.waitForFunction(() => window.__highway.fps > 0, null, { timeout: 90000 });
    assert.match(await page.locator('#rate').innerText(), /[0-9]+\.[0-9] fps/);
  } else assert.ok(!await page.locator('#rate').isVisible());
  if (args.extend) {
    await page.waitForFunction(() => window.__highway.waiting, null, { timeout: 700000 });
    const at = await state();
    assert.ok(at.s >= trip.length && !at.ready && !at.finished);
    assert.equal(await page.locator('#exit').isVisible(), false);
    assert.match(await page.locator('#status').textContent(), /Stay on the highway/);
    await hold('d', () => window.__highway.x > 2.4);
    await hold('a', () => window.__highway.x < 1);
    assert.ok((await state()).s > at.s);
    await picture('extended');
    log('Steered beyond the planned exit while waiting for the destination');
    release();
  }
  if (args.retry) {
    await page.locator('#failure').waitFor({ state: 'visible', timeout: 90000 });
    if (args.reset) {
      // While the destination is unavailable, lose the real highway
      // context. Keep the same car and traffic on a replacement canvas.
      const previous = await page.locator('#view').elementHandle();
      const before = await previous.evaluate(canvas => {
        const reset = canvas.getContext('webgl2').getExtension('WEBGL_lose_context');
        if (!reset) throw new Error('WEBGL_lose_context unavailable');
        const s = window.__highway.s;
        reset.loseContext();
        return s;
      });
      await previous.waitForElementState('hidden', { timeout: 90000 });
      await previous.dispose();
      await page.waitForFunction(s => window.__highway.s !== s, before, { timeout: 90000 });
      assert.ok((await state()).s > before, 'The car kept its progress across the graphics reset');
      await page.waitForFunction(s => window.__highway.s > s + 20, before, { timeout: 90000 });
      assert.ok(await page.evaluate(() => !document.querySelector('#view').getContext('webgl2').isContextLost()));
      log('Highway resumed on a new canvas');
    }
    await page.locator('#retry').tap();
    assert.equal(await page.locator('#failure').isVisible(), false);
  }
  if (args.drop) {
    await page.locator('#exit').tap({ timeout: 90000 });
    await page.locator('#failure').waitFor({ state: 'visible', timeout: 90000 });
    const lost = await state();
    assert.ok(!lost.ready && !lost.entered);
    await page.waitForFunction(s => window.__highway.s > s + 15, lost.s, { timeout: 90000 });
    assert.equal((await state()).exit, Infinity);
    await picture('recovered');
    log('Recovered from context loss at the exit');
    await page.locator('#retry').tap();
  }
  const report = setInterval(async () => {
    try {
      log('Progress', await page.evaluate(() => {
        const city = document.querySelector('#arrival')?.contentDocument;
        return [Math.round(window.__highway.s), window.__highway.progress, city?.visibilityState,
          city?.querySelector('.ui-loading small')?.textContent, city?.querySelector('progress')?.value];
      }));
    } catch { /* During navigation */ }
  }, 45000);
  try {
    await page.waitForFunction(() => window.__highway.ready || !document.getElementById('failure')?.hidden, null, { timeout: 800000 });
  } finally { clearInterval(report); }
  const loaded = await state();
  assert.ok(loaded.ready, 'The destination must reach its actual ready state');
  assert.ok(loaded.s > 1, 'The car moved while the next city loaded');
  if (args.fallback) assert.equal(loaded.threaded, false);
  log('City ready', loaded);
  await picture('exit-ready');
  if (!args.full && await page.locator('#exit').isVisible()) {
    // A very late load can leave just a few seconds to tap this button.
    // The automatic exit may win while a screenshot is being read back.
    try {
      if (args.touch) await page.locator('#exit').tap({ timeout: 30000 });
      else await page.keyboard.press('e');
      assert.ok(!await page.locator('#exit').isVisible(), 'The early exit was accepted');
    }
    catch (e) { if (!(await state()).entered) throw e; }
  }
  await page.waitForFunction(() => window.__highway.entered, null, { timeout: 1000000 });
  const [arrival] = page.mainFrame().childFrames();
  assert.ok(arrival);
  assert.equal(page.url(), arrival.url());
  assert.equal(page.frames().length, 2);
  assert.equal(await page.locator('main#highway').count(), 0);
  const limits = JSON.parse(readFileSync(new URL('../../bench/budgets.json', import.meta.url))).views[trip.to.page + '-mobile'];
  const { drawCalls, triangles, s, finished } = await state();
  assert.ok(finished);
  if (args.full) assert.ok(s >= trip.length, 'Reached the end of the highway');
  log('Travelled', Math.round(s), 'm');
  log('Highway peaks', { drawCalls, triangles });
  assert.ok(drawCalls > 0 && drawCalls <= limits.drawCalls);
  assert.ok(triangles > 0 && triangles <= limits.triangles);
  assert.equal(await arrival.evaluate(() => window.__sample.game.city.name), trip.to.page);
  assert.equal(await arrival.evaluate(() => window.__sample.game.player.def.id), loaded.car);
  assert.equal(await arrival.evaluate(() => window.__sample.game.drives.active?.id), args.drive);
  await page.keyboard.down('w');
  await arrival.waitForFunction(() => window.__sample.game.player.vc.speed > 3 && window.__sample.game.input.throttle > .05,
    null, { timeout: 120000 });
  await page.keyboard.up('w');
  await arrival.evaluate(() => window.__sample.engine.stop());
  if (args.profile) assert.match(await arrival.evaluate(() => window.__sample.game.hud.fps.textContent), /\d+ fps/);
  const totals = await arrival.evaluate(pageTotals);
  log('Destination resources', totals);
  for (const key of ['heapMB', 'assetMB']) assert.ok(totals[key] > 0 && totals[key] <= limits[key], key);
  log('Arrived', await arrival.evaluate(() => [window.__sample.game.shell.state, window.__sample.game.player.vc.speed, location.href]));
  await picture('city');
  await page.keyboard.press('m');
  const menu = arrival.locator('.metro-directions');
  await menu.waitFor({ state: 'visible', timeout: 90000 });
  const names = await menu.locator('select option').allTextContents(), local = drives.filter(d => d.city.id === trip.to.id);
  assert.deepEqual(names.slice(0, local.length), local.map(d => d.name));
  assert.equal(names.slice(local.length, local.length + 3).filter(n => n.startsWith('I-')).length, 3);
  assert.deepEqual(names.slice(local.length + 3, drives.length + 3),
    drives.filter(d => d.city.id !== trip.to.id).map(d => d.city.name + ' · ' + d.name));
  await checkInterstates(arrival, trip.to, picture);
  const choose = async index => {
    const select = menu.locator('select');
    if (await select.isVisible()) await select.selectOption({ index });
    else await menu.locator('.metro-stop').nth(index).tap();
  };
  await choose(local.findIndex(d => d.id !== args.drive));
  await picture('map');
  const route = menu.getByRole('button', { name: 'Route', exact: true });
  assert.equal(await route.isEnabled(), true);
  await route.tap();
  await page.keyboard.press('m');
  assert.ok(await menu.getByRole('button', { name: 'End route', exact: true }).isVisible());
  await choose(local.length + 3);
  await menu.getByRole('button', { name: 'Take highway' }).tap();
  await page.waitForURL('**/dev/highway/**', { timeout: 120000 });
  await page.waitForFunction(() => window.__highway?.s > 0, null, { timeout: 120000 });
  assert.equal(await page.evaluate(() => window.__highway.trip.from.id), trip.to.id);
  if (args.drive) assert.equal(new URL(page.url()).searchParams.get('leaving'), args.drive);
  assert.ok(await page.evaluate(() => window.__highway.drive));
  assert.ok(page.frames().length <= 2, 'A new highway must replace the old frame');
  assert.deepEqual(errors, []);
  if (args.capture) {
    const report = { from: trip.from.id, to: trip.to.id, road: 'I-' + trip.number,
      car: loaded.car, approach: args.approach, drive: args.drive, length: trip.length, atReady: loaded.s,
      travelled: s, threaded: loaded.threaded, automatic: !!args.full, touch: !!args.touch,
      retry: !!args.retry, reset: !!args.reset, drop: !!args.drop, profile: !!args.profile, extend: !!args.extend,
      drawCalls, triangles, totals,
      nextDeparture: true, errors };
    writeFileSync(args.capture + '/trip.json', JSON.stringify(report, null, 2) + '\n');
  }
  log('PASS', trip.from.name, 'to', trip.to.name, 'and departure on a second trip');
} finally {
  release?.();
  await browser?.close();
  await server.close();
}
