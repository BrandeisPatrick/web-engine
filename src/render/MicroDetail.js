// Micro detail near the camera: the millimetres of a surface its texture cannot hold at the distances it is made for (a
// sidewalk's sand and bug holes, a lawn's blades, bark's furrows, timber's grain), within a few metres of the camera.
// One small texture array drawn on the GPU at load (MaterialSynth.js synthMicro: nothing is downloaded), read by the
// surfaces' own shaders; each pixel fades it out by its footprint, so a pixel past the fade reads nothing and draws as
// it did. MapWorld's `micro` option makes it and gives it to its materials (the walk, the concrete, the park lawns and
// verges, the trees' bark, the facades and the building kit).
//
//   const micro = createMicroDetail(renderer);   // { texture, uniforms: { uMicro, uMicroF, uMicroT } }, one per renderer
//   (prepareMicroDetail(renderer), early in a load: a promise; the texels read back without a wait for the GPU, there for it)
//   applyPatches(material, [microDetail(micro, { layer: 'grain' })]);   // any standard material
//   GLSL in a shader of its own (GLSL_MICRO; the uniforms in its uniforms):
//     vec3 qx = dFdx(-vViewPosition), qy = dFdy(-vViewPosition); vec2 dx = dFdx(uv), dy = dFdy(uv); // uv in metres
//     float px = microPx(qx, qy), k = microFade(px);
//     if (k > 0.0) { vec4 m = microAt(MICRO_GRAIN, uv, px, k);  // (tangent normal xy, albedo factor, second value)
//       diffuseColor.rgb *= m.z;  ...  normal = microBend(normal, qx, qy, dx, dy, m.xy); }
//
// Layers (MICRO; GLSL MICRO_GRAIN, MICRO_GRASS, MICRO_BARK, MICRO_WOOD), about a millimetre a texel (512 over
// MICRO_TILES): grain (concrete and stone: sand, aggregate, bug holes; second value: a roughness change), grass (a
// mown lawn's blades from above; second value: above 0 on a dry blade), bark (fibres, fine cracks; across: a fifth of a
// trunk's girth), wood (grain along u; second value: roughness).
// uMicroF = (full detail up to this footprint, none from this one (metres a pixel, the geometric mean of its two sides),
// strength (0: off), -): a shared object, so one write turns every material's detail down or off. Cost: a pixel past the
// fade pays for its footprint (the view position's derivatives, which a normal-mapped material takes anyway) and a
// branch; inside it one filtered read, the mip level from the same footprint. A glossy pixel keeps less of the relief
// (microGloss: a wet street's water film, a polish fill it).
import * as THREE from 'three';
import { synthMicro, synthMicroLater, disposeSynth } from './MaterialSynth.js';
import { makeDataArrayTexture } from './TextureSets.js';

/** Layer indices of the micro array. */
export const MICRO = Object.freeze({ grain: 0, grass: 1, bark: 2, wood: 3 });
/** Metres each layer's texture spans (bark: along a trunk; across, a fifth of its girth). */
export const MICRO_TILES = Object.freeze([0.5, 0.5, 0.5, 0.5]);
const LAYERS = ['grain', 'blades', 'bark', 'wood'].map((kind, i) => ({ kind, size: MICRO_TILES[i] }));

/** The fade's defaults (uMicroF.xy): full detail up to 4 mm a pixel, none from 9 mm (on a wall facing a 1440 px tall
 *  view with a 62 degree lens, 5 and 11 m away; on the ground ahead of a driver, a few metres), so the layers' coarsest
 *  features (about a centimetre) have gone before they would be a pixel. */
export const MICRO_FADE = Object.freeze([0.004, 0.009]);

