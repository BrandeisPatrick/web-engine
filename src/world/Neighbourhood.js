// What makes a street outside downtown an ordinary one (WORLD_STANDARD 7.10; Props.js, a city whose look asks for it:
// StreetKit.js LOOKS `wires`, `kerbs`): the timber poles and their wires along the larger streets, strung on from way to
// way and over the junctions, and the mailboxes and, on a street's collection day, the bins at a house's kerb.
// Every piece is decided by a hash of its place or its street's name, never by a random stream: what Props places
// before it stands where it stood.
//
//   wireSpans()                  the span between two poles, as furniture geometry at three levels: [near, mid, far]
//   arterialPoles(props, ends)   poles along the primary to tertiary streets; ends: the residential lines' loose ends
//   joinSpans(props, ends)       a span between two loose ends of one street that face each other
//   homeKerbs(props)             mailboxes and bins
//   arterialKerbs(props)         no stretch of a larger street's kerb stands empty: signs, hydrants, stops, news boxes
//   utilityMarks(props)          the locating crews' faded paint on the road (the sign atlas's decals)
import * as THREE from 'three';
import { NEIGHBOURHOOD as N } from './standard.js';
import { RBIT, samplePolyline } from './RoadNetwork.js';
import { hashStr } from './geom.js';
import { placeHash } from './RoadPieces.js';
import { pieceColliders, pieceBoxes } from './StreetKit.js';
import { PartBuilder } from './Vehicles.js';

const WIRE = { c: [0.015, 0.015, 0.016], rough: 0.6, metal: 0.3 };
const yawX = (ux, uz) => Math.atan2(-uz, ux), yawNegZ = (ux, uz) => Math.atan2(-ux, -uz);

let spans = null;
/**
 * Every tree's trunk by cell, in flat arrays (Atlanta has 246,000: a Map of lists takes about three times as long to fill).
 * @param {{ x: number, z: number }[]} trees @returns {{ near: (x: number, z: number, r: number) => boolean }}
 */
export function trunkGrid(trees) {
  const C = 24, n = trees.length; let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const t of trees) { if (t.x < x0) x0 = t.x; if (t.x > x1) x1 = t.x; if (t.z < z0) z0 = t.z; if (t.z > z1) z1 = t.z; }
  if (!n) return { near: () => false };
  const nx = Math.floor((x1 - x0) / C) + 1, nz = Math.floor((z1 - z0) / C) + 1, first = new Uint32Array(nx * nz + 1), at = new Uint32Array(n), xz = new Float32Array(2 * n);
  for (let i = 0; i < n; i++) { const t = trees[i], c = at[i] = Math.floor((t.z - z0) / C) * nx + Math.floor((t.x - x0) / C); first[c]++; }
  for (let c = 0, s = 0; c <= nx * nz; c++) { s += first[c]; first[c] = s; } // each cell's end; filled backwards, its start
  for (let i = n - 1; i >= 0; i--) { const q = --first[at[i]]; xz[2 * q] = trees[i].x; xz[2 * q + 1] = trees[i].z; }
  return {
    near(x, z, r) {
      const i0 = Math.max(0, Math.floor((x - r - x0) / C)), i1 = Math.min(nx - 1, Math.floor((x + r - x0) / C)), j1 = Math.min(nz - 1, Math.floor((z + r - z0) / C));
      if (i1 < i0) return false;
      for (let j = Math.max(0, Math.floor((z - r - z0) / C)); j <= j1; j++) for (let q = 2 * first[j * nx + i0], e = 2 * first[j * nx + i1 + 1]; q < e; q += 2) if ((xz[q] - x) ** 2 + (xz[q + 1] - z) ** 2 < r * r) return true;
      return false;
    },
  };
}

/**
 * The wires of one span: from the pole at the origin (its foot) to the one at z = -1 (an instance scales z to the span's
 * length and tilts it to the next pole's height): three conductors on the crossarm, the telecom bundle under them
 * (Furniture.js FURNITURE_META.utilityPole.wires). Farther off fewer sides, then flat strips a little wider than the
 * wire, so a line thins out without breaking up.
 */
