import { TAU, brass, enamel, glass, ink, lit, metal, surface } from './model.js';

const iron = metal(0x414746, 0.56), steel = metal(0x9ba4a3), green = metal(0x255043, 0.54);
const rubber = 0x222325;
const papers = [surface(0xb95635, 0.44, 0.26), surface(0x2a4562, 0.45, 0.26), surface(0xe3ab38, 0.46, 0.25)];

export function dispenser(b, i = 0) {
  const paint = papers[i], c = b.close, f = b.fine;
  b.box(0, 0.038, 0, 0.433, 0.076, 0.39, iron);
  b.box(0, 0.212, 0, 0.29, 0.302, 0.257, enamel);
  b.box(0, 0.71, 0, 0.484, 0.727, 0.425, paint);
  b.box(0, 1.088, 0, 0.509, 0.06, 0.453, paint);
  c.box(0, 1.052, 0, 0.497, 0.026, 0.44, iron);
  c.box(0, 0.712, 0.22, 0.447, 0.554, 0.039, ink);
  c.panel(0, 0.723, 0.243, 0.358, 0.514, b.print('news' + i, 0.15, 0.14));
  c.panel(0, 0.725, 0.252, 0.401, 0.517, glass);
  c.box(0, 0.426, 0.24, 0.426, 0.042, 0.05, steel);
  c.box(0.105, 1.018, 0.225, 0.159, 0.076, 0.044, steel);
  f.box(0.106, 1.026, 0.251, 0.080, 0.023, 0.009, ink);
  for (const s of [-1, 1]) {
    f.box(s * 0.145, 0.886, 0.275, 0.018, 0.027, 0.05, steel);
    const side = c.at(0.245 * s, 0.711, 0, Math.PI / 2 * s);
    side.panel(0, 0, 0, 0.309, 0.461, b.print('news' + i, 0.1, 0.1));
    for (let k = 0; k < 3; k++) side.fine.box(0, -0.27 - k * 0.027, 0, 0.212, 0.011, 0.011, iron);
  }
  f.box(0, 0.886, 0.303, 0.318, 0.023, 0.027, steel);
  const rear = b.at(0, 0.764, -0.215, Math.PI);
  rear.panel(0, 0, 0, 0.318, 0.474, b.print('news' + i, 0.1, 0.13));
  for (let j = 0; j < 3; j++) rear.close.box(0, -0.29 - j * 0.027, 0, 0.335, 0.016, 0.011, iron);
}

export function meter(b) {
  b.round(0, 0.074, 0, 0.104, 0.148, iron, 8, 0.069);
  b.round(0, 0.612, 0, 0.044, 1.021, steel, 7);
  b.round(0, 1.067, 0, 0.086, 0.123, enamel, 7);
  b.box(0, 1.272, 0, 0.204, 0.355, 0.16, iron);
  b.box(0, 1.46, 0, 0.223, 0.047, 0.178, steel);
  b.close.box(0, 1.333, 0.086, 0.167, 0.135, 0.031, rubber);
  b.close.panel(0, 1.343, 0.104, 0.126, 0.069, lit(0x76a99c, 0.73, 0.05));
  b.close.box(0, 1.209, 0.089, 0.154, 0.076, 0.043, steel);
  b.fine.box(0, 1.219, 0.113, 0.094, 0.011, 0.012, ink);
  b.close.at(0, 1.292, -0.081, Math.PI).panel(0, 0, 0, 0.169, 0.271, b.print('parking', 0.16));
  for (const [s, color] of [[-1, 0x6abc53], [1, 0xf06a42]]) b.fine.box(s * 0.05, 1.281, 0.103, 0.023, 0.012, 0.007, color);
}

export function basket(b) {
  b.round(0, 0.428, 0, 0.263, 0.852, rubber, 10);
  for (const y of [0.049, 0.782]) b.round(0, y, 0, 0.304, 0.084, green, 12);
  b.round(0, 0.853, 0, 0.312, 0.073, iron, 12, 0.285);
  b.round(0, 0.94, 0, 0.284, 0.10, green, 12, 0.174);
  b.round(0, 0.991, 0, 0.139, 0.009, ink, 10);
  const n = b.desk ? 18 : 12;
  for (let i = 0; i < n; i++) {
    const p = b.close.at(0, 0, 0, TAU * i / n);
    p.box(0, 0.423, 0.272, 1.09 / n, 0.674, 0.039, green, 'frl');
  }
  b.close.round(0, 0.739, 0, 0.304, 0.028, brass, 12);
  for (const yaw of [0, Math.PI]) b.close.at(0, 0, 0, yaw).box(0, 0.59, 0.289, 0.146, 0.137, 0.033, brass);
}

export function treeGuard(b) {
  // Four raised outer bars, radial drains against the earth, an open, two-rail guard.
  b.box(0, 0.013, 0, 1.478, 0.025, 1.266, 0x483c32, 't');
  for (const s of [-1, 1]) {
    b.box(0, 0.041, s * 0.645, 1.602, 0.082, 0.089, iron, 'frblt');
    b.box(s * 0.756, 0.041, 0, 0.089, 0.082, 1.205, iron, 'frblt');
    for (const t of [-1, 1]) {
      const x = s * 0.703, z = t * 0.594;
      b.box(x, 0.331, z, 0.052, 0.662, 0.052, enamel);
      b.close.box(x, 0.647, z, 0.066, 0.058, 0.066, brass);
      b.close.box(x, 0.134, z, 0.078, 0.155, 0.078, enamel);
    }
    for (const y of [0.305, 0.584]) {
      b.box(0, y, s * 0.594, 1.41, 0.033, 0.031, enamel);
      b.box(s * 0.703, y, 0, 0.031, 0.033, 1.19, enamel);
    }
    if (b.desk) for (let i = 0; i < 3; i++) {
      const p = b.fine.at(0.39 * (i - 1), 0, s * 0.594);
      p.beam([-0.19, 0.30, 0], [0, 0.58, 0], 0.018, enamel);
      p.beam([0.19, 0.30, 0], [0, 0.58, 0], 0.018, enamel);
    }
  }
  for (let i = 0; i < 24; i++) b.fine.at(0, 0, 0, i * TAU / 24).box(0, 0.035, 0.486, 0.045, 0.024, 0.227, iron, 'frlt');
}
