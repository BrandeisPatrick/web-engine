// Building looks: a trial of other art styles for the generated buildings, on any city with ?buildings=<name>
// (without it nothing here runs and the buildings look as before). Shader and colour work on the facade materials
// (world/Buildings.js createFacadeMaterials) only: the same geometry, tiles and textures, no new download.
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
// the look the page loaded with (style.farTint, Buildings.js farColour). A trial: delete a look's entry, or this file
// and its three lines in city-game.js, after the pick.
import { Vector3, Vector4, Color } from 'three';

const HEX = (h) => new Color(h); // sRGB hex -> linear
const PAL_MAX = 20;
export const BUILDING_LOOKS = {
  current: { label: 'Current' },
  stylized: {
    label: 'A. Clean stylized',
    palette: ['#f3efe6', '#e9dcc3', '#d8c8a8', '#c4b08e', '#cdd1d4', '#a7afb6', '#7f878f', '#565d66', '#b9583f', '#9a4733',
      '#c97b57', '#7b4b3c', '#9fbaa3', '#e3b596', '#e8d08c', '#90b2c8', '#d7917b', '#3b4047', '#bfc2c4', '#dcd8cf'],
    boost: 1.6, lift: 1.3, detail: 0.05, age: [0, 0, 0.3], wall: [-0.16, 0.8, 0.14, 0], ink: ['#2c3138', 0], trimHi: '#f2efe8',
    glass: { mix: 1, env: 0.6, streak: 0, day: 0.4, hi: '#6d98bf', lo: '#26313b' }, facade: [0, 1, 0.25],
  },
  clean: {
    label: 'B. Clean realistic',
    // per wall set (Buildings.js PBR): what is left of the photo's variation, the set it samples, its tile size (m)
    detail: { 0: 0.8, 1: 0.6, 2: 0.75, 3: 0.5, 4: 0.55, 5: 0.6, 6: 0.6, 7: 0.5, 8: 0.7, 9: 0.75, 10: 0.7, 11: 0.5 },
    layers: { 1: 6, 4: 5, 6: 5, 7: 3 }, sizes: { 0: 2.6, 2: 1.5 },
    age: [0, 0, 0.6], wall: [0, 0.92, 0, 0.5],
    glass: { mix: 0.35, env: 1.1, day: 1, hi: '#a9bccb', lo: '#5d666e' }, facade: [0.25, 1, 1],
  },
  illustrated: {
    label: 'C. Illustrated',
    palette: ['#f4ebdc', '#f1c25f', '#ea8463', '#d0513c', '#8f3a2e', '#5aa59b', '#7aae73', '#6a8dc8', '#a58ac2', '#efa3ae',
      '#cdb592', '#9aa4ae', '#7d8594', '#4b5263', '#46403f'],
    boost: 2.4, lift: 1.2, detail: 0, age: [0, 0, 0], wall: [-0.6, 0.85, 0.2, 0], ink: ['#1b2030', 0.85], trimHi: '#1b2030',
    glass: { mix: 1, env: 0.35, streak: 0.9, day: 0.15, hi: '#8cc4f0', lo: '#38557d' },
    shade: [0.8, 0.88, 1.18], sun: [1.12, 1.04, 0.92], facade: [0, 0, 0],
  },
};

