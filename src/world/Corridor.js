// What an urban interstate has beside its barriers and exit signs (WORLD_STANDARD 5.13; the last step of Roadside.js's
// plan on a map with beds, desktop only): signs over the road half a mile and a mile before the exits, precast noise
// walls between the carriageways and the homes beside them, camera and detector poles, ramp meters with their warning
// sign, regulatory and service signs between the exits, billboards on one column, signs on the ramps, shed tyre treads on
// the shoulders; and route markers, rules, detectors and notices so that no stretch goes by empty. Pieces of the roadside kit
// (tools/blender/roadside/corridor.py, freeway.py's noise wall): no new material, no new batch.
// Everything is decided by a rule on the map and a hash of its own place (placeHash), never by a random stream, so a
// piece added here moves nothing that stood before.
import { INTERSTATE } from './standard.js';
import { RBIT } from './RoadNetwork.js';
import { placeHash } from './RoadPieces.js';
import { shrinkText } from './SignText.js';

const G = INTERSTATE.corridor;
const yawOf = (dx, dz) => Math.atan2(-dx, -dz);
const HOME = /^(house|detached|terrace|residential|apartments|bungalow|semidetached_house)$/;
const CELL = 20;

/** Homes by 20 m cells: a function (x, z) -> how many stand in the cell there. */
export function homeGrid(buildings) {
  const grid = new Map();
  for (const b of buildings || []) {
    if (!HOME.test(b.t || '')) continue;
    let x = 0, z = 0; for (const p of b.p) { x += p[0]; z += p[1]; }
    const k = Math.floor(x / b.p.length / CELL) * 65536 + Math.floor(z / b.p.length / CELL);
    grid.set(k, (grid.get(k) || 0) + 1);
  }
  return (x, z) => grid.get(Math.floor(x / CELL) * 65536 + Math.floor(z / CELL)) || 0;
}

/** Points by 16 m cells: near(x, z, r) whether one lies within r (r up to 16). */
class Near {
  constructor() { this.m = new Map(); }
  add(x, z) { const k = Math.floor(x / 16) * 65536 + Math.floor(z / 16), a = this.m.get(k); if (a) a.push(x, z); else this.m.set(k, [x, z]); }
  near(x, z, r) {
    for (let i = Math.floor((x - r) / 16); i <= Math.floor((x + r) / 16); i++) for (let j = Math.floor((z - r) / 16); j <= Math.floor((z + r) / 16); j++) {
      const a = this.m.get(i * 65536 + j); if (a) for (let q = 0; q < a.length; q += 2) if ((a[q] - x) ** 2 + (a[q + 1] - z) ** 2 < r * r) return true;
    }
    return false;
  }
}

const runsOf = (n, ok, min) => { const out = []; for (let i = 0; i < n;) { if (!ok(i)) { i++; continue; } let j = i; while (j + 1 < n && ok(j + 1)) j++; if (j - i >= min) out.push([i, j]); i = j + 1; } return out; };

