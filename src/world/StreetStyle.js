// Street style: city presets for the road and sidewalk surface of a MapWorld (opt-in `street` option). One preset
// object drives three things:
//   road      (RoadNetwork.createRoadMaterial): asphalt tone at 0.7 / 4 / 18 / 70 m (resurfacing ages), a crack
//             network partly tar-sealed, alligator cracking in tired patches, construction joints beside the lane
//             lines, transverse cracks, oil drips before stop lines and under parked cars, polished wheel tracks, a
//             grime band (or a concrete gutter pan with joints) along the kerb with grit and litter, chipped / eroded
//             / dirty paint, crosswalks drawn the way OSM maps them (continental, ladder, lines, dashes, a paved
//             surface, none) where the network baked crossings. Desktop also breaks the photo asphalt's tiling
//             (two offset reads picked by a low-frequency field, Quilez "technique 3").
//   sidewalk  (MapWorld._makeConcreteMaterial, per-vertex `aSt` from RoadNetwork): street-aligned concrete flags
//             (scored joints, per-flag tone, replaced, cracked and settled flags) or pavers, an optional band at the
//             back of the kerb (brick, granite setts, dark pavers), kerb stones / curb sections with joints, a
//             grimy kerb foot, broom-finished ramps, dark inlet throats.
//   geometry  (RoadNetwork): a kerb profile (battered face, rounded arris), curb-opening inlet throats before the
//             corners, kerb ramps and tactile pads where OSM has crossings and tactile paving.
// Relief (cracks, seals, joints, grooves, tilted flags) is a derivative bump on the shading normal; the G-buffer
// normal and roughness are rewritten after it (SSR / AO see the same street).
//
//   resolveStreetStyle('atlanta' | 'miami' | 'nyc' | 'default' | { preset, lite, ...overrides } | false) -> style | null
//   style = { name, lite, road: {...}, walk: {...}, kerb: {...}, crossing: {...}, tactile: {...} } (see STREET_PRESETS)
//   streetRoadUniforms(style), streetWalkUniforms(style)  the uniform objects (shared; mutate .value to tune live)
//   STREET_GLSL = { common, road, walk, crosswalk, noTile }  the shader text (RoadNetwork / MapWorld insert it)
//   KIND = { OTHER, WALK, CORNER, KERB, FACE, RAMP, THROAT, BACK }  aSt.x codes of the sidewalk geometry
//   createTactileNormalMap()  truncated-dome normal map (8 x 8 domes per 0.5 m tile), or null without a DOM
// `lite` (phones): no alligator cracking, no litter, cheaper crack lines, no anti-tiling, simpler flags.
import * as THREE from 'three';

/** aSt.x: what a sidewalk vertex belongs to (0 = other concrete: decks, piers, plazas, paths keep their old look). */
export const KIND = Object.freeze({ OTHER: 0, WALK: 1, CORNER: 2, KERB: 3, FACE: 4, RAMP: 5, THROAT: 6, BACK: 7 });

/** Crosswalk style codes (city.json `crossings` [x, z, m, t] and the road shader). */
export const CROSSWALK = Object.freeze({ DEFAULT: 0, NONE: 1, ZEBRA: 2, LADDER: 3, LINES: 4, DASHES: 5, SURFACE: 6, SKEWED: 7 });
const XW_NAMES = { default: 0, none: 1, zebra: 2, continental: 2, ladder: 3, lines: 4, dashes: 5, surface: 6, skewed: 7 };
/** A crosswalk style name or code -> code. */
export const crosswalkCode = (v) => (typeof v === 'number' ? v : XW_NAMES[v] ?? 2);

