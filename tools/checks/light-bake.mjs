// The stored light of a region (docs/LIGHT_VOLUME.md): a grid of points in the air over a box of the map, and at each
// what a path tracer finds there: how much of the sky each side sees, the sky's light after it bounced, and the sun's
// light after it bounced at every half hour of the day. `pack` writes what render/LightVolume.js reads.
//
//   tools/team/gpu-share.sh node tools/checks/light-bake.mjs capture <work> [--page=atlanta-drive] [--query="&pilot"]
//                                [--box=130,60,450,560] [--step=80] [--near=240] [--hours=25]
//   tools/team/cpu-run.sh   node tools/checks/light-bake.mjs trace <work> [--tier=desktop] [--rays=256] [--sample=N]
//                           node tools/checks/light-bake.mjs pack <work> [--tier=desktop] [--to=samples/public/atlanta/light]
//
// capture  the page's triangles as drawn, taken from a grid of stations `step` m apart through the box (each triangle
//          from the station nearest to it, so every place has its near level of detail once), the surfaces' colours
//          around each station, and the sun and the open sky at `hours` steps of the day. One browser, a picture job.
// trace    the grid of a tier (TIERS) through the tracer's bake mode (light-ref-trace.cpp): CPU only, 8 threads, a
//          few hundred MB. --sample=N: N random points of the grid and 8 x the rays, to judge a store before a bake.
// pack     points inside a building or a thing take their light from the air beside them; the store's error against
//          what was traced is printed; the files are written.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { openPage, parseArgs, repoRoot } from './lib.mjs';
import { install, f32, tracer, serve } from './light-lib.mjs';

/** A tier's grid: `cell` m apart, `layers` heights over the ground, layer i at base^i - 1 + LIFT m. */
export const TIERS = { desktop: { cell: 2, layers: 8, base: 2 }, mobile: { cell: 4, layers: 5, base: 3 } };
export const LIFT = 0.25;

