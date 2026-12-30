// node docs/drives/check-gallery.mjs [--capture=dir]
// No GPU needed. Check the actual links the controls generate before
// spending time loading the individual city maps.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { headlessArgs, parseArgs, startVite, watchErrors } from '../../test/browser/playwright.config.mjs';
import { cities, drives, highway } from '../../samples/shared/drives/catalog.js';

const args = parseArgs(), base = process.env.VITE_URL;
const server = base ? { base, close() {} } : await startVite();
let browser;
try {
  if (args.capture) mkdirSync(args.capture, { recursive: true });
  browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: headlessArgs });
  const page = await browser.newPage({ isMobile: true, hasTouch: true });
  const errors = watchErrors(page);
  const byId = id => page.locator('#' + id);
  const href = async anchor => new URL(await anchor.evaluate(node => node.href));
  await page.goto(server.base + '/dev/drives/?quality=mobile&phone&profile&car=pickup-crew');
  await byId('go').waitFor();
  assert.equal(await byId('vehicle').inputValue(), 'pickup-crew');
  for (const car of ['v8-coupe', 'crossover', 'saloon', 'pickup-crew']) {
    await byId('vehicle').selectOption(car);
    assert.equal((await href(byId('go'))).searchParams.get('car'), car);
    for (const city of cities) {
      const card = page.locator('[data-drive][data-city="' + city.id + '"]').first();
      assert.equal((await href(card)).searchParams.get('car'), car);
    }
  }
  assert.equal(await page.locator('[data-drive]').count(), drives.length);
  for (const d of drives) {
    const card = page.locator('[data-drive="' + d.id + '"]');
    const url = await href(card);
    assert.equal(url.pathname, '/' + d.city.page + '/');
    assert.equal(url.searchParams.get('drive'), d.id);
    assert.equal(url.searchParams.get('autostart'), '1');
    assert.equal(url.searchParams.get('car'), 'pickup-crew');
    assert.ok(url.searchParams.has('phone'));
    assert.ok(url.searchParams.has('profile'));
    const photo = await card.locator('img').evaluate(async img => {
      img.loading = 'eager';
      await img.decode();
      return { url: img.currentSrc, width: img.naturalWidth, height: img.naturalHeight };
    });
    assert.ok(new URL(photo.url).pathname.endsWith('/posters/' + d.id + '.webp'), d.id);
    assert.ok(photo.width >= 720 && photo.height >= 405 && photo.width * 9 === photo.height * 16, d.id);
  }
  for (const [width, height] of [[1350, 870], [810, 540], [390, 844], [320, 638]]) {
    await page.setViewportSize({ width, height });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(overflow <= 1, width + 'px gallery overflows by ' + overflow);
    if (args.capture) await page.screenshot({ path: args.capture + '/gallery-' + width + '.jpg', quality: 94, fullPage: true });
  }
  let count = 0;
  for (const from of cities) {
    await page.locator('[data-filter="' + from.id + '"]').tap();
    assert.deepEqual(await page.locator('[data-drive]:visible').evaluateAll(links => links.map(a => a.dataset.drive)),
      drives.filter(d => d.city === from).map(d => d.id));
    await byId('from').selectOption(from.id);
    for (const to of cities) if (from !== to) {
      await byId('hub-' + to.id).tap();
      assert.equal(await byId('to').inputValue(), to.id);
      assert.equal(await page.locator('#roads .selected').count(), 1);
      assert.ok((await byId('leg').textContent()).includes('I-' + highway(from.id, to.id).number));
      for (const d of [null, ...drives.filter(d => d.city === to)]) {
        await byId('onward').selectOption(d?.id ?? '');
        const url = await href(byId('go'));
        assert.equal(url.pathname, '/dev/highway/');
        assert.equal(url.searchParams.get('from'), from.id);
        assert.equal(url.searchParams.get('to'), to.id);
        assert.equal(url.searchParams.get('drive'), d?.id ?? null);
        assert.equal(url.searchParams.get('car'), 'pickup-crew');
        assert.ok(url.searchParams.has('profile'));
        count++;
      }
      await byId('swap').tap();
      assert.equal(await byId('from').inputValue(), to.id);
      assert.equal(await byId('to').inputValue(), from.id);
      assert.equal(await byId('onward').inputValue(), '');
      await byId('swap').tap();
    }
  }
  await page.locator('[data-filter=""]').tap();
  assert.equal(await page.locator('[data-drive]:visible').count(), drives.length);
  assert.deepEqual(errors, []);
  console.log('PASS', drives.length, 'poster links,', count, 'highway choices, four viewport sizes');
} finally {
  await browser?.close();
  await server.close();
}
