// Dev-only inspector of a whole map (not in the build; /dev/map-inspect.html; docs/bigmaps/inspector.md): a 2D canvas of
// a baked city.json, north up: roads by class (decks cased dark), buildings (60 m and taller darker), areas, the outline
// (uncharted land as paper), the parts of the city's area.json, the road ends and starts, the landmarks, the region grid
// (1,024 m squares in the bake frame, region i,k = floor(x / 1024), floor(z / 1024)) with each region's drivable road km,
// buildings and areas counted here and its bytes from a region index when there is one, the city's must-keep list
// judged by tools/checks/must-keep.mjs (green kept, red not, purple planned) and the issues of a check's JSON as pink
// markers. Drag, wheel, pinch or keys (arrows or WASD, + and -, 0 fits) to move; a click shows the bake coordinates,
// a copyable x,z, the nearest drivable road and the region, or the must-keep item or issue under it.
// URL: ?city=atlanta | chicago | miami | nyc (default atlanta) &map=<city.json URL> &regions=<region index.json URL>
//      (default <city>/map/regions/index.json, read when present) &issues=<JSON URL: every object in it with an `at`
//      of [x, z] or "x,z" is a marker; a file anywhere: /@fs/<absolute path>> &view=x,z,metres (centre, width shown)
// window.__sample = { ready, view(x, z, metres), results(), regions() } (test/browser/map-inspect.mjs takes its picture)
import { DRIVE, mustKeep, toSegment } from '../../tools/checks/must-keep.mjs';
import { centroid, pointInPoly } from '../../src/world/geom.js';

const q = new URLSearchParams(location.search), BASE = import.meta.env.BASE_URL, REGION = 1024;
const PAGE = { atlanta: 'atlanta-drive', chicago: 'chicago-drive', miami: 'miami-drive', nyc: 'nyc-night' }; // as tools/checks/lib.mjs CITY_PAGE
const city = q.get('city') || 'atlanta', page = PAGE[city] || `${city}-drive`;
const $ = (id) => document.getElementById(id), esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
// a JSON file, or null when there is none (the dev server answers a missing file with its index page)
const get = (url) => fetch(url).then((r) => (r.ok && /json/.test(r.headers.get('content-type') || '') ? r.json() : null)).catch(() => null);
const [map, area, list, marks, index, issuesJson] = await Promise.all([
  get(q.get('map') || `${BASE}${city}/map/city.json`), get(`${BASE}${page}/area.json`), get(`${BASE}${page}/must-keep.json`),
  get(`${BASE}${city}/landmarks/landmarks.json`), get(q.get('regions') || `${BASE}${city}/map/regions/index.json`), q.get('issues') ? get(q.get('issues')) : null,
]);
if (!map) { $('title').textContent = `No map for ${city}`; throw new Error(`no city.json for ${city}`); }
const results = list ? mustKeep(map, list) : [];

// ------------------------------------------------------------------ what is drawn, built once in the bake frame
const B = map.bounds, rings = map.charted || [[[B.minX, B.minZ], [B.maxX, B.minZ], [B.maxX, B.maxZ], [B.minX, B.maxZ]]];
const ring = (P, r) => { P.moveTo(r[0][0], r[0][1]); for (let i = 1; i < r.length; i++) P.lineTo(r[i][0], r[i][1]); P.closePath(); };
const line = (P, p) => { P.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) P.lineTo(p[i][0], p[i][1]); };
const path = (items, add) => { const P = new Path2D(); for (const it of items) add(P, it); return P; };
const AREAS = [['parks', '#cfe5c0'], ['parking', '#d6d2ca'], ['plazas', '#e6dccb'], ['water', '#a9cbe8']]
  .map(([k, c]) => [path(map[k] || [], (P, a) => [a.p, ...(a.hl || [])].forEach((r) => ring(P, r))), c]);
