// Atlanta's bench views (window.__sample, through the city kit's harness), at golden hour with the traffic running:
// `downtown` (Peachtree Street at Peachtree Center, at eye level, looking south between the towers), `merge` (the
// Connector's northbound on-ramp from Fort Street at its nose: the acceleration lane, the gore and the freeway ahead
// toward the city's tallest tower, from chase-camera height), `skyline` (the northbound Connector short of the Baker
// Street overpasses, looking at the city's tallest tower: the long freeway view, the downtown towers on the left). The car is out of every pose (hidden). Points are
// in the bake frame (city.json: x east, z south). Also what the captures hold still.

export function atlantaBench(game) {
  const { world } = game, o = world.offset;
  // camera at bake (x, z) h m above the ground, looking at bake (tx, tz) ty m above it
  const view = (x, z, h, tx, tz, ty) => (cam) => {
    const gy = world.getGroundHeight(x - o.x, z - o.z);
    cam.position.set(x - o.x, gy + h, z - o.z); cam.up.set(0, 1, 0); cam.lookAt(tx - o.x, gy + ty, tz - o.z);
    cam.fov = 62; cam.updateProjectionMatrix();
    game.hideCar();
  };
  return {
    poses: {
      downtown: view(273, -110, 1.7, 266, 300, 48),
      merge: view(1117, 199, 2.6, 990, -20, 4),
      skyline: view(908, -90, 2.4, 404, -1143, 60),
    },
    after() {
      game.hud.update(0, game); // the corner map at the pose
      if (game.loose) game.loose.render();
    },
  };
}
