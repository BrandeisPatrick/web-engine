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
// game.buildingLook.set(name) switches the walls near the camera (each look is a program of its own: its numbers are
// constants in it, what it leaves out is not computed, and 'current' is the city's own program); the far city's boxes keep
// the look the page loaded with (style.farTint, Buildings.js farColour). The patches find their place by the shaders'
// text: test/building-looks.mjs fails when an engine change moves one. A trial: delete a look's entry, or this file,
// its test and its three lines in city-game.js, after the pick.
import { Vector2, Color, DataTexture } from 'three';

const HEX = (h) => new Color(h); // sRGB hex -> linear
// palette, boost (its chroma), lift (its brightness): the snap; detail: what is left of the photo's variation (0: no
// photo texture at all); age: dirt under cornices and sills, rain streaks, splash at the foot (1 = the engine's), the
// city's own weathering kept; wall: floor lines (< 0 darker), the ground floor's shade, gradient up the wall, precast
// joints; ink: its colour, its strength at the foot and under cornices (frames on a light wall take it too); trimHi:
// frames on a dark wall; glass: sky colour on it, reflection, highlight streak, interior by day, the sky's two colours;
// shade, sun: multipliers on the light; facade: enableFacadeDetail's curtain-wall weathering, wall grime, own shade
export const BUILDING_LOOKS = {
  current: { label: 'Current' },
  stylized: {
    label: 'A. Clean stylized',
    palette: ['#f3efe6', '#e9dcc3', '#d8c8a8', '#c4b08e', '#cdd1d4', '#a7afb6', '#7f878f', '#565d66', '#a56a59', '#7f5347',
      '#c48a69', '#75503f', '#7bb08f', '#e3b596', '#e8d08c', '#90b2c8', '#d09b87', '#3b4047', '#bfc2c4', '#dcd8cf'],
    cities: { miami: ['#f5f0e6', '#f3e2bd', '#f1bdb6', '#ec9a82', '#f5cba8', '#f4b68c', '#a8d8c0', '#8ecdcd', '#a8c8e6', '#dcc6ee', '#f2dc8c'], // its own pastels (the ledges, darker than any wall, fall on the mint)
      nyc: ['#e6dcc8', '#cfc0a4', '#a99878', '#8c9198', '#636a72', '#3d424a', '#8d5547', '#6b433a', '#7c5c4a', '#b38d69', '#c8cbcf'] }, // limestone, brownstone, brick, soot
    boost: 1.35, lift: 1.3, detail: 0, age: [0, 0, 0.3, 0], wall: [-0.16, 0.8, 0.14, 0], ink: ['#2c3138', 0], trimHi: '#bab5aa',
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
    palette: ['#f4ebdc', '#f1c25f', '#ea8463', '#d0513c', '#8f3a2e', '#5aa59b', '#6a8dc8', '#a58ac2', '#efa3ae',
      '#e3d3b6', '#cdb592', '#9aa4ae', '#7d8594', '#4b5263', '#46403f'],
    cities: { miami: ['#fff3e0', '#ffe3b3', '#ffd45e', '#ff9d8a', '#ff9db2', '#ffb07a', '#ffc793', '#62cdb0', '#4fbcc8', '#84bdf0', '#cba8f2'] },
    boost: 2.1, lift: 1.2, detail: 0, age: [0, 0, 0, 0], wall: [-0.6, 0.85, 0.2, 0], ink: ['#1b2030', 0.85], trimHi: '#1b2030',
    glass: { mix: 1, env: 0.35, streak: 0.9, day: 0.15, hi: '#a0c6e2', lo: '#46586e' },
    shade: [0.86, 0.92, 1.1], sun: [1.12, 1.04, 0.92], facade: [0, 0, 0],
  },
};

