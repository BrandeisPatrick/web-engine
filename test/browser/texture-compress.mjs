// The GPU block encoder (src/render/TextureCompress.js) on known images: samples/dev/texture-compress.html encodes
// 256 px pictures (a gradient, noise, text, a brick photo and its normal map, alpha shapes) into every kind of each
// family this Chrome exposes (BC1 / BC3 / BC5 / BC4, ETC2 / ETC2+EAC / EAC RG11 / R11) plus a two-layer array, and
// reports each one's error as the GPU decodes it. Here small reference decoders (this file) decode the same blocks:
// the picture's error must stay under its bound, the reference must agree with the hardware (the block layout is
// right), and every mip level must be there with its exact byte length. The material synthesiser (MaterialSynth.js):
// a brick and a tintable concrete layer drawn on the GPU, sized, not blank (albedo and normal map vary), the concrete
// at the neutral mean (sRGB 200). compressTextures' worker (BC): the same blocks as in the page, for an array and for
// pictures from files; with a worker that dies, the page's own, but for an array that went with it: reported. Prints a table. Needs
// Chrome and the GPU.
//   node test/browser/texture-compress.mjs [--family=bc|etc]
import { startVite, launchChrome, watchErrors, parseArgs, formatTable } from './playwright.config.mjs';
import { clamp } from '../../src/core/mathDet.js';

const args = parseArgs();
// lowest PSNR (dB, of the mean squared error over the kind's channels) each picture may have, per family: about 1.5 dB
// under the encoder's first measured reading on an Apple M4 (2026-12-10), so a change that makes it worse fails
const BOUND = {
  bc: { 'gradient.rgb': 44, 'noise.rgb': 37, 'text.rgb': 34, 'photo.rgb': 28, 'normal.rgb': 25.5, 'photoNormal.rgb': 26.5, 'alpha.rgba': 40,
    'noise.rgba': 38, 'normal.rg': 37.5, 'photoNormal.rg': 37, 'noise.r': 48, 'gradient.r': 60, 'array.rgba': 32 },
  etc: { 'gradient.rgb': 46, 'noise.rgb': 39.5, 'text.rgb': 30, 'photo.rgb': 29, 'normal.rgb': 26.5, 'photoNormal.rgb': 26, 'alpha.rgba': 43,
    'noise.rgba': 41, 'normal.rg': 38.5, 'photoNormal.rg': 38, 'noise.r': 48, 'gradient.r': 58, 'array.rgba': 33 },
};

