// The street surface as a shape (WORLD_STANDARD section 10; MapWorld `roads: { relief: true }`): what the road material
// (RoadMaterial.js) adds to its painted surface so that it reads as depth, near the camera, on both tiers.
//   lips        a fresh utility patch stands proud, an old one has settled, a main's trench stands proud between sealed
//               edges, a cut across the road has sunk; the asphalt stands over the concrete gutter pan
//   shape       the street falls from its crown to the gutters and the pan falls to the kerb (the normal alone: the
//               physics keeps its flat road), a damp line at the kerb's foot in stretches and silt in others
//   distress    ravelling and alligator cracks where an old patch's edge and the gutter seam have failed and in the wheel
//               paths of an old section, from one relief layer drawn on the GPU at load (MaterialSynth.js synthRelief:
//               nothing is downloaded), read once per pixel at the mip of the pixel's long side and not at all past the
//               fade (MicroDetail.js's lesson); small potholes where the failure is worst
//   full        (the detail tier) a pothole's floor is found along the view ray (three more reads, on its pixels only)
// The phone tier (`detail: false`) gets the lips, the shape and the layer's normal: no parallax.
// Figures: SURFACE in standard.js.
//
//   const relief = createRoadRelief(renderer, { size: 512 });  // { texture, uniforms: { uRelief, uReliefF } }, one per renderer
//   createRoadMaterial(asphalt, pbr, { relief, detail });      // the define ROAD_RELIEF (and ROAD_RELIEF_FULL with detail)
import * as THREE from 'three';
import { synthRelief, disposeSynth, RELIEF_SPAN } from '../render/MaterialSynth.js';
import { SURFACE } from './standard.js';

/** Metres the relief layer spans. */
export const RELIEF_TILE = 2;

const made = new WeakMap();
const F = (v) => v.toFixed(4);

/**
 * The relief layer for a renderer (drawn once, then shared). Call it at load (it draws and reads back on the GPU).
 * @param {THREE.WebGLRenderer} renderer
 * @param {{ size?: number, fade?: number[] }} [o]  size: texels an edge (512; a phone 256); fade: full relief up to this
 *   long side of a pixel, none from this one (m)
 * @returns {{ texture: THREE.DataTexture, uniforms: { uRelief: { value: THREE.DataTexture }, uReliefF: { value: THREE.Vector4 } } }}
 */
