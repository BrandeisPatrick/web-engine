// Building looks: a trial of other art styles for the generated buildings, on any city with ?buildings=<name>
// (without it nothing here runs and the buildings look as before). Shader and colour work only, on the facade materials
// (world/Buildings.js createFacadeMaterials, and a city's own set of them: Miami's), chained after a city's own facade
// patches, and on the building kit's pieces (world/BuildingKit.js: trim, frames, doors and awnings take the same palette as their
// wall): the same geometry, tiles and textures, no new download. Shop signs, screens, landmarks, roads and cars stay.
//   stylized     A. clean colours from one small palette (each wall's own colour snapped to its nearest entry), no
//                photo texture, floor lines, a darker ground floor, a soft gradient up the wall, crisp frames, glass
//                that shows the sky, almost no grime
//   clean        B. the photo sets as real materials: their patches and stains pressed toward each set's mean (colour
//                differs per building, never per block), true brick size, limestone for the dark stone, smooth precast
//                concrete with panel joints for the patchwork concrete, plaster for whitewashed brick, dirt only at
//                the foot, window glass tinted grey-blue rather than black
//   illustrated  C. a bold palette, ink floor lines, frames and base, glass painted with the sky and a highlight
//                streak, a cool shade side and a warm sun side
//   current      the city's own look (the knobs neutral), for an A/B in one page load
// game.buildingLook.set(name) switches the walls near the camera at once (uniforms only); the far city's boxes keep
// the look the page loaded with (style.farTint, Buildings.js farColour). The patches find their place by the shaders'
// text: test/building-looks.mjs fails when an engine change moves one. A trial: delete a look's entry, or this file,
// its test and its three lines in city-game.js, after the pick.
import { Vector3, Vector4, Color } from 'three';

const HEX = (h) => new Color(h); // sRGB hex -> linear
const PAL_MAX = 20;
export const BUILDING_LOOKS = {
  current: { label: 'Current' },
  stylized: {
    label: 'A. Clean stylized',
    palette: ['#f3efe6', '#e9dcc3', '#d8c8a8', '#c4b08e', '#cdd1d4', '#a7afb6', '#7f878f', '#565d66', '#b9583f', '#9a4733',
      '#c97b57', '#7b4b3c', '#9fbaa3', '#e3b596', '#e8d08c', '#90b2c8', '#d7917b', '#3b4047', '#bfc2c4', '#dcd8cf'],
    cities: { miami: ['#f5f0e6', '#f3e2bd', '#f1bdb6', '#ec9a82', '#f5cba8', '#a8d8c0', '#8ecdcd', '#a8c8e6', '#d6c9ee', '#f2dc8c'], // its own pastels (the ledges, darker than any wall, fall on the mint)
      nyc: ['#e6dcc8', '#cfc0a4', '#a99878', '#8c9198', '#636a72', '#3d424a', '#93503f', '#713c32', '#7c5c4a', '#b38d69', '#c8cbcf'] }, // limestone, brownstone, brick, soot
    boost: 1.6, lift: 1.3, detail: 0.05, age: [0, 0, 0.3, 0.15], wall: [-0.16, 0.8, 0.14, 0], ink: ['#2c3138', 0], trimHi: '#f2efe8',
    glass: { mix: 1, env: 0.6, streak: 0, day: 0.4, hi: '#6d98bf', lo: '#26313b' }, facade: [0, 1, 0.25],
  },
  clean: {
    label: 'B. Clean realistic',
    // per wall set (Buildings.js PBR): what is left of the photo's variation, the set it samples, its tile size (m)
    detail: { 0: 0.8, 1: 0.6, 2: 0.75, 3: 0.5, 4: 0.55, 5: 0.6, 6: 0.6, 7: 0.5, 8: 0.7, 9: 0.75, 10: 0.7, 11: 0.5 },
    layers: { 1: 6, 4: 5, 6: 5, 7: 3 }, sizes: { 0: 2.6, 2: 1.5 },
    age: [0, 0, 0.6, 0.5], wall: [0, 0.92, 0, 0.5],
    glass: { mix: 0.35, env: 1.1, day: 1, hi: '#a9bccb', lo: '#5d666e' }, facade: [0.25, 1, 1],
  },
  illustrated: {
    label: 'C. Illustrated',
    palette: ['#f4ebdc', '#f1c25f', '#ea8463', '#d0513c', '#8f3a2e', '#5aa59b', '#7aae73', '#6a8dc8', '#a58ac2', '#efa3ae',
      '#cdb592', '#9aa4ae', '#7d8594', '#4b5263', '#46403f'],
    cities: { miami: ['#fff3e0', '#ffd873', '#ff9d8a', '#ff9db2', '#ffbf94', '#62cdb0', '#4fbcc8', '#6fb4ee', '#c0a8f4'] },
    boost: 2.4, lift: 1.2, detail: 0, age: [0, 0, 0, 0], wall: [-0.6, 0.85, 0.2, 0], ink: ['#1b2030', 0.85], trimHi: '#1b2030',
    glass: { mix: 1, env: 0.35, streak: 0.9, day: 0.15, hi: '#8cc4f0', lo: '#38557d' },
    shade: [0.8, 0.88, 1.18], sun: [1.12, 1.04, 0.92], facade: [0, 0, 0],
  },
};