const BASE = {
  road: {
    age: 1,            // contrast between resurfaced (black) and old (grey) asphalt
    tone: 1,           // overall asphalt albedo multiplier
    crack: 0.5,        // crack-network density (0..1)
    seal: 0.5,         // share of the crack network overbanded with tar
    gator: 0.5,        // alligator cracking in the most tired patches (0 = none)
    joint: 1,          // longitudinal construction joints beside the lane lines
    trans: 1,          // transverse cracks
    oil: 1,            // oil drips before stop lines, stains in parking lanes
    grime: 1,          // grime band along the kerb
    litter: 1,         // grit and litter caught in the gutter
    paintWear: 1,      // chips, cracks through, erosion in the tyre tracks
    paintWhite: [0.62, 0.61, 0.58], paintYellow: [0.62, 0.45, 0.12],
    gutter: 0,         // concrete gutter pan width (m) inside the kerb line; 0 = asphalt to the kerb
    gutterJoint: 3,    // m between gutter-pan joints
    gutterColor: [0.36, 0.35, 0.33],
  },
  walk: {
    pattern: 'flags',  // 'flags' (scored concrete, street-aligned) | 'pavers' (the photo pavers, street-aligned)
    flag: [1.524, 1.524], // flag size along / across the street (m)
    tint: [1, 1, 1],   // multiplier on the paving
    desat: 0,          // 0..1: the photo paving's colour taken out (grey concrete) before the tint
    toneVar: 1,        // per-flag / large-scale tone variation
    replaced: 0.07, cracked: 0.1, settled: 0.2,
    band: null,        // { from, width, kind: 'brick' | 'setts' | 'pavers', color } from the kerb face (m)
  },
  kerb: {
    profile: 'concrete', // 'concrete' | 'granite' | false (the old box kerb)
    top: 0.16,         // kerb top width (m)
    batter: 0.025,     // the face leans back this much over its height (m)
    arris: 0.03,       // arris radius (m)
    joint: 3,          // m between joints (granite stones: the mean length)
    jitter: 0,         // stone length variation (0..0.9 of joint)
    color: [0.92, 0.9, 0.86],
    throats: 0.6,      // share of corners with a curb-opening inlet throat (0 = none)
  },
  crossing: {
    style: 'zebra',    // the style of a marked crossing whose markings OSM does not give
    unmapped: 'signals', // a junction arm without an OSM crossing when the map has them: 'none' | 'signals' (a
                       // marked crossing at signalised junctions, none elsewhere) | 'all'
    surfaceColor: [0.36, 0.13, 0.08],
  },
  tactile: { color: [0.62, 0.42, 0.3] },
};

/** City presets (merged over BASE). Values not sourced are tuned by eye; see docs. */
export const STREET_PRESETS = {
  default: {},
  // downtown Atlanta: concrete curb and gutter, concrete sidewalks scored in 5 ft squares with a brick band at the back
  // of the curb (SPI-1 narrow sidewalks), mostly ladder crosswalks (OSM: ladder 386, zebra 98), red-brown domes
  atlanta: {
    road: { tone: 1.05, crack: 0.55, seal: 0.55, paintWear: 0.75, gutter: 0.6, gutterJoint: 3.0, gutterColor: [0.34, 0.33, 0.31] },
    walk: { pattern: 'flags', flag: [1.524, 1.524], tint: [0.98, 0.98, 0.97], desat: 0.7, band: { from: 0, width: 0.61, kind: 'brick', color: [0.42, 0.17, 0.1] } },
    kerb: { profile: 'concrete', top: 0.15, joint: 3.0, color: [0.95, 0.93, 0.88] },
    crossing: { style: 'ladder', unmapped: 'signals' },
    tactile: { color: [0.55, 0.2, 0.12] },
  },
  // Miami Beach: FDOT curb and gutter (Type F: the 2 ft gutter is an assumption), concrete pavers in running bond with
  // a dark soldier band at the kerb, continental crosswalks, yellow domes
  miami: {
    road: { tone: 1.0, crack: 0.4, seal: 0.35, gator: 0.3, litter: 0.6, gutter: 0.6, gutterJoint: 3.0, gutterColor: [0.38, 0.37, 0.35] },
    walk: { pattern: 'pavers', tint: [1.12, 1.04, 0.95], band: { from: 0, width: 0.3, kind: 'pavers', color: [0.3, 0.29, 0.28] } },
    kerb: { profile: 'concrete', top: 0.15, joint: 3.0, color: [1.0, 0.98, 0.94] },
    crossing: { style: 'zebra', unmapped: 'signals' },
    tactile: { color: [0.85, 0.62, 0.12] },
  },
  // New York: granite kerb stones (5-8 in top, battered lip, rounded edge; joints every 1.2-2.4 m), 5 ft flags,
  // asphalt to the kerb with a grime band, continental crosswalks, cast-iron red-brown domes
  nyc: {
    road: { crack: 0.6, seal: 0.6, gator: 0.6 },
    walk: { pattern: 'flags', flag: [1.524, 1.524], tint: [0.8, 0.8, 0.8], desat: 0.8 },
    kerb: { profile: 'granite', top: 0.17, batter: 0.03, arris: 0.025, joint: 1.8, jitter: 0.6, color: [0.62, 0.62, 0.63], throats: 0.5 },
    crossing: { style: 'zebra', unmapped: 'signals' },
  },
};

const merge = (a, b) => {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return b === undefined ? a : b;
  const o = { ...(a && typeof a === 'object' && !Array.isArray(a) ? a : {}) };
  for (const k of Object.keys(b)) o[k] = merge(o[k], b[k]);
  return o;
};

/**
 * A street style from the MapWorld option: a preset name, { preset, lite, road, walk, kerb, crossing, tactile }
 * overrides, or false / null (off). Unknown preset names fall back to 'default'.
 */
