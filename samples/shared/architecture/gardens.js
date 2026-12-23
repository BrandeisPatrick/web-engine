// A lot's proportions come from the same street edge used to orient the
// front door. Short paths stay inside the yard, even on oblique lots.
// On a hill everything here lies on the ground the lot has (g.land, grade.js).
import { PBR } from '@vibe/engine/world';
import { clamp, hash } from './layout.js';
import { chart } from './palettes.js';
import { finish, flags, dim, iron, brick, chalk } from './masonry.js';
import { part } from './parts.js';

const bed = finish(0x624434, PBR.CONCRETE_ROUGH);
const drive = finish(0xbdb8ad, PBR.CONCRETE_PANEL);
const leaf = [0x84a44f, 0x63853f, 0x72a555, 0x5e8b50, 0x658746].map(c => finish(c, PBR.PLAIN, -17));
const azalea = [0xe995a9, 0xffdcde, 0xbd4367].map(c => finish(c, PBR.PLAIN, -18));

// Layered, uneven domes with a low dark edge. Vertex normals and shade vary
// over the crown. Work in a plant's local metres so the leaf noise retains
// its precision even on streets several kilometres from the game origin.
export function shrub(g, x, z, width, height, seed, flowers = false) {
  const paint = leaf[seed % leaf.length],
    buf = g.buf,
    n = 7,
    r = width * 0.5;
  const { nx, nz, y } = g,
    cx = g.x + nz * x + nx * z,
    cz = g.z - nx * x + nz * z;
  const a = buf.v(
    cx + 0.1 * r,
    y + height,
    cz - 0.12 * r,
    0,
    1,
    0,
    0.1 * r + 0.65 * height,
    -0.12 * r - 0.71 * height,
    paint.info,
    dim(paint, 1.58).tint
  );
  for (let i = 0; i < n; i++) {
    const f = (2 * Math.PI * i) / n;
    const dx = Math.cos(f),
      dz = Math.sin(f),
      k = (hash(seed, i) & 255) / 255;
    const q = r * (0.8 + k * 0.33),
      h = height * (0.49 + 0.36 * k);
    const shade = dim(paint, 0.76 + 0.87 * k);
    buf.v(
      cx + dx * q * 0.92,
      y + h,
      cz + dz * q * 0.75,
      dx * 0.852,
      0.524,
      dz * 0.852,
      dx * q * 0.92 + 0.65 * h,
      dz * q * 0.75 - 0.71 * h,
      paint.info,
      shade.tint
    );
    buf.v(
      cx + dx * q * 0.96,
      y - 0.07,
      cz + dz * q * 0.81,
      dx,
      0,
      dz,
      dx * q * 0.96,
      dz * q * 0.81,
      paint.info,
      dim(paint, 0.39).tint
    );
    if (i) {
      const v = a + 1 + 2 * i;
      buf.tri(a, v - 2, v);
      buf.quad(v - 2, v, v + 1, v - 1);
    }
  }
  buf.tri(a, a + n * 2 - 1, a + 1);
  buf.quad(a + n * 2 - 1, a + 1, a + 2, a + n * 2);
  if (flowers) {
    g = g.fine;
    for (let i = 0; i < 12; i++) {
      const f = i * 2.4,
        d = r * (0.36 + (0.53 * ((i * 3) % 7)) / 6),
        u = x + Math.cos(f) * d;
      const v = z + Math.sin(f) * d * 0.82,
        top = height * (1.01 - (0.28 * d) / r);
      const p = azalea[(i + seed) % azalea.length];
      g.poly(
        [
          [u - 0.084, top + 0.024, v],
          [u, top + 0.104, v - 0.07],
          [u + 0.085, top + 0.024, v],
          [u, top - 0.054, v + 0.063],
        ],
        [0, 0.65, 0.76],
        p,
        [
          [0, 0.5],
          [0.5, 1],
          [1, 0.5],
          [0.5, 0],
        ]
      );
    }
  }
}

