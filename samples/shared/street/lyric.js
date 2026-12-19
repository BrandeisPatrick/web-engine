// A neighbourhood picture house on the last block before Peachtree. The doors, booth and
// poster cases fit between the existing upper floor and the edge of the walk.
import { brass, glass, ink, lamp, lit, metal, surface, trim } from './model.js';
import { picture, sconce } from './fixtures.js';

const red = surface(0x801d29, 0.32, 0.27), stone = 0xc3ab8b, pale = 0xe0cfad;
const black = metal(0x292e30, 0.4), neon = lit(0xff4b38, 1.84, 0.34);
const bulb = lit(0xffcb73, 2.65, 0.46);

function marquee(b) {
  const w = 8.371, z = 1.992;
  b.box(0, 3.493, 1.141, w, 1.033, 1.687, red);
  for (const [y, d, h, m] of [[2.94, 0.084, 0.086, black], [3.019, 0.112, 0.064, brass],
    [3.925, 0.131, 0.071, brass], [4.029, 0.181, 0.137, red], [4.121, 0.204, 0.049, brass]]) {
    b.box(0, y, (z + d) * 0.5, w + 2 * d, h, z + d, m);
  }
  picture(b.at(0, 3.48, z), 'marquee', 4.336, 0.886, black, 0.73);
  picture(b.at(0, 4.605, z - 0.184), 'lyric', 5.821, 1.093, brass, 1.064);
  for (const s of [-1, 1]) {
    b.beam([2.31 * s, 4.963, z - 0.239], [2.31 * s, 4.031, 0.236], 0.071, trim);
    b.beam([3.763 * s, 4.091, 1.817], [3.763 * s, 5.723, 0.149], 0.039, black);
    const side = b.at(4.19 * s, 3.455, 1.166, s * Math.PI / 2);
    side.panel(0, 0, 0.01, 1.614, 0.557, b.print('lyric', 1.032, 0.161));
    for (let i = 0; i < 3; i++) {
      const y = 3.246 + i * 0.23;
      b.box(3.14 * s, y, z + 0.017, i === 1 ? 1.866 : 1.543, 0.092, 0.06, brass);
      b.close.box(3.14 * s, y, z + 0.051, i === 1 ? 1.824 : 1.515, 0.045, 0.025, neon);
    }
    for (let i = 0; i < 11; i++) b.close.box(4.361 * s, 4.016, 0.281 + i * 0.177, 0.067, 0.064, 0.056, bulb);
  }
  b.box(0, 2.855, 1.134, 7.817, 0.089, 1.527, brass);
  for (let i = 0; i < 12; i++) {
    const p = b.close.at((i - 5.5) * 0.589, 2.791, 0.951);
    p.round(0, 0, 0, 0.099, 0.052, lamp, 8, 0.113, 'b');
    p.round(0, 0, 0.603, 0.099, 0.052, lamp, 8, 0.113, 'b');
  }
  for (let i = 0; i <= 45; i++) {
    const x = (i - 22.5) * 0.182;
    b.close.box(x, 4.021, z + 0.196, 0.058, 0.074, 0.07, bulb);
    b.fine.box(x, 2.941, z + 0.091, 0.047, 0.052, 0.057, bulb);
  }
}

function blade(b) {
  for (const y of [-1.38, 1.395]) {
    b.box(0, y, 0.572, 0.207, 0.153, 1.166, black);
    b.box(0, y, 0.186, 0.378, 0.472, 0.18, brass);
    b.close.beam([0, y - 0.442, 0.086], [0, y, 0.851], 0.044, trim);
  }
  b.box(0, 0, 1.232, 0.341, 3.975, 1.479, red);
  for (const s of [-1, 1]) {
    const p = b.at(0.164 * s, 0, 1.212, s * Math.PI / 2);
    picture(p, 'lyric-blade', 1.571, 3.737, brass, 1.51);
    b.box(0, 1.948 * s, 1.218, 0.448, 0.18, 1.667, brass);
    b.box(0, 2.091 * s, 1.218, 0.364, 0.132, 1.443, red);
    b.box(0, 2.204 * s, 1.218, 0.34, 0.127, 1.097, brass);
    b.box(s * 0.094, 0, 1.987, 0.047, 3.809, 0.041, neon);
    for (let i = 0; i <= 25; i++) p.close.box(-0.746, (i - 12.5) * 0.142, 0.054, 0.051, 0.056, 0.056, bulb);
  }
}

