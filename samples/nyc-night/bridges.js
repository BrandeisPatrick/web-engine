// The East River bridges over their mapped decks (world/RoadNetwork.js builds the decks, their piers and barriers): what
// stands above them, astride the open roadways. The map has the towers as solid buildings across the bridge; map-edits.json
// takes those out and this file builds them in their places.
//   Brooklyn      granite towers with two pointed arches, four cables, suspenders and the fan of diagonal stays
//   Manhattan     blue steel towers braced with crosses, four cables
//   Williamsburg  grey steel towers, straight backstays (its side spans hang from nothing), deep trusses beside the deck
//   Queensboro    no cables: two cantilever trusses that rise to four pairs of spired towers
// Sizes across the bridge are the mapped roadways' (d, metres to the right of the line from the Manhattan tower to the
// other one), heights are the real ones over the deck, so the towers stand as high over the road as they do. At night a
// string of lamps on the cables and floodlight up the towers from the deck. Per bridge: one mesh of towers, cables and
// trusses, one of the thin ropes (only near), one of lamps.
import * as THREE from 'three';
import { geoAt } from './geo.js';

/** Bake-frame places of the towers; legs: [d, width]; side: length of the side spans; top: tower height over the deck. */
const BRIDGES = [
  { name: 'Brooklyn Bridge', kind: 'stone', towers: [[-1004, 5477], [-669, 5829]], legs: [[-19, 5.6], [-3.6, 4.2], [15.2, 5.6]], deep: 9, top: 45, side: 270, cables: [-15.9, -6.2, -1.1, 11.8], color: 0x8a7a68 },
  { name: 'Manhattan Bridge', kind: 'steel', towers: [[-414, 5308], [-240, 5721]], legs: [[-12.2, 3.2], [24.4, 3.2]], deep: 7, top: 62, side: 210, cables: [-10.9, -0.6, 12.8, 23.1], color: 0x4a6a8c },
  { name: 'Williamsburg Bridge', kind: 'steel', towers: [[993, 4681], [1446, 4862]], legs: [[-11.8, 3.4], [30.8, 3.4]], deep: 8, top: 58, side: 175, cables: [-10.4, 29.3], color: 0x7d8287, backstay: true, truss: 6 },
  { name: 'Queensboro Bridge', kind: 'cantilever', towers: [[2311, -266], [2623, -87], [2790, 9], [3050, 158]], legs: [[-11.4, 2.6], [15.7, 2.6]], deep: 5, top: 46, side: 120, color: 0x8c8371 },
];

/** Triangles gathered into one geometry: beams between two points, and prisms along the bridge. */
class Mass {
  constructor() { this.pos = []; this.nor = []; this.up = []; }
  quad(a, b, c, d, deck) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (const p of [a, b, c, a, c, d]) { this.pos.push(...p); this.nor.push(nx, ny, nz); this.up.push(p[1] - deck); }
  }
  /** A box from p to q, w wide (across, level) and h high (or deep, for an upright one). */
  beam(p, q, w, h, deck, caps = true) {
    const D = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize();
    const S = Math.abs(D.y) > 0.999 ? this.side.clone() : new THREE.Vector3(-D.z, 0, D.x).normalize(), T = new THREE.Vector3().crossVectors(S, D);
    const c = (o, i, j) => [o[0] + S.x * i * w / 2 + T.x * j * h / 2, o[1] + S.y * i * w / 2 + T.y * j * h / 2, o[2] + S.z * i * w / 2 + T.z * j * h / 2];
    const A = [c(p, -1, -1), c(p, 1, -1), c(p, 1, 1), c(p, -1, 1)], B = [c(q, -1, -1), c(q, 1, -1), c(q, 1, 1), c(q, -1, 1)];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(A[j], A[i], B[i], B[j], deck); }
    if (caps) { this.quad(A[0], A[1], A[2], A[3], deck); this.quad(B[3], B[2], B[1], B[0], deck); }
  }
  /** A geometry in the bridge's own frame (x across, y up, z along), placed by put(x, y, z) -> world point. */
  shape(g, put, deck) {
    const n = g.index ? g.toNonIndexed() : g, P = n.attributes.position;
    for (let i = 0; i < P.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => put(P.getX(i + k), P.getY(i + k), P.getZ(i + k)));
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      for (const p of [a, b, c]) { this.pos.push(...p); this.nor.push(nx, ny, nz); this.up.push(p[1] - deck); }
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('aUp', new THREE.Float32BufferAttribute(this.up, 1));
    g.computeBoundingSphere();
    return g;
  }
}

