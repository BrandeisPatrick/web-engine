import{S as Je,W as Xe}from"./three.module-Dt1S_jJM.js";import{F as Qe}from"./Pass-CoGsOzd1.js";import{cX as Ze,n as et,U as tt,L as at,I as ot,ac as nt,a as O,ed as rt,G as it,V as H,ar as st,as as ct,at as lt,l as We,dA as ut,df as fe,dz as me,i as De,S as _e,v as Oe,C as ft,D as Ie,z as mt,eY as vt,O as dt,b as ve,ah as Q,J as pt,em as ht,x as xt}from"./three.core-BG5Iv3B7.js";import{G as gt}from"./GBuffer-aJtQ9qTC.js";const G=new Float32Array(256);for(let t=0;t<256;t++){const e=t/255;G[t]=e<=.04045?e/12.92:Math.pow((e+.055)/1.055,2.4)}const xe=new Uint8Array(4096);for(let t=0;t<4096;t++){const e=t/4095;xe[t]=Math.round(255*(e<=.0031308?e*12.92:1.055*Math.pow(e,1/2.4)-.055))}function wt(t,e,a,o,r,n,s=12){let i=0,c=0,u=0,l=0;const f=Math.min(e,a+r),w=o+n;for(let g=o;g<w;g++)for(let x=a;x<f;x++){const p=(g*e+x)*4;t[p+3]>127&&(i+=t[p],c+=t[p+1],u+=t[p+2],l++)}const y=l?i/l:60,d=l?c/l:75,_=l?u/l:40;for(let g=o;g<w;g++)for(let x=a;x<f;x++){const p=(g*e+x)*4;t[p+3]<s&&(t[p]=y,t[p+1]=d,t[p+2]=_,t[p+3]=0)}const m=e*4;for(let g=o+1;g<w-1;g++)for(let x=a+1;x<f-1;x++){const p=(g*e+x)*4;if(t[p+3]!==0)continue;let b=p-4;(t[b+3]>127||t[(b=p+4)+3]>127||t[(b=p-m)+3]>127||t[(b=p+m)+3]>127)&&(t[p]=t[b],t[p+1]=t[b+1],t[p+2]=t[b+2])}}function yt(t,e,a,o=128){let r=0,n=0;for(let s=a.y;s<a.y+a.h;s++)for(let i=a.x;i<a.x+a.w;i++)n++,t[(s*e+i)*4+3]>=o&&r++;return n?r/n:0}function Pe(t,e,a,o=[],r=!0){const n=[{data:t,width:e,height:a}],s=o.map(w=>w.cov?yt(t,e,w):-1);let i=t,c=e,u=a,l=0;const f=new Uint32Array(256);for(;c>1||u>1;){const w=Math.max(1,c>>1),y=Math.max(1,u>>1),d=new Uint8Array(w*y*4);for(let m=0;m<y;m++){const g=Math.min(u-1,m*2),x=Math.min(u-1,m*2+1);for(let p=0;p<w;p++){const b=Math.min(c-1,p*2),M=Math.min(c-1,p*2+1),A=(g*c+b)*4,W=(g*c+M)*4,P=(x*c+b)*4,D=(x*c+M)*4,z=i[A+3],N=i[W+3],S=i[P+3],B=i[D+3],k=z+N+S+B,T=(m*w+p)*4;if(r)if(k>0)for(let h=0;h<3;h++)d[T+h]=xe[Math.min(4095,(G[i[A+h]]*z+G[i[W+h]]*N+G[i[P+h]]*S+G[i[D+h]]*B)/k*4095+.5|0)];else for(let h=0;h<3;h++)d[T+h]=xe[Math.min(4095,(G[i[A+h]]+G[i[W+h]]+G[i[P+h]]+G[i[D+h]])*.25*4095+.5|0)];else if(k>0)for(let h=0;h<3;h++)d[T+h]=(i[A+h]*z+i[W+h]*N+i[P+h]*S+i[D+h]*B)/k+.5;else for(let h=0;h<3;h++)d[T+h]=(i[A+h]+i[W+h]+i[P+h]+i[D+h])*.25+.5;d[T+3]=k+2>>2}}l++;const _=1<<l;o.forEach((m,g)=>{if(s[g]<0)return;const x=Math.floor(m.x/_),p=Math.floor(m.y/_),b=Math.min(w,Math.ceil((m.x+m.w)/_)),M=Math.min(y,Math.ceil((m.y+m.h)/_));if(b-x<2||M-p<2)return;f.fill(0);let A=0;for(let z=p;z<M;z++)for(let N=x;N<b;N++)f[d[(z*w+N)*4+3]]++,A++;let W=0,P=255;for(;P>1&&(W+=f[P],!(W/A>=s[g]));P--);const D=Math.min(6,Math.max(.6,127.5/P));if(!(Math.abs(D-1)<.02))for(let z=p;z<M;z++)for(let N=x;N<b;N++){const S=(z*w+N)*4+3;d[S]=Math.min(255,d[S]*D+.5)}}),n.push({data:d,width:w,height:y}),i=d,c=w,u=y}return n}function de(t,e){const a=t[0],o=new Ze(a.data,a.width,a.height,et,tt);return o.mipmaps=t,o.generateMipmaps=!1,o.minFilter=at,o.magFilter=ot,o.wrapS=o.wrapT=nt,o.colorSpace=e,o.flipY=!1,o.unpackAlignment=4,o.needsUpdate=!0,o}function Mt(t,e,a,o,r,n){const s=[],i=e*4;for(let c=o+1;c<o+n-1;c++)for(let u=a+1;u<a+r-1;u++){const l=(c*e+u)*4;if(t[l+3]>0)continue;let f=l-4;(t[f+3]>0||t[(f=l+4)+3]>0||t[(f=l-i)+3]>0||t[(f=l+i)+3]>0)&&s.push(l,f)}for(let c=0;c<s.length;c+=2){const u=s[c],l=s[c+1];t[u]=t[l],t[u+1]=t[l+1],t[u+2]=t[l+2],t[u+3]=1}}const Te=`float mpIGN( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
`,At=`float mpHash( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
`;function ea(){return{uTime:{value:0},uViewPos:{value:new H(0,-1e6,0)}}}function ta(t,e,a,o){t.uTime.value=Number.isFinite(o)?o:t.uTime.value+(e||0),a&&t.uViewPos&&t.uViewPos.value.copy(a)}function aa(t,e={}){const a=e.direction||[.8,.6],o=Math.hypot(a[0],a[1])||1,r={value:new O(a[0]/o,a[1]/o,e.strength??1,e.frequency??1)},n={value:new O(1/(e.height??1),e.flutter??0,0,0)},s=e.weight??"height";let i="",c;if(s==="height")c="pow( clamp( position.y * uWindB.x, 0.0, 1.0 ), 2.0 )";else if(s.startsWith("attr:")){const[u,l]=s.slice(5).split(".");i=`attribute vec4 ${u};
`,c=`${u}.${l||"x"}`}else c=s;return{key:`wind(${s})`,uniforms:{uTime:t.uTime,uWind:r,uWindB:n},depth:!0,vertexPars:`uniform float uTime;
uniform vec4 uWind;
uniform vec4 uWindB;
${i}`,vertexBegin:`
	{
		float mpW = ${c};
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
`}}function oa(t,e={}){const a={value:new O(e.start??100,e.end??120,e.mode==="in"?1:0,0)};return{key:"dither",uniforms:{uViewPos:t.uViewPos,uFade:a},depth:!0,vertexPars:`uniform vec3 uViewPos;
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
`}}const Ct=`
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
`,Be=Object.freeze({seed:0,scale:1,macro:.12,hue:.03,roughness:.1,grime:.35,grimeHeight:1,grimeColor:[.58,.53,.45],ground:0,streaks:.3,streakLength:3,fade:0,chips:0,chipColor:[.62,.6,.56],dust:.25});function St(t={}){const e={...Be,...t};return{uWxA:{value:new O(e.macro,e.hue,e.roughness,e.scale)},uWxB:{value:new O(e.grime,e.grimeHeight,e.streaks,1/Math.max(.1,e.streakLength))},uWxC:{value:new O(e.fade,e.chips,e.dust,e.seed%1e3)},uWxGrime:{value:new H(...e.grimeColor)},uWxChip:{value:new H(...e.chipColor)},uWxGround:{value:new We(e.ground==="origin"?0:e.ground,e.ground==="origin"?1:0)}}}function na(t={}){return{key:"weather",worldPosition:!0,uniforms:St(t),depth:!1,fragmentPars:`uniform vec4 uWxA;
uniform vec4 uWxB;
uniform vec4 uWxC;
uniform vec3 uWxGrime;
uniform vec3 uWxChip;
uniform vec2 uWxGround;
${Ct}`,fragmentSurface:`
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
`}}const Z=t=>t-Math.floor(t);function bt(t,e,a){let o=Z(t*.1031),r=Z(e*.103),n=Z(a*.0973);const s=o*(r+33.33)+r*(o+33.33)+n*(n+33.33);return o+=s,r+=s,n+=s,Z((o+r)*n)}function V(t,e,a){const o=Math.floor(t),r=Math.floor(e),n=Math.floor(a);let s=t-o,i=e-r,c=a-n;s=s*s*(3-2*s),i=i*i*(3-2*i),c=c*c*(3-2*c);const u=(f,w,y)=>f+(w-f)*y,l=(f,w,y)=>bt(o+f,r+w,n+y);return u(u(u(l(0,0,0),l(1,0,0),s),u(l(0,1,0),l(1,1,0),s),i),u(u(l(0,0,1),l(1,0,1),s),u(l(0,1,1),l(1,1,1),s),i),c)}const K=(t,e,a)=>{const o=Math.min(1,Math.max(0,(a-t)/(e-t)));return o*o*(3-2*o)};function Rt(t,e,a,o){const r={...Be,...t},n=r.scale,s=r.seed%1e3*17.31,i=e[0]*n,c=e[1]*n,u=e[2]*n,l=V(i*.29+s,c*.29+s,u*.29+s),f=V(i*1.07+s+11.7,c*1.07+s+11.7,u*1.07+s+11.7),w=.65*l+.35*f,y=1-K(.55,.9,Math.abs(a[1])),d=1+r.macro*(w-.5)*2,_=r.hue*(f-.5)*2;let m=[d*(1+_),d*(1+_*.15),d*(1-_*.9)],g=r.roughness*((f-.5)*1.4+(l-.5)*.8);const x=r.grimeColor,p=M=>[1+(x[0]-1)*M,1+(x[1]-1)*M,1+(x[2]-1)*M],b=M=>{m=[m[0]*M[0],m[1]*M[1],m[2]*M[2]]};if(r.streaks>0&&y>0){let M=-a[2],A=a[0];const W=Math.hypot(M,A)||1;M/=W,A/=W;const P=(e[0]*M+e[2]*A)*n,D=e[1]*n/Math.max(.1,r.streakLength),z=V(P*2.7,D*.6,s+3.1),N=V(P*8.5,D*1.9,s+7.9),S=K(.52,.85,z*.68+N*.42)*K(.4,.75,V(P*.42,D*.18,s+1.3))*y*r.streaks;b(p(S)),g+=S*.08}if(r.grime>0){const M=V(e[0]*n*1.9,e[2]*n*1.9,s+5);let A=1-K(0,r.grimeHeight*(.5+.9*M),o);A=Math.min(1,Math.max(0,A*(.7+.6*l)*(.35+.65*y)*r.grime)),b(p(A)),g+=(1-g)*A*.4}if(r.dust>0){const M=Math.min(1,K(.6,.95,a[1])*r.dust*(.45+.8*f));m=m.map((A,W)=>A+(A*x[W]*.9-A)*M)}return{mul:m,rough:g}}function ra(t,e={},a=null){const o=t.attributes.position,r=t.attributes.normal;if(!o||!r)throw new Error("bakeWeathering: position and normal attributes required");let n=t.attributes.color;n||(n=new it(new Float32Array(o.count*3).fill(1),3),t.setAttribute("color",n));const s=e.ground==="origin"?a?new H().setFromMatrixPosition(a).y:0:e.ground??0,i=new H,c=new H,u=a?new st().getNormalMatrix(a):null;for(let l=0;l<o.count;l++){i.fromBufferAttribute(o,l),c.fromBufferAttribute(r,l),a&&(i.applyMatrix4(a),c.applyMatrix3(u).normalize());const f=Rt(e,[i.x,i.y,i.z],[c.x,c.y,c.z],i.y-s);n.setXYZ(l,n.getX(l)*f.mul[0],n.getY(l)*f.mul[1],n.getZ(l)*f.mul[2])}return n.needsUpdate=!0,t}const _t=`
vec2 atS1; vec2 atS2; vec2 atS3; vec2 atR1; vec2 atR2; vec2 atR3; vec3 atL; vec3 atW; vec2 atDx; vec2 atDy;
vec4 atH( ivec2 v ) { // integer hash -> 4 values in 0..1 (no sin: exact far from the origin)
	uvec2 q = uvec2( v + ivec2( 1048576 ) ) * uvec2( 1597334673u, 3812015801u );
	uint n = ( q.x ^ q.y ) * 1597334673u;
	uvec4 r = uvec4( n, n * 16807u, n * 48271u, n * 69621u );
	return vec4( r >> 8u ) / 16777216.0;
}
vec2 atRotUv( vec2 v, vec2 cs ) { return vec2( v.x * cs.x + v.y * cs.y, - v.x * cs.y + v.y * cs.x ); }
vec2 atRotN( vec2 n, vec2 cs ) { return vec2( cs.x * n.x - cs.y * n.y, cs.y * n.x + cs.x * n.y ); }
void atCell( ivec2 v, vec2 st, float rot, out vec2 s, out vec2 cs ) {
	vec4 h = atH( v );
	float a = ( h.z * 2.0 - 1.0 ) * 3.14159265 * rot;
	cs = vec2( cos( a ), sin( a ) );
	vec2 cen = vec2( float( v.x ) + 0.5 * float( v.y ), 0.8660254 * float( v.y ) ) / 3.4641016;
	s = atRotUv( st - cen, cs ) + cen + h.xy;
}
void atSetupGrad( vec2 uv, vec2 dx, vec2 dy, float scale, float rot ) {
	atDx = dx; atDy = dy;
	vec2 st = uv * scale;
	vec2 g = st * 3.4641016;
	vec2 sk = vec2( g.x - 0.57735027 * g.y, 1.15470054 * g.y );
	ivec2 b = ivec2( floor( sk ) );
	vec3 t = vec3( fract( sk ), 0.0 );
	t.z = 1.0 - t.x - t.y;
	ivec2 v1, v2, v3;
	if ( t.z > 0.0 ) { atL = vec3( t.z, t.y, t.x ); v1 = b; v2 = b + ivec2( 0, 1 ); v3 = b + ivec2( 1, 0 ); }
	else { atL = vec3( - t.z, 1.0 - t.y, 1.0 - t.x ); v1 = b + ivec2( 1, 1 ); v2 = b + ivec2( 1, 0 ); v3 = b + ivec2( 0, 1 ); }
	atCell( v1, st, rot, atS1, atR1 ); atCell( v2, st, rot, atS2, atR2 ); atCell( v3, st, rot, atS3, atR3 );
	atS1 /= scale; atS2 /= scale; atS3 /= scale;
	atW = atL;
}
void atSetup( vec2 uv, float scale, float rot ) { atSetupGrad( uv, dFdx( uv ), dFdy( uv ), scale, rot ); }
vec4 atFetch( sampler2D t, int i ) {
	vec2 s = i == 1 ? atS1 : i == 2 ? atS2 : atS3, cs = i == 1 ? atR1 : i == 2 ? atR2 : atR3;
	return textureGrad( t, s, atRotUv( atDx, cs ), atRotUv( atDy, cs ) );
}
vec3 atWeights( vec4 c1, vec4 c2, vec4 c3, float contrast ) {
	vec3 lw = vec3( 0.299, 0.587, 0.114 );
	vec3 d = mix( vec3( 1.0 ), vec3( dot( c1.rgb, lw ), dot( c2.rgb, lw ), dot( c3.rgb, lw ) ), contrast );
	vec3 w = d * pow( max( atL, vec3( 0.0 ) ), vec3( 9.0 ) );
	return w / max( 1e-6, w.x + w.y + w.z );
}
// variance-preserving blend (Heitz and Neyret 2018): the taps' deviations from the texture's mean (its 1 x 1 mip)
// scaled back up by 1 / |w|, so a cell border keeps the texture's contrast instead of averaging it away
float atK() { return inversesqrt( max( 0.34, dot( atW, atW ) ) ); }
vec4 atCombine( vec4 c1, vec4 c2, vec4 c3, vec4 m ) { return clamp( m + ( atW.x * ( c1 - m ) + atW.y * ( c2 - m ) + atW.z * ( c3 - m ) ) * atK(), 0.0, 1.0 ); }
vec4 atMean( sampler2D t ) { return textureLod( t, vec2( 0.5 ), 16.0 ); }
vec4 atBlend( sampler2D t ) { return atCombine( atFetch( t, 1 ), atFetch( t, 2 ), atFetch( t, 3 ), atMean( t ) ); }
vec3 atNormal( sampler2D t ) {
	vec3 n1 = atFetch( t, 1 ).xyz * 2.0 - 1.0, n2 = atFetch( t, 2 ).xyz * 2.0 - 1.0, n3 = atFetch( t, 3 ).xyz * 2.0 - 1.0;
	n1.xy = atRotN( n1.xy, atR1 ); n2.xy = atRotN( n2.xy, atR2 ); n3.xy = atRotN( n3.xy, atR3 );
	vec3 n = atW.x * n1 + atW.y * n2 + atW.z * n3;
	n.xy *= atK();
	return n;
}
vec4 hexTextureGrad( sampler2D t, vec2 uv, vec2 dx, vec2 dy, float scale, float rot ) {
	atSetupGrad( uv, dx, dy, scale, rot );
	vec4 c1 = atFetch( t, 1 ), c2 = atFetch( t, 2 ), c3 = atFetch( t, 3 );
	atW = atWeights( c1, c2, c3, 0.6 );
	return atCombine( c1, c2, c3, atMean( t ) );
}
vec4 hexTexture( sampler2D t, vec2 uv, float scale, float rot ) { return hexTextureGrad( t, uv, dFdx( uv ), dFdy( uv ), scale, rot ); }
float atNoise( vec2 p ) { // value noise on the integer hash, 0..1
	vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
	ivec2 b = ivec2( i );
	return mix( mix( atH( b ).x, atH( b + ivec2( 1, 0 ) ).x, f.x ), mix( atH( b + ivec2( 0, 1 ) ).x, atH( b + ivec2( 1, 1 ) ).x, f.x ), f.y );
}
void atSetup2Grad( vec2 uv, vec2 dx, vec2 dy ) {
	atDx = dx; atDy = dy;
	float k = ( atNoise( uv * 0.37 ) * 0.7 + atNoise( uv * 1.13 + 7.1 ) * 0.3 ) * 8.0;
	float i = floor( k ), f = fract( k );
	atS1 = uv + atH( ivec2( int( i ), 17 ) ).xy;
	atS2 = uv + atH( ivec2( int( i ) + 1, 17 ) ).xy;
	atW = vec3( smoothstep( 0.3, 0.7, f ), 0.0, 0.0 );
}
void atSetup2( vec2 uv ) { atSetup2Grad( uv, dFdx( uv ), dFdy( uv ) ); }
vec4 atFetch2( sampler2D t, int i ) { return textureGrad( t, i == 1 ? atS1 : atS2, atDx, atDy ); }
vec4 atBlend2( sampler2D t ) { return mix( atFetch2( t, 1 ), atFetch2( t, 2 ), atW.x ); }
`,Pt=Object.freeze({mode:"hex",scale:.45,rotation:1,contrast:.6,detail:.45,detailScale:4.37,detailNear:1.5,detailFar:9});function ia(t={}){const e={...Pt,...t},a={uAt:{value:new O(e.scale,e.rotation,e.contrast,0)},uAtD:{value:new O(e.detail,e.detailScale,e.detailNear,e.detailFar)}};if(e.mode==="off")return{key:"antiTile(off)",uniforms:a,depth:!1};const o=e.mode!=="offset",r=`
#if defined( USE_MAP )
	vec2 atUv = vMapUv;
#elif defined( USE_NORMALMAP )
	vec2 atUv = vNormalMapUv;
#else
	vec2 atUv = vec2( 0.0 );
#endif
`,n=o?"atSetup( atUv, uAt.x, uAt.y );":"atSetup2( atUv );",s=o?"atBlend":"atBlend2";return{key:`antiTile(${o?"hex":"offset"})`,uniforms:a,depth:!1,fragmentPars:`uniform vec4 uAt;
uniform vec4 uAtD;
${_t}`,fragmentChunks:{map_fragment:`${r}
#if defined( USE_MAP ) || defined( USE_NORMALMAP ) || defined( USE_ROUGHNESSMAP )
	${n}
#endif
#ifdef USE_MAP
	${o?`vec4 atC1 = atFetch( map, 1 ), atC2 = atFetch( map, 2 ), atC3 = atFetch( map, 3 );
	atW = atWeights( atC1, atC2, atC3, uAt.z );
	vec4 sampledDiffuseColor = atCombine( atC1, atC2, atC3, atMean( map ) );`:"vec4 sampledDiffuseColor = atBlend2( map );"}
	diffuseColor *= sampledDiffuseColor;
#endif
`,roughnessmap_fragment:`
float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
	roughnessFactor *= ${s}( roughnessMap ).g;
#endif
`,normal_fragment_maps:`
#ifdef USE_NORMALMAP_OBJECTSPACE
	normal = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#ifdef FLIP_SIDED
		normal = - normal;
	#endif
	#ifdef DOUBLE_SIDED
		normal = normal * faceDirection;
	#endif
	normal = normalize( normalMatrix * normal );
#elif defined( USE_NORMALMAP_TANGENTSPACE )
	${o?"vec3 mapN = atNormal( normalMap );":"vec3 mapN = atBlend2( normalMap ).xyz * 2.0 - 1.0;"}
	${o?`if ( uAtD.x > 0.0 ) { // close-range detail: the same normal map at a finer, turned scale
		float atF = 1.0 - smoothstep( uAtD.z, uAtD.w, length( vViewPosition ) );
		if ( atF > 0.0 ) {
			const vec2 atT = vec2( 0.81915204, 0.57357644 );
			vec2 atDu = atRotUv( atUv * uAtD.y, atT ) + 0.37;
			vec3 atN = textureGrad( normalMap, atDu, atRotUv( atDx * uAtD.y, atT ), atRotUv( atDy * uAtD.y, atT ) ).xyz * 2.0 - 1.0;
			mapN.xy += atRotN( atN.xy, atT ) * uAtD.x * atF;
		}
	}`:""}
	mapN.xy *= normalScale;
	normal = normalize( tbn * mapN );
#elif defined( USE_BUMPMAP )
	normal = perturbNormalArb( - vViewPosition, normal, dHdxy_fwd(), faceDirection );
#endif
`}}}const pe="mvPosition = modelViewMatrix * mvPosition;",Ne="worldPosition = modelMatrix * worldPosition;";function Nt(t,e){const a=Je,o=e.map(n=>n.vertexPars||"").join(""),r=e.map(n=>n.vertexBegin||"").join("");return t=t.replace("#include <common>",`#include <common>
${At}vec3 mpOffset;
vec3 mpInstancePos;
bool mpCollapsed;
${o}`),t=t.replace("#include <begin_vertex>",`#include <begin_vertex>
mpOffset = vec3( 0.0 );
mpCollapsed = false;
#ifdef USE_INSTANCING
	mpInstancePos = ( modelMatrix * vec4( instanceMatrix[ 3 ].xyz, 1.0 ) ).xyz;
#else
	mpInstancePos = modelMatrix[ 3 ].xyz;
#endif
${r}`),a.project_vertex.includes(pe)||console.warn("[MaterialPatches] project_vertex anchor missing"),t=t.replace("#include <project_vertex>",a.project_vertex.replace(pe,`if ( ! mpCollapsed ) mvPosition.xyz += mpOffset;
${pe}`)),t.includes("#include <worldpos_vertex>")&&(t=t.replace("#include <worldpos_vertex>",a.worldpos_vertex.replace(Ne,`if ( ! mpCollapsed ) worldPosition.xyz += mpOffset;
	${Ne}`))),e.some(n=>n.worldPosition)&&(t=t.replace("#include <common>",`#include <common>
${Ee}`),t=t.replace(/(if \( ! mpCollapsed \) mvPosition\.xyz \+= mpOffset;\n)/,`$1${Ft}`)),t}const Ee=`varying vec3 vMpWorld;
varying vec3 vMpOrigin;
`,Ft=`vMpWorld = ( modelMatrix * vec4( mvPosition.xyz, 1.0 ) ).xyz;
vMpOrigin = mpInstancePos;
`;function zt(t,e){const o=(e.some(i=>i.worldPosition)?Ee:"")+e.map(i=>i.fragmentPars||"").join(""),r=e.map(i=>i.fragmentDiscard||"").join(""),n=e.map(i=>i.fragmentSurface||"").join(""),s=Object.assign({},...e.map(i=>i.fragmentChunks||{}));if(!o&&!r&&!n&&!Object.keys(s).length)return t;t=t.replace("#include <common>",`#include <common>
${Te}${o}`),n&&(t.includes(he)||console.warn("[MaterialPatches] normal_fragment_maps anchor missing: surface patch skipped"),t=t.replace(he,`${he}
${n}`));for(const i in s)t=t.replace(`#include <${i}>`,s[i]);return t.replace("#include <clipping_planes_fragment>",`#include <clipping_planes_fragment>
${r}`)}const he="#include <normal_fragment_maps>",Fe=new WeakMap;function Wt(t,e,{cacheKey:a}={}){const o=t.userData;let r=Fe.get(t);r&&t.onBeforeCompile===r.installed?e=[...r.patches,...e]:Fe.set(t,r={onBeforeCompile:t.onBeforeCompile,key:t.customProgramCacheKey,installed:null,patches:null});const n=r.onBeforeCompile,s=r.key,i=Object.assign({},...e.map(u=>u.uniforms||{}));t.onBeforeCompile=(u,l)=>{n&&n!==rt.prototype.onBeforeCompile&&n.call(t,u,l),Object.assign(u.uniforms,i),u.vertexShader=Nt(u.vertexShader,e),u.fragmentShader=zt(u.fragmentShader,e)},r.installed=t.onBeforeCompile,r.patches=e;const c=a||`mp:${e.map(u=>u.key).join("|")}`;return t.customProgramCacheKey=()=>`${s.call(t)}|${c}`,o.patchUniforms=i,o.patches=e,t.needsUpdate=!0,t}function sa(t,e={}){const a=(t.userData.patches||[]).filter(r=>r.depth!==!1),o=new ct({depthPacking:lt,map:t.map||null,alphaMap:t.alphaMap||null,alphaTest:t.alphaTest||0,side:t.side,...e});return Wt(o,a)}const ge=[{el:10,n:8},{el:45,n:8},{el:80,n:4}];function Dt(t=ge){const e=[];for(const a of t)for(let o=0;o<a.n;o++)e.push({az:o/a.n*Math.PI*2,el:a.el});return e}const Ot=`
varying vec2 vUv; varying vec3 vN; varying vec3 vC;
void main() {
	vUv = uv; vN = normal;
#ifdef HAS_VCOLOR
	vC = color;
#else
	vC = vec3( 1.0 );
#endif
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,Ue=`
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
`,It=Ue+`
vec3 toSRGB( vec3 c ) { c = max( c, 0.0 ); return mix( c * 12.92, 1.055 * pow( c, vec3( 1.0 / 2.4 ) ) - 0.055, step( 0.0031308, c ) ); }
void main() {
	vec4 t = bakeTexel();
#ifdef HAS_TINT
	t.rgb *= uTint;
#endif
	gl_FragColor = vec4( toSRGB( t.rgb * vC ), 1.0 );
}`,Tt=Ue+`
void main() { vec4 t = bakeTexel(); gl_FragColor = vec4( normalize( vN ) * 0.5 + 0.5, 1.0 ); }`,Bt=`
void main() { gl_Position = vec4( position.xy, 0.0, 1.0 ); }`,Et=`
uniform sampler2D tSrc;
uniform vec3 uEmpty;
void main() {
	ivec2 o = ivec2( gl_FragCoord.xy ) * K;
	vec4 acc = vec4( 0.0 );
	for ( int j = 0; j < K; j ++ ) for ( int i = 0; i < K; i ++ ) { vec4 c = texelFetch( tSrc, o + ivec2( i, j ), 0 ); acc += vec4( c.rgb * c.a, c.a ); }
	gl_FragColor = acc.a > 0.0 ? vec4( acc.rgb / acc.a, acc.a / float( K * K ) ) : vec4( uEmpty, 0.0 );
}`,ze=(t,e)=>new Oe({vertexShader:Bt,fragmentShader:Et,defines:{K:t},uniforms:{tSrc:{value:null},uEmpty:{value:new H(e[0],e[1],e[2])}},depthTest:!1,depthWrite:!1,blending:xt});function Ut(t){const e=t&&t.isMesh?t:null,a=e?e.geometry:t.geometry||t.geo;a.boundingSphere||a.computeBoundingSphere();const o=e?Array.isArray(e.material)?e.material[0]:e.material:null;return{geo:a,center:t.center||a.boundingSphere.center,radius:t.radius||a.boundingSphere.radius,map:t.map!==void 0?t.map:o?o.map||null:void 0,color:t.color||o&&o.color||null}}function ca(t,e={}){if(typeof document>"u"||typeof WebGL2RenderingContext>"u")return null;const a=e.rings||ge,o=Dt(a),r=o.length,n=e.cellPx??170,s=e.texSize??2048,i=e.ss??2,c=e.cols??Math.floor(s/n),u=e.label||"impostors",l=e.name||"impostor",f=t.map(Ut),w=f.length*r,y=Math.ceil(w/c);if(y*n>s||c*n>s)throw new Error("impostor atlas too small");let d=null;const _=performance.now(),m=e.timing||{},g=(x,p)=>{m[x]=(m[x]||0)+(performance.now()-p)};try{const x=document.createElement("canvas");x.width=x.height=8,d=new Xe({canvas:x,antialias:!1,alpha:!0,powerPreference:"high-performance"}),d.setPixelRatio(1),g("context",_),d.autoClear=!1;const p=[],b=Array.isArray(e.map)?(p.push(de(e.map,_e)),p[0]):e.map||null,M=new Map,A=(v,C,F,R)=>new Oe({vertexShader:Ot,fragmentShader:v,vertexColors:F,side:Ie,uniforms:{map:{value:C},uTint:{value:new ft(R?R.r:1,R?R.g:1,R?R.b:1)},uAlphaTest:{value:e.alphaTest??.5}},defines:Object.assign({},C?{HAS_MAP:""}:{},F?{HAS_VCOLOR:""}:{},R&&(R.r!==1||R.g!==1||R.b!==1)?{HAS_TINT:""}:{})}),W=v=>{const C=v.map===void 0?b:v.map||b,F=!!v.geo.getAttribute("color"),R=`${C?C.uuid:"-"}|${F}|${v.color?v.color.getHexString():"-"}`;let E=M.get(R);return E||(E=[A(It,C,F,v.color),A(Tt,C,F,v.color)],M.set(R,E)),E},P=f.map(v=>{const C=new mt;for(const F of["position","normal","uv","color"])v.geo.getAttribute(F)&&C.setAttribute(F,v.geo.getAttribute(F));return C.setIndex(v.geo.getIndex()),C.getAttribute("normal")||C.computeVertexNormals(),C}),D=f.map(W),z=new vt,N=new De(P[0],D[0][0]);N.frustumCulled=!1,z.add(N);const S=new dt(-1,1,1,-1,.1,100),B=n*i,k=c*B,T=new ve(k,B,{depthBuffer:!0,generateMipmaps:!1,minFilter:Q,magFilter:Q}),h=s,Le=y*n;let $=1;for(;$<Le;)$<<=1;$>s&&($=s);const J=h>>1,we=$>>1,j=e.normals!==!1,ee=new Uint8Array(h*$*4),te=j?new Uint8Array(J*we*4):null,I=n>>1,ye={depthBuffer:!1,generateMipmaps:!1,minFilter:Q,magFilter:Q},Me=new ve(c*n,n,ye),ae=j?new ve(c*I,I,ye):null,Ge=new Uint8Array(c*n*n*4),ke=j?new Uint8Array(c*I*I*4):null,oe=ze(i,[0,0,0]),ne=j?ze(i*2,[.5,1,.5]):null,re=new Qe(oe);d.setClearColor(0,0);for(let v=0;v<(j?2:1);v++){const C=v===0?Me:ae,F=v===0?Ge:ke,R=v===0?oe:ne,E=v===0?n:I,He=v===0?ee:te,je=v===0?h:J,se=c*E;for(let q=0;q<y;q++){const Ve=performance.now();T.viewport.set(0,0,k,B),d.setRenderTarget(T),d.clear(!0,!0,!1);for(let U=0;U<c;U++){const ce=q*c+U;if(ce>=w)break;const le=Math.floor(ce/r),{az:be,el:Ye}=o[ce%r],Re=f[le];N.geometry=P[le],N.material=D[le][v];const L=Re.radius,X=Re.center,ue=Ye*Math.PI/180;S.left=-L,S.right=L,S.top=L,S.bottom=-L,S.near=L*.5,S.far=L*6,S.position.set(X.x+Math.sin(be)*Math.cos(ue)*L*3,X.y+Math.sin(ue)*L*3,X.z+Math.cos(be)*Math.cos(ue)*L*3),S.up.set(0,1,0),S.lookAt(X),S.updateProjectionMatrix(),T.viewport.set(U*B,0,B,B),d.setRenderTarget(T),d.render(z,S)}R.uniforms.tSrc.value=T.texture,re.material=R,d.setRenderTarget(C),re.render(d),d.readRenderTargetPixels(C,0,0,se,E,F),g("render",Ve);const qe=performance.now(),Ke=Math.min(c,w-q*c)*E*4;for(let U=0;U<E;U++)He.set(F.subarray(U*se*4,U*se*4+Ke),(q*E+U)*je*4);g("downsample",qe)}}const $e=performance.now(),Ae=[],Ce=[];for(let v=0;v<w;v++){const C=v%c,F=Math.floor(v/c);if(wt(ee,h,C*n,F*n,n,n,8),j)for(let R=0;R<2;R++)Mt(te,J,C*I,F*I,I,I);Ae.push({x:C*n,y:F*n,w:n,h:n,cov:!0}),Ce.push({x:C*I,y:F*I,w:I,h:I,cov:!1})}const Se=de(Pe(ee,h,$,Ae,!0),_e),ie=j?de(Pe(te,J,we,Ce,!1),pt):null;Se.name=`${l}Albedo`,ie&&(ie.name=`${l}Normal`),g("post",$e),T.dispose(),Me.dispose(),ae&&ae.dispose(),oe.dispose(),ne&&ne.dispose(),re.dispose();for(const v of M.values())v.forEach(C=>C.dispose());return P.forEach(v=>v.dispose()),p.forEach(v=>v.dispose()),g("total",_),console.info(`[${u}] impostors baked: ${w} views in ${Math.round(performance.now()-_)} ms (context ${Math.round(m.context)}, render ${Math.round(m.render)}, downsample ${Math.round(m.downsample)}, post ${Math.round(m.post)})`),{albedo:Se,normal:ie,layout:{cols:c,cellU:n/h,cellV:n/$,pad:1.5/n,views:r,rings:a.map(v=>({el:v.el,n:v.n}))},models:f.map(v=>({cx:v.center.x,cy:v.center.y,cz:v.center.z,r:v.radius}))}}catch(x){return console.warn(`[${u}] impostor bake failed${e.failNote||""}`,x),null}finally{d&&(d.dispose(),d.forceContextLoss())}}const Y=4,Lt=`
uniform vec3 uViewPos;
uniform vec4 uFade;                    // x fade-in start, y fade-in end (end <= start: always visible)
uniform vec4 uModels[ IMP_MODELS ];    // local bounding sphere centre xyz, radius
uniform vec4 uAtlas;                   // columns, cell width (uv), cell height (uv), inner padding (cell fraction)
uniform vec4 uRings[ ${Y} ];   // elevation (deg), views in ring, first view index, -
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
`,Gt=`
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
	for ( int i = 1; i < ${Y}; i ++ ) if ( i < nr && el >= uRings[ i ].x ) r0 = i;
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
`,kt=`
vec3 transformed = impC + impR * position.x * impRw + impU * position.y * impRh;
if ( vFade <= 0.0 ) transformed = impC;
`,$t=`
vec4 mvPosition = modelViewMatrix * vec4( transformed, 1.0 );
gl_Position = projectionMatrix * mvPosition;
`+gt,Ht=`
#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = modelMatrix * vec4( transformed, 1.0 );
#endif
`,jt=`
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
`+Te,Vt=`
if ( vFade < 0.999 && mpIGN( gl_FragCoord.xy ) <= 1.0 - vFade ) discard;
`,qt=`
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
`,Kt=`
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
`;function Yt(t,e={}){const a=t.layout,o=a.rings||ge;if(o.length>Y)throw new Error(`impostors: at most ${Y} elevation rings`);const r=Math.max(1,t.models.length),n=e.viewPos||{value:new H},s={value:new O(e.fade?e.fade.start:0,e.fade?e.fade.end:0,0,0)},i={value:Array.from({length:r},(d,_)=>{const m=t.models[_];return m?new O(m.cx,m.cy,m.cz,m.r):new O(0,0,0,1)})},c={value:new O(a.cols,a.cellU,a.cellV,a.pad)};let u=0;const l={value:Array.from({length:Y},(d,_)=>{const m=o[_],g=m?new O(m.el,m.n,u,0):new O(90,1,0,0);return m&&(u+=m.n),g})},f={value:new We(o.length,u)},w={value:t.normal},y=new ht({map:t.albedo,roughness:e.roughness??.85,metalness:e.metalness??0,alphaTest:e.alphaTest??.5,alphaToCoverage:e.alphaToCoverage??!0,side:Ie,envMapIntensity:e.envMapIntensity??.9});return y.defines=Object.assign({IMP_MODELS:r},t.normal?{IMP_NORMALS:""}:{},e.color?{IMP_COLOR:""}:{}),y.onBeforeCompile=d=>{Object.assign(d.uniforms,{uViewPos:n,uFade:s,uModels:i,uAtlas:c,uRings:l,uRingInfo:f,uNormalAtlas:w}),d.vertexShader=d.vertexShader.replace("#include <common>",`#include <common>
`+Lt).replace("#include <beginnormal_vertex>",Gt).replace("#include <begin_vertex>",kt).replace("#include <project_vertex>",$t).replace("#include <worldpos_vertex>",Ht),d.fragmentShader=d.fragmentShader.replace("#include <common>",`#include <common>
`+jt).replace("#include <clipping_planes_fragment>",`#include <clipping_planes_fragment>
`+Vt).replace("#include <map_fragment>",qt).replace("#include <normal_fragment_begin>",Kt)},y.customProgramCacheKey=()=>`engine-impostor-v1|${r}|${!!t.normal}|${!!e.color}`,y.userData.uViewPos=n,y.userData.uFade=s,y}class la{constructor(e,a={}){const o=this.capacity=Math.max(1,a.capacity??1024),r=new ut;r.setAttribute("position",new fe([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3)),r.setAttribute("normal",new fe([0,0,1,0,0,1,0,0,1,0,0,1],3)),r.setAttribute("uv",new fe([0,0,1,0,1,1,0,1],2)),r.setIndex([0,1,2,0,2,3]),this.iPos=new me(new Float32Array(o*4),4),this.iScl=new me(new Float32Array(o*4),4),r.setAttribute("iPos",this.iPos),r.setAttribute("iScl",this.iScl),a.color&&(this.iColor=new me(new Float32Array(o*3).fill(1),3),r.setAttribute("iColor",this.iColor)),r.instanceCount=0,this.geometry=r,this.material=a.material||Yt(e,a),this.mesh=new De(r,this.material),this.mesh.frustumCulled=!1,this.mesh.castShadow=!1,this.mesh.receiveShadow=!0,this.mesh.name=a.name||"impostors",this._count=0}get count(){return this._count}set count(e){this._count=Math.max(0,Math.min(this.capacity,e|0)),this.geometry.instanceCount=this._count}setInstance(e,a,o,r,n=0,s=1,i=s,c=0){const u=this.iPos.array,l=this.iScl.array,f=e*4;u[f]=a,u[f+1]=o,u[f+2]=r,u[f+3]=n,l[f]=s,l[f+1]=i,l[f+2]=c,l[f+3]=0,this.iPos.needsUpdate=!0,this.iScl.needsUpdate=!0,e>=this._count&&(this.count=e+1)}setColor(e,a,o,r){if(!this.iColor)return;const n=this.iColor.array,s=e*3;n[s]=a,n[s+1]=o,n[s+2]=r,this.iColor.needsUpdate=!0}update(e){this.material.userData.uViewPos.value.copy(e)}dispose(){this.geometry.dispose(),this.material.dispose()}}export{Pt as A,ge as D,Ct as G,la as I,Be as W,Wt as a,ca as b,ia as c,Pe as d,de as e,wt as f,_t as g,At as h,Dt as i,Te as j,ra as k,Yt as l,ea as m,Mt as n,oa as o,sa as p,Rt as q,St as r,aa as s,ta as u,na as w};
