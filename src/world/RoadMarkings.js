// Road markings read from the map (docs/WORLD_STANDARD.md rule 1.6): what each junction's approaches paint and each street
// its own, by a city's marking style (MapWorld `roads.markings`: 'nyc', 'atlanta' or the default), and the GLSL that
// RoadMaterial.js draws them with. Nothing is placed by hand: every mark follows from the roads, their classes, lanes
// and one-way rules and the map's traffic signals, so a new map or a changed one paints itself.
//   junctions  per approach (RoadNetwork R.ints[].a for traffic arriving along the way, .b against it): the turns its
//              lanes may take, from the roads that leave the node and their one-way rules (TrafficSim's lane rules:
//              left from the left lane, right from the right lane, straight on from any); its control, a stop bar
//              where a signal stands within MARKING.signal m or the approach yields to a higher road or meets its equal
//              on a minor street (TrafficSim's stop rule), a yield line of triangles at the end of an unsignalised
//              ramp or slip lane, nothing on the priority road; New York's "don't block the box" hatching at the
//              biggest square signalised junctions of two main streets (`markBoxes`, at most MARKING.boxes).
//   streets    (R.use) a bus lane in the outer lane where the style has them (a one-way main street whose street, by
//              its name, averages MARKING.bus[0] lanes or more; a two-way primary road of MARKING.bus[1] or more) and
//              the crosswalk style (continental bars, New York's ladder, two transverse lines).
// The codes (RoadBuf aRoad4, the ribbon: the next junction's `a`, the previous one's `b`, the road's use):
//   junction = turns (1 left, 2 straight, 4 right) + 8 x control (1 stop bar, 2 yield line) + 32 x (box index + 1)
//   street   = bus lane (1) + 2 x crosswalk (0 continental, 1 ladder, 2 lines); a freeway: 8 x its car pool lanes, from the left
import * as THREE from 'three';
import { RANK, MARKING, SURFACE } from './standard.js';

/** Marking styles by city: crosswalk on main streets (trunk, primary, secondary) and on the rest; bus lanes; box hatching. */
export const MARKING_STYLES = {
  default: { crosswalk: 'continental', minor: 'continental', bus: false, box: false },
  nyc: { crosswalk: 'ladder', minor: 'ladder', bus: true, box: true },
  atlanta: { crosswalk: 'continental', minor: 'lines', bus: false, box: false, hov: true }, // hov: the freeways' car pool lanes (a way's `hov`)
};
const XW = { continental: 0, ladder: 1, lines: 2 };
const MAIN = /^(trunk|primary|secondary)$/;

/** The direction (unit) of way R leaving its vertex i toward i + d. */
const leg = (R, i, d) => { const p = R.pts[i], q = R.pts[i + d], x = q[0] - p[0], z = q[1] - p[1], l = Math.hypot(x, z) || 1; return [x / l, z / l]; };

/**
 * Each junction's marks on the ways meeting there (RoadNetwork.parse, after R.ints): it.a / it.b, the code for traffic
 * arriving along / against the way. nodes: key -> [{ ri, i }] (the flagged vertices); signals: [[x, z]].
 * @returns {{ x: number, z: number, ux: number, uz: number, hu: number, hv: number }[]} the hatched boxes: centre, the
 *   first road's direction, half extents along it and across
 */
