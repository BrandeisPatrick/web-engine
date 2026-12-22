// Shared by the checks in tools/checks (docs/CHECKS.md): where their output goes, a city's baked map, a city page
// opened in headless Chrome, the browser harness's helpers, and an SVG drawing saved as a PNG.
//   CHECKS_OUT   the output folder (default: web-engine-checks under the system temp folder)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { repoRoot, parseArgs, startVite, serveStatic, builtDist, launchChrome, headlessArgs, resolvePage, watchErrors, loadSample, pageTotals, formatTable } from '../../test/browser/playwright.config.mjs';
import { CITY_PAGE, mapEdits } from '../map-edits.mjs';

export { parseArgs, CITY_PAGE, mapEdits }; // (a city's designed-map edits: tools/map-edits.mjs)
// the browser harness's helpers, for the checks (tools/ reaches test/browser through this file only: docs/bigmaps/layers.md)
export { repoRoot, startVite, serveStatic, builtDist, launchChrome, headlessArgs, resolvePage, watchErrors, loadSample, pageTotals, formatTable };

/** The output folder (and a sub-folder of it), created. */
export function outDir(...sub) {
  const d = path.join(process.env.CHECKS_OUT || path.join(os.tmpdir(), 'web-engine-checks'), ...sub);
  fs.mkdirSync(d, { recursive: true });
  return d;
}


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

/**
 * A city's world in Node as its game builds the roads, the signals and the parked cars (MapWorld headless: no
 * traffic, streaming or physics; the game's road options and map changes), from this engine or another commit's
 * `src` folder; needs the canvas shim (--import ./test/helpers/dom-shim.mjs). Resolves { world, engine: that
 * src's world/index.js, traffic: the game's traffic per tier (samples/shared/fleet.js CITY_TRAFFIC) }.
 * Beside the city's own: roadside and walls (MapWorld's options, their kits loaded), roads (more road options), map (a
 * map read already), ground (hills.mjs hills: the city's real heights),
 * edges: false (its designed map ends left out: they are the small map's).
 */
export async function cityWorld(city, src = path.join(repoRoot, 'src'), { pilot = false, roadside, walls, roads, map: own, ground, edges = true } = {}) {
  const json = (p) => JSON.parse(fs.readFileSync(path.join(repoRoot, p), 'utf8'));
  const C = {
    atlanta: async () => { const d = await import('../../samples/atlanta-drive/dress.js'); return { prep: (map) => d.prepareAtlanta(map, (k) => k === 'pilot' && pilot), roads: pilot ? { ...d.ATL_ROADS, viaduct: true, relief: true } : d.ATL_ROADS, edges: { inset: 6, designed: json('samples/atlanta-drive/edges.json').ends } }; },
    chicago: async () => ({ roads: (await import('../../samples/chicago-drive/dress.js')).CHI_ROADS }),
    nyc: async () => ({ roads: { bridgeRules: true, markings: 'nyc' } }),
    // Ocean Drive two-way, as Miami's world.js has it
    miami: async () => ({ prep: (m) => { for (const r of m.roads) if (r.n === 'Ocean Drive' && r.c !== 'footway' && r.o) { delete r.o; r.l = Math.max(2, r.l || 2); } return m; }, roads: { bridgeRules: true } }),
  }[city];
  if (!C) throw new Error(`no city '${city}' (${Object.keys(CITY_PAGE).join(', ')})`);
  const o = await C(), engine = await import(path.join(fs.realpathSync(src), 'world/index.js'));
  const THREE = await import('three');
  let map = own || json(`samples/public/${city}/map/city.json`);
  if (o.prep) map = o.prep(map);
  const world = new engine.MapWorld({ scene: new THREE.Scene(), renderer: null, ...(ground ? ground({ map, farlandUrl: false }) : { terrain: false, data: { map, farlandUrl: false } }), traffic: false, streaming: false, physics: false, roads: { ...o.roads, ...roads }, roadside, walls, verge: true, ...(edges && o.edges && { edges: o.edges }) });
  await world.load(() => {});
  return { world, engine, traffic: (await import('../../samples/shared/fleet.js')).CITY_TRAFFIC[CITY_PAGE[city]] };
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

/** An RGBA picture (w x h, Uint8Array w * h * 4) as a PNG data URL, for an SVG <image>. */
export function pngDataUrl(w, h, rgba) {
  const crc = (b) => { let c = ~0; for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
  const chunk = (type, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(type, 4, 'latin1'); data.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + data.length)), 8 + data.length); return b; };
  const raw = Buffer.alloc(h * (1 + w * 4));
  for (let y = 0; y < h; y++) Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (1 + w * 4) + 1);
  const hd = Buffer.alloc(13); hd.writeUInt32BE(w, 0); hd.writeUInt32BE(h, 4); hd[8] = 8; hd[9] = 6;
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', hd), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
  return `data:image/png;base64,${png.toString('base64')}`;
}

