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
const input = { index: here('./samples/index.html') };
for (const s of SAMPLES) if (!isExtra(s)) input[s] = here(`./samples/${s}/index.html`);
const extraInput = {};
for (const s of SAMPLES) if (isExtra(s)) extraInput[s] = here(`./samples/${s}/index.html`);

// Static hosts do not always negotiate HTTP compression. Use the same
// single source of truth for map tools, the dev server and the game.
// Every city's <city>/map/city.json is served as <city>/map/city.json.gz too.
const mapPath = (city) => here(`./samples/public/${city}/map/city.json`);
const mapCities = fs.readdirSync(here('./samples/public')).filter((c) => fs.existsSync(mapPath(c)));
const packMap = (city) => gzipSync(fs.readFileSync(mapPath(city)), { level: 9 });
const compressedMap = {
  name: 'city-map-gzip',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const city = mapCities.find((c) => req.url.split('?')[0].endsWith(`/${c}/map/city.json.gz`));
      if (!city) return next();
      res.setHeader('Content-Type', 'application/gzip');
      res.end(packMap(city));
    });
  },
  generateBundle() {
    for (const city of mapCities) {
      this.addWatchFile(mapPath(city));
      this.emitFile({ type: 'asset', fileName: `${city}/map/city.json.gz`, source: packMap(city) });
    }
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
      { find: /^@vibe\/engine\/(core|physics|render|anim|input|camera|audio|ui|world)$/, replacement: `${here('./src')}/$1/index.js` },
      { find: /^@vibe\/engine$/, replacement: here('./src/index.js') },
    ],
  },
}));
