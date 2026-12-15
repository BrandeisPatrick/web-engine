// Pictures of a city's landmark models in the engine (samples/dev/landmarks.html), 1920 x 1080, to judge them by:
// each landmark from the street at its foot and from 500 m, on its sunlit and its shaded side, its top through a long
// lens (the stadium: its east window), and the set together from 2 km, at the levels of detail those distances get;
// for every city with a samples/public/<city>/landmarks/ folder (or --city=a,b), into <out>/<city>/.
// Run through the machine's GPU lock: node test/browser/landmarks.mjs [--out=dir] [--city=a,b] [--only=a,b] [--lod=near|mid|far] [--query=noclod]
//   --only: views whose name contains one of the texts (tower-spire, -foot, all, ...); --flicker: also print, per
//   view, how much two pictures 8 frames apart differ (TAA jittering as in play): a rough count of shimmering pixels;
//   --query: more of the page's URL (noclod: a cluster-LOD set's three levels instead, nodense, error=px)
import fs from 'node:fs';
import path from 'node:path';
import { startVite, launchChrome, watchErrors, repoRoot, parseArgs } from './playwright.config.mjs';

const args = parseArgs();
const ROOT = path.resolve(args.out || path.join(repoRoot, 'test/browser/out/landmarks'));
const pub = path.join(repoRoot, 'samples/public');
const cities = args.city ? args.city.split(',') : fs.readdirSync(pub).filter((c) => fs.existsSync(path.join(pub, c, 'landmarks/landmarks.json')));
async function shoot(browser, base, city) {
  const OUT = path.join(ROOT, city);
  fs.mkdirSync(OUT, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const errors = watchErrors(page);
  await page.goto(`${base}/dev/landmarks.html?city=${city}&shot=1&w=1920&h=1080${args.boxes ? `&boxes=${args.boxes}` : ''}${args.query ? `&${args.query}` : ''}`, { timeout: 90000 });
  await page.waitForFunction(() => window.__lm && window.__lm.ready, null, { timeout: 90000 }).catch(() => { throw new Error(`not ready (${errors.join('; ')})`); });
  const views = (await page.evaluate(() => window.__lm.views)).filter((v) => !args.only || args.only.split(',').some((t) => v.includes(t)));
  for (const view of views) {
    const info = await page.evaluate(([v, lod]) => window.__lm.set({ view: v, lod }, 48), [view, args.lod || 'auto']);
    const file = `${view}${args.lod ? `.${args.lod}` : ''}.png`;
    const a = await page.screenshot({ path: path.join(OUT, file) });
    let note = '';
    if (args.flicker) {
      await page.evaluate(() => window.__lm.set({}, 8));
      const b = await page.screenshot();
      note = `, ${await page.evaluate(async ([x, y]) => {
        const px = async (s) => { const i = await createImageBitmap(await (await fetch(`data:image/png;base64,${s}`)).blob()); const c = new OffscreenCanvas(i.width, i.height); const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height).data; };
        const [p, r] = [await px(x), await px(y)];
        let n = 0;
        for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - r[i]) + Math.abs(p[i + 1] - r[i + 1]) + Math.abs(p[i + 2] - r[i + 2]) > 36) n++;
        return n;
      }, [a.toString('base64'), b.toString('base64')])} pixels changed between two frames`;
    }
    console.log(`${city}/${file}: ${info.calls} draw calls, ${info.triangles} triangles, ${info.clusters ? `cluster LOD ${info.clusters.clusters} clusters ${info.clusters.triangles} triangles ${info.clusters.ms.toFixed(3)} ms` : Object.entries(info.levels).map(([k, v]) => `${k} ${v}`).join(', ')}${note}`);
  }
  for (const e of errors) console.log(`  error (${city}): ${e}`);
  await page.close();
  return errors.length;
}

const vite = await startVite();
const browser = await launchChrome();
let failed = 0;
try {
  for (const city of cities) failed += await shoot(browser, vite.base, city);
} finally {
  await browser.close(); await vite.close();
}
process.exit(failed ? 1 : 0);
