// The cities the landing page (samples/index.html) offers: the one place a city is listed for the picker.
//   id    the page folder (samples/<id>/) and the picture's name (samples/public/cities/<id>.jpg)
//   name  the card's title;  line  one line about the drive
//   mb    the first-play download in MB, desktop tier, written by `node tools/city-cards.mjs` (do not type it);
//         null: the city has no page yet, its card says "Coming soon" and is not a link
// A new city: add a line here, run the command, and the card, its picture and its size appear.
// FOCUS: while one city is the focus (the owner, 2026-12-08: "pause all other maps", "hide the map selection screen"),
// the landing page opens it directly and its pause card has no "Change city". The other cities' pages still build and
// run at their own URLs. null brings the picker back.
export const FOCUS = 'atlanta-drive';
export const CITIES = [
  { id: 'atlanta-drive', name: 'Atlanta', line: 'Explore Atlanta from Peachtree Street to Stone Mountain.', mb: 15.9 },
  { id: 'nyc-night', name: 'New York', line: 'Manhattan after dark: avenues, lit signs and street lamps.', mb: 22.6 },
  { id: 'miami-drive', name: 'Miami', line: 'Palms and a pink sky along the Miami waterfront.', mb: 22.6 },
  { id: 'chicago-drive', name: 'Chicago', line: 'A clear cold day by the river, under the elevated trains.', mb: 3.5 },
];
