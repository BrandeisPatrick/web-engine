// Site plans of the roadside stores, in metres. The frame has its origin on the
// back edge of the public walk, +x to the right as seen from the road and +z to
// the road, so a site lies between z = 0 and z = -d. The placement tool, the map
// extension and the models all read these figures.
//   shells  buildings: centre, width, depth, height
//   lots    asphalt: its ring, the same area as rects, and the aisles [x0, z0, x1, z1]
//           that have bays on both sides, fill being the share of them taken
//   walks   paved terraces, [x, z, w, d]
//   drives  kerb cuts, [x, width]
//   solids  what a car must not drive through: [x, z, half width, half depth, height]
//   lights  [x, y, z, range, power], pointing down
//   cars    [x, z, heading x, heading z, chance]
const BAY = 2.7, ROW = 5.5, AISLE = 7.3;
const span = (x0, x1, z0, z1) => [(x0 + x1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0), Math.abs(z1 - z0)];
const corners = (x0, x1, z0, z1) => [[x0, z1], [x1, z1], [x1, z0], [x0, z0]];
const lot = (x0, x1, z0, z1, aisles = [], fill = 0) => ({ ring: corners(x0, x1, z0, z1), rects: [span(x0, x1, z0, z1)], aisles, fill });

function fuel(islands) {
  const big = islands === 3,
    w = big ? 46 : 36,
    gap = 8.6,
    at = Array.from({ length: islands }, (_, i) => (i - (islands - 1) / 2) * gap);
  const canopy = { x: 0, z: -12.4, w: islands * gap + 0.9, d: 12.6, y: 4.85 },
    store = { id: 'kiosk', x: 0, z: -33.4, w: big ? 25 : 18, d: 9.4, h: 5 };
  const drive = big ? 14.6 : 10.6,
    sign = [w / 2 - 1.9, -1.35];
  return {
    w, d: 38.6, canopy, islands: at, sign, shells: [store],
    lots: [
      lot(-w / 2 + 1.2, w / 2 - 1.2, -2.2, -21.6),
      lot(-store.w / 2, store.w / 2, -21.6, -27.1, [[-store.w / 2, -17.95, store.w / 2, -17.95]], 0.42),
    ],
    walks: [span(-store.w / 2 - 1, store.w / 2 + 1, -27.1, -28.8)],
    drives: [[-drive, 7.6], [drive, 7.6]],
    solids: [
      ...at.flatMap(x => [[x, canopy.z, 0.62, 3.3, 2.2]]),
      [sign[0], sign[1], 1.2, 0.35, 7.4],
      [-w / 2 + 2.6, -18.6, 0.5, 0.4, 1.7],
    ],
    air: [-w / 2 + 2.6, -18.6],
    cars: at.flatMap(x => [-1, 1].map(s => [x + s * 2.15, canopy.z + s * 0.6, 0, s, 0.4])),
    trees: [[-w / 2 + 1.5, -30], [w / 2 - 1.5, -31], [w / 2 - 1.6, -36]],
    lights: [-1, 1].map(s => [s * canopy.w / 4, 4.7, canopy.z, 17, 120]),
  };
}

// Cars circle the building with it on the driver's left: past the menu at the
// back, then to the window on the side.
function driveThrough(id, { w, d, h }) {
  const x = -3.4,
    z = -9 - d / 2,
    left = x - w / 2,
    right = x + w / 2,
    back = z - d / 2,
    lane = left - 2.3,
    end = back - 7.4;
  return {
    w: 40, d: -end + 0.6, sign: [right + 2.4, -1.35], shells: [{ id, x, z, w, d, h }],
    lane: { x: lane, z: back - 3.6, window: z - 1.4 },
    menu: [x - 1.2, back - 0.95],
    lots: [
      lot(left - 4.6, 12.9, -2.2, end),
      lot(12.9, 18.4, -3.6, end + 1.5, [[9.25, -3.6, 9.25, end + 1.5]], 0.5),
    ],
    walks: [span(left, right + 1.6, -3, -9), span(right, right + 1.6, -9, back)],
    patio: span(left, right + 1.6, -3, -9),
    drives: [[9.25, 7.3], [lane, 5]],
    solids: [
      [right + 2.4, -1.35, 1.5, 0.35, 5.2],
      [x - 1.2, back - 0.95, 1.5, 0.25, 2.1],
      ...[-1, 1].map(s => [x + s * 2.7, -5.6, 0.5, 0.5, 1]),
    ],
    cars: [
      [lane, z - 1.6, 0, 1, 0.75],
      [lane, z - 7.8, 0, 1, 0.55],
      [x + 2.6, back - 3.6, -1, 0, 0.5],
    ],
    trees: [[left - 6.4, -16], [left - 6.4, -26], [16, end + 0.7], [19, -1.4]],
    lights: [[left - 1.2, 3, z - 1.4, 7, 20], [x, 3.6, -6, 9, 24]],
  };
}