export function resolveStreetStyle(opt) {
  if (!opt) return null;
  const o = typeof opt === 'string' ? { preset: opt } : opt;
  const name = STREET_PRESETS[o.preset] ? o.preset : 'default';
  let s = merge(BASE, STREET_PRESETS[name]);
  s = merge(s, { road: o.road, walk: o.walk, kerb: o.kerb, crossing: o.crossing, tactile: o.tactile });
  s.name = name; s.lite = !!o.lite;
  if (s.walk.band === undefined) s.walk.band = null;
  return s;
}

const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
/** Uniforms of the road block (one object per style: tuning .value changes every road of the world). */
export function streetRoadUniforms(st) {
  const r = st.road, c = st.crossing;
  return {
    uSR0: { value: new THREE.Vector4(r.age, r.crack, r.seal, r.gator) },
    uSR1: { value: new THREE.Vector4(r.joint, r.trans, r.oil, r.grime) },
    uSR2: { value: new THREE.Vector4(r.litter, r.paintWear, r.gutter, Math.max(0.5, r.gutterJoint)) },
    uSR3: { value: new THREE.Vector4(r.tone, 1, 0, 0) },
    uSPW: { value: v3(r.paintWhite) }, uSPY: { value: v3(r.paintYellow) },
    uSGC: { value: v3(r.gutterColor) }, uSXC: { value: v3(c.surfaceColor) },
  };
}
/** Uniforms of the sidewalk block. */
export function streetWalkUniforms(st) {
  const w = st.walk, k = st.kerb, b = w.band;
  const bandKind = !b ? 0 : b.kind === 'setts' ? 2 : b.kind === 'pavers' ? 3 : 1;
  return {
    uSW0: { value: new THREE.Vector4(w.flag[0], w.flag[1], w.replaced, w.cracked) },
    uSW1: { value: new THREE.Vector4(b ? b.from : 0, b ? b.width : 0, bandKind, w.pattern === 'pavers' ? 1 : 0) },
    uSW2: { value: new THREE.Vector4(w.settled, w.toneVar, w.desat || 0, 0) },
    uSWT: { value: v3(w.tint) }, uSBT: { value: v3(b && b.color ? b.color : [0.42, 0.17, 0.1]) },
    uSK: { value: new THREE.Vector4(Math.max(0.3, k.joint), k.jitter || 0, k.profile === 'granite' ? 1 : 0, 0) },
    uSKC: { value: v3(k.color) },
  };
}

// ------------------------------------------------------------------------------------------------ GLSL
const COMMON = /* glsl */`
varying vec3 vStP;
float sHash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); } // small multipliers: stable at city-scale coordinates
vec2 sHash2(vec2 p) { return vec2(sHash(p), sHash(p + 19.19)); }
float sNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(sHash(i), sHash(i + vec2(1.0, 0.0)), f.x), mix(sHash(i + vec2(0.0, 1.0)), sHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
// distance to the nearest Voronoi edge (F2 - F1 approximation) and the cell id
vec3 sVoronoi(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  float d1 = 8.0, d2 = 8.0; vec2 id = vec2(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)), o = sHash2(i + g) * 0.8 + 0.1;
    float d = length(g + o - f);
    if (d < d1) { d2 = d1; d1 = d; id = i + g; } else if (d < d2) d2 = d;
  }
  return vec3(d2 - d1, id);
}
// three's perturbNormalArb under its own name: dHdxy = screen-space height derivatives
vec3 sBump(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDir) {
  vec3 vSigmaX = normalize(dFdx(surf_pos.xyz)), vSigmaY = normalize(dFdy(surf_pos.xyz)), vN = surf_norm;
  vec3 R1 = cross(vSigmaY, vN), R2 = cross(vN, vSigmaX);
  float fDet = dot(vSigmaX, R1) * faceDir;
  vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2);
  return normalize(abs(fDet) * surf_norm - vGrad);
}
float sH = 0.0, sRough = 1.0; vec2 sTilt = vec2(0.0);
`;

// Desktop: the photo asphalt read twice at offsets picked by a low-frequency world-space index (Quilez, "texture
// repetition", technique 3), blended where the index steps. Replaces map_fragment of the road material.
const NO_TILE = /* glsl */`
#ifdef USE_MAP
{
  float sTk = sNoise(vStP.xz * 0.09) * 8.0, sTi = floor(sTk), sTf = fract(sTk);
  vec2 sTo0 = sin(vec2(3.0, 7.0) * sTi), sTo1 = sin(vec2(3.0, 7.0) * (sTi + 1.0));
  vec2 sTdx = dFdx(vMapUv), sTdy = dFdy(vMapUv);
  vec4 sTa = textureGrad(map, vMapUv + sTo0, sTdx, sTdy), sTb = textureGrad(map, vMapUv + sTo1, sTdx, sTdy);
  diffuseColor *= mix(sTa, sTb, smoothstep(0.2, 0.8, sTf - 0.1 * dot(sTa.rgb - sTb.rgb, vec3(1.0))));
}
#endif
`;

