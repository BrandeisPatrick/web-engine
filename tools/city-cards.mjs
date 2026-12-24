// The city picker's pictures and download sizes, from the pages themselves (samples/shared/cities.js lists the cities):
//   node tools/city-cards.mjs [--timeout=90]    (s a page may take to load: more without a GPU)
// For every city whose page exists: opens it in headless Chrome (desktop tier, ?bench=1, its first bench pose), writes
// samples/public/cities/<id>.jpg (640 x 360, under 60 KB) and the first-play download in MB (the same measure as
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
const timeout = 1000 * (Number(/^--timeout=(\d+)$/.exec(process.argv[2] || '')?.[1]) || 90);
try {
  vite = await startVite();
  browser = await launchChrome();
  for (const c of CITIES) {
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
      await page.addStyleTag({ content: 'body *{visibility:hidden}#app canvas{visibility:visible}' }); // the picture is the road, not the HUD
      const png = await page.screenshot({ type: 'png', timeout });
      // 1280 x 720 -> 640 x 360 JPEG in a blank page's canvas, quality lowered until under 60 KB
      const shot = await context.newPage();
      const b64 = await shot.evaluate(async (data) => {
        const img = new Image(); img.src = 'data:image/png;base64,' + data; await img.decode();
        const cv = Object.assign(document.createElement('canvas'), { width: 640, height: 360 });
        cv.getContext('2d').drawImage(img, 0, 0, 640, 360);
        for (let q = 0.85; q > 0.3; q -= 0.05) { const u = cv.toDataURL('image/jpeg', q); if (u.length * 0.75 < 58000) return u.split(',')[1]; }
        throw new Error('picture will not fit 60 KB');
      }, png.toString('base64'));
      await shot.close();
      const jpg = Buffer.from(b64, 'base64');
      fs.writeFileSync(`${outDir}${c.id}.jpg`, jpg);
      const mb = Math.round(assetMB * 10) / 10;
      src = src.replace(new RegExp(`(id: '${c.id}'[^\\n]*mb: )[^ ]+( \\})`), `$1${mb}$2`);
      console.log(`${c.id}: ${mb} MB, picture ${(jpg.length / 1024).toFixed(1)} KB`);
    } catch (e) { failed = true; console.error(`${c.id}: ${e.message}`); } finally { await context.close().catch(() => {}); }
  }
  fs.writeFileSync(file, src);
} finally { await cleanup(); }
process.exit(failed ? 1 : 0);
