// Buildings: OSM footprints -> realistic facades.
//
// Materials: ONE MeshPhysicalMaterial (patched) shades every building surface. Per vertex it gets a mode
// (wall with procedural windows, recessed glass pane, plain PBR, glass curtain wall, fire-escape grate,
// sign / awning, clock face, LED lights) and indices into two texture arrays:
//   - window-style layers (FacadeTextures.js FACADE: frames / glass mask, drawn procedurally),
//   - PBR wall / roof sets (Poly Haven CC0 photo-scanned albedo + normal + roughness + AO, real-world scale).
// Glass shows an interior-mapped room (parallax rooms with furniture, blinds, ceiling lights at night) behind
// a reflective pane; texture windows get a parallax reveal so even flat walls read as recessed. Curtain-wall mullions
// have rounded faces (tilted normals) that flatten as a mullion gets under about a pixel and a half wide, so a far
// glass tower does not flicker under TAA's jitter or in motion.
//
// Geometry (all merged, few draw calls):
//   base chunks  (2x2 inner + 4 outer sectors): shells of most buildings, roofs, parapets with coping, cornices,
//                string courses, fascia, rooftop plant (penthouses, HVAC, water tanks, antennas, skylights,
//                roof gardens), storefront signs + awnings, Victorian bay windows, curtain walls.
//   detail cells (4x4 THREE.LOD over the detailed district): near level = walls with REAL openings (piers and
//                spandrels as geometry) + instanced window units (0.12-0.3 m deep reveals, glass pane, sill,
//                lintel) + fire escapes and balconies; far level = the flat shell with texture windows.
//   massing      (style.massing: true, opt-in; the city kit's desktop tier) in the base chunks, what makes a box read as
//                a building from a car: a glass tower 30 m and up ends in a louvred crown band (its top floor and the
//                parapet; from 60 m a 3-9 m crown screen over the roof that hides the plant), its plant room is
//                louvred and it stands on a recessed lobby (glass 1.8 m in, stone columns, a soffit); towers 40 m and up get
//                corner piers; a parapet is a plain attic band under a coping that grows with it; other buildings get a stone
//                base course and an entrance (near level, below). Its shader half
//                (createFacadeMaterials massing, MapWorld passes it): a louvred mechanical floor every 12-24 floors up
//                a glass tower, sky occlusion and rain streaks (below). Roofs over 15 m carry plant that breaks the
//                skyline: a metal screen wall (3-7 m, opaque: cheap), a stair bulkhead, cooling towers, each placed by name through
//                rooftopPiece so a roof kit (opts.roofKit: { screen, bulkhead, 'cooling-tower' }) can replace it. With the
//                building kit, the plant is its models and roofLine breaks lower roof lines (bulkheads, lift overruns,
//                raised parapet panels or end piers on masonry street walls); the bulkheads and overruns are the
//                building's masonry (its brick, or its walls' colour), the air handlers and cooling towers galvanised grey.
//                Houses (victorian or a house tag) get a gable or hip roof, a chimney and a foundation course.
//   relief       (style.massing, near level only: RelBuf, appended to the cell's near walls mesh; shadows draw the walls only)
//                depth on every floor by facade type (facadeType: glass with fins, glass with sunshades, ribbon
//                windows between spandrel bands, an egg-crate grid, precast piers and ledges, brick piers, residential
//                balconies, floor bands, steel columns); house porches; one box per bay or floor line. Each box folds
//                into its wall in the vertex shader from 714 x its smallest size away (about a pixel and a half), so
//                a fin or a ledge never gets thin enough to flicker. Buildings named parking / deck / garage are open
//                decks near the car (slab bands, a dark inside, parked cars); the far level keeps the shell.
//   heights      (BuildingHeights, MapWorld builds it when style.massing is on) every building top on a 2 m raster:
//                a wall hidden by a neighbour as tall (a party wall) is not built, a wall a lower neighbour covers
//                starts at its top, and every wall end gets its sky occlusion baked (the nearest neighbour's height
//                over the street and its distance, the aSk attribute): no per-frame cost, darker deep in a canyon
//                and at the foot of a tall neighbour (diffuse light only, at most 30 % off, the lowest 10 m).
// The near detail follows the camera: the detail cells cover the whole region (MapWorld: the map's bounds), and a
// streamed cell's near level is built ahead of its LOD switch, so every building near the car shows real openings on
// its lowest detailFloors floors (measured in Atlanta: 60-100 % of the buildings within 150 m, the rest glass towers,
// pitched roofs or walls off the street).
// Terrain: every footprint stands at the ground height of its LOWEST outline point; walls continue 1 m below.
// style.storeDressing: false (opt-in) leaves shop signs / awnings to the game. A wall predicate can
// reserve specific fronts, including the freestanding entrance canopy on a non-retail building.
// buildingStyle(b, h, area, rnd, ctx, style) (additive, read-only): the style add() picks for a building with the same
// seeded rnd (game code that dresses the facades, e.g. samples/nyc-night, reproduces the window layout from it).
import * as THREE from 'three';
import { releaseArray } from '../core/arrays.js';
import { FACADE, WIN_RECTS, PBR, PBR_SETS } from './FacadeTextures.js';
import { signedArea, sanitizeRing, pointInPoly, ringBounds, centroid, clamp, hashStr, mulberry32 } from './geom.js';
import { PagedRaster } from '../physics/spatial.js';
import { computeBounds } from '../render/Bounds.js';
import { GBUFFER_CHUNK_TAILS } from '../render/GBuffer.js'; // G-buffer captures for the chunks this material replaces
import { GLSL_MICRO } from '../render/MicroDetail.js';
import { lineBoxes } from './Cutting.js';
import { KitPlan, kitUse, kitFrontage, kitFit, kitModules, kitStretch, kitTint } from './BuildingKit.js';
import { SHOP, khash, kitTenant } from './KitMix.js';
import { kitChoices, kitCornice, kitCrown, kitOriels, kitPiers, kitFittings, kitGalleries, kitWindowDress, kitLived, kitAlley, kitBlock, kitSolids, kitForecourt, kitScreen, shopPaint, tallFit } from './KitDress.js';
import { kitTower, kitSlots, kitBands } from './KitTower.js';
import { homePlan, kitHome } from './KitHouse.js';
import { GLSL_SHOPS, SHOP_KINDS, SHOP_LOBBY, SHOP_NONE, shopCode } from './ShopWindows.js';
import { designFor, designStyle } from './BuildingDesign.js';

export const MODE = { WALL: 0, WALLONLY: 1, PANE: 2, PLAIN: 3, GRATE: 4, SIGN: 5, CLOCK: 6, CURTAIN: 7, LED: 8 };
/** 4th component of aInfo: PBR layer + 64 * mode */
export const enc = (pbr, mode) => pbr + 64 * mode;

// ================================================================== material
const GLSL_COMMON = /* glsl */`
uniform highp sampler2DArray uAlb;
uniform highp sampler2DArray uDat;
uniform highp sampler2DArray uPA;
uniform highp sampler2DArray uPN;
uniform float uPbrSize[16];
uniform float uNight;
uniform float uLitFrac;
uniform float uWinGain;
uniform float uTime;
uniform float uClock;
#ifdef FACADE_DETAIL
uniform vec4 uFd;  // facade detail (enableFacadeDetail): x dim rooms, y room spill, z pane variation, w curtain-wall shades
uniform vec4 uFd2; // x spandrel / mullion weathering, y wall grime, z per-building wall tone, w rough concrete drawn as smooth cast concrete
#endif
varying vec2 vFuv;
varying vec2 vWuv;
flat varying vec4 vInfo;
varying vec3 vTint;
varying vec3 vWPos;
varying vec3 vWall; // street height, overhang (AO) height, 1 = wall vertex
#ifdef FACADE_MASSING
varying vec2 vSk;   // the sky occlusion (BuildingBuilder.skyAt): the neighbours' height over the street (0.5 m), their distance (m)
#endif
float fHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// value noise on fHash's lattice: as fHash on average, but smooth (no cell edges up close)
float fVn(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3.0 - 2.0 * f); return mix(mix(fHash(i), fHash(i + vec2(1.0, 0.0)), f.x), mix(fHash(i + vec2(0.0, 1.0)), fHash(i + 1.0), f.x), f.y); }
// Band limits (what a mip-mapped texture gives for free): a term that changes within a pixel's footprint is filtered
// to it, keeping its mean, so a far facade shows the near one's average instead of sparkling under TAA's jitter.
// fPulse: the share of [x - fw, x + fw] covered by bars of half-width w round every integer (a hard edge near, 2w far)
float fPulseI(float x, float w) { float u = x + w; return floor(u) * 2.0 * w + min(fract(u), 2.0 * w); }
// (fw a derivative taken where the pixel's neighbours went another way is undefined: anything, a NaN too. One such pixel
// in a car's reflection probe spreads over all of its blurred environment and the car is black; past 64 periods the mean)
float fPulse(float x, float w, float fw) { fw = fw < 64.0 ? fw : 64.0; return (fPulseI(x + fw, w) - fPulseI(x - fw, w)) / (2.0 * fw); }
// P(a u + (1 - a) v > c) for u, v uniform in [0, 1], a <= 0.5: the share of rooms a mixed hash lights
float fAbove(float c, float a) {
  float b = 1.0 - a; c = clamp(c, 0.0, 1.0);
  return 1.0 - (c < a ? c * c / (2.0 * a * b) : c < b ? (c - 0.5 * a) / b : 1.0 - (1.0 - c) * (1.0 - c) / (2.0 * a * b));
}
// A city with a different occupancy pattern supplies these two functions together.
// The near room, its neighbour at a glass edge and the distant mean must agree.
#ifndef FACADE_CUSTOM_OCCUPANCY
float fOccupancy(vec2 uv, vec2 id, float store, float score, float threshold) {
  // Fade through the threshold as the clock advances. A whole floor mustn't switch in one frame.
  return smoothstep(-0.009, 0.009, score - threshold);
}
float fMeanOccupancy(float store, float threshold, float spread) {
  return fAbove(threshold, spread);
}
#endif
// interior mapping: room box behind the glass. id = room cell, f = entry point (0..1), rt = tangent-space ray
// (x along the wall, y up, z out of the wall; rt.z < 0 looking in). Returns lit colour (pre-exposure).
#ifdef FACADE_DETAIL
float fRoomDim = 0.0; // set per pixel: 1 = a dim room (a lamp deep in the flat), no ceiling fixtures lit
#endif
vec3 fRoom(vec2 id, vec2 f, vec3 rt, float seed, float lit, vec3 lcol, float day, float store, out float glow) {
  vec3 r = vec3(rt.x * 1.15, rt.y, min(rt.z, -0.06) * 0.8);
  vec3 rr = vec3(r.x >= 0.0 ? max(r.x, 1e-4) : min(r.x, -1e-4), r.y >= 0.0 ? max(r.y, 1e-4) : min(r.y, -1e-4), r.z);
  vec3 p = vec3(f, 0.0);
  vec3 tB = (vec3(rr.x > 0.0 ? 1.0 : 0.0, rr.y > 0.0 ? 1.0 : 0.0, -1.0) - p) / rr;
  glow = 0.0;
  float t = min(tB.x, min(tB.y, tB.z));
  vec3 h = p + rr * t;
  float h1 = fHash(id + seed * 31.7), h2 = fHash(id.yx + seed * 7.3 + 3.1);
  vec3 wallC = mix(mix(vec3(0.7, 0.64, 0.55), vec3(0.5, 0.54, 0.58), h1), vec3(0.78, 0.74, 0.68), h2 * 0.5);
  vec3 floorC = mix(vec3(0.16, 0.14, 0.13), vec3(0.36, 0.26, 0.17), h2);
  vec2 q = vec2(h.x * 2.0, -h.z * 2.5), qw = fwidth(q) + 1e-4; // (outside the branch: a derivative)
  vec3 c; float lightTerm;
  if (t == tB.z) { // back wall (+ desk / shelf silhouettes)
    c = wallC; lightTerm = 0.75;
    float dk = step(h.y, 0.34) * step(0.12, h.x) * step(h.x, 0.88);
    c = mix(c, vec3(0.18, 0.15, 0.12), dk * step(0.35, h1));
    c = mix(c, vec3(0.3, 0.32, 0.36), step(0.45, h.y) * step(h.y, 0.8) * step(abs(h.x - 0.5), 0.12) * step(0.7, h2));
  } else if (t == tB.y) {
    if (rr.y > 0.0) { // ceiling with light panels
      c = vec3(0.86, 0.86, 0.84); lightTerm = 0.55;
      // the light panels as their share of the pixel: the room slides behind the glass as the camera moves (TAA's
      // history cannot follow it), so a hard-edged panel a few pixels wide flashed in every lit window while driving
      glow = fPulse(q.x - 0.5, 0.25, qw.x) * fPulse(q.y - 0.5, 0.2, qw.y);
    } else { c = floorC; lightTerm = 0.6; }
  } else { c = wallC * 0.85; lightTerm = 0.6; }
#ifdef FACADE_DETAIL
  if (store > 0.5) { // a shop, not an empty box: stocked shelves on the back and side walls, a tiled floor
    if (t != tB.y && h.y > 0.1 && h.y < 0.84) {
      float u = (t == tB.z ? h.x : -h.z) * 13.0, y5 = h.y * 5.0, sh = fract(y5);
      vec2 pc = vec2(floor(u), floor(y5)) + id * 3.1;
      float fill = step(sh, 0.22 + 0.7 * fHash(pc + 1.7)) * step(0.12, fract(u)) * step(0.22, fHash(pc + seed));
      vec3 pcol = 0.06 + 0.6 * vec3(fHash(pc + 2.1), fHash(pc + 3.3), fHash(pc + 4.7));
      c = mix(c, mix(vec3(dot(pcol, vec3(0.33))), pcol, 0.7) * (0.75 + 0.5 * step(0.5, sh)), fill);
      c = mix(c, vec3(0.2, 0.19, 0.18), step(sh, 0.07));
    } else if (t == tB.y && rr.y <= 0.0) { vec2 tl = floor(vec2(h.x * 6.0, -h.z * 6.0)); c = mix(vec3(0.5, 0.48, 0.44), vec3(0.3, 0.29, 0.28), mod(tl.x + tl.y, 2.0)); }
  }
#endif
  float depth = clamp(-h.z, 0.0, 1.0);
  // a desk in front of the back wall for half the rooms
  vec3 dmin = vec3(0.15, 0.0, -0.62), dmax = vec3(0.85, 0.3, -0.42);
  vec3 t0 = (dmin - p) / rr, t1 = (dmax - p) / rr;
  vec3 tn = min(t0, t1), tf = max(t0, t1);
  float te = max(max(tn.x, tn.y), tn.z), tx = min(min(tf.x, tf.y), tf.z);
  if (h1 > 0.5 && te < tx && te > 0.0 && te < t) { c = vec3(0.16, 0.13, 0.1) + 0.1 * h2; depth = 0.5; lightTerm = 0.5; }
  float dayK = mix(1.0, 0.25, depth) * lightTerm * (0.07 + 0.1 * store);
  float nightK = lit * (0.55 + 0.45 * lightTerm) * mix(1.0, 0.6, depth);
  glow *= lit;
#ifdef FACADE_DETAIL
  // a dim room is lit by one lamp low and deep in the room: no ceiling panels, the ceiling and the front of the room
  // fall dark, the back wall keeps the light (seen from the street below, a warm glow, not floating squares)
  glow *= 1.0 - fRoomDim;
  nightK *= mix(1.0, (t == tB.y && rr.y > 0.0 ? 0.25 : 1.0) * mix(0.35, 1.3, depth), fRoomDim);
#endif
  return c * (dayK * day) * vec3(1.0, 0.98, 0.95) + c * lcol * nightK;
}
#ifdef FACADE_SHOPS
${GLSL_SHOPS}
#endif
`;

const FRAG_MAIN = /* glsl */`
float fModeF = floor(vInfo.w / 64.0 + 0.001);
float fPbrF = vInfo.w - fModeF * 64.0;
int fMode = int(fModeF + 0.5);
vec3 fNg = normalize(vNormal);
vec3 fUpV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
vec3 fTv = cross(fNg, fUpV);
fTv = dot(fTv, fTv) < 1e-4 ? normalize((viewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz) : normalize(fTv);
vec3 fBv = cross(fTv, fNg);
vec3 fRd = normalize(-vViewPosition);
vec3 fRt = vec3(dot(fRd, fTv), dot(fRd, fBv), dot(fRd, fNg));
int fPi = int(fPbrF + 0.5);
vec2 fWu = vWuv / uPbrSize[fPi];
vec4 fPA = texture(uPA, vec3(fWu, fPbrF));
vec4 fPN = texture(uPN, vec3(fWu, fPbrF));
#ifdef FACADE_DETAIL
if (uFd2.w > 0.0 && fPi == ${PBR.CONCRETE_ROUGH}) { // cast concrete: the scan's own colour, its patches and corrugations blurred to a soft mottling, drawn large, and faint rain streaks
	vec3 cMean = textureLod(uPA, vec3(0.5, 0.5, fPbrF), 16.0).rgb;
	float cSoft = textureLod(uPA, vec3(vWuv / 8.7, fPbrF), 5.0).g, cRain = textureLod(uPA, vec3(vWuv / vec2(3.1, 46.0), fPbrF), 2.5).g, cK = max(cMean.g, 0.02);
	fPA = mix(fPA, vec4(cMean * clamp(1.0 + 0.55 * (cSoft / cK - 1.0) + 0.3 * (cRain / cK - 1.0), 0.6, 1.25), 1.0), uFd2.w);
	fPN.rg = mix(fPN.rg, vec2(0.5), 0.9 * uFd2.w);
}
#endif
vec3 fCol = fPA.rgb * vTint;
float fRough = fPN.b;
float fMetal = 0.0;
float fAO = fPA.a;
vec2 fNxy = fPN.rg * 2.0 - 1.0;
float fNStr = 1.0; // (a building look sets the wall's colour here, before the grain: samples/shared/building-looks.js)
#ifdef FACADE_MICRO
{ // micro detail near the camera (render/MicroDetail.js): grain, the siding's wood; the trim and the glass below replace it
  float px = microPx(dFdx(-vViewPosition), dFdy(-vViewPosition)), k = microFade(px);
  if (k > 0.0) {
    vec4 m = microAt(fPi == ${PBR.WOOD_SIDING} ? MICRO_WOOD : MICRO_GRAIN, vWuv, px, k * (fPi == ${PBR.METAL} ? 0.3 : 0.7));
    m.xyw *= microGloss(fRough); fCol *= m.z; fNxy += m.xy; fRough = clamp(fRough + 0.15 * m.w, 0.04, 1.0);
  }
}
#endif
vec3 fEmis = vec3(0.0);
float fGlass = 0.0;
vec3 fSpec = vec3(0.04);
float fEnv = 1.0;
#ifdef FACADE_MASSING
float fSky = 1.0;    // share of the sky's light that reaches this pixel (the street canyon)
float fBounce = 0.0; // warm light bounced up from the street
float fMir = 0.0;    // glass that mirrors the street it stands on (below, at the indirect light)
#endif
float fDay = 1.0 - uNight;
float fDayR = fDay; // how much of the room shows when it is not lit (FACADE_DETAIL: some spill at night)
#ifdef FACADE_DETAIL
fDayR = max(fDay, uFd.y);
#endif
if (fMode == 0 || fMode == 2) {
  float layer = vInfo.x;
  float store = 0.0;
  if (fMode == 0 && vInfo.y >= 0.0 && vFuv.y < 1.0) layer = vInfo.y;
  if (layer > 7.5 && layer < 8.5) store = 1.0;
  if (layer >= 0.0) {
    vec2 uv = vFuv;
    vec3 fCol0 = fCol; float fRough0 = fRough; vec2 fNxy0 = fNxy; // the wall, for the band-limited window below
    // the room behind the window of this cell: lit or not, its light, its average as seen from afar
    vec2 id = floor(uv) + vec2(vInfo.z * 113.0, vInfo.z * 71.0);
    vec2 f = fract(uv);
    vec2 fDx = dFdx(uv), fDy = dFdy(uv), fpix = abs(fDx) + abs(fDy);
    float px = max(fpix.x, fpix.y); // cells (bays x floors) per pixel
    float litP = store > 0.5 ? 0.92 : uLitFrac * (0.5 + 1.0 * fract(vInfo.z * 7.13));
    float lit = 0.0; vec3 lc = vec3(0.0);
#ifdef FACADE_SHOPS
    // which shop (ShopWindows.js), and its bay's size: a window unit carries them (patchVertex), a shell's go by the cell
    float shopC = 0.0; vec2 shopS = vec2(4.0, 4.2); bool shop = store > 0.5;
    if (store > 0.5) {
      if (fMode == 2 && vInfo.y > -0.5) { shopC = mod(vInfo.y, 128.0); shopS = vec2(mod(floor(vInfo.y / 128.0), 128.0), floor(vInfo.y / 16384.0)) / 8.0; }
      else shopC = shopFar(id);
      shop = mod(shopC, 16.0) < 14.5; // SHOP_NONE
    }
#endif
    vec4 d0 = texture(uDat, vec3(uv * 0.25, layer));
    if (d0.a > 0.0 || px > 0.1) { // glass in this pixel, or the band-limited glow below: the room counts
      float fl = fHash(vec2(vInfo.z * 17.0, floor(uv.y)));
      float hp = mix(fHash(id + 3.7), fl, 0.55);
      lit = fOccupancy(uv, id, store, hp, 1.0 - litP);
      lc = mix(vec3(1.0, 0.66, 0.36), vec3(0.78, 0.87, 1.0), step(0.72, fHash(id + 9.1)));
      if (store > 0.5) lc = vec3(1.0, 0.84, 0.64);
      lc *= uWinGain * (0.55 + 0.8 * fHash(id + 5.3)) * (1.0 + 0.6 * store) * uNight;
#ifdef FACADE_DETAIL
      // rooms between dark and lit: a lamp deep in the flat, a hall light through a door, a television (cool, dim)
      float fdD = step(fHash(id + 17.3), uFd.x) * (1.0 - lit) * (1.0 - store);
      vec3 fdC = mix(vec3(1.0, 0.68, 0.4), vec3(0.55, 0.7, 1.0), step(0.6, fHash(id + 18.9)));
      lit = mix(lit, 0.08 + 0.22 * fHash(id + 18.1), fdD);
      lc = mix(lc, fdC * uWinGain * uNight, fdD);
      fRoomDim = fdD;
#endif
#ifdef FACADE_SHOPS
      if (shop && fMode == 2) { lit = 1.0; lc /= 0.55 + 0.8 * fHash(id + 5.3); } // (its code says how lit)
#endif
    }
    vec3 avg = vec3(0.6, 0.57, 0.52) * (0.04 * fDayR * (1.0 + store) + lc * lit * 0.62);
#ifdef FACADE_SHOPS
    if (shop) avg = shopMean(shopC, fDayR, lc * lit);
#endif
    bool reveal = false;
    // the glass that shows: its share of the pixel here (a0, the mip-mapped glass alpha) and where the reveal's parallax
    // looks (a1). The hard glass / reveal / wall choice below picks the material; the room's light is weighted by this
    // share, so a lit window's edge, or the slit a deep reveal leaves at a grazing angle, ramps over the pixel instead
    // of flashing on and off under TAA's jitter
    float a0 = d0.a, a1 = 1.0; // a0 is also the glass's share of the cell's footprint, for the band limit below
    if (fMode == 0 && a0 > 0.0) {
      vec2 sh = fRt.xy / max(0.25, -fRt.z) * vec2(0.06, 0.05) * (1.0 + store);
      // Computing implicit gradients inside the reveal test makes the mip jump across the glass edge.
      vec4 d1 = textureGrad(uDat, vec3((uv + sh) * 0.25, layer), fDx * 0.25, fDy * 0.25);
      a1 = d1.a;
      if (d0.r > 0.75) { if (d1.r < 0.75) reveal = true; else { uv += sh; d0 = d1; } }
    }
    bool glassB = false;
    if (reveal) {
      fCol *= 0.42; fNStr = 0.4;
    } else if (d0.r > 0.75) {
      // ---- glass + interior
      glassB = true;
      f = fract(uv);
      float glow = 0.0;
#ifdef FACADE_SHOPS
      vec3 room;
      if (shop) room = shopGlass(shopC, vec2(1.0 - f.x, f.y), shopS, vec2(0.0), vec3(-fRt.x, fRt.y, -fRt.z), vec2(-fDx.x, fDx.y), vec2(-fDy.x, fDy.y), fDayR, lc * lit);
      else room = fRoom(id, f, fRt, vInfo.z, lit, lc, fDayR, store, glow);
#else
      vec3 room = fRoom(id, f, fRt, vInfo.z, lit, lc, fDayR, store, glow);
#endif
      room += lc * glow * 1.4;
      // blinds (at the glass plane)
      float hb = fHash(id + 21.7);
      float blind = hb < 0.42 && store < 0.5 ? (0.25 + 0.6 * fHash(id + 2.2)) : 0.0;
      // its lower edge ramps over the pixel: a lit blind's hem against the room flashed as a bright line
      float bw = clamp((f.y - 1.0 + blind) / (fpix.y + 1e-4) + 0.5, 0.0, 1.0) * step(0.001, blind);
      if (bw > 0.0) {
        float slat = 0.8 + 0.2 * fPulse(f.y * 26.0 - 0.75, 0.25, fpix.y * 26.0 + 1e-4);
        vec3 bc = mix(vec3(0.85, 0.82, 0.74), vec3(0.6, 0.62, 0.62), step(0.5, fHash(id + 4.4))) * slat;
        room = mix(room, bc * (0.11 * fDay) + bc * lc * lit * 0.65, bw);
      }
      // distant windows: fade the parallax room to its average (no moire)
      fEmis = mix(room, avg, smoothstep(0.12, 0.45, px));
      fGlass = 1.0;
      fCol = vec3(0.025);
      fRough = 0.05;
      fSpec = vec3(0.05);
      fEnv = 1.5;
#ifdef FACADE_SHOPS
      if (shop) fEnv = 0.75; // eye level mirrors the dark street opposite, not the sky the environment holds
#endif
#ifdef FACADE_MASSING
      if (!shop) { fMir = 1.0; fSpec = vec3(0.09); } // two sheets of glass
#endif
      fNxy = (vec2(fHash(id + 0.3), fHash(id + 0.7)) - 0.5) * 0.035;
      fNStr = 1.0;
#ifdef FACADE_DETAIL
      { // no two panes alike: the reflection's strength and tint, and a pane that is not quite flat (bent reflections)
        float fdP = fHash(id + 23.1);
        fEnv *= mix(1.0, 0.6 + 0.8 * fdP, uFd.z);
        fSpec *= mix(vec3(1.0), fdP > 0.72 ? vec3(0.86, 1.0, 0.9) : vec3(1.0, 0.97, 0.92), uFd.z);
        fNxy += vec2(sin(f.y * 3.3 + fdP * 6.3), sin(f.x * 2.9 + fdP * 9.1)) * 0.01 * uFd.z;
      }
#endif
    } else if (d0.r > 0.25) {
      // ---- trim (frames, sills, spandrels)
      vec4 ta = texture(uAlb, vec3(uv * 0.25, layer));
      fCol = ta.rgb * mix(1.0, fPA.a, 0.5) * (0.85 + 0.3 * dot(fPA.rgb, vec3(0.33)));
      fRough = d0.g; fMetal = d0.b; fNStr = 0.25;
    }
    fEmis = (glassB ? fEmis : avg) * (a0 * a1);
    // band limits. A lit window is a bright rectangle on a dark wall: picked glass or wall per sample, every pixel of
    // a window a few pixels wide is an edge pixel and flashes under TAA's jitter (still or moving). From 10 px a cell
    // down to 3 the window becomes its share of the pixel (the data texture's mip-mapped alpha) glowing with its room's
    // average, on the wall; from 3 px down to 1 the room's own choices (lit, colour) go to this building's mean too
    float farW = smoothstep(0.1, 0.3, px);
    if (farW > 0.0) {
      float cov = a0;
      float litM = fMeanOccupancy(store, 1.0 - litP, 0.45);
      float coolM = 0.28;
      vec3 glowM = (store > 0.5 ? vec3(1.0, 0.84, 0.64) * 1.6 : mix(vec3(1.0, 0.66, 0.36), vec3(0.78, 0.87, 1.0), coolM)) * litM * 0.95;
#ifdef FACADE_DETAIL
      glowM += vec3(0.82, 0.69, 0.64) * 0.19 * uFd.x * (1.0 - litM) * (1.0 - store);
#endif
      glowM *= uWinGain * uNight;
      vec3 avgM = vec3(0.6, 0.57, 0.52) * (0.04 * fDayR * (1.0 + store) + glowM * 0.62);
#ifdef FACADE_SHOPS
      if (shop) avgM = vec3(0.36, 0.31, 0.26) * (0.345 * fDayR + glowM * 0.45); // the atlas's mean
#endif
      fEmis = mix(fEmis, mix(avg, avgM, smoothstep(0.35, 1.0, px)) * cov, farW);
      fCol = mix(fCol, mix(fCol0, vec3(0.025), cov), farW);
      fRough = mix(fRough, mix(fRough0, 0.05, cov), farW);
      fMetal *= 1.0 - farW;
      fSpec = mix(fSpec, vec3(0.045), farW);
      fEnv = mix(fEnv, 1.0 + 0.5 * cov, farW);
      fNxy = mix(fNxy, fNxy0 * (1.0 - cov), farW); fNStr = mix(fNStr, 1.0, farW);
      if (farW > 0.5) fGlass = step(0.5, cov);
    }
  }
} else if (fMode == 7) {
  // ---- glass curtain wall: analytic mullion grid, spandrels, interior, coated reflective glass
  float variant = vInfo.x;
  vec2 g = vFuv;
  vec2 fw = fwidth(g) + 1e-4;
  float fu = fract(g.x), fv = fract(g.y);
  float mw = variant > 2.5 ? 0.075 : 0.03;
  float hw = variant > 2.5 ? 0.012 : 0.022;
  // mullions, transoms and spandrels as their share of the pixel (fPulse): a sharp edge near, their mean far
  float mull = fPulse(g.x, mw, fw.x);
  float sp0 = (variant > 0.5 && variant < 1.5) ? 0.0 : ((variant > 1.5 && variant < 2.5) ? 0.33 : 0.23);
  float spand = sp0 > 0.0 ? fPulse(g.y - 0.5 * sp0, 0.5 * sp0, fw.y) : 0.0;
  float tr = fPulse(g.y, hw, fw.y);
  float frame = max(mull, tr);
  // rooms (2 panels x 1 floor) per pixel: from 3 px a room down to 1, every per-room or per-panel value (lit, pane
  // normal, reflection strength, the slab shadow) goes to its mean over the wall
  vec2 roomPixel = fw * vec2(0.5, 1.0);
  float farM = smoothstep(0.23, 0.85, max(roomPixel.x, roomPixel.y));
  vec2 cell = vec2(floor(g.x * 0.5), floor(g.y));
  vec2 id = cell + vec2(vInfo.z * 113.0, vInfo.z * 71.0);
  float fl = fHash(vec2(vInfo.z * 17.0, cell.y));
  float hp = mix(fHash(id + 3.7), fl, 0.75);
  float threshold = 1.0 - uLitFrac * (0.6 + 0.9 * fract(vInfo.z * 5.7));
  float lit = fOccupancy(cell, id, 0.0, hp, threshold);
  float litM = fMeanOccupancy(0.0, threshold, 0.25);
  vec3 lc = mix(vec3(1.0, 0.86, 0.66), vec3(0.85, 0.92, 1.0), step(0.5, fHash(vec2(vInfo.z, cell.y)))) * uWinGain * (0.6 + 0.6 * fHash(id + 5.3)) * uNight;
  vec3 lcM = vec3(0.925, 0.89, 0.83) * uWinGain * 0.9 * uNight;
  float glow = 0.0;
  vec2 f = vec2(fract(g.x * 0.5), fv);
  vec3 room = fRoom(id, f, fRt, vInfo.z, lit, lc, fDayR * 1.2, 0.0, glow) + lc * glow * 1.2;
#ifdef FACADE_DETAIL
  { // roller shades drawn to different heights, panel by panel (the lit floors are not one bright band)
    float pn = floor(g.x);
    float sh = fHash(id + 21.7 + pn) < uFd.w ? 0.12 + 0.8 * fHash(id + 2.2 + pn) : 0.0;
    if (sh > 0.0) {
      vec3 bc = mix(vec3(0.8, 0.78, 0.72), vec3(0.4, 0.42, 0.44), step(0.55, fHash(id + 4.4 + pn)));
      room = mix(room, bc * (0.1 * fDayR) + bc * lc * lit * 0.6, clamp((fv + sh - 1.0) / fw.y + 0.5, 0.0, 1.0));
    }
  }
#endif
  float far = smoothstep(0.075, 0.34, max(roomPixel.x, roomPixel.y));
  room = mix(room, vec3(0.55) * (0.04 * fDayR + lc * lit * 0.55), far);
  // A pixel can straddle a light and a dark office. Integrate the dominant boundary using the
  // adjacent room's mean instead of picking a different bright floor at each jitter position.
  vec2 edge = min(f, 1.0 - f) / roomPixel;
  if (min(edge.x, edge.y) < 0.86 && farM < 1.0) {
    vec2 stepCell = (edge.x < edge.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0)) * sign(f - 0.5);
    vec2 nearId = id + stepCell;
    float floorId = cell.y + stepCell.y;
    float hpNext = mix(fHash(nearId + 3.7), fHash(vec2(vInfo.z * 17.0, floorId)), 0.75);
    vec3 adjacent = mix(vec3(1.0, 0.86, 0.66), vec3(0.85, 0.92, 1.0), step(0.5, fHash(vec2(vInfo.z, floorId))));
    adjacent *= uWinGain * (0.6 + 0.6 * fHash(nearId + 5.3)) * uNight * fOccupancy(cell + stepCell, nearId, 0.0, hpNext, threshold);
    room = mix(room, vec3(0.55) * (0.04 * fDayR + adjacent * 0.55), 0.5 * (1.0 - min(edge.x, edge.y) / 0.86));
  }
  room = mix(room, vec3(0.55) * (0.04 * fDayR + lcM * litM * 0.55), farM);
  vec3 tint = vTint;
  fGlass = 1.0;
  fCol = tint * 0.05;
  fRough = 0.035;
  fSpec = mix(vec3(0.07), tint * 0.22, 0.75);
#ifdef FACADE_MASSING
  fMir = 1.0;
#endif
  fEmis = room * tint * 0.9;
  fNxy = (vec2(fHash(id + 0.31 + floor(g.x)), fHash(id + 0.77 + floor(g.x))) - 0.5) * 0.02;
  fNStr = 1.0 - farM;
  float envK = 1.0;
#ifdef FACADE_DETAIL
  { // panel by panel: reflection strength, a slight bow in the glass (reflections bend at the mullions)
    float fdP = fHash(id + 23.1 + floor(g.x));
    envK *= mix(1.0, 0.65 + 0.7 * mix(fdP, 0.5, farM), uFd.z);
    fNxy += vec2(sin(fu * 3.14159) - 0.64, sin(fv * 3.14159) - 0.64) * (fdP - 0.3) * 0.016 * uFd.z;
  }
#endif
  // shadow band under each slab edge: top of the vision glass reads darker (deeper, no interior light)
  float slabSh = mix(smoothstep(0.8, 0.985, fv), 0.11, farM) * (1.0 - spand);
  fEmis *= 1.0 - 0.55 * slabSh; envK *= 1.0 - 0.3 * slabSh;
  if (variant > 0.5 && variant < 1.5) { float sl = mix(1.0 - smoothstep(0.02, 0.07, fv), 0.045, farM); fEmis *= 1.0 - 0.8 * sl; envK *= 1.0 - 0.45 * sl; } // floor slab through full-height glass
  if (spand > 0.001) {
    // opaque spandrel panels: dark back-painted glass / painted metal, much less sky than the vision glass (blended by
    // their share of the pixel: a far wall is its mean, not glass or panel picked per pixel)
    float sp = spand;
    if (variant > 1.5 && variant < 2.5) { if (sp > 0.5) fGlass = 0.0; fCol = mix(fCol, vec3(0.24, 0.25, 0.26) * (0.8 + 0.4 * dot(tint, vec3(0.33))), sp); fMetal = mix(fMetal, 0.55, sp); fRough = mix(fRough, 0.42, sp); }
    else { fCol = mix(fCol, tint * 0.018, sp); fSpec = mix(fSpec, mix(vec3(0.04), tint * 0.11, 0.6), sp); envK *= 1.0 - 0.45 * sp; }
    fEmis *= 1.0 - sp;
    float band = mix(smoothstep(sp0 - 0.07, sp0 - 0.005, fv), 0.0375 / sp0, farM) * sp; // shade under the vision-glass sill
    fCol *= 1.0 - 0.35 * band; envK *= 1.0 - 0.25 * band;
#ifdef FACADE_DETAIL
    { // panels differ (replaced, faded), and the rain runs down from the sill: duller, darker streaks
      float pv = mix(fHash(vec2(floor(g.x), cell.y) + vInfo.z * 13.0), 0.5, farM);
      fCol *= 1.0 + (pv - 0.5) * 0.5 * uFd2.x * sp;
      float run = fHash(vec2(floor(fu * 7.0) + floor(g.x) * 7.0, cell.y + vInfo.z * 5.0));
      float st = mix(step(0.55, run) * smoothstep(0.0, sp0, fv), 0.22, farM) * uFd2.x * sp;
      envK *= 1.0 - 0.45 * st; fRough = mix(fRough, 0.6, 0.5 * st);
    }
#endif
  }
#ifdef FACADE_MASSING
  { // louvred plant: the crown band and the plant room (vInfo.y = 1) and a mechanical floor every 12 to 24 floors (per
    // tower) break the glass; the slats are their share of the pixel and a far tower shows the band's mean (no stripes
    // that crawl under TAA's jitter)
    float per = 12.0 + floor(fract(vInfo.z * 3.71) * 13.0);
    float fy = cell.y - 3.0 - floor(fract(vInfo.z * 9.13) * 5.0);
    float mf = max(step(0.5, vInfo.y), mix(step(0.0, fy) * step(mod(fy, per), 0.5), 1.0 / per, farM));
    float lv = fPulse(fv * 9.0, 0.22, fwidth(fv * 9.0) + 1e-4); // (derivatives outside the branch)
    if (mf > 0.001) {
      fCol = mix(fCol, vec3(0.3, 0.31, 0.32) * (1.0 - 0.45 * lv * (1.0 - farM)), mf);
      fEmis *= 1.0 - mf; envK *= 1.0 - 0.75 * mf;
      fMetal = mix(fMetal, 0.5, mf); fRough = mix(fRough, 0.5, mf);
      fNxy = mix(fNxy, vec2(0.0, 0.3 * (1.0 - 2.0 * lv)) * (1.0 - farM), mf);
      if (mf > 0.5) fGlass = 0.0;
    }
  }
#endif
  if (frame > 0.01) {
    vec3 mc = variant > 2.5 ? vec3(0.75, 0.76, 0.77) : (fract(vInfo.z * 3.3) > 0.5 ? vec3(0.62, 0.64, 0.66) : vec3(0.16, 0.16, 0.17));
    fCol = mix(fCol, mc, frame);
    fEmis *= 1.0 - frame;
    fMetal = mix(fMetal, 0.85, frame);
    fRough = mix(fRough, 0.32, frame);
    fGlass *= 1.0 - step(0.5, frame);
#ifdef FACADE_DETAIL
    // mullions: dirt collects on the transoms' tops and runs down the verticals; anodising worn in patches
    fCol *= 1.0 - frame * uFd2.x * (0.25 * mix(fHash(vec2(floor(g.x), cell.y + 3.0)), 0.5, farM) + 0.2 * tr * mix(step(fv, 0.5), 0.5, farM));
    fRough = mix(fRough, 0.55, frame * uFd2.x * 0.5 * mix(fHash(vec2(floor(g.x) + 7.0, cell.y)), 0.5, farM));
#endif
    // the mullions' and transoms' two rounded faces (normals tilted +-0.7 / 0.5 either side of the centre line) flatten
    // as the bar gets under a pixel and a half wide (flat under two thirds of a pixel): with both faces in one pixel
    // the TAA jitter (and any motion) picks one or the other each frame, and the bright reflection of the tilted
    // metal flashed on and off along every far curtain wall
    float mk = 1.0 - smoothstep(1.5 * mw, 3.0 * mw, fw.x), tk = 1.0 - smoothstep(1.5 * hw, 3.0 * hw, fw.y);
    fNxy = mix(fNxy, vec2((fu < 0.5 ? -1.0 : 1.0) * mull * 0.7 * mk, (fv < 0.5 ? -1.0 : 1.0) * tr * 0.5 * tk), frame);
  }
  fAO = 1.0;
  fEnv = mix(0.6, 1.8, smoothstep(2.0, 25.0, g.y)) * envK; // scene.environmentIntensity is low (~0.5): glass reflects the full sky
} else if (fMode == 4) {
  // ---- grate (fire escapes, railings): vInfo.x 0 bars, 1 stair treads, 2 ladder
  float pat = vInfo.x;
  vec2 g = vFuv;
  float bar = 0.0, dens;
  if (pat < 0.5) {
    float bx = abs(fract(g.x / 0.12) - 0.5) * 0.12;
    bar = max(step(bx, 0.011), max(step(0.93, g.y), step(g.y, 0.05)));
    dens = fwidth(g.x / 0.12);
  } else if (pat < 1.5) {
    float tv = abs(fract(g.y / 0.22) - 0.5) * 0.22;
    bar = max(step(tv, 0.035), max(step(g.x, 0.09), step(0.91, g.x)));
    dens = fwidth(g.y / 0.22);
  } else {
    float tv = abs(fract(g.y / 0.3) - 0.5) * 0.3;
    bar = max(step(tv, 0.016), max(step(g.x, 0.11), step(0.89, g.x)));
    dens = fwidth(g.y / 0.3);
  }
  if (dens > 0.35) bar = step(fHash(gl_FragCoord.xy), 0.4);
  if (bar < 0.5) discard;
  fCol = vTint; fRough = 0.6; fMetal = 0.5; fNStr = 0.0;
} else if (fMode == 5) {
  // ---- signs (vInfo.x > 0.5: lit, lettering) and awnings (fabric, vInfo.y: stripes)
  if (vInfo.x > 0.5) {
    vec2 g = vFuv;
    float cellw = 0.3;
    float ci = floor(g.x / cellw);
    vec2 lp = vec2(fract(g.x / cellw), (g.y - 0.22) / 0.56);
    float word = step(0.16, fHash(vec2(floor(ci / 5.0), vInfo.z * 37.0)));           // word gaps
    float glyph = step(0.42, fHash(vec2(ci * 3.0 + floor(lp.x * 3.0), floor(lp.y * 5.0) + vInfo.z * 91.0)));
    float lk = glyph * word * step(0.12, lp.x) * step(lp.x, 0.88) * step(0.0, lp.y) * step(lp.y, 1.0);
    float edge = step(0.3, g.x) * step(g.x, max(0.6, vInfo.y - 0.3));
    lk *= edge;
    vec3 lcol = fHash(vec2(vInfo.z, 4.0)) > 0.5 ? vec3(1.0, 0.96, 0.86) : vec3(1.0, 0.85, 0.35);
    fCol = mix(vTint, lcol, lk * 0.9);
    fEmis = mix(vTint * 0.35, lcol * 1.6, lk) * uNight * 2.2;
    fRough = 0.4; fNStr = 0.0;
  } else {
    float stripe = vInfo.y > 0.5 ? step(0.5, fract(vFuv.x / 0.42)) : 0.0;
    fCol = mix(vTint, vec3(0.92, 0.9, 0.86), stripe) * (fPA.rgb / 0.58);
    fRough = 0.9;
  }
} else if (fMode == 6) {
  // ---- clock face (Ferry Building)
  vec2 q = vFuv - 0.5;
  float rr = length(q);
  if (rr < 0.5) {
    float ang = atan(q.x, q.y);
    float hrs = mod(uClock, 12.0);
    float ha = hrs / 12.0 * 6.2831853, ma = fract(uClock) * 6.2831853;
    vec2 hd = vec2(sin(ha), cos(ha)), mdv = vec2(sin(ma), cos(ma));
    float hand = 0.0;
    float th = dot(q, hd), tm = dot(q, mdv);
    hand = max(hand, step(abs(q.x * hd.y - q.y * hd.x), 0.018) * step(-0.03, th) * step(th, 0.24));
    hand = max(hand, step(abs(q.x * mdv.y - q.y * mdv.x), 0.012) * step(-0.03, tm) * step(tm, 0.38));
    float tick = step(0.38, rr) * step(rr, 0.45) * step(abs(fract(ang / 6.2831853 * 12.0 + 0.5) - 0.5), 0.04);
    float rim = step(0.46, rr);
    float ink = max(max(hand, tick), rim);
    fCol = mix(vec3(0.92, 0.9, 0.84), vec3(0.06, 0.06, 0.07), ink);
    fEmis = vec3(1.0, 0.92, 0.75) * (1.0 - ink) * uNight * 1.6;
    fRough = 0.35; fNStr = 0.0;
  }
} else if (fMode == 8) {
  // ---- LEDs: 0 outline bulbs (Embarcadero Center), 1 animated crown (Salesforce Tower), 2 red beacon
  if (vInfo.x < 0.5) {
    float b = 1.0 - smoothstep(0.08, 0.32, length(vec2(fract(vFuv.x / 0.7) - 0.5, (vFuv.y - 0.5) * 0.5)));
    fCol = vec3(0.7); fEmis = vec3(1.0, 0.93, 0.8) * (0.15 + 1.8 * b) * uNight * 2.0;
  } else if (vInfo.x < 1.5) {
    float w = 0.5 + 0.5 * sin(vFuv.y * 0.18 - uTime * 0.7 + 2.0 * sin(vFuv.x * 0.9 + uTime * 0.23));
    w = pow(w, 3.0);
    fCol = vTint * 0.7; fEmis = mix(vec3(0.5, 0.7, 1.0), vec3(1.0, 0.98, 0.95), w) * (0.25 + 2.2 * w) * uNight * 1.6;
  } else {
    float blink = step(0.5, fract(uTime * 0.5 + vInfo.z));
    fCol = vec3(0.6, 0.05, 0.03); fEmis = vec3(1.0, 0.08, 0.04) * (0.3 + 2.5 * blink) * (0.3 + uNight);
  }
  fNStr = 0.0; fRough = 0.3;
}
if (vWall.z > 0.5) {
  float hs = vWPos.y - vWall.x;                                   // height above the street
  // splash / dirt band to 1.65 m: a ragged top and a mottle, smooth noise (hash cells read as 20 x 11 cm blocks up close)
  float gr = hs < 1.65 ? (1.0 - smoothstep(0.03, 0.55 + 1.1 * fVn(vec2(vWuv.x * 2.3, 7.0)), hs)) * (0.8 + 0.4 * fVn(vWuv * vec2(5.0, 9.0))) : 0.0;
  float ao = vWall.y > -1e3 ? smoothstep(vWall.y - 1.6, vWall.y, vWPos.y) * (1.0 - smoothstep(vWall.y, vWall.y + 0.08, vWPos.y)) : 0.0;
  if (fGlass < 0.5) {
    fCol *= (1.0 - 0.34 * gr) * mix(vec3(1.0), vec3(0.94, 0.9, 0.84), gr) * (1.0 - 0.36 * ao);
    fRough = mix(fRough, 0.95, 0.6 * gr);
  } else { fEmis *= 1.0 - 0.45 * ao; fEnv *= 1.0 - 0.3 * ao - 0.25 * gr; }
  fAO *= 1.0 - 0.45 * ao;
#ifdef FACADE_DETAIL
  { // enableFacadeDetail grime / variety: what a wall's age and its own paint look like from a car, 10 to 80 m off
    float gx = vWuv.x * 1.3, gw = fwidth(gx) + 1e-4, far = smoothstep(0.3, 0.8, gw);
    vec2 q = vFuv * 0.25, qx = dFdx(q), qy = dFdy(q);
    if (fGlass < 0.5) {
      float gB = uFd2.y * (0.45 + 0.8 * fract(vInfo.z * 4.31)); // this building's dirt: neighbours differ
      float col = mix(fHash(vec2(floor(gx), vInfo.z * 7.0)), 0.5, far);
      float foot = 1.0 - smoothstep(0.2, 1.0 + 1.6 * mix(fVn(vec2(gx, vInfo.z * 7.0)), 0.5, far), hs); // splash and soot at the foot, a ragged top
      float gf = 1.0 - smoothstep(3.0, 5.0, hs);                 // the ground floor a shade darker
      // rain runs down from the cornice (the overhang line) in streaks, 2 to 7 m
      float uc = vWall.y > -1e3 ? (1.0 - smoothstep(0.0, 2.0 + 5.0 * col, vWall.y - vWPos.y)) * step(vWPos.y, vWall.y) : 0.0;
      uc *= mix(0.35 + 0.65 * fPulse(gx - 0.5, 0.3, gw), 0.55, far);
      // dirt washed down from each sill (texture windows, and the near walls' openings: vInfo.x their layer)
      float dr = 0.0, lay = vInfo.x;
      if (lay >= 0.0 && fMode <= 1 && vFuv.y > 1.0) {
        float a1 = textureGrad(uDat, vec3(q + vec2(0.0, 0.03), lay), qx, qy).a, a2 = textureGrad(uDat, vec3(q + vec2(0.0, 0.08), lay), qx, qy).a;
        dr = max(a1, 0.6 * a2) * (1.0 - textureGrad(uDat, vec3(q, lay), qx, qy).a);
      }
      // twice as strong from 30 to 75 m off: there the streaks and drips are a pixel or two and read only as a darker
      // tone, while up close their shapes carry them at the base strength
      float dk = min(0.6, gB * (1.0 + smoothstep(30.0, 75.0, distance(vWPos, cameraPosition))) * (0.45 * foot + 0.15 * gf + 0.35 * uc + 0.55 * dr));
      fCol *= (1.0 - dk) * mix(vec3(1.0), vec3(0.97, 0.94, 0.9), min(1.0, 2.0 * dk));
      fRough = mix(fRough, 0.95, min(1.0, dk));
      // its own paint: neighbours a shade lighter or darker, warmer or cooler
      float hv = fract(vInfo.z * 9.73), hw = fract(vInfo.z * 5.17);
      fCol *= mix(vec3(1.0), (0.78 + 0.4 * hv) * mix(vec3(1.07, 1.0, 0.9), vec3(0.93, 0.99, 1.07), hw), uFd2.z);
    }
  }
#endif
#ifdef FACADE_MASSING
  // the sky a wall sees (worked out when it was built: its neighbours' height and distance): the sine of the angle the
  // neighbours rise above this pixel, at any height; the warm light bounced off the street at the foot of a canyon
  float ho = vSk.x * 0.5 - hs, occ = ho > 0.0 ? ho * inversesqrt(ho * ho + vSk.y * vSk.y) : 0.0;
  occ *= 1.0 - smoothstep(2.0, 10.0, hs); // it grounds a wall at its foot, it does not regrade the street
  fSky = 1.0 - 0.3 * occ;
  fBounce = occ * (1.0 - smoothstep(0.0, 12.0, hs));
  float sx = vWuv.x * 1.7, sw = fwidth(sx) + 1e-4; // outside the branch: derivatives need every pixel of the quad
  if (fGlass < 0.5) { // age: rain runs down the wall in streaks (their share of the pixel; a far wall shows their mean)
    float run = fHash(vec2(floor(sx), floor(vWPos.y / 7.0 + fHash(vec2(floor(sx), 3.0)))));
    float stk = mix(step(0.62, run) * fPulse(sx - 0.5, 0.3, sw), 0.23, smoothstep(0.3, 0.8, sw));
    fCol *= 1.0 - 0.14 * stk - 0.12 * gr; fRough = mix(fRough, 0.9, 0.4 * stk);
  }
#endif
}
diffuseColor.rgb *= fCol;
`;

