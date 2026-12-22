// Exits: what guides a car off and onto a freeway (docs/WORLD_STANDARD.md section 6, figures in standard.js VERGE.exit),
// placed by Roadside.planRoadside with the freeway kit's pieces, after its own rails:
//   - a guardrail along the island side of a ramp for VERGE.exit.rail m behind its gore's nose (an exit's start, an
//     entry's end), where no other paving lies within `clear` m, with a terminal facing the oncoming traffic;
//   - a guardrail along the outside of a ramp curve sharper than `railRadius` (the right side has the kit's own rail:
//     this adds the left, the outside of a right-hand curve);
//   - chevron boards (the kit's sign-rect with a painted chevron, no lettering) outside curves sharper than `chevronRadius`;
//   - delineator posts every `post` m along both edges of a ramp where no rail, wall or other paving guides it.
// Nothing stands in a carriageway (the kit's `blocked` test), on a deck, or under a deck lower than a sign.
import { ROADSIDE as RS, VERGE } from './standard.js';
import { clamp } from './geom.js';

const E = VERGE.exit;
const yawOf = (dx, dz) => Math.atan2(-dx, -dz);

/** A kit piece mirrored left to right (x -> -x, winding reversed): the left-hand guardrail terminal. */
export function mirrorPiece(pc) {
  const flip = (g) => {
    if (!g) return g;
    const m = g.clone(), p = m.attributes.position, n = m.attributes.normal;
    for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); if (n) n.setX(i, -n.getX(i)); }
    const ix = m.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; }
    return m;
  };
  return { meta: pc.meta, geo: pc.geo.map(flip), face: null };
}

/** The ramp's curvature at sample i: [turn (+1 right, -1 left), angle over +-6 m]. */
function curve(ch, i) {
  const a = Math.max(0, i - 6), b = Math.min(ch.n - 1, i + 6), cr = ch.dx[a] * ch.dz[b] - ch.dz[a] * ch.dx[b];
  return [cr > 0 ? 1 : -1, Math.acos(clamp(ch.dx[a] * ch.dx[b] + ch.dz[a] * ch.dz[b], -1, 1)) * 12 / Math.max(1, b - a)];
}

