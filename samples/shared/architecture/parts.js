// The small parts of a house modelled in Blender (tools/blender/houses/house_kit.py): posts, braces, chimney tops, stones.
// They go into the batch for close range (masonry.js Builder.fine) with the paint the house gives each slot. The file's shade is the part's own
// ambient occlusion and darkens that paint.
import table from './parts.json' with { type: 'json' };

const ready = {};
function read(name) {
  const { v, f, slots, size, cut } = table[name],
    n = v.length / 8,
    rows = new Array(n);
  for (let i = 0; i < n; i++) {
    const k = i * 8;
    rows[i] = [v[k] / 1000, v[k + 1] / 1000, v[k + 2] / 1000, v[k + 3] / 127, v[k + 4] / 127, v[k + 5] / 127, v[k + 6] / 100, v[k + 7]];
  }
  return { rows, faces: f, slots, tall: size[1] / 1000, cut: cut ? cut / 1000 : Infinity };
}

/**
 * Write a part into the frame g, its origin at (x, y, z). paints: { slot: finish }. h: its height, all taken up above the
 * part's cut. w, d: metres its sides move apart (a chimney's cap round its stack). sx, sy, sz: scales; a negative sx
 * mirrors it. lean: metres it falls per metre outwards (a rafter's tail).
 */
export function part(g, name, x, y, z, paints, { h, w = 0, d = 0, sx = 1, sy = 1, sz = 1, lean = 0 } = {}) {
  const p = (ready[name] ||= read(name)),
    { nx, nz } = g,
    buf = g.close || g.buf,
    cx = g.x + x * nz + z * nx,
    cz = g.z - x * nx + z * nz,
    more = h ? h - p.tall : 0,
    first = buf.n;
  for (const [a, b, c, u, v, t, shade, slot] of p.rows) {
    const X = a * sx + (Math.sign(a) * w) / 2,
      Z = c * sz + (Math.sign(c) * d) / 2,
      Y = b * sy + (b > p.cut ? more : 0) - lean * Z,
      e = sx < 0 ? -u : u,
      paint = paints[p.slots[slot]];
    const tint = paint.tint;
    buf.v(cx + X * nz + Z * nx, g.y + y + Y, cz - X * nx + Z * nz, e * nz + t * nx, v, t * nz - e * nx, X, b, paint.info, [
      Math.min(255, tint[0] * shade),
      Math.min(255, tint[1] * shade),
      Math.min(255, tint[2] * shade),
    ]);
  }
  for (const q of p.faces) for (let i = 2; i < q.length; i++) buf.tri(first + q[0], first + q[i - 1], first + q[i]);
}
