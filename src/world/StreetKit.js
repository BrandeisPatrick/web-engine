// Street kit for every MapWorld city: what is set into the road and the sidewalk and the small things standing on it,
// placed by rules on the road network (world.net.list: polylines, styles, junctions), the occupancy raster
// (RBIT.SIDEWALK / ROAD / BUILDING) and the engine's furniture grid; seeded, so a city looks the same on every load.
//   set into the road     manhole covers (a scanned cover + two cast-iron designs, some in a darker saw-cut patch ring),
//                         steel road plates on ramped cold patch, valve boxes, catch-basin grates in the gutter before
//                         each corner (the engine's flat manhole / drain decals are hidden: Props.hideDecals)
//   set into the sidewalk vault doors and hatch plates along commercial frontage, valve boxes by the kerb, area drains
//                         and pull-box lids out on plazas, and a pit
//                         or bed under every sidewalk tree, by city: cast-iron grates, open soil, cobbles (NYC), mulch
//                         beds of at least 40 sq ft in a granite curb (Atlanta SPI-1: grates prohibited), crushed-shell
//                         and soil pits (Miami)
//   props                 hydrants (scans at the engine's hydrant spots, which take the map's OSM `data.hydrants` first;
//                         the procedural hydrants are hidden, their colliders kept), litter cans at corners, bag piles at the
//                         kerb (NYC), Jersey barriers closing pedestrian plazas, signal controller boxes by corner poles
//   contact shadows       a soft dark blob under every prop and pile, the kept engine furniture and the parked cars
// Kerb stones are not drawn here (RoadNetwork owns the kerb).
//
// Draw calls: ONE BatchedMesh (props at two LODs + unit flat pieces: discs, rects, rings, plates, pit frames, all
// instances) and ONE InstancedMesh of contact shadows that ground the props; on desktop the batch also casts into the
// sun's shadow maps (`castShadow`).
// Streaming: placement runs once for the whole map (records in 64 m cells, colliders are global); only the cells within
// `radius` of the camera are instances in the batch, added and removed as the camera moves (a budget per frame, all at
// once on the first update or `update(pos, true)`). Inside the window, per-instance distance culling and the prop LOD
// swap run throttled (every 0.4 s or 5 m), as Props does for the furniture.
// Textures: the baked atlas is a GAME asset passed by URL (`url`: a folder with street.gltf + street.bin and
// atlas_{diff,nor,arm}.jpg, atlas512/ for phones; samples/public/nyc/street/ made by samples/nyc-night/tools/
// bake-street.mjs from Poly Haven CC0 scans). Without `url` (or when it fails to load) the inset textures are drawn
// procedurally in a canvas (cast iron, steel, grates, soil, cobbles; no scanned props: the engine's hydrants and bins
// stay), and with no DOM at all (Node) the kit places and counts but draws nothing.
//
//   const kit = await buildStreetKit({ world, scene, url, desk, style: 'atlanta', seed });
//   kit.update(camera.position[, force])  (also runs from the batch's onBeforeRender), kit.counts, kit.dispose()
//   STREETKIT_STYLES: 'nyc' | 'atlanta' | 'miami' | 'generic' presets (or pass an object: generic + overrides)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RBIT, samplePolyline } from './RoadNetwork.js';
import { mulberry32 } from './geom.js';

/**
 * City presets. Probabilities are per chance (corner, stretch, tree); steps in metres.
 * pits: weighted tree-pit kinds ('grate' | 'soil' | 'cobble' | 'mulch' | 'shell'); mulchTint / shellTint / curbTint: instance
 * colours of the soil texture; cans: kinds ('can' | 'can_rust') and the chance per corner; piles: garbage-bag piles
 * per stretch (0 = none); vaults / hatches / walkValves: sidewalk insets per stretch on commercial streets;
 * hideMeters: thin the engine's parking meters to this share (0 = keep all); plaza: chance per stretch of an area drain /
 * pull-box lid / valve box out on paving that runs on past the sidewalk.
 */
export const STREETKIT_STYLES = {
  generic: {
    manholeStep: [30, 40], manholeScan: 0.45, mhGrid: 0.55, patchRing: 0.55, valveStep: [25, 35], plates: 0.3,
    grates: 0.65, vaults: 0.12, hatches: 0.18, walkValves: 0.25, pits: [['soil', 0.6], ['grate', 0.4]],
    mulchTint: [3.4, 2.1, 1.25], shellTint: [4.2, 4.8, 6.0], curbTint: [2.2, 2.15, 2.05], bedCurb: false, bed: [1.7, 1.15],
    cans: [['can', 0.8], ['can_rust', 0.2]], canChance: 0.45, piles: 0, barriers: 0.85, boxes: 0.6, hideMeters: 0, plaza: 0.5,
    hydrants: [['hydrant', 0.6], ['hydrant_aged', 0.4]],
  },
  nyc: {
    mhGrid: 0.45, plates: 0.45, vaults: 0.32, hatches: 0.18, walkValves: 0.25,
    pits: [['grate', 0.4], ['soil', 0.35], ['cobble', 0.25]], cans: [['can_rust', 0.55], ['can', 0.45]], canChance: 0.75,
    piles: 0.72, boxes: 0.7, hideMeters: 1, hydrants: [['hydrant_aged', 0.6], ['hydrant', 0.4]],
  },
  // downtown Atlanta (SPI-1): street trees in mulch or ground cover, at least 40 sq ft, tree grates prohibited; no
  // curbside bag piles; the litter cans are kept clean
  atlanta: {
    mhGrid: 0.85, plates: 0.25, vaults: 0.1, hatches: 0.14, walkValves: 0.3, pits: [['mulch', 1]], bedCurb: true,
    bed: [2.6, 1.5], cans: [['can', 0.9], ['can_rust', 0.1]], canChance: 0.5, piles: 0, boxes: 0.65,
    hydrants: [['hydrant', 0.7], ['hydrant_aged', 0.3]],
  },
  // Miami Beach: palms in shell-and-soil pits, little underground vault work, clean cans
  miami: {
    mhGrid: 0.8, plates: 0.15, vaults: 0.05, hatches: 0.1, walkValves: 0.3, pits: [['shell', 0.65], ['soil', 0.35]],
    bedCurb: true, bed: [1.5, 1.5], cans: [['can', 1]], canChance: 0.45, piles: 0, boxes: 0.55,
    hydrants: [['hydrant', 0.8], ['hydrant_aged', 0.2]],
  },
};

const CELL = 64;      // m, streaming cells
const PRE = 40;       // m beyond the radius a cell is added (hysteresis: removed past radius + 2 PRE)
const COMMERCIAL = /^(primary|secondary|tertiary|unclassified|trunk)$/;
const UP = new THREE.Vector3(0, 1, 0);

class Grid { // proximity test for what this kit placed
  constructor(cell = 4) { this.c = cell; this.m = new Map(); }
  key(i, j) { return i * 73856093 ^ j * 19349663; }
  add(x, z) { const k = this.key(Math.floor(x / this.c), Math.floor(z / this.c)); let a = this.m.get(k); if (!a) this.m.set(k, a = []); a.push(x, z); }
  near(x, z, r) {
    const c = this.c;
    for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++) for (let j = Math.floor((z - r) / c); j <= Math.floor((z + r) / c); j++) {
      const a = this.m.get(this.key(i, j)); if (!a) continue;
      for (let q = 0; q < a.length; q += 2) if ((a[q] - x) ** 2 + (a[q + 1] - z) ** 2 < r * r) return true;
    }
    return false;
  }
}

/** Indexed triangle soup in the piece's local frame (+Y up), uv in atlas space. */
class Soup {
  constructor() { this.p = []; this.n = []; this.u = []; this.i = []; }
  v(x, y, z, nx, ny, nz, u, v) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); return this.p.length / 3 - 1; }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setIndex(this.i);
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