// The crosswalk by style. Replaces the road shader's continental crosswalk when a style is on. In scope: dI (m from
// the nearer junction), dP / dN, rA, rI, hasI, ad, ac, hw, ch, ow, sideN, aaA, aaS, white; vXs = (style, centre) of
// the previous / next arm (RoadNetwork packs them in aRoad2.w); sCw0..sSt1 the crosswalk / stop-line band.
const CROSSWALK_GLSL = /* glsl */`
    {
      float cwS = sXsty;
      float cwOn = (hasI > 0.5 || cwS > 1.5) ? step(1.5, cwS) : 0.0;   // 1 = none; 0 on a junction arm = inside a junction
      float inW = step(ad, hw - max(0.3, uSR2.z + 0.05));                 // bars stop short of the gutter
      float band = rBand(dI, cw0, cw1, aaS) * inW * cwOn;
      float bars = rBand(fract(ac / 1.2 + 0.25), 0.0, 0.5, aaA / 1.2);  // 0.6 m bars on 1.2 m centres
      float edges = (rBand(dI, cw0, cw0 + 0.3, aaS) + rBand(dI, cw1 - 0.3, cw1, aaS)) * inW * cwOn;
      float dash = rBand(fract(ac / 1.0), 0.0, 0.55, aaA);
      float cw = 0.0;
      if (cwS < 2.5) cw = band * bars;                                        // continental
      else if (cwS < 3.5 || cwS > 6.5) cw = max(band * bars * rBand(dI, cw0 + 0.3, cw1 - 0.3, aaS), edges); // ladder
      else if (cwS < 4.5) cw = edges;                                         // two transverse lines
      else if (cwS < 5.5) cw = edges * dash;                                  // dashed lines
      else { cw = edges; sXsurf = band * (1.0 - edges); }                     // coloured paving between lines
      white = max(white, cw);
      sXzone = max(band, edges);
      // stop line 1.2 m before the crosswalk, approach lanes only (one-way: only before the next junction); none
      // inside a composite junction
      if (rI > 0.0 && cwS > 0.5) {
        float side = ow > 0.5 ? step(0.0, sideN) : step(0.0, ac * sideN) * smoothstep(0.2, 0.24, ad);
        white = max(white, rBand(dI, st0, st1, aaS) * side * step(ad, ch - 0.15));
      }
      paintWear *= 1.0 - rBand(dI, cw0 - 0.5, st1 + 0.5, aaS) * 0.6;
    }
`;

