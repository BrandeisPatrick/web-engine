// In-game pictures of the traffic near the camera, the same shots before and after a change to the cars (capture.mjs
// takes its pictures with ?notraffic). The camera stands where the chase camera would behind a traffic car: 7.5 m
// back, three-quarter rear, and oncoming; the traffic is as the page's first bench pose leaves it.
//   node test/browser/traffic-shots.mjs atlanta-drive --shots=shots.json --out=dir/atl [--vehicles=dir] [--lengths=4.794,5.891]
// --shots     the camera poses in world coordinates. Written if missing: the traffic cars with the most company ahead
//             (five places, three views each); a later run with the same file takes the same pictures
// --out       the pictures' path prefix: <out>-chase<k>-{7m,3q,on}.png, and <out>-traffic.json (every car's pose)
// --vehicles  the model cars' files (<type>/{hero,mid,far}.glb) come from this folder instead of
//             samples/public/vehicles/, e.g. another commit's (`git archive <commit> samples/public/vehicles | tar -x
//             -C <dir>`, then <dir>/samples/public/vehicles): a before picture without touching the working tree
// --lengths   only cars of these body lengths (m) lead a shot (the model cars': their specs' L)
// --query     more page parameters (e.g. '&time=night')
// --run       seconds the traffic runs first with the camera at the first shot, so the cars gather round it (a place
//             far from the page's bench poses, e.g. a junction's traffic at its signals). A shot with "bake": true gives
//             cam and look as [x, height above the ground, z] in the bake frame (the map's coordinates)
// Prints per shot the traffic's level counts (hdStats). Needs Chrome and the GPU.
import fs from 'node:fs';
import * as H from './playwright.config.mjs';