// ------------------------------------------------------------------ unit pieces (instanced, scaled per instance)
/** Rect [-0.5, 0.5] in local X (length, u) x Z (width, v). */
function rectGeo(uvOf, name, u0 = 0, u1 = 1, v0 = 0, v1 = 1) {
  const S = new Soup();
  const c = [[-0.5, -0.5, u0, v0], [0.5, -0.5, u1, v0], [0.5, 0.5, u1, v1], [-0.5, 0.5, u0, v1]].map(([a, b, u, v]) => S.v(a, 0, b, 0, 1, 0, ...uvOf(name, u, v)));
  S.quad(c[0], c[3], c[2], c[1]);
  return S.geometry();
}
/** Disc of radius 1 (annulus when inner > 0), planar-mapped so the texture's square holds the disc. */
function discGeo(uvOf, name, seg = 24, inner = 0, scale = 0.98) {
  const S = new Soup(), ring = [], ringI = [];
  const ctr = S.v(0, 0, 0, 0, 1, 0, ...uvOf(name, 0.5, 0.5));
  for (let k = 0; k <= seg; k++) {
    const a = k / seg * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
    ring.push(S.v(ca, 0, sa, 0, 1, 0, ...uvOf(name, 0.5 + ca * 0.5 * scale, 0.5 + sa * 0.5 * scale)));
    if (inner) ringI.push(S.v(ca * inner, 0, sa * inner, 0, 1, 0, ...uvOf(name, 0.5 + ca * 0.5 * scale * inner, 0.5 + sa * 0.5 * scale * inner)));
  }
  for (let k = 0; k < seg; k++) { if (inner) S.quad(ringI[k], ringI[k + 1], ring[k + 1], ring[k]); else S.i.push(ctr, ring[k + 1], ring[k]); }
  return S.geometry();
}
/** A steel road plate (1.5 x 2.4 m) raised 2.5 cm on ramps of dark cold patch; local X along the road. */
function plateGeo(uvOf) {
  const S = new Soup(), len = 1.5, wid = 2.4, H = 0.025, ex = 0.14;
  const P = (a, b, y, name, u, v) => S.v(a, y, b, 0, 1, 0, ...uvOf(name, u, v));
  const t = [P(-len / 2, -wid / 2, H, 'plate', 0, 0), P(len / 2, -wid / 2, H, 'plate', 1, 0), P(len / 2, wid / 2, H, 'plate', 1, 1), P(-len / 2, wid / 2, H, 'plate', 0, 1)];
  S.quad(t[0], t[3], t[2], t[1]);
  const o = [[-len / 2 - ex, -wid / 2 - ex], [len / 2 + ex, -wid / 2 - ex], [len / 2 + ex, wid / 2 + ex], [-len / 2 - ex, wid / 2 + ex]];
  const ic = [[-len / 2, -wid / 2], [len / 2, -wid / 2], [len / 2, wid / 2], [-len / 2, wid / 2]];
  for (let e = 0; e < 4; e++) {
    const a = P(ic[e][0], ic[e][1], H, 'ring', 0.1 + 0.2 * e, 0.3), b = P(ic[(e + 1) % 4][0], ic[(e + 1) % 4][1], H, 'ring', 0.3 + 0.2 * e, 0.3);
    const c = P(o[(e + 1) % 4][0], o[(e + 1) % 4][1], 0, 'ring', 0.3 + 0.2 * e, 0.5), d = P(o[e][0], o[e][1], 0, 'ring', 0.1 + 0.2 * e, 0.5);
    S.quad(a, d, c, b);
  }
  return S.geometry();
}
/** Steel angle edging round an open pit (len x wid, strips e wide, 8 mm proud). */
function pitFrameGeo(uvOf, len, wid) {
  const S = new Soup(), e = 0.05, y = 0.008;
  const strip = (cx, cz, along, L, v0) => { // along: 0 = X, 1 = Z
    const hx = along ? e / 2 : L / 2, hz = along ? L / 2 : e / 2;
    const c = [[cx - hx, cz - hz, 0.1, v0], [cx + hx, cz - hz, 0.9, v0], [cx + hx, cz + hz, 0.9, v0 + 0.05], [cx - hx, cz + hz, 0.1, v0 + 0.05]].map(([a, b, u, v]) => S.v(a, y, b, 0, 1, 0, ...uvOf('plate', u, v)));
    S.quad(c[0], c[3], c[2], c[1]);
  };
  strip(len / 2, 0, 1, wid + e, 0.45); strip(-len / 2, 0, 1, wid + e, 0.5); strip(0, wid / 2, 0, len + e, 0.55); strip(0, -wid / 2, 0, len + e, 0.6);
  return S.geometry();
}
/** A low granite curb round a tree bed: 9 cm wide, 7 cm high, outside faces and top (the bed's mulch sits inside). */
function bedCurbGeo(uvOf, len, wid) {
  const S = new Soup(), w = 0.09, h = 0.07;
  const x0 = -len / 2 - w, x1 = len / 2 + w, z0 = -wid / 2 - w, z1 = wid / 2 + w, xi0 = -len / 2, xi1 = len / 2, zi0 = -wid / 2, zi1 = wid / 2;
  const K = (u, v) => uvOf('kerb', u, v);
  // top: four quads between the outer and inner rectangle
  const top = (ax, az, bx, bz, cx, cz, dx, dz, u0, u1) => { const a = S.v(ax, h, az, 0, 1, 0, ...K(u0, 0.1)), b = S.v(bx, h, bz, 0, 1, 0, ...K(u1, 0.1)), c = S.v(cx, h, cz, 0, 1, 0, ...K(u1, 0.5)), d = S.v(dx, h, dz, 0, 1, 0, ...K(u0, 0.5)); S.quad(a, d, c, b); };
  top(x0, z0, x1, z0, xi1, zi0, xi0, zi0, 0, 0.6); top(x1, z1, x0, z1, xi0, zi1, xi1, zi1, 0.2, 0.8);
  top(x0, z1, x0, z0, xi0, zi0, xi0, zi1, 0.3, 0.6); top(x1, z0, x1, z1, xi1, zi1, xi1, zi0, 0.5, 0.8);
  // faces (outer, toward the walk; inner, toward the mulch), normals horizontal
  const face = (ax, az, bx, bz, nx, nz, u0, u1) => { const a = S.v(ax, -0.02, az, nx, 0, nz, ...K(u0, 0.95)), b = S.v(bx, -0.02, bz, nx, 0, nz, ...K(u1, 0.95)), c = S.v(bx, h, bz, nx, 0, nz, ...K(u1, 0.72)), d = S.v(ax, h, az, nx, 0, nz, ...K(u0, 0.72)); S.quad(a, b, c, d); };
  face(x0, z0, x1, z0, 0, -1, 0, 0.6); face(x1, z1, x0, z1, 0, 1, 0.1, 0.7); face(x0, z1, x0, z0, -1, 0, 0.2, 0.5); face(x1, z0, x1, z1, 1, 0, 0.4, 0.7);
  face(xi1, zi0, xi0, zi0, 0, 1, 0, 0.5); face(xi0, zi1, xi1, zi1, 0, -1, 0.1, 0.6); face(xi0, zi0, xi0, zi1, 1, 0, 0.2, 0.4); face(xi1, zi1, xi1, zi0, -1, 0, 0.4, 0.6);
  return S.geometry();
}
/** Fix every triangle's winding so it faces along its vertex normals (the pieces are built by hand). */
function faceNormals(g) {
  const p = g.attributes.position.array, n = g.attributes.normal.array, I = g.index.array;
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    if (fx * (n[a] + n[b] + n[c]) + fy * (n[a + 1] + n[b + 1] + n[c + 1]) + fz * (n[a + 2] + n[b + 2] + n[c + 2]) < 0) { const k = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = k; }
  }
  return g;
}