export function createRoadRelief(renderer, { size = 512, fade = SURFACE.fade } = {}) {
  let m = made.get(renderer);
  if (m) return m;
  const t0 = performance.now(), texture = new THREE.DataTexture(synthRelief(renderer, size, RELIEF_TILE), size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  disposeSynth(renderer);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter; texture.magFilter = THREE.LinearFilter; texture.generateMipmaps = true;
  texture.name = 'roadRelief'; texture.needsUpdate = true;
  // (1 / tile, full up to, none from, texels a metre)
  m = { texture, uniforms: { uRelief: { value: texture }, uReliefF: { value: new THREE.Vector4(1 / RELIEF_TILE, fade[0], fade[1], size / RELIEF_TILE) } } };
  made.set(renderer, m);
  console.info(`[RoadRelief] ${size} px drawn in ${Math.round(performance.now() - t0)} ms`);
  return m;
}

const L = SURFACE.lip;

/** GLSL: the uniforms and the globals the chunks share (after the road material's own). */
export const RELIEF_PARS = /* glsl */`
#ifdef ROAD_RELIEF
uniform sampler2D uRelief; uniform vec4 uReliefF;
float rkE = 0.0, rPot = 0.0;   // an old patch's failing edge; a pothole's share of the pixel
vec2 rDH = vec2(0.0);          // height change over a pixel (m) that does not fade: the street's fall, the layer's normal
#endif
`;

/** GLSL: in a utility patch's cell (u, v, l0, l1, w0, w1, h0 in scope): the patch as a shape, an old one's failing edge. */
export const RELIEF_PATCH = /* glsl */`
#ifdef ROAD_RELIEF
      {
        float old = step(0.085, h0), on = box * step(ad, hw - 0.2);
        rH += mix(${F(L.fresh)}, ${F(L.old)}, old) * rBand(u, l0, l1, max(aaS, 0.02)) * rBand(v, w0, w1, max(aaA, 0.02)) * on;
        float de = max(max(l0 - u, u - l1), max(w0 - v, v - w1));
        rkE = old * on * (1.0 - smoothstep(0.03, 0.32, abs(de))) * smoothstep(0.4, 0.7, rN1((u + v) * 0.9, h0 * 91.0));
      }
#endif
`;

/** GLSL: on a main's trench along a lane (u, t0, t1, c0 in scope): it stands proud, its long edges sealed. */
export const RELIEF_MAIN = /* glsl */`
#ifdef ROAD_RELIEF
      {
        rH += ${F(L.main)} * rBand(u, t0, t1, max(aaS, 0.02)) * rBand(lx, c0, c0 + 0.9, max(aaA, 0.02)) * box;
        float tsm = rThin(min(abs(lx - c0), abs(lx - c0 - 0.9)), 0.02, fwx * 0.5) * rBand(u, t0, t1, aaS) * box;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.02), 0.55 * tsm); rRough *= 1.0 - 0.35 * tsm;
      }
#endif
`;

/** GLSL: in the gutter pan (gut, eg, s, mk in scope): a damp line at the kerb's foot in stretches, silt in others. */
export const RELIEF_GUTTER = /* glsl */`
#ifdef ROAD_RELIEF
      {
        float dn = rN1(s * 0.17, hw + 17.0), damp = (1.0 - smoothstep(0.04, 0.2, eg)) * smoothstep(0.35, 0.6, dn) * gut;
        float silt = (1.0 - smoothstep(0.08, 0.3, eg)) * (1.0 - smoothstep(0.2, 0.45, dn)) * (0.4 + 0.6 * rN1(s * 1.3, hw + 19.0)) * gut;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.175, 0.13) * clamp(0.6 + 0.4 * mk, 0.6, 1.2), 0.6 * silt);
        diffuseColor.rgb *= 1.0 - 0.5 * damp; rRough *= 1.0 - 0.45 * damp;
      }
#endif
`;

/**
 * GLSL: after the gutter pan, in the street and freeway surface: the pan's lip, the street's fall, the distress and its
 * potholes from the relief layer.
 */
export const RELIEF_SURFACE = /* glsl */`
#ifdef ROAD_RELIEF
    {
      float street = 1.0 - step(1.5, mode), kerbed = fKerb * street, panW = max(aaA, 0.015);
      rH += ${F(L.pan)} * kerbed * box * smoothstep(0.45 - panW, 0.45 + panW, eg);
      float hC = -${F(SURFACE.crown)} * ad * street - ${F(SURFACE.pan)} * max(0.45 - eg, 0.0) * kerbed;
      rDH += vec2(dFdx(hC), dFdy(hC)) * box;
      vec2 sdx = vec2(dFdx(s), dFdy(s)), adx = vec2(dFdx(ac), dFdy(ac));
      float asp = box * (1.0 - conc) * (1.0 - gut) * (1.0 - max(shR, shL));
      // where it fails: along the gutter seam in stretches (the band's width wanders), in the wheel paths of an old
      // section in runs, round an old patch (rkE); a little everywhere, more where the surface is darker with age
      float gn = rN1(s * 0.09, hw + 11.0), gw = 0.35 + 0.9 * rN1(s * 0.31, hw + 12.0);
      float kG = kerbed * step(0.45, eg) * (1.0 - smoothstep(0.45 + 0.3 * gw, 0.45 + gw, eg)) * smoothstep(0.42, 0.6, gn);
      float kW = wp * inLanes * street * smoothstep(0.35, 0.7, hs) * smoothstep(0.45, 0.65, rN1(s * 0.05 + lane * 7.0, hw + 13.0));
      float kD = clamp(0.12 + 0.3 * (1.0 - smoothstep(0.6, 1.0, mk)) + max(max(rkE, kG), 0.9 * kW), 0.0, 1.0) * asp;
      float pxL = max(fw, fwx), rnear = 1.0 - smoothstep(uReliefF.y, uReliefF.z, pxL);
#ifdef ROAD_RELIEF_FULL
      vec3 rN = normalize(vNormal), rP = -vViewPosition, qx = dFdx(rP), qy = dFdy(rP); // (derivatives outside the branch)
#endif
      if (rnear * kD > 0.0) {
        vec2 rp = vec2(s, ac) * uReliefF.x;
        float lod = log2(max(pxL * 0.5 * uReliefF.w, 1.0)), kp = max(rkE, kG) * ${F(SURFACE.pothole.share)} - 0.03;
        vec4 t = textureLod(uRelief, rp, lod);
        float pot = smoothstep(0.0, 0.05, kp - t.a);
#ifdef ROAD_RELIEF_FULL
        if (kp - t.a > -0.1) { // a pothole or its rim: its floor where the view ray meets it
          // (the road's own coordinates' gradients in view space, from the screen's: how far along and across a metre
          // toward the camera goes)
          vec3 V = normalize(vViewPosition), R1 = cross(qy, rN), R2 = cross(rN, qx);
          vec2 off = -vec2(dot(sdx.x * R1 + sdx.y * R2, V), dot(adx.x * R1 + adx.y * R2, V)) / (dot(qx, R1) * max(dot(rN, V), 0.12)) * ${F(SURFACE.pothole.depth * 0.001)} * uReliefF.x;
          pot = 1.0;
          for (int i = 0; i < 3; i++) { t = textureLod(uRelief, rp + off * pot, lod); pot = smoothstep(0.0, 0.05, kp - t.a); }
          rp += off * pot;
        }
#endif
        float k = kD * rnear, hT = t.b - 0.5;
        pot *= rnear; rPot = pot;
        rH -= ${F(SURFACE.pothole.depth)} * pot;
        vec2 g = -(t.rg * 2.0 - 1.0); g /= max(sqrt(max(1.0 - dot(g, g), 0.0)), 0.3);
        rDH += (g.x * sdx + g.y * adx) * k * (1.0 + pot) * 1.5;
        diffuseColor.rgb *= 1.0 + clamp(hT * 3.2, -0.8, 0.3) * k + 0.1 * k * k; // (cracks and pits dark, the blocks dusty)
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.044, 0.036) * (0.75 + 0.9 * t.b), 0.85 * pot);
        rRough = mix(rRough * (1.0 + 0.1 * k), 1.08, pot); rTrack *= 1.0 - pot;
      }
    }
#endif
`;

/**
 * GLSL: in place of the road's relief bump (normal_fragment_maps): the relief (rH, mm) as a derivative bump that reaches
 * further than the detail tier's alone, with what does not fade.
 */
export const RELIEF_NORMAL = /* glsl */`
  vec2 dH = vec2(dFdx(rH), dFdy(rH)) * 0.002 * (1.0 - smoothstep(uReliefF.y, uReliefF.z, fwidth(vRoad.y))) + rDH;
`;
