// The cities the landing page (samples/index.html) offers: the one place a city is listed for the picker.
//   id    the page folder (samples/<id>/) and the picture's name (samples/public/cities/<id>.webp)
//   name  the card's title;  line  one line about the drive
//   size  the map, as CHANGELOG.md gives it
//   mb    the first-play download in MB, desktop tier, written by `node tools/city-cards.mjs` (do not type it);
//         null: the city has no page yet, its card says "Coming soon" and is not a link
//   shot  the card's picture is the drive itself: at this hour (else the city's own), after so many seconds of throttle (else its first bench pose)
// A new city: add a line here, run the command, and the card, its picture and its size appear.
// FOCUS: null shows the picker. A city's id here makes it the one city in focus: the landing page opens it directly and
// its pause card has no "Change city"; the other cities' pages still build and run at their own URLs.
export const FOCUS = null;
export const CITIES = [
  { id: 'miami-drive', name: 'Miami', line: 'Palms and a pink sky along the Miami waterfront.', size: '90 km², 38,000 buildings', mb: 39.2 },
  { id: 'atlanta-drive', name: 'Atlanta', line: 'From Peachtree Street to Stone Mountain.', size: '254 km²', shot: { time: 11, seconds: 5.7 }, mb: 34.7 },
  { id: 'nyc-night', name: 'New York', line: 'Manhattan after dark: avenues, lit signs and street lamps.', size: '42 km², 47,500 buildings', shot: { seconds: 9.9 }, mb: 35.5 },
  { id: 'chicago-drive', name: 'Chicago', line: 'A clear day in the Loop, under the elevated trains.', size: '81 km², 79,000 buildings', shot: { time: 13, seconds: 9.9 }, mb: 23.4 },
];
