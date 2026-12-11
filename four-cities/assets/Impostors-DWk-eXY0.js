import{W as je}from"./three.module-Dt1S_jJM.js";import{F as Ve}from"./Pass-CoGsOzd1.js";import{cX as Ge,n as We,U as $e,L as ke,I as He,ac as Ke,dA as qe,df as le,dz as ce,i as be,S as Me,v as Re,C as Ye,D as _e,z as Qe,eY as Xe,O as Je,b as me,ah as Q,J as Ze,V as Pe,a as $,l as et,em as tt,x as ot}from"./three.core-BG5Iv3B7.js";import{m as Ae}from"./TextureCompress-BOq4bvM4.js";import{b as nt}from"./TextureSets-CzfMrzTX.js";import{b as at}from"./MaterialPatches-Bonn-Oxf.js";import{G as rt}from"./GBuffer-aJtQ9qTC.js";const j=new Float32Array(256);for(let e=0;e<256;e++){const t=e/255;j[e]=t<=.04045?t/12.92:Math.pow((t+.055)/1.055,2.4)}const ue=new Uint8Array(4096);for(let e=0;e<4096;e++){const t=e/4095;ue[e]=Math.round(255*(t<=.0031308?t*12.92:1.055*Math.pow(t,1/2.4)-.055))}function it(e,t,o,n,u,a,p=12){let s=0,i=0,h=0,v=0;const d=Math.min(t,o+u),y=n+a;for(let g=n;g<y;g++)for(let w=o;w<d;w++){const m=(g*t+w)*4;e[m+3]>127&&(s+=e[m],i+=e[m+1],h+=e[m+2],v++)}const A=v?s/v:60,c=v?i/v:75,_=v?h/v:40;for(let g=n;g<y;g++)for(let w=o;w<d;w++){const m=(g*t+w)*4;e[m+3]<p&&(e[m]=A,e[m+1]=c,e[m+2]=_,e[m+3]=0)}const f=t*4;for(let g=n+1;g<y-1;g++)for(let w=o+1;w<d-1;w++){const m=(g*t+w)*4;if(e[m+3]!==0)continue;let b=m-4;(e[b+3]>127||e[(b=m+4)+3]>127||e[(b=m-f)+3]>127||e[(b=m+f)+3]>127)&&(e[m]=e[b],e[m+1]=e[b+1],e[m+2]=e[b+2])}}function st(e,t,o,n=128){let u=0,a=0;for(let p=o.y;p<o.y+o.h;p++)for(let s=o.x;s<o.x+o.w;s++)a++,e[(p*t+s)*4+3]>=n&&u++;return a?u/a:0}function Se(e,t,o,n=[],u=!0){const a=[{data:e,width:t,height:o}],p=n.map(y=>y.cov?st(e,t,y):-1);let s=e,i=t,h=o,v=0;const d=new Uint32Array(256);for(;i>1||h>1;){const y=Math.max(1,i>>1),A=Math.max(1,h>>1),c=new Uint8Array(y*A*4);for(let f=0;f<A;f++){const g=Math.min(h-1,f*2),w=Math.min(h-1,f*2+1);for(let m=0;m<y;m++){const b=Math.min(i-1,m*2),T=Math.min(i-1,m*2+1),F=(g*i+b)*4,B=(g*i+T)*4,P=(w*i+b)*4,z=(w*i+T)*4,I=s[F+3],R=s[B+3],S=s[P+3],D=s[z+3],V=I+R+S+D,O=(f*y+m)*4;if(u)if(V>0)for(let l=0;l<3;l++)c[O+l]=ue[Math.min(4095,(j[s[F+l]]*I+j[s[B+l]]*R+j[s[P+l]]*S+j[s[z+l]]*D)/V*4095+.5|0)];else for(let l=0;l<3;l++)c[O+l]=ue[Math.min(4095,(j[s[F+l]]+j[s[B+l]]+j[s[P+l]]+j[s[z+l]])*.25*4095+.5|0)];else if(V>0)for(let l=0;l<3;l++)c[O+l]=(s[F+l]*I+s[B+l]*R+s[P+l]*S+s[z+l]*D)/V+.5;else for(let l=0;l<3;l++)c[O+l]=(s[F+l]+s[B+l]+s[P+l]+s[z+l])*.25+.5;c[O+3]=V+2>>2}}v++;const _=1<<v;n.forEach((f,g)=>{if(p[g]<0)return;const w=Math.floor(f.x/_),m=Math.floor(f.y/_),b=Math.min(y,Math.ceil((f.x+f.w)/_)),T=Math.min(A,Math.ceil((f.y+f.h)/_));if(b-w<2||T-m<2)return;d.fill(0);let F=0;for(let I=m;I<T;I++)for(let R=w;R<b;R++)d[c[(I*y+R)*4+3]]++,F++;let B=0,P=255;for(;P>1&&(B+=d[P],!(B/F>=p[g]));P--);const z=Math.min(6,Math.max(.6,127.5/P));if(!(Math.abs(z-1)<.02))for(let I=m;I<T;I++)for(let R=w;R<b;R++){const S=(I*y+R)*4+3;c[S]=Math.min(255,c[S]*z+.5)}}),a.push({data:c,width:y,height:A}),s=c,i=y,h=A}return a}function fe(e,t){const o=e[0],n=new Ge(o.data,o.width,o.height,We,$e);return n.mipmaps=e,n.generateMipmaps=!1,n.minFilter=ke,n.magFilter=He,n.wrapS=n.wrapT=Ke,n.colorSpace=t,n.flipY=!1,n.unpackAlignment=4,n.needsUpdate=!0,n}function lt(e,t,o,n,u,a){const p=[],s=t*4;for(let i=n+1;i<n+a-1;i++)for(let h=o+1;h<o+u-1;h++){const v=(i*t+h)*4;if(e[v+3]>0)continue;let d=v-4;(e[d+3]>0||e[(d=v+4)+3]>0||e[(d=v-s)+3]>0||e[(d=v+s)+3]>0)&&p.push(v,d)}for(let i=0;i<p.length;i+=2){const h=p[i],v=p[i+1];e[h]=e[v],e[h+1]=e[v+1],e[h+2]=e[v+2],e[h+3]=1}}const ve=[{el:10,n:8},{el:45,n:8},{el:80,n:4}];function ct(e=ve){const t=[];for(const o of e)for(let n=0;n<o.n;n++)t.push({az:n/o.n*Math.PI*2,el:o.el});return t}const mt=`
varying vec2 vUv; varying vec3 vN; varying vec3 vC;
void main() {
	vUv = uv; vN = normal;
#ifdef HAS_VCOLOR
	vC = color;
#else
	vC = vec3( 1.0 );
#endif
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,Ie=`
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
`,ft=Ie+`
vec3 toSRGB( vec3 c ) { c = max( c, 0.0 ); return mix( c * 12.92, 1.055 * pow( c, vec3( 1.0 / 2.4 ) ) - 0.055, step( 0.0031308, c ) ); }
void main() {
	vec4 t = bakeTexel();
#ifdef HAS_TINT
	t.rgb *= uTint;
#endif
	gl_FragColor = vec4( toSRGB( t.rgb * vC ), 1.0 );
}`,ut=Ie+`
void main() { vec4 t = bakeTexel(); gl_FragColor = vec4( normalize( vN ) * 0.5 + 0.5, 1.0 ); }`,vt=`
void main() { gl_Position = vec4( position.xy, 0.0, 1.0 ); }`,pt=`
uniform sampler2D tSrc;
uniform vec3 uEmpty;
void main() {
	ivec2 o = ivec2( gl_FragCoord.xy ) * K;
	vec4 acc = vec4( 0.0 );
	for ( int j = 0; j < K; j ++ ) for ( int i = 0; i < K; i ++ ) { vec4 c = texelFetch( tSrc, o + ivec2( i, j ), 0 ); acc += vec4( c.rgb * c.a, c.a ); }
	gl_FragColor = acc.a > 0.0 ? vec4( acc.rgb / acc.a, acc.a / float( K * K ) ) : vec4( uEmpty, 0.0 );
}`,Ce=(e,t)=>new Re({vertexShader:vt,fragmentShader:pt,defines:{K:e},uniforms:{tSrc:{value:null},uEmpty:{value:new Pe(t[0],t[1],t[2])}},depthTest:!1,depthWrite:!1,blending:ot});function dt(e){const t=e&&e.isMesh?e:null,o=t?t.geometry:e.geometry||e.geo;o.boundingSphere||o.computeBoundingSphere();const n=t?Array.isArray(t.material)?t.material[0]:t.material:null;return{geo:o,center:e.center||o.boundingSphere.center,radius:e.radius||o.boundingSphere.radius,map:e.map!==void 0?e.map:n?n.map||null:void 0,color:e.color||n&&n.color||null}}function zt(e,t={}){if(typeof document>"u"||typeof WebGL2RenderingContext>"u")return null;const o=t.rings||ve,n=ct(o),u=n.length,a=t.cellPx??170,p=t.texSize??2048,s=t.ss??2,i=t.cols??Math.floor(p/a),h=t.label||"impostors",v=t.name||"impostor",d=e.map(dt),y=d.length*u,A=Math.ceil(y/i);if(A*a>p||i*a>p)throw new Error("impostor atlas too small");let c=null;const _=performance.now(),f=t.timing||{},g=(w,m)=>{f[w]=(f[w]||0)+(performance.now()-m)};try{const w=nt(8);c=new je({canvas:w,antialias:!1,alpha:!0,powerPreference:"high-performance"}),c.setPixelRatio(1),g("context",_),c.autoClear=!1;const m=[],b=Array.isArray(t.map)?(m.push(fe(t.map,Me)),m[0]):t.map||null,T=new Map,F=(r,x,C,M)=>new Re({vertexShader:mt,fragmentShader:r,vertexColors:C,side:_e,uniforms:{map:{value:x},uTint:{value:new Ye(M?M.r:1,M?M.g:1,M?M.b:1)},uAlphaTest:{value:t.alphaTest??.5}},defines:Object.assign({},x?{HAS_MAP:""}:{},C?{HAS_VCOLOR:""}:{},M&&(M.r!==1||M.g!==1||M.b!==1)?{HAS_TINT:""}:{})}),B=r=>{const x=r.map===void 0?b:r.map||b,C=!!r.geo.getAttribute("color"),M=`${x?x.uuid:"-"}|${C}|${r.color?r.color.getHexString():"-"}`;let L=T.get(M);return L||(L=[F(ft,x,C,r.color),F(ut,x,C,r.color)],T.set(M,L)),L},P=d.map(r=>{const x=new Qe;for(const C of["position","normal","uv","color"])r.geo.getAttribute(C)&&x.setAttribute(C,r.geo.getAttribute(C));return x.setIndex(r.geo.getIndex()),x.getAttribute("normal")||x.computeVertexNormals(),x}),z=d.map(B),I=new Xe,R=new be(P[0],z[0][0]);R.frustumCulled=!1,I.add(R);const S=new Je(-1,1,1,-1,.1,100),D=a*s,V=i*D,O=new me(V,D,{depthBuffer:!0,generateMipmaps:!1,minFilter:Q,magFilter:Q}),l=p,Ne=A*a;let G=1;for(;G<Ne;)G<<=1;G>p&&(G=p);const q=l>>1,pe=G>>1,W=t.normals!==!1,X=new Uint8Array(l*G*4),J=W?new Uint8Array(q*pe*4):null,N=a>>1,de={depthBuffer:!1,generateMipmaps:!1,minFilter:Q,magFilter:Q},he=new me(i*a,a,de),Z=W?new me(i*N,N,de):null,Oe=new Uint8Array(i*a*a*4),Fe=W?new Uint8Array(i*N*N*4):null,ee=Ce(s,[0,0,0]),te=W?Ce(s*2,[.5,1,.5]):null,oe=new Ve(ee);c.setClearColor(0,0);for(let r=0;r<(W?2:1);r++){const x=r===0?he:Z,C=r===0?Oe:Fe,M=r===0?ee:te,L=r===0?a:N,Te=r===0?X:J,Be=r===0?l:q,ae=i*L;for(let H=0;H<A;H++){const De=performance.now();O.viewport.set(0,0,V,D),c.setRenderTarget(O),c.clear(!0,!0,!1);for(let E=0;E<i;E++){const re=H*i+E;if(re>=y)break;const ie=Math.floor(re/u),{az:ye,el:Ue}=n[re%u],xe=d[ie];R.geometry=P[ie],R.material=z[ie][r];const U=xe.radius,Y=xe.center,se=Ue*Math.PI/180;S.left=-U,S.right=U,S.top=U,S.bottom=-U,S.near=U*.5,S.far=U*6,S.position.set(Y.x+Math.sin(ye)*Math.cos(se)*U*3,Y.y+Math.sin(se)*U*3,Y.z+Math.cos(ye)*Math.cos(se)*U*3),S.up.set(0,1,0),S.lookAt(Y),S.updateProjectionMatrix(),O.viewport.set(E*D,0,D,D),c.setRenderTarget(O),c.render(I,S)}M.uniforms.tSrc.value=O.texture,oe.material=M,c.setRenderTarget(x),oe.render(c),c.readRenderTargetPixels(x,0,0,ae,L,C),g("render",De);const Le=performance.now(),Ee=Math.min(i,y-H*i)*L*4;for(let E=0;E<L;E++)Te.set(C.subarray(E*ae*4,E*ae*4+Ee),(H*L+E)*Be*4);g("downsample",Le)}}const ze=performance.now(),ge=[],we=[];for(let r=0;r<y;r++){const x=r%i,C=Math.floor(r/i);if(it(X,l,x*a,C*a,a,a,8),W)for(let M=0;M<2;M++)lt(J,q,x*N,C*N,N,N);ge.push({x:x*a,y:C*a,w:a,h:a,cov:!0}),we.push({x:x*N,y:C*N,w:N,h:N,cov:!1})}const ne=fe(Se(X,l,G,ge,!0),Me),k=W?fe(Se(J,q,pe,we,!1),Ze):null;ne.name=`${v}Albedo`,k&&(k.name=`${v}Normal`),Ae(ne,"rgba"),k&&Ae(k,"rgb"),g("post",ze),O.dispose(),he.dispose(),Z&&Z.dispose(),ee.dispose(),te&&te.dispose(),oe.dispose();for(const r of T.values())r.forEach(x=>x.dispose());return P.forEach(r=>r.dispose()),m.forEach(r=>r.dispose()),g("total",_),console.info(`[${h}] impostors baked: ${y} views in ${Math.round(performance.now()-_)} ms (context ${Math.round(f.context)}, render ${Math.round(f.render)}, downsample ${Math.round(f.downsample)}, post ${Math.round(f.post)})`),{albedo:ne,normal:k,layout:{cols:i,cellU:a/l,cellV:a/G,pad:1.5/a,views:u,rings:o.map(r=>({el:r.el,n:r.n}))},models:d.map(r=>({cx:r.center.x,cy:r.center.y,cz:r.center.z,r:r.radius}))}}catch(w){return console.warn(`[${h}] impostor bake failed${t.failNote||""}`,w),null}finally{c&&(c.dispose(),c.forceContextLoss())}}const K=4,ht=`
uniform vec3 uViewPos;
uniform vec4 uFade;                    // x fade-in start, y fade-in end (end <= start: always visible)
uniform vec4 uModels[ IMP_MODELS ];    // local bounding sphere centre xyz, radius
uniform vec4 uAtlas;                   // columns, cell width (uv), cell height (uv), inner padding (cell fraction)
uniform vec4 uRings[ ${K} ];   // elevation (deg), views in ring, first view index, -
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
`,gt=`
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
	for ( int i = 1; i < ${K}; i ++ ) if ( i < nr && el >= uRings[ i ].x ) r0 = i;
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
`,wt=`
vec3 transformed = impC + impR * position.x * impRw + impU * position.y * impRh;
if ( vFade <= 0.0 ) transformed = impC;
`,yt=`
vec4 mvPosition = modelViewMatrix * vec4( transformed, 1.0 );
gl_Position = projectionMatrix * mvPosition;
`+rt,xt=`
#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = modelMatrix * vec4( transformed, 1.0 );
#endif
`,Mt=`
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
`+at,At=`
if ( vFade < 0.999 && mpIGN( gl_FragCoord.xy ) <= 1.0 - vFade ) discard;
`,St=`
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
`,Ct=`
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
`;function bt(e,t={}){const o=e.layout,n=o.rings||ve;if(n.length>K)throw new Error(`impostors: at most ${K} elevation rings`);const u=Math.max(1,e.models.length),a=t.viewPos||{value:new Pe},p={value:new $(t.fade?t.fade.start:0,t.fade?t.fade.end:0,0,0)},s={value:Array.from({length:u},(c,_)=>{const f=e.models[_];return f?new $(f.cx,f.cy,f.cz,f.r):new $(0,0,0,1)})},i={value:new $(o.cols,o.cellU,o.cellV,o.pad)};let h=0;const v={value:Array.from({length:K},(c,_)=>{const f=n[_],g=f?new $(f.el,f.n,h,0):new $(90,1,0,0);return f&&(h+=f.n),g})},d={value:new et(n.length,h)},y={value:e.normal},A=new tt({map:e.albedo,roughness:t.roughness??.85,metalness:t.metalness??0,alphaTest:t.alphaTest??.5,alphaToCoverage:t.alphaToCoverage??!0,side:_e,envMapIntensity:t.envMapIntensity??.9});return A.defines=Object.assign({IMP_MODELS:u},e.normal?{IMP_NORMALS:""}:{},t.color?{IMP_COLOR:""}:{}),A.onBeforeCompile=c=>{Object.assign(c.uniforms,{uViewPos:a,uFade:p,uModels:s,uAtlas:i,uRings:v,uRingInfo:d,uNormalAtlas:y}),c.vertexShader=c.vertexShader.replace("#include <common>",`#include <common>
`+ht).replace("#include <beginnormal_vertex>",gt).replace("#include <begin_vertex>",wt).replace("#include <project_vertex>",yt).replace("#include <worldpos_vertex>",xt),c.fragmentShader=c.fragmentShader.replace("#include <common>",`#include <common>
`+Mt).replace("#include <clipping_planes_fragment>",`#include <clipping_planes_fragment>
`+At).replace("#include <map_fragment>",St).replace("#include <normal_fragment_begin>",Ct)},A.customProgramCacheKey=()=>`engine-impostor-v1|${u}|${!!e.normal}|${!!t.color}`,A.userData.uViewPos=a,A.userData.uFade=p,A}class Tt{constructor(t,o={}){const n=this.capacity=Math.max(1,o.capacity??1024),u=new qe;u.setAttribute("position",new le([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3)),u.setAttribute("normal",new le([0,0,1,0,0,1,0,0,1,0,0,1],3)),u.setAttribute("uv",new le([0,0,1,0,1,1,0,1],2)),u.setIndex([0,1,2,0,2,3]),this.iPos=new ce(new Float32Array(n*4),4),this.iScl=new ce(new Float32Array(n*4),4),u.setAttribute("iPos",this.iPos),u.setAttribute("iScl",this.iScl),o.color&&(this.iColor=new ce(new Float32Array(n*3).fill(1),3),u.setAttribute("iColor",this.iColor)),u.instanceCount=0,this.geometry=u,this.material=o.material||bt(t,o),this.mesh=new be(u,this.material),this.mesh.frustumCulled=!1,this.mesh.castShadow=!1,this.mesh.receiveShadow=!0,this.mesh.name=o.name||"impostors",this._count=0}get count(){return this._count}set count(t){this._count=Math.max(0,Math.min(this.capacity,t|0)),this.geometry.instanceCount=this._count}setInstance(t,o,n,u,a=0,p=1,s=p,i=0){const h=this.iPos.array,v=this.iScl.array,d=t*4;h[d]=o,h[d+1]=n,h[d+2]=u,h[d+3]=a,v[d]=p,v[d+1]=s,v[d+2]=i,v[d+3]=0,this.iPos.needsUpdate=!0,this.iScl.needsUpdate=!0,t>=this._count&&(this.count=t+1)}setColor(t,o,n,u){if(!this.iColor)return;const a=this.iColor.array,p=t*3;a[p]=o,a[p+1]=n,a[p+2]=u,this.iColor.needsUpdate=!0}update(t){this.material.userData.uViewPos.value.copy(t)}dispose(){this.geometry.dispose(),this.material.dispose()}}export{ve as D,Tt as I,Se as a,zt as b,bt as c,fe as d,lt as e,it as f,ct as i};
