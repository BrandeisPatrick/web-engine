import{P as x}from"./three.module-Dt1S_jJM.js";import{cB as S,bz as b,S as P}from"./three.core-BG5Iv3B7.js";const y=`
float wHash(vec2 p) { p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
float wNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wHash(i), wHash(i + vec2(1.0, 0.0)), f.x), mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float wPuddle(vec2 p, float bias, float cover) {
  float n = wNoise(p * 0.11) * 0.64 + wNoise(p * 0.37 + 17.3) * 0.28 + wNoise(p * 0.9 + 3.1) * 0.08;
  return smoothstep(1.0 - cover, 1.0 - cover + 0.09, n + bias);
}
`;function w(e,s,f,n){const o=e.onBeforeCompile,r=e.customProgramCacheKey?e.customProgramCacheKey.bind(e):()=>"";e.onBeforeCompile=(t,c)=>{o&&o.call(e,t,c),Object.assign(t.uniforms,f),t.vertexShader=t.vertexShader.replace("#include <common>",`#include <common>
varying vec3 vWetP;`).replace("#include <project_vertex>",`#include <project_vertex>
vWetP = (modelMatrix * vec4(transformed, 1.0)).xyz;`);const l=s==="road";t.fragmentShader=t.fragmentShader.replace("#include <common>",`#include <common>
varying vec3 vWetP;
uniform float uWet; uniform float uWetCover;
${y}`).replace("#include <map_fragment>",`#include <map_fragment>
float wetK = uWet, wetP = 0.0, wetUp = 1.0;
{
${l?`  float wAd = abs(vRoad.x), wHw = vRoad.z;
  // water runs to the kerbs (not across a junction box, where there is no kerb: the road shader's own box mask)
  float wDP = vRoad.y - vInt.x, wDN = vInt.z - vRoad.y, wDI = min(wDP, wDN), wRA = abs(wDP < wDN ? vInt.y : vInt.w);
  float wBox = mix(1.0, smoothstep(wRA - 0.4, wRA + 1.0, wDI), step(0.01, wRA));
  float gutter = wHw > 0.5 ? smoothstep(wHw - 1.4, wHw - 0.15, wAd) * wBox : 0.0;
  float lanePos = fract(wAd / 3.3);
  float track = (1.0 - smoothstep(0.08, 0.3, abs(abs(lanePos - 0.5) - 0.24))) * 0.12; // ruts hold water
  wetP = wPuddle(vWetP.xz, gutter * 0.5 + track, uWetCover) * wetK; // standing water mostly in the gutters
  diffuseColor.rgb *= mix(1.0, 0.58, wetK);   // damp asphalt
  diffuseColor.rgb *= 0.7 + 0.55 * wNoise(vWetP.xz * 0.05 + 11.0);   // large tonal patches (resurfacing, old oil)
  diffuseColor.rgb *= 1.0 - 0.35 * wetP;      // standing water`:`  wetUp = smoothstep(0.75, 0.95, abs(dot(normalize(vNormal), normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz))));
  wetP = wPuddle(vWetP.xz * 1.2 + 41.0, -0.02, uWetCover) * wetK * wetUp;
  diffuseColor.rgb *= mix(1.0, 0.55, wetK * wetUp);
  // city grime on the flags: large stains, dark drip lines near the kerb, chewing-gum spots (breaks the tile repeat)
  float stain = wNoise(vWetP.xz * 0.23 + 7.0) * 0.6 + wNoise(vWetP.xz * 0.9 + 2.0) * 0.4;
  vec2 gq = vWetP.xz * 14.0; float gum = step(0.985, wHash(floor(gq))) * (1.0 - smoothstep(0.18, 0.32, length(fract(gq) - 0.5)));
  diffuseColor.rgb *= mix(1.0, (0.62 + 0.6 * stain) * (1.0 - 0.45 * gum), wetUp);
  diffuseColor.rgb *= 1.0 - 0.3 * wetP;`}
}`).replace("#include <metalnessmap_fragment>",`#include <metalnessmap_fragment>
roughnessFactor = mix(roughnessFactor, ${l?"0.42 * roughnessFactor + 0.08":"mix(roughnessFactor, 0.42 * roughnessFactor + 0.07, wetUp)"}, wetK);
roughnessFactor = mix(roughnessFactor, 0.06, wetP); // puddles: glossy, not a mirror (rain-dimpled)
#ifdef ENGINE_GBUFFER
engineGbRoughness = roughnessFactor;
#endif`),t.fragmentShader.includes("mapN.xy *= normalScale;")?t.fragmentShader=t.fragmentShader.replace("mapN.xy *= normalScale;","mapN.xy *= normalScale * 1.6 * (1.0 - wetP) * (1.0 - 0.3 * wetK * wetUp); /* asphalt relief survives the damp */"):t.fragmentShader.includes("mapN.xy *= normalScale * cFlat;")&&(t.fragmentShader=t.fragmentShader.replace("mapN.xy *= normalScale * cFlat;","mapN.xy *= normalScale * 1.8 * cFlat * (1.0 - wetP) * (1.0 - 0.3 * wetK * wetUp); // slab joints and wear catch the light"))},e.customProgramCacheKey=()=>`${r()}|nyc-wet-${s}-1`,n&&(e.envMap=n,e.envMapIntensity=s==="road"?.6:.4),e.needsUpdate=!0}function N(e,s=7){const o=document.createElement("canvas");o.width=512,o.height=256;const r=o.getContext("2d"),t=r.createLinearGradient(0,0,0,256);t.addColorStop(0,"#05060a"),t.addColorStop(.25,"#12131a"),t.addColorStop(.42,"#2a2420"),t.addColorStop(.5,"#4a3626"),t.addColorStop(.56,"#100c09"),t.addColorStop(1,"#030303"),r.fillStyle=t,r.fillRect(0,0,512,256);let c=s>>>0;const l=()=>{c=c+1831565813>>>0;let a=c;return a=Math.imul(a^a>>>15,a|1),a^=a+Math.imul(a^a>>>7,a|61),((a^a>>>14)>>>0)/4294967296},g=["#ffb46a","#ffd9a0","#ff5a3c","#3cc8ff","#ff4fd0","#fff1d6","#9cff6a","#ffcf3a"];r.globalCompositeOperation="lighter";for(let a=0;a<220;a++){const p=l()*512,d=256*(.2+l()*.31),i=4+l()*18,u=r.createRadialGradient(p,d,0,p,d,i);u.addColorStop(0,g[l()*g.length|0]),u.addColorStop(1,"rgba(0,0,0,0)"),r.globalAlpha=.25+l()*.55,r.fillStyle=u,r.fillRect(p-i,d-i,2*i,2*i)}r.globalAlpha=1,r.globalCompositeOperation="source-over";const m=new S(o);m.mapping=b,m.colorSpace=P;const v=new x(e),h=v.fromEquirectangular(m);return v.dispose(),m.dispose(),h.texture}function R(e,{wet:s=1,cover:f=.3,env:n=null}={}){const o={uWet:{value:s},uWetCover:{value:f}};return e.mat&&e.mat.road&&w(e.mat.road,"road",o,n),e.mat&&e.mat.concrete&&w(e.mat.concrete,"sidewalk",o,n),e.mat&&e.mat.walk&&w(e.mat.walk,"sidewalk",o,n),{uniforms:o,env:n}}export{N as makeCityEnv,R as makeStreetsWet};