// Rows of bays run towards the shop front, with a drive along the walk.
function carPark(id, { w, front, walk, aisles, shells, fill, drives, sign, d, trees = [], lights = [], extra = {} }) {
  const edge = w / 2 - 1.6,
    inner = front - walk,
    rows = [-8.6, -(inner - AISLE)],
    step = 2 * ROW + AISLE;
  const at = Array.from({ length: aisles }, (_, i) => (i - (aisles - 1) / 2) * step);
  return {
    w, d, sign, shells, front: -front, walk, aisles: at, rows,
    lots: [lot(-edge, edge, -2.2, -inner, at.map(x => [x, rows[0], x, rows[1]]), fill)],
    walks: [span(-edge, edge, -inner, -front)],
    drives, trees,
    solids: [[sign[0], sign[1], 1.6, 0.4, 8]],
    cars: [], lights, ...extra,
  };
}

// Bays of one aisle, counted as the parking layout of the engine does it.
export function bays([x0, z0, x1, z1]) {
  const length = Math.hypot(x1 - x0, z1 - z0), n = Math.floor(length / BAY), dx = (x1 - x0) / length, dz = (z1 - z0) / length;
  return Array.from({ length: n }, (_, i) => {
    const t = (length - n * BAY) / 2 + (i + 0.5) * BAY;
    return [-1, 1].map(s => [x0 + dx * t - dz * s * (AISLE + ROW) / 2, z0 + dz * t + dx * s * (AISLE + ROW) / 2, -dz * s, dx * s]);
  }).flat();
}
// A cart return takes the place of one car, right of the aisle.
function corralAt(plan, i, k) {
  const x = plan.aisles[i], [px, pz] = bays([x, plan.rows[0], x, plan.rows[1]])[2 * k];
  return [px, pz];
}

function bigBox(wide) {
  const w = wide ? 106 : 82,
    front = wide ? 62 : 48,
    shell = { id: 'discount', x: 0, z: 0, w: wide ? 88 : 64, d: wide ? 36 : 29, h: wide ? 8.6 : 7.8 };
  shell.z = -front - shell.d / 2;
  const door = wide ? 17 : 11,
    plan = carPark('bigbox', {
      w, d: front + shell.d + 1.4, front, walk: 4.2, aisles: wide ? 5 : 4, shells: [shell], fill: 0.4,
      drives: [[-(wide ? 27.45 : 18.3), 8], [wide ? 27.45 : 18.3, 8]], sign: [w / 2 - 3.4, -1.5],
      lights: [[door, 5, -front + 4, 14, 46], [door - 9, 4, -front + 3, 9, 22]],
    });
  const stops = Array.from({ length: wide ? 10 : 8 }, (_, i) => [door + (i - (wide ? 4.5 : 3.5)) * 1.85, -front + 3.55]);
  const corrals = plan.aisles.slice(0, -1).map((x, i) => corralAt(plan, i, i % 2 ? 3 : 6));
  const masts = wide ? [] : [[0, -24], [-36.6, -24], [36.6, -24]];
  return { ...plan, door, stops, corrals, masts,
    solids: [...plan.solids, ...masts.map(([x, z]) => [x, z, 0.3, 0.3, 8]), ...stops.map(([x, z]) => [x, z, 0.36, 0.36, 0.8]), ...corrals.map(([x, z]) => [x, z, 2.5, 1.1, 1.1])],
    trees: [[-w / 2 + 1.4, -20], [w / 2 - 1.4, -24], [-w / 2 + 1.4, -44], [w / 2 - 1.4, -46], [-w / 2 + 9, -1.2], [w / 2 - 12, -1.2]] };
}

