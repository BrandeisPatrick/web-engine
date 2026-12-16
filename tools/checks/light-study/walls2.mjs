// a direction per point for the bounce: L(n) = mean x (1 + d . n). How much does it buy, beside walls and everywhere?
//   node tools/checks/light-study/walls2.mjs <bake work folder> [tier] [highest layer]   (the folder of light-bake.mjs capture and trace: info.json, bake-<tier>.bin)
import fs from 'node:fs';
const W = process.argv[2], tier = process.argv[3] || 'desktop', LMAX = +(process.argv[4] || 99);
const info = JSON.parse(fs.readFileSync(`${W}/info.json`, 'utf8')), g = JSON.parse(fs.readFileSync(`${W}/bake-${tier}.json`, 'utf8'));
const buf = fs.readFileSync(`${W}/bake-${tier}.bin`), D = new Float32Array(buf.buffer, buf.byteOffset, buf.length / 4);
const lum = (r, gg, b) => 0.2126 * r + 0.7152 * gg + 0.0722 * b;
const H = info.hours.length, R = 8 + 6 * (4 + H), n = g.nx * g.nz * g.layers, nx = g.nx, nxz = g.nx * g.nz;
const sunL = info.hours.map((h) => lum(...h.sunE)), skyL = info.hours.map((h) => lum(...h.open.indirect)), skyM = skyL.reduce((s, v) => s + v, 0) / H;
const wt = (t) => (t === 0 ? skyM : Math.PI * Math.max(sunL[t - 1], 0.3));
const F = (p, f, k) => D[p * R + 8 + f * (4 + H) + k], B = (p, f, t) => (t === 0 ? lum(F(p, f, 1), F(p, f, 2), F(p, f, 3)) : F(p, f, 3 + t));
const NRM = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const ok = new Uint8Array(n); for (let p = 0; p < n; p++) ok[p] = D[p * R] < 0.2 ? 1 : 0;
const nb = (p, f) => { const x = p % nx, z = Math.floor(p / nx) % g.nz, l = Math.floor(p / nxz); const [dx, dy, dz] = NRM[f]; const X = x + dx, Z = z + dz, L = l + dy; if (X < 0 || X >= nx || Z < 0 || Z >= g.nz || L < 0 || L >= g.layers) return -1; return (L * g.nz + Z) * nx + X; };
const hoursAll = [3, 6, 9, 12, 15, 18, 21, 23];
const kinds = ['wall beside a solid', 'up beside a solid', 'side, open air', 'up, open air', 'down, all'];
const models = ['mean', 'sky exact, sun mean', 'sky exact, sun mean x lean', 'sky exact, sun mean x d', 'sky exact, sun mean x d x lean', 'the face itself'];
const leanH = JSON.parse(fs.readFileSync(new URL('../../../samples/public/atlanta/light/peachtree-' + tier + '.json', import.meta.url), 'utf8')).lean;
const acc = {}; for (const m of models) { acc[m] = {}; for (const k of kinds) acc[m][k] = { s: [0, 0, 0, 0], r: [] }; }
for (let p = 0; p < n; p++) { if (!ok[p] || Math.floor(p / nxz) > LMAX) continue;
  const o = [0, 0, 0]; let solid = 0;
  for (const f of [0, 1, 4, 5]) { const q = nb(p, f); if (q >= 0 && !ok[q]) { solid++; o[0] -= NRM[f][0]; o[2] -= NRM[f][2]; } }
  // the mean radiance per column, and the direction: weighted least squares of r_f = 1 + d . n_f
  const w = [], r = []; let den = 0; const tot = new Float64Array(H + 1);
  for (let f = 0; f < 6; f++) { w.push(1 - F(p, f, 0)); den += w[f]; }
  if (den < 1e-3) continue;
  for (let t = 0; t <= H; t++) { let s = 0; for (let f = 0; f < 6; f++) s += B(p, f, t); tot[t] = s / den; }
  let E = 0; for (let t = 0; t <= H; t++) E += tot[t] * wt(t);
  E -= tot[0] * wt(0);
  for (let f = 0; f < 6; f++) { let s = 0; for (let t = 1; t <= H; t++) s += B(p, f, t) * wt(t); r.push(w[f] > 1e-3 && E > 1e-6 ? s / w[f] / E : 1); }
  const d = [0, 1, 2].map((a) => { const i = a * 2, ws = w[i] + w[i + 1]; return ws > 1e-3 ? (w[i] * (r[i] - 1) - w[i + 1] * (r[i + 1] - 1)) / ws : 0; });
  const dq = d.map((v) => Math.round(Math.min(1, Math.max(-1, v)) * 127) / 127);
  for (const h of hoursAll) for (let f = 0; f < 6; f++) {
    const dn = NRM[f][0] * o[0] + NRM[f][2] * o[2]; let kind;
    if (f === 3) kind = 'down, all'; else if (f === 2) kind = solid ? 'up beside a solid' : 'up, open air'; else if (solid) { if (dn > 0.5) kind = 'wall beside a solid'; else continue; } else kind = 'side, open air';
    const V = F(p, f, 0), traced = skyL[h] * (V + B(p, f, 0)) + Math.PI * sunL[h] * B(p, f, 1 + h); if (!(traced > 0)) continue;
    const dir = (dd) => Math.max(0, 1 + dd[0] * NRM[f][0] + dd[1] * NRM[f][1] + dd[2] * NRM[f][2]);
    const ln = Math.max(0, 1 + leanH[h][0] * NRM[f][0] + leanH[h][1] * NRM[f][1] + leanH[h][2] * NRM[f][2]), sky = skyL[h] * (V + B(p, f, 0)), sun = Math.PI * sunL[h] * w[f] * tot[1 + h];
    const val = { 'mean': skyL[h] * (V + w[f] * tot[0]) + sun, 'sky exact, sun mean': sky + sun, 'sky exact, sun mean x lean': sky + sun * ln, 'sky exact, sun mean x d': sky + sun * dir(dq), 'sky exact, sun mean x d x lean': sky + sun * dir(dq) * ln, 'the face itself': traced };
    for (const m of models) { const A = acc[m][kind]; A.s[0] += val[m]; A.s[1] += traced; A.s[2] += (val[m] - traced) ** 2; A.s[3] += traced ** 2; if ((p + f + h) % 5 === 0) A.r.push(val[m] / traced); }
  }
}
for (const k of kinds) { console.log(k); for (const m of models.slice(0, 5)) { const A = acc[m][k]; A.r.sort((x, y) => x - y); console.log('   ', m.padEnd(32), 'stored/traced', (A.s[0] / A.s[1]).toFixed(3), 'rms', (100 * Math.sqrt(A.s[2] / A.s[3])).toFixed(1).padStart(5) + ' %', ' p10/median/p90', [0.1, 0.5, 0.9].map((q) => A.r[Math.floor(q * (A.r.length - 1))].toFixed(2)).join(' ')); } }