export function junctionMarks(roads, nodes, key, signals, style) {
  const C = MARKING.signal, grid = new Map(), cell = (x, z) => `${Math.floor(x / C)},${Math.floor(z / C)}`;
  for (const p of signals || []) { const k = cell(p[0], p[1]); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(p); }
  const signal = (x, z) => {
    for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) for (const p of grid.get(cell(x + i * C, z + k * C)) || []) if (Math.hypot(p[0] - x, p[1] - z) < C) return true;
    return false;
  };
  const T = RANK.tertiary;
  for (const R of roads) for (const it of R.ints) {
    const e = nodes.get(key(R.pts[it.i])), p = R.pts[it.i];
    if (!e) continue;
    const sig = signal(p[0], p[1]);
    const arrive = (dir) => { // traffic reaching the node from vertex i - dir
      const [ix, iz] = leg(R, it.i, -dir).map((v) => -v);
      let turns = 0, other = -1;
      for (const o of e) {
        const Q = roads[o.ri];
        if (Q.st.base === 'service') continue;
        for (const d of [1, -1]) {
          if (o.i + d < 0 || o.i + d >= Q.pts.length) continue;
          const [ox, oz] = leg(Q, o.i, d), a = Math.atan2(ix * oz - iz * ox, ix * ox + iz * oz);
          if (Q !== R && Math.abs(Math.sin(a)) > Math.sin(0.45)) other = Math.max(other, RANK[Q.st.base] ?? 0); // a road crossing it
          if ((d < 0 && Q.st.oneway) || (Q === R && o.i === it.i && d === -dir) || Math.abs(a) > 2.55) continue; // against a one-way, back, a U-turn
          turns |= Math.abs(a) < 0.6 ? 2 : a > 0 ? 4 : 1;
        }
      }
      const rk = RANK[R.st.base] ?? 0;
      const ctl = sig ? 1 : other < 0 ? 0 : R.st.link ? 2 : rk < other || (rk <= T && other <= T) ? 1 : 0;
      return turns + 8 * ctl;
    };
    it.a = it.i > 0 ? arrive(1) : 0;
    it.b = !R.st.oneway && it.i < R.pts.length - 1 ? arrive(-1) : 0;
  }
  return style.box ? hatchBoxes(roads, nodes, key, signal) : [];
}

/**
 * The junctions hatched: two main streets crossing square (each road's ways along one line), signalised, one of them
 * two-way with 4 lanes or more and 7 or more between them; the biggest (lanes times lanes) first.
 */
function hatchBoxes(roads, nodes, key, signal) {
  const cand = [];
  for (const e of nodes.values()) {
    const ways = e.filter((o) => { const R = roads[o.ri]; return !R.bridge && R.st.base !== 'service'; }).map((o) => {
      const R = roads[o.ri], [x, z] = leg(R, o.i, o.i < R.pts.length - 1 ? 1 : -1);
      return { o, R, x, z };
    });
    if (ways.length < 2 || ways.reduce((n, w) => n + (w.o.i > 0) + (w.o.i < w.R.pts.length - 1), 0) < 3) continue; // three arms or more
    const A = ways.filter((w) => Math.abs(w.x * ways[0].x + w.z * ways[0].z) > Math.cos(MARKING.square)), B = ways.filter((w) => !A.includes(w));
    if (!B.length || B.some((w) => Math.abs(w.x * B[0].x + w.z * B[0].z) < Math.cos(MARKING.square)) || Math.abs(A[0].x * B[0].x + A[0].z * B[0].z) > Math.sin(MARKING.square)) continue;
    if (![...A, ...B].every((w) => MAIN.test(w.R.st.base))) continue;
    const lanes = (G) => Math.min(...G.map((w) => w.R.st.lanes)), two = (G) => G.some((w) => !w.R.st.oneway) && lanes(G) >= 4, p = A[0].R.pts[A[0].o.i];
    if (lanes(A) + lanes(B) < 7 || !(two(A) || two(B)) || !signal(p[0], p[1])) continue;
    cand.push({ ways, A, B, p, score: lanes(A) * lanes(B) });
  }
  cand.sort((u, v) => v.score - u.score);
  return cand.slice(0, MARKING.boxes).map((c, n) => {
    for (const w of c.ways) {
      const it = w.R.ints.find((q) => q.i === w.o.i);
      if (it) { it.a += 32 * (n + 1); it.b += 32 * (n + 1); }
    }
    const hw = (G) => Math.min(...G.map((w) => w.R.st.hw)) - 0.3; // inside the narrowest way's paving
    return { x: c.p[0], z: c.p[1], ux: c.A[0].x, uz: c.A[0].z, hu: hw(c.B), hv: hw(c.A) };
  });
}

