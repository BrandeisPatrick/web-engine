// The ground where the driver looks (WORLD_STANDARD section 7): the walk material of the sidewalks, the lawn shading of
// the parks and verges, and the car parks' layout (bays, wheel stops, accessible bays). Everything is procedural: no
// texture is downloaded for it.
//   createWalkMaterial(pbr, style)  the sidewalks' material (RoadNetwork's walk buffer: uv along / across the street,
//       aWalk = metres to the kerb line and to the frontage, WALK kind). Concrete flags from the kerb back (a pour's
//       tone every three, replaced, cracked and settled flags, tooled joints, broom finish near), a brick band along
//       a main street's kerb, a granite or concrete kerb (stones with joints, a worn arris, tyre scuffs and road grime
//       on the face), wear on the walking line and grime at the building line, gum, stains, utility covers and
//       asphalt-patched flags, kerb ramps in newer concrete. Relief as a derivative bump that
//       fades with the pixel's footprint, so nothing shimmers far away.
//   LAWN (GLSL)  a mown lawn's green from a grass photo's detail: MapWorld's park grass and Shore's verge grass.
//   layoutLot(ring, holes, free, aisles)  one car park's bays: a row either side of each of its mapped aisles (the
//       map's lot.a), or with none rows in its minimum-area rectangle (90 degree bays both sides of two-way aisles,
//       cross aisles at the ends): the road shader draws the bays from each layout's frame (RoadMaterial mode 4),
//       lotDetail() the wheel stops and the accessible bays' marks.
//   GroundDecals, treePits()  flat decals from one drawn atlas (accessible bays, their hatched aisles, tree grates and
//       open pits in a brick border), polygon-offset over the surface under them.
// style: { flag (m), band (m, 0: none), kerb: 'granite' | 'concrete', covers (utility covers in the walk), pits (tree
//   pits), tone and brick (linear RGB) }; city presets in WALK_STYLES.
import * as THREE from 'three';
import { GROUND } from './standard.js';
import { PBR } from './FacadeTextures.js';
import { pointInPoly } from './geom.js';

/** Per-city walk styles (MapWorld `ground: { walk: <name or object> }`); pits: tree pits under the street trees. */
export const WALK_STYLES = {
  default: { flag: GROUND.flag, band: 0, kerb: 'concrete', covers: true, pits: true, tone: [0.4, 0.39, 0.37], brick: [0.3, 0.12, 0.07] },
  // Atlanta: Stone Mountain granite kerbs, a brick band along Peachtree's kind of main street
  atlanta: { flag: GROUND.flag, band: 1.0, kerb: 'granite', covers: true, tone: [0.36, 0.35, 0.33], brick: [0.17, 0.08, 0.055] },
  // New York: 5 ft flags, granite kerbs (the street kit lays its own stones and covers over the straight runs)
  nyc: { flag: 1.524, band: 0, kerb: 'granite', covers: false, pits: false, tone: [0.31, 0.305, 0.297] },
};

const NOISE = /* glsl */`
float gHash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float gNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gHash(i), gHash(i + vec2(1.0, 0.0)), f.x), mix(gHash(i + vec2(0.0, 1.0)), gHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
// a line |d| < w, box-filtered by the pixel footprint aa (fades to its mean coverage when thinner than a pixel)
float gThin(float d, float w, float aa) { aa = max(aa, 1e-4); return clamp((w + aa - abs(d)) / (2.0 * aa), 0.0, 1.0) * min(1.0, w / aa); }
// three's perturbNormalArb under its own name
vec3 gBump(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDir) {
  vec3 vSigmaX = normalize(dFdx(surf_pos)), vSigmaY = normalize(dFdy(surf_pos)), vN = surf_norm;
  vec3 R1 = cross(vSigmaY, vN), R2 = cross(vN, vSigmaX);
  float fDet = dot(vSigmaX, R1) * faceDir;
  vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2), b = abs(fDet) * surf_norm - vGrad;
  // (edge on, at the horizon, the pixel's two steps are one line: 0 / 0. One such pixel in a reflection probe is blurred over the whole of it)
  float d = dot(b, b); return d > 0.0 ? b * inversesqrt(d) : surf_norm;
}
`;

