// Small fittings shared by the hotel, offices, shops and square.
import { TAU, metal, brass, enamel, ink, lamp, surface, trim } from './model.js';

export const stone = surface(0xbcb4a6, 0.86);
const charcoal = metal(0x394647, 0.54);
const soil = 0x3b3326, leaf = [0x477249, 0x567b36, 0x819d4c, 0x284e33, 0x849952];
const blooms = [0xf49b75, 0xfbd5af, 0xd75b53, 0xffb94d];

export function picture(b, name, w, h, frame = brass, light = 0.5, edge = 0.046) {
  b.box(0, 0, 0, w, h, 0.075, frame);
  b.panel(0, 0, 0.041, w - edge * 2, h - edge * 2, b.print(name, light, light * 0.13));
}

// Bent leaves have a central fold and a dark root. The silhouettes use no alpha-tested cards.
export function plant(b, x, y, z, scale, seed, flowers = false) {
  const n = b.desk ? 17 : 10, f = b.fine;
  for (let i = 0; i < n; i++) {
    const a = i * 2.40 + seed, r = scale * (0.29 + 0.28 * Math.cos(3.31 * i + seed));
    const s = Math.sin(a), c = Math.cos(a), w = scale * (0.10 + 0.045 * Math.sin(1.93 * i));
    const h = scale * (0.78 + 0.23 * Math.cos(i * 2.8 + seed)) - r * 0.6;
    const pt = (k, v, d) => [x + r * s * k + w * c * d, y + h * v, z + r * c * k - w * s * d];
    const root = pt(0.15, -0.05, 0), end = pt(1, 0.86, 0), mid = pt(0.56, 1.01, 0);
    const color = leaf[(i + Math.floor(seed)) % leaf.length];
    for (const sign of [-1, 1]) {
      const edge = pt(0.62, 0.75, sign);
      const v = sign < 0 ? [root, mid, edge] : [root, edge, mid];
      const t = sign < 0 ? [mid, end, edge] : [mid, edge, end];
      b.face(v, color, [0.29, 0.86, 0.94]); b.face(t, color, 1.12);
      if (b.desk || i % 2 === 0) { b.face(v.reverse(), color, 0.68); b.face(t.reverse(), color, 0.76); }
    }
    if (flowers && i % 3 === 0) {
      const [u, v, d] = mid, k = scale * 0.085, col = blooms[i % 4];
      b.round(u, v, d, k * 0.53, k * 1.1, col, 5, k);
      if (b.desk) for (let j = 0; j < 5; j++) {
        const p = f.at(u, v + k * 0.5, d, j * TAU / 5);
        p.face([[0, 0, 0], [-k * 0.58, k * 0.55, k], [0, k * 0.95, 1.5 * k], [k * 0.58, k * 0.55, k]], col);
      }
    }
  }
}

export function urn(b, s = 1) {
  b.round(0, 0.065 * s, 0, 0.33 * s, 0.13 * s, enamel, 10);
  b.round(0, 0.395 * s, 0, 0.258 * s, 0.56 * s, charcoal, 10, 0.406 * s);
  b.round(0, 0.67 * s, 0, 0.429 * s, 0.062 * s, brass, 10);
  b.round(0, 0.704 * s, 0, 0.389 * s, 0.015 * s, soil, 10);
  if (b.desk) for (let i = 0; i < 10; i++) b.fine.at(0, 0, 0, i * TAU / 10).beam([0, 0.14 * s, 0.265 * s], [0, 0.661 * s, 0.407 * s], 0.017 * s, trim);
  plant(b.close, 0, 0.678 * s, 0, s * 1.02, 4);
  for (let i = 0; i < 4; i++) plant(b.close, 0.24 * s * Math.cos(i * 1.57), 0.69 * s, 0.24 * s * Math.sin(i * 1.57), s * 0.42, 3 + i, true);
}

export function flowerBox(b, w = 2.15) {
  b.box(0, 0.095, 0, w - 0.14, 0.19, 0.55, charcoal);
  b.box(0, 0.313, 0, w, 0.38, 0.72, stone);
  b.box(0, 0.507, 0, w + 0.036, 0.07, 0.758, 0xd1c5ab);
  b.box(0, 0.544, 0, w - 0.15, 0.014, 0.59, soil, 't');
  const n = Math.max(2, Math.floor(w / 0.43));
  for (let i = 0; i < n; i++) {
    const u = (i - (n - 1) / 2) * (w - 0.42) / (n - 1);
    plant(b.close, u, 0.53, -0.07, 0.61 + Math.sin(i * 4) * 0.12, i + 2, i % 2 === 0);
    if (b.desk) plant(b.fine, u - 0.08, 0.5, 0.18, 0.34, i + 7, true);
  }
  for (const d of [-0.363, 0.363]) b.close.box(0, 0.414, d, w, 0.024, 0.012, trim);
}

// A frosted lantern in a bronze cage with a bracket going into the wall at local Z = 0.
export function sconce(b) {
  b.box(0, 0, 0.045, 0.23, 0.75, 0.09, trim);
  b.box(0, 0.31, 0.187, 0.06, 0.064, 0.31, brass);
  b.box(0, 0, 0.33, 0.232, 0.51, 0.18, lamp);
  for (const s of [-1, 1]) {
    b.box(0, 0.27 * s, 0.33, 0.304, 0.06, 0.25, enamel);
    for (const t of [-1, 1]) b.close.box(0.116 * s, 0, 0.33 + t * 0.09, 0.026, 0.51, 0.026, brass);
  }
  b.fine.round(0, -0.344, 0.33, 0.016, 0.096, brass, 6, 0.041);
}

export function pendant(b, h) {
  b.box(0, -h * 0.5, 0, 0.026, h, 0.026, ink);
  b.round(0, -h, 0, 0.10, 0.16, brass, 8, 0.06);
  b.round(0, -h - 0.18, 0, 0.30, 0.25, trim, 10, 0.103, 't');
  b.round(0, -h - 0.31, 0, 0.255, 0.045, lamp, 10, 0.28, 'b');
  b.fine.round(0, -h - 0.311, 0, 0.308, 0.024, brass, 10);
}

export function bench(b) {
  const wood = 0xac6841;
  for (const s of [-1, 1]) {
    const x = 0.746 * s;
    for (const d of [-0.187, 0.187]) {
      b.box(x, 0.217, d, 0.058, 0.434, 0.07, enamel);
      b.close.box(x, 0.025, d, 0.11, 0.05, 0.124, charcoal);
    }
    b.box(x, 0.407, 0, 0.085, 0.072, 0.591, enamel);
    b.beam([x, 0.38, -0.21], [x, 0.928, -0.327], 0.052, enamel);
    b.beam([x, 0.44, 0.184], [x, 0.647, 0.214], 0.044, enamel);
    b.box(x, 0.666, -0.04, 0.076, 0.05, 0.525, trim);
  }
  for (let i = 0; i < 5; i++) b.box(0, 0.459, 0.236 - i * 0.118, 1.92, 0.049, 0.102, i % 2 ? wood : 0xb87446);
  for (let i = 0; i < 4; i++) {
    const y = 0.531 + i * 0.112, z = -0.215 - i * 0.024;
    b.box(0, y, z, 1.92, 0.094, 0.05, i % 2 ? 0xb27446 : wood);
    if (b.desk) for (const x of [-0.746, 0.746]) b.fine.box(x, y, z + 0.026, 0.019, 0.019, 0.008, brass);
  }
  b.close.box(0, 0.866, -0.252, 0.24, 0.056, 0.016, brass);
}