// style.massing's relief (RelBuf): a vertex slides into its wall between 0.75 and 1 x its fold distance from the eye
// (uEye: the view camera, also in the shadow pass, so a folded fin casts no shadow)
const RELIEF_HEAD = `
#ifdef FACADE_RELIEF
attribute vec4 aRl; uniform vec3 uEye; uniform vec3 uKitEye; uniform float uKitMid;
#endif`;
// (aRl.w = 1: a vertex of something the building kit replaces, its piece's anchor aRl.xy cm away: gone within uKitMid
// of uKitEye, where the kit draws the piece; BuildingKit.js)
const RELIEF_FOLD = `
#ifdef FACADE_RELIEF
if (aRl.z > 0.0) transformed.xz -= aRl.xy * 0.01 * smoothstep(0.75 * aRl.z, aRl.z, distance((modelMatrix * vec4(position, 1.0)).xyz, uEye));
if (aRl.w > 0.5 && uKitMid > 0.0 && distance((modelMatrix * vec4(position, 1.0)).xz + aRl.xy * 0.01, uKitEye.xz) < uKitMid) transformed = vec3(0.0);
#endif`;
// a window unit the building kit replaces (flags 4: its reveals, sill and lintel, the pane stays; 8: all of it, a
// frontage bay; x 16: a shop bay's code + 1, ShopWindows.js): gone within uKitUnit of uKitEye, the distance foreshortened by the wall's angle to the eye (d / cos,
// as d^2 < uKitUnit * |kq . n|), where the kit draws its unit (BuildingKit.js: KIT_FAR_FROM)
const KIT_HIDE = `
if ((wFl & 12) != 0 && uKitUnit > 0.0 && (aPart > 0.5 || (wFl & 8) != 0)) {
  vec2 kq = (modelMatrix * vec4(iP.xyz, 1.0)).xz - uKitEye.xz;
  if (dot(kq, kq) < uKitUnit * abs(dot(kq, normalize((mat3(modelMatrix) * wO).xz)))) wOn = false;
}`;
function patchVertex(src, inst) {
  const head = inst ? `
attribute vec4 iP; attribute vec4 iD; attribute vec4 iF; attribute vec4 iInfo; attribute vec3 iTint;
attribute vec2 aOff; attribute float aPart; uniform vec3 uKitEye; uniform float uKitUnit;
#ifdef FACADE_MASSING
attribute vec4 iSk;
#endif` : `
attribute vec2 aFuv; attribute vec4 aInfo; attribute vec3 aTint; attribute float aWu; attribute vec2 aGy;
#ifdef FACADE_MASSING
attribute vec2 aSk;
#endif
${RELIEF_HEAD}`;
  return src
    .replace('#include <common>', `#include <common>${head}
varying vec2 vFuv; varying vec2 vWuv; flat varying vec4 vInfo; varying vec3 vTint; varying vec3 vWPos; varying vec3 vWall;
#ifdef FACADE_MASSING
varying vec2 vSk;
#endif`)
    .replace('#include <beginnormal_vertex>', inst ? `
vec3 wD = vec3(iD.x, 0.0, iD.y); vec3 wO = vec3(iD.y, 0.0, -iD.x);
vec3 objectNormal = wD * normal.x + vec3(0.0, normal.y, 0.0) + wO * normal.z;` : 'vec3 objectNormal = vec3( normal );')
    .replace('#include <begin_vertex>', inst ? `
int wFl = int(iInfo.y + 0.5);
bool wOn = aPart < 1.5 || (aPart < 2.5 ? (wFl & 2) != 0 : (wFl & 1) != 0);${KIT_HIDE}
float wZ = position.z * (aPart < 1.5 ? iP.w : 1.0);
vec3 transformed = wOn ? iP.xyz + wD * (position.x * iD.z + aOff.x) + vec3(0.0, position.y * iD.w + aOff.y, 0.0) + wO * wZ : iP.xyz;
vFuv = iF.xy + position.xy * iF.zw;
vInfo = aPart < 0.5 ? vec4(iInfo.x, -1.0, iInfo.z, ${enc(PBR.PLAIN, MODE.PANE)}.0) : vec4(-1.0, -1.0, iInfo.z, iInfo.w);
// a shop's pane: its code, + 128 x the bay's width and 16384 x the floor's height in eighths of a metre
if (aPart < 0.5 && wFl > 15) vInfo.y = float((wFl >> 4) - 1) + 128.0 * clamp(floor(iD.z / iF.z * 8.0 + 0.5), 1.0, 127.0) + 16384.0 * clamp(floor(iD.w / iF.w * 8.0 + 0.5), 1.0, 63.0);
vTint = iTint;
#ifdef FACADE_MASSING
vSk = iSk.xy * vec2(0.2, 0.1);
#endif` : `
vec3 transformed = vec3( position );${RELIEF_FOLD}
vFuv = aFuv; vInfo = vec4(aInfo.xy, aInfo.z * 0.001, aInfo.w); vTint = aTint;
#ifdef FACADE_MASSING
vSk = aSk;
#endif`)
    .replace('#include <project_vertex>', `#include <project_vertex>
vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
{ vec3 wn = normalize(mat3(modelMatrix) * objectNormal);
  vec2 tw = vec2(-wn.z, wn.x); float tl = length(tw);
  vWuv = (abs(wn.y) > 0.7 || tl < 1e-3) ? vWPos.xz : vec2(dot(vWPos.xz, tw / tl), vWPos.y);
  ${inst ? `vWall = vec3(0.0);
#ifdef FACADE_MASSING
  vWall.x = iSk.z * 0.1;
#endif
` : `// walls: PBR u runs continuously round the footprint (bricks wrap the corners)
  vWall = vec3((aGy.x - 16384.0) * 0.05, aGy.y > 0.5 ? (aGy.y - 16384.0) * 0.05 : -1e4, step(0.5, aGy.x));
  if (vWall.z > 0.5 && abs(wn.y) < 0.7) vWuv.x = aWu;`} }`);
}

function patchDepthVertex(src, inst) {
  const head = inst ? `
attribute vec4 iP; attribute vec4 iD; attribute vec4 iF; attribute vec4 iInfo;
attribute vec2 aOff; attribute float aPart; uniform vec3 uKitEye; uniform float uKitUnit;` : `
attribute vec2 aFuv; attribute vec4 aInfo;${RELIEF_HEAD}`;
  return src
    .replace('#include <common>', `#include <common>${head}
varying vec2 vFuv; flat varying vec4 vInfo;`)
    .replace('#include <begin_vertex>', inst ? `
vec3 wD = vec3(iD.x, 0.0, iD.y); vec3 wO = vec3(iD.y, 0.0, -iD.x);
int wFl = int(iInfo.y + 0.5);
bool wOn = aPart < 1.5 || (aPart < 2.5 ? (wFl & 2) != 0 : (wFl & 1) != 0);${KIT_HIDE}
float wZ = position.z * (aPart < 1.5 ? iP.w : 1.0);
vec3 transformed = wOn ? iP.xyz + wD * (position.x * iD.z + aOff.x) + vec3(0.0, position.y * iD.w + aOff.y, 0.0) + wO * wZ : iP.xyz;
vFuv = vec2(0.0); vInfo = vec4(0.0);` : `
vec3 transformed = vec3( position );${RELIEF_FOLD}
vFuv = aFuv; vInfo = vec4(aInfo.xy, aInfo.z * 0.001, aInfo.w);`);
}
const DEPTH_DISCARD = /* glsl */`
{
  float fModeF = floor(vInfo.w / 64.0 + 0.001);
  if (fModeF > 3.5 && fModeF < 4.5) {
    float pat = vInfo.x; vec2 g = vFuv; float bar;
    if (pat < 0.5) { float bx = abs(fract(g.x / 0.12) - 0.5) * 0.12; bar = max(step(bx, 0.011), max(step(0.93, g.y), step(g.y, 0.05))); }
    else if (pat < 1.5) { float tv = abs(fract(g.y / 0.22) - 0.5) * 0.22; bar = max(step(tv, 0.035), max(step(g.x, 0.09), step(0.91, g.x))); }
    else { float tv = abs(fract(g.y / 0.3) - 0.5) * 0.3; bar = max(step(tv, 0.016), max(step(g.x, 0.11), step(0.89, g.x))); }
    if (bar < 0.5) discard;
  }
}`;

/**
 * Materials for all building surfaces. tex = window layers {albedo, data}; pbr = loadPbrTextures() result;
 * o.massing (opt-in, as BuildingBuilder's style.massing): a mechanical floor every 12 to 24 floors up a glass tower and
 * the street-canyon light (the lowest 16 m of a wall get less sky light and a warm bounce from the street), and the
 * louvred crown bands the massing geometry marks (aInfo.y = 1 on a curtain wall): the FACADE_MASSING define (a separate
 * program; without it the shader is as before). o.relief (or o.massing): a relief material too, for the near level's
 * relief mesh (folds by distance, hides what the building kit draws in its place; style.kit 'upper' needs it).
 * o.micro (createMicroDetail's, render/MicroDetail.js): the walls' grain (the siding's wood) within a few metres, the
 * FACADE_MICRO define; its uniforms join the shared set, so the building kit drawn with them takes it too.
 * o.shops (the building kit's, loadBuildingKit): shops behind the ground floors' shop glass (ShopWindows.js), the
 * FACADE_SHOPS define and one texture.
 * Returns { facade, windows, depth, winDepth, relief?, reliefDepth? } sharing one uniform set (facade.userData.uniforms).
 */
