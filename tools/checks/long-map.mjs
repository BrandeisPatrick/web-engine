// What a map's length costs the engine (docs/CHECKS.md): the city kit dressed as Atlanta on the synthetic long map of
// test/fixtures/long-map.mjs (samples/dev/long-map.html: one freeway north, an interchange every 2 to 3 km, buildings
// along both sides), loaded at each length and tier in headless Chrome on the real GPU, vsync off, render scale held at 1.
// Per run: the load by MapWorld's own phases (stats.loadPhases) and the kit's total with its warm-up; the JS heap's
// high-water mark while loading (garbage included), and after a forced GC (performance.memory, as npm run perf reads
// it: ArrayBuffers included, their share beside it) at ready and after standing; the ground raster, the colliders,
// what the load posts to the traffic worker;
// the frame standing (the view up the freeway GPU-synchronised as npm run perf times it, its triangles, and the played
// frame with the car held) and driving the freeway at up to 30 m/s (the played frame, the world's share, the longest
// frame's split, the tiles streamed). Then each number per kilometre (least squares over the lengths) and where it meets
// its limit; a length that does not load is listed with its error. Nothing is judged: rerun after each step of the
// map-growth plan and compare.
//   node tools/checks/long-map.mjs [--km=5,10,20] [--tiers=desktop,mobile] [--angle=0] [--stand=5] [--drive=40] [--json=out.json]
//     [--shots=prefix]   (a picture standing and at the end of the drive: <prefix>-<km>km-<tier>-stand.jpg, -drive.jpg)
// A measurement: on a shared machine run it in the main GPU queue under quiet.sh (docs/CHECKS.md, last section).
import fs from 'node:fs';
import path from 'node:path';
import { isMain } from '../cli.mjs';
import { parseArgs, repoRoot } from './lib.mjs';
import { startVite, launchChrome, headlessArgs, watchErrors, loadSample, formatTable } from '../../test/browser/playwright.config.mjs';

const MB = 1048576;
const VIEWS = JSON.parse(fs.readFileSync(path.join(repoRoot, 'bench/budgets.json'), 'utf8')).views;
const TIER = { desktop: VIEWS['atlanta-drive'], mobile: VIEWS['atlanta-drive-mobile'] }; // size, ms and heap budgets

// ------------------------------------------------------------------------------------------------ in the page
/** Before the page's scripts: the size of every worker's 'init' message (typed arrays by their bytes, the rest about
 *  8 bytes a number and 2 a character), as posted; the heap's high-water mark, sampled every 100 ms (garbage not yet collected included). */
function watchLoad() {
  const posts = window.__posts = [];
  window.__peak = 0;
  setInterval(() => { window.__peak = Math.max(window.__peak, performance.memory.usedJSHeapSize); }, 100);
  const size = (v, seen) => {
    if (v === null || typeof v !== 'object') return typeof v === 'string' ? 2 * v.length : 8;
    if (ArrayBuffer.isView(v) || v instanceof ArrayBuffer) return v.byteLength;
    if (seen.has(v)) return 0;
    seen.add(v);
    let b = 0; for (const k in v) b += size(v[k], seen);
    return b;
  };
  const post = Worker.prototype.postMessage;
  Worker.prototype.postMessage = function (m, t) { if (m && m.type === 'init') posts.push(size(m, new Set())); return post.call(this, m, t); };
}

/** The load: phases, totals, the raster, colliders, counts; render scale held at 1 from here on. */
function pageLoad() {
  const g = window.__sample.game, E = g.engine, w = g.world, s = w.stats, r = w.raster;
  E.adaptive = false; E.setRenderScale(1);
  return { phases: s.loadPhases, worldMs: s.loadMs, peakMB: window.__peak / 1048576, readyMs: g.loadMs, warmMs: g.shell.warm && g.shell.warm.ms,
    rasterMB: (r.bytes ?? r.data.byteLength) / 1048576, raster: `${r.w}x${r.h}`, colliders: s.colliders, roads: s.roads, buildings: s.buildings, trees: s.trees,
    tiles: s.streaming ? s.streaming.tiles : 0, vehicles: s.vehicles, postedMB: (window.__posts || []).reduce((a, b) => a + b, 0) / 1048576 };
}