/** @param {any} k  planRoadside's state and helpers (as FreewayFurniture's furnish), homes: homeGrid's, trees: [{ x, z }], or a grid of them with near(x, z, r) */
export function corridor(k) {
  const { net, raster, chains, freeway, meta, at, yAt, isDeck, blocked, lowDeck, near, behind, add, boxes, poleBox, counts, beds, walls, homes, trees, items, paved } = k;
  Object.assign(counts, { noiseWallM: 0, billboards: 0, cameras: 0, meters: 0, ruleSigns: 0, treads: 0, rampSigns: 0, filled: 0 });
  const passed = new Map(), pass = (ch, i) => { const a = passed.get(ch); if (a) a.push(i); else passed.set(ch, [i]); }; // where a driver passes a piece of this file (sample along each carriageway)
  const stood = new Near(), trunks = trees && trees.near ? trees : new Near(), wall = new Near(); // poles, signs and gantries placed so far; the trees' trunks
  for (const it of items) if (/^(light|gantry-c|high|sign|call|marker)/.test(it.p)) stood.add(it.x, it.z);
  if (trunks !== trees) for (const t of trees || []) trunks.add(t.x, t.z);

  // ---- signs over the road ahead of an exit: its panel with the distance, half a mile and a mile before its gore, and more
  // message signs; the left tower on the median's barrier where there is one
  const signed = (x, z, r) => k.taken.some((t) => t[2] >= 20 && (t[0] - x) ** 2 + (t[1] - z) ** 2 < r * r);
  const over = (ch, c, ...a) => { for (const d of G.advance.shift) { const i = Math.round(c) + d; if (i > 40 && i < ch.n - 40 && !isDeck(ch, i) && !signed(ch.x[i], ch.z[i], G.advance.apart) && k.placeGantry(ch, i, ...a)) { pass(ch, i); return true; } } return false; };
  counts.advance = 0;
  for (const [m, plate] of G.advance.at) for (const a of k.ahead) if (!a.ch.link && a.dest && over(a.ch, a.c - m, a.side, a.dest, '', null, { bar: true, plate })) counts.advance++;
  const M = INTERSTATE.gear.message;
  for (const ch of chains) if (!ch.link) for (let c = M.first + M.every / 2; c < ch.n - 100; c += M.every) if (ch.R[Math.round(c)].st.lanes >= 3) over(ch, c, 1, '', '', `message:${(counts.messages || 0) % 4}`, { bar: true });
  for (const it of items) if (/^gantry-tower/.test(it.p)) stood.add(it.x, it.z);

  // ---- noise walls: outside the right edge, where `dense` homes or more stand within G.wall.homes m of the edge and
  // `half` m along the road (a neighbourhood, not a lone house; one in the first 25 m counts twice), on the ground beside the road.
  // Each stretch as far out as it can stand along its whole length (`off`, tried in order): modules end to end, level,
  // each on the lowest ground under it, so the top steps with the land.
  const W = G.wall, L = meta['noise-wall'] && meta['noise-wall'].L;
  if (homes && L) for (const ch of chains) {
    if (ch.n < W.least) continue;
    const want = new Uint8Array(ch.n), sum = [0], w = Math.round(W.half / CELL); let any = false;
    for (let i = 0; i < ch.n; i += CELL) { let n = 0; for (const u of W.homes) { const [x, z] = at(ch, i, ch.eR[i] + u); n += homes(x, z) * (u < 25 ? 2 : 1); } sum.push(sum[sum.length - 1] + n); }
    for (let k = 0; k < sum.length - 1; k++) if (sum[Math.min(sum.length - 1, k + w + 1)] - sum[Math.max(0, k - w)] >= W.dense) { any = true; want.fill(1, Math.max(0, (k - 1) * CELL), Math.min(ch.n, (k + 1) * CELL + 1)); }
    if (!any) continue;
    const end = ch.link ? W.sight : 0; // (a ramp's street end keeps its sight lines)
    const bedded = beds.flare && beds.flare(ch, 1);
    // no building, water, service road or sidewalk within 1.6 m, no deck low overhead, its own road and the lanes of a car
    // park 0.6 m off, any other road W.clear (a wall's end beside a street)
    const own = new Set(ch.segs.map((g) => g.R)), bits = RBIT.SERVICE | RBIT.SIDEWALK | RBIT.BUILDING | RBIT.WATER;
    const room = (x, z) => {
      if ((raster && raster.any(x, z, 1.6, bits)) || lowDeck(x, z, 0.6, 5)) return false;
      let hit = false; net.segHash.forEachNear(x, z, W.clear, (sg) => { if (!hit && (!sg.road || !(own.has(sg.road) || sg.road.st.minor) || paved(sg.road, x, z) > -0.6)) hit = true; });
      return !hit;
    };
    for (const off of W.off) {
      const ok = (i, all) => {
        if (!want[i] || i > ch.n - 1 - end || isDeck(ch, i) || ch.openR[i] || ch.junc[i] || (bedded && bedded[i] > 0)) return false;
        const [x, z] = at(ch, i, ch.eR[i] + off);
        if (trunks.near(x, z, 1.4) || stood.near(x, z, 1.6)) return false;
        return !all || (!beds.cut.inside(x, z) && !(walls && walls.barrierAt(x, z, 2.5)) && room(x, z) && Math.abs(net.gh(x, z) - yAt(ch, i, ch.x[i], ch.z[i])) <= W.level);
      };
      const good = new Uint8Array(ch.n); for (let i = 0; i < ch.n; i += 4) if (want[i] && ok(i, true)) good[i] = 1; // (every 4 m; trunks and poles at 2 m too: load time)
      for (let i = 0; i + 4 < ch.n; i += 4) if (good[i] && good[i + 4] && ok(i + 2, false)) good[i + 1] = good[i + 2] = good[i + 3] = 1;
      for (const [i0, i1] of runsOf(ch.n, (i) => good[i], W.run)) {
        want.fill(0, Math.max(0, i0 - 2), Math.min(ch.n, i1 + 3));
        const n = Math.round((i1 - i0) / L), P = [], tone = W.tint[Math.floor(placeHash(ch.x[i0], ch.z[i0], 41) * W.tint.length)];
        for (let q = 0; q <= n; q++) { const i = i0 + Math.round((i1 - i0) * q / n), [x, z] = at(ch, i, ch.eR[i] + off); P.push([x, net.gh(x, z), z]); }
        let y = 0;
        for (let q = 0; q < n; q++) {
          const a = P[q], b = P[q + 1], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1;
          y = Math.min(a[1], b[1], net.gh((a[0] + b[0]) / 2, (a[2] + b[2]) / 2)) - 0.03;
          add('noise-wall', a[0], y, a[2], yawOf(dx / l, dz / l), { sz: l / L, tint: tone });
          const m = Math.max(1, Math.ceil(Math.abs(dx * dz) / l / 0.5));
          for (let j = 0; j < m; j++) { const x0 = a[0] + dx * j / m, x1 = a[0] + dx * (j + 1) / m, z0 = a[2] + dz * j / m, z1 = a[2] + dz * (j + 1) / m; boxes.push([Math.min(x0, x1) - 0.12, y - 0.2, Math.max(x0, x1) + 0.12, y + 4.98, Math.min(z0, z1) - 0.12, Math.max(z0, z1) + 0.12, 5]); }
          counts.noiseWallM += l; wall.add(a[0], a[2]); wall.add((a[0] + b[0]) / 2, (a[2] + b[2]) / 2);
        }
        for (let i = i0; i <= i1; i += 20) pass(ch, i);
        const e = P[n], d = P[n - 1]; add('noise-wall-post', e[0], y, e[2], yawOf(e[0] - d[0], e[2] - d[2]), { tint: tone });
      }
    }
  }
  counts.noiseWallM = Math.round(counts.noiseWallM);

  // ---- billboards: a two-faced board on one column to the right of a main carriageway, where no home stands near, clear
  // of trees, buildings, decks and the other tall things; its other face to the traffic coming the other way
  const B = G.billboard, boards = [];
  if (meta.billboard && meta['billboard-face']) for (const ch of chains) if (!ch.link) for (let c = B.every * placeHash(ch.x[0], ch.z[0], 48); c < ch.n - 40; c += B.every) {
    const a = Math.floor(c); if (placeHash(ch.x[a], ch.z[a], 49) > B.share) continue;
    const free = (i, off) => {
      const u = ch.eR[i] + off, [x, z] = at(ch, i, u);
      if (boards.some((q) => (q[0] - x) ** 2 + (q[1] - z) ** 2 < B.apart ** 2) || signed(x, z, 60) || trunks.near(x, z, 9) || stood.near(x, z, 9) || wall.near(x, z, 3)) return null;
      if (homes) for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) if (homes(x + p * CELL, z + q * CELL)) return null;
      const y = net.gh(x, z); if (Math.abs(y - yAt(ch, i, ch.x[i], ch.z[i])) > B.level) return null;
      if (raster) { if (raster.any(x, z, 1.4, RBIT.SERVICE | RBIT.SIDEWALK)) return null; for (const v of [-5.5, 0, 5.5]) { const [p, q] = at(ch, i, u + v); if (raster.any(p, q, 3.2, RBIT.BUILDING)) return null; } }
      if (beds.cut.inside(x, z) || lowDeck(x, z, 9, 14) || blocked(ch, x, z, 1.4, 14)) return null;
      let by = false; // room for a rail before the column on every other carriageway beside it too (a ramp, the way back)
      net.segHash.forEachNear(x, z, B.clear, (sg) => { if (!by && sg.road && !sg.road.st.minor && paved(sg.road, x, z) > -B.clear) by = true; });
      if (by) return null;
      // in view: no trunk (its crown hides the board) within B.open m of the lines from the right lane `seen` m before it
      for (const back of B.seen) {
        const j = Math.max(0, i - back), [p, q] = at(ch, j, ch.eR[j] - 5), l = Math.hypot(x - p, z - q);
        for (let s = 0; s < l; s += B.open) if (trunks.near(p + (x - p) * s / l, q + (z - q) * s / l, B.open)) return null;
      }
      return [x, y, z];
    };
    place: for (const d of B.shift) { const i = a + d; if (i < 40 || i > ch.n - 40 || isDeck(ch, i)) continue; for (const off of B.off) {
      const q = free(i, off); if (!q) continue;
      const [x, y, z] = q, yaw = yawOf(ch.dx[i], ch.dz[i]) - B.turn, n = Math.floor(placeHash(x, z, 50) * ADS.length);
      add('billboard', x, y, z, yaw, { face: `ad:${n}`, tint: B.tint }); add('billboard-face', x, y, z, yaw + Math.PI, { face: `ad:${(n + 1 + boards.length % (ADS.length - 1)) % ADS.length}`, tint: B.tint });
      poleBox(x, z, y, 11, 0.54); stood.add(x, z); boards.push([x, z]); pass(ch, i); counts.billboards++; break place;
    } }
  }

  /** Something on a post beside the right edge at sample i, behind a bed's barrier or the rail. -> its [x, y, z] or null */
  const beside = (ch, i, off, r, h) => {
    if (i < 8 || i >= ch.n - 8 || isDeck(ch, i)) return null;
    // in a cutting a sign stands on the barrier at the wall's foot, where a driver sees it, not on the rim over the wall
    const bed = behind(ch, i, 1), w = r <= 0.5 && !bed && beds.solid ? beds.solid.at(...at(ch, i, ch.eR[i])) : 0;
    if (w > 1.05 && w < off + 0.7) {
      const [x, z] = at(ch, i, ch.eR[i] + w - 0.7);
      return near(x, z) || stood.near(x, z, 5) || blocked(ch, x, z, 0.3, h) ? null : [x, yAt(ch, i, x, z), z];
    }
    const [x, z] = at(ch, i, ch.eR[i] + (bed || off));
    return near(x, z) || stood.near(x, z, 5) || trunks.near(x, z, 1) || blocked(ch, x, z, r, h) ? null : [x, yAt(ch, i, x, z), z];
  };
  /** The same at the first place that has room, up to 60 m on or back. */
  const post = (ch, i, p, off, r, h, o) => {
    if (/^sign/.test(p)) { h *= G.size; o = { k: G.size, ...o }; } // (a freeway's signs are a size larger than a street's)
    for (const d of [0, 12, -12, 24, -24, 40, -40, 60]) {
      const q = beside(ch, i + d, off, r, h); if (!q) continue;
      add(p, q[0], q[1], q[2], yawOf(ch.dx[i + d], ch.dz[i + d]), o); stood.add(q[0], q[2]); pass(ch, i + d); return q;
    }
    return null;
  };
  let service = 0;
  for (const ch of chains) {
    if (ch.link || ch.n < 200) continue;
    const h0 = placeHash(ch.x[0], ch.z[0], 42);
    // ---- cameras and detectors
    for (let i = Math.round(G.camera.every * (0.2 + 0.6 * h0)); i < ch.n; i += G.camera.every) { const q = post(ch, i, 'camera-pole', 3, 0.7, 15); if (q) { poleBox(q[0], q[2], q[1], 15, 0.2); counts.cameras++; } }
    // ---- regulatory signs between the speed limits
    for (let i = G.rule.first, j = Math.floor(h0 * 8); i < ch.n; i += G.rule.every, j++) {
      const wide = ch.R[Math.min(i, ch.n - 1)].st.lanes >= 4, R = wide ? G.rule.wide : G.rule.any;
      if (post(ch, i, 'sign-rect', 2.7, 0.5, 3.1, { face: `rule:${R[j % R.length]}` })) counts.ruleSigns++;
    }
  }
  // ---- service signs before the exits
  if (meta['sign-wide']) for (const a of k.ahead) {
    const i = Math.round(a.c - G.service.before); if (i < 60 || a.side < 0 || a.ch.link) continue;
    if (post(a.ch, i, 'sign-wide', 4.2, 1.8, 3.8, { face: `rule:${G.service.text[service % G.service.text.length]}` })) { service++; counts.ruleSigns++; }
  }

  // ---- ramp meters: a pole each side of an entrance from a street, `before` m short of its gore; a warning sign ahead of them
  if (meta['ramp-meter']) for (const g of k.merges) {
    const { ch, c } = g, i = Math.round(c - G.meter.before);
    if (i < G.meter.room || i >= ch.n || isDeck(ch, i) || ch.R[i].st.lanes > 2) continue;
    let street = false; net.segHash.forEachNear(ch.x[0], ch.z[0], 6, (sg) => { if (sg.road && !freeway.has(sg.road) && !sg.road.st.minor) street = true; });
    if (!street) continue;
    const pos = [];
    for (const s of [1, -1]) {
      const e = s > 0 ? ch.eR[i] : ch.eL[i], [x, z] = at(ch, i, s * (e + (behind(ch, i, s) || (s > 0 ? 1.95 : 1.0))));
      if (!blocked(ch, x, z, 0.3, 4.4) && !trunks.near(x, z, 0.8) && !stood.near(x, z, 2.5)) pos.push([x, z]);
    }
    for (const [x, z] of pos) {
      const y = yAt(ch, i, x, z); add('ramp-meter', x, y, z, yawOf(ch.dx[i], ch.dz[i]), { face: 'rule:ONE|VEHICLE|PER|GREEN' });
      poleBox(x, z, y, 4.3, 0.1); stood.add(x, z);
    }
    if (!pos.length) continue;
    counts.meters++;
    post(ch, i - G.meter.warn, 'sign-diamond', ch.link ? 1.9 : 2.7, 0.5, 3.5, { face: 'warn:RAMP|METER|AHEAD' });
  }

  // ---- on the ramps: the advised speed after an exit, a signal ahead before the street, and there a wrong way sign to it
  const E = G.ramp, gores = items.filter((it) => it.p === 'sign-gore'), streetAt = (x, z) => { let hit = false; net.segHash.forEachNear(x, z, 6, (sg) => { if (sg.road && !freeway.has(sg.road) && !sg.road.st.minor) hit = true; }); return hit; };
  for (const ch of chains) {
    if (!ch.link || ch.n < E.least) continue;
    const n = ch.n - 1, up = streetAt(ch.x[0], ch.z[0]), down = streetAt(ch.x[n], ch.z[n]);
    if (!up) { // (the sharpest 40 m of it)
      let turn = 0; for (let i = 20; i + 20 < n; i += 10) turn = Math.max(turn, Math.acos(Math.max(-1, Math.min(1, ch.dx[i - 20] * ch.dx[i + 20] + ch.dz[i - 20] * ch.dz[i + 20]))));
      let g0 = 0; for (let i = 0; i < Math.min(n, 260); i += 5) if (gores.some((g) => (g.x - ch.x[i]) ** 2 + (g.z - ch.z[i]) ** 2 < 144)) g0 = i; // past its gore (its line begins on the lane beside the main road)
      if (post(ch, g0 + E.speed, 'sign-diamond', 1.9, 0.5, 3.5, { face: `warn:RAMP|${turn > 40 / 90 ? 25 : turn > 40 / 200 ? 35 : 45}|MPH` })) counts.rampSigns++;
    }
    if (down) {
      if (ch.n > E.ahead + 60 && post(ch, n - E.ahead, 'sign-diamond', 1.9, 0.5, 3.5, { face: 'warn:SIGNAL|AHEAD' })) counts.rampSigns++;
      const q = beside(ch, n - E.wrong, 1.9, 0.5, 3.1); // (to the street: turned about)
      if (q) { add('sign-rect', q[0], q[1], q[2], yawOf(-ch.dx[n - E.wrong], -ch.dz[n - E.wrong]), { k: G.size, face: 'stop:WRONG|WAY' }); stood.add(q[0], q[2]); counts.rampSigns++; }
    }
  }

  // ---- no empty stretch: where a carriageway would pass nothing of this file for more than G.fill.every m, a route
  // marker, a rule, a detector pole or a blue notice, by turns; on a deck a route marker or a rule on its parapet
  const F = G.fill, over1 = (x, y, z, R) => { let hit = false; net.deckHash.forEachNear(x, z, 0.4, (sg, t) => { const h = sg.ha + (sg.hb - sg.ha) * t - y; if ((h > 1 && h < 6) || (sg.road !== R && Math.abs(h) <= 1)) hit = true; }); return hit; };
  const parapet = (ch, i, o) => { // (the kit's lights and signs on a deck stand on its barrier)
    if (i < 8 || i >= ch.n - 8 || !isDeck(ch, i) || ch.junc[i] || ch.openR[i]) return false;
    const [x, z] = at(ch, i, ch.eR[i] - 0.2), y = yAt(ch, i, x, z);
    if (near(x, z) || stood.near(x, z, 5) || (raster && raster.any(x, z, 1, RBIT.BUILDING) && y - net.gh(x, z) < 12) || over1(x, y, z, ch.R[i])) return false;
    add('sign-rect', x, y + 0.9, z, yawOf(ch.dx[i], ch.dz[i]), { k: G.size, ...o }); stood.add(x, z); pass(ch, i); return true;
  };
  const marker = (ch, i) => { // the route and the way it runs here (its heading over 1.2 km; an even number east or west, an odd one north or south)
    const name = ch.R[i].r.n || '', m = /^(Interstate) (\d+)$/.exec(name), r = m ? ['INTERSTATE', m[2]] : F.routes[name]; if (!r) return null;
    const a = Math.max(0, i - 600), b = Math.min(ch.n - 1, i + 600), x = ch.x[b] - ch.x[a], z = ch.z[b] - ch.z[a], ring = r[2] === 'ring', ns = ring ? Math.abs(z) > Math.abs(x) : parseInt(r[1], 10) % 2 === 1;
    return `route:${r[0]}|${r[1]}|${ns ? (z < 0 ? 'NORTH' : 'SOUTH') : x > 0 ? 'EAST' : 'WEST'}`;
  };
  for (const ch of chains) {
    if (ch.link || ch.n < 200) continue;
    const P = [0, ...(passed.get(ch) || []).sort((a, b) => a - b), ch.n - 1]; let turn = Math.floor(placeHash(ch.x[0], ch.z[0], 59) * 4);
    for (let q = 0; q + 1 < P.length; q++) for (let n = Math.ceil((P[q + 1] - P[q]) / F.every), j = 1; j < n; j++) {
      const i = Math.round(P[q] + (P[q + 1] - P[q]) * j / n), R = ch.R[i].st.lanes >= 4 ? G.rule.wide : G.rule.any, rule = { face: `rule:${R[turn % R.length]}` }, way = marker(ch, i), route = way ? { face: way } : rule;
      const kind = turn % 4; let ok = false;
      if (kind === 2) { const c = post(ch, i, 'camera-pole', 3, 0.7, 15); if (c) { poleBox(c[0], c[2], c[1], 15, 0.2); counts.cameras++; ok = true; } }
      else if (kind === 3 && meta['sign-wide']) ok = !!post(ch, i, 'sign-wide', 4.2, 1.8, 3.8, { face: `rule:${F.notice[(turn >> 2) % F.notice.length]}` });
      ok = ok || !!post(ch, i, 'sign-rect', 2.7, 0.5, 3.1, kind === 1 ? rule : route);
      for (const d of [0, 15, -15, 30, -30, 45, -45, 60, -60]) ok = ok || parapet(ch, i + d, kind & 1 ? rule : route);
      if (ok) { turn++; counts.filled++; }
    }
  }

  // ---- treads on the shoulders: one place in `every` m, kept by its hash, on the paved strip outside the edge line
  const T = G.tread;
  if (meta['tyre-tread']) for (const ch of chains) {
    if (ch.link) continue;
    for (let i = 10; i < ch.n - 10; i += T.every) {
      const h = placeHash(ch.x[i], ch.z[i], 43); if (h > T.share) continue;
      const j = i + Math.floor(placeHash(ch.x[i], ch.z[i], 44) * (T.every - 4)), s = h < T.share * 0.75 ? 1 : -1; if (j >= ch.n - 8 || ch.junc[j] || (s > 0 ? ch.openR[j] : ch.openL[j])) continue;
      const sh = ch.R[j].st.sh[s > 0 ? 1 : 0]; if (!(sh > 0.9)) continue;
      const u = s * ((s > 0 ? ch.eR[j] : ch.eL[j]) - sh * (0.35 + 0.3 * placeHash(ch.x[j], ch.z[j], 45))), [x, z] = at(ch, j, u);
      if (lowDeck(x, z, 0.5, -1)) continue;
      add(placeHash(x, z, 46) < 0.62 ? 'tyre-tread' : 'tyre-curl', x, yAt(ch, j, x, z) + 0.004, z, yawOf(ch.dx[j], ch.dz[j]) + (placeHash(x, z, 47) - 0.5) * 2.4, { tint: T.tint });
      counts.treads++;
    }
  }
}

