// The Miami past South Beach: which district a building of the grown map stands in (bake frame: x east, z south) and how
// it looks there. South Beach itself (OLD, the map's first 2.6 km box) keeps buildings.js's own Art Deco builder; every
// other building is the engine's (streamed tiles, massing and the building kit on the desktop), and this file only tags
// its map record before the world is built: material, colours, use and roof. On top of that Wynwood's painted walls:
// murals drawn here on a canvas atlas (abstract shapes, leaves and birds; nobody's real work), one mesh.
//   midbeach   mid-century hotels and flats in whites and pale pastels, houses under tiled roofs behind Indian Creek
//   islands    villas: white and cream stucco, terracotta hip roofs
//   port       terminals and sheds in white metal
//   downtown, brickell, edgewater   glass towers and white concrete ones with balconies
//   wynwood    warehouses in strong colours, painted walls on the street sides
//   design     white boxes with one bright wall in four
//   havana     low houses in warm colours, shops along Southwest 8th Street and Flagler Street
//   north      (Overtown, Allapattah and the rest) small houses and workshops, paler
import * as THREE from 'three';
import { RBIT } from '@vibe/engine/world';

/** South Beach as first built: the box its own builder, beach road and neon keep to (bake frame, m). */
export const OLD = { minX: -1300, maxX: 1300, minZ: -1300, maxZ: 1300 };
export const inOld = (x, z) => x > OLD.minX && x < OLD.maxX && z > OLD.minZ && z < OLD.maxZ;

/** The district at (x, z). */
export function districtAt(x, z) {
  if (inOld(x, z)) return 'southbeach';
  if (x > -1550) return z < 0 ? 'midbeach' : 'southbeach';
  if (x > -4760 && z > -300 + (x + 4466) * 0.393) return x < -4200 && z > 400 ? 'brickell' : 'port';
  if (x > -4350) return 'islands';
  if (x > -5700 && z > -3400 && z < -450) return 'edgewater';
  if (x > -6400 && z > -450 && z < 850) return 'downtown';
  if (x > -6000 && z >= 850 && z < 2700) return 'brickell';
  if (x > -6850 && x < -5650 && z > -3400 && z < -1750) return 'wynwood';
  if (x > -6300 && z <= -3400) return 'design';
  return z > 150 ? 'havana' : 'north';
}
/** A district's name for the HUD. */
export const DISTRICT_NAME = {
  southbeach: 'SOUTH BEACH', midbeach: 'MID BEACH', islands: 'BISCAYNE BAY', port: 'PORT OF MIAMI', downtown: 'DOWNTOWN',
  brickell: 'BRICKELL', edgewater: 'EDGEWATER', wynwood: 'WYNWOOD', design: 'DESIGN DISTRICT', havana: 'LITTLE HAVANA', north: 'MIAMI',
};

const WHITE = ['#f6f1e6', '#efe8da', '#f9f6f0', '#e9e3d6', '#f2ece0'];
const PALE = ['#f3dfd6', '#dcebe4', '#dbe8ee', '#f4ecc9', '#f3e0c8', '#e6e0f0'];
const WARM = ['#f2c078', '#f3a683', '#f7d794', '#8fd3c8', '#e77f67', '#9cc9e8', '#f8b7a5', '#c7dd9b', '#f6e0a5', '#efa9b7'];
const BOLD = ['#e4572e', '#17bebb', '#ffc914', '#2e5eaa', '#76b041', '#d7263d', '#f46036', '#5b2a86', '#1b998b', '#f5f1e6', '#e8e2d2', '#26262b'];
const TILE = ['#b4553a', '#c2643f', '#a64b33', '#bd7350'], FLAT = ['#d9d4c8', '#cfcac0', '#e4e0d6'];
const pick = (a, u) => a[Math.min(a.length - 1, Math.floor(u * a.length))];
const HOUSE = /^(house|detached|semidetached_house|residential|terrace|bungalow|yes)$/, SHOPS = /^(yes|retail|commercial)$/;

