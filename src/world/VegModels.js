// Procedural tree / shrub / grass geometry for the near (full-detail) LOD. Each model is one BufferGeometry
// (bark tubes + alpha-tested leaf cards share the vegetation atlas, so a species is ONE instanced draw call).
// Attributes: position, normal, uv, color (baked AO, and in the South-East set each bough's own tint), veg = (windWeight m, leafFlag, cardRandom, flutter).
// Leaf-card normals are "crown normals": blended toward the crown-ellipsoid gradient so a crown of cards
// shades like one soft volume (the shader does not flip them on back faces).
import * as THREE from 'three';
import { mulberry32, clamp, lerp, smoothstep } from './geom.js';
import { vegUV, sheetUV, LEAF_SPRAYS, LEAF_KITE } from './VegTextures.js';
import { palmTree, planting } from './VegPlants.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const DEG = Math.PI / 180;

export class GB {
  constructor() { this.P = []; this.N = []; this.U = []; this.C = []; this.W = []; this.I = []; this.n = 0; }
  v(px, py, pz, nx, ny, nz, u, v, ao, w, leaf, rnd, fl) {
    this.P.push(px, py, pz); this.N.push(nx, ny, nz); this.U.push(u, v); this.W.push(w, leaf, rnd, fl);
    if (typeof ao === 'number') this.C.push(ao, ao, ao); else this.C.push(ao[0], ao[1], ao[2]); // (a number, or a colour)
    return this.n++;
  }
  tri(a, b, c) { this.I.push(a, b, c); }
  quad(a, b, c, d) { this.I.push(a, b, c, a, c, d); }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    g.setAttribute('veg', new THREE.Float32BufferAttribute(this.W, 4));
    g.setIndex(this.I);
    g.computeBoundingBox(); g.computeBoundingSphere();
    return g;
  }
}

/** Generalised cylinder along pts (parallel-transport frames), bark UVs (u around, v along length). */
export function tube(gb, pts, radii, sides, uv, o = {}) {
  const n = pts.length, T = [], N = [], B = [];
  for (let k = 0; k < n; k++) T.push(pts[Math.min(n - 1, k + 1)].clone().sub(pts[Math.max(0, k - 1)]).normalize());
  let nr = Math.abs(T[0].y) < 0.9 ? V(0, 1, 0).cross(T[0]).normalize() : V(1, 0, 0).cross(T[0]).normalize();
  for (let k = 0; k < n; k++) {
    if (k > 0) nr = nr.clone().sub(T[k].clone().multiplyScalar(nr.dot(T[k]))).normalize();
    N.push(nr.clone()); B.push(T[k].clone().cross(nr).normalize());
  }
  const base = gb.n, vOff = o.vOff ?? 0, vScale = o.vScale ?? 9, uSpan = o.uSpan ?? 1;
  let len = 0;
  for (let k = 0; k < n; k++) {
    if (k > 0) len += pts[k].distanceTo(pts[k - 1]);
    const v = uv.v0 + clamp(vOff + len / vScale, 0, 1) * (uv.v1 - uv.v0);
    const p = pts[k], r = radii[k], ao = o.ao ? o.ao(p.y, k / (n - 1)) : 1;
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const dx = N[k].x * c + B[k].x * s, dy = N[k].y * c + B[k].y * s, dz = N[k].z * c + B[k].z * s;
      gb.v(p.x + dx * r, p.y + dy * r, p.z + dz * r, dx, dy, dz, uv.u0 + (j / sides) * uSpan * (uv.u1 - uv.u0), v, ao, 0, 0, 0, 0);
    }
  }
  for (let k = 0; k < n - 1; k++) for (let j = 0; j < sides; j++) {
    const a = base + k * (sides + 1) + j, b = a + 1, c = a + sides + 1, d = c + 1;
    gb.tri(a, b, c); gb.tri(b, d, c);
  }
}

/**
 * Bent (V-folded) card: 6 verts / 4 tris. c centre, up/side unit vectors, hw/hh half sizes. Texture "stem"
 * end (region bottom, v1) is at -up. p: { C, Rad, sph, upMix, ao(pos), wind(pos), rnd, flutter, normal? }
 */
export function card(gb, c, up, side, hw, hh, fold, uv, p) {
  const nrm = side.clone().cross(up).normalize();
  const base = gb.n, pos = V(), g = V(), cn = V(), n = V();
  for (let row = 0; row < 2; row++) for (let col = 0; col < 3; col++) {
    const sx = col - 1, sy = row * 2 - 1;
    pos.copy(c).addScaledVector(up, hh * sy).addScaledVector(side, hw * sx);
    if (col === 1) pos.addScaledVector(nrm, fold * hw);
    if (p.normal) p.normal(pos, nrm, n);
    else {
      g.copy(pos).sub(p.C); g.x /= p.Rad.x * p.Rad.x; g.y /= p.Rad.y * p.Rad.y; g.z /= p.Rad.z * p.Rad.z;
      if (g.lengthSq() < 1e-8) g.set(0, 1, 0);
      g.normalize();
      cn.copy(nrm); if (cn.dot(g) < 0) cn.negate();
      n.copy(g).multiplyScalar(p.sph).addScaledVector(cn, 1 - p.sph);
      if (p.upMix) n.addScaledVector(UP, p.upMix);
      n.normalize();
    }
    const u = sx < 0 ? uv.u0 : sx > 0 ? uv.u1 : (uv.u0 + uv.u1) * 0.5;
    const v = sy < 0 ? uv.v1 : uv.v0;
    gb.v(pos.x, pos.y, pos.z, n.x, n.y, n.z, u, v, p.ao(pos), p.wind(pos), 1, p.rnd, p.flutter ?? 1);
  }
  gb.quad(base, base + 1, base + 4, base + 3);
  gb.quad(base + 1, base + 2, base + 5, base + 4);
}

export function randUnitPerp(up, rnd) {
  const ref = Math.abs(up.y) < 0.95 ? UP : V(1, 0, 0);
  const s0 = ref.clone().cross(up).normalize(), s1 = up.clone().cross(s0);
  const a = rnd() * Math.PI * 2;
  return s0.multiplyScalar(Math.cos(a)).add(s1.multiplyScalar(Math.sin(a)));
}

function kmeans(points, k, keyFn) {
  k = Math.max(1, Math.min(k, points.length));
  const s = points.slice().sort((a, b) => keyFn(a) - keyFn(b));
  const cents = Array.from({ length: k }, (_, i) => s[Math.floor(((i + 0.5) * s.length) / k)].clone());
  const asg = new Array(points.length).fill(0);
  for (let it = 0; it < 8; it++) {
    points.forEach((p, j) => { let b = 0, bd = Infinity; cents.forEach((c, i) => { const d = c.distanceToSquared(p); if (d < bd) { bd = d; b = i; } }); asg[j] = b; });
    cents.forEach((c, i) => { const m = points.filter((_, j) => asg[j] === i); if (m.length) { c.set(0, 0, 0); m.forEach((p) => c.add(p)); c.multiplyScalar(1 / m.length); } });
  }
  return cents.map((c, i) => ({ c, members: points.filter((_, j) => asg[j] === i) })).filter((g) => g.members.length);
}

