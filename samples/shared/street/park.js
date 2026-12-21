import { TAU, brass, enamel, lamp, lit, metal, trim } from './model.js';
import { picture, plant, stone } from './fixtures.js';

const green = metal(0x27463e, 0.55), granite = 0x827a6d, sand = 0xd8c6a4;

export function rail(b) {
  b.box(0, 0.138, 0, 2.593, 0.298, 0.398, granite, 'frblt');
  b.box(0, 0.313, 0, 2.596, 0.086, 0.45, stone, 'frblt');
  for (const y of [0.478, 1.01, 1.16]) b.box(0, y, 0, 2.6, 0.044, 0.068, green);
  for (let k = -6; k <= 6; k++) {
    const x = k / 5;
    b.box(x, 0.829, 0, 0.037, 0.98, 0.038, enamel, 'frbl');
    b.close.round(x, 1.312, 0, 0.063, 0.148, k % 3 ? green : brass, 4, 0.009);
    if (b.desk) b.fine.box(x, 1.224, 0, 0.068, 0.068, 0.066, green);
  }
  for (const x of [-1.303, 1.303]) b.box(x, 0.793, 0, 0.074, 0.948, 0.081, green);
  for (let i = 0; i < 6; i++) {
    const x = -1.09 + 0.43 * i;
    plant(b.close, x, 0.014, 0.401, 0.604 + 0.18 * Math.sin(i * 3.562), i, true);
  }
}

export function lampPier(b) {
  b.box(0, 0.17, 0, 0.884, 0.421, 0.884, granite);
  b.box(0, 0.394, 0, 0.804, 0.11, 0.804, sand);
  b.box(0, 0.927, 0, 0.69, 1.042, 0.69, stone);
  for (const y of [0.692, 0.963, 1.245]) b.close.box(0, y, 0, 0.701, 0.017, 0.701, granite);
  b.box(0, 1.455, 0, 0.783, 0.127, 0.783, granite);
  b.box(0, 1.544, 0, 0.912, 0.119, 0.912, sand);
  b.round(0, 1.716, 0, 0.32, 0.271, green, 8, 0.165);
  b.round(0, 1.887, 0, 0.242, 0.108, brass, 8);
  b.round(0, 2.363, 0, 0.201, 0.861, lit(0xffdfaa, 1.27, 0.27), 8, 0.326);
  for (let k = 0; k < 8; k++) {
    const p = b.close.at(0, 0, 0, TAU * k / 8);
    p.beam([0, 1.91, 0.203], [0, 2.787, 0.333], 0.035, enamel);
  }
  b.round(0, 2.719, 0, 0.337, 0.039, trim, 8);
  b.round(0, 2.816, 0, 0.397, 0.069, enamel, 8, 0.392, 'tb');
  b.round(0, 3.018, 0, 0.39, 0.339, green, 8, 0.08);
  b.round(0, 3.223, 0, 0.076, 0.134, brass, 8, 0.035);
}

export function nameplate(b) {
  b.box(0, 0.146, 0, 5.344, 0.349, 0.749, granite);
  b.box(0, 1.02, 0, 5.15, 1.463, 0.562, stone);
  b.box(0, 1.794, 0, 5.329, 0.139, 0.703, sand);
  b.box(0, 1.911, 0, 5.214, 0.094, 0.587, green);
  for (const angle of [0, Math.PI]) {
    const p = b.at(0, 0, 0, angle);
    picture(p.at(0, 1.079, 0.316), 'park', 4.81, 1.183, brass, 0.873, 0.048);
    for (const x of [-2.313, 2.313]) for (const y of [0.592, 1.564]) p.fine.box(x, y, 0.369, 0.033, 0.033, 0.028, brass);
  }
  // A low bed under the inscription. Cut stone blocks stop well below the lettering.
  b.box(0, 0.124, 0.641, 5.36, 0.241, 0.618, 0x402f22);
  for (let i = -5; i <= 5; i++) {
    const x = 0.48 * i;
    b.box(x, 0.148, 0.945, 0.469, 0.306, 0.162, i % 2 ? 0xa3957f : stone);
    plant(b.close, x, 0.225, 0.631, i % 2 ? 0.392 : 0.291, i + 10, true);
  }
}

