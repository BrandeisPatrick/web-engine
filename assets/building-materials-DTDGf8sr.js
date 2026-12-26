import{S as M}from"./three.module-CTtinNQV.js";import{c as S}from"./Buildings-CHvX4d9W.js";import{G as R}from"./MaterialPatches-Dl5K5mcV.js";import{NEON_NAMES as g}from"./world-tqROPCQG.js";import{n as k,a as F,C as I,cY as W,q as G,af as E,K as T,L as H,cC as z,S as L}from"./three.core-CCaHzPab.js";import"./arrays-DeFvY70Q.js";import"./FacadeTextures-Cg--1cLr.js";import"./TextureCompress-BnXAIqlf.js";import"./TextureSets-BTOOYzfy.js";import"./mathDet-laHKZuJM.js";import"./standard-QRq98wER.js";import"./spatial-DEpEb3Iv.js";import"./Bounds-DDvO2ssy.js";import"./GBuffer-BQe5y0B3.js";import"./MicroDetail-CF5QC53U.js";import"./preload-helper-BcAn6VXt.js";import"./GLTFLoader-CBemgPce.js";import"./BufferGeometryUtils-BsKX1G2l.js";import"./InstanceSheet-BSFdwo-n.js";import"./bufferRanges-CPmfb8AL.js";import"./Culling-hFL_3Rit.js";import"./Cutting-DKN7xCwH.js";import"./MapWorld-CHlX1qiA.js";import"./Atmosphere-ImSRwlOG.js";import"./ShadowCache-C1L6ADxl.js";import"./PhysicsWorld-Bo_eZkns.js";import"./collision-1DiqL6IG.js";import"./nextTask-DLNY5T1D.js";import"./CulledBatch-Cw1zQdWi.js";import"./Furniture-B0G30CAC.js";import"./VegMaterials-DPDhF9Lz.js";import"./MipChain-CfQUl8gQ.js";import"./Impostors-BHXs4pxW.js";import"./Pass-Dt-qLeGZ.js";import"./Vehicles-B5Jbz66Y.js";import"./Marks-DaeHN3s9.js";import"./NearestLights-CTv5_eBk.js";import"./PartDraw-DzVjt5Gx.js";import"./LooseProps-CR12vd8q.js";import"./DynamicsWorld-CfScSHte.js";import"./state-PuWou6Jb.js";import"./joints-D6D2QShO.js";import"./xpbd-C5oc9roP.js";import"./debug-G1Ks0CNc.js";import"./PoseInterpolator-CTUFB28N.js";import"./LoadJobs-C0_1LwSS.js";import"./TrafficSim-BuFwZ0sq.js";import"./dune-road-Z_H1VUD0.js";import"./palm-BZJPyVIs.js";import"./districts-Bxa-wavs.js";import"./kit-mix-BWkJLN6F.js";const A=`
{
  float mbC = vInfo.x;
  if (fMode == 3 && mbC > 0.5) {
    vec3 wN = normalize((vec4(fNg, 0.0) * viewMatrix).xyz);
    vec2 p = vWuv;
    float pw = max(fwidth(p.x), fwidth(p.y));            // metres per pixel
    float nearK = 1.0 - smoothstep(0.012, 0.05, pw);     // fine detail fades out with distance
    float baseY = vInfo.y >= 0.0 ? vInfo.y / 20.0 : (-vInfo.y - 1.0) / 20.0;            // y < 0: a streak quad (buildings.js)
    float hs = mbC < 1.5 ? vWPos.y - baseY : (vWall.z > 0.5 ? vWPos.y - vWall.x : 10.0); // height above the street
    vec4 wxC0 = vec4(0.0, 0.0, 0.0, fract(vInfo.z * 7.31) * 100.0);
    if ((mbC < 1.5 || (mbC > 4.5 && mbC < 5.5)) && uMbWeather > 0.5) {
      // ---- stucco: float texture (fine) + unevenness (broad) as normal detail, repainted patches, hairline cracks;
      // the fine work only where a pixel is under ~2 cm (branch: distant walls skip it)
      float b0 = mbN(p * 0.55 + 3.1);
      vec2 gB = vec2(dFdx(b0), dFdy(b0)) / max(pw, 1e-3) * 0.08;
      fNxy = fNxy * 0.5 + clamp(gB, -0.2, 0.2);
      fNStr = 1.0;
      if (pw < 0.012) {
        float a0 = mbN(p * 11.0);
        fNxy += clamp(vec2(dFdx(a0), dFdy(a0)) / max(pw, 1e-4) * 0.012, -0.25, 0.25) * nearK;
        vec2 pr = vec2(dot(p, vec2(0.8, 0.6)), dot(p, vec2(-0.6, 0.8)));
        float cq = pr.y * 0.7 + (mbN(vec2(pr.x * 2.5, 7.0)) - 0.5) * 0.3 + (mbN(vec2(pr.x * 13.0, 3.0)) - 0.5) * 0.05;
        float cl = abs(fract(cq) - 0.5) / 0.7;
        float cw = max(0.0015, pw * 0.5);
        float crack = (1.0 - smoothstep(cw * 0.5, cw * 1.5, cl)) * smoothstep(0.72, 0.8, mbN(vec2(pr.x * 0.55, floor(cq) * 3.1 + 5.0))) * (1.0 - smoothstep(0.004, 0.02, pw));
        fCol *= 1.0 - 0.3 * crack;
      }
      // repainted patches, a shade off, crisp edged
      vec2 pc = floor((p + vec2(mbH(floor(p / 7.0)) * 3.0, 1.0)) / vec2(2.3, 1.6));
      float ph = mbH(pc + 7.7);
      fCol *= 1.0 + step(0.86, ph) * (ph - 0.93) * 1.1;
      // the engine's weathering (MaterialPatches GLSL_WEATHERING): blotchy repaint and render at two scales, a warm /
      // cool drift, dirt and damp splashed up from the pavement, dust on ledges, sun-fading (south / west faces more),
      // chipped paint showing the grey render near the camera (its streaks are off: the dirt runs below are cheaper and
      // start where water really runs from, the coping and the ledges)
      float sunF = clamp(wN.z * 0.8 - wN.x * 0.5, 0.0, 1.0) * (1.0 - abs(wN.y));
      float fRoughW = fRough;
      wxWeather(fCol, fRoughW, vWPos, wN, hs, pw, vec4(0.17, 0.04, 0.12, 0.75), vec4(0.62, 1.25, 0.0, 1.0 / 5.0),
        vec4(0.18 + 0.3 * sunF, 0.35, 0.45, wxC0.w), vec3(0.6, 0.57, 0.5), vec3(0.55, 0.54, 0.51));
      fRough = fRoughW;
      // the darker damp band right at the pavement (ragged top)
      if (hs < 0.9) {
        float damp = 1.0 - smoothstep(0.05, 0.25 + 0.5 * mbN(vec2(p.x * 1.4, 3.0)), hs);
        fCol *= mix(vec3(1.0), vec3(0.72, 0.72, 0.66), damp * 0.7);
        fRough = mix(fRough, 0.97, damp);
      }
      // a streak quad under a sill or bracket (buildings.js): runs of dirty water, uneven lengths, soft sides
      if (vInfo.y < 0.0) {
        vec2 sl = vec2(vFuv.x, vFuv.y - 1.0);
        float colm = smoothstep(0.35, 0.75, mbN(vec2(p.x * 6.0, vInfo.z * 13.0))) * 0.7 + 0.3 * smoothstep(0.5, 0.8, mbN(vec2(p.x * 19.0, 4.0)));
        float len = 0.25 + 0.75 * mbN(vec2(p.x * 2.6, vInfo.z * 5.0 + 9.0));
        float run = smoothstep(1.0 - len, 1.0, sl.y) * smoothstep(0.0, 0.12, sl.x) * smoothstep(1.0, 0.88, sl.x);
        float m = clamp(colm * run, 0.0, 1.0);
        fCol *= mix(vec3(1.0), vec3(0.58, 0.55, 0.48), m * 0.8);
        fRough = mix(fRough, 0.75, m * 0.5);
      }
      // mildew on the north faces, low down and in patches
      float north = smoothstep(0.15, 0.7, -wN.z) * (1.0 - abs(wN.y));
      float mil = north > 0.01 || hs < 5.0 ? (north * 0.7 + 0.3) * smoothstep(0.5, 0.85, mbN(p * 0.8 + 5.0)) * (0.35 + 0.65 * (1.0 - smoothstep(0.0, 5.0, hs))) : 0.0;
      fCol *= mix(vec3(1.0), vec3(0.8, 0.84, 0.76), mil * 0.55);
      fRough = mix(fRough, 0.9, 0.2);
    } else if (mbC < 2.5 && mbC > 1.5 && uMbWeather > 0.5) {
      // ---- concrete: formwork board lines, drip marks, damp undersides
      float bl = 1.0 - smoothstep(0.0, max(0.008, pw), abs(fract(p.y / 0.15) - 0.5) * 0.15 - 0.065);
      float bv = 1.0 - smoothstep(0.0, max(0.01, pw), abs(fract(p.x / 1.22) - 0.5) * 1.22 - 0.6);
      fNxy = vec2(bv * 0.25, bl * 0.18) * nearK + (vec2(mbN(p * 13.0), mbN(p * 13.0 + 4.0)) - 0.5) * 0.25 * nearK;
      fNStr = 1.0;
      fCol *= 1.0 - 0.05 * max(bl, bv) * nearK;
      float drip = smoothstep(0.55, 0.85, mbN(vec2(p.x * 7.0, p.y * 0.7))) * (1.0 - abs(wN.y));
      fCol *= mix(vec3(1.0), vec3(0.78, 0.77, 0.74), drip * 0.6);
      if (wN.y < -0.5) fCol *= mix(1.0, 0.82, smoothstep(0.4, 0.8, mbN(p * 0.9)));
      fRough = 0.88;
      wxWeather(fCol, fRough, vWPos, wN, hs, pw, vec4(0.16, 0.03, 0.1, 1.3), vec4(0.5, 1.0, 0.0, 1.0 / 2.5),
        vec4(0.0, 0.0, 0.6, wxC0.w + 3.0), vec3(0.58, 0.55, 0.49), vec3(0.5, 0.49, 0.47));
    } else if (mbC > 2.5 && mbC < 3.5) {
      // ---- trim: gloss paint, dulled and chipped (the grey render shows at the chips), dust on its tops
      fRough = 0.42; fNStr = 0.15;
      if (uMbWeather > 0.5) wxWeather(fCol, fRough, vWPos, wN, hs, pw, vec4(0.07, 0.02, 0.12, 1.6), vec4(0.35, 0.8, 0.0, 1.0 / 2.0),
        vec4(0.1, 0.5, 0.55, wxC0.w + 5.0), vec3(0.62, 0.58, 0.5), vec3(0.52, 0.51, 0.49));
    } else if (mbC > 3.5 && mbC < 4.5) {
      // ---- glass block
      vec2 g = fract(p / 0.2), gi = floor(p / 0.2), gw = fwidth(p / 0.2) + 1e-4;
      // the mortar as its share of the pixel, and from 3 px a block down to 1 each block's own tint and glow at their
      // means: lit blocks picked per pixel sparkled along a far glass-block strip
      float mortar = 1.0 - fPulse(p.x / 0.2 - 0.5, 0.44, gw.x) * fPulse(p.y / 0.2 - 0.5, 0.44, gw.y);
      float far = smoothstep(0.01, 0.03, pw), farB = smoothstep(0.07, 0.2, pw);
      vec3 blockC = vec3(0.62, 0.74, 0.76) * (0.9 + 0.2 * mix(mbH(gi), 0.5, farB));
      fCol = mix(blockC * 0.55, vec3(0.86, 0.86, 0.84) * 0.6, mortar);
      fNxy = (g - 0.5) * 0.9 * (1.0 - mortar) * (1.0 - far); fNStr = 1.0;
      fRough = mix(0.1, 0.8, mortar);
      fEmis += vec3(1.0, 0.84, 0.6) * uNight * (1.0 - mortar) * 0.18 * mix(step(0.4, mbH(gi * 0.1 + vInfo.z)), 0.6, farB);
      fEnv = 1.4;
    } else if (mbC > 5.5 && mbC < 6.5 && uMbWeather > 0.5) {
      // ---- roof: gravel / membrane, seams, stains
      float gr = mbN(p * 31.0);
      fNxy = (vec2(gr, mbN(p * 31.0 + 9.0)) - 0.5) * 0.7 * nearK; fNStr = 1.0;
      float seam = 1.0 - smoothstep(0.0, max(0.02, pw), abs(fract(p.x / 1.0) - 0.5) * 1.0 - 0.48);
      float stain = smoothstep(0.5, 0.82, mbN(p * 0.18 + 2.0)) * 0.7 + smoothstep(0.7, 0.9, mbN(p * 0.9)) * 0.3;
      fCol *= (0.92 + 0.16 * gr * nearK) * (1.0 - 0.07 * seam) * mix(vec3(1.0), vec3(0.62, 0.6, 0.55), stain * 0.7);
      fRough = 0.95;
      fCol *= 1.0 + 0.2 * (wxNoise(vWPos * 0.21 + wxC0.w) - 0.5);
    }
    // (desktop and phones) runs of dirt down from the parapet coping and from every floor's ledge / eyebrow line (buildings.js walls pack
    // the wall top in vFuv.x and the floor rhythm in vFuv.y: floor height x 100 x 1000 + ground storey x 100)
  if (mbC < 1.5 && vInfo.y >= 0.0 && vFuv.x > 0.5) {
      float topY = vFuv.x, fhh = floor(vFuv.y / 1000.0) / 100.0, gH = mod(vFuv.y, 1000.0) / 100.0;
      float cA = mbN(vec2(p.x * 3.3, 11.0 + vInfo.z * 7.0)) * 0.7 + mbN(vec2(p.x * 11.0, 5.0 + vInfo.z)) * 0.4;
      float cols = smoothstep(0.38, 0.82, cA);
      float dTop = topY - vWPos.y;
      float runT = cols * (1.0 - smoothstep(0.0, 1.0 + 3.5 * mbN(vec2(p.x * 1.7, 2.0 + vInfo.z)), dTop)) * step(-0.05, dTop);
      float runF = 0.0;
      if (fhh > 1.5 && hs > gH + 0.2) {
        float dB = fhh - mod(hs - gH, fhh);
        float cB = smoothstep(0.45, 0.85, mbN(vec2(p.x * 4.1, 23.0 + vInfo.z * 3.0)) * 0.7 + mbN(vec2(p.x * 13.0, 9.0)) * 0.4);
        runF = cB * (1.0 - smoothstep(0.0, 0.5 + 1.2 * mbN(vec2(p.x * 2.3, 7.0 + vInfo.z)), dB));
      }
      float run = clamp(max(runT * 0.95, runF * 0.75), 0.0, 1.0);
      fCol *= mix(vec3(1.0), vec3(0.62, 0.6, 0.53), run * 0.62);
      fRough = mix(fRough, 0.97, run * 0.3);
    }
    // phones (no weathering pass): a cheap broad mottle so walls are not one flat value
    if (mbC < 1.5 && uMbWeather < 0.5) fCol *= 1.0 + 0.24 * (mbN(p * 0.3 + vInfo.z * 9.0) * 0.65 + mbN(p * 1.1) * 0.35 - 0.5);
    // ---- far facade: the window bays of the near version (uv: bays, floors; y: window width / height x100)
    if (mbC > 4.5 && mbC < 5.5) {
      vec2 c = vFuv, cf = fract(c), ci = floor(c);
      float wf = floor(vInfo.y / 100.0) / 100.0, hf = mod(vInfo.y, 100.0) / 100.0, sf = hf > 0.85 ? 0.04 : 0.3;
      vec2 fw2 = fwidth(c) + 1e-4;
      // the window's share of the pixel (engine fPulse) and, from 3 px a bay down to 1, each bay's choices at their
      // means: a far wall glows with its average instead of a lit or dark bay picked per pixel under TAA's jitter
      float inX = fPulse(c.x - 0.5, wf * 0.5, fw2.x);
      float inY = fPulse(c.y - sf - 0.5 * hf, 0.5 * hf, fw2.y);
      float farM = smoothstep(0.35, 1.0, max(fw2.x, fw2.y));
      vec2 id = ci + vec2(vInfo.z * 113.0, vInfo.z * 71.0);
      float blank = mix(step(0.93, mbH(id + 1.3)), 0.07, farM) * step(hf, 0.85);
      float win = inX * inY * (1.0 - blank);
      if (win > 0.01) {
        vec2 wl = vec2((cf.x - 0.5) / max(wf, 0.05) + 0.5, (cf.y - sf) / max(hf, 0.05));
        float hp = mbH(id + 3.7);
        float litT = 1.0 - uLitFrac * (0.75 + 1.2 * fract(vInfo.z * 7.13));
        float lit = mix(step(litT, hp), 1.0 - clamp(litT, 0.0, 1.0), farM);
        vec3 lc = mix(mix(vec3(1.0, 0.66, 0.36), vec3(0.78, 0.87, 1.0), step(0.72, mbH(id + 9.1))) * (0.55 + 0.8 * mbH(id + 5.3)), vec3(0.891, 0.683, 0.512), farM) * uWinGain * uNight;
        float glow = 0.0;
        vec3 room = fRoom(id, clamp(wl, 0.0, 1.0), fRt, vInfo.z, lit, lc, fDay, 0.0, glow) + lc * glow * 1.4;
        float blind = (mbH(id + 21.7) < 0.4 ? 0.2 + 0.6 * mbH(id + 2.2) : 0.0) * (1.0 - farM);
        if (wl.y > 1.0 - blind) room = vec3(0.85, 0.82, 0.74) * (0.12 * fDay) + vec3(0.85, 0.82, 0.74) * lc * lit * 0.6;
        float farR = smoothstep(0.12, 0.45, max(fw2.x, fw2.y) * 3.0);
        vec3 avg = vec3(0.62, 0.57, 0.5) * (0.04 * fDay + lc * lit * 1.05);
        // the reveal: a shadow along the head and one jamb of the opening
        float rev = mix(smoothstep(0.86, 0.98, wl.y) + smoothstep(0.12, 0.0, wl.x) * 0.6, 0.116, farM);
        fEmis = mix(fEmis, mix(room, avg, farR) * (1.0 - 0.6 * rev), win);
        fCol = mix(fCol, vec3(0.025), win);
        fRough = mix(fRough, 0.05, win);
        fNxy *= 1.0 - win;
        if (win > 0.5) { fGlass = 1.0; fSpec = vec3(0.05 + 0.02 * mbH(id)); fEnv = mix(1.5, 0.8, farR) * (1.0 - 0.5 * rev); }
      }
      // shade under each window head (the eyebrow / reveal above)
      float under = mix(smoothstep(sf + hf + 0.12, sf + hf, cf.y) * step(sf + hf, cf.y), 0.06, farM) * inX;
      fCol *= 1.0 - 0.25 * under;
      // a dirty run under each sill
      float runS = mix(smoothstep(sf - 0.3, sf, cf.y) * step(cf.y, sf) * smoothstep(0.4, 0.7, mbH(id + 13.1)), 0.075, farM) * inX;
      fCol *= 1.0 - 0.18 * runS;
    }
  }
  // ---- window glass seen from afar (the skyline at dusk): less of the pale sky in it, so the openings read darker
  // than the stucco, and the lit rooms keep a warm core instead of averaging into the glass
  if (fMode == 7 && fGlass > 0.5) {
    float farG = smoothstep(0.015, 0.1, max(fwidth(vFuv.x * 0.5), fwidth(vFuv.y)));
    if (farG > 0.0) {
      vec2 cell = vec2(floor(vFuv.x * 0.5), floor(vFuv.y)), id = cell + vec2(vInfo.z * 113.0, vInfo.z * 71.0);
      float hp = mix(fHash(id + 3.7), fHash(vec2(vInfo.z * 17.0, cell.y)), 0.75);
      float lit = max(step(1.0 - uLitFrac * (0.9 + 1.2 * fract(vInfo.z * 5.7)), hp), step(1.0 - uLitFrac * 0.7, fHash(id + 9.9)));
      // rooms under a few pixels: their mean (the lit share of both draws), not one room picked per pixel
      float farM = smoothstep(0.35, 1.0, max(fwidth(vFuv.x * 0.5), fwidth(vFuv.y)));
      lit = mix(lit, 1.0 - (1.0 - fAbove(1.0 - uLitFrac * (0.9 + 1.2 * fract(vInfo.z * 5.7)), 0.25)) * (1.0 - clamp(uLitFrac * 0.7, 0.0, 1.0)), farM);
      // the rows must read at a distance: the glass darker than the stucco (less sky in it), every room a faint warm
      // grey (curtains, a lamp further in), more of them lit
      fEnv *= 1.0 - 0.7 * farG;
      fCol *= 1.0 - 0.5 * farG;
      fEmis += vec3(1.0, 0.8, 0.6) * uNight * uWinGain * 0.025 * (0.5 + mix(fHash(id + 4.4), 0.5, farM)) * farG;
      fEmis += vec3(1.0, 0.74, 0.46) * lit * uNight * uWinGain * 0.38 * farG;
    }
  }
}
`,_=`
${R}
uniform float uMbWeather;
float mbH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
uniform sampler2D uMbNoise; // 64 x 64 value-noise lattice, one cell per texel, repeating: bilinear = value noise
float mbN(vec2 p) { return texture2D(uMbNoise, (p + 0.5) / 64.0).r; }
`;function Ae(s,{weather:o=!0}={}){const a=s.tex,e=S(a.facade,a.pbr,{micro:s.micro}),r=s.mat.facadeSet.uniforms;for(const f of["uNight","uLitFrac","uWinGain","uTime","uClock"])r[f]&&(e.uniforms[f]=r[f]);e.uniforms.uMbWeather={value:o?1:0},e.uniforms.uMbNoise={value:K()},e.uniforms.uMbKeyGlint={value:new k(1,0)};const n=e.facade,p=n.onBeforeCompile;return n.onBeforeCompile=(f,l)=>{p.call(n,f,l),f.uniforms.uMbKeyGlint=e.uniforms.uMbKeyGlint,f.fragmentShader=f.fragmentShader.replace("varying vec3 vWall;",`varying vec3 vWall;
${_}
uniform vec2 uMbKeyGlint;`).replace("diffuseColor.rgb *= fCol;",`${A}
diffuseColor.rgb *= fCol;`).replace("#include <lights_fragment_begin>",M.lights_fragment_begin.replace("#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )",`vec3 mbSpec0 = reflectedLight.directSpecular;
#ifdef USE_CLEARCOAT
vec3 mbCc0 = clearcoatSpecularDirect;
#endif
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )`).replace("#if ( NUM_RECT_AREA_LIGHTS > 0 )",`{ vec3 ds = max( reflectedLight.directSpecular - mbSpec0, 0.0 ) * uMbKeyGlint.x; reflectedLight.directSpecular = mbSpec0 + ds / ( 1.0 + ds * uMbKeyGlint.y ); }
#ifdef USE_CLEARCOAT
{ vec3 dc = max( clearcoatSpecularDirect - mbCc0, 0.0 ) * uMbKeyGlint.x; clearcoatSpecularDirect = mbCc0 + dc / ( 1.0 + dc * uMbKeyGlint.y ); }
#endif
#if ( NUM_RECT_AREA_LIGHTS > 0 )`))},n.customProgramCacheKey=()=>"roadster-facade-3-miami-weather-3",e}function K(){const o=new Uint8Array(16384);let a=9137;for(let r=0;r<4096;r++){a=a*1103515245+12345>>>0;const n=a>>>16&255;o[r*4]=o[r*4+1]=o[r*4+2]=n,o[r*4+3]=255}const e=new W(o,64,64,G);return e.wrapS=e.wrapT=E,e.magFilter=T,e.minFilter=H,e.generateMipmaps=!0,e.needsUpdate=!0,e}function _e(){if(typeof document>"u")return null;const s=1024,o=512,a=96,e=g.length,r=2048,n=()=>{const i=document.createElement("canvas");return i.width=s,i.height=r,i},p=n(),f=n(),l=p.getContext("2d"),h=f.getContext("2d");h.fillStyle="#000",h.fillRect(0,0,s,r);const u=["#1d4f5c","#9c2533","#e8e1cf","#22324f","#2c6e4e"];g.forEach((i,c)=>{for(let t=0;t<2;t++){const v=t*o,d=c*a,w=t===0?"#efe7d4":u[c%u.length],y=t===0?"#1c2a33":w==="#e8e1cf"?"#a3202c":"#fbf6ea";l.fillStyle=w,l.fillRect(v,d,o,a),l.strokeStyle=t===0?"#b9ad92":"#f3efe4",l.lineWidth=4,l.strokeRect(v+6,d+6,o-12,a-12);const C=t===0?`600 ${a*.5}px "Futura", "Avenir Next", "Trebuchet MS", sans-serif`:`bold ${a*.6}px "Futura", "Avenir Next", "Trebuchet MS", sans-serif`;for(const m of[l,h]){m.font=C,m.textAlign="center",m.textBaseline="middle",m.fillStyle=m===l?y:"#fff";const N=t===0?i.split("").join(" "):i;m.fillText(N,v+o/2,d+a/2+3,o-40)}}});const b=(i,c)=>{const t=new z(i);return t.colorSpace=L,t.anisotropy=8,t.flipY=!1,t},x=new F({map:b(p),emissiveMap:b(f),emissive:new I(1,.86,.62),emissiveIntensity:0,roughness:.55,metalness:0,name:"miamiSigns"});return{material:x,cell:(i,c)=>{const t=i%e;return[c*o/s,t*a/r,(c+1)*o/s,(t+1)*a/r]},setLit:i=>{x.emissiveIntensity=2.6*i}}}export{Ae as miamiFacadeMaterials,_e as signAtlas};
