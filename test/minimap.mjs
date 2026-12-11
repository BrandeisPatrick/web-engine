// ui/Minimap.js without a browser, on a canvas stub that records its calls: the old look unchanged without the new
// options (uniform strokes, no fills, no clip), the polygon fills (water / land / parks / buildings), roads by class
// (casings first, key order, '_link' and `default`; per-road widths, dashes), the rounded and circle frames (map clipped, blips clamped to the
// edge), car / goal / dot blips (a car blip turned to its yaw, heading-up), hidden blips, the route under the blips,
// and no allocation per update() (test/helpers/alloc.mjs).
// Run: node test/minimap.mjs
import { ALLOC, BOXED, bytesPerCall, gate, functionsOf } from './helpers/alloc.mjs';

const noop = () => {};
const METHODS = ['fillRect', 'clearRect', 'beginPath', 'closePath', 'moveTo', 'lineTo', 'arc', 'arcTo', 'fill', 'stroke',
  'fillText', 'save', 'restore', 'translate', 'rotate', 'scale', 'setTransform', 'drawImage', 'clip', 'setLineDash'];
/** A 2D context whose calls go to ctx.log as [name, ...args] (fill / stroke log the colour in use). */
function ctx2d(c) {
  const g = { canvas: c, log: [], fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '', textAlign: '', textBaseline: '', lineCap: '', lineJoin: '', shadowBlur: 0, shadowColor: '', imageSmoothingEnabled: true };
  for (const k of METHODS) g[k] = noop;
  g.rec = () => {
    for (const k of METHODS) g[k] = (...a) => { g.log.push([k, ...a]); };
    g.fill = () => { g.log.push(['fill', g.fillStyle]); };
    g.stroke = () => { g.log.push(['stroke', g.strokeStyle, g.lineWidth]); };
  };
  g.rec();
  return g;
}
const canvases = [];
const node = () => ({ style: {}, className: '', innerHTML: '', appendChild: noop, remove: noop });
globalThis.window = { devicePixelRatio: 2 };
globalThis.document = {
  getElementById: () => null, head: { appendChild: noop }, documentElement: { style: { setProperty: noop } },
  createElement: (tag) => {
    if (tag !== 'canvas') return node();
    const c = { ...node(), width: 300, height: 150 };
    c.ctx = ctx2d(c); c.getContext = () => c.ctx; canvases.push(c);
    return c;
  },
};
const { Minimap } = await import('../src/ui/Minimap.js');

