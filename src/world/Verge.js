// Verge: the ground beside the roads and the islands of the freeway's exits and entrances (docs/WORLD_STANDARD.md
// section 6, figures in standard.js VERGE). Built by MapWorld (option `verge`) after the road network, read from it:
//   - the verge class: over the city's box, a texel every VERGE.cell m saying grass or concrete by context (concrete
//     under and beside a deck, in a built-up block, on a pier, round a building's foot; grass elsewhere: embankments,
//     open land, the islands). The ground material (Shore.js createGroundMaterial) draws it in place of its base
//     ground, so no road looks onto the bare base; nothing is added to the scene for it. Past the city's box it leaves
//     the context ring's painted streets and yards alone (they are the ground there).
//   - islands: past each gore's painted wedge (RoadMerges.js, RoadNetwork.gores), the land between the ramp and the
//     main carriageway: a kerb along both edges and round the nose, grass inside (at street level) or a raised
//     concrete slab (in a cutting); none of it under a deck (the bridge's piers stand there) or on a deck.
//
//   const v = buildVerge(world);     // world.verge: { kindAt(x, z), islands, data, rect, cell, texture? }
// kindAt(x, z): 'verge' where the class covers the ground (any land in the box), else null (tools/verge-check.mjs).
import * as THREE from 'three';
import { RBIT } from './RoadNetwork.js';
import { VERGE as V } from './standard.js';
import { pointInRing } from './geom.js';

/** A sum table of the raster's bits b (1 m cells): count(x0, z0, x1, z1) of cells set in the box. */
function sumTable(r, b) {
  const W = r.w + 1, T = new Uint32Array(W * (r.h + 1));
  for (let k = 0; k < r.h; k++) {
    let row = 0;
    for (let i = 0; i < r.w; i++) { row += r.data[k * r.w + i] & b ? 1 : 0; T[(k + 1) * W + i + 1] = T[k * W + i + 1] + row; }
  }
  const cl = (v, n) => Math.max(0, Math.min(n, v));
  return (x0, z0, x1, z1) => {
    const i0 = cl(Math.floor((x0 - r.minX) / r.res), r.w), i1 = cl(Math.floor((x1 - r.minX) / r.res), r.w);
    const k0 = cl(Math.floor((z0 - r.minZ) / r.res), r.h), k1 = cl(Math.floor((z1 - r.minZ) / r.res), r.h);
    return T[k1 * W + i1] - T[k0 * W + i1] - T[k1 * W + i0] + T[k0 * W + i0];
  };
}

/**
 * The islands behind every gore's nose: [{ L: [[x, z, y]], R: [[x, z, y]], cut, deck: [bool], exit }] (L along the ramp's
 * paving, R along the main carriageway's), from the nose (the painted wedge's wide end) while the two are at most
 * VERGE.island.wide apart, nothing crosses between them and no cutting's wall stands between them.
 */
export function goreIslands(net) {
  const cut = net.surface && net.surface.cut, out = [], I = V.island;
  const overhead = (x, z, y) => { let d = false; net.deckHash.forEachNear(x, z, 2, (sg, t) => { if (sg.ha + (sg.hb - sg.ha) * t > y + 2) d = true; }); return d; };
  const street = (x, z) => { let hit = false; net.segHash.forEachNear(x, z, 0, (sg) => { if (sg.road && sg.road.st && !/^(motorway|trunk)/.test(sg.road.st.cls)) hit = true; }); return hit; };
  for (const R of net.roads) for (const G of R.gores || []) {
    if (R.bridge || G.pts.some((g) => g.main && g.main.R.bridge)) continue; // a deck's gore: the decks' own barriers
    const C = G.chain, last = G.pts[G.pts.length - 1], first = G.pts[0], dc = Math.sign(last.c - first.c) || 1;
    const P = R.gpts || R.pts, pp = R.pp0;
    const at = (s) => { let i = 0; while (i < pp.s.length - 2 && pp.s[i + 1] < s) i++; const t = (s - pp.s[i]) / ((pp.s[i + 1] - pp.s[i]) || 1); return [P[i][0] + (P[i + 1][0] - P[i][0]) * t, P[i][1] + (P[i + 1][1] - P[i][1]) * t]; };
    // the ramp's arc position at the nose, then away from the gore along it
    const nose = C.off(last.c, G.side * last.L);
    let sN = 0, bd = Infinity;
    for (let s = 0; s <= pp.L; s += 1) { const q = at(s), d = Math.hypot(q[0] - nose[0], q[1] - nose[1]); if (d < bd) { bd = d; sN = s; } }
    const dir = G.merge ? -1 : 1, Ls = [], Rs = [], deck = [];
    for (let k = 0; k * I.step <= I.length; k++) {
      const s = sN + dir * k * I.step;
      if (s < 0 || s > pp.L) break;
      const [x, z] = at(s), pr = C.project(x, z), Lc = G.side * pr.u;
      if ((pr.c - last.c) * dc < -1) break; // back over the painted wedge
      const eR = Lc - G.hwR - I.kerbOff, eM = G.hw + I.kerbOff;
      if (eR - eM > I.wide) break;
      if (eR - eM < I.min) { if (k < 3) continue; break; }
      const a = C.off(pr.c, G.side * eR), b = C.off(pr.c, G.side * eM), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      if (cut && cut.inside(a[0], a[1]) !== cut.inside(b[0], b[1])) break;
      if (street(m[0], m[1]) || street(a[0], a[1]) || street(b[0], b[1])) break;
      const y = net.gh(m[0], m[1]);
      Ls.push([a[0], a[1], net.gh(a[0], a[1])]); Rs.push([b[0], b[1], net.gh(b[0], b[1])]);
      deck.push(overhead(m[0], m[1], y));
    }
    if (Ls.length < 2) continue;
    const m = Ls[0], inCut = !!cut && cut.inside(m[0], m[1]) && net.gh(m[0], m[1]) < net.top(m[0], m[1]) - 1;
    out.push({ L: Ls, R: Rs, cut: inCut, deck, exit: !G.merge });
  }
  return out;
}

