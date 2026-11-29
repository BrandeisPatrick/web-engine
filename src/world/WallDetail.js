// WallDetail: building surfaces that stop reading as clean CG (opt-in). A chained onBeforeCompile patch on the facade
// materials of createFacadeMaterials() (Buildings.js; MapWorld keeps them as world.mat.facadeSet), in the way
// samples/nyc-night/walls.js and facades.js chain onto them. The geometry and the engine's own shader stay as they are;
// without this call nothing changes. What it adds, each part switchable:
//   - walls (modes WALL / WALLONLY / PLAIN on wall vertices, and the opaque piers and spandrels of MODE.GRID):
//       relief: the ambient follows the mapped normal (in shade, at dusk or under cloud a wall is lit almost only by a
//         near-isotropic sky, so the normal maps showed nothing; joint tops now catch the sky, beds fall dark) and the
//         AO map deepens the joints;
//       contrast of the scan around its own coarse mip (joints, block faces and stains read at 3 to 15 m);
//       tone at two scales per wall (an 11 m drift and 2 to 3 m patches: no wall one even tone);
//       drip runs from every floor line (damp: darker and smoother, so they catch the light), streaks under the sills of
//       the texture windows and of MODE.GRID's openings, long rain runs, repointing / patch repairs (paler, flatter),
//       rising damp with a ragged tide line, soot from the street;
//       anti-tiling of the PBR fetches (Inigo Quilez's technique 3, "texture repetition": two fetches at offsets picked
//       by a low-frequency value noise, explicit gradients), per set only along the axes that keep its pattern whole
//       (brick courses stay level, corrugations stay vertical, panel and tile grids are left alone);
//   - glass (every pixel the engine shades as glass: texture-window panes, instanced panes, MODE.CURTAIN, MODE.GRID):
//       below the far roofline the reflection hits a "canyon box", the facade across the street (a cheap
//       parallax-corrected box, Lagarde and Zanuttini 2012): a wall in the ambient, its upper floors in the key light
//       when it faces it, a grid of darker windows, lit rooms at dusk and night, the street below; above the roofline
//       the sky from the environment map, plus the low sun's glow / afterglow toward its azimuth. SSR (PostFX ssr), where
//       it has data, still replaces the result in post;
//   - flat roofs (PLAIN with the ROOF_TAR set, facing up): a membrane per building (white TPO, black EPDM, grey
//       mineral cap sheet or gravel ballast) with seams and staggered end laps, sheets that differ, walkway pads, drains
//       with ponding stains and a dried tide ring, dust and dirt at two scales;
//   - occupancy at dusk and night: runs of lit windows on a few floors per building and single lit windows instead of
//       an even random speckle, a warm or cool cast per building, a brighter top (the lit ceiling) in the distant average.
// Every pattern is at least ~0.3 m and fades to its average by its screen derivative, so it holds still under TAA's
// jitter and far facades average instead of aliasing. Sky direction, sun and sky colours come from the Atmosphere
// (re-read whenever its time changes); nothing is NYC-specific.
//
//   const wd = enableWallDetail(world.mat.facadeSet, { atmosphere: world.atmo, camera, world, tier: Q.tier });
//   wd.uniforms.uWdA.value.x = 0;   // e.g. relief off at runtime
//
// tier 'mobile' (the cheaper path): no anti-tiling (one fetch per map), no scan-contrast fetch, no sill streaks,
// simpler roofs; the rest is ALU. Cost (reasoned, not timed): desktop wall pixels +3 texture fetches (the second
// anti-tiling fetch of each map and the coarse mip) and about 8 value noises (4 hashes each) plus ~100 other ops, some
// 450 scalar ops; roof pixels ~10 noises; glass pixels ~2 noises, one EnvironmentBRDF and ~120 ops; mobile walls 6
// noises and no extra fetch. No draw call, no texture, a few uniforms.
// The patch finds its places by text in the engine's facade shader; when one is missing (the shader changed) it says so
// with console.warn naming the anchor and that part is off; the rest still applies. Call it once per material set,
// before or after the first render (it recompiles). Returns { uniforms, update(), setEnabled(on), enabled, options }:
// update() re-reads the atmosphere and the camera (the uniforms also do it themselves when three uploads them);
// setEnabled(false) sets every strength to 0 without a recompile (the engine's own look, for an A/B).
import * as THREE from 'three';
import { WIN_RECTS, PBR, PBR_SETS } from './FacadeTextures.js';

// anti-tiling: which offsets each PBR role may use (1 along u, 2 along v, 3 both, 0 none). A role's scan differs by
// manifest (the engine's ids, or a game's own with TextureSets manifestIds: nyc's concrete_rough is a panel grid, its
// stucco_b and granite are coursed), so a role gets the axes that keep every known scan of it whole; o.noTileAxes
// overrides them per role for a game that knows its sets
export const NO_TILE_AXES = {
  brick_red: 1, brick_painted: 1, brick_dark: 1, concrete_panel: 0, concrete_rough: 0, stucco_a: 3, stucco_b: 1,
  granite: 0, wood_siding: 1, metal_corrugated: 2, roof_slate: 1, roof_tar: 3, grass: 3, plain: 3, fabric: 0,
};

