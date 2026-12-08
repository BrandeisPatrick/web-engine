import{F as Z,P as W,W as yt,a as qe}from"./FacadeTextures-Byzl5oZr.js";import{b as ve,s as Pt,c as Zt,r as te,a as Ae}from"./geom-CukmRfsG.js";import{R as He}from"./spatial-C5Xcn98a.js";import{a as Wt}from"./GBuffer-aJtQ9qTC.js";import{l as se}from"./Cutting-CsfFRafQ.js";import{_ as Ge}from"./preload-helper-DOQpaWYt.js";import{GLTFLoader as Ue}from"./GLTFLoader-kVTtTAdt.js";import{a as $e}from"./BufferGeometryUtils-Cm1sGGAi.js";import{c as et,m as ge}from"./noise-g5kHFeMn.js";import{dq as he,V as qt,dC as Ke,dz as Lt,fp as je,ad as Xe,S as ue,em as Ze,as as Ie,at as ze,z as de,G as ft,l as Ve,f1 as xe,dR as Ye,eu as Qe,i as Pe,a as we,dA as Je,cu as ti,f6 as ei,C as Ot,df as Vt,el as ii,D as ni}from"./three.core-BG5Iv3B7.js";const Rt=[35,50,70,100,140,200,300],Yt=Rt[Rt.length-1],ee=50,ai=.00117,oi=15,si=["Stone","BrickTrim","Concrete","PaintedMetal","DarkMetal","Aluminium","Timber","Glass","Canvas","Emissive","SignFace","Planting"],ri=/^(win-|atl-loft-window)/,li=-.4,ci=/^sign-fascia$/;async function Ji(M){const e=await fetch(`${M}building-kit.glb`);if(!e.ok)throw new Error(`loadBuildingKit: ${M}building-kit.glb: ${e.status}`);const t=new je,[i,...a]=await Promise.all([e.arrayBuffer().then(fi),...["sheet_diff","sheet_nor","sheet_arm"].map(n=>t.loadAsync(`${M}${n}.jpg`))]);for(const n of a)n.flipY=!1,n.wrapS=n.wrapT=Xe,n.anisotropy=4;return a[0].colorSpace=ue,i.sheet={map:a[0],normalMap:a[1],arm:a[2]},i}async function fi(M){const{MeshoptDecoder:e}=await Ge(async()=>{const{MeshoptDecoder:o}=await import("./meshopt_decoder.module-BkEQAzru.js");return{MeshoptDecoder:o}},[]),t=await new Ue().setMeshoptDecoder(e).parseAsync(M,"");t.scene.updateMatrixWorld(!0);const i={};let a=null;for(const o of t.scene.children){const[h,s="near"]=String(o.userData.name||o.name).split("."),f=[];let d=0;o.traverse(l=>{l.isMesh&&(f.push(l),a=a||l.material.map||null,l.geometry.computeBoundingBox(),d=Math.min(d,l.geometry.boundingBox.min.z))});const c=i[h]||={meta:o.userData,near:null,mid:null,far:null,pane:!1};s==="mid"&&(c.pane=ri.test(h)||!!o.userData.opening&&d>li),c.face=ci.test(h),c[s]=f}for(const o of Object.values(i))for(const h of["near","mid","far"])o[h]&&(o[h]=hi(o[h],o.meta,o.pane,o.face));for(const o of Object.values(i))o.near&&o.mid&&di(o.near,o.mid)&&(o.near=null);for(const[o,h]of Object.entries(i))(h.meta.mirror||o==="fe-stair")&&(i[`${o}~m`]={meta:h.meta,near:re(h.near,h.meta),mid:re(h.mid,h.meta),far:re(h.far,h.meta),pane:h.pane});for(const o of Object.values(i)){o.levels=[o.meta.family==="roof"?o.mid||o.near:o.near||o.mid];const h=o.unit=!!(o.meta.reveal||o.meta.opening);for(let s=1;s<Rt.length;s++)o.levels.push(Rt[s-1]>=ee&&(o.far||h)?o.far:o.mid&&ui(o.mid,Rt[s]*ai,o.levels[s-1]))}const n=Object.keys(i);return{pieces:i,names:n,index:Object.fromEntries(n.map((o,h)=>[o,h])),sheet:null}}const ie=(M,e,t)=>Array.isArray(e)&&t-e[0]-e[1]>.001?et((M-e[0])/(t-e[0]-e[1]),0,1):0;function hi(M,e,t,i){const a=[];for(const s of M){let f=si.indexOf(s.material.name);if(f===8&&e.name==="flower-box"&&(f=11),t&&f===7||i&&f===10)continue;const d=s.geometry.attributes,c=d.position.count,l=new de;for(const[y,x]of[["position",3],["normal",3],["uv",2]]){const m=d[y],p=new Float32Array(c*x);if(m)for(let w=0;w<c;w++)for(let v=0;v<x;v++)p[w*x+v]=m.getComponent(w,v);l.setAttribute(y,new ft(p,x))}l.setIndex(s.geometry.index?Array.from(s.geometry.index.array):[...Array(c).keys()]),l.applyMatrix4(s.matrixWorld);const r=s.material.color,u=new Float32Array(c*3);for(let y=0;y<c;y++)u.set([r.r,r.g,r.b],y*3);l.setAttribute("color",new ft(u,3)),l.setAttribute("aMat",new ft(new Float32Array(c).fill(Math.max(0,f)),1)),a.push(l)}if(!a.length)return null;const n=$e(a),o=n.attributes.position,h=new Float32Array(o.count*2);for(let s=0;s<o.count;s++)h[s*2]=ie(o.getX(s),e.sx,e.W),h[s*2+1]=ie(o.getY(s),e.sy,e.H);return n.setAttribute("aSt",new ft(h,2)),n.computeBoundingBox(),n}function ui(M,e,t){const i=M.index.array,a=M.attributes.position.array,n=a.length/3,o=new Int32Array(n).map((r,u)=>u),h=r=>{for(;o[r]!==r;)r=o[r]=o[o[r]];return r},s=new Map;for(let r=0;r<n;r++){const u=`${a[r*3].toFixed(4)},${a[r*3+1].toFixed(4)},${a[r*3+2].toFixed(4)}`;s.has(u)?o[h(r)]=h(s.get(u)):s.set(u,r)}for(let r=0;r<i.length;r+=3)o[h(i[r+1])]=h(i[r]),o[h(i[r+2])]=h(i[r]);const f=new Map;for(let r=0;r<n;r++){const u=h(r);let y=f.get(u);y||f.set(u,y=[1/0,1/0,1/0,-1/0,-1/0,-1/0]);for(let x=0;x<3;x++)y[x]=Math.min(y[x],a[r*3+x]),y[x+3]=Math.max(y[x+3],a[r*3+x])}const d=new Set;for(const[r,u]of f)[u[3]-u[0],u[4]-u[1],u[5]-u[2]].sort((y,x)=>y-x)[1]<e&&d.add(r);const c=[];for(let r=0;r<i.length;r+=3)d.has(h(i[r]))||c.push(i[r],i[r+1],i[r+2]);if(!c.length)return null;if(t&&c.length===t.index.count)return t;if(c.length===i.length)return M;const l=M.clone();return l.setIndex(c),l}function di(M,e){const t=M.attributes.position.array,i=e.attributes.position.array;return t.length===i.length&&t.every((a,n)=>a===i[n])}function re(M,e){if(!M)return null;const t=M.clone(),i=t.attributes.position,a=t.attributes.normal,n=t.attributes.aSt,o=t.index.array;for(let h=0;h<i.count;h++)i.setX(h,e.W-i.getX(h)),a.setX(h,-a.getX(h)),n.setX(h,1-n.getX(h));for(let h=0;h<o.length;h+=3){const s=o[h+1];o[h+1]=o[h+2],o[h+2]=s}return t.computeBoundingBox(),t}function mi(M,e=""){return M.store?"shop":M.cat==="garage"?"garage":M.cat==="industrial"||M.win===Z.INDUSTRIAL?"industrial":M.cat==="res"||M.cat==="victorian"||/^(apartments|residential|house|detached|terrace|dormitory|semidetached_house)$/.test(e)?"res":"office"}function pi(M){switch(M.win){case Z.PAIR:case Z.SMALL:return"win-double-hung";case Z.PUNCHED:return M.prewar?"win-double-hung":"win-punched-modern";case Z.CLASSIC:return"win-arched";case Z.RIBBON:return"win-ribbon";case Z.INDUSTRIAL:return"win-industrial";case Z.MODERN_RES:return"win-sliding-door";case Z.VICTORIAN:return"win-victorian";case Z.OFFICE_MODERN:return"win-punched-modern"}return null}function vi(M,e,t,i){return M==="shop"?[t<.05?"roller-shutter":t<.09?"service-door":t<.45?"display-bay":t<.62?"shop-bay-door":t<.8?"shop-bay-door~m":"restaurant-bay","display-bay"]:e?{office:i?["lobby-entrance","double-door-canopy","single-door-canopy","shop-bay-door"]:["double-door-canopy","single-door-canopy","shop-bay-door"],res:["stoop-door","double-door-canopy","single-door-canopy","shop-bay-door"],industrial:["loading-dock","garage-door"],garage:["garage-door"]}[M]:M==="industrial"?t<.35?["garage-door"]:t<.6?["win-industrial-door"]:[]:M==="office"&&t<.15?["blank-bay"]:[]}function gi(M,e,t,i){const a=M.Wr||[M.W,M.W],n=M.Hr||[M.H,M.H],o=et(t,a[0],a[1]),h=et(i,n[0],n[1]);return o<=t+1e-6&&(M.Hr?h:e)<=i+1e-6?{W:o,H:h}:null}const Qt=(M,e,t,i,a)=>[e+(i-M.W)*ie(e,M.sx,M.W),t+(a-M.H)*ie(t,M.sy,M.H)],Bt=18;class Le{constructor(){this.a=new Float32Array(Bt*256),this.n=0,this.box=[1/0,1/0,-1/0,-1/0],this.boxes=[]}put(e,t,i,a,n,o,h,s,f,d,c,l,r,u,y,x,m=1,p=1){if((this.n+1)*Bt>this.a.length){const v=new Float32Array(this.a.length*2);v.set(this.a),this.a=v}this.a.set([e,t,i,a,n,o,h,s,f,d,c,l,r,u,y,x,m,p],this.n++*Bt);const w=this.box;w[0]=Math.min(w[0],l),w[1]=Math.min(w[1],r),w[2]=Math.max(w[2],l),w[3]=Math.max(w[3],r)}}const pt=M=>M[0]*65536+M[1]*256+M[2],Ne=`
attribute vec2 aSt; attribute float aMat; attribute vec4 iS; attribute vec3 iA; attribute vec3 iB; attribute vec3 iC;
uniform vec3 uKitEye; uniform float uKitMid;
varying float vMat; varying float vSeed; varying float vFade; varying vec3 vStripe; varying float vKx;`,Ee=`
transformed.x += iS.x * aSt.x; transformed.y += iS.y * aSt.y;
if (transformed.z < 0.0) transformed.z *= iS.z;
vMat = aMat; vSeed = abs(iS.w); vStripe = iC; vKx = transformed.x;
vFade = iS.w < 0.0 ? 1.0 - smoothstep(uKitMid - ${oi.toFixed(1)}, uKitMid, distance(instanceMatrix[3].xz, uKitEye.xz)) : 1.0;`,tn=Bt,Te=`
if (vFade < 0.999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > vFade) discard;`;function xi(M,e){const t={uKitEye:e.uKitEye,uKitMid:e.uKitMid,uLamp:{value:0},uNight:{value:0}},i=new Ze({name:"building-kit",vertexColors:!0});M&&Object.assign(i,{map:M.map,normalMap:M.normalMap,aoMap:M.arm,roughnessMap:M.arm,metalnessMap:M.arm});const a="kM == 7 || kM == 9 || kM == 10";return i.onBeforeCompile=n=>{Object.assign(n.uniforms,t),n.vertexShader=n.vertexShader.replace("#include <common>",`#include <common>${Ne}`).replace("#include <begin_vertex>",`#include <begin_vertex>${Ee}`).replace("#include <color_vertex>",`#include <color_vertex>
{ int k = int(aMat + 0.5); if (k == 0 || k == 2) vColor.rgb *= iA; else if (k == 1) vColor.rgb *= iC; else if (k == 3 || k == 5 || k == 6 || k == 8 || k == 10) vColor.rgb = iB * (k == 6 ? 0.85 : 1.0); }`),n.fragmentShader=n.fragmentShader.replace("#include <common>",`#include <common>
uniform float uLamp, uNight;
varying float vMat; varying float vSeed; varying float vFade; varying vec3 vStripe; varying float vKx;`).replace("#include <clipping_planes_fragment>",`#include <clipping_planes_fragment>${Te}
int kM = int(vMat + 0.5);`).replace("#include <map_fragment>",`if (!(${a})) {
#include <map_fragment>
}`).replace("#include <color_fragment>",`#include <color_fragment>
if (kM == 7) diffuseColor.rgb = vec3(0.02, 0.025, 0.03);
#ifdef USE_MAP
if (kM == 8) diffuseColor.rgb = mix(diffuseColor.rgb, vStripe * texture2D(map, vMapUv).rgb, step(0.5, fract(vMapUv.x * 8.0 / 0.42))); // canvas: stripes of tint C 0.42 m wide across the awning (none where C is B)
#else
if (kM == 8) diffuseColor.rgb = mix(diffuseColor.rgb, vStripe, step(0.5, fract(vKx / 0.84)));
#endif`).replace("#include <roughnessmap_fragment>",`float roughnessFactor = kM == 7 ? 0.05 : kM == 5 ? 0.35 : kM == 3 || kM == 4 ? 0.5 : kM == 6 || kM == 10 ? 0.6 : 0.88;
#ifdef USE_ROUGHNESSMAP
if (!(${a})) roughnessFactor = texture2D(roughnessMap, vRoughnessMapUv).g; // the sheet's arm: absolute
#endif
${Wt.roughnessmap_fragment}`).replace("#include <metalnessmap_fragment>",`float metalnessFactor = kM == 5 ? 0.8 : kM == 4 ? 0.6 : kM == 3 ? 0.25 : 0.0;
#ifdef USE_METALNESSMAP
if (!(${a})) metalnessFactor = texture2D(metalnessMap, vMetalnessMapUv).b;
#endif
${Wt.metalnessmap_fragment}`).replace("#include <normal_fragment_maps>",`if (!(${a})) {
#include <normal_fragment_maps>
}`).replace("#include <aomap_fragment>",`if (!(${a})) {
#include <aomap_fragment>
}`).replace("#include <emissivemap_fragment>",`#include <emissivemap_fragment>
if (kM == 9) totalEmissiveRadiance += vec3(1.0, 0.82, 0.55) * uLamp;
if (kM == 7) totalEmissiveRadiance += vec3(1.0, 0.74, 0.46) * uNight * 0.6 * step(0.4, fract(vSeed * 7.31));`)},i.customProgramCacheKey=()=>"building-kit",i.userData.u=t,i}function wi(M){const e=new Ie({depthPacking:ze});return e.onBeforeCompile=t=>{Object.assign(t.uniforms,{uKitEye:M.uKitEye,uKitMid:M.uKitMid}),t.vertexShader=t.vertexShader.replace("#include <common>",`#include <common>${Ne}`).replace("#include <begin_vertex>",`#include <begin_vertex>${Ee}`),t.fragmentShader=t.fragmentShader.replace("#include <common>",`#include <common>
varying float vFade;`).replace("#include <clipping_planes_fragment>",`#include <clipping_planes_fragment>${Te}`)},e.customProgramCacheKey=()=>"building-kit-depth",e}class en{constructor({kit:e,uniforms:t}){this.kit=e,this.U=t,this.group=new he,this.group.name="building-kit",this.material=xi(e.sheet,t),this.depth=wi(t),this.plans=new Map,this.meshes=new Map,this.counts={plans:0,placements:0,instances:0,meshes:0,triangles:0},this._cam=new qt(1e9,0,0),this._t=0,this._dirty=!0,t.uKitMid.value=Yt,t.uKitUnit.value=ee}add(e,t,i=null){t&&t.n&&(this.plans.set(e,{plan:t,lod:i,lv:0}),this._dirty=!0)}remove(e){this.plans.delete(e)&&(this._dirty=!0)}_mesh(e,t){const i=this.kit.pieces[e],a=i.levels[t];let n=this.meshes.get(a);return n||(n=new Ke(a,this.material,32),n.customDepthMaterial=this.depth,n.castShadow=Math.max(i.meta.out||0,i.meta.P||0)>=.3&&a===i.levels[0],n.receiveShadow=!0,n.frustumCulled=!1,n.matrixAutoUpdate=!1,n.count=0,n.name=`building-kit:${e}.${t}`,this._attrs(n,32),this.group.add(n),this.meshes.set(a,n),n)}_attrs(e,t){const i=e.geometry;if(t>e.instanceMatrix.count){const a=new Float32Array(t*16);a.set(e.instanceMatrix.array),e.instanceMatrix=new Lt(a,16)}for(const[a,n]of[["iS",4],["iA",3],["iB",3],["iC",3]]){const o=i.getAttribute(a),h=new Lt(new Float32Array(t*n),n);o&&h.array.set(o.array.subarray(0,Math.min(o.array.length,h.array.length))),i.setAttribute(a,h)}e.cap=t}update(e,t,i=0,a=0){const n=this.material.userData.u;n.uLamp.value=i>.05?i*6:0,n.uNight.value=a;for(const x of this.plans.values()){const m=x.lod?x.lod.getCurrentLevel():0;m!==x.lv&&(x.lv=m,this._dirty=!0)}if(this._t-=e,!this._dirty&&this._t>0&&this._cam.distanceToSquared(t)<16)return;this._t=.25,this._cam.copy(t),this._dirty=!1,this.U.uKitEye.value.copy(t);for(const x of this.meshes.values())x.count=0;const{pieces:o,names:h}=this.kit,s=Rt.map(x=>x*x),f=Yt*Yt,d=Yt,c=ee*ee;let l=0;for(const{plan:x,lv:m}of this.plans.values()){if(m)continue;const p=x.box,w=x.a;if(l+=x.n,!(t.x<p[0]-d||t.x>p[2]+d||t.z<p[1]-d||t.z>p[3]+d))for(let v=0,g=0;v<x.n;v++,g+=Bt){const b=w[g+11]-t.x,E=w[g+12]-t.z,T=b*b+E*E;if(T>=f)continue;const R=h[w[g]],I=o[R],k=b*w[g+4]+E*w[g+5];if(I.unit&&T*T>=c*k*k)continue;let A=0;for(;T>=s[A];)A++;I.levels[A]&&this._put(w,g,this._mesh(R,A))}}let r=0,u=0,y=0;for(const x of this.meshes.values())if(x.visible=x.count>0,!!x.count){u++,r+=x.count,y+=x.count*x.geometry.index.count/3;for(const m of[x.instanceMatrix,...["iS","iA","iB","iC"].map(p=>x.geometry.getAttribute(p))])m.clearUpdateRanges(),m.addUpdateRange(0,x.count*m.itemSize),m.needsUpdate=!0}Object.assign(this.counts,{plans:this.plans.size,placements:l,instances:r,meshes:u,triangles:y})}_put(e,t,i){const a=i.count++;a>=i.cap&&this._attrs(i,i.cap*2);const n=e[t+4],o=e[t+5],h=e[t+9],s=e[t+16],f=e[t+17];i.instanceMatrix.array.set([o*s,0,-n*s,0,0,h,0,0,n*f,0,o*f,0,e[t+1],e[t+2],e[t+3],1],a*16);const d=i.geometry;d.getAttribute("iS").array.set([e[t+6],e[t+7],e[t+8]/f,e[t+10]],a*4);for(const[c,l]of[["iA",13],["iB",14],["iC",15]]){const r=e[t+l],u=d.getAttribute(c).array;u[a*3]=Math.floor(r/65536)/255,u[a*3+1]=Math.floor(r/256)%256/255,u[a*3+2]=r%256/255}}}const q={WALL:0,WALLONLY:1,PANE:2,PLAIN:3,GRATE:4,SIGN:5,CLOCK:6,CURTAIN:7,LED:8},H=(M,e)=>M+64*e,yi=`
uniform highp sampler2DArray uAlb;
uniform highp sampler2DArray uDat;
uniform highp sampler2DArray uPA;
uniform highp sampler2DArray uPN;
uniform float uPbrSize[16];
uniform float uNight;
uniform float uLitFrac;
uniform float uWinGain;
uniform float uTime;
uniform float uClock;
#ifdef FACADE_DETAIL
uniform vec4 uFd;  // facade detail (enableFacadeDetail): x dim rooms, y room spill, z pane variation, w curtain-wall shades
uniform vec4 uFd2; // x spandrel / mullion weathering, y wall grime, z per-building wall tone
#endif
varying vec2 vFuv;
varying vec2 vWuv;
varying vec4 vInfo;
varying vec3 vTint;
varying vec3 vWPos;
varying vec3 vWall; // street height, overhang (AO) height, 1 = wall vertex
#ifdef FACADE_MASSING
varying vec2 vSk;   // the sky occlusion (BuildingBuilder.skyAt): the neighbours' height over the street (0.5 m), their distance (m)
#endif
float fHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// Band limits (what a mip-mapped texture gives for free): a term that changes within a pixel's footprint is filtered
// to it, keeping its mean, so a far facade shows the near one's average instead of sparkling under TAA's jitter.
// fPulse: the share of [x - fw, x + fw] covered by bars of half-width w round every integer (a hard edge near, 2w far)
float fPulseI(float x, float w) { float u = x + w; return floor(u) * 2.0 * w + min(fract(u), 2.0 * w); }
float fPulse(float x, float w, float fw) { return (fPulseI(x + fw, w) - fPulseI(x - fw, w)) / (2.0 * fw); }
// P(a u + (1 - a) v > c) for u, v uniform in [0, 1], a <= 0.5: the share of rooms a mixed hash lights
float fAbove(float c, float a) {
  float b = 1.0 - a; c = clamp(c, 0.0, 1.0);
  return 1.0 - (c < a ? c * c / (2.0 * a * b) : c < b ? (c - 0.5 * a) / b : 1.0 - (1.0 - c) * (1.0 - c) / (2.0 * a * b));
}
// interior mapping: room box behind the glass. id = room cell, f = entry point (0..1), rt = tangent-space ray
// (x along the wall, y up, z out of the wall; rt.z < 0 looking in). Returns lit colour (pre-exposure).
#ifdef FACADE_DETAIL
float fRoomDim = 0.0; // set per pixel: 1 = a dim room (a lamp deep in the flat), no ceiling fixtures lit
#endif
vec3 fRoom(vec2 id, vec2 f, vec3 rt, float seed, float lit, vec3 lcol, float day, float store, out float glow) {
  vec3 r = vec3(rt.x * 1.15, rt.y, min(rt.z, -0.06) * 0.8);
  vec3 rr = vec3(r.x >= 0.0 ? max(r.x, 1e-4) : min(r.x, -1e-4), r.y >= 0.0 ? max(r.y, 1e-4) : min(r.y, -1e-4), r.z);
  vec3 p = vec3(f, 0.0);
  vec3 tB = (vec3(rr.x > 0.0 ? 1.0 : 0.0, rr.y > 0.0 ? 1.0 : 0.0, -1.0) - p) / rr;
  glow = 0.0;
  float t = min(tB.x, min(tB.y, tB.z));
  vec3 h = p + rr * t;
  float h1 = fHash(id + seed * 31.7), h2 = fHash(id.yx + seed * 7.3 + 3.1);
  vec3 wallC = mix(mix(vec3(0.7, 0.64, 0.55), vec3(0.5, 0.54, 0.58), h1), vec3(0.78, 0.74, 0.68), h2 * 0.5);
  vec3 floorC = mix(vec3(0.16, 0.14, 0.13), vec3(0.36, 0.26, 0.17), h2);
  vec3 c; float lightTerm;
  if (t == tB.z) { // back wall (+ desk / shelf silhouettes)
    c = wallC; lightTerm = 0.75;
    float dk = step(h.y, 0.34) * step(0.12, h.x) * step(h.x, 0.88);
    c = mix(c, vec3(0.18, 0.15, 0.12), dk * step(0.35, h1));
    c = mix(c, vec3(0.3, 0.32, 0.36), step(0.45, h.y) * step(h.y, 0.8) * step(abs(h.x - 0.5), 0.12) * step(0.7, h2));
  } else if (t == tB.y) {
    if (rr.y > 0.0) { // ceiling with light panels
      c = vec3(0.86, 0.86, 0.84); lightTerm = 0.55;
      // the light panels as their share of the pixel: the room slides behind the glass as the camera moves (TAA's
      // history cannot follow it), so a hard-edged panel a few pixels wide flashed in every lit window while driving
      vec2 q = vec2(h.x * 2.0, -h.z * 2.5), qw = fwidth(q) + 1e-4;
      glow = fPulse(q.x - 0.5, 0.25, qw.x) * fPulse(q.y - 0.5, 0.2, qw.y);
    } else { c = floorC; lightTerm = 0.6; }
  } else { c = wallC * 0.85; lightTerm = 0.6; }
#ifdef FACADE_DETAIL
  if (store > 0.5) { // a shop, not an empty box: stocked shelves on the back and side walls, a tiled floor
    if (t != tB.y && h.y > 0.1 && h.y < 0.84) {
      float u = (t == tB.z ? h.x : -h.z) * 13.0, y5 = h.y * 5.0, sh = fract(y5);
      vec2 pc = vec2(floor(u), floor(y5)) + id * 3.1;
      float fill = step(sh, 0.22 + 0.7 * fHash(pc + 1.7)) * step(0.12, fract(u)) * step(0.22, fHash(pc + seed));
      vec3 pcol = 0.06 + 0.6 * vec3(fHash(pc + 2.1), fHash(pc + 3.3), fHash(pc + 4.7));
      c = mix(c, mix(vec3(dot(pcol, vec3(0.33))), pcol, 0.7) * (0.75 + 0.5 * step(0.5, sh)), fill);
      c = mix(c, vec3(0.2, 0.19, 0.18), step(sh, 0.07));
    } else if (t == tB.y && rr.y <= 0.0) { vec2 tl = floor(vec2(h.x * 6.0, -h.z * 6.0)); c = mix(vec3(0.5, 0.48, 0.44), vec3(0.3, 0.29, 0.28), mod(tl.x + tl.y, 2.0)); }
  }
#endif
  float depth = clamp(-h.z, 0.0, 1.0);
  // a desk in front of the back wall for half the rooms
  vec3 dmin = vec3(0.15, 0.0, -0.62), dmax = vec3(0.85, 0.3, -0.42);
  vec3 t0 = (dmin - p) / rr, t1 = (dmax - p) / rr;
  vec3 tn = min(t0, t1), tf = max(t0, t1);
  float te = max(max(tn.x, tn.y), tn.z), tx = min(min(tf.x, tf.y), tf.z);
  if (h1 > 0.5 && te < tx && te > 0.0 && te < t) { c = vec3(0.16, 0.13, 0.1) + 0.1 * h2; depth = 0.5; lightTerm = 0.5; }
  float dayK = mix(1.0, 0.25, depth) * lightTerm * (0.07 + 0.1 * store);
  float nightK = lit * (0.55 + 0.45 * lightTerm) * mix(1.0, 0.6, depth);
  glow *= lit;
#ifdef FACADE_DETAIL
  // a dim room is lit by one lamp low and deep in the room: no ceiling panels, the ceiling and the front of the room
  // fall dark, the back wall keeps the light (seen from the street below, a warm glow, not floating squares)
  glow *= 1.0 - fRoomDim;
  nightK *= mix(1.0, (t == tB.y && rr.y > 0.0 ? 0.25 : 1.0) * mix(0.35, 1.3, depth), fRoomDim);
#endif
  return c * (dayK * day) * vec3(1.0, 0.98, 0.95) + c * lcol * nightK;
}
`,bi=`
float fModeF = floor(vInfo.w / 64.0 + 0.001);
float fPbrF = vInfo.w - fModeF * 64.0;
int fMode = int(fModeF + 0.5);
vec3 fNg = normalize(vNormal);
vec3 fUpV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
vec3 fTv = cross(fNg, fUpV);
fTv = dot(fTv, fTv) < 1e-4 ? normalize((viewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz) : normalize(fTv);
vec3 fBv = cross(fTv, fNg);
vec3 fRd = normalize(-vViewPosition);
vec3 fRt = vec3(dot(fRd, fTv), dot(fRd, fBv), dot(fRd, fNg));
int fPi = int(fPbrF + 0.5);
vec2 fWu = vWuv / uPbrSize[fPi];
vec4 fPA = texture(uPA, vec3(fWu, fPbrF));
vec4 fPN = texture(uPN, vec3(fWu, fPbrF));
vec3 fCol = fPA.rgb * vTint;
float fRough = fPN.b;
float fMetal = 0.0;
float fAO = fPA.a;
vec2 fNxy = fPN.rg * 2.0 - 1.0;
float fNStr = 1.0;
vec3 fEmis = vec3(0.0);
float fGlass = 0.0;
vec3 fSpec = vec3(0.04);
float fEnv = 1.0;
#ifdef FACADE_MASSING
float fSky = 1.0;    // share of the sky's light that reaches this pixel (the street canyon)
float fBounce = 0.0; // warm light bounced up from the street
#endif
float fDay = 1.0 - uNight;
float fDayR = fDay; // how much of the room shows when it is not lit (FACADE_DETAIL: some spill at night)
#ifdef FACADE_DETAIL
fDayR = max(fDay, uFd.y);
#endif
if (fMode == 0 || fMode == 2) {
  float layer = vInfo.x;
  float store = 0.0;
  if (fMode == 0 && vInfo.y >= 0.0 && vFuv.y < 1.0) layer = vInfo.y;
  if (layer > 7.5 && layer < 8.5) store = 1.0;
  if (layer >= 0.0) {
    vec2 uv = vFuv;
    vec3 fCol0 = fCol; float fRough0 = fRough; vec2 fNxy0 = fNxy; // the wall, for the band-limited window below
    // the room behind the window of this cell: lit or not, its light, its average as seen from afar
    vec2 id = floor(uv) + vec2(vInfo.z * 113.0, vInfo.z * 71.0);
    vec2 f = fract(uv);
    float px = max(fwidth(uv.x), fwidth(uv.y)); // cells (bays x floors) per pixel
    float litP = store > 0.5 ? 0.92 : uLitFrac * (0.5 + 1.0 * fract(vInfo.z * 7.13));
    float lit = 0.0; vec3 lc = vec3(0.0);
    vec4 d0 = texture(uDat, vec3(uv * 0.25, layer));
    if (d0.a > 0.0 || px > 0.1) { // glass in this pixel, or the band-limited glow below: the room counts
      float fl = fHash(vec2(vInfo.z * 17.0, floor(uv.y)));
      float hp = mix(fHash(id + 3.7), fl, 0.55);
      lit = step(1.0 - litP, hp);
      lc = mix(vec3(1.0, 0.66, 0.36), vec3(0.78, 0.87, 1.0), step(0.72, fHash(id + 9.1)));
      if (store > 0.5) lc = vec3(1.0, 0.84, 0.64);
      lc *= uWinGain * (0.55 + 0.8 * fHash(id + 5.3)) * (1.0 + 0.6 * store) * uNight;
#ifdef FACADE_DETAIL
      // rooms between dark and lit: a lamp deep in the flat, a hall light through a door, a television (cool, dim)
      float fdD = step(fHash(id + 17.3), uFd.x) * (1.0 - step(0.5, lit)) * (1.0 - store);
      vec3 fdC = mix(vec3(1.0, 0.68, 0.4), vec3(0.55, 0.7, 1.0), step(0.6, fHash(id + 18.9)));
      lit = mix(lit, 0.08 + 0.22 * fHash(id + 18.1), fdD);
      lc = mix(lc, fdC * uWinGain * uNight, fdD);
      fRoomDim = fdD;
#endif
    }
    vec3 avg = vec3(0.6, 0.57, 0.52) * (0.04 * fDayR * (1.0 + store) + lc * lit * 0.62);
    bool reveal = false;
    // the glass that shows: its share of the pixel here (a0, the mip-mapped glass alpha) and where the reveal's parallax
    // looks (a1). The hard glass / reveal / wall choice below picks the material; the room's light is weighted by this
    // share, so a lit window's edge, or the slit a deep reveal leaves at a grazing angle, ramps over the pixel instead
    // of flashing on and off under TAA's jitter
    float a0 = d0.a, a1 = 1.0; // a0 is also the glass's share of the cell's footprint, for the band limit below
    if (fMode == 0 && a0 > 0.0) {
      vec2 sh = fRt.xy / max(0.25, -fRt.z) * vec2(0.06, 0.05) * (1.0 + store);
      vec4 d1 = texture(uDat, vec3((uv + sh) * 0.25, layer));
      a1 = d1.a;
      if (d0.r > 0.75) { if (d1.r < 0.75) reveal = true; else { uv += sh; d0 = d1; } }
    }
    bool glassB = false;
    if (reveal) {
      fCol *= 0.42; fNStr = 0.4;
    } else if (d0.r > 0.75) {
      // ---- glass + interior
      glassB = true;
      f = fract(uv);
      float glow = 0.0;
      vec3 room = fRoom(id, f, fRt, vInfo.z, lit, lc, fDayR, store, glow);
      room += lc * glow * 1.4;
      // blinds (at the glass plane)
      float hb = fHash(id + 21.7);
      float blind = hb < 0.42 && store < 0.5 ? (0.25 + 0.6 * fHash(id + 2.2)) : 0.0;
      // its lower edge ramps over the pixel: a lit blind's hem against the room flashed as a bright line
      float bw = clamp((f.y - 1.0 + blind) / (fwidth(f.y) + 1e-4) + 0.5, 0.0, 1.0) * step(0.001, blind);
      if (bw > 0.0) {
        float slat = 0.8 + 0.2 * fPulse(f.y * 26.0 - 0.75, 0.25, fwidth(f.y * 26.0) + 1e-4);
        vec3 bc = mix(vec3(0.85, 0.82, 0.74), vec3(0.6, 0.62, 0.62), step(0.5, fHash(id + 4.4))) * slat;
        room = mix(room, bc * (0.11 * fDay) + bc * lc * lit * 0.65, bw);
      }
      // distant windows: fade the parallax room to its average (no moire)
      fEmis = mix(room, avg, smoothstep(0.12, 0.45, px));
      fGlass = 1.0;
      fCol = vec3(0.025);
      fRough = 0.05;
      fSpec = vec3(0.05);
      fEnv = 1.5;
      fNxy = (vec2(fHash(id + 0.3), fHash(id + 0.7)) - 0.5) * 0.035;
      fNStr = 1.0;
#ifdef FACADE_DETAIL
      { // no two panes alike: the reflection's strength and tint, and a pane that is not quite flat (bent reflections)
        float fdP = fHash(id + 23.1);
        fEnv *= mix(1.0, 0.6 + 0.8 * fdP, uFd.z);
        fSpec *= mix(vec3(1.0), fdP > 0.72 ? vec3(0.86, 1.0, 0.9) : vec3(1.0, 0.97, 0.92), uFd.z);
        fNxy += vec2(sin(f.y * 3.3 + fdP * 6.3), sin(f.x * 2.9 + fdP * 9.1)) * 0.01 * uFd.z;
      }
#endif
    } else if (d0.r > 0.25) {
      // ---- trim (frames, sills, spandrels)
      vec4 ta = texture(uAlb, vec3(uv * 0.25, layer));
      fCol = ta.rgb * mix(1.0, fPA.a, 0.5) * (0.85 + 0.3 * dot(fPA.rgb, vec3(0.33)));
      fRough = d0.g; fMetal = d0.b; fNStr = 0.25;
    }
    fEmis = (glassB ? fEmis : avg) * (a0 * a1);
    // band limits. A lit window is a bright rectangle on a dark wall: picked glass or wall per sample, every pixel of
    // a window a few pixels wide is an edge pixel and flashes under TAA's jitter (still or moving). From 10 px a cell
    // down to 3 the window becomes its share of the pixel (the data texture's mip-mapped alpha) glowing with its room's
    // average, on the wall; from 3 px down to 1 the room's own choices (lit, colour) go to this building's mean too
    float farW = smoothstep(0.1, 0.3, px);
    if (farW > 0.0) {
      float cov = a0;
      float litM = fAbove(1.0 - litP, 0.45);
      float coolM = 0.28;
      vec3 glowM = (store > 0.5 ? vec3(1.0, 0.84, 0.64) * 1.6 : mix(vec3(1.0, 0.66, 0.36), vec3(0.78, 0.87, 1.0), coolM)) * litM * 0.95;
#ifdef FACADE_DETAIL
      glowM += vec3(0.82, 0.69, 0.64) * 0.19 * uFd.x * (1.0 - litM) * (1.0 - store);
#endif
      glowM *= uWinGain * uNight;
      vec3 avgM = vec3(0.6, 0.57, 0.52) * (0.04 * fDayR * (1.0 + store) + glowM * 0.62);
      fEmis = mix(fEmis, mix(avg, avgM, smoothstep(0.35, 1.0, px)) * cov, farW);
      fCol = mix(fCol, mix(fCol0, vec3(0.025), cov), farW);
      fRough = mix(fRough, mix(fRough0, 0.05, cov), farW);
      fMetal *= 1.0 - farW;
      fSpec = mix(fSpec, vec3(0.045), farW);
      fEnv = mix(fEnv, 1.0 + 0.5 * cov, farW);
      fNxy = mix(fNxy, fNxy0 * (1.0 - cov), farW); fNStr = mix(fNStr, 1.0, farW);
      if (farW > 0.5) fGlass = step(0.5, cov);
    }
  }
} else if (fMode == 7) {
  // ---- glass curtain wall: analytic mullion grid, spandrels, interior, coated reflective glass
  float variant = vInfo.x;
  vec2 g = vFuv;
  vec2 fw = fwidth(g) + 1e-4;
  float fu = fract(g.x), fv = fract(g.y);
  float mw = variant > 2.5 ? 0.075 : 0.03;
  float hw = variant > 2.5 ? 0.012 : 0.022;
  // mullions, transoms and spandrels as their share of the pixel (fPulse): a sharp edge near, their mean far
  float mull = fPulse(g.x, mw, fw.x);
  float sp0 = (variant > 0.5 && variant < 1.5) ? 0.0 : ((variant > 1.5 && variant < 2.5) ? 0.33 : 0.23);
  float spand = sp0 > 0.0 ? fPulse(g.y - 0.5 * sp0, 0.5 * sp0, fw.y) : 0.0;
  float tr = fPulse(g.y, hw, fw.y);
  float frame = max(mull, tr);
  // rooms (2 panels x 1 floor) per pixel: from 3 px a room down to 1, every per-room or per-panel value (lit, pane
  // normal, reflection strength, the slab shadow) goes to its mean over the wall
  float farM = smoothstep(0.35, 1.0, max(fw.x * 0.5, fw.y));
  vec2 cell = vec2(floor(g.x * 0.5), floor(g.y));
  vec2 id = cell + vec2(vInfo.z * 113.0, vInfo.z * 71.0);
  float fl = fHash(vec2(vInfo.z * 17.0, cell.y));
  float hp = mix(fHash(id + 3.7), fl, 0.75);
  float lit = step(1.0 - uLitFrac * (0.6 + 0.9 * fract(vInfo.z * 5.7)), hp);
  float litM = fAbove(1.0 - uLitFrac * (0.6 + 0.9 * fract(vInfo.z * 5.7)), 0.25);
  vec3 lc = mix(vec3(1.0, 0.86, 0.66), vec3(0.85, 0.92, 1.0), step(0.5, fHash(vec2(vInfo.z, cell.y)))) * uWinGain * (0.6 + 0.6 * fHash(id + 5.3)) * uNight;
  vec3 lcM = vec3(0.925, 0.89, 0.83) * uWinGain * 0.9 * uNight;
  float glow = 0.0;
  vec2 f = vec2(fract(g.x * 0.5), fv);
  vec3 room = fRoom(id, f, fRt, vInfo.z, lit, lc, fDayR * 1.2, 0.0, glow) + lc * glow * 1.2;
#ifdef FACADE_DETAIL
  { // roller shades drawn to different heights, panel by panel (the lit floors are not one bright band)
    float pn = floor(g.x);
    float sh = fHash(id + 21.7 + pn) < uFd.w ? 0.12 + 0.8 * fHash(id + 2.2 + pn) : 0.0;
    if (fv > 1.0 - sh) {
      vec3 bc = mix(vec3(0.8, 0.78, 0.72), vec3(0.4, 0.42, 0.44), step(0.55, fHash(id + 4.4 + pn)));
      room = bc * (0.1 * fDayR) + bc * lc * lit * 0.6;
    }
  }
#endif
  float far = smoothstep(0.12, 0.45, max(fwidth(g.x * 0.5), fw.y));
  room = mix(room, vec3(0.55) * (0.04 * fDayR + lc * lit * 0.55), far);
  room = mix(room, vec3(0.55) * (0.04 * fDayR + lcM * litM * 0.55), farM);
  vec3 tint = vTint;
  fGlass = 1.0;
  fCol = tint * 0.05;
  fRough = 0.035;
  fSpec = mix(vec3(0.07), tint * 0.22, 0.75);
  fEmis = room * tint * 0.9;
  fNxy = (vec2(fHash(id + 0.31 + floor(g.x)), fHash(id + 0.77 + floor(g.x))) - 0.5) * 0.02;
  fNStr = 1.0 - farM;
  float envK = 1.0;
#ifdef FACADE_DETAIL
  { // panel by panel: reflection strength, a slight bow in the glass (reflections bend at the mullions)
    float fdP = fHash(id + 23.1 + floor(g.x));
    envK *= mix(1.0, 0.65 + 0.7 * mix(fdP, 0.5, farM), uFd.z);
    fNxy += vec2(sin(fu * 3.14159) - 0.64, sin(fv * 3.14159) - 0.64) * (fdP - 0.3) * 0.016 * uFd.z;
  }
#endif
  // shadow band under each slab edge: top of the vision glass reads darker (deeper, no interior light)
  float slabSh = mix(smoothstep(0.8, 0.985, fv), 0.11, farM) * (1.0 - spand);
  fEmis *= 1.0 - 0.55 * slabSh; envK *= 1.0 - 0.3 * slabSh;
  if (variant > 0.5 && variant < 1.5) { float sl = mix(1.0 - smoothstep(0.02, 0.07, fv), 0.045, farM); fEmis *= 1.0 - 0.8 * sl; envK *= 1.0 - 0.45 * sl; } // floor slab through full-height glass
  if (spand > 0.001) {
    // opaque spandrel panels: dark back-painted glass / painted metal, much less sky than the vision glass (blended by
    // their share of the pixel: a far wall is its mean, not glass or panel picked per pixel)
    float sp = spand;
    if (variant > 1.5 && variant < 2.5) { if (sp > 0.5) fGlass = 0.0; fCol = mix(fCol, vec3(0.24, 0.25, 0.26) * (0.8 + 0.4 * dot(tint, vec3(0.33))), sp); fMetal = mix(fMetal, 0.55, sp); fRough = mix(fRough, 0.42, sp); }
    else { fCol = mix(fCol, tint * 0.018, sp); fSpec = mix(fSpec, mix(vec3(0.04), tint * 0.11, 0.6), sp); envK *= 1.0 - 0.45 * sp; }
    fEmis *= 1.0 - sp;
    float band = mix(smoothstep(sp0 - 0.07, sp0 - 0.005, fv), 0.0375 / sp0, farM) * sp; // shade under the vision-glass sill
    fCol *= 1.0 - 0.35 * band; envK *= 1.0 - 0.25 * band;
#ifdef FACADE_DETAIL
    { // panels differ (replaced, faded), and the rain runs down from the sill: duller, darker streaks
      float pv = mix(fHash(vec2(floor(g.x), cell.y) + vInfo.z * 13.0), 0.5, farM);
      fCol *= 1.0 + (pv - 0.5) * 0.5 * uFd2.x * sp;
      float run = fHash(vec2(floor(fu * 7.0) + floor(g.x) * 7.0, cell.y + vInfo.z * 5.0));
      float st = mix(step(0.55, run) * smoothstep(0.0, sp0, fv), 0.22, farM) * uFd2.x * sp;
      envK *= 1.0 - 0.45 * st; fRough = mix(fRough, 0.6, 0.5 * st);
    }
#endif
  }
#ifdef FACADE_MASSING
  { // louvred plant: the crown band and the plant room (vInfo.y = 1) and a mechanical floor every 12 to 24 floors (per
    // tower) break the glass; the slats are their share of the pixel and a far tower shows the band's mean (no stripes
    // that crawl under TAA's jitter)
    float per = 12.0 + floor(fract(vInfo.z * 3.71) * 13.0);
    float fy = cell.y - 3.0 - floor(fract(vInfo.z * 9.13) * 5.0);
    float mf = max(step(0.5, vInfo.y), mix(step(0.0, fy) * step(mod(fy, per), 0.5), 1.0 / per, farM));
    float lv = fPulse(fv * 9.0, 0.22, fwidth(fv * 9.0) + 1e-4); // (derivatives outside the branch)
    if (mf > 0.001) {
      fCol = mix(fCol, vec3(0.3, 0.31, 0.32) * (1.0 - 0.45 * lv * (1.0 - farM)), mf);
      fEmis *= 1.0 - mf; envK *= 1.0 - 0.75 * mf;
      fMetal = mix(fMetal, 0.5, mf); fRough = mix(fRough, 0.5, mf);
      fNxy = mix(fNxy, vec2(0.0, 0.3 * (1.0 - 2.0 * lv)) * (1.0 - farM), mf);
      if (mf > 0.5) fGlass = 0.0;
    }
  }
#endif
  if (frame > 0.01) {
    vec3 mc = variant > 2.5 ? vec3(0.75, 0.76, 0.77) : (fract(vInfo.z * 3.3) > 0.5 ? vec3(0.62, 0.64, 0.66) : vec3(0.16, 0.16, 0.17));
    fCol = mix(fCol, mc, frame);
    fEmis *= 1.0 - frame;
    fMetal = mix(fMetal, 0.85, frame);
    fRough = mix(fRough, 0.32, frame);
    fGlass *= 1.0 - step(0.5, frame);
#ifdef FACADE_DETAIL
    // mullions: dirt collects on the transoms' tops and runs down the verticals; anodising worn in patches
    fCol *= 1.0 - frame * uFd2.x * (0.25 * mix(fHash(vec2(floor(g.x), cell.y + 3.0)), 0.5, farM) + 0.2 * tr * mix(step(fv, 0.5), 0.5, farM));
    fRough = mix(fRough, 0.55, frame * uFd2.x * 0.5 * mix(fHash(vec2(floor(g.x) + 7.0, cell.y)), 0.5, farM));
#endif
    // the mullions' and transoms' two rounded faces (normals tilted +-0.7 / 0.5 either side of the centre line) flatten
    // as the bar gets under a pixel and a half wide (flat under two thirds of a pixel): with both faces in one pixel
    // the TAA jitter (and any motion) picks one or the other each frame, and the bright reflection of the tilted
    // metal flashed on and off along every far curtain wall
    float mk = 1.0 - smoothstep(1.5 * mw, 3.0 * mw, fw.x), tk = 1.0 - smoothstep(1.5 * hw, 3.0 * hw, fw.y);
    fNxy = mix(fNxy, vec2((fu < 0.5 ? -1.0 : 1.0) * mull * 0.7 * mk, (fv < 0.5 ? -1.0 : 1.0) * tr * 0.5 * tk), frame);
  }
  fAO = 1.0;
  fEnv = mix(0.6, 1.8, smoothstep(2.0, 25.0, g.y)) * envK; // scene.environmentIntensity is low (~0.5): glass reflects the full sky
} else if (fMode == 4) {
  // ---- grate (fire escapes, railings): vInfo.x 0 bars, 1 stair treads, 2 ladder
  float pat = vInfo.x;
  vec2 g = vFuv;
  float bar = 0.0, dens;
  if (pat < 0.5) {
    float bx = abs(fract(g.x / 0.12) - 0.5) * 0.12;
    bar = max(step(bx, 0.011), max(step(0.93, g.y), step(g.y, 0.05)));
    dens = fwidth(g.x / 0.12);
  } else if (pat < 1.5) {
    float tv = abs(fract(g.y / 0.22) - 0.5) * 0.22;
    bar = max(step(tv, 0.035), max(step(g.x, 0.09), step(0.91, g.x)));
    dens = fwidth(g.y / 0.22);
  } else {
    float tv = abs(fract(g.y / 0.3) - 0.5) * 0.3;
    bar = max(step(tv, 0.016), max(step(g.x, 0.11), step(0.89, g.x)));
    dens = fwidth(g.y / 0.3);
  }
  if (dens > 0.35) bar = step(fHash(gl_FragCoord.xy), 0.4);
  if (bar < 0.5) discard;
  fCol = vTint; fRough = 0.6; fMetal = 0.5; fNStr = 0.0;
} else if (fMode == 5) {
  // ---- signs (vInfo.x > 0.5: lit, lettering) and awnings (fabric, vInfo.y: stripes)
  if (vInfo.x > 0.5) {
    vec2 g = vFuv;
    float cellw = 0.3;
    float ci = floor(g.x / cellw);
    vec2 lp = vec2(fract(g.x / cellw), (g.y - 0.22) / 0.56);
    float word = step(0.16, fHash(vec2(floor(ci / 5.0), vInfo.z * 37.0)));           // word gaps
    float glyph = step(0.42, fHash(vec2(ci * 3.0 + floor(lp.x * 3.0), floor(lp.y * 5.0) + vInfo.z * 91.0)));
    float lk = glyph * word * step(0.12, lp.x) * step(lp.x, 0.88) * step(0.0, lp.y) * step(lp.y, 1.0);
    float edge = step(0.3, g.x) * step(g.x, max(0.6, vInfo.y - 0.3));
    lk *= edge;
    vec3 lcol = fHash(vec2(vInfo.z, 4.0)) > 0.5 ? vec3(1.0, 0.96, 0.86) : vec3(1.0, 0.85, 0.35);
    fCol = mix(vTint, lcol, lk * 0.9);
    fEmis = mix(vTint * 0.35, lcol * 1.6, lk) * uNight * 2.2;
    fRough = 0.4; fNStr = 0.0;
  } else {
    float stripe = vInfo.y > 0.5 ? step(0.5, fract(vFuv.x / 0.42)) : 0.0;
    fCol = mix(vTint, vec3(0.92, 0.9, 0.86), stripe) * (fPA.rgb / 0.58);
    fRough = 0.9;
  }
} else if (fMode == 6) {
  // ---- clock face (Ferry Building)
  vec2 q = vFuv - 0.5;
  float rr = length(q);
  if (rr < 0.5) {
    float ang = atan(q.x, q.y);
    float hrs = mod(uClock, 12.0);
    float ha = hrs / 12.0 * 6.2831853, ma = fract(uClock) * 6.2831853;
    vec2 hd = vec2(sin(ha), cos(ha)), mdv = vec2(sin(ma), cos(ma));
    float hand = 0.0;
    float th = dot(q, hd), tm = dot(q, mdv);
    hand = max(hand, step(abs(q.x * hd.y - q.y * hd.x), 0.018) * step(-0.03, th) * step(th, 0.24));
    hand = max(hand, step(abs(q.x * mdv.y - q.y * mdv.x), 0.012) * step(-0.03, tm) * step(tm, 0.38));
    float tick = step(0.38, rr) * step(rr, 0.45) * step(abs(fract(ang / 6.2831853 * 12.0 + 0.5) - 0.5), 0.04);
    float rim = step(0.46, rr);
    float ink = max(max(hand, tick), rim);
    fCol = mix(vec3(0.92, 0.9, 0.84), vec3(0.06, 0.06, 0.07), ink);
    fEmis = vec3(1.0, 0.92, 0.75) * (1.0 - ink) * uNight * 1.6;
    fRough = 0.35; fNStr = 0.0;
  }
} else if (fMode == 8) {
  // ---- LEDs: 0 outline bulbs (Embarcadero Center), 1 animated crown (Salesforce Tower), 2 red beacon
  if (vInfo.x < 0.5) {
    float b = 1.0 - smoothstep(0.08, 0.32, length(vec2(fract(vFuv.x / 0.7) - 0.5, (vFuv.y - 0.5) * 0.5)));
    fCol = vec3(0.7); fEmis = vec3(1.0, 0.93, 0.8) * (0.15 + 1.8 * b) * uNight * 2.0;
  } else if (vInfo.x < 1.5) {
    float w = 0.5 + 0.5 * sin(vFuv.y * 0.18 - uTime * 0.7 + 2.0 * sin(vFuv.x * 0.9 + uTime * 0.23));
    w = pow(w, 3.0);
    fCol = vTint * 0.7; fEmis = mix(vec3(0.5, 0.7, 1.0), vec3(1.0, 0.98, 0.95), w) * (0.25 + 2.2 * w) * uNight * 1.6;
  } else {
    float blink = step(0.5, fract(uTime * 0.5 + vInfo.z));
    fCol = vec3(0.6, 0.05, 0.03); fEmis = vec3(1.0, 0.08, 0.04) * (0.3 + 2.5 * blink) * (0.3 + uNight);
  }
  fNStr = 0.0; fRough = 0.3;
}
if (vWall.z > 0.5) {
  float hs = vWPos.y - vWall.x;                                   // height above the street
  float streak = fHash(vec2(floor(vWuv.x * 2.3), 7.0));
  float gr = 1.0 - smoothstep(0.03, 0.55 + 1.1 * streak, hs);     // splash / dirt band, ragged top
  gr *= 0.8 + 0.4 * fHash(floor(vWuv * vec2(5.0, 9.0)));
  float ao = vWall.y > -1e3 ? smoothstep(vWall.y - 1.6, vWall.y, vWPos.y) * (1.0 - smoothstep(vWall.y, vWall.y + 0.08, vWPos.y)) : 0.0;
  if (fGlass < 0.5) {
    fCol *= (1.0 - 0.34 * gr) * mix(vec3(1.0), vec3(0.94, 0.9, 0.84), gr) * (1.0 - 0.36 * ao);
    fRough = mix(fRough, 0.95, 0.6 * gr);
  } else { fEmis *= 1.0 - 0.45 * ao; fEnv *= 1.0 - 0.3 * ao - 0.25 * gr; }
  fAO *= 1.0 - 0.45 * ao;
#ifdef FACADE_DETAIL
  { // enableFacadeDetail grime / variety: what a wall's age and its own paint look like from a car, 10 to 80 m off
    float gx = vWuv.x * 1.3, gw = fwidth(gx) + 1e-4, far = smoothstep(0.3, 0.8, gw);
    vec2 q = vFuv * 0.25, qx = dFdx(q), qy = dFdy(q);
    if (fGlass < 0.5) {
      float gB = uFd2.y * (0.45 + 0.8 * fract(vInfo.z * 4.31)); // this building's dirt: neighbours differ
      float col = mix(fHash(vec2(floor(gx), vInfo.z * 7.0)), 0.5, far);
      float foot = 1.0 - smoothstep(0.2, 1.0 + 1.6 * col, hs);  // splash and soot at the foot, a ragged top
      float gf = 1.0 - smoothstep(3.0, 5.0, hs);                 // the ground floor a shade darker
      // rain runs down from the cornice (the overhang line) in streaks, 2 to 7 m
      float uc = vWall.y > -1e3 ? (1.0 - smoothstep(0.0, 2.0 + 5.0 * col, vWall.y - vWPos.y)) * step(vWPos.y, vWall.y) : 0.0;
      uc *= mix(0.35 + 0.65 * fPulse(gx - 0.5, 0.3, gw), 0.55, far);
      // dirt washed down from each sill (texture windows, and the near walls' openings: vInfo.x their layer)
      float dr = 0.0, lay = vInfo.x;
      if (lay >= 0.0 && fMode <= 1 && vFuv.y > 1.0) {
        float a1 = textureGrad(uDat, vec3(q + vec2(0.0, 0.03), lay), qx, qy).a, a2 = textureGrad(uDat, vec3(q + vec2(0.0, 0.08), lay), qx, qy).a;
        dr = max(a1, 0.6 * a2) * (1.0 - textureGrad(uDat, vec3(q, lay), qx, qy).a);
      }
      // twice as strong from 30 to 75 m off: there the streaks and drips are a pixel or two and read only as a darker
      // tone, while up close their shapes carry them at the base strength
      float dk = min(0.6, gB * (1.0 + smoothstep(30.0, 75.0, distance(vWPos, cameraPosition))) * (0.45 * foot + 0.15 * gf + 0.35 * uc + 0.55 * dr));
      fCol *= (1.0 - dk) * mix(vec3(1.0), vec3(0.97, 0.94, 0.9), min(1.0, 2.0 * dk));
      fRough = mix(fRough, 0.95, min(1.0, dk));
      // its own paint: neighbours a shade lighter or darker, warmer or cooler
      float hv = fract(vInfo.z * 9.73), hw = fract(vInfo.z * 5.17);
      fCol *= mix(vec3(1.0), (0.78 + 0.4 * hv) * mix(vec3(1.07, 1.0, 0.9), vec3(0.93, 0.99, 1.07), hw), uFd2.z);
    }
  }
#endif
#ifdef FACADE_MASSING
  // the sky a wall sees (worked out when it was built: its neighbours' height and distance): the sine of the angle the
  // neighbours rise above this pixel, at any height; the warm light bounced off the street at the foot of a canyon
  float ho = vSk.x * 0.5 - hs, occ = ho > 0.0 ? ho * inversesqrt(ho * ho + vSk.y * vSk.y) : 0.0;
  occ *= 1.0 - smoothstep(2.0, 10.0, hs); // it grounds a wall at its foot, it does not regrade the street
  fSky = 1.0 - 0.3 * occ;
  fBounce = occ * (1.0 - smoothstep(0.0, 12.0, hs));
  float sx = vWuv.x * 1.7, sw = fwidth(sx) + 1e-4; // outside the branch: derivatives need every pixel of the quad
  if (fGlass < 0.5) { // age: rain runs down the wall in streaks (their share of the pixel; a far wall shows their mean)
    float run = fHash(vec2(floor(sx), floor(vWPos.y / 7.0 + fHash(vec2(floor(sx), 3.0)))));
    float stk = mix(step(0.62, run) * fPulse(sx - 0.5, 0.3, sw), 0.23, smoothstep(0.3, 0.8, sw));
    fCol *= 1.0 - 0.14 * stk - 0.12 * gr; fRough = mix(fRough, 0.9, 0.4 * stk);
  }
#endif
}
diffuseColor.rgb *= fCol;
`,Re=`
#ifdef FACADE_RELIEF
attribute vec4 aRl; uniform vec3 uEye; uniform vec3 uKitEye; uniform float uKitMid;
#endif`,De=`
#ifdef FACADE_RELIEF
if (aRl.z > 0.0) transformed.xz -= aRl.xy * 0.01 * smoothstep(0.75 * aRl.z, aRl.z, distance((modelMatrix * vec4(position, 1.0)).xyz, uEye));
if (aRl.w > 0.5 && uKitMid > 0.0 && distance((modelMatrix * vec4(position, 1.0)).xz + aRl.xy * 0.01, uKitEye.xz) < uKitMid) transformed = vec3(0.0);
#endif`,Ce=`
if (wFl >= 4 && uKitUnit > 0.0 && (aPart > 0.5 || wFl >= 8)) {
  vec2 kq = (modelMatrix * vec4(iP.xyz, 1.0)).xz - uKitEye.xz;
  if (dot(kq, kq) < uKitUnit * abs(dot(kq, normalize((mat3(modelMatrix) * wO).xz)))) wOn = false;
}`;function Mi(M,e){const t=e?`
attribute vec4 iP; attribute vec4 iD; attribute vec4 iF; attribute vec4 iInfo; attribute vec3 iTint;
attribute vec2 aOff; attribute float aPart; uniform vec3 uKitEye; uniform float uKitUnit;`:`
attribute vec2 aFuv; attribute vec4 aInfo; attribute vec3 aTint; attribute float aWu; attribute vec2 aGy;
#ifdef FACADE_MASSING
attribute vec2 aSk;
#endif
${Re}`;return M.replace("#include <common>",`#include <common>${t}
varying vec2 vFuv; varying vec2 vWuv; varying vec4 vInfo; varying vec3 vTint; varying vec3 vWPos; varying vec3 vWall;
#ifdef FACADE_MASSING
varying vec2 vSk;
#endif`).replace("#include <beginnormal_vertex>",e?`
vec3 wD = vec3(iD.x, 0.0, iD.y); vec3 wO = vec3(iD.y, 0.0, -iD.x);
vec3 objectNormal = wD * normal.x + vec3(0.0, normal.y, 0.0) + wO * normal.z;`:"vec3 objectNormal = vec3( normal );").replace("#include <begin_vertex>",e?`
int wFl = int(iInfo.y + 0.5);
bool wOn = aPart < 1.5 || (aPart < 2.5 ? (wFl & 2) != 0 : (wFl & 1) != 0);${Ce}
float wZ = position.z * (aPart < 1.5 ? iP.w : 1.0);
vec3 transformed = wOn ? iP.xyz + wD * (position.x * iD.z + aOff.x) + vec3(0.0, position.y * iD.w + aOff.y, 0.0) + wO * wZ : iP.xyz;
vFuv = iF.xy + position.xy * iF.zw;
vInfo = aPart < 0.5 ? vec4(iInfo.x, -1.0, iInfo.z, ${H(W.PLAIN,q.PANE)}.0) : vec4(-1.0, -1.0, iInfo.z, iInfo.w);
vTint = iTint;
#ifdef FACADE_MASSING
vSk = vec2(0.0);
#endif`:`
vec3 transformed = vec3( position );${De}
vFuv = aFuv; vInfo = vec4(aInfo.xy, aInfo.z * 0.001, aInfo.w); vTint = aTint;
#ifdef FACADE_MASSING
vSk = aSk;
#endif`).replace("#include <project_vertex>",`#include <project_vertex>
vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
{ vec3 wn = normalize(mat3(modelMatrix) * objectNormal);
  vec2 tw = vec2(-wn.z, wn.x); float tl = length(tw);
  vWuv = (abs(wn.y) > 0.7 || tl < 1e-3) ? vWPos.xz : vec2(dot(vWPos.xz, tw / tl), vWPos.y);
  ${e?"vWall = vec3(0.0);":`// walls: PBR u runs continuously round the footprint (bricks wrap the corners)
  vWall = vec3((aGy.x - 16384.0) * 0.05, aGy.y > 0.5 ? (aGy.y - 16384.0) * 0.05 : -1e4, step(0.5, aGy.x));
  if (vWall.z > 0.5 && abs(wn.y) < 0.7) vWuv.x = aWu;`} }`)}function ki(M,e){const t=e?`
attribute vec4 iP; attribute vec4 iD; attribute vec4 iF; attribute vec4 iInfo;
attribute vec2 aOff; attribute float aPart; uniform vec3 uKitEye; uniform float uKitUnit;`:`
attribute vec2 aFuv; attribute vec4 aInfo;${Re}`;return M.replace("#include <common>",`#include <common>${t}
varying vec2 vFuv; varying vec4 vInfo;`).replace("#include <begin_vertex>",e?`
vec3 wD = vec3(iD.x, 0.0, iD.y); vec3 wO = vec3(iD.y, 0.0, -iD.x);
int wFl = int(iInfo.y + 0.5);
bool wOn = aPart < 1.5 || (aPart < 2.5 ? (wFl & 2) != 0 : (wFl & 1) != 0);${Ce}
float wZ = position.z * (aPart < 1.5 ? iP.w : 1.0);
vec3 transformed = wOn ? iP.xyz + wD * (position.x * iD.z + aOff.x) + vec3(0.0, position.y * iD.w + aOff.y, 0.0) + wO * wZ : iP.xyz;
vFuv = vec2(0.0); vInfo = vec4(0.0);`:`
vec3 transformed = vec3( position );${De}
vFuv = aFuv; vInfo = vec4(aInfo.xy, aInfo.z * 0.001, aInfo.w);`)}const Ai=`
{
  float fModeF = floor(vInfo.w / 64.0 + 0.001);
  if (fModeF > 3.5 && fModeF < 4.5) {
    float pat = vInfo.x; vec2 g = vFuv; float bar;
    if (pat < 0.5) { float bx = abs(fract(g.x / 0.12) - 0.5) * 0.12; bar = max(step(bx, 0.011), max(step(0.93, g.y), step(g.y, 0.05))); }
    else if (pat < 1.5) { float tv = abs(fract(g.y / 0.22) - 0.5) * 0.22; bar = max(step(tv, 0.035), max(step(g.x, 0.09), step(0.91, g.x))); }
    else { float tv = abs(fract(g.y / 0.3) - 0.5) * 0.3; bar = max(step(tv, 0.016), max(step(g.x, 0.11), step(0.89, g.x))); }
    if (bar < 0.5) discard;
  }
}`;function nn(M,e,t={}){const i=new Array(16).fill(2);(e.sizes||[]).forEach((s,f)=>{f<16&&(i[f]=s||2)});const a={uAlb:{value:M.albedo},uDat:{value:M.data},uPA:{value:e.albedo},uPN:{value:e.normal},uPbrSize:{value:i},uNight:{value:0},uLitFrac:{value:.35},uWinGain:{value:1.3},uTime:{value:0},uClock:{value:17.85},uFd:{value:new we(0,0,0,0)},uFd2:{value:new we(0,0,0,0)},uEye:{value:new qt},uKitEye:{value:new qt(1e9,0,0)},uKitMid:{value:0},uKitUnit:{value:0}},n=(s,f=!1)=>{const d=new ii({roughness:1,metalness:0,ior:1.5,specularIntensity:1,envMapIntensity:1});return(t.massing||f)&&(d.defines={...t.massing?{FACADE_MASSING:""}:{},...f?{FACADE_RELIEF:""}:{}}),f&&(d.onBeforeRender=(c,l,r)=>{r.isPerspectiveCamera&&a.uEye.value.setFromMatrixPosition(r.matrixWorld)}),d.onBeforeCompile=c=>{Object.assign(c.uniforms,a),c.vertexShader=Mi(c.vertexShader,s),c.fragmentShader=c.fragmentShader.replace("#include <common>",`#include <common>
${yi}`).replace("#include <map_fragment>",bi).replace("#include <roughnessmap_fragment>","float roughnessFactor = fRough;"+Wt.roughnessmap_fragment).replace("#include <metalnessmap_fragment>","float metalnessFactor = fMetal;"+Wt.metalnessmap_fragment).replace("#include <normal_fragment_maps>",`{
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
  vec2 st0 = dFdx(vWuv), st1 = dFdy(vWuv);
  vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
  vec3 T = q1p * st0.x + q0p * st1.x, Bt = q1p * st0.y + q0p * st1.y;
  float det = max(dot(T, T), dot(Bt, Bt));
  float sc = det == 0.0 ? 0.0 : inversesqrt(det);
  vec2 nxy = fNxy * fNStr;
  vec3 mapN = vec3(nxy, sqrt(max(0.0, 1.0 - dot(nxy, nxy))));
  normal = normalize(T * (mapN.x * sc) + Bt * (mapN.y * sc) + normal * mapN.z);
}`+Wt.normal_fragment_maps).replace("#include <emissivemap_fragment>",`#include <emissivemap_fragment>
totalEmissiveRadiance += fEmis;`).replace("#include <lights_physical_fragment>",`#include <lights_physical_fragment>
if (fGlass > 0.5) { material.specularColor = fSpec; material.specularF90 = 1.0; }`).replace("#include <aomap_fragment>",`{
  float aoI = mix(1.0, fAO, 0.85);
  reflectedLight.indirectDiffuse *= aoI;
  reflectedLight.indirectSpecular *= aoI * fEnv;
#ifdef FACADE_MASSING
  reflectedLight.indirectDiffuse *= fSky * mix(vec3(1.0), vec3(1.12, 1.0, 0.84), fBounce);
  reflectedLight.indirectSpecular *= mix(1.0, fSky, 0.5 - 0.5 * fGlass); // glass mirrors the sky it sees, however little
#endif
  reflectedLight.directDiffuse *= mix(1.0, fAO, 0.35);
}`)},d.customProgramCacheKey=()=>s?"roadster-facade-win-3":f?"roadster-facade-rel-3":"roadster-facade-3",d.shadowSide=ni,d.userData.uniforms=a,d},o=(s,f=!1)=>{const d=new Ie({depthPacking:ze});return f&&(d.defines={FACADE_RELIEF:""}),d.onBeforeCompile=c=>{for(const l of["uEye","uKitEye","uKitMid","uKitUnit"])c.uniforms[l]=a[l];c.vertexShader=ki(c.vertexShader,s),c.fragmentShader=c.fragmentShader.replace("#include <common>",`#include <common>
varying vec2 vFuv; varying vec4 vInfo;`).replace("#include <clipping_planes_fragment>",`#include <clipping_planes_fragment>
${s?"":Ai}`)},d.customProgramCacheKey=()=>s?"roadster-facade-depth-win-3":f?"roadster-facade-depth-rel-3":"roadster-facade-depth-3",d},h={facade:n(!1),windows:n(!0),depth:o(!1),winDepth:o(!0),uniforms:a};return(t.massing||t.relief)&&(h.relief=n(!1,!0),h.reliefDepth=o(!1,!0)),h}function an(M,e={}){const t=[M.facade,M.windows,M.relief].filter(Boolean),i=M.uniforms||t[0]&&t[0].userData.uniforms;i.uFd.value.set(e.dimRooms??.22,e.spill??.05,e.paneVariation??1,e.shades??.4),i.uFd2.value.set(e.weathering??1,e.grime??0,e.variety??0,0);for(const a of t)a.defines={...a.defines||{},FACADE_DETAIL:""},a.needsUpdate=!0;return i}class Mt{constructor(e=1024){this.n=0,this.ni=0,this.wall=null,this.occ=null,this._alloc(e,e*2)}_alloc(e,t){const i=(a,n,o)=>{const h=new n(o);return a&&h.set(a.subarray(0,Math.min(a.length,o))),h};this.pos=i(this.pos,Float32Array,e*3),this.nor=i(this.nor,Int8Array,e*3),this.fuv=i(this.fuv,Float32Array,e*2),this.info=i(this.info,Int16Array,e*4),this.tint=i(this.tint,Uint8Array,e*3),this.wu=i(this.wu,Float32Array,e),this.gy=i(this.gy,Int16Array,e*2),this.sk=i(this.sk,Uint8Array,e*2),this.idx=i(this.idx,Uint32Array,t),this.vcap=e,this.icap=t}v(e,t,i,a,n,o,h,s,f,d){this.n>=this.vcap&&this._alloc(this.vcap*2,this.icap);const c=this.n,l=this.pos,r=this.nor,u=this.fuv,y=this.info,x=this.tint;l[c*3]=e,l[c*3+1]=t,l[c*3+2]=i,r[c*3]=Math.round(a*127),r[c*3+1]=Math.round(n*127),r[c*3+2]=Math.round(o*127),u[c*2]=h,u[c*2+1]=s,y[c*4]=f[0],y[c*4+1]=f[1],y[c*4+2]=Math.round(f[2]*1e3),y[c*4+3]=f[3],x[c*3]=d[0],x[c*3+1]=d[1],x[c*3+2]=d[2];const m=this.wall;if(m){this.wu[c]=(m.u0+m.sg*((e-m.ax)*m.dx+(i-m.az)*m.dz))*m.k;const p=m.gy?m.gy(e,i):0;if(this.gy[c*2]=et(Math.round(p*20)+16384,1,32767),this.gy[c*2+1]=m.ao>-1e3?et(Math.round(m.ao*20)+16384,1,32767):0,m.sk){const w=et(((e-m.ax)*m.dx+(i-m.az)*m.dz)/m.L,0,1),v=m.sk;this.sk[c*2]=et(Math.round((v[0]+(v[2]-v[0])*w)*2),0,255),this.sk[c*2+1]=et(Math.round(v[1]+(v[3]-v[1])*w),1,255),this.hasSk=!0}else this.sk[c*2]=0,this.sk[c*2+1]=0}else this.wu[c]=0,this.gy[c*2]=0,this.gy[c*2+1]=0,this.sk[c*2]=0,this.sk[c*2+1]=0;return this.n++}tri(e,t,i){this.ni+3>this.icap&&this._alloc(this.vcap,this.icap*2);const a=this.pos,n=this.nor,o=a[e*3],h=a[e*3+1],s=a[e*3+2],f=a[t*3]-o,d=a[t*3+1]-h,c=a[t*3+2]-s,l=a[i*3]-o,r=a[i*3+1]-h,u=a[i*3+2]-s,y=d*u-c*r,x=c*l-f*u,m=f*r-d*l,p=this.idx;y*n[e*3]+x*n[e*3+1]+m*n[e*3+2]>=0?(p[this.ni++]=e,p[this.ni++]=t,p[this.ni++]=i):(p[this.ni++]=e,p[this.ni++]=i,p[this.ni++]=t)}quad(e,t,i,a){this.tri(e,t,i),this.tri(e,i,a)}q(e,t,i,a,n){const o=e.map((h,s)=>{const f=typeof n=="function"?n(h,s):n?n[s]:[0,0];return this.v(h[0],h[1],h[2],t[0],t[1],t[2],f[0],f[1],i,a)});this.quad(o[0],o[1],o[2],o[3])}poly(e,t,i,a,n){const o=e.map((h,s)=>{const f=typeof n=="function"?n(h,s):n?n[s]:[0,0];return this.v(h[0],h[1],h[2],t[0],t[1],t[2],f[0],f[1],i,a)});for(let h=1;h+1<o.length;h++)this.tri(o[0],o[h],o[h+1])}lift(e,t){if(!t)return;const i=this.pos;for(let a=e;a<this.n;a++)i[a*3+1]+=t}get tris(){return this.ni/3}pack(){const e=this.n;return{n:e,ni:this.ni,pos:this.pos.slice(0,e*3),nor:this.nor.slice(0,e*3),fuv:this.fuv.slice(0,e*2),info:this.info.slice(0,e*4),tint:this.tint.slice(0,e*3),wu:this.wu.slice(0,e),gy:this.gy.slice(0,e*2),sk:this.sk.slice(0,e*2),hasSk:!!this.hasSk,idx:this.idx.slice(0,this.ni)}}static from(e){return Object.assign(Object.create(Mt.prototype),e,{wall:null,vcap:e.n,icap:e.ni})}geometry(){if(!this.n)return null;const e=new de,t=this.n,i=(a,n)=>a.length===n?a:a.slice(0,n);return e.setAttribute("position",new ft(i(this.pos,t*3),3)),e.setAttribute("normal",new ft(i(this.nor,t*3),3,!0)),e.setAttribute("aFuv",new ft(i(this.fuv,t*2),2)),e.setAttribute("aInfo",new ft(i(this.info,t*4),4,!1)),e.setAttribute("aTint",new ft(i(this.tint,t*3),3,!0)),e.setAttribute("aWu",new ft(i(this.wu,t),1)),e.setAttribute("aGy",new ft(i(this.gy,t*2),2,!1)),this.hasSk&&e.setAttribute("aSk",new ft(i(this.sk,t*2),2,!1)),e.setIndex(new ft(i(this.idx,this.ni),1)),e.computeBoundingSphere(),e.computeBoundingBox(),e}build(e,t="buildings"){const i=this.geometry();if(!i)return null;const a=new Pe(i,e.facade);return a.customDepthMaterial=e.depth,this.occ&&this.occ.length&&(a.userData.occluders=new Float32Array(this.occ)),a.castShadow=!0,a.receiveShadow=!0,a.matrixAutoUpdate=!1,a.updateMatrix(),a.name=t,a}}const Fe=M=>M.near.n||M.wins.n||M.deck?M.rel.n:0;class Nt extends Mt{_alloc(e,t){const i=this.rl;super._alloc(e,t),this.rl=new Int16Array(e*4),i&&this.rl.set(i.subarray(0,Math.min(i.length,e*4)))}v(e,t,i,a,n,o,h,s,f,d){const c=super.v(e,t,i,a,n,o,h,s,f,d),l=this.rf,r=this.rl;if(l&&l.fd>0){const u=(e-l.ax)*l.ox+(i-l.az)*l.oz+.08;r[c*4]=Math.round(l.ox*u*100),r[c*4+1]=Math.round(l.oz*u*100),r[c*4+2]=Math.round(l.fd),r[c*4+3]=0}else this.kh?(r[c*4]=Math.round((this.kh[0]-e)*100),r[c*4+1]=Math.round((this.kh[1]-i)*100),r[c*4+2]=0,r[c*4+3]=1):r.fill(0,c*4,c*4+4);return c}geometry(){const e=super.geometry();return e&&e.setAttribute("aRl",new ft(this.rl.slice(0,this.n*4),4,!1)),e}static merge(e,t){const i=new Nt(e.n+t.n),a=e.n;i.ni=e.ni+t.ni,i._alloc(Math.max(e.n+t.n,1),Math.max(i.ni,1));for(const n of["pos","nor","fuv","info","tint","wu","gy","sk"]){const o=e[n].length/e.vcap;i[n].set(e[n].subarray(0,a*o)),i[n].set(t[n].subarray(0,t.n*o),a*o)}i.rl.set(t.rl.subarray(0,t.n*4),a*4),i.idx.set(e.idx.subarray(0,e.ni));for(let n=0;n<t.ni;n++)i.idx[e.ni+n]=t.idx[n]+a;return i.n=e.n+t.n,i.hasSk=e.hasSk||t.hasSk,i.occ=e.occ,i.shadowNi=e.ni,i}build(e,t){const i=super.build({facade:e.relief||e.facade,depth:e.reliefDepth||e.depth},t);if(i&&!this.shadowNi)i.castShadow=!1;else if(i&&this.shadowNi<this.ni){const a=i.geometry,n=this.shadowNi;i.onBeforeShadow=()=>{a.drawRange.count=n},i.onAfterShadow=()=>{a.drawRange.count=1/0}}return i}}class on{constructor(e,t=2){let i=1/0,a=1/0,n=-1/0,o=-1/0;const h=e.filter(f=>f&&f.mh<.5);for(const f of h)for(const d of f.outer)i=Math.min(i,d[0]),n=Math.max(n,d[0]),a=Math.min(a,d[1]),o=Math.max(o,d[1]);h.length||(i=a=0,n=o=1);const s=this.R=new He(i-2,a-2,n+2,o+2,t);s.data=new Int16Array(s.w*s.h).fill(-32768),this.B=24,this.cells=new Map,this.list=h,h.forEach((f,d)=>{f.top=f.base+f.h,s.fillPolygon([f.outer,...f.holes],Math.round(f.top*10),"max");const c=te(f.outer);f.bb=c;for(let l=Math.floor(c.minZ/this.B);l<=Math.floor(c.maxZ/this.B);l++)for(let r=Math.floor(c.minX/this.B);r<=Math.floor(c.maxX/this.B);r++){const u=r*65536+l;let y=this.cells.get(u);y||this.cells.set(u,y=[]),y.push(d)}})}top(e,t){const i=this.R.idx(e,t),a=i<0?-32768:this.R.data[i];return a===-32768?-1/0:a/10}exactTop(e,t){const i=this.cells.get(Math.floor(e/this.B)*65536+Math.floor(t/this.B));let a=-1/0;if(i)for(const n of i){const o=this.list[n],h=o.bb;o.top>a&&e>=h.minX&&e<=h.maxX&&t>=h.minZ&&t<=h.maxZ&&Ae(e,t,o.outer,o.holes)&&(a=o.top)}return a}}class Se{constructor(){this.n=0,this.cap=256,this.P=new Float32Array(1024),this.D=new Float32Array(1024),this.F=new Float32Array(1024),this.I=new Float32Array(1024),this.T=new Uint8Array(768)}add(e,t,i,a,n,o,h,s,f,d,c,l,r,u,y,x,m){if(this.n>=this.cap){const w=(v,g)=>{const b=new v.constructor(this.cap*2*g);return b.set(v),b};this.P=w(this.P,4),this.D=w(this.D,4),this.F=w(this.F,4),this.I=w(this.I,4),this.T=w(this.T,3),this.cap*=2}const p=this.n++;this.P.set([e,t,i,a],p*4),this.D.set([n,o,h,s],p*4),this.F.set([f,d,c,l],p*4),this.I.set([r,u,y,x],p*4),this.T.set(m,p*3)}lift(e,t){if(t)for(let i=e;i<this.n;i++)this.P[i*4+1]+=t}build(e,t){if(!this.n)return null;const i=new Je;for(const l of["position","normal","aOff","aPart"])i.setAttribute(l,t.getAttribute(l));i.setIndex(t.getIndex());const a=this.n;i.setAttribute("iP",new Lt(this.P.slice(0,a*4),4)),i.setAttribute("iD",new Lt(this.D.slice(0,a*4),4)),i.setAttribute("iF",new Lt(this.F.slice(0,a*4),4)),i.setAttribute("iInfo",new Lt(this.I.slice(0,a*4),4)),i.setAttribute("iTint",new Lt(this.T.slice(0,a*3),3,!0)),i.instanceCount=a;let n=1/0,o=1/0,h=1/0,s=-1/0,f=-1/0,d=-1/0;for(let l=0;l<a;l++){const r=this.P[l*4],u=this.P[l*4+1],y=this.P[l*4+2],x=Math.max(this.D[l*4+2],this.D[l*4+3])+1;n=Math.min(n,r-x),s=Math.max(s,r+x),o=Math.min(o,u-1),f=Math.max(f,u+x),h=Math.min(h,y-x),d=Math.max(d,y+x)}i.boundingBox=new ti(new qt(n,o,h),new qt(s,f,d)),i.boundingSphere=i.boundingBox.getBoundingSphere(new ei);const c=new Pe(i,e.windows);return c.customDepthMaterial=e.winDepth,c.castShadow=!0,c.receiveShadow=!0,c.matrixAutoUpdate=!1,c.updateMatrix(),c.name="building-windows",c}}let le=null;function _e(){if(le)return le;const M=[],e=[],t=[],i=[],a=[],n=(f,d,c,l,r,u,y)=>(M.push(f,d,c),e.push(l[0],l[1],l[2]),t.push(r,u),i.push(y),M.length/3-1),o=(f,d,c,l,r)=>{const u=k=>[M[k*3]+t[k*2]*.3,M[k*3+1]+t[k*2+1]*.3,M[k*3+2]],y=u(f),x=u(d),m=u(c),p=x[0]-y[0],w=x[1]-y[1],v=x[2]-y[2],g=m[0]-y[0],b=m[1]-y[1],E=m[2]-y[2],T=w*E-v*b,R=v*g-p*E,I=p*b-w*g;T*r[0]+R*r[1]+I*r[2]>=0?a.push(f,c,d,f,l,c):a.push(f,d,c,f,c,l)};{const f=[0,0,1];o(n(0,0,-1,f,0,0,0),n(1,0,-1,f,0,0,0),n(1,1,-1,f,0,0,0),n(0,1,-1,f,0,0,0),f)}{const f=[1,0,0];o(n(0,0,0,f,0,0,1),n(0,0,-1,f,0,0,1),n(0,1,-1,f,0,0,1),n(0,1,0,f,0,0,1),f)}{const f=[-1,0,0];o(n(1,0,0,f,0,0,1),n(1,0,-1,f,0,0,1),n(1,1,-1,f,0,0,1),n(1,1,0,f,0,0,1),f)}{const f=[0,1,0];o(n(0,0,0,f,0,0,1),n(1,0,0,f,0,0,1),n(1,0,-1,f,0,0,1),n(0,0,-1,f,0,0,1),f)}{const f=[0,-1,0];o(n(0,1,0,f,0,0,1),n(1,1,0,f,0,0,1),n(1,1,-1,f,0,0,1),n(0,1,-1,f,0,0,1),f)}const h=(f,d,c,l,r,u,y,x)=>{const m=(w,v,g,b,E)=>n(w,f,b,E,v,g,y);let p;x.includes("t")&&(p=[0,1,0],o(m(0,-u,c,r,p),m(1,u,c,r,p),m(1,u,c,l,p),m(0,-u,c,l,p),p)),p=[0,0,1],o(m(0,-u,d,r,p),m(1,u,d,r,p),m(1,u,c,r,p),m(0,-u,c,r,p),p),x.includes("b")&&(p=[0,-1,0],o(m(0,-u,d,r,p),m(1,u,d,r,p),m(1,u,d,l,p),m(0,-u,d,l,p),p))};h(0,-.1,.025,-.05,.075,.07,2,"tb"),h(1,0,.2,0,.055,.06,3,"b");const s=new de;return s.setAttribute("position",new Vt(M,3)),s.setAttribute("normal",new Vt(e,3)),s.setAttribute("aOff",new Vt(t,2)),s.setAttribute("aPart",new Vt(i,1)),s.setIndex(a),le=s,s}const We=20,Oe=(M,e,t)=>new Ot().setRGB(M,e,t,ue);function Ht(M){return[et(Math.round(M.r*255),0,255),et(Math.round(M.g*255),0,255),et(Math.round(M.b*255),0,255)]}const sn=(M,e,t)=>Ht(Oe(M,e,t)),J=(M,e)=>M[Math.min(M.length-1,Math.floor(e*M.length))];function ye(M){if(!M||typeof M!="string")return null;const e=M.trim().toLowerCase().replace(/\s+/g,"");if(/^#([0-9a-f]{3}|[0-9a-f]{6})$/.test(e)||Ot.NAMES&&e in Ot.NAMES)try{const t=new Ot;return t.setStyle(e,ue),t}catch{return null}return null}const nt={brickRed:[[1,.96,.94],[.92,.86,.82],[1,.9,.86],[.86,.8,.76],[1,1,1]],brickPaint:[[.97,.96,.92],[.92,.88,.8],[.78,.8,.8],[.66,.7,.62],[.93,.85,.72],[.74,.62,.55],[.58,.6,.63]],stone:[[.98,.93,.84],[.93,.88,.78],[.86,.82,.74],[1,.97,.9],[.8,.77,.72],[.94,.88,.82]],concrete:[[.86,.86,.84],[.76,.76,.75],[.66,.66,.66],[.92,.91,.88],[.8,.78,.74]],stucco:[[1,.96,.88],[.97,.9,.78],[.9,.93,.95],[1,.92,.84],[.92,.96,.9],[1,1,.98],[.96,.85,.72],[.98,.86,.8]],victorian:[[.62,.74,.86],[.96,.88,.62],[.72,.84,.72],[.96,.78,.76],[.98,.97,.94],[.78,.78,.8],[.6,.66,.58],[.86,.7,.86],[.95,.83,.62]],white:[[.98,.98,.97],[.93,.93,.91],[.86,.87,.88],[.95,.92,.86]],roof:[[.5,.5,.5],[.38,.38,.39],[.62,.61,.58],[.3,.3,.32],[.88,.88,.86],[.72,.72,.7]],pitched:[[.86,.86,.88],[1,.62,.48],[.62,.62,.66],[.9,.78,.66]],glass:[[.56,.7,.84],[.55,.76,.72],[.46,.48,.52],[.66,.58,.48],[.74,.8,.86],[.5,.62,.74]],sign:[[.62,.1,.08],[.1,.22,.48],[.82,.62,.12],[.08,.36,.2],[.9,.9,.86],[.06,.06,.07],[.42,.12,.34],[.86,.32,.08]],awning:[[.55,.1,.1],[.08,.26,.18],[.12,.18,.36],[.08,.08,.09],[.66,.5,.2],[.8,.78,.72],[.42,.08,.2]]},S=(M,e=1)=>Ht(Oe(M[0]*e,M[1]*e,M[2]*e)),Ii={masonry:[[.93,.9,.8],[.95,.95,.92],[.88,.84,.72],[.93,.9,.8],[.18,.26,.2]],office:[[.3,.24,.17],[.24,.19,.14],[.1,.1,.1],[.72,.73,.75],[.3,.24,.17]],res:[[.95,.95,.92],[.9,.86,.74],[.2,.32,.24],[.18,.24,.38],[.45,.16,.13],[.55,.57,.55]],industrial:[[.32,.4,.35],[.12,.12,.12],[.5,.52,.51]]},zi=(M,e)=>e==="industrial"||e==="garage"?"industrial":M.prewar?"masonry":M.cat==="victorian"||e==="res"?"res":"office",ot=(M,e)=>{let t=(Math.floor(M*4294967296)^Math.imul(e+1,2654435761))>>>0;return t=Math.imul(t^t>>>15,739982445),t=Math.imul(t^t>>>12,695872825),((t^t>>>15)>>>0)/4294967296},Pi={bulkhead:"roof-stair-bulkhead","cooling-tower":"roof-cooling-tower",hvac:"roof-air-handler",overrun:"roof-lift-overrun",hatch:"roof-hatch",tank:"roof-water-tank",antenna:"roof-antenna-mast",skylight:"roof-skylight"},be=S([.6,.61,.6]),Li=pt(Ht({r:.92,g:.9,b:.86})),Ni={put(){},get boxes(){return[]}},Ei=S([.62,.61,.58]),Ti=.05,Ri=[[.8,.8,.82],[.08,.08,.09],[.52,.53,.55],[.5,.07,.06],[.1,.18,.38],[.92,.92,.9],[.24,.26,.29]],At=1,It=2,Et=4,Me=8;function Di(M,e,t){const i=t();return M.curtain?i<.5?"fins":i<.82?"shades":null:M.cat==="office"?M.win===Z.RIBBON?"ribbon":M.win===Z.VERTICAL||M.win===Z.OFFICE_MODERN&&i<.6?"eggcrate":"precast":M.cat==="res"?e>9&&(M.balconies||i<.55)?"balcony":"bands":M.cat==="masonry"?M.pbr===W.STUCCO_A||M.pbr===W.STUCCO_B?"bands":"piers":M.cat==="industrial"?"columns":null}const ne={oldProb:()=>.4,victorianProb:()=>.3,namedRe:/building|hotel|bank|exchange|hall|church|theat|temple|club|lodge|house|cathedral|mission/i};function rn(M,e,t,i,a,n=ne){return Be(M,e,t,i,a,{...ne,...n||{}})}function Be(M,e,t,i,a,n=ne){const o=n.storeProb||{},h=M.t||"yes",s=(M.m||"").toLowerCase(),f=String(M.n||""),d=i(),c=i(),l=i(),r=/^(apartments|residential|house|detached|terrace|dormitory|hostel|semidetached_house)$/.test(h),u=/^(office|commercial|hotel|government|bank|mixed_use|university|public|data_center)$/.test(h),y=/^(industrial|warehouse|service|garage|garages|shed|hangar|storage_tank|manufacture|transportation|train_station)$/.test(h),x=o.anyType&&!/^(garage|garages|shed|roof|carport|parking|industrial|warehouse)$/.test(h)||/^(commercial|retail|mixed_use|yes|hotel|apartments|office)$/.test(h),m={cat:"modern",win:Z.PUNCHED,store:!1,pbr:W.CONCRETE_PANEL,tint:S([.85,.85,.83]),trimPbr:W.STUCCO_B,trimTint:S([.9,.88,.84]),basePbr:-1,baseTint:null,roofPbr:W.ROOF_TAR,roofTint:S(J(nt.roof,i())),bayW:3.2,floorH:3.6,prewar:!1,curtain:!1,glassVariant:0,glassTint:null,sill:!0,lintel:!1,depth:.14,cornice:!1,courses:0,fireEscape:!1,balconies:!1,bays:!1,water:!1},p=a?n.oldProb(a.xb,a.zb):.4,w=n.namedRe.test(f),v=e<95&&!/glass|mirror/.test(s)&&(l<p||w&&e<70&&l<.85);if(M.water)Object.assign(m,{cat:"industrial",win:-1,pbr:W.METAL,tint:S([.8,.8,.8]),floorH:6,sill:!1});else if(/glass|mirror/.test(s)||!v&&(e>=60&&d<.6||e>=28&&u&&d<.35||e>=28&&d<.12))Object.assign(m,{cat:"glass",curtain:!0,win:-1,bayW:1.5,floorH:3.9,glassVariant:Math.floor(c*4),glassTint:S(J(nt.glass,i()))});else if(h==="parking")Object.assign(m,{cat:"garage",win:Z.GARAGE,pbr:W.CONCRETE_ROUGH,tint:S(J(nt.concrete,c)),floorH:3.1,sill:!1,depth:.5});else if(h==="roof"||h==="carport"||h==="bridge"||h==="pavilion"||h==="tent")Object.assign(m,{cat:"shed",win:-1,pbr:W.METAL,tint:S([.82,.82,.8]),sill:!1});else if(y&&!/brick/.test(s)){const T=c<.4;Object.assign(m,{cat:"industrial",win:Z.INDUSTRIAL,pbr:T?W.METAL:c<.75?W.CONCRETE_ROUGH:W.BRICK_RED,tint:S(J(nt.concrete,l)),floorH:4.5,bayW:4})}else if(v||/brick|stone|sandstone|granite|marble|limestone/.test(s))if(m.prewar=!0,m.cornice=e>7,m.courses=e>14?1:0,m.lintel=!0,m.depth=.26,m.floorH=3.7,e<=16.5&&(r||h==="house"||h==="yes"&&t<320)&&d<(a?n.victorianProb(a.xb,a.zb):.3))Object.assign(m,{cat:"victorian",win:Z.VICTORIAN,pbr:W.WOOD_SIDING,tint:S(J(nt.victorian,c)),trimPbr:W.PLAIN,trimTint:S([.96,.95,.92]),bayW:2.3,floorH:3.3,depth:.16,bays:!0,courses:0});else if(/brick/.test(s)||d<.42){const R=i();Object.assign(m,{cat:"masonry",pbr:R<.6?W.BRICK_RED:R<.78?W.BRICK_DARK:W.BRICK_PAINTED,win:y?Z.INDUSTRIAL:J([Z.PUNCHED,Z.PAIR,Z.PUNCHED,Z.SMALL,Z.CLASSIC],c),trimPbr:W.CONCRETE_PANEL,trimTint:S(J(nt.stone,l)),floorH:3.5,bayW:y?4:3}),m.tint=m.pbr===W.BRICK_PAINTED?S(J(nt.brickPaint,i())):S(J(nt.brickRed,i())),m.fireEscape=e>=11&&e<=46&&i()<.75}else d<.78?Object.assign(m,{cat:"masonry",pbr:i()<.55?W.CONCRETE_PANEL:W.GRANITE,tint:S(J(nt.stone,c)),win:J([Z.CLASSIC,Z.PUNCHED,Z.CLASSIC,Z.PAIR],i()),trimPbr:W.CONCRETE_PANEL,trimTint:S(J(nt.stone,l),1.05),basePbr:W.GRANITE,baseTint:S([.55,.52,.5]),courses:e>20?2:1}):Object.assign(m,{cat:"masonry",pbr:i()<.5?W.STUCCO_A:W.STUCCO_B,tint:S(J(nt.stucco,c)),win:J([Z.PAIR,Z.SMALL,Z.PUNCHED],i()),trimTint:S([.96,.95,.92]),floorH:3.3});else if(r||e<60&&d<.3){const T=i()<.7;Object.assign(m,T?{cat:"res",win:Z.MODERN_RES,pbr:i()<.5?W.STUCCO_B:W.CONCRETE_PANEL,tint:S(J(nt.white,c)),floorH:3.1,bayW:3.4,balconies:e>9&&i()<.55,sill:!1,depth:.12}:{cat:"res",win:J([Z.PAIR,Z.SMALL],c),pbr:i()<.5?W.STUCCO_A:W.BRICK_PAINTED,tint:S(J(nt.stucco,l)),floorH:3,bayW:3.2,depth:.16})}else{const T=i();Object.assign(m,{cat:"office",pbr:T<.5?W.CONCRETE_PANEL:T<.8?W.CONCRETE_ROUGH:W.GRANITE,tint:S(J(nt.concrete,c)),win:J([Z.RIBBON,Z.OFFICE_MODERN,Z.VERTICAL,Z.PUNCHED,Z.OFFICE_MODERN],l),floorH:3.8,depth:.14,sill:!1}),m.win===Z.VERTICAL&&(m.depth=.32)}m.store=x&&e>3.6&&!M.mh&&!M.water&&!m.curtain&&m.cat!=="garage"&&m.cat!=="shed"&&m.cat!=="industrial"&&(m.prewar||m.cat==="office"||m.cat==="res"?i()<(m.prewar?o.prewar??.85:o.other??.55):!1),m.curtain&&(m.store=e>20&&i()<(o.curtain??.4)),M.lv>0&&e/M.lv>2.6&&e/M.lv<6&&(m.floorH=e/M.lv);const g=ye(M.c);if(g&&!m.curtain){const T=new Ot().setRGB(m.tint[0]/255,m.tint[1]/255,m.tint[2]/255).lerp(g,.6);m.tint=Ht(T)}const b=ye(M.rc);b?m.roofTint=Ht(b):(m.cat==="res"||m.curtain)&&(m.roofTint=S(J([[.88,.88,.86],[.5,.5,.5],[.66,.66,.64]],i())));const E=.93+i()*.12;return m.tint=m.tint.map(T=>et(Math.round(T*E),0,255)),n.walkupEscapes&&m.cat==="masonry"&&m.prewar&&e>=11&&e<=30&&l<n.walkupEscapes&&(m.fireEscape=!0),m}class Ci{constructor(e,t={}){if(this.region=e,this.style={...ne,...t.style||{}},this.groundAt=t.groundAt||null,this.lowered=t.lowered||null,this.streetAt=t.streetAt||null,this.roadAt=t.roadAt||null,this.offset=t.offset||{x:0,z:0},this.foundation=this.groundAt?1:0,[this.bnx,this.bnz]=t.baseGrid||[2,2],[this.dnx,this.dnz]=t.detailGrid||[4,4],this.lodDist=t.lodDist||700,this.maxWindows=t.maxWindows??7e4,this.detailFloors=t.detailFloors??6,this.nearDetail=t.nearDetail!==!1,this.heights=t.heights||null,this.roofKit=t.roofKit||null,this.kit=(this.style.massing===!0||this.style.kit==="upper")&&t.kit?t.kit:null,this.base=[],this.cells=[],t.grid!==!1)for(let i=0;i<this.bnx*this.bnz+4;i++)this.base.push(new Mt(4096));if(t.grid!==!1)for(let i=0;i<this.dnz;i++)for(let a=0;a<this.dnx;a++)this.cells.push({near:new Mt(2048),far:new Mt(1024),wins:new Se,rel:new Nt(1024),kit:this.kit?new Le:null,cx:e.minX+(a+.5)*(e.maxX-e.minX)/this.dnx,cz:e.minZ+(i+.5)*(e.maxZ-e.minZ)/this.dnz});this.colliders=[],this.count=0,this.skipped=0,this.detailed=0,this.windowCount=0,this.samples=[],this._v2=i=>new Ve(i[0],i[1])}inRegion(e,t){const i=this.region;return e>=i.minX&&e<=i.maxX&&t>=i.minZ&&t<=i.maxZ}baseIndex(e,t){const i=this.region;if(this.inRegion(e,t)){const s=et(Math.floor((e-i.minX)/(i.maxX-i.minX)*this.bnx),0,this.bnx-1);return et(Math.floor((t-i.minZ)/(i.maxZ-i.minZ)*this.bnz),0,this.bnz-1)*this.bnx+s}const a=(i.minX+i.maxX)/2,n=(i.minZ+i.maxZ)/2,o=e-a,h=t-n;return this.bnx*this.bnz+(Math.abs(o)>Math.abs(h)?o>0?0:1:h>0?2:3)}cellIndex(e,t){const i=this.region,a=et(Math.floor((e-i.minX)/(i.maxX-i.minX)*this.dnx),0,this.dnx-1);return et(Math.floor((t-i.minZ)/(i.maxZ-i.minZ)*this.dnz),0,this.dnz-1)*this.dnx+a}cellCentre(e){const t=this.region,i=e%this.dnx,a=Math.floor(e/this.dnx);return[t.minX+(i+.5)*(t.maxX-t.minX)/this.dnx,t.minZ+(a+.5)*(t.maxZ-t.minZ)/this.dnz]}baseFor(e,t){const i=this.region;if(this.inRegion(e,t)){const f=et(Math.floor((e-i.minX)/(i.maxX-i.minX)*this.bnx),0,this.bnx-1),d=et(Math.floor((t-i.minZ)/(i.maxZ-i.minZ)*this.bnz),0,this.bnz-1);return this.base[d*this.bnx+f]}const a=(i.minX+i.maxX)/2,n=(i.minZ+i.maxZ)/2,o=e-a,h=t-n,s=Math.abs(o)>Math.abs(h)?o>0?0:1:h>0?2:3;return this.base[this.bnx*this.bnz+s]}cellFor(e,t){const i=this.region,a=et(Math.floor((e-i.minX)/(i.maxX-i.minX)*this.dnx),0,this.dnx-1),n=et(Math.floor((t-i.minZ)/(i.maxZ-i.minZ)*this.dnz),0,this.dnz-1);return this.cells[n*this.dnx+a]}isStreet(e,t){return this.streetAt?!!this.streetAt(e,t):!0}footprint(e){if(e._lm)return null;const t=ve(e.p);if(!t)return null;let i=Number(e.h);(!isFinite(i)||i<=0)&&(i=10),i=et(i,2.5,600);let a=Number(e.mh)||0;a=et(a,0,i-1);const n=Pt(t)>0?t:t.slice().reverse(),o=(e.hl||[]).map(d=>ve(d)).filter(d=>d&&Math.abs(Pt(d))>2).map(d=>Pt(d)<0?d:d.slice().reverse()),h=Math.abs(Pt(n))-o.reduce((d,c)=>d+Math.abs(Pt(c)),0);if(h<3)return null;const s=Zt(n);a>0&&this.lowered&&this.lowered(s[0],s[1])&&(a=Ti);let f=0;if(this.groundAt){f=1/0;for(let d=0;d<n.length;d++){const c=n[d],l=n[(d+1)%n.length],r=Math.max(1,Math.ceil(Math.hypot(l[0]-c[0],l[1]-c[1])/2.5));for(let u=0;u<r;u++)f=Math.min(f,this.groundAt(c[0]+(l[0]-c[0])*u/r,c[1]+(l[1]-c[1])*u/r))}Number.isFinite(f)||(f=0)}return{outer:n,holes:o,h:i,mh:a,area:h,c:s,base:f}}add(e,t,i=null){if(this.lastDetailed=!1,e._lm)return!1;const a=i||this.footprint(e);if(!a)return this.skipped++,!1;const{outer:n,holes:o,h,mh:s,area:f,c:d,base:c}=a,l=Be(e,h,f,t,{xb:d[0]+this.offset.x,zb:d[1]+this.offset.z},this.style),r=t(),u=this.baseFor(d[0],d[1]),y=this.style.massing===!0,x=y?ge(r*4294967296>>>0^2654435769):null;y&&!l.curtain&&l.cat!=="garage"&&h>5&&/parking|\bdeck\b|\bgarage\b/i.test(String(e.n||""))&&!/^(house|apartments|residential|dormitory)$/.test(e.t||"")&&Object.assign(l,{cat:"garage",win:Z.GARAGE,pbr:W.CONCRETE_ROUGH,tint:S(J(nt.concrete,x())),floorH:3.1,sill:!1,depth:.5,store:!1,prewar:!1,cornice:!1,courses:0,fireEscape:!1,balconies:!1,bays:!1});const m=y&&!e.lod&&s<.5&&h<14&&f<400&&(l.cat==="victorian"||(l.cat==="res"||l.cat==="masonry")&&l.win!==Z.MODERN_RES&&/^(house|detached|terrace|semidetached_house|residential|bungalow)$/.test(e.t||"")),p=Math.max(1,Math.round(h/l.floorH)),w=h/p,v=Math.floor(r*4);let g=(e.r||(m&&h>=4.5&&n.length<=8?n.length===4&&x()<.35?"hipped":"gabled":"")).toLowerCase(),b=0;const E=ke(n),T=Oi(n);if(g&&g!=="flat"){if(/^(pyramidal|cone|dome|onion|round)$/.test(g)){const U=h-s>2.2*Math.sqrt(f);b=Number(e.rh)>0?Number(e.rh):U?(h-s)*.85:et(.45*Math.sqrt(f),1.5,(h-s)*.6),(!Wi(n,d)||o.length)&&(g="",b=0)}else/^(gabled|hipped|half-hipped|gambrel|mansard|saltbox|quadruple_saltbox|side_hipped)$/.test(g)&&E&&!o.length?b=Number(e.rh)>0?Number(e.rh):et(.32*T,1.2,7):g==="skillion"&&!o.length?b=Number(e.rh)>0?Number(e.rh):et(.15*T,.8,3):g="";b=Math.min(b,(h-s)*.9),m&&!e.r&&(b=Math.min(b,h-3,4))}else g="";const R=h-b;let I=n,k=null;if(g&&/^(gabled|half-hipped|gambrel|saltbox|side_hipped)$/.test(g)||g&&/^(hipped|mansard|quadruple_saltbox)$/.test(g)&&n.length!==4){const U=Tt(n),j=-U[1],it=U[0];let at=0;for(const lt of n)at=Math.max(at,Math.abs((lt[0]-d[0])*j+(lt[1]-d[1])*it));at<.5?g="":(I=Bi(n,d,j,it),k=(lt,ht)=>R+b*(1-Math.abs((lt-d[0])*j+(ht-d[1])*it)/at),g="gabled")}else if(g==="skillion"){const U=Tt(n),j=-U[1],it=U[0];let at=1/0,lt=-1/0;for(const ht of n){const rt=(ht[0]-d[0])*j+(ht[1]-d[1])*it;at=Math.min(at,rt),lt=Math.max(lt,rt)}lt-at<.5?g="":k=(ht,rt)=>R+b*(((ht-d[0])*j+(rt-d[1])*it-at)/(lt-at))}g||(b=0);const A=g?R:h,z=y&&!e.lod&&!g&&s<.5,P=!g&&h-s>7&&f>60&&e.t!=="roof"&&l.cat!=="shed"?(y?l.curtain&&h>=60?et(h*.035,3,9):et(.9+h*.006,1,2.2):et(.6+h*.004,.7,1.6))*(e.lod?.8:1):0,N=!e.lod&&this.inRegion(d[0],d[1])?this.cellFor(d[0],d[1]):null;let L=!1;const C={est:0},D=y&&N&&s<.5,F=D&&l.cat==="garage"&&!g&&p>=2,_=D&&!g?Di(l,h,x):null;if(N&&!l.curtain&&l.win>=0&&!g&&!F){let U=0;const j=yt[l.win].length;for(let it=0;it<n.length;it++){const at=n[it],lt=n[(it+1)%n.length],ht=Math.hypot(lt[0]-at[0],lt[1]-at[1]),rt=ht>=2.5?zt(at,lt,!0):null;rt&&this.isStreet(rt.mx+rt.ox*4.5,rt.mz+rt.oz*4.5)&&(U+=Math.max(1,Math.round(ht/l.bayW))*j*Math.max(1,Math.min(this.detailFloors,Math.round(A/w))-Math.ceil(s/w)))}L=U<=2600&&this.windowCount+U<=this.maxWindows,L&&(this.windowCount+=U,C.est=U)}const V={B:u.n,near:N?N.near.n:0,far:N?N.far.n:0,wins:N?N.wins.n:0,rel:N?N.rel.n:0},$={b:e,st:l,h,mh:s,fh:w,floors:p,u0:v,seed:r,base:c,rnd:t,rm:x,flatTop:A,wallTop:R,parapet:P,B:u,cell:N,detailed:L,outer:n,holes:o,area:f,c:d};$.kit=this.kit&&L&&!g?this.kitFor($):null;const X=[],O=s>0?s:-this.foundation,G=et(.35+h*.008,.4,1.1),Q=!e.lod&&!l.curtain&&l.cornice&&!g?c+A-.25-G*.9:-1e4,B=c+yt[Z.STOREFRONT][0][3]*w+.14;let K=z&&l.curtain&&h>20&&f>250&&E&&n.length<=12?et(w*1.3,4.5,6.5):0;const tt=K?Jt(n,1.8):null;tt||(K=0);const st=z&&l.curtain&&h>=30&&P>0?w*1.1:0,ct=y&&!e.lod?this.heights:null;F&&($.deckD=et(T/2-1,1.2,8),$.deckRing=Jt(n,$.deckD));const gt=(U,j)=>{let it=0;for(let rt=0;rt<U.length;rt++)it+=Math.hypot(U[(rt+1)%U.length][0]-U[rt][0],U[(rt+1)%U.length][1]-U[rt][1]);const at=(qe[l.curtain?W.PLAIN:l.pbr]||{}).size||2,lt=it>at?Math.max(1,Math.round(it/at))*at/it:1;let ht=0;for(let rt=0;rt<U.length;rt++){const Dt=U[rt],Ct=U[(rt+1)%U.length],Y=zt(Dt,Ct,j);if(!Y)continue;Y.wall={u0:j?ht:-ht,sg:j?1:-1,k:lt,ax:Y.ax,az:Y.az,dx:Y.dx,dz:Y.dz,L:Y.L,gy:this.groundAt,ao:Q},ht+=Y.L;const xt=k&&j?k(Dt[0],Dt[1]):A,wt=k&&j?k(Ct[0],Ct[1]):A,Ft=j&&!e.lod&&Y.L>3&&this.isStreet(Y.mx+Y.ox*4.5,Y.mz+Y.oz*4.5),Kt={f:Y,street:Ft,ya:xt,yb:wt,isOuter:j,y0:O};if(j&&X.push(Kt),j&&u.occ&&u.occ.push(Dt[0],Dt[1],Ct[0],Ct[1],c+O,c+Math.min(xt,wt)),ct){if(j&&!Ft&&s<.5){let ut=1/0;for(const pe of[.2,.5,.8])ut=Math.min(ut,ct.exactTop(Y.ax+Y.dx*Y.L*pe+Y.ox*.6,Y.az+Y.dz*Y.L*pe+Y.oz*.6)-c);if(ut>=Math.max(xt,wt)+P-.05){Kt.hidden=!0;continue}ut>O+1&&(Kt.y0=ut)}Y.wall.sk=this.skyAt(Y,ct)}const St=Kt.y0,jt=l.store&&Ft&&s<.5?Z.STOREFRONT:-1;Y.wallLo=jt>=0?{...Y.wall,ao:B}:Y.wall;const me=Y.L>=.6*l.bayW?Math.max(1,Math.round(Y.L/l.bayW)):Y.L/l.bayW,mt=Y.L/me,_t={gl:this.groundAt&&j&&s<.5&&!e.lod?ut=>this.groundAt(Y.ax+Y.dx*ut,Y.az+Y.dz*ut)-c:null,split:jt>=0?w:null,pInfo:[-1,-1,r,H(l.pbr,q.WALLONLY)],pTint:l.tint};if(l.curtain){_t.pInfo=[-1,-1,r,H(W.GRANITE,q.PLAIN)],_t.pTint=S([.5,.49,.48]);const ut=j&&st?A-st:1/0;this.wallPieces(u,Y,Math.max(St,j&&K?K:O),Math.min(ut,xt+(j?P:0)),Math.min(ut,wt+(j?P:0)),v,mt,w,[l.glassVariant,-1,r,H(W.PLAIN,q.CURTAIN)],l.glassTint,_t),ut<1/0&&this.shellWall(u,Y,ut,A+P,A+P,v,mt,w,[l.glassVariant,1,r,H(W.PLAIN,q.CURTAIN)],l.glassTint);continue}const Xt=[l.win,jt,r,H(l.pbr,l.win>=0?q.WALL:q.PLAIN)];F&&j&&Y.L>=4?(this.shellWall(N.far,Y,St,xt,wt,v,mt,w,Xt,l.tint),this.nearDetail&&this.deck($,Y,St,rt),P>0&&this.shellWall(u,Y,A,A+P,A+P,v,mt,w,[-1,-1,r,H(l.pbr,q.WALLONLY)],l.tint)):L&&Y.L>=2.5&&Ft?(this.shellWall(N.far,Y,O,xt,wt,v,mt,w,Xt,l.tint),this.nearDetail&&this.detailWall($,Y,O,A,me,mt,jt),j&&P>0&&this.shellWall(u,Y,A,A+P,A+P,v,mt,w,[-1,-1,r,H(l.pbr,q.WALLONLY)],l.tint)):y&&Ft?(this.wallPieces(u,Y,St,xt,wt,v,mt,w,Xt,l.tint,_t),j&&P>0&&this.shellWall(u,Y,A,A+P,A+P,v,mt,w,[-1,-1,r,H(l.pbr,q.WALLONLY)],l.tint)):this.wallPieces(u,Y,y?St:O,xt+(j?P:0),wt+(j?P:0),v,mt,w,Xt,l.tint,_t)}};gt(I,!0);for(const U of o)gt(U,!1);const dt=[-1,-1,r,H(l.trimPbr,q.PLAIN)],ae=[-1,-1,r,H(l.roofPbr,q.PLAIN)],kt=$.kit,oe=this.kit&&this.kit.pieces,Ut=kt?this.kitTee($,(U,j,it)=>j<.3?this.kitRun($,"string-course",U,j/.26,it/.09):this.kitRun($,"cornice-modern",U,j/.35,it/.62)):u;if(P>0?this.parapet(u,n,A,P,[-1,-1,r,H(l.pbr,q.WALLONLY)],l.tint,dt,l.trimTint,!e.lod,y,kt&&!e.lod?this.kitTee($,(U,j)=>this.kitRun($,"parapet-coping",U-.1*j/.16,j/.16,1)):u):!g&&!e.lod&&l.cat!=="shed"&&h>4&&this.ledge(Ut,n,A-.35,.35,.18,dt,l.trimTint),!e.lod&&!l.curtain){if(l.cornice&&!g){const U=et(.35+h*.008,.4,1.1),j=kt?l.prewar?ot(r,6)<.5?"cornice-bracketed":"cornice-classic":"cornice-modern":null;this.cornice(kt?this.kitTee($,(it,at)=>{const lt=at/oe[j].meta.P;return this.kitRun($,j,it,lt,lt,lt)}):u,n,A-.25-U*.9,U,U*.9,dt,l.trimTint)}if(l.courses>0&&p>=3){const U=l.courses>=2?Math.max(3,Math.round(p/4)):p>6?Math.round(p/2):99;for(let j=1;j<p-1;j++){if(j!==1&&j%U!==0)continue;const it=j*w-.08;it<s+1||this.ledge(Ut,n,it,.26,.09,dt,l.trimTint)}}}z&&this.massing($,u,X,O,K,tt,dt),_&&this.nearDetail&&this.relief($,N.rel,X,_,K),m&&this.house($,u,D&&this.nearDetail?N.rel:null,X,g,R,b,k);const $t=D&&!!(_||F||m||z);if($t&&(N.keep=!0),!g)this.flatPolygon(u,n,o,A,ae,l.roofTint,!0);else if(g==="gabled"||g==="skillion"){const U=e.lod?0:.35,j=U?bt(I,U):I,it=g==="gabled"?qi(j,d,Tt(n)):[j];for(const at of it)this.heightPolygon(u,at,k,[-1,-1,r,H(W.ROOF_SLATE,q.PLAIN)],S(J(nt.pitched,t())));U&&this.eaves(u,I,j,at=>k(at[0],at[1]),r,l)}else if(/^(hipped|mansard|quadruple_saltbox)$/.test(g)&&n.length===4)this.hipRoof(u,n,R,b,[-1,-1,r,H(W.ROOF_SLATE,q.PLAIN)],S(J(nt.pitched,t())),e.lod?0:.35,r,l);else{const U=g==="dome"||g==="round"||g==="onion"?[[1,0],[.92,.38],[.71,.71],[.38,.92],[0,1]]:[[1,0],[0,1]],j=g==="pyramidal"&&h>60;this.taperRoof(u,n,d,R,b,U,j?[-1,-1,r,H(l.pbr,q.PLAIN)]:[-1,-1,r,H(W.ROOF_SLATE,q.PLAIN)],j?l.tint:S(J(nt.pitched,t())))}if(s>0&&this.flatPolygon(u,n,o,s,[-1,-1,r,H(W.CONCRETE_ROUGH,q.PLAIN)],Ei,!1),!e.lod){!g&&h>6&&f>60&&e.t!=="roof"&&l.cat!=="shed"&&this.rooftop($,u,n,o,A,f,h,t,r,l);for(const U of X){const j=this.groundAt?it=>this.groundAt(U.f.ax+U.f.dx*it,U.f.az+U.f.dz*it)-c:()=>0;U.street&&l.store&&!K&&s<.5&&p>=1&&U.f.L>=4&&this.storefront(this.style.storeDressing===!1?this._nullSink||(this._nullSink=new vt):$.kit?N:u,U.f,l,w,t,r,v,j,this.style.storeDressing===!1?null:$.kit),l.bays&&U.street&&U.f.L>=4.5&&U.f.L<=16&&p>=2&&t()<.85&&this.bayWindow(u,U.f,l,w,p,A,r,j,$.kit)}if(this.nearDetail&&L&&l.fireEscape&&p>=3){const U=X.filter(j=>j.street&&j.f.L>=3*l.bayW);U.length&&this.fireEscape(N.near,J(U,t()).f,l,w,p,A,t,c,$.kit)}if(this.nearDetail&&L&&l.balconies&&p>=3&&_!=="balcony")for(const U of X)U.street&&U.f.L>=6&&this.balconies(N.near,U.f,l,w,p,A,t,r,$.kit)}return c&&(u.lift(V.B,c),N&&(N.near.lift(V.near,c),N.far.lift(V.far,c),N.wins.lift(V.wins,c),N.rel.lift(V.rel,c))),L&&(this.detailed++,this.windowCount+=N.wins.n-V.wins-C.est),this.colliders.push([n,o,s,h,c]),!e.lod&&this.samples.length<6e3&&this.samples.push({x:+d[0].toFixed(1),z:+d[1].toFixed(1),y:+c.toFixed(1),h,cat:l.cat,pbr:l.pbr,win:l.win,detailed:L,fire:!!(L&&l.fireEscape),store:l.store,n:e.n||"",ft:_||""}),this.count++,this.lastDetailed=L||$t,!0}shellWall(e,t,i,a,n,o,h,s,f,d,c=t.wall){const l=t.L/h,r=(w,v)=>[t.ax+t.dx*w,v,t.az+t.dz*w],u=[t.ox,0,t.oz];e.wall=c||null;const y=e.v(...r(0,i),...u,o+t.uDir0*l,i/s,f,d),x=e.v(...r(t.L,i),...u,o+t.uDir1*l,i/s,f,d),m=e.v(...r(t.L,n),...u,o+t.uDir1*l,n/s,f,d),p=e.v(...r(0,a),...u,o+t.uDir0*l,a/s,f,d);e.wall=null,e.quad(y,x,m,p)}wallPieces(e,t,i,a,n,o,h,s,f,d,c){const l=t.L;let r=null;if(c.gl&&i<0){const m=Math.max(1,Math.ceil(l/5));let p=!1;r=[];for(let w=0;w<m;w++){const v=l*w/m,g=l*(w+1)/m,b=Math.max(c.gl(v),c.gl(g),c.gl((v+g)/2));r.push([v,g,b>.12?b+.4:0]),b>.12&&(p=!0)}p||(r=null)}if(!r&&c.split==null){this.shellWall(e,t,i,a,n,o,h,s,f,d);return}r||(r=[[0,l,0]]);const u=[t.ox,0,t.oz],y=m=>o+(t.uDir0*(l-m)+t.uDir1*m)/h,x=(m,p,w,v,g,b,E,T)=>{if(Math.min(v,g)-w<.02)return;e.wall=T||null;const R=(P,N)=>[t.ax+t.dx*P,N,t.az+t.dz*P],I=e.v(...R(m,w),...u,y(m),w/s,b,E),k=e.v(...R(p,w),...u,y(p),w/s,b,E),A=e.v(...R(p,g),...u,y(p),g/s,b,E),z=e.v(...R(m,v),...u,y(m),v/s,b,E);e.wall=null,e.quad(I,k,A,z)};for(const[m,p,w]of r){const v=a+(n-a)*m/l,g=a+(n-a)*p/l;let b=i;if(w>i+.05){const T=Math.min(w,v,g);x(m,p,i,T,T,c.pInfo,c.pTint,t.wallLo||t.wall),b=T}const E=c.split;E!=null&&E>b+.05&&E<Math.min(v,g)-.05?(x(m,p,b,E,E,f,d,t.wallLo||t.wall),x(m,p,E,v,g,f,d,t.wall)):x(m,p,b,v,g,f,d,E!=null&&b<E&&t.wallLo||t.wall)}}detailWall(e,t,i,a,n,o,h){const{st:s,fh:f,floors:d,mh:c,u0:l,seed:r,base:u,cell:y}=e,x=y.near,m=y.wins,p=t.L,w=s.win,v=yt[w],g=v[0][0]<=.001&&v[0][1]>=.999,b=v[0][2]<=.001&&v[0][3]>=.999,E=this.groundAt?O=>this.groundAt(t.ax+t.dx*O,t.az+t.dz*O)-u:()=>0,T=[],R=Math.max(0,Math.ceil((c-.01)/f)),I=Math.min(d,Math.floor((a+.01)/f),this.detailFloors)-1,k=Math.min(a,(I+1)*f),A=H(s.trimPbr,q.WALLONLY),z=O=>O?0:(s.sill?2:0)|(s.lintel?1:0),P=e.kit,N=Math.round(n),L=(O,G,Q,B,K,tt,st,ct=.25)=>{if(G-O<.3||B-Q<.3||Math.max(E(O),E(G),E((O+G)/2))+ct>Q)return!1;T.push([O,G,Q,B]),P&&P.win&&K===w&&this.kitWin(e,t,O,G,Q,B,o)&&(st|=4);const dt=l+(t.uDir0*(p-O)+t.uDir1*O)/o,ae=l+(t.uDir0*(p-G)+t.uDir1*G)/o,kt=t.uDir1?O:G,oe=Math.min(dt,ae),Ut=t.uDir1?t.dx:-t.dx,$t=t.uDir1?t.dz:-t.dz;return m.add(t.ax+t.dx*kt,Q,t.az+t.dz*kt,tt,Ut,$t,G-O,B-Q,oe,Q/f,(G-O)/o,(B-Q)/f,K,st,r,A,s.trimTint),!0};for(let O=R;O<=I;O++){const G=O*f,Q=O===0&&h>=0;if(O===0&&P&&(P.bays||P.doors&&!Q)&&(Q||!b&&!g)){const B=yt[Z.STOREFRONT][0];for(let K=0;K<N;K++)if(!this.kitBay(e,t,K,o,N,L,E))if(Q)L(K*o+B[0]*o+.12,K*o+B[1]*o-.12,B[2]*f,B[3]*f,Z.STOREFRONT,.32,0);else for(const tt of v)L(K*o+tt[0]*o,K*o+tt[1]*o,tt[2]*f,tt[3]*f,w,s.depth,z(!1));continue}if(Q){const B=yt[Z.STOREFRONT][0];for(let K=0;K<Math.round(n);K++)L(K*o+B[0]*o+.12,K*o+B[1]*o-.12,G+B[2]*f,G+B[3]*f,Z.STOREFRONT,.32,0);continue}if(b){if(O!==Math.max(R,h>=0?1:0))continue;const B=G+.4,K=(I+1)*f-.15;for(let tt=0;tt<Math.round(n);tt++)L(tt*o+v[0][0]*o,tt*o+v[0][1]*o,B,K,w,s.depth,2);continue}for(const B of v){if(g){L(.25,p-.25,G+B[2]*f,G+B[3]*f,w,s.depth,z(!1)&2);continue}for(let K=0;K<Math.round(n);K++)L(K*o+B[0]*o,K*o+B[1]*o,G+B[2]*f,G+B[3]*f,w,s.depth,z(!1))}}P&&this.kitTrim(e,t,v,o,h>=0,E);const C=[P?w:-1,-1,r,H(s.pbr,q.WALLONLY)],D=s.store&&h>=0&&s.basePbr>=0?[-1,-1,r,H(s.basePbr,q.WALLONLY)]:null,F=[t.ox,0,t.oz],_=(O,G)=>[t.ax+t.dx*O,G,t.az+t.dz*O],V=O=>l+(t.uDir0*(p-O)+t.uDir1*O)/o,$=(O,G,Q,B)=>[[V(O),Q/f],[V(G),Q/f],[V(G),B/f],[V(O),B/f]];a>k+.05&&this.shellWall(x,t,k,a,a,l,o,f,[w,-1,r,H(s.pbr,q.WALL)],s.tint);const X=t.wallLo||t.wall;_i(p,i,k,T,(O,G,Q,B)=>{if(x.wall=Q<f-.01?X:t.wall,D&&Q<f-.01){const K=Math.min(B,f);x.q([_(O,Q),_(G,Q),_(G,K),_(O,K)],F,D,s.baseTint),x.wall=t.wall,B>K+.01&&x.q([_(O,K),_(G,K),_(G,B),_(O,B)],F,C,s.tint,$(O,G,K,B))}else x.q([_(O,Q),_(G,Q),_(G,B),_(O,B)],F,C,s.tint,$(O,G,Q,B));x.wall=null})}kitFor(e){const{b:t,st:i,seed:a,outer:n,h:o,cell:h}=e,s=mi(i,t.t||""),f=s==="office"&&this.style.entrances&&i.prewar&&o<=30?"res":s;let d=null;if(f!=="shop")for(let c=0;c<n.length;c++){const l=zt(n[c],n[(c+1)%n.length],!0);l&&l.L>3&&this.isStreet(l.mx+l.ox*4.5,l.mz+l.oz*4.5)&&(!d||l.L>d.L)&&(d=l)}return{plan:h.kit||Ni,cell:h,use:f,win:pi(i),tall:o>=30,base:e.base,door:d&&{ax:d.ax,az:d.az},tA:pt(i.trimTint),tC:pt(i.tint),tB:pt(S(J(Ii[zi(i,f)],ot(a,3)))),brick:i.pbr===W.BRICK_RED||i.pbr===W.BRICK_DARK,shutters:(i.prewar||f==="res")&&ot(a,4)<.35,bays:this.style.massing===!0,doors:this.style.entrances===!0}}kput(e,t,i,a,n,o,h,s,f,d,c,l,r=e.tB,u=1,y=1,x=e.tC){e.plan.put(this.kit.index[t],i.ax+i.dx*a+i.ox*o,n+e.base,i.az+i.dz*a+i.oz*o,i.ox,i.oz,h,s,f,d,c,l[0],l[1],e.tA,r,x,u,y)}kitRun(e,t,i,a,n,o=1){const h=e.kit,s=e.outer,f=s.length,d=new Array(f).fill(null),c=this.kit.pieces[`${t}-corner`]?`${t}-corner`:null,l=s.map((r,u)=>{const y=s[(u+f-1)%f],x=s[(u+1)%f],m=r[0]-y[0],p=r[1]-y[1],w=x[0]-r[0],v=x[1]-r[1],g=Math.hypot(m,p)*Math.hypot(w,v),b=g>1e-4?(m*w+p*v)/g:NaN;return b>.995?0:Math.abs(b)<.05?Math.sign(m*v-p*w):NaN});for(let r=0;r<f;r++){const u=(r+1)%f,y=zt(s[r],s[u],!0);if(!y||Number.isNaN(l[r])||Number.isNaN(l[u]))continue;const x=0,m=y.L,p=Math.max(1,Math.round((m-x)/o)),w=(m-x)/p;if(m-x<.6)continue;const v=d[r]=[y.mx,y.mz];for(let g=0;g<p;g++)this.kput(h,t,y,m-g*w,i,0,0,0,n,a,.5,v,h.tB,w,n);c&&l[r]===1&&this.kput(h,c,y,0,i,0,0,0,n,a,.5,v,h.tB,n,n)}return d}kitSink(e,t,i){const a=e.cell.rel,n=e.cell.far;return a.kh=t,i?{q:(...o)=>{a.q(...o),n.q(...o)},poly:(...o)=>{a.poly(...o),n.poly(...o)}}:a}kitTee(e,t){const i=e.cell.rel,a=e.cell.far;let n=[];return{q:(...o)=>{i.q(...o),a.q(...o)},poly:(...o)=>{i.poly(...o),a.poly(...o)},kit:(...o)=>{n=t(...o)},at:o=>{i.kh=n[o]||null},done:()=>{i.kh=null}}}kitBay(e,t,i,a,n,o,h){const s=e.kit,{pieces:f}=this.kit,d=e.seed,c=i*a,l=c+a/2,r=s.door&&t.ax===s.door.ax&&t.az===s.door.az&&i===Math.min(n-1,Math.floor(ot(d,5)*n));if(!s.bays&&!r)return!1;const u=vi(s.use,r,ot(d,100+i+Math.floor(Math.abs(t.ax*7+t.az*13))),s.tall);if(!u.length)return!1;const y=Math.max(0,h(c),h(c+a),h(l));if(y>.3)return!1;for(const x of u){const m=f[x].meta,p=i===0?0:c-.15,w=i===n-1?t.L:c+a+.15,v=/^win-/.test(x),g=gi(m,m.H,v?a-.02:m.Wr?w-p:a+.6,e.fh-y-(v?.8:0));if(!g)continue;const{W:b,H:E}=g,T=m.Wr&&!v?(p+w)/2+b/2:l+b/2,R=m.Wr&&!v&&i&1?1.3:1,I=(L,C)=>[t.ax+t.dx*L+t.ox*C,t.az+t.dz*L+t.oz*C];let k=null;if(m.steps){const[L]=Qt(m,.3,0,b,E),[C]=Qt(m,m.W-.3,0,b,E),D=m.steps.out+.05,F=[I(T-C,0),I(T-L,0),I(T-C,D),I(T-L,D)],_=()=>[e.base+y-.2,e.base+y+m.steps.rise];if(this.roadAt&&(this.roadAt(...F[2])||this.roadAt(...F[3])))continue;const[V,$]=_();Math.min(Math.abs(t.dx),Math.abs(t.dz))<=.26?k=[[Math.min(...F.map(X=>X[0])),V,Math.max(...F.map(X=>X[0])),$,Math.min(...F.map(X=>X[1])),Math.max(...F.map(X=>X[1]))]]:(k=[],se(F[2],F[3],[t.ox,t.oz],_,k),se(F[0],F[2],[-t.dx,-t.dz],_,k),se(F[1],F[3],[t.dx,t.dz],_,k))}let A=I(l,0),z=-(.01+.98*ot(d,200+i));const P=m.opening||v&&[0,0,m.W,m.H];if(P){const[L,C]=Qt(m,P[0],P[1],b,E),[D,F]=Qt(m,P[2],P[3],b,E);if(!o(T-D,T-L,y+C,y+F,Z.STOREFRONT,.32,f[x].pane?4:8,-1/0))continue;A=I(t.uDir1?T-D:T-L,0),z=-z,r&&(s.door.s=T-b/2,s.door.w=b,s.door.anchor=A)}k&&s.plan.boxes.push(...k);const N=s.use==="shop"||/bay|shutter/.test(x)?pt(S(J(nt.awning,ot(d,400+i)),.8)):s.tB;return this.kput(s,x,t,T,y,0,b-m.W,E-m.H,1,1,z,A,N,1,R),!0}return!1}kitWin(e,t,i,a,n,o,h){const s=e.kit,{pieces:f}=this.kit,d=f[s.win].meta,c=a-i,l=o-n,r=d.kind==="run"?Math.max(1,Math.round(c/d.W)):Math.ceil(c/(d.Wr[1]*1.05)),u=c/r;if(u<.9*d.Wr[0]||l<.9*d.Hr[0]||l>1.15*d.Hr[1])return!1;const y=[t.ax+t.dx*(t.uDir1?i:a),t.az+t.dz*(t.uDir1?i:a)],x=Math.floor(i*13+n*7+Math.abs(t.ax*3+t.az*5)),m=e.st.depth/d.reveal;for(let g=0;g<r;g++)this.kput(s,s.win,t,a-g*u,n,0,u-d.W,l-d.H,m,1,.01+.98*ot(e.seed,x+g),y);if(n<e.fh||r>1||!s.bays)return!0;const p=ot(e.seed,x+50),w=Math.floor((i+a)/2/h),v=f.shutters.meta;return s.shutters&&c>=v.Wr[0]&&c<=v.Wr[1]&&l>=v.Hr[0]&&l<=v.Hr[1]&&i-w*h>=.55&&(w+1)*h-a>=.55?this.kput(s,"shutters",t,a,n,0,c-v.W,l-v.H,1,1,-.5,y):p<.06&&(e.st.prewar||s.use==="res")?this.kput(s,"window-ac",t,(i+a)/2,n,0,0,0,1,1,-.5,y):p>.95&&s.use==="res"&&c>=f["flower-box"].meta.Wr[0]&&this.kput(s,"flower-box",t,a,n,0,c-f["flower-box"].meta.W,0,1,1,-.5,y),!0}kitTrim(e,t,i,a,n,o){const h=e.kit,{st:s,seed:f,fh:d,flatTop:c,outer:l}=e,r=Math.min(c,this.detailFloors*d),u=Math.floor(Math.abs(t.ax*7+t.az*13)),y=[t.ax,t.az],x=l.findIndex(b=>b[0]===t.ax&&b[1]===t.az),m=l[(x+l.length-1)%l.length],p=Math.hypot(t.ax-m[0],t.az-m[1]),w=this.kit.pieces.quoins.meta;if(s.prewar&&/^(masonry|res|office)$/.test(s.cat)&&x>=0&&p>2&&((t.ax-m[0])*t.ox+(t.az-m[1])*t.oz)/p>.95&&d>=w.Hr[0]&&d<=w.Hr[1]&&o(0)<.3)for(let b=0;b+d<=r+.01;b+=d)this.kput(h,"quoins",t,0,b,0,0,d-w.H,1,1,-.5,y);const v=Math.min(...i.map(b=>Math.min(b[0],1-b[1])))*a;if(!n&&v>=.3&&r>5&&ot(f,400+u)<.6){const b=t.L-v/2,E=Math.max(0,o(b)),T=Math.max(1,Math.round(r-.6-E)),R=[t.ax+t.dx*b,t.az+t.dz*b];for(let I=0;I<T;I++)this.kput(h,"downpipe",t,b,E+I*((r-.6-E)/T),0,0,0,1,(r-.6-E)/T,-.5,R);this.kput(h,"downpipe-hopper",t,b,r-.6,0,0,0,1,1,-.5,R),this.kput(h,"downpipe-shoe",t,b,E,0,0,0,1,1,-.5,R)}const g=h.door;if(g&&g.s!==void 0&&g.ax===t.ax&&g.az===t.az&&g.lampY===void 0){g.lampY=Math.min(2.6,d-.8);const b=Math.floor(g.s/a);for(const E of[g.s-g.w/2-.25,g.s+g.w/2+.25])E>b*a+.1&&E<(b+1)*a-.1&&this.kput(h,"wall-lamp",t,E,o(E)+g.lampY,0,0,0,1,1,-.5,g.anchor)}}massing(e,t,i,a,n,o,h){const{st:s,h:f,fh:d,floors:c,seed:l,outer:r,parapet:u,flatTop:y,u0:x,base:m}=e,p=ge(l*4294967296>>>0),w=[-1,-1,l,H(W.PLAIN,q.PLAIN)],v=[-1,-1,l,H(W.GRANITE,q.PLAIN)],g=[1,-1,l,H(W.PLAIN,q.CURTAIN)],b=r.length,E=e.cell&&this.nearDetail?e.cell.rel:null;if(n){const D=S(J(nt.stone,p()),.8),F=S([.42,.46,.5]),_=S([.78,.77,.75]);for(let V=0;V<b;V++){const $=r[V],X=r[(V+1)%b],O=o[V],G=o[(V+1)%b],Q=zt(O,G,!0);Q&&this.shellWall(t,Q,a,n,n,x,1.5,d,g,F,null),t.q([[$[0],n,$[1]],[X[0],n,X[1]],[G[0],n,G[1]],[O[0],n,O[1]]],[0,-1,0],w,_);const B=zt($,X,!0);if(!B)continue;const K=Math.max(1,Math.round(B.L/10));for(let tt=0;tt<K;tt++){const st=tt===0?.45:tt*B.L/K;this.box(t,B.ax+B.dx*st-B.ox*.45,B.az+B.dz*st-B.oz*.45,a,.9,.9,n-a,Math.atan2(B.dz,B.dx),v,D,!1)}}}if(f>=40&&(s.curtain||s.cat==="office"||s.cat==="res")){const D=et(.5+f*.004,.7,1.4),F=y+u+.25,_=p()<.5,V=s.curtain?_?v:w:h,$=s.curtain?_?S(J(nt.stone,p()),.85):S([.22,.23,.25]):s.trimTint;for(let X=0;X<b;X++){const O=r[(X+b-1)%b],G=r[X],Q=r[(X+1)%b],B=G[0]-O[0],K=G[1]-O[1],tt=Q[0]-G[0],st=Q[1]-G[1],ct=Math.hypot(B,K),gt=Math.hypot(tt,st);if(ct<6||gt<6||B*st-K*tt<=0||Math.abs((B*tt+K*st)/(ct*gt))>.6)continue;const dt=D/2-.15;this.box(t,G[0]-(K/ct+st/gt)*dt,G[1]+(B/ct+tt/gt)*dt,a,D,D,F-a,Math.atan2(st,tt),V,$,!1)}}if(E&&f>=30&&!n&&b<=12&&this.ledge(E,r,s.curtain?Math.min(d*1.3,6):Math.min(d*2,9)-.35,.7,s.curtain?.6:.4,s.curtain?w:h,s.curtain?S([.22,.23,.25]):s.trimTint),s.curtain)return;if(s.cat!=="victorian"&&f>5&&E){const D=E,F=bt(r,.07),_=s.store?.22:.5,V=s.basePbr>=0?[-1,-1,l,H(s.basePbr,q.PLAIN)]:v,$=s.baseTint||S([.52,.5,.48]),X=e.kit&&this.kitRun(e,"water-table",a,(_-a)/.52,1);for(let O=0;O<b;O++){const G=F[O],Q=F[(O+1)%b],B=Math.hypot(Q[0]-G[0],Q[1]-G[1]);X&&(D.kh=X[O]),B>.3&&D.q([[G[0],a,G[1]],[Q[0],a,Q[1]],[Q[0],_,Q[1]],[G[0],_,G[1]]],[(Q[1]-G[1])/B,0,-(Q[0]-G[0])/B],V,$)}D.kh=null}if(!E||c<2||!/^(office|masonry|res|modern)$/.test(s.cat)||s.store&&c<3)return;let T=null;for(const D of i)D.street&&!D.hidden&&D.f.L>=7&&(!T||D.f.L>T.f.L)&&(T=D);if(!T||s.store&&e.kit)return;const R=e.kit&&e.kit.door&&e.kit.door.anchor&&T.f.ax===e.kit.door.ax&&T.f.az===e.kit.door.az?e.kit.door:null,I=T.f,k=s.cat==="res"||s.store?1.8:2.6,A=Math.min(d*.8,3),z=R?R.s:s.store?p()<.5?1.5:I.L-1.5:k/2+.6+(I.L-k-1.2)*p(),P=D=>this.groundAt?this.groundAt(I.ax+I.dx*D,I.az+I.dz*D)-m:0,N=Math.max(P(z-k/2),P(z+k/2),0);if(N>.3)return;const L=(D,F,_)=>[I.ax+I.dx*D+I.ox*_,F,I.az+I.dz*D+I.oz*_];if(E.kh=R?R.anchor:null,E.q([L(z-k/2,N,.06),L(z+k/2,N,.06),L(z+k/2,N+A,.06),L(z-k/2,N+A,.06)],[I.ox,0,I.oz],g,S([.34,.37,.4]),(D,F)=>[F===1||F===2?2:0,F>=2?.97:.03]),s.store){const D=Math.atan2(I.dz,I.dx),F=s.trimTint,_=$=>L($,0,.15);for(const $ of[z-k/2-.25,z+k/2+.25]){const X=_($);this.box(E,X[0],X[2],N,.5,.3,A+.5,D,h,F)}const V=_(z);this.box(E,V[0],V[2],N+A,k+1,.3,.5,D,h,F);return}const C=L(z,0,.75);this.box(E,C[0],C[2],N+A+.12,k+1.2,1.5,.28,Math.atan2(I.dz,I.dx),w,S([.2,.2,.21])),E.kh=null}skyAt(e,t){const i=[];for(const a of[Math.min(.3,e.L/2),Math.max(e.L-.3,e.L/2)]){const n=e.ax+e.dx*a+e.ox*.3,o=e.az+e.dz*a+e.oz*.3,h=this.groundAt?this.groundAt(n,o):0;let s=0,f=0,d=0,c=0;for(const l of[0,.6,-.6,1.2,-1.2]){const r=Math.cos(l),u=r,y=Math.sin(l),x=e.ox*u-e.oz*y,m=e.ox*y+e.oz*u;let p=0,w=0,v=0;for(let g=3;g<=60;g+=3){const b=t.top(n+x*g,o+m*g)-h;b>p*g&&(p=b/g,w=b,v=g)}s+=r,f+=r*w,v&&(d+=r*v,c+=r)}i.push(f/s,c?d/c:30)}return i}bump(e,t,i,a,n,o,h,s,f,d,c,l=!0){if(a-i<.05||o-n<.05)return;e.wall=t.wall,e.rf=l?{ax:t.ax,az:t.az,ox:t.ox,oz:t.oz,fd:Math.min(450,714*Math.min(a-i,o-n))}:null;const r=d.map(x=>Math.round(x*.7)),u=(x,m,p)=>[t.ax+t.dx*x+t.ox*m,p,t.az+t.dz*x+t.oz*m],y=(x,m,p=0)=>{const w=x.map(v=>e.v(v[0],v[1],v[2],m[0],m[1],m[2],0,0,f,(v[0]-t.ax)*t.ox+(v[2]-t.az)*t.oz>.02?d:r));if(p&&t.wall)for(let v=0;v<4;v++)e.wu[w[v]]+=p*((x[v][0]-t.ax)*t.ox+(x[v][2]-t.az)*t.oz)*t.wall.k;e.quad(w[0],w[1],w[2],w[3])};y([u(i,s,n),u(a,s,n),u(a,s,o),u(i,s,o)],[t.ox,0,t.oz]),c&Me&&y([u(i,h,n),u(a,h,n),u(a,h,o),u(i,h,o)],[-t.ox,0,-t.oz]),c&At&&(y([u(i,h,n),u(i,s,n),u(i,s,o),u(i,h,o)],[-t.dx,0,-t.dz],-1),y([u(a,h,n),u(a,s,n),u(a,s,o),u(a,h,o)],[t.dx,0,t.dz],1)),c&It&&y([u(i,h,o),u(a,h,o),u(a,s,o),u(i,s,o)],[0,1,0]),c&Et&&y([u(i,h,n),u(a,h,n),u(a,s,n),u(i,s,n)],[0,-1,0]),e.wall=null,e.rf=null}relief(e,t,i,a,n){const{st:o,fh:h,floors:s,seed:f,flatTop:d,parapet:c,rm:l}=e,r=[-1,-1,f,H(o.pbr,q.PLAIN)],u=[-1,-1,f,H(o.trimPbr,q.PLAIN)],y=[-1,-1,f,H(W.METAL,q.PLAIN)],x=S(J([[.2,.21,.23],[.72,.74,.76],[.42,.36,.3],[.9,.9,.88]],l())),m=d+(o.curtain?c:0);for(const p of i){const w=p.f,v=w.L;if(p.hidden||v<3||!p.street)continue;const g=Math.max(p.y0,o.curtain?n:0),b=Math.max(1,Math.round(v/(o.curtain?1.5:o.bayW))),E=v/b,T=(k,A,z,P,N,L,C,D,F)=>this.bump(t,w,k,A,z,P,N,L,C,D,F),R=(k,A,z,P,N)=>{for(let L=k;L<b;L+=k)T(L*E-A/2,L*E+A/2,g,m,0,z,P,N,At)},I=(k,A,z,P,N)=>{for(let L=1;L<s;L++){const C=L*h+z;C-k>=g+.5&&C<=d-.6&&T(-A,v+A,C-k,C,0,A,P,N,C<9?It|Et:Et)}};switch(a){case"fins":R(2,.35,.9,y,x);break;case"shades":I(.3,1.2,-.05,y,x);break;case"ribbon":I(.5*h,.4,.26*h,r,o.tint);break;case"eggcrate":R(1,.5,.8,r,o.tint),I(.5,.8,.1,r,o.tint);break;case"precast":R(2,.7,.45,r,o.tint),I(.35,.35,.05,r,o.tint);break;case"piers":R(2,.6,.4,r,o.tint);break;case"columns":R(2,.45,.45,y,S([.3,.31,.33]));break;case"bands":I(.35,.3,.05,u,o.trimTint);break;case"balcony":{if(v<6)break;const k=[-1,-1,f,H(W.CONCRETE_PANEL,q.PLAIN)],A=S(J([[.3,.33,.35],[.86,.86,.84],[.2,.2,.21]],l()));for(let z=1;z<s;z++){const P=z*h;P<g+2||P>d-1||(T(.4,v-.4,P-.25,P,0,1.5,k,S([.86,.86,.84]),P<9?It|Et:Et),T(.4,v-.4,P,P+1,1.4,1.5,y,A,Me))}break}}}}deck(e,t,i,a){const{st:n,fh:o,floors:h,seed:s,flatTop:f,rm:d,cell:c,outer:l}=e,r=c.rel;c.deck=!0;const u=t.L,y=l.length,x=e.deckRing,m=x?e.deckD:1.2,p=(A,z,P)=>[t.ax+t.dx*A+t.ox*z,P,t.az+t.dz*A+t.oz*z],w=x?x[a]:p(0,-m,0),v=x?x[(a+1)%y]:p(u,-m,0),g=(A,z)=>A.length===2?[A[0],z,A[1]]:[A[0],z,A[2]],b=[-1,-1,s,H(n.pbr,q.PLAIN)],E=[-1,-1,s,H(W.PLAIN,q.PLAIN)],T=[0,1,0],R=[t.ox,0,t.oz],I=[-1,-1,s,H(W.PLAIN,q.PLAIN)],k=Math.atan2(t.dz,t.dx);for(let A=0;A<h;A++){const z=A*o,P=z+Math.max(1.1,.3*o),N=Math.min(f,(A+1)*o-.1*o),L=Math.max(i,A?z-.1*o:i);if(!(N<i+.5)&&(r.wall=t.wall,P>L&&r.q([p(0,0,L),p(u,0,L),p(u,0,P),p(0,0,P)],R,b,n.tint),r.q([p(0,0,P),p(u,0,P),p(u,-.25,P),p(0,-.25,P)],T,b,n.tint),A===h-1&&r.q([p(0,0,N),p(u,0,N),p(u,0,f),p(0,0,f)],R,b,n.tint),r.q([p(0,0,N),p(u,0,N),g(v,N),g(w,N)],[0,-1,0],E,S([.3,.3,.29])),r.q([g(w,z+.02),g(v,z+.02),p(u,-.25,z+.02),p(0,-.25,z+.02)],T,b,S([.48,.48,.46])),r.q([g(w,z),g(v,z),g(v,N),g(w,N)],R,E,S([.07,.07,.075])),r.wall=null,!(m<5.6||z<i||z>7)))for(let C=1.6;C+1.2<u;C+=2.6){if(d()>.62)continue;const D=p(C,-2.6,0);this.box(r,D[0],D[2],z+.02,1.8,4.3,1.35,k+Math.PI/2,I,S(J(Ri,d())))}}}house(e,t,i,a,n,o,h,s){const{st:f,seed:d,outer:c,c:l,rm:r,base:u}=e,y=[-1,-1,d,H(W.BRICK_RED,q.PLAIN)],x=S(J([[.8,.7,.66],[.62,.6,.58],[.9,.82,.76]],r())),m=bt(c,.08),p=c.length;for(let L=0;L<p;L++){const C=m[L],D=m[(L+1)%p],F=Math.hypot(D[0]-C[0],D[1]-C[1]);F>.3&&t.q([[C[0],-1,C[1]],[D[0],-1,D[1]],[D[0],.7,D[1]],[C[0],.7,C[1]]],[(D[1]-C[1])/F,0,-(D[0]-C[0])/F],y,x)}if(n==="gabled"&&h>1){const L=Tt(c);let C=0;for(const V of c)C=Math.max(C,(V[0]-l[0])*L[0]+(V[1]-l[1])*L[1]);const D=r()<.5?1:-1,F=l[0]+L[0]*D*(C-1.1),_=l[1]+L[1]*D*(C-1.1);this.box(t,F,_,o-.5,.7,.9,s(F,_)-o+1.4,Math.atan2(L[1],L[0]),y,x)}if(!i||f.bays)return;let w=null;const v=L=>L.street||this.isStreet(L.f.mx+L.f.ox*12,L.f.mz+L.f.oz*12)?1:0;let g=-1;for(const L of a){if(L.hidden||L.f.L<5)continue;const C=v(L);(C>g||C===g&&L.f.L>w.f.L)&&(w=L,g=C)}if(!w)return;const b=w.f,E=Math.min(b.L-1,6.5),T=(b.L-E)/2+(b.L-E-1)*(r()-.5)*.8,R=T+E,I=(T+R)/2,k=this.groundAt?Math.max(0,this.groundAt(b.ax+b.dx*I+b.ox*2,b.az+b.dz*I+b.oz*2)-u):0,A=[-1,-1,d,H(W.PLAIN,q.PLAIN)],z=S(J([[.95,.94,.9],[.86,.82,.74],[.5,.52,.5]],r())),P=k+.55,N=Math.min(o-.2,P+2.6);this.bump(i,b,T,R,k-.3,P,0,2.2,A,S([.55,.5,.45]),At|It,!1),this.bump(i,b,I-.7,I+.7,k-.2,k+.37,2.2,2.55,A,S([.6,.56,.5]),At|It,!1),this.bump(i,b,I-.7,I+.7,k-.2,k+.18,2.55,2.9,A,S([.6,.56,.5]),At|It,!1);for(const L of E>4?[T+.12,I-.85,I+.85,R-.12]:[T+.12,R-.12])this.bump(i,b,L-.1,L+.1,P,N,1.95,2.15,A,z,At);this.bump(i,b,T-.1,R+.1,N,N+.3,0,2.4,A,z,At|It|Et),this.bump(i,b,I-.5,I+.5,P,Math.min(N-.2,P+2.1),0,.04,A,S(J([[.25,.12,.1],[.1,.16,.12],[.12,.12,.14]],r())),0,!1)}parapet(e,t,i,a,n,o,h,s,f,d=!1,c=e){const l=Jt(t,.35);if(!l)return;const r=d?et(.03+a*.06,.06,.4):.06,u=d?et(.06+a*.07,.14,.6):.14,y=f?bt(t,r):t,x=t.length,m=i+a;c.kit&&c.kit(m+.08,u);for(let p=0;p<x;p++){const w=(p+1)%x,v=l[p],g=l[w],b=y[p],E=y[w],T=g[0]-v[0],R=g[1]-v[1],I=Math.hypot(T,R);if(I<.05)continue;const k=-R/I,A=T/I;e.q([[v[0],i,v[1]],[g[0],i,g[1]],[g[0],m,g[1]],[v[0],m,v[1]]],[k,0,A],n,o);const z=m+(f?.08:0);if(c.at&&c.at(p),c.q([[b[0],z,b[1]],[E[0],z,E[1]],[g[0],z,g[1]],[v[0],z,v[1]]],[0,1,0],h,s),f){const P=E[0]-b[0],N=E[1]-b[1],L=Math.hypot(P,N)||1,C=N/L,D=-P/L;c.q([[b[0],z-u,b[1]],[E[0],z-u,E[1]],[E[0],z,E[1]],[b[0],z,b[1]]],[C,0,D],h,s),r>.12&&c.q([[b[0],z-u,b[1]],[E[0],z-u,E[1]],[t[w][0],z-u,t[w][1]],[t[p][0],z-u,t[p][1]]],[0,-1,0],h,s)}}c.done&&c.done()}ledge(e,t,i,a,n,o,h){const s=bt(t,n),f=t.length;e.kit&&e.kit(i,a,n);for(let d=0;d<f;d++){const c=(d+1)%f,l=t[d],r=t[c],u=s[d],y=s[c],x=y[0]-u[0],m=y[1]-u[1],p=Math.hypot(x,m);if(p<.05)continue;e.at&&e.at(d);const w=m/p,v=-x/p;e.q([[u[0],i,u[1]],[y[0],i,y[1]],[y[0],i+a,y[1]],[u[0],i+a,u[1]]],[w,0,v],o,h),e.q([[l[0],i+a,l[1]],[r[0],i+a,r[1]],[y[0],i+a,y[1]],[u[0],i+a,u[1]]],[0,1,0],o,h),e.q([[l[0],i,l[1]],[r[0],i,r[1]],[y[0],i,y[1]],[u[0],i,u[1]]],[0,-1,0],o,h)}e.done&&e.done()}cornice(e,t,i,a,n,o,h){const s=bt(t,a*.35),f=bt(t,a),d=t.length,c=i+n*.35,l=i+n;e.kit&&e.kit(i,a);for(let r=0;r<d;r++){const u=(r+1)%d,y=t[r],x=t[u],m=f[u][0]-f[r][0],p=f[u][1]-f[r][1],w=Math.hypot(m,p);if(w<.05)continue;e.at&&e.at(r);const v=p/w,g=-m/w,b=[v*.7,-.7,g*.7];e.q([[y[0],i,y[1]],[x[0],i,x[1]],[s[u][0],c,s[u][1]],[s[r][0],c,s[r][1]]],b,o,h),e.q([[s[r][0],c,s[r][1]],[s[u][0],c,s[u][1]],[f[u][0],c,f[u][1]],[f[r][0],c,f[r][1]]],[0,-1,0],o,h),e.q([[f[r][0],c,f[r][1]],[f[u][0],c,f[u][1]],[f[u][0],l,f[u][1]],[f[r][0],l,f[r][1]]],[v,0,g],o,h),e.q([[y[0],l,y[1]],[x[0],l,x[1]],[f[u][0],l,f[u][1]],[f[r][0],l,f[r][1]]],[0,1,0],o,h)}e.done&&e.done()}storefront(e,t,i,a,n,o,h,s=()=>0,f=null){const d=Math.max(1,Math.round(t.L/i.bayW)),c=t.L/d,l=f&&e.rel;f&&(e={q:(...v)=>{l.q(...v),e.far.q(...v)},poly:(...v)=>{l.poly(...v),e.far.poly(...v)},far:e.far});const r=(v,g,b,E,T,R,I=.5,k=f.tC)=>{const A=[t.ax+t.dx*g,t.az+t.dz*g];I>0&&(l.kh=A),this.kput(f,v,t,g,b,0,E,0,1,T,I,A,pt(R),1,1,k)},u=(v,g,b)=>[t.ax+t.dx*v+t.ox*b,g,t.az+t.dz*v+t.oz*b],y=[t.ox,0,t.oz],x=[t.dx,0,t.dz],m=yt[Z.STOREFRONT][0][3]*a,p=[-1,-1,o,H(W.PLAIN,q.PLAIN)];let w=0;for(;w<d;){const v=Math.min(d-w,1+Math.floor(n()*3)),g=w*c+.15,b=(w+v)*c-.15;if(w+=v,b-g<1.5)continue;const E=b-g;if(!(Math.max(s(g),s(b),s((g+b)/2))>.35)){if(n()<.72){let T=m+.12,R=Math.min(a-.08,T+.55+n()*.3),I=.12+n()*.06;const k=S(J(nt.sign,n()),.9+n()*.2);let A=g,z=b,P,N,L;if(f){T=a-.52,R=a-.06,I=.2;const F=(R-T)/.75;if(r("sign-fascia",b,T,E-3.2,F,k),A=g+.06,z=b-.06,P=T+.06*F,N=T+.64*F,L=.155,i.prewar&&E>=2.5&&ot(o,300+w)<.6&&yt[i.win]&&yt[i.win][0][2]*a>.45)for(const _ of[g+.5,b-.5])r("gooseneck-lamp",_,a,0,1,k,-.5)}const C=[n()<.85?1:0,E,n(),H(W.PLAIN,q.SIGN)],D=l&&l.kh;l&&(l.kh=null),e.q([u(A,P??T,L??I),u(z,P??T,L??I),u(z,N??R,L??I),u(A,N??R,L??I)],y,C,k,(F,_)=>[_===1||_===2?E:0,_>=2?1:0]),l&&(l.kh=D),e.q([u(g,R,0),u(b,R,0),u(b,R,I),u(g,R,I)],[0,1,0],p,k)}if(n()<.38){let T=m+.05,R=1.1+n()*.5,I=.55+n()*.25;const k=S(J(nt.awning,n())),A=[0,n()<.35?1:0,o,H(W.FABRIC,q.SIGN)];f&&(T=a-.6,R=1.3,I=.7,r("awning-shed",b,T,E-3.2,1,k,.5,A[1]?Li:pt(k)));const z=u(g,T,.02),P=u(b,T,.02),N=u(b,T-I,R),L=u(g,T-I,R),C=Math.hypot(R,I),D=[t.ox*I/C,R/C,t.oz*I/C],F=($,X)=>[X===1||X===2?b:g,X>=2?1:0];e.q([z,P,N,L],D,A,k,F),e.q([z,P,N,L],D.map($=>-$),A,k.map($=>Math.round($*.75)),F);const _=u(g,T-I-.25,R),V=u(b,T-I-.25,R);e.q([L,N,V,_],y,A,k,F),e.q([L,N,V,_],y.map($=>-$),A,k,F),e.poly([u(g,T,.02),u(g,T-I,R),u(g,T-I,.02)],x.map($=>-$),A,k),e.poly([u(b,T,.02),u(b,T-I,R),u(b,T-I,.02)],x,A,k)}if(i.prewar&&n()<.14){let T=n()<.5?g+.2:b-.2,R=a+.5,I=R+1.8+n()*1.5,k=.25,A=1.15,z=.09;const P=S(J(nt.sign,n()));f&&(R=a+.62,I=R+1,z=.1,r("blade-sign",T,I+.08,0,1,P));const N=[1,A-k,n(),H(W.PLAIN,q.SIGN)];for(const L of[-1,1]){const C=T+L*z;e.q([u(C,R,k),u(C,R,A),u(C,I,A),u(C,I,k)],x.map(D=>D*L),N,P,(D,F)=>[F===1||F===2?A-k:0,F>=2?1:0])}e.q([u(T-z,R,A),u(T+z,R,A),u(T+z,I,A),u(T-z,I,A)],y,p,P)}l&&(l.kh=null)}}}bayWindow(e,t,i,a,n,o,h,s=()=>0,f=null){const d=Math.min(3.8,t.L*.5),c=.75,l=t.L*.5+(t.L>9?(h-.5)*(t.L-d-2):0),r=l-d/2,u=l+d/2,y=r+c,x=u-c,m=Math.max(n>=3?a+.15:.7,Math.max(s(r),s(u),s(l))+2.6),p=o-.45;if(p-m<2)return;if(f){const I=this.kit.pieces["bay-window"].meta,k=Math.max(1,Math.round((p-m)/a)),A=(p-m)/k,z=d/I.W,P=[t.ax+t.dx*l,t.az+t.dz*l];if(A>=I.Hr[0]&&A<=I.Hr[1]){for(let N=0;N<k;N++)this.kput(f,"bay-window",t,u,m+N*A,0,0,A-I.H,1,1,.5,P,f.tB,z);this.kput(f,"bay-window-cap",t,u,p,0,0,0,1,.35/.5,.5,P,f.tB,z),e=this.kitSink(f,P,!0)}}const w=(I,k,A)=>[t.ax+t.dx*I+t.ox*k,A,t.az+t.dz*I+t.oz*k],v=[[r,0],[y,c],[x,c],[u,0]],g=[Z.VICTORIAN,-1,h,H(i.pbr,q.WALL)];let b=0;for(let I=0;I<3;I++){const[k,A]=v[I],[z,P]=v[I+1],N=w(k,A,m),L=w(z,P,m),C=L[0]-N[0],D=L[2]-N[2],F=Math.hypot(C,D),_=[D/F,0,-C/F],V=X=>X/a,$=Math.max(.6,F/2);e.q([N,L,w(z,P,p),w(k,A,p)],_,g,i.tint,(X,O)=>[b+(O===1||O===2?$:0),V(X[1])]),b+=$}const E=v.map(([I,k])=>w(I,k,0)),T=[-1,-1,h,H(i.trimPbr,q.PLAIN)];e.poly(E.map(I=>[I[0],m,I[2]]),[0,-1,0],T,i.trimTint);const R=v.map(([I,k])=>w(I+(I<l?-.15:.15)*(k===0?1:.4),k+.15,0));e.poly(R.map(I=>[I[0],p+.35,I[2]]),[0,1,0],T,i.trimTint);for(let I=0;I<3;I++){const k=R[I],A=R[I+1],z=A[0]-k[0],P=A[2]-k[2],N=Math.hypot(z,P)||1;e.q([[k[0],p,k[2]],[A[0],p,A[2]],[A[0],p+.35,A[2]],[k[0],p+.35,k[2]]],[P/N,0,-z/N],T,i.trimTint);const L=E[I],C=E[I+1];e.q([[L[0],p,L[2]],[C[0],p,C[2]],[A[0],p,A[2]],[k[0],p,k[2]]],[0,-1,0],T,i.trimTint)}f&&(f.cell.rel.kh=null)}fireEscape(e,t,i,a,n,o,h,s,f=null){const d=Math.max(1,Math.round(t.L/i.bayW)),c=t.L/d,l=Math.floor(h()*Math.max(1,d-1)),r=l*c+.15,u=Math.min(t.L-.15,(l+2)*c-.15),y=u-r,x=1.1;if(y<2.4)return;const m=this.kit&&this.kit.pieces["fe-platform"].meta,p=this.kit&&this.kit.pieces["fe-stair"].meta,w=f&&y<=m.Wr[1]&&a>=p.Hr[0]&&a<=p.Hr[1]&&y>=p.W+.6,v=[t.ax+t.dx*(r+u)/2,t.az+t.dz*(r+u)/2];w&&(e=this.kitSink(f,v,!1));const g=(C,D,F)=>[t.ax+t.dx*C+t.ox*D,F,t.az+t.dz*C+t.oz*D],b=[t.ox,0,t.oz],E=[t.dx,0,t.dz],T=S([.1,.1,.11]),R=[-1,-1,.5,H(W.PLAIN,q.PLAIN)],I=[0,0,.5,H(W.PLAIN,q.GRATE)],k=(C,D,F,_)=>{e.q(C,D,F,T,_),e.q(C,D.map(V=>-V),F,T,_)},A=Math.min(n-1,Math.floor((o-1)/a));for(let C=1;C<=A;C++){const D=C*a+.02;if(e.q([g(r,.02,D),g(u,.02,D),g(u,x,D),g(r,x,D)],[0,1,0],R,T),e.q([g(r,.02,D-.06),g(u,.02,D-.06),g(u,x,D-.06),g(r,x,D-.06)],[0,-1,0],R,T),e.q([g(r,x,D-.06),g(u,x,D-.06),g(u,x,D),g(r,x,D)],b,R,T),w&&(this.kput(f,"fe-platform",t,u,D,0,y-m.W,0,1,1,.5,v,f.tB),C<A&&this.kput(f,C%2?"fe-stair":"fe-stair~m",t,(r+u)/2+p.W/2,D,0,0,0,1,a/p.H,.5,v,f.tB)),k([g(r,x,D),g(u,x,D),g(u,x,D+.95),g(r,x,D+.95)],b,I,(F,_)=>[_===1||_===2?y:0,_>=2?1:0]),k([g(r,.02,D),g(r,x,D),g(r,x,D+.95),g(r,.02,D+.95)],E,I,(F,_)=>[_===1||_===2?x:0,_>=2?1:0]),k([g(u,.02,D),g(u,x,D),g(u,x,D+.95),g(u,.02,D+.95)],E,I,(F,_)=>[_===1||_===2?x:0,_>=2?1:0]),C<A){const _=x-.62-.05,V=x-.05,$=C%2===0,X=$?r+.3:u-.3,O=$?u-.6:r+.6,G=D+a,Q=Math.hypot(O-X,a),B=[1,0,.5,H(W.PLAIN,q.GRATE)],K=[0,1,0];k([g(X,_,D),g(X,V,D),g(O,V,G),g(O,_,G)],K,B,(tt,st)=>[st===1||st===2?1:0,st>=2?Q:0])}}const z=a+.02,P=r+.5,N=[2,0,.5,H(W.PLAIN,q.GRATE)],L=Math.max(z-3.2,(this.groundAt?this.groundAt(t.ax+t.dx*P,t.az+t.dz*P)-s:0)+2.4);z-L>.6&&(k([g(P,x-.08,L),g(P+.45,x-.08,L),g(P+.45,x-.08,z),g(P,x-.08,z)],b,N,(C,D)=>[D===1||D===2?1:0,C[1]-L]),w&&this.kput(f,"fe-drop-ladder",t,P+.45,z,x,0,0,1,(z-L)/3.2,.5,v,f.tB)),w&&(f.cell.rel.kh=null)}balconies(e,t,i,a,n,o,h,s,f=null){const d=Math.max(1,Math.round(t.L/i.bayW)),c=t.L/d,l=this.kit&&this.kit.pieces["balcony-rail"].meta,r=f&&c-.4>=l.Wr[0]&&c-.4<=l.Wr[1],u=[t.mx,t.mz];r&&(e=this.kitSink(f,u,!1));const y=Math.floor(s*3),x=S([.86,.86,.84]),m=S([.2,.21,.22]),p=[-1,-1,s,H(W.CONCRETE_PANEL,q.PLAIN)],w=[0,0,s,H(W.PLAIN,q.GRATE)],v=(T,R,I)=>[t.ax+t.dx*T+t.ox*R,I,t.az+t.dz*T+t.oz*R],g=[t.ox,0,t.oz],b=[t.dx,0,t.dz],E=1.25;for(let T=1;T<n;T++){const R=T*a;if(R>o-1)break;for(let I=0;I<d;I++){if(y===1&&(I+T)%2||y===2&&I%3===2)continue;const k=I*c+.2,A=(I+1)*c-.2;r&&this.kput(f,"balcony-rail",t,A,R,0,A-k-l.W,0,1,1,.5,u,f.tB),e.q([v(k,0,R),v(A,0,R),v(A,E,R),v(k,E,R)],[0,1,0],p,x),e.q([v(k,0,R-.18),v(A,0,R-.18),v(A,E,R-.18),v(k,E,R-.18)],[0,-1,0],p,x),e.q([v(k,E,R-.18),v(A,E,R-.18),v(A,E,R),v(k,E,R)],g,p,x),e.q([v(k,0,R-.18),v(k,E,R-.18),v(k,E,R),v(k,0,R)],b.map(P=>-P),p,x),e.q([v(A,0,R-.18),v(A,E,R-.18),v(A,E,R),v(A,0,R)],b,p,x);const z=A-k;for(const P of[1,-1])e.q([v(k,E,R),v(A,E,R),v(A,E,R+1.05),v(k,E,R+1.05)],g.map(N=>N*P),w,m,(N,L)=>[L===1||L===2?z:0,L>=2?1:0]),e.q([v(k,0,R),v(k,E,R),v(k,E,R+1.05),v(k,0,R+1.05)],b.map(N=>N*P),w,m,(N,L)=>[L===1||L===2?E:0,L>=2?1:0]),e.q([v(A,0,R),v(A,E,R),v(A,E,R+1.05),v(A,0,R+1.05)],b.map(N=>N*P),w,m,(N,L)=>[L===1||L===2?E:0,L>=2?1:0])}}r&&(f.cell.rel.kh=null)}flatPolygon(e,t,i,a,n,o,h){let s;try{s=xe.triangulateShape(t.map(this._v2),i.map(c=>c.map(this._v2)))}catch{return}if(!s||!s.length)return;const d=t.concat(...i).map(c=>e.v(c[0],a,c[1],0,h?1:-1,0,c[0]/3,c[1]/3,n,o));for(const c of s)d[c[0]]!==void 0&&d[c[1]]!==void 0&&d[c[2]]!==void 0&&e.tri(d[c[0]],d[c[1]],d[c[2]])}heightPolygon(e,t,i,a,n){if(!t||t.length<3)return;let o;try{o=xe.triangulateShape(t.map(this._v2),[])}catch{return}if(!o||!o.length)return;const h=t.map(r=>[r[0],i(r[0],r[1]),r[1]]);let s=0,f=0,d=0;for(let r=0;r<h.length;r++){const u=h[r],y=h[(r+1)%h.length];s+=(u[1]-y[1])*(u[2]+y[2]),f+=(u[2]-y[2])*(u[0]+y[0]),d+=(u[0]-y[0])*(u[1]+y[1])}const c=Math.hypot(s,f,d)||1;s/=c,f/=c,d/=c,f<0&&(s=-s,f=-f,d=-d);const l=h.map(r=>e.v(r[0],r[1],r[2],s,f,d,r[0]/3,r[2]/3,a,n));for(const r of o)l[r[0]]!==void 0&&l[r[1]]!==void 0&&l[r[2]]!==void 0&&e.tri(l[r[0]],l[r[1]],l[r[2]])}hipRoof(e,t,i,a,n,o,h=0,s=.5,f=null){const d=N=>Math.hypot(t[(N+1)%4][0]-t[N][0],t[(N+1)%4][1]-t[N][1]),c=d(0)+d(2)>d(1)+d(3)?0:1,l=N=>[(t[N][0]+t[(N+1)%4][0])/2,(t[N][1]+t[(N+1)%4][1])/2],r=l((c+1)%4),u=l((c+3)%4),y=(d((c+1)%4)+d((c+3)%4))/4,x=u[0]-r[0],m=u[1]-r[1],p=Math.hypot(x,m);if(p<2*y+.2){this.taperRoof(e,t,Zt(t),i,a,[[1,0],[0,1]],n,o);return}const w=x/p,v=m/p,g=[r[0]+w*y,i+a,r[1]+v*y],b=[u[0]-w*y,i+a,u[1]-v*y],E=a/Math.max(.5,y),T=h?bt(t,h):t,R=i-h*E,I=T.map(N=>[N[0],R,N[1]]);h&&this.eaves(e,t,T,()=>R,s,f);const k=(c+1)%4,A=(c+2)%4,z=(c+3)%4,P=c;this.face(e,[I[P],I[k],g,b],n,o),this.face(e,[I[k],I[A],g],n,o),this.face(e,[I[A],I[z],b,g],n,o),this.face(e,[I[z],I[P],b],n,o)}taperRoof(e,t,i,a,n,o,h,s){const f=o.map(([d,c])=>t.map(l=>[i[0]+(l[0]-i[0])*d,a+n*c,i[1]+(l[1]-i[1])*d]));for(let d=0;d+1<f.length;d++){const c=f[d],l=f[d+1];for(let r=0;r<t.length;r++){const u=(r+1)%t.length;o[d+1][0]===0?this.face(e,[c[r],c[u],l[r]],h,s):this.face(e,[c[r],c[u],l[u],l[r]],h,s)}}}face(e,t,i,a){const n=t[0],o=t[1],h=t[2];let s=(o[1]-n[1])*(h[2]-n[2])-(o[2]-n[2])*(h[1]-n[1]),f=(o[2]-n[2])*(h[0]-n[0])-(o[0]-n[0])*(h[2]-n[2]),d=(o[0]-n[0])*(h[1]-n[1])-(o[1]-n[1])*(h[0]-n[0]);const c=Math.hypot(s,f,d);c>1e-8&&(s/=c,f/=c,d/=c,f<0&&(s=-s,f=-f,d=-d),e.poly(t,[s,f,d],i,a,l=>[l[0]/3,l[2]/3]))}eaves(e,t,i,a,n,o){const h=t.length,s=.18,f=[-1,-1,n,H(W.PLAIN,q.PLAIN)],d=o&&o.cat==="victorian"?S([.95,.94,.9]):S([.62,.6,.57]),c=d.map(l=>Math.round(l*.72));for(let l=0;l<h;l++){const r=(l+1)%h,u=i[l],y=i[r],x=y[0]-u[0],m=y[1]-u[1],p=Math.hypot(x,m);if(p<.05)continue;const w=a(u),v=a(y),g=a(t[l]),b=a(t[r]);e.q([[u[0],w-s,u[1]],[y[0],v-s,y[1]],[y[0],v,y[1]],[u[0],w,u[1]]],[m/p,0,-x/p],f,d),e.q([[u[0],w-s,u[1]],[y[0],v-s,y[1]],[t[r][0],Math.min(b,v)-s,t[r][1]],[t[l][0],Math.min(g,w)-s,t[l][1]]],[0,-1,0],f,c)}}box(e,t,i,a,n,o,h,s,f,d,c=null,l=null){const r=Math.cos(s),u=Math.sin(s),y=[[-n/2,-o/2],[n/2,-o/2],[n/2,o/2],[-n/2,o/2]].map(([m,p])=>[t+m*r-p*u,i+m*u+p*r]),x=a+h;for(let m=0;m<4;m++){const p=y[m],w=y[(m+1)%4],v=(p[0]+w[0])/2-t,g=(p[1]+w[1])/2-i,b=Math.hypot(v,g)||1,E=Math.hypot(w[0]-p[0],w[1]-p[1]);e.q([[p[0],a,p[1]],[w[0],a,w[1]],[w[0],x,w[1]],[p[0],x,p[1]]],[v/b,0,g/b],f,d,(T,R)=>[R===1||R===2?E/3:0,T[1]/3])}return c!==!1&&e.q(y.map(m=>[m[0],x,m[1]]),[0,1,0],c||f,l||d),y}cylinder(e,t,i,a,n,o,h,s,f,d="flat",c=0,l=null,r=null){const u=a+o,y=[];for(let x=0;x<h;x++){const m=x/h*Math.PI*2;y.push([Math.cos(m),Math.sin(m)])}for(let x=0;x<h;x++){const m=y[x],p=y[(x+1)%h],w=[(m[0]+p[0])/2,(m[1]+p[1])/2],v=Math.hypot(w[0],w[1]);e.q([[t+m[0]*n,a,i+m[1]*n],[t+p[0]*n,a,i+p[1]*n],[t+p[0]*n,u,i+p[1]*n],[t+m[0]*n,u,i+m[1]*n]],[w[0]/v,0,w[1]/v],s,f,(g,b)=>[(x+(b===1||b===2?1:0))/h*2*Math.PI*n/3,g[1]/3])}if(d==="flat")e.poly(y.map(x=>[t+x[0]*n,u,i+x[1]*n]),[0,1,0],l||s,r||f);else if(d==="cone"){const x=[t,u+c,i];for(let m=0;m<h;m++){const p=y[m],w=y[(m+1)%h];this.face(e,[[t+p[0]*n*1.06,u,i+p[1]*n*1.06],[t+w[0]*n*1.06,u,i+w[1]*n*1.06],x],l||s,r||f)}}}rooftop(e,t,i,a,n,o,h,s,f,d){const c=Math.atan2(...(()=>{const k=Tt(i);return[k[1],k[0]]})()),l=te(i),r=Math.cos(c),u=Math.sin(c),y=(k,A,z,P)=>{for(const[N,L]of[[-z,-P],[z,-P],[z,P],[-z,P],[0,0]])if(!Ae(k+N*r-L*u,A+N*u+L*r,i,a))return!1;return!0},x=(k,A,z=10)=>{for(let P=0;P<z;P++){const N=l.minX+s()*(l.maxX-l.minX),L=l.minZ+s()*(l.maxZ-l.minZ);if(y(N,L,k+.8,A+.8))return[N,L]}return null},m=S([.78,.79,.8]),p=[-1,-1,f,H(W.METAL,q.PLAIN)],w=[-1,-1,f,H(W.PLAIN,q.PLAIN)],v=[-1,-1,f,H(d.curtain?W.CONCRETE_PANEL:d.pbr,q.PLAIN)],g=d.curtain?S([.72,.73,.74]):d.tint,b=this.style.massing===!0&&e.rm,E=b?e.kit:null;let T=!!b;if(!b&&h>40&&o>400){const k=Zt(i);for(let A=0;A<6;A++){const z=Math.sqrt(o)*(.42-A*.05);if(z<4)break;if(y(k[0],k[1],z/2+1,z*.35+1)){const P=3.5+s()*4.5;d.curtain?this.box(t,k[0],k[1],n,z,z*.7,P,c,[d.glassVariant,1,f,H(W.PLAIN,q.CURTAIN)],d.glassTint,w,S([.5,.5,.5])):this.box(t,k[0],k[1],n,z,z*.7,P,c,v,g,[-1,-1,f,H(W.ROOF_TAR,q.PLAIN)],d.roofTint),T=!0,s()<.6&&this.box(t,k[0],k[1],n+P,z*.6,z*.4,2.2,c,p,m,w,S([.4,.4,.42]));break}}}if(!T&&e.floors>=5&&o>150){const k=x(2.2,3);k&&this.box(t,k[0],k[1],n,4.4,6,3.6,c,v,g,[-1,-1,f,H(W.ROOF_TAR,q.PLAIN)],d.roofTint)}const R=Math.min(8,Math.floor(o/500)+(o>200?1:0));for(let k=0;k<R;k++){const A=1.6+s()*3.4,z=1.2+s()*2.4,P=1+s()*1.6,N=x(A/2,z/2,8);N&&this.rooftopPiece("hvac",t,N[0],N[1],n,A,z,P,c,p,E?be:m,w,S([.34,.35,.36]),E)}b&&!(d.curtain&&h>=60)&&this.roofPlant(e,t,i,n,o,h,c,y,v,g);let I=0;if(d.prewar&&e.floors>=4&&e.floors<=16&&o>180&&s()<.12){const k=1.7+s()*.9,A=x(k+.5,k+.5);if(A&&E)s(),I=k;else if(A){const z=S([.16,.16,.17]);for(const[P,N]of[[-1,-1],[1,-1],[1,1],[-1,1]])this.box(t,A[0]+P*k*.6,A[1]+N*k*.6,n,.22,.22,2,0,w,z);this.box(t,A[0],A[1],n+1.9,k*1.9,k*1.9,.12,0,w,z),this.cylinder(t,A[0],A[1],n+2.02,k,3.2+s()*1.6,12,[-1,-1,f,H(W.WOOD_SIDING,q.PLAIN)],S([.62,.48,.36]),"cone",.9,[-1,-1,f,H(W.ROOF_TAR,q.PLAIN)],S([.3,.3,.3]))}}if(E&&this.roofLine(e,t,n,h,c,y,v,g,I||d.prewar&&e.floors>=4&&e.floors<=16&&o>180&&ot(f,26)<.25&&1.7+ot(f,27)*.9,p,m),h>85&&s()<.4){const k=1+Math.floor(s()*3);for(let A=0;A<k;A++){const z=x(.4,.4);if(!z)continue;const P=8+s()*18;if(E){y(z[0],z[1],2.5,2.5)&&this.rooftopPiece("antenna",t,z[0],z[1],n,.35,.35,Math.min(P,14),c,p,m,null,null,E),s();continue}this.box(t,z[0],z[1],n,.35,.35,P,c,p,m),this.box(t,z[0],z[1],n+P,.5,.5,.4,0,[2,-1,s(),H(W.PLAIN,q.LED)],S([1,.1,.05]))}}if(h<16&&o>260&&(d.cat==="industrial"||d.cat==="masonry"||d.cat==="office")&&s()<.5){const k=1+Math.floor(s()*Math.min(4,o/300));for(let A=0;A<k;A++){const z=3+s()*5,P=1.4,N=x(z/2,P/2);if(!N)continue;if(E){this.rooftopPiece("skylight",t,N[0],N[1],n,z,P,.95,c,w,S([.7,.7,.7]),null,null,E);continue}const L=(V,$,X)=>[N[0]+V*r-$*u,X,N[1]+V*u+$*r],C=[1,-1,f,H(W.PLAIN,q.CURTAIN)],D=S([.7,.78,.82]);this.box(t,N[0],N[1],n,z,P,.35,c,w,S([.7,.7,.7]));const F=n+.35,_=F+.6;this.face(t,[L(-z/2,-P/2,F),L(z/2,-P/2,F),L(z/2,0,_),L(-z/2,0,_)],C,D),this.face(t,[L(-z/2,P/2,F),L(z/2,P/2,F),L(z/2,0,_),L(-z/2,0,_)],C,D)}}if((d.cat==="res"||d.curtain||d.cat==="office")&&h<70&&o>300&&s()<.22){const k=Jt(i,2.2);if(k&&Math.abs(Pt(k))>60&&ke(k)){const A=n+.45;this.flatPolygon(t,k,[],A,[-1,-1,f,H(W.GRASS,q.PLAIN)],S([.95,1,.92]),!0);for(let z=0;z<k.length;z++){const P=k[z],N=k[(z+1)%k.length],L=N[0]-P[0],C=N[1]-P[1],D=Math.hypot(L,C);D<.1||t.q([[P[0],n,P[1]],[N[0],n,N[1]],[N[0],A+.1,N[1]],[P[0],A+.1,P[1]]],[C/D,0,-L/D],[-1,-1,f,H(W.CONCRETE_PANEL,q.PLAIN)],S([.8,.8,.78]))}}}}roofPlant(e,t,i,a,n,o,h,s,f,d){if(o<15||n<250)return;const c=e.rm,l=Zt(i),r=e.seed,u=Math.cos(h),y=Math.sin(h),x=[-1,-1,r,H(W.METAL,q.PLAIN)],m=[-1,-1,r,H(W.ROOF_TAR,q.PLAIN)],p=S([.36,.36,.38]),w=et(2.5+o*.04,3,7)+c()*1.5,v=te(i);for(let g=0;g<36;g++){const b=Math.sqrt(n)*(.55-g%6*.08);if(b<5)continue;const E=(c()-.5)*b*.3,T=(c()-.5)*b*.2,R=g<5?l[0]+E*u-T*y:v.minX+c()*(v.maxX-v.minX),I=g<5?l[1]+E*y+T*u:v.minZ+c()*(v.maxZ-v.minZ);if(!s(R,I,b/2+1,b*.35+1))continue;this.rooftopPiece("screen",t,R,I,a,b,b*.7,w,h,x,S(J([[.62,.63,.64],[.48,.49,.5],[.78,.77,.74]],c())),m,p);const k=c()<.5?1:-1,A=R+k*(b/2+2.4)*u,z=I+k*(b/2+2.4)*y;if(o>35&&s(A,z,1.8,2.5)){const P=e.kit,N=S(J(nt.concrete,c()));this.rooftopPiece("bulkhead",t,A,z,a,3.6,5,P?3.4:w*.7+1.5,h,P?f:[-1,-1,r,H(W.CONCRETE_PANEL,q.PLAIN)],P?d:N,m,e.st.roofTint,P)}if(o>45&&b>9)for(const P of[-.22,.22]){const N=R+P*b*u,L=I+P*b*y;this.rooftopPiece("cooling-tower",t,N,L,a+w,3.4,3.4,2.8,h,x,e.kit?be:S([.7,.72,.72]),[-1,-1,r,H(W.METAL,q.PLAIN)],p,e.kit)}return}}roofLine(e,t,i,a,n,o,h,s,f,d,c){const{st:l,seed:r,floors:u,outer:y,parapet:x,kit:m}=e,p=te(y),w=[-1,-1,r,H(W.ROOF_TAR,q.PLAIN)];let v=null;for(let L=0;L<y.length;L++){const C=zt(y[L],y[(L+1)%y.length],!0);C&&C.L>=8&&this.isStreet(C.mx+C.ox*4.5,C.mz+C.oz*4.5)&&(!v||C.L>v.L)&&(v=C)}const g=v?Math.atan2(v.dz,v.dx):0;let b=30;const E=[],T=(L,C,D,F,_,V,$,X,O=0)=>{const G=Math.max(C,D)+.4,Q=(B,K)=>E.every(tt=>Math.hypot(B-tt[0],K-tt[1])>G+tt[2]);for(let B=0;v&&B<4;B++){const K=v.L*(.2+.6*ot(r,b++)),tt=D+.9+x*.5,st=v.ax+v.dx*K-v.ox*tt,ct=v.az+v.dz*K-v.oz*tt;if(K>C+1&&K<v.L-C-1&&o(st,ct,G,G)&&Q(st,ct))return E.push([st,ct,G]),this.rooftopPiece(L,t,st,ct,i,O||C*2,O||D*2,F,g+Math.PI,_,V,$,X,m),!0}for(let B=0;B<6;B++){const K=p.minX+ot(r,b++)*(p.maxX-p.minX),tt=p.minZ+ot(r,b++)*(p.maxZ-p.minZ);if(o(K,tt,C+.8,D+.8)&&Q(K,tt))return E.push([K,tt,G]),this.rooftopPiece(L,t,K,tt,i,O||C*2,O||D*2,F,n,_,V,$,X,m),!0}return!1};if(f&&T("tank",f,f,f*2*7/3.8,[-1,-1,r,H(W.WOOD_SIDING,q.PLAIN)],S([.62,.48,.36])),u>=3&&a<=35&&(T("bulkhead",1.6,2.1,2.6+ot(r,20)*.8,h,s,w,l.roofTint)||T("hatch",.5,.8,1.5,h,S([.4,.42,.44])),u>=5&&T("overrun",1.4,1.4,3.8+ot(r,21)*1.2,h,s,w,l.roofTint)),a>45&&a<=85&&ot(r,28)<.45&&T("antenna",2.5,2.5,8+ot(r,29)*6,d,c,null,null,.35),!v||!(x>0)||l.curtain||a>45||!(l.prewar||l.cat==="masonry"||ot(r,22)<.5))return;const R=ot(r,23),I=.6+ot(r,24)*.9,k=i+x+.08,A=.35,z=[-1,-1,r,H(l.trimPbr,q.PLAIN)],P=[-1,-1,r,H(l.pbr,q.WALLONLY)],N=(L,C,D,F)=>{const _=v.ax+v.dx*L-v.ox*A/2,V=v.az+v.dz*L-v.oz*A/2;this.box(t,_,V,D,C,A,F,g,P,s,z,l.trimTint),this.box(t,_+v.ox*.06,V+v.oz*.06,D+F,C+.24,A+.24,.16,g,z,l.trimTint)};if(R<.7){const L=v.L*(.3+ot(r,25)*.2);N(v.L/2,L,k,I),R<.25&&L>5&&N(v.L/2,L*.45,k+I+.16,I*.6)}else for(const L of[.45,v.L-.45])N(L,.9,k,I)}rooftopPiece(e,t,i,a,n,o,h,s,f,d,c,l,r,u=null){const y=this.roofKit&&this.roofKit[e],x=u&&Pi[e];if(y)return y(t,i,a,n,o,h,s,f);if(!x)return this.box(t,i,a,n,o,h,s,f,d,c,l,r);const m=u.cell.rel,p=this.kit.pieces[x].meta;s>=2.5&&(m.kh=[i,a],this.box(m,i,a,n,o,h,s,f,d,c,l,r),m.kh=null,this.box(u.cell.far,i,a,n,o,h,s,f,d,c,l,r));const w=s/p.sy,v=p.scale==="xyz"?o/p.sx:p.scale==="uniform"?w:1,g=p.scale==="xyz"?h/p.sz:p.scale==="uniform"?w:1,b=!!p.masonry,E=b&&pt(c.map(T=>Math.round(T*.88)));u.plan.put(this.kit.index[b&&u.brick?`${x}-brick`:x],i,n+u.base,a,-Math.sin(f),Math.cos(f),0,0,1,w,.5,i,a,b&&!u.brick?E:u.tA,b?u.tB:pt(c),b&&u.brick?E:u.tC,v,g)}build(e){const t=[];this.stats={baseTris:0,nearTris:0,farTris:0,windows:0,windowTris:0,cells:0,chunks:0,detailed:this.detailed};for(const a of this.base){const n=a.build(e,"buildings");n&&(t.push(n),this.stats.baseTris+=a.tris,this.stats.chunks++)}const i=_e();for(const a of this.cells){const n=Fe(a);if(!a.near.n&&!a.wins.n&&!a.far.n&&!n)continue;const o=new Ye;o.name="buildings-detail",o.position.set(a.cx,40,a.cz);const h=new he;h.name="buildings-near";const s=(n?Nt.merge(a.near,a.rel):a.near).build(e,"buildings-near-walls");s&&h.add(s);const f=a.wins.build(e,i);f&&h.add(f);for(const c of h.children)c.position.set(-a.cx,-40,-a.cz),c.updateMatrix();const d=a.far.build(e,"buildings-far")||new Qe;d.position.set(-a.cx,-40,-a.cz),d.updateMatrix(),o.addLevel(h,0),o.addLevel(d,this.lodDist,.05),o.updateMatrix(),t.push(o),a.lod=o,this.stats.nearTris+=a.near.tris+(n?a.rel.tris:0),this.stats.farTris+=a.far.tris,this.stats.windows+=a.wins.n,this.stats.windowTris+=a.wins.n*We,this.stats.cells++}return this.stats.totalTris=this.stats.baseTris+this.stats.nearTris+this.stats.farTris+this.stats.windowTris,t}}const Gt=[],Fi=4,Si=1<<17;function ce(M){const e=Gt.pop();return e?(e.n=0,e.ni=0,e.wall=null,e.occ=null,e.hasSk=!1,e):new Mt(M)}function fe(M){M instanceof Mt&&!(M instanceof Nt)&&Gt.length<Fi&&M.vcap<=Si&&Gt.push(M)}function ln(){const M=Gt.length;return Gt.length=0,M}class vt{constructor(){this.n=0,this.ni=0,this.wall=null}v(){return this.n++}tri(){this.ni+=3}quad(){this.ni+=6}q(){this.n+=4,this.ni+=6}poly(e){this.n+=e.length,this.ni+=3*Math.max(0,e.length-2)}lift(){}add(){this.n++}get tris(){return 0}geometry(){return null}build(){return null}}class cn extends Ci{constructor(e,t={},i="full"){super(e,{...t,grid:!1,nearDetail:i!=="low"}),this.mode=i,this.tileBase=i==="near"?new vt:ce(4096),i!=="near"&&(this.tileBase.occ=[]),this.tileCells=new Map,this.detailedIds=[]}baseFor(){return this.tileBase}cellFor(e,t){const i=this.cellIndex(e,t);let a=this.tileCells.get(i);if(!a){const[n,o]=this.cellCentre(i),h=this.mode;a={key:i,cx:n,cz:o,near:h==="low"?new vt:ce(2048),far:h==="near"?new vt:ce(1024),wins:h==="low"?new vt:new Se,rel:h==="low"?new vt:new Nt(512),kit:h!=="low"&&this.kit?new Le:null},this.tileCells.set(i,a)}return a}*meshes(e){const t={base:null,cells:[],bytes:0,tris:0},i=n=>{if(n&&n.geometry)for(const o in n.geometry.attributes)t.bytes+=n.geometry.attributes[o].array.byteLength;n&&n.geometry&&n.geometry.index&&(t.bytes+=n.geometry.index.array.byteLength)};this.tileBase.n&&!(this.tileBase instanceof vt)&&(t.base=this.tileBase.build(e,"buildings"),i(t.base),t.tris+=this.tileBase.tris,yield),fe(this.tileBase),this.tileBase=null;const a=_e();for(const n of this.tileCells.values()){const o={key:n.key,cx:n.cx,cz:n.cz,far:null,near:null,kit:n.kit};n.far.n&&!(n.far instanceof vt)&&(o.far=n.far.build(e,"buildings-far"),o.far.position.set(-n.cx,-40,-n.cz),o.far.updateMatrix(),i(o.far),t.tris+=n.far.tris,yield);const h=Fe(n);if((n.near.n||n.wins.n||h)&&!(n.near instanceof vt)){const s=new he;s.name="buildings-near";const f=(h?Nt.merge(n.near,n.rel):n.near).build(e,"buildings-near-walls");f&&(s.add(f),i(f),t.tris+=n.near.tris+(h?n.rel.tris:0)),yield;const d=n.wins.build(e,a);d&&(s.add(d),i(d),t.tris+=n.wins.n*We,t.windows=(t.windows||0)+n.wins.n);for(const c of s.children)c.position.set(-n.cx,-40,-n.cz),c.updateMatrix();o.near=s,yield}(o.far||o.near||n.keep)&&t.cells.push(o),fe(n.far),fe(n.near)}return this.tileCells.clear(),t}}function zt(M,e,t){const i=e[0]-M[0],a=e[1]-M[1],n=Math.hypot(i,a);if(n<.05)return null;let o=a/n,h=-i/n;t||(o=-o,h=-h);const s=t?1:0,f=t?0:1;return{ax:M[0],az:M[1],dx:i/n,dz:a/n,ox:o,oz:h,L:n,mx:(M[0]+e[0])/2,mz:(M[1]+e[1])/2,uDir0:f,uDir1:s}}function _i(M,e,t,i,a){const n=[e,t];for(const c of i)c[2]>e&&c[2]<t&&n.push(c[2]),c[3]>e&&c[3]<t&&n.push(c[3]);n.sort((c,l)=>c-l);const o=n.filter((c,l)=>l===0||c-n[l-1]>.004);let h=null,s=0,f=null;const d=c=>{if(f)for(const[l,r]of f)a(l,r,s,c)};for(let c=0;c+1<o.length;c++){const l=o[c],r=o[c+1],u=(l+r)/2,y=i.filter(w=>w[2]<=u&&w[3]>=u).map(w=>[w[0],w[1]]).sort((w,v)=>w[0]-v[0]),x=[];let m=0;for(const[w,v]of y)w>m+.004&&x.push([m,w]),m=Math.max(m,v);M>m+.004&&x.push([m,M]);const p=x.map(w=>`${w[0].toFixed(3)}:${w[1].toFixed(3)}`).join("|");p!==h&&(d(l),h=p,s=l,f=x)}d(o[o.length-1])}function ke(M){let e=0;for(let t=0;t<M.length;t++){const i=M[t],a=M[(t+1)%M.length],n=M[(t+2)%M.length],o=(a[0]-i[0])*(n[1]-a[1])-(a[1]-i[1])*(n[0]-a[0]);if(Math.abs(o)<1e-6)continue;const h=Math.sign(o);if(e&&h!==e)return!1;e=h}return!0}function Wi(M,e){for(let t=0;t<M.length;t++){const i=M[t],a=M[(t+1)%M.length];if((i[0]-e[0])*(a[1]-e[1])-(i[1]-e[1])*(a[0]-e[0])<=0)return!1}return!0}function Tt(M){let e=0,t=[1,0];for(let i=0;i<M.length;i++){const a=M[i],n=M[(i+1)%M.length],o=n[0]-a[0],h=n[1]-a[1],s=Math.hypot(o,h);s>e&&(e=s,t=[o/s,h/s])}return t}function Oi(M){const e=Tt(M);let t=1/0,i=-1/0;for(const a of M){const n=-a[0]*e[1]+a[1]*e[0];t=Math.min(t,n),i=Math.max(i,n)}return i-t}function Jt(M,e){const t=M.length,i=[];for(let a=0;a<t;a++){const n=M[(a+t-1)%t],o=M[a],h=M[(a+1)%t],s=o[0]-n[0],f=o[1]-n[1],d=Math.hypot(s,f),c=h[0]-o[0],l=h[1]-o[1],r=Math.hypot(c,l);if(d<1e-6||r<1e-6)return null;const u=-f/d,y=s/d,x=-l/r,m=c/r;let p=u+x,w=y+m;const v=Math.hypot(p,w);v<.001?(p=u,w=y):(p/=v,w/=v);const g=Math.max(.35,p*u+w*y),b=Math.min(e/g,e*2.5,d*.45,r*.45);i.push([o[0]+p*b,o[1]+w*b])}return i}function bt(M,e){const t=M.length,i=[];for(let a=0;a<t;a++){const n=M[(a+t-1)%t],o=M[a],h=M[(a+1)%t],s=o[0]-n[0],f=o[1]-n[1],d=Math.hypot(s,f)||1e-6,c=h[0]-o[0],l=h[1]-o[1],r=Math.hypot(c,l)||1e-6,u=f/d,y=-s/d,x=l/r,m=-c/r;let p=u+x,w=y+m;const v=Math.hypot(p,w);v<.001?(p=u,w=y):(p/=v,w/=v);const g=Math.max(.4,p*u+w*y),b=Math.min(e/g,e*2.5);i.push([o[0]+p*b,o[1]+w*b])}return i}function Bi(M,e,t,i){const a=[];for(let n=0;n<M.length;n++){const o=M[n],h=M[(n+1)%M.length];a.push(o);const s=(o[0]-e[0])*t+(o[1]-e[1])*i,f=(h[0]-e[0])*t+(h[1]-e[1])*i;if(s>1e-6&&f<-1e-6||s<-1e-6&&f>1e-6){const d=s/(s-f);a.push([o[0]+(h[0]-o[0])*d,o[1]+(h[1]-o[1])*d])}}return a}function qi(M,e,t){const i=-t[1],a=t[0],n=s=>(s[0]-e[0])*i+(s[1]-e[1])*a,o=M.filter(s=>n(s)>=-1e-6),h=M.filter(s=>n(s)<=1e-6);return[o,h].filter(s=>s.length>=3&&Math.abs(Pt(s))>.1)}export{Ci as B,ne as D,Mt as G,Yt as K,q as M,vt as N,cn as T,We as U,sn as a,rn as b,nn as c,an as d,H as e,en as f,Rt as g,tn as h,Jt as i,Le as j,Tt as k,Ji as l,on as m,bt as o,fi as p,ln as r,Ht as t};
