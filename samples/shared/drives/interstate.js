// One schematic for the gallery and the expandable city map.
// It is drawn from the same links that the cars actually travel.
import { cities, highways, highway } from './catalog.js';
import { distance } from './road.js';
import './interstate.css';

const template = `<svg viewBox="0 0 540 340" role="group" aria-label="Highway destinations">
  <defs>
    <pattern id="trip-grid" width="26" height="26" patternUnits="userSpaceOnUse"><path d="M0 26V0H26" fill="none" stroke="#a5d7c91f"/></pattern>
  </defs>
  <path id="coast" d="M-5-5H544V22L476 30 446 45 453 52 421 58 408 69 408 85 395 89 399 98 387 116 402 113 396 136 368 144 348 158 333 159 302 184 279 192 268 216 283 232 288 258 273 290 260 306 227 313 238 300 229 290 216 280 200 261 204 243 177 231 158 235 145 229 97 226 80 229 66 238 53 237 46 251 9 253 0 246Z"/>
  <path class="water" d="M45-5C56 22 49 37 63 41S88 11 86-5ZM148-5L158 8 185 11 195 24 241 11 243 1 270-5ZM190 36L215 37 244 24 271 26 266 34 216 48 185 42ZM288 17L303 12 349 9 345 16 309 23Z"/>
  <path id="borders" d="M98-4L101 102 63 119 81 139 75 231M12 66L93 65 148 61 161 29M88 105L122 102 148 92 150 57 181 51 184 106 216 95 235 55 308 54 321 62 320 93 292 97 274 132 218 131 188 130 184 221M145 230L144 191 131 162 142 138 66 139M398 115L330 118 309 131 271 130 235 186 203 179 188 155 177 132M104 191L53 193 12 168M310 55L329 28 380 32 405 23M258 193L220 202 193 227 270 224M389 66L317 87 285 113 284 132"/>
  <path fill="url(#trip-grid)" d="M0 0H540V340H0Z"/>
  <g id="roads"></g><g id="hubs"></g>
  <g fill="#bed2c6" transform="translate(495 250)"><text text-anchor="middle" y="-9" font-size="11">N</text><path d="M0 0 7 18 0 14-7 18Z"/></g>
  <text x="362" y="316" fill="#b3cbc4" font-size="12" letter-spacing=".85">COMPRESSED DISTANCES</text>
</svg>`;

export function interstateChart(container, onSelect) {
  container.classList.add('interstate-chart');
  container.innerHTML = template;
  const $ = id => container.querySelector('#' + id);
  const coords = city => [74 + (city.frame.lon + 88) * 24, 41 + (42 - city.frame.lat) * 15.2];
  const svg = (tag, attrs, parent) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    parent.append(node);
    return node;
  };
  const routes = highways.map(([a, b], i) => {
    const { from, to } = highway(a, b);
    const [x, y] = coords(from), [u, v] = coords(to);
    const curve = [15, -34, 22, 52, -88, -22][i];
    const d = `M${x} ${y}Q${(x + u) / 2 + curve} ${(y + v) / 2 + curve * .3} ${u} ${v}`;
    return { a, b, node: svg('path', { d }, $('roads')) };
  });
  for (const c of cities) {
    const [x, y] = coords(c);
    const dot = svg('g', { id: 'hub-' + c.id, transform: 'translate(' + x + ',' + y + ')', role: 'button',
      tabindex: 0, 'aria-label': 'Travel to ' + c.name }, $('hubs'));
    svg('circle', { r: 16, class: 'outer' }, dot);
    svg('circle', { r: 7 }, dot);
    const label = svg('text', { x: 22, y: 6 }, dot);
    label.textContent = c.name;
    dot.onclick = () => onSelect(c);
    dot.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); dot.onclick(); } };
  }
  return ({ from, to }) => {
    for (const { a, b, node } of routes) {
      const chosen = [a, b].includes(from.id) && [a, b].includes(to.id);
      node.classList.toggle('selected', chosen);
      if (chosen) $('roads').append(node);
    }
    for (const city of cities) {
      const dot = $('hub-' + city.id);
      dot.classList.toggle('from', city === from);
      dot.classList.toggle('dest', city === to);
      dot.setAttribute('aria-pressed', String(city === to));
    }
  };
}

export const cruiseTime = trip => Math.round(trip.length / (28 * 60)) + ' min';

// In a city the departure is fixed. Choosing a hub reuses the map's
// existing direction buttons, including the route to the local exit.
export function highwayPanel(root, session, choose) {
  const cover = document.createElement('div'), chart = document.createElement('div');
  const summary = document.createElement('div'), toggle = document.createElement('button');
  cover.className = 'trip-network';
  summary.setAttribute('role', 'status');
  cover.append(chart, summary);
  root.querySelector('canvas').after(cover);
  toggle.className = 'ui-glass trip-map-toggle';
  root.append(toggle);
  const exits = session.places.filter(p => p.trip);
  const highlight = interstateChart(chart, city => {
    if (city === session.city) show(false);
    else choose(exits.find(p => p.trip.to === city));
  });
  chart.querySelector('#hub-' + session.city.id)
    .setAttribute('aria-label', 'Street map of ' + session.city.name);
  let last;
  function show(on) {
    cover.hidden = !on;
    root.classList.toggle('trip-wide', on);
    toggle.setAttribute('aria-expanded', String(on));
    toggle.textContent = on ? 'Street map' : 'All cities';
    if (on && !last) choose(exits[0]);
  }
  show(false);
  toggle.onclick = () => show(cover.hidden);
  return {
    close() { show(false); },
    select(trip) {
      last = trip;
      if (!trip) { show(false); return; }
      highlight(trip);
      const note = session.carNote();
      summary.textContent = trip.from.name + ' → ' + trip.to.name + '   ·   I-' + trip.number +
        '   ·   ' + distance(trip.length) + '   ·   About ' + cruiseTime(trip) + (note ? '   ·   ' + note : '');
    },
  };
}
