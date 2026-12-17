// Copperpot's patio. The table, cups, folded steel chairs and umbrella make one reusable model.
import { brass, cream, enamel, ink, TAU } from './model.js';
import { picture } from './fixtures.js';

export function cup(b, x, y, z, paper = false) {
  const h = paper ? 0.145 : 0.093;
  b.round(x, y + h / 2, z, 0.044, h, cream, 8, 0.057);
  if (paper) {
    b.round(x, y + 0.073, z, 0.053, 0.062, 0xb3683b, 8, 0.057);
    b.round(x, y + h, z, 0.061, 0.013, ink, 8);
  } else {
    b.round(x, y + h + 0.003, z, 0.049, 0.004, 0x49271c, 8);
    b.box(x + 0.077, y + 0.056, z, 0.013, 0.056, 0.014, cream);
    for (const t of [0.028, 0.082]) b.box(x + 0.063, y + t, z, 0.035, 0.013, 0.014, cream);
  }
}

function chair(b) {
  for (const x of [-0.185, 0.185]) {
    b.beam([x, 0, 0.24], [x, 0.84, -0.28], 0.027, enamel);
    b.beam([x, 0, -0.21], [x, 0.438, 0.176], 0.027, enamel);
    b.fine.box(x, 0.256, 0.068, 0.042, 0.041, 0.032, brass);
    b.box(x, 0.423, -0.016, 0.031, 0.034, 0.396, enamel);
  }
  b.beam([-0.19, 0.098, -0.121], [0.19, 0.098, -0.121], 0.018, enamel);
  for (let i = 0; i < 4; i++) b.box(0, 0.45, i * 0.10 - 0.163, 0.45, 0.022, 0.088, 0xb57240);
  for (const j of [0, 1]) b.box(0, 0.70 + j * 0.101, -0.17 - j * 0.06, 0.465, 0.087, 0.032, 0xba7847);
}

function shade(b) {
  b.round(0, 1.38, 0, 0.027, 2.76, brass, 8);
  b.round(0, 2.78, 0, 0.077, 0.13, brass, 8, 0.052);
  for (let i = 0; i < 10; i++) {
    const p = (a) => [Math.sin(a * TAU / 10) * 1.26, 2.32, Math.cos(a * TAU / 10) * 1.26];
    const l = p(i), r = p(i + 1), c = [0, 2.75, 0], col = i % 2 === 0 ? 0xb24c27 : 0xffe2b2;
    b.face([l, r, c], col); b.face([c, r, l], col, 0.68);
    const ll = [l[0], 2.20, l[2]], rr = [r[0], 2.20, r[2]];
    b.face([ll, rr, r, l], col); b.face([ll, l, r, rr], col, 0.67);
    b.fine.beam([0, 2.71, 0], [l[0], 2.306, l[2]], 0.022, enamel);
    b.fine.beam([0, 2.21, 0], [l[0] * 0.55, 2.49, l[2] * 0.55], 0.014, brass);
  }
}

export function patio(b, umbrella) {
  b.round(0, 0.035, 0, 0.29, 0.07, enamel, 10, 0.19);
  b.round(0, 0.397, 0, 0.058, 0.67, enamel, 8, 0.043);
  b.round(0, 0.724, 0, 0.47, 0.057, brass, 14, 0.47, 'tb');
  b.round(0, 0.756, 0, 0.453, 0.01, 0xedd8b6, 14);
  for (const s of [-1, 1]) {
    chair(b.close.at(s * 0.756, 0, 0, -s * (Math.PI / 2 + 0.12)));
    b.fine.round(0.255 * s, 0.769, -0.09 * s, 0.115, 0.012, cream, 10);
    cup(b.fine, 0.255 * s, 0.778, -0.09 * s);
  }
  if (umbrella) shade(b);
}

export function sandwichBoard(b) {
  for (const x of [-0.32, 0.32]) for (const s of [-1, 1]) {
    b.beam([x, 0, 0.35 * s], [x, 1.32, 0], 0.045, 0x885539);
  }
  b.box(0, 1.306, 0, 0.725, 0.059, 0.07, brass);
  for (const a of [0, Math.PI]) {
    const p = b.at(0, 0, 0, a);
    p.box(0, 0.325, 0.243, 0.63, 0.05, 0.064, 0x885539);
    picture(p.at(0, 0.782, 0.14), 'menu', 0.55, 0.961, 0xb78050, 0.14, 0.025);
  }
}
