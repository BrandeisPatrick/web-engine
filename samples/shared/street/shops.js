import { brass, cream, enamel, glass, ink, lamp, lit, metal, trim } from './model.js';
import { flowerBox, pendant, picture, sconce, stone, urn } from './fixtures.js';
import { windowDisplay } from './displays.js';

function awning(b, w, color, striped) {
  // Sloping canvas and valance cut from the same stripes. Make the reverse side visible under the shade.
  const n = striped ? (Math.ceil(w / 0.34) | 1) : 1;
  for (let i = 0; i < n; i++) {
    const x = (i / n - 0.5) * w, u = ((i + 1) / n - 0.5) * w, col = i % 2 ? cream : color;
    const p = [x, 2.734, 2.24], q = [u, 2.734, 2.24], r = [u, 3.274, 0.94], s = [x, 3.274, 0.94];
    b.face([p, q, r, s], col, [0.89, 0.89, 1, 1]); b.face([s, r, q, p], col, 0.62);
    const a = [x, 2.534, 2.24], d = [u, 2.534, 2.24];
    b.face([a, d, q, p], col); b.face([p, q, d, a], col, 0.58);
  }
  b.close.box(0, 2.54, 2.24, w, 0.041, 0.041, striped ? color : brass);
  b.close.box(0, 2.724, 2.19, w, 0.039, 0.043, trim);
  for (const s of [-1, 1]) {
    const x = s * (w / 2 - 0.036);
    b.close.beam([x, 2.597, 0.928], [x, 2.718, 2.19], 0.037, enamel);
    b.close.beam([x, 3.204, 0.961], [x, 2.703, 2.213], 0.043, enamel);
  }
}

function blade(b, id, color) {
  const pole = b.at(0, 4.31, 1);
  pole.box(0, 0, 0.807, 0.073, 0.073, 1.754, enamel);
  pole.close.beam([0, -0.614, 0], [0, 0, 0.657], 0.053, trim);
  pole.round(0, 0.014, 1.67, 0.075, 0.132, brass, 8, 0.035);
  for (const d of [0.825, 1.44]) pole.close.box(0, -0.111, d, 0.04, 0.211, 0.04, brass);
  const board = pole.at(0, -1.007, 1.135, Math.PI / 2);
  board.box(0, 0, 0, 0.865, 1.688, 0.174, color);
  for (const a of [0, Math.PI]) picture(board.at(0, 0, 0.091 * Math.cos(a), a), id + '-blade', 0.849, 1.67, brass, 1.42, 0.026);
}

function doorway(b, color, entry) {
  b.box(0, 1.472, 0.281, 2.626, 2.955, 0.299, b.print(entry ? 'hotelDoors' : 'curtain', 0.41, 0.047));
  b.box(0, 0.033, 0.688, 2.627, 0.066, 0.742, stone);
  b.box(0, 0.016, 1.423, 2.31, 0.032, 0.791, color);
  for (const x of [-1.16, 0, 1.16]) b.box(x, 1.347, 0.809, 0.083, 2.604, 0.126, enamel);
  for (const s of [-1, 1]) {
    b.panel(0.58 * s, 1.344, 0.827, 1.13, 2.54, glass);
    b.box(0.58 * s, 0.223, 0.868, 1.087, 0.32, 0.061, brass);
    b.box(0.58 * s, 1.054, 0.866, 1.093, 0.07, 0.056, enamel);
    b.close.round(s * 0.171, 1.183, 0.966, 0.026, 0.857, brass, 7);
    for (const y of [0.81, 1.54]) b.fine.box(s * 0.171, y, 0.911, 0.041, 0.041, 0.14, brass);
    b.box(s * 1.255, 1.586, 0.686, 0.138, 3.176, 0.634, color);
  }
  b.box(0, 2.627, 0.855, 2.62, 0.119, 0.256, brass);
  b.box(0, 2.923, 0.653, 2.53, 0.513, 0.554, enamel);
  b.close.box(0, 2.696, 0.968, 2.236, 0.045, 0.044, lamp);
  if (!entry) {
    for (const s of [-1, 1]) b.close.beam([-0.58, 2.614, 0.91], [-0.58 + 0.264 * s, 2.028, 0.908], 0.009, trim);
    picture(b.close.at(-0.58, 1.907, 0.913), 'open', 0.661, 0.264, enamel, 1.78, 0.017);
    picture(b.close.at(0.58, 1.525, 0.897), 'hours', 0.652, 0.164, trim, 0.27, 0.012);
  }
}

function display(b, w, kind, i, color) {
  b.box(0, 0.076, 0.44, w, 0.601, 0.995, color, 'frlt');
  b.box(0, 0.376, 0.903, w, 0.075, 0.23, brass, 'frlt');
  b.box(0, 1.613, 0.113, w, 2.455, 0.266, ink);
  windowDisplay(b, w, kind, i, color);
  b.close.panel(0, 1.633, 0.887, w, 2.455, glass);
  b.box(0, 2.473, 0.889, w, 0.057, 0.099, enamel);
  if (w > 3.74) b.close.box(0, 1.61, 0.894, 0.056, 2.455, 0.097, enamel);
  if (kind === 'tap' || kind === 'coffee') pendant(b.close.at((i % 2 ? -1 : 1) * w * 0.28, 2.96, 0.605), 0.574);
  b.box(0, 2.914, 0.568, w, 0.137, 0.719, ink, 'fu');
  b.close.box(0, 2.827, 0.711, w - 0.122, 0.037, 0.065, lamp);
}

