// Walls, glazing and roofs of the roadside stores. Signs, canopies and site
// fittings come from the street kit (samples/shared/street/stores). The model
// frame is that of the houses: centred on the building, +z to the road.
import { PBR, FACADE } from '@vibe/engine/world';
import { local, finish, dim, chalk, flags, iron, shade, foundation } from './masonry.js';
import { shift, wall, mass, parapet, garageDoor, garageLeaf } from './walls.js';

const render = c => finish(c, PBR.STUCCO_A),
  masonry = finish(0xd8b49c, PBR.BRICK_RED),
  tan = c => finish(c, PBR.BRICK_PAINTED);
const steel = finish(0x3a4043),
  unit = finish(0xb9bcb8),
  slats = finish(0xb27a4c, PBR.PLAIN, -21),
  seam = finish(0x2f3a36, PBR.PLAIN, -20),
  roller = garageLeaf(0xc9cac4);

// Cooling units, spread over the roof and well back from the street.
function plant(h, x, z, w, d, y, n, seed) {
  for (let i = 0; i < n; i++) {
    const u = x + ((i + 0.5) / n - 0.5) * w * 0.8 + ((seed >>> i) % 3) * 0.7 - 0.7,
      v = z - d * (0.08 + 0.09 * ((seed >>> (2 * i)) % 3));
    h.b?.box(u, y, v, 2.3, 1.25, 1.7, unit, 'flrbt');
    h.g?.box(u, y + 1.25, v, 1.1, 0.16, 1.1, steel, 'flrbt');
  }
}

// The service side: a steel door, a lamp shelf and a meter box.
function backDoor(h, x, z) {
  const back = shift(h, x, z, 2);
  back.g?.box(0, 0.05, 0.03, 1.16, 2.24, 0.08, steel, 'flrt');
  back.g?.panel(0, 0.05, 0.08, 0.98, 2.14, unit);
  back.g?.box(0, 2.5, 0.3, 1.8, 0.09, 0.62, steel, 'flrtbu');
  back.g?.box(1.9, 1.1, 0.12, 0.6, 0.9, 0.24, unit, 'flrt');
}

