import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import { gzipSync } from 'node:zlib';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));

// Dev server / build for the samples: a multi-page app rooted at samples/ (index.html lists them; each sample is a
// folder with its own index.html, served at /<name>/). Samples import the engine as the package `@vibe/engine`;
// inside this repository that resolves to ./src (a game that installs the package gets it from node_modules).
// Every samples/<name>/index.html is a page: a new sample folder needs no registration here (list it on
// samples/index.html for people). `public` (static files), `shared` (modules) and `dev` (loose dev pages) are not samples.
const NOT_SAMPLES = new Set(['public', 'shared', 'dev']);
const SAMPLES = fs.readdirSync(here('./samples'), { withFileTypes: true })
  .filter((d) => d.isDirectory() && !NOT_SAMPLES.has(d.name) && fs.existsSync(here(`./samples/${d.name}/index.html`)))
  .map((d) => d.name).sort();
// Two build passes (npm run build runs both). The first builds the games; the second, `vite build --mode extras`, builds
// the pages that are not games: the Asset library (samples/assets/, whose 3D previews import engine and demo modules)
// the sound check page (samples/sound-check/) and the starters (samples/starter-*). Built together with the games, their imports make Rollup split the code the
// demos share into many small chunks (with three demos each loaded 7 to 11 scripts instead of 4). Built apart, each
// demo loads 2 (its own chunk and the one the two demos share); the extra pages get their own chunks next to theirs.
const isExtra = (name) => name === 'assets' || name === 'sound-check' || name.startsWith('starter-');
const input = {};
for (const s of SAMPLES) if (!isExtra(s)) input[s] = here(`./samples/${s}/index.html`);
const extraInput = { index: here('./samples/index.html') }; // the front page: its 3D scene uses the engine too
for (const s of SAMPLES) if (isExtra(s)) extraInput[s] = here(`./samples/${s}/index.html`);

// Static hosts do not always negotiate HTTP compression. Use the same
// single source of truth for map tools, the dev server and the game.
// Every city's <city>/map/city.json is served as <city>/map/city.json.gz too, and cut into regions of 1,024 m as
// <city>/map/area/index.json.gz and regions/<i>_<j>.json.gz (tools/split-map.mjs, less the far boxes), which a phone
// loads round the car in place of the whole (samples/shared/travel/area.js). None of them is committed.
const mapPath = (city) => here(`./samples/public/${city}/map/city.json`);
const mapCities = fs.readdirSync(here('./samples/public')).filter((c) => fs.existsSync(mapPath(c)));
const packMap = (city) => gzipSync(fs.readFileSync(mapPath(city)), { level: 9 });
const areas = new Map(); // city -> { at: the city.json's time, files }
async function areaFiles(city) {
  const at = fs.statSync(mapPath(city)).mtimeMs;
  if (areas.get(city)?.at !== at) {
    const { splitMap } = await import('./tools/split-map.mjs');
    const { index, regions } = splitMap(JSON.parse(fs.readFileSync(mapPath(city), 'utf8')), { far: false });
    areas.set(city, { at, files: new Map([['index.json', JSON.stringify(index)], ...[...regions].map(([key, text]) => [`regions/${key}.json`, text])]) });
  }
  return areas.get(city).files;
}
// Atlanta's second map (metro.json.gz, lots.json.gz) is cut for phones the same way (samples/atlanta-drive/tools/regions.mjs), as atlanta/map/metro/.
const metroPaths = ['metro', 'lots'].map((f) => here(`./samples/public/atlanta/map/${f}.json.gz`));
let metro = null; // { at: the maps' times, files }
async function metroFiles() {
  const at = [...metroPaths, mapPath('atlanta')].map((f) => fs.statSync(f).mtimeMs).join();
  if (metro?.at !== at) {
    const [{ cutMetro }, { readMetro }] = await Promise.all([import('./samples/atlanta-drive/tools/regions.mjs'), import('./samples/atlanta-drive/tools/maps.mjs')]);
    metro = { at, files: cutMetro(readMetro(), JSON.parse(fs.readFileSync(mapPath('atlanta'), 'utf8'))) };
  }
  return metro.files;
}
const compressedMap = {
  name: 'city-map-gzip',
  configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      const m = /\/([\w-]+)\/map\/(?:city\.json|area\/(.+\.json)|(metro)\/([\w-]+\.json))\.gz$/.exec(req.url.split('?')[0]);
      if (!m || !mapCities.includes(m[1])) return next();
      try {
        const part = m[3] ? m[1] === 'atlanta' && (await metroFiles()).get(m[4]) : m[2] && (await areaFiles(m[1])).get(m[2]);
        if ((m[2] || m[3]) && !part) return next();
        res.setHeader('Content-Type', 'application/gzip');
        res.end(part ? gzipSync(part, { level: 9 }) : packMap(m[1]));
      } catch (e) { next(e); }
    });
  },
  async generateBundle() {
    for (const city of mapCities) {
      this.addWatchFile(mapPath(city));
      this.emitFile({ type: 'asset', fileName: `${city}/map/city.json.gz`, source: packMap(city) });
      for (const [name, text] of await areaFiles(city)) this.emitFile({ type: 'asset', fileName: `${city}/map/area/${name}.gz`, source: gzipSync(text, { level: 9 }) });
    }
    for (const f of metroPaths) this.addWatchFile(f);
    for (const [name, text] of await metroFiles()) this.emitFile({ type: 'asset', fileName: `atlanta/map/metro/${name}.gz`, source: gzipSync(text, { level: 9 }) });
  },
};

// BASE_PATH=/web-engine/ builds for GitHub Pages (a project site under a sub-path): the engine's and the samples'
// asset URLs go through import.meta.env.BASE_URL, so nothing else changes (`npm run deploy`, tools/deploy-pages.mjs).
export default defineConfig(({ mode }) => ({
  base: process.env.BASE_PATH || '/',
  root: here('./samples'),
  plugins: mode === 'extras' ? [] : [compressedMap],
  // VITE_CACHE_DIR: a dev server's pre-bundled deps of its own (worktrees that share one node_modules otherwise
  // re-optimise each other's: '504 Outdated Optimize Dep')
  ...(process.env.VITE_CACHE_DIR ? { cacheDir: process.env.VITE_CACHE_DIR } : {}),
  server: { port: 5190, strictPort: true, fs: { allow: [here('.')] } },
  // the second pass adds to dist/ (and leaves the public files the first one copied)
  ...(mode === 'extras' ? { publicDir: false } : {}),
  build: mode === 'extras'
    ? { target: 'es2022', outDir: here('./dist'), emptyOutDir: false, rollupOptions: { input: extraInput } }
    : { target: 'es2022', outDir: here('./dist'), emptyOutDir: true, rollupOptions: { input } },
  // module workers (the building worker's graph has dynamic imports, which IIFE workers cannot split)
  worker: { format: 'es' },
  resolve: {
    alias: [
      { find: /^@vibe\/engine\/(core|physics|render|anim|input|camera|audio|ui|world|web|stage)$/, replacement: `${here('./src')}/$1/index.js` },
      { find: /^@vibe\/engine$/, replacement: here('./src/index.js') },
    ],
  },
}));
