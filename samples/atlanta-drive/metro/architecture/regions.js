// What stands on a lot depends on the side of town. Each region is a circle in
// the bake frame (x east, z south, metres) with a soft edge, a weighted mix of
// house forms and the paint charts they draw from. Where two overlap a lot
// belongs to one of them by chance, in proportion to how deep it lies in each,
// so the mix changes over a few streets and never along a line.
// modern: half of the row houses there are new ones. wide: [share, least width, most width, depth] of the lots that lots.js
// enlarges, since the baked infill has town-sized houses everywhere.
import { FORMS, floors, hash } from '../../../shared/architecture/layout.js';
import { toneIndex } from '../../../shared/architecture/palettes.js';

const ids = Object.keys(FORMS),
  limits = Object.values(FORMS);

export const REGIONS = [
  { id: 'inman-park', at: [3080, 330], r: 430, edge: 260, tones: { painted: 1 },
    mix: { 'queen-anne': 8, 'folk-cottage': 5, craftsman: 2, foursquare: 2, shotgun: 1, 'modern-infill': 0.6, 'row-houses': 0.6 } },
  { id: 'grant-park', at: [1559, 2780], r: 760, edge: 320, tones: { painted: 4, cottage: 1 },
    mix: { 'folk-cottage': 6, 'queen-anne': 5, craftsman: 3, shotgun: 2, foursquare: 1, 'modern-infill': 0.6 } },
  { id: 'little-five', at: [3753, -468], r: 420, edge: 260, tones: { painted: 1, bungalow: 2 },
    mix: { craftsman: 5, foursquare: 2, 'folk-cottage': 2, 'front-gable': 2, 'brick-bungalow': 2, 'queen-anne': 1, fourplex: 1 } },
  { id: 'virginia-highland', at: [3302, -2660], r: 720, edge: 420, tones: { bungalow: 1 },
    mix: { craftsman: 9, 'brick-bungalow': 7, 'front-gable': 2, foursquare: 2, 'english-cottage': 2, tudor: 1, fourplex: 1.4 } },
  { id: 'ansley-park', at: [1450, -2357], r: 620, edge: 380, wide: [0.3, 14, 18, 12], tones: { garden: 1 },
    mix: { georgian: 4, colonial: 4, tudor: 3, foursquare: 3, 'english-cottage': 2, craftsman: 2, fourplex: 2, 'row-houses': 2, estate: 1 } },
  { id: 'druid-hills', at: [4490, -1650], r: 1020, edge: 420, wide: [0.3, 14, 18, 12], tones: { garden: 5, estate: 1 },
    mix: { tudor: 6, georgian: 5, colonial: 4, 'english-cottage': 3, foursquare: 2, estate: 1.6, 'brick-bungalow': 1, cape: 1 } },
  { id: 'decatur', at: [6044, -1208], r: 860, edge: 520, tones: { bungalow: 2, garden: 2, painted: 1 },
    mix: { craftsman: 5, foursquare: 3, 'brick-bungalow': 3, 'english-cottage': 2, 'folk-cottage': 2, tudor: 1, cape: 1, 'row-houses': 1 } },
  { id: 'east-atlanta', at: [4337, 2151], r: 950, edge: 520, tones: { bungalow: 4, postwar: 1 },
    mix: { craftsman: 7, 'brick-bungalow': 5, 'front-gable': 3, 'folk-cottage': 2, 'modern-infill': 1.5, cape: 1 } },
  { id: 'old-fourth-ward', at: [2200, 704], r: 560, edge: 280, tones: { cottage: 3, painted: 1 }, modern: true,
    mix: { shotgun: 9, 'folk-cottage': 3, 'modern-infill': 3, 'row-houses': 2.4, fourplex: 1.2, 'queen-anne': 0.8, 'front-gable': 1 } },
  { id: 'summerhill', at: [243, 2822], r: 700, edge: 420, tones: { cottage: 1 }, modern: true,
    mix: { shotgun: 6, 'folk-cottage': 5, 'front-gable': 2, craftsman: 2, 'modern-infill': 2, 'queen-anne': 0.6 } },
  { id: 'west-end', at: [-1888, 2084], r: 620, edge: 380, tones: { cottage: 2, painted: 2 },
    mix: { 'folk-cottage': 6, craftsman: 4, 'queen-anne': 2.4, shotgun: 2, 'brick-bungalow': 2, foursquare: 1 } },
  { id: 'atlanta-university', at: [-2360, 1268], r: 620, edge: 380, tones: { cottage: 3, postwar: 1 },
    mix: { shotgun: 7, 'folk-cottage': 3, 'front-gable': 3, 'brick-bungalow': 2, fourplex: 1, ranch: 1 } },
  { id: 'home-park', at: [-860, -2700], r: 820, edge: 420, tones: { bungalow: 2, postwar: 1 }, modern: true,
    mix: { 'brick-bungalow': 5, craftsman: 4, 'front-gable': 3, 'english-cottage': 1, 'row-houses': 2, 'modern-infill': 1.6, fourplex: 1 } },
  { id: 'west-midtown', at: [-2572, -2596], r: 900, edge: 460, wide: [0.35, 15, 24, 11], tones: { modern: 1 },
    mix: { 'modern-infill': 8, 'row-houses': 6, 'front-gable': 1, shotgun: 1, craftsman: 0.6 } },
  { id: 'buckhead', at: [1574, -6590], r: 1500, edge: 900, wide: [0.85, 16, 25, 14], tones: { estate: 1 },
    mix: { estate: 12, georgian: 4, colonial: 4, tudor: 2, 'english-cottage': 2, 'row-houses': 1, cape: 0.6 } },
  { id: 'sandy-springs', at: [571, -9765], r: 1500, edge: 900, wide: [0.85, 14, 20, 13], tones: { suburb: 1 },
    mix: { 'suburban-traditional': 9, 'split-level': 4, ranch: 4, colonial: 2, georgian: 1, cape: 1.4, estate: 0.8, 'row-houses': 0.8 } },
  { id: 'dunwoody', at: [2500, -9600], r: 1200, edge: 800, wide: [0.85, 14, 20, 13], tones: { suburb: 1 },
    mix: { 'suburban-traditional': 9, colonial: 4, 'split-level': 3, ranch: 2, georgian: 1, cape: 1.4, 'row-houses': 1.4 } },
  { id: 'doraville', at: [5577, -8306], r: 1400, edge: 800, wide: [0.75, 13, 19, 10], tones: { postwar: 1 },
    mix: { ranch: 8, 'split-level': 6, cape: 2, 'front-gable': 1.4, 'brick-bungalow': 1.4, 'suburban-traditional': 1 } },
  { id: 'chamblee', at: [4660, -6795], r: 1100, edge: 700, wide: [0.6, 13, 18, 10], tones: { postwar: 4, suburb: 1 },
    mix: { ranch: 6, cape: 3, 'split-level': 3, 'brick-bungalow': 3, 'front-gable': 1.4, 'english-cottage': 1 } },
  { id: 'stone-mountain', at: [10650, -2990], r: 900, edge: 600, tones: { cottage: 3, painted: 1 },
    mix: { 'folk-cottage': 7, 'front-gable': 3, craftsman: 2, 'queen-anne': 1, cape: 1.6, shotgun: 1 } },
];

