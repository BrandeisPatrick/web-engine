// Window displays have a painted back, then freestanding stock in front. Keep tiny merchandise in
// the last layer. Much of a window's character has to hold up from the other side of the street.
import { brass, cream, enamel, glass, ink, lamp, lit, metal } from './model.js';
import { plant } from './fixtures.js';
import { cup } from './cafe.js';

const china = 0xefdfbc, oak = 0x9d5733, chrome = metal(0xcdc7b4);
const books = [0x93483e, 0x436159, 0xc6873d, 0xf0c693, 0x496674, 0xe1b15c, 0x843c49];
const scoops = [0xe5a658, 0xe2878f, 0x84533d, 0xffde9c, 0xbdb880, 0x966156];

function espresso(b, accent) {
  // Enamel machine with a pair of group heads, steel trays, cup rail and a grinder.
  b.box(0, 0.22, 0, 0.85, 0.44, 0.16, accent);
  b.box(0, 0.035, 0.083, 0.91, 0.07, 0.38, chrome);
  b.box(0, 0.4, 0.088, 0.925, 0.18, 0.358, accent);
  for (const s of [-1, 1]) {
    b.box(s * 0.419, 0.19, 0.083, 0.069, 0.26, 0.36, accent);
    b.round(s * 0.185, 0.27, 0.172, 0.064, 0.09, chrome, 7);
    b.fine.beam([s * 0.17, 0.263, 0.21], [s * 0.233, 0.24, 0.345], 0.029, ink);
    cup(b.fine, s * 0.185, 0.07, 0.175);
  }
  for (let k = -2; k <= 2; k++) {
    b.fine.box(k * 0.117, 0.41, 0.273, 0.042, 0.025, 0.018, k === 1 ? lamp : chrome);
    cup(b.fine, k * 0.154, 0.49, 0.078);
  }
  b.box(0.619, 0.187, 0.089, 0.225, 0.374, 0.246, enamel);
  b.round(0.619, 0.493, 0.089, 0.087, 0.246, 0x623b25, 7, 0.148);
  b.round(0.619, 0.628, 0.089, 0.153, 0.03, chrome, 7);
}

function displayCase(b, frozen) {
  b.box(0, 0.032, 0, 1.6, 0.064, 0.45, frozen ? china : oak);
  b.panel(0, 0.282, 0.226, 1.56, 0.47, glass);
  for (const s of [-1, 1]) b.box(s * 0.782, 0.288, 0.199, 0.029, 0.486, 0.036, brass);
  b.box(0, 0.544, 0, 1.616, 0.062, 0.46, chrome);
  for (let i = 0; i < 2; i++) {
    const f = b.at(0, 0.072 + i * 0.226, 0);
    f.box(0, 0, 0, 1.516, 0.022, 0.401, chrome);
    f.box(0, 0.197, 0.166, 1.521, 0.021, 0.024, lamp);
    for (let j = 0; j < 6; j++) {
      const x = 0.241 * (j - 2.5), col = scoops[(j + i * 3) % 6];
      if (frozen) {
        f.box(x, 0.05, 0, 0.212, 0.093, 0.314, china);
        f.fine.round(x, 0.111, 0.026, 0.105, 0.066, col, 7, 0.07);
      } else {
        f.round(x, 0.057, 0.07, 0.072, 0.082, 0xc17f46, 7, 0.091);
        f.round(x, 0.11, 0.07, 0.097, 0.04, col, 7, 0.076);
        f.fine.round(x, 0.131, 0.07, 0.023, 0.004, 0x643e2c, 6);
      }
    }
  }
}

function taps(b) {
  for (let j = -2; j <= 2; j++) {
    const x = j * 0.203;
    b.round(x, 0.187, 0, 0.045, 0.374, brass, 6);
    b.box(x, 0.339, 0.072, 0.065, 0.075, 0.151, chrome);
    b.round(x, 0.273, 0.125, 0.021, 0.078, chrome, 6);
    b.round(x, 0.473, 0.104, 0.022, 0.23, books[2 + j], 6, 0.052);
    b.fine.box(x, 0.523, 0.157, 0.056, 0.055, 0.006, cream);
  }
  b.box(0, 0.036, 0, 1.252, 0.072, 0.288, brass);
}

function bookStack(b, row) {
  for (let k = 0; k < 9; k++) {
    const x = (k - 4) * 0.093, h = 0.247 + ((row + k * 7) % 5) * 0.026;
    b.box(x, h * 0.5, 0, 0.091, h, 0.213, books[(row * 3 + k) % 7], 'frlt');
    b.fine.panel(x, h - 0.059, 0.109, 0.066, 0.026, cream);
    b.fine.panel(x, 0.033, 0.109, 0.066, 0.01, brass);
  }
}

