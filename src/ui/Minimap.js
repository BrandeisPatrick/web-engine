// Minimap — heading-up canvas map: the map pre-rendered once into an offscreen canvas, then a rotated, zoomed crop
// is drawn per frame; north indicator, optional route line, markers (blips), player arrow, footer labels.
//
//   const map = new Minimap({ parent: panel, size: 220 });
//   map.setData({ roads: [[[x, z], ...], ...], bounds: { minX, maxX, minZ, maxZ } });
//   layer.onScale((s) => map.setScale(s));
//   map.update(dt, x, z, headingDeg, viewM, playerColor);            // every frame (positional: no allocation)
//   map.update(dt, { x, z, headingDeg, viewM: 360, playerColor });   // or an options object (reuse yours) ...
//   map.view.x = x; ...; map.update(dt);                              // ... or mutate the built-in map.view
//   const m = map.addMarker({ x, z, color: '#3e9bff', radius: 4 });   // world-space markers (m.x / m.z mutable)
//   map.addMarker({ kind: 'car', x, z, yaw, color });                 // blips: 'dot' (default), 'car' (yaw: rad, 0
//   map.addMarker({ kind: 'goal', x, z, color });                     //   faces -Z), 'goal'; m.visible = false hides
//   map.setRoute([[x, z], ...]); map.setRoute(null);                  // route line above the roads, under the blips
//   map.setFoot(`View ${map.viewMeters} m`, 'N 000°');
// The look, all opt-in (without these options the map is the uniform `strokes` over `background`):
//   new Minimap({ frame: 'rounded' | 'circle',                        // map clipped to the frame, blips clamped to it
//     fills: { water, land, parks, buildings },                       // setData's land / parks / buildings rings
//            + paper, outline: with data.charted (a map's outline), the land outside it as paper, the outline stroked
//     classStrokes: { residential: [[12, casing], [6, c]], ..., motorway: [[24, casing], [18, c]], default: [...] } })
//   classStrokes picks by data.roadClasses (the class, then without '_link', then `default`; no entry: not drawn) and
//   draws layer by layer (every class's first stroke, then every second), classes in key order (the last on top).
//   A stroke's third entry, [on, off] (m), dashes it. data.roadWidths (m, one per road) widens every stroke of a
//   road by its own width (a stroke's metres are then what it adds: [[5, casing], [0, colour]]).
// World axes: +X east (right), -Z north (up). headingDeg is a compass bearing (clockwise from north: -yaw in degrees).
// Colours: without an explicit `accent` / `accentRgb` the map reads theme.accent / theme.accentRgb every frame,
// so setTheme() restyles an existing minimap too.
import { Widget } from './Widget.js';
import { injectStyle, theme } from './theme.js';
import { el } from './dom.js';

const CSS = `
.ui-minimap canvas{display:block;border-radius:16px}
.ui-minimap-foot{display:flex;justify-content:space-between;padding:6px 4px 0}
`;

