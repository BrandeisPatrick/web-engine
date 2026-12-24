// Verge: the ground beside the roads and the islands of the freeway's exits and entrances (docs/WORLD_STANDARD.md
// section 6, figures in standard.js VERGE). Built by MapWorld (option `verge`) after the road network, read from it:
//   - the verge class: over the city's box, a texel every VERGE.cell m saying grass or concrete by context (concrete
//     under and beside a deck, in a built-up block, on a pier, round a building's foot, but not for houses with a
//     `garden`; grass elsewhere: embankments, open land, the islands). The ground material (Shore.js createGroundMaterial) draws it in place of its base
//     ground, so no road looks onto the bare base; nothing is added to the scene for it. Past the city's box it leaves
//     the context ring's painted streets and yards alone (they are the ground there).
//   - the bare ground (section 8, standard.js LAND): by the map's land use (`uses`), concrete aprons, gravel, and on
//     vacant land (greenfield, or unmapped and no building near) rough grass past a mown strip along the roads; the
//     trees for its open ground (yards, campuses, grounds, woods in clumps on vacant land) as `plant` for Props. Only on
//     charted land (world.isCharted): a map's outline, not its box (an arm at an angle). Building density and road
//     clearance are read from the raster. BareGround.js works it out, in a worker where there is one: vergeAhead(world, pool)
//     starts it once the roads are in the raster, and buildVerge(world, await that) goes on with it.
//   - islands: past each gore's painted wedge (RoadMerges.js, RoadNetwork.gores), the land between the ramp and the
//     main carriageway: a kerb along both edges and round the nose, grass inside (at street level) or a raised
//     concrete slab (in a cutting); none of it under a deck (the bridge's piers stand there) or on a deck.
//
//   const v = buildVerge(world);     // world.verge: { kindAt(x, z), islands, data, grav, rough, plant, rect, cell, texture? }
// kindAt(x, z): 'verge' where the class covers the ground (any land in the box), else null (tools/verge-check.mjs).
import * as THREE from 'three';
import { releaseArray } from '../core/arrays.js';
import { RBIT } from './RoadNetwork.js';
import { PagedRaster } from '../physics/spatial.js';
import { VERGE as V, LAND } from './standard.js';
import { pointInRing } from './geom.js';
import { bareGround } from './BareGround.js';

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
      const eR = Lc - G.hwR - I.kerbOff, eM = (last.e ?? G.hw) + I.kerbOff;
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

/** The layers of the map that cover the ground whatever its land use. */
const COVER = ['parks', 'parking', 'plazas', 'water'];

/** Ring p, 5 m or so further out from its middle: the paving round a filling station's canopy. */
function apron(p) {
  const x = p.reduce((a, q) => a + q[0], 0) / p.length, z = p.reduce((a, q) => a + q[1], 0) / p.length;
  return p.map(([a, b]) => { const k = 1 + 5 / Math.max(1, Math.hypot(a - x, b - z)); return [x + (a - x) * k, z + (b - z) * k]; });
}

/**
 * What bareGround reads of a world, over grid { x0, z0, nx, nz, C } (C: m a cell). `within` (a map of several outlines):
 * a function, so that map's ground is not a worker's, nor one over a raster that is not paged.
 */
function landUse(world, grid) {
  const d = world.data || {}, kinds = Object.keys(LAND), rings = (o) => [o.p, ...(o.hl || [])], r = world.raster;
  const outline = d.uses && d.charted ? world.charted : null, one = !!outline && outline.outerCount === 1;
  return {
    grid, bounds: { ...world.bounds }, mapped: !!d.uses,
    aprons: (d.buildings || []).filter((b) => b && b.pump).map((b) => apron(b.p)), // under a filling station's canopy and round it: concrete
    uses: (d.uses || []).filter((u) => u.p && kinds.includes(u.k)).map((u) => ({ kind: kinds.indexOf(u.k), rings: rings(u) })),
    covers: COVER.flatMap((L) => (d[L] || []).filter((o) => o && o.p && o.p.length > 2).map(rings)),
    rails: (d.rail || []).map((t) => t.p).filter(Boolean),
    outline: one ? outline.rings : null, within: outline && !one ? (x, z) => outline.has(x, z) : null,
    raster: r || null, bits: { building: RBIT.BUILDING, garden: RBIT.SETBACK, road: RBIT.ROAD | RBIT.SERVICE },
  };
}

/** The class's grid: { x0, z0, nx, nz, C } (C: m a cell). */
function gridOf(world) {
  const net = world.net, b = world.bounds, C = Math.max(V.cell, world.opts?.ground?.vergeCell || 0), m = V.margin;
  let [ax, az, bx, bz] = [b.minX, b.minZ, b.maxX, b.maxZ]; // the map's box and every drivable road in it, and m past them
  for (const R of net.roads) if (!R.st.minor) for (const p of R.pts) { ax = Math.min(ax, p[0]); bx = Math.max(bx, p[0]); az = Math.min(az, p[1]); bz = Math.max(bz, p[1]); }
  return { x0: ax - m, z0: az - m, nx: Math.ceil((bx - ax + 2 * m) / C), nz: Math.ceil((bz - az + 2 * m) / C), C };
}

