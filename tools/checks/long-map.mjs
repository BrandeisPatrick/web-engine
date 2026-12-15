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
// --heap: what the load allocated (garbage included) and what is still live after a forced GC at ready, each by the
// function that allocated it (V8's sampling heap profiler, the top 12 or --top=N; a second page load for the live part).
// With --heap also what was promoted while loading (lived through the young collections: what stays and the old garbage a
// full collection frees later; a third page load). --held: at ready, the arrays the meshes still hold on the CPU by mesh
// and every typed array reachable from the world by where it hangs (lib.mjs heldArrays, typedArrays).
// --arrays: the large arrays (1 MB and up: typed arrays, ArrayBuffers, canvas pixel reads) the load made, summed by where,
// and of them what is still in memory at ready (live, or garbage no collection has freed yet: what the drive starts
// with); the constructors are wrapped, so the load is slower; arrays made in a worker are not seen.
// --cpu: where the load's time went, the self time of each function while loading (V8's CPU profiler, the top 12 or
// --top=N; the profiler slows the load, so read the shares, not the total).
// --page=<city page> measures a real city's load the same way (atlanta-drive: phases, ready, heap high-water, heap at
// ready before and after a GC with the ArrayBuffers' share, with --heap the allocations), standing only: no drive, no
// length.
//   node tools/checks/long-map.mjs [--km=5,10,20] [--tiers=desktop,mobile] [--angle=0] [--stand=5] [--drive=40] [--held] [--json=out.json]
//     [--shots=prefix]   (a picture standing and at the end of the drive: <prefix>-<km>km-<tier>-stand.jpg, -drive.jpg)
//   node tools/checks/long-map.mjs --page=atlanta-drive [--tiers=...] [--heap] [--cpu] [--held] [--arrays] [--json=out.json]
// --query=<a&b=c> adds to every page's URL (a city's switches: nowalls, nostreetkit, ...: what a part of it costs).
// --dist=<folder> serves a built copy (dist/, or one saved before a change) instead of the dev server on the sources.
// A measurement: on a shared machine run it in the main GPU queue under quiet.sh (docs/CHECKS.md, last section).
import fs from 'node:fs';
import path from 'node:path';
import { isMain } from '../cli.mjs';
import { parseArgs, repoRoot, heldArrays, typedArrays } from './lib.mjs';
import { startVite, serveStatic, launchChrome, headlessArgs, watchErrors, loadSample, formatTable } from '../../test/browser/playwright.config.mjs';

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
let TOP = 12;
/** A profile node's function: name file:line; a built-in (Array push, Math.hypot) by the function that called it. */
const fnKey = (f, up) => (f.url ? `${f.functionName || '(anonymous)'} ${f.url.split('/').pop().replace(/[?#].*$/, '')}:${f.lineNumber + 1}` : `${f.functionName || `(${f.codeType || 'native'})`} in ${up}`);
/** What a heap profile holds by the function that allocated it: the total and the top TOP (MB). */
function byFunction(profile) {
  const m = new Map(), walk = (n, up) => {
    const k = fnKey(n.callFrame, up);
    m.set(k, (m.get(k) || 0) + n.selfSize); for (const c of n.children || []) walk(c, n.callFrame.url ? k : up);
  };
  walk(profile.head, '(root)');
  return { MB: +([...m.values()].reduce((a, b) => a + b, 0) / MB).toFixed(0), top: [...m].sort((a, b) => b[1] - a[1]).slice(0, TOP).map(([k, b]) => `${(b / MB).toFixed(1)} MB ${k}`) };
}
/** A CPU profile's self time by function: the total and the top TOP (s). */
function cpuByFunction(p) {
  const id = new Map(p.nodes.map((n) => [n.id, n])), up = new Map(), key = new Map(), m = new Map();
  for (const n of p.nodes) for (const c of n.children || []) up.set(c, n.id);
  const keyOf = (n) => { // (memoised: a built-in by its nearest caller with a script)
    if (!key.has(n.id)) { let u = up.get(n.id); while (u !== undefined && !id.get(u).callFrame.url) u = up.get(u); key.set(n.id, fnKey(n.callFrame, u === undefined ? '(root)' : keyOf(id.get(u)))); }
    return key.get(n.id);
  };
  for (let i = 0; i < p.samples.length; i++) { const k = keyOf(id.get(p.samples[i])); m.set(k, (m.get(k) || 0) + (p.timeDeltas[i] || 0)); }
  return { s: +([...m.values()].reduce((a, b) => a + b, 0) / 1e6).toFixed(2), top: [...m].sort((a, b) => b[1] - a[1]).slice(0, TOP).map(([k, us]) => `${(us / 1e6).toFixed(2)} s ${k}`) };
}
const sampling = (cdp, major, minor = major) => cdp.send('HeapProfiler.startSampling', { samplingInterval: 32768, includeObjectsCollectedByMajorGC: major, includeObjectsCollectedByMinorGC: minor });