const LOW = path(map.buildings.filter((b) => !(b.h >= 60)), (P, b) => ring(P, b.p)), TALL = path(map.buildings.filter((b) => b.h >= 60), (P, b) => ring(P, b.p));
const GROUPS = ['minor', 'streets', 'main', 'freeways'], group = (c) => (/^(motorway|trunk)/.test(c) ? 'freeways' : /^(primary|secondary)/.test(c) ? 'main' : DRIVE.test(c) ? 'streets' : 'minor');
const WIDTH = { minor: 3, streets: 8, main: 11, freeways: 14 }, MINPX = { minor: 0.7, streets: 1.2, main: 1.8, freeways: 2.4 };
const COLOR = { minor: '#c4ad8a', streets: '#ffffff', main: '#fff1bd', freeways: '#e8743b' };
const ROADS = Object.fromEntries(GROUPS.map((g) => [g, [0, 1].map((deck) => path(map.roads.filter((r) => r.p && r.p.length > 1 && group(r.c) === g && !!r.b === !!deck), (P, r) => line(P, r.p)))]));
const OUTLINE = path(rings, ring), PAPER = path(rings, ring);
PAPER.rect(-1e6, -1e6, 2e6, 2e6);
const keepColor = (r) => (r.ok ? '#12a150' : r.planned ? '#7a3fc4' : '#e0261b');
for (const r of results) r.path = path(r.lines, line);
// issues: every object with an `at` in the given JSON (map-vs-osm --json, must-keep --json, an overlay's marks), but
// map-vs-osm's real roads the map edits drop on purpose (kind 'designed')
const issues = [];
(function walk(o, key) {
  if (Array.isArray(o)) { for (const v of o) walk(v, key); return; }
  if (!o || typeof o !== 'object' || o.kind === 'designed') return;
  const at = typeof o.at === 'string' ? o.at.split(',').map(Number) : o.at;
  if (Array.isArray(at) && at.length > 1 && Number.isFinite(at[0]) && Number.isFinite(at[1])) issues.push({ at, t: o.t || [key, o.kind, o.name || o.n, o.cls || o.c, o.why, o.L && `${o.L} m`].filter(Boolean).join(' ') });
  for (const [k, v] of Object.entries(o)) if (k !== 'at') walk(v, k);
})(issuesJson, 'issue');

// ------------------------------------------------------------------ regions: counted here, bytes from the splitter's index
const regions = new Map(), cell = (x, z) => {
  const k = `${Math.floor(x / REGION)},${Math.floor(z / REGION)}`;
  if (!regions.has(k)) regions.set(k, { km: 0, buildings: 0, areas: 0 });
  return regions.get(k);
};
for (const r of map.roads) if (DRIVE.test(r.c)) for (let i = 1; i < r.p.length; i++) { const a = r.p[i - 1], b = r.p[i]; cell((a[0] + b[0]) / 2, (a[1] + b[1]) / 2).km += Math.hypot(b[0] - a[0], b[1] - a[1]) / 1000; }
for (const b of map.buildings) cell(...centroid(b.p)).buildings++;
for (const k of ['parks', 'parking', 'plazas', 'water']) for (const a of map[k] || []) cell(...centroid(a.p)).areas++;
// the index's regions as a list ({ i, k } or { key } or a file name with i and k in it) or an object keyed "i,k"; bytes and gzipped bytes
const bytes = new Map();
if (index) {
  const L = Array.isArray(index) ? index : index.regions || index.cells || {};
  for (const [key, r] of Array.isArray(L) ? L.map((r) => [r.key ?? r.id ?? r.file ?? `${r.i ?? r.x},${r.k ?? r.z}`, r]) : Object.entries(L)) {
    const m = String(key).match(/(-?\d+)\D+(-?\d+)/), n = typeof r === 'number' ? r : r.bytes ?? r.size;
    if (m && n) bytes.set(`${+m[1]},${+m[2]}`, { n, gz: r.gz ?? r.gzip ?? r.gzBytes });
  }
}
const kb = (b) => `${(b.n / 1024).toFixed(0)} KB${b.gz ? ` (${(b.gz / 1024).toFixed(0)} KB gzipped)` : ''}`;

