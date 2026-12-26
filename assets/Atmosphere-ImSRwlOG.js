import{S as te,P as Oe}from"./three.module-CTtinNQV.js";import{M as I,y as Ne,B as Le,bE as We,m as Ge,V as _,l as Ee,dj as ue,eQ as $,bz as $e,n as H,C as x,cu as Ue,b as Pe,U as se,I as re,dH as Ve,dI as de,cY as qe,q as Ke,af as ie,K as F,L as je,Q as Xe,cC as Ye,S as Ze,eY as ae,cA as Qe,J as Je,bQ as fe,fI as et,e as oe,ae as tt,d3 as me,ds as st,di as Q,bC as it,H as at,cO as ot,ax as pe,N as nt,aI as ve,k as ge}from"./three.core-CCaHzPab.js";import{m as rt,c as L,s as A}from"./mathDet-laHKZuJM.js";import{c as lt}from"./TextureSets-BTOOYzfy.js";import{S as ct,a as ht,b as we,i as ut,c as dt,d as ft,e as mt,s as pt,f as vt,l as gt}from"./ShadowCache-C1L6ADxl.js";import{r as wt}from"./TextureCompress-BnXAIqlf.js";class U extends I{constructor(){const e=U.SkyShader,t=new Ne({name:e.name,uniforms:We.clone(e.uniforms),vertexShader:e.vertexShader,fragmentShader:e.fragmentShader,side:Le,depthWrite:!1});super(new Ge(1,1,1),t),this.isSky=!0}}U.SkyShader={name:"SkyShader",uniforms:{turbidity:{value:2},rayleigh:{value:1},mieCoefficient:{value:.005},mieDirectionalG:{value:.8},sunPosition:{value:new _},up:{value:new _(0,1,0)}},vertexShader:`
		uniform vec3 sunPosition;
		uniform float rayleigh;
		uniform float turbidity;
		uniform float mieCoefficient;
		uniform vec3 up;

		varying vec3 vWorldPosition;
		varying vec3 vSunDirection;
		varying float vSunfade;
		varying vec3 vBetaR;
		varying vec3 vBetaM;
		varying float vSunE;

		// constants for atmospheric scattering
		const float e = 2.71828182845904523536028747135266249775724709369995957;
		const float pi = 3.141592653589793238462643383279502884197169;

		// wavelength of used primaries, according to preetham
		const vec3 lambda = vec3( 680E-9, 550E-9, 450E-9 );
		// this pre-calculation replaces older TotalRayleigh(vec3 lambda) function:
		// (8.0 * pow(pi, 3.0) * pow(pow(n, 2.0) - 1.0, 2.0) * (6.0 + 3.0 * pn)) / (3.0 * N * pow(lambda, vec3(4.0)) * (6.0 - 7.0 * pn))
		const vec3 totalRayleigh = vec3( 5.804542996261093E-6, 1.3562911419845635E-5, 3.0265902468824876E-5 );

		// mie stuff
		// K coefficient for the primaries
		const float v = 4.0;
		const vec3 K = vec3( 0.686, 0.678, 0.666 );
		// MieConst = pi * pow( ( 2.0 * pi ) / lambda, vec3( v - 2.0 ) ) * K
		const vec3 MieConst = vec3( 1.8399918514433978E14, 2.7798023919660528E14, 4.0790479543861094E14 );

		// earth shadow hack
		// cutoffAngle = pi / 1.95;
		const float cutoffAngle = 1.6110731556870734;
		const float steepness = 1.5;
		const float EE = 1000.0;

		float sunIntensity( float zenithAngleCos ) {
			zenithAngleCos = clamp( zenithAngleCos, -1.0, 1.0 );
			return EE * max( 0.0, 1.0 - pow( e, -( ( cutoffAngle - acos( zenithAngleCos ) ) / steepness ) ) );
		}

		vec3 totalMie( float T ) {
			float c = ( 0.2 * T ) * 10E-18;
			return 0.434 * c * MieConst;
		}

		void main() {

			vec4 worldPosition = modelMatrix * vec4( position, 1.0 );
			vWorldPosition = worldPosition.xyz;

			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
			gl_Position.z = gl_Position.w; // set z to camera.far

			vSunDirection = normalize( sunPosition );

			vSunE = sunIntensity( dot( vSunDirection, up ) );

			vSunfade = 1.0 - clamp( 1.0 - exp( ( sunPosition.y / 450000.0 ) ), 0.0, 1.0 );

			float rayleighCoefficient = rayleigh - ( 1.0 * ( 1.0 - vSunfade ) );

			// extinction (absorption + out scattering)
			// rayleigh coefficients
			vBetaR = totalRayleigh * rayleighCoefficient;

			// mie coefficients
			vBetaM = totalMie( turbidity ) * mieCoefficient;

		}`,fragmentShader:`
		varying vec3 vWorldPosition;
		varying vec3 vSunDirection;
		varying float vSunfade;
		varying vec3 vBetaR;
		varying vec3 vBetaM;
		varying float vSunE;

		uniform float mieDirectionalG;
		uniform vec3 up;

		// constants for atmospheric scattering
		const float pi = 3.141592653589793238462643383279502884197169;

		const float n = 1.0003; // refractive index of air
		const float N = 2.545E25; // number of molecules per unit volume for air at 288.15K and 1013mb (sea level -45 celsius)

		// optical length at zenith for molecules
		const float rayleighZenithLength = 8.4E3;
		const float mieZenithLength = 1.25E3;
		// 66 arc seconds -> degrees, and the cosine of that
		const float sunAngularDiameterCos = 0.999956676946448443553574619906976478926848692873900859324;

		// 3.0 / ( 16.0 * pi )
		const float THREE_OVER_SIXTEENPI = 0.05968310365946075;
		// 1.0 / ( 4.0 * pi )
		const float ONE_OVER_FOURPI = 0.07957747154594767;

		float rayleighPhase( float cosTheta ) {
			return THREE_OVER_SIXTEENPI * ( 1.0 + pow( cosTheta, 2.0 ) );
		}

		float hgPhase( float cosTheta, float g ) {
			float g2 = pow( g, 2.0 );
			float inverse = 1.0 / pow( 1.0 - 2.0 * g * cosTheta + g2, 1.5 );
			return ONE_OVER_FOURPI * ( ( 1.0 - g2 ) * inverse );
		}

		void main() {

			vec3 direction = normalize( vWorldPosition - cameraPosition );

			// optical length
			// cutoff angle at 90 to avoid singularity in next formula.
			float zenithAngle = acos( max( 0.0, dot( up, direction ) ) );
			float inverse = 1.0 / ( cos( zenithAngle ) + 0.15 * pow( 93.885 - ( ( zenithAngle * 180.0 ) / pi ), -1.253 ) );
			float sR = rayleighZenithLength * inverse;
			float sM = mieZenithLength * inverse;

			// combined extinction factor
			vec3 Fex = exp( -( vBetaR * sR + vBetaM * sM ) );

			// in scattering
			float cosTheta = dot( direction, vSunDirection );

			float rPhase = rayleighPhase( cosTheta * 0.5 + 0.5 );
			vec3 betaRTheta = vBetaR * rPhase;

			float mPhase = hgPhase( cosTheta, mieDirectionalG );
			vec3 betaMTheta = vBetaM * mPhase;

			vec3 Lin = pow( vSunE * ( ( betaRTheta + betaMTheta ) / ( vBetaR + vBetaM ) ) * ( 1.0 - Fex ), vec3( 1.5 ) );
			Lin *= mix( vec3( 1.0 ), pow( vSunE * ( ( betaRTheta + betaMTheta ) / ( vBetaR + vBetaM ) ) * Fex, vec3( 1.0 / 2.0 ) ), clamp( pow( 1.0 - dot( up, vSunDirection ), 5.0 ), 0.0, 1.0 ) );

			// nightsky
			float theta = acos( direction.y ); // elevation --> y-axis, [-pi/2, pi/2]
			float phi = atan( direction.z, direction.x ); // azimuth --> x-axis [-pi/2, pi/2]
			vec2 uv = vec2( phi, theta ) / vec2( 2.0 * pi, pi ) + vec2( 0.5, 0.0 );
			vec3 L0 = vec3( 0.1 ) * Fex;

			// composition + solar disc
			float sundisk = smoothstep( sunAngularDiameterCos, sunAngularDiameterCos + 0.00002, cosTheta );
			L0 += ( vSunE * 19000.0 * Fex ) * sundisk;

			vec3 texColor = ( Lin + L0 ) * 0.04 + vec3( 0.0, 0.0003, 0.00075 );

			vec3 retColor = pow( texColor, vec3( 1.0 / ( 1.2 + ( 1.2 * vSunfade ) ) ) );

			gl_FragColor = vec4( retColor, 1.0 );

			#include <tonemapping_fragment>
			#include <colorspace_fragment>

		}`};class V extends I{constructor(){super(V.Geometry,new Ee({opacity:0,transparent:!0})),this.isLensflare=!0,this.type="Lensflare",this.frustumCulled=!1,this.renderOrder=1/0;const e=new _,t=new _,s=new ue(16,16),i=new ue(16,16);let a=se;const n=V.Geometry,o=new $({uniforms:{scale:{value:null},screenPosition:{value:null}},vertexShader:`

				precision highp float;

				uniform vec3 screenPosition;
				uniform vec2 scale;

				attribute vec3 position;

				void main() {

					gl_Position = vec4( position.xy * scale + screenPosition.xy, screenPosition.z, 1.0 );

				}`,fragmentShader:`

				precision highp float;

				void main() {

					gl_FragColor = vec4( 1.0, 0.0, 1.0, 1.0 );

				}`,depthTest:!0,depthWrite:!1,transparent:!1}),c=new $({uniforms:{map:{value:s},scale:{value:null},screenPosition:{value:null}},vertexShader:`

				precision highp float;

				uniform vec3 screenPosition;
				uniform vec2 scale;

				attribute vec3 position;
				attribute vec2 uv;

				varying vec2 vUV;

				void main() {

					vUV = uv;

					gl_Position = vec4( position.xy * scale + screenPosition.xy, screenPosition.z, 1.0 );

				}`,fragmentShader:`

				precision highp float;

				uniform sampler2D map;

				varying vec2 vUV;

				void main() {

					gl_FragColor = texture2D( map, vUV );

				}`,depthTest:!1,depthWrite:!1,transparent:!1}),l=new I(n,o),h=[],u=le.Shader,d=new $({name:u.name,uniforms:{map:{value:null},occlusionMap:{value:i},color:{value:new x(16777215)},scale:{value:new H},screenPosition:{value:new _}},vertexShader:u.vertexShader,fragmentShader:u.fragmentShader,blending:$e,transparent:!0,depthWrite:!1}),g=new I(n,d);this.addElement=function(v){h.push(v)};const f=new H,w=new H,y=new Ue,m=new Pe;this.onBeforeRender=function(v,b,C){v.getCurrentViewport(m);const D=v.getRenderTarget(),M=D!==null?D.texture.type:se;a!==M&&(s.dispose(),i.dispose(),s.type=i.type=M,a=M);const p=m.w/m.z,P=m.z/2,E=m.w/2;let T=16/m.w;if(f.set(T*p,T),y.min.set(m.x,m.y),y.max.set(m.x+(m.z-16),m.y+(m.w-16)),t.setFromMatrixPosition(this.matrixWorld),t.applyMatrix4(C.matrixWorldInverse),!(t.z>0)&&(e.copy(t).applyMatrix4(C.projectionMatrix),w.x=m.x+e.x*P+P-8,w.y=m.y+e.y*E+E-8,y.containsPoint(w))){v.copyFramebufferToTexture(s,w);let z=o.uniforms;z.scale.value=f,z.screenPosition.value=e,v.renderBufferDirect(C,null,n,o,l,null),v.copyFramebufferToTexture(i,w),z=c.uniforms,z.scale.value=f,z.screenPosition.value=e,v.renderBufferDirect(C,null,n,c,l,null);const q=-e.x*2,K=-e.y*2;for(let R=0,he=h.length;R<he;R++){const O=h[R],N=d.uniforms;N.color.value.copy(O.color),N.map.value=O.texture,N.screenPosition.value.x=e.x+q*O.distance,N.screenPosition.value.y=e.y+K*O.distance,T=O.size/m.w;const Ie=m.w/m.z;N.scale.value.set(T*Ie,T),d.uniformsNeedUpdate=!0,v.renderBufferDirect(C,null,n,d,g,null)}}},this.dispose=function(){o.dispose(),c.dispose(),d.dispose(),s.dispose(),i.dispose();for(let v=0,b=h.length;v<b;v++)h[v].texture.dispose()}}}class le{constructor(e,t=1,s=0,i=new x(16777215)){this.texture=e,this.size=t,this.distance=s,this.color=i}}le.Shader={name:"LensflareElementShader",uniforms:{map:{value:null},occlusionMap:{value:null},color:{value:null},scale:{value:null},screenPosition:{value:null}},vertexShader:`

		precision highp float;

		uniform vec3 screenPosition;
		uniform vec2 scale;

		uniform sampler2D occlusionMap;

		attribute vec3 position;
		attribute vec2 uv;

		varying vec2 vUV;
		varying float vVisibility;

		void main() {

			vUV = uv;

			vec2 pos = position.xy;

			vec4 visibility = texture2D( occlusionMap, vec2( 0.1, 0.1 ) );
			visibility += texture2D( occlusionMap, vec2( 0.5, 0.1 ) );
			visibility += texture2D( occlusionMap, vec2( 0.9, 0.1 ) );
			visibility += texture2D( occlusionMap, vec2( 0.9, 0.5 ) );
			visibility += texture2D( occlusionMap, vec2( 0.9, 0.9 ) );
			visibility += texture2D( occlusionMap, vec2( 0.5, 0.9 ) );
			visibility += texture2D( occlusionMap, vec2( 0.1, 0.9 ) );
			visibility += texture2D( occlusionMap, vec2( 0.1, 0.5 ) );
			visibility += texture2D( occlusionMap, vec2( 0.5, 0.5 ) );

			vVisibility =        visibility.r / 9.0;
			vVisibility *= 1.0 - visibility.g / 9.0;
			vVisibility *=       visibility.b / 9.0;

			gl_Position = vec4( ( pos * scale + screenPosition.xy ).xy, screenPosition.z, 1.0 );

		}`,fragmentShader:`

		precision highp float;

		uniform sampler2D map;
		uniform vec3 color;

		varying vec2 vUV;
		varying float vVisibility;

		void main() {

			vec4 texture = texture2D( map, vUV );
			texture.a *= vVisibility;
			gl_FragColor = texture;
			gl_FragColor.rgb *= color;

		}`};V.Geometry=(function(){const r=new re,e=new Float32Array([-1,-1,0,0,0,1,-1,0,1,0,1,1,0,1,1,-1,1,0,0,1]),t=new Ve(e,5);return r.setIndex([0,1,2,0,2,3]),r.setAttribute("position",new de(t,3,0,!1)),r.setAttribute("uv",new de(t,2,3,!1)),r})();function yt(r){const e=rt(r),t=new Uint8Array(256);for(let i=0;i<256;i++)t[i]=i;for(let i=255;i>0;i--){const a=Math.floor(e()*(i+1)),n=t[i];t[i]=t[a],t[a]=n}const s=new Uint8Array(512);for(let i=0;i<512;i++)s[i]=t[i&255];return s}const j=[1,-1,1,-1,1,-1,0,0],X=[1,1,-1,-1,0,0,1,-1],ye=r=>r*r*r*(r*(r*6-15)+10);function St(r,e,t,s){const i=Math.floor(r),a=Math.floor(e),n=r-i,o=e-a,c=(i%t+t)%t,l=(a%t+t)%t,h=(c+1)%t,u=(l+1)%t,d=s[s[c]+l]&7,g=s[s[h]+l]&7,f=s[s[c]+u]&7,w=s[s[h]+u]&7,y=j[d]*n+X[d]*o,m=j[g]*(n-1)+X[g]*o,v=j[f]*n+X[f]*(o-1),b=j[w]*(n-1)+X[w]*(o-1),C=ye(n),D=ye(o),M=y+(m-y)*C,p=v+(b-v)*C;return(M+(p-M)*D)*.7071}function J(r,e,t,s,i,a,n,o=!1){const c=yt(s),l=new Float32Array(r*r);let h=1/0,u=-1/0;for(let f=0;f<r;f++)for(let w=0;w<r;w++){let y=e,m=1,v=0;const b=w/r,C=f/r;for(let D=0;D<t;D++){let M=St(b*y,C*y,y,c);i&&(M=.6*M+.4*(.5-Math.abs(M))),v+=M*m,y*=2,m*=.52}l[f*r+w]=v,v<h&&(h=v),v>u&&(u=v)}const d=r*r;if(o){const f=Float32Array.from(l).sort(),w=new Float32Array(256);for(let y=0;y<256;y++)w[y]=f[Math.min(d-1,Math.floor((y+1)/256*d))];for(let y=0;y<d;y++){const m=l[y];let v=0,b=255;for(;v<b;){const C=v+b>>1;w[C]<m?v=C+1:b=C}a[y*4+n]=v}return}const g=255/(u-h||1);for(let f=0;f<d;f++)a[f*4+n]=Math.round((l[f]-h)*g)}function xt(r=512){const e=new Uint8Array(r*r*4);J(r,4,6,1337,!0,e,0,!0),J(r,3,5,4242,!1,e,1,!0),J(r,16,3,99,!1,e,2);for(let s=0;s<r*r;s++)e[s*4+3]=255;const t=new qe(e,r,r,Ke,se);return t.wrapS=t.wrapT=ie,t.magFilter=F,t.minFilter=je,t.generateMipmaps=!0,t.anisotropy=4,t.colorSpace=Xe,t.needsUpdate=!0,t.name="cloudNoise",{texture:t,data:e,size:r}}function Se(r,e,t,s=0){const i=r.size,a=r.data,n=(e-Math.floor(e))*i-.5,o=(t-Math.floor(t))*i-.5,c=Math.floor(n),l=Math.floor(o),h=n-c,u=o-l,d=y=>(y%i+i)%i,g=(y,m)=>a[(d(m)*i+d(y))*4+s]/255,f=g(c,l)+(g(c+1,l)-g(c,l))*h,w=g(c,l+1)+(g(c+1,l+1)-g(c,l+1))*h;return f+(w-f)*u}function Y(r,e){const t=lt(r),s=t.getContext("2d");e(s,r);const i=new Ye(t);return i.colorSpace=Ze,i}function Ct(){const r=Y(256,(i,a)=>{const n=a/2;let o=i.createRadialGradient(n,n,0,n,n,n);o.addColorStop(0,"rgba(255,255,255,1)"),o.addColorStop(.06,"rgba(255,250,235,0.85)"),o.addColorStop(.2,"rgba(255,225,180,0.25)"),o.addColorStop(.55,"rgba(255,200,150,0.05)"),o.addColorStop(1,"rgba(255,190,140,0)"),i.fillStyle=o,i.fillRect(0,0,a,a),i.globalCompositeOperation="lighter";for(let c=0;c<6;c++){i.save(),i.translate(n,n),i.rotate(c/6*Math.PI+.26);const l=i.createLinearGradient(-n,0,n,0);l.addColorStop(0,"rgba(255,240,220,0)"),l.addColorStop(.5,"rgba(255,240,220,0.18)"),l.addColorStop(1,"rgba(255,240,220,0)"),i.fillStyle=l,i.fillRect(-n,-.8,a,1.6),i.restore()}}),e=Y(128,(i,a)=>{const n=a/2,o=a*.44;i.beginPath();for(let l=0;l<6;l++){const h=l/6*Math.PI*2+Math.PI/6;i[l?"lineTo":"moveTo"](n+Math.cos(h)*o,n+Math.sin(h)*o)}i.closePath();const c=i.createRadialGradient(n,n,0,n,n,o);c.addColorStop(0,"rgba(255,255,255,0.35)"),c.addColorStop(.8,"rgba(255,255,255,0.55)"),c.addColorStop(1,"rgba(255,255,255,0.8)"),i.fillStyle=c,i.filter="blur(1.5px)",i.fill()}),t=Y(256,(i,a)=>{const n=a/2,o=i.createRadialGradient(n,n,a*.36,n,n,a*.48);o.addColorStop(0,"rgba(255,255,255,0)"),o.addColorStop(.35,"rgba(255,120,80,0.35)"),o.addColorStop(.55,"rgba(160,255,170,0.35)"),o.addColorStop(.75,"rgba(120,150,255,0.35)"),o.addColorStop(1,"rgba(255,255,255,0)"),i.fillStyle=o,i.fillRect(0,0,a,a)}),s=Y(64,(i,a)=>{const n=a/2,o=i.createRadialGradient(n,n,0,n,n,n);o.addColorStop(0,"rgba(255,255,255,0.9)"),o.addColorStop(.5,"rgba(255,255,255,0.35)"),o.addColorStop(1,"rgba(255,255,255,0)"),i.fillStyle=o,i.fillRect(0,0,a,a)});return{glow:r,hex:e,ring:t,dot:s}}const ke=[1.5,1.6,1],xe=`
in vec3 position;
void main() { gl_Position = vec4( position.xy, 0.0, 1.0 ); }`,Mt=`
precision highp float;
uniform float uSlice, uSize;
out vec4 o;
vec3 hash( vec3 p ) { p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) ); p += dot( p, p.yxz + 33.33 ); return fract( ( p.xxy + p.yxx ) * p.zyx ); }
float cells( vec3 p, float n ) {
	p *= n;
	vec3 i = floor( p ), f = p - i;
	float m = 1.0;
	for ( int z = -1; z <= 1; z ++ ) for ( int y = -1; y <= 1; y ++ ) for ( int x = -1; x <= 1; x ++ ) {
		vec3 c = vec3( x, y, z ), r = c + hash( mod( i + c, n ) + n ) - f;
		m = min( m, dot( r, r ) );
	}
	return 1.0 - sqrt( m );
}
void main() {
	vec3 p = vec3( gl_FragCoord.xy, uSlice + 0.5 ) / uSize;
	float a = cells( p, 4.0 ), b = cells( p, 8.0 ), c = cells( p, 16.0 ), d = cells( p, 32.0 );
	o = vec4( a * 0.6 + b * 0.28 + c * 0.12, b * 0.5 + c * 0.32 + d * 0.18, 0.0, 1.0 );
}`,bt=`
precision highp float;
precision highp sampler3D;
uniform sampler2D tPlan;
uniform sampler3D tBillow;
uniform vec2 uRes, uAt;             // the map's size; the camera in the clouds' own (drifting) metres
uniform float uBase, uDeep, uScale, uThr;
uniform vec3 uSun, uGain;
out vec4 o;
// how far a column lies inside a cloud: 0 at its edge, 1 well inside (the coverage noise over the threshold)
float inside( vec2 xz ) {
	vec2 q = xz * uScale;
	return ( textureLod( tPlan, q, 2.5 ).r * 0.64 + textureLod( tPlan, q * 2.7 + vec2( 0.37, 0.71 ), 2.5 ).r * 0.36 - uThr ) * 3.4;
}
// density at p (y: metres over the base), h = p.y / uDeep, s = inside( p.xz )
float density( vec3 p, float h, float s, bool fine ) {
	float d = min( s, 1.05 ) - 0.62 * h * h;
	if ( d <= 0.0 ) return 0.0;
	float up = smoothstep( 0.0, 0.3, h );
	d -= ( 1.0 - texture( tBillow, p / 2300.0 ).r ) * ( 0.22 + 0.95 * up );
	if ( d <= -0.05 ) return 0.0;
	if ( fine ) d += ( texture( tBillow, p / 760.0 + 0.37 ).g - 0.62 ) * ( 0.22 + 0.3 * up );
	return clamp( d * 8.0, 0.0, 1.0 ) * smoothstep( 0.0, 0.035, h );
}
void main() {
	vec2 uv = gl_FragCoord.xy / uRes;
	float az = ( uv.x - 0.5 ) * 6.28318531, sy = max( uv.y * uv.y, 0.012 ), cy = sqrt( 1.0 - sy * sy );
	vec3 dir = vec3( cos( az ) * cy, sy, sin( az ) * cy );
	o = vec4( 0.0 );
	float t0 = uBase / sy, len = min( uDeep / sy, 9000.0 ), dt = max( len / float( STEPS ), 34.0 );
	float t = 0.0, st = dt, out0 = 0.0;    // coarse steps to the first cloud, quarter steps in it (no dither, no slices)
	float T = 1.0;
	vec3 L = vec3( 0.0 );
	for ( int i = 0; i < STEPS; i ++ ) {
		if ( t > len || T < 0.02 ) break;
		vec3 p = vec3( uAt.x, 0.0, uAt.y ) + dir * ( t0 + t );
		p.y = sy * t;
		float h = p.y / uDeep, s = inside( p.xz );
		if ( s < -0.7 ) { t += dt * 2.5; st = dt; continue; }
		float d = s > 0.0 ? density( p, h, s, true ) : 0.0;
		if ( d > 0.003 ) {
			if ( st == dt && t > 0.0 ) { t -= dt * 0.75; st = dt * 0.25; out0 = 0.0; continue; }
			out0 = 0.0;
			float od = 0.0, r = 45.0, last = 0.0;
			for ( int k = 0; k < LIGHTS; k ++ ) {
				vec3 q = p + uSun * r;
				float hq = q.y / uDeep;
				if ( hq > 1.0 ) break;
				float sq = inside( q.xz );
				if ( sq > 0.0 ) od += density( q, hq, sq, k < 2 ) * ( r - last );
				last = r; r *= 2.15;
			}
			od *= 0.02;
			float a = 1.0 - exp( -d * st * 0.024 );
			float sun = 0.72 * exp( -od ) + 0.3 * exp( -od * 0.2 ); // (the second term: light scattered many times)
			L += T * a * vec3( sun * ( 0.72 + 0.4 * h ), ( 0.66 + 0.75 * h ) * ( 1.0 - 0.25 * min( s, 1.0 ) ), exp( -od * 1.6 ) * ( 1.0 - 0.75 * d ) );
			T *= 1.0 - a;
		} else if ( st < dt ) { out0 += 1.0; if ( out0 > 6.0 ) st = dt; }
		t += st;
	}
	o = vec4( L / uGain, 1.0 - T );
}`,_t=r=>{const e=Math.min(1,Math.max(0,r));return e*e*(3-2*e)};class Dt{constructor(e,t,s={}){this.renderer=e,this.width=s.width??4096,this.height=s.height??512,this.slices=Math.max(1,s.slices??256),this.fade=s.fade??1.6,this.deep=980,this.base=1280,this.scale=1/11800;const i=n=>{const o=new oe(this.width,this.height,{depthBuffer:!1,wrapS:ie,wrapT:tt,minFilter:F,magFilter:F,generateMipmaps:!1});return o.texture.name=n,o};this.maps=[i("cloudMap0"),i("cloudMap1")],this.state=[0,1].map(()=>({x:0,z:0,y:0,sun:new _,thr:-1})),this.front=0,this.column=-1,this.mix=0,this.ready=!1,this.scene=new ae,this.camera=new Qe;const a=new re;a.setAttribute("position",new Je(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3)),this.quad=new I(a),this.quad.frustumCulled=!1,this.scene.add(this.quad),this.billow=null,this.material=new $({name:"cloudMap",glslVersion:fe,vertexShader:xe,fragmentShader:bt,depthTest:!1,depthWrite:!1,defines:{STEPS:s.steps??96,LIGHTS:s.lights??5},uniforms:{tPlan:{value:t},tBillow:{value:null},uRes:{value:new H(this.width,this.height)},uAt:{value:new H},uBase:{value:1},uDeep:{value:1},uScale:{value:1},uThr:{value:1},uSun:{value:new _(0,1,0)},uGain:{value:new _(...ke)}}}),this._lost=()=>{this.ready=!1,this.billow&&(this.billow.dispose(),this.billow=null)},e.domElement?.addEventListener?.("webglcontextrestored",this._lost)}_draw(e){const t=this.renderer,s=t.getRenderTarget(),i=t.getActiveCubeFace(),a=t.getActiveMipmapLevel(),{autoClear:n}=t,o=t.xr.enabled,c=t.shadowMap.autoUpdate;t.autoClear=!1,t.xr.enabled=!1,t.shadowMap.autoUpdate=!1,e(t),t.autoClear=n,t.xr.enabled=o,t.shadowMap.autoUpdate=c,t.setRenderTarget(s,i,a)}_makeBillow(){const t=this.billow=new et(64,64,64,{depthBuffer:!1,minFilter:F,magFilter:F,generateMipmaps:!1});t.texture.wrapS=t.texture.wrapT=t.texture.wrapR=ie,t.texture.name="cloudBillow";const s=new $({name:"cloudBillow",glslVersion:fe,vertexShader:xe,fragmentShader:Mt,depthTest:!1,depthWrite:!1,uniforms:{uSlice:{value:0},uSize:{value:64}}});this.quad.material=s,this._draw(i=>{for(let a=0;a<64;a++)s.uniforms.uSlice.value=a,i.setRenderTarget(t,a),i.render(this.scene,this.camera)}),s.dispose(),this.material.uniforms.tBillow.value=t.texture}_march(e,t,s){this.billow||this._makeBillow();const i=this.maps[e],a=this.state[e],n=this.material.uniforms;n.uAt.value.set(a.x,a.z),n.uBase.value=Math.max(this.base-a.y,60),n.uDeep.value=this.deep,n.uScale.value=this.scale,n.uThr.value=a.thr,n.uSun.value.copy(a.sun),n.uSun.value.y=Math.max(a.sun.y,.09),n.uSun.value.normalize(),i.scissorTest=!0,i.scissor.set(t,0,s-t,this.height),this.quad.material=this.material,this._draw(o=>{o.setRenderTarget(i),o.render(this.scene,this.camera)})}_take(e,t){const s=this.state[e];s.x=t.x,s.z=t.z,s.y=t.y,s.thr=t.thr,s.sun.copy(t.sun)}bake(e){this._take(this.front,e),this._march(this.front,0,this.width),this.column=-1,this.mix=0,this.ready=!0}_age(e){const t=this.state[this.column<0&&this.mix===0?this.front:1-this.front];return Math.max(Math.hypot(e.x-t.x,e.z-t.z)/160,Math.abs(e.y-t.y)/60,Math.acos(Math.min(1,t.sun.dot(e.sun)))/.009,Math.abs(e.thr-t.thr)/.012)}sync(e){(!this.ready||this._age(e)>8)&&this.bake(e)}update(e,t){if(this.renderer.dry)return;if(!this.ready){this.bake(e);return}const s=1-this.front;if(this.column>=0){const i=Math.min(this.width,this.column+Math.ceil(this.width/this.slices)*(this._age(e)>2?2:1));this._march(s,this.column,i),this.column=i,i===this.width&&(this.column=-1,this._t=0,this.mix=1e-4)}else this.mix>0?(this._t+=t,this.mix=Math.max(1e-4,_t(this._t/this.fade)),this._t>=this.fade&&(this.front=s,this.mix=0)):this._age(e)>1&&(this._take(s,e),this.column=0)}apply(e,t,s=!1){const i=this.base+this.deep*.3;e.tCloudMap0.value=this.maps[this.front].texture,e.tCloudMap1.value=this.maps[1-this.front].texture,e.uCloudMix.value=this.mix,[e.uCloudShift0.value,e.uCloudShift1.value].forEach((a,n)=>{const o=this.state[n?1-this.front:this.front];s?a.set(0,0,i):a.set(t.x-o.x,t.z-o.z,Math.max(i-o.y,60))}),e.uCloudMid.value=i}dispose(){this.renderer.domElement?.removeEventListener?.("webglcontextrestored",this._lost);for(const e of this.maps)e.dispose();this.billow&&this.billow.dispose(),this.material.dispose(),this.quad.geometry.dispose()}}const ce=4,k="directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;";let B=null,Z=0,ee="";function Tt(){const r=k.replace(/\[ i \]/g,"[ 0 ]"),e=k.replace(/\[ i \]/g,"[ 1 ]").replace(/directionalLightShadow\./g,"rcFarS.");return`
		#if ( UNROLLED_LOOP_INDEX == 0 ) && ( NUM_DIR_LIGHT_SHADOWS > 1 )
		if ( dot( directionalLights[ 1 ].color, vec3( 1.0 ) ) <= 0.0 && dot( directionalLights[ 1 ].direction, directionalLight.direction ) > 0.9999 ) {
			vec3 rcN = vDirectionalShadowCoord[ 0 ].xyz / vDirectionalShadowCoord[ 0 ].w;
			vec3 rcF = vDirectionalShadowCoord[ 1 ].xyz / vDirectionalShadowCoord[ 1 ].w;
			vec2 rcE = abs( rcN.xy - 0.5 );
			float rcW = ( rcN.z > 1.0 ) ? 1.0 : smoothstep( 0.39, 0.47, max( rcE.x, rcE.y ) );
			float rcS = 1.0;
			if ( receiveShadow ) {
				DirectionalLightShadow rcFarS = directionalLightShadows[ 1 ];
				float rcSN = 1.0, rcSF = 1.0;
				if ( rcW < 1.0 ) rcSN = getShadow( directionalShadowMap[ 0 ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ 0 ] );
				if ( rcW > 0.0 ) {
					rcSF = getShadow( directionalShadowMap[ 1 ], rcFarS.shadowMapSize, rcFarS.shadowIntensity, rcFarS.shadowBias, rcFarS.shadowRadius, vDirectionalShadowCoord[ 1 ] );
					vec2 rcEF = abs( rcF.xy - 0.5 );
					rcSF = mix( rcSF, 1.0, smoothstep( 0.43, 0.495, max( rcEF.x, rcEF.y ) ) );
				}
				rcS = mix( rcSN, rcSF, rcW );
			}
			directLight.color *= rcS;
		} else {
			${r}
		}
		#elif ( UNROLLED_LOOP_INDEX == 1 )
		if ( dot( directLight.color, vec3( 1.0 ) ) > 0.0 ) {
			DirectionalLightShadow rcFarS = directionalLightShadows[ 1 ];
			${e}
		}
		#else
		${k}
		#endif`}const zt=r=>`dot( directionalLights[ ${r} ].color, vec3( 1.0 ) ) <= 0.0 && dot( directionalLights[ ${r} ].direction, directionalLight.direction ) > 0.9999`;function Re(r){const e=r===0?"directionalLightShadow":`rcL${r}`;return`getShadow( directionalShadowMap[ ${r} ], ${e}.shadowMapSize, ${e}.shadowIntensity, ${e}.shadowBias, ${e}.shadowRadius, vDirectionalShadowCoord[ ${r} ] )`}function Fe(r,e,t,s){s(`DirectionalLightShadow rcL${r} = directionalLightShadows[ ${r} ];`,t),s(`vec3 rc${r} = vDirectionalShadowCoord[ ${r} ].xyz / vDirectionalShadowCoord[ ${r} ].w;`,t),s(`vec2 rcE${r} = abs( rc${r}.xy - 0.5 );`,t),s(`bool rcF${r} = rcN == ${r+1};`,t),s(`float rcW${r} = rcF${r} ? 0.0 : ( rc${r}.z > 1.0 ) ? 1.0 : smoothstep( 0.39, 0.47, max( rcE${r}.x, rcE${r}.y ) );`,t),s(`float rcS${r} = 1.0, rcR${r} = 1.0;`,t),s(`if ( rcW${r} < 1.0 ) rcS${r} = ${Re(r)};`,t),s(`if ( rcF${r} ) rcS${r} = mix( rcS${r}, 1.0, smoothstep( 0.43, 0.495, max( rcE${r}.x, rcE${r}.y ) ) );`,t),r+1<e&&(s(`#if NUM_DIR_LIGHT_SHADOWS > ${r+1}`,t),s(`else if ( rcW${r} > 0.0 ) {`,t),Fe(r+1,e,t+1,s),s("}",t),s("#endif",t)),s(`rcR${r-1} = mix( rcS${r}, rcR${r}, rcW${r} );`,t)}function At(r){const e=k.replace(/\[ i \]/g,"[ 0 ]"),t=[""],s=(i,a)=>t.push("		"+"	".repeat(a)+i);s("#if ( UNROLLED_LOOP_INDEX == 0 ) && ( NUM_DIR_LIGHT_SHADOWS > 1 )",0),s("{",0),s("int rcN = 1;",1);for(let i=1;i<r;i++)i>1&&s(`#if NUM_DIR_LIGHT_SHADOWS > ${i}`,i),s(`if ( ${zt(i)} ) {`,i),s(`rcN = ${i+1};`,i+1);for(let i=r-1;i>=1;i--)s("}",i),i>1&&s("#endif",i);return s("if ( rcN > 1 ) {",1),s("float rcS = 1.0;",2),s("if ( receiveShadow ) {",2),s("vec3 rc0 = vDirectionalShadowCoord[ 0 ].xyz / vDirectionalShadowCoord[ 0 ].w;",3),s("vec2 rcE0 = abs( rc0.xy - 0.5 );",3),s("float rcW0 = ( rc0.z > 1.0 ) ? 1.0 : smoothstep( 0.39, 0.47, max( rcE0.x, rcE0.y ) );",3),s("float rcS0 = 1.0, rcR0 = 1.0;",3),s(`if ( rcW0 < 1.0 ) rcS0 = ${Re(0)};`,3),s("if ( rcW0 > 0.0 ) {",3),Fe(1,r,4,s),s("}",3),s("rcS = mix( rcS0, rcR0, rcW0 );",3),s("}",2),s("directLight.color *= rcS;",2),s("} else {",1),s(e,2),s("}",1),s("}",0),s("#elif ( UNROLLED_LOOP_INDEX > 0 )",0),s("if ( dot( directLight.color, vec3( 1.0 ) ) > 0.0 ) {",0),s(k,1),s("}",0),s("#else",0),s(k,0),s("#endif",0),t.join(`
`)}function Lt(r=2){const e=Math.max(2,Math.min(ce,Math.round(r)||2));return e===2?Tt():At(e)}function ts(){return B===!0?Z:0}function He(r=2){const e=Math.max(2,Math.min(ce,Math.round(r)||2));if(B===!1)return!1;if(B===!0&&e<=Z)return!0;const t=te,s=Lt(e);if(B===null){if(!t.lights_fragment_begin.includes(k))return console.warn("[render] shadow cascade patch: three.js chunk changed, using a single cascade"),B=!1,!1;t.lights_fragment_begin=t.lights_fragment_begin.replace(k,s)}else{if(!t.lights_fragment_begin.includes(ee))return console.warn(`[render] shadow cascade patch: lights_fragment_begin was replaced, keeping ${Z} cascades`),!1;t.lights_fragment_begin=t.lights_fragment_begin.replace(ee,()=>s)}return B=!0,Z=e,ee=s,!0}const Ce="getDirectionalLightInfo( directionalLight, directLight );",ne="RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );",Et=`if ( directLight.color != vec3( 0.0 ) ) { ${ne} }`;let G=null;function Pt(){if(G!==null)return G;const r=te.lights_fragment_begin,e=r.indexOf(Ce),t=e<0?-1:r.indexOf(ne,e);return e<0||r.lastIndexOf(Ce)!==e||t<0||r.slice(e,t).includes("#pragma unroll_loop_end")?(console.warn("[render] skip-unlit patch: three.js chunk changed, directional lights stay unguarded"),G=!1,!1):(te.lights_fragment_begin=r.slice(0,t)+Et+r.slice(t+ne.length),G=!0,!0)}function ss(){return G===!0}const S=Math.PI/180,Me=8,be={dawn:7.25,morning:9.5,noon:13,afternoon:15.5,golden:17.55,sunset:18.45,dusk:18.95,night:22},kt=He(),Be={rise:7.15,set:18.6,maxElevation:46,nightDepth:35,nightRate:13,azimuthStart:102,azimuthSpan:156};function Rt(r,e=Be){const t=e.rise,s=e.set,i=e.maxElevation*S,a=(r-t)/(s-t);let n;a>=0&&a<=1?n=i*Math.sin(Math.PI*a):n=-Math.min(e.nightDepth*S,(a>1?r-s:t-r<0?t-r+24:t-r)*e.nightRate*S);const o=(e.azimuthStart+e.azimuthSpan*L(a,-.15,1.15))*S;return{el:n,az:o}}function Ft(r,e){let t=r.r*e/.6,s=r.g*e/.6,i=r.b*e/.6;const a=.59719*t+.35458*s+.04823*i,n=.076*t+.90834*s+.01566*i,o=.0284*t+.13383*s+.83777*i,c=d=>(d*(d+.0245786)-90537e-9)/(d*(.983729*d+.432951)+.238081),l=c(a),h=c(n),u=c(o);return new x(L(1.60475*l-.53108*h-.07367*u,0,1),L(-.10208*l+1.10813*h-.00605*u,0,1),L(-.00327*l-.07276*h+1.07602*u,0,1))}const Ht=[{el:-40,turb:2.4,ray:1.4,mie:.003,g:.78,tw:1,night:1,glowA:0,sun:1,env:.85,hemi:.2,haze:18e-5,mist:8e-5,cover:.36,cirrus:.22,cop:.8,cs:[.012,.014,.02],ca:[.032,.023,.019],aur:0},{el:-12,turb:2.4,ray:1.4,mie:.003,g:.78,tw:1,night:1,glowA:.05,sun:1,env:.85,hemi:.2,haze:18e-5,mist:8e-5,cover:.36,cirrus:.22,cop:.8,cs:[.014,.015,.022],ca:[.032,.024,.021],aur:0},{el:-6,turb:2.6,ray:1.6,mie:.003,g:.78,tw:1,night:.3,glowA:.55,sun:1,env:1.1,hemi:.26,haze:17e-5,mist:1e-4,cover:.34,cirrus:.26,cop:.8,cs:[.09,.045,.055],ca:[.026,.026,.038],aur:0},{el:-3,turb:3,ray:2,mie:.0035,g:.8,tw:1,night:0,glowA:1,sun:1,env:1.2,hemi:.28,haze:17e-5,mist:12e-5,cover:.33,cirrus:.3,cop:.85,cs:[.36,.13,.1],ca:[.04,.036,.052],aur:0},{el:0,turb:3.2,ray:2.3,mie:.004,g:.8,tw:.55,night:0,glowA:.9,sun:1,env:1.05,hemi:.26,haze:12e-5,mist:13e-5,cover:.32,cirrus:.32,cop:.85,cs:[.65,.26,.13],ca:[.065,.055,.065],aur:.5},{el:3,turb:3,ray:2.2,mie:.0038,g:.8,tw:.12,night:0,glowA:.4,sun:1,env:.95,hemi:.24,haze:12e-5,mist:11e-5,cover:.32,cirrus:.32,cop:.85,cs:[.9,.45,.24],ca:[.1,.095,.11],aur:.55},{el:9,turb:2.3,ray:1.75,mie:.0033,g:.8,tw:0,night:0,glowA:0,sun:1,env:.9,hemi:.22,haze:11e-5,mist:8e-5,cover:.3,cirrus:.3,cop:.85,cs:[1.05,.75,.5],ca:[.15,.16,.19],aur:.5},{el:18,turb:2.2,ray:1.6,mie:.0031,g:.79,tw:0,night:0,glowA:0,sun:1,env:.88,hemi:.2,haze:1e-4,mist:5e-5,cover:.28,cirrus:.3,cop:.85,cs:[1.2,1.08,.95],ca:[.21,.23,.28],aur:.4},{el:32,turb:2.1,ray:1.5,mie:.0029,g:.78,tw:0,night:0,glowA:0,sun:1,env:.86,hemi:.18,haze:8e-5,mist:4e-5,cover:.26,cirrus:.28,cop:.85,cs:[1.3,1.25,1.18],ca:[.25,.28,.33],aur:.3},{el:50,turb:2,ray:1.4,mie:.0027,g:.78,tw:0,night:0,glowA:0,sun:1,env:.85,hemi:.18,haze:8e-5,mist:3e-5,cover:.25,cirrus:.25,cop:.85,cs:[1.35,1.32,1.28],ca:[.27,.3,.36],aur:.3},{el:90,turb:1.95,ray:1.35,mie:.0026,g:.78,tw:0,night:0,glowA:0,sun:1,env:.83,hemi:.17,haze:7e-5,mist:25e-6,cover:.25,cirrus:.24,cop:.85,cs:[1.4,1.37,1.33],ca:[.28,.31,.37],aur:.25}];function _e(r,e){let t=0;for(;t<r.length-2&&e>r[t+1].el;)t++;const s=r[t],i=r[t+1],a=L((e-s.el)/(i.el-s.el),0,1),n=a*a*(3-2*a),o={};for(const c in s)c!=="el"&&(o[c]=Array.isArray(s[c])?s[c].map((l,h)=>l+(i[c][h]-l)*n):s[c]+(i[c]-s[c])*n);return o}function Bt(r){const e=Math.max(r/S,-1),t=1/(Math.sin(Math.max(e,0)*S)+.50572*Math.pow(e+6.07995,-1.6364)),i=[.045,.085,.19].map(n=>Math.exp(-t*n)),a=Math.max(...i);return{color:new x(i[0]/a,i[1]/a,i[2]/a),trans:a}}const It=`
const vec3 CLOUD_GAIN = vec3( ${ke.map(r=>r.toFixed(2)).join(", ")} );
uniform float skyGain;
uniform float uDisc, uDiscCos;
uniform vec3 uGlowCol;
uniform float uTwilight, uNight, uAfterglow;
uniform vec3 uTwZen, uTwHor, uTwGlow, uNightZen, uNightHor, uPollution;
uniform float uClouds, uCover, uCirrus, uCloudOpacity, uCloudScale, uCloudH;
uniform vec2 uCloudOffset;
uniform sampler2D tCloud;
uniform vec3 uCloudSun, uCloudAmb;
uniform float uStars, uTime;
uniform vec3 uMoonDir, uMoonCol;
uniform vec3 uHorizonTint;
uniform float uSkySat;
uniform float uCloudStyle, uEnvWarm, uStreetShade, uCloudMix, uCloudMid;
uniform sampler2D tCloudMap0, tCloudMap1;
uniform vec3 uCloudShift0, uCloudShift1;
uniform vec3 uEnvWarmCol;
float rsHash13( vec3 p ) { p = fract( p * 0.1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }
vec3 rsHash33( vec3 p ) { p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) ); p += dot( p, p.yxz + 33.33 ); return fract( ( p.xxy + p.yxx ) * p.zyx ); }
float rsCloud( vec2 uv ) { return texture2D( tCloud, uv ).r * 0.65 + texture2D( tCloud, uv * 2.9 + vec2( 0.37, 0.71 ) ).r * 0.35; }
// 'lit' style: three octaves (the third from the detail channel) on a domain-warped position
vec2 rsWarp( vec2 uv ) { return uv + ( vec2( texture2D( tCloud, uv * 0.43 + vec2( 0.11, 0.29 ) ).r, texture2D( tCloud, uv * 0.43 + vec2( 0.53, 0.07 ) ).r ) - 0.5 ) * 0.1; }
float rsCloud3( vec2 q ) { return rsCloud( q ) + ( texture2D( tCloud, q * 7.3 + vec2( 0.19, 0.83 ) ).b - 0.5 ) * 0.14; }
// 'cumulus' style: the clouds' light baked over the sky (CloudMap.js), shifted by the camera's and the wind's movement since
vec4 rsCloudMap( sampler2D map, vec3 dir, float dy, vec3 shift ) {
	vec2 p = dir.xz / dy * max( uCloudMid - cameraPosition.y, 60.0 ) + shift.xy;
	vec3 b = normalize( vec3( p.x, shift.z, p.y ) );
	return texture2D( map, vec2( atan( b.z, b.x ) * 0.15915494 + 0.5, sqrt( b.y ) ) );
}
`,Ot=`
	vec3 col = retColor * skyGain;
	col = max( mix( vec3( dot( col, vec3( 0.2126, 0.7152, 0.0722 ) ) ), col, uSkySat ), 0.0 ); // Preetham is pale
	float rsCs = max( cosTheta, 0.0 );
	{ // Preetham's horizon is milky: cool it to a blue-grey away from the sun (the sun side stays warm)
		float toSun = dot( normalize( direction.xz + vec2( 1e-5 ) ), normalize( vSunDirection.xz + vec2( 1e-5 ) ) ) * 0.5 + 0.5;
		float hz = exp( -max( direction.y, 0.0 ) * 9.0 );
		col *= mix( vec3( 1.0 ), uHorizonTint, hz * ( 1.0 - toSun * toSun * toSun ) );
	}
	col += uGlowCol * uDisc * ( 0.35 * pow( rsCs, 900.0 ) + 0.05 * pow( rsCs, 48.0 ) );
	// blue hour / night: replaces the Preetham model once the sun is below the horizon
	if ( uTwilight > 0.0 ) {
		float h = max( direction.y, 0.0 );
		vec2 sd = normalize( vSunDirection.xz + vec2( 1e-5 ) );
		vec2 dd = normalize( direction.xz + vec2( 1e-5 ) );
		// clamped: normalize() can leave |dot| a hair above 1, and pow( negative, y ) is NaN (ANGLE/Metal), which
		// PMREM would smear over the whole environment map (black PBR surfaces at some twilight hours)
		float towards = clamp( dot( dd, sd ) * 0.5 + 0.5, 0.0, 1.0 );
		vec3 tw = mix( uTwHor, uTwZen, pow( h, 0.5 ) );
		tw += uTwGlow * uAfterglow * exp( -h * 7.0 ) * pow( towards, 2.5 );
		tw += uTwGlow * vec3( 0.25, 0.45, 0.9 ) * uAfterglow * 0.35 * exp( -abs( h - 0.1 ) * 12.0 ) * pow( 1.0 - towards, 2.0 ); // belt of Venus
		vec3 ng = mix( uNightHor, uNightZen, pow( h, 0.4 ) ) + uPollution * exp( -h * 6.0 );
		tw = mix( tw, ng, uNight );
		col = mix( col, tw, uTwilight );
	}
	// stars + moon (night)
	if ( uStars > 0.0 && direction.y > 0.0 ) {
		vec3 q = direction * 360.0;
		vec3 id = floor( q );
		float hs = rsHash13( id );
		if ( hs > 0.982 ) {
			vec3 o = rsHash33( id + 7.0 );
			float d = length( fract( q ) - ( 0.25 + 0.5 * o ) );
			float b = ( hs - 0.982 ) / 0.018; b = b * b * b;
			float tw = 0.7 + 0.3 * sin( uTime * ( 1.3 + 3.0 * o.x ) + hs * 91.0 );
			col += mix( vec3( 1.0, 0.85, 0.7 ), vec3( 0.75, 0.85, 1.0 ), o.y ) * smoothstep( 0.24, 0.0, d ) * ( 0.06 + 1.6 * b ) * tw * uStars * smoothstep( 0.04, 0.35, direction.y );
		}
	}
	if ( uStars > 0.0 ) {
		float cm = dot( direction, uMoonDir );
		if ( cm > 0.9995 ) {
			vec3 mx = normalize( cross( uMoonDir, vec3( 0.0, 1.0, 0.0 ) ) );
			vec3 my = cross( mx, uMoonDir );
			vec2 p = vec2( dot( direction, mx ), dot( direction, my ) ) / 0.0105;
			float disc = smoothstep( 1.0, 0.93, length( p ) );
			vec3 n = vec3( p, sqrt( max( 0.0, 1.0 - dot( p, p ) ) ) );
			float lit = smoothstep( -0.2, 0.3, dot( n, normalize( vec3( 0.6, 0.2, 0.75 ) ) ) );
			float maria = texture2D( tCloud, p * 0.16 + 0.37 ).b;
			col = mix( col, col * 0.4 + uMoonCol * ( 0.55 + 0.5 * maria ) * ( 0.06 + 0.94 * lit ), disc * uStars );
		}
		float cm2 = max( cm, 0.0 );
		col += uMoonCol * uStars * ( 0.006 * pow( cm2, 1500.0 ) + 0.0025 * pow( cm2, 90.0 ) );
	}
	// clouds: cumulus layer at uCloudH + streaky cirrus at 2.6x, lit by the sun colour, fading into the horizon
	if ( uClouds > 0.0 && direction.y > 0.0 ) {
		float dy = max( direction.y, 0.012 );
		float t = max( uCloudH - cameraPosition.y, 60.0 ) / dy;
		vec2 uv = ( cameraPosition.xz + direction.xz * t ) * uCloudScale + uCloudOffset;
		float thr = 1.0 - uCover;
		vec2 sdir = normalize( vSunDirection.xz + vec2( 1e-4 ) ) * 0.012;
		float fwd = pow( rsCs, 5.0 );
		float d;
		vec3 cc;
		if ( uCloudStyle < 0.5 ) {
			float n = rsCloud( uv ) + ( texture2D( tCloud, uv * 9.0 ).b - 0.5 ) * 0.12;
			d = smoothstep( thr, thr + 0.2, n );
			float dS = smoothstep( thr, thr + 0.2, rsCloud( uv + sdir ) );
			float lit = clamp( 1.0 - 0.7 * dS + 0.2 * ( 1.0 - d ), 0.0, 1.0 );
			cc = uCloudAmb * ( 0.7 + 0.3 * ( 1.0 - d ) ) + uCloudSun * lit * ( 0.45 + 1.5 * fwd * ( 1.0 - 0.6 * d ) );
		} else if ( uCloudStyle > 1.5 ) {
			vec4 cu = rsCloudMap( tCloudMap0, direction, dy, uCloudShift0 );
			if ( uCloudMix > 0.0 ) cu = mix( cu, rsCloudMap( tCloudMap1, direction, dy, uCloudShift1 ), uCloudMix );
			d = cu.a;
			cc = ( uCloudAmb * cu.g * CLOUD_GAIN.g + uCloudSun * ( cu.r * CLOUD_GAIN.r + cu.b * CLOUD_GAIN.b * ( 0.12 + 1.7 * fwd ) ) ) / max( cu.a, 0.01 );
		} else {
			// soft deck lit by its relief: density falling toward the sun is a face the sun reaches (self-shadowing
			// from the density gradient), warm raking light on it, a cool shaded body, a bright rim on the thin edges
			// toward the sun, and never darker than a shade of the sky behind (no dark blobs against a bright sky)
			vec2 q = rsWarp( uv );
			float n = rsCloud3( q );
			d = smoothstep( thr - 0.04, thr + 0.24, n );
			float thick = smoothstep( thr + 0.08, thr + 0.45, n );
			float relief = clamp( ( n - rsCloud3( q + sdir * 1.4 ) ) * 6.0 + 0.5, 0.0, 1.0 );
			float toSun = clamp( dot( normalize( direction.xz + vec2( 1e-5 ) ), normalize( vSunDirection.xz + vec2( 1e-5 ) ) ) * 0.5 + 0.5, 0.0, 1.0 );
			float low = 1.0 - smoothstep( 0.05, 0.5, vSunDirection.y ); // 1 at a low sun: raking light, rims
			vec3 shade = uCloudAmb * ( 0.55 + 0.9 * relief * relief ) * ( 1.0 - 0.35 * thick );
			shade = max( shade, col * vec3( 0.78, 0.8, 0.9 ) * ( 1.0 - 0.3 * thick ) );
			float rake = mix( 0.6, 0.08 + 2.0 * relief * relief * relief, low ) * ( 1.0 - 0.45 * thick );
			cc = shade + uCloudSun * rake * ( 0.5 + 1.4 * fwd + 0.6 * low * pow( toSun, 3.0 ) );
			cc += uCloudSun * d * ( 1.0 - d ) * 4.0 * pow( toSun, 4.0 ) * ( 0.25 + 0.6 * low );
		}
		float t2 = max( uCloudH * 2.6 - cameraPosition.y, 60.0 ) / dy;
		vec2 w2 = cameraPosition.xz + direction.xz * t2;
		vec2 uv2 = vec2( w2.x * 0.8 + w2.y * 0.6, -w2.x * 0.6 + w2.y * 0.8 ) * uCloudScale * vec2( 0.45, 1.5 ) + uCloudOffset * 1.7;
		float ci = smoothstep( 0.5, 0.95, texture2D( tCloud, uv2 ).g * 0.8 + texture2D( tCloud, uv2 * 3.1 + 0.3 ).g * 0.2 );
		ci *= smoothstep( 0.35, 0.75, texture2D( tCloud, uv2 * 0.21 + vec2( 0.5, 0.2 ) ).r ) * uCirrus; // patchy, not uniform streaks
		vec3 cic = uCloudAmb * 0.9 + uCloudSun * ( 0.8 + 2.2 * fwd );
		float fade = smoothstep( 0.0, 0.05, direction.y );
		float a1 = d * uCloudOpacity * fade;
		float a2 = ci * 0.5 * fade;
		vec3 sky0 = col;
		col = mix( col, mix( cic, sky0, ( 1.0 - exp( -t2 * 0.00002 ) ) * 0.8 ), a2 );
		col = mix( col, mix( cc, sky0, 1.0 - exp( -t * ( uCloudStyle > 1.5 ? 0.000022 : 0.00004 ) ) ), a1 );
	}
	if ( uEnvWarm > 0.0 ) { // environment capture only (lowSunEnv): a warmer, brighter sky toward a low sun
		float ts = clamp( dot( normalize( direction.xz + vec2( 1e-5 ) ), normalize( vSunDirection.xz + vec2( 1e-5 ) ) ) * 0.5 + 0.5, 0.0, 1.0 );
		col += uEnvWarmCol * uEnvWarm * pow( ts, 3.0 ) * exp( -abs( direction.y ) * 4.0 );
	}
	if ( uStreetShade > 0.0 ) col = mix( col, dot( col, vec3( 0.2126, 0.7152, 0.0722 ) ) * vec3( 1.05, 1.0, 0.92 ), uStreetShade ); // environment capture only
	gl_FragColor = vec4( col, 1.0 );`;function Nt(r){return{skyGain:{value:.6},uDisc:{value:1},uDiscCos:{value:Math.cos(.0075)},uGlowCol:{value:new x(0,0,0)},uTwilight:{value:0},uNight:{value:0},uAfterglow:{value:0},uTwZen:{value:new x(.018,.04,.115)},uTwHor:{value:new x(.1,.11,.15)},uTwGlow:{value:new x(.75,.28,.07)},uNightZen:{value:new x(.0035,.0075,.024)},uNightHor:{value:new x(.012,.015,.026)},uPollution:{value:new x(.036,.027,.024)},uClouds:{value:1},uCover:{value:.3},uCirrus:{value:.4},uCloudOpacity:{value:.85},uCloudScale:{value:1/14e3},uCloudH:{value:1700},uCloudOffset:{value:new H(.13,.41)},tCloud:{value:r},uCloudSun:{value:new x(1,1,1)},uCloudAmb:{value:new x(.3,.3,.35)},uStars:{value:0},uTime:{value:0},uHorizonTint:{value:new x(.8,.93,1.15)},uSkySat:{value:1.3},uCloudStyle:{value:0},uCloudMix:{value:0},uCloudMid:{value:1600},tCloudMap0:{value:null},tCloudMap1:{value:null},uCloudShift0:{value:new _(0,0,1600)},uCloudShift1:{value:new _(0,0,1600)},uEnvWarm:{value:0},uStreetShade:{value:0},uEnvWarmCol:{value:new x(0,0,0)},uMoonDir:{value:new _(0,1,0)},uMoonCol:{value:new x(1.6,1.55,1.45)}}}function De(r,e){const t=r.material;Object.assign(t.uniforms,Nt(e));let s=t.fragmentShader;const i=["uniform vec3 up;","float sundisk = smoothstep( sunAngularDiameterCos, sunAngularDiameterCos + 0.00002, cosTheta );","gl_FragColor = vec4( retColor, 1.0 );"];for(const a of i)s.includes(a)||console.warn("[sky] Sky shader patch point missing:",a);return s=s.replace("uniform vec3 up;",`uniform vec3 up;
`+It).replace(i[1],"float sundisk = uDisc * smoothstep( uDiscCos, uDiscCos + 0.00002, cosTheta );").replace(i[2],Ot),t.fragmentShader=s,t.needsUpdate=!0,r}const Wt=[["glow",380,0,[1,.92,.8],.25],["dot",46,.32,[1,.75,.45],.16],["hex",74,.52,[.55,.85,1],.1],["hex",118,.7,[1,.7,.4],.075],["ring",300,.92,[1,1,1],.07],["hex",170,1.12,[.55,1,.7],.055],["dot",90,1.38,[.75,.6,1],.07]],Gt={intensity:1.7,warm:.5,below:20},$t={intensity:1.1,elevation:5,color:[1,.56,.34],fadeIn:-.5,fadeOut:-9,scatter:.03,soft:0},Ut={cascades:2,near:45,far:[260,420,650],farUp:[70,200],farDown:[50,160],mid:null,single:130,nearMapSize:2048,midMapSize:2048,farMapSize:4096,singleMapSize:4096,nearRadius:2,midRadius:1.7,farRadius:1.4,lead:.45,farLead:.55,farMaxY:40,farInterval:2,kernel:"pcf",lightSize:.5,maxPenumbra:24,temporalNoise:!1,skipUnlit:!1,cache:!1};class is{constructor(e={},t,s){const i=!!(e&&e.isScene),a=i?{...s||{},scene:e,renderer:t}:e;this.scene=a.scene,this.renderer=a.renderer,this.timePresets=a.timePresets||be,this.sunModel={...Be,...a.sun||{}},this.looks=a.looks||Ht;const n=this.shadowOpts={...Ut,...a.shadows||{}};a.shadowNearHalf!=null&&(n.near=a.shadowNearHalf);const o=Math.max(1,Math.min(ce,Math.floor(Number(n.cascades))||1));this.cascaded=o>1&&kt,this.cascadeCount=this.cascaded?o>2&&He(o)?o:2:1,n.skipUnlit&&Pt(),this.cascadeLights=[],this.shadowKernel="pcf";const c=a.timeOfDay??"golden";this.hours=typeof c=="number"?c:this.timePresets[c]??this.timePresets.golden??be.golden,this.skyGain=a.skyGain??.38,this.skyRadius=a.skyRadius??4e3,this.sunIntensity=a.sunIntensity??3.9,this.moonIntensity=a.moonIntensity??.3,this.moonScatter=Math.max(0,+a.moonScatter||0),this.moonColor=new x(...a.moonColor||[.62,.72,1]),this.fogDensity=a.fogDensity??[3e-4,15e-5],this.flareSpec=a.flare===!1?null:a.flare||Wt,this.twilightKey=a.twilightKey?{...$t,...a.twilightKey===!0?{}:a.twilightKey}:null,this.twilightKeyAmount=0,this.cloudStyle=a.cloudStyle==="lit"||a.cloudStyle==="cumulus"?a.cloudStyle:"classic",this.cloudMap=a.cloudMap||null,this.streetShade=a.streetShade||0,this.lowSunEnv=a.lowSunEnv?{...Gt,...a.lowSunEnv===!0?{}:a.lowSunEnv}:null,this.nearHalf=n.near,this.farHalfSteps=Array.isArray(n.far)?n.far.slice():[n.far],this.shadowHalf=this.nearHalf,this.sunDir=new _(0,1,0),this.lightDir=new _(0,1,0);const l=a.moon||{azimuth:150,elevation:34};this.moonDir=new _,this.moonDir.set(Math.sin(l.azimuth*S)*Math.cos(l.elevation*S),Math.sin(l.elevation*S),-Math.cos(l.azimuth*S)*Math.cos(l.elevation*S)).normalize(),this.darkness=0,this.windowGlow=0,this.maxBuildingHeight=a.maxCasterHeight??200,this.version=0,this.fogMode="scene",this.camera=a.camera||null,this.sunColor=new x(1,1,1),this.scatterDir=this.moonScatter>0?new _(0,1,0):this.sunDir,this.scatterColor=this.moonScatter>0?new x(1,1,1):this.sunColor,this.fogParams={haze:2e-4,hazeK:1/700,hazeBase:0,mist:1e-4,mistK:1/40,sunScatter:0},this.look=_e(this.looks,10),this.cloudWind=new H(...a.cloudWind||[6.5,2.2]),this._frame=0,this._farHalf=this.farHalfSteps[0],this._farDirty=!0,this._lastT=0,this._clock=0,this._fastDepth=null,this._fastMaps=null,this._onChildAdded=null,this._pcss=null,this._noiseFrame=0,this.flareScale=1,(a.build??!i)&&this.build()}get maxCasterHeight(){return this.maxBuildingHeight}set maxCasterHeight(e){this.maxBuildingHeight=e}build(){const{scene:e,renderer:t}=this,s=this.shadowOpts;this.cloudAtlas=xt(512);const i=this.cloudAtlas.texture;this.sky=De(new U,i),this.sky.scale.setScalar(this.skyRadius),this.sky.frustumCulled=!1,this.sky.renderOrder=-1,this.sky.name="sky",this.sky.material.uniforms.uStars.value=0,e.add(this.sky);const a=t?.capabilities?.maxTextureSize||4096;this.sun=new me(16777215,3),this.sun.name="sun",this.sun.castShadow=!0;const n=this.cascaded?Math.min(s.nearMapSize,a):Math.min(s.singleMapSize,a);if(this.cascaded||(this.nearHalf=s.single),this.sun.shadow.mapSize.set(n,n),this._setBox(this.sun,this.nearHalf),this.sun.shadow.radius=s.nearRadius,e.add(this.sun,this.sun.target),this.cascadeLights.length=0,this.cascadeLights.push(this.sun),t&&t.shadowMap&&(this.shadowCache=new ct(t,typeof s.cache=="object"?s.cache:{}),this.shadowCache.enabled=!!s.cache,this.shadowCache.add(this.sun)),this.cascaded){const c=this.cascadeCount,l=Math.min(s.farMapSize,a),h=Math.min(s.midMapSize,a);this.midHalfSteps=this._midHalfSteps(n,h,l);for(let u=1;u<c-1;u++){const d=u===1?"sunMid":"sunMid2",g=this[d]=this._cascadeLight(`${d}Cascade`,h,this.midHalfSteps[u-1][0],s.midRadius);e.add(g,g.target),this.cascadeLights.push(g)}this.sunFar=this._cascadeLight("sunFarCascade",l,this._farHalf,s.farRadius),e.add(this.sunFar,this.sunFar.target),this.cascadeLights.push(this.sunFar)}this.cascaded&&this._checkShadowOrder(),this.hemi=new st(12571903,4866102,.3),e.add(this.hemi),this.fog=new Q(12634320,42e-5),this.fogPost=new Q(8425632,0),e.fog=this.fogMode==="scene"?this.fog:this.fogPost,this.pmrem=t?new Oe(t):null,this.envScene=new ae,this.envSky=De(new U,i),this.envSky.scale.setScalar(500),this.envScene.add(this.envSky),this.clouds=t&&this.cloudStyle==="cumulus"?new Dt(t,i,this.cloudMap||{}):null,this._cloudAt={x:0,z:0,y:0,thr:1,sun:new _(0,1,0)};const o=new I(new re,new Ee({name:"PMREM.Background",side:Le,depthWrite:!1,depthTest:!1}));return o.frustumCulled=!1,this.envScene.add(o),this.skyCubeRT=new it(32,{type:at,generateMipmaps:!1,minFilter:F,magFilter:F}),this.skyCubeRT.texture.name="skyCube",this.cubeCam=new ot(.1,1e3,this.skyCubeRT),this.envScene.add(this.cubeCam),this.flareSpec&&t&&typeof document<"u"&&this._buildFlare(),s.kernel&&s.kernel!=="pcf"&&this.setShadowKernel(s.kernel),this.setTime(this.hours),this}get skyCube(){return this.skyCubeRT?this.skyCubeRT.texture:null}get fogColor(){return this.fogMode==="scene"?this.fog?this.fog.color:null:this.fogPost?this.fogPost.color:null}setFogMode(e){this.fogMode=e==="post"?"post":"scene",this.fogPost||(this.fogPost=new Q(8425632,0)),this.horizon&&this.fogPost.color.copy(this.horizon),this.scene&&(this.scene.fog=this.fogMode==="scene"?this.fog:this.fogPost)}setShadowKernel(e,t=this.scene){if(!ht.includes(e))return console.warn(`[Atmosphere] unknown shadow kernel '${e}' ('pcf' | 'fast' | 'pcss')`),0;e!=="pcf"&&!this._fastShadowsOk(e)&&(e="pcf"),this.shadowKernel=e,this.shadowCache&&(this.shadowCache.colour=e!=="fast");const s=this.scene;return e!=="pcf"?(this._syncFastShadows(),e==="pcss"&&this._syncPcss(),!this._onChildAdded&&s&&(this._onChildAdded=i=>{const a=this._foreignShadowLight(i.child);if(a===null){we(i.child,this.shadowKernel);return}console.warn(`[Atmosphere] ${this.shadowKernel} shadow kernel unavailable (another shadow-casting directional light '${a}' was added), using 'pcf'`),this.setShadowKernel("pcf")},s.addEventListener("childadded",this._onChildAdded))):this._onChildAdded&&(s.removeEventListener("childadded",this._onChildAdded),this._onChildAdded=null),we(t,e)}_fastShadowsOk(e="fast"){const t=this.renderer;let s="";if(!t)s="no renderer";else if(!this.sun)s="not built yet";else if(t.shadowMap.type!==pe)s="it replaces PCFShadowMap only";else if(!(e==="pcss"?ut():dt()))s="three.js shadow chunks changed";else if(e==="pcss"&&2*this.cascadeCount>=(t.capabilities?.maxTextures??16)-Me)s=`${2*this.cascadeCount} shadow texture units leave ${Me} or fewer of ${t.capabilities?.maxTextures??16} for materials`;else{const i=this._foreignShadowLight(this.scene);i!==null&&(s=`another shadow-casting directional light '${i}'`)}return s&&console.warn(`[Atmosphere] ${e} shadow kernel unavailable (${s}), using 'pcf'`),!s}_foreignShadowLight(e){let t=null;const s=this.cascadeLights;return e.traverse(i=>{t===null&&i.isDirectionalLight&&i.castShadow&&!s.includes(i)&&(t=i.name||"(unnamed)")}),t}_checkShadowOrder(){let e=null;return this.scene.traverse(t=>{e===null&&t.isDirectionalLight&&t.castShadow&&(e=t)}),e&&e!==this.sun&&console.warn(`[Atmosphere] shadow-casting directional light '${e.name||"(unnamed)"}' precedes the sun in the scene: the shadow cascades will not be used (add it after the Atmosphere or turn its castShadow off)`),e===this.sun}_syncFastShadows(){if(this.renderer.shadowMap.type!==pe)return;const e=this.cascadeLights;if(!this._fastDepth){const s=this.renderer.state?.buffers?.depth?.getReversed?.()===!0;this._fastDepth=e.map(i=>{const a=ft(s);return a.name=`${i.name}.shadowDepth`,a}),this._fastMaps=e.map(()=>null)}let t=0;for(let s=0;s<e.length;s++){const i=e[s];i.castShadow&&(mt(i,this._fastDepth[s]),this._fastMaps[t++]=this._fastDepth[s])}pt(this._fastMaps,t)}_syncPcss(){const e=this.shadowOpts,t=this.cascadeLights,s=this._pcss||(this._pcss=t.map(()=>new Pe)),i=Math.tan(Math.max(0,e.lightSize)*S),a=e.maxPenumbra*(2*this.sun.userData.half/this.sun.shadow.mapSize.x),n=e.temporalNoise?this._noiseFrame:0;let o=0;for(let c=0;c<t.length;c++){const l=t[c];if(!l.castShadow)continue;const h=l.shadow.camera,u=2*l.userData.half/l.shadow.mapSize.x,d=h.far-h.near;s[o++].set(d*i/u,.5*Math.min(e.maxPenumbra,a/u),8*u/d,n)}vt(s,o)}shadowCascadeInfo(e={count:0,lights:[],cameras:[],matrices:[],halfSizes:[],maps:[],depthTextures:[],packed:!0}){const t=this.cascadeLights,s=e.lights,i=e.cameras,a=e.matrices,n=e.halfSizes,o=e.maps||(e.maps=[]),c=e.depthTextures;let l=0,h=!1;for(let u=0;u<t.length;u++){const d=t[u],g=d.shadow;if(!d.castShadow)continue;const f=g.map?g.map.texture:null,w=g.map&&g.map.depthTexture?g.map.depthTexture:null;s[l]=d,i[l]=g.camera,a[l]=g.matrix,n[l]=d.userData.half,o[l]=f,c[l]=w||f,w||(h=!0),l++}return s.length=i.length=a.length=n.length=o.length=c.length=l,e.count=l,e.packed=h,e}_cascadeLight(e,t,s,i){const a=new me(0,0);return a.name=e,a.castShadow=!0,a.shadow.mapSize.set(t,t),this._setBox(a,s),a.shadow.radius=i,a.shadow.autoUpdate=!1,a.shadow.needsUpdate=!0,a}_midHalfSteps(e,t,s){const i=this.shadowOpts,a=this.cascadeCount,n=[],o=i.mid==null?null:Array.isArray(i.mid)?i.mid:[i.mid],c=2*this.nearHalf/e;for(let l=1;l<a-1;l++){const h=o?o[l-1]:null,u=l===1?null:n[l-2];n.push(this.farHalfSteps.map((d,g)=>{if(h!=null)return Array.isArray(h)?h[Math.min(g,h.length-1)]:h;const f=c*Math.pow(2*d/s/c,l/(a-1)),w=u?u[g]:this.nearHalf,y=u?i.farLead:i.lead,m=Math.max(1.25*w,w*(1-y)/Math.max(.05,1-i.farLead)+2);return Math.round(Math.min(Math.max(f*t/2,m),.8*d)/5)*5}))}return n}_setMidBoxes(e){const t=this.cascadeLights;for(let s=1;s<t.length-1;s++){const i=this.midHalfSteps[s-1],a=i[Math.min(e,i.length-1)];t[s].userData.half!==a&&this._setBox(t[s],a)}}_setBox(e,t){const s=e.shadow.camera;Object.assign(s,{left:-t,right:t,top:t,bottom:-t,near:1,far:2500}),s.updateProjectionMatrix(),e.userData.half=t;const i=2*t/e.shadow.mapSize.x;e.shadow.normalBias=i*1.4,e.shadow.bias=-3e-5}_buildFlare(){const e=Ct();this._flareTex=e,this.flare=new V,this.flare.frustumCulled=!1,this.flareEls=this.flareSpec.map(([t,s,i,a,n])=>{const o=new le(typeof t=="string"?e[t]:t,s,i,new x(a[0]*n,a[1]*n,a[2]*n));return o.baseSize=s,o.base=new x(a[0]*n,a[1]*n,a[2]*n),this.flare.addElement(o),o}),this.flareScene=new ae,this.flareScene.name="flare",this.flareScene.add(this.flare),this.flare.visible=!1}renderFlare(e,t){if(!this.flare||!this.flare.visible)return;const s=e.autoClear;e.autoClear=!1,e.setRenderTarget(null),e.render(this.flareScene,t),e.autoClear=s}setFlareScale(e){this.flareScale=L(e/1300,.3,3);for(const t of this.flareEls||[])t.size=t.baseSize*this.flareScale}setTimeOfDay(e){const t=typeof e=="number"?e:this.timePresets[e];return Number.isFinite(t)&&this.setTime(t),this}get timeOfDay(){return this.hours}setTime(e,t={}){this.hours=(e%24+24)%24;const{el:s,az:i}=Rt(this.hours,this.sunModel);this.sunEl=s;const a=s/S,n=new _(Math.sin(i)*Math.cos(s),Math.sin(s),-Math.cos(i)*Math.cos(s)).normalize();this.sunDir.copy(n),this.darkness=A(6*S,-9*S,s),this.windowGlow=L(Math.pow(A(14*S,-6*S,s),1.5),.02,1);const o=this.look=_e(this.looks,a),c=A(-2*S,3*S,s),l=Bt(s);this.sunColor.copy(l.color);const h=this.moonColor;this.lightDir.copy(c>.02?n:this.moonDir),this.sun.color.copy(c>.02?l.color:h),this.sun.intensity=c>.02?this.sunIntensity*c*Math.pow(l.trans,.8)*o.sun:this.moonIntensity;const u=this.twilightKey;if(this.twilightKeyAmount=0,u){const M=A(u.fadeOut*S,u.fadeIn*S,s)*(1-A(u.fadeIn*S,u.fadeIn*S+6*S,s)),p=u.intensity*M,P=u.soft>0&&c>.02,E=p>this.sun.intensity&&p>.001;if(E||P&&s<u.elevation*S){const T=Math.max(s,u.elevation*S);this.lightDir.set(Math.sin(i)*Math.cos(T),Math.sin(T),-Math.cos(i)*Math.cos(T)).normalize();const z=P?A(.12,.65,p/Math.max(p+this.sun.intensity,1e-6)):1;this.sun.color.lerp(jt.setRGB(u.color[0],u.color[1],u.color[2]),z),E&&(this.sun.intensity=p),this.twilightKeyAmount=M*z}if(u.soft>0)for(const T of this.cascadeLights)T.shadow.intensity=1-u.soft*this.twilightKeyAmount}const d=this.moonScatter>0&&!(c>.02);this.moonScatter>0&&(this.scatterDir.copy(d?this.moonDir:n),this.scatterColor.copy(d?h:l.color)),this._farDirty=!0;const g=this.sunColor.clone().multiplyScalar(o.aur*c);for(const M of[this.sky,this.envSky]){const p=M.material.uniforms;p.turbidity.value=o.turb,p.rayleigh.value=o.ray,p.mieCoefficient.value=o.mie,p.mieDirectionalG.value=o.g,p.sunPosition.value.copy(n),p.skyGain.value=this.skyGain,p.uGlowCol.value.copy(g),p.uTwilight.value=o.tw,p.uNight.value=o.night,p.uAfterglow.value=o.glowA,p.uCover.value=o.cover,p.uCirrus.value=o.cirrus,p.uCloudOpacity.value=o.cop,p.uCloudSun.value.setRGB(o.cs[0],o.cs[1],o.cs[2]),p.uCloudAmb.value.setRGB(o.ca[0],o.ca[1],o.ca[2]),p.uMoonDir.value.copy(this.moonDir),p.uHorizonTint.value.setRGB(.8,.93,1.15).lerp(Ae,o.tw),p.uCloudStyle.value=this.cloudStyle==="cumulus"?2:this.cloudStyle==="lit"?1:0}this.clouds&&!t.table&&(this.clouds.sync(this._cloudNow()),this.clouds.apply(this.sky.material.uniforms,this._cloudAt),this.clouds.apply(this.envSky.material.uniforms,this._cloudAt,!0));const f=this.lowSunEnv,w=f?A(f.below,2,a)*A(-8,-1,a):0,y=this.envSky.material.uniforms;y.uEnvWarm.value=f?f.warm*w:0,y.uEnvWarmCol.value.copy(this.sunColor).multiplyScalar(.5),this.sky.material.uniforms.uStars.value=o.night,this.envSky.material.uniforms.uStars.value=0,this.pmrem&&t.env!==!1&&(this.envRT&&this.envRT.dispose(),y.uStreetShade.value=this._shade(),this.envRT=this.pmrem.fromScene(this.envScene,0,.1,1e3),y.uStreetShade.value=0,this.scene.environment=this.envRT.texture,this.scene.environmentIntensity=f?o.env+(Math.max(o.env,f.intensity)-o.env)*w:o.env);const m=this.envSky.material.uniforms,v=m.uEnvWarm.value;m.uDisc.value=0,m.uClouds.value=0,m.uEnvWarm.value=0,this.renderer&&!t.table&&this.cubeCam.update(this.renderer,this.envScene);const b=t.horizon?t.horizon:t.table?this.horizon:t.async&&this._horTable?this._horizonAt(this.hours):this.sampleHorizon();m.uDisc.value=1,m.uClouds.value=1,m.uEnvWarm.value=v,this._applyHorizon(b),this.fog.density=this.fogDensity[0]+this.fogDensity[1]*this.darkness;const C=this.fogParams;C.haze=o.haze,C.mist=o.mist,C.sunScatter=d?this.moonScatter:.05*c*(1-A(25*S,45*S,s)),u&&!d&&(C.sunScatter=Math.max(C.sunScatter,u.scatter*this.twilightKeyAmount));const D=new x(.42,.37,.31).lerp(this.sunColor,.45*c);this.hemi.groundColor.copy(D).lerp(new x(.55,.36,.2),this.darkness*.8),this.hemi.intensity=o.hemi,this.flareEls&&this.flareEls.forEach((M,p)=>M.color.copy(M.base).multiply(p===0?this.sunColor:Ae)),this.version++}_applyHorizon(e){this.horizon=e;const t=(this.renderer&&this.renderer.toneMappingExposure)??1,s=this.renderer&&this.renderer.toneMapping===nt?new x(L(e.r*t,0,1),L(e.g*t,0,1),L(e.b*t,0,1)):Ft(e,t);this.fog.color.copy(s),this.fogPost.color.copy(e);const i=e.clone().multiplyScalar(1/Math.max(.03,Math.max(e.r,e.g,e.b)));this.hemi.color.copy(i).lerp(new x(.5,.66,1),.5+.3*this.darkness);const a=this._shade();if(a){const n=this.hemi.color,o=.2126*n.r+.7152*n.g+.0722*n.b;n.lerp(new x(o*1.05,o,o*.92),a)}}_shade(){return this.streetShade*A(-2,12,this.sunEl/S)}horizonTable(e=.25,{later:t=!1}={}){const s=this.renderer;if(!s||this._horTable)return;const i=this.hours,a=this.horizon,n=Math.round(24/e),o=16,c=this.envSky.material.uniforms,l=s.getRenderTarget(),h=new oe(o*8,o*n,{type:ve,depthBuffer:!1}),u=new ge(60,1,.1,1e3);h.scissorTest=!0;for(let m=0;m<n;m++){this.setTime(m*e,{env:!1,table:!0});const v=c.uEnvWarm.value;c.uDisc.value=0,c.uClouds.value=0,c.uEnvWarm.value=0;for(let b=0;b<8;b++){const C=b/8*Math.PI*2;u.lookAt(Math.cos(C),-.02,Math.sin(C)),h.viewport.set(b*o,m*o,o,o),h.scissor.copy(h.viewport),s.setRenderTarget(h),s.render(this.envScene,u)}c.uDisc.value=1,c.uClouds.value=1,c.uEnvWarm.value=v}const d=new Float32Array(o*8*o*n*4),g=o*8*o*4,f=()=>{const m=[];for(let v=0;v<n;v++){let b=0,C=0,D=0,M=0;for(let p=v*g;p<(v+1)*g;p+=4)isFinite(d[p])&&isFinite(d[p+1])&&isFinite(d[p+2])&&(b+=d[p],C+=d[p+1],D+=d[p+2],M++);m.push(M?new x(b/M,C/M,D/M):new x(.6,.65,.7))}this._horTable={step:e,table:m}},w=s.getContext(),y=t?wt(w,o*8,o*n,w.RGBA,w.FLOAT,d).then(f):void 0;return t||s.readRenderTargetPixels(h,0,0,o*8,o*n,d),s.setRenderTarget(l),h.dispose(),t||f(),this.setTime(i,{horizon:a}),y}_horizonAt(e){const{step:t,table:s}=this._horTable,i=e/t,a=Math.floor(i)%s.length;return s[a].clone().lerp(s[(a+1)%s.length],i-Math.floor(i))}sampleHorizon(){const e=this.renderer,t=new x(.6,.65,.7);if(!e)return t;try{const i=new oe(16,16,{type:ve,depthBuffer:!1}),a=new ge(60,1,.1,1e3),n=new Float32Array(256*4),o=e.getRenderTarget();let c=0,l=0,h=0,u=0;for(let d=0;d<8;d++){const g=d/8*Math.PI*2;a.position.set(0,0,0),a.lookAt(Math.cos(g),-.02,Math.sin(g)),e.setRenderTarget(i),e.render(this.envScene,a),e.readRenderTargetPixels(i,0,0,16,16,n);for(let f=0;f<256;f++){const w=n[f*4],y=n[f*4+1],m=n[f*4+2];isFinite(w)&&isFinite(y)&&isFinite(m)&&(c+=w,l+=y,h+=m,u++)}}e.setRenderTarget(o),i.dispose(),u&&t.setRGB(c/u,l/u,h/u)}catch(s){console.warn("[World] horizon sampling failed",s)}return t}_cloudNow(){const e=this.sky.material.uniforms,t=e.uCloudScale.value,s=this._cloudAt,i=this.sky.position;return s.x=i.x+e.uCloudOffset.value.x/t,s.z=i.z+e.uCloudOffset.value.y/t,s.y=i.y,s.thr=1-e.uCover.value,s.sun.copy(e.sunPosition.value).normalize(),s}setClouds({base:e,deep:t,tile:s}={}){for(const a of[this.sky,this.envSky]){const n=a.material.uniforms;e&&(n.uCloudH.value=e),s&&(n.uCloudScale.value=1/s)}const i=this.clouds;i&&(e&&(i.base=e),t&&(i.deep=t),s&&(i.scale=1/s),i.ready=!1)}cloudDensityToward(e,t){if(!this.cloudAtlas||t.y<=.01)return 0;const s=this.sky.material.uniforms,i=Math.max(s.uCloudH.value-e.y,60)/Math.max(t.y,.012),a=s.uCloudScale.value,n=s.uCloudOffset.value,o=(e.x+t.x*i)*a+n.x,c=(e.z+t.z*i)*a+n.y,l=Se(this.cloudAtlas,o,c)*.65+Se(this.cloudAtlas,o*2.9+.37,c*2.9+.71)*.35,h=1-s.uCover.value+(this.cloudStyle==="cumulus"?.03:0);return A(h,h+.2,l)*s.uCloudOpacity.value*A(0,.05,t.y)}update(e,t){if(!e)return;let s;Number.isFinite(t)?(t=Math.min(.1,Math.max(0,t)),this._clock+=t,s=this._clock*1e3):(s=performance.now(),t=this._lastT?Math.min(.1,(s-this._lastT)/1e3):0,this._lastT=s),this.sky.position.copy(e);const i=this.sky.material.uniforms;if(i.uTime.value=s/1e3%3600,i.uCloudOffset.value.addScaledVector(this.cloudWind,t*i.uCloudScale.value),this.clouds){const l=this._cloudNow();this.clouds.update(l,t),this.clouds.apply(i,l)}let a=0,n=0;if(this.camera){this.camera.getWorldDirection(W);const l=Math.hypot(W.x,W.z);l>.001&&(a=W.x/l,n=W.z/l)}const o=this.shadowOpts,c=this.nearHalf;if(this._fitCascade(this.sun,e.x+a*c*o.lead,e.y,e.z+n*c*o.lead,c),this._frame++,this.sunFar){const l=this.farHalfSteps;let h=l.indexOf(this._farHalf);const u=o.farUp,d=o.farDown;h<l.length-1&&e.y>u[h]?h++:h>0&&e.y<d[h-1]&&h--,l[h]!==this._farHalf&&(this._farHalf=l[h],this._setBox(this.sunFar,this._farHalf),this._setMidBoxes(h),this._farDirty=!0);const g=this.cascadeLights,f=g.length,w=this._frame,y=this._farDirty,m=Math.min(e.y,o.farMaxY),v=o.farLead,b=Math.max(1,o.farInterval|0||2);let C=e.y,D=this.nearHalf,M=o.lead;for(let p=1;p<f;p++){const P=g[p],E=P.userData.half,T=E*v;let z=m;p<f-1&&(z=Math.max(m,C-Math.max(0,E*(1-v)-D*(1-M))),C=z,D=E,M=v);const q=e.x+a*T,K=e.z+n*T;let R=y||(f===2?w%b===0:p===1?(w&1)===1:f===3?(w&1)===0:(w&3)===(p===2?0:2));(!R&&(f>2||b>2)?P.target.position.distanceToSquared(Kt.set(q,z,K)):0)>((f>2?.3:.1)*E)**2&&(R=!0),R&&(this._fitCascade(P,q,z,K,E),P.shadow.needsUpdate=!0)}this._farDirty=!1}this.shadowKernel!=="pcf"&&(this._syncFastShadows(),this.shadowKernel==="pcss"&&(o.temporalNoise&&t>0&&(this._noiseFrame=this._noiseFrame+1&63),this._syncPcss())),this._updateFlare(e)}_fitCascade(e,t,s,i,a){const n=this.shadowCache&&this.shadowCache.has(e)?this.shadowCache:null,o=n?n.direction(e,this.lightDir):this.lightDir,c=2*a/e.shadow.mapSize.x,l=gt(o,Vt,Te,ze),h=Te,u=ze;let d=t*h.x+s*h.y+i*h.z,g=t*u.x+s*u.y+i*u.z,f=t*l.x+s*l.y+i*l.z;d=Math.round(d/c)*c,g=Math.round(g/c)*c,n&&(f=n.place(e,d,g,f,a));const w=qt.set(0,0,0).addScaledVector(h,d).addScaledVector(u,g).addScaledVector(l,f),y=Math.max(.05,Math.asin(L(o.y,-1,1))),m=L(this.maxBuildingHeight/Math.tan(y)+200,400,2200);e.target.position.copy(w),e.position.copy(w).addScaledVector(o,m);const v=e.shadow.camera,b=m+500+a;Math.abs(v.far-b)>50&&(v.far=b,v.updateProjectionMatrix()),e.target.updateMatrixWorld(),e.updateMatrixWorld()}_updateFlare(e){if(!this.flare)return;const t=A(-.8*S,1.5*S,this.sunEl);if(t<=.001){this.flare.visible=!1;return}this.flare.visible=!0,this.flare.position.copy(e).addScaledVector(this.sunDir,5e3),this.flare.updateMatrixWorld();const s=t*(1-.92*this.cloudDensityToward(e,this.sunDir)),i=this.flareEls;for(let a=0;a<i.length;a++){const n=i[a];n.color.copy(n.base).multiplyScalar(s),a===0&&n.color.multiply(this.sunColor)}}dispose(){const e=this.scene;for(const t of[this.sky,this.hemi])t&&e&&e.remove(t);for(const t of this.cascadeLights)e&&e.remove(t,t.target);e&&(e.fog===this.fog||e.fog===this.fogPost)&&(e.fog=null),e&&this._onChildAdded&&(e.removeEventListener("childadded",this._onChildAdded),this._onChildAdded=null),e&&this.envRT&&e.environment===this.envRT.texture&&(e.environment=null);for(const t of[this.sky,this.envSky])t&&t.material.dispose();for(const t of this.cascadeLights)t.dispose();if(this.shadowCache&&this.shadowCache.dispose(),this.envRT&&this.envRT.dispose(),this.skyCubeRT&&this.skyCubeRT.dispose(),this.pmrem&&this.pmrem.dispose(),this.clouds&&this.clouds.dispose(),this.cloudAtlas&&this.cloudAtlas.texture.dispose(),this._flareTex)for(const t of Object.values(this._flareTex))t.dispose()}}const Vt=new _,Te=new _,ze=new _,qt=new _,W=new _,Kt=new _,Ae=new x(1,1,1),jt=new x;export{is as A,Ht as D,ce as M,Et as S,be as T,Wt as a,Gt as b,Be as c,$t as d,Lt as e,Pt as f,ts as g,Ct as h,He as i,ss as j,Rt as k,xt as m,Se as s};
