// Pictures of a city page at fixed camera poses, for a before/after or a look at a place someone named. Loads the page
// once (desktop tier unless --quality=mobile, 1280 x 800 or --size, no traffic, every tile loaded; --stream: the tiles
// streamed round the camera as in play, the far city's boxes past them) and for each shot puts the camera at `cam` looking at
// `look`, both [x, height above the ground, z] in the bake frame (x east, z south; the map's coordinates, as
// map-check and the drives print them), with `fov` (default 62) and `far` (4000); `top: true` turns the picture north
// up for a view straight down (from 1500 m or lower: above that the fog hides the city). Use absolute: true for
// elevations in the map frame, e.g. under a bridge. Shots are JSON: [{ "name", "cam": [x, y, z], "look": [x, y, z], "fov" }, ...]
// (tools/checks/data/<city>-shots.json). Writes <prefix>-<name>.png and prints each view's draw calls and triangles;
// --minimap also saves the whole corner-map canvas; --time=<choice> picks the hour on the pause card's "Time of day" (the
// menu path: city, morning, noon, golden, dusk, night) before the shots, where --query="&t=" sets it by link.
// Compare two runs with pictures.mjs (diff, sheet).
//   node tools/checks/shots.mjs <page | city> <shots.json> <out-prefix> [--query="&t=13"] [--time=night] [--minimap] [--quality=mobile] [--size=WxH] [--stream] [--ms=N]
// --minimap also saves the whole corner-map canvas; --ms=N also times each view (N bench runs of 24 frames as played,
// their median and the runs: a measurement, so the main queue under quiet.sh; at a bench size, --size=2268x1473).
import fs from 'node:fs';
import path from 'node:path';
import { isMain } from '../cli.mjs';
import { openPage, parseArgs } from './lib.mjs';

/** Take the shots; resolves the files written. */
export async function takeShots(pageId, shots, prefix, { query = '', time = '', minimap = false, quality = 'desktop', size = '1280x800', stream = false, ms = 0 } = {}) {
  fs.mkdirSync(path.dirname(path.resolve(prefix)), { recursive: true });
  const { page, errors, close } = await openPage(pageId, `bench=1&size=${size}&quality=${quality}${stream ? '' : '&nostream=1'}&notraffic${query}`, { size: size.split('x').map(Number) });
  const files = [];
  try {
    if (time) { // the select on the pause card, as a player picks it
      const ok = await page.evaluate((v) => { const s = document.getElementById('ui-shell-time'); if (!s) return false; s.value = v; s.dispatchEvent(new Event('change')); return s.value === v; }, time);
      if (!ok) throw new Error(`no "Time of day" choice '${time}'`);
    }
    if (minimap) {
      const mm = await page.evaluate(() => { const m = window.__sample.game.hud?.minimap?.map?.map; return m ? m.canvas.toDataURL('image/png') : null; });
      if (mm) { fs.writeFileSync(`${prefix}-minimap.png`, Buffer.from(mm.split(',')[1], 'base64')); files.push(`${prefix}-minimap.png`); }
    }
    await page.addStyleTag({ content: 'body *{visibility:hidden} canvas{visibility:visible}' }); // the 3D view only
    for (const sh of shots) {
      await page.evaluate(async (sh) => {
        const h = window.__sample, w = h.game.world, o = w.offset, cam = h.engine.camera, orig = cam.lookAt;
        const gy = (x, z) => sh.absolute ? 0 : Math.max(0, w.getGroundHeight(x - o.x, z - o.z) || 0);
        const lens = () => { cam.fov = sh.fov || 62; cam.far = sh.far || 4000; cam.updateProjectionMatrix(); };
        cam.lookAt = function () { // the pose's own lookAt is replaced, once, by the shot's camera
          cam.lookAt = orig;
          cam.position.set(sh.cam[0] - o.x, gy(sh.cam[0], sh.cam[2]) + sh.cam[1], sh.cam[2] - o.z);
          cam.up.set(0, sh.top ? 0 : 1, sh.top ? -1 : 0);
          orig.call(cam, sh.look[0] - o.x, gy(sh.look[0], sh.look[2]) + sh.look[1], sh.look[2] - o.z);
          lens();
        };
        h.pose(h.poses[0]); lens();
        await h.settle(); lens(); // a pose may set the lens after lookAt
        h.render(); h.render();
      }, sh);
      const f = `${prefix}-${sh.name}.png`;
      await page.screenshot({ path: f });
      files.push(f);
      const i = await page.evaluate(() => window.__sample.info()); // one more frame of the same view: its counts
      console.log('shot', sh.name, `${i.drawCalls} draws ${i.triangles} triangles`);
      if (ms) {
        const r = await page.evaluate((n) => Array.from({ length: n }, () => window.__sample.bench(24)), ms), s = [...r].sort((a, b) => a - b);
        console.log('ms', sh.name, s[s.length >> 1].toFixed(2), `(${r.map((v) => v.toFixed(2)).join(' ')})`);
      }
    }
    if (errors.length) console.log('page errors:', errors.slice(0, 5).join(' | '));
  } finally { await close(); }
  return files;
}

if (isMain(import.meta.url)) {
  const a = parseArgs(), [pageId, shotsFile, prefix] = a._;
  if (!prefix) { console.log('usage: node tools/checks/shots.mjs <page | city> <shots.json> <out-prefix> [--query=&t=13] [--time=night] [--minimap] [--quality=mobile] [--size=WxH] [--stream] [--ms=N]'); process.exit(1); }
  await takeShots(pageId, JSON.parse(fs.readFileSync(shotsFile, 'utf8')), prefix, { query: typeof a.query === 'string' ? a.query : '', time: typeof a.time === 'string' ? a.time : '', minimap: !!a.minimap, quality: a.quality, size: a.size, stream: !!a.stream, ms: Number(a.ms) || 0 });
  process.exit(0);
}