/** Each road's own marks (R.use; RoadNetwork.parse): its bus lane and crosswalk style, by its street's name. */
export function laneUse(roads, style) {
  const by = new Map(); // a street's name -> [metres, lane-metres, one-way metres]
  for (const R of roads) {
    if (R.st.markings !== 1 || R.bridge || !R.r.n) continue;
    const L = R.pp0.L, g = by.get(R.r.n) || [0, 0, 0];
    g[0] += L; g[1] += L * R.st.lanes; g[2] += R.st.oneway ? L : 0; by.set(R.r.n, g);
  }
  for (const R of roads) {
    const st = R.st;
    R.use = 0;
    if (style.hov && R.r.hov > 0 && st.markings === 2 && st.oneway && !st.link && st.lanes >= R.r.hov + 2) { R.use = 8 * R.r.hov; continue; }
    if (st.markings !== 1 || R.bridge) continue;
    R.use = 2 * (XW[MAIN.test(st.base) ? style.crosswalk : style.minor] || 0);
    const g = style.bus && /^(primary|secondary)$/.test(st.base) && by.get(R.r.n);
    if (g && (st.oneway ? g[2] > 0.6 * g[0] && g[1] >= MARKING.bus[0] * g[0] && st.lanes >= 2 : st.base === 'primary' && g[1] >= MARKING.bus[1] * g[0] && st.lanes >= 4)) R.use += 1;
  }
}

/** The hatched boxes' uniforms (RoadMaterial.js): centre and direction, half extents. */
export function markUniforms() {
  const n = MARKING.boxes, U = { uMkBox: { value: Array.from({ length: n }, () => new THREE.Vector4()) }, uMkBoxS: { value: Array.from({ length: n }, () => new THREE.Vector2()) } };
  return { U, set: (boxes) => boxes.forEach((b, i) => { U.uMkBox.value[i].set(b.x, b.z, b.ux, b.uz); U.uMkBoxS.value[i].set(b.hu, b.hv); }) };
}

/** GLSL: the varyings (both shaders); the vertex shader's attribute and its part (after the road's varyings are set). */
export const MARK_VARYINGS = 'varying vec3 vRoad4; varying vec2 vRoadP;';
export const MARK_VERTEX = ['attribute vec3 aRoad4;', 'vRoad4 = aRoad4; vRoadP = (modelMatrix * vec4(transformed, 1.0)).xz;'];

