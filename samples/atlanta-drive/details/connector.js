// Mount the hardware on the plan's signs and the actual outside edge of each deck. No second
// sign layout, no added carriageway obstacles. Work in the shifted world until the model is placed.
import { BRIDGE, VIADUCT } from '@vibe/engine/world';
import { ink, lit, metal, surface } from '../../shared/street/model.js';

const zinc = metal(0x9babae, 0.5), steel = metal(0x475662, 0.49), dark = metal(0x33404a, 0.54);
const lamp = lit(0xffebca, 1.68, 0.23), white = lit(0xe6ecdd, 0.74), amber = lit(0xffaa36, 0.97);
const wet = surface(0x645f56, 0.87);
const area = (x, z) => x >= 880 && x <= 1200 && z >= -40 && z <= 760;

function panel(b, w, h, stand, overhead) {
  // Origin at bottom centre of the printed face. A shallow return, mitred frame, braces,
  // inspection bolts and a pair of floodlights on outboard arms.
  for (const sign of [-1, 1]) {
    const x = w * 0.5 * sign;
    b.box(x, h * 0.5, -0.066, 0.058, h + 0.058, 0.181, zinc);
    b.box(0, h * (sign > 0 ? 1 : 0), -0.066, w, 0.064, 0.181, zinc);
    b.close.box(0, h * (0.5 + sign * 0.265), -0.173, w - 0.13, 0.087, 0.151, dark);
    for (let k = 0; k < 5; k++) b.fine.box(x, h * (0.08 + 0.21 * k), 0.027, 0.037, 0.037, 0.017, dark);
    const u = sign * w * 0.327;
    b.close.box(u, h * 0.5, -0.19, 0.095, h - 0.043, 0.148, steel);
    if (stand) {
      const d = stand[sign < 0 ? 0 : 1];
      b.box(u, 1.028, -d, 0.24, 1.588, 0.09, zinc);
      for (const y of [0.389, 1.532]) b.box(u, y, -(d + 0.141) / 2, 0.125, 0.126, d - 0.057, steel);
      b.close.beam([u, 0.37, -d], [u, 1.523, -0.174], 0.074, steel);
    }
    if (!overhead) continue;
    const a = b.at(sign * w * 0.27, 0, 0);
    a.box(0, 0.038, 0.322, 0.063, 0.074, 1.052, steel);
    a.close.beam([0, 0.239, -0.171], [0, 0.009, 0.302], 0.043, zinc);
    a.box(0, 0.114, 0.823, 0.688, 0.141, 0.221, dark);
    a.box(0, 0.191, 0.801, 0.672, 0.036, 0.183, zinc);
    a.box(0, 0.211, 0.751, 0.591, 0.022, 0.083, lamp);
    a.close.box(0, 0.118, 0.705, 0.551, 0.082, 0.024, lamp);
    for (const u of [-0.325, 0.325]) a.fine.box(u, 0.142, 0.931, 0.028, 0.099, 0.035, zinc);
  }
}

