// Verge: the ground beside the roads and the islands of the freeway's exits and entrances (docs/WORLD_STANDARD.md
// section 6, figures in standard.js VERGE). Built by MapWorld (option `verge`) after the road network, read from it:
//   - the verge class: over the city's box, a texel every VERGE.cell m saying grass or concrete by context (concrete
//     under and beside a deck, in a built-up block, on a pier, round a building's foot; grass elsewhere: embankments,
//     open land, the islands). The ground material (Shore.js createGroundMaterial) draws it in place of its base
//     ground, so no road looks onto the bare base; nothing is added to the scene for it. Past the city's box it leaves
//     the context ring's painted streets and yards alone (they are the ground there).
//   - the bare ground (section 8, standard.js LAND): by the map's land use (`uses`), concrete aprons, gravel, and on
//     vacant land (greenfield, or unmapped and no building near) rough grass past a mown strip along the roads; the
//     trees for its open ground (yards, campuses, grounds, woods in clumps on vacant land) as `plant` for Props. Only on
//     charted land (world.isCharted): a map's outline, not its box (an arm at an angle). Building density and road
//     clearance are read from the raster through sum tables kept as a band of rows (memory with the box's width).
//   - islands: past each gore's painted wedge (RoadMerges.js, RoadNetwork.gores), the land between the ramp and the
//     main carriageway: a kerb along both edges and round the nose, grass inside (at street level) or a raised
//     concrete slab (in a cutting); none of it under a deck (the bridge's piers stand there) or on a deck.
//
//   const v = buildVerge(world);     // world.verge: { kindAt(x, z), islands, data, grav, rough, plant, rect, cell, texture? }
// kindAt(x, z): 'verge' where the class covers the ground (any land in the box), else null (tools/verge-check.mjs).
import * as THREE from 'three';
import { releaseArray } from '../core/arrays.js';
import { RBIT } from './RoadNetwork.js';
import { VERGE as V, LAND } from './standard.js';
import { pointInRing, mulberry32 } from './geom.js';

/**
 * Scan the 1 m raster once for both land tests. A box is smaller than BAND
 * squared, so each count fits in 16 bits. The integral image can overflow,
 * but subtracting its four corners modulo 2^32 recovers the exact packed
 * counts for a box. Only the last BAND rows need to be kept.
 */
const BAND = 64;
function sumTable(r) {
  const W = r.w + 1, T = new Uint32Array(W * BAND), line = new Uint8Array(r.w);
  const bits = Uint32Array.from({ length: 256 }, (_, v) =>
    (v & RBIT.BUILDING ? 1 : 0) + (v & (RBIT.ROAD | RBIT.SERVICE) ? 65536 : 0));
  let n = 0; // rows 0 .. n - 1 of the table made (row k: the cells above row k of the raster), the last BAND of them kept
  const row = (k) => {
    if (k < n - BAND) n = 0;
    for (; n <= k; n++) {
      const o = (n % BAND) * W, p = ((n + BAND - 1) % BAND) * W;
      if (!n) { T.fill(0, o, o + W); continue; }
      let s = 0;
      r.row(n - 1, line);
      for (let i = 0; i < r.w; i++) { s += bits[line[i]]; T[o + i + 1] = T[p + i + 1] + s; }
    }
    return (k % BAND) * W;
  };
  const cl = (v, n) => Math.max(0, Math.min(n, v));
  return (x, z, radius) => {
    const i0 = cl(Math.floor((x - radius - r.minX) / r.res), r.w), i1 = cl(Math.floor((x + radius - r.minX) / r.res), r.w);
    const k0 = cl(Math.floor((z - radius - r.minZ) / r.res), r.h), k1 = cl(Math.floor((z + radius - r.minZ) / r.res), r.h);
    if (k1 - k0 >= BAND) throw new Error(`sumTable: a box ${k1 - k0} rows tall (at most ${BAND - 1})`);
    const a = row(k0), c = row(k1);
    return T[c + i1] - T[a + i1] - T[c + i0] + T[a + i0];
  };
}