// Slabs laid on the ground, station by station: each takes the ground's height at both of its edges.
function ribbon(g, x, z0, end, w, paint, y, light) {
  if (end < z0 + 0.3) return;
  const n = Math.max(1, Math.round((end - z0) / (light ? 6 : 2.16))),
    h = (end - z0) / n,
    l = x - w / 2,
    r = x + w / 2,
    seam = dim(paint, 0.51);
  let from = [on(g, l, z0), on(g, r, z0)];
  for (let i = 0; i < n; i++) {
    const a = z0 + h * i,
      b = a + h,
      to = [on(g, l, b), on(g, r, b)];
    const slab = (q, dy, p) => {
      const u = l + q,
        v = r - q,
        s = a + q,
        t = b - q;
      g.poly([[u, from[0] + dy, s], [u, to[0] + dy, t], [v, to[1] + dy, t], [v, from[1] + dy, s]], [0, 1, 0], p, [[0, 0], [0, h], [w, h], [w, 0]]);
    };
    slab(0, y, seam);
    slab(0.012, y + 0.012, paint);
    from = to;
  }
}
export const on = (g, u, v) => (g.land ? g.land(u, v) : 0);
// The frame with its zero on the ground at a point of the lot.
const down = (g, u, v) => (g.land ? g.up(g.land(u, v)) : g);

// The renderer and the planting mask share the same path rectangles.
// A parallel side drive always stops a little short of the public walk.
// With a garage towards the street, the drive starts at its door and a short
// walk joins the steps to it.
export function gardenPaths(m,door,foot,put,garage) {
  const f=m.d/2, L=m.setback;
  const end=u=>f+L+m.skew*u;
  if(L<=.8||L>=35||end(door)<=foot)return;
  if(garage){
    const {x,w,z}=garage, s=Math.sign(door-x)||1, stop=end(x)-.42;
    if(stop>z+.6)put(x,z+.02,x,stop,w);
    const v=foot+.62, edge=x+s*w/2;
    if(stop>v+1.4&&Math.abs(door-edge)>.4){
      put(door,foot-.06,door,v+.6,1.29);
      put(edge,v,door-s*.64,v,1.2);
    } else put(door,foot-.06,door,end(door),1.29);
    return;
  }
  put(door,foot-.06,door,end(door),1.29);
  const beside=door>0?-1:1, clear=s=>!(m.tight&(s>0?1:2))&&!m.wings?.some(q=>q.side===(s>0?1:3)&&q.b>f-6), way=clear(beside)?beside:clear(-beside)?-beside:0;
  if(m.drive||(way&&L>6&&Math.abs(m.skew)<.28&&(m.seed&3)!==0&&m.w>8.8)){
    const lane=m.drive?m.drive.u:way*(m.w/2+1.93), endZ=end(lane)-.42;
    put(lane,m.drive?m.drive.v:f-3.8,lane,endZ,2.78);
    if(endZ>f+3.6&&Math.abs(lane-door)<11){
      const v=Math.max(foot+.85,f+1.56);
      put(lane,v,door,v,1.04);
    }
  }
}

// The walk from the drive to the steps, over the ground between them.
function across(g, l, r, z, w) {
  const n = Math.max(1, Math.round((r - l) / 2.2)),
    k = (r - l) / n;
  for (let i = 0; i < n; i++) {
    const a = l + k * i,
      b = a + k,
      p = (u, v) => [u, on(g, u, v) + 0.069, v];
    g.poly([p(a, z - w / 2), p(a, z + w / 2), p(b, z + w / 2), p(b, z - w / 2)], [0, 1, 0], flags, [[0, 0], [0, w], [k, w], [k, 0]]);
  }
}

// White pickets a step behind the public walk, open at the path and the drive.
export function fence(g, m, end, gaps, light) {
  const edge = m.w / 2 + 1.1,
    pitch = light ? 0.36 : 0.19,
    n = Math.floor((2 * edge) / pitch),
    at = u => end(u) - 0.55,
    posts = Array.from({ length: 5 }, (_, i) => on(g, edge * (i / 2 - 1), at(edge * (i / 2 - 1)))),
    low = u => {
      const t = clamp((u / edge + 1) * 2, 0, 3.999),
        i = Math.floor(t);
      return posts[i] + (posts[i + 1] - posts[i]) * (t - i);
    },
    close = g.fine,
    open = u => gaps.some(([a, b]) => u > a && u < b);
  let from = null;
  for (let i = 0; i <= n; i++) {
    const u = -edge + i * pitch;
    if (i < n && !open(u)) {
      from ??= u;
      const w = light ? 0.17 : 0.09,
        z = at(u),
        y = low(u);
      close.poly([[u - w / 2, y + 0.02, z], [u + w / 2, y + 0.02, z], [u + w / 2, y + 0.8, z], [u, y + 0.9, z], [u - w / 2, y + 0.8, z]], [0, 0, 1], chalk);
      continue;
    }
    if (from === null) continue;
    const a = from - 0.05,
      b = u - pitch + 0.05;
    from = null;
    if (b - a < 0.3) continue;
    for (const y of [0.2, 0.6]) {
      const back = -0.035;
      const p = low(a) + y,
        q = low(b) + y;
      for (const s of [1, -1]) g.poly([[a, p, at(a) + back], [b, q, at(b) + back], [b, q + 0.09, at(b) + back], [a, p + 0.09, at(a) + back]], [0, 0, s], chalk);
    }
    for (const x of [a, b]) g.up(low(x)).box(x, 0, at(x) - 0.03, 0.12, 1.05, 0.12, chalk);
  }
}