/** The view up the freeway from the start, GPU-synchronised (window.__sample.bench, as npm run perf); the loop resumed. */
async function pageBench({ repeats, frames }) {
  const s = window.__sample;
  s.pose('stand'); await s.settle();
  const ms = []; for (let i = 0; i < repeats; i++) ms.push(s.bench(frames));
  const info = s.info();
  s.resume();
  return { ms: ms.sort((a, b) => a - b)[repeats >> 1], drawCalls: info.drawCalls, triangles: info.triangles };
}

/** Played frames for `secs` after `settle` s: the car held still, or (drive) up the freeway at up to 30 m/s in whichever
 *  of its three lanes is clear furthest ahead, 10 m short of a vehicle. Per tick its start, its ms, the world system's
 *  and the render's ms, the car's speed, the heap. */
function pageRecord({ secs, settle, drive }) {
  const SM = window.__sample, E = SM.engine, g = SM.game, p = g.player, vc = p.vc, T = g.world.traffic, St = g.world.streamer;
  const st = g.start, fx = -Math.sin(st.h), fz = -Math.cos(st.h), hits = [];
  const orig = p.drive.bind(p), tick = E.tick, rows = [];
  let lane = 0;
  const clear = (along, off, v) => { // metres clear ahead in the lane `off` m right of the start's line
    if (T) for (let d = 8; d < 12 + 2 * v; d += 3) {
      const ax = st.x + fx * (along + d) - fz * off, az = st.z + fz * (along + d) + fx * off;
      hits.length = 0; T.queryColliders(ax, az, 1.5, hits);
      if (hits.some((h) => ax > h.minX - 1 && ax < h.maxX + 1 && az > h.minZ - 1 && az < h.maxZ + 1)) return d;
    }
    return Infinity;
  };
  p.drive = () => {
    if (!drive) return orig({ throttle: 0, brake: 1, steer: 0, handbrake: false });
    const x = vc.position.x, z = vc.position.z, v = Math.abs(vc.speed || 0), along = (x - st.x) * fx + (z - st.z) * fz;
    const free = [0, 3.7, 7.4].map((off) => clear(along, off, v)), best = free.indexOf(Math.max(...free));
    if (free[best] > free[lane] + 15) lane = best;
    const ahead = along + 8 + 0.5 * v, off = 3.7 * lane, tx = st.x + fx * ahead - fz * off, tz = st.z + fz * ahead + fx * off;
    let err = Math.atan2(-(tx - x), -(tz - z)) - vc.heading;
    while (err > Math.PI) err -= 2 * Math.PI; while (err < -Math.PI) err += 2 * Math.PI;
    const allow = Math.min(30, Math.sqrt(Math.max(0, 8 * (free[lane] - 10))));
    orig({ throttle: v < allow - 1 ? 1 : v < allow ? 0.3 : 0, brake: v > allow + 1 ? Math.min(1, (v - allow) / 5) : 0, steer: Math.max(-1, Math.min(1, -2 * err)), handbrake: false });
  };
  let rec = false, x0 = 0, z0 = 0, b0 = 0;
  E.tick = function (dt) {
    if (!rec) return tick.call(this, dt);
    const a = performance.now();
    tick.call(this, dt);
    rows.push([a, performance.now() - a, E.systems.find((s) => s.__name === 'world').__ms, E.profiler.cpu.get('render').last, Math.abs(vc.speed || 0), performance.memory.usedJSHeapSize]);
  };
  const q = (s, f) => +s[Math.min(s.length - 1, Math.floor(f * s.length))].toFixed(2), mean = (a) => +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2);
  return new Promise((resolve) => setTimeout(() => {
    rec = true; x0 = vc.position.x; z0 = vc.position.z; b0 = St ? St.stats.builds : 0;
    setTimeout(() => {
      rec = false; E.tick = tick; p.drive = orig;
      const iv = rows.slice(1).map((r, k) => r[0] - rows[k][0]), s = [...iv].sort((a, b) => a - b), col = (i) => rows.slice(0, -1).map((r) => r[i]);
      const w = rows[iv.indexOf(s[s.length - 1])]; // the longest frame's tick: its ms, the world's, the render's (the rest of it is outside the tick)
      resolve({ frames: iv.length, median: q(s, 0.5), p95: q(s, 0.95), p99: q(s, 0.99), max: q(s, 1), over50: iv.filter((x) => x > 50).length,
        worst: { tick: +w[1].toFixed(1), world: +w[2].toFixed(1), render: +w[3].toFixed(1) },
        tick: mean(col(1)), world: mean(col(2)), render: mean(col(3)), top: +Math.max(...col(4)).toFixed(1), metres: Math.round(Math.hypot(vc.position.x - x0, vc.position.z - z0)),
        heapMaxMB: +(Math.max(...col(5)) / 1048576).toFixed(0), tileBuilds: St ? St.stats.builds - b0 : 0 });
    }, secs * 1000);
  }, settle * 1000));
}