// An edge is a pair of points on the inner face of an existing parapet. x runs along its length,
// z across the shoulder, increasing OUT of the roadway. Account for both the grade and skew.
function deckEdge(b, a, d, road, left, length, y0, y1) {
  const angle = Math.atan2(a[1] - d[1], d[0] - a[0]) + (left ? Math.PI : 0);
  const e = b.at((a[0] + d[0]) / 2, (y0 + y1) / 2, (a[1] + d[1]) / 2, angle);
  const [thickness, top] = BRIDGE.barrier, span = length * 0.5, lift = (y1 - y0) * (left ? -0.5 : 0.5);
  const depth = road ? BRIDGE.depth.freeway : BRIDGE.depth.other;
  const run = (f, y, z, w, h, material) => {
    f.beam([-span, y - lift, z], [span, y + lift, z], w, material, h);
  };
  // Top cap, galvanised service duct with a thin lower return, and the edge of the bottom flange.
  run(e, top - 0.043, thickness * 0.5, thickness + 0.061, 0.097, 0x9e9c93);
  run(e, -depth + 0.095, thickness, 0.184, 0.192, steel);
  run(e.close, -0.37, thickness + 0.056, 0.117, 0.154, zinc);
  run(e.close, -0.565, thickness + 0.067, 0.071, 0.069, dark);
  if (road) {
    run(e, top + 0.29, 0.23, 0.109, 0.112, zinc);
    run(e.close, 0.311, -0.017, 0.043, 0.054, wet);
  }
  const n = Math.max(1, Math.round(length / 5.6));
  for (let k = 0; k < n; k++) {
    const u = (k + 0.5) / n * 2 - 1;
    const p = e.at(span * u, lift * u, 0);
    p.close.box(0, -0.191, thickness + 0.006, 0.072, 1.942, 0.051, wet);
    p.close.box(0, -0.456, thickness + 0.102, 0.113, 0.495, 0.149, steel);
    for (const h of [-0.627, -0.262]) p.fine.box(0, h, thickness + 0.185, 0.061, 0.059, 0.038, zinc);
    if (road) {
      p.box(0, top + 0.149, 0.23, 0.149, 0.364, 0.139, steel);
      p.close.box(0, top + 0.036, 0.23, 0.298, 0.071, 0.297, zinc);
      p.close.box(0, 0.511, -0.01, 0.046, 0.761, 0.038, wet);
      // A raised marker has facets facing both directions, visible at the shallow angle from a car.
      p.box(0, 0.632, -0.05, 0.164, 0.295, 0.116, steel);
      for (const s of [-1, 1]) p.box(s * 0.086, 0.642, -0.05, 0.017, 0.207, 0.113, left ? amber : white);
    }
  }
  // Return the edge trim to the soffit on the viaduct. It lies inside the original girder depth.
  if (road) run(e.close, -depth + 0.069, thickness - 0.62, VIADUCT.web + 0.198, 0.139, dark);
}

// Only on intact barrier runs. Use the collider samples as the authority for gaps at ramps
// and where two roads join. Group adjacent segments so the renderer culls them a block at a time.
function deckFittings(models, { offset, world }) {
  const net = world.net, spans = new Map(), grid = new Map();
  const cell = (x, z) => Math.floor(x / 4) * 65536 + Math.floor(z / 4);
  for (const [x0, y0, x1, y1, z0, z1] of net.barriers) {
    const x = (x0 + x1) / 2, z = (z0 + z1) / 2;
    if (!area(x + offset.x, z + offset.z)) continue;
    for (const dx of [-1, 0, 1]) for (const dz of [-1, 0, 1]) {
      const id = cell(x, z) + dx * 65536 + dz;
      if (!grid.has(id)) grid.set(id, []);
      grid.get(id).push([x0, y0, x1, y1, z0, z1]);
    }
  }
  const intact = (x, y, z) => grid.get(cell(x, z))?.some(([x0, y0, x1, y1, z0, z1]) =>
    x > x0 - 0.47 && x < x1 + 0.47 && z > z0 - 0.47 && z < z1 + 0.47 && y > y0 && y < y1);
  let count = 0;
  for (const { ax, az, q, ha, hb, road } of net.deckHash.segs) {
    if (!q || !road || !area(ax + offset.x, az + offset.z)) continue;
    const main = road.st.cls === 'motorway';
    if (!main && (road.st.cls !== 'secondary' || az + offset.z >= 240)) continue;
    if (Math.min(ha, hb) - net.gh(ax, az) < 2.6) continue;
    for (let i = 0; i < 2; i++) {
      const a = q[i], d = q[i + 2], len = Math.hypot(d[0] - a[0], d[1] - a[1]);
      if (len < 0.241 || ![0.06, 0.5, 0.94].every(t =>
        intact(a[0] + t * (d[0] - a[0]), ha + (hb - ha) * t, a[1] + t * (d[1] - a[1])))) continue;
      const tag = Math.floor((ax + offset.x) / 50) + '-' + Math.floor((az + offset.z) / 60);
      if (!spans.has(tag)) spans.set(tag, { x: ax, z: az, list: [] });
      const span = spans.get(tag), local = p => [p[0] - span.x, p[1] - span.z];
      span.list.push([local(a), local(d), main, !i, len, ha - 0.05, hb - 0.05]);
      count++;
    }
  }
  for (const [tag, { x, z, list }] of spans) models.place('edge-' + tag, x + offset.x, 0, z + offset.z, 0, b => {
    for (const args of list) deckEdge(b, ...args);
  }, [224, 86, 40]);
  return count;
}