/** Fill rings (even-odd: holes included) into the grid g of nx x nz cells of C m from (x0, z0) with v. */
function fillCells(g, nx, nz, x0, z0, C, rings, v) {
  let a = Infinity, b = -Infinity;
  for (const r of rings) for (const p of r) { a = Math.min(a, p[1]); b = Math.max(b, p[1]); }
  for (let k = Math.max(0, Math.floor((a - z0) / C)); k < Math.min(nz, Math.ceil((b - z0) / C)); k++) {
    const z = z0 + (k + 0.5) * C, xs = [];
    for (const r of rings) for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; if ((p[1] > z) !== (q[1] > z)) xs.push(p[0] + ((z - p[1]) * (q[0] - p[0])) / (q[1] - p[1])); }
    xs.sort((m, n) => m - n);
    for (let j = 0; j + 1 < xs.length; j += 2)
      for (let i = Math.max(0, Math.ceil((xs[j] - x0) / C - 0.5)); i < Math.min(nx, Math.ceil((xs[j + 1] - x0) / C - 0.5)); i++) g[k * nx + i] = v;
  }
}

/** Smooth value noise in 0..1 over cells of s m (the woods' clumps). */
function clumps(x, z, s) {
  const h = (i, k) => { let q = Math.imul(i, 374761393) ^ Math.imul(k, 668265263); q = Math.imul(q ^ (q >>> 13), 1274126177); return ((q ^ (q >>> 16)) >>> 0) / 4294967296; };
  const u = x / s, v = z / s, i = Math.floor(u), k = Math.floor(v), f = u - i, g = v - k, a = f * f * (3 - 2 * f), e = g * g * (3 - 2 * g);
  return (h(i, k) * (1 - a) + h(i + 1, k) * a) * (1 - e) + (h(i, k + 1) * (1 - a) + h(i + 1, k + 1) * a) * e;
}

/**
 * The bare ground by its land use (section 8): writes concrete aprons into `data`, gravel and rough grass into their
 * grids, the ground it says something about into `own` (drawn as the verge whatever the land class's urban weight),
 * and returns the trees of its open ground: [[x, z, park kind]].
 */
