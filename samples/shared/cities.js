// The cities the landing page (samples/index.html) offers: the one place a city is listed for the picker.
//   id    the page folder (samples/<id>/) and the picture's name (samples/public/cities/<id>.jpg)
//   name  the card's title;  line  one line about the drive
//   mb    the first-play download in MB, desktop tier, written by `node tools/city-cards.mjs` (do not type it);
//         null: the city has no page yet, its card says "Coming soon" and is not a link
// A new city: add a line here, run the command, and the card, its picture and its size appear.
export const CITIES = [
  { id: 'atlanta-drive', name: 'Atlanta', line: 'Golden hour on a freeway with merging ramps.', mb: null },
  { id: 'nyc-night', name: 'New York', line: 'Manhattan after dark: avenues, lit signs and street lamps.', mb: 22.4 },
  { id: 'miami-drive', name: 'Miami', line: 'Palms and a pink sky along the Miami waterfront.', mb: 22.9 },
  { id: 'chicago-drive', name: 'Chicago', line: 'A clear cold day by the river, under the elevated trains.', mb: null },
];