/** Tag building b (a map record; area m2, centre x, z in the bake frame; r: its own generator) with its district's look. */
export function dressBuilding(b, x, z, area, r) {
  const D = districtAt(x, z), u = r(), v = r(), w = r(), t = b.t || 'yes', h = b.h || 0;
  const tall = h >= 40, house = h < 9 && area < 420 && b.p.length <= 14 && HOUSE.test(t);
  b.m = '';
  if (!b.rc) b.rc = pick(FLAT, w);
  if (tall && (D === 'downtown' || D === 'brickell' || D === 'edgewater')) {
    if (u < (D === 'downtown' ? 0.65 : 0.5)) b.m = 'glass';
    else { b.c = pick(WHITE, v); if (t === 'yes') b.t = 'apartments'; } // white concrete, balconies on every floor
    return D;
  }
  if (house) {
    if (!b.r && b.p.length <= 10 && u < (D === 'islands' || D === 'midbeach' ? 0.85 : 0.6)) b.r = 'hipped';
    if (b.r) b.rc = v < (D === 'islands' || D === 'midbeach' ? 0.75 : 0.4) ? pick(TILE, w) : pick(FLAT, w);
    if (t === 'yes') b.t = 'house';
    b.c = pick(D === 'islands' ? WHITE : D === 'havana' ? WARM : PALE, r());
    return D;
  }
  if (D === 'wynwood' || D === 'design') {
    if (h < 14 && SHOPS.test(t) && D === 'wynwood') b.t = area > 350 ? 'warehouse' : 'retail';
    b.c = D === 'design' && u > 0.25 ? pick(WHITE, v) : pick(BOLD, v);
    return D;
  }
  if (D === 'port') { if (h < 25) b.t = 'warehouse'; b.c = pick(WHITE, v); return D; }
  if (D === 'havana') { if (h < 8 && t === 'yes' && u < 0.5) b.t = 'retail'; b.c = pick(h < 12 ? WARM : WHITE, v); return D; }
  b.c = pick(u < 0.35 ? PALE : WHITE, v);
  return D;
}

