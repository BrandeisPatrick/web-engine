// What do a city's textures cost in GPU memory, and how do they look block-compressed (render/TextureCompress.js)?
// Opens a city page at each bench view's tier and size (bench/budgets.json) once per run, the tier's `textures.compress`
// on and off (?set=textures.compress:false), with every WebGL texture and renderbuffer allocation counted from before
// the page loads (texStorage*, texImage*, compressed*, renderbufferStorage*; minus deletions). Per run: GPU MB of the
// textures (of them block-compressed), the largest ones, the JS heap after a GC, the download, the load time and the compressor's
// line; --psnr: each compressed texture's error as the GPU decodes it (dB per channel, ?texpsnr); --shots=<dir>: a PNG
// of every bench pose and of a wall near it (the nearest building face in front, from 7 m), and per picture the
// change between the first run and each other (pixels over 8 of 255, mean; pictures.mjs makes sheets of them).
// Needs the GPU: on a shared machine run it as one queue job (tools/team/gpu-run.sh).
//   node tools/checks/texture-budget.mjs [view ...] [--runs=on,off] [--set=group.key:value,...] [--query=k=v&...] [--psnr]
//     [--shots=dir] [--dist=dir]   (--query: more page parameters, every run, e.g. synth=all)
//   (views: bench/budgets.json ids, default atlanta-drive and atlanta-drive-mobile; a run is on, off, or any
//   ?set value for textures.compress, e.g. etc: the phone formats on this machine; --set: more tier settings, every run)
import fs from 'node:fs';
import path from 'node:path';
import { isMain } from '../cli.mjs';
import { parseArgs, repoRoot } from './lib.mjs';
import { startVite, serveStatic, resolvePage, launchChrome, headlessArgs, watchErrors, loadSample, pageTotals, formatTable } from '../../test/browser/playwright.config.mjs';
import { diffPictures } from './pictures.mjs';

const budgets = JSON.parse(fs.readFileSync(path.join(repoRoot, 'bench/budgets.json'), 'utf8')).views;
const MB = (b) => Math.round(b / 10485.76) / 100;

