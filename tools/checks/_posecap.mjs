// scratch: screenshot bench poses with a query, for an A/B diff
import { startVite, resolvePage, launchChrome, watchErrors, loadSample } from '../../test/browser/playwright.config.mjs';
const [view, query, out, ...poses] = process.argv.slice(2);
const budgets = (await import('../../bench/budgets.json', { with: { type: 'json' } })).default.views, v = budgets[view];
const [w, h] = v.size.split('x').map(Number);
const vite = await startVite(), browser = await launchChrome();
try {
  const page = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 })).newPage();
  const errors = watchErrors(page), at = await resolvePage(vite, v.page);
  const s = await loadSample(page, `${vite.base}${at}?bench=1&size=${w}x${h}&quality=${v.tier}&${query}`, errors, { timeout: 300000 });
  if (s.status !== 'ready') throw new Error(s.note);
  for (const p of poses) {
    await page.evaluate(async (p) => { const H = window.__sample; H.pose(p); await H.settle(); await H.converged(48, 4); H.render(); }, p);
    await page.screenshot({ path: `${out}-${p}.png` });
    console.log('wrote', `${out}-${p}.png`);
  }
} finally { await browser.close(); await vite.close(); }
process.exit(0);