// The low granite wall of the old streetcar suburbs, along the public walk, with ivy on the bank it holds.
const rock = [0xb9b3a8, 0xa9a7a2, 0xc2b49c].map(c => finish(c, PBR.CONCRETE_ROUGH));
export function rubble(g, m, end, gaps, seed) {
  const edge = m.w / 2 + 1.3,
    paints = { stone: rock[seed % 3], joint: dim(rock[seed % 3], 0.3) },
    a = -Math.atan(m.skew),
    long = Math.hypot(1, m.skew);
  const cuts = [[-Infinity, -edge], ...gaps.slice().sort((p, q) => p[0] - q[0]), [edge, Infinity]];
  for (let i = 1; i < cuts.length; i++) {
    const l = cuts[i - 1][1],
      r = cuts[i][0];
    if (r - l < 0.9) continue;
    const n = Math.max(1, Math.round((r - l) / 1.5)),
      k = (r - l) / n;
    // From further off the wall is one plain block a little behind its stones.
    const c = (l + r) / 2;
    g.up(on(g, c, end(c))).spin(c, end(c) - 0.34, a).box(0, -0.1, 0, (r - l) * long - 0.1, 0.5, 0.2, dim(paints.stone, 0.72), 'flrt');
    let bank = null;
    for (let j = 0; j <= n; j++) {
      const u = l + k * j,
        z = end(u) - 0.42,
        back = z - 1.55,
        here = [[u, on(g, u, z + 0.3) + 0.44, z], [u, Math.max(on(g, u, back) + 0.03, on(g, u, z) + 0.05), back]];
      if (bank) g.poly([bank[1], bank[0], here[0], here[1]], [0, 0.97, 0.24], leaf[3], [bank[1], bank[0], here[0], here[1]].map(p => [p[0], p[2]]));
      bank = here;
      if (j === n) break;
      const c = u + k / 2,
        v = end(c) - 0.3;
      part(g.up(on(g, c, v + 0.3)).spin(c, v, a), (seed >>> j) & 1 ? 'granite' : 'granite2', 0, 0, 0, paints, { sx: (k * long) / 1.5 });
      if (j % 2 === (seed & 1)) shrub(g.up(on(g, c, v - 0.8) + 0.2), c, v - 0.75, 1.3, 0.42, hash(seed, j + 40));
    }
    for (const [u, inner] of [[l + 0.2, cuts[i - 1][1] > -edge], [r - 0.2, cuts[i][0] < edge]])
      if (inner) part(g.up(on(g, u, end(u) - 0.3)).spin(u, end(u) - 0.3, a), 'block', 0, 0, 0, paints);
  }
}

/** The bed along the wall of a corner house that looks at its second street (m.flank), with evergreens and flowers before them. */
export function border(g, m) {
  if (!g) return;
  const { turn, room } = m.flank,
    side = turn % 2,
    half = (side ? m.w : m.d) / 2,
    long = side ? m.d * 0.78 : m.w,
    mid = side ? -m.d * 0.11 : 0,
    s = turn === 1 ? 1 : -1;
  const at = (t, o) => (side ? [s * (half + o), mid + t] : [t, -half - o]),
    n = Math.max(2, Math.round(long / 1.55)),
    k = long / n;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) * k - long / 2;
    if (m.wings?.some(q => q.side === turn && t + mid > q.a - 0.6 && t + mid < q.b + 0.6)) continue;
    const v = hash(m.seed + 7, i),
      [x, z] = at(t, 0.62 + (v % 7) * 0.03),
      strip = [at(t - k / 2, 0), at(t + k / 2, 0), at(t + k / 2, 1.25), at(t - k / 2, 1.25)].map(([a, b]) => [a, on(g, a, b) + 0.034, b]);
    g.poly(side && s > 0 ? strip : strip.reverse(), [0, 1, 0], bed);
    shrub(down(g, x, z), x, z, Math.min(1.9, k + 0.4), 0.7 + (v % 16) * 0.045, v, v % 3 === 0);
    if (room > 2.6 && v % 4 === 1) {
      const [a, b] = at(t + 0.3, 1.5);
      shrub(down(g, a, b), a, b, 0.85, 0.5, v >>> 3, true);
    }
  }
}

