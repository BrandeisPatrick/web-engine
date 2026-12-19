// Step 1 (scratch): from a sample of traced points, how well does a small store hold them?
//   node curves.mjs <work> [tier]
import fs from 'node:fs';
import path from 'node:path';
const W = process.argv[2], tier = process.argv[3] || 'desktop';
const info = JSON.parse(fs.readFileSync(path.join(W, 'info.json'), 'utf8')), g = JSON.parse(fs.readFileSync(path.join(W, `sample-${tier}.json`), 'utf8'));
const b = fs.readFileSync(path.join(W, `sample-${tier}.bin`)), D = new Float32Array(b.buffer, b.byteOffset, b.byteLength >> 2);
const H = info.hours.length, R = 8 + 6 * (4 + H), N = D.length / R, lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const sunL = info.hours.map((h) => (Math.hypot(h.sunDir[0] - h.sunAt[0], h.sunDir[1] - h.sunAt[1], h.sunDir[2] - h.sunAt[2]) < 0.02 ? lum(h.sunE) : 0)); // the key light is the sun
const skyL = info.hours.map((h) => lum(h.open.indirect));
console.log('points', N, 'hours', H, 'sun E (lum) by hour', sunL.map((v) => v.toFixed(2)).join(' '));
console.log('open sky E (lum) by hour', skyL.map((v) => v.toFixed(2)).join(' '));
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const st = (name, a) => console.log(name.padEnd(58), 'n', String(a.length).padStart(6), 'mean', (a.reduce((s, v) => s + v, 0) / a.length).toFixed(4), 'p50', pct(a, 0.5).toFixed(4), 'p90', pct(a, 0.9).toFixed(4), 'p99', pct(a, 0.99).toFixed(4));
// faces: +x -x +y -y +z -z ; per face: V, S rgb, B[h]
const F = (p, f, k) => D[p * R + 8 + f * (4 + H) + k];
const back = [], valid = [], layerOf = (q) => Math.floor(g.ids[q] / (g.nx * g.nz));
for (let p = 0; p < N; p++) { back.push(D[p * R]); if (D[p * R] < 0.2) valid.push(p); }
st('share of rays that first hit a back face', back);
console.log('valid (back share < 0.2):', valid.length, 'of', N, '| by layer:', [...Array(g.layers).keys()].map((l) => `${l}: ${valid.filter((p) => layerOf(p) === l).length}/${back.filter((_, p) => layerOf(p) === l).length}`).join('  '));
console.log('back share histogram (0.1 steps):', [...Array(10).keys()].map((i) => back.filter((v) => v >= i / 10 && v < (i + 1) / 10 + (i === 9 ? 1 : 0)).length).join(' '));

// ---- (a) sky seen: the store (up, side mean, side x, side z) against the six faces, and the L1 form from the moments
{
  const eS = [], eL1u = [], eL1s = [], rel = [];
  for (const p of valid) {
    const V = [0, 1, 2, 3, 4, 5].map((f) => F(p, f, 0)), h0 = (V[0] + V[1] + V[4] + V[5]) / 4, hx = (V[0] - V[1]) / 2, hz = (V[4] - V[5]) / 2;
    eS.push(Math.abs(V[0] - (h0 + hx)), Math.abs(V[1] - (h0 - hx)), Math.abs(V[4] - (h0 + hz)), Math.abs(V[5] - (h0 - hz)));
    if (V[0] > 0.02) rel.push(Math.abs(V[0] - (h0 + hx)) / V[0]);
    const vb = D[p * R + 2], m = [D[p * R + 3], D[p * R + 4], D[p * R + 5]];
    eL1u.push(Math.abs(V[2] - Math.max(0, vb + 2 * m[1]))); eL1s.push(Math.abs(V[0] - Math.max(0, vb + 2 * m[0])), Math.abs(V[4] - Math.max(0, vb + 2 * m[2])));
  }
  st('sky seen, store (u, h0, hx, hz): |error| on a side face', eS); st('  the same, relative (sides seeing > 0.02)', rel);
  st('sky seen, L1 from moments: |error| up face', eL1u); st('sky seen, L1 from moments: |error| side faces', eL1s);
  st('sky seen up face', valid.map((p) => F(p, 2, 0))); st('sky seen down face (should be 0)', valid.map((p) => F(p, 3, 0)));
}