// ------------------------------------------------------------------ procedural atlas (no url: the insets only)
// Same slot names as the baked atlas, drawn at 1024 px: cast-iron discs, steel plates, grates, soil, cobbles, granite.
const P_SLOTS = {
  mh_con: [0, 0, 256, 256], mh_grid: [256, 0, 256, 256], ring: [512, 0, 256, 256], valve: [768, 0, 128, 128], hatch: [896, 0, 128, 128],
  grate: [768, 128, 256, 128], soil: [0, 256, 256, 256], cobble: [256, 256, 256, 256], treegrate: [512, 256, 256, 256],
  plate: [0, 512, 512, 256], vault: [512, 512, 512, 256], kerb: [0, 768, 1024, 128],
};
function proceduralAtlas() {
  if (typeof document === 'undefined') return null;
  const A = 1024, PAD = 4;
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const D = mk(A, A), N = mk(A, A), R = mk(A, A);
  const d = D.getContext('2d'), n = N.getContext('2d'), r = R.getContext('2d');
  if (!d || !n || !r || typeof d.createImageData !== 'function') return null;
  d.fillStyle = '#404040'; d.fillRect(0, 0, A, A); n.fillStyle = 'rgb(128,128,255)'; n.fillRect(0, 0, A, A); r.fillStyle = 'rgb(255,220,0)'; r.fillRect(0, 0, A, A);
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const RES = (k) => [P_SLOTS[k][2] - 2 * PAD, P_SLOTS[k][3] - 2 * PAD];
  const layer = (w, h) => { const c = mk(w, h); return [c, c.getContext('2d')]; };
  const put = (ctx, k, src) => { const [x, y, w, h] = P_SLOTS[k]; ctx.drawImage(src, 0, 0, src.width, src.height, x, y, w, h); ctx.drawImage(src, x + PAD, y + PAD); };
  const noise = (w, h, base, amp, scale = 1) => {
    const c = mk(w, h), g = c.getContext('2d'), im = g.createImageData(w, h), p = im.data;
    for (let i = 0; i < w * h; i++) { const v = base + (rnd() - 0.5) * amp; p[i * 4] = p[i * 4 + 1] = p[i * 4 + 2] = v; p[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0);
    if (scale > 1) { const c2 = mk(w, h), g2 = c2.getContext('2d'); g2.drawImage(c, 0, 0, w / scale, h / scale, 0, 0, w, h); return c2; }
    return c;
  };
  const blotches = (g, w, h, cnt, col, rmin, rmax, alpha) => {
    for (let i = 0; i < cnt; i++) {
      const x = rnd() * w, y = rnd() * h, rr = rmin + rnd() * (rmax - rmin);
      const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, col.replace('A', String(alpha * (0.5 + rnd() * 0.5)))); gr.addColorStop(1, col.replace('A', '0'));
      g.fillStyle = gr; g.fillRect(x - rr, y - rr, 2 * rr, 2 * rr);
    }
  };
  const normalFrom = (H, strength) => {
    const w = H.width, h = H.height, hp = H.getContext('2d').getImageData(0, 0, w, h).data;
    const c = mk(w, h), g = c.getContext('2d'), im = g.createImageData(w, h), p = im.data;
    const at = (x, y) => hp[(Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))) * 4] / 255;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength, dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      let nx = -dx, ny = dy, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      const i = (y * w + x) * 4; p[i] = (nx * 0.5 + 0.5) * 255; p[i + 1] = (ny * 0.5 + 0.5) * 255; p[i + 2] = (nz * 0.5 + 0.5) * 255; p[i + 3] = 255;
    }
    g.putImageData(im, 0, 0); return c;
  };
  const armFrom = (H, rough, metal, aoK) => {
    const w = H.width, h = H.height, hp = H.getContext('2d').getImageData(0, 0, w, h).data;
    const c = mk(w, h), g = c.getContext('2d'), im = g.createImageData(w, h), p = im.data;
    for (let i = 0; i < w * h * 4; i += 4) { p[i] = 255 * (1 - aoK + aoK * hp[i] / 255); p[i + 1] = rough * 255 * (0.9 + 0.2 * (1 - hp[i] / 255)); p[i + 2] = metal * 255 * hp[i] / 255; p[i + 3] = 255; }
    g.putImageData(im, 0, 0); return c;
  };
  const finish = (k, H, Al, rough, metal, strength = 6, aoK = 0.6) => { put(d, k, Al); put(n, k, normalFrom(H, strength)); put(r, k, armFrom(H, rough, metal, aoK)); };
  const iron = (Al, ag, H, w, h, rust = 0.5, base = '#3d3a35') => {
    ag.fillStyle = base; ag.fillRect(0, 0, w, h); ag.globalAlpha = 0.3; ag.drawImage(noise(w, h, 128, 140, 2), 0, 0); ag.globalAlpha = 1;
    blotches(ag, w, h, Math.round(26 * rust), 'rgba(104,58,28,A)', w * 0.02, w * 0.12, 0.55);
    ag.globalCompositeOperation = 'multiply'; ag.globalAlpha = 0.6; ag.drawImage(H, 0, 0); ag.globalAlpha = 1; ag.globalCompositeOperation = 'source-over';
  };
  const disc = (k, pattern) => {
    const [w, h] = RES(k), cx = w / 2, cy = h / 2, R0 = w * 0.47;
    const [H, hg] = layer(w, h), [Al, ag] = layer(w, h);
    hg.fillStyle = '#000'; hg.fillRect(0, 0, w, h);
    hg.fillStyle = '#9a9a9a'; hg.beginPath(); hg.arc(cx, cy, R0, 0, 7); hg.fill();
    hg.fillStyle = '#202020'; hg.beginPath(); hg.arc(cx, cy, R0 * 0.93, 0, 7); hg.fill();
    hg.fillStyle = '#707070'; hg.beginPath(); hg.arc(cx, cy, R0 * 0.9, 0, 7); hg.fill();
    hg.save(); hg.beginPath(); hg.arc(cx, cy, R0 * 0.86, 0, 7); hg.clip(); pattern(hg, w, h, cx, cy, R0 * 0.86); hg.restore();
    iron(Al, ag, H, w, h);
    ag.globalCompositeOperation = 'destination-in'; ag.beginPath(); ag.arc(cx, cy, R0, 0, 7); ag.fill(); ag.globalCompositeOperation = 'destination-over'; ag.fillStyle = '#1e1d1b'; ag.fillRect(0, 0, w, h); ag.globalCompositeOperation = 'source-over';
    finish(k, H, Al, 0.7, 0.6, 7);
  };
  disc('mh_con', (g, w, h, cx, cy, R) => {
    for (let ring = 1; ring < 8; ring++) { const rr = R * ring / 8.2, cnt = Math.round(ring * 7); for (let i = 0; i < cnt; i++) { const a = i / cnt * Math.PI * 2 + ring; g.fillStyle = '#d0d0d0'; g.fillRect(cx + Math.cos(a) * rr - w * 0.012, cy + Math.sin(a) * rr - w * 0.012, w * 0.024, w * 0.024); } }
    g.fillStyle = '#a8a8a8'; g.beginPath(); g.arc(cx, cy, R * 0.2, 0, 7); g.fill();
  });
  disc('mh_grid', (g, w, h, cx, cy, R) => {
    g.strokeStyle = '#c4c4c4'; g.lineWidth = w * 0.014;
    for (let i = -12; i <= 12; i++) { g.beginPath(); g.moveTo(cx + i * R / 6 - R * 2, cy - R * 2); g.lineTo(cx + i * R / 6 + R * 2, cy + R * 2); g.stroke(); g.beginPath(); g.moveTo(cx + i * R / 6 + R * 2, cy - R * 2); g.lineTo(cx + i * R / 6 - R * 2, cy + R * 2); g.stroke(); }
    g.fillStyle = '#707070'; g.fillRect(cx - R * 0.62, cy - R * 0.16, R * 1.24, R * 0.32);
    g.fillStyle = '#d4d4d4'; for (let i = 0; i < 9; i++) g.fillRect(cx - R * 0.55 + i * R * 0.125, cy - R * 0.1, R * 0.08, R * 0.2 * (0.6 + rnd() * 0.4));
  });
  disc('valve', (g, w, h, cx, cy, R) => { g.strokeStyle = '#a0a0a0'; g.lineWidth = w * 0.06; g.beginPath(); g.arc(cx, cy, R * 0.75, 0, 7); g.stroke(); g.fillStyle = '#b0b0b0'; g.fillRect(cx - R * 0.35, cy - R * 0.1, R * 0.7, R * 0.2); });
  { // patch ring: darker asphalt with a sealed saw cut
    const [w, h] = RES('ring'), [Al, ag] = layer(w, h), [H, hg] = layer(w, h);
    ag.fillStyle = '#1c1c1b'; ag.fillRect(0, 0, w, h); ag.globalAlpha = 0.5; ag.drawImage(noise(w, h, 128, 120, 1), 0, 0); ag.globalAlpha = 1;
    ag.strokeStyle = 'rgba(8,8,8,0.9)'; ag.lineWidth = w * 0.025; ag.beginPath(); ag.arc(w / 2, h / 2, w * 0.47, 0, 7); ag.stroke();
    hg.drawImage(noise(w, h, 128, 70, 1), 0, 0);
    finish('ring', H, Al, 0.85, 0, 3, 0.3);
  }
  const steel = (k, draw, rust, diamond) => {
    const [w, h] = RES(k), [H, hg] = layer(w, h), [Al, ag] = layer(w, h);
    hg.fillStyle = '#808080'; hg.fillRect(0, 0, w, h);
    if (diamond) { const s = Math.max(10, w / 26); for (let y = 0; y < h + s; y += s) for (let x = 0; x < w + s; x += s) { const o = ((y / s) & 1) ? s / 2 : 0; hg.save(); hg.translate(x + o, y); hg.rotate(((x / s + y / s) & 1) ? 0.785 : -0.785); hg.fillStyle = '#d8d8d8'; hg.fillRect(-s * 0.32, -s * 0.07, s * 0.64, s * 0.14); hg.restore(); } }
    draw(hg, w, h);
    iron(Al, ag, H, w, h, rust, '#44413c');
    finish(k, H, Al, 0.6, 0.85, 5, 0.5);
  };
  steel('plate', (g, w, h) => { g.fillStyle = '#202020'; for (const [x, y] of [[0.06, 0.15], [0.94, 0.15], [0.06, 0.85], [0.94, 0.85]]) { g.beginPath(); g.arc(x * w, y * h, h * 0.03, 0, 7); g.fill(); } }, 0.9, false);
  steel('vault', (g, w, h) => { g.strokeStyle = '#303030'; g.lineWidth = h * 0.05; g.strokeRect(h * 0.025, h * 0.025, w - h * 0.05, h - h * 0.05); g.fillStyle = '#202020'; g.fillRect(w / 2 - h * 0.015, 0, h * 0.03, h); }, 0.6, true);
  steel('hatch', (g, w, h) => { g.strokeStyle = '#303030'; g.lineWidth = w * 0.06; g.strokeRect(w * 0.03, h * 0.03, w * 0.94, h * 0.94); }, 0.7, true);
  { // catch-basin grate: bars across a black void
    const [w, h] = RES('grate'), [H, hg] = layer(w, h), [Al, ag] = layer(w, h);
    hg.fillStyle = '#000'; hg.fillRect(0, 0, w, h); hg.fillStyle = '#b0b0b0'; hg.fillRect(0, 0, w, h * 0.12); hg.fillRect(0, h * 0.88, w, h * 0.12); hg.fillRect(0, 0, w * 0.05, h); hg.fillRect(w * 0.95, 0, w * 0.05, h);
    for (let x = w * 0.08; x < w * 0.94; x += w * 0.055) hg.fillRect(x, h * 0.1, w * 0.026, h * 0.8);
    iron(Al, ag, H, w, h, 0.7, '#2e2924');
    ag.globalCompositeOperation = 'multiply'; ag.drawImage(H, 0, 0); ag.globalCompositeOperation = 'source-over';
    finish('grate', H, Al, 0.85, 0.4, 8, 0.85);
  }
  { // tree-pit grate
    const [w, h] = RES('treegrate'), cx = w / 2, cy = h / 2, [H, hg] = layer(w, h), [Al, ag] = layer(w, h);
    hg.fillStyle = '#a8a8a8'; hg.fillRect(0, 0, w, h);
    hg.fillStyle = '#000'; for (let ring = 0; ring < 6; ring++) { const r0 = w * (0.13 + ring * 0.058), cnt = 18 + ring * 6; for (let i = 0; i < cnt; i++) { const a = (i + (ring & 1) * 0.5) / cnt * Math.PI * 2; hg.save(); hg.translate(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); hg.rotate(a); hg.fillRect(-w * 0.018, -w * 0.006, w * 0.036, w * 0.012); hg.restore(); } }
    hg.beginPath(); hg.arc(cx, cy, w * 0.1, 0, 7); hg.fill();
    iron(Al, ag, H, w, h, 0.6, '#26231f');
    finish('treegrate', H, Al, 0.8, 0.35, 6, 0.8);
  }
  { // soil / mulch (tinted per instance for bark mulch and shell)
    const [w, h] = RES('soil'), [H, hg] = layer(w, h), [Al, ag] = layer(w, h);
    hg.drawImage(noise(w, h, 128, 200, 2), 0, 0); blotches(hg, w, h, 60, 'rgba(255,255,255,A)', 2, 8, 0.6);
    ag.fillStyle = '#3b2d21'; ag.fillRect(0, 0, w, h); blotches(ag, w, h, 180, 'rgba(98,74,46,A)', 1.5, 7, 0.8); blotches(ag, w, h, 20, 'rgba(40,40,30,A)', 4, 14, 0.6);
    finish('soil', H, Al, 0.95, 0, 4, 0.7);
  }
  { // Belgian-block cobbles
    const [w, h] = RES('cobble'), [H, hg] = layer(w, h), [Al, ag] = layer(w, h), bh = h / 6;
    hg.fillStyle = '#000'; hg.fillRect(0, 0, w, h); ag.fillStyle = '#141210'; ag.fillRect(0, 0, w, h);
    for (let row = 0; row < 6; row++) { let x = -rnd() * w * 0.2; while (x < w) { const bw = w * (0.2 + rnd() * 0.12); hg.fillStyle = '#c0c0c0'; hg.beginPath(); hg.rect(x + 3, row * bh + 3, bw - 6, bh - 6); hg.fill(); const v = 60 + rnd() * 40; ag.fillStyle = `rgb(${v},${v * 0.97},${v * 0.93})`; ag.fillRect(x + 3, row * bh + 3, bw - 6, bh - 6); x += bw; } }
    ag.globalAlpha = 0.3; ag.drawImage(noise(w, h, 128, 160, 1), 0, 0); ag.globalAlpha = 1;
    finish('cobble', H, Al, 0.8, 0, 5, 0.7);
  }
  { // granite (bed curbs)
    const [w, h] = RES('kerb'), [H, hg] = layer(w, h), [Al, ag] = layer(w, h);
    ag.fillStyle = '#6e6c68'; ag.fillRect(0, 0, w, h); ag.globalAlpha = 0.45; ag.drawImage(noise(w, h, 128, 200, 1), 0, 0); ag.globalAlpha = 1;
    blotches(ag, w, h, 14, 'rgba(18,16,14,A)', 6, 30, 0.3);
    hg.drawImage(noise(w, h, 128, 60, 1), 0, 0);
    finish('kerb', H, Al, 0.75, 0, 2, 0.3);
  }
  const tex = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; return t; };
  const atlas = {};
  for (const k in P_SLOTS) { const [x, y, w, h] = P_SLOTS[k]; atlas[k] = [(x + PAD) / A, (y + PAD) / A, (w - 2 * PAD) / A, (h - 2 * PAD) / A]; }
  return { diff: tex(D, true), nor: tex(N, false), arm: tex(R, false), atlas };
}

