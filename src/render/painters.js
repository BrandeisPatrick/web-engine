// The texels of the big procedural textures a map's load paints whatever photo sets it has (TextureSets.js makes the
// textures of the first two, world/Water.js of the third): pure loops over noise.js, no three and no DOM, so
// world/load.worker.js can paint them while the page plans the city.
//   paintTexels(w, h, fn)   RGBA bytes, row by row: fn(x, y, out) -> [r, g, b] (0..255), out a reusable 3-array
//   PAINT[name]()           asphalt, ground (both 1024 px), water (its normal map, 512 px)
//   paint({ name })         { data }: the worker's job
import { mulberry32, pfbm, hash2 } from './noise.js';

export function paintTexels(W, H, fn) {
  const d = new Uint8ClampedArray(4 * W * H), out = [0, 0, 0]; // (clamped and rounded as a canvas's own pixels are)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 4;
    const v = fn(x, y, out) || out;
    d[o] = v[0]; d[o + 1] = v[1]; d[o + 2] = v[2]; d[o + 3] = 255;
  }
  return d;
}

/** Asphalt with aggregate, before its patch repairs and cracks. */
function asphalt(x, y, o) {
  const u = x / 1024, v = y / 1024;
  const big = pfbm(u, v, 4, 4, 1);
  const fine = hash2(x * 3 + 1, y * 7 + 3);
  const grain = pfbm(u, v, 64, 2, 5);
  let l = 46 + big * 22 + (fine - 0.5) * 26 + (grain - 0.5) * 14;
  if (fine > 0.985) l += 40; // light aggregate stones
  o[0] = l; o[1] = l * 1.0; o[2] = l * 1.02; return o;
}

/** Weathered ground with faint large slabs. */
function ground(x, y, o) {
  const u = x / 1024, v = y / 1024;
  const n = pfbm(u, v, 3, 5, 31);
  const f = hash2(x * 5, y * 11 + 1);
  const slabs = (x % 256 < 2 || y % 256 < 2) ? -30 : 0;
  const l = 118 + n * 40 + (f - 0.5) * 18 + slabs;
  o[0] = l * 1.0; o[1] = l * 0.98; o[2] = l * 0.93; return o;
}

/** A tileable water normal map: sum of integer-wavenumber waves biased to the +u direction (wind), S px. */
export function waterNormals(S) {
  const rnd = mulberry32(9071);
  const waves = [];
  for (let i = 0; i < 46; i++) {
    const mag = 2 + Math.floor(Math.pow(rnd(), 1.6) * 44);            // cycles per tile
    let ang = (rnd() - 0.5) * 2.2;                                     // +-63 deg around the wind
    if (rnd() < 0.18) ang += Math.PI;                                  // a little back-scatter
    let kx = Math.round(Math.cos(ang) * mag), ky = Math.round(Math.sin(ang) * mag);
    if (!kx && !ky) kx = 2;
    const km = Math.hypot(kx, ky);
    waves.push({ kx, ky, a: Math.pow(km, -1.18) * (0.75 + rnd() * 0.5), ph: rnd() * Math.PI * 2 });
  }
  const gx = new Float32Array(S * S), gy = new Float32Array(S * S);
  const TWO_PI = Math.PI * 2;
  for (const w of waves) {
    const ax = w.a * TWO_PI * w.kx, ay = w.a * TWO_PI * w.ky;
    // separable phase: sin(a+b) via row / column tables
    const cu = new Float32Array(S), su = new Float32Array(S), cv = new Float32Array(S), sv = new Float32Array(S);
    for (let i = 0; i < S; i++) { const t = (TWO_PI * w.kx * i) / S + w.ph; cu[i] = Math.cos(t); su[i] = Math.sin(t); }
    for (let j = 0; j < S; j++) { const t = (TWO_PI * w.ky * j) / S; cv[j] = Math.cos(t); sv[j] = Math.sin(t); }
    for (let j = 0; j < S; j++) {
      const c2 = cv[j], s2 = sv[j], row = j * S;
      for (let i = 0; i < S; i++) {
        const s = su[i] * c2 + cu[i] * s2; // sin(t1 + t2)
        gx[row + i] -= ax * s; gy[row + i] -= ay * s;
      }
    }
  }
  // normalise slope magnitude
  let m2 = 0;
  for (let i = 0; i < S * S; i++) m2 += gx[i] * gx[i] + gy[i] * gy[i];
  const k = 0.38 / Math.sqrt(m2 / (S * S));
  const data = new Uint8Array(S * S * 4);
  for (let i = 0; i < S * S; i++) {
    const x = gx[i] * k, y = gy[i] * k, l = Math.hypot(x, y, 1);
    data[i * 4] = (-x / l * 0.5 + 0.5) * 255; data[i * 4 + 1] = (-y / l * 0.5 + 0.5) * 255; data[i * 4 + 2] = (1 / l * 0.5 + 0.5) * 255; data[i * 4 + 3] = 255;
  }
  return data;
}

export const PAINT = {
  asphalt: () => paintTexels(1024, 1024, asphalt),
  ground: () => paintTexels(1024, 1024, ground),
  water: () => waterNormals(512),
};
/** @param {{ name: 'asphalt'|'ground'|'water' }} o */
export const paint = ({ name }) => ({ data: PAINT[name]() });