// ------------------------------------------------------------------ broadleaf crowns (London plane, ficus, oak, Monterey cypress)
function broadleaf(o) {
  const rnd = mulberry32(o.seed);
  const gb = new GB();
  const bark = vegUV(o.bark), leaf = vegUV(o.leaf);
  const C = V((rnd() - 0.5) * o.rx * 0.1, o.cy, (rnd() - 0.5) * o.rz * 0.1);
  const Rad = V(o.rx, o.ry, o.rz);
  const top = o.cy + o.ry, crownBottom = o.cy - o.ry;
  // 1. leaf-cluster anchors on a lumpy ellipsoid shell
  const anchors = [], ph = [rnd() * 6.28, rnd() * 6.28, rnd() * 6.28];
  let minD = o.card * 0.52, tries = 0;
  while (anchors.length < o.cards && tries < 40000) {
    tries++; if (tries % 3000 === 0) minD *= 0.92;
    const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, s = Math.sqrt(1 - u * u);
    const d = V(s * Math.cos(th), u, s * Math.sin(th));
    if (d.y < -0.45 && rnd() < 0.65) continue;
    const lump = 1 + 0.1 * Math.sin(3 * th + ph[0]) + 0.07 * Math.sin(2 * th + 3 * u + ph[1]) + 0.05 * Math.sin(5 * u + ph[2]);
    const sh = o.shell ?? 0.6;
    const r = (sh + (1 - sh) * Math.sqrt(rnd())) * lump;
    const tap = o.taper ? 1 - o.taper * (d.y + 1) * 0.5 : 1; // narrower toward the top (a pyramidal crown)
    const q = V(C.x + d.x * Rad.x * r * tap, C.y + d.y * Rad.y * r, C.z + d.z * Rad.z * r * tap);
    if (o.flatTop && q.y > top - o.card * 0.5) q.y = top - o.card * 0.5 - rnd() * 0.5;
    if (q.y < o.trunkH + o.card * 0.4) continue;
    let ok = true;
    for (const a of anchors) if (a.distanceToSquared(q) < minD * minD) { ok = false; break; }
    if (ok) anchors.push(q);
  }
  // 2. trunk with root flare (buried 0.6 m so slopes never show a gap)
  const tp = [], tr = [];
  const lean = V((rnd() - 0.5) * 0.3, 0, (rnd() - 0.5) * 0.3);
  const tN = 5, tTop = o.trunkH + 0.35;
  for (let k = 0; k <= tN; k++) {
    const t = k / tN, y = -0.6 + (tTop + 0.6) * t;
    tp.push(V(lean.x * t * t + Math.sin(t * 3 + ph[0]) * 0.03, y, lean.z * t * t + Math.cos(t * 3 + ph[1]) * 0.03));
    tr.push(o.trunkR * (1 - 0.2 * t) * (y < 0.35 ? 1 + 0.5 * Math.pow((0.35 - y) / 0.95, 1.5) : 1));
  }
  tube(gb, tp, tr, 7, bark, { vScale: 9, vOff: rnd() * 0.15, ao: (y) => 0.7 + 0.3 * smoothstep(-0.3, 1.6, y) });
  const fork = tp[tN].clone();
  // 3. scaffold limbs toward anchor clusters, twigs toward sub-clusters, leaf cards on the anchors
  const groups = kmeans(anchors, o.limbs, (p) => Math.atan2(p.z - fork.z, p.x - fork.x));
  const r0 = o.trunkR * (o.limbR ?? 0.6);
  const aoFn = (p) => {
    const dx = (p.x - C.x) / Rad.x, dy = (p.y - C.y) / Rad.y, dz = (p.z - C.z) / Rad.z;
    const rn = Math.sqrt(dx * dx + dy * dy + dz * dz);
    return (0.6 + 0.4 * smoothstep(0.15, 1.0, rn)) * (0.8 + 0.2 * clamp((p.y - crownBottom) / (top - crownBottom), 0, 1));
  };
  const windFn = (p) => o.wind * Math.pow(clamp((p.y - o.trunkH * 0.8) / (top - o.trunkH * 0.8), 0, 1), 1.3);
  const cp = { C, Rad, sph: o.sph ?? 0.78, upMix: o.upMix ?? 0.12, ao: aoFn, wind: windFn };
  for (const g of groups) {
    const S = fork.clone().add(V(0, -0.3 - rnd() * 0.25, 0));
    const dir = g.c.clone().sub(S);
    const L = dir.length() * (o.reach ?? 0.72);
    dir.normalize();
    const E = S.clone().addScaledVector(dir, L);
    const j1 = randUnitPerp(dir, rnd).multiplyScalar(L * 0.06), j2 = randUnitPerp(dir, rnd).multiplyScalar(L * 0.05);
    const pts = [S, S.clone().lerp(E, 0.36).add(V(0, L * 0.07, 0)).add(j1), S.clone().lerp(E, 0.7).add(V(0, L * 0.05, 0)).add(j2), E];
    tube(gb, pts, [r0, r0 * 0.74, r0 * 0.5, r0 * 0.28], 5, bark, { vScale: 9, vOff: rnd() * 0.3, uSpan: 0.6, ao: () => 0.68 });
    const subs = kmeans(g.members, Math.min(o.twigs, g.members.length), (p) => p.y + p.x * 0.3);
    for (const sg of subs) {
      // attach on the limb at the point nearest the sub-cluster (t >= 0.45)
      let best = pts[3], bd = Infinity;
      for (let t = 0.45; t <= 1.001; t += 0.11) {
        const seg = t * 3, i = Math.min(2, Math.floor(seg)), f = seg - i;
        const q = pts[i].clone().lerp(pts[i + 1], f);
        const d = q.distanceToSquared(sg.c);
        if (d < bd) { bd = d; best = q; }
      }
      const tE = best.clone().lerp(sg.c, 0.75);
      tube(gb, [best, tE], [r0 * 0.28, r0 * 0.08], 3, bark, { vScale: 9, vOff: rnd() * 0.5, uSpan: 0.3, ao: () => 0.6 });
      for (const a of sg.members) {
        const stem = a.clone().sub(tE); if (stem.lengthSq() < 1e-4) stem.set(0, 1, 0); stem.normalize();
        const out = a.clone().sub(C).divide(Rad).normalize();
        let up, side;
        if (o.padTilt && rnd() < (o.padFrac ?? 0.7)) {
          // layered, near-horizontal foliage pad (Monterey cypress): long axis horizontal & outward
          const h = V(out.x, 0, out.z); if (h.lengthSq() < 1e-4) h.set(1, 0, 0); h.normalize();
          const ya = (rnd() - 0.5) * 1.2, c = Math.cos(ya), sn = Math.sin(ya);
          const hx = h.x * c - h.z * sn, hz = h.x * sn + h.z * c;
          const tilt = (o.padTilt[0] + rnd() * (o.padTilt[1] - o.padTilt[0])) * DEG;
          up = V(hx * Math.cos(tilt), Math.sin(tilt), hz * Math.cos(tilt));
          side = V(-hz, 0, hx);
        } else {
          up = stem.multiplyScalar(0.5).add(out.multiplyScalar(0.5)).add(V(0, 0.3, 0)).normalize();
          side = randUnitPerp(up, rnd);
        }
        const hh = o.card * 0.5 * (0.85 + rnd() * 0.3), hw = hh * (0.9 + rnd() * 0.2);
        const c = a.clone().addScaledVector(up, hh * 0.25);
        card(gb, c, up, side, hw, hh, o.fold ?? 0.32, leaf, { ...cp, rnd: rnd(), flutter: 1 });
      }
    }
  }
  const geo = gb.geometry();
  return { geo, tris: gb.I.length / 3, height: top, trunkR: o.trunkR, colH: o.trunkH + 1.2 };
}

