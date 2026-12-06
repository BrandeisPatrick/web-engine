// Pictures of the van liveries (src/world/Liveries.js) to look at, 1920 x 1080, into test/browser/out/liveries/:
//   lineup.png                   samples/dev/vehicles.html?lineup=1: every van body, a row of liveries, the vans turned
//                                left side / right side / rear to the camera in turn
//   <body>-<face>.png            one body with all its liveries, all turned the same way (left, right, rear)
//   lineup-mid.png, lineup-far.png  the mid and far levels (far: each livery's average colour)
//   nyc-night.png                a street where the traffic shows at least three vans (?vans=4: four times their share;
//                                the camera above the road of a group of vans; their count in view is printed). Miami's
//                                set has only the shuttle van, too few to find three on one road
// Run through the machine's GPU lock: node test/browser/liveries.mjs [--only=lineup|bodies|lod|cities]
import fs from 'node:fs';
import path from 'node:path';
import { startVite, launchChrome, watchErrors, loadSample, repoRoot, parseArgs } from './playwright.config.mjs';

const args = parseArgs();
const only = args.only || '';
const OUT = path.join(repoRoot, 'test/browser/out/liveries');
fs.mkdirSync(OUT, { recursive: true });
const BODIES = ['van-cargo-high', 'van-cargo-low', 'van-shuttle', 'step-van'];
const vite = await startVite();
const browser = await launchChrome();
let failed = 0;
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = watchErrors(page);
async function dev(query, file) {
  await page.goto(`${vite.base}/dev/vehicles.html?shot=1&time=noon&${query}`, { timeout: 90000 });
  await page.waitForFunction(() => window.__veh && window.__veh.ready, null, { timeout: 90000 }).catch((e) => { throw new Error(`${query}: not ready (${errors.join('; ')})`); });
  await page.evaluate(() => window.__veh.set({}, 20));
  await page.screenshot({ path: path.join(OUT, file) });
  console.log(`${file}: ${await page.evaluate(() => (window.__veh.info.lineup || []).length)} vans`);
}
try {
  if (!only || only === 'lineup') await dev('lineup=1', 'lineup.png');
  if (!only || only === 'bodies') for (const b of BODIES) for (const f of ['left', 'right', 'rear']) await dev(`lineup=1&body=${b}&face=${f}${f === 'rear' ? '&cols=6' : ''}`, `${b}-${f}.png`);
  if (!only || only === 'lod') for (const l of ['mid', 'far']) await dev(`lineup=1&lod=${l}`, `lineup-${l}.png`);
  if (!only || only === 'cities') {
    for (const id of ['nyc-night']) {
      await loadSample(page, `${vite.base}/${id}/?autostart=1&vans=4&nohelp=1`, errors); // four times the vans' share, no controls card
      // the traffic's vans: drive the clock until three or more are on one road (either way, 50 m), then look at them
      // from above the road (clear of the buildings), behind the rearmost (the camera is the page's own; the loop is frozen)
      const r = await page.evaluate(async () => {
        const S = window.__sample, g = window.__nyc || window.__miami, T = g.world.traffic, V = T.sim.vehicles;
        const names = T.meshes.map((m) => (m ? m.name.replace('traffic-', '') : ''));
        const vans = () => V.filter((v) => T.act[v.id] && /van-/.test(names[v.type])).map((v) => { const q = v.id * 6; return { x: T.pp[q], y: T.pp[q + 1], z: T.pp[q + 2], yaw: T.pp[q + 3] }; });
        let best = null;
        // on a's road (either way): within 10 m of its axis, 50 m along it
        const onRoad = (a, o) => { const fx = -Math.sin(a.yaw), fz = -Math.cos(a.yaw), dx = o.x - a.x, dz = o.z - a.z; return Math.abs(dx * fz - dz * fx) < 10 && Math.abs(dx * fx + dz * fz) < 50; };
        for (let k = 0; k < 180 && !best; k++) {
          for (const a of vans()) { const near = vans().filter((o) => onRoad(a, o)); if (near.length >= 3 && (!best || near.length > best.near.length)) best = { a, near }; }
          if (!best) await new Promise((res) => setTimeout(res, 1000));
        }
        const total = V.filter((v) => /van-/.test(names[v.type])).length;
        if (!best) return { total, found: 0 };
        S.freeze();
        if (g.drive) g.drive.visual.root.visible = false;
        const n = best.near.length, c = best.near.reduce((o, p) => ({ x: o.x + p.x / n, y: o.y + p.y / n, z: o.z + p.z / n }), { x: 0, y: 0, z: 0 });
        const fx = -Math.sin(best.a.yaw), fz = -Math.cos(best.a.yaw), cam = g.engine.camera, A = best.a;
        const t = Math.min(...best.near.map((p) => (p.x - A.x) * fx + (p.z - A.z) * fz)) - 14; // behind the rearmost, above the road
        cam.position.set(A.x + fx * t, A.y + 11, A.z + fz * t); cam.lookAt(c.x, c.y + 0.5, c.z); cam.updateMatrixWorld();
        const inView = () => best.near.filter((p) => { const v = new cam.position.constructor(p.x, p.y + 1, p.z).project(cam); return Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && v.z < 1; }).length;
        // the traffic presents the cars near the camera it was last given: give it this one (frozen: the game's own
        // update does not run), a few frames for the worker's answers, then the detail rings
        for (let i = 0; i < 8; i++) { T.update(1 / 120, cam.position, g.world.atmo.darkness); await new Promise((res) => requestAnimationFrame(res)); }
        T.refreshHD(cam.position);
        for (let i = 0; i < 12; i++) { S.render(); await new Promise((res) => requestAnimationFrame(res)); }
        return { total, found: n, view: inView() };
      });
      await page.screenshot({ path: path.join(OUT, `${id}.png`) });
      console.log(`${id}.png: ${r.total} vans in the traffic, ${r.found} in the group looked at, ${r.view || 0} in view (not hidden behind anything: look)`);
      if (!(r.view >= 3)) failed++;
    }
  }
  if (errors.length) { failed++; for (const e of errors) console.log('  error: ' + e); }
} finally {
  await browser.close(); await vite.close();
}
process.exit(failed ? 1 : 0);
