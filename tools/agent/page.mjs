// The page under test, for test.mjs, play.mjs and poster.mjs: the project's server, a browser, a page that is ready.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { CliError } from './cli.mjs';

export const isAddress = (s) => /^https?:\/\//.test(s || '');
/** A package from the project's own node_modules, or from where the engine sits. */
async function fromProject(name, dir) {
  for (const base of [path.join(dir, 'package.json'), import.meta.url]) {
    try { return await import(pathToFileURL(createRequire(base).resolve(name)).href); } catch (e) { if (!/MODULE_NOT_FOUND|ERR_PACKAGE_PATH|Cannot find/.test(`${e.code} ${e.message}`)) throw e; }
  }
  throw new CliError('MISSING_TOOL', `'${name}' is not installed in ${dir}`, `npm install --save-dev ${name}`);
}

/**
 * The address to open: the one given, or the project's Vite server started on a free port.
 * @returns {Promise<{ url: string, close: () => Promise<void> }>}
 */
export async function serve(target, page = '') {
  if (isAddress(target)) return { url: new URL(page || '', target).href, close: async () => {} };
  const dir = path.resolve(target || '.');
  if (!fs.existsSync(dir)) throw new CliError('NOT_FOUND', `there is no folder ${dir}`, 'give an address (http://localhost:5173/) or a project folder');
  if (!fs.existsSync(path.join(dir, 'package.json')) && !fs.existsSync(path.join(dir, 'index.html'))) throw new CliError('NOT_FOUND', `${dir} holds no package.json and no index.html`, 'run it in the project folder, or give an address');
  const { createServer } = await fromProject('vite', dir);
  const server = await createServer({ root: undefined, ...(fs.existsSync(path.join(dir, 'vite.config.js')) ? { configFile: path.join(dir, 'vite.config.js') } : { root: dir }), logLevel: 'error', clearScreen: false, server: { host: '127.0.0.1', port: 5230, strictPort: false, open: false, hmr: false, watch: null } });
  await server.listen();
  return { url: `http://127.0.0.1:${server.httpServer.address().port}/${page.replace(/^\//, '')}`, close: () => server.close() };
}

/**
 * The project as a host would serve it: `vite build` into a temporary folder, and Vite's preview server on it.
 * @returns {Promise<{ url: string, close: () => Promise<void> }>}
 */