// ------------------------------------------------------------------ Canary Island date palm
function palm(o) {
  const rnd = mulberry32(o.seed);
  const gb = new GB();
  const bark = vegUV('barkPalm'), fr = vegUV('frond');
  const H = o.height;
  const tp = [], tr = [];
  const bend = V((rnd() - 0.5) * 0.5, 0, (rnd() - 0.5) * 0.5);
  const N = 8;
  for (let k = 0; k <= N; k++) {
    const t = k / N, y = -0.6 + (H + 0.6) * t;
    tp.push(V(bend.x * Math.sin(t * Math.PI * 0.85), y, bend.z * Math.sin(t * Math.PI * 0.85)));
    const flare = y < 0.6 ? 0.2 * Math.pow((0.6 - y) / 1.2, 1.4) : 0;
    tr.push(o.trunkR * (1.08 - 0.12 * t + flare));
  }
  const tt = tp[N];
  // "pineapple" crown knob of trimmed leaf bases
  for (const [dy, r] of [[0.35, 1.22], [0.85, 1.32], [1.35, 1.12], [1.7, 0.65]]) {
    tp.push(V(tt.x, H + dy, tt.z)); tr.push(o.trunkR * r);
  }
  tube(gb, tp, tr, 8, bark, { vScale: H + 2.5, ao: (y) => 0.68 + 0.32 * smoothstep(-0.3, 2.2, y) * (y > H + 0.2 ? 0.82 : 1) });
  const crownC = V(tt.x, H + 1.4, tt.z);
  const nF = o.fronds;
  const Rad = V(4.2, 3.2, 4.2);
  const cy0 = crownC.y;
  for (let i = 0; i < nF; i++) {
    const f = i / (nF - 1);
    const az = i * 2.39996 + rnd() * 0.25;
    const elev = (66 - 96 * Math.pow(f, 0.8)) * DEG + (rnd() - 0.5) * 0.14;
    const L = o.frondL * (0.86 + 0.2 * Math.sin(Math.PI * Math.min(1, f * 1.1 + 0.15))) * (0.92 + rnd() * 0.16);
    const dh = V(Math.sin(az), 0, Math.cos(az));
    const start = crownC.clone().addScaledVector(dh, 0.3 + 0.2 * f).add(V(0, 0.45 - 0.75 * f, 0));
    const droop = 0.1 + 0.42 * f;
    const K = 4, rows = [];
    for (let k = 0; k <= K; k++) {
      const t = k / K;
      rows.push(start.clone().addScaledVector(dh, L * t * Math.cos(elev)).add(V(0, L * t * Math.sin(elev) - droop * L * t * t * 0.6, 0)));
    }
    const hw = o.frondW * 0.5, beta = (24 + rnd() * 10) * DEG, fr0 = rnd();
    const base = gb.n;
    for (let k = 0; k <= K; k++) {
      const t = k / K, p = rows[k];
      const tan = rows[Math.min(K, k + 1)].clone().sub(rows[Math.max(0, k - 1)]).normalize();
      const s = tan.clone().cross(UP); if (s.lengthSq() < 1e-6) s.set(1, 0, 0); s.normalize();
      const lu = s.clone().cross(tan).normalize(); if (lu.y < 0) lu.negate();
      const w = hw * (k === 0 ? 0.35 : 1);
      const pts = [
        p.clone().addScaledVector(s, w * Math.cos(beta)).addScaledVector(lu, w * Math.sin(beta)),
        p,
        p.clone().addScaledVector(s, -w * Math.cos(beta)).addScaledVector(lu, w * Math.sin(beta)),
      ];
      const u = fr.u0 + t * (fr.u1 - fr.u0);
      const vs = [fr.v0, (fr.v0 + fr.v1) * 0.5, fr.v1];
      for (let j = 0; j < 3; j++) {
        const q = pts[j];
        const g = q.clone().sub(crownC).divide(Rad).normalize();
        const n = g.multiplyScalar(0.55).addScaledVector(lu, 0.45).normalize();
        const ao = (0.62 + 0.38 * smoothstep(0, 0.6, t)) * (1 - 0.18 * f) * (q.y < cy0 - 1.5 ? 0.85 : 1);
        gb.v(q.x, q.y, q.z, n.x, n.y, n.z, u, vs[j], ao, o.wind * Math.pow(t, 1.5), 1, fr0, 0.4 + t);
      }
    }
    for (let k = 0; k < K; k++) {
      const a = base + k * 3;
      gb.quad(a, a + 3, a + 4, a + 1);
      gb.quad(a + 1, a + 4, a + 5, a + 2);
    }
  }
  const geo = gb.geometry();
  return { geo, tris: gb.I.length / 3, height: H + 4, trunkR: o.trunkR, colH: H + 1.2 };
}

// ------------------------------------------------------------------ pine (whorled, layered needle pads)
function pine(o) {
  const rnd = mulberry32(o.seed);
  const gb = new GB();
  const bark = vegUV('barkDark'), lf = vegUV('pine');
  const H = o.height;
  const tp = [], tr = [];
  for (let k = 0; k <= 6; k++) {
    const t = k / 6, y = -0.6 + (H + 0.6) * t;
    tp.push(V(Math.sin(t * 2.5) * 0.15, y, Math.cos(t * 2.1) * 0.1 - 0.1));
    tr.push(o.trunkR * Math.max(0.12, 1 - 0.85 * t) * (y < 0.4 ? 1 + 0.45 * Math.pow((0.4 - y) / 1.0, 1.5) : 1));
  }
  tube(gb, tp, tr, 8, bark, { vScale: H + 1, ao: (y) => 0.65 + 0.3 * smoothstep(-0.3, 1.5, y) });
  const trunkAt = (y) => { const t = clamp((y + 0.6) / (H + 0.6), 0, 1) * 6, i = Math.min(5, Math.floor(t)); return tp[i].clone().lerp(tp[i + 1], t - i); };
  const y0 = o.crownBase, C = V(0, (y0 + H) / 2, 0), Rad = V(o.spread + 0.8, (H - y0) / 2 + 1, o.spread + 0.8);
  const aoFn = (p) => (0.55 + 0.45 * smoothstep(y0, H, p.y)) * (0.8 + 0.2 * smoothstep(0.2, 1, Math.hypot(p.x / Rad.x, p.z / Rad.z)));
  const windFn = (p) => o.wind * Math.pow(clamp((p.y - y0 * 0.7) / (H - y0 * 0.7), 0, 1), 1.3);
  const cp = { C, Rad, sph: 0.65, upMix: 0.2, ao: aoFn, wind: windFn };
  let az = rnd() * 6.28;
  for (let y = y0; y < H - 0.9; y += o.whorl * (0.85 + rnd() * 0.3)) {
    const f = (y - y0) / (H - y0);
    const nB = f > 0.8 ? 3 : 4;
    for (let b = 0; b < nB; b++) {
      az += 2.39996 + (rnd() - 0.5) * 0.4;
      const Lb = (1.0 + o.spread * Math.max(0.15, 1 - ((f - 0.3) / 0.75) ** 2)) * (0.85 + rnd() * 0.3);
      const upA = (4 + 20 * f + (rnd() - 0.5) * 10) * DEG;
      const dh = V(Math.sin(az), 0, Math.cos(az));
      const dir = dh.clone().multiplyScalar(Math.cos(upA)).add(V(0, Math.sin(upA), 0));
      const S = trunkAt(y);
      const E = S.clone().addScaledVector(dir, Lb);
      tube(gb, [S, E], [0.09 * (1 - f * 0.5), 0.03], 3, bark, { vScale: 12, vOff: rnd() * 0.5, uSpan: 0.3, ao: () => 0.6 });
      const side = UP.clone().cross(dh).normalize();
      // main pad lying along the branch (covers it), slightly tilted up
      const tilt = (8 + rnd() * 16) * DEG;
      const up = dh.clone().multiplyScalar(Math.cos(tilt)).add(V(0, Math.sin(tilt), 0)).normalize();
      const hh = Math.max(0.8, Lb * 0.55);
      card(gb, S.clone().lerp(E, 0.55).add(V(0, 0.12, 0)), up, side, Math.min(2.0, 1.0 + Lb * 0.28), hh, 0.32, lf, { ...cp, rnd: rnd(), flutter: 0.6 });
      // drooping under-pad, yawed off the branch, for thickness
      const ya = (rnd() < 0.5 ? -1 : 1) * (0.3 + rnd() * 0.3);
      const dh2 = V(Math.sin(az + ya), 0, Math.cos(az + ya));
      const up3 = dh2.clone().multiplyScalar(Math.cos(-0.12)).add(V(0, Math.sin(-0.12), 0)).normalize();
      card(gb, S.clone().lerp(E, 0.68).add(V(0, -0.3, 0)), up3, UP.clone().cross(dh2).normalize(), 0.9 + rnd() * 0.3, Math.max(0.6, Lb * 0.4), 0.3, lf, { ...cp, rnd: rnd(), flutter: 0.6 });
      // tip tuft, more upright
      const t2 = (35 + rnd() * 25) * DEG;
      const up2 = dh.clone().multiplyScalar(Math.cos(t2)).add(V(0, Math.sin(t2), 0)).normalize();
      card(gb, E.clone().addScaledVector(up2, 0.3), up2, randUnitPerp(up2, rnd), 0.65 + rnd() * 0.25, 0.6 + rnd() * 0.2, 0.3, lf, { ...cp, rnd: rnd(), flutter: 0.8 });
    }
  }
  // leader tuft
  for (let m = 0; m < 2; m++) {
    const a = m * Math.PI * 0.5 + rnd() * 0.3;
    card(gb, V(tp[6].x, H - 0.2, tp[6].z), UP.clone(), V(Math.cos(a), 0, Math.sin(a)), 0.7, 1.0, 0.25, lf, { ...cp, rnd: rnd(), flutter: 0.8 });
  }
  const geo = gb.geometry();
  return { geo, tris: gb.I.length / 3, height: H + 0.8, trunkR: o.trunkR, colH: H * 0.85 };
}

