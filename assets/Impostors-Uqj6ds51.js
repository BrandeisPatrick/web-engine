import{W as Le}from"./three.module-Dt1S_jJM.js";import{F as We}from"./Pass-CoGsOzd1.js";import{d as te,f as Ve,a as Ue,b as we}from"./MipChain-N45aSQ2N.js";import{m as xe}from"./TextureCompress-C7ZH-gRi.js";import{m as je}from"./TextureSets-Cx4Hh_3f.js";import{b as Ge}from"./MaterialPatches-BNvgsAE2.js";import{G as $e}from"./GBuffer-aJtQ9qTC.js";import{dA as He,df as oe,dz as ae,i as Ce,S as ye,v as Se,C as Ke,D as Me,z as ke,eY as qe,O as Ye,b as re,ah as U,J as Qe,V as be,a as F,l as Je,em as Xe,x as Ze}from"./three.core-BG5Iv3B7.js";const ne=[{el:10,n:8},{el:45,n:8},{el:80,n:4}];function et(r=ne){const e=[];for(const a of r)for(let n=0;n<a.n;n++)e.push({az:n/a.n*Math.PI*2,el:a.el});return e}const tt=`
varying vec2 vUv; varying vec3 vN; varying vec3 vC;
void main() {
	vUv = uv; vN = normal;
#ifdef HAS_VCOLOR
	vC = color;
#else
	vC = vec3( 1.0 );
#endif
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,Re=`
uniform sampler2D map;
uniform vec3 uTint;
uniform float uAlphaTest;
varying vec2 vUv; varying vec3 vN; varying vec3 vC;
vec4 bakeTexel() {
#ifdef HAS_MAP
	vec4 t = texture2D( map, vUv );
#else
	vec4 t = vec4( 1.0 );
#endif
	if ( t.a < uAlphaTest ) discard;
	return t;
}
`,ot=Re+`
vec3 toSRGB( vec3 c ) { c = max( c, 0.0 ); return mix( c * 12.92, 1.055 * pow( c, vec3( 1.0 / 2.4 ) ) - 0.055, step( 0.0031308, c ) ); }
void main() {
	vec4 t = bakeTexel();
#ifdef HAS_TINT
	t.rgb *= uTint;
#endif
	gl_FragColor = vec4( toSRGB( t.rgb * vC ), 1.0 );
}`,at=Re+`
void main() { vec4 t = bakeTexel(); gl_FragColor = vec4( normalize( vN ) * 0.5 + 0.5, 1.0 ); }`,rt=`
void main() { gl_Position = vec4( position.xy, 0.0, 1.0 ); }`,nt=`
uniform sampler2D tSrc;
uniform vec3 uEmpty;
void main() {
	ivec2 o = ivec2( gl_FragCoord.xy ) * K;
	vec4 acc = vec4( 0.0 );
	for ( int j = 0; j < K; j ++ ) for ( int i = 0; i < K; i ++ ) { vec4 c = texelFetch( tSrc, o + ivec2( i, j ), 0 ); acc += vec4( c.rgb * c.a, c.a ); }
	gl_FragColor = acc.a > 0.0 ? vec4( acc.rgb / acc.a, acc.a / float( K * K ) ) : vec4( uEmpty, 0.0 );
}`,Ae=(r,e)=>new Se({vertexShader:rt,fragmentShader:nt,defines:{K:r},uniforms:{tSrc:{value:null},uEmpty:{value:new be(e[0],e[1],e[2])}},depthTest:!1,depthWrite:!1,blending:Ze});function it(r){const e=r&&r.isMesh?r:null,a=e?e.geometry:r.geometry||r.geo;a.boundingSphere||a.computeBoundingSphere();const n=e?Array.isArray(e.material)?e.material[0]:e.material:null;return{geo:a,center:r.center||a.boundingSphere.center,radius:r.radius||a.boundingSphere.radius,map:r.map!==void 0?r.map:n?n.map||null:void 0,color:r.color||n&&n.color||null}}function bt(r,e={}){if(typeof document>"u"||typeof WebGL2RenderingContext>"u")return null;const a=e.rings||ne,n=et(a),i=n.length,o=e.cellPx??170,f=e.texSize??2048,M=e.ss??2,c=e.cols??Math.floor(f/o),g=e.label||"impostors",A=e.name||"impostor",d=r.map(it),b=d.length*i,w=Math.ceil(b/c);if(w*o>f||c*o>f)throw new Error("impostor atlas too small");let l=null;const R=performance.now(),u=e.timing||{},_=(I,T)=>{u[I]=(u[I]||0)+(performance.now()-T)};try{const I=je(8);l=new Le({canvas:I,antialias:!1,alpha:!0,powerPreference:"high-performance"}),l.setPixelRatio(1),_("context",R),l.autoClear=!1;const T=[],ie=Array.isArray(e.map)?(T.push(te(e.map,ye)),T[0]):e.map||null,j=new Map,se=(t,s,v,m)=>new Se({vertexShader:tt,fragmentShader:t,vertexColors:v,side:Me,uniforms:{map:{value:s},uTint:{value:new Ke(m?m.r:1,m?m.g:1,m?m.b:1)},uAlphaTest:{value:e.alphaTest??.5}},defines:Object.assign({},s?{HAS_MAP:""}:{},v?{HAS_VCOLOR:""}:{},m&&(m.r!==1||m.g!==1||m.b!==1)?{HAS_TINT:""}:{})}),_e=t=>{const s=t.map===void 0?ie:t.map||ie,v=!!t.geo.getAttribute("color"),m=`${s?s.uuid:"-"}|${v}|${t.color?t.color.getHexString():"-"}`;let x=j.get(m);return x||(x=[se(ot,s,v,t.color),se(at,s,v,t.color)],j.set(m,x)),x},G=d.map(t=>{const s=new ke;for(const v of["position","normal","uv","color"])t.geo.getAttribute(v)&&s.setAttribute(v,t.geo.getAttribute(v));return s.setIndex(t.geo.getIndex()),s.getAttribute("normal")||s.computeVertexNormals(),s}),le=d.map(_e),ce=new qe,L=new Ce(G[0],le[0][0]);L.frustumCulled=!1,ce.add(L);const h=new Ye(-1,1,1,-1,.1,100),N=o*M,me=c*N,O=new re(me,N,{depthBuffer:!0,generateMipmaps:!1,minFilter:U,magFilter:U}),z=f,Pe=w*o;let S=1;for(;S<Pe;)S<<=1;S>f&&(S=f);const W=z>>1,ue=S>>1,P=e.normals!==!1,$=new Uint8Array(z*S*4),H=P?new Uint8Array(W*ue*4):null,p=o>>1,ve={depthBuffer:!1,generateMipmaps:!1,minFilter:U,magFilter:U},fe=new re(c*o,o,ve),K=P?new re(c*p,p,ve):null,Ie=new Uint8Array(c*o*o*4),Ne=P?new Uint8Array(c*p*p*4):null,k=Ae(M,[0,0,0]),q=P?Ae(M*2,[.5,1,.5]):null,Y=new We(k);l.setClearColor(0,0);for(let t=0;t<(P?2:1);t++){const s=t===0?fe:K,v=t===0?Ie:Ne,m=t===0?k:q,x=t===0?o:p,ze=t===0?$:H,Fe=t===0?z:W,J=c*x;for(let D=0;D<w;D++){const Te=performance.now();O.viewport.set(0,0,me,N),l.setRenderTarget(O),l.clear(!0,!0,!1);for(let y=0;y<c;y++){const X=D*c+y;if(X>=b)break;const Z=Math.floor(X/i),{az:ge,el:Ee}=n[X%i],he=d[Z];L.geometry=G[Z],L.material=le[Z][t];const C=he.radius,V=he.center,ee=Ee*Math.PI/180;h.left=-C,h.right=C,h.top=C,h.bottom=-C,h.near=C*.5,h.far=C*6,h.position.set(V.x+Math.sin(ge)*Math.cos(ee)*C*3,V.y+Math.sin(ee)*C*3,V.z+Math.cos(ge)*Math.cos(ee)*C*3),h.up.set(0,1,0),h.lookAt(V),h.updateProjectionMatrix(),O.viewport.set(y*N,0,N,N),l.setRenderTarget(O),l.render(ce,h)}m.uniforms.tSrc.value=O.texture,Y.material=m,l.setRenderTarget(s),Y.render(l),l.readRenderTargetPixels(s,0,0,J,x,v),_("render",Te);const Be=performance.now(),De=Math.min(c,b-D*c)*x*4;for(let y=0;y<x;y++)ze.set(v.subarray(y*J*4,y*J*4+De),(D*x+y)*Fe*4);_("downsample",Be)}}const Oe=performance.now(),de=[],pe=[];for(let t=0;t<b;t++){const s=t%c,v=Math.floor(t/c);if(Ve($,z,s*o,v*o,o,o,8),P)for(let m=0;m<2;m++)Ue(H,W,s*p,v*p,p,p);de.push({x:s*o,y:v*o,w:o,h:o,cov:!0}),pe.push({x:s*p,y:v*p,w:p,h:p,cov:!1})}const Q=te(we($,z,S,de,!0),ye),B=P?te(we(H,W,ue,pe,!1),Qe):null;Q.name=`${A}Albedo`,B&&(B.name=`${A}Normal`),xe(Q,"rgba"),B&&xe(B,"rgb"),_("post",Oe),O.dispose(),fe.dispose(),K&&K.dispose(),k.dispose(),q&&q.dispose(),Y.dispose();for(const t of j.values())t.forEach(s=>s.dispose());return G.forEach(t=>t.dispose()),T.forEach(t=>t.dispose()),_("total",R),console.info(`[${g}] impostors baked: ${b} views in ${Math.round(performance.now()-R)} ms (context ${Math.round(u.context)}, render ${Math.round(u.render)}, downsample ${Math.round(u.downsample)}, post ${Math.round(u.post)})`),{albedo:Q,normal:B,layout:{cols:c,cellU:o/z,cellV:o/S,pad:1.5/o,views:i,rings:a.map(t=>({el:t.el,n:t.n}))},models:d.map(t=>({cx:t.center.x,cy:t.center.y,cz:t.center.z,r:t.radius}))}}catch(I){return console.warn(`[${g}] impostor bake failed${e.failNote||""}`,I),null}finally{l&&(l.dispose(),l.forceContextLoss())}}const E=4,st=`
uniform vec3 uViewPos;
uniform vec4 uFade;                    // x fade-in start, y fade-in end (end <= start: always visible)
uniform vec4 uModels[ IMP_MODELS ];    // local bounding sphere centre xyz, radius
uniform vec4 uAtlas;                   // columns, cell width (uv), cell height (uv), inner padding (cell fraction)
uniform vec4 uRings[ ${E} ];   // elevation (deg), views in ring, first view index, -
uniform vec2 uRingInfo;                // ring count, views per model
attribute vec4 iPos;                   // x, base y, z, yaw
attribute vec4 iScl;                   // horizontal scale, vertical scale, model index, -
#ifdef IMP_COLOR
attribute vec3 iColor;
varying vec3 vIColor;
#endif
varying float vFade;
varying vec2 vQ;
varying vec4 vCA;
varying vec4 vCB;
varying vec3 vW;
varying vec2 vYaw;
vec3 impC; vec3 impR; vec3 impU; float impRw; float impRh;
vec2 impCell( float m, float view ) {
	float idx = m * uRingInfo.y + view;
	float col = mod( idx, uAtlas.x ), r = floor( idx / uAtlas.x );
	return vec2( col * uAtlas.y, r * uAtlas.z );
}
`,lt=`
{
	float m = floor( iScl.z + 0.5 );
	vec4 S = uModels[ int( m ) ];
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
	vFade = uFade.y > uFade.x ? smoothstep( uFade.x, uFade.y, dist ) : 1.0;
#ifdef IMP_COLOR
	vIColor = iColor;
#endif
	vQ = position.xy * 0.5 + 0.5;
	// view direction in the model's local frame -> two baked cells in each of the two nearest elevation rings
	vec3 fl = vec3( f.x * cy - f.z * sy, f.y, f.x * sy + f.z * cy );
	float az = fract( atan( fl.x, fl.z ) / 6.2831853 );
	float el = degrees( asin( clamp( fl.y, -1.0, 1.0 ) ) );
	int nr = int( uRingInfo.x + 0.5 );
	int r0 = 0;
	for ( int i = 1; i < ${E}; i ++ ) if ( i < nr && el >= uRings[ i ].x ) r0 = i;
	int r1 = min( r0 + 1, nr - 1 );
	vec4 R0 = uRings[ r0 ], R1 = uRings[ r1 ];
	float we = r1 == r0 ? 0.0 : clamp( ( el - R0.x ) / ( R1.x - R0.x ), 0.0, 1.0 );
	float a = az * R0.y, a0 = floor( a ), wa = a - a0;
	float b = az * R1.y, b0 = floor( b ), wb = b - b0;
	vCA = vec4( impCell( m, R0.z + a0 ), impCell( m, R0.z + mod( a0 + 1.0, R0.y ) ) );
	vCB = vec4( impCell( m, R1.z + b0 ), impCell( m, R1.z + mod( b0 + 1.0, R1.y ) ) );
	vW = vec3( wa, wb, we );
}
vec3 objectNormal = normalize( uViewPos - impC );
`,ct=`
vec3 transformed = impC + impR * position.x * impRw + impU * position.y * impRh;
if ( vFade <= 0.0 ) transformed = impC;
`,mt=`
vec4 mvPosition = modelViewMatrix * vec4( transformed, 1.0 );
gl_Position = projectionMatrix * mvPosition;
`+$e,ut=`
#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = modelMatrix * vec4( transformed, 1.0 );
#endif
`,vt=`
uniform sampler2D uNormalAtlas;
uniform vec4 uAtlas;
varying float vFade;
varying vec2 vQ;
varying vec4 vCA;
varying vec4 vCB;
varying vec3 vW;
varying vec2 vYaw;
#ifdef IMP_COLOR
varying vec3 vIColor;
#endif
vec4 iNrm;
`+Ge,ft=`
if ( vFade < 0.999 && mpIGN( gl_FragCoord.xy ) <= 1.0 - vFade ) discard;
`,dt=`
vec2 iq = uAtlas.w + vQ * ( 1.0 - 2.0 * uAtlas.w );
vec2 ics = uAtlas.yz;
vec4 iA = mix( texture2D( map, vCA.xy + iq * ics ), texture2D( map, vCA.zw + iq * ics ), vW.x );
vec4 iB = mix( texture2D( map, vCB.xy + iq * ics ), texture2D( map, vCB.zw + iq * ics ), vW.y );
diffuseColor *= mix( iA, iB, vW.z );
#ifdef IMP_COLOR
diffuseColor.rgb *= vIColor;
#endif
#ifdef IMP_NORMALS
vec4 nA = mix( texture2D( uNormalAtlas, vCA.xy + iq * ics ), texture2D( uNormalAtlas, vCA.zw + iq * ics ), vW.x );
vec4 nB = mix( texture2D( uNormalAtlas, vCB.xy + iq * ics ), texture2D( uNormalAtlas, vCB.zw + iq * ics ), vW.y );
iNrm = mix( nA, nB, vW.z );
#endif
`,pt=`
float faceDirection = 1.0;
#ifdef IMP_NORMALS
vec3 nObj = iNrm.xyz * 2.0 - 1.0;
nObj = length( nObj ) > 0.05 ? normalize( nObj ) : vec3( 0.0, 1.0, 0.0 );
vec3 nW = vec3( vYaw.x * nObj.x + vYaw.y * nObj.z, nObj.y, - vYaw.y * nObj.x + vYaw.x * nObj.z );
vec3 normal = normalize( ( viewMatrix * vec4( nW, 0.0 ) ).xyz );
#else
vec3 normal = normalize( vNormal );
#endif
vec3 nonPerturbedNormal = normal;
`;function gt(r,e={}){const a=r.layout,n=a.rings||ne;if(n.length>E)throw new Error(`impostors: at most ${E} elevation rings`);const i=Math.max(1,r.models.length),o=e.viewPos||{value:new be},f={value:new F(e.fade?e.fade.start:0,e.fade?e.fade.end:0,0,0)},M={value:Array.from({length:i},(l,R)=>{const u=r.models[R];return u?new F(u.cx,u.cy,u.cz,u.r):new F(0,0,0,1)})},c={value:new F(a.cols,a.cellU,a.cellV,a.pad)};let g=0;const A={value:Array.from({length:E},(l,R)=>{const u=n[R],_=u?new F(u.el,u.n,g,0):new F(90,1,0,0);return u&&(g+=u.n),_})},d={value:new Je(n.length,g)},b={value:r.normal},w=new Xe({map:r.albedo,roughness:e.roughness??.85,metalness:e.metalness??0,alphaTest:e.alphaTest??.5,alphaToCoverage:e.alphaToCoverage??!0,side:Me,envMapIntensity:e.envMapIntensity??.9});return w.defines=Object.assign({IMP_MODELS:i},r.normal?{IMP_NORMALS:""}:{},e.color?{IMP_COLOR:""}:{}),w.onBeforeCompile=l=>{Object.assign(l.uniforms,{uViewPos:o,uFade:f,uModels:M,uAtlas:c,uRings:A,uRingInfo:d,uNormalAtlas:b}),l.vertexShader=l.vertexShader.replace("#include <common>",`#include <common>
`+st).replace("#include <beginnormal_vertex>",lt).replace("#include <begin_vertex>",ct).replace("#include <project_vertex>",mt).replace("#include <worldpos_vertex>",ut),l.fragmentShader=l.fragmentShader.replace("#include <common>",`#include <common>
`+vt).replace("#include <clipping_planes_fragment>",`#include <clipping_planes_fragment>
`+ft).replace("#include <map_fragment>",dt).replace("#include <normal_fragment_begin>",pt)},w.customProgramCacheKey=()=>`engine-impostor-v1|${i}|${!!r.normal}|${!!e.color}`,w.userData.uViewPos=o,w.userData.uFade=f,w}class Rt{constructor(e,a={}){const n=this.capacity=Math.max(1,a.capacity??1024),i=new He;i.setAttribute("position",new oe([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3)),i.setAttribute("normal",new oe([0,0,1,0,0,1,0,0,1,0,0,1],3)),i.setAttribute("uv",new oe([0,0,1,0,1,1,0,1],2)),i.setIndex([0,1,2,0,2,3]),this.iPos=new ae(new Float32Array(n*4),4),this.iScl=new ae(new Float32Array(n*4),4),i.setAttribute("iPos",this.iPos),i.setAttribute("iScl",this.iScl),a.color&&(this.iColor=new ae(new Float32Array(n*3).fill(1),3),i.setAttribute("iColor",this.iColor)),i.instanceCount=0,this.geometry=i,this.material=a.material||gt(e,a),this.mesh=new Ce(i,this.material),this.mesh.frustumCulled=!1,this.mesh.castShadow=!1,this.mesh.receiveShadow=!0,this.mesh.name=a.name||"impostors",this._count=0}get count(){return this._count}set count(e){this._count=Math.max(0,Math.min(this.capacity,e|0)),this.geometry.instanceCount=this._count}setInstance(e,a,n,i,o=0,f=1,M=f,c=0){const g=this.iPos.array,A=this.iScl.array,d=e*4;g[d]=a,g[d+1]=n,g[d+2]=i,g[d+3]=o,A[d]=f,A[d+1]=M,A[d+2]=c,A[d+3]=0,this.iPos.needsUpdate=!0,this.iScl.needsUpdate=!0,e>=this._count&&(this.count=e+1)}setColor(e,a,n,i){if(!this.iColor)return;const o=this.iColor.array,f=e*3;o[f]=a,o[f+1]=n,o[f+2]=i,this.iColor.needsUpdate=!0}update(e){this.material.userData.uViewPos.value.copy(e)}dispose(){this.geometry.dispose(),this.material.dispose()}}export{ne as D,Rt as I,bt as b,gt as c,et as i};