export function wireSpans() {
  if (spans) return spans;
  const line = (B, x, y, sag, r, seg, sides) => {
    const P = []; for (let i = 0; i <= seg; i++) { const t = i / seg; P.push([x, y - 4 * sag * t * (1 - t), -t]); }
    if (sides) return B.tube(P, r, sides, WIRE);
    for (let i = 0; i < seg; i++) for (const s of [1, -1]) { const a = P[i], b = P[i + 1]; B.quad([a[0], a[1] - r, a[2]], [b[0], b[1] - r, b[2]], [b[0], b[1] + r, b[2]], [a[0], a[1] + r, a[2]], WIRE, [s, 0, 0]); }
  };
  spans = [[8, 3, 0.012, 0.02], [6, 3, 0.015, 0.024], [4, 0, 0.02, 0.034]].map(([seg, sides, r, c], lod) => {
    const B = new PartBuilder();
    for (const x of lod === 2 ? [-0.95, 0.95] : [-0.95, 0, 0.95]) line(B, x, 10.4, N.sag, r, seg, sides);
    line(B, 0.32, 7.6, N.sag * 1.3, c, seg, sides);
    const g = B.build('furniture'); B.release();
    return g;
  });
  return spans;
}

/** Hang a span between two poles ({ x, y, z }: their feet). */
export function hang(P, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, dy = b.y - a.y, l = Math.hypot(dx, dz) || 1, L = Math.hypot(l, dy);
  P.F.add('wireSpan', a.x, a.y, a.z, yawNegZ(dx / l, dz / l), { sz: L, pitch: Math.asin(dy / L) });
  P.counts.wireSpans = (P.counts.wireSpans || 0) + 1;
}

/** Loose ends of a street's lines: name -> [{ x, y, z, ox, oz (unit, onward), used }]. */
export function looseEnds() {
  const by = new Map();
  return { by, add(name, p, ox, oz) { if (!name) return; const L = by.get(name); const e = { ...p, ox, oz, used: false }; if (L) L.push(e); else by.set(name, [e]); } };
}

/** String the wires on where one way of a street ends and the next begins: two ends facing each other, a span apart. */
export function joinSpans(P, ends) {
  for (const L of ends.by.values()) for (let i = 0; i < L.length; i++) {
    const a = L[i]; if (a.used) continue;
    let best = null, bd = N.pole.span;
    for (let j = i + 1; j < L.length; j++) {
      const b = L[j]; if (b.used) continue;
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
      if (d < 12 || d >= bd || (dx * a.ox + dz * a.oz) / d < 0.9 || (dx * b.ox + dz * b.oz) / d > -0.9) continue;
      best = b; bd = d;
    }
    if (best) { a.used = best.used = true; hang(P, a, best); }
  }
}

/** Whether (x, z) lies among tall buildings, where the wires run underground: buildings of `tall` m or more by 120 m cells. */
function coreGrid(buildings) {
  const C = 120, m = new Map();
  for (const b of buildings || []) if ((b.h || 0) >= N.pole.tall && b.p && b.p[0]) { const k = Math.floor(b.p[0][0] / C) * 100003 + Math.floor(b.p[0][1] / C); m.set(k, (m.get(k) || 0) + 1); }
  return (x, z) => { let n = 0; const i = Math.floor(x / C), j = Math.floor(z / C); for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) n += m.get(a * 100003 + b) || 0; return n >= N.pole.core; };
}

/** A larger street, a trunk road that is no expressway among them (Ponce de Leon and Moreland Avenue). */
const through = (P, st) => /^(primary|secondary|tertiary)$/.test(st.base) || (st.base === 'trunk' && !P.skipLamps(st));

