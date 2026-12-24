// A city page kept open in headless Chrome that answers questions: without a GPU a city takes one to two minutes to
// load, so load it once and ask it many times. One page at a time on a 16 GB machine (a city takes about 6 GB).
//   node tools/checks/live-page.mjs <city> <folder> [--query="&t=noon"] [--quality=desktop] &     (writes <folder>/ready)
// Then write <folder>/1.js, 2.js, ... in turn: each is the body of an async function run in the page, and what it returns
// is in <folder>/1.out, 2.out, ... An empty <folder>/quit.js ends it. In the page:
//   await go(x, z, headingDeg, onRoad)   the car there (bake frame: east, south; heading 0 north), the city streamed in
//   await at('pose')                     a bench view, streamed in and counted: { calls, tris, kit, built ... }
//   info()                               the same counts of the view as it is;   await frames(n)   n drawn frames
//   __sample.game                        the city's game (world, player, postfx, ...)
// Lines of their own in a command: `//shot <file.png> [width height]` saves the picture after it, `//heap` adds the heap
// after a collection, as the budget counts it (typed arrays too), and the download. The view between pictures is small (counts depend on its shape, 2268 x 1473, not on its size).
// A change to a source file reloads the page and loses these helpers: serve another checkout, or start it again.
import fs from 'node:fs';
import path from 'node:path';
import { openPage, pageTotals, parseArgs } from './lib.mjs';

const a = parseArgs(), [city, dir] = a._;
if (!dir) { console.error('usage: node tools/checks/live-page.mjs <city> <folder> [--query=...] [--quality=desktop|mobile]'); process.exit(2); }
const SMALL = { width: 512, height: 332 }, t0 = Date.now(), at = (f) => path.join(dir, f);
fs.mkdirSync(dir, { recursive: true });
const { page, errors, close } = await openPage(city, `autostart=1&quality=${a.quality || 'desktop'}&notraffic${a.query || ''}`, { size: [SMALL.width, SMALL.height] });
page.setDefaultTimeout(200000);
const cdp = await page.context().newCDPSession(page);
await page.addStyleTag({ content: 'body *{visibility:hidden} canvas{visibility:visible}' }); // the 3D view only
await page.evaluate(() => {
  const H = window.__sample, E = H.engine, G = H.game;
  const frames = window.frames = (k = 3) => new Promise((r) => { const f = () => (k-- > 0 ? requestAnimationFrame(f) : r()); f(); });
  const settle = async () => { E.stop(); await H.settle(); E.start(); }; // (no frames meanwhile: each costs seconds without a GPU)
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
  window.at = async (id) => { H.pose(id); await H.settle(); return { pose: id, ...window.info() }; };
});
fs.writeFileSync(at('ready'), `${((Date.now() - t0) / 1000).toFixed(0)} s\n`);
for (let n = 1; !fs.existsSync(at('quit.js')); ) {
  if (!fs.existsSync(at(`${n}.js`))) { await new Promise((r) => setTimeout(r, 200)); continue; }
  await new Promise((r) => setTimeout(r, 100)); // (written whole)
  const src = fs.readFileSync(at(`${n}.js`), 'utf8'), t = Date.now();
  let out;
  try {
    out = JSON.stringify(await page.evaluate(`(async () => { ${src}\n })()`));
    for (const m of src.matchAll(/^\/\/shot (\S+)(?: (\d+) (\d+))?/gm)) {
      await page.setViewportSize({ width: +(m[2] || 1280), height: +(m[3] || 720) });
      // (two frames first: the engine takes the new size in one, which clears the canvas)
      await page.evaluate(async () => { const H = window.__sample; await window.frames(2); if (H.frozen) { H.render(); H.render(); return null; } return window.frames(4); });
      await page.screenshot({ path: m[1], timeout: 180000 });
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
