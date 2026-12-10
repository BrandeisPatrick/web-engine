import{S as ee,P as Ae}from"./three.module-Dt1S_jJM.js";import{i as X,v as Ee,B as Le,bD as Pe,k as Re,V as b,j as ke,di as re,eQ as Y,by as Fe,l as $,C as x,ct as He,a as Me,U as te,z as Ne,dG as Oe,dH as le,cX as Ie,n as $e,ad as Be,I as ie,L as We,J as Ge,cB as Ue,S as Ve,d2 as ce,dr as Ke,dh as Z,eY as he,bB as je,H as Xe,cN as qe,av as ue,N as Ye,b as Ze,aH as Je,P as Qe}from"./three.core-BG5Iv3B7.js";import{c as E,s as L}from"./noise-g5kHFeMn.js";import{S as et,a as tt,b as de,i as it,c as st,d as at,e as ot,s as nt,f as rt,l as lt}from"./ShadowCache-BhFuLBsv.js";class B extends X{constructor(){const t=B.SkyShader,e=new Ee({name:t.name,uniforms:Pe.clone(t.uniforms),vertexShader:t.vertexShader,fragmentShader:t.fragmentShader,side:Le,depthWrite:!1});super(new Re(1,1,1),e),this.isSky=!0}}B.SkyShader={name:"SkyShader",uniforms:{turbidity:{value:2},rayleigh:{value:1},mieCoefficient:{value:.005},mieDirectionalG:{value:.8},sunPosition:{value:new b},up:{value:new b(0,1,0)}},vertexShader:`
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

		}`};class W extends X{constructor(){super(W.Geometry,new ke({opacity:0,transparent:!0})),this.isLensflare=!0,this.type="Lensflare",this.frustumCulled=!1,this.renderOrder=1/0;const t=new b,e=new b,i=new re(16,16),s=new re(16,16);let a=te;const o=W.Geometry,r=new Y({uniforms:{scale:{value:null},screenPosition:{value:null}},vertexShader:`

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

				}`,depthTest:!0,depthWrite:!1,transparent:!1}),c=new Y({uniforms:{map:{value:i},scale:{value:null},screenPosition:{value:null}},vertexShader:`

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

				}`,depthTest:!1,depthWrite:!1,transparent:!1}),l=new X(o,r),h=[],u=ae.Shader,d=new Y({name:u.name,uniforms:{map:{value:null},occlusionMap:{value:s},color:{value:new x(16777215)},scale:{value:new $},screenPosition:{value:new b}},vertexShader:u.vertexShader,fragmentShader:u.fragmentShader,blending:Fe,transparent:!0,depthWrite:!1}),p=new X(o,d);this.addElement=function(f){h.push(f)};const m=new $,w=new $,v=new He,g=new Me;this.onBeforeRender=function(f,C,M){f.getCurrentViewport(g);const _=f.getRenderTarget(),D=_!==null?_.texture.type:te;a!==D&&(i.dispose(),s.dispose(),i.type=s.type=D,a=D);const z=g.w/g.z,T=g.z/2,y=g.w/2;let A=16/g.w;if(m.set(A*z,A),v.min.set(g.x,g.y),v.max.set(g.x+(g.z-16),g.y+(g.w-16)),e.setFromMatrixPosition(this.matrixWorld),e.applyMatrix4(M.matrixWorldInverse),!(e.z>0)&&(t.copy(e).applyMatrix4(M.projectionMatrix),w.x=g.x+t.x*T+T-8,w.y=g.y+t.y*y+y-8,v.containsPoint(w))){f.copyFramebufferToTexture(i,w);let P=r.uniforms;P.scale.value=m,P.screenPosition.value=t,f.renderBufferDirect(M,null,o,r,l,null),f.copyFramebufferToTexture(s,w),P=c.uniforms,P.scale.value=m,P.screenPosition.value=t,f.renderBufferDirect(M,null,o,c,l,null);const G=-t.x*2,U=-t.y*2;for(let k=0,ne=h.length;k<ne;k++){const H=h[k],N=d.uniforms;N.color.value.copy(H.color),N.map.value=H.texture,N.screenPosition.value.x=t.x+G*H.distance,N.screenPosition.value.y=t.y+U*H.distance,A=H.size/g.w;const ze=g.w/g.z;N.scale.value.set(A*ze,A),d.uniformsNeedUpdate=!0,f.renderBufferDirect(M,null,o,d,p,null)}}},this.dispose=function(){r.dispose(),c.dispose(),d.dispose(),i.dispose(),s.dispose();for(let f=0,C=h.length;f<C;f++)h[f].texture.dispose()}}}class ae{constructor(t,e=1,i=0,s=new x(16777215)){this.texture=t,this.size=e,this.distance=i,this.color=s}}ae.Shader={name:"LensflareElementShader",uniforms:{map:{value:null},occlusionMap:{value:null},color:{value:null},scale:{value:null},screenPosition:{value:null}},vertexShader:`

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

		}`};W.Geometry=(function(){const n=new Ne,t=new Float32Array([-1,-1,0,0,0,1,-1,0,1,0,1,1,0,1,1,-1,1,0,0,1]),e=new Oe(t,5);return n.setIndex([0,1,2,0,2,3]),n.setAttribute("position",new le(e,3,0,!1)),n.setAttribute("uv",new le(e,2,3,!1)),n})();function ct(n){let t=n>>>0;return()=>{t=t+1831565813>>>0;let e=t;return e=Math.imul(e^e>>>15,e|1),e^=e+Math.imul(e^e>>>7,e|61),((e^e>>>14)>>>0)/4294967296}}function ht(n){const t=ct(n),e=new Uint8Array(256);for(let s=0;s<256;s++)e[s]=s;for(let s=255;s>0;s--){const a=Math.floor(t()*(s+1)),o=e[s];e[s]=e[a],e[a]=o}const i=new Uint8Array(512);for(let s=0;s<512;s++)i[s]=e[s&255];return i}const V=[1,-1,1,-1,1,-1,0,0],K=[1,1,-1,-1,0,0,1,-1],fe=n=>n*n*n*(n*(n*6-15)+10);function ut(n,t,e,i){const s=Math.floor(n),a=Math.floor(t),o=n-s,r=t-a,c=(s%e+e)%e,l=(a%e+e)%e,h=(c+1)%e,u=(l+1)%e,d=i[i[c]+l]&7,p=i[i[h]+l]&7,m=i[i[c]+u]&7,w=i[i[h]+u]&7,v=V[d]*o+K[d]*r,g=V[p]*(o-1)+K[p]*r,f=V[m]*o+K[m]*(r-1),C=V[w]*(o-1)+K[w]*(r-1),M=fe(o),_=fe(r),D=v+(g-v)*M,z=f+(C-f)*M;return(D+(z-D)*_)*.7071}function J(n,t,e,i,s,a,o,r=!1){const c=ht(i),l=new Float32Array(n*n);let h=1/0,u=-1/0;for(let m=0;m<n;m++)for(let w=0;w<n;w++){let v=t,g=1,f=0;const C=w/n,M=m/n;for(let _=0;_<e;_++){let D=ut(C*v,M*v,v,c);s&&(D=.6*D+.4*(.5-Math.abs(D))),f+=D*g,v*=2,g*=.52}l[m*n+w]=f,f<h&&(h=f),f>u&&(u=f)}const d=n*n;if(r){const m=Float32Array.from(l).sort(),w=new Float32Array(256);for(let v=0;v<256;v++)w[v]=m[Math.min(d-1,Math.floor((v+1)/256*d))];for(let v=0;v<d;v++){const g=l[v];let f=0,C=255;for(;f<C;){const M=f+C>>1;w[M]<g?f=M+1:C=M}a[v*4+o]=f}return}const p=255/(u-h||1);for(let m=0;m<d;m++)a[m*4+o]=Math.round((l[m]-h)*p)}function dt(n=512){const t=new Uint8Array(n*n*4);J(n,4,6,1337,!0,t,0,!0),J(n,3,5,4242,!1,t,1,!0),J(n,16,3,99,!1,t,2);for(let i=0;i<n*n;i++)t[i*4+3]=255;const e=new Ie(t,n,n,$e,te);return e.wrapS=e.wrapT=Be,e.magFilter=ie,e.minFilter=We,e.generateMipmaps=!0,e.anisotropy=4,e.colorSpace=Ge,e.needsUpdate=!0,e.name="cloudNoise",{texture:e,data:t,size:n}}function me(n,t,e,i=0){const s=n.size,a=n.data,o=(t-Math.floor(t))*s-.5,r=(e-Math.floor(e))*s-.5,c=Math.floor(o),l=Math.floor(r),h=o-c,u=r-l,d=v=>(v%s+s)%s,p=(v,g)=>a[(d(g)*s+d(v))*4+i]/255,m=p(c,l)+(p(c+1,l)-p(c,l))*h,w=p(c,l+1)+(p(c+1,l+1)-p(c,l+1))*h;return m+(w-m)*u}function j(n,t){const e=document.createElement("canvas");e.width=e.height=n;const i=e.getContext("2d");t(i,n);const s=new Ue(e);return s.colorSpace=Ve,s}function ft(){const n=j(256,(s,a)=>{const o=a/2;let r=s.createRadialGradient(o,o,0,o,o,o);r.addColorStop(0,"rgba(255,255,255,1)"),r.addColorStop(.06,"rgba(255,250,235,0.85)"),r.addColorStop(.2,"rgba(255,225,180,0.25)"),r.addColorStop(.55,"rgba(255,200,150,0.05)"),r.addColorStop(1,"rgba(255,190,140,0)"),s.fillStyle=r,s.fillRect(0,0,a,a),s.globalCompositeOperation="lighter";for(let c=0;c<6;c++){s.save(),s.translate(o,o),s.rotate(c/6*Math.PI+.26);const l=s.createLinearGradient(-o,0,o,0);l.addColorStop(0,"rgba(255,240,220,0)"),l.addColorStop(.5,"rgba(255,240,220,0.18)"),l.addColorStop(1,"rgba(255,240,220,0)"),s.fillStyle=l,s.fillRect(-o,-.8,a,1.6),s.restore()}}),t=j(128,(s,a)=>{const o=a/2,r=a*.44;s.beginPath();for(let l=0;l<6;l++){const h=l/6*Math.PI*2+Math.PI/6;s[l?"lineTo":"moveTo"](o+Math.cos(h)*r,o+Math.sin(h)*r)}s.closePath();const c=s.createRadialGradient(o,o,0,o,o,r);c.addColorStop(0,"rgba(255,255,255,0.35)"),c.addColorStop(.8,"rgba(255,255,255,0.55)"),c.addColorStop(1,"rgba(255,255,255,0.8)"),s.fillStyle=c,s.filter="blur(1.5px)",s.fill()}),e=j(256,(s,a)=>{const o=a/2,r=s.createRadialGradient(o,o,a*.36,o,o,a*.48);r.addColorStop(0,"rgba(255,255,255,0)"),r.addColorStop(.35,"rgba(255,120,80,0.35)"),r.addColorStop(.55,"rgba(160,255,170,0.35)"),r.addColorStop(.75,"rgba(120,150,255,0.35)"),r.addColorStop(1,"rgba(255,255,255,0)"),s.fillStyle=r,s.fillRect(0,0,a,a)}),i=j(64,(s,a)=>{const o=a/2,r=s.createRadialGradient(o,o,0,o,o,o);r.addColorStop(0,"rgba(255,255,255,0.9)"),r.addColorStop(.5,"rgba(255,255,255,0.35)"),r.addColorStop(1,"rgba(255,255,255,0)"),s.fillStyle=r,s.fillRect(0,0,a,a)});return{glow:n,hex:t,ring:e,dot:i}}const oe=4,R="directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;";let F=null,q=0,Q="";function mt(){const n=R.replace(/\[ i \]/g,"[ 0 ]"),t=R.replace(/\[ i \]/g,"[ 1 ]").replace(/directionalLightShadow\./g,"rcFarS.");return`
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
			${n}
		}
		#elif ( UNROLLED_LOOP_INDEX == 1 )
		if ( dot( directLight.color, vec3( 1.0 ) ) > 0.0 ) {
			DirectionalLightShadow rcFarS = directionalLightShadows[ 1 ];
			${t}
		}
		#else
		${R}
		#endif`}const pt=n=>`dot( directionalLights[ ${n} ].color, vec3( 1.0 ) ) <= 0.0 && dot( directionalLights[ ${n} ].direction, directionalLight.direction ) > 0.9999`;function be(n){const t=n===0?"directionalLightShadow":`rcL${n}`;return`getShadow( directionalShadowMap[ ${n} ], ${t}.shadowMapSize, ${t}.shadowIntensity, ${t}.shadowBias, ${t}.shadowRadius, vDirectionalShadowCoord[ ${n} ] )`}function _e(n,t,e,i){i(`DirectionalLightShadow rcL${n} = directionalLightShadows[ ${n} ];`,e),i(`vec3 rc${n} = vDirectionalShadowCoord[ ${n} ].xyz / vDirectionalShadowCoord[ ${n} ].w;`,e),i(`vec2 rcE${n} = abs( rc${n}.xy - 0.5 );`,e),i(`bool rcF${n} = rcN == ${n+1};`,e),i(`float rcW${n} = rcF${n} ? 0.0 : ( rc${n}.z > 1.0 ) ? 1.0 : smoothstep( 0.39, 0.47, max( rcE${n}.x, rcE${n}.y ) );`,e),i(`float rcS${n} = 1.0, rcR${n} = 1.0;`,e),i(`if ( rcW${n} < 1.0 ) rcS${n} = ${be(n)};`,e),i(`if ( rcF${n} ) rcS${n} = mix( rcS${n}, 1.0, smoothstep( 0.43, 0.495, max( rcE${n}.x, rcE${n}.y ) ) );`,e),n+1<t&&(i(`#if NUM_DIR_LIGHT_SHADOWS > ${n+1}`,e),i(`else if ( rcW${n} > 0.0 ) {`,e),_e(n+1,t,e+1,i),i("}",e),i("#endif",e)),i(`rcR${n-1} = mix( rcS${n}, rcR${n}, rcW${n} );`,e)}function vt(n){const t=R.replace(/\[ i \]/g,"[ 0 ]"),e=[""],i=(s,a)=>e.push("		"+"	".repeat(a)+s);i("#if ( UNROLLED_LOOP_INDEX == 0 ) && ( NUM_DIR_LIGHT_SHADOWS > 1 )",0),i("{",0),i("int rcN = 1;",1);for(let s=1;s<n;s++)s>1&&i(`#if NUM_DIR_LIGHT_SHADOWS > ${s}`,s),i(`if ( ${pt(s)} ) {`,s),i(`rcN = ${s+1};`,s+1);for(let s=n-1;s>=1;s--)i("}",s),s>1&&i("#endif",s);return i("if ( rcN > 1 ) {",1),i("float rcS = 1.0;",2),i("if ( receiveShadow ) {",2),i("vec3 rc0 = vDirectionalShadowCoord[ 0 ].xyz / vDirectionalShadowCoord[ 0 ].w;",3),i("vec2 rcE0 = abs( rc0.xy - 0.5 );",3),i("float rcW0 = ( rc0.z > 1.0 ) ? 1.0 : smoothstep( 0.39, 0.47, max( rcE0.x, rcE0.y ) );",3),i("float rcS0 = 1.0, rcR0 = 1.0;",3),i(`if ( rcW0 < 1.0 ) rcS0 = ${be(0)};`,3),i("if ( rcW0 > 0.0 ) {",3),_e(1,n,4,i),i("}",3),i("rcS = mix( rcS0, rcR0, rcW0 );",3),i("}",2),i("directLight.color *= rcS;",2),i("} else {",1),i(t,2),i("}",1),i("}",0),i("#elif ( UNROLLED_LOOP_INDEX > 0 )",0),i("if ( dot( directLight.color, vec3( 1.0 ) ) > 0.0 ) {",0),i(R,1),i("}",0),i("#else",0),i(R,0),i("#endif",0),e.join(`
`)}function gt(n=2){const t=Math.max(2,Math.min(oe,Math.round(n)||2));return t===2?mt():vt(t)}function It(){return F===!0?q:0}function De(n=2){const t=Math.max(2,Math.min(oe,Math.round(n)||2));if(F===!1)return!1;if(F===!0&&t<=q)return!0;const e=ee,i=gt(t);if(F===null){if(!e.lights_fragment_begin.includes(R))return console.warn("[render] shadow cascade patch: three.js chunk changed, using a single cascade"),F=!1,!1;e.lights_fragment_begin=e.lights_fragment_begin.replace(R,i)}else{if(!e.lights_fragment_begin.includes(Q))return console.warn(`[render] shadow cascade patch: lights_fragment_begin was replaced, keeping ${q} cascades`),!1;e.lights_fragment_begin=e.lights_fragment_begin.replace(Q,()=>i)}return F=!0,q=t,Q=i,!0}const pe="getDirectionalLightInfo( directionalLight, directLight );",se="RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );",wt=`if ( directLight.color != vec3( 0.0 ) ) { ${se} }`;let I=null;function yt(){if(I!==null)return I;const n=ee.lights_fragment_begin,t=n.indexOf(pe),e=t<0?-1:n.indexOf(se,t);return t<0||n.lastIndexOf(pe)!==t||e<0||n.slice(t,e).includes("#pragma unroll_loop_end")?(console.warn("[render] skip-unlit patch: three.js chunk changed, directional lights stay unguarded"),I=!1,!1):(ee.lights_fragment_begin=n.slice(0,e)+wt+n.slice(e+se.length),I=!0,!0)}function $t(){return I===!0}const S=Math.PI/180,ve=8,ge={dawn:7.25,morning:9.5,noon:13,afternoon:15.5,golden:17.55,sunset:18.45,dusk:18.95,night:22},St=De(),Te={rise:7.15,set:18.6,maxElevation:46,nightDepth:35,nightRate:13,azimuthStart:102,azimuthSpan:156};function xt(n,t=Te){const e=t.rise,i=t.set,s=t.maxElevation*S,a=(n-e)/(i-e);let o;a>=0&&a<=1?o=s*Math.sin(Math.PI*a):o=-Math.min(t.nightDepth*S,(a>1?n-i:e-n<0?e-n+24:e-n)*t.nightRate*S);const r=(t.azimuthStart+t.azimuthSpan*E(a,-.15,1.15))*S;return{el:o,az:r}}function Ct(n,t){let e=n.r*t/.6,i=n.g*t/.6,s=n.b*t/.6;const a=.59719*e+.35458*i+.04823*s,o=.076*e+.90834*i+.01566*s,r=.0284*e+.13383*i+.83777*s,c=d=>(d*(d+.0245786)-90537e-9)/(d*(.983729*d+.432951)+.238081),l=c(a),h=c(o),u=c(r);return new x(E(1.60475*l-.53108*h-.07367*u,0,1),E(-.10208*l+1.10813*h-.00605*u,0,1),E(-.00327*l-.07276*h+1.07602*u,0,1))}const Mt=[{el:-40,turb:2.4,ray:1.4,mie:.003,g:.78,tw:1,night:1,glowA:0,sun:1,env:.85,hemi:.2,haze:18e-5,mist:8e-5,cover:.36,cirrus:.22,cop:.8,cs:[.012,.014,.02],ca:[.032,.023,.019],aur:0},{el:-12,turb:2.4,ray:1.4,mie:.003,g:.78,tw:1,night:1,glowA:.05,sun:1,env:.85,hemi:.2,haze:18e-5,mist:8e-5,cover:.36,cirrus:.22,cop:.8,cs:[.014,.015,.022],ca:[.032,.024,.021],aur:0},{el:-6,turb:2.6,ray:1.6,mie:.003,g:.78,tw:1,night:.3,glowA:.55,sun:1,env:1.1,hemi:.26,haze:17e-5,mist:1e-4,cover:.34,cirrus:.26,cop:.8,cs:[.09,.045,.055],ca:[.026,.026,.038],aur:0},{el:-3,turb:3,ray:2,mie:.0035,g:.8,tw:1,night:0,glowA:1,sun:1,env:1.2,hemi:.28,haze:17e-5,mist:12e-5,cover:.33,cirrus:.3,cop:.85,cs:[.36,.13,.1],ca:[.04,.036,.052],aur:0},{el:0,turb:3.2,ray:2.3,mie:.004,g:.8,tw:.55,night:0,glowA:.9,sun:1,env:1.05,hemi:.26,haze:12e-5,mist:13e-5,cover:.32,cirrus:.32,cop:.85,cs:[.65,.26,.13],ca:[.065,.055,.065],aur:.5},{el:3,turb:3,ray:2.2,mie:.0038,g:.8,tw:.12,night:0,glowA:.4,sun:1,env:.95,hemi:.24,haze:12e-5,mist:11e-5,cover:.32,cirrus:.32,cop:.85,cs:[.9,.45,.24],ca:[.1,.095,.11],aur:.55},{el:9,turb:2.3,ray:1.75,mie:.0033,g:.8,tw:0,night:0,glowA:0,sun:1,env:.9,hemi:.22,haze:11e-5,mist:8e-5,cover:.3,cirrus:.3,cop:.85,cs:[1.05,.75,.5],ca:[.15,.16,.19],aur:.5},{el:18,turb:2.2,ray:1.6,mie:.0031,g:.79,tw:0,night:0,glowA:0,sun:1,env:.88,hemi:.2,haze:1e-4,mist:5e-5,cover:.28,cirrus:.3,cop:.85,cs:[1.2,1.08,.95],ca:[.21,.23,.28],aur:.4},{el:32,turb:2.1,ray:1.5,mie:.0029,g:.78,tw:0,night:0,glowA:0,sun:1,env:.86,hemi:.18,haze:8e-5,mist:4e-5,cover:.26,cirrus:.28,cop:.85,cs:[1.3,1.25,1.18],ca:[.25,.28,.33],aur:.3},{el:50,turb:2,ray:1.4,mie:.0027,g:.78,tw:0,night:0,glowA:0,sun:1,env:.85,hemi:.18,haze:8e-5,mist:3e-5,cover:.25,cirrus:.25,cop:.85,cs:[1.35,1.32,1.28],ca:[.27,.3,.36],aur:.3},{el:90,turb:1.95,ray:1.35,mie:.0026,g:.78,tw:0,night:0,glowA:0,sun:1,env:.83,hemi:.17,haze:7e-5,mist:25e-6,cover:.25,cirrus:.24,cop:.85,cs:[1.4,1.37,1.33],ca:[.28,.31,.37],aur:.25}];function we(n,t){let e=0;for(;e<n.length-2&&t>n[e+1].el;)e++;const i=n[e],s=n[e+1],a=E((t-i.el)/(s.el-i.el),0,1),o=a*a*(3-2*a),r={};for(const c in i)c!=="el"&&(r[c]=Array.isArray(i[c])?i[c].map((l,h)=>l+(s[c][h]-l)*o):i[c]+(s[c]-i[c])*o);return r}function bt(n){const t=Math.max(n/S,-1),e=1/(Math.sin(Math.max(t,0)*S)+.50572*Math.pow(t+6.07995,-1.6364)),s=[.045,.085,.19].map(o=>Math.exp(-e*o)),a=Math.max(...s);return{color:new x(s[0]/a,s[1]/a,s[2]/a),trans:a}}const _t=`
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
uniform float uCloudStyle, uEnvWarm;
uniform vec3 uEnvWarmCol;
float rsHash13( vec3 p ) { p = fract( p * 0.1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }
vec3 rsHash33( vec3 p ) { p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) ); p += dot( p, p.yxz + 33.33 ); return fract( ( p.xxy + p.yxx ) * p.zyx ); }
float rsCloud( vec2 uv ) { return texture2D( tCloud, uv ).r * 0.65 + texture2D( tCloud, uv * 2.9 + vec2( 0.37, 0.71 ) ).r * 0.35; }
// 'lit' style: three octaves (the third from the detail channel) on a domain-warped position
vec2 rsWarp( vec2 uv ) { return uv + ( vec2( texture2D( tCloud, uv * 0.43 + vec2( 0.11, 0.29 ) ).r, texture2D( tCloud, uv * 0.43 + vec2( 0.53, 0.07 ) ).r ) - 0.5 ) * 0.1; }
float rsCloud3( vec2 q ) { return rsCloud( q ) + ( texture2D( tCloud, q * 7.3 + vec2( 0.19, 0.83 ) ).b - 0.5 ) * 0.14; }
`,Dt=`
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
		col = mix( col, mix( cc, sky0, 1.0 - exp( -t * 0.00004 ) ), a1 );
	}
	if ( uEnvWarm > 0.0 ) { // environment capture only (lowSunEnv): a warmer, brighter sky toward a low sun
		float ts = clamp( dot( normalize( direction.xz + vec2( 1e-5 ) ), normalize( vSunDirection.xz + vec2( 1e-5 ) ) ) * 0.5 + 0.5, 0.0, 1.0 );
		col += uEnvWarmCol * uEnvWarm * pow( ts, 3.0 ) * exp( -abs( direction.y ) * 4.0 );
	}
	gl_FragColor = vec4( col, 1.0 );`;function Tt(n){return{skyGain:{value:.6},uDisc:{value:1},uDiscCos:{value:Math.cos(.0075)},uGlowCol:{value:new x(0,0,0)},uTwilight:{value:0},uNight:{value:0},uAfterglow:{value:0},uTwZen:{value:new x(.018,.04,.115)},uTwHor:{value:new x(.1,.11,.15)},uTwGlow:{value:new x(.75,.28,.07)},uNightZen:{value:new x(.0035,.0075,.024)},uNightHor:{value:new x(.012,.015,.026)},uPollution:{value:new x(.036,.027,.024)},uClouds:{value:1},uCover:{value:.3},uCirrus:{value:.4},uCloudOpacity:{value:.85},uCloudScale:{value:1/14e3},uCloudH:{value:1700},uCloudOffset:{value:new $(.13,.41)},tCloud:{value:n},uCloudSun:{value:new x(1,1,1)},uCloudAmb:{value:new x(.3,.3,.35)},uStars:{value:0},uTime:{value:0},uHorizonTint:{value:new x(.8,.93,1.15)},uSkySat:{value:1.3},uCloudStyle:{value:0},uEnvWarm:{value:0},uEnvWarmCol:{value:new x(0,0,0)},uMoonDir:{value:new b(0,1,0)},uMoonCol:{value:new x(1.6,1.55,1.45)}}}function ye(n,t){const e=n.material;Object.assign(e.uniforms,Tt(t));let i=e.fragmentShader;const s=["uniform vec3 up;","float sundisk = smoothstep( sunAngularDiameterCos, sunAngularDiameterCos + 0.00002, cosTheta );","gl_FragColor = vec4( retColor, 1.0 );"];for(const a of s)i.includes(a)||console.warn("[sky] Sky shader patch point missing:",a);return i=i.replace("uniform vec3 up;",`uniform vec3 up;
`+_t).replace(s[1],"float sundisk = uDisc * smoothstep( uDiscCos, uDiscCos + 0.00002, cosTheta );").replace(s[2],Dt),e.fragmentShader=i,e.needsUpdate=!0,n}const zt=[["glow",380,0,[1,.92,.8],.25],["dot",46,.32,[1,.75,.45],.16],["hex",74,.52,[.55,.85,1],.1],["hex",118,.7,[1,.7,.4],.075],["ring",300,.92,[1,1,1],.07],["hex",170,1.12,[.55,1,.7],.055],["dot",90,1.38,[.75,.6,1],.07]],At={intensity:1.7,warm:.5,below:20},Et={intensity:1.1,elevation:5,color:[1,.56,.34],fadeIn:-.5,fadeOut:-9,scatter:.03},Lt={cascades:2,near:45,far:[260,420,650],farUp:[70,200],farDown:[50,160],mid:null,single:130,nearMapSize:2048,midMapSize:2048,farMapSize:4096,singleMapSize:4096,nearRadius:2,midRadius:1.7,farRadius:1.4,lead:.45,farLead:.55,farMaxY:40,farInterval:2,kernel:"pcf",lightSize:.5,maxPenumbra:24,temporalNoise:!1,skipUnlit:!1,cache:!1};class Bt{constructor(t={},e,i){const s=!!(t&&t.isScene),a=s?{...i||{},scene:t,renderer:e}:t;this.scene=a.scene,this.renderer=a.renderer,this.timePresets=a.timePresets||ge,this.sunModel={...Te,...a.sun||{}},this.looks=a.looks||Mt;const o=this.shadowOpts={...Lt,...a.shadows||{}};a.shadowNearHalf!=null&&(o.near=a.shadowNearHalf);const r=Math.max(1,Math.min(oe,Math.floor(Number(o.cascades))||1));this.cascaded=r>1&&St,this.cascadeCount=this.cascaded?r>2&&De(r)?r:2:1,o.skipUnlit&&yt(),this.cascadeLights=[],this.shadowKernel="pcf";const c=a.timeOfDay??"golden";this.hours=typeof c=="number"?c:this.timePresets[c]??this.timePresets.golden??ge.golden,this.skyGain=a.skyGain??.38,this.skyRadius=a.skyRadius??4e3,this.sunIntensity=a.sunIntensity??3.9,this.moonIntensity=a.moonIntensity??.3,this.moonScatter=Math.max(0,+a.moonScatter||0),this.moonColor=new x(...a.moonColor||[.62,.72,1]),this.fogDensity=a.fogDensity??[3e-4,15e-5],this.flareSpec=a.flare===!1?null:a.flare||zt,this.twilightKey=a.twilightKey?{...Et,...a.twilightKey===!0?{}:a.twilightKey}:null,this.twilightKeyAmount=0,this.cloudStyle=a.cloudStyle==="lit"?"lit":"classic",this.lowSunEnv=a.lowSunEnv?{...At,...a.lowSunEnv===!0?{}:a.lowSunEnv}:null,this.nearHalf=o.near,this.farHalfSteps=Array.isArray(o.far)?o.far.slice():[o.far],this.shadowHalf=this.nearHalf,this.sunDir=new b(0,1,0),this.lightDir=new b(0,1,0);const l=a.moon||{azimuth:150,elevation:34};this.moonDir=new b,this.moonDir.set(Math.sin(l.azimuth*S)*Math.cos(l.elevation*S),Math.sin(l.elevation*S),-Math.cos(l.azimuth*S)*Math.cos(l.elevation*S)).normalize(),this.darkness=0,this.windowGlow=0,this.maxBuildingHeight=a.maxCasterHeight??200,this.version=0,this.fogMode="scene",this.camera=a.camera||null,this.sunColor=new x(1,1,1),this.scatterDir=this.moonScatter>0?new b(0,1,0):this.sunDir,this.scatterColor=this.moonScatter>0?new x(1,1,1):this.sunColor,this.fogParams={haze:2e-4,hazeK:1/700,hazeBase:0,mist:1e-4,mistK:1/40,sunScatter:0},this.look=we(this.looks,10),this.cloudWind=new $(...a.cloudWind||[6.5,2.2]),this._frame=0,this._farHalf=this.farHalfSteps[0],this._farDirty=!0,this._lastT=0,this._clock=0,this._fastDepth=null,this._fastMaps=null,this._onChildAdded=null,this._pcss=null,this._noiseFrame=0,this.flareScale=1,(a.build??!s)&&this.build()}get maxCasterHeight(){return this.maxBuildingHeight}set maxCasterHeight(t){this.maxBuildingHeight=t}build(){const{scene:t,renderer:e}=this,i=this.shadowOpts;this.cloudAtlas=dt(512);const s=this.cloudAtlas.texture;this.sky=ye(new B,s),this.sky.scale.setScalar(this.skyRadius),this.sky.frustumCulled=!1,this.sky.renderOrder=-1,this.sky.name="sky",this.sky.material.uniforms.uStars.value=0,t.add(this.sky);const a=e?.capabilities?.maxTextureSize||4096;this.sun=new ce(16777215,3),this.sun.name="sun",this.sun.castShadow=!0;const o=this.cascaded?Math.min(i.nearMapSize,a):Math.min(i.singleMapSize,a);if(this.cascaded||(this.nearHalf=i.single),this.sun.shadow.mapSize.set(o,o),this._setBox(this.sun,this.nearHalf),this.sun.shadow.radius=i.nearRadius,t.add(this.sun,this.sun.target),this.cascadeLights.length=0,this.cascadeLights.push(this.sun),e&&e.shadowMap&&(this.shadowCache=new et(e,typeof i.cache=="object"?i.cache:{}),this.shadowCache.enabled=!!i.cache,this.shadowCache.add(this.sun)),this.cascaded){const r=this.cascadeCount,c=Math.min(i.farMapSize,a),l=Math.min(i.midMapSize,a);this.midHalfSteps=this._midHalfSteps(o,l,c);for(let h=1;h<r-1;h++){const u=h===1?"sunMid":"sunMid2",d=this[u]=this._cascadeLight(`${u}Cascade`,l,this.midHalfSteps[h-1][0],i.midRadius);t.add(d,d.target),this.cascadeLights.push(d)}this.sunFar=this._cascadeLight("sunFarCascade",c,this._farHalf,i.farRadius),t.add(this.sunFar,this.sunFar.target),this.cascadeLights.push(this.sunFar)}return this.cascaded&&this._checkShadowOrder(),this.hemi=new Ke(12571903,4866102,.3),t.add(this.hemi),this.fog=new Z(12634320,42e-5),this.fogPost=new Z(8425632,0),t.fog=this.fogMode==="scene"?this.fog:this.fogPost,this.pmrem=e?new Ae(e):null,this.envScene=new he,this.envSky=ye(new B,s),this.envSky.scale.setScalar(500),this.envScene.add(this.envSky),this.skyCubeRT=new je(32,{type:Xe,generateMipmaps:!1,minFilter:ie,magFilter:ie}),this.skyCubeRT.texture.name="skyCube",this.cubeCam=new qe(.1,1e3,this.skyCubeRT),this.envScene.add(this.cubeCam),this.flareSpec&&e&&typeof document<"u"&&this._buildFlare(),i.kernel&&i.kernel!=="pcf"&&this.setShadowKernel(i.kernel),this.setTime(this.hours),this}get skyCube(){return this.skyCubeRT?this.skyCubeRT.texture:null}get fogColor(){return this.fogMode==="scene"?this.fog?this.fog.color:null:this.fogPost?this.fogPost.color:null}setFogMode(t){this.fogMode=t==="post"?"post":"scene",this.fogPost||(this.fogPost=new Z(8425632,0)),this.horizon&&this.fogPost.color.copy(this.horizon),this.scene&&(this.scene.fog=this.fogMode==="scene"?this.fog:this.fogPost)}setShadowKernel(t,e=this.scene){if(!tt.includes(t))return console.warn(`[Atmosphere] unknown shadow kernel '${t}' ('pcf' | 'fast' | 'pcss')`),0;t!=="pcf"&&!this._fastShadowsOk(t)&&(t="pcf"),this.shadowKernel=t,this.shadowCache&&(this.shadowCache.colour=t!=="fast");const i=this.scene;return t!=="pcf"?(this._syncFastShadows(),t==="pcss"&&this._syncPcss(),!this._onChildAdded&&i&&(this._onChildAdded=s=>{const a=this._foreignShadowLight(s.child);if(a===null){de(s.child,this.shadowKernel);return}console.warn(`[Atmosphere] ${this.shadowKernel} shadow kernel unavailable (another shadow-casting directional light '${a}' was added), using 'pcf'`),this.setShadowKernel("pcf")},i.addEventListener("childadded",this._onChildAdded))):this._onChildAdded&&(i.removeEventListener("childadded",this._onChildAdded),this._onChildAdded=null),de(e,t)}_fastShadowsOk(t="fast"){const e=this.renderer;let i="";if(!e)i="no renderer";else if(!this.sun)i="not built yet";else if(e.shadowMap.type!==ue)i="it replaces PCFShadowMap only";else if(!(t==="pcss"?it():st()))i="three.js shadow chunks changed";else if(t==="pcss"&&2*this.cascadeCount>=(e.capabilities?.maxTextures??16)-ve)i=`${2*this.cascadeCount} shadow texture units leave ${ve} or fewer of ${e.capabilities?.maxTextures??16} for materials`;else{const s=this._foreignShadowLight(this.scene);s!==null&&(i=`another shadow-casting directional light '${s}'`)}return i&&console.warn(`[Atmosphere] ${t} shadow kernel unavailable (${i}), using 'pcf'`),!i}_foreignShadowLight(t){let e=null;const i=this.cascadeLights;return t.traverse(s=>{e===null&&s.isDirectionalLight&&s.castShadow&&!i.includes(s)&&(e=s.name||"(unnamed)")}),e}_checkShadowOrder(){let t=null;return this.scene.traverse(e=>{t===null&&e.isDirectionalLight&&e.castShadow&&(t=e)}),t&&t!==this.sun&&console.warn(`[Atmosphere] shadow-casting directional light '${t.name||"(unnamed)"}' precedes the sun in the scene: the shadow cascades will not be used (add it after the Atmosphere or turn its castShadow off)`),t===this.sun}_syncFastShadows(){if(this.renderer.shadowMap.type!==ue)return;const t=this.cascadeLights;if(!this._fastDepth){const i=this.renderer.state?.buffers?.depth?.getReversed?.()===!0;this._fastDepth=t.map(s=>{const a=at(i);return a.name=`${s.name}.shadowDepth`,a}),this._fastMaps=t.map(()=>null)}let e=0;for(let i=0;i<t.length;i++){const s=t[i];s.castShadow&&(ot(s,this._fastDepth[i]),this._fastMaps[e++]=this._fastDepth[i])}nt(this._fastMaps,e)}_syncPcss(){const t=this.shadowOpts,e=this.cascadeLights,i=this._pcss||(this._pcss=e.map(()=>new Me)),s=Math.tan(Math.max(0,t.lightSize)*S),a=t.maxPenumbra*(2*this.sun.userData.half/this.sun.shadow.mapSize.x),o=t.temporalNoise?this._noiseFrame:0;let r=0;for(let c=0;c<e.length;c++){const l=e[c];if(!l.castShadow)continue;const h=l.shadow.camera,u=2*l.userData.half/l.shadow.mapSize.x,d=h.far-h.near;i[r++].set(d*s/u,.5*Math.min(t.maxPenumbra,a/u),8*u/d,o)}rt(i,r)}shadowCascadeInfo(t={count:0,lights:[],cameras:[],matrices:[],halfSizes:[],maps:[],depthTextures:[],packed:!0}){const e=this.cascadeLights,i=t.lights,s=t.cameras,a=t.matrices,o=t.halfSizes,r=t.maps||(t.maps=[]),c=t.depthTextures;let l=0,h=!1;for(let u=0;u<e.length;u++){const d=e[u],p=d.shadow;if(!d.castShadow)continue;const m=p.map?p.map.texture:null,w=p.map&&p.map.depthTexture?p.map.depthTexture:null;i[l]=d,s[l]=p.camera,a[l]=p.matrix,o[l]=d.userData.half,r[l]=m,c[l]=w||m,w||(h=!0),l++}return i.length=s.length=a.length=o.length=r.length=c.length=l,t.count=l,t.packed=h,t}_cascadeLight(t,e,i,s){const a=new ce(0,0);return a.name=t,a.castShadow=!0,a.shadow.mapSize.set(e,e),this._setBox(a,i),a.shadow.radius=s,a.shadow.autoUpdate=!1,a.shadow.needsUpdate=!0,a}_midHalfSteps(t,e,i){const s=this.shadowOpts,a=this.cascadeCount,o=[],r=s.mid==null?null:Array.isArray(s.mid)?s.mid:[s.mid],c=2*this.nearHalf/t;for(let l=1;l<a-1;l++){const h=r?r[l-1]:null,u=l===1?null:o[l-2];o.push(this.farHalfSteps.map((d,p)=>{if(h!=null)return Array.isArray(h)?h[Math.min(p,h.length-1)]:h;const m=c*Math.pow(2*d/i/c,l/(a-1)),w=u?u[p]:this.nearHalf,v=u?s.farLead:s.lead,g=Math.max(1.25*w,w*(1-v)/Math.max(.05,1-s.farLead)+2);return Math.round(Math.min(Math.max(m*e/2,g),.8*d)/5)*5}))}return o}_setMidBoxes(t){const e=this.cascadeLights;for(let i=1;i<e.length-1;i++){const s=this.midHalfSteps[i-1],a=s[Math.min(t,s.length-1)];e[i].userData.half!==a&&this._setBox(e[i],a)}}_setBox(t,e){const i=t.shadow.camera;Object.assign(i,{left:-e,right:e,top:e,bottom:-e,near:1,far:2500}),i.updateProjectionMatrix(),t.userData.half=e;const s=2*e/t.shadow.mapSize.x;t.shadow.normalBias=s*1.4,t.shadow.bias=-3e-5}_buildFlare(){const t=ft();this._flareTex=t,this.flare=new W,this.flare.frustumCulled=!1,this.flareEls=this.flareSpec.map(([e,i,s,a,o])=>{const r=new ae(typeof e=="string"?t[e]:e,i,s,new x(a[0]*o,a[1]*o,a[2]*o));return r.baseSize=i,r.base=new x(a[0]*o,a[1]*o,a[2]*o),this.flare.addElement(r),r}),this.flareScene=new he,this.flareScene.name="flare",this.flareScene.add(this.flare),this.flare.visible=!1}renderFlare(t,e){if(!this.flare||!this.flare.visible)return;const i=t.autoClear;t.autoClear=!1,t.setRenderTarget(null),t.render(this.flareScene,e),t.autoClear=i}setFlareScale(t){this.flareScale=E(t/1300,.3,3);for(const e of this.flareEls||[])e.size=e.baseSize*this.flareScale}setTimeOfDay(t){const e=typeof t=="number"?t:this.timePresets[t];return Number.isFinite(e)&&this.setTime(e),this}get timeOfDay(){return this.hours}setTime(t){this.hours=(t%24+24)%24;const{el:e,az:i}=xt(this.hours,this.sunModel);this.sunEl=e;const s=e/S,a=new b(Math.sin(i)*Math.cos(e),Math.sin(e),-Math.cos(i)*Math.cos(e)).normalize();this.sunDir.copy(a),this.darkness=L(6*S,-9*S,e),this.windowGlow=E(Math.pow(L(14*S,-6*S,e),1.5),.02,1);const o=this.look=we(this.looks,s),r=L(-2*S,3*S,e),c=bt(e);this.sunColor.copy(c.color);const l=this.moonColor;this.lightDir.copy(r>.02?a:this.moonDir),this.sun.color.copy(r>.02?c.color:l),this.sun.intensity=r>.02?this.sunIntensity*r*Math.pow(c.trans,.8)*o.sun:this.moonIntensity;const h=this.twilightKey;if(this.twilightKeyAmount=0,h){const T=L(h.fadeOut*S,h.fadeIn*S,e)*(1-L(h.fadeIn*S,h.fadeIn*S+6*S,e)),y=h.intensity*T;if(y>this.sun.intensity&&y>.001){const A=Math.max(e,h.elevation*S);this.lightDir.set(Math.sin(i)*Math.cos(A),Math.sin(A),-Math.cos(i)*Math.cos(A)).normalize(),this.sun.color.setRGB(h.color[0],h.color[1],h.color[2]),this.sun.intensity=y,this.twilightKeyAmount=T}}const u=this.moonScatter>0&&!(r>.02);this.moonScatter>0&&(this.scatterDir.copy(u?this.moonDir:a),this.scatterColor.copy(u?l:c.color)),this._farDirty=!0;const d=this.sunColor.clone().multiplyScalar(o.aur*r);for(const T of[this.sky,this.envSky]){const y=T.material.uniforms;y.turbidity.value=o.turb,y.rayleigh.value=o.ray,y.mieCoefficient.value=o.mie,y.mieDirectionalG.value=o.g,y.sunPosition.value.copy(a),y.skyGain.value=this.skyGain,y.uGlowCol.value.copy(d),y.uTwilight.value=o.tw,y.uNight.value=o.night,y.uAfterglow.value=o.glowA,y.uCover.value=o.cover,y.uCirrus.value=o.cirrus,y.uCloudOpacity.value=o.cop,y.uCloudSun.value.setRGB(o.cs[0],o.cs[1],o.cs[2]),y.uCloudAmb.value.setRGB(o.ca[0],o.ca[1],o.ca[2]),y.uMoonDir.value.copy(this.moonDir),y.uHorizonTint.value.setRGB(.8,.93,1.15).lerp(Ce,o.tw),y.uCloudStyle.value=this.cloudStyle==="lit"?1:0}const p=this.lowSunEnv,m=p?L(p.below,2,s)*L(-8,-1,s):0,w=this.envSky.material.uniforms;w.uEnvWarm.value=p?p.warm*m:0,w.uEnvWarmCol.value.copy(this.sunColor).multiplyScalar(.5),this.sky.material.uniforms.uStars.value=o.night,this.envSky.material.uniforms.uStars.value=0,this.pmrem&&(this.envRT&&this.envRT.dispose(),this.envRT=this.pmrem.fromScene(this.envScene,0,.1,1e3),this.scene.environment=this.envRT.texture,this.scene.environmentIntensity=p?o.env+(Math.max(o.env,p.intensity)-o.env)*m:o.env);const v=this.envSky.material.uniforms,g=v.uEnvWarm.value;v.uDisc.value=0,v.uClouds.value=0,v.uEnvWarm.value=0,this.renderer&&this.cubeCam.update(this.renderer,this.envScene);const f=this.sampleHorizon();v.uDisc.value=1,v.uClouds.value=1,v.uEnvWarm.value=g,this.horizon=f;const C=(this.renderer&&this.renderer.toneMappingExposure)??1,M=this.renderer&&this.renderer.toneMapping===Ye?new x(E(f.r*C,0,1),E(f.g*C,0,1),E(f.b*C,0,1)):Ct(f,C);this.fog.color.copy(M),this.fog.density=this.fogDensity[0]+this.fogDensity[1]*this.darkness,this.fogPost.color.copy(f);const _=this.fogParams;_.haze=o.haze,_.mist=o.mist,_.sunScatter=u?this.moonScatter:.05*r*(1-L(25*S,45*S,e)),h&&!u&&(_.sunScatter=Math.max(_.sunScatter,h.scatter*this.twilightKeyAmount));const D=f.clone().multiplyScalar(1/Math.max(.03,Math.max(f.r,f.g,f.b)));this.hemi.color.copy(D).lerp(new x(.5,.66,1),.5+.3*this.darkness);const z=new x(.42,.37,.31).lerp(this.sunColor,.45*r);this.hemi.groundColor.copy(z).lerp(new x(.55,.36,.2),this.darkness*.8),this.hemi.intensity=o.hemi,this.flareEls&&this.flareEls.forEach((T,y)=>T.color.copy(T.base).multiply(y===0?this.sunColor:Ce)),this.version++}sampleHorizon(){const t=this.renderer,e=new x(.6,.65,.7);if(!t)return e;try{const s=new Ze(16,16,{type:Je,depthBuffer:!1}),a=new Qe(60,1,.1,1e3),o=new Float32Array(256*4),r=t.getRenderTarget();let c=0,l=0,h=0,u=0;for(let d=0;d<8;d++){const p=d/8*Math.PI*2;a.position.set(0,0,0),a.lookAt(Math.cos(p),-.02,Math.sin(p)),t.setRenderTarget(s),t.render(this.envScene,a),t.readRenderTargetPixels(s,0,0,16,16,o);for(let m=0;m<256;m++){const w=o[m*4],v=o[m*4+1],g=o[m*4+2];isFinite(w)&&isFinite(v)&&isFinite(g)&&(c+=w,l+=v,h+=g,u++)}}t.setRenderTarget(r),s.dispose(),u&&e.setRGB(c/u,l/u,h/u)}catch(i){console.warn("[World] horizon sampling failed",i)}return e}cloudDensityToward(t,e){if(!this.cloudAtlas||e.y<=.01)return 0;const i=this.sky.material.uniforms,s=Math.max(i.uCloudH.value-t.y,60)/Math.max(e.y,.012),a=i.uCloudScale.value,o=i.uCloudOffset.value,r=(t.x+e.x*s)*a+o.x,c=(t.z+e.z*s)*a+o.y,l=me(this.cloudAtlas,r,c)*.65+me(this.cloudAtlas,r*2.9+.37,c*2.9+.71)*.35,h=1-i.uCover.value;return L(h,h+.2,l)*i.uCloudOpacity.value*L(0,.05,e.y)}update(t,e){if(!t)return;let i;Number.isFinite(e)?(e=Math.min(.1,Math.max(0,e)),this._clock+=e,i=this._clock*1e3):(i=performance.now(),e=this._lastT?Math.min(.1,(i-this._lastT)/1e3):0,this._lastT=i),this.sky.position.copy(t);const s=this.sky.material.uniforms;s.uTime.value=i/1e3%3600,s.uCloudOffset.value.addScaledVector(this.cloudWind,e*s.uCloudScale.value);let a=0,o=0;if(this.camera){this.camera.getWorldDirection(O);const l=Math.hypot(O.x,O.z);l>.001&&(a=O.x/l,o=O.z/l)}const r=this.shadowOpts,c=this.nearHalf;if(this._fitCascade(this.sun,t.x+a*c*r.lead,t.y,t.z+o*c*r.lead,c),this._frame++,this.sunFar){const l=this.farHalfSteps;let h=l.indexOf(this._farHalf);const u=r.farUp,d=r.farDown;h<l.length-1&&t.y>u[h]?h++:h>0&&t.y<d[h-1]&&h--,l[h]!==this._farHalf&&(this._farHalf=l[h],this._setBox(this.sunFar,this._farHalf),this._setMidBoxes(h),this._farDirty=!0);const p=this.cascadeLights,m=p.length,w=this._frame,v=this._farDirty,g=Math.min(t.y,r.farMaxY),f=r.farLead,C=Math.max(1,r.farInterval|0||2);let M=t.y,_=this.nearHalf,D=r.lead;for(let z=1;z<m;z++){const T=p[z],y=T.userData.half,A=y*f;let P=g;z<m-1&&(P=Math.max(g,M-Math.max(0,y*(1-f)-_*(1-D))),M=P,_=y,D=f);const G=t.x+a*A,U=t.z+o*A;let k=v||(m===2?w%C===0:z===1?(w&1)===1:m===3?(w&1)===0:(w&3)===(z===2?0:2));(!k&&(m>2||C>2)?T.target.position.distanceToSquared(kt.set(G,P,U)):0)>((m>2?.3:.1)*y)**2&&(k=!0),k&&(this._fitCascade(T,G,P,U,y),T.shadow.needsUpdate=!0)}this._farDirty=!1}this.shadowKernel!=="pcf"&&(this._syncFastShadows(),this.shadowKernel==="pcss"&&(r.temporalNoise&&e>0&&(this._noiseFrame=this._noiseFrame+1&63),this._syncPcss())),this._updateFlare(t)}_fitCascade(t,e,i,s,a){const o=this.shadowCache&&this.shadowCache.has(t)?this.shadowCache:null,r=o?o.direction(t,this.lightDir):this.lightDir,c=2*a/t.shadow.mapSize.x,l=lt(r,Pt,Se,xe),h=Se,u=xe;let d=e*h.x+i*h.y+s*h.z,p=e*u.x+i*u.y+s*u.z,m=e*l.x+i*l.y+s*l.z;d=Math.round(d/c)*c,p=Math.round(p/c)*c,o&&(m=o.place(t,d,p,m,a));const w=Rt.set(0,0,0).addScaledVector(h,d).addScaledVector(u,p).addScaledVector(l,m),v=Math.max(.05,Math.asin(E(r.y,-1,1))),g=E(this.maxBuildingHeight/Math.tan(v)+200,400,2200);t.target.position.copy(w),t.position.copy(w).addScaledVector(r,g);const f=t.shadow.camera,C=g+500+a;Math.abs(f.far-C)>50&&(f.far=C,f.updateProjectionMatrix()),t.target.updateMatrixWorld(),t.updateMatrixWorld()}_updateFlare(t){if(!this.flare)return;const e=L(-.8*S,1.5*S,this.sunEl);if(e<=.001){this.flare.visible=!1;return}this.flare.visible=!0,this.flare.position.copy(t).addScaledVector(this.sunDir,5e3),this.flare.updateMatrixWorld();const i=e*(1-.92*this.cloudDensityToward(t,this.sunDir)),s=this.flareEls;for(let a=0;a<s.length;a++){const o=s[a];o.color.copy(o.base).multiplyScalar(i),a===0&&o.color.multiply(this.sunColor)}}dispose(){const t=this.scene;for(const e of[this.sky,this.hemi])e&&t&&t.remove(e);for(const e of this.cascadeLights)t&&t.remove(e,e.target);t&&(t.fog===this.fog||t.fog===this.fogPost)&&(t.fog=null),t&&this._onChildAdded&&(t.removeEventListener("childadded",this._onChildAdded),this._onChildAdded=null),t&&this.envRT&&t.environment===this.envRT.texture&&(t.environment=null);for(const e of[this.sky,this.envSky])e&&e.material.dispose();for(const e of this.cascadeLights)e.dispose();if(this.shadowCache&&this.shadowCache.dispose(),this.envRT&&this.envRT.dispose(),this.skyCubeRT&&this.skyCubeRT.dispose(),this.pmrem&&this.pmrem.dispose(),this.cloudAtlas&&this.cloudAtlas.texture.dispose(),this._flareTex)for(const e of Object.values(this._flareTex))e.dispose()}}const Pt=new b,Se=new b,xe=new b,Rt=new b,O=new b,kt=new b,Ce=new x(1,1,1);export{Bt as A,Mt as D,oe as M,wt as S,ge as T,zt as a,At as b,Te as c,Et as d,gt as e,yt as f,It as g,ft as h,De as i,$t as j,xt as k,dt as m,me as s};
