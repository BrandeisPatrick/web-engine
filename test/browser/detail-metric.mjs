/**
 * Detail per millisecond: the headline number of the rendering work. For every bench pose of a view (bench/budgets.json:
 * page x quality tier at its fixed size), in headless Chrome on the real GPU:
 *
 *   visible     triangles that own at least one pixel of the main pass, from an ID pass: the scene drawn once more
 *               with every material swapped for a clone that writes (draw call, instance, triangle) per pixel, indexed
 *               draws replayed de-indexed so the triangle is known exactly (test/browser/detail-metric-page.js)
 *   ms          the GPU-synchronised frame, as `npm run perf` measures it (median of --repeats runs of --frames live
 *               frames), or read from perf's last result with --from
 *   per ms      visible / ms: the headline (higher is more detail for the time)
 *   submitted   triangles the main pass draws (renderer.info by pass: the camera's scene pass; shadow maps and the
 *               rest apart), and waste = submitted / visible
 *   textures    GPU megabytes of every texture the page holds (size, format, mip chain; compressed formats as their
 *               blocks), from the WebGL allocation calls; render targets apart
 *   magnified   share of the covered pixels whose every mipmapped texture is sampled below mip 0 (one texel over more
 *               than a pixel); surfaces that sample none (analytic shading, the road) count as not magnified
 *
 *   node test/browser/detail-metric.mjs                      Atlanta, both tiers (atlanta-drive, atlanta-drive-mobile)
 *   node test/browser/detail-metric.mjs --all                every view in bench/budgets.json
 *   node test/browser/detail-metric.mjs nyc-night miami-drive    these views
 *   node test/browser/detail-metric.mjs --selftest           only the known scene (no city)
 * Options: --out=f.json (every number), --compare=old.json (the change against an earlier --out; with --to=new.json
 * between two saved runs, no browser), --from=perf.json
 * (perf's times instead of measuring), --repeats (5), --frames (24), --groups=N (the N groups wasting the most
 * triangles per pose, by scene path; 5), --headed, --query='set=world.roadCache:true' (added to the page's URL: an
 * option's A/B).
 * Every run first draws the known scene of detail-metric-page.js (a grid half hidden, instanced, batched, skinned, a
 * custom vertex shader, cut-outs, a zero-alpha blend, a magnified and a minified texture) and stops if a count is off.
 * It measures time: run it in the main GPU queue under quiet.sh (docs/CHECKS.md). Exit code 0, or 1 on any failure.
 * Measurements, no verdict: nothing is compared with a budget and nothing is recorded.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import {
  repoRoot, headedArgs, headlessArgs, parseArgs, parseSize, startVite, resolvePage, launchChrome,
  watchErrors, loadSample, evalStep, withTimeout, onSignals, formatTable,
} from './playwright.config.mjs';

const args = parseArgs();
const REPEATS = Math.max(3, Number(args.repeats) || 5), FRAMES = Math.max(4, Number(args.frames) || 24), GROUPS = args.groups === undefined ? 5 : Number(args.groups) || 0;
const budgets = JSON.parse(fs.readFileSync(path.join(repoRoot, 'bench/budgets.json'), 'utf8'));
const wanted = args.selftest ? [] : args._.length ? args._ : args.all ? Object.keys(budgets.views) : ['atlanta-drive', 'atlanta-drive-mobile'];
for (const id of wanted) if (!budgets.views[id]) { console.error(`[detail] unknown view '${id}' (bench/budgets.json: ${Object.keys(budgets.views).join(', ')})`); process.exit(1); }
const readJson = (f) => JSON.parse(fs.readFileSync(path.resolve(f), 'utf8'));
const FROM = typeof args.from === 'string' ? readJson(args.from) : null;
const fromMs = (view, pose) => { const v = FROM && FROM.views.find((x) => x.id === view); return v && v.poses[pose] ? v.poses[pose].ms : null; };
const MODULE = `/@fs${path.join(repoRoot, 'test/browser/detail-metric-page.js')}`;
const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;
const median = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const geomean = (a) => (a.length ? Math.exp(a.reduce((s, x) => s + Math.log(x), 0) / a.length) : null);
const git = (cmd) => { try { return execSync(`git ${cmd}`, { cwd: repoRoot, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; } };

// ------------------------------------------------------------------- in-page, before any script: texture bytes
function trackTextures() {
  const P = window.WebGL2RenderingContext && WebGL2RenderingContext.prototype;
  if (!P || window.__dmTex) return;
  // bytes per texel of the sized formats (RGB ones as GPUs store them: padded to 4 channels)
  const BPP = {};
  for (const [b, fs] of [[1, [0x8229, 0x8f94, 0x8231, 0x8232, 0x8d48]], [2, [0x822b, 0x8f95, 0x8237, 0x8238, 0x822d, 0x8233, 0x8234, 0x8d62, 0x8056, 0x8057, 0x81a5]],
    [4, [0x8058, 0x8f97, 0x8c43, 0x8051, 0x8f96, 0x8c41, 0x8059, 0x906f, 0x822f, 0x822e, 0x8235, 0x8236, 0x8239, 0x823a, 0x8c3a, 0x8c3d, 0x8d7c, 0x8d7d, 0x8d8e, 0x8d8f, 0x81a6, 0x8cac, 0x88f0]],
    [8, [0x881a, 0x881b, 0x8230, 0x823b, 0x823c, 0x8d76, 0x8d77, 0x8d88, 0x8d89, 0x8cad]], [16, [0x8814, 0x8815, 0x8d70, 0x8d71, 0x8d82, 0x8d83]]]) for (const f of fs) BPP[f] = b;
  // compressed: bytes per 4 x 4 block (S3TC and sRGB, ETC1 / ETC2 / EAC, BPTC, RGTC); ASTC: 16 bytes per block of its size
  const BLOCK = {};
  for (const [b, fs] of [[8, [0x83f0, 0x83f1, 0x8c4c, 0x8c4d, 0x8d64, 0x9270, 0x9271, 0x9274, 0x9275, 0x9276, 0x9277, 0x8dbb, 0x8dbc]],
    [16, [0x83f2, 0x83f3, 0x8c4e, 0x8c4f, 0x9272, 0x9273, 0x9278, 0x9279, 0x8e8c, 0x8e8d, 0x8e8e, 0x8e8f, 0x8dbd, 0x8dbe]]]) for (const f of fs) BLOCK[f] = b;
  const ASTC = [[4, 4], [5, 4], [5, 5], [6, 5], [6, 6], [8, 5], [8, 6], [8, 8], [10, 5], [10, 6], [10, 8], [10, 10], [12, 10], [12, 12]];
  const CH = { 0x1908: 4, 0x1907: 4, 0x190a: 2, 0x1909: 1, 0x1906: 1 }; // unsized RGBA, RGB (padded), LUMINANCE_ALPHA, LUMINANCE, ALPHA
  const unsized = (f, type) => (f === 0x1902 ? (type === 0x1403 ? 2 : 4) : f === 0x84f9 ? 4 : [0x8033, 0x8034, 0x8363].includes(type) ? 2
    : (CH[f] || 4) * (type === 0x1406 ? 4 : type === 0x140b || type === 0x8d61 ? 2 : 1));
  const level = (f, w, h, d, type) => {
    const a = f >= 0x93b0 && f <= 0x93bd ? ASTC[f - 0x93b0] : f >= 0x93d0 && f <= 0x93dd ? ASTC[f - 0x93d0] : null;
    if (a) return Math.ceil(w / a[0]) * Math.ceil(h / a[1]) * 16 * d;
    if (BLOCK[f]) return Math.ceil(w / 4) * Math.ceil(h / 4) * BLOCK[f] * d;
    return w * h * d * (BPP[f] || unsized(f, type));
  };
  const chain = (f, n, w, h, d, shrink) => { let b = 0; for (let l = 0; l < n; l++) b += level(f, Math.max(1, w >> l), Math.max(1, h >> l), shrink ? Math.max(1, d >> l) : d); return b; };
  const binding = (t) => (t === 0x0de1 ? 0x8069 : t === 0x806f ? 0x806a : t === 0x8c1a ? 0x8c1d : 0x8514); // the bound texture of a target (cube faces: the cube)
  const getP = P.getParameter, tex = new Map(), rb = new Map(), targets = new WeakSet();
  const put = (gl, target, key, bytes) => { const t = getP.call(gl, binding(target)); if (!t) return; let e = tex.get(t); if (!e) tex.set(t, e = new Map()); e.set(key, bytes); };
  const dims = (s) => [s.naturalWidth || s.videoWidth || s.displayWidth || s.width || 0, s.naturalHeight || s.videoHeight || s.displayHeight || s.height || 0];
  const wrap = (name, f) => { const o = P[name]; P[name] = function () { try { f(this, arguments); } catch { /* measuring only */ } return o.apply(this, arguments); }; };
  wrap('texImage2D', (gl, a) => { const [w, h] = a.length >= 8 ? [a[3], a[4]] : dims(a[5]); put(gl, a[0], `${a[0]}:${a[1]}`, level(a[2], w, h, 1, a.length >= 8 ? a[7] : a[4])); });
  wrap('texImage3D', (gl, a) => put(gl, a[0], `${a[0]}:${a[1]}`, level(a[2], a[3], a[4], a[5], a[8])));
  wrap('compressedTexImage2D', (gl, a) => put(gl, a[0], `${a[0]}:${a[1]}`, level(a[2], a[3], a[4], 1)));
  wrap('compressedTexImage3D', (gl, a) => put(gl, a[0], `${a[0]}:${a[1]}`, level(a[2], a[3], a[4], a[5])));
  wrap('copyTexImage2D', (gl, a) => put(gl, a[0], `${a[0]}:${a[1]}`, level(a[2], a[5], a[6], 1)));
  wrap('texStorage2D', (gl, a) => put(gl, a[0], 'S', chain(a[2], a[1], a[3], a[4], 1) * (a[0] === 0x8513 ? 6 : 1)));
  wrap('texStorage3D', (gl, a) => put(gl, a[0], 'S', chain(a[2], a[1], a[3], a[4], a[5], a[0] === 0x806f)));
  wrap('generateMipmap', (gl, a) => { const t = getP.call(gl, binding(a[0])), e = t && tex.get(t); if (e && !e.has('S')) for (const [k, b] of [...e]) if (k.endsWith(':0')) e.set(`${k}m`, b / 3); });
  wrap('deleteTexture', (gl, a) => tex.delete(a[0]));
  wrap('renderbufferStorage', (gl, a) => rb.set(getP.call(gl, 0x8ca7), level(a[1], a[2], a[3], 1)));
  wrap('renderbufferStorageMultisample', (gl, a) => rb.set(getP.call(gl, 0x8ca7), level(a[2], a[3], a[4], 1) * Math.max(1, a[1])));
  wrap('deleteRenderbuffer', (gl, a) => rb.delete(a[0]));
  wrap('framebufferTexture2D', (gl, a) => { if (a[3]) targets.add(a[3]); });
  wrap('framebufferTextureLayer', (gl, a) => { if (a[2]) targets.add(a[2]); });
  window.__dmTex = {
    sum() {
      let t = 0, r = 0, n = 0;
      for (const [k, e] of tex) { let b = 0; for (const v of e.values()) b += v; if (targets.has(k)) r += b; else { t += b; n++; } }
      for (const b of rb.values()) r += b;
      return { texMB: t / 1048576, targetMB: r / 1048576, textures: n };
    },
  };
}

