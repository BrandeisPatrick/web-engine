import{V as s,C as b,dA as z,G as k,dz as M,l as y,a as I,v as _,by as R,bu as L,i as E}from"./three.core-BG5Iv3B7.js";const B=6,S={motes:{count:900,box:[14,7,14],size:[.012,.03],fall:.015,wind:[.12,0,.05],wobble:[.35,.12,.6],stretch:0,spin:0,color:[1,.95,.85],color2:[1,.86,.66],opacity:.8,gain:.5,forward:7,ambient:.35,emissive:0,blink:0,blending:"additive",shape:"dot",minPixels:1.3,fade:[1.2,.72]},pollen:{count:260,box:[18,8,18],size:[.04,.085],fall:-.05,wind:[.35,0,.15],wobble:[.8,.09,.5],stretch:0,spin:0,color:[1,.97,.88],color2:[.96,.92,.7],opacity:.75,gain:.8,forward:5,ambient:.5,emissive:0,blink:0,blending:"additive",shape:"dot",minPixels:1.4,fade:[1.5,.72]},leaves:{count:70,box:[28,10,28],size:[.07,.13],fall:.85,wind:[1.6,0,.5],wobble:[1.1,.22,.35],stretch:0,spin:2.4,color:[.42,.27,.07],color2:[.5,.12,.04],opacity:1,gain:.3,forward:1.2,ambient:1,emissive:0,blink:0,blending:"normal",shape:"leaf",minPixels:1.5,fade:[2,.75]},drizzle:{count:2200,box:[11,8,11],size:[.006,.01],fall:6.2,wind:[.5,0,.2],wobble:[.03,.4,0],stretch:.03,spin:0,color:[.8,.86,1],color2:[1,1,1],opacity:.55,gain:.5,forward:3,ambient:.25,emissive:0,blink:0,blending:"additive",shape:"streak",minPixels:1,fade:[1,.7]},rain:{count:4200,box:[12,9,12],size:[.008,.014],fall:8.5,wind:[1.2,0,.4],wobble:[.02,.5,0],stretch:.045,spin:0,color:[.8,.86,1],color2:[1,1,1],opacity:.6,gain:.55,forward:3,ambient:.3,emissive:0,blink:0,blending:"additive",shape:"streak",minPixels:1,fade:[1,.7]},snow:{count:1800,box:[16,9,16],size:[.018,.04],fall:1.1,wind:[.5,0,.2],wobble:[.5,.18,.2],stretch:0,spin:0,color:[1,1,1],color2:[.9,.94,1],opacity:.85,gain:.45,forward:1.5,ambient:1,emissive:0,blink:0,blending:"normal",shape:"dot",minPixels:1.3,fade:[1,.72]},embers:{count:160,box:[12,7,12],size:[.015,.035],fall:-.7,wind:[.4,0,.1],wobble:[.6,.3,.4],stretch:.02,spin:0,color:[1,.42,.08],color2:[1,.7,.2],opacity:1,gain:0,forward:0,ambient:0,emissive:9,blink:1.3,blending:"additive",shape:"dot",minPixels:1.3,fade:[1,.72]},fireflies:{count:90,box:[22,2.6,22],size:[.05,.08],fall:0,wind:[.08,0,.05],wobble:[1.6,.07,.35],stretch:0,spin:0,color:[.78,1,.3],color2:[1,.9,.3],opacity:1,gain:0,forward:0,ambient:0,emissive:10,blink:.45,blending:"additive",shape:"dot",minPixels:1.6,fade:[1.5,.75]}},v={dot:0,streak:1,leaf:2},A=["preset","count","budget","box","size","fall","wind","wobble","stretch","spin","color","color2","opacity","gain","forward","ambient","emissive","blink","blending","shape","minPixels","fade","lights","atmosphere","seed"],T=`
attribute vec4 iSeed;
uniform float uTime, uFall, uStretch, uSpin, uMinPx, uPxAngle, uOpacity, uGain, uForward, uEmissive, uBlink;
uniform vec3 uCam, uBox, uWind, uWobble, uColor, uColor2, uSunDir, uSunCol, uAmbient;
uniform vec2 uSize, uFade;
#if AIR_LIGHTS > 0
uniform vec4 uLightPos[ AIR_LIGHTS ]; // xyz, range (0 = unused)
uniform vec3 uLightCol[ AIR_LIGHTS ];
#endif
varying vec2 vUv;
varying vec4 vCol;
void main() {
  vec3 box2 = uBox * 2.0;
  float ph = iSeed.w * 6.2831853;
  // home point, carried by the wind and its own fall speed, with a slow wobble; then wrapped into the camera's box
  vec3 vel = uWind + vec3( 0.0, - uFall * ( 0.75 + 0.5 * fract( iSeed.w * 5.3 ) ), 0.0 );
  float wt = uTime * uWobble.y * 6.2831853;
  vec3 wob = vec3( sin( wt * ( 0.7 + 0.6 * iSeed.x ) + ph ), sin( wt * ( 0.5 + 0.7 * iSeed.y ) + ph * 1.7 ) * uWobble.z, cos( wt * ( 0.6 + 0.8 * iSeed.z ) + ph * 2.3 ) ) * uWobble.x;
  vec3 p = iSeed.xyz * box2 + vel * uTime + wob;
  vec3 rel = mod( p - uCam + uBox, box2 ) - uBox;
  vec3 world = uCam + rel;
  vec4 mv = viewMatrix * vec4( world, 1.0 );
  float dist = length( mv.xyz );

  // size, never under uMinPx pixels (drawn that size and dimmed instead: no sub-pixel flicker)
  float size = mix( uSize.x, uSize.y, fract( iSeed.w * 7.31 ) );
  float sMin = dist * uPxAngle * uMinPx;
  float dim = min( 1.0, size / max( sMin, 1e-6 ) );
  float w = max( size, sMin );

  // the quad's axes in view space: along the motion for streaks, a spinning axis for leaves, upright otherwise
  vec2 axis = vec2( 0.0, 1.0 );
  float len = w;
  float flat_ = 1.0;
  #if AIR_SHAPE == 1
    vec3 vv = ( viewMatrix * vec4( vel, 0.0 ) ).xyz;
    float sp = length( vv.xy );
    if ( sp > 1e-4 ) axis = vv.xy / sp;
    len = w + sp * uStretch;
    dim *= w / len * 2.0 + 0.25; // a longer streak spreads the same drop over more pixels
  #elif AIR_SHAPE == 2
    float a = ph + uTime * uSpin * ( iSeed.x - 0.5 ) * 2.0;
    axis = vec2( sin( a ), cos( a ) );
    flat_ = 0.25 + 0.75 * abs( cos( uTime * uSpin * 0.8 * ( 0.6 + iSeed.y ) + ph ) ); // tumbling: edge-on now and then
    len = w * 1.7;
  #endif
  vec2 side = vec2( axis.y, - axis.x );
  mv.xy += side * position.x * w * flat_ + axis * position.y * len;
  gl_Position = projectionMatrix * mv;
  vUv = position.xy + 0.5;

  // fades: none in the camera's face, none popping in at the box's faces
  vec3 e = abs( rel ) / uBox;
  float fade = smoothstep( uFade.x * 0.35, uFade.x, dist ) * ( 1.0 - smoothstep( uFade.y, 1.0, max( e.x, max( e.y, e.z ) ) ) );

  // light: sky ambient, the sun with a lobe toward it, the point lights; or its own glow
  vec3 V = normalize( world - cameraPosition );
  float lobe = pow( max( dot( V, uSunDir ), 0.0 ), 6.0 );
  vec3 light = uAmbient + uSunCol * ( 1.0 + uForward * lobe );
  #if AIR_LIGHTS > 0
  for ( int i = 0; i < AIR_LIGHTS; i ++ ) {
    vec3 d = uLightPos[ i ].xyz - world;
    float r2 = dot( d, d ), R = uLightPos[ i ].w;
    float k = clamp( 1.0 - r2 / max( R * R, 1e-4 ), 0.0, 1.0 );
    light += uLightCol[ i ] * ( k * k / ( 1.0 + r2 ) );
  }
  #endif
  vec3 base = mix( uColor, uColor2, fract( iSeed.w * 3.7 ) );
  float blink = uBlink > 0.0 ? pow( 0.5 + 0.5 * sin( uTime * uBlink * 6.2831853 * ( 0.6 + 0.8 * iSeed.y ) + ph * 3.1 ), 3.0 ) : 1.0;
  vCol = vec4( base * ( light * uGain + uEmissive * blink ), uOpacity * dim * fade );
}`,F=`
varying vec2 vUv;
varying vec4 vCol;
void main() {
  vec2 c = vUv - 0.5;
  #if AIR_SHAPE == 1
    float a = ( 1.0 - smoothstep( 0.1, 0.5, abs( c.x ) ) ) * ( 1.0 - smoothstep( 0.2, 0.5, abs( c.y ) ) );
  #elif AIR_SHAPE == 2
    float a = 1.0 - smoothstep( 0.42, 0.5, length( c * vec2( 1.0, 1.0 ) ) + 0.12 * abs( c.x ) );
  #else
    float r = length( c ) * 2.0;
    float a = 1.0 - smoothstep( 0.0, 1.0, r );
    a *= a;
  #endif
  a *= vCol.a;
  if ( a < 0.002 ) discard;
  gl_FragColor = vec4( vCol.rgb, a );
}`;function G(h){let t=h>>>0;return()=>{t=t+1831565813>>>0;let e=t;return e=Math.imul(e^e>>>15,e|1),e^=e+Math.imul(e^e>>>7,e|61),((e^e>>>14)>>>0)/4294967296}}const u=(h,t,e)=>{if(!Array.isArray(h)||h.length!==t||h.some(a=>!Number.isFinite(a)))throw new Error(`AirParticles: ${e} must be ${t} numbers`);return h};class p{constructor(t={}){for(const r in t)if(!A.includes(r))throw new Error(`AirParticles: unknown option '${r}' (options: ${A.join(", ")})`);const e=t.preset??"motes",a=S[e];if(!a)throw new Error(`AirParticles: unknown preset '${e}' (presets: ${Object.keys(S).join(", ")})`);const i={...a,...t};if(!(i.shape in v))throw new Error(`AirParticles: unknown shape '${i.shape}' (shapes: ${Object.keys(v).join(", ")})`);if(i.blending!=="additive"&&i.blending!=="normal")throw new Error(`AirParticles: blending must be 'additive' or 'normal', not '${i.blending}'`);const n=Math.min(1,Math.max(0,t.budget??1)),o=Math.min(B,Math.max(0,Math.floor(t.lights??0)));this.preset=e,this.count=Math.max(0,Math.round(i.count*n)),this.time=0,this.atmosphere=t.atmosphere||null,this.gain=i.gain,this.ambient=i.ambient,this.sunDir=new s(.3,.6,.4).normalize(),this.sunColor=new b(1,.95,.85),this.ambientColor=new b(.5,.6,.8),this.maxLights=o;const l=G((t.seed??1)*7919+13),c=Math.max(1,this.count),f=new Float32Array(c*4);for(let r=0;r<f.length;r++)f[r]=l();const d=new z;d.setAttribute("position",new k(new Float32Array([-.5,-.5,0,.5,-.5,0,.5,.5,0,-.5,.5,0]),3)),d.setIndex([0,1,2,0,2,3]),d.setAttribute("iSeed",new M(f,4)),d.instanceCount=this.count;const m=this.uniforms={uTime:{value:0},uFall:{value:i.fall},uStretch:{value:i.stretch},uSpin:{value:i.spin},uMinPx:{value:i.minPixels},uPxAngle:{value:2*Math.tan(27.5*Math.PI/180)/1080},uOpacity:{value:i.opacity},uGain:{value:1},uForward:{value:i.forward},uEmissive:{value:i.emissive},uBlink:{value:i.blink},uCam:{value:new s},uBox:{value:new s(...u(i.box,3,"box"))},uWind:{value:new s(...u(i.wind,3,"wind"))},uWobble:{value:new s(...u(i.wobble,3,"wobble"))},uColor:{value:new s(...u(i.color,3,"color"))},uColor2:{value:new s(...u(i.color2,3,"color2"))},uSunDir:{value:this.sunDir.clone()},uSunCol:{value:new s},uAmbient:{value:new s},uSize:{value:new y(...u(i.size,2,"size"))},uFade:{value:new y(...u(i.fade,2,"fade"))}};o&&(m.uLightPos={value:Array.from({length:o},()=>new I)},m.uLightCol={value:Array.from({length:o},()=>new s)});const C=new _({uniforms:m,vertexShader:T,fragmentShader:F,defines:{AIR_LIGHTS:o,AIR_SHAPE:v[i.shape]},transparent:!0,depthWrite:!1,toneMapped:!1,fog:!1,blending:i.blending==="additive"?R:L});this.mesh=new E(d,C),this.mesh.name=`air-${e}`,this.mesh.frustumCulled=!1,this.mesh.renderOrder=20,this.mesh.visible=this.count>0,this.mesh.onBeforeRender=(r,H,P)=>{const w=r.getRenderTarget(),g=w?w.height:r.domElement.height,x=P.projectionMatrix.elements[5];g>0&&x>0&&(m.uPxAngle.value=2/(x*g))},this._light()}_light(){const t=this.atmosphere,e=this.uniforms;t&&(t.lightDir&&this.sunDir.copy(t.lightDir),t.sun&&this.sunColor.copy(t.sun.color).multiplyScalar(t.sun.intensity/Math.PI),t.hemi&&this.ambientColor.copy(t.hemi.color).multiplyScalar(Math.max(t.hemi.intensity,.02)*2)),e.uSunDir.value.copy(this.sunDir),e.uSunCol.value.set(this.sunColor.r,this.sunColor.g,this.sunColor.b),e.uAmbient.value.set(this.ambientColor.r,this.ambientColor.g,this.ambientColor.b).multiplyScalar(this.ambient),e.uGain.value=this.gain}update(t,e){return this.time+=t,this.uniforms.uTime.value=this.time,e&&e.getWorldPosition(this.uniforms.uCam.value),this._light(),this}setLights(t){const e=this.uniforms.uLightPos,a=this.uniforms.uLightCol;if(!e)return this;const i=p._c||(p._c=new b);for(let n=0;n<this.maxLights;n++){const o=t&&t[n];if(!o){e.value[n].set(0,0,0,0),a.value[n].set(0,0,0);continue}const l=o.position;Array.isArray(l)?e.value[n].set(l[0],l[1],l[2],o.range??12):e.value[n].set(l.x,l.y,l.z,o.range??12),Array.isArray(o.color)?i.setRGB(o.color[0],o.color[1],o.color[2]):o.color&&o.color.isColor?i.copy(o.color):i.set(o.color??16777215);const c=o.intensity??1;a.value[n].set(i.r*c,i.g*c,i.b*c)}return this}setWind(t,e,a){return this.uniforms.uWind.value.set(t,e,a),this}dispose(){this.mesh.geometry.dispose(),this.mesh.material.dispose(),this.mesh.parent&&this.mesh.parent.remove(this.mesh)}}export{p as A,B as a,S as b};