// init script: the bytes of every texture and renderbuffer the page allocates, by object: window.__gpuAlloc
function countAllocations() {
  const A = window.__gpuAlloc = { tex: new Map(), rb: new Map() };
  const P = WebGL2RenderingContext.prototype;
  const BPP = { 0x8229: 1, 0x822D: 2, 0x822E: 4, 0x822B: 2, 0x822F: 4, 0x8230: 8, 0x8051: 3, 0x8058: 4, 0x8C43: 4, 0x881A: 8, 0x8814: 16, 0x881B: 6, 0x8815: 12, 0x8C3A: 4, 0x8C3D: 4, 0x8D62: 2, 0x8056: 2, 0x8057: 2, 0x8059: 4, 0x81A5: 2, 0x81A6: 4, 0x8CAC: 4, 0x88F0: 4, 0x8CAD: 8, 0x8236: 4, 0x823C: 8, 0x8D70: 16, 0x8D76: 8, 0x8234: 2, 0x8D7C: 4, 0x8232: 1, 0x8238: 2, 0x823A: 4, 0x1908: 4, 0x1907: 3, 0x1903: 1, 0x8227: 2, 0x1902: 4 };
  const BLK = {}; // block formats: bytes per 4 x 4 block (S3TC and its sRGB, RGTC, BPTC, ETC2 / EAC); ASTC by its block size
  for (const [f, b] of [[0x83F0, 8], [0x83F1, 8], [0x83F2, 16], [0x83F3, 16], [0x8C4C, 8], [0x8C4D, 8], [0x8C4E, 16], [0x8C4F, 16], [0x8DBB, 8], [0x8DBC, 8], [0x8DBD, 16], [0x8DBE, 16],
    [0x8E8C, 16], [0x8E8D, 16], [0x8E8E, 16], [0x8E8F, 16], [0x9270, 8], [0x9271, 8], [0x9272, 16], [0x9273, 16], [0x9274, 8], [0x9275, 8], [0x9276, 8], [0x9277, 8], [0x9278, 16], [0x9279, 16]]) BLK[f] = [4, 4, b];
  [[4, 4], [5, 4], [5, 5], [6, 5], [6, 6], [8, 5], [8, 6], [8, 8], [10, 5], [10, 6], [10, 8], [10, 10], [12, 10], [12, 12]].forEach(([w, h], i) => { BLK[0x93B0 + i] = [w, h, 16]; BLK[0x93D0 + i] = [w, h, 16]; });
  A.isBlock = (f) => !!BLK[f];
  const size2 = (f, w, h) => { const b = BLK[f]; return b ? Math.ceil(w / b[0]) * Math.ceil(h / b[1]) * b[2] : w * h * (BPP[f] || 4); };
  const state = new WeakMap();
  const st = (gl) => { let s = state.get(gl); if (!s) state.set(gl, (s = { unit: 0, binds: {}, rb: null })); return s; };
  const cur = (gl, target) => { const s = st(gl), key = target >= 0x8515 && target <= 0x851A ? 0x8513 : target; return (s.binds[s.unit] || {})[key]; };
  const wrap = (name, fn) => { const o = P[name]; if (!o) return; P[name] = function (...a) { try { fn(this, a); } catch { /* counting never breaks the page */ } return o.apply(this, a); }; };
  wrap('activeTexture', (gl, [u]) => { st(gl).unit = u; });
  wrap('bindTexture', (gl, [t, tex]) => { const s = st(gl); (s.binds[s.unit] || (s.binds[s.unit] = {}))[t] = tex; });
  wrap('bindRenderbuffer', (gl, [, rb]) => { st(gl).rb = rb; });
  const put = (tex, key, bytes, info) => { if (!tex) return; let e = A.tex.get(tex); if (!e) A.tex.set(tex, (e = { levels: {}, ...info })); e.levels[key] = bytes; e.bytes = Object.values(e.levels).reduce((x, y) => x + y, 0); Object.assign(e, info); };
  wrap('texStorage2D', (gl, [t, levels, f, w, h]) => { let b = 0; for (let l = 0; l < levels; l++) b += size2(f, Math.max(1, w >> l), Math.max(1, h >> l)); put(cur(gl, t), 'all', t === 0x8513 ? 6 * b : b, { w, h, d: 1, f }); });
  wrap('texStorage3D', (gl, [t, levels, f, w, h, d]) => { let b = 0; for (let l = 0; l < levels; l++) b += size2(f, Math.max(1, w >> l), Math.max(1, h >> l)) * (t === 0x806F ? Math.max(1, d >> l) : d); put(cur(gl, t), 'all', b, { w, h, d, f }); });
  wrap('texImage2D', (gl, a) => { const [t, level, f] = a; let w, h; if (a.length >= 8) { w = a[3]; h = a[4]; } else { const src = a[5]; w = src && (src.width || src.videoWidth); h = src && (src.height || src.videoHeight); } if (w && h) put(cur(gl, t), `${t}:${level}`, size2(f, w, h), level === 0 ? { w, h, d: 1, f } : {}); });
  wrap('texImage3D', (gl, [t, level, f, w, h, d]) => { put(cur(gl, t), `${t}:${level}`, size2(f, w, h) * d, level === 0 ? { w, h, d, f } : {}); });
  wrap('compressedTexImage2D', (gl, [t, level, f, w, h]) => { put(cur(gl, t), `${t}:${level}`, size2(f, w, h), level === 0 ? { w, h, d: 1, f } : {}); });
  wrap('compressedTexImage3D', (gl, [t, level, f, w, h, d]) => { put(cur(gl, t), `${t}:${level}`, size2(f, w, h) * d, level === 0 ? { w, h, d, f } : {}); });
  wrap('deleteTexture', (gl, [tex]) => { A.tex.delete(tex); });
  wrap('renderbufferStorage', (gl, [, f, w, h]) => { const rb = st(gl).rb; if (rb) A.rb.set(rb, w * h * (BPP[f] || 4)); });
  wrap('renderbufferStorageMultisample', (gl, [, n, f, w, h]) => { const rb = st(gl).rb; if (rb) A.rb.set(rb, w * h * (BPP[f] || 4) * Math.max(1, n)); });
  wrap('deleteRenderbuffer', (gl, [rb]) => { A.rb.delete(rb); });
}