// ------------------------------------------------------------------ the view
const cv = $('map'), g = cv.getContext('2d'), view = { x: 0, z: 0, ppm: 1 };
let W = 0, H = 0, dpr = 1, sel = null, picked = null, queued = false;
const sx = (x) => (x - view.x) * view.ppm + W / 2, sz = (z) => (z - view.z) * view.ppm + H / 2;
const wx = (px) => (px - W / 2) / view.ppm + view.x, wz = (py) => (py - H / 2) / view.ppm + view.z;
const show = (x0, z0, x1, z1) => { view.x = (x0 + x1) / 2; view.z = (z0 + z1) / 2; view.ppm = 0.92 * Math.min(W / Math.max(x1 - x0, 1), H / Math.max(z1 - z0, 1)); draw(); };
const fit = () => show(B.minX, B.minZ, B.maxX, B.maxZ);
const draw = () => { if (!queued) { queued = true; requestAnimationFrame(paint); } };
const LAYERS = { areas: 'Areas', buildings: 'Buildings', minor: 'Service, paths', streets: 'Streets', main: 'Main roads', freeways: 'Freeways', outline: 'Outline',
  parts: 'Parts', ends: 'Ends', starts: 'Starts', landmarks: 'Landmarks', regions: 'Regions', keep: 'Must-keep', issues: 'Issues' };
const on = Object.fromEntries(Object.keys(LAYERS).map((k) => [k, true]));

