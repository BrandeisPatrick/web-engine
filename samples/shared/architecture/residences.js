// The ten older street elevations share measured openings, roofing, porch parts and
// landscaping. Only the envelope and silhouette need to be in the low tile.
import { PBR, FACADE } from '@vibe/engine/world';
import { clamp, floors, hash, REGIONAL } from './layout.js';
import { local, finish, dim, brick, flags, chalk, foundation } from './masonry.js';
import { chart, pick } from './palettes.js';
import { regional, regionalPlan } from './regional.js';
import { lace, seen, courses, shift } from './walls.js';
import { bay as oriel, hedgerow } from './flank.js';
import { grade } from './grade.js';
import { bungalow } from './bungalows.js';
import { tudor } from './tudors.js';
import { ells, garage } from './ells.js';
import { sash, door, sconce, stairs, arch } from './openings.js';
import { garden, border } from './gardens.js';
import { part } from './parts.js';

const cream = finish(0xffeed5, PBR.STUCCO_B),
  wood = finish(0x523b2c),
  slats = finish(0x353736, PBR.PLAIN, -14);
const double = FACADE.PAIR;

function colours(m) {
  const { seed, form } = m,
    T = chart(m);
  // Bare white brick is kept for the classical fronts, except where a chart asks for it.
  const red = pick(m.tone || form === 3 || form === 4 ? T.brick : T.brick.slice(0, 4), seed >>> 17);
  const boards = pick(T.boards, seed >>> 4);
  const timber = form === 6,
    classical = form === 3 || form === 4 || form === 8;
  const masonry =
    form === 0 || form === 2 || form === 4 || form === 6 || form === 7 || (seed & 128 && (form === 5 || form === 3));
  const wall = masonry ? red : boards;
  return {
    red,
    wall,
    upper: timber ? cream : wall,
    gable: timber ? cream : form === 1 || form === 0 || form === 9 ? boards : wall,
    accent: timber ? wood : pick(T.trim, seed >>> 8),
    shut: classical || (form === 2 && seed & 512) ? pick(T.shut, seed >>> 13) : null,
    leaf: pick(T.leaf, seed >>> 20),
    roof: pick(T.roof, seed >>> 8),
  };
}

// The forms of the streetcar suburbs have a plan() and a draw() of their own, like the regional ones.
const own = { 0: bungalow, 1: bungalow, 2: tudor, 6: tudor, 9: bungalow, 31: garage };
const GARDEN = 'garden'; // a lot without a house: its hedge, fence or wall along the walk stands for it on the map

// The classical fronts, colonial and Georgian, by the lot: top 0 plain, 1 dormers, 2 hipped (a Georgian is), 3 a pediment
// over the middle; stoop 0 a gabled portico, 1 a flat one with a rail, 2 a hipped one.
const front3 = m => {
  const r = hash(m.seed, 211);
  return { top: (r >>> 3) & 3, stoop: (r >>> 7) % 3 };
};