// ------------------------------------------------------------------ trees of leaf masses (the South-East set)
// A crown is a dozen or two leaf masses (ellipsoids) at the ends of its branches, with sky between them, and every mass
// is a handful of boughs: the baked branch of the leaf tile (VegTextures.js), as one card at the far level and as
// its seven sprays (LEAF_SPRAYS), each a folded kite of its own turned out of the bough's plane, at the hero level. Both
// levels come from the same boughs and show the same leaves at the same size, so they match where they cross-fade.
// A pine's masses are flat layers and its boughs flat pads, whole at both levels (pad() in crown).
const SKY = [[0, 1, 0, 1]]; // directions a leaf sees the sky in, weighted: straight up, four at 50 degrees, four at 12
for (let k = 0; k < 4; k++) for (const [el, w] of [[50, 0.8], [12, 0.45]]) {
  const a = (k + (el > 30 ? 0 : 0.5)) * Math.PI / 2, c = Math.cos(el * DEG);
  SKY.push([Math.cos(a) * c, Math.sin(el * DEG), Math.sin(a) * c, w]);
}

/** The leaf masses [{ c, r, from }] of a broadleaf crown: round its shell from the top down, and `heart` more on its axis. */
function broadMasses(o, C, rnd) {
  const out = [], ph = rnd() * 6.28, flat = o.flat ?? 0.74;
  for (let i = 0; i < o.masses; i++) {
    const u = 0.96 - ((i + 0.3 + rnd() * 0.4) / o.masses) * (0.96 + (o.low ?? 0.62)), s = Math.sqrt(1 - u * u);
    const th = ph + i * 2.39996 + (rnd() - 0.5) * 0.7, k = (o.out ?? 0.64) * (0.84 + rnd() * 0.34), tap = 1 - (o.taper ?? 0) * (u + 1) * 0.5;
    const R = o.mass * (0.76 + rnd() * 0.5) * (1 - (o.taper ?? 0) * 0.45 * (u + 1) * 0.5), r = V(R, R * flat, R);
    const c = V(C.x + Math.cos(th) * s * o.rx * k * tap, C.y + u * (o.ry - r.y) * (0.9 + rnd() * 0.14), C.z + Math.sin(th) * s * o.rz * k * tap);
    c.y = Math.max(c.y, o.trunkH + r.y * 0.9);
    out.push({ c, r });
  }
  for (let i = 0; i < (o.heart ?? 0); i++) { const R = o.mass * 0.95; out.push({ c: V(C.x, C.y + o.ry * (0.42 - 0.6 * i), C.z), r: V(R, R * flat, R), axis: true }); }
  return out;
}

/**
 * The leaf masses of a pine: one flat layer round the end of every branch of its whorls. `end` is that end, `dir` the
 * branch's heading: its pads of needles lie there (crown(), step 4), and the sky shows between one whorl and the next.
 */
function pineMasses(o, at, rnd) {
  const out = [], H = o.height, y0 = o.crownBase;
  let az = rnd() * 6.28;
  for (let y = y0; y < H - 0.5; y += o.whorl * (0.6 + rnd() * 0.8) * (1 - 0.3 * (y - y0) / (H - y0))) {
    const f = (y - y0) / (H - y0), nB = f < 0.1 || f > 0.84 ? 2 : 3 + (rnd() < 0.3 ? 1 : 0), wide = f < 0.4 ? 0.62 + f * 0.95 : Math.max(0.1, 1 - ((f - 0.4) / 0.68) ** 2);
    for (let b = 0; b < nB; b++) {
      az += (2 * Math.PI) / nB + (rnd() - 0.5) * 0.8;
      const L = 0.3 + o.spread * wide * (0.36 + rnd() * 0.84), el = (-5 + 32 * f * f + (rnd() - 0.5) * 14) * DEG, from = at(y + (rnd() - 0.5) * 0.25);
      const dir = V(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)), end = from.clone().addScaledVector(dir, L), R = o.mass * (0.7 + 0.3 * wide) * (0.85 + rnd() * 0.3);
      out.push({ c: end, r: V(R, 0.32, R), from, end, dir });
    }
    az += 0.9;
  }
  const t = at(H); // the leader: two brushes that stand up
  out.push({ c: V(t.x, H - 0.3, t.z), r: V(o.mass * 0.55, 0.8, o.mass * 0.55), end: V(t.x, H - 0.3, t.z), dir: V(0.2, 0.98, 0), top: true });
  return out;
}