// ------------------------------------------------------------------ the palette snap (vertex shader, and the far boxes)
const LUM = [0.2126, 0.7152, 0.0722];
function palette(L) {
  const lin = L.palette.map(HEX);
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

/** The building style additions of a look, before the world is built: the far boxes in its palette. */
export function lookStyle(name) {
  const L = BUILDING_LOOKS[name];
  if (!L || !L.palette) return {};
  const P = palette(L);
  return { farTint: (c, st) => (st.curtain ? c : snap(c, P, L.boost, L.lift)) };
}

// ------------------------------------------------------------------ shader patches
const V_HEAD = /* glsl */`
uniform highp sampler2DArray uPA; uniform vec3 uLkPal[${PAL_MAX}]; uniform vec3 uLkPalQ[${PAL_MAX}]; uniform vec4 uLkSnap;
varying vec4 vLk;
// a wall's own colour (its set's mean albedo x its tint x uLkSnap.w, chroma x uLkSnap.y) snapped to the look's palette: walls,
// plain surfaces and roofs (not panes, curtain walls, grates, signs, grass, fabric); a = 1 when snapped
vec4 lkSnap(float w, vec3 tint) {
  float m = floor(w / 64.0 + 0.001), p = w - 64.0 * m;
  if (uLkSnap.x < 0.5 || abs(m - 2.0) < 0.5 || m > 3.5 || abs(p - 12.0) < 0.5 || abs(p - 14.0) < 0.5) return vec4(0.0);
  vec3 c = textureLod(uPA, vec3(0.5, 0.5, p), 16.0).rgb * tint * uLkSnap.w;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  vec3 q = sqrt(max(vec3(0.0), l + (c - l) * uLkSnap.y));
  float bd = 1e9; vec3 best = c;
  for (int i = 0; i < ${PAL_MAX}; i++) {
    if (float(i) >= uLkSnap.z) break;
    vec3 d = q - uLkPalQ[i]; float e = dot(d, d);
    if (e < bd) { bd = e; best = uLkPal[i]; }
  }
  return vec4(best, 1.0);
}
`;
const F_HEAD = /* glsl */`
varying vec4 vLk;
uniform vec4 uLk[16];   // per wall set: x the set sampled, y the photo's variation kept (1 as is, 0 its mean)
uniform vec4 uLkAge;    // x dirt under cornices and sills, y rain streaks, z splash at the foot (1 = the engine's)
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
vec4 fPN = texture(uPN, vec3(fWu, lkLf));`;
const F_WALL = /* glsl */`
// ---- building looks: the wall's colour, its lines, the glass colour (samples/shared/building-looks.js)
{
  float kd = uLk[fPi].y;
  if (kd < 0.999 || vLk.a > 0.5) {
    vec3 mn = textureLod(uPA, vec3(0.5, 0.5, lkLf), 16.0).rgb;
    vec3 dt = mix(mn, fPA.rgb, kd); // the photo's patches and stains pressed toward its mean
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
function patchShader(sh, inst, miss) {
  let v = sh.vertexShader, f = sh.fragmentShader;
  v = rep(v, 'varying vec2 vFuv; varying vec2 vWuv;', `${V_HEAD}varying vec2 vFuv; varying vec2 vWuv;`, 'vertex head', miss);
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
  f = rep(f, 'diffuseColor.rgb *= fCol;', 'if (fGlass > 0.5) fEmis *= mix(1.0, uLkGlass.w, fDay);\ndiffuseColor.rgb *= fCol;', 'interior', miss);
  f = rep(f, 'reflectedLight.directDiffuse *= mix(1.0, fAO, 0.35);\n}', 'reflectedLight.directDiffuse *= mix(1.0, fAO, 0.35);\n}\nreflectedLight.indirectDiffuse *= uLkShade; reflectedLight.directDiffuse *= uLkSun;', 'light', miss);
  sh.vertexShader = v; sh.fragmentShader = f;
}

/**
 * Patch the city's facade materials (after its dress: a city's own facade patches stay) and set the look `name`.
 * Returns { names, current, label(name), set(name) }.
 */
export function applyBuildingLook(game, name) {
  const set = game.world.mat.facadeSet, U0 = set.uniforms;
  const U = {
    uLk: { value: Array.from({ length: 16 }, () => new Vector4()) },
    uLkPal: { value: Array.from({ length: PAL_MAX }, () => new Vector3()) }, uLkPalQ: { value: Array.from({ length: PAL_MAX }, () => new Vector3()) },
    uLkSnap: { value: new Vector4() }, uLkAge: { value: new Vector4() }, uLkWall: { value: new Vector4() }, uLkInk: { value: new Vector4() },
    uLkTrimHi: { value: new Vector3() }, uLkGlass: { value: new Vector4() }, uLkGlassHi: { value: new Vector3() }, uLkGlassLo: { value: new Vector3() },
    uLkShade: { value: new Vector3() }, uLkSun: { value: new Vector3() },
  };
  const miss = new Set();
  for (const [m, inst] of [[set.facade, false], [set.windows, true], [set.relief, false]]) {
    if (!m) continue;
    const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey.bind(m);
    m.onBeforeCompile = (sh, r) => {
      prev.call(m, sh, r);
      Object.assign(sh.uniforms, U);
      patchShader(sh, inst, miss);
      if (miss.size) console.warn(`[building-looks] patch points missing: ${[...miss].join(', ')}`);
    };
    m.customProgramCacheKey = () => `${prevKey()}-looks`;
    m.needsUpdate = true;
  }
  // the city's own values, put back by 'current'
  const own = { fd: U0.uFd.value.clone(), fd2: U0.uFd2.value.clone(), sizes: [...U0.uPbrSize.value] };
  const v3 = (o, h) => { const c = h ? HEX(h) : new Color(0, 0, 0); return o.set(c.r, c.g, c.b, o.w); }; // (a Vector's copy(Color) is NaN)
  const look = {
    names: Object.keys(BUILDING_LOOKS), current: null,
    label: (n) => (BUILDING_LOOKS[n] || {}).label || n,
    set(n) {
      const L = BUILDING_LOOKS[n];
      if (!L) throw new Error(`no building look '${n}' (${look.names.join(', ')})`);
      const P = L.palette ? palette(L) : null;
      U.uLkSnap.value.set(P ? 1 : 0, L.boost ?? 1, P ? P.lin.length : 0, L.lift ?? 1);
      if (P) P.lin.forEach((c, i) => { U.uLkPal.value[i].set(c.r, c.g, c.b); U.uLkPalQ.value[i].set(...P.q[i]); });
      for (let i = 0; i < 16; i++) {
        const d = typeof L.detail === 'object' ? L.detail[i] : L.detail;
        U.uLk.value[i].set((L.layers && L.layers[i]) ?? i, d ?? 1, 0, 0);
        U0.uPbrSize.value[i] = (L.sizes && L.sizes[i]) ?? own.sizes[i];
      }
      U.uLkAge.value.set(...(L.age || [1, 1, 1]), 0);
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
      U0.uFd.value.copy(own.fd); U0.uFd2.value.copy(own.fd2);
      if (L.facade) U0.uFd2.value.set(L.facade[0], L.facade[1] * own.fd2.y, L.facade[2], own.fd2.w);
      look.current = n;
      return look;
    },
  };
  return look.set(name in BUILDING_LOOKS ? name : 'current');
}
