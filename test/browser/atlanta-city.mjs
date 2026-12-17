// Atlanta's touch map, route changes and recovery at a grade separation.
// node test/browser/atlanta-city.mjs [--all]  (--all visits every destination)
import assert from 'node:assert/strict';
import { parseArgs, startVite, launchChrome, loadSample, resolvePage, watchErrors } from './playwright.config.mjs';

const args = parseArgs(), vite = await startVite(), browser = await launchChrome();
try {
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  const errors = watchErrors(page);
  const traffic = args.all ? 'noworker=1' : 'notraffic=1';
  const query = `?autostart=1&clock=0&quality=mobile&touch=1&${traffic}&start=downtown&to=stone&route=city`;
  const session = await loadSample(page, vite.base + await resolvePage(vite, 'atlanta-drive') + query, errors);
  assert.equal(session.status, 'ready', session.note);

  // The old northern barriers snapped to both carriageways of the
  // Northeast Expressway and cut through traffic at the downtown seam.
  const blocked = await page.evaluate(() => {
    const w = window.__sample.game.world;
    return w.edges.closures.filter(c => c.road === 'Northeast Expressway' && c.by === 'designed');
  });
  assert.deepEqual(blocked, [], 'Freeway closures inside the I-85 connection at 17th Street');
  console.log('PASS  the I-85 connection at 17th Street stays open in both directions');
  if (args.all) {
    const graph = await page.evaluate(() => {
      const lanes = window.__sample.game.world.traffic._sim.lanes;
      const main = lanes.filter(l => l.edge?.st.base === 'motorway' && !l.edge.st.link && !l.off);
      return { count: main.length, dead: main.filter(l => !l.outs.length).map(l => [l.edge.name, l.id]) };
    });
    assert.ok(graph.count > 0);
    assert.deepEqual(graph.dead, [], 'Freeway traffic must continue or have an exit to city streets');
    console.log('PASS  all', graph.count, 'mainline freeway lanes have an onward connection');
  }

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
  await page.waitForFunction(() => window.__sample.game.hud.minimap.map.route?.length > 3);
  const linked = await route();
  await open();
  assert.equal(await select.locator('option:checked').textContent(), 'Stone Mountain');
  assert.equal(await map.getByRole('button', { name: 'City streets' }).getAttribute('aria-pressed'), 'true');
  await apply('End route');
  assert.equal(await route(), null);
  console.log('PASS  launch and cancel Downtown to Stone Mountain on city streets from a link');
  await open();
  const names = await select.locator('option').allTextContents();
  assert.equal(new Set(names).size, 28);
  await select.selectOption({ label: 'Stone Mountain' });
  await map.getByRole('button', { name: 'Fastest' }).tap();
  await apply('Route');
  const express = await route();
  assert.ok(express.length > 3);
  await open();
  await map.getByRole('button', { name: 'City streets' }).tap();
  await apply('Update');
  const local = await route();
  assert.ok(local.length > 3);
  assert.notDeepEqual(local, express);
  // A standing car can settle slightly between the two runs.
  assert.deepEqual(linked.slice(1), local.slice(1));
  await open();
  await apply('End route');
  assert.equal(await route(), null);
  console.log('PASS  add, change and cancel a route to Stone Mountain');

  // A second visit can expose duplicate meshes left behind during a jump.
  const stops = args.all ? [...names, 'Emory Drive', 'Downtown', 'Emory University'] :
    ['Emory Drive', 'Emory University', 'Stone Mountain', 'Buford Highway', 'Sandy Springs', 'Downtown'];
  for (const [index, name] of stops.entries()) {
    await open();
    await select.selectOption({ label: name });
    await apply('Start here');
    await page.waitForFunction((name) => {
      const g = window.__sample.game, car = g.player.vc, p = g.world.starts.find(s => s.name === name).p;
      return Math.hypot(car.position.x - p[0], car.position.z - p[1]) < 1 &&
        car.wheels.every(w => w.contact && w.tag === 'asphalt');
    }, name, { timeout: 10000 });
    const lost = await page.evaluate(() => {
      const w = window.__sample.game.world;
      const active = new Set(), unowned = [];
      for (const t of w.streamer.tiles) {
        if (!t.level) {
          if (t.mesh || t.near || t.objs?.length) unowned.push(t.key);
          continue;
        }
        if (t.mesh) active.add(t.mesh);
        for (const object of t.objs || []) active.add(object);
      }
      for (const o of w.group.children) {
        if ((o.userData.streamed || o.userData.tile) && !active.has(o)) unowned.push(o.name);
      }
      return unowned;
    });
    assert.deepEqual(lost, [], 'Streamed objects without an active tile at ' + name);
    if (index < names.length) console.log('PASS  four wheels on asphalt at', name);
    else console.log('PASS  returned without leftover geometry at', name);
  }

  // Far pavement behind the camera must also have finished its first
  // upload. A turn should not have to send a whole district at once.
  await page.waitForFunction(() => window.__sample.game.world._streamIdle > 0.4);
  const roads = await page.evaluate(() => {
    const w = window.__sample.game.world;
    return [...w.roadLayer.tiles.values()].filter(t => t.mesh).map(t => {
      const g = t.mesh.geometry;
      return { key: t.key, retained: [g.index, ...Object.values(g.attributes)].some(a => a.array.byteLength) };
    });
  });
  assert.ok(roads.length);
  assert.deepEqual(roads.filter(t => t.retained), []);
  console.log('PASS  road geometry uploaded on both sides of the camera');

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
