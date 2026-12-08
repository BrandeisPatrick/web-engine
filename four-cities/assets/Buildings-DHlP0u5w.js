import{F as Z,P as W,W as yt,a as Xe}from"./FacadeTextures-Byzl5oZr.js";import{b as ye,s as Pt,c as Zt,r as te,a as Ee}from"./geom-CukmRfsG.js";import{R as Ze}from"./spatial-C5Xcn98a.js";import{a as Wt}from"./GBuffer-aJtQ9qTC.js";import{l as re}from"./Cutting-CsfFRafQ.js";import{_ as Ve}from"./preload-helper-DOQpaWYt.js";import{GLTFLoader as Ye}from"./GLTFLoader-kVTtTAdt.js";import{a as Qe}from"./BufferGeometryUtils-Cm1sGGAi.js";import{c as et,m as be}from"./noise-g5kHFeMn.js";import{dq as pe,V as qt,dC as Je,fp as ti,ad as ei,S as ve,em as ii,as as Te,at as Re,dz as Et,z as ge,G as ft,l as ni,f1 as Me,dR as oi,eu as si,i as _e,a as ke,dA as ai,cu as ri,f6 as li,C as Ot,df as Vt,el as ci,D as fi}from"./three.core-BG5Iv3B7.js";const Rt=[35,50,70,100,140,200,300],Yt=Rt[Rt.length-1],Ae=1<<20,ee=50,hi=.00117,ui=15,di=["Stone","BrickTrim","Concrete","PaintedMetal","DarkMetal","Aluminium","Timber","Glass","Canvas","Emissive","SignFace","Planting"],mi=/^(win-|atl-loft-window)/,pi=-.4,vi=/^sign-fascia$/;async function cn(y){const e=await fetch(`${y}building-kit.glb`);if(!e.ok)throw new Error(`loadBuildingKit: ${y}building-kit.glb: ${e.status}`);const t=new ti,[i,...o]=await Promise.all([e.arrayBuffer().then(gi),...["sheet_diff","sheet_nor","sheet_arm"].map(n=>t.loadAsync(`${y}${n}.jpg`))]);for(const n of o)n.flipY=!1,n.wrapS=n.wrapT=ei,n.anisotropy=4;return o[0].colorSpace=ve,i.sheet={map:o[0],normalMap:o[1],arm:o[2]},i}async function gi(y){const{MeshoptDecoder:e}=await Ve(async()=>{const{MeshoptDecoder:s}=await import("./meshopt_decoder.module-BkEQAzru.js");return{MeshoptDecoder:s}},[]),t=await new Ye().setMeshoptDecoder(e).parseAsync(y,"");t.scene.updateMatrixWorld(!0);const i={};let o=null;for(const s of t.scene.children){const[h,l="near"]=String(s.userData.name||s.name).split("."),f=[];let d=0;s.traverse(a=>{a.isMesh&&(f.push(a),o=o||a.material.map||null,a.geometry.computeBoundingBox(),d=Math.min(d,a.geometry.boundingBox.min.z))});const c=i[h]||={meta:s.userData,near:null,mid:null,far:null,pane:!1};l==="mid"&&(c.pane=mi.test(h)||!!s.userData.opening&&d>pi),c.face=vi.test(h),c[l]=f}for(const s of Object.values(i))for(const h of["near","mid","far"])s[h]&&(s[h]=xi(s[h],s.meta,s.pane,s.face));for(const s of Object.values(i))s.near&&s.mid&&yi(s.near,s.mid)&&(s.near=null);for(const[s,h]of Object.entries(i))(h.meta.mirror||s==="fe-stair")&&(i[`${s}~m`]={meta:h.meta,near:le(h.near,h.meta),mid:le(h.mid,h.meta),far:le(h.far,h.meta),pane:h.pane});for(const s of Object.values(i)){s.levels=[s.meta.family==="roof"?s.mid||s.near:s.near||s.mid];const h=s.unit=!!(s.meta.reveal||s.meta.opening);for(let l=1;l<Rt.length;l++)s.levels.push(Rt[l-1]>=ee&&(s.far||h)?s.far:s.mid&&wi(s.mid,Rt[l]*hi,s.levels[l-1]))}const n=Object.keys(i);return{pieces:i,names:n,index:Object.fromEntries(n.map((s,h)=>[s,h])),sheet:null}}const ie=(y,e,t)=>Array.isArray(e)&&t-e[0]-e[1]>.001?et((y-e[0])/(t-e[0]-e[1]),0,1):0;function xi(y,e,t,i){const o=[];for(const l of y){let f=di.indexOf(l.material.name);if(f===8&&e.name==="flower-box"&&(f=11),t&&f===7||i&&f===10)continue;const d=l.geometry.attributes,c=d.position.count,a=new ge;for(const[w,M]of[["position",3],["normal",3],["uv",2]]){const m=d[w],v=new Float32Array(c*M);if(m)for(let x=0;x<c;x++)for(let p=0;p<M;p++)v[x*M+p]=m.getComponent(x,p);a.setAttribute(w,new ft(v,M))}a.setIndex(l.geometry.index?Array.from(l.geometry.index.array):[...Array(c).keys()]),a.applyMatrix4(l.matrixWorld);const r=l.material.color,u=new Float32Array(c*3);for(let w=0;w<c;w++)u.set([r.r,r.g,r.b],w*3);a.setAttribute("color",new ft(u,3)),a.setAttribute("aMat",new ft(new Float32Array(c).fill(Math.max(0,f)),1)),o.push(a)}if(!o.length)return null;const n=Qe(o),s=n.attributes.position,h=new Float32Array(s.count*2);for(let l=0;l<s.count;l++)h[l*2]=ie(s.getX(l),e.sx,e.W),h[l*2+1]=ie(s.getY(l),e.sy,e.H);return n.setAttribute("aSt",new ft(h,2)),n.computeBoundingBox(),n}function wi(y,e,t){const i=y.index.array,o=y.attributes.position.array,n=o.length/3,s=new Int32Array(n).map((r,u)=>u),h=r=>{for(;s[r]!==r;)r=s[r]=s[s[r]];return r},l=new Map;for(let r=0;r<n;r++){const u=`${o[r*3].toFixed(4)},${o[r*3+1].toFixed(4)},${o[r*3+2].toFixed(4)}`;l.has(u)?s[h(r)]=h(l.get(u)):l.set(u,r)}for(let r=0;r<i.length;r+=3)s[h(i[r+1])]=h(i[r]),s[h(i[r+2])]=h(i[r]);const f=new Map;for(let r=0;r<n;r++){const u=h(r);let w=f.get(u);w||f.set(u,w=[1/0,1/0,1/0,-1/0,-1/0,-1/0]);for(let M=0;M<3;M++)w[M]=Math.min(w[M],o[r*3+M]),w[M+3]=Math.max(w[M+3],o[r*3+M])}const d=new Set;for(const[r,u]of f)[u[3]-u[0],u[4]-u[1],u[5]-u[2]].sort((w,M)=>w-M)[1]<e&&d.add(r);const c=[];for(let r=0;r<i.length;r+=3)d.has(h(i[r]))||c.push(i[r],i[r+1],i[r+2]);if(!c.length)return null;if(t&&c.length===t.index.count)return t;if(c.length===i.length)return y;const a=y.clone();return a.setIndex(c),a}function yi(y,e){const t=y.attributes.position.array,i=e.attributes.position.array;return t.length===i.length&&t.every((o,n)=>o===i[n])}function le(y,e){if(!y)return null;const t=y.clone(),i=t.attributes.position,o=t.attributes.normal,n=t.attributes.aSt,s=t.index.array;for(let h=0;h<i.count;h++)i.setX(h,e.W-i.getX(h)),o.setX(h,-o.getX(h)),n.setX(h,1-n.getX(h));for(let h=0;h<s.length;h+=3){const l=s[h+1];s[h+1]=s[h+2],s[h+2]=l}return t.computeBoundingBox(),t}function bi(y,e=""){return y.store?"shop":y.cat==="garage"?"garage":y.cat==="industrial"||y.win===Z.INDUSTRIAL?"industrial":y.cat==="res"||y.cat==="victorian"||/^(apartments|residential|house|detached|terrace|dormitory|semidetached_house)$/.test(e)?"res":"office"}function Mi(y){switch(y.win){case Z.PAIR:case Z.SMALL:return"win-double-hung";case Z.PUNCHED:return y.prewar?"win-double-hung":"win-punched-modern";case Z.CLASSIC:return"win-arched";case Z.RIBBON:return"win-ribbon";case Z.INDUSTRIAL:return"win-industrial";case Z.MODERN_RES:return"win-sliding-door";case Z.VICTORIAN:return"win-victorian";case Z.OFFICE_MODERN:return"win-punched-modern"}return null}function ki(y,e,t,i){return y==="shop"?[t<.05?"roller-shutter":t<.09?"service-door":t<.45?"display-bay":t<.62?"shop-bay-door":t<.8?"shop-bay-door~m":"restaurant-bay","display-bay"]:e?{office:i?["lobby-entrance","double-door-canopy","single-door-canopy","shop-bay-door"]:["double-door-canopy","single-door-canopy","shop-bay-door"],res:["stoop-door","double-door-canopy","single-door-canopy","shop-bay-door"],industrial:["loading-dock","garage-door"],garage:["garage-door"]}[y]:y==="industrial"?t<.35?["garage-door"]:t<.6?["win-industrial-door"]:[]:y==="office"&&t<.15?["blank-bay"]:[]}function Ai(y,e,t,i){const o=y.Wr||[y.W,y.W],n=y.Hr||[y.H,y.H],s=et(t,o[0],o[1]),h=et(i,n[0],n[1]);return s<=t+1e-6&&(y.Hr?h:e)<=i+1e-6?{W:s,H:h}:null}const Qt=(y,e,t,i,o)=>[e+(i-y.W)*ie(e,y.sx,y.W),t+(o-y.H)*ie(t,y.sy,y.H)],Bt=18;class De{constructor(){this.a=new Float32Array(Bt*256),this.n=0,this.box=[1/0,1/0,-1/0,-1/0],this.boxes=[]}put(e,t,i,o,n,s,h,l,f,d,c,a,r,u,w,M,m=1,v=1){if((this.n+1)*Bt>this.a.length){const p=new Float32Array(this.a.length*2);p.set(this.a),this.a=p}this.a.set([e,t,i,o,n,s,h,l,f,d,c,a,r,u,w,M,m,v],this.n++*Bt);const x=this.box;x[0]=Math.min(x[0],a),x[1]=Math.min(x[1],r),x[2]=Math.max(x[2],a),x[3]=Math.max(x[3],r)}}const pt=y=>y[0]*65536+y[1]*256+y[2],Se=`
attribute vec2 aSt; attribute float aMat; attribute vec4 iS; attribute vec3 iA; attribute vec3 iB; attribute vec3 iC;
uniform vec3 uKitEye; uniform float uKitMid;
varying float vMat; varying float vSeed; varying float vFade; varying vec3 vStripe; varying float vKx;`,Fe=`
transformed.x += iS.x * aSt.x; transformed.y += iS.y * aSt.y;
if (transformed.z < 0.0) transformed.z *= iS.z;
vMat = aMat; vSeed = abs(iS.w); vStripe = iC; vKx = transformed.x;
vFade = iS.w < 0.0 ? 1.0 - smoothstep(uKitMid - ${ui.toFixed(1)}, uKitMid, distance(instanceMatrix[3].xz, uKitEye.xz)) : 1.0;`,fn=Bt,Ce=`
if (vFade < 0.999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > vFade) discard;`;function Ii(y,e){const t={uKitEye:e.uKitEye,uKitMid:e.uKitMid,uLamp:{value:0},uNight:{value:0}},i=new ii({name:"building-kit",vertexColors:!0});y&&Object.assign(i,{map:y.map,normalMap:y.normalMap,aoMap:y.arm,roughnessMap:y.arm,metalnessMap:y.arm});const o="kM == 7 || kM == 9 || kM == 10";return i.onBeforeCompile=n=>{Object.assign(n.uniforms,t),n.vertexShader=n.vertexShader.replace("#include <common>",`#include <common>${Se}`).replace("#include <begin_vertex>",`#include <begin_vertex>${Fe}`).replace("#include <color_vertex>",`#include <color_vertex>
{ int k = int(aMat + 0.5); if (k == 0 || k == 2) vColor.rgb *= iA; else if (k == 1) vColor.rgb *= iC; else if (k == 3 || k == 5 || k == 6 || k == 8 || k == 10) vColor.rgb = iB * (k == 6 ? 0.85 : 1.0); }`),n.fragmentShader=n.fragmentShader.replace("#include <common>",`#include <common>
uniform float uLamp, uNight;
varying float vMat; varying float vSeed; varying float vFade; varying vec3 vStripe; varying float vKx;`).replace("#include <clipping_planes_fragment>",`#include <clipping_planes_fragment>${Ce}
int kM = int(vMat + 0.5);`).replace("#include <map_fragment>",`if (!(${o})) {
#include <map_fragment>
}`).replace("#include <color_fragment>",`#include <color_fragment>
if (kM == 7) diffuseColor.rgb = vec3(0.02, 0.025, 0.03);
#ifdef USE_MAP
if (kM == 8) diffuseColor.rgb = mix(diffuseColor.rgb, vStripe * texture2D(map, vMapUv).rgb, step(0.5, fract(vMapUv.x * 8.0 / 0.42))); // canvas: stripes of tint C 0.42 m wide across the awning (none where C is B)
#else
if (kM == 8) diffuseColor.rgb = mix(diffuseColor.rgb, vStripe, step(0.5, fract(vKx / 0.84)));
#endif`).replace("#include <roughnessmap_fragment>",`float roughnessFactor = kM == 7 ? 0.05 : kM == 5 ? 0.35 : kM == 3 || kM == 4 ? 0.5 : kM == 6 || kM == 10 ? 0.6 : 0.88;
#ifdef USE_ROUGHNESSMAP
if (!(${o})) roughnessFactor = texture2D(roughnessMap, vRoughnessMapUv).g; // the sheet's arm: absolute
#endif
${Wt.roughnessmap_fragment}`).replace("#include <metalnessmap_fragment>",`float metalnessFactor = kM == 5 ? 0.8 : kM == 4 ? 0.6 : kM == 3 ? 0.25 : 0.0;
#ifdef USE_METALNESSMAP
if (!(${o})) metalnessFactor = texture2D(metalnessMap, vMetalnessMapUv).b;
#endif
${Wt.metalnessmap_fragment}`).replace("#include <normal_fragment_maps>",`if (!(${o})) {
#include <normal_fragment_maps>
}`).replace("#include <aomap_fragment>",`if (!(${o})) {
#include <aomap_fragment>
}`).replace("#include <emissivemap_fragment>",`#include <emissivemap_fragment>
if (kM == 9) totalEmissiveRadiance += vec3(1.0, 0.82, 0.55) * uLamp;
if (kM == 7) totalEmissiveRadiance += vec3(1.0, 0.74, 0.46) * uNight * 0.6 * step(0.4, fract(vSeed * 7.31));`)},i.customProgramCacheKey=()=>"building-kit",i.userData.u=t,i}function zi(y){const e=new Te({depthPacking:Re});return e.onBeforeCompile=t=>{Object.assign(t.uniforms,{uKitEye:y.uKitEye,uKitMid:y.uKitMid}),t.vertexShader=t.vertexShader.replace("#include <common>",`#include <common>${Se}`).replace("#include <begin_vertex>",`#include <begin_vertex>${Fe}`),t.fragmentShader=t.fragmentShader.replace("#include <common>",`#include <common>
varying float vFade;`).replace("#include <clipping_planes_fragment>",`#include <clipping_planes_fragment>${Ce}`)},e.customProgramCacheKey=()=>"building-kit-depth",e}class hn{constructor({kit:e,uniforms:t}){this.kit=e,this.U=t,this.group=new pe,this.group.name="building-kit",this.material=Ii(e.sheet,t),this.depth=zi(t),this.plans=new Map,this.meshes=new Map;for(const[i,o]of Object.entries(e.pieces))o.levels.forEach((n,s)=>{n&&!this.meshes.has(n)&&this._mesh(i,s)});this.counts={plans:0,placements:0,instances:0,meshes:0,triangles:0},this._cam=new qt(1e9,0,0),this._t=0,this._dirty=!0,this._frame=0,this._shown=-3,this._sending=!1,t.uKitMid.value=Yt,t.uKitUnit.value=ee}add(e,t,i=null){t&&t.n&&(this.plans.set(e,{plan:t,lod:i,lv:0}),this._dirty=!0)}remove(e){this.plans.delete(e)&&(this._dirty=!0)}_mesh(e,t){const i=this.kit.pieces[e],o=i.levels[t],n=new Je(o,this.material,0);n.customDepthMaterial=this.depth,n.castShadow=Math.max(i.meta.out||0,i.meta.P||0)>=.3&&o===i.levels[0],n.receiveShadow=!0,n.frustumCulled=!1,n.matrixAutoUpdate=!1,n.visible=!1,n.name=`building-kit:${e}.${t}`,n.sets=[ce(32),ce(32)],n.front=0,n.n=0,n.diff=!1,fe(n),this.group.add(n),this.meshes.set(o,n)}update(e,t,i=0,o=0){const n=this.material.userData.u;n.uLamp.value=i>.05?i*6:0,n.uNight.value=o;for(const r of this.plans.values()){const u=r.lod?r.lod.getCurrentLevel():0;u!==r.lv&&(r.lv=u,this._dirty=!0)}if(this._t-=e,this._frame++,this._sending){if(this._send(e>0?Ae:1/0))return;this._show()}if(!this._dirty&&this._t>0&&this._cam.distanceToSquared(t)<16||this._frame-this._shown<3)return;this._t=.25,this._cam.copy(t),this._dirty=!1;for(const r of this.meshes.values())r.n=0,r.diff=!1;const{pieces:s,names:h}=this.kit,l=Rt.map(r=>r*r),f=Yt*Yt,d=Yt,c=ee*ee;let a=0;for(const{plan:r,lv:u}of this.plans.values()){if(u)continue;const w=r.box,M=r.a;if(a+=r.n,!(t.x<w[0]-d||t.x>w[2]+d||t.z<w[1]-d||t.z>w[3]+d))for(let m=0,v=0;m<r.n;m++,v+=Bt){const x=M[v+11]-t.x,p=M[v+12]-t.z,g=x*x+p*p;if(g>=f)continue;const b=h[M[v]],T=s[b],R=x*M[v+4]+p*M[v+5];if(T.unit&&g*g>=c*R*R)continue;let N=0;for(;g>=l[N];)N++;T.levels[N]&&this._put(M,v,this.meshes.get(T.levels[N]))}}this.counts.plans=this.plans.size,this.counts.placements=a,this._sending=!0,this._send(e>0?Ae:1/0)||this._show()}_send(e){for(const t of this.meshes.values()){const i=t.sets[t.front^1];if(i.lo>=i.hi)continue;const o=Math.min(i.hi-i.lo,Math.floor(e/Ie));if(o<1)return!0;for(const[n]of ne)i[n].addUpdateRange(i.lo*i[n].itemSize,o*i[n].itemSize),i[n].needsUpdate=!0;if(i.lo+=o,e-=o*Ie,t.visible=!0,i.lo<i.hi)return!0}return!1}_show(){this._sending=!1,this._shown=this._frame,this.U.uKitEye.value.copy(this._cam);let e=0,t=0,i=0;for(const o of this.meshes.values())(o.diff||o.n!==o.count)&&(o.front^=1,fe(o),o.count=o.n),o.visible=o.count>0,o.count&&(t++,e+=o.count,i+=o.count*o.geometry.index.count/3);Object.assign(this.counts,{instances:e,meshes:t,triangles:i})}_put(e,t,i){const o=i.n++,n=i.front^1;let s=i.sets[n];o>=s.cap&&(s=i.sets[n]=ce(s.cap*2,s,o),fe(i));const h=e[t+4],l=e[t+5],f=e[t+9],d=e[t+16],c=e[t+17],a=Li;a[0]=l*d,a[1]=0,a[2]=-h*d,a[3]=0,a[4]=0,a[5]=f,a[6]=0,a[7]=0,a[8]=h*c,a[9]=0,a[10]=l*c,a[11]=0,a[12]=e[t+1],a[13]=e[t+2],a[14]=e[t+3],a[15]=1,a[16]=e[t+6],a[17]=e[t+7],a[18]=e[t+8]/c,a[19]=e[t+10],he(a,20,e[t+13]),he(a,23,e[t+14]),he(a,26,e[t+15]),o>=i.count&&(i.diff=!0);const r=i.diff?null:i.sets[i.front];let u=!1;for(let w=0,M=0;w<5;w++){const m=Pi[w],v=s.a[w],x=r&&r.a[w];for(let p=o*m,g=p+m;p<g;p++,M++){const b=a[M];v[p]!==b&&(v[p]=b,u=!0),x&&x[p]!==b&&(i.diff=!0)}}u&&(s.lo=Math.min(s.lo,o),s.hi=Math.max(s.hi,o+1))}}const We=[["iS",4],["iA",3],["iB",3],["iC",3]],ne=[["im",16],...We],Pi=ne.map(([,y])=>y),Ie=116,Li=new Float32Array(29);function ce(y,e=null,t=0){const i={cap:y,lo:1/0,hi:0,a:[]};for(const[o,n]of ne)i[o]=new Et(new Float32Array(y*n),n),i.a.push(i[o].array);return e&&ne.forEach(([o,n],s)=>i.a[s].set(e.a[s].subarray(0,t*n))),i}function fe(y){const e=y.sets[y.front],t=y.sets[y.front^1],i=y.geometry;y.instanceMatrix=e.im,i.setAttribute("_im",t.im);for(const[o]of We)i.setAttribute(o,e[o]),i.setAttribute("_"+o,t[o])}function he(y,e,t){y[e]=Math.floor(t/65536)/255,y[e+1]=Math.floor(t/256)%256/255,y[e+2]=t%256/255}const q={WALL:0,WALLONLY:1,PANE:2,PLAIN:3,GRATE:4,SIGN:5,CLOCK:6,CURTAIN:7,LED:8},H=(y,e)=>y+64*e,Ni=`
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
`,Ei=`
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
`,Oe=`
#ifdef FACADE_RELIEF
attribute vec4 aRl; uniform vec3 uEye; uniform vec3 uKitEye; uniform float uKitMid;
#endif`,Be=`
#ifdef FACADE_RELIEF
if (aRl.z > 0.0) transformed.xz -= aRl.xy * 0.01 * smoothstep(0.75 * aRl.z, aRl.z, distance((modelMatrix * vec4(position, 1.0)).xyz, uEye));
if (aRl.w > 0.5 && uKitMid > 0.0 && distance((modelMatrix * vec4(position, 1.0)).xz + aRl.xy * 0.01, uKitEye.xz) < uKitMid) transformed = vec3(0.0);
#endif`,qe=`
if (wFl >= 4 && uKitUnit > 0.0 && (aPart > 0.5 || wFl >= 8)) {
  vec2 kq = (modelMatrix * vec4(iP.xyz, 1.0)).xz - uKitEye.xz;
  if (dot(kq, kq) < uKitUnit * abs(dot(kq, normalize((mat3(modelMatrix) * wO).xz)))) wOn = false;
}`;function Ti(y,e){const t=e?`
attribute vec4 iP; attribute vec4 iD; attribute vec4 iF; attribute vec4 iInfo; attribute vec3 iTint;
attribute vec2 aOff; attribute float aPart; uniform vec3 uKitEye; uniform float uKitUnit;`:`
attribute vec2 aFuv; attribute vec4 aInfo; attribute vec3 aTint; attribute float aWu; attribute vec2 aGy;
#ifdef FACADE_MASSING
attribute vec2 aSk;
#endif
${Oe}`;return y.replace("#include <common>",`#include <common>${t}
varying vec2 vFuv; varying vec2 vWuv; varying vec4 vInfo; varying vec3 vTint; varying vec3 vWPos; varying vec3 vWall;
#ifdef FACADE_MASSING
varying vec2 vSk;
#endif`).replace("#include <beginnormal_vertex>",e?`
vec3 wD = vec3(iD.x, 0.0, iD.y); vec3 wO = vec3(iD.y, 0.0, -iD.x);
vec3 objectNormal = wD * normal.x + vec3(0.0, normal.y, 0.0) + wO * normal.z;`:"vec3 objectNormal = vec3( normal );").replace("#include <begin_vertex>",e?`
int wFl = int(iInfo.y + 0.5);
bool wOn = aPart < 1.5 || (aPart < 2.5 ? (wFl & 2) != 0 : (wFl & 1) != 0);${qe}
float wZ = position.z * (aPart < 1.5 ? iP.w : 1.0);
vec3 transformed = wOn ? iP.xyz + wD * (position.x * iD.z + aOff.x) + vec3(0.0, position.y * iD.w + aOff.y, 0.0) + wO * wZ : iP.xyz;
vFuv = iF.xy + position.xy * iF.zw;
vInfo = aPart < 0.5 ? vec4(iInfo.x, -1.0, iInfo.z, ${H(W.PLAIN,q.PANE)}.0) : vec4(-1.0, -1.0, iInfo.z, iInfo.w);
vTint = iTint;
#ifdef FACADE_MASSING
vSk = vec2(0.0);
#endif`:`
vec3 transformed = vec3( position );${Be}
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
  if (vWall.z > 0.5 && abs(wn.y) < 0.7) vWuv.x = aWu;`} }`)}function Ri(y,e){const t=e?`
