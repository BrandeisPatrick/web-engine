// A reference picture with traced light, beside the game's own frame (lab/baked-light, docs/PILOT.md "Light"): how much
// of what a view lacks is LIGHT, and how much is models and textures. For each view of a city page it takes
//   A   the game's frame as it ships (settled, auto exposure adapted, then held: TAA converged over 40 still frames);
//   B   the same frame with only the diffuse light replaced: albedo / pi x traced irradiance (sun with traced
//       visibility, the sky with true occlusion, five bounces), same albedo, specular, exposure, tone mapping and
//       post. The screen-space AO pass is off in B (the traced light carries its own occlusion);
//   B2  B with the eye adaptation left free.
// How: (1) the lit materials get a chained onBeforeCompile (nothing in src/ changes; a uniform switches the mode) that
// writes, into a 6-target float buffer, the view position, the shading and the face normal, the albedo the shader used
// (material.diffuseColor) and the direct and indirect diffuse light it computed; (2) the scene's triangles as the
// vertex shaders really place them, by transform feedback of gl_Position at every draw (instancing, quantised and
// shader-made geometry included; BatchedMesh by its own matrices), within --near m and the large far ones;
// (3) tools/checks/light-ref-trace.cpp (built on demand with clang++) traces the irradiance at the pixels' own world
// positions; (4) the same materials read it back by gl_FragCoord in the game's own G-buffer pass, so everything after
// the light is the page's own pipeline. Also printed: the units check (an open flat plane high above the city, the
// game's sun + sky against the traced ones) and the table of the game's indirect light over the traced one by kind of
// surface. Materials the patch cannot reach keep the game's light in B and are listed.
//   node tools/checks/light-ref.mjs <out-folder> [--page=atlanta-drive] [--query="&pilot&t=noon"] [--views=shops,walk]
//     [--tag=noon] [--spp=64] [--near=260] [--leaf=0.5] [--through=0.7] [--size=1280x800] [--nofilter]
// Run it in the picture lane with a longer limit: GPU_LIMIT=1500 tools/team/gpu-share.sh node tools/checks/light-ref.mjs ...
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { openPage, parseArgs, repoRoot } from './lib.mjs';
import { install, lum, bounce, f32, pct, buildSky, tracer, serve, readVolume, volumeLight } from './light-lib.mjs';

const a = parseArgs(), out = a._[0];
if (!out) { console.log('usage: node tools/checks/light-ref.mjs <out-folder> [--page=atlanta-drive] [--query="&pilot&t=noon"] [--views=shops,walk] [--tag=noon] [--spp=64] [--near=260] [--leaf=0.5] [--size=1280x800] [--nofilter]'); process.exit(1); }
const O = path.resolve(out), tag = typeof a.tag === 'string' ? a.tag : 'golden', size = (typeof a.size === 'string' ? a.size : '1280x800').split('x').map(Number);
const str = (k, d) => (typeof a[k] === 'string' ? a[k] : d), quality = str('quality', 'desktop');
// the views: the pilot's fixed ones by default (docs/PILOT.md), by name
const VIEWS = Object.fromEntries(str('shots', 'tools/checks/data/atlanta-pilot-cars.json,tools/checks/data/atlanta-pilot-shots.json').split(',').flatMap((f) => JSON.parse(fs.readFileSync(path.resolve(repoRoot, f), 'utf8'))).map((v) => [v.name, v]));
const views = str('views', 'shops,cross,walk,tower-foot').split(','), traced = quality !== 'desktop' ? [] : str('trace', views.join(',')).split(','), spp = +a.spp || 64, near = +a.near || 260, leaf = +a.leaf || 0.5, through = a.through === undefined ? 0.7 : +a.through, SW = 256, SH = 128;
const vols = typeof a.volume === 'string' ? str('tier', 'desktop').split(',').map((t) => readVolume(path.resolve(a.volume), t)) : []; // --volume: a stored region's light beside the traced one, per --tier
fs.mkdirSync(O, { recursive: true });
const bin = tracer(O), srv = await serve(O), port = srv.port;
let job = O; // the folder the page's files land in

