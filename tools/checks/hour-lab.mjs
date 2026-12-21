// one page, one view, pictures under variants (js run in the page; `undo` puts it back) and their frame cost
// usage: node tools/checks/hour-lab.mjs <city> <tier> <shot.json> <name> <out-prefix> <variants.json> [extraQuery]
const fs = await import('node:fs');
const { openPage } = await import('./lib.mjs');
const [city, tier, shotsFile, shotName, prefix, varFile, extra = ''] = process.argv.slice(2);
const sh = JSON.parse(fs.readFileSync(shotsFile, 'utf8')).find((s) => s.name === shotName);
const variants = JSON.parse(fs.readFileSync(varFile, 'utf8'));
const W = tier === 'mobile' ? [1280, 720] : [1280, 800];
const { page, errors, close } = await openPage(city, `bench=1&size=${W[0]}x${W[1]}&quality=${tier}&nostream=1&notraffic${extra}`, { size: W });
await page.addStyleTag({ content: 'body *{visibility:hidden} canvas{visibility:visible}' });
for (const v of variants) {
  if (v.time) await page.evaluate((t) => { const s = document.getElementById('ui-shell-time'); s.value = t; s.dispatchEvent(new Event('change')); }, v.time);
  const r = await page.evaluate(async ({ sh, js }) => {
    const h = window.__sample, g = h.game, w = g.world, a = w.atmo, o = w.offset, cam = h.engine.camera, orig = cam.lookAt, LP = w.props && w.props.lightPool, P = g.postfx;
    if (js) eval(js);
    const gy = (x, z) => Math.max(0, w.getGroundHeight(x - o.x, z - o.z) || 0);
    const lens = () => { cam.fov = sh.fov || 62; cam.far = sh.far || 4000; cam.updateProjectionMatrix(); };
    cam.lookAt = function () { cam.lookAt = orig; cam.position.set(sh.cam[0] - o.x, gy(sh.cam[0], sh.cam[2]) + sh.cam[1], sh.cam[2] - o.z); cam.up.set(0, 1, 0); orig.call(cam, sh.look[0] - o.x, gy(sh.look[0], sh.look[2]) + sh.look[1], sh.look[2] - o.z); lens(); };
    h.pose(h.poses[0]); lens(); await h.settle(); lens(); h.render(); h.render();
    const ms = []; for (let i = 0; i < 3; i++) ms.push(h.bench(24));
    ms.sort((x, y) => x - y);
    return { h: +a.hours.toFixed(2), d: +a.darkness.toFixed(2), ms: +ms[1].toFixed(2), lamps: w.clustered ? w.clustered.count : (LP ? LP.lights.filter((l) => l.visible).length : null) };
  }, { sh, js: v.js || '' });
  const f = `${prefix}-${v.name}.png`;
  await page.screenshot({ path: f });
  console.log('lab', v.name, JSON.stringify(r));
  if (v.undo) await page.evaluate((js) => { const h = window.__sample, g = h.game, w = g.world, a = w.atmo, LP = w.props && w.props.lightPool, P = g.postfx; eval(js); }, v.undo);
}
if (errors.length) console.log('page errors:', errors.slice(0, 5).join(' | '));
await close();
process.exit(0);
