// The "L": the Loop's elevated railway over Lake, Wabash, Van Buren and Wells and its branches, from the tracks in
// city.json `el` (tools/bake-lake-el.mjs: OpenStreetMap railway=subway on bridges, one polyline per track, bake frame).
// A small kit placed many times by code, as a shipped game would:
//   - the bents: riveted built-up columns at the kerb lines of the street the L runs over (its centreline and half
//     width from the road under the tracks; where none runs under, at the tracks' sides), a plate cross girder from
//     column to column. A bent stands every 15 m, never in a cross street's carriageway, a junction or the river.
//   - per track two plate girders, the tie deck and two rails (not on phones), along the polyline.
// Two draws: the columns (one InstancedMesh of one column) and everything above them (one merged mesh), one material:
// dark painted steel with a canvas rivet / stiffener map (normal and roughness, metre UVs). The deck sits at a fixed
// height over the street (rails 6.6 m up, 4 m clear under the cross girders), raised where a road deck below climbs
// (the Wells Street bridge under the North Side line), and casts the striped shade the L is known for.
// Colliders: a box per column (kind 'el'), which is where a car can hit the L; the deck is out of reach.
//
//   const el = buildEl({ world, physics, scene, renderer }); // -> { group, bents, stats, dispose() }
import * as THREE from 'three';
import { instanceField, meshParts } from '@vibe/engine/render';
import { roadStyle } from '@vibe/engine/world';

const RAIL_TOP = 6.6, GIRDER = 1.25, BENT_STEP = 15, COL = [0.56, 0.44]; // m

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
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