/** GLSL: the functions (after the road shader's own). */
export const MARK_FUNCS = /* glsl */`
// ---- road markings (RoadMarkings.js)
uniform vec4 uMkBox[${MARKING.boxes}]; uniform vec2 uMkBoxS[${MARKING.boxes}];
// where a crossing's paint lies along an arm past the junction's edge rA: crosswalk x..y (a ladder 4 m wide, else 3 m),
// the stop bar or yield line from z, the lane lines from w (the stop bar, the yield line, or just past the crosswalk)
vec4 rLayout(float rA, float xw, float ctl) {
  float lad = step(0.5, xw) * step(xw, 1.5), cw1 = rA + 4.0 + 0.5 * lad, st0 = cw1 + 1.2;
  return vec4(rA + 1.0 - 0.5 * lad, cw1, st0, ctl < 0.5 ? cw1 + 0.6 : st0 + (ctl < 1.5 ? 0.8 : 0.95));
}
// a triangle with its base on q.y = 0 (half-width w) and its tip at q.y = h; aa: the filter across, along
float rTri(vec2 q, float h, float w, vec2 aa) { return rBand(q.y, 0.0, h, aa.y) * (1.0 - smoothstep(-aa.x, aa.x, abs(q.x) - w * (1.0 - q.y / h))); }
// a lane-use arrow 4 m long (p: metres right of the lane's centre, metres from its tail toward the junction): a shaft,
// a head ahead for straight on (a: 2), an arm and a head to the left (1) and to the right (4)
float rArrow(vec2 p, float a, vec2 aa) {
  float S = mod(floor(a / 2.0), 2.0);
  float c = rBand(p.y, 0.0, S > 0.5 ? 2.65 : 1.95, aa.y) * rBand(p.x, -0.09, 0.09, aa.x);
  if (S > 0.5) c = max(c, rTri(vec2(p.x, p.y - 2.6), 1.4, 0.45, aa));
  if (mod(a, 2.0) > 0.5) c = max(c, max(rBand(p.y, 1.6, 1.95, aa.y) * rBand(-p.x, 0.0, 0.6, aa.x), rTri(vec2(p.y - 1.775, -p.x - 0.55), 0.6, 0.42, aa.yx)));
  if (a > 3.5) c = max(c, max(rBand(p.y, 1.6, 1.95, aa.y) * rBand(p.x, 0.0, 0.6, aa.x), rTri(vec2(p.y - 1.775, p.x - 0.55), 0.6, 0.42, aa.yx)));
  return c;
}
// the arrows in lane k of n arriving at a junction whose roads leave to m (1 left, 2 straight, 4 right): straight on in
// every lane, left in the left lane, right in the right lane; with no way straight on the lanes split between the turns;
// none where a single lane may go every way. Two, 3.5 and 27.5 m before the lane lines end (t)
float rTurnArrows(float t, float x, float k, float n, float m, vec2 aa) {
  float L = mod(m, 2.0), S = mod(floor(m / 2.0), 2.0), R = floor(m / 4.0);
  float y = t < 15.0 ? 7.5 - t : 31.5 - t;
  if (L + R < 0.5 || (n < 1.5 && S > 0.5) || y < -0.1 || y > 4.1) return 0.0;
  float a = S > 0.5 ? 2.0 + L * step(k, 0.5) + 4.0 * R * step(n - 1.5, k) : L * R > 0.5 ? (n < 1.5 ? 5.0 : k < n * 0.5 ? 1.0 : 4.0) : L + 4.0 * R;
  return rArrow(vec2(x, y), a, aa);
}
// the crossing on this arm: the crosswalk in the street's style (xw 0: continental bars on 1.2 m centres, 1: New York's
// ladder, the bars between two side lines, 2: two transverse lines), then on the lanes arriving (inL) a stop bar (ctl 1)
// or a yield line of triangles pointing at the driver (2); lat: the coordinate across the lanes
float rCrossing(float dI, float ac, float lat, float hw, float xw, vec4 L, float ctl, float inL, vec2 aa) {
  float on = step(abs(ac), hw - 0.3);
  float bars = rBand(fract(ac / 1.2 + 0.25), 0.0, 0.5, aa.x / 1.2) * rBand(dI, L.x, L.y, aa.y) * on;
  float sides = max(rBand(dI, L.x, L.x + 0.3, aa.y), rBand(dI, L.y - 0.3, L.y, aa.y)) * on;
  float c = xw < 0.5 ? bars : xw < 1.5 ? max(bars, sides) : sides;
  if (ctl > 0.5 && ctl < 1.5) c = max(c, rBand(dI, L.z, L.z + 0.45, aa.y) * inL);
  if (ctl > 1.5) c = max(c, rTri(vec2((fract(lat / 0.9) - 0.5) * 0.9, dI - L.z), 0.6, 0.3, aa) * inL);
  return c;
}
`;

/**
 * GLSL: this fragment's marks (in the road block, after fw / fwx): the nearer junction's code for this side of the
 * road and the road's own, the crossing's layout, New York's hatching (rHatch, mixed in after the paint and its patches,
 * from world-space terms only, so every ribbon sharing the junction box draws the same).
 */
export const MARK_DECODE = /* glsl */`
  float mkC = floor((sideN > 0.0 ? vRoad4.x : vRoad4.y) + 0.5), mkU = floor(vRoad4.z + 0.5), mkHov = floor(mkU / 8.0);
  mkU -= 8.0 * mkHov;
  float mkIn = ow > 0.5 ? step(0.0, sideN) : step(0.0, ac * sideN);       // this side of the road arrives at it
  float mkCtl = mod(floor(mkC / 8.0), 4.0), mkXw = floor(mkU / 2.0), mkBus = mod(mkU, 2.0);
  vec4 mkL = rLayout(rA, mkXw, mkCtl);
  float rHatch = 0.0;
  if (mkC > 31.5 && mode > 0.5 && mode < 1.5) { // "don't block the box": diagonals 0.3 m wide, 2.4 m apart, in a border
    int bi = min(int(floor(mkC / 32.0)) - 1, ${MARKING.boxes - 1});
    vec2 bd = vRoadP - uMkBox[bi].xy, bq = vec2(dot(bd, uMkBox[bi].zw), dot(bd, vec2(-uMkBox[bi].w, uMkBox[bi].z)));
    vec2 gi = uMkBoxS[bi] - abs(bq), fq = fwidth(bq) * 0.5;      // metres inside the box's edges
    if (min(gi.x, gi.y) > -0.3) {
      float d1 = (bq.x + bq.y) * 0.7071, d2 = (bq.x - bq.y) * 0.7071, f1 = (fq.x + fq.y) * 0.7071;
      float hatch = max(rThin((fract(d1 / 2.4) - 0.5) * 2.4, 0.15, f1), rThin((fract(d2 / 2.4) - 0.5) * 2.4, 0.15, f1)) * step(0.0, min(gi.x, gi.y));
      float edge = max(rThin(gi.x, 0.15, fq.x) * step(-0.15, gi.y), rThin(gi.y, 0.15, fq.y) * step(-0.15, gi.x));
      rHatch = max(hatch, edge) * (0.75 + 0.2 * rN1(bq.x * 0.41 + bq.y * 0.13, float(bi)));
    }
  }
`;