// the walk: sets gC (albedo), gH (relief, mm), gR (roughness), gTilt (a settled flag's slope)
const WALK_FRAG = /* glsl */`
vec3 gC; float gH = 0.0, gR = 0.86; vec2 gTilt = vec2(0.0);
{
  float kind = floor(vWalk.z + 0.5), main = step(7.5, kind); kind -= 8.0 * main;
  float kd = vWalk.x, fd = vWalk.y;
  vec2 w = vWalkUv, P = vGP.xz;
  float fw = max(fwidth(w.x), fwidth(w.y)) + 1e-4, aa = fw * 0.6;
  float near = 1.0 - smoothstep(0.012, 0.05, fw);   // a pixel under ~2 cm: the finest detail
  // the grain: a fine render's texel over its mean (the smallest mip)
  float agg = texture(uGA, vec3((kind > 3.5 ? vec2(w.x, vGP.y) : P) / uGSize, uGLayer)).g / max(textureLod(uGA, vec3(0.5, 0.5, uGLayer), 12.0).g, 0.02);
  float n1 = gNoise(P * 0.09), n2 = gNoise(P * 0.55 + 4.1), n3 = gNoise(P * 2.3 + 9.3);
  float kW = ${GROUND.kerb.w.toFixed(2)}, band = main * uBand;
  vec3 tone = uTone * (0.86 + 0.22 * n1) * (0.95 + 0.1 * n2);
  gC = tone;
  if (kind > 3.5) { // ---- faces: kerb face (and its arris), back face, end caps; w = (along, height)
    float stone, j;
    if (uKerbG > 0.5) { float i = floor(w.x / 2.0), j0 = (i + 0.3 * (gHash(vec2(i, 5.1)) - 0.5)) * 2.0, j1 = (i + 1.0 + 0.3 * (gHash(vec2(i + 1.0, 5.1)) - 0.5)) * 2.0;
      j = min(abs(w.x - j0), abs(w.x - j1)); stone = w.x < j0 ? i - 1.0 : i; }
    else { j = abs((fract(w.x / 3.0 + 0.5) - 0.5) * 3.0); stone = floor(w.x / 3.0 + 0.5); }
    vec3 granite = vec3(0.3, 0.3, 0.3) * (0.85 + 0.3 * gHash(vec2(stone, 2.0))) * (1.0 + near * 0.5 * (gHash(floor(vec2(w.x, w.y) * 70.0)) - 0.5));
    gC = mix(tone * 1.04 * (0.92 + 0.16 * gHash(vec2(stone, 2.0))), granite, uKerbG) * mix(1.0, agg, 0.35);
    gC *= 1.0 - 0.55 * gThin(j, 0.004, aa) * step(-0.1, w.y);
    float foot = 1.0 - smoothstep(0.035, 0.11, w.y);                   // road grime toward the gutter
    gC *= 1.0 - 0.5 * foot * (0.7 + 0.3 * n3);
    float scuff = step(0.72, gHash(vec2(floor(w.x / 1.7), 7.0))) * (1.0 - smoothstep(0.02, 0.05, abs(w.y - 0.075))) * smoothstep(0.35, 0.7, gNoise(vec2(w.x * 2.2, 3.0)));
    gC = mix(gC, vec3(0.025), 0.75 * scuff);                           // tyre rubber on the face
    gC *= 1.0 - 0.35 * (1.0 - smoothstep(-0.4, 0.0, w.y));            // the back face's foot in the ground
    gR = mix(0.9, 0.7, uKerbG) * (1.0 - 0.2 * scuff);
    gH = -0.8 * gThin(j, 0.004, aa);
#ifdef WALK_WORN
    { float chip = gChip(w.x, ${GROUND.kerb.h.toFixed(2)} - w.y, j) * step(0.05, w.y); gC = mix(gC, gC * 0.45 + 0.012, chip); gH -= 4.0 * chip; gR = mix(gR, 0.95, chip); }
#endif
  } else {
    // ---- tops: kerb stone, brick band, flags (w = along, across from the paved edge; a corner: its first arm's frame)
    float kerb = 1.0 - smoothstep(kW - aa, kW + aa, kd);
    float inBand = band > 0.0 ? (1.0 - kerb) * (1.0 - smoothstep(kW + band - aa, kW + band + aa, kd)) : 0.0;
    float isRamp = step(0.5, kind) * step(kind, 1.5);
    // flags from the back of the kerb (or the band)
    vec2 q = vec2(w.x, w.y - kW - band) / uFlag, f = fract(q), id = floor(q);
    float pour = gHash(vec2(floor(id.x / 3.0), id.y + 17.0)), h = gHash(id + 0.37), h2 = gHash(id + 7.3);
    float ex = min(f.x, 1.0 - f.x) * uFlag, ey = min(f.y, 1.0 - f.y) * uFlag, e = min(ex, ey);
    float joint = gThin(e, 0.005, aa) * (1.0 - isRamp);
    float halo = (1.0 - smoothstep(0.008, 0.06, e)) * (1.0 - isRamp);
    float fresh = step(h, 0.06), asp = step(0.985, h2) * (1.0 - fresh);
    vec3 flag = tone * (0.88 + 0.2 * pour) * (0.95 + 0.1 * h) * mix(1.0, 1.18, fresh) * mix(1.0, agg, 0.45);
    flag *= 1.0 - 0.45 * joint - 0.1 * halo;
    // broom finish: fine grooves across the walk (relief only, near)
    float broom = near * (gNoise(vec2(w.x * 90.0, w.y * 0.8)) - 0.5);
    // a cracked flag: one wandering line across it
    float cracked = step(0.88, h) * (1.0 - fresh) * (1.0 - isRamp);
    vec2 cd = normalize(vec2(1.0, h2 * 2.0 - 1.0));
    float dl = (dot(f - 0.5, vec2(-cd.y, cd.x)) + (gNoise(q * 9.0) - 0.5) * 0.06) * uFlag;
    float crack = cracked * gThin(dl, 0.0025, aa);
    flag *= 1.0 - 0.55 * crack;
    // an asphalt patch where a flag was dug up and never replaced
    flag = mix(flag, vec3(0.05, 0.048, 0.045) * (0.8 + 0.4 * n3), asp * (1.0 - smoothstep(-0.02, 0.0, -e)));
    // the walking line (polished, a shade lighter), grime along the building line, gum, stains
    float W = kd + fd, mid = kW + band + (W - kW - band) * 0.5;
    float walkLine = (1.0 - smoothstep(0.25, 0.9, abs(kd - mid))) * step(1.2, W - kW - band);
    float wall = (1.0 - smoothstep(0.0, 0.35, fd)) * step(0.3, W);
    flag *= (1.0 + 0.06 * walkLine) * (1.0 - 0.3 * wall * (0.7 + 0.3 * n3));
    vec2 gq = P * 7.0; float gum = near * step(0.99 - 0.006 * walkLine, gHash(floor(gq))) * (1.0 - smoothstep(0.08, 0.2, length(fract(gq) - 0.5)));
    float stain = smoothstep(0.7, 0.84, gNoise(P * 1.1 + 21.0) * 0.6 + gNoise(P * 3.7) * 0.4);
    flag *= (1.0 - 0.5 * gum) * (1.0 - 0.18 * stain);
    // utility covers in the walk (a meter box by the kerb, a valve, a vault lid by the frontage)
    float cov = 0.0, covRim = 0.0;
    if (uCovers > 0.5 && kind < 0.5) {
      float ci = floor(w.x / 11.0), hc = gHash(vec2(ci, 3.7 + main));
      float cs = (ci + 0.25 + 0.5 * gHash(vec2(ci, 9.1))) * 11.0, du = w.x - cs;
      if (hc < 0.3) { // a meter box 0.45 x 0.3 m beside the kerb
        float dv = kd - kW - band - 0.45;
        float r = max(abs(du) - 0.225, abs(dv) - 0.15);
        cov = 1.0 - smoothstep(-aa, aa, r); covRim = gThin(r + 0.02, 0.02, aa);
      } else if (hc < 0.42) { // a round valve cover
        float r = length(vec2(du, kd - kW - band - 0.6)) - 0.14;
        cov = 1.0 - smoothstep(-aa, aa, r); covRim = gThin(r + 0.015, 0.015, aa);
      } else if (hc < 0.5 && W - kW - band > 2.6) { // a vault lid by the frontage
        float r = max(abs(du) - 0.6, abs(fd - 0.9) - 0.45);
        cov = 1.0 - smoothstep(-aa, aa, r); covRim = gThin(r + 0.03, 0.03, aa);
      }
    }
    // brick band: running bond along the street, a soldier course on both edges
    vec3 brick = vec3(0.0); float bj = 0.0;
    if (inBand > 0.0) {
      float bv = kd - kW, sold = step(bv, 0.2) + step(band - 0.2, bv);
      vec2 bq = sold > 0.5 ? vec2(w.x / 0.1, bv / 0.2) : vec2(w.x / 0.2, (bv - 0.2) / 0.1);
      bq.x += sold > 0.5 ? 0.0 : step(1.0, mod(floor(bq.y), 2.0)) * 0.5;
      vec2 bf = fract(bq), bid = floor(bq) + sold * 31.0;
      float be = min(min(bf.x, 1.0 - bf.x) * (sold > 0.5 ? 0.1 : 0.2), min(bf.y, 1.0 - bf.y) * (sold > 0.5 ? 0.2 : 0.1));
      bj = gThin(be, 0.004, aa);
      brick = uBrick * (0.75 + 0.45 * gHash(bid)) * (0.9 + 0.2 * n2) * mix(1.0, agg, 0.3) * (1.0 - 0.6 * bj);
      brick *= (1.0 + 0.08 * walkLine) * (1.0 - 0.4 * gum);
    }
    // kerb stone top: granite (speckled, stones 1.7 - 2.3 m) or concrete (joints every 3 m, the gutter pan's); a worn
    // lighter arris along the road
    float i = floor(w.x / 2.0), j0 = (i + 0.3 * (gHash(vec2(i, 5.1)) - 0.5)) * 2.0, j1 = (i + 1.0 + 0.3 * (gHash(vec2(i + 1.0, 5.1)) - 0.5)) * 2.0;
    float kj = uKerbG > 0.5 ? min(abs(w.x - j0), abs(w.x - j1)) : abs((fract(w.x / 3.0 + 0.5) - 0.5) * 3.0);
    float kst = uKerbG > 0.5 ? (w.x < j0 ? i - 1.0 : i) : floor(w.x / 3.0 + 0.5);
    float kjl = gThin(kj, 0.004, aa) * step(kind, 0.5);
    vec3 granite = vec3(0.32, 0.32, 0.315) * (0.88 + 0.24 * gHash(vec2(kst, 2.0))) * (1.0 + near * 0.6 * (gHash(floor(P * 70.0)) - 0.5));
    vec3 kc = mix(tone * 1.06 * (0.93 + 0.14 * gHash(vec2(kst, 2.0))) * mix(1.0, agg, 0.4), granite, uKerbG);
    kc *= (1.0 + 0.2 * (1.0 - smoothstep(0.0, 0.05, kd))) * (1.0 - 0.55 * kjl);
    // ramps: newer concrete, no flags, broom grooves
    vec3 ramp = tone * 1.1 * mix(1.0, agg, 0.3);
    gC = mix(flag, ramp, isRamp);
    gC = mix(gC, brick, inBand);
    gC = mix(gC, kc, kerb);
    gC = mix(gC, vec3(0.06, 0.06, 0.058) * (0.8 + 0.4 * gHash(floor(w * 14.0))), cov);
    gC *= 1.0 - 0.6 * covRim;
    gR = mix(mix(mix(0.86 - 0.12 * walkLine, 0.9, asp), 0.92, inBand), mix(0.86, 0.66, uKerbG), kerb);
    gR = mix(gR, 0.55, cov);
    gH = (1.0 - kerb) * (-1.2 * joint * (1.0 - inBand) - 0.8 * bj * inBand - 0.8 * crack + 0.25 * broom * (1.0 - inBand) + 0.6 * cov - 1.2 * covRim) - 0.8 * kjl * kerb;
#ifdef WALK_WORN
    { float chip = gChip(w.x, kd, kj) * kerb * step(kind, 0.5); gC = mix(gC, gC * 0.45 + 0.012, chip); gH -= 4.0 * chip; gR = mix(gR, 0.95, chip); }
#endif
    float settled = step(0.84, h2) * (1.0 - inBand) * (1.0 - kerb) * (1.0 - isRamp);
    gTilt = settled * (vec2(gHash(id + 3.1), gHash(id + 9.4)) - 0.5) * 0.05;
  }
  gH += (agg - 1.0) * 0.3 * near; // the grain as relief, near only
}
`;