/**
 * The bare ground of buildVerge, started once the buildings and every road are in the raster: in a worker of `pool`
 * (core/WorkerPool.js over load.worker.js; Atlanta: a second of the load), else here at once.
 * @returns {Promise<any>} for buildVerge's `ahead`; null: the worker failed (buildVerge does it)
 */
export async function vergeAhead(world, pool) {
  const grid = gridOf(world), use = landUse(world, grid);
  if (!pool || use.within || !(use.raster instanceof PagedRaster)) return { grid, land: bareGround(use) };
  try { return { grid, land: await pool.run({ job: 'ground', ...use }) }; } catch { return null; }
}

/**
 * The verge class over the world's box and the islands; sets the ground material's verge uniforms and adds the islands'
 * kerbs to the road network's concrete (call before net.meshes()).
 * @param {any} world  MapWorld after net.build()
 * @param {any} [ahead]  what vergeAhead(world) came to
 */
export function buildVerge(world, ahead = null) {
  const net = world.net, grid = gridOf(world), { x0, z0, nx, nz, C } = grid;
  const known = ahead && Object.keys(grid).every((k) => grid[k] === ahead.grid[k]);
  const { data, grav, rough, own, plant } = known ? ahead.land : bareGround(landUse(world, grid));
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
  const islands = goreIslands(net).filter((I) => !(I.cut && net.interstate)); // (in an interstate's cutting its beds and shoulders lie there: FreewayBeds.js)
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
    // The 3 x 3 filter as two 1-2-1 passes, all four channels in one go down the map: R and B in the halves of one whole
    // number, G and A in another (a sum is at most 16 x 255). Only three unrounded scanlines are kept, and each cell is
    // normalised once, the cropped borders' by themselves.
    const px = new Uint8Array(nx * nz * 4), word = new Uint32Array(px.buffer), last = nx - 1;
    const RB = [0, 1, 2].map(() => new Int32Array(nx)), GA = [0, 1, 2].map(() => new Int32Array(nx));
    // most of a map's box has nothing: the scanlines' stretches of 16 columns that hold something, and the masks four cells at a time
    const held = [0, 1, 2].map(() => new Uint8Array((nx >> 4) + 1)), four = (A) => new Uint32Array(A.byteOffset & 3 ? A.slice().buffer : A.buffer, A.byteOffset & 3 ? 0 : A.byteOffset, A.length >> 2);
    const D4 = four(data), G4 = four(grav), R4 = four(rough), O4 = four(own);
    for (let k = 0; k <= nz; k++) {
      const j = k % 3, m = (k + 2) % 3, u = (k + 1) % 3, rb = RB[j], ga = GA[j], h = held[j], offset = k * nx;
      rb.fill(0); ga.fill(0); h.fill(0);
      if (k < nz) {
        let a = 0, b = 0, c = data[offset] | (rough[offset] << 16), d = 0, e = 0, f = grav[offset] | (own[offset] << 16); // (the cells at i - 1, i, i + 1)
        for (let i = 0, o = offset + 1; i < nx; i++, o++) {
          a = b; b = c; d = e; e = f;
          if (!(a | b | d | e)) while (!(o & 3) && i + 4 < nx && !(D4[o >> 2] | G4[o >> 2] | R4[o >> 2] | O4[o >> 2])) { i += 4; o += 4; }
          if (i + 1 < nx) { c = data[o] | (rough[o] << 16); f = grav[o] | (own[o] << 16); } else c = f = 0;
          if (a | b | c | d | e | f) { rb[i] = a + 2 * b + c; ga[i] = d + 2 * e + f; h[i >> 4] = 1; }
        }
      }
      if (!k) continue;
      const rb0 = RB[u], rb1 = RB[m], ga0 = GA[u], ga1 = GA[m], height = 2 + (k > 1 ? 1 : 0) + (k < nz ? 1 : 0);
      for (let i = 0, o = offset - nx; i < nx; i++, o++) {
        if (!(i & 15) && !(held[0][i >> 4] | held[1][i >> 4] | held[2][i >> 4])) { i += 15; o += 15; continue; }
        const p = rb0[i] + 2 * rb1[i] + rb[i], q = ga0[i] + 2 * ga1[i] + ga[i];
        if (!(p | q)) continue;
        if (height === 4 && i > 0 && i < last) word[o] = (((p + 0x80008) >> 4) & 0xff00ff) | ((((q + 0x80008) >> 4) & 0xff00ff) << 8);
        else {
          const n = (2 + (i > 0 ? 1 : 0) + (i < last ? 1 : 0)) * height;
          px[4 * o] = Math.round((p & 0xffff) / n); px[4 * o + 1] = Math.round((q & 0xffff) / n); px[4 * o + 2] = Math.round((p >> 16) / n); px[4 * o + 3] = Math.round((q >> 16) / n);
        }
      }
    }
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