// ------------------------------------------------------------------ the palette snap (vertex shader, and the far boxes)
const LUM = [0.2126, 0.7152, 0.0722];
function palette(L, city) {
  const lin = ((L.cities && L.cities[city]) || L.palette).map(HEX);
  return { lin, q: lin.map((c) => [Math.sqrt(c.r), Math.sqrt(c.g), Math.sqrt(c.b)]) };
}
/** c (linear) times lift, its chroma times boost, snapped to the nearest palette entry in sqrt space: what the shader does. */
function snap(c, P, boost, lift) {
  const l = (c[0] * LUM[0] + c[1] * LUM[1] + c[2] * LUM[2]) * lift;
  const q = c.map((v) => Math.sqrt(Math.max(0, l + (v * lift - l) * boost)));
  let best = 0, bd = Infinity;
  P.q.forEach((p, i) => { const e = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2; if (e < bd) { bd = e; best = i; } });
  const o = P.lin[best];
  return [o.r, o.g, o.b];
}

/** The building style additions of a look in a city (its tag), before the world is built: the far boxes in its palette. */
export function lookStyle(name, city) {
  const L = BUILDING_LOOKS[name];
  if (!L || !L.palette) return {};
  const P = palette(L, city);
  return { farTint: (c, st) => (st.curtain ? c : snap(c, P, L.boost, L.lift)) };
}

