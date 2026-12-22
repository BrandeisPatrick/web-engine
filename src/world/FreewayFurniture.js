// FreewayFurniture: the small things that make a freeway an interstate (docs/WORLD_STANDARD.md 5.12, figures in
// standard.js INTERSTATE.gear), placed by Roadside.planRoadside for a map with FreewayBeds. Its pieces are built here
// from boxes on the freeway kit's own sheet (its plain swatches), so they join the kit's batches: no draw call more.
//   marker-mile        a green reference marker every half mile, behind the right barrier
//   call-box           a yellow motorist-aid box with its small blue sign
//   drain-inlet        a grate in a concrete frame at the foot of the barriers
//   barrier-reflector  a reflector on a barrier's top (lit at night as the kit's delineators are)
//   glare-screen       a 3 m module of blades on a median barrier, against the headlights of the other carriageway
//   median-footing     the wall under a median barrier between carriageways at two heights, down into the floor
//   hov-sign           a car pool lane's sign over the median barrier (the map's `hov`; the road shader paints the lane)
//   high-mast          a 30 m galvanised pole with a ring of eight floodlights, in the wide medians and interchange wedges
//   gantry-message     a variable message sign on a full gantry: plain travel times and warnings, no names
// A phone (thin) gets the markers, the masts, the car pool lanes and the message signs alone.
import * as THREE from 'three';
import { shrinkText } from './SignText.js';
import { INTERSTATE, BRIDGE } from './standard.js';
import { RBIT } from './RoadNetwork.js';

const G = INTERSTATE.gear, TOP = 0.813; // m: the kit's median barrier
// the kit sheet's swatches: a texel of a plain one, or a box of the grate's or the weathered concrete's [u0, v0, u1, v1] (sheet px of 1024)
const SW = { black: [660, 900], white: [735, 900], yellow: [805, 900], steel: [300, 556], concrete: [300, 110], glowAmber: [1001, 989], grate: [201, 815, 329, 1007], cast: [4, 217, 1020, 280] };
const yawOf = (dx, dz) => Math.atan2(-dx, -dz);

/** Boxes and plates with the sheet's uvs -> a kit geometry. */
class Maker {
  constructor() { this.p = []; this.n = []; this.u = []; this.g = []; this.i = []; }
  quad(a, b, c, d, n, sw, glow = 0) {
    const s = SW[sw], k = this.p.length / 3, U = s.length === 4 ? [[s[0], s[3]], [s[2], s[3]], [s[2], s[1]], [s[0], s[1]]] : [s, s, s, s];
    [a, b, c, d].forEach((q, j) => { this.p.push(...q); this.n.push(...n); this.u.push(U[j][0] / 1024, U[j][1] / 1024); this.g.push(glow); });
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  /** A box from (x0, y0, z0) to (x1, y1, z1), without its faces in `skip` ('-y', ...). */
  box(x0, y0, z0, x1, y1, z1, sw, skip = ['-y']) {
    const F = { '+z': [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]], '-z': [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]],
      '+x': [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]], '-x': [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]],
      '+y': [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]], '-y': [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]] };
    for (const k in F) if (!skip.includes(k)) this.quad(F[k][0], F[k][1], F[k][2], F[k][3], F[k][4], sw);
    return this;
  }
  /** A round upright of n sides from radius r0 at y0 to r1 at y1, (x, z) its middle. */
  tube(n, x, z, r0, y0, r1, y1, sw, cap = false) {
    const at = (j, r, y) => [x + Math.cos(6.2832 * j / n) * r, y, z + Math.sin(6.2832 * j / n) * r];
    for (let j = 0; j < n; j++) {
      const a = 6.2832 * (j + 0.5) / n;
      this.quad(at(j + 1, r0, y0), at(j, r0, y0), at(j, r1, y1), at(j + 1, r1, y1), [Math.cos(a), 0, Math.sin(a)], sw);
      if (cap && j < n - 2 && j % 2 === 0) this.quad(at(0, r1, y1), at(j + 3 > n ? 0 : j + 3, r1, y1), at(j + 2, r1, y1), at(j + 1, r1, y1), [0, 1, 0], sw);
    }
    return this;
  }
  get geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('aGlow', new THREE.Float32BufferAttribute(this.g, 1));
    return g.setIndex(this.i);
  }
}
/**
 * The chain link on the ramps' parapets where a ramp passes over another road: runs [[x, z, y of the parapet's top]]
 * along the parapet's middle, walked with the road on the left (WallKit.js draws them with its own fence, `fences`).
 * None where the parapet is open to a gore or another deck joins.
 */
