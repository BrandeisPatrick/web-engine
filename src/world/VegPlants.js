// The palms and the planting of a plant sheet (VegTextures.js SHEET_REGIONS; made in tools/blender/vegetation/plant_sheet.py).
//   palmTree(o)   a royal, a coconut or a cabbage palm: { geo, tris, height, trunkR, colH, palm: true, hero } as VegModels.js
//                 crown() gives. The far level draws a frond as one folded card of the sheet's frond (the cabbage palm's: its
//                 fan leaf); the hero level hangs every leaflet of a feather frond on its rib as geometry, in the sheet's
//                 opaque leaflet strips: nothing of it is cut out by alpha, so no pixel is shaded for a leaf that is not there
//   planting()    { clump, hedge, tuft }: a shrub of crossed sprays, 1.2 m of clipped hedge, a tuft of tall grass; each wears
//                 the sheet's tile s0 (hedge: s2, tuft: s3), moved along by an instance's tile (VegMaterials.js VEG_TILES)
// Attributes as VegModels.js: position, normal, uv, color (AO x tint), veg = (wind weight m, leaf, card random, flutter).
import * as THREE from 'three';
import { mulberry32, clamp, lerp, smoothstep } from './geom.js';
import { GB, tube, card } from './VegModels.js';
import { sheetUV } from './VegTextures.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), DEG = Math.PI / 180;
const level = (gb, m) => ({ geo: gb.geometry(), tris: gb.I.length / 3, ...m });

