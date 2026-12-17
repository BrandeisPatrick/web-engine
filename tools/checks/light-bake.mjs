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
//          few hundred MB; --cell, --layers, --base, --rise change the tier's grid. --sample=N: N random points of the grid and 8 x the rays, to judge a store before a bake.
// pack     points inside a building or a thing take their light from the air beside them; the store's error against
//          what was traced is printed; the files are written. --up=m: how far above itself a face looking up reads
//          (0.25; a region with decks: about one step of its heights, so a deck's top reads above the slab).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { openPage, parseArgs } from './lib.mjs';
import { install, f32, lum, pct, tracer, serve, volumeLight } from './light-lib.mjs';

/** A tier's grid: `cell` m apart, `layers` heights, layer i at LIFT + rise x (base^i - 1) m over the box's lowest ground. */
export const TIERS = { desktop: { cell: 2, layers: 8, base: 2, rise: 1 }, mobile: { cell: 4, layers: 5, base: 3, rise: 1 } };
export const LIFT = 0.25;

const a = parseArgs(), [cmd, work] = a._;
if (!work || !['capture', 'trace', 'pack'].includes(cmd)) { console.log('usage: node tools/checks/light-bake.mjs capture|trace|pack <work-folder> (the options: the head of this file)'); process.exit(1); }
const W = path.resolve(work), str = (k, d) => (typeof a[k] === 'string' ? a[k] : d), num = (k, d) => (a[k] === undefined ? d : +a[k]);
fs.mkdirSync(W, { recursive: true });
const t0 = Date.now(), log = (...s) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)} s]`, ...s);
const infoFile = path.join(W, 'info.json'), tier = str('tier', 'desktop');
const grid = (info) => { // the tier's grid over the box
  const T = { ...TIERS[tier], ...(a.cell ? { cell: +a.cell } : {}), ...(a.layers ? { layers: +a.layers } : {}), ...(a.base ? { base: +a.base } : {}), ...(a.rise ? { rise: +a.rise } : {}) }, [x0, z0, x1, z1] = info.box;
  return { ...T, nx: Math.round((x1 - x0) / T.cell) + 1, nz: Math.round((z1 - z0) / T.cell) + 1, x0, z0, y0: info.ground[0], lift: LIFT };
};

if (cmd === 'capture') {
  const box = str('box', '130,60,450,560').split(',').map(Number), step = num('step', 80), near = num('near', 240), H = num('hours', 25);
  const nx = Math.max(1, Math.round((box[2] - box[0]) / step)), nz = Math.max(1, Math.round((box[3] - box[1]) / step)), stations = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) stations.push([box[0] + (i + 0.5) * (box[2] - box[0]) / nx, box[1] + (j + 0.5) * (box[3] - box[1]) / nz]);
  const srv = await serve(W);
  // A probe looks in all directions. Include trees behind the station camera as occluders.
  const { page, errors, close } = await openPage(str('page', 'atlanta-drive'), `autostart=1&quality=desktop&nostream=1&notraffic&notreecull${str('query', '&pilot')}`, { size: [1280, 800] });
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
    P.set([g.x0 + i * g.cell - info.off[0], g.y0 + g.lift + g.rise * (g.base ** l - 1), g.z0 + j * g.cell - info.off[1]], q * 3);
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

if (cmd === 'pack') {
  const info = JSON.parse(fs.readFileSync(infoFile, 'utf8')), g = JSON.parse(fs.readFileSync(path.join(W, `bake-${tier}.json`), 'utf8')), D = f32(path.join(W, `bake-${tier}.bin`));
  const H = info.hours.length, T = H + 1, R = 8 + 6 * (4 + H), n = g.nx * g.nz * g.layers, K = 3, name = str('name', 'region'), to = path.resolve(str('to', W));
  if (D.length !== n * R) throw new Error(`bake-${tier}.bin does not hold ${n} points of ${H} hours`);
  const sunL = info.hours.map((h) => lum(...h.sunE)), skyL = info.hours.map((h) => lum(...h.open.indirect)), skyM = skyL.reduce((s, v) => s + v, 0) / H;
  const wt = (t) => (t === 0 ? skyM : Math.PI * Math.max(sunL[t - 1], 0.3)); // a column as light: 0 under the sky, 1.. under the sun of hour t - 1
  const F = (p, f, k) => D[p * R + 8 + f * (4 + H) + k], B = (p, f, t) => (t === 0 ? lum(F(p, f, 1), F(p, f, 2), F(p, f, 3)) : F(p, f, 3 + t)); // faces +x -x +y -y +z -z
  const NRM = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], SEEN = [2, 0, 1, 4, 5]; // the store's order: up, +x, -x, +z, -z
  // ---- per point: in the air or not; the sky its faces see; the radiance of what is not sky, per column
  const ok = new Uint8Array(n), V = new Float32Array(n * 5), X = new Float32Array(n * T), tintSum = [0, 0, 0];
  let nOk = 0;
  for (let p = 0; p < n; p++) {
    if (D[p * R] >= 0.2) continue; // a fifth of its rays met a back face first: inside a building or a thing
    ok[p] = 1; nOk++;
    let den = 0; for (let f = 0; f < 6; f++) den += 1 - F(p, f, 0);
    for (let t = 0; t < T; t++) { let s = 0; for (let f = 0; f < 6; f++) s += B(p, f, t); X[p * T + t] = s / den * wt(t); }
    for (let f = 0; f < 6; f++) for (let k = 0; k < 3; k++) tintSum[k] += F(p, f, 1 + k);
  }
  const tint = tintSum.map((c) => c / lum(...tintSum));
  // ---- K components of the columns (the largest eigenvectors of their covariance, by power iteration)
  const C = new Float64Array(T * T);
  for (let p = 0; p < n; p++) if (ok[p]) for (let i = 0; i < T; i++) { const xi = X[p * T + i]; for (let j = i; j < T; j++) C[i * T + j] += xi * X[p * T + j]; }
  for (let i = 0; i < T; i++) for (let j = 0; j < i; j++) C[i * T + j] = C[j * T + i];
  const basis = [];
  for (let k = 0; k < K; k++) {
    let v = Float64Array.from({ length: T }, (_, i) => Math.sin(i * 12.9898 + k * 78.233) * 0.5 + 0.6);
    for (let it = 0; it < 800; it++) {
      const w = new Float64Array(T);
      for (let i = 0; i < T; i++) { let s = 0; for (let j = 0; j < T; j++) s += C[i * T + j] * v[j]; w[i] = s; }
      for (const e of basis) { let d = 0; for (let i = 0; i < T; i++) d += e[i] * w[i]; for (let i = 0; i < T; i++) w[i] -= d * e[i]; }
      const l = Math.hypot(...w); v = w.map((x) => x / l);
    }
    basis.push(v);
  }
  const co = new Float32Array(n * K);
  for (let p = 0; p < n; p++) if (ok[p]) for (let k = 0; k < K; k++) { let s = 0; for (let t = 0; t < T; t++) s += basis[k][t] * X[p * T + t]; co[p * K + k] = s; }
  // ---- the sky a face sees, stored so that seen + (1 - seen) x the point's own bounce of the sky is exactly the sky's
  // light the tracer found on that face, its own bounce included: what a face gets from the sky then carries no error
  // of direction (a wall beside a bright pavement, a face turned to its own wall)
  for (let p = 0; p < n; p++) if (ok[p]) {
    let ls = 0; for (let k = 0; k < K; k++) ls += co[p * K + k] * basis[k][0]; ls = Math.min(0.9, Math.max(0, ls / wt(0)));
    for (let i = 0; i < 5; i++) V[p * 5 + i] = Math.min(1, Math.max(0, (F(p, SEEN[i], 0) + B(p, SEEN[i], 0) - ls) / (1 - ls)));
  }
  // ---- the sun's bounce leans to one side, by the hour: least squares of face = mean x (1 - seen) x (1 + lean . n) over every point
  const lean = info.hours.map((_, h) => {
    const a = [0, 0, 0], r = [0, 0, 0];
    for (let p = 0; p < n; p++) if (ok[p]) for (let f = 0; f < 6; f++) { const m = X[p * T + 1 + h] / wt(1 + h) * (1 - (f === 3 ? 0 : V[p * 5 + SEEN.indexOf(f)])), d = F(p, f, 4 + h) - m, i = f >> 1, sg = NRM[f][i]; a[i] += m * m; r[i] += m * sg * d; }
    return a.map((v, i) => (v > 0 ? +(r[i] / v).toFixed(4) : 0));
  });
  // ---- a point that is not in the air takes the mean of its neighbours that are: beside it first, then above and below
  { const done = Uint8Array.from(ok), nx = g.nx, nxz = g.nx * g.nz; let left = n - nOk;
    // (a deck: one or two heights inside a slab with air under and over it. What lies on it reads the sky from the
    // point above, what hangs under it and stands beside it below reads the rest from the point below)
    for (let c = 0; c < nxz; c++) for (let l = 1; l < g.layers - 1; l++) { if (done[l * nxz + c] || !ok[(l - 1) * nxz + c]) continue;
      let top = l; while (top < g.layers - 1 && !ok[top * nxz + c]) top++;
      if (top - l <= 2 && ok[top * nxz + c]) for (let i = l; i < top; i++) { const p = i * nxz + c, up = top * nxz + c, dn = (l - 1) * nxz + c;
        V[p * 5] = V[up * 5]; for (let k = 1; k < 5; k++) V[p * 5 + k] = V[dn * 5 + k]; for (let k = 0; k < K; k++) co[p * K + k] = co[dn * K + k]; done[p] = 1; left--; }
      l = top; }
    for (let pass = 0; left > 0 && pass < 400; pass++) {
      const set = [];
      for (let p = 0; p < n; p++) { if (done[p]) continue;
        const x = p % nx, z = Math.floor(p / nx) % g.nz, l = Math.floor(p / nxz);
        let q = [x > 0 && p - 1, x < nx - 1 && p + 1, z > 0 && p - nx, z < g.nz - 1 && p + nx].filter((i) => i !== false && done[i]);
        if (!q.length && pass > 2) q = [l > 0 && p - nxz, l < g.layers - 1 && p + nxz].filter((i) => i !== false && done[i]);
        if (q.length) set.push([p, q]); }
      if (!set.length && pass > 2) break;
      for (const [p, q] of set) { for (let i = 0; i < 5; i++) V[p * 5 + i] = q.reduce((s, j) => s + V[j * 5 + i], 0) / q.length; for (let k = 0; k < K; k++) co[p * K + k] = q.reduce((s, j) => s + co[j * K + k], 0) / q.length; }
      for (const [p] of set) done[p] = 1;
      left -= set.length;
    }
    if (left) log(`${left} points have no neighbour in the air (left at zero)`); }
  // ---- 8 bits: a component between its 0.1 % and 99.9 % points
  const lo = [], range = [];
  for (let k = 0; k < K; k++) { const c = []; for (let p = 0; p < n; p += 3) if (ok[p]) c.push(co[p * K + k]); c.sort((x, y) => x - y); lo.push(pct(c, 0.001)); range.push(Math.max(1e-9, pct(c, 0.999) - lo[k])); }
  const byte = (v) => Math.round(Math.min(1, Math.max(0, v)) * 255), half = n * 4, tex = new Uint8Array(n * 8);
  for (let p = 0; p < n; p++) {
    tex[p * 4] = byte(V[p * 5]); tex[p * 4 + 1] = byte(2 * V[p * 5 + 1]); tex[p * 4 + 2] = byte(2 * V[p * 5 + 2]); tex[p * 4 + 3] = byte(2 * V[p * 5 + 3]);
    tex[half + p * 4] = byte(2 * V[p * 5 + 4]); for (let k = 0; k < K; k++) tex[half + p * 4 + 1 + k] = byte((co[p * K + k] - lo[k]) / range[k]);
  }
  const head = { version: 1, name, tier, box: info.box, y0: g.y0, cell: g.cell, nx: g.nx, nz: g.nz, layers: g.layers, base: g.base, rise: g.rise, lift: g.lift, up: num('up', 0.25), data: `${name}-${tier}.bin.gz`,
    day: [info.sun.rise, info.sun.set], tint: tint.map((v) => +v.toFixed(4)), lo, range, sky: basis.map((e) => e[0] / wt(0)), sun: info.hours.map((_, h) => basis.map((e) => e[1 + h] / wt(1 + h))), lean,
    baked: { rays: g.rays, seconds: Math.round(g.seconds), points: n, inAir: nOk } };
  // ---- the store against what was traced, on the points in the air: the bounce's error over all the indirect light of that face at that hour
  { const vol = { ...head, texels: tex }, rows = { 'faces looking up': [2], 'faces looking sideways': [0, 1, 4, 5], 'faces looking down': [3] };
    for (const [label, faces] of Object.entries(rows)) {
      const e = []; let se = 0, sn = 0, bias = 0;
      for (let p = 0; p < n; p += 7) { if (!ok[p]) continue;
        const x = p % g.nx, z = Math.floor(p / g.nx) % g.nz, l = Math.floor(p / (g.nx * g.nz)), at = [g.x0 + x * g.cell, g.y0 + g.lift + g.rise * (g.base ** l - 1), g.z0 + z * g.cell];
        for (const f of faces) for (let h = 1; h < H - 1; h += 2) {
          const S = volumeLight(vol, at, NRM[f], info.hours[h].hours, { edge: 0, reach: 0 }), sc = sunL[h] / Math.max(sunL[h], 0.3);
          const stored = skyL[h] * (S.seen + (1 - S.seen) * S.sky) + Math.PI * sunL[h] * (1 - S.seen) * S.sun, traced = skyL[h] * (F(p, f, 0) + B(p, f, 0)) + B(p, f, 1 + h) * wt(1 + h) * sc, d = stored - traced;
          e.push(Math.abs(d) / Math.max(traced, 0.03)); se += d * d; sn += traced * traced; bias += d;
        } }
      e.sort((x, y) => x - y);
      log(`${label.padEnd(24)} stored against traced, all indirect light: rms ${(100 * Math.sqrt(se / sn)).toFixed(1)} %, half within ${(100 * pct(e, 0.5)).toFixed(1)} %, nine in ten within ${(100 * pct(e, 0.9)).toFixed(1)} %`);
    } }
  fs.mkdirSync(to, { recursive: true });
  const gz = zlib.gzipSync(tex, { level: 9 });
  fs.writeFileSync(path.join(to, head.data), gz); fs.writeFileSync(path.join(to, `${name}-${tier}.json`), JSON.stringify(head));
  log(`${name}-${tier}: ${g.nx} x ${g.nz} x ${g.layers} points, ${nOk} in the air, ${tex.length} bytes (${gz.length} sent), tint ${head.tint}, wrote ${path.join(to, `${name}-${tier}.json`)}`);
}
process.exit(0);
