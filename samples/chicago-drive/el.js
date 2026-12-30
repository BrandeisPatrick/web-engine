// The "L": the Loop's elevated railway over Lake, Wabash, Van Buren and Wells and its branches, from the tracks in
// city.json `el` (tools/bake-lake-el.mjs: OpenStreetMap railway=subway on bridges, one polyline per track, bake frame).
// A small kit placed many times by code, as a shipped game would:
//   - the bents: riveted built-up columns at the kerb lines of the street the L runs over (its centreline and half
//     width from the road under the tracks; where none runs under, at the tracks' sides), a plate cross girder from
//     column to column. A bent stands every 15 m, never in a cross street's carriageway, a junction or the river.
//   - per track two plate girders, the tie deck and two rails (not on phones), along the polyline.
// Where the map takes a line down to the ground (`e`), the track comes down at 5 %, between low walls for its last metres;
// a line in an expressway's median (`g`) runs on ballast on its floor. Outside the Loop the stations stand too
// (`platforms`, `stations`): platforms with canopies, railings, name signs and a stair to the street.
// The city holds about 100 km of track, so it is built in CELL m squares as the camera comes within REACH m and let go
// of past it: per square one merged mesh, the columns as instances of one, dark painted steel with a canvas rivet /
// stiffener map (normal and roughness, metre UVs). What was measured at load is only the bents' places. The deck sits at
// a fixed height over the street (rails 6.6 m up, 4 m clear under the cross girders), raised where a road deck below
// climbs (the Wells Street bridge under the North Side line), and casts the striped shade the L is known for.
// Colliders: a box per column (kind 'el'), which is where a car can hit the L; the deck is out of reach.
//
//   const el = buildEl({ world, physics, scene, renderer }); // -> { group, bents, stats, update(x, z), dispose() }
import * as THREE from 'three';
import { roadStyle } from '@vibe/engine/world';

const RAIL_TOP = 6.6, GIRDER = 1.25, BENT_STEP = 15, COL = [0.56, 0.44]; // m
const CELL = 400, REACH = 1500, DESCENT = 0.05, GRID = 24; // m; the grade of a track coming down; the segment grid's cells
const LOOP = [-800, -1100, 1500, 1750]; // the Loop's box (bake frame): its stations are not built

/** Dark steel with rivet rows and stiffeners: a height map drawn once, turned into a normal map and a roughness map. */
function steelMaps(renderer) {
  const W = 256, H = 128, c = document.createElement('canvas'); c.width = W; c.height = H; // 2 m x 1 m of plate
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  const rivet = (x, y) => { const r = g.createRadialGradient(x, y, 0, x, y, 3.2); r.addColorStop(0, '#fff'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(x - 4, y - 4, 8, 8); };
  g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, W, 14); g.fillRect(0, H - 14, W, 14); // flange angles
  for (const sx of [0, W / 2]) { g.fillStyle = '#8a8a8a'; g.fillRect(sx + 2, 0, 12, H); for (let y = 22; y < H - 18; y += 12) rivet(sx + 8, y); } // stiffeners every metre
  for (let x = 4; x < W; x += 10) { rivet(x, 7); rivet(x, H - 7); } // flange rivet rows
  const src = g.getImageData(0, 0, W, H).data, nrm = new Uint8Array(W * H * 4), rough = new Uint8Array(W * H * 4);
  const h = (x, y) => src[(((y + H) % H) * W + ((x + W) % W)) * 4] / 255;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = (h(x + 1, y) - h(x - 1, y)) * 2.2, dy = (h(x, y + 1) - h(x, y - 1)) * 2.2, l = Math.hypot(dx, dy, 1), i = (y * W + x) * 4;
    nrm[i] = (-dx / l * 0.5 + 0.5) * 255; nrm[i + 1] = (dy / l * 0.5 + 0.5) * 255; nrm[i + 2] = (1 / l * 0.5 + 0.5) * 255; nrm[i + 3] = 255;
    const v = 150 - h(x, y) * 60 + ((x * 7 + y * 13) % 17); // rivet heads and angles a little worn (smoother)
    rough[i] = rough[i + 1] = rough[i + 2] = v; rough[i + 3] = 255;
  }
  const tex = (d) => { const t = new THREE.DataTexture(d, W, H); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; return t; };
  return { normalMap: tex(nrm), roughnessMap: tex(rough) };
}

