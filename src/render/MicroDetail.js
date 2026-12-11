// Micro detail near the camera: the millimetres of a surface its texture cannot hold at the distances it is made for (a
// sidewalk's sand and bug holes, a lawn's blades, bark's furrows, timber's grain), within a few metres of the camera.
// One small texture array drawn on the GPU at load (MaterialSynth.js synthMicro: nothing is downloaded), read by the
// surfaces' own shaders; each pixel fades it out by its footprint, so a pixel past the fade reads nothing and draws as
// it did. MapWorld's `micro` option makes it and gives it to its materials (the walk, the concrete, the park lawns and
// verges, the trees' bark, the facades and the building kit).
//
//   const micro = createMicroDetail(renderer);   // { texture, uniforms: { uMicro, uMicroF, uMicroT } }, one per renderer
//   applyPatches(material, [microDetail(micro, { layer: 'grain', uv: 'world' })]);   // any standard material
//   GLSL in a shader of its own (GLSL_MICRO; the uniforms in its uniforms):
//     vec4 m = microAt(MICRO_GRAIN, uvMetres, 1.0);   // (tangent normal xy, albedo factor, the layer's second value)
//     diffuseColor.rgb *= m.z;  ...  normal = microBend(normal, -vViewPosition, uvMetres, m.xy);
//
// Layers (MICRO; GLSL MICRO_GRAIN, MICRO_GRASS, MICRO_BARK, MICRO_WOOD), about a millimetre a texel (512 over
// MICRO_TILES): grain (concrete and stone: sand, aggregate, bug holes; second value: a roughness change), grass (a
// mown lawn's blades from above; second value: above 0 on a dry blade), bark (fibres, fine cracks; across: a tenth of a
// trunk's girth), wood (grain along u; second value: roughness).
// uMicroF = (full detail up to this footprint, none from this one (metres a pixel, the geometric mean of its two sides),
// strength (0: off), -): a shared object, so one write turns every material's detail down or off. Cost: inside the
// fade one filtered read and a tangent frame from screen derivatives a pixel; outside it a few derivatives. A glossy
// pixel keeps less of the relief (microGloss: a wet street's water film, a polish fill it).
import * as THREE from 'three';
import { synthMicro, disposeSynth } from './MaterialSynth.js';
import { makeDataArrayTexture } from './TextureSets.js';

/** Layer indices of the micro array. */
export const MICRO = Object.freeze({ grain: 0, grass: 1, bark: 2, wood: 3 });
/** Metres each layer's texture spans (bark: along a trunk; across, a tenth of its girth). */
export const MICRO_TILES = Object.freeze([0.5, 0.5, 0.25, 0.5]);
const KINDS = ['grain', 'blades', 'bark', 'wood'];

/** The fade's defaults (uMicroF.xy): full detail up to 5 mm a pixel, none from 12 mm (on a wall facing a 1440 px tall
 *  view with a 62 degree lens, 6 and 15 m away; on the ground ahead of a driver, a few metres), so the layers' coarsest
 *  features (about a centimetre) have gone before they would be a pixel. */
export const MICRO_FADE = Object.freeze([0.005, 0.012]);

export const GLSL_MICRO = /* glsl */`
#define MICRO_GRAIN 0
#define MICRO_GRASS 1
#define MICRO_BARK 2
#define MICRO_WOOD 3
uniform highp sampler2DArray uMicro;
uniform vec4 uMicroF; // full detail to x, none from y (m a pixel), z strength
uniform vec4 uMicroT; // each layer's tile (m)
// layer L at uv (metres) times s: (tangent normal xy in uv's frame, albedo factor, the layer's second value), going to
// (0, 0, 1, 0) toward the end of the fade; past it (or s 0) nothing is read
vec4 microAt(int L, vec2 uv, float s) {
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  float k = s * uMicroF.z * (1.0 - smoothstep(uMicroF.x, uMicroF.y, sqrt(abs(dx.x * dy.y - dx.y * dy.x))));
  if (k <= 0.0) return vec4(0.0, 0.0, 1.0, 0.0);
  float t = 1.0 / uMicroT[L];
  vec4 m = textureGrad(uMicro, vec3(uv * t, float(L)), dx * t, dy * t) * 2.0 - 1.0;
  return vec4(m.xy * k, 1.0 + m.z * k, m.w * k);
}
// how much of the relief a surface this glossy keeps: a film of water (a wet street's puddle) or a polish fills it
float microGloss(float rough) { return smoothstep(0.08, 0.4, rough); }
// view-space normal n bent by a tangent normal's xy in uv's frame (the frame from screen derivatives: no tangents)
vec3 microBend(vec3 n, vec3 viewPos, vec2 uv, vec2 nxy) {
  vec3 q0 = dFdx(viewPos), q1 = dFdy(viewPos);
  vec2 s0 = dFdx(uv), s1 = dFdy(uv);
  if (nxy.x == 0.0 && nxy.y == 0.0) return n;
  vec3 a = cross(q1, n), b = cross(n, q0), T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y;
  float d = max(dot(T, T), dot(B, B));
  return d > 0.0 ? normalize(n + (T * nxy.x + B * nxy.y) * inversesqrt(d)) : n;
}
`;

