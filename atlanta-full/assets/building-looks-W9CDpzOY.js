import{a2 as M,D as z,C as E}from"./atlanta-drive-CxS2SiyR.js";const P=e=>new E(e),x={current:{label:"Current"},stylized:{label:"A. Clean stylized",palette:["#f3efe6","#e9dcc3","#d8c8a8","#c4b08e","#cdd1d4","#a7afb6","#7f878f","#565d66","#a56a59","#7f5347","#c48a69","#75503f","#7bb08f","#e3b596","#e8d08c","#90b2c8","#d09b87","#3b4047","#bfc2c4","#dcd8cf"],cities:{miami:["#f5f0e6","#f3e2bd","#f1bdb6","#ec9a82","#f5cba8","#f4b68c","#a8d8c0","#8ecdcd","#a8c8e6","#dcc6ee","#f2dc8c"],nyc:["#e6dcc8","#cfc0a4","#a99878","#8c9198","#636a72","#3d424a","#8d5547","#6b433a","#7c5c4a","#b38d69","#c8cbcf"]},boost:1.35,lift:1.3,detail:0,age:[0,0,.3,0],wall:[-.16,.8,.14,0],ink:["#2c3138",0],trimHi:"#bab5aa",glass:{mix:1,env:.6,streak:0,day:.4,hi:"#6d98bf",lo:"#26313b"},facade:[0,1,.25]},clean:{label:"B. Clean realistic",detail:{0:.8,1:.6,2:.75,3:.5,4:.55,5:.6,6:.6,7:.5,8:.7,9:.75,10:.7,11:.5},layers:{1:6,4:5,6:5,7:3},sizes:{0:2.6,2:1.5},age:[0,0,.6,.5],wall:[0,.92,0,.5],glass:{mix:.35,env:1.1,day:1,hi:"#a9bccb",lo:"#5d666e"},facade:[.25,1,1]},illustrated:{label:"C. Illustrated",palette:["#f4ebdc","#f1c25f","#ea8463","#d0513c","#8f3a2e","#5aa59b","#6a8dc8","#a58ac2","#efa3ae","#e3d3b6","#cdb592","#9aa4ae","#7d8594","#4b5263","#46403f"],cities:{miami:["#fff3e0","#ffe3b3","#ffd45e","#ff9d8a","#ff9db2","#ffb07a","#ffc793","#62cdb0","#4fbcc8","#84bdf0","#cba8f2"]},boost:2.1,lift:1.2,detail:0,age:[0,0,0,0],wall:[-.6,.85,.2,0],ink:["#1b2030",.85],trimHi:"#1b2030",glass:{mix:1,env:.35,streak:.9,day:.15,hi:"#a0c6e2",lo:"#46586e"},shade:[.86,.92,1.1],sun:[1.12,1.04,.92],facade:[0,0,0]}},y=e=>Math.sqrt(Math.max(0,e)),S=(e,l)=>(e.cities&&e.cities[l]||e.palette).map(f=>{const a=P(f);return Object.assign(a,{q:a.toArray().map(y)})});function w(e,l,f,a,r,n){const c=(.2126*e+.7152*l+.0722*f)*n,v=y(c+(e*n-c)*r),u=y(c+(l*n-c)*r),t=y(c+(f*n-c)*r);let m=a[0],o=1/0;for(const i of a){const b=(v-i.q[0])**2+(u-i.q[1])**2+(t-i.q[2])**2;b<o&&(o=b,m=i)}return m}function H(e,l){const f=x[e];if(!f||!f.palette)return{};const a=S(f,l);return{farTint:(r,n)=>n.curtain?r:w(...r,a,f.boost,f.lift).toArray()}}function D(e,l){const f=S(e,l),a=new Uint8Array(512*1024*4);[[e.boost,e.lift],[e.boost*1.4,1],[1,e.lift],[1,1]].forEach(([n,c],v)=>{for(let u=0;u<32;u++)for(let t=0;t<64;t++)for(let m=0;m+t<64;m++){const o=3*(u/31)**2,i=(((v*4+(u>>3))*64+t)*512+(u&7)*64+m)*4,{q:b}=w(o*m/63,o*(63-m-t)/63,o*t/63,f,n,c);a[i]=b[0]*255+.5,a[i+1]=b[1]*255+.5,a[i+2]=b[2]*255+.5,a[i+3]=255}});const r=new z(a,512,1024);return r.needsUpdate=!0,r}const F=e=>`
uniform highp sampler2D uLkSnap;
vec3 lkNear(vec3 c, int table) {
  float s = max(1e-4, c.r + c.g + c.b);
  ivec3 i = ivec3(vec3(c.rb / s * 63.0, min(1.0, sqrt(s / 3.0)) * 31.0) + 0.5);
  i.y = min(i.y, 63 - i.x);
  vec3 p = texelFetch(uLkSnap, ivec2((i.z & 7) * 64 + i.x, (table * 4 + (i.z >> 3)) * 64 + i.y), 0).rgb;
  return p * p;
}
vec3 lkShaded(vec3 c) { // Miami bakes the shade under its ledges into the tint: the entry of the lit colour, the shade kept
  float s = max(0.02, max(c.r, max(c.g, c.b))) / 0.9;
  return lkNear(c / s, 1) * min(1.0, s * ${s(e.lift)});
}
`,s=e=>e.toFixed(4),k=e=>{const[l,f,a]=Array.isArray(e)?e:P(e).toArray();return`vec3(${s(l)}, ${s(f)}, ${s(a)})`},G=e=>`
${e.palette?F(e):""}${e.detail?`uniform vec2 uLk[16]; // per wall set: x the set sampled, y the photo's variation kept (1 as is, 0 its mean)
`:""}
float lkStreak(vec2 f, float px) { // a painted highlight across a window, gone where windows are a few pixels
  float d = f.x + 0.6 * f.y - 0.62;
  return (smoothstep(-0.08, -0.04, d) - smoothstep(0.02, 0.06, d) + 0.6 * (smoothstep(0.1, 0.12, d) - smoothstep(0.15, 0.17, d))) * (1.0 - smoothstep(0.04, 0.15, px));
}
`,j=`vec2 fWu = vWuv / uPbrSize[fPi];
vec4 fPA = texture(uPA, vec3(fWu, fPbrF));
vec4 fPN = texture(uPN, vec3(fWu, fPbrF));`,q=e=>e.detail?`
vec2 lkS = uLk[fPi]; int lkL = int(lkS.x + 0.5); fPbrF = lkS.x;
vec2 fWu = vWuv / uPbrSize[lkL];
vec4 fPA = texture(uPA, vec3(fWu, fPbrF));
vec4 fPN = texture(uPN, vec3(fWu, fPbrF));
fPA = mix(vec4(textureLod(uPA, vec3(0.5, 0.5, fPbrF), 16.0).rgb, 1.0), fPA, lkS.y); // the photo's patches and stains pressed toward its mean
fPN = mix(vec4(0.5, 0.5, 0.82, 1.0), fPN, lkS.y);`:`
vec2 fWu = vWuv / uPbrSize[fPi];
vec4 fPA = vec4(textureLod(uPA, vec3(0.5, 0.5, fPbrF), 16.0).rgb, 1.0); // the set's mean: no photo texture
vec4 fPN = vec4(0.5, 0.5, 0.82, 1.0);`,B=(e,l)=>{const[f,a,r,n]=e.wall,[c,v]=e.ink||["",0],u=e.glass;return`
// ---- building looks: the wall's colour, its lines, the glass colour (samples/shared/building-looks.js)
${e.palette?`if ((fMode < 2 || fMode == 3) && fPi != 12 && fPi != 14) fCol = ${l?"lkShaded(fCol)":"lkNear(fCol, 0)"}; // walls, plain surfaces, roofs (not grass, fabric)`:""}
if (vWall.z > 0.5 && fMode <= 1) {
  vec2 lkFw = fwidth(vFuv) + 1e-4;
  float hs = vWPos.y - vWall.x, gf = 1.0 - clamp((vFuv.y - 1.0) / lkFw.y + 0.5, 0.0, 1.0); // the ground floor
  fCol *= mix(1.0, ${s(a)}, gf);
  ${f?`fCol *= 1.0 + ${s(f)} * fPulse(vFuv.y, 0.03, lkFw.y) * smoothstep(0.6, 0.9, vFuv.y); // floor lines above it`:""}
  ${r?`fCol *= 1.0 + ${s(r)} * (smoothstep(0.0, 40.0, hs) - 0.5);`:""}
  ${n?`if (lkL == 5 && fPi == 4) fCol *= 1.0 - ${s(n)} * max(fPulse(vFuv.y, 0.012, lkFw.y), fPulse(vFuv.x * 0.5, 0.008, lkFw.x * 0.5)); // precast panels: a joint at each floor and every second bay`:""}
  ${v?`float od = vWall.y - vWPos.y; // under the cornice (an overhang)
  fCol = mix(fCol, ${k(c)}, ${s(v)} * min(1.0, (1.0 - smoothstep(0.1, 0.3, hs)) + (vWall.y > -1e3 && od > -0.02 ? 1.0 - smoothstep(0.08, 0.25, od) : 0.0)));`:""}
}
vec3 lkWall = fCol; // before the micro grain, which would tip single pixels over the frames' light or dark
vec3 lkGlassC = mix(vec3(0.025), mix(${k(u.lo)}, ${k(u.hi)}, smoothstep(-0.3, 0.5, dot(reflect(-fRd, fNg), fUpV))), ${s(u.mix)} * (1.0 - uNight));
`};function d(e,l,f,a,r){return e.includes(l)?e.replace(l,()=>f):(r.add(a),e)}const N=e=>e.sun?`reflectedLight.indirectDiffuse *= ${k(e.shade)}; reflectedLight.directDiffuse *= ${k(e.sun)};`:"",C=`fRough = mix(fRough, 0.9, 0.4 * stk);
  }