/** Palms along the causeways: a point every `step` m on both sides of their ground stretches, on land -> [[x, z], ...] (bake frame). */
export function causewayPalms(data, step = 17) {
  const out = [], rings = data.land.map((l) => l.p || l), bb = rings.map((R) => R.reduce((b, [x, z]) => [Math.min(b[0], x), Math.min(b[1], z), Math.max(b[2], x), Math.max(b[3], z)], [Infinity, Infinity, -Infinity, -Infinity]));
  const inside = (x, z, R) => { let c = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) if ((R[i][1] > z) !== (R[j][1] > z) && x < ((R[j][0] - R[i][0]) * (z - R[i][1])) / (R[j][1] - R[i][1]) + R[i][0]) c = !c; return c; };
  const land = (x, z) => rings.some((R, i) => x > bb[i][0] && x < bb[i][2] && z > bb[i][1] && z < bb[i][3] && inside(x, z, R));
  for (const r of data.roads) {
    if (r.b || !r.n || !/^(MacArthur Causeway|Julia Tuttle Causeway|Venetian Way|Port Boulevard|Rickenbacker Causeway)$/.test(r.n)) continue;
    const off = (r.w || (r.l || 2) * 3.7 + 4) / 2 + 3.5;
    let left = step / 2;
    for (let i = 0; i + 1 < r.p.length; i++) {
      const [a, b] = [r.p[i], r.p[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
      for (; left < L; left += step) for (const s of r.o ? [1] : [1, -1]) { // (a carriageway's right side: its left is the median)
        const x = a[0] + ux * left - uz * off * s, z = a[1] + uz * left + ux * off * s;
        if (!inOld(x, z) && land(x - uz * 3 * s, z + ux * 3 * s)) out.push([Math.round(x * 10) / 10, Math.round(z * 10) / 10]);
      }
      left -= L;
    }
  }
  return out;
}

// ------------------------------------------------------------------ Wynwood's painted walls
const COLS = 4, ROWS = 6, CW = 512, CH = 256; // the atlas: 24 paintings, 2 : 1
function paintings() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = COLS * CW; c.height = ROWS * CH;
  const g = c.getContext('2d');
  let s = 20261; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const INK = ['#ff5d5d', '#ffb627', '#2ec4b6', '#3a86ff', '#ff70a6', '#8338ec', '#fff3e0', '#14213d', '#80ed99', '#fb5607'];
  const ink = () => INK[Math.floor(r() * INK.length)];
  const leaf = (x, y, L, a) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(L * 0.3, -L * 0.34, L, 0); g.quadraticCurveTo(L * 0.3, L * 0.34, 0, 0); g.fill(); g.restore(); };
  const bird = (x, y, k) => { // a wading bird: body, neck, legs
    g.beginPath(); g.ellipse(x, y, 34 * k, 20 * k, -0.2, 0, 7); g.fill();
    g.lineWidth = 7 * k; g.lineCap = 'round'; g.strokeStyle = g.fillStyle;
    g.beginPath(); g.moveTo(x + 26 * k, y - 8 * k); g.bezierCurveTo(x + 66 * k, y - 30 * k, x + 18 * k, y - 62 * k, x + 50 * k, y - 78 * k); g.stroke();
    g.lineWidth = 4 * k; g.beginPath(); g.moveTo(x - 4 * k, y + 16 * k); g.lineTo(x - 2 * k, y + 78 * k); g.moveTo(x + 10 * k, y + 16 * k); g.lineTo(x + 22 * k, y + 44 * k); g.lineTo(x + 8 * k, y + 78 * k); g.stroke();
  };
  for (let i = 0; i < COLS * ROWS; i++) {
    g.save(); g.beginPath(); g.rect((i % COLS) * CW, Math.floor(i / COLS) * CH, CW, CH); g.clip(); g.translate((i % COLS) * CW, Math.floor(i / COLS) * CH);
    g.fillStyle = ink(); g.fillRect(0, 0, CW, CH);
    const kind = i % 6;
    if (kind === 0) for (let k = 0; k < 9; k++) { g.fillStyle = ink(); g.beginPath(); g.arc(r() * CW, r() * CH, 24 + r() * 90, 0, 7); g.fill(); } // discs
    else if (kind === 1) for (let k = 0; k < 11; k++) { // waves
      g.strokeStyle = ink(); g.lineWidth = 12 + r() * 12; const y = 10 + k * 24, a = 14 + r() * 26, f = 0.012 + r() * 0.012;
      g.beginPath(); for (let x = -10; x <= CW + 10; x += 8) g.lineTo(x, y + Math.sin(x * f + k * 0.7) * a); g.stroke();
    } else if (kind === 2) for (let k = 0; k < 26; k++) { g.fillStyle = ink(); leaf(r() * CW, r() * CH, 70 + r() * 110, r() * 6.3); } // leaves
    else if (kind === 3) for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) { // triangles
      const X = x * 64, Y = y * 64; g.fillStyle = ink(); g.beginPath(); g.moveTo(X, Y); g.lineTo(X + 64, Y); g.lineTo(r() < 0.5 ? X : X + 64, Y + 64); g.fill();
    } else if (kind === 4) { g.fillStyle = ink(); g.beginPath(); g.arc(CW * 0.72, CH * 0.55, 88, 0, 7); g.fill(); const f = ink(); for (let k = 0; k < 4; k++) { g.fillStyle = f; bird(70 + k * 118, 130 + (k % 2) * 34, 0.9 + r() * 0.5); } } // birds and a sun
    else { const x0 = CW * (0.3 + r() * 0.4); for (let k = 0; k < 18; k++) { g.fillStyle = ink(); const a = (k / 18) * 2 * Math.PI; g.beginPath(); g.moveTo(x0, CH); g.lineTo(x0 + Math.cos(a) * 700, CH + Math.sin(a) * 700); g.lineTo(x0 + Math.cos(a + 0.35) * 700, CH + Math.sin(a + 0.35) * 700); g.fill(); } } // rays
    // years of sun and rain: a pale wash, runs from the top edge
    g.fillStyle = 'rgba(228,220,205,.16)'; g.fillRect(0, 0, CW, CH);
    for (let k = 0; k < 14; k++) { g.fillStyle = `rgba(60,50,45,${0.04 + r() * 0.05})`; g.fillRect(r() * CW, 0, 2 + r() * 7, 30 + r() * 150); }
    g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