function strip() {
  const front = 49,
    anchor = { id: 'grocer', x: -19, z: -front - 13.5, w: 52, d: 27, h: 7.6 },
    shops = { id: 'inline', x: 25.6, z: -front - 9.5, w: 36, d: 19, h: 5.4 };
  const plan = carPark('grocery', { w: 94, d: front + 28.4, front, walk: 4, aisles: 4, shells: [anchor, shops], fill: 0.46,
    drives: [[-18.3, 8], [27, 8]], sign: [6, -1.5], lights: [[-19, 4.6, -front + 3, 12, 40], [25.6, 3.2, -front + 2.6, 10, 26]] });
  const corrals = [corralAt(plan, 1, 3), corralAt(plan, 2, 6)];
  const masts = [[0, -24], [-36.6, -24], [36.6, -24]];
  return { ...plan, corrals, masts, solids: [...plan.solids, ...masts.map(([x, z]) => [x, z, 0.3, 0.3, 8]), ...corrals.map(([x, z]) => [x, z, 2.5, 1.1, 1.1])],
    trees: [[-45.6, -14], [45.6, -18], [-45.6, -34], [45.6, -38], [-4, -1.2]] };
}

function pharmacy() {
  const shell = { id: 'chemist', x: 1.6, z: -33.6, w: 31, d: 21, h: 6 };
  return {
    w: 50, d: 45.2, sign: [22, -1.4], shells: [shell],
    lane: { x: -18.4, z: -34 },
    lots: [
      {
        ring: [[-23.4, -2.4], [23.6, -2.4], [23.6, -21], [-14.2, -21], [-14.2, -44.6], [-23.4, -44.6]],
        rects: [span(-23.4, 23.6, -2.4, -21), span(-23.4, -14.2, -21, -44.6)],
        aisles: [[-14, -11.7, 23.4, -11.7]],
        fill: 0.42,
      },
    ],
    walks: [span(-13.9, 17.8, -21, -23.1)],
    drives: [[-18.4, 7.6], [15, 7.6]],
    solids: [[22, -1.4, 1.3, 0.35, 6], [-21.7, -31, 0.32, 0.32, 4], [-21.7, -36, 0.32, 0.32, 4]],
    cars: [[-18, -33.2, 0, 1, 0.6]],
    trees: [[-24.2, -12], [-24.2, -26], [24.2, -28], [24.2, -38], [-2, -1.3]],
    lights: [[-18, 3.8, -33.6, 9, 24], [13.5, 4.4, -21.4, 9, 26]],
  };
}

export const LAYOUTS = {
  'fuel-6': fuel(3),
  'fuel-4': fuel(2),
  coffee: driveThrough('coffee', { w: 9.6, d: 16.4, h: 4.5 }),
  burger: driveThrough('burger', { w: 10.6, d: 18, h: 4.7 }),
  pharmacy: pharmacy(),
  grocery: strip(),
  bigbox: bigBox(true),
  'bigbox-compact': bigBox(false),
};
export { BAY, ROW, AISLE };

// Bake-frame helpers of a placed site: { k, p: [x, z], a: yaw in degrees }.
export function frame(site) {
  const yaw = (site.a * Math.PI) / 180,
    c = Math.cos(yaw),
    s = Math.sin(yaw),
    [x, z] = site.p;
  const at = (u, v) => [x + u * c + v * s, z - u * s + v * c];
  return {
    yaw, c, s, at,
    turn: (u, v) => [u * c + v * s, v * c - u * s],
    local: (px, pz) => [(px - x) * c - (pz - z) * s, (px - x) * s + (pz - z) * c],
    box: ([u, v, w, d]) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => at(u + (i * w) / 2, v + (j * d) / 2)),
  };
}