/** Boxes into one buffer: a box from a centre, an axis frame and half sizes, UVs in metres (u along, v up / across). */
class BoxBuf {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; }
  // o: centre, ax / ay / az: unit axes, hx / hy / hz: half sizes along them, col: [r, g, b]
  box(o, ax, ay, az, hx, hy, hz, col) {
    const faces = [[ax, ay, az, hx, hy, hz], [[-ax[0], -ax[1], -ax[2]], ay, [-az[0], -az[1], -az[2]], hx, hy, hz], [az, ay, [-ax[0], -ax[1], -ax[2]], hz, hy, hx], [[-az[0], -az[1], -az[2]], ay, ax, hz, hy, hx], [ay, az, ax, hy, hz, hx], [[-ay[0], -ay[1], -ay[2]], [-az[0], -az[1], -az[2]], ax, hy, hz, hx]];
    // each face: normal n (with half size d), its in-plane axes u (half size a) and v (half size b)
    for (const [n, v, u, d, b, a] of faces) {
      const base = this.p.length / 3, c = cross(u, v), flip = c[0] * n[0] + c[1] * n[1] + c[2] * n[2] < 0;
      for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        for (let k = 0; k < 3; k++) this.p.push(o[k] + n[k] * d + u[k] * a * su + v[k] * b * sv);
        this.n.push(n[0], n[1], n[2]); this.uv.push(a * su * 0.5, b * sv); this.c.push(col[0], col[1], col[2]);
      }
      if (flip) this.i.push(base, base + 2, base + 1, base, base + 3, base + 2); else this.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i); g.computeBoundingSphere();
    return g;
  }
}

const STEEL = [1, 1, 1], RAIL = [1.7, 1.55, 1.4], TIES = [0.55, 0.5, 0.45], CAP = [0.82, 0.86, 0.84];
const CONCRETE = [3.2, 3.2, 3], BALLAST = [2, 1.9, 1.75], DECKING = [2.3, 2.15, 1.9], EDGE = [6, 4.6, 0.9], PANEL = [1.5, 1.6, 1.7], CANOPY = [2.1, 2.3, 2.2]; // over the steel's dark base colour
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

const mix = (a, b, t) => a + (b - a) * t;

/** Segments in a hash of GRID m cells: near(x, z, r, fn) calls fn(seg) for each that may lie within r m (some twice). */
class SegGrid {
  constructor() { this.cells = new Map(); this.n = 0; }
  add(s) {
    s.id = this.n++;
    const L = Math.hypot(s[2] - s[0], s[3] - s[1]), n = Math.max(1, Math.ceil(L / (GRID / 2))); let last = null;
    for (let k = 0; k <= n; k++) { const c = this.key(mix(s[0], s[2], k / n), mix(s[1], s[3], k / n)); if (c !== last) { (this.cells.get(c) || this.cells.set(c, []).get(c)).push(s); last = c; } }
  }
  key(x, z) { return Math.floor(x / GRID) * 100003 + Math.floor(z / GRID); }
  near(x, z, r, fn) { const m = Math.ceil(r / GRID); for (let i = -m; i <= m; i++) for (let k = -m; k <= m; k++) for (const s of this.cells.get(this.key(x + i * GRID, z + k * GRID)) || []) fn(s); }
}
const project = (s, x, z) => { const dx = s[2] - s[0], dz = s[3] - s[1], t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / (dx * dx + dz * dz || 1))); return [t, Math.hypot(s[0] + dx * t - x, s[1] + dz * t - z)]; };

