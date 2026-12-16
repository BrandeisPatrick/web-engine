// one page per city and tier; for each "Time of day" choice picked on the pause card's select, the shots
// usage: node tools/checks/hour-menu.mjs <city> <shots.json> <out-prefix> [mobile] [choices,comma]
const fs = await import('node:fs');
const { openPage } = await import('./lib.mjs');
const [city, shotsFile, prefix, tier = 'desktop', list = 'city,morning,noon,golden,dusk,night', extra = ''] = process.argv.slice(2);
const shots = JSON.parse(fs.readFileSync(shotsFile, 'utf8'));
const { page, errors, close } = await openPage(city, `bench=1&size=1280x800&quality=${tier}&nostream=1&notraffic${extra}`, { size: [1280, 800] });
await page.addStyleTag({ content: 'body *{visibility:hidden} canvas{visibility:visible}' });
for (const time of list.split(',')) {
  if (time !== '-') await page.evaluate((v) => { const s = document.getElementById('ui-shell-time'); s.value = v; s.dispatchEvent(new Event('change')); }, time);
  for (const sh of shots) {
    await page.evaluate(async (sh) => {
      const h = window.__sample, w = h.game.world, o = w.offset, cam = h.engine.camera, orig = cam.lookAt;
      const gy = (x, z) => Math.max(0, w.getGroundHeight(x - o.x, z - o.z) || 0);
      const lens = () => { cam.fov = sh.fov || 62; cam.far = sh.far || 4000; cam.updateProjectionMatrix(); };
      cam.lookAt = function () { cam.lookAt = orig; cam.position.set(sh.cam[0] - o.x, gy(sh.cam[0], sh.cam[2]) + sh.cam[1], sh.cam[2] - o.z); cam.up.set(0, sh.top ? 0 : 1, sh.top ? -1 : 0); orig.call(cam, sh.look[0] - o.x, gy(sh.look[0], sh.look[2]) + sh.look[1], sh.look[2] - o.z); lens(); };
      h.pose(h.poses[0]); lens(); await h.settle(); lens(); h.render(); h.render();
    }, sh);
    const f = `${prefix}-${time}-${sh.name}.png`;
    await page.screenshot({ path: f });
    const hr = await page.evaluate(() => { const g = window.__sample.game; return { h: +g.world.atmo.hours.toFixed(2), d: +g.world.atmo.darkness.toFixed(2), cl: g.lampsClustered, lamps: g.world.clustered ? g.world.clustered.count : null }; });
    console.log('shot', time, sh.name, JSON.stringify(hr));
  }
}
if (errors.length) console.log('page errors:', errors.slice(0, 5).join(' | '));
await close();
process.exit(0);
