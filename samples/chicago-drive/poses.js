// Chicago's bench views (window.__sample, through the city kit's harness): `el` (in Wells Street under the L, looking
// north along the columns to the junction at Lake Street), `bridge` (on the Clark Street bridge, looking west along the
// river at the bridges and towers), `lake` (on the Columbus Drive bridge at the east edge of the Loop, looking east
// down the river to Lake Michigan). The car is out of every pose: the poses are the city's.
export function chicagoBench(game) {
  const { world } = game, off = world.offset;
  // bake frame -> world, and the ground under it
  const at = (cam, bx, by, bz, tx, ty, tz) => {
    const x = bx - off.x, z = bz - off.z, gy = Math.max(0, world.getGroundHeight(x, z));
    cam.position.set(x, gy + by, z); cam.up.set(0, 1, 0); cam.lookAt(tx - off.x, gy + ty, tz - off.z);
  };
  const poses = {
    el(cam) { game.hideCar(); at(cam, -348, 1.6, -130, -351, 7, -420); },
    bridge(cam) { game.hideCar(); at(cam, -108, 1.7, -560, -420, 1, -545); },
    lake(cam) { game.hideCar(); at(cam, 762, 1.8, -676, 1600, -2, -690); },
  };
  return { poses };
}