const a = parseArgs(), [cmd, work] = a._;
if (!work || !['capture', 'trace', 'pack'].includes(cmd)) { console.log('usage: node tools/checks/light-bake.mjs capture|trace|pack <work-folder> (the options: the head of this file)'); process.exit(1); }
const W = path.resolve(work), str = (k, d) => (typeof a[k] === 'string' ? a[k] : d), num = (k, d) => (a[k] === undefined ? d : +a[k]);
fs.mkdirSync(W, { recursive: true });
const t0 = Date.now(), log = (...s) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)} s]`, ...s);
const infoFile = path.join(W, 'info.json'), tier = str('tier', 'desktop');
const grid = (info) => { // the tier's grid over the box
  const T = { ...TIERS[tier], ...(a.cell ? { cell: +a.cell } : {}), ...(a.layers ? { layers: +a.layers } : {}), ...(a.base ? { base: +a.base } : {}) }, [x0, z0, x1, z1] = info.box;
  return { ...T, nx: Math.round((x1 - x0) / T.cell) + 1, nz: Math.round((z1 - z0) / T.cell) + 1, x0, z0, y0: info.ground[1], lift: LIFT };
};

if (cmd === 'capture') {
  const box = str('box', '130,60,450,560').split(',').map(Number), step = num('step', 80), near = num('near', 240), H = num('hours', 25);
  const nx = Math.max(1, Math.round((box[2] - box[0]) / step)), nz = Math.max(1, Math.round((box[3] - box[1]) / step)), stations = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) stations.push([box[0] + (i + 0.5) * (box[2] - box[0]) / nx, box[1] + (j + 0.5) * (box[3] - box[1]) / nz]);
  const srv = await serve(W);
  const { page, errors, close } = await openPage(str('page', 'atlanta-drive'), `autostart=1&quality=desktop&nostream=1&notraffic${str('query', '&pilot')}`, { size: [1280, 800] });
  try {
    await page.addStyleTag({ content: 'body *{visibility:hidden} canvas{visibility:visible}' });
    await page.evaluate(install, srv.port);
    let G = null;
    for (let i = 0; i < stations.length; i++) {
      const [x, z] = stations[i];
      await page.evaluate((v) => window.__LR.place(v), { cam: [x, 1.7, z], look: [x, 1.7, z - 10], fov: 62 });
      await page.waitForTimeout(i ? 1500 : 3500);
      const held = await page.evaluate(() => window.__LR.hold());
      if (!i) log('held', JSON.stringify(held).slice(0, 500));
      G = await page.evaluate((o) => window.__LR.gather(o), { near, station: [i, stations], last: i === stations.length - 1 });
      log(`station ${i + 1} of ${stations.length} at ${x.toFixed(0)}, ${z.toFixed(0)}: ${G.tris} triangles so far, ${G.ms} ms`);
    }
    if (G.notes.length) log('notes', JSON.stringify(G.notes).slice(0, 1500));
    const B = await page.evaluate(([n, b]) => window.__LR.bakeInfo(n, b), [H, box]);
    // the surfaces' colours: every third sample of the stations' looks
    const parts = stations.map((_, i) => f32(path.join(W, `albedo-wide-${i}.bin`))), n = parts.reduce((s, p) => s + Math.ceil(p.length / 27), 0), alb = new Float32Array(n * 9), mean = [0, 0, 0, 0], ground = [0, 0, 0, 0];
    let at = 0;
    for (const p of parts) for (let i = 0; i < p.length; i += 27) {
      alb.set(p.subarray(i, i + 9), at); at += 9;
      for (let k = 0; k < 3; k++) { mean[k] += p[i + 6 + k]; if (p[i + 4] > 0.9) ground[k] += p[i + 6 + k]; }
      mean[3]++; if (p[i + 4] > 0.9) ground[3]++;
    }
    fs.writeFileSync(path.join(W, 'albedo.bin'), Buffer.from(alb.buffer));
    for (let i = 0; i < stations.length; i++) fs.rmSync(path.join(W, `albedo-wide-${i}.bin`));
    const mats = new Float32Array(G.mats.length * 4); G.mats.forEach((m, i) => { mats[i * 4] = m.leaf ? 0.5 : 1; mats[i * 4 + 1] = -1; });
    fs.writeFileSync(path.join(W, 'mats.bin'), Buffer.from(mats.buffer));
    fs.writeFileSync(infoFile, JSON.stringify({ page: str('page', 'atlanta-drive'), box, stations, near, tris: G.tris, mats: G.mats, ...B, defaultAlbedo: mean.slice(0, 3).map((s) => s / mean[3]), groundAlbedo: ground.slice(0, 3).map((s) => s / Math.max(1, ground[3])) }));
    log(`${G.tris} triangles, ${n} colour samples, ground ${B.ground.map((y) => y.toFixed(2))}, offset ${B.off}`);
    if (errors.length) log('page errors:', errors.slice(0, 8).join(' | '));
  } finally { await close(); srv.close(); }
}

if (cmd === 'trace') {
  const info = JSON.parse(fs.readFileSync(infoFile, 'utf8')), g = grid(info), sample = num('sample', 0), rays = num('rays', 256) * (sample ? 8 : 1);
  const all = g.nx * g.nz * g.layers, count = sample || all, P = new Float32Array(count * 3), ids = sample ? new Uint32Array(count) : null;
  let seed = 12345; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let q = 0; q < count; q++) { // the grid's order: layer, then z, then x
    const id = sample ? Math.floor(rnd() * all) : q, i = id % g.nx, j = Math.floor(id / g.nx) % g.nz, l = Math.floor(id / (g.nx * g.nz));
    if (ids) ids[q] = id;
    P.set([g.x0 + i * g.cell - info.off[0], g.y0 + g.base ** l - 1 + g.lift, g.z0 + j * g.cell - info.off[1]], q * 3);
  }
  fs.writeFileSync(path.join(W, 'probes.bin'), Buffer.from(P.buffer));
  fs.writeFileSync(path.join(W, 'job.json'), JSON.stringify({ mode: 'bake', probeRays: rays, suns: info.hours.map((h) => h.sunAt), sunRadiusDeg: 0.27, bounces: 5, threads: 8, seed: 1, leafThrough: 0.7, groundY: info.ground[0] - 1.5, groundAlbedo: info.groundAlbedo, cells: [0.5, 2, 8], defaultAlbedo: info.defaultAlbedo }));
  log(`${tier}: ${count} points${sample ? ' (a sample)' : ` (${g.nx} x ${g.nz} x ${g.layers})`}, ${rays} rays each, ${info.hours.length} hours`);
  const r = spawnSync(tracer(W), [W], { stdio: 'inherit' });
  if (r.status !== 0) { console.error('the tracer failed'); process.exit(1); }
  const name = sample ? `sample-${tier}` : `bake-${tier}`;
  fs.renameSync(path.join(W, 'bake.bin'), path.join(W, `${name}.bin`));
  fs.writeFileSync(path.join(W, `${name}.json`), JSON.stringify({ ...g, rays, seconds: (Date.now() - t0) / 1000, ids: ids ? [...ids] : undefined }));
  log('wrote', path.join(W, `${name}.bin`));
}

void zlib; void repoRoot; // (pack: below)
process.exit(0);