// ---- (b) where the bounce comes from: one radiance per point from all that is not sky, against the six faces
const Lbar = new Float64Array(valid.length * (H + 1)), tint = [];
{
  const names = ['+x', '-x', 'up', 'down', '+z', '-z'], errS = names.map(() => []), errB = names.map(() => []), errB2 = names.map(() => []);
  valid.forEach((p, q) => {
    const V = [0, 1, 2, 3, 4, 5].map((f) => F(p, f, 0)), den = V.reduce((s, v) => s + (1 - v), 0);
    const S = [0, 1, 2, 3, 4, 5].map((f) => lum([F(p, f, 1), F(p, f, 2), F(p, f, 3)])), ls = S.reduce((s, v) => s + v, 0) / den;
    Lbar[q * (H + 1)] = ls;
    const c = [1, 2, 3].map((k) => [0, 1, 2, 3, 4, 5].reduce((s, f) => s + F(p, f, k), 0)), cl = lum(c) || 1; tint.push([c[0] / cl, c[1] / cl, c[2] / cl]);
    for (let f = 0; f < 6; f++) if (S[f] > 1e-3 || ls > 1e-3) errS[f].push((ls * (1 - V[f]) - S[f]) / Math.max(1e-3, (S.reduce((s, v) => s + v, 0) / 6)));
    // the day's sun bounce as irradiance, summed over the hours
    const day = [0, 0, 0, 0, 0, 0]; let dm = 0;
    for (let h = 0; h < H; h++) {
      const Bh = [0, 1, 2, 3, 4, 5].map((f) => F(p, f, 4 + h)), lb = Bh.reduce((s, v) => s + v, 0) / den; Lbar[q * (H + 1) + 1 + h] = lb;
      for (let f = 0; f < 6; f++) { day[f] += Bh[f] * sunL[h]; dm += lb * (1 - V[f]) * sunL[h] / 6; }
    }
    const dmean = day.reduce((s, v) => s + v, 0) / 6;
    if (dmean > 1e-3) for (let f = 0; f < 6; f++) { let mod = 0; for (let h = 0; h < H; h++) mod += Lbar[q * (H + 1) + 1 + h] * (1 - V[f]) * sunL[h]; errB[f].push((mod - day[f]) / dmean); errB2[f].push(Math.abs(mod - day[f]) / Math.max(day[f], 0.2 * dmean)); }
  });
  console.log('\nbounce from "all that is not sky, one radiance": (model - traced) / the point\'s mean over its faces');
  names.forEach((n, f) => st(`  sky bounce, face ${n}`, errS[f]));
  names.forEach((n, f) => st(`  sun bounce (day sum), face ${n}`, errB[f]));
  names.forEach((n, f) => st(`  sun bounce |error| / the face's own, face ${n}`, errB2[f]));
  const t = [0, 1, 2].map((k) => tint.map((c) => c[k])); st('\ntint r / lum', t[0]); st('tint g / lum', t[1]); st('tint b / lum', t[2]);
}