const made = new WeakMap();

/**
 * The micro array for a renderer (drawn once, then shared): { texture, uniforms: { uMicro, uMicroF, uMicroT } }. Call
 * it at load, before the first frame (it draws and reads back on the GPU; the time is logged).
 * @param {THREE.WebGLRenderer} renderer
 * @param {{ size?: number, fade?: number[] }} [o]  size: texels a layer's edge (512); fade: uMicroF.xy
 */
export function createMicroDetail(renderer, { size = 512, fade = MICRO_FADE } = {}) {
  let m = made.get(renderer);
  if (m) return m;
  const t0 = performance.now(), data = synthMicro(renderer, size, KINDS.map((kind, i) => ({ kind, size: MICRO_TILES[i] })));
  disposeSynth(renderer);
  const texture = makeDataArrayTexture(data, size, KINDS.length, false, renderer, { own: true }); // mipmapped, repeating, the arrays' anisotropy
  texture.name = 'microDetail';
  m = { texture, uniforms: { uMicro: { value: texture }, uMicroF: { value: new THREE.Vector4(fade[0], fade[1], 1, 0) }, uMicroT: { value: new THREE.Vector4(...MICRO_TILES) } } };
  made.set(renderer, m);
  console.info(`[MicroDetail] ${KINDS.length} layers of ${size} px drawn in ${Math.round(performance.now() - t0)} ms`);
  return m;
}

/**
 * The micro detail as a patch for applyPatches (MaterialPatches.js) on a standard material: after the normal maps, the
 * albedo times the layer's factor, the roughness (or, on grass, a dry blade's tint) by its second value, the normal
 * bent (and the G-buffer's normal and roughness with it).
 * @param {{ uniforms: object }} micro  createMicroDetail's (or any object holding its uniforms)
 * @param {object} o
 * @param {'grain'|'grass'|'bark'|'wood'|string} [o.layer='grain']  a layer's name or a GLSL int expression
 * @param {string} [o.uv='world']  GLSL vec2 in metres, or 'world': the world position seen along the normal's main axis
 *   (mcW; the expression may use it, and mcP, the world position, made from the view position: the patch leaves the
 *   vertex shader alone, so other patches' anchors there stay)
 * @param {string|number} [o.strength=1]  GLSL float (0 skips the pixel)
 * @param {number} [o.rough=0.15]  roughness change at the second value 1
 * @param {number[]} [o.dry=[1.25, 1.05, 0.55]]  grass: albedo times this on a dry blade
 */
export function microDetail(micro, { layer = 'grain', uv = 'world', strength = 1, rough = 0.15, dry = [1.25, 1.05, 0.55] } = {}) {
  const world = /\bmc[WP]\b/.test(uv = uv === 'world' ? 'mcW' : uv), grass = layer === 'grass', L = layer in MICRO ? `MICRO_${layer.toUpperCase()}` : layer;
  const f = (x) => (typeof x === 'number' ? x.toFixed(4) : x);
  return {
    key: `micro(${layer},${uv},${strength})`,
    uniforms: { uMicro: micro.uniforms.uMicro, uMicroF: micro.uniforms.uMicroF, uMicroT: micro.uniforms.uMicroT },
    depth: false,
    fragmentPars: GLSL_MICRO,
    fragmentSurface: /* glsl */`
	{
	${world ? `	vec3 mcP = cameraPosition + ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xyz;
		vec3 mcA = abs( ( vec4( nonPerturbedNormal, 0.0 ) * viewMatrix ).xyz );
		vec2 mcW = mcA.y > 0.7 ? mcP.xz : mcA.x > mcA.z ? mcP.zy : mcP.xy;
	` : ''}	vec2 mcUv = ${uv};
		vec4 mcM = microAt( ${L}, mcUv, ${f(strength)} );
	#if defined( STANDARD ) || defined( PHYSICAL )
		mcM.${grass ? 'xy' : 'xyw'} *= microGloss( roughnessFactor );
	#endif
		diffuseColor.rgb *= ${grass ? `mcM.z * mix( vec3( 1.0 ), vec3( ${dry.map(f).join(', ')} ), max( mcM.w, 0.0 ) )` : 'mcM.z'};
${grass ? '' : `	#if defined( STANDARD ) || defined( PHYSICAL )
		roughnessFactor = clamp( roughnessFactor + mcM.w * ${f(rough)}, 0.04, 1.0 );
		#ifdef ENGINE_GBUFFER
		engineGbRoughness = roughnessFactor;
		#endif
	#endif
`}		normal = microBend( normal, - vViewPosition, mcUv, mcM.xy );
	#ifdef ENGINE_GBUFFER
		engineGbN = normal;
	#endif
	}
`,
  };
}