export class Minimap extends Widget {
  /**
   * @param {object} [o]  size=220 (css px), background='#0d1117', accent, foot=true,
   *   strokes=[[14, casingColor], [8, roadColor]] (metres, colour) drawn in order, pad=60 (m), maxDim=2560, maxPpm=1.5,
   *   zoomRate=2.5 (1/s smoothing of the view width); the look (see the header): frame ('rounded' | 'circle'),
   *   frameColor, fills { water, land, parks, buildings, paper, outline }, classStrokes { [roadClass]: [[metres, colour], ...] },
   *   routeColor (default the accent)
   */
  constructor(o = {}) {
    super(o);
    injectStyle('ui-minimap', CSS);
    this.size = o.size ?? 220;
    this.background = o.background || '#0d1117';
    this._accent = o.accent || null;         // null: follow theme.accent (see the accent getter)
    this._accentRgb = o.accentRgb || null;
    /** Reusable view state for update(dt) without arguments. */
    this.view = { x: 0, z: 0, headingDeg: 0, viewM: 360, playerColor: null };
    this.strokes = o.strokes || [[14, 'rgba(120,132,150,.35)'], [8, 'rgba(196,204,216,.85)']];
    this.classStrokes = o.classStrokes || null;
    this.fills = o.fills || null;
    this.frame = o.frame || null;
    this.frameColor = o.frameColor || 'rgba(255,255,255,.22)';
    this.routeColor = o.routeColor || null;
    this.pad = o.pad ?? 60; this.maxDim = o.maxDim ?? 2560; this.maxPpm = o.maxPpm ?? 1.5;
    this.zoomRate = o.zoomRate ?? 2.5;
    this.zoom = 1;      // css px per metre (smoothed)
    this.map = null;    // { canvas, ppm, minX, minZ, maxX, maxZ }
    this.markers = [];
    this.route = null;
    this._haloRgb = ''; this._halo = '';        // cached per-frame strings (update allocates nothing)
    this._fontK = 0; this._font = '';
    const root = this.el = el('div', `ui-w ui-minimap${o.className ? ` ${o.className}` : ''}`);
    this.canvas = el('canvas', '', root);
    this.canvas.style.width = this.canvas.style.height = `${this.size}px`;
    if (this.frame) this.canvas.style.borderRadius = '0';
    this.ctx = this.canvas.getContext('2d');
    if (o.foot !== false) {
      const f = el('div', 'ui-minimap-foot', root);
      this.footLeft = el('span', 'ui-label ui-num', f, o.footLeft ?? '');
      this.footRight = el('span', 'ui-label ui-num', f, o.footRight ?? '');
    }
    this.setScale(1);
    this.mountTo(o.parent);
  }