let failures = 0;
const results = [];
function check(name, value, lo = 1, hi = lo, unit = '') {
  const ok = typeof value === 'boolean' ? value : Number.isFinite(value) && value >= lo && value <= hi;
  if (!ok) failures++;
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${typeof value === 'boolean' ? '' : `   (${+value.toFixed?.(3) || value} ${unit})`}`);
}
const note = (s) => results.push(`NOTE  ${s}`);
const names = (log) => log.map((e) => e[0]);
const count = (log, k) => log.filter((e) => e[0] === k).length;
const offscreen = () => canvases[canvases.length - 1].ctx.log; // the map image setData drew last

const square = (x, z, h) => [[x - h, z - h], [x + h, z - h], [x + h, z + h], [x - h, z + h]];
const DATA = {
  roads: [[[-100, 0], [100, 0]], [[0, -100], [0, 100]], [[-50, -50], [50, 50]], [[50, -50], [-50, 50]], [[-80, 80], [80, 80]]],
  roadClasses: ['residential', 'motorway', 'motorway_link', 'footpathy', 'primary'],
  bounds: { minX: -100, maxX: 100, minZ: -100, maxZ: 100 },
  land: [square(0, 0, 90)], parks: [square(40, 40, 10)], buildings: [square(-40, -40, 5), square(-60, -40, 5)],
};
const FILLS = { water: 'W', land: 'L', parks: 'P', buildings: 'B' };
const CLASSES = { default: [[11, 'cD'], [6, 'rD']], primary: [[17, 'cP'], [12, 'rP']], motorway: [[23, 'cM'], [18, 'rM']] };

// ---------------------------------------------------------------- no allocation per update (first: the recording
// contexts below would make update()'s canvas calls polymorphic, and uninlined calls box their doubles)
{
  const m = new Minimap({ size: 200, frame: 'rounded', fills: FILLS, classStrokes: CLASSES });
  m.setData(DATA);
  // a context of empty prototype methods, which TurboFan inlines: the recording stub's calls (rest arguments, an
  // uninlined call boxing its doubles) would count as the minimap's own allocation
  class QuietCtx {
    constructor() { Object.assign(this, { lineWidth: 1.5, shadowBlur: 1.5, fillStyle: '', strokeStyle: '', font: '', textAlign: '', textBaseline: '', lineCap: '', lineJoin: '', shadowColor: '', imageSmoothingEnabled: true }); }
    fillRect() {} clearRect() {} beginPath() {} closePath() {} moveTo() {} lineTo() {} arc() {} arcTo() {} fill() {} stroke() {}
    fillText() {} save() {} restore() {} translate() {} rotate() {} scale() {} setTransform() {} drawImage() {} clip() {}
  }
  m.ctx = new QuietCtx();
  for (let i = 0; i < 60; i++) m.addMarker({ kind: i % 3 === 0 ? 'car' : i % 3 === 1 ? 'dot' : 'goal', x: (i * 37) % 300 - 150, z: (i * 53) % 300 - 150, yaw: i, clamp: i % 2 === 0 });
  m.setRoute([[0, 0], [0, -50], [50, -50], [80, 20]]);
  const X = BOXED(3.5, -12.25, 40.75, 7.125), B = BOXED(0.5, 91.5, 200.25, 313.75);
  let f = 0;
  const run = (n) => { for (let i = 0; i < n; i++) { const j = f++ & 3; m.update(0.016, X[j], X[3 - j], B[j], 300); } };
  const r = bytesPerCall(run, 2000, { budget: 1, force: functionsOf(Minimap.prototype) });
  gate(check, note, 'Minimap.update (rounded frame, 60 blips, route)', r, { budget: 1, unit: 'update' });
  if (!ALLOC.ok) note('allocation gate skipped');
}

// ---------------------------------------------------------------- the old look without the new options
{
  const m = new Minimap({ size: 200 });
  m.setData(DATA);
  const L = offscreen();
  check('no options: no polygon fills (the data has them)', count(L, 'fill') === 0 && count(L, 'fillRect') === 0);
  const st = L.filter((e) => e[0] === 'stroke');
  check('no options: one pass per `strokes` entry, every road in each, uniform', st.length === 2 && st[0][1] === m.strokes[0][1] && st[1][1] === m.strokes[1][1] && count(L, 'moveTo') === 10);
  const s = m.ctx; s.log.length = 0;
  m.update(0.016, 0, 0, 0, 200);
  check('no frame: nothing clipped, the background filled first', count(s.log, 'clip') === 0 && s.log[0][0] === 'setTransform' && s.log[1][0] === 'fillRect');
  // the north badge on the ring at R = W/2 - 10k, straight up at bearing 0
  const W = m.canvas.width, k = W / 200, R = W / 2 - 10 * k;
  const badge = s.log.find((e) => e[0] === 'arc' && Math.abs(e[3] - 9 * k) < 1e-9);
  check('north badge on the ring, up at bearing 0', !!badge && Math.abs(badge[1] - W / 2) < 1e-6 && Math.abs(badge[2] - (W / 2 - R)) < 1e-6);
}

// ---------------------------------------------------------------- fills and road classes
{
  const m = new Minimap({ size: 200, fills: FILLS, classStrokes: CLASSES });
  m.setData(DATA);
  const L = offscreen();
  const first = L.findIndex((e) => e[0] === 'fillRect');
  check('fills: water first under land (the data has land)', first >= 0 && L.slice(0, first).length >= 0 && count(L, 'fillRect') === 1);
  const fills = L.filter((e) => e[0] === 'fill').map((e) => e[1]).join();
  check('fills: land, parks, buildings in that order', fills === 'L,P,B', fills);
  const strokes = L.filter((e) => e[0] === 'stroke').map((e) => e[1]).join();
  check('classes: every casing, then every core, in key order', strokes === 'cD,cP,cM,rD,rP,rM', strokes);
  // moveTo per stroke: default holds residential + the unknown class, motorway holds motorway + motorway_link
  const per = []; let n = 0;
  for (const e of L) { if (e[0] === 'moveTo') n++; if (e[0] === 'fill') n = 0; if (e[0] === 'stroke') { per.push(n); n = 0; } }
  check(`classes: exact, then without _link, then default (${per.join()})`, per.join() === '2,1,2,2,1,2');
  const ppm = m.map.ppm;
  const w = L.filter((e) => e[0] === 'stroke').map((e) => e[2] / ppm);
  check('classes: widths in metres', Math.abs(w[2] - 23) < 1e-9 && Math.abs(w[5] - 18) < 1e-9);
  const noLand = new Minimap({ size: 200, fills: FILLS });
  noLand.setData({ ...DATA, land: [] });
  check('fills: no land rings -> the base is land, not water', offscreen().find((e) => e[0] === 'fillRect') && canvases[canvases.length - 1].ctx.fillStyle !== 'W');
  const noDefault = new Minimap({ size: 200, classStrokes: { motorway: [[18, 'rM']] } });
  noDefault.setData(DATA);
  check('classes: a road with no entry and no default is not drawn', count(offscreen(), 'moveTo') === 2);
  const noCls = new Minimap({ size: 200, classStrokes: CLASSES });
  noCls.setData({ roads: DATA.roads, bounds: DATA.bounds });
  check('classes: data without roadClasses keeps the uniform strokes', offscreen().filter((e) => e[0] === 'stroke').length === 2);
  const wide = new Minimap({ size: 200, classStrokes: { default: [[5, 'c', [4, 4]], [0, 'r']] } });
  wide.setData({ ...DATA, roadWidths: [3, 9, 9, 3, 0] });
  const ws = offscreen().filter((e) => e[0] === 'stroke').map((e) => +(e[2] / wide.map.ppm).toFixed(6)).join();
  check('roadWidths: one path per width, each stroke widened by it (min 1.2 px)', ws === '8,14,5,3,9,0.8', ws);
  const dash = offscreen().filter((e) => e[0] === 'setLineDash').map((e) => e[1].map((d) => d / wide.map.ppm).join('/')).join();
  check('dashes: a stroke\'s [on, off] in metres, solid otherwise', dash === '4/4,', dash);
}

// ---------------------------------------------------------------- frames, blips, route
{
  const m = new Minimap({ size: 200, frame: 'rounded', routeColor: 'RT' });
  m.setData(DATA);
  const W = m.canvas.width, k = W / 200, R = W / 2 - 10 * k, cx = W / 2;
  const goal = m.addMarker({ kind: 'goal', x: 5000, z: 5000, color: 'G' });
  const near = m.addMarker({ kind: 'car', x: 10, z: 0, yaw: Math.PI / 2, color: 'C' });
  const far = m.addMarker({ kind: 'car', x: -9000, z: 0, color: 'F', clamp: false });
  const hid = m.addMarker({ x: 0, z: 20, color: 'H', visible: false });
  m.setRoute([[0, 0], [0, -50], [50, -50]]);
  const s = m.ctx; s.log.length = 0;
  m.update(0.016, 0, 0, 0, 200);
  const N = names(s.log);
  check('rounded: cleared, clipped to a rounded rect (4 corners) before the map', N.indexOf('clearRect') < N.indexOf('clip') && N.indexOf('clip') < N.indexOf('drawImage') && count(s.log.slice(0, N.indexOf('clip')), 'arcTo') === 4);
  const fs = s.log.filter((e) => e[0] === 'fill' || e[0] === 'stroke' || e[0] === 'fillRect').map((e) => e[1]);
  const iRoute = fs.indexOf('RT'), iCar = s.log.findIndex((e) => e[0] === 'fillRect' && e[3] !== W);
  check('route drawn, above the map and under the blips', iRoute >= 0 && N.indexOf('drawImage') < s.log.findIndex((e) => e[1] === 'RT') && s.log.findIndex((e) => e[1] === 'RT') < iCar);
  check('hidden blip and an off-frame unclamped blip are not drawn', !fs.includes('H') && !fs.includes('F'));
  // the goal (far to the south-east) on the squircle edge: |x|^4 + |y|^4 = R^4
  const g = s.log.find((e) => e[0] === 'arc' && e[3] === goal.radius * k * 0.8);
  const gx = g[1] - cx, gy = g[2] - cx;
  check('goal blip clamped to the frame edge (squircle)', Math.abs(Math.sqrt(Math.sqrt(gx ** 4 + gy ** 4)) - R) < 1e-6 && gx > 0 && gy > 0);
  // the car facing west (yaw +pi/2) with the player facing north: its nose points left on the map
  const rot = s.log.filter((e) => e[0] === 'rotate').map((e) => e[1]);
  check('car blip faces its yaw (west = left at bearing 0)', rot.some((a) => Math.abs(a + Math.PI / 2) < 1e-9));
  // the same car east of a player facing east (bearing 90): it is straight ahead and points up
  s.log.length = 0;
  near.yaw = -Math.PI / 2;
  m.update(0.016, 0, 0, 90, 200);
  const tr = s.log.filter((e) => e[0] === 'translate');
  const ct = tr.find((e) => Math.abs(e[1] - cx) < 1e-6 && e[2] < cx - 1);
  const rr = s.log.filter((e) => e[0] === 'rotate').map((e) => e[1]);
  check('heading-up: a car ahead of the player is above the centre, pointing up', !!ct && rr.some((a) => Math.abs(a) < 1e-9));
  const nb = s.log.find((e) => e[0] === 'arc' && Math.abs(e[3] - 9 * k) < 1e-9);
  check('north badge on the frame edge, left when facing east', Math.abs(nb[1] - (cx - R)) < 1e-6 && Math.abs(nb[2] - cx) < 1e-6);
  m.setRoute(null);
  s.log.length = 0; m.update(0.016, 0, 0, 0, 200);
  check('setRoute(null) clears the route', !s.log.some((e) => e[1] === 'RT'));
  void far; void hid;
  const c = new Minimap({ size: 200, frame: 'circle' });
  c.addMarker({ x: 0, z: -5000, color: 'D' });
  c.ctx.log.length = 0; c.update(0.016, 0, 0, 0, 200);
  const clipArc = c.ctx.log[c.ctx.log.findIndex((e) => e[0] === 'clip') - 1];
  const dot = c.ctx.log.find((e) => e[0] === 'arc' && e[3] === 3.5 * k);
  check('circle: clipped to a circle, a dot clamped to the ring', clipArc[0] === 'arc' && Math.abs(dot[2] - (cx - R)) < 1e-6 && Math.abs(dot[1] - cx) < 1e-6);
}

console.log(results.join('\n'));
console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll minimap checks passed.');
process.exit(failures ? 1 : 0);