attribute vec4 iP; attribute vec4 iD; attribute vec4 iF; attribute vec4 iInfo;
attribute vec2 aOff; attribute float aPart; uniform vec3 uKitEye; uniform float uKitUnit;`:`
attribute vec2 aFuv; attribute vec4 aInfo;${Oe}`;return y.replace("#include <common>",`#include <common>${t}
varying vec2 vFuv; varying vec4 vInfo;`).replace("#include <begin_vertex>",e?`
vec3 wD = vec3(iD.x, 0.0, iD.y); vec3 wO = vec3(iD.y, 0.0, -iD.x);
int wFl = int(iInfo.y + 0.5);
bool wOn = aPart < 1.5 || (aPart < 2.5 ? (wFl & 2) != 0 : (wFl & 1) != 0);${qe}
float wZ = position.z * (aPart < 1.5 ? iP.w : 1.0);
vec3 transformed = wOn ? iP.xyz + wD * (position.x * iD.z + aOff.x) + vec3(0.0, position.y * iD.w + aOff.y, 0.0) + wO * wZ : iP.xyz;
vFuv = vec2(0.0); vInfo = vec4(0.0);`:`
vec3 transformed = vec3( position );${Be}
vFuv = aFuv; vInfo = vec4(aInfo.xy, aInfo.z * 0.001, aInfo.w);`)}const _i=`
{
  float fModeF = floor(vInfo.w / 64.0 + 0.001);
  if (fModeF > 3.5 && fModeF < 4.5) {
    float pat = vInfo.x; vec2 g = vFuv; float bar;
    if (pat < 0.5) { float bx = abs(fract(g.x / 0.12) - 0.5) * 0.12; bar = max(step(bx, 0.011), max(step(0.93, g.y), step(g.y, 0.05))); }
    else if (pat < 1.5) { float tv = abs(fract(g.y / 0.22) - 0.5) * 0.22; bar = max(step(tv, 0.035), max(step(g.x, 0.09), step(0.91, g.x))); }
    else { float tv = abs(fract(g.y / 0.3) - 0.5) * 0.3; bar = max(step(tv, 0.016), max(step(g.x, 0.11), step(0.89, g.x))); }
    if (bar < 0.5) discard;
  }
}`;function un(y,e,t={}){const i=new Array(16).fill(2);(e.sizes||[]).forEach((l,f)=>{f<16&&(i[f]=l||2)});const o={uAlb:{value:y.albedo},uDat:{value:y.data},uPA:{value:e.albedo},uPN:{value:e.normal},uPbrSize:{value:i},uNight:{value:0},uLitFrac:{value:.35},uWinGain:{value:1.3},uTime:{value:0},uClock:{value:17.85},uFd:{value:new ke(0,0,0,0)},uFd2:{value:new ke(0,0,0,0)},uEye:{value:new qt},uKitEye:{value:new qt(1e9,0,0)},uKitMid:{value:0},uKitUnit:{value:0}},n=(l,f=!1)=>{const d=new ci({roughness:1,metalness:0,ior:1.5,specularIntensity:1,envMapIntensity:1});return(t.massing||f)&&(d.defines={...t.massing?{FACADE_MASSING:""}:{},...f?{FACADE_RELIEF:""}:{}}),f&&(d.onBeforeRender=(c,a,r)=>{r.isPerspectiveCamera&&o.uEye.value.setFromMatrixPosition(r.matrixWorld)}),d.onBeforeCompile=c=>{Object.assign(c.uniforms,o),c.vertexShader=Ti(c.vertexShader,l),c.fragmentShader=c.fragmentShader.replace("#include <common>",`#include <common>
${Ni}`).replace("#include <map_fragment>",Ei).replace("#include <roughnessmap_fragment>","float roughnessFactor = fRough;"+Wt.roughnessmap_fragment).replace("#include <metalnessmap_fragment>","float metalnessFactor = fMetal;"+Wt.metalnessmap_fragment).replace("#include <normal_fragment_maps>",`{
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
}`)},d.customProgramCacheKey=()=>l?"roadster-facade-win-3":f?"roadster-facade-rel-3":"roadster-facade-3",d.shadowSide=fi,d.userData.uniforms=o,d},s=(l,f=!1)=>{const d=new Te({depthPacking:Re});return f&&(d.defines={FACADE_RELIEF:""}),d.onBeforeCompile=c=>{for(const a of["uEye","uKitEye","uKitMid","uKitUnit"])c.uniforms[a]=o[a];c.vertexShader=Ri(c.vertexShader,l),c.fragmentShader=c.fragmentShader.replace("#include <common>",`#include <common>
varying vec2 vFuv; varying vec4 vInfo;`).replace("#include <clipping_planes_fragment>",`#include <clipping_planes_fragment>
${l?"":_i}`)},d.customProgramCacheKey=()=>l?"roadster-facade-depth-win-3":f?"roadster-facade-depth-rel-3":"roadster-facade-depth-3",d},h={facade:n(!1),windows:n(!0),depth:s(!1),winDepth:s(!0),uniforms:o};return(t.massing||t.relief)&&(h.relief=n(!1,!0),h.reliefDepth=s(!1,!0)),h}function dn(y,e={}){const t=[y.facade,y.windows,y.relief].filter(Boolean),i=y.uniforms||t[0]&&t[0].userData.uniforms;i.uFd.value.set(e.dimRooms??.22,e.spill??.05,e.paneVariation??1,e.shades??.4),i.uFd2.value.set(e.weathering??1,e.grime??0,e.variety??0,0);for(const o of t)o.defines={...o.defines||{},FACADE_DETAIL:""},o.needsUpdate=!0;return i}class Mt{constructor(e=1024){this.n=0,this.ni=0,this.wall=null,this.occ=null,this._alloc(e,e*2)}_alloc(e,t){const i=(o,n,s)=>{const h=new n(s);return o&&h.set(o.subarray(0,Math.min(o.length,s))),h};this.pos=i(this.pos,Float32Array,e*3),this.nor=i(this.nor,Int8Array,e*3),this.fuv=i(this.fuv,Float32Array,e*2),this.info=i(this.info,Int16Array,e*4),this.tint=i(this.tint,Uint8Array,e*3),this.wu=i(this.wu,Float32Array,e),this.gy=i(this.gy,Int16Array,e*2),this.sk=i(this.sk,Uint8Array,e*2),this.idx=i(this.idx,Uint32Array,t),this.vcap=e,this.icap=t}v(e,t,i,o,n,s,h,l,f,d){this.n>=this.vcap&&this._alloc(this.vcap*2,this.icap);const c=this.n,a=this.pos,r=this.nor,u=this.fuv,w=this.info,M=this.tint;a[c*3]=e,a[c*3+1]=t,a[c*3+2]=i,r[c*3]=Math.round(o*127),r[c*3+1]=Math.round(n*127),r[c*3+2]=Math.round(s*127),u[c*2]=h,u[c*2+1]=l,w[c*4]=f[0],w[c*4+1]=f[1],w[c*4+2]=Math.round(f[2]*1e3),w[c*4+3]=f[3],M[c*3]=d[0],M[c*3+1]=d[1],M[c*3+2]=d[2];const m=this.wall;if(m){this.wu[c]=(m.u0+m.sg*((e-m.ax)*m.dx+(i-m.az)*m.dz))*m.k;const v=m.gy?m.gy(e,i):0;if(this.gy[c*2]=et(Math.round(v*20)+16384,1,32767),this.gy[c*2+1]=m.ao>-1e3?et(Math.round(m.ao*20)+16384,1,32767):0,m.sk){const x=et(((e-m.ax)*m.dx+(i-m.az)*m.dz)/m.L,0,1),p=m.sk;this.sk[c*2]=et(Math.round((p[0]+(p[2]-p[0])*x)*2),0,255),this.sk[c*2+1]=et(Math.round(p[1]+(p[3]-p[1])*x),1,255),this.hasSk=!0}else this.sk[c*2]=0,this.sk[c*2+1]=0}else this.wu[c]=0,this.gy[c*2]=0,this.gy[c*2+1]=0,this.sk[c*2]=0,this.sk[c*2+1]=0;return this.n++}tri(e,t,i){this.ni+3>this.icap&&this._alloc(this.vcap,this.icap*2);const o=this.pos,n=this.nor,s=o[e*3],h=o[e*3+1],l=o[e*3+2],f=o[t*3]-s,d=o[t*3+1]-h,c=o[t*3+2]-l,a=o[i*3]-s,r=o[i*3+1]-h,u=o[i*3+2]-l,w=d*u-c*r,M=c*a-f*u,m=f*r-d*a,v=this.idx;w*n[e*3]+M*n[e*3+1]+m*n[e*3+2]>=0?(v[this.ni++]=e,v[this.ni++]=t,v[this.ni++]=i):(v[this.ni++]=e,v[this.ni++]=i,v[this.ni++]=t)}quad(e,t,i,o){this.tri(e,t,i),this.tri(e,i,o)}q(e,t,i,o,n){const s=e.map((h,l)=>{const f=typeof n=="function"?n(h,l):n?n[l]:[0,0];return this.v(h[0],h[1],h[2],t[0],t[1],t[2],f[0],f[1],i,o)});this.quad(s[0],s[1],s[2],s[3])}poly(e,t,i,o,n){const s=e.map((h,l)=>{const f=typeof n=="function"?n(h,l):n?n[l]:[0,0];return this.v(h[0],h[1],h[2],t[0],t[1],t[2],f[0],f[1],i,o)});for(let h=1;h+1<s.length;h++)this.tri(s[0],s[h],s[h+1])}lift(e,t){if(!t)return;const i=this.pos;for(let o=e;o<this.n;o++)i[o*3+1]+=t}get tris(){return this.ni/3}pack(){const e=this.n;return{n:e,ni:this.ni,pos:this.pos.slice(0,e*3),nor:this.nor.slice(0,e*3),fuv:this.fuv.slice(0,e*2),info:this.info.slice(0,e*4),tint:this.tint.slice(0,e*3),wu:this.wu.slice(0,e),gy:this.gy.slice(0,e*2),sk:this.sk.slice(0,e*2),hasSk:!!this.hasSk,idx:this.idx.slice(0,this.ni)}}static from(e){return Object.assign(Object.create(Mt.prototype),e,{wall:null,vcap:e.n,icap:e.ni})}geometry(){if(!this.n)return null;const e=new ge,t=this.n,i=(o,n)=>o.length===n?o:o.slice(0,n);return e.setAttribute("position",new ft(i(this.pos,t*3),3)),e.setAttribute("normal",new ft(i(this.nor,t*3),3,!0)),e.setAttribute("aFuv",new ft(i(this.fuv,t*2),2)),e.setAttribute("aInfo",new ft(i(this.info,t*4),4,!1)),e.setAttribute("aTint",new ft(i(this.tint,t*3),3,!0)),e.setAttribute("aWu",new ft(i(this.wu,t),1)),e.setAttribute("aGy",new ft(i(this.gy,t*2),2,!1)),this.hasSk&&e.setAttribute("aSk",new ft(i(this.sk,t*2),2,!1)),e.setIndex(new ft(i(this.idx,this.ni),1)),e.computeBoundingSphere(),e.computeBoundingBox(),e}build(e,t="buildings"){const i=this.geometry();if(!i)return null;const o=new _e(i,e.facade);return o.customDepthMaterial=e.depth,this.occ&&this.occ.length&&(o.userData.occluders=new Float32Array(this.occ)),o.castShadow=!0,o.receiveShadow=!0,o.matrixAutoUpdate=!1,o.updateMatrix(),o.name=t,o}}const He=y=>y.near.n||y.wins.n||y.deck?y.rel.n:0;class Lt extends Mt{_alloc(e,t){const i=this.rl;super._alloc(e,t),this.rl=new Int16Array(e*4),i&&this.rl.set(i.subarray(0,Math.min(i.length,e*4)))}v(e,t,i,o,n,s,h,l,f,d){const c=super.v(e,t,i,o,n,s,h,l,f,d),a=this.rf,r=this.rl;if(a&&a.fd>0){const u=(e-a.ax)*a.ox+(i-a.az)*a.oz+.08;r[c*4]=Math.round(a.ox*u*100),r[c*4+1]=Math.round(a.oz*u*100),r[c*4+2]=Math.round(a.fd),r[c*4+3]=0}else this.kh?(r[c*4]=Math.round((this.kh[0]-e)*100),r[c*4+1]=Math.round((this.kh[1]-i)*100),r[c*4+2]=0,r[c*4+3]=1):r.fill(0,c*4,c*4+4);return c}geometry(){const e=super.geometry();return e&&e.setAttribute("aRl",new ft(this.rl.slice(0,this.n*4),4,!1)),e}static merge(e,t){const i=new Lt(e.n+t.n),o=e.n;i.ni=e.ni+t.ni,i._alloc(Math.max(e.n+t.n,1),Math.max(i.ni,1));for(const n of["pos","nor","fuv","info","tint","wu","gy","sk"]){const s=e[n].length/e.vcap;i[n].set(e[n].subarray(0,o*s)),i[n].set(t[n].subarray(0,t.n*s),o*s)}i.rl.set(t.rl.subarray(0,t.n*4),o*4),i.idx.set(e.idx.subarray(0,e.ni));for(let n=0;n<t.ni;n++)i.idx[e.ni+n]=t.idx[n]+o;return i.n=e.n+t.n,i.hasSk=e.hasSk||t.hasSk,i.occ=e.occ,i.shadowNi=e.ni,i}build(e,t){const i=super.build({facade:e.relief||e.facade,depth:e.reliefDepth||e.depth},t);if(i&&!this.shadowNi)i.castShadow=!1;else if(i&&this.shadowNi<this.ni){const o=i.geometry,n=this.shadowNi;i.onBeforeShadow=()=>{o.drawRange.count=n},i.onAfterShadow=()=>{o.drawRange.count=1/0}}return i}}class mn{constructor(e,t=2){let i=1/0,o=1/0,n=-1/0,s=-1/0;const h=e.filter(f=>f&&f.mh<.5);for(const f of h)for(const d of f.outer)i=Math.min(i,d[0]),n=Math.max(n,d[0]),o=Math.min(o,d[1]),s=Math.max(s,d[1]);h.length||(i=o=0,n=s=1);const l=this.R=new Ze(i-2,o-2,n+2,s+2,t);l.data=new Int16Array(l.w*l.h).fill(-32768),this.B=24,this.cells=new Map,this.list=h,h.forEach((f,d)=>{f.top=f.base+f.h,l.fillPolygon([f.outer,...f.holes],Math.round(f.top*10),"max");const c=te(f.outer);f.bb=c;for(let a=Math.floor(c.minZ/this.B);a<=Math.floor(c.maxZ/this.B);a++)for(let r=Math.floor(c.minX/this.B);r<=Math.floor(c.maxX/this.B);r++){const u=r*65536+a;let w=this.cells.get(u);w||this.cells.set(u,w=[]),w.push(d)}})}top(e,t){const i=this.R.idx(e,t),o=i<0?-32768:this.R.data[i];return o===-32768?-1/0:o/10}exactTop(e,t){const i=this.cells.get(Math.floor(e/this.B)*65536+Math.floor(t/this.B));let o=-1/0;if(i)for(const n of i){const s=this.list[n],h=s.bb;s.top>o&&e>=h.minX&&e<=h.maxX&&t>=h.minZ&&t<=h.maxZ&&Ee(e,t,s.outer,s.holes)&&(o=s.top)}return o}}class Ge{constructor(){this.n=0,this.cap=256,this.P=new Float32Array(1024),this.D=new Float32Array(1024),this.F=new Float32Array(1024),this.I=new Float32Array(1024),this.T=new Uint8Array(768)}add(e,t,i,o,n,s,h,l,f,d,c,a,r,u,w,M,m){if(this.n>=this.cap){const x=(p,g)=>{const b=new p.constructor(this.cap*2*g);return b.set(p),b};this.P=x(this.P,4),this.D=x(this.D,4),this.F=x(this.F,4),this.I=x(this.I,4),this.T=x(this.T,3),this.cap*=2}const v=this.n++;this.P.set([e,t,i,o],v*4),this.D.set([n,s,h,l],v*4),this.F.set([f,d,c,a],v*4),this.I.set([r,u,w,M],v*4),this.T.set(m,v*3)}lift(e,t){if(t)for(let i=e;i<this.n;i++)this.P[i*4+1]+=t}build(e,t){if(!this.n)return null;const i=new ai;for(const a of["position","normal","aOff","aPart"])i.setAttribute(a,t.getAttribute(a));i.setIndex(t.getIndex());const o=this.n;i.setAttribute("iP",new Et(this.P.slice(0,o*4),4)),i.setAttribute("iD",new Et(this.D.slice(0,o*4),4)),i.setAttribute("iF",new Et(this.F.slice(0,o*4),4)),i.setAttribute("iInfo",new Et(this.I.slice(0,o*4),4)),i.setAttribute("iTint",new Et(this.T.slice(0,o*3),3,!0)),i.instanceCount=o;let n=1/0,s=1/0,h=1/0,l=-1/0,f=-1/0,d=-1/0;for(let a=0;a<o;a++){const r=this.P[a*4],u=this.P[a*4+1],w=this.P[a*4+2],M=Math.max(this.D[a*4+2],this.D[a*4+3])+1;n=Math.min(n,r-M),l=Math.max(l,r+M),s=Math.min(s,u-1),f=Math.max(f,u+M),h=Math.min(h,w-M),d=Math.max(d,w+M)}i.boundingBox=new ri(new qt(n,s,h),new qt(l,f,d)),i.boundingSphere=i.boundingBox.getBoundingSphere(new li);const c=new _e(i,e.windows);return c.customDepthMaterial=e.winDepth,c.castShadow=!0,c.receiveShadow=!0,c.matrixAutoUpdate=!1,c.updateMatrix(),c.name="building-windows",c}}let ue=null;function Ue(){if(ue)return ue;const y=[],e=[],t=[],i=[],o=[],n=(f,d,c,a,r,u,w)=>(y.push(f,d,c),e.push(a[0],a[1],a[2]),t.push(r,u),i.push(w),y.length/3-1),s=(f,d,c,a,r)=>{const u=k=>[y[k*3]+t[k*2]*.3,y[k*3+1]+t[k*2+1]*.3,y[k*3+2]],w=u(f),M=u(d),m=u(c),v=M[0]-w[0],x=M[1]-w[1],p=M[2]-w[2],g=m[0]-w[0],b=m[1]-w[1],T=m[2]-w[2],R=x*T-p*b,N=p*g-v*T,I=v*b-x*g;R*r[0]+N*r[1]+I*r[2]>=0?o.push(f,c,d,f,a,c):o.push(f,d,c,f,c,a)};{const f=[0,0,1];s(n(0,0,-1,f,0,0,0),n(1,0,-1,f,0,0,0),n(1,1,-1,f,0,0,0),n(0,1,-1,f,0,0,0),f)}{const f=[1,0,0];s(n(0,0,0,f,0,0,1),n(0,0,-1,f,0,0,1),n(0,1,-1,f,0,0,1),n(0,1,0,f,0,0,1),f)}{const f=[-1,0,0];s(n(1,0,0,f,0,0,1),n(1,0,-1,f,0,0,1),n(1,1,-1,f,0,0,1),n(1,1,0,f,0,0,1),f)}{const f=[0,1,0];s(n(0,0,0,f,0,0,1),n(1,0,0,f,0,0,1),n(1,0,-1,f,0,0,1),n(0,0,-1,f,0,0,1),f)}{const f=[0,-1,0];s(n(0,1,0,f,0,0,1),n(1,1,0,f,0,0,1),n(1,1,-1,f,0,0,1),n(0,1,-1,f,0,0,1),f)}const h=(f,d,c,a,r,u,w,M)=>{const m=(x,p,g,b,T)=>n(x,f,b,T,p,g,w);let v;M.includes("t")&&(v=[0,1,0],s(m(0,-u,c,r,v),m(1,u,c,r,v),m(1,u,c,a,v),m(0,-u,c,a,v),v)),v=[0,0,1],s(m(0,-u,d,r,v),m(1,u,d,r,v),m(1,u,c,r,v),m(0,-u,c,r,v),v),M.includes("b")&&(v=[0,-1,0],s(m(0,-u,d,r,v),m(1,u,d,r,v),m(1,u,d,a,v),m(0,-u,d,a,v),v))};h(0,-.1,.025,-.05,.075,.07,2,"tb"),h(1,0,.2,0,.055,.06,3,"b");const l=new ge;return l.setAttribute("position",new Vt(y,3)),l.setAttribute("normal",new Vt(e,3)),l.setAttribute("aOff",new Vt(t,2)),l.setAttribute("aPart",new Vt(i,1)),l.setIndex(o),ue=l,l}const Ke=20,$e=(y,e,t)=>new Ot().setRGB(y,e,t,ve);function Ht(y){return[et(Math.round(y.r*255),0,255),et(Math.round(y.g*255),0,255),et(Math.round(y.b*255),0,255)]}const pn=(y,e,t)=>Ht($e(y,e,t)),J=(y,e)=>y[Math.min(y.length-1,Math.floor(e*y.length))];function ze(y){if(!y||typeof y!="string")return null;const e=y.trim().toLowerCase().replace(/\s+/g,"");if(/^#([0-9a-f]{3}|[0-9a-f]{6})$/.test(e)||Ot.NAMES&&e in Ot.NAMES)try{const t=new Ot;return t.setStyle(e,ve),t}catch{return null}return null}const nt={brickRed:[[1,.96,.94],[.92,.86,.82],[1,.9,.86],[.86,.8,.76],[1,1,1]],brickPaint:[[.97,.96,.92],[.92,.88,.8],[.78,.8,.8],[.66,.7,.62],[.93,.85,.72],[.74,.62,.55],[.58,.6,.63]],stone:[[.98,.93,.84],[.93,.88,.78],[.86,.82,.74],[1,.97,.9],[.8,.77,.72],[.94,.88,.82]],concrete:[[.86,.86,.84],[.76,.76,.75],[.66,.66,.66],[.92,.91,.88],[.8,.78,.74]],stucco:[[1,.96,.88],[.97,.9,.78],[.9,.93,.95],[1,.92,.84],[.92,.96,.9],[1,1,.98],[.96,.85,.72],[.98,.86,.8]],victorian:[[.62,.74,.86],[.96,.88,.62],[.72,.84,.72],[.96,.78,.76],[.98,.97,.94],[.78,.78,.8],[.6,.66,.58],[.86,.7,.86],[.95,.83,.62]],white:[[.98,.98,.97],[.93,.93,.91],[.86,.87,.88],[.95,.92,.86]],roof:[[.5,.5,.5],[.38,.38,.39],[.62,.61,.58],[.3,.3,.32],[.88,.88,.86],[.72,.72,.7]],pitched:[[.86,.86,.88],[1,.62,.48],[.62,.62,.66],[.9,.78,.66]],glass:[[.56,.7,.84],[.55,.76,.72],[.46,.48,.52],[.66,.58,.48],[.74,.8,.86],[.5,.62,.74]],sign:[[.62,.1,.08],[.1,.22,.48],[.82,.62,.12],[.08,.36,.2],[.9,.9,.86],[.06,.06,.07],[.42,.12,.34],[.86,.32,.08]],awning:[[.55,.1,.1],[.08,.26,.18],[.12,.18,.36],[.08,.08,.09],[.66,.5,.2],[.8,.78,.72],[.42,.08,.2]]},F=(y,e=1)=>Ht($e(y[0]*e,y[1]*e,y[2]*e)),Di={masonry:[[.93,.9,.8],[.95,.95,.92],[.88,.84,.72],[.93,.9,.8],[.18,.26,.2]],office:[[.3,.24,.17],[.24,.19,.14],[.1,.1,.1],[.72,.73,.75],[.3,.24,.17]],res:[[.95,.95,.92],[.9,.86,.74],[.2,.32,.24],[.18,.24,.38],[.45,.16,.13],[.55,.57,.55]],industrial:[[.32,.4,.35],[.12,.12,.12],[.5,.52,.51]]},Si=(y,e)=>e==="industrial"||e==="garage"?"industrial":y.prewar?"masonry":y.cat==="victorian"||e==="res"?"res":"office",st=(y,e)=>{let t=(Math.floor(y*4294967296)^Math.imul(e+1,2654435761))>>>0;return t=Math.imul(t^t>>>15,739982445),t=Math.imul(t^t>>>12,695872825),((t^t>>>15)>>>0)/4294967296},Fi={bulkhead:"roof-stair-bulkhead","cooling-tower":"roof-cooling-tower",hvac:"roof-air-handler",overrun:"roof-lift-overrun",hatch:"roof-hatch",tank:"roof-water-tank",antenna:"roof-antenna-mast",skylight:"roof-skylight"},Pe=F([.6,.61,.6]),Ci=pt(Ht({r:.92,g:.9,b:.86})),Wi={put(){},get boxes(){return[]}},Oi=F([.62,.61,.58]),Bi=.05,qi=[[.8,.8,.82],[.08,.08,.09],[.52,.53,.55],[.5,.07,.06],[.1,.18,.38],[.92,.92,.9],[.24,.26,.29]],At=1,It=2,Nt=4,Le=8;function Hi(y,e,t){const i=t();return y.curtain?i<.5?"fins":i<.82?"shades":null:y.cat==="office"?y.win===Z.RIBBON?"ribbon":y.win===Z.VERTICAL||y.win===Z.OFFICE_MODERN&&i<.6?"eggcrate":"precast":y.cat==="res"?e>9&&(y.balconies||i<.55)?"balcony":"bands":y.cat==="masonry"?y.pbr===W.STUCCO_A||y.pbr===W.STUCCO_B?"bands":"piers":y.cat==="industrial"?"columns":null}const oe={oldProb:()=>.4,victorianProb:()=>.3,namedRe:/building|hotel|bank|exchange|hall|church|theat|temple|club|lodge|house|cathedral|mission/i};function vn(y,e,t,i,o,n=oe){return je(y,e,t,i,o,{...oe,...n||{}})}function je(y,e,t,i,o,n=oe){const s=n.storeProb||{},h=y.t||"yes",l=(y.m||"").toLowerCase(),f=String(y.n||""),d=i(),c=i(),a=i(),r=/^(apartments|residential|house|detached|terrace|dormitory|hostel|semidetached_house)$/.test(h),u=/^(office|commercial|hotel|government|bank|mixed_use|university|public|data_center)$/.test(h),w=/^(industrial|warehouse|service|garage|garages|shed|hangar|storage_tank|manufacture|transportation|train_station)$/.test(h),M=s.anyType&&!/^(garage|garages|shed|roof|carport|parking|industrial|warehouse)$/.test(h)||/^(commercial|retail|mixed_use|yes|hotel|apartments|office)$/.test(h),m={cat:"modern",win:Z.PUNCHED,store:!1,pbr:W.CONCRETE_PANEL,tint:F([.85,.85,.83]),trimPbr:W.STUCCO_B,trimTint:F([.9,.88,.84]),basePbr:-1,baseTint:null,roofPbr:W.ROOF_TAR,roofTint:F(J(nt.roof,i())),bayW:3.2,floorH:3.6,prewar:!1,curtain:!1,glassVariant:0,glassTint:null,sill:!0,lintel:!1,depth:.14,cornice:!1,courses:0,fireEscape:!1,balconies:!1,bays:!1,water:!1},v=o?n.oldProb(o.xb,o.zb):.4,x=n.namedRe.test(f),p=e<95&&!/glass|mirror/.test(l)&&(a<v||x&&e<70&&a<.85);if(y.water)Object.assign(m,{cat:"industrial",win:-1,pbr:W.METAL,tint:F([.8,.8,.8]),floorH:6,sill:!1});else if(/glass|mirror/.test(l)||!p&&(e>=60&&d<.6||e>=28&&u&&d<.35||e>=28&&d<.12))Object.assign(m,{cat:"glass",curtain:!0,win:-1,bayW:1.5,floorH:3.9,glassVariant:Math.floor(c*4),glassTint:F(J(nt.glass,i()))});else if(h==="parking")Object.assign(m,{cat:"garage",win:Z.GARAGE,pbr:W.CONCRETE_ROUGH,tint:F(J(nt.concrete,c)),floorH:3.1,sill:!1,depth:.5});else if(h==="roof"||h==="carport"||h==="bridge"||h==="pavilion"||h==="tent")Object.assign(m,{cat:"shed",win:-1,pbr:W.METAL,tint:F([.82,.82,.8]),sill:!1});else if(w&&!/brick/.test(l)){const R=c<.4;Object.assign(m,{cat:"industrial",win:Z.INDUSTRIAL,pbr:R?W.METAL:c<.75?W.CONCRETE_ROUGH:W.BRICK_RED,tint:F(J(nt.concrete,a)),floorH:4.5,bayW:4})}else if(p||/brick|stone|sandstone|granite|marble|limestone/.test(l))if(m.prewar=!0,m.cornice=e>7,m.courses=e>14?1:0,m.lintel=!0,m.depth=.26,m.floorH=3.7,e<=16.5&&(r||h==="house"||h==="yes"&&t<320)&&d<(o?n.victorianProb(o.xb,o.zb):.3))Object.assign(m,{cat:"victorian",win:Z.VICTORIAN,pbr:W.WOOD_SIDING,tint:F(J(nt.victorian,c)),trimPbr:W.PLAIN,trimTint:F([.96,.95,.92]),bayW:2.3,floorH:3.3,depth:.16,bays:!0,courses:0});else if(/brick/.test(l)||d<.42){const N=i();Object.assign(m,{cat:"masonry",pbr:N<.6?W.BRICK_RED:N<.78?W.BRICK_DARK:W.BRICK_PAINTED,win:w?Z.INDUSTRIAL:J([Z.PUNCHED,Z.PAIR,Z.PUNCHED,Z.SMALL,Z.CLASSIC],c),trimPbr:W.CONCRETE_PANEL,trimTint:F(J(nt.stone,a)),floorH:3.5,bayW:w?4:3}),m.tint=m.pbr===W.BRICK_PAINTED?F(J(nt.brickPaint,i())):F(J(nt.brickRed,i())),m.fireEscape=e>=11&&e<=46&&i()<.75}else d<.78?Object.assign(m,{cat:"masonry",pbr:i()<.55?W.CONCRETE_PANEL:W.GRANITE,tint:F(J(nt.stone,c)),win:J([Z.CLASSIC,Z.PUNCHED,Z.CLASSIC,Z.PAIR],i()),trimPbr:W.CONCRETE_PANEL,trimTint:F(J(nt.stone,a),1.05),basePbr:W.GRANITE,baseTint:F([.55,.52,.5]),courses:e>20?2:1}):Object.assign(m,{cat:"masonry",pbr:i()<.5?W.STUCCO_A:W.STUCCO_B,tint:F(J(nt.stucco,c)),win:J([Z.PAIR,Z.SMALL,Z.PUNCHED],i()),trimTint:F([.96,.95,.92]),floorH:3.3});else if(r||e<60&&d<.3){const R=i()<.7;Object.assign(m,R?{cat:"res",win:Z.MODERN_RES,pbr:i()<.5?W.STUCCO_B:W.CONCRETE_PANEL,tint:F(J(nt.white,c)),floorH:3.1,bayW:3.4,balconies:e>9&&i()<.55,sill:!1,depth:.12}:{cat:"res",win:J([Z.PAIR,Z.SMALL],c),pbr:i()<.5?W.STUCCO_A:W.BRICK_PAINTED,tint:F(J(nt.stucco,a)),floorH:3,bayW:3.2,depth:.16})}else{const R=i();Object.assign(m,{cat:"office",pbr:R<.5?W.CONCRETE_PANEL:R<.8?W.CONCRETE_ROUGH:W.GRANITE,tint:F(J(nt.concrete,c)),win:J([Z.RIBBON,Z.OFFICE_MODERN,Z.VERTICAL,Z.PUNCHED,Z.OFFICE_MODERN],a),floorH:3.8,depth:.14,sill:!1}),m.win===Z.VERTICAL&&(m.depth=.32)}m.store=M&&e>3.6&&!y.mh&&!y.water&&!m.curtain&&m.cat!=="garage"&&m.cat!=="shed"&&m.cat!=="industrial"&&(m.prewar||m.cat==="office"||m.cat==="res"?i()<(m.prewar?s.prewar??.85:s.other??.55):!1),m.curtain&&(m.store=e>20&&i()<(s.curtain??.4)),y.lv>0&&e/y.lv>2.6&&e/y.lv<6&&(m.floorH=e/y.lv);const g=ze(y.c);if(g&&!m.curtain){const R=new Ot().setRGB(m.tint[0]/255,m.tint[1]/255,m.tint[2]/255).lerp(g,.6);m.tint=Ht(R)}const b=ze(y.rc);b?m.roofTint=Ht(b):(m.cat==="res"||m.curtain)&&(m.roofTint=F(J([[.88,.88,.86],[.5,.5,.5],[.66,.66,.64]],i())));const T=.93+i()*.12;return m.tint=m.tint.map(R=>et(Math.round(R*T),0,255)),n.walkupEscapes&&m.cat==="masonry"&&m.prewar&&e>=11&&e<=30&&a<n.walkupEscapes&&(m.fireEscape=!0),m}class Gi{constructor(e,t={}){if(this.region=e,this.style={...oe,...t.style||{}},this.groundAt=t.groundAt||null,this.lowered=t.lowered||null,this.streetAt=t.streetAt||null,this.roadAt=t.roadAt||null,this.offset=t.offset||{x:0,z:0},this.foundation=this.groundAt?1:0,[this.bnx,this.bnz]=t.baseGrid||[2,2],[this.dnx,this.dnz]=t.detailGrid||[4,4],this.lodDist=t.lodDist||700,this.maxWindows=t.maxWindows??7e4,this.detailFloors=t.detailFloors??6,this.nearDetail=t.nearDetail!==!1,this.heights=t.heights||null,this.roofKit=t.roofKit||null,this.kit=(this.style.massing===!0||this.style.kit==="upper")&&t.kit?t.kit:null,this.base=[],this.cells=[],t.grid!==!1)for(let i=0;i<this.bnx*this.bnz+4;i++)this.base.push(new Mt(4096));if(t.grid!==!1)for(let i=0;i<this.dnz;i++)for(let o=0;o<this.dnx;o++)this.cells.push({near:new Mt(2048),far:new Mt(1024),wins:new Ge,rel:new Lt(1024),kit:this.kit?new De:null,cx:e.minX+(o+.5)*(e.maxX-e.minX)/this.dnx,cz:e.minZ+(i+.5)*(e.maxZ-e.minZ)/this.dnz});this.colliders=[],this.count=0,this.skipped=0,this.detailed=0,this.windowCount=0,this.samples=[],this._v2=i=>new ni(i[0],i[1])}inRegion(e,t){const i=this.region;return e>=i.minX&&e<=i.maxX&&t>=i.minZ&&t<=i.maxZ}baseIndex(e,t){const i=this.region;if(this.inRegion(e,t)){const l=et(Math.floor((e-i.minX)/(i.maxX-i.minX)*this.bnx),0,this.bnx-1);return et(Math.floor((t-i.minZ)/(i.maxZ-i.minZ)*this.bnz),0,this.bnz-1)*this.bnx+l}const o=(i.minX+i.maxX)/2,n=(i.minZ+i.maxZ)/2,s=e-o,h=t-n;return this.bnx*this.bnz+(Math.abs(s)>Math.abs(h)?s>0?0:1:h>0?2:3)}cellIndex(e,t){const i=this.region,o=et(Math.floor((e-i.minX)/(i.maxX-i.minX)*this.dnx),0,this.dnx-1);return et(Math.floor((t-i.minZ)/(i.maxZ-i.minZ)*this.dnz),0,this.dnz-1)*this.dnx+o}cellCentre(e){const t=this.region,i=e%this.dnx,o=Math.floor(e/this.dnx);return[t.minX+(i+.5)*(t.maxX-t.minX)/this.dnx,t.minZ+(o+.5)*(t.maxZ-t.minZ)/this.dnz]}baseFor(e,t){const i=this.region;if(this.inRegion(e,t)){const f=et(Math.floor((e-i.minX)/(i.maxX-i.minX)*this.bnx),0,this.bnx-1),d=et(Math.floor((t-i.minZ)/(i.maxZ-i.minZ)*this.bnz),0,this.bnz-1);return this.base[d*this.bnx+f]}const o=(i.minX+i.maxX)/2,n=(i.minZ+i.maxZ)/2,s=e-o,h=t-n,l=Math.abs(s)>Math.abs(h)?s>0?0:1:h>0?2:3;return this.base[this.bnx*this.bnz+l]}cellFor(e,t){const i=this.region,o=et(Math.floor((e-i.minX)/(i.maxX-i.minX)*this.dnx),0,this.dnx-1),n=et(Math.floor((t-i.minZ)/(i.maxZ-i.minZ)*this.dnz),0,this.dnz-1);return this.cells[n*this.dnx+o]}isStreet(e,t){return this.streetAt?!!this.streetAt(e,t):!0}footprint(e){if(e._lm)return null;const t=ye(e.p);if(!t)return null;let i=Number(e.h);(!isFinite(i)||i<=0)&&(i=10),i=et(i,2.5,600);let o=Number(e.mh)||0;o=et(o,0,i-1);const n=Pt(t)>0?t:t.slice().reverse(),s=(e.hl||[]).map(d=>ye(d)).filter(d=>d&&Math.abs(Pt(d))>2).map(d=>Pt(d)<0?d:d.slice().reverse()),h=Math.abs(Pt(n))-s.reduce((d,c)=>d+Math.abs(Pt(c)),0);if(h<3)return null;const l=Zt(n);o>0&&this.lowered&&this.lowered(l[0],l[1])&&(o=Bi);let f=0;if(this.groundAt){f=1/0;for(let d=0;d<n.length;d++){const c=n[d],a=n[(d+1)%n.length],r=Math.max(1,Math.ceil(Math.hypot(a[0]-c[0],a[1]-c[1])/2.5));for(let u=0;u<r;u++)f=Math.min(f,this.groundAt(c[0]+(a[0]-c[0])*u/r,c[1]+(a[1]-c[1])*u/r))}Number.isFinite(f)||(f=0)}return{outer:n,holes:s,h:i,mh:o,area:h,c:l,base:f}}add(e,t,i=null){if(this.lastDetailed=!1,e._lm)return!1;const o=i||this.footprint(e);if(!o)return this.skipped++,!1;const{outer:n,holes:s,h,mh:l,area:f,c:d,base:c}=o,a=je(e,h,f,t,{xb:d[0]+this.offset.x,zb:d[1]+this.offset.z},this.style),r=t(),u=this.baseFor(d[0],d[1]),w=this.style.massing===!0,M=w?be(r*4294967296>>>0^2654435769):null;w&&!a.curtain&&a.cat!=="garage"&&h>5&&/parking|\bdeck\b|\bgarage\b/i.test(String(e.n||""))&&!/^(house|apartments|residential|dormitory)$/.test(e.t||"")&&Object.assign(a,{cat:"garage",win:Z.GARAGE,pbr:W.CONCRETE_ROUGH,tint:F(J(nt.concrete,M())),floorH:3.1,sill:!1,depth:.5,store:!1,prewar:!1,cornice:!1,courses:0,fireEscape:!1,balconies:!1,bays:!1});const m=w&&!e.lod&&l<.5&&h<14&&f<400&&(a.cat==="victorian"||(a.cat==="res"||a.cat==="masonry")&&a.win!==Z.MODERN_RES&&/^(house|detached|terrace|semidetached_house|residential|bungalow)$/.test(e.t||"")),v=Math.max(1,Math.round(h/a.floorH)),x=h/v,p=Math.floor(r*4);let g=(e.r||(m&&h>=4.5&&n.length<=8?n.length===4&&M()<.35?"hipped":"gabled":"")).toLowerCase(),b=0;const T=Ne(n),R=Xi(n);if(g&&g!=="flat"){if(/^(pyramidal|cone|dome|onion|round)$/.test(g)){const U=h-l>2.2*Math.sqrt(f);b=Number(e.rh)>0?Number(e.rh):U?(h-l)*.85:et(.45*Math.sqrt(f),1.5,(h-l)*.6),(!ji(n,d)||s.length)&&(g="",b=0)}else/^(gabled|hipped|half-hipped|gambrel|mansard|saltbox|quadruple_saltbox|side_hipped)$/.test(g)&&T&&!s.length?b=Number(e.rh)>0?Number(e.rh):et(.32*R,1.2,7):g==="skillion"&&!s.length?b=Number(e.rh)>0?Number(e.rh):et(.15*R,.8,3):g="";b=Math.min(b,(h-l)*.9),m&&!e.r&&(b=Math.min(b,h-3,4))}else g="";const N=h-b;let I=n,k=null;if(g&&/^(gabled|half-hipped|gambrel|saltbox|side_hipped)$/.test(g)||g&&/^(hipped|mansard|quadruple_saltbox)$/.test(g)&&n.length!==4){const U=Tt(n),j=-U[1],it=U[0];let ot=0;for(const lt of n)ot=Math.max(ot,Math.abs((lt[0]-d[0])*j+(lt[1]-d[1])*it));ot<.5?g="":(I=Zi(n,d,j,it),k=(lt,ht)=>N+b*(1-Math.abs((lt-d[0])*j+(ht-d[1])*it)/ot),g="gabled")}else if(g==="skillion"){const U=Tt(n),j=-U[1],it=U[0];let ot=1/0,lt=-1/0;for(const ht of n){const rt=(ht[0]-d[0])*j+(ht[1]-d[1])*it;ot=Math.min(ot,rt),lt=Math.max(lt,rt)}lt-ot<.5?g="":k=(ht,rt)=>N+b*(((ht-d[0])*j+(rt-d[1])*it-ot)/(lt-ot))}g||(b=0);const A=g?N:h,z=w&&!e.lod&&!g&&l<.5,P=!g&&h-l>7&&f>60&&e.t!=="roof"&&a.cat!=="shed"?(w?a.curtain&&h>=60?et(h*.035,3,9):et(.9+h*.006,1,2.2):et(.6+h*.004,.7,1.6))*(e.lod?.8:1):0,E=!e.lod&&this.inRegion(d[0],d[1])?this.cellFor(d[0],d[1]):null;let L=!1;const D={est:0},_=w&&E&&l<.5,S=_&&a.cat==="garage"&&!g&&v>=2,C=_&&!g?Hi(a,h,M):null;if(E&&!a.curtain&&a.win>=0&&!g&&!S){let U=0;const j=yt[a.win].length;for(let it=0;it<n.length;it++){const ot=n[it],lt=n[(it+1)%n.length],ht=Math.hypot(lt[0]-ot[0],lt[1]-ot[1]),rt=ht>=2.5?zt(ot,lt,!0):null;rt&&this.isStreet(rt.mx+rt.ox*4.5,rt.mz+rt.oz*4.5)&&(U+=Math.max(1,Math.round(ht/a.bayW))*j*Math.max(1,Math.min(this.detailFloors,Math.round(A/x))-Math.ceil(l/x)))}L=U<=2600&&this.windowCount+U<=this.maxWindows,L&&(this.windowCount+=U,D.est=U)}const V={B:u.n,near:E?E.near.n:0,far:E?E.far.n:0,wins:E?E.wins.n:0,rel:E?E.rel.n:0},K={b:e,st:a,h,mh:l,fh:x,floors:v,u0:p,seed:r,base:c,rnd:t,rm:M,flatTop:A,wallTop:N,parapet:P,B:u,cell:E,detailed:L,outer:n,holes:s,area:f,c:d};K.kit=this.kit&&L&&!g?this.kitFor(K):null;const X=[],O=l>0?l:-this.foundation,G=et(.35+h*.008,.4,1.1),Q=!e.lod&&!a.curtain&&a.cornice&&!g?c+A-.25-G*.9:-1e4,B=c+yt[Z.STOREFRONT][0][3]*x+.14;let $=z&&a.curtain&&h>20&&f>250&&T&&n.length<=12?et(x*1.3,4.5,6.5):0;const tt=$?Jt(n,1.8):null;tt||($=0);const at=z&&a.curtain&&h>=30&&P>0?x*1.1:0,ct=w&&!e.lod?this.heights:null;S&&(K.deckD=et(R/2-1,1.2,8),K.deckRing=Jt(n,K.deckD));const gt=(U,j)=>{let it=0;for(let rt=0;rt<U.length;rt++)it+=Math.hypot(U[(rt+1)%U.length][0]-U[rt][0],U[(rt+1)%U.length][1]-U[rt][1]);const ot=(Xe[a.curtain?W.PLAIN:a.pbr]||{}).size||2,lt=it>ot?Math.max(1,Math.round(it/ot))*ot/it:1;let ht=0;for(let rt=0;rt<U.length;rt++){const _t=U[rt],Dt=U[(rt+1)%U.length],Y=zt(_t,Dt,j);if(!Y)continue;Y.wall={u0:j?ht:-ht,sg:j?1:-1,k:lt,ax:Y.ax,az:Y.az,dx:Y.dx,dz:Y.dz,L:Y.L,gy:this.groundAt,ao:Q},ht+=Y.L;const xt=k&&j?k(_t[0],_t[1]):A,wt=k&&j?k(Dt[0],Dt[1]):A,St=j&&!e.lod&&Y.L>3&&this.isStreet(Y.mx+Y.ox*4.5,Y.mz+Y.oz*4.5),$t={f:Y,street:St,ya:xt,yb:wt,isOuter:j,y0:O};if(j&&X.push($t),j&&u.occ&&u.occ.push(_t[0],_t[1],Dt[0],Dt[1],c+O,c+Math.min(xt,wt)),ct){if(j&&!St&&l<.5){let ut=1/0;for(const we of[.2,.5,.8])ut=Math.min(ut,ct.exactTop(Y.ax+Y.dx*Y.L*we+Y.ox*.6,Y.az+Y.dz*Y.L*we+Y.oz*.6)-c);if(ut>=Math.max(xt,wt)+P-.05){$t.hidden=!0;continue}ut>O+1&&($t.y0=ut)}Y.wall.sk=this.skyAt(Y,ct)}const Ft=$t.y0,jt=a.store&&St&&l<.5?Z.STOREFRONT:-1;Y.wallLo=jt>=0?{...Y.wall,ao:B}:Y.wall;const xe=Y.L>=.6*a.bayW?Math.max(1,Math.round(Y.L/a.bayW)):Y.L/a.bayW,mt=Y.L/xe,Ct={gl:this.groundAt&&j&&l<.5&&!e.lod?ut=>this.groundAt(Y.ax+Y.dx*ut,Y.az+Y.dz*ut)-c:null,split:jt>=0?x:null,pInfo:[-1,-1,r,H(a.pbr,q.WALLONLY)],pTint:a.tint};if(a.curtain){Ct.pInfo=[-1,-1,r,H(W.GRANITE,q.PLAIN)],Ct.pTint=F([.5,.49,.48]);const ut=j&&at?A-at:1/0;this.wallPieces(u,Y,Math.max(Ft,j&&$?$:O),Math.min(ut,xt+(j?P:0)),Math.min(ut,wt+(j?P:0)),p,mt,x,[a.glassVariant,-1,r,H(W.PLAIN,q.CURTAIN)],a.glassTint,Ct),ut<1/0&&this.shellWall(u,Y,ut,A+P,A+P,p,mt,x,[a.glassVariant,1,r,H(W.PLAIN,q.CURTAIN)],a.glassTint);continue}const Xt=[a.win,jt,r,H(a.pbr,a.win>=0?q.WALL:q.PLAIN)];S&&j&&Y.L>=4?(this.shellWall(E.far,Y,Ft,xt,wt,p,mt,x,Xt,a.tint),this.nearDetail&&this.deck(K,Y,Ft,rt),P>0&&this.shellWall(u,Y,A,A+P,A+P,p,mt,x,[-1,-1,r,H(a.pbr,q.WALLONLY)],a.tint)):L&&Y.L>=2.5&&St?(this.shellWall(E.far,Y,O,xt,wt,p,mt,x,Xt,a.tint),this.nearDetail&&this.detailWall(K,Y,O,A,xe,mt,jt),j&&P>0&&this.shellWall(u,Y,A,A+P,A+P,p,mt,x,[-1,-1,r,H(a.pbr,q.WALLONLY)],a.tint)):w&&St?(this.wallPieces(u,Y,Ft,xt,wt,p,mt,x,Xt,a.tint,Ct),j&&P>0&&this.shellWall(u,Y,A,A+P,A+P,p,mt,x,[-1,-1,r,H(a.pbr,q.WALLONLY)],a.tint)):this.wallPieces(u,Y,w?Ft:O,xt+(j?P:0),wt+(j?P:0),p,mt,x,Xt,a.tint,Ct)}};gt(I,!0);for(const U of s)gt(U,!1);const dt=[-1,-1,r,H(a.trimPbr,q.PLAIN)],se=[-1,-1,r,H(a.roofPbr,q.PLAIN)],kt=K.kit,ae=this.kit&&this.kit.pieces,Ut=kt?this.kitTee(K,(U,j,it)=>j<.3?this.kitRun(K,"string-course",U,j/.26,it/.09):this.kitRun(K,"cornice-modern",U,j/.35,it/.62)):u;if(P>0?this.parapet(u,n,A,P,[-1,-1,r,H(a.pbr,q.WALLONLY)],a.tint,dt,a.trimTint,!e.lod,w,kt&&!e.lod?this.kitTee(K,(U,j)=>this.kitRun(K,"parapet-coping",U-.1*j/.16,j/.16,1)):u):!g&&!e.lod&&a.cat!=="shed"&&h>4&&this.ledge(Ut,n,A-.35,.35,.18,dt,a.trimTint),!e.lod&&!a.curtain){if(a.cornice&&!g){const U=et(.35+h*.008,.4,1.1),j=kt?a.prewar?st(r,6)<.5?"cornice-bracketed":"cornice-classic":"cornice-modern":null;this.cornice(kt?this.kitTee(K,(it,ot)=>{const lt=ot/ae[j].meta.P;return this.kitRun(K,j,it,lt,lt,lt)}):u,n,A-.25-U*.9,U,U*.9,dt,a.trimTint)}if(a.courses>0&&v>=3){const U=a.courses>=2?Math.max(3,Math.round(v/4)):v>6?Math.round(v/2):99;for(let j=1;j<v-1;j++){if(j!==1&&j%U!==0)continue;const it=j*x-.08;it<l+1||this.ledge(Ut,n,it,.26,.09,dt,a.trimTint)}}}z&&this.massing(K,u,X,O,$,tt,dt),C&&this.nearDetail&&this.relief(K,E.rel,X,C,$),m&&this.house(K,u,_&&this.nearDetail?E.rel:null,X,g,N,b,k);const Kt=_&&!!(C||S||m||z);if(Kt&&(E.keep=!0),!g)this.flatPolygon(u,n,s,A,se,a.roofTint,!0);else if(g==="gabled"||g==="skillion"){const U=e.lod?0:.35,j=U?bt(I,U):I,it=g==="gabled"?Vi(j,d,Tt(n)):[j];for(const ot of it)this.heightPolygon(u,ot,k,[-1,-1,r,H(W.ROOF_SLATE,q.PLAIN)],F(J(nt.pitched,t())));U&&this.eaves(u,I,j,ot=>k(ot[0],ot[1]),r,a)}else if(/^(hipped|mansard|quadruple_saltbox)$/.test(g)&&n.length===4)this.hipRoof(u,n,N,b,[-1,-1,r,H(W.ROOF_SLATE,q.PLAIN)],F(J(nt.pitched,t())),e.lod?0:.35,r,a);else{const U=g==="dome"||g==="round"||g==="onion"?[[1,0],[.92,.38],[.71,.71],[.38,.92],[0,1]]:[[1,0],[0,1]],j=g==="pyramidal"&&h>60;this.taperRoof(u,n,d,N,b,U,j?[-1,-1,r,H(a.pbr,q.PLAIN)]:[-1,-1,r,H(W.ROOF_SLATE,q.PLAIN)],j?a.tint:F(J(nt.pitched,t())))}if(l>0&&this.flatPolygon(u,n,s,l,[-1,-1,r,H(W.CONCRETE_ROUGH,q.PLAIN)],Oi,!1),!e.lod){!g&&h>6&&f>60&&e.t!=="roof"&&a.cat!=="shed"&&this.rooftop(K,u,n,s,A,f,h,t,r,a);for(const U of X){const j=this.groundAt?it=>this.groundAt(U.f.ax+U.f.dx*it,U.f.az+U.f.dz*it)-c:()=>0;U.street&&a.store&&!$&&l<.5&&v>=1&&U.f.L>=4&&this.storefront(this.style.storeDressing===!1?this._nullSink||(this._nullSink=new vt):K.kit?E:u,U.f,a,x,t,r,p,j,this.style.storeDressing===!1?null:K.kit),a.bays&&U.street&&U.f.L>=4.5&&U.f.L<=16&&v>=2&&t()<.85&&this.bayWindow(u,U.f,a,x,v,A,r,j,K.kit)}if(this.nearDetail&&L&&a.fireEscape&&v>=3){const U=X.filter(j=>j.street&&j.f.L>=3*a.bayW);U.length&&this.fireEscape(E.near,J(U,t()).f,a,x,v,A,t,c,K.kit)}if(this.nearDetail&&L&&a.balconies&&v>=3&&C!=="balcony")for(const U of X)U.street&&U.f.L>=6&&this.balconies(E.near,U.f,a,x,v,A,t,r,K.kit)}return c&&(u.lift(V.B,c),E&&(E.near.lift(V.near,c),E.far.lift(V.far,c),E.wins.lift(V.wins,c),E.rel.lift(V.rel,c))),L&&(this.detailed++,this.windowCount+=E.wins.n-V.wins-D.est),this.colliders.push([n,s,l,h,c]),!e.lod&&this.samples.length<6e3&&this.samples.push({x:+d[0].toFixed(1),z:+d[1].toFixed(1),y:+c.toFixed(1),h,cat:a.cat,pbr:a.pbr,win:a.win,detailed:L,fire:!!(L&&a.fireEscape),store:a.store,n:e.n||"",ft:C||""}),this.count++,this.lastDetailed=L||Kt,!0}shellWall(e,t,i,o,n,s,h,l,f,d,c=t.wall){const a=t.L/h,r=(x,p)=>[t.ax+t.dx*x,p,t.az+t.dz*x],u=[t.ox,0,t.oz];e.wall=c||null;const w=e.v(...r(0,i),...u,s+t.uDir0*a,i/l,f,d),M=e.v(...r(t.L,i),...u,s+t.uDir1*a,i/l,f,d),m=e.v(...r(t.L,n),...u,s+t.uDir1*a,n/l,f,d),v=e.v(...r(0,o),...u,s+t.uDir0*a,o/l,f,d);e.wall=null,e.quad(w,M,m,v)}wallPieces(e,t,i,o,n,s,h,l,f,d,c){const a=t.L;let r=null;if(c.gl&&i<0){const m=Math.max(1,Math.ceil(a/5));let v=!1;r=[];for(let x=0;x<m;x++){const p=a*x/m,g=a*(x+1)/m,b=Math.max(c.gl(p),c.gl(g),c.gl((p+g)/2));r.push([p,g,b>.12?b+.4:0]),b>.12&&(v=!0)}v||(r=null)}if(!r&&c.split==null){this.shellWall(e,t,i,o,n,s,h,l,f,d);return}r||(r=[[0,a,0]]);const u=[t.ox,0,t.oz],w=m=>s+(t.uDir0*(a-m)+t.uDir1*m)/h,M=(m,v,x,p,g,b,T,R)=>{if(Math.min(p,g)-x<.02)return;e.wall=R||null;const N=(P,E)=>[t.ax+t.dx*P,E,t.az+t.dz*P],I=e.v(...N(m,x),...u,w(m),x/l,b,T),k=e.v(...N(v,x),...u,w(v),x/l,b,T),A=e.v(...N(v,g),...u,w(v),g/l,b,T),z=e.v(...N(m,p),...u,w(m),p/l,b,T);e.wall=null,e.quad(I,k,A,z)};for(const[m,v,x]of r){const p=o+(n-o)*m/a,g=o+(n-o)*v/a;let b=i;if(x>i+.05){const R=Math.min(x,p,g);M(m,v,i,R,R,c.pInfo,c.pTint,t.wallLo||t.wall),b=R}const T=c.split;T!=null&&T>b+.05&&T<Math.min(p,g)-.05?(M(m,v,b,T,T,f,d,t.wallLo||t.wall),M(m,v,T,p,g,f,d,t.wall)):M(m,v,b,p,g,f,d,T!=null&&b<T&&t.wallLo||t.wall)}}detailWall(e,t,i,o,n,s,h){const{st:l,fh:f,floors:d,mh:c,u0:a,seed:r,base:u,cell:w}=e,M=w.near,m=w.wins,v=t.L,x=l.win,p=yt[x],g=p[0][0]<=.001&&p[0][1]>=.999,b=p[0][2]<=.001&&p[0][3]>=.999,T=this.groundAt?O=>this.groundAt(t.ax+t.dx*O,t.az+t.dz*O)-u:()=>0,R=[],N=Math.max(0,Math.ceil((c-.01)/f)),I=Math.min(d,Math.floor((o+.01)/f),this.detailFloors)-1,k=Math.min(o,(I+1)*f),A=H(l.trimPbr,q.WALLONLY),z=O=>O?0:(l.sill?2:0)|(l.lintel?1:0),P=e.kit,E=Math.round(n),L=(O,G,Q,B,$,tt,at,ct=.25)=>{if(G-O<.3||B-Q<.3||Math.max(T(O),T(G),T((O+G)/2))+ct>Q)return!1;R.push([O,G,Q,B]),P&&P.win&&$===x&&this.kitWin(e,t,O,G,Q,B,s)&&(at|=4);const dt=a+(t.uDir0*(v-O)+t.uDir1*O)/s,se=a+(t.uDir0*(v-G)+t.uDir1*G)/s,kt=t.uDir1?O:G,ae=Math.min(dt,se),Ut=t.uDir1?t.dx:-t.dx,Kt=t.uDir1?t.dz:-t.dz;return m.add(t.ax+t.dx*kt,Q,t.az+t.dz*kt,tt,Ut,Kt,G-O,B-Q,ae,Q/f,(G-O)/s,(B-Q)/f,$,at,r,A,l.trimTint),!0};for(let O=N;O<=I;O++){const G=O*f,Q=O===0&&h>=0;if(O===0&&P&&(P.bays||P.doors&&!Q)&&(Q||!b&&!g)){const B=yt[Z.STOREFRONT][0];for(let $=0;$<E;$++)if(!this.kitBay(e,t,$,s,E,L,T))if(Q)L($*s+B[0]*s+.12,$*s+B[1]*s-.12,B[2]*f,B[3]*f,Z.STOREFRONT,.32,0);else for(const tt of p)L($*s+tt[0]*s,$*s+tt[1]*s,tt[2]*f,tt[3]*f,x,l.depth,z(!1));continue}if(Q){const B=yt[Z.STOREFRONT][0];for(let $=0;$<Math.round(n);$++)L($*s+B[0]*s+.12,$*s+B[1]*s-.12,G+B[2]*f,G+B[3]*f,Z.STOREFRONT,.32,0);continue}if(b){if(O!==Math.max(N,h>=0?1:0))continue;const B=G+.4,$=(I+1)*f-.15;for(let tt=0;tt<Math.round(n);tt++)L(tt*s+p[0][0]*s,tt*s+p[0][1]*s,B,$,x,l.depth,2);continue}for(const B of p){if(g){L(.25,v-.25,G+B[2]*f,G+B[3]*f,x,l.depth,z(!1)&2);continue}for(let $=0;$<Math.round(n);$++)L($*s+B[0]*s,$*s+B[1]*s,G+B[2]*f,G+B[3]*f,x,l.depth,z(!1))}}P&&this.kitTrim(e,t,p,s,h>=0,T);const D=[P?x:-1,-1,r,H(l.pbr,q.WALLONLY)],_=l.store&&h>=0&&l.basePbr>=0?[-1,-1,r,H(l.basePbr,q.WALLONLY)]:null,S=[t.ox,0,t.oz],C=(O,G)=>[t.ax+t.dx*O,G,t.az+t.dz*O],V=O=>a+(t.uDir0*(v-O)+t.uDir1*O)/s,K=(O,G,Q,B)=>[[V(O),Q/f],[V(G),Q/f],[V(G),B/f],[V(O),B/f]];o>k+.05&&this.shellWall(M,t,k,o,o,a,s,f,[x,-1,r,H(l.pbr,q.WALL)],l.tint);const X=t.wallLo||t.wall;$i(v,i,k,R,(O,G,Q,B)=>{if(M.wall=Q<f-.01?X:t.wall,_&&Q<f-.01){const $=Math.min(B,f);M.q([C(O,Q),C(G,Q),C(G,$),C(O,$)],S,_,l.baseTint),M.wall=t.wall,B>$+.01&&M.q([C(O,$),C(G,$),C(G,B),C(O,B)],S,D,l.tint,K(O,G,$,B))}else M.q([C(O,Q),C(G,Q),C(G,B),C(O,B)],S,D,l.tint,K(O,G,Q,B));M.wall=null})}kitFor(e){const{b:t,st:i,seed:o,outer:n,h:s,cell:h}=e,l=bi(i,t.t||""),f=l==="office"&&this.style.entrances&&i.prewar&&s<=30?"res":l;let d=null;if(f!=="shop")for(let c=0;c<n.length;c++){const a=zt(n[c],n[(c+1)%n.length],!0);a&&a.L>3&&this.isStreet(a.mx+a.ox*4.5,a.mz+a.oz*4.5)&&(!d||a.L>d.L)&&(d=a)}return{plan:h.kit||Wi,cell:h,use:f,win:Mi(i),tall:s>=30,base:e.base,door:d&&{ax:d.ax,az:d.az},tA:pt(i.trimTint),tC:pt(i.tint),tB:pt(F(J(Di[Si(i,f)],st(o,3)))),brick:i.pbr===W.BRICK_RED||i.pbr===W.BRICK_DARK,shutters:(i.prewar||f==="res")&&st(o,4)<.35,bays:this.style.massing===!0,doors:this.style.entrances===!0}}kput(e,t,i,o,n,s,h,l,f,d,c,a,r=e.tB,u=1,w=1,M=e.tC){e.plan.put(this.kit.index[t],i.ax+i.dx*o+i.ox*s,n+e.base,i.az+i.dz*o+i.oz*s,i.ox,i.oz,h,l,f,d,c,a[0],a[1],e.tA,r,M,u,w)}kitRun(e,t,i,o,n,s=1){const h=e.kit,l=e.outer,f=l.length,d=new Array(f).fill(null),c=this.kit.pieces[`${t}-corner`]?`${t}-corner`:null,a=l.map((r,u)=>{const w=l[(u+f-1)%f],M=l[(u+1)%f],m=r[0]-w[0],v=r[1]-w[1],x=M[0]-r[0],p=M[1]-r[1],g=Math.hypot(m,v)*Math.hypot(x,p),b=g>1e-4?(m*x+v*p)/g:NaN;return b>.995?0:Math.abs(b)<.05?Math.sign(m*p-v*x):NaN});for(let r=0;r<f;r++){const u=(r+1)%f,w=zt(l[r],l[u],!0);if(!w||Number.isNaN(a[r])||Number.isNaN(a[u]))continue;const M=0,m=w.L,v=Math.max(1,Math.round((m-M)/s)),x=(m-M)/v;if(m-M<.6)continue;const p=d[r]=[w.mx,w.mz];for(let g=0;g<v;g++)this.kput(h,t,w,m-g*x,i,0,0,0,n,o,.5,p,h.tB,x,n);c&&a[r]===1&&this.kput(h,c,w,0,i,0,0,0,n,o,.5,p,h.tB,n,n)}return d}kitSink(e,t,i){const o=e.cell.rel,n=e.cell.far;return o.kh=t,i?{q:(...s)=>{o.q(...s),n.q(...s)},poly:(...s)=>{o.poly(...s),n.poly(...s)}}:o}kitTee(e,t){const i=e.cell.rel,o=e.cell.far;let n=[];return{q:(...s)=>{i.q(...s),o.q(...s)},poly:(...s)=>{i.poly(...s),o.poly(...s)},kit:(...s)=>{n=t(...s)},at:s=>{i.kh=n[s]||null},done:()=>{i.kh=null}}}kitBay(e,t,i,o,n,s,h){const l=e.kit,{pieces:f}=this.kit,d=e.seed,c=i*o,a=c+o/2,r=l.door&&t.ax===l.door.ax&&t.az===l.door.az&&i===Math.min(n-1,Math.floor(st(d,5)*n));if(!l.bays&&!r)return!1;const u=ki(l.use,r,st(d,100+i+Math.floor(Math.abs(t.ax*7+t.az*13))),l.tall);if(!u.length)return!1;const w=Math.max(0,h(c),h(c+o),h(a));if(w>.3)return!1;for(const M of u){const m=f[M].meta,v=i===0?0:c-.15,x=i===n-1?t.L:c+o+.15,p=/^win-/.test(M),g=Ai(m,m.H,p?o-.02:m.Wr?x-v:o+.6,e.fh-w-(p?.8:0));if(!g)continue;const{W:b,H:T}=g,R=m.Wr&&!p?(v+x)/2+b/2:a+b/2,N=m.Wr&&!p&&i&1?1.3:1,I=(L,D)=>[t.ax+t.dx*L+t.ox*D,t.az+t.dz*L+t.oz*D];let k=null;if(m.steps){const[L]=Qt(m,.3,0,b,T),[D]=Qt(m,m.W-.3,0,b,T),_=m.steps.out+.05,S=[I(R-D,0),I(R-L,0),I(R-D,_),I(R-L,_)],C=()=>[e.base+w-.2,e.base+w+m.steps.rise];if(this.roadAt&&(this.roadAt(...S[2])||this.roadAt(...S[3])))continue;const[V,K]=C();Math.min(Math.abs(t.dx),Math.abs(t.dz))<=.26?k=[[Math.min(...S.map(X=>X[0])),V,Math.max(...S.map(X=>X[0])),K,Math.min(...S.map(X=>X[1])),Math.max(...S.map(X=>X[1]))]]:(k=[],re(S[2],S[3],[t.ox,t.oz],C,k),re(S[0],S[2],[-t.dx,-t.dz],C,k),re(S[1],S[3],[t.dx,t.dz],C,k))}let A=I(a,0),z=-(.01+.98*st(d,200+i));const P=m.opening||p&&[0,0,m.W,m.H];if(P){const[L,D]=Qt(m,P[0],P[1],b,T),[_,S]=Qt(m,P[2],P[3],b,T);if(!s(R-_,R-L,w+D,w+S,Z.STOREFRONT,.32,f[M].pane?4:8,-1/0))continue;A=I(t.uDir1?R-_:R-L,0),z=-z,r&&(l.door.s=R-b/2,l.door.w=b,l.door.anchor=A)}k&&l.plan.boxes.push(...k);const E=l.use==="shop"||/bay|shutter/.test(M)?pt(F(J(nt.awning,st(d,400+i)),.8)):l.tB;return this.kput(l,M,t,R,w,0,b-m.W,T-m.H,1,1,z,A,E,1,N),!0}return!1}kitWin(e,t,i,o,n,s,h){const l=e.kit,{pieces:f}=this.kit,d=f[l.win].meta,c=o-i,a=s-n,r=d.kind==="run"?Math.max(1,Math.round(c/d.W)):Math.ceil(c/(d.Wr[1]*1.05)),u=c/r;if(u<.9*d.Wr[0]||a<.9*d.Hr[0]||a>1.15*d.Hr[1])return!1;const w=[t.ax+t.dx*(t.uDir1?i:o),t.az+t.dz*(t.uDir1?i:o)],M=Math.floor(i*13+n*7+Math.abs(t.ax*3+t.az*5)),m=e.st.depth/d.reveal;for(let g=0;g<r;g++)this.kput(l,l.win,t,o-g*u,n,0,u-d.W,a-d.H,m,1,.01+.98*st(e.seed,M+g),w);if(n<e.fh||r>1||!l.bays)return!0;const v=st(e.seed,M+50),x=Math.floor((i+o)/2/h),p=f.shutters.meta;return l.shutters&&c>=p.Wr[0]&&c<=p.Wr[1]&&a>=p.Hr[0]&&a<=p.Hr[1]&&i-x*h>=.55&&(x+1)*h-o>=.55?this.kput(l,"shutters",t,o,n,0,c-p.W,a-p.H,1,1,-.5,w):v<.06&&(e.st.prewar||l.use==="res")?this.kput(l,"window-ac",t,(i+o)/2,n,0,0,0,1,1,-.5,w):v>.95&&l.use==="res"&&c>=f["flower-box"].meta.Wr[0]&&this.kput(l,"flower-box",t,o,n,0,c-f["flower-box"].meta.W,0,1,1,-.5,w),!0}kitTrim(e,t,i,o,n,s){const h=e.kit,{st:l,seed:f,fh:d,flatTop:c,outer:a}=e,r=Math.min(c,this.detailFloors*d),u=Math.floor(Math.abs(t.ax*7+t.az*13)),w=[t.ax,t.az],M=a.findIndex(b=>b[0]===t.ax&&b[1]===t.az),m=a[(M+a.length-1)%a.length],v=Math.hypot(t.ax-m[0],t.az-m[1]),x=this.kit.pieces.quoins.meta;if(l.prewar&&/^(masonry|res|office)$/.test(l.cat)&&M>=0&&v>2&&((t.ax-m[0])*t.ox+(t.az-m[1])*t.oz)/v>.95&&d>=x.Hr[0]&&d<=x.Hr[1]&&s(0)<.3)for(let b=0;b+d<=r+.01;b+=d)this.kput(h,"quoins",t,0,b,0,0,d-x.H,1,1,-.5,w);const p=Math.min(...i.map(b=>Math.min(b[0],1-b[1])))*o;if(!n&&p>=.3&&r>5&&st(f,400+u)<.6){const b=t.L-p/2,T=Math.max(0,s(b)),R=Math.max(1,Math.round(r-.6-T)),N=[t.ax+t.dx*b,t.az+t.dz*b];for(let I=0;I<R;I++)this.kput(h,"downpipe",t,b,T+I*((r-.6-T)/R),0,0,0,1,(r-.6-T)/R,-.5,N);this.kput(h,"downpipe-hopper",t,b,r-.6,0,0,0,1,1,-.5,N),this.kput(h,"downpipe-shoe",t,b,T,0,0,0,1,1,-.5,N)}const g=h.door;if(g&&g.s!==void 0&&g.ax===t.ax&&g.az===t.az&&g.lampY===void 0){g.lampY=Math.min(2.6,d-.8);const b=Math.floor(g.s/o);for(const T of[g.s-g.w/2-.25,g.s+g.w/2+.25])T>b*o+.1&&T<(b+1)*o-.1&&this.kput(h,"wall-lamp",t,T,s(T)+g.lampY,0,0,0,1,1,-.5,g.anchor)}}massing(e,t,i,o,n,s,h){const{st:l,h:f,fh:d,floors:c,seed:a,outer:r,parapet:u,flatTop:w,u0:M,base:m}=e,v=be(a*4294967296>>>0),x=[-1,-1,a,H(W.PLAIN,q.PLAIN)],p=[-1,-1,a,H(W.GRANITE,q.PLAIN)],g=[1,-1,a,H(W.PLAIN,q.CURTAIN)],b=r.length,T=e.cell&&this.nearDetail?e.cell.rel:null;if(n){const _=F(J(nt.stone,v()),.8),S=F([.42,.46,.5]),C=F([.78,.77,.75]);for(let V=0;V<b;V++){const K=r[V],X=r[(V+1)%b],O=s[V],G=s[(V+1)%b],Q=zt(O,G,!0);Q&&this.shellWall(t,Q,o,n,n,M,1.5,d,g,S,null),t.q([[K[0],n,K[1]],[X[0],n,X[1]],[G[0],n,G[1]],[O[0],n,O[1]]],[0,-1,0],x,C);const B=zt(K,X,!0);if(!B)continue;const $=Math.max(1,Math.round(B.L/10));for(let tt=0;tt<$;tt++){const at=tt===0?.45:tt*B.L/$;this.box(t,B.ax+B.dx*at-B.ox*.45,B.az+B.dz*at-B.oz*.45,o,.9,.9,n-o,Math.atan2(B.dz,B.dx),p,_,!1)}}}if(f>=40&&(l.curtain||l.cat==="office"||l.cat==="res")){const _=et(.5+f*.004,.7,1.4),S=w+u+.25,C=v()<.5,V=l.curtain?C?p:x:h,K=l.curtain?C?F(J(nt.stone,v()),.85):F([.22,.23,.25]):l.trimTint;for(let X=0;X<b;X++){const O=r[(X+b-1)%b],G=r[X],Q=r[(X+1)%b],B=G[0]-O[0],$=G[1]-O[1],tt=Q[0]-G[0],at=Q[1]-G[1],ct=Math.hypot(B,$),gt=Math.hypot(tt,at);if(ct<6||gt<6||B*at-$*tt<=0||Math.abs((B*tt+$*at)/(ct*gt))>.6)continue;const dt=_/2-.15;this.box(t,G[0]-($/ct+at/gt)*dt,G[1]+(B/ct+tt/gt)*dt,o,_,_,S-o,Math.atan2(at,tt),V,K,!1)}}if(T&&f>=30&&!n&&b<=12&&this.ledge(T,r,l.curtain?Math.min(d*1.3,6):Math.min(d*2,9)-.35,.7,l.curtain?.6:.4,l.curtain?x:h,l.curtain?F([.22,.23,.25]):l.trimTint),l.curtain)return;if(l.cat!=="victorian"&&f>5&&T){const _=T,S=bt(r,.07),C=l.store?.22:.5,V=l.basePbr>=0?[-1,-1,a,H(l.basePbr,q.PLAIN)]:p,K=l.baseTint||F([.52,.5,.48]),X=e.kit&&this.kitRun(e,"water-table",o,(C-o)/.52,1);for(let O=0;O<b;O++){const G=S[O],Q=S[(O+1)%b],B=Math.hypot(Q[0]-G[0],Q[1]-G[1]);X&&(_.kh=X[O]),B>.3&&_.q([[G[0],o,G[1]],[Q[0],o,Q[1]],[Q[0],C,Q[1]],[G[0],C,G[1]]],[(Q[1]-G[1])/B,0,-(Q[0]-G[0])/B],V,K)}_.kh=null}if(!T||c<2||!/^(office|masonry|res|modern)$/.test(l.cat)||l.store&&c<3)return;let R=null;for(const _ of i)_.street&&!_.hidden&&_.f.L>=7&&(!R||_.f.L>R.f.L)&&(R=_);if(!R||l.store&&e.kit)return;const N=e.kit&&e.kit.door&&e.kit.door.anchor&&R.f.ax===e.kit.door.ax&&R.f.az===e.kit.door.az?e.kit.door:null,I=R.f,k=l.cat==="res"||l.store?1.8:2.6,A=Math.min(d*.8,3),z=N?N.s:l.store?v()<.5?1.5:I.L-1.5:k/2+.6+(I.L-k-1.2)*v(),P=_=>this.groundAt?this.groundAt(I.ax+I.dx*_,I.az+I.dz*_)-m:0,E=Math.max(P(z-k/2),P(z+k/2),0);if(E>.3)return;const L=(_,S,C)=>[I.ax+I.dx*_+I.ox*C,S,I.az+I.dz*_+I.oz*C];if(T.kh=N?N.anchor:null,T.q([L(z-k/2,E,.06),L(z+k/2,E,.06),L(z+k/2,E+A,.06),L(z-k/2,E+A,.06)],[I.ox,0,I.oz],g,F([.34,.37,.4]),(_,S)=>[S===1||S===2?2:0,S>=2?.97:.03]),l.store){const _=Math.atan2(I.dz,I.dx),S=l.trimTint,C=K=>L(K,0,.15);for(const K of[z-k/2-.25,z+k/2+.25]){const X=C(K);this.box(T,X[0],X[2],E,.5,.3,A+.5,_,h,S)}const V=C(z);this.box(T,V[0],V[2],E+A,k+1,.3,.5,_,h,S);return}const D=L(z,0,.75);this.box(T,D[0],D[2],E+A+.12,k+1.2,1.5,.28,Math.atan2(I.dz,I.dx),x,F([.2,.2,.21])),T.kh=null}skyAt(e,t){const i=[];for(const o of[Math.min(.3,e.L/2),Math.max(e.L-.3,e.L/2)]){const n=e.ax+e.dx*o+e.ox*.3,s=e.az+e.dz*o+e.oz*.3,h=this.groundAt?this.groundAt(n,s):0;let l=0,f=0,d=0,c=0;for(const a of[0,.6,-.6,1.2,-1.2]){const r=Math.cos(a),u=r,w=Math.sin(a),M=e.ox*u-e.oz*w,m=e.ox*w+e.oz*u;let v=0,x=0,p=0;for(let g=3;g<=60;g+=3){const b=t.top(n+M*g,s+m*g)-h;b>v*g&&(v=b/g,x=b,p=g)}l+=r,f+=r*x,p&&(d+=r*p,c+=r)}i.push(f/l,c?d/c:30)}return i}bump(e,t,i,o,n,s,h,l,f,d,c,a=!0){if(o-i<.05||s-n<.05)return;e.wall=t.wall,e.rf=a?{ax:t.ax,az:t.az,ox:t.ox,oz:t.oz,fd:Math.min(450,714*Math.min(o-i,s-n))}:null;const r=d.map(M=>Math.round(M*.7)),u=(M,m,v)=>[t.ax+t.dx*M+t.ox*m,v,t.az+t.dz*M+t.oz*m],w=(M,m,v=0)=>{const x=M.map(p=>e.v(p[0],p[1],p[2],m[0],m[1],m[2],0,0,f,(p[0]-t.ax)*t.ox+(p[2]-t.az)*t.oz>.02?d:r));if(v&&t.wall)for(let p=0;p<4;p++)e.wu[x[p]]+=v*((M[p][0]-t.ax)*t.ox+(M[p][2]-t.az)*t.oz)*t.wall.k;e.quad(x[0],x[1],x[2],x[3])};w([u(i,l,n),u(o,l,n),u(o,l,s),u(i,l,s)],[t.ox,0,t.oz]),c&Le&&w([u(i,h,n),u(o,h,n),u(o,h,s),u(i,h,s)],[-t.ox,0,-t.oz]),c&At&&(w([u(i,h,n),u(i,l,n),u(i,l,s),u(i,h,s)],[-t.dx,0,-t.dz],-1),w([u(o,h,n),u(o,l,n),u(o,l,s),u(o,h,s)],[t.dx,0,t.dz],1)),c&It&&w([u(i,h,s),u(o,h,s),u(o,l,s),u(i,l,s)],[0,1,0]),c&Nt&&w([u(i,h,n),u(o,h,n),u(o,l,n),u(i,l,n)],[0,-1,0]),e.wall=null,e.rf=null}relief(e,t,i,o,n){const{st:s,fh:h,floors:l,seed:f,flatTop:d,parapet:c,rm:a}=e,r=[-1,-1,f,H(s.pbr,q.PLAIN)],u=[-1,-1,f,H(s.trimPbr,q.PLAIN)],w=[-1,-1,f,H(W.METAL,q.PLAIN)],M=F(J([[.2,.21,.23],[.72,.74,.76],[.42,.36,.3],[.9,.9,.88]],a())),m=d+(s.curtain?c:0);for(const v of i){const x=v.f,p=x.L;if(v.hidden||p<3||!v.street)continue;const g=Math.max(v.y0,s.curtain?n:0),b=Math.max(1,Math.round(p/(s.curtain?1.5:s.bayW))),T=p/b,R=(k,A,z,P,E,L,D,_,S)=>this.bump(t,x,k,A,z,P,E,L,D,_,S),N=(k,A,z,P,E)=>{for(let L=k;L<b;L+=k)R(L*T-A/2,L*T+A/2,g,m,0,z,P,E,At)},I=(k,A,z,P,E)=>{for(let L=1;L<l;L++){const D=L*h+z;D-k>=g+.5&&D<=d-.6&&R(-A,p+A,D-k,D,0,A,P,E,D<9?It|Nt:Nt)}};switch(o){case"fins":N(2,.35,.9,w,M);break;case"shades":I(.3,1.2,-.05,w,M);break;case"ribbon":I(.5*h,.4,.26*h,r,s.tint);break;case"eggcrate":N(1,.5,.8,r,s.tint),I(.5,.8,.1,r,s.tint);break;case"precast":N(2,.7,.45,r,s.tint),I(.35,.35,.05,r,s.tint);break;case"piers":N(2,.6,.4,r,s.tint);break;case"columns":N(2,.45,.45,w,F([.3,.31,.33]));break;case"bands":I(.35,.3,.05,u,s.trimTint);break;case"balcony":{if(p<6)break;const k=[-1,-1,f,H(W.CONCRETE_PANEL,q.PLAIN)],A=F(J([[.3,.33,.35],[.86,.86,.84],[.2,.2,.21]],a()));for(let z=1;z<l;z++){const P=z*h;P<g+2||P>d-1||(R(.4,p-.4,P-.25,P,0,1.5,k,F([.86,.86,.84]),P<9?It|Nt:Nt),R(.4,p-.4,P,P+1,1.4,1.5,w,A,Le))}break}}}}deck(e,t,i,o){const{st:n,fh:s,floors:h,seed:l,flatTop:f,rm:d,cell:c,outer:a}=e,r=c.rel;c.deck=!0;const u=t.L,w=a.length,M=e.deckRing,m=M?e.deckD:1.2,v=(A,z,P)=>[t.ax+t.dx*A+t.ox*z,P,t.az+t.dz*A+t.oz*z],x=M?M[o]:v(0,-m,0),p=M?M[(o+1)%w]:v(u,-m,0),g=(A,z)=>A.length===2?[A[0],z,A[1]]:[A[0],z,A[2]],b=[-1,-1,l,H(n.pbr,q.PLAIN)],T=[-1,-1,l,H(W.PLAIN,q.PLAIN)],R=[0,1,0],N=[t.ox,0,t.oz],I=[-1,-1,l,H(W.PLAIN,q.PLAIN)],k=Math.atan2(t.dz,t.dx);for(let A=0;A<h;A++){const z=A*s,P=z+Math.max(1.1,.3*s),E=Math.min(f,(A+1)*s-.1*s),L=Math.max(i,A?z-.1*s:i);if(!(E<i+.5)&&(r.wall=t.wall,P>L&&r.q([v(0,0,L),v(u,0,L),v(u,0,P),v(0,0,P)],N,b,n.tint),r.q([v(0,0,P),v(u,0,P),v(u,-.25,P),v(0,-.25,P)],R,b,n.tint),A===h-1&&r.q([v(0,0,E),v(u,0,E),v(u,0,f),v(0,0,f)],N,b,n.tint),r.q([v(0,0,E),v(u,0,E),g(p,E),g(x,E)],[0,-1,0],T,F([.3,.3,.29])),r.q([g(x,z+.02),g(p,z+.02),v(u,-.25,z+.02),v(0,-.25,z+.02)],R,b,F([.48,.48,.46])),r.q([g(x,z),g(p,z),g(p,E),g(x,E)],N,T,F([.07,.07,.075])),r.wall=null,!(m<5.6||z<i||z>7)))for(let D=1.6;D+1.2<u;D+=2.6){if(d()>.62)continue;const _=v(D,-2.6,0);this.box(r,_[0],_[2],z+.02,1.8,4.3,1.35,k+Math.PI/2,I,F(J(qi,d())))}}}house(e,t,i,o,n,s,h,l){const{st:f,seed:d,outer:c,c:a,rm:r,base:u}=e,w=[-1,-1,d,H(W.BRICK_RED,q.PLAIN)],M=F(J([[.8,.7,.66],[.62,.6,.58],[.9,.82,.76]],r())),m=bt(c,.08),v=c.length;for(let L=0;L<v;L++){const D=m[L],_=m[(L+1)%v],S=Math.hypot(_[0]-D[0],_[1]-D[1]);S>.3&&t.q([[D[0],-1,D[1]],[_[0],-1,_[1]],[_[0],.7,_[1]],[D[0],.7,D[1]]],[(_[1]-D[1])/S,0,-(_[0]-D[0])/S],w,M)}if(n==="gabled"&&h>1){const L=Tt(c);let D=0;for(const V of c)D=Math.max(D,(V[0]-a[0])*L[0]+(V[1]-a[1])*L[1]);const _=r()<.5?1:-1,S=a[0]+L[0]*_*(D-1.1),C=a[1]+L[1]*_*(D-1.1);this.box(t,S,C,s-.5,.7,.9,l(S,C)-s+1.4,Math.atan2(L[1],L[0]),w,M)}if(!i||f.bays)return;let x=null;const p=L=>L.street||this.isStreet(L.f.mx+L.f.ox*12,L.f.mz+L.f.oz*12)?1:0;let g=-1;for(const L of o){if(L.hidden||L.f.L<5)continue;const D=p(L);(D>g||D===g&&L.f.L>x.f.L)&&(x=L,g=D)}if(!x)return;const b=x.f,T=Math.min(b.L-1,6.5),R=(b.L-T)/2+(b.L-T-1)*(r()-.5)*.8,N=R+T,I=(R+N)/2,k=this.groundAt?Math.max(0,this.groundAt(b.ax+b.dx*I+b.ox*2,b.az+b.dz*I+b.oz*2)-u):0,A=[-1,-1,d,H(W.PLAIN,q.PLAIN)],z=F(J([[.95,.94,.9],[.86,.82,.74],[.5,.52,.5]],r())),P=k+.55,E=Math.min(s-.2,P+2.6);this.bump(i,b,R,N,k-.3,P,0,2.2,A,F([.55,.5,.45]),At|It,!1),this.bump(i,b,I-.7,I+.7,k-.2,k+.37,2.2,2.55,A,F([.6,.56,.5]),At|It,!1),this.bump(i,b,I-.7,I+.7,k-.2,k+.18,2.55,2.9,A,F([.6,.56,.5]),At|It,!1);for(const L of T>4?[R+.12,I-.85,I+.85,N-.12]:[R+.12,N-.12])this.bump(i,b,L-.1,L+.1,P,E,1.95,2.15,A,z,At);this.bump(i,b,R-.1,N+.1,E,E+.3,0,2.4,A,z,At|It|Nt),this.bump(i,b,I-.5,I+.5,P,Math.min(E-.2,P+2.1),0,.04,A,F(J([[.25,.12,.1],[.1,.16,.12],[.12,.12,.14]],r())),0,!1)}parapet(e,t,i,o,n,s,h,l,f,d=!1,c=e){const a=Jt(t,.35);if(!a)return;const r=d?et(.03+o*.06,.06,.4):.06,u=d?et(.06+o*.07,.14,.6):.14,w=f?bt(t,r):t,M=t.length,m=i+o;c.kit&&c.kit(m+.08,u);for(let v=0;v<M;v++){const x=(v+1)%M,p=a[v],g=a[x],b=w[v],T=w[x],R=g[0]-p[0],N=g[1]-p[1],I=Math.hypot(R,N);if(I<.05)continue;const k=-N/I,A=R/I;e.q([[p[0],i,p[1]],[g[0],i,g[1]],[g[0],m,g[1]],[p[0],m,p[1]]],[k,0,A],n,s);const z=m+(f?.08:0);if(c.at&&c.at(v),c.q([[b[0],z,b[1]],[T[0],z,T[1]],[g[0],z,g[1]],[p[0],z,p[1]]],[0,1,0],h,l),f){const P=T[0]-b[0],E=T[1]-b[1],L=Math.hypot(P,E)||1,D=E/L,_=-P/L;c.q([[b[0],z-u,b[1]],[T[0],z-u,T[1]],[T[0],z,T[1]],[b[0],z,b[1]]],[D,0,_],h,l),r>.12&&c.q([[b[0],z-u,b[1]],[T[0],z-u,T[1]],[t[x][0],z-u,t[x][1]],[t[v][0],z-u,t[v][1]]],[0,-1,0],h,l)}}c.done&&c.done()}ledge(e,t,i,o,n,s,h){const l=bt(t,n),f=t.length;e.kit&&e.kit(i,o,n);for(let d=0;d<f;d++){const c=(d+1)%f,a=t[d],r=t[c],u=l[d],w=l[c],M=w[0]-u[0],m=w[1]-u[1],v=Math.hypot(M,m);if(v<.05)continue;e.at&&e.at(d);const x=m/v,p=-M/v;e.q([[u[0],i,u[1]],[w[0],i,w[1]],[w[0],i+o,w[1]],[u[0],i+o,u[1]]],[x,0,p],s,h),e.q([[a[0],i+o,a[1]],[r[0],i+o,r[1]],[w[0],i+o,w[1]],[u[0],i+o,u[1]]],[0,1,0],s,h),e.q([[a[0],i,a[1]],[r[0],i,r[1]],[w[0],i,w[1]],[u[0],i,u[1]]],[0,-1,0],s,h)}e.done&&e.done()}cornice(e,t,i,o,n,s,h){const l=bt(t,o*.35),f=bt(t,o),d=t.length,c=i+n*.35,a=i+n;e.kit&&e.kit(i,o);for(let r=0;r<d;r++){const u=(r+1)%d,w=t[r],M=t[u],m=f[u][0]-f[r][0],v=f[u][1]-f[r][1],x=Math.hypot(m,v);if(x<.05)continue;e.at&&e.at(r);const p=v/x,g=-m/x,b=[p*.7,-.7,g*.7];e.q([[w[0],i,w[1]],[M[0],i,M[1]],[l[u][0],c,l[u][1]],[l[r][0],c,l[r][1]]],b,s,h),e.q([[l[r][0],c,l[r][1]],[l[u][0],c,l[u][1]],[f[u][0],c,f[u][1]],[f[r][0],c,f[r][1]]],[0,-1,0],s,h),e.q([[f[r][0],c,f[r][1]],[f[u][0],c,f[u][1]],[f[u][0],a,f[u][1]],[f[r][0],a,f[r][1]]],[p,0,g],s,h),e.q([[w[0],a,w[1]],[M[0],a,M[1]],[f[u][0],a,f[u][1]],[f[r][0],a,f[r][1]]],[0,1,0],s,h)}e.done&&e.done()}storefront(e,t,i,o,n,s,h,l=()=>0,f=null){const d=Math.max(1,Math.round(t.L/i.bayW)),c=t.L/d,a=f&&e.rel;f&&(e={q:(...p)=>{a.q(...p),e.far.q(...p)},poly:(...p)=>{a.poly(...p),e.far.poly(...p)},far:e.far});const r=(p,g,b,T,R,N,I=.5,k=f.tC)=>{const A=[t.ax+t.dx*g,t.az+t.dz*g];I>0&&(a.kh=A),this.kput(f,p,t,g,b,0,T,0,1,R,I,A,pt(N),1,1,k)},u=(p,g,b)=>[t.ax+t.dx*p+t.ox*b,g,t.az+t.dz*p+t.oz*b],w=[t.ox,0,t.oz],M=[t.dx,0,t.dz],m=yt[Z.STOREFRONT][0][3]*o,v=[-1,-1,s,H(W.PLAIN,q.PLAIN)];let x=0;for(;x<d;){const p=Math.min(d-x,1+Math.floor(n()*3)),g=x*c+.15,b=(x+p)*c-.15;if(x+=p,b-g<1.5)continue;const T=b-g;if(!(Math.max(l(g),l(b),l((g+b)/2))>.35)){if(n()<.72){let R=m+.12,N=Math.min(o-.08,R+.55+n()*.3),I=.12+n()*.06;const k=F(J(nt.sign,n()),.9+n()*.2);let A=g,z=b,P,E,L;if(f){R=o-.52,N=o-.06,I=.2;const S=(N-R)/.75;if(r("sign-fascia",b,R,T-3.2,S,k),A=g+.06,z=b-.06,P=R+.06*S,E=R+.64*S,L=.155,i.prewar&&T>=2.5&&st(s,300+x)<.6&&yt[i.win]&&yt[i.win][0][2]*o>.45)for(const C of[g+.5,b-.5])r("gooseneck-lamp",C,o,0,1,k,-.5)}const D=[n()<.85?1:0,T,n(),H(W.PLAIN,q.SIGN)],_=a&&a.kh;a&&(a.kh=null),e.q([u(A,P??R,L??I),u(z,P??R,L??I),u(z,E??N,L??I),u(A,E??N,L??I)],w,D,k,(S,C)=>[C===1||C===2?T:0,C>=2?1:0]),a&&(a.kh=_),e.q([u(g,N,0),u(b,N,0),u(b,N,I),u(g,N,I)],[0,1,0],v,k)}if(n()<.38){let R=m+.05,N=1.1+n()*.5,I=.55+n()*.25;const k=F(J(nt.awning,n())),A=[0,n()<.35?1:0,s,H(W.FABRIC,q.SIGN)];f&&(R=o-.6,N=1.3,I=.7,r("awning-shed",b,R,T-3.2,1,k,.5,A[1]?Ci:pt(k)));const z=u(g,R,.02),P=u(b,R,.02),E=u(b,R-I,N),L=u(g,R-I,N),D=Math.hypot(N,I),_=[t.ox*I/D,N/D,t.oz*I/D],S=(K,X)=>[X===1||X===2?b:g,X>=2?1:0];e.q([z,P,E,L],_,A,k,S),e.q([z,P,E,L],_.map(K=>-K),A,k.map(K=>Math.round(K*.75)),S);const C=u(g,R-I-.25,N),V=u(b,R-I-.25,N);e.q([L,E,V,C],w,A,k,S),e.q([L,E,V,C],w.map(K=>-K),A,k,S),e.poly([u(g,R,.02),u(g,R-I,N),u(g,R-I,.02)],M.map(K=>-K),A,k),e.poly([u(b,R,.02),u(b,R-I,N),u(b,R-I,.02)],M,A,k)}if(i.prewar&&n()<.14){let R=n()<.5?g+.2:b-.2,N=o+.5,I=N+1.8+n()*1.5,k=.25,A=1.15,z=.09;const P=F(J(nt.sign,n()));f&&(N=o+.62,I=N+1,z=.1,r("blade-sign",R,I+.08,0,1,P));const E=[1,A-k,n(),H(W.PLAIN,q.SIGN)];for(const L of[-1,1]){const D=R+L*z;e.q([u(D,N,k),u(D,N,A),u(D,I,A),u(D,I,k)],M.map(_=>_*L),E,P,(_,S)=>[S===1||S===2?A-k:0,S>=2?1:0])}e.q([u(R-z,N,A),u(R+z,N,A),u(R+z,I,A),u(R-z,I,A)],w,v,P)}a&&(a.kh=null)}}}bayWindow(e,t,i,o,n,s,h,l=()=>0,f=null){const d=Math.min(3.8,t.L*.5),c=.75,a=t.L*.5+(t.L>9?(h-.5)*(t.L-d-2):0),r=a-d/2,u=a+d/2,w=r+c,M=u-c,m=Math.max(n>=3?o+.15:.7,Math.max(l(r),l(u),l(a))+2.6),v=s-.45;if(v-m<2)return;if(f){const I=this.kit.pieces["bay-window"].meta,k=Math.max(1,Math.round((v-m)/o)),A=(v-m)/k,z=d/I.W,P=[t.ax+t.dx*a,t.az+t.dz*a];if(A>=I.Hr[0]&&A<=I.Hr[1]){for(let E=0;E<k;E++)this.kput(f,"bay-window",t,u,m+E*A,0,0,A-I.H,1,1,.5,P,f.tB,z);this.kput(f,"bay-window-cap",t,u,v,0,0,0,1,.35/.5,.5,P,f.tB,z),e=this.kitSink(f,P,!0)}}const x=(I,k,A)=>[t.ax+t.dx*I+t.ox*k,A,t.az+t.dz*I+t.oz*k],p=[[r,0],[w,c],[M,c],[u,0]],g=[Z.VICTORIAN,-1,h,H(i.pbr,q.WALL)];let b=0;for(let I=0;I<3;I++){const[k,A]=p[I],[z,P]=p[I+1],E=x(k,A,m),L=x(z,P,m),D=L[0]-E[0],_=L[2]-E[2],S=Math.hypot(D,_),C=[_/S,0,-D/S],V=X=>X/o,K=Math.max(.6,S/2);e.q([E,L,x(z,P,v),x(k,A,v)],C,g,i.tint,(X,O)=>[b+(O===1||O===2?K:0),V(X[1])]),b+=K}const T=p.map(([I,k])=>x(I,k,0)),R=[-1,-1,h,H(i.trimPbr,q.PLAIN)];e.poly(T.map(I=>[I[0],m,I[2]]),[0,-1,0],R,i.trimTint);const N=p.map(([I,k])=>x(I+(I<a?-.15:.15)*(k===0?1:.4),k+.15,0));e.poly(N.map(I=>[I[0],v+.35,I[2]]),[0,1,0],R,i.trimTint);for(let I=0;I<3;I++){const k=N[I],A=N[I+1],z=A[0]-k[0],P=A[2]-k[2],E=Math.hypot(z,P)||1;e.q([[k[0],v,k[2]],[A[0],v,A[2]],[A[0],v+.35,A[2]],[k[0],v+.35,k[2]]],[P/E,0,-z/E],R,i.trimTint);const L=T[I],D=T[I+1];e.q([[L[0],v,L[2]],[D[0],v,D[2]],[A[0],v,A[2]],[k[0],v,k[2]]],[0,-1,0],R,i.trimTint)}f&&(f.cell.rel.kh=null)}fireEscape(e,t,i,o,n,s,h,l,f=null){const d=Math.max(1,Math.round(t.L/i.bayW)),c=t.L/d,a=Math.floor(h()*Math.max(1,d-1)),r=a*c+.15,u=Math.min(t.L-.15,(a+2)*c-.15),w=u-r,M=1.1;if(w<2.4)return;const m=this.kit&&this.kit.pieces["fe-platform"].meta,v=this.kit&&this.kit.pieces["fe-stair"].meta,x=f&&w<=m.Wr[1]&&o>=v.Hr[0]&&o<=v.Hr[1]&&w>=v.W+.6,p=[t.ax+t.dx*(r+u)/2,t.az+t.dz*(r+u)/2];x&&(e=this.kitSink(f,p,!1));const g=(D,_,S)=>[t.ax+t.dx*D+t.ox*_,S,t.az+t.dz*D+t.oz*_],b=[t.ox,0,t.oz],T=[t.dx,0,t.dz],R=F([.1,.1,.11]),N=[-1,-1,.5,H(W.PLAIN,q.PLAIN)],I=[0,0,.5,H(W.PLAIN,q.GRATE)],k=(D,_,S,C)=>{e.q(D,_,S,R,C),e.q(D,_.map(V=>-V),S,R,C)},A=Math.min(n-1,Math.floor((s-1)/o));for(let D=1;D<=A;D++){const _=D*o+.02;if(e.q([g(r,.02,_),g(u,.02,_),g(u,M,_),g(r,M,_)],[0,1,0],N,R),e.q([g(r,.02,_-.06),g(u,.02,_-.06),g(u,M,_-.06),g(r,M,_-.06)],[0,-1,0],N,R),e.q([g(r,M,_-.06),g(u,M,_-.06),g(u,M,_),g(r,M,_)],b,N,R),x&&(this.kput(f,"fe-platform",t,u,_,0,w-m.W,0,1,1,.5,p,f.tB),D<A&&this.kput(f,D%2?"fe-stair":"fe-stair~m",t,(r+u)/2+v.W/2,_,0,0,0,1,o/v.H,.5,p,f.tB)),k([g(r,M,_),g(u,M,_),g(u,M,_+.95),g(r,M,_+.95)],b,I,(S,C)=>[C===1||C===2?w:0,C>=2?1:0]),k([g(r,.02,_),g(r,M,_),g(r,M,_+.95),g(r,.02,_+.95)],T,I,(S,C)=>[C===1||C===2?M:0,C>=2?1:0]),k([g(u,.02,_),g(u,M,_),g(u,M,_+.95),g(u,.02,_+.95)],T,I,(S,C)=>[C===1||C===2?M:0,C>=2?1:0]),D<A){const C=M-.62-.05,V=M-.05,K=D%2===0,X=K?r+.3:u-.3,O=K?u-.6:r+.6,G=_+o,Q=Math.hypot(O-X,o),B=[1,0,.5,H(W.PLAIN,q.GRATE)],$=[0,1,0];k([g(X,C,_),g(X,V,_),g(O,V,G),g(O,C,G)],$,B,(tt,at)=>[at===1||at===2?1:0,at>=2?Q:0])}}const z=o+.02,P=r+.5,E=[2,0,.5,H(W.PLAIN,q.GRATE)],L=Math.max(z-3.2,(this.groundAt?this.groundAt(t.ax+t.dx*P,t.az+t.dz*P)-l:0)+2.4);z-L>.6&&(k([g(P,M-.08,L),g(P+.45,M-.08,L),g(P+.45,M-.08,z),g(P,M-.08,z)],b,E,(D,_)=>[_===1||_===2?1:0,D[1]-L]),x&&this.kput(f,"fe-drop-ladder",t,P+.45,z,M,0,0,1,(z-L)/3.2,.5,p,f.tB)),x&&(f.cell.rel.kh=null)}balconies(e,t,i,o,n,s,h,l,f=null){const d=Math.max(1,Math.round(t.L/i.bayW)),c=t.L/d,a=this.kit&&this.kit.pieces["balcony-rail"].meta,r=f&&c-.4>=a.Wr[0]&&c-.4<=a.Wr[1],u=[t.mx,t.mz];r&&(e=this.kitSink(f,u,!1));const w=Math.floor(l*3),M=F([.86,.86,.84]),m=F([.2,.21,.22]),v=[-1,-1,l,H(W.CONCRETE_PANEL,q.PLAIN)],x=[0,0,l,H(W.PLAIN,q.GRATE)],p=(R,N,I)=>[t.ax+t.dx*R+t.ox*N,I,t.az+t.dz*R+t.oz*N],g=[t.ox,0,t.oz],b=[t.dx,0,t.dz],T=1.25;for(let R=1;R<n;R++){const N=R*o;if(N>s-1)break;for(let I=0;I<d;I++){if(w===1&&(I+R)%2||w===2&&I%3===2)continue;const k=I*c+.2,A=(I+1)*c-.2;r&&this.kput(f,"balcony-rail",t,A,N,0,A-k-a.W,0,1,1,.5,u,f.tB),e.q([p(k,0,N),p(A,0,N),p(A,T,N),p(k,T,N)],[0,1,0],v,M),e.q([p(k,0,N-.18),p(A,0,N-.18),p(A,T,N-.18),p(k,T,N-.18)],[0,-1,0],v,M),e.q([p(k,T,N-.18),p(A,T,N-.18),p(A,T,N),p(k,T,N)],g,v,M),e.q([p(k,0,N-.18),p(k,T,N-.18),p(k,T,N),p(k,0,N)],b.map(P=>-P),v,M),e.q([p(A,0,N-.18),p(A,T,N-.18),p(A,T,N),p(A,0,N)],b,v,M);const z=A-k;for(const P of[1,-1])e.q([p(k,T,N),p(A,T,N),p(A,T,N+1.05),p(k,T,N+1.05)],g.map(E=>E*P),x,m,(E,L)=>[L===1||L===2?z:0,L>=2?1:0]),e.q([p(k,0,N),p(k,T,N),p(k,T,N+1.05),p(k,0,N+1.05)],b.map(E=>E*P),x,m,(E,L)=>[L===1||L===2?T:0,L>=2?1:0]),e.q([p(A,0,N),p(A,T,N),p(A,T,N+1.05),p(A,0,N+1.05)],b.map(E=>E*P),x,m,(E,L)=>[L===1||L===2?T:0,L>=2?1:0])}}r&&(f.cell.rel.kh=null)}flatPolygon(e,t,i,o,n,s,h){let l;try{l=Me.triangulateShape(t.map(this._v2),i.map(c=>c.map(this._v2)))}catch{return}if(!l||!l.length)return;const d=t.concat(...i).map(c=>e.v(c[0],o,c[1],0,h?1:-1,0,c[0]/3,c[1]/3,n,s));for(const c of l)d[c[0]]!==void 0&&d[c[1]]!==void 0&&d[c[2]]!==void 0&&e.tri(d[c[0]],d[c[1]],d[c[2]])}heightPolygon(e,t,i,o,n){if(!t||t.length<3)return;let s;try{s=Me.triangulateShape(t.map(this._v2),[])}catch{return}if(!s||!s.length)return;const h=t.map(r=>[r[0],i(r[0],r[1]),r[1]]);let l=0,f=0,d=0;for(let r=0;r<h.length;r++){const u=h[r],w=h[(r+1)%h.length];l+=(u[1]-w[1])*(u[2]+w[2]),f+=(u[2]-w[2])*(u[0]+w[0]),d+=(u[0]-w[0])*(u[1]+w[1])}const c=Math.hypot(l,f,d)||1;l/=c,f/=c,d/=c,f<0&&(l=-l,f=-f,d=-d);const a=h.map(r=>e.v(r[0],r[1],r[2],l,f,d,r[0]/3,r[2]/3,o,n));for(const r of s)a[r[0]]!==void 0&&a[r[1]]!==void 0&&a[r[2]]!==void 0&&e.tri(a[r[0]],a[r[1]],a[r[2]])}hipRoof(e,t,i,o,n,s,h=0,l=.5,f=null){const d=E=>Math.hypot(t[(E+1)%4][0]-t[E][0],t[(E+1)%4][1]-t[E][1]),c=d(0)+d(2)>d(1)+d(3)?0:1,a=E=>[(t[E][0]+t[(E+1)%4][0])/2,(t[E][1]+t[(E+1)%4][1])/2],r=a((c+1)%4),u=a((c+3)%4),w=(d((c+1)%4)+d((c+3)%4))/4,M=u[0]-r[0],m=u[1]-r[1],v=Math.hypot(M,m);if(v<2*w+.2){this.taperRoof(e,t,Zt(t),i,o,[[1,0],[0,1]],n,s);return}const x=M/v,p=m/v,g=[r[0]+x*w,i+o,r[1]+p*w],b=[u[0]-x*w,i+o,u[1]-p*w],T=o/Math.max(.5,w),R=h?bt(t,h):t,N=i-h*T,I=R.map(E=>[E[0],N,E[1]]);h&&this.eaves(e,t,R,()=>N,l,f);const k=(c+1)%4,A=(c+2)%4,z=(c+3)%4,P=c;this.face(e,[I[P],I[k],g,b],n,s),this.face(e,[I[k],I[A],g],n,s),this.face(e,[I[A],I[z],b,g],n,s),this.face(e,[I[z],I[P],b],n,s)}taperRoof(e,t,i,o,n,s,h,l){const f=s.map(([d,c])=>t.map(a=>[i[0]+(a[0]-i[0])*d,o+n*c,i[1]+(a[1]-i[1])*d]));for(let d=0;d+1<f.length;d++){const c=f[d],a=f[d+1];for(let r=0;r<t.length;r++){const u=(r+1)%t.length;s[d+1][0]===0?this.face(e,[c[r],c[u],a[r]],h,l):this.face(e,[c[r],c[u],a[u],a[r]],h,l)}}}face(e,t,i,o){const n=t[0],s=t[1],h=t[2];let l=(s[1]-n[1])*(h[2]-n[2])-(s[2]-n[2])*(h[1]-n[1]),f=(s[2]-n[2])*(h[0]-n[0])-(s[0]-n[0])*(h[2]-n[2]),d=(s[0]-n[0])*(h[1]-n[1])-(s[1]-n[1])*(h[0]-n[0]);const c=Math.hypot(l,f,d);c>1e-8&&(l/=c,f/=c,d/=c,f<0&&(l=-l,f=-f,d=-d),e.poly(t,[l,f,d],i,o,a=>[a[0]/3,a[2]/3]))}eaves(e,t,i,o,n,s){const h=t.length,l=.18,f=[-1,-1,n,H(W.PLAIN,q.PLAIN)],d=s&&s.cat==="victorian"?F([.95,.94,.9]):F([.62,.6,.57]),c=d.map(a=>Math.round(a*.72));for(let a=0;a<h;a++){const r=(a+1)%h,u=i[a],w=i[r],M=w[0]-u[0],m=w[1]-u[1],v=Math.hypot(M,m);if(v<.05)continue;const x=o(u),p=o(w),g=o(t[a]),b=o(t[r]);e.q([[u[0],x-l,u[1]],[w[0],p-l,w[1]],[w[0],p,w[1]],[u[0],x,u[1]]],[m/v,0,-M/v],f,d),e.q([[u[0],x-l,u[1]],[w[0],p-l,w[1]],[t[r][0],Math.min(b,p)-l,t[r][1]],[t[a][0],Math.min(g,x)-l,t[a][1]]],[0,-1,0],f,c)}}box(e,t,i,o,n,s,h,l,f,d,c=null,a=null){const r=Math.cos(l),u=Math.sin(l),w=[[-n/2,-s/2],[n/2,-s/2],[n/2,s/2],[-n/2,s/2]].map(([m,v])=>[t+m*r-v*u,i+m*u+v*r]),M=o+h;for(let m=0;m<4;m++){const v=w[m],x=w[(m+1)%4],p=(v[0]+x[0])/2-t,g=(v[1]+x[1])/2-i,b=Math.hypot(p,g)||1,T=Math.hypot(x[0]-v[0],x[1]-v[1]);e.q([[v[0],o,v[1]],[x[0],o,x[1]],[x[0],M,x[1]],[v[0],M,v[1]]],[p/b,0,g/b],f,d,(R,N)=>[N===1||N===2?T/3:0,R[1]/3])}return c!==!1&&e.q(w.map(m=>[m[0],M,m[1]]),[0,1,0],c||f,a||d),w}cylinder(e,t,i,o,n,s,h,l,f,d="flat",c=0,a=null,r=null){const u=o+s,w=[];for(let M=0;M<h;M++){const m=M/h*Math.PI*2;w.push([Math.cos(m),Math.sin(m)])}for(let M=0;M<h;M++){const m=w[M],v=w[(M+1)%h],x=[(m[0]+v[0])/2,(m[1]+v[1])/2],p=Math.hypot(x[0],x[1]);e.q([[t+m[0]*n,o,i+m[1]*n],[t+v[0]*n,o,i+v[1]*n],[t+v[0]*n,u,i+v[1]*n],[t+m[0]*n,u,i+m[1]*n]],[x[0]/p,0,x[1]/p],l,f,(g,b)=>[(M+(b===1||b===2?1:0))/h*2*Math.PI*n/3,g[1]/3])}if(d==="flat")e.poly(w.map(M=>[t+M[0]*n,u,i+M[1]*n]),[0,1,0],a||l,r||f);else if(d==="cone"){const M=[t,u+c,i];for(let m=0;m<h;m++){const v=w[m],x=w[(m+1)%h];this.face(e,[[t+v[0]*n*1.06,u,i+v[1]*n*1.06],[t+x[0]*n*1.06,u,i+x[1]*n*1.06],M],a||l,r||f)}}}rooftop(e,t,i,o,n,s,h,l,f,d){const c=Math.atan2(...(()=>{const k=Tt(i);return[k[1],k[0]]})()),a=te(i),r=Math.cos(c),u=Math.sin(c),w=(k,A,z,P)=>{for(const[E,L]of[[-z,-P],[z,-P],[z,P],[-z,P],[0,0]])if(!Ee(k+E*r-L*u,A+E*u+L*r,i,o))return!1;return!0},M=(k,A,z=10)=>{for(let P=0;P<z;P++){const E=a.minX+l()*(a.maxX-a.minX),L=a.minZ+l()*(a.maxZ-a.minZ);if(w(E,L,k+.8,A+.8))return[E,L]}return null},m=F([.78,.79,.8]),v=[-1,-1,f,H(W.METAL,q.PLAIN)],x=[-1,-1,f,H(W.PLAIN,q.PLAIN)],p=[-1,-1,f,H(d.curtain?W.CONCRETE_PANEL:d.pbr,q.PLAIN)],g=d.curtain?F([.72,.73,.74]):d.tint,b=this.style.massing===!0&&e.rm,T=b?e.kit:null;let R=!!b;if(!b&&h>40&&s>400){const k=Zt(i);for(let A=0;A<6;A++){const z=Math.sqrt(s)*(.42-A*.05);if(z<4)break;if(w(k[0],k[1],z/2+1,z*.35+1)){const P=3.5+l()*4.5;d.curtain?this.box(t,k[0],k[1],n,z,z*.7,P,c,[d.glassVariant,1,f,H(W.PLAIN,q.CURTAIN)],d.glassTint,x,F([.5,.5,.5])):this.box(t,k[0],k[1],n,z,z*.7,P,c,p,g,[-1,-1,f,H(W.ROOF_TAR,q.PLAIN)],d.roofTint),R=!0,l()<.6&&this.box(t,k[0],k[1],n+P,z*.6,z*.4,2.2,c,v,m,x,F([.4,.4,.42]));break}}}if(!R&&e.floors>=5&&s>150){const k=M(2.2,3);k&&this.box(t,k[0],k[1],n,4.4,6,3.6,c,p,g,[-1,-1,f,H(W.ROOF_TAR,q.PLAIN)],d.roofTint)}const N=Math.min(8,Math.floor(s/500)+(s>200?1:0));for(let k=0;k<N;k++){const A=1.6+l()*3.4,z=1.2+l()*2.4,P=1+l()*1.6,E=M(A/2,z/2,8);E&&this.rooftopPiece("hvac",t,E[0],E[1],n,A,z,P,c,v,T?Pe:m,x,F([.34,.35,.36]),T)}b&&!(d.curtain&&h>=60)&&this.roofPlant(e,t,i,n,s,h,c,w,p,g);let I=0;if(d.prewar&&e.floors>=4&&e.floors<=16&&s>180&&l()<.12){const k=1.7+l()*.9,A=M(k+.5,k+.5);if(A&&T)l(),I=k;else if(A){const z=F([.16,.16,.17]);for(const[P,E]of[[-1,-1],[1,-1],[1,1],[-1,1]])this.box(t,A[0]+P*k*.6,A[1]+E*k*.6,n,.22,.22,2,0,x,z);this.box(t,A[0],A[1],n+1.9,k*1.9,k*1.9,.12,0,x,z),this.cylinder(t,A[0],A[1],n+2.02,k,3.2+l()*1.6,12,[-1,-1,f,H(W.WOOD_SIDING,q.PLAIN)],F([.62,.48,.36]),"cone",.9,[-1,-1,f,H(W.ROOF_TAR,q.PLAIN)],F([.3,.3,.3]))}}if(T&&this.roofLine(e,t,n,h,c,w,p,g,I||d.prewar&&e.floors>=4&&e.floors<=16&&s>180&&st(f,26)<.25&&1.7+st(f,27)*.9,v,m),h>85&&l()<.4){const k=1+Math.floor(l()*3);for(let A=0;A<k;A++){const z=M(.4,.4);if(!z)continue;const P=8+l()*18;if(T){w(z[0],z[1],2.5,2.5)&&this.rooftopPiece("antenna",t,z[0],z[1],n,.35,.35,Math.min(P,14),c,v,m,null,null,T),l();continue}this.box(t,z[0],z[1],n,.35,.35,P,c,v,m),this.box(t,z[0],z[1],n+P,.5,.5,.4,0,[2,-1,l(),H(W.PLAIN,q.LED)],F([1,.1,.05]))}}if(h<16&&s>260&&(d.cat==="industrial"||d.cat==="masonry"||d.cat==="office")&&l()<.5){const k=1+Math.floor(l()*Math.min(4,s/300));for(let A=0;A<k;A++){const z=3+l()*5,P=1.4,E=M(z/2,P/2);if(!E)continue;if(T){this.rooftopPiece("skylight",t,E[0],E[1],n,z,P,.95,c,x,F([.7,.7,.7]),null,null,T);continue}const L=(V,K,X)=>[E[0]+V*r-K*u,X,E[1]+V*u+K*r],D=[1,-1,f,H(W.PLAIN,q.CURTAIN)],_=F([.7,.78,.82]);this.box(t,E[0],E[1],n,z,P,.35,c,x,F([.7,.7,.7]));const S=n+.35,C=S+.6;this.face(t,[L(-z/2,-P/2,S),L(z/2,-P/2,S),L(z/2,0,C),L(-z/2,0,C)],D,_),this.face(t,[L(-z/2,P/2,S),L(z/2,P/2,S),L(z/2,0,C),L(-z/2,0,C)],D,_)}}if((d.cat==="res"||d.curtain||d.cat==="office")&&h<70&&s>300&&l()<.22){const k=Jt(i,2.2);if(k&&Math.abs(Pt(k))>60&&Ne(k)){const A=n+.45;this.flatPolygon(t,k,[],A,[-1,-1,f,H(W.GRASS,q.PLAIN)],F([.95,1,.92]),!0);for(let z=0;z<k.length;z++){const P=k[z],E=k[(z+1)%k.length],L=E[0]-P[0],D=E[1]-P[1],_=Math.hypot(L,D);_<.1||t.q([[P[0],n,P[1]],[E[0],n,E[1]],[E[0],A+.1,E[1]],[P[0],A+.1,P[1]]],[D/_,0,-L/_],[-1,-1,f,H(W.CONCRETE_PANEL,q.PLAIN)],F([.8,.8,.78]))}}}}roofPlant(e,t,i,o,n,s,h,l,f,d){if(s<15||n<250)return;const c=e.rm,a=Zt(i),r=e.seed,u=Math.cos(h),w=Math.sin(h),M=[-1,-1,r,H(W.METAL,q.PLAIN)],m=[-1,-1,r,H(W.ROOF_TAR,q.PLAIN)],v=F([.36,.36,.38]),x=et(2.5+s*.04,3,7)+c()*1.5,p=te(i);for(let g=0;g<36;g++){const b=Math.sqrt(n)*(.55-g%6*.08);if(b<5)continue;const T=(c()-.5)*b*.3,R=(c()-.5)*b*.2,N=g<5?a[0]+T*u-R*w:p.minX+c()*(p.maxX-p.minX),I=g<5?a[1]+T*w+R*u:p.minZ+c()*(p.maxZ-p.minZ);if(!l(N,I,b/2+1,b*.35+1))continue;this.rooftopPiece("screen",t,N,I,o,b,b*.7,x,h,M,F(J([[.62,.63,.64],[.48,.49,.5],[.78,.77,.74]],c())),m,v);const k=c()<.5?1:-1,A=N+k*(b/2+2.4)*u,z=I+k*(b/2+2.4)*w;if(s>35&&l(A,z,1.8,2.5)){const P=e.kit,E=F(J(nt.concrete,c()));this.rooftopPiece("bulkhead",t,A,z,o,3.6,5,P?3.4:x*.7+1.5,h,P?f:[-1,-1,r,H(W.CONCRETE_PANEL,q.PLAIN)],P?d:E,m,e.st.roofTint,P)}if(s>45&&b>9)for(const P of[-.22,.22]){const E=N+P*b*u,L=I+P*b*w;this.rooftopPiece("cooling-tower",t,E,L,o+x,3.4,3.4,2.8,h,M,e.kit?Pe:F([.7,.72,.72]),[-1,-1,r,H(W.METAL,q.PLAIN)],v,e.kit)}return}}roofLine(e,t,i,o,n,s,h,l,f,d,c){const{st:a,seed:r,floors:u,outer:w,parapet:M,kit:m}=e,v=te(w),x=[-1,-1,r,H(W.ROOF_TAR,q.PLAIN)];let p=null;for(let L=0;L<w.length;L++){const D=zt(w[L],w[(L+1)%w.length],!0);D&&D.L>=8&&this.isStreet(D.mx+D.ox*4.5,D.mz+D.oz*4.5)&&(!p||D.L>p.L)&&(p=D)}const g=p?Math.atan2(p.dz,p.dx):0;let b=30;const T=[],R=(L,D,_,S,C,V,K,X,O=0)=>{const G=Math.max(D,_)+.4,Q=(B,$)=>T.every(tt=>Math.hypot(B-tt[0],$-tt[1])>G+tt[2]);for(let B=0;p&&B<4;B++){const $=p.L*(.2+.6*st(r,b++)),tt=_+.9+M*.5,at=p.ax+p.dx*$-p.ox*tt,ct=p.az+p.dz*$-p.oz*tt;if($>D+1&&$<p.L-D-1&&s(at,ct,G,G)&&Q(at,ct))return T.push([at,ct,G]),this.rooftopPiece(L,t,at,ct,i,O||D*2,O||_*2,S,g+Math.PI,C,V,K,X,m),!0}for(let B=0;B<6;B++){const $=v.minX+st(r,b++)*(v.maxX-v.minX),tt=v.minZ+st(r,b++)*(v.maxZ-v.minZ);if(s($,tt,D+.8,_+.8)&&Q($,tt))return T.push([$,tt,G]),this.rooftopPiece(L,t,$,tt,i,O||D*2,O||_*2,S,n,C,V,K,X,m),!0}return!1};if(f&&R("tank",f,f,f*2*7/3.8,[-1,-1,r,H(W.WOOD_SIDING,q.PLAIN)],F([.62,.48,.36])),u>=3&&o<=35&&(R("bulkhead",1.6,2.1,2.6+st(r,20)*.8,h,l,x,a.roofTint)||R("hatch",.5,.8,1.5,h,F([.4,.42,.44])),u>=5&&R("overrun",1.4,1.4,3.8+st(r,21)*1.2,h,l,x,a.roofTint)),o>45&&o<=85&&st(r,28)<.45&&R("antenna",2.5,2.5,8+st(r,29)*6,d,c,null,null,.35),!p||!(M>0)||a.curtain||o>45||!(a.prewar||a.cat==="masonry"||st(r,22)<.5))return;const N=st(r,23),I=.6+st(r,24)*.9,k=i+M+.08,A=.35,z=[-1,-1,r,H(a.trimPbr,q.PLAIN)],P=[-1,-1,r,H(a.pbr,q.WALLONLY)],E=(L,D,_,S)=>{const C=p.ax+p.dx*L-p.ox*A/2,V=p.az+p.dz*L-p.oz*A/2;this.box(t,C,V,_,D,A,S,g,P,l,z,a.trimTint),this.box(t,C+p.ox*.06,V+p.oz*.06,_+S,D+.24,A+.24,.16,g,z,a.trimTint)};if(N<.7){const L=p.L*(.3+st(r,25)*.2);E(p.L/2,L,k,I),N<.25&&L>5&&E(p.L/2,L*.45,k+I+.16,I*.6)}else for(const L of[.45,p.L-.45])E(L,.9,k,I)}rooftopPiece(e,t,i,o,n,s,h,l,f,d,c,a,r,u=null){const w=this.roofKit&&this.roofKit[e],M=u&&Fi[e];if(w)return w(t,i,o,n,s,h,l,f);if(!M)return this.box(t,i,o,n,s,h,l,f,d,c,a,r);const m=u.cell.rel,v=this.kit.pieces[M].meta;l>=2.5&&(m.kh=[i,o],this.box(m,i,o,n,s,h,l,f,d,c,a,r),m.kh=null,this.box(u.cell.far,i,o,n,s,h,l,f,d,c,a,r));const x=l/v.sy,p=v.scale==="xyz"?s/v.sx:v.scale==="uniform"?x:1,g=v.scale==="xyz"?h/v.sz:v.scale==="uniform"?x:1,b=!!v.masonry,T=b&&pt(c.map(R=>Math.round(R*.88)));u.plan.put(this.kit.index[b&&u.brick?`${M}-brick`:M],i,n+u.base,o,-Math.sin(f),Math.cos(f),0,0,1,x,.5,i,o,b&&!u.brick?T:u.tA,b?u.tB:pt(c),b&&u.brick?T:u.tC,p,g)}build(e){const t=[];this.stats={baseTris:0,nearTris:0,farTris:0,windows:0,windowTris:0,cells:0,chunks:0,detailed:this.detailed};for(const o of this.base){const n=o.build(e,"buildings");n&&(t.push(n),this.stats.baseTris+=o.tris,this.stats.chunks++)}const i=Ue();for(const o of this.cells){const n=He(o);if(!o.near.n&&!o.wins.n&&!o.far.n&&!n)continue;const s=new oi;s.name="buildings-detail",s.position.set(o.cx,40,o.cz);const h=new pe;h.name="buildings-near";const l=(n?Lt.merge(o.near,o.rel):o.near).build(e,"buildings-near-walls");l&&h.add(l);const f=o.wins.build(e,i);f&&h.add(f);for(const c of h.children)c.position.set(-o.cx,-40,-o.cz),c.updateMatrix();const d=o.far.build(e,"buildings-far")||new si;d.position.set(-o.cx,-40,-o.cz),d.updateMatrix(),s.addLevel(h,0),s.addLevel(d,this.lodDist,.05),s.updateMatrix(),t.push(s),o.lod=s,this.stats.nearTris+=o.near.tris+(n?o.rel.tris:0),this.stats.farTris+=o.far.tris,this.stats.windows+=o.wins.n,this.stats.windowTris+=o.wins.n*Ke,this.stats.cells++}return this.stats.totalTris=this.stats.baseTris+this.stats.nearTris+this.stats.farTris+this.stats.windowTris,t}}const Gt=[],Ui=4,Ki=1<<17;function de(y){const e=Gt.pop();return e?(e.n=0,e.ni=0,e.wall=null,e.occ=null,e.hasSk=!1,e):new Mt(y)}function me(y){y instanceof Mt&&!(y instanceof Lt)&&Gt.length<Ui&&y.vcap<=Ki&&Gt.push(y)}function gn(){const y=Gt.length;return Gt.length=0,y}class vt{constructor(){this.n=0,this.ni=0,this.wall=null}v(){return this.n++}tri(){this.ni+=3}quad(){this.ni+=6}q(){this.n+=4,this.ni+=6}poly(e){this.n+=e.length,this.ni+=3*Math.max(0,e.length-2)}lift(){}add(){this.n++}get tris(){return 0}geometry(){return null}build(){return null}}class xn extends Gi{constructor(e,t={},i="full"){super(e,{...t,grid:!1,nearDetail:i!=="low"}),this.mode=i,this.tileBase=i==="near"?new vt:de(4096),i!=="near"&&(this.tileBase.occ=[]),this.tileCells=new Map,this.detailedIds=[]}baseFor(){return this.tileBase}cellFor(e,t){const i=this.cellIndex(e,t);let o=this.tileCells.get(i);if(!o){const[n,s]=this.cellCentre(i),h=this.mode;o={key:i,cx:n,cz:s,near:h==="low"?new vt:de(2048),far:h==="near"?new vt:de(1024),wins:h==="low"?new vt:new Ge,rel:h==="low"?new vt:new Lt(512),kit:h!=="low"&&this.kit?new De:null},this.tileCells.set(i,o)}return o}*meshes(e){const t={base:null,cells:[],bytes:0,tris:0},i=n=>{if(n&&n.geometry)for(const s in n.geometry.attributes)t.bytes+=n.geometry.attributes[s].array.byteLength;n&&n.geometry&&n.geometry.index&&(t.bytes+=n.geometry.index.array.byteLength)};this.tileBase.n&&!(this.tileBase instanceof vt)&&(t.base=this.tileBase.build(e,"buildings"),i(t.base),t.tris+=this.tileBase.tris,yield),me(this.tileBase),this.tileBase=null;const o=Ue();for(const n of this.tileCells.values()){const s={key:n.key,cx:n.cx,cz:n.cz,far:null,near:null,kit:n.kit};n.far.n&&!(n.far instanceof vt)&&(s.far=n.far.build(e,"buildings-far"),s.far.position.set(-n.cx,-40,-n.cz),s.far.updateMatrix(),i(s.far),t.tris+=n.far.tris,yield);const h=He(n);if((n.near.n||n.wins.n||h)&&!(n.near instanceof vt)){const l=new pe;l.name="buildings-near";const f=(h?Lt.merge(n.near,n.rel):n.near).build(e,"buildings-near-walls");f&&(l.add(f),i(f),t.tris+=n.near.tris+(h?n.rel.tris:0)),yield;const d=n.wins.build(e,o);d&&(l.add(d),i(d),t.tris+=n.wins.n*Ke,t.windows=(t.windows||0)+n.wins.n);for(const c of l.children)c.position.set(-n.cx,-40,-n.cz),c.updateMatrix();s.near=l,yield}(s.far||s.near||n.keep)&&t.cells.push(s),me(n.far),me(n.near)}return this.tileCells.clear(),t}}function zt(y,e,t){const i=e[0]-y[0],o=e[1]-y[1],n=Math.hypot(i,o);if(n<.05)return null;let s=o/n,h=-i/n;t||(s=-s,h=-h);const l=t?1:0,f=t?0:1;return{ax:y[0],az:y[1],dx:i/n,dz:o/n,ox:s,oz:h,L:n,mx:(y[0]+e[0])/2,mz:(y[1]+e[1])/2,uDir0:f,uDir1:l}}function $i(y,e,t,i,o){const n=[e,t];for(const c of i)c[2]>e&&c[2]<t&&n.push(c[2]),c[3]>e&&c[3]<t&&n.push(c[3]);n.sort((c,a)=>c-a);const s=n.filter((c,a)=>a===0||c-n[a-1]>.004);let h=null,l=0,f=null;const d=c=>{if(f)for(const[a,r]of f)o(a,r,l,c)};for(let c=0;c+1<s.length;c++){const a=s[c],r=s[c+1],u=(a+r)/2,w=i.filter(x=>x[2]<=u&&x[3]>=u).map(x=>[x[0],x[1]]).sort((x,p)=>x[0]-p[0]),M=[];let m=0;for(const[x,p]of w)x>m+.004&&M.push([m,x]),m=Math.max(m,p);y>m+.004&&M.push([m,y]);const v=M.map(x=>`${x[0].toFixed(3)}:${x[1].toFixed(3)}`).join("|");v!==h&&(d(a),h=v,l=a,f=M)}d(s[s.length-1])}function Ne(y){let e=0;for(let t=0;t<y.length;t++){const i=y[t],o=y[(t+1)%y.length],n=y[(t+2)%y.length],s=(o[0]-i[0])*(n[1]-o[1])-(o[1]-i[1])*(n[0]-o[0]);if(Math.abs(s)<1e-6)continue;const h=Math.sign(s);if(e&&h!==e)return!1;e=h}return!0}function ji(y,e){for(let t=0;t<y.length;t++){const i=y[t],o=y[(t+1)%y.length];if((i[0]-e[0])*(o[1]-e[1])-(i[1]-e[1])*(o[0]-e[0])<=0)return!1}return!0}function Tt(y){let e=0,t=[1,0];for(let i=0;i<y.length;i++){const o=y[i],n=y[(i+1)%y.length],s=n[0]-o[0],h=n[1]-o[1],l=Math.hypot(s,h);l>e&&(e=l,t=[s/l,h/l])}return t}function Xi(y){const e=Tt(y);let t=1/0,i=-1/0;for(const o of y){const n=-o[0]*e[1]+o[1]*e[0];t=Math.min(t,n),i=Math.max(i,n)}return i-t}function Jt(y,e){const t=y.length,i=[];for(let o=0;o<t;o++){const n=y[(o+t-1)%t],s=y[o],h=y[(o+1)%t],l=s[0]-n[0],f=s[1]-n[1],d=Math.hypot(l,f),c=h[0]-s[0],a=h[1]-s[1],r=Math.hypot(c,a);if(d<1e-6||r<1e-6)return null;const u=-f/d,w=l/d,M=-a/r,m=c/r;let v=u+M,x=w+m;const p=Math.hypot(v,x);p<.001?(v=u,x=w):(v/=p,x/=p);const g=Math.max(.35,v*u+x*w),b=Math.min(e/g,e*2.5,d*.45,r*.45);i.push([s[0]+v*b,s[1]+x*b])}return i}function bt(y,e){const t=y.length,i=[];for(let o=0;o<t;o++){const n=y[(o+t-1)%t],s=y[o],h=y[(o+1)%t],l=s[0]-n[0],f=s[1]-n[1],d=Math.hypot(l,f)||1e-6,c=h[0]-s[0],a=h[1]-s[1],r=Math.hypot(c,a)||1e-6,u=f/d,w=-l/d,M=a/r,m=-c/r;let v=u+M,x=w+m;const p=Math.hypot(v,x);p<.001?(v=u,x=w):(v/=p,x/=p);const g=Math.max(.4,v*u+x*w),b=Math.min(e/g,e*2.5);i.push([s[0]+v*b,s[1]+x*b])}return i}function Zi(y,e,t,i){const o=[];for(let n=0;n<y.length;n++){const s=y[n],h=y[(n+1)%y.length];o.push(s);const l=(s[0]-e[0])*t+(s[1]-e[1])*i,f=(h[0]-e[0])*t+(h[1]-e[1])*i;if(l>1e-6&&f<-1e-6||l<-1e-6&&f>1e-6){const d=l/(l-f);o.push([s[0]+(h[0]-s[0])*d,s[1]+(h[1]-s[1])*d])}}return o}function Vi(y,e,t){const i=-t[1],o=t[0],n=l=>(l[0]-e[0])*i+(l[1]-e[1])*o,s=y.filter(l=>n(l)>=-1e-6),h=y.filter(l=>n(l)<=1e-6);return[s,h].filter(l=>l.length>=3&&Math.abs(Pt(l))>.1)}export{Gi as B,oe as D,Mt as G,Yt as K,q as M,vt as N,xn as T,Ke as U,pn as a,vn as b,un as c,dn as d,H as e,hn as f,Rt as g,fn as h,Jt as i,De as j,Tt as k,cn as l,mn as m,bt as o,gi as p,gn as r,Ht as t};