// What the billboards say: no business and no name on any (WORLD_STANDARD 9), a farm stand, a plea, an empty board.
// [background, lettering, line, small line, picture: [shape, colour, a second colour]]
export const ADS = [
  ['#f6d9a8', '#7a2413', 'FRESH PEACHES', 'FARM STAND  -  NEXT EXIT', ['peach', '#f0863c', '#3f7a35']],
  ['#14161c', '#f7c51e', 'HURT IN A WRECK?', 'CALL A LAWYER', ['bar', '#c22a1e', '#f7c51e']],
  ['#7b3a16', '#fdf3df', 'COLD SWEET TEA', 'GALLON JUGS TO GO', ['glass', '#c8782c', '#fdf3df']],
  ['#1c5f86', '#ffffff', "SLOW DOWN, Y'ALL", 'GET THERE ALIVE', ['sun', '#ffcf4a', '#f39a2d']],
  ['#b3271d', '#fff4dc', 'HOT BISCUITS', 'OPEN ALL NIGHT', ['biscuit', '#e2b365', '#c88f3f']],
  ['#e9e7e0', '#3a3d40', 'THIS SPACE FOR RENT', '', ['bar', '#d5d2c9', '#3a3d40']],
];
function drawAd(ctx, n, w, h) {
  const [bg, ink, line, small, [shape, c1, c2]] = ADS[n], R = h * 0.36, x = w * 0.16, y = h * 0.5, disc = (a, b, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(a, b, r, 0, Math.PI * 2); ctx.fill(); };
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  if (shape === 'peach') { disc(x - R * 0.22, y + R * 0.06, R * 0.86, c1); disc(x + R * 0.24, y + R * 0.06, R * 0.86, '#f7a35a'); ctx.fillStyle = c2; ctx.beginPath(); ctx.ellipse(x + R * 0.36, y - R * 0.86, R * 0.5, R * 0.18, -0.5, 0, Math.PI * 2); ctx.fill(); }
  if (shape === 'sun') { ctx.fillStyle = c2; for (let k = 0; k < 12; k++) { const t = k * Math.PI / 6; ctx.beginPath(); ctx.moveTo(x + Math.cos(t) * R * 1.25, y + Math.sin(t) * R * 1.25); ctx.lineTo(x + Math.cos(t + 0.2) * R * 0.8, y + Math.sin(t + 0.2) * R * 0.8); ctx.lineTo(x + Math.cos(t - 0.2) * R * 0.8, y + Math.sin(t - 0.2) * R * 0.8); ctx.fill(); } disc(x, y, R * 0.76, c1); }
  if (shape === 'biscuit') for (const [a, b] of [[-0.4, 0.42], [0.46, 0.4], [0.02, -0.32]]) { disc(x + a * R, y + b * R, R * 0.62, c2); disc(x + a * R, y + b * R - R * 0.07, R * 0.55, c1); }
  if (shape === 'glass') { ctx.fillStyle = c2; ctx.beginPath(); ctx.moveTo(x - R * 0.66, y - R); ctx.lineTo(x + R * 0.66, y - R); ctx.lineTo(x + R * 0.48, y + R); ctx.lineTo(x - R * 0.48, y + R); ctx.fill(); ctx.fillStyle = c1; ctx.beginPath(); ctx.moveTo(x - R * 0.54, y - R * 0.62); ctx.lineTo(x + R * 0.54, y - R * 0.62); ctx.lineTo(x + R * 0.4, y + R * 0.9); ctx.lineTo(x - R * 0.4, y + R * 0.9); ctx.fill(); disc(x + R * 0.56, y - R * 0.92, R * 0.24, '#f2d13c'); }
  const left = shape === 'bar' ? 0 : w * 0.27, m = (left + w) / 2;
  if (shape === 'bar') { ctx.fillStyle = c1; ctx.fillRect(0, h * 0.68, w, h * 0.32); }
  ctx.fillStyle = ink; shrinkText(ctx, line, m, h * (small ? 0.38 : 0.36), (w - left) * 0.9, h * 0.46);
  if (small) { ctx.fillStyle = shape === 'bar' ? c2 : ink; shrinkText(ctx, small, m, h * (shape === 'bar' ? 0.84 : 0.78), (w - left) * 0.8, h * 0.2); }
}

