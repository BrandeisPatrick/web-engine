// Share plan selection with the game, the streamed tiles and the asset inspector.
export const clamp = (n, a, b) => Math.max(a, Math.min(n, b));
export function hash(a, b) {
  let n = Math.imul(a, 0x9e3779b1) ^ Math.imul(b, 0x85ebca77);
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return (n ^ (n >>> 16)) >>> 0;
}

// Ids in the order of plans.json. A lot stores the index. The street elevation
// needs a front between two widths, and a least depth, to look like its type.
export const FORMS = {
  'brick-bungalow': [8, 17, 7],
  craftsman: [8, 16, 7],
  'english-cottage': [7.6, 14, 7],
  colonial: [10.2, 22, 7],
  georgian: [11.4, 24, 8],
  foursquare: [8, 13.2, 8],
  tudor: [9.8, 22, 8],
  ranch: [12, 31, 7],
  cape: [9.6, 18, 7],
  'front-gable': [5, 11, 7],
  shotgun: [5, 12.6, 8.6],
  'queen-anne': [9.6, 17, 9],
  'folk-cottage': [7.6, 14.5, 7.6],
  'split-level': [11.4, 24, 7.4],
  'suburban-traditional': [10.8, 22, 8.6],
  estate: [14.4, 31, 9],
  'modern-infill': [6.2, 16, 7.6],
  'row-houses': [9.4, 26, 7.6],
  fourplex: [10.6, 22, 8.4],
};
export const formIndex = Object.fromEntries(Object.keys(FORMS).map((id, i) => [id, i]));
export const REGIONAL = formIndex.shotgun; // the forms from here on are in regional.js

export function floors(m) {
  if (m.form === formIndex['row-houses']) return m.d >= 9 && m.seed & 0x60000 ? 3 : 2;
  if (m.form === formIndex['modern-infill']) return m.w < 8.6 && m.seed & 0x20000 ? 3 : 2;
  if (m.form >= REGIONAL) return m.form === REGIONAL || m.form === formIndex['folk-cottage'] || m.form === formIndex['split-level'] ? 1 : 2;
  return [3, 4, 5].includes(m.form) || (m.form === 6 && m.w >= 11) ? 2 : 1;
}
