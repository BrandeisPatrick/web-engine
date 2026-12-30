import { cities, drives, highway, highwayLink, driveLink, link, onward, roadCar } from '../../shared/drives/catalog.js';
import { interstateChart, cruiseTime } from '../../shared/drives/interstate.js';
import { distance } from '../../shared/drives/road.js';

const $ = id => document.getElementById(id);
const query = new URLSearchParams(location.search);
let car = query.get('car');
const start = cities.find(c => c.id === query.get('city'));
const highlight = interstateChart(document.querySelector('.map'), c => {
  if (c.id === $('from').value) swap();
  else { $('to').value = c.id; refresh(); }
});
function refresh() {
  const trip = highway($('from').value, $('to').value);
  const { from, to, length, number } = trip;
  const next = $('onward');
  if (next.dataset.city !== to.id) {
    next.dataset.city = to.id;
    next.replaceChildren(new Option('Free drive', ''));
    for (const d of drives) if (d.city === to) next.add(new Option(d.name, d.id));
  }
  $('go').href = highwayLink(trip, $('vehicle').value, onward(trip, next.value));
  $('leg').textContent = 'I-' + number + ' · ' + distance(length);
  $('time').textContent = 'About ' + cruiseTime(trip);
  highlight(trip);
}
function swap() {
  const before = $('from').value;
  $('from').value = $('to').value;
  $('to').value = before;
  refresh();
}
for (const c of cities) {
  for (const id of ['free', 'from', 'to']) $(id).add(new Option(c.name, c.id));
}
$('free').onchange = e => {
  const city = cities.find(c => c.id === e.target.value);
  if (city) location.assign(link(city.page, { drives: 1, car }));
};
$('from').value = start?.id || 'atlanta';
$('to').value = $('from').value === 'miami' ? 'nyc' : 'miami';
for (const id of ['from', 'to']) $(id).onchange = () => {
  if ($('from').value === $('to').value) $(id === 'from' ? 'to' : 'from').value = cities.find(c => c.id !== $(id).value).id;
  refresh();
};
$('swap').onclick = swap;
$('vehicle').value = roadCar(car);
$('vehicle').onchange = () => {
  car = $('vehicle').value;
  refresh();
  for (const d of drives) {
    document.querySelector('[data-drive="' + d.id + '"]').href = driveLink(d, car);
  }
};
$('onward').onchange = refresh;
refresh();

for (const d of drives) {
  const card = document.createElement('a'), frame = document.createElement('div');
  card.dataset.drive = d.id; card.dataset.city = d.city.id;
  card.href = driveLink(d, car);
  const photo = new Image();
  photo.alt = ''; photo.width = 1280; photo.height = 720; photo.loading = 'lazy';
  photo.src = './posters/' + d.id + '.webp';
  const tag = document.createElement('span'), arrow = document.createElement('b');
  tag.textContent = d.city.name; arrow.setAttribute('aria-hidden', 'true');
  frame.append(photo, tag, arrow);
  const title = document.createElement('h3'), detail = document.createElement('small'), description = document.createElement('p');
  title.textContent = d.name;
  detail.textContent = d.hour + '  ·  ' + distance(d.length);
  description.textContent = d.story;
  card.title = d.street;
  card.append(frame, detail, title, description); $('cards').append(card);
}
const nav = document.querySelector('nav');
function show(city) {
  for (const button of nav.children) button.setAttribute('aria-pressed', String(button.dataset.filter === (city?.id || '')));
  for (const card of $('cards').children) card.hidden = !!city && card.dataset.city !== city.id;
}
for (const city of [null, ...cities]) {
  const button = document.createElement('button');
  button.textContent = city?.name || 'All ' + drives.length;
  button.dataset.filter = city?.id || '';
  button.onclick = () => show(city);
  nav.append(button);
}
show(start);
window.addEventListener('pageshow', () => { $('free').value = ''; });
