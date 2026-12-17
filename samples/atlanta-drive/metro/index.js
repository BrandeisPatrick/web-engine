// Extra OSM corridors are a delta on the same downtown bake. The original street geometry,
// custom landmarks and the manual Connector fixes stay in one coordinate frame.
import { ATL } from '../dress.js';
import { fetchCityData } from '../../shared/city-data.js';
import { parkTrees, insidePark } from './mountain.js';
import { wayfinding } from './places.js';
import { districtFronts, dressBlocks, onBlock } from './districts.js';
import { travelControls } from './travel.js';
import { plantStreets, meadow } from './landscape.js';

function retained(end) {
  // The I-75 side of the northern split is still closed. The old I-20 and
  // southern Connector barriers would now block through traffic.
  return end.c === 'motorway' && (end.at[0] === -23 || end.at[0] === -164);
}

// Centre and size in metres, rotation in degrees. Each plot goes through MapWorld's
// usual building, detail, streaming and collision machinery, including its far level.
function block([x, z, w, d, angle, h, kind], types) {
  const a = angle * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const p = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([u, v]) =>
    [x + u * w * c - v * d * s, z + u * w * s + v * d * c]);
  return { p, h, t: types[kind] };
}

export function addCorridors(map, delta, places = null) {
  if (delta.v !== 1 || !delta.joins.every(([x, z]) => map.ends.some(e => e.p[0] === x && e.p[1] === z))) {
    throw new Error('The Atlanta corridors need the matching downtown map.');
  }
  for (const key of ['charted', 'chartHoles', 'bounds', 'outer', 'size']) map[key] = delta[key];
  // Put Downtown in the right lane of one-way Fort Street, clear of its dashed divider.
  const downtown = map.starts.find(p => p.name === 'Downtown');
  if (downtown) Object.assign(downtown, { p: [1156.82, 650.07], h: -0.0524 });
  for (const key of ['roads', 'parks', 'trees', 'buildings', 'parking', 'water', 'signals', 'starts', 'parts']) {
    if (delta[key]) map[key] = (map[key] || []).concat(delta[key]);
  }
  map.ends = map.ends.filter(({ p }) => !delta.joins.some(([x, z]) => p[0] === x && p[1] === z));
  for (const plot of delta.plots) {
    const [x, z, w, d] = plot, r = Math.hypot(w, d) * 0.5;
    if (places?.occupies(x, z, r) || onBlock(x, z, r) || insidePark(x, z)) continue;
    const b = block(plot, delta.types);
    if (b.t === 'university') b.m = 'limestone';
    if (b.t === 'office' && b.h > 36) b.m = 'glass';
    map.buildings.push(b);
  }
  dressBlocks(map);
  parkTrees(map);
  plantStreets(map, delta);
  return map;
}

export async function metroWorld(game, edges) {
  const delta = await fetchCityData(ATL + 'map/metro.json.gz');
  const id = game.params.get('start') || game.params.get('metro');
  const places = wayfinding(delta, game.desk);
  game.metro = { travelControls };
  return look => {
    const details = look.plugins?.find(p => p.name === 'streetDetails');
    if (details) details.districtFronts = districtFronts;
    const oldStyle = look.buildings.style;
    const spawn = { ...look.spawn };
    return {
      ...look, spawn,
      extendMap(map) {
        addCorridors(map, delta, places);
        const start = id && map.starts.find(s => (s.id || s.name.toLowerCase().replaceAll(' ', '-')) === id);
        if (start) spawn.at = { x: start.p[0], z: start.p[1], heading: start.h, name: start.name };
      },
      plugins: [...(look.plugins || []), places, meadow(game.desk)],
      props: { ...look.props, reserve: (x, z, r) => look.props?.reserve?.(x, z, r) ||
        places.occupies(x, z, r) || places.inSightline(x, z) || onBlock(x, z, r) },
      buildings: { ...look.buildings, tileSize: game.desk ? 520 : 400, style: { ...oldStyle,
        storeDressing: (x, z, l) => !onBlock(x, z) && (!oldStyle.storeDressing || oldStyle.storeDressing(x, z, l)) } },
      vegetation: { ...look.vegetation, max: 48000, keep: (x, z) =>
        (!look.vegetation.keep || look.vegetation.keep(x, z)) && !places.occupies(x, z, 2) &&
          !places.inSightline(x, z) && !onBlock(x, z, 0.5, true) },
      edges: { designed: edges.filter(retained), thin: true },
    };
  };
}