// ------------------------------------------------------------------ the palette snap
const sq = (v) => Math.sqrt(Math.max(0, v));
const palette = (L, city) => ((L.cities && L.cities[city]) || L.palette).map((h) => { const c = HEX(h); return Object.assign(c, { q: c.toArray().map(sq) }); });
/** The palette entry nearest the linear colour times lift, its chroma times boost (compared as square roots). */
function snap(r, g, b, P, boost, lift) {
  const l = (0.2126 * r + 0.7152 * g + 0.0722 * b) * lift;
  const R = sq(l + (r * lift - l) * boost), G = sq(l + (g * lift - l) * boost), B = sq(l + (b * lift - l) * boost);
  let best = P[0], bd = Infinity;
  for (const p of P) { const e = (R - p.q[0]) ** 2 + (G - p.q[1]) ** 2 + (B - p.q[2]) ** 2; if (e < bd) { bd = e; best = p; } }
  return best;
}

/** The building style additions of a look in a city (its tag), before the world is built: the far boxes in its palette. */
export function lookStyle(name, city) {
  const L = BUILDING_LOOKS[name];
  if (!L || !L.palette) return {};
  const P = palette(L, city);
  return { farTint: (c, st) => (st.curtain ? c : snap(...c, P, L.boost, L.lift).toArray()) };
}

// The snap as a table for the shaders, by red's and blue's share of the colour (64 steps each, so a grey stays a grey) and
// its brightness (32 steps, in tiles of 8 x 4); four tables below each other: 0 walls, 1 a colour with its shade taken
// out (lkShaded), 2 the kit's trim, 3 its paint (not boosted: a brown door on a red wall stays brown).
function snapTable(L, city) {
  const P = palette(L, city), d = new Uint8Array(512 * 1024 * 4);
  [[L.boost, L.lift], [L.boost * 1.4, 1], [1, L.lift], [1, 1]].forEach(([boost, lift], t) => {
    for (let z = 0; z < 32; z++) for (let y = 0; y < 64; y++) for (let x = 0; x + y < 64; x++) {
      const s = 3 * (z / 31) ** 2, o = (((t * 4 + (z >> 3)) * 64 + y) * 512 + (z & 7) * 64 + x) * 4;
      const { q } = snap(s * x / 63, s * (63 - x - y) / 63, s * y / 63, P, boost, lift);
      d[o] = q[0] * 255 + 0.5; d[o + 1] = q[1] * 255 + 0.5; d[o + 2] = q[2] * 255 + 0.5; d[o + 3] = 255;
    }
  });
  const t = new DataTexture(d, 512, 1024); // RGBA8 (square roots), nearest, no mips
  t.needsUpdate = true;
  return t;
}
const snapGlsl = (L) => /* glsl */`
uniform highp sampler2D uLkSnap;
vec3 lkNear(vec3 c, int table) {
  float s = max(1e-4, c.r + c.g + c.b);
  ivec3 i = ivec3(vec3(c.rb / s * 63.0, min(1.0, sqrt(s / 3.0)) * 31.0) + 0.5);
  i.y = min(i.y, 63 - i.x);
  vec3 p = texelFetch(uLkSnap, ivec2((i.z & 7) * 64 + i.x, (table * 4 + (i.z >> 3)) * 64 + i.y), 0).rgb;
  return p * p;
}
vec3 lkShaded(vec3 c) { // Miami bakes the shade under its ledges into the tint: the entry of the lit colour, the shade kept
  float s = max(0.02, max(c.r, max(c.g, c.b))) / 0.9;
  return lkNear(c / s, 1) * min(1.0, s * ${fl(L.lift)});
}
`;

