import{S as Ft,M as ss}from"./spatial-BBDwhacX.js";import{s as ys}from"./geom-CwPbKBW8.js";import{cB as ls,ad as fs,a as vt,V as Ss,f1 as zs,l as Ps,z as hs,df as ht,bM as ds,bN as us,i as ps,em as ms,S as Rs}from"./three.core-BG5Iv3B7.js";import{c as ot}from"./noise-g5kHFeMn.js";const ct=Object.freeze({OTHER:0,WALK:1,CORNER:2,KERB:3,FACE:4,RAMP:5,THROAT:6,BACK:7}),zt=Object.freeze({DEFAULT:0,NONE:1,ZEBRA:2,LADDER:3,LINES:4,DASHES:5,SURFACE:6,SKEWED:7}),Cs={default:0,none:1,zebra:2,continental:2,ladder:3,lines:4,dashes:5,surface:6,skewed:7},Is=p=>typeof p=="number"?p:Cs[p]??2,Ls={road:{age:1,tone:1,crack:.5,seal:.5,gator:.5,joint:1,trans:1,oil:1,grime:1,litter:1,paintWear:1,paintWhite:[.62,.61,.58],paintYellow:[.62,.45,.12],gutter:0,gutterJoint:3,gutterColor:[.36,.35,.33]},walk:{pattern:"flags",flag:[1.524,1.524],tint:[1,1,1],desat:0,toneVar:1,replaced:.07,cracked:.1,settled:.2,band:null},kerb:{profile:"concrete",top:.16,batter:.025,arris:.03,joint:3,jitter:0,color:[.92,.9,.86],throats:.6},crossing:{style:"zebra",unmapped:"signals",surfaceColor:[.36,.13,.08]},tactile:{color:[.62,.42,.3]}},es={default:{},atlanta:{road:{tone:1.05,crack:.55,seal:.55,paintWear:.75,gutter:.6,gutterJoint:3,gutterColor:[.34,.33,.31]},walk:{pattern:"flags",flag:[1.524,1.524],tint:[.98,.98,.97],desat:.7,band:{from:0,width:.61,kind:"brick",color:[.42,.17,.1]}},kerb:{profile:"concrete",top:.15,joint:3,color:[.95,.93,.88]},crossing:{style:"ladder",unmapped:"signals"},tactile:{color:[.55,.2,.12]}},miami:{road:{tone:1,crack:.4,seal:.35,gator:.3,litter:.6,gutter:.6,gutterJoint:3,gutterColor:[.38,.37,.35]},walk:{pattern:"pavers",tint:[1.12,1.04,.95],band:{from:0,width:.3,kind:"pavers",color:[.3,.29,.28]}},kerb:{profile:"concrete",top:.15,joint:3,color:[1,.98,.94]},crossing:{style:"zebra",unmapped:"signals"},tactile:{color:[.85,.62,.12]}},nyc:{road:{crack:.6,seal:.6,gator:.6},walk:{pattern:"flags",flag:[1.524,1.524],tint:[.8,.8,.8],desat:.8},kerb:{profile:"granite",top:.17,batter:.03,arris:.025,joint:1.8,jitter:.6,color:[.62,.62,.63],throats:.5},crossing:{style:"zebra",unmapped:"signals"}}},Gt=(p,n)=>{if(!n||typeof n!="object"||Array.isArray(n))return n===void 0?p:n;const s={...p&&typeof p=="object"&&!Array.isArray(p)?p:{}};for(const o of Object.keys(n))s[o]=Gt(s[o],n[o]);return s};function le(p){if(!p)return null;const n=typeof p=="string"?{preset:p}:p,s=es[n.preset]?n.preset:"default";let o=Gt(Ls,es[s]);return o=Gt(o,{road:n.road,walk:n.walk,kerb:n.kerb,crossing:n.crossing,tactile:n.tactile}),o.name=s,o.lite=!!n.lite,o.walk.band===void 0&&(o.walk.band=null),o}const xt=p=>new Ss(p[0],p[1],p[2]);function Ts(p){const n=p.road,s=p.crossing;return{uSR0:{value:new vt(n.age,n.crack,n.seal,n.gator)},uSR1:{value:new vt(n.joint,n.trans,n.oil,n.grime)},uSR2:{value:new vt(n.litter,n.paintWear,n.gutter,Math.max(.5,n.gutterJoint))},uSR3:{value:new vt(n.tone,1,0,0)},uSPW:{value:xt(n.paintWhite)},uSPY:{value:xt(n.paintYellow)},uSGC:{value:xt(n.gutterColor)},uSXC:{value:xt(s.surfaceColor)}}}function fe(p){const n=p.walk,s=p.kerb,o=n.band,t=o?o.kind==="setts"?2:o.kind==="pavers"?3:1:0;return{uSW0:{value:new vt(n.flag[0],n.flag[1],n.replaced,n.cracked)},uSW1:{value:new vt(o?o.from:0,o?o.width:0,t,n.pattern==="pavers"?1:0)},uSW2:{value:new vt(n.settled,n.toneVar,n.desat||0,0)},uSWT:{value:xt(n.tint)},uSBT:{value:xt(o&&o.color?o.color:[.42,.17,.1])},uSK:{value:new vt(Math.max(.3,s.joint),s.jitter||0,s.profile==="granite"?1:0,0)},uSKC:{value:xt(s.color)}}}const As=`
varying vec3 vStP;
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
// three's perturbNormalArb under its own name: dHdxy = screen-space height derivatives
vec3 sBump(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDir) {
  vec3 vSigmaX = normalize(dFdx(surf_pos.xyz)), vSigmaY = normalize(dFdy(surf_pos.xyz)), vN = surf_norm;
  vec3 R1 = cross(vSigmaY, vN), R2 = cross(vN, vSigmaX);
  float fDet = dot(vSigmaX, R1) * faceDir;
  vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2);
  return normalize(abs(fDet) * surf_norm - vGrad);
}
float sH = 0.0, sRough = 1.0; vec2 sTilt = vec2(0.0);
`,Es=`
#ifdef USE_MAP
{
  float sTk = sNoise(vStP.xz * 0.09) * 8.0, sTi = floor(sTk), sTf = fract(sTk);
  vec2 sTo0 = sin(vec2(3.0, 7.0) * sTi), sTo1 = sin(vec2(3.0, 7.0) * (sTi + 1.0));
  vec2 sTdx = dFdx(vMapUv), sTdy = dFdy(vMapUv);
  vec4 sTa = textureGrad(map, vMapUv + sTo0, sTdx, sTdy), sTb = textureGrad(map, vMapUv + sTo1, sTdx, sTdy);
  diffuseColor *= mix(sTa, sTb, smoothstep(0.2, 0.8, sTf - 0.1 * dot(sTa.rgb - sTb.rgb, vec3(1.0))));
}
#endif
`,Ns=`
    {
      float cwS = sXsty;
      float cwOn = (hasI > 0.5 || cwS > 1.5) ? step(1.5, cwS) : 0.0;   // 1 = none; 0 on a junction arm = inside a junction
      float inW = step(ad, hw - max(0.3, uSR2.z + 0.05));                 // bars stop short of the gutter
      float band = rBand(dI, cw0, cw1, aaS) * inW * cwOn;
      float bars = rBand(fract(ac / 1.2 + 0.25), 0.0, 0.5, aaA / 1.2);  // 0.6 m bars on 1.2 m centres
      float edges = (rBand(dI, cw0, cw0 + 0.3, aaS) + rBand(dI, cw1 - 0.3, cw1, aaS)) * inW * cwOn;
      float dash = rBand(fract(ac / 1.0), 0.0, 0.55, aaA);
      float cw = 0.0;
      if (cwS < 2.5) cw = band * bars;                                        // continental
      else if (cwS < 3.5 || cwS > 6.5) cw = max(band * bars * rBand(dI, cw0 + 0.3, cw1 - 0.3, aaS), edges); // ladder
      else if (cwS < 4.5) cw = edges;                                         // two transverse lines
      else if (cwS < 5.5) cw = edges * dash;                                  // dashed lines
      else { cw = edges; sXsurf = band * (1.0 - edges); }                     // coloured paving between lines
      white = max(white, cw);
      sXzone = max(band, edges);
      // stop line 1.2 m before the crosswalk, approach lanes only (one-way: only before the next junction); none
      // inside a composite junction
      if (rI > 0.0 && cwS > 0.5) {
        float side = ow > 0.5 ? step(0.0, sideN) : step(0.0, ac * sideN) * smoothstep(0.2, 0.24, ad);
        white = max(white, rBand(dI, st0, st1, aaS) * side * step(ad, ch - 0.15));
      }
      paintWear *= 1.0 - rBand(dI, cw0 - 0.5, st1 + 0.5, aaS) * 0.6;
    }
`,js=`
{ // ---- street surface (StreetStyle.js)
  vec2 P = vStP.xz;
  float n1 = sNoise(P * 1.43), n2 = sNoise(P * 0.27 + 7.1), n3 = sNoise(P * 0.057 + 3.3), n4 = sNoise(P * 0.0143 + 9.2);
  // ages of asphalt: large resurfaced areas (blacker, finer) next to old grey wearing course
  float age = smoothstep(0.35, 0.7, n4 * 0.7 + n3 * 0.3);
  vec3 c = diffuseColor.rgb;
  c *= mix(1.0 - 0.28 * uSR0.x, 1.0 + 0.12 * uSR0.x, age) * (0.84 + 0.2 * n3 + 0.1 * n2 + 0.06 * n1) * uSR3.x;
  c = mix(c, vec3(dot(c, vec3(0.333))), 0.35 * age * uSR0.x);
  // cracks: long meandering ones (iso-lines of a warped noise field) in cracked zones, a share of them overbanded
  // with tar (black, glossy, a hair raised); alligator cracking (Voronoi edges, 0.3 m cells) in a few tired patches
  float longZone = smoothstep(0.3, 0.55, sNoise(P * 0.045 + 5.0) * 0.7 + age * 0.3 + (uSR0.y - 0.5) * 0.5);
  float crack = 0.0, seal = 0.0;
  if (longZone > 0.0) {
    vec2 wp = vec2(n2, n1) * 0.55;
    float cf = sNoise(P * 0.21 + wp) * 0.75 + sNoise(P * 0.9 + 3.0) * 0.25;
#ifdef STREET_LITE
    float cw = abs(cf - 0.5) / 0.22;                                   // the field's typical slope (per m) instead of its own
#else
    // distance to the iso-line in metres (value / gradient, the gradient by finite differences, the warp held)
    float cfx = sNoise((P + vec2(0.05, 0.0)) * 0.21 + wp) * 0.75 + sNoise((P + vec2(0.05, 0.0)) * 0.9 + 3.0) * 0.25;
    float cfz = sNoise((P + vec2(0.0, 0.05)) * 0.21 + wp) * 0.75 + sNoise((P + vec2(0.0, 0.05)) * 0.9 + 3.0) * 0.25;
    float cw = abs(cf - 0.5) / max(length(vec2(cfx - cf, cfz - cf)) * 20.0, 0.12);
#endif
    float sealZone = step(1.0 - uSR0.z, sNoise(P * 0.03 + 11.0));
    crack = (1.0 - smoothstep(0.008, 0.022, cw)) * longZone * (1.0 - sealZone);
    seal = (1.0 - smoothstep(0.03, 0.055, cw)) * longZone * sealZone;
  }
#ifndef STREET_LITE
  float gator = smoothstep(0.74, 0.82, n3 * 0.5 + age * 0.35 + n2 * 0.25 + (uSR0.w - 0.5) * 0.12 + rTrack * 0.06) * step(0.01, uSR0.w);
  if (gator > 0.0) {
    vec2 gq = P * 3.2 + (vec2(sNoise(P * 1.3 + 2.0), sNoise(P * 1.3 + 9.0)) - 0.5) * 1.6;
    vec3 vo = sVoronoi(gq);
    float run = smoothstep(0.3, 0.45, sNoise(P * 2.3 + 4.0));
    crack = max(crack, (1.0 - smoothstep(0.02, 0.06, vo.x + (sNoise(P * 9.0) - 0.5) * 0.04)) * gator * run * step(0.2, sHash(vo.yz)) * 0.8);
  }
#endif
  // longitudinal joint just beside the lane lines, transverse cracks every few metres (ribbon coordinates: not in
  // the junction box, which several ribbons share)
  float joint = 0.0, trans = 0.0;
  if (hw > 0.5) {
    float kk = floor(lx / lw + 0.5);
    float dj = lx - kk * lw - 0.22 + (sNoise(vec2(s * 0.3, kk)) - 0.5) * 0.08;
    joint = (kk >= 1.0 && kk < nL - 0.5 ? 1.0 : 0.0) * (1.0 - smoothstep(0.015, 0.05, abs(dj))) * step(0.35, sNoise(vec2(s * 0.05, kk * 3.1))) * box * uSR1.x;
    float cs = floor(s / 7.0), ts = cs * 7.0 + 1.0 + sHash(vec2(cs, hw)) * 5.0 + (sNoise(vec2(ac * 0.7, cs)) - 0.5) * 0.6;
    trans = (1.0 - smoothstep(0.01, 0.03, abs(s - ts))) * step(0.55, sHash(vec2(cs, 3.7 + hw))) * step(abs(ac), hw - 0.3) * box * uSR1.y;
  }
  seal = max(seal, joint);
  crack = max(crack, trans);
  c = mix(c, vec3(0.018, 0.018, 0.019), clamp(seal * 0.75, 0.0, 1.0));   // tar
  c *= 1.0 - 0.75 * crack;
  // oil: drips down the lane centres before a stop line, spots under parked cars
  float stopZone = hasI * (1.0 - smoothstep(4.0, 26.0, dI - rA)) * smoothstep(1.0, 4.0, dI - rA);
  float fl = (fract(lx / lw) - 0.5) * lw;
  float blot = 0.0;
  if (stopZone > 0.0) blot = smoothstep(0.45, 0.8, sNoise(P * 0.9 + 1.7) * 0.6 + sNoise(P * 3.1) * 0.4);
  float oil = stopZone * (1.0 - smoothstep(0.15, 0.6, abs(fl))) * (0.4 + 0.6 * blot) * step(ad, ch);
  if (pw > 0.1) {
    float pc = floor(s / 6.2), ps = s - pc * 6.2 - 3.1 + (sHash(vec2(pc, 2.0)) - 0.5) * 2.0;
    float pd = length(vec2(ps / 1.1, (ad - (hw - pw * 0.5)) / 0.55));
    oil = max(oil, (1.0 - smoothstep(0.3, 1.0, pd + (n1 - 0.5) * 0.5)) * step(ch, ad) * step(0.3, sHash(vec2(pc, 5.0 + sign(ac)))) * 0.8 * box);
  }
  oil *= uSR1.z;
  c *= 1.0 - 0.45 * oil;
  // polished wheel tracks
  c *= 1.0 - 0.1 * rTrack;
  // the kerb side: a concrete gutter pan (joints, a dark seam at its lip, grime toward the kerb) or a grime band on
  // the asphalt; grit and litter caught along the kerb. Only where the road has a kerb, never across a junction box.
  float gw = uSR2.z * sKerb;
  float gpan = 0.0, gutSeam = 0.0, gutJ = 0.0;
  if (gw > 0.05) {
    gpan = smoothstep(hw - gw - aaA, hw - gw + aaA, ad) * box;
    gutSeam = rBand(ad, hw - gw - 0.025, hw - gw + 0.012, aaA) * box;
    float gj = abs(fract(s / uSR2.w + 0.5) - 0.5) * uSR2.w;
    gutJ = (1.0 - smoothstep(0.004, 0.012 + aaS, gj)) * gpan;
    float glum = dot(diffuseColor.rgb, vec3(0.333));
    vec3 gc = uSGC * (0.8 + 1.6 * glum) * (0.86 + 0.2 * n1 + 0.14 * n3) * (0.92 + 0.16 * sHash(vec2(floor(s / uSR2.w), hw)));
    gc *= 1.0 - 0.38 * smoothstep(hw - gw * 0.6, hw - 0.02, ad) * (0.6 + 0.4 * n2) * uSR1.w;   // grime toward the kerb
    c = mix(c, gc, gpan);
    c *= (1.0 - 0.55 * gutJ) * (1.0 - 0.6 * gutSeam);
    crack *= 1.0 - gpan; seal *= 1.0 - gpan;
  }
  float gut = hw > 0.5 ? smoothstep(hw - 0.55, hw - 0.08, ad) * box * sKerb : 0.0;
  c *= 1.0 - 0.38 * gut * uSR1.w * (1.0 - gpan);
  float grit = 0.0, scrap = 0.0; vec3 scrapCol = vec3(0.0);
#ifndef STREET_LITE
  grit = step(0.82, sHash(floor(P * 34.0))) * gut * uSR2.x;
  c = mix(c, vec3(0.09, 0.075, 0.055), grit * 0.6);
  if (gut * uSR2.x > 0.05) {
    vec2 lq = vec2(s, ad) / 0.25, li = floor(lq), lf = fract(lq) - 0.5;
    float lh = sHash(li + hw * 3.1);
    if (lh < 0.16 * uSR2.x) {
      float a = sHash(li + 4.2) * 6.283, sz = 0.12 + 0.3 * sHash(li + 8.8);
      vec2 r = mat2(cos(a), -sin(a), sin(a), cos(a)) * (lf - (vec2(sHash(li + 1.3), sHash(li + 2.9)) - 0.5) * 0.4);
      scrap = (1.0 - smoothstep(sz, sz + 0.04, abs(r.x))) * (1.0 - smoothstep(sz * 0.55, sz * 0.55 + 0.04, abs(r.y))) * gut;
      scrapCol = lh < 0.06 ? vec3(0.42, 0.41, 0.37) : lh < 0.12 ? vec3(0.16, 0.09, 0.035) : vec3(0.3, 0.12, 0.08);
    }
  }
  c = mix(c, scrapCol, scrap);
#endif
  // a crosswalk paved in another colour (style 6): brick-red pavers in herringbone between its lines
  if (sXsurf > 0.0) {
    vec2 hb = vec2(s, ac) / 0.1; float hrow = floor((hb.x + hb.y) / 4.0);
    vec2 hq = mod(hrow, 2.0) < 1.0 ? hb : hb.yx;
    vec2 hf = fract(hq / vec2(2.0, 1.0)) * vec2(2.0, 1.0);
    float mort = 1.0 - smoothstep(0.03, 0.09, min(min(hf.x, 2.0 - hf.x), min(hf.y, 1.0 - hf.y)));
    vec3 pc = uSXC * (0.8 + 0.4 * sHash(floor(hq / vec2(2.0, 1.0)) + hrow)) * (1.0 - 0.45 * mort);
    c = mix(c, pc, sXsurf);
    crack *= 1.0 - sXsurf; seal *= 1.0 - sXsurf;
  }
  diffuseColor.rgb = c;
  // paint: chipped, cracked through, eroded in the tracks, grimy
  float chip = 1.0;
  if (rPaint > 0.0) chip = smoothstep(0.3, 0.56, sNoise(vec2(s * 1.6, ac * 9.0)) * 0.45 + sNoise(P * 24.0) * 0.3 + sNoise(P * 0.45 + 2.0) * 0.4);
  float erode = 1.0 - 0.6 * rTrack - 0.5 * smoothstep(0.1, 0.4, oil);
  // (crosswalks are renewed more often: thick thermoplastic, chipped less and worn half as much in the tracks)
  float pWear = mix(chip, 1.0, 0.75 * sXzone) * erode * (1.0 - crack) * (1.0 - 0.6 * seal) * (0.7 + 0.3 * n2);
  rPaint *= mix(1.0, mix(pWear, 1.0, 0.5 * sXzone), uSR2.y);
  rPaintCol = (yellow > white ? uSPY : uSPW) * (0.88 + 0.12 * n1);
  sRough = (1.0 - 0.25 * rTrack) * mix(1.0, 0.72, seal) * mix(1.0, 0.8, oil) * (1.0 + 0.1 * gut) * (1.0 + 0.4 * scrap) * mix(1.0, 0.95, gpan);
  sH = seal * 0.25 - crack * 0.9 - gut * 0.1 - gutJ * 0.8 - gutSeam * 0.6;
}
`,Os=`
{ // ---- street paving (StreetStyle.js)
  float sk = floor(vSt.x + 0.5);
  // the walk and corner faces run to the kerb line: their first kerb-top width is the kerb (a corner's is one curved
  // piece: no joints)
  float sCK = sk > 0.5 && sk < 2.5 && vSt.y < 0.0 ? sk : 0.0;
  if (sCK > 0.5) sk = 3.0;
  vec2 P = vStP.xz;
  float n1 = sNoise(P * 2.1), n2 = sNoise(P * 0.33 + 5.0), n3 = sNoise(P * 0.06 + 2.0);
  vec3 c = diffuseColor.rgb;
  float aa = fwidth(vSt.z) * 0.7 + fwidth(vSt.w) * 0.7 + 0.002;
  if (sk > 0.5 && sk < 2.5) {
    // ---- the walk: flags (scored concrete) or pavers, street-aligned; a band at the back of the kerb
    c = mix(c, vec3(dot(c, vec3(0.333))), uSW2.z);
    vec2 q = vSt.zw / uSW0.xy;
    vec2 cell = floor(q), f = fract(q);
    float h = sHash(cell + sk * 13.1), h2 = sHash(cell + 7.3 + sk * 13.1);
    if (uSW1.w < 0.5) {
      vec2 e2 = min(f, 1.0 - f) * uSW0.xy;
      float edge = min(e2.x, e2.y);
      float groove = (1.0 - smoothstep(0.004, 0.011 + aa, edge)) * (0.011 / (0.011 + aa));  // fades, never widens, far off
      float halo = 1.0 - smoothstep(0.01, 0.07 + aa, edge);
      float fresh = step(h, uSW0.z);
      c *= mix(0.86 + 0.24 * h2 * uSW2.y, 1.12, fresh) * (0.88 + (0.18 * n3 + 0.08 * n2) * uSW2.y);
      float cracked = step(1.0 - uSW0.w, h) * step(0.5, h2 + 0.3);
      vec2 dir = normalize(vec2(1.0, h2 * 2.0 - 1.0));
      float dl = abs(dot(f - 0.5, vec2(-dir.y, dir.x)) + (n1 - 0.5) * 0.035) * uSW0.x;
      float crk = cracked * (1.0 - smoothstep(0.004, 0.011 + aa, dl)) * (0.011 / (0.011 + aa));
      c *= 1.0 - 0.5 * groove - 0.12 * halo * (1.0 - fresh) - 0.5 * crk;
      sH = -groove - crk * 0.7;
      sTilt = step(1.0 - uSW2.x, h2) * (vec2(sHash(cell + 3.1), sHash(cell + 9.4)) - 0.5) * 0.05;
      sRough = 1.06 - 0.1 * fresh;
    } else {
      // pavers (the photo set, street-aligned): mottled tints a metre or two across, a few darker stained pavers
      c *= (0.9 + 0.16 * n3 + 0.1 * n2) * mix(vec3(1.0), vec3(1.06, 0.96, 0.9), smoothstep(0.4, 0.7, sNoise(P * 0.7 + 3.0)));
      c *= 1.0 - 0.18 * step(0.93, sHash(floor(P * 2.0)));
      sRough = 1.0;
    }
    // the band at the back of the kerb
    float bw = uSW1.y;
    if (bw > 0.01 && sk < 1.5) {
      float d = vSt.y - uSW1.x;
      float inB = (1.0 - smoothstep(bw - aa, bw + aa, d)) * smoothstep(-aa, aa, d);
      if (inB > 0.0) {
        vec2 bs = uSW1.z < 1.5 ? vec2(0.205, 0.1) : uSW1.z < 2.5 ? vec2(0.12, 0.1) : vec2(0.2, 0.1);
        vec2 bq = vec2(vSt.z, d) / bs; bq.x += 0.5 * mod(floor(bq.y), 2.0);
        vec2 bc = floor(bq), bf = fract(bq);
        float mort = (1.0 - smoothstep(0.006, 0.014 + aa, min(min(bf.x, 1.0 - bf.x) * bs.x, min(bf.y, 1.0 - bf.y) * bs.y))) * (0.014 / (0.014 + aa));
        float bh = sHash(bc + 3.7);
        vec3 bcol = uSBT * (0.72 + 0.5 * bh) * (0.85 + 0.3 * n1) * mix(vec3(1.0), vec3(0.8, 0.85, 0.9), step(0.9, sHash(bc + 1.1)));
        vec3 mcol = vec3(0.34, 0.33, 0.31) * (0.8 + 0.3 * n1);
        float edgeL = ((1.0 - smoothstep(0.012, 0.024 + aa, abs(d))) + (1.0 - smoothstep(0.012, 0.024 + aa, abs(d - bw)))) * (0.024 / (0.024 + aa));
        vec3 bandC = mix(bcol, mcol, mort) * (1.0 - 0.4 * clamp(edgeL, 0.0, 1.0));
        c = mix(c, bandC, inB);
        sH = mix(sH, -mort * 0.8 - edgeL * 0.6, inB);
        sTilt *= 1.0 - inB;
        sRough = mix(sRough, 0.95 + 0.1 * bh, inB);
      }
    }
    c *= uSWT;
  } else if (sk > 2.5 && sk < 4.5) {
    // ---- kerb: curb sections / stones with joints, weathered; grime at the foot of the face
    float L = uSK.x, kq = vSt.z / L, kn = floor(kq + 0.5);
    float jb = (kn + (sHash(vec2(kn, 4.1)) - 0.5) * uSK.y) * L;
    float jd = abs(vSt.z - jb);
    float kj = (1.0 - smoothstep(0.003, 0.009 + aa, jd)) * (0.009 / (0.009 + aa)) * step(sCK, 1.5);
    float stone = sHash(vec2(floor(vSt.z / L + 0.5 - (sHash(vec2(kn, 4.1)) - 0.5) * uSK.y * step(jb, vSt.z)), 2.3));
    c *= uSKC * (0.86 + 0.22 * stone * (0.5 + 0.5 * uSK.z)) * (0.9 + 0.15 * n1 + 0.1 * n3);
    float foot = sk > 3.5 ? 1.0 - smoothstep(0.0, 0.09, vSt.w) : 0.0;
    c *= (1.0 - 0.6 * kj) * (1.0 - 0.45 * foot);
    c = mix(c, vec3(dot(c, vec3(0.333))) * vec3(0.98, 0.97, 1.0), 0.5 * uSK.z);  // granite: grey
    sH = -kj;
    sRough = 1.0 + 0.05 * foot - 0.15 * uSK.z;
  } else if (sk > 4.5 && sk < 5.5) {
    // ---- kerb ramp: broom-finished concrete, the grooves across the slope
    float g = abs(fract(vSt.z / 0.025) - 0.5);
    c *= uSWT * (0.98 + 0.06 * n1) * (1.0 - 0.06 * smoothstep(0.2, 0.5, g));
    sH = -smoothstep(0.25, 0.5, g) * 0.15;
  } else if (sk > 5.5 && sk < 6.5) {
    // ---- curb-opening inlet throat: a dark slot with a steel lip
    c = vec3(0.025, 0.024, 0.022) + vec3(0.1) * (1.0 - smoothstep(0.0, 0.015, vSt.w));
    sRough = 0.9;
  }
  diffuseColor.rgb = c;
}
`,Hs=Object.freeze({common:As,road:js,walk:Os,crosswalk:Ns,noTile:Es}),Ws=`
{
  vec2 sDH = vec2(dFdx(sH), dFdy(sH)) * 0.012;
  normal = sBump(-vViewPosition, normal, sDH, faceDirection);
  normal = normalize(normal - (viewMatrix * vec4(sTilt.x, 0.0, sTilt.y, 0.0)).xyz);
#ifdef ENGINE_GBUFFER
  engineGbN = normal;
#endif
}
`;let Pt=null;function Ks(){if(Pt)return Pt;try{const s=document.createElement("canvas");s.width=s.height=128;const o=s.getContext("2d");if(!o||!o.createImageData)return null;const t=o.createImageData(128,128),e=t.data;for(let c=0;c<128;c++)for(let h=0;h<128;h++){const d=h%16/16-.5,u=c%16/16-.5,a=Math.hypot(d,u)/.34;let f=0,w=0;if(a<1&&a>.45){const M=(a-.45)/.55;f=d/(a*.34||1)*M*.8,w=u/(a*.34||1)*M*.8}const g=Math.sqrt(Math.max(0,1-f*f-w*w)),l=(c*128+h)*4;e[l]=(f*.5+.5)*255,e[l+1]=(-w*.5+.5)*255,e[l+2]=(g*.5+.5)*255,e[l+3]=255}o.putImageData(t,0,0);const r=new ls(s);r.wrapS=r.wrapT=fs,r.anisotropy=4,Pt=r}catch{Pt=null}return Pt}const nt={ROAD:1,BUILDING:2,WATER:4,PARK:8,SERVICE:16,SIDEWALK:32,PROP:64},_s={motorway:3.7,trunk:3.6,primary:3.5,secondary:3.4,tertiary:3.3,unclassified:3.2,residential:3.2,living_street:3,service:3,busway:3.5,road:3.2},qs=new Set(["pedestrian","footway","path","cycleway","track","steps","bridleway"]),Ds=new Set(["motorway","trunk","primary","secondary","tertiary","unclassified","residential","living_street","road"]);function Fs(p){const n=p.c||"residential";if(qs.has(n)){const a=n==="pedestrian"?ot(p.w||7,3,20):n==="steps"?2.5:n==="track"?3:ot(p.w||2.4,1.2,6);return{cls:n,base:n,minor:!0,hw:a/2,lanes:0,oneway:!1,parkW:0,markings:0,sidewalk:0,major:!1,drivable:n==="pedestrian"||n==="track"}}const s=n.endsWith("_link"),o=s?n.slice(0,-5):n,t=!!p.o;let e=p.l||0;e||(e=s?1:{motorway:t?3:4,trunk:t?2:4,primary:t?2:4,secondary:2,tertiary:2,busway:1,service:1,living_street:1}[o]??(t?1:2));let r=_s[o]??3.2;o==="service"&&(e=Math.min(e,2),r=p.sv==="driveway"||p.sv==="alley"?2.9:3);const c=!p.b&&!s&&/^(secondary|tertiary|residential|unclassified|living_street)$/.test(o)?2.4:0;let h=e*r+2*c;p.w>e*2.6&&p.w<60&&(h=p.w);const d=o==="motorway"||o==="trunk"?2:o==="service"||o==="living_street"?0:1,u=!p.b&&!s&&/^(primary|secondary|tertiary|residential|unclassified|living_street|trunk)$/.test(o)?/^(primary|secondary|trunk)$/.test(o)?3.4:2.7:0;return{cls:n,base:o,link:s,minor:!1,oneway:t,lanes:e,laneW:r,parkW:Math.min(c,h/4),hw:h/2,markings:d,sidewalk:u,major:Ds.has(o),drivable:!0}}function he(p,n=null,s=null){const o=new ms({map:n?n.map:p,roughness:.92,metalness:0,polygonOffset:!0,polygonOffsetFactor:-2,polygonOffsetUnits:-4}),t={uMacro:{value:p},uMacroK:{value:1}},e=s?Hs:null;s&&(Object.assign(t,Ts(s)),o.userData.street={style:s,uniforms:t},s.lite&&(o.defines={STREET_LITE:""}));const r=s&&n&&!s.lite?e.noTile:"#include <map_fragment>";if(n){const c=8/(n.size||3);for(const h of[n.map,n.normalMap,n.roughnessMap])h&&h.repeat.set(c,c);n.normalMap&&(o.normalMap=n.normalMap,o.normalScale.set(.7,.7)),n.roughnessMap&&(o.roughnessMap=n.roughnessMap,o.roughness=1),t.uMacroK.value=1/c}return o.onBeforeCompile=c=>{Object.assign(c.uniforms,t),c.vertexShader=c.vertexShader.replace("#include <common>",`#include <common>
attribute vec4 aRoad; attribute vec4 aRoad2; attribute vec4 aInt;
varying vec4 vRoad; varying vec4 vRoad2; varying vec4 vInt;${s?`
varying vec3 vStP; flat varying vec4 vXs; flat varying float vXk;`:""}`).replace("#include <begin_vertex>",`#include <begin_vertex>
vRoad = aRoad; vRoad2 = aRoad2; vInt = aInt;${s?`
{ // crosswalk style + centre of the previous / next junction arm and the kerb flag (RoadBuf.v xw, packed integers)
  float xw = aRoad2.w; vXk = step(4194303.5, xw); xw -= vXk * 4194304.0;
  float xs0 = mod(xw, 8.0); xw = floor(xw / 8.0); float xs1 = mod(xw, 8.0); xw = floor(xw / 8.0);
  vXs = vec4(xs0, xs1, mod(xw, 256.0) * 0.1, floor(xw / 256.0) * 0.1);
}`:""}`),s&&(c.vertexShader=c.vertexShader.replace("#include <project_vertex>",`#include <project_vertex>
vStP = (modelMatrix * vec4(transformed, 1.0)).xyz;`)),c.fragmentShader=c.fragmentShader.replace("#include <common>",`#include <common>
varying vec4 vRoad; varying vec4 vRoad2; varying vec4 vInt;
float rLine(float d, float w, float aa) { return 1.0 - smoothstep(w - aa, w + aa, abs(d)); }
float rBand(float x, float a, float b, float aa) { return smoothstep(a - aa, a + aa, x) * (1.0 - smoothstep(b - aa, b + aa, x)); }
float rHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
uniform sampler2D uMacro; uniform float uMacroK;${s?`
flat varying vec4 vXs; flat varying float vXk;
uniform vec4 uSR0; uniform vec4 uSR1; uniform vec4 uSR2; uniform vec4 uSR3; uniform vec3 uSPW; uniform vec3 uSPY; uniform vec3 uSGC; uniform vec3 uSXC;
${e.common}`:""}`).replace("#include <map_fragment>",`${r}
${n?`{ // procedural patches / cracks / tone over the photo asphalt (8 m tile)
  vec3 mc = texture2D(uMacro, vMapUv * uMacroK * 0.31 + 0.17).rgb;
  vec3 mc2 = texture2D(uMacro, vMapUv * uMacroK * 0.083 + 0.61).rgb;
  diffuseColor.rgb *= clamp(mc.g / 0.048, 0.6, 1.35) * clamp(mc2.g / 0.048, 0.8, 1.2) * 0.92;
}`:""}
float rPaint = 0.0; vec3 rPaintCol = vec3(0.86); float rTrack = 0.0; float rPatchK = 0.0;
{
  float ac = vRoad.x, s = vRoad.y, hw = vRoad.z, pw = vRoad.w;
  float lanes = vRoad2.x, ow = vRoad2.y, mode = vRoad2.z;
  float ch = hw - pw;
  float aaA = fwidth(ac) * 0.6 + 0.002;
  float aaS = fwidth(s) * 0.6 + 0.002;
  float dP = s - vInt.x, dN = vInt.z - s;
  float dI = dN; float rI = vInt.w; float sideN = 1.0;
  if (dP < dN) { dI = dP; rI = vInt.y; sideN = -1.0; }${s?`
  float sXsty = dP < dN ? vXs.x : vXs.y, sXoff = dP < dN ? vXs.z : vXs.w, sXsurf = 0.0, sXzone = 0.0, sKerb = vXk;`:""}
  float rA = abs(rI);              // junction half-width (negative: geometric junction, no stop line)
  float hasI = step(0.01, rA);
  float ad = abs(ac);
  // the junction box is shared by several ribbons: keep it plain (identical world-space asphalt)
  float box = mix(1.0, smoothstep(rA - 0.4, rA + 1.0, dI), hasI);
  // lane geometry: lane width + coordinate across the lanes of one direction
  float nL = ow < 0.5 ? max(1.0, floor(lanes * 0.5 + 0.01)) : max(1.0, lanes);
  float lw = ow < 0.5 ? ch / nL : 2.0 * ch / nL;
  float lx = ow < 0.5 ? ad : ac + ch;
  float paintWear = 0.0;
  if (hw > 0.5) {
    // ---- wear: darker polished tyre tracks in every lane, oil drip strip near stop lines
    float f = (fract(lx / lw) - 0.5) * lw;                // metres from the lane centre
    float inLanes = step(ad, ch - 0.05);
    float wp = 1.0 - smoothstep(0.16, 0.46, abs(abs(f) - 0.8));
    float mk = texture2D(uMacro, vec2(s * 0.011, ac * 0.04 + hw * 0.1) + 0.37).g / 0.048;
    float stopZone = hasI * (1.0 - smoothstep(6.0, 30.0, dI)) * smoothstep(rA + 4.0, rA + 7.0, dI);
    float drip = (1.0 - smoothstep(0.1, 0.38, abs(f))) * stopZone;
    rTrack = clamp(wp * clamp(0.45 + 0.4 * mk, 0.3, 1.0) + drip * 0.8, 0.0, 1.0) * inLanes * box;
    paintWear = wp * inLanes;
    // ---- utility-cut patches: lane-sized rectangles of newer (dark) or older (grey) asphalt + sealed seams
    vec2 cell = vec2(floor(s / 11.0), floor((ac + hw) / 3.3));
    float h0 = rHash(cell + vec2(hw * 1.7, lanes * 0.37));
    if (h0 < 0.14) {
      float u = s - cell.x * 11.0, v = ac + hw - cell.y * 3.3;
      float l0 = 0.5 + rHash(cell + 1.7) * 3.0, l1 = l0 + 1.8 + rHash(cell + 3.1) * 6.0;
      float w0 = 0.2 + rHash(cell + 5.3) * 0.6, w1 = 3.3 - 0.2 - rHash(cell + 7.9) * 0.8;
      float inP = rBand(u, l0, l1, aaS) * rBand(v, w0, w1, aaA);
      float seam = inP * (1.0 - rBand(u, l0 + 0.06, l1 - 0.06, aaS) * rBand(v, w0 + 0.06, w1 - 0.06, aaA));
      rPatchK = (h0 < 0.085 ? -1.0 : 1.0) * inP * box * step(ad, hw - 0.2);
      diffuseColor.rgb *= 1.0 - 0.4 * seam * box;
    }
    // long trench patch along a lane (water / gas main), now and then
    float cs = floor(s / 60.0), ht = rHash(vec2(cs, floor(lx / lw) + hw * 0.13));
    if (ht < 0.07) {
      float u = s - cs * 60.0, t0 = 4.0 + rHash(vec2(cs, 2.2)) * 20.0, t1 = t0 + 14.0 + rHash(vec2(cs, 3.3)) * 22.0;
      float c0 = (floor(lx / lw) + 0.25 + rHash(vec2(cs, 4.4)) * 0.4) * lw;
      float inT = rBand(u, t0, t1, aaS) * rBand(lx, c0, c0 + 0.9, aaA);
      rPatchK = min(rPatchK, -inT * box);
    }
    diffuseColor.rgb *= 1.0 - 0.17 * rTrack;
    if (rPatchK < 0.0) diffuseColor.rgb *= 1.0 + 0.17 * rPatchK;                       // fresh, darker asphalt
    else if (rPatchK > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.33)) * 1.25), rPatchK * 0.8); // old grey patch
  }
  float white = 0.0, yellow = 0.0;
  if (mode > 0.5) {
    float cw0 = rA + 1.0, cw1 = rA + 4.0, st0 = cw1 + 1.2, st1 = st0 + 0.45;${s?`
    { // the crosswalk where OSM puts it (centre sXoff m from the junction; 0 = the default band), a mid-block one on its node
      float cwC = hasI > 0.5 ? (sXoff > 0.05 ? sXoff : rA + 2.5) : 0.0;
      cw0 = cwC - 1.5; cw1 = cwC + 1.5; st0 = cw1 + 1.2; st1 = st0 + 0.45;
    }`:""}
    // lane lines end at the stop line (crosswalk zone on motorways: just short of the junction)
    float keep = hasI > 0.5 ? (mode < 1.5 ? smoothstep(st1 + 0.15, st1 + 0.5, dI) : smoothstep(rA + 0.6, rA + 1.2, dI)) : 1.0;${s?`
    if (hasI < 0.5 && sXsty > 1.5) keep *= smoothstep(1.7, 2.3, dI);`:""}
    float dash = rBand(fract(s / 12.0), 0.0, 0.25, aaS / 12.0);     // 3 m dashes, 9 m gaps (US urban)
    float kk = floor(lx / lw + 0.5);                                // nearest lane divider
    float divider = (kk >= 1.0 && kk < nL - 0.5) ? rLine(lx - kk * lw, 0.05, aaA) * dash : 0.0;
    if (ow < 0.5) {
      // two-way: double yellow centre line (two 10 cm lines, 10 cm apart)
      if (lanes >= 2.0) yellow = rLine(ad - 0.1, 0.05, aaA);
      white = divider;
    } else {
      white = divider;
      if (mode > 1.5) yellow = rLine(ac + ch - 0.3, 0.075, aaA);    // freeway left edge
    }
    if (pw > 0.1) white = max(white, rLine(ad - ch, 0.05, aaA));     // parking-lane lines
    else if (mode > 1.5) white = max(white, rLine(ow < 0.5 ? ad - (ch - 0.3) : ac - (ch - 0.3), 0.075, aaA));
    white *= keep; yellow *= keep;
    ${s?`if (mode < 1.5) ${e.crosswalk}`:`if (mode < 1.5 && hasI > 0.5) {
      // continental crosswalk: 0.6 m bars on 1.2 m centres, symmetric about the road axis, crisp ends
      float bars = rBand(fract(ac / 1.2 + 0.25), 0.0, 0.5, aaA / 1.2);
      float cw = rBand(dI, cw0, cw1, aaS) * bars * step(ad, hw - 0.3);
      white = max(white, cw);
      // stop line 1.2 m before the crosswalk, approach lanes only (one-way: only before the next junction)
      if (rI > 0.0) {
        float side = ow > 0.5 ? step(0.0, sideN) : step(0.0, ac * sideN) * smoothstep(0.2, 0.24, ad);
        white = max(white, rBand(dI, st0, st1, aaS) * side * step(ad, ch - 0.15));
      }
      paintWear *= 1.0 - rBand(dI, cw0 - 0.5, st1 + 0.5, aaS) * 0.6;   // crosswalks / stop lines kept crisp
    }`}
  }
  float wear = (0.72 + 0.4 * clamp(diffuseColor.g * 3.0, 0.0, 1.0)) * (1.0 - 0.35 * paintWear);
  rPaint = clamp(max(white, yellow) * wear, 0.0, 1.0);
  rPaintCol = yellow > white ? vec3(0.86, 0.6, 0.08) : vec3(0.9, 0.9, 0.88);${s?`
${e.road}`:""}
  diffuseColor.rgb = mix(diffuseColor.rgb, rPaintCol, rPaint);
}`).replace("#include <roughnessmap_fragment>",(n?`#include <roughnessmap_fragment>
roughnessFactor *= (1.0 - 0.14 * rTrack) * (rPatchK < 0.0 ? 0.94 : 1.0);
roughnessFactor = mix(roughnessFactor, 0.6, rPaint);`:"float roughnessFactor = mix(roughness * (1.0 - 0.14 * rTrack), 0.6, rPaint);")+(s?`
roughnessFactor = clamp(roughnessFactor * sRough, 0.04, 1.0);
#ifdef ENGINE_GBUFFER
engineGbRoughness = roughnessFactor;
#endif`:"")),s&&(c.fragmentShader=c.fragmentShader.replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
${Ws}`))},o.customProgramCacheKey=()=>(n?"roadster-road-pbr-2":"roadster-road-2")+(s?`-street${s.lite?"-lite":""}-1`:""),o}let Nt=null;function gs(p=null){if(p){if(p._tactileMat)return p._tactileMat;const s=gs().clone(),o=p.tactile.color,t=Ks();return s.map=null,s.color.setRGB(o[0],o[1],o[2]),t&&(s.normalMap=t,s.normalScale.set(1.2,1.2)),s.roughness=.7,p._tactileMat=s}if(Nt)return Nt;let n=null;try{const o=document.createElement("canvas");o.width=o.height=128;const t=o.getContext("2d");t.fillStyle="#c99a1c",t.fillRect(0,0,128,128);const e=128/8;for(let r=0;r<8;r++)for(let c=0;c<8;c++){const h=(r+.5)*e,d=(c+.5)*e,u=e*.32;t.fillStyle="rgba(70,50,8,0.55)",t.beginPath(),t.arc(h+1.2,d+1.6,u,0,7),t.fill();const a=t.createRadialGradient(h-u*.3,d-u*.35,u*.1,h,d,u);a.addColorStop(0,"#f6d35a"),a.addColorStop(1,"#d8a628"),t.fillStyle=a,t.beginPath(),t.arc(h,d,u,0,7),t.fill()}n=new ls(o),n.colorSpace=Rs,n.wrapS=n.wrapT=fs,n.anisotropy=4}catch{n=null}return Nt=new ms({map:n,color:n?16777215:14198312,roughness:.62,metalness:0,polygonOffset:!0,polygonOffsetFactor:-1,polygonOffsetUnits:-2}),Nt}const Rt=Object.freeze([0,0,0,0]);class Bs{constructor(){this.pos=[],this.uv=[],this.r=[],this.r2=[],this.int=[],this.nor=[],this.idx=[],this.n=0}v(n,s,o,t,e,r,c,h,d,u,a,f,w,g,l,M=0){return this.pos.push(n,s,o),l?this.nor.push(l[0],l[1],l[2]):this.nor.push(0,1,0),this.uv.push(n/8,o/8),this.r.push(t,e,r,c),this.r2.push(h,d,u,M),this.int.push(a,f,w,g),this.n++}build(n){if(!this.n)return null;const s=new hs;s.setAttribute("position",new ht(this.pos,3)),s.setAttribute("normal",new ht(this.nor,3)),s.setAttribute("uv",new ht(this.uv,2)),s.setAttribute("aRoad",new ht(this.r,4)),s.setAttribute("aRoad2",new ht(this.r2,4)),s.setAttribute("aInt",new ht(this.int,4)),s.setIndex(this.n>65535?new ds(this.idx,1):new us(this.idx,1)),s.computeBoundingSphere();const o=new ps(s,n);return o.receiveShadow=!0,o.matrixAutoUpdate=!1,o.updateMatrix(),o}}class Bt{constructor(n=1){this.pos=[],this.nor=[],this.uv=[],this.col=[],this.idx=[],this.n=0,this.uvScale=n,this.st=null,this.cur=Rt}v(n,s,o,t,e,r,c,h,d){return this.pos.push(n,s,o),this.nor.push(t,e,r),this.st&&this.st.push(this.cur[0],this.cur[1],this.cur[2],this.cur[3]),h===void 0&&(Math.abs(e)>=.5?(h=n/this.uvScale,d=o/this.uvScale):(h=(n*Math.abs(r)+o*Math.abs(t))/this.uvScale,d=s/this.uvScale)),this.uv.push(h,d),this.col.push(c[0],c[1],c[2]),this.n++}tri(n,s,o){const t=this.pos,e=this.nor,r=t[n*3],c=t[n*3+1],h=t[n*3+2],d=t[s*3]-r,u=t[s*3+1]-c,a=t[s*3+2]-h,f=t[o*3]-r,w=t[o*3+1]-c,g=t[o*3+2]-h,l=u*g-a*w,M=a*f-d*g,S=d*w-u*f;l*e[n*3]+M*e[n*3+1]+S*e[n*3+2]>=0?this.idx.push(n,s,o):this.idx.push(n,o,s)}quad(n,s,o,t){this.tri(n,s,o),this.tri(n,o,t)}quadP(n,s,o,t,e,r){const c=this.v(n[0],n[1],n[2],e[0],e[1],e[2],r),h=this.v(s[0],s[1],s[2],e[0],e[1],e[2],r),d=this.v(o[0],o[1],o[2],e[0],e[1],e[2],r),u=this.v(t[0],t[1],t[2],e[0],e[1],e[2],r);this.quad(c,h,d,u)}box(n,s,o,t,e,r,c,h){const d=Math.cos(c),u=Math.sin(c),a=[[-t/2,-r/2],[t/2,-r/2],[t/2,r/2],[-t/2,r/2]].map(([w,g])=>[n+w*d-g*u,o+w*u+g*d]),f=s+e;for(let w=0;w<4;w++){const g=a[w],l=a[(w+1)%4],M=(g[0]+l[0])/2-n,S=(g[1]+l[1])/2-o,I=Math.hypot(M,S)||1;this.quadP([g[0],s,g[1]],[l[0],s,l[1]],[l[0],f,l[1]],[g[0],f,g[1]],[M/I,0,S/I],h)}return this.quadP([a[0][0],f,a[0][1]],[a[1][0],f,a[1][1]],[a[2][0],f,a[2][1]],[a[3][0],f,a[3][1]],[0,1,0],h),this.quadP([a[0][0],s,a[0][1]],[a[1][0],s,a[1][1]],[a[2][0],s,a[2][1]],[a[3][0],s,a[3][1]],[0,-1,0],h),a}build(n,{cast:s=!1,receive:o=!0}={}){if(!this.n)return null;const t=new hs;t.setAttribute("position",new ht(this.pos,3)),t.setAttribute("normal",new ht(this.nor,3)),t.setAttribute("uv",new ht(this.uv,2)),t.setAttribute("color",new ht(this.col,3)),this.st&&t.setAttribute("aSt",new ht(this.st,4)),t.setIndex(this.n>65535?new ds(this.idx,1):new us(this.idx,1)),t.computeBoundingSphere();const e=new ps(t,n);return e.castShadow=s,e.receiveShadow=o,e.matrixAutoUpdate=!1,e.updateMatrix(),e}}function at(p){const n=p.length,s=[],o=[0];for(let e=0;e<n-1;e++){const r=p[e+1][0]-p[e][0],c=p[e+1][1]-p[e][1],h=Math.hypot(r,c)||1e-6;s.push([r/h,c/h,h]),o.push(o[e]+h)}const t=[];for(let e=0;e<n;e++){const r=s[Math.max(0,e-1)],c=s[Math.min(n-2,e)],h=[-r[1],r[0]],d=[-c[1],c[0]];let u=h[0]+d[0],a=h[1]+d[1];const f=Math.hypot(u,a);f<.001?(u=d[0],a=d[1]):(u/=f,a/=f);const w=1/Math.max(.5,u*d[0]+a*d[1]);t.push([u*w,a*w])}return{d:s,s:o,m:t,L:o[n-1]}}function et(p,n,s){const o=n.s;let t=0;if(s<=0)t=0;else if(s>=n.L)t=p.length-2;else{let r=0,c=o.length-1;for(;c-r>1;){const h=r+c>>1;o[h]<=s?r=h:c=h}t=r}t=ot(t,0,p.length-2);const e=ot((s-o[t])/(n.d[t][2]||1),0,1);return[p[t][0]+(p[t+1][0]-p[t][0])*e,p[t][1]+(p[t+1][1]-p[t][1])*e,n.d[t][0],n.d[t][1],t,e]}function Xt(p,n,s){const o=[],t=[];for(let e=0;e<p.length;e++)if(o.push(p[e]),t.push(s?s[e]:0),e+1<p.length){const r=Math.hypot(p[e+1][0]-p[e][0],p[e+1][1]-p[e][1]),c=Math.floor(r/n);for(let h=1;h<=c;h++){const d=h/(c+1);o.push([p[e][0]+(p[e+1][0]-p[e][0])*d,p[e][1]+(p[e+1][1]-p[e][1])*d]),t.push(0)}}return{pts:o,flags:t}}function Xs(p,n,s,o,t=4,e=18){const r=s.L,c=Math.min(o[0]||0,r),h=Math.min(o[1]||0,r),d=[];c>0&&c<r&&d.push(c),h>0&&r-h>0&&Math.abs(r-h-c)>.5&&d.push(r-h);const u=g=>c>0&&g<c+1e-6||h>0&&g>r-h-1e-6,a=[],f=[],w=[];for(let g=0;g<p.length;g++){if(a.push(p[g]),f.push(n?n[g]:0),w.push(s.s[g]),g+1>=p.length)continue;const l=s.s[g],M=s.s[g+1],S=p[g],I=p[g+1],x=v=>{const i=(v-l)/Math.max(1e-9,M-l);a.push([S[0]+(I[0]-S[0])*i,S[1]+(I[1]-S[1])*i]),f.push(0),w.push(v)},P=[l,...d.filter(v=>v>l+.5&&v<M-.5).sort((v,i)=>v-i),M];for(let v=0;v+1<P.length;v++){const i=P[v],m=P[v+1],z=u((i+m)/2)?t:e,b=Math.floor((m-i)/z);for(let L=1;L<=b;L++)x(i+(m-i)*L/(b+1));v+2<P.length&&x(m)}}return{pts:a,flags:f,s:w}}function Gs(p,n,s,o){const t=[et(p,n,s).slice(0,2)];for(let e=1;e<p.length-1;e++)n.s[e]>s+.05&&n.s[e]<o-.05&&t.push(p[e]);return t.push(et(p,n,o).slice(0,2)),t}function os(p,n,s){const o=s.filter(r=>r>.05&&r<n.L-.05).sort((r,c)=>r-c);if(!o.length)return p;const t=[p[0]];let e=0;for(let r=0;r<p.length-1;r++){for(;e<o.length&&o[e]<n.s[r+1]-.05;){if(o[e]>n.s[r]+.05){const c=(o[e]-n.s[r])/n.d[r][2];t.push([p[r][0]+(p[r+1][0]-p[r][0])*c,p[r][1]+(p[r+1][1]-p[r][1])*c])}e++}t.push(p[r+1])}return t}const ut=p=>`${Math.round(p[0]*10)},${Math.round(p[1]*10)}`,ns=.5,Us=15,$s=30,Zs=60,as=.02,Vs={top:58,lowerGap:9,anchorage:146,minWet:800,minLen:1200,farShore:1500,maxOffset:45};class de{constructor({roads:n,rail:s,raster:o,isWater:t,surface:e,deckHolds:r=[],street:c=null,crossings:h=[],kerbs:d=[],signals:u=[]}){this.street=c||null,this.crossIn=c&&h||[],this.kerbIn=c&&d||[],this.signalIn=c&&u||[],this.deckHolds=(r||[]).filter(a=>a&&a.name).map(a=>({...Vs,...a})),this.heldDecks=[],this.input=n||[],this.surface=e||null,this.corridors=[],this.railIn=s||[],this.raster=o,this.isWater=t||(()=>!1),this.roadBuf=new Bs,this.solid=new Bt(6),this.railBuf=new Bt(1),this.deckHash=new Ft(16),this.segHash=new Ft(16),this.list=[],this.piers=[],this.minimap=[],this.minimapClass=[],this.street&&(this.solid.st=[]),this.crossStats=null}gh(n,s){return this.surface?this.surface.heightAt(n,s):0}gn(n,s){return this.surface?this.surface.normalAt(n,s,[0,1,0]):[0,1,0]}vg(n,s,o,t,e){const r=this.gn(s,o);return n.v(s,this.gh(s,o)+t,o,r[0],r[1],r[2],e)}quadG(n,s,o,t,e,r,c){n.quad(this.vg(n,s[0],s[1],r,c),this.vg(n,o[0],o[1],r,c),this.vg(n,t[0],t[1],r,c),this.vg(n,e[0],e[1],r,c))}prepare(){this._prepared=!0;const n=[];for(const t of this.input){if(!t||!Array.isArray(t.p)||t.p.length<2)continue;const e=t.p.filter(u=>u&&isFinite(u[0])&&isFinite(u[1]));if(e.length<2)continue;const r=[e[0]],c=[t.x&&t.x.includes(0)?1:0],h=new Set(t.x||[]);for(let u=1;u<e.length;u++){const a=r[r.length-1];if(Math.hypot(e[u][0]-a[0],e[u][1]-a[1])<.05){h.has(u)&&(c[c.length-1]=1);continue}r.push(e[u]),c.push(h.has(u)?1:0)}if(r.length<2)continue;const d=Fs(t);n.push({r:t,pts:r,flags:c,st:d,bridge:!!(t.b||t.ly>0&&/^(motorway|trunk)/.test(d.cls))&&!d.minor,filler:!!t.filler})}this.roads=n;const s=new Map;for(let t=0;t<n.length;t++){const e=n[t];e.st.minor||e.filler||e.flags.forEach((r,c)=>{if(!r)return;const h=ut(e.pts[c]);let d=s.get(h);d||(d=[],s.set(h,d));const u=[];c>0&&u.push(Math.atan2(e.pts[c][1]-e.pts[c-1][1],e.pts[c][0]-e.pts[c-1][0])),c<e.pts.length-1&&u.push(Math.atan2(e.pts[c+1][1]-e.pts[c][1],e.pts[c+1][0]-e.pts[c][0])),d.push({ri:t,i:c,hw:e.st.hw+(e.st.sidewalk,0),dirs:u,bridge:e.bridge,service:e.st.base==="service"})})}const o=(t,e)=>{let r=Math.abs(t-e)%Math.PI;return Math.min(r,Math.PI-r)};for(const t of n){if(t.ints=[],t.xints=[],t.pp0=at(t.pts),t.st.minor||t.filler)continue;const e=t.pp0;t.flags.forEach((r,c)=>{if(!r)return;const h=s.get(ut(t.pts[c]));if(!h||h.reduce((a,f)=>a+f.dirs.length,0)<3)return;const d=Math.atan2(t.pts[Math.min(c+1,t.pts.length-1)][1]-t.pts[Math.max(0,c-1)][1],t.pts[Math.min(c+1,t.pts.length-1)][0]-t.pts[Math.max(0,c-1)][0]);let u=0;for(const a of h)n[a.ri]===t||a.service||a.dirs.some(f=>o(f,d)>.45)&&(u=Math.max(u,a.hw));u>0&&t.ints.push({s:e.s[c],r:u,i:c})})}this.junctions=[];for(const t of s.values()){const e=[];for(const r of t){const c=n[r.ri],h=c.ints.find(d=>d.i===r.i);e.push({R:c,s:c.pp0.s[r.i],r:h?h.r:0})}if(e.some(r=>r.r>0)&&e.length>=2){const r=n[t[0].ri].pts[t[0].i];this.junctions.push({x:r[0],z:r[1],members:e})}}if(this.findGeometricJunctions(n),this.street&&this.assignCrossings(n),this.footZones(n),this.raster)for(const t of n){if(t.st.minor||t.filler)continue;if(t.bridge){for(const c of t.zonePolys)this.raster.fillPolygon([c],nt.ROAD);continue}const e=at(t.pts),r=t.st.base==="service"?nt.SERVICE:nt.ROAD;for(let c=0;c<t.pts.length-1;c++){const h=t.pts[c],d=t.pts[c+1],u=e.m[c],a=e.m[c+1],f=t.st.hw;this.raster.fillPolygon([[[h[0]-u[0]*f,h[1]-u[1]*f],[d[0]-a[0]*f,d[1]-a[1]*f],[d[0]+a[0]*f,d[1]+a[1]*f],[h[0]+u[0]*f,h[1]+u[1]*f]]],r)}}this.groundProfiles(n)}findGeometricJunctions(n){const s=n.filter(a=>!a.bridge&&!a.st.minor&&!a.filler&&a.st.base!=="service"),o=24,t=new Map,e=[],r=(a,f)=>(a+4096)*8192+(f+4096);for(const a of s){const f=a.pts,w=a.pp0;for(let g=0;g<f.length-1;g++){const l=f[g],M=f[g+1],S=e.length;e.push({R:a,a:l,b:M,s0:w.s[g],L:w.d[g][2],dx:w.d[g][0],dz:w.d[g][1]});const I=Math.floor((Math.min(l[0],M[0])-2)/o),x=Math.floor((Math.max(l[0],M[0])+2)/o),P=Math.floor((Math.min(l[1],M[1])-2)/o),v=Math.floor((Math.max(l[1],M[1])+2)/o);for(let i=I;i<=x;i++)for(let m=P;m<=v;m++){const z=r(i,m);let b=t.get(z);b||t.set(z,b=[]),b.push(S)}}}const c=(a,f,w)=>a.ints.some(g=>Math.abs(g.s-f)<w)||a.xints.some(g=>Math.abs(g.s-f)<w);let h=0;const d=(a,f,w,g,l,M)=>{c(a,f,3)||c(w,g,3)||(a.xints.push({s:f,r:w.st.hw,x:l,z:M}),w.xints.push({s:g,r:a.st.hw,x:l,z:M}),this.junctions.push({x:l,z:M,members:[{R:a,s:f,r:w.st.hw},{R:w,s:g,r:a.st.hw}],geo:!0}),h++)},u=new Set;for(const a of t.values())for(let f=0;f<a.length;f++)for(let w=f+1;w<a.length;w++){const g=e[a[f]],l=e[a[w]];if(g.R===l.R||(g.R.r.ly||0)!==(l.R.r.ly||0))continue;const M=a[f]<a[w]?a[f]*1048576+a[w]:a[w]*1048576+a[f];if(u.has(M)||(u.add(M),Math.abs(g.dx*l.dx+g.dz*l.dz)>.9))continue;const S=g.dx*l.dz-g.dz*l.dx,I=l.a[0]-g.a[0],x=l.a[1]-g.a[1],P=(I*l.dz-x*l.dx)/S,v=(I*g.dz-x*g.dx)/S;P<0||P>g.L||v<0||v>l.L||d(g.R,g.s0+P,l.R,l.s0+v,g.a[0]+g.dx*P,g.a[1]+g.dz*P)}for(const a of s){const f=a.pts,w=a.pp0,g=w.L;for(const l of[0,1]){if(c(a,l?g:0,3))continue;const S=l?f[f.length-1]:f[0],I=l?w.d[w.d.length-1]:w.d[0],x=l?I[0]:-I[0],P=l?I[1]:-I[1];let v=null;const i=Math.floor(S[0]/o),m=Math.floor(S[1]/o);for(let b=i-1;b<=i+1;b++)for(let L=m-1;L<=m+1;L++){const k=t.get(r(b,L));if(k)for(const y of k){const R=e[y];if(R.R===a||(R.R.r.ly||0)!==(a.r.ly||0)||Math.abs(R.dx*x+R.dz*P)>.9)continue;const T=x*R.dz-P*R.dx,N=R.a[0]-S[0],j=R.a[1]-S[1],O=(N*R.dz-j*R.dx)/T,E=(N*P-j*x)/T;if(E<-.5||E>R.L+.5)continue;const _=R.R.st.hw+1.5;O<-_||O>_||v&&Math.abs(O)>=Math.abs(v.u)||(v={S:R,u:O,t:ot(E,0,R.L)})}}if(!v)continue;const z=v.S;d(a,l?g+v.u:-v.u,z.R,z.s0+v.t,S[0]+x*v.u,S[1]+P*v.u)}}for(const a of n)a.xints.sort((f,w)=>f.s-w.s);this.geoJunctions=h}assignCrossings(n){const s=this.street,o=this.crossIn,t=o.length>0,e=Is(s.crossing.style),r=s.crossing.unmapped||"signals",c=16,h=(l,M)=>(l+4096)*8192+(M+4096),d=l=>{const M=new Map;return l.forEach((S,I)=>{const x=h(Math.floor(S[0]/c),Math.floor(S[1]/c));let P=M.get(x);P||M.set(x,P=[]),P.push(I)}),M},u=d(o),a=d(this.signalIn),f=(l,M,S,I,x)=>{for(let P=Math.floor((S-x)/c);P<=Math.floor((S+x)/c);P++)for(let v=Math.floor((I-x)/c);v<=Math.floor((I+x)/c);v++)for(const i of l.get(h(P,v))||[])if(Math.hypot(M[i][0]-S,M[i][1]-I)<x)return!0;return!1},w=new Uint8Array(o.length),g={arms:0,mapped:0,none:0,internal:0,mids:0,crossings:o.length};for(const l of n){if(l.arms=new Map,l.mids=[],l.bridge||l.st.minor||l.filler)continue;const M=l.pp0,S=l.pts,I=l.ints.concat(l.xints||[]).map(v=>({s:v.s,r:Math.abs(v.r)})).sort((v,i)=>v.s-i.s),x=[];if(t&&l.st.base!=="service"){const v=Math.min(2.5,l.st.hw);for(let i=0;i<S.length-1;i++){const m=S[i],z=S[i+1],[b,L,k]=M.d[i];for(let y=Math.floor((Math.min(m[0],z[0])-v)/c);y<=Math.floor((Math.max(m[0],z[0])+v)/c);y++)for(let R=Math.floor((Math.min(m[1],z[1])-v)/c);R<=Math.floor((Math.max(m[1],z[1])+v)/c);R++)for(const T of u.get(h(y,R))||[]){if(w[T])continue;const N=o[T],j=N[0]-m[0],O=N[1]-m[1],E=j*b+O*L;E<-.05||E>k+.05||Math.abs(j*L-O*b)>v||(w[T]=1,x.push({s:M.s[i]+ot(E,0,k),m:N[2]|0,t:N[3]??-1}))}}}const P=new Map;for(const v of x){let i=null,m=1/0;for(const z of I){const b=Math.abs(v.s-z.s);b<m&&(m=b,i=z)}if(i&&m<i.r+14){const z=wt(i.s,v.s>=i.s?1:-1),b=P.get(z);(!b||Math.abs(Math.abs(v.s-i.s)-i.r-2.5)<Math.abs(Math.abs(b.s-i.s)-i.r-2.5))&&P.set(z,v)}else v.m!==zt.NONE&&v.s>2&&v.s<M.L-2&&(l.mids.push({s:v.s,code:v.m||e,t:v.t}),g.mids++)}for(const v of I){const i=et(S,M,v.s);for(const m of[1,-1]){if((m>0?M.L-v.s:v.s)<.5)continue;const z=wt(v.s,m),b=P.get(z),L=I.some(T=>T!==v&&(T.s-v.s)*m>0&&Math.abs(T.s-v.s)<v.r+T.r+5);let k,y=0,R=-1;b?(k=b.m||e,y=ot(Math.abs(b.s-v.s),v.r+2,v.r+14),R=b.t,g.mapped++):L?(k=0,g.internal++):!t||r==="all"?k=e:r==="none"?k=zt.NONE:k=f(a,this.signalIn,i[0],i[1],v.r+14)?e:zt.NONE,k===zt.NONE&&g.none++,g.arms++,l.arms.set(z,{code:k,off:y,t:R})}}}this.crossStats=g}tactileAt(n,s,o){if(o&&o.t===1)return!0;let t=null,e=7;for(const r of this.kerbIn){const c=Math.hypot(r[0]-n,r[1]-s);c<e&&r[3]!==-1&&(e=c,t=r)}return t?t[3]===1:!(o&&o.t===0)}groundProfiles(n){this.corridors=[];for(const s of n){if(s.bridge||s.st.minor)continue;const o=s.pts.length,t=Xt(s.pts,5,s.flags.map((u,a)=>u||a===0||a===o-1?1:0));if(s.gpts=t.pts,!this.surface)continue;const e=t.flags,r=s.gpts.length,c=s.gpts.map(u=>this.surface.baseAt(u[0],u[1])),h=c.slice(),d=new Float64Array(r);for(let u=0;u<12&&r>2;u++){for(let a=0;a<r;a++)d[a]=e[a]||a===0||a===r-1?c[a]:.25*h[a-1]+.5*h[a]+.25*h[a+1];for(let a=0;a<r;a++)h[a]=d[a]}s.ghs=h,this.corridors.push({pts:s.gpts,hs:h,core:s.st.hw+(s.st.sidewalk||0)+3,blend:8})}}build(){this._prepared||this.prepare();const n=this.roads;this.solveBridges(n),this.buildCorners();for(const s of n){const o=s.st;if(o.minor){this.minorPath(s);continue}let t=s.bridge?s.dpts:s.gpts||s.pts;const e=s.bridge?s.dints:s.ints;let r=e;if(!s.bridge&&s.xints&&s.xints.length&&(r=e.concat(s.xints.map(d=>({s:d.s,r:-d.r}))).sort((d,u)=>d.s-u.s),t=os(t,at(t),s.xints.map(d=>d.s))),this.street&&!s.bridge&&!s.filler&&s.arms){r=r.map(u=>({...u,xa:s.arms.get(wt(u.s,1)),xb:s.arms.get(wt(u.s,-1))}));for(const u of s.mids){const a={code:u.code,off:0};r.push({s:u.s,r:0,xa:a,xb:a})}r.sort((u,a)=>u.s-a.s);const d=[];for(const u of r){const a=Math.abs(u.r);a>0?d.push(u.s-a-yt[1],u.s-a+yt[0],u.s+a-yt[0],u.s+a+yt[1]):d.push(u.s)}t=os(t,at(t),d)}const c=at(t);this.ribbon(t,c,s.bridge?s.hs:null,o,r,s.bridge?s.dzone:null),s.bridge?this.deckStructure(s,t,c):s.filler||this.sidewalks(s,t,c);const h=s.bridge?s.hs:t.map(d=>this.gh(d[0],d[1]));if(s.bridge)for(let d=0;d<t.length-1;d++)s.dzone[d]&&s.dzone[d+1]&&this.segHash.add({ax:t[d][0],az:t[d][1],bx:t[d+1][0],bz:t[d+1][1],ha:h[d]+.05,hb:h[d+1]+.05,hw:o.hw,ext:.6,road:s,zone:!0});else for(let d=0;d<t.length-1;d++)this.segHash.add({ax:t[d][0],az:t[d][1],bx:t[d+1][0],bz:t[d+1][1],ha:h[d]+.05,hb:h[d+1]+.05,hw:o.hw,ext:o.hw,road:s});this.list.push({pts:t,pp:c,st:o,ints:e,bridge:s.bridge,hs:h,hg:s.bridge?s.hg:null,filler:s.filler,name:s.r.n}),s.filler||(this.minimap.push(t.map(d=>[d[0],d[1]])),this.minimapClass.push(o.cls))}this.rails()}ribbon(n,s,o,t,e,r=null){const c=this.roadBuf,h=n.length,d=t.lanes,u=t.oneway?1:0,a=t.markings,f=t.hw,w=t.parkW,g=.05,l=this.street,M=l&&t.sidewalk>0?1:0,S=l&&!o?s.s.map(x=>{let P=0;for(const v of e){const i=Math.abs(v.r);i>0&&(P=Math.max(P,1-Qs(i-yt[0],i+yt[1],Math.abs(x-v.s))))}return P*Js}):null;let I=0;for(let x=0;x<h-1;x++){const P=s.s[x],v=s.s[x+1];for(;I<e.length&&e[I].s<P-1e-6;)I++;let i=null,m=null;for(let K=e.length-1;K>=0;K--)if(e[K].s<=P+1e-6){i=e[K];break}for(let K=0;K<e.length;K++)if(e[K].s>=v-1e-6){m=e[K];break}const z=i?i.s:-1e5,b=i?i.r:0,L=m?m.s:1e5,k=m?m.r:0,y=n[x],R=n[x+1],T=s.m[x],N=s.m[x+1],j=[y[0]-T[0]*f,y[1]-T[1]*f],O=[y[0]+T[0]*f,y[1]+T[1]*f],E=[R[0]-N[0]*f,R[1]-N[1]*f],_=[R[0]+N[0]*f,R[1]+N[1]*f],W=K=>o&&!(r&&r[K]),$=(K,Z)=>(W(Z)?o[Z]:this.gh(K[0],K[1])+(o?as:0))+g-(S?S[Z]:0),B=(K,Z)=>W(Z)?null:this.gn(K[0],K[1]),X=l?te(i&&i.xa,m&&m.xb,M):0,G=c.v(j[0],$(j,x),j[1],-f,P,f,w,d,u,a,z,b,L,k,B(j,x),X),tt=c.v(O[0],$(O,x),O[1],f,P,f,w,d,u,a,z,b,L,k,B(O,x),X),J=c.v(E[0],$(E,x+1),E[1],-f,v,f,w,d,u,a,z,b,L,k,B(E,x+1),X),lt=c.v(_[0],$(_,x+1),_[1],f,v,f,w,d,u,a,z,b,L,k,B(_,x+1),X);cs(c,G,J,tt),cs(c,tt,J,lt)}}sidewalkCuts(n,s){const o=[];for(const t of n.xints&&n.xints.length?n.ints.concat(n.xints):n.ints){const e=Math.abs(t.r)+.2,r=n.cutOv&&n.cutOv.get(wt(t.s,s)),c=r&&r.b!==void 0?r.b:e,h=r&&r.f!==void 0?r.f:e;o.push([t.s-c,t.s+h,!!(r&&r.b!==void 0),!!(r&&r.f!==void 0)])}return o}sidewalks(n,s,o){const t=n.st,e=t.sidewalk;if(!e)return;const r=t.hw,c=o.L,h=1;for(const d of[-1,1]){const u=this.sidewalkCuts(n,d),a=[];for(let w=0;w<=c+1e-6;w+=h){const[g,l,M,S]=et(s,o,Math.min(w,c)),I=-S*d,x=M*d;let P=!u.some(([v,i])=>w>v&&w<i);if(P&&this.raster){for(const v of[r+.9,r+e-.3])if(this.raster.get(g+I*v,l+x*v)&(nt.ROAD|nt.WATER)){P=!1;break}}a.push(P)}let f=-1;for(let w=0;w<=a.length;w++){if(w<a.length&&a[w]){f<0&&(f=w);continue}if(f>=0){let g=f===0?0:f*h-h*.5,l=w===a.length?c:Math.min(c,(w-1)*h+h*.5),M=!0,S=!0;for(const[I,x,,P]of u)g>I&&g<x+h*1.01&&(g=x,P&&(M=!1));for(const[I,x,P]of u)l<x&&l>I-h*1.01&&(l=I,P&&(S=!1));l-g>1&&this.sidewalkStrip(s,o,g,l,d,r,e,M,S,c),f=-1}}}}frontage(n,s,o,t,e){const r=this.raster;if(!r)return e;for(let c=e+.5;c<=e+7.01;c+=.5){const h=r.get(n+o*c,s+t*c);if(h&nt.BUILDING)return c+.35;if(h&(nt.ROAD|nt.SERVICE|nt.WATER|nt.PARK))return Math.max(e,c-.9)}return e}sidewalkStrip(n,s,o,t,e,r,c,h=!0,d=!0,u=s.L){let a=[];const f=et(n,s,o),w=et(n,s,t);a.push([f[0],f[1]]);for(let k=1;k<n.length-1;k++)s.s[k]>o+.05&&s.s[k]<t-.05&&a.push(n[k]);if(a.push([w[0],w[1]]),a.length<2)return;const g=(k,y)=>k.map((R,T)=>{const N=y.m[T],j=Math.hypot(N[0],N[1])||1;return this.frontage(R[0],R[1],N[0]/j*e,N[1]/j*e,(r+c)*j)/j});let l=at(a),M=g(a,l);if(this.raster&&M.some((k,y)=>y>0&&Math.abs(k-M[y-1])>.6)){const k=[a[0]];for(let y=1;y<a.length;y++)Math.abs(M[y]-M[y-1])>.6&&l.d[y-1][2]>1.2&&k.push([(a[y][0]+a[y-1][0])/2,(a[y][1]+a[y-1][1])/2]),k.push(a[y]);k.length>a.length&&(a=k,l=at(a),M=g(a,l))}const S=this.solid,I=.17,x=.04,P=[.82,.81,.78],v=[.72,.71,.68],i=[.75,.74,.71],m=.3,z=a.length,b=(k,y)=>[a[k][0]+l.m[k][0]*y*e,a[k][1]+l.m[k][1]*y*e],L=k=>this.gh(k[0],k[1]);if(this.street)this.streetStrip(a,l,M,o,t,e,r,h,d,u,n,s);else for(let k=0;k<z-1;k++){const y=b(k,r),R=b(k+1,r),T=b(k,r+m),N=b(k+1,r+m),j=b(k,M[k]),O=b(k+1,M[k+1]);this.quadG(S,y,R,N,T,I,P),this.quadG(S,T,N,O,j,I,v);const E=a[k+1][0]-a[k][0],_=a[k+1][1]-a[k][1],W=Math.hypot(E,_)||1,$=[_/W*e,0,-E/W*e],B=L(y),X=L(R),G=L(j),tt=L(O);S.quadP([y[0],B+x,y[1]],[R[0],X+x,R[1]],[R[0],X+I,R[1]],[y[0],B+I,y[1]],$,i),S.quadP([j[0],G-.4,j[1]],[O[0],tt-.4,O[1]],[O[0],tt+I,O[1]],[j[0],G+I,j[1]],[-$[0],0,-$[2]],i)}if(!this.street)for(const k of[0,z-1]){if(k===0?!h:!d)continue;const y=b(k,r),R=b(k,M[k]),T=k===0?l.d[0]:l.d[l.d.length-1],N=k===0?-1:1,j=L(y),O=L(R);S.quadP([y[0],j+x,y[1]],[R[0],O+x,R[1]],[R[0],O+I,R[1]],[y[0],j+I,y[1]],[T[0]*N,0,T[1]*N],i)}if(this.raster)for(let k=0;k<z-1;k++){const y=b(k,r),R=b(k+1,r),T=b(k,M[k]),N=b(k+1,M[k+1]);this.raster.fillPolygon([[y,R,N,T]],nt.SIDEWALK)}}kerbProfile(n=.17){const s=this.street.kerb,o=pt,t=Math.max(0,Math.min(s.arris,(n-o)*.35)),e=s.batter*ot((n-o)/.14,0,1),r=n-t-o,c=Math.hypot(r,e)||1,h=[[-(e+t),o,-r/c,e/c],[-t,n-t,-r/c,e/c]],d=[];for(let u=0;u<=2;u++){const a=Math.PI-u/2*(Math.PI/2);d.push([Math.cos(a)*t,n-t+Math.sin(a)*t,Math.cos(a),Math.sin(a)])}return{face:h,arris:d,ar:t,bt:e}}streetStrip(n,s,o,t,e,r,c,h,d,u,a,f){const w=this.solid,g=this.street.kerb,l=.17,M=n.length,S=g.top,I=[.82,.81,.78],x=[.72,.71,.68],P=[.75,.74,.71],v=this.kerbProfile(l),i=(b,L)=>{const k=s.m[b],y=Math.hypot(k[0],k[1])||1;return{x:n[b][0]+k[0]*(c+L)*r,z:n[b][1]+k[1]*(c+L)*r,nx:k[0]/y*r,nz:k[1]/y*r}},m=(b,L,k,y,R,T,N,j,O)=>{const E=i(b,L);return w.cur=[T,N,t+s.s[b],j],w.v(E.x,this.gh(E.x,E.z)+k,E.z,E.nx*y,R,E.nz*y,O)},z=b=>[v.face.map(([L,k,y,R])=>[L,k,y,R,ct.FACE,0,k-pt]),v.arris.map(([L,k,y,R])=>[L,k,y,R,ct.KERB,L-S,L]),[[0,l,0,1,ct.WALK,-S,-S],[o[b]-c,l,0,1,ct.WALK,o[b]-c-S,o[b]-c-S]]];for(let b=0;b<M-1;b++){const L=z(b),k=z(b+1);for(let j=0;j<L.length;j++){const O=j===0?P:j===2?x:I,E=L[j].map(W=>m(b,W[0],W[1],W[2],W[3],W[4],W[5],W[6],O)),_=k[j].map(W=>m(b+1,W[0],W[1],W[2],W[3],W[4],W[5],W[6],O));for(let W=0;W+1<E.length;W++)w.quad(E[W],_[W],_[W+1],E[W+1])}const y=i(b,o[b]-c),R=i(b+1,o[b+1]-c);w.cur=[ct.BACK,0,0,0];const T=this.gh(y.x,y.z),N=this.gh(R.x,R.z);w.quadP([y.x,T-.4,y.z],[R.x,N-.4,R.z],[R.x,N+l,R.z],[y.x,T+l,y.z],[y.nx,0,y.nz],P)}for(const b of[0,M-1]){if(b===0?!h:!d)continue;const L=i(b,v.face[0][0]),k=i(b,o[b]-c),y=b===0?s.d[0]:s.d[s.d.length-1],R=b===0?-1:1,T=this.gh(L.x,L.z),N=this.gh(k.x,k.z);w.cur=[ct.BACK,0,0,0],w.quadP([L.x,T+pt,L.z],[k.x,N+pt,k.z],[k.x,N+l,k.z],[L.x,T+l,L.z],[y[0]*R,0,y[1]*R],P)}if(g.throats>0&&e-t>7)for(const[b,L]of[[t>.5,t+1.3],[e<u-.5,e-2.5]])!b||Ys(Math.round(L*3)*7+r*13)>=g.throats||this.throat(a,f,L,L+1.2,r,c,v);w.cur=Rt}throat(n,s,o,t,e,r,c){const h=this.solid,d=pt+.012,u=pt+.1,[a,f]=c.face,w=l=>a[0]+(f[0]-a[0])*(l-a[1])/(f[1]-a[1])-.004,g=[];for(const[l,M]of[[o,d],[t,d],[t,u],[o,u]]){const[S,I,x,P]=et(n,s,l),v=-P*e,i=x*e,m=w(M);h.cur=[ct.THROAT,0,l,u-M],g.push(h.v(S+v*(r+m),this.gh(S,I)+M,I+i*(r+m),v*a[2],a[3],i*a[2],[.3,.3,.3]))}h.quad(g[0],g[1],g[2],g[3]),this.throatCount=(this.throatCount||0)+1}buildCorners(){if(this.tactile=new Bt(1),this.cornerCount=0,this.rampCount=0,!this.junctions)return;const n=s=>s._ppg||(s._ppg=at(s.gpts||s.pts));for(const s of this.junctions){if(s.members.some(t=>t.R.bridge||t.R.filler||t.R.st.minor))continue;const o=[];for(const t of s.members){const e=t.R,r=e.gpts||e.pts,c=n(e),h=c.L,d=e.xints&&e.xints.length?e.ints.concat(e.xints):e.ints;for(const u of[1,-1]){const a=u>0?h-t.s:t.s;if(a<1.5)continue;let f=1/0;for(const S of d){const I=(S.s-t.s)*u;I>.5&&I<f&&(f=I)}const w=et(r,c,ot(t.s+u*Math.min(6,a),0,h));let g=w[0]-s.x,l=w[1]-s.z;const M=Math.hypot(g,l);M<.5||(g/=M,l/=M,o.push({R:e,pts:r,pp:c,s:t.s,dir:u,dx:g,dz:l,ang:Math.atan2(l,g),hw:e.st.hw,sw:e.st.sidewalk||0,r:Math.abs(t.r),avail:Math.min(a-.5,f*.5-.3)}))}}if(!(o.length<2)){o.sort((t,e)=>t.ang-e.ang);for(let t=0;t<o.length;t++){const e=o[t],r=o[(t+1)%o.length];let c=r.ang-e.ang;c<=1e-6&&(c+=Math.PI*2);try{const h=this.cornerCount;this.cornerPatch(s,e,r,c),this.street&&this.cornerCount===h&&this.cornerPatch(s,e,r,c,!0)}catch{}}}}}armPoint(n,s,o,t){const e=et(n.pts,n.pp,ot(n.s+n.dir*s,0,n.pp.L));return[e[0]-e[3]*o*t,e[1]+e[2]*o*t]}cornerPatch(n,s,o,t,e=!1){if(!s.sw||!o.sw||!(s.r>0)||!(o.r>0)||s.R===o.R&&s.dir===o.dir)return;const r=s.dir>0?1:-1,c=o.dir>0?-1:1,h=[n.x,n.z],d=[s.dx,s.dz],u=[-s.dz,s.dx],a=[o.dx,o.dz],f=[-o.dz,o.dx],w=s.hw,g=o.hw,l=(C,A)=>[h[0]+d[0]*C+u[0]*A,h[1]+d[1]*C+u[1]*A],M=(C,A)=>[h[0]+a[0]*C-f[0]*A,h[1]+a[1]*C-f[1]*A],S=t>=2.8,I=Math.min(1.2,s.sw-.5),x=Math.min(1.2,o.sw-.5);let P=I>.6?{c0:s.r+1.4,c1:s.r+3.6,f0:s.r+.9,f1:s.r+4.1,dep:I}:null,v=x>.6?{c0:o.r+1.4,c1:o.r+3.6,f0:o.r+.9,f1:o.r+4.1,dep:x}:null;const i=this.street&&s.R.arms?s.R.arms.get(wt(s.s,s.dir)):null,m=this.street&&o.R.arms?o.R.arms.get(wt(o.s,o.dir)):null,z=(C,A,H,D)=>{if(!C||!D)return D;if(C.code===0||C.code===zt.NONE&&!(C.off>0))return null;const q=C.off>0?C.off:A+2.5;return{c0:q-1.1,c1:q+1.1,f0:q-1.6,f1:q+1.6,dep:H,x:C}};this.street&&!e&&(P=z(i,s.r,I,P),v=z(m,o.r,x,v),P&&P.f1+.3>s.avail&&(P=null),v&&v.f1+.3>o.avail&&(v=null));let b=0,L=0,k=0,y=0,R=null,T=null;if(!S){const C=[-f[0]*g-u[0]*w,-f[1]*g-u[1]*w],A=-d[0]*a[1]+a[0]*d[1];if(Math.abs(A)<1e-4||(b=(-C[0]*a[1]+a[0]*C[1])/A,L=(d[0]*C[1]-d[1]*C[0])/A,b<-.5||L<-.5||b>40||L>40))return;const H=Math.tan(t/2);let D=2/H;const q=(U,rt,St)=>{const ft=U?rt+.1+.6/H-U.f0:0;return ft<=0?U:this.street&&ft<1.5&&U.f1+ft+.3<=St.avail?{...U,c0:U.c0+ft,c1:U.c1+ft,f0:U.f0+ft,f1:U.f1+ft}:null};P=q(P,b,s),v=q(v,L,o),P&&(D=Math.min(D,P.f0-b-.1)),v&&(D=Math.min(D,v.f0-L-.1)),k=Math.max(0,D),y=k*H,y<.25&&(y=0,k=0),R=l(b,w);const F=d[0]+a[0],Y=d[1]+a[1],V=Math.hypot(F,Y)||1;T=[F/V,Y/V]}const N=this.street&&!P&&I>.6?Math.min(s.r+4.4,s.avail):0,j=this.street&&!v&&x>.6?Math.min(o.r+4.4,o.avail):0;let O=Math.max(S?s.r+.5:b+k+.3,P?P.f1+.3:N),E=Math.max(S?o.r+.5:L+k+.3,v?v.f1+.3:j),_=w+s.sw,W=g+o.sw,$=null,B=0,X=0;const G=()=>{const C=[-f[0]*W-u[0]*_,-f[1]*W-u[1]*_],A=-d[0]*a[1]+a[0]*d[1];B=(-C[0]*a[1]+a[0]*C[1])/A,X=(d[0]*C[1]-d[1]*C[0])/A,$=l(B,_)},tt=()=>{const C=this.armPoint(s,O,0,r),A=this.armPoint(o,E,0,c),H=et(s.pts,s.pp,ot(s.s+s.dir*O,0,s.pp.L)),D=et(o.pts,o.pp,ot(o.s+o.dir*E,0,o.pp.L));_=this.frontage(C[0],C[1],-H[3]*r,H[2]*r,w+s.sw),W=this.frontage(A[0],A[1],-D[3]*c,D[2]*c,g+o.sw)};if(tt(),S||(G(),(B>O-.2||X>E-.2)&&(O=Math.max(O,B+.3),E=Math.max(E,X+.3),tt(),G())),O>s.avail||E>o.avail)return;const J=[],lt=[],K=.17,Z=.055,bt=(C,A)=>{J.push({p:C,h:A}),lt.push({p:C,k:!0})},ws=this.armPoint(s,O,w,r),vs=this.armPoint(o,E,g,c);bt(ws,K);const bs=P?[[P.f1,0,K],[P.c1,0,Z],[P.c0,0,Z],[P.f0,0,K]]:[];for(const[C,,A]of bs)J.push({p:l(C,w),h:A}),A===Z?lt.push({p:l(C,w+P.dep),k:!1}):lt.push({p:l(C,w),k:!0});if(S){const C=Math.atan2(u[1],u[0]),A=t-Math.PI;bt(l(0,w),K);const H=A>.05?Math.ceil(A/.22):0;for(let D=1;D<H;D++){const q=C+A*D/H,F=w+(g-w)*(D/H);bt([h[0]+Math.cos(q)*F,h[1]+Math.sin(q)*F],K)}bt(M(0,g),K)}else if(y>0){const C=[R[0]+T[0]*y/Math.sin(t/2),R[1]+T[1]*y/Math.sin(t/2)],A=l(b+k,w),H=M(L+k,g),D=Math.atan2(A[1]-C[1],A[0]-C[0]);let F=Math.atan2(H[1]-C[1],H[0]-C[0])-D;for(;F>Math.PI;)F-=2*Math.PI;for(;F<-Math.PI;)F+=2*Math.PI;const Y=Math.max(2,Math.ceil(Math.abs(F)/.22));for(let V=0;V<=Y;V++){const U=D+F*V/Y;bt([C[0]+Math.cos(U)*y,C[1]+Math.sin(U)*y],K)}}else bt(R,K);const xs=v?[[v.f0,0,K],[v.c0,0,Z],[v.c1,0,Z],[v.f1,0,K]]:[];for(const[C,,A]of xs)J.push({p:M(C,g),h:A}),A===Z?lt.push({p:M(C,g+v.dep),k:!1}):lt.push({p:M(C,g),k:!0});bt(vs,K);const dt=[this.armPoint(o,E,W,c)];if(!S)B<O-.05&&X<E-.05&&dt.push($);else{dt.push(M(0,W));const C=Math.atan2(-f[1],-f[0]),A=t-Math.PI,H=A>.05?Math.ceil(A/.22):0;for(let D=1;D<H;D++){const q=C-A*D/H,F=W+(_-W)*(D/H);dt.push([h[0]+Math.cos(q)*F,h[1]+Math.sin(q)*F])}dt.push(l(0,_))}dt.push(this.armPoint(s,O,_,r));for(const C of dt)lt.push({p:C,k:!1});const mt=lt.map(C=>C.p);for(let C=0;C<mt.length;C++)if(!isFinite(mt[C][0])||!isFinite(mt[C][1]))return;if(Math.abs(ys(mt))<1||ee(mt))return;if(this.raster){const C=[l(Math.max(.5,O-.5),w+1),M(Math.max(.5,E-.5),g+1)];if(!S)C.push(y>0?[R[0]+T[0]*(y/Math.sin(t/2)+.4),R[1]+T[1]*(y/Math.sin(t/2)+.4)]:[R[0]+T[0]*1.2,R[1]+T[1]*1.2]);else{const A=u[0]-f[0],H=u[1]-f[1],D=Math.hypot(A,H);D>.1&&C.push([h[0]+A/D*((w+g)/2+1),h[1]+H/D*((w+g)/2+1)])}for(const A of C)if(this.raster.get(A[0],A[1])&(nt.ROAD|nt.WATER))return}let It;try{It=zs.triangulateShape(mt.map(C=>new Ps(C[0],C[1])),[])}catch{return}if(!It||It.length<mt.length-2)return;rs(s.R,s.s,r,s.dir,O),rs(o.R,o.s,c,o.dir,E);const st=this.solid,Ut=[.82,.81,.78],Lt=[.72,.71,.68],jt=[.75,.74,.71],$t=this.street?this.street.kerb.top:0,ks=C=>{let A=1/0;for(let H=0;H+1<J.length;H++)A=Math.min(A,oe(C,J[H].p,J[H+1].p));return A},Zt=C=>[ct.CORNER,ks(C)-$t,(C[0]-h[0])*d[0]+(C[1]-h[1])*d[1],(C[0]-h[0])*u[0]+(C[1]-h[1])*u[1]-w-$t],Ot=lt.map(C=>(this.street&&(st.cur=Zt(C.p)),this.vg(st,C.p[0],C.p[1],K,C.k?Ut:Lt)));for(const C of It)st.tri(Ot[C[0]],Ot[C[1]],Ot[C[2]]);if(this.street&&this.cornerKerb(J,h,jt,Ut),!this.street)for(let C=0;C+1<J.length;C++){const A=J[C],H=J[C+1];if(Math.max(A.h,H.h)<.07)continue;const D=H.p[0]-A.p[0],q=H.p[1]-A.p[1],F=Math.hypot(D,q);if(F<.02)continue;let Y=q/F,V=-D/F;Y*(h[0]-(A.p[0]+H.p[0])/2)+V*(h[1]-(A.p[1]+H.p[1])/2)<0&&(Y=-Y,V=-V);const U=this.gh(A.p[0],A.p[1]),rt=this.gh(H.p[0],H.p[1]);st.quadP([A.p[0],U+.04,A.p[1]],[H.p[0],rt+.04,H.p[1]],[H.p[0],rt+H.h,H.p[1]],[A.p[0],U+A.h,A.p[1]],[Y,0,V],jt)}for(let C=0;C+1<dt.length;C++){const A=dt[C],H=dt[C+1],D=H[0]-A[0],q=H[1]-A[1],F=Math.hypot(D,q);if(F<.02)continue;let Y=q/F,V=-D/F;Y*(h[0]-(A[0]+H[0])/2)+V*(h[1]-(A[1]+H[1])/2)>0&&(Y=-Y,V=-V);const U=this.gh(A[0],A[1]),rt=this.gh(H[0],H[1]);this.street&&(st.cur=[ct.BACK,0,0,0]),st.quadP([A[0],U-.4,A[1]],[H[0],rt-.4,H[1]],[H[0],rt+K,H[1]],[A[0],U+K,A[1]],[Y,0,V],jt)}for(const[C,A,H]of[[P,l,w],[v,M,g]]){if(!C)continue;const D=Q=>this.gh(Q[0],Q[1]),q=(Q,it)=>[Q[0],D(Q)+it,Q[1]],F=A(C.c0,H),Y=A(C.c1,H),V=A(C.c0,H+C.dep),U=A(C.c1,H+C.dep);if(this.street){const Q=[q(F,Z),q(Y,Z),q(U,K),q(V,K)],it=Ct(Q[0],Q[1],Q[2]),gt=Q.map((Mt,At)=>(st.cur=[ct.RAMP,0,At<2?0:C.dep,0],st.v(Mt[0],Mt[1],Mt[2],it[0],it[1],it[2],[.7,.69,.66])));st.quad(gt[0],gt[1],gt[2],gt[3]);for(const[Mt,At,Qt]of[[A(C.f1,H),Y,U],[A(C.f0,H),F,V]]){const Et=[q(Mt,K),q(At,Z),q(Qt,K)],_t=Ct(Et[0],Et[1],Et[2]),qt=Et.map((Dt,ts)=>(st.cur=Zt(ts===0?Mt:ts===1?At:Qt),st.v(Dt[0],Dt[1],Dt[2],_t[0],_t[1],_t[2],Lt)));st.tri(qt[0],qt[1],qt[2])}st.cur=Rt}else ne(st,q(F,Z),q(Y,Z),q(U,K),q(V,K),[.7,.69,.66]),is(st,q(A(C.f1,H),K),q(Y,Z),q(U,K),Lt),is(st,q(A(C.f0,H),K),q(F,Z),q(V,K),Lt);if(this.street){const Q=A((C.c0+C.c1)/2,H+.3);if(!this.tactileAt(Q[0],Q[1],C.x)){this.rampCount++;continue}}const rt=(Q,it)=>{const gt=A(Q,H+it);return[gt[0],D(gt)+Z+it/C.dep*(K-Z)+.006,gt[1]]},St=C.c0+.12,ft=C.c1-.12,Ht=.06,Wt=.66,Ms=[1,1,1],Vt=this.tactile,Jt=(ft-St)/.5,Yt=(Wt-Ht)/.5,kt=[rt(St,Ht),rt(ft,Ht),rt(ft,Wt),rt(St,Wt)],Kt=Ct(kt[0],kt[1],kt[2]),Tt=[[0,0],[Jt,0],[Jt,Yt],[0,Yt]].map((Q,it)=>Vt.v(kt[it][0],kt[it][1],kt[it][2],Kt[0],Kt[1],Kt[2],Ms,Q[0],Q[1]));Vt.quad(Tt[0],Tt[1],Tt[2],Tt[3]),this.rampCount++}st.cur=Rt,this.raster&&this.raster.fillPolygon([mt],nt.SIDEWALK),this.cornerCount++}cornerKerb(n,s,o,t){const e=this.solid,r=n.length;if(r<2)return;const c=[];for(let a=0;a+1<r;a++){const f=n[a].p,w=n[a+1].p,g=w[0]-f[0],l=w[1]-f[1],M=Math.hypot(g,l)||1;let S=l/M,I=-g/M;S*(s[0]-(f[0]+w[0])/2)+I*(s[1]-(f[1]+w[1])/2)<0&&(S=-S,I=-I),c.push([S,I,M])}let h=0;const d=n.map((a,f)=>{const w=c[Math.max(0,f-1)],g=c[Math.min(c.length-1,f)];let l=w[0]+g[0],M=w[1]+g[1];const S=Math.hypot(l,M)||1;l/=S,M/=S;const I=this.kerbProfile(Math.max(a.h,pt+.01)),x={p:a.p,nx:l,nz:M,u:h,prof:I};return f<c.length&&(h+=c[f][2]),x}),u=(a,f,w,g,l,M,S,I)=>{const x=a.p[0]-a.nx*f,P=a.p[1]-a.nz*f;return e.cur=[M,0,a.u,S],e.v(x,this.gh(x,P)+w,P,-a.nx*g,l,-a.nz*g,I)};for(let a=0;a+1<r;a++){const f=d[a],w=d[a+1];if(!(Math.max(n[a].h,n[a+1].h)<.07||c[a][2]<.02))for(const[g,l,M]of[["face",ct.FACE,o],["arris",ct.KERB,t]]){const S=f.prof[g].map(([x,P,v,i])=>u(f,x,P,v,i,l,P-pt,M)),I=w.prof[g].map(([x,P,v,i])=>u(w,x,P,v,i,l,P-pt,M));for(let x=0;x+1<S.length;x++)e.quad(S[x],I[x],I[x+1],S[x+1])}}e.cur=Rt}minorPath(n){const s=n.st,o=this.surface?Xt(n.pts,5).pts:n.pts,t=at(o),e=s.hw,r=this.solid,c=s.cls==="pedestrian"?[.78,.75,.7]:s.cls==="cycleway"?[.55,.42,.38]:s.cls==="steps"?[.7,.7,.68]:[.66,.64,.6],h=s.cls==="pedestrian"?.075:.065;for(let d=0;d<o.length-1;d++){const u=o[d],a=o[d+1],f=t.m[d],w=t.m[d+1];this.quadG(r,[u[0]-f[0]*e,u[1]-f[1]*e],[a[0]-w[0]*e,a[1]-w[1]*e],[a[0]+w[0]*e,a[1]+w[1]*e],[u[0]+f[0]*e,u[1]+f[1]*e],h,c)}s.cls==="pedestrian"&&this.list.push({pts:o,pp:t,st:s,ints:[],bridge:!1,hs:o.map(d=>this.gh(d[0],d[1])),hg:null,filler:!1,name:n.r.n})}solveBridges(n){const s=this.footStreets,o=new Map,t=[],e=i=>{const m=ut(i);let z=o.get(m);return z===void 0&&(z=t.length,o.set(m,z),t.push({p:i,adj:[],target:-1/0,grounded:!1,g:0})),z},r=n.filter(i=>i.bridge);for(const i of r){const m=Xs(i.pts,i.flags,i.pp0,i.zone);i.dpts=m.pts,i.dflags=m.flags,i.ds=m.s;const z=i.pp0.L;i.dzone=i.ds.map(y=>i.zone[0]>0&&y<=i.zone[0]+1e-6||i.zone[1]>0&&y>=z-i.zone[1]-1e-6);const b=/^(motorway|trunk)/.test(i.st.cls),L=Math.max(1,i.r.ly||1),k=b?Math.max(8,6.5*L):6*L;i.dn=i.dpts.map(y=>e(y)),i.dpts.forEach((y,R)=>{const T=t[i.dn[R]],N=this.isWater(y[0],y[1]);if(T.g=N?0:this.gh(y[0],y[1]),T.target=Math.max(T.target,T.g+(N?b?44+8*L:14:k)),R>0){const j=Math.hypot(y[0]-i.dpts[R-1][0],y[1]-i.dpts[R-1][1]);T.adj.push([i.dn[R-1],j,1]),t[i.dn[R-1]].adj.push([i.dn[R],j,1])}}),i.gend[0]&&(t[i.dn[0]].grounded=!0),i.gend[1]&&(t[i.dn[i.dn.length-1]].grounded=!0)}for(const i of r){const m=i.dn.length;for(let z=0;z<m;z++){if(!i.dzone[z]||z===0&&i.gend[0]||z===m-1&&i.gend[1])continue;const b=t[i.dn[z]];b.zone||(b.zone=!0,b.grounded=!0,b.g+=as)}}const c=.06,h=4.6,d=3.6,u=t.length,a=(i,m)=>{const z=new ss;for(let b=0;b<u;b++)Number.isFinite(i[b])&&z.push(i[b],b);for(;z.size;){const b=z.pop();if(!(z.lastKey>i[b]+1e-9))for(const[k,y,R]of t[b].adj){const T=i[b]+c*(R||1)*y;T<i[k]-1e-6&&!(m&&m[k])&&(i[k]=T,z.push(T,k))}}},f=i=>{const m=new ss;for(let z=0;z<u;z++)i[z]>-1/0&&m.push(-i[z],z);for(;m.size;){const z=m.pop();if(!(-m.lastKey<i[z]-1e-9))for(const[L,k,y]of t[z].adj){const R=i[z]-c*(y||1)*k;R>i[L]+1e-6&&(i[L]=R,m.push(-R,L))}}},w=new Map;for(const i of this.deckHolds)for(const[m,z]of this.holdDecks(r,t,i))w.set(m,z);const g=new Float64Array(u).fill(1/0);t.forEach((i,m)=>{i.grounded&&(g[m]=i.g)}),a(g);const l=new Uint8Array(u),M=new Float64Array(u);for(const[i,m]of w)t[i].grounded||(l[i]=1,M[i]=Math.min(m,g[i]));const S=new Float64Array(u);t.forEach((i,m)=>{S[m]=i.grounded?i.g:l[m]?M[m]:i.target}),a(S,l);const I=new Float64Array(u).fill(-1/0);t.forEach((i,m)=>{i.grounded?I[m]=i.g:l[m]&&(I[m]=M[m])}),f(I);for(let i=0;i<u;i++)I[i]>S[i]&&(S[i]=I[i]),l[i]&&(S[i]=M[i]);const x=new Float64Array(u).fill(-1/0);for(const i of r){const m=i.r.n||"",z=i.pp0.L,b=i.gend[0]?i.zone[0]+30:-1,L=i.gend[1]?z-i.zone[1]-30:z+1;for(let k=0;k+1<i.dpts.length;k++){const y=i.dpts[k],R=i.dpts[k+1],T=Math.hypot(R[0]-y[0],R[1]-y[1]);if(T<1e-6)continue;let N=1;for(const O of t[i.dn[k]].adj)O[0]===i.dn[k+1]&&(N=O[2]||1);const j=Math.max(1,Math.ceil(T/3));for(let O=0;O<=j;O++){const E=O/j,_=y[0]+(R[0]-y[0])*E,W=y[1]+(R[1]-y[1])*E,$=i.ds[k]+T*E;if($<b||$>L)continue;let B=0;if(s.forEachNear(_,W,0,(J,lt,K)=>{Math.abs(K)<=J.hw&&(J.road.r.n||"")!==m&&(B=Math.max(B,J.road.st.base==="service"?d:h))}),!B)continue;const X=this.gh(_,W)+.05+B,G=T*E,tt=T-G;X-c*N*G>x[i.dn[k]]&&(x[i.dn[k]]=X-c*N*G),X-c*N*tt>x[i.dn[k+1]]&&(x[i.dn[k+1]]=X-c*N*tt)}}}{let i=!1;for(let m=0;m<u;m++)x[m]>S[m]+.05&&!l[m]&&!t[m].grounded&&(I[m]=Math.max(I[m],x[m]),i=!0);if(i){f(I);for(let m=0;m<u;m++)I[m]>S[m]&&!l[m]&&(S[m]=I[m])}}let P=!1;const v=(i,m,z)=>{for(const b of t[i].adj)b[0]===m&&(b[2]=Math.max(b[2]||1,z));for(const b of t[m].adj)b[0]===i&&(b[2]=Math.max(b[2]||1,z))};for(const i of r){const m=i.dn.length,z=i.ds;let b=0;for(;b<m&&t[i.dn[b]].grounded;)b++;let L=m-1;for(;L>=0&&t[i.dn[L]].grounded;)L--;const k=b>L,y=Math.max(0,b-1),R=Math.min(m-1,L+1),T=k?0:Math.max(1,z[R]-z[y]);for(let N=0;N<2;N++){const j=N===0?[0,b-1]:[L+1,m-1];if(j[0]>j[1])continue;let O=0;for(let E=j[0];E<=j[1];E++)l[i.dn[E]]||(O=Math.max(O,Math.abs(S[i.dn[E]]-t[i.dn[E]].g)));if(!(O<.25)){if(!k){const E=N===0?y:R,_=i.dn[E],W=i.dn[N===0?R:y],$=t[_].g;let B=Math.abs(S[W]-$)/T;for(let G=y+1;G<R;G++){const tt=x[i.dn[G]];tt>$&&(B=Math.max(B,(tt-$)/Math.max(1,Math.abs(z[G]-z[E]))))}const X=Math.max(1,B/c*1.02);for(let G=y+1;G<=R;G++)v(i.dn[G-1],i.dn[G],X)}for(let E=j[0];E<=j[1];E++){const _=i.dn[E];l[_]||(l[_]=1,M[_]=t[_].g)}P=!0}}}if(P){t.forEach((i,m)=>{S[m]=l[m]?M[m]:i.grounded?i.g:i.target}),a(S,l),I.fill(-1/0),t.forEach((i,m)=>{i.grounded?I[m]=i.g:l[m]&&(I[m]=M[m]),x[m]>I[m]&&!l[m]&&!i.grounded&&(I[m]=x[m])}),f(I);for(let i=0;i<u;i++)I[i]>S[i]&&(S[i]=I[i]),l[i]&&(S[i]=M[i])}for(const i of r){i.hs=i.dn.map(z=>S[z]),i.hg=i.dn.map(z=>t[z].g);const m=at(i.dpts);i.dints=[],i.dflags.forEach((z,b)=>{if(z){const L=i.ints.find(k=>k.i!==void 0&&i.pts[k.i]===i.dpts[b]);L&&i.dints.push({s:m.s[b],r:L.r})}});for(let z=0;z<i.dpts.length-1;z++)i.dzone[z]&&i.dzone[z+1]||this.deckHash.add({ax:i.dpts[z][0],az:i.dpts[z][1],bx:i.dpts[z+1][0],bz:i.dpts[z+1][1],ha:i.hs[z]+.05,hb:i.hs[z+1]+.05,hw:i.st.hw-.1,ext:.6,road:i})}this.bridgeCount=r.length}footZones(n){const s=new Set;for(const t of n)if(!t.bridge&&!t.st.minor)for(const e of t.pts)s.add(ut(e));const o=new Ft(32);for(const t of n)if(!(t.bridge||t.st.minor))for(let e=0;e+1<t.pts.length;e++)o.add({ax:t.pts[e][0],az:t.pts[e][1],bx:t.pts[e+1][0],bz:t.pts[e+1][1],hw:t.st.hw,ext:t.st.hw,road:t});this.footStreets=o,this.footZoneCount=0;for(const t of n){if(!t.bridge)continue;const e=t.r.g||[0,0],r=t.pp0.L;t.gend=[!!(e[0]||s.has(ut(t.pts[0]))),!!(e[1]||s.has(ut(t.pts[t.pts.length-1])))],t.zone=[t.gend[0]?this.footZone(t,o,0):0,t.gend[1]?this.footZone(t,o,1):0],t.zonePolys=[];const c=[];t.zone[0]+t.zone[1]>=r-1e-6?c.push([0,r]):(t.zone[0]>0&&c.push([0,t.zone[0]]),t.zone[1]>0&&c.push([r-t.zone[1],r]));for(const[h,d]of c){const u=Gs(t.pts,t.pp0,h,d),a=at(u),f=t.st.hw;for(let w=0;w+1<u.length;w++){const g=u[w],l=u[w+1],M=a.m[w],S=a.m[w+1];t.zonePolys.push([[g[0]-M[0]*f,g[1]-M[1]*f],[l[0]-S[0]*f,l[1]-S[1]*f],[l[0]+S[0]*f,l[1]+S[1]*f],[g[0]+M[0]*f,g[1]+M[1]*f]])}this.footZoneCount++}}}footZone(n,s,o){const t=n.pts,e=n.pp0,r=e.L,c=n.r.n||"",h=o?t[t.length-1]:t[0],d=ut(h),u=o?e.d[e.d.length-1]:e.d[0];let a=-1;for(let f=0;f<=Math.min(r,Zs)+1e-9;f+=ns){const w=f-Math.max(a,0);if(w>$s)break;const[g,l]=et(t,e,o?r-f:f);let M=!1;s.forEachNear(g,l,0,(S,I,x)=>{if(M||Math.abs(x)>S.hw)return;const P=S.road;if(!(c&&(P.r.n||"")===c)&&!(w>Us&&P.st.base!=="service")){if(ut([S.ax,S.az])===d||ut([S.bx,S.bz])===d){const v=Math.hypot(S.bx-S.ax,S.bz-S.az)||1;if(Math.abs(((S.bx-S.ax)*u[0]+(S.bz-S.az)*u[1])/v)>.7)return}M=!0}}),M&&(a=f)}return a<0?0:Math.min(r,a+ns*.5)}holdDecks(n,s,o){const t=new Map,{top:e,lowerGap:r,anchorage:c,minWet:h,minLen:d,farShore:u,maxOffset:a}=o,f=m=>{let z=0;for(let b=1;b<m.length;b++)z+=Math.hypot(m[b][0]-m[b-1][0],m[b][1]-m[b-1][1]);return z};let w=null,g=0;for(const m of n){if(!/^(motorway|trunk)$/.test(m.st.base)||!o.name.test(m.r.n||""))continue;const z=m.dpts;let b=0;for(let L=1;L<z.length;L++){const k=z[L-1],y=z[L];this.isWater((k[0]+y[0])/2,(k[1]+y[1])/2)&&(b+=Math.hypot(y[0]-k[0],y[1]-k[1]))}b>h&&f(z)>d&&b>g&&(g=b,w=z)}if(!w)return t;let l=w.map(m=>[m[0],m[1]]);Math.hypot(l[0][0],l[0][1])>Math.hypot(l[l.length-1][0],l[l.length-1][1])&&l.reverse();const M=at(l),S=M.L;let I=null,x=S;for(let m=0;m<S;m+=4){const[z,b]=et(l,M,m),L=this.isWater(z,b);if(I===null)L&&(I=m);else if(!L&&m>I+u){x=m;break}}if(I===null)return t;const P=I-c,v=x,i=(m,z)=>{let b=0,L=1/0,k=null;for(let y=0;y<l.length-1;y++){const R=l[y],T=M.d[y],N=ot((m-R[0])*T[0]+(z-R[1])*T[1],0,T[2]),j=Math.hypot(R[0]+T[0]*N-m,R[1]+T[1]*N-z);j<L&&(L=j,b=M.s[y]+N,k=T)}return[b,L,k]};for(const m of n){if(!/^(motorway|trunk)$/.test(m.st.base))continue;const z=(m.r.ly||1)<=1;m.dpts.forEach((b,L)=>{const[k,y,R]=i(b[0],b[1]);if(y>a||k<P||k>v)return;const T=m.dpts[Math.min(L+1,m.dpts.length-1)],N=m.dpts[Math.max(0,L-1)],j=T[0]-N[0],O=T[1]-N[1],E=Math.hypot(j,O)||1;Math.abs((j*R[0]+O*R[1])/E)<.95||t.set(m.dn[L],z?e-r:e)})}return this.heldDecks.push({name:String(o.name),s0:P,s1:v,shore:I,top:e,lower:e-r,nodes:t.size}),t}deckStructure(n,s,o){const t=this.solid,e=n.hs,r=n.st.hw,c=n.hg||e.map(()=>0),h=[.62,.61,.58],d=[.42,.41,.4],u=[.75,.74,.7],a=/^(motorway|trunk)/.test(n.st.cls)?1.6:1.2,f=.95,w=.35,g=s.length,l=(x,P)=>[s[x][0]+o.m[x][0]*P,s[x][1]+o.m[x][1]*P];for(let x=0;x<g-1;x++){const P=e[x],v=e[x+1];if(P-c[x]<.25&&v-c[x+1]<.25)continue;const i=o.d[x][0],m=o.d[x][1],z=[-m,0,i],b=[m,0,-i];for(const T of[-1,1]){const N=l(x,r*T),j=l(x+1,r*T),O=l(x,(r-w)*T),E=l(x+1,(r-w)*T),_=T>0?z:b,W=T>0?b:z;t.quadP([N[0],P-a,N[1]],[j[0],v-a,j[1]],[j[0],v+f,j[1]],[N[0],P+f,N[1]],_,h),t.quadP([O[0],P+.04,O[1]],[E[0],v+.04,E[1]],[E[0],v+f,E[1]],[O[0],P+f,O[1]],W,u),t.quadP([O[0],P+f,O[1]],[E[0],v+f,E[1]],[j[0],v+f,j[1]],[N[0],P+f,N[1]],[0,1,0],u)}const L=l(x,-r),k=l(x+1,-r),y=l(x,r),R=l(x+1,r);t.quadP([L[0],P-a,L[1]],[k[0],v-a,k[1]],[R[0],v-a,R[1]],[y[0],P-a,y[1]],[0,-1,0],d)}for(const x of[0,g-1]){if(e[x]-c[x]<1)continue;const P=l(x,-r),v=l(x,r),i=x===0?o.d[0]:o.d[g-2],m=x===0?-1:1;t.quadP([P[0],e[x]-a,P[1]],[v[0],e[x]-a,v[1]],[v[0],e[x]+.05,v[1]],[P[0],e[x]+.05,P[1]],[i[0]*m,0,i[1]*m],h)}const M=o.L,S=x=>this.isWater(...et(s,o,x).slice(0,2)),I=x=>S(x)?70:32;for(let x=14;x<M-4;){const[P,v,i,m,z,b]=et(s,o,x),L=e[z]+(e[z+1]-e[z])*b,k=c[z]+(c[z+1]-c[z])*b;if(L-k>4.2){const y=this.isWater(P,v),R=r>7.5?[-(r-2.6),r-2.6]:[0],T=y?3.2:r>7.5?1.5:1.7,N=Math.atan2(m,i);let j=0;for(const O of R){let E=P-m*O,_=v+i*O,W=!1;for(const G of[0,4,-4,8,-8]){const tt=E+i*G,J=_+m*G;if(!this.raster||!this.raster.any(tt,J,T*.7+.3,nt.ROAD)){E=tt,_=J,W=!0;break}}if(!W)continue;const $=y?-3:this.gh(E,_)-.5,B=L-a;t.box(E,$,_,T,B-$,T,N,[.6,.59,.56]);const X=T*.75;this.piers.push([E-X,$,E+X,B,_-X,_+X]),j++}j===2&&t.box(P,L-a-1.1,v,1.4,1.1,r*2-2,N,[.58,.57,.54])}x+=I(x)}for(let x=0;x<M;x+=6){const P=Math.min(M,x+6),v=et(s,o,x),i=et(s,o,P),m=e[v[4]]+(e[v[4]+1]-e[v[4]])*v[5],z=e[i[4]]+(e[i[4]+1]-e[i[4]])*i[5],b=c[v[4]]+(c[v[4]+1]-c[v[4]])*v[5],L=c[i[4]]+(c[i[4]+1]-c[i[4]])*i[5],k=Math.min(m,z);if(Math.min(m-b,z-L)<4.5)continue;const y=[],R=[];for(const T of[v,i])for(const N of[-1,1])y.push(T[0]-T[3]*r*N),R.push(T[1]+T[2]*r*N);this.piers.push([Math.min(...y),k-a,Math.max(...y),k-.35,Math.min(...R),Math.max(...R)])}}rails(){const n=this.railBuf,s=[.45,.42,.38];for(const o of this.railIn){if(!o||!Array.isArray(o.p)||o.p.length<2||o.b)continue;let t=o.p.filter(a=>a&&isFinite(a[0])&&isFinite(a[1]));if(t.length<2)continue;this.surface&&(t=Xt(t,5).pts);const e=at(t),r=!!o.e,c=a=>this.gh(a[0],a[1]),h=r?.045:.2,d=r?.066:h+.07,u=r?[.36,.36,.37]:[.55,.55,.56];if(!r)for(let a=0;a<t.length-1;a++){const f=t[a],w=t[a+1],g=e.m[a],l=e.m[a+1],M=1.7;this.quadG(this.solid,[f[0]-g[0]*M,f[1]-g[1]*M],[w[0]-l[0]*M,w[1]-l[1]*M],[w[0]+l[0]*M,w[1]+l[1]*M],[f[0]+g[0]*M,f[1]+g[1]*M],.12,s)}for(const a of[-.7175,.7175])for(let f=0;f<t.length-1;f++){const w=t[f],g=t[f+1],l=e.m[f],M=e.m[f+1],S=[w[0]+l[0]*(a-.035),w[1]+l[1]*(a-.035)],I=[g[0]+M[0]*(a-.035),g[1]+M[1]*(a-.035)],x=[w[0]+l[0]*(a+.035),w[1]+l[1]*(a+.035)],P=[g[0]+M[0]*(a+.035),g[1]+M[1]*(a+.035)];this.quadG(n,S,I,P,x,d,u);const v=e.d[f][0],i=e.d[f][1],m=c(S),z=c(I),b=c(x),L=c(P);n.quadP([S[0],m+h,S[1]],[I[0],z+h,I[1]],[I[0],z+d,I[1]],[S[0],m+d,S[1]],[i,0,-v],u),n.quadP([x[0],b+h,x[1]],[P[0],L+h,P[1]],[P[0],L+d,P[1]],[x[0],b+d,x[1]],[-i,0,v],u)}}}meshes(n,s,o){const t=[],e=this.roadBuf.build(n);e&&(e.name="roads",t.push(e));const r=this.solid.build(s,{cast:!0,receive:!0});r&&(r.name="sidewalks+structures",t.push(r));const c=this.railBuf.build(o);if(c&&(c.name="rails",t.push(c)),this.tactile&&this.tactile.n){const h=this.tactile.build(gs(this.street),{cast:!1,receive:!0});h&&(h.name="tactile-pads",t.push(h))}return t}}const wt=(p,n)=>`${Math.round(p*10)}|${n}`,Js=.012,yt=[.3,.7],pt=.03,Ys=p=>(p=Math.imul(p^p>>>15,739982445),p=Math.imul(p^p>>>12,695872825),((p^p>>>15)>>>0)/4294967296),Qs=(p,n,s)=>{const o=ot((s-p)/(n-p),0,1);return o*o*(3-2*o)};function te(p,n,s){const o=t=>ot(Math.round((t&&t.off||0)*10),0,255);return(p&&p.code||0)+8*(n&&n.code||0)+64*(o(p)+256*o(n))+(s?4194304:0)}function rs(p,n,s,o,t){p.cutOv||(p.cutOv=new Map);const e=wt(n,s);let r=p.cutOv.get(e);r||(r={},p.cutOv.set(e,r)),o>0?r.f=t:r.b=t}function se(p,n,s,o){const t=n[0]-p[0],e=n[1]-p[1],r=o[0]-s[0],c=o[1]-s[1],h=t*c-e*r;if(Math.abs(h)<1e-12)return!1;const d=((s[0]-p[0])*c-(s[1]-p[1])*r)/h,u=((s[0]-p[0])*e-(s[1]-p[1])*t)/h;return d>1e-6&&d<1-1e-6&&u>1e-6&&u<1-1e-6}function ee(p){const n=p.length;for(let s=0;s<n;s++)for(let o=s+2;o<n;o++)if(!(s===0&&o===n-1)&&se(p[s],p[(s+1)%n],p[o],p[(o+1)%n]))return!0;return!1}function oe(p,n,s){const o=s[0]-n[0],t=s[1]-n[1],e=o*o+t*t||1e-12,r=ot(((p[0]-n[0])*o+(p[1]-n[1])*t)/e,0,1);return Math.hypot(n[0]+o*r-p[0],n[1]+t*r-p[1])}function Ct(p,n,s){const o=n[0]-p[0],t=n[1]-p[1],e=n[2]-p[2],r=s[0]-p[0],c=s[1]-p[1],h=s[2]-p[2];let d=t*h-e*c,u=e*r-o*h,a=o*c-t*r;const f=Math.hypot(d,u,a)||1;return u<0&&(d=-d,u=-u,a=-a),[d/f,u/f,a/f]}function ne(p,n,s,o,t,e){const r=Ct(n,s,o);p.quad(p.v(...n,...r,e),p.v(...s,...r,e),p.v(...o,...r,e),p.v(...t,...r,e))}function is(p,n,s,o,t){const e=Ct(n,s,o);p.tri(p.v(...n,...e,t),p.v(...s,...e,t),p.v(...o,...e,t))}function cs(p,n,s,o){const t=p.pos,e=t[n*3],r=t[n*3+2];(t[s*3+2]-r)*(t[o*3]-e)-(t[s*3]-e)*(t[o*3+2]-r)>0?p.idx.push(n,s,o):p.idx.push(n,o,s)}function ue(p,n,s,o,t,e,r){const c=p.v(n[0],e,n[1],0,1,0,r),h=p.v(s[0],e,s[1],0,1,0,r),d=p.v(o[0],e,o[1],0,1,0,r),u=p.v(t[0],e,t[1],0,1,0,r);p.quad(c,h,d,u)}export{zt as C,Vs as D,ct as K,nt as R,Hs as S,de as a,le as b,he as c,fe as d,Ws as e,Bt as f,es as g,gs as h,Ks as i,Is as j,Ts as k,ue as q,Fs as r,et as s};
