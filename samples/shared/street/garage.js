import { enamel, metal, ink, lit, surface } from './model.js';
import { picture } from './fixtures.js';

const steel = metal(0x76848d, 0.49), aluminium = metal(0xb4bfc2), stone = 0x99938b, rubber = 0x21242a;
const navy = surface(0x20334a, 0.56, 0.24), yellow = 0xe9a331, tube = lit(0xfff1d4, 1.09, 0.05);

// Parked saloons and wagons are seen partly through a waist-high wall. Keep the greenhouse,
// rake, pillars, mirrors, belt trim and lamps legible even at the first distance.
export const paints = [0x455c73, 0xa24238, 0xcdc8c0, 0x31373b, 0x989d9a];
export function parked(b, i) {
  const paint = surface(paints[i], 0.31, 0.39), windows = metal(0x334455, 0.21), wagon = i === 1 || i === 3;
  const h = wagon ? 1.605 : 1.462, rear = wagon ? -1.65 : -0.977;
  b.box(0, 0.62, 0, 1.842, 0.76, 4.31, paint);
  b.box(0, 0.245, 0, 1.738, 0.109, 3.951, rubber);
  b.box(0, h, (rear + 0.582) / 2, 1.508, 0.073, 0.689 - rear, paint, 'frblt');
  for (const s of [-1, 1]) {
    const side = b.at(0, 0, 0, s < 0 ? Math.PI : 0);
    const bot = s > 0 ? 1.282 : 1.823, top = s > 0 ? 0.602 : -rear;
    side.face([[-0.889, 0.992, bot], [0.889, 0.992, bot], [0.753, h, top], [-0.753, h, top]], windows);
    for (const p of [-1, 1]) {
      side.beam([p * 0.886, 0.996, bot], [p * 0.74, h, top], 0.074, paint);
      side.close.box(p * 0.631, 0.833, 2.165, 0.45, 0.136, 0.047, s > 0 ? 0xd0cdbd : 0x8c231e);
      side.fine.box(p * 0.705, 0.315, 1.398, 0.343, 0.59, 0.6, rubber);
    }
    side.close.box(0, 0.657, 2.166, 0.365, 0.169, 0.032, 0xb4b4ad);
    side.close.box(0, 0.41, 2.158, 1.737, 0.167, 0.081, rubber);
    side.fine.box(0, 0.907, 2.169, 1.686, 0.033, 0.032, steel);
    const glass = [[0.889 * s, 0.997, 1.282], [0.889 * s, 0.997, -1.823],
      [0.753 * s, h, rear], [0.753 * s, h, 0.602]];
    b.face(s > 0 ? glass : glass.reverse(), windows);
    b.close.beam([s * 0.897, 1, -0.268], [s * 0.756, h, -0.268], 0.059, ink);
    b.close.box(0.913 * s, 0.993, -0.259, 0.043, 0.041, 3.113, aluminium);
    b.close.box(0.976 * s, 1.083, 0.962, 0.211, 0.104, 0.154, paint);
    if (wagon) b.close.box(0.645 * s, h + 0.082, -0.48, 0.072, 0.094, 1.735, rubber);
  }
}

