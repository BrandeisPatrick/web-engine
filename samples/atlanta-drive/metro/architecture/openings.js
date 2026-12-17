// Recessed windows use the same interior shader and dusk filtering as the
// rest of the map. Only the casing, shutters, lintel and sill need geometry.
import { finish, shade, iron, brass, dim, lamp } from './masonry.js';

const glass = finish(0x354547),
  oak = finish(0x563927);
export function sash(g, x, y, z, w, h, paint, shutters, divided, stone, light) {
  const t = stone ? 0.107 : 0.08,
    k = w / 2;
  if (light) g.panel(x, y - t, z + 0.077, w + 0.32, t, paint);
  else g.box(x, y - t, z + 0.062, w + 0.32, t, 0.155, paint, 'flrt');
  const head = stone ? 0.18 : 0.109;
  if (light) g.panel(x, y + h, z + 0.067, w + 0.26, head, paint);
  else g.box(x, y + h, z + 0.047, w + 0.26, head, 0.119, paint, 'flrt');
  for (const s of [-1, 1]) {
    g.panel(x + s * (k + t * 0.5), y, z + 0.042, t, h, paint);
    if (shutters) {
      const width = Math.min(w * 0.42, 0.48);
      g.panel(x + s * (k + t + width * 0.5 + 0.037), y - 0.02, z + 0.066, width, h + 0.05, shutters);
    }
  }
  if (divided) {
    const divisions = w > 1.6 ? 3 : 2;
    for (let i = 1; i < divisions; i++) g.panel(x + w * (i / divisions - 0.5), y, z + 0.049, 0.034, h, paint);
    g.panel(x, y + h * 0.5 - 0.031, z + 0.052, w, 0.062, paint);
    if (!light) {
      for (const f of [0.25, 0.75]) g.panel(x, y + h * f - 0.014, z + 0.048, w, 0.029, paint);
    }
  }
}

// x, y = bottom centre of the leaf. The arch is a deeper stone surround,
// never a painted door on an uninterrupted field of glass.
export function door(g, x, y, z, paint, trim, heavy = false) {
  const w = heavy ? 1.56 : 1.04,
    height = heavy ? 2.52 : 2.18;
  g.panel(x, y, z + 0.035, w + 0.22, height + 0.16, shade);
  g.panel(x, y, z + 0.052, w, height, paint, 0, 0, 1, 1);
  g.box(x, y + height + 0.03, z + 0.088, w + 0.37, 0.139, 0.19, trim, 'flrt');
  for (const s of [-1, 1]) {
    g.box(x + s * (w / 2 + 0.086), y, z + 0.073, 0.125, height + 0.06, 0.147, trim, 'flr');
    if (heavy) {
      g.panel(x + s * w * 0.25, y + 0.77, z + 0.064, w * 0.4, 1.49, glass);
      g.panel(x + s * w * 0.25, y + 1.58, z + 0.083, w * 0.4, 0.054, oak);
    }
  }
  if (!heavy) {
    g.panel(x, y + 1.49, z + 0.081, w * 0.87, 0.61, glass);
    for (const f of [-0.15, 0.15]) g.panel(x + w * f, y + 1.49, z + 0.092, 0.037, 0.61, trim);
    g.panel(x, y + 1.76, z + 0.092, w * 0.87, 0.037, trim);
  } else g.panel(x, y, z + 0.092, 0.058, height, oak);
  g.box(x + (heavy ? 0.11 : w * 0.37), y + 0.9, z + 0.099, 0.075, heavy ? 0.36 : 0.156, 0.105, brass, 'flrt');
}

export function sconce(g, x, y, z) {
  g.box(x, y, z + 0.14, 0.18, 0.29, 0.19, lamp, 'flr');
  for (const dy of [-0.055, 0.29]) g.box(x, y + dy, z + 0.14, 0.246, 0.057, 0.243, iron, 'flrt');
}

// Round headed opening, extruded all the way to the shadowed reveal.
// Arc stones have separate keystones. The spandrel is filled above the arch.
export function arch(g, x, y, z, r, depth, band, face, wall, trim, segments = 12) {
  const outer = r + band,
    top = y + outer + 0.24;
  const inner = dim(trim, 0.6);
  for (let i = 0; i < segments; i++) {
    const a = (i * Math.PI) / segments,
      b = ((i + 1) * Math.PI) / segments;
    const c = Math.cos(a),
      d = Math.sin(a),
      u = Math.cos(b),
      v = Math.sin(b);
    const t = (a + b) / 2,
      crown = Math.abs(t - Math.PI / 2) < Math.PI / segments;
    const xa = x + c * outer,
      xb = x + u * outer,
      ya = y + d * outer,
      yb = y + v * outer;
    const P = [x + c * r, y + d * r, z],
      Q = [x + u * r, y + v * r, z];
    g.poly([P, Q, [Q[0], Q[1], z - depth], [P[0], P[1], z - depth]], [-Math.cos(t), -Math.sin(t), 0], inner);
    g.poly(
      [
        [xa, ya, z],
        [xb, yb, z],
        [xb, top, z],
        [xa, top, z],
      ],
      [0, 0, 1],
      wall
    );
    const f = crown ? 0.115 : 0.062;
    g.poly(
      [
        [P[0], P[1], z + f],
        [Q[0], Q[1], z + f],
        [xb, yb, z + f],
        [xa, ya, z + f],
      ],
      [0, 0, 1],
      i % 2 ? trim : dim(trim, 0.89)
    );
    g.poly([[P[0], P[1], z + f], [Q[0], Q[1], z + f], Q, P], [-Math.cos(t), -Math.sin(t), 0], trim);
    if (face)
      g.poly(
        [
          [x, y, z - depth],
          [P[0], P[1], z - depth],
          [Q[0], Q[1], z - depth],
        ],
        [0, 0, 1],
        face
      );
  }
}

// Treads sit above the walk, with a darker vertical riser on each.
export function stairs(g, x, z, w, h, material, steps = Math.ceil(h / 0.175)) {
  const lip = dim(material, 0.83),
    rise = h / steps,
    run = 0.305;
  for (let i = 0; i < steps; i++) {
    const top = h - i * rise;
    g.box(x, -0.06, z + (i + 0.5) * run, w, top + 0.06, run + 0.006, lip, 'flr');
    g.floor(x, top, z + (i + 0.5) * run, w + 0.035, run + 0.028, material);
  }
  return steps * run;
}