/** Both levels of one tree: { geo, tris, height, trunkR, colH, hero: the same }. */
function crown(o) {
  const rnd = mulberry32(o.seed), gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) * 1.73;
  const uvOf = o.sheet ? sheetUV : vegUV, far = new GB(), hero = new GB(), bark = uvOf(o.bark), leaf = uvOf(o.leaf), pine = !!o.whorl;
  const top = pine ? o.height : o.cy + o.ry, low = pine ? o.crownBase - 1 : o.cy - o.ry;
  const C = pine ? V(0, (o.crownBase + o.height) / 2, 0) : V((rnd() - 0.5) * o.rx * 0.1, o.cy, (rnd() - 0.5) * o.rz * 0.1);
  const Rad = pine ? V(o.spread + 1.4, (top - low) / 2, o.spread + 1.4) : V(o.rx, o.ry, o.rz);
  // 1. the trunk with its root flare (buried 0.6 m so slopes never show a gap), a pine's to the top, an oak's drawn out
  // as a leader into the crown
  const tp = [], tr = [], lean = V((rnd() - 0.5) * 0.3, 0, (rnd() - 0.5) * 0.3), p1 = rnd() * 6.28, p2 = rnd() * 6.28;
  const flare = (y, h, f) => (y < h ? 1 + f * Math.pow((h - y) / (h + 0.6), 1.5) : 1);
  if (pine) for (let k = 0; k <= 6; k++) {
    const t = k / 6, y = -0.6 + (o.height + 0.6) * t;
    tp.push(V(Math.sin(t * 2.5) * 0.15, y, Math.cos(t * 2.1) * 0.1 - 0.1)); tr.push(o.trunkR * Math.max(0.12, 1 - 0.85 * t) * flare(y, 0.4, 0.45));
  } else {
    for (let k = 0; k <= 4; k++) {
      const t = k / 4, y = -0.6 + (o.trunkH + 0.95) * t;
      tp.push(V(lean.x * t * t + Math.sin(t * 3 + p1) * 0.03, y, lean.z * t * t + Math.cos(t * 3 + p2) * 0.03)); tr.push(o.trunkR * (1 - 0.2 * t) * flare(y, 0.35, 0.5));
    }
    const f = tp[4], up = (top - f.y) * (o.leader ?? 0.5);
    for (const [t, r] of [[0.5, 0.5], [1, 0.08]]) { tp.push(V(f.x + lean.x * 2 * t + (rnd() - 0.5) * up * 0.12, f.y + up * t, f.z + lean.z * 2 * t + (rnd() - 0.5) * up * 0.12)); tr.push(o.trunkR * r); }
  }
  const at = (y) => { let i = 0; while (i < tp.length - 2 && y > tp[i + 1].y) i++; return tp[i].clone().lerp(tp[i + 1], clamp((y - tp[i].y) / (tp[i + 1].y - tp[i].y), 0, 1)); };
  const vOff = pine ? 0 : rnd() * 0.15, vScale = pine ? o.height + 1 : 9, foot = (y) => (0.68 + 0.32 * smoothstep(-0.3, 1.6, y)) * (1 - 0.3 * smoothstep(low, C.y, y));
  tube(far, tp, tr, pine ? 7 : 6, bark, { vScale, vOff, ao: foot }); tube(hero, tp, tr, 10, bark, { vScale, vOff, ao: foot });
  // 2. the leaf masses, and how much of the sky a point sees through them
  const M = pine ? pineMasses(o, at, rnd) : broadMasses(o, C, rnd), dens = (o.dense ?? 0.75) / o.mass;
  const sky = (p) => {
    let sum = 0, all = 0;
    for (const [dx, dy, dz, w] of SKY) {
      let len = 0;
      for (const { c, r } of M) { // the chord of the ray p + t d, t > 0, in the mass
        const ax = (p.x - c.x) / r.x, ay = (p.y - c.y) / r.y, az = (p.z - c.z) / r.z, bx = dx / r.x, by = dy / r.y, bz = dz / r.z;
        const a = bx * bx + by * by + bz * bz, b = ax * bx + ay * by + az * bz, q = b * b - a * (ax * ax + ay * ay + az * az - 1);
        if (q > 0) { const s = Math.sqrt(q); if (s > b) len += (s - b - Math.max(0, -b - s)) / a; }
      }
      sum += w * Math.exp(-len * dens); all += w;
    }
    return sum / all;
  };
  const wood = (p) => 0.42 + 0.4 * sky(p);
  // 3. the wood: limbs from the leader toward groups of masses, a branch to each mass
  const r0 = o.trunkR * (o.limbR ?? 0.5), branch = (a, b, r) => {
    const m = a.clone().lerp(b, 0.55).add(V((rnd() - 0.5) * 0.12, 0.06, (rnd() - 0.5) * 0.12).multiplyScalar(a.distanceTo(b))), o3 = { vScale: 9, vOff: rnd() * 0.5, uSpan: 0.3 }, s = wood(a), e = wood(b), ao = (y, t) => s + (e - s) * t;
    tube(far, [a, b], [r, r * 0.35], 3, bark, { ...o3, ao }); tube(hero, [a, m, b], [r, r * 0.7, r * 0.3], 4, bark, { ...o3, ao });
  };
  if (pine) for (const m of M) { if (m.from) branch(m.from, m.end, 0.07); }
  else for (const g of kmeans(M.filter((m) => !m.axis).map((m) => Object.assign(m.c.clone(), { m })), o.limbs, (p) => Math.atan2(p.z - C.z, p.x - C.x))) {
    const ay = lerp(o.trunkH - 0.2, clamp(lerp(o.trunkH, g.c.y, 0.32), o.trunkH - 0.2, tp[6].y * 0.85), smoothstep(0.1, 0.4, o.leader)); // (no leader: all from the fork)
    const a = at(ay), d = g.c.clone().sub(a), L = d.length() * 0.74, r = Math.min(r0 * (0.72 + 0.12 * g.members.length), 0.74 * lerp(o.trunkR * 0.8, o.trunkR * 0.08, clamp((ay - tp[4].y) / (tp[6].y - tp[4].y), 0, 1)));
    const e = a.clone().addScaledVector(d.normalize(), L), j1 = randUnitPerp(d, rnd).multiplyScalar(L * 0.06), j2 = randUnitPerp(d, rnd).multiplyScalar(L * 0.06);
    const pts = [a, a.clone().lerp(e, 0.34).add(V(0, L * 0.08, 0)).add(j1), a.clone().lerp(e, 0.7).add(V(0, L * 0.06, 0)).add(j2), e], s = wood(pts[1]), t1 = wood(e), o4 = { vScale: 9, vOff: rnd() * 0.3, uSpan: 0.6, ao: (y, t) => s + (t1 - s) * t };
    tube(far, pts, [r, r * 0.74, r * 0.5, r * 0.28], 4, bark, o4); tube(hero, pts, [r, r * 0.74, r * 0.5, r * 0.28], 7, bark, o4);
    for (const { m } of g.members) {
      let best = e, bd = Infinity;
      for (let t = 1; t < 3.01; t += 0.33) { const i = Math.min(2, Math.floor(t)), q = pts[i].clone().lerp(pts[i + 1], t - i), l = q.distanceToSquared(m.c); if (l < bd) { bd = l; best = q; } }
      branch(best, m.c, r * 0.34);
    }
  }
  // 4. the boughs of every mass, dealt by its size
  const windFn = (p) => o.wind * Math.pow(clamp((p.y - low - 0.8) / (top - low - 0.8), 0, 1), 1.3);
  const n = V(), g1 = V(), g2 = V(), F = V();
  const normal = (p, m, f) => { // the mass's own roundness first, then the crown's, then the leaves' plane
    g1.copy(p).sub(m.c).divide(m.r).divide(m.r); if (g1.lengthSq() < 1e-6) g1.set(0, 1, 0); g1.normalize();
    g2.copy(p).sub(C).divide(Rad).divide(Rad); if (g2.lengthSq() < 1e-6) g2.set(0, 1, 0); g2.normalize();
    n.copy(g1).multiplyScalar(0.5).addScaledVector(g2, 0.32); F.copy(f); if (F.dot(n) < 0) F.negate();
    return n.addScaledVector(F, 0.3).addScaledVector(UP, 0.12).normalize();
  };
  const put = (gb, p, m, f, tx, ty, ao, hue, rn, fl) => {
    const q = normal(p, m, f);
    return gb.v(p.x, p.y, p.z, q.x, q.y, q.z, leaf.u0 + tx * (leaf.u1 - leaf.u0), leaf.v1 - ty * (leaf.v1 - leaf.v0), [ao * (1 + hue), ao * (1 + hue * 0.35), ao * (1 - hue * 1.3)], windFn(p), 1, rn, fl);
  };
  // a pine's bough is a flat pad of needles along the branch or fanned off it, its tip turned up: a pentagon (the tile's
  // empty corners cut off: leaf_cards.py inside()), and the same pad in ten uneven triangles at the hero level
  const pad = (m, j, k) => {
    const hero3 = [[0.5, 0], [0, 0.34], [0.5, 0.34], [1, 0.34], [0.07, 0.68], [0.5, 0.68], [0.93, 0.68], [0.14, 1], [0.5, 1], [0.86, 1]];
    const ya = j ? (j % 2 ? 1 : -1) * (0.3 + 0.32 * Math.floor((j + 1) / 2) + (rnd() - 0.5) * 0.3) : (rnd() - 0.5) * 0.3, stand = !m.top && j > 1 && rnd() < o.stick;
    const h = o.card * (j ? 0.62 + rnd() * 0.3 : 0.9 + rnd() * 0.2) * (stand ? 0.7 : 1) * (0.55 + 0.45 * clamp(m.r.x / o.mass, 0, 1)), wd = h * (0.78 + rnd() * 0.24), mir = rnd() < 0.5 ? -1 : 1, rn = rnd();
    const flat = m.top ? V(Math.sin(j * 2.4), 0, Math.cos(j * 2.4)) : V(m.dir.x, 0, m.dir.z).normalize().applyAxisAngle(UP, ya);
    const e = (m.top ? 78 : stand ? 30 + rnd() * 22 : 3 + rnd() * 13 + Math.asin(m.dir.y) / DEG * 0.7) * DEG, up = flat.clone().multiplyScalar(Math.cos(e)); up.y = Math.sin(e);
    const side = up.clone().cross(UP).normalize().applyAxisAngle(up, clamp(gauss() * 0.24, -0.5, 0.5)), nrm = side.clone().cross(up).normalize(), curl = 0.1 + rnd() * 0.16, hang = 0.1 + rnd() * 0.16;
    const b = m.end.clone().addScaledVector(m.dir, -h * (m.top ? 0.5 : 0.52 - 0.1 * rnd())); if (j) b.y += (rnd() - 0.55) * 0.34;
    if (j > 2) b.addScaledVector(m.dir, -h * 0.4); // (one further in on a long branch)
    const val = 1 + clamp(gauss(), -2, 2) * 0.1, hue = clamp(gauss(), -2, 2) * 0.04;
    const at3 = (gb, x, y, off) => {
      const q = b.clone().addScaledVector(side, (x - 0.5) * wd * mir).addScaledVector(up, y * h).addScaledVector(nrm, h * (curl * (y - 0.35) * Math.abs(y - 0.35) * 2 - hang * (Math.abs(x - 0.5) * 2) ** 1.5 * 0.5 + off));
      put(gb, q, m, nrm, x, y, (0.2 + 0.74 * Math.pow(sky(q), 1.1)) * val * (0.86 + 0.2 * y), hue, rn, 0.3 + 0.8 * y);
    };
    let f0 = far.n; for (const [x, y] of [[0.5, 0], [1, 0.34], [0.86, 1], [0.14, 1], [0, 0.34]]) at3(far, x, y, 0);
    far.quad(f0 + 1, f0 + 2, f0 + 3, f0 + 4); far.tri(f0, f0 + 1, f0 + 4);
    f0 = hero.n; for (const [x, y] of hero3) at3(hero, x, y, y > 0.1 ? clamp(gauss(), -1.6, 1.6) * 0.03 : 0);
    hero.tri(f0, f0 + 2, f0 + 1); hero.tri(f0, f0 + 3, f0 + 2);
    for (const r of [1, 4]) { hero.quad(f0 + r, f0 + r + 1, f0 + r + 4, f0 + r + 3); hero.quad(f0 + r + 1, f0 + r + 2, f0 + r + 5, f0 + r + 4); }
  };
  const total = M.reduce((s, m) => s + m.r.x * m.r.x * (m.axis ? 0.6 : 1), 0);
  let owed = 0;
  for (const m of M) {
    owed += (o.cards * m.r.x * m.r.x * (m.axis ? 0.6 : 1)) / total;
    const k = Math.round(owed), ph = rnd() * 6.28, out = m.c.clone().sub(C).divide(Rad); owed -= k;
    if (pine) { for (let j = 0; j < k; j++) pad(m, j, k); continue; }
    for (let j = 0; j < k; j++) {
      const u = 1 - (2 * (j + 0.2 + rnd() * 0.6)) / k, th = ph + j * 2.39996 + (rnd() - 0.5) * 0.6, s = Math.sqrt(Math.max(0, 1 - u * u));
      const d = V(Math.cos(th) * s, u, Math.sin(th) * s).addScaledVector(out, 0.75).add(V(0, o.lift ?? 0.12, 0)).normalize();
      // its heading: out of the mass (a spray that breaks the outline) or laid over it like a shingle, tip outward and down
      const stick = rnd() < (o.stick ?? 0.4), phi = (stick ? 4 + rnd() * 26 : 46 + rnd() * 36) * DEG;
      const tg = V(out.x + (rnd() - 0.5) * 1.1, (rnd() - 0.5) * 0.5 - (o.droop ?? 0.15), out.z + (rnd() - 0.5) * 1.1); tg.addScaledVector(d, -tg.dot(d));
      if (tg.lengthSq() < 1e-3) tg.copy(randUnitPerp(d, rnd)); tg.normalize();
      const up = d.clone().multiplyScalar(Math.cos(phi)).addScaledVector(tg, Math.sin(phi)).normalize();
      let side = stick ? randUnitPerp(up, rnd) : up.clone().cross(d).normalize().applyAxisAngle(up, (rnd() - 0.5) * 1.1);
      if (side.clone().cross(up).dot(d) < 0) side = side.negate();
      const nrm = side.clone().cross(up).normalize(), h = o.card * (stick ? 0.74 + rnd() * 0.28 : 0.84 + rnd() * 0.34), fold = (o.fold ?? 0.3) * (0.5 + rnd()), mir = rnd() < 0.5 ? -1 : 1, rn = rnd();
      const c = m.c.clone().add(d.clone().multiply(m.r).multiplyScalar(stick ? 0.55 : 0.7)); // the bough's middle
      c.y += Math.max(0, o.trunkH + 0.3 - (c.y - h * 0.42 * Math.hypot(up.y, side.y))) || 0;
      const P = (x, y) => c.clone().addScaledVector(side, (x - 0.5) * h * mir).addScaledVector(up, (y - 0.5) * h).addScaledVector(nrm, fold * h * (0.25 - Math.abs(x - 0.5) * 0.5));
      const val = 1 + clamp(gauss(), -2, 2) * 0.075, hue = clamp(gauss(), -2, 2) * 0.05;
      // the far level: one card, bent at its shoulders, its empty top corners cut off
      const ao = [], f0 = far.n;
      for (const [x, y] of [[0, 0], [1, 0], [1, 0.77], [0.5, 1], [0, 0.77]]) { const p = P(x, y), a = 0.34 + 0.76 * Math.pow(sky(p), 0.85); ao.push(a); put(far, p, m, nrm, x, y, a * val, hue, rn, 1); }
      far.quad(f0, f0 + 1, f0 + 2, f0 + 4); far.tri(f0 + 4, f0 + 2, f0 + 3);
      const aoAt = (x, y) => { const t = clamp(y / 0.77, 0, 1), a = clamp((y - 0.77) / 0.23, 0, 1), l = lerp(ao[0], ao[4], t), r = lerp(ao[1], ao[2], t); return lerp(lerp(l, r, clamp(x, 0, 1)), ao[3], a); };
      // the hero level: its sprays, each turned about its own shoot and lifted or dropped out of the bough's plane
      const tip = P(0.5, LEAF_SPRAYS[0][0]);
      const wd = randUnitPerp(tip.clone().sub(m.c).normalize(), rnd), v0 = lerp(bark.v0, bark.v1, rnd() * 0.6), k1 = hero.n; // its shoot, a flat strip of bark
      for (const [q, r, dv] of [[m.c, -0.011, 0], [m.c, 0.011, 0], [tip, 0.005, 0.2], [tip, -0.005, 0.2]]) hero.v(q.x + wd.x * r * h, q.y + wd.y * r * h, q.z + wd.z * r * h, wd.x * Math.sign(r), wd.y * Math.sign(r) + 0.4, wd.z * Math.sign(r), r < 0 ? bark.u0 : lerp(bark.u0, bark.u1, 0.3), v0 + dv * (bark.v1 - bark.v0), (ao[0] + ao[1]) * 0.36, windFn(q), 0, 0, 0);
      hero.quad(k1, k1 + 1, k1 + 2, k1 + 3);
      for (let i = 0; i < LEAF_SPRAYS.length; i++) {
        const [y, a, l, w] = LEAF_SPRAYS[i], sn = Math.sin(a), cs = Math.cos(a), L = l * h * (1.1 + rnd() * 0.2), W = w * h * (1.1 + rnd() * 0.2);
        const b = P(0.5, y).lerp(m.c.clone().lerp(tip, y / LEAF_SPRAYS[0][0]), 0.35);
        const D = up.clone().multiplyScalar(cs).addScaledVector(side, -sn * mir).addScaledVector(nrm, clamp(gauss() * 0.3 - (i ? fold * 0.6 : 0), -0.8, 0.6)).normalize();
        const S = side.clone().multiplyScalar(cs * mir).addScaledVector(up, sn); S.addScaledVector(D, -S.dot(D)).normalize().applyAxisAngle(D, clamp(gauss() * 0.42, -0.9, 0.9));
        const N = S.clone().cross(D).multiplyScalar(mir), v = val * (1 + clamp(gauss(), -2, 2) * 0.05), hu = hue + clamp(gauss(), -2, 2) * 0.02, rs = rn + i / 13.17; // (rs: another flutter, the same drop: VegMaterials.js)
        const mid = b.clone().addScaledVector(D, L * LEAF_KITE).addScaledVector(N, -W * 0.3), k0 = hero.n, x1 = 0.5 - sn * l, y1 = y + cs * l, xm = 0.5 - sn * l * LEAF_KITE, ym = y + cs * l * LEAF_KITE;
        put(hero, b, m, N, 0.5, y, aoAt(0.5, y) * v * 0.94, hu, rs, 0.3);
        put(hero, mid.clone().addScaledVector(S, W), m, N, xm + cs * w, ym + sn * w, aoAt(xm + cs * w, ym + sn * w) * v, hu, rs, 0.9);
        put(hero, b.clone().addScaledVector(D, L), m, N, x1, y1, aoAt(x1, y1) * v * 1.05, hu, rs, 1.2);
        put(hero, mid.addScaledVector(S, -W), m, N, xm - cs * w, ym - sn * w, aoAt(xm - cs * w, ym - sn * w) * v, hu, rs, 0.9);
        hero.quad(k0, k0 + 1, k0 + 2, k0 + 3);
      }
    }
  }
  const level = (gb) => ({ geo: gb.geometry(), tris: gb.I.length / 3, height: pine ? top + 0.8 : top, trunkR: o.trunkR, colH: pine ? o.height * 0.85 : o.trunkH + 1.2 });
  return { ...level(far), hero: level(hero) };
}

