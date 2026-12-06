// The city picker (samples/index.html): the landing page loads clean and shows four cards; it downloads no city data
// and no engine code; opening New York downloads nothing of Miami and the reverse; the pause card's "Change city" leads
// back to the picker. Prints the landing page's own download. Run through the GPU lock when other jobs share the machine:
//   node test/browser/city-picker.mjs
import { startVite, launchChrome, watchErrors, loadSample, resolvePage, pageTotals } from './playwright.config.mjs';

const vite = await startVite(), browser = await launchChrome();
const problems = [], check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) problems.push(what); };
const CITY_DIRS = ['nyc', 'miami', 'atlanta', 'chicago'], pathOf = (u) => new URL(u).pathname;
const hits = (urls, re) => urls.filter((u) => re.test(pathOf(u)));
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const open = async (url, wait) => { // a fresh page: its requests, errors
    const page = await context.newPage(), errors = watchErrors(page), urls = [];
    page.on('request', (r) => urls.push(r.url()));
    await page.addInitScript(() => { try { performance.setResourceTimingBufferSize(20000); } catch { /* ignore */ } });
    await wait(page, errors, url);
    return { page, errors, urls };
  };

  // the landing page
  const L = await open(vite.base + '/', async (page, errors, url) => { await page.goto(url, { waitUntil: 'load' }); await page.waitForSelector('#cities > *'); });
  const cards = await L.page.$$eval('#cities > *', (els) => els.map((e) => ({ tag: e.tagName, text: e.innerText.replace(/\s+/g, ' '), href: e.getAttribute('href') })));
  console.log(cards.map((c) => `  ${c.text}`).join('\n'));
  check(cards.length === 4, 'four city cards');
  check(L.errors.length === 0, `no console error (${L.errors.join(' | ')})`);
  check(!hits(L.urls, new RegExp(`/(${CITY_DIRS.join('|')})/`)).length, 'no city data fetched');
  check(!hits(L.urls, /\/src\/(core|render|physics|world|ui)\/|three/).length, 'no engine or three.js module fetched');
  const live = cards.filter((c) => c.tag === 'A');
  check(live.every((c) => /MB/.test(c.text)) && cards.filter((c) => c.tag !== 'A').every((c) => /Coming soon/.test(c.text)), 'a card is a link with its size, or says "Coming soon"');
  const { assetMB } = await L.page.evaluate(pageTotals);
  console.log(`landing page: ${assetMB.toFixed(3)} MB of pictures and data (the cards' pictures; no code counted)`);
  await L.page.close();

  // each city loads alone
  const other = { 'nyc-night': 'miami', 'miami-drive': 'nyc' };
  for (const [id, not] of Object.entries(other)) {
    const path = await resolvePage(vite, id);
    const G = await open(`${vite.base}${path}?autostart=1`, async (page, errors, url) => { const s = await loadSample(page, url, errors); if (s.status !== 'ready') throw new Error(`${id} ${s.note} ${errors.join(' | ')}`); });
    check(!hits(G.urls, new RegExp(`/${not}/`)).length, `${id}: nothing from ${not}/`);
    check(hits(G.urls, new RegExp(`/${id === 'nyc-night' ? 'nyc' : 'miami'}/`)).length > 0, `${id}: its own data is fetched`);
    if (id === 'nyc-night') { // the pause card leads back
      await G.page.keyboard.press('Escape');
      await G.page.waitForSelector('.ui-shell-card.show a');
      await Promise.all([G.page.waitForURL((u) => u.pathname === '/'), G.page.click('.ui-shell-card.show a')]);
      check(await G.page.waitForSelector('#cities > *').then(() => true), 'Change city in the pause card leads back to the picker');
    }
    await G.page.close();
  }
} finally { await browser.close(); await vite.close(); }
process.exit(problems.length ? 1 : 0);