const t0 = Date.now(), log = (...s) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)} s]`, ...s);
// Bounce and shadow rays also hit trees outside the camera view.
const { page, errors, close } = await openPage(typeof a.page === 'string' ? a.page : 'atlanta-drive', `autostart=1&quality=${quality}&nostream=1&notraffic&notreecull${str('query', '&pilot')}`, { size });
const report = { tag, views: {} };
try {
  await page.addStyleTag({ content: 'body *{visibility:hidden} canvas{visibility:visible}' });
  await page.evaluate(install, port);
  const stored = await page.evaluate(() => window.__LR.storedReady()); // the page's own stored light, arrived
  if (a.time) { if (!stored) throw new Error('--time: the page has no stored light'); const bench = quality === 'desktop' ? [2268, 1473] : [1280, 720]; await page.evaluate(([w, h]) => window.__sample.resize(w, h), bench); report.size = bench; } // the bench's sizes (bench/budgets.json)
  if (stored) log('the page has stored light:', JSON.stringify(stored));
  let light = null;
  for (const name of views) {
    const v = VIEWS[name]; if (!v) { log('no view', name); continue; }
    job = srv.job = path.join(O, `${tag}-${name}`); fs.mkdirSync(job, { recursive: true });
    await page.evaluate((v) => window.__LR.place(v), v);
    await page.waitForTimeout(3500);
    if (a.time) { // --time: what the stored light costs in this view
      const t = await page.evaluate((r) => window.__LR.time(r), +a.time > 1 ? +a.time : 3), m = (v) => [...v].sort((x, y) => x - y)[v.length >> 1];
      report.views[name] = { ms: t, off: m(t.off), on: m(t.on), cost: +(m(t.on) - m(t.off)).toFixed(3) };
      log(name, 'ms a frame, the stored light off', t.off.join(' '), '| on', t.on.join(' '), '| cost', report.views[name].cost);
      continue;
    }
    await page.screenshot({ path: path.join(job, 'live.png') });
    const held = await page.evaluate(() => window.__LR.hold());
    log(name, 'held', JSON.stringify(held).slice(0, 600));
    if (a.today) { // the same view with the stored light switched off (the eye adapts again), then on again
      if (!await page.evaluate(() => window.__LR.stored(false))) throw new Error('--today: the page has no stored light (world.lightVolume)');
      await page.waitForTimeout(2500); await page.evaluate(() => window.__LR.hold()); await page.evaluate(() => window.__LR.shotA()); await page.screenshot({ path: path.join(job, 'today.png') });
      await page.evaluate(() => window.__LR.stored(true)); await page.waitForTimeout(2500); await page.evaluate(() => window.__LR.hold());
    }
    const sheet = (panels, title) => fs.writeFileSync(path.join(job, 'sheet-today.json'), JSON.stringify({ out: `../${tag}-${quality}-${name}.png`, title, size: 900, cols: panels.length, aspect: true, panels }));
    const P3 = [{ label: 'today', src: 'today.png' }, { label: 'in the game, with the stored light', src: 'A.png' }];
    if (!traced.includes(name)) { // pictures only
      await page.evaluate(() => window.__LR.shotA()); await page.screenshot({ path: path.join(job, 'A.png') });
      if (a.today) sheet(P3, `${name}, ${tag}, ${quality} tier`);
      await page.evaluate(() => window.__LR.release());
      continue;
    }
    if (held.size[0] !== size[0] || held.size[1] !== size[1]) throw new Error(`the scene target is ${held.size}, not the page size: render scale or pixel ratio is not 1`);
    if (!light) { // once a page (an hour): the sun, the sky, the units check
      light = await page.evaluate(([w, h]) => window.__LR.light(w, h), [SW, SH]);
      const raw = f32(path.join(job, 'skyraw.bin')), S = buildSky(raw, SW, SH, light);
      Object.assign(light, { sky: S.sky, sunTotal: S.sunE, discE: S.discE, openSky: S.openSky, brightest: S.brightest });
      // the tracer on the same empty scene: one plane pixel under the open sky
      const cj = path.join(O, `${tag}-open`); fs.mkdirSync(cj, { recursive: true });
      fs.writeFileSync(path.join(cj, 'sky.bin'), Buffer.from(S.sky.buffer)); fs.writeFileSync(path.join(cj, 'tris.bin'), ''); fs.writeFileSync(path.join(cj, 'trimat.bin'), ''); fs.writeFileSync(path.join(cj, 'mats.bin'), ''); fs.writeFileSync(path.join(cj, 'albedo.bin'), '');
      fs.writeFileSync(path.join(cj, 'pixels.bin'), Buffer.from(new Float32Array([0, 1000, 0, 0, 1, 0, 0, 1, 0]).buffer));
      fs.writeFileSync(path.join(cj, 'job.json'), JSON.stringify({ width: 1, height: 1, sunDir: light.sunDir, sunE: S.sunE, sunRadiusDeg: 0.27, spp: 65536, sunSamples: 64, bounces: 3, threads: 2, seed: 1, groundY: -1e5, groundAlbedo: [0, 0, 0], skyW: SW, skyH: SH, cells: [0.5, 2, 8], defaultAlbedo: [0, 0, 0] }));
      spawnSync(bin, [cj], { stdio: 'ignore' });
      const o = f32(path.join(cj, 'out.bin')), sl = Math.max(0, light.sunDir[1]);
      const game = { sun: light.open.direct, sky: light.open.indirect }, traced = { sun: S.sunE.map((e) => e * sl * o[3]), sky: [o[0], o[1], o[2]] };
      // the disc's energy sits in the game's "sky" (its environment map) and in the traced "sun": compare the sums
      const gs = [0, 1, 2].map((k) => game.sun[k] + game.sky[k]), ts = [0, 1, 2].map((k) => traced.sun[k] + traced.sky[k]);
      light.check = { game, traced, gameTotal: gs, tracedTotal: ts, ratio: gs.map((g, k) => +(ts[k] / g).toFixed(4)), ratioLum: +(lum(...ts) / lum(...gs)).toFixed(4), skyRatioLum: +((lum(...traced.sky) + lum(...S.discE) * sl) / lum(...game.sky)).toFixed(4), sunRatioLum: +(lum(...light.sunE) * sl / lum(...game.sun)).toFixed(4), brightestVsSun: +(Math.acos(Math.min(1, S.brightest[0] * light.sunDir[0] + S.brightest[1] * light.sunDir[1] + S.brightest[2] * light.sunDir[2])) * 180 / Math.PI).toFixed(2) };
      log('light', JSON.stringify({ hours: light.hours, sunEl: light.sunEl, sunDir: light.sunDir, sunE: light.sunE, discE: S.discE, env: light.envIntensity, hemiSky: light.hemiSky, hemiGround: light.hemiGround, open: light.open }));
      log('UNITS CHECK (open flat plane; traced / game)', JSON.stringify(light.check));
      report.light = { ...light, sky: undefined };
    }
    const G = await page.evaluate((o) => window.__LR.gather(o), { near });
    log(name, `gathered: ${G.tris} triangles kept of ${G.seen} (${G.firstPass} in the view's own pass), ${G.draws} draws, ${G.mats.length} materials, ${G.ms} ms`);
    if (G.notes.length) log(name, 'notes', JSON.stringify(G.notes).slice(0, 1500));
    // ---- the tracer's files
    const W = G.cam.w, H = G.cam.h, N = W * H, M = G.cam.world, P = [0, 1, 2, 3, 4, 5].map((i) => f32(path.join(job, `probe${i}.bin`)));
    const pix = new Float32Array(N * 9), alb = [], eye = G.cam.pos;
    let nValid = 0, sa = [0, 0, 0, 0], ga = [0, 0, 0, 0], minY = Infinity;
    for (let i = 0; i < N; i++) {
      const q = i * 4, o = i * 9;
      if (P[0][q + 3] < 0.5) continue;
      const x = -P[0][q], y = -P[0][q + 1], z = -P[0][q + 2];
      const wx = M[0] * x + M[4] * y + M[8] * z + M[12], wy = M[1] * x + M[5] * y + M[9] * z + M[13], wz = M[2] * x + M[6] * y + M[10] * z + M[14];
      const rot = (b, k) => { const nx = b[q], ny = b[q + 1], nz = b[q + 2], l = Math.hypot(nx, ny, nz) || 1; return (M[k] * nx + M[4 + k] * ny + M[8 + k] * nz) / l; };
      let gx = rot(P[2], 0), gy = rot(P[2], 1), gz = rot(P[2], 2);
      if (gx * (eye[0] - wx) + gy * (eye[1] - wy) + gz * (eye[2] - wz) < 0) { gx = -gx; gy = -gy; gz = -gz; }
      if (!Number.isFinite(wx + wy + wz + gx + gy + gz) || Math.hypot(P[1][q], P[1][q + 1], P[1][q + 2]) < 0.5) continue;
      pix.set([wx, wy, wz, rot(P[1], 0), rot(P[1], 1), rot(P[1], 2), gx, gy, gz], o);
      nValid++; if (wy < minY) minY = wy;
      const r = P[3][q], g = P[3][q + 1], b = P[3][q + 2];
      if ((i % 3) === 0) alb.push(wx, wy, wz, gx, gy, gz, bounce(r, P[3][q + 3]), bounce(g, P[4][q + 3]), bounce(b, P[5][q + 3]));
      sa[0] += r; sa[1] += g; sa[2] += b; sa[3]++;
      if (gy > 0.9) { ga[0] += r; ga[1] += g; ga[2] += b; ga[3]++; }
    }
    const wide = f32(path.join(job, 'albedo-wide.bin')), all = new Float32Array(alb.length + wide.length); all.set(alb); all.set(wide, alb.length);
    const mats = new Float32Array(G.mats.length * 4); G.mats.forEach((m, i) => { mats[i * 4] = m.leaf ? leaf : 1; mats[i * 4 + 1] = -1; });
    const groundY = Math.min(minY, eye[1] - 3) - 1.5;
    const jobSpec = { width: W, height: H, sunDir: light.sunDir, sunE: light.sunTotal, sunRadiusDeg: 0.27, spp, sunSamples: 16, bounces: 5, threads: 8, seed: 1, leafThrough: through, pixelEps: 0.02, groundY, groundAlbedo: ga[3] ? ga.slice(0, 3).map((s) => s / ga[3]) : [0.2, 0.2, 0.2], skyW: SW, skyH: SH, cells: [0.5, 2, 8], defaultAlbedo: sa.slice(0, 3).map((s) => s / Math.max(1, sa[3])) };
    fs.writeFileSync(path.join(job, 'pixels.bin'), Buffer.from(pix.buffer)); fs.writeFileSync(path.join(job, 'albedo.bin'), Buffer.from(all.buffer)); fs.writeFileSync(path.join(job, 'mats.bin'), Buffer.from(mats.buffer));
    fs.writeFileSync(path.join(job, 'sky.bin'), Buffer.from(light.sky.buffer)); fs.writeFileSync(path.join(job, 'job.json'), JSON.stringify(jobSpec));
    fs.writeFileSync(path.join(job, 'gather.json'), JSON.stringify({ ...G, held }));
    log(name, `tracing ${nValid} pixels, ${spp} samples`);
    const tr = spawnSync(bin, [job], { encoding: 'utf8' }); // not through cpu-run.sh: a timing waits for this whole second-lane job, and the tracer waiting for the timing would hold both
    log(name, 'tracer:', (tr.stdout || '').trim().split('\n').slice(-4).join(' | '), (tr.stderr || '').slice(0, 300));
    const T = f32(path.join(job, 'out.bin'));
    // ---- the texture for the page: left half E indirect + sun visibility, right half view depth + valid
    let Ei = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { Ei[i * 3] = T[i * 12]; Ei[i * 3 + 1] = T[i * 12 + 1]; Ei[i * 3 + 2] = T[i * 12 + 2]; }
    if (!a.nofilter) { // a 5 x 5 joint filter of the traced indirect light over pixels of one surface (same normal, same depth): noise only
      const F = new Float32Array(N * 3);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x; if (pix[i * 9 + 3] === 0 && pix[i * 9 + 4] === 0 && pix[i * 9 + 5] === 0) continue;
        const z = P[0][i * 4 + 2], nx = pix[i * 9 + 3], ny = pix[i * 9 + 4], nz = pix[i * 9 + 5]; let s0 = 0, s1 = 0, s2 = 0, sw = 0;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
          const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
          const j = yy * W + xx, d = pix[j * 9 + 3] * nx + pix[j * 9 + 4] * ny + pix[j * 9 + 5] * nz;
          if (d < 0.97 || Math.abs(P[0][j * 4 + 2] - z) > 0.01 * z + 0.01 || T[j * 12 + 8] !== T[i * 12 + 8]) continue;
          s0 += Ei[j * 3]; s1 += Ei[j * 3 + 1]; s2 += Ei[j * 3 + 2]; sw++;
        }
        F[i * 3] = s0 / sw; F[i * 3 + 1] = s1 / sw; F[i * 3 + 2] = s2 / sw;
      }
      Ei = F;
    }
    const refTex = (file, E) => { // for the page: left half E indirect + sun visibility, right half view depth + valid
      const tex = new Float32Array(2 * W * H * 4);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x, o = (y * 2 * W + x) * 4, o2 = (y * 2 * W + W + x) * 4, ok = pix[i * 9 + 3] !== 0 || pix[i * 9 + 4] !== 0 || pix[i * 9 + 5] !== 0;
        tex[o] = E[i * 3]; tex[o + 1] = E[i * 3 + 1]; tex[o + 2] = E[i * 3 + 2]; tex[o + 3] = T[i * 12 + 3];
        tex[o2] = P[0][i * 4 + 2]; tex[o2 + 1] = ok ? 1 : 0;
      }
      fs.writeFileSync(path.join(job, file), Buffer.from(tex.buffer));
    };
    refTex('ref.bin', Ei);
    // the game's own indirect diffuse light as irradiance, and the stored volume's at the same points
    const gameE = (i) => [0, 1, 2].map((k) => P[5][i * 4 + k] * Math.PI / Math.max(0.02, P[3][i * 4 + k]));
    const skyE = light.open.indirect, off = G.cam.off;
    const Evs = vols.map((vol) => {
      const Ev = new Float32Array(N * 3);
      for (let i = 0; i < N; i++) { const o = i * 9; if (pix[o + 3] === 0 && pix[o + 4] === 0 && pix[o + 5] === 0) continue;
        const n = [pix[o + 3], pix[o + 4], pix[o + 5]], S = volumeLight(vol, [pix[o] + off[0], pix[o + 1], pix[o + 2] + off[1]], n, light.hours, { far: T[i * 12 + 10] > 0.5 ? 2 : 0 }), g = gameE(i);
        for (let k = 0; k < 3; k++) { const e = skyE[k] * (S.seen + (1 - S.seen) * S.sky * vol.tint[k]) + Math.PI * light.sunE[k] * (1 - S.seen) * S.sun * vol.tint[k]; Ev[i * 3 + k] = g[k] + (e - g[k]) * S.k; } }
      return Ev;
    });
    // ---- the pictures
    const LA = await page.evaluate(() => window.__LR.shotA()); await page.screenshot({ path: path.join(job, 'A.png') });
    await page.evaluate(([n, d, e]) => window.__LR.shotB(n, d, e), ['ref.bin', light.sunDir, light.sunTotal]); await page.screenshot({ path: path.join(job, 'B.png') });
    for (const [i, vol] of vols.entries()) { refTex('vol.bin', Evs[i]); await page.evaluate(([n, d, e]) => window.__LR.shotB(n, d, e), ['vol.bin', light.sunDir, light.sunTotal]); await page.screenshot({ path: path.join(job, `V-${vol.tier}.png`) }); }
    if (vols.length) await page.evaluate(([n, d, e]) => window.__LR.shotB(n, d, e), ['ref.bin', light.sunDir, light.sunTotal]);
    await page.evaluate(() => window.__LR.shotB2()); await page.screenshot({ path: path.join(job, 'B2.png') });
    const X3 = await page.evaluate(() => window.__LR.shotB3()); await page.screenshot({ path: path.join(job, 'B3.png') });
    log(name, 'exposure', JSON.stringify(X3));
    await page.evaluate(() => window.__LR.release());
    const C = await page.evaluate(([x, y]) => window.__LR.crop(x, y, 0.3), ['A.png', 'B3.png']), C2 = await page.evaluate(([x, y]) => window.__LR.crop(x, y, 0.3), ['A.png', 'B.png']);
    // ---- the numbers: an indirect diffuse light (the game's, the stored volume's) over the traced one, by kind of surface
    const sunL = lum(...light.sunTotal), sd = light.sunDir;
    let noAlb = 0, visG = 0, visT = 0, visN = 0;
    const tableOf = (E) => { // E(i): that light on pixel i, as irradiance
      const kinds = { 'walls in shade': [], 'ground in shade': [], 'ground under trees': [], 'undersides': [], 'foot of walls and things (lowest 0.6 m)': [], 'trees (leaves and bark)': [], 'ground in the sun, open (control)': [], 'walls in the sun (control)': [] };
      const sums = {}; for (const k in kinds) sums[k] = { g: [0, 0, 0], t: [0, 0, 0], gd: 0, td: 0, sky: 0 };
      noAlb = visG = visT = visN = 0;
      for (let i = 0; i < N; i++) {
        const q = i * 4, o = i * 9; if (pix[o + 3] === 0 && pix[o + 4] === 0 && pix[o + 5] === 0) continue;
        const al = [P[3][q], P[3][q + 1], P[3][q + 2]]; if (Math.min(...al) < 0.02) { noAlb++; continue; }
        const g = E(i), gd = [0, 1, 2].map((k) => P[4][q + k] * Math.PI / al[k]), t = [T[i * 12], T[i * 12 + 1], T[i * 12 + 2]];
        const nl = Math.max(0, pix[o + 3] * sd[0] + pix[o + 4] * sd[1] + pix[o + 5] * sd[2]), td = sunL * nl * T[i * 12 + 3], gdl = lum(...gd), ny = pix[o + 7], shade = td < 0.05 * sunL && gdl < 0.05 * sunL, leafUp = T[i * 12 + 8] > 0.5, down = T[i * 12 + 9];
        const add = (k) => { const S = sums[k]; for (let c = 0; c < 3; c++) { S.g[c] += g[c]; S.t[c] += t[c]; } S.gd += gdl; S.td += td; S.sky += T[i * 12 + 7]; const tl = lum(...t); if (tl > 1e-4) kinds[k].push(lum(...g) / tl); };
        if (T[i * 12 + 10] > 0.5) { add('trees (leaves and bark)'); continue; }
        if (ny > 0.9 && leafUp) add('ground under trees');
        else if (ny > 0.9 && shade) add('ground in shade');
        else if (ny > 0.9 && T[i * 12 + 3] > 0.9 && gdl > 0.5 * sunL * nl && nl > 0.05) add('ground in the sun, open (control)');
        if (ny < -0.5) add('undersides');
        if (Math.abs(ny) < 0.3) { if (down < 0.6) add('foot of walls and things (lowest 0.6 m)'); else if (shade) add('walls in shade'); else if (T[i * 12 + 3] > 0.9 && nl > 0.2) add('walls in the sun (control)'); }
        if (nl > 0.1) { visG += Math.min(1.5, gdl / (sunL * nl)); visT += T[i * 12 + 3]; visN++; }
      }
      const table = {};
      for (const k in kinds) {
        const r = kinds[k].sort((x, y) => x - y), S = sums[k], n = r.length; if (!n) { table[k] = { pixels: 0 }; continue; }
        const m = lum(...S.g) / lum(...S.t), ch = [0, 1, 2].map((c) => S.g[c] / S.t[c] / m);
        table[k] = { pixels: n, share: +(n / nValid).toFixed(3), ratio: +m.toFixed(2), median: +pct(r, 0.5).toFixed(2), p10: +pct(r, 0.1).toFixed(2), p90: +pct(r, 0.9).toFixed(2), colour: ch.map((c) => +c.toFixed(2)), skySeen: +(S.sky / n).toFixed(2), tracedIndirect: +(lum(...S.t) / n).toFixed(3), gameIndirect: +(lum(...S.g) / n).toFixed(3), sunGame: +(S.gd / n).toFixed(3), sunTraced: +(S.td / n).toFixed(3) };
      }
      return table;
    };
    const volume = Object.fromEntries(vols.map((vol, k) => [vol.tier, tableOf((i) => [Evs[k][i * 3], Evs[k][i * 3 + 1], Evs[k][i * 3 + 2]])])), table = tableOf(gameE);
    const CV = vols.length ? await page.evaluate(([x, y]) => window.__LR.crop(x, y, 0.3), ['B.png', `V-${vols[0].tier}.png`]) : undefined;
    report.views[name] = { table, volume, exposure: X3, crop: C, cropSameExposure: C2, cropVolume: CV, tris: G.tris, valid: nValid, noAlbedo: noAlb, sunSeen: { game: +(visG / visN).toFixed(3), traced: +(visT / visN).toFixed(3) }, bypass: held.bypass, unlit: held.unlit, blended: held.blended, notes: G.notes, tracer: (tr.stdout || '').trim().split('\n').slice(-6) };
    log(name, 'sun seen (mean, surfaces facing it): game', (visG / visN).toFixed(3), 'traced', (visT / visN).toFixed(3), '| pixels without albedo', noAlb);
    for (const k in table) log(name, k.padEnd(42), JSON.stringify(table[k]));
    for (const t in volume) for (const k in volume[t]) log(name, `stored (${t}) /`, k.padEnd(42), JSON.stringify(volume[t][k]));
    log(name, 'largest change, A against B3', JSON.stringify(C), 'A against B', JSON.stringify(C2));
    { // a picture of the reference's parts: sky seen | sun seen over the game's indirect light | the traced one (one scale, square root)
      const hw = W >> 1, hh = H >> 1, D = new Float32Array(W * H * 4); let mx = 0;
      for (let i = 0; i < N; i += 97) { const q = i * 4; mx = Math.max(mx, lum(P[5][q] * Math.PI / Math.max(0.02, P[3][q]), P[5][q + 1] * Math.PI / Math.max(0.02, P[3][q + 1]), P[5][q + 2] * Math.PI / Math.max(0.02, P[3][q + 2]))); }
      for (let y = 0; y < hh; y++) for (let x = 0; x < hw; x++) {
        const i = (H - 1 - y * 2) * W + x * 2, q = i * 4, put4 = (px, py, v) => { const o = (py * W + px) * 4; D[o] = D[o + 1] = D[o + 2] = v; D[o + 3] = 1; };
        put4(x, y, T[i * 12 + 7]); put4(x + hw, y, T[i * 12 + 3]);
        put4(x, y + hh, Math.sqrt(lum(P[5][q] * Math.PI / Math.max(0.02, P[3][q]), P[5][q + 1] * Math.PI / Math.max(0.02, P[3][q + 1]), P[5][q + 2] * Math.PI / Math.max(0.02, P[3][q + 2])) / mx));
        put4(x + hw, y + hh, Math.sqrt(lum(Ei[i * 3], Ei[i * 3 + 1], Ei[i * 3 + 2]) / mx));
      }
      fs.writeFileSync(path.join(job, 'parts.bin'), Buffer.from(D.buffer));
      await page.evaluate(([w, h]) => window.__LR.png('parts.bin', w, h, 'parts.png'), [W, H]); fs.rmSync(path.join(job, 'parts.bin'), { force: true });
    }
    const stops = X3.stops.toFixed(1), limits = `Reference limits: a leaf card stops a ray with chance ${leaf} and passes ${through} of what it reflects to its far side (a stand-in, not measured: trees and the ground under them are the least sure); glass and metal send light on as if matt; mirror light (road sheen, windows) and blended overlays (road cracks and patches, stains, glass) keep the game's own, unshaded, so cracks read pale in B; tree shade is grainy (16 sun samples).`;
    if (vols.length) { // A | B | the store per tier, and close where B and the first store differ most
      const cols = [['A  the game', 'A.png'], ['B  traced diffuse light', 'B.png'], ...vols.map((v) => [`V  the stored light, ${v.tier}: ${v.cell} m, ${v.layers} heights`, `V-${v.tier}.png`])];
      fs.writeFileSync(path.join(job, 'sheet-volume.json'), JSON.stringify({ out: `../${tag}-${name}-volume.png`, title: `${name}, ${tag}. The stored light (${vols[0].name}) against the traced light, same exposure. V is drawn from the store on the CPU as the shader reads it; the sun's own light is the traced one in B and V.`, size: 760, cols: cols.length, aspect: true,
        panels: [...cols.map(([label, src]) => ({ label, src })), ...cols.map(([label, src]) => ({ label: `${label.slice(0, 1)}  close, where B and V differ most`, src, crop: CV.crop }))] }));
    }
    fs.writeFileSync(path.join(job, 'sheet.json'), JSON.stringify({ out: `../${tag}-${name}.png`, title: `${name}, ${tag}. A: the game's frame. B: the same frame, only the diffuse light traced (sun, sky, five bounces, true occlusion), same exposure. ${limits}`, size: 900, cols: 2, aspect: true, panels: [
      { label: 'A  the game as it ships', src: 'A.png' }, { label: 'B  traced diffuse light, exposure held at A\'s', src: 'B.png' },
      { label: 'B2  as B, the game\'s own eye adaptation left free', src: 'B2.png' }, { label: `B3  as B, one exposure factor (${stops} stops) so the frame meters as A did`, src: 'B3.png' },
      { label: 'A  close, where A and B3 differ most', src: 'A.png', crop: C.crop }, { label: 'B3  close', src: 'B3.png', crop: C.crop }] }));
    if (a.today) sheet([...P3, { label: 'traced diffuse light (the reference), exposure as in the game', src: 'B.png' }], `${name}, ${tag}, ${quality} tier`);
    for (const f of ['probe0.bin', 'probe1.bin', 'probe2.bin', 'probe3.bin', 'probe4.bin', 'probe5.bin', 'tris.bin', 'trimat.bin', 'albedo.bin', 'albedo-wide.bin', 'pixels.bin', 'skyraw.bin', 'out.bin', 'ref.bin', 'vol.bin']) if (!a.keep) fs.rmSync(path.join(job, f), { force: true });
  }
  if (errors.length) log('page errors:', errors.slice(0, 8).join(' | '));
} finally { await close(); srv.close(); }
fs.writeFileSync(path.join(O, `${tag}${a.time ? `-time-${quality}` : ''}-report.json`), JSON.stringify(report, null, 1));
log('wrote', path.join(O, `${tag}-report.json`), '- sheets: node tools/checks/pictures.mjs sheet <out>/<tag>-<view>/sheet.json');
process.exit(0);