// ------------------------------------------------------------------ shrub & grass tuft
function shrub(o) {
  const rnd = mulberry32(o.seed);
  const gb = new GB();
  const lf = vegUV('shrub');
  const C = V(0, 0.42, 0), Rad = V(0.9, 0.62, 0.9);
  const cp = { C, Rad, sph: 0.85, upMix: 0.15, ao: (p) => 0.5 + 0.5 * smoothstep(-0.1, 1.0, p.y), wind: (p) => 0.05 * clamp(p.y / 1.1, 0, 1) };
  for (let i = 0; i < o.cards; i++) {
    const az = (i / o.cards) * Math.PI * 2 + rnd() * 0.5;
    const el = (i % 3 === 0 ? 55 : 15) * DEG + rnd() * 0.3;
    const d = V(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    const c = C.clone().add(V(d.x * Rad.x * 0.45, d.y * Rad.y * 0.4, d.z * Rad.z * 0.45));
    const up = d.clone().add(V(0, 0.6, 0)).normalize();
    card(gb, c, up, randUnitPerp(up, rnd), 0.55 + rnd() * 0.15, 0.5 + rnd() * 0.12, 0.3, lf, { ...cp, rnd: rnd(), flutter: 0.6 });
  }
  return { geo: gb.geometry(), tris: gb.I.length / 3, height: 1.1, trunkR: 0, colH: 0 };
}

function grassTuft() {
  const gb = new GB();
  const lf = vegUV('grass');
  const nup = (pos, nrm, out) => out.copy(nrm).multiplyScalar(0.25).add(V(0, 1, 0)).normalize();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI;
    const side = V(Math.cos(a), 0, Math.sin(a));
    card(gb, V(0, 0.24, 0), UP.clone(), side, 0.45, 0.3, 0, lf, {
      normal: nup, ao: (p) => 0.55 + 0.45 * clamp(p.y / 0.5, 0, 1), wind: (p) => 0.07 * clamp(p.y / 0.5, 0, 1), rnd: i / 3, flutter: 1,
    });
  }
  return { geo: gb.geometry(), tris: gb.I.length / 3, height: 0.55, trunkR: 0, colH: 0 };
}

