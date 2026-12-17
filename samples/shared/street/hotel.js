// Peachtree side of the Rondelle. The five bays, bronze canopy and its two piers follow tower_cylinder
// in tools/blender/landmarks/atlanta.py. The arcade glass is recessed 3 m from the building line.
import { brass, cream, enamel, glass, ink, lamp, lit, metal, TAU, trim } from './model.js';
import { pendant, picture, plant, sconce, stone, urn } from './fixtures.js';

const green = metal(0x205155, 0.43), warm = lit(0xffdfa9, 0.62, 0.14);
const pitch = Math.hypot(43.4, 0.1) / 5;
const paving = 0.17;

function canopy(b) {
  const c = b.close, f = b.fine;
  // Broad enamel and fine metal edges on all three exposed faces.
  b.box(0, 5.775, 5.213, 24.036, 0.528, 0.052, green);
  b.panel(0, 5.78, 5.246, 4.37, 0.52, b.print('RONDELLE', 1.28, 0.2));
  for (const s of [-1, 1]) {
    const end = b.at(s * 12.015, 5.775, 2.6, s * Math.PI / 2);
    end.box(0, 0, 0, 5.216, 0.528, 0.044, green);
    end.panel(0, 0, 0.03, 4.19, 0.52, b.print('RONDELLE', 1.28, 0.2));
    c.box(s * 7.18, 5.775, 5.257, 9.41, 0.032, 0.044, brass);
    for (const d of [0.11, 5.09]) c.box(0, 5.212, d, 24.02, 0.205, 0.19, green);
    b.box(s * 11.93, 5.21, 2.6, 0.17, 0.20, 5.17, green);
    c.box(s * 11.92, 5.108, 2.6, 0.125, 0.055, 5.15, brass);
  }
  // Coffer grid, pale panels, downlights and linear coves. Real shadow breaks along the leading edge.
  b.box(0, 5.248, 2.60, 23.77, 0.068, 4.94, 0xbda485, 'u');
  for (let i = -6; i <= 6; i++) b.box(i * 1.98, 5.209, 2.6, 0.104, 0.168, 5.00, trim, 'frblu');
  for (const d of [0.36, 2.59, 4.84]) b.box(0, 5.17, d, 23.85, 0.136, 0.107, trim);
  for (const d of [0.51, 4.69]) b.box(0, 5.17, d, 23.73, 0.062, 0.086, lamp);
  for (let i = -6; i < 6; i++) {
    const x = (i + 0.5) * 1.98;
    for (const d of [1.56, 3.66]) {
      c.round(x, 5.17, d, 0.178, 0.096, green, 8, 0.178, 'b');
      c.round(x, 5.11, d, 0.127, 0.038, lamp, 8, 0.127, 'b');
      if (b.desk) for (const s of [-1, 1]) f.box(x + s * 0.78, 5.20, d, 0.038, 0.045, 1.80, brass, 'u');
    }
  }
  for (const s of [-1, 1]) {
    const col = b.at(s * 10, 0, 4.45);
    // Corner strips and fluted cladding around the existing bronze supports.
    for (let i = 0; i < 4; i++) {
      const face = col.at(0, 0, 0, i * Math.PI / 2);
      face.box(0, 2.89, 0.304, 0.62, 3.88, 0.04, green, 'frl');
      for (const x of [-0.276, 0.276]) face.close.box(x, 2.89, 0.341, 0.036, 3.88, 0.045, brass, 'frl');
      for (let k = -2; k <= 2; k++) face.fine.box(k * 0.083, 2.89, 0.334, 0.027, 3.87, 0.029, enamel, 'frl');
      face.close.box(0, 0.27, 0.41, 0.885, 0.20, 0.06, enamel, 'frlt');
    }
    picture(col.at(0, 3.19, 0.398), 'R', 0.568, 0.568, brass, 1.15, 0.023);
    // Braced, double-sided hanging standard. The projecting foot sits on the sidewalk.
    const banner = col.at(0, 0, -1.185, s * Math.PI / 2);
    for (const y of [2.32, 4.70]) banner.box(0, y, 0, 1.51, 0.051, 0.051, brass);
    banner.box(0, 3.51, 0, 1.17, 2.35, 0.045, green);
    for (const yaw of [0, Math.PI]) banner.at(0, 0, 0, yaw).panel(0, 3.51, 0.026, 1.155, 2.334, b.print('hotelBanner', 0.65, 0.08));
    c.beam([s * 10, 4.80, 4.14], [s * 10, 4.69, 2.89], 0.046, brass);
  }
}

