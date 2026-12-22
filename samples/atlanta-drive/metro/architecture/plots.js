// The map needs explicit rings until the roads, colliders and signs have
// been placed. Afterwards keep the measured lot and reconstruct its ring
// only when a tile or an inset on the minimap actually asks for it.
import { hash } from '../../../shared/architecture/layout.js';

export function outline(x, z, w, d, angle, ox = 0, oz = 0) {
  const a = (angle * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a);
  const p = (u, v) => [x + u * c - v * s - ox, z + u * s + v * c - oz];
  return [p(-w / 2, -d / 2), p(w / 2, -d / 2), p(w / 2, d / 2), p(-w / 2, d / 2)];
}

class Plot {
  constructor(table, slot, b) {
    this.table = table;
    this.slot = slot;
    this.h = b.h;
    this.t = b.t;
    this.m = b.m;
    this.infill = !!b.infill;
    this.garden = !!b.garden;
  }
  get p() {
    const { boxes: q, ox, oz } = this.table,
      i = this.slot * 6;
    return outline(q[i], q[i + 1], q[i + 2], q[i + 3], q[i + 4], ox, oz);
  }
  get atl() {
    if (!this.garden) return;
    const { boxes: q, faces: r } = this.table,
      i = this.slot * 6,
      j = this.slot * 4;
    const x = q[i],
      z = q[i + 1],
      code = q[i + 5],
      turn = code < 0,
      seed = hash(x * 10, z * 10);
    return {
      x,
      z,
      w: q[i + (turn ? 3 : 2)],
      d: q[i + (turn ? 2 : 3)],
      nx: r[j],
      nz: r[j + 1],
      setback: r[j + 2],
      skew: r[j + 3],
      seed,
      sign: seed & 1024 ? 1 : -1,
      campus: this.t === 'university',
      form: (Math.abs(code) - 1) & 31,
      tone: (Math.abs(code) - 1) >> 5,
    };
  }
}

export function compactPlots(world) {
  const list = world.data.buildings;
  let count = 0;
  for (const b of list) if (b.metroPlot && !b._lm) count++;
  const table = {
    boxes: new Int16Array(count * 6),
    faces: new Float64Array(count * 4),
    ox: world.offset.x,
    oz: world.offset.z,
  };
  let k = 0;
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if (!b.metroPlot || b._lm) continue;
    const [x, z, w, d, angle] = b.metroPlot;
    const m = b.atl;
    const code = m ? (Math.abs(w - m.w) > 0.01 ? -1 : 1) * (32 * m.tone + m.form + 1) : 0;
    table.boxes.set([x, z, w, d, angle, code], k * 6);
    if (m) table.faces.set([m.nx, m.nz, m.setback, m.skew], k * 4);
    list[i] = new Plot(table, k++, b);
  }
}