export function gatehouse(b) {
  const c = b.close, f = b.fine;
  b.box(0, 1.521, 0.125, 8.261, 3.042, 0.471, navy);
  b.box(-0.988, 1.398, 0.389, 5.117, 2.796, 0.079, rubber);
  for (const s of [-1, 1]) {
    b.panel(-0.99 + s * 1.191, 1.393, 0.441, 2.39, 2.748, b.print('shutter'));
    b.box(-0.99 + s * 2.559, 1.422, 0.467, 0.324, 2.844, 0.306, steel);
    const p = b.at(-0.99 + 2.553 * s, 0, 0.815);
    p.box(0, 0.06, 0, 0.344, 0.104, 0.347, steel);
    p.round(0, 0.637, 0, 0.108, 1.149, yellow, 9);
    for (const y of [0.458, 0.849]) p.close.round(0, y, 0, 0.112, 0.143, rubber, 9);
    p.close.round(0, 1.231, 0, 0.107, 0.058, steel, 9, 0.069);
    const e = b.at(-0.99 + 2.56 * s, 2.173, 0.631);
    e.box(0, 0, 0, 0.182, 0.468, 0.174, enamel);
    for (const k of [-1, 1]) {
      e.close.box(0, k * 0.095, 0.094, 0.122, 0.114, 0.035, k < 0 ? 0x153b30 : lit(0xff3622, 1.8, 0.83));
      e.close.box(0, k * 0.095 + 0.069, 0.141, 0.183, 0.023, 0.176, steel);
    }
  }
  b.box(-0.99, 1.393, 0.462, 0.061, 2.758, 0.053, steel);
  for (let k = 0; k < 10; k++) c.box(-0.99, 0.251 + k * 0.25, 0.448, 4.801, 0.017, 0.035, steel);
  picture(b.at(-0.99, 1.538, 0.558), 'gate', 1.37, 0.711, aluminium, 0.33);
  // Lift cassette, projecting hood, marker strips and illuminated projecting sign.
  b.box(0, 2.882, 0.745, 8.615, 0.259, 1.659, navy);
  b.box(0, 2.719, 1.478, 8.557, 0.053, 0.069, tube);
  b.box(0, 3.042, 1.497, 8.633, 0.076, 0.172, aluminium);
  b.box(0, 2.917, 1.586, 8.494, 0.084, 0.025, yellow);
  picture(b.at(-0.81, 3.661, 1.478), 'garage', 4.91, 1.162, aluminium, 0.92);
  for (const x of [-2.59, 1.01]) c.beam([x, 3.03, 0.189], [x, 3.841, 1.435], 0.072, steel);
  for (const y of [3.602, 5.927]) b.box(3.63, y, 0.861, 0.12, 0.141, 1.839, steel);
  b.box(3.63, 4.765, 1.002, 0.254, 2.305, 1.613, navy);
  for (const s of [-1, 1]) {
    b.at(3.63 + s * 0.132, 4.765, 1.002, s * Math.PI / 2).panel(0, 0, 0, 1.512, 2.215, b.print('parking', 1.073, 0.18));
  }
  b.box(3.63, 4.765, 1.805, 0.159, 2.231, 0.044, yellow);
  // The payment station is recessed under its own rain hood.
  const p = b.at(2.877, 0, 0.441);
  p.box(0, 1.35, 0, 1.874, 2.688, 0.132, 0x162030);
  p.box(0, 1.106, 0.226, 1.096, 2.199, 0.497, steel);
  p.box(0, 1.345, 0.505, 0.927, 1.507, 0.089, enamel);
  p.box(0, 1.532, 0.561, 0.664, 0.538, 0.041, lit(0x78ccc7, 0.67, 0.14));
  p.box(0, 1.986, 0.561, 0.967, 0.077, 0.066, yellow);
  p.box(0, 1.014, 0.58, 0.677, 0.196, 0.077, steel);
  c.box(2.727, 1.013, 1.067, 0.253, 0.063, 0.023, ink);
  c.box(3.094, 1.014, 1.067, 0.129, 0.103, 0.029, lit(0x4e9766));
  for (let k = 0; k < 3; k++) {
    f.box(2.866, 1.632 - 0.07 * k, 1.029, 0.442 - k * 0.086, 0.018, 0.017, navy);
    f.box(2.469, 1.65 - 0.115 * k, 1.021, 0.077, 0.051, 0.034, aluminium);
  }
  p.box(0, 2.271, 0.418, 1.389, 0.169, 0.987, steel);
  p.close.box(0, 2.174, 0.827, 1.115, 0.054, 0.058, tube);
}

export function structure(b, { w, h, floors, gate }) {
  const bays = Math.round(w / 7.65), dy = h / floors, dx = w / bays;
  for (let i = 0; i <= bays; i++) {
    const x = (i - bays / 2) * dx;
    b.box(x, h / 2, 0, 0.462, h, 0.559, stone, 'frlt');
    b.close.box(x, 0.537, 0.22, 0.512, 1.102, 0.24, steel);
    if (i > 0 && i < bays && !(gate && Math.abs(x) < 5)) {
      b.close.box(x, 1.662, 0.296, 0.158, 3.342, 0.128, navy);
      b.close.box(x, 1.432, 0.372, 0.122, 0.194, 0.027, yellow);
    }
  }
  for (let k = 0; k < floors; k++) {
    const y = dy * k;
    // The building's floor is a one-sided surface. Carry its soffit under the parked cars
    // so a driver looking up from the kerb sees concrete between the levels.
    if (k > 0 && k <= 3) b.box(0, y - 0.171, -3.914, w - 0.084, 0.341, 7.714, 0x444a4c, 'u');
    b.box(0, y + 1.088, 0.021, w, 0.085, 0.176, steel);
    if (k < 4) {
      b.close.box(0, y + 1.409, -0.041, w, 0.062, 0.079, aluminium);
      for (let j = 0; j < bays; j++) {
        const x = (j - (bays - 1) / 2) * dx;
        b.close.box(x, y + 1.258, -0.04, 0.049, 0.345, 0.067, steel);
        if ((j + k) % 3 !== 1) {
          b.box(x, y + 0.9 * dy - 0.067, -2.34, 2.159, 0.143, 0.277, steel);
          b.box(x, y + 0.9 * dy - 0.157, -2.34, 2.082, 0.048, 0.189, tube);
        }
      }
    }
    if (k % 3 === 0) for (const s of [-1, 1]) {
      const p = b.at(s * (w * 0.5 - 1.351), y + 0.451, 0.02);
      p.box(0, 0, 0, 1.777, 0.779, 0.069, navy);
      p.box(0, 0.235, 0.04, 1.725, 0.042, 0.034, yellow);
      for (let j = 0; j <= k / 3; j++) p.close.box(-0.56 + j * 0.318, -0.039, 0.043, 0.187, 0.369, 0.027, tube);
    }
  }
  if (gate) gatehouse(b.at(0, 0.17, 0));
}