// ------------------------------------------------------------------ registry
export const SPECIES = ['planeA', 'planeB', 'round', 'oak', 'palm', 'cypress', 'pine'];
// The trees of the American South-East (a city opts in: buildTreeMeshes({ species: 'southeast' })): willow oak and
// water oak (the street oaks), southern magnolia (dense, pyramidal, dark), crape myrtle (a small vase of mottled
// stems, flowering), flowering dogwood (small, layered) and loblolly pine (a tall bare trunk, the crown in its top
// third). Their leaf regions are meant for the Blender-baked branches (VegTextures.js, `leaves`): 'plane' willow
// oak, 'small' water oak (also crape myrtle and dogwood), 'cypress' magnolia, 'pine' loblolly.
export const SPECIES_SE = ['willowOak', 'waterOak', 'magnolia', 'crapeMyrtle', 'dogwood', 'loblolly'];
// crown() options: trunkH / trunkR the clear trunk, cy, rx, ry, rz the crown's middle and half sizes, masses leaf masses
// of radius `mass` at `out` of the crown's half size, from its top down to `low` of its half height below the middle,
// heart more on the axis; cards boughs of `card` metres in all (the leaf tile's size on the tree), stick the share that
// break the outline, droop how far the others hang; limbs from a leader that reaches `leader` of the way up the crown.
// A pine: whorls of branches `whorl` metres apart above crownBase, up to spread metres long, a flat layer of radius
// `mass` at each one's end; stick the share of its pads that stand up.
const SE = {
  willowOak: { seed: 13, trunkH: 4.2, trunkR: 0.36, cy: 11.2, rx: 5.6, ry: 6.0, rz: 5.3, masses: 21, mass: 1.75, heart: 2, cards: 104, card: 3.05, out: 0.7, low: 0.84, limbs: 5, leader: 0.52, leaf: 'plane', bark: 'barkDark', wind: 0.28 },
  waterOak: { seed: 29, trunkH: 3.3, trunkR: 0.34, cy: 9.0, rx: 5.3, ry: 4.6, rz: 5.0, masses: 17, mass: 1.7, heart: 1, cards: 98, card: 2.95, out: 0.7, low: 0.72, limbs: 5, leader: 0.45, leaf: 'small', bark: 'barkDark', wind: 0.26 },
  magnolia: { seed: 43, trunkH: 1.5, trunkR: 0.27, cy: 6.4, rx: 3.5, ry: 5.2, rz: 3.4, masses: 17, mass: 1.35, heart: 2, cards: 90, card: 2.45, limbs: 5, leader: 0.8, leaf: 'cypress', bark: 'barkDark', wind: 0.18, taper: 0.55, low: 0.8, dense: 0.95 },
  crapeMyrtle: { seed: 59, trunkH: 0.9, trunkR: 0.15, cy: 4.4, rx: 2.9, ry: 2.1, rz: 2.8, masses: 12, mass: 1.1, cards: 64, card: 2.0, out: 0.86, limbs: 6, leader: 0.1, limbR: 0.8, leaf: 'small', bark: 'barkPlane', wind: 0.22, low: 0.62 },
  dogwood: { seed: 67, trunkH: 1.3, trunkR: 0.14, cy: 3.9, rx: 3.0, ry: 1.7, rz: 2.9, masses: 11, mass: 1.15, flat: 0.5, cards: 56, card: 2.0, out: 0.84, limbs: 4, leader: 0.4, leaf: 'small', bark: 'barkDark', wind: 0.22, low: 0.5, stick: 0.3, droop: 0 },
  loblolly: { seed: 73, height: 21, trunkR: 0.36, crownBase: 11.6, spread: 3.1, whorl: 1.6, mass: 1.4, cards: 94, card: 3.4, leaf: 'pine', bark: 'barkDark', wind: 0.32, stick: 0.3, dense: 0.9 },
};

