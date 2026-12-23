// The map needs explicit rings until the roads, colliders and signs have
// been placed. Afterwards keep the measured lot and reconstruct its ring
// only when a tile or an inset on the minimap actually asks for it.
import { hash } from '../../../shared/architecture/layout.js';
import { lotOutline as outline } from '@vibe/engine/world';
import { UNIT, ringOf, lotOf, addWings } from './homes.js';

export { outline };

class Plot {
  constructor(table, slot, b) {
    this.table = table;
    this.slot = slot;
    this.h = b.h;
    this.t = b.t;
    this.m = b.m;
    this.infill = !!b.infill;
    this.garden = !!b.garden;
    // A real house (homes.js) has its box in quarter metres, and wings.
    if (b.home) this.wings = b.home.wings;
    if (b.atl?.tight) this.tight = b.atl.tight;
    if (b.atl?.drive) this.drive = b.atl.drive;
    if (b.atl?.flank) this.flank = b.atl.flank;
  }
  get p() {
    const { boxes: q, ox, oz } = this.table,
      i = this.slot * 6;
    if (this.wings) return ringOf(q.subarray(i, i + 5), this.wings, ox, oz);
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
      k = this.wings ? UNIT : 1,
      seed = hash(Math.round(x * k * 10), Math.round(z * k * 10));
    const m = {
      x: x * k,
      z: z * k,
      w: q[i + (turn ? 3 : 2)] * k,
      d: q[i + (turn ? 2 : 3)] * k,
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
    if (this.wings) addWings(m, q.subarray(i, i + 5), this.wings);
    m.tight = this.tight;
    m.drive = this.drive;
    m.flank = this.flank;
    return m;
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
    // Turned: the front is one of the ends along the row's angle.
    const a = (angle * Math.PI) / 180,
      turned = m && (b.home ? Math.abs(m.nx * Math.cos(a) + m.nz * Math.sin(a)) > 0.7 : Math.abs(w - m.w) > 0.01);
    const code = m ? (turned ? -1 : 1) * (32 * m.tone + m.form + 1) : 0;
    table.boxes.set([x, z, w, d, angle, code], k * 6);
    if (m) table.faces.set([m.nx, m.nz, m.setback, m.skew], k * 4);
    list[i] = new Plot(table, k++, b);
  }
}