// Everywhere else: older mixes near the centre, later ones further out.
const DOWNTOWN = [1156, 650];
export const FALLBACK = [
  { id: 'intown', from: 0, to: 4600, tones: { bungalow: 2, city: 2, cottage: 1 },
    mix: { craftsman: 5, 'brick-bungalow': 5, 'front-gable': 3, 'english-cottage': 2, foursquare: 2, 'folk-cottage': 2, cape: 1, ranch: 1 } },
  { id: 'postwar-ring', from: 4600, to: 9200, wide: [0.6, 13, 19, 10], tones: { postwar: 2, city: 1, suburb: 1 },
    mix: { ranch: 6, 'brick-bungalow': 3, cape: 3, 'split-level': 4, 'front-gable': 2, 'english-cottage': 1, colonial: 1 } },
  { id: 'outer-suburbs', from: 9200, to: Infinity, wide: [0.8, 14, 20, 13], tones: { suburb: 1 },
    mix: { 'suburban-traditional': 8, ranch: 4, 'split-level': 4, colonial: 2, cape: 1.4, 'row-houses': 0.8 } },
];

const ease = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

// How strongly each region claims a point. A small one wins over a large one around it.
export function claims(x, z) {
  const out = [];
  let covered = 0;
  for (const region of REGIONS) {
    const { at, r, edge } = region,
      dx = x - at[0],
      dz = z - at[1],
      far = r + edge;
    if (dx * dx + dz * dz >= far * far) continue;
    const k = ease((far - Math.hypot(dx, dz)) / edge);
    covered = Math.max(covered, k);
    out.push([region, (k * 1000) / far]);
  }
  if (covered < 1) {
    const d = Math.hypot(x - DOWNTOWN[0], z - DOWNTOWN[1]);
    for (const region of FALLBACK) {
      const inner = region.from ? ease((d - region.from + 700) / 1400) : 1,
        k = inner * ease((region.to - d + 700) / 1400);
      if (k) out.push([region, (1 - covered) * k]);
    }
  }
  return out;
}