export function createFacadeMaterials(tex, pbr, o = {}) {
  const sizes = new Array(16).fill(2);
  (pbr.sizes || []).forEach((s, i) => { if (i < 16) sizes[i] = s || 2; });
  const uniforms = {
    uAlb: { value: tex.albedo }, uDat: { value: tex.data },
    uPA: { value: pbr.albedo }, uPN: { value: pbr.normal },
    uPbrSize: { value: sizes },
    uNight: { value: 0 }, uLitFrac: { value: 0.35 }, uWinGain: { value: 1.3 },
    uTime: { value: 0 }, uClock: { value: 17.85 },
    uFd: { value: new THREE.Vector4(0, 0, 0, 0) }, uFd2: { value: new THREE.Vector4(0, 0, 0, 0) },
    uEye: { value: new THREE.Vector3() },
    uKitEye: { value: new THREE.Vector3(1e9, 0, 0) }, uKitMid: { value: 0 }, uKitUnit: { value: 0 }, // the building kit's (BuildingKit.js; 0: none)
    ...(o.micro && o.micro.uniforms), ...(o.shops && { uShops: { value: o.shops } }),
  };
  const make = (inst, rel = false) => {
    const m = new THREE.MeshPhysicalMaterial({ roughness: 1, metalness: 0, ior: 1.5, specularIntensity: 1, envMapIntensity: 1 });
    if (o.massing || rel || o.micro || o.shops) m.defines = { ...(o.shops ? { FACADE_SHOPS: '' } : {}), ...(o.massing ? { FACADE_MASSING: '' } : {}), ...(rel ? { FACADE_RELIEF: '' } : {}), ...(o.micro ? { FACADE_MICRO: '' } : {}) };
    // the relief folds by the distance to the view camera (the shadow passes keep it: the eye of the last view)
    if (rel) m.onBeforeRender = function (renderer, scene, cam, geometry, object, group) {
      // Relief can first appear after a tile stream or a district jump. Call
      // the live material hook so GBuffer can register this draw before Three
      // selects the program, including when post effects started after load.
      THREE.Material.prototype.onBeforeRender.call(this, renderer, scene, cam, geometry, object, group);
      if (cam.isPerspectiveCamera) uniforms.uEye.value.setFromMatrixPosition(cam.matrixWorld);
    };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = patchVertex(sh.vertexShader, inst);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\n${o.micro ? GLSL_MICRO : ''}${GLSL_COMMON}`)
        .replace('#include <map_fragment>', FRAG_MAIN)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = fRough;' + GBUFFER_CHUNK_TAILS.roughnessmap_fragment)
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = fMetal;' + GBUFFER_CHUNK_TAILS.metalnessmap_fragment)
        .replace('#include <normal_fragment_maps>', `{
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
  vec2 st0 = dFdx(vWuv), st1 = dFdy(vWuv);
  vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
  vec3 T = q1p * st0.x + q0p * st1.x, Bt = q1p * st0.y + q0p * st1.y;
  float det = max(dot(T, T), dot(Bt, Bt));
  float sc = det == 0.0 ? 0.0 : inversesqrt(det);
  vec2 nxy = fNxy * fNStr;
  vec3 mapN = vec3(nxy, sqrt(max(0.0, 1.0 - dot(nxy, nxy))));
  normal = normalize(T * (mapN.x * sc) + Bt * (mapN.y * sc) + normal * mapN.z);
}` + GBUFFER_CHUNK_TAILS.normal_fragment_maps)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += fEmis;')
        .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
if (fGlass > 0.5) { material.specularColor = fSpec; material.specularF90 = 1.0; }`)
        .replace('#include <aomap_fragment>', `{
  float aoI = mix(1.0, fAO, 0.85);
  reflectedLight.indirectDiffuse *= aoI;
#ifdef FACADE_MASSING
  if (fMir > 0.0) { // what a pane mirrors: over the roofs opposite the sky (the environment), under them those walls and their windows, sunlit or lit at night
    vec3 mN = inverseTransformDirection(nonPerturbedNormal, viewMatrix), mR = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix);
    float mD = max(vSk.y, 8.0) / max(dot(mR, mN), 0.08);
    vec3 mP = vWPos + mR * mD;
    float mA = dot(mP.xz, vec2(-mN.z, mN.x)), mH = mP.y - vWall.x, mW = (distance(vWPos, cameraPosition) + mD) * 0.0016 + 0.02; // along and up the walls opposite, and a pixel there (m)
    float mB = floor(mA / 17.0), mV = fHash(vec2(mB, 3.0)), mTop = vSk.x * 0.5 * (0.75 + 0.5 * mV);
    float mOn = vSk.x > 4.0 ? (1.0 - smoothstep(mTop - mW, mTop + mW, mH)) * (1.0 - smoothstep(70.0, 160.0, mD)) : 0.0;
    if (mOn > 0.0) {
      float mWin = fPulse(mA / 3.3 - 0.5, 0.26, mW / 3.3) * fPulse(mH / 3.6 - 0.55, 0.28, mW / 3.6);
      vec3 mL = iblIrradiance * RECIPROCAL_PI;
#if NUM_DIR_LIGHTS > 0
      mL += directionalLights[0].color * max(-dot(nonPerturbedNormal, directionalLights[0].direction), 0.0) * RECIPROCAL_PI * smoothstep(0.1, 0.6, mH / max(mTop, 1.0));
#endif
      vec3 mC = mix(vec3(0.46, 0.33, 0.25), vec3(0.56, 0.54, 0.5), fHash(vec2(mB, 7.0))) * (0.7 + 0.5 * mV) * mL * (1.0 - 0.7 * mWin);
      mC += vec3(1.0, 0.7, 0.42) * mWin * step(0.62, fHash(vec2(floor(mA / 3.3), floor(mH / 3.6)))) * uNight * uWinGain * 0.6;
      radiance = mix(radiance, mix(mL * 0.12, mC, smoothstep(-0.3, 0.3, mH)), mOn);
    }
    reflectedLight.indirectSpecular = radiance * (fSpec + (1.0 - fSpec) * pow(1.0 - saturate(dot(geometryNormal, geometryViewDir)), 5.0));
  }
#endif
  reflectedLight.indirectSpecular *= aoI * fEnv;
#ifdef FACADE_MASSING
#ifdef ENGINE_LIGHT_VOLUME
  fSky = mix(fSky, 1.0, engineLvK); fBounce *= 1.0 - engineLvK; // in a baked box the stored light holds the canyon's share (render/LightVolume.js)
#endif
  reflectedLight.indirectDiffuse *= fSky * mix(vec3(1.0), vec3(1.12, 1.0, 0.84), fBounce);
  reflectedLight.indirectSpecular *= mix(1.0, fSky, 0.5 - 0.5 * fGlass); // glass mirrors the sky it sees, however little
#endif
  reflectedLight.directDiffuse *= mix(1.0, fAO, 0.35);
}`);
    };
    m.customProgramCacheKey = () => (inst ? 'roadster-facade-win-3' : rel ? 'roadster-facade-rel-3' : 'roadster-facade-3');
    // shells are open boxes of single-sided quads: with the default (back-face) shadow pass the sun leaked
    // through roof / wall gaps as long bright streaks across neighbouring facades and streets
    m.shadowSide = THREE.DoubleSide;
    m.userData.uniforms = uniforms;
    return m;
  };
  const makeDepth = (inst, rel = false) => {
    const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    if (rel) d.defines = { FACADE_RELIEF: '' };
    d.onBeforeCompile = (sh) => {
      for (const k of ['uEye', 'uKitEye', 'uKitMid', 'uKitUnit']) sh.uniforms[k] = uniforms[k];
      sh.vertexShader = patchDepthVertex(sh.vertexShader, inst);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vFuv; flat varying vec4 vInfo;')
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${inst ? '' : DEPTH_DISCARD}`);
    };
    d.customProgramCacheKey = () => (inst ? 'roadster-facade-depth-win-3' : rel ? 'roadster-facade-depth-rel-3' : 'roadster-facade-depth-3');
    return d;
  };
  const out = { facade: make(false), windows: make(true), depth: makeDepth(false), winDepth: makeDepth(true), uniforms };
  if (o.massing || o.relief) { out.relief = make(false, true); out.reliefDepth = makeDepth(false, true); }
  return out;
}

/**
 * Opt-in facade detail on materials from createFacadeMaterials (default: off, the materials render as before). Adds a
 * FACADE_DETAIL define (a separate program) and sets the shared uniforms:
 * - windows at night are not just lit or black: a share of the unlit rooms shows a dim lamp, a hall light or a
 *   television (warm or cool), and every unlit room keeps a faint view of its interior (street-light spill);
 * - glass panes differ: reflection strength and tint per pane, a slight bow so reflections bend pane to pane;
 * - curtain walls: roller shades at different heights panel by panel, spandrel panels that differ in tone with rain
 *   runs under the sills, dirt and worn anodising on the mullions.
 * Costs a few ALU ops on window and curtain-wall pixels only; no textures.
 * @param {{ facade?: import('three').Material, windows?: import('three').Material, uniforms?: object }} mats  createFacadeMaterials() result (or { facade, windows })
 * @param {object} [o]
 * @param {number} [o.dimRooms=0.22]  share of the unlit windows that show a dim lamp / television (0..1)
 * @param {number} [o.spill=0.05]  how much of an unlit room shows at night (0 = black, 1 = as by day)
 * @param {number} [o.paneVariation=1]  per-pane reflection strength / tint / bow (0 = every pane alike)
 * @param {number} [o.shades=0.4]  share of curtain-wall panels with a roller shade drawn (0..1)
 * @param {number} [o.weathering=1]  curtain-wall spandrel and mullion weathering (0 = clean)
 * @param {number} [o.grime=0]  walls (0 = clean): soot and splash at the foot, the ground floor darker, rain streaks
 *   under the cornice and dirt washed down from the sills, more on some buildings than others
 * @param {number} [o.variety=0]  each building's walls a shade lighter or darker, warmer or cooler than its neighbours'
 * @param {number} [o.cast=0]  the rough concrete walls (PBR.CONCRETE_ROUGH) as smooth cast concrete (1), not as the scan of
 *   patched, corrugated panels (0); three reads of small mips, on those walls only
 * @returns {object} the uniforms ({ uFd, uFd2 }), shared by both materials
 */
export function enableFacadeDetail(mats, o = {}) {
  const ms = [mats.facade, mats.windows, mats.relief].filter(Boolean);
  const U = (mats.uniforms) || (ms[0] && ms[0].userData.uniforms);
  U.uFd.value.set(o.dimRooms ?? 0.22, o.spill ?? 0.05, o.paneVariation ?? 1, o.shades ?? 0.4);
  U.uFd2.value.set(o.weathering ?? 1, o.grime ?? 0, o.variety ?? 0, o.cast ?? 0);
  for (const m of ms) { m.defines = { ...(m.defines || {}), FACADE_DETAIL: '' }; m.needsUpdate = true; }
  return U;
}

// ================================================================== geometry buffers
// Only a tile writer's reusable scratch is owned here. A plain GeoBuf may
// still have external readers, including arrays transferred from a worker.
const tileScratch = new WeakSet();

/**
 * Growable merged-geometry buffer with the facade vertex layout (pos f32, normal i8, aFuv f32x2, aInfo i16x4,
 * aTint u8x3, aWu f32, aGy i16x2). While `wall` is set ({u0, sg, k, ax, az, dx, dz, gy(x,z), ao}) every vertex
 * gets the continuous wall u (aWu), the street height under it and the overhang height for the AO band (aGy,
 * 0.05 m units + 16384; 0 = not a wall vertex).
 */
export class GeoBuf {
  constructor(cap = 1024, indexCap = cap * 2) {
    this.n = 0; this.ni = 0; this.wall = null;
    this.occ = null; // occluder walls (x0, z0, x1, z1, y0, y1) when a builder collects them (OcclusionCuller)
    this._alloc(cap, indexCap);
  }
  _alloc(vc, ic) {
    const scratch = tileScratch.has(this);
    const grow = (old, T, size) => {
      if (scratch && old?.length === size) return old; // growing indices leaves the vertices alone
      const a = new T(size);
      if (old) {
        a.set(old.subarray(0, Math.min(old.length, size)));
        if (scratch) releaseArray(old);
      }
      return a;
    };
    this.pos = grow(this.pos, Float32Array, vc * 3); this.nor = grow(this.nor, Int8Array, vc * 3);
    this.fuv = grow(this.fuv, Float32Array, vc * 2); this.info = grow(this.info, Int16Array, vc * 4);
    this.tint = grow(this.tint, Uint8Array, vc * 3);
    this.wu = grow(this.wu, Float32Array, vc); this.gy = grow(this.gy, Int16Array, vc * 2); this.sk = grow(this.sk, Uint8Array, vc * 2);
    this.idx = grow(this.idx, Uint32Array, ic);
    this.vcap = vc; this.icap = ic;
  }
  v(x, y, z, nx, ny, nz, fu, fv, info, tint) {
    if (this.n >= this.vcap) this._alloc(Math.max(this.n + 1, this.vcap * 2), this.icap);
    const i = this.n, p = this.pos, N = this.nor, F = this.fuv, I = this.info, T = this.tint;
    p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z;
    N[i * 3] = Math.round(nx * 127); N[i * 3 + 1] = Math.round(ny * 127); N[i * 3 + 2] = Math.round(nz * 127);
    F[i * 2] = fu; F[i * 2 + 1] = fv;
    I[i * 4] = info[0]; I[i * 4 + 1] = info[1]; I[i * 4 + 2] = Math.round(info[2] * 1000); I[i * 4 + 3] = info[3];
    T[i * 3] = tint[0]; T[i * 3 + 1] = tint[1]; T[i * 3 + 2] = tint[2];
    const W = this.wall;
    if (W) {
      this.wu[i] = (W.u0 + W.sg * ((x - W.ax) * W.dx + (z - W.az) * W.dz)) * W.k;
      const g = W.gy ? W.gy(x, z) : 0;
      this.gy[i * 2] = clamp(Math.round(g * 20) + 16384, 1, 32767);
      this.gy[i * 2 + 1] = W.ao > -1e3 ? clamp(Math.round(W.ao * 20) + 16384, 1, 32767) : 0;
      if (W.sk) { // the sky occlusion of the wall's two ends (BuildingBuilder.skyAt), along the wall
        const t = clamp(((x - W.ax) * W.dx + (z - W.az) * W.dz) / W.L, 0, 1), s = W.sk;
        this.sk[i * 2] = clamp(Math.round((s[0] + (s[2] - s[0]) * t) * 2), 0, 255); this.sk[i * 2 + 1] = clamp(Math.round(s[1] + (s[3] - s[1]) * t), 1, 255);
        this.hasSk = true;
      } else { this.sk[i * 2] = 0; this.sk[i * 2 + 1] = 0; }
    } else { this.wu[i] = 0; this.gy[i * 2] = 0; this.gy[i * 2 + 1] = 0; this.sk[i * 2] = 0; this.sk[i * 2 + 1] = 0; }
    return this.n++;
  }
  /** Triangle, wound so that its face normal agrees with vertex a's normal. */
  tri(a, b, c) {
    if (this.ni + 3 > this.icap) this._alloc(this.vcap, Math.max(this.ni + 3, this.icap * 2));
    const P = this.pos, N = this.nor;
    const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2];
    const ux = P[b * 3] - ax, uy = P[b * 3 + 1] - ay, uz = P[b * 3 + 2] - az;
    const vx = P[c * 3] - ax, vy = P[c * 3 + 1] - ay, vz = P[c * 3 + 2] - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const I = this.idx;
    if (nx * N[a * 3] + ny * N[a * 3 + 1] + nz * N[a * 3 + 2] >= 0) { I[this.ni++] = a; I[this.ni++] = b; I[this.ni++] = c; }
    else { I[this.ni++] = a; I[this.ni++] = c; I[this.ni++] = b; }
  }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  /** Quad from 4 points [x,y,z] with normal n; fuv per corner (array of 4 [u,v]) or a function (p) => [u,v]. */
  q(P, n, info, tint, uv) {
    const k = P.map((p, i) => { const t = typeof uv === 'function' ? uv(p, i) : uv ? uv[i] : [0, 0]; return this.v(p[0], p[1], p[2], n[0], n[1], n[2], t[0], t[1], info, tint); });
    this.quad(k[0], k[1], k[2], k[3]);
  }
  /** Convex polygon (3D points, planar) with normal n. */
  poly(P, n, info, tint, uv) {
    const k = P.map((p, i) => { const t = typeof uv === 'function' ? uv(p, i) : uv ? uv[i] : [0, 0]; return this.v(p[0], p[1], p[2], n[0], n[1], n[2], t[0], t[1], info, tint); });
    for (let i = 1; i + 1 < k.length; i++) this.tri(k[0], k[i], k[i + 1]);
  }
  lift(start, dy) { if (!dy) return; const P = this.pos; for (let i = start; i < this.n; i++) P[i * 3 + 1] += dy; }
  get tris() { return this.ni / 3; }
  /** The filled part as plain trimmed arrays (to post from a Worker, the buffers transferred); GeoBuf.from(p) takes it back. */
  pack() {
    const n = this.n;
    return { n, ni: this.ni, pos: this.pos.slice(0, n * 3), nor: this.nor.slice(0, n * 3), fuv: this.fuv.slice(0, n * 2), info: this.info.slice(0, n * 4),
      tint: this.tint.slice(0, n * 3), wu: this.wu.slice(0, n), gy: this.gy.slice(0, n * 2), sk: this.sk.slice(0, n * 2), hasSk: !!this.hasSk, idx: this.idx.slice(0, this.ni) };
  }
  static from(p) { return Object.assign(Object.create(GeoBuf.prototype), p, { wall: null, vcap: p.n, icap: p.ni }); }
  geometry() {
    if (!this.n) return null;
    const g = new THREE.BufferGeometry(), n = this.n;
    // An exactly full scratch buffer will be refilled by another tile,
    // sometimes before this mesh's first draw. It must never back a mesh.
    const scratch = tileScratch.has(this);
    const cut = (a, k) => (!scratch && a.length === k ? a : a.slice(0, k));
    g.setAttribute('position', new THREE.BufferAttribute(cut(this.pos, n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(cut(this.nor, n * 3), 3, true));
    g.setAttribute('aFuv', new THREE.BufferAttribute(cut(this.fuv, n * 2), 2));
    g.setAttribute('aInfo', new THREE.BufferAttribute(cut(this.info, n * 4), 4, false));
    g.setAttribute('aTint', new THREE.BufferAttribute(cut(this.tint, n * 3), 3, true));
    g.setAttribute('aWu', new THREE.BufferAttribute(cut(this.wu, n), 1));
    g.setAttribute('aGy', new THREE.BufferAttribute(cut(this.gy, n * 2), 2, false));
    if (this.hasSk) g.setAttribute('aSk', new THREE.BufferAttribute(cut(this.sk, n * 2), 2, false)); // style.massing's sky occlusion
    g.setIndex(new THREE.BufferAttribute(cut(this.idx, this.ni), 1));
    computeBounds(g);
    return g;
  }
  build(mats, name = 'buildings') {
    const g = this.geometry();
    if (!g) return null;
    const mesh = new THREE.Mesh(g, mats.facade);
    mesh.customDepthMaterial = mats.depth;
    if (this.occ && this.occ.length) mesh.userData.occluders = new Float32Array(this.occ);
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false; mesh.updateMatrix();
    mesh.name = name;
    return mesh;
  }
}

/**
 * Relief buffer (style.massing, the near level): a GeoBuf whose vertices also carry how to fold into their wall (aRl:
 * the offset back to 8 cm behind the wall face, in cm, and the distance in m at which they have folded; 0 = never).
 * While `rf` ({ ax, az, ox, oz, fd }: a point of the wall face, its outward normal, the fold distance) is set, every
 * vertex gets it: a fin, ledge or railing slides into its wall between 0.75 fd and fd from the camera (the
 * FACADE_RELIEF vertex shader), before it gets thinner than about a pixel and a half, so it never flickers.
 */
/** A cell's relief triangles worth a draw: only where the cell draws its near walls or windows anyway, or has a deck. */
const relN = (c) => (c.near.n || c.wins.n || c.deck ? c.rel.n : 0);
export class RelBuf extends GeoBuf {
  _alloc(vc, ic) {
    const o = this.rl; super._alloc(vc, ic);
    if (o?.length === vc * 4) return;
    this.rl = new Int16Array(vc * 4);
    if (o) { this.rl.set(o.subarray(0, Math.min(o.length, vc * 4))); if (tileScratch.has(this)) releaseArray(o); }
  }
  v(x, y, z, nx, ny, nz, fu, fv, info, tint) {
    const i = super.v(x, y, z, nx, ny, nz, fu, fv, info, tint), R = this.rf, L = this.rl;
    if (R && R.fd > 0) {
      const k = (x - R.ax) * R.ox + (z - R.az) * R.oz + 0.08;
      L[i * 4] = Math.round(R.ox * k * 100); L[i * 4 + 1] = Math.round(R.oz * k * 100); L[i * 4 + 2] = Math.round(R.fd); L[i * 4 + 3] = 0;
    } else if (this.kh) { // something the building kit replaces: its piece's anchor (BuildingKit.js)
      L[i * 4] = Math.round((this.kh[0] - x) * 100); L[i * 4 + 1] = Math.round((this.kh[1] - z) * 100); L[i * 4 + 2] = 0; L[i * 4 + 3] = 1;
    } else L.fill(0, i * 4, i * 4 + 4);
    return i;
  }
  geometry() {
    const g = super.geometry();
    if (g) g.setAttribute('aRl', new THREE.BufferAttribute(!tileScratch.has(this) && this.rl.length === this.n * 4 ? this.rl : this.rl.slice(0, this.n * 4), 4, false));
    return g;
  }
  /**
   * One mesh (one draw) of a cell's near walls W and its relief R, the relief's triangles last: the shadow passes draw
   * only the walls' (drawRange), so the relief costs no draw call and no shadow triangles.
   */
  static merge(W, R) {
    // Allocate the merged attributes once, with the exact index count.
    const n = W.n, ni = W.ni + R.ni;
    const o = new RelBuf(Math.max(n + R.n, 1), Math.max(ni, 1));
    o.ni = ni;
    for (const k of ['pos', 'nor', 'fuv', 'info', 'tint', 'wu', 'gy', 'sk']) { const per = W[k].length / W.vcap; o[k].set(W[k].subarray(0, n * per)); o[k].set(R[k].subarray(0, R.n * per), n * per); }
    o.rl.set(R.rl.subarray(0, R.n * 4), n * 4);
    o.idx.set(W.idx.subarray(0, W.ni));
    for (let i = 0; i < R.ni; i++) o.idx[W.ni + i] = R.idx[i] + n;
    o.n = W.n + R.n; o.hasSk = W.hasSk || R.hasSk; o.occ = W.occ; o.shadowNi = W.ni;
    return o;
  }
  build(mats, name) {
    const m = super.build({ facade: mats.relief || mats.facade, depth: mats.reliefDepth || mats.depth }, name);
    if (m && !this.shadowNi) m.castShadow = false; // relief or decks only: no shadow draw at all
    else if (m && this.shadowNi < this.ni) {
      const g = m.geometry, k = this.shadowNi;
      m.onBeforeShadow = () => { g.drawRange.count = k; };
      m.onAfterShadow = () => { g.drawRange.count = Infinity; };
    }
    return m;
  }
}

const MM = 1024; // BuildingHeights' outlines: whole numbers of 1/1024 m
/**
 * The tops of the ground-standing buildings, for style.massing (MapWorld builds it from a streamed build's footprints
 * and passes it as BuildingBuilder opts.heights): top(x, z) from a 2 m raster (the sky occlusion's samples),
 * exactTop(x, z) from the footprints themselves (party walls). Absolute heights; -Infinity = no building.
 * @param {Array<{outer: number[][], holes: number[][][], h: number, mh: number, base: number}|undefined>} fps
 */
export class BuildingHeights {
  constructor(fps, res = 2) {
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity, points = 0, rings = 0;
    const list = fps.filter((f) => f && f.mh < 0.5), n = list.length;
    for (const f of list) {
      for (const p of f.outer) { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); minZ = Math.min(minZ, p[1]); maxZ = Math.max(maxZ, p[1]); }
      points += f.outer.length; rings += 1 + f.holes.length; for (const h of f.holes) points += h.length;
    }
    if (!n) { minX = minZ = 0; maxX = maxZ = 1; }
    // Keep exactly the same two-metre cells and decimetre heights, allocating
    // only where a footprint covers a cell. A long drive can leave most of
    // the rectangular bounds empty between the outlying districts.
    const R = new PagedRaster(minX - 2, minZ - 2, maxX + 2, maxZ + 2, res,
      { page: 16, type: Int16Array, init: -32768, keep: () => false }); // (a small page holds few heights: fewer bits a cell, and more pages of none)
    // the footprints as whole numbers of 1/1024 m (as objects a large map's held 36 MB): P x, z of every ring's points, ring k at at[k] ..
    // at[k + 1] - 1, footprint i's rings (outer, holes) of[i] .. of[i + 1] - 1, its box and top
    const P = this.P = new Int32Array(2 * points), at = this.at = new Uint32Array(rings + 1), of = this.of = new Uint32Array(n + 1);
    const box = this.box = new Int32Array(4 * n), tops = this.tops = new Float64Array(n);
    points = rings = 0;
    list.forEach((f, i) => {
      tops[i] = f.base + f.h;
      R.fillPolygon([f.outer, ...f.holes], Math.round(tops[i] * 10), 'max', true);
      const b = ringBounds(f.outer); box[4 * i] = Math.floor(b.minX * MM); box[4 * i + 1] = Math.floor(b.minZ * MM); box[4 * i + 2] = Math.ceil(b.maxX * MM); box[4 * i + 3] = Math.ceil(b.maxZ * MM);
      for (const r of [f.outer, ...f.holes]) { for (const p of r) { P[2 * points] = Math.round(p[0] * MM); P[2 * points++ + 1] = Math.round(p[1] * MM); } at[++rings] = points; }
      of[i + 1] = rings;
    });
    // the footprints whose boxes touch each B / MM m square: ids[cells[q]] .. ids[cells[q + 1] - 1]
    const B = this.B = 24 * MM, i0 = this.i0 = Math.floor(Math.floor(minX * MM) / B), k0 = this.k0 = Math.floor(Math.floor(minZ * MM) / B), nx = this.nx = Math.floor(Math.ceil(maxX * MM) / B) - i0 + 1, nz = this.nz = Math.floor(Math.ceil(maxZ * MM) / B) - k0 + 1;
    const cells = this.cells = new Uint32Array(nx * nz + 1);
    const each = (fn) => { for (let f = 0; f < n; f++) for (let k = Math.floor(box[4 * f + 1] / B); k <= Math.floor(box[4 * f + 3] / B); k++) for (let i = Math.floor(box[4 * f] / B); i <= Math.floor(box[4 * f + 2] / B); i++) fn((k - k0) * nx + i - i0, f); };
    each((q) => { cells[q + 1]++; });
    for (let q = 0; q < nx * nz; q++) cells[q + 1] += cells[q];
    const ids = this.ids = new Uint32Array(cells[nx * nz]), next = cells.slice();
    each((q, f) => { ids[next[q]++] = f; });
    this._pack(R);
  }
  /** The raster's pages packed (one holds a few buildings' heights): each cell a 1, 2, 4, 8 or 16-bit number into its page's list of heights. */
  _pack(R) {
    const { pages, pw, sw, minX, minZ, res, w, h } = R, bits = new Uint8Array(pages.length), at = new Uint32Array(pages.length), list = new Uint32Array(pages.length), V = [], seen = new Uint16Array(65536); // seen: a height's place in its page's list, + 1
    let bytes = 0, D = new Uint8Array(1 << 16), run = new Uint16Array(2048); // run: a page's stretches of one height, [its place in the list, the cell past its end]
    pages.forEach((a, j) => {
      if (!a) return;
      const v0 = list[j] = V.length, n = a.length, two = a.byteOffset & 3 ? null : new Int32Array(a.buffer, a.byteOffset, n >> 1), o = at[j] = bytes; // (two: the cells by twos)
      if (run.length < 2 * n) run = new Uint16Array(2 * n);
      let m = 0;
      for (let c = 0; c < n; m += 2) {
        const v = a[c++], pair = (v & 65535) | v << 16;
        if (c & 1 && c < n && a[c] === v) c++;
        if (two && !(c & 1)) while (c + 1 < n && two[c >> 1] === pair) c += 2;
        while (c < n && a[c] === v) c++;
        if (!seen[v + 32768]) { V.push(v); seen[v + 32768] = V.length - v0; }
        run[m] = seen[v + 32768] - 1; run[m + 1] = c;
      }
      const size = V.length - v0, b = bits[j] = size <= 2 ? 1 : size <= 4 ? 2 : size <= 16 ? 4 : size <= 256 ? 8 : 16;
      for (let q = v0; q < V.length; q++) seen[V[q] + 32768] = 0;
      bytes += Math.ceil(n * b / 8);
      if (bytes > D.length) { const old = D; D = new Uint8Array(2 * bytes); D.set(old); }
      for (let q = 0, c = 0; q < m; q += 2) { // (nought is there already: the page's first height, mostly none)
        const v = run[q], e = run[q + 1];
        if (v) for (; c < e; c++) if (b === 16) { D[o + 2 * c] = v & 255; D[o + 2 * c + 1] = v >> 8; } else D[o + (c * b >> 3)] |= v << (c * b & 7);
        c = e;
      }
      releaseArray(a);
    });
    D = D.slice(0, bytes);
    const heights = Int16Array.from(V);
    this.R = { minX, minZ, res, w, h, pw, sw: Int32Array.from(sw), bits, at, list, D, V: heights, bytes: D.byteLength + heights.byteLength + 9 * pages.length };
  }
  top(x, z) {
    const R = this.R, i = Math.floor((x - R.minX) / R.res), k = Math.floor((z - R.minZ) / R.res);
    if (i < 0 || k < 0 || i >= R.w || k >= R.h) return -Infinity;
    const p = i >> 4, j = (k >> 4) * R.pw + p, b = R.bits[j];
    if (!b) return -Infinity;
    const c = (k & 15) * R.sw[p] + (i & 15), o = R.at[j], v = R.V[R.list[j] + (b === 16 ? R.D[o + 2 * c] | R.D[o + 2 * c + 1] << 8 : R.D[o + (c * b >> 3)] >> (c * b & 7) & (1 << b) - 1)];
    return v === -32768 ? -Infinity : v / 10;
  }
  exactTop(x, z) {
    x *= MM; z *= MM;
    const i = Math.floor(x / this.B) - this.i0, k = Math.floor(z / this.B) - this.k0, { cells, ids, box, tops } = this;
    let t = -Infinity;
    if (!(i >= 0 && k >= 0 && i < this.nx && k < this.nz)) return t;
    for (let q = cells[k * this.nx + i], e = cells[k * this.nx + i + 1]; q < e; q++) {
      const f = ids[q], o = 4 * f;
      if (tops[f] > t && x >= box[o] && x <= box[o + 2] && z >= box[o + 1] && z <= box[o + 3] && this._in(f, x, z)) t = tops[f];
    }
    return t;
  }
  /** geom.js pointInPoly (the same arithmetic) of footprint f. */
  _in(f, x, z) {
    const { P, at, of } = this;
    for (let r = of[f]; r < of[f + 1]; r++) {
      let inside = false;
      for (let i = at[r], e = at[r + 1], j = e - 1; i < e; j = i++) {
        const xi = P[2 * i], zi = P[2 * i + 1], xj = P[2 * j], zj = P[2 * j + 1];
        if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
      }
      if (inside !== (r === of[f])) return false;
    }
    return true;
  }
}

/** Instanced window units (reveals + pane + sill + lintel). */
class WinBuf {
  constructor() { this.n = 0; this.cap = 256; this.P = new Float32Array(1024); this.D = new Float32Array(1024); this.F = new Float32Array(1024); this.I = new Float32Array(1024); this.T = new Uint8Array(768); this.S = new Int16Array(1024); }
  /** sk: what the pane faces, for its reflections (style.massing; null: open sky): the neighbours' height over the street, their distance, the street's y (m) */
  add(x, y, z, depth, dx, dz, w, h, fu, fv, fw, fh, layer, flags, seed, trimW, tint, sk = null) {
    if (this.n >= this.cap) {
      const g = (a, k) => { const b = new a.constructor(this.cap * 2 * k); b.set(a); return b; };
      this.P = g(this.P, 4); this.D = g(this.D, 4); this.F = g(this.F, 4); this.I = g(this.I, 4); this.T = g(this.T, 3); this.S = g(this.S, 4); this.cap *= 2;
    }
    const i = this.n++;
    this.P.set([x, y, z, depth], i * 4); this.D.set([dx, dz, w, h], i * 4); this.F.set([fu, fv, fw, fh], i * 4);
    this.I.set([layer, flags, seed, trimW], i * 4); this.T.set(tint, i * 3);
    if (sk) { this.sk = true; for (let k = 0; k < 3; k++) this.S[i * 4 + k] = Math.round(sk[k] * 10); } else this.S.fill(0, i * 4, i * 4 + 4);
  }
  lift(start, dy) { if (!dy) return; for (let i = start; i < this.n; i++) { this.P[i * 4 + 1] += dy; this.S[i * 4 + 2] += Math.round(dy * 10); } }
  build(mats, unit, shadow = true) {
    if (!this.n) return null;
    const g = new THREE.InstancedBufferGeometry();
    for (const k of ['position', 'normal', 'aOff', 'aPart']) g.setAttribute(k, unit.getAttribute(k));
    g.setIndex(unit.getIndex());
    const n = this.n;
    g.setAttribute('iP', new THREE.InstancedBufferAttribute(this.P.slice(0, n * 4), 4));
    g.setAttribute('iD', new THREE.InstancedBufferAttribute(this.D.slice(0, n * 4), 4));
    g.setAttribute('iF', new THREE.InstancedBufferAttribute(this.F.slice(0, n * 4), 4));
    g.setAttribute('iInfo', new THREE.InstancedBufferAttribute(this.I.slice(0, n * 4), 4));
    g.setAttribute('iTint', new THREE.InstancedBufferAttribute(this.T.slice(0, n * 3), 3, true));
    if (this.sk) g.setAttribute('iSk', new THREE.InstancedBufferAttribute(this.S.slice(0, n * 4), 4));
    g.instanceCount = n;
    // bounds from the instance origins (+ max window size)
    let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < n; i++) {
      const x = this.P[i * 4], y = this.P[i * 4 + 1], z = this.P[i * 4 + 2], s = Math.max(this.D[i * 4 + 2], this.D[i * 4 + 3]) + 1;
      minX = Math.min(minX, x - s); maxX = Math.max(maxX, x + s); minY = Math.min(minY, y - 1); maxY = Math.max(maxY, y + s); minZ = Math.min(minZ, z - s); maxZ = Math.max(maxZ, z + s);
    }
    g.boundingBox = new THREE.Box3(new THREE.Vector3(minX, minY, minZ), new THREE.Vector3(maxX, maxY, maxZ));
    g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
    const m = new THREE.Mesh(g, mats.windows);
    m.customDepthMaterial = mats.winDepth;
    m.castShadow = shadow; m.receiveShadow = true;
    m.matrixAutoUpdate = false; m.updateMatrix();
    m.name = 'building-windows';
    return m;
  }
}

/** Unit window: x,y in [0,1] scaled by the opening size (+ aOff metres), z in depths (parts 0,1) or metres (2,3). */
let _unitWin = null;
function unitWindow() {
  if (_unitWin) return _unitWin;
  const pos = [], nor = [], off = [], part = [], idx = [];
  const V = (x, y, z, n, ox, oy, pt) => { pos.push(x, y, z); nor.push(n[0], n[1], n[2]); off.push(ox, oy); part.push(pt); return pos.length / 3 - 1; };
  const Q = (a, b, c, d, n) => {
    // orient so (b-a)x(c-a) agrees with n in the local frame (x along wall, y up, z out); positions approximate
    const p = (i) => [pos[i * 3] + off[i * 2] * 0.3, pos[i * 3 + 1] + off[i * 2 + 1] * 0.3, pos[i * 3 + 2]];
    const A = p(a), B = p(b), C = p(c);
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    // the instance frame (wall dir, up, outward) is LEFT-handed (outward = up x dir), so wind opposite to the local test
    if (cx * n[0] + cy * n[1] + cz * n[2] >= 0) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d);
  };
  // pane (part 0) at z = -1 depth
  { const n = [0, 0, 1]; Q(V(0, 0, -1, n, 0, 0, 0), V(1, 0, -1, n, 0, 0, 0), V(1, 1, -1, n, 0, 0, 0), V(0, 1, -1, n, 0, 0, 0), n); }
  // reveals (part 1)
  { const n = [1, 0, 0]; Q(V(0, 0, 0, n, 0, 0, 1), V(0, 0, -1, n, 0, 0, 1), V(0, 1, -1, n, 0, 0, 1), V(0, 1, 0, n, 0, 0, 1), n); }
  { const n = [-1, 0, 0]; Q(V(1, 0, 0, n, 0, 0, 1), V(1, 0, -1, n, 0, 0, 1), V(1, 1, -1, n, 0, 0, 1), V(1, 1, 0, n, 0, 0, 1), n); }
  { const n = [0, 1, 0]; Q(V(0, 0, 0, n, 0, 0, 1), V(1, 0, 0, n, 0, 0, 1), V(1, 0, -1, n, 0, 0, 1), V(0, 0, -1, n, 0, 0, 1), n); }
  { const n = [0, -1, 0]; Q(V(0, 1, 0, n, 0, 0, 1), V(1, 1, 0, n, 0, 0, 1), V(1, 1, -1, n, 0, 0, 1), V(0, 1, -1, n, 0, 0, 1), n); }
  // sill (part 2): x -0.07..W+0.07, y -0.1..0.02, z -0.06..+0.07
  const box = (y, oy0, oy1, z0, z1, ox, pt, faces) => {
    const b = (x, oxs, oy, z, n) => V(x, y, z, n, oxs, oy, pt);
    let n;
    if (faces.includes('t')) { n = [0, 1, 0]; Q(b(0, -ox, oy1, z1, n), b(1, ox, oy1, z1, n), b(1, ox, oy1, z0, n), b(0, -ox, oy1, z0, n), n); }
    n = [0, 0, 1]; Q(b(0, -ox, oy0, z1, n), b(1, ox, oy0, z1, n), b(1, ox, oy1, z1, n), b(0, -ox, oy1, z1, n), n);
    if (faces.includes('b')) { n = [0, -1, 0]; Q(b(0, -ox, oy0, z1, n), b(1, ox, oy0, z1, n), b(1, ox, oy0, z0, n), b(0, -ox, oy0, z0, n), n); }
  };
  box(0, -0.1, 0.025, -0.05, 0.075, 0.07, 2, 'tb');  // sill: top, front, underside (6 tris)
  box(1, 0, 0.2, 0, 0.055, 0.06, 3, 'b');            // lintel: front, soffit (4 tris)
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aOff', new THREE.Float32BufferAttribute(off, 2));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
  g.setIndex(idx);
  _unitWin = g;
  return g;
}
export const UNIT_WINDOW_TRIS = 20;

// ================================================================== styles
const sRGB = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace);
export function tintBytes(c) { return [clamp(Math.round(c.r * 255), 0, 255), clamp(Math.round(c.g * 255), 0, 255), clamp(Math.round(c.b * 255), 0, 255)]; }
export const tintOf = (r, g, b) => tintBytes(sRGB(r, g, b));
const pick = (arr, r) => arr[Math.min(arr.length - 1, Math.floor(r * arr.length))];
function parseColour(s) {
  if (!s || typeof s !== 'string') return null;
  const t = s.trim().toLowerCase().replace(/\s+/g, '');
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/.test(t) || (THREE.Color.NAMES && t in THREE.Color.NAMES)) {
    try { const c = new THREE.Color(); c.setStyle(t, THREE.SRGBColorSpace); return c; } catch { return null; }
  }
  return null;
}
// tints are multiplied onto neutral-grey (tintable) PBR albedo ~0.58, i.e. 1.0 => mid grey-white render
const PAL = {
  brickRed: [[1, 0.96, 0.94], [0.92, 0.86, 0.82], [1, 0.9, 0.86], [0.86, 0.8, 0.76], [1, 1, 1]],
  brickPaint: [[0.97, 0.96, 0.92], [0.92, 0.88, 0.8], [0.78, 0.8, 0.8], [0.66, 0.7, 0.62], [0.93, 0.85, 0.72], [0.74, 0.62, 0.55], [0.58, 0.6, 0.63]],
  stone: [[0.98, 0.93, 0.84], [0.93, 0.88, 0.78], [0.86, 0.82, 0.74], [1, 0.97, 0.9], [0.8, 0.77, 0.72], [0.94, 0.88, 0.82]],
  concrete: [[0.86, 0.86, 0.84], [0.76, 0.76, 0.75], [0.66, 0.66, 0.66], [0.92, 0.91, 0.88], [0.8, 0.78, 0.74]],
  stucco: [[1, 0.96, 0.88], [0.97, 0.9, 0.78], [0.9, 0.93, 0.95], [1, 0.92, 0.84], [0.92, 0.96, 0.9], [1, 1, 0.98], [0.96, 0.85, 0.72], [0.98, 0.86, 0.8]],
  victorian: [[0.62, 0.74, 0.86], [0.96, 0.88, 0.62], [0.72, 0.84, 0.72], [0.96, 0.78, 0.76], [0.98, 0.97, 0.94], [0.78, 0.78, 0.8], [0.6, 0.66, 0.58], [0.86, 0.7, 0.86], [0.95, 0.83, 0.62]],
  white: [[0.98, 0.98, 0.97], [0.93, 0.93, 0.91], [0.86, 0.87, 0.88], [0.95, 0.92, 0.86]],
  roof: [[0.5, 0.5, 0.5], [0.38, 0.38, 0.39], [0.62, 0.61, 0.58], [0.3, 0.3, 0.32], [0.88, 0.88, 0.86], [0.72, 0.72, 0.7]],
  pitched: [[0.86, 0.86, 0.88], [1, 0.62, 0.48], [0.62, 0.62, 0.66], [0.9, 0.78, 0.66]],
  glass: [[0.56, 0.7, 0.84], [0.55, 0.76, 0.72], [0.46, 0.48, 0.52], [0.66, 0.58, 0.48], [0.74, 0.8, 0.86], [0.5, 0.62, 0.74]],
  sign: [[0.62, 0.1, 0.08], [0.1, 0.22, 0.48], [0.82, 0.62, 0.12], [0.08, 0.36, 0.2], [0.9, 0.9, 0.86], [0.06, 0.06, 0.07], [0.42, 0.12, 0.34], [0.86, 0.32, 0.08]],
  awning: [[0.55, 0.1, 0.1], [0.08, 0.26, 0.18], [0.12, 0.18, 0.36], [0.08, 0.08, 0.09], [0.66, 0.5, 0.2], [0.8, 0.78, 0.72], [0.42, 0.08, 0.2]],
};
const tb = (rgb, v = 1) => tintBytes(sRGB(rgb[0] * v, rgb[1] * v, rgb[2] * v));
// a wall set's mean albedo (linear), by PBR index, for the far boxes (BuildingBuilder.farColour): the tintable sets are
// normalised to 0.58 (TextureSets.js), the others keep their own colour; a curtain wall's glass, darker
const FAR_ALBEDO = Object.assign(new Array(PBR_SETS.length).fill([0.58, 0.58, 0.58]), {
  [PBR.BRICK_RED]: [0.3, 0.12, 0.08], [PBR.BRICK_DARK]: [0.14, 0.08, 0.06], [PBR.ROOF_SLATE]: [0.1, 0.1, 0.11], [PBR.GRASS]: [0.1, 0.2, 0.05],
});
const FAR_GLASS = [0.3, 0.3, 0.3];
const OPEN_ROOF = /^(roof|carport)$/; // a roof on posts (MapData.js fitCanopies: its height)
/** The kit's brick (tint C, BuildingKit.js) on a wall of set `pbr` tinted `t` (bytes): the wall's own brick, red, dark or painted; on
 *  a wall of another kind the kit's red brick under its tint. k: a shade; 0.9: the kit's sheet's mean, which multiplies it. */
const BRICK_SETS = [PBR.BRICK_RED, PBR.BRICK_DARK, PBR.BRICK_PAINTED], KIT_BRICK = [0.46, 0.22, 0.16];
const brickTint = (pbr, t, k = 1) => { const m = BRICK_SETS.includes(pbr) ? FAR_ALBEDO[pbr].map((v) => v / 0.9) : KIT_BRICK; return kitTint(t.map((v, i) => Math.min(255, Math.round(v * m[i] * k)))); };
const SETBACK = 28; // m: how far behind its street a wall still gets a front (facesStreet)
/** The kit's joinery colour (window frames and sashes, doors, canopies) by facade: cream or white sash on masonry, bronze,
 * black or silver on offices, painted on houses, steel on industrial sheds. */
const FRAMES = {
  masonry: [[0.93, 0.9, 0.8], [0.95, 0.95, 0.92], [0.88, 0.84, 0.72], [0.93, 0.9, 0.8], [0.18, 0.26, 0.2]],
  office: [[0.3, 0.24, 0.17], [0.24, 0.19, 0.14], [0.1, 0.1, 0.1], [0.72, 0.73, 0.75], [0.3, 0.24, 0.17]],
  res: [[0.95, 0.95, 0.92], [0.9, 0.86, 0.74], [0.2, 0.32, 0.24], [0.18, 0.24, 0.38], [0.45, 0.16, 0.13], [0.55, 0.57, 0.55]],
  industrial: [[0.32, 0.4, 0.35], [0.12, 0.12, 0.12], [0.5, 0.52, 0.51]],
};
const frameKind = (st, use) => (use === 'industrial' || use === 'garage' ? 'industrial' : st.prewar ? 'masonry' : st.cat === 'victorian' || use === 'res' ? 'res' : 'office');
const KIT_ROOF = { deck: 'roof-deck', planter: 'roof-planter', cells: 'roof-cells', fan: 'roof-fan', dish: 'roof-dish', bulkhead: 'roof-stair-bulkhead', 'cooling-tower': 'roof-cooling-tower', hvac: 'roof-air-handler', overrun: 'roof-lift-overrun', hatch: 'roof-hatch', tank: 'roof-water-tank', antenna: 'roof-antenna-mast', skylight: 'roof-skylight', 'tank-steel': 'roof-tank-steel', chimney: 'roof-chimney', pergola: 'roof-pergola', solar: 'roof-solar-rack', condenser: 'roof-condenser', vent: 'roof-vent' }; // rooftopPiece -> the building kit's
const KIT_OPEN = /^(pergola|solar|condenser|vent|deck|planter|cells|fan|dish)$/; // small or see-through: no box stands in for it past the kit's reach
const GALVANISED = tb([0.6, 0.61, 0.6]); // the kit's air handlers and cooling towers: weathered galvanised steel, mid grey
const AWNING_STRIPE = kitTint(tintBytes({ r: 0.92, g: 0.9, b: 0.86 })); // the facade shader's awning stripe (linear)
const NULL_PLAN = { put() {}, get boxes() { return []; } }; // a 'low' tile build's (no near level)
/** A raised building's underside: plain concrete, a hair above the street where the road under it is lowered. */
const UNDER_TINT = tb([0.62, 0.61, 0.58]), UNDERSIDE = 0.05;
const CAR_PAINT = [[0.8, 0.8, 0.82], [0.08, 0.08, 0.09], [0.52, 0.53, 0.55], [0.5, 0.07, 0.06], [0.1, 0.18, 0.38], [0.92, 0.92, 0.9], [0.24, 0.26, 0.29]];
const SIDES = 1, TOP = 2, BOTTOM = 4, BACK = 8; // BuildingBuilder.bump faces
// style.massing: the relief a facade gets near the car (BuildingBuilder.relief), by its kind of building; r = massing draws
function facadeType(st, h, r) {
  const x = r();
  if (st.curtain) return x < 0.5 ? 'fins' : x < 0.82 ? 'shades' : null;
  if (st.cat === 'office') return st.win === FACADE.RIBBON ? 'ribbon' : st.win === FACADE.VERTICAL || (st.win === FACADE.OFFICE_MODERN && x < 0.6) ? 'eggcrate' : 'precast';
  if (st.cat === 'res') return h > 9 && (st.balconies || x < 0.55) ? 'balcony' : 'bands';
  if (st.cat === 'masonry') return st.pbr === PBR.STUCCO_A || st.pbr === PBR.STUCCO_B ? 'bands' : 'piers';
  if (st.cat === 'industrial') return 'columns';
  return null;
}

/**
 * Style rules (BuildingBuilder opts.style; the game passes its city's district map):
 *   oldProb(xb, zb)       probability that a building at bake-frame (xb, zb) is pre-war masonry
 *   victorianProb(xb, zb) probability that a small pre-war residential building is a painted wooden Victorian
 *   namedRe               building names that hint at a historic (pre-war) building
 *   storeProb             (opt-in, absent by default) { prewar = 0.85, other = 0.55, curtain = 0.4 }: share of street
 *                         fronts with a ground-floor shop front (lit glazing, signs, awnings) for pre-war masonry,
 *                         modern office / residential, and glass curtain walls taller than 20 m; anyType: true
 *                         also gives other OSM building types (residential, theatre, civic, ...) one (not garages,
 *                         sheds, parking, industrial)
 *   storeDressing         (opt-in, absent = true) false: no shop-front sign boards / awnings / blade signs (the random
 *                         draws stay, so everything else is built exactly as before); a function (xb, zb, length) gets
 *                         each street wall's bake-frame midpoint and length, returning false to dress that wall by hand
 *   dressedDeck           (opt-in) (xb, zb, length) => true on selected parking walls: open the floors near the
 *                         camera even without massing and leave the parked vehicles to the game
 *   massing               (opt-in, absent = false) true: crowns, lobbies, corner piers, attic parapets, base courses and
 *                         entrances (see the header; BuildingBuilder.massing); pass createFacadeMaterials massing too
 *   storeSills            (opt-in, absent = false) true: on a sloping street a shop front's sill climbs with the sidewalk
 *                         (its head stays level) until 1.5 m of glass is left; else a front whose sill is under it is wall
 *   walkupEscapes         (opt-in, absent = 0) share of the pre-war stone and stucco walk-ups (11-30 m) that get a fire
 *                         escape too (brick ones have theirs); no draw of its own
 *   entrances             (opt-in, absent = false) with kit 'upper': the building kit's entrance (a stoop, a door with a
 *                         canopy) on a building without a shop front; a pre-war one up to 30 m is a walk-up (a stoop)
 *   frontages             (opt-in, absent = false) with kit 'upper': the kit's ground floors too, but on the walls
 *                         storeDressing keeps for the game (a function that returns false for them)
 *   kitMix                (opt-in, absent = none) which of the building kit's designs a city wears: piece, shop family or
 *                         tank name -> weight factor over KitMix.js's own (0 leaves it out; no draw of its own)
 *   designs               (opt-in, absent = none) a design file (BuildingDesign.js): a building with a record gets its
 *                         design's look (wall, colour, windows, ground floor, top, ornament) after the same draws; one
 *                         without keeps the style drawn by chance
 *   farTint               (opt-in) (c, style) => c: recolours a far box's linear colour (farColour) to match a facade
 *                         look's shader recolour of the walls near
 */
export const DEFAULT_BUILDING_STYLE = {
  oldProb: () => 0.4,
  victorianProb: () => 0.3,
  namedRe: /building|hotel|bank|exchange|hall|church|theat|temple|club|lodge|house|cathedral|mission/i,
};

/** The height a building stands at: the lowest ground along its outline, so no wall ends above a falling street. */
export function footing(ring, groundAt) {
  let base = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], e = ring[(i + 1) % ring.length];
    const n = Math.max(1, Math.ceil(Math.hypot(e[0] - a[0], e[1] - a[1]) / 2.5));
    for (let s = 0; s < n; s++) base = Math.min(base, groundAt(a[0] + ((e[0] - a[0]) * s) / n, a[1] + ((e[1] - a[1]) * s) / n));
  }
  return Number.isFinite(base) ? base : 0;
}

/** The style add() picks (see the header): b, h / area (footprint()), rnd = the building's seeded RNG before add() drew from it,
 * ctx = { xb, zb } (bake frame centroid), S = the builder's style. Consumes the same draws as add(). */
export function buildingStyle(b, h, area, rnd, ctx, S = DEFAULT_BUILDING_STYLE) { return pickStyle(b, h, area, rnd, ctx, { ...DEFAULT_BUILDING_STYLE, ...(S || {}) }); }
function pickStyle(b, h, area, rnd, ctx, S = DEFAULT_BUILDING_STYLE) {
  const SP = S.storeProb || {}; // opt-in shop-front shares (see DEFAULT_BUILDING_STYLE); same random draws either way
  const t = b.t || 'yes', mat = (b.m || '').toLowerCase(), name = String(b.n || '');
  const r1 = rnd(), r2 = rnd(), r3 = rnd();
  const isRes = /^(apartments|residential|house|detached|terrace|dormitory|hostel|semidetached_house)$/.test(t);
  const isOffice = /^(office|commercial|hotel|government|bank|mixed_use|university|public|data_center)$/.test(t);
  const isInd = /^(industrial|warehouse|service|garage|garages|shed|hangar|storage_tank|manufacture|transportation|train_station)$/.test(t);
  const shop = (SP.anyType && !/^(garage|garages|shed|roof|carport|parking|industrial|warehouse)$/.test(t)) || /^(commercial|retail|mixed_use|yes|hotel|apartments|office)$/.test(t);
  const st = {
    cat: 'modern', win: FACADE.PUNCHED, store: false, pbr: PBR.CONCRETE_PANEL, tint: tb([0.85, 0.85, 0.83]),
    trimPbr: PBR.STUCCO_B, trimTint: tb([0.9, 0.88, 0.84]), basePbr: -1, baseTint: null,
    roofPbr: PBR.ROOF_TAR, roofTint: tb(pick(PAL.roof, rnd())),
    bayW: 3.2, floorH: 3.6, prewar: false, curtain: false, glassVariant: 0, glassTint: null,
    sill: true, lintel: false, depth: 0.14, cornice: false, courses: 0, fireEscape: false, balconies: false, bays: false,
    water: false,
  };
  const pOld = ctx ? S.oldProb(ctx.xb, ctx.zb) : 0.4;
  const named = S.namedRe.test(name);
  const prewar = h < 95 && !/glass|mirror/.test(mat) && (r3 < pOld || (named && h < 70 && r3 < 0.85));
  if (b.water) { Object.assign(st, { cat: 'industrial', win: -1, pbr: PBR.METAL, tint: tb([0.8, 0.8, 0.8]), floorH: 6, sill: false }); }
  else if (/glass|mirror/.test(mat) || (!prewar && ((h >= 60 && r1 < 0.6) || (h >= 28 && isOffice && r1 < 0.35) || (h >= 28 && r1 < 0.12)))) {
    Object.assign(st, { cat: 'glass', curtain: true, win: -1, bayW: 1.5, floorH: 3.9, glassVariant: Math.floor(r2 * 4), glassTint: tb(pick(PAL.glass, rnd())) });
  } else if (t === 'parking') {
    Object.assign(st, { cat: 'garage', win: FACADE.GARAGE, pbr: PBR.CONCRETE_ROUGH, tint: tb(pick(PAL.concrete, r2)), floorH: 3.1, sill: false, depth: 0.5 });
  } else if (t === 'roof' || t === 'carport' || t === 'bridge' || t === 'pavilion' || t === 'tent') {
    Object.assign(st, { cat: 'shed', win: -1, pbr: PBR.METAL, tint: tb([0.82, 0.82, 0.8]), sill: false });
  } else if (isInd && !/brick/.test(mat)) {
    const metal = r2 < 0.4;
    Object.assign(st, { cat: 'industrial', win: FACADE.INDUSTRIAL, pbr: metal ? PBR.METAL : r2 < 0.75 ? PBR.CONCRETE_ROUGH : PBR.BRICK_RED, tint: metal ? tb(pick(PAL.concrete, r3)) : tb(pick(PAL.concrete, r3)), floorH: 4.5, bayW: 4 });
  } else if (prewar || /brick|stone|sandstone|granite|marble|limestone/.test(mat)) {
    st.prewar = true; st.cornice = h > 7; st.courses = h > 14 ? 1 : 0; st.lintel = true; st.depth = 0.26; st.floorH = 3.7;
    const victorian = h <= 16.5 && (isRes || t === 'house' || (t === 'yes' && area < 320)) && r1 < (ctx ? S.victorianProb(ctx.xb, ctx.zb) : 0.3);
    if (victorian) {
      Object.assign(st, { cat: 'victorian', win: FACADE.VICTORIAN, pbr: PBR.WOOD_SIDING, tint: tb(pick(PAL.victorian, r2)), trimPbr: PBR.PLAIN, trimTint: tb([0.96, 0.95, 0.92]), bayW: 2.3, floorH: 3.3, depth: 0.16, bays: true, courses: 0 });
    } else if (/brick/.test(mat) || r1 < 0.42) {
      const k = rnd();
      Object.assign(st, {
        cat: 'masonry', pbr: k < 0.6 ? PBR.BRICK_RED : k < 0.78 ? PBR.BRICK_DARK : PBR.BRICK_PAINTED,
        win: isInd ? FACADE.INDUSTRIAL : pick([FACADE.PUNCHED, FACADE.PAIR, FACADE.PUNCHED, FACADE.SMALL, FACADE.CLASSIC], r2),
        trimPbr: PBR.CONCRETE_PANEL, trimTint: tb(pick(PAL.stone, r3)), floorH: 3.5, bayW: isInd ? 4 : 3,
      });
      st.tint = st.pbr === PBR.BRICK_PAINTED ? tb(pick(PAL.brickPaint, rnd())) : tb(pick(PAL.brickRed, rnd()));
      st.fireEscape = h >= 11 && h <= 46 && rnd() < 0.75;
    } else if (r1 < 0.78) {
      Object.assign(st, {
        cat: 'masonry', pbr: rnd() < 0.55 ? PBR.CONCRETE_PANEL : PBR.GRANITE, tint: tb(pick(PAL.stone, r2)),
        win: pick([FACADE.CLASSIC, FACADE.PUNCHED, FACADE.CLASSIC, FACADE.PAIR], rnd()), trimPbr: PBR.CONCRETE_PANEL, trimTint: tb(pick(PAL.stone, r3), 1.05),
        basePbr: PBR.GRANITE, baseTint: tb([0.55, 0.52, 0.5]), courses: h > 20 ? 2 : 1,
      });
    } else {
      Object.assign(st, { cat: 'masonry', pbr: rnd() < 0.5 ? PBR.STUCCO_A : PBR.STUCCO_B, tint: tb(pick(PAL.stucco, r2)), win: pick([FACADE.PAIR, FACADE.SMALL, FACADE.PUNCHED], rnd()), trimTint: tb([0.96, 0.95, 0.92]), floorH: 3.3 });
    }
  } else if (isRes || (h < 60 && r1 < 0.3)) {
    const modern = rnd() < 0.7;
    Object.assign(st, modern
      ? { cat: 'res', win: FACADE.MODERN_RES, pbr: rnd() < 0.5 ? PBR.STUCCO_B : PBR.CONCRETE_PANEL, tint: tb(pick(PAL.white, r2)), floorH: 3.1, bayW: 3.4, balconies: h > 9 && rnd() < 0.55, sill: false, depth: 0.12 }
      : { cat: 'res', win: pick([FACADE.PAIR, FACADE.SMALL], r2), pbr: rnd() < 0.5 ? PBR.STUCCO_A : PBR.BRICK_PAINTED, tint: tb(pick(PAL.stucco, r3)), floorH: 3.0, bayW: 3.2, depth: 0.16 });
  } else {
    const k = rnd();
    Object.assign(st, {
      cat: 'office', pbr: k < 0.5 ? PBR.CONCRETE_PANEL : k < 0.8 ? PBR.CONCRETE_ROUGH : PBR.GRANITE, tint: tb(pick(PAL.concrete, r2)),
      win: pick([FACADE.RIBBON, FACADE.OFFICE_MODERN, FACADE.VERTICAL, FACADE.PUNCHED, FACADE.OFFICE_MODERN], r3), floorH: 3.8, depth: 0.14, sill: false,
    });
    if (st.win === FACADE.VERTICAL) st.depth = 0.32;
  }
  st.store = shop && h > 3.6 && !b.mh && !b.water && !st.curtain && st.cat !== 'garage' && st.cat !== 'shed' && st.cat !== 'industrial'
    && (st.prewar || st.cat === 'office' || st.cat === 'res' ? rnd() < (st.prewar ? SP.prewar ?? 0.85 : SP.other ?? 0.55) : false);
  if (st.curtain) st.store = h > 20 && rnd() < (SP.curtain ?? 0.4);
  if (b.lv > 0 && h / b.lv > 2.6 && h / b.lv < 6) st.floorH = h / b.lv;
  // OSM colour tags
  const tag = parseColour(b.c);
  if (tag && !st.curtain) { const c = new THREE.Color().setRGB(st.tint[0] / 255, st.tint[1] / 255, st.tint[2] / 255).lerp(tag, 0.6); st.tint = tintBytes(c); }
  const rtag = parseColour(b.rc);
  if (rtag) st.roofTint = tintBytes(rtag);
  else if (st.cat === 'res' || st.curtain) st.roofTint = tb(pick([[0.88, 0.88, 0.86], [0.5, 0.5, 0.5], [0.66, 0.66, 0.64]], rnd()));
  // per-building variation
  const v = 0.93 + rnd() * 0.12;
  st.tint = st.tint.map((c) => clamp(Math.round(c * v), 0, 255));
  if (S.walkupEscapes && st.cat === 'masonry' && st.prewar && h >= 11 && h <= 30 && r3 < S.walkupEscapes) st.fireEscape = true; // no draw of its own
  const d = S.designs && ctx ? designFor(S.designs, name, ctx.xb, ctx.zb) : null; // style.designs: the real building's look
  return d ? designStyle(st, d, b, h) : st;
}

// ================================================================== builder
export class BuildingBuilder {
  /**
   * @param {object} region {minX,maxX,minZ,maxZ} of the detailed city
   * @param {object} opts groundAt(x,z), streetAt(x,z) -> bool, roofBlocked(x,z,y,radius) -> bool,
   *   offset {x,z} (world -> bake frame),
   *   baseGrid [nx,nz]=[2,2], detailGrid [nx,nz]=[4,4], lodDist=700, maxWindows (instances) = 70000,
   *   style: overrides of DEFAULT_BUILDING_STYLE (era / Victorian district rules, historic-name hints),
   *   style.modelFor(b): optionally return a district model to write into the normal building batches.
   *   Its argument is { building, footprint, offset, base, near, fine, groundAt }. Any GeoBuf can be null while streaming.
   *   The base is always visible in a loaded tile. The near level adds detail. Emit heights above footprint.base, the
   *   lowest ground along the outline; groundAt(x, z) (null on flat ground) is the ground elsewhere on the lot.
   *   style.fineDist (m, off): models also get `fine`, for parts too small to see from further away than that: one mesh a
   *   quarter of a detail cell, shown within fineDist of its middle, without shadows of its own.
   *   nearDetail (true): false = skip the near-LOD outputs (real openings, window units, fire escapes, balconies) - the
   *   base and far-LOD geometry is identical either way; grid: false = no global base / detail buffers (tile builders);
   *   windowShadows (true): false = the window units cast no shadow (the shell's covers theirs at a phone's shadow size)
   */
  constructor(region, opts = {}) {
    this.region = region;
    this.style = { ...DEFAULT_BUILDING_STYLE, ...(opts.style || {}) };
    this.groundAt = opts.groundAt || null;
    this.lowered = opts.lowered || null;
    this.streetAt = opts.streetAt || null;
    this.roadAt = opts.roadAt || null; // (x, z) -> bool: the carriageway (the kit keeps stoops off it)
    this.roofBlocked = opts.roofBlocked || null;
    this.offset = opts.offset || { x: 0, z: 0 };
    this.foundation = this.groundAt ? 1 : 0;
    [this.bnx, this.bnz] = opts.baseGrid || [2, 2];
    [this.dnx, this.dnz] = opts.detailGrid || [4, 4];
    this.lodDist = opts.lodDist || 700;
    this.maxWindows = opts.maxWindows ?? 70000;
    this.detailFloors = opts.detailFloors ?? 6; // real openings on the lowest N floors (street level); texture windows above
    this.nearDetail = opts.nearDetail !== false;
    this.winShadows = opts.windowShadows !== false;
    this.heights = opts.heights || null; // BuildingHeights (style.massing: party walls, the sky occlusion)
    this.roofKit = opts.roofKit || null; // style.massing: { [piece name]: (buf, x, z, y, sx, sz, sy, ang) => void } (rooftopPiece)
    this.kit = (this.style.massing === true || this.style.kit === 'upper') && opts.kit ? opts.kit : null; // the building kit (loadBuildingKit; with style.massing, or style.kit 'upper': all but the ground-floor frontages and the window add-ons, a city that dresses those itself): a KitPlan per detail cell
    this.base = [];
    this.cells = [];
    if (opts.grid !== false) for (let i = 0; i < this.bnx * this.bnz + 4; i++) this.base.push(new GeoBuf(4096));
    const room = this.dnx * this.dnz > 200 ? 64 : 2048; // (they grow; a large map's thousand cells are mostly empty)
    if (opts.grid !== false) for (let k = 0; k < this.dnz; k++) for (let i = 0; i < this.dnx; i++) {
      this.cells.push({
        near: new GeoBuf(room), far: new GeoBuf(room / 2), wins: new WinBuf(), rel: new RelBuf(room / 2), kit: this.kit ? new KitPlan() : null,
        cx: region.minX + ((i + 0.5) * (region.maxX - region.minX)) / this.dnx, cz: region.minZ + ((k + 0.5) * (region.maxZ - region.minZ)) / this.dnz,
      });
    }
    this.colliders = []; // [outer, holes, mh, h, base]
    this.count = 0; this.skipped = 0; this.detailed = 0; this.windowCount = 0;
    this.samples = []; // debug: per-building style summary (dev pages)
    this._v2 = (p) => new THREE.Vector2(p[0], p[1]);
  }
  inRegion(x, z) { const r = this.region; return x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ; }
  /** Index of the base chunk (bnx x bnz in the region, then the 4 outer sectors) holding a building centred at (x, z). */
  baseIndex(x, z) {
    const r = this.region;
    if (this.inRegion(x, z)) {
      const i = clamp(Math.floor(((x - r.minX) / (r.maxX - r.minX)) * this.bnx), 0, this.bnx - 1);
      const k = clamp(Math.floor(((z - r.minZ) / (r.maxZ - r.minZ)) * this.bnz), 0, this.bnz - 1);
      return k * this.bnx + i;
    }
    const cx = (r.minX + r.maxX) / 2, cz = (r.minZ + r.maxZ) / 2, dx = x - cx, dz = z - cz;
    return this.bnx * this.bnz + (Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 0 : 1) : dz > 0 ? 2 : 3);
  }
  /** Index + centre of the detail cell (dnx x dnz over the region) of a point. */
  cellIndex(x, z) {
    const r = this.region;
    const i = clamp(Math.floor(((x - r.minX) / (r.maxX - r.minX)) * this.dnx), 0, this.dnx - 1);
    const k = clamp(Math.floor(((z - r.minZ) / (r.maxZ - r.minZ)) * this.dnz), 0, this.dnz - 1);
    return k * this.dnx + i;
  }
  cellCentre(key) {
    const r = this.region, i = key % this.dnx, k = Math.floor(key / this.dnx);
    return [r.minX + ((i + 0.5) * (r.maxX - r.minX)) / this.dnx, r.minZ + ((k + 0.5) * (r.maxZ - r.minZ)) / this.dnz];
  }
  baseFor(x, z) {
    const r = this.region;
    if (this.inRegion(x, z)) {
      const i = clamp(Math.floor(((x - r.minX) / (r.maxX - r.minX)) * this.bnx), 0, this.bnx - 1);
      const k = clamp(Math.floor(((z - r.minZ) / (r.maxZ - r.minZ)) * this.bnz), 0, this.bnz - 1);
      return this.base[k * this.bnx + i];
    }
    const cx = (r.minX + r.maxX) / 2, cz = (r.minZ + r.maxZ) / 2, dx = x - cx, dz = z - cz;
    const s = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 0 : 1) : dz > 0 ? 2 : 3;
    return this.base[this.bnx * this.bnz + s];
  }
  cellFor(x, z) {
    const r = this.region;
    const i = clamp(Math.floor(((x - r.minX) / (r.maxX - r.minX)) * this.dnx), 0, this.dnx - 1);
    const k = clamp(Math.floor(((z - r.minZ) / (r.maxZ - r.minZ)) * this.dnz), 0, this.dnz - 1);
    return this.cells[k * this.dnx + i];
  }
  /** The buffer for a model's smallest parts (style.fineDist) by the quarter of its detail cell the model stands in. */
  fineFor(cell, [x, z]) {
    const key = (x > cell.cx ? 1 : 0) + (z > cell.cz ? 2 : 0), r = this.region;
    const list = cell.fine ||= [];
    return (list[key] ||= { buf: takeGeoBuf(1024), x: cell.cx + ((x > cell.cx ? 1 : -1) * (r.maxX - r.minX)) / this.dnx / 4, z: cell.cz + ((z > cell.cz ? 1 : -1) * (r.maxZ - r.minZ)) / this.dnz / 4 }).buf;
  }
  /**
   * The cell's fine buffers as levels of their own inside its near group: each shows within style.fineDist of the middle of
   * its quarter, casts no shadow (the shell and the near level do) and is freed with the near group. Returns their meshes.
   */
  fineLevels(c, mats, near) {
    const out = [];
    for (const q of c.fine || []) {
      const m = q && q.buf.build(mats, 'buildings-near-walls');
      if (m) {
        const lod = new THREE.LOD();
        lod.name = 'buildings-fine'; lod.position.set(q.x - c.cx, 0, q.z - c.cz);
        m.castShadow = false; m.position.set(-q.x, -40, -q.z); m.updateMatrix();
        lod.addLevel(m, 0); lod.addLevel(new THREE.Object3D(), this.style.fineDist, 0.05);
        lod.updateMatrix(); near.add(lod); out.push(m);
      }
      if (q) releaseGeoBuf(q.buf);
    }
    c.fine = null;
    return out;
  }
  isStreet(x, z) { return this.streetAt ? !!this.streetAt(x, z) : true; }
  /**
   * Does wall f front a street: a road or a sidewalk 4.5 m out from its middle, or (style.massing, which knows the
   * neighbours' heights) up to SETBACK m out over a lawn, a forecourt or a car park with no building between.
   */
  facesStreet(f) {
    if (this.isStreet(f.mx + f.ox * 4.5, f.mz + f.oz * 4.5)) return true;
    const H = this.style.massing === true && this.heights;
    if (!H) return false;
    const top = (this.groundAt ? this.groundAt(f.mx, f.mz) : 0) + 2;
    for (let d = 8; d <= SETBACK; d += 4) {
      const x = f.mx + f.ox * d, z = f.mz + f.oz * d;
      if (this.isStreet(x, z)) return true;
      if (H.top(x, z) > top) return false;
    }
    return false;
  }

  /**
   * Wall i of ring shows from a street though it does not face one: a wall round the corner from a street front, open (no
   * neighbour over 3 m) for 2.4 m before its first 6 m from that corner. With the building kit it gets real windows too.
   */
  sideWall(ring, i) {
    const n = ring.length, f = frame(ring[i], ring[(i + 1) % n], true);
    if (!f || f.L <= 3 || f.L > 60 || this.facesStreet(f)) return false;
    for (const [j, s0, k] of [[(i + n - 1) % n, 0, 1], [(i + 1) % n, f.L, -1]]) {
      const g = frame(ring[j], ring[(j + 1) % n], true);
      if (!g || g.L < 3 || Math.abs(g.dx * f.dx + g.dz * f.dz) > 0.5 || !this.facesStreet(g)) continue;
      const top = (this.groundAt ? this.groundAt(f.mx, f.mz) : 0) + 3;
      if (!this.heights || [1, 3.5, 6].every((d) => { const s = s0 + k * Math.min(d, f.L); return [1.2, 2.4].every((e) => this.heights.top(f.ax + f.dx * s + f.ox * e, f.az + f.dz * s + f.oz * e) <= top); })) return true;
    }
    return false;
  }

  /**
   * Footprint of a building as add() would build it, without any geometry: { outer (CCW), holes (CW), h, mh, area,
   * c (centroid), base (ground height of the lowest outline point) }, or null when add() would skip it (claimed by a
   * landmark, broken ring, < 3 m2). The colliders are [outer, holes, mh, h, base] (MapWorld registers them globally
   * when buildings are streamed per tile).
   */
  footprint(b) {
    if (b._lm) return null;
    const outer0 = sanitizeRing(b.p);
    if (!outer0) return null;
    let h = Number(b.h); if (!isFinite(h) || h <= 0) h = 10;
    h = clamp(h, 2.5, 600);
    let mh = Number(b.mh) || 0; mh = clamp(mh, 0, h - (OPEN_ROOF.test(b.t || '') ? 0.2 : 1));
    const outer = signedArea(outer0) > 0 ? outer0 : outer0.slice().reverse();
    const holes = (b.hl || []).map((hr) => sanitizeRing(hr)).filter((hr) => hr && Math.abs(signedArea(hr)) > 2)
      .map((hr) => (signedArea(hr) < 0 ? hr : hr.slice().reverse()));
    const area = Math.abs(signedArea(outer)) - holes.reduce((a, hr) => a + Math.abs(signedArea(hr)), 0);
    if (area < 3) return null;
    const c = centroid(outer);
    if (mh > 0 && this.lowered && this.lowered(c[0], c[1])) mh = UNDERSIDE;
    const base = this.groundAt ? footing(outer, this.groundAt) : 0;
    return { outer, holes, h, mh, area, c, base };
  }

  /**
   * The colour a building shows from far away (linear RGB 0..1, FarBuildings.js): its wall set's mean albedo times its
   * tint, or its curtain wall's glass. rnd: the generator add() would get (the same style is drawn). style.farTint(c, st)
   * (opt-in) recolours it as a facade look recolours the walls near (samples/shared/building-looks.js).
   */
  farColour(b, fp, rnd) {
    const st = pickStyle(b, fp.h, fp.area, rnd, { xb: fp.c[0] + this.offset.x, zb: fp.c[1] + this.offset.z }, this.style);
    const t = (st.curtain && st.glassTint) || st.tint, a = st.curtain ? FAR_GLASS : FAR_ALBEDO[st.pbr] || FAR_ALBEDO[PBR.PLAIN];
    const c = [a[0] * t[0] / 255, a[1] * t[1] / 255, a[2] * t[2] / 255];
    return this.style.farTint ? this.style.farTint(c, st) : c;
  }

  /**
   * A building's facade grid as add() draws it (rnd: the generator add() would get): { bayW (an edge of fp.outer L long
   * has max(1, round(L / bayW)) equal bays from its first corner), fh (floor lines every fh up from fp.base), windows
   * (false: plain walls), curtain, relief (fire escapes or balconies stand off its street walls) }.
   */
  grid(b, fp, rnd) {
    const st = pickStyle(b, fp.h, fp.area, rnd, { xb: fp.c[0] + this.offset.x, zb: fp.c[1] + this.offset.z }, this.style);
    return { bayW: st.bayW, fh: fp.h / Math.max(1, Math.round(fp.h / st.floorH)), windows: st.win >= 0 || st.curtain, curtain: st.curtain, relief: !!(st.fireEscape || st.balconies) };
  }

  /** b: {p, hl?, h, mh?, lv?, t?, r?, rh?, c?, m?, rc?, n?, lod?}; rnd: seeded RNG; fp: footprint(b) if already known */
  add(b, rnd, fp = null) {
    this.lastDetailed = false;
    if (b._lm) return false; // claimed by a hand-modelled landmark (a MapWorld plugin's beforeBuildings hook)
    const F = fp || this.footprint(b);
    if (!F) { this.skipped++; return false; }
    const { outer, holes, h, mh, area, c, base } = F;
    const model = !b.lod && this.style.modelFor?.(b);
    if (model) {
      const shell = this.baseFor(c[0], c[1]);
      const cell = this.inRegion(c[0], c[1]) ? this.cellFor(c[0], c[1]) : null;
      const near = this.nearDetail ? cell?.near : null;
      const fine = near && this.style.fineDist && !(near instanceof NullBuf) ? this.fineFor(cell, c) : null;
      const start = shell.n, detail = near?.n, small = fine?.n;
      model({ building: b, footprint: F, offset: this.offset, base: shell instanceof NullBuf ? null : shell, near, fine, groundAt: this.groundAt });
      shell.lift(start, base);
      if (near) near.lift(detail, base);
      if (fine) fine.lift(small, base);
      if (cell) cell.keep = true; // the low tile must register its additive detail cell
      this.lastDetailed = !!cell;
      this.colliders.push([outer, holes, mh, h, base]);
      this.count++;
      return true;
    }
    const st = pickStyle(b, h, area, rnd, { xb: c[0] + this.offset.x, zb: c[1] + this.offset.z }, this.style);
    const seed = rnd();
    const B = this.baseFor(c[0], c[1]);
    // style.massing (opt-in) draws from its own generator: everything else is built from the same draws as without it
    const mass = this.style.massing === true, rm = mass ? mulberry32(((seed * 4294967296) >>> 0) ^ 0x9e3779b9) : null;
    // a parking deck the map names as one ("... Parking Deck", "... Garage") is built as one
    if (mass && !st.design && !st.curtain && st.cat !== 'garage' && h > 5 && /parking|\bdeck\b|\bgarage\b/i.test(String(b.n || '')) && !/^(house|apartments|residential|dormitory)$/.test(b.t || '')) {
      Object.assign(st, { cat: 'garage', win: FACADE.GARAGE, pbr: PBR.CONCRETE_ROUGH, tint: tb(pick(PAL.concrete, rm())), floorH: 3.1, sill: false, depth: 0.5,
        store: false, prewar: false, cornice: false, courses: 0, fireEscape: false, balconies: false, bays: false });
    }
    // with the building kit, most small houses drawn as new flats (one window a bay, floor to ceiling) are houses with sashes
    if (mass && this.kit && !st.design && !b.lod && st.win === FACADE.MODERN_RES && h < 10 && area < 420 && /^(house|detached|semidetached_house|bungalow|terrace)$/.test(b.t || '') && khash(seed, 590) < 0.8) {
      Object.assign(st, { win: khash(seed, 592) < 0.6 ? FACADE.SMALL : FACADE.PAIR, bayW: 3.2, balconies: false, sill: true });
    }
    // a house: a pitched roof where the map gives none, a porch, a chimney, a foundation course
    const house = mass && !b.lod && mh < 0.5 && h < 14 && area < 400 && (st.cat === 'victorian' || ((st.cat === 'res' || st.cat === 'masonry') && st.win !== FACADE.MODERN_RES && /^(house|detached|terrace|semidetached_house|residential|bungalow)$/.test(b.t || '')));
    let floors = Math.max(1, Math.round(h / st.floorH));
    let fh = h / floors;
    const u0 = Math.floor(seed * 4);

    // ---- roof shape
    let rs = (b.r || (house && h >= 4.5 && outer.length <= 8 ? (outer.length === 4 && rm() < 0.35 ? 'hipped' : 'gabled') : '')).toLowerCase();
    let roofH = 0;
    const convex = isConvex(outer);
    const minW = minWidth(outer);
    if (rs && rs !== 'flat') {
      if (/^(pyramidal|cone|dome|onion|round)$/.test(rs)) {
        const tall = h - mh > 2.2 * Math.sqrt(area);
        roofH = Number(b.rh) > 0 ? Number(b.rh) : tall ? (h - mh) * 0.85 : clamp(0.45 * Math.sqrt(area), 1.5, (h - mh) * 0.6);
        if (!starShaped(outer, c) || holes.length) { rs = ''; roofH = 0; }
      } else if (/^(gabled|hipped|half-hipped|gambrel|mansard|saltbox|quadruple_saltbox|side_hipped)$/.test(rs) && convex && !holes.length) {
        roofH = Number(b.rh) > 0 ? Number(b.rh) : clamp(0.32 * minW, 1.2, 7);
      } else if (rs === 'skillion' && !holes.length) {
        roofH = Number(b.rh) > 0 ? Number(b.rh) : clamp(0.15 * minW, 0.8, 3);
      } else { rs = ''; }
      roofH = Math.min(roofH, (h - mh) * 0.9);
      if (house && !b.r) roofH = Math.min(roofH, h - 3, 4);
    } else rs = '';
    const wallTop = h - roofH;
    let ring = outer, topH = null;
    if ((rs && /^(gabled|half-hipped|gambrel|saltbox|side_hipped)$/.test(rs)) || (rs && /^(hipped|mansard|quadruple_saltbox)$/.test(rs) && outer.length !== 4)) {
      const ax = longAxis(outer), nx = -ax[1], nz = ax[0];
      let dmax = 0;
      for (const p of outer) dmax = Math.max(dmax, Math.abs((p[0] - c[0]) * nx + (p[1] - c[1]) * nz));
      if (dmax < 0.5) rs = ''; else {
        ring = insertRidgePoints(outer, c, nx, nz);
        topH = (x, z) => wallTop + roofH * (1 - Math.abs((x - c[0]) * nx + (z - c[1]) * nz) / dmax);
        rs = 'gabled';
      }
    } else if (rs === 'skillion') {
      const ax = longAxis(outer), nx = -ax[1], nz = ax[0];
      let d0 = Infinity, d1 = -Infinity;
      for (const p of outer) { const d = (p[0] - c[0]) * nx + (p[1] - c[1]) * nz; d0 = Math.min(d0, d); d1 = Math.max(d1, d); }
      if (d1 - d0 < 0.5) rs = ''; else topH = (x, z) => wallTop + roofH * (((x - c[0]) * nx + (z - c[1]) * nz - d0) / (d1 - d0));
    }
    if (!rs) roofH = 0;
    const flatTop = rs ? wallTop : h;
    // with the building kit a house has real windows and a front door: whole storeys up to its eaves
    const home = !!(this.kit && house && wallTop >= 2.6 && this.style.massing === true);
    if (home && rs) { floors = Math.max(1, Math.round(wallTop / 3)); fh = Math.min(wallTop / floors, 3.2); }
    // style.massing (opt-in): a parapet that reads from the street (a plain attic band under a coping that grows with
    // it), on glass towers a crown screen that rises past the roof and hides the plant (the top is a band against the
    // sky, not a razor-thin edge); M: the massing details of a building standing on the ground (massing())
    const M = mass && !b.lod && !rs && mh < 0.5;
    const parapet = !rs && h - mh > 7 && area > 60 && b.t !== 'roof' && st.cat !== 'shed'
      ? (!mass ? clamp(0.6 + h * 0.004, 0.7, 1.6) : st.curtain && h >= 60 ? clamp(h * 0.035, 3, 9) : clamp(0.9 + h * 0.006, 1, 2.2)) * (b.lod ? 0.8 : 1) : 0;

    // ---- detail decision (real openings, instanced windows)
    const cell = !b.lod && this.inRegion(c[0], c[1]) ? this.cellFor(c[0], c[1]) : null;
    let detailed = false;
    const ctx0 = { est: 0 };
    // style.massing's near level (relief, open parking decks, porches; streamed with the near detail of the cell)
    const nearM = mass && cell && mh < 0.5;
    const garage = cell && mh < 0.5 && st.cat === 'garage' && !rs && floors >= 2;
    const dressed = garage && this.style.dressedDeck ? outer.map(([x, z], i) => {
      const [u, v] = outer[(i + 1) % outer.length];
      return this.style.dressedDeck((x + u) * 0.5 + this.offset.x, (z + v) * 0.5 + this.offset.z, Math.hypot(u - x, v - z));
    }) : null;
    const deck = garage && (nearM || dressed?.some(Boolean));
    const ft = nearM && !rs ? facadeType(st, h, rm) : null;
    const side = this.kit && nearM && !st.curtain && st.win >= 0 && !deck ? outer.map((_, i) => this.sideWall(outer, i)) : null; // walls down an alley (sideWall)
    if (cell && !st.curtain && st.win >= 0 && (!rs || home) && !deck) {
      let est = 0;
      const rects = WIN_RECTS[st.win].length;
      for (let i = 0; i < outer.length; i++) {
        const a = outer[i], e = outer[(i + 1) % outer.length], L = Math.hypot(e[0] - a[0], e[1] - a[1]);
        const fr = L >= 2.5 ? frame(a, e, true) : null;
        if (fr && (this.facesStreet(fr) || (side && side[i]))) est += Math.max(1, Math.round(L / st.bayW)) * rects * Math.max(1, Math.min(this.detailFloors, Math.round(flatTop / fh)) - Math.ceil(mh / fh));
      }
      detailed = est <= 2600 && this.windowCount + est <= this.maxWindows;
      if (detailed) { this.windowCount += est; ctx0.est = est; } // reserved; corrected below with the real count
    }
    const starts = { B: B.n, near: cell ? cell.near.n : 0, far: cell ? cell.far.n : 0, wins: cell ? cell.wins.n : 0, rel: cell ? cell.rel.n : 0 };
    const ctx = { b, st, h, mh, fh, floors, u0, seed, base, rnd, rm, flatTop, wallTop, parapet, B, cell, detailed, outer, holes, area, c, pitched: !!rs || house, house: home };
    const towers = this.kit && nearM && st.curtain && !rs;
    ctx.kit = (this.kit && detailed && (!rs || home)) || towers ? this.kitFor(ctx) : null; // the building kit's plan and rules for this building
    if (home && ctx.kit) ctx.kit.home = homePlan(this, ctx, ring.map((p, i) => frame(p, ring[(i + 1) % ring.length], true)).filter(Boolean));
    const segInfo = [];

    // ---- walls
    const yBot = mh > 0 ? mh : -this.foundation;
    // overhang heights (absolute) for the facade AO band: under the cornice, under the shop signs / awnings
    const corniceP = clamp(0.35 + h * 0.008, 0.4, 1.1);
    const aoTop = !b.lod && !st.curtain && st.cornice && !rs ? base + flatTop - 0.25 - corniceP * 0.9 : -1e4;
    const aoStore = base + WIN_RECTS[FACADE.STOREFRONT][0][3] * fh + 0.14;
    // a glass tower stands on a recessed lobby: the glass line 1.8 m in, columns at the face, a soffit over the sidewalk
    let lobby = M && st.curtain && h > 20 && area > 250 && convex && outer.length <= 12 ? clamp(fh * 1.3, 4.5, 6.5) : 0;
    const lobbyRing = lobby ? insetRing(outer, 1.8) : null;
    if (!lobbyRing) lobby = 0;
    const crown = M && st.curtain && h >= 30 && parapet > 0 ? fh * 1.1 : 0;
    const H = mass && !b.lod ? this.heights : null; // party walls and the sky occlusion
    if (deck) { ctx.deckD = clamp(minW / 2 - 1, 1.2, 8); ctx.deckRing = insetRing(outer, ctx.deckD); }
    const doRing = (r, isOuter) => {
      // continuous PBR u round the ring, scaled so the texture also closes at the last corner
      let per = 0; for (let i = 0; i < r.length; i++) per += Math.hypot(r[(i + 1) % r.length][0] - r[i][0], r[(i + 1) % r.length][1] - r[i][1]);
      const tile = (PBR_SETS[st.curtain ? PBR.PLAIN : st.pbr] || {}).size || 2;
      const kU = per > tile ? (Math.max(1, Math.round(per / tile)) * tile) / per : 1;
      let cum = 0;
      for (let i = 0; i < r.length; i++) {
        const a = r[i], e = r[(i + 1) % r.length];
        const f = frame(a, e, isOuter);
        if (!f) continue;
        f.wall = { u0: isOuter ? cum : -cum, sg: isOuter ? 1 : -1, k: kU, ax: f.ax, az: f.az, dx: f.dx, dz: f.dz, L: f.L, gy: this.groundAt, ao: aoTop };
        cum += f.L;
        const ya = topH && isOuter ? topH(a[0], a[1]) : flatTop, yb = topH && isOuter ? topH(e[0], e[1]) : flatTop;
        const street = isOuter && !b.lod && f.L > 3 && this.facesStreet(f);
        const seg = { f, street, ya, yb, isOuter, y0: yBot, side: false };
        if (isOuter) segInfo.push(seg);
        if (H) {
          // a party wall: no wall where a neighbour stands against it (all of it when the neighbour is as high)
          if (isOuter && !street && mh < 0.5) {
            // (asked every 2.5 m: a taller neighbour along most of a long wall left the rest of it open to an alley)
            let t = Infinity;
            for (let n = Math.max(3, Math.ceil(f.L / 2.5)), k = 0; k < n && t > yBot + 1; k++) { const s = (f.L * (k + 0.5)) / n; t = Math.min(t, H.exactTop(f.ax + f.dx * s + f.ox * 0.6, f.az + f.dz * s + f.oz * 0.6) - base); }
            if (t >= Math.max(ya, yb) + parapet - 0.05) { seg.hidden = true; continue; }
            if (t > yBot + 1) seg.y0 = t;
          }
          f.wall.sk = this.skyAt(f, H);
        }
        if (isOuter && !street && seg.y0 === yBot && f.L > 3 && (towers || (ctx.kit && detailed))) seg.side = ring === outer ? (side ? side[i] : this.sideWall(outer, i)) : this.sideWall(ring, i);
        const y0 = seg.y0;
        // occluder (OcclusionCuller): the wall as far as it is drawn at both levels: not a party wall or the part of it a
        // neighbour stands against, not over a tower's recessed lobby, not an open parking deck
        if (isOuter && B.occ && !(deck && f.L >= 4 && (nearM || dressed[i]))) B.occ.push(a[0], a[1], e[0], e[1], base + Math.max(mass ? y0 : yBot, lobby), base + Math.min(ya, yb));
        const storeLayer = st.store && street && mh < 0.5 ? FACADE.STOREFRONT : -1;
        f.wallLo = storeLayer >= 0 ? { ...f.wall, ao: aoStore } : f.wall;
        const nb = f.L >= 0.6 * st.bayW ? Math.max(1, Math.round(f.L / st.bayW)) : f.L / st.bayW;
        const bw = f.L / nb;
        // a plain plinth where the street climbs along the wall (no windows / reveals below street level)
        const gl = this.groundAt && isOuter && mh < 0.5 && !b.lod ? (s) => this.groundAt(f.ax + f.dx * s, f.az + f.dz * s) - base : null;
        const o = { gl, split: storeLayer >= 0 ? fh : null, pInfo: [-1, -1, seed, enc(st.pbr, MODE.WALLONLY)], pTint: st.tint };
        if (st.curtain) {
          o.pInfo = [-1, -1, seed, enc(PBR.GRANITE, MODE.PLAIN)]; o.pTint = tb([0.5, 0.49, 0.48]);
          // a tower's crown: its top floor and the parapet screen as one louvred plant band (the top reads against the sky)
          const yc = isOuter && crown ? flatTop - crown : Infinity;
          this.wallPieces(B, f, Math.max(y0, isOuter && lobby ? lobby : yBot), Math.min(yc, ya + (isOuter ? parapet : 0)), Math.min(yc, yb + (isOuter ? parapet : 0)), u0, bw, fh, [st.glassVariant, -1, seed, enc(PBR.PLAIN, MODE.CURTAIN)], st.glassTint, o);
          if (yc < Infinity) this.shellWall(B, f, yc, flatTop + parapet, flatTop + parapet, u0, bw, fh, [st.glassVariant, 1, seed, enc(PBR.PLAIN, MODE.CURTAIN)], st.glassTint);
          continue;
        }
        const info = [st.win, storeLayer, seed, enc(st.pbr, st.win >= 0 ? MODE.WALL : MODE.PLAIN)];
        if (deck && isOuter && f.L >= 4 && (nearM || dressed[i])) { // an open parking deck near the car, the shell far
          this.shellWall(cell.far, f, y0, ya, yb, u0, bw, fh, info, st.tint);
          if (this.nearDetail) this.deck(ctx, f, y0, i, !!dressed?.[i]);
          if (parapet > 0) this.shellWall(B, f, flatTop, flatTop + parapet, flatTop + parapet, u0, bw, fh, [-1, -1, seed, enc(st.pbr, MODE.WALLONLY)], st.tint);
        } else if (detailed && f.L >= 2.5 && (street || seg.side)) {
          this.shellWall(cell.far, f, yBot, ya, yb, u0, bw, fh, info, st.tint); // far LOD (> lodDist): one quad
          if (this.nearDetail) this.detailWall(ctx, f, yBot, flatTop, nb, bw, storeLayer, seg.side);
          if (this.nearDetail && home && Math.max(ya, yb) > flatTop + 0.05) this.shellWall(cell.near, f, flatTop, ya, yb, u0, bw, fh, [-1, -1, seed, enc(st.pbr, MODE.WALLONLY)], st.tint); // the gable over the eaves
          if (isOuter && parapet > 0) this.shellWall(B, f, flatTop, flatTop + parapet, flatTop + parapet, u0, bw, fh, [-1, -1, seed, enc(st.pbr, MODE.WALLONLY)], st.tint);
        } else if (mass && street) { // the parapet a plain attic band (no texture windows cut in half by the roof line)
          this.wallPieces(B, f, y0, ya, yb, u0, bw, fh, info, st.tint, o);
          if (isOuter && parapet > 0) this.shellWall(B, f, flatTop, flatTop + parapet, flatTop + parapet, u0, bw, fh, [-1, -1, seed, enc(st.pbr, MODE.WALLONLY)], st.tint);
        } else {
          this.wallPieces(B, f, mass ? y0 : yBot, ya + (isOuter ? parapet : 0), yb + (isOuter ? parapet : 0), u0, bw, fh, info, st.tint, o);
        }
      }
    };
    doRing(ring, true);
    for (const hr of holes) doRing(hr, false);

    // ---- parapet inner faces + coping, cornice, string courses, fascia
    const trimInfo = [-1, -1, seed, enc(st.trimPbr, MODE.PLAIN)];
    const roofInfo = [-1, -1, seed, enc(st.roofPbr, MODE.PLAIN)];
    // with the building kit, its runs in their place near the car (kitRun, kitTee)
    const K = ctx.kit;
    const ledgeB = K ? this.kitTee(ctx, (y, hgt, proj) => (hgt < 0.3 ? (K.course === 'brick-band' ? this.kitRun(ctx, 'brick-band', y - 0.04, 1, 1, 1, 0.5, K.tC) : K.course === 'string-fret' ? this.kitRun(ctx, 'string-fret', y - 0.035, 1, 1) : this.kitRun(ctx, 'string-course', y, hgt / 0.26, proj / 0.09, 2.5)) : this.kitRun(ctx, 'cornice-modern', y, hgt / 0.35, proj / 0.62, 3)), false) : B;
    if (parapet > 0) this.parapet(B, outer, flatTop, parapet, [-1, -1, seed, enc(st.pbr, MODE.WALLONLY)], st.tint, trimInfo, st.trimTint, !b.lod, mass, K && !b.lod ? this.kitTee(ctx, (yc, ct) => this.kitRun(ctx, 'parapet-coping', yc - 0.1 * ct / 0.16, ct / 0.16, 1, 4), false) : B);
    else if (!rs && !b.lod && st.cat !== 'shed' && h > 4) this.ledge(ledgeB, outer, flatTop - 0.35, 0.35, 0.18, trimInfo, st.trimTint);
    if (!b.lod && !st.curtain) {
      if (st.cornice && !rs) {
        const P = clamp(0.35 + h * 0.008, 0.4, 1.1);
        this.cornice(K ? this.kitTee(ctx, (y, p) => kitCornice(this, ctx, y, p)) : B, outer, flatTop - 0.25 - P * 0.9, P, P * 0.9, trimInfo, st.trimTint);
      }
      if (st.courses > 0 && floors >= 3) {
        const every = st.courses >= 2 ? Math.max(3, Math.round(floors / 4)) : floors > 6 ? Math.round(floors / 2) : 99;
        for (let f = 1; f < floors - 1; f++) {
          if (f !== 1 && f % every !== 0) continue;
          const y = f * fh - 0.08;
          if (y < mh + 1) continue;
          this.ledge(ledgeB, outer, y, 0.26, 0.09, trimInfo, st.trimTint);
        }
      }
    }
    if (K && !b.lod && parapet > 0) kitCrown(this, ctx);
    if (M) this.massing(ctx, B, segInfo, yBot, lobby, lobbyRing, trimInfo);
    if (mh > 1.8 && !b.lod && OPEN_ROOF.test(b.t || '')) this.canopyPosts(B, outer, mh, Number(b.up) || 0, minW, area, seed);
    if (towers && this.nearDetail) kitTower(this, ctx, segInfo, { lobby, ring: lobbyRing, crown, frame });
    if (ft && this.nearDetail && !towers) this.relief(ctx, cell.rel, segInfo, ft, lobby);
    if (house) this.house(ctx, B, nearM && this.nearDetail ? cell.rel : null, segInfo, rs, wallTop, roofH, topH, ring);
    const nearOut = deck || (nearM && !!(ft || house || M)); // what this building puts in its cell's near level
    if (nearOut) cell.keep = true;

    // ---- roof
    if (!rs) {
      this.flatPolygon(B, outer, holes, flatTop, roofInfo, st.roofTint, true);
    } else if (rs === 'gabled' || rs === 'skillion') {
      // eaves: the roof overhangs the walls (0.35 m) and gets a fascia + soffit, so its edge has thickness
      const ov = b.lod ? 0 : 0.35, ringO = ov ? offsetRing(ring, ov) : ring;
      const pieces = rs === 'gabled' ? splitByRidge(ringO, c, longAxis(outer)) : [ringO];
      for (const pc of pieces) this.heightPolygon(B, pc, topH, [-1, -1, seed, enc(PBR.ROOF_SLATE, MODE.PLAIN)], tb(pick(PAL.pitched, rnd())));
      if (ov) this.eaves(B, ring, ringO, (p) => topH(p[0], p[1]), seed, st);
    } else if (/^(hipped|mansard|quadruple_saltbox)$/.test(rs) && outer.length === 4) {
      this.hipRoof(B, outer, wallTop, roofH, [-1, -1, seed, enc(PBR.ROOF_SLATE, MODE.PLAIN)], tb(pick(PAL.pitched, rnd())), b.lod ? 0 : 0.35, seed, st);
    } else {
      const prof = rs === 'dome' || rs === 'round' || rs === 'onion' ? [[1, 0], [0.92, 0.38], [0.71, 0.71], [0.38, 0.92], [0, 1]] : [[1, 0], [0, 1]];
      const tall = rs === 'pyramidal' && h > 60;
      this.taperRoof(B, outer, c, wallTop, roofH, prof, tall ? [-1, -1, seed, enc(st.pbr, MODE.PLAIN)] : [-1, -1, seed, enc(PBR.ROOF_SLATE, MODE.PLAIN)], tall ? st.tint : tb(pick(PAL.pitched, rnd())));
    }
    if (mh > 0) this.flatPolygon(B, outer, holes, mh, [-1, -1, seed, enc(PBR.CONCRETE_ROUGH, MODE.PLAIN)], UNDER_TINT, false); // the underside: plain concrete

    // ---- extras
    if (!b.lod) {
      if (!rs && h > 6 && area > 60 && b.t !== 'roof' && st.cat !== 'shed') this.rooftop(ctx, B, outer, holes, flatTop, area, h, rnd, seed, st);
      for (const sg of segInfo) {
        // street height above the base along this wall (signs / awnings / bays never end up under the sidewalk)
        const gl = this.groundAt ? (s) => this.groundAt(sg.f.ax + sg.f.dx * s, sg.f.az + sg.f.dz * s) - base : () => 0;
        // style.storeDressing === false (opt-in): same random draws, nothing emitted (a game dresses its own shop fronts)
        // style.massing: the shop fronts' signs and awnings are near-level detail (they do not read from afar)
        // (with the building kit, the sign, awning and blade sign are its pieces near the car, these quads beyond: KitPlan)
        if (sg.street && st.store && !lobby && mh < 0.5 && floors >= 1 && sg.f.L >= 4) {
          const f = sg.f, keep = this.style.storeDressing !== false && !this.reservedFront(f);
          const out = keep ? (ctx.kit ? cell : B) : (this._nullSink || (this._nullSink = new NullBuf()));
          this.storefront(out, f, st, fh, rnd, seed, u0, gl, keep ? ctx.kit : null);
        }
        if (st.bays && sg.street && sg.f.L >= 4.5 && sg.f.L <= 16 && floors >= 2 && rnd() < 0.85) this.bayWindow(B, sg.f, st, fh, floors, flatTop, seed, gl, ctx.kit);
      }
      if (this.nearDetail && detailed && st.fireEscape && floors >= 3) {
        const cands = segInfo.filter((sg) => sg.street && sg.f.L >= 3 * st.bayW);
        if (cands.length) this.fireEscape(cell.near, pick(cands, rnd()).f, st, fh, floors, flatTop, rnd, base, ctx.kit);
      }
      if (this.nearDetail && detailed && st.balconies && floors >= 3 && ft !== 'balcony') for (const sg of segInfo) if (sg.street && sg.f.L >= 6) this.balconies(cell.near, sg.f, st, fh, floors, flatTop, rnd, seed, ctx.kit);
    }

    // ---- lift everything this building emitted onto its ground height
    if (base) {
      B.lift(starts.B, base);
      if (cell) { cell.near.lift(starts.near, base); cell.far.lift(starts.far, base); cell.wins.lift(starts.wins, base); cell.rel.lift(starts.rel, base); }
    }
    if (detailed) { this.detailed++; this.windowCount += cell.wins.n - starts.wins - ctx0.est; }
    this.colliders.push([outer, holes, mh, h, base]);
    if (!b.lod && this.samples.length < 6000) this.samples.push({ x: +c[0].toFixed(1), z: +c[1].toFixed(1), y: +base.toFixed(1), h, cat: st.cat, pbr: st.pbr, win: st.win, detailed, fire: !!(detailed && st.fireEscape), store: st.store, n: b.n || '', ft: ft || '', col: st.curtain ? st.glassTint : st.tint, design: !!st.design });
    this.count++;
    this.lastDetailed = detailed || nearOut; // the tile streamer builds the cell's near level for it
    return true;
  }

  // ---------------------------------------------------------------- walls
  /** Flat wall quad (per-vertex top heights for gables). info[0] window layer, [1] storefront layer. */
  shellWall(buf, f, y0, ya, yb, u0, bw, fh, info, tint, wall = f.wall) {
    const nb = f.L / bw, xa = f.ax + f.dx * 0, za = f.az + f.dz * 0, xb = f.ax + f.dx * f.L, zb = f.az + f.dz * f.L, ua = u0 + f.uDir0 * nb, ub = u0 + f.uDir1 * nb;
    buf.wall = wall || null;
    const k0 = buf.v(xa, y0, za, f.ox, 0, f.oz, ua, y0 / fh, info, tint), k1 = buf.v(xb, y0, zb, f.ox, 0, f.oz, ub, y0 / fh, info, tint);
    const k2 = buf.v(xb, yb, zb, f.ox, 0, f.oz, ub, yb / fh, info, tint), k3 = buf.v(xa, ya, za, f.ox, 0, f.oz, ua, ya / fh, info, tint);
    buf.wall = null;
    buf.quad(k0, k1, k2, k3);
  }
  /**
   * Shell wall in pieces: where the street rises along the wall (o.gl(s) = street height above the building
   * base) the part below street level + 0.4 m becomes a plain plinth in ~4 m slices, so texture windows never
   * show under the sidewalk; o.split (shop-front line) splits the wall for the AO band under the shop signs.
   */
  wallPieces(buf, f, y0, ya, yb, u0, bw, fh, info, tint, o) {
    const L = f.L;
    let slices = null;
    if (o.gl && y0 < 0) {
      const n = Math.max(1, Math.ceil(L / 5));
      let any = false;
      slices = [];
      for (let k = 0; k < n; k++) {
        const sa = (L * k) / n, sb = (L * (k + 1)) / n;
        const g = Math.max(o.gl(sa), o.gl(sb), o.gl((sa + sb) / 2));
        slices.push([sa, sb, g > 0.12 ? g + 0.4 : 0]);
        if (g > 0.12) any = true;
      }
      if (!any) slices = null;
    }
    if (!slices && o.split == null) { this.shellWall(buf, f, y0, ya, yb, u0, bw, fh, info, tint); return; }
    if (!slices) slices = [[0, L, 0]];
    const U = (s) => u0 + (f.uDir0 * (L - s) + f.uDir1 * s) / bw;
    const rect = (sa, sb, yA, tA, tB, inf, tn, wall) => { // (no arrays: a wall has a slice every 5 m)
      if (Math.min(tA, tB) - yA < 0.02) return;
      buf.wall = wall || null;
      const xa = f.ax + f.dx * sa, za = f.az + f.dz * sa, xb = f.ax + f.dx * sb, zb = f.az + f.dz * sb, ua = U(sa), ub = U(sb);
      const k0 = buf.v(xa, yA, za, f.ox, 0, f.oz, ua, yA / fh, inf, tn), k1 = buf.v(xb, yA, zb, f.ox, 0, f.oz, ub, yA / fh, inf, tn);
      const k2 = buf.v(xb, tB, zb, f.ox, 0, f.oz, ub, tB / fh, inf, tn), k3 = buf.v(xa, tA, za, f.ox, 0, f.oz, ua, tA / fh, inf, tn);
      buf.wall = null;
      buf.quad(k0, k1, k2, k3);
    };
    for (const [sa, sb, pt] of slices) {
      const tA = ya + ((yb - ya) * sa) / L, tB = ya + ((yb - ya) * sb) / L;
      let yS = y0;
      if (pt > y0 + 0.05) { const top = Math.min(pt, tA, tB); rect(sa, sb, y0, top, top, o.pInfo, o.pTint, f.wallLo || f.wall); yS = top; }
      const sp = o.split;
      if (sp != null && sp > yS + 0.05 && sp < Math.min(tA, tB) - 0.05) {
        rect(sa, sb, yS, sp, sp, info, tint, f.wallLo || f.wall);
        rect(sa, sb, sp, tA, tB, info, tint, f.wall);
      } else rect(sa, sb, yS, tA, tB, info, tint, sp != null && yS < sp ? f.wallLo || f.wall : f.wall);
    }
  }

  /** Wall with real openings: solid parts as merged quads, openings as instanced window units. */
  detailWall(ctx, f, yBot, yTop, nb, bw, storeLayer, alley = false) {
    const { st, fh, floors, mh, u0, seed, base, cell } = ctx;
    const buf = cell.near, wins = cell.wins;
    const L = f.L;
    const layer = st.win;
    const rects = WIN_RECTS[layer];
    const ribbon = rects[0][0] <= 0.001 && rects[0][1] >= 0.999;
    const slot = rects[0][2] <= 0.001 && rects[0][3] >= 0.999;
    const gl = this.groundAt ? (s) => this.groundAt(f.ax + f.dx * s, f.az + f.dz * s) - base : () => 0;
    const openings = [];
    const minRow = Math.max(0, Math.ceil((mh - 0.01) / fh));
    const maxRow = Math.min(floors, Math.floor((yTop + 0.01) / fh), this.detailFloors) - 1;
    const yCut = Math.min(yTop, (maxRow + 1) * fh);
    const trimW = enc(st.trimPbr, MODE.WALLONLY);
    const flagsFor = (store) => (store ? 0 : (st.sill ? 2 : 0) | (st.lintel ? 1 : 0));
    const K = ctx.kit, nbI = Math.round(nb), adds = K && K.adds, home = K && K.home && K.home.ax === f.ax && K.home.az === f.az ? K.home : null;
    const full = K && alley ? [K.win, K.panel, K.curved, K.juliet, K.cut, K.foot, K.bay] : null; // an alley's wall: plain windows, no carving
    if (full) { K.alley = true; if (K.plain) { K.cut = K.plain === K.win ? K.cut : 0; K.win = K.plain; } K.panel = K.curved = K.juliet = K.bay = null; }
    const base1 = !!(K && slot && K.slot && K.foot && !alley); // a front of tall slots stands on a ground floor of its own
    let up = -1; // the bay whose first-floor window a stoop's tall door takes
    // lo: how far over the street an opening starts (a kit bay piece checks its own ground)
    // shop: a frontage bay's shop (ShopWindows.js shopCode; -1: none)
    const add = (s0, s1, y0, y1, lay, depth, flags, lo = 0.25, shop = -1) => {
      if (s1 - s0 < 0.3 || y1 - y0 < 0.3) return false;
      const g = Math.max(gl(s0), gl(s1), gl((s0 + s1) / 2));
      if (g + lo > y0) { // below the (sloping) street / sidewalk: solid wall, or a shop front whose sill climbs with the street
        if (!this.style.storeSills || lay !== FACADE.STOREFRONT || y1 - g - lo < 1.5) return false;
        y0 = g + lo;
      }
      if (K && K.cut && lay === layer) y1 -= K.cut; // room over the opening for the kit's surround
      openings.push([s0, s1, y0, y1]);
      if (K && K.win && lay === layer && this.kitWin(ctx, f, s0, s1, y0, y1, bw)) flags |= 4; // the kit's window unit: the engine keeps the pane
      // u runs a->b for outer rings (uDir1 = 1) and b->a for holes; window fuv origin is the opening's low-u corner
      const fuA = u0 + (f.uDir0 * (L - s0) + f.uDir1 * s0) / bw, fuB = u0 + (f.uDir0 * (L - s1) + f.uDir1 * s1) / bw;
      const sx = f.uDir1 ? s0 : s1, fu = Math.min(fuA, fuB);
      const dx = f.uDir1 ? f.dx : -f.dx, dz = f.uDir1 ? f.dz : -f.dz;
      wins.add(f.ax + f.dx * sx, y0, f.az + f.dz * sx, depth, dx, dz, s1 - s0, y1 - y0, fu, y0 / fh, (s1 - s0) / bw, (y1 - y0) / fh, lay, flags + 16 * (shop + 1), seed, trimW, st.trimTint, this.sees(f, (s0 + s1) / 2, gl));
      return true;
    };
    for (let row = minRow; row <= maxRow; row++) {
      const fy = row * fh;
      const store = row === 0 && storeLayer >= 0;
      if (row === 0 && K && (K.bays || (K.doors && !store)) && (store || K.foot || !ribbon) && (store || base1 || !slot) && !this.reservedFront(f)) { // the kit's ground floor: a frontage piece per bay where one fits (style.entrances: the entrance's only)
        const R = WIN_RECTS[FACADE.STOREFRONT][0];
        for (let i = 0; i < nbI; i++) {
          if (home && home.has(i)) continue; // the front door, the garage (KitHouse.js)
          const got = this.kitBay(ctx, f, i, bw, nbI, add, gl);
          if (got) { if (got === 'tall') up = i; continue; }
          if (store) add(i * bw + R[0] * bw + 0.12, i * bw + R[1] * bw - 0.12, R[2] * fh, R[3] * fh, FACADE.STOREFRONT, 0.32, 0, 0.1); // (a storey under 3 m: its sill is lower than add's lo)
          else for (const Q of rects) add(i * bw + Q[0] * bw, i * bw + Q[1] * bw, Q[2] * fh < 0.3 ? (layer === FACADE.CLASSIC ? 0.9 : 0.3) : Q[2] * fh, Q[3] * fh, layer, st.depth, flagsFor(false)); // a sill over the sidewalk: a window cut to the floor would be left out (add's lo)
        }
        continue;
      }
      if (store) {
        const R = WIN_RECTS[FACADE.STOREFRONT][0];
        for (let i = 0; i < Math.round(nb); i++) add(i * bw + R[0] * bw + 0.12, i * bw + R[1] * bw - 0.12, fy + R[2] * fh, fy + R[3] * fh, FACADE.STOREFRONT, 0.32, 0);
        continue;
      }
      if (slot) {
        if (row !== Math.max(minRow, storeLayer >= 0 || base1 ? 1 : 0)) continue;
        const y0 = fy + 0.4, y1 = (maxRow + 1) * fh - 0.15;
        for (let i = 0; i < Math.round(nb); i++) if (add(i * bw + rects[0][0] * bw, i * bw + rects[0][1] * bw, y0, y1, layer, st.depth, 2) && K && K.slot) kitSlots(this, ctx, f, i * bw + rects[0][0] * bw, i * bw + rects[0][1] * bw, y0, y1);
        continue;
      }
      for (const R of rects) {
        if (ribbon) { add(0.25, L - 0.25, fy + R[2] * fh, fy + R[3] * fh, layer, st.depth, flagsFor(false) & 2); continue; }
        for (let i = 0; i < Math.round(nb); i++) if (row !== 1 || i !== up) add(i * bw + R[0] * bw, i * bw + R[1] * bw, fy + R[2] * fh, fy + R[3] * fh, layer, st.depth, flagsFor(false));
      }
    }
    if (K) { this.kitTrim(ctx, f, rects, bw, storeLayer >= 0, gl); if (K.adds && minRow === 0) kitFittings(this, ctx, f, openings, bw, nbI, maxRow + 1, gl); }
    if (full && adds && !ctx.house && minRow === 0) kitAlley(this, ctx, f, openings.slice(), bw, nbI, Math.min(yTop, (maxRow + 1) * fh), gl);
    if (full) { K.alley = false; [K.win, K.panel, K.curved, K.juliet, K.cut, K.foot, K.bay] = full; }
    if (K && K.bay && !alley && f.L >= 6 && gl(0) < 1 && gl(L) < 1) kitOriels(this, ctx, f, bw, nbI);
    // solid wall pieces around the openings
    const info = [K ? layer : -1, -1, seed, enc(st.pbr, MODE.WALLONLY)]; // x (with the kit): the window layer, for the grime under the sills
    // the ground floor's own wall: a shop front's, or behind the kit's stone bays their stone (what is left of them past the kit's near levels)
    const stone = K && !st.store && /^base-(stone|lobby)$/.test(K.foot || '') && K.based.has(f.ax * 1e5 + f.az);
    const baseInfo = stone ? [-1, -1, seed, trimW] : st.store && storeLayer >= 0 && st.basePbr >= 0 ? [-1, -1, seed, enc(st.basePbr, MODE.WALLONLY)] : null, baseTint = stone ? st.trimTint : st.baseTint;
    const n = [f.ox, 0, f.oz];
    const P = (s, y) => [f.ax + f.dx * s, y, f.az + f.dz * s];
    const U = (s) => u0 + (f.uDir0 * (L - s) + f.uDir1 * s) / bw, uv = (s0, s1, y0, y1) => [[U(s0), y0 / fh], [U(s1), y0 / fh], [U(s1), y1 / fh], [U(s0), y1 / fh]];
    if (yTop > yCut + 0.05) this.shellWall(buf, f, yCut, yTop, yTop, u0, bw, fh, [layer, -1, seed, enc(st.pbr, K && maxRow + 1 === Math.floor((yTop + 0.01) / fh) ? MODE.WALLONLY : MODE.WALL)], st.tint); // with the kit, less than a storey left is plain wall, not a slice of windows
    const lo = f.wallLo || f.wall;
    solidRects(L, yBot, yCut, openings, (s0, s1, y0, y1) => {
      buf.wall = y0 < fh - 0.01 ? lo : f.wall;
      if (baseInfo && y0 < fh - 0.01) {
        const ym = Math.min(y1, fh);
        buf.q([P(s0, y0), P(s1, y0), P(s1, ym), P(s0, ym)], n, baseInfo, baseTint);
        buf.wall = f.wall;
        if (y1 > ym + 0.01) buf.q([P(s0, ym), P(s1, ym), P(s1, y1), P(s0, y1)], n, info, st.tint, uv(s0, s1, ym, y1));
      } else buf.q([P(s0, y0), P(s1, y0), P(s1, y1), P(s0, y1)], n, info, st.tint, uv(s0, s1, y0, y1));
      buf.wall = null;
    });
  }

  // ---------------------------------------------------------------- the building kit (BuildingKit.js)
  /** A building's kit context: its plan (the detail cell's), what its ground floor is for, its entrance wall, tints. */
  kitFor(ctx) {
    const { b, st, seed, outer, h, cell } = ctx;
    const ku = kitUse(st, b.t || ''), use = ku === 'office' && this.style.entrances && st.prewar && h <= 30 ? 'res' : ku; // style.entrances: a pre-war walk-up's door is a stoop's
    let door = null; // the entrance: on the longest street wall (massing() puts its doorway there too)
    if (use !== 'shop') for (let i = 0; i < outer.length; i++) {
      const f = frame(outer[i], outer[(i + 1) % outer.length], true);
      if (f && f.L > 3 && this.facesStreet(f) && (!door || f.L > door.L)) door = f;
    }
    let front = door; // the longest street wall
    if (!front) for (let i = 0; i < outer.length; i++) {
      const f = frame(outer[i], outer[(i + 1) % outer.length], true);
      if (f && f.L > 3 && this.facesStreet(f) && (!front || f.L > front.L)) front = f;
    }
    const massing = this.style.massing === true, W = kitChoices(this, ctx, use, front);
    if (ctx.pitched) { // a house: no ground floor of its own, and behind a front yard house()'s porch is its door
      W.foot = null;
      if (door && !this.isStreet(door.mx + door.ox * 4.5, door.mz + door.oz * 4.5)) door = null;
    }
    return {
      ...W, based: new Set(), side: false, plan: cell.kit || NULL_PLAN, cell, use, base: ctx.base, door: door && { ax: door.ax, az: door.az }, age: h >= 30 ? 'tall' : W.age,
      tA: kitTint(st.trimTint), tC: W.wall === 'brick' || ctx.house || !st.prewar ? brickTint(st.pbr, st.tint) : kitTint(st.trimTint.map((v) => Math.round(v * 0.6))), pbr: st.pbr, tB: kitTint(tb(pick(FRAMES[frameKind(st, use)], khash(seed, 3)))), brick: st.pbr === PBR.BRICK_RED || st.pbr === PBR.BRICK_DARK, // brick: its roof masonry is the kit's '-brick' pieces
      // frontages (style.frontages: with style.kit 'upper' too), the walk-ups' doors, what hangs at the windows, shutters where there is room
      bays: massing || this.style.frontages === true, doors: this.style.entrances === true, adds: massing, shutters: (st.prewar || use === 'res') && khash(seed, 4) < 0.35,
    };
  }
  /** Place a kit piece on wall f at s (its origin: the left end seen from the street), height y over the base, e out. */
  kput(K, name, f, s, y, e, dW, dH, zs, ky, sd, anc, tB = K.tB, kx = 1, kz = 1, tC = K.tC, tA = K.tA) {
    K.plan.put(this.kit.index[name], f.ax + f.dx * s + f.ox * e, y + K.base, f.az + f.dz * s + f.oz * e, f.ox, f.oz, dW, dH, zs, ky, sd, anc[0], anc[1], tA, tB, tC, kx, kz);
  }
  /**
   * A profile of the kit's by the metre (cornice, string course, coping, water table) along each wall of the outer ring
   * whose ends turn square or run straight on, in modules of about unit metres (a plain profile in long ones: a placement is 72 bytes), the corner piece at each convex square
   * corner (it holds what the two runs leave there; the coping's covers only the lip); y scale ky, z scale kz.
   * sd < 0: a run nothing of the engine's stands behind.
   * Returns the anchor of each wall the kit draws (its midpoint; null where the engine keeps its own run).
   */
  kitRun(ctx, name, y, ky, kz, unit = 1, sd = 0.5, tB = ctx.kit.tB, skip = null) {
    const K = ctx.kit, o = ctx.outer, n = o.length, anc = new Array(n).fill(null), corner = this.kit.pieces[`${name}-corner`] ? `${name}-corner` : null;
    const cn = o.map((a, i) => { // 1 convex square, -1 concave square, 0 straight on, NaN another angle
      const p = o[(i + n - 1) % n], b = o[(i + 1) % n], ux = a[0] - p[0], uz = a[1] - p[1], vx = b[0] - a[0], vz = b[1] - a[1], l = Math.hypot(ux, uz) * Math.hypot(vx, vz);
      const c = l > 1e-4 ? (ux * vx + uz * vz) / l : NaN;
      return c > 0.995 ? 0 : Math.abs(c) < 0.05 ? Math.sign(ux * vz - uz * vx) : NaN;
    });
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, f = frame(o[i], o[j], true);
      if (!f || Number.isNaN(cn[i]) || Number.isNaN(cn[j])) continue;
      const s0 = 0, s1 = f.L, m = Math.max(1, Math.round((s1 - s0) / unit)), w = (s1 - s0) / m;
      if (s1 - s0 < 0.6) continue;
      const a = anc[i] = [f.mx, f.mz];
      if (skip && skip.has(f.ax * 1e5 + f.az)) continue; // hidden near the car, nothing in its place: the ground-floor bays have their own
      const G = K.gap && K.gap.ax === f.ax && K.gap.az === f.az && y < K.gap.y && y > 0.6 ? K.gap : null; // a stoop's door stands across the first course
      for (let k = 0; k < m; k++) if (!G || s1 - k * w <= G.s0 || s1 - (k + 1) * w >= G.s1) this.kput(K, name, f, s1 - k * w, y, 0, 0, 0, kz, ky, sd, a, tB, w, kz);
      if (corner && cn[i] === 1) this.kput(K, corner, f, 0, y, 0, 0, 0, kz, ky, sd, a, tB, kz, kz);
    }
    return anc;
  }
  /**
   * A buffer for an engine run the kit replaces (BuildingBuilder.ledge, cornice, parapet's cap): its quads in the near
   * level's relief, each wall's hidden by the anchor kitRun gave it (place(...the run's sizes) puts the kit's run), and in
   * the far level.
   */
  /** Where a piece of the engine's that the kit replaces whole goes (bayWindow, fireEscape, balconies): the near level's relief, hidden by anc, and the far level if far. */
  kitSink(K, anc, far) {
    const R = K.cell.rel, F = K.cell.far;
    R.kh = anc;
    return far ? { q: (...a) => { R.q(...a); F.q(...a); }, poly: (...a) => { R.poly(...a); F.poly(...a); } } : R;
  }
  kitTee(ctx, place, keep = true) { // keep false: a slim run, under a pixel past the kit's reach: no near copy where the kit draws it
    const R = ctx.cell.rel, F = ctx.cell.far;
    let anc = [];
    return { q: (...a) => { if (keep || !R.kh) R.q(...a); F.q(...a); }, poly: (...a) => { if (keep || !R.kh) R.poly(...a); F.poly(...a); }, kit: (...a) => { anc = place(...a); }, at: (i) => { R.kh = anc[i] || null; }, done: () => { R.kh = null; } };
  }
  /**
   * Bay i of a street wall's ground floor: the first frontage piece of kitFrontage's list that fits (kitFit) on level
   * ground, its opening cut in the wall with the engine's shop-glass unit behind it (where the kit draws, its frame hidden
   * and its glass and room kept, or with a deep piece, a door set back, all of it hidden: flags 4 and 8).
   */
  kitBay(ctx, f, i, bw, nbI, add, gl) {
    const K = ctx.kit, { pieces } = this.kit, seed = ctx.seed, s0 = i * bw, sc = s0 + bw / 2;
    const own = K.door && f.ax === K.door.ax && f.az === K.door.az ? Math.min(nbI - 1, Math.floor(khash(seed, 5) * nbI)) : -1, door = own === i;
    if (!K.bays && !door) return false;
    const wk = Math.floor(Math.abs(f.ax * 7 + f.az * 13));
    // a second way in: a door on each street wall without the entrance, and one every ninth bay of a long one
    K.side = !door && !K.alley && !!K.foot && nbI >= 3 && (i - (own < 0 ? Math.floor(khash(seed, 900 + wk) * Math.min(9, nbI)) : own)) % 9 === 0;
    const T = K.use === 'shop' && !K.alley ? kitTenant(seed, wk, i, nbI, K.shop, K.shops, K.city) : null;
    const cands = kitFrontage(K.use, door, khash(seed, 100 + i + wk), T || K);
    if (!cands.length) return false;
    const g = Math.max(0, gl(s0), gl(s0 + bw), gl(sc));
    if (g > 1.2 || g - Math.max(0, Math.min(gl(s0), gl(s0 + bw))) > 0.5) return false; // on a hill the bays step up with the street, as far as one fits under the first floor
    for (const name of cands) {
      const meta = pieces[name].meta;
      if (g > 0.3 && meta.steps) continue;
      // a stretching bay reaches 0.15 m past each edge it shares, so two bays' 0.3 m piers stand on one another (the odd
      // bay's a third deeper, in front): one pier where they meet; a window unit (a loft door) keeps to its bay
      const lft = i === 0 ? 0 : s0 - 0.15, rgt = i === nbI - 1 ? f.L : s0 + bw + 0.15, unit = /^win-/.test(name);
      const tall = K.use !== 'shop' && ctx.floors >= 3 && !ctx.st.fireEscape ? tallFit(meta, bw + 0.4, 2 * ctx.fh - 0.4 - g) : null; // a stoop up to a parlour floor: two storeys
      const fit = tall || kitFit(meta, meta.H, unit ? bw - 0.02 : meta.Wr ? rgt - lft : bw + 0.6, ctx.fh - g - (unit ? 0.8 : 0));
      if (!fit) continue;
      const { W, H } = fit, s = meta.Wr && !unit ? (lft + rgt) / 2 + W / 2 : sc + W / 2, kz = meta.Wr && !unit && i & 1 && !meta.entrance ? 1.3 : 1;
      const P = (q, e) => [f.ax + f.dx * q + f.ox * e, f.az + f.dz * q + f.oz * e];
      let boxes = null;
      if (meta.steps) { // a stoop: its steps on the sidewalk, never over the road, with colliders
        const [a0] = kitStretch(meta, 0.3, 0, W, H), [a1] = kitStretch(meta, meta.W - 0.3, 0, W, H);
        boxes = kitBlock(this, f, s - a1, s - a0, 0, meta.steps.out + 0.05, ctx.base + g - 0.2, ctx.base + g + meta.steps.rise);
        if (!boxes) continue;
      }
      if (meta.solids) { // a canopy's posts, a grocer's stand
        const sx = meta.solids.map((v, q) => (q % 5 < 2 ? kitStretch(meta, v, 0, W, H)[0] : v)), more = kitSolids(this, ctx, f, sx, s, 0, g);
        if (!more) continue;
        boxes = boxes ? boxes.concat(more) : more;
      }
      let anc = P(sc, 0), sd = -(0.01 + 0.98 * khash(seed, 200 + i)); // nothing behind it: fades out
      // the shop behind its glass (one a tenant, every other bay mirrored, unless the sign over them says otherwise: BuildingKit.nameShop)
      const at = Math.floor(Math.abs(f.ax * 3 + f.az * 11)), shop = shopCode(khash(seed, 700 + (T ? T.first : i >> 1) + at), (Math.floor(khash(seed, 800 + i + at) * 4) * 2 + (i & 1)) / 8, T ? SHOP_KINDS.indexOf(T.trade) : (K.use === 'office' || K.use === 'res') && (door || name === 'base-lobby') ? SHOP_LOBBY : SHOP_NONE);
      const op = meta.opening || (unit && [0, 0, meta.W, meta.H]); // a window unit's origin is its opening's corner
      if (op) {
        const [x0, y0] = kitStretch(meta, op[0], op[1], W, H), [x1, y1] = kitStretch(meta, op[2], op[3], W, H);
        if (!add(s - x1, s - x0, g + y0, g + y1, FACADE.STOREFRONT, 0.32, pieces[name].pane ? 4 : 8, -Infinity, unit ? -1 : shop)) continue; // 4: the engine's glass stays
        anc = P(f.uDir1 ? s - x1 : s - x0, 0); sd = shop - sd; // the engine's unit takes over past KIT_FAR
        if (door) { K.door.s = s - W / 2; K.door.w = W; K.door.anchor = anc; }
      }
      if (boxes) K.plan.boxes.push(...boxes);
      if (K.foot && K.use !== 'shop') K.based.add(f.ax * 1e5 + f.az); // this wall's foot is the bays' own (massing's base course stays off it)
      const paint = T ? shopPaint(T.paint, /steel|aluminium/.test(T.shop)) : /bay|shutter/.test(name) ? kitTint(tb(pick(PAL.awning, khash(seed, 400 + i)), 0.8)) : K.tB; // a shop front its own paint
      if (op && !unit && T) K.plan.shops.push(K.plan.n, K.cell.wins.n - 1);
      this.kput(K, name, f, s, g, 0, W - meta.W, H - meta.H, 1, 1, sd, anc, paint, 1, kz);
      const col = T && SHOP[K.shop].column; // a cast-iron column on the pier between two bays
      if (col) {
        const m = pieces[col].meta, hc = clamp(ctx.fh - g - 0.56, m.Hr[0] * 0.9, m.Hr[1]);
        for (const q of i === nbI - 1 ? [i ? s0 : 0.24, f.L - 0.24] : [i ? s0 : 0.24]) this.kput(K, col, f, q, g, 0.02, 0, hc - m.H, 1, 1, -0.5, P(q, 0), paint);
      }
      kitForecourt(this, ctx, f, i, sc, bw, W, { door, tenant: T, tB: paint, steps: !!meta.steps });
      if (tall) { K.gap = { ax: f.ax, az: f.az, s0: s - W, s1: s, y: g + H }; return 'tall'; }
      return true;
    }
    return false;
  }
  /**
   * The kit's window unit in an opening (s0..s1, y0..y1) detailWall cuts: one, or modules side by side where it is wider
   * than the piece goes; shutters, an air conditioner or a flower box by hash. false: the opening keeps the engine's unit.
   */
  kitWin(ctx, f, s0, s1, y0, y1, bw) {
    const K = ctx.kit, { pieces } = this.kit, meta = pieces[K.win].meta, w = s1 - s0, hh = y1 - y0;
    const n = kitModules(meta, w), mw = w / n;
    if (mw < 0.9 * meta.Wr[0] || hh < 0.9 * meta.Hr[0] || hh > 1.15 * meta.Hr[1]) return false;
    const anc = [f.ax + f.dx * (f.uDir1 ? s0 : s1), f.az + f.dz * (f.uDir1 ? s0 : s1)], k = Math.floor(s0 * 13 + y0 * 7 + Math.abs(f.ax * 3 + f.az * 5));
    const zs = ctx.st.depth / meta.reveal;
    for (let j = 0; j < n; j++) this.kput(K, K.win, f, s1 - j * mw, y0, 0, mw - meta.W, hh - meta.H, zs, 1, 0.01 + 0.98 * khash(ctx.seed, k + j), anc);
    kitWindowDress(this, ctx, f, s0, s1, y0, y1, bw, anc);
    if (y0 < ctx.fh || n > 1 || !K.adds || /fins|frame|french|panel|sliding|ribbon/.test(K.win)) return true; // the add-ons: upper floors, single sash windows
    const r = khash(ctx.seed, k + 50), bay = Math.floor((s0 + s1) / 2 / bw), sh = pieces.shutters.meta;
    if (K.shutters && w >= sh.Wr[0] && w <= sh.Wr[1] && hh >= sh.Hr[0] && hh <= sh.Hr[1] && s0 - bay * bw >= 0.55 && (bay + 1) * bw - s1 >= 0.55 && K.over.x < 0.12) {
      this.kput(K, 'shutters', f, s1, y0, 0, w - sh.W, hh - sh.H, 1, 1, -0.5, anc);
    } else if (r < 0.06 && (ctx.st.prewar || K.use === 'res')) {
      this.kput(K, 'window-ac', f, (s0 + s1) / 2, y0, 0, 0, 0, 1, 1, -0.5, anc);
    } else if (r > 0.95 && K.use === 'res' && w >= pieces['flower-box'].meta.Wr[0]) {
      this.kput(K, 'flower-box', f, s1, y0, 0, w - pieces['flower-box'].meta.W, 0, 1, 1, -0.5, anc);
    }
    return true;
  }

  /**
   * The kit's trim on a street wall that adds to it (nothing of the engine's to hide: these fade out by KIT_FAR): quoins up
   * a pre-war masonry corner at the wall's start where it turns square, a downpipe with its hopper and shoe in the margin
   * before the first window (not on shop fronts), a lamp each side of the entrance where there is room.
   */
  kitTrim(ctx, f, rects, bw, store, gl) {
    const K = ctx.kit, { st, seed, fh, flatTop, outer } = ctx, top = Math.min(flatTop, this.detailFloors * fh);
    const k = Math.floor(Math.abs(f.ax * 7 + f.az * 13)), at = [f.ax, f.az];
    // quoins: the corner at s = 0, convex and square (the wall before it runs along this one's normal)
    const i = outer.findIndex((p) => p[0] === f.ax && p[1] === f.az), p = outer[(i + outer.length - 1) % outer.length];
    const pl = Math.hypot(f.ax - p[0], f.az - p[1]), q = this.kit.pieces.quoins.meta;
    if (st.prewar && /^(masonry|res|office)$/.test(st.cat) && i >= 0 && pl > 2 && ((f.ax - p[0]) * f.ox + (f.az - p[1]) * f.oz) / pl > 0.95 && fh >= q.Hr[0] && fh <= q.Hr[1] && gl(0) < 0.3) {
      for (let y = 0; y + fh <= top + 0.01; y += fh) this.kput(K, 'quoins', f, 0, y, 0, 0, fh - q.H, 1, 1, -0.5, at);
    }
    // a downpipe from the roof line to the ground in the margin before the first window
    const m = Math.min(...rects.map((R) => Math.min(R[0], 1 - R[1]))) * bw; // the narrowest margin a window leaves
    if (!store && m >= 0.3 && top > 5 && khash(seed, 400 + k) < 0.6) {
      const s = f.L - m / 2, g = Math.max(0, gl(s)), n = Math.max(1, Math.round(top - 0.6 - g)), a = [f.ax + f.dx * s, f.az + f.dz * s];
      for (let j = 0; j < n; j++) this.kput(K, 'downpipe', f, s, g + j * ((top - 0.6 - g) / n), 0, 0, 0, 1, (top - 0.6 - g) / n, -0.5, a);
      this.kput(K, 'downpipe-hopper', f, s, top - 0.6, 0, 0, 0, 1, 1, -0.5, a);
      this.kput(K, 'downpipe-shoe', f, s, g, 0, 0, 0, 1, 1, -0.5, a);
    }
    // lamps by the entrance (kitBay recorded where its door piece went)
    const D = K.door;
    if (D && D.s !== undefined && D.ax === f.ax && D.az === f.az && D.lampY === undefined) {
      D.lampY = Math.min(2.6, fh - 0.8);
      const bay = Math.floor(D.s / bw); // in the door's own bay, clear of the next bay's windows
      for (const q2 of [D.s - D.w / 2 - 0.25, D.s + D.w / 2 + 0.25]) if (q2 > bay * bw + 0.1 && q2 < (bay + 1) * bw - 0.1) this.kput(K, 'wall-lamp', f, q2, gl(q2) + D.lampY, 0, 0, 0, 1, 1, -0.5, D.anchor);
    }
  }

  // ---------------------------------------------------------------- massing (style.massing, opt-in)
  /**
   * What makes a box read as a building from the street and the freeway, in the base chunk (merged, no extra draw call;
   * its own seeded draws, so everything else is built exactly as before): a glass tower's recessed lobby (the glass line
   * 1.8 m in, columns at the face, a soffit), corner piers the height of a tower, a base course along the foot of the
   * walls (near level), a tower's base band and an entrance on the longest street wall (glass doors under a canopy; a
   * stone doorway between shop fronts), both in the near level's relief mesh, which casts no shadow.
   */
  massing(ctx, B, segs, yBot, lobby, lobbyRing, trimInfo) {
    const { st, h, fh, floors, seed, outer, parapet, flatTop, u0, base } = ctx;
    const r = mulberry32((seed * 4294967296) >>> 0);
    const plain = [-1, -1, seed, enc(PBR.PLAIN, MODE.PLAIN)], stone = [-1, -1, seed, enc(PBR.GRANITE, MODE.PLAIN)];
    const glass = [1, -1, seed, enc(PBR.PLAIN, MODE.CURTAIN)];
    const n = outer.length, R = ctx.cell && this.nearDetail ? ctx.cell.rel : null; // R: the near level's relief mesh (no shadow)
    if (lobby) {
      const ct = tb(pick(PAL.stone, r()), 0.8), gt = tb([0.42, 0.46, 0.5]), sft = tb([0.78, 0.77, 0.75]);
      for (let i = 0; i < n; i++) {
        const a = outer[i], e = outer[(i + 1) % n], ia = lobbyRing[i], ie = lobbyRing[(i + 1) % n];
        const fi = frame(ia, ie, true);
        if (fi) this.shellWall(B, fi, yBot, lobby, lobby, u0, 1.5, fh, glass, gt, null);
        B.q([[a[0], lobby, a[1]], [e[0], lobby, e[1]], [ie[0], lobby, ie[1]], [ia[0], lobby, ia[1]]], [0, -1, 0], plain, sft);
        const f = frame(a, e, true);
        if (!f) continue;
        const nc = Math.max(1, Math.round(f.L / 10));
        for (let k = 0; k < nc; k++) {
          const s = k === 0 ? 0.45 : (k * f.L) / nc;
          this.box(B, f.ax + f.dx * s - f.ox * 0.45, f.az + f.dz * s - f.oz * 0.45, yBot, 0.9, 0.9, lobby - yBot, Math.atan2(f.dz, f.dx), stone, ct, false); // no top: under the soffit
        }
      }
    }
    // corner piers: a tower's corners as a vertical line of stone or dark metal proud of the wall, up past the parapet
    if (h >= 40 && (st.curtain || st.cat === 'office' || st.cat === 'res')) {
      const w = clamp(0.5 + h * 0.004, 0.7, 1.4), top = flatTop + parapet + 0.25, isStone = r() < 0.5;
      const info = !st.curtain ? trimInfo : isStone ? stone : plain;
      const tint = !st.curtain ? st.trimTint : isStone ? tb(pick(PAL.stone, r()), 0.85) : tb([0.22, 0.23, 0.25]);
      for (let i = 0; i < n; i++) {
        const p0 = outer[(i + n - 1) % n], p1 = outer[i], p2 = outer[(i + 1) % n];
        const ax = p1[0] - p0[0], az = p1[1] - p0[1], bx = p2[0] - p1[0], bz = p2[1] - p1[1];
        const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
        if (la < 6 || lb < 6 || ax * bz - az * bx <= 0 || Math.abs((ax * bx + az * bz) / (la * lb)) > 0.6) continue;
        // set into the corner: 0.15 m proud of both walls (outward normals (az, -ax) / la and (bz, -bx) / lb)
        const k = w / 2 - 0.15;
        this.box(B, p1[0] - (az / la + bz / lb) * k, p1[1] + (ax / la + bx / lb) * k, yBot, w, w, top - yBot, Math.atan2(bz, bx), info, tint, false);
      }
    }
    // a tower without a lobby stands on a visible base: a heavy band over its lowest floors
    if (R && h >= 30 && !lobby && n <= 12) this.ledge(R, outer, st.curtain ? Math.min(fh * 1.3, 6) : Math.min(fh * 2, 9) - 0.35, 0.7, st.curtain ? 0.6 : 0.4, st.curtain ? plain : trimInfo, st.curtain ? tb([0.22, 0.23, 0.25]) : st.trimTint);
    if (st.curtain) return;
    // base course: a darker stone band along the foot of the walls (below the shop glass where there is some), near-level
    if (st.cat !== 'victorian' && h > 5 && R) {
      const N = R;
      const o = offsetRing(outer, 0.07), yt = st.store ? 0.22 : 0.5, info = st.basePbr >= 0 ? [-1, -1, seed, enc(st.basePbr, MODE.PLAIN)] : stone, tint = st.baseTint || tb([0.52, 0.5, 0.48]);
      const anc = ctx.kit && this.kitRun(ctx, 'water-table', yBot, (yt - yBot) / 0.52, 1, 2.5, 0.5, ctx.kit.tB, ctx.kit.based); // the kit's in its place near the car
      for (let i = 0; i < n; i++) {
        const a = o[i], e = o[(i + 1) % n], L = Math.hypot(e[0] - a[0], e[1] - a[1]);
        if (anc && anc[i]) continue; // the kit's or a ground floor's own near the car; past its reach under a pixel
        if (L > 0.3) N.q([[a[0], yBot, a[1]], [e[0], yBot, e[1]], [e[0], yt, e[1]], [a[0], yt, a[1]]], [(e[1] - a[1]) / L, 0, -(e[0] - a[0]) / L], info, tint);
      }
    }
    // the entrance: glass doors with a frame and a canopy on the longest street wall; between the shop fronts, at the end
    // of the wall, a stone doorway (the shops' awnings keep the canopy's place)
    if (!R || floors < 2 || !/^(office|masonry|res|modern)$/.test(st.cat) || (st.store && floors < 3)) return;
    let best = null;
    for (const sg of segs) if (sg.street && !sg.hidden && sg.f.L >= 7 && (!best || sg.f.L > best.f.L)) best = sg;
    if (!best || (st.store && ctx.kit) || this.reservedFront(best.f)) return; // the kit or the game owns this entrance
    const D = ctx.kit && ctx.kit.door && ctx.kit.door.anchor && best.f.ax === ctx.kit.door.ax && best.f.az === ctx.kit.door.az ? ctx.kit.door : null; // the kit's entrance bay
    const f = best.f, w = st.cat === 'res' || st.store ? 1.8 : 2.6, dh = Math.min(fh * 0.8, 3), s = D ? D.s : st.store ? (r() < 0.5 ? 1.5 : f.L - 1.5) : w / 2 + 0.6 + (f.L - w - 1.2) * r();
    const gl = (q) => (this.groundAt ? this.groundAt(f.ax + f.dx * q, f.az + f.dz * q) - base : 0);
    const g = Math.max(gl(s - w / 2), gl(s + w / 2), 0);
    if (g > 0.3) return;
    const P = (q, y, e) => [f.ax + f.dx * q + f.ox * e, y, f.az + f.dz * q + f.oz * e];
    R.kh = D ? D.anchor : null; // hidden where the kit's door is drawn
    R.q([P(s - w / 2, g, 0.06), P(s + w / 2, g, 0.06), P(s + w / 2, g + dh, 0.06), P(s - w / 2, g + dh, 0.06)], [f.ox, 0, f.oz], glass, tb([0.34, 0.37, 0.4]),
      (p, k) => [k === 1 || k === 2 ? 2 : 0, k >= 2 ? 0.97 : 0.03]);
    if (st.store) { // jambs and a lintel round the door
      const ang = Math.atan2(f.dz, f.dx), jt = st.trimTint, jc = (q) => P(q, 0, 0.15);
      for (const q of [s - w / 2 - 0.25, s + w / 2 + 0.25]) { const c = jc(q); this.box(R, c[0], c[2], g, 0.5, 0.3, dh + 0.5, ang, trimInfo, jt); }
      const c = jc(s); this.box(R, c[0], c[2], g + dh, w + 1, 0.3, 0.5, ang, trimInfo, jt);
      return;
    }
    const c = P(s, 0, 0.75);
    this.box(R, c[0], c[2], g + dh + 0.12, w + 1.2, 1.5, 0.28, Math.atan2(f.dz, f.dx), plain, tb([0.2, 0.2, 0.21]));
    R.kh = null;
  }

  reservedFront(f) {
    const dress = this.style.storeDressing;
    return typeof dress === 'function' && dress(f.mx + this.offset.x, f.mz + this.offset.z, f.L) === false;
  }

  // ---------------------------------------------------------------- relief (style.massing, the near level)
  /** What a pane at s along wall f faces (WinBuf.add's sk): the wall's sky occlusion there and the street's height. */
  sees(f, s, gl) {
    const k = f.wall && f.wall.sk, t = clamp(s / f.L, 0, 1);
    return k ? [k[0] + (k[2] - k[0]) * t, k[1] + (k[3] - k[1]) * t, gl(s)] : null;
  }
  /** The sky a wall's two ends see: [height of the neighbours over the street, their distance] at each (the 2 m height
   * raster, five directions round the wall's normal weighted by how much of the sky they hold), for the facade shader. */
  skyAt(f, H) {
    const out = [];
    for (const s of [Math.min(0.3, f.L / 2), Math.max(f.L - 0.3, f.L / 2)]) {
      const x = f.ax + f.dx * s + f.ox * 0.3, z = f.az + f.dz * s + f.oz * 0.3, g = this.groundAt ? this.groundAt(x, z) : 0;
      let sw = 0, sh = 0, sd = 0, sn = 0;
      for (const a of [0, 0.6, -0.6, 1.2, -1.2]) {
        const w = Math.cos(a), ca = w, sa = Math.sin(a), dx = f.ox * ca - f.oz * sa, dz = f.ox * sa + f.oz * ca;
        let best = 0, bh = 0, bd = 0;
        for (let d = 3; d <= 60; d += 3) { const t = H.top(x + dx * d, z + dz * d) - g; if (t > best * d) { best = t / d; bh = t; bd = d; } }
        sw += w; sh += w * bh; if (bd) { sd += w * bd; sn += w; }
      }
      out.push(sh / sw, sn ? sd / sn : 30);
    }
    return out;
  }
  /**
   * A box on wall f's face (s0..s1 along it, y0..y1, e0..e1 out from it) with the faces asked for (front always; SIDES,
   * TOP, BOTTOM, BACK), into the relief buffer R: its edges against the wall a shade darker, and it folds into the wall
   * from 714 x its smallest size away (about a pixel and a half), so a fin or a ledge never gets thin enough to flicker.
   */
  bump(R, f, s0, s1, y0, y1, e0, e1, info, tint, faces, fold = true) {
    if (s1 - s0 < 0.05 || y1 - y0 < 0.05) return;
    R.wall = f.wall; R.rf = fold && !R.kh ? { /* what the kit hides goes by its anchor */ ax: f.ax, az: f.az, ox: f.ox, oz: f.oz, fd: Math.min(450, 714 * Math.min(s1 - s0, y1 - y0)) } : null;
    const sh = tint.map((v) => Math.round(v * 0.7)), P = (q, e, y) => [f.ax + f.dx * q + f.ox * e, y, f.az + f.dz * q + f.oz * e];
    // a side face takes its wall u from the distance out from the wall (the u along the wall is one value across it: the
    // texture smeared into stripes)
    const quad = (A, n, side = 0) => {
      const k = A.map((p) => R.v(p[0], p[1], p[2], n[0], n[1], n[2], 0, 0, info, (p[0] - f.ax) * f.ox + (p[2] - f.az) * f.oz > 0.02 ? tint : sh));
      if (side && f.wall) for (let j = 0; j < 4; j++) R.wu[k[j]] += side * ((A[j][0] - f.ax) * f.ox + (A[j][2] - f.az) * f.oz) * f.wall.k;
      R.quad(k[0], k[1], k[2], k[3]);
    };
    quad([P(s0, e1, y0), P(s1, e1, y0), P(s1, e1, y1), P(s0, e1, y1)], [f.ox, 0, f.oz]);
    if (faces & BACK) quad([P(s0, e0, y0), P(s1, e0, y0), P(s1, e0, y1), P(s0, e0, y1)], [-f.ox, 0, -f.oz]);
    if (faces & SIDES) {
      quad([P(s0, e0, y0), P(s0, e1, y0), P(s0, e1, y1), P(s0, e0, y1)], [-f.dx, 0, -f.dz], -1);
      quad([P(s1, e0, y0), P(s1, e1, y0), P(s1, e1, y1), P(s1, e0, y1)], [f.dx, 0, f.dz], 1);
    }
    if (faces & TOP) quad([P(s0, e0, y1), P(s1, e0, y1), P(s1, e1, y1), P(s0, e1, y1)], [0, 1, 0]);
    if (faces & BOTTOM) quad([P(s0, e0, y0), P(s1, e0, y0), P(s1, e1, y0), P(s0, e1, y0)], [0, -1, 0]);
    R.wall = null; R.rf = null;
  }
  /**
   * Depth on every floor near the car, as geometry, by facade type (facadeType): fins on a glass wall, sunshades at its
   * floor lines, spandrel bands between ribbon windows, a concrete egg-crate grid, piers and ledges on precast panels,
   * brick piers, a residential tower's balconies, steel columns on a shed; shadow lines under a low sun and depth along
   * a street. One box per bay or floor line, the whole height or length of the wall.
   */
  relief(ctx, R, segs, ft, lobby) {
    const { st, fh, floors, seed, flatTop, parapet, rm } = ctx;
    const own = [-1, -1, seed, enc(st.pbr, MODE.PLAIN)], trim = [-1, -1, seed, enc(st.trimPbr, MODE.PLAIN)], metal = [-1, -1, seed, enc(PBR.METAL, MODE.PLAIN)];
    const finT = tb(pick([[0.2, 0.21, 0.23], [0.72, 0.74, 0.76], [0.42, 0.36, 0.3], [0.9, 0.9, 0.88]], rm()));
    const top = flatTop + (st.curtain ? parapet : 0);
    for (const sg of segs) {
      const f = sg.f, L = f.L;
      if (sg.hidden || L < 3 || !sg.street) continue; // the street fronts (a back or side wall stays flat)
      const y0 = Math.max(sg.y0, st.curtain ? lobby : 0);
      const nb = Math.max(1, Math.round(L / (st.curtain ? 1.5 : st.bayW))), bw = L / nb;
      const bump = (s0, s1, ya, yb, e0, e1, info, tint, faces) => this.bump(R, f, s0, s1, ya, yb, e0, e1, info, tint, faces);
      const piers = (every, w, d, info, tint) => { for (let k = every; k < nb; k += every) bump(k * bw - w / 2, k * bw + w / 2, y0, top, 0, d, info, tint, SIDES); };
      const ledges = (hh, d, at, info, tint) => {
        for (let k = 1; k < floors; k++) { const y = k * fh + at; if (y - hh >= y0 + 0.5 && y <= flatTop - 0.6) bump(-d, L + d, y - hh, y, 0, d, info, tint, y < 9 ? TOP | BOTTOM : BOTTOM); } // a top above 9 m faces the sky, not the street
      };
      switch (ft) {
        case 'fins': piers(2, 0.35, 0.9, metal, finT); break;
        case 'shades': ledges(0.3, 1.2, -0.05, metal, finT); break;
        case 'ribbon': ledges(0.5 * fh, 0.4, 0.26 * fh, own, st.tint); if (ctx.kit) kitBands(this, ctx, f, -0.24 * fh, 0.5 * fh, 0.4, Math.min(floors, this.detailFloors)); break;
        case 'eggcrate': piers(1, 0.5, 0.8, own, st.tint); ledges(0.5, 0.8, 0.1, own, st.tint); break;
        case 'precast': piers(2, 0.7, 0.45, own, st.tint); ledges(0.35, 0.35, 0.05, own, st.tint); break;
        case 'piers': { // with the kit, pilasters on some stone fronts
          const K = ctx.kit, yb = Math.max(y0, st.store || (K && K.based.has(f.ax * 1e5 + f.az)) ? fh + 0.2 : 0.5);
          if (K && K.pier) R.kh = kitPiers(this, ctx, f, bw, nb, yb, flatTop - (st.cornice ? 0.3 + 0.9 * clamp(0.35 + ctx.h * 0.008, 0.4, 1.1) : 0.4));
          piers(2, 0.6, 0.4, own, st.tint); R.kh = null; break;
        }
        case 'columns': piers(2, 0.45, 0.45, metal, tb([0.3, 0.31, 0.33])); break;
        case 'bands': ledges(0.35, 0.3, 0.05, trim, st.trimTint); break;
        case 'balcony': {
          if (L < 6) break;
          const slab = [-1, -1, seed, enc(PBR.CONCRETE_PANEL, MODE.PLAIN)], rail = tb(pick([[0.3, 0.33, 0.35], [0.86, 0.86, 0.84], [0.2, 0.2, 0.21]], rm()));
          const anc = ctx.kit ? kitGalleries(this, ctx, f, bw, nb, y0) : null; // the kit's balconies in their place, bay by bay
          for (let k = 1; k < floors; k++) {
            const y = k * fh;
            if (y < y0 + 2 || y > flatTop - 1) continue;
            R.kh = k < this.detailFloors ? anc : null;
            bump(0.4, L - 0.4, y - 0.25, y, 0, 1.5, slab, tb([0.86, 0.86, 0.84]), y < 9 ? TOP | BOTTOM : BOTTOM);
            bump(0.4, L - 0.4, y, y + 1.0, 1.4, 1.5, metal, rail, BACK);
          }
          R.kh = null;
          break;
        }
      }
    }
  }
  /**
   * An open parking deck on wall i near the car (the far level keeps the shell with its texture): at each floor a
   * concrete band (the slab edge and the parapet), behind it the dark deck (its ceiling, floor and the back, on the
   * footprint inset by ctx.deckD) and the cars parked nose to the wall. In the relief buffer, with no fold: no shadow
   * draw for a cell whose near level is only decks (the roof in the base still casts the deck's shadow).
   */
  deck(ctx, f, y0, i, dressed = false) {
    const { st, fh, floors, seed, flatTop, rm, cell, outer } = ctx;
    const N = cell.rel; cell.deck = true;
    const L = f.L, n = outer.length, DR = ctx.deckRing, D = DR ? ctx.deckD : 1.2;
    const P = (q, e, y) => [f.ax + f.dx * q + f.ox * e, y, f.az + f.dz * q + f.oz * e];
    const ia = DR ? DR[i] : P(0, -D, 0), ie = DR ? DR[(i + 1) % n] : P(L, -D, 0);
    const A = (p, y) => (p.length === 2 ? [p[0], y, p[1]] : [p[0], y, p[2]]);
    const con = [-1, -1, seed, enc(st.pbr, MODE.PLAIN)], dark = [-1, -1, seed, enc(PBR.PLAIN, MODE.PLAIN)], up = [0, 1, 0], o = [f.ox, 0, f.oz];
    const car = [-1, -1, seed, enc(PBR.PLAIN, MODE.PLAIN)], ang = Math.atan2(f.dz, f.dx);
    for (let k = 0; k < floors; k++) {
      const y = k * fh, yo = y + Math.max(1.1, 0.3 * fh), yc = Math.min(flatTop, (k + 1) * fh - 0.1 * fh), yb = Math.max(y0, k ? y - 0.1 * fh : y0);
      if (yc < y0 + 0.5) continue;
      N.wall = f.wall;
      if (yo > yb) N.q([P(0, 0, yb), P(L, 0, yb), P(L, 0, yo), P(0, 0, yo)], o, con, st.tint);
      N.q([P(0, 0, yo), P(L, 0, yo), P(L, -0.25, yo), P(0, -0.25, yo)], up, con, st.tint);
      if (k === floors - 1) N.q([P(0, 0, yc), P(L, 0, yc), P(L, 0, flatTop), P(0, 0, flatTop)], o, con, st.tint);
      N.q([P(0, 0, yc), P(L, 0, yc), A(ie, yc), A(ia, yc)], [0, -1, 0], dark, tb([0.3, 0.3, 0.29]));
      N.q([A(ia, y + 0.02), A(ie, y + 0.02), P(L, -0.25, y + 0.02), P(0, -0.25, y + 0.02)], up, con, tb([0.48, 0.48, 0.46]));
      N.q([A(ia, y), A(ie, y), A(ie, yc), A(ia, yc)], o, dark, tb([0.07, 0.07, 0.075]));
      N.wall = null;
      if (!rm || D < 5.6 || y < y0 || y > 7) continue; // cars on the floors seen from the street
      for (let q = 1.6; q + 1.2 < L; q += 2.6) {
        if (rm() > 0.62) continue;
        const c = P(q, -2.6, 0);
        const colour = pick(CAR_PAINT, rm()); // preserve the generator sequence for adjoining walls
        if (!dressed) this.box(N, c[0], c[2], y + 0.02, 1.8, 4.3, 1.35, ang + Math.PI / 2, car, tb(colour));
      }
    }
  }
  /**
   * A house (style.massing): a foundation course and a chimney on its pitched roof (base, seen from afar) and, near the
   * car (R, the relief buffer), a porch on its street front: a deck on the ground, steps, posts and a roof, a door.
   */
  house(ctx, B, R, segs, rs, wallTop, roofH, topH, ring = ctx.outer) {
    const { st, seed, outer, c, rm, base } = ctx;
    const brick = [-1, -1, seed, enc(PBR.BRICK_RED, MODE.PLAIN)], bt = tb(pick([[0.8, 0.7, 0.66], [0.62, 0.6, 0.58], [0.9, 0.82, 0.76]], rm()));
    const o = offsetRing(outer, 0.08), n = outer.length;
    for (let i = 0; i < n; i++) {
      const a = o[i], e = o[(i + 1) % n], L = Math.hypot(e[0] - a[0], e[1] - a[1]);
      if (L > 0.3) B.q([[a[0], -1, a[1]], [e[0], -1, e[1]], [e[0], 0.7, e[1]], [a[0], 0.7, a[1]]], [(e[1] - a[1]) / L, 0, -(e[0] - a[0]) / L], brick, bt);
    }
    if (rs === 'gabled' && roofH > 1) { // a chimney through the roof near one gable end
      const ax = longAxis(outer);
      let dm = 0; for (const p of outer) dm = Math.max(dm, (p[0] - c[0]) * ax[0] + (p[1] - c[1]) * ax[1]);
      const sg = rm() < 0.5 ? 1 : -1, x = c[0] + ax[0] * sg * (dm - 1.1), z = c[1] + ax[1] * sg * (dm - 1.1);
      this.box(B, x, z, wallTop - 0.5, 0.7, 0.9, topH(x, z) - wallTop + 1.4, Math.atan2(ax[1], ax[0]), brick, bt);
    }
    if (R && ctx.house && ctx.kit) { // the kit's door, porch, garage, eaves and gables (KitHouse.js)
      const ov = 0.35, hip = !!rs && !topH && outer.length === 4, half = minWidth(outer) / 2, slope = roofH / Math.max(0.5, half);
      const peaks = topH ? segs.filter((q) => q.isOuter && !q.hidden && q.yb > wallTop + 0.4 && q.yb > q.ya).map((q) => [q.f, q.f.L, q.yb - wallTop]) : [];
      kitHome(this, ctx, segs.filter((q) => q.isOuter), {
        over: topH || hip ? ov : 0, slope, rise: roofH, peaks, eave: (f) => (topH || hip ? (topH && Math.max(topH(f.ax, f.az), topH(f.ax + f.dx * f.L, f.az + f.dz * f.L)) > wallTop + 0.1 ? null : wallTop - ov * slope) : null),
        plane: (f, s, d) => (topH ? topH(f.ax + f.dx * s - f.ox * d, f.az + f.dz * s - f.oz * d) : wallTop + d * slope),
      });
      return;
    }
    if (!R || st.bays) return;
    let best = null;
    const front = (sg) => (sg.street || this.isStreet(sg.f.mx + sg.f.ox * 12, sg.f.mz + sg.f.oz * 12) ? 1 : 0); // a front yard: the street 12 m out
    let bf = -1;
    for (const sg of segs) { if (sg.hidden || sg.f.L < 5) continue; const k = front(sg); if (k > bf || (k === bf && sg.f.L > best.f.L)) { best = sg; bf = k; } }
    if (!best) return;
    const f = best.f, W = Math.min(f.L - 1, 6.5), s0 = (f.L - W) / 2 + (f.L - W - 1) * (rm() - 0.5) * 0.8, s1 = s0 + W, sm = (s0 + s1) / 2;
    const g = this.groundAt ? Math.max(0, this.groundAt(f.ax + f.dx * sm + f.ox * 2, f.az + f.dz * sm + f.oz * 2) - base) : 0;
    const wood = [-1, -1, seed, enc(PBR.PLAIN, MODE.PLAIN)], paint = tb(pick([[0.95, 0.94, 0.9], [0.86, 0.82, 0.74], [0.5, 0.52, 0.5]], rm()));
    const dy = g + 0.55, ry = Math.min(wallTop - 0.2, dy + 2.6);
    const K = this.kit && ctx.cell ? ctx.kit || this.kitFor(ctx) : null, pm = K && this.kit.pieces['atl-porch'].meta, ky = K ? Math.min(1, (wallTop - 0.1 - g) / pm.H) : 0;
    if (K && W >= pm.Wr[0] && ky > 0.78) { // the kit's porch (posts, rails, a lattice, steps) in place of the boxes
      R.kh = [f.ax + f.dx * sm, f.az + f.dz * sm];
      this.kput(K, 'atl-porch', f, s1, g, 0, W - pm.W, 0, 1, ky, 0.5, R.kh, kitTint(paint));
    }
    this.bump(R, f, s0, s1, g - 0.3, dy, 0, 2.2, wood, tb([0.55, 0.5, 0.45]), SIDES | TOP, false);
    this.bump(R, f, sm - 0.7, sm + 0.7, g - 0.2, g + 0.37, 2.2, 2.55, wood, tb([0.6, 0.56, 0.5]), SIDES | TOP, false);
    this.bump(R, f, sm - 0.7, sm + 0.7, g - 0.2, g + 0.18, 2.55, 2.9, wood, tb([0.6, 0.56, 0.5]), SIDES | TOP, false);
    for (const q of W > 4 ? [s0 + 0.12, sm - 0.85, sm + 0.85, s1 - 0.12] : [s0 + 0.12, s1 - 0.12]) this.bump(R, f, q - 0.1, q + 0.1, dy, ry, 1.95, 2.15, wood, paint, SIDES);
    this.bump(R, f, s0 - 0.1, s1 + 0.1, ry, ry + 0.3, 0, 2.4, wood, paint, SIDES | TOP | BOTTOM);
    R.kh = null;
    this.bump(R, f, sm - 0.5, sm + 0.5, dy, Math.min(ry - 0.2, dy + 2.1), 0, 0.04, wood, tb(pick([[0.25, 0.12, 0.1], [0.1, 0.16, 0.12], [0.12, 0.12, 0.14]], rm())), 0, false);
  }

  // ---------------------------------------------------------------- trims
  parapet(buf, outer, y0, ph, wallInfo, tint, capInfo, capTint, coping, big = false, cap = buf) {
    const inset = insetRing(outer, 0.35);
    if (!inset) return;
    // big (style.massing): the coping grows with the parapet (a tower's cap is a line that reads from a kilometre away)
    const ov = big ? clamp(0.03 + ph * 0.06, 0.06, 0.4) : 0.06, ct = big ? clamp(0.06 + ph * 0.07, 0.14, 0.6) : 0.14;
    const out = coping ? offsetRing(outer, ov) : outer;
    const n = outer.length, y1 = y0 + ph;
    if (cap.kit) cap.kit(y1 + 0.08, ct);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const a = inset[i], b = inset[j], oa = out[i], ob = out[j];
      const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
      if (L < 0.05) continue;
      const ix = -dz / L, iz = dx / L;
      buf.q([[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], [ix, 0, iz], wallInfo, tint);
      const yc = y1 + (coping ? 0.08 : 0);
      if (cap.at) cap.at(i);
      cap.q([[oa[0], yc, oa[1]], [ob[0], yc, ob[1]], [b[0], yc, b[1]], [a[0], yc, a[1]]], [0, 1, 0], capInfo, capTint);
      if (coping) {
        const ex = ob[0] - oa[0], ez = ob[1] - oa[1], El = Math.hypot(ex, ez) || 1;
        const nx = ez / El, nz = -ex / El;
        cap.q([[oa[0], yc - ct, oa[1]], [ob[0], yc - ct, ob[1]], [ob[0], yc, ob[1]], [oa[0], yc, oa[1]]], [nx, 0, nz], capInfo, capTint);
        if (ov > 0.12) cap.q([[oa[0], yc - ct, oa[1]], [ob[0], yc - ct, ob[1]], [outer[j][0], yc - ct, outer[j][1]], [outer[i][0], yc - ct, outer[i][1]]], [0, -1, 0], capInfo, capTint);
      }
    }
    if (cap.done) cap.done();
  }
  /** Thin projecting band (string course / fascia): front + top + bottom. */
  ledge(buf, outer, y, hgt, proj, info, tint) {
    const off = offsetRing(outer, proj);
    const n = outer.length;
    if (buf.kit) buf.kit(y, hgt, proj);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = outer[i], b = outer[j], oa = off[i], ob = off[j];
      const ex = ob[0] - oa[0], ez = ob[1] - oa[1], El = Math.hypot(ex, ez);
      if (El < 0.05) continue;
      if (buf.at) buf.at(i);
      const nx = ez / El, nz = -ex / El;
      buf.q([[oa[0], y, oa[1]], [ob[0], y, ob[1]], [ob[0], y + hgt, ob[1]], [oa[0], y + hgt, oa[1]]], [nx, 0, nz], info, tint);
      buf.q([[a[0], y + hgt, a[1]], [b[0], y + hgt, b[1]], [ob[0], y + hgt, ob[1]], [oa[0], y + hgt, oa[1]]], [0, 1, 0], info, tint);
      buf.q([[a[0], y, a[1]], [b[0], y, b[1]], [ob[0], y, ob[1]], [oa[0], y, oa[1]]], [0, -1, 0], info, tint);
    }
    if (buf.done) buf.done();
  }
  /** Classical cornice: soffit, bed moulding (sloped), fascia, top. */
  cornice(buf, outer, y, P, H, info, tint) {
    const o1 = offsetRing(outer, P * 0.35), o2 = offsetRing(outer, P);
    const n = outer.length, yb = y + H * 0.35, yt = y + H;
    if (buf.kit) buf.kit(y, P);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = outer[i], b = outer[j];
      const ex = o2[j][0] - o2[i][0], ez = o2[j][1] - o2[i][1], El = Math.hypot(ex, ez);
      if (El < 0.05) continue;
      if (buf.at) buf.at(i);
      const nx = ez / El, nz = -ex / El;
      // bed moulding: from the wall at y up/out to o1 at yb (sloped, facing out-down)
      const sn = [nx * 0.7, -0.7, nz * 0.7];
      buf.q([[a[0], y, a[1]], [b[0], y, b[1]], [o1[j][0], yb, o1[j][1]], [o1[i][0], yb, o1[i][1]]], sn, info, tint);
      // soffit o1 -> o2 at yb
      buf.q([[o1[i][0], yb, o1[i][1]], [o1[j][0], yb, o1[j][1]], [o2[j][0], yb, o2[j][1]], [o2[i][0], yb, o2[i][1]]], [0, -1, 0], info, tint);
      // fascia
      buf.q([[o2[i][0], yb, o2[i][1]], [o2[j][0], yb, o2[j][1]], [o2[j][0], yt, o2[j][1]], [o2[i][0], yt, o2[i][1]]], [nx, 0, nz], info, tint);
      // top back to the wall line
      buf.q([[a[0], yt, a[1]], [b[0], yt, b[1]], [o2[j][0], yt, o2[j][1]], [o2[i][0], yt, o2[i][1]]], [0, 1, 0], info, tint);
    }
    if (buf.done) buf.done();
  }

  // ---------------------------------------------------------------- storefront: signs, awnings, blade signs
  /**
   * K (the building kit's context, kitFor): the sign, awning and blade sign are its pieces (sign-fascia, awning-shed,
   * blade-sign, gooseneck lamps over pre-war signs), these quads at the pieces' sizes in the near level's relief (hidden
   * within KIT_FAR of the camera, RelBuf.kh) and the far level instead of the base; the same draws either way.
   */
  storefront(buf, f, st, fh, rnd, seed, u0, gl = () => 0, K = null) {
    const nb = Math.max(1, Math.round(f.L / st.bayW)), bw = f.L / nb;
    const R = K && buf.rel;
    if (K) buf = { q: (...a) => { R.q(...a); buf.far.q(...a); }, poly: (...a) => { R.poly(...a); buf.far.poly(...a); }, far: buf.far };
    // a kit piece at s; the quads drawn next are what it replaces (hidden by its anchor), unless it is an extra (sd < 0)
    const kp = (name, s, y, dW, ky, tB, sd = 0.5, tC = K.tC) => { const a = [f.ax + f.dx * s, f.az + f.dz * s]; if (sd > 0) R.kh = a; this.kput(K, name, f, s, y, 0, dW, 0, 1, ky, sd, a, kitTint(tB), 1, 1, tC); };
    const P = (s, y, e) => [f.ax + f.dx * s + f.ox * e, y, f.az + f.dz * s + f.oz * e];
    const n = [f.ox, 0, f.oz], d = [f.dx, 0, f.dz];
    const yTopGlass = WIN_RECTS[FACADE.STOREFRONT][0][3] * fh;
    const side = [-1, -1, seed, enc(PBR.PLAIN, MODE.PLAIN)];
    let i = 0;
    while (i < nb) {
      const w = Math.min(nb - i, 1 + Math.floor(rnd() * 3));
      const s0 = i * bw + 0.15, s1 = (i + w) * bw - 0.15;
      i += w;
      if (s1 - s0 < 1.5) continue;
      const len = s1 - s0;
      if (Math.max(gl(s0), gl(s1), gl((s0 + s1) / 2)) > 0.35) continue; // shop front buried by the rising street
      // sign board (front + top)
      if (rnd() < 0.72) {
        let y0 = yTopGlass + 0.12, y1 = Math.min(fh - 0.08, y0 + 0.55 + rnd() * 0.3), e = 0.12 + rnd() * 0.06;
        const col = tb(pick(PAL.sign, rnd()), 0.9 + rnd() * 0.2);
        let fs0 = s0, fs1 = s1, fy0, fy1, fe;
        if (K) { // the kit's sign band: from the bay pieces' head (0.6 under the floor line) + 0.08 to 0.06 under it
          y0 = fh - 0.52; y1 = fh - 0.06; e = 0.2;
          const ky = (y1 - y0) / 0.75;
          kp('sign-fascia', s1, y0, len - 3.2, ky, col);
          fs0 = s0 + 0.06; fs1 = s1 - 0.06; fy0 = y0 + 0.06 * ky; fy1 = y0 + 0.64 * ky; fe = 0.155; // its frame's opening
          // gooseneck lamps over a pre-war sign, clear of the first floor's sills
          if (st.prewar && len >= 2.5 && khash(seed, 300 + i) < 0.6 && WIN_RECTS[st.win] && WIN_RECTS[st.win][0][2] * fh > 0.45) for (const q of [s0 + 0.5, s1 - 0.5]) kp('gooseneck-lamp', q, fh, 0, 1, col, -0.5);
        }
        const info = [rnd() < 0.85 ? 1 : 0, len, rnd(), enc(PBR.PLAIN, MODE.SIGN)];
        const kh = R && R.kh; if (R) R.kh = null; // the face stays the engine's, in the kit's frame
        buf.q([P(fs0, fy0 ?? y0, fe ?? e), P(fs1, fy0 ?? y0, fe ?? e), P(fs1, fy1 ?? y1, fe ?? e), P(fs0, fy1 ?? y1, fe ?? e)], n, info, col, (p, k) => [k === 1 || k === 2 ? len : 0, k >= 2 ? 1 : 0]);
        if (R) R.kh = kh;
        buf.q([P(s0, y1, 0), P(s1, y1, 0), P(s1, y1, e), P(s0, y1, e)], [0, 1, 0], side, col);
      }
      // awning: double-sided fabric slope + valance, cheeks
      if (rnd() < 0.38) {
        let ya = yTopGlass + 0.05, out = 1.1 + rnd() * 0.5, drop = 0.55 + rnd() * 0.25;
        const col = tb(pick(PAL.awning, rnd()));
        const info = [0, rnd() < 0.35 ? 1 : 0, seed, enc(PBR.FABRIC, MODE.SIGN)];
        if (K) { ya = fh - 0.6; out = 1.3; drop = 0.7;
          const dome = K.awning === 'awning-dome' && len <= 4, rods = /canopy/.test(K.awning) && len >= 2.4 && len <= 8; // a barrel, or a glass canopy on rods, on some buildings
          if (rods) kp(K.awning, s1, fh - 0.74, len - this.kit.pieces[K.awning].meta.W, 1, [40, 42, 46]);
          else kp(dome ? 'awning-dome' : 'awning-shed', s1, ya, len - (dome ? 2 : 3.2), 1, col, 0.5, info[1] ? AWNING_STRIPE : kitTint(col));
        } // the kit's awning, striped as the engine's
        const a0 = P(s0, ya, 0.02), a1 = P(s1, ya, 0.02), b1 = P(s1, ya - drop, out), b0 = P(s0, ya - drop, out);
        const sl = Math.hypot(out, drop), un = [f.ox * drop / sl, out / sl, f.oz * drop / sl];
        const uv = (p, k) => [(k === 1 || k === 2 ? s1 : s0), k >= 2 ? 1 : 0];
        buf.q([a0, a1, b1, b0], un, info, col, uv);
        buf.q([a0, a1, b1, b0], un.map((v) => -v), info, col.map((v) => Math.round(v * 0.75)), uv);
        const v0 = P(s0, ya - drop - 0.25, out), v1 = P(s1, ya - drop - 0.25, out);
        buf.q([b0, b1, v1, v0], n, info, col, uv);
        buf.q([b0, b1, v1, v0], n.map((v) => -v), info, col, uv);
        buf.poly([P(s0, ya, 0.02), P(s0, ya - drop, out), P(s0, ya - drop, 0.02)], d.map((v) => -v), info, col);
        buf.poly([P(s1, ya, 0.02), P(s1, ya - drop, out), P(s1, ya - drop, 0.02)], d, info, col);
      }
      // projecting blade sign (older commercial streets)
      if (st.prewar && rnd() < 0.14) {
        let s = rnd() < 0.5 ? s0 + 0.2 : s1 - 0.2, y0 = fh + 0.5, y1 = y0 + 1.8 + rnd() * 1.5, e0 = 0.25, e1 = 1.15, t = 0.09;
        const col = tb(pick(PAL.sign, rnd()));
        if (K) { y0 = fh + 0.62; y1 = y0 + 1; t = 0.1; kp('blade-sign', s, y1 + 0.08, 0, 1, col); } // the kit's blade sign (its panel 0.08 to 1.08 under its arm)
        const info = [1, e1 - e0, rnd(), enc(PBR.PLAIN, MODE.SIGN)];
        for (const sg of [-1, 1]) {
          const ss = s + sg * t;
          buf.q([P(ss, y0, e0), P(ss, y0, e1), P(ss, y1, e1), P(ss, y1, e0)], d.map((v) => v * sg), info, col, (p, k) => [k === 1 || k === 2 ? e1 - e0 : 0, k >= 2 ? 1 : 0]);
        }
        buf.q([P(s - t, y0, e1), P(s + t, y0, e1), P(s + t, y1, e1), P(s - t, y1, e1)], n, side, col);
      }
      if (R) R.kh = null;
    }
    void u0;
  }

  // ---------------------------------------------------------------- Victorian / Edwardian bay window
  bayWindow(buf, f, st, fh, floors, top, seed, gl = () => 0, K = null) {
    const W = Math.min(3.8, f.L * 0.5), Pj = 0.75;
    const c = f.L * 0.5 + (f.L > 9 ? (seed - 0.5) * (f.L - W - 2) : 0);
    const s0 = c - W / 2, s1 = c + W / 2, f0 = s0 + Pj, f1 = s1 - Pj;
    const y0 = Math.max(floors >= 3 ? fh + 0.15 : 0.7, Math.max(gl(s0), gl(s1), gl(c)) + 2.6), y1 = top - 0.45;
    if (y1 - y0 < 2) return;
    if (K) { // the kit's bay a storey at a time, its cap on top
      const m = this.kit.pieces['bay-window'].meta, n = Math.max(1, Math.round((y1 - y0) / fh)), hh = (y1 - y0) / n, u = W / m.W, anc = [f.ax + f.dx * c, f.az + f.dz * c];
      if (hh >= m.Hr[0] && hh <= m.Hr[1]) {
        for (let k = 0; k < n; k++) this.kput(K, 'bay-window', f, s1, y0 + k * hh, 0, 0, hh - m.H, 1, 1, 0.5, anc, K.tB, u);
        this.kput(K, 'bay-window-cap', f, s1, y1, 0, 0, 0, 1, 0.35 / 0.5, 0.5, anc, K.tB, u);
        buf = this.kitSink(K, anc, true);
      }
    }
    const P = (s, e, y) => [f.ax + f.dx * s + f.ox * e, y, f.az + f.dz * s + f.oz * e];
    const pts = [[s0, 0], [f0, Pj], [f1, Pj], [s1, 0]];
    const info = [FACADE.VICTORIAN, -1, seed, enc(st.pbr, MODE.WALL)];
    let ucur = 0;
    for (let k = 0; k < 3; k++) {
      const [sa, ea] = pts[k], [sb, eb] = pts[k + 1];
      const A0 = P(sa, ea, y0), B0 = P(sb, eb, y0);
      const dx = B0[0] - A0[0], dz = B0[2] - A0[2], l = Math.hypot(dx, dz);
      const nrm = [dz / l, 0, -dx / l];
      const fl = (y) => y / fh;
      const uw = Math.max(0.6, l / 2.0);
      buf.q([A0, B0, P(sb, eb, y1), P(sa, ea, y1)], nrm, info, st.tint, (p, i) => [ucur + (i === 1 || i === 2 ? uw : 0), fl(p[1])]);
      ucur += uw;
    }
    // caps: bottom soffit and top with a small cornice
    const ring = pts.map(([s, e]) => P(s, e, 0));
    const trim = [-1, -1, seed, enc(st.trimPbr, MODE.PLAIN)];
    buf.poly(ring.map((p) => [p[0], y0, p[2]]), [0, -1, 0], trim, st.trimTint);
    const top2 = pts.map(([s, e]) => P(s + (s < c ? -0.15 : 0.15) * (e === 0 ? 1 : 0.4), e + 0.15, 0));
    buf.poly(top2.map((p) => [p[0], y1 + 0.35, p[2]]), [0, 1, 0], trim, st.trimTint);
    for (let k = 0; k < 3; k++) {
      const a = top2[k], b = top2[k + 1], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1;
      buf.q([[a[0], y1, a[2]], [b[0], y1, b[2]], [b[0], y1 + 0.35, b[2]], [a[0], y1 + 0.35, a[2]]], [dz / l, 0, -dx / l], trim, st.trimTint);
      const r0 = ring[k], r1 = ring[k + 1];
      buf.q([[r0[0], y1, r0[2]], [r1[0], y1, r1[2]], [b[0], y1, b[2]], [a[0], y1, a[2]]], [0, -1, 0], trim, st.trimTint);
    }
    if (K) K.cell.rel.kh = null;
  }

  // ---------------------------------------------------------------- fire escape (near detail level)
  fireEscape(buf, f, st, fh, floors, top, rnd, base, K = null) {
    const nb = Math.max(1, Math.round(f.L / st.bayW)), bw = f.L / nb;
    const k = Math.floor(rnd() * Math.max(1, nb - 1));
    const s0 = k * bw + 0.15, s1 = Math.min(f.L - 0.15, (k + 2) * bw - 0.15), Wd = s1 - s0, D = 1.1;
    if (Wd < 2.4) return;
    const pm = this.kit && this.kit.pieces['fe-platform'].meta, sm = this.kit && this.kit.pieces['fe-stair'].meta;
    const kit = K && Wd <= pm.Wr[1] && fh >= sm.Hr[0] && fh <= sm.Hr[1] && Wd >= sm.W + 0.6, anc = [f.ax + f.dx * (s0 + s1) / 2, f.az + f.dz * (s0 + s1) / 2];
    if (kit) buf = this.kitSink(K, anc, false); // the kit's landings and flights in its place
    const P = (s, e, y) => [f.ax + f.dx * s + f.ox * e, y, f.az + f.dz * s + f.oz * e];
    const n = [f.ox, 0, f.oz], d = [f.dx, 0, f.dz];
    const col = tb([0.1, 0.1, 0.11]);
    const solid = [-1, -1, 0.5, enc(PBR.PLAIN, MODE.PLAIN)];
    const bars = [0, 0, 0.5, enc(PBR.PLAIN, MODE.GRATE)];
    const both = (pts, nn, info, uv) => { buf.q(pts, nn, info, col, uv); buf.q(pts, nn.map((v) => -v), info, col, uv); };
    const topRow = Math.min(floors - 1, Math.floor((top - 1) / fh));
    for (let fl = 1; fl <= topRow; fl++) {
      const y = fl * fh + 0.02;
      // slab (grated platform drawn solid, thin)
      buf.q([P(s0, 0.02, y), P(s1, 0.02, y), P(s1, D, y), P(s0, D, y)], [0, 1, 0], solid, col);
      buf.q([P(s0, 0.02, y - 0.06), P(s1, 0.02, y - 0.06), P(s1, D, y - 0.06), P(s0, D, y - 0.06)], [0, -1, 0], solid, col);
      buf.q([P(s0, D, y - 0.06), P(s1, D, y - 0.06), P(s1, D, y), P(s0, D, y)], n, solid, col);
      if (kit) {
        this.kput(K, 'fe-platform', f, s1, y, 0, Wd - pm.W, 0, 1, 1, 0.5, anc, K.tB);
        if (fl < topRow) this.kput(K, fl % 2 ? 'fe-stair' : 'fe-stair~m', f, (s0 + s1) / 2 + sm.W / 2, y, 0, 0, 0, 1, fh / sm.H, 0.5, anc, K.tB);
      }
      // railings
      both([P(s0, D, y), P(s1, D, y), P(s1, D, y + 0.95), P(s0, D, y + 0.95)], n, bars, (p, i) => [i === 1 || i === 2 ? Wd : 0, i >= 2 ? 1 : 0]);
      both([P(s0, 0.02, y), P(s0, D, y), P(s0, D, y + 0.95), P(s0, 0.02, y + 0.95)], d, bars, (p, i) => [i === 1 || i === 2 ? D : 0, i >= 2 ? 1 : 0]);
      both([P(s1, 0.02, y), P(s1, D, y), P(s1, D, y + 0.95), P(s1, 0.02, y + 0.95)], d, bars, (p, i) => [i === 1 || i === 2 ? D : 0, i >= 2 ? 1 : 0]);
      // stair to the next landing (alternating direction), treads pattern
      if (fl < topRow) {
        const sw = 0.62, e0 = D - sw - 0.05, e1 = D - 0.05;
        const left = fl % 2 === 0;
        const sa = left ? s0 + 0.3 : s1 - 0.3, sb = left ? s1 - 0.6 : s0 + 0.6;
        const y2 = y + fh;
        const run = Math.hypot(sb - sa, fh);
        const info = [1, 0, 0.5, enc(PBR.PLAIN, MODE.GRATE)];
        const nrm = [0, 1, 0];
        both([P(sa, e0, y), P(sa, e1, y), P(sb, e1, y2), P(sb, e0, y2)], nrm, info, (p, i) => [i === 1 || i === 2 ? 1 : 0, i >= 2 ? run : 0]);
      }
    }
    // drop ladder under the first landing
    const yl = fh + 0.02, sL = s0 + 0.5;
    const ladder = [2, 0, 0.5, enc(PBR.PLAIN, MODE.GRATE)];
    const yBottom = Math.max(yl - 3.2, (this.groundAt ? this.groundAt(...[f.ax + f.dx * sL, f.az + f.dz * sL]) - base : 0) + 2.4);
    if (yl - yBottom > 0.6) {
      both([P(sL, D - 0.08, yBottom), P(sL + 0.45, D - 0.08, yBottom), P(sL + 0.45, D - 0.08, yl), P(sL, D - 0.08, yl)], n, ladder, (p, i) => [i === 1 || i === 2 ? 1 : 0, p[1] - yBottom]);
      if (kit) this.kput(K, 'fe-drop-ladder', f, sL + 0.45, yl, D, 0, 0, 1, (yl - yBottom) / 3.2, 0.5, anc, K.tB);
    }
    if (kit) K.cell.rel.kh = null;
  }

  // ---------------------------------------------------------------- balconies (near detail level)
  balconies(buf, f, st, fh, floors, top, rnd, seed, K = null) {
    const ctx0 = { kit: K, seed, fh };
    const nb = Math.max(1, Math.round(f.L / st.bayW)), bw = f.L / nb;
    const bn = K ? K.balcony : 'balcony-rail', bm = this.kit && this.kit.pieces[bn].meta, kit = K && bw - 0.4 >= bm.Wr[0] && bw - 0.4 <= bm.Wr[1], anc = [f.mx, f.mz];
    if (kit) buf = this.kitSink(K, anc, false); // the kit's balcony on each in its place
    const pattern = Math.floor(seed * 3); // 0 every bay, 1 alternate, 2 stacked pairs
    const col = tb([0.86, 0.86, 0.84]), rail = tb([0.2, 0.21, 0.22]);
    const slab = [-1, -1, seed, enc(PBR.CONCRETE_PANEL, MODE.PLAIN)];
    const bars = [0, 0, seed, enc(PBR.PLAIN, MODE.GRATE)];
    const P = (s, e, y) => [f.ax + f.dx * s + f.ox * e, y, f.az + f.dz * s + f.oz * e];
    const n = [f.ox, 0, f.oz], d = [f.dx, 0, f.dz], D = 1.25;
    for (let fl = 1; fl < floors; fl++) {
      const y = fl * fh;
      if (y > top - 1) break;
      for (let i = 0; i < nb; i++) {
        if (pattern === 1 && (i + fl) % 2) continue;
        if (pattern === 2 && i % 3 === 2) continue;
        const s0 = i * bw + 0.2, s1 = (i + 1) * bw - 0.2;
        if (kit) this.kput(K, bn, f, s1, y, 0, s1 - s0 - bm.W, bm.Hr ? clamp(fh - 0.05, bm.Hr[0], bm.Hr[1]) - bm.H : 0, 1, 1, 0.5, anc, K.tB), kitLived(this, ctx0, f, (s0 + s1) / 2, s1 - s0, y, fl * 131 + i);
        buf.q([P(s0, 0, y), P(s1, 0, y), P(s1, D, y), P(s0, D, y)], [0, 1, 0], slab, col);
        buf.q([P(s0, 0, y - 0.18), P(s1, 0, y - 0.18), P(s1, D, y - 0.18), P(s0, D, y - 0.18)], [0, -1, 0], slab, col);
        buf.q([P(s0, D, y - 0.18), P(s1, D, y - 0.18), P(s1, D, y), P(s0, D, y)], n, slab, col);
        buf.q([P(s0, 0, y - 0.18), P(s0, D, y - 0.18), P(s0, D, y), P(s0, 0, y)], d.map((v) => -v), slab, col);
        buf.q([P(s1, 0, y - 0.18), P(s1, D, y - 0.18), P(s1, D, y), P(s1, 0, y)], d, slab, col);
        const W = s1 - s0;
        for (const sg of [1, -1]) {
          buf.q([P(s0, D, y), P(s1, D, y), P(s1, D, y + 1.05), P(s0, D, y + 1.05)], n.map((v) => v * sg), bars, rail, (p, k) => [k === 1 || k === 2 ? W : 0, k >= 2 ? 1 : 0]);
          buf.q([P(s0, 0, y), P(s0, D, y), P(s0, D, y + 1.05), P(s0, 0, y + 1.05)], d.map((v) => v * sg), bars, rail, (p, k) => [k === 1 || k === 2 ? D : 0, k >= 2 ? 1 : 0]);
          buf.q([P(s1, 0, y), P(s1, D, y), P(s1, D, y + 1.05), P(s1, 0, y + 1.05)], d.map((v) => v * sg), bars, rail, (p, k) => [k === 1 || k === 2 ? D : 0, k >= 2 ? 1 : 0]);
        }
      }
    }
    if (kit) K.cell.rel.kh = null;
  }

  // ---------------------------------------------------------------- roofs
  flatPolygon(buf, outer, holes, y, info, tint, up) {
    let faces;
    try { faces = THREE.ShapeUtils.triangulateShape(outer.map(this._v2), holes.map((hr) => hr.map(this._v2))); } catch { return; }
    if (!faces || !faces.length) return;
    const all = outer.concat(...holes);
    const k = all.map((p) => buf.v(p[0], y, p[1], 0, up ? 1 : -1, 0, p[0] / 3, p[1] / 3, info, tint));
    for (const f of faces) if (k[f[0]] !== undefined && k[f[1]] !== undefined && k[f[2]] !== undefined) buf.tri(k[f[0]], k[f[1]], k[f[2]]);
  }
  heightPolygon(buf, ring, topH, info, tint) {
    if (!ring || ring.length < 3) return;
    let faces;
    try { faces = THREE.ShapeUtils.triangulateShape(ring.map(this._v2), []); } catch { return; }
    if (!faces || !faces.length) return;
    const P = ring.map((p) => [p[0], topH(p[0], p[1]), p[1]]);
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length];
      nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]);
    }
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
    const k = P.map((p) => buf.v(p[0], p[1], p[2], nx, ny, nz, p[0] / 3, p[2] / 3, info, tint));
    for (const f of faces) if (k[f[0]] !== undefined && k[f[1]] !== undefined && k[f[2]] !== undefined) buf.tri(k[f[0]], k[f[1]], k[f[2]]);
  }
  hipRoof(buf, q, y0, rh, info, tint, ov = 0, seed = 0.5, st = null) {
    const e = (i) => Math.hypot(q[(i + 1) % 4][0] - q[i][0], q[(i + 1) % 4][1] - q[i][1]);
    const s = e(0) + e(2) > e(1) + e(3) ? 0 : 1;
    const mid = (i) => [(q[i][0] + q[(i + 1) % 4][0]) / 2, (q[i][1] + q[(i + 1) % 4][1]) / 2];
    const mA = mid((s + 1) % 4), mB = mid((s + 3) % 4);
    const shortHalf = (e((s + 1) % 4) + e((s + 3) % 4)) / 4;
    const dx = mB[0] - mA[0], dz = mB[1] - mA[1], L = Math.hypot(dx, dz);
    if (L < 2 * shortHalf + 0.2) { this.taperRoof(buf, q, centroid(q), y0, rh, [[1, 0], [0, 1]], info, tint); return; }
    const ux = dx / L, uz = dz / L;
    const rA = [mA[0] + ux * shortHalf, y0 + rh, mA[1] + uz * shortHalf], rB = [mB[0] - ux * shortHalf, y0 + rh, mB[1] - uz * shortHalf];
    // eaves: the same planes continued ov beyond the walls (dropping ov * slope), plus fascia / soffit
    const slope = rh / Math.max(0.5, shortHalf), qO = ov ? offsetRing(q, ov) : q, yE = y0 - ov * slope;
    const C = qO.map((p) => [p[0], yE, p[1]]);
    if (ov) this.eaves(buf, q, qO, () => yE, seed, st);
    const i1 = (s + 1) % 4, i2 = (s + 2) % 4, i3 = (s + 3) % 4, i0 = s;
    this.face(buf, [C[i0], C[i1], rA, rB], info, tint);
    this.face(buf, [C[i1], C[i2], rA], info, tint);
    this.face(buf, [C[i2], C[i3], rB, rA], info, tint);
    this.face(buf, [C[i3], C[i0], rB], info, tint);
  }
  taperRoof(buf, ring, c, y0, rh, prof, info, tint) {
    const rings = prof.map(([s, t]) => ring.map((p) => [c[0] + (p[0] - c[0]) * s, y0 + rh * t, c[1] + (p[1] - c[1]) * s]));
    for (let k = 0; k + 1 < rings.length; k++) {
      const A = rings[k], Bq = rings[k + 1];
      for (let i = 0; i < ring.length; i++) {
        const j = (i + 1) % ring.length;
        if (prof[k + 1][0] === 0) this.face(buf, [A[i], A[j], Bq[i]], info, tint);
        else this.face(buf, [A[i], A[j], Bq[j], Bq[i]], info, tint);
      }
    }
  }
  /** Convex planar face (3D points) oriented upward-ish. */
  face(buf, P, info, tint) {
    const a = P[0], b = P[1], c = P[2];
    let nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
    let ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    let nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const l = Math.hypot(nx, ny, nz);
    if (!(l > 1e-8)) return;
    nx /= l; ny /= l; nz /= l;
    if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
    buf.poly(P, [nx, ny, nz], info, tint, (p) => [p[0] / 3, p[2] / 3]);
  }
  /** Fascia (0.18 m) round the overhanging roof edge ringO and the soffit back to the wall ring. hAt(p): roof height. */
  eaves(buf, ring, ringO, hAt, seed, st) {
    const n = ring.length, T = 0.18;
    const info = [-1, -1, seed, enc(PBR.PLAIN, MODE.PLAIN)];
    const fas = st && st.cat === 'victorian' ? tb([0.95, 0.94, 0.9]) : tb([0.62, 0.6, 0.57]), sof = fas.map((v) => Math.round(v * 0.72));
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = ringO[i], b2 = ringO[j];
      const ex = b2[0] - a[0], ez = b2[1] - a[1], El = Math.hypot(ex, ez);
      if (El < 0.05) continue;
      const ha = hAt(a), hb = hAt(b2), wa = hAt(ring[i]), wb = hAt(ring[j]);
      buf.q([[a[0], ha - T, a[1]], [b2[0], hb - T, b2[1]], [b2[0], hb, b2[1]], [a[0], ha, a[1]]], [ez / El, 0, -ex / El], info, fas);
      buf.q([[a[0], ha - T, a[1]], [b2[0], hb - T, b2[1]], [ring[j][0], Math.min(wb, hb) - T, ring[j][1]], [ring[i][0], Math.min(wa, ha) - T, ring[i][1]]], [0, -1, 0], info, sof);
    }
  }
  /** The posts of an open roof (a filling station's canopy, a carport, a shelter): along its outline, set in, 8 m apart at most. */
  canopyPosts(B, outer, mh, foot, minW, area, seed) {
    const big = area >= 70, w = big ? 0.36 : 0.12, ring = insetRing(outer, big ? Math.min(2, minW * 0.2) : 0.15) || outer, at = [];
    if (mh - foot > 9) return;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], e = ring[(i + 1) % ring.length], L = Math.hypot(e[0] - a[0], e[1] - a[1]), k = Math.max(1, Math.ceil(L / 8));
      for (let j = 0; j < k; j++) at.push([a[0] + ((e[0] - a[0]) * j) / k, a[1] + ((e[1] - a[1]) * j) / k]);
    }
    const [dx, dz] = longAxis(outer), info = [-1, -1, seed, enc(PBR.PLAIN, MODE.PLAIN)], tint = tb(big ? [0.86, 0.86, 0.85] : [0.4, 0.41, 0.42]), put = [];
    for (const [x, z] of at) {
      if (put.length >= 16 || !pointInPoly(x, z, outer) || put.some((p) => (p[0] - x) ** 2 + (p[1] - z) ** 2 < 6)) continue;
      put.push([x, z]);
      const y0 = foot > 0 ? foot : -0.6;
      this.box(B, x, z, y0, w, w, mh - y0, Math.atan2(dz, dx), info, tint, false);
    }
  }
  /** Oriented box, no bottom. info for sides and top (topInfo optional; false: no top). */
  box(buf, cx, cz, y0, sx, sz, sy, ang, info, tint, topInfo = null, topTint = null) {
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const P = [[-sx / 2, -sz / 2], [sx / 2, -sz / 2], [sx / 2, sz / 2], [-sx / 2, sz / 2]].map(([x, z]) => [cx + x * ca - z * sa, cz + x * sa + z * ca]);
    const y1 = y0 + sy;
    for (let i = 0; i < 4; i++) {
      const a = P[i], b = P[(i + 1) % 4];
      const mx = (a[0] + b[0]) / 2 - cx, mz = (a[1] + b[1]) / 2 - cz, l = Math.hypot(mx, mz) || 1;
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      buf.q([[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], [mx / l, 0, mz / l], info, tint, (p, k) => [k === 1 || k === 2 ? L / 3 : 0, p[1] / 3]);
    }
    if (topInfo !== false) buf.q(P.map((p) => [p[0], y1, p[1]]), [0, 1, 0], topInfo || info, topTint || tint);
    return P;
  }
  cylinder(buf, cx, cz, y0, r, hgt, seg, info, tint, cap = 'flat', capH = 0, capInfo = null, capTint = null) {
    const y1 = y0 + hgt;
    const pts = [];
    for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2; pts.push([Math.cos(a), Math.sin(a)]); }
    for (let i = 0; i < seg; i++) {
      const p = pts[i], q = pts[(i + 1) % seg], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], ml = Math.hypot(m[0], m[1]);
      buf.q([[cx + p[0] * r, y0, cz + p[1] * r], [cx + q[0] * r, y0, cz + q[1] * r], [cx + q[0] * r, y1, cz + q[1] * r], [cx + p[0] * r, y1, cz + p[1] * r]], [m[0] / ml, 0, m[1] / ml], info, tint, (pp, k) => [((i + (k === 1 || k === 2 ? 1 : 0)) / seg) * 2 * Math.PI * r / 3, pp[1] / 3]);
    }
    if (cap === 'flat') buf.poly(pts.map((p) => [cx + p[0] * r, y1, cz + p[1] * r]), [0, 1, 0], capInfo || info, capTint || tint);
    else if (cap === 'cone') {
      const apex = [cx, y1 + capH, cz];
      for (let i = 0; i < seg; i++) {
        const p = pts[i], q = pts[(i + 1) % seg];
        this.face(buf, [[cx + p[0] * r * 1.06, y1, cz + p[1] * r * 1.06], [cx + q[0] * r * 1.06, y1, cz + q[1] * r * 1.06], apex], capInfo || info, capTint || tint);
      }
    }
  }

  rooftop(ctx, buf, outer, holes, y, area, h, rnd, seed, st) {
    const ang = Math.atan2(...(() => { const a = longAxis(outer); return [a[1], a[0]]; })());
    const bb = ringBounds(outer);
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const fits = (cx, cz, hx, hz) => {
      for (const [x, z] of [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz], [0, 0]]) if (!pointInPoly(cx + x * ca - z * sa, cz + x * sa + z * ca, outer, holes)) return false;
      return !this.roofBlocked?.(cx, cz, ctx.base + y, Math.hypot(hx, hz));
    };
    const place = (hx, hz, tries = 10) => {
      for (let t = 0; t < tries; t++) {
        const cx = bb.minX + rnd() * (bb.maxX - bb.minX), cz = bb.minZ + rnd() * (bb.maxZ - bb.minZ);
        if (fits(cx, cz, hx + 0.8, hz + 0.8)) return [cx, cz];
      }
      return null;
    };
    const metal = tb([0.78, 0.79, 0.8]);
    const metalInfo = [-1, -1, seed, enc(PBR.METAL, MODE.PLAIN)];
    const plainInfo = [-1, -1, seed, enc(PBR.PLAIN, MODE.PLAIN)];
    const wallInfo = [-1, -1, seed, enc(st.curtain ? PBR.CONCRETE_PANEL : st.pbr, MODE.PLAIN)];
    const wallTint = st.curtain ? tb([0.72, 0.73, 0.74]) : st.tint;
    const mass = this.style.massing === true && ctx.rm;
    const K = mass ? ctx.kit : null; // the building kit's models for the plant, and the rules that break the roof line (roofLine)
    let bigPent = !!mass; // style.massing: roofPlant instead
    // mechanical penthouse / screened plant on tall buildings
    if (!mass && h > 40 && area > 400) {
      const c = centroid(outer);
      for (let k = 0; k < 6; k++) {
        const w = Math.sqrt(area) * (0.42 - k * 0.05);
        if (w < 4) break;
        if (fits(c[0], c[1], w / 2 + 1, w * 0.35 + 1)) {
          const ph = 3.5 + rnd() * 4.5;
          if (st.curtain) this.box(buf, c[0], c[1], y, w, w * 0.7, ph, ang, [st.glassVariant, 1, seed, enc(PBR.PLAIN, MODE.CURTAIN)], st.glassTint, plainInfo, tb([0.5, 0.5, 0.5]));
          else this.box(buf, c[0], c[1], y, w, w * 0.7, ph, ang, wallInfo, wallTint, [-1, -1, seed, enc(PBR.ROOF_TAR, MODE.PLAIN)], st.roofTint);
          bigPent = true;
          // louvred plant screen on top
          if (rnd() < 0.6) this.box(buf, c[0], c[1], y + ph, w * 0.6, w * 0.4, 2.2, ang, metalInfo, metal, plainInfo, tb([0.4, 0.4, 0.42]));
          break;
        }
      }
    }
    // elevator / stair penthouse
    if (!bigPent && ctx.floors >= 5 && area > 150) {
      const pos = place(2.2, 3);
      if (pos) this.box(buf, pos[0], pos[1], y, 4.4, 6, 3.6, ang, wallInfo, wallTint, [-1, -1, seed, enc(PBR.ROOF_TAR, MODE.PLAIN)], st.roofTint);
    }
    // HVAC units
    const nH = Math.min(8, Math.floor(area / 500) + (area > 200 ? 1 : 0));
    for (let i = 0; i < nH; i++) {
      const sx = 1.6 + rnd() * 3.4, sz = 1.2 + rnd() * 2.4, sy = 1 + rnd() * 1.6;
      const pos = place(sx / 2, sz / 2, 8);
      if (pos) this.rooftopPiece('hvac', buf, pos[0], pos[1], y, sx, sz, sy, ang, metalInfo, K ? GALVANISED : metal, plainInfo, tb([0.34, 0.35, 0.36]), K);
    }
    if (mass && !(st.curtain && h >= 60)) this.roofPlant(ctx, buf, outer, y, area, h, ang, fits, wallInfo, wallTint);
    // timber water tank on a steel stand (older mid-rises); with the kit its model, placed by roofLine (the same draws
    // taken, so the building's later ones keep their values)
    let tank = 0;
    if (st.prewar && ctx.floors >= 4 && ctx.floors <= 16 && area > 180 && rnd() < 0.12) {
      const r = 1.7 + rnd() * 0.9;
      const pos = place(r + 0.5, r + 0.5);
      if (pos && K) { rnd(); tank = r; } else if (pos) {
        const steel = tb([0.16, 0.16, 0.17]);
        for (const [lx, lz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) this.box(buf, pos[0] + lx * r * 0.6, pos[1] + lz * r * 0.6, y, 0.22, 0.22, 2.0, 0, plainInfo, steel);
        this.box(buf, pos[0], pos[1], y + 1.9, r * 1.9, r * 1.9, 0.12, 0, plainInfo, steel);
        this.cylinder(buf, pos[0], pos[1], y + 2.02, r, 3.2 + rnd() * 1.6, 12, [-1, -1, seed, enc(PBR.WOOD_SIDING, MODE.PLAIN)], tb([0.62, 0.48, 0.36]), 'cone', 0.9, [-1, -1, seed, enc(PBR.ROOF_TAR, MODE.PLAIN)], tb([0.3, 0.3, 0.3]));
      }
    }
    if (K) this.roofLine(ctx, buf, y, h, ang, fits, wallInfo, wallTint, tank || (st.prewar && ctx.floors >= 4 && ctx.floors <= 16 && area > 180 && khash(seed, 26) < 0.25 && 1.7 + khash(seed, 27) * 0.9), metalInfo, metal);
    // antennas with red beacons on tall towers (with the kit, its mast where it fits, and on more towers: roofLine)
    if (h > 85 && rnd() < 0.4) {
      const nA = 1 + Math.floor(rnd() * 3);
      for (let i = 0; i < nA; i++) {
        const pos = place(0.4, 0.4);
        if (!pos) continue;
        const ah = 8 + rnd() * 18;
        if (K) { if (fits(pos[0], pos[1], 2.5, 2.5)) this.rooftopPiece('antenna', buf, pos[0], pos[1], y, 0.35, 0.35, Math.min(ah, 14), ang, metalInfo, metal, null, null, K); rnd(); continue; } // the mast carries its beacon
        this.box(buf, pos[0], pos[1], y, 0.35, 0.35, ah, ang, metalInfo, metal);
        this.box(buf, pos[0], pos[1], y + ah, 0.5, 0.5, 0.4, 0, [2, -1, rnd(), enc(PBR.PLAIN, MODE.LED)], tb([1, 0.1, 0.05]));
      }
    }
    // skylights on low commercial / industrial roofs
    if (h < 16 && area > 260 && (st.cat === 'industrial' || st.cat === 'masonry' || st.cat === 'office') && rnd() < 0.5) {
      const nS = 1 + Math.floor(rnd() * Math.min(4, area / 300));
      for (let i = 0; i < nS; i++) {
        const lx = 3 + rnd() * 5, wz = 1.4;
        const pos = place(lx / 2, wz / 2);
        if (!pos) continue;
        if (K) { this.rooftopPiece('skylight', buf, pos[0], pos[1], y, lx, wz, 0.95, ang, plainInfo, tb([0.7, 0.7, 0.7]), null, null, K); continue; }
        const P = (x, z, yy) => [pos[0] + x * ca - z * sa, yy, pos[1] + x * sa + z * ca];
        const gi = [1, -1, seed, enc(PBR.PLAIN, MODE.CURTAIN)], gt = tb([0.7, 0.78, 0.82]);
        this.box(buf, pos[0], pos[1], y, lx, wz, 0.35, ang, plainInfo, tb([0.7, 0.7, 0.7]));
        const yr = y + 0.35, yt = yr + 0.6;
        this.face(buf, [P(-lx / 2, -wz / 2, yr), P(lx / 2, -wz / 2, yr), P(lx / 2, 0, yt), P(-lx / 2, 0, yt)], gi, gt);
        this.face(buf, [P(-lx / 2, wz / 2, yr), P(lx / 2, wz / 2, yr), P(lx / 2, 0, yt), P(-lx / 2, 0, yt)], gi, gt);
      }
    }
    // roof garden on some modern low/mid-rises
    if ((st.cat === 'res' || st.curtain || st.cat === 'office') && h < 70 && area > 300 && rnd() < 0.22) {
      const g = insetRing(outer, 2.2);
      if (g && Math.abs(signedArea(g)) > 60 && isConvex(g)) {
        const gy = y + 0.45;
        this.flatPolygon(buf, g, [], gy, [-1, -1, seed, enc(PBR.GRASS, MODE.PLAIN)], tb([0.95, 1, 0.92]), true);
        for (let i = 0; i < g.length; i++) {
          const a = g[i], b = g[(i + 1) % g.length], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
          if (L < 0.1) continue;
          buf.q([[a[0], y, a[1]], [b[0], y, b[1]], [b[0], gy + 0.1, b[1]], [a[0], gy + 0.1, a[1]]], [dz / L, 0, -dx / L], [-1, -1, seed, enc(PBR.CONCRETE_PANEL, MODE.PLAIN)], tb([0.8, 0.8, 0.78]));
        }
      }
    }
  }

  /**
   * style.massing: plant that breaks a roof's line, seen from the street and from above: a metal screen wall round the plant
   * (3-7 m, by the building's height), a stair bulkhead beside it, cooling towers on it; its own draws. Each piece by
   * name through rooftopPiece, so a roof kit can replace it.
   */
  roofPlant(ctx, buf, outer, y, area, h, ang, fits, wallInfo, wallTint) {
    if (h < 15 || area < 250) return;
    const r = ctx.rm, c = centroid(outer), seed = ctx.seed, ca = Math.cos(ang), sa = Math.sin(ang);
    const louvre = [-1, -1, seed, enc(PBR.METAL, MODE.PLAIN)], tar = [-1, -1, seed, enc(PBR.ROOF_TAR, MODE.PLAIN)], dark = tb([0.36, 0.36, 0.38]);
    const sh = clamp(2.5 + h * 0.04, 3, 7) + r() * 1.5;
    const bb = ringBounds(outer);
    for (let k = 0; k < 36; k++) { // near the centre first, then anywhere on the roof (an L or a U has its centre outside)
      const w = Math.sqrt(area) * (0.55 - (k % 6) * 0.08);
      if (w < 5) continue;
      const ox = (r() - 0.5) * w * 0.3, oz = (r() - 0.5) * w * 0.2;
      const cx = k < 5 ? c[0] + ox * ca - oz * sa : bb.minX + r() * (bb.maxX - bb.minX), cz = k < 5 ? c[1] + ox * sa + oz * ca : bb.minZ + r() * (bb.maxZ - bb.minZ);
      if (!fits(cx, cz, w / 2 + 1, w * 0.35 + 1)) continue;
      const screen = tb(pick([[0.62, 0.63, 0.64], [0.48, 0.49, 0.5], [0.78, 0.77, 0.74]], r()));
      if (ctx.kit && !this.roofKit?.screen && !(h > 45 && w > 9)) { // the kit's louvred modules round it (no cooling towers on its top)
        const R = ctx.kit.cell.rel;
        R.kh = [cx, cz]; this.box(R, cx, cz, y, w, w * 0.7, sh, ang, louvre, screen, tar, dark); R.kh = null;
        this.box(ctx.kit.cell.far, cx, cz, y, w, w * 0.7, sh, ang, louvre, screen, tar, dark);
        kitScreen(this, ctx.kit, cx, cz, y, w, w * 0.7, sh, ang, screen);
      } else this.rooftopPiece('screen', buf, cx, cz, y, w, w * 0.7, sh, ang, louvre, screen, tar, dark);
      const sg = r() < 0.5 ? 1 : -1, bx = cx + sg * (w / 2 + 2.4) * ca, bz = cz + sg * (w / 2 + 2.4) * sa;
      if (h > 35 && fits(bx, bz, 1.8, 2.5)) { // with the kit the building's own masonry at a stair's height (its door keeps a door's); r() drawn either way
        const K = ctx.kit, concrete = tb(pick(PAL.concrete, r()));
        this.rooftopPiece('bulkhead', buf, bx, bz, y, 3.6, 5, K ? 3.4 : sh * 0.7 + 1.5, ang, K ? wallInfo : [-1, -1, seed, enc(PBR.CONCRETE_PANEL, MODE.PLAIN)], K ? wallTint : concrete, tar, ctx.st.roofTint, K);
      }
      if (h > 45 && w > 9) for (const q of [-0.22, 0.22]) {
        const tx = cx + q * w * ca, tz = cz + q * w * sa;
        this.rooftopPiece('cooling-tower', buf, tx, tz, y + sh, 3.4, 3.4, 2.8, ang, louvre, ctx.kit ? GALVANISED : tb([0.7, 0.72, 0.72]), [-1, -1, seed, enc(PBR.METAL, MODE.PLAIN)], dark, ctx.kit);
      }
      return;
    }
  }
  /**
   * With the building kit, what breaks a low or mid-rise's roof line seen from the street (roofPlant has the taller
   * ones), the tall pieces just behind the longest street wall, facing it, so they read over the parapet from across the
   * street: a stair bulkhead (a hatch where none fits) from 3 floors, a lift overrun from 5, a timber water tank on some
   * pre-war roofs (tank: its radius), an antenna mast on some towers of 45-85 m; on masonry and pre-war walls, by hash, that wall's parapet raised over its middle (a panel,
   * sometimes stepped twice) or at its two ends (piers), each with its coping. Seeded by khash, placed by fits.
   */
  roofLine(ctx, buf, y, h, ang, fits, wallInfo, wallTint, tank, metalInfo, metal) {
    const { st, seed, floors, outer, parapet, kit: K } = ctx, bb = ringBounds(outer);
    const tar = [-1, -1, seed, enc(PBR.ROOF_TAR, MODE.PLAIN)];
    let f = null; // the longest street wall
    for (let i = 0; i < outer.length; i++) {
      const g = frame(outer[i], outer[(i + 1) % outer.length], true);
      if (g && g.L >= 8 && this.isStreet(g.mx + g.ox * 4.5, g.mz + g.oz * 4.5) && (!f || g.L > f.L)) f = g;
    }
    const wa = f ? Math.atan2(f.dz, f.dx) : 0;
    let k = 30;
    const taken = []; // what put has placed, [x, z, r]: a tank never stands in a bulkhead
    const put = (name, hx, hz, sy, info, tint, topInfo, topTint, bw = 0) => { // behind f's middle half (its front to the street), else anywhere it fits
      const r = Math.max(hx, hz) + 0.4, free = (x, z) => taken.every((q) => Math.hypot(x - q[0], z - q[1]) > r + q[2]);
      for (let t = 0; f && t < 4; t++) {
        const s = f.L * (0.2 + 0.6 * khash(seed, k++)), back = hz + 0.9 + parapet * 0.5, x = f.ax + f.dx * s - f.ox * back, z = f.az + f.dz * s - f.oz * back;
        if (s > hx + 1 && s < f.L - hx - 1 && fits(x, z, r, r) && free(x, z)) return taken.push([x, z, r]), this.rooftopPiece(name, buf, x, z, y, bw || hx * 2, bw || hz * 2, sy, wa + Math.PI, info, tint, topInfo, topTint, K), true;
      }
      for (let t = 0; t < 6; t++) {
        const x = bb.minX + khash(seed, k++) * (bb.maxX - bb.minX), z = bb.minZ + khash(seed, k++) * (bb.maxZ - bb.minZ);
        if (fits(x, z, hx + 0.8, hz + 0.8) && free(x, z)) return taken.push([x, z, r]), this.rooftopPiece(name, buf, x, z, y, bw || hx * 2, bw || hz * 2, sy, ang, info, tint, topInfo, topTint, K), true;
      }
      return false;
    };
    if (tank && K.tank === 'tank-steel') put('tank-steel', tank, tank, tank * 2 * 9.9 / 4.4, metalInfo, tb([0.44, 0.47, 0.45]));
    else if (tank) put('tank', tank, tank, tank * 2 * 7 / 3.8, [-1, -1, seed, enc(PBR.WOOD_SIDING, MODE.PLAIN)], tb([0.62, 0.48, 0.36]));
    if (floors >= 3 && h <= 35) {
      if (!put('bulkhead', 1.6, 2.1, 2.6 + khash(seed, 20) * 0.8, wallInfo, wallTint, tar, st.roofTint)) put('hatch', 0.5, 0.8, 1.5, wallInfo, tb([0.4, 0.42, 0.44]));
      if (floors >= 5) put('overrun', 1.4, 1.4, 3.8 + khash(seed, 21) * 1.2, wallInfo, wallTint, tar, st.roofTint);
    }
    // what lives on a low roof: chimneys on an old one, a terrace's pergola, solar racks or a row of condensers on a new one
    const plain = [-1, -1, seed, enc(PBR.PLAIN, MODE.PLAIN)], low = floors >= 2 && h <= 30;
    if (low && st.prewar && h <= 24 && khash(seed, 31) < 0.6) for (let q = 0; q < 1 + Math.floor(khash(seed, 32) * 2.5); q++) put('chimney', 0.55, 0.35, 2.3 + khash(seed, 33 + q) * 0.8, wallInfo, wallTint);
    if (st.cat === 'res' && h >= 8 && h <= 60 && khash(seed, 36) < 0.3) put('pergola', 2.5, 1.6, 2.7, plain, tb([0.52, 0.38, 0.26]));
    if (low && khash(seed, 37) < 0.45) put('vent', 0.35, 0.35, 0.9, metalInfo, GALVANISED);
    const row = (name, nr, nc, dx, dz, hx, hz, sy, tint) => { // nr rows of nc, on the roof's own axes, where they fit
      const x0 = bb.minX + (0.3 + 0.4 * khash(seed, k++)) * (bb.maxX - bb.minX), z0 = bb.minZ + (0.3 + 0.4 * khash(seed, k++)) * (bb.maxZ - bb.minZ), ca = Math.cos(ang), sa = Math.sin(ang);
      for (let i = 0; i < nr * nc; i++) {
        const u = ((i % nc) - (nc - 1) / 2) * dx, v = (Math.floor(i / nc) - (nr - 1) / 2) * dz, x = x0 + u * ca - v * sa, z = z0 + u * sa + v * ca, r = Math.max(hx, hz) + 0.1;
        if (fits(x, z, hx + 0.3, hz + 0.3) && taken.every((q) => q[3] === name || Math.hypot(x - q[0], z - q[1]) > r + q[2])) taken.push([x, z, r, name]), this.rooftopPiece(name, buf, x, z, y, hx * 2, hz * 2, sy, ang, metalInfo, tint, null, null, K);
      }
    };
    if (low && !st.prewar && khash(seed, 38) < 0.28) row('solar', 2 + Math.floor(khash(seed, 39) * 2), 5, 2.15, 2.6, 1.05, 0.95, 0.75, GALVANISED);
    else if (low && khash(seed, 38) < 0.65) row('condenser', 1, 2 + Math.floor(khash(seed, 39) * 3), 1.4, 1.4, 0.5, 0.5, 0.95, GALVANISED);
    // what stands on a roof besides: exhaust fans, phone antennas over a street, a dish; a terrace or planters on newer flats, hotels and offices
    const wide = ctx.area > 160 && h <= 75, ch = [0.72, 0.4, 0.36, 0.3][Math.floor(khash(seed, 581) * 4)];
    if (wide && !st.prewar && khash(seed, 580) < 0.4) {
      if (put('deck', 3, 1.8, 3, plain, tb([ch + 0.15, ch, ch - 0.12]))) for (let q = 0; q < 2; q++) put('planter', 1.5, 0.4, 1.5, plain, tb([0.3, 0.31, 0.32]));
    } else if (wide && khash(seed, 580) > 0.72) for (let q = 0; q < 3; q++) put('planter', 1.5, 0.4, 1.3 + 0.4 * khash(seed, 582 + q), plain, tb([0.45, 0.42, 0.38]));
    if (h >= 12 && h <= 70 && ctx.area > 200 && khash(seed, 586) < 0.22) put('cells', 1.1, 1.1, 3.4, metalInfo, tb([0.86, 0.86, 0.84]));
    for (let q = 0; q < (ctx.area > 200 ? 3 : 1); q++) if (khash(seed, 587 + q) < 0.45) put('fan', 0.48, 0.48, 0.95, metalInfo, GALVANISED);
    if (h <= 60 && khash(seed, 591) < 0.25) put('dish', 0.6, 0.6, 1.3, metalInfo, GALVANISED);
    if (h > 45 && h <= 85 && khash(seed, 28) < 0.45) put('antenna', 2.5, 2.5, 8 + khash(seed, 29) * 6, metalInfo, metal, null, null, 0.35); // the box past the kit's reach: the mast
    if (!f || !(parapet > 0) || K.crest || K.top || st.curtain || h > 45 || !(st.prewar || st.cat === 'masonry' || khash(seed, 22) < 0.5)) return;
    const v = khash(seed, 23), dh = 0.6 + khash(seed, 24) * 0.9, y0 = y + parapet + 0.08, t = 0.35;
    const capInfo = [-1, -1, seed, enc(st.trimPbr, MODE.PLAIN)], pInfo = [-1, -1, seed, enc(st.pbr, MODE.WALLONLY)];
    const block = (s, w, yb, hh) => { // centred s metres along the wall, its face on the wall's, a coping over it
      const cx = f.ax + f.dx * s - f.ox * t / 2, cz = f.az + f.dz * s - f.oz * t / 2;
      this.box(buf, cx, cz, yb, w, t, hh, wa, pInfo, wallTint, capInfo, st.trimTint);
      this.box(buf, cx + f.ox * 0.06, cz + f.oz * 0.06, yb + hh, w + 0.24, t + 0.24, 0.16, wa, capInfo, st.trimTint);
    };
    if (v < 0.7) {
      const w = f.L * (0.3 + khash(seed, 25) * 0.2);
      block(f.L / 2, w, y0, dh);
      if (v < 0.25 && w > 5) block(f.L / 2, w * 0.45, y0 + dh + 0.16, dh * 0.6);
    } else for (const s of [0.45, f.L - 0.45]) block(s, 0.9, y0, dh);
  }
  /**
   * A rooftop piece by name (KIT_ROOF's: 'screen', 'bulkhead', 'cooling-tower', 'hvac', 'overrun', ...): the roof kit's (opts.roofKit[name](buf, x, z, y, sx,
   * sz, sy, ang)), else the building kit's model (K, kitFor: the box in the near level's relief, hidden where the model
   * is drawn, and the far level), else a box. A masonry model (extras masonry) takes tint as its walls' colour, and on a
   * brick building (K.brick) its '-brick' piece.
   */
  rooftopPiece(name, buf, cx, cz, y, sx, sz, sy, ang, info, tint, topInfo, topTint, K = null) {
    const k = this.roofKit && this.roofKit[name], kn = K && KIT_ROOF[name];
    if (k) return k(buf, cx, cz, y, sx, sz, sy, ang);
    if (!kn) return this.box(buf, cx, cz, y, sx, sz, sy, ang, info, tint, topInfo, topTint);
    const R = K.cell.rel, m = this.kit.pieces[kn].meta;
    if (sy >= 2.5 && !KIT_OPEN.test(name)) { // what reads past the kit's reach: the box in the far level (and in the near one, hidden where the model draws)
      R.kh = [cx, cz]; this.box(R, cx, cz, y, sx, sz, sy, ang, info, tint, topInfo, topTint); R.kh = null;
      this.box(K.cell.far, cx, cz, y, sx, sz, sy, ang, info, tint, topInfo, topTint);
    }
    // the model fills the box by its scale rule ('xyz': each axis, 'uniform': by the height, 'y': the height only); front (+Z) = (-sin, cos) of ang
    const ky = sy / m.sy, kx = m.scale === 'xyz' ? sx / m.sx : m.scale === 'uniform' ? ky : 1, kz = m.scale === 'xyz' ? sz / m.sz : m.scale === 'uniform' ? ky : 1;
    // masonry (a bulkhead, a lift overrun) is the building's (the callers pass its walls' colour), a shade darker, weathered
    // and a volume of its own: on brick its '-brick' piece (the brick C, the coping the trim's A), else walls and coping A;
    // its door the joinery's (B)
    const mas = !!m.masonry, wall = mas && (K.brick ? brickTint(K.pbr, tint, 0.88) : kitTint(tint.map((c) => Math.round(c * 0.88))));
    K.plan.put(this.kit.index[mas && K.brick ? `${kn}-brick` : kn], cx, y + K.base, cz, -Math.sin(ang), Math.cos(ang), 0, 0, 1, ky, 0.5, cx, cz, mas && !K.brick ? wall : K.tA, mas ? K.tB : kitTint(tint), mas && K.brick ? wall : K.tC, kx, kz);
  }

  // ---------------------------------------------------------------- output
  /**
   * @param {object} mats createFacadeMaterials() result
   * @returns {THREE.Object3D[]} base chunk meshes + one THREE.LOD per detail cell
   */
  build(mats) {
    const out = [];
    this.stats = { baseTris: 0, nearTris: 0, farTris: 0, windows: 0, windowTris: 0, cells: 0, chunks: 0, detailed: this.detailed };
    for (const b of this.base) {
      const m = b.build(mats, 'buildings');
      if (m) { out.push(m); this.stats.baseTris += b.tris; this.stats.chunks++; }
    }
    const unit = unitWindow();
    for (const c of this.cells) {
      const rn = relN(c);
      if (!c.near.n && !c.wins.n && !c.far.n && !rn) continue;
      const lod = new THREE.LOD();
      lod.name = 'buildings-detail';
      lod.position.set(c.cx, 40, c.cz);
      const near = new THREE.Group(); near.name = 'buildings-near';
      const mn = (rn ? RelBuf.merge(c.near, c.rel) : c.near).build(mats, 'buildings-near-walls'); if (mn) near.add(mn);
      const mw = c.wins.build(mats, unit, this.winShadows); if (mw) { near.add(mw); if (c.kit) c.kit.wins = mw.geometry.attributes.iInfo; }
      for (const m of near.children) { m.position.set(-c.cx, -40, -c.cz); m.updateMatrix(); }
      this.fineLevels(c, mats, near);
      const far = c.far.build(mats, 'buildings-far') || new THREE.Object3D();
      far.position.set(-c.cx, -40, -c.cz); far.updateMatrix();
      lod.addLevel(near, 0);
      lod.addLevel(far, this.lodDist, 0.05);
      lod.updateMatrix();
      out.push(lod);
      c.lod = lod; // (MapWorld: the building kit draws the cell's plan while its near level shows)
      this.stats.nearTris += c.near.tris + (rn ? c.rel.tris : 0); this.stats.farTris += c.far.tris;
      this.stats.windows += c.wins.n; this.stats.windowTris += c.wins.n * UNIT_WINDOW_TRIS; this.stats.cells++;
    }
    this.stats.totalTris = this.stats.baseTris + this.stats.nearTris + this.stats.farTris + this.stats.windowTris;
    return out;
  }
}

// ================================================================== streaming tiles
// Tile builds reuse their scratch GeoBufs (a streaming session builds hundreds of tiles: without the pool every build
// would grow fresh buffers by doubling and drop them, which shows up as GC churn / heap peaks while flying).
const _bufPool = [];
const POOL_MAX = 4, POOL_MAX_VERTS = 1 << 17;
function takeGeoBuf(cap) {
  const b = _bufPool.pop();
  if (!b) {
    const scratch = new GeoBuf(cap);
    tileScratch.add(scratch);
    return scratch;
  }
  b.n = 0; b.ni = 0; b.wall = null; b.occ = null; b.hasSk = false;
  return b;
}
/** A streamed cell's relief buffer: scratch (its outgrown arrays go back at once), never pooled. */
function takeRelBuf(cap) { const b = new RelBuf(cap); tileScratch.add(b); return b; }
function freeScratch(b) {
  for (const k of ['pos', 'nor', 'fuv', 'info', 'tint', 'wu', 'gy', 'sk', 'idx', 'rl']) releaseArray(b[k]);
}
function releaseGeoBuf(b) {
  if (!tileScratch.has(b)) return;
  b.occ = null;
  if (_bufPool.length < POOL_MAX && b.vcap <= POOL_MAX_VERTS) _bufPool.push(b);
  else freeScratch(b);
}
/** Drop the pooled tile-build scratch buffers (MapWorld calls this once streaming has been idle for a while). */
export function releaseTileBuffers() {
  const n = _bufPool.length;
  for (const b of _bufPool) freeScratch(b);
  _bufPool.length = 0;
  return n;
}

/** Geometry sink with the GeoBuf interface that stores nothing (tile builds that need only some of the outputs). */
export class NullBuf {
  constructor() { this.n = 0; this.ni = 0; this.wall = null; }
  v() { return this.n++; }
  tri() { this.ni += 3; }
  quad() { this.ni += 6; }
  q() { this.n += 4; this.ni += 6; }
  poly(P) { this.n += P.length; this.ni += 3 * Math.max(0, P.length - 2); }
  lift() {}
  add() { this.n++; }
  get tris() { return 0; }
  geometry() { return null; }
  build() { return null; }
}

/**
 * BuildingBuilder for one streaming tile (MapWorld streaming): every building goes to the tile's single base buffer,
 * detailed walls to a per-detail-cell entry that keeps the global cell's centre (the LOD switch point is where the
 * global grid has it, so near / far LOD decisions match a full build). Per building the output is byte-identical to a
 * full build (same per-building seed, same code). mode: 'low' = base + far shells (no real openings), 'full' = base +
 * far + near walls + window units, 'near' = near walls + window units only (upgrades a 'low' tile).
 */
export class TileBuildingBuilder extends BuildingBuilder {
  constructor(region, opts = {}, mode = 'full') {
    super(region, { ...opts, grid: false, nearDetail: mode !== 'low' });
    this.mode = mode;
    this.tileBase = mode === 'near' ? new NullBuf() : takeGeoBuf(4096);
    if (mode !== 'near') this.tileBase.occ = []; // the base mesh carries its buildings' walls (OcclusionCuller)
    this.tileCells = new Map();
    this.detailedIds = [];
  }
  baseFor() { return this.tileBase; }
  cellFor(x, z) {
    const key = this.cellIndex(x, z);
    let c = this.tileCells.get(key);
    if (!c) {
      const [cx, cz] = this.cellCentre(key), m = this.mode;
      c = { key, cx, cz, near: m === 'low' ? new NullBuf() : takeGeoBuf(2048), far: m === 'near' ? new NullBuf() : takeGeoBuf(1024), wins: m === 'low' ? new NullBuf() : new WinBuf(), rel: m === 'low' ? new NullBuf() : takeRelBuf(512), kit: m !== 'low' && this.kit ? new KitPlan() : null };
      this.tileCells.set(key, c);
    }
    return c;
  }
  /**
   * Generator: turn the buffers into meshes, yielding after each geometry (time slicing). Returns
   * { base: Mesh|null, cells: [{ key, cx, cz, far: Mesh|null, near: Group|null, kit: KitPlan|null }], bytes, tris }. Near groups / far
   * meshes are positioned relative to the cell centre at y = 40 (as BuildingBuilder.build's THREE.LOD levels).
   */
  * meshes(mats) {
    const out = { base: null, cells: [], bytes: 0, tris: 0 };
    const bytes = (m) => { if (m && m.geometry) for (const k in m.geometry.attributes) out.bytes += m.geometry.attributes[k].array.byteLength; if (m && m.geometry && m.geometry.index) out.bytes += m.geometry.index.array.byteLength; };
    if (this.tileBase.n && !(this.tileBase instanceof NullBuf)) { out.base = this.tileBase.build(mats, 'buildings'); bytes(out.base); out.tris += this.tileBase.tris; yield; }
    releaseGeoBuf(this.tileBase); this.tileBase = null;
    const unit = unitWindow();
    for (const c of this.tileCells.values()) {
      const e = { key: c.key, cx: c.cx, cz: c.cz, far: null, near: null, kit: c.kit };
      if (c.far.n && !(c.far instanceof NullBuf)) { e.far = c.far.build(mats, 'buildings-far'); e.far.position.set(-c.cx, -40, -c.cz); e.far.updateMatrix(); bytes(e.far); out.tris += c.far.tris; yield; }
      const rn = relN(c);
      if ((c.near.n || c.wins.n || rn) && !(c.near instanceof NullBuf)) {
        const near = new THREE.Group(); near.name = 'buildings-near';
        const mn = (rn ? RelBuf.merge(c.near, c.rel) : c.near).build(mats, 'buildings-near-walls'); if (mn) { near.add(mn); bytes(mn); out.tris += c.near.tris + (rn ? c.rel.tris : 0); }
        yield;
        const mw = c.wins.build(mats, unit, this.winShadows); if (mw) { near.add(mw); if (c.kit) c.kit.wins = mw.geometry.attributes.iInfo; bytes(mw); out.tris += c.wins.n * UNIT_WINDOW_TRIS; out.windows = (out.windows || 0) + c.wins.n; }
        for (const m of near.children) { m.position.set(-c.cx, -40, -c.cz); m.updateMatrix(); }
        if (c.fine) { yield; for (const m of this.fineLevels(c, mats, near)) { bytes(m); out.tris += m.geometry.index.count / 3; } }
        e.near = near;
        yield;
      }
      if (e.far || e.near || c.keep) out.cells.push(e); // keep: a cell whose near level has only massing (no far shells)
      releaseGeoBuf(c.far); releaseGeoBuf(c.near); if (tileScratch.has(c.rel)) freeScratch(c.rel);
    }
    this.tileCells.clear();
    return out;
  }
}

// ================================================================== helpers
/** Wall frame for edge a->b of a ring. Outer rings (positive area) face (dz,-dx); holes face the other way. */
function frame(a, b, isOuter) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
  if (L < 0.05) return null;
  let ox = dz / L, oz = -dx / L;
  if (!isOuter) { ox = -ox; oz = -oz; }
  // u must increase along T = cross(N, up) = (-nz, nx): equals a->b for outer rings, b->a for holes
  const uDir1 = isOuter ? 1 : 0, uDir0 = isOuter ? 0 : 1;
  return { ax: a[0], az: a[1], dx: dx / L, dz: dz / L, ox, oz, L, mx: (a[0] + b[0]) / 2, mz: (a[1] + b[1]) / 2, uDir0, uDir1 };
}
/** Decompose [0,L]x[y0,y1] minus axis-aligned holes into rectangles (bands merged vertically). */
function solidRects(L, y0, y1, holes, emit) {
  const ys = [y0, y1];
  for (const h of holes) { if (h[2] > y0 && h[2] < y1) ys.push(h[2]); if (h[3] > y0 && h[3] < y1) ys.push(h[3]); }
  ys.sort((a, b) => a - b);
  const Y = ys.filter((v, i) => i === 0 || v - ys[i - 1] > 0.004);
  let prevKey = null, prevY0 = 0, prevIv = null;
  const flush = (yEnd) => { if (prevIv) for (const [a, b] of prevIv) emit(a, b, prevY0, yEnd); };
  for (let k = 0; k + 1 < Y.length; k++) {
    const ya = Y[k], yb = Y[k + 1], ym = (ya + yb) / 2;
    const cut = holes.filter((h) => h[2] <= ym && h[3] >= ym).map((h) => [h[0], h[1]]).sort((p, q) => p[0] - q[0]);
    const iv = [];
    let s = 0;
    for (const [a, b] of cut) { if (a > s + 0.004) iv.push([s, a]); s = Math.max(s, b); }
    if (L > s + 0.004) iv.push([s, L]);
    const key = iv.map((p) => `${p[0].toFixed(3)}:${p[1].toFixed(3)}`).join('|');
    if (key !== prevKey) { flush(ya); prevKey = key; prevY0 = ya; prevIv = iv; }
  }
  flush(Y[Y.length - 1]);
}
function isConvex(r) {
  let sign = 0;
  for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length], c = r[(i + 2) % r.length];
    const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cr) < 1e-6) continue;
    const s = Math.sign(cr);
    if (sign && s !== sign) return false;
    sign = s;
  }
  return true;
}
function starShaped(r, c) {
  for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length];
    if ((a[0] - c[0]) * (b[1] - c[1]) - (a[1] - c[1]) * (b[0] - c[0]) <= 0) return false;
  }
  return true;
}
export function longAxis(r) {
  let best = 0, ax = [1, 0];
  for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length];
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
    if (L > best) { best = L; ax = [dx / L, dz / L]; }
  }
  return ax;
}
function minWidth(r) {
  const ax = longAxis(r);
  let d0 = Infinity, d1 = -Infinity;
  for (const p of r) { const d = -p[0] * ax[1] + p[1] * ax[0]; d0 = Math.min(d0, d); d1 = Math.max(d1, d); }
  return d1 - d0;
}
export function insetRing(r, d) {
  const n = r.length, out = [];
  for (let i = 0; i < n; i++) {
    const p0 = r[(i + n - 1) % n], p1 = r[i], p2 = r[(i + 1) % n];
    const ax = p1[0] - p0[0], az = p1[1] - p0[1], la = Math.hypot(ax, az);
    const bx = p2[0] - p1[0], bz = p2[1] - p1[1], lb = Math.hypot(bx, bz);
    if (la < 1e-6 || lb < 1e-6) return null;
    const n0x = -az / la, n0z = ax / la, n1x = -bz / lb, n1z = bx / lb;
    let mx = n0x + n1x, mz = n0z + n1z; const ml = Math.hypot(mx, mz);
    if (ml < 1e-3) { mx = n0x; mz = n0z; } else { mx /= ml; mz /= ml; }
    const cs = Math.max(0.35, mx * n0x + mz * n0z);
    const k = Math.min(d / cs, d * 2.5, la * 0.45, lb * 0.45);
    out.push([p1[0] + mx * k, p1[1] + mz * k]);
  }
  return out;
}
/** Outward offset of a positive-area ring by d (mitred, clamped at sharp corners). */
export function offsetRing(r, d) {
  const n = r.length, out = [];
  for (let i = 0; i < n; i++) {
    const p0 = r[(i + n - 1) % n], p1 = r[i], p2 = r[(i + 1) % n];
    const ax = p1[0] - p0[0], az = p1[1] - p0[1], la = Math.hypot(ax, az) || 1e-6;
    const bx = p2[0] - p1[0], bz = p2[1] - p1[1], lb = Math.hypot(bx, bz) || 1e-6;
    const n0x = az / la, n0z = -ax / la, n1x = bz / lb, n1z = -bx / lb; // outward normals
    let mx = n0x + n1x, mz = n0z + n1z; const ml = Math.hypot(mx, mz);
    if (ml < 1e-3) { mx = n0x; mz = n0z; } else { mx /= ml; mz /= ml; }
    const cs = Math.max(0.4, mx * n0x + mz * n0z);
    const k = Math.min(d / cs, d * 2.5);
    out.push([p1[0] + mx * k, p1[1] + mz * k]);
  }
  return out;
}
function insertRidgePoints(r, c, nx, nz) {
  const out = [];
  for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length];
    out.push(a);
    const da = (a[0] - c[0]) * nx + (a[1] - c[1]) * nz, db = (b[0] - c[0]) * nx + (b[1] - c[1]) * nz;
    if ((da > 1e-6 && db < -1e-6) || (da < -1e-6 && db > 1e-6)) {
      const t = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}
function splitByRidge(ring, c, ax) {
  const nx = -ax[1], nz = ax[0];
  const side = (p) => (p[0] - c[0]) * nx + (p[1] - c[1]) * nz;
  const A = ring.filter((p) => side(p) >= -1e-6), B = ring.filter((p) => side(p) <= 1e-6);
  return [A, B].filter((p) => p.length >= 3 && Math.abs(signedArea(p)) > 0.1);
}