function paint() {
  queued = false;
  const k = view.ppm, px = 1 / k;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = '#f2efe8'; g.fillRect(0, 0, W, H);
  g.setTransform(dpr * k, 0, 0, dpr * k, dpr * (W / 2 - view.x * k), dpr * (H / 2 - view.z * k));
  g.lineJoin = 'round'; g.lineCap = 'round';
  if (on.areas) for (const [P, c] of AREAS) { g.fillStyle = c; g.fill(P, 'evenodd'); }
  if (on.buildings) { g.fillStyle = '#cdc6b8'; g.fill(LOW); g.fillStyle = '#9d9483'; g.fill(TALL); }
  for (const deck of [0, 1]) for (const casing of [true, false]) for (const grp of GROUPS) { // a deck over what it crosses, cased dark
    if (!on[grp] || (casing && grp === 'minor' && !deck)) continue;
    const w = Math.max(WIDTH[grp], MINPX[grp] * px);
    g.strokeStyle = casing ? (deck ? '#2b2b2b' : '#9a958a') : COLOR[grp]; g.lineWidth = casing ? w + (deck ? 3 : 1.5) * px : w;
    g.stroke(ROADS[grp][deck]);
  }
  if (on.outline) { g.fillStyle = '#c9c2b2b8'; g.fill(PAPER, 'evenodd'); g.strokeStyle = '#3d3a33'; g.lineWidth = 2 * px; g.stroke(OUTLINE); }
  if (on.parts && area) for (const p of area.parts) {
    g.lineWidth = 2 * px; g.strokeStyle = '#2f6fd6'; g.setLineDash([8 * px, 6 * px]); g.beginPath();
    if (p.ring) ring(g, p.ring);
    if (p.circle) g.arc(p.circle[0], p.circle[1], p.circle[2], 0, 2 * Math.PI);
    g.stroke(); g.setLineDash([]);
    if (p.line) { g.beginPath(); line(g, p.line); g.strokeStyle = '#2f6fd630'; g.lineWidth = 2 * (p.drive || 60); g.stroke(); }
  }
  if (on.regions) {
    const i0 = Math.floor(B.minX / REGION), i1 = Math.floor(B.maxX / REGION) + 1, k0 = Math.floor(B.minZ / REGION), k1 = Math.floor(B.maxZ / REGION) + 1;
    g.beginPath();
    for (let i = i0; i <= i1; i++) { g.moveTo(i * REGION, k0 * REGION); g.lineTo(i * REGION, k1 * REGION); }
    for (let j = k0; j <= k1; j++) { g.moveTo(i0 * REGION, j * REGION); g.lineTo(i1 * REGION, j * REGION); }
    g.strokeStyle = '#0000004d'; g.lineWidth = 1.5 * px; g.setLineDash([10 * px, 6 * px]); g.stroke(); g.setLineDash([]);
  }
  if (on.keep) for (const r of results) { g.strokeStyle = `${keepColor(r)}${r === sel ? 'ee' : '88'}`; g.lineWidth = (r === sel ? 7 : 4) * px; g.stroke(r.path); }
  // marks and labels in screen pixels
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.font = '12px system-ui, sans-serif'; g.textBaseline = 'middle';
  const label = (x, y, t, c = '#111', bold) => { g.font = `${bold ? '600 ' : ''}12px system-ui, sans-serif`; g.lineWidth = 3; g.strokeStyle = '#ffffffe6'; g.strokeText(t, x, y); g.fillStyle = c; g.fillText(t, x, y); };
  const dot = (x, y, r, c) => { g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); g.fillStyle = c; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke(); };
  const near = k > 0.12;
  if (on.parts && area && near) for (const p of area.parts) { const a = p.ring ? p.ring[0] : p.circle || (p.line && p.line[0]); if (a) label(sx(a[0]) + 4, sz(a[1]) - 10, p.name, '#1f4fa8', true); }
  if (on.ends) for (const e of map.ends || []) {
    const x = sx(e.p[0]), y = sz(e.p[1]), dx = -Math.sin(e.h), dy = -Math.cos(e.h); // h: 0 faces north (-z), positive turns left
    g.beginPath(); g.moveTo(x - dx * 4, y - dy * 4); g.lineTo(x + dx * 10, y + dy * 10);
    g.strokeStyle = /^(motorway|trunk)/.test(e.c) ? '#c4501c' : '#555'; g.lineWidth = 2; g.stroke();
  }
  if (on.landmarks && marks) for (const [key, l] of Object.entries(marks.landmarks || {})) {
    const x = sx(l.origin[0]), y = sz(l.origin[1]);
    g.beginPath(); g.arc(x, y, Math.max(5, (l.footprint_radius || 20) * k), 0, 2 * Math.PI); g.strokeStyle = '#6b3fa0'; g.lineWidth = 2; g.stroke();
    if (near) label(x + 8, y, `${key} ${Math.round(l.height)} m`, '#4b2a78');
  }
  if (on.starts) for (const s of map.starts || []) { dot(sx(s.p[0]), sz(s.p[1]), 6, '#1b5fd1'); label(sx(s.p[0]) + 9, sz(s.p[1]), s.name, '#123f8a', true); }
  if (on.regions && REGION * k > 140) for (const [key, c] of regions) {
    const [i, j] = key.split(',').map(Number), x = sx(i * REGION) + 6, y = sz(j * REGION) + 12, b = bytes.get(key);
    label(x, y, `region ${key}`, '#333', true);
    label(x, y + 15, `${c.km.toFixed(1)} km road, ${c.buildings} buildings, ${c.areas} areas`, '#333');
    if (b) label(x, y + 30, kb(b), '#333');
  }
  if (on.keep) for (const r of results) r.at.forEach((p, n) => { dot(sx(p[0]), sz(p[1]), r === sel ? 7 : 5, keepColor(r)); if (!n && near) label(sx(p[0]) + 8, sz(p[1]), r.id, keepColor(r), true); });
  if (on.issues) for (const it of issues) {
    const x = sx(it.at[0]), y = sz(it.at[1]);
    g.beginPath(); g.moveTo(x, y - 7); g.lineTo(x + 7, y); g.lineTo(x, y + 7); g.lineTo(x - 7, y); g.closePath();
    g.fillStyle = '#e8318a'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke();
  }
  if (picked) { const x = sx(picked[0]), y = sz(picked[1]); g.strokeStyle = '#111'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 10, y); g.lineTo(x + 10, y); g.moveTo(x, y - 10); g.lineTo(x, y + 10); g.stroke(); }
  // the scale: the round length nearest 120 px
  const m = 10 ** Math.floor(Math.log10(120 / k)), len = [1, 2, 5, 10].map((f) => f * m).reduce((a, b) => (Math.abs(b * k - 120) < Math.abs(a * k - 120) ? b : a));
  g.fillStyle = '#111'; g.fillRect(W - 20 - len * k, H - 18, len * k, 3);
  label(W - 20 - len * k, H - 28, len >= 1000 ? `${len / 1000} km` : `${len} m`);
}