/**
 * What is still live after a forced GC once `url` is ready, by function (its own page load: the sampler keeps no
 * garbage); `promoted`: what lived through the young collections instead (what stays and the old garbage: what a
 * full collection has to free later).
 */
async function liveAt(browser, url, w, h, promoted = false) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  try {
    const page = await ctx.newPage(), errors = watchErrors(page), cdp = await ctx.newCDPSession(page);
    await sampling(cdp, promoted, false);
    const s = await loadSample(page, url, errors, { timeout: 600000 });
    if (s.status !== 'ready') return null;
    for (let i = 0; i < 2; i++) await cdp.send('HeapProfiler.collectGarbage');
    return byFunction((await cdp.send('HeapProfiler.stopSampling')).profile);
  } finally { await ctx.close(); }
}

/** Init script (--arrays): every typed array, ArrayBuffer and canvas pixel read of 1 MB and up, summed by its caller's
 *  frames into window.__bigArrays [bytes, count, weak refs to the buffers] (a typed array over a buffer already counted is
 *  not; instanceof still sees the originals). */
function traceArrays() {
  const sites = window.__bigArrays = new Map(), AB = ArrayBuffer;
  const note = (buf) => {
    if (!(buf.byteLength >= 1048576)) return;
    const at = new Error().stack.split('\n').slice(3, 7).map((l) => l.trim().replace(/^at /, '').replace(/https?:\/\/[^/]+\//, '').replace(/\?[^:)]*/, '').replace(/[()]/g, '')).join(' < ');
    const e = sites.get(at) || [0, 0, []]; e[0] += buf.byteLength; e[1]++; e[2].push(new WeakRef(buf)); sites.set(at, e);
  };
  for (const name of ['Float32Array', 'Float64Array', 'Uint8Array', 'Uint8ClampedArray', 'Int8Array', 'Uint16Array', 'Int16Array', 'Uint32Array', 'Int32Array']) {
    const O = window[name];
    const T = { [name]: class extends O { constructor(...a) { super(...a); if (!(a[0] instanceof AB) && !(typeof SharedArrayBuffer !== 'undefined' && a[0] instanceof SharedArrayBuffer)) note(this.buffer); } static [Symbol.hasInstance](x) { return x instanceof O; } } }[name];
    window[name] = T;
  }
  window.ArrayBuffer = { ArrayBuffer: class extends AB { constructor(...a) { super(...a); note(this); } static [Symbol.hasInstance](x) { return x instanceof AB; } } }.ArrayBuffer;
  for (const C of [window.CanvasRenderingContext2D, window.OffscreenCanvasRenderingContext2D]) {
    const get = C && C.prototype.getImageData;
    if (get) C.prototype.getImageData = function (...a) { const d = get.apply(this, a); note(d.data.buffer); return d; };
  }
}
/** In the page at ready (--arrays): the sites by bytes made, each with what of it is still in memory. */
function readArrays(top) {
  const held = (refs) => refs.reduce((t, r) => { const b = r.deref(); return t + (b ? b.byteLength : 0); }, 0);
  const L = [...window.__bigArrays].map(([k, [b, n, refs]]) => [k, b, n, held(refs)]).sort((a, b) => b[1] - a[1]);
  return { MB: L.reduce((t, x) => t + x[1], 0) / 1048576, heldMB: L.reduce((t, x) => t + x[3], 0) / 1048576, top: L.slice(0, top), held: [...L].sort((a, b) => b[3] - a[3]).slice(0, top).filter((x) => x[3]) };
}

async function run(browser, server, { km, tier, angle, stand, drive, shots, page: id, heap: profile, cpu, held, query, arrays }) {
  const [w, h] = TIER[tier].size.split('x').map(Number);
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const url = `${id ? `${server.base}/${id}/?autostart=1&quality=${tier}` : `${server.base}/dev/long-map.html?km=${km}&angle=${angle}&autostart=1&quality=${tier}`}${query ? `&${query}` : ''}`;
  try {
    await ctx.addInitScript(watchLoad);
    if (arrays) await ctx.addInitScript(traceArrays);
    const page = await ctx.newPage(), errors = watchErrors(page), cdp = await ctx.newCDPSession(page);
    const heap = async (collect = true) => {
      for (let i = 0; i < (collect ? 2 : 0); i++) await cdp.send('HeapProfiler.collectGarbage');
      const u = await cdp.send('Runtime.getHeapUsage'), used = await page.evaluate(() => performance.memory.usedJSHeapSize);
      return { MB: +(used / MB).toFixed(0), buffersMB: +(u.backingStorageSize / MB).toFixed(0) };
    };
    if (profile) await sampling(cdp, true);
    if (cpu) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); }
    const s = await loadSample(page, url, errors, { timeout: 600000 });
    if (s.status !== 'ready') throw new Error(`${id || `${km} km`} ${tier}: ${s.note} ${errors.slice(0, 3).join(' | ')}`);
    const alloc = profile ? byFunction((await cdp.send('HeapProfiler.stopSampling')).profile) : null;
    const time = cpu ? cpuByFunction((await cdp.send('Profiler.stop')).profile) : null;
    const load = await page.evaluate(pageLoad), heapReady = await heap(false);
    if (arrays) load.arrays = await page.evaluate(readArrays, TOP); // before the GC: what is in memory as the drive starts
    const heapLoad = await heap();
    if (held) load.held = await page.evaluate(`({ meshes: (${heldArrays})(window.__sample.game.world.group, ${TOP}), typed: (${typedArrays})(window.__sample.game.world, { top: ${TOP} }) })`);
    if (profile) load.promoted = await liveAt(browser, url, w, h, true);
    const still = await page.evaluate(pageRecord, { secs: stand, settle: 3, drive: false }), heapStand = await heap();
    if (id) return { page: id, tier, loadSampleMs: s.loadMs, ...load, heapReady, heapLoad, heapStand, still, alloc, time, live: profile ? await liveAt(browser, url, w, h) : null, errors: errors.slice(0, 3) };
    const shot = (what) => shots && page.screenshot({ path: `${shots}-${km}km-${tier}-${what}.jpg`, type: 'jpeg', quality: 80 });
    await shot('stand');
    const bench = await page.evaluate(pageBench, { repeats: 3, frames: 24 });
    const moving = await page.evaluate(pageRecord, { secs: drive, settle: 8, drive: true });
    await shot('drive');
    return { km, tier, angle, loadSampleMs: s.loadMs, ...load, heapLoad, heapStand, bench, still, moving, alloc, time, live: profile ? await liveAt(browser, url, w, h) : null, errors: errors.slice(0, 3) };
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

/** The profiles of one run (--cpu, --heap, --held), a list each. */
function profiles(r) {
  const list = (title, top) => `\n  ${title}:\n    ${top.join('\n    ')}`, mb = (b) => (b / MB).toFixed(1);
  return (r.time ? list(`the load's CPU time (profiled) ${r.time.s} s`, r.time.top) : '') + (r.alloc ? list(`the load allocated ${r.alloc.MB} MB`, r.alloc.top) : '')
    + (r.promoted ? list(`promoted while loading (what stays and the old garbage) ${r.promoted.MB} MB`, r.promoted.top) : '') + (r.live ? list(`live at ready ${r.live.MB} MB`, r.live.top) : '')
    + (r.arrays ? list(`large arrays the load made ${r.arrays.MB.toFixed(0)} MB, by where`, r.arrays.top.map(([k, b, n]) => `${mb(b)} MB (${n}) ${k}`))
      + list(`of them still in memory at ready (live, or garbage not yet collected) ${r.arrays.heldMB.toFixed(0)} MB`, r.arrays.held.map(([k, , n, h]) => `${mb(h)} MB (of ${n}) ${k}`)) : '')
    + (r.held ? list('arrays the meshes still hold at ready (not uploaded yet, or never released), by mesh', r.held.meshes.map(([k, b, n]) => `${mb(b)} MB ${k} (${n})`))
      + list(`typed arrays reachable from the world ${mb(r.held.typed.total)} MB, by where`, r.held.typed.top.map(([k, b]) => `${mb(b)} MB ${k}`)) : '');
}

/** A city's load (--page), one row per tier: the numbers, then with --heap what it allocated and what stays live. */
function reportPage(rows) {
  return rows.map((r) => (r.error ? `${r.page} ${r.tier}: ${r.error}` : `\n${r.page}, ${r.tier} (${TIER[r.tier].size}): ready ${(r.readyMs / 1000).toFixed(1)} s (world ${(r.worldMs / 1000).toFixed(1)} s: ${PHASES.map((p) => `${p} ${((r.phases[p] || 0) / 1000).toFixed(2)}`).join(', ')}), `
    + `heap high-water loading ${r.peakMB.toFixed(0)} MB, at ready ${r.heapReady.MB} MB (buffers ${r.heapReady.buffersMB}), after GC ${r.heapLoad.MB} MB (buffers ${r.heapLoad.buffersMB}), standing ${r.heapStand.MB} MB, ${r.colliders} colliders, still frame ${r.still.median} ms`
    + profiles(r))).join('\n');
}

export async function measure({ kms = [5, 10, 20], tiers = ['desktop', 'mobile'], angle = 0, stand = 5, drive = 40, shots = '', page = '', heap = false, cpu = false, held = false, arrays = false, query = '', dist = '' } = {}) {
  const server = dist ? await serveStatic(path.resolve(dist)) : await startVite(), browser = await launchChrome({ args: [...headlessArgs, '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
  const rows = [];
  try {
    for (const tier of tiers) for (const km of page ? [0] : kms) {
      const r = await run(browser, server, { km, tier, angle, stand, drive, shots, page, heap, cpu, held, query, arrays }).catch((e) => ({ km, tier, angle, page, error: e.message.split('\n')[0].slice(0, 300) }));
      console.log(r.error ? `${page || `${km} km`} ${tier}: ${r.error}` : `${page || `${km} km`} ${tier}: ready in ${(r.readyMs / 1000).toFixed(1)} s, heap ${r.heapStand.MB} MB${r.moving ? `, drive ${r.moving.median} ms` : ''}${r.errors.length ? `, page errors: ${r.errors.join(' | ')}` : ''}`);
      rows.push(r);
    }
  } finally { await browser.close(); await server.close(); }
  return rows;
}

if (isMain(import.meta.url)) {
  const a = parseArgs(), list = (v, d) => (v ? String(v).split(',') : d);
  if (a.top) TOP = +a.top;
  const rows = await measure({ kms: list(a.km, [5, 10, 20]).map(Number), tiers: list(a.tiers, ['desktop', 'mobile']), angle: +a.angle || 0, stand: +a.stand || 5, drive: +a.drive || 40, shots: a.shots || '',
    page: a.page || '', heap: !!a.heap, cpu: !!a.cpu, held: !!a.held, arrays: !!a.arrays, query: a.query || '', dist: a.dist || '' });
  if (a.json) fs.writeFileSync(a.json, JSON.stringify(rows, null, 1));
  if (a.page) console.log(reportPage(rows));
  else for (const t of ['desktop', 'mobile']) { console.log(report(rows, t)); for (const r of rows.filter((q) => q.tier === t && (q.alloc || q.time || q.held || q.arrays))) console.log(`\n${r.km} km ${t}:${profiles(r)}`); }
  process.exit(0);
}