export function draw(list, seed) {
  let sum = 0;
  for (const row of list) sum += row[1];
  let at = (seed / 0x100000000) * sum;
  for (const row of list) if ((at -= row[1]) < 0) return row[0];
  return list[list.length - 1][0];
}

export function fits(form, w, d) {
  const [least, most, deep] = limits[form];
  return w >= least && w <= most && d >= deep;
}

// Only forms that suit the front are in the draw. Lots with a low envelope lean
// towards one storey, tall ones towards two. A narrow lot in a district of wide
// houses gets the nearest thing that belongs there.
// Tables with the form ids and the tones resolved once.
for (const region of [...REGIONS, ...FALLBACK]) {
  region.forms = Object.entries(region.mix).map(([id, weight]) => [ids.indexOf(id), weight]);
  region.charts = Object.entries(region.tones).map(([id, weight]) => [toneIndex[id], weight]);
}
const RANCH = ids.indexOf('ranch'),
  COLONIAL = ids.indexOf('colonial'),
  GABLE = ids.indexOf('front-gable'),
  BUNGALOW = ids.indexOf('brick-bungalow'),
  MODERN = ids.indexOf('modern-infill'),
  ROW = ids.indexOf('row-houses'),
  FOUR = ids.indexOf('fourplex');

/** @param own a mapped house of its own: not a row, unless it is as long as one, and seldom four flats */
export function regionalHome(m, h, own = false) {
  const region = draw(claims(m.x, m.z), hash(m.seed, 71));
  const list = [],
    lot = { ...m };
  for (const [form, weight] of region.forms) {
    if (!fits(form, m.w, m.d) || (own && form === ROW && m.w < 20)) continue;
    lot.form = form;
    const tall = floors(lot) > 1;
    list.push([form, (own && form === FOUR ? 0.3 : 1) * weight * (h <= 5.5 ? (tall ? 0.4 : 1) : h >= 8.5 ? (tall ? 1 : 0.55) : 1)]);
  }
  const form = list.length ? draw(list, hash(m.seed, 113)) : own && h > 7 && fits(COLONIAL, m.w, m.d) ? COLONIAL : m.w > 12 ? RANCH : m.w < 11 ? GABLE : BUNGALOW;
  const modern = form === MODERN || (form === ROW && region.modern && m.seed & 0x200);
  return { form, tone: modern ? toneIndex.modern : draw(region.charts, hash(m.seed, 157)), region: region.id };
}