/** @param {any} k  planRoadside's state and helpers */
export function planExits(k) {
  const { net, chains, of, meta, thin, walls, rail, items, counts, at, yAt, isDeck, tight, blocked, lowDeck, lay, add, paved, beds, behind } = k;
  if (!meta['guardrail'] || !meta['guardrail-terminal-l']) return;
  Object.assign(counts, { islandRailM: 0, curveRailM: 0, chevrons: 0, edgePosts: 0 });
  // island sides: per ramp chain, the samples within E.rail m behind each gore's nose, on the side toward the main road
  const island = new Map();
  for (const R of net.roads) for (const G of R.gores || []) {
    const o = of.get(R); if (!o || !o.ch.link) continue;
    const xg = Math.abs(G.pts[G.pts.length - 1].x - G.pts[0].x), L = R.pp0.L;
    const [s0, s1] = G.merge ? [L - xg - E.rail, L - xg] : [xg, xg + E.rail];
    const m = island.get(o.ch) || island.set(o.ch, { L: new Uint8Array(o.ch.n), R: new Uint8Array(o.ch.n) }).get(o.ch);
    for (let i = Math.max(0, Math.floor(o.c0 + s0)); i <= Math.min(o.ch.n - 1, Math.ceil(o.c0 + s1)); i++) (G.side > 0 ? m.L : m.R)[i] = 1;
  }
  /** Another road's paving within r of (x, z), or a painted gore or junction box there. */
  const crowded = (ch, x, z, r) => {
    let hit = false;
    net.segHash.forEachNear(x, z, r, (sg) => { if (hit) return; const o = of.get(sg.road); if (!o || o.ch !== ch) hit = true; });
    if (!hit) net.segHash.forEachNear(x, z, 0, (sg) => { if (!hit && paved(sg.road, x, z) <= 0) hit = true; }); // a gore strip of its own
    return hit;
  };
  const face = RS.rail.ramp;
  const ownDelineators = nearby(8); // the kit's own, by place
  for (const it of items) if (it.p === 'delineator') ownDelineators.add([it.x, it.z], it.x, it.z, it.x, it.z);
  for (const ch of chains) {
    if (!ch.link) continue;
    const isl = island.get(ch), left = new Uint8Array(ch.n), bedded = beds && beds.flare(ch, -1);
    // ---- the left rail: the island side behind a gore, the outside of a right-hand curve
    for (let i = 0; i < ch.n; i++) {
      if (isDeck(ch, Math.max(0, i - 3)) || isDeck(ch, i) || isDeck(ch, Math.min(ch.n - 1, i + 3)) || ch.openL[i] || ch.junc[i] || tight(ch, i, ch.eL[i] + 1)) continue;
      if (bedded && bedded[i] >= 1) continue; // (a bed's barrier stands there: FreewayBeds.js)
      const [turn, ang] = curve(ch, i);
      const want = (isl && isl.L[i]) || (turn > 0 && ang > 12 / E.railRadius);
      if (!want) continue;
      const [x, z] = at(ch, i, -(ch.eL[i] + face + 0.5));
      left[i] = blocked(ch, x, z, 0.5) || lowDeck(x, z, 1, 1.5) || (walls && walls.barrierAt(x, z, 2.5)) || crowded(ch, x, z, E.clear) ? 0 : 1;
    }
    for (let i0 = 0; i0 < ch.n;) {
      if (!left[i0]) { i0++; continue; }
      let i1 = i0; while (i1 + 1 < ch.n && left[i1 + 1]) i1++;
      if (i1 - i0 >= RS.rail.minRun) {
        const m = lay(ch, i0, i1, (i) => -(ch.eL[i] + (bedded && bedded[i] ? beds.ease(ch, i, -1, face + 0.464, bedded[i]) : face + 0.464)), 'guardrail', [], [{ p: 'guardrail-terminal-l', flip: true }], 6, 0.28, 0.19, true);
        if (isl && isl.L.subarray(i0, i1 + 1).some(Boolean)) counts.islandRailM += m; else counts.curveRailM += m;
        counts.railM += m;
      } else left.fill(0, i0, i1 + 1);
      i0 = i1 + 1;
    }
    const right = rail.get(ch) || new Uint8Array(ch.n);
    // ---- chevron boards outside tight curves, facing the traffic, the chevron pointing the way the road turns
    for (let i = 10; i < ch.n - 10; i += E.chevron) {
      const [turn, ang] = curve(ch, i);
      if (ang < 12 / E.chevronRadius || isDeck(ch, i) || ch.junc[i]) continue;
      const side = -turn, railed = side > 0 ? right[i] : left[i];
      if (side > 0 ? ch.openR[i] : ch.openL[i]) continue;
      const e = side > 0 ? ch.eR[i] : ch.eL[i], u = side * (e + (behind(ch, i, side) || (railed ? face + 1.1 : E.chevronSet)));
      const [x, z] = at(ch, i, u);
      if (blocked(ch, x, z, 0.4) || lowDeck(x, z, 0.5, 3.1)) continue;
      add('sign-rect', x, yAt(ch, i, x, z), z, yawOf(ch.dx[i], ch.dz[i]), { face: `chevron:${turn}` });
      counts.chevrons++;
    }
    // ---- delineators along both edges where nothing else guides (phones: none, as the kit's own)
    if (thin) continue;
    for (const side of [1, -1]) {
      for (let i = 6; i < ch.n - 6; i += E.post) {
        if (isDeck(ch, i) || ch.junc[i] || (side > 0 ? right[i] || ch.openR[i] : left[i] || ch.openL[i]) || behind(ch, i, side)) continue;
        const e = side > 0 ? ch.eR[i] : ch.eL[i], [x, z] = at(ch, i, side * (e + 0.6));
        if (ownDelineators.some(x, z, ([px, pz]) => (px - x) ** 2 + (pz - z) ** 2 < 64)) continue;
        if (blocked(ch, x, z, 0.3) || crowded(ch, x, z, 2) || (walls && walls.barrierAt(x, z, 1.5)) || lowDeck(x, z, 0.3, 1.5)) continue;
        add('delineator', x, yAt(ch, i, x, z), z, yawOf(ch.dx[i], ch.dz[i]));
        counts.edgePosts++; counts.delineators++;
      }
    }
  }
  // no delineator in front of a guardrail (within 1.6 m of a module's line): the rail guides that edge, and a post laid
  // before it (the kit's curve posts) stood 1 m in front of the island rail's terminal at John Wesley Dobbs Avenue's exit
  const rails = nearby(1.6);
  for (const it of items) if (/^guardrail/.test(it.p)) {
    const L = meta[it.p].L * (it.sz || 1), ex = -Math.sin(it.yaw) * L, ez = -Math.cos(it.yaw) * L;
    rails.add([it.x, it.z, ex, ez], Math.min(it.x, it.x + ex), Math.min(it.z, it.z + ez), Math.max(it.x, it.x + ex), Math.max(it.z, it.z + ez));
  }
  const onRail = (it) => rails.some(it.x, it.z, ([ax, az, ex, ez]) => { const t = clamp(((it.x - ax) * ex + (it.z - az) * ez) / (ex * ex + ez * ez || 1), 0, 1); return (it.x - ax - ex * t) ** 2 + (it.z - az - ez * t) ** 2 < 1.6 * 1.6; });
  let n = 0;
  for (const it of items) if (it.p === 'delineator' && onRail(it)) counts.delineators--; else items[n++] = it;
  items.length = n;
}

/** Things by the 16 m squares their boxes (grown by r) touch: add(item, x0, z0, x1, z1); some(x, z, test): one of those within r of (x, z), and maybe others, passes. */
function nearby(r) {
  const m = new Map(), C = 16;
  return {
    add(item, x0, z0, x1, z1) {
      for (let i = Math.floor((x0 - r) / C); i <= Math.floor((x1 + r) / C); i++) for (let k = Math.floor((z0 - r) / C); k <= Math.floor((z1 + r) / C); k++) { const q = i * 65536 + k, a = m.get(q); if (a) a.push(item); else m.set(q, [item]); }
    },
    some(x, z, test) { const a = m.get(Math.floor(x / C) * 65536 + Math.floor(z / C)); return !!a && a.some(test); },
  };
}