const plans = {
  kiosk(h, { w, d, h: tall, seed }) {
    const n = Math.round(w / 3.1),
      front = shift(h, 0, d / 2),
      body = render(0xe3dac6),
      y = tall - 0.75,
      plinth = tan([0xc9a888, 0xb99a86, 0xa8826b][seed % 3]);
    // The outer bays are solid: they carry the ice chest and the gas bottles.
    wall(front, { w, y: 0, fh: 3.55, num: n, paint: plinth, layer: FACADE.STOREFRONT, skip: i => i === 0 || i === n - 1 });
    front.b?.panel(0, 3.55, 0, w, y - 3.55, body);
    for (const turn of [1, 2, 3]) {
      const across = turn % 2 ? d : w,
        side = shift(h, turn === 1 ? w / 2 : turn === 3 ? -w / 2 : 0, turn === 2 ? -d / 2 : 0, turn);
      side.b?.panel(0, 0, 0, across, 1.1, plinth);
      side.b?.panel(0, 1.1, 0, across, y - 1.1, body);
      side.g?.box(0, 1.1, 0.04, across + 0.08, 0.1, 0.12, flags, 'ftu');
    }
    parapet(h, 0, 0, w, d, y, 0.75, body, steel);
    plant(h, 0, 0, w, d, y + 0.1, w > 20 ? 3 : 2, seed);
    backDoor(h, -w * 0.28, -d / 2);
  },

  // A gabled front of boards on a brick plinth, with a low flat wing behind.
  coffee(h, { w, d, h: tall, seed }) {
    const { b, g } = h,
      boards = finish(0xd9cdb6, PBR.WOOD_SIDING, -10),
      stoneBase = finish(0x9a9184, PBR.GRANITE);
    const hall = d * 0.66,
      wing = d - hall,
      zh = d / 2 - hall / 2,
      zw = -d / 2 + wing / 2,
      rise = 3.3;
    const front = shift(h, 0, d / 2);
    for (const s of [-1, 1]) front.b?.window(s * (w / 2 - 1.75), 0.55, 0.02, 2.9, 2.75, slats, s + 1, 0, FACADE.STOREFRONT);
    front.b?.panel(0, 0, 0, w, tall, slats);
    front.b?.box(0, 0, 0.09, w + 0.1, 0.55, 0.18, stoneBase, 'flrt');
    for (const turn of [1, 3]) {
      const s = turn === 1 ? 1 : -1,
        side = shift(h, (s * w) / 2, zh, turn);
      wall(side, { w: hall, y: 0.55, fh: 2.85, num: 3, paint: boards, layer: FACADE.STOREFRONT, turn, skip: i => turn === 3 && i === 1 });
      side.b?.panel(0, 3.4, 0, hall, tall - 3.4, boards);
      side.b?.box(0, 0, 0.05, hall, 0.55, 0.1, stoneBase, 'ft');
      const rear = shift(h, (s * w) / 2, zw, turn);
      rear.b?.panel(0, 0, 0, wing, tall - 0.6, slats);
    }
    const back = shift(h, 0, -d / 2, 2);
    back.b?.panel(0, 0, 0, w, tall - 0.6, boards);
    b?.at(0, zh, 1).roof(0, 0, hall, w, tall, rise, slats, seam, finish(0x2b3632), false, 0.5);
    parapet(h, 0, zw - 0.01, w, wing, tall - 0.6, 0.6, slats, steel);
    plant(h, 0, zw + 0.6, w * 0.6, 1, tall - 0.5, 1, seed);
    backDoor(h, 2.6, -d / 2);
    if (g && !h.light) for (const s of [-1, 1]) g.box(s * (w / 2 + 0.02), 0, d / 2 + 0.02, 0.2, tall, 0.2, slats, 'flr');
  },

  burger(h, { w, d, h: tall, seed }) {
    const y = tall - 0.5,
      dark = finish(0x3b3f41, PBR.PLAIN, -21),
      tile = finish(0xf0ece2, PBR.GRANITE);
    const front = shift(h, 0, d / 2),
      n = 3;
    front.b?.panel(-w / 2 + 1.55, 0, 0, 3.1, y, dark);
    for (let i = 0; i < n; i++) front.b?.window(-w / 2 + 3.1 + ((i + 0.5) * (w - 3.1)) / n, 0.02, 0, (w - 3.1) / n, 3.1, tile, i, 0, FACADE.STOREFRONT);
    front.b?.panel(1.55, 3.12, 0, w - 3.1, y - 3.12, dark);
    const right = shift(h, w / 2, 0, 1);
    wall(right, { w: d, y: 0, fh: 3.12, num: 5, paint: tile, layer: FACADE.STOREFRONT, turn: 1, skip: i => i > 2 });
    right.b?.panel(0, 3.12, 0, d, y - 3.12, dark);
    const left = shift(h, -w / 2, 0, 3);
    left.b?.panel(0, 0, 0, d, 1.1, tile);
    left.b?.panel(0, 1.1, 0, d, y - 1.1, dark);
    const back = shift(h, 0, -d / 2, 2);
    back.b?.panel(0, 0, 0, w, 3.12, tile);
    back.b?.panel(0, 3.12, 0, w, y - 3.12, dark);
    parapet(h, 0, 0, w, d, y, 0.5, dark, finish(0xc8302a));
    plant(h, 0, 0, w, d, y + 0.1, 2, seed);
    backDoor(h, -2, -d / 2);
  },

  chemist(h, { w, d, h: tall, seed }) {
    const y = tall - 0.6,
      body = render(0xe2d6bd),
      plinth = tan(0xa9836c);
    const front = shift(h, 0, d / 2),
      n = 6,
      glazed = w - 9;
    wall(shift(front, -4.5, 0), { w: glazed, y: 0, fh: 3.15, num: n, paint: plinth, layer: FACADE.STOREFRONT, skip: i => i % 2 === 1 });
    front.b?.panel(w / 2 - 4.5, 0, 0, 9, y, body);
    front.b?.panel(-4.5, 3.15, 0, glazed, y - 3.15, body);
    for (const turn of [1, 2, 3]) {
      const across = turn % 2 ? d : w,
        side = shift(h, turn === 1 ? w / 2 : turn === 3 ? -w / 2 : 0, turn === 2 ? -d / 2 : 0, turn);
      side.b?.panel(0, 0, 0, across, 3.15, plinth);
      side.b?.panel(0, 3.15, 0, across, y - 3.15, body);
      side.b?.box(0, 3.1, 0.05, across + 0.1, 0.14, 0.1, chalk, 'ftu');
      for (let x = -across / 2 + 2.6; x < across / 2; x += 5.2) side.g?.box(x, 0, 0.1, 0.6, 3.1, 0.2, plinth, 'flr');
    }
    parapet(h, 0, 0, w, d, y, 0.6, body, chalk, 0.1);
    plant(h, -2, 0, w, d, y + 0.1, 3, seed);
    backDoor(h, 6, -d / 2);
  },

  // Tilt-up panels in two tones with shallow piers, docks behind.
  discount(h, { w, d, h: tall, seed }) {
    const y = tall - 0.7,
      base = tan(0xb5a894),
      body = render(0xece4d2);
    for (const turn of [0, 1, 2, 3]) {
      const across = turn % 2 ? d : w,
        out = (turn % 2 ? w : d) / 2;
      const side = shift(h, turn === 1 ? out : turn === 3 ? -out : 0, turn === 0 ? out : turn === 2 ? -out : 0, turn);
      side.b?.panel(0, 0, 0, across, 2.4, base);
      side.b?.panel(0, 2.4, 0, across, y - 2.4, body);
      side.g?.box(0, 2.35, 0.05, across + 0.1, 0.12, 0.1, flags, 'ftu');
      const n = Math.max(2, Math.round(across / 11));
      for (let i = 0; i <= n; i++) side.b?.box((i / n - 0.5) * (across - 0.9), 0, 0.12, 0.9, y, 0.24, base, 'flr');
    }
    parapet(h, 0, 0, w, d, y, 0.7, body, dim(steel, 1.5), 0.08);
    plant(h, 0, 0, w, d, y + 0.1, 5, seed);
    const back = shift(h, 0, -d / 2, 2);
    for (const x of [-9, -4.6]) garageDoor({ ...shift(back, x - w * 0.18, 0), c: { trim: steel } }, 0, 1.1, 2.9, 3, roller, steel);
    back.b?.box(-6.8 - w * 0.18, 0, 0.45, 9.4, 1.05, 0.9, foundation, 'flrt');
    backDoor(h, w * 0.3, -d / 2);
  },

  grocer(h, { w, d, h: tall, seed }) {
    const y = tall - 0.7,
      body = render(0xe3d3b0),
      n = 11;
    const front = shift(h, 0, d / 2);
    wall(front, { w, y: 0, fh: 3.4, num: n, paint: masonry, layer: FACADE.STOREFRONT, skip: i => i < 2 || i > n - 3 });
    front.b?.panel(0, 3.4, 0, w, y - 3.4, body);
    for (const turn of [1, 2, 3]) {
      const across = turn % 2 ? d : w,
        side = shift(h, turn === 1 ? w / 2 : turn === 3 ? -w / 2 : 0, turn === 2 ? -d / 2 : 0, turn);
      side.b?.panel(0, 0, 0, across, 2.2, masonry);
      side.b?.panel(0, 2.2, 0, across, y - 2.2, body);
      const m = Math.max(2, Math.round(across / 7));
      for (let i = 0; i <= m; i++) side.g?.box((i / m - 0.5) * (across - 0.8), 0, 0.1, 0.8, y, 0.2, masonry, 'flr');
    }
    parapet(h, 0, 0, w, d, y, 0.7, body, chalk, 0.12);
    plant(h, 0, 0, w, d, y + 0.1, 4, seed);
    const back = shift(h, 0, -d / 2, 2);
    garageDoor({ ...shift(back, -w * 0.3, 0), c: { trim: steel } }, 0, 1.05, 3, 3, roller, steel);
    back.b?.box(-w * 0.3, 0, 0.45, 4.4, 1, 0.9, foundation, 'flrt');
  },

  inline(h, { w, d, h: tall, seed }) {
    const y = tall - 0.6,
      body = render(0xe3d3b0),
      front = shift(h, 0, d / 2);
    wall(front, { w, y: 0, fh: 3.2, num: 12, paint: masonry, layer: FACADE.STOREFRONT, skip: i => i % 3 === 2 });
    front.b?.panel(0, 3.2, 0, w, y - 3.2, body);
    for (const turn of [1, 2, 3]) {
      const across = turn % 2 ? d : w,
        side = shift(h, turn === 1 ? w / 2 : turn === 3 ? -w / 2 : 0, turn === 2 ? -d / 2 : 0, turn);
      side.b?.panel(0, 0, 0, across, y, turn === 2 ? body : masonry);
    }
    parapet(h, 0, 0, w, d, y, 0.6, body, chalk, 0.1);
    plant(h, 0, 0, w, d, y + 0.1, 4, seed);
    for (const x of [-13, -4, 5, 14]) backDoor(h, x, -d / 2);
  },
};

export function storeShell({ building, base, near, offset }, light) {
  const m = building.store;
  if (!base && !near) return;
  plans[m.id]({ b: local(base, m, offset), g: local(near, m, offset), m, light, c: { trim: chalk, shut: shade, rail: iron } }, m);
}
