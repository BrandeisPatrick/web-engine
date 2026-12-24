// Pictures of the works kit's dev page (samples/dev/works.js), several from one page load:
//   node tools/checks/works-shots.mjs <out prefix> "<query>" "<x,y,z>x,y,z[>seconds]" ... [--size=1280x720]
// each view is the eye and what it looks at (metres; the sheet runs along +X, its fronts to -Z), after `seconds` of the scene.
import { startVite, launchChrome, watchErrors, parseArgs } from './lib.mjs';

const a = parseArgs(), [out, query, ...views] = a._, [w, h] = (a.size || '1280x720').split('x').map(Number);
const vite = await startVite(), browser = await launchChrome();
const page = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 })).newPage(), errors = watchErrors(page);
await page.goto(`${vite.base}/dev/works.html?${query}`);
await page.waitForFunction('window.__works && window.__works.ready', null, { timeout: 120000 }).catch((e) => errors.push(String(e).slice(0, 200)));
for (const [i, v] of views.entries()) {
  const [eye, at, s] = v.split('>');
  const r = await page.evaluate(([e, t, sec]) => { if (sec) window.__works.run(+sec); window.__works.view(e.split(',').map(Number), t.split(',').map(Number)); return window.__works.counts(); }, [eye, at, s]);
  await page.screenshot({ path: `${out}-${i + 1}.jpg`, quality: 82, type: 'jpeg', timeout: 120000 });
  console.log(`${out}-${i + 1}.jpg`, JSON.stringify(r));
}
if (errors.length) console.log('errors:', errors.slice(0, 5).join('\n'));
await browser.close(); await vite.close(); process.exit(errors.length ? 1 : 0);
