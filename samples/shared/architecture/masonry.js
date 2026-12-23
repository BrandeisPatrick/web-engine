// Local metres. +Z faces the pavement, +X runs to the right as seen from it.
// These shapes write to the same material and depth passes as the city's towers.
import { MODE, enc, tintOf, PBR, FACADE } from '@vibe/engine/world';

export function finish(hex, texture = PBR.PLAIN, pattern = -1) {
  const tint = tintOf(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255);
  return { info: [pattern, -1, 0, enc(texture, MODE.PLAIN)], tint };
}
export function dim(f, k) {
  return { info: f.info, tint: f.tint.map(v => Math.min(255, Math.round(v * k))) };
}
export const iron = finish(0x333838),
  brass = finish(0xb7904a),
  shade = finish(0x372f2b);
export const foundation = finish(0xb1a79a, PBR.CONCRETE_ROUGH);
export const flags = finish(0xd9cfbd, PBR.CONCRETE_PANEL);
export const lamp = finish(0xffdda4, PBR.PLAIN, -16);
export const brick = finish(0xdcb6a1, PBR.BRICK_RED);
export const chalk = finish(0xf5ebd5),
  stone = finish(0xf8ecd6, PBR.STUCCO_B, -13);
// Negative wall tags keep the engine's default ground floor. The low
// five bits describe the finish. Higher bits count panes across the glass.
const facade = (f, layer, seed, panes) => ({
  info: [layer, f.info[0] - 32 * panes, seed, enc(f.info[3] % 64, MODE.WALL)],
  tint: f.tint,
});
const face = [0, 0, 1],
  top = [0, 1, 0],
  left = [-1, 0, 0],
  right = [1, 0, 0];

// Polygons have explicit outward normals. GeoBuf uses them to set the winding.
// y is the height of the frame's own zero over the lowest ground of the lot, sink how far the ground can fall below it.
// close is the buffer for what is only seen from across the street (Buildings.js style.fineDist): `fine` is this frame on it,
// or the frame itself where there is none.
export class Builder {
  constructor(buf, x, z, nx, nz, seed, y = 0, sink = 0, close = null) {
    this.buf = buf;
    this.x = x;
    this.z = z;
    this.nx = nx;
    this.nz = nz;
    this.seed = seed;
    this.y = y;
    this.sink = sink;
    this.close = close;
  }

  get fine() {
    return this.close ? new Builder(this.close, this.x, this.z, this.nx, this.nz, this.seed, this.y, this.sink) : this;
  }

  // The same frame, dy higher.
  up(dy) {
    return new Builder(this.buf, this.x, this.z, this.nx, this.nz, this.seed, this.y + dy, this.sink + dy, this.close);
  }

  // Turn a quarter, half, or three quarters for the other three elevations.
  at(u, v, turn = 0) {
    const { x, z, nx, nz } = this;
    const a = turn === 0 ? nx : turn === 1 ? nz : turn === 2 ? -nx : -nz;
    const b = turn === 0 ? nz : turn === 1 ? -nx : turn === 2 ? -nz : nx;
    return new Builder(this.buf, x + u * nz + v * nx, z - u * nx + v * nz, a, b, this.seed, this.y, this.sink, this.close);
  }

  // Any other angle, for the facets of a turret and round columns.
  spin(u, v, a) {
    const { x, z, nx, nz } = this,
      c = Math.cos(a),
      s = Math.sin(a);
    return new Builder(this.buf, x + u * nz + v * nx, z - u * nx + v * nz, c * nx + s * nz, c * nz - s * nx, this.seed, this.y, this.sink, this.close);
  }

