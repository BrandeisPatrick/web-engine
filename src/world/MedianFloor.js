// The floor beside a median barrier that stands between two carriageways at different heights (INTERSTATE.gear.median).
// The cutting's floor is a lattice of 2 m cells that joins the two heights somewhere between the carriageways, askew to
// them: drawn as it is, its bank meets the barrier's footing in a row of teeth. Here each half of the floor keeps its own
// carriageway's height up to the barrier's line, so the step is the footing's own face: FreewayBeds.level() asks at(),
// the floor's pieces are cut along the line (Cutting.js bentPiece: side()), the shoulder strips end on it (reach()).
//
//   const m = new MedianFloor();
//   m.add(rows);          // rows of numbers, ROW each: [x, z, nx, nz, height on the side n points to, on the other,
//                         // (NaN: as the lattice has it), how far from the line each half's floor goes, how much of all
//                         // this holds (0..1)]
//   m.at(x, z, side, y)   // the floor's height there: y, or its half's
// It stays with the map (a tile's floor is drawn when the tile streams in): numbers only.

const ROW = 8, CELL = 16, PAST = 12; // PAST: m the line goes on straight past its ends (a floor piece there is cut whole)

export class MedianFloor {
  constructor() { this.F = new Float32Array(0); this.cells = new Map(); this.n = 0; this.k = NaN; this.l = undefined; } // (k, l: the cell asked last and its segments: most points have none near, and come in rows)

  /** A stretch of line: `rows` in order along it; reach: m it goes on straight past its ends, letting go. @param {number[][]} rows */
  add(rows, reach = PAST) {
    if (rows.length < 2) return;
    const a = rows[0], b = rows[1], y = rows[rows.length - 1], z = rows[rows.length - 2];
    const past = (p, q) => { const l = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, r = p.slice(); r[0] += ((p[0] - q[0]) / l) * reach; r[1] += ((p[1] - q[1]) / l) * reach; r[7] = 0; return r; };
    const all = [past(a, b), ...rows, past(y, z)], F = new Float32Array(this.F.length + ROW * all.length), n0 = this.F.length / ROW;
    F.set(this.F); all.forEach((r, i) => F.set(r, ROW * (n0 + i)));
    this.F = F; this.n += rows.length; this.k = NaN;
    for (let i = 0; i + 1 < all.length; i++) { // segment i in every cell its floor reaches
      const p = all[i], q = all[i + 1], w = Math.max(p[6] + 1.5, q[6] + 1.5, 8), id = n0 + i;
      const x0 = Math.floor((Math.min(p[0], q[0]) - w) / CELL), x1 = Math.floor((Math.max(p[0], q[0]) + w) / CELL), z0 = Math.floor((Math.min(p[1], q[1]) - w) / CELL), z1 = Math.floor((Math.max(p[1], q[1]) + w) / CELL);
      for (let k = z0; k <= z1; k++) for (let c = x0; c <= x1; c++) { const key = c * 65536 + k, l = this.cells.get(key); if (l) l.push(id); else this.cells.set(key, [id]); }
    }
  }

  /** The nearest segment at (x, z): [m off the line (+ where n points), segment, share along it], or null. */
  _near(x, z) {
    const k = Math.floor(x / CELL) * 65536 + Math.floor(z / CELL); if (k !== this.k) { this.k = k; this.l = this.cells.get(k); }
    const l = this.l; if (!l) return null;
    const F = this.F; let best = -1, bd = Infinity, b2 = Infinity, bx = 0, bz = 0, bt = 0, bu = 0;
    for (const id of l) {
      const a = ROW * id, b = a + ROW, dx = F[b] - F[a], dz = F[b + 1] - F[a + 1], L = dx * dx + dz * dz || 1, u = ((x - F[a]) * dx + (z - F[a + 1]) * dz) / L, t = Math.min(1, Math.max(0, u));
      const px = x - F[a] - dx * t, pz = z - F[a + 1] - dz * t;
      if (px * px + pz * pz > b2) continue; // (further than the best by more than the rounding)
      const d = Math.hypot(px, pz);
      if (d < bd - 1e-9) { bd = d; b2 = d * d * (1 + 1e-9); best = a; bx = px; bz = pz; bt = t; bu = u; }
    }
    if (best < 0) return null;
    const a = best, b = a + ROW, t = bt;
    return [bx * (F[a + 2] + (F[b + 2] - F[a + 2]) * t) + bz * (F[a + 3] + (F[b + 3] - F[a + 3]) * t), a, t, bu < -1e-6 || bu > 1 + 1e-6];
  }
  /** m from the line to (x, z), + where its n points; NaN where no line is near. */
  side(x, z) { const q = this._near(x, z); return q ? q[0] : NaN; }

  /** The floor's height at (x, z), `y` without a median; side: +1 / -1 for a point on the line itself, 0 by where it lies. */
  at(x, z, side, y) {
    const q = this._near(x, z); if (!q) return y;
    const [v, a, t] = q, F = this.F, f = (k) => F[a + k] + (F[a + ROW + k] - F[a + k]) * t, w = f(7), up = (side || v) >= 0, h = f(up ? 4 : 5);
    if (!(w > 0 && h > -Infinity)) return y;
    const d = (side ? Math.max(0, v * side) : Math.abs(v)) - f(6); // (d: past the half's own floor)
    return d >= 1 ? y : y + (h - y) * w * (d > 0 ? 1 - d : 1);
  }

  /**
   * What goes out w m from a carriageway's edge (x, z) along (nx, nz) ends on the line: { w: how far it may go, side: its
   * half's }, or null where it does not come to one.
   */
  reach(x, z, nx, nz, w) {
    const F = this.F, q = this._near(x, z); if (!q) return null;
    const side = nx * F[q[1] + 2] + nz * F[q[1] + 3] > 0 ? -1 : 1, v = q[0] * side; // (its own half lies behind it)
    if (v > w) return null;
    const e = v > 0 ? this.side(x + nx * w, z + nz * w) * side : 0, g = v > 0 ? (e < 0 ? (w * v) / (v - e) : -1) : 0;
    if (g < 0) return null;
    const c = this._near(x + nx * g, z + nz * g); // (a row's weight there: an end's straight run holds nothing)
    return c && F[c[1] + 7] + F[c[1] + ROW + 7] > 0 ? { w: g, side } : null;
  }
}
