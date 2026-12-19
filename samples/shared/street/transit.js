// Bike stands sit just inside the kerb on both tiers. +X follows the street. +Z faces traffic.
import { TAU, metal, enamel, ink, lamp, surface, lit } from './model.js';
import { picture } from './fixtures.js';

const steel = metal(0xb3c2c5), rubber = 0x202325, leather = 0x8b4830, orange = 0xf8a23f;
const frames = [surface(0xc3432b, 0.3, 0.3), surface(0x188381, 0.3, 0.36)];

function wheel(b, rear, paint) {
  const n = b.desk ? 24 : 16;
  const pt = (i, r, z) => [Math.cos(TAU * i / n) * r, Math.sin(TAU * i / n) * r, z];
  for (let i = 0; i < n; i++) {
    const a = (r, z) => pt(i, r, z), c = (r, z) => pt(i + 1, r, z);
    b.face([a(0.335, -0.024), c(0.335, -0.024), c(0.335, 0.024), a(0.335, 0.024)], rubber);
    b.close.face([a(0.276, 0.016), c(0.276, 0.016), c(0.276, -0.016), a(0.276, -0.016)], steel);
    if (i >= n * (rear ? 0.125 : 0.166) && i < n * (rear ? 0.5 : 0.416)) {
      b.close.face([a(0.369, -0.036), c(0.369, -0.036), c(0.369, 0.036), a(0.369, 0.036)], paint);
      for (const s of [1, -1]) {
        const d = s * 0.036;
        const lip = [a(0.369, d), c(0.369, d), c(0.352, d), a(0.352, d)];
        b.close.face(s === 1 ? lip : lip.reverse(), paint);
      }
    }
    for (const s of [1, -1]) {
      const d = 0.024 * s, inner = 0.016 * s;
      const tire = [a(0.335, d), c(0.335, d), c(0.295, d), a(0.295, d)];
      const rim = [a(0.295, d), c(0.295, d), c(0.276, inner), a(0.276, inner)];
      b.face(s === 1 ? tire : tire.reverse(), rubber);
      b.close.face(s === 1 ? rim : rim.reverse(), steel);
    }
    if (!(i % 2)) b.fine.beam([0, 0, (i % 4 ? 1 : -1) * 0.03], a(0.282, 0), 0.005, steel);
  }
  b.close.box(0, 0, 0, 0.054, 0.052, 0.148, steel);
  b.fine.box(0.2, 0, 0, 0.069, 0.027, 0.02, orange);
}