/** The bridge's paint or stone, lit from the deck at night (uFlood: 0 by day). */
function skin(color, stone, uFlood) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: stone ? 0.92 : 0.6, metalness: stone ? 0 : 0.35 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uFlood = uFlood;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aUp; varying float vUp; varying vec3 vBr;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvUp = aUp; vBr = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uFlood; varying float vUp; varying vec3 vBr;')
      .replace('#include <color_fragment>', stone ? `#include <color_fragment>
        { // granite in courses 1.2 m high, each block a little lighter or darker; the joints fade out with distance
          float row = floor(vBr.y / 1.2), along = (vBr.x + vBr.z) * 0.72 / 2.4 + 0.5 * mod(row, 2.0);
          float tone = fract(sin(dot(vec2(row, floor(along)), vec2(12.9898, 78.233))) * 43758.5453);
          float px = max(fwidth(vBr.y), 1e-3), edge = min(fract(vBr.y / 1.2), 1.0 - fract(vBr.y / 1.2)) * 1.2;
          diffuseColor.rgb *= 0.86 + 0.22 * tone - 0.3 * (1.0 - smoothstep(0.02, 0.06 + px, edge)) * (1.0 - smoothstep(0.05, 0.4, px));
        }` : '#include <color_fragment>')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.8, 0.56) * uFlood * (vUp > 0.0 ? 0.12 + 0.88 * exp(-vUp / 26.0) : 0.12 * exp(vUp / 6.0));`);
  };
  m.customProgramCacheKey = () => `nyc-bridge-${stone ? 'stone' : 'steel'}`;
  return m;
}

/**
 * { world, scene, desk } -> { group, counts, setDarkness(k), update(cameraPosition) }. `world` with its roads built (the
 * decks' heights are read from it).
 */
export function buildBridges({ world, scene, desk = true }) {
  const group = new THREE.Group(); group.name = 'bridges-nyc';
  const uFlood = { value: 0 }, lampM = new THREE.MeshBasicMaterial({ color: 0xffffff }), lampG = new THREE.OctahedronGeometry(0.34, 0);
  const near = [], counts = { bridges: 0, lamps: 0, ropes: 0, triangles: 0 };
  const LAMP = new THREE.Color(1.0, 0.86, 0.62);
  for (const B of BRIDGES) {
    const T = B.towers.map(([x, z]) => geoAt(world, x, z)), A = T[0], Z = T.at(-1), L = Math.hypot(Z.x - A.x, Z.z - A.z), ux = (Z.x - A.x) / L, uz = (Z.z - A.z) / L;
    const at = (s, d, y) => [A.x + ux * s - uz * d, y, A.z + uz * s + ux * d];
    const S = T.map((t) => (t.x - A.x) * ux + (t.z - A.z) * uz);
    // the deck's height along the bridge: the highest roadway found across it, every 6 m, gaps bridged
    const s0 = -B.side, s1 = L + B.side, lanes = [B.legs[0][0], B.legs.at(-1)[0]], H = [];
    for (let s = s0; s <= s1 + 6; s += 6) {
      let y = -Infinity;
      for (let d = lanes[0] + 5; d < lanes[1] - 4; d += 2.5) { const p = at(s, d), g = world.getGroundHeight(p[0], p[2], 80); if (g > y) y = g; }
      H.push(y);
    }
    const deck = (s) => { const f = Math.max(0, Math.min(H.length - 1.001, (s - s0) / 6)), i = Math.floor(f); return H[i] + (H[i + 1] - H[i]) * (f - i); };
    if (!S.every((s) => deck(s) > world.waterLevel + 8)) { console.warn(`[nyc] ${B.name}: no deck at its towers`); continue; }
    const M = new Mass(), R = new Mass(), lamps = [];
    M.side = R.side = new THREE.Vector3(-uz, 0, ux);
    const [dl, dr] = [B.legs[0], B.legs.at(-1)], left = dl[0] - dl[1] / 2, right = dr[0] + dr[1] / 2;
    // ---------------------------------------------------------------- towers
    for (const s of S) {
      const y = deck(s), p0 = at(s, 0), foot = Math.min(world.getGroundHeight(p0[0], p0[2], 1), world.waterLevel) - 3, top = y + B.top;
      const put = (d, h, z) => at(s + z, d, h);
      if (B.kind === 'stone') {
        const wall = new THREE.Shape([[left - 1.6, foot], [right + 1.6, foot], [right + 0.8, y - 3], [right, y - 3], [right - 0.5, top], [left + 0.5, top], [left, y - 3], [left - 0.8, y - 3]].map((q) => new THREE.Vector2(...q)));
        for (let i = 0; i + 1 < B.legs.length; i++) { // a pointed arch over each roadway
          const a = B.legs[i][0] + B.legs[i][1] / 2, b = B.legs[i + 1][0] - B.legs[i + 1][1] / 2, w = b - a, spring = y + 19, h = new THREE.Path();
          h.moveTo(a, y - 2.2); h.lineTo(b, y - 2.2); h.lineTo(b, spring);
          h.absarc(a, spring, w, 0, Math.PI / 3, false); h.absarc(b, spring, w, 2 * Math.PI / 3, Math.PI, false); h.lineTo(a, y - 2.2);
          wall.holes.push(h);
        }
        M.shape(new THREE.ExtrudeGeometry(wall, { depth: B.deep, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -B.deep / 2), put, y);
        const slab = (h, t, o) => M.shape(new THREE.BoxGeometry(right - left + 2 * o, t, B.deep + 2 * o).translate((left + right) / 2, h, 0), put, y);
        slab(top + 0.6, 1.2, 1.1); slab(top - 1.2, 0.8, 0.5); slab(top - 7.4, 0.7, 0.5); slab(top + 2, 1.6, -1.2);
        for (const [d, w] of B.legs) for (const e of [-1, 1]) M.shape(new THREE.BoxGeometry(w * 0.42, top - y - 6, 1.1).translate(d, (top + y) / 2 - 2, e * (B.deep / 2 + 0.4)), put, y); // buttresses
      } else {
        const legs = [dl, dr], taper = B.kind === 'steel' ? 0.75 : 0.6, tip = B.kind === 'steel' ? top : y + B.top * 0.8;
        for (const [d, w] of legs) {
          M.shape(new THREE.BoxGeometry(w + 3, y - 6 - foot, B.deep + 3).translate(d, (y - 6 + foot) / 2, 0), put, y); // the masonry pier
          for (const e of [-1, 1]) for (const f of [-1, 1]) M.beam(at(s + e * B.deep / 2, d + f * w / 2, y - 6), at(s + e * B.deep / 2 * taper, d + f * w / 2 * taper, tip), 0.9, 0.9, y); // four corner columns a leg
          for (let h = y - 4, k = 0; h < tip - 5; h += 6, k++) for (const e of [-1, 1]) { // lattice between them
            const c = (hh) => B.deep / 2 * (1 - (1 - taper) * (hh - y + 6) / (tip - y + 6));
            M.beam(at(s - c(h) * e, d, h), at(s + c(h + 6) * e, d, h + 6), 0.45, 0.35, y, false);
            if (e > 0) M.beam(at(s - c(h), d, h), at(s + c(h), d, h), 0.8, 0.5, y, false);
          }
          M.shape(new THREE.BoxGeometry(w + 1, 1.6, B.deep * taper + 1.4).translate(d, tip + 0.4, 0), put, y);
          if (B.kind === 'cantilever') M.shape(new THREE.ConeGeometry(1.5, B.top * 0.22, 4, 1).rotateY(Math.PI / 4).translate(d, tip + 1 + B.top * 0.11, 0), put, y);
          else M.shape(new THREE.SphereGeometry(1.5, 8, 6).translate(d, tip + 2.4, 0), put, y);
        }
        // across the road: a portal 11 m up, one at the top, and crosses between them
        const clear = y + 11, rows = B.kind === 'steel' ? [clear, clear + (tip - clear) / 2, tip - 1.5] : [clear, tip - 2];
        for (const e of [-1, 1]) {
          const o = e * B.deep * 0.4;
          for (const h of rows) M.beam(at(s + o, dl[0], h), at(s + o, dr[0], h), 0.9, 2.2, y, false);
          for (let i = 0; i + 1 < rows.length; i++) { M.beam(at(s + o, dl[0], rows[i]), at(s + o, dr[0], rows[i + 1]), 0.6, 0.9, y, false); M.beam(at(s + o, dr[0], rows[i]), at(s + o, dl[0], rows[i + 1]), 0.6, 0.9, y, false); }
        }
      }
      // what stands on the ground under the deck and beside the road stops a car (cells of 2 m, inside the leg)
      for (const [d, w] of B.kind === 'stone' ? [[(left + right) / 2, right - left]] : [dl, dr]) {
        const low = B.kind === 'stone';
        for (let a = -w / 2 + 1; a <= w / 2 - 0.9; a += 2) for (let b = -B.deep / 2 + 1; b <= B.deep / 2 - 0.9; b += 2) { const p = at(s + b, d + a); world.colliders.add(p[0] - 1, foot, p[0] + 1, low ? y - 3.5 : y + 6, p[2] - 1, p[2] + 1, 3); }
      }
    }
    // ---------------------------------------------------------------- cables, suspenders, stays
    const lamp = (p) => lamps.push(p);
    if (B.cables) {
      const [a, b] = S, mid = (a + b) / 2, top = [deck(a) + B.top, deck(b) + B.top], low = deck(mid) + 3;
      const y = (s) => {
        if (s < a) { const t = (a - s) / B.side, e = deck(s0) + 0.5; return top[0] + (e - top[0]) * t - (B.backstay ? 0 : 9 * 4 * t * (1 - t) * 0.5); }
        if (s > b) { const t = (s - b) / B.side, e = deck(s1) + 0.5; return top[1] + (e - top[1]) * t - (B.backstay ? 0 : 9 * 4 * t * (1 - t) * 0.5); }
        const t = (s - mid) / ((b - a) / 2), e = t < 0 ? top[0] : top[1]; return low + (e - low) * t * t;
      };
      const step = 12, marks = []; for (let s = s0; s < a; s += step) marks.push(s); for (let i = 0, n = Math.round((b - a) / step); i <= n; i++) marks.push(a + ((b - a) * i) / n); for (let s = b + step; s < s1; s += step) marks.push(s); marks.push(s1);
      B.cables.forEach((d, c) => {
        for (let i = 0; i + 1 < marks.length; i++) {
          const p = marks[i], q = marks[i + 1];
          M.beam(at(p, d, y(p)), at(q, d, y(q)), 0.55, 0.55, 1e4, false);
          if (c === 0 || c === B.cables.length - 1) { lamp(at(p, d, y(p) + 0.6)); lamp(at((p + q) / 2, d, y((p + q) / 2) + 0.6)); }
          for (const s of [p, (p + q) / 2]) { const g = deck(s), h = y(s); if (h - g > 1.5 && !(B.backstay && (s < a || s > b))) R.beam(at(s, d, g - 0.5), at(s, d, h), 0.09, 0.09, 1e4, false); }
        }
        if (B.kind === 'stone') for (const [s, t] of [[a, top[0]], [b, top[1]]]) for (const e of [-1, 1]) for (let r = 18; r <= 126; r += 9) R.beam(at(s, d, t - 1), at(s + e * r, d, deck(s + e * r)), 0.08, 0.08, 1e4, false);
      });
    }
    // ---------------------------------------------------------------- trusses beside the deck
    const truss = (d, from, to, bay, high) => {
      const n = Math.round((to - from) / bay); let last = null;
      for (let i = 0; i <= n; i++) {
        const s = from + ((to - from) * i) / n, g = deck(s), h = g + high(s), lo = at(s, d, g - 0.4), hi = at(s, d, h);
        M.beam(lo, hi, 0.4, 0.5, g, false);
        if (last) { M.beam(last.hi, hi, 0.7, 0.9, g, false); M.beam(last.lo, lo, 0.6, 0.8, g, false); if (i % 2) M.beam(last.lo, hi, 0.45, 0.45, g, false); else M.beam(last.hi, lo, 0.45, 0.45, g, false); }
        if (B.kind === 'cantilever') { lamp([hi[0], hi[1] + 0.8, hi[2]]); if (d < 0 && h - g > 10) M.beam(hi, at(s, dr[0], h), 0.5, 0.7, g, false); }
        last = { lo, hi };
      }
    };
    if (B.truss) for (const d of [dl[0] + 2, dr[0] - 2]) truss(d, S[0] - B.side, S[1] + B.side, 9, () => B.truss);
    if (B.kind === 'cantilever') {
      const peak = B.top * 0.78, knots = [[s0, 11], [S[0], peak], [(S[0] + S[1]) / 2, 12], [S[1], peak], [(S[1] + S[2]) / 2, 24], [S[2], peak], [(S[2] + S[3]) / 2, 12], [S[3], peak], [s1, 11]];
      const high = (s) => { for (let i = 0; i + 1 < knots.length; i++) if (s <= knots[i + 1][0] + 1e-6) { const [p, q] = [knots[i], knots[i + 1]], t = (s - p[0]) / (q[0] - p[0]), k = q[1] > p[1] ? t * t : 1 - (1 - t) * (1 - t); return p[1] + (q[1] - p[1]) * (0.35 * t + 0.65 * k); } return 11; };
      for (const d of [dl[0], dr[0]]) for (let i = 0, E = [s0, ...S, s1]; i + 1 < E.length; i++) truss(d, E[i], E[i + 1], 15, high);
    }
    // ---------------------------------------------------------------- meshes
    const mesh = new THREE.Mesh(M.geometry(), skin(B.color, B.kind === 'stone', uFlood)); mesh.name = `bridge ${B.name}`; mesh.castShadow = desk; mesh.receiveShadow = true; group.add(mesh);
    counts.triangles += M.pos.length / 9;
    if (R.pos.length) {
      const ropes = new THREE.Mesh(R.geometry(), skin(0x9a9a98, false, uFlood)); ropes.name = `bridge ropes ${B.name}`; group.add(ropes); near.push(ropes); counts.ropes += R.pos.length / 72; counts.triangles += R.pos.length / 9;
    }
    const im = new THREE.InstancedMesh(lampG, lampM, lamps.length), m4 = new THREE.Matrix4(); im.name = `bridge lamps ${B.name}`;
    lamps.forEach((p, i) => im.setMatrixAt(i, m4.makeTranslation(...p))); im.computeBoundingSphere(); group.add(im); counts.lamps += lamps.length;
    counts.bridges++;
  }
  group.traverse((o) => { o.matrixAutoUpdate = false; o.updateMatrix(); });
  scene.add(group);
  return {
    group, counts,
    /** 0 day .. 1 night: the floodlight on the towers, the lamps on the cables. */
    setDarkness(k) { uFlood.value = 0.55 * k; lampM.color.copy(LAMP).multiplyScalar(0.25 + 3.2 * k); },
    /** The ropes only within `reach` m of their bridge (thin as they are they would shimmer from further). */
    update(p, reach = desk ? 700 : 350) { for (const o of near) { const b = o.geometry.boundingSphere; o.visible = b.center.distanceTo(p) < b.radius + reach; } },
  };
}