// Cap rings, column joints, a shoe at the bearing and a vertical service downpipe. All of this
// fits inside the generous footprint already reserved for the columns.
function column(b, h) {
  const d = VIADUCT.column, w = d + 0.089;
  b.box(0, 0.217, 0, d + 0.276, 0.573, d + 0.276, wet, 'frblt');
  b.box(0, 0.526, 0, d + 0.236, 0.071, d + 0.236, 0xb7b0a1, 'frblt');
  b.box(0, h - 0.23, 0, d + 0.263, 0.275, d + 0.263, 0x918b80);
  b.box(0, h - 0.082, 0, d + 0.372, 0.15, d + 0.372, steel);
  for (let y = 1.15; y < h - 0.56; y += 1.317) {
    b.close.box(0, y, 0, d + 0.021, 0.028, d + 0.021, wet, 'frbl');
    b.close.box(-0.445, y, w / 2, 0.205, 0.064, 0.287, dark);
  }
  b.round(-0.445, h / 2, 0.699, 0.076, h, zinc, 8);
  for (const side of [0, Math.PI]) {
    const p = b.at(0, 0, 0, side);
    p.box(0, 1.278, 0.615, 0.308, 1.095, 0.056, ink);
    for (let j = 0; j < 3; j++) {
      const y = 0.762 + j * 0.336;
      p.face([[-0.148, y + 0.134, 0.648], [0.148, y, 0.648], [0.148, y + 0.179, 0.648], [-0.148, y + 0.313, 0.648]], amber);
    }
  }
}

// Find the open bays over Auburn Avenue. The viaduct generator spaces webs between two end
// setbacks. Interpolate both ends here as the northbound deck widens and climbs over the road.
function underpass(models, { offset, world }, lights) {
  let runs = 0;
  const z = 565.52 - offset.z, rim = 0.6 - BRIDGE.barrier[0];
  for (const { ax, az, bz, ha, hb, q, road } of world.net.deckHash.segs) {
    if (!q || road?.st.cls !== 'motorway' || ax + offset.x < 1080 || ax + offset.x > 1150) continue;
    if (Math.abs(bz - az) < 1 || (z < az) === (z < bz)) continue;
    const width = i => Math.hypot(q[i + 1][0] - q[i][0], q[i + 1][1] - q[i][1]);
    const n = Math.round((width(0) - 2 * rim) / VIADUCT.girder);
    if (n < 5) continue;
    for (const bay of [1.5, n - 1.5]) {
      const point = i => {
        const t = rim / width(i), a = t + (1 - 2 * t) * bay / n;
        return q[i].map((v, k) => v + a * (q[i + 1][k] - v));
      };
      const [x0, z0] = point(0), [x1, z1] = point(2);
      const t = (z - z0) / (z1 - z0), x = x0 + (x1 - x0) * t;
      const y = ha + (hb - ha) * t - 0.05 - BRIDGE.depth.freeway;
      const grade = (hb - ha) / Math.hypot(x1 - x0, z1 - z0);
      if (y - 5.94 * Math.abs(grade) < world.net.gh(x, z) + BRIDGE.clear.road - 0.001) continue;
      const yaw = Math.atan2(x1 - x0, z1 - z0);
      models.place('soffit-' + grade.toFixed(3), x + offset.x, y, z + offset.z, yaw,
        b => soffit(b, grade), [130, 61, 29]);
      const h = y - world.net.gh(x, z); // (over the road below)
      if (world.clustered) {
        lights.push({ x, y: y + 0.072, z, range: h * 1.84, power: 2.15 * h * h });
      } else world.props.lampHeads.push([x, y + 0.072, z, Math.min(1, 2.15 * h * h / 260)]);
      runs++;
    }
  }
  return runs;
}