export function buildEl({ world, physics, scene, renderer, colliders = true, rails = true }) {
  const data = world.data;
  const tracks = data.el.map((t) => ({ p: t.p, m: !!t.m })); // world frame (MapData shifts `el` with the rest)
  // the streets under it: drivable roads as segments [ax, az, bx, bz, hw]
  const segs = [];
  for (const r of data.roads) {
    if (!r || !r.p || r.b) continue;
    const st = roadStyle(r); if (st.minor) continue;
    for (let i = 0; i < r.p.length - 1; i++) segs.push([r.p[i][0], r.p[i][1], r.p[i + 1][0], r.p[i + 1][1], st.hw]);
  }
  const nearest = (x, z, test) => { // the segment nearest (x, z) passing test: [seg, t, distance]
    let best = null, bt = 0, bd = Infinity;
    for (const s of segs) {
      const dx = s[2] - s[0], dz = s[3] - s[1], L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / L2));
      const d = Math.hypot(s[0] + dx * t - x, s[1] + dz * t - z);
      if (d < bd && test(s, dx, dz, L2)) { bd = d; best = s; bt = t; }
    }
    return [best, bt, bd];
  };
  // the deck's height: rails RAIL_TOP over the ground, higher where a road deck under it climbs (smoothed over 30 m)
  const under = (x, z) => Math.max(0, world.getGroundHeight(x, z));
  const railY = (x, z, dx, dz) => { let h = 0; for (let s = -30; s <= 30; s += 6) h = Math.max(h, under(x + dx * s, z + dz * s)); return h + RAIL_TOP; };

  const B = new BoxBuf(), UP = [0, 1, 0];
  // ---------------------------------------------------------------- the decks, one per track
  for (const T of tracks) {
    const P = T.p;
    for (let i = 0; i < P.length - 1; i++) {
      const [ax, az] = P[i], [bx, bz] = P[i + 1], L = Math.hypot(bx - ax, bz - az);
      if (L < 0.3) continue;
      const n = Math.ceil(L / 10), dx = (bx - ax) / L, dz = (bz - az) / L, side = [-dz, 0, dx], along = [dx, 0, dz];
      for (let k = 0; k < n; k++) {
        const s0 = (k / n) * L, s1 = ((k + 1) / n) * L, l = (s1 - s0) / 2 + 0.12, sm = (s0 + s1) / 2;
        const x = ax + dx * sm, z = az + dz * sm, y = railY(x, z, dx, dz);
        for (const o of [-0.78, 0.78]) B.box([x + side[0] * o, y - 0.38 - GIRDER / 2, z + side[2] * o], along, UP, side, l, GIRDER / 2, 0.16, STEEL); // plate girders
        B.box([x, y - 0.26, z], along, UP, side, l, 0.1, 1.35, TIES); // tie deck
        if (rails) for (const o of [-0.72, 0.72]) B.box([x + side[0] * o, y - 0.08, z + side[2] * o], along, UP, side, l, 0.08, 0.04, RAIL); // rails
      }
    }
  }
  // ---------------------------------------------------------------- the bents: centre, axis across the street, half span
  const bents = [];
  const onLand = (x, z) => world.isLand(x, z);
  for (const T of tracks) {
    if (T.m) continue; // a movable span over the river: no bents
    const P = T.p;
    let carry = BENT_STEP / 2;
    for (let i = 0; i < P.length - 1; i++) {
      const [ax, az] = P[i], [bx, bz] = P[i + 1], L = Math.hypot(bx - ax, bz - az);
      if (L < 0.3) continue;
      const dx = (bx - ax) / L, dz = (bz - az) / L;
      for (let s = carry; s < L; s += BENT_STEP) {
        const x = ax + dx * s, z = az + dz * s;
        // the street the L runs over: a road segment within 9 m running the same way
        const [rs, rt, rd] = nearest(x, z, (g, gx, gz, L2) => Math.abs(gx * dx + gz * dz) / Math.sqrt(L2) > 0.9);
        let cx, cz, hw, ux, uz;
        if (rs && rd < 9) {
          const gx = rs[2] - rs[0], gz = rs[3] - rs[1], gl = Math.hypot(gx, gz);
          cx = rs[0] + gx * rt; cz = rs[1] + gz * rt; hw = rs[4] + 0.45; ux = -gz / gl; uz = gx / gl;
        } else { // off the street: between this track and the one beside it
          let ox = x, oz = z;
          for (const U of tracks) if (U !== T) for (let j = 0; j < U.p.length - 1; j++) {
            const [px, pz] = U.p[j], [qx, qz] = U.p[j + 1], ex = qx - px, ez = qz - pz, t = Math.max(0, Math.min(1, ((x - px) * ex + (z - pz) * ez) / (ex * ex + ez * ez || 1)));
            const wx = px + ex * t, wz = pz + ez * t; if (Math.hypot(wx - x, wz - z) < 5.5 && Math.hypot(wx - x, wz - z) > 1) { ox = wx; oz = wz; }
          }
          cx = (x + ox) / 2; cz = (z + oz) / 2; hw = Math.hypot(ox - x, oz - z) / 2 + 2.1; ux = -dz; uz = dx;
        }
        const cols = [[cx - ux * hw, cz - uz * hw], [cx + ux * hw, cz + uz * hw]];
        if (bents.some((b) => Math.hypot(b.x - cx, b.z - cz) < 7)) continue; // the other track's bent
        if (!cols.every(([px, pz]) => onLand(px, pz))) continue;
        // never in a cross street's carriageway (a junction): a road segment that is not along this street
        const crossHit = cols.some(([px, pz]) => segs.some((g) => {
          const gx = g[2] - g[0], gz = g[3] - g[1], L2 = gx * gx + gz * gz || 1;
          if (Math.abs(gx * dx + gz * dz) / Math.sqrt(L2) > 0.7) return false;
          const t = Math.max(0, Math.min(1, ((px - g[0]) * gx + (pz - g[1]) * gz) / L2));
          return Math.hypot(g[0] + gx * t - px, g[1] + gz * t - pz) < g[4] + 1.2;
        }));
        if (crossHit) continue;
        bents.push({ x: cx, z: cz, ux, uz, hw, y: railY(cx, cz, dx, dz), cols });
      }
      carry = BENT_STEP - ((L - carry) % BENT_STEP);
    }
  }
  // cross girders (in the merged mesh) and the columns (instanced)
  const colMat = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pos = new THREE.Vector3();
  for (const b of bents) {
    const across = [b.ux, 0, b.uz], along = cross(UP, across), top = b.y - 0.38 - GIRDER;
    B.box([b.x, top - 0.45, b.z], across, UP, along, b.hw + 0.35, 0.45, 0.24, STEEL); // the cross girder under the deck girders
    for (const [px, pz] of b.cols) {
      const g = Math.max(0, world.getGroundHeight(px, pz));
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(b.ux, b.uz));
      m.compose(pos.set(px, g, pz), q, sc.set(1, top - 0.9 - g, 1));
      colMat.push(m.clone());
      if (colliders) physics.addStaticBox({ center: [px, g + 2, pz], size: [COL[0] + 0.1, 4, COL[0] + 0.1], kind: 'el' });
    }
  }
  // one column: a built-up box section, a base plate and a flared bracket under the girder, unit height (scaled)
  const C = new BoxBuf(), X = [1, 0, 0], Z = [0, 0, 1];
  C.box([0, 0.5, 0], X, UP, Z, COL[0] / 2, 0.5, COL[1] / 2, STEEL);
  C.box([0, 0.015, 0], X, UP, Z, 0.5, 0.015, 0.42, CAP); // base plate (scaled with the height: stays thin)
  C.box([0, 0.97, 0], X, UP, Z, 0.42, 0.03, 0.36, STEEL); // cap plate
  for (const s of [-1, 1]) C.box([0, 0.5, s * (COL[1] / 2 + 0.03)], X, UP, Z, COL[0] / 2 - 0.06, 0.5, 0.03, CAP); // lacing face plates
  const { normalMap, roughnessMap } = steelMaps(renderer);
  const mat = new THREE.MeshStandardMaterial({ color: 0x2c332f, vertexColors: true, metalness: 0.55, roughness: 1, roughnessMap, normalMap, normalScale: new THREE.Vector2(0.9, 0.9) });
  mat.name = 'el-steel';
  const group = new THREE.Group(); group.name = 'el';
  const deck = new THREE.Mesh(B.geometry(), mat); deck.name = 'el-deck';
  const columns = new THREE.InstancedMesh(C.geometry(), mat, Math.max(1, colMat.length)); columns.name = 'el-columns';
  colMat.forEach((mm, i) => columns.setMatrixAt(i, mm)); columns.count = colMat.length; columns.computeBoundingSphere();
  for (const o of [deck, columns]) { o.castShadow = true; o.receiveShadow = true; o.matrixAutoUpdate = false; o.updateMatrix(); group.add(o); }
  if (world.occlusion) { deck.drawParts = meshParts(deck.geometry, { size: 30 }); instanceField([columns], { renderer, occlusion: world.occlusion, cell: 60 }); } // drawn by the stretches in sight
  scene.add(group);
  const stats = { tracks: tracks.length, bents: bents.length, columns: colMat.length, tris: B.i.length / 3 + (C.i.length / 3) * colMat.length };
  return { group, bents, stats, dispose() { scene.remove(group); deck.geometry.dispose(); columns.geometry.dispose(); mat.dispose(); normalMap.dispose(); roughnessMap.dispose(); } };
}
