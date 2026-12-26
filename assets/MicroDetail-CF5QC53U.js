import{s as h,d as u,b as M,m as y}from"./TextureSets-BTOOYzfy.js";import{b as l}from"./three.core-CCaHzPab.js";const g=Object.freeze({grain:0,grass:1,bark:2,wood:3}),d=Object.freeze([.5,.5,.5,.5]),s=["grain","blades","bark","wood"].map((e,o)=>({kind:e,size:d[o]})),x=Object.freeze([.004,.009]),w=`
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
`,n=new WeakMap;function T(e,{size:o=512,fade:t=x}={}){const a=n.get(e);if(a)return a;const r=performance.now(),c=h(e,o,s);return u(e),v(e,c,o,t,r)}async function $(e,{size:o=512,fade:t=x}={}){if(n.has(e))return n.get(e);const a=performance.now(),r=M(e,o,s);u(e);const c=await r;return n.get(e)||v(e,c,o,t,a)}function v(e,o,t,a,r){const c=y(o,t,s.length,!1,e,{own:!0});c.name="microDetail";const i={texture:c,uniforms:{uMicro:{value:c},uMicroF:{value:new l(a[0],a[1],1,0)},uMicroT:{value:new l(...d)}}};return n.set(e,i),console.info(`[MicroDetail] ${s.length} layers of ${t} px ready after ${Math.round(performance.now()-r)} ms`),i}function R(e,{layer:o="grain",uv:t="",strength:a=1,rough:r=.15,dry:c=[1.25,1.05,.55]}={}){const i=o==="grass",p=o in g?`MICRO_${o.toUpperCase()}`:o,m=f=>typeof f=="number"?f.toFixed(4):f;return{key:`micro(${o},${t},${a},${i?c:r})`,uniforms:{uMicro:e.uniforms.uMicro,uMicroF:e.uniforms.uMicroF,uMicroT:e.uniforms.uMicroT},depth:!1,fragmentPars:w,fragmentSurface:`
	{
		vec3 mcE = - vViewPosition, mcX = dFdx( mcE ), mcY = dFdy( mcE );
${t?`		vec2 mcUv = ${t}, mcU = dFdx( mcUv ), mcV = dFdy( mcUv );
`:""}		float mcPx = microPx( mcX, mcY ), mcK = microFade( mcPx ) * ( ${m(a)} );
		if ( mcK > 0.0 ) {
${t?"":`			vec2 mcUv; mat2x3 mcT = microPlane( nonPerturbedNormal, mcUv );
			mcUv += mcE * mcT;
`}			vec4 mcM = microAt( ${p}, mcUv, mcPx, mcK );
	#if defined( STANDARD ) || defined( PHYSICAL )
			mcM.${i?"xy":"xyw"} *= microGloss( roughnessFactor );
	#endif
			diffuseColor.rgb *= ${i?`mcM.z * mix( vec3( 1.0 ), vec3( ${c.map(m).join(", ")} ), max( mcM.w, 0.0 ) )`:"mcM.z"};
${i?"":`	#if defined( STANDARD ) || defined( PHYSICAL )
			roughnessFactor = clamp( roughnessFactor + mcM.w * ${m(r)}, 0.04, 1.0 );
		#ifdef ENGINE_GBUFFER
			engineGbRoughness = roughnessFactor;
		#endif
	#endif
`}			normal = ${t?"microBend( normal, mcX, mcY, mcU, mcV, mcM.xy )":"normalize( normal + mcT * mcM.xy )"};
	#ifdef ENGINE_GBUFFER
			engineGbN = normal;
	#endif
		}
	}
`}}export{w as G,g as M,x as a,d as b,T as c,R as m,$ as p};