#endif
}
`,K="diffuseColor.rgb *= fCol;";function O(e,l,f,a){const[r,n,c,v]=l.age,u=l.glass;let t=e.fragmentShader;t=d(t,"float fHash(vec2 p)",`${G(l)}float fHash(vec2 p)`,"head",a),t=d(t,j,q(l),"sets",a),t=d(t,"float fNStr = 1.0;",`float fNStr = 1.0;${B(l,f)}`,"wall",a),l.trimHi&&(t=d(t,"fRough = d0.g; fMetal = d0.b; fNStr = 0.25;",`fCol = dot(lkWall, vec3(0.2126, 0.7152, 0.0722)) < 0.2 ? ${k(l.trimHi)} : ${k(l.ink[0])}; fMetal = 0.0; fRough = 0.5; fNStr = 0.25;`,"frames",a)),t=d(t,"fCol = vec3(0.025);","fCol = lkGlassC;","glass",a),t=d(t,"fEnv = 1.5;",`fEnv = ${s(1.5*u.env)};${u.streak?` fCol *= 1.0 + ${s(u.streak)} * lkStreak(f, px);`:""}`,"glass reflection",a),t=d(t,"mix(fCol0, vec3(0.025), cov)","mix(fCol0, lkGlassC, cov)","far glass",a),t=d(t,"fCol = tint * 0.05;",`fCol = mix(tint * 0.05, lkGlassC * (0.6 + 0.8 * tint), ${s(u.mix)});
  ${u.streak?`{ float sx = (vWuv.x * 0.8 + vWuv.y) / 23.0; fCol *= 1.0 + ${s(u.streak)} * fPulse(sx, 0.035, fwidth(sx) + 1e-4); }`:""}`,"curtain glass",a),t=d(t,"fEnv = mix(0.6, 1.8, smoothstep(2.0, 25.0, g.y)) * envK;",`fEnv = mix(0.6, 1.8, smoothstep(2.0, 25.0, g.y)) * envK * ${s(u.env)};`,"curtain reflection",a),r||(t=d(t,"if (lay >= 0.0 && fMode <= 1 && vFuv.y > 1.0) {","if (false) {","drips",a)),t=d(t,"(0.45 * foot + 0.15 * gf + 0.35 * uc + 0.55 * dr)",`(${s(.45*c)} * foot + 0.15 * gf + ${s(r)} * (0.35 * uc + 0.55 * dr))`,"grime",a),t=d(t,"fCol *= 1.0 - 0.14 * stk - 0.12 * gr;",`fCol *= 1.0 - ${s(.14*n)} * stk - ${s(.12*c)} * gr;`,"streaks",a),t=d(t,"(1.0 - 0.34 * gr) * mix(vec3(1.0), vec3(0.94, 0.9, 0.84), gr)",`(1.0 - ${s(.34*c)} * gr) * mix(vec3(1.0), vec3(0.94, 0.9, 0.84), ${s(c)} * gr)`,"splash",a);const m=t.indexOf(C),o=t.indexOf(K);if(m<0||o<m)a.add("city weathering");else{let i=t.slice(m+C.length,o);i.trim()&&(i=!v&&!f?"":`vec3 lkCol = fCol;