export function bicycle(b, i = 0) {
  const paint = frames[i], c = b.close, f = b.fine;
  // Arched steel stand. Only one bike per stand so both sides remain accessible.
  for (const s of [-1, 1]) {
    const x = s * 0.378;
    c.round(x, 0.023, -0.16, 0.092, 0.046, steel, 8);
    b.round(x, 0.353, -0.16, 0.031, 0.705, enamel, 7);
    b.beam([x, 0.69, -0.16], [x - s * 0.075, 0.77, -0.16], 0.054, enamel);
    c.round(x, 0.63, -0.16, 0.032, 0.048, orange, 7);
    wheel(b.at(0.544 * s, 0.335, 0), s < 0, paint);
    f.beam([-0.544, 0.335, s * 0.048], [-0.885, 0.468, s * 0.034], 0.013, steel);
    f.beam([0.544, 0.335, s * 0.048], [0.27, 0.578, s * 0.034], 0.011, steel);
  }
  b.box(0, 0.765, -0.16, 0.632, 0.055, 0.055, enamel);
  const crank = [-0.075, 0.32, 0], head = [0.396, 0.76, 0], seat = [-0.19, 0.755, 0];
  b.beam(crank, seat, 0.044, paint);
  b.beam(crank, head, 0.052, paint);
  b.beam(i === 0 ? seat : [-0.136, 0.54, 0], [0.371, 0.85, 0], 0.043, paint);
  b.beam([0.419, 0.689, 0], [0.354, 0.923, 0], 0.051, paint);
  b.beam([0.347, 0.963, 0], [0.409, 0.721, 0], 0.029, steel);
  b.beam([0.336, 0.953, 0], [0.444, 1.015, 0], 0.029, steel);
  b.beam(seat, [-0.23, 0.92, 0], 0.027, steel);
  // Stitched saddle. Join the rear cushion, waist and nose with a rolled edge.
  const rings = [[-0.359, 0.951, 0.049], [-0.33, 0.947, 0.094], [-0.27, 0.934, 0.092],
    [-0.181, 0.924, 0.036], [-0.094, 0.931, 0.027], [-0.076, 0.927, 0.013]]
    .map(([x, y, w]) => [[x, y + 0.01, 0], [x, y, w], [x, y - 0.036, w * 0.92],
      [x, y - 0.036, -w * 0.92], [x, y, -w]]);
  b.face(rings[0].slice().reverse(), leather);
  b.face(rings.at(-1), leather);
  for (let k = 1; k < rings.length; k++) for (let j = 0; j < 5; j++) {
    const a = rings[k - 1], v = rings[k], t = (j + 1) % 5;
    b.face([a[j], a[t], v[t], v[j]], leather);
  }
  b.box(0.438, 1.017, 0, 0.027, 0.027, 0.315, steel);
  for (const s of [-1, 1]) {
    const p = [-0.544, 0.335, 0.056 * s];
    b.beam(p, crank, 0.024, paint);
    b.beam(p, seat, 0.023, paint);
    b.beam([0.544, 0.335, 0.051 * s], [0.414, 0.713, 0.04 * s], 0.031, paint);
    b.beam([0.438, 1.017, 0.145 * s], [0.386, 1.058, 0.207 * s], 0.025, steel);
    b.box(0.366, 1.058, 0.24 * s, 0.042, 0.043, 0.132, leather);
    f.beam([0.394, 1.056, 0.176 * s], [0.427, 1.032, 0.285 * s], 0.013, steel);
    f.beam([0.422, 1.037, 0.208 * s], [0.512, 0.907, 0.103 * s], 0.008, rubber);
    f.beam([0.512, 0.907, 0.103 * s], [0.437, 0.66, 0.038 * s], 0.008, rubber);
    const x = -0.075 + s * 0.121, y = 0.32 - s * 0.082;
    c.beam([-0.075, 0.32, s * 0.081], [x, y, s * 0.084], 0.024, steel);
    c.box(x, y, s * 0.122, 0.079, 0.03, 0.11, ink);
    f.box(x, y, s * 0.18, 0.054, 0.014, 0.009, orange);
    f.beam([-0.544, 0.335 + s * 0.037, 0.072], [-0.075, 0.32 + s * 0.086, 0.072], 0.013, ink);
  }
  c.box(-0.075, 0.32, 0, 0.064, 0.064, 0.173, ink);
  for (let k = 0; k < 12; k++) {
    const at = (i, r) => [-0.075 + r * Math.cos(i * TAU / 12), 0.32 + r * Math.sin(i * TAU / 12), 0.072];
    f.face([at(k, 0.089), at(k + 1, 0.089), at(k + 1, 0.065), at(k, 0.065)], steel);
    if (!(k % 3)) f.beam(at(k, 0), at(k, 0.069), 0.014, steel);
  }
  c.box(-0.224, 0.852, 0, 0.071, 0.052, 0.086, lit(0xec3f25, 0.49));
  c.box(0.46, 0.839, 0, 0.106, 0.079, 0.072, enamel);
  c.box(0.519, 0.839, 0, 0.017, 0.062, 0.063, lamp);
  // A U-lock wraps the upper tube, the post and the crossbar.
  for (const y of [0.68, 0.817]) c.box(-0.2, y, -0.08, 0.023, 0.023, 0.289, ink);
  c.box(-0.2, 0.749, -0.221, 0.023, 0.148, 0.023, ink);
  c.box(-0.2, 0.749, 0.064, 0.042, 0.196, 0.043, orange);
  if (i === 1) {
    const basket = b.at(0.609, 0.773, 0);
    basket.box(0, 0, 0, 0.29, 0.023, 0.33, enamel);
    for (let k = 0; k <= 3; k++) {
      const p = basket.at(0, 0, 0, k * Math.PI / 2), w = k % 2 ? 0.33 : 0.29, d = 0.31 - w / 2;
      p.box(0, 0.204, d, w, 0.022, 0.025, enamel);
      for (let j = -3; j <= 3; j++) p.close.box(j * w / 6, 0.1, d, 0.013, 0.207, 0.013, enamel);
      p.fine.box(0, 0.093, d, w, 0.013, 0.014, enamel);
    }
  }
}