const ROAD = /* glsl */`
{ // ---- street surface (StreetStyle.js)
  vec2 P = vStP.xz;
  float n1 = sNoise(P * 1.43), n2 = sNoise(P * 0.27 + 7.1), n3 = sNoise(P * 0.057 + 3.3), n4 = sNoise(P * 0.0143 + 9.2);
  // ages of asphalt: large resurfaced areas (blacker, finer) next to old grey wearing course
  float age = smoothstep(0.35, 0.7, n4 * 0.7 + n3 * 0.3);
  vec3 c = diffuseColor.rgb;
  c *= mix(1.0 - 0.28 * uSR0.x, 1.0 + 0.12 * uSR0.x, age) * (0.84 + 0.2 * n3 + 0.1 * n2 + 0.06 * n1) * uSR3.x;
  c = mix(c, vec3(dot(c, vec3(0.333))), 0.35 * age * uSR0.x);
  // cracks: long meandering ones (iso-lines of a warped noise field) in cracked zones, a share of them overbanded
  // with tar (black, glossy, a hair raised); alligator cracking (Voronoi edges, 0.3 m cells) in a few tired patches
  float longZone = smoothstep(0.3, 0.55, sNoise(P * 0.045 + 5.0) * 0.7 + age * 0.3 + (uSR0.y - 0.5) * 0.5);
  float crack = 0.0, seal = 0.0;
  if (longZone > 0.0) {
    vec2 wp = vec2(n2, n1) * 0.55;
    float cf = sNoise(P * 0.21 + wp) * 0.75 + sNoise(P * 0.9 + 3.0) * 0.25;
#ifdef STREET_LITE
    float cw = abs(cf - 0.5) / 0.22;                                   // the field's typical slope (per m) instead of its own
#else
    // distance to the iso-line in metres (value / gradient, the gradient by finite differences, the warp held)
    float cfx = sNoise((P + vec2(0.05, 0.0)) * 0.21 + wp) * 0.75 + sNoise((P + vec2(0.05, 0.0)) * 0.9 + 3.0) * 0.25;
    float cfz = sNoise((P + vec2(0.0, 0.05)) * 0.21 + wp) * 0.75 + sNoise((P + vec2(0.0, 0.05)) * 0.9 + 3.0) * 0.25;
    float cw = abs(cf - 0.5) / max(length(vec2(cfx - cf, cfz - cf)) * 20.0, 0.12);
#endif
    float sealZone = step(1.0 - uSR0.z, sNoise(P * 0.03 + 11.0));
    crack = (1.0 - smoothstep(0.008, 0.022, cw)) * longZone * (1.0 - sealZone);
    seal = (1.0 - smoothstep(0.03, 0.055, cw)) * longZone * sealZone;
  }
#ifndef STREET_LITE
  float gator = smoothstep(0.74, 0.82, n3 * 0.5 + age * 0.35 + n2 * 0.25 + (uSR0.w - 0.5) * 0.12 + rTrack * 0.06) * step(0.01, uSR0.w);
  if (gator > 0.0) {
    vec2 gq = P * 3.2 + (vec2(sNoise(P * 1.3 + 2.0), sNoise(P * 1.3 + 9.0)) - 0.5) * 1.6;
    vec3 vo = sVoronoi(gq);
    float run = smoothstep(0.3, 0.45, sNoise(P * 2.3 + 4.0));
    crack = max(crack, (1.0 - smoothstep(0.02, 0.06, vo.x + (sNoise(P * 9.0) - 0.5) * 0.04)) * gator * run * step(0.2, sHash(vo.yz)) * 0.8);
  }
#endif
  // longitudinal joint just beside the lane lines, transverse cracks every few metres (ribbon coordinates: not in
  // the junction box, which several ribbons share)
  float joint = 0.0, trans = 0.0;
  if (hw > 0.5) {
    float kk = floor(lx / lw + 0.5);
    float dj = lx - kk * lw - 0.22 + (sNoise(vec2(s * 0.3, kk)) - 0.5) * 0.08;
    joint = (kk >= 1.0 && kk < nL - 0.5 ? 1.0 : 0.0) * (1.0 - smoothstep(0.015, 0.05, abs(dj))) * step(0.35, sNoise(vec2(s * 0.05, kk * 3.1))) * box * uSR1.x;
    float cs = floor(s / 7.0), ts = cs * 7.0 + 1.0 + sHash(vec2(cs, hw)) * 5.0 + (sNoise(vec2(ac * 0.7, cs)) - 0.5) * 0.6;
    trans = (1.0 - smoothstep(0.01, 0.03, abs(s - ts))) * step(0.55, sHash(vec2(cs, 3.7 + hw))) * step(abs(ac), hw - 0.3) * box * uSR1.y;
  }
  seal = max(seal, joint);
  crack = max(crack, trans);
  c = mix(c, vec3(0.018, 0.018, 0.019), clamp(seal * 0.75, 0.0, 1.0));   // tar
  c *= 1.0 - 0.75 * crack;
  // oil: drips down the lane centres before a stop line, spots under parked cars
  float stopZone = hasI * (1.0 - smoothstep(4.0, 26.0, dI - rA)) * smoothstep(1.0, 4.0, dI - rA);
  float fl = (fract(lx / lw) - 0.5) * lw;
  float blot = 0.0;
  if (stopZone > 0.0) blot = smoothstep(0.45, 0.8, sNoise(P * 0.9 + 1.7) * 0.6 + sNoise(P * 3.1) * 0.4);
  float oil = stopZone * (1.0 - smoothstep(0.15, 0.6, abs(fl))) * (0.4 + 0.6 * blot) * step(ad, ch);
  if (pw > 0.1) {
    float pc = floor(s / 6.2), ps = s - pc * 6.2 - 3.1 + (sHash(vec2(pc, 2.0)) - 0.5) * 2.0;
    float pd = length(vec2(ps / 1.1, (ad - (hw - pw * 0.5)) / 0.55));
    oil = max(oil, (1.0 - smoothstep(0.3, 1.0, pd + (n1 - 0.5) * 0.5)) * step(ch, ad) * step(0.3, sHash(vec2(pc, 5.0 + sign(ac)))) * 0.8 * box);
  }
  oil *= uSR1.z;
  c *= 1.0 - 0.45 * oil;
  // polished wheel tracks
  c *= 1.0 - 0.1 * rTrack;
  // the kerb side: a concrete gutter pan (joints, a dark seam at its lip, grime toward the kerb) or a grime band on
  // the asphalt; grit and litter caught along the kerb. Only where the road has a kerb, never across a junction box.
  float gw = uSR2.z * sKerb;
  float gpan = 0.0, gutSeam = 0.0, gutJ = 0.0;
  if (gw > 0.05) {
    gpan = smoothstep(hw - gw - aaA, hw - gw + aaA, ad) * box;
    gutSeam = rBand(ad, hw - gw - 0.025, hw - gw + 0.012, aaA) * box;
    float gj = abs(fract(s / uSR2.w + 0.5) - 0.5) * uSR2.w;
    gutJ = (1.0 - smoothstep(0.004, 0.012 + aaS, gj)) * gpan;
    float glum = dot(diffuseColor.rgb, vec3(0.333));
    vec3 gc = uSGC * (0.8 + 1.6 * glum) * (0.86 + 0.2 * n1 + 0.14 * n3) * (0.92 + 0.16 * sHash(vec2(floor(s / uSR2.w), hw)));
    gc *= 1.0 - 0.38 * smoothstep(hw - gw * 0.6, hw - 0.02, ad) * (0.6 + 0.4 * n2) * uSR1.w;   // grime toward the kerb
    c = mix(c, gc, gpan);
    c *= (1.0 - 0.55 * gutJ) * (1.0 - 0.6 * gutSeam);
    crack *= 1.0 - gpan; seal *= 1.0 - gpan;
  }
  float gut = hw > 0.5 ? smoothstep(hw - 0.55, hw - 0.08, ad) * box * sKerb : 0.0;
  c *= 1.0 - 0.38 * gut * uSR1.w * (1.0 - gpan);
  float grit = 0.0, scrap = 0.0; vec3 scrapCol = vec3(0.0);
#ifndef STREET_LITE
  grit = step(0.82, sHash(floor(P * 34.0))) * gut * uSR2.x;
  c = mix(c, vec3(0.09, 0.075, 0.055), grit * 0.6);
  if (gut * uSR2.x > 0.05) {
    vec2 lq = vec2(s, ad) / 0.25, li = floor(lq), lf = fract(lq) - 0.5;
    float lh = sHash(li + hw * 3.1);
    if (lh < 0.16 * uSR2.x) {
      float a = sHash(li + 4.2) * 6.283, sz = 0.12 + 0.3 * sHash(li + 8.8);
      vec2 r = mat2(cos(a), -sin(a), sin(a), cos(a)) * (lf - (vec2(sHash(li + 1.3), sHash(li + 2.9)) - 0.5) * 0.4);
      scrap = (1.0 - smoothstep(sz, sz + 0.04, abs(r.x))) * (1.0 - smoothstep(sz * 0.55, sz * 0.55 + 0.04, abs(r.y))) * gut;
      scrapCol = lh < 0.06 ? vec3(0.42, 0.41, 0.37) : lh < 0.12 ? vec3(0.16, 0.09, 0.035) : vec3(0.3, 0.12, 0.08);
    }
  }
  c = mix(c, scrapCol, scrap);
#endif
  // a crosswalk paved in another colour (style 6): brick-red pavers in herringbone between its lines
  if (sXsurf > 0.0) {
    vec2 hb = vec2(s, ac) / 0.1; float hrow = floor((hb.x + hb.y) / 4.0);
    vec2 hq = mod(hrow, 2.0) < 1.0 ? hb : hb.yx;
    vec2 hf = fract(hq / vec2(2.0, 1.0)) * vec2(2.0, 1.0);
    float mort = 1.0 - smoothstep(0.03, 0.09, min(min(hf.x, 2.0 - hf.x), min(hf.y, 1.0 - hf.y)));
    vec3 pc = uSXC * (0.8 + 0.4 * sHash(floor(hq / vec2(2.0, 1.0)) + hrow)) * (1.0 - 0.45 * mort);
    c = mix(c, pc, sXsurf);
    crack *= 1.0 - sXsurf; seal *= 1.0 - sXsurf;
  }
  diffuseColor.rgb = c;
  // paint: chipped, cracked through, eroded in the tracks, grimy
  float chip = 1.0;
  if (rPaint > 0.0) chip = smoothstep(0.3, 0.56, sNoise(vec2(s * 1.6, ac * 9.0)) * 0.45 + sNoise(P * 24.0) * 0.3 + sNoise(P * 0.45 + 2.0) * 0.4);
  float erode = 1.0 - 0.6 * rTrack - 0.5 * smoothstep(0.1, 0.4, oil);
  // (crosswalks are renewed more often: thick thermoplastic, chipped less and worn half as much in the tracks)
  float pWear = mix(chip, 1.0, 0.75 * sXzone) * erode * (1.0 - crack) * (1.0 - 0.6 * seal) * (0.7 + 0.3 * n2);
  rPaint *= mix(1.0, mix(pWear, 1.0, 0.5 * sXzone), uSR2.y);
  rPaintCol = (yellow > white ? uSPY : uSPW) * (0.88 + 0.12 * n1);
  sRough = (1.0 - 0.25 * rTrack) * mix(1.0, 0.72, seal) * mix(1.0, 0.8, oil) * (1.0 + 0.1 * gut) * (1.0 + 0.4 * scrap) * mix(1.0, 0.95, gpan);
  sH = seal * 0.25 - crack * 0.9 - gut * 0.1 - gutJ * 0.8 - gutSeam * 0.6;
}
`;

