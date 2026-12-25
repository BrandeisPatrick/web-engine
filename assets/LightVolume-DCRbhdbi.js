import{S,a as b}from"./three.module-CTtinNQV.js";import{q as I,U as z,K as T,ae as M,b$ as E}from"./three.core-CCaHzPab.js";const f=4;class R extends E{clone(){return this}}let r=null;function y(){if(r)return r;const i=new R(new Uint8Array(8),1,1,2);i.format=I,i.type=z,i.minFilter=i.magFilter=T,i.wrapS=i.wrapT=i.wrapR=M,i.generateMipmaps=!1,i.unpackAlignment=1,i.name="engineLvTex",i.needsUpdate=!0;const e=a=>new Float32Array(a),t=f;return r={tex:i,box:e(4*t),at:e(4*t),skyW:e(4*t),sunW:e(4*t),lean:e(4*t),tint:e(4*t),size:e(4),sun:e(4),up:e(t)},r.uniforms={engineLvTex:{value:i},engineLvBox:{value:r.box},engineLvAt:{value:r.at},engineLvSkyW:{value:r.skyW},engineLvSunW:{value:r.sunW},engineLvLean:{value:r.lean},engineLvTint:{value:r.tint},engineLvSize:{value:r.size},engineLvSun:{value:r.sun},engineLvUp:{value:r.up}},p(),r}function p(){for(let i=0;i<f;i++)r.box.set([0,0,1,0],i*4),r.at.set([-1,-1,0,1],i*4);r.size.set([1,1,.5,0]),r.sun.fill(0)}function G(){return y().uniforms}const u=f,m=[.35,.9],N=`
#define ENGINE_LIGHT_VOLUME
uniform highp sampler3D engineLvTex;
uniform vec4 engineLvBox[ ${u} ];  // a box: x0, z0 (world), 1 / cell, its first texel along x in the texture
uniform vec4 engineLvAt[ ${u} ];   // its cells along x and z and its layers (count - 1), 1 / log( base )
uniform vec4 engineLvSkyW[ ${u} ]; // the bounce's components to the radiance under the sky, and a bias
uniform vec4 engineLvSunW[ ${u} ]; // ... and under the sun, at this hour
uniform vec4 engineLvLean[ ${u} ]; // the sun's bounce leans to this side, at this hour; w: the lowest layer's height (world)
uniform vec4 engineLvTint[ ${u} ]; // the bounce's colour; w: 1 / rise
uniform vec4 engineLvSize;         // 1 / the texture's width, height and depth; 1 / edge (m)
uniform float engineLvUp[ ${u} ];  // how far above itself a face looking up reads, below itself one looking down (m)
uniform vec4 engineLvSun;          // the sun's light (0 while the key light is not the sun); w: how much of the stored light applies (1 by day, 0 at night)
// A surface reads the air half a cell off it along its normal (a wall: the street's points, not the building's) and
// engineLvUp m above or below itself (0.25; more in a region with decks, so that a deck's top reads above the slab); a
// tree's leaves and bark 2 m further: the air beside the crown, not the points inside it, which the grid cannot follow.
#ifdef VEG_LIGHTING
	#define ENGINE_LV_FAR 2.0
#else
	#define ENGINE_LV_FAR 0.0
#endif
// The stored light at p for a surface facing n (world): 0 where no box is, up to 1 inside one; the two texels and the box
float engineLvRead( vec3 p, vec3 n, out vec4 t0, out vec4 t1, out int box ) {
	float k = 0.0; vec3 uvw = vec3( 0.0 ); box = 0; t0 = vec4( 0.0 ); t1 = vec4( 0.0 );
	for ( int i = 0; i < ${u}; i ++ ) {
		vec4 b = engineLvBox[ i ], a = engineLvAt[ i ];
		vec2 g = ( p.xz - b.xy ) * b.z;
		vec2 e = min( g, a.xy - g ) / b.z * engineLvSize.w;
		float ki = clamp( min( e.x, e.y ), 0.0, 1.0 );
		if ( ki > k ) {
			k = ki; box = i;
			g = clamp( g + n.xz * ( 0.5 + ENGINE_LV_FAR * b.z ), vec2( 0.0 ), a.xy );
			float l = clamp( log( max( ( p.y + ( engineLvUp[ i ] + ENGINE_LV_FAR ) * n.y - engineLvLean[ i ].w ) * engineLvTint[ i ].w + 1.0, 0.01 ) ) * a.w, 0.0, a.z );
			uvw = vec3( ( b.w + g.x + 0.5 ) * engineLvSize.x, ( g.y + 0.5 ) * engineLvSize.y, ( l + 0.5 ) * engineLvSize.z );
		}
	}
	k *= k * ( 3.0 - 2.0 * k ) * engineLvSun.w;
	if ( k > 0.0 ) { t0 = texture( engineLvTex, uvw ); t1 = texture( engineLvTex, uvw + vec3( 0.0, 0.0, 0.5 ) ); }
	return k;
}
// The share of the open sky's light (on a face looking up) that a face looking along n gets
float engineLvSeen( vec4 t0, vec4 t1, vec3 n ) {
	vec2 q = n.xz * n.xz;
	float side = 0.5 * ( q.x * ( n.x > 0.0 ? t0.g : t0.b ) + q.y * ( n.z > 0.0 ? t0.a : t1.r ) ) / max( q.x + q.y, 1e-4 );
	return clamp( side + n.y * ( n.y > 0.0 ? t0.r - side : side ), 0.0, 1.0 );
}
`,A=`#if defined( RE_IndirectDiffuse )
	vec3 engineLvN = inverseTransformDirection( geometryNormal, viewMatrix ), engineLvDir = geometryNormal;
	vec3 engineLvShare = vec3( 1.0 ), engineLvBack = vec3( 0.0 ), engineLvSunBack = vec3( 0.0 );
	vec4 engineLvT0, engineLvT1; int engineLvI;
	float engineLvK = engineLvRead( ( vec4( geometryPosition, 0.0 ) * viewMatrix ).xyz + cameraPosition, engineLvN, engineLvT0, engineLvT1, engineLvI );
	if ( engineLvK > 0.0 ) {
		float engineLvV = engineLvSeen( engineLvT0, engineLvT1, engineLvN );
		// what is not sky sends back: of the sky's light (a share of it), of the sun's (as light on a face that sees no sky)
		engineLvBack = engineLvTint[ engineLvI ].rgb * max( dot( engineLvT1.gba, engineLvSkyW[ engineLvI ].xyz ) + engineLvSkyW[ engineLvI ].w, 0.0 );
		engineLvSunBack = engineLvTint[ engineLvI ].rgb * PI * engineLvSun.rgb * max( dot( engineLvT1.gba, engineLvSunW[ engineLvI ].xyz ) + engineLvSunW[ engineLvI ].w, 0.0 );
		engineLvShare = engineLvV + ( 1.0 - engineLvV ) * engineLvBack; // of the open sky's light: seen, and sent back
		vec3 engineLvE = ( 1.0 - engineLvV ) * max( 1.0 + dot( engineLvLean[ engineLvI ].xyz, engineLvN ), 0.0 ) * engineLvSunBack;
		#if ( NUM_HEMI_LIGHTS > 0 )
			engineLvE += hemisphereLights[ 0 ].skyColor * engineLvShare;
		#endif
		irradiance = mix( irradiance, engineLvE, engineLvK );
		engineLvShare = mix( vec3( 1.0 ), engineLvShare, engineLvK );
		engineLvDir = normalize( mix( geometryNormal, viewMatrix[ 1 ].xyz, 0.999 * engineLvK ) ); // the environment's light on a face looking up
	}
#endif
`,U=`#if defined( RE_IndirectSpecular )
	if ( engineLvK > 0.0 ) {
		// the mirror light: the sky where the mirrored ray would see it, else what the surfaces around send
		vec3 engineLvR = inverseTransformDirection( reflect( - geometryViewDir, geometryNormal ), viewMatrix );
		float engineLvM = mix( 1.0, clamp( engineLvSeen( engineLvT0, engineLvT1, engineLvR ) / ( 0.51 + 0.5 * engineLvR.y ), 0.0, 1.0 ), engineLvK );
		vec3 engineLvAround = engineLvBack * iblIrradiance + engineLvSunBack * max( 1.0 + dot( engineLvLean[ engineLvI ].xyz, engineLvR ), 0.0 );
		#if ( NUM_HEMI_LIGHTS > 0 )
			engineLvAround += engineLvBack * hemisphereLights[ 0 ].skyColor;
		#endif
		radiance = radiance * engineLvM + engineLvAround * RECIPROCAL_PI * ( 1.0 - engineLvM );
		clearcoatRadiance *= engineLvM;
		iblIrradiance *= engineLvShare;
	}
#endif
`,x=`#if defined( RE_IndirectSpecular )
	vec3 radiance = vec3( 0.0 );`,k="iblIrradiance += getIBLIrradiance( geometryNormal );";let L=null;function V(){if(L!==null)return L;const i=S,e=(a,n)=>typeof a=="string"&&a.includes(n)&&a.indexOf(n)===a.lastIndexOf(n);if(!e(i.lights_fragment_begin,x)||!e(i.lights_fragment_maps,k)||typeof i.lights_fragment_end!="string"||typeof i.lights_pars_begin!="string"||!i.lights_fragment_begin.includes("vec3 geometryPosition = - vViewPosition;"))return console.warn("[render] light volume: three.js light chunks changed, the stored light is off"),L=!1;i.lights_pars_begin+=N,i.lights_fragment_begin=i.lights_fragment_begin.replace(x,A+x),i.lights_fragment_maps=i.lights_fragment_maps.replace(k,"iblIrradiance += getIBLIrradiance( engineLvDir );"),i.lights_fragment_end=U+i.lights_fragment_end;const t=y().uniforms;for(const a in b){const n=b[a].uniforms;n&&n.hemisphereLights&&!n.engineLvTex&&Object.assign(n,t)}return L=!0}const B=async i=>{const e=new Uint8Array(i);return e[0]===31&&e[1]===139?new Uint8Array(await new Response(new Blob([e]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()):e};class ${constructor(e={}){this.regions=(e.regions||[]).slice(0,f),this.tier=e.tier||"desktop",this.offset=e.offset||{x:0,z:0},this.edge=e.edge??32,this.loaded=[],this.stats={fetched:0,texture:0},this._sh=y(),this._on=!0}async load(){return this._loading||(this._loading=Promise.all(this.regions.map(async e=>{try{const t=await(await fetch(`${e}-${this.tier}.json`)).json(),a=new URL(t.data,new URL(`${e}-${this.tier}.json`,location.href)),n=await(await fetch(a)).arrayBuffer(),g=await B(n),o=this.loaded[0];if(g.length!==t.nx*t.nz*t.layers*8)throw new Error("size");this.stats.fetched+=n.byteLength,this.loaded.push({...t,texels:g}),this._pack()}catch(t){console.warn(`[render] light volume: ${e} (${this.tier}) not loaded`,t)}}))),this._loading}_pack(){const e=this._sh,t=this.loaded,a=t.reduce((s,h)=>s+h.nx,0),n=Math.max(...t.map(s=>s.nz)),g=Math.max(...t.map(s=>s.layers)),o=2*g,l=new Uint8Array(a*n*o*4);let d=0;for(const s of t){for(let h=0;h<2*s.layers;h++)for(let v=0;v<s.nz;v++)l.set(s.texels.subarray((h*s.nz+v)*s.nx*4,(h*s.nz+v+1)*s.nx*4),(((h<s.layers?h:h-s.layers+g)*n+v)*a+d)*4);s.at=d,d+=s.nx}e.tex.dispose(),e.tex.image={data:l,width:a,height:n,depth:o},e.tex.needsUpdate=!0,this.stats.texture=l.length,this._boxes()}_boxes(){const e=this._sh,t=this.loaded,a=e.tex.image;p(),this._hour=NaN,!(!this._on||!t.length)&&(t.forEach((n,g)=>{e.box.set([n.box[0]-this.offset.x,n.box[1]-this.offset.z,1/n.cell,n.at],g*4),e.at.set([n.nx-1,n.nz-1,n.layers-1,1/Math.log(n.base)],g*4),e.skyW.set([...n.sky.map((o,l)=>o*n.range[l]),n.sky.reduce((o,l,d)=>o+l*n.lo[d],0)],g*4),e.tint.set([...n.tint,1/n.rise],g*4),e.lean[g*4+3]=n.y0+n.lift,e.up[g]=n.up??.25}),e.size.set([1/a.width,1/a.height,1/a.depth,1/this.edge]))}get enabled(){return this._on}set enabled(e){this._on=!!e,this._boxes()}update(e){const t=this._sh,a=e.sun,n=e.lightDir.distanceToSquared(e.sunDir)<1e-6?a.intensity:0;t.sun[0]=a.color.r*n,t.sun[1]=a.color.g*n,t.sun[2]=a.color.b*n;const g=Math.min(1,Math.max(0,(e.darkness-m[0])/(m[1]-m[0])));t.sun[3]=this._on&&this.loaded.length?1-g*g*(3-2*g):0,!(e.hours===this._hour||!this._on)&&(this._hour=e.hours,this.loaded.forEach((o,l)=>{const d=o.sun.length-1,s=Math.min(1,Math.max(0,(e.hours-o.day[0])/(o.day[1]-o.day[0])))*d,h=Math.min(d-1,Math.floor(s)),v=s-h;let w=0;for(let c=0;c<3;c++){const _=o.sun[h][c]*(1-v)+o.sun[h+1][c]*v;t.sunW[l*4+c]=_*o.range[c],w+=_*o.lo[c],t.lean[l*4+c]=o.lean[h][c]*(1-v)+o.lean[h+1][c]*v}t.sunW[l*4+3]=w}))}dispose(){p(),this.loaded=[],this._sh.tex.dispose(),this._sh.tex.image={data:new Uint8Array(8),width:1,height:1,depth:2},this._sh.tex.needsUpdate=!0}}export{f as LIGHT_VOLUME_MAX,$ as LightVolume,V as installLightVolumeChunks,G as lightVolumeUniforms};