export function palmTree(o) {
  const rnd = mulberry32(o.seed), far = new GB(), hero = new GB(), H = o.height, royal = o.kind === 'royal', coco = o.kind === 'coconut', fanned = o.kind === 'cabbage';
  const bark = sheetUV(royal ? 'b1' : 'b3'), lf = sheetUV('leaflet'), strip = (k) => lerp(lf.u0, lf.u1, (k + 0.5) / 4), wide = (lf.u1 - lf.u0) / 4 * 0.38;
  // 1. the trunk: a royal palm's a grey column that swells in the middle, a coconut's thin and curved, a cabbage palm's even
  const lean = coco ? V(1.5, 0, 0.5) : V((rnd() - 0.5) * 0.25, 0, (rnd() - 0.5) * 0.25), N = 12, tp = [], tr = [];
  for (let k = 0; k <= N; k++) {
    const t = k / N, y = -0.6 + (H + 0.6) * t, b = coco ? Math.sin(t * Math.PI * 0.5) ** 1.4 : t * t;
    tp.push(V(lean.x * b, y, lean.z * b));
    tr.push(o.trunkR * (royal ? 0.82 + 0.3 * Math.sin(Math.PI * clamp(t * 0.95 + 0.08, 0, 1)) : coco ? 1 - 0.3 * t : 1) + o.trunkR * (y < 0.7 ? (coco ? 0.7 : 0.35) * ((0.7 - y) / 1.3) ** 1.6 : 0));
  }
  const ao = (y) => (0.7 + 0.3 * smoothstep(-0.3, 1.6, y)) * (1 - 0.3 * smoothstep(H - 1.6, H, y) * (royal ? 0 : 1)), vs = coco ? 9 : H + 1;
  tube(far, tp.filter((_, i) => i % 2 === 0), tr.filter((_, i) => i % 2 === 0), 7, bark, { vScale: vs, ao }); tube(hero, tp, tr, 14, bark, { vScale: vs, ao });
  const top = tp[N].clone(), C = top.clone().add(V(0, royal ? 1.5 : 0.35, 0));
  const flat = (k) => ({ u0: strip(k) - wide, u1: strip(k) + wide, v0: lf.v0, v1: lf.v1 });
  if (royal) for (const [gb, s] of [[far, 6], [hero, 12]]) tube(gb, [top.clone().add(V(0, -0.02, 0)), top.clone().add(V(0, 0.12, 0)), top.clone().add(V(0, 0.8, 0)), C.clone().add(V(0, 0.2, 0))], [0.2, 0.235, 0.17, 0.09], s, flat(3), { vScale: 2, ao: () => 0.92 }); // the crownshaft
  else for (const [gb, s] of [[far, 5], [hero, 9]]) tube(gb, [top.clone().add(V(0, -0.5, 0)), top, C], [o.trunkR * 1.05, o.trunkR * 1.35, 0.06], s, bark, { vScale: 4, ao: () => 0.5 });
  if (!royal) for (let i = 0; i < (fanned ? 26 : 9); i++) { // the stubs of old stalks under the crown
    const a = i * 2.4, y = H - (fanned ? 1.7 : 0.4) * rnd(), r = o.trunkR * 0.95, d = V(Math.sin(a), 0, Math.cos(a)), b = d.clone().multiplyScalar(r).add(V(lerp(top.x, tp[N - 1].x, clamp(H - y, 0, 1)), y, lerp(top.z, tp[N - 1].z, clamp(H - y, 0, 1))));
    tube(hero, [b, b.clone().addScaledVector(d, 0.1).add(V(0, 0.2, 0)), b.clone().addScaledVector(d, 0.24).add(V(0, 0.36, 0))], [0.05, 0.035, 0.02], 3, flat(2), { vScale: 1, ao: () => 0.62 });
  }
  const Rad = V(1, 0.8, 1).multiplyScalar(fanned ? 1.9 : o.frondL * 0.85), wind = (t) => o.wind * Math.pow(t, 1.5);
  const light = (p, up, k) => { // the crown's roundness, then the leaf's own face
    const g = p.clone().sub(C).divide(Rad); if (g.lengthSq() < 1e-5) g.set(0, 1, 0);
    return g.normalize().multiplyScalar(k).addScaledVector(up, 1 - k).addScaledVector(UP, 0.12).normalize();
  };
  const shade = (p) => { const d = p.clone().sub(C).divide(Rad), r = d.length(); return (0.42 + 0.58 * smoothstep(0.05, 0.85, r)) * (0.72 + 0.28 * smoothstep(-0.9, 0.5, d.y)); };
  for (let i = 0; i < o.fronds; i++) {
    const f = i / (o.fronds - 1), az = i * 2.39996 + (rnd() - 0.5) * 0.3, dead = !royal && f > (fanned ? 0.93 : 0.96), rn = rnd();
    const el = (fanned ? 80 - 128 * f ** 0.85 : royal ? 76 - 84 * f : 78 - 112 * f ** 0.9) * DEG + (rnd() - 0.5) * 0.16, L = o.frondL * (0.88 + 0.2 * rnd()) * (f < 0.12 ? 0.8 : 1), sag = (royal ? 0.42 : coco ? 0.5 : 0.28) * (0.75 + 0.5 * rnd()) * Math.max(0.25, Math.cos(el));
    const dh = V(Math.sin(az), 0, Math.cos(az)), S = C.clone().addScaledVector(dh, 0.05 + 0.08 * f).add(V(0, royal ? 0.12 - 0.1 * f : 0.05 - 0.32 * f, 0)), stalk = fanned ? 0.95 + 0.35 * rnd() : 0;
    const len = L + stalk, at = (t) => S.clone().addScaledVector(dh, len * t * Math.cos(el) * (1 - 0.12 * t * t * sag)).add(V(0, len * (t * Math.sin(el) - sag * t * t * (fanned ? 0.55 : 0.95)), 0));
    const side = dh.clone().cross(UP).normalize(), tw = (rnd() - 0.5) * 0.5, val = (1 + (rnd() - 0.5) * 0.3) * (f < 0.1 ? 1.12 : 1), hue = (rnd() - 0.5) * 0.08, tint = dead ? (fanned ? [1.7 * val, 1.05 * val, 0.7 * val] : [val, val, val]) : [val * (1 + hue + (coco ? f * 0.12 : 0)), val, val * (1 - hue)];
    const frame = (t) => { const T = at(Math.min(1, t + 0.03)).sub(at(Math.max(0, t - 0.03))).normalize(), s = side.clone().applyAxisAngle(T, tw * t); return { T, s, n: s.clone().cross(T).normalize() }; };
    const put = (gb, p, n, u, v, a, w, fl, leaf = 1, c = tint) => gb.v(p.x, p.y, p.z, n.x, n.y, n.z, u, v, [a * c[0], a * c[1], a * c[2]], w, leaf, rn, fl);
    if (fanned) { // a stalk and the fan, folded along its rib, its sides and tip hanging
      const uv = sheetUV('t5'), t0 = stalk / len;
      for (const [gb, nx, ny] of [[far, 2, 2], [hero, 6, 5]]) {
        const a = at(0), b = at(t0 + 0.06), fr = frame(0.3), k = gb.n; // the stalk: a thin strip
        for (const [p, w, t] of [[a, 0.022, 0], [b, 0.014, t0]]) for (const q of [-1, 1]) put(gb, p.clone().addScaledVector(fr.s, q * w), light(p, fr.n, 0.3), strip(3), lerp(lf.v0, lf.v1, 0.5), shade(p) * 0.9, wind(t), 0.2);
        gb.quad(k, k + 1, k + 3, k + 2);
        const g0 = gb.n, hang = 0.3 + 0.35 * f + 0.2 * rn;
        for (let j = 0; j <= ny; j++) for (let q = 0; q <= nx; q++) {
          const y = j / ny, x = (q / nx) * 2 - 1, t = lerp(t0 - 0.12 * L / len, 1, y), F = frame(t), r2 = x * x;
          const p = at(t).addScaledVector(F.s, x * o.half * (1 - 0.1 * r2)).addScaledVector(F.n, 0.13 * Math.abs(x)).add(V(0, -hang * (0.45 * r2 * Math.abs(x) + 0.5 * y ** 3), 0));
          put(gb, p, light(p, F.n.clone().addScaledVector(F.s, x * 0.5), 0.45), lerp(uv.u0, uv.u1, x * 0.5 + 0.5), lerp(uv.v1, uv.v0, y), shade(p), wind(t), 0.4 + t);
        }
        for (let j = 0; j < ny; j++) for (let q = 0; q < nx; q++) { const c = g0 + j * (nx + 1) + q; gb.quad(c, c + 1, c + nx + 2, c + nx + 1); }
      }
      continue;
    }
    { // the far level: the sheet's frond folded along its rib; its leaflets lifted (royal) or hanging (coconut)
      const uv = sheetUV('frond'), K = 5, k0 = far.n, beta = (royal ? 14 : -34) * DEG;
      for (let k = 0; k <= K; k++) {
        const t = k / K, p = at(t), F = frame(t);
        for (const x of [-1, 0, 1]) {
          const q = p.clone().addScaledVector(F.s, x * o.half * Math.cos(beta)).addScaledVector(F.n, Math.abs(x) * o.half * Math.sin(beta));
          put(far, q, light(q, F.n, 0.5), lerp(uv.u0, uv.u1, t), lerp(uv.v0, uv.v1, x * 0.5 + 0.5), shade(q), wind(t), 0.3 + t);
        }
      }
      for (let k = 0; k < K; k++) for (const q of [0, 1]) far.quad(k0 + k * 3 + q, k0 + k * 3 + 3 + q, k0 + k * 3 + 4 + q, k0 + k * 3 + 1 + q);
    }
    { // the hero level: the rib, then its leaflets, a royal palm's in two ranks (a plume), a coconut's hanging
      const K = 8, k0 = hero.n, n = Math.round(L * (royal ? 9 : 6.8)), tip = (t) => 0.4 + 0.6 * Math.sin(Math.PI * clamp((t - 0.06) * 0.98 + 0.07, 0, 1)) ** 0.6;
      for (let k = 0; k <= K; k++) {
        const t = k / K, p = at(t), F = frame(t), w = lerp(0.045, 0.006, t);
        for (const [x, h] of [[-1, 0], [0, 0.7], [1, 0]]) { const q = p.clone().addScaledVector(F.s, x * w).addScaledVector(F.n, h * w); put(hero, q, light(q, F.n.clone().addScaledVector(F.s, x), 0.2), strip(dead && !fanned ? 2 : 3), lerp(lf.v0, lf.v1, t), shade(p), wind(t), 0.3 + t); }
      }
      for (let k = 0; k < K; k++) for (const q of [0, 1]) hero.quad(k0 + k * 3 + q, k0 + k * 3 + 3 + q, k0 + k * 3 + 4 + q, k0 + k * 3 + 1 + q);
      for (const sd of [-1, 1]) for (let j = 0; j < n; j++) {
        const t = 0.13 + 0.865 * (j + 0.3 * rnd()) / n; if (dead && rnd() < 0.3) continue;
        const F = frame(t), p = at(t), l = o.half * 1.18 * tip(t) * (0.9 + 0.2 * rnd()), lean2 = lerp(0.98, 0.5, t) + (rnd() - 0.5) * 0.12, lift = (royal ? (j % 2 ? 0.62 : -0.12) : -0.18) + (rnd() - 0.5) * 0.24, drop = l * (royal ? 0.3 : 0.62) * (0.7 + 0.6 * rnd());
        const d = F.T.clone().multiplyScalar(Math.cos(lean2)).addScaledVector(F.s, sd * Math.sin(lean2) * Math.cos(lift)).addScaledVector(F.n, Math.sin(lean2) * Math.sin(lift)).normalize();
        const w = d.clone().cross(F.n).normalize().multiplyScalar(0.021 + 0.005 * rnd()), v = 0.86 + 0.28 * rnd(), col = strip(dead ? 2 : rnd() < 0.45 ? 1 : 0), c = [tint[0] * v, tint[1] * v, tint[2] * v], a0 = shade(p) * 0.86, k1 = hero.n;
        const m = p.clone().addScaledVector(d, l * 0.5), e = p.clone().addScaledVector(d, l); m.y -= drop * 0.2; e.y -= drop;
        const n1 = light(m, F.n.clone().addScaledVector(d, -0.2), 0.35), a1 = shade(m), wt = wind(t);
        put(hero, p.clone().addScaledVector(w, 0.5), n1, col - wide, lf.v0, a0, wt, 0.3 + t, 1, c); put(hero, p.clone().addScaledVector(w, -0.5), n1, col + wide, lf.v0, a0, wt, 0.3 + t, 1, c);
        put(hero, m.clone().add(w), n1, col - wide, lerp(lf.v0, lf.v1, 0.5), a1, wt, 0.7 + t, 1, c); put(hero, m.sub(w), n1, col + wide, lerp(lf.v0, lf.v1, 0.5), a1, wt, 0.7 + t, 1, c);
        put(hero, e, light(e, F.n.clone().addScaledVector(d, 0.3), 0.35), col, lf.v1, shade(e), wt * 1.1, 1.2 + t, 1, c);
        hero.quad(k1, k1 + 1, k1 + 3, k1 + 2); hero.tri(k1 + 2, k1 + 3, k1 + 4);
      }
    }
  }
  if (coco) for (let i = 0; i < 9; i++) { // coconuts, green and ripe
    const a = i * 2.4 + rnd(), b = C.clone().add(V(Math.sin(a) * 0.26, -0.42 - rnd() * 0.22, Math.cos(a) * 0.26)), g = new THREE.IcosahedronGeometry(0.125, 1), P = g.getAttribute('position'), c = rnd() < 0.4 ? strip(2) : strip(3);
    for (let k = 0; k < P.count; k++) { const n = V().fromBufferAttribute(P, k).normalize(); hero.v(b.x + n.x * 0.125, b.y + n.y * 0.15, b.z + n.z * 0.125, n.x, n.y, n.z, c, lerp(lf.v0, lf.v1, 0.4), 0.75, 0, 0, 0, 0); if (k % 3 === 2) hero.tri(hero.n - 3, hero.n - 2, hero.n - 1); }
  }
  const m = { height: H + 2.5, trunkR: o.trunkR, colH: H * 0.95, palm: true };
  return { ...level(far, m), hero: level(hero, m) };
}

