// The city demos' corner map: the engine's Minimap, framed and heading-up, mounted in a corner (bottom-left by
// default) from world.getMinimapData(): water, land (outside a map's outline: paper), parks, building blocks and the roads by class (motorways
// brightest, on top) at a width from their lanes, an elevated railway (class 'rail', no lanes) as a dashed line, in a
// palette, a view that widens with speed, and the traffic as blips.
//
//   const mm = cityMinimap({ layer, world, palette: { roads: { motorway: '#38e1ff' } }, corner: touch ? 'tl' : 'bl' });
//   per frame: mm.update(dt, x, z, bearingDeg, kmh);   // bearing: clockwise from north (-yaw in degrees)
//   mm.note('Wynwood · 2.1 km')   a line of text over the map's lower edge
//   mm.map is the Minimap (addMarker({ kind: 'goal', x, z }), setRoute(points)); mm.panel the corner Panel; mm.data
//   the map data with each road's width (city-map.js, the full map on M, draws from the same picture and lines).
import { Panel, Minimap, injectStyle } from '@vibe/engine/ui';

/** The default look; a demo passes the keys it changes (`roads` merges per class). */
export const PALETTE = {
  water: '#0f2130', land: '#1b1e24', parks: '#1e3427', buildings: '#323843', casing: 'rgba(8,10,14,.7)',
  // a map with an outline (city.json `charted`): the land outside it as pale paper, the outline drawn over it
  paper: '#5a564c', outline: 'rgba(236,228,210,.55)',
  // road colours by class, drawn in this order (the last on top)
  roads: { default: '#5f6672', tertiary: '#7d8592', secondary: '#9ca4b0', primary: '#cfd4dc', trunk: '#ecc77e', motorway: '#f2b24c' },
  rail: '#b48cff', car: 'rgba(235,240,248,.6)', frame: 'rgba(255,255,255,.28)', route: null,
};
// a road's width (m): from its lanes (a one-way carriageway's own), at most five, so a freeway's carriageways do not
// swallow the map; service roads and ramps (`_link`) narrow, so a freeway reads as one road with its ramps; no lanes
// (a railway): the strokes alone. The casing is 5 m wider.
const roadWidth = (lanes, cls) => (!lanes ? 0 : cls === 'service' || cls.endsWith('_link') ? 2.5 : 2.5 + 2 * Math.min(lanes, 5));

const CSS = `.cm-wrap canvas{filter:drop-shadow(0 4px 12px rgba(0,0,0,.55))}
.cm-note{position:absolute;left:8px;right:8px;bottom:8px;text-align:center;pointer-events:none}
.cm-note span{display:inline-block;max-width:100%;box-sizing:border-box;padding:3px 8px;border-radius:9px;background:rgba(9,14,19,.82);color:#f4f4ee;
  font:600 11px/1.3 system-ui,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cm-note:empty{display:none}`;

/**
 * @param {object} o
 * @param {import('@vibe/engine/ui').UILayer} o.layer
 * @param {{ getMinimapData?: () => any, traffic?: any }} o.world  a MapWorld
 * @param {object} [o.data]  the map data (default world.getMinimapData()), for a demo that adds its own roads (with
 *   their roadClasses and roadLanes; class 'rail' with 0 lanes for a railway)
 * @param {object} [o.palette]  keys of PALETTE to change
 * @param {'bl'|'tl'|'br'|'tr'} [o.corner='bl']
 * @param {number} [o.size=200]  css px (scaled with the layer)
 * @param {[number, number]} [o.view=[300, 600]]  view width (m) standing still and from 160 km/h
 * @param {boolean} [o.traffic=true]  the world's traffic as car blips
 */
export function cityMinimap({ layer, world, data = world.getMinimapData && world.getMinimapData(), palette = {}, corner = 'bl', size = 200, view = [300, 600], traffic = true }) {
  injectStyle('city-minimap', CSS);
  if (world.overview && data) data = world.overview(data); // a phone that built only the area round the car: the whole city's main roads (travel/area.js)
  const P = { ...PALETTE, ...palette, roads: { ...PALETTE.roads, ...palette.roads } };
  const classStrokes = {};
  for (const [cls, c] of Object.entries(P.roads)) classStrokes[cls] = [[5, P.casing], [0, c]];
  classStrokes.rail = [[7, P.casing], [3.5, P.rail], [3.5, P.casing, [5, 5]]];
  const panel = new Panel({ parent: layer, corner, className: 'cm-wrap', glass: false });
  const map = new Minimap({
    parent: panel, size, maxDim: data?.maxDim, foot: false, frame: 'rounded', frameColor: P.frame, background: P.water, routeColor: P.route,
    fills: { water: P.water, land: P.land, parks: P.parks, buildings: P.buildings, paper: P.paper, outline: P.outline }, classStrokes,
  });
  layer.onScale((s) => map.setScale(s));
  const D = data && { ...data, localDetail: true, roadWidths: data.roadLanes && data.roadLanes.map((l, i) => roadWidth(l, data.roadClasses[i])) };
  if (D) map.setData(D);
  // one car blip per traffic slot, moved every frame (hidden while the slot is inactive)
  const T = traffic && world.traffic && world.traffic.pp ? world.traffic : null;
  const cars = T ? Array.from({ length: T.pp.length / 6 }, () => map.addMarker({ kind: 'car', color: P.car, radius: 3, clamp: false })) : [];
  const pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, brake: 0, active: false };
  let note = null, noted = '';
  return {
    /** A line of text over the map's lower edge (the route on the way); '' takes it away. */
    note(text = '') {
      if (text === noted) return;
      noted = text;
      if (!note) panel.el.append(note = Object.assign(document.createElement('div'), { className: 'cm-note' }));
      note.replaceChildren(...(text ? [Object.assign(document.createElement('span'), { textContent: text })] : []));
    },
    map, panel, data: D, // data: what the map was drawn from (the full map, city-map.js, draws its roads from it too)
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