const args = H.parseArgs(), pageId = args._[0], shotsFile = args.shots, prefix = args.out, extra = args.query || '';
if (!pageId || !shotsFile || !prefix) { console.error('usage: traffic-shots.mjs <page> --shots=<file.json> --out=<prefix> [--vehicles=<dir>] [--lengths=..] [--query=..]'); process.exit(1); }
const vite = await H.startVite(); const browser = await H.launchChrome();
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  if (args.vehicles) await ctx.route(/\/vehicles\/[\w-]+\/(hero|mid|far)\.glb/, (r) => r.fulfill({ path: args.vehicles + '/' + r.request().url().match(/\/vehicles\/([\w-]+\/(?:hero|mid|far)\.glb)/)[1], contentType: 'model/gltf-binary' }));
  const page = await ctx.newPage(); const errors = H.watchErrors(page);
  const path = await H.resolvePage(vite, pageId);
  const s = await H.loadSample(page, `${vite.base}${path}?bench=1&size=1280x800&quality=desktop&nostream=1&noworker=1${extra}`, errors, { timeout: 240000 });
  if (s.status !== 'ready') throw new Error(s.status + ' ' + s.note + ' ' + errors.join('|'));
  // the shots (if written already) in world coordinates: a "bake" shot's from the bake frame and the ground under it
  let shots = fs.existsSync(shotsFile) && await page.evaluate((shots) => {
    const w = (window.__chicago || window.__atlanta || window.__nyc || window.__miami).world, o = w.offset;
    const P = (p) => [p[0] - o.x, w.getGroundHeight(p[0] - o.x, p[2] - o.z) + p[1], p[2] - o.z];
    return shots.map((sh) => (sh.bake ? { ...sh, cam: P(sh.cam), look: P(sh.look) } : sh));
  }, JSON.parse(fs.readFileSync(shotsFile, 'utf8')));
  if (shots && args.run) await page.evaluate(async ({ sh, secs }) => {
    const g = window.__chicago || window.__atlanta || window.__nyc || window.__miami, cam = window.__sample.engine.camera;
    cam.position.set(...sh.cam); cam.lookAt(...sh.look); cam.updateMatrixWorld();
    for (let k = 0; k < secs * 30; k++) { g.world.update(1 / 30, cam.position); if (k % 150 === 0) await new Promise((r) => setTimeout(r)); }
  }, { sh: shots[0], secs: +args.run });
  const cars = await page.evaluate(() => {
    const g = window.__chicago || window.__atlanta || window.__nyc || window.__miami, T = g.world.traffic, out = [];
    if (!T) return out;
    const V = T.vehicles;
    for (let i = 0; i < V.length; i++) { const p = T.pose(i); out.push({ i, x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), yaw: +p.yaw.toFixed(3), active: p.active, L: V[i].L, W: V[i].W, H: V[i].Hc }); }
    return out;
  });
  fs.writeFileSync(`${prefix}-traffic.json`, JSON.stringify(cars));
  if (!shots) {
    const modelL = String(args.lengths || '').split(',').filter(Boolean).map(Number);
    const isModel = (c) => !modelL.length || modelL.some((l) => Math.abs(l - c.L) < 0.002);
    const A = cars.filter((c) => c.active);
    const scored = [];
    for (const c of A) {
      if (!isModel(c)) continue;
      const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw); // heading 0 faces -Z, positive turns left
      let near = 0, models = 0;
      for (const o of A) { if (o === c) continue; const dx = o.x - c.x, dz = o.z - c.z, d = Math.hypot(dx, dz), al = dx * fx + dz * fz; if (d < 45 && al > -4 && Math.abs(dx * fz - dz * fx) < 14) { near++; if (isModel(o)) models++; } }
      scored.push({ c, near, models });
    }
    scored.sort((a, b) => b.models * 2 + b.near - (a.models * 2 + a.near));
    shots = [];
    const used = [];
    for (const { c, near, models } of scored) {
      if (used.some((u) => Math.hypot(u.x - c.x, u.z - c.z) < 60)) continue;
      used.push(c);
      const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), k = shots.length / 3;
      shots.push({ name: `chase${k}-7m`, cam: [c.x - fx * 7.5, c.y + 2.3, c.z - fz * 7.5], look: [c.x + fx * 10, c.y + 0.8, c.z + fz * 10], fov: 62, lead: c.i, near, models });
      shots.push({ name: `chase${k}-3q`, cam: [c.x - fx * 6 - fz * 3.2, c.y + 1.5, c.z - fz * 6 + fx * 3.2], look: [c.x + fx * 6, c.y + 0.7, c.z + fz * 6], fov: 50, lead: c.i });
      shots.push({ name: `chase${k}-on`, cam: [c.x + fx * 9 - fz * 2.6, c.y + 1.3, c.z + fz * 9 + fx * 2.6], look: [c.x - fx * 6, c.y + 0.7, c.z - fz * 6], fov: 50, lead: c.i });
      if (shots.length >= 15) break;
    }
    fs.writeFileSync(shotsFile, JSON.stringify(shots));
  }
  await page.addStyleTag({ content: 'body *{visibility:hidden}#app canvas, canvas{visibility:visible}' });
  for (const sh of shots) {
    const st = await page.evaluate(async (sh) => {
      const h = window.__sample, g = window.__chicago || window.__atlanta || window.__nyc || window.__miami, cam = h.engine.camera;
      const orig = cam.lookAt;
      const place = () => { cam.position.set(...sh.cam); cam.up.set(0, 1, 0); orig.call(cam, ...sh.look); cam.fov = sh.fov || 62; cam.updateProjectionMatrix(); };
      cam.lookAt = function () { cam.lookAt = orig; place(); };
      h.pose(h.poses[0]);
      cam.lookAt = orig; place(); cam.updateMatrixWorld();
      await h.settle();
      place(); cam.updateMatrixWorld();
      if (g.world.traffic && g.world.traffic.refreshHD) g.world.traffic.refreshHD(cam.position);
      h.render(); h.render();
      const T = g.world.traffic; return T && T.hdStats ? T.hdStats() : null;
    }, sh);
    await page.screenshot({ path: `${prefix}-${sh.name}.png` });
    console.log('shot', sh.name, JSON.stringify(st));
  }
  if (errors.length) console.log('page errors:', errors.slice(0, 5).join(' | '));
} finally { await browser.close(); await vite.close(); }