/** The stations' names on one canvas, 4 x 16 cells: white on a deep blue, as street furniture. */
function nameAtlas(names) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024;
  const g = c.getContext('2d'); g.fillStyle = '#16324a'; g.fillRect(0, 0, 1024, 1024); g.fillStyle = '#f3f4f2'; g.textAlign = 'center'; g.textBaseline = 'middle';
  names.forEach((n, i) => { let px = 36; do { g.font = `600 ${px}px Helvetica, Arial, sans-serif`; px -= 2; } while (g.measureText(n).width > 236 && px > 14); g.fillText(n, 128 + (i % 4) * 256, 33 + Math.floor(i / 4) * 64); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export function buildEl({ world, physics, scene, renderer, colliders = true, rails = true, openTrack = null }) {
  const data = world.data, off = world.offset, UP = [0, 1, 0];
  // On the phone's train route spend the steel geometry on the open
  // ties overhead. The next several blocks stay ahead of the car.
  const reach = import.meta.env?.DEV && openTrack && !rails ? 800 : REACH;
  const cut = world.surface && world.surface.cut;
  // ---------------------------------------------------------------- the streets under it and the tracks, both hashed
  const segs = new SegGrid();
  for (const r of data.roads) {
    if (!r || !r.p || r.b) continue;
    const st = roadStyle(r); if (st.minor) continue;
    for (let i = 0; i < r.p.length - 1; i++) segs.add([r.p[i][0], r.p[i][1], r.p[i + 1][0], r.p[i + 1][1], st.hw]);
  }
  const under = (x, z) => Math.max(0, world.getGroundHeight(x, z));
  const floor = (x, z) => (cut && cut.inside(x, z) ? cut.floorAt(x, z) : world.net.gh(x, z));
  // per track its points every 10 m at most: s along it, the rails' height (smoothed over 30 m), how far to an end that goes down
  const tracks = [], lines = new SegGrid();
  for (const t of data.el) { // (world frame: MapData shifts `el` with the rest)
    const Q = [], at = [];
    let s = 0;
    for (let i = 0; i < t.p.length - 1; i++) {
      const [ax, az] = t.p[i], [bx, bz] = t.p[i + 1], L = Math.hypot(bx - ax, bz - az);
      if (L < 0.3) continue;
      const n = Math.ceil(L / 10);
      for (let k = Q.length ? 1 : 0; k <= n; k++) { Q.push([mix(ax, bx, k / n), mix(az, bz, k / n)]); at.push(s + (L * k) / n); }
      s += L;
    }
    if (Q.length < 2) continue;
    const T = { p: Q, s: at, m: !!t.m, g: !!t.g, y: null };
    T.f = Q.map(([x, z]) => floor(x, z)); // the ground or an expressway's floor under it (the plan is let go of after the load)
    const g = Q.map(([x, z], i) => (T.g ? T.f[i] + 0.45 : under(x, z)));
    T.y = Q.map(([x, z], i) => {
      if (T.g) return g[i];
      let h = 0; for (let j = 0; j < Q.length; j++) if (Math.abs(at[j] - at[i]) <= 30) h = Math.max(h, g[j]);
      const e = Math.min(t.e && t.e[0] ? at[i] : Infinity, t.e && t.e[1] ? s - at[i] : Infinity);
      return Math.min(h + RAIL_TOP, T.f[i] + 0.45 + Math.max(0, e - 6) * DESCENT);
    });
    for (let i = 1; i < Q.length; i++) { const q = [Q[i - 1][0], Q[i - 1][1], Q[i][0], Q[i][1]]; q.T = T; q.i = i; lines.add(q); }
    tracks.push(T);
  }
  // ---------------------------------------------------------------- the bents: centre, axis across the street, half span
  const bents = [], places = new Map(), pk = (x, z) => Math.floor(x / 8) * 100003 + Math.floor(z / 8);
  const taken = (x, z) => { for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) for (const b of places.get(pk(x + i * 8, z + k * 8)) || []) if (Math.hypot(b.x - x, b.z - z) < 7) return true; return false; };
  for (const T of tracks) {
    if (T.m || T.g) continue; // a movable span over the river, a track on the ground: no bents
    let next = BENT_STEP / 2;
    for (let i = 1; i < T.p.length; i++) {
      const [ax, az] = T.p[i - 1], [bx, bz] = T.p[i], L = T.s[i] - T.s[i - 1], dx = (bx - ax) / L, dz = (bz - az) / L;
      for (; next < T.s[i]; next += BENT_STEP) {
        const u = (next - T.s[i - 1]) / L, x = mix(ax, bx, u), z = mix(az, bz, u), y = mix(T.y[i - 1], T.y[i], u);
        if (y - under(x, z) < 4.2) continue; // coming down: a wall carries it
        // the street the L runs over: a road segment within 9 m running the same way
        let rs = null, rt = 0, rd = 9;
        segs.near(x, z, 9, (g) => { const gx = g[2] - g[0], gz = g[3] - g[1]; if (Math.abs(gx * dx + gz * dz) / (Math.hypot(gx, gz) || 1) <= 0.9) return; const [t, d] = project(g, x, z); if (d < rd) { rd = d; rs = g; rt = t; } });
        let cx, cz, hw, ux, uz;
        if (rs) {
          const gx = rs[2] - rs[0], gz = rs[3] - rs[1], gl = Math.hypot(gx, gz);
          cx = rs[0] + gx * rt; cz = rs[1] + gz * rt; hw = rs[4] + 0.45; ux = -gz / gl; uz = gx / gl;
        } else { // off the street: under the tracks side by side here, from the outer one to the outer one
          let lo = 0, hi = 0;
          lines.near(x, z, 9, (q) => { if (q.T === T || q.T.g) return; const [t, d] = project(q, x, z); if (d > 9 || d < 1 || Math.abs(mix(q.T.y[q.i - 1], q.T.y[q.i], t) - y) > 1) return; const w = (mix(q[0], q[2], t) - x) * -dz + (mix(q[1], q[3], t) - z) * dx; lo = Math.min(lo, w); hi = Math.max(hi, w); });
          const c = (lo + hi) / 2; cx = x - dz * c; cz = z + dx * c; hw = (hi - lo) / 2 + 2.1; ux = -dz; uz = dx;
        }
        if (taken(cx, cz)) continue; // the other track's bent
        const cols = [[cx - ux * hw, cz - uz * hw], [cx + ux * hw, cz + uz * hw]];
        if (!cols.every(([px, pz]) => world.isLand(px, pz) && !(cut && cut.inside(px, pz)))) continue;
        // never in a carriageway: a junction's cross street, or another road beside the one it stands over
        let hit = false;
        for (const [px, pz] of cols) segs.near(px, pz, 16, (g) => {
          if (hit) return;
          const gx = g[2] - g[0], gz = g[3] - g[1], same = Math.abs(gx * dx + gz * dz) / (Math.hypot(gx, gz) || 1) > 0.7;
          if (project(g, px, pz)[1] < g[4] + (same ? 0 : 1.2)) hit = true;
        });
        if (hit) continue;
        const b = { x: cx, z: cz, ux, uz, hw, y, cols };
        (places.get(pk(cx, cz)) || places.set(pk(cx, cz), []).get(pk(cx, cz))).push(b); bents.push(b);
      }
    }
  }
  if (colliders) for (const b of bents) for (const [px, pz] of b.cols) { const g = Math.max(0, world.getGroundHeight(px, pz)); physics.addStaticBox({ center: [px, g + 2, pz], size: [COL[0] + 0.1, 4, COL[0] + 0.1], kind: 'el' }); }
  // ---------------------------------------------------------------- the stations: a platform per map outline beside a track
  // (MapData leaves these two lists in the bake frame)
  const stations = (data.stations || []).filter((s) => s.m === 'subway').map((s) => ({ n: s.n, p: [s.p[0] - off.x, s.p[1] - off.z] })), names = [...new Set(stations.map((s) => s.n).filter(Boolean))].slice(0, 64), decks = [];
  for (const { m, p } of data.platforms || []) {
    if (m !== 'subway' || p.length < 3) continue;
    const P = { p: p.map(([x, z]) => [x - off.x, z - off.z]) };
    let a = null, al = 0; // the outline's longest side gives its axis
    P.p.forEach((q, i) => { const r = P.p[(i + 1) % P.p.length], l = Math.hypot(r[0] - q[0], r[1] - q[1]); if (l > al) { al = l; a = [(r[0] - q[0]) / l, (r[1] - q[1]) / l]; } });
    if (al < 40) continue;
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [x, z] of P.p) { const u = x * a[0] + z * a[1], v = -x * a[1] + z * a[0]; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const um = (u0 + u1) / 2, cx = um * a[0] - ((v0 + v1) / 2) * a[1], cz = um * a[1] + ((v0 + v1) / 2) * a[0], bx = cx + off.x, bz = cz + off.z;
    if (bx > LOOP[0] && bx < LOOP[2] && bz > LOOP[1] && bz < LOOP[3]) continue;
    // the tracks beside it: their height and sides; the platform's width ends 1.5 m from the nearest on each side
    let y = null, best = 14, lo = -6, hi = 6;
    lines.near(cx, cz, 14, (q) => {
      const l = Math.hypot(q[2] - q[0], q[3] - q[1]); if (Math.abs((q[2] - q[0]) * a[0] + (q[3] - q[1]) * a[1]) / l < 0.95) return;
      const [t, d] = project(q, cx, cz); if (d > 14) return;
      if (d < best) { best = d; y = mix(q.T.y[q.i - 1], q.T.y[q.i], t); }
      const v = -(mix(q[0], q[2], t) - cx) * a[1] + (mix(q[1], q[3], t) - cz) * a[0]; if (v > 0) hi = Math.min(hi, v - 1.55); else lo = Math.max(lo, v + 1.55);
    });
    if (y === null || best > 9) continue;
    const w = (v1 - v0) / 2, b0 = Math.max(lo, -w), b1 = Math.min(hi, w); if (b1 - b0 < 1.6) continue;
    let st = null, sd = 260; for (const s of stations) { const d = Math.hypot(s.p[0] - cx, s.p[1] - cz); if (d < sd) { sd = d; st = s; } }
    const c = (b0 + b1) / 2, px = cx - a[1] * c, pz = cz + a[0] * c;
    if (decks.some((o) => Math.hypot(o.x - px, o.z - pz) < 2.5)) continue;
    // open: the sides with a track beside them (no railing there)
    const deck = { x: px, z: pz, a, l: Math.min(150, u1 - u0) / 2, w: (b1 - b0) / 2, y: y + 0.95, open: [lo > -6, hi < 6], name: st ? names.indexOf(st.n) : -1, high: y - under(px, pz) > 4, stair: null };
    // the stair of a high platform: on its outer side along the street, where neither a road nor water is under it
    const out = [-1, 1].find((_, i) => !deck.open[i]);
    if (deck.high && out) {
      const v = out * (deck.w + 1), h = deck.y - under(px, pz), run = h / 0.62;
      for (const u of [0.3, -0.3, 0.7, -0.7].map((k) => k * deck.l)) {
        const bad = [0.1, 0.5, 1].some((t) => { const x = px + a[0] * (u + run * t) - a[1] * v, z = pz + a[1] * (u + run * t) + a[0] * v; let on = !world.isLand(x, z); segs.near(x, z, 14, (g) => { if (project(g, x, z)[1] < g[4] + 1.2) on = true; }); return on; });
        if (!bad) { deck.stair = { u, v, h, run }; break; }
      }
    }
    decks.push(deck);
  }
  segs.cells.clear(); lines.cells.clear(); // (every road's and track's segments: read at load only)
  if (colliders) for (const d of decks) if (!d.high) for (let s = -d.l + 2; s < d.l; s += 4) physics.addStaticBox({ center: [d.x + d.a[0] * s, d.y - 0.5, d.z + d.a[1] * s], size: [2, 1, 2], kind: 'el' });

  // ---------------------------------------------------------------- the squares: what stands in each
  const cells = new Map(), cellAt = (x, z) => { const i = Math.floor(x / CELL), k = Math.floor(z / CELL), key = `${i},${k}`; return cells.get(key) || cells.set(key, { x: (i + 0.5) * CELL, z: (k + 0.5) * CELL, runs: [], bents: [], decks: [], group: null }).get(key); };
  for (const T of tracks) for (let i = 1; i < T.p.length; i++) cellAt((T.p[i - 1][0] + T.p[i][0]) / 2, (T.p[i - 1][1] + T.p[i][1]) / 2).runs.push([T, i]);
  for (const b of bents) cellAt(b.x, b.z).bents.push(b);
  for (const d of decks) cellAt(d.x, d.z).decks.push(d);

  const { normalMap, roughnessMap } = steelMaps(renderer);
  const mat = new THREE.MeshStandardMaterial({ color: 0x2c332f, vertexColors: true, metalness: 0.55, roughness: 1, roughnessMap, normalMap, normalScale: new THREE.Vector2(0.9, 0.9) });
  mat.name = 'el-steel';
  const signMat = names.length ? new THREE.MeshStandardMaterial({ map: nameAtlas(names), roughness: 0.6, side: THREE.DoubleSide }) : null;
  if (signMat) signMat.name = 'el-names';
  // one column: a built-up box section, a base plate and a flared bracket under the girder, unit height (scaled)
  const C = new BoxBuf(), X = [1, 0, 0], Z = [0, 0, 1];
  C.box([0, 0.5, 0], X, UP, Z, COL[0] / 2, 0.5, COL[1] / 2, STEEL);
  C.box([0, 0.015, 0], X, UP, Z, 0.5, 0.015, 0.42, CAP); // base plate (scaled with the height: stays thin)
  C.box([0, 0.97, 0], X, UP, Z, 0.42, 0.03, 0.36, STEEL); // cap plate
  for (const s of [-1, 1]) C.box([0, 0.5, s * (COL[1] / 2 + 0.03)], X, UP, Z, COL[0] / 2 - 0.06, 0.5, 0.03, CAP); // lacing face plates
  const column = C.geometry(), group = new THREE.Group(); group.name = 'el';
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pos = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const stats = { tracks: tracks.length, km: +(tracks.reduce((a, T) => a + T.s.at(-1), 0) / 1000).toFixed(1), bents: bents.length, columns: bents.length * 2, platforms: decks.length, cells: cells.size, built: 0, tris: 0 };

  /** A platform: deck, fascia, tactile edge, canopy on posts, railing on its outer side, a stair down where it is high and clear. */
  const platform = (B, S, d) => {
    const al = [d.a[0], 0, d.a[1]], sd = [-d.a[1], 0, d.a[0]], at = (u, v, h) => [d.x + al[0] * u + sd[0] * v, d.y + h, d.z + al[2] * u + sd[2] * v], outer = [-1, 1].filter((_, i) => !d.open[i]);
    B.box(at(0, 0, -0.12), al, UP, sd, d.l, 0.12, d.w, DECKING);
    if (d.high) for (const v of [-0.6, 0.6]) B.box(at(0, d.w * v, -0.55), al, UP, sd, d.l, 0.32, 0.12, STEEL); else B.box(at(0, 0, -0.6), al, UP, sd, d.l, 0.4, d.w - 0.1, CONCRETE);
    for (const v of [-1, 1]) if (!outer.includes(v)) B.box(at(0, v * (d.w - 0.2), 0.012), al, UP, sd, d.l, 0.012, 0.2, EDGE);
    for (const v of outer) { B.box(at(0, v * (d.w - 0.05), 1.15), al, UP, sd, d.l, 0.04, 0.04, STEEL); B.box(at(0, v * (d.w - 0.05), 0.55), al, UP, sd, d.l, 0.45, 0.015, PANEL); }
    const cl = d.l * 0.55; // the canopy over the middle
    B.box(at(0, 0, 3.05), al, UP, sd, cl, 0.07, d.w + 0.25, CANOPY);
    const post = outer.length === 1 ? outer[0] * (d.w - 0.3) : 0;
    for (let u = -cl + 1; u <= cl; u += 7.5) { B.box(at(u, post, 1.5), al, UP, sd, 0.09, 1.5, 0.09, STEEL); B.box(at(u, 0, 2.9), al, UP, sd, 0.07, 0.09, d.w, STEEL); }
    if (d.name >= 0) for (const u of [-cl * 0.6, 0, cl * 0.6]) S.push([at(u + 1, post, 2.35), al, d.name]);
    if (!d.stair) return;
    const { u, v, h, run } = d.stair, L = Math.hypot(run, h), dir = [al[0] * run / L, -h / L, al[2] * run / L], nor = [al[0] * h / L, run / L, al[2] * h / L], c = at(u + run / 2, v, -h / 2);
    B.box(c, dir, nor, sd, L / 2, 0.14, 0.8, DECKING);
    for (const w of [-0.8, 0.8]) B.box([c[0] + sd[0] * w, c[1] + 1, c[2] + sd[2] * w], dir, nor, sd, L / 2, 0.45, 0.02, PANEL);
  };

  function build(c) {
    const B = new BoxBuf(), S = [], g = new THREE.Group();
    for (const [T, i] of c.runs) {
      const [ax, az] = T.p[i - 1], [bx, bz] = T.p[i], L = T.s[i] - T.s[i - 1], ya = T.y[i - 1], yb = T.y[i], l3 = Math.hypot(L, yb - ya);
      const along = [(bx - ax) / l3, (yb - ya) / l3, (bz - az) / l3], side = [-(bz - az) / L, 0, (bx - ax) / L], up = cross(side, along), l = l3 / 2 + 0.12;
      if (up[1] < 0) for (let k = 0; k < 3; k++) up[k] = -up[k];
      const x = (ax + bx) / 2, z = (az + bz) / 2, y = (ya + yb) / 2, low = T.g ? 0 : y - Math.max(0, (T.f[i - 1] + T.f[i]) / 2);
      if (T.g || low < 1) B.box([x, y - 0.36, z], along, up, side, l, 0.16, 1.7, BALLAST);
      else if (low < 4.2) B.box([x, y - 0.26 - low / 2, z], along, up, side, l, low / 2, 1.75, CONCRETE); // coming down: a wall
      else for (const o of [-0.78, 0.78]) B.box([x + side[0] * o, y - 0.38 - GIRDER / 2, z + side[2] * o], along, up, side, l, GIRDER / 2, 0.16, STEEL); // plate girders
      // Only the preview has a moving train. On its route leave gaps
      // between individual ties so the light shows through to the driver.
      if (import.meta.env?.DEV && openTrack && !T.g && low > 4 && openTrack.nearest({ x, z }).away < 9) {
        const ties = Math.max(1, Math.round(l3 / 1.3));
        for (let j = 0; j < ties; j++) {
          const d = l3 * ((j + .5) / ties - .5);
          B.box([x + d * along[0], y - .26 + d * along[1], z + d * along[2]], along, up, side, .16, .1, 1.35, TIES);
        }
      } else B.box([x, y - (T.g || low < 1 ? 0.2 : 0.26), z], along, up, side, l, T.g ? 0.05 : 0.1, 1.35, TIES); // tie deck
      if (rails) for (const o of [-0.72, 0.72]) B.box([x + side[0] * o, y - 0.08, z + side[2] * o], along, up, side, l, 0.08, 0.04, RAIL); // rails
    }
    for (const b of c.bents) { const across = [b.ux, 0, b.uz], top = b.y - 0.38 - GIRDER; B.box([b.x, top - 0.45, b.z], across, UP, cross(UP, across), b.hw + 0.35, 0.45, 0.24, STEEL); } // the cross girder under the deck girders
    for (const d of c.decks) platform(B, S, d);
    const deck = new THREE.Mesh(B.geometry(), mat); deck.name = 'el-deck';
    world.inSight?.(deck, { size: 30 }); // (drawn by its parts in sight)
    const list = [deck];
    if (c.bents.length) {
      const columns = new THREE.InstancedMesh(column, mat, c.bents.length * 2); columns.name = 'el-columns';
      c.bents.forEach((b, i) => b.cols.forEach(([px, pz], j) => { const y0 = Math.max(0, world.getGroundHeight(px, pz)); columns.setMatrixAt(2 * i + j, m.compose(pos.set(px, y0, pz), q.setFromAxisAngle(Y, Math.atan2(b.ux, b.uz)), sc.set(1, b.y - 0.38 - GIRDER - 0.9 - y0, 1))); }));
      columns.computeBoundingSphere(); list.push(columns);
    }
    if (S.length) {
      const P = [], U = [], N = [], I = [];
      for (const [o, a, n] of S) { const k = P.length / 3, u = (n % 4) / 4, v = 1 - Math.floor(n / 4) / 16; for (const [s, h] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(o[0] + a[0] * s * 1.3, o[1] + h * 0.32, o[2] + a[2] * s * 1.3); N.push(-a[2], 0, a[0]); U.push(u + (s + 1) / 8, v - (1 - h) / 32); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); }
      const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); G.setIndex(I);
      const sign = new THREE.Mesh(G, signMat); sign.name = 'el-names'; list.push(sign);
    }
    for (const o of list) { o.castShadow = o.name !== 'el-names'; o.receiveShadow = true; o.matrixAutoUpdate = false; o.updateMatrix(); g.add(o); }
    c.tris = B.i.length / 3 + (C.i.length / 3) * c.bents.length * 2; c.group = g; group.add(g); stats.built++; stats.tris += c.tris;
  }
  const drop = (c) => { for (const o of c.group.children) { if (o.name === 'el-columns') o.dispose(); else o.geometry.dispose(); } group.remove(c.group); c.group = null; stats.built--; stats.tris -= c.tris; };
  let lx = Infinity, lz = Infinity;
  const queue = [];
  /** Build the squares within reach of (x, z), nearest first: all of them after a jump, at most one a frame on the way. */
  const update = (x, z) => {
    const jump = Math.hypot(x - lx, z - lz) > 300;
    if (Math.hypot(x - lx, z - lz) > 40) {
      lx = x; lz = z; queue.length = 0;
      for (const c of cells.values()) { const d = Math.hypot(c.x - x, c.z - z); if (d < reach) { if (!c.group) queue.push([d, c]); } else if (c.group && d > reach + CELL) drop(c); }
      queue.sort((a, b) => b[0] - a[0]);
    }
    for (let n = jump ? Infinity : 1; n > 0 && queue.length; n--) build(queue.pop()[1]);
  };
  scene.add(group);
  return { group, bents, platforms: decks, stats, update, dispose() { for (const c of cells.values()) if (c.group) drop(c); scene.remove(group); column.dispose(); mat.dispose(); normalMap.dispose(); roughnessMap.dispose(); if (signMat) { signMat.map.dispose(); signMat.dispose(); } } };
}