// ------------------------------------------------------------------ reference decoders: 16 texels [r, g, b, a] per block
const x5 = (v) => (v << 3) | (v >> 2), x6 = (v) => (v << 2) | (v >> 4), x4 = (v) => (v << 4) | v, x7 = (v) => (v << 1) | (v >> 6);
function bc1(b, o, four) {
  const c0 = b[o] | (b[o + 1] << 8), c1 = b[o + 2] | (b[o + 3] << 8), idx = (b[o + 4] | (b[o + 5] << 8) | (b[o + 6] << 16) | (b[o + 7] << 24)) >>> 0;
  const e = (c) => [x5(c >> 11), x6((c >> 5) & 63), x5(c & 31), 255], a = e(c0), z = e(c1);
  const p = c0 > c1 || four ? [a, z, a.map((v, i) => (2 * v + z[i]) / 3), a.map((v, i) => (v + 2 * z[i]) / 3)] : [a, z, a.map((v, i) => (v + z[i]) / 2), [0, 0, 0, 0]];
  return Array.from({ length: 16 }, (_, i) => p[(idx >>> (2 * i)) & 3].slice());
}
function bc4(b, o) {
  const r0 = b[o], r1 = b[o + 1];
  let bits = 0n; for (let i = 5; i >= 0; i--) bits = (bits << 8n) | BigInt(b[o + 2 + i]);
  const pal = r0 > r1 ? [r0, r1, ...[1, 2, 3, 4, 5, 6].map((i) => ((7 - i) * r0 + i * r1) / 7)] : [r0, r1, ...[1, 2, 3, 4].map((i) => ((5 - i) * r0 + i * r1) / 5), 0, 255];
  return Array.from({ length: 16 }, (_, i) => pal[Number((bits >> BigInt(3 * i)) & 7n)]);
}
const ETAB = [[2, 8], [5, 17], [9, 29], [13, 42], [18, 60], [24, 80], [33, 106], [47, 183]];
const be32 = (b, o) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
function etc2(b, o, modes) {
  const hi = be32(b, o), lo = be32(b, o + 4), out = [];
  const diff = (hi >>> 1) & 1, flip = hi & 1, s3 = (v) => (v & 4 ? v - 8 : v);
  let base;
  if (!diff) base = [[x4(hi >>> 28), x4((hi >>> 20) & 15), x4((hi >>> 12) & 15)], [x4((hi >>> 24) & 15), x4((hi >>> 16) & 15), x4((hi >>> 8) & 15)]];
  else {
    const R = hi >>> 27, G = (hi >>> 19) & 31, B = (hi >>> 11) & 31, dR = s3((hi >>> 24) & 7), dG = s3((hi >>> 16) & 7), dB = s3((hi >>> 8) & 7);
    if (R + dR < 0 || R + dR > 31) throw new Error('ETC2 T mode (the encoder never writes it)');
    if (G + dG < 0 || G + dG > 31) throw new Error('ETC2 H mode (the encoder never writes it)');
    if (B + dB < 0 || B + dB > 31) { // planar
      modes.planar++;
      const O = [(hi >>> 25) & 63, (((hi >>> 24) & 1) << 6) | ((hi >>> 17) & 63), (((hi >>> 16) & 1) << 5) | (((hi >>> 11) & 3) << 3) | ((hi >>> 7) & 7)];
      const H = [(((hi >>> 2) & 31) << 1) | (hi & 1), lo >>> 25, (lo >>> 19) & 63], V = [(lo >>> 13) & 63, (lo >>> 6) & 127, lo & 63];
      const ex = (c) => [x6(c[0]), x7(c[1]), x6(c[2])], eo = ex(O), eh = ex(H), ev = ex(V);
      for (let i = 0; i < 16; i++) { const x = i & 3, y = i >> 2; out.push([0, 1, 2].map((c) => clamp((x * (eh[c] - eo[c]) + y * (ev[c] - eo[c]) + 4 * eo[c] + 2) >> 2, 0, 255)).concat(255)); }
      return out;
    }
    base = [[x5(R), x5(G), x5(B)], [x5(R + dR), x5(G + dG), x5(B + dB)]];
  }
  modes[diff ? 'differential' : 'individual']++;
  const tab = [(hi >>> 5) & 7, (hi >>> 2) & 7];
  for (let i = 0; i < 16; i++) {
    const x = i & 3, y = i >> 2, at = x * 4 + y, sub = flip ? y >> 1 : x >> 1;
    const code = (((lo >>> (16 + at)) & 1) << 1) | ((lo >>> at) & 1), [s, L] = ETAB[tab[sub]];
    const m = [s, L, -s, -L][code];
    out.push(base[sub].map((v) => clamp(v + m, 0, 255)).concat(255));
  }
  return out;
}
const EACB = [[-15, -9, -6, -3], [-13, -10, -7, -3], [-13, -8, -5, -2], [-13, -6, -4, -2], [-12, -8, -6, -3], [-11, -9, -7, -3], [-11, -8, -7, -4], [-11, -8, -5, -3],
  [-10, -8, -6, -2], [-10, -8, -5, -2], [-10, -8, -4, -2], [-10, -7, -5, -2], [-10, -7, -4, -3], [-10, -3, -2, -1], [-9, -8, -6, -4], [-9, -7, -5, -3]];