/**
 * @typedef {object} StreetKitHandle
 * @property {(cameraPos: THREE.Vector3, force?: boolean) => void} update  window streaming + distance culling / LOD
 *           (throttled; also runs from the batch's onBeforeRender); force: plan and stream the whole window now
 * @property {Record<string, number>} counts  placed items per kind, records / cells, live instances / cells / shadows
 * @property {Record<string, number[][]>} spots  [x, z] of the piles, cans, hydrants, boxes, barriers, pits
 * @property {THREE.BatchedMesh|null} mesh  the kit (null when nothing can be drawn: Node without a canvas)
 * @property {THREE.InstancedMesh|null} shadows  the contact shadows
 * @property {THREE.MeshStandardMaterial|null} material
 * @property {object} style  the resolved STREETKIT_STYLES preset
 * @property {boolean} scanned  the baked kit loaded (scanned props); false = procedural insets
 * @property {() => void} dispose  removes and frees the meshes, the material and the textures
 */

/**
 * Loads the kit's textures and props (or draws the procedural insets), places everything for the whole map, and
 * returns the kit (see the header). Resolves to null only when the world has no road network.
 * @param {object} o
 * @param {import('./MapWorld.js').MapWorld} o.world  a loaded MapWorld (net, raster, props, colliders)
 * @param {THREE.Object3D} o.scene  where the batch and the shadow mesh go
 * @param {string|null} [o.url]  folder of the baked kit (street.gltf, atlas_*.jpg, atlas512/); null = procedural insets
 * @param {boolean} [o.desk=true]  desktop tier (2048 atlas, denser dressing, longer cull distances)
 * @param {string|object} [o.style='generic']  a STREETKIT_STYLES key, or an object of overrides on 'generic'
 * @param {number} [o.seed=20261111]
 * @param {number} [o.radius]  streaming window (m; default 420 desktop / 260 mobile: past the props' 170 / 95 m cull)
 * @param {number} [o.budget=600]  instances added or removed per update while the window moves
 * @param {boolean} [o.castShadow]  the batch casts into the shadow maps (default: desktop)
 * @param {boolean} [o.hideEngine=true]  hide the engine's hydrants / bins (when scanned props replace them) and its
 *        manhole / drain decals
 * @returns {Promise<StreetKitHandle|null>}
 */
