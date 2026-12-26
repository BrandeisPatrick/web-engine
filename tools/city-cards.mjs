// The city picker's pictures and download sizes, from the pages themselves (samples/shared/cities.js lists the cities):
//   node tools/city-cards.mjs [--timeout=90] [--only=<id>]    (s a page may take to load: more without a GPU)
// For every city whose page exists: opens it in headless Chrome (desktop tier, ?bench=1), writes
// samples/public/cities/<id>.webp (1280 x 720, under 170 KB, graphics at Ultra: its first bench pose, or with `shot` in cities.js the drive
// itself, the player's car on the road after so many seconds of throttle) and the first-play download in MB (the same measure as
// `assetMB` in npm run perf: pageTotals) into the city's `mb` in cities.js. A city without a page is skipped and keeps
// mb: null (its card says "Coming soon"). Run it through the machine's GPU lock when other jobs share the machine.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startVite, resolvePage, launchChrome, watchErrors, loadSample, pageTotals, onSignals } from '../test/browser/playwright.config.mjs';
import { CITIES } from '../samples/shared/cities.js';

const file = fileURLToPath(new URL('../samples/shared/cities.js', import.meta.url));
const outDir = fileURLToPath(new URL('../samples/public/cities/', import.meta.url));
fs.mkdirSync(outDir, { recursive: true });
let src = fs.readFileSync(file, 'utf8');
let vite = null, browser = null;
const cleanup = async () => { if (browser) await browser.close().catch(() => {}); if (vite) await vite.close().catch(() => {}); browser = vite = null; };
onSignals(cleanup);
let failed = false;
const arg = (name) => process.argv.slice(2).find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const timeout = 1000 * (Number(arg('timeout')) || 90), only = arg('only');
try {
  vite = await startVite();
  browser = await launchChrome();
  for (const c of CITIES) {
    if (only && c.id !== only) continue;
    const path = await resolvePage(vite, c.id);
    if (!path) { console.log(`${c.id}: no page yet, skipped`); continue; }
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    await context.addInitScript(() => { try { performance.setResourceTimingBufferSize(20000); } catch { /* not supported */ } });
    const page = await context.newPage(), errors = watchErrors(page);
    try {
      const s = await loadSample(page, `${vite.base}${path}?bench=1&size=1280x720&quality=desktop`, errors, { timeout });
      if (s.status !== 'ready' || errors.length) throw new Error(`${s.status} ${s.note} ${errors.join(' | ')}`);
      await page.evaluate(async () => { const h = window.__sample; h.pose(h.poses[0]); await h.settle(); });
      const { assetMB } = await page.evaluate(pageTotals);
      if (c.shot) {
        await page.goto(`${vite.base}${path}?autostart=1&quality=ultra${c.shot.time ? `&time=${c.shot.time}` : ''}`, { waitUntil: 'commit' });
        await page.waitForFunction(() => window.__sample && window.__sample.ready, null, { timeout });
        if (c.shot.at) await page.evaluate(([x, z, h]) => { const g = window.__sample.game, o = g.world.offset; g.placeCar(x - o.x, z - o.z, h); g.rig.snap(); }, c.shot.at);
        await page.keyboard.down('KeyW');
        await page.evaluate((t) => { window.__sample.step(t, { draw: 'none' }); window.__sample.step(0.2, { draw: 'all' }); }, c.shot.seconds);
      }
      await page.addStyleTag({ content: 'body *{visibility:hidden}#app canvas{visibility:visible}' }); // the picture is the road, not the HUD
      const png = await page.screenshot({ type: 'png', timeout });
      // PNG -> WebP in a blank page's canvas, quality lowered until under 170 KB
      const shot = await context.newPage();
      const b64 = await shot.evaluate(async (data) => {
        const img = new Image(); img.src = 'data:image/png;base64,' + data; await img.decode();
        const cv = Object.assign(document.createElement('canvas'), { width: 1280, height: 720 });
        cv.getContext('2d').drawImage(img, 0, 0, 1280, 720);
        for (let q = 0.85; q > 0.3; q -= 0.05) { const u = cv.toDataURL('image/webp', q); if (u.length * 0.75 < 170000) return u.split(',')[1]; }
        throw new Error('picture will not fit 170 KB');
      }, png.toString('base64'));
      await shot.close();
      const jpg = Buffer.from(b64, 'base64');
      fs.writeFileSync(`${outDir}${c.id}.webp`, jpg);
      const mb = Math.round(assetMB * 10) / 10;
      src = src.replace(new RegExp(`(id: '${c.id}'[^\\n]*mb: )[^ ]+( \\})`), `$1${mb}$2`);
      console.log(`${c.id}: ${mb} MB, picture ${(jpg.length / 1024).toFixed(1)} KB`);
    } catch (e) { failed = true; console.error(`${c.id}: ${e.message}`); } finally { await context.close().catch(() => {}); }
  }
  fs.writeFileSync(file, src);
} finally { await cleanup(); }
process.exit(failed ? 1 : 0);