// A continuous tray with conduit and three recessed luminaires. Their lower lenses stay above
// the bottom of the girders, even on the sloping northbound span.
function soffit(b, grade) {
  const height = BRIDGE.depth.freeway - VIADUCT.slab;
  const rail = (p, x, y, w, h, m) => p.beam([x, y - grade * 5.94, -5.94], [x, y + grade * 5.94, 5.94], w, m, h);
  rail(b, 0, 0.55, 0.156, 0.113, steel);
  for (const s of [-1, 1]) rail(b.close, s * 0.119, 0.551, 0.044, 0.051, zinc);
  for (const z of [-4.82, 0, 4.82]) {
    const p = b.at(0, grade * z, z);
    for (const s of [-1, 1]) {
      p.box(0, (height + 0.339) / 2, 0.58 * s, 0.064, height - 0.186, 0.069, zinc);
      p.close.box(0, height - 0.023, 0.58 * s, 0.275, 0.183, 0.204, dark);
      p.close.box(0, 0.306, s * 0.94, 0.435, 0.166, 0.06, steel);
      p.box(0.19 * s, 0.184, 0, 0.044, 0.103, 1.872, zinc);
      p.box(0.213 * s, 0.169, 0, 0.014, 0.046, 1.786, lamp);
    }
    p.box(0, 0.281, 0, 0.411, 0.157, 1.91, dark);
    p.box(0, 0.167, 0, 0.342, 0.081, 1.809, lamp);
    for (let j = -3; j <= 3; j++) p.fine.box(0, 0.128, j * 0.265, 0.369, 0.021, 0.021, steel);
  }
}

export function connector(models, ctx, lights) {
  const { world, offset } = ctx, R = world.roadside;
  const deckEdges = deckFittings(models, ctx);
  const lightRuns = underpass(models, ctx, lights);
  let housings = 0, bridgeMounts = 0, columns = 0;
  if (R?.plan) for (const it of R.plan.items) {
    const { p, yaw, x, y, z, stand } = it;
    if (!area(x + offset.x, z + offset.z) || !it.face || !/^(gantry-panel-|sign-wide$|sign-gore$)/.test(p)) continue;
    const m = R.kit.pieces[p].meta, overhead = p.startsWith('gantry');
    const key = 'housing-' + p + (stand ? '-' + stand.map(t => t.toFixed(2)).join('-') : '');
    models.place(key, x + offset.x + Math.sin(yaw) * m.face_z, y + m.bottom_y, z + offset.z + Math.cos(yaw) * m.face_z,
      yaw, b => panel(b, m.W, m.panel_h || m.H - m.bottom_y, stand, overhead), [202, 82, 32]);
    housings++; if (stand) bridgeMounts++;
  }
  for (const [x0, y0, x1, y1, z0, z1] of world.net.piers) {
    const x = (x0 + x1) * 0.5, z = (z0 + z1) * 0.5;
    if (!area(x + offset.x, z + offset.z) || Math.abs(x1 - x0 - VIADUCT.column * 1.5) > 0.01 ||
      Math.abs(z1 - z0 - VIADUCT.column * 1.5) > 0.01 || y0 > world.net.gh(x, z) || y1 - y0 < 3.118) continue;
    let yaw = null;
    world.net.deckHash.forEachNear(x, z, 0, sg => {
      if (sg.road?.st.cls !== 'motorway') return;
      yaw = Math.atan2(sg.bx - sg.ax, sg.bz - sg.az);
    });
    if (yaw == null) continue;
    const h = y1 - y0 - 0.5;
    models.place('pier-' + h.toFixed(2), x + offset.x, y0 + 0.5, z + offset.z, yaw, b => column(b, h));
    columns++;
  }
  return { housings, bridgeMounts, deckEdges, columns, lightRuns };
}