export async function serveBuilt(dir, page = '') {
  const { preview } = await fromProject('vite', dir), out = fs.mkdtempSync(path.join(os.tmpdir(), 'web-engine-built-'));
  const config = path.join(dir, 'vite.config.js'), clean = () => fs.rmSync(out, { recursive: true, force: true });
  const bases = [path.join(dir, 'package.json'), import.meta.url];
  const cli = bases.map((b) => { try { return path.join(path.dirname(createRequire(b).resolve('vite/package.json')), 'bin/vite.js'); } catch { return ''; } }).find(Boolean);
  const env = { ...process.env }; delete env.NODE_ENV; // (this process's dev server has set it to 'development')
  const r = spawnSync(process.execPath, [cli, 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'error'], { cwd: dir, env, encoding: 'utf8' });
  if (r.status) { clean(); throw new Error((r.stderr || r.stdout || 'vite build failed').replace(/\x1b\[[\d;]*m/g, '').trim().split('\n').slice(0, 4).join(' | ').slice(0, 500)); }
  const server = await preview({ root: dir, configFile: fs.existsSync(config) ? config : false, logLevel: 'error', build: { outDir: out }, preview: { host: '127.0.0.1', port: 5330, strictPort: false, open: false } });
  return { url: new URL(page.replace(/^\//, ''), server.resolvedUrls.local[0]).href, close: async () => { await server.close(); clean(); } };
}

/** A headless browser: the installed Chrome, else Playwright's own; CHROME_PATH names another one. */
export async function browser(dir = '.') {
  const pw = await fromProject('playwright', path.resolve(isAddress(dir) ? '.' : dir));
  const chromium = pw.chromium ?? pw.default.chromium, mac = process.platform === 'darwin';
  const args = [...(mac ? ['--use-angle=metal'] : ['--enable-unsafe-swiftshader']), '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'];
  const ways = process.env.CHROME_PATH ? [{ executablePath: process.env.CHROME_PATH }] : [{ channel: 'chrome' }, {}];
  let last;
  for (const w of ways) { try { return await chromium.launch({ ...w, headless: true, args }); } catch (e) { last = e; } }
  throw new CliError('MISSING_TOOL', `no browser started: ${String(last.message).split('\n')[0]}`, 'npx playwright install chromium   (or set CHROME_PATH to an installed Chrome)');
}

/** The address with the start card skipped (unless it is wanted: `card`) and embedded scenes allowed on a machine without a GPU. */
const testing = (url, card) => { const u = new URL(url); if (!card) u.searchParams.set('autostart', '1'); u.searchParams.set('embed', 'force'); return u.href; };

/**
 * Open the page and wait until it says it is ready: a game through window.__sample.ready, a web page through its
 * embedded scenes ([data-embed]); a page with neither is ready when it has loaded.
 * A canvas without either is never called ready: it may still be loading.
 * @returns {Promise<{ page: any, context: any, kind: 'game' | 'web' | 'plain', errors: string[], missing: string[], readyMs: number, ready: boolean, note: string }>}
 */
export async function open(b, url, { context: options = {}, timeout = 90, before, wait = true, card = false } = {}) {
  const context = await b.newContext({ viewport: { width: 1280, height: 720 }, ...options });
  const page = await context.newPage(), errors = [], missing = [], t0 = Date.now();
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon\.ico|Failed to load resource/.test(m.text() + m.location().url)) errors.push(m.text().slice(0, 400)); });
  page.on('pageerror', (e) => errors.push(`${e.message}`.slice(0, 400)));
  page.on('response', (r) => {
    if (r.status() >= 400 && !/favicon/.test(r.url())) missing.push(`${r.status()} ${r.url()}`);
    else if (r.request().resourceType() === 'image' && /text\/html/.test(r.headers()['content-type'] || '')) missing.push(`not a picture: ${r.url()}`); // (Vite answers a wrong path with the page itself)
  });
  page.on('requestfailed', (r) => { if (!/ERR_ABORTED/.test(r.failure()?.errorText || '')) missing.push(`${r.failure()?.errorText} ${r.url()}`); });
  if (before) await page.addInitScript(before);
  try { await page.goto(testing(url, card), { waitUntil: 'load', timeout: timeout * 1000 }); } catch (e) {
    await context.close();
    throw new CliError(/Timeout/.test(e.message) ? 'TIMEOUT' : 'NOT_FOUND', `${url} did not open: ${e.message.split('\n')[0]}`, 'is the address right and the server running?');
  }
  const look = () => page.evaluate(() => {
    const hosts = [...document.querySelectorAll('[data-embed]')];
    const canvas = [...document.querySelectorAll('canvas')].some((c) => !c.closest('[data-embed]')); // a game that is still loading
    return { game: !!window.__sample, canvas, ready: !!window.__sample?.ready, embeds: hosts.map((h) => ({ state: h.dataset.embed, reason: h.embed?.reason, asks: !!h.querySelector('.vibe-embed-button:not([hidden]):not([disabled])') })) };
  });
  let s = await look(), ready = false, note = '';
  const until = t0 + timeout * 1000;
  while (wait) {
    if (s.game ? s.ready : s.embeds.length ? s.embeds.every((e) => !['poster', 'loading'].includes(e.state) || (e.state === 'poster' && (e.asks || s.embeds.some((o) => o !== e && o.state !== 'poster' && o.state !== 'loading')))) : !s.canvas && Date.now() - t0 > 4000) { ready = true; break; }
    if (Date.now() > until) { note = s.game || s.embeds.length ? `not ready after ${timeout} s` : `there is a canvas, but the page never said it is ready (no window.__sample after ${timeout} s): still loading, or without the page contract`; break; }
    if (s.game && errors.length && Date.now() - t0 > 15000) { note = 'not ready, and there are errors'; break; }
    if (!s.game && s.embeds.length) await page.evaluate(() => { // a scene further down loads when it comes near the screen: go there, as a visitor does
      const e = [...document.querySelectorAll('[data-embed]')].find((h) => ['poster', 'loading'].includes(h.dataset.embed) && !h.querySelector('.vibe-embed-button:not([hidden]):not([disabled])'));
      if (e && (e.getBoundingClientRect().top > innerHeight || e.getBoundingClientRect().bottom < 0)) e.scrollIntoView({ block: 'center', behavior: 'instant' });
    });
    await page.waitForTimeout(200);
    s = await look();
  }
  if (!s.game && s.embeds.length) await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await page.evaluate(async () => { // the pictures further down the page load too, as they do for a visitor who scrolls
    for (const i of document.images) i.loading = 'eager';
    for (let t = 0; t < 100 && [...document.images].some((i) => i.getAttribute('src') && !i.complete); t++) await new Promise((r) => setTimeout(r, 100));
  });
  const broken = await page.evaluate(() => [...document.images].filter((i) => i.complete && i.getAttribute('src') && !i.naturalWidth).map((i) => i.src));
  missing.push(...broken.filter((u) => !missing.some((m) => m.endsWith(u))).map((u) => `not a picture: ${u}`));
  return { page, context, kind: s.game ? 'game' : s.embeds.length ? 'web' : 'plain', errors, missing, readyMs: Date.now() - t0, ready, note };
}

/** Is the picture drawn by the processor? Then times say nothing about a real machine. */
export const softwareGPU = (page) => page.evaluate(() => {
  const gl = document.createElement('canvas').getContext('webgl2'), i = gl?.getExtension('WEBGL_debug_renderer_info');
  const name = gl ? String(gl.getParameter(i ? i.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : 'none';
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return /swiftshader|llvmpipe|softpipe|none/i.test(name);
});

/** How much there is to see in a PNG: the spread of its brightness (0: one flat colour) and how many colours. */
export const measure = (page, png) => page.evaluate(async (src) => {
  const img = new Image(); img.src = src; await img.decode();
  const c = document.createElement('canvas'); c.width = 160; c.height = 90;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0, 160, 90);
  const d = g.getImageData(0, 0, 160, 90).data, n = d.length / 4, seen = new Set();
  let sum = 0, sq = 0;
  for (let i = 0; i < d.length; i += 4) { const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; sum += l; sq += l * l; seen.add((d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | d[i + 2] >> 4); }
  return { brightness: Math.round(sum / n), spread: Math.round(Math.sqrt(sq / n - (sum / n) ** 2) * 10) / 10, colours: seen.size };
}, `data:image/png;base64,${png.toString('base64')}`);

/** The numbers and words of `b` that differ from `a`: { speed: [0, 12.4] }. */
export function changes(a, b) {
  const out = {}, skip = new Set(['frame', 'time']);
  const near = (x, y) => (typeof x === 'number' && typeof y === 'number' ? Math.abs(x - y) <= 1e-3 * Math.max(1, Math.abs(x))
    : x && y && typeof x === 'object' && typeof y === 'object' ? [...new Set([...Object.keys(x), ...Object.keys(y)])].every((k) => near(x[k], y[k])) : x === y);
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (!skip.has(k) && !near(a[k], b[k])) out[k] = [tidy(a[k]), tidy(b[k])];
  return out;
}
/** A value of the state in one line. */
export const show = (v) => (v && typeof v === 'object' ? JSON.stringify(v) : String(v));
/** A picture of the page as it will settle: the game's clock ran on by itself, so fades and slides in CSS are finished first. */
export async function picture(page, file, options = {}) {
  await page.evaluate(() => { for (const a of document.getAnimations()) { try { a.finish(); } catch { /* one that never ends */ } } });
  return page.screenshot({ path: file, ...options });
}
/** Fingers on the glass (real touches, several at once): await touch.hold(['GAS', 'left']), then touch.hold([]) lifts them. */
export async function fingers(page) {
  const cdp = await page.context().newCDPSession(page);
  let down = false;
  return { async hold(names) {
    if (down) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); down = false; }
    if (!names.length) return;
    const at = await page.evaluate((list) => list.map((n) => { // a button by its words, or the stick's direction
      const seen = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden', mid = (e) => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width }; };
      const dir = { left: [-1, 0], right: [1, 0], up: [0, -1], forward: [0, -1], down: [0, 1], back: [0, 1] }[n.toLowerCase()], stick = [...document.querySelectorAll('.ui-touch-stick')].find(seen);
      if (dir && stick) { const m = mid(stick); return { x: m.x, y: m.y, to: { x: m.x + dir[0] * m.w * 0.48, y: m.y + dir[1] * m.w * 0.48 } }; }
      const b = [...document.querySelectorAll('.ui-touch-btn,button,[role=button]')].filter(seen).find((e) => (e.textContent || e.getAttribute('aria-label') || '').trim().toLowerCase() === n.toLowerCase());
      return b ? mid(b) : null;
    }), names);
    const lost = names.find((_, i) => !at[i]);
    if (lost) throw new CliError('BAD_ARGUMENTS', `nothing on the screen is called '${lost}'`, `on this screen: ${(await touchNames(page)).join(', ') || 'no buttons'}`);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at.map((p, id) => ({ x: p.x, y: p.y, id })) });
    if (at.some((p) => p.to)) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at.map((p, id) => ({ ...(p.to || { x: p.x, y: p.y }), id })) });
    down = true;
  } };
}
/** What a finger can press in the game: the touch buttons' words, and the stick's directions. */
export const touchNames = (page) => page.evaluate(() => {
  const seen = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
  return [...[...document.querySelectorAll('.ui-touch-btn')].filter(seen).map((e) => e.textContent.trim()), ...([...document.querySelectorAll('.ui-touch-stick')].some(seen) ? ['left', 'right', 'up', 'down'] : [])];
});
export const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36' };