  poly(points, n, paint, uv) {
    const { buf, x, z, nx, nz, y } = this;
    const ax = n[0] * nz + n[2] * nx,
      az = -n[0] * nx + n[2] * nz;
    const first = buf.n;
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      buf.v(
        x + p[0] * nz + p[2] * nx,
        y + p[1],
        z - p[0] * nx + p[2] * nz,
        ax,
        n[1],
        az,
        uv ? uv[i][0] : p[0],
        uv ? uv[i][1] : p[1],
        paint.info,
        paint.tint
      );
      if (i > 1) buf.tri(first, first + i - 1, first + i);
    }
  }

  // Wall panel, x at its centre and y at the sill. r and h are local texture
  // coordinates on the facade's four-by-four bay sheet, including room seeds.
  panel(x, y, z, width, height, paint, r = 0, h = 0, span = width, rise = height) {
    const l = x - width / 2,
      u = x + width / 2,
      t = y + height;
    this.poly(
      [
        [l, y, z],
        [u, y, z],
        [u, t, z],
        [l, t, z],
      ],
      face,
      paint,
      [
        [r, h],
        [r + span, h],
        [r + span, h + rise],
        [r, h + rise],
      ]
    );
  }

  floor(x, y, z, w, d, paint, down = false) {
    const l = x - w / 2,
      r = x + w / 2,
      a = z - d / 2,
      b = z + d / 2;
    this.poly(
      [
        [l, y, a],
        [l, y, b],
        [r, y, b],
        [r, y, a],
      ],
      down ? [0, -1, 0] : top,
      paint,
      [
        [0, 0],
        [0, d],
        [w, d],
        [w, 0],
      ]
    );
  }

  // Face flags keep buried surfaces out of the batches. A post normally has
  // four sides, stone sills have returns and a top, trim only a front face.
  // A box that starts below grade goes down to the lowest ground of the lot.
  box(x, y, z, w, h, d, paint, sides = 'flrtb') {
    if (y < 0 && this.sink > 0) {
      y -= this.sink;
      h += this.sink;
    }
    const l = x - w / 2,
      r = x + w / 2,
      a = z - d / 2,
      b = z + d / 2,
      t = y + h;
    if (sides.includes('f')) this.panel(x, y, b, w, h, paint);
    if (sides.includes('b'))
      this.poly(
        [
          [r, y, a],
          [l, y, a],
          [l, t, a],
          [r, t, a],
        ],
        [0, 0, -1],
        paint
      );
    if (sides.includes('l'))
      this.poly(
        [
          [l, y, a],
          [l, y, b],
          [l, t, b],
          [l, t, a],
        ],
        left,
        paint
      );
    if (sides.includes('r'))
      this.poly(
        [
          [r, y, b],
          [r, y, a],
          [r, t, a],
          [r, t, b],
        ],
        right,
        paint
      );
    if (sides.includes('t')) this.floor(x, t, z, w, d, paint);
    if (sides.includes('u')) this.floor(x, y, z, w, d, paint, true);
  }

  // Exposed rake boards on the gables, and diagonal Tudor half-timbers.
  beam(x0, y0, x1, y1, z, w, paint) {
    const f = (w * 0.5) / Math.hypot(x1 - x0, y1 - y0);
    const a = f * (y0 - y1),
      b = f * (x1 - x0);
    this.poly(
      [
        [x0 - a, y0 - b, z],
        [x1 - a, y1 - b, z],
        [x1 + a, y1 + b, z],
        [x0 + a, y0 + b, z],
      ],
      face,
      paint
    );
  }

  // crop leaves out that share of the bay at both sides, for sashes that stand closer than the sheet draws them.
  window(x, y, z, w, h, paint, col, row, layer = FACADE.SMALL, panes = 0, crop = 0) {
    this.panel(x, y, z, w, h, facade(paint, layer, this.seed, panes), col + crop, row, 1 - 2 * crop, 1);
  }

  // One watertight roofing profile for hips and gables. The UVs run down
  // each slope in metres, so the tile courses stay parallel to the eaves.
  roof(x, z, w, d, y, rise, wall, cover, trim, hip = false, over = 0.33) {
    const g = this.at(x, z);
    const a = w / 2 + over,
      b = d / 2 + over,
      t = y + rise;
    const end = hip ? Math.min(a - 0.08, b * 0.93) : 0,
      k = a - end;
    const hyp = Math.hypot(b, rise),
      side = Math.hypot(end, rise);
    for (const s of [-1, 1]) {
      g.poly(
        [
          [-a, y, s * b],
          [a, y, s * b],
          [k, t, 0],
          [-k, t, 0],
        ],
        [0, b / hyp, (s * rise) / hyp],
        cover,
        [
          [-a, 0],
          [a, 0],
          [k, hyp],
          [-k, hyp],
        ]
      );
      if (hip)
        g.poly(
          [
            [s * a, y, -b],
            [s * a, y, b],
            [s * k, t, 0],
          ],
          [(s * rise) / side, end / side, 0],
          cover,
          [
            [-b, 0],
            [b, 0],
            [0, side],
          ]
        );
      else {
        const f = g.at((s * w) / 2, 0, s > 0 ? 1 : 3);
        f.poly(
          [
            [-b, y, 0],
            [b, y, 0],
            [0, t, 0],
          ],
          face,
          wall
        );
        f.beam(-b, y, 0, t, over + 0.01, 0.16, trim);
        f.beam(0, t, b, y, over + 0.01, 0.16, trim);
        // The underside of the gable overhang.
        for (const side of [-1, 1])
          f.poly(
            [
              [0, t, 0],
              [0, t, over],
              [side * b, y, over],
              [side * b, y, 0],
            ],
            [(-side * rise) / hyp, -b / hyp, 0],
            dim(trim, 0.62)
          );
      }
    }
    g.box(0, y - 0.16, 0, a * 2, 0.17, b * 2, trim, hip ? 'flrbu' : 'fbu');
    if (k > 0.22) g.box(0, t - 0.028, 0, 2 * k + 0.028, 0.047, 0.12, dim(cover, 0.67));
  }
}

export function local(buf, m, offset, lift = 0) {
  return buf
    ? new Builder(buf, m.x - offset.x, m.z - offset.z, m.nx, m.nz, (((m.seed >>> 12) % 990) + 5) / 1000, lift, lift)
    : null;
}