/**
 * GLSL: a bus lane (in the street paint, after the lane lines' dividers): the outer lane red from past the crosswalk to
 * 12 m before the lane lines end (where turning traffic crosses it), worn in the tyre paths; its line 20 cm wide and
 * solid, dashed where the red stops.
 */
export const MARK_LANES = /* glsl */`
    if (mkBus > 0.5 && nL > 1.5 && mode < 1.5) {
      float bx = lx - (nL - 1.0) * lw, past = hasI > 0.5 ? smoothstep(mkL.y + 0.8, mkL.y + 1.2, dI) : 1.0;
      float turnZ = mkIn * hasI * (1.0 - smoothstep(mkL.w + 11.9, mkL.w + 12.1, dI));
      float red = rBand(bx, 0.12, lw - 0.1, aaA) * past * (1.0 - turnZ) * step(ad, ch);
      float tyre = 1.0 - smoothstep(0.14, 0.45, abs(abs(bx - 0.5 * lw) - 0.8));
      vec3 rc = vec3(0.29, 0.05, 0.035) * clamp(dot(diffuseColor.rgb, vec3(0.333)) / 0.07, 0.6, 1.4);
      diffuseColor.rgb = mix(diffuseColor.rgb, rc, red * (0.9 - 0.45 * tyre * (0.5 + 0.5 * rN1(s * 0.31, 8.0))));
      rRough *= 1.0 - 0.12 * red;
      divider = max(divider, rLine(bx, 0.1, aaA) * past * mix(1.0, rBand(fract(s / 3.6), 0.0, 0.25, aaS / 3.6), turnZ));
    }
`;

/**
 * GLSL: the crossing's paint (replaces the street's crosswalk and stop line): crosswalk, stop bar or yield line, the
 * turn arrows; the transverse paint and the arrows lose most where the tyres run.
 */
export const MARK_CROSSING = /* glsl */`
      float inL = mkIn * step(ad, ch - 0.15) * (ow > 0.5 ? 1.0 : smoothstep(0.2, 0.24, ad));
      float ka = clamp(floor(lx / lw), 0.0, nL - 1.0), fL = (fract(lx / lw) - 0.5) * lw;
      float tyre = (1.0 - smoothstep(0.12, 0.42, abs(abs(fL) - 0.8))) * step(ad, ch);
      float mc = max(rCrossing(dI, ac, lx, hw, mkXw, mkL, mkCtl * mkIn, inL, vec2(aaA, aaS)),
                     rTurnArrows(dI - mkL.w, lx - (ka + 0.5) * lw, ka, nL, mod(mkC, 8.0) * inL, vec2(fwx * 0.6 + 0.002, aaS)));
      white = max(white, mc * (1.0 - tyre * (0.3 + 0.45 * rN1(s * 1.7 + lx * 0.9, 4.0))));
`;

/**
 * GLSL: the surface's own detail (detail tier, in the street and freeway surface after the road's detail; never in a
 * junction box): cast-iron covers in the lanes (a valve box or a manhole with a square of newer patch around it, one
 * 13 m cell per lane in five), a trench cut across the road now and then (one side or both, a fresh dark band with
 * sealed edges), and tar-sealed cracks wandering along a lane in stretches (3 to 5 cm: they read to 50 m).
 */