// ------------------------------------------------------------------ shader patches
const V_SNAP = /* glsl */`
uniform vec3 uLkPal[${PAL_MAX}]; uniform vec3 uLkPalQ[${PAL_MAX}]; uniform vec4 uLkSnap;
vec3 lkNear(vec3 c, float lift, float boost) { // the palette's entry nearest c x lift, its chroma x boost
  c *= lift;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  vec3 q = sqrt(max(vec3(0.0), l + (c - l) * boost));
  float bd = 1e9; vec3 best = c;
  for (int i = 0; i < ${PAL_MAX}; i++) {
    if (float(i) >= uLkSnap.z) break;
    vec3 d = q - uLkPalQ[i]; float e = dot(d, d);
    if (e < bd) { bd = e; best = uLkPal[i]; }
  }
  return best;
}
vec3 lkShaded(vec3 c) { // Miami bakes the shade under its ledges into the tint: the entry of the lit colour, the shade kept
  float s = max(0.02, max(c.r, max(c.g, c.b))) / 0.9;
  return lkNear(c / s, 1.0, uLkSnap.y * 1.4) * min(1.0, s * uLkSnap.w);
}
`;
const V_HEAD = /* glsl */`
uniform highp sampler2DArray uPA; varying vec4 vLk;
${V_SNAP}
// a wall's own colour (its set's mean albedo x its tint) snapped to the look's palette: walls, plain surfaces and roofs
// (not panes, curtain walls, grates, signs, grass, fabric); a = 1 when snapped
vec4 lkSnap(float w, vec3 tint) {
  float m = floor(w / 64.0 + 0.001), p = w - 64.0 * m;
  if (uLkSnap.x < 0.5 || abs(m - 2.0) < 0.5 || m > 3.5 || abs(p - 12.0) < 0.5 || abs(p - 14.0) < 0.5) return vec4(0.0);
  vec3 c = textureLod(uPA, vec3(0.5, 0.5, p), 16.0).rgb * tint;
#ifdef LK_SHADED
  return vec4(lkShaded(c), 1.0);
#else
  return vec4(lkNear(c, uLkSnap.w, uLkSnap.y), 1.0);
#endif
}
`;
const F_HEAD = /* glsl */`
varying vec4 vLk;
uniform vec4 uLk[16];   // per wall set: x the set sampled, y the photo's variation kept (1 as is, 0 its mean)
uniform vec4 uLkAge;    // x dirt under cornices and sills, y rain streaks, z splash at the foot (1 = the engine's), w the city's own weathering
uniform vec4 uLkWall;   // x floor lines (< 0 darker), y the ground floor's shade, z gradient up the wall, w precast joints
uniform vec4 uLkInk;    // rgb ink (frames on a light wall), a: ink at the foot and under cornices
uniform vec3 uLkTrimHi; // frames on a dark wall (r < 0: the engine's frames)
uniform vec4 uLkGlass;  // x sky colour on the glass (0 = the engine's dark glass), y reflection, z highlight streak, w interior by day
uniform vec3 uLkGlassHi; uniform vec3 uLkGlassLo; uniform vec3 uLkShade; uniform vec3 uLkSun;
float lkStreak(vec2 f, float px) { // a painted highlight across a window, gone where windows are a few pixels
  float d = f.x + 0.6 * f.y - 0.62;
  return (smoothstep(-0.08, -0.04, d) - smoothstep(0.02, 0.06, d) + 0.6 * (smoothstep(0.1, 0.12, d) - smoothstep(0.15, 0.17, d))) * (1.0 - smoothstep(0.04, 0.15, px));
}
`;
const F_SAMPLE_OLD = 'vec2 fWu = vWuv / uPbrSize[fPi];\nvec4 fPA = texture(uPA, vec3(fWu, fPbrF));\nvec4 fPN = texture(uPN, vec3(fWu, fPbrF));';
const F_SAMPLE = /* glsl */`float lkLf = uLk[fPi].x; int lkL = int(lkLf + 0.5);
vec2 fWu = vWuv / uPbrSize[lkL];
vec4 fPA = texture(uPA, vec3(fWu, lkLf));
vec4 fPN = texture(uPN, vec3(fWu, lkLf)); fPbrF = lkLf;`;
const F_WALL = /* glsl */`
// ---- building looks: the wall's colour, its lines, the glass colour (samples/shared/building-looks.js)
{
  float kd = uLk[fPi].y;
  if (kd < 0.999 || vLk.a > 0.5) {
    vec3 mn = textureLod(uPA, vec3(0.5, 0.5, lkLf), 16.0).rgb;
    vec3 dt = fPA.rgb = mix(mn, fPA.rgb, kd); // the photo's patches and stains pressed toward its mean
    fCol = vLk.a > 0.5 ? vLk.rgb * dt / max(mn, vec3(0.02)) : dt * vTint;
    fNxy *= kd; fAO = mix(1.0, fAO, kd); fRough = mix(0.82, fRough, kd);
  }
}
vec2 lkFw = fwidth(vFuv) + 1e-4;
if (vWall.z > 0.5 && fMode <= 1) {
  float hs = vWPos.y - vWall.x;
  float fl = fPulse(vFuv.y, 0.03, lkFw.y) * smoothstep(0.6, 0.9, vFuv.y);  // floor lines above the ground floor
  float gf = 1.0 - clamp((vFuv.y - 1.0) / lkFw.y + 0.5, 0.0, 1.0);      // the ground floor
  fCol *= (1.0 + uLkWall.x * fl) * mix(1.0, uLkWall.y, gf) * (1.0 + uLkWall.z * (smoothstep(0.0, 40.0, hs) - 0.5));
  if (uLkWall.w > 0.0 && lkL == 5 && fPi == 4) // precast panels: a joint at each floor and every second bay
    fCol *= 1.0 - uLkWall.w * max(fPulse(vFuv.y, 0.012, lkFw.y), fPulse(vFuv.x * 0.5, 0.008, lkFw.x * 0.5));
  float od = vWall.y - vWPos.y; // under the cornice (an overhang)
  float ink = (1.0 - smoothstep(0.1, 0.3, hs)) + (vWall.y > -1e3 && od > -0.02 ? 1.0 - smoothstep(0.08, 0.25, od) : 0.0);
  fCol = mix(fCol, uLkInk.rgb, uLkInk.a * min(1.0, ink));
}
vec3 lkGlassC = mix(vec3(0.025), mix(uLkGlassLo, uLkGlassHi, smoothstep(-0.3, 0.5, dot(reflect(-fRd, fNg), fUpV))), uLkGlass.x * (1.0 - uNight)); // by day
`;
const F_TRIM = /* glsl */`
      if (uLkTrimHi.r >= 0.0) { fCol = dot(fCol0, vec3(0.2126, 0.7152, 0.0722)) < 0.2 ? uLkTrimHi : uLkInk.rgb; fMetal = 0.0; fRough = 0.5; }`;