// entry, floor, foot and garage are what the planting mask needs from any form.
export function residencePlan(m) {
  if (own[m.form]) return own[m.form].plan(m);
  if (m.form >= REGIONAL) return regionalPlan(m);
  const { w, d, form, sign, seed } = m;
  const colonial = form === 3 || form === 4 || form === 8;
  const wide = form === 0 || form === 1 || form === 5 || form === 9;
  const n = floors(m);
  const floor = form === 7 ? 0.27 : 0.46 + ((seed >>> 11) % 3) * 0.1;
  const fh = form === 7 ? 2.8 : colonial ? 3.08 : 2.97,
    eave = floor + n * fh;
  const inset = Math.min(d * 0.28, wide ? 2.15 : form === 7 ? 1.96 : 1.66);
  const f = d / 2,
    front = f - inset,
    depth = d - inset;
  const bays = colonial
    ? Math.max(3, 2 * Math.round((w / 2.85 - 1) / 2) + 1)
    : Math.max(2, Math.round(w / (form === 7 ? 3.77 : 2.98)));
  const bay = w / bays;
  const cross = (form === 1 || form === 2 || form === 6 || form === 7) && w >= 7.8;
  const wingBays = cross ? Math.max(1, Math.round(bays * 0.4)) : 0;
  const wing = wingBays * bay,
    wx = (sign * (w - wing)) / 2;
  const entry = colonial ? 0 : sign * ((Math.floor((bays - wingBays - 1) / 2) + 0.5) * bay - w / 2);
  const porchW = wide
    ? w - wing - 0.4
    : Math.min(form === 2 ? 2.76 : form === 3 ? 3.66 : 3.15, w - wing - 0.33, w - 2 * Math.abs(entry) - 0.19);
  const porchX = wide ? (-sign * wing) / 2 : entry;
  const pitch = [0.32, 0.44, 0.68, 0.48, 0.42, 0.47, 0.65, 0.27, 0.7, 0.56][form] * chart(m).steep;
  const turn = form === 9 || (w < 7.3 && d > w * 1.4);
  const { top, stoop } = form === 3 || form === 4 ? front3(m) : {};
  const hip = form === 4 || form === 5 || form === 7 || (form === 3 && top === 2);
  const rise = clamp(
    (turn ? w : depth) * 0.5 * pitch,
    1.26,
    form === 8 || form === 6 || form === 2 ? 4.15 : form === 7 ? 1.94 : 3.02
  );
  return {
    n,
    floor,
    fh,
    eave,
    inset,
    f,
    front,
    depth,
    bays,
    bay,
    wingBays,
    wing,
    wx,
    entry,
    porchW,
    porchX,
    wide,
    turn,
    hip,
    rise,
    top,
    stoop,
  };
}