// ------------------------------------------------------------------ shader patches (L: the look, its numbers as constants)
const fl = (v) => v.toFixed(4);
const v3 = (c) => { const [r, g, b] = Array.isArray(c) ? c : HEX(c).toArray(); return `vec3(${fl(r)}, ${fl(g)}, ${fl(b)})`; };
const head = (L) => /* glsl */`
${L.palette ? snapGlsl(L) : ''}${L.detail ? 'uniform vec2 uLk[16]; // per wall set: x the set sampled, y the photo\'s variation kept (1 as is, 0 its mean)\n' : ''}
float lkStreak(vec2 f, float px) { // a painted highlight across a window, gone where windows are a few pixels
  float d = f.x + 0.6 * f.y - 0.62;
  return (smoothstep(-0.08, -0.04, d) - smoothstep(0.02, 0.06, d) + 0.6 * (smoothstep(0.1, 0.12, d) - smoothstep(0.15, 0.17, d))) * (1.0 - smoothstep(0.04, 0.15, px));
}
`;
const SAMPLE = 'vec2 fWu = vWuv / uPbrSize[fPi];\nvec4 fPA = texture(uPA, vec3(fWu, fPbrF));\nvec4 fPN = texture(uPN, vec3(fWu, fPbrF));';
const sample = (L) => (L.detail ? /* glsl */`
vec2 lkS = uLk[fPi]; int lkL = int(lkS.x + 0.5); fPbrF = lkS.x;
vec2 fWu = vWuv / uPbrSize[lkL];
vec4 fPA = texture(uPA, vec3(fWu, fPbrF));
vec4 fPN = texture(uPN, vec3(fWu, fPbrF));
fPA = mix(vec4(textureLod(uPA, vec3(0.5, 0.5, fPbrF), 16.0).rgb, 1.0), fPA, lkS.y); // the photo's patches and stains pressed toward its mean
fPN = mix(vec4(0.5, 0.5, 0.82, 1.0), fPN, lkS.y);` : /* glsl */`
vec2 fWu = vWuv / uPbrSize[fPi];
vec4 fPA = vec4(textureLod(uPA, vec3(0.5, 0.5, fPbrF), 16.0).rgb, 1.0); // the set's mean: no photo texture
vec4 fPN = vec4(0.5, 0.5, 0.82, 1.0);`);
// the wall's colour and its lines; by day the glass's own
const wall = (L, shaded) => {
  const [line, ground, grad, joint] = L.wall, [ink, inkA] = L.ink || ['', 0], g = L.glass;
  return /* glsl */`
// ---- building looks: the wall's colour, its lines, the glass colour (samples/shared/building-looks.js)
${L.palette ? `if ((fMode < 2 || fMode == 3) && fPi != 12 && fPi != 14) fCol = ${shaded ? 'lkShaded(fCol)' : 'lkNear(fCol, 0)'}; // walls, plain surfaces, roofs (not grass, fabric)` : ''}
if (vWall.z > 0.5 && fMode <= 1) {
  vec2 lkFw = fwidth(vFuv) + 1e-4;
  float hs = vWPos.y - vWall.x, gf = 1.0 - clamp((vFuv.y - 1.0) / lkFw.y + 0.5, 0.0, 1.0); // the ground floor
  fCol *= mix(1.0, ${fl(ground)}, gf);
  ${line ? `fCol *= 1.0 + ${fl(line)} * fPulse(vFuv.y, 0.03, lkFw.y) * smoothstep(0.6, 0.9, vFuv.y); // floor lines above it` : ''}
  ${grad ? `fCol *= 1.0 + ${fl(grad)} * (smoothstep(0.0, 40.0, hs) - 0.5);` : ''}
  ${joint ? `if (lkL == 5 && fPi == 4) fCol *= 1.0 - ${fl(joint)} * max(fPulse(vFuv.y, 0.012, lkFw.y), fPulse(vFuv.x * 0.5, 0.008, lkFw.x * 0.5)); // precast panels: a joint at each floor and every second bay` : ''}
  ${inkA ? `float od = vWall.y - vWPos.y; // under the cornice (an overhang)
  fCol = mix(fCol, ${v3(ink)}, ${fl(inkA)} * min(1.0, (1.0 - smoothstep(0.1, 0.3, hs)) + (vWall.y > -1e3 && od > -0.02 ? 1.0 - smoothstep(0.08, 0.25, od) : 0.0)));` : ''}
}
vec3 lkWall = fCol; // before the micro grain, which would tip single pixels over the frames' light or dark
vec3 lkGlassC = mix(vec3(0.025), mix(${v3(g.lo)}, ${v3(g.hi)}, smoothstep(-0.3, 0.5, dot(reflect(-fRd, fNg), fUpV))), ${fl(g.mix)} * (1.0 - uNight));
`;
};

function rep(src, a, b, what, miss) {
  if (!src.includes(a)) { miss.add(what); return src; }
  return src.replace(a, () => b);
}
const light = (L) => (L.sun ? `reflectedLight.indirectDiffuse *= ${v3(L.shade)}; reflectedLight.directDiffuse *= ${v3(L.sun)};` : '');
// a city's own weathering (Miami's, New York's) sits between the engine's and `diffuseColor`: kept by age[3], none of it
// at 0 (Miami's set also draws glass blocks and far window bays there: PLAIN, class 4 and 5, which stay)
const AGED = 'fRough = mix(fRough, 0.9, 0.4 * stk);\n  }\n#endif\n}\n', DIFFUSE = 'diffuseColor.rgb *= fCol;';

function patchFacade(sh, L, shaded, miss) {
  const [uc, stk, foot, city] = L.age, g = L.glass;
  let f = sh.fragmentShader;
  f = rep(f, 'float fHash(vec2 p)', `${head(L)}float fHash(vec2 p)`, 'head', miss);
  f = rep(f, SAMPLE, sample(L), 'sets', miss);
  f = rep(f, 'float fNStr = 1.0;', `float fNStr = 1.0;${wall(L, shaded)}`, 'wall', miss);
  if (L.trimHi) f = rep(f, 'fRough = d0.g; fMetal = d0.b; fNStr = 0.25;', `fCol = dot(lkWall, vec3(0.2126, 0.7152, 0.0722)) < 0.2 ? ${v3(L.trimHi)} : ${v3(L.ink[0])}; fMetal = 0.0; fRough = 0.5; fNStr = 0.25;`, 'frames', miss);
  f = rep(f, 'fCol = vec3(0.025);', 'fCol = lkGlassC;', 'glass', miss);
  f = rep(f, 'fEnv = 1.5;', `fEnv = ${fl(1.5 * g.env)};${g.streak ? ` fCol *= 1.0 + ${fl(g.streak)} * lkStreak(f, px);` : ''}`, 'glass reflection', miss);
  f = rep(f, 'mix(fCol0, vec3(0.025), cov)', 'mix(fCol0, lkGlassC, cov)', 'far glass', miss);
  f = rep(f, 'fCol = tint * 0.05;', `fCol = mix(tint * 0.05, lkGlassC * (0.6 + 0.8 * tint), ${fl(g.mix)});
  ${g.streak ? `{ float sx = (vWuv.x * 0.8 + vWuv.y) / 23.0; fCol *= 1.0 + ${fl(g.streak)} * fPulse(sx, 0.035, fwidth(sx) + 1e-4); }` : ''}`, 'curtain glass', miss);
  f = rep(f, 'fEnv = mix(0.6, 1.8, smoothstep(2.0, 25.0, g.y)) * envK;', `fEnv = mix(0.6, 1.8, smoothstep(2.0, 25.0, g.y)) * envK * ${fl(g.env)};`, 'curtain reflection', miss);
  if (!uc) f = rep(f, 'if (lay >= 0.0 && fMode <= 1 && vFuv.y > 1.0) {', 'if (false) {', 'drips', miss);
  f = rep(f, '(0.45 * foot + 0.15 * gf + 0.35 * uc + 0.55 * dr)', `(${fl(0.45 * foot)} * foot + 0.15 * gf + ${fl(uc)} * (0.35 * uc + 0.55 * dr))`, 'grime', miss);
  f = rep(f, 'fCol *= 1.0 - 0.14 * stk - 0.12 * gr;', `fCol *= 1.0 - ${fl(0.14 * stk)} * stk - ${fl(0.12 * foot)} * gr;`, 'streaks', miss);
  f = rep(f, '(1.0 - 0.34 * gr) * mix(vec3(1.0), vec3(0.94, 0.9, 0.84), gr)', `(1.0 - ${fl(0.34 * foot)} * gr) * mix(vec3(1.0), vec3(0.94, 0.9, 0.84), ${fl(foot)} * gr)`, 'splash', miss);
  const a = f.indexOf(AGED), b = f.indexOf(DIFFUSE);
  if (a < 0 || b < a) miss.add('city weathering');
  else {
    let own = f.slice(a + AGED.length, b);
    if (own.trim()) own = !city && !shaded ? '' : `vec3 lkCol = fCol;\n${own}if (fGlass < 0.5 && !(fMode == 3 && vInfo.x > 3.5 && vInfo.x < 5.5)) fCol = mix(lkCol, fCol, ${fl(city)});\n`;
    f = `${f.slice(0, a + AGED.length)}${own}if (fGlass > 0.5) fEmis *= mix(1.0, ${fl(g.day)}, fDay);\n${f.slice(b)}`;
  }
  if (L.sun) f = rep(f, 'reflectedLight.directDiffuse *= mix(1.0, fAO, 0.35);\n}', `reflectedLight.directDiffuse *= mix(1.0, fAO, 0.35);\n}\n${light(L)}`, 'light', miss);
  sh.fragmentShader = f;
}
// the building kit's pieces (world/BuildingKit.js): trim, frames, doors and awnings to the palette, the sheet's wear as
// the walls' photo, shop glass as the panes
function patchKit(sh, L, shaded, miss) {
  let v = sh.vertexShader, f = sh.fragmentShader;
  const d = typeof L.detail === 'object' ? L.detail[0] : L.detail, g = L.glass;
  if (L.palette) {
    v = rep(v, 'attribute vec2 aSt;', `${snapGlsl(L)}attribute vec2 aSt;`, 'kit head', miss);
    v = rep(v, 'vColor.rgb = iB * (k == 6 ? 0.85 : 1.0); }', `vColor.rgb = iB * (k == 6 ? 0.85 : 1.0);
  if (k != 4 && k != 7 && k < 9) vColor.rgb = ${shaded ? 'k > 2 ? lkShaded(vColor.rgb) : ' : ''}lkNear(vColor.rgb, k == 1 ? 0 : k < 3 ? 2 : 3); }`, 'kit tint', miss);
  }
  if (L.palette) v = rep(v, 'vStripe = iC;', 'vStripe = aMat > 7.5 && aMat < 8.5 ? lkNear(iC, 3) : iC;', 'kit stripes', miss);
  f = rep(f, 'uniform float uLamp, uNight;', 'uniform float uLkNight; uniform float uLamp, uNight;', 'kit fragment head', miss);
  f = rep(f, '#include <map_fragment>', d ? `#ifdef USE_MAP\ndiffuseColor.rgb *= mix(textureLod(map, vec2(0.5), 16.0).rgb, texture2D(map, vMapUv).rgb, ${fl(d)});\n#endif` : '', 'kit sheet', miss);
  f = rep(f, '#include <normal_fragment_maps>', d ? `#include <normal_fragment_maps>\nnormal = normalize(mix(nonPerturbedNormal, normal, ${fl(d)}));` : '', 'kit relief', miss);
  f = rep(f, 'diffuseColor.rgb = vec3(0.02, 0.025, 0.03);', `diffuseColor.rgb = mix(vec3(0.02, 0.025, 0.03), mix(${v3(g.lo)}, ${v3(g.hi)}, 0.5), ${fl(g.mix)} * (1.0 - uLkNight));`, 'kit glass', miss);
  if (L.sun) f = rep(f, '#include <aomap_fragment>\n}', `#include <aomap_fragment>\n}\n${light(L)}`, 'kit light', miss);
  sh.vertexShader = v; sh.fragmentShader = f;
}