function bareGround(world, data, grav, rough, own, nx, nz, x0, z0, C) {
  const d = world.data || {}, b = world.bounds, r = world.raster, kinds = Object.keys(LAND), VA = LAND.vacant;
  const use = new Uint8Array(nx * nz), plant = [], rnd = mulberry32(911);
  for (const u of d.uses || []) { const k = kinds.indexOf(u.k); if (k >= 0 && u.p) fillCells(use, nx, nz, x0, z0, C, [u.p, ...(u.hl || [])], k + 1); }
  // covered: parks, car parks, plazas, water, and 4 m either side of a track
  for (const L of ['parks', 'parking', 'plazas', 'water']) for (const o of d[L] || []) if (o && o.p && o.p.length > 2) fillCells(use, nx, nz, x0, z0, C, [o.p, ...(o.hl || [])], 255);
  for (const t of d.rail || []) for (let s = 0; t.p && s + 1 < t.p.length; s++) {
    const [ax, az] = t.p[s], [bx, bz] = t.p[s + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 2);
    for (let j = 0; j <= n; j++) for (const [di, dk] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const i = Math.floor((ax + (bx - ax) * j / n - x0) / C) + di, k = Math.floor((az + (bz - az) * j / n - z0) / C) + dk;
      if (i >= 0 && k >= 0 && i < nx && k < nz) use[k * nx + i] = 255;
    }
  }
  const count = r ? sumTable(r) : () => 0;
  const D = V.block.radius, full = V.block.density * (2 * D) ** 2;
  // Scan the outline at the same cell centres the loop will query. The spare
  // channel is overwritten below, avoiding a map-sized temporary allocation.
  const indexed = d.uses && d.charted && world.charted.outerCount === 1;
  if (indexed) fillCells(own, nx, nz, x0, z0, C, world.charted.rings, 1);
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const c = k * nx + i, x = x0 + (i + 0.5) * C, z = z0 + (k + 0.5) * C;
    const inside = indexed ? own[c] !== 0 : !d.charted || !d.uses || world.charted.has(x, z);
    own[c] = 0;
    if ((count(x,z,D) & 65535) >= full || (count(x,z,V.foot) & 65535)) data[c] = 255;
    if (!d.uses || !inside || use[c] === 255 || x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) continue;
    const kind = use[c] ? kinds[use[c] - 1] : (count(x,z,VA.clear) & 65535) ? null : 'vacant';
    if (!kind) continue;
    const L = LAND[kind];
    own[c] = 255;
    if (L.apron && (count(x,z,L.apron) & 65535)) data[c] = 255;
    if (L.gravel) grav[c] = 255;
    if (kind === 'vacant' && !(count(x,z,VA.mown) >>> 16)) rough[c] = 255;
    if (!L.tree || data[c] || (count(x,z,L.road) >>> 16) || (count(x,z,2) & 65535)) continue;
    let edge = false; // no tree in a cell beside a park, car park, plaza, water or track (its crown would stand over it)
    for (let dk = -1; dk <= 1; dk++) for (let di = -1; di <= 1; di++) if (use[Math.min(nz - 1, Math.max(0, k + dk)) * nx + Math.min(nx - 1, Math.max(0, i + di))] === 255) edge = true;
    if (edge) continue;
    if (rnd() < L.tree * C * C * (kind !== 'vacant' ? 1 : clumps(x, z, VA.clump) > VA.share ? 1 : 0.06))
      plant.push([x + (rnd() - 0.5) * C, z + (rnd() - 0.5) * C, L.mix]);
  }
  releaseArray(use);
  return plant;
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
  const net = world.net, b = world.bounds, C = Math.max(V.cell, world.opts?.ground?.vergeCell || 0), m = V.margin, r = world.raster;
  let [ax, az, bx, bz] = [b.minX, b.minZ, b.maxX, b.maxZ]; // the map's box and every drivable road in it, and m past them
  for (const R of net.roads) if (!R.st.minor) for (const p of R.pts) { ax = Math.min(ax, p[0]); bx = Math.max(bx, p[0]); az = Math.min(az, p[1]); bz = Math.max(bz, p[1]); }
  const x0 = ax - m, z0 = az - m, nx = Math.ceil((bx - ax + 2 * m) / C), nz = Math.ceil((bz - az + 2 * m) / C);
  const data = new Uint8Array(nx * nz);
  const grav = new Uint8Array(nx * nz), rough = new Uint8Array(nx * nz), own = new Uint8Array(nx * nz);
  const plant = bareGround(world, data, grav, rough, own, nx, nz, x0, z0, C);
  const stamp = (x, z, rad, v) => {
    for (let k = Math.max(0, Math.floor((z - rad - z0) / C)); k <= Math.min(nz - 1, Math.floor((z + rad - z0) / C)); k++)
      for (let i = Math.max(0, Math.floor((x - rad - x0) / C)); i <= Math.min(nx - 1, Math.floor((x + rad - x0) / C)); i++)
        if (Math.hypot(x0 + (i + 0.5) * C - x, z0 + (k + 0.5) * C - z) <= rad) { data[k * nx + i] = v; grav[k * nx + i] = rough[k * nx + i] = 0; }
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
  // Keep the persistent queries in a separate scope from stamp(), whose
  // construction buffers would otherwise survive in the shared closure.
  const out = surfaceMasks(data, grav, rough, rect, nx, nz, C, world);
  Object.assign(out, { islands, tris, plant, texture: null });
  // the ground material reads it: a texel per cell, R concrete, G gravel, B rough grass, A the land use's own ground,
  // each smoothed 1-2-1 (rounded corners, no stair steps), linear filtering
  const u = world.mat && world.mat.ground && world.mat.ground.userData.u;
  if (u && u.uVerge) {
    // Factor the 3 x 3 filter into two 1-2-1 passes. Retain only three
    // unrounded scanlines and normalise once, including the cropped borders.
    const px = new Uint8Array(nx * nz * 4);
    const rows = Array.from({ length: 3 }, () => new Uint16Array(nx));
    [data, grav, rough, own].forEach((A, ch) => {
      rows[2].fill(0);
      for (let k = 0; k <= nz; k++) {
        const below = rows[k % 3], mid = rows[(k+2) % 3], above = rows[(k+1) % 3], offset = k * nx;
        if (k === nz) below.fill(0);
        else for (let i = 0; i < nx; i++) below[i] = 2 * A[offset+i] +
          (i > 0 ? A[offset+i-1] : 0) + (i+1 < nx ? A[offset+i+1] : 0);
        if (!k) continue;
        const height = 2 + (k > 1 ? 1 : 0) + (k < nz ? 1 : 0);
        for (let i = 0, o = (offset - nx) * 4 + ch; i < nx; i++, o += 4) {
          const width = 2 + (i > 0 ? 1 : 0) + (i+1 < nx ? 1 : 0);
          px[o] = Math.round((above[i] + 2 * mid[i] + below[i]) / (width * height));
        }
      }
    });
    const tx = new THREE.DataTexture(px, nx, nz, THREE.RGBAFormat, THREE.UnsignedByteType);
    tx.userData.ownPixels = true;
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
  releaseArray(own); // the land-use plane was only needed to build the ground texture
  return out;
}

// The raw classification planes are binary. The smoothed RGBA texture is
// separate. Trimmed games read three bits per cell for tyre and vegetation
// queries, and map tools can still ask for any original byte plane.
function surfaceMasks(data, grav, rough, rect, nx, nz, cell, world) {
  const size = nx * nz, planes = [data, grav, rough], bits = [];
  const exposed = [false, false, false];
  function pack() {
    for (let k = 0; k < planes.length; k++) {
      const src = planes[k];
      if (!src) continue;
      const dst = bits[k] = new Uint8Array(Math.ceil(size / 8));
      for (let i = 0; i < size; i++) if (src[i]) dst[i >> 3] |= 1 << (i & 7);
      // A map tool may still hold a byte plane obtained from a getter.
      if (!exposed[k]) releaseArray(src);
      planes[k] = null;
    }
  }
  function read(k, i) {
    return planes[k] ? planes[k][i] : ((bits[k][i >> 3] >> (i & 7)) & 1) * 255;
  }
  function plane(k) {
    if (!planes[k]) {
      const a = new Uint8Array(size);
      for (let i = 0; i < size; i++) a[i] = read(k, i);
      releaseArray(bits[k]);
      planes[k] = a; bits[k] = null;
    }
    exposed[k] = true;
    return planes[k];
  }
  function at(x, z) {
    const i = Math.floor((x - rect.x0) / cell), k = Math.floor((z - rect.z0) / cell);
    return i >= 0 && k >= 0 && i < nx && k < nz ? k * nx + i : -1;
  }
  return {
    nx, nz, cell, rect, pack,
    kindAt(x, z) { return at(x, z) >= 0 && world.isLand(x, z) ? 'verge' : null; },
    get data() { return plane(0); }, get grav() { return plane(1); }, get rough() { return plane(2); },
    concreteAt(x, z) { const i = at(x, z); return i >= 0 && read(0, i) > 127; },
    grassAt(x, z) {
      const i = at(x, z);
      if (i < 0 || read(0, i) || read(1, i)) return null;
      return read(2, i) ? 'rough' : 'mown';
    },
  };
}