// ---- (c) the day's curves: how many components
{
  const n = valid.length, M = H + 1, wt = [skyL.reduce((s, v) => s + v, 0) / H / Math.PI, ...sunL]; // column 0: the sky's bounce, weighted by the mean open-sky radiance
  const X = new Float64Array(n * M); for (let q = 0; q < n; q++) for (let k = 0; k < M; k++) X[q * M + k] = Lbar[q * M + k] * wt[k];
  const jacobi = (C, m) => { // eigenvectors of a symmetric m x m matrix
    const A = Float64Array.from(C), Vv = new Float64Array(m * m); for (let i = 0; i < m; i++) Vv[i * m + i] = 1;
    for (let sweep = 0; sweep < 60; sweep++) { let off = 0; for (let i = 0; i < m; i++) for (let j = i + 1; j < m; j++) off += A[i * m + j] ** 2; if (off < 1e-22) break;
      for (let p = 0; p < m; p++) for (let q = p + 1; q < m; q++) { if (Math.abs(A[p * m + q]) < 1e-300) continue; const th = (A[q * m + q] - A[p * m + p]) / (2 * A[p * m + q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
        for (let k = 0; k < m; k++) { const a = A[k * m + p], b2 = A[k * m + q]; A[k * m + p] = c * a - s * b2; A[k * m + q] = s * a + c * b2; }
        for (let k = 0; k < m; k++) { const a = A[p * m + k], b2 = A[q * m + k]; A[p * m + k] = c * a - s * b2; A[q * m + k] = s * a + c * b2; }
        for (let k = 0; k < m; k++) { const a = Vv[k * m + p], b2 = Vv[k * m + q]; Vv[k * m + p] = c * a - s * b2; Vv[k * m + q] = s * a + c * b2; } } }
    const ev = [...Array(m).keys()].map((i) => ({ l: A[i * m + i], v: [...Array(m).keys()].map((k) => Vv[k * m + i]) })).sort((x, y) => y.l - x.l);
    return ev;
  };
  for (const withSky of [true, false]) {
    const m0 = withSky ? 0 : 1, m = M - m0, C = new Float64Array(m * m);
    for (let q = 0; q < n; q++) for (let i = 0; i < m; i++) { const xi = X[q * M + m0 + i]; if (xi !== 0) for (let j = 0; j < m; j++) C[i * m + j] += xi * X[q * M + m0 + j]; }
    const ev = jacobi(C, m), tot = ev.reduce((s, e) => s + Math.max(0, e.l), 0);
    console.log(`\ncurves ${withSky ? 'with the sky bounce as one more column' : 'sun bounce only'}: share of energy left after K components:`, [1, 2, 3, 4, 5, 6, 8].map((K) => `${K}: ${(100 * Math.sqrt(ev.slice(K).reduce((s, e) => s + Math.max(0, e.l), 0) / tot)).toFixed(1)} %`).join('  '));
    // the error as light: on the up face and a side face, at each hour, against all the indirect light there
    for (const K of [1, 2, 3, 4, 6]) {
      const eUp = [], eAll = []; let se = 0, sn = 0;
      for (let q = 0; q < n; q++) {
        const p = valid[q], co = ev.slice(0, K).map((e) => { let s = 0; for (let i = 0; i < m; i++) s += e.v[i] * X[q * M + m0 + i]; return s; });
        const Vu = F(p, 2, 0), Su = lum([F(p, 2, 1), F(p, 2, 2), F(p, 2, 3)]);
        for (let h = 0; h < H; h++) {
          if (sunL[h] <= 0) continue;
          let rec = 0; for (let k = 0; k < K; k++) rec += co[k] * ev[k].v[1 - m0 + h];
          const x = X[q * M + 1 + h], dE = Math.PI * (rec - x) * (1 - Vu), Etot = skyL[h] * (Vu + Su) + Math.PI * x * (1 - Vu);
          eUp.push(Math.abs(dE) / Math.max(Etot, 0.02)); se += dE * dE; sn += Etot * Etot;
          if (h % 6 === 3) eAll.push(Math.abs(dE) / Math.max(Etot, 0.02));
        }
      }
      st(`  K = ${K}: |error| / all indirect light, up face, every hour`, eUp); console.log(`      rms error / rms light: ${(100 * Math.sqrt(se / sn)).toFixed(1)} %`);
    }
    if (!withSky) console.log('  first components over the hours:\n' + ev.slice(0, 4).map((e) => '   ' + e.v.map((v) => v.toFixed(2).padStart(6)).join('')).join('\n'));
  }
  // keys in time instead: K hours, straight lines between
  for (const K of [4, 5, 7, 9, 13]) {
    const e = []; let se = 0, sn = 0;
    for (let q = 0; q < n; q++) { const p = valid[q], Vu = F(p, 2, 0), Su = lum([F(p, 2, 1), F(p, 2, 2), F(p, 2, 3)]);
      for (let h = 0; h < H; h++) { if (sunL[h] <= 0) continue; const t = h / (H - 1) * (K - 1), i = Math.min(K - 2, Math.floor(t)), f = t - i, ha = Math.round(i * (H - 1) / (K - 1)), hb = Math.round((i + 1) * (H - 1) / (K - 1));
        const x = X[q * M + 1 + h], rec = (X[q * M + 1 + ha] / (sunL[ha] || 1) * (1 - f) + X[q * M + 1 + hb] / (sunL[hb] || 1) * f) * sunL[h], dE = Math.PI * (rec - x) * (1 - Vu), Etot = skyL[h] * (Vu + Su) + Math.PI * x * (1 - Vu);
        e.push(Math.abs(dE) / Math.max(Etot, 0.02)); se += dE * dE; sn += Etot * Etot; } }
    st(`  ${K} keys in time: |error| / all indirect light, up face`, e); console.log(`      rms error / rms light: ${(100 * Math.sqrt(se / sn)).toFixed(1)} %`);
  }
}
