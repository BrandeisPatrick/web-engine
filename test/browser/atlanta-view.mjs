#!/usr/bin/env node
// Atlanta in headless Chrome on a machine without a GPU: npm run perf gives a page 90 s and times its frames, which
// software rendering cannot meet. This loads the page with no hurry and reads what does not depend on the GPU: draw
// calls and triangles per bench pose, the heap after a forced collection, the download, page errors. Frame times are
// not measured. --shots saves each view; --starts also opens the drive at places from the map, from behind the car.
//
//   node test/browser/atlanta-view.mjs [--tier=desktop|mobile] [--query=phone] [--poses=a,b] [--starts=emory,decatur]
//        [--snapshot=<file>]   (a V8 heap snapshot at the first pose, for tools/checks/heap-held.mjs --read)
//        [--shots=<dir>] [--size=756x491] [--drive=<seconds>] [--profile]   (--profile: what is live at the first pose, by the function that made it)
import fs from 'node:fs';
import { startVite, launchChrome, watchErrors, pageTotals, parseArgs, parseSize } from './playwright.config.mjs';

const a = parseArgs(), tier = a.tier || 'desktop', size = parseSize(a.size || (tier === 'mobile' ? '640x360' : '756x491'));
const vite = await startVite({ port: 5300 + Math.floor(Math.random() * 300) }), browser = await launchChrome();
const list = (v) => (typeof v === 'string' ? v.split(',').filter(Boolean) : null);
if (a.shots) fs.mkdirSync(a.shots, { recursive: true });
let bad = 0;
async function open(query) {
  const context = await browser.newContext({ viewport: { width: size.w, height: size.h }, deviceScaleFactor: 1 });
  await context.addInitScript(() => { try { performance.setResourceTimingBufferSize(20000); } catch { /* not supported */ } });
  const page = await context.newPage(), errors = watchErrors(page), t = Date.now();
  page.setDefaultTimeout(900000);
  const cdp = await context.newCDPSession(page);
  if (a.profile) { await cdp.send('HeapProfiler.enable'); await cdp.send('HeapProfiler.startSampling', { samplingInterval: 131072 }); }
  await page.goto(`${vite.base}/atlanta-drive/?quality=${tier}${a.query ? '&' + a.query : ''}&${query}`, { waitUntil: 'commit' });
  while (!errors.length && !(await page.evaluate(() => !!window.__sample?.ready).catch(() => false)) && Date.now() - t < 900000) await page.waitForTimeout(1000);
  const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); return page.evaluate(pageTotals); };
  return { context, page, errors, heap, cdp, s: (Date.now() - t) / 1000 };
}
/** In the page: the typed arrays that can be reached from the game, by where the first way to them leads. */
function arrays() {
  const seen = new Set(), sums = new Map(), queue = [[window.__atlanta, 'game'], [window.__sample, 'sample']]; let total = 0;
  for (let i = 0; i < queue.length; i++) {
    const [o, path] = queue[i]; queue[i] = null;
    if (!o || typeof o !== 'object' && typeof o !== 'function' || seen.has(o) || o instanceof Node || o === window) continue;
    seen.add(o);
    const buffer = o instanceof ArrayBuffer ? o : ArrayBuffer.isView(o) ? o.buffer : null;
    if (buffer) {
      if (o !== buffer) { if (seen.has(buffer)) continue; seen.add(buffer); }
      total += buffer.byteLength;
      sums.set(path, (sums.get(path) || 0) + buffer.byteLength);
      continue;
    }
    const at = (k) => (path.split('.').length < 7 ? `${path}.${Array.isArray(o) || /^\d+$/.test(k) ? '*' : k}${o[k]?.isObject3D && o[k].name ? `(${o[k].name.replace(/[\d_-]+/g, '#')})` : ''}` : path);
    try {
      if (o instanceof Map) for (const [k, v] of o) { queue.push([v, at('map')]); if (typeof k === 'object') queue.push([k, at('keys')]); }
      else if (o instanceof Set) for (const v of o) queue.push([v, at('set')]);
      else if (Array.isArray(o) && typeof o[0] === 'number') continue;
      else for (const [k, d] of Object.entries(Object.getOwnPropertyDescriptors(o))) { const v = d.value; if (v && typeof v === 'object') queue.push([v, at(k)]); }
    } catch { /* a cross-origin or revoked object */ }
  }
  return `  typed arrays reached: ${(total / 1048576).toFixed(0)} MB\n` + [...sums].sort((p, q) => q[1] - p[1]).slice(0, 50).map(([k, v]) => `    ${(v / 1048576).toFixed(1).padStart(6)} MB  ${k}`).join('\n');
}
function profile({ head }) {
  const own = new Map(), all = new Map(), add = (m, k, v) => m.set(k, (m.get(k) || 0) + v);
  const name = (f) => `${f.functionName || '(anonymous)'} ${f.url.split('/').pop().split('?')[0]}:${f.lineNumber + 1}`;
  const walk = (n, up, seen) => {
    const k = n.callFrame.url ? name(n.callFrame) : up; let sum = n.selfSize;
    add(own, k, n.selfSize);
    const next = seen.has(k) ? seen : new Set(seen).add(k);
    for (const c of n.children) sum += walk(c, k, next);
    if (!seen.has(k)) add(all, k, sum);
    return sum;
  };
  walk(head, '(root)', new Set());
  for (const [title, m] of [['made here', own], ['made here and below', all]]) {
    console.log('  ' + title);
    for (const [k, v] of [...m].sort((p, q) => q[1] - p[1]).slice(0, 45)) console.log(`    ${(v / 1048576).toFixed(1).padStart(6)} MB  ${k}`);
  }
}
try {
  if (a.poses !== 'none') {
    const { context, page, errors, heap, cdp, s } = await open(`bench=1&size=${size.w}x${size.h}`);
    const m = errors.length ? null : await heap();
    console.log(`${tier}: ready in ${s.toFixed(0)} s, heap ${m?.heapMB.toFixed(0)} MB, download ${m?.assetMB.toFixed(2)} MB`);
    // A held view renders 48 frames to settle its histories: minutes each in software. The counts need one, a picture a few.
    if (m) await page.evaluate(() => {
      const fx = window.__atlanta?.postfx; if (!fx) return;
      const render = fx.render; let left = 3;
      fx.render = function (dt) { if (left-- > 0) return render.call(this, dt); };
      window.__frames = (n) => { left = n; };
    });
    if (m) for (const pose of list(a.poses) || await page.evaluate(() => window.__sample.poses.slice())) {
      const r = await page.evaluate(async (p) => { const h = window.__sample; window.__frames?.(1); h.pose(p); window.__frames?.(3); await h.settle(); window.__frames?.(2); h.render(); const i = h.info(); return { draws: i.drawCalls, tris: i.triangles, png: h.engine.renderer.domElement.toDataURL('image/png') }; }, pose);
      console.log(`  ${pose.padEnd(16)} ${String(r.draws).padStart(4)} draws  ${(r.tris / 1e6).toFixed(2)} M triangles  heap ${(await heap()).heapMB.toFixed(0)} MB`);
      if (a.snapshot) {
        const out = fs.openSync(a.snapshot, 'w');
        cdp.on('HeapProfiler.addHeapSnapshotChunk', ({ chunk }) => fs.writeSync(out, chunk));
        await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
        fs.closeSync(out); break;
      }
      if (a.profile) { console.log(await page.evaluate(arrays)); profile((await cdp.send('HeapProfiler.getSamplingProfile')).profile); break; }
      if (a.shots) fs.writeFileSync(`${a.shots}/${pose}.png`, Buffer.from(r.png.split(',')[1], 'base64'));
    }
    for (const e of errors) { bad++; console.log('  ' + e); }
    await context.close();
  }
  for (const id of list(a.starts) || []) {
    const { context, page, errors, heap, s } = await open(`start=${id}&autostart=1`);
    if (!errors.length) {
      await page.waitForTimeout(6000);
      if (a.shots) fs.writeFileSync(`${a.shots}/start-${id}.png`, await page.screenshot());
      if (a.drive) {
        const at = () => page.evaluate(() => { const { vc } = window.__atlanta.player, p = vc.position; return { x: p.x, y: p.y, z: p.z, ground: window.__atlanta.world.getGroundHeight(p.x, p.z), street: window.__atlanta.street?.[0] }; });
        const from = await at(); await page.keyboard.down('KeyW'); await page.waitForTimeout(a.drive * 1000); const to = await at(); await page.keyboard.up('KeyW');
        console.log(`  ${id}: W held ${a.drive} s: ${Math.hypot(to.x - from.x, to.z - from.z).toFixed(0)} m along ${to.street}, ${(to.y - to.ground).toFixed(2)} m over the ground`);
      }
    }
    const m = errors.length ? null : await heap();
    console.log(`${id}: ready in ${s.toFixed(0)} s, heap ${m?.heapMB.toFixed(0)} MB, download ${m?.assetMB.toFixed(2)} MB, ${errors.length} errors`);
    for (const e of errors) { bad++; console.log('  ' + e); }
    await context.close();
  }
} finally { await browser.close(); await vite.close(); }
process.exit(bad ? 1 : 0);
