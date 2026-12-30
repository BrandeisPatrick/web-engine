// The city's full map: M (or the MAP button at the top of a touch screen) opens it over the whole screen, north up,
// from the corner map's picture (city-minimap.js: water, land, parks, blocks and roads, drawn once at load); zoomed in
// past that picture's detail the roads are drawn over it from the same lines, sharp. Pan: drag, the arrow keys; zoom:
// the wheel, a pinch, + and - (keys and buttons); the streets' names (their `n` in city.json), the player's arrow and
// heading, and the map's named starts. Open, it pauses the game as the pause card does (the shell's pause: the clock,
// the sound, the inputs; the card stays under the map); M, Esc or the close button resume. It draws only when something
// changes: nothing of it runs while it is closed.
//
//   const big = cityMap({ minimap: hud.minimap, world, shell, player: () => game.player.vc, touch });
//   big.open(); big.close(); big.isOpen;
import { injectStyle, theme } from '@vibe/engine/ui';

const CSS = `
.cmap{position:fixed;inset:0;z-index:70;display:none;touch-action:none;user-select:none;-webkit-user-select:none}
.cmap.open{display:block}
.cmap canvas{position:absolute;inset:0;width:100%;height:100%;cursor:grab}
.cmap button,.cmap-btn{width:44px;height:44px;border-radius:50%;padding:0;color:var(--ui-text,#fff);cursor:pointer;font:600 20px/42px system-ui,sans-serif}
.cmap-x{position:absolute;top:max(14px,env(safe-area-inset-top));right:max(14px,env(safe-area-inset-right))}
.cmap-zoom{position:absolute;right:max(14px,env(safe-area-inset-right));bottom:max(18px,env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:10px}
.cmap-help{position:absolute;left:50%;bottom:max(14px,env(safe-area-inset-bottom));transform:translateX(-50%);font-size:12px;letter-spacing:.06em;color:rgba(255,255,255,.75);text-shadow:0 1px 3px #000;pointer-events:none;white-space:nowrap}
.cmap-btn{position:fixed;z-index:45;top:max(14px,env(safe-area-inset-top));left:calc(50% - 22px);font-size:10px;letter-spacing:.12em}
body.ui-shell-carded .cmap-btn{display:none}
`;
// names from this class up, and from which zoom (css px per metre) each class is named
const RANK = { motorway: 6, trunk: 5, primary: 4, secondary: 3, tertiary: 2, unclassified: 1, residential: 1, living_street: 1, road: 1 };
const NAMED_FROM = [Infinity, 0.9, 0.55, 0.38, 0.22, 0, 0];
const short = (n) => n.replace(/ (Northeast|Northwest|Southeast|Southwest)$/, '');
const el = (tag, cls, parent, text) => { const e = document.createElement(tag); e.className = cls; if (text) e.textContent = text; if (parent) parent.append(e); return e; };

/**
 * @param {object} o
 * @param {{ map: any, data: any }} o.minimap  the corner map (cityMinimap): its picture, strokes and data
 * @param {any} o.world  a MapWorld (net.list: the roads' names; starts)
 * @param {any} o.shell  the GameShell (pause, resume)
 * @param {() => { position: { x: number, z: number }, heading: number }} o.player
 * @param {boolean} [o.touch]  a MAP button at the top centre while playing
 * @param {any} [o.travel] optional destination picker supplied by the city's HUD
 */