// in the page: the totals and the largest textures
function allocTotals() {
  const A = window.__gpuAlloc, all = [...A.tex.values()];
  const sum = (l) => l.reduce((s, e) => s + (e.bytes || 0), 0), hex = (f) => `0x${(f || 0).toString(16)}`;
  return {
    tex: sum(all), block: sum(all.filter((e) => A.isBlock(e.f))), rb: [...A.rb.values()].reduce((s, b) => s + b, 0), count: all.length,
    top: all.sort((a, b) => b.bytes - a.bytes).slice(0, 14).map((e) => ({ size: `${e.w}x${e.h}${e.d > 1 ? `x${e.d}` : ''}`, format: hex(e.f), block: A.isBlock(e.f), bytes: e.bytes })),
  };
}

// in the page: pose `p`, settled; with `wall`, the camera at 7 m in front of the nearest building face ahead (the pose
// is run again with its lookAt replaced, as shots.mjs does, so its after / quiet hooks see the camera where it draws)
async function poseShot([p, wall]) {
  const h = window.__sample, g = h.game, cam = h.engine.camera;
  h.pose(p); await h.settle();
  if (wall) {
    const o = cam.position.clone(), fwd = cam.getWorldDirection(o.clone());
    let best = null;
    for (let k = -6; k <= 6; k++) { // a fan of level rays 3 m above the ground, within 60 deg of the view
      const a = Math.atan2(fwd.x, fwd.z) + k * Math.PI / 18, dir = o.clone().set(Math.sin(a), 0, Math.cos(a)), from = o.clone();
      from.y = g.world.getGroundHeight(o.x, o.z) + 3;
      const hit = g.physics.raycast(from, dir, 80, { ground: false, dynamics: false });
      if (hit && hit.distance > 4 && (!best || hit.distance < best.d) && Math.abs(hit.normal.y) < 0.2) best = { d: hit.distance, q: hit.point.clone(), n: hit.normal.clone() };
    }
    if (!best) return false;
    const { q, n } = best, gy = g.world.getGroundHeight(q.x, q.z), orig = cam.lookAt;
    cam.lookAt = function () { cam.lookAt = orig; cam.position.set(q.x + n.x * 7 + n.z * 2, gy + 2.2, q.z + n.z * 7 - n.x * 2); orig.call(cam, q.x, gy + 5, q.z); };
    h.pose(p); await h.settle();
  }
  h.render(); h.render();
  return true;
}

/** Measure every view in every run; resolves { views: [{ id, runs: [{ run, ...numbers }] }] }. */
export async function textureBudget(views, { runs = ['on', 'off'], psnr = false, shots = null, dist = null, set = '', query = '' } = {}) {
  const server = dist ? await serveStatic(path.resolve(dist)) : await startVite();
  const browser = await launchChrome({ args: [...headlessArgs, '--js-flags=--expose-gc'] });
  const out = [];
  try {
    for (const id of views) {
      const v = budgets[id];
      if (!v) throw new Error(`no bench view '${id}' (bench/budgets.json: ${Object.keys(budgets).join(', ')})`);
      const [w, h] = v.size.split('x').map(Number), at = dist ? `/${v.page}/` : await resolvePage(server, v.page), res = { id, runs: [] };
      for (const run of runs) {
        const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
        await ctx.addInitScript(countAllocations);
        await ctx.addInitScript(() => { try { performance.setResourceTimingBufferSize(20000); } catch { /* not supported */ } }); // every download counted, as perf.mjs
        const page = await ctx.newPage(), errors = watchErrors(page), lines = [];
        page.on('console', (m) => { if (/^\[TextureCompress\]/.test(m.text())) lines.push(m.text()); });
        const sets = [set, run === 'on' ? '' : `textures.compress:${run === 'off' ? 'false' : run}`].filter(Boolean).join(',');
        try {
          const s = await loadSample(page, `${server.base}${at}?bench=1&size=${w}x${h}&quality=${v.tier}${sets ? `&set=${sets}` : ''}${psnr ? '&texpsnr' : ''}${query ? `&${query}` : ''}`, errors, { timeout: 300000 });
          if (s.status !== 'ready') throw new Error(`${id} ${run}: ${s.status} ${s.note} ${errors.slice(0, 3).join(' | ')}`);
          const loadMs = await page.evaluate(() => window.__sample.game && window.__sample.game.loadMs);
          const alloc = await page.evaluate(allocTotals), tot = await page.evaluate(pageTotals);
          const r = { run, loadMs, heapMB: Math.round(tot.heapMB), assetMB: Math.round(tot.assetMB * 10) / 10, texMB: MB(alloc.tex), blockMB: MB(alloc.block), rbMB: MB(alloc.rb), textures: alloc.count, top: alloc.top,
            line: lines.find((l) => !l.startsWith('[TextureCompress] {')) || '', entries: lines.filter((l) => l.startsWith('[TextureCompress] {')).map((l) => JSON.parse(l.slice(18))), shots: {}, errors: errors.slice(0, 5) };
          if (shots) {
            fs.mkdirSync(shots, { recursive: true });
            await page.addStyleTag({ content: 'body *{visibility:hidden} canvas{visibility:visible}' }); // the 3D view only
            for (const p of await page.evaluate(() => window.__sample.poses.slice())) for (const wall of [false, true]) {
              if (!(await page.evaluate(poseShot, [p, wall]))) continue;
              const f = path.join(shots, `${id}-${p}${wall ? '-wall' : ''}-${run}.png`);
              await page.screenshot({ path: f });
              r.shots[`${p}${wall ? '-wall' : ''}`] = f;
            }
          }
          res.runs.push(r);
          console.log(`${id} ${run}: textures ${r.texMB} MB (${r.blockMB} block-compressed), renderbuffers ${r.rbMB} MB, heap ${r.heapMB} MB, download ${r.assetMB} MB, loaded in ${loadMs} ms${r.line ? `\n  ${r.line}` : ''}`);
        } finally { await ctx.close(); }
      }
      if (shots && res.runs.length > 1) {
        const [a, ...rest] = res.runs;
        for (const b of rest) for (const [k, f] of Object.entries(a.shots)) if (b.shots[k]) b.shots[`${k}:change`] = await diffPictures(f, b.shots[k], f.replace(/-[^-]+\.png$/, `-change-${b.run}.png`));
      }
      out.push(res);
    }
  } finally {
    await browser.close().catch(() => {});
    await server.close();
  }
  return { views: out };
}

