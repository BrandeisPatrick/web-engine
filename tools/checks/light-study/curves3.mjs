// Step 1c (scratch): one radiance from all that is not sky, leaning by the sun's side; K components of the curves; 8 bits
import fs from 'node:fs';
import path from 'node:path';
const W = process.argv[2], tier = process.argv[3] || 'desktop';
const info = JSON.parse(fs.readFileSync(path.join(W, 'info.json'), 'utf8'));
const b = fs.readFileSync(path.join(W, `sample-${tier}.bin`)), D = new Float32Array(b.buffer, b.byteOffset, b.byteLength >> 2);
const H = info.hours.length, R = 8 + 6 * (4 + H), N = D.length / R, lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const sunL = info.hours.map((h) => lum(h.sunE)), skyL = info.hours.map((h) => lum(h.open.indirect)), skyM = skyL.reduce((s, v) => s + v, 0) / H;
const pct = (a, p) => { const s = Float64Array.from(a).sort(); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const F = (p, f, k) => D[p * R + 8 + f * (4 + H) + k], NRM = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const valid = []; for (let p = 0; p < N; p++) if (D[p * R] < 0.2) valid.push(p);
const n = valid.length, T = H + 1; // column 0: under the sky, 1..H: under the sun at hour h - 1
const B = (p, f, t) => (t === 0 ? lum([F(p, f, 1), F(p, f, 2), F(p, f, 3)]) : F(p, f, 3 + t));
// the mean radiance of what is not sky, per point and column
const Lb = new Float64Array(n * T), Vf = new Float64Array(n * 6);
valid.forEach((p, q) => { let den = 0; for (let f = 0; f < 6; f++) { Vf[q * 6 + f] = F(p, f, 0); den += 1 - F(p, f, 0); } for (let t = 0; t < T; t++) { let s = 0; for (let f = 0; f < 6; f++) s += B(p, f, t); Lb[q * T + t] = s / den; } });
// the lean per column: least squares of B_f = Lb (1 - V_f) (1 + lean . n_f) over all points and faces
const lean = [];
for (let t = 0; t < T; t++) {
  const A = new Float64Array(9), r = new Float64Array(3);
  valid.forEach((p, q) => { for (let f = 0; f < 6; f++) { const m = Lb[q * T + t] * (1 - Vf[q * 6 + f]), d = B(p, f, t) - m; for (let i = 0; i < 3; i++) { r[i] += m * NRM[f][i] * d; for (let j = 0; j < 3; j++) A[i * 3 + j] += m * NRM[f][i] * m * NRM[f][j]; } } });
  lean.push([0, 1, 2].map((i) => (A[i * 4] > 0 ? r[i] / A[i * 4] : 0))); // (the faces' normals are orthogonal: the matrix is diagonal)
}
console.log('lean under the sky', lean[0].map((v) => v.toFixed(2)).join(' '));
console.log('lean by hour (x y z) and the sun (x z):'); for (let h = 0; h < H; h += 2) console.log('  ', info.hours[h].hours.toFixed(1), lean[h + 1].map((v) => v.toFixed(2).padStart(6)).join(''), ' sun', info.hours[h].sunAt[0].toFixed(2), info.hours[h].sunAt[2].toFixed(2), ' -> along the sun', (-(lean[h + 1][0] * info.hours[h].sunAt[0] + lean[h + 1][2] * info.hours[h].sunAt[2]) / Math.hypot(info.hours[h].sunAt[0], info.hours[h].sunAt[2])).toFixed(2));
// components of the curves (weighted to irradiance)
const wt = (t) => (t === 0 ? skyM : Math.PI * Math.max(sunL[t - 1], 0.3));
const X = new Float64Array(n * T); for (let q = 0; q < n; q++) for (let t = 0; t < T; t++) X[q * T + t] = Lb[q * T + t] * wt(t);
function eig(C, m, K) { const out = []; for (let k = 0; k < K; k++) { let v = Float64Array.from({ length: m }, (_, i) => Math.sin(i * 12.9898 + k * 78.233) * 0.5 + 0.6), l = 0;
  for (let it = 0; it < 600; it++) { const w = new Float64Array(m); for (let i = 0; i < m; i++) { let s = 0; for (let j = 0; j < m; j++) s += C[i * m + j] * v[j]; w[i] = s; } for (const e of out) { let d = 0; for (let i = 0; i < m; i++) d += e.v[i] * w[i]; for (let i = 0; i < m; i++) w[i] -= d * e.v[i]; } l = Math.hypot(...w); for (let i = 0; i < m; i++) v[i] = w[i] / l; } out.push({ l, v }); } return out; }
const C = new Float64Array(T * T); for (let q = 0; q < n; q++) for (let i = 0; i < T; i++) for (let j = 0; j < T; j++) C[i * T + j] += X[q * T + i] * X[q * T + j];
const ev = eig(C, T, 8), co = new Float64Array(n * 8); for (let q = 0; q < n; q++) for (let k = 0; k < 8; k++) { let s = 0; for (let t = 0; t < T; t++) s += ev[k].v[t] * X[q * T + t]; co[q * 8 + k] = s; }
const classes = { up: [2], sides: [0, 1, 4, 5], down: [3] };
const run = (label, K, useLean, bits) => {
  // 8 bits: each component between its 0.1 % and 99.9 % points
  const lo = [], hi = []; for (let k = 0; k < K; k++) { const a = []; for (let q = 0; q < n; q++) a.push(co[q * 8 + k]); lo.push(pct(a, 0.001)); hi.push(pct(a, 0.999)); }
  const line = [];
  for (const [name, fs_] of Object.entries(classes)) {
    const e = []; let se = 0, sn = 0, bias = 0, bn = 0;
    for (let q = 0; q < n; q++) { const p = valid[q];
      const c = []; for (let k = 0; k < K; k++) { let v = co[q * 8 + k]; if (bits) v = lo[k] + Math.round(Math.min(1, Math.max(0, (v - lo[k]) / (hi[k] - lo[k]))) * 255) / 255 * (hi[k] - lo[k]); c.push(v); }
      const rec = (t) => { if (K < 0) return X[q * T + t]; let s = 0; for (let k = 0; k < K; k++) s += c[k] * ev[k].v[t]; return Math.max(0, s); };
      const r0 = rec(0);
      for (let h = 0; h < H; h++) { const r1 = rec(h + 1), sc = sunL[h] / Math.max(sunL[h], 0.3), sk = skyL[h] / skyM;
        for (const f of fs_) { const V = Vf[q * 6 + f], l0 = useLean ? 1 + lean[0][0] * NRM[f][0] + lean[0][1] * NRM[f][1] + lean[0][2] * NRM[f][2] : 1, l1 = useLean ? 1 + lean[h + 1][0] * NRM[f][0] + lean[h + 1][1] * NRM[f][1] + lean[h + 1][2] * NRM[f][2] : 1;
          const truth = B(p, f, 0) * wt(0) * sk + B(p, f, h + 1) * wt(h + 1) * sc, model = (1 - V) * (r0 * sk * Math.max(0, l0) + r1 * sc * Math.max(0, l1)), Etot = skyL[h] * V + truth, dE = model - truth;
          e.push(Math.abs(dE) / Math.max(Etot, 0.03)); se += dE * dE; sn += Etot * Etot; bias += dE; bn += Etot; } } }
    line.push(`${name}: rms ${(100 * Math.sqrt(se / sn)).toFixed(1)} % p50 ${(100 * pct(e, 0.5)).toFixed(1)} p90 ${(100 * pct(e, 0.9)).toFixed(1)} p99 ${(100 * pct(e, 0.99)).toFixed(0)} bias ${(100 * bias / bn).toFixed(1)}`);
  }
  console.log(label.padEnd(44), '|', line.join(' | '));
};
run('exact curves, no lean', -1, false, false); run('exact curves, lean', -1, true, false);
for (const K of [1, 2, 3, 4, 6]) run(`K = ${K}, lean`, K, true, false);
run('K = 3, lean, 8 bits', 3, true, true); run('K = 2, lean, 8 bits', 2, true, true); run('K = 3, no lean, 8 bits', 3, false, true);
