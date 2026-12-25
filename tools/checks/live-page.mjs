// A city page kept open in headless Chrome that answers questions: without a GPU a city takes one to two minutes to
// load, so load it once and ask it many times. One page at a time on a 16 GB machine (a city takes about 6 GB).
//   node tools/checks/live-page.mjs <city> <folder> [--query="&t=noon"] [--quality=desktop] [--draw] &     (writes <folder>/ready)
// Then write <folder>/1.js, 2.js, ... in turn: each is the body of an async function run in the page, and what it returns
// is in <folder>/1.out, 2.out, ... An empty <folder>/quit.js ends it. In the page:
//   await go(x, z, headingDeg, onRoad)   the car there (bake frame: east, south; heading 0 north), the city streamed in
//   await at('pose')                     a bench view, streamed in and counted: { calls, tris, kit, built ... }
//   info()                               the same counts of the view as it is;   await frames(n)   n drawn frames
//   __sample.game                        the city's game (world, player, postfx, ...)
//   census(n)                            one frame's draws and triangles per pass and system, the n largest first
//   await gpu(on)                        false (how the page starts): the GPU's draw calls are left out, so counting costs
//                                        the main thread's time only; true (for a shot): drawn, the shadow maps made anew.
//                                        `--draw`: always drawn. For pictures: the sky's reflections, haze and clouds are
//                                        baked between the shots, and come out black in a page that leaves its draws out
//   await ab(off, on, w, h)              the held view drawn after off() and after on(): how many pixels differ
//                                        ({ differ, strong: by more than 16 of 255, max, box }); the two pictures kept for `//abshot <file.png>`
// Lines of their own in a command: `//shot <file.png> [width height]` saves the picture after it, `//heap` adds the heap
// after a collection, as the budget counts it (typed arrays too), and the download. The view between pictures is small (counts depend on its shape, 2268 x 1473, not on its size).
// `//cpu` a CPU profile of the command: the functions with the most time of their own.
// A change to a source file reloads the page and loses these helpers: serve another checkout, or start it again.
import fs from 'node:fs';
import path from 'node:path';
import { openPage, pageTotals, parseArgs } from './lib.mjs';