// The projecting bay has front windows of its own. Omit the buried wall,
// including its glass, and close the two short returns at the sides.
function elevations(b, g, m, p, c, light) {
  const { floor, fh, n, front, depth, bay, bays, entry, wing, wx, wingBays, inset } = p;
  const { w, form, sign } = m;
  for (let face = 0; face < 4; face++) {
    const width = face % 2 ? depth : w;
    const side = face % 2 ? w / 2 : depth / 2,
      z = !face ? front : side;
    const corner = seen(m, face),
      num = !face ? bays : Math.max(1, Math.round(width / (corner ? 2.98 : face === 2 ? 3.1 : 3.7)));
    const widthBay = width / num;
    const wall = face ? b?.at(0, -inset / 2, face) : b,
      trim = face ? corner && g?.at(0, -inset / 2, face) : g;
    for (let i = 0; i < num; i++) {
      const x = (i + 0.5) * widthBay - width * 0.5;
      const projected = !face && wing && Math.abs(x - wx) < wing / 2;
      const v = z + (projected ? inset - 0.06 : 0);
      for (let j = 0; j < n; j++) {
        const y = floor + j * fh,
          paint = j ? c.upper : c.wall;
        if (!face && !j && Math.abs(x - entry) < 0.1) {
          wall?.panel(x, y, v, bay, fh, dim(paint, 0.77));
          wall?.panel(x, y, v + 0.018, 1.2, 2.29, c.leaf, 0, 0, 1, 1);
          continue;
        }
        const paired = !face && (form === 7 || ((form === 1 || form === 0) && widthBay > 3.14));
        const panes = (!face || corner) && !paired && form !== 7 ? (widthBay > 3.2 ? 3 : 2) : 0;
        wall?.window(x, y, v, widthBay, fh, paint, i + face * 5, j, paired ? double : FACADE.SMALL, panes);
        if (trim) {
          sash(
            trim,
            x,
            y + fh * (paired ? 0.18 : 0.22),
            v,
            widthBay * (paired ? 0.9 : 0.5),
            fh * (paired ? 0.68 : 0.62),
            c.accent,
            paired ? null : c.shut,
            false,
            light
          );
          if (paired) trim.panel(x, y + 0.18 * fh, v + 0.051, 0.104, fh * 0.68, c.accent);
        }
      }
    }
  }
  b?.box(0, -0.22, -inset / 2, w + 0.08, floor + 0.22, depth + 0.08, foundation, 'flrb');
  if (b && wingBays) {
    const length = inset - 0.06;
    b.box(wx, -0.22, front + length * 0.5, wing + 0.09, floor + 0.22, length + 0.09, foundation, 'flr');
    for (const s of [-1, 1]) {
      const r = b.at(wx + (s * wing) / 2, front + length / 2, s > 0 ? 1 : 3);
      for (let j = 0; j < n; j++) r.panel(0, floor + j * fh, 0, length, fh, j ? c.upper : c.wall);
    }
  }
  if (m.flank) {
    const { turn } = m.flank,
      long = turn % 2 ? depth : w,
      out = (turn % 2 ? w : depth) / 2;
    const side = shift({ b, g, m, c: { ...c, trim: c.accent }, light }, turn === 1 ? out : turn === 3 ? -out : 0, turn === 2 ? -inset / 2 - out : -inset / 2, turn);
    courses(side, long, floor, fh, n, { belt: c.wall === c.red && form !== 7 ? (m.seed & 0x4000 ? chalk : dim(c.wall, 0.86)) : c.accent, corners: c.wall !== c.red, teeth: form === 3 || form === 4 });
    oriel(side, turn === 1 ? -long * 0.17 : long * 0.17, floor, fh, c.wall);
  }
  if (g && !light) {
    for (const s of [-1, 1]) {
      const v = front + (wing && s === sign ? inset - 0.06 : 0);
      g.box(s * (w / 2 - 0.066), floor, v + 0.024, 0.134, n * fh - 0.12, 0.076, c.accent, 'flr');
      if (form === 4 && !(m.seed & 0x2000))
        for (let k = 0; k < 14; k++) {
          const len = k % 2 ? 0.28 : 0.43;
          g.panel((s * (w - len)) / 2, floor + k * 0.426, v + 0.082, len, 0.408, chalk);
        }
    }
    if (form === 3 || form === 4) {
      // The cornice with its teeth, and a course of stone or brick between the storeys.
      const teeth = Math.floor(w / 0.36);
      g.box(0, p.eave - 0.24, front + 0.05, w + 0.1, 0.22, 0.1, c.accent, 'fb');
      for (let i = 0; i < teeth; i++) g.fine.box(((i + 0.5) / teeth - 0.5) * w, p.eave - 0.36, front + 0.06, 0.15, 0.12, 0.1, c.accent, 'fl');
      if (c.wall === c.red) g.box(0, floor + fh - 0.12, front + 0.03, w, 0.2, 0.06, m.seed & 0x4000 ? chalk : dim(c.wall, 0.86), 'ftb');
    }
  }
}

function truss(g, x, y, z, width, rise, trim, tudor) {
  const r = width / 2;
  g.panel(x, y, z, width, 0.143, trim);
  if (tudor) {
    for (const i of [-2, -1, 0, 1, 2]) {
      const u = i * r * 0.29;
      g.panel(x + u, y, z + 0.012, 0.117, rise * (1 - Math.abs(u) / r), trim);
    }
    for (const s of [-1, 1]) g.beam(x + s * r * 0.3, y, x + s * r * 0.67, y + rise * 0.34, z + 0.017, 0.117, trim);
  } else if (rise > 0.83) {
    const h = Math.min(0.51, rise * 0.33),
      w = Math.min(width * 0.27, 0.92);
    g.panel(x, y + rise * 0.31, z + 0.014, w + 0.14, h + 0.12, trim);
    g.panel(x, y + rise * 0.31 + 0.06, z + 0.023, w, h, slats);
  }
}

