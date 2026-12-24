// Atlanta's bench views (window.__sample, through the city kit's harness), at golden hour with the traffic running:
// `downtown` (Peachtree Street at Peachtree Center, at eye level, looking south between the towers), `merge` (the
// Connector's northbound on-ramp from Fort Street at its nose: the acceleration lane, the gore and the freeway ahead
// toward the city's tallest tower, from chase-camera height), `skyline` (the northbound Connector short of the Baker
// Street overpasses, looking at the city's tallest tower: the long freeway view, the downtown towers on the left). The car is out of every pose (hidden). Points are
// in the bake frame (city.json: x east, z south). Also what the captures hold still.

// The metro: one view from the chase camera at a start place (tools/atlanta-metro/grow.py) in each part of the outer map. A phone
// builds the area round its start only: its bench has the views inside that.
const PLACES = ['east-point', 'belvedere', 'mount-paran', 'east-lake', 'bolton', 'college-park',
  'airport', 'cumberland', 'marietta', 'norcross', 'north-springs', 'panola', 'forest-park', 'fulton'];

export function atlantaBench(game) {
  const { world } = game, o = world.offset;
  // camera at bake (x, z) h m above the ground, looking at bake (tx, tz) ty m above it
  const view = (x, z, h, tx, tz, ty) => (cam) => {
    const gy = world.getGroundHeight(x - o.x, z - o.z);
    cam.position.set(x - o.x, gy + h, z - o.z); cam.up.set(0, 1, 0); cam.lookAt(tx - o.x, gy + ty, tz - o.z);
    cam.fov = 62; cam.updateProjectionMatrix();
    game.hideCar();
  };
  // (world.starts are in the world's frame)
  const b = world.bounds, inside = ([x, z]) => x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ;
  const outer = {};
  for (const { id, p, h } of world.starts) if (PLACES.includes(id) && inside(p)) {
    const x = p[0] + o.x, z = p[1] + o.z, dx = -Math.sin(h), dz = -Math.cos(h);
    outer[id] = view(x - 7 * dx, z - 7 * dz, 2.4, x + 40 * dx, z + 40 * dz, 2.4);
  }
  return {
    poses: {
      downtown: view(273, -110, 1.7, 266, 300, 48),
      merge: view(1117, 199, 2.6, 990, -20, 4),
      skyline: view(965, -58, 2.4, 760, -185, 30),
      ...outer,
    },
    after() {
      game.hud.update(0, game); // the corner map at the pose
      if (game.loose) game.loose.render();
    },
  };
}
