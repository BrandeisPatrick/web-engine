// Local wayfinding. Two reusable frames with printed inserts, made with the
// same batched street kit as Peachtree. Names on the shop boards are fictional.
import * as THREE from 'three';
import { roadStyle } from '@vibe/engine/world';
import { StreetModels, brass, enamel, lamp, metal } from '../../shared/street/model.js';
import { flowerBox, stone } from '../../shared/street/fixtures.js';
import { graniteDome } from './mountain.js';
import { parkProfile } from './park-road.js';

const places = {
  emory: ['EMORY', 'U N I V E R S I T Y', '#152e58', '#f1d292'],
  stone: ['Stone Mountain', 'P A R K    •    NORTH GATE', '#214638', '#ece3ba'],
  sandy: ['City Springs', 'S A N D Y   S P R I N G S', '#105767', '#a2e3d8'],
  buckhead: ['BUCKHEAD', 'P E A C H T R E E   R O A D', '#242832', '#dfbb7b'],
  druid: ['Druid Hills', 'H I S T O R I C   D I S T R I C T', '#264634', '#f4dfa6'],
  decatur: ['D E C A T U R', 'D O W N T O W N', '#234a5a', '#e6a762'],
  village: ['Stone Mountain', 'H I S T O R I C   V I L L A G E', '#763829', '#f5d489'],
  perimeter: ['PERIMETER', 'C E N T E R', '#30456a', '#c0e4ff'],
  buford: ['BUFORD PLAZA', 'G L O B A L   M A R K E T', '#9a3829', '#ffdd88'],
  doraville: ['DORAVILLE', 'F A R M E R S   M A R K E T', '#166344', '#ffde9a'],
  bakery: ['PANADERÍA', 'D U L C E   S O L', '#f9c953', '#693619'],
  noodle: ['Phở  •  Lotus', 'S A I G O N   K I T C H E N', '#922a29', '#fff0ca'],
  market: ['한강 마켓', 'H A N G A N G   M A R K E T', '#173b61', '#bbdeff'],
  cafe: ['ORCHARD', 'B U B B L E   T E A', '#175a4c', '#ffe3b8'],
};
function atlas(desk) {
  const canvas = document.createElement('canvas'), tiles = {}, k = desk ? 1 : 0.5;
  const w = 2048, h = 1536, g = canvas.getContext('2d');
  canvas.width = w * k; canvas.height = h * k;
  g.scale(k, k); g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  Object.entries(places).forEach(([key, [name, line, bg, accent]], i) => {
    const x = i % 2 * 1024, y = Math.floor(i / 2) * 216;
    tiles[key] = { u0: (x + 5) / w, u1: (x + 1019) / w, v0: 1 - (y + 211) / h, v1: 1 - (y + 5) / h };
    const civic = ['sandy', 'perimeter', 'decatur', 'buford', 'doraville', 'market', 'bakery'].includes(key);
    g.fillStyle = bg; g.fillRect(x, y, 1024, 216);
    g.strokeStyle = accent; g.lineWidth = 3; g.strokeRect(x + 18, y + 17, 988, 182);
    g.font = (civic ? 'bold 109px Arial, sans-serif' : 'bold 114px Georgia, serif');
    g.fillStyle = key === 'bakery' ? '#502d1c' : '#fff5df';
    g.fillText(name, x + 512, y + 86, 908);
    g.font = 'bold 37px Arial, sans-serif'; g.fillStyle = accent;
    g.fillText(line, x + 512, y + 167, 865);
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = desk ? 8 : 4; map.name = 'Metro place names';
  return { map, tiles };
}

function entrance(b, id) {
  const masonry = id === 'stone' ? 0x77614b : 0xbaac98;
  b.box(0, 0.32, 0, 9.36, 0.72, 1.19, stone);
  b.box(0, 1.55, 0, 8.46, 2.05, 0.79, masonry);
  for (const side of [0, Math.PI]) {
    const a = b.at(0, 0, 0, side);
    a.box(0, 1.627, 0.42, 8.266, 1.778, 0.10, brass);
    a.panel(0, 1.628, 0.48, 8.18, 1.69, a.print(id, 0.99, 0.14));
    a.close.box(0, 2.52, 0.485, 8.21, 0.033, 0.045, lamp);
  }
  b.box(0, 2.637, 0, 8.84, 0.15, 1.035, stone);
  for (const s of [-1, 1]) {
    b.box(s * 4.51, 1.44, 0, 0.77, 2.87, 1.19, masonry);
    b.box(s * 4.51, 2.94, 0, 0.94, 0.15, 1.34, stone);
    for (let j = 1; j < 7; j++) b.close.box(s * 4.51, 0.405 * j, 0, 0.785, 0.022, 1.21, 0x796b5b);
    flowerBox(b.at(s * 3.55, 0, 1.08), 2.48);
  }
}

function pylon(b, id) {
  const paint = metal(0x544941);
  for (const s of [-1, 1]) {
    b.box(s * 2.51, 4.58, 0, 0.32, 9.16, 0.58, paint);
    b.box(s * 2.51, 0.71, 0, 0.84, 1.45, 1.01, stone);
    b.close.box(s * 2.51, 7.7, 0, 0.42, 0.117, 0.63, brass);
  }
  b.box(0, 5.995, 0, 6.53, 6.98, 0.655, enamel);
  const labels = id === 'buford' ? [id, 'market', 'noodle', 'bakery', 'cafe'] : [id, 'bakery', 'market', 'cafe', 'noodle'];
  for (const side of [0, Math.PI]) {
    const a = b.at(0, 0, 0, side);
    labels.forEach((text, i) => {
      const y = 8.725 - i * 1.36;
      a.panel(0, y, 0.336, 6.36, 1.304, a.print(text, 1.28, 0.185));
      a.close.box(0, y - 0.665, 0.36, 6.47, 0.036, 0.072, brass);
    });
  }
  flowerBox(b, 4.66);
}

// Find a setback outside the walking strip on the approach. All sites are laid
// out before the map is shifted to the chosen spawn, so changing starts is harmless.
function site(stop, roads) {
  const [x, z] = stop.p, dx = -Math.sin(stop.h), dz = -Math.cos(stop.h);
  // Give the junctions on Hilderbrand and Park Avenue room for a turn. Place the
  // tall Buford sign farther down the approach so its name clears the phone HUD.
  const ahead = stop.id === 'sandy' || stop.id === 'doraville' ? 44 : stop.id === 'buford' ? 36 : 27;
  const x1 = x + ahead * dx, z1 = z + ahead * dz;
  let best, dd = Infinity;
  for (const r of roads) for (let j = 1; j < r.p.length; j++) {
    const [a, c] = r.p[j - 1], [u, v] = r.p[j];
    const l = Math.hypot(u - a, v - c) || 1, tx = (u - a) / l, tz = (v - c) / l;
    const s = Math.max(0, Math.min(l, (x1 - a) * tx + (z1 - c) * tz));
    const px = a + tx * s, pz = c + tz * s, d = Math.hypot(px - x1, pz - z1);
    if (d >= dd) continue;
    dd = d;
    const st = roadStyle(parkProfile(r)), side = ['stone', 'sandy', 'doraville'].includes(stop.id) ? -1 : 1;
    const dist = (st.hw + st.sidewalk + 4.95) * side * Math.sign(tx * dx + tz * dz);
    const mx = px - tz * dist, mz = pz + tx * dist;
    const tall = stop.id === 'buford' || stop.id === 'doraville';
    best = { id: stop.id, x: mx, z: mz, yaw: Math.atan2(x - mx, z - mz), tall, vx: x - mx, vz: z - mz };
  }
  return best;
}

export function wayfinding(delta, desk) {
  const sites = []; // (a loop: a callback here would keep the whole bake alive for as long as these functions)
  for (const s of delta.starts) if (places[s.id]) sites.push(site(s, delta.roads));
  let models;
  return {
    name: 'metroPlaces',
    sites,
    inSightline(x, z, radius = 0) {
      for (const s of sites) {
        const dx = x - s.x, dz = z - s.z;
        if (Math.abs(dx) > 42 || Math.abs(dz) > 42) continue;
        const f = (dx * s.vx + dz * s.vz) / (s.vx ** 2 + s.vz ** 2);
        if (f > 0 && f < 1 && Math.hypot(dx - f * s.vx, dz - f * s.vz) < 5.5 + radius) return true;
      }
      return false;
    },
    occupies(x, z, r = 0) {
      for (const s of sites) {
        const dx = x - s.x, dz = z - s.z;
        if (Math.abs(dx) < 6 + r && Math.abs(dz) < 6 + r && dx * dx + dz * dz < (5.5 + r) ** 2) return true;
      }
      return false;
    },
    afterProps(ctx) {
      const { offset, colliders, groundAt } = ctx;
      models = new StreetModels(atlas(desk), desk, offset, groundAt);
      for (const { id, x, z, yaw, tall } of sites) {
        const g = models.put(id, x, 0, z, yaw, b => (tall ? pylon : entrance)(b, id), [235, 68, 40]);
        const count = tall ? 3 : 5;
        for (let j = -count; j <= count; j++) {
          const a = x + j * 0.9 * Math.cos(yaw) - offset.x, c = z - j * 0.9 * Math.sin(yaw) - offset.z;
          colliders.add(a - 0.55, g - 0.3, a + 0.55, g + (tall ? 9.2 : 2.95), c - 0.55, c + 0.55, 1);
        }
      }
      const group = models.build();
      const stone=graniteDome(ctx,group);
      this.rockTexture=stone.material.map;
      group.add(stone);
      return group;
    },
    update(dt, p, darkness) { models.update(p, darkness, dt); },
  };
}