// ------------------------------------------------------------------ what is at a place
const DEG = Math.PI / 180, R_EARTH = 6378137; // the bake's projection (tools/bake-map.mjs proj)
function pick(px, py) {
  const x = wx(px), z = wz(py);
  let hit = null, hd = 10;
  for (const r of on.keep ? results : []) for (const p of r.at) { const d = Math.hypot(sx(p[0]) - px, sz(p[1]) - py); if (d < hd) { hd = d; hit = { r }; } }
  for (const it of on.issues ? issues : []) { const d = Math.hypot(sx(it.at[0]) - px, sz(it.at[1]) - py); if (d < hd) { hd = d; hit = { t: it.t }; } }
  if (hit && hit.r) { select(hit.r, false); return; }
  sel = null; picked = [x, z];
  let road = null, rd = Infinity;
  for (const r of map.roads) if (DRIVE.test(r.c)) for (let i = 1; i < r.p.length; i++) { const d = toSegment(picked, r.p[i - 1], r.p[i])[0]; if (d < rd) { rd = d; road = r; } }
  const key = `${Math.floor(x / REGION)},${Math.floor(z / REGION)}`, c = regions.get(key), b = bytes.get(key), xz = `${x.toFixed(1)},${z.toFixed(1)}`;
  const lat = map.center.lat - z / (DEG * R_EARTH), lon = map.center.lon + x / (DEG * R_EARTH * Math.cos(map.center.lat * DEG));
  const what = road && [road.c, road.o && 'one-way', road.b && 'deck', road.l && `${road.l} lanes`].filter(Boolean).join(', ');
  info([`<code>${xz}</code> <button id="copy">Copy x,z</button> <a href="https://www.google.com/maps/@${lat.toFixed(5)},${lon.toFixed(5)},18z" target="_blank" rel="noopener">real map</a>`,
    `${rings.some((r) => pointInPoly(x, z, r)) ? 'charted' : '<span class="no">outside the outline</span>'}; ${road ? `nearest drivable road: <b>${esc(road.n || 'unnamed')}</b> (${what}), ${rd.toFixed(1)} m` : 'no drivable road'}`,
    `region ${key}: ${c ? `${c.km.toFixed(1)} km road, ${c.buildings} buildings, ${c.areas} areas` : 'nothing in it'}${b ? `, ${kb(b)}` : ''}`,
    hit ? `<span style="color:#b3166a">issue: ${esc(hit.t)}</span>` : ''].filter(Boolean).join('<br>'));
  const btn = $('copy');
  btn.onclick = () => (navigator.clipboard ? navigator.clipboard.writeText(xz) : Promise.reject()).then(() => { btn.textContent = 'Copied'; }, () => { btn.textContent = 'Select the text to copy'; });
  draw();
}
const info = (html) => { $('info').innerHTML = html; $('info').style.display = html ? 'block' : 'none'; };
function select(r, zoom = true) {
  sel = r; picked = null;
  const pts = [...r.at, ...r.lines.flat()];
  if (zoom && pts.length) {
    const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), pad = Math.max(150, 0.15 * Math.max(x1 - x0, z1 - z0));
    show(x0 - pad, z0 - pad, x1 + pad, z1 + pad);
  }
  info(`<b class="${r.ok ? 'ok' : r.planned ? 'seen' : 'no'}">${r.id} ${r.ok ? 'kept' : r.planned ? 'planned' : 'not kept'}</b> (${r.type}) ${esc(r.says || '')}<br>${esc(r.why)}${typeof r.planned === 'string' ? `<br><span class="seen">planned: ${esc(r.planned)}</span>` : ''}`);
  draw();
}

