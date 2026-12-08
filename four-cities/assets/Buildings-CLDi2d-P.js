import{P as F,F as $,W as Dt,a as be}from"./FacadeTextures-Byzl5oZr.js";import{b as Jt,s as At,c as Ot,r as Kt,d as ae}from"./geom-TMeaWO2z.js";import{R as ye}from"./spatial-BKSC_dmF.js";import{a as Ut}from"./GBuffer-aJtQ9qTC.js";import{c as V,m as te}from"./noise-g5kHFeMn.js";import{l as Ae,f1 as ee,dR as Me,dq as le,eu as Ie,z as re,G as dt,i as ce,V as $t,a as ie,dA as Pe,dz as Rt,cu as Le,f6 as Ne,C as kt,df as Wt,as as ze,at as Ee,el as Te,D as De,S as fe}from"./three.core-BG5Iv3B7.js";const O={WALL:0,WALLONLY:1,PANE:2,PLAIN:3,GRATE:4,SIGN:5,CLOCK:6,CURTAIN:7,LED:8},W=(P,e)=>P+64*e,Re=`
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
uniform vec4 uFd2; // x spandrel / mullion weathering
#endif
varying vec2 vFuv;
varying vec2 vWuv;
varying vec4 vInfo;
varying vec3 vTint;
varying vec3 vWPos;
varying vec3 vWall; // street height, overhang (AO) height, 1 = wall vertex
#ifdef FACADE_MASSING
varying vec2 vSk;   // the sky occlusion (BuildingBuilder.skyAt): the neighbours' height over the street (0.5 m), their distance (m)
#endif
float fHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// Band limits (what a mip-mapped texture gives for free): a term that changes within a pixel's footprint is filtered
// to it, keeping its mean, so a far facade shows the near one's average instead of sparkling under TAA's jitter.
// fPulse: the share of [x - fw, x + fw] covered by bars of half-width w round every integer (a hard edge near, 2w far)
float fPulseI(float x, float w) { float u = x + w; return floor(u) * 2.0 * w + min(fract(u), 2.0 * w); }
float fPulse(float x, float w, float fw) { return (fPulseI(x + fw, w) - fPulseI(x - fw, w)) / (2.0 * fw); }
// P(a u + (1 - a) v > c) for u, v uniform in [0, 1], a <= 0.5: the share of rooms a mixed hash lights
float fAbove(float c, float a) {
  float b = 1.0 - a; c = clamp(c, 0.0, 1.0);
  return 1.0 - (c < a ? c * c / (2.0 * a * b) : c < b ? (c - 0.5 * a) / b : 1.0 - (1.0 - c) * (1.0 - c) / (2.0 * a * b));
}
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
      vec2 q = vec2(h.x * 2.0, -h.z * 2.5), qw = fwidth(q) + 1e-4;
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
`,ke=`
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
vec3 fCol = fPA.rgb * vTint;
float fRough = fPN.b;
float fMetal = 0.0;
float fAO = fPA.a;
vec2 fNxy = fPN.rg * 2.0 - 1.0;
float fNStr = 1.0;
vec3 fEmis = vec3(0.0);
float fGlass = 0.0;
vec3 fSpec = vec3(0.04);
float fEnv = 1.0;
#ifdef FACADE_MASSING
float fSky = 1.0;    // share of the sky's light that reaches this pixel (the street canyon)
float fBounce = 0.0; // warm light bounced up from the street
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
    float px = max(fwidth(uv.x), fwidth(uv.y)); // cells (bays x floors) per pixel
    float litP = store > 0.5 ? 0.92 : uLitFrac * (0.5 + 1.0 * fract(vInfo.z * 7.13));
    float lit = 0.0; vec3 lc = vec3(0.0);
    vec4 d0 = texture(uDat, vec3(uv * 0.25, layer));
    if (d0.a > 0.0 || px > 0.1) { // glass in this pixel, or the band-limited glow below: the room counts
      float fl = fHash(vec2(vInfo.z * 17.0, floor(uv.y)));
      float hp = mix(fHash(id + 3.7), fl, 0.55);
      lit = step(1.0 - litP, hp);
      lc = mix(vec3(1.0, 0.66, 0.36), vec3(0.78, 0.87, 1.0), step(0.72, fHash(id + 9.1)));
      if (store > 0.5) lc = vec3(1.0, 0.84, 0.64);
      lc *= uWinGain * (0.55 + 0.8 * fHash(id + 5.3)) * (1.0 + 0.6 * store) * uNight;
#ifdef FACADE_DETAIL
      // rooms between dark and lit: a lamp deep in the flat, a hall light through a door, a television (cool, dim)
      float fdD = step(fHash(id + 17.3), uFd.x) * (1.0 - step(0.5, lit)) * (1.0 - store);
      vec3 fdC = mix(vec3(1.0, 0.68, 0.4), vec3(0.55, 0.7, 1.0), step(0.6, fHash(id + 18.9)));
      lit = mix(lit, 0.08 + 0.22 * fHash(id + 18.1), fdD);
      lc = mix(lc, fdC * uWinGain * uNight, fdD);
      fRoomDim = fdD;
#endif
    }
    vec3 avg = vec3(0.6, 0.57, 0.52) * (0.04 * fDayR * (1.0 + store) + lc * lit * 0.62);
    bool reveal = false;
    // the glass that shows: its share of the pixel here (a0, the mip-mapped glass alpha) and where the reveal's parallax
    // looks (a1). The hard glass / reveal / wall choice below picks the material; the room's light is weighted by this
    // share, so a lit window's edge, or the slit a deep reveal leaves at a grazing angle, ramps over the pixel instead
    // of flashing on and off under TAA's jitter
    float a0 = d0.a, a1 = 1.0; // a0 is also the glass's share of the cell's footprint, for the band limit below
    if (fMode == 0 && a0 > 0.0) {
      vec2 sh = fRt.xy / max(0.25, -fRt.z) * vec2(0.06, 0.05) * (1.0 + store);
      vec4 d1 = texture(uDat, vec3((uv + sh) * 0.25, layer));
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
      vec3 room = fRoom(id, f, fRt, vInfo.z, lit, lc, fDayR, store, glow);
      room += lc * glow * 1.4;
      // blinds (at the glass plane)
      float hb = fHash(id + 21.7);
      float blind = hb < 0.42 && store < 0.5 ? (0.25 + 0.6 * fHash(id + 2.2)) : 0.0;
      // its lower edge ramps over the pixel: a lit blind's hem against the room flashed as a bright line
      float bw = clamp((f.y - 1.0 + blind) / (fwidth(f.y) + 1e-4) + 0.5, 0.0, 1.0) * step(0.001, blind);
      if (bw > 0.0) {
        float slat = 0.8 + 0.2 * fPulse(f.y * 26.0 - 0.75, 0.25, fwidth(f.y * 26.0) + 1e-4);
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
      float litM = fAbove(1.0 - litP, 0.45);
      float coolM = 0.28;
      vec3 glowM = (store > 0.5 ? vec3(1.0, 0.84, 0.64) * 1.6 : mix(vec3(1.0, 0.66, 0.36), vec3(0.78, 0.87, 1.0), coolM)) * litM * 0.95;
#ifdef FACADE_DETAIL
      glowM += vec3(0.82, 0.69, 0.64) * 0.19 * uFd.x * (1.0 - litM) * (1.0 - store);
#endif
      glowM *= uWinGain * uNight;
      vec3 avgM = vec3(0.6, 0.57, 0.52) * (0.04 * fDayR * (1.0 + store) + glowM * 0.62);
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
  float farM = smoothstep(0.35, 1.0, max(fw.x * 0.5, fw.y));
  vec2 cell = vec2(floor(g.x * 0.5), floor(g.y));
  vec2 id = cell + vec2(vInfo.z * 113.0, vInfo.z * 71.0);
  float fl = fHash(vec2(vInfo.z * 17.0, cell.y));
  float hp = mix(fHash(id + 3.7), fl, 0.75);
  float lit = step(1.0 - uLitFrac * (0.6 + 0.9 * fract(vInfo.z * 5.7)), hp);
  float litM = fAbove(1.0 - uLitFrac * (0.6 + 0.9 * fract(vInfo.z * 5.7)), 0.25);
  vec3 lc = mix(vec3(1.0, 0.86, 0.66), vec3(0.85, 0.92, 1.0), step(0.5, fHash(vec2(vInfo.z, cell.y)))) * uWinGain * (0.6 + 0.6 * fHash(id + 5.3)) * uNight;
  vec3 lcM = vec3(0.925, 0.89, 0.83) * uWinGain * 0.9 * uNight;
  float glow = 0.0;
  vec2 f = vec2(fract(g.x * 0.5), fv);
  vec3 room = fRoom(id, f, fRt, vInfo.z, lit, lc, fDayR * 1.2, 0.0, glow) + lc * glow * 1.2;
#ifdef FACADE_DETAIL
  { // roller shades drawn to different heights, panel by panel (the lit floors are not one bright band)
    float pn = floor(g.x);
    float sh = fHash(id + 21.7 + pn) < uFd.w ? 0.12 + 0.8 * fHash(id + 2.2 + pn) : 0.0;
    if (fv > 1.0 - sh) {
      vec3 bc = mix(vec3(0.8, 0.78, 0.72), vec3(0.4, 0.42, 0.44), step(0.55, fHash(id + 4.4 + pn)));
      room = bc * (0.1 * fDayR) + bc * lc * lit * 0.6;
    }
  }
#endif
  float far = smoothstep(0.12, 0.45, max(fwidth(g.x * 0.5), fw.y));
  room = mix(room, vec3(0.55) * (0.04 * fDayR + lc * lit * 0.55), far);
  room = mix(room, vec3(0.55) * (0.04 * fDayR + lcM * litM * 0.55), farM);
  vec3 tint = vTint;
  fGlass = 1.0;
  fCol = tint * 0.05;
  fRough = 0.035;
  fSpec = mix(vec3(0.07), tint * 0.22, 0.75);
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
  float streak = fHash(vec2(floor(vWuv.x * 2.3), 7.0));
  float gr = 1.0 - smoothstep(0.03, 0.55 + 1.1 * streak, hs);     // splash / dirt band, ragged top
  gr *= 0.8 + 0.4 * fHash(floor(vWuv * vec2(5.0, 9.0)));
  float ao = vWall.y > -1e3 ? smoothstep(vWall.y - 1.6, vWall.y, vWPos.y) * (1.0 - smoothstep(vWall.y, vWall.y + 0.08, vWPos.y)) : 0.0;
  if (fGlass < 0.5) {
    fCol *= (1.0 - 0.34 * gr) * mix(vec3(1.0), vec3(0.94, 0.9, 0.84), gr) * (1.0 - 0.36 * ao);
    fRough = mix(fRough, 0.95, 0.6 * gr);
  } else { fEmis *= 1.0 - 0.45 * ao; fEnv *= 1.0 - 0.3 * ao - 0.25 * gr; }
  fAO *= 1.0 - 0.45 * ao;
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
`,he=`
#ifdef FACADE_RELIEF
attribute vec4 aRl; uniform vec3 uEye;
#endif`,de=`
#ifdef FACADE_RELIEF
if (aRl.z > 0.0) transformed.xz -= aRl.xy * 0.01 * smoothstep(0.75 * aRl.z, aRl.z, distance((modelMatrix * vec4(position, 1.0)).xyz, uEye));
#endif`;function Ce(P,e){const t=e?`
attribute vec4 iP; attribute vec4 iD; attribute vec4 iF; attribute vec4 iInfo; attribute vec3 iTint;
attribute vec2 aOff; attribute float aPart;`:`
attribute vec2 aFuv; attribute vec4 aInfo; attribute vec3 aTint; attribute float aWu; attribute vec2 aGy;
#ifdef FACADE_MASSING
attribute vec2 aSk;
#endif
${he}`;return P.replace("#include <common>",`#include <common>${t}
varying vec2 vFuv; varying vec2 vWuv; varying vec4 vInfo; varying vec3 vTint; varying vec3 vWPos; varying vec3 vWall;
#ifdef FACADE_MASSING
varying vec2 vSk;
#endif`).replace("#include <beginnormal_vertex>",e?`
vec3 wD = vec3(iD.x, 0.0, iD.y); vec3 wO = vec3(iD.y, 0.0, -iD.x);
vec3 objectNormal = wD * normal.x + vec3(0.0, normal.y, 0.0) + wO * normal.z;`:"vec3 objectNormal = vec3( normal );").replace("#include <begin_vertex>",e?`
int wFl = int(iInfo.y + 0.5);
bool wOn = aPart < 1.5 || (aPart < 2.5 ? (wFl & 2) != 0 : (wFl & 1) != 0);
float wZ = position.z * (aPart < 1.5 ? iP.w : 1.0);
vec3 transformed = wOn ? iP.xyz + wD * (position.x * iD.z + aOff.x) + vec3(0.0, position.y * iD.w + aOff.y, 0.0) + wO * wZ : iP.xyz;
vFuv = iF.xy + position.xy * iF.zw;
vInfo = aPart < 0.5 ? vec4(iInfo.x, -1.0, iInfo.z, ${W(F.PLAIN,O.PANE)}.0) : vec4(-1.0, -1.0, iInfo.z, iInfo.w);
vTint = iTint;
#ifdef FACADE_MASSING
vSk = vec2(0.0);
#endif`:`
vec3 transformed = vec3( position );${de}
vFuv = aFuv; vInfo = vec4(aInfo.xy, aInfo.z * 0.001, aInfo.w); vTint = aTint;
#ifdef FACADE_MASSING
vSk = aSk;
#endif`).replace("#include <project_vertex>",`#include <project_vertex>
vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
{ vec3 wn = normalize(mat3(modelMatrix) * objectNormal);
  vec2 tw = vec2(-wn.z, wn.x); float tl = length(tw);
  vWuv = (abs(wn.y) > 0.7 || tl < 1e-3) ? vWPos.xz : vec2(dot(vWPos.xz, tw / tl), vWPos.y);
  ${e?"vWall = vec3(0.0);":`// walls: PBR u runs continuously round the footprint (bricks wrap the corners)
  vWall = vec3((aGy.x - 16384.0) * 0.05, aGy.y > 0.5 ? (aGy.y - 16384.0) * 0.05 : -1e4, step(0.5, aGy.x));
  if (vWall.z > 0.5 && abs(wn.y) < 0.7) vWuv.x = aWu;`} }`)}function Fe(P,e){const t=e?`
attribute vec4 iP; attribute vec4 iD; attribute vec4 iF; attribute vec4 iInfo;
attribute vec2 aOff; attribute float aPart;`:`
attribute vec2 aFuv; attribute vec4 aInfo;${he}`;return P.replace("#include <common>",`#include <common>${t}
varying vec2 vFuv; varying vec4 vInfo;`).replace("#include <begin_vertex>",e?`
vec3 wD = vec3(iD.x, 0.0, iD.y); vec3 wO = vec3(iD.y, 0.0, -iD.x);
int wFl = int(iInfo.y + 0.5);
bool wOn = aPart < 1.5 || (aPart < 2.5 ? (wFl & 2) != 0 : (wFl & 1) != 0);
float wZ = position.z * (aPart < 1.5 ? iP.w : 1.0);
vec3 transformed = wOn ? iP.xyz + wD * (position.x * iD.z + aOff.x) + vec3(0.0, position.y * iD.w + aOff.y, 0.0) + wO * wZ : iP.xyz;
vFuv = vec2(0.0); vInfo = vec4(0.0);`:`
vec3 transformed = vec3( position );${de}
vFuv = aFuv; vInfo = vec4(aInfo.xy, aInfo.z * 0.001, aInfo.w);`)}const Se=`
{
  float fModeF = floor(vInfo.w / 64.0 + 0.001);
  if (fModeF > 3.5 && fModeF < 4.5) {
    float pat = vInfo.x; vec2 g = vFuv; float bar;
    if (pat < 0.5) { float bx = abs(fract(g.x / 0.12) - 0.5) * 0.12; bar = max(step(bx, 0.011), max(step(0.93, g.y), step(g.y, 0.05))); }
    else if (pat < 1.5) { float tv = abs(fract(g.y / 0.22) - 0.5) * 0.22; bar = max(step(tv, 0.035), max(step(g.x, 0.09), step(0.91, g.x))); }
    else { float tv = abs(fract(g.y / 0.3) - 0.5) * 0.3; bar = max(step(tv, 0.016), max(step(g.x, 0.11), step(0.89, g.x))); }
    if (bar < 0.5) discard;
  }
}`;function i0(P,e,t={}){const i=new Array(16).fill(2);(e.sizes||[]).forEach((l,c)=>{c<16&&(i[c]=l||2)});const n={uAlb:{value:P.albedo},uDat:{value:P.data},uPA:{value:e.albedo},uPN:{value:e.normal},uPbrSize:{value:i},uNight:{value:0},uLitFrac:{value:.35},uWinGain:{value:1.3},uTime:{value:0},uClock:{value:17.85},uFd:{value:new ie(0,0,0,0)},uFd2:{value:new ie(0,0,0,0)},uEye:{value:new $t}},s=(l,c=!1)=>{const d=new Te({roughness:1,metalness:0,ior:1.5,specularIntensity:1,envMapIntensity:1});return t.massing&&(d.defines=c?{FACADE_MASSING:"",FACADE_RELIEF:""}:{FACADE_MASSING:""}),c&&(d.onBeforeRender=(o,a,f)=>{f.isPerspectiveCamera&&n.uEye.value.setFromMatrixPosition(f.matrixWorld)}),d.onBeforeCompile=o=>{Object.assign(o.uniforms,n),o.vertexShader=Ce(o.vertexShader,l),o.fragmentShader=o.fragmentShader.replace("#include <common>",`#include <common>
${Re}`).replace("#include <map_fragment>",ke).replace("#include <roughnessmap_fragment>","float roughnessFactor = fRough;"+Ut.roughnessmap_fragment).replace("#include <metalnessmap_fragment>","float metalnessFactor = fMetal;"+Ut.metalnessmap_fragment).replace("#include <normal_fragment_maps>",`{
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
  vec2 st0 = dFdx(vWuv), st1 = dFdy(vWuv);
  vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
  vec3 T = q1p * st0.x + q0p * st1.x, Bt = q1p * st0.y + q0p * st1.y;
  float det = max(dot(T, T), dot(Bt, Bt));
  float sc = det == 0.0 ? 0.0 : inversesqrt(det);
  vec2 nxy = fNxy * fNStr;
  vec3 mapN = vec3(nxy, sqrt(max(0.0, 1.0 - dot(nxy, nxy))));
  normal = normalize(T * (mapN.x * sc) + Bt * (mapN.y * sc) + normal * mapN.z);
}`+Ut.normal_fragment_maps).replace("#include <emissivemap_fragment>",`#include <emissivemap_fragment>
totalEmissiveRadiance += fEmis;`).replace("#include <lights_physical_fragment>",`#include <lights_physical_fragment>
if (fGlass > 0.5) { material.specularColor = fSpec; material.specularF90 = 1.0; }`).replace("#include <aomap_fragment>",`{
  float aoI = mix(1.0, fAO, 0.85);
  reflectedLight.indirectDiffuse *= aoI;
  reflectedLight.indirectSpecular *= aoI * fEnv;
#ifdef FACADE_MASSING
  reflectedLight.indirectDiffuse *= fSky * mix(vec3(1.0), vec3(1.12, 1.0, 0.84), fBounce);
  reflectedLight.indirectSpecular *= mix(1.0, fSky, 0.5 - 0.5 * fGlass); // glass mirrors the sky it sees, however little
#endif
  reflectedLight.directDiffuse *= mix(1.0, fAO, 0.35);
}`)},d.customProgramCacheKey=()=>l?"roadster-facade-win-3":c?"roadster-facade-rel-3":"roadster-facade-3",d.shadowSide=De,d.userData.uniforms=n,d},r=(l,c=!1)=>{const d=new ze({depthPacking:Ee});return c&&(d.defines={FACADE_RELIEF:""}),d.onBeforeCompile=o=>{c&&(o.uniforms.uEye=n.uEye),o.vertexShader=Fe(o.vertexShader,l),o.fragmentShader=o.fragmentShader.replace("#include <common>",`#include <common>
varying vec2 vFuv; varying vec4 vInfo;`).replace("#include <clipping_planes_fragment>",`#include <clipping_planes_fragment>
${l?"":Se}`)},d.customProgramCacheKey=()=>l?"roadster-facade-depth-win-3":c?"roadster-facade-depth-rel-3":"roadster-facade-depth-3",d},h={facade:s(!1),windows:s(!0),depth:r(!1),winDepth:r(!0),uniforms:n};return t.massing&&(h.relief=s(!1,!0),h.reliefDepth=r(!1,!0)),h}function s0(P,e={}){const t=[P.facade,P.windows,P.relief].filter(Boolean),i=P.uniforms||t[0]&&t[0].userData.uniforms;i.uFd.value.set(e.dimRooms??.22,e.spill??.05,e.paneVariation??1,e.shades??.4),i.uFd2.value.set(e.weathering??1,0,0,0);for(const n of t)n.defines={...n.defines||{},FACADE_DETAIL:""},n.needsUpdate=!0;return i}class xt{constructor(e=1024){this.n=0,this.ni=0,this.wall=null,this.occ=null,this._alloc(e,e*2)}_alloc(e,t){const i=(n,s,r)=>{const h=new s(r);return n&&h.set(n.subarray(0,Math.min(n.length,r))),h};this.pos=i(this.pos,Float32Array,e*3),this.nor=i(this.nor,Int8Array,e*3),this.fuv=i(this.fuv,Float32Array,e*2),this.info=i(this.info,Int16Array,e*4),this.tint=i(this.tint,Uint8Array,e*3),this.wu=i(this.wu,Float32Array,e),this.gy=i(this.gy,Int16Array,e*2),this.sk=i(this.sk,Uint8Array,e*2),this.idx=i(this.idx,Uint32Array,t),this.vcap=e,this.icap=t}v(e,t,i,n,s,r,h,l,c,d){this.n>=this.vcap&&this._alloc(this.vcap*2,this.icap);const o=this.n,a=this.pos,f=this.nor,u=this.fuv,w=this.info,x=this.tint;a[o*3]=e,a[o*3+1]=t,a[o*3+2]=i,f[o*3]=Math.round(n*127),f[o*3+1]=Math.round(s*127),f[o*3+2]=Math.round(r*127),u[o*2]=h,u[o*2+1]=l,w[o*4]=c[0],w[o*4+1]=c[1],w[o*4+2]=Math.round(c[2]*1e3),w[o*4+3]=c[3],x[o*3]=d[0],x[o*3+1]=d[1],x[o*3+2]=d[2];const m=this.wall;if(m){this.wu[o]=(m.u0+m.sg*((e-m.ax)*m.dx+(i-m.az)*m.dz))*m.k;const p=m.gy?m.gy(e,i):0;if(this.gy[o*2]=V(Math.round(p*20)+16384,1,32767),this.gy[o*2+1]=m.ao>-1e3?V(Math.round(m.ao*20)+16384,1,32767):0,m.sk){const v=V(((e-m.ax)*m.dx+(i-m.az)*m.dz)/m.L,0,1),M=m.sk;this.sk[o*2]=V(Math.round((M[0]+(M[2]-M[0])*v)*2),0,255),this.sk[o*2+1]=V(Math.round(M[1]+(M[3]-M[1])*v),1,255),this.hasSk=!0}else this.sk[o*2]=0,this.sk[o*2+1]=0}else this.wu[o]=0,this.gy[o*2]=0,this.gy[o*2+1]=0,this.sk[o*2]=0,this.sk[o*2+1]=0;return this.n++}tri(e,t,i){this.ni+3>this.icap&&this._alloc(this.vcap,this.icap*2);const n=this.pos,s=this.nor,r=n[e*3],h=n[e*3+1],l=n[e*3+2],c=n[t*3]-r,d=n[t*3+1]-h,o=n[t*3+2]-l,a=n[i*3]-r,f=n[i*3+1]-h,u=n[i*3+2]-l,w=d*u-o*f,x=o*a-c*u,m=c*f-d*a,p=this.idx;w*s[e*3]+x*s[e*3+1]+m*s[e*3+2]>=0?(p[this.ni++]=e,p[this.ni++]=t,p[this.ni++]=i):(p[this.ni++]=e,p[this.ni++]=i,p[this.ni++]=t)}quad(e,t,i,n){this.tri(e,t,i),this.tri(e,i,n)}q(e,t,i,n,s){const r=e.map((h,l)=>{const c=typeof s=="function"?s(h,l):s?s[l]:[0,0];return this.v(h[0],h[1],h[2],t[0],t[1],t[2],c[0],c[1],i,n)});this.quad(r[0],r[1],r[2],r[3])}poly(e,t,i,n,s){const r=e.map((h,l)=>{const c=typeof s=="function"?s(h,l):s?s[l]:[0,0];return this.v(h[0],h[1],h[2],t[0],t[1],t[2],c[0],c[1],i,n)});for(let h=1;h+1<r.length;h++)this.tri(r[0],r[h],r[h+1])}lift(e,t){if(!t)return;const i=this.pos;for(let n=e;n<this.n;n++)i[n*3+1]+=t}get tris(){return this.ni/3}pack(){const e=this.n;return{n:e,ni:this.ni,pos:this.pos.slice(0,e*3),nor:this.nor.slice(0,e*3),fuv:this.fuv.slice(0,e*2),info:this.info.slice(0,e*4),tint:this.tint.slice(0,e*3),wu:this.wu.slice(0,e),gy:this.gy.slice(0,e*2),sk:this.sk.slice(0,e*2),hasSk:!!this.hasSk,idx:this.idx.slice(0,this.ni)}}static from(e){return Object.assign(Object.create(xt.prototype),e,{wall:null,vcap:e.n,icap:e.ni})}geometry(){if(!this.n)return null;const e=new re,t=this.n,i=(n,s)=>n.length===s?n:n.slice(0,s);return e.setAttribute("position",new dt(i(this.pos,t*3),3)),e.setAttribute("normal",new dt(i(this.nor,t*3),3,!0)),e.setAttribute("aFuv",new dt(i(this.fuv,t*2),2)),e.setAttribute("aInfo",new dt(i(this.info,t*4),4,!1)),e.setAttribute("aTint",new dt(i(this.tint,t*3),3,!0)),e.setAttribute("aWu",new dt(i(this.wu,t),1)),e.setAttribute("aGy",new dt(i(this.gy,t*2),2,!1)),this.hasSk&&e.setAttribute("aSk",new dt(i(this.sk,t*2),2,!1)),e.setIndex(new dt(i(this.idx,this.ni),1)),e.computeBoundingSphere(),e.computeBoundingBox(),e}build(e,t="buildings"){const i=this.geometry();if(!i)return null;const n=new ce(i,e.facade);return n.customDepthMaterial=e.depth,this.occ&&this.occ.length&&(n.userData.occluders=new Float32Array(this.occ)),n.castShadow=!0,n.receiveShadow=!0,n.matrixAutoUpdate=!1,n.updateMatrix(),n.name=t,n}}const ue=P=>P.near.n||P.wins.n||P.deck?P.rel.n:0;class Mt extends xt{_alloc(e,t){const i=this.rl;super._alloc(e,t),this.rl=new Int16Array(e*4),i&&this.rl.set(i.subarray(0,Math.min(i.length,e*4)))}v(e,t,i,n,s,r,h,l,c,d){const o=super.v(e,t,i,n,s,r,h,l,c,d),a=this.rf,f=this.rl;if(a&&a.fd>0){const u=(e-a.ax)*a.ox+(i-a.az)*a.oz+.08;f[o*4]=Math.round(a.ox*u*100),f[o*4+1]=Math.round(a.oz*u*100),f[o*4+2]=Math.round(a.fd),f[o*4+3]=0}else f.fill(0,o*4,o*4+4);return o}geometry(){const e=super.geometry();return e&&e.setAttribute("aRl",new dt(this.rl.slice(0,this.n*4),4,!1)),e}static merge(e,t){const i=new Mt(e.n+t.n),n=e.n;i.ni=e.ni+t.ni,i._alloc(Math.max(e.n+t.n,1),Math.max(i.ni,1));for(const s of["pos","nor","fuv","info","tint","wu","gy","sk"]){const r=e[s].length/e.vcap;i[s].set(e[s].subarray(0,n*r)),i[s].set(t[s].subarray(0,t.n*r),n*r)}i.rl.set(t.rl.subarray(0,t.n*4),n*4),i.idx.set(e.idx.subarray(0,e.ni));for(let s=0;s<t.ni;s++)i.idx[e.ni+s]=t.idx[s]+n;return i.n=e.n+t.n,i.hasSk=e.hasSk||t.hasSk,i.occ=e.occ,i.shadowNi=e.ni,i}build(e,t){const i=super.build({facade:e.relief||e.facade,depth:e.reliefDepth||e.depth},t);if(i&&!this.shadowNi)i.castShadow=!1;else if(i&&this.shadowNi<this.ni){const n=i.geometry,s=this.shadowNi;i.onBeforeShadow=()=>{n.drawRange.count=s},i.onAfterShadow=()=>{n.drawRange.count=1/0}}return i}}class o0{constructor(e,t=2){let i=1/0,n=1/0,s=-1/0,r=-1/0;const h=e.filter(c=>c&&c.mh<.5);for(const c of h)for(const d of c.outer)i=Math.min(i,d[0]),s=Math.max(s,d[0]),n=Math.min(n,d[1]),r=Math.max(r,d[1]);h.length||(i=n=0,s=r=1);const l=this.R=new ye(i-2,n-2,s+2,r+2,t);l.data=new Int16Array(l.w*l.h).fill(-32768),this.B=24,this.cells=new Map,this.list=h,h.forEach((c,d)=>{c.top=c.base+c.h,l.fillPolygon([c.outer,...c.holes],Math.round(c.top*10),"max");const o=Kt(c.outer);c.bb=o;for(let a=Math.floor(o.minZ/this.B);a<=Math.floor(o.maxZ/this.B);a++)for(let f=Math.floor(o.minX/this.B);f<=Math.floor(o.maxX/this.B);f++){const u=f*65536+a;let w=this.cells.get(u);w||this.cells.set(u,w=[]),w.push(d)}})}top(e,t){const i=this.R.idx(e,t),n=i<0?-32768:this.R.data[i];return n===-32768?-1/0:n/10}exactTop(e,t){const i=this.cells.get(Math.floor(e/this.B)*65536+Math.floor(t/this.B));let n=-1/0;if(i)for(const s of i){const r=this.list[s],h=r.bb;r.top>n&&e>=h.minX&&e<=h.maxX&&t>=h.minZ&&t<=h.maxZ&&ae(e,t,r.outer,r.holes)&&(n=r.top)}return n}}class me{constructor(){this.n=0,this.cap=256,this.P=new Float32Array(1024),this.D=new Float32Array(1024),this.F=new Float32Array(1024),this.I=new Float32Array(1024),this.T=new Uint8Array(768)}add(e,t,i,n,s,r,h,l,c,d,o,a,f,u,w,x,m){if(this.n>=this.cap){const v=(M,g)=>{const A=new M.constructor(this.cap*2*g);return A.set(M),A};this.P=v(this.P,4),this.D=v(this.D,4),this.F=v(this.F,4),this.I=v(this.I,4),this.T=v(this.T,3),this.cap*=2}const p=this.n++;this.P.set([e,t,i,n],p*4),this.D.set([s,r,h,l],p*4),this.F.set([c,d,o,a],p*4),this.I.set([f,u,w,x],p*4),this.T.set(m,p*3)}lift(e,t){if(t)for(let i=e;i<this.n;i++)this.P[i*4+1]+=t}build(e,t){if(!this.n)return null;const i=new Pe;for(const a of["position","normal","aOff","aPart"])i.setAttribute(a,t.getAttribute(a));i.setIndex(t.getIndex());const n=this.n;i.setAttribute("iP",new Rt(this.P.slice(0,n*4),4)),i.setAttribute("iD",new Rt(this.D.slice(0,n*4),4)),i.setAttribute("iF",new Rt(this.F.slice(0,n*4),4)),i.setAttribute("iInfo",new Rt(this.I.slice(0,n*4),4)),i.setAttribute("iTint",new Rt(this.T.slice(0,n*3),3,!0)),i.instanceCount=n;let s=1/0,r=1/0,h=1/0,l=-1/0,c=-1/0,d=-1/0;for(let a=0;a<n;a++){const f=this.P[a*4],u=this.P[a*4+1],w=this.P[a*4+2],x=Math.max(this.D[a*4+2],this.D[a*4+3])+1;s=Math.min(s,f-x),l=Math.max(l,f+x),r=Math.min(r,u-1),c=Math.max(c,u+x),h=Math.min(h,w-x),d=Math.max(d,w+x)}i.boundingBox=new Le(new $t(s,r,h),new $t(l,c,d)),i.boundingSphere=i.boundingBox.getBoundingSphere(new Ne);const o=new ce(i,e.windows);return o.customDepthMaterial=e.winDepth,o.castShadow=!0,o.receiveShadow=!0,o.matrixAutoUpdate=!1,o.updateMatrix(),o.name="building-windows",o}}let Zt=null;function pe(){if(Zt)return Zt;const P=[],e=[],t=[],i=[],n=[],s=(c,d,o,a,f,u,w)=>(P.push(c,d,o),e.push(a[0],a[1],a[2]),t.push(f,u),i.push(w),P.length/3-1),r=(c,d,o,a,f)=>{const u=I=>[P[I*3]+t[I*2]*.3,P[I*3+1]+t[I*2+1]*.3,P[I*3+2]],w=u(c),x=u(d),m=u(o),p=x[0]-w[0],v=x[1]-w[1],M=x[2]-w[2],g=m[0]-w[0],A=m[1]-w[1],E=m[2]-w[2],D=v*E-M*A,y=M*g-p*E,N=p*A-v*g;D*f[0]+y*f[1]+N*f[2]>=0?n.push(c,o,d,c,a,o):n.push(c,d,o,c,o,a)};{const c=[0,0,1];r(s(0,0,-1,c,0,0,0),s(1,0,-1,c,0,0,0),s(1,1,-1,c,0,0,0),s(0,1,-1,c,0,0,0),c)}{const c=[1,0,0];r(s(0,0,0,c,0,0,1),s(0,0,-1,c,0,0,1),s(0,1,-1,c,0,0,1),s(0,1,0,c,0,0,1),c)}{const c=[-1,0,0];r(s(1,0,0,c,0,0,1),s(1,0,-1,c,0,0,1),s(1,1,-1,c,0,0,1),s(1,1,0,c,0,0,1),c)}{const c=[0,1,0];r(s(0,0,0,c,0,0,1),s(1,0,0,c,0,0,1),s(1,0,-1,c,0,0,1),s(0,0,-1,c,0,0,1),c)}{const c=[0,-1,0];r(s(0,1,0,c,0,0,1),s(1,1,0,c,0,0,1),s(1,1,-1,c,0,0,1),s(0,1,-1,c,0,0,1),c)}const h=(c,d,o,a,f,u,w,x)=>{const m=(v,M,g,A,E)=>s(v,c,A,E,M,g,w);let p;x.includes("t")&&(p=[0,1,0],r(m(0,-u,o,f,p),m(1,u,o,f,p),m(1,u,o,a,p),m(0,-u,o,a,p),p)),p=[0,0,1],r(m(0,-u,d,f,p),m(1,u,d,f,p),m(1,u,o,f,p),m(0,-u,o,f,p),p),x.includes("b")&&(p=[0,-1,0],r(m(0,-u,d,f,p),m(1,u,d,f,p),m(1,u,d,a,p),m(0,-u,d,a,p),p))};h(0,-.1,.025,-.05,.075,.07,2,"tb"),h(1,0,.2,0,.055,.06,3,"b");const l=new re;return l.setAttribute("position",new Wt(P,3)),l.setAttribute("normal",new Wt(e,3)),l.setAttribute("aOff",new Wt(t,2)),l.setAttribute("aPart",new Wt(i,1)),l.setIndex(n),Zt=l,l}const ve=20,xe=(P,e,t)=>new kt().setRGB(P,e,t,fe);function Gt(P){return[V(Math.round(P.r*255),0,255),V(Math.round(P.g*255),0,255),V(Math.round(P.b*255),0,255)]}const n0=(P,e,t)=>Gt(xe(P,e,t)),K=(P,e)=>P[Math.min(P.length-1,Math.floor(e*P.length))];function se(P){if(!P||typeof P!="string")return null;const e=P.trim().toLowerCase().replace(/\s+/g,"");if(/^#([0-9a-f]{3}|[0-9a-f]{6})$/.test(e)||kt.NAMES&&e in kt.NAMES)try{const t=new kt;return t.setStyle(e,fe),t}catch{return null}return null}const Y={brickRed:[[1,.96,.94],[.92,.86,.82],[1,.9,.86],[.86,.8,.76],[1,1,1]],brickPaint:[[.97,.96,.92],[.92,.88,.8],[.78,.8,.8],[.66,.7,.62],[.93,.85,.72],[.74,.62,.55],[.58,.6,.63]],stone:[[.98,.93,.84],[.93,.88,.78],[.86,.82,.74],[1,.97,.9],[.8,.77,.72],[.94,.88,.82]],concrete:[[.86,.86,.84],[.76,.76,.75],[.66,.66,.66],[.92,.91,.88],[.8,.78,.74]],stucco:[[1,.96,.88],[.97,.9,.78],[.9,.93,.95],[1,.92,.84],[.92,.96,.9],[1,1,.98],[.96,.85,.72],[.98,.86,.8]],victorian:[[.62,.74,.86],[.96,.88,.62],[.72,.84,.72],[.96,.78,.76],[.98,.97,.94],[.78,.78,.8],[.6,.66,.58],[.86,.7,.86],[.95,.83,.62]],white:[[.98,.98,.97],[.93,.93,.91],[.86,.87,.88],[.95,.92,.86]],roof:[[.5,.5,.5],[.38,.38,.39],[.62,.61,.58],[.3,.3,.32],[.88,.88,.86],[.72,.72,.7]],pitched:[[.86,.86,.88],[1,.62,.48],[.62,.62,.66],[.9,.78,.66]],glass:[[.56,.7,.84],[.55,.76,.72],[.46,.48,.52],[.66,.58,.48],[.74,.8,.86],[.5,.62,.74]],sign:[[.62,.1,.08],[.1,.22,.48],[.82,.62,.12],[.08,.36,.2],[.9,.9,.86],[.06,.06,.07],[.42,.12,.34],[.86,.32,.08]],awning:[[.55,.1,.1],[.08,.26,.18],[.12,.18,.36],[.08,.08,.09],[.66,.5,.2],[.8,.78,.72],[.42,.08,.2]]},C=(P,e=1)=>Gt(xe(P[0]*e,P[1]*e,P[2]*e)),_e=C([.62,.61,.58]),Oe=.05,We=[[.8,.8,.82],[.08,.08,.09],[.52,.53,.55],[.5,.07,.06],[.1,.18,.38],[.92,.92,.9],[.24,.26,.29]],bt=1,yt=2,It=4,oe=8;function Be(P,e,t){const i=t();return P.curtain?i<.5?"fins":i<.82?"shades":null:P.cat==="office"?P.win===$.RIBBON?"ribbon":P.win===$.VERTICAL||P.win===$.OFFICE_MODERN&&i<.6?"eggcrate":"precast":P.cat==="res"?e>9&&(P.balconies||i<.55)?"balcony":"bands":P.cat==="masonry"?P.pbr===F.STUCCO_A||P.pbr===F.STUCCO_B?"bands":"piers":P.cat==="industrial"?"columns":null}const Ht={oldProb:()=>.4,victorianProb:()=>.3,namedRe:/building|hotel|bank|exchange|hall|church|theat|temple|club|lodge|house|cathedral|mission/i};function a0(P,e,t,i,n,s=Ht){return ge(P,e,t,i,n,{...Ht,...s||{}})}function ge(P,e,t,i,n,s=Ht){const r=s.storeProb||{},h=P.t||"yes",l=(P.m||"").toLowerCase(),c=String(P.n||""),d=i(),o=i(),a=i(),f=/^(apartments|residential|house|detached|terrace|dormitory|hostel|semidetached_house)$/.test(h),u=/^(office|commercial|hotel|government|bank|mixed_use|university|public|data_center)$/.test(h),w=/^(industrial|warehouse|service|garage|garages|shed|hangar|storage_tank|manufacture|transportation|train_station)$/.test(h),x=r.anyType&&!/^(garage|garages|shed|roof|carport|parking|industrial|warehouse)$/.test(h)||/^(commercial|retail|mixed_use|yes|hotel|apartments|office)$/.test(h),m={cat:"modern",win:$.PUNCHED,store:!1,pbr:F.CONCRETE_PANEL,tint:C([.85,.85,.83]),trimPbr:F.STUCCO_B,trimTint:C([.9,.88,.84]),basePbr:-1,baseTint:null,roofPbr:F.ROOF_TAR,roofTint:C(K(Y.roof,i())),bayW:3.2,floorH:3.6,prewar:!1,curtain:!1,glassVariant:0,glassTint:null,sill:!0,lintel:!1,depth:.14,cornice:!1,courses:0,fireEscape:!1,balconies:!1,bays:!1,water:!1},p=n?s.oldProb(n.xb,n.zb):.4,v=s.namedRe.test(c),M=e<95&&!/glass|mirror/.test(l)&&(a<p||v&&e<70&&a<.85);if(P.water)Object.assign(m,{cat:"industrial",win:-1,pbr:F.METAL,tint:C([.8,.8,.8]),floorH:6,sill:!1});else if(/glass|mirror/.test(l)||!M&&(e>=60&&d<.6||e>=28&&u&&d<.35||e>=28&&d<.12))Object.assign(m,{cat:"glass",curtain:!0,win:-1,bayW:1.5,floorH:3.9,glassVariant:Math.floor(o*4),glassTint:C(K(Y.glass,i()))});else if(h==="parking")Object.assign(m,{cat:"garage",win:$.GARAGE,pbr:F.CONCRETE_ROUGH,tint:C(K(Y.concrete,o)),floorH:3.1,sill:!1,depth:.5});else if(h==="roof"||h==="carport"||h==="bridge"||h==="pavilion"||h==="tent")Object.assign(m,{cat:"shed",win:-1,pbr:F.METAL,tint:C([.82,.82,.8]),sill:!1});else if(w&&!/brick/.test(l)){const D=o<.4;Object.assign(m,{cat:"industrial",win:$.INDUSTRIAL,pbr:D?F.METAL:o<.75?F.CONCRETE_ROUGH:F.BRICK_RED,tint:C(K(Y.concrete,a)),floorH:4.5,bayW:4})}else if(M||/brick|stone|sandstone|granite|marble|limestone/.test(l))if(m.prewar=!0,m.cornice=e>7,m.courses=e>14?1:0,m.lintel=!0,m.depth=.26,m.floorH=3.7,e<=16.5&&(f||h==="house"||h==="yes"&&t<320)&&d<(n?s.victorianProb(n.xb,n.zb):.3))Object.assign(m,{cat:"victorian",win:$.VICTORIAN,pbr:F.WOOD_SIDING,tint:C(K(Y.victorian,o)),trimPbr:F.PLAIN,trimTint:C([.96,.95,.92]),bayW:2.3,floorH:3.3,depth:.16,bays:!0,courses:0});else if(/brick/.test(l)||d<.42){const y=i();Object.assign(m,{cat:"masonry",pbr:y<.6?F.BRICK_RED:y<.78?F.BRICK_DARK:F.BRICK_PAINTED,win:w?$.INDUSTRIAL:K([$.PUNCHED,$.PAIR,$.PUNCHED,$.SMALL,$.CLASSIC],o),trimPbr:F.CONCRETE_PANEL,trimTint:C(K(Y.stone,a)),floorH:3.5,bayW:w?4:3}),m.tint=m.pbr===F.BRICK_PAINTED?C(K(Y.brickPaint,i())):C(K(Y.brickRed,i())),m.fireEscape=e>=11&&e<=46&&i()<.75}else d<.78?Object.assign(m,{cat:"masonry",pbr:i()<.55?F.CONCRETE_PANEL:F.GRANITE,tint:C(K(Y.stone,o)),win:K([$.CLASSIC,$.PUNCHED,$.CLASSIC,$.PAIR],i()),trimPbr:F.CONCRETE_PANEL,trimTint:C(K(Y.stone,a),1.05),basePbr:F.GRANITE,baseTint:C([.55,.52,.5]),courses:e>20?2:1}):Object.assign(m,{cat:"masonry",pbr:i()<.5?F.STUCCO_A:F.STUCCO_B,tint:C(K(Y.stucco,o)),win:K([$.PAIR,$.SMALL,$.PUNCHED],i()),trimTint:C([.96,.95,.92]),floorH:3.3});else if(f||e<60&&d<.3){const D=i()<.7;Object.assign(m,D?{cat:"res",win:$.MODERN_RES,pbr:i()<.5?F.STUCCO_B:F.CONCRETE_PANEL,tint:C(K(Y.white,o)),floorH:3.1,bayW:3.4,balconies:e>9&&i()<.55,sill:!1,depth:.12}:{cat:"res",win:K([$.PAIR,$.SMALL],o),pbr:i()<.5?F.STUCCO_A:F.BRICK_PAINTED,tint:C(K(Y.stucco,a)),floorH:3,bayW:3.2,depth:.16})}else{const D=i();Object.assign(m,{cat:"office",pbr:D<.5?F.CONCRETE_PANEL:D<.8?F.CONCRETE_ROUGH:F.GRANITE,tint:C(K(Y.concrete,o)),win:K([$.RIBBON,$.OFFICE_MODERN,$.VERTICAL,$.PUNCHED,$.OFFICE_MODERN],a),floorH:3.8,depth:.14,sill:!1}),m.win===$.VERTICAL&&(m.depth=.32)}m.store=x&&e>3.6&&!P.mh&&!P.water&&!m.curtain&&m.cat!=="garage"&&m.cat!=="shed"&&m.cat!=="industrial"&&(m.prewar||m.cat==="office"||m.cat==="res"?i()<(m.prewar?r.prewar??.85:r.other??.55):!1),m.curtain&&(m.store=e>20&&i()<(r.curtain??.4)),P.lv>0&&e/P.lv>2.6&&e/P.lv<6&&(m.floorH=e/P.lv);const g=se(P.c);if(g&&!m.curtain){const D=new kt().setRGB(m.tint[0]/255,m.tint[1]/255,m.tint[2]/255).lerp(g,.6);m.tint=Gt(D)}const A=se(P.rc);A?m.roofTint=Gt(A):(m.cat==="res"||m.curtain)&&(m.roofTint=C(K([[.88,.88,.86],[.5,.5,.5],[.66,.66,.64]],i())));const E=.93+i()*.12;return m.tint=m.tint.map(D=>V(Math.round(D*E),0,255)),m}class qe{constructor(e,t={}){if(this.region=e,this.style={...Ht,...t.style||{}},this.groundAt=t.groundAt||null,this.lowered=t.lowered||null,this.streetAt=t.streetAt||null,this.offset=t.offset||{x:0,z:0},this.foundation=this.groundAt?1:0,[this.bnx,this.bnz]=t.baseGrid||[2,2],[this.dnx,this.dnz]=t.detailGrid||[4,4],this.lodDist=t.lodDist||700,this.maxWindows=t.maxWindows??7e4,this.detailFloors=t.detailFloors??6,this.nearDetail=t.nearDetail!==!1,this.heights=t.heights||null,this.roofKit=t.roofKit||null,this.base=[],this.cells=[],t.grid!==!1)for(let i=0;i<this.bnx*this.bnz+4;i++)this.base.push(new xt(4096));if(t.grid!==!1)for(let i=0;i<this.dnz;i++)for(let n=0;n<this.dnx;n++)this.cells.push({near:new xt(2048),far:new xt(1024),wins:new me,rel:new Mt(1024),cx:e.minX+(n+.5)*(e.maxX-e.minX)/this.dnx,cz:e.minZ+(i+.5)*(e.maxZ-e.minZ)/this.dnz});this.colliders=[],this.count=0,this.skipped=0,this.detailed=0,this.windowCount=0,this.samples=[],this._v2=i=>new Ae(i[0],i[1])}inRegion(e,t){const i=this.region;return e>=i.minX&&e<=i.maxX&&t>=i.minZ&&t<=i.maxZ}baseIndex(e,t){const i=this.region;if(this.inRegion(e,t)){const l=V(Math.floor((e-i.minX)/(i.maxX-i.minX)*this.bnx),0,this.bnx-1);return V(Math.floor((t-i.minZ)/(i.maxZ-i.minZ)*this.bnz),0,this.bnz-1)*this.bnx+l}const n=(i.minX+i.maxX)/2,s=(i.minZ+i.maxZ)/2,r=e-n,h=t-s;return this.bnx*this.bnz+(Math.abs(r)>Math.abs(h)?r>0?0:1:h>0?2:3)}cellIndex(e,t){const i=this.region,n=V(Math.floor((e-i.minX)/(i.maxX-i.minX)*this.dnx),0,this.dnx-1);return V(Math.floor((t-i.minZ)/(i.maxZ-i.minZ)*this.dnz),0,this.dnz-1)*this.dnx+n}cellCentre(e){const t=this.region,i=e%this.dnx,n=Math.floor(e/this.dnx);return[t.minX+(i+.5)*(t.maxX-t.minX)/this.dnx,t.minZ+(n+.5)*(t.maxZ-t.minZ)/this.dnz]}baseFor(e,t){const i=this.region;if(this.inRegion(e,t)){const c=V(Math.floor((e-i.minX)/(i.maxX-i.minX)*this.bnx),0,this.bnx-1),d=V(Math.floor((t-i.minZ)/(i.maxZ-i.minZ)*this.bnz),0,this.bnz-1);return this.base[d*this.bnx+c]}const n=(i.minX+i.maxX)/2,s=(i.minZ+i.maxZ)/2,r=e-n,h=t-s,l=Math.abs(r)>Math.abs(h)?r>0?0:1:h>0?2:3;return this.base[this.bnx*this.bnz+l]}cellFor(e,t){const i=this.region,n=V(Math.floor((e-i.minX)/(i.maxX-i.minX)*this.dnx),0,this.dnx-1),s=V(Math.floor((t-i.minZ)/(i.maxZ-i.minZ)*this.dnz),0,this.dnz-1);return this.cells[s*this.dnx+n]}isStreet(e,t){return this.streetAt?!!this.streetAt(e,t):!0}footprint(e){if(e._lm)return null;const t=Jt(e.p);if(!t)return null;let i=Number(e.h);(!isFinite(i)||i<=0)&&(i=10),i=V(i,2.5,600);let n=Number(e.mh)||0;n=V(n,0,i-1);const s=At(t)>0?t:t.slice().reverse(),r=(e.hl||[]).map(d=>Jt(d)).filter(d=>d&&Math.abs(At(d))>2).map(d=>At(d)<0?d:d.slice().reverse()),h=Math.abs(At(s))-r.reduce((d,o)=>d+Math.abs(At(o)),0);if(h<3)return null;const l=Ot(s);n>0&&this.lowered&&this.lowered(l[0],l[1])&&(n=Oe);let c=0;if(this.groundAt){c=1/0;for(let d=0;d<s.length;d++){const o=s[d],a=s[(d+1)%s.length],f=Math.max(1,Math.ceil(Math.hypot(a[0]-o[0],a[1]-o[1])/2.5));for(let u=0;u<f;u++)c=Math.min(c,this.groundAt(o[0]+(a[0]-o[0])*u/f,o[1]+(a[1]-o[1])*u/f))}Number.isFinite(c)||(c=0)}return{outer:s,holes:r,h:i,mh:n,area:h,c:l,base:c}}add(e,t,i=null){if(this.lastDetailed=!1,e._lm)return!1;const n=i||this.footprint(e);if(!n)return this.skipped++,!1;const{outer:s,holes:r,h,mh:l,area:c,c:d,base:o}=n,a=ge(e,h,c,t,{xb:d[0]+this.offset.x,zb:d[1]+this.offset.z},this.style),f=t(),u=this.baseFor(d[0],d[1]),w=this.style.massing===!0,x=w?te(f*4294967296>>>0^2654435769):null;w&&!a.curtain&&a.cat!=="garage"&&h>5&&/parking|\bdeck\b|\bgarage\b/i.test(String(e.n||""))&&!/^(house|apartments|residential|dormitory)$/.test(e.t||"")&&Object.assign(a,{cat:"garage",win:$.GARAGE,pbr:F.CONCRETE_ROUGH,tint:C(K(Y.concrete,x())),floorH:3.1,sill:!1,depth:.5,store:!1,prewar:!1,cornice:!1,courses:0,fireEscape:!1,balconies:!1,bays:!1});const m=w&&!e.lod&&l<.5&&h<14&&c<400&&(a.cat==="victorian"||(a.cat==="res"||a.cat==="masonry")&&a.win!==$.MODERN_RES&&/^(house|detached|terrace|semidetached_house|residential|bungalow)$/.test(e.t||"")),p=Math.max(1,Math.round(h/a.floorH)),v=h/p,M=Math.floor(f*4);let g=(e.r||(m&&h>=4.5&&s.length<=8?s.length===4&&x()<.35?"hipped":"gabled":"")).toLowerCase(),A=0;const E=ne(s),D=Xe(s);if(g&&g!=="flat"){if(/^(pyramidal|cone|dome|onion|round)$/.test(g)){const B=h-l>2.2*Math.sqrt(c);A=Number(e.rh)>0?Number(e.rh):B?(h-l)*.85:V(.45*Math.sqrt(c),1.5,(h-l)*.6),(!Ze(s,d)||r.length)&&(g="",A=0)}else/^(gabled|hipped|half-hipped|gambrel|mansard|saltbox|quadruple_saltbox|side_hipped)$/.test(g)&&E&&!r.length?A=Number(e.rh)>0?Number(e.rh):V(.32*D,1.2,7):g==="skillion"&&!r.length?A=Number(e.rh)>0?Number(e.rh):V(.15*D,.8,3):g="";A=Math.min(A,(h-l)*.9),m&&!e.r&&(A=Math.min(A,h-3,4))}else g="";const y=h-A;let N=s,I=null;if(g&&/^(gabled|half-hipped|gambrel|saltbox|side_hipped)$/.test(g)||g&&/^(hipped|mansard|quadruple_saltbox)$/.test(g)&&s.length!==4){const B=Pt(s),Z=-B[1],Q=B[0];let J=0;for(const ot of s)J=Math.max(J,Math.abs((ot[0]-d[0])*Z+(ot[1]-d[1])*Q));J<.5?g="":(N=je(s,d,Z,Q),I=(ot,at)=>y+A*(1-Math.abs((ot-d[0])*Z+(at-d[1])*Q)/J),g="gabled")}else if(g==="skillion"){const B=Pt(s),Z=-B[1],Q=B[0];let J=1/0,ot=-1/0;for(const at of s){const tt=(at[0]-d[0])*Z+(at[1]-d[1])*Q;J=Math.min(J,tt),ot=Math.max(ot,tt)}ot-J<.5?g="":I=(at,tt)=>y+A*(((at-d[0])*Z+(tt-d[1])*Q-J)/(ot-J))}g||(A=0);const b=g?y:h,L=w&&!e.lod&&!g&&l<.5,z=!g&&h-l>7&&c>60&&e.t!=="roof"&&a.cat!=="shed"?(w?a.curtain&&h>=60?V(h*.035,3,9):V(.9+h*.006,1,2.2):V(.6+h*.004,.7,1.6))*(e.lod?.8:1):0,T=!e.lod&&this.inRegion(d[0],d[1])?this.cellFor(d[0],d[1]):null;let R=!1;const k={est:0},S=w&&T&&l<.5,j=S&&a.cat==="garage"&&!g&&p>=2,_=S&&!g?Be(a,h,x):null;if(T&&!a.curtain&&a.win>=0&&!g&&!j){let B=0;const Z=Dt[a.win].length;for(let Q=0;Q<s.length;Q++){const J=s[Q],ot=s[(Q+1)%s.length],at=Math.hypot(ot[0]-J[0],ot[1]-J[1]),tt=at>=2.5?Bt(J,ot,!0):null;tt&&this.isStreet(tt.mx+tt.ox*4.5,tt.mz+tt.oz*4.5)&&(B+=Math.max(1,Math.round(at/a.bayW))*Z*Math.max(1,Math.min(this.detailFloors,Math.round(b/v))-Math.ceil(l/v)))}R=B<=2600&&this.windowCount+B<=this.maxWindows,R&&(this.windowCount+=B,k.est=B)}const q={B:u.n,near:T?T.near.n:0,far:T?T.far.n:0,wins:T?T.wins.n:0,rel:T?T.rel.n:0},H={b:e,st:a,h,mh:l,fh:v,floors:p,u0:M,seed:f,base:o,rnd:t,rm:x,flatTop:b,wallTop:y,parapet:z,B:u,cell:T,detailed:R,outer:s,holes:r,area:c,c:d},G=[],U=l>0?l:-this.foundation,et=V(.35+h*.008,.4,1.1),it=!e.lod&&!a.curtain&&a.cornice&&!g?o+b-.25-et*.9:-1e4,rt=o+Dt[$.STOREFRONT][0][3]*v+.14;let st=L&&a.curtain&&h>20&&c>250&&E&&s.length<=12?V(v*1.3,4.5,6.5):0;const nt=st?qt(s,1.8):null;nt||(st=0);const ct=L&&a.curtain&&h>=30&&z>0?v*1.1:0,ft=w&&!e.lod?this.heights:null;j&&(H.deckD=V(D/2-1,1.2,8),H.deckRing=qt(s,H.deckD));const gt=(B,Z)=>{let Q=0;for(let tt=0;tt<B.length;tt++)Q+=Math.hypot(B[(tt+1)%B.length][0]-B[tt][0],B[(tt+1)%B.length][1]-B[tt][1]);const J=(be[a.curtain?F.PLAIN:a.pbr]||{}).size||2,ot=Q>J?Math.max(1,Math.round(Q/J))*J/Q:1;let at=0;for(let tt=0;tt<B.length;tt++){const Lt=B[tt],Nt=B[(tt+1)%B.length],X=Bt(Lt,Nt,Z);if(!X)continue;X.wall={u0:Z?at:-at,sg:Z?1:-1,k:ot,ax:X.ax,az:X.az,dx:X.dx,dz:X.dz,L:X.L,gy:this.groundAt,ao:it},at+=X.L;const mt=I&&Z?I(Lt[0],Lt[1]):b,pt=I&&Z?I(Nt[0],Nt[1]):b,zt=Z&&!e.lod&&X.L>3&&this.isStreet(X.mx+X.ox*4.5,X.mz+X.oz*4.5),Ft={f:X,street:zt,ya:mt,yb:pt,isOuter:Z,y0:U};if(Z&&G.push(Ft),Z&&u.occ&&u.occ.push(Lt[0],Lt[1],Nt[0],Nt[1],o+U,o+Math.min(mt,pt)),ft){if(Z&&!zt&&l<.5){let lt=1/0;for(const Qt of[.2,.5,.8])lt=Math.min(lt,ft.exactTop(X.ax+X.dx*X.L*Qt+X.ox*.6,X.az+X.dz*X.L*Qt+X.oz*.6)-o);if(lt>=Math.max(mt,pt)+z-.05){Ft.hidden=!0;continue}lt>U+1&&(Ft.y0=lt)}X.wall.sk=this.skyAt(X,ft)}const Et=Ft.y0,St=a.store&&zt&&l<.5?$.STOREFRONT:-1;X.wallLo=St>=0?{...X.wall,ao:rt}:X.wall;const Yt=X.L>=.6*a.bayW?Math.max(1,Math.round(X.L/a.bayW)):X.L/a.bayW,ht=X.L/Yt,Tt={gl:this.groundAt&&Z&&l<.5&&!e.lod?lt=>this.groundAt(X.ax+X.dx*lt,X.az+X.dz*lt)-o:null,split:St>=0?v:null,pInfo:[-1,-1,f,W(a.pbr,O.WALLONLY)],pTint:a.tint};if(a.curtain){Tt.pInfo=[-1,-1,f,W(F.GRANITE,O.PLAIN)],Tt.pTint=C([.5,.49,.48]);const lt=Z&&ct?b-ct:1/0;this.wallPieces(u,X,Math.max(Et,Z&&st?st:U),Math.min(lt,mt+(Z?z:0)),Math.min(lt,pt+(Z?z:0)),M,ht,v,[a.glassVariant,-1,f,W(F.PLAIN,O.CURTAIN)],a.glassTint,Tt),lt<1/0&&this.shellWall(u,X,lt,b+z,b+z,M,ht,v,[a.glassVariant,1,f,W(F.PLAIN,O.CURTAIN)],a.glassTint);continue}const _t=[a.win,St,f,W(a.pbr,a.win>=0?O.WALL:O.PLAIN)];j&&Z&&X.L>=4?(this.shellWall(T.far,X,Et,mt,pt,M,ht,v,_t,a.tint),this.nearDetail&&this.deck(H,X,Et,tt),z>0&&this.shellWall(u,X,b,b+z,b+z,M,ht,v,[-1,-1,f,W(a.pbr,O.WALLONLY)],a.tint)):R&&X.L>=2.5&&zt?(this.shellWall(T.far,X,U,mt,pt,M,ht,v,_t,a.tint),this.nearDetail&&this.detailWall(H,X,U,b,Yt,ht,St),Z&&z>0&&this.shellWall(u,X,b,b+z,b+z,M,ht,v,[-1,-1,f,W(a.pbr,O.WALLONLY)],a.tint)):w&&zt?(this.wallPieces(u,X,Et,mt,pt,M,ht,v,_t,a.tint,Tt),Z&&z>0&&this.shellWall(u,X,b,b+z,b+z,M,ht,v,[-1,-1,f,W(a.pbr,O.WALLONLY)],a.tint)):this.wallPieces(u,X,w?Et:U,mt+(Z?z:0),pt+(Z?z:0),M,ht,v,_t,a.tint,Tt)}};gt(N,!0);for(const B of r)gt(B,!1);const wt=[-1,-1,f,W(a.trimPbr,O.PLAIN)],we=[-1,-1,f,W(a.roofPbr,O.PLAIN)];if(z>0?this.parapet(u,s,b,z,[-1,-1,f,W(a.pbr,O.WALLONLY)],a.tint,wt,a.trimTint,!e.lod,w):!g&&!e.lod&&a.cat!=="shed"&&h>4&&this.ledge(u,s,b-.35,.35,.18,wt,a.trimTint),!e.lod&&!a.curtain){if(a.cornice&&!g){const B=V(.35+h*.008,.4,1.1);this.cornice(u,s,b-.25-B*.9,B,B*.9,wt,a.trimTint)}if(a.courses>0&&p>=3){const B=a.courses>=2?Math.max(3,Math.round(p/4)):p>6?Math.round(p/2):99;for(let Z=1;Z<p-1;Z++){if(Z!==1&&Z%B!==0)continue;const Q=Z*v-.08;Q<l+1||this.ledge(u,s,Q,.26,.09,wt,a.trimTint)}}}L&&this.massing(H,u,G,U,st,nt,wt),_&&this.nearDetail&&this.relief(H,T.rel,G,_,st),m&&this.house(H,u,S&&this.nearDetail?T.rel:null,G,g,y,A,I);const Vt=S&&!!(_||j||m||L);if(Vt&&(T.keep=!0),!g)this.flatPolygon(u,s,r,b,we,a.roofTint,!0);else if(g==="gabled"||g==="skillion"){const B=e.lod?0:.35,Z=B?vt(N,B):N,Q=g==="gabled"?Ke(Z,d,Pt(s)):[Z];for(const J of Q)this.heightPolygon(u,J,I,[-1,-1,f,W(F.ROOF_SLATE,O.PLAIN)],C(K(Y.pitched,t())));B&&this.eaves(u,N,Z,J=>I(J[0],J[1]),f,a)}else if(/^(hipped|mansard|quadruple_saltbox)$/.test(g)&&s.length===4)this.hipRoof(u,s,y,A,[-1,-1,f,W(F.ROOF_SLATE,O.PLAIN)],C(K(Y.pitched,t())),e.lod?0:.35,f,a);else{const B=g==="dome"||g==="round"||g==="onion"?[[1,0],[.92,.38],[.71,.71],[.38,.92],[0,1]]:[[1,0],[0,1]],Z=g==="pyramidal"&&h>60;this.taperRoof(u,s,d,y,A,B,Z?[-1,-1,f,W(a.pbr,O.PLAIN)]:[-1,-1,f,W(F.ROOF_SLATE,O.PLAIN)],Z?a.tint:C(K(Y.pitched,t())))}if(l>0&&this.flatPolygon(u,s,r,l,[-1,-1,f,W(F.CONCRETE_ROUGH,O.PLAIN)],_e,!1),!e.lod){!g&&h>6&&c>60&&e.t!=="roof"&&a.cat!=="shed"&&this.rooftop(H,u,s,r,b,c,h,t,f,a);for(const B of G){const Z=this.groundAt?Q=>this.groundAt(B.f.ax+B.f.dx*Q,B.f.az+B.f.dz*Q)-o:()=>0;B.street&&a.store&&!st&&l<.5&&p>=1&&B.f.L>=4&&this.storefront(this.style.storeDressing===!1?this._nullSink||(this._nullSink=new ut):u,B.f,a,v,t,f,M,Z),a.bays&&B.street&&B.f.L>=4.5&&B.f.L<=16&&p>=2&&t()<.85&&this.bayWindow(u,B.f,a,v,p,b,f,Z)}if(this.nearDetail&&R&&a.fireEscape&&p>=3){const B=G.filter(Z=>Z.street&&Z.f.L>=3*a.bayW);B.length&&this.fireEscape(T.near,K(B,t()).f,a,v,p,b,t,o)}if(this.nearDetail&&R&&a.balconies&&p>=3&&_!=="balcony")for(const B of G)B.street&&B.f.L>=6&&this.balconies(T.near,B.f,a,v,p,b,t,f)}return o&&(u.lift(q.B,o),T&&(T.near.lift(q.near,o),T.far.lift(q.far,o),T.wins.lift(q.wins,o),T.rel.lift(q.rel,o))),R&&(this.detailed++,this.windowCount+=T.wins.n-q.wins-k.est),this.colliders.push([s,r,l,h,o]),!e.lod&&this.samples.length<6e3&&this.samples.push({x:+d[0].toFixed(1),z:+d[1].toFixed(1),y:+o.toFixed(1),h,cat:a.cat,pbr:a.pbr,win:a.win,detailed:R,fire:!!(R&&a.fireEscape),store:a.store,n:e.n||"",ft:_||""}),this.count++,this.lastDetailed=R||Vt,!0}shellWall(e,t,i,n,s,r,h,l,c,d,o=t.wall){const a=t.L/h,f=(v,M)=>[t.ax+t.dx*v,M,t.az+t.dz*v],u=[t.ox,0,t.oz];e.wall=o||null;const w=e.v(...f(0,i),...u,r+t.uDir0*a,i/l,c,d),x=e.v(...f(t.L,i),...u,r+t.uDir1*a,i/l,c,d),m=e.v(...f(t.L,s),...u,r+t.uDir1*a,s/l,c,d),p=e.v(...f(0,n),...u,r+t.uDir0*a,n/l,c,d);e.wall=null,e.quad(w,x,m,p)}wallPieces(e,t,i,n,s,r,h,l,c,d,o){const a=t.L;let f=null;if(o.gl&&i<0){const m=Math.max(1,Math.ceil(a/5));let p=!1;f=[];for(let v=0;v<m;v++){const M=a*v/m,g=a*(v+1)/m,A=Math.max(o.gl(M),o.gl(g),o.gl((M+g)/2));f.push([M,g,A>.12?A+.4:0]),A>.12&&(p=!0)}p||(f=null)}if(!f&&o.split==null){this.shellWall(e,t,i,n,s,r,h,l,c,d);return}f||(f=[[0,a,0]]);const u=[t.ox,0,t.oz],w=m=>r+(t.uDir0*(a-m)+t.uDir1*m)/h,x=(m,p,v,M,g,A,E,D)=>{if(Math.min(M,g)-v<.02)return;e.wall=D||null;const y=(z,T)=>[t.ax+t.dx*z,T,t.az+t.dz*z],N=e.v(...y(m,v),...u,w(m),v/l,A,E),I=e.v(...y(p,v),...u,w(p),v/l,A,E),b=e.v(...y(p,g),...u,w(p),g/l,A,E),L=e.v(...y(m,M),...u,w(m),M/l,A,E);e.wall=null,e.quad(N,I,b,L)};for(const[m,p,v]of f){const M=n+(s-n)*m/a,g=n+(s-n)*p/a;let A=i;if(v>i+.05){const D=Math.min(v,M,g);x(m,p,i,D,D,o.pInfo,o.pTint,t.wallLo||t.wall),A=D}const E=o.split;E!=null&&E>A+.05&&E<Math.min(M,g)-.05?(x(m,p,A,E,E,c,d,t.wallLo||t.wall),x(m,p,E,M,g,c,d,t.wall)):x(m,p,A,M,g,c,d,E!=null&&A<E&&t.wallLo||t.wall)}}detailWall(e,t,i,n,s,r,h){const{st:l,fh:c,floors:d,mh:o,u0:a,seed:f,base:u,cell:w}=e,x=w.near,m=w.wins,p=t.L,v=l.win,M=Dt[v],g=M[0][0]<=.001&&M[0][1]>=.999,A=M[0][2]<=.001&&M[0][3]>=.999,E=this.groundAt?_=>this.groundAt(t.ax+t.dx*_,t.az+t.dz*_)-u:()=>0,D=[],y=Math.max(0,Math.ceil((o-.01)/c)),N=Math.min(d,Math.floor((n+.01)/c),this.detailFloors)-1,I=Math.min(n,(N+1)*c),b=W(l.trimPbr,O.WALLONLY),L=_=>(l.sill?2:0)|(l.lintel?1:0),z=(_,q,H,G,U,et,it)=>{if(q-_<.3||G-H<.3||Math.max(E(_),E(q),E((_+q)/2))+.25>H)return;D.push([_,q,H,G]);const st=a+(t.uDir0*(p-_)+t.uDir1*_)/r,nt=a+(t.uDir0*(p-q)+t.uDir1*q)/r,ct=t.uDir1?_:q,ft=Math.min(st,nt),gt=t.uDir1?t.dx:-t.dx,wt=t.uDir1?t.dz:-t.dz;m.add(t.ax+t.dx*ct,H,t.az+t.dz*ct,et,gt,wt,q-_,G-H,ft,H/c,(q-_)/r,(G-H)/c,U,it,f,b,l.trimTint)};for(let _=y;_<=N;_++){const q=_*c;if(_===0&&h>=0){const G=Dt[$.STOREFRONT][0];for(let U=0;U<Math.round(s);U++)z(U*r+G[0]*r+.12,U*r+G[1]*r-.12,q+G[2]*c,q+G[3]*c,$.STOREFRONT,.32,0);continue}if(A){if(_!==Math.max(y,h>=0?1:0))continue;const G=q+.4,U=(N+1)*c-.15;for(let et=0;et<Math.round(s);et++)z(et*r+M[0][0]*r,et*r+M[0][1]*r,G,U,v,l.depth,2);continue}for(const G of M){if(g){z(.25,p-.25,q+G[2]*c,q+G[3]*c,v,l.depth,L()&2);continue}for(let U=0;U<Math.round(s);U++)z(U*r+G[0]*r,U*r+G[1]*r,q+G[2]*c,q+G[3]*c,v,l.depth,L())}}const T=[-1,-1,f,W(l.pbr,O.WALLONLY)],R=l.store&&h>=0&&l.basePbr>=0?[-1,-1,f,W(l.basePbr,O.WALLONLY)]:null,k=[t.ox,0,t.oz],S=(_,q)=>[t.ax+t.dx*_,q,t.az+t.dz*_];n>I+.05&&this.shellWall(x,t,I,n,n,a,r,c,[v,-1,f,W(l.pbr,O.WALL)],l.tint);const j=t.wallLo||t.wall;Ue(p,i,I,D,(_,q,H,G)=>{if(x.wall=H<c-.01?j:t.wall,R&&H<c-.01){const U=Math.min(G,c);x.q([S(_,H),S(q,H),S(q,U),S(_,U)],k,R,l.baseTint),x.wall=t.wall,G>U+.01&&x.q([S(_,U),S(q,U),S(q,G),S(_,G)],k,T,l.tint)}else x.q([S(_,H),S(q,H),S(q,G),S(_,G)],k,T,l.tint);x.wall=null})}massing(e,t,i,n,s,r,h){const{st:l,h:c,fh:d,floors:o,seed:a,outer:f,parapet:u,flatTop:w,u0:x,base:m}=e,p=te(a*4294967296>>>0),v=[-1,-1,a,W(F.PLAIN,O.PLAIN)],M=[-1,-1,a,W(F.GRANITE,O.PLAIN)],g=[1,-1,a,W(F.PLAIN,O.CURTAIN)],A=f.length,E=e.cell&&this.nearDetail?e.cell.rel:null;if(s){const k=C(K(Y.stone,p()),.8),S=C([.42,.46,.5]),j=C([.78,.77,.75]);for(let _=0;_<A;_++){const q=f[_],H=f[(_+1)%A],G=r[_],U=r[(_+1)%A],et=Bt(G,U,!0);et&&this.shellWall(t,et,n,s,s,x,1.5,d,g,S,null),t.q([[q[0],s,q[1]],[H[0],s,H[1]],[U[0],s,U[1]],[G[0],s,G[1]]],[0,-1,0],v,j);const it=Bt(q,H,!0);if(!it)continue;const rt=Math.max(1,Math.round(it.L/10));for(let st=0;st<rt;st++){const nt=st===0?.45:st*it.L/rt;this.box(t,it.ax+it.dx*nt-it.ox*.45,it.az+it.dz*nt-it.oz*.45,n,.9,.9,s-n,Math.atan2(it.dz,it.dx),M,k,!1)}}}if(c>=40&&(l.curtain||l.cat==="office"||l.cat==="res")){const k=V(.5+c*.004,.7,1.4),S=w+u+.25,j=p()<.5,_=l.curtain?j?M:v:h,q=l.curtain?j?C(K(Y.stone,p()),.85):C([.22,.23,.25]):l.trimTint;for(let H=0;H<A;H++){const G=f[(H+A-1)%A],U=f[H],et=f[(H+1)%A],it=U[0]-G[0],rt=U[1]-G[1],st=et[0]-U[0],nt=et[1]-U[1],ct=Math.hypot(it,rt),ft=Math.hypot(st,nt);if(ct<6||ft<6||it*nt-rt*st<=0||Math.abs((it*st+rt*nt)/(ct*ft))>.6)continue;const gt=k/2-.15;this.box(t,U[0]-(rt/ct+nt/ft)*gt,U[1]+(it/ct+st/ft)*gt,n,k,k,S-n,Math.atan2(nt,st),_,q,!1)}}if(E&&c>=30&&!s&&A<=12&&this.ledge(E,f,l.curtain?Math.min(d*1.3,6):Math.min(d*2,9)-.35,.7,l.curtain?.6:.4,l.curtain?v:h,l.curtain?C([.22,.23,.25]):l.trimTint),l.curtain)return;if(l.cat!=="victorian"&&c>5&&E){const k=E,S=vt(f,.07),j=l.store?.22:.5,_=l.basePbr>=0?[-1,-1,a,W(l.basePbr,O.PLAIN)]:M,q=l.baseTint||C([.52,.5,.48]);for(let H=0;H<A;H++){const G=S[H],U=S[(H+1)%A],et=Math.hypot(U[0]-G[0],U[1]-G[1]);et>.3&&k.q([[G[0],n,G[1]],[U[0],n,U[1]],[U[0],j,U[1]],[G[0],j,G[1]]],[(U[1]-G[1])/et,0,-(U[0]-G[0])/et],_,q)}}if(!E||o<2||!/^(office|masonry|res|modern)$/.test(l.cat)||l.store&&o<3)return;let D=null;for(const k of i)k.street&&!k.hidden&&k.f.L>=7&&(!D||k.f.L>D.f.L)&&(D=k);if(!D)return;const y=D.f,N=l.cat==="res"||l.store?1.8:2.6,I=Math.min(d*.8,3),b=l.store?p()<.5?1.5:y.L-1.5:N/2+.6+(y.L-N-1.2)*p(),L=k=>this.groundAt?this.groundAt(y.ax+y.dx*k,y.az+y.dz*k)-m:0,z=Math.max(L(b-N/2),L(b+N/2),0);if(z>.3)return;const T=(k,S,j)=>[y.ax+y.dx*k+y.ox*j,S,y.az+y.dz*k+y.oz*j];if(E.q([T(b-N/2,z,.06),T(b+N/2,z,.06),T(b+N/2,z+I,.06),T(b-N/2,z+I,.06)],[y.ox,0,y.oz],g,C([.34,.37,.4]),(k,S)=>[S===1||S===2?2:0,S>=2?.97:.03]),l.store){const k=Math.atan2(y.dz,y.dx),S=l.trimTint,j=q=>T(q,0,.15);for(const q of[b-N/2-.25,b+N/2+.25]){const H=j(q);this.box(E,H[0],H[2],z,.5,.3,I+.5,k,h,S)}const _=j(b);this.box(E,_[0],_[2],z+I,N+1,.3,.5,k,h,S);return}const R=T(b,0,.75);this.box(E,R[0],R[2],z+I+.12,N+1.2,1.5,.28,Math.atan2(y.dz,y.dx),v,C([.2,.2,.21]))}skyAt(e,t){const i=[];for(const n of[Math.min(.3,e.L/2),Math.max(e.L-.3,e.L/2)]){const s=e.ax+e.dx*n+e.ox*.3,r=e.az+e.dz*n+e.oz*.3,h=this.groundAt?this.groundAt(s,r):0;let l=0,c=0,d=0,o=0;for(const a of[0,.6,-.6,1.2,-1.2]){const f=Math.cos(a),u=f,w=Math.sin(a),x=e.ox*u-e.oz*w,m=e.ox*w+e.oz*u;let p=0,v=0,M=0;for(let g=3;g<=60;g+=3){const A=t.top(s+x*g,r+m*g)-h;A>p*g&&(p=A/g,v=A,M=g)}l+=f,c+=f*v,M&&(d+=f*M,o+=f)}i.push(c/l,o?d/o:30)}return i}bump(e,t,i,n,s,r,h,l,c,d,o,a=!0){if(n-i<.05||r-s<.05)return;e.wall=t.wall,e.rf=a?{ax:t.ax,az:t.az,ox:t.ox,oz:t.oz,fd:Math.min(450,714*Math.min(n-i,r-s))}:null;const f=d.map(x=>Math.round(x*.7)),u=(x,m,p)=>[t.ax+t.dx*x+t.ox*m,p,t.az+t.dz*x+t.oz*m],w=(x,m)=>{const p=x.map(v=>e.v(v[0],v[1],v[2],m[0],m[1],m[2],0,0,c,(v[0]-t.ax)*t.ox+(v[2]-t.az)*t.oz>.02?d:f));e.quad(p[0],p[1],p[2],p[3])};w([u(i,l,s),u(n,l,s),u(n,l,r),u(i,l,r)],[t.ox,0,t.oz]),o&oe&&w([u(i,h,s),u(n,h,s),u(n,h,r),u(i,h,r)],[-t.ox,0,-t.oz]),o&bt&&(w([u(i,h,s),u(i,l,s),u(i,l,r),u(i,h,r)],[-t.dx,0,-t.dz]),w([u(n,h,s),u(n,l,s),u(n,l,r),u(n,h,r)],[t.dx,0,t.dz])),o&yt&&w([u(i,h,r),u(n,h,r),u(n,l,r),u(i,l,r)],[0,1,0]),o&It&&w([u(i,h,s),u(n,h,s),u(n,l,s),u(i,l,s)],[0,-1,0]),e.wall=null,e.rf=null}relief(e,t,i,n,s){const{st:r,fh:h,floors:l,seed:c,flatTop:d,parapet:o,rm:a}=e,f=[-1,-1,c,W(r.pbr,O.PLAIN)],u=[-1,-1,c,W(r.trimPbr,O.PLAIN)],w=[-1,-1,c,W(F.METAL,O.PLAIN)],x=C(K([[.2,.21,.23],[.72,.74,.76],[.42,.36,.3],[.9,.9,.88]],a())),m=d+(r.curtain?o:0);for(const p of i){const v=p.f,M=v.L;if(p.hidden||M<3||!p.street)continue;const g=Math.max(p.y0,r.curtain?s:0),A=Math.max(1,Math.round(M/(r.curtain?1.5:r.bayW))),E=M/A,D=(I,b,L,z,T,R,k,S,j)=>this.bump(t,v,I,b,L,z,T,R,k,S,j),y=(I,b,L,z,T)=>{for(let R=I;R<A;R+=I)D(R*E-b/2,R*E+b/2,g,m,0,L,z,T,bt)},N=(I,b,L,z,T)=>{for(let R=1;R<l;R++){const k=R*h+L;k-I>=g+.5&&k<=d-.6&&D(-b,M+b,k-I,k,0,b,z,T,k<9?yt|It:It)}};switch(n){case"fins":y(2,.35,.9,w,x);break;case"shades":N(.3,1.2,-.05,w,x);break;case"ribbon":N(.5*h,.4,.26*h,f,r.tint);break;case"eggcrate":y(1,.5,.8,f,r.tint),N(.5,.8,.1,f,r.tint);break;case"precast":y(2,.7,.45,f,r.tint),N(.35,.35,.05,f,r.tint);break;case"piers":y(2,.6,.4,f,r.tint);break;case"columns":y(2,.45,.45,w,C([.3,.31,.33]));break;case"bands":N(.35,.3,.05,u,r.trimTint);break;case"balcony":{if(M<6)break;const I=[-1,-1,c,W(F.CONCRETE_PANEL,O.PLAIN)],b=C(K([[.3,.33,.35],[.86,.86,.84],[.2,.2,.21]],a()));for(let L=1;L<l;L++){const z=L*h;z<g+2||z>d-1||(D(.4,M-.4,z-.25,z,0,1.5,I,C([.86,.86,.84]),z<9?yt|It:It),D(.4,M-.4,z,z+1,1.4,1.5,w,b,oe))}break}}}}deck(e,t,i,n){const{st:s,fh:r,floors:h,seed:l,flatTop:c,rm:d,cell:o,outer:a}=e,f=o.rel;o.deck=!0;const u=t.L,w=a.length,x=e.deckRing,m=x?e.deckD:1.2,p=(b,L,z)=>[t.ax+t.dx*b+t.ox*L,z,t.az+t.dz*b+t.oz*L],v=x?x[n]:p(0,-m,0),M=x?x[(n+1)%w]:p(u,-m,0),g=(b,L)=>b.length===2?[b[0],L,b[1]]:[b[0],L,b[2]],A=[-1,-1,l,W(s.pbr,O.PLAIN)],E=[-1,-1,l,W(F.PLAIN,O.PLAIN)],D=[0,1,0],y=[t.ox,0,t.oz],N=[-1,-1,l,W(F.PLAIN,O.PLAIN)],I=Math.atan2(t.dz,t.dx);for(let b=0;b<h;b++){const L=b*r,z=L+Math.max(1.1,.3*r),T=Math.min(c,(b+1)*r-.1*r),R=Math.max(i,b?L-.1*r:i);if(!(T<i+.5)&&(f.wall=t.wall,z>R&&f.q([p(0,0,R),p(u,0,R),p(u,0,z),p(0,0,z)],y,A,s.tint),f.q([p(0,0,z),p(u,0,z),p(u,-.25,z),p(0,-.25,z)],D,A,s.tint),b===h-1&&f.q([p(0,0,T),p(u,0,T),p(u,0,c),p(0,0,c)],y,A,s.tint),f.q([p(0,0,T),p(u,0,T),g(M,T),g(v,T)],[0,-1,0],E,C([.3,.3,.29])),f.q([g(v,L+.02),g(M,L+.02),p(u,-.25,L+.02),p(0,-.25,L+.02)],D,A,C([.48,.48,.46])),f.q([g(v,L),g(M,L),g(M,T),g(v,T)],y,E,C([.07,.07,.075])),f.wall=null,!(m<5.6||L<i||L>7)))for(let k=1.6;k+1.2<u;k+=2.6){if(d()>.62)continue;const S=p(k,-2.6,0);this.box(f,S[0],S[2],L+.02,1.8,4.3,1.35,I+Math.PI/2,N,C(K(We,d())))}}}house(e,t,i,n,s,r,h,l){const{st:c,seed:d,outer:o,c:a,rm:f,base:u}=e,w=[-1,-1,d,W(F.BRICK_RED,O.PLAIN)],x=C(K([[.8,.7,.66],[.62,.6,.58],[.9,.82,.76]],f())),m=vt(o,.08),p=o.length;for(let R=0;R<p;R++){const k=m[R],S=m[(R+1)%p],j=Math.hypot(S[0]-k[0],S[1]-k[1]);j>.3&&t.q([[k[0],-1,k[1]],[S[0],-1,S[1]],[S[0],.7,S[1]],[k[0],.7,k[1]]],[(S[1]-k[1])/j,0,-(S[0]-k[0])/j],w,x)}if(s==="gabled"&&h>1){const R=Pt(o);let k=0;for(const q of o)k=Math.max(k,(q[0]-a[0])*R[0]+(q[1]-a[1])*R[1]);const S=f()<.5?1:-1,j=a[0]+R[0]*S*(k-1.1),_=a[1]+R[1]*S*(k-1.1);this.box(t,j,_,r-.5,.7,.9,l(j,_)-r+1.4,Math.atan2(R[1],R[0]),w,x)}if(!i||c.bays)return;let v=null;const M=R=>R.street||this.isStreet(R.f.mx+R.f.ox*12,R.f.mz+R.f.oz*12)?1:0;let g=-1;for(const R of n){if(R.hidden||R.f.L<5)continue;const k=M(R);(k>g||k===g&&R.f.L>v.f.L)&&(v=R,g=k)}if(!v)return;const A=v.f,E=Math.min(A.L-1,6.5),D=(A.L-E)/2+(A.L-E-1)*(f()-.5)*.8,y=D+E,N=(D+y)/2,I=this.groundAt?Math.max(0,this.groundAt(A.ax+A.dx*N+A.ox*2,A.az+A.dz*N+A.oz*2)-u):0,b=[-1,-1,d,W(F.PLAIN,O.PLAIN)],L=C(K([[.95,.94,.9],[.86,.82,.74],[.5,.52,.5]],f())),z=I+.55,T=Math.min(r-.2,z+2.6);this.bump(i,A,D,y,I-.3,z,0,2.2,b,C([.55,.5,.45]),bt|yt,!1),this.bump(i,A,N-.7,N+.7,I-.2,I+.37,2.2,2.55,b,C([.6,.56,.5]),bt|yt,!1),this.bump(i,A,N-.7,N+.7,I-.2,I+.18,2.55,2.9,b,C([.6,.56,.5]),bt|yt,!1);for(const R of E>4?[D+.12,N-.85,N+.85,y-.12]:[D+.12,y-.12])this.bump(i,A,R-.1,R+.1,z,T,1.95,2.15,b,L,bt);this.bump(i,A,D-.1,y+.1,T,T+.3,0,2.4,b,L,bt|yt|It),this.bump(i,A,N-.5,N+.5,z,Math.min(T-.2,z+2.1),0,.04,b,C(K([[.25,.12,.1],[.1,.16,.12],[.12,.12,.14]],f())),0,!1)}parapet(e,t,i,n,s,r,h,l,c,d=!1){const o=qt(t,.35);if(!o)return;const a=d?V(.03+n*.06,.06,.4):.06,f=d?V(.06+n*.07,.14,.6):.14,u=c?vt(t,a):t,w=t.length,x=i+n;for(let m=0;m<w;m++){const p=(m+1)%w,v=o[m],M=o[p],g=u[m],A=u[p],E=M[0]-v[0],D=M[1]-v[1],y=Math.hypot(E,D);if(y<.05)continue;const N=-D/y,I=E/y;e.q([[v[0],i,v[1]],[M[0],i,M[1]],[M[0],x,M[1]],[v[0],x,v[1]]],[N,0,I],s,r);const b=x+(c?.08:0);if(e.q([[g[0],b,g[1]],[A[0],b,A[1]],[M[0],b,M[1]],[v[0],b,v[1]]],[0,1,0],h,l),c){const L=A[0]-g[0],z=A[1]-g[1],T=Math.hypot(L,z)||1,R=z/T,k=-L/T;e.q([[g[0],b-f,g[1]],[A[0],b-f,A[1]],[A[0],b,A[1]],[g[0],b,g[1]]],[R,0,k],h,l),a>.12&&e.q([[g[0],b-f,g[1]],[A[0],b-f,A[1]],[t[p][0],b-f,t[p][1]],[t[m][0],b-f,t[m][1]]],[0,-1,0],h,l)}}}ledge(e,t,i,n,s,r,h){const l=vt(t,s),c=t.length;for(let d=0;d<c;d++){const o=(d+1)%c,a=t[d],f=t[o],u=l[d],w=l[o],x=w[0]-u[0],m=w[1]-u[1],p=Math.hypot(x,m);if(p<.05)continue;const v=m/p,M=-x/p;e.q([[u[0],i,u[1]],[w[0],i,w[1]],[w[0],i+n,w[1]],[u[0],i+n,u[1]]],[v,0,M],r,h),e.q([[a[0],i+n,a[1]],[f[0],i+n,f[1]],[w[0],i+n,w[1]],[u[0],i+n,u[1]]],[0,1,0],r,h),e.q([[a[0],i,a[1]],[f[0],i,f[1]],[w[0],i,w[1]],[u[0],i,u[1]]],[0,-1,0],r,h)}}cornice(e,t,i,n,s,r,h){const l=vt(t,n*.35),c=vt(t,n),d=t.length,o=i+s*.35,a=i+s;for(let f=0;f<d;f++){const u=(f+1)%d,w=t[f],x=t[u],m=c[u][0]-c[f][0],p=c[u][1]-c[f][1],v=Math.hypot(m,p);if(v<.05)continue;const M=p/v,g=-m/v,A=[M*.7,-.7,g*.7];e.q([[w[0],i,w[1]],[x[0],i,x[1]],[l[u][0],o,l[u][1]],[l[f][0],o,l[f][1]]],A,r,h),e.q([[l[f][0],o,l[f][1]],[l[u][0],o,l[u][1]],[c[u][0],o,c[u][1]],[c[f][0],o,c[f][1]]],[0,-1,0],r,h),e.q([[c[f][0],o,c[f][1]],[c[u][0],o,c[u][1]],[c[u][0],a,c[u][1]],[c[f][0],a,c[f][1]]],[M,0,g],r,h),e.q([[w[0],a,w[1]],[x[0],a,x[1]],[c[u][0],a,c[u][1]],[c[f][0],a,c[f][1]]],[0,1,0],r,h)}}storefront(e,t,i,n,s,r,h,l=()=>0){const c=Math.max(1,Math.round(t.L/i.bayW)),d=t.L/c,o=(m,p,v)=>[t.ax+t.dx*m+t.ox*v,p,t.az+t.dz*m+t.oz*v],a=[t.ox,0,t.oz],f=[t.dx,0,t.dz],u=Dt[$.STOREFRONT][0][3]*n,w=[-1,-1,r,W(F.PLAIN,O.PLAIN)];let x=0;for(;x<c;){const m=Math.min(c-x,1+Math.floor(s()*3)),p=x*d+.15,v=(x+m)*d-.15;if(x+=m,v-p<1.5)continue;const M=v-p;if(!(Math.max(l(p),l(v),l((p+v)/2))>.35)){if(s()<.72){const g=u+.12,A=Math.min(n-.08,g+.55+s()*.3),E=.12+s()*.06,D=C(K(Y.sign,s()),.9+s()*.2),y=[s()<.85?1:0,M,s(),W(F.PLAIN,O.SIGN)];e.q([o(p,g,E),o(v,g,E),o(v,A,E),o(p,A,E)],a,y,D,(N,I)=>[I===1||I===2?M:0,I>=2?1:0]),e.q([o(p,A,0),o(v,A,0),o(v,A,E),o(p,A,E)],[0,1,0],w,D)}if(s()<.38){const g=u+.05,A=1.1+s()*.5,E=.55+s()*.25,D=C(K(Y.awning,s())),y=[0,s()<.35?1:0,r,W(F.FABRIC,O.SIGN)],N=o(p,g,.02),I=o(v,g,.02),b=o(v,g-E,A),L=o(p,g-E,A),z=Math.hypot(A,E),T=[t.ox*E/z,A/z,t.oz*E/z],R=(j,_)=>[_===1||_===2?v:p,_>=2?1:0];e.q([N,I,b,L],T,y,D,R),e.q([N,I,b,L],T.map(j=>-j),y,D.map(j=>Math.round(j*.75)),R);const k=o(p,g-E-.25,A),S=o(v,g-E-.25,A);e.q([L,b,S,k],a,y,D,R),e.q([L,b,S,k],a.map(j=>-j),y,D,R),e.poly([o(p,g,.02),o(p,g-E,A),o(p,g-E,.02)],f.map(j=>-j),y,D),e.poly([o(v,g,.02),o(v,g-E,A),o(v,g-E,.02)],f,y,D)}if(i.prewar&&s()<.14){const g=s()<.5?p+.2:v-.2,A=n+.5,E=A+1.8+s()*1.5,D=.25,y=1.15,N=.09,I=C(K(Y.sign,s())),b=[1,y-D,s(),W(F.PLAIN,O.SIGN)];for(const L of[-1,1]){const z=g+L*N;e.q([o(z,A,D),o(z,A,y),o(z,E,y),o(z,E,D)],f.map(T=>T*L),b,I,(T,R)=>[R===1||R===2?y-D:0,R>=2?1:0])}e.q([o(g-N,A,y),o(g+N,A,y),o(g+N,E,y),o(g-N,E,y)],a,w,I)}}}}bayWindow(e,t,i,n,s,r,h,l=()=>0){const c=Math.min(3.8,t.L*.5),d=.75,o=t.L*.5+(t.L>9?(h-.5)*(t.L-c-2):0),a=o-c/2,f=o+c/2,u=a+d,w=f-d,x=Math.max(s>=3?n+.15:.7,Math.max(l(a),l(f),l(o))+2.6),m=r-.45;if(m-x<2)return;const p=(y,N,I)=>[t.ax+t.dx*y+t.ox*N,I,t.az+t.dz*y+t.oz*N],v=[[a,0],[u,d],[w,d],[f,0]],M=[$.VICTORIAN,-1,h,W(i.pbr,O.WALL)];let g=0;for(let y=0;y<3;y++){const[N,I]=v[y],[b,L]=v[y+1],z=p(N,I,x),T=p(b,L,x),R=T[0]-z[0],k=T[2]-z[2],S=Math.hypot(R,k),j=[k/S,0,-R/S],_=H=>H/n,q=Math.max(.6,S/2);e.q([z,T,p(b,L,m),p(N,I,m)],j,M,i.tint,(H,G)=>[g+(G===1||G===2?q:0),_(H[1])]),g+=q}const A=v.map(([y,N])=>p(y,N,0)),E=[-1,-1,h,W(i.trimPbr,O.PLAIN)];e.poly(A.map(y=>[y[0],x,y[2]]),[0,-1,0],E,i.trimTint);const D=v.map(([y,N])=>p(y+(y<o?-.15:.15)*(N===0?1:.4),N+.15,0));e.poly(D.map(y=>[y[0],m+.35,y[2]]),[0,1,0],E,i.trimTint);for(let y=0;y<3;y++){const N=D[y],I=D[y+1],b=I[0]-N[0],L=I[2]-N[2],z=Math.hypot(b,L)||1;e.q([[N[0],m,N[2]],[I[0],m,I[2]],[I[0],m+.35,I[2]],[N[0],m+.35,N[2]]],[L/z,0,-b/z],E,i.trimTint);const T=A[y],R=A[y+1];e.q([[T[0],m,T[2]],[R[0],m,R[2]],[I[0],m,I[2]],[N[0],m,N[2]]],[0,-1,0],E,i.trimTint)}}fireEscape(e,t,i,n,s,r,h,l){const c=Math.max(1,Math.round(t.L/i.bayW)),d=t.L/c,o=Math.floor(h()*Math.max(1,c-1)),a=o*d+.15,f=Math.min(t.L-.15,(o+2)*d-.15),u=f-a,w=1.1;if(u<2.4)return;const x=(b,L,z)=>[t.ax+t.dx*b+t.ox*L,z,t.az+t.dz*b+t.oz*L],m=[t.ox,0,t.oz],p=[t.dx,0,t.dz],v=C([.1,.1,.11]),M=[-1,-1,.5,W(F.PLAIN,O.PLAIN)],g=[0,0,.5,W(F.PLAIN,O.GRATE)],A=(b,L,z,T)=>{e.q(b,L,z,v,T),e.q(b,L.map(R=>-R),z,v,T)},E=Math.min(s-1,Math.floor((r-1)/n));for(let b=1;b<=E;b++){const L=b*n+.02;if(e.q([x(a,.02,L),x(f,.02,L),x(f,w,L),x(a,w,L)],[0,1,0],M,v),e.q([x(a,.02,L-.06),x(f,.02,L-.06),x(f,w,L-.06),x(a,w,L-.06)],[0,-1,0],M,v),e.q([x(a,w,L-.06),x(f,w,L-.06),x(f,w,L),x(a,w,L)],m,M,v),A([x(a,w,L),x(f,w,L),x(f,w,L+.95),x(a,w,L+.95)],m,g,(z,T)=>[T===1||T===2?u:0,T>=2?1:0]),A([x(a,.02,L),x(a,w,L),x(a,w,L+.95),x(a,.02,L+.95)],p,g,(z,T)=>[T===1||T===2?w:0,T>=2?1:0]),A([x(f,.02,L),x(f,w,L),x(f,w,L+.95),x(f,.02,L+.95)],p,g,(z,T)=>[T===1||T===2?w:0,T>=2?1:0]),b<E){const T=w-.62-.05,R=w-.05,k=b%2===0,S=k?a+.3:f-.3,j=k?f-.6:a+.6,_=L+n,q=Math.hypot(j-S,n),H=[1,0,.5,W(F.PLAIN,O.GRATE)],G=[0,1,0];A([x(S,T,L),x(S,R,L),x(j,R,_),x(j,T,_)],G,H,(U,et)=>[et===1||et===2?1:0,et>=2?q:0])}}const D=n+.02,y=a+.5,N=[2,0,.5,W(F.PLAIN,O.GRATE)],I=Math.max(D-3.2,(this.groundAt?this.groundAt(t.ax+t.dx*y,t.az+t.dz*y)-l:0)+2.4);D-I>.6&&A([x(y,w-.08,I),x(y+.45,w-.08,I),x(y+.45,w-.08,D),x(y,w-.08,D)],m,N,(b,L)=>[L===1||L===2?1:0,b[1]-I])}balconies(e,t,i,n,s,r,h,l){const c=Math.max(1,Math.round(t.L/i.bayW)),d=t.L/c,o=Math.floor(l*3),a=C([.86,.86,.84]),f=C([.2,.21,.22]),u=[-1,-1,l,W(F.CONCRETE_PANEL,O.PLAIN)],w=[0,0,l,W(F.PLAIN,O.GRATE)],x=(M,g,A)=>[t.ax+t.dx*M+t.ox*g,A,t.az+t.dz*M+t.oz*g],m=[t.ox,0,t.oz],p=[t.dx,0,t.dz],v=1.25;for(let M=1;M<s;M++){const g=M*n;if(g>r-1)break;for(let A=0;A<c;A++){if(o===1&&(A+M)%2||o===2&&A%3===2)continue;const E=A*d+.2,D=(A+1)*d-.2;e.q([x(E,0,g),x(D,0,g),x(D,v,g),x(E,v,g)],[0,1,0],u,a),e.q([x(E,0,g-.18),x(D,0,g-.18),x(D,v,g-.18),x(E,v,g-.18)],[0,-1,0],u,a),e.q([x(E,v,g-.18),x(D,v,g-.18),x(D,v,g),x(E,v,g)],m,u,a),e.q([x(E,0,g-.18),x(E,v,g-.18),x(E,v,g),x(E,0,g)],p.map(N=>-N),u,a),e.q([x(D,0,g-.18),x(D,v,g-.18),x(D,v,g),x(D,0,g)],p,u,a);const y=D-E;for(const N of[1,-1])e.q([x(E,v,g),x(D,v,g),x(D,v,g+1.05),x(E,v,g+1.05)],m.map(I=>I*N),w,f,(I,b)=>[b===1||b===2?y:0,b>=2?1:0]),e.q([x(E,0,g),x(E,v,g),x(E,v,g+1.05),x(E,0,g+1.05)],p.map(I=>I*N),w,f,(I,b)=>[b===1||b===2?v:0,b>=2?1:0]),e.q([x(D,0,g),x(D,v,g),x(D,v,g+1.05),x(D,0,g+1.05)],p.map(I=>I*N),w,f,(I,b)=>[b===1||b===2?v:0,b>=2?1:0])}}}flatPolygon(e,t,i,n,s,r,h){let l;try{l=ee.triangulateShape(t.map(this._v2),i.map(o=>o.map(this._v2)))}catch{return}if(!l||!l.length)return;const d=t.concat(...i).map(o=>e.v(o[0],n,o[1],0,h?1:-1,0,o[0]/3,o[1]/3,s,r));for(const o of l)d[o[0]]!==void 0&&d[o[1]]!==void 0&&d[o[2]]!==void 0&&e.tri(d[o[0]],d[o[1]],d[o[2]])}heightPolygon(e,t,i,n,s){if(!t||t.length<3)return;let r;try{r=ee.triangulateShape(t.map(this._v2),[])}catch{return}if(!r||!r.length)return;const h=t.map(f=>[f[0],i(f[0],f[1]),f[1]]);let l=0,c=0,d=0;for(let f=0;f<h.length;f++){const u=h[f],w=h[(f+1)%h.length];l+=(u[1]-w[1])*(u[2]+w[2]),c+=(u[2]-w[2])*(u[0]+w[0]),d+=(u[0]-w[0])*(u[1]+w[1])}const o=Math.hypot(l,c,d)||1;l/=o,c/=o,d/=o,c<0&&(l=-l,c=-c,d=-d);const a=h.map(f=>e.v(f[0],f[1],f[2],l,c,d,f[0]/3,f[2]/3,n,s));for(const f of r)a[f[0]]!==void 0&&a[f[1]]!==void 0&&a[f[2]]!==void 0&&e.tri(a[f[0]],a[f[1]],a[f[2]])}hipRoof(e,t,i,n,s,r,h=0,l=.5,c=null){const d=T=>Math.hypot(t[(T+1)%4][0]-t[T][0],t[(T+1)%4][1]-t[T][1]),o=d(0)+d(2)>d(1)+d(3)?0:1,a=T=>[(t[T][0]+t[(T+1)%4][0])/2,(t[T][1]+t[(T+1)%4][1])/2],f=a((o+1)%4),u=a((o+3)%4),w=(d((o+1)%4)+d((o+3)%4))/4,x=u[0]-f[0],m=u[1]-f[1],p=Math.hypot(x,m);if(p<2*w+.2){this.taperRoof(e,t,Ot(t),i,n,[[1,0],[0,1]],s,r);return}const v=x/p,M=m/p,g=[f[0]+v*w,i+n,f[1]+M*w],A=[u[0]-v*w,i+n,u[1]-M*w],E=n/Math.max(.5,w),D=h?vt(t,h):t,y=i-h*E,N=D.map(T=>[T[0],y,T[1]]);h&&this.eaves(e,t,D,()=>y,l,c);const I=(o+1)%4,b=(o+2)%4,L=(o+3)%4,z=o;this.face(e,[N[z],N[I],g,A],s,r),this.face(e,[N[I],N[b],g],s,r),this.face(e,[N[b],N[L],A,g],s,r),this.face(e,[N[L],N[z],A],s,r)}taperRoof(e,t,i,n,s,r,h,l){const c=r.map(([d,o])=>t.map(a=>[i[0]+(a[0]-i[0])*d,n+s*o,i[1]+(a[1]-i[1])*d]));for(let d=0;d+1<c.length;d++){const o=c[d],a=c[d+1];for(let f=0;f<t.length;f++){const u=(f+1)%t.length;r[d+1][0]===0?this.face(e,[o[f],o[u],a[f]],h,l):this.face(e,[o[f],o[u],a[u],a[f]],h,l)}}}face(e,t,i,n){const s=t[0],r=t[1],h=t[2];let l=(r[1]-s[1])*(h[2]-s[2])-(r[2]-s[2])*(h[1]-s[1]),c=(r[2]-s[2])*(h[0]-s[0])-(r[0]-s[0])*(h[2]-s[2]),d=(r[0]-s[0])*(h[1]-s[1])-(r[1]-s[1])*(h[0]-s[0]);const o=Math.hypot(l,c,d);o>1e-8&&(l/=o,c/=o,d/=o,c<0&&(l=-l,c=-c,d=-d),e.poly(t,[l,c,d],i,n,a=>[a[0]/3,a[2]/3]))}eaves(e,t,i,n,s,r){const h=t.length,l=.18,c=[-1,-1,s,W(F.PLAIN,O.PLAIN)],d=r&&r.cat==="victorian"?C([.95,.94,.9]):C([.62,.6,.57]),o=d.map(a=>Math.round(a*.72));for(let a=0;a<h;a++){const f=(a+1)%h,u=i[a],w=i[f],x=w[0]-u[0],m=w[1]-u[1],p=Math.hypot(x,m);if(p<.05)continue;const v=n(u),M=n(w),g=n(t[a]),A=n(t[f]);e.q([[u[0],v-l,u[1]],[w[0],M-l,w[1]],[w[0],M,w[1]],[u[0],v,u[1]]],[m/p,0,-x/p],c,d),e.q([[u[0],v-l,u[1]],[w[0],M-l,w[1]],[t[f][0],Math.min(A,M)-l,t[f][1]],[t[a][0],Math.min(g,v)-l,t[a][1]]],[0,-1,0],c,o)}}box(e,t,i,n,s,r,h,l,c,d,o=null,a=null){const f=Math.cos(l),u=Math.sin(l),w=[[-s/2,-r/2],[s/2,-r/2],[s/2,r/2],[-s/2,r/2]].map(([m,p])=>[t+m*f-p*u,i+m*u+p*f]),x=n+h;for(let m=0;m<4;m++){const p=w[m],v=w[(m+1)%4],M=(p[0]+v[0])/2-t,g=(p[1]+v[1])/2-i,A=Math.hypot(M,g)||1,E=Math.hypot(v[0]-p[0],v[1]-p[1]);e.q([[p[0],n,p[1]],[v[0],n,v[1]],[v[0],x,v[1]],[p[0],x,p[1]]],[M/A,0,g/A],c,d,(D,y)=>[y===1||y===2?E/3:0,D[1]/3])}return o!==!1&&e.q(w.map(m=>[m[0],x,m[1]]),[0,1,0],o||c,a||d),w}cylinder(e,t,i,n,s,r,h,l,c,d="flat",o=0,a=null,f=null){const u=n+r,w=[];for(let x=0;x<h;x++){const m=x/h*Math.PI*2;w.push([Math.cos(m),Math.sin(m)])}for(let x=0;x<h;x++){const m=w[x],p=w[(x+1)%h],v=[(m[0]+p[0])/2,(m[1]+p[1])/2],M=Math.hypot(v[0],v[1]);e.q([[t+m[0]*s,n,i+m[1]*s],[t+p[0]*s,n,i+p[1]*s],[t+p[0]*s,u,i+p[1]*s],[t+m[0]*s,u,i+m[1]*s]],[v[0]/M,0,v[1]/M],l,c,(g,A)=>[(x+(A===1||A===2?1:0))/h*2*Math.PI*s/3,g[1]/3])}if(d==="flat")e.poly(w.map(x=>[t+x[0]*s,u,i+x[1]*s]),[0,1,0],a||l,f||c);else if(d==="cone"){const x=[t,u+o,i];for(let m=0;m<h;m++){const p=w[m],v=w[(m+1)%h];this.face(e,[[t+p[0]*s*1.06,u,i+p[1]*s*1.06],[t+v[0]*s*1.06,u,i+v[1]*s*1.06],x],a||l,f||c)}}}rooftop(e,t,i,n,s,r,h,l,c,d){const o=Math.atan2(...(()=>{const y=Pt(i);return[y[1],y[0]]})()),a=Kt(i),f=Math.cos(o),u=Math.sin(o),w=(y,N,I,b)=>{for(const[L,z]of[[-I,-b],[I,-b],[I,b],[-I,b],[0,0]])if(!ae(y+L*f-z*u,N+L*u+z*f,i,n))return!1;return!0},x=(y,N,I=10)=>{for(let b=0;b<I;b++){const L=a.minX+l()*(a.maxX-a.minX),z=a.minZ+l()*(a.maxZ-a.minZ);if(w(L,z,y+.8,N+.8))return[L,z]}return null},m=C([.78,.79,.8]),p=[-1,-1,c,W(F.METAL,O.PLAIN)],v=[-1,-1,c,W(F.PLAIN,O.PLAIN)],M=[-1,-1,c,W(d.curtain?F.CONCRETE_PANEL:d.pbr,O.PLAIN)],g=d.curtain?C([.72,.73,.74]):d.tint,A=this.style.massing===!0&&e.rm;let E=!!A;if(!A&&h>40&&r>400){const y=Ot(i);for(let N=0;N<6;N++){const I=Math.sqrt(r)*(.42-N*.05);if(I<4)break;if(w(y[0],y[1],I/2+1,I*.35+1)){const b=3.5+l()*4.5;d.curtain?this.box(t,y[0],y[1],s,I,I*.7,b,o,[d.glassVariant,1,c,W(F.PLAIN,O.CURTAIN)],d.glassTint,v,C([.5,.5,.5])):this.box(t,y[0],y[1],s,I,I*.7,b,o,M,g,[-1,-1,c,W(F.ROOF_TAR,O.PLAIN)],d.roofTint),E=!0,l()<.6&&this.box(t,y[0],y[1],s+b,I*.6,I*.4,2.2,o,p,m,v,C([.4,.4,.42]));break}}}if(!E&&e.floors>=5&&r>150){const y=x(2.2,3);y&&this.box(t,y[0],y[1],s,4.4,6,3.6,o,M,g,[-1,-1,c,W(F.ROOF_TAR,O.PLAIN)],d.roofTint)}const D=Math.min(8,Math.floor(r/500)+(r>200?1:0));for(let y=0;y<D;y++){const N=1.6+l()*3.4,I=1.2+l()*2.4,b=1+l()*1.6,L=x(N/2,I/2,8);L&&this.box(t,L[0],L[1],s,N,I,b,o,p,m,v,C([.34,.35,.36]))}if(A&&!(d.curtain&&h>=60)&&this.roofPlant(e,t,i,s,r,h,o,w),d.prewar&&e.floors>=4&&e.floors<=16&&r>180&&l()<.12){const y=1.7+l()*.9,N=x(y+.5,y+.5);if(N){const I=C([.16,.16,.17]);for(const[b,L]of[[-1,-1],[1,-1],[1,1],[-1,1]])this.box(t,N[0]+b*y*.6,N[1]+L*y*.6,s,.22,.22,2,0,v,I);this.box(t,N[0],N[1],s+1.9,y*1.9,y*1.9,.12,0,v,I),this.cylinder(t,N[0],N[1],s+2.02,y,3.2+l()*1.6,12,[-1,-1,c,W(F.WOOD_SIDING,O.PLAIN)],C([.62,.48,.36]),"cone",.9,[-1,-1,c,W(F.ROOF_TAR,O.PLAIN)],C([.3,.3,.3]))}}if(h>85&&l()<.4){const y=1+Math.floor(l()*3);for(let N=0;N<y;N++){const I=x(.4,.4);if(!I)continue;const b=8+l()*18;this.box(t,I[0],I[1],s,.35,.35,b,o,p,m),this.box(t,I[0],I[1],s+b,.5,.5,.4,0,[2,-1,l(),W(F.PLAIN,O.LED)],C([1,.1,.05]))}}if(h<16&&r>260&&(d.cat==="industrial"||d.cat==="masonry"||d.cat==="office")&&l()<.5){const y=1+Math.floor(l()*Math.min(4,r/300));for(let N=0;N<y;N++){const I=3+l()*5,b=1.4,L=x(I/2,b/2);if(!L)continue;const z=(j,_,q)=>[L[0]+j*f-_*u,q,L[1]+j*u+_*f],T=[1,-1,c,W(F.PLAIN,O.CURTAIN)],R=C([.7,.78,.82]);this.box(t,L[0],L[1],s,I,b,.35,o,v,C([.7,.7,.7]));const k=s+.35,S=k+.6;this.face(t,[z(-I/2,-b/2,k),z(I/2,-b/2,k),z(I/2,0,S),z(-I/2,0,S)],T,R),this.face(t,[z(-I/2,b/2,k),z(I/2,b/2,k),z(I/2,0,S),z(-I/2,0,S)],T,R)}}if((d.cat==="res"||d.curtain||d.cat==="office")&&h<70&&r>300&&l()<.22){const y=qt(i,2.2);if(y&&Math.abs(At(y))>60&&ne(y)){const N=s+.45;this.flatPolygon(t,y,[],N,[-1,-1,c,W(F.GRASS,O.PLAIN)],C([.95,1,.92]),!0);for(let I=0;I<y.length;I++){const b=y[I],L=y[(I+1)%y.length],z=L[0]-b[0],T=L[1]-b[1],R=Math.hypot(z,T);R<.1||t.q([[b[0],s,b[1]],[L[0],s,L[1]],[L[0],N+.1,L[1]],[b[0],N+.1,b[1]]],[T/R,0,-z/R],[-1,-1,c,W(F.CONCRETE_PANEL,O.PLAIN)],C([.8,.8,.78]))}}}}roofPlant(e,t,i,n,s,r,h,l){if(r<15||s<250)return;const c=e.rm,d=Ot(i),o=e.seed,a=Math.cos(h),f=Math.sin(h),u=[-1,-1,o,W(F.METAL,O.PLAIN)],w=[-1,-1,o,W(F.ROOF_TAR,O.PLAIN)],x=C([.36,.36,.38]),m=V(2.5+r*.04,3,7)+c()*1.5,p=Kt(i);for(let v=0;v<36;v++){const M=Math.sqrt(s)*(.55-v%6*.08);if(M<5)continue;const g=(c()-.5)*M*.3,A=(c()-.5)*M*.2,E=v<5?d[0]+g*a-A*f:p.minX+c()*(p.maxX-p.minX),D=v<5?d[1]+g*f+A*a:p.minZ+c()*(p.maxZ-p.minZ);if(!l(E,D,M/2+1,M*.35+1))continue;this.rooftopPiece("screen",t,E,D,n,M,M*.7,m,h,u,C(K([[.62,.63,.64],[.48,.49,.5],[.78,.77,.74]],c())),w,x);const y=c()<.5?1:-1,N=E+y*(M/2+2.4)*a,I=D+y*(M/2+2.4)*f;if(r>35&&l(N,I,1.8,2.5)&&this.rooftopPiece("bulkhead",t,N,I,n,3.6,5,m*.7+1.5,h,[-1,-1,o,W(F.CONCRETE_PANEL,O.PLAIN)],C(K(Y.concrete,c())),w,e.st.roofTint),r>45&&M>9)for(const b of[-.22,.22]){const L=E+b*M*a,z=D+b*M*f;this.rooftopPiece("cooling-tower",t,L,z,n+m,3.4,3.4,2.8,h,u,C([.7,.72,.72]),[-1,-1,o,W(F.METAL,O.PLAIN)],x)}return}}rooftopPiece(e,t,i,n,s,r,h,l,c,d,o,a,f){const u=this.roofKit&&this.roofKit[e];u?u(t,i,n,s,r,h,l,c):this.box(t,i,n,s,r,h,l,c,d,o,a,f)}build(e){const t=[];this.stats={baseTris:0,nearTris:0,farTris:0,windows:0,windowTris:0,cells:0,chunks:0,detailed:this.detailed};for(const n of this.base){const s=n.build(e,"buildings");s&&(t.push(s),this.stats.baseTris+=n.tris,this.stats.chunks++)}const i=pe();for(const n of this.cells){const s=ue(n);if(!n.near.n&&!n.wins.n&&!n.far.n&&!s)continue;const r=new Me;r.name="buildings-detail",r.position.set(n.cx,40,n.cz);const h=new le;h.name="buildings-near";const l=(s?Mt.merge(n.near,n.rel):n.near).build(e,"buildings-near-walls");l&&h.add(l);const c=n.wins.build(e,i);c&&h.add(c);for(const o of h.children)o.position.set(-n.cx,-40,-n.cz),o.updateMatrix();const d=n.far.build(e,"buildings-far")||new Ie;d.position.set(-n.cx,-40,-n.cz),d.updateMatrix(),r.addLevel(h,0),r.addLevel(d,this.lodDist,.05),r.updateMatrix(),t.push(r),this.stats.nearTris+=n.near.tris+(s?n.rel.tris:0),this.stats.farTris+=n.far.tris,this.stats.windows+=n.wins.n,this.stats.windowTris+=n.wins.n*ve,this.stats.cells++}return this.stats.totalTris=this.stats.baseTris+this.stats.nearTris+this.stats.farTris+this.stats.windowTris,t}}const Ct=[],Ge=4,He=1<<17;function Xt(P){const e=Ct.pop();return e?(e.n=0,e.ni=0,e.wall=null,e.occ=null,e.hasSk=!1,e):new xt(P)}function jt(P){P instanceof xt&&!(P instanceof Mt)&&Ct.length<Ge&&P.vcap<=He&&Ct.push(P)}function l0(){const P=Ct.length;return Ct.length=0,P}class ut{constructor(){this.n=0,this.ni=0,this.wall=null}v(){return this.n++}tri(){this.ni+=3}quad(){this.ni+=6}q(){this.n+=4,this.ni+=6}poly(e){this.n+=e.length,this.ni+=3*Math.max(0,e.length-2)}lift(){}add(){this.n++}get tris(){return 0}geometry(){return null}build(){return null}}class r0 extends qe{constructor(e,t={},i="full"){super(e,{...t,grid:!1,nearDetail:i!=="low"}),this.mode=i,this.tileBase=i==="near"?new ut:Xt(4096),i!=="near"&&(this.tileBase.occ=[]),this.tileCells=new Map,this.detailedIds=[]}baseFor(){return this.tileBase}cellFor(e,t){const i=this.cellIndex(e,t);let n=this.tileCells.get(i);if(!n){const[s,r]=this.cellCentre(i),h=this.mode;n={key:i,cx:s,cz:r,near:h==="low"?new ut:Xt(2048),far:h==="near"?new ut:Xt(1024),wins:h==="low"?new ut:new me,rel:h==="low"?new ut:new Mt(512)},this.tileCells.set(i,n)}return n}*meshes(e){const t={base:null,cells:[],bytes:0,tris:0},i=s=>{if(s&&s.geometry)for(const r in s.geometry.attributes)t.bytes+=s.geometry.attributes[r].array.byteLength;s&&s.geometry&&s.geometry.index&&(t.bytes+=s.geometry.index.array.byteLength)};this.tileBase.n&&!(this.tileBase instanceof ut)&&(t.base=this.tileBase.build(e,"buildings"),i(t.base),t.tris+=this.tileBase.tris,yield),jt(this.tileBase),this.tileBase=null;const n=pe();for(const s of this.tileCells.values()){const r={key:s.key,cx:s.cx,cz:s.cz,far:null,near:null};s.far.n&&!(s.far instanceof ut)&&(r.far=s.far.build(e,"buildings-far"),r.far.position.set(-s.cx,-40,-s.cz),r.far.updateMatrix(),i(r.far),t.tris+=s.far.tris,yield);const h=ue(s);if((s.near.n||s.wins.n||h)&&!(s.near instanceof ut)){const l=new le;l.name="buildings-near";const c=(h?Mt.merge(s.near,s.rel):s.near).build(e,"buildings-near-walls");c&&(l.add(c),i(c),t.tris+=s.near.tris+(h?s.rel.tris:0)),yield;const d=s.wins.build(e,n);d&&(l.add(d),i(d),t.tris+=s.wins.n*ve,t.windows=(t.windows||0)+s.wins.n);for(const o of l.children)o.position.set(-s.cx,-40,-s.cz),o.updateMatrix();r.near=l,yield}(r.far||r.near||s.keep)&&t.cells.push(r),jt(s.far),jt(s.near)}return this.tileCells.clear(),t}}function Bt(P,e,t){const i=e[0]-P[0],n=e[1]-P[1],s=Math.hypot(i,n);if(s<.05)return null;let r=n/s,h=-i/s;t||(r=-r,h=-h);const l=t?1:0,c=t?0:1;return{ax:P[0],az:P[1],dx:i/s,dz:n/s,ox:r,oz:h,L:s,mx:(P[0]+e[0])/2,mz:(P[1]+e[1])/2,uDir0:c,uDir1:l}}function Ue(P,e,t,i,n){const s=[e,t];for(const o of i)o[2]>e&&o[2]<t&&s.push(o[2]),o[3]>e&&o[3]<t&&s.push(o[3]);s.sort((o,a)=>o-a);const r=s.filter((o,a)=>a===0||o-s[a-1]>.004);let h=null,l=0,c=null;const d=o=>{if(c)for(const[a,f]of c)n(a,f,l,o)};for(let o=0;o+1<r.length;o++){const a=r[o],f=r[o+1],u=(a+f)/2,w=i.filter(v=>v[2]<=u&&v[3]>=u).map(v=>[v[0],v[1]]).sort((v,M)=>v[0]-M[0]),x=[];let m=0;for(const[v,M]of w)v>m+.004&&x.push([m,v]),m=Math.max(m,M);P>m+.004&&x.push([m,P]);const p=x.map(v=>`${v[0].toFixed(3)}:${v[1].toFixed(3)}`).join("|");p!==h&&(d(a),h=p,l=a,c=x)}d(r[r.length-1])}function ne(P){let e=0;for(let t=0;t<P.length;t++){const i=P[t],n=P[(t+1)%P.length],s=P[(t+2)%P.length],r=(n[0]-i[0])*(s[1]-n[1])-(n[1]-i[1])*(s[0]-n[0]);if(Math.abs(r)<1e-6)continue;const h=Math.sign(r);if(e&&h!==e)return!1;e=h}return!0}function Ze(P,e){for(let t=0;t<P.length;t++){const i=P[t],n=P[(t+1)%P.length];if((i[0]-e[0])*(n[1]-e[1])-(i[1]-e[1])*(n[0]-e[0])<=0)return!1}return!0}function Pt(P){let e=0,t=[1,0];for(let i=0;i<P.length;i++){const n=P[i],s=P[(i+1)%P.length],r=s[0]-n[0],h=s[1]-n[1],l=Math.hypot(r,h);l>e&&(e=l,t=[r/l,h/l])}return t}function Xe(P){const e=Pt(P);let t=1/0,i=-1/0;for(const n of P){const s=-n[0]*e[1]+n[1]*e[0];t=Math.min(t,s),i=Math.max(i,s)}return i-t}function qt(P,e){const t=P.length,i=[];for(let n=0;n<t;n++){const s=P[(n+t-1)%t],r=P[n],h=P[(n+1)%t],l=r[0]-s[0],c=r[1]-s[1],d=Math.hypot(l,c),o=h[0]-r[0],a=h[1]-r[1],f=Math.hypot(o,a);if(d<1e-6||f<1e-6)return null;const u=-c/d,w=l/d,x=-a/f,m=o/f;let p=u+x,v=w+m;const M=Math.hypot(p,v);M<.001?(p=u,v=w):(p/=M,v/=M);const g=Math.max(.35,p*u+v*w),A=Math.min(e/g,e*2.5,d*.45,f*.45);i.push([r[0]+p*A,r[1]+v*A])}return i}function vt(P,e){const t=P.length,i=[];for(let n=0;n<t;n++){const s=P[(n+t-1)%t],r=P[n],h=P[(n+1)%t],l=r[0]-s[0],c=r[1]-s[1],d=Math.hypot(l,c)||1e-6,o=h[0]-r[0],a=h[1]-r[1],f=Math.hypot(o,a)||1e-6,u=c/d,w=-l/d,x=a/f,m=-o/f;let p=u+x,v=w+m;const M=Math.hypot(p,v);M<.001?(p=u,v=w):(p/=M,v/=M);const g=Math.max(.4,p*u+v*w),A=Math.min(e/g,e*2.5);i.push([r[0]+p*A,r[1]+v*A])}return i}function je(P,e,t,i){const n=[];for(let s=0;s<P.length;s++){const r=P[s],h=P[(s+1)%P.length];n.push(r);const l=(r[0]-e[0])*t+(r[1]-e[1])*i,c=(h[0]-e[0])*t+(h[1]-e[1])*i;if(l>1e-6&&c<-1e-6||l<-1e-6&&c>1e-6){const d=l/(l-c);n.push([r[0]+(h[0]-r[0])*d,r[1]+(h[1]-r[1])*d])}}return n}function Ke(P,e,t){const i=-t[1],n=t[0],s=l=>(l[0]-e[0])*i+(l[1]-e[1])*n,r=P.filter(l=>s(l)>=-1e-6),h=P.filter(l=>s(l)<=1e-6);return[r,h].filter(l=>l.length>=3&&Math.abs(At(l))>.1)}export{qe as B,Ht as D,xt as G,O as M,ut as N,r0 as T,ve as U,n0 as a,a0 as b,i0 as c,s0 as d,W as e,o0 as f,qt as i,Pt as l,vt as o,l0 as r,Gt as t};