// The trees of a plant sheet (VegTextures.js SHEET_REGIONS, tools/blender/vegetation/plant_sheet.py): South Florida's
// (`subtropical`: live oak, gumbo limbo with its copper bark, laurel fig, sea grape, royal poinciana in flower, royal, coconut and
// cabbage palms) and the northern streets' (`north`, Chicago and New York: honey locust, London plane, pin oak, linden,
// ginkgo, elm, callery pear). At most eight a set (the impostor shader's table).
export const SPECIES_SUBTROPICAL = ['liveOak', 'gumboLimbo', 'laurelFig', 'seaGrape', 'poinciana', 'royalPalm', 'coconutPalm', 'cabbagePalm'];
export const SPECIES_NORTH = ['honeyLocust', 'planeTree', 'pinOak', 'linden', 'ginkgo', 'elm', 'pear'];
const SUBTROPICAL = {
  liveOak: { seed: 13, trunkH: 2.5, trunkR: 0.4, cy: 6.5, rx: 6.6, ry: 3.7, rz: 6.2, masses: 21, mass: 1.75, flat: 0.68, heart: 1, cards: 118, card: 2.5, out: 0.74, low: 0.5, limbs: 6, leader: 0.18, limbR: 0.62, leaf: 't0', bark: 'b0', wind: 0.22 },
  gumboLimbo: { seed: 29, trunkH: 2.6, trunkR: 0.33, cy: 7.2, rx: 4.5, ry: 4.2, rz: 4.3, masses: 15, mass: 1.5, heart: 1, cards: 88, card: 2.5, out: 0.72, low: 0.6, limbs: 4, leader: 0.3, limbR: 0.72, leaf: 't1', bark: 'b2', wind: 0.24, dense: 0.6 },
  laurelFig: { seed: 43, trunkH: 2.3, trunkR: 0.42, cy: 6.2, rx: 4.7, ry: 4.0, rz: 4.6, masses: 20, mass: 1.6, heart: 2, cards: 124, card: 2.2, out: 0.7, low: 0.62, limbs: 6, leader: 0.3, limbR: 0.66, leaf: 't2', bark: 'b1', wind: 0.18, dense: 0.95 },
  seaGrape: { seed: 59, trunkH: 0.7, trunkR: 0.13, cy: 2.7, rx: 2.4, ry: 1.9, rz: 2.3, masses: 11, mass: 0.95, cards: 54, card: 1.75, out: 0.8, low: 0.6, limbs: 5, leader: 0.1, limbR: 0.85, leaf: 't3', bark: 'b1', wind: 0.12 },
  poinciana: { seed: 67, trunkH: 2.7, trunkR: 0.3, cy: 6.1, rx: 6.0, ry: 2.3, rz: 5.8, masses: 17, mass: 1.7, flat: 0.46, cards: 98, card: 2.6, out: 0.78, low: 0.3, limbs: 5, leader: 0.12, limbR: 0.7, leaf: 't4', bark: 'b1', wind: 0.26, dense: 0.5, droop: 0.25, stick: 0.3 },
};
const NORTH = {
  honeyLocust: { seed: 13, trunkH: 3.0, trunkR: 0.23, cy: 8.4, rx: 4.5, ry: 4.9, rz: 4.4, masses: 17, mass: 1.5, cards: 92, card: 2.5, out: 0.74, low: 0.6, limbs: 5, leader: 0.45, leaf: 't0', bark: 'b2', wind: 0.3, dense: 0.5, stick: 0.45 },
  planeTree: { seed: 29, trunkH: 3.5, trunkR: 0.35, cy: 9.8, rx: 5.2, ry: 5.9, rz: 5.0, masses: 20, mass: 1.7, heart: 2, cards: 126, card: 2.45, out: 0.72, low: 0.74, limbs: 5, leader: 0.5, leaf: 't1', bark: 'b1', wind: 0.28 },
  pinOak: { seed: 43, trunkH: 2.7, trunkR: 0.29, cy: 8.8, rx: 4.3, ry: 6.0, rz: 4.2, masses: 21, mass: 1.4, heart: 2, cards: 112, card: 2.35, limbs: 6, leader: 0.85, leaf: 't2', bark: 'b0', wind: 0.24, taper: 0.5, low: 0.8, droop: 0.35 },
  linden: { seed: 59, trunkH: 2.3, trunkR: 0.26, cy: 7.3, rx: 3.7, ry: 5.0, rz: 3.6, masses: 19, mass: 1.4, heart: 2, cards: 112, card: 2.1, limbs: 5, leader: 0.75, leaf: 't3', bark: 'b0', wind: 0.2, taper: 0.4, low: 0.76, dense: 0.95 },
  ginkgo: { seed: 67, trunkH: 2.6, trunkR: 0.21, cy: 7.4, rx: 3.2, ry: 4.9, rz: 3.1, masses: 15, mass: 1.15, cards: 82, card: 2.05, limbs: 5, leader: 0.8, leaf: 't4', bark: 'b3', wind: 0.22, taper: 0.45, low: 0.72, stick: 0.62, dense: 0.6 },
  elm: { seed: 73, trunkH: 3.9, trunkR: 0.38, cy: 10.6, rx: 6.0, ry: 5.0, rz: 5.8, masses: 20, mass: 1.7, heart: 1, cards: 112, card: 2.6, out: 0.74, low: 0.42, limbs: 5, leader: 0.15, limbR: 0.66, leaf: 't5', bark: 'b0', wind: 0.3, droop: 0.4 },
  pear: { seed: 83, trunkH: 1.7, trunkR: 0.16, cy: 5.4, rx: 2.6, ry: 3.8, rz: 2.5, masses: 16, mass: 1.05, heart: 1, cards: 86, card: 1.65, limbs: 5, leader: 0.75, leaf: 't5', bark: 'b3', wind: 0.18, taper: 0.5, low: 0.76, dense: 0.95 },
};
const PALMS = {
  royalPalm: { kind: 'royal', seed: 11, height: 11.5, trunkR: 0.25, fronds: 17, frondL: 3.9, half: 0.74, wind: 0.32 },
  coconutPalm: { kind: 'coconut', seed: 23, height: 9.2, trunkR: 0.17, fronds: 24, frondL: 4.5, half: 0.78, wind: 0.42 },
  cabbagePalm: { kind: 'cabbage', seed: 37, height: 6.4, trunkR: 0.2, fronds: 30, frondL: 1.15, half: 0.62, wind: 0.2 },
};

const _cache = {};
/**
 * Build (once per set) every model of a species set: 'default' { planeA, planeB, round, oak, palm, cypress, pine,
 * shrub, grass }, 'southeast' { willowOak, waterOak, magnolia, crapeMyrtle, dogwood, loblolly, shrub, grass }, each
 * {geo, tris, height, trunkR, colH} and, in 'southeast', `hero` (the last ~40 m's model of the same tree).
 * 'subtropical' and 'north' (a plant sheet's trees: SPECIES_SUBTROPICAL, SPECIES_NORTH) have it too, and the planting (VegPlants.js)
 * `clump`, `hedge` and `tuft` in place of shrub and grass.
 * @param {'default'|'southeast'|'subtropical'|'north'} [set]
 */
export function getVegModels(set = 'default') {
  if (_cache[set]) return _cache[set];
  if (set === 'subtropical' || set === 'north') return (_cache[set] = {
    ...Object.fromEntries(Object.entries(set === 'subtropical' ? SUBTROPICAL : NORTH).map(([k, o]) => [k, crown({ ...o, sheet: true })])),
    ...(set === 'subtropical' && Object.fromEntries(Object.entries(PALMS).map(([k, o]) => [k, palmTree(o)]))), ...planting(),
  });
  const small = _cache.small || (_cache.small = { shrub: shrub({ seed: 83, cards: 10 }), grass: grassTuft() });
  if (set === 'southeast') return (_cache[set] = { ...Object.fromEntries(Object.entries(SE).map(([k, o]) => [k, crown(o)])), ...small });
  _cache[set] = {
    planeA: broadleaf({ seed: 11, trunkH: 3.1, trunkR: 0.27, cy: 7.7, rx: 4.6, ry: 4.4, rz: 4.4, cards: 70, card: 2.8, limbs: 4, twigs: 4, reach: 0.72, leaf: 'plane', bark: 'barkPlane', wind: 0.3, shell: 0.5 }),
    planeB: broadleaf({ seed: 23, trunkH: 3.5, trunkR: 0.25, cy: 8.7, rx: 3.9, ry: 5.0, rz: 4.1, cards: 72, card: 2.7, limbs: 3, twigs: 5, reach: 0.7, leaf: 'plane', bark: 'barkPlane', wind: 0.32, shell: 0.5 }),
    round: broadleaf({ seed: 37, trunkH: 2.2, trunkR: 0.2, cy: 5.3, rx: 3.3, ry: 3.1, rz: 3.3, cards: 64, card: 2.3, limbs: 4, twigs: 3, reach: 0.7, leaf: 'small', bark: 'barkDark', wind: 0.22, shell: 0.4 }),
    oak: broadleaf({ seed: 41, trunkH: 1.9, trunkR: 0.36, cy: 5.6, rx: 6.0, ry: 3.6, rz: 5.6, cards: 66, card: 3.0, limbs: 5, twigs: 3, reach: 0.8, leaf: 'small', bark: 'barkDark', wind: 0.24, flatTop: true, shell: 0.45 }),
    palm: palm({ seed: 53, height: 10.5, trunkR: 0.46, fronds: 42, frondL: 4.9, frondW: 1.7, wind: 0.45 }),
    cypress: broadleaf({ seed: 61, trunkH: 2.3, trunkR: 0.5, cy: 8.4, rx: 6.8, ry: 4.6, rz: 6.2, cards: 72, card: 3.2, limbs: 5, twigs: 3, reach: 0.78, limbR: 0.66, leaf: 'cypress', bark: 'barkDark', wind: 0.22, flatTop: true, shell: 0.45, padTilt: [8, 34], padFrac: 0.5, upMix: 0.3, sph: 0.65, fold: 0.3 }),
    pine: pine({ seed: 71, height: 16.5, trunkR: 0.38, crownBase: 5.0, spread: 3.4, whorl: 1.5, wind: 0.3 }),
    ...small,
  };
  return _cache[set];
}