// ------------------------------------------------------------------ the panel
$('title').textContent = `Map inspector: ${city}`;
$('city').innerHTML = Object.keys(PAGE).map((c) => `<option${c === city ? ' selected' : ''}>${c}</option>`).join('');
$('city').onchange = (e) => { location.search = `?city=${e.target.value}`; };
$('toggle').onclick = () => $('panel').classList.toggle('closed');
if (innerWidth <= 700) $('panel').classList.add('closed');
$('layers').innerHTML = Object.entries(LAYERS).filter(([k]) => k !== 'issues' || issues.length).map(([k, t]) => `<label><input type="checkbox" data-k="${k}" checked>${t}</label>`).join('');
$('layers').onchange = (e) => { on[e.target.dataset.k] = e.target.checked; draw(); };
if (results.length) {
  const n = (f) => results.filter(f).length;
  $('summary').innerHTML = `<span class="ok">${n((r) => r.ok)} kept</span>, <span class="seen">${n((r) => !r.ok && r.planned)} planned</span>, <span class="no">${n((r) => !r.ok && !r.planned)} not kept</span> of ${results.length}`;
  $('items').innerHTML = results.map((r, i) => `<div data-i="${i}" class="${r.ok ? 'ok' : r.planned ? 'seen' : 'no'}">${r.id} ${esc(r.says || r.name || '')}</div>`).join('');
  $('items').onclick = (e) => { const i = e.target.dataset && e.target.dataset.i; if (i !== undefined) select(results[+i]); };
}
const km = [...regions.values()].reduce((s, c) => s + c.km, 0);
$('stats').innerHTML = `${map.roads.length} roads (${km.toFixed(0)} km drivable), ${map.buildings.length} buildings, ${['parks', 'parking', 'plazas', 'water'].reduce((s, k) => s + (map[k] || []).length, 0)} areas; `
  + `${regions.size} regions of 1,024 m${bytes.size ? `, ${bytes.size} with bytes from the region index` : ', no region index'}${issues.length ? `; ${issues.length} issues` : ''}`;

// ------------------------------------------------------------------ input: drag, pinch, wheel, keys, click
const ptrs = new Map();
let moved = 0, pinch = null;
function zoomAt(px, py, f) {
  const x = wx(px), z = wz(py);
  view.ppm = Math.min(40, Math.max(0.005, view.ppm * f)); view.x = x - (px - W / 2) / view.ppm; view.z = z - (py - H / 2) / view.ppm;
  draw();
}
cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]); if (ptrs.size === 1) moved = 0; pinch = null; cv.style.cursor = 'grabbing'; });
cv.addEventListener('pointermove', (e) => {
  const p = ptrs.get(e.pointerId);
  if (!p) return;
  const dx = e.clientX - p[0], dy = e.clientY - p[1];
  p[0] = e.clientX; p[1] = e.clientY;
  if (ptrs.size === 1) { view.x -= dx / view.ppm; view.z -= dy / view.ppm; moved += Math.abs(dx) + Math.abs(dy); draw(); return; }
  const [a, b] = [...ptrs.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  if (pinch) { view.x -= (m[0] - pinch.m[0]) / view.ppm; view.z -= (m[1] - pinch.m[1]) / view.ppm; zoomAt(m[0], m[1], d / pinch.d); }
  pinch = { d, m }; moved = Infinity;
});
const up = (e) => { if (ptrs.delete(e.pointerId) && !ptrs.size && moved < 6) pick(e.clientX, e.clientY); pinch = null; cv.style.cursor = 'grab'; };
cv.addEventListener('pointerup', up);
cv.addEventListener('pointercancel', (e) => { ptrs.delete(e.pointerId); pinch = null; });
cv.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0015))); }, { passive: false });
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'SELECT') return;
  const step = W / 6 / view.ppm, key = e.key.toLowerCase();
  if (key === 'arrowleft' || key === 'a') view.x -= step;
  else if (key === 'arrowright' || key === 'd') view.x += step;
  else if (key === 'arrowup' || key === 'w') view.z -= step;
  else if (key === 'arrowdown' || key === 's') view.z += step;
  else if (key === '+' || key === '=') return zoomAt(W / 2, H / 2, 1.4);
  else if (key === '-' || key === '_') return zoomAt(W / 2, H / 2, 1 / 1.4);
  else if (key === '0') return fit();
  else return;
  e.preventDefault(); draw();
});
function resize() { dpr = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); draw(); }
addEventListener('resize', resize);
resize();
const v = (q.get('view') || '').split(',').map(Number);
const setView = (x, z, m) => { view.x = x; view.z = z; view.ppm = W / m; draw(); };
if (v.length === 3 && v.every(Number.isFinite)) setView(...v); else fit();
await new Promise(requestAnimationFrame);
window.__sample = {
  ready: true, view: setView,
  results: () => results.map(({ id, type, ok, planned, why }) => ({ id, type, ok, planned: !!planned, why })),
  regions: () => [...regions].map(([key, c]) => ({ key, ...c, bytes: bytes.get(key) || null })),
};
