import{S as T}from"./three.module-CTtinNQV.js";import{s as y}from"./mathDet-laHKZuJM.js";import{ee as I,J as D,V as g,at as L,b as v,au as V,av as j,n as E}from"./three.core-CCaHzPab.js";const q=`float mpIGN( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
`,U=`float mpHash( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
`;function re(){return{uTime:{value:0},uViewPos:{value:new g(0,-1e6,0)}}}function se(e,o,r,s){e.uTime.value=Number.isFinite(s)?s:e.uTime.value+(o||0),r&&e.uViewPos&&e.uViewPos.value.copy(r)}function ae(e,o={}){const r=o.direction||[.8,.6],s=Math.hypot(r[0],r[1])||1,i={value:new v(r[0]/s,r[1]/s,o.strength??1,o.frequency??1)},n={value:new v(1/(o.height??1),o.flutter??0,0,0)},t=o.weight??"height";let a="",l;if(t==="height")l="pow( clamp( position.y * uWindB.x, 0.0, 1.0 ), 2.0 )";else if(t.startsWith("attr:")){const[u,c]=t.slice(5).split(".");a=`attribute vec4 ${u};
`,l=`${u}.${c||"x"}`}else l=t;return{key:`wind(${t})`,uniforms:{uTime:e.uTime,uWind:i,uWindB:n},depth:!0,vertexPars:`uniform float uTime;
uniform vec4 uWind;
uniform vec4 uWindB;
${a}`,vertexBegin:`
	{
		float mpW = ${l};
		if ( mpW > 0.0 ) {
			float t = uTime * uWind.w, ph = mpHash( mpInstancePos.xz ) * 6.2831853;
			vec2 dirW = uWind.xy;
			float g = 0.55 + 0.45 * sin( t * 0.33 + mpInstancePos.x * 0.004 + mpInstancePos.z * 0.003 );
			float s1 = sin( t * 1.2 + ph ) * 0.6 + sin( t * 2.3 + ph * 1.7 ) * 0.25;
			float s2 = cos( t * 1.05 + ph * 2.1 ) * 0.35;
			mpOffset.xz += ( dirW * ( 0.35 + s1 ) + vec2( - dirW.y, dirW.x ) * s2 ) * g * mpW * uWind.z;
			mpOffset.y -= abs( s1 ) * mpW * g * 0.12 * uWind.z;
			if ( uWindB.y > 0.0 ) mpOffset += vec3( 0.6, 1.0, - 0.45 ) * sin( t * 6.3 + dot( position, vec3( 17.0, 31.0, 23.0 ) ) + ph ) * uWindB.y * mpW;
		}
	}
`}}function ce(e,o={}){const r={value:new v(o.start??100,o.end??120,o.mode==="in"?1:0,0)};return{key:"dither",uniforms:{uViewPos:e.uViewPos,uFade:r},depth:!0,vertexPars:`uniform vec3 uViewPos;
uniform vec4 uFade;
varying float vMpFade;
`,vertexBegin:`
	{
		float s = smoothstep( uFade.x, uFade.y, distance( uViewPos, mpInstancePos ) );
		vMpFade = uFade.z > 0.5 ? s : 1.0 - s;
		if ( vMpFade <= 0.0 ) { transformed = vec3( 0.0 ); mpCollapsed = true; }
	}
`,fragmentPars:`uniform vec4 uFade;
varying float vMpFade;
`,fragmentDiscard:`
	if ( vMpFade < 0.999 ) {
		float n = mpIGN( gl_FragCoord.xy );
		if ( uFade.z > 0.5 ? n <= 1.0 - vMpFade : n > vMpFade ) discard;
	}
`}}const Y=`
float wxHash( vec3 p ) { p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) ); p += dot( p, p.yxz + 33.33 ); return fract( ( p.x + p.y ) * p.z ); }
float wxNoise( vec3 x ) {
	vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
	return mix( mix( mix( wxHash( i ), wxHash( i + vec3( 1.0, 0.0, 0.0 ) ), f.x ), mix( wxHash( i + vec3( 0.0, 1.0, 0.0 ) ), wxHash( i + vec3( 1.0, 1.0, 0.0 ) ), f.x ), f.y ),
		mix( mix( wxHash( i + vec3( 0.0, 0.0, 1.0 ) ), wxHash( i + vec3( 1.0, 0.0, 1.0 ) ), f.x ), mix( wxHash( i + vec3( 0.0, 1.0, 1.0 ) ), wxHash( i + vec3( 1.0, 1.0, 1.0 ) ), f.x ), f.y ), f.z );
}
void wxWeather( inout vec3 col, inout float rough, vec3 p, vec3 n, float h, float pw, vec4 A, vec4 B, vec4 C, vec3 grimeCol, vec3 chipCol ) {
	float s = A.w, sd = C.w * 17.31;
	vec3 q = p * s;
	float m1 = wxNoise( q * 0.29 + sd ), m2 = wxNoise( q * 1.07 + sd + 11.7 );
	float m = 0.65 * m1 + 0.35 * m2;
	float wall = 1.0 - smoothstep( 0.55, 0.9, abs( n.y ) );
	// macro variation: value at two scales, a slight warm / cool drift, roughness
	col *= 1.0 + A.x * ( m - 0.5 ) * 2.0;
	col *= 1.0 + A.y * ( m2 - 0.5 ) * 2.0 * vec3( 1.0, 0.15, - 0.9 );
	rough += A.z * ( ( m2 - 0.5 ) * 1.4 + ( m1 - 0.5 ) * 0.8 );
	// mottling at hand scale (~30 cm), faded out where a pixel is over ~5 cm (it would only shimmer)
	float mot = 1.0 - smoothstep( 0.02, 0.06, pw );
	if ( mot > 0.0 ) col *= 1.0 + A.x * 0.45 * ( wxNoise( q * 3.3 + sd + 5.3 ) - 0.5 ) * 2.0 * mot;
	// sun fading: patchy, paler and greyer, more on the upper parts
	if ( C.x > 0.0 ) {
		float l = dot( col, vec3( 0.299, 0.587, 0.114 ) );
		float fd = C.x * smoothstep( 0.3, 0.75, m1 ) * ( 0.6 + 0.4 * smoothstep( 1.0, 8.0, h ) );
		col = mix( col, vec3( l ) * 1.05 + 0.015, fd );
	}
	// rain streaks on walls: columns of runs along the wall, broken up along their length
	if ( B.z > 0.0 && wall > 0.0 ) {
		vec2 t = normalize( vec2( - n.z, n.x ) + 1e-5 );
		float u = dot( p.xz, t ) * s, y = p.y * s * B.w;
		float c1 = wxNoise( vec3( u * 2.7, y * 0.6, sd + 3.1 ) ), c2 = wxNoise( vec3( u * 8.5, y * 1.9, sd + 7.9 ) );
		float gate = smoothstep( 0.4, 0.75, wxNoise( vec3( u * 0.42, y * 0.18, sd + 1.3 ) ) );
		float st = smoothstep( 0.52, 0.85, c1 * 0.68 + c2 * 0.42 ) * gate * wall * B.z;
		col *= mix( vec3( 1.0 ), grimeCol, st );
		rough += st * 0.08;
	}
	// grime rising from the ground (ragged top, patchy)
	if ( B.x > 0.0 && h < B.y * 1.45 ) {
		float e = wxNoise( vec3( p.x * s * 1.9, p.z * s * 1.9, sd + 5.0 ) );
		float g = 1.0 - smoothstep( 0.0, B.y * ( 0.5 + 0.9 * e ), h );
		g *= ( 0.7 + 0.6 * m1 ) * mix( 0.35, 1.0, wall );
		g = clamp( g * B.x, 0.0, 1.0 );
		col *= mix( vec3( 1.0 ), grimeCol, g );
		rough = mix( rough, 1.0, g * 0.4 );
	}
	// dust and dirt settled on up-facing faces (ledges, sills, tops)
	if ( C.z > 0.0 ) {
		float up = smoothstep( 0.6, 0.95, n.y ) * C.z * ( 0.45 + 0.8 * m2 );
		col = mix( col, col * grimeCol * 0.9, clamp( up, 0.0, 1.0 ) );
		rough = mix( rough, 1.0, up * 0.5 );
	}
	// chips: small spots where the paint is gone (only where a pixel is under ~2 cm)
	if ( C.y > 0.0 ) {
		float near = 1.0 - smoothstep( 0.006, 0.025, pw );
		if ( near > 0.0 ) {
			float c = wxNoise( q * 7.0 + sd + 2.0 ) * 0.62 + wxNoise( q * 23.0 + sd ) * 0.38;
			float th = 0.86 - 0.1 * C.y * m1;
			float chip = smoothstep( th, th + 0.015, c ) * near * min( 1.0, C.y * 1.5 );
			col = mix( col, chipCol, chip * 0.85 );
			rough = mix( rough, 0.95, chip );
		}
	}
	rough = clamp( rough, 0.04, 1.0 );
}
`,$=Object.freeze({seed:0,scale:1,macro:.12,hue:.03,roughness:.1,grime:.35,grimeHeight:1,grimeColor:[.58,.53,.45],ground:0,streaks:.3,streakLength:3,fade:0,chips:0,chipColor:[.62,.6,.56],dust:.25});function J(e={}){const o={...$,...e};return{uWxA:{value:new v(o.macro,o.hue,o.roughness,o.scale)},uWxB:{value:new v(o.grime,o.grimeHeight,o.streaks,1/Math.max(.1,o.streakLength))},uWxC:{value:new v(o.fade,o.chips,o.dust,o.seed%1e3)},uWxGrime:{value:new g(...o.grimeColor)},uWxChip:{value:new g(...o.chipColor)},uWxGround:{value:new E(o.ground==="origin"?0:o.ground,o.ground==="origin"?1:0)}}}function le(e={}){return{key:"weather",worldPosition:!0,uniforms:J(e),depth:!1,fragmentPars:`uniform vec4 uWxA;
uniform vec4 uWxB;
uniform vec4 uWxC;
uniform vec3 uWxGrime;
uniform vec3 uWxChip;
uniform vec2 uWxGround;
${Y}`,fragmentSurface:`
	{
		vec3 wxN = normalize( ( vec4( nonPerturbedNormal, 0.0 ) * viewMatrix ).xyz );
		float wxH0 = mix( uWxGround.x, vMpOrigin.y, uWxGround.y );
		float wxR = 0.5;
	#if defined( STANDARD ) || defined( PHYSICAL )
		wxR = roughnessFactor;
	#endif
		wxWeather( diffuseColor.rgb, wxR, vMpWorld, wxN, vMpWorld.y - wxH0, length( fwidth( vMpWorld ) ), uWxA, uWxB, uWxC, uWxGrime, uWxChip );
	#if defined( STANDARD ) || defined( PHYSICAL )
		roughnessFactor = wxR;
	#endif
	}
`}}const P=e=>e-Math.floor(e);function K(e,o,r){let s=P(e*.1031),i=P(o*.103),n=P(r*.0973);const t=s*(i+33.33)+i*(s+33.33)+n*(n+33.33);return s+=t,i+=t,n+=t,P((s+i)*n)}function x(e,o,r){const s=Math.floor(e),i=Math.floor(o),n=Math.floor(r);let t=e-s,a=o-i,l=r-n;t=t*t*(3-2*t),a=a*a*(3-2*a),l=l*l*(3-2*l);const u=(f,w,d)=>f+(w-f)*d,c=(f,w,d)=>K(s+f,i+w,n+d);return u(u(u(c(0,0,0),c(1,0,0),t),u(c(0,1,0),c(1,1,0),t),a),u(u(c(0,0,1),c(1,0,1),t),u(c(0,1,1),c(1,1,1),t),a),l)}function X(e,o,r,s){const i={...$,...e},n=i.scale,t=i.seed%1e3*17.31,a=o[0]*n,l=o[1]*n,u=o[2]*n,c=x(a*.29+t,l*.29+t,u*.29+t),f=x(a*1.07+t+11.7,l*1.07+t+11.7,u*1.07+t+11.7),w=.65*c+.35*f,d=1-y(.55,.9,Math.abs(r[1])),z=1+i.macro*(w-.5)*2,A=i.hue*(f-.5)*2;let h=[z*(1+A),z*(1+A*.15),z*(1-A*.9)],W=i.roughness*((f-.5)*1.4+(c-.5)*.8);const C=i.grimeColor,H=m=>[1+(C[0]-1)*m,1+(C[1]-1)*m,1+(C[2]-1)*m],F=m=>{h=[h[0]*m[0],h[1]*m[1],h[2]*m[2]]};if(i.streaks>0&&d>0){let m=-r[2],p=r[0];const M=Math.hypot(m,p)||1;m/=M,p/=M;const N=(o[0]*m+o[2]*p)*n,_=o[1]*n/Math.max(.1,i.streakLength),G=x(N*2.7,_*.6,t+3.1),R=x(N*8.5,_*1.9,t+7.9),S=y(.52,.85,G*.68+R*.42)*y(.4,.75,x(N*.42,_*.18,t+1.3))*d*i.streaks;F(H(S)),W+=S*.08}if(i.grime>0){const m=x(o[0]*n*1.9,o[2]*n*1.9,t+5);let p=1-y(0,i.grimeHeight*(.5+.9*m),s);p=Math.min(1,Math.max(0,p*(.7+.6*c)*(.35+.65*d)*i.grime)),F(H(p)),W+=(1-W)*p*.4}if(i.dust>0){const m=Math.min(1,y(.6,.95,r[1])*i.dust*(.45+.8*f));h=h.map((p,M)=>p+(p*C[M]*.9-p)*m)}return{mul:h,rough:W}}function ue(e,o={},r=null){const s=e.attributes.position,i=e.attributes.normal;if(!s||!i)throw new Error("bakeWeathering: position and normal attributes required");let n=e.attributes.color;n||(n=new D(new Float32Array(s.count*3).fill(1),3),e.setAttribute("color",n));const t=o.ground==="origin"?r?new g().setFromMatrixPosition(r).y:0:o.ground??0,a=new g,l=new g,u=r?new L().getNormalMatrix(r):null;for(let c=0;c<s.count;c++){a.fromBufferAttribute(s,c),l.fromBufferAttribute(i,c),r&&(a.applyMatrix4(r),l.applyMatrix3(u).normalize());const f=X(o,[a.x,a.y,a.z],[l.x,l.y,l.z],a.y-t);n.setXYZ(c,n.getX(c)*f.mul[0],n.getY(c)*f.mul[1],n.getZ(c)*f.mul[2])}return n.needsUpdate=!0,e}const b="mvPosition = modelViewMatrix * mvPosition;",k="worldPosition = modelMatrix * worldPosition;";function Z(e,o){const r=T,s=o.map(n=>n.vertexPars||"").join(""),i=o.map(n=>n.vertexBegin||"").join("");return e=e.replace("#include <common>",`#include <common>
${U}vec3 mpOffset;
vec3 mpInstancePos;
bool mpCollapsed;
${s}`),e=e.replace("#include <begin_vertex>",`#include <begin_vertex>
mpOffset = vec3( 0.0 );
mpCollapsed = false;
#ifdef USE_INSTANCING
	mpInstancePos = ( modelMatrix * vec4( instanceMatrix[ 3 ].xyz, 1.0 ) ).xyz;
#else
	mpInstancePos = modelMatrix[ 3 ].xyz;
#endif
${i}`),r.project_vertex.includes(b)||console.warn("[MaterialPatches] project_vertex anchor missing"),e=e.replace("#include <project_vertex>",r.project_vertex.replace(b,`if ( ! mpCollapsed ) mvPosition.xyz += mpOffset;
${b}`)),e.includes("#include <worldpos_vertex>")&&(e=e.replace("#include <worldpos_vertex>",r.worldpos_vertex.replace(k,`if ( ! mpCollapsed ) worldPosition.xyz += mpOffset;
	${k}`))),o.some(n=>n.worldPosition)&&(e=e.replace("#include <common>",`#include <common>
${O}`),e=e.replace(/(if \( ! mpCollapsed \) mvPosition\.xyz \+= mpOffset;\n)/,`$1${Q}`)),e}const O=`varying vec3 vMpWorld;
varying vec3 vMpOrigin;
`,Q=`vMpWorld = ( modelMatrix * vec4( mvPosition.xyz, 1.0 ) ).xyz;
vMpOrigin = mpInstancePos;
`;function ee(e,o){const s=(o.some(t=>t.worldPosition)?O:"")+o.map(t=>t.fragmentPars||"").join(""),i=o.map(t=>t.fragmentDiscard||"").join(""),n=o.map(t=>t.fragmentSurface||"").join("");return!s&&!i&&!n?e:(e=e.replace("#include <common>",`#include <common>
${q}${s}`),n&&(e.includes(B)||console.warn("[MaterialPatches] normal_fragment_maps anchor missing: surface patch skipped"),e=e.replace(B,`${B}
${n}`)),e.replace("#include <clipping_planes_fragment>",`#include <clipping_planes_fragment>
${i}`))}const B="#include <normal_fragment_maps>";function oe(e,o,{cacheKey:r}={}){const s=e.onBeforeCompile,i=Object.assign({},...o.map(a=>a.uniforms||{}));e.onBeforeCompile=(a,l)=>{s&&s!==I.prototype.onBeforeCompile&&s.call(e,a,l),Object.assign(a.uniforms,i),o.some(u=>u.vertexPars||u.vertexBegin||u.worldPosition)&&(a.vertexShader=Z(a.vertexShader,o)),a.fragmentShader=ee(a.fragmentShader,o)};const n=r||`mp:${o.map(a=>a.key).join("|")}`,t=e.customProgramCacheKey;return e.customProgramCacheKey=()=>`${t.call(e)}|${n}`,e.userData.patchUniforms=i,e.userData.patches=o,e.needsUpdate=!0,e}function me(e,o={}){const r=(e.userData.patches||[]).filter(i=>i.depth!==!1),s=new V({depthPacking:j,map:e.map||null,alphaMap:e.alphaMap||null,alphaTest:e.alphaTest||0,side:e.side,...o});return oe(s,r)}export{Y as G,$ as W,oe as a,q as b,U as c,ue as d,re as e,ce as f,X as g,J as h,ae as i,me as m,se as u,le as w};