/** A walk style: a WALK_STYLES name (true: the default) or fields over the default. */
export function walkStyle(style) {
  return { ...WALK_STYLES.default, ...(typeof style === 'string' ? WALK_STYLES[style] : typeof style === 'object' ? style : null) };
}

/**
 * The sidewalks' material: MeshStandardMaterial patched with the walk (no texture of its own; the stucco render of the
 * PBR array as the concrete's grain when there is one). Its uniforms are `material.userData.walk` (uTone, uBand, ...).
 * @param {{ albedo: THREE.DataArrayTexture, sizes: number[] } | null} pbr
 * @param {object | string} [style] WALK_STYLES name or { flag, band, kerb, covers, pits, tone, brick, worn (chipped
 *   kerb arrises: WORLD_STANDARD 10) }
 */
export function createWalkMaterial(pbr, style = 'default') {
  const S = walkStyle(style);
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  if (S.worn) m.defines.WALK_WORN = 1;
  let grain = pbr && pbr.albedo;
  if (!grain) { grain = new THREE.DataArrayTexture(new Uint8Array([128, 128, 128, 255]), 1, 1, 1); grain.needsUpdate = true; }
  const U = {
    uGA: { value: grain }, uGLayer: { value: pbr ? PBR.STUCCO_A : 0 }, uGSize: { value: (pbr && pbr.sizes[PBR.STUCCO_A]) || 3 },
    uFlag: { value: S.flag }, uBand: { value: S.band }, uKerbG: { value: S.kerb === 'granite' ? 1 : 0 }, uCovers: { value: S.covers ? 1 : 0 },
    uTone: { value: new THREE.Vector3(...S.tone) }, uBrick: { value: new THREE.Vector3(...S.brick) },
  };
  m.userData.walk = U;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aWalk; varying vec3 vWalk; varying vec2 vWalkUv; varying vec3 vGP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWalk = aWalk; vWalkUv = uv * 6.0;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvGP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform highp sampler2DArray uGA; uniform float uGLayer, uGSize, uFlag, uBand, uKerbG, uCovers; uniform vec3 uTone, uBrick;
varying vec3 vWalk; varying vec2 vWalkUv; varying vec3 vGP;
${NOISE}
#ifdef WALK_WORN
// a kerb's chipped arris (style.worn): bites out of the edge here and there, more at a stone's joint (x along, d below
// or behind the arris, j to the joint; m)
float gChip(float x, float d, float j) {
  float c = floor(x / 0.31), bw = 0.03 + 0.07 * gHash(vec2(c, 13.0)), at = step(j, 0.16);
  float u = 1.0 - abs(x - (c + 0.3 + 0.4 * gHash(vec2(c, 12.0))) * 0.31) / bw;
  return step(0.78 - 0.3 * at, gHash(vec2(c, 11.0))) * smoothstep(0.0, 0.25, u - d / (0.012 + 0.034 * gHash(vec2(c, 14.0))) - 0.4 * gNoise(vec2(x, d) * 55.0));
}
#endif`)
      .replace('#include <map_fragment>', `${WALK_FRAG}\ndiffuseColor.rgb *= gC;\n#include <map_fragment>`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = gR;
#ifdef ENGINE_GBUFFER
engineGbRoughness = roughnessFactor;
#endif`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ // relief (gH, mm) as a derivative bump, fading out by the pixel's footprint; a settled flag's tilt
  vec2 dH = vec2(dFdx(gH), dFdy(gH)) * 0.002 * (1.0 - smoothstep(0.01, 0.04, fwidth(vWalkUv.x)));
  normal = gBump(-vViewPosition, normal, clamp(dH, -0.05, 0.05), faceDirection);
  normal = normalize(normal - (viewMatrix * vec4(gTilt.x, 0.0, gTilt.y, 0.0)).xyz);
#ifdef ENGINE_GBUFFER
  engineGbN = normal;
#endif
}`);
  };
  m.customProgramCacheKey = () => 'ground-walk-1';
  return m;
}

/**
 * A mown lawn (GLSL): vec3 gLawn(vec3 photo, vec2 P, float stripes) recolours a grass photo's texel (linear RGB; the
 * leafy_grass set, mean luminance about 0.245) at world point P (m) to a fresh lawn green that varies over tens of
 * metres (lush and sun-bleached patches), the photo's detail kept; stripes 1: mowing stripes 6 m wide.
 */
export const LAWN = /* glsl */`
float lwHash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float lwNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(lwHash(i), lwHash(i + vec2(1.0, 0.0)), f.x), mix(lwHash(i + vec2(0.0, 1.0)), lwHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
vec3 gLawn(vec3 photo, vec2 P, float stripes) {
  float lum = dot(photo, vec3(0.3, 0.59, 0.11)) / 0.245;
  // Damp pockets, patches of clover and the drier warm ends of the blades.
  // Rotate the second scale so the grains never share the photo's tile grid.
  vec2 p = mat2(0.8, -0.6, 0.6, 0.8) * P;
  float dryness = lwNoise(P * 0.049), clover = lwNoise(p * 0.294 + 7.0);
  float detail = 1.0 - smoothstep(0.13, 0.6, max(fwidth(p.x),fwidth(p.y)));
  float tips = mix(0.5, lwNoise(p * vec2(2.9, 4.1) + 5.4), detail);
  float dry = smoothstep(0.34,0.8,dryness*0.56 + clover*0.29 + tips*0.15);
  vec3 lawn = mix(vec3(0.052,0.146,0.046),vec3(0.226,0.232,0.067),dry);
  float straw = smoothstep(0.68,0.89,0.47*clover + 0.36*tips + 0.17*dryness);
  lawn = mix(lawn, vec3(0.325,0.245,0.113), straw*(0.57 - 0.33*stripes));
  // Soft mowing stripes, attenuated once a footprint spans a swath.
  float across = dot(P,vec2(0.77,0.638)) + (dryness-0.5)*0.46;
  float bands = smoothstep(-0.27,0.27,sin(across*0.524)) - 0.5;
  float cut = (0.056 + 0.086*stripes) * (1.0-smoothstep(1.4,5.0,fwidth(across)));
  return lawn * clamp(0.18 + 0.86*lum,0.34,1.78) * (0.84 + 0.2*clover + 0.18*tips + cut*bands);
}
`;

// ------------------------------------------------------------------ car parks
/** Convex hull of points [x, z] (monotone chain). */
function hull(P) {
  const p = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

/** A convex polygon's part where f(point) >= 0. */
function clipHalf(poly, f) {
  const out = [];
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length], fa = f(a), fb = f(b);
    if (fa >= 0) out.push(a);
    if ((fa >= 0) !== (fb >= 0)) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  });
  return out;
}

/**
 * One car park's layouts (WORLD_STANDARD 7.8, GROUND.stall). Along its mapped aisles (`aisles`, the map's `lot.a`:
 * polylines) each aisle piece is a module, a row of 90 degree bays either side of it; a lot with none is laid out in
 * its minimum-area rectangle: rows along its long side, modules of two rows on a two-way aisle (a single row on its
 * aisle in what is left) centred across it, a cross aisle kept free at both ends of the rows, nothing where not even
 * one row of `minRow` bays fits. A bay counts when its corners and middle lie in the lot and `free(x, z)` (no road,
 * building or sidewalk there). Each layout: { u, v (unit axes; frame coordinates are dot(p, u), dot(p, v)), u0, v0
 * (where the rows start), len (the rows' length), used (their depth across), strips: [[across from, to, tier]] (rows
 * of bays 0.5, aisles 0.6: rule 1.7 keeps an aisle over a neighbour's bays), ext: [along from, to] (the strips' run),
 * stalls: [{ x, z, yaw (the heading a car parked in it faces), row, k, ok (it counts), edge (its head on the rows' outer
 * edge, not against another bay's) }] }.
 * @param {number[][]} ring  outer ring [[x, z], ...]
 * @param {number[][][]} holes
 * @param {(x: number, z: number) => boolean} free
 * @param {number[][][]} [aisles]
 * @returns {object[]}
 */
export function layoutLot(ring, holes, free, aisles) {
  const st = GROUND.stall, M = 2 * st.d + st.aisle;
  const inLot = (p) => pointInPoly(p[0], p[1], ring, holes) && free(p[0], p[1]);
  // rows: [head across, +1: the bay runs +v from its head]
  const lay = (u, v, u0, v0, n, rows, used, ext) => {
    const L = { u, v, u0, v0, len: n * st.w, used, ext, stalls: [],
      strips: rows.flatMap(([h, dir]) => (dir > 0 ? [[h, h + st.d, 0.5], [h + st.d, h + st.d + st.aisle, 0.6]] : [[h - st.d, h, 0.5]])) };
    const at = (pu, pv) => [u[0] * pu + v[0] * pv, u[1] * pu + v[1] * pv];
    rows.forEach(([head, dir], row) => {
      for (let k = 0; k < n; k++) {
        const pu = u0 + (k + 0.5) * st.w, pv = v0 + head + dir * st.d / 2;
        const corners = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5], [0, 0]].map(([a, b]) => at(pu + a * (st.w - 0.2), pv + b * (st.d - 0.2)));
        const [x, z] = at(pu, pv);
        // a car parked head in faces the head: -dir across (heading 0 faces -Z, positive turns left)
        L.stalls.push({ x, z, yaw: Math.atan2(v[0] * dir, v[1] * dir), row, k, ok: corners.every(inLot), edge: head === 0 || head === used });
      }
    });
    return L;
  };
  if (aisles && aisles.length) {
    // the longest aisles first; a later one keeps only the stretches no earlier module covers (a cross aisle
    // through the rows gets no bays of its own); neighbours a few metres too close keep their rows, the first drawn
    // keeps the ground where they overlap (RoadPaving's trim) and the later one's bays there are dropped
    const segs = aisles.flatMap((a) => a.slice(1).map((q, i) => [a[i], q, Math.hypot(q[0] - a[i][0], q[1] - a[i][1])]))
      .filter((g) => g[2] >= st.w).sort((a, b) => b[2] - a[2]);
    const out = [];
    for (const [p, q, l] of segs) {
      const u = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], v = [-u[1], u[0]], pu = p[0] * u[0] + p[1] * u[1];
      const pv = p[0] * v[0] + p[1] * v[1] - M / 2;
      let room = [[pu, pu + l]];
      for (const L of out) {
        // the earlier module's rectangle, cut to this module's band across, seen along this aisle
        let poly = [[L.ext[0], L.v0], [L.ext[1], L.v0], [L.ext[1], L.v0 + L.used], [L.ext[0], L.v0 + L.used]]
          .map(([a, b]) => [L.u[0] * a + L.v[0] * b, L.u[1] * a + L.v[1] * b]);
        for (const [s, c] of [[1, pv + st.d / 2], [-1, -pv - M + st.d / 2]]) poly = clipHalf(poly, (x) => s * (x[0] * v[0] + x[1] * v[1]) - c);
        if (!poly.length) continue;
        const us = poly.map((x) => x[0] * u[0] + x[1] * u[1]), a = Math.min(...us), b = Math.max(...us);
        room = room.flatMap(([f0, f1]) => [[f0, Math.min(f1, a)], [Math.max(f0, b), f1]].filter(([g0, g1]) => g1 - g0 > 0));
      }
      for (const [f0, f1] of room) {
        const n = Math.floor((f1 - f0) / st.w);
        if (n < 2) continue;
        const L = lay(u, v, f0 + (f1 - f0 - n * st.w) / 2, pv, n, [[0, 1], [M, -1]], M, [f0, f1]);
        for (const S of L.stalls) if (S.ok) S.ok = !out.some((E) => {
          const a = S.x * E.u[0] + S.z * E.u[1], b = S.x * E.v[0] + S.z * E.v[1] - E.v0;
          return a > E.ext[0] && a < E.ext[1] && b > 0 && b < E.used;
        });
        out.push(L);
      }
    }
    return out;
  }
  const H = hull(ring);
  if (H.length < 3) return [];
  let best = null;
  for (let i = 0; i < H.length; i++) {
    const a = H[i], b = H[(i + 1) % H.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 1e-6) continue;
    const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], v = [-u[1], u[0]];
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const p of H) { const pu = p[0] * u[0] + p[1] * u[1], pv = p[0] * v[0] + p[1] * v[1]; u0 = Math.min(u0, pu); u1 = Math.max(u1, pu); v0 = Math.min(v0, pv); v1 = Math.max(v1, pv); }
    const area = (u1 - u0) * (v1 - v0);
    if (!best || area < best.area) best = { area, u, v, u0, u1, v0, v1 };
  }
  let { u, v, u0, u1, v0, v1 } = best;
  if (u1 - u0 < v1 - v0) { [u, v] = [v, [-u[0], -u[1]]]; [u0, u1, v0, v1] = [v0, v1, -u1, -u0]; } // rows along the long side
  const D = v1 - v0, W = u1 - u0;
  const nMod = Math.floor(D / M), single = D - nMod * M >= st.d + st.aisle;
  const used = nMod * M + (single ? st.d + st.aisle : 0), n = Math.floor((W - 2 * st.end) / st.w);
  if (!used || n < st.minRow) return [];
  const rows = [];
  for (let m = 0; m < nMod; m++) rows.push([m * M, 1], [m * M + M, -1]);
  if (single) rows.push([nMod * M, 1]);
  const s0 = u0 + (W - n * st.w) / 2;
  return [lay(u, v, s0, v0 + (D - used) / 2, n, rows, used, [s0, s0 + n * st.w])];
}

// ------------------------------------------------------------------ decals: accessible bays, tree pits
/** Atlas cells (uv rectangles) of the ground decals. */
const DECAL = { access: [0, 1, 0.5, 0], // (upside down: its top toward the bay's head, read from the aisle)
  hatch: [262 / 512, 6 / 256, 378 / 512, 250 / 256], grate: [384 / 512, 0, 1, 0.5], soil: [384 / 512, 0.5, 1, 1] };

/**
 * The decal atlas (512 x 256, drawn here): the accessible bay's symbol (a blue square, a white seated figure, no
 * lettering), its aisle's hatching, a cast-iron tree grate, an open tree pit (mulch in a brick border).
 */
function decalAtlas() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#1d4f91'; g.fillRect(8, 8, 240, 240);
  g.strokeStyle = g.fillStyle = '#f2f2ee'; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.arc(122, 56, 17, 0, Math.PI * 2); g.fill();
  g.lineWidth = 20; g.beginPath(); g.moveTo(112, 88); g.lineTo(104, 150); g.lineTo(162, 150); g.lineTo(182, 200); g.stroke();
  g.lineWidth = 14; g.beginPath(); g.moveTo(110, 112); g.lineTo(158, 114); g.stroke();
  g.beginPath(); g.arc(112, 168, 50, -0.2 * Math.PI, 1.25 * Math.PI); g.stroke();
  g.lineWidth = 10; g.save(); g.beginPath(); g.rect(260, 4, 120, 248); g.clip();
  for (let k = -6; k < 12; k++) { g.beginPath(); g.moveTo(260, 4 + k * 22); g.lineTo(380, 4 + k * 22 + 120); g.stroke(); }
  g.restore(); g.strokeRect(262, 6, 116, 244);
  // a tree grate: dark iron, concentric rings of slots, the trunk's opening showing soil
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  g.fillStyle = '#2a2826'; g.fillRect(384, 0, 128, 128);
  g.fillStyle = '#0d0c0b';
  for (let r = 18; r < 62; r += 7) for (let a = 0; a < Math.PI * 2; a += 0.34 * 22 / r) {
    g.save(); g.translate(448 + Math.cos(a) * r, 64 + Math.sin(a) * r); g.rotate(a); g.fillRect(-1.5, -4, 3, 8); g.restore();
  }
  g.fillStyle = '#3b2c20'; g.beginPath(); g.arc(448, 64, 14, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#46413b'; g.lineWidth = 3; g.strokeRect(386, 2, 124, 124);
  // an open pit: mulch (bark chips) inside a border of bricks on edge
  for (let y = 128; y < 256; y += 2) for (let x = 384; x < 512; x += 2) {
    const v = 30 + rnd() * 34; g.fillStyle = `rgb(${v * 1.25 | 0},${v * 0.85 | 0},${v * 0.55 | 0})`; g.fillRect(x, y, 2, 2);
  }
  for (let k = 0; k < 16; k++) for (const [x, y, w, h] of [[384 + k * 8, 128, 8, 10], [384 + k * 8, 246, 8, 10], [384, 128 + k * 8, 10, 8], [502, 128 + k * 8, 10, 8]]) {
    const v = 0.75 + rnd() * 0.4; g.fillStyle = `rgb(${120 * v | 0},${58 * v | 0},${40 * v | 0})`; g.fillRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

/** Flat decals over the ground from the one atlas (MapWorld's 'ground-decals' mesh). */
export class GroundDecals {
  constructor() { this.pos = []; this.uv = []; this.idx = []; }
  /**
   * A rectangle centred at (x, z), half sizes hu along the unit (ux, uz) and hv across it, `lift` m over height(x, z)
   * (sampled on an ni x nj lattice so it follows the ground), atlas cell r ([u0, v0, u1, v1]).
   */
  quad(x, z, ux, uz, hu, hv, height, r, ni = 2, nj = 4, lift = 0.004) {
    const b = this.pos.length / 3;
    for (let j = 0; j <= nj; j++) for (let i = 0; i <= ni; i++) {
      const a = (2 * i / ni - 1) * hu, c = (2 * j / nj - 1) * hv, px = x + ux * a - uz * c, pz = z + uz * a + ux * c;
      this.pos.push(px, height(px, pz) + lift, pz); this.uv.push(r[0] + (r[2] - r[0]) * i / ni, r[1] + (r[3] - r[1]) * j / nj);
    }
    for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) { const a = b + j * (ni + 1) + i; this.idx.push(a, a + ni + 1, a + 1, a + 1, a + ni + 1, a + ni + 2); }
  }
  /** The mesh (null: no decal): alpha-tested, polygon offset over the surface under it, receives shadows. */
  build() {
    if (!this.pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: decalAtlas(), alphaTest: 0.5, roughness: 0.7, metalness: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }));
    m.name = 'ground-decals'; m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix();
    return m;
  }
}

/**
 * The car parks' details: wheel stops (concrete, now and then painted yellow) into `solid` (a SolidBuf: box()), in the
 * bays that count whose head is on the rows' outer edge (back-to-back bays have none); in a car park of at least 10
 * bays that count (over its layouts, `lot`), one accessible bay in 25 (at least one) among the first rows' first bays,
 * the hatched aisle in the bay beside it, as decals. height(x, z): the lot surface's height.
 * @param {object[]} lots  layoutLot results (their stalls get `accessible` / `aisle`; `lot` groups a car park's)
 * @param {{ box: Function }} solid
 * @param {GroundDecals} decals
 * @param {(x: number, z: number) => number} height
 */
export function lotDetail(lots, solid, decals, height) {
  const st = GROUND.stall, [sl, sd, sh] = st.stop, quota = new Map(); // a car park's accessible bays, over its layouts
  for (const L of lots) quota.set(L.lot ?? L, (quota.get(L.lot ?? L) || 0) + L.stalls.filter((q) => q.ok).length);
  for (const [k, n] of quota) quota.set(k, n >= 10 ? Math.max(1, Math.round(n / 25)) : 0);
  for (const L of lots) {
    const ok = L.stalls.filter((q) => q.ok);
    let acc = quota.get(L.lot ?? L);
    for (const q of ok) {
      const fx = -Math.sin(q.yaw), fz = -Math.cos(q.yaw), d = st.d / 2 - st.stopIn; // toward the bay's head
      const x = q.x + fx * d, z = q.z + fz * d, yellow = (q.k * 7 + q.row * 3) % 11 === 0;
      if (q.edge) solid.box(x, height(x, z) - 0.02, z, sl, sh + 0.02, sd, -q.yaw, yellow ? [0.78, 0.6, 0.16] : [0.74, 0.73, 0.69]);
      const next = L.stalls.find((o) => o.row === q.row && o.k === q.k + 1 && o.ok);
      if (acc > 0 && next && !q.aisle) { // the first rows' first bays
        q.accessible = true; next.aisle = true; acc--; quota.set(L.lot ?? L, acc);
        decals.quad(q.x - fx * 0.3, q.z - fz * 0.3, L.u[0], L.u[1], 0.75, 0.75, height, DECAL.access);
        decals.quad(next.x, next.z, L.u[0], L.u[1], st.w / 2 - 0.08, st.d / 2 - 0.1, height, DECAL.hatch);
      }
    }
  }
}

/**
 * Tree pits (GROUND.pit) under the street trees standing in a sidewalk: a cast-iron grate or an open pit in a brick
 * border, along the street. trees: [{ x, z, kind, ctx: { dx, dz } }] (Props' placements); onWalk(x, z): sidewalk and
 * nothing else there; height(x, z): the walk's top; dirAt(x, z): the nearest street's direction [dx, dz] (or null).
 */
export function treePits(trees, decals, { onWalk, height, dirAt }) {
  const [pu, pv] = GROUND.pit;
  let n = 0;
  for (const t of trees) {
    const d = t.ctx && t.ctx.dx !== undefined ? [t.ctx.dx, t.ctx.dz] : dirAt(t.x, t.z);
    if (!d) continue;
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [t.x + d[0] * a * pu / 2 - d[1] * b * pv / 2, t.z + d[1] * a * pu / 2 + d[0] * b * pv / 2]);
    if (!onWalk(t.x, t.z) || !corners.every(([x, z]) => onWalk(x, z))) continue;
    const h = Math.sin(t.x * 12.9898 + t.z * 78.233) * 43758.5453;
    decals.quad(t.x, t.z, d[0], d[1], pu / 2, pv / 2, height, h - Math.floor(h) < 0.5 ? DECAL.grate : DECAL.soil, 1, 1);
    n++;
  }
  return n;
}