function revolving(b) {
  const r = 1.266, n = b.desk ? 24 : 16, c = b.close;
  for (const [y, h, radius, mat] of [[0.024, 0.048, r + 0.055, trim], [2.568, 0.086, r + 0.04, lamp],
    [2.707, 0.212, r + 0.11, green], [2.837, 0.055, r + 0.146, brass]]) {
    b.round(0, y, 0, radius, h, mat, n, radius, 'tb');
  }
  b.round(0, 1.305, 0, 0.079, 2.564, brass, 10);
  for (let i = 0; i < n; i++) {
    const a = TAU * (i + 0.5) / n;
    if (Math.abs(Math.cos(a)) > 0.80) continue;
    const p = b.at(0, 0, 0, a), w = 2 * r * Math.sin(Math.PI / n), z = r * Math.cos(Math.PI / n);
    p.panel(0, 1.302, z, w, 2.50, glass);
    p.box(0, 0.195, z, w + 0.012, 0.248, 0.05, trim);
    p.close.box(0, 1.094, z, w + 0.01, 0.038, 0.037, brass);
    if (i % 2 === 0) p.close.box(-w / 2, 1.315, z, 0.032, 2.52, 0.032, brass);
  }
  for (let i = 0; i < 4; i++) {
    const wing = b.at(0, 0, 0, i * Math.PI / 2 + 0.35);
    wing.box(1.197, 1.29, 0, 0.048, 2.48, 0.062, brass);
    wing.panel(0.611, 1.29, 0, 1.16, 2.46, glass);
    for (const y of [0.115, 1.08, 2.46]) wing.box(0.622, y, 0, 1.201, 0.065, 0.056, brass);
    wing.close.box(0.65, 1.08, 0.08, 0.80, 0.042, 0.042, trim);
  }
  c.round(0, 2.499, 0, 0.13, 0.064, trim, 10, 0.13, 'b');
}

function arcade(b, middle) {
  // The opening between concrete piers. Bring the floor to the same height as the walk.
  const c = b.close, f = b.fine;
  b.box(0, -0.105, -1.35, 7.05, 0.225, 3.31, 0x9f907c, 'frlt');
  b.box(0, 4.90, -1.45, 6.94, 0.105, 3.04, 0x82705c);
  b.panel(0, 2.38, -2.92, 6.83, 4.76, b.print(middle ? 'hotelDoors' : 'curtain', 0.62, 0.26));
  for (const k of [-1, 1]) {
    b.box(k * 3.35, 2.486, -1.44, 0.156, 4.97, 3.0, trim);
    if (middle) {
      const door = b.at(k * 2.36, 0, -0.58);
      door.panel(0, 1.36, 0, 1.77, 2.72, glass);
      for (const s of [-1, 1]) door.box(s * 0.899, 1.35, 0, 0.089, 2.7, 0.104, green);
      door.box(0, 0.187, 0, 1.79, 0.357, 0.10, trim);
      door.box(0, 1.18, 0, 1.72, 0.055, 0.105, green);
      door.close.round(-k * 0.622, 1.216, 0.132, 0.034, 1.24, brass, 8, 0.034, 'tb');
      for (const y of [0.709, 1.729]) door.close.box(-k * 0.622, y, 0.083, 0.052, 0.052, 0.14, brass);
    } else {
      const corner = b.at(k * 1.59, 0, -1.696);
      pendant(corner.at(0, 4.88, 0), k > 0 ? 1.51 : 1.74);
      c.box(k * 1.61, 0.47, -1.86, 2.114, 0.89, 0.98, 0x763e33);
      c.box(k * 1.61, 0.89, -2.25, 2.19, 0.498, 0.266, 0xa65a43);
    }
  }
  if (middle) {
    revolving(b.at(0, 0, -0.56));
    b.box(0, 0.014, 1.40, 3.64, 0.025, 1.445, green);
    for (const x of [-1.755, 1.755]) c.box(x, 0.029, 1.4, 0.036, 0.01, 1.362, brass, 't');
  } else {
    b.panel(0, 1.369, -0.37, 6.615, 2.71, glass);
    b.box(0, 0.265, -0.373, 6.72, 0.544, 0.20, green);
    b.box(0, 0.565, -0.359, 6.80, 0.064, 0.285, brass);
    for (let j = -1; j <= 1; j++) b.box(j * 1.65, 1.57, -0.37, 0.066, 2.21, 0.104, green);
    for (const x of [-2.35, 0.10, 2.25]) {
      c.round(x, 0.728, -0.71, 0.16, 0.36, trim, 8, 0.241);
      plant(f, x, 0.879, -0.71, 0.57, x + 4, true);
    }
  }
  // Clerestory and ornate window head.
  b.box(0, 2.764, -0.356, 6.85, 0.183, 0.32, green);
  b.box(0, 2.872, -0.34, 6.85, 0.047, 0.365, brass);
  b.panel(0, 3.85, -0.37, 6.61, 1.96, glass);
  for (let i = -4; i <= 4; i++) b.box(i * 0.817, 3.866, -0.377, 0.055, 1.96, 0.129, green);
  if (middle) {
    b.box(0, 3.837, -0.269, 6.67, 0.92, 0.2, green);
    b.panel(0, 3.833, -0.16, 6.41, 0.793, b.print('RONDELLE', 1.29, 0.21));
  }
  b.box(0, 4.78, -0.328, 6.91, 0.073, 0.36, warm);
}