export function rampFences(net, chains) {
  const F = G.fence, [bw, bh] = BRIDGE.barrier, out = [];
  for (const ch of chains) if (ch.link) for (const side of [-1, 1]) {
    const n = ch.n, on = new Uint8Array(n), ok = new Array(n).fill(null), open = side > 0 ? ch.openR : ch.openL;
    for (let i = 0; i < n; i++) {
      if (!(ch.dk[i] > F.over)) continue;
      const nx = -ch.dz[i] * side, nz = ch.dx[i] * side, e = side > 0 ? ch.eR[i] : ch.eL[i], x = ch.x[i] + nx * (e + bw / 2), z = ch.z[i] + nz * (e + bw / 2); let y = NaN, joins = !!open[i], under = false;
      net.deckHash.forEachNear(x - nx * 0.6, z - nz * 0.6, 0.6, (sg, t) => { if (sg.road === ch.R[i]) y = sg.ha + (sg.hb - sg.ha) * t; });
      if (!(y === y)) continue;
      net.deckHash.forEachNear(x + nx * 0.8, z + nz * 0.8, 0, (sg, t) => { const h = sg.ha + (sg.hb - sg.ha) * t; if (sg.road !== ch.R[i] && Math.abs(h - y) < 1.5) joins = true; });
      const see = (sg) => { if (sg.road && sg.road !== ch.R[i] && !sg.road.st.minor) under = true; };
      net.segHash.forEachNear(x, z, 0.5, see);
      net.deckHash.forEachNear(x, z, 0.5, (sg, t) => { if (sg.ha + (sg.hb - sg.ha) * t < y - F.over) see(sg); });
      if (!joins) ok[i] = [x, z, y + bh];
      if (under) for (let j = Math.max(0, i - F.past); j <= Math.min(n - 1, i + F.past); j++) on[j] = 1;
    }
    let P = [];
    const end = () => { if (P.length > F.least) { const Q = P.filter((_, k) => k % 3 === 0 && k + 2 < P.length); Q.push(P[P.length - 1]); out.push(side > 0 ? Q : Q.reverse()); } P = []; };
    for (let i = 0; i < n; i++) if (on[i] && ok[i]) P.push(ok[i]); else end();
    end();
  }
  return out;
}