// ------------------------------------------------------------------ GLSL
const HEAD = /* glsl */`
uniform vec4 uWdWin[WD_WIN_RECTS]; // window rects of the facade layers (WIN_RECTS: x0, x1, y0, y1; two per layer)
uniform vec4 uWdA;        // x relief, y scan contrast, z grime (tone, streaks, soot), w drip runs
uniform vec4 uWdB;        // x rising damp, y repointing, z roofs, w anti-tiling offset scale
uniform vec3 uWdSky;      // world direction the ambient comes from (up, leaning toward a low sun)
uniform float uWdNt[16];  // per PBR layer: anti-tiling axes (1 u, 2 v, 3 both)
uniform vec4 uWdOpp;      // glass: x street width to the block across (m), y lowest roofline, z roofline spread, w lit windows
uniform float uWdRefl;    // glass: the least share of light it reflects (coated office glass, the dark room behind)
uniform vec3 uWdAmb;      // radiance per unit albedo of a wall in the ambient light (the block across)
uniform vec3 uWdKey;      // radiance per unit albedo of a wall square to the key light
uniform vec3 uWdKeyD;     // toward the key light (world)
uniform vec3 uWdGlow;     // the low sun's glow / afterglow in the sky toward its azimuth
uniform vec4 uWdLit;      // x night (window glow), y lit share, z window gain, w ground height under the camera
uniform vec2 uWdRoofAx;   // roof membrane axis (cos, sin) in world xz
uniform float uWdOcc;     // 1: occupancy (runs of lit windows), 0: the engine's own lit windows
float wdH(vec2 p) { p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
float wdN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wdH(i), wdH(i + vec2(1.0, 0.0)), f.x), mix(wdH(i + vec2(0.0, 1.0)), wdH(i + vec2(1.0, 1.0)), f.x), f.y); }
// a dark stain fanning down from a sill: cf = position in the cell (0..1, y up), R = opening (x0, x1, y0, y1)
float wdSill(vec2 cf, vec2 ci, vec4 R, float salt) {
  float below = R.z - cf.y + (cf.y > R.w ? 1.0 : 0.0);   // floors below the sill (the stain runs into the next floor)
  float inX = smoothstep(R.x - 0.02, R.x + 0.06, cf.x) * (1.0 - smoothstep(R.y - 0.06, R.y + 0.02, cf.x));
  float s = inX * step(0.0, below) * (1.0 - smoothstep(0.0, 0.5 + 0.35 * wdH(ci + salt), below));
  return s * step(0.3, wdH(ci + salt * 3.1 + 0.7));
}
// occupancy: a few floors with a tenant working late (runs of 2 to 7 windows), single windows; about litP in all
float wdLitAt(vec2 uv, vec2 id, float seed, float litP) {
  float row = floor(uv.y), col = floor(uv.x);
  float occ = 0.45 + 1.1 * fract(seed * 7.13);
  float rowH = wdH(vec2(seed * 17.0 + 0.5, row));
  float runW = 2.0 + floor(6.0 * wdH(vec2(row, seed * 3.1)));
  float runH = wdH(vec2(floor((col + 13.0 * wdH(vec2(row + 2.0, seed))) / runW), row + seed * 41.0));
  float rowLit = step(rowH, min(0.9, litP * occ)) * step(0.45, runH);
  float single = step(1.0 - litP * 0.35 * occ, wdH(id + 3.7));
  return max(rowLit, single);
}
`;

// the PBR fetches (top of the engine's main): anti-tiling; wdOff is the offset the scan-contrast mean uses
const NO_TILE = /* glsl */`
vec4 fPA, fPN;
vec2 wdOff = vec2(0.0);
{
  vec2 wdDx = dFdx(fWu), wdDy = dFdy(fWu);
  float wdM = uWdNt[fPi];
  if (uWdB.w > 0.0 && wdM > 0.5 && (fMode <= 3 || fMode == 9)) {
    vec2 wdMask = vec2(mod(wdM, 2.0), floor(wdM * 0.5 + 0.01)) * uWdB.w;
    float k = wdN(fWu * 0.42 + fPbrF * 7.31) * 8.0, i = floor(k), f = fract(k);
    vec2 oa = sin(vec2(3.0, 7.0) * i) * wdMask, ob = sin(vec2(3.0, 7.0) * (i + 1.0)) * wdMask;
    vec4 a0 = textureGrad(uPA, vec3(fWu + oa, fPbrF), wdDx, wdDy), a1 = textureGrad(uPA, vec3(fWu + ob, fPbrF), wdDx, wdDy);
    float b = smoothstep(0.3, 0.7, f - 0.1 * dot(a0.rgb - a1.rgb, vec3(1.0)));
    fPA = mix(a0, a1, b);
    fPN = mix(textureGrad(uPN, vec3(fWu + oa, fPbrF), wdDx, wdDy), textureGrad(uPN, vec3(fWu + ob, fPbrF), wdDx, wdDy), b);
    wdOff = b < 0.5 ? oa : ob;
  } else {
    fPA = textureGrad(uPA, vec3(fWu, fPbrF), wdDx, wdDy);
    fPN = textureGrad(uPN, vec3(fWu, fPbrF), wdDx, wdDy);
  }
}
`;

