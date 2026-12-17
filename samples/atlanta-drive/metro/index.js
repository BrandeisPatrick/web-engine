// Extra OSM corridors are a delta on the same downtown bake. The original street geometry,
// custom landmarks and the manual Connector fixes stay in one coordinate frame.
import { ATL } from '../dress.js';
import { fetchCityData } from '../../shared/city-data.js';
import { parkTrees, insidePark } from './mountain.js';
import { wayfinding } from './places.js';
import { districtFronts, dressBlocks, onBlock } from './districts.js';
import { travelControls } from './travel.js';
import { findPlace } from './routes.js';
import { plantStreets, meadow } from './landscape.js';
import { prepareArchitecture, plantGardens } from './architecture/sites.js';
import { residence } from '../../shared/architecture/residences.js';
import { college } from '../../shared/architecture/campus.js';
import { residenceFinishes } from '../../shared/architecture/finishes.js';
import { outline, compactPlots } from './architecture/plots.js';

function retained(end) {
  // The I-75 side of the northern split is still closed. The old I-20 and
  // southern Connector barriers would now block through traffic.
  return end.c === 'motorway' && (end.at[0] === -23 || end.at[0] === -164);
}

// Centre and size in metres, rotation in degrees. Each plot goes through MapWorld's
// usual building, detail, streaming and collision machinery, including its far level.
function block(row, types) {
  const [x, z, w, d, angle, h, kind] = row;
  return { p: outline(x,z,w,d,angle), h, t: types[kind], metroPlot: row };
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
  // Append infill after the mapped and custom blocks. All earlier buildings
  // retain their indices, footprints and positions.
  for (const plot of delta.infill || []) {
    const [x, z, w, d] = plot, r = Math.hypot(w, d) * .5;
    if (onBlock(x,z,r) || places?.occupies(x,z,r) || places?.inSightline(x,z) || insidePark(x,z)) continue;
    const b = block(plot, delta.types);
    b.infill = true;
    if (b.t === 'university') b.m = 'limestone';
    if (b.t === 'retail') b.m = 'brick';
    map.buildings.push(b);
  }
  parkTrees(map);
  plantStreets(map, delta);
  plantGardens(map, prepareArchitecture(map));
  return map;
}

export async function metroWorld(game, edges) {
  const delta = await fetchCityData(ATL + 'map/metro.json.gz');
  const id = game.params.get('start') || game.params.get('metro');
  const places = wayfinding(delta, game.desk);
  game.metro = { travelControls, residenceFinishes, compactPlots };
  const home = out => residence(out, !game.desk);
  const campus = out => college(out, !game.desk);
  return look => {
    const details = look.plugins?.find(p => p.name === 'streetDetails');
    if (details) details.districtFronts = districtFronts;
    const oldStyle = look.buildings.style;
    const spawn = { ...look.spawn };
    return {
      ...look, spawn,
      extendMap(map) {
        addCorridors(map, delta, places);
        const start = findPlace(map.starts, id);
        if (start) spawn.at = { x: start.p[0], z: start.p[1], heading: start.h, name: start.name };
      },
      plugins: [...(look.plugins || []), places, meadow(game.desk)],
      props: { ...look.props,
        streets: { ...look.props?.streets,
          parkingMeters: name => !/^(Dowman Drive|Eagle Row|Fishburne Drive|North Decatur Road|Oxford Road|Oakdale Road|Fairview Road|Clifton Road|Emory Drive|Lullwater Road)/.test(name) },
        reserve: (x, z, r) => look.props?.reserve?.(x, z, r) ||
        places.occupies(x, z, r) || places.inSightline(x, z) || onBlock(x, z, r) },
      // With a fixed grid over the expanded map a detail cell could be two
      // kilometres across. A driver at its edge lost even the nearest porches.
      buildings: { ...look.buildings, tileSize: game.desk ? 520 : 400,
        cellSize: game.desk ? 260 : 200, style: { ...oldStyle,
        modelFor: b => b.atl ? (b.atl.campus ? campus : home) : oldStyle.modelFor?.(b),
        storeDressing: (x, z, l) => !onBlock(x, z) && (!oldStyle.storeDressing || oldStyle.storeDressing(x, z, l)) } },
      // Keep ground queries unpacked around the resident districts. More
      // distant pages stay lossless and reopen on their first access.
      streaming: { ...look.streaming, rasterRadius: game.desk ? 1100 : 820, roadCell: 256, far: { cell: 900 } },
      vegetation: { ...look.vegetation, impostorCell: 1400, max: 48000, keep: (x, z) =>
        (!look.vegetation.keep || look.vegetation.keep(x, z)) && !places.occupies(x, z, 2) &&
          !places.inSightline(x, z) && !onBlock(x, z, 0.5, true) },
      edges: { designed: edges.filter(retained), thin: true },
    };
  };
}