/** Kerbs (and in a cutting the raised slab) of the islands into a SolidBuf (the road network's concrete). -> triangles */
export function islandMeshes(islands, S) {
  const n0 = S.idx.length, K = V.island.kerb, H = V.island.kerbH, C = [0.78, 0.77, 0.74], CS = [0.72, 0.71, 0.68];
  const kerb = (A, B, inward) => { // a kerb along the polyline A (one side), its road face outward
    for (let k = 0; k + 1 < A.length; k++) {
      const a = A[k], b = A[k + 1], ia = inward[k], ib = inward[k + 1];
      const a2 = [a[0] + ia[0] * K, a[1] + ia[1] * K], b2 = [b[0] + ib[0] * K, b[1] + ib[1] * K];
      S.quadP([a[0], a[2] + H, a[1]], [b[0], b[2] + H, b[1]], [b2[0], b[2] + H, b2[1]], [a2[0], a[2] + H, a2[1]], [0, 1, 0], C);
      const n = [-ia[0], 0, -ia[1]];
      S.quadP([a[0], a[2] - 0.05, a[1]], [b[0], b[2] - 0.05, b[1]], [b[0], b[2] + H, b[1]], [a[0], a[2] + H, a[1]], n, C, CS);
    }
  };
  for (const I of islands) {
    const n = I.L.length, inL = [], inR = [];
    for (let k = 0; k < n; k++) {
      const dx = I.R[k][0] - I.L[k][0], dz = I.R[k][1] - I.L[k][1], l = Math.hypot(dx, dz) || 1;
      inL.push([dx / l, dz / l]); inR.push([-dx / l, -dz / l]);
    }
    kerb(I.L, null, inL); kerb(I.R, null, inR);
    // the nose: a kerb across the narrow end
    const a = I.L[0], b = I.R[0], d = [I.L[1][0] - a[0], I.L[1][1] - a[1]], l = Math.hypot(d[0], d[1]) || 1, f = [d[0] / l, d[1] / l];
    kerb([a, b], null, [f, f]);
    if (I.cut) { // a raised concrete slab between the kerbs, where no deck stands over it
      for (let k = 0; k + 1 < n; k++) {
        if (I.deck[k] || I.deck[k + 1]) continue;
        const p = (q, w) => [q[0] + w[0] * K, q[2] + H, q[1] + w[1] * K];
        S.quadP(p(I.L[k], inL[k]), p(I.L[k + 1], inL[k + 1]), p(I.R[k + 1], inR[k + 1]), p(I.R[k], inR[k]), [0, 1, 0], CS);
      }
    }
  }
  return (S.idx.length - n0) / 3;
}

/**
 * The verge class over the world's box and the islands; sets the ground material's verge uniforms and adds the islands'
 * kerbs to the road network's concrete (call before net.meshes()).
 * @param {any} world  MapWorld after net.build()
 */
