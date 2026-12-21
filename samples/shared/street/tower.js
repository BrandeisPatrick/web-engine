// The west porch of the Whitlock. The original doors, desk, ceiling and arch belong to the Blender
// landmark. What fits between them is drawn from the same measurements as twin_atrium and lobby().
import { brass, cream, glass, ink, lamp, lit, metal, trim } from './model.js';
import { flowerBox, pendant, picture, plant, urn } from './fixtures.js';

const wine = metal(0x632736, 0.48), oak = 0x754836;
const floor = 0.2;

function reception(b) {
  const c = b.close, f = b.fine;
  const timber = b.print('wood', 0.19, 0.05);
  // Walnut feature wall with a brass fan, and a crest over the concierge desk.
  b.panel(0, 2.293, -7.529, 4.96, 4.19, timber);
  b.box(0, 2.422, -7.47, 3.41, 3.93, 0.10, wine);
  for (let i = -9; i <= 9; i++) {
    const a = i / 9 * 1.38;
    c.beam([0.487 * Math.sin(a), 2.34 + 0.487 * Math.cos(a), -7.383],
      [1.58 * Math.sin(a), 2.34 + 1.78 * Math.cos(a), -7.383], 0.021, brass);
  }
  picture(b.at(0, 2.38, -7.34), 'W', 1.15, 1.15, brass, 0.96);
  // The desk's stone top is at y=1.32. Brass channels stand off the face.
  b.panel(0, 0.724, -6.283, 2.993, 1.045, timber);
  for (let i = -9; i <= 9; i++) c.box(i * 0.159, 0.712, -6.255, 0.023, 0.972, 0.046, brass);
  b.box(0, 1.188, -6.227, 3.017, 0.047, 0.073, lamp);
  c.box(-0.614, 1.39, -6.588, 0.126, 0.146, 0.11, ink);
  c.box(-0.614, 1.582, -6.59, 0.477, 0.279, 0.063, ink);
  c.round(0.88, 1.484, -6.595, 0.128, 0.333, brass, 10, 0.081);
  plant(f, 0.88, 1.635, -6.595, 0.472, 3, true);
  for (const s of [-1, 1]) {
    // Tall fluted side panels and a furnished waiting area behind the actual windows.
    b.box(s * 2.31, 1.951, -4.959, 0.637, 3.502, 0.071, wine);
    for (const j of [-1, 0, 1]) c.box(s * 2.31 + j * 0.218, 1.956, -4.908, 0.025, 3.507, 0.039, brass);
    const seat = b.at(s * 4.33, floor, -5.492, -0.21 * s);
    seat.box(0, 0.19, 0, 1.474, 0.32, 0.699, trim);
    seat.box(0, 0.404, 0, 1.55, 0.18, 0.818, 0x8c4e46);
    seat.box(0, 0.682, -0.321, 1.552, 0.55, 0.193, 0x6e3536);
    for (const k of [-1, 1]) seat.close.box(k * 0.707, 0.64, 0, 0.166, 0.324, 0.746, oak);
    c.round(s * 3.845, 0.444, -4.366, 0.20, 0.491, cream, 8, 0.276);
    plant(c, s * 3.845, 0.671, -4.366, 0.82, 3);
    pendant(b.at(s * 4.45, 4.394, -4.857), 1.526);
  }
  // The existing posts divide the frontage into three pairs of doors.
  for (const i of [-1, 0, 1]) {
    const door = b.at(i * 2.20, floor, -3.512);
    door.panel(0, 1.521, 0, 2.118, 2.981, glass);
    for (const s of [-1, 1]) {
      door.close.box(s * 0.556, 0.159, 0.034, 0.959, 0.201, 0.046, brass);
      door.close.box(s * 0.556, 1.04, 0, 0.953, 0.033, 0.052, trim);
      if (!b.desk) door.close.round(s * 0.16, 1.305, 0.152, 0.022, 0.90, brass, 6);
      else door.fine.box(s * 0.153, 1.922, 0.06, 0.095, 0.133, 0.019, brass);
    }
  }
  for (const s of [-1, 1]) {
    b.panel(s * 4.345, 2.06, -3.532, 1.947, 3.729, glass);
    for (const t of [3.39, 4.58, 5.327]) b.box(s * t, 2.149, -3.458, 0.059, 3.89, 0.112, trim);
    b.box(s * 4.33, 0.498, -3.494, 1.99, 0.597, 0.165, wine);
    c.box(s * 4.33, 0.818, -3.399, 1.986, 0.047, 0.107, brass);
  }
}