const eacMod = (t, j) => { const v = EACB[t][3 - (j & 3)]; return j < 4 ? v : -v - 1; };
function eac(b, o, r11) { // 16 values in 0..255 (R11: the 11-bit value scaled)
  const base = b[o], mult = b[o + 1] >> 4, t = b[o + 1] & 15;
  let bits = 0n; for (let i = 0; i < 6; i++) bits = (bits << 8n) | BigInt(b[o + 2 + i]);
  const out = new Array(16);
  for (let k = 0; k < 16; k++) {
    const j = Number((bits >> BigInt(45 - 3 * k)) & 7n), m = eacMod(t, j), x = k >> 2, y = k & 3;
    out[y * 4 + x] = r11 ? clamp(base * 8 + 4 + (mult ? m * mult * 8 : m), 0, 2047) * 255 / 2047 : clamp(base + m * mult, 0, 255);
  }
  return out;
}
/** Decode level 0 of `blocks` (one layer after another) -> RGBA float texels, row-major, like the source. */
function decode(family, kind, blocks, w, h, layers, modes) {
  const out = new Float32Array(w * h * 4 * layers), bw = w / 4, bh = h / 4, B = kind === 'rgb' || kind === 'r' ? 8 : 16;
  for (let l = 0; l < layers; l++) for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
    const o = ((l * bh + by) * bw + bx) * B;
    let px;
    if (family === 'bc') {
      if (kind === 'rgb') px = bc1(blocks, o, false);
      else if (kind === 'rgba') { const a = bc4(blocks, o); px = bc1(blocks, o + 8, true); px.forEach((p, i) => { p[3] = a[i]; }); }
      else if (kind === 'rg') { const r = bc4(blocks, o), g = bc4(blocks, o + 8); px = r.map((v, i) => [v, g[i], 0, 255]); }
      else px = bc4(blocks, o).map((v) => [v, 0, 0, 255]);
    } else if (kind === 'rgb') px = etc2(blocks, o, modes);
    else if (kind === 'rgba') { const a = eac(blocks, o, false); px = etc2(blocks, o + 8, modes); px.forEach((p, i) => { p[3] = a[i]; }); }
    else if (kind === 'rg') { const r = eac(blocks, o, true), g = eac(blocks, o + 8, true); px = r.map((v, i) => [v, g[i], 0, 255]); }
    else px = eac(blocks, o, true).map((v) => [v, 0, 0, 255]);
    for (let i = 0; i < 16; i++) out.set(px[i], ((l * h + by * 4 + (i >> 2)) * w + bx * 4 + (i & 3)) * 4);
  }
  return out;
}
const CH = { rgb: 3, rgba: 4, rg: 2, r: 1 };
function psnr(src, dec, kind) { // of the mean squared error over the kind's channels
  const n = CH[kind];
  let s = 0;
  for (let i = 0; i < src.length; i += 4) for (let c = 0; c < n; c++) { const d = src[i + c] - dec[i + c]; s += d * d; }
  return Math.round(100 * Math.log10((255 * 255 * n * src.length / 4) / Math.max(s, 1e-9))) / 10;
}
// the same from per-channel PSNRs (the page's, as the GPU decodes)
const joint = (a) => Math.round(-100 * Math.log10(a.reduce((x, y) => x + Math.pow(10, -y / 10), 0) / a.length)) / 10;

