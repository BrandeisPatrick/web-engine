// Extra OSM corridors are a delta on the same downtown bake. The original street geometry,
// custom landmarks and the manual Connector fixes stay in one coordinate frame.
import { ATL, SPAWN } from '../dress.js';
import { fetchCityData } from '../../shared/city-data.js';
import { parkTrees, insidePark } from './mountain.js';
import { parkProfile, parkRoad } from './park-road.js';
import { wayfinding } from './places.js';
import { districtFronts, dressBlocks, onBlock } from './districts.js';
import { paveShops, commercialFronts } from './commercial.js';
import { travelControls } from './travel.js';
import { findPlace } from './routes.js';
import { plantStreets, meadow, pathMask } from './landscape.js';
import { prepareArchitecture, plantGardens } from './architecture/sites.js';
import { widenLots } from './architecture/lots.js';
import { residence } from '../../shared/architecture/residences.js';
import { college } from '../../shared/architecture/campus.js';
import { residenceFinishes } from '../../shared/architecture/finishes.js';
import { outline, compactPlots } from './architecture/plots.js';
import { GARDEN, placeHomes, ringOf, metres } from './architecture/homes.js';
import { roadsideStores } from './stores.js';
import { joinLots, nearMetro, startOf } from './regions.js';

// Starts that are in neither map: dress.js, and the southbound freeway entry by the Buford Highway shops.
const START = { ...SPAWN, northeast: { x: 2946.38, z: -5341.98, heading: 1.8884 } };

// Centre and size in metres, rotation in degrees. Each plot goes through MapWorld's
// usual building, detail, streaming and collision machinery, including its far level.
function block(row, types) {
  const [x, z, w, d, angle, h, kind] = row;
  return { p: outline(x,z,w,d,angle), h, t: types[kind], metroPlot: row };
}

// homes: the file of real houses (architecture/homes.js), on the desktop tier.
export function addCorridors(map, delta, places = null, select = null, stores = null, homes = null) {
  if (delta.v !== 1 || !delta.joins.every(([x, z]) => map.ends.some(e => e.p[0] === x && e.p[1] === z))) {
    throw new Error('The Atlanta corridors need the matching downtown map.');
  }
  delta = { ...delta, roads: delta.roads.map(parkProfile) };
  const real = homes ? placeHomes(map, delta, homes) : [];
  for (const key of ['charted', 'chartHoles', 'bounds', 'outer', 'size']) map[key] = delta[key];
  // Put Downtown in the right lane of one-way Fort Street, clear of its dashed divider.
  const downtown = map.starts.find(p => p.name === 'Downtown');
  if (downtown) Object.assign(downtown, { p: [1156.82, 650.07], h: -0.0524 });
  // Speed limits, HOV lanes and turn arrows of the downtown freeways, by their place in city.json (tools/atlanta-metro/details.py).
  for (const { i, ...values } of delta.core || []) Object.assign(map.roads[i], values);
  for (const key of ['roads', 'parks', 'trees', 'buildings', 'parking', 'water', 'signals', 'starts', 'parts', 'pads', 'exits', 'walls']) {
    if (delta[key]) map[key] = (map[key] || []).concat(delta[key]);
  }
  if (map.uses && delta.uses) map.uses = map.uses.concat(delta.uses); // (a phone's map has none)
  map.ends = map.ends.filter(({ p }) => !delta.joins.some(([x, z]) => p[0] === x && p[1] === z));
  const near = select?.(map);
  if (near) {
    delta.roads = delta.roads.filter(r => r.p.some(near));
    for (const key of ['plots', 'infill', 'edgeLots', 'shopfronts', 'vergeBeds']) {
      if (delta[key]) delta[key] = delta[key].filter(near);
    }
    map.exits = map.exits?.filter(e => near(e.p));
    map.walls = map.walls?.filter(w => w.p.some(near));
  }
  stores?.clear(delta, near);
  widenLots(map, delta, real.concat(stores?.boxes || []));
  for (const { row, wings, front, h, t } of delta.homes || []) {
    const [x, z, w, d] = metres(row), r = Math.hypot(w, d) * 0.5;
    if (near && !near([x, z]) || places?.occupies(x, z, r) || onBlock(x, z, r) || insidePark(x, z)) continue;
    map.buildings.push({ p: ringOf(row, wings), h, t, metroPlot: row, home: { row, wings, front } });
  }
  for (const [x4, z4, w4, angle] of delta.gardens || []) {
    const row = [x4, z4, w4, 3, angle], [x, z, w] = metres(row);
    if (near && !near([x, z]) || places?.occupies(x, z, w / 2) || onBlock(x, z, w / 2) || insidePark(x, z)) continue;
    map.buildings.push({ p: ringOf(row, []), h: 1.1, t: GARDEN, metroPlot: row, home: { row, wings: [] } });
  }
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
  function addPlot(plot, edgeLot) {
    const [x, z, w, d] = plot, r = Math.hypot(w, d) * .5;
    if (onBlock(x,z,r) || places?.occupies(x,z,r) || places?.inSightline(x,z) || insidePark(x,z)) return;
    const b = block(plot, delta.types);
    b.infill = true;
    if (edgeLot) b.edgeLot = true;
    if (b.t === 'university') b.m = 'limestone';
    if (b.t === 'retail') b.m = 'brick';
    map.buildings.push(b);
  }
  for (const lot of delta.infill || []) addPlot(lot, false);
  for (const lot of delta.edgeLots || []) addPlot(lot, true);
  map.buildings.push(...delta.works || []);   // the airport's and the ballpark district's (tools/atlanta-metro/works.py)
  paveShops(map, delta.shopfronts || []);
  stores?.lay(map);
  if (!near || near([11391, -2622])) parkTrees(map);
  plantStreets(map, delta);
  if (places) {
    const { ledges, beds } = parkRoad(delta.roads, places);
    places.ledges = ledges;
    // Authored beds reuse the existing shrub models and distance fades.
    for (const bed of beds) map.trees.push(bed);
  }
  if (near) map.buildings = map.buildings.filter(b => b.p.some(near));
  const sites=prepareArchitecture(map);
  if(places)places.paved=pathMask(sites);
  plantGardens(map,sites);
  if (near) map.trees = map.trees.filter(near);
  return map;
}

