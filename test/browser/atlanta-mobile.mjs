// Install Playwright WebKit, then node test/browser/atlanta-mobile.mjs
// Optional --url=<Atlanta entry> for the production artifact, --chrome for cross-engine checks.
import assert from 'node:assert/strict';
import { devices, webkit } from 'playwright';
import { parseArgs, startVite, launchChrome, watchErrors } from './playwright.config.mjs';

const args = parseArgs();
const query = '?start=northeast&time=17.99&car=v8-coupe&surface=wet';
const browser = args.chrome ? await launchChrome() : await webkit.launch();
const vite = args.url ? null : await startVite();
const url = (args.url || vite.base + '/atlanta-drive/') + query;
const tablet = { ...devices['iPad Pro 11 landscape'], viewport: { width: 1280, height: 788 },
  userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.2 Safari/605.1.15' };
const start = '.at-arrival-card.show .ui-shell-btn';

async function exercise(retry) {
  const page = await browser.newPage(retry ? devices['iPhone 15 Pro landscape'] : tablet);
  page.setDefaultTimeout(60000);
  const errors = watchErrors(page);
  page.on('console', m => {
    if (/\[TileStreamer\].*failed|\[MapWorld\].*failed|context lost/i.test(m.text())) errors.push(m.text());
  });
  const loads = [];
  page.on('load', () => loads.push(page.url()));
  await page.addInitScript(crash => {
    if (crash && !sessionStorage.getItem('simulatedCrash')) {
      sessionStorage.setItem('simulatedCrash', '1');
      localStorage.setItem('vibe.quality.atlanta', 'desktop');
      localStorage.setItem('vibe.boot:' + location.pathname, String(Date.now() - 5000));
    }
    document.addEventListener('webglcontextlost', () => console.error('context lost'), true);
  }, retry);
  const ready = async () => {
    await page.waitForFunction(() => window.__sample?.ready);
    await page.locator(start).waitFor();
    return page.evaluate(() => {
      const { Q, S, world: w, player, hud, renderer, input, params } = window.__sample.game;
      return { tier: Q.tier, crashed: Q.crashed, retry: S.atl.retry, dpr: renderer.getPixelRatio(),
        car: player.def.id, surface: params.get('surface'), time: w.atmo.hours, x: w.offset.x, z: w.offset.z,
        places: w.starts.length, overview: hud.minimap.data.roads.length, roads: w.data.roads.length,
        buildings: w.data.buildings.length, colliders: w.colliders.count, touch: input.touch?.visible,
        traffic: w.traffic?.count, layers: w.streamer.layers.map(l => l.name),
        resume: history.state?.atlantaDrive, route: params.get('to') };
    });
  };
  const play = async () => {
    await page.locator(start).tap();
    await page.waitForFunction(() => window.__sample.game.shell.state === 'playing');
    const gas = page.locator('.at-gas');
    const touch = { pointerType: 'touch', pointerId: 7, bubbles: true };
    await gas.dispatchEvent('pointerdown', touch);
    await page.waitForFunction(() => window.__sample.game.player.vc.speed > 5);
    await gas.dispatchEvent('pointerup', touch);
  };
  try {
    await page.goto(url);
    const initial = await ready();
    console.log(retry ? 'Retry' : 'iPad', initial);
    assert.equal(initial.tier, 'mobile');
    assert.equal(initial.crashed, retry);
    assert.equal(initial.retry, retry);
    assert.ok(initial.dpr <= 1 && initial.touch);
    assert.equal(initial.car, 'v8-coupe');
    assert.equal(initial.surface, 'wet');
    assert.ok(Math.abs(initial.time - 17.99) < .001);
    assert.deepEqual([initial.x, initial.z], [2946.38, -5341.98]);
    assert.equal(initial.places, 32);
    assert.ok(initial.overview > 9000 && initial.roads < 1500);
    assert.ok(initial.buildings > 10 && initial.buildings < 13000);
    assert.ok(initial.traffic > 0 && initial.colliders < 175000);
    assert.ok(initial.layers.includes('walks'));
    await play();
    assert.deepEqual(loads, [url]);
    const map = page.locator('.cmap.open'), select = map.locator('select');
    const open = async () => {
      await page.locator('.cmap-btn').tap();
      await map.waitFor();
      assert.equal(await select.locator('option').count(), 32);
    };
    await open();
    const choose = async label => {
      if (await select.isVisible()) await select.selectOption({ label });
      else await map.getByRole('button', { name: label, exact: true }).tap();
    };
    await choose('Stone Mountain');
    await map.getByRole('button', { name: 'Route', exact: true }).tap();
    await page.waitForFunction(() => window.__sample.game.hud.minimap.map.route?.length > 5);
    if (!retry) {
      // Select a distant start. Arrival must use the new coordinate frame,
      // clear the old route and consume the saved checkpoint just once.
      await open();
      await choose('Emory University');
      await map.getByRole('button', { name: 'Start here' }).tap();
    } else {
      // Move an actual car on to another driveable street past the overlap.
      // The route, hour and vehicle must survive the transfer.
      await page.evaluate(() => {
        const g = window.__sample.game, dest = g.world.starts.find(p => p.id === 'emory');
        g.placeCar(...dest.p, dest.h);
      });
    }
    await page.waitForFunction(() => window.__sample?.ready && window.__sample.game.world.offset.x === 4887);
    const emory = await ready();
    assert.equal(emory.resume, undefined);
    assert.equal(emory.z, -2559.7);
    assert.equal(emory.car, initial.car);
    assert.equal(emory.surface, initial.surface);
    assert.equal(emory.route, retry ? 'stone' : null);
    assert.ok(emory.traffic > 0 && emory.places === 32);
    await play();
    assert.equal(loads.length, 2);
    assert.deepEqual(errors, []);
    console.log('PASS', retry ? 'Failed launch and route continuation' : 'Fresh launch and map jump', 'at', url);
  } finally {
    if (errors.length) console.error(errors);
    await page.close();
  }
}

try {
  await exercise(false);
  await exercise(true);
} finally {
  await browser.close();
  await vite?.close();
}