${i}if (fGlass < 0.5 && !(fMode == 3 && vInfo.x > 3.5 && vInfo.x < 5.5)) fCol = mix(lkCol, fCol, ${s(v)});
`),t=`${t.slice(0,m+C.length)}${i}if (fGlass > 0.5) fEmis *= mix(1.0, ${s(u.day)}, fDay);
${t.slice(o)}`}l.sun&&(t=d(t,`reflectedLight.directDiffuse *= mix(1.0, fAO, 0.35);
}`,`reflectedLight.directDiffuse *= mix(1.0, fAO, 0.35);
}
${N(l)}`,"light",a)),e.fragmentShader=t}function U(e,l,f,a){let r=e.vertexShader,n=e.fragmentShader;const c=typeof l.detail=="object"?l.detail[0]:l.detail,v=l.glass;l.palette&&(r=d(r,"attribute vec2 aSt;",`${F(l)}attribute vec2 aSt;`,"kit head",a),r=d(r,"vColor.rgb = iB * (k == 6 ? 0.85 : 1.0); }",`vColor.rgb = iB * (k == 6 ? 0.85 : 1.0);
  if (k != 4 && k != 7 && k < 9) vColor.rgb = ${f?"k > 2 ? lkShaded(vColor.rgb) : ":""}lkNear(vColor.rgb, k == 1 ? 0 : k < 3 ? 2 : 3); }`,"kit tint",a)),l.palette&&(r=d(r,"vStripe = iC;","vStripe = aMat > 7.5 && aMat < 8.5 ? lkNear(iC, 3) : iC;","kit stripes",a)),n=d(n,"uniform float uLamp, uNight;","uniform float uLkNight; uniform float uLamp, uNight;","kit fragment head",a),n=d(n,"#include <map_fragment>",c?`#ifdef USE_MAP