export async function buildStreetKit(o) {
  const { world, scene } = o;
  const desk = o.desk !== false;
  if (!world || !world.net || !world.net.list) return null;
  const ST = { ...STREETKIT_STYLES.generic, ...(typeof o.style === 'string' ? STREETKIT_STYLES[o.style] || {} : o.style || {}) };
  const R = mulberry32((o.seed ?? 20261111) >>> 0);
  const pick = (list) => { let t = 0; for (const e of list) t += e[1]; let u = R() * t; for (const e of list) { u -= e[1]; if (u <= 0) return e[0]; } return list[list.length - 1][0]; };

  // ---------------------------------------------------------------- textures + props (baked) or procedural insets
  let diff = null, nor = null, arm = null, AT = null, geo = {}, scanned = false;
  if (o.url) {
    const dir = o.url.endsWith('/') ? o.url : `${o.url}/`, tdir = desk ? dir : `${dir}atlas512/`;
    const tl = new THREE.TextureLoader();
    const tex = (f, srgb) => new Promise((res) => tl.load(tdir + f, (t) => { t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = desk ? 8 : 4; t.needsUpdate = true; res(t); }, undefined, () => res(null)));
    const [gltf, d0, n0, a0] = await Promise.all([
      new GLTFLoader().loadAsync(`${dir}street.gltf`).catch((e) => { console.warn('[StreetKit] kit failed to load, procedural insets instead', e && e.message); return null; }),
      tex('atlas_diff.jpg', true), tex('atlas_nor.jpg', false), tex('atlas_arm.jpg', false),
    ]);
    if (gltf && d0 && gltf.parser.json.asset && gltf.parser.json.asset.extras && gltf.parser.json.asset.extras.atlas) {
      diff = d0; nor = n0; arm = a0; AT = gltf.parser.json.asset.extras.atlas; scanned = true;
      gltf.scene.traverse((m) => { if (m.isMesh) geo[m.name] = m.geometry; });
    }
  }
  if (!AT) {
    const P = proceduralAtlas();
    if (P) { diff = P.diff; nor = P.nor; arm = P.arm; AT = P.atlas; }
  }
  const drawn = !!AT;
  const uvOf = (name, u, v) => { const r = (AT && (AT[name] || AT.plate)) || [0, 0, 1, 1]; return [r[0] + u * r[2], r[1] + v * r[3]]; };
  const hasProp = (n) => scanned && !!geo[n];

  const counts = { manholes: 0, plates: 0, valves: 0, grates: 0, vaults: 0, hatches: 0, pits: 0, hydrants: 0, cans: 0, piles: 0, bags: 0, barriers: 0, boxes: 0, metersHidden: 0, shadows: 0, records: 0 };
  const raster = world.raster, net = world.net, props = world.props;
  const sw = (x, z) => !!(raster && raster.get(x, z) & RBIT.SIDEWALK);
  const isRoad = (x, z) => !!(raster && raster.get(x, z) & RBIT.ROAD);
  const isBld = (x, z) => !!(raster && raster.get(x, z) & RBIT.BUILDING);
  const gy = (x, z) => world.getGroundHeight(x, z);
  const mine = new Grid(4);
  const onRamp = (x, z, r) => !!(props && props.onRamp && props.onRamp(x, z, r)); // street styles: keep off the kerb ramps and tactile pads
  const busy = (x, z, r) => mine.near(x, z, r) || onRamp(x, z, r) || (props && props.grid && props.grid.near(x, z, r)) || (props && props.treeGrid && props.treeGrid.near(x, z, r + 0.4));
  const spots = { piles: [], cans: [], hydrants: [], boxes: [], barriers: [], pits: [] };

  // ---------------------------------------------------------------- records (bucketed by streaming cell)
  const cells = new Map(); // key -> { cx, cz, rec: [], blobs: [], live: false, ids: null }
  const cellOf = (x, z) => { const i = Math.floor(x / CELL), j = Math.floor(z / CELL), k = `${i},${j}`; let c = cells.get(k); if (!c) cells.set(k, c = { cx: (i + 0.5) * CELL, cz: (j + 0.5) * CELL, rec: [], blobs: [], live: false, ids: null }); return c; };
  const _n = new THREE.Vector3();
  /** Ground normal at (x, z) for a flat piece (finite differences of the drawn surface). */
  const slope = (x, z) => { const e = 0.4, gx = (gy(x + e, z) - gy(x - e, z)) / (2 * e), gz = (gy(x, z + e) - gy(x, z - e)) / (2 * e); return Math.abs(gx) < 0.25 && Math.abs(gz) < 0.25 ? [gx, gz] : [0, 0]; };
  // a record: geometry key, position, yaw (+ tilt / roll for props, ground slope for flat pieces), scale, colour
  const put = (g, x, y, z, yaw, s = 1, extra = {}) => { cellOf(x, z).rec.push({ g, x, y, z, yaw, sx: s, sy: s, sz: s, ...extra }); counts.records++; };
  const flat = (g, x, z, lift, yaw, sx, sz, extra = {}) => { const [gx, gz] = slope(x, z); cellOf(x, z).rec.push({ g, x, y: gy(x, z) + lift, z, yaw, sx, sy: 1, sz, flat: true, gx, gz, ...extra }); counts.records++; };
  const blob = (x, y, z, yaw, sx, sz, k) => { cellOf(x, z).blobs.push([x, y, z, yaw, sx * k, sz * k]); counts.shadows++; };
  const yawAlong = (dx, dz) => Math.atan2(-dz, dx); // local +X onto (dx, dz)
  const ROAD_LIFT = 0.006, WALK_LIFT = 0.004;

  // ---------------------------------------------------------------- hide / thin the engine's own kinds
  const types = props && props.F ? [...props.F.types.entries()] : [];
  const engineAt = {};
  for (const [type, list] of types) engineAt[type] = list;
  if (o.hideEngine !== false && props) {
    const hide = [];
    if (hasProp('hydrant')) hide.push('hydrant');
    if (hasProp('can')) hide.push('trashCan');
    if (hide.length && props.hideFurniture) props.hideFurniture(hide);
    if (ST.hideMeters > 0 && props.hideFurniture) counts.metersHidden = props.hideFurniture(['meter'], () => R() < ST.hideMeters).length;
  }
  const engineManholes = [];
  if (o.hideEngine !== false && drawn && props && props.hideDecals) for (const d of props.hideDecals(['manhole', 'drain'])) if (d.a === 'manhole') engineManholes.push(d);

  // ---------------------------------------------------------------- road insets
  const manhole = (x, z, inRoad) => {
    const lift = inRoad ? ROAD_LIFT : WALK_LIFT, rot = R() * 6.283;
    if (R() < ST.patchRing) { const pr = 0.62 + R() * 0.12; flat('ring', x, z, lift - 0.001, rot, pr, pr); }
    if (R() < ST.manholeScan && hasProp('manhole')) put('manhole', x, gy(x, z) - 0.012, z, rot, 1.1, { flatProp: true, col: 0.5 });
    else { const r = 0.39; flat(R() < ST.mhGrid ? 'mh_grid' : 'mh_con', x, z, lift + 0.001, rot, r, r); }
    counts.manholes++;
  };
  for (const d of engineManholes) manhole(d.x, d.z, isRoad(d.x, d.z));

  const along = (Rd, s, lat) => { const [x, z, dx, dz] = samplePolyline(Rd.pts, Rd.pp, Math.max(0, Math.min(Rd.pp.L, s))); return { x: x - dz * lat, z: z + dx * lat, dx, dz }; };
  const nearInt = (Rd, s, pad) => Rd.ints.some((it) => Math.abs(it.s - s) < Math.abs(it.r) + pad);

  for (const Rd of net.list) {
    const st = Rd && Rd.st;
    if (!Rd || Rd.filler || Rd.bridge || !st || st.minor || !Rd.pp || Rd.pp.L < 8) continue;
    const L = Rd.pp.L, hw = st.hw, swW = st.sidewalk || 0, commercial = COMMERCIAL.test(st.base);
    // ---- manholes down the lanes, valve boxes, road plates
    if (hw > 2.5) {
      for (let s = 10 + R() * 30; s < L - 6; s += ST.manholeStep[0] + R() * ST.manholeStep[1]) {
        if (nearInt(Rd, s, 1.5)) continue;
        const lane = (Math.floor(R() * Math.max(1, st.lanes)) + 0.5) / Math.max(1, st.lanes);
        const p = along(Rd, s, (lane * 2 - 1) * (hw - (st.parkW || 0) - 0.6));
        if (isRoad(p.x, p.z)) manhole(p.x, p.z, true);
      }
      for (let s = 6 + R() * 20; s < L - 4; s += ST.valveStep[0] + R() * ST.valveStep[1]) {
        const side = R() < 0.5 ? -1 : 1, p = along(Rd, s, side * (hw - 0.9 - R() * 1.5));
        if (isRoad(p.x, p.z)) { flat('valve', p.x, p.z, ROAD_LIFT + 0.001, R() * 6.28, 0.13, 0.13); counts.valves++; }
      }
      if (/^(primary|secondary|trunk)$/.test(st.base)) for (let s = 30 + R() * 80; s < L - 20; s += 90 + R() * 120) {
        if (R() > ST.plates * (desk ? 1 : 0.65) || nearInt(Rd, s, 6)) continue;
        const lane = Math.floor(R() * Math.max(1, st.lanes));
        const p = along(Rd, s, ((lane + 0.5) / Math.max(1, st.lanes) * 2 - 1) * (hw - (st.parkW || 0) - 0.4));
        if (!isRoad(p.x, p.z)) continue;
        flat('roadplate', p.x, p.z, ROAD_LIFT, yawAlong(p.dx, p.dz), 1, 1);
        counts.plates++;
      }
    }
    // ---- per side: catch basins, sidewalk insets, garbage piles, corner cans
    if (!swW) continue;
    for (const side of [-1, 1]) {
      const kerbAt = (s) => {
        const a = along(Rd, s, side * (hw + 0.15)), b = along(Rd, s, side * (hw + 0.6)), c = along(Rd, s, side * (hw - 0.35));
        return sw(a.x, a.z) && sw(b.x, b.z) && !sw(c.x, c.z) && isRoad(c.x, c.z);
      };
      for (const it of Rd.ints) for (const dirS of [-1, 1]) { // catch basins in the gutter before each corner
        if (R() > ST.grates) continue;
        const s = it.s + dirS * (Math.abs(it.r) + 6 + R() * 3);
        if (s < 2 || s > L - 2 || !kerbAt(s)) continue;
        const p = along(Rd, s, side * (hw - 0.28));
        if (!isRoad(p.x, p.z)) continue;
        flat('grate', p.x, p.z, ROAD_LIFT + 0.001, yawAlong(p.dx, p.dz), 0.95, 0.5);
        counts.grates++;
      }
      for (let s = 8 + R() * 20; s < L - 8; s += 18 + R() * 30) { // vault doors, hatches, valve boxes
        if (nearInt(Rd, s, 3)) continue;
        const r = R(), v = commercial ? ST.vaults : 0;
        if (r < v) {
          const p = along(Rd, s, side * (hw + swW - 0.75));
          const ok = [[-1, -0.5], [1, -0.5], [-1, 0.5], [1, 0.5]].every(([a, b]) => sw(p.x + p.dx * a - p.dz * b, p.z + p.dz * a + p.dx * b) && !isBld(p.x + p.dx * a - p.dz * b, p.z + p.dz * a + p.dx * b));
          if (ok && !busy(p.x, p.z, 1.3)) { flat('vault', p.x, p.z, WALK_LIFT, yawAlong(p.dx, p.dz), 1.9, 0.95); counts.vaults++; }
        } else if (r < v + ST.hatches) {
          const p = along(Rd, s, side * (hw + 0.9 + R() * Math.max(0.2, swW - 1.6)));
          if (sw(p.x, p.z) && !busy(p.x, p.z, 0.7)) { flat('hatch', p.x, p.z, WALK_LIFT, yawAlong(p.dx, p.dz), 0.62, 0.62); counts.hatches++; }
        } else if (r < v + ST.hatches + ST.walkValves) {
          const p = along(Rd, s, side * (hw + 0.55));
          if (sw(p.x, p.z) && !busy(p.x, p.z, 0.4)) { flat('valve', p.x, p.z, WALK_LIFT, R() * 6.28, 0.12, 0.12); counts.valves++; }
        }
      }
      // plazas (paving that runs on past the sidewalk, away from the buildings): area drains, pull-box lids, valve boxes
      if (ST.plaza > 0 && commercial) for (let s = 6 + R() * 10; s < L - 6; s += 9 + R() * 9) {
        if (R() > ST.plaza || nearInt(Rd, s, 2)) continue;
        const p = along(Rd, s, side * (hw + swW + 1.5 + R() * 9));
        if (!sw(p.x, p.z) || isRoad(p.x, p.z) || busy(p.x, p.z, 1.2)) continue;
        if ([[1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]].some(([a, b]) => !sw(p.x + a, p.z + b) || isBld(p.x + a, p.z + b))) continue;
        const r = R(), yaw = yawAlong(p.dx, p.dz);
        if (r < 0.45) { flat('grate', p.x, p.z, WALK_LIFT, yaw, 0.6, 0.6); counts.grates++; }
        else if (r < 0.8) { flat('hatch', p.x, p.z, WALK_LIFT, yaw, 0.55, 0.85); counts.hatches++; }
        else { flat('valve', p.x, p.z, WALK_LIFT, R() * 6.28, 0.13, 0.13); counts.valves++; }
        mine.add(p.x, p.z);
      }
      // garbage at the kerb: black and clear bags in a heap, now and then a crate or flattened cardboard
      if (ST.piles > 0 && hasProp('bag') && (commercial || st.base === 'residential')) for (let s = desk ? 10 + R() * 24 : 12 + R() * 30; s < L - 10; s += (desk ? 18 : 26) + R() * (desk ? 30 : 40)) {
        if (R() > ST.piles * (desk ? 1 : 0.4) || nearInt(Rd, s, 4)) continue;
        const p = along(Rd, s, side * (hw + 0.62 + R() * 0.25));
        if (!sw(p.x, p.z) || busy(p.x, p.z, 1.6) || !kerbAt(s)) continue;
        pile(p, side);
      }
      if (hasProp('can')) for (const it of Rd.ints) { // litter cans at the corners
        if (R() > ST.canChance * (desk ? 1 : 0.4) || !commercial) continue;
        const dS = (R() < 0.5 ? -1 : 1) * (Math.abs(it.r) + 3.5 + R() * 2);
        const p = along(Rd, it.s + dS, side * (hw + 0.6));
        if (it.s + dS < 1 || it.s + dS > L - 1 || !sw(p.x, p.z) || busy(p.x, p.z, 1.2)) continue;
        can(p.x, p.z, R() * 6.28, true);
      }
    }
  }

  function pile(p, side) {
    const n = 3 + Math.floor(R() * (desk ? 7 : 4)), ox = -p.dz * side, oz = p.dx * side;
    for (let i = 0; i < n; i++) {
      const a = (R() - 0.5) * 2.2, b = (R() - 0.5) * 0.7, x = p.x + p.dx * a + ox * b, z = p.z + p.dz * a + oz * b;
      const onTop = i > 3 && R() < 0.6, clear = R() < 0.28 && hasProp('bagclear');
      put(clear ? 'bagclear' : 'bag', x, gy(x, z) + (onTop ? 0.28 : -0.01), z, R() * 6.28, 0.85 + R() * 0.4, { tilt: (R() - 0.5) * (onTop ? 0.7 : 0.25), roll: (R() - 0.5) * 0.3, col: clear ? null : 0.75 + R() * 0.4 });
      counts.bags++;
    }
    const r = R();
    if (r < 0.3 && hasProp('crate')) { const a = (R() - 0.5) * 2, x = p.x + p.dx * a + ox * 0.5, z = p.z + p.dz * a + oz * 0.5; put('crate', x, gy(x, z), z, R() * 6.28, 1); if (R() < 0.5) put('crate', x, gy(x, z) + 0.255, z, R() * 6.28, 1); }
    else if (r < 0.55 && hasProp('box')) { const a = (R() - 0.5) * 2, x = p.x + p.dx * a + ox * 0.45, z = p.z + p.dz * a + oz * 0.45; put('box', x, gy(x, z), z, R() * 6.28, 0.9 + R() * 0.3, { tilt: (R() - 0.5) * 0.2 }); }
    blob(p.x + ox * 0.05, gy(p.x, p.z), p.z + oz * 0.05, Math.atan2(p.dx, p.dz), 1.5, 3.2, 0.95);
    mine.add(p.x, p.z); mine.add(p.x + p.dx, p.z + p.dz); mine.add(p.x - p.dx, p.z - p.dz);
    const y = gy(p.x, p.z), ax = Math.abs(p.dx), az = Math.abs(p.dz);
    world.colliders.add(p.x - ax * 1.1 - az * 0.4, y - 0.2, p.x + ax * 1.1 + az * 0.4, y + 0.55, p.z - az * 1.1 - ax * 0.4, p.z + az * 1.1 + ax * 0.4, 3);
    counts.piles++; spots.piles.push([p.x, p.z]);
  }
  function can(x, z, yaw, collide) {
    put(pick(ST.cans), x, gy(x, z), z, yaw, 0.95 + R() * 0.1);
    blob(x, gy(x, z), z, 0, 0.95, 0.95, 0.9);
    mine.add(x, z); spots.cans.push([x, z]);
    if (collide) { const y = gy(x, z); world.colliders.add(x - 0.3, y - 0.2, x + 0.3, y + 0.92, z - 0.3, z + 0.3, 3); }
    counts.cans++;
  }

  // ---------------------------------------------------------------- hydrants (OSM nodes first) and the engine's bins
  if (hasProp('hydrant')) {
    const hy = (x, y, z, yaw) => { put(pick(ST.hydrants), x, y, z, yaw, 1.08); blob(x, y, z, 0, 0.95, 0.95, 1); mine.add(x, z); counts.hydrants++; spots.hydrants.push([x, z]); };
    for (const h of engineAt.hydrant || []) hy(h.x, h.y, h.z, h.yaw + Math.PI / 2); // Props put the map's OSM hydrants first
  }
  if (hasProp('can')) for (const h of engineAt.trashCan || []) can(h.x, h.z, h.yaw, false);

  // ---------------------------------------------------------------- tree pits / beds (every sidewalk tree trunk)
  const seg = (x, z, r) => { let best = null, bd = r * r; net.segHash.forEachNear(x, z, r, (sg) => { if (!sg.road || sg.road.st.minor) return; const dx = sg.bx - sg.ax, dz = sg.bz - sg.az, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - sg.ax) * dx + (z - sg.az) * dz) / L2)), d = (sg.ax + dx * t - x) ** 2 + (sg.az + dz * t - z) ** 2; if (d < bd) { bd = d; best = sg; } }); return best; };
  const frames = new Map(); // size key -> geometry key
  const frameKey = (kind, len, wid) => { const k = `${kind}:${len.toFixed(2)}x${wid.toFixed(2)}`; frames.set(k, { kind, len, wid }); return k; };
  for (const b of world.colliders.boxes || []) {
    if (b.kind !== 2) continue;
    const x = (b.minX + b.maxX) / 2, z = (b.minZ + b.maxZ) / 2;
    if (!sw(x, z)) continue;
    const sg = seg(x, z, 14); if (!sg) continue;
    const L = Math.hypot(sg.bx - sg.ax, sg.bz - sg.az) || 1, dx = (sg.bx - sg.ax) / L, dz = (sg.bz - sg.az) / L, yaw = yawAlong(dx, dz);
    const k = pick(ST.pits), [bl, bw] = ST.bed;
    if (onRamp(x, z, 0.6)) continue; // a pit or bed never runs onto a kerb ramp
    // a bed must fit on the paving (the long side along the kerb): shrink it until its corners are sidewalk
    let len = k === 'grate' ? 1.5 : bl, wid = k === 'grate' ? 1.5 : bw;
    const fits = (l, w) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([a, c]) => sw(x + dx * a * l / 2 - dz * c * w / 2, z + dz * a * l / 2 + dx * c * w / 2));
    for (let t = 0; t < 3 && !fits(len, wid); t++) { len *= 0.82; wid *= 0.88; }
    if (!fits(len, wid)) continue;
    if (k === 'grate') flat('treegrate', x, z, WALK_LIFT, yaw, len, wid);
    else if (k === 'cobble') { flat('cobble15', x, z, WALK_LIFT, yaw, 1.8, 1.25); flat('soil', x, z, WALK_LIFT + 0.002, yaw, 0.8, 0.6); flat(frameKey('pit', 1.8, 1.25), x, z, WALK_LIFT, yaw, 1, 1); }
    else {
      const tint = k === 'mulch' ? ST.mulchTint : k === 'shell' ? ST.shellTint : null;
      flat('soil', x, z, WALK_LIFT + (ST.bedCurb ? 0.012 : 0), yaw, len, wid, tint ? { tint } : {});
      const curb = ST.bedCurb && k !== 'soil';
      flat(frameKey(curb ? 'curb' : 'pit', len, wid), x, z, WALK_LIFT, yaw, 1, 1, curb ? { tint: ST.curbTint } : {});
    }
    counts.pits++; spots.pits.push([x, z]);
  }

  // ---------------------------------------------------------------- Jersey barriers across the pedestrian plaza ends
  if (hasProp('barrier')) for (const Rd of net.list) {
    if (!Rd || Rd.filler || Rd.st.cls !== 'pedestrian' || !Rd.pp || Rd.pp.L < 6) continue;
    for (const s of [1.6, Rd.pp.L - 1.6]) {
      if (R() > ST.barriers) continue;
      const p = along(Rd, s, 0);
      let traffic = false;
      net.segHash.forEachNear(p.x, p.z, 7, (sg) => { if (sg.road && sg.road !== Rd && !sg.road.st.minor && sg.road.st.drivable && sg.road.st.base !== 'service') traffic = true; });
      if (!traffic) continue;
      const W = Math.min(Rd.st.hw, 9), n = Math.max(2, Math.round((W * 2) / 2.4));
      for (let i = 0; i < n; i++) {
        if (R() < 0.15) continue;
        const q = along(Rd, s, (i + 0.5 - n / 2) * 2.4);
        if (busy(q.x, q.z, 0.9)) continue;
        const yaw = Math.atan2(-q.dz, q.dx) + Math.PI / 2 + (R() - 0.5) * 0.12, y = gy(q.x, q.z);
        put('barrier', q.x, y, q.z, yaw, 1); blob(q.x, y, q.z, yaw, 2.1, 0.75, 1);
        const ex = Math.abs(Math.cos(yaw)) * 0.8 + 0.25, ez = Math.abs(Math.sin(yaw)) * 0.8 + 0.25;
        world.colliders.add(q.x - ex, y - 0.2, q.x + ex, y + 1.1, q.z - ez, q.z + ez, 3);
        mine.add(q.x, q.z); counts.barriers++; spots.barriers.push([q.x, q.z]);
      }
    }
  }

  // ---------------------------------------------------------------- signal controller boxes by a corner pole
  if (hasProp('ubox')) {
    const done = new Grid(16);
    for (const pp of (props && props._sigPolePts) || []) {
      const [x, z] = pp;
      if (done.near(x, z, 22) || R() > ST.boxes) continue;
      const sg = seg(x, z, 20); if (!sg) continue;
      const L = Math.hypot(sg.bx - sg.ax, sg.bz - sg.az) || 1, dx = (sg.bx - sg.ax) / L, dz = (sg.bz - sg.az) / L;
      let nx = -dz, nz = dx; if ((x - sg.ax) * nx + (z - sg.az) * nz < 0) { nx = -nx; nz = -nz; }
      const bx = x + nx * 0.9 + dx * 0.7, bz = z + nz * 0.9 + dz * 0.7;
      if (!sw(bx, bz) || isBld(bx, bz) || busy(bx, bz, 0.7)) continue;
      const yaw = Math.atan2(nx, nz) + Math.PI, y = gy(bx, bz);
      put('ubox', bx, y, bz, yaw, 1.05); blob(bx, y, bz, yaw, 0.85, 0.75, 1);
      world.colliders.add(bx - 0.32, y - 0.2, bx + 0.32, y + 1.18, bz - 0.32, bz + 0.32, 3);
      mine.add(bx, bz); done.add(x, z); counts.boxes++; spots.boxes.push([bx, bz]);
    }
  }

  // ---------------------------------------------------------------- contact shadows: kept engine furniture + parked cars
  const BLOB = { meter: [0.45, 0.45, 0.8], mailbox: [0.9, 0.9, 0.9], newsBox: [0.9, 0.8, 0.85], bench: [2.0, 0.9, 0.8], bikeRack: [1.2, 0.5, 0.5],
    planter: [1.5, 1.0, 0.85], signPost: [0.35, 0.35, 0.7], cobra: [0.6, 0.6, 0.8], cobraRes: [0.55, 0.55, 0.8], mastPole: [0.7, 0.7, 0.85], pedPole: [0.5, 0.5, 0.8],
    acorn: [0.6, 0.6, 0.8], lantern: [0.6, 0.6, 0.8], bollard: [0.4, 0.4, 0.8], aframe: [0.8, 0.6, 0.7], pot: [0.8, 0.8, 0.85], cafeSet: [1.6, 1.6, 0.6], shelter: [3.6, 1.8, 0.55],
    utilityPole: [0.6, 0.6, 0.8], utilityPoleTx: [0.6, 0.6, 0.8], pathOfGold: [0.8, 0.8, 0.8], doubleGlobe: [0.6, 0.6, 0.8], hydrant: [0.95, 0.95, 1], trashCan: [0.95, 0.95, 0.9] };
  for (const [type, list] of types) {
    const b = BLOB[type]; if (!b) continue;
    for (const it of list) { if (it._hidden) continue; blob(it.x, it.y, it.z, it.yaw || 0, b[0], b[1], b[2]); }
  }
  if (props && props.parked) {
    const P = props.parked, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), e = new THREE.Euler();
    for (let i = 0; i < P.ids.length; i++) {
      P.mesh.getMatrixAt(P.ids[i], m4); m4.decompose(v, q, sc); e.setFromQuaternion(q, 'YXZ');
      blob(P.x[i], gy(P.x[i], P.z[i]), P.z[i], e.y, 2.5, 5.6, 0.95);
    }
  }
  for (const g of Object.values(geo)) if (!g.attributes.normal) g.computeVertexNormals();

  // ---------------------------------------------------------------- the batch: every geometry once, instances streamed
  /** @type {StreetKitHandle} */
  const kit = { counts, spots, mesh: null, shadows: null, material: null, style: ST, scanned, update: () => {}, dispose: () => {} };
  if (!drawn) { // nothing to draw (Node without a canvas): placement, colliders and counts only
    kit.counts.cells = cells.size;
    return kit;
  }
  const pieces = {
    mh_con: () => discGeo(uvOf, 'mh_con'), mh_grid: () => discGeo(uvOf, 'mh_grid'), valve: () => discGeo(uvOf, 'valve', 12),
    ring: () => discGeo(uvOf, 'ring', 22, 0.53, 1), grate: () => rectGeo(uvOf, 'grate'), vault: () => rectGeo(uvOf, 'vault'),
    hatch: () => rectGeo(uvOf, 'hatch'), treegrate: () => rectGeo(uvOf, 'treegrate'), soil: () => rectGeo(uvOf, 'soil'),
    cobble15: () => rectGeo(uvOf, 'cobble', 0, 1.5, 0, 1), roadplate: () => plateGeo(uvOf),
  };
  for (const [k, f] of frames) pieces[k] = () => faceNormals(f.kind === 'curb' ? bedCurbGeo(uvOf, f.len, f.wid) : pitFrameGeo(uvOf, f.len, f.wid));
  const used = new Set();
  for (const c of cells.values()) for (const r of c.rec) used.add(r.g);
  const srcGeo = {};
  for (const n of used) {
    if (pieces[n]) srcGeo[n] = faceNormals(pieces[n]());
    else if (geo[n]) { srcGeo[n] = geo[n]; if (geo[`${n}_lod1`]) srcGeo[`${n}_lod1`] = geo[`${n}_lod1`]; }
  }
  let maxV = 0, maxI = 0;
  for (const g of Object.values(srcGeo)) { maxV += g.attributes.position.count; maxI += g.index ? g.index.count : g.attributes.position.count; }
  const mat = new THREE.MeshStandardMaterial({
    map: diff, normalMap: nor, roughnessMap: arm, metalnessMap: arm, aoMap: arm, aoMapIntensity: 0.9,
    roughness: 0.85, metalness: 1, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
  });
  mat.normalScale.set(1, -1); // atlas normals are OpenGL (green up) in an image-space (v down) uv set
  mat.name = 'street-kit';
  let cap = 256;
  const bm = new THREE.BatchedMesh(cap, Math.max(3, maxV), Math.max(3, maxI), mat);
  bm.name = 'street-kit';
  const gid = {};
  for (const [n, g] of Object.entries(srcGeo)) gid[n] = bm.addGeometry(g);
  const tris = {};
  for (const [n, g] of Object.entries(srcGeo)) tris[n] = (g.index ? g.index.count : g.attributes.position.count) / 3;
  for (const g of Object.values(srcGeo)) g.dispose(); // the batch holds its own copy
  for (const g of Object.values(geo)) g.dispose();
  bm.perObjectFrustumCulled = true; bm.sortObjects = false; bm.frustumCulled = false;
  bm.castShadow = o.castShadow ?? desk; bm.receiveShadow = true; // daylight: the props throw sun shadows too (desktop)
  scene.add(bm);
  kit.mesh = bm; kit.material = mat;

  // contact shadows: one instanced quad per blob of the live cells
  let nBlobs = 0;
  for (const c of cells.values()) nBlobs += c.blobs.length;
  let shadows = null;
  {
    const S = 64, cv = document.createElement('canvas'); cv.width = cv.height = S;
    const g = cv.getContext('2d');
    let bt = null;
    if (g && typeof g.createRadialGradient === 'function') {
      const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
      gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.3, 'rgba(0,0,0,0.85)'); gr.addColorStop(0.65, 'rgba(0,0,0,0.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, S, S); bt = new THREE.CanvasTexture(cv);
    }
    const sm = new THREE.MeshBasicMaterial({ map: bt, transparent: true, depthWrite: false, color: 0x000000, opacity: desk ? 0.82 : 0.75, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
    shadows = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), sm, Math.max(1, nBlobs));
    shadows.count = 0; shadows.name = 'street-kit-contact-shadows'; shadows.renderOrder = 1; shadows.castShadow = false; shadows.receiveShadow = false;
    shadows.frustumCulled = false;
    scene.add(shadows);
    kit.shadows = shadows;
  }

  // ---------------------------------------------------------------- streaming + distance culling / LOD
  const RAD = o.radius ?? (desk ? 420 : 260), BUDGET = o.budget ?? 600;
  const PROP_FAR = desk ? 170 : 95, LOD_DIST = desk ? 22 : 12, FLAT_FAR = desk ? 115 : 75, MH_FAR = desk ? 110 : 60;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e = new THREE.Euler(), P = new THREE.Vector3(), Sc = new THREE.Vector3(), col = new THREE.Color();
  const live = new Set(); // cells whose records are instances
  const winC = new THREE.Vector3(1e9, 0, 1e9);
  const queue = []; // [cell, add?]
  let liveInst = 0;
  const addCell = (c) => {
    c.ids = new Int32Array(c.rec.length); c.st = new Int8Array(c.rec.length).fill(9);
    c.g0 = new Int32Array(c.rec.length); c.g1 = new Int32Array(c.rec.length); c.far2 = new Float32Array(c.rec.length);
    for (let i = 0; i < c.rec.length; i++) {
      const it = c.rec[i], g0 = gid[it.g];
      if (g0 === undefined) { c.ids[i] = -1; continue; }
      if (liveInst >= cap) { cap = Math.ceil(cap * 1.6) + 64; bm.setInstanceCount(cap); }
      const id = bm.addInstance(g0); liveInst++;
      if (it.flat) {
        _n.set(-it.gx, 1, -it.gz).normalize();
        q.setFromUnitVectors(UP, _n).multiply(q2.setFromAxisAngle(UP, it.yaw));
      } else q.setFromEuler(e.set(it.tilt || 0, it.yaw, it.roll || 0, 'YXZ'));
      bm.setMatrixAt(id, m4.compose(P.set(it.x, it.y, it.z), q, Sc.set(it.sx, it.sy, it.sz)));
      if (it.tint) bm.setColorAt(id, col.setRGB(it.tint[0], it.tint[1], it.tint[2]));
      else if (it.col) bm.setColorAt(id, col.setRGB(it.col, it.col, it.col));
      const lod = !it.flat && !it.flatProp && gid[`${it.g}_lod1`] !== undefined;
      c.ids[i] = id; c.g0[i] = g0; c.g1[i] = lod ? gid[`${it.g}_lod1`] : -1;
      const far = it.flat ? FLAT_FAR : it.flatProp ? MH_FAR : PROP_FAR; c.far2[i] = far * far;
    }
    c.live = true; live.add(c);
  };
  const removeCell = (c) => {
    for (let i = 0; i < c.ids.length; i++) if (c.ids[i] >= 0) { bm.deleteInstance(c.ids[i]); liveInst--; }
    c.ids = null; c.st = null; c.g0 = c.g1 = c.far2 = null; c.live = false; live.delete(c);
  };
  const writeShadows = () => {
    let k = 0;
    for (const c of live) for (const [x, y, z, yaw, sx, sz] of c.blobs) {
      q.setFromAxisAngle(UP, yaw);
      shadows.setMatrixAt(k++, m4.compose(P.set(x, y + 0.012, z), q, Sc.set(sx, 1, sz)));
    }
    shadows.count = k; shadows.instanceMatrix.needsUpdate = true;
    counts.liveShadows = k;
  };
  const planWindow = (cam) => {
    winC.set(cam.x, 0, cam.z);
    const inR = (RAD + PRE) ** 2, outR = (RAD + 2 * PRE) ** 2;
    queue.length = 0;
    for (const c of cells.values()) {
      const d2 = (c.cx - cam.x) ** 2 + (c.cz - cam.z) ** 2;
      if (!c.live && d2 < inR) queue.push([c, true, d2]);
      else if (c.live && d2 > outR) queue.push([c, false, d2]);
    }
    queue.sort((a, b) => (a[1] === b[1] ? a[2] - b[2] : a[1] ? -1 : 1)); // nearest additions first, then removals
  };
  const stream = (all) => {
    if (!queue.length) return false;
    let n = 0;
    while (queue.length && (all || n < BUDGET)) {
      const [c, add] = queue.shift();
      if (add && !c.live) { addCell(c); n += c.rec.length + 1; } else if (!add && c.live) { removeCell(c); n += c.ids ? c.ids.length : 1; }
    }
    writeShadows();
    counts.liveCells = live.size; counts.liveInstances = liveInst;
    return true;
  };
  const last = new THREE.Vector3(1e9, 0, 0);
  let lastT = -1e9;
  const update = (cam, force = false) => {
    if (!cam) return;
    let moved = false;
    if (force || (cam.x - winC.x) ** 2 + (cam.z - winC.z) ** 2 > (PRE * 0.75) ** 2) { planWindow(cam); moved = true; }
    const streamed = stream(force || live.size === 0);
    const now = performance.now();
    if (!force && !moved && !streamed && now - lastT < 400 && last.distanceToSquared(cam) < 25) return;
    lastT = now; last.copy(cam);
    const lod2 = LOD_DIST * LOD_DIST;
    for (const c of live) {
      const rec = c.rec, ids = c.ids, sts = c.st, g1 = c.g1, far2 = c.far2;
      for (let i = 0; i < rec.length; i++) {
        if (ids[i] < 0) continue;
        const it = rec[i], d2 = (it.x - cam.x) ** 2 + (it.y - cam.y) ** 2 + (it.z - cam.z) ** 2;
        const s = d2 > far2[i] ? -1 : g1[i] >= 0 && d2 > lod2 ? 1 : 0;
        if (s === sts[i]) continue;
        if (s < 0) bm.setVisibleAt(ids[i], false);
        else {
          if (sts[i] < 0 || sts[i] === 9) bm.setVisibleAt(ids[i], true);
          if (g1[i] >= 0) bm.setGeometryIdAt(ids[i], s === 0 ? c.g0[i] : g1[i]);
        }
        sts[i] = s;
      }
    }
  };
  const own = bm.onBeforeRender;
  bm.onBeforeRender = function (renderer, scn, camera, ...rest) { update(camera.position); return own.call(this, renderer, scn, camera, ...rest); };
  kit.update = update;
  kit.dispose = () => {
    scene.remove(bm); scene.remove(shadows);
    bm.dispose(); mat.dispose(); for (const t of [diff, nor, arm]) if (t) t.dispose();
    shadows.geometry.dispose(); if (shadows.material.map) shadows.material.map.dispose(); shadows.material.dispose();
  };
  let trisAll = 0;
  for (const c of cells.values()) for (const r of c.rec) trisAll += tris[r.g] || 0;
  counts.cells = cells.size; counts.trisAll = Math.round(trisAll); counts.geometries = Object.keys(srcGeo).length;
  console.info('[StreetKit]', o.style && typeof o.style === 'string' ? o.style : 'custom', scanned ? 'scanned kit' : 'procedural insets', counts);
  return kit;
}
