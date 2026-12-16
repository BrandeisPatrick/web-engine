// which single radiance should a point beside a wall hold? (the bake's own data, exact curves, no components)
//   node tools/checks/light-study/walls.mjs <bake work folder> [tier] [highest layer]   (the folder of light-bake.mjs capture and trace: info.json, bake-<tier>.bin)
import fs from 'node:fs';
const W = process.argv[2], tier = process.argv[3] || 'desktop';
const info = JSON.parse(fs.readFileSync(`${W}/info.json`, 'utf8')), g = JSON.parse(fs.readFileSync(`${W}/bake-${tier}.json`, 'utf8'));
const buf = fs.readFileSync(`${W}/bake-${tier}.bin`), D = new Float32Array(buf.buffer, buf.byteOffset, buf.length / 4);
const lum = (r, gg, b) => 0.2126 * r + 0.7152 * gg + 0.0722 * b;
const H = info.hours.length, R = 8 + 6 * (4 + H), n = g.nx * g.nz * g.layers, nx = g.nx, nxz = g.nx * g.nz;
const sunL = info.hours.map((h) => lum(...h.sunE)), skyL = info.hours.map((h) => lum(...h.open.indirect));
const F = (p, f, k) => D[p * R + 8 + f * (4 + H) + k];
const NRM = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const ok = new Uint8Array(n); for (let p = 0; p < n; p++) ok[p] = D[p * R] < 0.2 ? 1 : 0;
const nb = (p, f) => { const x = p % nx, z = Math.floor(p / nx) % g.nz, l = Math.floor(p / nxz); const [dx, dy, dz] = NRM[f]; const X = x + dx, Z = z + dz, L = l + dy; if (X < 0 || X >= nx || Z < 0 || Z >= g.nz || L < 0 || L >= g.layers) return -1; return (L * g.nz + Z) * nx + X; };
const hours = [12]; const LMAX = +(process.argv[4] || 99); // of 25
const models = { 'all faces (now)': (p, o) => [1, 1, 1, 1, 1, 1], 'not the face into the solid': (p, o) => NRM.map((m) => (m[0] * o[0] + m[2] * o[2] < -0.5 ? 0 : 1)), 'half space away': (p, o) => NRM.map((m) => (1 + m[0] * o[0] + m[2] * o[2]) / 2), 'squared': (p, o) => NRM.map((m) => ((1 + m[0] * o[0] + m[2] * o[2]) / 2) ** 2), 'fourth power': (p, o) => NRM.map((m) => ((1 + m[0] * o[0] + m[2] * o[2]) / 2) ** 4), 'only the face away': (p, o) => NRM.map((m) => (m[0] * o[0] + m[2] * o[2] > 0.5 ? 1 : 0)) };
const acc = {}; for (const k in models) acc[k] = { wall: [0, 0, 0, 0], up: [0, 0, 0, 0], n: 0, r: [], ru: [] };
let count = 0;
for (let p = 0; p < n; p++) { if (!ok[p] || Math.floor(p / nxz) > LMAX) continue;
  const o = [0, 0, 0]; let solid = 0;
  for (const f of [0, 1, 4, 5]) { const q = nb(p, f); if (q >= 0 && !ok[q]) { solid++; o[0] -= NRM[f][0]; o[2] -= NRM[f][2]; } }
  if (!solid || (o[0] === 0 && o[2] === 0)) continue;
  const len = Math.hypot(o[0], o[2]); o[0] /= len; o[2] /= len; count++;
  // the faces a wall reads: those looking away from the solid
  for (const k in models) { const w = models[k](p, o), A = acc[k];
    for (const h of hours) {
      let num = 0, den = 0, snum = 0; for (let f = 0; f < 6; f++) { num += w[f] * F(p, f, 4 + h); snum += w[f] * lum(F(p, f, 1), F(p, f, 2), F(p, f, 3)); den += w[f] * (1 - F(p, f, 0)); }
      const Lsun = den > 1e-4 ? num / den : 0, Lsky = den > 1e-4 ? snum / den : 0;
      for (let f = 0; f < 6; f++) { const d = NRM[f][0] * o[0] + NRM[f][2] * o[2]; const isWall = (f === 0 || f === 1 || f === 4 || f === 5) && d > 0.5, isUp = f === 2; if (!isWall && !isUp) continue;
        const V = F(p, f, 0), traced = skyL[h] * (V + lum(F(p, f, 1), F(p, f, 2), F(p, f, 3))) + Math.PI * sunL[h] * F(p, f, 4 + h), model = skyL[h] * (V + (1 - V) * Lsky) + Math.PI * sunL[h] * (1 - V) * Lsun;
        const T = isWall ? A.wall : A.up; T[0] += model; T[1] += traced; T[2] += (model - traced) ** 2; T[3] += traced ** 2; (isWall ? A.r : A.ru).push(model / Math.max(traced, 1e-4)); }
    } }
}
console.log(tier, 'points in the air beside a solid:', count);
for (const k in models) { const A = acc[k]; console.log(k.padEnd(30), 'faces looking away from the solid: stored/traced', (A.wall[0] / A.wall[1]).toFixed(3), 'rms', (100 * Math.sqrt(A.wall[2] / A.wall[3])).toFixed(1) + ' %', '| faces looking up there:', (A.up[0] / A.up[1]).toFixed(3), 'rms', (100 * Math.sqrt(A.up[2] / A.up[3])).toFixed(1) + ' %', '| wall ratio p10/median/p90', [0.1, 0.5, 0.9].map((q) => A.r.sort((x, y) => x - y)[Math.floor(q * (A.r.length - 1))].toFixed(2)).join(' '), '| up', [0.1, 0.5, 0.9].map((q) => A.ru.sort((x, y) => x - y)[Math.floor(q * (A.ru.length - 1))].toFixed(2)).join(' ')); }