/**
 * Patch the city's facade materials (after its dress: a city's own facade patches stay) and set the look `name`.
 * Returns { names, current, label(name), set(name), missing: the patch points not found (a Set, filled as materials compile) }.
 */
export function applyBuildingLook(game, name) {
  // the engine's facade set and a city's own (Miami's buildings.js), and the building kit that dresses each
  const W = game.world, uniq = (a) => [...new Set(a.filter(Boolean))];
  const sets = uniq([W.mat.facadeSet, ...W.plugins.map((p) => p.mats && p.mats.facade && p.mats)]);
  const kits = uniq([W.buildingKit, ...W.plugins.map((p) => p.kit)]).filter((k) => k.material);
  const U = { uLk: { value: Array.from({ length: 16 }, () => new Vector2()) }, uLkSnap: { value: null }, uLkNight: W.mat.facadeSet.uniforms.uNight };
  const miss = new Set(), mats = [];
  const look = {
    names: Object.keys(BUILDING_LOOKS), current: null, missing: miss,
    label: (n) => (BUILDING_LOOKS[n] || {}).label || n,
    set(n) {
      const L = BUILDING_LOOKS[n];
      if (!L) throw new Error(`no building look '${n}' (${look.names.join(', ')})`);
      look.current = n;
      if (U.uLkSnap.value) U.uLkSnap.value.dispose();
      U.uLkSnap.value = L.palette ? snapTable(L, game.city && game.city.tag) : null;
      // where no photo set is loaded every layer is drawn at load at its true size (Chicago): none swapped or resized
      const { layers = {}, sizes = {} } = W.tex.pbr.loaded > 0 ? L : {};
      U.uLk.value.forEach((v, i) => v.set(layers[i] ?? i, (L.detail && L.detail[i]) ?? 1));
      for (const { s, own } of kept) { // 'current': each set's own values
        s.uniforms.uPbrSize.value = own.sizes.map((v, i) => sizes[i] ?? v);
        // the engine's facade detail (Buildings.js enableFacadeDetail): curtain-wall weathering, wall grime, own shade
        const o = own.fd2; s.uniforms.uFd2.value.copy(o); if (L.facade) s.uniforms.uFd2.value.set(L.facade[0], L.facade[1] * o.y, L.facade[2], o.w);
        if (s.uniforms.uMbWeather) s.uniforms.uMbWeather.value = L.age && !L.age[3] ? 0 : own.weather; // Miami's weathering
      }
      for (const m of mats) m.needsUpdate = true;
      return look;
    },
  };
  const kept = sets.map((s) => ({ s, own: { fd2: s.uniforms.uFd2.value.clone(), sizes: [...s.uniforms.uPbrSize.value], weather: s.uniforms.uMbWeather && s.uniforms.uMbWeather.value } }));
  for (const [m, patch, shaded] of [...sets.flatMap((s) => [s.facade, s.windows, s.relief].map((m) => [m, patchFacade, s !== W.mat.facadeSet])), ...kits.map((k) => [k.material, patchKit, k !== W.buildingKit])]) {
    if (!m) continue;
    mats.push(m);
    const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey.bind(m);
    m.onBeforeCompile = (sh, r) => {
      prev.call(m, sh, r);
      Object.assign(sh.uniforms, U); // for 'current' too: three.js keeps one list of uniforms for all of a material's programs
      if (look.current === 'current') return;
      patch(sh, BUILDING_LOOKS[look.current], shaded, miss);
      if (miss.size) console.warn(`[building-looks] patch points missing: ${[...miss].join(', ')}`);
    };
    m.customProgramCacheKey = () => `${prevKey()}-look-${look.current}`;
  }
  return look.set(name in BUILDING_LOOKS ? name : 'current');
}