// beds: [left, right, wall] spans to plant, for fronts that step in and out.
// formal clips the shrubs to one size, plain leaves out the flowers.
export function garden(g, m, door, foot, width, light, { garage, beds, formal = false, plain = false } = {}) {
  if (!g) return;
  const f = m.d / 2,
    edge = m.w / 2,
    L = m.setback,
    seed = m.seed;
  const end = u => f + L + m.skew * u;
  let walled = false;
  if (L > 0.8 && L < 35 && end(door) > foot) {
    const gaps = [];
    gardenPaths(m,door,foot,(x,z,x1,z1,w)=>{
      if(x===x1)gaps.push([x-w/2-.2,x+w/2+.2]);
      if(x!==x1)across(g,Math.min(x,x1),Math.max(x,x1),z,w);
      else if(x===door)ribbon(g,x,z,z1,w,flags,.043,light);
      else ribbon(g,x,z,z1,w,drive,.032,light);
    },garage);
    if (L > 2.6 && L < 16) {
      const pick = (hash(seed, 61) & 255) / 256,
        { fence: pickets, granite = 0 } = chart(m);
      if (pick < pickets) fence(g, m, end, gaps, light);
      else if (!light && L > 3.6 && pick < pickets + granite * (on(g, door, f + 1) - on(g, door, end(door) - 0.4) > 0.12 ? 1.9 : 0.6)) {
        rubble(g, m, end, gaps, seed);
        walled = true;
      }
    }
    if (L > 5 && seed & 16 && !light) {
      const x = Math.min(edge, door + 1.56),
        d = end(x) - 1.26,
        post = down(g, x, d).fine;
      post.box(x, 0, d, 0.14, 1.1, 0.14, chalk);
      post.box(x, 1.05, d, 0.29, 0.255, 0.5, iron);
      post.panel(x, 1.16, d + 0.256, 0.2, 0.024, chalk);
    }
  }

  const rows = beds || [
    [-edge, door - width * 0.5 - 0.18, f],
    [door + width * 0.5 + 0.18, edge, f],
  ];
  for (const [n, [l, r, wall]] of rows.entries()) {
    if (r - l < 0.76) continue;
    const d = wall + 0.46;
    const corner = (u, v) => [u, on(g, u, v) + 0.034, v];
    g.poly([corner(l, d - 0.71), corner(l, d + 0.71), corner(r, d + 0.71), corner(r, d - 0.71)], [0, 1, 0], bed);
    const count = clamp(Math.ceil((r - l) / (light ? 1.69 : formal ? 1.12 : 1.32)), 1, light ? 4 : formal ? 8 : 6);
    if (formal) down(g, (l + r) / 2, d + 0.62).box((l + r) / 2, 0, d + 0.62, r - l - 0.1, 0.45, 0.42, dim(leaf[1], 0.9), 'flrt');
    for (let i = 0; i < count; i++) {
      const v = hash(seed + (beds ? n + 3 : n ? 1 : -1), i);
      const u = l + ((i + 0.5) * (r - l)) / count;
      if (formal) {
        shrub(down(g, u, d), u, d - 0.08, Math.min(1.25, (r - l) / count + 0.2), 1.02, seed, false);
        continue;
      }
      const root = down(g, u, d);
      shrub(
        root,
        u,
        d + (v % 9) * 0.055,
        Math.min(2.14, (r - l) / count + (plain ? 0.2 : 0.63)),
        0.65 + (v % 16) * 0.037,
        v,
        !light && !plain && v % 3 !== 0
      );
      if (!light && !plain && v % 3 === 0) shrub(root, u + 0.26, d + 0.86, 0.85, 0.54, v >>> 2, true);
    }
  }
  if (!light && !beds && !walled && L > 5.5 && (seed & 7) === 3) {
    for (const s of [-1, 1]) {
      const l = s < 0 ? -edge : door + 1.18,
        r = s < 0 ? door - 1.18 : edge;
      if (r - l < 0.8) continue;
      const z = f + Math.min(4.6, L - 1.4),
        q = down(g, (l + r) / 2, z);
      q.box((l + r) / 2, -0.08, z, r - l, 0.41, 0.28, brick);
      q.box((l + r) / 2, 0.33, z, r - l + 0.06, 0.066, 0.33, flags);
      const x = s < 0 ? r - 0.18 : l + 0.18;
      q.box(x, -0.05, z, 0.4, 0.85, 0.41, brick);
      q.box(x, 0.78, z, 0.48, 0.085, 0.5, flags);
    }
  }
}