function portico(b, w) {
  b.box(0, 1.976, 0.306, w, 4.06, 0.633, 0x796f62, 'frlt');
  const patina = metal(0x466953, 0.55);
  for (const s of [-1, 1]) {
    const p = b.at(s * w * 0.244, 0, 0.64);
    p.box(0, 1.808, 0, w * 0.35, 3.274, 0.09, patina);
    p.panel(0, 1.84, 0.052, w * 0.32, 2.884, p.print('curtain', 0.29, 0.034));
    for (let k = -2; k <= 2; k++) p.box(k * w * 0.054, 1.85, 0.142, 0.058, 3.126, 0.165, trim);
    for (const y of [0.664, 2.62]) p.box(0, y, 0.174, w * 0.329, 0.067, 0.112, brass);
    for (const x of [w * 0.447, 1.647]) {
      const pier = b.at(s * x, 0, 0.771);
      pier.box(0, 2.016, 0, 0.65, 4.141, 0.994, stone);
      for (const y of [0.283, 3.71]) pier.box(0, y, 0, 0.812, 0.624, 1.16, 0xa09684);
      for (const y of [0.606, 3.39]) pier.box(0, y, 0, 0.95, 0.142, 1.24, brass);
      for (let k = -2; k <= 2; k++) pier.close.box(k * 0.123, 1.951, 0.504, 0.055, 2.579, 0.045, 0x928a7c);
    }
    sconce(b.close.at(s * 1.647, 2.109, 1.296));
    flowerBox(b.close.at(s * w * 0.266, 0, 1.151), 3.49);
    picture(b.at(s * w * 0.315, 1.662, 0.913), s < 0 ? 'map' : 'concert', 0.983, 1.321, trim, 0.4);
  }
  b.box(0, 3.971, 0.71, w + 0.1, 0.274, 1.442, stone);
  b.box(0, 3.158, 1.64, 5.183, 0.436, 2.251, patina);
  for (const y of [2.94, 3.381]) b.box(0, y, 1.64, 5.29, 0.065, 2.315, brass);
  for (const s of [-1, 1]) b.beam([s * 2.29, 3.386, 2.623], [s * 2.29, 3.963, 0.66], 0.049, brass);
  b.panel(0, 3.163, 2.773, 4.031, 0.4, b.print('canopy', 1.26, 0.14));
  b.box(0, 2.938, 1.868, 3.241, 0.059, 1.234, lamp);
  doorway(b, 0x1b2f52, true);
}

export function shop(b, w, id, kind, color) {
  if (kind === 'entry') return portico(b, w);
  const pastel = kind === 'scoop' || kind === 'donut', painted = pastel ? cream : color;
  const n = w > 20 ? 3 : w > 15 ? 2 : 1;
  const bay = (w * 0.5 - 1.52) / n;
  b.box(0, 3.336, 0.426, w, 1.092, 1.081, painted, 'frltu');
  b.box(0, 3.911, 0.503, w + 0.073, 0.175, 1.213, kind === 'book' ? 0x16443f : trim);
  b.box(0, 3.768, 0.888, w, 0.074, 0.348, brass);
  b.box(0, 2.867, 0.943, w, 0.096, 0.184, brass);
  for (const s of [-1, 1]) {
    for (let i = 0; i <= n; i++) {
      const x = s * (1.407 + bay * i), post = b.at(x, 0, 0);
      post.box(0, 1.481, 0.402, 0.212, 3.061, 1.163, painted);
      post.box(0, 0.194, 0.493, 0.232, 0.804, 1.056, enamel);
      post.close.box(0, 1.68, 0.989, 0.049, 2.173, 0.043, brass);
      if (i < n) display(post.at(s * bay / 2, 0, 0), bay - 0.19, kind, i + (s > 0 ? 1 : 0), color);
    }
    const side = (w * 0.5 + 1.407) * 0.5;
    if (kind === 'tap') {
      for (let j = 1; j <= n; j++) sconce(b.close.at(s * (1.407 + j * bay), 2.17, 1.014));
      b.box(s * side, 3.08, 1.25, n * bay, 0.198, 0.989, enamel);
      b.close.box(s * side, 3.044, 1.751, n * bay - 0.069, 0.045, 0.042, lit(0xffa542, 1.69));
    } else if (n > 1) {
      for (let j = 0; j < n; j++) {
        if (j) awning(b.at(s * (1.407 + (j + 0.5) * bay), 0, 0), bay - 0.106, color, kind !== 'book');
      }
    }
    if (kind === 'book' || id === 'PORCHLIGHT') urn(b.close.at(s * 1.795, 0, 1.457), 0.844);
  }
  doorway(b, painted, false);
  if (n === 1) awning(b.at(-0.373, -0.061, 0), w - 1.249, color, true);
  const band = n === 1 ? 0.62 : 0.893, y = n === 1 ? 3.55 : 3.337;
  // A projecting two-sided blade is what reads first on the approach.
  blade(b.at(w * 0.5 - 0.542, 0, 0), id, color);
  picture(b.at(0, y, 1.106), id, band * 6.55, band, pastel ? enamel : brass, pastel ? 0.81 : 1.33, 0.036);
  for (const x of [-1.39, 1.39]) b.close.box(x, 3.668, 1.019, 0.079, 0.082, 0.136, enamel);
}
