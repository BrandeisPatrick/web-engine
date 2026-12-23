// The car the player drives, its files against another folder's (the before): pictures of the car and what a frame
// with it costs. Variants: `new` (the files as served) and `old` (--vehicles=<dir>: every model car's files from
// that folder, e.g. another commit's: `git archive <commit> samples/public/vehicles | tar -x -C <tmp>`, then
// <tmp>/samples/public/vehicles; a level the folder lacks is its hero.glb). The car stands at the page's start.
//   pictures (the default): the page as played (autostart, no traffic, the city streamed: all of Atlanta at once, ?nostream,
//     is more than a desktop tab can hold), per tier and variant: `chase` (the game's
//     own chase camera) and the camera at fixed places round the car (VIEWS: its tail, both three-quarters, its side,
//     a wheel, a tail lamp; from its left), as <out>/<tier>-<variant>-<view>.png. Run it through gpu-share.sh.
//   --time: the bench harness instead, the variants loaded in turn, round after round: the camera at the chase
//     camera's place, measured as npm run perf measures (GPU-synchronised ms of live frames, the median of --repeats
//     runs), with the frame's triangles and draw calls. It measures time: the GPU queue under quiet.sh (docs/CHECKS.md).
// --cars=<id,id,...> (a game with car cards): the first is the car the page loads with, the others are picked in turn in
//   the same page as a player picks them, so one load of the city shows or times them all; then the files are
//   <tier>-<variant>-<car>-<view>.png. Without it: the page's own car (or ?car= in --query).
// Both print the car files each variant fetched and their bytes (what a tier downloads for its cars), and with --cars
// what each pick fetched on top.
//   node tools/checks/car-ab.mjs --vehicles=<dir> [--page=atlanta-drive] [--tiers=desktop,mobile] [--query=pilot&t=night]
//     [--cars=saloon,crossover] [--out=dir] [--only=new] [--time [--rounds=2] [--repeats=5]]
import fs from 'node:fs';
import path from 'node:path';
import { launchChrome, startVite, resolvePage, loadSample, watchErrors, outDir, parseArgs, repoRoot } from './lib.mjs';

/** The views round the car: camera and target as [right, up, forward] metres from the middle of its wheelbase on the ground, and the lens. */
export const VIEWS = {
  tail: { cam: [0, 1.5, -6.2], look: [0, 0.95, -3], fov: 40 },
  rear34: { cam: [-2.8, 1.5, -5.4], look: [0, 0.9, -1.5], fov: 50 },
  side: { cam: [-5.4, 1.2, 0], look: [0, 0.9, 0], fov: 62 },
  front34: { cam: [-2.8, 1.4, 5.2], look: [0, 0.9, 1.4], fov: 50 },
  wheel: { cam: [-2.3, 0.62, -2.9], look: [-0.9, 0.42, -1.85], fov: 40 },
  taillamp: { cam: [-1.3, 1.25, -4.2], look: [-0.9, 1.13, -3], fov: 30 },
};
const CHASE = { cam: [0, 2.6, -7.6], look: [0, 1.1, 2], fov: 55 }; // the timed view: about where the chase rig rests
const SIZE = { desktop: [2268, 1473], mobile: [1280, 720] }; // the bench sizes (bench/budgets.json)

// in the page: the camera at a view round the car until the next call (the rig's and a pose's lookAt are replaced)
function carView(v) {
  const h = window.__sample, g = h.game, cam = h.engine.camera, p = g.player.vc.position, k = g.player.vc.heading;
  const y = g.world.getGroundHeight(p.x, p.z) || 0, at = ([r, u, f]) => [p.x + r * Math.cos(k) - f * Math.sin(k), y + u, p.z - r * Math.sin(k) - f * Math.cos(k)];
  cam.lookAt = function () { cam.position.set(...at(v.cam)); cam.up.set(0, 1, 0); cam.fov = v.fov; cam.updateProjectionMatrix(); Object.getPrototypeOf(cam).lookAt.call(cam, ...at(v.look)); };
  cam.lookAt();
  g.player.root.visible = true;
}
async function timed({ repeats }) { // (the bench poses hide the car: show it, at the chase view)
  const s = window.__sample;
  s.pose(s.poses[0]); carView(window.__chase); await s.settle();
  s.game.player.root.visible = true;
  const ms = []; for (let i = 0; i < repeats; i++) ms.push(s.bench(24));
  const info = s.info();
  return { ms, drawCalls: info.drawCalls, triangles: info.triangles };
}

// in the page: pick a car as the car cards do; resolves once it is the driven one (its files loaded)
async function pick(id) {
  const g = window.__sample.game, cam = g.engine.camera;
  delete cam.lookAt; // (carView's)
  g.shell.settings.set('car', id);
  for (let t = 0; g.player.def.id !== id; t += 50) { if (t > 60000) throw new Error(`${id} was not picked in 60 s`); await new Promise((r) => { setTimeout(r, 50); }); }
}