export function notice(b) {
  for (const s of [-1, 1]) {
    b.box(s * 1.155, 1.25, 0, 0.123, 2.552, 0.151, green);
    b.box(s * 1.155, 0.172, 0, 0.274, 0.375, 0.274, granite);
    b.round(s * 1.155, 2.579, 0, 0.108, 0.154, brass, 6, 0.047);
  }
  b.box(0, 1.563, 0, 2.344, 1.538, 0.127, enamel);
  for (const yaw of [0, Math.PI]) {
    const p = b.at(0, 1.563, 0.081 * Math.cos(yaw), yaw);
    picture(p.at(-0.533, 0, 0), 'concert', 1.042, 1.416, trim, 0.644);
    picture(p.at(0.533, 0, 0), 'map', 1.042, 1.416, trim, 0.483);
  }
  b.box(0, 2.382, 0, 2.719, 0.167, 0.65, green);
  b.close.box(0, 2.395, 0, 2.76, 0.038, 0.67, brass);
  b.box(0, 2.286, 0, 2.118, 0.034, 0.349, lamp);
}

export function plaza(b) {
  // The walk meets the existing elevated sidewalk at the front edge, with a shallow roll to grade.
  b.box(0, -0.062, 0.869, 6.3, 0.198, 8.381, 0x9d8e78);
  b.box(0, 0.092, 4.537, 6.31, 0.148, 1.387, granite);
  b.box(0, 0.136, 4.995, 6.31, 0.085, 0.691, stone);
  const tones = [0xc9bba6, 0xc4b49e, 0xd1c2ad, 0xb6a994];
  for (let j = 0; j < 11; j++) {
    const z = 4.31 - 0.686 * j, first = j === 0, h = first ? 0.177 : 0.053;
    for (let i = -4; i <= 4; i++) {
      const x = i * 0.7;
      const material = Math.abs(i) === 4 ? 0xb07054 : tones[(i * 67 + j * 37 + i * j * 13 + 5000) % 4];
      const y0 = j < 2 ? 0.177 : 0.053, y1 = first ? h : 0.053;
      b.close.face([[x - 0.343, y0, z + 0.337], [x + 0.343, y0, z + 0.337], [x + 0.343, y1, z - 0.337], [x - 0.343, y1, z - 0.337]], material);
    }
  }
  for (const x of [-3.18, 3.18]) b.box(x, 0.034, -0.289, 0.128, 0.136, 5.991, stone);
  for (const x of [-3.52, 3.52]) {
    // Rose borders stop behind the gate piers, clear of the open walk.
    b.box(x, 0.101, -0.267, 0.625, 0.209, 5.724, 0x5e4c32);
    for (const dx of [-0.33, 0.33]) b.box(x + dx, 0.134, -0.267, 0.097, 0.277, 5.869, stone);
    for (const z of [-3.19, 2.63]) b.box(x, 0.123, z, 0.752, 0.275, 0.084, stone);
    for (let i = 0; i < 12; i++) plant(b.close, x, 0.188, -2.91 + i * 0.479, 0.575 + 0.118 * Math.sin(i * 1.41), i, i % 3 !== 2);
  }
  for (const r of [2.218, 2.416]) for (let k = 0; k < 28; k++) {
    const p = b.close.at(0, 0.062, 0, TAU * k / 28);
    const a = Math.tan(Math.PI / 28) * 0.973, t = r - 0.181;
    p.face([[-a * r, 0, r], [a * r, 0, r], [a * t, 0, t], [-a * t, 0, t]], k % 2 ? granite : sand);
  }
}