// before diffuseColor.rgb *= fCol: the wall's weathering, the roof membranes
const SURFACE = /* glsl */`
{
vec3 wdNw = inverseTransformDirection(fNg, viewMatrix);
vec2 wdFw = fwidth(vWuv);                     // metres per pixel along the surface
float wdPxM = max(wdFw.x, wdFw.y);
float wdFuvW = max(fwidth(vFuv.x), fwidth(vFuv.y)); // cells (bays, floors) per pixel
#ifdef WD_WALLS
if (vWall.z > 0.5 && fGlass < 0.5 && fMetal < 0.3 && abs(wdNw.y) < 0.5 && (fMode == 0 || fMode == 1 || fMode == 3 || fMode == 9)) {
  float hsW = vWPos.y - vWall.x;              // height above the street
  vec2 wq = vec2(vWuv.x, vWPos.y);
  float wdS = fract(vInfo.z * 0.731) * 97.0;   // per building (MODE.GRID packs more into vInfo.z: fract keeps it a seed)
#ifdef WD_CONTRAST
  if (uWdA.y > 0.0) {
    vec3 mean = textureLod(uPA, vec3(fWu + WD_OFF, fPbrF), 5.0).rgb;
    fCol *= pow(clamp(fPA.rgb / max(mean, vec3(0.02)), vec3(0.05), vec3(4.0)), vec3(uWdA.y));
  }
#endif
  // tone at two scales: no wall one even tone
  float slow = wdN(wq * vec2(0.09, 0.05) + wdS * 13.0);
  float mid = wdN(wq * vec2(0.42, 0.3) + wdS * 5.0);
  fCol *= mix(1.0, (0.8 + 0.4 * slow) * (0.86 + 0.28 * mid), uWdA.z);
  // floors: the window layer's v (one per floor) where the wall has one, else 3.6 m
  float flv = (fMode == 0 || fMode == 9) ? vFuv.y : hsW / 3.6;
  float band = floor(flv), dBelow = (1.0 - fract(flv)) * 3.6;   // metres below the floor line above
  // drip runs down from every floor line (ledges, sills, slab edges): darker, damp
  // (a column of 0.22 m runs in a share of the stretches of a few metres; each starts a little below the line)
  float dcol = wq.x * 4.5, dc = floor(dcol);
  float zone = step(0.45, wdH(vec2(floor(wq.x / 2.7), band * 1.3 + wdS)));
  float d0 = 0.25 * wdH(vec2(dc, band + 3.3)), dd = max(dBelow - d0, 0.0);
  float len = 0.5 + 2.6 * pow(wdH(vec2(dc, band + wdS * 17.0)), 1.6);
  float drip = zone * step(0.5, wdH(vec2(dc * 1.7, band * 3.1 + wdS))) * smoothstep(0.0, 0.06, dBelow - d0) * (1.0 - smoothstep(0.0, len, dd));
  float cx = fract(dcol);
  drip *= smoothstep(0.0, 0.45, cx) * smoothstep(1.0, 0.55, cx) * (0.55 + 0.45 * wdH(vec2(dc + 0.5, band + 7.1)));
  drip = mix(drip, 0.05, smoothstep(0.2, 0.6, wdFw.x * 4.5)) * uWdA.w;   // under ~3 px a column: its average
  fCol *= 1.0 - 0.4 * drip;
  fRough = mix(fRough, fRough * 0.55, drip);
  // repointing and patch repairs: paler, flatter
  float rp = smoothstep(0.7, 0.8, wdN(wq * vec2(0.32, 0.45) + wdS * 7.0)) * uWdB.y;
  fCol = mix(fCol, fCol * 1.14 + 0.012, rp); fNStr *= 1.0 - 0.45 * rp;
  // rain runs: long thin streaks down the wall, patchy along it
  float run = smoothstep(0.62, 0.9, wdN(vec2(wq.x * 2.6, wq.y * 0.07 + wdS * 3.0))) * smoothstep(0.45, 0.75, wdN(vec2(wq.x * 0.35, wq.y * 0.04 + 5.0)));
  run = mix(run, 0.05, smoothstep(0.3, 0.9, wdFw.x * 2.6));
  float st = run * 0.28;
#ifdef WD_SILLS
  if (fMode == 0 && vInfo.x >= 0.0) {          // under the sills of the texture windows
    int L = min(int(vInfo.x + 0.5), WD_WIN_RECTS / 2 - 1);
    vec2 cf = fract(vFuv), ci = floor(vFuv);
    float s = max(wdSill(cf, ci, uWdWin[L * 2], wdS), wdSill(cf, ci, uWdWin[L * 2 + 1], wdS + 3.1));
    s *= 0.55 + 0.45 * wdN(vec2(cf.x * 22.0 + ci.x * 7.0, cf.y * 3.0));
    float sFar = smoothstep(0.1, 0.35, wdFuvW);
    st = max(st, mix(s, 0.08, sFar) * 0.42);
  } else if (fMode == 9) {                      // under MODE.GRID's openings (packGrid: pier / spandrel shares)
    float gp = vInfo.x + 0.5;
    float pK = mod(floor(gp), 16.0) * 0.05, sK = mod(floor(gp / 16.0), 16.0) * 0.05;
    vec4 R = vec4(pK * 0.5, 1.0 - pK * 0.5, sK * 0.68, 1.0 - sK * 0.32);
    vec2 cf = fract(vFuv), ci = floor(vFuv);
    float s = R.z > 0.02 ? wdSill(cf, ci, R, wdS) : 0.0;
    s *= 0.55 + 0.45 * wdN(vec2(cf.x * 9.0 + ci.x * 7.0, cf.y * 3.0));
    float sFar = smoothstep(0.1, 0.35, wdFuvW);
    st = max(st, mix(s, 0.06, sFar) * 0.36);
  }
#endif
  st *= uWdA.z * (1.0 + 0.6 * uWdA.w);
  // runs and sill stains go toward a grime colour: darker on a pale wall, a dusty grey on a dark one (a dark brick
  // shows its runs as pale lime and dust, a white one as grey)
  float lum = dot(fCol, vec3(0.3, 0.59, 0.11));
  fCol = mix(fCol * (1.0 - st), vec3(0.17, 0.16, 0.14), smoothstep(0.18, 0.04, lum) * 0.5 * st);
  fRough = mix(fRough, fRough * 0.6, st);
  // rising damp at the foot of the wall: darker, smoother, a ragged tide line with a pale salt bloom along its top;
  // soot from the street (traffic, exhausts) above it, a ragged band (one noise along the wall for both)
  float foot = wdN(vec2(wq.x * 0.9, 9.0 + wdS));
  float tide = 0.55 + 0.6 * foot;
  float damp = (1.0 - smoothstep(0.15, tide, hsW)) * uWdB.x;
  float salt = smoothstep(tide - 0.3, tide - 0.05, hsW) * (1.0 - smoothstep(tide - 0.05, tide + 0.12, hsW)) * uWdB.x;
  salt *= (0.5 + 0.5 * wdN(vec2(wq.x * 3.1, 4.0 + wdS))) * (1.0 - smoothstep(0.02, 0.08, wdPxM));
  fCol *= 1.0 - 0.35 * damp; fRough = mix(fRough, 0.45, damp);
  fCol = mix(fCol, vec3(0.62, 0.6, 0.56), salt * 0.3);
  float soot = 1.0 - smoothstep(0.0, 2.6 + 2.4 * foot, hsW);
  fCol *= 1.0 - 0.22 * soot * uWdA.z;
}
#endif
#ifdef WD_ROOFS
#ifdef WD_WALLS
else
#endif
if (fMode == 3 && fPi == WD_ROOF_LAYER && wdNw.y > 0.9 && uWdB.z > 0.0) {
  // a membrane per building: 0 white TPO, 1 black EPDM, 2 grey mineral cap sheet, 3 gravel ballast
  vec2 rp = vec2(dot(vWuv, uWdRoofAx), dot(vWuv, vec2(-uWdRoofAx.y, uWdRoofAx.x)));
  float wdS = fract(vInfo.z * 0.731) * 97.0;
  float rk = fract(vInfo.z * 17.31 + 0.13);
  float kind = rk < 0.35 ? 0.0 : (rk < 0.55 ? 1.0 : (rk < 0.75 ? 2.0 : 3.0));
  vec3 base = kind < 0.5 ? vec3(0.74, 0.74, 0.71) : (kind < 1.5 ? vec3(0.05, 0.05, 0.055) : (kind < 2.5 ? vec3(0.3, 0.29, 0.27) : vec3(0.44, 0.41, 0.36)));
  base *= (0.88 + 0.24 * wdH(vec2(wdS, 1.3))) * (0.85 + 0.3 * wdN(rp * 0.04 + wdS));   // per roof, and ageing across it
  float rough = kind < 0.5 ? 0.5 : (kind < 1.5 ? 0.72 : (kind < 2.5 ? 0.85 : 0.95));
  float W = kind < 1.5 ? 3.05 : 1.0;                         // sheet width
  float sx = rp.x / W + wdS, sid = floor(sx);
  float lapL = 16.0 + 10.0 * wdH(vec2(sid, 1.0));
  float ly = rp.y / lapL + wdH(vec2(sid, 2.0)), lid = floor(ly);
  float near = 1.0 - smoothstep(W * 0.25, W * 0.7, wdPxM);     // sheets under ~1.5 px: their average
  vec3 c = base;
#ifdef WD_DETAIL
  if (kind < 2.5) {
    // sheets differ (batches, replaced sheets); seams and end laps (dirt in the laps of the white, tape on the black)
    c *= mix(1.0, 0.88 + 0.24 * wdH(vec2(sid, lid) + wdS), near);
    float sd = min(fract(sx), 1.0 - fract(sx)) * W, ld = min(fract(ly), 1.0 - fract(ly)) * lapL;
    float seam = max(1.0 - smoothstep(0.05, 0.05 + wdPxM, sd), 1.0 - smoothstep(0.05, 0.05 + wdPxM, ld)) * near;
    c = kind < 0.5 ? c * (1.0 - 0.4 * seam) : (kind < 1.5 ? c + 0.05 * seam : c * (1.0 - 0.35 * seam));
  } else {
    // gravel: mottled at three scales, pushed aside down to the membrane in patches
    float g1 = mix(wdN(rp * 2.2 + wdS), 0.5, smoothstep(0.15, 0.45, wdPxM * 2.2));
    float g2 = mix(wdN(rp * 0.55 + wdS * 2.0), 0.5, smoothstep(0.6, 1.8, wdPxM));
    c *= (0.75 + 0.5 * g1) * (0.7 + 0.6 * g2) * (0.8 + 0.4 * wdN(rp * 0.12 + wdS));
    float bare = smoothstep(0.74, 0.86, wdN(rp * 0.16 + wdS * 3.0));
    c = mix(c, vec3(0.06), bare * 0.75);
  }
  // walkway pads every 25 to 40 m along the sheets
  float P = 25.0 + 15.0 * wdH(vec2(wdS, 4.4)), wx = fract(rp.x / P + wdH(vec2(wdS, 5.5))) * P;
  float pad = step(wx, 0.8) * step(0.1, fract(rp.y / 0.75)) * step(0.1, fract(wx / 0.8 + 0.05));
  pad = mix(pad, step(wx, 0.8) * 0.75, smoothstep(0.08, 0.3, wdPxM)) * (1.0 - smoothstep(0.8, 2.0, wdPxM));
  c = mix(c, kind < 0.5 ? vec3(0.46, 0.45, 0.43) : vec3(0.56, 0.55, 0.52), pad * 0.85); rough = mix(rough, 0.9, pad);
#endif
  // dust and dirt: the white goes grey in drifts, the dark ones gather pale dust
  float dirt = wdN(rp * 0.07 + wdS) * (0.6 + 0.4 * wdN(rp * 0.31 + wdS * 2.0));
  c = kind < 0.5 ? c * (1.0 - 0.5 * smoothstep(0.3, 0.8, dirt)) : mix(c, vec3(0.22, 0.21, 0.19), 0.4 * smoothstep(0.4, 0.85, dirt));
  // drains with ponding: a stain round each (silt), a dried tide ring at its edge, the grate
  vec2 cell = floor(rp / 12.0), cc = (cell + 0.25 + 0.5 * vec2(wdH(cell + wdS), wdH(cell + wdS + 1.7))) * 12.0;
  float has = step(0.35, wdH(cell + wdS + 9.1));
  float r = length(rp - cc), R = 2.0 + 4.0 * wdH(cell + wdS + 2.9);
  float pr = r / R + 0.4 * (wdN(rp * 0.5 + cell * 3.0) - 0.5);
  float pond = (1.0 - smoothstep(0.82, 1.0, pr)) * has;
  float ring = smoothstep(0.78, 0.94, pr) * (1.0 - smoothstep(0.94, 1.06, pr)) * has * (1.0 - smoothstep(0.3, 0.9, wdPxM));
  vec3 silt = kind < 0.5 ? vec3(0.44, 0.4, 0.33) : (kind < 1.5 ? vec3(0.17, 0.16, 0.145) : base * 0.55);
  c = mix(c, silt, pond * 0.6);
  c = mix(c, silt * 0.65, ring * 0.6);
  rough = mix(rough, 0.3, pond * 0.6);
  float drain = (1.0 - smoothstep(0.14, 0.2 + wdPxM, r)) * has;
  c = mix(c, vec3(0.035), drain);
  // the scan's grain as a little texture on top
  fCol = c * mix(vec3(1.0), clamp(fPA.rgb / 0.58, 0.4, 1.8), 0.35);
  fRough = rough;
  fNStr *= 0.5;
}
#endif
}
`;

