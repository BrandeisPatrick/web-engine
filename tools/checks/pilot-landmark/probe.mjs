// probe.mjs: on each tier, every file the page fetches from the landmark folder (bytes from disk) and the page's
// whole download as npm run perf counts it; on the desktop rays at 1 m height into the tower's porch, wings and
// loggia (how far a car gets).
import fs from 'node:fs';
import path from 'node:path';
const R = new URL('../../../', import.meta.url).pathname;
const H = await import(R + 'test/browser/playwright.config.mjs');
for (const quality of ['desktop', 'mobile']) {
  const vite = await H.startVite(), browser = await H.launchChrome();
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    await ctx.addInitScript(() => { try { performance.setResourceTimingBufferSize(20000); } catch { /* */ } });
    const page = await ctx.newPage(), errors = H.watchErrors(page), seen = new Set();
    page.on('response', (r) => { if (r.url().includes('/landmarks/')) seen.add(new URL(r.url()).pathname); });
    const s = await H.loadSample(page, `${vite.base}${await H.resolvePage(vite, 'atlanta-drive')}?bench=1&size=1280x800&quality=${quality}&notraffic&pilot`, errors, { timeout: 240000 });
    if (s.status !== 'ready') throw new Error(`${s.status} ${s.note}`);
    let sum = 0; const rows = [];
    for (const u of [...seen].sort()) {
      const f = path.join(R, 'samples/public', u.replace(/^.*?\/atlanta\//, 'atlanta/'));
      const b = fs.statSync(f).size; sum += b; rows.push(`${path.basename(f)} ${b}`);
    }
    const tot = await page.evaluate(H.pageTotals);
    console.log(quality, 'landmark files', rows.length, 'bytes', sum, '| page assetMB', tot.assetMB.toFixed(3));
    console.log('  ' + rows.join(', '));
    if (quality === 'desktop') {
      const out = await page.evaluate(() => {
        const h = window.__sample, w = h.game.world, o = w.offset, P = w.physics;
        const ray = (x, z, dx, dz) => { const g = Math.max(0, w.getGroundHeight(x - o.x, z - o.z) || 0); const r = P.raycast({ x: x - o.x, y: g + 1, z: z - o.z }, { x: dx, y: 0, z: dz }, 60); return r ? +(x + dx * r.distance).toFixed(2) : null; };
        return { porch: [174, 177.3, 180].map((z) => ray(278, z, 1, 0)), wingN: ray(276, 160, 1, 0), wingS: ray(276, 196, 1, 0), loggia: [165, 178, 190].map((z) => ray(404, z, -1, 0)) };
      });
      console.log('  a ray east at 1 m from x=278 stops at x =', out.porch.join(', '), '(porch, z 174 177.3 180) | wings', out.wingN, out.wingS, '| a ray west from x=404 stops at x =', out.loggia.join(', '), '(loggia)');
    }
    if (errors.length) console.log('page errors:', errors.slice(0, 3).join(' | '));
  } finally { await Promise.race([Promise.all([browser.close(), vite.close()]), new Promise((r) => setTimeout(r, 15000))]); }
}
process.exit(0);
