// The cities the landing page (samples/index.html) offers: the one place a city is listed for the picker.
//   id    the page folder (samples/<id>/) and the picture's name (samples/public/cities/<id>.webp)
//   name  the card's title;  line  one line about the drive
//   size  the map, as CHANGELOG.md gives it
//   mb    the first-play download in MB, desktop tier, written by `node tools/city-cards.mjs` (do not type it);
//         null: the city has no page yet, its card says "Coming soon" and is not a link
//   shot  the card's picture is the drive itself: from `at` [x, z, heading] (else the start), at this hour (else the city's own), after so many seconds of throttle (else its first bench pose)
// A new city: add a line here, run the command, and the card, its picture and its size appear.
// FOCUS: null shows the picker. A city's id here makes it the one city in focus: the landing page opens it directly and
// its pause card has no "Change city"; the other cities' pages still build and run at their own URLs.
export const FOCUS = null;
export const CITIES = [
  { id: 'miami-drive', name: 'Miami', line: 'Palms, hotels and a pink sky on Ocean Drive.', size: '90 km², 38,000 buildings', shot: { at: [566.35, -98.2, -0.19], seconds: 2.2 }, mb: 39.2 },
  { id: 'atlanta-drive', name: 'Atlanta', line: 'From Peachtree Street to Stone Mountain.', size: '254 km²', shot: { time: 18.3, at: [2100, -46, 2.05], seconds: 3.5 }, mb: 34.7 },
  { id: 'nyc-night', name: 'New York', line: 'Manhattan after dark: avenues, lit signs and street lamps.', size: '42 km², 47,500 buildings', shot: { at: [-146.5, 252.6, 2.64], seconds: 7.7 }, mb: 35.5 },
  { id: 'chicago-drive', name: 'Chicago', line: 'A clear morning by the lake, on Michigan Avenue and round the Loop.', size: '81 km², 79,000 buildings', shot: { time: 9.6, at: [1000, -1752, 0.471], seconds: 3 }, mb: 23.4 },
];