/** @param {import('./Props.js').Props} P  @param {ReturnType<typeof looseEnds>} ends */
export function arterialPoles(P, ends) {
  const core = coreGrid(P.data.buildings), W = N.pole;
  let poles = 0;
  for (const R of P.net.list) {
    const st = R.st, name = R.name || '', L = R.pp.L;
    if (R.filler || R.bridge || st.minor || st.link || L < 20 || !through(P, st) || !P.streets.utilityPoles(name, R)) continue;
    if (hashStr(`${name}~`) > W.share) continue;
    // one side of a street, the outer one of a divided street's carriageway
    const side = st.oneway ? 1 : hashStr(`${name}#`) < 0.5 ? -1 : 1, sw = st.sidewalk || 0;
    let prev = null, first = null;
    for (let s = W.every * 0.3; s < L - 4; s += W.every) {
      let q = null;
      for (const d of W.shift) {
        const t = s + d; if (t < 3 || t > L - 3 || (R.ints || []).some((it) => Math.abs(it.s - t) < Math.abs(it.r) + 3)) continue;
        const [x, z, dx, dz] = samplePolyline(R.pts, R.pp, t);
        for (const o of sw ? [0.42, sw + 0.4] : [1.3]) {
          const px = x - dz * side * (st.hw + o), pz = z + dx * side * (st.hw + o);
          if (core(px, pz) || !P.spot(px, pz, 0.3, 0.75, false) || P.trunks.near(px, pz, 1.6) || P.poleGrid.near(px, pz, 2.5) || P.underDeck(px, pz, 1.5, 11.5)) continue;
          q = { x: px, z: pz, y: P.baseY(px, pz), dx, dz }; break;
        }
        if (q) break;
      }
      if (!q) continue;
      P.F.add(placeHash(q.x, q.z, 51) < W.transformer ? 'utilityPoleTx' : 'utilityPole', q.x, q.y, q.z, yawX(-q.dz, q.dx));
      P.grid.add(q.x, q.z); P.collide(q.x, q.y, q.z, 0.17, 0.17, 11); poles++;
      if (prev && Math.hypot(q.x - prev.x, q.z - prev.z) < W.span) hang(P, prev, q);
      else { if (prev) ends.add(name, prev, prev.dx, prev.dz); ends.add(name, q, -q.dx, -q.dz); }
      if (!first) first = q;
      prev = q;
    }
    if (prev) ends.add(name, prev, prev.dx, prev.dz);
  }
  P.counts.arterialPoles = poles;
}

const tone = (list, h) => ({ color: new THREE.Color(list[Math.floor(h * list.length)]) });
/** Stand a kit piece at the kerb, clear of roads, drives, trunks and what stands there. */
function stand(P, t, x, z, yaw, o = null) {
  const p = P.kit.pieces[t], meta = p && p.meta; if (!meta) return false;
  if (!P.spot(x, z, 0.3, 0.7, false) || P.trunks.near(x, z, 1) || !P.offRoad(pieceBoxes(meta, x, z, yaw, 1)) || P.underDeck(x, z, 1, 1.6)) return false;
  const y = P.baseY(x, z);
  P.F.add(t, x, y, z, yaw, o); P.grid.add(x, z); pieceColliders(P.colliders, meta, x, y, z, yaw, 1);
  return true;
}

/**
 * The kerbs of the larger streets, walked after everything else stands: where a side has nothing for `every` m (lamps
 * and signals not counted), a bus stop if the last one is far, before a shop news boxes and a bin, else by turns a
 * parking sign, a hydrant, a speed sign, a telecom pedestal.
 */