// after the lights and the engine's AO, before totalDiffuse: relief in the ambient, the canyon reflected in glass
const LIGHT = /* glsl */`
{
vec3 wdV = vWPos - cameraPosition;
float wdDist = length(wdV);
float wdAng = length(fwidth(vWPos)) / max(wdDist, 0.5);   // radians per pixel (footprints of reflected points)
#ifdef WD_RELIEF
if (fGlass < 0.5 && uWdA.x > 0.0 && fMetal < 0.5) {
  vec3 wn = inverseTransformDirection(normal, viewMatrix), wg = inverseTransformDirection(fNg, viewMatrix);
  float rel = dot(wn - wg, uWdSky);                        // the mapped normal's tilt toward the sky
  float k = clamp(1.0 + rel * uWdA.x, 0.35, 1.8);
  float cav = mix(1.0, fAO * fAO, 0.35);                   // joints and beds deeper than the engine's AO
  reflectedLight.indirectDiffuse *= k * cav;
  reflectedLight.indirectSpecular *= mix(1.0, k, 0.5);
}
#endif
#ifdef WD_GLASS
if (fGlass > 0.5 && uWdOpp.x > 0.0) {
  vec3 wV = wdV / max(wdDist, 1e-3);
  vec3 gN = inverseTransformDirection(normal, viewMatrix);
  // the canyon is looked up with the pane's own plane (a fifth of the per-pane bow): with the full bow the mirrored
  // windows across the street shear into tilted squares
  vec3 gO = normalize(mix(inverseTransformDirection(fNg, viewMatrix), gN, 0.2));
  vec3 R = reflect(wV, gN), Ro = reflect(wV, gO);
  vec3 wdBrdf0 = EnvironmentBRDF(normal, geometryViewDir, material.specularColor, material.specularF90, material.roughness);
  vec3 wdBrdf = max(wdBrdf0, vec3(uWdRefl));
  float envK = mix(1.0, fEnv, 0.5);
  reflectedLight.indirectSpecular *= wdBrdf / max(wdBrdf0, vec3(1e-4));   // the sky too, at the same strength
  // the low sun's glow / afterglow toward its azimuth, low in the sky (the environment map is blurred and dim there)
  vec2 rh = R.xz / max(1e-4, length(R.xz)), kh = uWdKeyD.xz / max(1e-4, length(uWdKeyD.xz));
  float tw = max(dot(rh, kh), 0.0);
  vec3 spec = reflectedLight.indirectSpecular + uWdGlow * exp(-max(R.y, 0.0) * 6.0) * pow(tw, 3.0) * smoothstep(-0.04, 0.06, R.y) * wdBrdf * envK;
  float Rn = dot(Ro, gO);
  if (Rn > 0.02 && abs(gO.y) < 0.5) {
    float gnd = vWall.z > 0.5 ? vWall.x : uWdLit.w;
    float wdS = fract(vInfo.z * 0.731) * 97.0;
    float dist = uWdOpp.x * (0.75 + 0.5 * fract(wdS * 0.37));    // the street's width differs per building
    float t = dist / Rn;
    vec3 Hp = vWPos + Ro * t;
    float hg = Hp.y - gnd;
    vec2 ta = normalize(vec2(-gO.z, gO.x));
    float u = dot(Hp.xz, ta);
    float fp = wdAng * (wdDist + t) + 1e-3;                        // metres a pixel covers at the reflected point
    float bu = u / 34.0 + wdS, blk = floor(bu);
    // a roofline per block section (34 m), stepping over a footprint's width so the step holds still under jitter
    float roof = uWdOpp.y + uWdOpp.z * pow(wdH(vec2(blk, 7.0)), 1.5);
    float roof2 = uWdOpp.y + uWdOpp.z * pow(wdH(vec2(blk + 1.0, 7.0)), 1.5);
    roof = mix(roof, roof2, smoothstep(1.0 - (fp + 0.3) / 34.0, 1.0, fract(bu)));
    roof = mix(roof, uWdOpp.y + 0.45 * uWdOpp.z, smoothstep(6.0, 30.0, fp));
    float wall = smoothstep(roof + 0.6 + fp, roof - 0.6 - fp, hg);
    // the block across: a wall per block section, a grid of windows, upper floors in the key light when it faces it
    float bh = wdH(vec2(blk, 3.1));
    vec3 alb = mix(vec3(0.36, 0.32, 0.28), vec3(0.25, 0.27, 0.3), bh) * (0.7 + 0.6 * wdH(vec2(blk, 9.7)));
    vec2 wq = vec2(u / (2.6 + 1.2 * bh), hg / 3.6), ci = floor(wq), cf = fract(wq);
    float win = smoothstep(0.14, 0.24, cf.x) * smoothstep(0.86, 0.76, cf.x) * smoothstep(0.26, 0.36, cf.y) * smoothstep(0.92, 0.82, cf.y) * step(1.0, ci.y);
    float aa = clamp(fp / (2.0 + bh), 0.0, 1.0);
    win = mix(win, 0.38, aa);
    vec3 nO = -gO;
    float keyK = max(dot(nO, uWdKeyD), 0.0) * smoothstep(roof * 0.3, roof * 0.75, hg + 8.0 * (wdN(vec2(u / 25.0, 3.0)) - 0.5));
    vec3 lightW = uWdAmb + uWdKey * keyK;
    vec3 wallRad = alb * lightW;
    vec3 glassRad = lightW * 0.06;
    float on = mix(step(1.0 - uWdLit.y * 1.4, wdH(ci + blk * 7.7)), uWdLit.y, aa);
    vec3 wc = mix(vec3(1.0, 0.68, 0.4), vec3(0.72, 0.84, 1.0), step(0.7, wdH(ci + 3.1))) * (0.4 + 0.8 * wdH(ci + 1.3));
    wc = mix(wc, vec3(0.86, 0.76, 0.62), aa);
    vec3 opp = mix(wallRad, glassRad + wc * on * uWdLit.x * uWdLit.z * uWdOpp.w, win);
    vec3 street = uWdAmb * 0.07 * (0.8 + 0.4 * wdN(vec2(u / 6.0, 1.0)));
    opp = mix(opp, street, smoothstep(0.3 + fp, -0.3 - fp, hg));
    spec = mix(spec, opp * wdBrdf * envK, wall);
  }
  reflectedLight.indirectSpecular = spec;
}
#endif
}
`;