/** Paint this module's faces (Roadside's atlas): `rule:line|line` black on white (white on blue for a service sign), `warn:line|line` a yellow diamond, `dist:text` the distance to an exit, `ad:n` a billboard. */
export function drawRule(ctx, kind, a, w, h) {
  if (kind === 'ad') { drawAd(ctx, +a, w, h); return true; }
  if (kind !== 'rule' && kind !== 'warn' && kind !== 'dist' && kind !== 'route' && kind !== 'stop') return false;
  const L = a.split('|');
  if (kind === 'stop') { // white on red
    ctx.fillStyle = '#b3141c'; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = '#f4f4f0'; ctx.lineWidth = w * 0.03; ctx.strokeRect(w * 0.05, w * 0.05, w * 0.9, h - w * 0.1);
    ctx.fillStyle = '#f4f4f0'; L.forEach((t, i) => shrinkText(ctx, t, w / 2, h * (0.5 + (i - (L.length - 1) / 2) * 0.3), w * 0.8, h * 0.24));
    return true;
  }
  if (kind === 'route') { // a route marker in plain plates (no shield): the way it runs over its class and number
    const blue = L[0] === 'INTERSTATE', c = blue ? '#173f7f' : '#f2f2ee', t = blue ? '#f4f4f0' : '#111';
    ctx.fillStyle = c; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = t; ctx.lineWidth = w * 0.03; ctx.strokeRect(w * 0.05, w * 0.05, w * 0.9, h - w * 0.1);
    ctx.beginPath(); ctx.moveTo(w * 0.05, h * 0.27); ctx.lineTo(w * 0.95, h * 0.27); ctx.stroke(); ctx.fillStyle = t;
    shrinkText(ctx, L[2], w / 2, h * 0.16, w * 0.78, h * 0.13); shrinkText(ctx, L[0], w / 2, h * 0.37, w * 0.78, h * 0.09); shrinkText(ctx, L[1], w / 2, h * 0.67, w * 0.8, h * 0.4);
    return true;
  }
  if (kind === 'dist') {
    ctx.fillStyle = '#0b6b3c'; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = '#f4f4f0'; ctx.lineWidth = h * 0.03; ctx.strokeRect(h * 0.05, h * 0.05, w - h * 0.1, h * 0.9);
    ctx.fillStyle = '#f4f4f0'; shrinkText(ctx, 'EXIT', w / 2, h * 0.3, w * 0.6, h * 0.24); shrinkText(ctx, a, w / 2, h * 0.67, w * 0.84, h * 0.34);
    return true;
  }
  if (kind === 'warn') {
    ctx.fillStyle = '#f2c200'; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = '#111'; ctx.lineWidth = w * 0.03;
    ctx.beginPath(); ctx.moveTo(w / 2, w * 0.05); ctx.lineTo(w * 0.95, h / 2); ctx.lineTo(w / 2, h * 0.95); ctx.lineTo(w * 0.05, h / 2); ctx.closePath(); ctx.stroke();
    ctx.fillStyle = '#111'; L.forEach((t, i) => shrinkText(ctx, t, w / 2, h * (0.5 + (i - (L.length - 1) / 2) * 0.17), w * (i === 1 || L.length < 3 ? 0.72 : 0.5), h * 0.14));
    return true;
  }
  const blue = w > h * 1.5, m = Math.min(w, h) * 0.05;
  ctx.fillStyle = blue ? '#12418f' : '#f2f2ee'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = blue ? '#f4f4f0' : '#111'; ctx.lineWidth = Math.min(w, h) * 0.03; ctx.strokeRect(m, m, w - 2 * m, h - 2 * m);
  ctx.fillStyle = blue ? '#f4f4f0' : '#111';
  L.forEach((t, i) => shrinkText(ctx, t, w / 2, h * (0.1 + 0.8 * (i + 0.5) / L.length), w * 0.82, h * Math.min(0.26, 0.6 / L.length)));
  return true;
}