export function arterialKerbs(P) {
  const K = P.kit && P.kit.pieces, A = N.arterial, r = P.raster; if (!K || !r || !P.F.types) return;
  const C = 8, have = new Set(), key = (x, z) => Math.floor(x / C) * 100003 + Math.floor(z / C), stops = new Map();
  for (const t of A.counts) for (const i of P.F.types.get(t) || []) have.add(key(i.x, i.z));
  const stopAt = (x, z) => { const k = Math.floor(x / 200) * 1009 + Math.floor(z / 200), L = stops.get(k); if (L) L.push([x, z]); else stops.set(k, [[x, z]]); };
  const stopNear = (x, z) => { const i = Math.floor(x / 200), j = Math.floor(z / 200); for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (const q of stops.get(a * 1009 + b) || []) if ((q[0] - x) ** 2 + (q[1] - z) ** 2 < A.stop * A.stop) return true; return false; };
  for (const q of P.stops || []) stopAt(q.x, q.z);
  let n = 0, bus = 0;
  for (const R of P.net.list) {
    const st = R.st, L = R.pp.L, sw = st.sidewalk || 0;
    if (R.filler || R.bridge || st.minor || st.link || L < 16 || !through(P, st)) continue;
    for (const side of st.oneway ? [1] : [1, -1]) for (let s = 6, last = 6 - A.every / 2; s < L - 6; s += C / 2) {
      const [x, z, dx, dz] = samplePolyline(R.pts, R.pp, s), nx = -dz * side, nz = dx * side, at = (d, t = 0) => [x + nx * d + dx * t, z + nz * d + dz * t];
      const [kx, kz] = at(st.hw + 0.8);
      if (have.has(key(kx, kz)) || have.has(key(kx + nx * 2.5, kz + nz * 2.5))) { last = s; continue; }
      if (s - last < A.every || (R.ints || []).some((it) => Math.abs(it.s - s) < Math.abs(it.r) + 6)) continue;
      const [px, pz] = at(st.hw + (sw ? 0.6 : 1.2)), h = placeHash(px, pz, 60), out = yawNegZ(-nx, -nz), y = P.baseY(px, pz), tx = dx * side, tz = dz * side; // (the way the kerb lane runs)
      let shop = false; for (const d of A.deep) { const [a, b] = at(st.hw + sw + d); if (r.get(a, b) & RBIT.BUILDING) { shop = true; break; } }
      let ok = false;
      const sign = (k, w, hh) => P.spot(px, pz, 0.25, 0.8, false) && !P.trunks.near(px, pz, 0.8) && !P.underDeck(px, pz, 1, 3) && P.sign(px, y, pz, k, Math.atan2(-tx, -tz), w, hh, 2.15);
      if (K.busStopPole && !stopNear(px, pz) && (ok = stand(P, 'busStopPole', px, pz, yawX(tx, tz)))) {
        stopAt(px, pz); bus++;
        const [bx, bz] = at(st.hw + Math.max(1.9, sw * 0.7), -3.2 * side); if (sw >= 2.5) stand(P, 'bench', bx, bz, out);
      } else if (shop && sw && h < 0.5) for (let j = 0; j < 3; j++) { const [a, b] = at(st.hw + 0.55, j * 0.56); ok = (j < 2 ? stand(P, 'newsBox', a, b, yawNegZ(nx, nz), tone(A.news, placeHash(a, b, 61))) : stand(P, 'trashCan', ...at(st.hw + 0.6, 2.3), 0, { color: new THREE.Color(0x14402a) })) || ok; }
      if (!ok) for (let j = 0, k = Math.floor(h * 8); j < 4 && !ok; j++, k++) {
        const c = k % 4;
        ok = c === 0 ? sign('noPark', 0.4, 0.6) : c === 1 ? stand(P, 'hydrant', px, pz, out, tone(A.bonnets, placeHash(px, pz, 62))) : c === 2 ? sign('speed35', 0.6, 0.75) : !!K.pedestalTelecom && stand(P, 'pedestalTelecom', ...at(st.hw + (sw ? sw + 0.5 : 2)), out);
      }
      if (ok) { have.add(key(kx, kz)); last = s; n++; }
    }
  }
  P.counts.arterialKerbs = n; P.counts.arterialStops = bus;
}