function roofs(b, g, m, p, c, light) {
  const { w, form, sign } = m;
  const { depth, front, eave, rise, turn, hip, inset, wing, wx, f } = p;
  if (turn) {
    b?.at(0, -inset / 2, 1).roof(0, 0, depth, w, eave, rise, c.gable, c.roof, c.accent, hip);
    if (g && !hip) truss(g, 0, eave, front + 0.022, w, rise, c.accent, form === 6);
  } else {
    b?.roof(0, -inset / 2, w, depth, eave, rise, c.gable, c.roof, c.accent, hip);
    if (g && !hip && m.flank?.turn % 2) truss(g.at(((2 - m.flank.turn) * w) / 2, -inset / 2, m.flank.turn), 0, eave, 0.022, depth, rise, c.accent, form === 6);
  }
  if (wing) {
    const height = Math.min(rise * 0.95, Math.max(1.2, wing * (form === 2 || form === 6 ? 0.52 : 0.33)));
    const end = f - 0.06,
      length = inset + depth * 0.5;
    if (form === 7)
      b?.roof(wx, end - length / 2, wing, length, eave - 0.08, 0.9, c.gable, c.roof, c.accent, true, 0.25);
    else {
      b?.at(wx, end - length / 2, 1).roof(
        0,
        0,
        length,
        wing,
        eave - 0.052,
        height,
        c.gable,
        c.roof,
        c.accent,
        false,
        0.24
      );
      if (g) truss(g, wx, eave - 0.052, end + 0.022, wing, height, c.accent, form === 6);
    }
  }
  if (p.top === 3) {
    const span = p.bays > 3 ? p.bay * 3 : p.bay * 1.5,
      long = depth * 0.5 + 0.2,
      high = Math.min(rise * 0.92, span * 0.23);
    b?.at(0, front + 0.2 - long / 2, 1).roof(0, 0, long, span, eave - 0.04, high, c.wall, c.roof, c.accent, false, 0.22);
    if (g && !light) {
      g.panel(0, eave - 0.05, front + 0.222, span, 0.16, c.accent);
      if (high > 1.1) {
        g.panel(0, eave + high * 0.3, front + 0.215, 0.98, high * 0.4, c.accent);
        g.panel(0, eave + high * 0.3 + 0.08, front + 0.225, 0.8, high * 0.4 - 0.16, slats);
      }
    }
  }
  if (form !== 7 || m.seed & 32) {
    const corner = m.flank?.turn % 2 ? 2 - m.flank.turn : 0,
      sides = corner ? [corner] : form === 4 && w > 12 ? [-1, 1] : [sign];
    for (const s of sides) {
      // On a corner the stack climbs the wall to the side street.
      const x = s * (corner ? w / 2 + 0.25 : w / 2 - (hip ? w * 0.21 : 0.84)),
        z = corner ? -inset / 2 - depth * 0.2 : -inset * 0.5 - 0.26,
        foot = corner ? -0.2 : eave - 0.12;
      const top = eave + rise + (corner && hip ? 0.1 : 0.84);
      if (corner) b?.box(x, foot, z, 0.82, p.floor + p.fh + 0.1, 1.7, c.red);
      b?.box(x, foot, z, 0.78, top - foot, 1.09, c.red);
      b?.box(x, top - 0.13, z, 0.94, 0.18, 1.23, c.red);
      if (g) {
        g.box(x, top + 0.05, z, 1.03, 0.089, 1.32, flags);
        for (const u of [-0.26, 0.26]) g.box(x, top + 0.14, z + u, 0.29, 0.23, 0.34, brick);
      }
    }
  }
  // These small roof windows are set into the roof plane. Their cheeks
  // run back into the slope to keep the dormers grounded from the side.
  if (b && (form === 8 || form === 5 || p.top === 1) && rise > 1.95 && !turn) {
    const wide = form === 5,
      z = front - 0.1 * depth,
      width = wide ? 2.63 : p.top ? 1.4 : 1.7;
    const y = eave + (rise * (front - z + 0.33)) / (depth * 0.5 + 0.33) - 0.067;
    for (const x of wide ? [0] : p.top && w > (hip ? depth + 7.5 : 11) ? [-w * 0.3, 0, w * 0.3] : [-w * 0.247, w * 0.247]) {
      if (hip && Math.abs(x) + width / 2 > w / 2 - (depth / 2) * 0.62) continue;
      const h = Math.min(wide ? 1.47 : 1.69, eave + rise - y - 0.38);
      const span = ((depth * 0.5 + 0.33) * (h + 0.39)) / rise;
      b.box(x, y, z - span / 2, width, h, span, c.gable, 'lr');
      b.window(x, y, z, width, h, c.gable, x > 0 ? 6 : 1, 3, wide ? double : FACADE.PUNCHED);
      b.at(x, z - span / 2, 1).roof(
        0,
        0,
        span,
        width,
        y + h,
        wide ? 0.5 : 0.68,
        c.gable,
        c.roof,
        c.accent,
        wide,
        0.135
      );
    }
  }
}