// The sidewalk block (MapWorld concrete material, after its light-concrete line). In scope: cFlat, vSt (kind, metres
// from the kerb face, u along the street, v across from the kerb back), vStP, sH / sRough / sTilt, sGrain (the photo
// concrete read twice at offsets that do not share the paver joints of the photo: joint-free grain), sPave.
const WALK = /* glsl */`
{ // ---- street paving (StreetStyle.js)
  float sk = floor(vSt.x + 0.5);
  // the walk and corner faces run to the kerb line: their first kerb-top width is the kerb (a corner's is one curved
  // piece: no joints)
  float sCK = sk > 0.5 && sk < 2.5 && vSt.y < 0.0 ? sk : 0.0;
  if (sCK > 0.5) sk = 3.0;
  vec2 P = vStP.xz;
  float n1 = sNoise(P * 2.1), n2 = sNoise(P * 0.33 + 5.0), n3 = sNoise(P * 0.06 + 2.0);
  vec3 c = diffuseColor.rgb;
  float aa = fwidth(vSt.z) * 0.7 + fwidth(vSt.w) * 0.7 + 0.002;
  if (sk > 0.5 && sk < 2.5) {
    // ---- the walk: flags (scored concrete) or pavers, street-aligned; a band at the back of the kerb
    c = mix(c, vec3(dot(c, vec3(0.333))), uSW2.z);
    vec2 q = vSt.zw / uSW0.xy;
    vec2 cell = floor(q), f = fract(q);
    float h = sHash(cell + sk * 13.1), h2 = sHash(cell + 7.3 + sk * 13.1);
    if (uSW1.w < 0.5) {
      vec2 e2 = min(f, 1.0 - f) * uSW0.xy;
      float edge = min(e2.x, e2.y);
      float groove = (1.0 - smoothstep(0.004, 0.011 + aa, edge)) * (0.011 / (0.011 + aa));  // fades, never widens, far off
      float halo = 1.0 - smoothstep(0.01, 0.07 + aa, edge);
      float fresh = step(h, uSW0.z);
      c *= mix(0.86 + 0.24 * h2 * uSW2.y, 1.12, fresh) * (0.88 + (0.18 * n3 + 0.08 * n2) * uSW2.y);
      float cracked = step(1.0 - uSW0.w, h) * step(0.5, h2 + 0.3);
      vec2 dir = normalize(vec2(1.0, h2 * 2.0 - 1.0));
      float dl = abs(dot(f - 0.5, vec2(-dir.y, dir.x)) + (n1 - 0.5) * 0.035) * uSW0.x;
      float crk = cracked * (1.0 - smoothstep(0.004, 0.011 + aa, dl)) * (0.011 / (0.011 + aa));
      c *= 1.0 - 0.5 * groove - 0.12 * halo * (1.0 - fresh) - 0.5 * crk;
      sH = -groove - crk * 0.7;
      sTilt = step(1.0 - uSW2.x, h2) * (vec2(sHash(cell + 3.1), sHash(cell + 9.4)) - 0.5) * 0.05;
      sRough = 1.06 - 0.1 * fresh;
    } else {
      // pavers (the photo set, street-aligned): mottled tints a metre or two across, a few darker stained pavers
      c *= (0.9 + 0.16 * n3 + 0.1 * n2) * mix(vec3(1.0), vec3(1.06, 0.96, 0.9), smoothstep(0.4, 0.7, sNoise(P * 0.7 + 3.0)));
      c *= 1.0 - 0.18 * step(0.93, sHash(floor(P * 2.0)));
      sRough = 1.0;
    }
    // the band at the back of the kerb
    float bw = uSW1.y;
    if (bw > 0.01 && sk < 1.5) {
      float d = vSt.y - uSW1.x;
      float inB = (1.0 - smoothstep(bw - aa, bw + aa, d)) * smoothstep(-aa, aa, d);
      if (inB > 0.0) {
        vec2 bs = uSW1.z < 1.5 ? vec2(0.205, 0.1) : uSW1.z < 2.5 ? vec2(0.12, 0.1) : vec2(0.2, 0.1);
        vec2 bq = vec2(vSt.z, d) / bs; bq.x += 0.5 * mod(floor(bq.y), 2.0);
        vec2 bc = floor(bq), bf = fract(bq);
        float mort = (1.0 - smoothstep(0.006, 0.014 + aa, min(min(bf.x, 1.0 - bf.x) * bs.x, min(bf.y, 1.0 - bf.y) * bs.y))) * (0.014 / (0.014 + aa));
        float bh = sHash(bc + 3.7);
        vec3 bcol = uSBT * (0.72 + 0.5 * bh) * (0.85 + 0.3 * n1) * mix(vec3(1.0), vec3(0.8, 0.85, 0.9), step(0.9, sHash(bc + 1.1)));
        vec3 mcol = vec3(0.34, 0.33, 0.31) * (0.8 + 0.3 * n1);
        float edgeL = ((1.0 - smoothstep(0.012, 0.024 + aa, abs(d))) + (1.0 - smoothstep(0.012, 0.024 + aa, abs(d - bw)))) * (0.024 / (0.024 + aa));
        vec3 bandC = mix(bcol, mcol, mort) * (1.0 - 0.4 * clamp(edgeL, 0.0, 1.0));
        c = mix(c, bandC, inB);
        sH = mix(sH, -mort * 0.8 - edgeL * 0.6, inB);
        sTilt *= 1.0 - inB;
        sRough = mix(sRough, 0.95 + 0.1 * bh, inB);
      }
    }
    c *= uSWT;
  } else if (sk > 2.5 && sk < 4.5) {
    // ---- kerb: curb sections / stones with joints, weathered; grime at the foot of the face
    float L = uSK.x, kq = vSt.z / L, kn = floor(kq + 0.5);
    float jb = (kn + (sHash(vec2(kn, 4.1)) - 0.5) * uSK.y) * L;
    float jd = abs(vSt.z - jb);
    float kj = (1.0 - smoothstep(0.003, 0.009 + aa, jd)) * (0.009 / (0.009 + aa)) * step(sCK, 1.5);
    float stone = sHash(vec2(floor(vSt.z / L + 0.5 - (sHash(vec2(kn, 4.1)) - 0.5) * uSK.y * step(jb, vSt.z)), 2.3));
    c *= uSKC * (0.86 + 0.22 * stone * (0.5 + 0.5 * uSK.z)) * (0.9 + 0.15 * n1 + 0.1 * n3);
    float foot = sk > 3.5 ? 1.0 - smoothstep(0.0, 0.09, vSt.w) : 0.0;
    c *= (1.0 - 0.6 * kj) * (1.0 - 0.45 * foot);
    c = mix(c, vec3(dot(c, vec3(0.333))) * vec3(0.98, 0.97, 1.0), 0.5 * uSK.z);  // granite: grey
    sH = -kj;
    sRough = 1.0 + 0.05 * foot - 0.15 * uSK.z;
  } else if (sk > 4.5 && sk < 5.5) {
    // ---- kerb ramp: broom-finished concrete, the grooves across the slope
    float g = abs(fract(vSt.z / 0.025) - 0.5);
    c *= uSWT * (0.98 + 0.06 * n1) * (1.0 - 0.06 * smoothstep(0.2, 0.5, g));
    sH = -smoothstep(0.25, 0.5, g) * 0.15;
  } else if (sk > 5.5 && sk < 6.5) {
    // ---- curb-opening inlet throat: a dark slot with a steel lip
    c = vec3(0.025, 0.024, 0.022) + vec3(0.1) * (1.0 - smoothstep(0.0, 0.015, vSt.w));
    sRough = 0.9;
  }
  diffuseColor.rgb = c;
}
`;