export function cityMap({ minimap, world, shell, player, touch = false, travel }) {
  const mm = minimap && minimap.map, pic = mm && mm.map, data = minimap && minimap.data;
  if (!pic || !data) return null;
  injectStyle('city-map', CSS);
  const root = el('div', 'cmap', document.body), cvs = el('canvas', '', root), ctx = cvs.getContext('2d');
  el('button', 'cmap-x ui-glass', root, '×').addEventListener('click', () => close());
  const zb = el('div', 'cmap-zoom', root);
  el('button', 'ui-glass', zb, '+').addEventListener('click', () => zoomAt(W / 2, H / 2, 1.5));
  el('button', 'ui-glass', zb, '−').addEventListener('click', () => zoomAt(W / 2, H / 2, 1 / 1.5));
  el('div', 'cmap-help', root, touch ? 'Drag to move · pinch to zoom' : 'Drag or arrow keys to move · wheel or + − to zoom · M or Esc to close');
  if (touch || travel) {
    const b = el('button', 'cmap-btn ui-glass', document.body, 'MAP');
    if (!touch) { b.classList.add('metro-map-btn'); el('kbd', '', b, 'M'); }
    b.setAttribute('aria-label', 'Open map');
    b.addEventListener('click', () => open());
  }

  // the roads for the sharp view, as the corner map groups them: per class (its strokes), per width
  const cs = mm.classStrokes, keys = Object.keys(cs), groups = keys.map(() => new Map());
  data.roads.forEach((r, i) => {
    const c = data.roadClasses[i] || '';
    let k = keys.indexOf(c); if (k < 0) k = keys.indexOf(c.replace(/_link$/, '')); if (k < 0) k = keys.indexOf('default');
    if (k < 0 || r.length < 2) return;
    const w = (data.roadWidths && data.roadWidths[i]) || 0, box = [Infinity, Infinity, -Infinity, -Infinity];
    for (const p of r) { box[0] = Math.min(box[0], p[0]); box[1] = Math.min(box[1], p[1]); box[2] = Math.max(box[2], p[0]); box[3] = Math.max(box[3], p[1]); }
    const m = groups[k]; if (!m.has(w)) m.set(w, []); m.get(w).push({ i, box }); // (the line itself stays the corner map's: the world packs it once the drive begins)
  });
  // a name for each named stretch of road, at its middle along it: the higher class first, the longer first
  const labels = [];
  for (const e of world.net ? world.net.list : []) {
    const rank = RANK[e.st.cls] || 0;
    if (!e.name || e.filler || !rank || e.pts.length < 2) continue;
    let L = 0; for (let i = 1; i < e.pts.length; i++) L += Math.hypot(e.pts[i][0] - e.pts[i - 1][0], e.pts[i][1] - e.pts[i - 1][1]);
    let s = L / 2, i = 1;
    for (; i < e.pts.length - 1; i++) { const d = Math.hypot(e.pts[i][0] - e.pts[i - 1][0], e.pts[i][1] - e.pts[i - 1][1]); if (s <= d) break; s -= d; }
    const a = e.pts[i - 1], b = e.pts[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    let ang = Math.atan2(b[1] - a[1], b[0] - a[0]); if (ang > Math.PI / 2) ang -= Math.PI; else if (ang < -Math.PI / 2) ang += Math.PI; // upright
    labels.push({ text: short(e.name), rank, L, x: a[0] + ((b[0] - a[0]) * s) / d, z: a[1] + ((b[1] - a[1]) * s) / d, ang, w: 0 });
  }
  labels.sort((p, q) => q.rank - p.rank || q.L - p.L);
  const starts = (import.meta.env?.DEV && travel?.previewPlaces) || world.starts || [];

  let W = 0, H = 0, dpr = 1, cx = 0, cz = 0, s = 1, raf = 0, isOpen = false;
  let left = 0, top = 0;
  const right = travel ? 72 : 0, bottom = travel ? 30 : 0;
  const fit = () => 0.9 * Math.min(Math.max(90, W - left - right) / (pic.maxX - pic.minX),
    Math.max(90, H - top - bottom) / (pic.maxZ - pic.minZ));
  const centre = () => {
    cx = (pic.minX + pic.maxX) / 2 - (left - right) / (2 * s);
    cz = (pic.minZ + pic.maxZ) / 2 - (top - bottom) / (2 * s);
  };
  const clampView = () => {
    s = Math.min(6, Math.max(fit(), s));
    if (travel && s === fit()) { centre(); return; }
    cx = Math.min(pic.maxX, Math.max(pic.minX, cx)); cz = Math.min(pic.maxZ, Math.max(pic.minZ, cz));
  };
  const need = () => { if (!raf && isOpen) raf = requestAnimationFrame(draw); };
  travel?.mount(root, need, close);
  const zoomAt = (px, py, f) => {
    const wx = cx + (px - W / 2) / s, wz = cz + (py - H / 2) / s;
    s = Math.min(6, Math.max(fit(), s * f)); cx = wx - (px - W / 2) / s; cz = wz - (py - H / 2) / s;
    clampView(); need();
  };
  const size = () => {
    const overview = !s || s <= fit();
    dpr = Math.min(window.devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight;
    if (travel) {
      ({ left, top } = travel.inset());
      if (overview) s = fit();
    }
    cvs.width = Math.round(W * dpr); cvs.height = Math.round(H * dpr); clampView(); need();
  };

  function draw() {
    raf = 0;
    const X = (x) => (x - cx) * s + W / 2, Z = (z) => (z - cz) * s + H / 2;
    const x0 = cx - W / 2 / s, x1 = cx + W / 2 / s, z0 = cz - H / 2 / s, z1 = cz + H / 2 / s;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = mm.background; ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(pic.canvas, X(pic.minX), Z(pic.minZ), (pic.canvas.width / pic.ppm) * s, (pic.canvas.height / pic.ppm) * s);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (s * dpr > pic.ppm * 1.25) { // past the picture's detail: the roads again, sharp (every class's first stroke, then every second)
      for (let j = 0; j < 3; j++) {
        for (let k = 0; k < keys.length; k++) {
          const st = cs[keys[k]][j]; if (!st) continue;
          ctx.strokeStyle = st[1]; ctx.setLineDash(st[2] ? st[2].map((d) => d * s) : []);
          for (const [w, rs] of groups[k]) {
            ctx.lineWidth = Math.max(0.8, (st[0] + w) * s); ctx.beginPath();
            for (const { i: n, box } of rs) {
              if (box[2] < x0 || box[0] > x1 || box[3] < z0 || box[1] > z1) continue;
              const r = data.roads[n].points ? data.roads[n].points() : data.roads[n];
              ctx.moveTo(X(r[0][0]), Z(r[0][1])); for (let i = 1; i < r.length; i++) ctx.lineTo(X(r[i][0]), Z(r[i][1]));
            }
            ctx.stroke();
          }
        }
      }
      ctx.setLineDash([]);
    }
    travel?.draw(ctx, X, Z);
    // the names: none over another, the same name not again within 260 px, a name only where its stretch is as long
    const boxes = [], seen = new Map(), fits = (x, y, hw, hh) => !boxes.some((b) => Math.abs(b[0] - x) < b[2] + hw && Math.abs(b[1] - y) < b[3] + hh);
    const text = (t, x, y, ang, font, fill) => {
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.font = font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(6,8,12,.85)'; ctx.strokeText(t, 0, 0); ctx.fillStyle = fill; ctx.fillText(t, 0, 0); ctx.restore();
    };
    ctx.font = '700 13px system-ui, sans-serif';
    // Reserve the driver and every visible pin first. A name should never be
    // crossed by a pin drawn later, even where the overview has many stops.
    const car = player().position;
    boxes.push([X(car.x), Z(car.z), 13, 13]);
    const pins = [];
    const priority = p => p === travel?.chosen ? 2 : p.id ? 1 : 0;
    for (const p of [...starts].sort((a, b) => priority(b) - priority(a))) {
      const x = X(p.p[0]), y = Z(p.p[1]), selected = p === travel?.chosen;
      const radius = selected ? 8 : travel && s < 0.065 ? s < 0.029 ? 3.2 : 4.7 : 6;
      if (x < -radius || x > W + radius || y < -radius || y > H + radius) continue;
      if (travel && !selected && !fits(x, y, radius, radius)) continue;
      pins.push({ p, x, y, selected, radius });
      boxes.push([x, y, radius + 2, radius + 2]);
    }
    for (const { p, x, y, selected, radius } of pins) {
      ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = selected ? '#5ce0cc' : theme.accent; ctx.fill();
      ctx.lineWidth = 1.6; ctx.strokeStyle = '#fff'; ctx.stroke();
      const hw = ctx.measureText(p.name).width / 2 + 3;
      const side = radius + 3 + hw, up = radius + 13;
      let box;
      for (const [u, v] of [[x + side, y], [x - side, y], [x, y - up], [x, y + up]]) {
        if (u - hw < left || u + hw > W - 4 || v - 10 < top || v + 10 > H - bottom || !fits(u, v, hw, 10)) continue;
        box = [u, v, hw, 10]; boxes.push(box);
        text(p.name, u, v, 0, ctx.font, selected ? '#8af5df' : '#fff'); break;
      }
      travel?.pin(p, x, y, box);
    }
    for (const l of labels) {
      if (s < NAMED_FROM[l.rank] || l.x < x0 || l.x > x1 || l.z < z0 || l.z > z1) continue;
      const font = l.rank >= 4 ? '600 12.5px system-ui, sans-serif' : '500 11.5px system-ui, sans-serif';
      ctx.font = font; if (!l.w) l.w = ctx.measureText(l.text).width;
      if (l.L * s < l.w + 16) continue;
      const x = X(l.x), y = Z(l.z), c = Math.abs(Math.cos(l.ang)), n = Math.abs(Math.sin(l.ang));
      const hw = (c * l.w + n * 14) / 2 + 3, hh = (n * l.w + c * 14) / 2 + 3;
      const at = seen.get(l.text);
      if (at && at.some((q) => Math.hypot(q[0] - x, q[1] - y) < 260)) continue;
      if (!fits(x, y, hw, hh)) continue;
      boxes.push([x, y, hw, hh]); if (at) at.push([x, y]); else seen.set(l.text, [[x, y]]);
      text(l.text, x, y, l.ang, font, l.rank >= 5 ? '#ffe2b0' : '#f4f6fa');
    }
    // the player: an arrow along the car's heading (bearing clockwise from north), north up
    const v = player();
    ctx.save(); ctx.translate(X(v.position.x), Z(v.position.z)); ctx.rotate(-v.heading);
    ctx.fillStyle = `rgba(${theme.accentRgb},.35)`; ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(8.5, 9); ctx.lineTo(0, 4.5); ctx.lineTo(-8.5, 9); ctx.closePath();
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(6,8,12,.9)'; ctx.stroke(); // white on a dark rim: clear on the motorways' amber too
    ctx.fillStyle = '#fff'; ctx.fill();
    ctx.restore();
  }

  // drag to pan, two fingers to pinch
  const pts = new Map();
  let tap;
  cvs.addEventListener('pointerdown', (e) => {
    cvs.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
    tap = travel && pts.size === 1 ? [e.clientX, e.clientY] : null;
  });
  cvs.addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId); if (!p) return;
    if (tap && Math.hypot(e.clientX - tap[0], e.clientY - tap[1]) > 6) tap = null;
    if (pts.size === 1) { cx -= (e.clientX - p[0]) / s; cz -= (e.clientY - p[1]) / s; p[0] = e.clientX; p[1] = e.clientY; clampView(); need(); return; }
    const [a, b] = [...pts.values()], d0 = Math.hypot(a[0] - b[0], a[1] - b[1]), m0 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    p[0] = e.clientX; p[1] = e.clientY;
    const d1 = Math.hypot(a[0] - b[0], a[1] - b[1]), m1 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    cx -= (m1[0] - m0[0]) / s; cz -= (m1[1] - m0[1]) / s; zoomAt(m1[0], m1[1], d1 / (d0 || 1));
  });
  for (const t of ['pointerup', 'pointercancel']) cvs.addEventListener(t, (e) => {
    if (tap && t === 'pointerup' && pts.has(e.pointerId)) travel.pick(...tap);
    tap = null;
    pts.delete(e.pointerId);
  });
  cvs.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0015))); }, { passive: false });
  // M opens it while playing; open, every key is the map's (the game's and the shell's keys wait): M or Esc closes
  const PAN = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (!isOpen) {
      if (e.code === 'KeyM' && !e.repeat && shell.state === 'playing') { e.stopPropagation(); e.preventDefault(); open(); }
      return;
    }
    if (travel && e.code !== 'Escape' && e.code !== 'KeyM' && (e.key === 'Tab' || e.target instanceof HTMLSelectElement ||
      ((e.target instanceof HTMLButtonElement || (import.meta.env?.DEV && e.target.closest?.('.interstate-chart [role=button]'))) &&
        (e.key === 'Enter' || e.code === 'Space')))) return;
    e.stopPropagation(); e.preventDefault();
    if (e.repeat && !PAN[e.code]) return;
    if (e.code === 'KeyM' || e.code === 'Escape') close();
    else if (PAN[e.code]) { cx += (PAN[e.code][0] * W * 0.15) / s; cz += (PAN[e.code][1] * H * 0.15) / s; clampView(); need(); }
    else if (e.code === 'Equal' || e.code === 'NumpadAdd') zoomAt(W / 2, H / 2, 1.5);
    else if (e.code === 'Minus' || e.code === 'NumpadSubtract') zoomAt(W / 2, H / 2, 1 / 1.5);
  }, true);
  const hide = () => { if (!isOpen) return; isOpen = false; root.classList.remove('open'); removeEventListener('resize', size); if (raf) cancelAnimationFrame(raf); raf = 0; pts.clear(); };
  shell.onPause((paused) => { if (!paused) hide(); }); // resumed some other way (the phone turned back): the map goes too

  function open() {
    if (isOpen || shell.state !== 'playing' || !shell.pause('map')) return;
    shell.pauseCard.inert = true; // under the map: no focus, no key presses it
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    const v = player(); cx = v.position.x; cz = v.position.z;
    isOpen = true; root.classList.add('open'); addEventListener('resize', size);
    s = 0; size();
    if (travel) travel.open();
    else { s = Math.max(fit(), Math.min(W, H) / 1400); clampView(); } // about 1.4 km across round the car
  }
  function close() { if (!isOpen) return; hide(); if (shell.state === 'paused') shell.resume('map'); }
  return { open, close, get isOpen() { return isOpen; } };
}