  /** Backing-store resolution for the UI scale (css px stay `size`; device pixels follow dpr * scale). */
  setScale(s) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const px = Math.round(this.size * dpr * s);
    if (this.canvas.width !== px) { this.canvas.width = px; this.canvas.height = px; }
  }

  /**
   * data: { roads: [[ [x,z], ... ], ...], bounds?: {minX,maxX,minZ,maxZ}, roadClasses?: string[] (one per road),
   * roadWidths?: number[] (m, one per road, added to the strokes' widths),
   * land?, parks?, buildings?, charted? (the outline: the land outside it is drawn as fills.paper): [[ [x,z], ... ], ...]
   * rings } (null clears -> grid fallback). MapWorld.getMinimapData()
   * returns this shape. The polygons are drawn only with the `fills` option, the classes only with `classStrokes`.
   */
  setData(data) {
    if (!data || !data.roads) { this.map = null; return; }
    let b = data.bounds;
    if (!b) {
      b = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
      for (const r of data.roads) for (const p of r) {
        if (p[0] < b.minX) b.minX = p[0]; if (p[0] > b.maxX) b.maxX = p[0];
        if (p[1] < b.minZ) b.minZ = p[1]; if (p[1] > b.maxZ) b.maxZ = p[1];
      }
    }
    const pad = this.pad;
    const minX = b.minX - pad, minZ = b.minZ - pad;
    const wM = Math.max(1, b.maxX - b.minX + 2 * pad), hM = Math.max(1, b.maxZ - b.minZ + 2 * pad);
    const ppm = Math.min(this.maxPpm, this.maxDim / wM, this.maxDim / hM);
    const cw = Math.ceil(wM * ppm), ch = Math.ceil(hM * ppm);
    const c = document.createElement('canvas');
    c.width = cw; c.height = ch;
    const g = c.getContext('2d');
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const path = (lines, close) => {
      g.beginPath();
      for (const r of lines) {
        if (!r || r.length < (close ? 3 : 2)) continue;
        g.moveTo((r[0][0] - minX) * ppm, (r[0][1] - minZ) * ppm);
        for (let i = 1; i < r.length; i++) g.lineTo((r[i][0] - minX) * ppm, (r[i][1] - minZ) * ppm);
        if (close) g.closePath();
      }
    };
    const f = this.fills;
    if (f) {
      const land = data.land && data.land.length ? data.land : null;
      g.fillStyle = (land && f.water) || f.land || this.background;
      g.fillRect(0, 0, cw, ch);
      for (const [rings, color] of [[land, f.land], [data.parks, f.parks], [data.buildings, f.buildings]]) {
        if (!rings || !color) continue;
        g.fillStyle = color; path(rings, true); g.fill();
      }
      if (data.charted && f.paper) { // uncharted land: paper outside the outline (the water stays water)
        g.save();
        path(data.charted, true); g.rect(0, 0, cw, ch); g.clip('evenodd');
        if (land) { path(land, true); g.clip(); }
        g.fillStyle = f.paper; g.fillRect(0, 0, cw, ch);
        g.restore();
      }
    }
    const roadW = (m) => Math.max(1.2, m * ppm);
    const cs = this.classStrokes, cls = data.roadClasses, wd = data.roadWidths;
    // per group (a class, or every road): its roads by width (data.roadWidths, else 0), one path per width
    const byWidth = (map, r, i) => { const w = (wd && wd[i]) || 0, l = map.get(w); if (l) l.push(r); else map.set(w, [r]); };
    let groups = [[new Map(), this.strokes]];
    if (cs && cls) {
      const keys = Object.keys(cs);
      groups = keys.map((k) => [new Map(), cs[k]]);
      data.roads.forEach((r, i) => {
        const c0 = cls[i] || '';
        let k = keys.indexOf(c0);
        if (k < 0) k = keys.indexOf(c0.replace(/_link$/, ''));
        if (k < 0) k = keys.indexOf('default');
        if (k >= 0) byWidth(groups[k][0], r, i);
      });
    } else data.roads.forEach((r, i) => byWidth(groups[0][0], r, i));
    const layers = Math.max(...groups.map(([, st]) => (st ? st.length : 0)));
    for (let j = 0; j < layers; j++) {
      for (const [roads, st] of groups) {
        if (!st || !st[j]) continue;
        g.strokeStyle = st[j][1];
        g.setLineDash(st[j][2] ? st[j][2].map((d) => d * ppm) : []);
        for (const [w, rs] of roads) {
          g.lineWidth = roadW(st[j][0] + w);
          path(rs, false);
          g.stroke();
        }
      }
    }
    if (data.charted && f && f.outline) { g.strokeStyle = f.outline; g.lineWidth = roadW(4); g.setLineDash([]); path(data.charted, true); g.stroke(); }
    this.map = { canvas: c, ppm, minX, minZ, maxX: minX + wM, maxZ: minZ + hM };
  }

  /**
   * A blip (world position; move it by writing its fields). kind 'car' is turned to `yaw` (rad, 0 faces -Z); clamp
   * (default true) holds it at the frame's edge when out of view, else it is not drawn there; visible=false hides it.
   * @param {{ x?: number, z?: number, color?: string, radius?: number, kind?: 'dot'|'car'|'goal', yaw?: number, clamp?: boolean, visible?: boolean }} [m]
   */
  addMarker(m) { const mk = { x: 0, z: 0, color: '#fff', radius: 3.5, kind: 'dot', yaw: 0, visible: true, ...m }; this.markers.push(mk); return mk; }
  removeMarker(m) { const i = this.markers.indexOf(m); if (i >= 0) this.markers.splice(i, 1); }
  clearMarkers() { this.markers.length = 0; }

  /**
   * Route polyline (world), drawn above the roads and under the blips; null clears it.
   * @param {number[][] | null} points  [[x, z], ...]
   */
  setRoute(points) { this.route = points && points.length > 1 ? points : null; }

  /** Ring / player accent: the explicit colour, else the live theme value. Assign to pin a colour. */
  get accent() { return this._accent || theme.accent; }
  set accent(v) { this._accent = v || null; }
  get accentRgb() { return this._accentRgb || theme.accentRgb; }
  set accentRgb(v) { this._accentRgb = v || null; }

  /** Width of the current view in metres. */
  get viewMeters() { return this.size / Math.max(1e-3, this.zoom); }

  setFoot(left, right) {
    if (this.footLeft && left != null) this.setText('fl', this.footLeft, left);
    if (this.footRight && right != null) this.setText('fr', this.footRight, right);
  }

  /** The frame's outline as the current path (device px). */
  _framePath(ctx, W, H, k) {
    ctx.beginPath();
    if (this.frame === 'circle') { ctx.arc(W / 2, H / 2, W / 2 - k, 0, Math.PI * 2); return; }
    const r = 0.12 * W, a = k, b = W - k, c = H - k;
    ctx.moveTo(a + r, a);
    ctx.arcTo(b, a, b, c, r); ctx.arcTo(b, c, a, c, r); ctx.arcTo(a, c, a, a, r); ctx.arcTo(a, a, b, a, r);
    ctx.closePath();
  }

  /**
   * Draw one frame. Either positional update(dt, x, z, headingDeg, viewM, playerColor), an options object
   * update(dt, { x, z, headingDeg, viewM, playerColor }), or update(dt) with `this.view`. headingDeg: compass bearing
   * (clockwise from north); viewM: target view width (m, smoothed); playerColor defaults to the accent.
   * @param {number} dt
   * @param {number | { x?: number, z?: number, headingDeg?: number, viewM?: number, playerColor?: string | null }} [a]  x, or the options
   * @param {number} [z]
   * @param {number} [headingDeg]
   * @param {number} [viewM]
   * @param {string} [playerColor]
   */
  update(dt, a, z, headingDeg, viewM, playerColor) {
    let x;
    if (typeof a === 'number') x = a;
    else {
      const o = a && typeof a === 'object' ? a : this.view;
      x = o.x; z = o.z; headingDeg = o.headingDeg; viewM = o.viewM; playerColor = o.playerColor;
    }
    x = x ?? 0; z = z ?? 0; headingDeg = headingDeg ?? 0; viewM = viewM ?? 360; playerColor = playerColor || this.accent;
    const cvs = this.canvas, ctx = this.ctx, SIZE = this.size;
    const W = cvs.width, H = cvs.height;
    const k = W / SIZE; // device px per css px
    const zTarget = SIZE / viewM; // css px per metre
    this.zoom += (zTarget - this.zoom) * (1 - Math.exp(-this.zoomRate * dt));
    const zoom = this.zoom * k; // device px per metre

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const framed = !!this.frame;
    if (framed) { ctx.clearRect(0, 0, W, H); ctx.save(); this._framePath(ctx, W, H, k); ctx.clip(); }
    ctx.fillStyle = this.background;
    ctx.fillRect(0, 0, W, H);

    const cx = W / 2, cy = H / 2;
    const theta = -headingDeg * Math.PI / 180; // rotate world so heading points up
    const px = x, pz = z;
    const c = Math.cos(theta), s = Math.sin(theta);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(theta);
    if (this.map) {
      const m = this.map;
      const sc = zoom / m.ppm;
      ctx.scale(sc, sc);
      ctx.translate(-(px - m.minX) * m.ppm, -(pz - m.minZ) * m.ppm);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(m.canvas, 0, 0);
    } else {
      // no data: faint 100 m grid so motion is still visible
      ctx.strokeStyle = 'rgba(255,255,255,.07)';
      ctx.lineWidth = 1;
      const step = 100 * zoom;
      const half = Math.hypot(W, H) / 2 + step;
      const ox = -((px * zoom) % step), oz = -((pz * zoom) % step);
      ctx.beginPath();
      for (let gx = -half; gx <= half; gx += step) { ctx.moveTo(gx + ox, -half); ctx.lineTo(gx + ox, half); }
      for (let gz = -half; gz <= half; gz += step) { ctx.moveTo(-half, gz + oz); ctx.lineTo(half, gz + oz); }
      ctx.stroke();
    }
    ctx.restore();

    // route (screen space: rotate each point as the markers)
    const rt = this.route;
    if (rt) {
      ctx.beginPath();
      for (let i = 0; i < rt.length; i++) {
        const wx = (rt[i][0] - px) * zoom, wz = (rt[i][1] - pz) * zoom;
        const sx = cx + wx * c - wz * s, sy = cy + wx * s + wz * c;
        if (i) ctx.lineTo(sx, sy); else ctx.moveTo(sx, sy);
      }
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 7 * k; ctx.stroke();
      ctx.strokeStyle = this.routeColor || this.accent; ctx.lineWidth = 4 * k; ctx.stroke();
    }

    // vignette ring
    const R = Math.min(W, H) / 2 - 10 * k;
    ctx.strokeStyle = 'rgba(255,255,255,.08)';
    ctx.lineWidth = 1 * k;
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.5, 0, Math.PI * 2); ctx.stroke();

    // the edge blips are clamped to: a circle of radius R, or for 'rounded' a squircle, |x|^4 + |y|^4 = R^4
    // (inline, not a helper: a call that is not inlined boxes its double arguments, an allocation per blip)
    const sq = this.frame === 'rounded';

    // north indicator on the ring (or the frame's edge)
    const na = -Math.PI / 2 + theta, ux = Math.cos(na), uy = Math.sin(na);
    const un = sq ? Math.sqrt(Math.sqrt(ux * ux * ux * ux + uy * uy * uy * uy)) : 1;
    const nx = cx + ux * R / un, ny = cy + uy * R / un;
    ctx.fillStyle = 'rgba(13,17,23,.85)';
    ctx.beginPath(); ctx.arc(nx, ny, 9 * k, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = this.accent; ctx.lineWidth = 1.2 * k; ctx.stroke();
    ctx.fillStyle = '#fff';
    if (this._fontK !== k) { this._fontK = k; this._font = `600 ${10 * k}px -apple-system, system-ui, sans-serif`; }
    ctx.font = this._font;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('N', nx, ny + 0.5 * k);

    // markers (world positions, rotated with the map; clamped to the ring / frame)
    const lim = W / 2 + 12 * k;
    for (let i = 0; i < this.markers.length; i++) {
      const mk = this.markers[i];
      if (mk.visible === false) continue;
      const wx = (mk.x - px) * zoom, wz = (mk.z - pz) * zoom;
      let sx = wx * c - wz * s, sy = wx * s + wz * c;
      if (mk.clamp !== false) {
        const d = sq ? Math.sqrt(Math.sqrt(sx * sx * sx * sx + sy * sy * sy * sy)) : Math.sqrt(sx * sx + sy * sy);
        if (d > R) { sx *= R / d; sy *= R / d; }
      } else if (sx > lim || sx < -lim || sy > lim || sy < -lim) continue;
      const r = mk.radius * k;
      ctx.fillStyle = mk.color;
      if (mk.kind === 'car') {
        const yw = mk.yaw || 0, fx = -Math.sin(yw), fz = -Math.cos(yw);
        ctx.save();
        ctx.translate(cx + sx, cy + sy);
        ctx.rotate(Math.atan2(fx * c - fz * s, -(fx * s + fz * c)));
        ctx.fillRect(-r * 0.6, -r, r * 1.2, r * 2);
        ctx.restore();
      } else if (mk.kind === 'goal') {
        ctx.beginPath(); ctx.arc(cx + sx, cy + sy, r * 1.7, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 4 * k; ctx.stroke();
        ctx.strokeStyle = mk.color; ctx.lineWidth = 2 * k; ctx.stroke();
        ctx.beginPath(); ctx.arc(cx + sx, cy + sy, r * 0.8, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.beginPath(); ctx.arc(cx + sx, cy + sy, r, 0, Math.PI * 2); ctx.fill();
      }
    }

    if (framed) {
      ctx.restore();
      this._framePath(ctx, W, H, k);
      ctx.strokeStyle = this.frameColor; ctx.lineWidth = 2 * k; ctx.stroke();
    }

    // player marker (heading-up)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(k, k);
    const rgb = this.accentRgb;
    if (this._haloRgb !== rgb) { this._haloRgb = rgb; this._halo = `rgba(${rgb},.18)`; }
    ctx.fillStyle = this._halo;
    ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, -9); ctx.lineTo(6.5, 7); ctx.lineTo(0, 3.5); ctx.lineTo(-6.5, 7); ctx.closePath();
    ctx.fillStyle = playerColor;
    ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 4;
    ctx.fill();
    ctx.restore();
  }
}
