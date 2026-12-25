// The cities the landing page (samples/index.html) offers: the one place a city is listed for the picker.
//   id    the page folder (samples/<id>/) and the picture's name (samples/public/cities/<id>.jpg)
//   name  the card's title;  line  one line about the drive
//   mb    the first-play download in MB, desktop tier, written by `node tools/city-cards.mjs` (do not type it);
//         null: the city has no page yet, its card says "Coming soon" and is not a link
// A new city: add a line here, run the command, and the card, its picture and its size appear.
// FOCUS: null shows the picker. A city's id here makes it the one city in focus: the landing page opens it directly and
// its pause card has no "Change city"; the other cities' pages still build and run at their own URLs.
export const FOCUS = null;
export const CITIES = [
  { id: 'atlanta-drive', name: 'Atlanta', line: 'Explore Atlanta from Peachtree Street to Stone Mountain.', mb: 34.7 },
  { id: 'nyc-night', name: 'New York', line: 'Manhattan after dark: avenues, lit signs and street lamps.', mb: 35.5 },
  { id: 'miami-drive', name: 'Miami', line: 'Palms and a pink sky along the Miami waterfront.', mb: 39.2 },
  { id: 'chicago-drive', name: 'Chicago', line: 'A clear cold day by the river, under the elevated trains.', mb: 23.4 },
];