// ------------------------------------------------------------------------------------------------- the runs
/** One page load at `km` and `tier`: every number above. */
async function run(browser, vite, { km, tier, angle, stand, drive, shots }) {
  const [w, h] = TIER[tier].size.split('x').map(Number);
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  try {
    await ctx.addInitScript(watchLoad);
    const page = await ctx.newPage(), errors = watchErrors(page), cdp = await ctx.newCDPSession(page);
    const heap = async () => {
      for (let i = 0; i < 2; i++) await cdp.send('HeapProfiler.collectGarbage');
      const u = await cdp.send('Runtime.getHeapUsage'), used = await page.evaluate(() => performance.memory.usedJSHeapSize);
      return { MB: +(used / MB).toFixed(0), buffersMB: +(u.backingStorageSize / MB).toFixed(0) };
    };
    const s = await loadSample(page, `${vite.base}/dev/long-map.html?km=${km}&angle=${angle}&autostart=1&quality=${tier}`, errors, { timeout: 600000 });
    if (s.status !== 'ready') throw new Error(`${km} km ${tier}: ${s.note} ${errors.slice(0, 3).join(' | ')}`);
    const load = await page.evaluate(pageLoad), heapLoad = await heap();
    const still = await page.evaluate(pageRecord, { secs: stand, settle: 3, drive: false }), heapStand = await heap();
    const shot = (what) => shots && page.screenshot({ path: `${shots}-${km}km-${tier}-${what}.jpg`, type: 'jpeg', quality: 80 });
    await shot('stand');
    const bench = await page.evaluate(pageBench, { repeats: 3, frames: 24 });
    const moving = await page.evaluate(pageRecord, { secs: drive, settle: 8, drive: true });
    await shot('drive');
    return { km, tier, angle, loadSampleMs: s.loadMs, ...load, heapLoad, heapStand, bench, still, moving, errors: errors.slice(0, 3) };
  } finally { await ctx.close(); }
}

// least squares slope and intercept of y over x
const fit = (xs, ys) => {
  const n = xs.length, mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  const b = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0) / (xs.reduce((a, x) => a + (x - mx) ** 2, 0) || 1);
  return { per: b, at0: my - b * mx };
};
const PHASES = ['Terrain surface', 'Road network', 'Buildings', 'Street furniture', 'Traffic', 'Finalising'];
const COLS = {
  'load s': (r) => r.worldMs / 1000, 'ready s': (r) => r.readyMs / 1000,
  ...Object.fromEntries(PHASES.map((p) => [`${p} s`, (r) => (r.phases[p] || 0) / 1000])),
  'raster MB': (r) => r.rasterMB, colliders: (r) => r.colliders, 'to traffic MB': (r) => r.postedMB,
  'heap high-water loading MB': (r) => r.peakMB, 'heap MB': (r) => r.heapLoad.MB, 'buffers MB': (r) => r.heapLoad.buffersMB, 'heap standing MB': (r) => r.heapStand.MB,
  'still GPU ms': (r) => r.bench.ms, 'still frame ms': (r) => r.still.median, 'still tick ms': (r) => r.still.tick, 'still world ms': (r) => r.still.world,
  'drive frame ms': (r) => r.moving.median, 'drive p99 ms': (r) => r.moving.p99, 'drive max ms': (r) => r.moving.max, 'drive >50': (r) => r.moving.over50,
  'drive max: world ms': (r) => r.moving.worst.world, 'drive max: render ms': (r) => r.moving.worst.render, 'drive tile builds': (r) => r.moving.tileBuilds,
  'view triangles k': (r) => r.bench.triangles / 1000, 'view draw calls': (r) => r.bench.drawCalls,
  'drive world ms': (r) => r.moving.world, 'drive heap max MB': (r) => r.moving.heapMaxMB,
};
const fmt = (v) => (Math.abs(v) >= 100 ? Math.round(v) : +v.toFixed(Math.abs(v) >= 10 ? 1 : 2));

