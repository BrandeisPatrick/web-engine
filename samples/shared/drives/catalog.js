// Shared by the gallery, the in-game map and the intercity road. Distances
// between cities are deliberately compressed. No arbitrary paths from URLs.
import network from './network.json' with { type: 'json' };
import { road } from './road.js';

export const cities = network.cities.map(c => ({ ...c, code: c.id.slice(0, 3).toUpperCase() }));
export const drives = [
  ['atl-lightshow', 'Stone Mountain Light Show', 'Night', 'Stone Mountain Park Loop', 'Drive through 27 glowing arches.', 1.65],
  ['atl-skyline', 'Skyline Run', 'Sunset', 'Downtown Connector', 'Watch the office towers light up.', 0],
  ['atl-mountain', 'Balloon Morning', 'Sunrise', 'Stone Mountain Park Loop', 'Follow the balloons over the pines.', 1.65],
  ['atl-peachtree', 'Peachtree After Dark', 'Dusk', 'Peachtree Street', 'Pass under trees wrapped in gold.', 1.65],
  ['nyc-broadway', 'Broadway Lights', 'Night', '7th Avenue', 'Follow the chase of lights through Times Square.', 0],
  ['nyc-bridges', 'Two Bridges', 'Dusk', 'Brooklyn & Manhattan Bridges', 'Cross the East River under rippling cable lights.', 0],
  ['nyc-hudson', 'Down the Hudson', 'Sunset', '12th Avenue & West Street', 'Keep pace with the river boats.', 0],
  ['mia-ocean', 'Ocean Drive Neon', 'Dusk', 'Ocean Drive', 'Cruise the neon hotel fronts of South Beach.', 1.55],
  ['mia-causeway', 'Causeway Sunset', 'Late sun', 'MacArthur Causeway', 'Watch a cruise liner leave port.', 0],
  ['mia-islands', 'Island Hop', 'Morning', 'Venetian Way', 'Follow a regatta through Biscayne Bay.', 1.6],
  ['chi-lake', 'Sunrise on the Lake', 'Sunrise', 'DuSable Lake Shore Drive', 'Chase kites and sails along Lake Michigan.', 1.65],
  ['chi-el', 'Under the L', 'Dusk', 'Lake · Wabash · Van Buren', 'Race the trains around the Loop.', 1.5],
  ['chi-lantern', 'Lantern Street', 'Evening', 'Wentworth Avenue', 'Drive below the lanterns of Chinatown.', 1.65],
].map(([id, name, hour, street, story, lane]) => {
  const city = cities.find(c => c.code.toLowerCase() === id.slice(0, 3));
  const points = network.lines[id], line = road(points);
  const laneAt = s => {
    let side = lane;
    for (const [a, b, count, deck] of network.lanes[id] || []) {
      if (count === 1 && lane) side = Math.min(side, lane * Math.max(a - s, s - b, 0) / 20);
      // Street approaches fan out early. Stay centred on narrow
      // bridge ramps until the guardrails open onto the wider deck.
      if (count === 2 && !lane) {
        const start = a + (deck ? 8 : -34);
        const weight = Math.max(0, Math.min(1, (s - start) / 21, b >= line.length - 1 ? 1 : (b + 12 - s) / 24));
        side = Math.max(side, 1.65 * weight);
      }
    }
    return side;
  };
  return { id, city, name, hour, street, story, lane, laneAt, points, length: line.length, start: line.at(0, laneAt(0)) };
});

// Each road has two directions. The exit is on a real road inside the
// departing city. The scenery between the two city maps is fictional.
export const highways = [
  ['atlanta', 'miami', '75', 3700], ['atlanta', 'nyc', '85', 5100],
  ['atlanta', 'chicago', '75', 4350], ['miami', 'nyc', '95', 6300],
  ['miami', 'chicago', '75', 6700], ['chicago', 'nyc', '80', 4100],
];
export function highway(from, to) {
  const row = highways.find(([a, b]) => (a === from && b === to) || (b === from && a === to));
  if (!row) return null;
  return { from: cities.find(c => c.id === from), to: cities.find(c => c.id === to), number: row[2], length: row[3] };
}

export function link(page, options = {}, params = new URLSearchParams(location.search)) {
  const query = new URLSearchParams();
  for (const key of ['quality', 'phone', 'car', 'fps', 'profile']) if (params.has(key)) query.set(key, params.get(key));
  for (const [k, v] of Object.entries(options)) if (v != null) query.set(k, v);
  return '/' + page + '/' + (query.size ? '?' + query : '');
}
export const driveLink = (drive, car) => link(drive.city.page, { drive: drive.id, autostart: 1, ...(car && { car }) });
// Keep a shared car across maps. The local grand tourer travels as the
// V8, and the city-only cabs and service vehicles use the road saloon.
export function roadCar(id) {
  if (id === 'coupe') return 'v8-coupe';
  return ['v8-coupe', 'pickup-crew', 'crossover', 'saloon'].includes(id) ? id : 'saloon';
}
export function highwayCarNote(id) {
  const shared = roadCar(id);
  if (!id || id === shared) return '';
  return shared === 'v8-coupe' ? 'Switches to V8 coupe' : 'Switches to saloon';
}
export function onward(trip, id) {
  return drives.find(d => d.id === id && d.city === trip.to);
}
export const highwayLink = (trip, car, drive, leaving) => link('dev/highway', {
  from: trip.from.id, to: trip.to.id, car: roadCar(car), drive: onward(trip, drive?.id)?.id,
  leaving: leaving?.city === trip.from ? leaving.id : undefined,
});

// Departure and arrival points on existing city roads.
// Stations are measured along the local drives, in the original map frame.
const exits = [
  ['atlanta', 'miami', 'atl-peachtree', 3120], ['atlanta', 'nyc', 'atl-skyline', 3380],
  ['atlanta', 'chicago', 'atl-skyline', 4790], ['nyc', 'atlanta', 'nyc-hudson', 1780],
  ['nyc', 'miami', 'nyc-bridges', 1790], ['nyc', 'chicago', 'nyc-hudson', 70],
  ['miami', 'atlanta', 'mia-causeway', 3750], ['miami', 'nyc', 'mia-islands', 3810],
  ['miami', 'chicago', 'mia-causeway', 4560], ['chicago', 'atlanta', 'chi-lantern', 770],
  ['chicago', 'miami', 'chi-lake', 120], ['chicago', 'nyc', 'chi-el', 1370],
];
export function exit(from, to) {
  const [, , id, s] = exits.find(([a, b]) => a === from && b === to);
  const d = drives.find(d => d.id === id);
  return road(d.points).at(s, d.laneAt(s));
}

// On a divided approach at the edge of the city, use the inbound pin in
// the road-trip menu. Preserve the public game's original starts.
export function inbound(city, place, offset = { x: 0, z: 0 }) {
  const pin = network.approaches.find(p => p.city === city.id && p.name === place.name);
  return pin ? { ...place, p: [pin.p[0] - offset.x, pin.p[1] - offset.z], h: pin.h } : place;
}