export function buildVerge(world) {
  const net = world.net, b = world.bounds, C = V.cell, m = V.margin, r = world.raster;
  let [ax, az, bx, bz] = [b.minX, b.minZ, b.maxX, b.maxZ]; // the map's box and every drivable road in it, and m past them
  for (const R of net.roads) if (!R.st.minor) for (const p of R.pts) { ax = Math.min(ax, p[0]); bx = Math.max(bx, p[0]); az = Math.min(az, p[1]); bz = Math.max(bz, p[1]); }
  const x0 = ax - m, z0 = az - m, nx = Math.ceil((bx - ax + 2 * m) / C), nz = Math.ceil((bz - az + 2 * m) / C);
  const data = new Uint8Array(nx * nz);
  const built = r ? sumTable(r, RBIT.BUILDING) : () => 0, D = V.block.radius, foot = V.foot;
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const x = x0 + (i + 0.5) * C, z = z0 + (k + 0.5) * C;
    const dens = built(x - D, z - D, x + D, z + D) / ((2 * D) * (2 * D));
    if (dens >= V.block.density || built(x - foot, z - foot, x + foot, z + foot) > 0) data[k * nx + i] = 255;
  }
  const stamp = (x, z, rad, v) => {
    for (let k = Math.max(0, Math.floor((z - rad - z0) / C)); k <= Math.min(nz - 1, Math.floor((z + rad - z0) / C)); k++)
      for (let i = Math.max(0, Math.floor((x - rad - x0) / C)); i <= Math.min(nx - 1, Math.floor((x + rad - x0) / C)); i++)
        if (Math.hypot(x0 + (i + 0.5) * C - x, z0 + (k + 0.5) * C - z) <= rad) data[k * nx + i] = v;
  };
  // under and beside a deck standing over the ground: concrete (slope paving)
  for (const sg of net.deckHash.segs || []) {
    if (!sg || !sg.road) continue;
    const L = Math.hypot(sg.bx - sg.ax, sg.bz - sg.az), n = Math.max(1, Math.ceil(L / C));
    for (let j = 0; j <= n; j++) {
      const t = j / n, x = sg.ax + (sg.bx - sg.ax) * t, z = sg.az + (sg.bz - sg.az) * t;
      if (sg.ha + (sg.hb - sg.ha) * t - net.gh(x, z) > V.deckOver) stamp(x, z, sg.hw + V.deckBeside, 255);
    }
  }
  for (const P of world.pierPolys || []) { // a pier is paved
    const xs = P.ring.map((p) => p[0]), zs = P.ring.map((p) => p[1]);
    for (let z = Math.min(...zs); z <= Math.max(...zs); z += C) for (let x = Math.min(...xs); x <= Math.max(...xs); x += C) if (pointInRing(x, z, P.ring)) stamp(x, z, 0, 255);
  }
  // the islands at street level are grass (not under a deck)
  const islands = goreIslands(net);
  for (const I of islands) if (!I.cut) I.L.forEach((p, k) => { if (I.deck[k]) return; const q = I.R[k]; for (let t = 0; t <= 1; t += 0.25) stamp(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, Math.max(1, Math.hypot(q[0] - p[0], q[1] - p[1]) / 8), 0); });
  const tris = islandMeshes(islands, net.solid);
  const rect = { x0, z0, x1: x0 + nx * C, z1: z0 + nz * C };
  const kindAt = (x, z) => (x >= rect.x0 && x < rect.x1 && z >= rect.z0 && z < rect.z1 && world.isLand(x, z) ? 'verge' : null);
  const concreteAt = (x, z) => { const i = Math.floor((x - x0) / C), k = Math.floor((z - z0) / C); return i >= 0 && k >= 0 && i < nx && k < nz && data[k * nx + i] > 127; };
  const out = { data, nx, nz, cell: C, rect, islands, tris, kindAt, concreteAt, texture: null };
  // the ground material reads it (a texel per cell, linear filtering: a soft edge a cell wide)
  const u = world.mat && world.mat.ground && world.mat.ground.userData.u;
  if (u && u.uVerge) {
    const tx = new THREE.DataTexture(data, nx, nz, THREE.RedFormat, THREE.UnsignedByteType);
    tx.magFilter = tx.minFilter = THREE.LinearFilter; tx.generateMipmaps = false; tx.unpackAlignment = 1; tx.needsUpdate = true;
    out.texture = tx;
    u.uVerge.value = tx;
    u.uVergeRect.value.set(x0, z0, 1 / (nx * C), 1 / (nz * C));
    u.uVergeOn.value = u.uClass && u.uClass.value ? 2 : 1; // 2: blend by the land class's urban weight (natural land keeps its look)
    const G = world.mat.grass && world.mat.grass.map, K = world.mat.concrete && world.mat.concrete.map;
    if (G) u.uVGrass.value = G;
    if (K) u.uVConc.value = K;
    const T = world.tex && world.tex.pbr && world.tex.pbr.ground;
    u.uVSize.value.set((T && T.grass && T.grass.size) || 2, (T && T.sidewalk && T.sidewalk.size) || 1.8);
  }
  return out;
}