const a = parseArgs(), [city, dir] = a._;
if (!dir) { console.error('usage: node tools/checks/live-page.mjs <city> <folder> [--query=...] [--quality=desktop|mobile] [--draw]'); process.exit(2); }
const SMALL = { width: 512, height: 332 }, t0 = Date.now(), at = (f) => path.join(dir, f);
fs.mkdirSync(dir, { recursive: true });
const { page, errors, close } = await openPage(city, `autostart=1&quality=${a.quality || 'desktop'}&notraffic${a.query || ''}`, { size: [SMALL.width, SMALL.height] });
page.setDefaultTimeout(200000);
const cdp = await page.context().newCDPSession(page);
await page.addStyleTag({ content: 'body *{visibility:hidden} canvas{visibility:visible}' }); // the 3D view only
await page.evaluate((draw) => { window.__draw = draw; }, !!a.draw);
await page.evaluate(() => {
  const H = window.__sample, E = H.engine, G = H.game;
  const frames = window.frames = (k = 3) => new Promise((r) => { const f = () => (k-- > 0 ? requestAnimationFrame(f) : r()); f(); });
  const eye = G.postfx && G.postfx.autoExposure;
  const settle = async () => { E.stop(); await H.settle(); if (eye) G.postfx.autoExposure = true; E.start(); }; // (no frames meanwhile: each costs seconds without a GPU; the eye adapts again after the bench's held view, or a shaded street is black)
  window.go = async (x, z, deg = 0, road = false) => {
    H.resume();
    const o = G.world.offset;
    G.placeCar(x - o.x, z - o.z, (-deg * Math.PI) / 180);
    if (road) { G.resetCar(); const v = G.player.vc; G.placeCar(v.position.x, v.position.z, v.heading); }
    G.rig.enabled = true; G.rig.snap();
    await frames(2); await settle();
    G.rig.enabled = true; G.rig.snap(); // (the bench's settle holds the camera)
    await frames(4);
  };
  window.info = () => {
    const w = G.world, S = w.streamer, built = {}, R = E.renderer.info.render, c = E.camera.position;
    for (const T of S ? S.tiles : []) if (T.level > 0) { const k = T.parent ? 'detail' : (T.layer && T.layer.name) || 'tile'; built[k] = (built[k] || 0) + 1; }
    return { camera: [c.x + w.offset.x, c.y, c.z + w.offset.z].map(Math.round), calls: R.calls, tris: R.triangles, kit: w.buildingKit && w.buildingKit.counts, built, pending: S ? S.stats.pending : 0 };
  };
  // what a frame sends the GPU, left out while only counted (three counts the draws itself)
  const R = E.renderer, gl = R.getContext(), md = gl.getExtension('WEBGL_multi_draw'), own = [];
  for (const [o, names] of [[gl, ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']], [md, ['multiDrawElementsWEBGL', 'multiDrawArraysWEBGL', 'multiDrawElementsInstancedWEBGL', 'multiDrawArraysInstancedWEBGL']]]) if (o) for (const k of names) own.push([o, k, o[k]]);
  const none = () => {};
  let drawn = true;
  window.gpu = (on) => {
    if (on === drawn) return;
    drawn = on;
    for (const [o, k, f] of own) o[k] = on ? f : none;
    const A = G.world.atmo;
    if (!on) return;
    if (A.shadowCache) A.shadowCache.invalidate('shot'); // (what was left out is in no map)
    for (const l of A.cascadeLights) l.shadow.needsUpdate = true;
  };
  const C = { on: null, shadow: 0 }, scene = E.scene;
  const nameOf = (o) => { const p = []; for (let x = o; x && x !== scene; x = x.parent) if (x.name) p.unshift(x.name); return (p.join('/') || o.type).replace(/:[\w~.-]+\.\d+$/, '').replace(/[-_]?\d+/g, '#').slice(0, 60); };
  const sm = R.shadowMap, smr = sm.render, rbd = R.renderBufferDirect;
  R.renderBufferDirect = function (cam, sc, g, m, o, gr) {
    if (!C.on) return rbd.call(this, cam, sc, g, m, o, gr);
    const ri = R.info.render, c0 = ri.calls, t0 = ri.triangles;
    rbd.call(this, cam, sc, g, m, o, gr);
    if (ri.calls === c0) return;
    const k = `${C.shadow ? 'shadow' : sc === scene ? 'view' : 'post'}|${nameOf(o)}`, e = C.on[k] || (C.on[k] = [0, 0, 0]);
    e[0] += ri.calls - c0; e[1] += ri.triangles - t0; e[2] += o.isBatchedMesh ? o._multiDrawCount : 1;
  };
  sm.render = function (...a) { C.shadow++; try { return smr.apply(this, a); } finally { C.shadow--; } };
  window.census = (n = 14) => {
    C.on = {}; H.render();
    const e = C.on, tot = {}; C.on = null;
    for (const [k, v] of Object.entries(e)) { const t = tot[k.split('|')[0]] ||= [0, 0, 0]; for (let i = 0; i < 3; i++) t[i] += v[i]; }
    return { tot, top: Object.entries(e).sort((a, b) => b[1][1] - a[1][1]).slice(0, n).map(([k, v]) => `${k} ${v[0]} draws (${v[2]}) ${(v[1] / 1000).toFixed(1)}k`) };
  };
  const shotOf = (w, h) => {
    const b = new Uint8Array(w * h * 4);
    H.render(); H.render(); // (the second with every map and buffer of this state)
    R.setRenderTarget(null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b);
    return b;
  };
  window.ab = async (off, on, w = 1134, h = 736) => {
    const was = drawn; H.freeze(); H.resize(w, h); gpu(true);
    await off(); if (G.world.atmo.shadowCache) G.world.atmo.shadowCache.invalidate('shot');
    const a = shotOf(w, h), again = shotOf(w, h);
    await on(); if (G.world.atmo.shadowCache) G.world.atmo.shadowCache.invalidate('shot');
    const b = shotOf(w, h), box = [w, h, 0, 0];
    let differ = 0, strong = 0, max = 0, noise = 0;
    for (let i = 0; i < a.length; i += 4) {
      const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]));
      if (a[i] !== again[i] || a[i + 1] !== again[i + 1] || a[i + 2] !== again[i + 2]) noise++;
      if (!d) continue;
      const x = (i / 4) % w, y = h - 1 - Math.floor(i / 4 / w);
      differ++; if (d > 16) strong++; if (d > max) max = d;
      box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y);
    }
    window.abPair = { a, b, w, h };
    gpu(was);
    return { differ, strong, max, noise, of: w * h, ...(differ && { box }) };
  };
  window.abPicture = () => { // the two one over the other, then where they differ
    const { a, b, w, h } = window.abPair, c = Object.assign(document.createElement('canvas'), { width: w, height: 3 * h }), x = c.getContext('2d'), I = x.createImageData(w, 3 * h);
    for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) {
      const s = 4 * ((h - 1 - y) * w + i);
      for (let q = 0; q < 3; q++) { I.data[4 * (y * w + i) + q] = a[s + q]; I.data[4 * ((y + h) * w + i) + q] = b[s + q]; I.data[4 * ((y + 2 * h) * w + i) + q] = Math.min(255, 12 * Math.abs(a[s + q] - b[s + q])); }
      for (let k = 0; k < 3; k++) I.data[4 * ((y + k * h) * w + i) + 3] = 255;
    }
    x.putImageData(I, 0, 0);
    return c.toDataURL('image/png').split(',')[1];
  };
  if (!window.__draw) gpu(false);
  window.at = async (id) => { H.pose(id); await H.settle(); return { pose: id, ...window.info() }; };
});
fs.writeFileSync(at('ready'), `${((Date.now() - t0) / 1000).toFixed(0)} s\n`);
for (let n = 1; !fs.existsSync(at('quit.js')); ) {
  if (!fs.existsSync(at(`${n}.js`))) { await new Promise((r) => setTimeout(r, 200)); continue; }
  await new Promise((r) => setTimeout(r, 100)); // (written whole)
  const src = fs.readFileSync(at(`${n}.js`), 'utf8'), t = Date.now();
  let out;
  try {
    const cpu = /^\/\/cpu/m.test(src);
    if (cpu) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 100 }); await cdp.send('Profiler.start'); }
    out = JSON.stringify(await page.evaluate(`(async () => { ${src}\n })()`));
    if (cpu) {
      const { profile } = await cdp.send('Profiler.stop'), of = new Map(profile.nodes.map((q) => [q.id, q.callFrame])), ms = new Map();
      profile.samples.forEach((id, i) => { const f = of.get(id), k = `${f.functionName || '(anon)'} ${f.url.split('/').pop().split('?')[0]}:${f.lineNumber + 1}`; ms.set(k, (ms.get(k) || 0) + profile.timeDeltas[i] / 1000); });
      out += `\n${[...ms].sort((x, y) => y[1] - x[1]).slice(0, 25).map(([k, v]) => `${v.toFixed(1)} ms ${k}`).join('\n')}`;
    }
    for (const m of src.matchAll(/^\/\/abshot (\S+)/gm)) fs.writeFileSync(m[1], Buffer.from(await page.evaluate('abPicture()'), 'base64'));
    for (const m of src.matchAll(/^\/\/shot (\S+)(?: (\d+) (\d+))?/gm)) {
      await page.setViewportSize({ width: +(m[2] || 1280), height: +(m[3] || 720) });
      // (two frames first: the engine takes the new size in one, which clears the canvas)
      await page.evaluate(async () => { const H = window.__sample; window.gpu(true); await window.frames(2); if (H.frozen) { H.render(); H.render(); return null; } return window.frames(4); });
      await page.screenshot({ path: m[1], timeout: 180000 });
      await page.evaluate(() => window.__draw || window.gpu(false));
      await page.setViewportSize(SMALL);
    }
    if (/^\/\/heap/m.test(src)) { // what the budget counts (perf.mjs pageTotals: typed arrays too, not only the script's objects)
      await cdp.send('HeapProfiler.collectGarbage');
      const h = await cdp.send('Runtime.getHeapUsage'), { heapMB, assetMB } = await page.evaluate(pageTotals);
      out += `  heap ${Math.round(heapMB)} MB as budgeted (objects ${Math.round(h.usedSize / 1048576)} MB, the rest typed arrays), ${assetMB.toFixed(1)} MB downloaded`;
    }
  } catch (e) { out = `error: ${String(e).slice(0, 800)}`; }
  fs.writeFileSync(at(`${n}.part`), `${out}\n[${((Date.now() - t) / 1000).toFixed(0)} s]${errors.length ? ` page errors: ${errors.slice(0, 3).join(' | ').slice(0, 500)}` : ''}\n`);
  fs.renameSync(at(`${n}.part`), at(`${n}.out`)); n++;
}
await close();
process.exit(0);