export async function metroWorld(game) {
  const compact = game.S.atl.compact;
  // (let go of once the map has them: the closures below live as long as the game, and the lists are 20 MB)
  const recovery = game.S.atl.regional ? (await import('./recovery.js')).recoveryDrive(game) : null;
  const id = game.params.get('start') || game.params.get('metro');
  let [delta, sites, homes] = await Promise.all([
    recovery ? nearMetro(ATL + 'map/metro/', { at: roads => startOf(roads, { resume: recovery.resume, id, spawn: START[id] || START.downtown }),
      // (the area shrinks where the roads are dense; without the downtown map's it is never too small)
      fit: (at, { roads }) => recovery.fit(at, b => roads.reduce((n, r) => n + r.p.some(p => p[0] > b.minX && p[0] < b.maxX && p[1] > b.minZ && p[1] < b.maxZ), 0)) }) :
      Promise.all(['metro', 'lots'].map(name => fetchCityData(`${ATL}map/${name}.json.gz`))).then(([metro, lots]) => joinLots(metro, lots)),
    fetchCityData(ATL + 'map/sites.json'),
    game.desk ? fetchCityData(ATL + 'map/homes.json.gz') : null,
  ]);
  const stores = roadsideStores(sites.sites, game.desk);
  const places = wayfinding(delta, game.desk);
  let shops;
  // Parking meters stand on the downtown map's streets, wherever those lead: a side street in the suburbs has none.
  const metered = new Set();
  game.metro = { recovery, travelControls, residenceFinishes, compactPlots };
  const home = out => residence(out, !game.desk);
  const campus = out => college(out, !game.desk);
  return look => {
    const details = look.plugins?.find(p => p.name === 'streetDetails');
    if (details) details.districtFronts = (models, ctx) => {
      districtFronts(models, ctx);
      shops.build(models, ctx, details.lights);
      stores.lights(ctx, details.lights);
    };
    const oldStyle = look.buildings.style;
    const spawn = { ...look.spawn };
    function chooseSpawn(map) {
      if (import.meta.env?.DEV && game.drives?.spawn) { spawn.at = { ...game.drives.spawn }; return; }
      const start = findPlace(map.starts, id) || findPlace(delta.entries || [], id);
      if (start) spawn.at = { x: start.p[0], z: start.p[1], heading: start.h, name: start.name };
      else if (id === 'northeast') spawn.at = { ...START.northeast };
    }
    return {
      ...look, spawn,
      extendMap(map) {
        for (const r of map.roads) if (r.n) metered.add(r.n);
        addCorridors(map, delta, places, combined => {
          chooseSpawn(combined);
          const near = recovery?.configure(combined, spawn.at);
          const fronts = delta.shopfronts || [];
          shops = commercialFronts(near ? fronts.filter(near) : fronts);
          places.shopApron = (x, z, r) => shops.covers(x, z, r) || stores.paves(x, z, r);
          return near;
        }, stores, homes);
        delta = sites = homes = null;
      },
      plugins: [...(look.plugins || []), places, stores, meadow(game.desk, places)],
      props: { ...look.props,
        streets: { ...look.props?.streets,
          startClearance: 12,
          ...(compact && { utilityPoles: () => false }),
          parkingMeters: name => metered.has(name) && !/^(North Gate Road|Robert E Lee Boulevard|Dowman Drive|Eagle Row|Fishburne Drive|North Decatur Road|Oxford Road|Oakdale Road|Fairview Road|Clifton Road|Emory Drive|Lullwater Road)/.test(name) },
        reserve: (x, z, r) => look.props?.reserve?.(x, z, r) ||
          places.occupies(x, z, r) || places.inSightline(x, z) || onBlock(x, z, r) || shops.covers(x, z, r) || stores.covers(x, z, r) },
      // With a fixed grid over the expanded map a detail cell could be two
      // kilometres across. A driver at its edge lost even the nearest porches.
      buildings: { ...look.buildings, tileSize: game.desk ? 520 : 400,
        cellSize: game.desk ? 260 : 200, style: { ...oldStyle,
        fineDist: game.desk ? 140 : 0, // the small parts of the houses: posts, rails, rafters, flowers
        modelFor: b => b.atl ? (b.atl.campus ? campus : home) : b.store ? stores.shell : oldStyle.modelFor?.(b),
        storeDressing: (x, z, l) => !onBlock(x, z) && !shops.covers(x, z) &&
          (!oldStyle.storeDressing || oldStyle.storeDressing(x, z, l)) } },
      // Keep ground queries unpacked around the resident districts. More
      // distant pages stay lossless and reopen on their first access.
      // Keep a whole road tile within the streamer's upload budget on the Connector.
      chunk: game.desk ? look.chunk : { ...look.chunk, structures: 128, structureRest: 512 },
      // the buildings' boxes come with their tiles: the car is never past them, and the whole metro's are 40 MB
      streaming: { ...look.streaming, streamColliders: true, rasterRadius: game.desk ? 1100 : 820, roadTile: 1024, roadCell: 256,
        ...(compact && { roadRadius: 820, roadKeep: 160, roadTile: 512, walkCell: 160, walkRadius: 380,
          maxReach: 360, heightReach: 1.2, detailKeep: 70, detailMargin: 85, keep: 140 }),
        shellCell: 40, far: { cell: 900, trim: !game.desk } },
      vegetation: { ...look.vegetation, impostorCell: 1400, smallAtlas: compact, max: 500000, thinTo: game.desk ? 320000 : 200000, keep: (x, z) =>
        (!look.vegetation.keep || look.vegetation.keep(x, z)) && !places.occupies(x, z, 2) &&
          !places.inSightline(x, z) && !onBlock(x, z, 0.5, true) && !shops.covers(x, z, 1) && !stores.clears(x, z) },
      // Only close roads on the new outline. The downtown map's old northern
      // barriers would snap to the through lanes of I-85 and truncate traffic.
      edges: { thin: true, backdrop: !compact },
      ...(compact && {
        ...(recovery && { verge: false, roads: { ...look.roads, relief: false } }),
        roadside: { ...look.roadside, maxSignSize: 4096 },
        ground: { ...look.ground, vergeCell: 8, ...(recovery && { litter: false }) },
      }),
    };
  };
}