// ------------------------------------------------------------------------------------------------ in-page steps
async function pageSetup(url) {
  window.__dm = await import(url);
  return window.__sample.engine.renderer instanceof window.__dm.THREE.WebGLRenderer; // the page's own three
}
function pageTime({ pose, repeats, frames, timed }) {
  const s = window.__sample, E = s.engine;
  s.pose(pose);
  return s.settle().then(() => {
    const ms = [];
    if (timed) for (let i = 0; i < repeats; i++) ms.push(s.bench(frames));
    const f = window.__dm.frameDraws(E.renderer, () => s.render(), (sc, cam) => sc === E.scene && cam === E.camera);
    return { ms, main: f.main, shadow: f.shadow, other: f.other, total: E.renderer.info.render.triangles, tex: window.__dmTex ? window.__dmTex.sum() : null, renderer: s.info().renderer };
  });
}
function pageIds({ pose }) {
  const s = window.__sample, E = s.engine;
  s.pose(pose);
  return s.settle().then(() => {
    const f = window.__dm.frameDraws(E.renderer, () => s.render(), (sc, cam) => sc === E.scene && cam === E.camera);
    // a group per object: its first two named ancestors under the scene (the systems that built it)
    const label = (o) => { const n = []; for (let p = o; p && p !== E.scene; p = p.parent) if (p.name) n.push(p.name); return n.reverse().slice(0, 2).join('/') || o.type; };
    const t0 = performance.now(), v = window.__dm.idPass(E.renderer, E.scene, E.camera, f.objects, f.size, label);
    return { ...v, size: f.size, mainTris: f.main.tris, passMs: Math.round(performance.now() - t0) };
  });
}