const vite = await startVite();
const browser = await launchChrome();
let failed = 0;
try {
  const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
  const errors = watchErrors(page);
  await page.goto(`${vite.base}/dev/texture-compress.html${args.family ? `?family=${args.family}` : ''}`, { timeout: 90000 });
  await page.waitForFunction(() => window.__tc && window.__tc.ready, null, { timeout: 120000 });
  const tc = await page.evaluate(() => window.__tc);
  if (tc.fatal) throw new Error(tc.fatal);
  console.log(`${tc.renderer}\ncompressed formats exposed: ${tc.exposed.join(', ')}\nencoded: ${tc.families.join(', ') || 'none'}\n`);
  if (!tc.families.length) { console.log('FAIL: no family to encode'); failed++; }
  if (tc.glError) { console.log(`FAIL: GL error ${tc.glError}`); failed++; }
  const rows = [];
  for (const r of tc.results) {
    const row = { family: r.family, image: r.img, kind: r.kind, format: r.format || '-', 'gpu dB': '-', 'ref dB': '-', bound: '-', levels: '-', ms: r.ms ?? '-', result: 'ok' };
    const fail = (why) => { row.result = `FAIL ${why}`; failed++; };
    if (r.error) { fail(r.error); rows.push(row); continue; }
    const src = Buffer.from(r.src, 'base64'), blocks = Buffer.from(r.blocks, 'base64'), S = 256, modes = { individual: 0, differential: 0, planar: 0 };
    let refm;
    try { refm = psnr(src, decode(r.family, r.kind, blocks, S, S, r.layers, modes), r.kind); } catch (e) { fail(e.message); rows.push(row); continue; }
    const gpu = joint(r.psnr), bound = BOUND[r.family][`${r.img}.${r.kind}`];
    Object.assign(row, { 'gpu dB': `${gpu} (${r.psnr.join('/')})`, 'ref dB': refm, bound });
    if (r.family === 'etc' && (r.kind === 'rgb' || r.kind === 'rgba')) row.kind += ` (${modes.differential}d ${modes.individual}i ${modes.planar}p)`;
    // the hardware decodes what the reference does: a wrong bit lands as a block of noise, tens of dB; within 1 dB
    // are the decoders' rounding (an Apple GPU rounds BC4's steps to 8 bits) and sRGB blending in linear space
    if (Math.abs(gpu - refm) > 1) fail(`hardware ${gpu} dB vs reference ${refm} dB: the block layout`);
    else if (Math.min(gpu, refm) < bound) fail(`under ${bound} dB`);
    // every level, 256 px down to 1 px (9), each its exact size
    const B = r.kind === 'rgb' || r.kind === 'r' ? 8 : 16, want = Array.from({ length: 9 }, (_, l) => Math.ceil((S >> l) / 4) ** 2 * B * r.layers);
    row.levels = r.levels.length;
    if (r.levels.join() !== want.join()) fail(`levels ${r.levels.join()} (want ${want.join()})`);
    rows.push(row);
  }
  console.log(formatTable(rows));
  const sy = tc.synth, bad = sy.size.join() !== '256,256,2' ? `size ${sy.size.join(' x ')}` : sy.layers.map((l, i) => (l.by !== 'gpu' ? `layer ${i} made by '${l.by}', not the GPU` : l.sd < 6 ? `layer ${i} blank (albedo spread ${l.sd})`
    : l.nsd < 1 ? `layer ${i} flat (normal spread ${l.nsd})` : i === 1 && l.mean.some((m) => Math.abs(m - 200) > 10) ? `tinted layer's mean ${l.mean.join('/')} (want 200)` : '')).filter(Boolean).join(', ');
  console.log(`\nsynthesised layers: ${sy.layers.map((l) => `mean ${l.mean.join('/')} spread ${l.sd}, normal spread ${l.nsd}`).join('; ')}`);
  if (bad) { console.log(`FAIL: synthesiser: ${bad}`); failed++; }
  const says = (what, ok, detail = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}${detail && ` (${detail})`}`); if (!ok) failed++; };
  if (tc.worker) {
    const { here, there, none, sent, late } = tc.worker, names = Object.keys(here.blocks);
    says('the worker gives the same blocks as the page', names.length === 4 && names.every((k) => here.blocks[k] === there.blocks[k]) && !here.left.length && !there.left.length, JSON.stringify([here, there]));
    says('it was asked for them, and only when it should be', none === 0 && sent === 2, `${none}, then ${sent} messages`);
    says('early: false leaves all of it to the last call', here.first === 2 && late.first === 0 && names.every((k) => here.blocks[k] === late.blocks[k]), `${here.first}, then ${late.first} at the early call`);
    for (const dies of [1, 2]) { // at the pictures, at the array
      await page.goto(`${vite.base}/dev/texture-compress.html?dies=${dies}`, { timeout: 90000 });
      await page.waitForFunction(() => window.__tc && window.__tc.ready, null, { timeout: 120000 });
      const { worker: w, fatal } = await page.evaluate(() => window.__tc), lost = dies === 2 ? ['array'] : [];
      says(`a worker that dies at message ${dies}: ${lost.length ? 'the array it took is reported, the rest' : 'all of it'} done in the page`, !fatal && w.there.left.join() === lost.map((k) => `${k}: its pixels were lost with the worker`).join()
        && names.every((k) => (lost.includes(k) ? !w.there.blocks[k] : w.there.blocks[k] === here.blocks[k])), fatal || JSON.stringify(w.there));
    }
  }
  if (errors.length) { console.log(`FAIL: page errors: ${errors.join(' | ')}`); failed++; }
} catch (e) {
  console.log(`FAIL: ${e.message}`); failed++;
} finally {
  await browser.close().catch(() => {});
  await vite.close();
}
console.log(failed ? `\ntexture-compress: ${failed} failed` : '\ntexture-compress: all passed');
process.exitCode = failed ? 1 : 0;
