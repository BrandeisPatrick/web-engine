// the bench pose captures over several page loads; a png of each distinct hash
// usage: node tools/checks/capture-repeat.mjs <tier> <pose> <loads> <out-prefix>
const { openPage } = await import('./lib.mjs');
const [tier, pose, loads, prefix] = process.argv.slice(2);
const size = tier === 'mobile' ? '1280x720' : '2268x1473', seen = {};
for (let i = 0; i < +loads; i++) {
  const { page, close } = await openPage('atlanta', `bench=1&size=${size}&quality=${tier}`, { size: tier === 'mobile' ? [1280, 720] : [1200, 800] });
  const r = await page.evaluate(async (pose) => {
    const h = window.__sample; h.pose(pose); await h.settle(); h.bench(24);
    const cap = h.capture(8), g = h.game, w = g.world;
    const vis = []; w.scene.traverse((o) => { if ((o.isLight) && o.visible) vis.push(o.type + ':' + (o.name || '') + ':' + o.intensity.toFixed(2)); });
    const info = h.info();
    return { hash: cap.hash, draws: info.drawCalls, tris: info.triangles, programs: info.memory.programs, lights: vis.sort().join(','), lm: g.lampsClustered, mode: w.props && w.props.lightPool && w.props.lightPool.mode, tiles: w.streamer ? w.streamer.loaded?.size ?? null : null };
  }, pose);
  console.log('load', i, JSON.stringify(r));
  if (!seen[r.hash]) { seen[r.hash] = 1; await page.addStyleTag({ content: 'body *{visibility:hidden} canvas{visibility:visible}' }); await page.evaluate(() => window.__sample.render()); await page.screenshot({ path: `${prefix}-${r.hash.slice(0, 8)}.png` }); }
  await close();
}
process.exit(0);