const a = parseArgs(), page = a.page || 'atlanta-drive', tiers = (a.tiers || 'desktop,mobile').split(','), OUT = a.out || outDir('car-ab');
const variants = ['old', 'new'].filter((v) => (v === 'new' || a.vehicles) && (!a.only || a.only === v));
const ROUNDS = a.time ? +a.rounds || 2 : 1, REPEATS = +a.repeats || 5, cars = a.cars ? String(a.cars).split(',') : [''],
  query = `${cars[0] && `&car=${cars[0]}`}${typeof a.query === 'string' ? `&${a.query.replace(/^&/, '')}` : ''}`;
const median = (v) => { const s = [...v].sort((p, q) => p - q); return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
const FILE = /\/vehicles\/([\w-]+)\/(hero|mid|far|player)\.glb/;
fs.mkdirSync(OUT, { recursive: true });
const vite = await startVite(), browser = await launchChrome(), rows = {};
try {
  const at = await resolvePage(vite, page);
  for (const tier of tiers) for (let round = 1; round <= ROUNDS; round++) for (const name of variants) {
    const [W, H] = a.time ? SIZE[tier] : [1280, 800];
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 }), pg = await ctx.newPage(), errors = watchErrors(pg), files = {};
    const disk = (url) => { // the file a car's URL is served from, in this variant
      const [, type, level] = FILE.exec(url), dir = name === 'old' ? a.vehicles : path.join(repoRoot, 'samples/public/vehicles'), f = path.join(dir, type, `${level}.glb`);
      return fs.existsSync(f) ? f : path.join(dir, type, 'hero.glb');
    };
    pg.on('request', (r) => { if (FILE.test(r.url())) files[FILE.exec(r.url()).slice(1).join('/')] = fs.statSync(disk(r.url())).size; });
    if (name === 'old') await ctx.route(FILE, (r) => r.fulfill({ path: disk(r.request().url()), contentType: 'model/gltf-binary' }));
    try {
      const s = await loadSample(pg, `${vite.base}${at}?${a.time ? `bench=1&size=${W}x${H}` : 'autostart=1'}&quality=${tier}&notraffic${query}`, errors, { timeout: 240000 });
      if (s.status !== 'ready') throw new Error(`${tier} ${name}: ${s.status} ${s.note} ${errors.slice(0, 3).join(' | ')}`);
      await pg.addScriptTag({ content: `${carView}\nwindow.__chase = ${JSON.stringify(CHASE)};` });
      const mine = await pg.evaluate(() => window.__sample.game.player.type || window.__sample.game.player.def?.type || '');
      const sum = (re) => Object.entries(files).filter(([k]) => re.test(k)).reduce((n, [, b]) => n + b, 0);
      if (round === 1) console.log(`${tier} ${name}: ready in ${(s.loadMs / 1000).toFixed(1)} s; car files ${sum(/./)} B in ${Object.keys(files).length} files${mine ? `, ${mine} ${sum(new RegExp(`^${mine}/`))} B (${Object.entries(files).filter(([k]) => k.startsWith(`${mine}/`)).map(([k, b]) => `${k.split('/')[1]} ${b}`).join(', ')})` : ''}`);
      for (const car of cars) {
        const tag = car && `${car} `, had = new Set(Object.keys(files));
        if (car !== cars[0]) {
          await pg.evaluate(pick, car);
          const got = Object.keys(files).filter((k) => !had.has(k));
          if (round === 1) console.log(`${tier} ${name}: picking ${car} fetched ${got.map((k) => `${k} ${files[k]}`).join(', ') || 'nothing'}`);
        }
        if (a.time) {
          const r = await pg.evaluate(timed, { repeats: REPEATS });
          (rows[`${tier} ${tag}${name}`] ||= []).push(r);
          console.log(`${tier} round ${round} ${tag}${name}: ${median(r.ms).toFixed(2)} ms (${r.ms.map((x) => x.toFixed(2)).join(' ')})  ${r.triangles} triangles  ${r.drawCalls} draws`);
          continue;
        }
        const shot = (view) => pg.screenshot({ path: path.join(OUT, `${tier}-${name}-${car && `${car}-`}${view}.png`) });
        if (car === cars[0]) await pg.addStyleTag({ content: 'body *{visibility:hidden} canvas{visibility:visible}' }); // the 3D view only
        await pg.waitForTimeout(3000);
        await pg.evaluate(() => window.__sample.game.world.whenIdle?.()); // the tiles round the car
        await shot('chase');
        for (const [view, v] of Object.entries(VIEWS)) {
          await pg.evaluate(carView, v);
          await pg.waitForTimeout(1200);
          await shot(view);
        }
      }
      if (errors.length) console.log('page errors:', errors.slice(0, 5).join(' | '));
    } finally { await ctx.close(); }
  }
  for (const tier of a.time ? tiers : []) for (const car of cars) {
    const tag = car && `${car} `, m = (n) => median((rows[`${tier} ${tag}${n}`] || []).map((r) => median(r.ms))), o = m('old'), n = m('new');
    console.log(`${tier}${car && ` ${car}`}: old ${o.toFixed(2)} ms, new ${n.toFixed(2)} ms, change ${(n - o >= 0 ? '+' : '') + (n - o).toFixed(2)} ms (medians of ${ROUNDS} rounds)`);
  }
  console.log(a.time ? 'done' : `pictures in ${OUT}`);
} finally { await Promise.race([Promise.all([browser.close(), vite.close()]), new Promise((r) => setTimeout(r, 15000))]); }
process.exit(0);