const F_CURTAIN = /* glsl */`fCol = mix(tint * 0.05, lkGlassC * (0.6 + 0.8 * tint), uLkGlass.x);
  { float sx = (vWuv.x * 0.8 + vWuv.y) / 23.0; fCol *= 1.0 + uLkGlass.z * fPulse(sx, 0.035, fwidth(sx) + 1e-4); }`;

function rep(src, a, b, what, miss) {
  if (!src.includes(a)) { miss.add(what); return src; }
  return src.replace(a, b);
}
// a city's own weathering (Miami's, New York's: chained between the engine's and `diffuseColor`), kept by uLkAge.w; not
// on glass, nor where it draws the surface itself (Miami's glass blocks and far window bays: PLAIN, class 4 and 5)
const F_CITY = 'fRough = mix(fRough, 0.9, 0.4 * stk);\n  }\n#endif\n}\n';
const F_CITY_END = 'if (fGlass < 0.5 && !(fMode == 3 && vInfo.x > 3.5 && vInfo.x < 5.5)) fCol = mix(lkCol, fCol, uLkAge.w);\n';
const F_LIGHT = 'reflectedLight.indirectDiffuse *= uLkShade; reflectedLight.directDiffuse *= uLkSun;';
const F_KIT_HEAD = 'uniform vec4 uLk[16]; uniform vec4 uLkSnap; uniform vec4 uLkGlass; uniform vec3 uLkGlassHi; uniform vec3 uLkGlassLo; uniform vec3 uLkShade; uniform vec3 uLkSun; uniform float uLkNight;\n';
// the building kit's pieces (world/BuildingKit.js): trim, frames, doors and awnings to the palette (only brick, which
// must match its wall, with the walls' boost: a brown door on a red wall stays brown), the sheet's wear as the walls'
// photo, shop glass as the panes
function patchKit(sh, shaded, miss) {
  let v = sh.vertexShader, f = sh.fragmentShader;
  v = rep(v, 'attribute vec2 aSt;', `${V_SNAP}attribute vec2 aSt;`, 'kit head', miss);
  v = rep(v, 'vColor.rgb = iB * (k == 6 ? 0.85 : 1.0); }', `vColor.rgb = iB * (k == 6 ? 0.85 : 1.0);
  if (uLkSnap.x > 0.5 && k != 4 && k != 7 && k < 9) vColor.rgb = ${shaded ? 'k > 2 ? lkShaded(vColor.rgb) : ' : ''}lkNear(vColor.rgb, k < 3 ? uLkSnap.w : 1.0, k == 1 ? uLkSnap.y : 1.0); }`, 'kit tint', miss);
  f = rep(f, 'uniform float uLamp, uNight;', `${F_KIT_HEAD}uniform float uLamp, uNight;`, 'kit fragment head', miss);
  f = rep(f, '#include <map_fragment>', `#ifdef USE_MAP
{ vec3 mn = textureLod(map, vec2(0.5), 16.0).rgb; diffuseColor.rgb *= mix(mn, texture2D(map, vMapUv).rgb, uLk[0].y) / (uLkSnap.x > 0.5 ? mn : vec3(1.0)); }
#endif`, 'kit sheet', miss);
  f = rep(f, '#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(nonPerturbedNormal, normal, uLk[0].y));', 'kit relief', miss);
  f = rep(f, 'diffuseColor.rgb = vec3(0.02, 0.025, 0.03);', 'diffuseColor.rgb = mix(vec3(0.02, 0.025, 0.03), mix(uLkGlassLo, uLkGlassHi, 0.5), uLkGlass.x * (1.0 - uLkNight));', 'kit glass', miss);
  f = rep(f, '#include <aomap_fragment>\n}', `#include <aomap_fragment>\n}\n${F_LIGHT}`, 'kit light', miss);
  sh.vertexShader = v; sh.fragmentShader = f;
}
function patchShader(sh, inst, shaded, miss) {
  let v = sh.vertexShader, f = sh.fragmentShader;
  v = rep(v, 'varying vec2 vFuv; varying vec2 vWuv;', `${shaded ? '#define LK_SHADED\n' : ''}${V_HEAD}varying vec2 vFuv; varying vec2 vWuv;`, 'vertex head', miss);
  v = inst ? rep(v, 'vTint = iTint;', 'vTint = iTint; vLk = aPart > 0.5 ? lkSnap(iInfo.w, iTint) : vec4(0.0);', 'unit tint', miss)
    : rep(v, 'vTint = aTint;', 'vTint = aTint; vLk = lkSnap(aInfo.w, aTint);', 'tint', miss);
  f = rep(f, 'float fHash(vec2 p)', `${F_HEAD}float fHash(vec2 p)`, 'head', miss);
  f = rep(f, F_SAMPLE_OLD, F_SAMPLE, 'sets', miss);
  f = rep(f, 'float fNStr = 1.0;', `float fNStr = 1.0;${F_WALL}`, 'wall', miss);
  f = rep(f, 'fRough = d0.g; fMetal = d0.b; fNStr = 0.25;', `fRough = d0.g; fMetal = d0.b; fNStr = 0.25;${F_TRIM}`, 'frames', miss);
  f = rep(f, 'fCol = vec3(0.025);', 'fCol = lkGlassC;', 'glass', miss);
  f = rep(f, 'fEnv = 1.5;', 'fEnv = 1.5 * uLkGlass.y; fCol *= 1.0 + uLkGlass.z * lkStreak(f, px);', 'glass reflection', miss);
  f = rep(f, 'mix(fCol0, vec3(0.025), cov)', 'mix(fCol0, lkGlassC, cov)', 'far glass', miss);
  f = rep(f, 'fCol = tint * 0.05;', F_CURTAIN, 'curtain glass', miss);
  f = rep(f, 'fEnv = mix(0.6, 1.8, smoothstep(2.0, 25.0, g.y)) * envK;', 'fEnv = mix(0.6, 1.8, smoothstep(2.0, 25.0, g.y)) * envK * uLkGlass.y;', 'curtain reflection', miss);
  f = rep(f, '(0.45 * foot + 0.15 * gf + 0.35 * uc + 0.55 * dr)', '(0.45 * foot * uLkAge.z + 0.15 * gf + (0.35 * uc + 0.55 * dr) * uLkAge.x)', 'grime', miss);
  f = rep(f, 'fCol *= 1.0 - 0.14 * stk - 0.12 * gr;', 'fCol *= 1.0 - 0.14 * stk * uLkAge.y - 0.12 * gr * uLkAge.z;', 'streaks', miss);
  f = rep(f, '(1.0 - 0.34 * gr) * mix(vec3(1.0), vec3(0.94, 0.9, 0.84), gr)', '(1.0 - 0.34 * gr * uLkAge.z) * mix(vec3(1.0), vec3(0.94, 0.9, 0.84), gr * uLkAge.z)', 'splash', miss);
  f = rep(f, F_CITY, `${F_CITY}vec3 lkCol = fCol;\n`, 'city weathering', miss);
  f = rep(f, 'diffuseColor.rgb *= fCol;', `${F_CITY_END}if (fGlass > 0.5) fEmis *= mix(1.0, uLkGlass.w, fDay);\ndiffuseColor.rgb *= fCol;`, 'interior', miss);
  f = rep(f, 'reflectedLight.directDiffuse *= mix(1.0, fAO, 0.35);\n}', 'reflectedLight.directDiffuse *= mix(1.0, fAO, 0.35);\n}\n' + F_LIGHT, 'light', miss);
  sh.vertexShader = v; sh.fragmentShader = f;
}

