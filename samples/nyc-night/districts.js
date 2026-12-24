// New York's districts: their names on the HUD, and what makes their buildings differ. The map holds real footprints and
// heights but, for most buildings, neither a wall nor a colour, so the engine draws a style by chance: here the chance is
// the district's. Brownstone and brick row houses line the side streets of the Villages, Chelsea, the Upper Sides and
// Brooklyn; SoHo and Tribeca are cast iron and pale stone lofts; the Lower East Side and Chinatown brick tenements; the
// Financial District stone towers among glass. The Midtown square the game began with keeps its own chances.
import { geo } from './geo.js';

// [name, latitude, longitude, share of pre-war walls, row-house share of its low buildings, row-house walls]
const BROWN = ['#6f4a3a', '#7a5343', '#5f4236', '#8a5b45'], BRICK = ['#8f4a36', '#9c5a44', '#7d4433', '#a8715a'], IRON = ['#d9d2c0', '#c9c4b6', '#e2dccb', '#b9b2a3', '#d3bfa1'];
const D = [
  ['Financial District', 40.7075, -74.0113, 0.5, 0, BRICK], ['Battery Park City', 40.7115, -74.0165, 0.1, 0, BRICK], ['Tribeca', 40.7185, -74.0085, 0.85, 0.7, IRON],
  ['Civic Center', 40.7132, -74.0030, 0.6, 0, BRICK], ['Two Bridges', 40.7110, -73.9930, 0.4, 0.4, BRICK], ['Chinatown', 40.7155, -73.9970, 0.88, 0.7, BRICK],
  ['Lower East Side', 40.7170, -73.9860, 0.8, 0.7, BRICK], ['SoHo', 40.7235, -74.0010, 0.92, 0.75, IRON], ['Nolita', 40.7215, -73.9955, 0.9, 0.7, BRICK],
  ['Hudson Square', 40.7265, -74.0080, 0.7, 0.3, BRICK], ['Greenwich Village', 40.7325, -73.9985, 0.85, 0.7, BRICK], ['West Village', 40.7345, -74.0060, 0.9, 0.8, BRICK],
  ['NoHo', 40.7280, -73.9930, 0.85, 0.5, IRON], ['East Village', 40.7275, -73.9850, 0.88, 0.75, BRICK], ['Alphabet City', 40.7250, -73.9785, 0.7, 0.6, BRICK],
  ['Meatpacking District', 40.7405, -74.0075, 0.75, 0.5, BRICK], ['Chelsea', 40.7455, -74.0010, 0.65, 0.6, BROWN], ['Flatiron District', 40.7410, -73.9900, 0.8, 0.2, IRON],
  ['Gramercy Park', 40.7370, -73.9845, 0.75, 0.6, BROWN], ['Stuyvesant Town', 40.7318, -73.9775, 0.4, 0, BRICK], ['Kips Bay', 40.7420, -73.9785, 0.45, 0.4, BRICK],
  ['Murray Hill', 40.7480, -73.9780, 0.6, 0.5, BROWN], ['Hudson Yards', 40.7540, -74.0020, 0.3, 0, BRICK], ['Garment District', 40.7535, -73.9905, 0.42, 0, BRICK],
  ['Midtown', 40.7560, -73.9800, 0.42, 0, BRICK], ['Times Square', 40.7580, -73.9857, 0.42, 0, BRICK], ['Midtown', 40.7620, -73.9760, 0.42, 0, BRICK],
  ['Hell\'s Kitchen', 40.7635, -73.9930, 0.65, 0.5, BRICK], ['Midtown East', 40.7560, -73.9710, 0.42, 0.2, BROWN], ['Turtle Bay', 40.7525, -73.9675, 0.5, 0.5, BROWN],
  ['Sutton Place', 40.7585, -73.9610, 0.6, 0.5, BROWN], ['Lincoln Square', 40.7735, -73.9845, 0.5, 0.4, BROWN], ['Upper West Side', 40.7800, -73.9790, 0.82, 0.85, BROWN],
  ['Upper West Side', 40.7880, -73.9735, 0.82, 0.85, BROWN], ['Manhattan Valley', 40.7980, -73.9665, 0.8, 0.8, BROWN], ['Central Park', 40.7705, -73.9740, 0.8, 0, BROWN],
  ['Central Park', 40.7815, -73.9660, 0.8, 0, BROWN], ['Central Park', 40.7930, -73.9575, 0.8, 0, BROWN], ['Lenox Hill', 40.7660, -73.9620, 0.65, 0.7, BROWN],
  ['Upper East Side', 40.7735, -73.9620, 0.8, 0.85, BROWN], ['Yorkville', 40.7760, -73.9500, 0.65, 0.65, BRICK], ['Carnegie Hill', 40.7840, -73.9560, 0.82, 0.85, BROWN],
  ['East Harlem', 40.7925, -73.9450, 0.7, 0.6, BRICK], ['Roosevelt Island', 40.7610, -73.9510, 0.1, 0, BRICK], ['Dumbo', 40.7030, -73.9885, 0.85, 0.4, BRICK],
  ['Brooklyn Heights', 40.6975, -73.9930, 0.85, 0.85, BROWN], ['Downtown Brooklyn', 40.6945, -73.9860, 0.4, 0.2, BRICK], ['Williamsburg', 40.7140, -73.9600, 0.75, 0.6, BRICK],
  ['Long Island City', 40.7490, -73.9410, 0.5, 0.3, BRICK],
].map(([name, lat, lon, old, row, walls]) => ({ name, ...geo(null, lat, lon), old, row, walls }));

/** The district at (x, z) in the bake frame: the one whose middle is nearest. */
export function districtAt(x, z) {
  let best = D[0], bd = Infinity;
  for (const d of D) { const e = (d.x - x) ** 2 + (d.z - z) ** 2; if (e < bd) { bd = e; best = d; } }
  return best;
}

/** The square the game began with (its buildings keep the look they were given). */
const MIDTOWN = 750;
export const inMidtown = (x, z) => Math.abs(x) <= MIDTOWN && Math.abs(z) <= MIDTOWN;
/** Buildings.js style.oldProb: the share of pre-war walls at (x, z), bake frame. */
export const oldShare = (x, z) => (inMidtown(x, z) ? 0.42 : districtAt(x, z).old);

const HOMES = /^(yes|apartments|residential|house|detached|terrace|semidetached_house)$/;
/**
 * city.json before MapWorld: the row houses and lofts outside Midtown that the map gives no wall or colour get their
 * district's (a masonry wall in one of its colours), drawn from each building's own place, so the same on every load.
 */
export function prepareNyc(map) {
  for (const b of map.buildings) {
    const p = b && b.p;
    if (!p || b.m || b.c || b.part || b.h > 24 || b.h < 7 || !HOMES.test(b.t || 'yes')) continue;
    const [x, z] = p[0];
    if (inMidtown(x, z)) continue;
    const d = districtAt(x, z), k = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
    if (k >= d.row) continue;
    b.m = d.walls === IRON ? 'stone' : 'brick'; b.c = d.walls[Math.floor((k / d.row) * d.walls.length)];
  }
  return map;
}
