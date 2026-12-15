// A picture of the map inspector (samples/dev/map-inspect.html, docs/bigmaps/inspector.md), opened through
// tools/checks/lib.mjs openPage at the owner's display size, then the same page laid out at a phone's size (no
// picture: the canvas fills it, the panel starts closed and opens inside it). Fails on a page error or a must-keep
// item neither kept nor planned. Prints the must-keep counts and the regions.
//   node test/browser/map-inspect.mjs [--city=atlanta] [--size=3440x1440] [--query=issues=/@fs/...] [--out=file.png]
import fs from 'node:fs';
import path from 'node:path';
import { openPage, parseArgs, repoRoot } from '../../tools/checks/lib.mjs';

const a = parseArgs(), city = a.city || 'atlanta', size = (a.size || '3440x1440').split('x').map(Number);
const out = a.out ? path.resolve(a.out) : path.join(repoRoot, 'test/browser/out/map-inspect', `${city}.png`);
fs.mkdirSync(path.dirname(out), { recursive: true });
const { page, errors, close } = await openPage('dev/map-inspect.html', `city=${city}${a.query ? `&${a.query}` : ''}`, { size });
let failed = false;
try {
  await page.screenshot({ path: out });
  console.log(`wrote ${out}`);
  const results = await page.evaluate(() => window.__sample.results()), regions = await page.evaluate(() => window.__sample.regions());
  const bad = results.filter((r) => !r.ok && !r.planned);
  console.log(`must-keep: ${results.filter((r) => r.ok).length} kept, ${results.filter((r) => !r.ok && r.planned).length} planned, ${bad.length} not kept of ${results.length}${bad.length ? `: ${bad.map((r) => `${r.id} ${r.why}`).join('; ')}` : ''}`);
  console.log(`regions: ${regions.map((r) => `${r.key} ${r.km.toFixed(1)} km ${r.buildings} b`).join(', ')}`);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.waitForFunction(() => window.__sample && window.__sample.ready, null, { timeout: 60000 });
  const phone = await page.evaluate(async () => {
    const r = (id) => document.getElementById(id).getBoundingClientRect(), fits = (b) => b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight;
    const closed = document.getElementById('panel').classList.contains('closed'), c = r('map');
    document.getElementById('toggle').click();
    await new Promise(requestAnimationFrame);
    return { closed, canvas: c.width === innerWidth && c.height === innerHeight, panel: fits(r('panel')), open: !document.getElementById('panel').classList.contains('closed') };
  });
  console.log(`phone 390x844: ${JSON.stringify(phone)}`);
  if (bad.length || !phone.closed || !phone.canvas || !phone.panel || !phone.open) failed = true;
  if (errors.length) { failed = true; console.log(`errors:\n  ${errors.join('\n  ')}`); }
} finally { await close(); }
if (failed) { console.log('FAIL'); process.exit(1); }
