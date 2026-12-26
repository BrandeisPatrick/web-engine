import{h as k}from"./Buildings-CHvX4d9W.js";import{b as v,C as y,V as g}from"./three.core-CCaHzPab.js";import"./arrays-DeFvY70Q.js";import"./FacadeTextures-Cg--1cLr.js";import"./TextureCompress-BnXAIqlf.js";import"./TextureSets-BTOOYzfy.js";import"./three.module-CTtinNQV.js";import"./mathDet-laHKZuJM.js";import"./standard-QRq98wER.js";import"./spatial-DEpEb3Iv.js";import"./Bounds-DDvO2ssy.js";import"./GBuffer-BQe5y0B3.js";import"./MicroDetail-CF5QC53U.js";import"./preload-helper-BcAn6VXt.js";import"./GLTFLoader-CBemgPce.js";import"./BufferGeometryUtils-BsKX1G2l.js";import"./InstanceSheet-BSFdwo-n.js";import"./bufferRanges-CPmfb8AL.js";import"./MaterialPatches-Dl5K5mcV.js";import"./Culling-hFL_3Rit.js";import"./Cutting-DKN7xCwH.js";const L=`
uniform vec4 uNycLamps[NYC_LAMPS];
uniform vec3 uNycLampCol;
uniform float uNycGround;
uniform vec3 uNycWest;
uniform vec3 uNycSkyZen, uNycSkyHor, uNycSkyGlow;
uniform vec4 uNycGrade; // x canyon floor, y roof lift, z sky reflection gain, w wash gain
uniform vec4 uNycOpp;   // what the glass mirrors across the street: x distance (m), y lowest roofline, z roofline spread, w lit windows
float nycGround() { return vWall.z > 0.5 ? vWall.x : uNycGround; }
// value noise (smooth), for slow variation across a wall
float nycNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(fHash(i), fHash(i + vec2(1.0, 0.0)), f.x), mix(fHash(i + vec2(0.0, 1.0)), fHash(i + vec2(1.0, 1.0)), f.x), f.y); }
// occupancy at dusk: a few floors with a tenant working late (runs of 2-7 windows), single windows / corner offices
#define FACADE_CUSTOM_OCCUPANCY
float fOccupancy(vec2 uv, vec2 id, float store, float score, float threshold) {
  if (store > 0.5) return step(threshold, score);
  float seed = vInfo.z;
  float row = floor(uv.y), col = floor(uv.x);
  float occ = 0.3 + 1.4 * fract(seed * 7.13);
  float rowH = fHash(vec2(seed * 17.0 + 0.5, row));
  float runW = 2.0 + floor(6.0 * fHash(vec2(row, seed * 3.1)));
  float runH = fHash(vec2(floor((col + 13.0 * fHash(vec2(row + 2.0, seed))) / runW), row + seed * 41.0));
  float rowLit = step(rowH, uLitFrac * 0.42 * occ) * step(0.4, runH);
  float single = step(1.0 - uLitFrac * 0.16 * occ, fHash(id + 3.7));
  return max(rowLit, single);
}
// The share of lit rooms a far facade glows with (Buildings.js band limits)
float fMeanOccupancy(float store, float threshold, float spread) {
  if (store > 0.5) return fAbove(threshold, spread);
  float seed = vInfo.z;
  float occ = 0.3 + 1.4 * fract(seed * 7.13);
  return 1.0 - (1.0 - 0.6 * clamp(uLitFrac * 0.42 * occ, 0.0, 1.0)) * (1.0 - clamp(uLitFrac * 0.16 * occ, 0.0, 1.0));
}
`,S=`
if (fGlass > 0.5 && uNycGrade.z > 0.0) {
  vec3 gN = inverseTransformDirection(normal, viewMatrix);
  vec3 wV = normalize(vWPos - cameraPosition);
  vec3 R = reflect(wV, gN);
  float e = R.y;
  vec2 rh = R.xz / max(1e-4, length(R.xz));
  float tw = max(dot(rh, uNycWest.xz), 0.0);
  vec3 sky = mix(uNycSkyHor, uNycSkyZen, pow(clamp(e, 0.0, 1.0), 0.5)) + uNycSkyGlow * exp(-max(e, 0.0) * 7.0) * pow(tw, 2.5);
  sky *= smoothstep(-0.04, 0.1, e); // below the horizon: the street and the opposite walls (dark)
  float hsG = vWPos.y - nycGround();
  sky *= mix(0.3, 1.0, smoothstep(5.0, 70.0, hsG)); // low in the canyon the opposite block hides the low sky
  float NdV = clamp(dot(gN, -wV), 0.0, 1.0);
  float F = mix(0.12, 1.0, pow(1.0 - NdV, 4.0));
  if (uNycOpp.x > 0.0) {
    // below the far roofline the glass mirrors the block across the street, not black: a dark wall with its few lit
    // windows, and the street lamps (the nearest heads, as points)
    // looked up with the pane's own plane (only a fifth of the per-pane bow): at the 24 m to the opposite wall the
    // full bow sheared the mirrored windows into tilted pale squares floating in the panes
    vec3 gO = normalize(mix(inverseTransformDirection(normalize(vNormal), viewMatrix), gN, 0.2));
    vec3 Ro = reflect(wV, gO);
    float Rn = dot(Ro, gO);
    if (Rn > 0.02) {
      vec2 tw = normalize(vec2(-gO.z, gO.x));
      vec3 Hp = vWPos + Ro * (uNycOpp.x / Rn);
      float hg = Hp.y - nycGround(), u = dot(Hp.xz, tw);
      float roof = uNycOpp.y + uNycOpp.z * nycNoise(vec2(u / 35.0, 7.0 + fract(vInfo.z * 3.0) * 9.0));
      float wall = smoothstep(roof + 2.0, roof - 2.0, hg);
      vec2 wq = vec2(u / 2.7, hg / 3.5), ci = floor(wq), cf = fract(wq);
      float win = smoothstep(0.18, 0.3, cf.x) * smoothstep(0.82, 0.7, cf.x) * smoothstep(0.28, 0.4, cf.y) * smoothstep(0.9, 0.78, cf.y) * step(1.0, ci.y);
      float on = step(0.82, fHash(ci + 7.7 + floor(u / 60.0)));
      vec3 wc = mix(vec3(1.0, 0.68, 0.4), vec3(0.72, 0.84, 1.0), step(0.7, fHash(ci + 3.1))) * (0.4 + 0.8 * fHash(ci + 1.3));
      float aa = clamp(max(fwidth(wq.x), fwidth(wq.y)) * 1.5, 0.0, 1.0);
      // a pane close by (looked up at from the pavement) shows one or two mirrored windows, sharp, in a black pane:
      // they read as loose squares, so near panes keep only the soft average of the wall across
      aa = max(aa, 1.0 - smoothstep(16.0, 32.0, length(vWPos - cameraPosition)));
      vec3 lw = mix(wc * win * on, vec3(0.8, 0.66, 0.5) * 0.055, aa);
      vec3 opp = uNycSkyHor * 0.12 + lw * uNycOpp.w;
      opp *= step(0.0, hg); // the street itself: dark (its own lamps below)
      sky = mix(sky, opp, wall);
    }
    // the lamp heads, mirrored: a tight core and a soft halo (a pane is not optically flat). Each lobe is widened by the
    // spread of the reflected ray over the pixel, keeping its energy: a core narrower than the pixel's footprint (far
    // panes, a pane's edge where the bow and the per-pane normal jump) glinted on and off as the camera moved
    float rv = dot(fwidth(R), fwidth(R)) * 0.5;
    float kC = 6000.0 / (1.0 + 6000.0 * rv), kH = 260.0 / (1.0 + 260.0 * rv);
    for (int i = 0; i < NYC_LAMPS; i++) {
      vec4 L = uNycLamps[i];
      vec3 d = L.xyz - vWPos; float dl = length(d);
      float c = max(dot(d / max(dl, 1e-3), R), 0.0);
      sky += uNycLampCol * L.w * (exp(-(1.0 - c) * kC) * kC * 1e-3 + exp(-(1.0 - c) * kH) * kH * 4.6e-4) * (1.0 - smoothstep(30.0, 90.0, dl));
    }
  }
  totalEmissiveRadiance += sky * F * uNycGrade.z * fEnv;
}
`,H=`
{
  vec3 gN = inverseTransformDirection(normal, viewMatrix);
  float hs = vWPos.y - nycGround();
  // canyon: the street floor sees a slot of sky; the roof line sees most of it
  float skyV = smoothstep(1.0, 75.0, hs);
  float canyon = mix(uNycGrade.x, uNycGrade.y, sqrt(skyV));
  canyon *= 0.78 + 0.44 * fract(vInfo.z * 5.31);                                   // per building
  canyon *= 0.8 + 0.4 * nycNoise(vec2(dot(vWPos.xz, vec2(0.7, 0.7)) / 19.0, vWPos.y / 23.0)); // slow, per wall
  float up = gN.y;
  float dirK = 1.0 + 0.7 * clamp(up, 0.0, 1.0) - 0.75 * clamp(-up, 0.0, 1.0);    // sills / ledge tops vs soffits
  vec2 hn = gN.xz / max(1e-4, length(gN.xz));
  dirK *= 1.0 + 0.38 * dot(hn, uNycWest.xz) * (1.0 - abs(up));                    // jambs / piers: the glow side
  float k = canyon * dirK;
  reflectedLight.indirectDiffuse *= k;
  reflectedLight.directDiffuse *= mix(1.0, canyon, 0.5);             // the moon's light too reads stronger up high
  reflectedLight.indirectSpecular *= fGlass > 0.5 ? mix(1.0, k, 0.5) : k;
  // the street lamps wash the first two storeys in pools. A lamp adds nothing beyond r2 = 300 (its fall-off reaches
  // 0 there), so a lamp out of that reach is skipped (exact; most of a wall is out of reach of most of the lamps)
  if (hs < 13.0 && uNycGrade.w > 0.0) {
    float wash = 0.0;
    for (int i = 0; i < NYC_LAMPS; i++) {
      vec4 L = uNycLamps[i];
      vec3 d = L.xyz - vWPos; float r2 = dot(d, d);
      if (r2 >= 300.0) continue;
      float a = L.w / (1.0 + r2 * 0.05) * (1.0 - smoothstep(90.0, 300.0, r2));
      a *= 0.25 + 0.75 * max(dot(gN, d * inversesqrt(r2 + 1e-4)), 0.0);
      a *= 1.0 - smoothstep(-1.0, 3.0, vWPos.y - L.y);                             // the head shines down
      wash += a;
    }
    wash *= 1.0 - smoothstep(5.0, 12.0, hs);
    reflectedLight.indirectDiffuse += material.diffuseColor * uNycLampCol * wash * uNycGrade.w * (fGlass > 0.5 ? 0.15 : 1.0);
  }
}
`;function i(o,a,r,c){return o.includes(a)?o.replace(a,r):(console.info(`[nyc] facades: patch point missing (${c})`),o)}function Y(o){const{world:a}=o,r=o.lamps??12,c={uNycLamps:{value:Array.from({length:r},()=>new v(0,-1e4,0,0))},uNycLampCol:{value:new y(1,.62,.3)},uNycGround:{value:0},uNycWest:{value:new g(o.west.x,0,o.west.z)},uNycSkyZen:{value:new y},uNycSkyHor:{value:new y},uNycSkyGlow:{value:new y},uNycGrade:{value:new v(o.canyon?.[0]??.32,o.canyon?.[1]??1.25,o.skyGain??1,o.wash??.2)},uNycOpp:{value:new v(o.opposite?.[0]??24,o.opposite?.[1]??18,o.opposite?.[2]??45,o.opposite?.[3]??.3)}},N=()=>{const t=a.atmo.sky.material.uniforms,u=t.uAfterglow?t.uAfterglow.value:1;c.uNycSkyZen.value.copy(t.uTwZen.value).multiplyScalar(.6),c.uNycSkyHor.value.copy(t.uTwHor.value).multiplyScalar(.5),c.uNycSkyGlow.value.copy(t.uTwGlow.value).multiplyScalar(.45*u)};N(),o.detail!==!1&&a.mat.facadeSet&&k(a.mat.facadeSet,o.detail||{});for(const t of[a.mat.facade,a.mat.facadeWin,a.mat.facadeSet&&a.mat.facadeSet.relief]){if(!t)continue;const u=t.onBeforeCompile,p=t.customProgramCacheKey.bind(t);t.onBeforeCompile=(m,s)=>{u.call(t,m,s),Object.assign(m.uniforms,c);let e=m.fragmentShader;const l="#ifndef FACADE_CUSTOM_OCCUPANCY";e=i(e,l,`#define NYC_LAMPS ${r}
${L}
${l}`,"occupancy and uniforms"),e=i(e,"step(0.72, fHash(id + 9.1))","step(0.7, mix(fHash(id + 9.1), fract(vInfo.z * 3.91), 0.8))","cast"),e=i(e,"lc * lit * 0.62)","lc * lit * 0.62 * (0.3 + 1.2 * f.y * f.y))","far rooms"),e=i(e,"float coolM = 0.28;","float coolM = clamp((0.8 * fract(vInfo.z * 3.91) - 0.5) / 0.2, 0.0, 1.0);","cast mean"),e=i(e,"glowM * 0.62)","glowM * 0.62 * 0.7)","far rooms mean"),e=i(e,"lc * lit * 0.55)","lc * lit * 0.55 * (0.3 + 1.2 * fv * fv))","curtain far"),e=i(e,"lcM * litM * 0.55)","lcM * litM * 0.55 * 0.7)","curtain far mean"),e=i(e,"room += lc * glow * 1.4;","room += lc * glow * 1.4 * (0.15 + 1.1 * fHash(id + 11.3));","fixtures"),e=i(e,"+ lc * glow * 1.2;","+ lc * glow * 1.2 * (0.15 + 1.1 * fHash(id + 11.3));","curtain fixtures"),e=i(e,"totalEmissiveRadiance += fEmis;",`totalEmissiveRadiance += fEmis;
${S}`,"glass sky"),e=i(e,`reflectedLight.directDiffuse *= mix(1.0, fAO, 0.35);
}`,`reflectedLight.directDiffuse *= mix(1.0, fAO, 0.35);
}
${H}`,"grade"),m.fragmentShader=e},t.customProgramCacheKey=()=>`${p()}-nyc-grade-${r}`,t.needsUpdate=!0}const w=a.props&&a.props.lampHeads||[],x=new g(1e9,0,0),f=new g,d=new Float32Array(r),h=new Int32Array(r);return{uniforms:c,setSky:N,update(t,u=!1){if(f.setFromMatrixPosition(t.matrixWorld),!u&&x.distanceToSquared(f)<4)return;x.copy(f),c.uNycGround.value=a.getGroundHeight(f.x,f.z);let p=0;for(let s=0;s<w.length;s++){const e=w[s],l=(e[0]-f.x)**2+(e[2]-f.z)**2;if(p===r&&l>=d[p-1])continue;let n=p<r?p++:r-1;for(;n>0&&d[n-1]>l;)d[n]=d[n-1],h[n]=h[n-1],n--;d[n]=l,h[n]=s}const m=a.atmo.darkness>.3?1:0;for(let s=0;s<r;s++){const e=c.uNycLamps.value[s];if(s<p){const l=w[h[s]];e.set(l[0],l[1],l[2],m)}else e.set(0,-1e4,0,0)}}}}export{Y as gradeFacades};