/** The shader text (inserted by RoadNetwork.createRoadMaterial and MapWorld's sidewalk material). */
export const STREET_GLSL = Object.freeze({ common: COMMON, road: ROAD, walk: WALK, crosswalk: CROSSWALK_GLSL, noTile: NO_TILE });

/** The bump / tilt tail after normal_fragment_maps (both materials): view-space normal, then the G-buffer copy. */
export const STREET_NORMAL_TAIL = /* glsl */`
{
  vec2 sDH = vec2(dFdx(sH), dFdy(sH)) * 0.012;
  normal = sBump(-vViewPosition, normal, sDH, faceDirection);
  normal = normalize(normal - (viewMatrix * vec4(sTilt.x, 0.0, sTilt.y, 0.0)).xyz);
#ifdef ENGINE_GBUFFER
  engineGbN = normal;
#endif
}
`;

let _domes = null;
/** Truncated domes as a tangent-space normal map: 8 x 8 per texture (a 0.5 m tile, 62 mm centres). Null headless. */
export function createTactileNormalMap() {
  if (_domes) return _domes;
  try {
    const S = 128, cell = S / 8, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d'); if (!g || !g.createImageData) return null;
    const im = g.createImageData(S, S), p = im.data;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const fx = (x % cell) / cell - 0.5, fy = (y % cell) / cell - 0.5, r = Math.hypot(fx, fy) / 0.34;
      let nx = 0, ny = 0;
      if (r < 1 && r > 0.45) { const k = (r - 0.45) / 0.55; nx = fx / (r * 0.34 || 1) * k * 0.8; ny = fy / (r * 0.34 || 1) * k * 0.8; }
      const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)), i = (y * S + x) * 4;
      p[i] = (nx * 0.5 + 0.5) * 255; p[i + 1] = (-ny * 0.5 + 0.5) * 255; p[i + 2] = (nz * 0.5 + 0.5) * 255; p[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
    _domes = t;
  } catch { _domes = null; }
  return _domes;
}