function porterCart(b) {
  const c = b.close;
  b.box(0, 0.20, 0, 1.12, 0.128, 0.67, brass);
  b.box(0, 0.265, 0, 1.06, 0.048, 0.61, 0x893b36);
  for (const d of [-0.283, 0.283]) {
    const rail = [[-0.504, 0.24, d], [-0.504, 1.378, d], [-0.461, 1.528, d], [-0.348, 1.652, d],
      [0, 1.75, d], [0.348, 1.652, d], [0.461, 1.528, d], [0.504, 1.378, d], [0.504, 0.24, d]];
    for (let i = 1; i < rail.length; i++) b.beam(rail[i - 1], rail[i], 0.035, brass);
    for (const x of [-0.408, 0.408]) c.box(x, 0.089, d, 0.108, 0.178, 0.095, ink);
  }
  b.box(0, 1.748, 0, 0.049, 0.048, 0.63, brass);
  for (const [x, w, h, color] of [[-0.186, 0.492, 0.683, 0x903c2a], [0.258, 0.337, 0.511, 0x1f4746]]) {
    b.box(x, 0.286 + h / 2, 0, w, h, 0.427, color);
    for (const s of [-1, 1]) c.box(x + s * w * 0.291, 0.29 + h / 2, 0, 0.036, h + 0.012, 0.433, trim);
    c.box(x, 0.324 + h, 0, 0.151, 0.066, 0.035, ink);
  }
}

export function rondelle(b) {
  canopy(b);
  for (let i = -2; i <= 2; i++) arcade(b.at(i * pitch, paving, 0), i === 0);
  for (const s of [-1, 1]) {
    for (const k of [0.5, 1.5]) {
      const wall = b.at(s * k * pitch, 0, 0.055);
      sconce(wall.at(0, 3.311, 0));
      wall.box(0, 0.54, 0, 1.87, 0.81, 0.12, stone);
      wall.close.box(0, 0.96, 0.062, 1.899, 0.068, 0.17, trim);
    }
    urn(b.at(s * 4.365, paving, 0.759), 1.18);
    urn(b.at(s * 9.96, paving, 3.47), 0.86);
  }
  porterCart(b.at(5.752, paving, 1.108, 0.37));
  const stand = b.at(-6.61, paving, 3.90, 0.32);
  stand.box(0, 0.588, 0, 0.724, 1.176, 0.47, green);
  stand.box(0, 1.20, 0, 0.81, 0.063, 0.558, brass);
  picture(stand.at(0, 0.674, 0.254), 'valet', 0.538, 0.552, trim, 0.56);
}