/** MapWorld plugin: a painting on the long street walls of Wynwood's low buildings (world.miamiMurals.count). */
export function muralsPlugin() {
  const P = {
    name: 'miamiMurals', count: 0,
    afterProps({ data, groundAt, world }) {
      const o = world.offset, raster = world.raster, pos = [], nor = [], uv = [], idx = [];
      for (const b of data.buildings) {
        if (!b.p || b.p.length < 3 || b._lm || b.mh || !(b.h > 4.2) || b.h > 16) continue;
        const cx = b.p.reduce((s, p) => s + p[0], 0) / b.p.length, cz = b.p.reduce((s, p) => s + p[1], 0) / b.p.length;
        if (districtAt(cx + o.x, cz + o.z) !== 'wynwood') continue;
        let a2 = 0; for (let i = 0, j = b.p.length - 1; i < b.p.length; j = i++) a2 += b.p[j][0] * b.p[i][1] - b.p[i][0] * b.p[j][1];
        const sg = a2 > 0 ? 1 : -1; let best = null;
        b.p.forEach((p, i) => {
          const q = b.p[(i + 1) % b.p.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
          if (L < 11 || (best && best.L >= L)) return;
          const nx = (sg * (q[1] - p[1])) / L, nz = (-sg * (q[0] - p[0])) / L, mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2;
          if (raster && !raster.any(mx + nx * 6, mz + nz * 6, 4, RBIT.ROAD | RBIT.SIDEWALK)) return;
          if (raster && raster.any(mx + nx * 2, mz + nz * 2, 0.5, RBIT.BUILDING)) return;
          best = { p, q, L, nx, nz };
        });
        const h0 = Math.abs(Math.sin(cx * 12.9898 + cz * 78.233) * 43758.5453) % 1;
        if (!best || h0 > 0.7) continue;
        // paintings 2 : 1 side by side along the wall, up to 7 m tall
        const H = Math.min(7, b.h - 0.7), n = Math.max(1, Math.round((best.L - 1) / (H * 2.2))), W = (best.L - 1) / n, y0 = groundAt((best.p[0] + best.q[0]) / 2, (best.p[1] + best.q[1]) / 2) + 0.25;
        const [A, B] = sg > 0 ? [best.q, best.p] : [best.p, best.q], ux = (B[0] - A[0]) / best.L, uz = (B[1] - A[1]) / best.L;
        for (let k = 0; k < n; k++) {
          const c = Math.floor(((h0 * 977 + k * 0.382) % 1) * COLS * ROWS), u0 = (c % COLS) / COLS, v0 = 1 - (Math.floor(c / COLS) + 1) / ROWS, e = 0.004, i0 = pos.length / 3;
          for (const [s, y, tu, tv] of [[0.5 + k * W, 0, e, e], [0.5 + (k + 1) * W, 0, 1 / COLS - e, e], [0.5 + (k + 1) * W, H, 1 / COLS - e, 1 / ROWS - e], [0.5 + k * W, H, e, 1 / ROWS - e]]) {
            pos.push(A[0] + ux * s + best.nx * 0.14, y0 + y, A[1] + uz * s + best.nz * 0.14); nor.push(best.nx, 0, best.nz); uv.push(u0 + tu, v0 + tv);
          }
          idx.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3); P.count++;
        }
      }
      if (!P.count) return null;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: paintings(), roughness: 0.88, metalness: 0, side: THREE.DoubleSide, name: 'mural' }));
      m.name = 'wynwood-murals'; m.receiveShadow = true; m.castShadow = false;
      return m;
    },
  };
  return P;
}