/**
 * Patch the city's facade materials (after its dress: a city's own facade patches stay) and set the look `name`.
 * Returns { names, current, label(name), set(name), missing: the patch points not found (a Set, filled as materials compile) }.
 */
export function applyBuildingLook(game, name) {
  // the engine's facade set and a city's own (Miami's buildings.js), and the building kit that dresses each
  const W = game.world, own = [W, ...W.plugins], uniq = (a) => [...new Set(a.filter(Boolean))];
  const sets = uniq([W.mat.facadeSet, ...own.map((p) => p.mats && p.mats.facade && p.mats)]);
  const kits = uniq([W.buildingKit, ...W.plugins.map((p) => p.kit)]).filter((k) => k.material);
  const U = {
    uLk: { value: Array.from({ length: 16 }, () => new Vector4()) },
    uLkPal: { value: Array.from({ length: PAL_MAX }, () => new Vector3()) }, uLkPalQ: { value: Array.from({ length: PAL_MAX }, () => new Vector3()) },
    uLkSnap: { value: new Vector4() }, uLkAge: { value: new Vector4() }, uLkWall: { value: new Vector4() }, uLkInk: { value: new Vector4() },
    uLkTrimHi: { value: new Vector3() }, uLkGlass: { value: new Vector4() }, uLkGlassHi: { value: new Vector3() }, uLkGlassLo: { value: new Vector3() },
    uLkShade: { value: new Vector3() }, uLkSun: { value: new Vector3() },
  };
  U.uLkNight = W.mat.facadeSet.uniforms.uNight;
  const miss = new Set();
  for (const [m, patch] of [...sets.flatMap((s) => [s.facade, s.windows, s.relief].map((m, i) => [m, (sh) => patchShader(sh, i === 1, s !== W.mat.facadeSet, miss)])),
    ...kits.map((k) => [k.material, (sh) => patchKit(sh, k !== W.buildingKit, miss)])]) {
    if (!m) continue;
    const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey.bind(m);
    m.onBeforeCompile = (sh, r) => {
      prev.call(m, sh, r);
      Object.assign(sh.uniforms, U);
      patch(sh);
      if (miss.size) console.warn(`[building-looks] patch points missing: ${[...miss].join(', ')}`);
    };
    m.customProgramCacheKey = () => `${prevKey()}-looks`;
    m.needsUpdate = true;
  }
  // each set's own values, put back by 'current'
  for (const s of sets) s.lk = { fd2: s.uniforms.uFd2.value.clone(), sizes: [...s.uniforms.uPbrSize.value] };
  const photo = W.tex.pbr.loaded > 0; // else every layer is drawn at load at its true size (Chicago): no set swapped or resized
  const v3 = (o, h) => { const c = h ? HEX(h) : new Color(0, 0, 0); return o.set(c.r, c.g, c.b, o.w); }; // (a Vector's copy(Color) is NaN)
  const look = {
    names: Object.keys(BUILDING_LOOKS), current: null, missing: miss,
    label: (n) => (BUILDING_LOOKS[n] || {}).label || n,
    set(n) {
      const L = BUILDING_LOOKS[n];
      if (!L) throw new Error(`no building look '${n}' (${look.names.join(', ')})`);
      const P = L.palette ? palette(L, game.city && game.city.tag) : null;
      U.uLkSnap.value.set(P ? 1 : 0, L.boost ?? 1, P ? P.lin.length : 0, L.lift ?? 1);
      if (P) P.lin.forEach((c, i) => { U.uLkPal.value[i].set(c.r, c.g, c.b); U.uLkPalQ.value[i].set(...P.q[i]); });
      const { layers = {}, sizes = {} } = photo ? L : {};
      for (let i = 0; i < 16; i++) {
        const d = typeof L.detail === 'object' ? L.detail[i] : L.detail;
        U.uLk.value[i].set(layers[i] ?? i, d ?? 1, 0, 0);
        for (const s of sets) s.uniforms.uPbrSize.value[i] = sizes[i] ?? s.lk.sizes[i];
      }
      U.uLkAge.value.set(...(L.age || [1, 1, 1, 1]));
      U.uLkWall.value.set(...(L.wall || [0, 1, 0, 0]));
      const ink = L.ink || ['#000000', 0];
      v3(U.uLkInk.value, ink[0]); U.uLkInk.value.w = ink[1];
      if (L.trimHi) v3(U.uLkTrimHi.value, L.trimHi); else U.uLkTrimHi.value.set(-1, -1, -1);
      const g = L.glass || {};
      U.uLkGlass.value.set(g.mix ?? 0, g.env ?? 1, g.streak ?? 0, g.day ?? 1);
      v3(U.uLkGlassHi.value, g.hi); v3(U.uLkGlassLo.value, g.lo);
      U.uLkShade.value.set(...(L.shade || [1, 1, 1])); U.uLkSun.value.set(...(L.sun || [1, 1, 1]));
      // the engine's facade detail (Buildings.js enableFacadeDetail): curtain-wall weathering, wall grime, each
      // building's own shade; the city's values for 'current'
      for (const s of sets) { const o = s.lk.fd2; s.uniforms.uFd2.value.copy(o); if (L.facade) s.uniforms.uFd2.value.set(L.facade[0], L.facade[1] * o.y, L.facade[2], o.w); }
      look.current = n;
      return look;
    },
  };
  return look.set(name in BUILDING_LOOKS ? name : 'current');
}
