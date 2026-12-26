import{P as f}from"./three.module-CTtinNQV.js";import{M as c,f7 as m,y as l,B as v,eY as d,e as p,aj as h,aL as u,aI as w,P as g,cA as y}from"./three.core-CCaHzPab.js";const x=`
varying vec3 vDir;
// by direction only: right for every camera, also the car's reflection probe, which stands metres from the player's camera
void main() { vDir = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }`,i=1024,k=`
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() { gl_FragColor = vec4(h2(floor(gl_FragCoord.xy) - float(${i/2})), 0.0, 0.0, 1.0); }`,b=`
#define HASH_HALF ${i/2}
uniform float uExposure, uGlowAz, uSeed, uClouds, uCloudLit;
varying vec3 vDir;
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
const mat2 ROT = mat2(1.6, 1.2, -1.2, 1.6);
float fbm3(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 3; i++) { s += a * n2(p); p = ROT * p + 17.3; a *= 0.5; } return s / 0.875; }
// the lit deck's value noise reads h2 from a table baked once on this GPU with the same expression (HASH_FS): same values
// (HASH_TEX: when the GPU can render to a float target; otherwise the deck hashes per pixel as before, the same picture)
#ifdef HASH_TEX
uniform highp sampler2D tHash;
float hT(vec2 i) { return texelFetch(tHash, ivec2(i) + HASH_HALF, 0).r; }
float nT(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hT(i), hT(i + vec2(1.0, 0.0)), f.x), mix(hT(i + vec2(0.0, 1.0)), hT(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm3T(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 3; i++) { s += a * nT(p); p = ROT * p + 17.3; a *= 0.5; } return s / 0.875; }
#else
#define nT n2
#define fbm3T fbm3
#endif
vec3 skyAt(vec3 d) {
  d = normalize(d);
  float phi = atan(d.x, -d.z), el = asin(clamp(d.y, -1.0, 1.0));
  float da = abs(mod(phi - uGlowAz + 3.14159265, 6.2831853) - 3.14159265);   // azimuth from the glow (rad)
  float glowA = exp(-da * da / 0.9);
  float e = max(el, 0.0);
  vec3 hor = mix(vec3(0.24, 0.14, 0.125), vec3(0.42, 0.17, 0.085), glowA);
  vec3 mid = mix(vec3(0.21, 0.15, 0.16), vec3(0.26, 0.17, 0.18), glowA);
  vec3 zen = vec3(0.045, 0.038, 0.045);
  vec3 sky = mix(hor, mid, smoothstep(0.0, 0.16, e));
  sky = mix(sky, zen, smoothstep(0.08, 0.46, e));
  sky += vec3(0.12, 0.04, 0.01) * glowA * exp(-e / 0.03) * exp(-da * da / 0.06);  // where the sun went down
  if (uClouds < 0.5 || el < 0.0) return (el < 0.0 ? mix(hor * 0.6, vec3(0.05, 0.04, 0.045), smoothstep(0.0, 0.08, -el)) : sky) * uExposure;
  vec3 col = sky;
  if (uCloudLit < 0.5) {
    // the old puffs (kept for A/B: uCloudLit 0): darker than the sky behind them
    vec2 q = d.xz / pow(d.y + 0.05, 0.8) * 0.95 + vec2(uSeed, -uSeed * 0.7);
    float cluster = n2(q * 0.16 + 5.3) * 0.6 + n2(q * 0.4 - 2.1) * 0.4;
    float body = fbm3(q * 0.85);
    float dens = body * 0.9 + cluster * 0.7 - 0.8;
    float det = n2(q * 3.1 + 4.0) * 0.65 + n2(q * 6.7 - 1.0) * 0.35;
    dens -= (1.0 - det) * 0.1;
    float cov = smoothstep(0.0, 0.05, dens) * smoothstep(0.008, 0.04, e);
    float thick = smoothstep(0.02, 0.3, dens);
    vec3 cc = sky * vec3(0.54, 0.5, 0.54) * (0.7 + 0.45 * det) * (1.0 - 0.35 * thick);
    cc += vec3(0.07, 0.03, 0.01) * glowA * (1.0 - thick) * exp(-e / 0.15);
    return (cov > 0.0 ? mix(sky, cc, cov) : sky) * uExposure;
  }
  // an altostratus / altocumulus deck lit from below by the sun just under the horizon: long soft streaks that run
  // across the glow, warm and bright on their sunward undersides, a pink rim on the thin edges near the glow, cool
  // violet-grey where they turn away; a clear burning gap low over the glow, wisps only overhead (no towers)
  vec2 ax = vec2(sin(uGlowAz), -cos(uGlowAz)), ay = vec2(-ax.y, ax.x);   // toward the glow / across it (xz)
  vec2 w = d.xz / (d.y + 0.07);                                           // the deck in perspective
  // (cost: where the deck is certainly clear, cov is 0 and the colour is the sky, so the work stops as soon as that is
  // known: below e 0.012, or when even the largest density the remaining octaves could add stays under the coverage
  // threshold. The picture is the same as computing it all: value noise never leaves [0, 1].)
  float covE = smoothstep(0.012, 0.06, e);
  if (covE > 0.0) {
  vec2 p = vec2(dot(w, ax) * 1.25, dot(w, ay) * 0.5) + vec2(uSeed, -uSeed * 0.6);  // streaks run across the glow
  p += (vec2(nT(p * 0.45 + 7.1), nT(p * 0.45 + 2.9)) - 0.5) * 1.3;       // domain warp: rolls, not stripes
  float grp = nT(p * 0.17 + 3.7) * 0.42 + nT(p * 0.07 - 1.3) * 0.12 - 0.06;  // groups, clear sky between
  // coverage: patchy, a clear gap low over the glow, thinning overhead
  float gap = glowA * exp(-e / 0.06) * 0.22;
  float c0 = 0.53 + gap + smoothstep(0.25, 0.9, e) * 0.05;
  // fbm4(p), octave by octave: stop once dens cannot lift body over c0 (need: the density body needs to pass c0)
  float need = (c0 - grp) / 0.7 * 0.9375 - 1e-3;
  float s = 0.0, a = 0.5; vec2 pp = p; bool clear = false;
  for (int i = 0; i < 4; i++) { s += a * nT(pp); pp = ROT * pp + 17.3; a *= 0.5; if (s + 2.0 * a - 0.0625 <= need) { clear = true; break; } }
  if (!clear) {
  float dens = s / 0.9375;
  float body = dens * 0.7 + grp;
  float cov = smoothstep(c0, c0 + 0.22, body) * covE;
  if (cov > 0.0) {
  float thick = smoothstep(c0 + 0.05, c0 + 0.4, body);
  // relief: density falling toward the glow = a face the low sun reaches (self-shadowing from the gradient)
  float relief = clamp((dens - fbm3T(p + vec2(0.16, 0.0))) * 5.0 + 0.5, 0.0, 1.0); // (3 octaves: the fine one hardly moves it)
  float nearG = pow(glowA, 1.3);
  vec3 base = mix(vec3(0.16, 0.125, 0.15), vec3(0.075, 0.06, 0.075), thick);                 // cool violet-grey shade
  base = mix(base, sky * vec3(0.9, 0.85, 0.95), 0.45) * (0.75 + 0.55 * relief * relief);
  vec3 litC = mix(vec3(0.5, 0.2, 0.17), vec3(0.95, 0.42, 0.18), nearG);                     // pink overhead, orange at the glow
  float lit = (0.06 + 0.9 * relief * relief * relief) * (0.25 + 0.75 * nearG) * (1.0 - 0.55 * thick) * (0.45 + 0.55 * exp(-e / 0.4));
  vec3 cc = base + litC * lit;
  cc += vec3(1.0, 0.5, 0.32) * cov * (1.0 - cov) * 4.0 * pow(glowA, 3.0) * 0.18 * exp(-e / 0.25); // burning rim
  cc = mix(cc, hor * 0.95, exp(-e * 14.0) * 0.7);                                          // the far deck melts into the haze
  col = mix(sky, cc, cov * 0.92);
  }
  }
  }
  // scud: thin bright wisps low in the gap
  float scK = glowA * exp(-e / 0.05) * smoothstep(0.004, 0.02, e);
  if (scK > 0.01) col += vec3(0.5, 0.2, 0.08) * 0.35 * scK * smoothstep(0.62, 0.85, fbm3T(vec2(dot(w, ax) * 3.0, dot(w, ay) * 0.35) + 11.0));
  return col * uExposure;
}
void main() { gl_FragColor = vec4(skyAt(vDir), 1.0); }`;function T(a){const e=new p(i,i,{type:w,format:u,minFilter:h,magFilter:h,depthBuffer:!1,generateMipmaps:!1});e.texture.name="duskSky.hash";const o=new l({vertexShader:"void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }",fragmentShader:k,depthTest:!1,depthWrite:!1}),t=new c(new g(2,2),o);t.frustumCulled=!1;const s=new d;s.add(t);const r=a.getRenderTarget(),n=new y;return a.setRenderTarget(e),a.render(s,n),a.setRenderTarget(r),o.dispose(),t.geometry.dispose(),e}class _{constructor({scene:e,renderer:o,atmo:t,glowAzimuth:s=0,exposure:r=1,cloudLit:n=!0}){this.cloudLit=n,this.scene=e,this.renderer=o,this.atmo=t,this.glowAzimuth=s,this.exposure=r,this.active=!1,this._ver=-1,this.envRT=null}async load(){this.hashRT=this.renderer&&this.renderer.extensions.has("EXT_color_buffer_float")?T(this.renderer):null,this.uniforms={uExposure:{value:this.exposure},uGlowAz:{value:this.glowAzimuth},uSeed:{value:3.7},uClouds:{value:1},uCloudLit:{value:this.cloudLit?1:0},tHash:{value:this.hashRT?this.hashRT.texture:null}};const e=this._material();return this.mesh=new c(new m(10,64,32),e),this.mesh.name="dusk-sky",this.mesh.renderOrder=-100,this.mesh.frustumCulled=!1,this.mesh.visible=!1,this.scene.add(this.mesh),this}_material(){return new l({uniforms:this.uniforms,defines:this.hashRT?{HASH_TEX:""}:{},vertexShader:x,fragmentShader:b,side:v,depthWrite:!1,depthTest:!1,fog:!1,name:"duskSky"})}wantActive(){const e=Math.asin(this.atmo.sunDir.y);return e<.09&&e>-.14}_apply(e){this.active=e,this.mesh.visible=e,this.atmo.sky&&(this.atmo.sky.visible=!e)}_bake(){const e=new f(this.renderer),o=new d,t=this.mesh.clone();t.material=this.mesh.material.clone(),t.material.uniforms=this.uniforms,t.material.depthTest=!1,t.position.set(0,0,0),t.visible=!0,o.add(t),this.envRT&&this.envRT.dispose(),this.envRT=e.fromScene(o,.02,.1,100),e.dispose(),this.atmo.cubeCam&&this.renderer&&this.atmo.cubeCam.update(this.renderer,o),t.material.dispose(),this.scene.environment=this.envRT.texture,this.scene.environmentIntensity=2;const s=this.atmo.hemi;s&&(s.color.setRGB(.52,.5,.7),s.groundColor.setRGB(.2,.15,.12),s.intensity=1.05),this.atmo.fogParams&&(this.atmo.fogParams.haze=Math.max(this.atmo.fogParams.haze,.0022))}update(){if(!this.mesh)return;const e=this.wantActive();(e!==this.active||e&&this.atmo.version!==this._ver)&&(this._apply(e),this.renderer?.dry?this._ver=-1:(this._ver=this.atmo.version,e&&this._bake()))}}export{_ as DuskSky};
