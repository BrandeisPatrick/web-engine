// A turned limestone and bronze fountain. Cross-sections run from the plinth to the top of each
// bowl. Pairs of crossed ribbons follow the same parabolic arcs from every spout into the pool.
import { TAU, brass, lamp, metal, surface } from './model.js';

const light = 0xcabca3, shade = 0x92846e, patina = metal(0x49756a, 0.51);
const pool = surface(0x447a7e, 0.15, 0.21, 0.51);
const glint = (t, col = 0x96c3ce) => surface(col, 0.16, 0.19, t * 4, 1);

function lathe(b, segments, rows) {
  const ring = (r, h) => Array.from({ length: segments }, (_, j) => [r * Math.sin(j * TAU / segments), h, r * Math.cos(j * TAU / segments)]);
  let prev;
  for (const [r, y, mat] of rows) {
    const next = ring(r, y);
    if (prev) for (let i = 0; i < segments; i++) {
      const k = (i + 1) % segments;
      b.face([prev[i], prev[k], next[k], next[i]], mat, [0.79, 0.79, 1, 1]);
    }
    prev = next;
  }
  b.face(prev, pool);
}

function jet(b, from, to, rise, size, phase) {
  // t is elapsed flight time, so the highlights accelerate as each stream falls.
  const point = (t) => [0, from[1] + t * (to[1] - from[1]) + 4 * rise * t * (1 - t), from[0] + t * (to[0] - from[0])];
  const n = b.desk ? 12 : 8;
  for (let j = 0; j < n; j++) {
    const a = point(j / n), c = point((j + 1) / n), r = size * (1 - j / (n * 2));
    const water = glint(phase + j * 0.68 / n);
    const h = Math.hypot(c[1] - a[1], c[2] - a[2]);
    const dy = (c[2] - a[2]) * r / h, dz = (a[1] - c[1]) * r / h;
    const faces = [
      [[-r, a[1], a[2]], [r, a[1], a[2]], [r, c[1], c[2]], [-r, c[1], c[2]]],
      [[0, a[1] + dy, a[2] + dz], [0, a[1] - dy, a[2] - dz], [0, c[1] - dy, c[2] - dz], [0, c[1] + dy, c[2] + dz]],
    ];
    for (const p of faces) { b.face(p, water); b.face(p.reverse(), water); }
  }
}

export function fountain(b) {
  lathe(b, 32, [[2, -0.06], [2, 0.153, shade], [1.882, 0.207, light], [1.81, 0.216, shade],
    [1.81, 0.441, light], [1.896, 0.474, shade], [1.896, 0.56, light], [1.61, 0.565, light],
    [1.571, 0.503, shade], [1.571, 0.427, patina]]);
  lathe(b, 16, [[0.62, 0.419], [0.575, 0.68, shade], [0.455, 0.754, light], [0.46, 0.834, brass],
    [0.341, 0.871, patina], [0.26, 1.333, patina], [0.375, 1.414, brass], [0.77, 1.576, patina],
    [0.856, 1.746, patina], [0.901, 1.765, brass], [0.899, 1.829, brass], [0.828, 1.831, patina]]);
  lathe(b, 12, [[0.235, 1.817], [0.179, 2.083, patina], [0.097, 2.225, brass], [0.136, 2.297, patina],
    [0.44, 2.409, patina], [0.5, 2.507, brass], [0.51, 2.548, brass], [0.46, 2.56, patina]]);
  for (let i = 0; i < 8; i++) {
    const p = b.close.at(0, 0, 0, TAU * i / 8);
    p.round(0, 0.448, 1.273, 0.077, 0.044, lamp, 8);
    for (let j = 0; j < 4; j++) {
      const mist = p.fine.at(0, 0.454, 1.301, j * 1.571 + i * 1.618);
      mist.face([[-0.062, 0, 0.013], [0.063, 0, 0.013], [0, 0.08 + j * 0.024, 0.136]], glint(j / 7, 0xaad3d2));
      mist.round(0, 0.115 + j * 0.02, 0.13, 0.014, 0.032, glint(j / 7, 0xafd4e2), 4);
    }
    p.box(0, 1.806, 0.894, 0.102, 0.072, 0.17, brass);
    jet(p, [0.964, 1.832], [1.279, 0.433], 0.306, 0.037, i * 0.037);
    jet(p, [0.49, 2.543], [0.737, 1.83], 0.146, 0.026, i * 0.038);
    if (i % 2) jet(p, [0.061, 2.541], [0.332, 2.566], 0.64, 0.029, i * 0.033);
    if (b.desk) for (let j = 0; j < 3; j++) {
      const r = 0.06 + j * 0.078;
      const ring = p.fine.at(0, 0.439, 1.293);
      for (let k = 0; k < 9; k++) {
        const q = ring.at(0, 0, 0, TAU * k / 9), w = r * Math.tan(Math.PI / 9);
        q.face([[-w, 0, r], [w, 0, r], [w, 0, r - 0.014], [-w, 0, r - 0.014]], glint((i + j) / 11, 0x8bc8c5));
      }
    }
  }
}
