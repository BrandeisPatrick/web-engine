// Shared by the checks in tools/checks (docs/CHECKS.md): where their output goes, a city's baked map, a city page
// opened in headless Chrome, and an SVG drawing saved as a PNG.
//   CHECKS_OUT   the output folder (default: web-engine-checks under the system temp folder)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, startVite, launchChrome, resolvePage, watchErrors, loadSample } from '../../test/browser/playwright.config.mjs';

export { parseArgs };
export const repoRoot = fileURLToPath(new URL('../../', import.meta.url));

/** The output folder (and a sub-folder of it), created. */
export function outDir(...sub) {
  const d = path.join(process.env.CHECKS_OUT || path.join(os.tmpdir(), 'web-engine-checks'), ...sub);
  fs.mkdirSync(d, { recursive: true });
  return d;
}

/** The game page of each baked city. */
export const CITY_PAGE = { atlanta: 'atlanta-drive', chicago: 'chicago-drive', miami: 'miami-drive', nyc: 'nyc-night' };

/**
 * A baked map: a city name (samples/public/<city>/map/city.json) or a path to any city.json.
 * @returns {{ name: string, file: string, data: any }}
 */
export function cityMap(arg) {
  if (!arg) throw new Error(`name a city (${Object.keys(CITY_PAGE).join(', ')}) or a city.json`);
  const file = /\.json$/.test(arg) ? path.resolve(arg) : path.join(repoRoot, 'samples/public', arg, 'map/city.json');
  if (!fs.existsSync(file)) throw new Error(`no map at ${file}`);
  const name = /\.json$/.test(arg) ? path.basename(path.dirname(path.dirname(file))) : arg;
  return { name, file, data: JSON.parse(fs.readFileSync(file, 'utf8')) };
}

/** A city's designed-map edits (samples/<page>/map-edits.json, tools/map-edits.mjs), or none. */
export function mapEdits(name) {
  const f = path.join(repoRoot, 'samples', CITY_PAGE[name] || `${name}-drive`, 'map-edits.json');
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).edits : [];
}

/**
 * Open a page of this repository in headless Chrome at `size` and wait for it to be ready. `id` is a page id
 * (atlanta-drive, ...) or a city name. Resolves { page, errors, close }; `window.__sample.game` is a city's game.
 */
export async function openPage(id, query = '', { size = [1280, 800], timeout = 240000 } = {}) {
  const vite = await startVite(), browser = await launchChrome();
  const close = async () => { await Promise.race([Promise.all([browser.close(), vite.close()]), new Promise((r) => setTimeout(r, 15000))]); };
  try {
    const page = await (await browser.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: 1 })).newPage();
    const errors = watchErrors(page), at = await resolvePage(vite, CITY_PAGE[id] || id);
    if (!at) throw new Error(`no page '${id}'`);
    const s = await loadSample(page, `${vite.base}${at}?${query}`, errors, { timeout });
    if (s.status !== 'ready') throw new Error(`${id}: ${s.status} ${s.note} ${errors.slice(0, 3).join(' | ')}`);
    return { page, errors, close };
  } catch (e) { await close(); throw e; }
}

/** Save an SVG drawing as `out`: the SVG itself for .svg, else a PNG rendered in headless Chrome at its own size. */
export async function saveSvg(svg, out, w, h) {
  if (out.endsWith('.svg')) { fs.writeFileSync(out, svg); return; }
  const browser = await launchChrome();
  try {
    const page = await browser.newPage({ viewport: { width: Math.ceil(w), height: Math.ceil(h) }, deviceScaleFactor: 1 });
    await page.setContent(`<body style="margin:0">${svg}</body>`);
    await page.screenshot({ path: out });
  } finally { await browser.close(); }
}

/** Distance from (x, z) to the segment a-b in the bake frame (x east, z south, metres). */
export const segDist = (x, z, a, b) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z);
};