function porch(b, g, m, p, c, light) {
  const { form } = m;
  const { floor, entry, front, f, inset, porchW: w, porchX: x, wide } = p;
  const z = f - inset / 2,
    head = floor + 2.72,
    end = f - 0.19;
  const archway = form === 2 && w > 2.46;
  const style = form === 9 || form === 5 ? chart(m).porch : null;
  const craftsman = form === 1 || form === 0 || style === 'pier';
  const hip = form === 5 || form === 7 || form === 9 || form === 1 || p.stoop === 2;
  const round = !craftsman && (form === 3 || form === 4 || form === 8 || (form === 5 && m.seed & 0x8000));
  const material = craftsman || archway ? c.red : foundation;
  b?.box(x, -0.19, z, w, floor + 0.14, inset, material, 'flr');
  b?.box(x, floor - 0.07, z, w + 0.11, 0.07, inset + 0.09, flags, 'flrt');
  if (p.stoop === 1) {
    b?.box(x, head - 0.06, z, w + 0.3, 0.34, inset + 0.3, c.accent, 'flrt');
    if (g && !light) {
      const y = head + 0.28;
      for (const s of [-1, 1]) {
        g.box(x + s * (w / 2 - 0.1), y, f - 0.1, 0.17, 0.74, 0.17, c.accent, 'flrbt');
        g.box(x + s * (w / 2 - 0.1), y + 0.58, z, 0.08, 0.08, inset - 0.1, c.accent, 'lrt');
      }
      g.box(x, y + 0.58, f - 0.1, w - 0.36, 0.08, 0.08, c.accent, 'fbt');
      const n = Math.round(w / 0.24);
      for (let i = 1; i < n; i++) g.fine.panel(x + (i / n - 0.5) * (w - 0.36), y, f - 0.08, 0.05, 0.58, c.accent);
    }
  } else if (hip) b?.roof(x, z, w, inset, head, 0.63, c.gable, c.roof, c.accent, true, 0.23);
  else {
    const rise = form === 2 ? 1.56 : wide ? Math.min(1.53, w * 0.19) : 0.81;
    b?.at(x, z - 0.24, 1).roof(0, 0, inset + 0.48, w, head, rise, c.gable, c.roof, c.accent, false, 0.21);
    if (g) truss(g, x, head, f + 0.021, w, rise, c.accent, form === 6);
  }
  if (!archway) {
    const count = wide ? Math.max(2, Math.round(w / 3.33) + 1) : 2;
    for (let i = 0; i < count; i++) {
      const u = x + (i / (count - 1) - 0.5) * (w - 0.45);
      if (i && i < count - 1 && Math.abs(u - entry) < 1.01) continue;
      const pier = craftsman ? 0.8 : 0.17;
      const width = craftsman ? 0.48 : 0.315;
      b?.box(u, floor, end, width, pier, width, material, 'flrtb');
      b?.box(
        u,
        floor + pier,
        end,
        craftsman ? 0.274 : 0.206,
        head - floor - pier - 0.1,
        craftsman ? 0.274 : 0.206,
        c.accent,
        'flrb'
      );
      if (g && round && !light) {
        part(g, 'tuscan', u, floor, end, { trim: c.accent }, { h: head - floor - 0.06 });
        continue;
      }
      if (g && !(light && form === 3)) {
        g.box(u, floor + pier - 0.055, end, width + 0.082, 0.115, width + 0.082, c.accent);
        g.box(u, head - 0.34, end, 0.372, 0.17, 0.372, c.accent, 'flrbu');
      }
    }
  } else {
    for (const s of [-1, 1]) b?.box(x + s * (w - 0.36) * 0.5, floor, end, 0.36, head - floor - 0.1, 0.34, c.red, 'lr');
  }
  if (!g) return;
  if (archway) {
    const r = 0.747,
      plinth = head - r - 0.36,
      side = (w - 2 * (r + 0.138)) * 0.5;
    arch(g, x, plinth, f + 0.015, r, 0.36, 0.138, null, c.red, chalk, 10);
    for (const s of [-1, 1]) {
      g.box(x + s * (w - side) * 0.5, floor, end, side, head - floor, 0.357, c.red, 'flrb');
      g.box(x + s * (r + 0.069), floor, end, 0.138, plinth - floor, 0.48, chalk, 'flr');
    }
  }
  if (style === 'turned') {
    const n = Math.max(2, Math.round(w / 3.33) + 1),
      at = i => x + (i / (n - 1) - 0.5) * (w - 0.45);
    const kept = Array.from({ length: n }, (_, i) => i).filter(i => !i || i === n - 1 || Math.abs(at(i) - entry) >= 1.01);
    for (let i = 1; i < kept.length; i++) lace({ g, c: { trim: c.accent }, light }, at(kept[i - 1]), at(kept[i]), head - 0.1, end + 0.04);
  }
  if (wide && !light) {
    for (const s of [-1, 1]) {
      const a = entry + s * 1.06,
        edge = x + s * (w * 0.5 - 0.25),
        len = Math.abs(edge - a);
      if ((edge - a) * s < 0.54) continue;
      const n = Math.floor(len / 0.174);
      for (const h of [0.16, 0.81]) g.box((a + edge) * 0.5, floor + h, end, len, 0.083, 0.102, c.accent, 'ft');
      for (let j = 0; j < n; j++)
        g.panel(a + (s * (j + 0.5) * len) / n, floor + 0.22, end + 0.022, 0.045, 0.62, c.accent);
      g.box(a, floor, end, 0.112, 0.96, 0.112, c.accent);
    }
  }
  door(g, entry, floor, front, c.leaf, c.accent);
  sconce(g, entry + 0.91, floor + 1.75, front);
  if (!light && (form === 3 || form === 4)) sconce(g, entry - 0.91, floor + 1.75, front);
  const run = stairs(g, entry, f + 0.04, Math.min(w - 0.22, 1.97), floor, flags);
  garden(g, m, entry, f + run, Math.min(2.18, w), light);
}

export function residence({ building, footprint, base, near, fine, offset, groundAt }, light = false) {
  const m = building.atl,
    p = residencePlan(m);
  if (building.t === GARDEN) return hedgerow(m, base, near, fine, grade({ footprint, groundAt, offset }, m), offset, light);
  if (m.setback < 0) near = fine = null; // no street passes it (metro/architecture/homes.js REMOTE)
  const { lift, at } = grade({ footprint, groundAt, offset }, m, p.entry);
  const b = local(base, m, offset, lift),
    g = local(near, m, offset, lift);
  if (g) {
    g.land = at;
    g.close = fine || null;
  }
  if (m.flank && !light) border(g, m);
  if (m.form >= REGIONAL || own[m.form]) return regional(m, b, g, light, own[m.form], p);
  const c = colours(m);
  elevations(b, g, m, p, c, light);
  roofs(b, g, m, p, c, light);
  porch(b, g, m, p, c, light);
  if (m.wings) ells({ b, g, m, c: { ...c, trim: c.accent }, light }, p, p.n, c.wall);
}