// -------------------------------------------------------------------------------------------------------- run
let vite = null, browser = null;
const cleanup = async () => {
  if (browser) { const b = browser; browser = null; await withTimeout(b.close(), 15000, 'browser close').catch(() => {}); }
  if (vite) { const v = vite; vite = null; await v.close().catch(() => {}); }
};
onSignals(cleanup);

async function selfTest() {
  const context = await browser.newContext({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1 });
  const page = await context.newPage(), errors = watchErrors(page), url = `${vite.base}/__detail-metric-selftest__/`;
  try {
    await page.route(url, (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><title>detail metric self-test</title>' }));
    await page.goto(url);
    const r = await withTimeout(page.evaluate(async (m) => (await import(m)).selfTest(), `${vite.base}${MODULE}`), 60000, 'self-test');
    if (errors.length) { r.ok = false; r.errors = errors; }
    return r;
  } finally { await context.close().catch(() => {}); }
}

async function measureView(id) {
  const v = budgets.views[id], size = parseSize(v.size), pagePath = await resolvePage(vite, v.page);
  if (!pagePath) throw new Error(`${id}: no such page on this server`);
  const context = await browser.newContext({ viewport: { width: size.w, height: size.h }, deviceScaleFactor: 1 });
  await context.addInitScript(trackTextures);
  const page = await context.newPage(), errors = watchErrors(page);
  try {
    const s = await loadSample(page, `${vite.base}${pagePath}?bench=1&size=${size.w}x${size.h}&quality=${v.tier}${args.query ? `&${args.query}` : ''}`, errors);
    if (s.status !== 'ready') throw new Error(`${id}: ${s.note}${errors.length ? `\n  ${errors.join('\n  ')}` : ''}`);
    if (!await evalStep(page, errors, s, pageSetup, `${vite.base}${MODULE}`, { what: 'setup' })) throw new Error(`${id}: the measuring module loaded another three.js than the page's`);
    const poses = await evalStep(page, errors, s, () => window.__sample.poses.slice(), undefined, { what: 'poses' });
    const out = { id, page: v.page, tier: v.tier, size: v.size, loadMs: s.loadMs, renderer: '', poses: {} };
    // times first, on the page as loaded; the ID passes after (they compile their programs)
    for (const pose of poses) {
      const timed = !FROM, t = await evalStep(page, errors, s, pageTime, { pose, repeats: REPEATS, frames: FRAMES, timed }, { ms: 60000 + REPEATS * FRAMES * 400, what: `time ${pose}` });
      out.renderer = t.renderer;
      out.poses[pose] = { ms: timed ? r2(median(t.ms)) : fromMs(id, pose), runs: t.ms.map(r2), timedTris: t.main.tris, shadowTris: t.shadow.tris, otherTris: t.other.tris,
        totalTris: t.total, draws: t.main.draws, texMB: t.tex ? r1(t.tex.texMB) : null, targetMB: t.tex ? r1(t.tex.targetMB) : null, textures: t.tex ? t.tex.textures : null };
    }
    for (const pose of poses) {
      const p = out.poses[pose], d = await evalStep(page, errors, s, pageIds, { pose }, { ms: 300000, what: `ID pass ${pose}` });
      Object.assign(p, { visible: d.visible, idSize: d.size.join('x'), perMs: p.ms ? Math.round(d.visible / p.ms) : null, submitted: d.mainTris, waste: d.visible ? r2(d.mainTris / d.visible) : null,
        magnifiedPct: d.covered ? r1(100 * d.magnified / d.covered) : null, texturedPct: d.covered ? r1(100 * d.textured / d.covered) : null,
        coveredPct: r1(100 * d.covered / d.pixels), idSubmitted: d.submitted, unsupported: d.skipped, idDraws: d.draws, passMs: d.passMs,
        groups: Object.entries(d.groups).map(([g, x]) => ({ group: g, submitted: x.submitted, visible: x.visible })).sort((a, b) => (b.submitted - b.visible) - (a.submitted - a.visible)) });
      if (d.submitted + d.skipped !== d.mainTris) p.note = `the ID pass drew ${d.submitted + d.skipped} triangles, its frame's main pass ${d.mainTris}`;
    }
    if (errors.length) throw new Error(`${id}: console errors\n  ${errors.join('\n  ')}`);
    return out;
  } finally { await context.close().catch(() => {}); }
}

const fmt = (n) => (n === null || n === undefined ? '-' : Math.round(n).toLocaleString('en-US'));
const pct = (a, b) => (a && b ? `${b >= a ? '+' : ''}${r1(100 * (b - a) / a)}%` : '-');
// the change per pose against an earlier run; DETAIL over the poses both runs measured
function compare(old, cur, name) {
  const cmp = [], a = [], b = [];
  for (const v of cur.views) for (const [pose, p] of Object.entries(v.poses)) {
    const ov = old.views.find((x) => x.id === v.id), o = ov && ov.poses[pose];
    if (!o) continue;
    if (o.perMs > 0 && p.perMs > 0) { a.push(o.perMs); b.push(p.perMs); }
    cmp.push({ view: v.id, pose, 'visible/ms': `${fmt(o.perMs)} -> ${fmt(p.perMs)}`, change: pct(o.perMs, p.perMs), visible: pct(o.visible, p.visible), ms: pct(o.ms, p.ms),
      waste: `${o.waste} -> ${p.waste}`, 'tex MB': `${o.texMB} -> ${p.texMB}`, 'magnified %': `${o.magnifiedPct} -> ${p.magnifiedPct}` });
  }
  const ga = geomean(a), gb = geomean(b);
  console.log(`\nagainst ${name} (${old.commit || '?'}, ${old.date || '?'})\n${formatTable(cmp)}\nDETAIL ${fmt(ga)} -> ${fmt(gb)} ${pct(ga, gb)} (the ${a.length} poses both runs measured)`);
}
let code = 0;
if (typeof args.to === 'string') { // two saved runs, no browser
  compare(readJson(args.compare), readJson(args.to), args.compare);
  process.exit(0);
}
try {
  vite = await startVite();
  const headless = !args.headed;
  browser = await launchChrome({ headless, args: [...(headless ? headlessArgs : headedArgs), '--js-flags=--expose-gc'] });
  const st = await selfTest();
  console.log(`[detail] self-test (known scene): ${st.ok ? 'pass' : 'FAIL'}\n${formatTable(st.checks.map((c) => ({ check: c.what, got: c.got, want: c.want, '': c.got === c.want ? 'ok' : 'WRONG' })))}`);
  if (st.errors) console.log(`  ${st.errors.join('\n  ')}`);
  if (!st.ok) throw new Error('the ID pass miscounts the known scene: no city is measured');
  const views = [];
  for (const id of wanted) {
    process.stdout.write(`[detail] ${id} … `);
    try { const r = await measureView(id); views.push(r); console.log(`${Object.keys(r.poses).length} poses, loaded in ${(r.loadMs / 1000).toFixed(1)} s`); } catch (e) { code = 1; console.log(`FAILED\n  ${e.message}`); }
  }
  const rows = [], groupRows = [];
  for (const v of views) for (const [pose, p] of Object.entries(v.poses)) {
    rows.push({ view: v.id, pose, ms: p.ms, visible: fmt(p.visible), 'visible/ms': fmt(p.perMs), submitted: fmt(p.submitted), shadow: fmt(p.shadowTris), waste: p.waste,
      'tex MB': p.texMB, 'RT MB': p.targetMB, 'magnified %': p.magnifiedPct, 'textured %': p.texturedPct });
    for (const g of p.groups.slice(0, GROUPS)) groupRows.push({ view: v.id, pose, group: g.group, submitted: fmt(g.submitted), visible: fmt(g.visible), waste: g.visible ? r1(g.submitted / g.visible) : 'all' });
    if (p.note) console.log(`  note ${v.id}/${pose}: ${p.note}`);
    if (p.unsupported) console.log(`  note ${v.id}/${pose}: ${fmt(p.unsupported)} triangles not drawn in the ID pass (a material it cannot instrument, or morph targets)`);
  }
  const perMs = rows.length ? views.flatMap((v) => Object.values(v.poses).map((p) => p.perMs)).filter((x) => x > 0) : [];
  const score = geomean(perMs);
  if (rows.length) {
    console.log(`\n${formatTable(rows)}`);
    if (groupRows.length) console.log(`\nwhere the main pass's triangles go unseen (top ${GROUPS} groups per pose by submitted - visible)\n${formatTable(groupRows)}`);
    console.log(`\nDETAIL ${fmt(score)} visible triangles per GPU ms (geometric mean over ${perMs.length} poses)${FROM ? `, times from ${args.from}` : ''}`);
  }
  const result = { date: new Date().toISOString(), commit: git('rev-parse --short HEAD'), dirty: !!git('status --porcelain --untracked-files=no'), renderer: views[0] ? views[0].renderer : '',
    chrome: browser.version(), repeats: REPEATS, frames: FRAMES, from: FROM ? args.from : null, selftest: st, score: score && Math.round(score), views };
  if (typeof args.compare === 'string') compare(readJson(args.compare), result, args.compare);
  if (typeof args.out === 'string') { fs.writeFileSync(path.resolve(args.out), `${JSON.stringify(result, null, 2)}\n`); console.log(`[detail] wrote ${args.out}`); }
} catch (e) {
  code = 1;
  console.error(`[detail] ${e.message}`);
} finally {
  await cleanup();
}
process.exit(code);