function porch(b) {
  b.box(0, 3.626, -1.595, 7.46, 0.262, 0.099, wine);
  picture(b.at(0, 3.935, -1.512), 'WHITLOCK', 5.871, 0.81, brass, 0.98);
  for (const y of [3.481, 3.781]) b.box(0, y, -1.534, 7.552, 0.051, 0.121, brass);
  for (let i = -4; i <= 4; i++) b.close.box(i * 0.824, 3.459, -2.533, 0.053, 0.101, 1.812, trim);
  b.box(0, 0.216, -2.209, 6.82, 0.026, 1.763, wine, 'frblt');
  for (const d of [-1.41, -3.019]) b.close.box(0, 0.232, d, 6.644, 0.012, 0.041, brass, 't');
  for (const s of [-1, 1]) {
    b.beam([s * 3.46, 3.759, -1.682], [s * 3.46, 5.941, -3.585], 0.059, brass);
    b.box(s * 3.46, 5.93, -3.567, 0.24, 0.24, 0.097, trim);
    urn(b.at(s * 4.312, floor, -1.246), 1.36);
    const board = b.at(s * 3.986, floor, -2.548, s * -0.304);
    board.box(0, 0.932, 0, 0.503, 1.864, 0.123, trim);
    picture(board.at(0, 1.375, 0.069), 'map', 0.478, 0.691, brass, 0.36, 0.021);
    board.box(0, 0.067, 0, 0.568, 0.135, 0.391, ink);
    // A pair of pendants hung from the arch, with stone jambs and the light over the original doors.
    const banner = b.at(s * 6.749, 0, 1.186, s * Math.PI / 2);
    for (const y of [4.467, 7.788]) banner.box(0, y, 0, 2.48, 0.073, 0.073, brass);
    for (const yaw of [0, Math.PI]) {
      const side = banner.at(0, 6.14, 0, yaw);
      side.box(0, 0, 0, 1.742, 3.322, 0.028, wine, 'f');
      side.panel(0, 0.426, 0.025, 1.59, 1.59, b.print('W', 0.72, 0.15));
      side.panel(0, -0.695, 0.024, 1.66, 0.245, b.print('WHITLOCK', 0.88, 0.14));
      for (const y of [-1.571, 1.571]) side.box(0, y, 0.020, 1.645, 0.041, 0.03, brass);
    }
    // The secondary doors to either side of the arch.
    const wing = b.at(s * 9.45, 0, -0.694);
    wing.panel(0, 1.66, 0, 2.272, 2.88, glass);
    wing.panel(0, 1.65, -1.644, 2.366, 2.86, b.print('hotelDoors', 0.42, 0.14));
    wing.box(0, 2.956, 0.218, 2.558, 0.148, 1.296, wine);
    wing.close.box(0, 2.876, 0.666, 2.283, 0.035, 0.105, lamp);
  }
}

// Low bays on both sides of the arch. Indoor greenery and grilles sit in front of the old luminous walls.
function gallery(b, w) {
  for (const s of [-1, 1]) {
    const p = b.at(s * w * 0.23, 0, 0);
    p.panel(0, 1.59, -2.251, 2.97, 2.776, p.print('wood', 0.37, 0.10));
    picture(p.at(0, 1.659, -2.131), s === 1 ? 'concert' : 'map', 1.304, 1.936, brass, 0.65);
    p.panel(0, 1.629, -0.619, 2.977, 2.836, glass);
    p.box(0, 0.381, -0.555, 2.997, 0.371, 0.196, wine);
    for (const a of [-1, 1]) p.box(a * 0.51, 1.745, -0.571, 0.062, 2.451, 0.056, trim);
    pendant(p.close.at(0, 2.982, -1.308), 0.238);
    p.box(0, 0.589, -0.522, 3.015, 0.071, 0.231, brass);
  }
  flowerBox(b.at(0, 0.17, 0.956), 1.948);
}

export function whitlock(b) {
  reception(b); porch(b);
  gallery(b.at(-19.35, 0, 2.47, -0.004), 12.60);
  gallery(b.at(18.20, 0, 3.13, 0.002), 10.50);
}
