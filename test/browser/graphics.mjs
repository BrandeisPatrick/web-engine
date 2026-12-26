// The player's Graphics card (ui/GraphicsMenu.js in the GameShell, core/Graphics.js) on a real page in headless Chrome:
//   1. desktop: the start card's Graphics row opens the card, the focus goes in, Esc and Done lead back; a preset changes
//      the running engine and PostFX at once (reflections, resolution), says what waits for a reload and is stored; a
//      single option marks itself and is stored; a reload comes up with both; the arrow keys move between the presets.
//   2. ?quality=low: the phone tier's options only. ?quality=high: the stored choice is left alone.
//   3. phones, both ways up (390 x 844, 844 x 390, 568 x 320): the card fits the screen, scrolls inside itself, its targets
//      are 44 px, from the pause card too.
// Pictures of the card go to --out=<dir> (default: the OS temp folder). A change of drawing settings is read from the
// engine, not from the picture, so no GPU is needed.
//   node test/browser/graphics.mjs [--out=<dir>]
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { startVite, launchChrome, watchErrors, parseArgs } from './playwright.config.mjs';

const args = parseArgs(), out = path.resolve(typeof args.out === 'string' ? args.out : path.join(os.tmpdir(), 'vibe-graphics'));
await fsp.mkdir(out, { recursive: true });
const vite = await startVite(), browser = await launchChrome(), problems = [];
const check = (name, ok, detail = '') => { if (!ok) problems.push(name); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : `  ${detail}`}`); };
const ready = async (page) => { await page.waitForFunction(() => window.__sample?.ready, null, { timeout: 120000 }); await page.evaluate(() => { window.__sample.engine.renderFn = () => {}; }); }; // (nothing drawn: a machine without a GPU answers clicks)
const URL_ = `${vite.base}/starter-walk/`;
const STATE = () => {
  const s = window.__sample.shell, g = s.quality.graphics, c = document.querySelector('.ui-shell-card.gfx.show'), r = c && c.getBoundingClientRect();
  const small = c ? [...c.querySelectorAll('button, select')].filter((e) => e.offsetParent && !e.classList.contains('ui-gfx-sw')).map((e) => ({ t: e.textContent.slice(0, 20), h: e.getBoundingClientRect().height, w: e.getBoundingClientRect().width })).filter((e) => e.h < 43.5 || e.w < 43.5) : [];
  return {
    open: !!c, inside: r && r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5, box: r && [r.left, r.top, r.right, r.bottom].map(Math.round), wide: document.documentElement.scrollWidth - innerWidth,
    focusIn: !!c && c.contains(document.activeElement), preset: g.preset, checked: c?.querySelector('[aria-checked="true"]')?.dataset.preset, note: c?.querySelector('.ui-gfx-foot:not([hidden])')?.innerText || '', small,
    rows: c ? [...c.querySelectorAll('.ui-gfx-row label')].map((e) => e.textContent) : [], ssr: g.settings.postfx.ssr, live: !g.pending().includes('Reflections'), maxPR: window.__sample.engine.maxPR,
    stored: [localStorage.getItem('vibe.quality'), localStorage.getItem('vibe.quality.options')], state: s.state,
  };
};
try {
  { // ---------------------------------------------------------------- 1. desktop
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' }), page = await context.newPage(), errors = watchErrors(page);
    await context.addInitScript(() => { if (!localStorage.getItem('vibe.quality')) localStorage.setItem('vibe.quality', 'high'); }); // (a machine without a GPU is recommended low)
    await page.goto(URL_); await ready(page);
    await page.locator('.ui-shell-card.show .ui-shell-open').click(); await page.waitForSelector('.ui-shell-card.gfx.show');
    let s = await page.evaluate(STATE);
    check('the start card opens the Graphics card, the focus inside', s.open && s.focusIn && s.inside && s.preset === 'high' && s.checked === 'high', JSON.stringify(s));
    check('its options are what the engine knows, no frame rate', s.rows.includes('Reflections') && s.rows.includes('Shadows') && !s.rows.some((r) => /frame|fps/i.test(r)), s.rows.join());
    await page.screenshot({ path: path.join(out, 'desktop.png') });
    await page.click('[data-preset="ultra"]'); s = await page.evaluate(STATE);
    check('Ultra: more pixels at once, the rest named and stored', s.maxPR === 1.5 && s.checked === 'ultra' && /Shadows/.test(s.note) && /reload/i.test(s.note) && s.stored[0] === 'ultra', JSON.stringify(s));
    await page.selectOption('#ui-gfx-reflections', 'off'); s = await page.evaluate(STATE);
    check('one option off: at once, stored beside the preset', s.ssr === false && s.live && /reflections/.test(s.stored[1]), JSON.stringify(s));
    await page.keyboard.press('Escape'); await page.waitForTimeout(100);
    s = await page.evaluate(STATE); check('Esc leads back to the start card', !s.open && s.state === 'title' && await page.locator('.ui-shell-card.show .ui-shell-open').isVisible());
    await page.reload(); await ready(page); s = await page.evaluate(STATE);
    check('a reload comes up with both', s.preset === 'ultra' && s.ssr === false && s.maxPR === 1.5, JSON.stringify(s));
    await page.locator('.ui-shell-card.show .ui-shell-open').click(); await page.waitForSelector('.ui-shell-card.gfx.show');
    await page.focus('[data-preset="ultra"]'); await page.keyboard.press('ArrowLeft'); s = await page.evaluate(STATE);
    check('the arrow keys move between the presets, single options go', s.preset === 'high' && s.stored[1] === null && s.focusIn, JSON.stringify(s));
    check('desktop: no error', !errors.length, errors.slice(0, 3).join(' | ')); await page.close();
    // ---------------------------------------------------------------- 2. one visit
    const low = await context.newPage(); await low.goto(`${URL_}?quality=low`); await ready(low);
    await low.locator('.ui-shell-card.show .ui-shell-open').click(); await low.waitForSelector('.ui-shell-card.gfx.show'); s = await low.evaluate(STATE);
    check('?quality=low: the phone tier\'s options, the stored choice left alone', s.preset === 'low' && !s.rows.includes('Reflections') && s.stored[0] === 'high', JSON.stringify(s));
    await context.close();
  }
  // ---------------------------------------------------------------- 3. phones
  const phone = async (width, height) => {
    const context = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, reducedMotion: 'reduce' }), page = await context.newPage(), errors = watchErrors(page), n = `${width} x ${height}`;
    await page.goto(URL_); await ready(page);
    await page.locator('.ui-shell-card.show .ui-shell-open').tap(); await page.waitForSelector('.ui-shell-card.gfx.show');
    let s = await page.evaluate(STATE);
    check(`${n}: the card fits the screen`, s.inside && s.wide <= 0 && s.preset === 'low', JSON.stringify(s.box));
    check(`${n}: its targets are 44 px`, !s.small.length, JSON.stringify(s.small));
    await page.screenshot({ path: path.join(out, `phone-${width}.png`) });
    const back = page.locator('.ui-shell-card.gfx.show button', { hasText: 'Done' }); await back.scrollIntoViewIfNeeded(); await back.tap();
    await page.locator('.ui-shell-card.show .ui-shell-btn').first().tap(); await page.waitForFunction(() => window.__sample.shell.state === 'playing');
    await page.locator('.ui-shell-pause').tap(); await page.locator('.ui-shell-card.show .ui-shell-open').tap(); await page.waitForSelector('.ui-shell-card.gfx.show');
    s = await page.evaluate(STATE); check(`${n}: from the pause card too`, s.open && s.inside && s.state === 'paused', JSON.stringify(s.box));
    check(`${n}: no error`, !errors.length, errors.slice(0, 3).join(' | ')); await context.close();
  };
  await Promise.all([[390, 844], [844, 390], [568, 320]].map(([w, h]) => phone(w, h)));
} finally { await browser.close(); await vite.close(); }
console.log(problems.length ? `${problems.length} failed` : `graphics: passed (pictures in ${out})`);
process.exit(problems.length ? 1 : 0);
