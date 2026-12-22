// Supply the close street furniture by reusing the actual city placements. Replacements sit on the
// same ground and occupy the same collider as their procedural counterpart. See Props.hideFurniture.
import { bench, flowerBox } from '../../shared/street/fixtures.js';
import { meter, basket, treeGuard, dispenser } from '../../shared/street/curb.js';
import { shelter, bicycle } from '../../shared/street/transit.js';

const rackSites = [
  [274.88, 118.98, 1.554 + Math.PI, 0], [259.55, 225, 1.554, 1], [184.89, 466.01, 1.145, 0],
];

function cycles(models, offset, colliders) {
  for (const [x, z, yaw, i] of rackSites) {
    models.put('cycle' + i, x, 0.17, z, yaw, b => bicycle(b, i), [74, 36, 18]);
    const g = models.ground(x, z);
    // Two short boxes keep the angled stand at the park close to its footprint.
    const s = Math.sin(yaw), c = Math.cos(yaw);
    for (const d of [-0.47, 0.47]) {
      const u = x + d * c - offset.x, v = z - d * s - offset.z;
      const w = Math.abs(c) * 0.47 + Math.abs(s) * 0.21, h = Math.abs(s) * 0.47 + Math.abs(c) * 0.21;
      colliders.add(u - w, g + 0.17, u + w, g + 1.28, v - h, v + h, 3);
    }
  }
}

const models = { meter, bench, trashCan: basket, planter: (b) => flowerBox(b, 1.39), treeGrate: treeGuard };
const reach = [104, 53, 24];

// A measured strip beside each leg of the loop. Stay off the side streets and the parking lots beyond.
export function onLoop(x, z) {
  if (x < 130 || x > 450 || z < 60 || z > 560) return false;
  if (Math.abs(x - (425 - z * 0.06)) < 18 || (z < 115 && x > 250 && x < 426)) return true;
  return Math.abs(x - (z < 306 ? 270 - z * 0.017 : 265 - (z - 306) * 0.46)) < 18;
}

export function curb(modelsOut, { world, offset, colliders }) {
  const P = world.props;
  let k = 0, boxes = 0, guards = 0, shelters = 0;
  for (const [type, list] of P.F.types) {
    for (const p of list) {
      const id = k++, x = p.x + offset.x, z = p.z + offset.z;
      if (!onLoop(x, z)) continue;
      if (type === 'shelter') {
        // Keep the transparent glazing, frame and the printed ad on the ends.
        modelsOut.place('shelter', x, p.y, z, p.yaw + Math.PI, shelter, reach);
        shelters++;
      } else if (type === 'bikeRack' && rackSites.some(([u, v]) => Math.hypot(u - x, v - z) < 1.1)) {
        P.hideFurniture(id);
      } else if (type === 'treeGuard') {
        P.hideFurniture(id); // the replacement grate already carries rails
      } else if (type === 'newsBox') {
        const i = boxes++ % 3;
        P.hideFurniture(id);
        modelsOut.place('dispenser' + i, x, p.y, z, p.yaw + Math.PI, (b) => dispenser(b, i), reach);
      } else if (models[type]) {
        P.hideFurniture(id);
        if (type === 'treeGrate') guards++;
        modelsOut.place(type, x, p.y, z, p.yaw + Math.PI, models[type], reach);
      }
    }
  }
  // The procedural phone kit has no metal guards. Reuse the same model at planted, paved sites.
  if (!P.kit) for (const p of P.trees?.placements || []) {
    const x = p.x + offset.x, z = p.z + offset.z;
    if (p.kind === 'park' || !onLoop(x, z) || world.pavingLift(p.x, p.z) < 0.14) continue;
    let yaw = null, distance = Infinity, gap = Infinity;
    world.net.segHash.forEachNear(p.x, p.z, 12, (s, t, lat, d) => {
      gap = Math.min(gap, d - s.hw);
      if (s.zone || d >= distance) return;
      distance = d; yaw = Math.atan2(s.az - s.bz, s.bx - s.ax);
    });
    if (!Number.isFinite(yaw) || gap < 0.76 || gap > 1.61) continue;
    modelsOut.place('treeGrate', x, P.baseY(p.x, p.z), z, yaw, treeGuard, reach); guards++;
  }
  cycles(modelsOut, offset, colliders);
  return { guards, boxes, shelters, bikes: rackSites.length };
}
