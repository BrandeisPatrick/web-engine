// The city demos' corner map: the engine's Minimap, framed and heading-up, mounted in a corner (bottom-left by
// default) from world.getMinimapData(): water, land, parks, building blocks and the roads by class (motorways widest
// and brightest, side streets thin) in a palette, a view that widens with speed, and the traffic as blips.
//
//   const mm = cityMinimap({ layer, world, palette: { roads: { motorway: '#38e1ff' } }, corner: touch ? 'tl' : 'bl' });
//   per frame: mm.update(dt, x, z, bearingDeg, kmh);   // bearing: clockwise from north (-yaw in degrees)
//   mm.map is the Minimap (addMarker({ kind: 'goal', x, z }), setRoute(points)); mm.panel the corner Panel.
import { Panel, Minimap, injectStyle } from '@vibe/engine/ui';

/** The default look; a demo passes the keys it changes (`roads` merges per class). */
export const PALETTE = {
  water: '#0f2130', land: '#1b1e24', parks: '#1e3427', buildings: '#323843', casing: 'rgba(8,10,14,.7)',
  roads: { default: '#5f6672', tertiary: '#7d8592', secondary: '#9ca4b0', primary: '#cfd4dc', trunk: '#ecc77e', motorway: '#f2b24c' },
  car: 'rgba(235,240,248,.6)', frame: 'rgba(255,255,255,.28)', route: null,
};
// road width per class (m), drawn in this order (the last on top); the casing is 5 m wider
const WIDTHS = { default: 7, tertiary: 9, secondary: 11, primary: 13, trunk: 16, motorway: 18 };

const CSS = '.cm-wrap canvas{filter:drop-shadow(0 4px 12px rgba(0,0,0,.55))}';

/**
 * @param {object} o
 * @param {import('@vibe/engine/ui').UILayer} o.layer
 * @param {{ getMinimapData?: () => any, traffic?: any }} o.world  a MapWorld
 * @param {object} [o.data]  the map data (default world.getMinimapData()), for a demo that adds its own roads
 * @param {object} [o.palette]  keys of PALETTE to change
 * @param {'bl'|'tl'|'br'|'tr'} [o.corner='bl']
 * @param {number} [o.size=200]  css px (scaled with the layer)
 * @param {[number, number]} [o.view=[300, 600]]  view width (m) standing still and from 160 km/h
 * @param {boolean} [o.traffic=true]  the world's traffic as car blips
 */
export function cityMinimap({ layer, world, data = world.getMinimapData && world.getMinimapData(), palette = {}, corner = 'bl', size = 200, view = [300, 600], traffic = true }) {
  injectStyle('city-minimap', CSS);
  const P = { ...PALETTE, ...palette, roads: { ...PALETTE.roads, ...palette.roads } };
  const classStrokes = {};
  for (const [cls, w] of Object.entries(WIDTHS)) classStrokes[cls] = [[w + 5, P.casing], [w, P.roads[cls]]];
  const panel = new Panel({ parent: layer, corner, className: 'cm-wrap', glass: false });
  const map = new Minimap({
    parent: panel, size, foot: false, frame: 'rounded', frameColor: P.frame, background: P.water, routeColor: P.route,
    fills: { water: P.water, land: P.land, parks: P.parks, buildings: P.buildings }, classStrokes,
  });
  layer.onScale((s) => map.setScale(s));
  if (data) map.setData(data);
  // one car blip per traffic slot, moved every frame (hidden while the slot is inactive)
  const T = traffic && world.traffic && world.traffic.pp ? world.traffic : null;
  const cars = T ? Array.from({ length: T.pp.length / 6 }, () => map.addMarker({ kind: 'car', color: P.car, radius: 3, clamp: false })) : [];
  const pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, brake: 0, active: false };
  return {
    map, panel,
    /** x, z: the player (m); bearingDeg: clockwise from north; kmh: speed, widens the view */
    update(dt, x, z, bearingDeg, kmh) {
      for (let i = 0; i < cars.length; i++) {
        const m = cars[i];
        T.pose(i, pose);
        m.visible = pose.active; m.x = pose.x; m.z = pose.z; m.yaw = pose.yaw;
      }
      map.update(dt, x, z, bearingDeg, view[0] + Math.min(1, Math.abs(kmh) / 160) * (view[1] - view[0]));
    },
  };
}