/** Distance from (x, z) to the segment a-b in the bake frame (x east, z south, metres). */
export const segDist = (x, z, a, b) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z);
};

/**
 * The vertex, index and instance arrays the meshes under `root` still hold on the CPU (three keeps them until an upload
 * releases them: render/Memory.js), by the mesh's name or its nearest named parent's: [[name, bytes, meshes]], largest
 * first. Self-contained: a page runs it as it is (page.evaluate(heldArrays, ...)).
 */
export function heldArrays(root, top = 12) {
  const by = new Map(), seen = new Set();
  const bytes = (a) => (a && a.array && !seen.has(a.array) ? (seen.add(a.array), a.array.byteLength) : 0);
  root.traverse((o) => {
    const g = o.geometry;
    if (!g) return;
    let b = bytes(g.index), n = o;
    for (const k in g.attributes) b += bytes(g.attributes[k]);
    b += bytes(o.instanceMatrix) + bytes(o.instanceColor);
    while (n && !n.name) n = n.parent;
    const k = n ? n.name : o.type, e = by.get(k) || [k, 0, 0];
    e[1] += b; e[2]++; by.set(k, e);
  });
  return [...by.values()].sort((a, b) => b[1] - a[1]).slice(0, top);
}

/**
 * Where the typed arrays reachable from `root` (a world) live: their buffers' bytes (each buffer once) by the property
 * path that first reaches it, cut to `depth` keys, list indices folded ([]): [[path, bytes]], largest first, and the
 * total. Breadth first, so a buffer counts under its shortest path. Self-contained, for a page as well.
 */
export function typedArrays(root, { depth = 3, top = 30, name = 'world' } = {}) {
  const seen = new Set([root]), bufs = new Set(), by = new Map(), q = [[root, name]];
  let total = 0;
  for (let i = 0; i < q.length; i++) {
    const [o, path] = q[i];
    if (ArrayBuffer.isView(o) || o instanceof ArrayBuffer) {
      const b = o.buffer || o;
      if (bufs.has(b)) continue;
      bufs.add(b); total += b.byteLength;
      const k = path.split('.').slice(0, depth + 1).join('.');
      by.set(k, (by.get(k) || 0) + b.byteLength);
      continue;
    }
    const add = (k, v) => {
      if (!v || typeof v !== 'object' || seen.has(v) || k === 'parent' || k === 'scene' || k === 'renderer') return;
      seen.add(v); q.push([v, k === '[]' ? `${path}[]` : `${path}.${k}`]);
    };
    try { // (a getter or an odd collection that throws is passed over)
      if (o instanceof Map) for (const v of o.values()) add('[]', v);
      else if (o instanceof Set) for (const v of o) add('[]', v);
      else if (Array.isArray(o)) for (let j = 0; j < o.length; j++) add('[]', o[j]);
      else for (const k of Object.keys(o)) add(k, o[k]);
    } catch { /* passed over */ }
  }
  return { total, top: [...by].sort((a, b) => b[1] - a[1]).slice(0, top) };
}