/** A sign's face plate, x across, facing +Z, its uv 0..1 with the top at v = 0 (the kit's). */
function plate(w, y0, y1, z) {
  const g = new THREE.BufferGeometry(), x = w / 2;
  g.setAttribute('position', new THREE.Float32BufferAttribute([-x, y0, z, x, y0, z, x, y1, z, -x, y1, z], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
  return g.setIndex([0, 1, 2, 0, 2, 3]);
}

let made = null;
/** The furniture as kit pieces: { name: { meta, geo: [near, mid, far], face } }. */
export function furniture() {
  if (made) return made;
  const one = (meta, geo, far = null, face = null, mid = geo) => ({ meta, geo: [geo, mid, far], face });
  const post = (h, r = 0.035) => new Maker().box(-r, 0, -r * 0.6, r, h, r * 0.6, 'steel');
  const mile = post(1.95).box(-0.17, 1.2, 0.02, 0.17, 1.96, 0.035, 'steel', ['+z', '-y']);
  const call = post(2.5, 0.05).box(-0.17, 1.15, 0.04, 0.17, 1.62, 0.28, 'yellow', []).box(-0.11, 1.28, 0.28, 0.11, 1.5, 0.3, 'black', ['-z']).box(-0.24, 1.86, 0.03, 0.24, 2.34, 0.045, 'steel', ['+z', '-y'])
    .box(-0.22, 2.5, -0.16, 0.22, 2.53, 0.16, 'black', []);
  const inlet = new Maker(); inlet.quad([-0.38, 0.014, 0.6], [0.38, 0.014, 0.6], [0.38, 0.014, -0.6], [-0.38, 0.014, -0.6], [0, 1, 0], 'concrete', -1);
  inlet.quad([-0.27, 0.022, 0.46], [0.27, 0.022, 0.46], [0.27, 0.022, -0.46], [-0.27, 0.022, -0.46], [0, 1, 0], 'grate', -1.4);
  const refl = new Maker().box(-0.05, 0, -0.012, 0.05, 0.13, 0.012, 'black', ['-y', '+z', '-z']);
  refl.quad([-0.05, 0.02, 0.012], [0.05, 0.02, 0.012], [0.05, 0.13, 0.012], [-0.05, 0.13, 0.012], [0, 0, 1], 'glowAmber', 1);
  refl.quad([0.05, 0.02, -0.012], [-0.05, 0.02, -0.012], [-0.05, 0.13, -0.012], [0.05, 0.13, -0.012], [0, 0, -1], 'glowAmber', 1);
  const glare = new Maker(), blades = 5; // (on the barrier's top: a rail and its blades, turned across the road)
  glare.box(-0.05, 0, -3, 0.05, 0.05, 0, 'white', ['-y', '+z', '-z']);
  const glareFar = new Maker(); // (farther off the blades' two broad faces: their 4 cm edges and the rail are under a pixel)
  for (let k = 0; k < blades; k++) {
    const z = -3 * (k + 0.5) / blades;
    glare.box(-0.1, 0.05, z - 0.02, 0.1, G.glare.h, z + 0.02, 'white', ['-y']); glareFar.box(-0.1, 0.02, z - 0.02, 0.1, G.glare.h, z + 0.02, 'white', ['-x', '+x', '-y', '+y']);
  }
  const footing = new Maker(), lifts = [0.05, -0.65, -1.5, -G.median.deep]; // (cast in lifts, the barrier's own concrete)
  for (let k = 0; k < 3; k++) footing.box(-0.3, lifts[k + 1], -3, 0.3, lifts[k], 0, 'cast', k ? ['-y', '+y'] : ['-y']);
  const hov = post(2.3, 0.04).box(-0.38, 1.1, 0.03, 0.38, 2.3, 0.045, 'steel', ['+z', '-y']);
  // the mast: its foot, three tapered sections, the ring on its arms, eight heads with their glass below; far: a square pole and the heads as one lit ring
  const H = G.mast.h, y = H - 1, mast = new Maker().tube(10, 0, 0, 0.5, -1.2, 0.5, 0.42, 'concrete', true).tube(10, 0, 0, 0.42, 0.42, 0.42, 0.47, 'steel', true), tall = new Maker().tube(4, 0, 0, 0.34, -1, 0.13, H, 'steel');
  for (const [a, b, r, q] of [[0.47, 11, 0.31, 0.24], [11, 21, 0.225, 0.17], [21, H, 0.155, 0.1]]) mast.tube(10, 0, 0, r, a, q, b, 'steel');
  mast.tube(8, 0, 0, 0.26, y - 0.1, 0.26, y + 0.5, 'steel', true).tube(8, 0, 0, 1.02, y, 1.02, y + 0.09, 'steel').tube(8, 0, 0, 0.12, H, 0.04, H + 0.9, 'steel');
  for (let j = 0; j < 8; j++) {
    const a = 6.2832 * j / 8, c = Math.cos(a), s = Math.sin(a), P = (u, v, h) => [c * u - s * v, h, s * u + c * v]; // u out, v across
    const slab = (u0, u1, v, h0, h1, sw, glow = 0) => {
      mast.quad(P(u0, v, h1), P(u1, v, h1), P(u1, -v, h1), P(u0, -v, h1), [0, 1, 0], sw, glow); mast.quad(P(u0, -v, h0), P(u1, -v, h0), P(u1, v, h0), P(u0, v, h0), [0, -1, 0], sw, glow);
      mast.quad(P(u1, v, h0), P(u1, -v, h0), P(u1, -v, h1), P(u1, v, h1), [c, 0, s], sw, glow);
      mast.quad(P(u0, v, h0), P(u1, v, h0), P(u1, v, h1), P(u0, v, h1), [-s, 0, c], sw, glow); mast.quad(P(u1, -v, h0), P(u0, -v, h0), P(u0, -v, h1), P(u1, -v, h1), [s, 0, -c], sw, glow);
    };
    slab(0.2, 1.05, 0.03, y + 0.01, y + 0.07, 'steel'); slab(1.02, 1.62, 0.2, y + 0.03, y + 0.24, 'steel'); slab(1.08, 1.56, 0.15, y - 0.05, y + 0.03, 'white', 2);
  }
  for (const e of [0, 1]) tall.box(-1.5 + 0.44 * e, y - 0.04, -1.06 - 0.44 * e, 1.5 - 0.44 * e, y + 0.04, 1.06 + 0.44 * e, 'white', e ? ['+y'] : ['+y', '-y']);
  tall.g.fill(2, 16); tall.box(-1.4, y + 0.04, -1.4, 1.4, y + 0.22, 1.4, 'steel', []);
  const V = G.message, c = new Maker(), y0 = 5.55, y1 = y0 + V.h, x1 = V.w / 2; // the cabinet in front of the truss, a walkway under it
  c.box(-x1, y0, 0.66, x1, y1, 1.42, 'black', ['+z']);
  for (const [a, b, d, e] of [[-x1, x1, y0, y0 + 0.14], [-x1, x1, y1 - 0.14, y1], [-x1, -x1 + 0.14, y0 + 0.14, y1 - 0.14], [x1 - 0.14, x1, y0 + 0.14, y1 - 0.14]]) c.quad([a, d, 1.42], [b, d, 1.42], [b, e, 1.42], [a, e, 1.42], [0, 0, 1], 'black');
  c.box(-x1, y0 - 0.16, 0.66, x1, y0 - 0.06, 1.95, 'steel', []);
  made = {
    'marker-mile': one({ H: 1.96, W: 0.34 }, mile.geo, null, plate(0.32, 1.21, 1.95, 0.037)),
    'call-box': one({ H: 2.53 }, call.geo, null, plate(0.46, 1.87, 2.33, 0.047)),
    'drain-inlet': one({ H: 0.022 }, inlet.geo),
    'barrier-reflector': one({ H: 0.13 }, refl.geo),
    'glare-screen': one({ L: 3, H: G.glare.h }, glare.geo, glareFar.geo, null, glareFar.geo),
    'median-footing': one({ L: 3, H: G.median.deep }, footing.geo),
    'hov-sign': one({ H: 2.3 }, hov.geo, null, plate(0.74, 1.12, 2.28, 0.047)),
    'high-mast': one({ H: H + 0.9 }, mast.geo, tall.geo),
    'gantry-message': one({ W: V.w, H: y1 }, c.geo, c.geo, plate(V.w - 0.28, y0 + 0.14, y1 - 0.14, 1.41)),
  };
  return made;
}

/** Whether a chain runs the way miles are counted: north or east 1, else -1 (bake frame: z south). */
const compassUp = (ch) => { const x = ch.x[ch.n - 1] - ch.x[0], z = ch.z[ch.n - 1] - ch.z[0]; return (Math.abs(z) > Math.abs(x) ? -z : x) > 0 ? 1 : -1; };

const MESSAGES = [['TRAVEL TIME TO', 'DOWNTOWN    6 MIN', 'AIRPORT    14 MIN'], ['SLOW TRAFFIC AHEAD', 'PREPARE TO STOP'], ['TRAVEL TIME TO', 'NEXT EXIT    2 MIN', 'DOWNTOWN    5 MIN'], ['BUCKLE UP', 'EVERY TRIP  EVERY TIME']];

/** Paint one of these pieces' faces (Roadside's atlas). -> whether the kind was one of them */
export function drawInterstate(ctx, kind, a, b, w, h) {
  if (kind === 'mile') {
    ctx.fillStyle = '#0b6b3c'; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = '#f4f4f0'; ctx.lineWidth = Math.max(2, w * 0.05); ctx.strokeRect(w * 0.06, w * 0.06, w * 0.88, h - w * 0.12);
    ctx.fillStyle = '#f4f4f0'; const [m, t] = a.split('.');
    shrinkText(ctx, 'MILE', w / 2, h * 0.17, w * 0.74, h * 0.14);
    [...m].forEach((d, i) => shrinkText(ctx, d, w / 2, h * (0.36 + 0.17 * i), w * 0.6, h * 0.19));
    if (t) shrinkText(ctx, `.${t}`, w / 2, h * 0.88, w * 0.6, h * 0.12);
    return true;
  }
  if (kind === 'aid') {
    ctx.fillStyle = '#12418f'; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = '#f4f4f0'; ctx.lineWidth = w * 0.03; ctx.strokeRect(w * 0.05, w * 0.05, w * 0.9, h * 0.9);
    ctx.fillStyle = '#f4f4f0'; shrinkText(ctx, 'CALL', w / 2, h * 0.36, w * 0.76, h * 0.3); shrinkText(ctx, 'BOX', w / 2, h * 0.68, w * 0.76, h * 0.3);
    return true;
  }
  if (kind === 'hov') { // the car pool lane's regulatory sign: white, a black panel with the diamond on top
    ctx.fillStyle = '#f2f2ee'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#111'; ctx.fillRect(w * 0.05, w * 0.05, w * 0.9, h * 0.3);
    ctx.strokeStyle = '#f2f2ee'; ctx.lineWidth = w * 0.045; ctx.beginPath(); ctx.moveTo(w * 0.5, h * 0.06); ctx.lineTo(w * 0.62, h * 0.18); ctx.lineTo(w * 0.5, h * 0.3); ctx.lineTo(w * 0.38, h * 0.18); ctx.closePath(); ctx.stroke();
    ctx.fillStyle = '#111'; shrinkText(ctx, 'HOV 2+', w / 2, h * 0.46, w * 0.82, h * 0.17); shrinkText(ctx, 'ONLY', w / 2, h * 0.63, w * 0.7, h * 0.15); shrinkText(ctx, '24 HOURS', w / 2, h * 0.82, w * 0.8, h * 0.12);
    return true;
  }
  if (kind === 'message') { // amber lamps on black, dot by dot
    ctx.fillStyle = '#070808'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#ffb21a';
    const L = MESSAGES[+a % MESSAGES.length], p = h / (L.length + 0.4);
    L.forEach((t, i) => shrinkText(ctx, t, w / 2, p * (i + 0.72), w * 0.92, p * 0.86));
    ctx.fillStyle = 'rgba(4,4,4,0.5)'; const d = h / 42;
    for (let x = 0; x < w; x += d) ctx.fillRect(x, 0, d * 0.3, h);
    for (let y = 0; y < h; y += d) ctx.fillRect(0, y, w, d * 0.3);
    return true;
  }
  return false;
}

/**
 * High-mast lights where many lanes lie side by side (standard.js gear.mast): in the widest planted ground between or
 * beside the carriageways, else on a median's one barrier; never under a deck, by a wall or a tree, on a steep bank.
 * Called before the ordinary poles are placed (none stands beside a mast). -> [[x, z]]
 */
export function masts({ net, raster, chains, med, medU, at, near, add, poleBox, counts, lamps, beds, paved }) {
  const M = G.mast, cut = beds.cut, C = M.within, grid = new Map(), out = [];
  chains.forEach((ch, c) => { for (let i = 0; i < ch.n; i += 10) { const k = `${Math.floor(ch.x[i] / C)},${Math.floor(ch.z[i] / C)}`; (grid.get(k) || grid.set(k, []).get(k)).push(c, ch.x[i], ch.z[i], ch.R[i].st.lanes); } });
  const lanes = (x, z) => { // of the freeways within C m
    const seen = new Map(), a = Math.floor(x / C), b = Math.floor(z / C);
    for (let i = a - 1; i <= a + 1; i++) for (let k = b - 1; k <= b + 1; k++) { const g = grid.get(`${i},${k}`); if (g) for (let j = 0; j < g.length; j += 4) if ((g[j + 1] - x) ** 2 + (g[j + 2] - z) ** 2 < C * C) seen.set(g[j], Math.max(seen.get(g[j]) || 0, g[j + 3])); }
    let n = 0; for (const v of seen.values()) n += v; return n;
  };
  const floors = new Map(); // the floor between a viaduct's decks, by 32 m cells: [x, z, radius^2, ...]
  for (const rows of beds.twins) for (const q of rows) { const r = Math.hypot(q[4] - q[0], q[5] - q[1]) / 2 + 3; for (let a = Math.floor((q[2] - r) / 32); a <= Math.floor((q[2] + r) / 32); a++) for (let b = Math.floor((q[3] - r) / 32); b <= Math.floor((q[3] + r) / 32); b++) { const k = `${a},${b}`; (floors.get(k) || floors.set(k, []).get(k)).push(q[2], q[3], r * r); } }
  const far = (x, z) => out.every((q) => (q[0] - x) ** 2 + (q[1] - z) ** 2 >= M.every * M.every);
  const ground = (x, z) => (cut.inside(x, z) ? beds.cut.floorAt(x, z) + beds.lift(x, z) : net.gh(x, z));
  /** How well a mast stands at (x, z): m clear of the paving (up to 9) and more in a bed, -1 where it cannot; mid: on a median's barrier. */
  const fits = (x, z, mid) => {
    let edge = 9, bad = false; const need = mid ? M.line : M.edge;
    net.segHash.forEachNear(x, z, 9, (sg) => { edge = Math.min(edge, -paved(sg.road, x, z)); });
    if (edge < need) return -1;
    for (const h of [net.deckHash, net.railDeckHash]) if (h) h.forEachNear(x, z, M.deck, () => { bad = true; });
    const T = floors.get(`${Math.floor(x / 32)},${Math.floor(z / 32)}`); if (T) for (let j = 0; j < T.length; j += 3) if ((T[j] - x) ** 2 + (T[j + 1] - z) ** 2 < T[j + 2]) bad = true;
    if (bad || near(x, z) || (raster && raster.any(x, z, 1.4, RBIT.BUILDING | RBIT.WATER | RBIT.SERVICE))) return -1;
    if (beds.trees.some((t) => (t[0] - x) ** 2 + (t[1] - z) ** 2 < 20)) return -1;
    const inside = cut.inside(x, z), g = [[1.5, 0], [0, 1.5], [-1.5, 0], [0, -1.5]].map(([a, b]) => { if (cut.inside(x + a, z + b) !== inside) bad = true; return ground(x + a, z + b); });
    if (bad || Math.max(Math.abs(g[0] - g[2]), Math.abs(g[1] - g[3])) > 3 * M.slope) return -1;
    return edge + (beds.bed(x, z) > 1 ? 5 : 0);
  };
  for (const ch of chains) {
    if (ch.link || ch.n < 60) continue;
    for (let i = M.step; i < ch.n - M.step; i += M.step) {
      if (!far(ch.x[i], ch.z[i]) && !far(ch.x[i] - ch.dz[i] * 60, ch.z[i] + ch.dx[i] * 60)) continue;
      if (lanes(ch.x[i], ch.z[i]) < M.lanes) continue;
      let best = null;
      for (let j = i; j < Math.min(ch.n - M.step, i + 50); j += M.step) {
        const N = med.get(ch), one = N && N.gap[j] >= 0 ? medU(ch, j) : NaN;
        const tryAt = (u, mid) => { const less = 0.05 * Math.abs(u + ch.eL[j]) + 0.03 * (j - i); if (best && 14 - less <= best[0]) return; const [x, z] = at(ch, j, u); if (!far(x, z)) return; const f = fits(x, z, mid), v = f - less; // (14: the best there is)
          if (f > 0 && (!best || v > best[0])) best = [v, x, z, ch.dx[j], ch.dz[j]]; };
        if (!Number.isNaN(one)) tryAt(one, true);
        for (let u = -ch.eL[j] - 45; u <= ch.eR[j] + 30; u += 1.5) tryAt(u, false);
      }
      if (!best) continue;
      const [, x, z, dx, dz] = best, y = ground(x, z);
      out.push([x, z]); add('high-mast', x, y, z, yawOf(dx, dz)); poleBox(x, z, y, M.h, 0.45); lamps.push([x, y + M.h - 1.2, z, 1, G.flood]);
    }
  }
  counts.masts = out.length;
  return out;
}

/** The car pool lanes' signs (a carriageway's roads' `hov`: lanes from the left; the road shader draws their line and diamonds). */
function carpool(k, ch) {
  const { at, isDeck, near, med, medU, add, counts, thin } = k, H = G.hov, pool = (i) => ch.R[i].r.hov > 0 && ch.R[i].st.lanes >= ch.R[i].r.hov + 2;
  const M = med.get(ch); if (thin || !M) return;
  for (let i = H.sign >> 1; i < ch.n - 20; i += H.sign) { // on the median's barrier, facing its own lanes
    if (!pool(i) || isDeck(ch, i) || !(M.gap[i] >= 0) || near(ch.x[i], ch.z[i])) continue;
    const u = medU(ch, i); if (Number.isNaN(u)) continue;
    const [x, z] = at(ch, i, u); add('hov-sign', x, k.medY(ch, i) + 0.75, z, yawOf(ch.dx[i], ch.dz[i]), { face: 'hov' }); counts.hovSigns = (counts.hovSigns || 0) + 1;
  }
}

/** @param {any} k  planRoadside's state and helpers */
export function furnish(k) {
  const { chains, med, medU, medY, at, yAt, isDeck, blocked, lowDeck, near, behind, add, counts, thin, beds, placeGantry, exitMiles } = k;
  const tilt = (x, z, dx, dz) => Math.atan2(beds.cut.floorAt(x + dx * 0.8, z + dz * 0.8) - beds.cut.floorAt(x - dx * 0.8, z - dz * 0.8), 1.6);
  Object.assign(counts, { messages: 0, mileMarkers: 0, callBoxes: 0, inlets: 0, reflectors: 0, screens: 0 });
  // an inlet along (dx, dz), only where its whole plate lies on the floor: none on a bank between two levels, where it would hang in the air
  const inlet = (x, y, z, dx, dz) => {
    const pitch = tilt(x, z, dx, dz), floor = (u, v) => beds.cut.floorAt(x + dx * u - dz * v, z + dz * u + dx * v) - y - Math.tan(pitch) * u;
    for (const [u, v] of [[0, 0], [0.6, 0.38], [0.6, -0.38], [-0.6, 0.38], [-0.6, -0.38]]) if (Math.abs(floor(u, v)) > G.inlet.gap) return;
    add('drain-inlet', x, y, z, yawOf(dx, dz), { pitch, tint: G.inlet.tint }); counts.inlets++;
  };
  for (const ch of chains) {
    if (ch.link || ch.n < 60) continue;
    // ---- message signs, each on its own gantry over the whole carriageway
    for (let c = G.message.first; c < ch.n - 100; c += G.message.every) {
      if (ch.R[c].st.lanes < 3) continue;
      for (const d of [0, 50, -50, 100, -100, 150]) { const i = c + d; if (i > 20 && i < ch.n - 20 && !isDeck(ch, i) && !near(ch.x[i], ch.z[i]) && placeGantry(ch, i, 1, '', '', `message:${counts.messages % MESSAGES.length}`)) break; }
    }
    carpool(k, ch);
    // ---- something on a post behind the right barrier
    const side = (i, p, face, h) => {
      if (i < 0 || i >= ch.n || isDeck(ch, i)) return false;
      const [x, z] = at(ch, i, ch.eR[i] + (behind(ch, i, 1) || 2.4));
      if (near(x, z) || blocked(ch, x, z, 0.4, h)) return false;
      add(p, x, yAt(ch, i, x, z), z, yawOf(ch.dx[i], ch.dz[i]), { face });
      return true;
    };
    // reference markers: the miles the exits' numbers count (an exit's number is its mile), up to the north and the east;
    // none along a road without a numbered exit
    const E = (exitMiles.get(ch) || []).sort((p, q) => p[0] - q[0]), up = E.length > 1 ? Math.sign(E[E.length - 1][1] - E[0][1]) || compassUp(ch) : compassUp(ch);
    const half = (i) => { let e = E[0]; for (const q of E) if (Math.abs(q[0] - i) < Math.abs(e[0] - i)) e = q; return Math.floor(2 * (e[1] + 0.5 + up * (i - e[0]) / 1609.34)); };
    if (E.length) for (let i = 1; i < ch.n; i++) if (half(i) !== half(i - 1)) {
      const face = `mile:${(Math.max(half(i), half(i - 1)) / 2).toFixed(1)}`;
      for (const d of [0, 6, -6, 12]) if (side(i + d, 'marker-mile', face, 2)) { counts.mileMarkers++; break; }
    }
    if (thin) continue;
    for (let i = G.call.first; i < ch.n - 20; i += G.call.every) for (const d of [0, 15, -15, 30]) if (side(i + d, 'call-box', 'aid', 2.6)) { counts.callBoxes++; break; }
    // ---- on a median's one barrier, in the cutting: blades and reflectors; inlets at its foot
    const M = med.get(ch); if (!M) continue;
    const onFloor = (i) => beds.cut.inside(ch.x[i], ch.z[i]);
    for (const [i0, i1] of M.runs) {
      const p = (i) => { const [x, z] = at(ch, i, medU(ch, i)); return [x, medY(ch, i) + TOP, z]; }, L = G.glare.every;
      for (let i = i0 + 6; i + L <= i1 - 6; i += L) {
        if (!onFloor(i)) continue;
        const a = p(i), b = p(i + L), dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1;
        if (lowDeck(a[0], a[2], 0.3, 1)) continue;
        add('glare-screen', a[0], a[1], a[2], yawOf(dx / l, dz / l), { pitch: Math.asin(Math.max(-0.3, Math.min(0.3, (b[1] - a[1]) / l))), sz: l / 3, tint: G.glare.tint });
        counts.screens++;
      }
      for (let i = i0 + 20; i < i1 - 10; i += G.inlet.every) if (onFloor(i)) for (const s of [1, -1]) {
        const u = medU(ch, i) + s * 0.86, room = s > 0 ? -ch.eL[i] + 1.1 - u : u + ch.eL[i] + M.gap[i] + 1.1; // (on the shoulder, not in a lane)
        if (room < 0.4) continue;
        const [x, z] = at(ch, i, u); inlet(x, yAt(ch, i, x, z), z, ch.dx[i], ch.dz[i]);
      }
    }
  }
  if (thin) return;
  // ---- along the beds' barriers: a reflector on top, an inlet at the foot on the road's side (its left)
  for (const L of beds.lines) {
    let c = 0, r = 6, d = 14;
    for (let j = 0; j + 1 < L.P.length; j++) {
      const [a, b] = [L.P[j], L.P[j + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l, out = L.style ? 0 : 0.25;
      for (; r < c + l; r += G.reflector.every) { const x = a[0] + dx * (r - c) + dz * out, z = a[1] + dz * (r - c) - dx * out; if (beds.aslope(x, z, dz, -dx)) continue; add('barrier-reflector', x, beds.cut.floorAt(x, z) + (L.style ? TOP : 0.79), z, yawOf(dx, dz)); counts.reflectors++; }
      for (; d < c + l; d += G.inlet.every) { const x = a[0] + dx * (d - c) + dz * 0.95, z = a[1] + dz * (d - c) - dx * 0.95; if (beds.paveF.at(x, z) > 0.4) inlet(x, beds.cut.floorAt(x, z), z, dx, dz); }
      c += l;
    }
  }
}