/** The planting's meshes: see the header. */
export function planting() {
  const T = (k) => { const u = sheetUV(k), e = 1 / 2048; return { u0: u.u0 + e, v0: u.v0 + e, u1: u.u1 - e, v1: u.v1 - e }; };
  const small = (gb, height) => level(gb, { height, trunkR: 0, colH: 0 });
  // a shrub, 1.1 m high at scale 1: sprays that lean out of its foot all round, steeper ones inside
  const clump = new GB(); {
    const rnd = mulberry32(83), C = V(0, 0.35, 0), Rad = V(0.7, 0.75, 0.7), p = { C, Rad, sph: 0.7, upMix: 0.25, ao: (q) => 0.4 + 0.6 * smoothstep(-0.05, 0.85, q.y + 0.35 * Math.hypot(q.x, q.z)), wind: (q) => 0.05 * clamp(q.y, 0, 1), flutter: 0.6 };
    for (let i = 0; i < 9; i++) {
      const a = i * 2.39996 + rnd() * 0.4, e = (i < 5 ? 48 + rnd() * 14 : 70 + rnd() * 14) * DEG, up = V(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)), h = i < 5 ? 0.46 : 0.54;
      card(clump, up.clone().multiplyScalar(h * 0.94).add(V(0, -0.03, 0)), up, UP.clone().cross(up).normalize().applyAxisAngle(up, (rnd() - 0.5) * 0.7), h, h, i % 2 ? 0.25 : -0.2, T('s0'), { ...p, rnd: rnd() });
    }
  }
  // 1.2 m of hedge along x, 1 m high, 0.66 m deep: a dark core, a skin of leaves a hand's breadth out, sprigs over its edges
  const hedge = new GB(); {
    const rnd = mulberry32(97), t = T('s2'), dark = sheetUV('leaflet'), du = lerp(dark.u0, dark.u1, 0.375), dv = lerp(dark.v0, dark.v1, 0.2), X = 0.6, Y = 0.94, D = 0.27;
    const face = (a, b, c, d, n) => { const k = hedge.n; for (const q of [a, b, c, d]) hedge.v(...q, ...n, du, dv, 0.16, 0, 1, 0.5, 0); hedge.quad(k, k + 1, k + 2, k + 3); };
    face([-X, 0, D], [X, 0, D], [X, Y, D], [-X, Y, D], [0, 0, 1]); face([X, 0, -D], [-X, 0, -D], [-X, Y, -D], [X, Y, -D], [0, 0, -1]); face([-X, Y, D], [X, Y, D], [X, Y, -D], [-X, Y, -D], [0, 1, 0]);
    for (const s of [-1, 1]) face([s * X, 0, s * D], [s * X, 0, -s * D], [s * X, Y, -s * D], [s * X, Y, s * D], [s, 0, 0]);
    const skin = (P, n, nx, ny, u0, v0, us, vs) => { // a bumpy sheet of leaves over a side
      const k = hedge.n;
      for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
        const x = i / nx, y = j / ny, q = P(x, y), b = 0.045 + 0.03 * Math.sin(x * 5 + y * 7) * (i % nx ? 1 : 0), m = V(n[0] + (x - 0.5) * 0.3, n[1] + 0.25 + (n[1] ? 0 : (y - 0.5) * 0.5), n[2] + (n[1] ? (0.5 - y) * 0.6 : 0)).normalize();
        hedge.v(q[0] + n[0] * b, q[1] + n[1] * b, q[2] + n[2] * b, m.x, m.y, m.z, lerp(t.u0, t.u1, u0 + x * us), lerp(t.v1, t.v0, v0 + y * vs), n[1] ? 1 : 0.55 + 0.45 * smoothstep(0, 0.8, y), 0.012, 1, 0.5, 0.35);
      }
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const c = k + j * (nx + 1) + i; hedge.quad(c, c + 1, c + nx + 2, c + nx + 1); }
    };
    const E = X + 0.03; // (each block's skin runs a little into the next one's)
    skin((x, y) => [lerp(-E, E, x), y * (Y + 0.05), D], [0, 0, 1], 4, 3, 0.05, 0, 0.9, 0.84); skin((x, y) => [lerp(E, -E, x), y * (Y + 0.05), -D], [0, 0, -1], 4, 3, 0.05, 0, 0.9, 0.84);
    skin((x, y) => [lerp(-E, E, x), Y, lerp(D + 0.03, -D - 0.03, y)], [0, 1, 0], 4, 2, 0.05, 0.3, 0.9, 0.5);
    for (const s of [-1, 1]) skin((x, y) => [s * X, y * (Y + 0.05), s * lerp(D + 0.05, -D - 0.05, x)], [s, 0, 0], 2, 3, 0.2, 0, 0.5, 0.84);
    const p = { C: V(0, 0.5, 0), Rad: V(0.9, 0.7, 0.5), sph: 0.8, upMix: 0.4, ao: () => 0.95, wind: () => 0.02, flutter: 0.6 };
    for (let i = 0; i < 9; i++) { // the sheet's top edge (its uneven rim) standing up along the hedge's top edges and across it
      const z = [-D, 0, D][i % 3], x = lerp(-0.42, 0.42, ((i / 3) | 0) / 2) + (rnd() - 0.5) * 0.1, u = rnd() * 0.6, up = V((rnd() - 0.5) * 0.3, 1, z * 0.9).normalize();
      card(hedge, V(x, Y + 0.05, z), up, V(1, 0, (rnd() - 0.5) * 0.5).normalize(), 0.23, 0.08, 0.1, { u0: lerp(t.u0, t.u1, u), u1: lerp(t.u0, t.u1, u + 0.4), v0: t.v0, v1: lerp(t.v0, t.v1, 0.14) }, { ...p, rnd: rnd() });
    }
  }
  // tall grass, 1 m at scale 1: four crossed cards of blades, two leaning
  const tuft = new GB(); {
    const p = { normal: (pos, n, out) => out.copy(n).multiplyScalar(0.3).add(V(pos.x * 0.6, 1, pos.z * 0.6)).normalize(), ao: (q) => 0.45 + 0.55 * clamp(q.y / 0.6, 0, 1), wind: (q) => 0.1 * clamp(q.y, 0, 1) ** 1.5, flutter: 0.9 };
    for (let i = 0; i < 4; i++) { const a = i * 0.785 + 0.2, side = V(Math.cos(a), 0, Math.sin(a)), up = V(-Math.sin(a) * (i % 2 ? 0.22 : -0.14), 1, Math.cos(a) * (i % 2 ? 0.22 : -0.14)).normalize(); card(tuft, up.clone().multiplyScalar(0.48), up, side, 0.52, 0.5, i % 2 ? 0.15 : 0, T('s3'), { ...p, rnd: i / 4 }); }
  }
  return { clump: small(clump, 1.1), hedge: small(hedge, 1), tuft: small(tuft, 1) };
}

