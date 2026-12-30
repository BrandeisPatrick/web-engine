// node docs/drives/check-drives.mjs [id ...] [--small] [--capture=dir] [--every=180] [--via=gallery|card|map]
import { chromium } from 'playwright';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { headlessArgs, pageTotals, parseArgs, startVite, watchErrors } from '../../test/browser/playwright.config.mjs';
import { drives } from '../../samples/shared/drives/catalog.js';
import { pilot } from './pilot.mjs';
import { launch } from './launch.mjs';

const args = parseArgs(), budget = JSON.parse(readFileSync(new URL('../../bench/budgets.json', import.meta.url))).views;
const selected = args._.length ? args._.map(id => drives.find(d => d.id === id)) : drives;
if (selected.some(d => !d)) throw new Error('Unknown drive id');
const every = Number(args.every || 180), idleLimit = 90 * 30; // allow a long traffic signal cycle
if (!Number.isSafeInteger(every) || every < 1) throw new Error('--every must be a positive frame count');
const server = process.env.VITE_URL ? { base: process.env.VITE_URL, close() {} } : await startVite();
const renderer = process.env.EGL_PLATFORM === 'surfaceless'
  ? ['--use-gl=angle', '--use-angle=gl-egl', '--ozone-platform=headless', '--ignore-gpu-blocklist', '--enable-precise-memory-info']
  : headlessArgs;
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: [...renderer, '--js-flags=--expose-gc'] });
  for (const d of selected) {
    const t = Date.now(), limit = budget[d.city.page + '-mobile'];
    const [width, height] = (args.size || limit.size).split('x').map(Number);
    const page = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true,
      ...(args.small && { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1' }) });
    const errors = watchErrors(page);
    page.on('pageerror', e => console.error(e.message));
    page.on('console', m => { if (m.type() === 'error') console.error(m.text().slice(0, 600)); });
    const log = (...a) => console.log(d.id, Math.round((Date.now() - t) / 1000) + 's', ...a);
    const prefix = args.capture ? args.capture + '/' + d.id : null;
    if (prefix) mkdirSync(prefix, { recursive: true });
    try {
      await page.addInitScript(() => performance.setResourceTimingBufferSize(20000));
      const q = 'quality=mobile&phone' + (args.car ? '&car=' + args.car : '');
      if (args.direct) await page.goto(server.base + '/' + d.city.page + '/?' + q + '&drive=' + d.id + '&autostart=1', { timeout: 120000 });
      else await launch(page, server.base + '/dev/drives/?' + q, d, { via: args.via, prefix, log });
      log('loading', page.url());
      await page.waitForFunction(() => window.__sample?.ready || document.body.textContent.includes('Failed to start:'), null, { timeout: 720000 });
      if (!(await page.evaluate(() => window.__sample?.ready))) throw new Error((await page.locator('body').innerText()).slice(0, 300));
      const setup = await page.evaluate(pilot, { every, idleLimit, capture: !!prefix, profile: !!args.profile }), stats = [];
      setup.via = args.direct ? 'direct' : args.via || 'gallery';
      log('ready', JSON.stringify(setup));
      if (d.id === 'nyc-bridges' && !setup.turnLights[0]) throw new Error('Missing traffic light at Adams and Tillary');
      let state;
      do {
        const { picture, ...s } = await page.evaluate(() => window.driveStep());
        stats.push(s);
        if (prefix && picture) writeFileSync(prefix + '/' + String(s.s).padStart(5, '0') + '.webp', Buffer.from(picture.split(',')[1], 'base64'));
        if (args.verbose || Math.floor(s.s / 500) !== Math.floor((state?.s ?? -1) / 500)) log(s.s, s.progress, s.speed, s.calls, s.tris, 'impact', s.impact.toFixed(1));
        if (args.profile && s.tris > (state?.triangles || 0)) log('Peak by material', JSON.stringify(s.byMaterial));
        state = s;
      } while (!state.finished && state.stuck < idleLimit && state.frames < setup.length * 9);
      const totals = await page.evaluate(pageTotals);
      if (prefix) writeFileSync(prefix + '/stats.json', JSON.stringify({ setup, stats, totals, errors }, null, 2));
      const failures = [];
      if (args.car && setup.car !== args.car) failures.push('wrong car');
      if (errors.length) failures.push(...errors);
      if (!state.finished) failures.push('incomplete');
      if (state.physicsSteps !== state.frames * 4) failures.push('expected four physics steps per frame');
      if (state.propSteps !== state.physicsSteps * setup.propSystems) failures.push('missing loose object checks');
      if (state.propImpact > 0) failures.push('loose object impact at ' + state.propImpact.toFixed(3) + ' m/s');
      if (state.impact > 0) failures.push('impact at ' + state.impact.toFixed(3) + ' m/s');
      if (state.maxAway > 9) failures.push('left route');
      for (const key of ['drawCalls', 'triangles', 'heapMB', 'assetMB']) {
        const n = state[key] ?? totals[key];
        if (!(n > 0 && n <= limit[key])) failures.push(key + ': ' + n + ' > ' + limit[key]);
      }
      log(failures.length ? 'FAIL' : 'PASS', JSON.stringify({ ...state, ...totals, failures }));
      if (failures.length) process.exitCode = 1;
    } catch (e) {
      log('ERROR', (e.stack || e.message).slice(0, 1300));
      if (prefix) await page.screenshot({ path: prefix + '/error.jpg', timeout: 30000 }).catch(() => {});
      process.exitCode = 1;
    }
    finally { await page.close(); }
  }
} finally {
  await browser?.close();
  await server.close();
}