function rep(src, a, b, what, missing) {
  if (!src.includes(a)) { missing.push(what); return src; }
  return src.replace(a, b);
}

const asArray = (v) => (Array.isArray(v) ? v : []);

/** The dominant edge direction (radians, mod 90 degrees) of a map's building footprints, length-weighted. */
export function dominantAxis(buildings) {
  let c = 0, s = 0;
  for (const b of asArray(buildings)) {
    const r = b && b.p;
    if (!Array.isArray(r) || r.length < 3) continue;
    for (let i = 0; i < r.length; i++) {
      const a = r[i], e = r[(i + 1) % r.length];
      const dx = e[0] - a[0], dz = e[1] - a[1], L = Math.hypot(dx, dz);
      if (L < 2) continue;
      const t = 4 * Math.atan2(dz, dx);
      c += Math.cos(t) * L; s += Math.sin(t) * L;
    }
  }
  return c === 0 && s === 0 ? 0 : Math.atan2(s, c) / 4;
}

/**
 * Weathered walls, glass that mirrors the street, real-looking flat roofs and inhabited night windows on the facade
 * materials of createFacadeMaterials() (opt-in; see the header).
 * @param {{ facade?: import('three').Material, windows?: import('three').Material, uniforms?: object }} mats  createFacadeMaterials() result (MapWorld: world.mat.facadeSet)
 * @param {object} [o]
 * @param {object} [o.atmosphere]  the Atmosphere (sky direction, key light, ambient and glow colours; re-read when its time changes)
 * @param {import('three').Camera} [o.camera]  the ground height under it serves the instanced panes' reflections
 * @param {{ getGroundHeight?: Function, data?: { buildings?: object[] } }} [o.world]  MapWorld (ground height; the roof axis from its footprints)
 * @param {'desktop'|'mobile'} [o.tier='desktop']  'mobile': no anti-tiling, no scan contrast, no sill streaks, simpler roofs
 * @param {number|false} [o.relief=1.8]  ambient-follows-normal strength (0 / false = off)
 * @param {number} [o.contrast=0.25]  scan contrast around its coarse mip (desktop)
 * @param {number|false} [o.grime=1]  tone variation, rain runs, sill streaks, soot (false: the whole wall part off)
 * @param {number} [o.drips=1]  drip runs from the floor lines
 * @param {number} [o.damp=1]  rising damp
 * @param {number} [o.repointing=1]  repointing / patch repairs
 * @param {number|boolean} [o.noTile=true]  anti-tiling offset scale (true = 1; desktop only)
 * @param {Object<string, number>} [o.noTileAxes]  per PBR role: the offsets anti-tiling may use (1 along u, 2 along v, 3 both, 0 none; NO_TILE_AXES)
 * @param {boolean|{ distance?: number, roofline?: number, spread?: number, litWindows?: number, reflectance?: number }} [o.glass=true]  the canyon reflected in glass (street width 22 m, lowest roofline 16 m, spread 40 m, lit windows 1, the least reflectance 0.12)
 * @param {boolean|{ axis?: number }} [o.roofs=true]  roof membranes; axis (radians) of the sheets, default the map's dominant footprint direction
 * @param {boolean} [o.occupancy=true]  runs of lit windows, a cast per building, a brighter top in the far average
 * @returns {{ uniforms: object, update: () => void, setEnabled: (on: boolean) => void, enabled: boolean, options: object } | null}
 */