/** The table of one tier: a row per number, a column per length, then per km, and the length where heap and frame meet their limits. */
function report(rows, tier) {
  const failed = rows.filter((r) => r.tier === tier && r.error).map((r) => `${r.km} km did not load: ${r.error}`).join('\n');
  const R = rows.filter((r) => r.tier === tier && !r.error).sort((a, b) => a.km - b.km);
  if (!R.length) return failed;
  const km = R.map((r) => r.km), b = TIER[tier];
  const lines = Object.entries(COLS).map(([name, f]) => {
    const ys = R.map(f), L = fit(km, ys);
    return { number: name, ...Object.fromEntries(R.map((r, i) => [`${r.km} km`, fmt(ys[i])])), 'per km': R.length > 1 ? fmt(L.per) : '-', _L: L };
  });
  const limit = (name, cap) => { const L = lines.find((l) => l.number === name)._L; return L.per > 0 ? `${name} reaches ${cap} at about ${Math.round((cap - L.at0) / L.per)} km` : `${name} does not grow`; };
  const notes = R.length > 1 ? [limit('heap standing MB', b.heapMB), limit('still GPU ms', b.ms), limit('view triangles k', b.triangles / 1000), limit('drive frame ms', 33.3)] : [];
  return `\n${tier} (${b.size}, angle ${R[0].angle} deg; ${R.map((r) => `${r.km} km: ${r.roads} roads, ${r.buildings} buildings, ${r.trees} trees, raster ${r.raster}, ${r.tiles} tiles, ${r.vehicles} cars, drove ${r.moving.metres} m at up to ${r.moving.top} m/s`).join('; ')})\n`
    + `${formatTable(lines.map(({ _L, ...l }) => l))}\n${[...notes, failed].filter(Boolean).join('\n')}`;
}

export async function measure({ kms = [5, 10, 20], tiers = ['desktop', 'mobile'], angle = 0, stand = 5, drive = 40, shots = '' } = {}) {
  const vite = await startVite(), browser = await launchChrome({ args: [...headlessArgs, '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
  const rows = [];
  try {
    for (const tier of tiers) for (const km of kms) {
      const r = await run(browser, vite, { km, tier, angle, stand, drive, shots }).catch((e) => ({ km, tier, angle, error: e.message.split('\n')[0].slice(0, 300) }));
      console.log(r.error ? `${km} km ${tier}: ${r.error}` : `${km} km ${tier}: ready in ${(r.readyMs / 1000).toFixed(1)} s, heap ${r.heapStand.MB} MB, drive ${r.moving.median} ms${r.errors.length ? `, page errors: ${r.errors.join(' | ')}` : ''}`);
      rows.push(r);
    }
  } finally { await browser.close(); await vite.close(); }
  return rows;
}

if (isMain(import.meta.url)) {
  const a = parseArgs(), list = (v, d) => (v ? String(v).split(',') : d);
  const rows = await measure({ kms: list(a.km, [5, 10, 20]).map(Number), tiers: list(a.tiers, ['desktop', 'mobile']), angle: +a.angle || 0, stand: +a.stand || 5, drive: +a.drive || 40, shots: a.shots || '' });
  if (a.json) fs.writeFileSync(a.json, JSON.stringify(rows, null, 1));
  for (const t of ['desktop', 'mobile']) console.log(report(rows, t));
  process.exit(0);
}
