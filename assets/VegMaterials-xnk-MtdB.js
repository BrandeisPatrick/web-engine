import{S as T}from"./three.module-Dt1S_jJM.js";import{G as x}from"./GBuffer-aJtQ9qTC.js";import{C as S,a as d,ed as C,em as P,D as p,l as E,as as N,at as I}from"./three.core-BG5Iv3B7.js";const u=`
float vegIGN( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
float vegHash( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
`,A=`
vec3 vegTint( vec3 c, float jit, vec4 tint ) {
  c *= ( 0.86 + 0.28 * jit ) * mix( vec3( 1.05, 1.03, 0.86 ), vec3( 0.93, 1.0, 1.08 ), fract( jit * 7.7 ) );
  float l = dot( c, vec3( 0.299, 0.587, 0.114 ) );
  return mix( c, l * tint.rgb * 2.4, tint.a );
}
`,y=`reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}`,D=`reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
	#ifdef VEG_LIGHTING
	{
		float vnl = dot( geometryNormal, directLight.direction );
		float vWrap = saturate( ( vnl + 0.8 ) / 1.8 ) - saturate( vnl );
		float vBack = pow( saturate( dot( - geometryViewDir, directLight.direction ) ), 3.0 );
		reflectedLight.directDiffuse += directLight.color * BRDF_Lambert( material.diffuseColor ) * vLeaf * ( vWrap + vBack * 1.1 * vec3( 1.0, 1.15, 0.5 ) );
	}
	#endif
	#ifdef FOLIAGE_LIGHT
	{ // applyFoliageLighting: uFoliage = (wrap, translucency, rim, ambient lift), uFoliageTint = transmitted colour
		float fnl = dot( geometryNormal, directLight.direction );
		float fWrap = saturate( ( fnl + uFoliage.x ) / ( 1.0 + uFoliage.x ) ) - saturate( fnl );
		float fToward = saturate( dot( - geometryViewDir, directLight.direction ) );
		float fBack = pow( fToward, 4.0 ) * 0.7 + pow( fToward, 16.0 ) * 0.6;
		float fRim = pow( 1.0 - saturate( abs( dot( geometryNormal, geometryViewDir ) ) ), 2.5 ) * ( 0.25 + 0.75 * fToward );
		vec3 fAlb = material.diffuseColor;
		reflectedLight.directDiffuse += directLight.color * ( BRDF_Lambert( fAlb ) * ( fWrap + fBack * uFoliage.y * uFoliageTint * 3.0 )
			+ fRim * uFoliage.z * ( fAlb * 0.6 + 0.03 ) * uFoliageTint );
	}
	#endif
}`;function _(e){const n=T.lights_physical_pars_fragment;return n.includes(y)?e.replace("#include <lights_physical_pars_fragment>",n.replace(y,D)):(console.warn("[trees] lighting patch anchor not found"),e)}const G=`
uniform float uTime;
uniform float uTimePrev; // the wind's time at the last frame drawn (G-buffer velocity)
uniform vec3 uViewPos;
uniform vec4 uFade; // x fade start, y fade end, z wind strength, w per-instance card drop fraction
attribute vec4 veg;
#ifdef VEG_TINT
attribute vec4 aTint;
varying vec4 vTint;
#endif
varying float vLeaf;
varying float vFade;
varying float vJit;
#ifdef VEG_NEAR_FADE
uniform vec2 uNearFade; // fade-in start, end (the hero level fades out over the same span)
varying float vFadeIn;
#endif
vec3 vegWind, vegWindPrev;
`+u+`
// sway (crown-weighted, gusts travelling across the city) + leaf flutter at time t; ph the tree's phase, w its weight
vec3 vegWindAt( float t, vec3 iP, float ph, float w ) {
	vec2 dirW = vec2( 0.8, 0.6 );
	float g = 0.55 + 0.45 * sin( t * 0.33 + iP.x * 0.004 + iP.z * 0.003 );
	float s1 = sin( t * 1.2 + ph ) * 0.6 + sin( t * 2.3 + ph * 1.7 ) * 0.25;
	float s2 = cos( t * 1.05 + ph * 2.1 ) * 0.35;
	vec3 o = vec3( 0.0 );
	o.xz = ( dirW * ( 0.35 + s1 ) + vec2( - dirW.y, dirW.x ) * s2 ) * g * w;
	o.y = - abs( s1 ) * w * g * 0.12;
	float fl = sin( t * 6.3 + veg.z * 61.0 + ph ) * veg.w * 0.05 * ( 0.4 + g );
	return o + vec3( 0.6, 1.0, - 0.45 ) * fl;
}
`,b=`
vec3 transformed = vec3( position );
vegWind = vec3( 0.0 ); vegWindPrev = vec3( 0.0 );
{
#ifdef USE_INSTANCING
	vec3 iP = instanceMatrix[ 3 ].xyz;
#else
	vec3 iP = vec3( 0.0 );
#endif
	float ih = vegHash( iP.xz );
	vJit = ih;
	vLeaf = veg.y;
#ifdef VEG_TINT
	vTint = aTint;
#endif
	float dist = distance( uViewPos, iP );
	vFade = 1.0 - smoothstep( uFade.x, uFade.y, dist );
#ifdef VEG_DEPTH
	vFade *= 1.0 - smoothstep( 95.0, 125.0, dist ); // shadow casters only near the camera (shadow box is +-130 m)
#endif
#ifdef VEG_NEAR_FADE
	vFadeIn = smoothstep( uNearFade.x, uNearFade.y, dist );
	if ( vFadeIn <= 0.0 ) vFade = 0.0;
#endif
	if ( vFade <= 0.0 || ( veg.y > 0.5 && fract( veg.z * 13.17 + ih * 7.31 ) < uFade.w ) ) transformed = vec3( 0.0, -20.0, 0.0 );
	float w = veg.x * uFade.z;
	if ( w > 0.0 ) {
		vegWind = vegWindAt( uTime, iP, ih * 6.2831853, w );
#ifdef ENGINE_GBUFFER
		vegWindPrev = vegWindAt( uTimePrev, iP, ih * 6.2831853, w );
#endif
	}
}
`,R=`
vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition.xyz += vegWind;
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;
`+x+`
#ifdef ENGINE_GBUFFER
	vEngineClipPrev += engineViewToPrevClip * vec4( mat3( modelViewMatrix ) * ( vegWindPrev - vegWind ), 0.0 );
#endif
`,L=`
#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = vec4( transformed, 1.0 );
	#ifdef USE_INSTANCING
		worldPosition = instanceMatrix * worldPosition;
	#endif
	worldPosition.xyz += vegWind;
	worldPosition = modelMatrix * worldPosition;
#endif
`,F=`
varying float vFade;
#ifdef VEG_NEAR_FADE
varying float vFadeIn;
#endif
`,M=F+`
varying float vLeaf;
varying float vJit;
#ifdef VEG_TINT
varying vec4 vTint;
#endif
`+u+A,w=`
if ( vFade < 0.999 && vegIGN( gl_FragCoord.xy ) > vFade ) discard;
#ifdef VEG_NEAR_FADE
if ( vFadeIn < 0.999 && vegIGN( gl_FragCoord.xy ) <= 1.0 - vFadeIn ) discard; // complementary to the hero level's fade-out
#endif
`,V=`
#ifdef USE_MAP
	diffuseColor *= texture2D( map, vMapUv );
#endif
#ifdef VEG_TINT
	if ( vLeaf > 0.5 ) diffuseColor.rgb = vegTint( diffuseColor.rgb, vJit, vTint );
#endif
`,z=`
float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
vec3 normal = normalize( vNormal );
#ifdef DOUBLE_SIDED
	normal *= mix( faceDirection, 1.0, step( 0.5, vLeaf ) );
#endif
vec3 nonPerturbedNormal = normal;
`;function h(e,n){return e=e.replace("#include <common>",`#include <common>
`+G).replace("#include <begin_vertex>",b).replace("#include <project_vertex>",R),n&&(e=e.replace("#include <worldpos_vertex>",L)),e}function $(e,n,a){const o={value:new d(a.start,a.end,a.wind??1,a.drop??0)},t=a.near?{value:new E(a.near.start,a.near.end)}:null,l=t?{VEG_NEAR_FADE:""}:{},c=t?"-n":"",r=new P({map:e,vertexColors:!0,roughness:.8,metalness:0,side:p,alphaTest:.5,alphaToCoverage:!0,envMapIntensity:.9});r.defines={VEG_LIGHTING:"",VEG_TINT:"",...l},r.onBeforeCompile=i=>{i.uniforms.uTime=n.uTime,i.uniforms.uTimePrev=n.uTimePrev,i.uniforms.uViewPos=n.uViewPos,i.uniforms.uFade=o,t&&(i.uniforms.uNearFade=t),i.vertexShader=h(i.vertexShader,!0);let s=i.fragmentShader.replace("#include <common>",`#include <common>
`+M).replace("#include <clipping_planes_fragment>",`#include <clipping_planes_fragment>
`+w).replace("#include <map_fragment>",V).replace("#include <normal_fragment_begin>",z);i.fragmentShader=_(s)},r.customProgramCacheKey=()=>"veg-near-v1"+c,r.userData.uFade=o;const f=new N({depthPacking:I,map:e,alphaTest:.5,side:p});return f.defines={VEG_DEPTH:"",...l},f.onBeforeCompile=i=>{i.uniforms.uTime=n.uTime,i.uniforms.uViewPos=n.uViewPos,i.uniforms.uFade=o,t&&(i.uniforms.uNearFade=t),i.vertexShader=h(i.vertexShader,!1),i.fragmentShader=i.fragmentShader.replace("#include <common>",`#include <common>
`+F+u).replace("#include <clipping_planes_fragment>",`#include <clipping_planes_fragment>
`+w)},f.customProgramCacheKey=()=>"veg-depth-v1"+c,r.userData.depth=f,r}const O=`
uniform vec3 uViewPos;
uniform vec4 uFade;          // x fade-in start, y fade-in end
uniform vec4 uSpecies[ 8 ];  // local bounding sphere centre xyz, radius
uniform vec4 uAtlas;         // columns, cell width (uv), cell height (uv), inner padding (cell fraction)
attribute vec4 iPos;         // x, ground y, z, yaw
attribute vec4 iScl;         // horizontal scale, vertical scale, species, -
attribute vec4 aTint;
varying vec4 vTint;
varying float vFade;
varying float vJit;
varying vec2 vQ;
varying vec4 vCA;
varying vec4 vCB;
varying vec3 vW;
varying vec2 vYaw;
vec3 impC; vec3 impR; vec3 impU; float impRw; float impRh;
vec2 impCell( float sp, float row, float k ) {
  float idx = sp * 20.0 + ( row < 1.5 ? row * 8.0 + k : 16.0 + k );
  float col = mod( idx, uAtlas.x ), r = floor( idx / uAtlas.x );
  return vec2( col * uAtlas.y, r * uAtlas.z );
}
`+u,W=`
{
	float sp = floor( iScl.z + 0.5 );
	vec4 S = uSpecies[ int( sp ) ];
	float cy = cos( iPos.w ), sy = sin( iPos.w );
	vYaw = vec2( cy, sy );
	impC = iPos.xyz + vec3( S.x * cy + S.z * sy, S.y, - S.x * sy + S.z * cy ) * vec3( iScl.x, iScl.y, iScl.x );
	vec3 toCam = uViewPos - impC;
	float dist = length( toCam );
	vec3 f = toCam / max( dist, 1e-3 );
	impR = cross( vec3( 0.0, 1.0, 0.0 ), f );
	float rl = length( impR );
	impR = rl > 1e-4 ? impR / rl : vec3( 1.0, 0.0, 0.0 );
	impU = cross( f, impR );
	impRw = S.w * iScl.x; impRh = S.w * iScl.y;
	vFade = smoothstep( uFade.x, uFade.y, dist );
	vJit = vegHash( iPos.xz );
	vTint = aTint;
	vQ = position.xy * 0.5 + 0.5;
	// view direction in the tree's local frame -> baked cell pair per elevation row
	vec3 fl = vec3( f.x * cy - f.z * sy, f.y, f.x * sy + f.z * cy );
	float az = atan( fl.x, fl.z );
	float el = degrees( asin( clamp( fl.y, -1.0, 1.0 ) ) );
	float e = clamp( ( el - 10.0 ) / 35.0, 0.0, 2.0 );
	float e0 = min( floor( e ), 1.0 ), we = e - e0, e1 = e0 + 1.0;
	float a8 = fract( az / 6.2831853 ) * 8.0;
	float a0 = floor( a8 ), wa = a8 - a0;
	float n1 = e1 > 1.5 ? 4.0 : 8.0;
	float b4 = fract( az / 6.2831853 ) * n1;
	float b0 = floor( b4 ), wb = b4 - b0;
	vCA = vec4( impCell( sp, e0, a0 ), impCell( sp, e0, mod( a0 + 1.0, 8.0 ) ) );
	vCB = vec4( impCell( sp, e1, b0 ), impCell( sp, e1, mod( b0 + 1.0, n1 ) ) );
	vW = vec3( wa, wb, we );
}
vec3 objectNormal = normalize( uViewPos - impC );
`,B=`
vec3 transformed = impC + impR * position.x * impRw + impU * position.y * impRh;
if ( vFade <= 0.0 ) transformed = impC;
`,U=`
vec4 mvPosition = modelViewMatrix * vec4( transformed, 1.0 );
gl_Position = projectionMatrix * mvPosition;
`+x,j=`
#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = modelMatrix * vec4( transformed, 1.0 );
#endif
`,H=`
uniform sampler2D uNormalAtlas;
uniform vec4 uAtlas;
varying vec4 vTint;
varying float vFade;
varying float vJit;
varying vec2 vQ;
varying vec4 vCA;
varying vec4 vCB;
varying vec3 vW;
varying vec2 vYaw;
float vLeaf;
`+u+A,k=`
if ( vFade < 0.999 && vegIGN( gl_FragCoord.xy ) <= 1.0 - vFade ) discard;
`,J=`
vLeaf = 1.0;
vec2 iq = uAtlas.w + vQ * ( 1.0 - 2.0 * uAtlas.w );
vec2 ics = uAtlas.yz;
vec4 iA = mix( texture2D( map, vCA.xy + iq * ics ), texture2D( map, vCA.zw + iq * ics ), vW.x );
vec4 iB = mix( texture2D( map, vCB.xy + iq * ics ), texture2D( map, vCB.zw + iq * ics ), vW.y );
vec4 iAlb = mix( iA, iB, vW.z );
vec4 nA = mix( texture2D( uNormalAtlas, vCA.xy + iq * ics ), texture2D( uNormalAtlas, vCA.zw + iq * ics ), vW.x );
vec4 nB = mix( texture2D( uNormalAtlas, vCB.xy + iq * ics ), texture2D( uNormalAtlas, vCB.zw + iq * ics ), vW.y );
vec4 iNrm = mix( nA, nB, vW.z );
diffuseColor *= iAlb;
diffuseColor.rgb = vegTint( diffuseColor.rgb * 0.93, vJit, vTint );
`,q=`
float faceDirection = 1.0;
vec3 nObj = iNrm.xyz * 2.0 - 1.0;
nObj = length( nObj ) > 0.05 ? normalize( nObj ) : vec3( 0.0, 1.0, 0.0 );
vec3 nW = vec3( vYaw.x * nObj.x + vYaw.y * nObj.z, nObj.y, - vYaw.y * nObj.x + vYaw.x * nObj.z );
vec3 normal = normalize( ( viewMatrix * vec4( nW, 0.0 ) ).xyz );
vec3 nonPerturbedNormal = normal;
`;function ee(e,n,a,o,t,l){const c={value:new d(l.start,l.end,0,0)},r={value:Array.from({length:8},(v,g)=>{const m=o[g];return m?new d(m.cx,m.cy,m.cz,m.r):new d(0,0,0,1)})},f={value:new d(t.cols,t.cellU,t.cellV,t.pad)},i={value:n},s=new P({map:e,roughness:.85,metalness:0,alphaTest:.5,alphaToCoverage:!0,side:p,envMapIntensity:.9});return s.defines={VEG_LIGHTING:""},s.onBeforeCompile=v=>{Object.assign(v.uniforms,{uViewPos:a.uViewPos,uFade:c,uSpecies:r,uAtlas:f,uNormalAtlas:i}),v.vertexShader=v.vertexShader.replace("#include <common>",`#include <common>
`+O).replace("#include <beginnormal_vertex>",W).replace("#include <begin_vertex>",B).replace("#include <project_vertex>",U).replace("#include <worldpos_vertex>",j);const g=v.fragmentShader.replace("#include <common>",`#include <common>
`+H).replace("#include <clipping_planes_fragment>",`#include <clipping_planes_fragment>
`+k).replace("#include <map_fragment>",J).replace("#include <normal_fragment_begin>",q);v.fragmentShader=_(g)},s.customProgramCacheKey=()=>"veg-impostor-v1",s.userData.uFade=c,s.userData.impostor={uAtlas:f,uSpecies:r},s}const K={wrap:.6,translucency:.7,rim:1.2,ambient:.35,tint:[1,.82,.5]};function Y(e,n=!0){if(!n||!e||!e.isMeshStandardMaterial)return null;if(e.userData.foliageLight)return e.userData.foliageLight;const a={...K,...n===!0?{}:n},o={uFoliage:{value:new d(a.wrap,a.translucency,a.rim,a.ambient)},uFoliageTint:{value:new S(a.tint[0],a.tint[1],a.tint[2])}};e.userData.foliageLight=o,e.defines={...e.defines||{},FOLIAGE_LIGHT:""};const t=e.onBeforeCompile,l=e.customProgramCacheKey!==C.prototype.customProgramCacheKey?e.customProgramCacheKey:null,c=t?t.toString():"";return e.onBeforeCompile=function(r,f){t&&t.call(this,r,f),Object.assign(r.uniforms,o);let i=r.fragmentShader.replace("#include <common>",`#include <common>
uniform vec4 uFoliage;
uniform vec3 uFoliageTint;`);i=_(i),r.fragmentShader=i.replace("#include <lights_fragment_end>",`#include <lights_fragment_end>
reflectedLight.indirectDiffuse *= 1.0 + uFoliage.w;`)},e.customProgramCacheKey=function(){return(l?l.call(this):c)+"|foliage-light-v1"},e.needsUpdate=!0,o}function ie(e,n=!0,a=null){let o=0;return!e||!n||e.traverse(t=>{const l=Array.isArray(t.material)?t.material:t.material?[t.material]:[];for(const c of l)c.isMeshStandardMaterial&&!c.userData.foliageLight&&(!a||a(c,t))&&Y(c,n)&&o++}),o}export{K as D,ie as a,Y as b,$ as c,ee as d};