export const MARK_SURFACE = /* glsl */`
#ifdef ROAD_DETAIL
    if (conc < 0.5 && box > 0.0) {
      vec2 cc = vec2(floor(s / 13.0), lane);
      float hc = rHash(cc + vec2(hw * 0.31, 17.0)), aaC = max(fw, fwx) * 0.7 + 0.003;
#ifndef ROAD_RELIEF
      if (hc < 0.2 && inLanes > 0.5) { // (with the relief the covers are placed pieces: RoadPieces.js)
        float man = step(hc, 0.07), rr = man > 0.5 ? 0.38 : 0.16;
        vec2 cp = vec2((cc.x + 0.2 + 0.6 * rHash(cc + 3.7)) * 13.0, (floor(lx / lw) + 0.5 + (rHash(cc + 9.1) - 0.5) * 0.6) * lw);
        vec2 dc = vec2(s - cp.x, lx - cp.y);
        float d = length(dc), lid = (1.0 - smoothstep(rr - aaC, rr + aaC, d)) * box;
        float sq = man * box * (1.0 - smoothstep(rr + 0.28 - aaC, rr + 0.28 + aaC, max(abs(dc.x), abs(dc.y))));
        float rim = lid * smoothstep(rr - 0.06 - aaC, rr - 0.04, d);
        float grid = (1.0 - smoothstep(0.03, 0.08, fw)) * step(0.5, fract(dc.x * 9.0)) * step(0.5, fract(dc.y * 9.0));
        diffuseColor.rgb *= 1.0 - 0.25 * (sq - sq * lid);                                   // newer patch around a manhole
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.047, 0.042) * (1.0 + 0.8 * rim + 0.25 * grid), lid);
        rMetal = max(rMetal, 0.35 * lid); rRough *= 1.0 - 0.35 * lid - 0.2 * rim;
        rH += lid * (1.2 * grid - 1.0 * (1.0 - smoothstep(rr - 0.03, rr, d))) - 0.8 * sq;
      }
#endif
      float tcI = floor(s / 50.0), ht = rHash(vec2(tcI, hw * 0.53 + 29.0));
      if (ht < 0.2) {
        float t0 = (tcI + 0.15 + 0.7 * rHash(vec2(tcI, 31.0))) * 50.0, tw = 0.8 + 0.6 * rHash(vec2(tcI, 37.0)), hs2 = rHash(vec2(tcI, 41.0));
        float u = s - t0 + 0.04 * (rHash(vec2(tcI, 43.0)) - 0.5) * ac;                    // not quite square to the road
        float inT = rBand(u, 0.0, tw, aaS) * (hs2 < 0.4 ? step(ac, 0.3) : hs2 < 0.8 ? step(-0.3, ac) : 1.0) * step(ad, hw - 0.1) * box;
        float seam = inT * (1.0 - rBand(u, 0.05, tw - 0.05, aaS));
        diffuseColor.rgb *= 1.0 - inT * (0.18 + 0.12 * rHash(vec2(tcI, 47.0)));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.015), 0.6 * seam);
        rRough *= 1.0 - 0.15 * inT - 0.3 * seam;
#ifdef ROAD_RELIEF
        rH += ${SURFACE.lip.cut.toFixed(1)} * inT * rBand(u, 0.0, tw, max(aaS, 0.02)); // the cut has sunk (RoadRelief.js)
#endif
      }
      vec2 sc = vec2(floor(s / 25.0), lane);
      if (inLanes > 0.5 && rHash(sc + vec2(hw * 0.7, 53.0)) < 0.3) {
        float n = rN1(s * 0.15, sc.y + 61.0), y = (floor(lx / lw) + 0.25 + 0.5 * n) * lw + 0.12 * sin(s * 0.9 + n * 7.0) + 0.04 * sin(s * 4.3 + n * 13.0);
        float run = smoothstep(0.15, 0.3, fract(rN1(s * 0.08, sc.y + 67.0) * 3.0)) * rBand(s - sc.x * 25.0, 1.0, 24.0, aaS);
        float tar = rThin(lx - y, 0.015 + 0.01 * n, fwx * 0.5) * run * box;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.014), 0.7 * tar);
        rRough *= 1.0 - 0.15 * tar; rH += 0.1 * tar;                                   // a little glossier, barely raised
      }
    }
#endif
`;

/** GLSL: after the paint and the patches that age it, the hatching in the paint's own colour. */
export const MARK_AFTER = 'diffuseColor.rgb = mix(diffuseColor.rgb, rPaintCol, rHatch); rPaint = max(rPaint, rHatch); rH += 0.5 * rHatch;';