/** Locating marks before a dig: a few in a row along the outer lane of a share of the streets, one colour to a kind of pipe or cable. */
export function utilityMarks(P) {
  const M = N.marks; let n = 0;
  for (const R of P.net.list) {
    const st = R.st, L = R.pp.L;
    if (R.filler || R.bridge || st.minor || st.link || L < 40 || (st.base !== 'residential' && !through(P, st))) continue;
    for (let s0 = M.every * placeHash(R.pts[0][0], R.pts[0][1], 63); s0 < L - 16; s0 += M.every) {
      const [x, z] = samplePolyline(R.pts, R.pp, s0), h = placeHash(x, z, 64); if (h > M.share) continue;
      const k = M.kinds[Math.floor(placeHash(x, z, 65) * M.kinds.length)], side = h < M.share / 2 ? 1 : -1, m = 2 + Math.floor(placeHash(x, z, 66) * 3), lat = Math.max(1, st.hw - (st.parkW || 0) - 1.1);
      for (let j = 0; j < m; j++) {
        const s = s0 + j * 3.4; if (s > L - 5 || (R.ints || []).some((it) => Math.abs(it.s - s) < Math.abs(it.r) + 3)) continue;
        const [a, b, dx, dz] = samplePolyline(R.pts, R.pp, s), px = a - dz * side * lat, pz = b + dx * side * lat;
        if (P.raster && !(P.raster.get(px, pz) & RBIT.ROAD)) continue;
        P.decal(px, pz, yawX(dx, dz) + (placeHash(px, pz, 67) - 0.5) * 0.3, 1.5, 0.5, k); n++;
      }
    }
  }
  P.counts.utilityMarks = n;
}

/**
 * The kerb before a house on a residential street: a building stands `lot` m behind the kerb. One place in a lot's
 * width; the mailbox beside the drive, its door to the street; the bins on the streets whose collection day it is.
 */
export function homeKerbs(P) {
  const K = P.kit && P.kit.pieces, H = N.kerb, r = P.raster; if (!K || !K.curbMailbox || !r) return;
  let boxes = 0, bins = 0;
  const put = (t, x, z, yaw, o) => stand(P, t, x, z, yaw, o);
  for (const R of P.net.list) {
    const st = R.st, L = R.pp.L;
    if (R.filler || R.bridge || st.minor || st.link || st.base !== 'residential' || L < 24) continue;
    const day = hashStr(`${R.name || R.pts[0]}@`) < H.day;
    for (const side of [1, -1]) for (let s = 8 + (side > 0 ? 0 : 5); s < L - 8; s += H.lot) {
      if ((R.ints || []).some((it) => Math.abs(it.s - s) < Math.abs(it.r) + 7)) continue;
      const [x, z, dx, dz] = samplePolyline(R.pts, R.pp, s), nx = -dz * side, nz = dx * side, at = (d, t = 0) => [x + nx * d + dx * t, z + nz * d + dz * t];
      let home = false; for (const d of H.deep) { const [a, b] = at(st.hw + (st.sidewalk || 0) + d); if (r.get(a, b) & RBIT.BUILDING) { home = true; break; } }
      if (!home) continue;
      const h = placeHash(x + nx, z + nz, 52), yaw = yawNegZ(-nx, -nz);
      if (h < H.mail) { const [a, b] = at(st.hw + 0.5, (h / H.mail - 0.5) * 6); if (put('curbMailbox', a, b, yaw + (placeHash(a, b, 53) - 0.5) * 0.12, tone(H.colours, placeHash(a, b, 54)))) boxes++; }
      if (day && placeHash(x, z, 55) < H.out) for (const t of [3.4, 4.2]) {
        const [a, b] = at(st.hw + 0.5, t); if (t > 4 && placeHash(a, b, 56) < 0.4) continue;
        if (put('wheeledBin', a, b, yaw + (placeHash(a, b, 57) - 0.5) * 0.4, tone(H.bins, placeHash(a, b, 58)))) bins++;
      }
    }
  }
  P.counts.curbMailboxes = boxes; P.counts.kerbBins = bins;
}