function booth(b) {
  const c = b.close, f = b.fine;
  b.box(0, 0.493, 0.735, 1.79, 1.026, 1.266, red);
  b.box(0, 1.79, 0.53, 1.773, 1.633, 0.211, black);
  b.box(0, 2.489, 0.731, 1.899, 0.611, 1.251, red);
  picture(b.at(0, 2.471, 1.356), 'tickets', 1.289, 0.619, brass, 1.167, 0.028);
  for (const y of [0.114, 0.869, 2.162, 2.778]) b.box(0, y, 0.746, 1.893, 0.074, 1.312, brass);
  b.box(0, 1.052, 0.824, 1.981, 0.088, 1.456, black);
  for (const x of [-0.856, -0.312, 0.312, 0.856]) b.box(x, 1.678, 1.297, 0.055, 1.218, 0.069, brass);
  for (const s of [-1, 1]) {
    b.at(s * 0.854, 1.609, 0.975, s * Math.PI / 2).panel(0, 0, 0, 0.661, 1.031, glass);
    c.box(s * 0.631, 1.149, 0.966, 0.297, 0.107, 0.137, brass);
    c.box(s * 0.631, 1.222, 0.966, 0.271, 0.047, 0.124, pale);
    c.panel(0.56 * s, 1.643, 0.638, 0.511, 0.68, b.print(s > 0 ? 'film0' : 'film1', 0.49));
    for (let i = 0; i < 7; i++) c.box((0.155 + i * 0.107) * s, 0.491, 1.369, 0.031, 0.63, 0.031, brass);
  }
  b.panel(0, 1.641, 1.297, 1.71, 1.071, glass);
  c.box(0, 1.173, 0.93, 0.392, 0.163, 0.281, ink);
  c.box(0, 1.257, 1.01, 0.304, 0.065, 0.169, brass);
  c.box(0, 1.101, 1.384, 0.436, 0.039, 0.341, brass);
  c.box(0, 1.121, 1.378, 0.363, 0.013, 0.275, ink);
  c.box(0, 1.68, 1.31, 0.232, 0.214, 0.029, brass);
  for (let i = -2; i <= 2; i++) f.box(0, 1.68 + i * 0.028, 1.328, 0.143 - i * i * 0.012, 0.012, 0.009, ink);
  c.box(0, 2.113, 0.918, 0.994, 0.059, 0.282, lamp);
}

export function theatre(b, w = 18.33) {
  b.box(0, 1.839, 0.149, w, 3.756, 0.446, black);
  b.box(0, 3.527, 0.351, w + 0.076, 0.373, 0.624, red);
  for (const y of [0.151, 3.301, 3.699]) b.box(0, y, 0.321, w + 0.162, 0.092, 0.783, brass);
  for (const s of [-1, 1]) {
    const p = b.at(s * 2.441, 0, 0.442);
    p.panel(0, 1.404, 0.11, 2.935, 2.819, b.print('curtain', 0.28));
    for (let k = -1; k <= 1; k++) {
      const d = p.at(0.943 * k, 0, 0.263);
      d.box(0, 0.171, 0, 0.941, 0.358, 0.075, trim);
      d.box(0, 2.431, 0, 0.941, 0.099, 0.077, brass);
      for (const x of [-0.447, 0.447]) d.box(x, 1.343, 0, 0.061, 2.686, 0.082, brass);
      d.panel(0, 1.488, -0.041, 0.888, 2.41, glass);
      d.close.box(0, 1.097, 0.07, 0.889, 0.058, 0.059, brass);
      d.close.box(0.302, 1.09, 0.117, 0.045, 0.371, 0.052, brass);
    }
    for (const x of [4.325, w / 2 - 0.383]) {
      const pier = b.at(x * s, 0, 0.424);
      pier.box(0, 1.852, 0, 0.757, 3.704, 0.755, stone);
      for (const y of [0.211, 3.538]) pier.box(0, y, 0, 0.788, 0.443, 0.812, trim);
      for (let i = -2; i <= 2; i++) pier.close.box(0.126 * i, 1.84, 0.369, 0.068, 2.973, 0.069, pale);
      sconce(pier.at(0, 2.084, 0.443));
    }
    for (let j = 0; j < 2; j++) {
      const frame = b.at((5.661 + 1.866 * j) * s, 1.722, 0.619);
      frame.box(0, 0, -0.116, 1.734, 2.615, 0.209, red);
      picture(frame, j === (s > 0 ? 0 : 1) ? 'film0' : 'film1', 1.505, 2.063, brass, 0.612);
      frame.close.panel(0, 0, 0.067, 1.438, 2.001, glass);
      frame.close.box(0, 1.108, 0.166, 1.498, 0.121, 0.358, trim);
      frame.close.box(0, 1.041, 0.159, 1.339, 0.022, 0.089, lamp);
    }
  }
  booth(b);
  marquee(b);
  blade(b.at(-4.343, 6.536, 0.101));
}