/**
 * Let a pilot play: a module of the project whose default export looks at the state and says what to press next, e.g.
 *   export default (s) => (s.finished ? 'stop' : s.gateLeft > 0.05 ? 'drive+left' : s.gateLeft < -0.05 ? 'drive+right' : 'drive');
 * It is asked every `every` seconds of game time (its own `export const every`, 0.1) until it says 'stop' or `seconds` are over.
 */
export async function pilot(page, file, { seconds = 180, keys = {}, press, onState } = {}) {
  const m = await import(pathToFileURL(file).href), think = m.default, every = +m.every || 0.1;
  if (typeof think !== 'function') throw new CliError('BAD_ARGUMENTS', `${file} has no default export function`, "export default (state) => (state.finished ? 'stop' : 'drive')");
  let t = 0, last = '', since = 0; const moves = [];
  let state = await page.evaluate(() => { window.__sample.reset(); return window.__sample.step(0.1, { draw: 'none' }); });
  while (t < seconds) {
    const say = String(await think(tidy(state)) || 'wait');
    if (say === 'stop') { await press([]); if (last) moves.push(`${last}:${tidy(t - since)}`); return { stopped: true, seconds: tidy(t), state, moves }; }
    if (say !== last) { await press(say === 'wait' ? [] : say.split('+'), keys); if (last) moves.push(`${last}:${tidy(t - since)}`); last = say; since = t; }
    state = await page.evaluate((x) => window.__sample.step(x, { draw: 'none' }), every); t += every;
    if (onState) await onState(state, t);
  }
  await press([]);
  if (last) moves.push(`${last}:${tidy(t - since)}`);
  return { stopped: false, seconds: tidy(t), state, moves };
}
/** Numbers to three decimals, so an answer stays short. */
export const tidy = (v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : Array.isArray(v) ? v.map(tidy) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, tidy(x)])) : v);
/** 'drive+left' or 'KeyW' -> key codes, by the page's own names. */
export function keyCodes(names, keys) {
  return names.split('+').map((n) => {
    if (keys[n]) return keys[n];
    if (/^(Key[A-Z]|Digit\d|Arrow(Up|Down|Left|Right)|Space|Enter|Escape|Tab|Shift(Left|Right)|Control(Left|Right))$/.test(n)) return n;
    if (/^[a-z]$/i.test(n)) return `Key${n.toUpperCase()}`;
    throw new CliError('BAD_ARGUMENTS', `no key '${n}'`, `use a key code (KeyW, Space, ArrowLeft)${Object.keys(keys).length ? ` or one of this page's names: ${Object.keys(keys).join(', ')}` : ''}`);
  });
}
