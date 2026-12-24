// Chicago's bench views (window.__sample, through the city kit's harness): `el` (in Wells Street under the L, looking
// north along the columns to the junction at Lake Street), `bridge` (on the Clark Street bridge, looking west along the
// river at the bridges and towers), `lake` (on the Columbus Drive bridge at the east edge of the Loop, looking east
// down the river to Lake Michigan). The rest are places in the districts round the Loop (PLACES). The car is out of every
// pose: the poses are the city's.

/** name: [camera x, height over the ground, z, looked-at x, height over the same ground, z], bake frame. */
const PLACES = {
  addison: [-1888, 1.7, -7209, -1990, 6, -7208], // Addison Street, the L and its station ahead
  armitage: [-1950, 1.7, -3966, -1850, 5, -3980], // Armitage Avenue under the L and its station
  lakeshore: [-535, 1.7, -5600, -620, 2, -5800], // Lake Shore Drive by the harbours
  kennedy: [-2480, 1.7, -1838, -2300, 3, -1300], // the Kennedy in its cutting, the towers ahead
  fulton: [-1700, 1.7, -217, -1900, 4, -214], // Randolph Street in the market
  oldtown: [-414, 1.7, -3348, -416, 5, -3450], // Wells Street
  pilsen: [-3200, 1.7, 2740, -3290, 5, 2738], // 18th Street by its L station
  chinatown: [-196, 1.7, 3301, -194, 4, 3400], // Wentworth Avenue
  bronzeville: [1025, 1.7, 5480, 1025, 3, 5600], // King Drive's boulevard
};
export function chicagoBench(game) {
  const { world } = game, off = world.offset;
  // bake frame -> world, and the ground under it
  const at = (cam, bx, by, bz, tx, ty, tz) => {
    const x = bx - off.x, z = bz - off.z, gy = Math.max(world.surface?.cut?.inside(x, z) ? -20 : 0, world.getGroundHeight(x, z));
    cam.position.set(x, gy + by, z); cam.up.set(0, 1, 0); cam.lookAt(tx - off.x, gy + ty, tz - off.z);
  };
  const poses = {
    el(cam) { game.hideCar(); at(cam, -348, 1.6, -130, -351, 7, -420); },
    bridge(cam) { game.hideCar(); at(cam, -108, 1.7, -560, -420, 1, -545); },
    lake(cam) { game.hideCar(); at(cam, 762, 1.8, -676, 1600, -2, -690); },
  };
  for (const [name, p] of Object.entries(PLACES)) poses[name] = (cam) => { game.hideCar(); at(cam, ...p); };
  return { poses };
}