export function bookCart(b) {
  for (const x of [-0.54, 0.54]) {
    b.box(x, 0.586, 0, 0.071, 1.17, 0.37, oak);
    b.box(x, 1.189, 0, 0.084, 0.044, 0.4, brass);
  }
  for (let i = 0; i < 3; i++) {
    const y = 0.145 + 0.429 * i;
    b.box(0, y, 0, 1.05, 0.051, 0.35, oak);
    b.box(0, y + 0.054, 0.155, 1.05, 0.06, 0.035, brass);
    bookStack(b.at(0, y + 0.027, 0), i);
  }
}

export function windowDisplay(b, w, kind, index, color) {
  const bar = kind === 'tap', sweet = kind === 'scoop' || kind === 'donut';
  const back = (tile, y = 1.61, h = 2.51, k = 0.63) => b.panel(0, y, 0.274, w, h, b.print(tile, k, 0.12), [0.47, 0.47, 0.85, 0.85]);
  if (kind === 'book') {
    back('books');
    for (let j = 0; j < 5; j++) {
      const y = 0.405 + j * 0.492;
      b.close.box(0, y, 0.36, w, 0.053, 0.169, oak, 'ftu');
      if (j < 3) bookStack(b.close.at((j % 2 ? 0.22 : -0.21) * w, y + 0.029, 0.526), j + index);
    }
    b.close.box(0, 0.416, 0.614, w, 0.071, 0.342, oak);
    b.close.box(0, 0.84, 0.617, w, 0.058, 0.334, oak);
    b.close.box(0, 1.333, 0.617, w, 0.058, 0.334, oak);
    if (index % 2) {
      const p = b.close.at(0.204 * w, 1.36, 0.624);
      p.round(0, 0.096, 0, 0.114, 0.194, cream, 7, 0.151);
      plant(p.fine, 0, 0.186, 0, 0.39, index);
    }
    return;
  }
  if (bar) {
    back('bar', 1.936, 1.627);
    for (const y of [1.263, 2.031]) b.close.box(0, y, 0.334, w, 0.052, 0.126, 0x794729);
  } else if (sweet) {
    back('curtain', 1.63, 2.49, 0.31);
    if (index % 2) backPanel(b, 'flavours', w * 0.82, 2.04, 0.881);
    else {
      for (const s of [-1, 1]) {
        const p = b.close.at(s * w * 0.289, 1.036, 0.497);
        p.round(0, 0.133, 0, 0.145, 0.265, 0xb25938, 7, 0.189);
        plant(p, 0, 0.269, 0, 0.526, index + 3 + s, true);
      }
      backPanel(b, kind === 'scoop' ? 'SCOOP STREET' : 'GLAZEWORKS', w * 0.77, 2.057, 0.597);
    }
  } else if (index % 2) back('coffee');
  else {
    back('wood', 1.61, 2.5, 0.47);
    const rack = b.close;
    for (const y of [1.625, 2.087]) {
      rack.box(0, y, 0.39, w * 0.88, 0.056, 0.242, oak);
      rack.box(0, y - 0.031, 0.46, w * 0.85, 0.019, 0.03, lamp);
      for (let j = -3; j <= 3; j++) {
        const x = j * 0.106 * w;
        rack.box(x, y + 0.181, 0.39, 0.164, 0.305, 0.149, j % 2 ? 0x96603a : color);
        rack.panel(x, y + 0.179, 0.468, 0.119, 0.112, cream);
        rack.fine.panel(x, y + 0.184, 0.474, 0.08, 0.026, oak);
      }
    }
  }
  b.box(0, 0.667, 0.466, w, 0.646, 0.481, sweet ? china : b.print('wood', 0.14), 'f');
  b.box(0, 0.991, 0.501, w, 0.084, 0.596, bar ? oak : cream);
  b.close.box(0, 0.919, 0.711, w, 0.028, 0.024, lit(0xffc577, 1.3));
  const f = b.close.at(0, 1.036, 0.537);
  if (bar) taps(f);
  else if (sweet || index % 2) displayCase(f, kind === 'scoop');
  else espresso(f, color);
}

function backPanel(b, name, w, y, h) {
  b.box(0, y, 0.346, w, h, 0.076, brass);
  b.panel(0, y, 0.387, w - 0.051, h - 0.044, b.print(name, 0.68, 0.15));
}