if (isMain(import.meta.url)) {
  const a = parseArgs(), views = a._.length ? a._ : ['atlanta-drive', 'atlanta-drive-mobile'];
  const r = await textureBudget(views, { runs: typeof a.runs === 'string' ? a.runs.split(',') : undefined, psnr: !!a.psnr, shots: typeof a.shots === 'string' ? path.resolve(a.shots) : null, dist: typeof a.dist === 'string' ? a.dist : null, set: typeof a.set === 'string' ? a.set : '', query: typeof a.query === 'string' ? a.query : '' });
  for (const v of r.views) {
    console.log(`\n${v.id}`);
    console.log(formatTable(v.runs.map((x) => ({ run: x.run, 'textures MB': x.texMB, 'block MB': x.blockMB, 'renderbuffers MB': x.rbMB, 'heap MB': x.heapMB, 'download MB': x.assetMB, 'load ms': x.loadMs }))));
    for (const x of v.runs) {
      console.log(`\n${v.id} ${x.run}: the largest textures\n${formatTable(x.top.map((t) => ({ size: t.size, format: t.format, block: t.block ? 'yes' : '', MB: MB(t.bytes) })))}`);
      if (x.entries.length) console.log(`compressed (dB per channel as the GPU decodes them)\n${formatTable(x.entries.map((e) => ({ name: e.name, kind: e.kind, format: e.format, size: `${e.width}x${e.height}x${e.layers}`, MB: `${e.beforeMB} -> ${e.afterMB}`, ms: e.ms, dB: (e.psnr || []).join(' / ') })))}`);
      const ch = Object.entries(x.shots).filter(([k]) => k.endsWith(':change'));
      if (ch.length) console.log(`pictures against ${v.runs[0].run}\n${formatTable(ch.map(([k, d]) => ({ shot: k.slice(0, -7), 'pixels over 8 %': d.changed, mean: d.mean })))}`);
      if (x.errors.length) console.log(`page errors: ${x.errors.join(' | ')}`);
    }
  }
  const f = path.join(a.shots ? path.resolve(a.shots) : process.cwd(), 'texture-budget.json');
  if (a.shots) { fs.writeFileSync(f, JSON.stringify(r, null, 1)); console.log(`\nwrote ${f}`); }
  process.exit(0);
}
