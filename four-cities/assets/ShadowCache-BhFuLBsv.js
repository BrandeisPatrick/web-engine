import{S as U,a as W}from"./three.module-Dt1S_jJM.js";import{b as q,ah as P,t as X,ak as Z,am as ee,I as te,a as ae,d2 as se,V as p,F as re,aw as oe,n as ie,aK as ne}from"./three.core-BG5Iv3B7.js";const _e=["pcf","fast","pcss"],z="ENGINE_SHADOW_FAST",C="ENGINE_SHADOW_PCSS",w="engineDirShadowDepth",I="engineDirShadowPcss",m={length:0},R={length:4};for(let s=0;s<4;s++)R[s]=new ae(0,0,0,0);const de=`
#if defined( USE_SHADOWMAP ) && defined( ${z} ) && defined( SHADOWMAP_TYPE_PCF ) && NUM_DIR_LIGHT_SHADOWS > 0
	uniform sampler2DShadow ${w}[ NUM_DIR_LIGHT_SHADOWS ];
	float getShadow( sampler2DShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
		float shadow = 1.0;
		shadowCoord.xyz /= shadowCoord.w;
		shadowCoord.z += shadowBias;
		bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
		if ( inFrustum && shadowCoord.z <= 1.0 ) {
			vec2 s = sqrt( max( 0.2206 * shadowRadius * shadowRadius - 0.0417, 0.0 ) ) / shadowMapSize;
			vec3 p = shadowCoord.xyz;
			shadow = 0.2 * (
				texture( shadowMap, p ) +
				texture( shadowMap, vec3( p.xy + s * vec2( 2.0, 1.0 ), p.z ) ) +
				texture( shadowMap, vec3( p.xy + s * vec2( - 1.0, 2.0 ), p.z ) ) +
				texture( shadowMap, vec3( p.xy - s * vec2( 2.0, 1.0 ), p.z ) ) +
				texture( shadowMap, vec3( p.xy - s * vec2( - 1.0, 2.0 ), p.z ) ) );
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	#define directionalShadowMap ${w}
#endif
`,L=s=>Array.from({length:s},(e,t)=>{const a=Math.sqrt((t+.5)/s),r=t*2.39996323;return`vec2( ${(a*Math.cos(r)).toFixed(4)}, ${(a*Math.sin(r)).toFixed(4)} )`}).join(", "),F=s=>`enginePcssShadow( directionalShadowMap[ ${s} ], ${w}[ ${s} ], ${I}[ ${s} ], shadowMapSize, shadowIntensity, shadowBias, shadowRadius, shadowCoord )`,K=`
#if defined( USE_SHADOWMAP ) && defined( ${C} ) && defined( SHADOWMAP_TYPE_PCF ) && NUM_DIR_LIGHT_SHADOWS > 0 && NUM_DIR_LIGHT_SHADOWS <= 4
	uniform sampler2DShadow ${w}[ NUM_DIR_LIGHT_SHADOWS ];
	uniform vec4 ${I}[ NUM_DIR_LIGHT_SHADOWS ];
	const vec2 enginePcssSearch[ 8 ] = vec2[ 8 ]( ${L(8)} );
	const vec2 enginePcssDisc[ 12 ] = vec2[ 12 ]( ${L(12)} );
	const ivec4 enginePcssIndex = ivec4( 0, 1, 2, 3 );
	float enginePcssShadow( sampler2D packedMap, sampler2DShadow depthMap, vec4 pcss, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
		shadowCoord.xyz /= shadowCoord.w;
		shadowCoord.z += shadowBias;
		// receiver plane: depth change per texel along the map's x / y (derivatives before any branch of this function;
		// callers may be in non-uniform flow, see the header)
		vec3 ddx = dFdx( shadowCoord.xyz ), ddy = dFdy( shadowCoord.xyz );
		float det = ddx.x * ddy.y - ddx.y * ddy.x;
		vec2 slope = abs( det ) > 1e-20 ? vec2( ddy.y * ddx.z - ddx.y * ddy.z, ddx.x * ddy.z - ddy.x * ddx.z ) / ( det * shadowMapSize ) : vec2( 0.0 );
		slope = clamp( slope, - pcss.z, pcss.z );
		if ( shadowCoord.x < 0.0 || shadowCoord.x > 1.0 || shadowCoord.y < 0.0 || shadowCoord.y > 1.0 || shadowCoord.z > 1.0 ) return 1.0;
		vec2 texel = 1.0 / shadowMapSize;
		vec3 p = shadowCoord.xyz;
		// 1. contact kernel: the 'fast' kernel (three's PCF width at shadowRadius)
		float s = sqrt( max( 0.2206 * shadowRadius * shadowRadius - 0.0417, 0.0 ) );
		vec2 g1 = s * vec2( 2.0, 1.0 ), g2 = s * vec2( - 1.0, 2.0 );
		float lit = 0.2 * (
			texture( depthMap, p ) +
			texture( depthMap, vec3( p.xy + g1 * texel, p.z + dot( slope, g1 ) ) ) +
			texture( depthMap, vec3( p.xy + g2 * texel, p.z + dot( slope, g2 ) ) ) +
			texture( depthMap, vec3( p.xy - g1 * texel, p.z - dot( slope, g1 ) ) ) +
			texture( depthMap, vec3( p.xy - g2 * texel, p.z - dot( slope, g2 ) ) ) );
		// 2. blocker search: raw depths from the packed map over the widest filter radius (one pattern for every pixel:
		// neighbours read the same texels, which keeps the texture cache warm; only the filter below is rotated)
		float nb = 0.0, zb = 0.0;
		for ( int k = 0; k < 8; k ++ ) {
			vec2 o = enginePcssSearch[ k ] * pcss.y;
			float d = unpackRGBAToDepth( texture( packedMap, p.xy + o * texel ) );
			#ifdef USE_REVERSED_DEPTH_BUFFER
			if ( d > p.z + dot( slope, o ) ) { nb += 1.0; zb += d; }
			#else
			if ( d < p.z + dot( slope, o ) ) { nb += 1.0; zb += d; }
			#endif
		}
		// no blocker: contact kernel; umbra (may harden the inner edge of a wide penumbra a little, see the header)
		if ( nb == 0.0 || ( nb == 8.0 && lit == 0.0 ) ) return mix( 1.0, lit, shadowIntensity );
		// 3. penumbra: filter radius from the mean blocker distance, at least the contact kernel's, at most pcss.y
		float rMin = 2.0 * sqrt( max( 0.441 * shadowRadius * shadowRadius - 0.0833, 0.0 ) );
		float rad = max( min( 0.5 * abs( p.z - zb / nb ) * pcss.x, pcss.y ), rMin );
		float wide = smoothstep( 1.5 * rMin, 2.5 * rMin, rad );
		if ( wide > 0.0 ) {
			float a = 6.2831853 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy + 5.588238 * pcss.w, vec2( 0.06711056, 0.00583715 ) ) ) );
			mat2 rot = mat2( cos( a ), sin( a ), - sin( a ), cos( a ) );
			float sw = 0.0;
			for ( int k = 0; k < 12; k ++ ) {
				vec2 o = rot * enginePcssDisc[ k ] * rad;
				sw += texture( depthMap, vec3( p.xy + o * texel, p.z + dot( slope, o ) ) );
			}
			lit = mix( lit, sw * ( 1.0 / 12.0 ), wide );
		}
		return mix( 1.0, lit, shadowIntensity );
	}
	float getShadow( int cascade, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
		#if NUM_DIR_LIGHT_SHADOWS > 3
		if ( cascade == 3 ) return ${F(3)};
		#endif
		#if NUM_DIR_LIGHT_SHADOWS > 2
		if ( cascade == 2 ) return ${F(2)};
		#endif
		#if NUM_DIR_LIGHT_SHADOWS > 1
		if ( cascade == 1 ) return ${F(1)};
		#endif
		return ${F(0)};
	}
	#define directionalShadowMap enginePcssIndex
#endif
`,me=K;let g=null,b=null;function Y(s,e){const t=U;return[[t.shadowmap_pars_fragment,"uniform sampler2D directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];"],[t.shadowmap_pars_fragment,"float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord )"],[t.shadowmap_pars_fragment,"unpackRGBAToDepth"],[t.lights_fragment_begin,"getShadow( directionalShadowMap["]].every(([r,i])=>typeof r=="string"&&r.includes(i))?!0:(console.warn(`[render] ${s} shadow kernel: three.js shadow chunk changed, keeping '${e}'`),!1)}function O(s,e){for(const t in W){const a=W[t].uniforms;a&&a.directionalShadowMap&&!a[s]&&(a[s]={value:e})}}function ye(){return g!==null?g:Y("fast","pcf")?(U.shadowmap_pars_fragment+=de,O(w,m),g=!0,!0):(g=!1,!1)}function Se(){return b!==null?b:Y("pcss","pcf")?(U.shadowmap_pars_fragment+=K,O(w,m),O(I,R),b=!0,!0):(b=!1,!1)}function xe(s=!1){const e=new X(1,1);return e.compareFunction=s?Z:ee,e.minFilter=e.magFilter=te,e}function Me(s,e){const t=s.shadow;if(t.map&&t.map.depthTexture===e)return!1;e.renderTarget&&e.renderTarget!==t.map&&(e.renderTarget.depthTexture=null),t.map&&t.map.dispose();const a=new q(t.mapSize.x,t.mapSize.y,{minFilter:P,magFilter:P,depthTexture:e});return a.texture.name=`${s.name}.shadowMap`,t.map=a,t.needsUpdate=!0,!0}function ge(s,e=s.length){for(let t=0;t<e;t++)m[t]=s[t];for(let t=e;t<m.length;t++)m[t]=void 0;m.length=e}function be(s,e=s.length){const t=Math.min(e,4);for(let a=0;a<t;a++)R[a].copy(s[a]);for(let a=t;a<4;a++)R[a].set(0,0,0,0)}function N(s,e){return!!(s.isMeshStandardMaterial||s.isMeshLambertMaterial||s.isMeshPhongMaterial||s.isMeshToonMaterial||s.isShadowMaterial||s.isShaderMaterial&&s.lights===!0&&s.uniforms&&s.uniforms[w]&&(!e||s.uniforms[I]))}function $(s,e){if(!s||!N(s,!1))return!1;const t=e==="pcss"&&b===!0&&N(s,!0),a=e==="fast"&&g===!0,r=s.defines,i=!!(r&&z in r),o=!!(r&&C in r);return a===i&&t===o?!1:(i&&!a&&delete r[z],o&&!t&&delete r[C],a&&!i&&((s.defines||(s.defines={}))[z]=""),t&&!o&&((s.defines||(s.defines={}))[C]=""),s.needsUpdate=!0,!0)}function G(s){return!!s&&!!(s.isMeshStandardMaterial||s.isMeshLambertMaterial||s.isMeshPhongMaterial||s.isMeshToonMaterial||s.isShadowMaterial||s.isShaderMaterial&&s.lights===!0)&&!(s.defines&&z in s.defines)}const u={kernel:"pcf",n:0};function he(s){const e=s.material;if(e)if(Array.isArray(e))for(let t=0;t<e.length;t++)$(e[t],u.kernel)&&u.n++;else $(e,u.kernel)&&u.n++}function ze(s,e){return u.kernel=e,u.n=0,s&&s.traverse(he),u.n}const J=2,B=1<<J;function De(s){return s.traverse(e=>e.layers.enable(J)),s}const V={margin:.15,sunAngle:.25};function j(s,e,t,a){return e.copy(s).negate(),t.crossVectors(e,pe),t.lengthSq()<1e-12&&t.set(1,0,0),t.normalize(),a.crossVectors(t,e).normalize(),e}class ve{constructor(e,t={}){this.renderer=e,this.margin=Math.max(0,t.margin??V.margin),this.cosAngle=Math.cos((t.sunAngle??V.sunAngle)*Math.PI/180),this.colour=!0,this.rebuilds={},this.copies=0,this._on=!0,this._entries=new Map;const a=e.shadowMap;this._base=a.render,this._render=(r,i,o)=>this.render(r,i,o),a.render=this._render}get enabled(){return this._on}set enabled(e){if(e=!!e,e&&!this._on)for(const t of this._entries.values())t.dirty="first";this._on=e}add(e){if(this._entries.has(e))return;const t=new se;t.name=`${e.name}.shadowCache`;const a={light:e,proxy:t,rt:null,dirty:"first",copy:!1,frustum:new re,dir:new p,x:0,y:0,z:0,d:0,half:0,size:0,k:0,near:0,far:0,need:!0,colour:!0,scene:null,children:null,ox:0,oy:0};this._entries.set(e,a);const r=this,i=e.shadow,o=Object.getPrototypeOf(i).updateMatrices;i.updateMatrices=function(n,d){o.call(this,n,d),a.copy&&r._copy(a)}}has(e){return this._on&&this._entries.has(e)}direction(e,t){const a=this._entries.get(e);return!a.dirty&&a.dir.dot(t)<this.cosAngle&&(a.dirty="sun"),a.dirty?t:a.dir}place(e,t,a,r,i){const o=this._entries.get(e),n=o.k*(2*i/e.shadow.mapSize.x)+1e-6;return!o.dirty&&(i!==o.half||e.shadow.mapSize.x!==o.size)&&(o.dirty="size"),!o.dirty&&(Math.abs(t-o.x)>n||Math.abs(a-o.y)>n||Math.abs(r-o.z)>50)&&(o.dirty="box"),o.dirty?r:o.z}invalidate(e="caster",t=null){for(const a of this._entries.values())!a.dirty&&(!t||a.frustum.intersectsBox(t))&&(a.dirty=e)}render(e,t,a){const r=this.renderer.shadowMap,i=this._base;if(!this._on||!r.enabled||!r.autoUpdate&&!r.needsUpdate||!e.length||r.type===oe)return i.call(r,e,t,a);const o=le;o.length=0;try{for(let n=0;n<e.length;n++){const d=e[n],h=this._entries.get(d);if(!h){o.push(d);continue}if(!d.shadow.autoUpdate&&!d.shadow.needsUpdate)continue;this._check(h,t),h.dirty&&this._rebuild(h,t,a);const y=a.layers.mask;a.layers.mask=B,h.copy=!0;try{this._draw(d,t,a)}finally{a.layers.mask=y,h.copy=!1}this.copies++}o.length&&this._draw(o,t,a)}finally{o.length=0,r.needsUpdate=!1}}_draw(e,t,a){const r=this.renderer.shadowMap;let i=e;Array.isArray(e)||(i=H,H[0]=e),r.needsUpdate=!0,this._base.call(r,i,t,a),H[0]=null}_check(e,t){const a=e.light,r=a.shadow.camera,i=a.shadow.mapSize.x,o=(r.right-r.left)/2,n=2*o/i;if(e.dirty)return;if(t!==e.scene||t.children!==e.children){e.dirty="first";return}if(o!==e.half||i!==e.size||r.near!==e.near||r.far!==e.far||this.colour!==e.need){e.dirty="size";return}if(_.setFromMatrixPosition(a.matrixWorld),f.setFromMatrixPosition(a.target.matrixWorld),fe.subVectors(_,f).normalize().dot(e.dir)<1-1e-12){e.dirty="sun";return}j(e.dir,M,A,k);const d=(f.dot(A)-e.x)/n,h=(f.dot(k)-e.y)/n;e.ox=Math.round(d),e.oy=Math.round(h),(Math.abs(d-e.ox)>.01||Math.abs(h-e.oy)>.01||Math.abs(e.ox)>e.k||Math.abs(e.oy)>e.k||Math.abs(_.dot(M)-e.d)>.001)&&(e.dirty="box")}_rebuild(e,t,a){const r=e.light,i=r.shadow,o=i.camera,n=i.mapSize.x,d=(o.right-o.left)/2,h=2*d/n,y=Math.min(Math.round(this.margin*n/2),Math.max(0,this.renderer.capabilities.maxTextureSize-n>>1)),S=n+2*y,c=e.proxy,E=c.shadow.camera,D=d+y*h;Object.assign(E,{left:-D,right:D,top:D,bottom:-D,near:o.near,far:o.far}),E.up.copy(o.up),E.updateProjectionMatrix(),c.shadow.mapSize.set(S,S),c.matrixWorld.copy(r.matrixWorld),c.target.matrixWorld.copy(r.target.matrixWorld),c.shadow.updateMatrices(c),e.frustum.copy(c.shadow.getFrustum());const T=ce,Q=e.frustum;let x=this.colour;t.traverse(l=>{l.castShadow&&l.layers.mask&B&&(l.castShadow=!1,T.push(l));const v=!x&&l.receiveShadow&&l.material;v&&(Array.isArray(v)?v.some(G):G(v))&&(!l.geometry||Q.intersectsObject(l))&&(x=!0)}),(!e.rt||e.rt.width!==S||e.colour!==x)&&(e.rt&&e.rt.dispose(),e.rt=new q(S,S,{format:x?ie:ne,minFilter:P,magFilter:P,generateMipmaps:!1}),e.rt.texture.name=`${r.name}.shadowCache`),c.shadow.map=e.rt;try{this._draw(c,t,a)}finally{for(const l of T)l.castShadow=!0;T.length=0}_.setFromMatrixPosition(r.matrixWorld),f.setFromMatrixPosition(r.target.matrixWorld),e.dir.subVectors(_,f).normalize(),j(e.dir,M,A,k),e.x=f.dot(A),e.y=f.dot(k),e.z=f.dot(M),e.d=_.dot(M),e.ox=0,e.oy=0,Object.assign(e,{half:d,size:n,k:y,near:o.near,far:o.far,need:this.colour,colour:x,scene:t,children:t.children}),this.rebuilds[e.dirty]=(this.rebuilds[e.dirty]||0)+1,e.dirty=null}_copy(e){const t=this.renderer,a=t.getContext(),r=t.state,i=t.properties,o=e.size,n=e.k+e.ox,d=e.k+e.oy;r.buffers.depth.setMask(!0),r.buffers.color.setMask(!0),r.bindFramebuffer(a.READ_FRAMEBUFFER,i.get(e.rt).__webglFramebuffer),a.blitFramebuffer(n,d,n+o,d+o,0,0,o,o,e.colour?a.COLOR_BUFFER_BIT|a.DEPTH_BUFFER_BIT:a.DEPTH_BUFFER_BIT,a.NEAREST),r.bindFramebuffer(a.READ_FRAMEBUFFER,i.get(e.light.shadow.map).__webglFramebuffer)}dispose(){const e=this.renderer.shadowMap;e.render===this._render&&(e.render=this._base);for(const t of this._entries.values())delete t.light.shadow.updateMatrices,t.rt&&t.rt.dispose(),t.proxy.dispose();this._entries.clear()}}const H=[null],le=[],ce=[],_=new p,f=new p,fe=new p,M=new p,A=new p,k=new p,pe=new p(0,1,0);export{V as D,z as F,J as M,C as P,ve as S,_e as a,ze as b,ye as c,xe as d,Me as e,be as f,me as g,$ as h,Se as i,j as l,De as m,ge as s};
