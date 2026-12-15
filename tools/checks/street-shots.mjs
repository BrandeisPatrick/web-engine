// Street-level pictures from the game's own chase camera, for a before/after of what a driver sees (signs, shop
// fronts, lights). Loads the page once (autostart, no traffic, every tile loaded; desktop unless --quality=mobile), and
// for each shot puts the player's car on a street and lets the game run (the chase rig settles behind it) before the
// picture. A shot is { "name", "car": [x, z, heading] } (bake frame, as map-check and the drives print it; heading in
// degrees, 0 = north (-z), 90 = east), { "name", "start": true } (the city's start) or { "name", "shops": k }: the k-th street (0 = the best) with the most shop
// fronts (the building builder's samples with a store) within 30 m of a 40 m stretch, the stretches at least 150 m apart;
// the place each shop shot used is printed, to be pinned as `car` for the after pictures. `"road": true` moves the car
// onto the nearest street (as the game's reset does: on its centre line, along it) and `"look": [x, z]` (bake frame)
// then turns it toward a point; the pose used is printed, to pin. Writes <prefix>-<name>.png. --close adds four pictures
// from 2 to 20 m at each shot (CLOSE below: the kerb and sidewalk, the wall beside the car, the road surface, the
// driver's eye), as <prefix>-<name>-<view>.png: what the surfaces look like when the player is next to them.
//   node tools/checks/street-shots.mjs <page | city> <shots.json> <out-prefix> [--query="&t=dusk"] [--quality=mobile]
//     [--size=1280x800] [--wait=3000] [--close] [--traffic]   (--traffic: the moving cars and the near car models stay)
import fs from 'node:fs';
import path from 'node:path';
import { isMain } from '../cli.mjs';
import { openPage, parseArgs } from './lib.mjs';

/** The close views: camera and target as [right, up, forward] metres from the car, and the lens. */
export const CLOSE = {
  kerb: { cam: [1, 1.1, 0], look: [6, 0.1, 6], fov: 55 },
  wall: { cam: [2, 1.6, 0], look: [30, 2.2, 5], fov: 55 },
  road: { cam: [0, 0.7, 3], look: [0.6, 0, 8], fov: 55 },
  eye: { cam: [0.8, 1.3, 4.5], look: [2.5, 1.3, 40], fov: 62 },
};

/** Take the shots; resolves [{ file, car }] (car: the place used, bake frame). */
export async function streetShots(pageId, shots, prefix, { query = '', quality = 'desktop', size = [1280, 800], wait = 3000, close: closeViews = false, traffic = false } = {}) {
  fs.mkdirSync(path.dirname(path.resolve(prefix)), { recursive: true });
  const { page, errors, close } = await openPage(pageId, `autostart=1&quality=${quality}&nostream=1${traffic ? '' : '&notraffic'}${query}`, { size });
  const out = [];
  try {
    await page.addStyleTag({ content: 'body *{visibility:hidden} canvas{visibility:visible}' }); // the 3D view only
    for (const sh of shots) {
      const car = await page.evaluate((sh) => {
        const game = window.__sample.game, w = game.world, o = w.offset;
        let at = sh.car;
        if (sh.start) { const s = game.start; at = [+(s.x + o.x).toFixed(1), +(s.z + o.z).toFixed(1), +(-s.h * 180 / Math.PI).toFixed(1), 'start']; }
        if (!at) { // the k-th stretch of street with the most shop fronts beside it
          const S = (w.buildingSamples || []).filter((b) => b.store), runs = [];
          for (const r of w.data.roads) {
            if (!r || !r.p || !r.n || r.b || /motorway|trunk|_link|service/.test(r.t || '')) continue;
            for (let i = 0; i < r.p.length - 1; i++) {
              const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1], L = Math.hypot(bx - ax, bz - az);
              for (let s = 20; s < L - 20; s += 40) {
                const x = ax + (bx - ax) * s / L, z = az + (bz - az) * s / L;
                const n = S.reduce((c, b) => c + (Math.hypot(b.x - x, b.z - z) < 30 ? 1 : 0), 0);
                if (n) runs.push({ n, x, z, h: Math.atan2(bx - ax, -(bz - az)) * 180 / Math.PI, name: r.n });
              }
            }
          }
          runs.sort((a, b) => b.n - a.n);
          const picked = [];
          for (const r of runs) { if (picked.every((p) => Math.hypot(p.x - r.x, p.z - r.z) > 150)) picked.push(r); if (picked.length > sh.shops) break; }
          const r = picked[sh.shops];
          if (!r) return null;
          at = [+(r.x + o.x).toFixed(1), +(r.z + o.z).toFixed(1), +r.h.toFixed(1), r.name, r.n];
        }
        const h = at[2] * Math.PI / 180; // heading: forward (sin h, -cos h); the kit's h: forward (-sin, -cos)
        game.placeCar(at[0] - o.x, at[1] - o.z, -h);
        if (sh.road || sh.look) {
          if (sh.road) game.resetCar();
          const p = game.player.vc.position, k = sh.look ? Math.atan2(-(sh.look[0] - o.x - p.x), -(sh.look[1] - o.z - p.z)) : game.player.vc.heading;
          game.placeCar(p.x, p.z, k);
          at = [+(p.x + o.x).toFixed(1), +(p.z + o.z).toFixed(1), +(-k * 180 / Math.PI).toFixed(1), ...at.slice(3)];
        }
        game.rig.snap();
        return at;
      }, sh);
      if (!car) { console.log(`shot ${sh.name}: no street with shop fronts`); continue; }
      await page.waitForTimeout(wait);
      const file = `${prefix}-${sh.name}.png`;
      await page.screenshot({ path: file });
      out.push({ file, car });
      console.log(`shot ${sh.name}  car ${JSON.stringify(car)}  ${file}`);
      for (const [view, v] of Object.entries(closeViews ? CLOSE : {})) {
        await page.evaluate((v) => { // the rig's own lookAt is replaced by the view's camera, until the next view
          const h = window.__sample, cam = h.engine.camera, p = h.game.player.vc.position, k = h.game.player.vc.heading;
          const at = ([r, u, f]) => [p.x + r * Math.cos(k) - f * Math.sin(k), p.y + u, p.z - r * Math.sin(k) - f * Math.cos(k)];
          cam.lookAt = function () {
            cam.position.set(...at(v.cam)); cam.fov = v.fov; cam.updateProjectionMatrix();
            Object.getPrototypeOf(cam).lookAt.call(cam, ...at(v.look));
          };
        }, v);
        await page.waitForTimeout(1200);
        await page.screenshot({ path: `${prefix}-${sh.name}-${view}.png` });
      }
      if (closeViews) await page.evaluate(() => { delete window.__sample.engine.camera.lookAt; });
    }
    if (errors.length) console.log('page errors:', errors.slice(0, 5).join(' | '));
  } finally { await close(); }
  return out;
}

if (isMain(import.meta.url)) {
  const a = parseArgs(), [pageId, shotsFile, prefix] = a._;
  if (!prefix) { console.log('usage: node tools/checks/street-shots.mjs <page | city> <shots.json> <out-prefix> [--query=&t=dusk] [--quality=mobile] [--size=WxH] [--wait=ms] [--close]'); process.exit(1); }
  const size = typeof a.size === 'string' ? a.size.split('x').map(Number) : [1280, 800];
  await streetShots(pageId, JSON.parse(fs.readFileSync(shotsFile, 'utf8')), prefix, { query: typeof a.query === 'string' ? a.query : '', quality: a.quality || 'desktop', size, wait: +a.wait || 3000, close: !!a.close, traffic: !!a.traffic });
  process.exit(0);
}
