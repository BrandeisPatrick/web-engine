// Step 1b (scratch): the bounce per face and hour as K components of one basis over (face x hour)
import fs from 'node:fs';
import path from 'node:path';
const W = process.argv[2], tier = process.argv[3] || 'desktop';
const info = JSON.parse(fs.readFileSync(path.join(W, 'info.json'), 'utf8')), g = JSON.parse(fs.readFileSync(path.join(W, `sample-${tier}.json`), 'utf8'));
const b = fs.readFileSync(path.join(W, `sample-${tier}.bin`)), D = new Float32Array(b.buffer, b.byteOffset, b.byteLength >> 2);
const H = info.hours.length, R = 8 + 6 * (4 + H), N = D.length / R, lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const sunL = info.hours.map((h) => lum(h.sunE)), skyL = info.hours.map((h) => lum(h.open.indirect)), skyM = skyL.reduce((s, v) => s + v, 0) / H;
const pct = (a, p) => { const s = Float64Array.from(a).sort(); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const F = (p, f, k) => D[p * R + 8 + f * (4 + H) + k];
const valid = []; for (let p = 0; p < N; p++) if (D[p * R] < 0.2) valid.push(p);
const n = valid.length, M = 6 * (H + 1), col = (f, h) => f * (H + 1) + h; // h = 0: the sky's bounce, 1..H: the sun's at hour h - 1
const wt = (h) => (h === 0 ? skyM : Math.PI * Math.max(sunL[h - 1], 0.3)); // to irradiance
const X = new Float64Array(n * M);
valid.forEach((p, q) => { for (let f = 0; f < 6; f++) { X[q * M + col(f, 0)] = lum([F(p, f, 1), F(p, f, 2), F(p, f, 3)]) * wt(0); for (let h = 0; h < H; h++) X[q * M + col(f, h + 1)] = F(p, f, 4 + h) * wt(h + 1); } });
function eig(C, m, K) { // the K largest eigenvectors by power iteration with deflation
  const out = [];
  for (let k = 0; k < K; k++) {
    let v = Float64Array.from({ length: m }, (_, i) => Math.sin(i * 12.9898 + k * 78.233) * 0.5 + 0.6), l = 0;
    for (let it = 0; it < 400; it++) {
      const w = new Float64Array(m);
      for (let i = 0; i < m; i++) { let s = 0; for (let j = 0; j < m; j++) s += C[i * m + j] * v[j]; w[i] = s; }
      for (const e of out) { let d = 0; for (let i = 0; i < m; i++) d += e.v[i] * w[i]; for (let i = 0; i < m; i++) w[i] -= d * e.v[i]; }
      l = Math.hypot(...w); for (let i = 0; i < m; i++) v[i] = w[i] / l;
    }
    out.push({ l, v });
  }
  return out;
}
const C = new Float64Array(M * M);
for (let q = 0; q < n; q++) for (let i = 0; i < M; i++) { const xi = X[q * M + i]; if (xi !== 0) for (let j = 0; j < M; j++) C[i * M + j] += xi * X[q * M + j]; }
let tot = 0; for (let i = 0; i < M; i++) tot += C[i * M + i];
const ev = eig(C, M, 10);
console.log('valid points', n, '| energy left after K:', [1, 2, 3, 4, 5, 6, 7, 8, 10].map((K) => `${K}: ${(100 * Math.sqrt(Math.max(0, 1 - ev.slice(0, K).reduce((s, e) => s + e.l, 0) / tot))).toFixed(1)} %`).join('  '));
const co = new Float64Array(n * 10); for (let q = 0; q < n; q++) for (let k = 0; k < 10; k++) { let s = 0; for (let i = 0; i < M; i++) s += ev[k].v[i] * X[q * M + i]; co[q * 10 + k] = s; }
const classes = { up: [2], sides: [0, 1, 4, 5], down: [3] }, hoursAt = [...Array(H).keys()];
console.log('|error| of the bounce / all the indirect light on that face at that hour (sky seen + bounces), every hour of the day');
for (const K of [0, 1, 2, 3, 4, 5, 6, 7, 8]) {
  const line = [];
  for (const [name, fs_] of Object.entries(classes)) {
    const e = []; let se = 0, sn = 0, bias = 0, bn = 0;
    for (let q = 0; q < n; q++) { const p = valid[q];
      for (const f of fs_) { const V = F(p, f, 0);
        for (const h of hoursAt) {
          const c0 = col(f, 0), c1 = col(f, h + 1); let r0 = 0, r1 = 0; for (let k = 0; k < K; k++) { r0 += co[q * 10 + k] * ev[k].v[c0]; r1 += co[q * 10 + k] * ev[k].v[c1]; }
          const sc = sunL[h] / Math.max(sunL[h], 0.3), sk = skyL[h] / skyM; // the hour's own sun and sky over the weights
          const truth = X[q * M + c0] * sk + X[q * M + c1] * sc, rec = Math.max(0, r0) * sk + Math.max(0, r1) * sc, Etot = skyL[h] * V + truth, dE = rec - truth;
          e.push(Math.abs(dE) / Math.max(Etot, 0.03)); se += dE * dE; sn += Etot * Etot; bias += dE; bn += Etot;
        } } }
    line.push(`${name}: rms ${(100 * Math.sqrt(se / sn)).toFixed(1)} % p50 ${(100 * pct(e, 0.5)).toFixed(1)} p90 ${(100 * pct(e, 0.9)).toFixed(1)} p99 ${(100 * pct(e, 0.99)).toFixed(0)} bias ${(100 * bias / bn).toFixed(1)} %`);
  }
  console.log(`K = ${K} |`, line.join(' | '));
}
// the uniform model ("one radiance from all that is not sky") with exact curves, for comparison
{
  const line = [];
  for (const [name, fs_] of Object.entries(classes)) {
    const e = []; let se = 0, sn = 0;
    for (let q = 0; q < n; q++) { const p = valid[q], Vs = [0, 1, 2, 3, 4, 5].map((f) => F(p, f, 0)), den = Vs.reduce((s, v) => s + 1 - v, 0);
      for (const h of hoursAt) { let m0 = 0, m1 = 0; for (let f = 0; f < 6; f++) { m0 += X[q * M + col(f, 0)]; m1 += X[q * M + col(f, h + 1)]; }
        const sc = sunL[h] / Math.max(sunL[h], 0.3), sk = skyL[h] / skyM;
        for (const f of fs_) { const truth = X[q * M + col(f, 0)] * sk + X[q * M + col(f, h + 1)] * sc, rec = (m0 * sk + m1 * sc) / den * (1 - Vs[f]), Etot = skyL[h] * Vs[f] + truth, dE = rec - truth; e.push(Math.abs(dE) / Math.max(Etot, 0.03)); se += dE * dE; sn += Etot * Etot; } } }
    line.push(`${name}: rms ${(100 * Math.sqrt(se / sn)).toFixed(1)} % p50 ${(100 * pct(e, 0.5)).toFixed(1)} p90 ${(100 * pct(e, 0.9)).toFixed(1)} p99 ${(100 * pct(e, 0.99)).toFixed(0)}`);
  }
  console.log('one radiance from all that is not sky, exact curves |', line.join(' | '));
}
// how much of the indirect light is bounce
{ const sh = { up: [], sides: [], down: [] }; for (let q = 0; q < n; q++) { const p = valid[q]; for (const [name, fs_] of Object.entries(classes)) for (const f of fs_) { const h = 12, t = X[q * M + col(f, 0)] * skyL[h] / skyM + X[q * M + col(f, h + 1)]; sh[name].push(t / Math.max(1e-6, skyL[h] * F(p, f, 0) + t)); } }
  console.log('share of bounce in the indirect light at 12.9 h:', Object.entries(sh).map(([k, a]) => `${k} p10 ${pct(a, 0.1).toFixed(2)} p50 ${pct(a, 0.5).toFixed(2)} p90 ${pct(a, 0.9).toFixed(2)}`).join(' | ')); }