export const GLSL_MICRO = /* glsl */`
#define MICRO_GRAIN 0
#define MICRO_GRASS 1
#define MICRO_BARK 2
#define MICRO_WOOD 3
uniform highp sampler2DArray uMicro;
uniform vec4 uMicroF; // full detail to x, none from y (m a pixel), z strength
uniform vec4 uMicroT; // each layer's tile (m)
// the metres a pixel spans on its surface (the geometric mean of its sides; q0, q1: the view position's screen derivatives)
float microPx(vec3 q0, vec3 q1) { return sqrt(length(cross(q0, q1))); }
// how much of the detail a pixel of that size shows: all up to uMicroF.x, nothing from uMicroF.y (skip the rest there)
float microFade(float px) { return uMicroF.z * (1.0 - smoothstep(uMicroF.x, uMicroF.y, px)); }
// layer L at uv (metres) for a pixel of px metres, k of it: (tangent normal xy in uv's frame, albedo factor, the layer's
// second value), (0, 0, 1, 0) at k 0. The mip level comes from px: a read with gradients costs a multiple of this one
vec4 microAt(int L, vec2 uv, float px, float k) {
  float t = 1.0 / uMicroT[L];
  vec4 m = textureLod(uMicro, vec3(uv * t, float(L)), log2(px * t * float(textureSize(uMicro, 0).x))) * 2.0 - 1.0;
  return vec4(m.xy * k, 1.0 + m.z * k, m.w * k);
}
// how much of the relief a surface this glossy keeps: a film of water (a wet street's puddle) or a polish fills it
float microGloss(float rough) { return smoothstep(0.08, 0.4, rough); }
// view-space normal n bent by a tangent normal's xy in uv's frame, the frame from screen derivatives (q0, q1 of the view
// position; dx, dy of uv): no tangents
vec3 microBend(vec3 n, vec3 q0, vec3 q1, vec2 dx, vec2 dy, vec2 nxy) {
  vec3 a = cross(q1, n), b = cross(n, q0), T = a * dx.x + b * dy.x, B = a * dx.y + b * dy.y;
  float d = max(dot(T, T), dot(B, B));
  return d > 0.0 ? normalize(n + (T * nxy.x + B * nxy.y) * inversesqrt(d)) : n;
}
// the world plane a surface of view-space normal n faces most: its two axes in view space (xz, zy or xy), and in o the
// camera's place on it within its metre (every tile divides a metre, so kilometres from the origin nothing is lost to
// float precision). A view vector v is v * T on the plane; a tangent normal's xy bends by T * xy
mat2x3 microPlane(vec3 n, out vec2 o) {
  mat3 W = mat3(viewMatrix);
  vec3 a = abs(n * W), c = fract(cameraPosition);
  if (a.y > 0.7) { o = c.xz; return mat2x3(W[0], W[2]); }
  if (a.x > a.z) { o = c.zy; return mat2x3(W[2], W[1]); }
  o = c.xy; return mat2x3(W[0], W[1]);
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
  const m = made.get(renderer);
  if (m) return m;
  const t0 = performance.now(), data = synthMicro(renderer, size, LAYERS);
  disposeSynth(renderer);
  return keep(renderer, data, size, fade, t0);
}

/**
 * createMicroDetail begun early in a load and not waited for by the main thread: drawn now, read back once the GPU is
 * done; createMicroDetail(renderer) then has it.
 * @param {THREE.WebGLRenderer} renderer
 * @param {{ size?: number, fade?: number[] }} [o]
 */
export async function prepareMicroDetail(renderer, { size = 512, fade = MICRO_FADE } = {}) {
  if (made.has(renderer)) return made.get(renderer);
  const t0 = performance.now(), texels = synthMicroLater(renderer, size, LAYERS);
  disposeSynth(renderer);
  const data = await texels;
  return made.get(renderer) || keep(renderer, data, size, fade, t0);
}

function keep(renderer, data, size, fade, t0) {
  const texture = makeDataArrayTexture(data, size, LAYERS.length, false, renderer, { own: true }); // mipmapped, repeating
  texture.name = 'microDetail';
  const m = { texture, uniforms: { uMicro: { value: texture }, uMicroF: { value: new THREE.Vector4(fade[0], fade[1], 1, 0) }, uMicroT: { value: new THREE.Vector4(...MICRO_TILES) } } };
  made.set(renderer, m);
  console.info(`[MicroDetail] ${LAYERS.length} layers of ${size} px ready after ${Math.round(performance.now() - t0)} ms`);
  return m;
}

/**
 * The micro detail as a patch for applyPatches (MaterialPatches.js) on a standard material: after the normal maps, the
 * albedo times the layer's factor, the roughness (or, on grass, a dry blade's tint) by its second value, the normal
 * bent (and the G-buffer's normal and roughness with it).
 * @param {{ uniforms: object }} micro  createMicroDetail's (or any object holding its uniforms)
 * @param {object} o
 * @param {'grain'|'grass'|'bark'|'wood'|string} [o.layer='grain']  a layer's name or a GLSL int expression
 * @param {string} [o.uv]  GLSL vec2 in metres (read for every pixel of the material). Without it: the world position seen
 *   along the normal's main axis, made only for the near pixels, from the view position (the patch leaves the vertex
 *   shader alone, so other patches' anchors there stay)
 * @param {string|number} [o.strength=1]  GLSL float (0 skips the pixel)
 * @param {number} [o.rough=0.15]  roughness change at the second value 1
 * @param {number[]} [o.dry=[1.25, 1.05, 0.55]]  grass: albedo times this on a dry blade
 */
export function microDetail(micro, { layer = 'grain', uv = '', strength = 1, rough = 0.15, dry = [1.25, 1.05, 0.55] } = {}) {
  const grass = layer === 'grass', L = layer in MICRO ? `MICRO_${layer.toUpperCase()}` : layer;
  const f = (x) => (typeof x === 'number' ? x.toFixed(4) : x);
  return {
    key: `micro(${layer},${uv},${strength},${grass ? dry : rough})`,
    uniforms: { uMicro: micro.uniforms.uMicro, uMicroF: micro.uniforms.uMicroF, uMicroT: micro.uniforms.uMicroT },
    depth: false,
    fragmentPars: GLSL_MICRO,
    fragmentSurface: /* glsl */`
	{
		vec3 mcE = - vViewPosition, mcX = dFdx( mcE ), mcY = dFdy( mcE );
${uv ? `		vec2 mcUv = ${uv}, mcU = dFdx( mcUv ), mcV = dFdy( mcUv );
` : ''}		float mcPx = microPx( mcX, mcY ), mcK = microFade( mcPx ) * ( ${f(strength)} );
		if ( mcK > 0.0 ) {
${uv ? '' : `			vec2 mcUv; mat2x3 mcT = microPlane( nonPerturbedNormal, mcUv );
			mcUv += mcE * mcT;
`}			vec4 mcM = microAt( ${L}, mcUv, mcPx, mcK );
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
`}			normal = ${uv ? 'microBend( normal, mcX, mcY, mcU, mcV, mcM.xy )' : 'normalize( normal + mcT * mcM.xy )'};
	#ifdef ENGINE_GBUFFER
			engineGbN = normal;
	#endif
		}
	}
`,
  };
}