diffuseColor.rgb *= mix(textureLod(map, vec2(0.5), 16.0).rgb, texture2D(map, vMapUv).rgb, ${s(c)});
#endif`:"","kit sheet",a),n=d(n,"#include <normal_fragment_maps>",c?`#include <normal_fragment_maps>
normal = normalize(mix(nonPerturbedNormal, normal, ${s(c)}));`:"","kit relief",a),n=d(n,"diffuseColor.rgb = vec3(0.02, 0.025, 0.03);",`diffuseColor.rgb = mix(vec3(0.02, 0.025, 0.03), mix(${k(v.lo)}, ${k(v.hi)}, 0.5), ${s(v.mix)} * (1.0 - uLkNight));`,"kit glass",a),l.sun&&(n=d(n,`#include <aomap_fragment>
}`,`#include <aomap_fragment>
}
${N(l)}`,"kit light",a)),e.vertexShader=r,e.fragmentShader=n}function I(e,l){const f=e.world,a=o=>[...new Set(o.filter(Boolean))],r=a([f.mat.facadeSet,...f.plugins.map(o=>o.mats&&o.mats.facade&&o.mats)]),n=a([f.buildingKit,...f.plugins.map(o=>o.kit)]).filter(o=>o.material),c={uLk:{value:Array.from({length:16},()=>new M)},uLkSnap:{value:null},uLkNight:f.mat.facadeSet.uniforms.uNight},v=new Set,u=[],t={names:Object.keys(x),current:null,missing:v,label:o=>(x[o]||{}).label||o,set(o){const i=x[o];if(!i)throw new Error(`no building look '${o}' (${t.names.join(", ")})`);t.current=o,c.uLkSnap.value&&c.uLkSnap.value.dispose(),c.uLkSnap.value=i.palette?D(i,e.city&&e.city.tag):null;const{layers:b={},sizes:h={}}=f.tex.pbr.loaded>0?i:{};c.uLk.value.forEach((g,p)=>g.set(b[p]??p,(i.detail&&i.detail[p])??1));for(const{s:g,own:p}of m){g.uniforms.uPbrSize.value=p.sizes.map((W,A)=>h[A]??W);const $=p.fd2;g.uniforms.uFd2.value.copy($),i.facade&&g.uniforms.uFd2.value.set(i.facade[0],i.facade[1]*$.y,i.facade[2],$.w),g.uniforms.uMbWeather&&(g.uniforms.uMbWeather.value=i.age&&!i.age[3]?0:p.weather)}for(const g of u)g.needsUpdate=!0;return t}},m=r.map(o=>({s:o,own:{fd2:o.uniforms.uFd2.value.clone(),sizes:[...o.uniforms.uPbrSize.value],weather:o.uniforms.uMbWeather&&o.uniforms.uMbWeather.value}}));for(const[o,i,b]of[...r.flatMap(h=>[h.facade,h.windows,h.relief].map(g=>[g,O,h!==f.mat.facadeSet])),...n.map(h=>[h.material,U,h!==f.buildingKit])]){if(!o)continue;u.push(o);const h=o.onBeforeCompile,g=o.customProgramCacheKey.bind(o);o.onBeforeCompile=(p,$)=>{h.call(o,p,$),Object.assign(p.uniforms,c),t.current!=="current"&&(i(p,x[t.current],b,v),v.size&&console.warn(`[building-looks] patch points missing: ${[...v].join(", ")}`))},o.customProgramCacheKey=()=>`${g()}-look-${t.current}`}return t.set(l in x?l:"current")}export{x as BUILDING_LOOKS,I as applyBuildingLook,H as lookStyle};
