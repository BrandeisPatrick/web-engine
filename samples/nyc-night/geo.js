// The map's geographic frame (tools/bake-map.mjs proj): latitude / longitude <-> metres round the city's centre.
const DEG = Math.PI / 180, R_EARTH = 6378137, CENTER = { lat: 40.7565, lon: -73.9865 };

/** Latitude / longitude -> { x, z } in a MapWorld's frame, or with no world in the bake frame. */
export function geo(world, lat, lon) {
  const C = world ? world.data.center : CENTER, o = world ? world.offset : { x: 0, z: 0 };
  return { x: (lon - C.lon) * DEG * R_EARTH * Math.cos(C.lat * DEG) - o.x, z: -(lat - C.lat) * DEG * R_EARTH - o.z };
}

/** A bake-frame point (metres round the centre, as city.json and map-edits.json write them) in the world's frame. */
export const geoAt = (world, x, z) => ({ x: x - world.offset.x, z: z - world.offset.z });
