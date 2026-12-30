// Player-facing routes into a drive. Reuse the same pilot and reporting
// regardless of which page launched the run.
import assert from 'node:assert/strict';
import { drives, cities, exit, highwayCarNote } from '../../samples/shared/drives/catalog.js';
import { road } from '../../samples/shared/drives/road.js';
import { pilot } from './pilot.mjs';

// Start on the city street that leads to the interstate. Drive until the
// map detects arrival and navigates to the highway on its own.
export async function approach(page, trip, args, log, capture) {
  const d = drives.find(d => d.city === trip.from && d.id === args.approach);
  assert.ok(d, 'Choose an approach in the departure city');
  const gate = road(d.points).nearest(exit(trip.from.id, trip.to.id));
  assert.ok(gate.away < 2, 'The exit must lie on this road');
  await page.locator('[data-drive="' + d.id + '"]').tap();
  await page.waitForFunction(() => window.__sample?.ready, null, { timeout: 900000 });
  await page.evaluate(pilot, { every: 30 });
  await page.keyboard.press('m');
  const menu = page.locator('.metro-directions');
  await page.locator('.trip-map-toggle').tap();
  await page.locator('#hub-' + trip.to.id).tap();
  if (args.drive) {
    const drive = drives.find(d => d.id === args.drive && d.city === trip.to);
    assert.ok(drive, 'Choose a drive in the destination city');
    const label = trip.to.name + ' · ' + drive.name;
    if (await menu.locator('select').isVisible()) await menu.locator('select').selectOption({ label });
    else await menu.getByRole('button', { name: label, exact: true }).tap();
  }
  await capture('departure');
  await page.locator('.trip-map-toggle').tap();
  await capture('street');
  await menu.getByRole('button', { name: 'Route', exact: true }).tap();
  let s = 0;
  while (s < gate.s && !page.url().includes('/dev/highway/')) {
    let state;
    try { state = await page.evaluate(() => window.driveStep()); }
    catch (error) {
      if (!/context was destroyed|Cannot find context/.test(error.message)) throw error;
      break;
    }
    assert.ok(state.stuck < 2700 && state.frames < d.length * 9);
    assert.equal(state.hits.length, 0);
    s = state.s;
  }
  await page.waitForURL('**/dev/highway/**', { timeout: 90000 });
  assert.ok(s >= gate.s - 52, 'The pilot reached the local highway exit');
  log('Drove to the exit', d.id, s, 'm');
}

export async function checkInterstates(page, city, capture) {
  const network = page.locator('.trip-network');
  const notice = highwayCarNote(await page.evaluate(() => window.__sample.game.player.def.id));
  await page.getByRole('button', { name: 'All cities', exact: true }).tap();
  await network.waitFor({ state: 'visible' });
  for (const other of cities) if (other !== city) {
    const hub = network.locator('#hub-' + other.id);
    await hub.tap();
    assert.equal(await hub.getAttribute('aria-pressed'), 'true');
    assert.equal(await network.locator('#roads .selected').count(), 1);
    assert.ok((await network.getByRole('status').textContent()).includes(city.name + ' → ' + other.name));
    if (notice) {
      assert.ok((await network.getByRole('status').textContent()).includes(notice));
      assert.equal(await page.locator('.metro-foot .trip-car-note').textContent(), notice);
    } else assert.equal(await page.locator('.metro-foot .trip-car-note').count(), 0);
    assert.ok((await page.locator('.metro-directions option:checked').textContent()).endsWith(' · ' + other.name));
    assert.ok(await page.getByRole('button', { name: 'Take highway', exact: true }).isVisible());
  }
  await capture('interstates');
  await network.locator('#hub-' + city.id).tap();
  assert.ok(await network.isHidden());
}

export async function launch(page, gallery, drive, { via = 'gallery', prefix, log }) {
  const { city, id } = drive;
  const local = drives.filter(d => d.city === city);
  const capture = name => prefix && page.screenshot({ path: prefix + '/' + name + '.jpg', quality: 92, timeout: 90000 });
  await page.goto(gallery, { timeout: 120000 });
  if (via === 'gallery') {
    const poster = page.locator('[data-drive="' + id + '"]');
    await poster.tap();
  } else {
    assert.ok(['card', 'map'].includes(via), 'Choose gallery, card or map');
    await page.locator('#free').selectOption(city.id);
    await page.waitForURL(u => u.pathname === '/' + city.page + '/' && u.searchParams.has('drives'), { timeout: 120000 });
    log('launching from', via, page.url());
    await page.waitForFunction(() => window.__sample?.ready || document.body.textContent.includes('Failed to start:'), null, { timeout: 720000 });
    const setup = await page.evaluate(() => {
      const { engine, game } = window.__sample;
      engine.stop();
      return { state: game.shell.state, car: game.player.def.id, cards: game.cars.length };
    });
    assert.equal(setup.state, 'title');
    assert.ok(setup.cards >= 2);
    const start = page.locator('.ui-shell-card:has(.trip-row)');
    const select = start.locator('select[aria-label="Drive"]');
    const ids = await select.evaluate(el => Array.from(el.options, o => o.value));
    assert.deepEqual(ids, ['', ...local.map(d => d.id), ...cities.filter(c => c !== city).map(c => 'exit-' + c.id)]);
    const notice = highwayCarNote(setup.car);
    if (notice) {
      const labels = await select.locator('option[value^="exit-"]').allTextContents();
      assert.ok(labels.every(text => text.includes(notice)));
    }
    assert.equal(await start.locator('.city-car[aria-checked=true]').getAttribute('data-car'), setup.car);
    assert.equal(await start.getByRole('link', { name: 'All drives' }).isVisible(), true);
    await capture('start');
    if (via === 'card') {
      await select.selectOption(id);
    } else {
      await start.getByRole('button', { name: 'Play', exact: true }).tap();
      const menu = page.locator('.metro-directions');
      const button = name => menu.getByRole('button', { name, exact: true });
      await page.keyboard.press('m');
      await menu.waitFor({ state: 'visible' });
      const options = menu.getByRole('combobox', { name: 'Destination' });
      const names = await menu.locator('select option').allTextContents();
      assert.deepEqual(names.slice(0, local.length), local.map(d => d.name));
      assert.equal(names.slice(local.length, local.length + 3).filter(n => n.startsWith('I-')).length, 3);
      await checkInterstates(page, city, capture);
      // On wide screens there is a list, on phones a native select.
      const choose = async index => {
        if (await options.isVisible()) await options.selectOption({ index });
        else await menu.locator('.metro-stop').nth(index).tap();
      };
      await choose(local.indexOf(drive));
      await button('City streets').tap();
      assert.ok(await button('Route').isEnabled(), 'Drive must be reachable by city streets');
      await button('Fastest').tap();
      assert.ok(await button('Route').isEnabled(), 'Drive must be reachable by the fastest route');
      await capture('map');
      await button('Route').tap();
      await menu.waitFor({ state: 'hidden' });
      await page.keyboard.press('m');
      await button('End route').tap();
      await page.keyboard.press('m');
      await button('Start drive').tap();
    }
  }
  await page.waitForURL(u => u.pathname === '/' + city.page + '/' && u.searchParams.get('drive') === id, { timeout: 120000 });
}