export function enableWallDetail(mats, o = {}) {
  const ms = [mats && mats.facade, mats && mats.windows].filter(Boolean);
  if (!ms.length) { console.warn('[WallDetail] no facade materials given'); return null; }
  const mobile = o.tier === 'mobile';
  const atmo = o.atmosphere || null, cam = o.camera || null, world = o.world || null;
  const num = (v, d) => (v === false ? 0 : Number.isFinite(v) ? v : d);
  const walls = o.grime !== false;
  const glassO = o.glass === false ? null : (typeof o.glass === 'object' ? o.glass : {});
  const roofsO = o.roofs === false ? null : (typeof o.roofs === 'object' ? o.roofs : {});
  const occ = o.occupancy !== false;
  const noTile = !mobile && o.noTile !== false ? (o.noTile === true || o.noTile == null ? 1 : num(o.noTile, 1)) : 0;
  const contrast = mobile ? 0 : num(o.contrast, 0.25);
  const sills = !mobile && o.sills !== false;
  const relief = num(o.relief, 1.8);

  const win = [];
  const nWin = WIN_RECTS.length;
  for (let l = 0; l < nWin; l++) for (let k = 0; k < 2; k++) {
    const r = WIN_RECTS[l] && WIN_RECTS[l][k];
    win.push(r ? new THREE.Vector4(r[0], r[1], r[2], r[3]) : new THREE.Vector4(0, 0, 0, 0));
  }
  const nt = new Array(16).fill(0);
  const axesO = o.noTileAxes || {};
  PBR_SETS.forEach((s, i) => { if (i < 16) nt[i] = axesO[s.role] ?? NO_TILE_AXES[s.role] ?? 0; });
  let axis = roofsO && Number.isFinite(roofsO.axis) ? roofsO.axis : null;
  if (axis == null) axis = world && world.data ? dominantAxis(world.data.buildings) : 0;

  // ---- uniforms; the light-dependent ones are re-read from the atmosphere when its time changes (lazily, when three
  // uploads them: no per-frame call needed), the ground height when the camera moved
  const V = {
    sky: new THREE.Vector3(0, 1, 0), amb: new THREE.Vector3(0.12, 0.13, 0.15), key: new THREE.Vector3(0, 0, 0),
    keyD: new THREE.Vector3(0, 1, 0), glow: new THREE.Vector3(0, 0, 0), lit: new THREE.Vector4(0, 0.3, 1.3, 0),
  };
  const fu = mats.uniforms || (ms[0].userData && ms[0].userData.uniforms) || null;
  let ver = -1;
  const lastCam = new THREE.Vector3(1e9, 0, 0), camPos = new THREE.Vector3();
  const hn = new THREE.Color(), tmp = new THREE.Color();
  const readLight = () => {
    if (!atmo) return;
    ver = atmo.version;
    const sd = atmo.sunDir || V.keyD, el = Math.asin(Math.max(-1, Math.min(1, sd.y)));
    // the ambient leans toward a low sun's azimuth (the bright part of the sky), straight up at noon
    const lean = 0.35 * (1 - Math.min(1, Math.max(0, (el - 0.17) / 0.5)));
    const hl = Math.hypot(sd.x, sd.z) || 1;
    V.sky.set(sd.x / hl * lean, 1, sd.z / hl * lean).normalize();
    // what lights the block across the street: the hemisphere lights and the environment (the horizon's radiance)
    const amb = V.amb.set(0, 0, 0);
    const scene = atmo.scene;
    const lights = [];
    if (atmo.hemi) lights.push(atmo.hemi);
    if (scene) for (const ch of scene.children) if ((ch.isHemisphereLight || ch.isAmbientLight) && ch !== atmo.hemi && ch.visible) lights.push(ch);
    for (const L of lights) {
      if (L.isHemisphereLight) hn.copy(L.color).add(tmp.copy(L.groundColor)).multiplyScalar(0.5 * L.intensity / Math.PI);
      else hn.copy(L.color).multiplyScalar(L.intensity / Math.PI);
      amb.x += hn.r; amb.y += hn.g; amb.z += hn.b;
    }
    const hor = atmo.horizon, ei = scene && Number.isFinite(scene.environmentIntensity) ? scene.environmentIntensity : 1;
    if (hor) { amb.x += hor.r * ei * 0.75; amb.y += hor.g * ei * 0.75; amb.z += hor.b * ei * 0.75; }
    // the key light (sun, or the moon at night) on a wall square to it
    const sun = atmo.sun;
    const ld = atmo.lightDir || sd;
    V.keyD.copy(ld).normalize();
    if (sun && sun.color) V.key.set(sun.color.r, sun.color.g, sun.color.b).multiplyScalar(sun.intensity / Math.PI);
    // the sky's glow toward a low sun (golden hour) and the afterglow after it set
    const su = atmo.sky && atmo.sky.material && atmo.sky.material.uniforms;
    const day = Math.min(1, Math.max(0, (el + 0.035) / 0.087));
    const low = 1 - Math.min(1, Math.max(0, (el - 0.09) / 0.35));
    const sc = atmo.sunColor;
    V.glow.set(0, 0, 0);
    if (sc) V.glow.set(sc.r, sc.g, sc.b).multiplyScalar(0.6 * day * low * ei);
    if (su && su.uTwGlow && su.uAfterglow) {
      const g = su.uTwGlow.value, a = su.uAfterglow.value * 0.8;
      V.glow.x += g.r * a; V.glow.y += g.g * a; V.glow.z += g.b * a;
    }
  };
  const readCam = () => {
    if (!cam || !world || typeof world.getGroundHeight !== 'function') return;
    camPos.setFromMatrixPosition(cam.matrixWorld);
    if (lastCam.distanceToSquared(camPos) < 4) return;
    lastCam.copy(camPos);
    const g = world.getGroundHeight(camPos.x, camPos.z);
    V.lit.w = Number.isFinite(g) ? g : 0;
  };
  let lastRead = 0;
  const sync = () => {
    // the time changed, or half a second passed (a game may dim its own fill lights as the light goes)
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (atmo && (atmo.version !== ver || now - lastRead > 500)) { lastRead = now; readLight(); }
    readCam();
    if (fu) { V.lit.x = fu.uNight ? fu.uNight.value : 0; V.lit.y = fu.uLitFrac ? fu.uLitFrac.value : 0.3; V.lit.z = fu.uWinGain ? fu.uWinGain.value : 1.3; }
  };
  const live = (key) => ({ get value() { sync(); return V[key]; }, set value(v) { V[key] = v; } });
  const g = glassO || {};
  const U = {
    uWdWin: { value: win },
    uWdA: { value: new THREE.Vector4(relief, contrast, walls ? num(o.grime, 1) : 0, num(o.drips, 1)) },
    uWdB: { value: new THREE.Vector4(num(o.damp, 1), num(o.repointing, 1), roofsO ? 1 : 0, noTile) },
    uWdSky: live('sky'),
    uWdNt: { value: nt },
    uWdOpp: { value: new THREE.Vector4(g.distance ?? 22, g.roofline ?? 16, g.spread ?? 40, g.litWindows ?? 1) },
    uWdRefl: { value: g.reflectance ?? 0.12 },
    uWdAmb: live('amb'), uWdKey: live('key'), uWdKeyD: live('keyD'), uWdGlow: live('glow'), uWdLit: live('lit'),
    uWdRoofAx: { value: new THREE.Vector2(Math.cos(axis), Math.sin(axis)) },
    uWdOcc: { value: occ ? 1 : 0 },
  };
  readLight();

  const defs = [
    walls && 'WD_WALLS', contrast > 0 && 'WD_CONTRAST', sills && 'WD_SILLS', relief > 0 && 'WD_RELIEF', glassO && 'WD_GLASS',
    roofsO && 'WD_ROOFS', !mobile && 'WD_DETAIL',
  ].filter(Boolean);
  const key = `wd-${defs.join('.')}-${noTile ? 't' : ''}${occ ? 'o' : ''}`;
  for (const m of ms) {
    if (m.userData.wallDetail) { console.warn('[WallDetail] already enabled on this material'); continue; }
    m.userData.wallDetail = U;
    const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey.bind(m);
    m.onBeforeCompile = (sh, r) => {
      prev.call(m, sh, r);
      let f = sh.fragmentShader;
      if (!f.includes('#include <common>')) { console.warn('[WallDetail] facade shader has no `#include <common>`: wall detail is off'); return; }
      Object.assign(sh.uniforms, U);
      const miss = [];
      const head = defs.map((d) => `#define ${d}\n`).join('') + `#define WD_ROOF_LAYER ${PBR.ROOF_TAR}\n#define WD_WIN_RECTS ${nWin * 2}\n` + HEAD;
      f = f.replace('#include <common>', `#include <common>\n${head}`);
      let tiled = false;
      if (noTile) {
        const A0 = 'vec4 fPA = texture(uPA, vec3(fWu, fPbrF));', N0 = 'vec4 fPN = texture(uPN, vec3(fWu, fPbrF));';
        if (f.includes(A0) && f.includes(N0)) { f = f.replace(A0, NO_TILE).replace(N0, ''); tiled = true; } else miss.push('anti-tiling: the PBR fetches `vec4 fPA = texture(uPA, ...)` / `vec4 fPN = ...`');
      }
      f = rep(f, 'diffuseColor.rgb *= fCol;', `#define WD_OFF ${tiled ? 'wdOff' : 'vec2(0.0)'}\n${SURFACE}\ndiffuseColor.rgb *= fCol;`, 'walls / roofs: `diffuseColor.rgb *= fCol;`', miss);
      f = rep(f, 'vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;', `${LIGHT}\nvec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;`, 'relief / glass: `vec3 totalDiffuse = ...`', miss);
      if (occ) {
        // punched / texture windows and instanced panes
        f = rep(f, 'float lit = step(1.0 - litP, hp);', 'float lit = store > 0.5 || uWdOcc < 0.5 ? step(1.0 - litP, hp) : wdLitAt(uv, id, vInfo.z, litP);', 'occupancy: `float lit = step(1.0 - litP, hp);`', miss);
        f = rep(f, 'vec3 lc = mix(vec3(1.0, 0.66, 0.36), vec3(0.78, 0.87, 1.0), step(0.72, fHash(id + 9.1)));', 'vec3 lc = mix(vec3(1.0, 0.66, 0.36), vec3(0.78, 0.87, 1.0), step(0.72, mix(fHash(id + 9.1), fract(vInfo.z * 3.91), 0.8 * uWdOcc)));', 'occupancy: the window light colour', miss);
        f = rep(f, 'vec3 avg = vec3(0.6, 0.57, 0.52) * (0.04 * fDayR * (1.0 + store) + lc * lit * 0.62);', 'vec3 avg = vec3(0.6, 0.57, 0.52) * (0.04 * fDayR * (1.0 + store) + lc * lit * 0.62 * mix(1.0, 0.3 + 1.2 * f.y * f.y, uWdOcc));', 'occupancy: the far window average', miss);
        // curtain walls
        f = rep(f, 'float lit = step(1.0 - uLitFrac * (0.6 + 0.9 * fract(vInfo.z * 5.7)), hp);', 'float lit = uWdOcc < 0.5 ? step(1.0 - uLitFrac * (0.6 + 0.9 * fract(vInfo.z * 5.7)), hp) : wdLitAt(vec2(g.x * 0.5, g.y), id, vInfo.z, uLitFrac * (0.6 + 0.9 * fract(vInfo.z * 5.7)));', 'occupancy: the curtain wall', miss);
        f = rep(f, 'room = mix(room, vec3(0.55) * (0.04 * fDayR + lc * lit * 0.55), far);', 'room = mix(room, vec3(0.55) * (0.04 * fDayR + lc * lit * 0.55 * mix(1.0, 0.3 + 1.2 * fv * fv, uWdOcc)), far);', 'occupancy: the curtain wall far average', miss);
        // the analytic grid (described buildings)
        f = rep(f, 'float lit = mix(step(1.0 - litP, hp), litP, farK);', 'float lit = mix(uWdOcc < 0.5 ? step(1.0 - litP, hp) : wdLitAt(g, id, seed, litP), litP, farK);', 'occupancy: MODE.GRID', miss);
        f = rep(f, ': mix(vec3(1.0, 0.7, 0.42), vec3(0.86, 0.9, 1.0), step(0.7, fHash(id + 9.1))))', ': mix(vec3(1.0, 0.7, 0.42), vec3(0.86, 0.9, 1.0), step(0.7, mix(fHash(id + 9.1), fract(seed * 3.91), 0.8 * uWdOcc))))', 'occupancy: MODE.GRID light colour', miss);
        f = rep(f, 'room = mix(room, vec3(0.55) * (0.04 * fDayR + lc * lit * 0.55), smoothstep(0.12, 0.45, max(fw.x, fw.y)));', 'room = mix(room, vec3(0.55) * (0.04 * fDayR + lc * lit * 0.55 * mix(1.0, 0.3 + 1.2 * f.y * f.y, uWdOcc)), smoothstep(0.12, 0.45, max(fw.x, fw.y)));', 'occupancy: MODE.GRID far average', miss);
      }
      sh.fragmentShader = f;
      if (miss.length) console.warn(`[WallDetail] facade shader patch point(s) missing, those parts are off: ${miss.join('; ')}`);
    };
    m.customProgramCacheKey = () => `${prevKey()}-${key}`;
    m.needsUpdate = true;
  }
  // setEnabled(false): every strength to 0 (the engine's look, for an A/B without a recompile), true: back
  let saved = null;
  const setEnabled = (on) => {
    if (!on && !saved) {
      saved = { a: U.uWdA.value.clone(), b: U.uWdB.value.clone(), opp: U.uWdOpp.value.x, occ: U.uWdOcc.value };
      U.uWdA.value.set(0, 0, 0, 0); U.uWdB.value.set(0, 0, 0, 0); U.uWdOpp.value.x = 0; U.uWdOcc.value = 0;
    } else if (on && saved) {
      U.uWdA.value.copy(saved.a); U.uWdB.value.copy(saved.b); U.uWdOpp.value.x = saved.opp; U.uWdOcc.value = saved.occ; saved = null;
    }
  };
  return {
    uniforms: U, update: () => { ver = -1; lastCam.set(1e9, 0, 0); sync(); }, setEnabled, get enabled() { return !saved; },
    options: { tier: mobile ? 'mobile' : 'desktop', defines: defs, noTile, occupancy: occ, roofAxis: axis },
  };
}
