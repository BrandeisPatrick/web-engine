// A lot's proportions come from the same street edge used to orient the
// front door. Short paths stay inside the yard, even on oblique lots.
import { PBR } from '@vibe/engine/world';
import { clamp, hash } from './layout.js';
import { chart } from './palettes.js';
import { finish, flags, dim, iron, brick, chalk } from './masonry.js';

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
  const { nx, nz } = g,
    cx = g.x + nz * x + nx * z,
    cz = g.z - nx * x + nz * z;
  const a = buf.v(
    cx + 0.1 * r,
    height,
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
      h,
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
      -0.07,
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
  if (flowers)
    for (let i = 0; i < 12; i++) {
      const f = i * 2.4,
        d = r * (0.36 + (0.53 * ((i * 3) % 7)) / 6),
        u = x + Math.cos(f) * d;
      const v = z + Math.sin(f) * d * 0.82,
        y = height * (1.01 - (0.28 * d) / r);
      const p = azalea[(i + seed) % azalea.length];
      g.poly(
        [
          [u - 0.084, y + 0.024, v],
          [u, y + 0.104, v - 0.07],
          [u + 0.085, y + 0.024, v],
          [u, y - 0.054, v + 0.063],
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

function ribbon(g, x, z0, end, w, paint, y) {
  if (end < z0 + 0.3) return;
  const n = Math.max(1, Math.round((end - z0) / 2.16));
  const h = (end - z0) / n;
  g.floor(x, y, z0 + (end - z0) / 2, w, end - z0, dim(paint, 0.51));
  for (let i = 0; i < n; i++) g.floor(x, y + 0.012, z0 + h * (i + 0.5), w - 0.019, h - 0.027, paint);
}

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
  if(L>6&&Math.abs(m.skew)<.28&&(m.seed&3)!==0&&m.w>8.8){
    const lane=(door>0?-1:1)*(m.w/2+1.93), endZ=end(lane)-.42;
    put(lane,f-3.8,lane,endZ,2.78);
    if(endZ>f+3.6&&Math.abs(lane-door)<11){
      const v=Math.max(foot+.85,f+1.56);
      put(lane,v,door,v,1.04);
    }
  }
}

// White pickets a step behind the public walk, open at the path and the drive.
function fence(g, m, end, gaps, light) {
  const edge = m.w / 2 + 1.1,
    pitch = light ? 0.36 : 0.19,
    n = Math.floor((2 * edge) / pitch),
    at = u => end(u) - 0.55,
    open = u => gaps.some(([a, b]) => u > a && u < b);
  let from = null;
  for (let i = 0; i <= n; i++) {
    const u = -edge + i * pitch;
    if (i < n && !open(u)) {
      from ??= u;
      const w = light ? 0.17 : 0.09,
        z = at(u);
      g.poly([[u - w / 2, 0.02, z], [u + w / 2, 0.02, z], [u + w / 2, 0.8, z], [u, 0.9, z], [u - w / 2, 0.8, z]], [0, 0, 1], chalk);
      continue;
    }
    if (from === null) continue;
    const a = from - 0.05,
      b = u - pitch + 0.05;
    from = null;
    if (b - a < 0.3) continue;
    for (const y of [0.2, 0.6]) {
      const back = -0.035;
      for (const s of [1, -1]) g.poly([[a, y, at(a) + back], [b, y, at(b) + back], [b, y + 0.09, at(b) + back], [a, y + 0.09, at(a) + back]], [0, 0, s], chalk);
    }
    for (const x of [a, b]) g.box(x, -0.05, at(x) - 0.03, 0.12, 1.1, 0.12, chalk);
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
  if (L > 0.8 && L < 35 && end(door) > foot) {
    const gaps = [];
    gardenPaths(m,door,foot,(x,z,x1,z1,w)=>{
      if(x===x1)gaps.push([x-w/2-.2,x+w/2+.2]);
      if(x!==x1)g.floor((x+x1)/2,.069,z,Math.abs(x-x1),w,flags);
      else if(x===door)ribbon(g,x,z,z1,w,flags,.043);
      else ribbon(g,x,z,z1,w,drive,.032);
    },garage);
    if (L > 2.6 && L < 16 && (hash(seed, 61) & 255) / 256 < chart(m).fence) fence(g, m, end, gaps, light);
    if (L > 5 && seed & 16 && !light) {
      const x = Math.min(edge, door + 1.56),
        d = end(x) - 1.26;
      g.box(x, -0.05, d, 0.14, 1.15, 0.14, chalk);
      g.box(x, 1.05, d, 0.29, 0.255, 0.5, iron);
      g.panel(x, 1.16, d + 0.256, 0.2, 0.024, chalk);
    }
  }

  const rows = beds || [
    [-edge, door - width * 0.5 - 0.18, f],
    [door + width * 0.5 + 0.18, edge, f],
  ];
  for (const [n, [l, r, wall]] of rows.entries()) {
    if (r - l < 0.76) continue;
    const d = wall + 0.46;
    g.floor((l + r) * 0.5, 0.034, d, r - l, 1.42, bed);
    const count = clamp(Math.ceil((r - l) / (light ? 1.69 : formal ? 1.12 : 1.32)), 1, light ? 4 : formal ? 8 : 6);
    if (formal) g.box((l + r) / 2, -0.05, d + 0.62, r - l - 0.1, 0.5, 0.42, dim(leaf[1], 0.9), 'flrt');
    for (let i = 0; i < count; i++) {
      const v = hash(seed + (beds ? n + 3 : n ? 1 : -1), i);
      const u = l + ((i + 0.5) * (r - l)) / count;
      if (formal) {
        shrub(g, u, d - 0.08, Math.min(1.25, (r - l) / count + 0.2), 1.02, seed, false);
        continue;
      }
      shrub(
        g,
        u,
        d + (v % 9) * 0.055,
        Math.min(2.14, (r - l) / count + (plain ? 0.2 : 0.63)),
        0.65 + (v % 16) * 0.037,
        v,
        !light && !plain && v % 3 !== 0
      );
      if (!light && !plain && v % 3 === 0) shrub(g, u + 0.26, d + 0.86, 0.85, 0.54, v >>> 2, true);
    }
  }
  if (!light && !beds && L > 5.5 && (seed & 7) === 3) {
    for (const s of [-1, 1]) {
      const l = s < 0 ? -edge : door + 1.18,
        r = s < 0 ? door - 1.18 : edge;
      if (r - l < 0.8) continue;
      const z = f + Math.min(4.6, L - 1.4);
      g.box((l + r) / 2, -0.08, z, r - l, 0.41, 0.28, brick);
      g.box((l + r) / 2, 0.33, z, r - l + 0.06, 0.066, 0.33, flags);
      const x = s < 0 ? r - 0.18 : l + 0.18;
      g.box(x, -0.05, z, 0.4, 0.85, 0.41, brick);
      g.box(x, 0.78, z, 0.48, 0.085, 0.5, flags);
    }
  }
}
