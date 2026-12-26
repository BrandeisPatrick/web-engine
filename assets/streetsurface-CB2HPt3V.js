import{cY as R,q as _,b as K,aj as A,ae as U,cC as O,af as $}from"./three.core-CCaHzPab.js";const E=`
varying vec3 vStP;
uniform float uStK; uniform float uGridAngle; uniform sampler2D uDirMap; uniform vec4 uDirBox;
float sHash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); } // small multipliers: stable at city-scale coordinates
vec2 sHash2(vec2 p) { return vec2(sHash(p), sHash(p + 19.19)); }
float sNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(sHash(i), sHash(i + vec2(1.0, 0.0)), f.x), mix(sHash(i + vec2(0.0, 1.0)), sHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
// distance to the nearest Voronoi edge (F2 - F1 approximation) and the cell id
vec3 sVoronoi(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  float d1 = 8.0, d2 = 8.0; vec2 id = vec2(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)), o = sHash2(i + g) * 0.8 + 0.1;
    float d = length(g + o - f);
    if (d < d1) { d2 = d1; d1 = d; id = i + g; } else if (d < d2) d2 = d;
  }
  return vec3(d2 - d1, id);
}
// three's perturbNormalArb (bumpmap_pars_fragment) under its own name: dHdxy = screen-space height derivatives
vec3 sBump(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDir) {
  vec3 vSigmaX = normalize(dFdx(surf_pos.xyz)), vSigmaY = normalize(dFdy(surf_pos.xyz)), vN = surf_norm;
  vec3 R1 = cross(vSigmaY, vN), R2 = cross(vN, vSigmaX);
  float fDet = dot(vSigmaX, R1) * faceDir;
  vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2);
  vec3 b = abs(fDet) * surf_norm - vGrad; float d = dot(b, b); return d > 0.0 ? b * inversesqrt(d) : surf_norm; // (edge on: 0 / 0)
}
`,V=`
{ // ---- nyc street surface (streetsurface.js)
  vec2 P = vStP.xz;
  float n1 = sNoise(P * 1.43), n2 = sNoise(P * 0.27 + 7.1), n3 = sNoise(P * 0.057 + 3.3), n4 = sNoise(P * 0.0143 + 9.2);
  // ages of asphalt: large resurfaced areas (blacker, finer) next to old grey wearing course
  float age = smoothstep(0.35, 0.7, n4 * 0.7 + n3 * 0.3);
  vec3 c = diffuseColor.rgb;
  c *= mix(0.72, 1.12, age) * (0.84 + 0.2 * n3 + 0.1 * n2 + 0.06 * n1);
  c = mix(c, vec3(dot(c, vec3(0.333))), 0.35 * age);                   // old asphalt: grey, the binder gone
  // cracks: long meandering ones (iso-lines of a warped noise field), some overbanded with tar (black, glossy, a hair
  // raised), and alligator cracking (Voronoi edges, 0.9 m cells) only in a few tired patches
  // (both are multiplied by longZone: its noise runs only where that is non-zero)
  float longZone = smoothstep(0.3, 0.55, sNoise(P * 0.045 + 5.0) * 0.7 + age * 0.3);
  float crack = 0.0, seal = 0.0;
  if (longZone > 0.0) {
    vec2 wp = vec2(n2, n1) * 0.55;
    float cf = sNoise(P * 0.21 + wp) * 0.75 + sNoise(P * 0.9 + 3.0) * 0.25;
    // distance to the iso-line in metres (value / gradient, the gradient by finite differences, the warp held): a
    // threshold on the value alone widened the line into a black blob wherever the field runs flat (a squiggle of
    // tar half a metre wide)
    float cfx = sNoise((P + vec2(0.05, 0.0)) * 0.21 + wp) * 0.75 + sNoise((P + vec2(0.05, 0.0)) * 0.9 + 3.0) * 0.25;
    float cfz = sNoise((P + vec2(0.0, 0.05)) * 0.21 + wp) * 0.75 + sNoise((P + vec2(0.0, 0.05)) * 0.9 + 3.0) * 0.25;
    float cw = abs(cf - 0.5) / max(length(vec2(cfx - cf, cfz - cf)) * 20.0, 0.12);
    float sealZone = step(0.5, sNoise(P * 0.03 + 11.0));
    crack = (1.0 - smoothstep(0.008, 0.022, cw)) * longZone * (1.0 - sealZone);
    seal = (1.0 - smoothstep(0.03, 0.055, cw)) * longZone * sealZone;
  }
  float gator = smoothstep(0.74, 0.82, n3 * 0.5 + age * 0.35 + n2 * 0.25); // only the most tired patches
  // (0.3 m cells in a warped domain, edges that wander and break off: at 0.9 m with straight edges they read as a
  // giant hexagonal paving)
  if (gator > 0.0) {
    vec2 gq = P * 3.2 + (vec2(sNoise(P * 1.3 + 2.0), sNoise(P * 1.3 + 9.0)) - 0.5) * 1.6;
    vec3 vo = sVoronoi(gq);
    float run = smoothstep(0.3, 0.45, sNoise(P * 2.3 + 4.0));
    crack = max(crack, (1.0 - smoothstep(0.02, 0.06, vo.x + (sNoise(P * 9.0) - 0.5) * 0.04)) * gator * run * step(0.2, sHash(vo.yz)) * 0.8);
  }
  // (the longitudinal paving joints and the transverse cracks are the engine's road surface: RoadMaterial.js)
  c = mix(c, vec3(0.012, 0.012, 0.013), clamp(seal * 0.85, 0.0, 1.0));   // tar
  c *= 1.0 - 0.75 * crack;
  // oil: drips down the lane centres before a stop line, spots under parked cars
  float stopZone = hasI * (1.0 - smoothstep(4.0, 26.0, dI - rA)) * smoothstep(1.0, 4.0, dI - rA);
  float fl = (fract(lx / lw) - 0.5) * lw;
  float blot = 0.0; // (only counts multiplied by stopZone)
  if (stopZone > 0.0) blot = smoothstep(0.45, 0.8, sNoise(P * 0.9 + 1.7) * 0.6 + sNoise(P * 3.1) * 0.4);
  float oil = stopZone * (1.0 - smoothstep(0.15, 0.6, abs(fl))) * (0.4 + 0.6 * blot) * step(ad, ch);
  if (pw > 0.1) {                                                        // parking lanes: one stain per car length
    float pc = floor(s / 6.2), ps = s - pc * 6.2 - 3.1 + (sHash(vec2(pc, 2.0)) - 0.5) * 2.0;
    float pd = length(vec2(ps / 1.1, (ad - (hw - pw * 0.5)) / 0.55));
    oil = max(oil, (1.0 - smoothstep(0.3, 1.0, pd + (n1 - 0.5) * 0.5)) * step(ch, ad) * step(0.3, sHash(vec2(pc, 5.0 + sign(ac)))) * 0.8);
  }
  c *= 1.0 - 0.45 * oil;
  // polished wheel tracks: darker, a little sheen (roughness below)
  c *= 1.0 - 0.14 * rTrack;
  // gutter: grime band along the kerb, grit and leaf litter caught in it
  // (not across a junction box: there is no kerb there, and the band of grit and paper scraps ran on across it)
  float gut = hw > 0.5 ? smoothstep(hw - 0.55, hw - 0.08, ad) * box : 0.0;
  float grit = step(0.82, sHash(floor(P * 34.0))) * gut;
  c *= 1.0 - 0.38 * gut;
  c = mix(c, vec3(0.09, 0.075, 0.055), grit * 0.6);
  // litter caught along the kerb: paper scraps, receipts, leaves, a bottle cap (rotated rectangles in 0.25 m cells)
  float scrap = 0.0; vec3 scrapCol = vec3(0.0);
  if (gut > 0.05) {
    vec2 lq = vec2(s, ad) / 0.25, li = floor(lq), lf = fract(lq) - 0.5;
    float lh = sHash(li + hw * 3.1);
    if (lh < 0.16) {
      float a = sHash(li + 4.2) * 6.283, sz = 0.12 + 0.3 * sHash(li + 8.8);
      vec2 r = mat2(cos(a), -sin(a), sin(a), cos(a)) * (lf - (vec2(sHash(li + 1.3), sHash(li + 2.9)) - 0.5) * 0.4);
      scrap = (1.0 - smoothstep(sz, sz + 0.04, abs(r.x))) * (1.0 - smoothstep(sz * 0.55, sz * 0.55 + 0.04, abs(r.y))) * gut;
      scrapCol = lh < 0.06 ? vec3(0.42, 0.41, 0.37) : lh < 0.12 ? vec3(0.16, 0.09, 0.035) : vec3(0.3, 0.12, 0.08);
    }
  }
  c = mix(c, scrapCol, scrap);
  // pedestrian plazas and footways (no lanes): dark granite pavers, 0.6 x 0.3 m in running bond along the way (a
  // plaza, RoadMaterial mode 5: along its longest side)
  float paveJ = 0.0;
  if (lanes < 0.5) {
    vec2 g = vec2(s / 0.6, (ac + hw) / 0.3); g.x += step(1.0, mod(floor(g.y), 2.0)) * 0.5;
    vec2 fc = fract(g), id = floor(g);
    float e = min(min(fc.x, 1.0 - fc.x) * 0.6, min(fc.y, 1.0 - fc.y) * 0.3);
    paveJ = 1.0 - smoothstep(0.003, 0.009, e);
    float lum = dot(diffuseColor.rgb, vec3(0.333)) * (mode > 4.5 ? 0.28 : 1.0); // (a plaza's base: the engine's pavers, about 3.5 x the asphalt)
    c = vec3(0.2, 0.198, 0.195) * (0.72 + 0.5 * sHash(id)) * (0.75 + 2.2 * lum) * (0.85 + 0.25 * n3) * (1.0 - 0.6 * paveJ);
    crack *= 0.3; seal = 0.0;
  }
  diffuseColor.rgb = mix(diffuseColor.rgb, c, uStK);
  // paint: chipped, cracked through, eroded in the tracks, grimy
  // streaky wear along the direction of travel, fine chips, and whole areas worn thin
  float chip = 1.0; // (only counts multiplied by rPaint: its three noises run where there is paint)
  if (rPaint > 0.0) chip = smoothstep(0.3, 0.56,
    sNoise(vec2(s * 1.6, ac * 9.0)) * 0.45 + sNoise(P * 24.0) * 0.3 + sNoise(P * 0.45 + 2.0) * 0.4);
  float erode = 1.0 - 0.6 * rTrack - 0.5 * smoothstep(0.1, 0.4, oil);
  rPaint *= mix(1.0, chip * erode * (1.0 - crack) * (1.0 - 0.8 * seal) * (0.7 + 0.3 * n2), uStK);
  rPaintCol = mix(rPaintCol, yellow > white ? vec3(0.5, 0.36, 0.11) : vec3(0.46, 0.45, 0.42) * (0.85 + 0.15 * n1), uStK);
  sRough = (1.0 - 0.25 * rTrack) * mix(1.0, 0.55, seal) * mix(1.0, 0.8, oil) * (1.0 + 0.1 * gut) * (1.0 + 0.4 * scrap);
  sH = (seal * 0.25 - crack * 0.9 - gut * 0.1 - paveJ * 0.8) * uStK;
}
`,J=`
{ // ---- nyc sidewalk flags (streetsurface.js)
  vec2 P = vStP.xz;
  // flags follow the nearest street (uDirMap: cos / sin of 4 x its heading, 4 m cells), the city grid elsewhere
  // (nearest cell: one orientation per 2 m cell, streets within 2.5 deg of the city grid snap to it exactly)
  vec4 dm = texture2D(uDirMap, (P - uDirBox.xy) * uDirBox.zw);
  float gA = dm.b > 0.5 ? atan(dm.g * 2.0 - 1.0, dm.r * 2.0 - 1.0) * 0.25 : uGridAngle;
  float dG = mod(gA - uGridAngle + 0.785398, 1.570796) - 0.785398;
  if (abs(dG) < 0.0436) gA = uGridAngle;
  float ca = cos(gA), sa = sin(gA);
  vec2 q = vec2(ca * P.x + sa * P.y, -sa * P.x + ca * P.y) / 1.524;   // 5 ft flags on the street grid
  vec2 cell = floor(q), f = fract(q);
  float h = sHash(cell), h2 = sHash(cell + 7.3);
  float edge = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)) * 1.524; // metres to the joint
  float groove = 1.0 - smoothstep(0.004, 0.011, edge);
  float halo = 1.0 - smoothstep(0.01, 0.07, edge);
  float n1 = sNoise(P * 2.1), n2 = sNoise(P * 0.33 + 5.0), n3 = sNoise(P * 0.06 + 2.0);
  vec3 c = diffuseColor.rgb;
  float fresh = step(h, 0.07);                                          // a replaced flag: lighter, cleaner
  c *= mix(0.74 + 0.4 * h2, 1.22, fresh) * (0.84 + 0.22 * n3 + 0.08 * n2);
  // a cracked flag: one meandering line corner to corner
  float cracked = step(0.86, h) * step(0.5, h2 + 0.3);
  vec2 dir = normalize(vec2(1.0, h2 * 2.0 - 1.0));
  float dl = abs(dot(f - 0.5, vec2(-dir.y, dir.x)) + (n1 - 0.5) * 0.035) * 1.524;
  float crack = cracked * (1.0 - smoothstep(0.004, 0.011, dl));
  c *= 1.0 - 0.5 * groove - 0.16 * halo * (1.0 - fresh) - 0.55 * crack;
  diffuseColor.rgb = mix(diffuseColor.rgb, c, cFlat * uStK);
  // the engine's kerb tops (vertex colour 0.82) and kerb faces (0.75) where no granite stone covers them (corners,
  // plaza edges): weathered granite grey, not fresh concrete
#ifdef USE_COLOR
  float kTop = step(0.8, vColor.r) * cFlat, kFace = (1.0 - cFlat) * step(0.745, vColor.r) * step(vColor.r, 0.755);
  diffuseColor.rgb *= 1.0 - (0.42 * kTop + 0.35 * kFace) * uStK;
#endif
  sH = (-groove - crack * 0.7) * cFlat * uStK;
  // settled flags: a degree or two of tilt (a slope in the height, so lamp light picks them out)
  sTilt = (step(0.8, h2) * (vec2(sHash(cell + 3.1), sHash(cell + 9.4)) - 0.5) * 0.06) * cFlat * uStK;
  sTilt = vec2(ca * sTilt.x - sa * sTilt.y, sa * sTilt.x + ca * sTilt.y);
  sRough = mix(1.0, 1.08 - 0.12 * fresh, cFlat);
}
`;function T(r,s,n){const i=r.onBeforeCompile,f=r.customProgramCacheKey?r.customProgramCacheKey.bind(r):()=>"",e=s==="road";r.onBeforeCompile=(c,l)=>{i&&i.call(r,c,l),Object.assign(c.uniforms,n),c.vertexShader=c.vertexShader.replace("#include <common>",`#include <common>
varying vec3 vStP;`).replace("#include <project_vertex>",`#include <project_vertex>
vStP = (modelMatrix * vec4(transformed, 1.0)).xyz;`);let o=c.fragmentShader.replace("#include <common>",`#include <common>
${E}`);if(o=o.replace("void main() {",`float sH = 0.0, sRough = 1.0; vec2 sTilt = vec2(0.0);
void main() {`),e){const t="diffuseColor.rgb = mix(diffuseColor.rgb, rPaintCol, rPaint);";if(!o.includes(t)){console.warn("[street] road shader anchor missing");return}o=o.replace(t,`${V}
${t}`)}else{const t="mix(1.0, 1.55, cFlat); // light concrete sidewalks";if(!o.includes(t)){console.warn("[street] sidewalk shader anchor missing");return}o=o.replace(t,`${t}
${J}`)}o=o.replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
roughnessFactor = clamp(roughnessFactor * sRough, 0.04, 1.0);`),o=o.replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
{
  vec2 sDH = vec2(dFdx(sH), dFdy(sH)) * 0.012;
  normal = sBump(-vViewPosition, normal, sDH, faceDirection);
  normal = normalize(normal - (viewMatrix * vec4(sTilt.x, 0.0, sTilt.y, 0.0)).xyz);
#ifdef ENGINE_GBUFFER
  engineGbN = normal;
#endif
}`),c.fragmentShader=o},r.customProgramCacheKey=()=>`${f()}|nyc-street-${s}-1`,r.needsUpdate=!0}function L(r){const s=new Float32Array(90);for(const e of r.net&&r.net.list||[])if(!(!e||e.filler||!e.pts))for(let c=0;c<e.pts.length-1;c++){const l=e.pts[c],o=e.pts[c+1],t=o[0]-l[0],p=o[1]-l[1],y=Math.hypot(t,p);let g=Math.atan2(p,t)*180/Math.PI%90;g<0&&(g+=90),s[Math.floor(g)%90]+=y}let n=0;for(let e=1;e<90;e++)s[e]>s[n]&&(n=e);let i=0,f=0;for(let e=-2;e<=2;e++){const c=(n+e+90)%90;i+=(n+e+.5)*s[c],f+=s[c]}return(f?i/f:n)*Math.PI/180}function W(r,s=2,n=24){let i=1/0,f=-1/0,e=1/0,c=-1/0;const l=[];for(const a of r.net&&r.net.list||[])if(!(!a||a.filler||!a.pts||a.st&&a.st.minor&&a.st.cls!=="pedestrian"))for(let d=0;d<a.pts.length-1;d++){const h=a.pts[d],v=a.pts[d+1];l.push(h[0],h[1],v[0],v[1],a.st&&a.st.hw||4),i=Math.min(i,h[0],v[0]),f=Math.max(f,h[0],v[0]),e=Math.min(e,h[1],v[1]),c=Math.max(c,h[1],v[1])}if(!l.length)return null;i-=n,e-=n,f+=n,c+=n;const o=Math.min(2048,Math.ceil((f-i)/s)),t=Math.min(2048,Math.ceil((c-e)/s)),p=(f-i)/o,y=(c-e)/t,g=new Float32Array(o*t).fill(1/0),x=new Float32Array(o*t);for(let a=0;a<l.length;a+=5){const d=l[a],h=l[a+1],v=l[a+2],H=l[a+3],C=l[a+4],b=v-d,w=H-h,G=b*b+w*w||1,I=Math.atan2(w,b),k=n+C,j=Math.max(0,Math.floor((Math.min(d,v)-k-i)/p)),q=Math.min(o-1,Math.floor((Math.max(d,v)+k-i)/p)),Z=Math.max(0,Math.floor((Math.min(h,H)-k-e)/y)),B=Math.min(t-1,Math.floor((Math.max(h,H)+k-e)/y));for(let P=Z;P<=B;P++)for(let M=j;M<=q;M++){const S=i+(M+.5)*p,F=e+(P+.5)*y,D=Math.max(0,Math.min(1,((S-d)*b+(F-h)*w)/G)),z=Math.hypot(d+b*D-S,h+w*D-F)-C,N=P*o+M;z<g[N]&&z<n&&(g[N]=z,x[N]=I)}}const u=new Uint8Array(o*t*4);for(let a=0;a<o*t;a++)g[a]<1/0&&(u[a*4]=(Math.cos(4*x[a])*.5+.5)*255,u[a*4+1]=(Math.sin(4*x[a])*.5+.5)*255,u[a*4+2]=255,u[a*4+3]=255);const m=new R(u,o,t,_);return m.magFilter=A,m.minFilter=A,m.wrapS=m.wrapT=U,m.needsUpdate=!0,{texture:m,box:new K(i,e,1/(f-i),1/(c-e))}}function Y(r){const s=W(r),n=new R(new Uint8Array(4),1,1,_);n.needsUpdate=!0;const i={uStK:{value:1},uGridAngle:{value:L(r)},uDirMap:{value:s?s.texture:n},uDirBox:{value:s?s.box:new K(0,0,1,1)}};return r.mat&&r.mat.road&&T(r.mat.road,"road",i),r.mat&&r.mat.concrete&&T(r.mat.concrete,"sidewalk",i),{uniforms:i}}function Q(r){let s=null;if(r.group.traverse(t=>{!s&&t.isMesh&&t.material&&t.material.roughness===.62&&t.material.map&&t.material.map.isCanvasTexture&&t.material.polygonOffsetFactor===-1&&(s=t.material)}),!s)return null;const n=128,i=n/8,f=document.createElement("canvas");f.width=f.height=n;const e=f.getContext("2d"),c=e.createImageData(n,n),l=c.data;for(let t=0;t<n;t++)for(let p=0;p<n;p++){const y=p%i/i-.5,g=t%i/i-.5,x=Math.hypot(y,g)/.34;let u=0,m=0;if(x<1&&x>.45){const h=(x-.45)/.55;u=y/(x*.34||1)*h*.8,m=g/(x*.34||1)*h*.8}const a=Math.sqrt(Math.max(0,1-u*u-m*m)),d=(t*n+p)*4;l[d]=(u*.5+.5)*255,l[d+1]=(-m*.5+.5)*255,l[d+2]=(a*.5+.5)*255,l[d+3]=255}e.putImageData(c,0,0);const o=new O(f);return o.wrapS=o.wrapT=$,o.anisotropy=4,s.normalMap=o,s.normalScale.set(1.2,1.2),s.color.setRGB(.62,.42,.3),s.roughness=.7,s.needsUpdate=!0,s}export{L as gridAngle,Y as makeStreetSurface,W as streetDirMap,Q as wearTactile};