// The underlying street kit faces -Z. The added fittings face the street in our usual +Z frame.
export function shelter(b) {
  const c = b.close, f = b.fine;
  for (const s of [-1, 1]) {
    b.box(0, 2.71, 0.735 * s, 4.35, 0.177, 0.107, enamel);
    b.box(0, 2.644, 0.79 * s, 4.303, 0.034, 0.017, orange);
    b.box(s * 2.12, 2.71, 0, 0.119, 0.176, 1.42, enamel);
    b.box(s * 2.01, 1.369, 0.68, 0.075, 2.738, 0.076, enamel);
    c.box(2.008, s * 0.96 + 1.331, -0.02, 0.082, 0.051, 1.419, steel);
    c.box(-2.08, 1.25, -0.05 + s * 0.655, 0.186, 1.973, 0.038, enamel);
    c.box(-2.08, 1.25 + s * 0.96, -0.05, 0.188, 0.059, 1.34, enamel);
    c.beam([s * 2.01, 2.21, 0.68], [s * 2.01, 2.62, 0.161], 0.051, steel);
    b.box(0, 1.303 + 0.919 * s, -0.698, 3.99, 0.051, 0.056, enamel);
    for (const x of [-1.95, 1.95]) c.box(x, 0.081, s * 0.68, 0.159, 0.162, 0.157, steel);
  }
  for (const x of [-1.95, 0, 1.95]) {
    b.box(x, 1.331, -0.68, 0.096, 2.661, 0.095, enamel);
    c.beam([x, 2.22, -0.68], [x, 2.66, -0.19], 0.051, steel);
  }
  picture(b.at(1.438, 2.393, 0.685), 'bus', 0.985, 0.407, enamel, 1.08, 0.032);
  picture(c.at(1.2, 1.551, -0.602), 'map', 0.678, 0.959, steel, 0.31);
  for (let i = 0; i < 5; i++) c.box(-0.2, 0.492, -0.25 - i * 0.087, 1.797, 0.038, 0.075, 0xb97946);
  for (let i = 0; i < 3; i++) c.box(-0.2, 0.704 + i * 0.103, -0.611, 1.797, 0.09, 0.037, 0xb97946);
  for (const x of [-1.068, -0.2, 0.668]) {
    f.box(x, 0.588, -0.264, 0.035, 0.188, 0.035, steel);
    f.box(x, 0.67, -0.402, 0.037, 0.039, 0.316, steel);
  }
  for (let i = 0; i < 12; i++) c.box(0, 2.708, -0.591 + i * 0.109, 4.118, 0.056, 0.052, steel);
  b.box(0, 2.51, 0.05, 3.506, 0.066, 0.186, enamel);
  b.box(0, 2.466, 0.05, 3.28, 0.03, 0.129, lit(0xffecc4, 1.73));
  for (let i = -9; i <= 9; i++) f.box(i * 0.202, 1.106, -0.699, 0.135, 0.039, 0.022, orange);
}
