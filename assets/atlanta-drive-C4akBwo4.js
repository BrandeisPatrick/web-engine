const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/index-BjkIJ4ze.js","assets/city-minimap-ShufxSCJ.js","assets/shops-CR9_SDJW.js","assets/modulepreload-polyfill-B5Qt9EMX.js","assets/Gauge-C0AUgftX.js","assets/index-S8D6pnLe.js"])))=>i.map(i=>d[i]);
import"./modulepreload-polyfill-B5Qt9EMX.js";import{t as aa,r as mt,a as vt,V as C,P as oa,b as E,c as nt,D as Ee,L as Jt,d as Fe,C as Be,S as Ne,e as ra,f as na,O as de,Z as sa,g as ia,W as la,h as ca,i as te,B as fa,j as Ie,N as je,I as da,k as Zt,l as ua,m as ha,n as pa,M as ma,o as va,p as _e,F as Gt,q as ga,s as xa,G as ya,u as He,v as wa,w as ba,x as ue,y as Aa,U as he,z as ka,A as Sa,E as Ma,H as za,J as pe,_ as Ve,K as Oe,Q as ee,R as La,T as me,X as Ca,Y as Pa,$ as Ra,a0 as Da,a1 as Ta,a2 as Ea,a3 as Fa,a4 as ve,a5 as Ba,a6 as Na,a7 as Ia,a8 as ja}from"./city-minimap-ShufxSCJ.js";import{G as _a}from"./Gauge-C0AUgftX.js";const Ha={"pickup-crew":"truck",coupe:"sport",saloon:"touring",crossover:"compact"};function Va(t){return{...t.engine,profile:Ha[t.type]}}function Oa(t,e,{userAgent:a,maxTouchPoints:r,coarse:n,continuing:o=!1,phone:s=!1}){const i=/Macintosh/i.test(a)&&!/(?:Chrome|Chromium|Firefox|Edg)\//i.test(a),c=/iPhone|iPod|iPad/i.test(a)||i&&(r>1||n),l=t.crashed||t.contextLosses>0;if((s||(l||o)&&t.recommended==="mobile")&&t.tier!=="mobile"&&(t.tier="mobile",t.settings=aa("mobile",e.mobile),t.lighter=!0),t.tier!=="mobile"||t.recommended!=="mobile"&&!l&&!s)return;const d=t.settings,m=c||l||!!(o&&o.small),v=m?{reach:l?1250:2100,crowd:2600}:{reach:4200,crowd:6600};d.engine.maxPixelRatio=1,Object.assign(d.atl,{compact:!0,regional:!0,area:v,retry:l,pbrSize:256,treeHero:!1}),Object.assign(d.world,{streamRadius:360,streamSpawn:300}),m&&d.world.trafficHd&&Object.assign(d.world.trafficHd,{midCount:5,midRadius:32}),l&&(d.world.trafficHd=!1,d.shadows.singleMapSize=512,d.world.streamRadius=300,d.world.streamSpawn=240)}const N={c:[.031,.039,.047],rough:.42,metal:.44},Ue={c:[.84,.93,1],rough:.1,metal:.24,lamp:1,cc:1},gt={c:[.006,.6,.51],rough:.31,metal:.17,cc:1},rt={c:[.006,.026,.049],rough:.05,metal:.35,cc:1},O={c:[.43,.455,.48],rough:.34,metal:.78,cc:.16,tex:14,ts:6},tt={c:[.29,.32,.35],rough:.46,metal:.69},Xt={c:[.19,.002,.004],rough:.16,metal:.23,cc:1,lamp:2.38},We={c:[.014,.003,.006],rough:.13,metal:.19,cc:.8},Ft={c:[.93,.038,.009],rough:.19,metal:.14,cc:.78,lamp:2};function ft(t,e,a,r,n){for(const o of[-1,1])for(let s=1;s<a.length;s++){const[i,c]=a[s-1],[l,d]=a[s],m=r/(2*Math.hypot(l-i,d-c)),v=(d-c)*m,f=(i-l)*m;t.quad([o*(i-v),c-f,e],[o*(i+v),c+f,e],[o*(l+v),d+f,e],[o*(l-v),d-f,e],n,[0,0,1])}}function Bt(t,e,a,r,n,o){o!=="far"&&(ft(t,e+.008,a,.069,We),ft(t,e+.011,a,.046,Xt),ft(t,e+.013,a,.021,Ft),ft(t,e+.009,r,.023,tt),o==="hd"&&(ft(t,e+.012,r,.009,C.chrome),ft(t,e+.014,n,.011,Ft)))}const Ua={electric:!0,L:4.76,W:1.88,H:1.44,WB:2.92,ohF:.84,track:1.615,wheelR:.352,wheelW:.238,rim:"dark",panorama:!0,top:[[0,.63],[.014,.72],[.055,.79],[.16,.88],[.282,.967],[.387,1.265],[.466,1.404],[.54,1.44],[.64,1.405],[.73,1.32],[.88,1.078],[.967,1.015],[1,.9]],zones:{cowl:.282,roofF:.455,roofR:.66,deck:.9},side:[[.297,.538],[.553,.763],[.776,.826]],seams:[.285,.546,.782],belt:[.925,1.022],roofW:.78};function Wa(t,e,a){const r=e.L/2,n=a==="far";if(t.box(0,.847,r+.004,1.412,.061,.015,We),t.box(0,.848,r+.015,.88,.017,.01,Ft),!n){Bt(t,r+.01,[[.432,.848],[.729,.845],[.821,.783],[.735,.713],[.585,.719]],[[.438,.77],[.624,.765]],[[.49,.8],[.698,.799],[.757,.773]],a),t.box(0,.894,r-.041,1.266,.021,.12,N,{pitch:-.036}),t.box(0,.335,r+.042,1.36,.074,.035,N);for(const o of[-1,1])if(t.box(o*.66,.36,r-.013,.18,.025,.033,C.tail),a==="hd")for(const s of[.29,.49])t.box(o*s,.303,r+.043,.019,.082,.089,N,{pitch:-.18})}}const Ga={L:4.82,W:1.935,H:1.66,Hc:2.04,WB:2.95,ohF:.847,wheelR:.362,track:1.65,electric:!0,roofRails:!1,top:[[0,.72],[.012,.83],[.085,.92],[.21,.99],[.25,1.046],[.355,1.405],[.437,1.62],[.55,1.66],[.728,1.635],[.854,1.537],[.968,1.195],[1,1.04]],zones:{cowl:.249,roofF:.42,roofR:.82,deck:.97},side:[[.269,.517],[.531,.749],[.77,.88]],seams:[.259,.524,.757]};function $a(t,e,a){const r=a==="far",n=a==="hd",o=e.L/2,s=(i,c,l,d,m,v,f)=>t.tube([[i,c,l],[i,c+d,l]],m,f,v,{caps:!0});t.box(0,1.655,.16,1.28,.078,.585,C.white),s(0,1.67,.16,.12,.288,C.white,r?8:16),s(0,1.786,.16,.18,.224,rt,n?24:12),s(0,1.967,.16,.066,.228,C.white,n?24:12),t.box(0,.565,o+.055,1.33,.024,.009,gt),Bt(t,o,[[.474,.953],[.819,.953],[.84,.92],[.825,.845],[.524,.845]],[[.382,.886],[.563,.886]],[[.603,.9],[.776,.9]],a),r||(t.box(0,1.012,o+.004,.961,.035,.012,N),t.box(0,1.012,o+.014,.253,.021,.012,gt),t.box(0,.698,o+.012,1.23,.041,.036,N),t.box(0,.709,o+.03,.97,.011,.009,O)),n&&(s(0,1.797,.16,.018,.226,gt,24),s(0,1.879,.16,.014,.226,N,24));for(const i of[-1,1]){const c=i*.598;if(t.box(c,1.743,.055,.175,.133,.39,C.white),t.box(c,1.75,-.148,.146,.095,.036,rt),t.box(i*.968,.61,.072,.011,.062,1.84,gt),!r){for(const l of[-1,1]){const d=i*.954;if(t.box(d,.989,l*1.53,.109,.21,.291,C.white),t.box(i*1.013,1.014,l*1.53,.025,.098,.238,rt),n)for(const m of[-.053,.053])t.tube([[i*1.02,1.03,l*1.53+m],[i*1.032,1.03,l*1.53+m]],.034,12,C.rimDark,{caps:!0})}t.box(i*.295,.77,-o,.175,.036,.022,gt);for(const l of[-1,1])t.box(c,1.729,.131+l*.258,.099,.044,.026,rt);n&&t.box(i*.46,.83,o-.009,.196,.029,.026,C.tail)}}}const Ka={L:5.66,W:2.05,H:1.835,WB:3.57,ohF:1.035,wheelR:.42,wheelW:.283,track:1.75,rim:"dark",electric:!0};function qa(t,e,a){const r=t.uv;t.box(0,.518,e+a*.05,.353,.191,.024,C.trimGloss),t.uv=([n,o],s)=>s===8?[a*n/.305+.5,(o-.518)/.152+.5,0]:null,t.box(0,.518,e+a*.068,.305,.152,.006,{...C.plate,tex:8,ts:1}),t.uv=r}function Ya(t,e,a){const r=C.seam,n=[0,0,1];t.box(0,.874,e+.007,1.828,.494,.015,r);const o=(l,d,m)=>[l,d,e+m],s=.897,i=.768,c=(l,d)=>o(l,d,.024);t.quad(c(-i,.715),c(i,.715),c(s,1.1),c(-s,1.1),O,n);for(const l of[-1,1])if(t.quad(o(l*s,.647,.016),c(l*i,.715),c(l*s,1.1),o(l*s,1.1,.016),O,[l*.085,-.032,.996]),t.box(l*.926,.889,e+.012,.041,.475,.012,N),t.box(l*.933,.901,e+.021,.012,.385,.008,tt),t.box(l*.743,.665,e+.038,.205,.018,.086,N),t.box(l*.723,.538,e+.045,.273,.074,.024,C.trimGloss),t.box(l*.723,.538,e+.06,.198,.024,.013,Ft),!!a){for(const d of[.352,.576,.898])t.tube([[l*d,.505,e+.04],[l*d,.505,e+.049]],.016,8,C.black,{caps:!0});for(let d=0;d<5;d++)t.box(l*(.663+.033*d),.677,e+.043,.016,.006,.06,tt);t.box(l*.832,1.048,e+.027,.045,.061,.018,C.trimGloss)}if(t.quad(o(-s,.647,.016),o(s,.647,.016),c(i,.715),c(-i,.715),O,[0,-.117,.993]),t.box(0,1.022,e+.039,.356,.055,.034,C.trimGloss),t.box(0,1.028,e+.058,.27,.009,.008,tt),t.box(0,1.013,e+.062,.049,.029,.009,rt),t.box(0,.372,e+.005,.211,.073,.113,N),t.box(0,.372,e+.066,.094,.046,.012,C.black),!!a){for(let l=0;l<3;l++)t.box(.58+l*.052,.815,e+.03,.029,.066,.009,l===0?N:tt,{roll:-.49});t.box(0,.625,e+.027,1.598,.015,.039,tt)}}function Za(t,e,a){const r=a==="far",n=a==="hd",o=-e.L/2,s=-o,i=o+e.ohF,c=i+e.WB,l=(h,p)=>{const g=Math.hypot(h,p);return[0,h/g,p/g]},d=h=>h<=-.34?1.015+(h-o)*.82/2.49:1.835-(h+.34)*.56/3.17,m=h=>.976+(h-o)*.049,v=h=>1.016-Math.max(0,-h-2)*.092-Math.max(0,h-2.39)*.065,f=h=>v(h)-.037-(d(h)-m(h))*.198;function u(h,p,g){const y=(w,b)=>[b*f(w),d(w),w];t.quad(y(h,-1),y(h,1),y(p,1),y(p,-1),g,l(p-h,d(h)-d(p)))}u(o,-2,O),u(-2,-1.93,N),u(-1.93,-.34,rt),u(-.34,.963,C.trimGloss),u(.963,1.02,O),u(1.02,2.39,N),u(2.39,s,N),t.box(0,.54,0,1.57,.345,e.L-.044,C.under),t.box(0,.76,0,1.51,.379,e.L-.014,C.liner);const x=[o,-2,-1.93,-1.68,-.34,-.178,-.109,.963,1.02,2.39,s];for(const h of[-1,1]){const p=[h,0,0],g=[h*.981,.194,0];for(let b=1;b<x.length;b++){const A=x[b-1],S=x[b],k=(T,I)=>{const L=I/(d(T)-m(T));return[h*(v(T)*(1-L)+f(T)*L),m(T)+I,T]},M=T=>k(T,d(T)-m(T)),z=T=>k(T,0),P=b===4||b===5||b===7,R=b===3||b===6;t.quad(z(A),z(S),M(S),M(A),P?rt:R?C.trimGloss:O,g),!r&&P&&(t.tube([M(A),M(S)],.022,5,O),t.tube([z(A),z(S)],.018,5,N))}const y=b=>{const A=Math.min(Math.abs(b-i),Math.abs(b-c));return A>=.552?.456:A>.31?.496+(.552-A)*1.86:.946},w=[o,-2.48,2.39,s];for(const b of[i,c])for(const A of[-.552,-.31,.31,.552])w.push(b+A);w.sort((b,A)=>b-A);for(let b=1;b<w.length;b++){const A=w[b-1],S=w[b],k=z=>[h*(v(z)-.026),y(z),z],M=z=>[h*v(z),m(z),z];t.quad(k(A),k(S),M(S),M(A),O,p),t.quad(k(A),k(S),[h*.766,y(S),S],[h*.766,y(A),A],C.liner,[0,-1,0])}for(const b of[i,c]){const A=(k,M)=>[h*(v(k)+.008),M,k],S=[[-.593,.428],[-.52,.75],[-.314,.976],[.315,.976],[.516,.74],[.59,.428]];for(let k=1;k<S.length;k++){const[M,z]=S[k-1],[P,R]=S[k],T=(I,L)=>A(b+I*.846,L-(L-.42)*.15);t.quad(A(b+M,z),A(b+P,R),T(P,R),T(M,z),N,p)}}t.box(h*.975,.44,0,.112,.109,2.428,N);for(const b of[i,c])t.box(h*.747,.691,b,.081,.54,1.095,C.liner);if(!r){for(const b of[-1.165,-.136,1.064])t.tube([[h*.995,.494,b],[h*1.019,m(b)-.005,b]],.006,4,C.seam);for(const b of[-.315,.876])t.box(h*1.016,m(b)-.076,b,.014,.031,.158,N);t.box(h*1.078,1.152,-1.168,.211,.115,.113,N,{yaw:h*.28}),t.box(h*1.086,1.152,-1.104,.149,.075,.013,C.chrome,{yaw:h*.28}),t.box(h*.884,.795,o-.012,.072,.052,.027,C.amber),t.box(h*.942,1.107,s+.015,.064,.123,.034,C.amber),t.tube([[h*1.018,1.107,-.115],[h*1.018,1.217,2.38]],.006,5,tt)}}if(n)for(let h=0;h<19;h++){const p=1.073+h*.091;t.box(0,d(p)+.003,p,1.788,.009,.013,C.rimDark,{pitch:.177})}for(const h of[-1,1]){const p=s*h,g=d(p);if(t.box(0,(.475+g)*.5,p-h*.055,2*v(p)-.048,g-.475,.114,O),t.box(0,.512,p-h*.027,2*v(p)-.018,.22,.136,N),t.box(0,g-.085,p+h*.011,2*v(p)-.049,.107,.018,C.black),t.box(0,g-.072,p+h*.024,2*v(p)-.084,.047,.016,h<0?Ue:C.tail),!r)if(qa(t,p,h),h>0)Ya(t,p,n);else for(const y of[-1,1])t.box(y*.723,.538,p-.047,.245,.047,.015,C.head)}}const Xa={L:4.87,WB:2.855,W:1.85,H:1.455,roofW:.744,top:[[0,.665],[.022,.754],[.076,.805],[.25,.905],[.315,.963],[.428,1.328],[.494,1.441],[.596,1.455],[.679,1.427],[.755,1.271],[.856,1.019],[.971,.976],[1,.856]],zones:{cowl:.315,roofF:.46,roofR:.697,deck:.856}},Qa={L:4.03,W:1.739,H:1.504,WB:2.551,track:1.498,ohF:.827,wheelR:.307,top:[[0,.648],[.025,.786],[.148,.867],[.273,.976],[.44,1.426],[.561,1.504],[.807,1.472],[.903,1.392],[.979,1.16],[1,.972]],zones:{cowl:.273,roofF:.44,roofR:.895,deck:.979},side:[[.304,.578],[.584,.853]],seams:[.284,.581,.859]};function ge(t,e,a){const r=e.L/2;if(e.L<4.4){if(t.box(0,1.427,1.717,1.305,.049,.249,N,{pitch:.12}),Bt(t,r,[[.389,.931],[.685,.938],[.736,.913],[.729,.826],[.53,.824]],[[.38,.875],[.536,.875]],[[.55,.883],[.684,.884]],a),a!=="far"){t.box(0,.973,r-.01,.944,.041,.041,N),t.box(0,.955,r+.019,.22,.021,.018,tt),t.box(0,.671,r+.059,1.254,.049,.027,N);for(const o of[-1,1])t.box(o*.639,.552,r+.039,.137,.032,.021,Xt)}}else if(t.box(0,.829,r+.004,.924,.026,.017,O),Bt(t,r,[[.186,.799],[.625,.783],[.792,.794],[.697,.691],[.615,.684]],[[.424,.715],[.572,.716]],[[.4,.752],[.63,.745]],a),a!=="far")for(const o of[-1,1])t.box(.66*o,.405,r+.036,.193,.022,.025,Xt),t.box(.64*o,.433,-r-.021,.184,.048,.032,N),t.box(.64*o,.433,-r-.038,.116,.022,.01,Ue)}const Ja={"arc-ev":.12,"fold-ev":.043,"orbit-cab":.062,"kiri-sedan":.136,"nori-hatch":.085};let xe=!1;function to(){xe||(mt("arc-ev","sedan",Ua,Wa),mt("fold-ev","pickup",Ka,Za,!0),mt("orbit-cab","suv",Ga,$a),mt("kiri-sedan","sedan",Xa,ge),mt("nori-hatch","hatchback",Qa,ge),vt("arc-ev",{amax:2.45}),vt("fold-ev",{amax:2.18}),vt("orbit-cab",{amax:1.74,pal:"white"}),vt("kiri-sedan",{amax:2.06}),vt("nori-hatch",{amax:1.96}),xe=!0)}const eo={"win-segmental":1.6,"cornice-corbel":1.5,"atl-loft-window":1.6,"atl-glass-canopy":1,"crest-arch":1.5,balustrade:.6,steel:1.4},zt=t=>t-Math.floor(t),j=Math.fround,Nt=t=>t*t*(3-2*t),It=t=>Math.max(0,Math.min(1,t)),dt=(t,e,a)=>t+(e-t)*a;function Lt(t,e){const a=zt(j(t*j(.1031))),r=zt(j(e*j(.0973))),n=zt(j(t*j(.1099))),o=j(j(j(a*j(r+j(33.33)))+j(r*j(n+j(33.33))))+j(n*j(a+j(33.33))));return zt(j(j(j(a+o)+j(r+o))*j(n+o)))}function $t(t,e){const a=Math.floor(t),r=Math.floor(e),n=Nt(t-a),o=Nt(e-r);return dt(dt(Lt(a,r),Lt(a+1,r),n),dt(Lt(a,r+1),Lt(a+1,r+1),n),o)}function ao(t,e,a){if(a<=0)return 0;const r=.8*t+.6*e,n=-.6*t+.8*e,o=.34*$t(r*.137,n*.137)+.36*$t(t*.54,e*.54)+.19*$t(r*1.32,n*1.32)+.055,s=.561+.41*(1-a);return a*(.085+.915*Nt(It((o-s+.114)/.204)))}function oo(){const e=new Uint8Array(65536).fill(255);let a=173;const r=()=>((a=Math.imul(1664525,a)+1013904223|0)>>>0)/4294967296;for(let o=0;o<128;o++)for(let s=0;s<128;s++){const i=(s+.5)/64-1,c=(o+.5)/64-1;e[4*(o*128+s)+3]=44*It(1-i*i-c*c)**2*(.56+.44*r())}for(let o=0;o<184;o++){const s=64+(r()+r()-1)*53,i=9+r()*98,c=1.5+r()**2*29,l=(64-s)*.004+(r()-.5)*.22,d=72+182*r(),m=.62+r()*1.13;for(let v=Math.ceil(i);v<i+c&&v<126;v++){const f=s+l*(v-i),u=(v-i)/c;for(let x=Math.floor(f-2);x<f+2;x++){if(x<2||x>=126)continue;const h=4*(x*128+v)+3,p=It(1-Math.abs(x-f)/m)*4*u*(1-u);e[h]=Math.max(e[h],Math.round(d*p))}}}const n=new Ee(e,128,128);return n.name="Atlanta · mist",n.generateMipmaps=n.needsUpdate=!0,n.magFilter=Jt,n.minFilter=Fe,n}const q=8;function ro(){const t=Array.from({length:2*q},()=>new nt(0,0,0,-1)),e=new E,a=new nt(1,1,-1,-1);function r(){for(const s of t)s.w=-1;a.set(1,1,-1,-1)}function n(s){for(let i=s+q-1;i>s;i--)t[i].copy(t[i-1])}function o(s,i,c,l){for(const u of t)u.w>=0&&(u.w+=l,u.w>=1.65&&(u.w=-1));for(const u of s){if(u.z<=0)continue;const x=u.x<0?0:q,h=t[x],p=t[x+1];if(!u.contact||u.tag!=="asphalt"||c<1.3){h.w>=0&&(n(x),h.w=-1);continue}e.set(u.x,u.y,u.z).applyMatrix4(i);const g=e.x-p.x,y=e.z-p.z;(h.w<0||p.w<0||g*g+y*y>1.21)&&n(x),h.set(e.x,e.y,e.z,0)}let d=1e6,m=1e6,v=-1e6,f=-1e6;for(const u of t)u.w>=0&&(d=Math.min(d,u.x),m=Math.min(m,u.z),v=Math.max(v,u.x),f=Math.max(f,u.z));a.set(d-.66,m-.66,v+.66,f+.66)}return{points:t,bounds:a,update:o,clear:r,get active(){return a.x<=a.z}}}function no({world:t,scene:e,desk:a},r){const n=ro(),o=oo(),s=new oa({max:a?460:208,map:o,name:"Atlanta · tire spray",blending:"normal",streak:.016,gravity:9.81,drag:2.1,fadeIn:.018,spin:0});e.add(s.mesh);const i=new E,c=new E,l=new E,d=Array.from({length:4},()=>new E),m=new Float32Array(4);let v,f=71;const u=()=>((f=Math.imul(1664525,f)+1013904223|0)>>>0)/4294967296;function x(){v=null,n.clear(),m.fill(0),s.clear()}function h(p,g){const y=g?.root,w=g?.vc;if(!y?.visible||!w?.wheels||!r.value){x();return}const b=i.distanceToSquared(y.position);i.copy(y.position),y.updateWorldMatrix(!0,!1);const A=y.matrixWorld;if(v!==g||b>100){x(),v=g;for(const[L,D]of w.wheels.entries())d[L].set(D.x,D.y,D.z).applyMatrix4(A);return}if(!(p>0))return;n.update(w.wheels,A,w.speed,p);const S=w.speed,k=Nt(It((S-4)/18)),M=w.velocity,{atmo:z,offset:P}=t,R=1-z.darkness,T=Math.max(0,(z.sunDir.x*M.x+z.sunDir.z*M.z)/Math.max(S,.1)),I=.056+R*(.37+T**4*.94);l.setFromMatrixColumn(A,0);for(let L=0;L<w.wheels.length;L++){const D=w.wheels[L],B=d[L];c.set(D.x,D.y+.045,D.z).applyMatrix4(A);const H=B.distanceTo(c);if(k>0&&H>0&&H<9&&D.contact&&D.tag==="asphalt"){const J=ao(c.x+P.x,c.z+P.z,r.value),lt=(a?13:6)*(.32+.68*J)*k,se=D.z>0,ta=se?(1-R)*(.052+.16*(g.visual?.lamps.brake||0)):0,Ht=m[L]+H*lt;for(let Vt=1;Vt<=Ht&&s.count<s.max;Vt++){const ct=(Vt-m[L])/(H*lt),Ot=u()<.52,Ut=.25+u()*.43,Mt=Math.sign(D.x)*(.52+2.49*u())*(.48+.52*k),ie=(.49+u()*2.4)*(.49+.51*k),Wt=.68+.56*u(),ea=Math.sqrt(J)*(.39+.61*k)*(se?1:.61),le=M.x*Ut+l.x*Mt,ce=M.y*Ut+ie,fe=M.z*Ut+l.z*Mt;s.spawn(dt(B.x,c.x,ct)+l.x*Mt*.054-le*p*ct,dt(B.y,c.y,ct)+.054*u()-ce*p*ct,dt(B.z,c.z,ct)+l.z*Mt*.054-fe*p*ct,le,ce,fe,(.135+.065*ie)*Wt,(Ot?.086:.2)*Wt,(Ot?.3:1.12)*Wt,(Ot?.55:.21)*ea,I*.94+ta,I*.96,I,I*.76,I*.8,I*.9)}m[L]=Ht-Math.floor(Ht)}else m[L]=0;B.copy(c)}if(s.count){s.update(p);const L=s.aVel.array;for(let D=0;D<s.count*3;D+=3)L[D]-=M.x,L[D+1]-=M.y,L[D+2]-=M.z}}return{update:h,reset:x,drops:s,tracks:n,dispose(){e.remove(s.mesh),s.dispose(),o.dispose()}}}const so=`
uniform float uAtlFilm;
uniform vec3 uAtlOrigin;
uniform vec4 uAtlRear[2];
uniform vec4 uAtlCar;
uniform vec3 uAtlAxis;
uniform sampler2D uAtlStreetView;

float atlRandom(vec2 p) {
  vec3 v = fract(p.xyx * vec3(.1031, .0973, .1099));
  v += dot(v, v.yzx + 33.33);
  return fract((v.x + v.y) * v.z);
}
float atlRainNoise(vec2 p) {
  vec2 i = floor(p), t = fract(p);
  t = t*t*(3.-2.*t);
  return mix(mix(atlRandom(i), atlRandom(i+vec2(1.,0.)), t.x),
             mix(atlRandom(i+vec2(0.,1.)), atlRandom(i+1.), t.x), t.y);
}
`,io=`
uniform vec4 uAtlTracks;
uniform vec4 uAtlMarks[${2*q}];
// The water between stones carries an elongated return from each real
// lamp. Evaluate it with the light's existing cone, fade and cut-off.
vec3 atlWetAxis, atlWetNormal, atlWetCross;
vec3 atlSpark = vec3(0.);
float atlGloss;
void atlSource(IncidentLight hit) {
  if (!hit.visible || atlGloss<=.001) return;
  vec3 d=hit.direction-atlWetNormal;
  vec2 offset=vec2(dot(d,atlWetAxis),dot(d,atlWetCross));
  float drop=dot(d,d);
  vec2 q=offset*vec2(26.,4.8);
  float fall=1./(1.+dot(q,q)+drop*6.);
  atlSpark+=min(hit.color,vec3(12.))*fall*fall;
}
#if NUM_POINT_LIGHTS > 0
void atlPoint(const in PointLight lamp, const in vec3 p, out IncidentLight hit) {
  getPointLightInfo(lamp,p,hit);
  atlSource(hit);
}
#define getPointLightInfo atlPoint
#endif
float atlHeadFalloff(vec3 lamp, vec3 receiver, bool singleSpot) {
  vec2 source = (cameraPosition + lamp * mat3(viewMatrix)).xz;
  vec2 tip = uAtlCar.xy-uAtlAxis.xy*(uAtlCar.w+.05);
  vec2 delta = source-tip;
  if (uAtlCar.z<=0. || dot(delta,delta)>.16) return 1.;
  float d = distance(lamp,receiver);
  float k = smoothstep(.84,5.4,d);
  return singleSpot ? k*k*mix(.056,1.,smoothstep(2.,9.7,d)) : k;
}
#if NUM_SPOT_LIGHTS > 0
void atlReadSpot(const in SpotLight lamp, const in vec3 p, out IncidentLight hit) {
  getSpotLightInfo(lamp,p,hit);
  if (hit.visible) hit.color *= atlHeadFalloff(lamp.position,p,true);
}
#define getSpotLightInfo atlReadSpot
#endif
#ifdef ENGINE_CLUSTERED
void atlReadCluster(const in EngineClLight lamp, const in vec3 p, out IncidentLight hit) {
  engineClLightInfo(lamp,p,hit);
  if (lamp.spot && hit.visible) hit.color *= atlHeadFalloff(lamp.position,p,false);
  atlSource(hit);
}
#define engineClLightInfo atlReadCluster
#endif
`,lo=`
vec3 atlLocal = cameraPosition - vViewPosition * mat3(viewMatrix);
vec2 atlMap = atlLocal.xz + uAtlOrigin.xz;
vec2 atlP = mat2(.8, -.6, .6, .8) * atlMap;
float atlPatch = atlRainNoise(atlP * .137) * .34 + atlRainNoise(atlMap * .54) * .36
  + atlRainNoise(atlP * 1.32) * .19 + atlRainNoise(atlMap * 4.15) * .11;
float atlDry = 1. - uAtlFilm;
float atlDamp = 0., atlPool = 0., atlSeal = 0.;
float atlContact=0.;
`,co=`
{
  // Water collects near the pan, along the lane and in low patches.
  float hw = vRoad.z;
  float edge = hw - abs(vRoad.x);
  float gutter = step(1., hw) * (1.-smoothstep(.12,1.58,abs(edge-.46)));
  float lanes = max(1.,vRoad2.x);
  float lw = max(2.5, (2.*(hw-vRoad.w)-vRoad3.z-vRoad3.w)/lanes);
  float tyre = abs(abs(fract((vRoad.x+hw-vRoad3.z-vRoad.w)/lw)-.5)-.24);
  float tracks = (1.-smoothstep(.035,.129,tyre))*smoothstep(.36,1.6,edge);
  // Use the elevation of the binder and the longitudinal ruts as well as
  // the larger depressions. Keep the edge crisp near the car only.
  // Pitted aggregate breaks up fine islands of water and strips of thermoplastic.
  // Work in metre coordinates, integrating the tiny holes at a distance.
  float footprint=max(length(dFdx(atlMap)),length(dFdy(atlMap)));
  float close=1.-smoothstep(.018,.11,footprint);
  float chip=atlRainNoise(atlMap*23.3);
  float stone=atlRainNoise(atlP*8.7);
  float chips=(chip-.5)*close+(stone-.5)*(1.-smoothstep(.06,.28,footprint));
  float grain=clamp(chips+.52,.0,1.);
  float seams=1.-smoothstep(.004,.014+footprint*.3,abs(edge-.16));
  vec2 dragUV=vec2(vRoad.x*4.,vRoad.y*.22);
  float drag=atlRainNoise(dragUV);
  float sink=gutter*(.36+.64*stone)*(1.-smoothstep(.025,.33,footprint));
  float level = atlPatch+.116*gutter+.037*tracks-.031*rConc-.016*rPaint
    +.036*chips+.036*(drag-.5)*tracks
    +.030*rTrack-.027*rPatchK+clamp(-.016*rH,-.025,.056);
  // A freeway drains: it is laid to a fall with inlets at its barriers, and its traffic throws the
  // water off. The wide low patches stay on the streets, its own surface keeps to one tone.
  float drained = vRoad2.z<-.5 || (vRoad2.z>1.5 && vRoad2.z<3.5) ? 1. : 0.;
  level -= .78*(atlPatch-.45)*drained;
  float feather = .021+min(.107,fwidth(level)*.63);
  float bank = .561+.41*atlDry;
  atlPool = smoothstep(bank-feather,bank+feather,level)*smoothstep(.44,.76,uAtlFilm);
  atlDamp = uAtlFilm * (.28+.72*smoothstep(.20,.61,level));
  atlSeal = mix(.31*atlDamp,.884+.06*grain,atlPool);
  // Preserve legibility of the lane paint. Only the binder between
  // stones darkens completely, and the concrete takes up less water.
  float tint = mix(.62,.42,rConc)*(1.-.72*rPaint);
  diffuseColor.rgb *= (1.-tint*atlDamp)*(1.-.31*atlPool);
  float scar = smoothstep(.68,.91,grain)*close;
  float grit = 1.+.37*chips-.48*sink-.20*seams*close;
  diffuseColor.rgb *= mix(vec3(grit),vec3(.89,.835,.76)*(1.-.79*scar),rPaint);
  diffuseColor.rgb *= mix(vec3(1.),vec3(.79,.76,.69),rConc*(1.-rPaint));
  diffuseColor.rgb *= 1.-.20*tracks*drag;
  float wetRough = mix(.61,.27,clamp(level+.21*tracks,0.,1.))+.105*chips;
  wetRough += .033*rConc + .037*rPaint;
  float gloss = mix(roughnessFactor, wetRough, atlDamp);
  roughnessFactor = mix(gloss,.093+.047*grain,atlPool);
  // Disturb the water film at the actual contact points. A compressed
  // strip of wet asphalt appears briefly between two low ripples. The
  // undisturbed road returns as the print ages. Follow grades and keep
  // the two decks separate when one road crosses another.
  if (atlDamp>.02 && all(greaterThanEqual(atlLocal.xz,uAtlTracks.xy)) &&
      all(lessThanEqual(atlLocal.xz,uAtlTracks.zw))) {
    float track=0., ridge=0.;
    for(int side=0;side<2;side++) {
      vec4 a=uAtlMarks[side*${q}];
      for(int j=1;j<${q};j++) {
        vec4 b=uAtlMarks[side*${q}+j];
        if(a.w>=0. && b.w>=0.) {
          vec2 dir=b.xz-a.xz;
          float t=clamp(dot(atlLocal.xz-a.xz,dir)/max(.0001,dot(dir,dir)),0.,1.);
          vec4 q=mix(a,b,t);
          vec3 r=atlLocal-q.xyz;
          float wet=(1.-smoothstep(.09,1.62,q.w))*(1.-smoothstep(.12,.39,abs(r.y)));
          wet*=1.-smoothstep(float(${q}-3),float(${q}-1),float(j-1)+t);
          float d=length(r.xz)+.026*chips;
          float aa=min(.08,footprint);
          track=max(track,wet*(1.-smoothstep(.086,.158+aa,d)));
          ridge=max(ridge,wet*(1.-smoothstep(.015,.089+aa,abs(d-.163-.16*q.w))));
        }
        a=b;
      }
    }
    float tail=track*smoothstep(.17,.78,atlDamp);
    float flow=ridge*(1.-track)*atlDamp;
    atlPool*=1.-.94*tail;
    atlSeal*=1.-.79*tail;
    roughnessFactor=mix(roughnessFactor,.59+.1*grain,tail);
    roughnessFactor=mix(roughnessFactor,.18,.52*flow);
    diffuseColor.rgb*=(1.-.24*tail+.075*flow);
  }
  // Transparent contact shadows do not write the buffer used for
  // reflections. Mask the underside in the receiver itself, otherwise
  // a bright sign can show through the shadow between a pair of tires.
  if (uAtlCar.z>0.) {
    vec2 d=atlLocal.xz-uAtlCar.xy;
    float across=abs(dot(d,vec2(uAtlAxis.y,-uAtlAxis.x)));
    float along=dot(d,uAtlAxis.xy);
    float roadY=1.-smoothstep(.58,1.73,abs(atlLocal.y-uAtlAxis.z));
    vec2 q=vec2(across,abs(along))-uAtlCar.zw+.31;
    float margin=length(max(q,vec2(0.)))+min(max(q.x,q.y),0.)-.31;
    atlContact=roadY*(1.-smoothstep(-.27,.36,margin));
    roughnessFactor=mix(roughnessFactor,.87,atlContact*atlContact);
  }
}
`,fo=`
{
  vec3 atlUp = vec3(0.,1.,0.);
  float facing = smoothstep(.80,.97,abs(dot(normalize(vNormal)*mat3(viewMatrix),atlUp)));
  atlPool = smoothstep(.68,.78,atlPatch-.24*atlDry)*uAtlFilm*facing;
  atlDamp = uAtlFilm * (.38 + .57*atlPatch) * facing;
  atlSeal = .28*atlDamp+.48*atlPool;
  float paver = atlRainNoise(atlMap*2.23);
  float grains = atlRainNoise(atlMap*15.);
  float near = 1.-smoothstep(.06,.18,length(fwidth(atlMap)));
  diffuseColor.rgb *= (.79+.26*(paver-.5)+.42*(grains-.5)*near)*(1.-.48*atlDamp-.16*atlPool);
  roughnessFactor = mix(mix(roughnessFactor,.39,atlDamp),.17,atlPool);
}
`,uo=`
// Shallow water keeps the large slope and fills the fine grain first.
// Keep the normal used by the reflection pass in step with the color pass.
normal = normalize(mix(normal,nonPerturbedNormal,atlSeal));
#ifdef ENGINE_GBUFFER
  engineGbRoughness = roughnessFactor;
  engineGbN = normal;
#endif
`,ho=`
vec3 upRoad = normalize(mix(normal,nonPerturbedNormal,.80));
vec3 roadEye = normalize(vViewPosition);
atlWetNormal = reflect(-roadEye,upRoad);
atlWetAxis = normalize(cross(upRoad,roadEye)+vec3(.00001));
atlWetCross = cross(atlWetAxis,atlWetNormal);
atlGloss = (.08*atlDamp*atlDamp+.14*atlPool)*(1.-atlContact);
atlGloss *= clamp(.92+(.38+atlPool)*(.5-roughnessFactor),.5,1.55);
// The real rear lamps remain visible in the road when they leave the screen.
// Stretch the reflection in the viewing direction on the rougher patches.
if (uAtlRear[0].w>0. && atlDamp>0.) {
  vec3 R = reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix);
  vec2 across = normalize(vec2(R.z,-R.x)+.00001);
  for (int i=0; i<2; i++) {
    vec3 toLight = uAtlRear[i].xyz-atlLocal;
    float l2 = dot(toLight,toLight);
    if (l2 < 30. && toLight.y>.07) {
      float behind=-dot(toLight.xz,uAtlAxis.xy);
      float reflectable=smoothstep(-.14,.46,dot(toLight.xz,R.xz))*
        smoothstep(-.33,.37,behind)*(1.-smoothstep(15.,30.,l2));
      float dx = dot(across,toLight.xz);
      float dy = toLight.y-R.y*sqrt(l2);
      float w = .15 + roughnessFactor*.38;
      float blur = .23+.135*sqrt(l2)+.58*roughnessFactor;
      float spec = 1./(1.+dx*dx/(w*w)+dy*dy/(blur*blur));
      float pool = spec*spec*(.37+1.02*atlPool)/(1.+.13*l2);
      totalEmissiveRadiance += vec3(1.,.023,.009)*pool*atlDamp*uAtlRear[i].w*reflectable;
    }
  }
}
`,po=`
#ifndef ENGINE_GBUFFER
// Phones have no screen trace. Reuse the reflection panorama at the car,
// parallax corrected in the immediate lane, with a smooth handoff to sky.
if (uAtlCar.z>0. && atlPool>.001) {
  vec2 at=atlLocal.xz-uAtlCar.xy;
  float local=1.-smoothstep(12.,44.,length(at));
  vec3 view=normalize(vViewPosition);
  vec3 r=reflect(-view,normal)*mat3(viewMatrix);
  vec3 ray=normalize(r+vec3(at.x,0.,at.y)*.042);
  vec2 st=.5+.443*ray.xz/max(.6,1.+ray.y);
  vec2 d=vec2(.40,.65)/vec2(textureSize(uAtlStreetView,0));
  vec4 city=.5*(textureLod(uAtlStreetView,st+d,0.)+textureLod(uAtlStreetView,st-d,0.));
  float fresnel=.044+.8*pow(1.-clamp(dot(view,normal),0.,1.),4.);
  float reflectivity=local*atlPool*smoothstep(.0,.10,ray.y);
  reflectedLight.indirectSpecular*=1.-city.a*reflectivity*.89;
  reflectedLight.indirectSpecular+=city.rgb*fresnel*reflectivity*.69;
}
#endif
reflectedLight.directSpecular+=atlSpark*atlGloss;
reflectedLight.indirectSpecular *= 1.-.94*atlContact;
reflectedLight.indirectDiffuse *= 1.-.33*atlContact;
`;function ye(t,e,a){const r=t.onBeforeCompile,n=t.customProgramCacheKey.bind(t);t.onBeforeCompile=function(o,s){r.call(this,o,s),Object.assign(o.uniforms,e);const i="#include <metalnessmap_fragment>",c="#include <emissivemap_fragment>";if(!o.fragmentShader.includes(i)||!o.fragmentShader.includes(c))throw Error("Missing Atlanta pavement shader stage");if(o.fragmentShader=o.fragmentShader.replace("#include <common>",`#include <common>
`+so).replace(i,lo+(a?co:fo)+`
`+i).replace(c,uo+`
`+c+`
`+(a?ho:"")),a){const l="#include <lights_pars_begin>",d="#include <aomap_fragment>";if(!o.fragmentShader.includes(l)||!o.fragmentShader.includes(d))throw Error("Missing Atlanta road light stage");o.fragmentShader=o.fragmentShader.replace(l,l+`
`+io).replace(d,d+`
`+po)}},t.customProgramCacheKey=()=>n()+(a?"|atl-road-film":"|atl-paver-film"),t.needsUpdate=!0}const Ct={damp:.82,wet:1,dry:0};function mo({world:t,shell:e,params:a},r,n){const o=[new nt,new nt],s=new nt(0,0,0,0),i=new E,c={uAtlOrigin:{value:new E(t.offset.x,0,t.offset.z)},uAtlFilm:r.uniforms.uAtlRain,uAtlRear:{value:o},uAtlCar:{value:s},uAtlAxis:{value:i},uAtlStreetView:r.uniforms.uAtlView,uAtlMarks:{value:n.points},uAtlTracks:{value:n.bounds}};ye(t.mat.road,c,!0),c.uAtlFilm.value=Ct.damp,t.mat.walk&&ye(t.mat.walk,c,!1),e.addSelect("pavement","Road surface",[["damp","Drying"],["wet","After rain"],["dry","Dry"]]);const l=m=>{c.uAtlFilm.value=Ct[m]??Ct.damp,c.uAtlFilm.value||n.clear()};e.settings.on("pavement",l);const d=a.get("surface");if(Object.hasOwn(Ct,d)){l(d);const m=e.rows.querySelector("#ui-shell-pavement");m.value=d,m.addEventListener("change",()=>l(m.value),{once:!0})}return{uniforms:c,update(m){if(!m?.root.visible||!m.visual){s.z=o[0].w=o[1].w=0;return}const{root:v,spec:f,visual:u}=m;v.updateWorldMatrix(!0,!1);const x=v.matrixWorld.elements;s.set(x[12],x[14],f.width*.5,f.length*.5),i.set(x[8],x[10],x[13]);const h=(.1+t.atmo.darkness*.18)*(.78+u.lamps.brake*2.28);for(let p=0;p<2;p++)o[p].set((p?1:-1)*(f.width*.5-.2),.78,f.length*.5,1).applyMatrix4(v.matrixWorld),o[p].w=h}}}const we={"pickup-crew":["ATL 404","FULTON","4x4",[0,.656,1.25,-1]],"v8-coupe":["V8  285","DEKALB","GT 8",[.957,.536,.798,.591]],saloon:["GA  400","FULTON","T6",[.991,.508,.766,.571]],crossover:["OAK 85","DEKALB","AWD",[1.054,.527,.774,.599]]};function Ge(t,e,a){t.textAlign="center";function r(o,s,i,c,l){t.save(),t.font="900 "+s+"px Arial, sans-serif",t.translate(192,c),t.scale(i/Math.max(1,t.measureText(o).width),1),t.fillStyle="#fff",t.fillText(o,0,1.8),t.fillStyle=l,t.fillText(o,0,0),t.restore()}t.fillStyle="#171a1f",t.fillRect(0,0,384,192);const n=t.createLinearGradient(0,0,0,192);for(const[o,s]of[[0,"#849497"],[.18,"#f4fafc"],[.56,"#fffff8"],[1,"#c8c8ac"]])n.addColorStop(o,s);t.fillStyle=n,t.beginPath(),t.roundRect(7,6,370,180,12),t.fill(),t.strokeStyle="#9ca49a",t.lineWidth=2,t.stroke(),t.fillStyle="#f5b77c",t.beginPath(),t.arc(192,99,34,0,Math.PI*2),t.fill(),t.fillStyle="#56825a",t.beginPath(),t.ellipse(207,62,21,6,-.52,0,Math.PI*2),t.fill();for(const o of[54,330])for(const s of[25,168])t.fillStyle="#27373c",t.fillRect(o-9,s-4,18,10),t.fillStyle="#d3d2c5",t.fillRect(o-5,s-4,10,8);t.fillStyle="#e48642",t.fillRect(308,149,42,28),r("GEORGIA",30,164,35,"#653924"),r(a,23,122,177,"#294a33"),r(e,129,325,139,"#0b1723")}function vo(t){const e=document.createElement("canvas"),a=t?128:64;e.width=e.height=a*4;const r=e.getContext("2d"),n=["FULTON","DEKALB","COBB","GWINNETT"],o=["APA","BTR","CWF","DKL","ELM","FHN","GTP","HAL","INS","JCT","KGN","LMR","MRY","NXT","OAK","PNR"];for(let i=0;i<32;i++)r.save(),r.translate(i%4*a,Math.floor(i/4)*a/2),r.scale(a/384,a/384),Ge(r,o[i%16]+" "+(100+(141+i*223)%899),n[(i*3+Math.floor(i/7))%4]),r.restore();const s=new Be(e);return s.name="Atlanta · fleet plates",s.colorSpace=Ne,s.anisotropy=2,s}function $e(t,e){return`vec2 panelWidth=vec2(dFdx(vObjPos.x),dFdy(vObjPos.x));
if(vehId==8.){
  ${e?`float id=floor(vAtlVehicle.w+.5);
  vec2 scale=vec2(.25,.125);
  vec2 cell=vec2(mod(id,4.),7.-floor(id*.25));`:`vec2 scale=vec2(1.,.5);
  vec2 cell=vec2(0.,1.);`}
  vec2 horizontal=vec2(vehGx.x,vehGy.x);
  float wide=step(.17*dot(horizontal,horizontal),dot(panelWidth,panelWidth));
  vec2 fit=vec2(1.+.89*wide,1.);
  vec2 uv=(vTexP.xy-.5)*fit+.5;
  vec2 st=(cell+clamp(uv,vec2(.01),vec2(.99)))*scale;
  vec3 ink=textureGrad(${e?"uAtlTrafficTag":"uAtlTag"},st,vehGx*scale*fit,vehGy*scale*fit).rgb;
  diffuseColor.rgb=mix(${e?".69":".65"}*ink,vec3(.012,.015,.019),smoothstep(.489,.509,abs(uv.x-.5)));
  ${e?"":"vehT.a=.38+.19*ink.b;"}
} else { ${t} }`}function go(){const t=document.createElement("canvas");t.width=384,t.height=384;const e=t.getContext("2d"),a=new Be(t);a.name="Atlanta · vehicle tag",a.colorSpace=Ne,a.anisotropy=4;function r(n){const[o,s,i,c]=we[n]||we["pickup-crew"];e.clearRect(0,0,384,384),Ge(e,o,s),e.fillStyle="#fff",e.font="bold 56px Arial, sans-serif";for(let l=0;l<6;l++)e.fillText("TORVAL"[l],42+l*60,260);return e.save(),e.transform(1,0,-.2,1,55,256),e.fillStyle="#d51e12",e.fillRect(32,48,24,58),e.fillStyle="#fc7828",e.fillRect(64,48,12,58),e.font="900 80px Arial, sans-serif",e.fillStyle="#fff",e.fillText(i,180,105),e.restore(),a.needsUpdate=!0,c}return{map:a,write:r}}function xo(t){const e=t?.pools?.material;if(!e||e.userData.atlDipped)return;e.userData.atlDipped=!0,e.blending=ra,e.blendSrc=na,e.blendDst=de,e.blendSrcAlpha=sa,e.blendDstAlpha=de,e.fragmentShader=`
    uniform float uK;
    varying vec2 vU;
    void main(){
      float t=vU.y;
      float lateral=vU.x*2.-1.-.055*t;
      float width=.108+t*.36;
      float dist=(abs(lateral)-.266)/width;
      float focus=exp2(-dist*dist*1.18);
      float core=smoothstep(0.,.23,t)*(1.-smoothstep(.31,.91,t));
      float spill=smoothstep(.01,.19,t)*(1.-smoothstep(.58,1.,t));
      spill*=1.-smoothstep(.39,.925,abs(lateral));
      float both=core*focus*12.8+4.5*spill;
      gl_FragColor=vec4(vec3(1.,.967,.899)*uK*both,1.);
    }`,e.needsUpdate=!0;const a=t.beams?.material;a&&(a.vertexShader=a.vertexShader.replace("varying float vT;","varying float vT, vHeight;").replace("vT = clamp","vHeight=position.y; vT = clamp"),a.fragmentShader=`
    uniform float uK;
    varying float vT, vHeight;
    varying vec3 vN,vV;
    void main(){
      float core=abs(dot(normalize(vN),normalize(vV)));
      float cutoff=1.-smoothstep(.003,.042,(vHeight-.035)/max(.3,15.*vT));
      float fade=smoothstep(0.,.042,vT)*(1.-vT)*(1.-vT);
      gl_FragColor=vec4(vec3(1.,.963,.893)*uK*cutoff*fade*(.14+.42*core),1.);
    }`,a.needsUpdate=!0)}const yo=`
uniform sampler2D uAtlView;
uniform sampler2D uAtlBlock;
uniform sampler2D uAtlTrafficTag;
uniform vec2 uAtlCentre;
uniform vec3 uAtlEye, uAtlSunDir;
uniform float uAtlNight;
varying vec4 vAtlVehicle;
`,wo=`
{
  vec3 toEye=vViewPosition*mat3(viewMatrix);
  vec3 surface=cameraPosition-toEye;
  vec3 delta=surface-uAtlEye;
  float range=length(delta);
  float nearCar=1.-smoothstep(12.,39.,range);
  if(range<43.) {
    vec3 n=normal*mat3(viewMatrix);
    vec2 axis=vAtlVehicle.xy;
    float y=vObjPos.y;
    // Stamped body panels roll out at the shoulder and back in at
    // the sill. Bend the reflection in each instance's local frame.
    float pane=max(0.,vAtlVehicle.z);
    float lens=clamp(-vAtlVehicle.z,0.,1.);
    float steel=step(13.5,vehId)*step(.75,vSurf.y)*step(.13,vSurf.z)*(1.-step(.19,vSurf.z));
    float coat=max(max(vPaint,pane),.86*steel);
    vec3 bend=vec3(0.);
    bend.xz=vec2(axis.y,-axis.x)*vObjPos.x*(.15+.09*abs(vObjPos.x))+axis*.026*vObjPos.z;
    bend.y=(1.-abs(n.y))*(.38*(y-.68)+.064*sin(y*13.7)-.036*cos(y*23.));
    vec3 metal=normalize(n+bend*coat*mix(1.,.26,pane));
    vec3 v=normalize(toEye);
    vec3 r=reflect(-v,metal);
    float edge=pow(1.-clamp(dot(metal,v),0.,1.),4.);
    vec3 ray=normalize(r+clamp(.026*delta,vec3(-.49),vec3(.49)));
    vec2 uv=.5+.443*ray.xz/max(.08,1.+ray.y);
    float width=clamp(.66+length(fwidth(ray))*8.,.69,3.5);
    vec2 tap=vec2(.52,.31)*width/vec2(textureSize(uAtlView,0));
    vec4 street=.5*(textureLod(uAtlView,uv+tap,0.)+textureLod(uAtlView,uv-tap,0.));
    float above=smoothstep(-.1,.08,ray.y);
    vec4 shadow=textureLod(uAtlBlock,.5+(surface.xz-uAtlCentre)/256.,5.);
    float shelter=min(1.,1.4*shadow.r+.75*shadow.g);
    float light=clamp(.5+.5*dot(ray,uAtlSunDir),0.,1.);
    vec3 sky=mix(vec3(.26,.45,.76),vec3(1.13,1.01,.82),light*light);
    float day=1.-uAtlNight;
    vec3 world=street.rgb+sky*(.36+.43*(1.-ray.y))*day*(1.-street.a);
    vec3 base=vec3(.055,.064,.078)*(.22+.78*day)*(1.-.64*shelter)*smoothstep(-.67,-.02,r.y);
    vec3 colour=mix(base,world,above);
    if (steel>.5) {
      // Wider reflections and a brushed finish on the bare, folded metal.
      float strip=1.-smoothstep(.03,.32,abs(ray.y-.105));
      vec3 soft=vec3(.051,.062,.075)+vec3(.044,.046,.05)*strip;
      colour=mix(soft*(.1+.9*day),colour,.56);
    }
    float shadowed=(1.-smoothstep(.15,.84,y))*.21+shelter*.155;
    float blend=nearCar*(1.-.62*uAtlNight);
    float cut=nearCar*coat*(.45+.46*mix(1.,street.a,above));
    reflectedLight.indirectDiffuse*=1.-blend*min(.82,shadowed+.225*coat);
    reflectedLight.directDiffuse*=1.-blend*.093*coat;
    reflectedLight.indirectDiffuse+=diffuseColor.rgb*blend*(.035+.032*smoothstep(.42,1.,y))*vPaint;
    reflectedLight.indirectSpecular*=1.-cut;
#ifdef USE_CLEARCOAT
    clearcoatSpecularIndirect*=1.-cut;
#endif
    reflectedLight.indirectSpecular+=colour*blend*coat*(.19+.32*edge)*mix(1.,.44,pane);
    // The sim still sets the brake and emergency signals.
    if(vehId==8.) reflectedLight.indirectSpecular*=1.-nearCar*.92;
    float lower=1.-smoothstep(.26,.58,y);
    float exhaust=nearCar*lower*smoothstep(.98,1.67,vObjPos.z)*(1.-vPaint);
    reflectedLight.indirectSpecular*=1.-.79*exhaust;
    reflectedLight.directSpecular*=1.-.57*exhaust;
    reflectedLight.indirectDiffuse*=1.-.64*exhaust;
    reflectedLight.directDiffuse*=1.-.54*exhaust;
    if(lens>.01) {
      reflectedLight.indirectSpecular*=1.-nearCar*.65;
      reflectedLight.indirectDiffuse*=1.-nearCar*.3;
    }
#ifdef ATL_GLASS
    diffuseColor.a=mix(diffuseColor.a,min(.88,diffuseColor.a+.27),nearCar*pane);
#endif
  }
}
`,bo=`
if(aLamp>1.5 && aLamp<2.5){
  bool stopOnly=position.y>1.07 && abs(position.x)<.34;
  float cell=pow(max(0.,1.-2.*abs(aLamp-2.)),1.25);
  float guide=smoothstep(.42,.8,color.r);
  float marker=mix(.32,.70,guide)+uDark*mix(.21,.37,guide);
  marker*=mix(.34,1.,smoothstep(.34,.52,position.y));
  float bulb=(stopOnly?0.:marker)+aBrake*(1.52+.53*uDark);
  vLampE=vec3(1.,.015,.006)*cell*bulb;
}
`;function Ao(t,e,a){if(xo(t),!t?.materialHD&&!t?.parkedMatHD)return;const{materialHD:r,glassHD:n,parkedMatHD:o,parkedGlassHD:s}=t;if((r||o).userData.atlTraffic)return;const i=vo(a);for(const c of[r,n,o,s]){if(!c||c.userData.atlTraffic)continue;c.userData.atlTraffic=!0;const l=c.onBeforeCompile,d=c.customProgramCacheKey.bind(c),m=c===n||c===s,v=c===r||c===n;c.onBeforeCompile=function(f,u){l.call(this,f,u),f.uniforms.uAtlTrafficTag={value:i};for(const g of["uAtlView","uAtlBlock","uAtlCentre","uAtlEye","uAtlSunDir","uAtlNight"])f.uniforms[g]=e[g];const x="#include <aomap_fragment>",h="vObjPos = position;",p="diffuseColor.rgb *= vehT.rgb * 4.0;";if(!f.fragmentShader.includes(x)||!f.vertexShader.includes(h)||!f.fragmentShader.includes(p))throw Error("Missing traffic surface");f.vertexShader=f.vertexShader.replace("#include <common>",`#include <common>
varying vec4 vAtlVehicle;`).replace(h,h+`
// Do not index by draw order. Each car keeps its paint as it changes level.
float plateId=mod(floor(dot(tintC,vec3(1295.,367.,1783.))),32.);
float pane=(aSurf.x<.065 && aSurf.y<.78 && aLamp<.5) ? 1. : 0.;
vAtlVehicle=vec4(instanceMatrix[2].xz,(aLamp>.5 && aLamp<3.5) ? -1. : pane,plateId);
`+(v?bo:"")),f.fragmentShader=f.fragmentShader.replace("#include <common>",`#include <common>
`+yo+(m?`#define ATL_GLASS
`:"")).replace(p,$e(p,!0)).replace(x,x+wo)},c.customProgramCacheKey=()=>d()+"|atl-traffic-coat",c.needsUpdate=!0}return i}const be=512,Ae=768,ke=16,Ke=`
vec4 atlasPoint(vec3 p) {
  vec3 v=p-cameraPosition;
  float d=max(.001,length(v));
  float w=max(.001,d+v.y);
  return vec4(v.xz*.886,(min(1.,d/100.)-1.)*w,w);
}
`,ko=Ke+`
varying vec3 vP, vN, vTone;
void main() {
  vP = (instanceMatrix*vec4(position,1.)).xyz;
  vN = normalize(mat3(instanceMatrix)*normal);
  vTone = instanceColor;
  gl_Position = atlasPoint(vP);
}
`,So=`
uniform vec3 uSun;
uniform float uNight;
varying vec3 vP,vN,vTone;
void main() {
  vec2 bay = vec2(dot(vP.xz,vec2(-vN.z,vN.x))/3.15,(vP.y+.38)/3.52);
  vec2 width = max(vec2(.04),fwidth(bay)*.68);
  vec2 edge = smoothstep(vec2(.325,.28)-width,vec2(.325,.28)+width,abs(fract(bay)-.5));
  float aa = smoothstep(.15,.76,max(width.x,width.y));
  float glass = mix((1.-edge.x)*(1.-edge.y),.38,aa)*(1.-abs(vN.y));
  float pane = fract(dot(floor(bay), vec2(.75487767,.56984029)));
  float lit = mix(smoothstep(.53,.79,pane),.34,aa);
  float sun = max(0.,dot(vN,uSun));
  float base = .58+.42*smoothstep(1.,21.,vP.y);
  vec3 wall = (.042+vTone)*(.42+1.07*sun)*base;
  vec3 window = vec3(.046,.075,.13) * (.8+.36*pane);
  vec3 value = mix(wall,window,glass);
  float tint=fract(dot(floor(bay),vec2(.19,.657)));
  vec3 light=mix(vec3(.69,.47,.26),vec3(.43,.52,.64),smoothstep(.62,.94,tint));
  value = mix(value,vec3(.009,.012,.021)+glass*lit*light,uNight);
  float fade = 1.-smoothstep(103.,147.,length(cameraPosition-vP));
  gl_FragColor = vec4(value*fade,fade);
}
`,Mo=Ke+`
uniform vec4 uSpecies[8];
uniform vec4 uAtlas;
attribute vec4 iPos, iScl;
varying vec2 vUV;
varying float vFade;
void main() {
  float sp=floor(iScl.z+.5);
  vec4 b=uSpecies[int(sp)];
  float c=cos(iPos.w), s=sin(iPos.w);
  vec3 p=iPos.xyz+vec3(b.x*c+b.z*s,b.y,-b.x*s+b.z*c)*iScl.xyx;
  vec3 v=cameraPosition-p;
  vec3 r=normalize(vec3(v.z,0.,-v.x)+vec3(.0001,0.,0.));
  vec3 up=normalize(cross(normalize(v),r));
  vec3 corner=p + b.w*(r*position.x*iScl.x+up*position.y*iScl.y);
  gl_Position=atlasPoint(corner);
  // A fixed side of each tree avoids frame-to-frame changes of silhouette.
  float tile=sp*20.+floor(fract(iPos.w*.15915494)*8.);
  vec2 cell=vec2(mod(tile,uAtlas.x),floor(tile/uAtlas.x));
  vUV=(cell+uAtlas.w+uv*(1.-2.*uAtlas.w))*uAtlas.yz;
  vFade=1.-smoothstep(58.,86.,length(v));
}
`,zo=`
uniform sampler2D uLeaves;
uniform float uNight;
varying vec2 vUV;
varying float vFade;
void main() {
  vec4 t=texture2D(uLeaves,vUV);
  if (t.a<.29) discard;
  vec3 foliage=(vec3(.016,.022,.012)+t.rgb*vec3(.93,.80,.64))*(1.-.93*uNight);
  float k = smoothstep(.29,.58,t.a)*vFade;
  gl_FragColor=vec4(foliage*k,k);
}
`;function Lo(t,e,a){const r=t.farBuildings?.meshes||[],n=new fa(1,1,1,4,3,4).translate(0,.5,0),o=[];for(const l of n.index.array)n.attributes.normal.getY(l)===0&&o.push(l);n.setIndex(o);const s=new Ie({uniforms:a,vertexShader:ko,fragmentShader:So,blending:je}),i=new da(n,s,be);i.instanceMatrix.setUsage(Zt),i.setColorAt(0,new te),i.instanceColor.setUsage(Zt),i.frustumCulled=!1,e.add(i);function c(l){let d=0;const m=i.instanceMatrix,v=i.instanceColor;for(const f of r){const u=f.boundingSphere;if(u&&u.center.distanceToSquared(l)>(u.radius+180)**2)continue;const x=f.userData.full||f.instanceMatrix.array,h=f.instanceColor.array;for(let p=0,g=0;p<x.length&&d<be;p+=16,g+=3)(x[p+12]-l.x)**2+(x[p+14]-l.z)**2>33856||(m.array.set(x.subarray(p,p+16),d*16),v.setXYZ(d,h[g],h[g+1],h[g+2]),d++)}i.count=d,m.needsUpdate=v.needsUpdate=!0}return{mesh:i,select:c}}function Co(t,e,a){const r=[];if(t.group.traverse(f=>{f.name==="veg-impostors"&&f.material?.userData.impostor&&r.push(f)}),!r.length)return null;const n=r[0].material,o=new ua,s=new ha(2,2,3,3);o.setIndex(s.index),o.setAttribute("position",s.attributes.position),o.setAttribute("uv",s.attributes.uv);const i=()=>new va(new Float32Array(4*Ae),4).setUsage(Zt),c=i(),l=i();o.setAttribute("iPos",c),o.setAttribute("iScl",l);const d=new Ie({uniforms:{...a,...n.userData.impostor,uLeaves:{value:n.map}},vertexShader:Mo,fragmentShader:zo,side:pa,blending:je}),m=new ma(o,d);m.frustumCulled=!1,e.add(m);function v(f){let u=0;for(const x of r){const h=x.geometry,p=h.boundingSphere;if(x.frustumCulled&&p&&p.center.distanceToSquared(f)>(p.radius+110)**2)continue;const g=h.attributes.iPos.array,y=h.attributes.iScl.array;for(let w=0;w<g.length&&u<Ae;w+=4)(g[w]-f.x)**2+(g[w+2]-f.z)**2>11025||(c.setXYZW(u,g[w],g[w+1],g[w+2],g[w+3]),l.setXYZW(u,y[w],y[w+1],y[w+2],y[w+3]),u++)}o.instanceCount=u,c.needsUpdate=l.needsUpdate=!0}return{mesh:m,select:v}}function Po({world:t,renderer:e,desk:a}){const r=new ia,n=a?512:192,o=new la(n,n,{generateMipmaps:!1,minFilter:Jt});o.texture.name="Atlanta · local reflections";const s=new ca,i={uNight:{value:0},uSun:{value:t.atmo.sunDir}},c=[Lo(t,r,i),Co(t,r,i)].filter(Boolean),l=new E(1e6,0,0),d=l.clone(),m=new te;let v=-1;const f={calls:0,triangles:0};return{items:c,stats:f,texture:o.texture,update(u){if(f.calls=f.triangles=0,l.distanceToSquared(u)<.0025&&v===t.atmo.version)return;if(d.distanceToSquared(u)>ke*ke){d.copy(u);for(const S of c)S.select(u)}const x=e.autoClear,h=e.getClearAlpha(),p=e.getRenderTarget(),g=e.getActiveCubeFace(),y=e.getActiveMipmapLevel(),w=e.info.render,b=w.calls,A=w.triangles;e.getClearColor(m);try{e.autoClear=!0,e.setClearColor(0,0),i.uNight.value=t.atmo.darkness,s.position.copy(u),e.setRenderTarget(o),e.render(r,s),f.calls=w.calls-b,f.triangles=w.triangles-A,(f.calls>0||!c.some(({mesh:S})=>(S.isInstancedMesh?S.count:S.geometry.instanceCount)>0))&&(l.copy(u),v=t.atmo.version)}finally{e.setRenderTarget(p,g,y),e.setClearColor(m,h),e.autoClear=x}},dispose(){o.dispose();for(const{mesh:u}of c)u.dispose?.(),u.geometry.dispose(),u.material.dispose()}}}const qe=`
uniform sampler2D uAtlView;
uniform sampler2D uAtlBlock;
uniform vec2 uAtlCentre;
uniform sampler2D uAtlTag;
uniform vec4 uAtlTrim;
uniform vec3 uAtlEye;
uniform float uAtlNight;
uniform vec4 uAtlHead[4];
uniform vec3 uAtlBack;
uniform vec3 uAtlAcross;
uniform vec3 uAtlSunDir;
uniform float uAtlBlur;
uniform float uAtlRain;

// Fine drops stay on the body as the camera moves. Use object coordinates
// from the actual panel and shrink the coverage below a pixel at a distance.
vec3 atlBead(vec2 p, float amount) {
  vec2 tile=p*65.;
  vec2 ip=floor(tile);
  vec3 h=fract(ip.xyx*vec3(.1031,.1030,.0973));
  h+=dot(h,h.yzx+33.33);
  vec3 r=fract((h.xxy+h.yzz)*h.zyx);
  vec2 delta=fract(tile)-.5+.48*(r.xy-.5);
  float px=length(fwidth(tile));
  float radius=.036+.169*r.z*r.z;
  float drop=(1.-smoothstep(radius-.24*px,radius+.35*px+.002,length(delta)))*
       (1.-smoothstep(.35,1.06,px))*amount;
  return vec3(delta/max(.05,radius),1.)*drop;
}

vec4 reflectedStreet(vec3 r, float blur) {
  vec2 uv=.5+.443*r.xz/max(.08,1.+r.y);
  // A four-tap lobe directly on the small panorama. Avoid rebuilding its
  // whole mip pyramid every time a car moves.
  vec2 o=vec2(.49,.21)*blur/vec2(textureSize(uAtlView,0));
  vec2 k=vec2(-o.y,o.x);
  vec4 c=textureLod(uAtlView,uv+o,0.)+textureLod(uAtlView,uv-o,0.)
        +textureLod(uAtlView,uv+k,0.)+textureLod(uAtlView,uv-k,0.);
  return .25*c*smoothstep(-.12,-.035,r.y);
}

vec4 atlFinish(vec3 p, vec3 r, float ndv, float glass, float shelter) {
  vec3 ray = normalize(r+(p-uAtlEye)*.043);
  // Wide lobe on the paint, narrow on glass. Resolve the silhouette into
  // a broader band at glancing angles or at a crease in a stamped panel.
  float rate = length(fwidth(ray));
  float blur = uAtlBlur - .50*glass + min(2.5,16.*rate);
  vec4 city = reflectedStreet(ray,max(.0,blur));
  float horizon = 1.-smoothstep(.02,.22,r.y);
  float road = 1.-smoothstep(-.31,.027,r.y);
  float bottom = smoothstep(-.63,.02,r.y);
  float shop = smoothstep(-.33,-.10,r.y)*(1.-smoothstep(-.14,.06,r.y));
  vec4 behind = reflectedStreet(normalize(vec3(ray.x,.057,ray.z)),3.7);
  vec3 bounce = (.008 + .068*bottom)*vec3(.84,.936,1.)*(1.-.57*shelter);
  bounce *= 1.-.74*uAtlNight;
  bounce += (.70*shop + .045*bottom)*behind.rgb;
  vec3 value=mix(city.rgb,bounce,road);
  float blocked=mix(max(city.a,.58*horizon),.82,road);

  float shine=0., spill=0.;
  for (int i=0;i<4;i++) {
    vec3 toLamp=uAtlHead[i].xyz-p;
    float ld=dot(toLamp,toLamp);
    float ang=max(0.,1.-dot(r,toLamp*inversesqrt(max(.01,ld))));
    float flare=1./(1.+820.*ang);
    shine+=uAtlHead[i].w*(flare*flare+.033/(1.+15.*ang)) / (1.+.006*ld);
    spill+=uAtlHead[i].w/(1.+.007*ld);
  }
  value += (vec3(3.45,2.51,1.65)*shine+vec3(.069,.052,.039)*spill*bottom)*uAtlNight;
  // Keep the black of the trees reflected in the glass, and the band
  // of bright sky breaking through their leaves. The lobes are in world
  // space so the highlight crosses the car when the car turns.
  float day=(1.-uAtlNight);
  float grazing=pow(1.-ndv,4.);
  float above=smoothstep(-.09,.22,ray.y);
  float clear=above*(1.-city.a);
  float sideLight=.5+.5*dot(uAtlSunDir,ray);
  vec3 sky=mix(vec3(.32,.51,.81),vec3(1.19,1.05,.78),sideLight*sideLight);
  sky*=.39+.68*(1.-smoothstep(.18,.95,ray.y));
  value+=day*clear*sky;
  value*=mix(1.,.82,city.a*day);
  float coat=.175+.31*grazing;
  return vec4(value*coat*mix(1.,.76,glass)*mix(1.,.68,uAtlNight),blocked);
}
`;function Se(t,e,a){if(!t||t.userData.atlClear)return;t.userData.atlClear=!0;const r=t.onBeforeCompile,n=t.customProgramCacheKey.bind(t);t.onBeforeCompile=function(o,s){r.call(this,o,s),Object.assign(o.uniforms,e);const i="#include <aomap_fragment>";if(!o.fragmentShader.includes(i))throw Error("Missing Atlanta clear coat stage");o.vertexShader=o.vertexShader.replace("#include <begin_vertex>",`#include <begin_vertex>
if (abs(aLamp-2.) < .5) {
  bool stopLamp = position.y>1.07 && abs(position.x)<.34;
  float diode=pow(max(0.,1.-2.*abs(aLamp-2.)),1.25);
  float run = stopLamp ? 0. : (1.33 + uDark*.16);
  vLampE = vec3(1.,.010,.004)*diode*(run+aBrake*(2.25+.22*uDark));
}`);const c="diffuseColor.rgb *= vehT.rgb * 4.0;";if(!o.fragmentShader.includes(c))throw Error("Missing Atlanta vehicle atlas");o.fragmentShader=o.fragmentShader.replace("#include <common>",`#include <common>
`+qe).replace(c,$e(c,!1)).replace(i,i+`
{
  vec3 toCamera=normalize(vViewPosition)*mat3(viewMatrix);
  vec3 panel=normal*mat3(viewMatrix);
  vec3 p=cameraPosition-vViewPosition*mat3(viewMatrix);
  float varnish=${a?"clamp(vSurf.z,0.,1.)":"vPaint"};
  // Long, very slightly convex panels spread a narrow reflected band.
  // Bend the normal in body space, so the pattern turns with the vehicle.
  float tail = smoothstep(.84,1.78,vObjPos.z);
  float y=vObjPos.y;
  float bulge=(y-.665)*.44 + .058*sin(15.*y-.32)+.012*cos(26.*y);
  float yaw=vObjPos.x;
  vec3 bend=.106*yaw*(1.+yaw*yaw)*uAtlAcross;
  // A door skin curves into the belt line and sill. A perfectly flat
  // side would project one nearby office as a square across both doors.
  float door=smoothstep(.54,.93,abs(dot(panel,uAtlAcross)))*(1.-tail);
  float shoulder=(y-.79)*.23+.044*sin(13.1*y+.17*vObjPos.z);
  bend.y+=(bulge*tail+shoulder*door)*(1.-abs(panel.y));
  bend+=uAtlBack*(vObjPos.z*.027);
  vec2 wetUV=vec2(yaw+.48*vObjPos.z,y-.86*vObjPos.z);
  vec3 drops=atlBead(wetUV,smoothstep(.53,1.,uAtlRain)*varnish*smoothstep(.05,.43,panel.y));
  vec3 n=normalize(panel+bend*varnish*${a?".52":"1."}+.35*(uAtlAcross*drops.x+uAtlBack*drops.y));
  float incidence=clamp(dot(toCamera,n),0.,1.);
  vec3 outRay=reflect(-toCamera,n);
  vec4 cover=textureLod(uAtlBlock,.5+(p.xz-uAtlCentre)/256.,5.65);
  float shelter=min(1.,cover.r*1.4+cover.g*.76);
  vec4 finish=atlFinish(p,outRay,incidence,${a?"1.":"0."},shelter);
  float shade=clamp(.57+.66*finish.a+.19*shelter,0.,.995);
  reflectedLight.indirectDiffuse *= vec3(1.-.39*shelter)*(1.-.38*varnish);
  reflectedLight.directDiffuse *= 1.-.18*varnish;
  reflectedLight.indirectSpecular *= 1.-shade*varnish;
#ifdef USE_CLEARCOAT
  clearcoatSpecularIndirect *= 1.-shade*varnish;
#endif
  reflectedLight.indirectSpecular += varnish*finish.rgb;
  reflectedLight.indirectSpecular += vec3(.36,.42,.48)*max(0.,drops.y-.24*drops.x)*(1.-.93*uAtlNight);
  ${a?`
  // Tinted safety glass. Thin defroster wires fade before they become
  // subpixel lines. Exclude the lamps and the front and side glass.
  float lens=smoothstep(.001,.035,vLampE.r);
  float cabin=smoothstep(.78,.94,y)*smoothstep(.21,.45,vSurf.y)*(1.-lens);
  float row=y*28.;
  float span=max(.001,fwidth(row));
  float wire=(1.-smoothstep(.011,.017+.44*span,abs(fract(row)-.5)))*(1.-smoothstep(.26,.8,span));
  wire*=cabin*smoothstep(.7,1.05,vObjPos.z)*(1.-smoothstep(.39,.66,abs(yaw)));
  diffuseColor.a=mix(diffuseColor.a,min(.93,.56+diffuseColor.a),cabin);
  reflectedLight.indirectDiffuse*=1.-.72*cabin;
  reflectedLight.indirectSpecular*=1.-.43*cabin;
  // The ceramic surround keeps the dark rim against the bright sky.
  float trim=smoothstep(.37,.49,abs(yaw)+.07*smoothstep(1.,1.4,y));
  reflectedLight.indirectSpecular*=1.-.26*trim*cabin;
  diffuseColor.a*=1.-.40*lens;
  reflectedLight.indirectSpecular*=1.-.91*lens;
  reflectedLight.indirectDiffuse*=1.-.49*lens;
  totalEmissiveRadiance*=1.-.50*lens;
  reflectedLight.indirectDiffuse += wire*vec3(.086,.033,.015)*(1.-.92*uAtlNight);
  reflectedLight.indirectSpecular*=1.-.46*wire;`:`
  // Close to the wheels the paint receives less sky. Bare brushed metal
  // picks up a thin cold edge instead of a white reflection on the pipes.
  float sill=1.-smoothstep(.32,.88,y);
  reflectedLight.indirectSpecular*=1.-.39*sill;
  reflectedLight.indirectDiffuse*=1.-.33*sill;
  float metal=step(.72,vSurf.y)*(1.-vPaint);
  reflectedLight.indirectSpecular*=1.-.33*metal;
  reflectedLight.indirectDiffuse+=diffuseColor.rgb*vPaint*mix(.031,.10,uAtlNight);
  reflectedLight.indirectSpecular+=metal*(vec3(.008,.010,.014)+vec3(.091,.11,.152)*smoothstep(.03,.64,n.y));
  // Underside and the interiors of recessed outlets are shaded by the body.
  if(y<.46 && tail>.7){
    reflectedLight.indirectSpecular*=mix(.145,1.,max(metal,.65*smoothstep(.34,.47,y)));
    reflectedLight.indirectDiffuse*=mix(.29,1.,max(metal,smoothstep(.32,.48,y)));
  }
  if (y<.52&&tail>.8&&metal>.0){
    float inside=smoothstep(.05,.67,abs(panel.y))*(1.-smoothstep(-.02,.16,dot(panel,uAtlBack)));
    reflectedLight.indirectSpecular*=.51-.4*inside;
    reflectedLight.directSpecular*=.54-.41*inside;
  }
  // Die-cut chrome marks, on the rear only. The pickup already has a
  // raised modelled nameplate. Project the smaller trim emblems onto
  // each model's own curved panel without offset geometry or z-fighting.
  vec2 dx=dFdx(vObjPos.xy), dy=dFdy(vObjPos.xy);
  if (vObjPos.z>2.06 && dot(panel,uAtlBack)>.72) {
    vec2 badge=vObjPos.xy-uAtlTrim.yz;
    vec2 name=vObjPos.xy-vec2(0.,uAtlTrim.x);
    bool mark=abs(name.x)<.279 && abs(name.y)<.049 && uAtlTrim.x>0.;
    if(mark || (abs(badge.x)<.104 && abs(badge.y)<.037)){
      vec2 scale=mark?vec2(1.81,2.62):vec2(4.85,3.28);
      vec2 st=mark?name*scale+vec2(.5,.375):badge*scale+vec2(.5,.13);
      vec4 ink=textureGrad(uAtlTag,st,dx*scale,dy*scale);
      float bevel=smoothstep(-.007,.012,mark?name.y:badge.y);
      vec3 sheen=ink.rgb*mix(vec3(.42,.45,.52),vec3(1.,.995,.92),bevel);
      reflectedLight.indirectDiffuse=mix(reflectedLight.indirectDiffuse,sheen*(.52-.43*uAtlNight),ink.a);
      reflectedLight.indirectSpecular*=1.-.65*ink.a;
    }
    float dist=length(vec2(min(abs(abs(yaw)-.319),abs(abs(yaw)-.661)),y-uAtlTrim.w));
    float aa=min(.007,.5*length(dx+dy));
    float ring=1.-smoothstep(.001,.003+aa,abs(dist-.013));
    reflectedLight.indirectDiffuse*=1.-ring*.7;
    reflectedLight.indirectSpecular*=1.-ring*.86;
  }
  if(vehId==8.) reflectedLight.indirectSpecular*=.07;`}
}
`)},t.customProgramCacheKey=()=>n()+"|atl-local-reflection",t.needsUpdate=!0}function Ro(t,e){const a=t.onBeforeCompile,r=t.customProgramCacheKey.bind(t);t.onBeforeCompile=function(n,o){a.call(this,n,o),Object.assign(n.uniforms,e);const s="#include <aomap_fragment>";if(!n.fragmentShader.includes(s))throw Error("Missing Atlanta wheel lighting stage");n.fragmentShader=n.fragmentShader.replace("#include <common>",`#include <common>
`+qe).replace(s,s+`
{
  vec3 p=cameraPosition-vViewPosition*mat3(viewMatrix);
  float above=p.y-uAtlEye.y+1.12;
  float under=1.-smoothstep(.33,.91,above);
  float metal=smoothstep(.68,.99,vSurf.y);
  vec3 ray=reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix);
  vec4 city=reflectedStreet(ray,2.35);
  float edge=smoothstep(-.64,.04,ray.y);
  vec3 returnLight=city.rgb*vec3(.49,.52,.53)+(.08+.21*edge)*(1.-city.a)*vec3(.78,.89,1.)*(1.-.91*uAtlNight);
  reflectedLight.indirectSpecular*=mix(.63,.21,metal)*(1.-.46*under);
  reflectedLight.indirectSpecular+=returnLight*metal*diffuseColor.rgb;
  reflectedLight.directSpecular*=1.-.18*metal;
  reflectedLight.indirectDiffuse*=.78-.42*under;
  if (vehId==3.) reflectedLight.indirectSpecular*=.34;
}
`)},t.customProgramCacheKey=()=>r()+"|atl-wheel",t.needsUpdate=!0}function Do(t,e){const{world:a,desk:r}=t,n=Po(t),o=go(),s=a.atmo,i=Array.from({length:4},()=>new nt),c=a.props?.lampHeads||[],l=new Float32Array(i.length),d=[],m=new E(1e6,0,0);function v(){if(m.distanceToSquared(u)>256){m.copy(u),d.length=0;for(const p of c)(p[0]-u.x)**2+(p[2]-u.z)**2<2916&&d.push(p)}l.fill(1444);for(const p of i)p.w=0;for(const p of d){const g=(p[0]-u.x)**2+(p[2]-u.z)**2;if(g>=l[3])continue;let y=3;for(;y>0&&l[y-1]>g;)l[y]=l[y-1],i[y].copy(i[y-1]),y--;l[y]=g,i[y].set(p[0],p[1],p[2],(p[3]??1)*(1-g/1444))}}const f={uAtlBlock:e.uniforms.uAtlBlock,uAtlCentre:e.uniforms.uAtlCentre,uAtlBack:{value:new E},uAtlAcross:{value:new E},uAtlHead:{value:i},uAtlView:{value:n.texture},uAtlBlur:{value:r?1.14:.92},uAtlNight:{value:0},uAtlSunDir:{value:s.sunDir},uAtlEye:{value:new E},uAtlTag:{value:o.map},uAtlTrim:{value:new nt},uAtlRain:{value:0}},u=f.uAtlEye.value,x=Ao(a.traffic,f,r);let h;return{uniforms:f,probe:n,trafficPlates:x,update(p){f.uAtlNight.value=s.darkness,p?.visual&&(p!==h&&(h=p,f.uAtlTrim.value.fromArray(o.write(h.def.id)),Se(h.visual.materials.body,f,!1),Se(h.visual.materials.glass,f,!0),Ro(h.visual.materials.plain,f)),h.root.visible&&(f.uAtlBack.value.set(0,0,1).applyQuaternion(h.root.quaternion),f.uAtlAcross.value.set(1,0,0).applyQuaternion(h.root.quaternion),u.copy(h.root.position),u.y+=1.12,v(),n.update(u)))},dispose(){n.dispose(),o.map.dispose(),x?.dispose()}}}const V=512,$=2,Kt=V/(2*$),Pt=32,Me=22,To=(t,e,a)=>Math.min(a,Math.max(e,t));function Eo(){const t=new Uint8Array(V*V*4),e=new _e(1e6,1e6),a=[];function r(n,o,s,i=null){if(Math.abs(o-e.x)<Me&&Math.abs(s-e.y)<Me)return!1;e.set(Math.round(o/Pt)*Pt,Math.round(s/Pt)*Pt);const c=e.x-Kt,l=e.y-Kt;n.query(e.x,e.y,Kt*Math.SQRT2+14,a),t.fill(0);for(const d of a){const{kind:m,minX:v,maxX:f,minZ:u,maxZ:x}=d,h=i?i((v+f)/2,(u+x)/2):0,p=d.minY-h,g=d.maxY-h;if(m===1&&g>1&&p<3){const y=Math.round(255*g/(g+12)),w=Math.max(0,Math.round((v-c)*$)),b=Math.min(V,Math.round((f-c)*$)),A=Math.max(0,Math.round((u-l)*$)),S=Math.min(V,Math.round((x-l)*$));for(let k=A;k<S;k++)for(let M=4*(k*V+w),z=M+(b-w)*4;M<z;M+=4)t[M]<y&&(t[M]=y),t[M+2]=255}else if((m===2||m===3)&&p<1.5){const y=m===2,w=((v+f)*.5-c)*$-.5,b=((u+x)*.5-l)*$-.5,A=y?To((f-v)*8.5,2.4,7.8):1.15,S=(A*$)**2,k=Math.ceil(A*$),M=1/((y?1.85:1.15)*$)**2,z=Math.max(0,Math.ceil(w-k)),P=Math.min(V-1,Math.floor(w+k)),R=Math.max(0,Math.ceil(b-k)),T=Math.min(V-1,Math.floor(b+k));for(let I=R;I<=T;I++)for(let L=z;L<=P;L++){const D=(L-w)**2+(I-b)**2;if(D>=S)continue;const B=4*(I*V+L),H=Math.max(0,1-D*M);if(t[B+2]=Math.max(t[B+2],Math.round(H*H*(y?237:194))),!y)continue;const J=1-D/S;t[B+1]=Math.max(t[B+1],Math.round(255*J*(2-J)));const lt=g+A*(.62+.81*Math.sqrt(J));t[B+3]=Math.max(t[B+3],Math.min(255,Math.round(lt*8)))}}}return a.length=0,!0}return{data:t,centre:e,update:r}}const ae=[],Ye=(t,e)=>[1,t,e,t*t,t*e,e*e];for(let t=0;t<5;t++)for(let e=0;e<(t?12:1);e++)ae.push([t*21*Math.cos(e*Math.PI/6+t),t*21*Math.sin(e*Math.PI/6+t),Math.exp(-t*t/9)]);const Fo=(()=>{const e=Array.from({length:6},(a,r)=>Array.from({length:12},(n,o)=>o===6+r?1:0));for(const[a,r,n]of ae){const o=Ye(a/60,r/60);for(let s=0;s<6;s++)for(let i=0;i<6;i++)e[s][i]+=n*o[s]*o[i]}for(let a=0;a<6;a++){let r=a;for(let o=a+1;o<6;o++)Math.abs(e[o][a])>Math.abs(e[r][a])&&(r=o);[e[a],e[r]]=[e[r],e[a]];const n=e[a][a];for(let o=0;o<12;o++)e[a][o]/=n;for(let o=0;o<6;o++)if(o!==a){const s=e[o][a];for(let i=0;i<12;i++)e[o][i]-=s*e[a][i]}}return e.map(a=>a.slice(6))})();function Bo(t,e,a,r){const n=[0,0,0,0,0,0],o=[];for(const[s,i,c]of ae){const l=Ye(s/60,i/60),d=t(e+s,a+i)*c;for(let m=0;m<6;m++)n[m]+=l[m]*d}for(let s=0;s<6;s++)o.push(Fo[s].reduce((i,c,l)=>i+c*n[l],0));r[0].set(o[0],o[1]/60,o[2]/60),r[1].set(o[3]/3600,o[4]/3600,o[5]/3600)}const No=`
uniform sampler2D uAtlBlock;
uniform vec2 uAtlCentre;
uniform vec3 uAtlKey;
uniform vec3 uAtlSlope;
uniform vec3 uAtlBend;
vec2 atlCoord(vec2 p) { return .5 + (p-uAtlCentre)/256.; }
`,Io=`
{
  vec3 pos = cameraPosition - vViewPosition * mat3(viewMatrix);
#ifdef ATL_FLOOR
  pos.y = 0.;
#else
  vec2 off = pos.xz - uAtlCentre;
  pos.y -= dot(uAtlSlope, vec3(1., off)) + dot(uAtlBend, vec3(off.x*off.x, off.x*off.y, off.y*off.y));
#endif
  vec2 dir = (normal * mat3(viewMatrix)).xz;
  vec2 uv = atlCoord(pos.xz);
  float coverage = 1. - smoothstep(62., 92., length(vViewPosition));
#ifdef ENGINE_LIGHT_VOLUME
  coverage *= 1. - engineLvK;
#endif
  if (coverage > 0.) {
    // Sample outwards from a wall to avoid counting the inside of the
    // building as a dark neighbour on upper storeys.
    vec4 foot = textureLod(uAtlBlock, uv, .7);
    vec4 lot = textureLod(uAtlBlock, uv + dir*(1.45/256.), 3.);
    vec4 nearSide = textureLod(uAtlBlock, uv + dir*(4./256.), 5.);
    vec4 street = textureLod(uAtlBlock, uv + dir*(8./256.), 6.);
    float base = 1. - smoothstep(.07, 1.6, pos.y);
    float low = 1. - smoothstep(1.9, 11., pos.y);
    float tree = (.63*foot.g + .24*lot.g + .34*nearSide.g) * low;
    float block = (.35*lot.r + .77*nearSide.r + .97*street.r) *
      (1. - smoothstep(3., 39., pos.y));
    float corner = min(1., .98*foot.b + .57*lot.b)*base;
    float shadow = coverage * min(.86, .63*tree + .83*block + .52*corner);
    // A street canyon cuts blue sky fill far more than warm reflected
    // light. Keep artificial light, reflections and emissive signs distinct.
    reflectedLight.indirectDiffuse *= 1. - vec3(.91,.965,1.02)*shadow;
    reflectedLight.indirectSpecular *= 1. - .87*shadow;
    reflectedLight.directDiffuse *= 1. - .38*corner*coverage;
    reflectedLight.directSpecular *= 1. - .34*corner*coverage;
#ifdef ATL_TREE_SHADE
    // On the small tier the trees don't render to the sun map. Follow the
    // sun in the local canopy instead, retaining gaps in the tree line.
    vec2 toSun = uAtlKey.xz * (1./256.) / max(.29,uAtlKey.y);
    vec4 lower = textureLod(uAtlBlock, uv+toSun*4., 1.);
    vec4 upper = textureLod(uAtlBlock, uv+toSun*8., 1.35);
    // A ray above the local treetop escapes. Feather across the crown,
    // especially as the receiver moves up a nearby wall.
    float dapple = max(lower.g*.83*smoothstep(2.,5.,lower.a*32.-pos.y),
                       upper.g*smoothstep(5.,9.,upper.a*32.-pos.y));
    float cover = coverage*low*smoothstep(.01,.17,uAtlKey.y)*dapple;
    reflectedLight.directDiffuse *= 1. - .75*cover;
    reflectedLight.directSpecular *= 1. - .83*cover;
#endif
  }
}
`;function ze(t,e,a,r){if(!t||t.userData.atlBlock)return;t.userData.atlBlock=!0;const n=t.onBeforeCompile,o=t.customProgramCacheKey.bind(t);t.onBeforeCompile=function(s,i){n.call(this,s,i);const c="#include <lights_fragment_end>";if(!s.fragmentShader.includes(c))throw Error("Missing Atlanta indirect light stage");Object.assign(s.uniforms,e),s.fragmentShader=s.fragmentShader.replace("#include <common>",`#include <common>
`+No).replace(c,c+Io)},a&&(t.defines.ATL_TREE_SHADE=1),r&&(t.defines.ATL_FLOOR=1),t.customProgramCacheKey=()=>o()+"|atl-street",t.needsUpdate=!0}function jo(t){const{world:e,camera:a,S:r}=t,n=Eo(),o=new Ee(n.data,V,V);o.name="Atlanta · sky visibility",o.generateMipmaps=!0,o.magFilter=Jt,o.minFilter=Fe;const s={uAtlBlock:{value:o},uAtlCentre:{value:n.centre},uAtlKey:{value:e.atmo.sunDir},uAtlSlope:{value:new E},uAtlBend:{value:new E}},i=e.surface?.paged?(c,l)=>e.surface.topAt(c,l):null;for(const c of["road","ground","grass","walk","concrete","facade","facadeWin"])ze(e.mat[c],s,!r.atl.treeShadows,i&&/road|ground|grass|walk/.test(c));return ze(e.mat.facadeSet?.relief,s,!r.atl.treeShadows),{uniforms:s,update(){const{x:c,z:l}=a.position;n.update(e.colliders,c,l,i)&&(o.needsUpdate=!0,i&&Bo(i,n.centre.x,n.centre.y,[s.uAtlSlope.value,s.uAtlBend.value]))},dispose(){o.dispose()}}}const _o=[Gt.RIBBON,Gt.VERTICAL,Gt.OFFICE_MODERN].map(t=>{const[e,a,r,n]=ga[t][0];return`if (layer==${t}.) {
    office=true;
    vec2 span=vec2(${(a-e).toFixed(4)},${(n-r).toFixed(4)});
    local=(local-vec2(${e.toFixed(4)},${r.toFixed(4)}))/span;
    roomPixel/=span;
  }`}).join(" else "),Ho=`
{
  bool curtain = fMode == 7;
  vec2 bay = vFuv * vec2(curtain ? .5 : 1.,1.);
  vec2 size = max(fwidth(bay),vec2(.0001));
  float limit = max(size.x,size.y);
  bool retail = fMode == 0 && vFuv.y < 1. && vInfo.y >= 7.5 && vInfo.y < 8.5;
#ifdef FACADE_SHOPS
  retail = retail || (fMode == 2 && vInfo.x > 7.5 && vInfo.x < 8.5); // a shop window near the car: its shop and its light are painted (world/ShopWindows.js)
#endif
  if (!retail && (curtain || fMode == 0 || fMode == 2)) {
    vec3 e = max(fEmis,vec3(0.));
    // Preserve the colour of a room as it gets brighter. The shoulder of
    // the curve is continuous from a soft glow up to the ceiling lights.
    float level = dot(e,vec3(.213,.715,.072));
    float lit = smoothstep(.014,.17,level);
    float core = mix(1.,.69/(1.+.49*level),lit);
    float nearRoom = 1.-smoothstep(.039,.148,limit);
    float angle = smoothstep(.07,.49,-fRt.z);
    if (nearRoom > 0. && level > .0001) {
      vec2 f=fract(bay);
      vec2 id=floor(bay)+vInfo.z*vec2(113.,71.);
      float plan=fHash(id+1.73), side=fHash(id+8.57);
      // A little parallax on a partition just inside the window. Fade the
      // edge across at least one pixel, even at a grazing angle.
      vec2 dir=fRt.xy/max(.32,-fRt.z);
      vec2 p=f+dir*vec2(.071,.096);
      if (side>.5) p.x=1.-p.x;
      vec2 w=.009+size*1.5;
      float wall=.11+plan*.22;
      float returnWall=1.-smoothstep(wall-w.x,wall+w.x,p.x);
      float corner=1.-smoothstep(.022,.22,min(p.x,1.-p.x));
      float sill=1.-smoothstep(.08,.38,p.y);
      float shade = smoothstep(.65,.956,p.y);
      float desk=1.-smoothstep(.31-w.y,.34+w.y,p.y);
      float width=.09+.12*side;
      float monitor=(1.-smoothstep(width-w.x,width+w.x,abs(p.x-.55)));
      monitor*=1.-smoothstep(.48-w.y,.52+w.y,p.y);
      float join=max(desk,monitor)*smoothstep(.42,.55,side);
      float furniture=max(.61*join,.54*returnWall);
      float bevel=.54*corner+.53*sill+.27*shade;
      float lamp=1.-smoothstep(.04,.68,length((p-vec2(.5,.57))*vec2(1.2,1.)));
      float room=(.64+.44*lamp)*(1.-min(.76,.12+bevel))*(1.-furniture);
      float reveal=nearRoom*angle;
      core*=mix(1.,room,reveal);
      // A cool daylight tint in the upper panes. Attenuate only the
      // near field, before the kit averages distant windows together.
      if (fGlass>.5) {
        fSpec*=mix(vec3(1.),vec3(.88,1.,1.13),reveal);
        fCol*=mix(vec3(1.),vec3(.74,.93,1.1),reveal*fDay);
      }
    }
    fEmis*=core;
#ifdef ATL_WINDOW_FIELD
    // A reflection across the street, anchored to the wall. Use one
    // parallel plane for the opposite bays so reflections slide behind
    // the mullions. Measure the footprint before branching on the glass.
    vec3 along=fTv*mat3(viewMatrix);
    vec2 across=vec2(dot(vWPos,along),vWPos.y)
      + fRt.xy*(21./max(.25,-fRt.z));
    vec2 blockUv=across/vec2(3.34,3.74);
    vec2 foot=max(fwidth(blockUv),vec2(.018));
    // The 128 m half field can lag the camera by 22 m. Fade before
    // the 43 m and 62 m rays reach the border, including the mip margin.
    float distanceToPane=length(vViewPosition);
    float weight=nearRoom*(1.-smoothstep(39.,59.,distanceToPane));
    if(fGlass>.5 && weight>.001){
      // Follow the reflected ray above the street. Trees and buildings
      // get their positions and heights from the live neighbourhood.
      vec3 ray=reflect(fRd,fNg)*mat3(viewMatrix);
      vec2 origin=atlCoord(vWPos.xz);
      vec2 stepUv=ray.xz/256.;
      vec4 closeLot=textureLod(uAtlBlock,origin+stepUv*9.,1.2);
      vec4 lot=textureLod(uAtlBlock,origin+stepUv*18.,1.7);
      vec4 front=textureLod(uAtlBlock,origin+stepUv*29.,2.1);
      vec4 back=textureLod(uAtlBlock,origin+stepUv*43.,2.5);
      vec4 h=max(vec4(.1),vWPos.y+ray.y*vec4(9.,18.,29.,43.));
      vec4 roofs=vec4(closeLot.r,lot.r,front.r,back.r)-h/(h+12.);
      vec4 buildings=smoothstep(vec4(-.09),vec4(.04),roofs);
      float city=max(max(buildings.x,buildings.y),max(buildings.z,.89*buildings.w));
      vec3 treetops=vec3(closeLot.a,lot.a,front.a)*32.-h.xyz;
      vec3 leaves=smoothstep(vec3(-1.7),vec3(2.),treetops)*vec3(closeLot.g,lot.g,front.g);
      float crown=max(leaves.r,max(leaves.g,leaves.b));
      float above=smoothstep(-.13,.08,ray.y);
      float blue=smoothstep(-.02,.66,ray.y);
      vec3 dusk=mix(vec3(.022,.027,.051),vec3(.008,.013,.029),blue);
      vec3 day=mix(vec3(.24,.32,.43),vec3(.076,.161,.28),blue);
      vec3 sky=mix(dusk,day,fDay);
      vec2 clouds=vec2(ray.x*9.+ray.z*6.,ray.y*38.);
      float veil=smoothstep(.36,.73,fVn(clouds)+.19*fVn(2.7*clouds));
      sky+=veil*mix(vec3(.032,.026,.029),vec3(.13,.12,.1),fDay);
      vec4 remote=textureLod(uAtlBlock,origin+stepUv*62.,2.25);
      float remoteH=max(1.,vWPos.y+62.*ray.y);
      float range=1.-smoothstep(28.,39.,distanceToPane);
      city=max(city,.8*range*smoothstep(-.08,.035,remote.r-remoteH/(remoteH+12.)));
      // Windows across the road are a filtered suggestion. Suppress
      // individual lights as soon as a pixel spans more than one bay.
      vec2 cell=floor(blockUv);
      vec2 border=abs(fract(blockUv)-.5);
      vec2 opening=1.-smoothstep(vec2(.30,.25)-foot,vec2(.30,.25)+foot,border);
      float lights=smoothstep(.47,.82,.72*fHash(cell+8.6)+.28*fHash(vec2(cell.y,5.)));
      float fade=smoothstep(.1,.45,max(foot.x,foot.y));
      float lamp=mix(opening.x*opening.y*lights,.092,fade);
      vec3 face=mix(vec3(.007,.011,.021)+vec3(.089,.061,.043)*lamp,
        vec3(.071,.081,.101)*(1.-.56*opening.x*opening.y*(1.-fade)),fDay);
      vec3 colour=mix(sky,face,city);
      colour=mix(colour,vec3(.004,.007,.011)+fDay*vec3(.018,.043,.022),crown);
      colour=mix(vec3(.009,.011,.016)*(.69+fDay),colour,above);
      // Keep the seal and bottom sill distinct from the glass. Leave
      // daylight coming through rooms and the lit blinds intact.
      vec2 dir=fRt.xy/max(.25,-fRt.z);
      vec2 uv=fMode==0 ? vFuv+dir*vec2(.06,.05) : vFuv;
      vec2 local=fract(uv);
      float layer=fMode==0 && vFuv.y<1. && vInfo.y>=0. ? vInfo.y : vInfo.x;
      bool office=false;
      vec2 roomPixel=size;
      if(!curtain){
        ${_o}
      }
      float edge=smoothstep(.01,.105,min(local.x,1.-local.x));
      float pane=edge*(.18+.82*smoothstep(.06,.27,local.y));
      float seed=fHash(floor(uv)+31.*vInfo.z);
      float amount=weight*pane*(1.-.84*lit)*(.36+.41*(1.-angle))*(.46+.62*seed);
      fEnv*=1.-amount*(.24+.51*max(city,crown));
      fEmis+=colour*amount*(1.-.52*fDay);
      if(curtain || office){
        vec2 p=(curtain?fract(bay):local)+dir*vec2(.12,.15);
        vec2 w=.004+1.05*roomPixel;
        // A strip of hallway through the far side, with warm perimeter
        // light falling across the upper returns and a dark sill.
        float plan=fHash(floor(curtain?bay:uv)+73.*vInfo.z+.641);
        if(plan>.49)p.x=1.-p.x;
        float wall=smoothstep(.07,.22,p.x)*(1.-smoothstep(.68,.9,p.x));
        float depth=smoothstep(.18,.58,p.y)*(1.-smoothstep(.72,.92,p.y));
        float end=1.-smoothstep(.057-w.x,.057+w.x,abs(p.x-.68));
        float ceiling=1.-smoothstep(.012,.012+w.y,abs(p.y-.81));
        float glow=wall*(.31*depth+.61*end*depth+.64*ceiling);
        // The shelf sits closer to the eye than the hallway, so its
        // silhouette moves over the reflected street at a different rate.
        vec2 nearPlane=p-dir*vec2(.067,.084)*vec2(plan>.49?-1.:1.,1.);
        float counter=1.-smoothstep(.24-w.y,.24+w.y,nearPlane.y);
        float screen=1.-smoothstep(.119-w.x,.119+w.x,abs(nearPlane.x-.46));
        screen*=1.-smoothstep(.109-w.y,.109+w.y,abs(nearPlane.y-.362));
        float furniture=max(counter,.91*screen)*smoothstep(.22,.46,plan);
        glow*=1.-.92*furniture;
        vec3 hue=mix(vec3(.15,.086,.037),vec3(.071,.102,.155),smoothstep(.45,.63,plan));
        vec3 hall=hue*glow*(.27+1.09*smoothstep(.21,.49,plan))*(.95+.05*fDay);
        // Closed blinds pick up room spill. Filter the narrow slats
        // at the pixel scale to avoid crawling bright lines in motion.
        float drop=.14+.74*seed;
        float shade=smoothstep(.72,.88,seed)*smoothstep(1.-drop-w.y,1.-drop+w.y,local.y);
        float slats=fPulse(local.y*24.,.21,max(roomPixel.y*25.,.025));
        vec3 blind=hue*(.18+slats*.085)*(.73+fDay);
        vec3 interior=mix(hall,blind,shade);
        float detail=1.-smoothstep(.05,.145,max(roomPixel.x,roomPixel.y));
        float open=weight*pane*detail*(.33+.67*angle)*(1.-lit);
        fEmis+=open*interior;
        float rail=1.-smoothstep(.006,.006+w.y,abs(local.y-.735));
        fEmis*=1.-.86*rail*weight*edge*detail*(1.-.6*lit);
      }
    }
#endif
  }
}
`;function Vo(t){if(t)for(const e of[t.facade,t.windows,t.relief]){if(!e||e.userData.atlGlass)continue;e.userData.atlGlass=!0;const a=e.onBeforeCompile,r=e.customProgramCacheKey.bind(e);e.onBeforeCompile=function(n,o){a.call(this,n,o);const s="diffuseColor.rgb *= fCol;";if(!n.fragmentShader.includes(s))throw Error("Missing Atlanta facade finish stage");n.fragmentShader=n.fragmentShader.replace(s,(e.userData.atlBlock?`#define ATL_WINDOW_FIELD
`:"")+Ho+s)},e.customProgramCacheKey=()=>r()+"|atl-glass",e.needsUpdate=!0}}const W=2*Math.PI,it=(t,e=.72,a=0,r=0,n=0,o=null)=>({color:t,rough:e,metal:a,night:r,day:n,tile:o}),St=(t,e=.34)=>it(t,e,.68),Ze=(t,e=1.2,a=.1)=>it(t,.38,.1,e,a),Wr={color:8956854,glass:!0},K=it(1648683,.45,.34),F=St(14133348),at=St(6574145),Oo=1514271,Gr=15589576,_t=Ze(16767634,2.4,.32),Uo={u0:.992,v0:.008,u1:.992,v1:.008},Wo=new E(0,1,0),Go=new E(0,0,1),Rt=new te,ot=new E,Le=new E,$o=t=>t.glass?3:0;class Ko{constructor(){this.xyz=[],this.rgb=[],this.n=[],this.uv=[],this.surf=[],this.index=[]}geometry(){const e=new ba;return e.setAttribute("position",new ue(this.xyz,3)),e.setAttribute("normal",new Aa(this.n,3,!0)),e.setAttribute("color",new he(this.rgb,3,!0)),e.setAttribute("uv",new ue(this.uv,2)),e.setAttribute("aFinish",new he(this.surf,4,!0)),e.setIndex(this.index),e.computeBoundingSphere(),e.computeBoundingBox(),e}}class oe{constructor(e,a=0,r=0,n=0,o=0,s=0){this.model=e,this.desk=e.desk,this.x=a,this.y=r,this.z=n,this.angle=o,this.level=s,this.c=Math.cos(o),this.s=Math.sin(o)}at(e,a,r,n=0,o=this.level){return new oe(this.model,this.x+this.c*e+this.s*r,this.y+a,this.z-this.s*e+this.c*r,this.angle+n,o)}get close(){return this.at(0,0,0,0,1)}get fine(){return this.at(0,0,0,0,2)}print(e,a=0,r=0){const n=this.model.tiles[e];if(!n)throw Error("Missing street artwork "+e);return it(16777215,.58,.04,a,r,n)}face(e,a,r=1){const n=this.model.layers[this.level+$o(a)],o=n.xyz.length/3,{u0:s,u1:i,v0:c,v1:l}=a.tile||Uo,[d,m,v]=e;ot.set(m[0]-d[0],m[1]-d[1],m[2]-d[2]),Le.set(v[0]-d[0],v[1]-d[1],v[2]-d[2]),ot.cross(Le).normalize();const f=Math.round((ot.x*this.c+ot.z*this.s)*127),u=Math.round(ot.y*127),x=Math.round((ot.z*this.c-ot.x*this.s)*127);Rt.setHex(a.color??a);for(let h=0;h<e.length;h++){const[p,g,y]=e[h],w=255*(typeof r=="number"?r:r[h]);n.xyz.push(this.x+this.c*p+this.s*y,this.y+g,this.z-this.s*p+this.c*y),n.n.push(f,u,x),n.rgb.push(Math.min(255,Rt.r*w+.5),Math.min(255,Rt.g*w+.5),Math.min(255,Rt.b*w+.5)),n.uv.push(h===1||h===2?i:s,h<2?c:l),n.surf.push((a.rough??.72)*255,(a.metal||0)*255,(a.night||0)*63,(a.day||0)*255),h>=2&&n.index.push(o,o+h-1,o+h)}}panel(e,a,r,n,o,s,i=1){const c=e-n/2,l=e+n/2,d=a+o/2,m=a-o/2;this.face([[c,m,r],[l,m,r],[l,d,r],[c,d,r]],s,i)}box(e,a,r,n,o,s,i,c="frbltu"){const l=e-n/2,d=e+n/2,m=a+o/2,v=a-o/2,f=r+s/2,u=r-s/2,x=[l,v,f],h=[d,v,f],p=[d,m,f],g=[l,m,f],y=[l,v,u],w=[d,v,u],b=[d,m,u],A=[l,m,u];c.includes("f")&&this.face([x,h,p,g],i),c.includes("r")&&this.face([h,w,b,p],i),c.includes("b")&&this.face([w,y,A,b],i),c.includes("l")&&this.face([y,x,g,A],i),c.includes("t")&&this.face([g,p,b,A],i),c.includes("u")&&this.face([y,w,h,x],i,.74)}plinth(e,a=.9,r=.44,n=1.3,o=9143932){this.box(0,-n/2,r,e,n,a,o,"frlt")}round(e,a,r,n,o,s,i=10,c=n,l="t"){const d=(f,u)=>Array.from({length:i},(x,h)=>[e+f*Math.sin(h*W/i),u,r+f*Math.cos(h*W/i)]),m=d(n,a-o/2),v=d(c,a+o/2);for(let f=0;f<i;f++){const u=(f+1)%i;this.face([m[f],m[u],v[u],v[f]],s,[.83,.83,1,1])}l.includes("t")&&this.face(v,s),l.includes("b")&&this.face(m.reverse(),s,.75)}beam(e,a,r,n,o=r){const s=new E(a[0]-e[0],a[1]-e[1],a[2]-e[2]).normalize(),i=new E().crossVectors(Math.abs(s.y)>.99?Go:Wo,s).normalize(),c=new E().crossVectors(s,i),l=v=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([f,u])=>new E(...v).addScaledVector(i,r*f*.5).addScaledVector(c,o*u*.5).toArray()),d=l(e),m=l(a);for(let v=0;v<4;v++)this.face([d[v],d[(v+1)%4],m[(v+1)%4],m[v]],n);this.face(d.reverse(),n),this.face(m,n)}}function qo(t,e,a){const r=new He({vertexColors:!0,map:t});return r.onBeforeCompile=n=>{n.uniforms.uStreetNight=e,n.uniforms.uFlow=a,n.vertexShader=n.vertexShader.replace("#include <common>",`#include <common>
attribute vec4 aFinish; varying vec4 vFinish; uniform float uFlow;`).replace("#include <begin_vertex>",`#include <begin_vertex>
        vFinish = aFinish;
        if (aFinish.w > 0.99) {
          float f = 0.5 + 0.5 * cos(aFinish.z * 25.13274 - uFlow);
          vFinish.zw = vec2(0.16, 0.05 + f * f * 0.6);
        }`),n.fragmentShader=n.fragmentShader.replace("#include <common>",`#include <common>
varying vec4 vFinish; uniform float uStreetNight;`).replace("#include <roughnessmap_fragment>","float roughnessFactor = vFinish.x;").replace("#include <metalnessmap_fragment>","float metalnessFactor = vFinish.y;").replace("#include <emissivemap_fragment>","totalEmissiveRadiance += diffuseColor.rgb * (vFinish.w + 4.0 * vFinish.z * uStreetNight);")},r.customProgramCacheKey=()=>"atl-street-finishes",r}class $r{constructor(e,a,r,n=null){this.art=e,this.desk=a,this.offset=r,this.groundAt=n,this.clock={value:0},this.flow={value:0},this.sources=new Map,this.instances=[],this.draws=[]}ground(e,a,r=0,n=0){if(!this.groundAt)return 0;const o=e-this.offset.x,s=a-this.offset.z;if(!n)return this.groundAt(o,s);const i=Math.cos(r)*n/2,c=-Math.sin(r)*n/2;return(this.groundAt(o+i,s+c)+this.groundAt(o-i,s-c))/2}put(e,a,r,n,o,s,i,c=0){const l=this.ground(a,n,o,c);return this.place(e,a,l+r,n,o,s,i),l}place(e,a,r,n,o,s,i=[180,75,32]){if(!this.sources.has(e)){const l={layers:Array.from({length:6},()=>new Ko),desk:this.desk,tiles:this.art.tiles};s(new oe(l)),this.sources.set(e,l.layers.map(d=>d.index.length?d.geometry():null))}const c=new xa().makeRotationY(o).setPosition(a-this.offset.x,r,n-this.offset.z);this.instances.push({name:e,matrix:c,distances:i})}build(){const e=new ya;e.name="Atlanta street details";const a=[qo(this.art.map,this.clock,this.flow),new He({vertexColors:!0,roughness:.31,metalness:.12,transparent:!0,opacity:.23,depthWrite:!1})],r=this.stats={models:this.sources.size,placements:this.instances.length,vertices:0,triangles:0};for(const[n,o]of a.entries()){const s=[],i=new Map;let c=0,l=0;for(const{name:m,matrix:v,distances:f}of this.instances)for(let u=0;u<3;u++){const x=this.sources.get(m)[n*3+u];x&&(i.has(x)||(i.set(x,-1),c+=x.attributes.position.count,l+=x.index.count),s.push({g:x,matrix:v,distance:f[u]}))}if(!s.length)continue;r.vertices+=c,r.triangles+=l/3;const d=new wa(s.length,c,l,o);d.name=n?"Atlanta display glass":"Atlanta street models",d.sortObjects=!!n,d.frustumCulled=!1,d.castShadow=!n&&this.desk,d.receiveShadow=!n,n&&(d.renderOrder=2);for(const m of i.keys())i.set(m,d.addGeometry(m));d.geometry.userData.ownArrays=!0;for(const{g:m,matrix:v,distance:f}of s){const u=d.addInstance(i.get(m)),x=m.boundingSphere.center.clone().applyMatrix4(v);d.setMatrixAt(u,v);const h=f*(this.desk?1:.78)+m.boundingSphere.radius;this.draws.push({batch:d,id:u,x:x.x,y:x.y,z:x.z,far:h*h,active:!0})}e.add(d)}return this.sources.clear(),this.instances.length=0,e}update(e,a=0,r=0){this.clock.value=a,this.flow.value=(this.flow.value+12*r)%W;for(const n of this.draws){const s=(e?(n.x-e.x)**2+(n.z-e.z)**2+(n.y-e.y)**2:0)<n.far*(n.active?1.08:1);s!==n.active&&n.batch.setVisibleAt(n.id,n.active=s)}}}const Z=it(12367014,.86),re=St(3753543,.54),Xe=3879718,Ce=[4682313,5667638,8494412,2641459,8690002],Yo=[16030581,16504239,14113619,16759117];function Qt(t,e,a,r,n=F,o=.5,s=.046){t.box(0,0,0,a,r,.075,n),t.panel(0,0,.041,a-s*2,r-s*2,t.print(e,o,o*.13))}function st(t,e,a,r,n,o,s=!1){const i=t.desk?17:10,c=t.fine;for(let l=0;l<i;l++){const d=l*2.4+o,m=n*(.29+.28*Math.cos(3.31*l+o)),v=Math.sin(d),f=Math.cos(d),u=n*(.1+.045*Math.sin(1.93*l)),x=n*(.78+.23*Math.cos(l*2.8+o))-m*.6,h=(b,A,S)=>[e+m*v*b+u*f*S,a+x*A,r+m*f*b-u*v*S],p=h(.15,-.05,0),g=h(1,.86,0),y=h(.56,1.01,0),w=Ce[(l+Math.floor(o))%Ce.length];for(const b of[-1,1]){const A=h(.62,.75,b),S=b<0?[p,y,A]:[p,A,y],k=b<0?[y,g,A]:[y,A,g];t.face(S,w,[.29,.86,.94]),t.face(k,w,1.12),(t.desk||l%2===0)&&(t.face(S.reverse(),w,.68),t.face(k.reverse(),w,.76))}if(s&&l%3===0){const[b,A,S]=y,k=n*.085,M=Yo[l%4];if(t.round(b,A,S,k*.53,k*1.1,M,5,k),t.desk)for(let z=0;z<5;z++)c.at(b,A+k*.5,S,z*W/5).face([[0,0,0],[-k*.58,k*.55,k],[0,k*.95,1.5*k],[k*.58,k*.55,k]],M)}}}function Kr(t,e=1){if(t.round(0,.065*e,0,.33*e,.13*e,K,10),t.round(0,.395*e,0,.258*e,.56*e,re,10,.406*e),t.round(0,.67*e,0,.429*e,.062*e,F,10),t.round(0,.704*e,0,.389*e,.015*e,Xe,10),t.desk)for(let a=0;a<10;a++)t.fine.at(0,0,0,a*W/10).beam([0,.14*e,.265*e],[0,.661*e,.407*e],.017*e,at);st(t.close,0,.678*e,0,e*1.02,4);for(let a=0;a<4;a++)st(t.close,.24*e*Math.cos(a*1.57),.69*e,.24*e*Math.sin(a*1.57),e*.42,3+a,!0)}function qr(t,e=2.15){t.box(0,.095,0,e-.14,.19,.55,re),t.box(0,.313,0,e,.38,.72,Z),t.box(0,.507,0,e+.036,.07,.758,13747627),t.box(0,.544,0,e-.15,.014,.59,Xe,"t");const a=Math.max(2,Math.floor(e/.43));for(let r=0;r<a;r++){const n=(r-(a-1)/2)*(e-.42)/(a-1);st(t.close,n,.53,-.07,.61+Math.sin(r*4)*.12,r+2,r%2===0),t.desk&&st(t.fine,n-.08,.5,.18,.34,r+7,!0)}for(const r of[-.363,.363])t.close.box(0,.414,r,e,.024,.012,at)}function Yr(t){t.box(0,0,.045,.23,.75,.09,at),t.box(0,.31,.187,.06,.064,.31,F),t.box(0,0,.33,.232,.51,.18,_t);for(const e of[-1,1]){t.box(0,.27*e,.33,.304,.06,.25,K);for(const a of[-1,1])t.close.box(.116*e,0,.33+a*.09,.026,.51,.026,F)}t.fine.round(0,-.344,.33,.016,.096,F,6,.041)}function Zr(t,e){t.box(0,-e*.5,0,.026,e,.026,Oo),t.round(0,-e,0,.1,.16,F,8,.06),t.round(0,-e-.18,0,.3,.25,at,10,.103,"t"),t.round(0,-e-.31,0,.255,.045,_t,10,.28,"b"),t.fine.round(0,-e-.311,0,.308,.024,F,10)}function Zo(t){for(const a of[-1,1]){const r=.746*a;for(const n of[-.187,.187])t.box(r,.217,n,.058,.434,.07,K),t.close.box(r,.025,n,.11,.05,.124,re);t.box(r,.407,0,.085,.072,.591,K),t.beam([r,.38,-.21],[r,.928,-.327],.052,K),t.beam([r,.44,.184],[r,.647,.214],.044,K),t.box(r,.666,-.04,.076,.05,.525,at)}for(let a=0;a<5;a++)t.box(0,.459,.236-a*.118,1.92,.049,.102,a%2?11298881:12088390);for(let a=0;a<4;a++){const r=.531+a*.112,n=-.215-a*.024;if(t.box(0,r,n,1.92,.094,.05,a%2?11695174:11298881),t.desk)for(const o of[-.746,.746])t.fine.box(o,r,n+.026,.019,.019,.008,F)}t.close.box(0,.866,-.252,.24,.056,.016,F)}const X=St(2573886,.55),et=8551021,jt=14206628;function Xo(t){t.box(0,.138,0,2.593,.298,.398,et,"frblt"),t.box(0,.313,0,2.596,.086,.45,Z,"frblt");for(const e of[.478,1.01,1.16])t.box(0,e,0,2.6,.044,.068,X);for(let e=-6;e<=6;e++){const a=e/5;t.box(a,.829,0,.037,.98,.038,K,"frbl"),t.close.round(a,1.312,0,.063,.148,e%3?X:F,4,.009),t.desk&&t.fine.box(a,1.224,0,.068,.068,.066,X)}for(const e of[-1.303,1.303])t.box(e,.793,0,.074,.948,.081,X);for(let e=0;e<6;e++){const a=-1.09+.43*e;st(t.close,a,.014,.401,.604+.18*Math.sin(e*3.562),e,!0)}}function Qo(t){t.box(0,.17,0,.884,.421,.884,et),t.box(0,.394,0,.804,.11,.804,jt),t.box(0,.927,0,.69,1.042,.69,Z);for(const e of[.692,.963,1.245])t.close.box(0,e,0,.701,.017,.701,et);t.box(0,1.455,0,.783,.127,.783,et),t.box(0,1.544,0,.912,.119,.912,jt),t.round(0,1.716,0,.32,.271,X,8,.165),t.round(0,1.887,0,.242,.108,F,8),t.round(0,2.363,0,.201,.861,Ze(16768938,1.27,.27),8,.326);for(let e=0;e<8;e++)t.close.at(0,0,0,W*e/8).beam([0,1.91,.203],[0,2.787,.333],.035,K);t.round(0,2.719,0,.337,.039,at,8),t.round(0,2.816,0,.397,.069,K,8,.392,"tb"),t.round(0,3.018,0,.39,.339,X,8,.08),t.round(0,3.223,0,.076,.134,F,8,.035)}function Jo(t){t.box(0,.146,0,5.344,.349,.749,et),t.box(0,1.02,0,5.15,1.463,.562,Z),t.box(0,1.794,0,5.329,.139,.703,jt),t.box(0,1.911,0,5.214,.094,.587,X);for(const e of[0,Math.PI]){const a=t.at(0,0,0,e);Qt(a.at(0,1.079,.316),"park",4.81,1.183,F,.873,.048);for(const r of[-2.313,2.313])for(const n of[.592,1.564])a.fine.box(r,n,.369,.033,.033,.028,F)}t.box(0,.124,.641,5.36,.241,.618,4206370);for(let e=-5;e<=5;e++){const a=.48*e;t.box(a,.148,.945,.469,.306,.162,e%2?10720639:Z),st(t.close,a,.225,.631,e%2?.392:.291,e+10,!0)}}function tr(t){for(const e of[-1,1])t.box(e*1.155,1.25,0,.123,2.552,.151,X),t.box(e*1.155,.172,0,.274,.375,.274,et),t.round(e*1.155,2.579,0,.108,.154,F,6,.047);t.box(0,1.563,0,2.344,1.538,.127,K);for(const e of[0,Math.PI]){const a=t.at(0,1.563,.081*Math.cos(e),e);Qt(a.at(-.533,0,0),"concert",1.042,1.416,at,.644),Qt(a.at(.533,0,0),"map",1.042,1.416,at,.483)}t.box(0,2.382,0,2.719,.167,.65,X),t.close.box(0,2.395,0,2.76,.038,.67,F),t.box(0,2.286,0,2.118,.034,.349,_t)}function er(t){t.box(0,-.062,.869,6.3,.198,8.381,10325624),t.box(0,.092,4.537,6.31,.148,1.387,et),t.box(0,.136,4.995,6.31,.085,.691,Z);const e=[13220774,12891294,13746861,11970964];for(let a=0;a<11;a++){const r=4.31-.686*a,n=a===0,o=n?.177:.053;for(let s=-4;s<=4;s++){const i=s*.7,c=Math.abs(s)===4?11563092:e[(s*67+a*37+s*a*13+5e3)%4],l=a<2?.177:.053,d=n?o:.053;t.close.face([[i-.343,l,r+.337],[i+.343,l,r+.337],[i+.343,d,r-.337],[i-.343,d,r-.337]],c)}}for(const a of[-3.18,3.18])t.box(a,.034,-.289,.128,.136,5.991,Z);for(const a of[-3.52,3.52]){t.box(a,.101,-.267,.625,.209,5.724,6179890);for(const r of[-.33,.33])t.box(a+r,.134,-.267,.097,.277,5.869,Z);for(const r of[-3.19,2.63])t.box(a,.123,r,.752,.275,.084,Z);for(let r=0;r<12;r++)st(t.close,a,.188,-2.91+r*.479,.575+.118*Math.sin(r*1.41),r,r%3!==2)}for(const a of[2.218,2.416])for(let r=0;r<28;r++){const n=t.close.at(0,.062,0,W*r/28),o=Math.tan(Math.PI/28)*.973,s=a-.181;n.face([[-o*a,0,a],[o*a,0,a],[o*s,0,s],[-o*s,0,s]],r%2?et:jt)}}const xt=13286563,yt=9602158,G=St(4814186,.51),ar=it(4487806,.15,.21,.51),Et=(t,e=9880526)=>it(e,.16,.19,t*4,1);function qt(t,e,a){const r=(o,s)=>Array.from({length:e},(i,c)=>[o*Math.sin(c*W/e),s,o*Math.cos(c*W/e)]);let n;for(const[o,s,i]of a){const c=r(o,s);if(n)for(let l=0;l<e;l++){const d=(l+1)%e;t.face([n[l],n[d],c[d],c[l]],i,[.79,.79,1,1])}n=c}t.face(n,ar)}function Yt(t,e,a,r,n,o){const s=c=>[0,e[1]+c*(a[1]-e[1])+4*r*c*(1-c),e[0]+c*(a[0]-e[0])],i=t.desk?12:8;for(let c=0;c<i;c++){const l=s(c/i),d=s((c+1)/i),m=n*(1-c/(i*2)),v=Et(o+c*.68/i),f=Math.hypot(d[1]-l[1],d[2]-l[2]),u=(d[2]-l[2])*m/f,x=(l[1]-d[1])*m/f,h=[[[-m,l[1],l[2]],[m,l[1],l[2]],[m,d[1],d[2]],[-m,d[1],d[2]]],[[0,l[1]+u,l[2]+x],[0,l[1]-u,l[2]-x],[0,d[1]-u,d[2]-x],[0,d[1]+u,d[2]+x]]];for(const p of h)t.face(p,v),t.face(p.reverse(),v)}}function or(t){qt(t,32,[[2,-.06],[2,.153,yt],[1.882,.207,xt],[1.81,.216,yt],[1.81,.441,xt],[1.896,.474,yt],[1.896,.56,xt],[1.61,.565,xt],[1.571,.503,yt],[1.571,.427,G]]),qt(t,16,[[.62,.419],[.575,.68,yt],[.455,.754,xt],[.46,.834,F],[.341,.871,G],[.26,1.333,G],[.375,1.414,F],[.77,1.576,G],[.856,1.746,G],[.901,1.765,F],[.899,1.829,F],[.828,1.831,G]]),qt(t,12,[[.235,1.817],[.179,2.083,G],[.097,2.225,F],[.136,2.297,G],[.44,2.409,G],[.5,2.507,F],[.51,2.548,F],[.46,2.56,G]]);for(let e=0;e<8;e++){const a=t.close.at(0,0,0,W*e/8);a.round(0,.448,1.273,.077,.044,_t,8);for(let r=0;r<4;r++){const n=a.fine.at(0,.454,1.301,r*1.571+e*1.618);n.face([[-.062,0,.013],[.063,0,.013],[0,.08+r*.024,.136]],Et(r/7,11195346)),n.round(0,.115+r*.02,.13,.014,.032,Et(r/7,11523298),4)}if(a.box(0,1.806,.894,.102,.072,.17,F),Yt(a,[.964,1.832],[1.279,.433],.306,.037,e*.037),Yt(a,[.49,2.543],[.737,1.83],.146,.026,e*.038),e%2&&Yt(a,[.061,2.541],[.332,2.566],.64,.029,e*.033),t.desk)for(let r=0;r<3;r++){const n=.06+r*.078,o=a.fine.at(0,.439,1.293);for(let s=0;s<9;s++){const i=o.at(0,0,0,W*s/9),c=n*Math.tan(Math.PI/9);i.face([[-c,0,n],[c,0,n],[c,0,n-.014],[-c,0,n-.014]],Et((e+r)/11,9160901))}}}}const ne=-Math.PI/2-Math.atan2(13.5,29.8),ut=Math.cos(ne),ht=Math.sin(ne),bt=(t,e)=>[197.4+ut*t-ht*e,454.7-ht*t-ut*e];function Xr(t,e,a){if(t<195||t>208||e<459||e>472)return!1;const r=ut*(t-197.4)-ht*(e-454.7),n=-ht*(t-197.4)-ut*(e-454.7);return r>6.45-a&&r<12.57+a&&n>5.8-a&&n<15+a}const rr=()=>({p:[[-6.5,5],[27.5,5],[27.5,23],[-6.5,23]].map(([t,e])=>bt(t,e)),blend:9});function Qr(t,{offset:e,colliders:a,world:r},n){const o=(v,f)=>t.ground(v,f),s=(v,f,u,x,h=0,p=0)=>{const[g,y]=bt(f,u);t.put(v,g,h,y,ne+p,x,[188,89,34])},i=(v,f,u,x,h)=>{const p=Math.max(1,Math.ceil(u/.77));for(let g=0;g<p;g++){const[y,w]=bt(v+u*((g+.5)/p-.5),f),b=(Math.abs(ut)*u/p+Math.abs(ht)*x)*.5,A=(Math.abs(ht)*u/p+Math.abs(ut)*x)*.5,S=o(y,w);a.add(y-e.x-b,S-.2,y-e.x+b,S+h,w-e.z-A,w-e.z+A,3)}};s("paving",9.45,14.13,er),s("fountain",9.45,14.13,or,.06);const[d,m]=bt(9.45,14.13);for(const[v,f,u]of[[1.38,1.38,.61],[1.902,.655,.61],[.655,1.902,.61],[.462,.462,2.55]])a.add(d-e.x-v,o(d,m)-.2,d-e.x+v,o(d,m)+u,m-e.z-f,m-e.z+f,3);for(const v of[-4.62,-2.02,16.35,18.95,21.55,24.15])s("rail",v,10.81,Xo),i(v,10.81,2.6,.37,1.221);for(const v of[-.28,5.89,13.13,25.78]){s("gate-lamp",v,10.805,Qo),i(v,10.805,.862,.847,2.104);const[f,u]=bt(v,10.336);r.clustered?n.push({x:f-e.x,z:u-e.z,y:o(f,u)+2.575,range:6,power:17}):(v===5.89||v===13.13)&&r.props.lampHeads.push([f-e.x,o(f,u)+2.52,u-e.z,13/260])}s("park-name",2.817,10.821,Jo),i(2.817,10.64,5.32,1.053,1.947),s("notice",14.76,11.441,tr,0,-.401),i(14.76,11.441,2.218,.758,2.511);for(const v of[17.05,21.05])s("bench",v,12.233,Zo,0,Math.PI),i(v,12.233,1.856,.521,.879);r.clustered&&n.push({x:d-e.x,z:m-e.z,y:o(d,m)+2.58,range:5.4,power:16})}const nr={BASE_URL:"/web-engine/",DEV:!1,MODE:"production",PROD:!0,SSR:!1},Y=`${nr&&"/web-engine/"||"/"}atlanta/`,sr=17.55,ir=()=>!0,lr={freeway:"concrete",concrete:"cast",cut:{at:[1155.5,650]},rail:!0,wear:!0,markings:"atlanta"},cr={oldProb:()=>.3,victorianProb:t=>t>950?.4:.02,storeProb:{prewar:.8,other:.5,curtain:.4}},_=t=>`${Math.round(t[0])},${Math.round(t[1])}`,Dt=(t,e)=>{const a=Math.hypot(e[0]-t[0],e[1]-t[1])||1;return[(e[0]-t[0])/a,(e[1]-t[1])/a,a]};function fr(t){const e=t.roads,a=e.filter(f=>f.c==="motorway"&&f.o&&!f.b),r=new Set(e.map(f=>_(f.p[0]))),n=new Set(e.map(f=>_(f.p[f.p.length-1])));let o=0;for(const f of a){const u=f.p[f.p.length-1],x=Dt(f.p[f.p.length-2],u);if(r.has(_(u)))continue;let h=null,p=200;for(const g of a){const y=g.p[0],w=Dt(u,y),b=Dt(y,g.p[1]);n.has(_(y))||w[2]>=p||x[0]*w[0]+x[1]*w[1]<.9||b[0]*w[0]+b[1]*w[1]<.9||(h=y,p=w[2])}h&&(e.push({p:[[...u],[...h]],c:"motorway",n:f.n,o:1,l:f.l}),n.add(_(h)),r.add(_(u)),o++)}const s=[];for(const f of e)if(/^(motorway|trunk)/.test(f.c)&&!f.b){const u=pe(f).hw+7;for(let x=0;x<f.p.length-1;x++)s.push([f.p[x],f.p[x+1],u])}const i=(f,u)=>s.every(([x,h,p])=>{const g=h[0]-x[0],y=h[1]-x[1],w=Math.max(0,Math.min(1,((f-x[0])*g+(u-x[1])*y)/(g*g+y*y||1)));return Math.hypot(f-x[0]-g*w,u-x[1]-y*w)>p});let c=977;const l=()=>(c=c*16807%2147483647,c/2147483647),d=new Map;for(const f of e)for(const u of f.p)d.set(_(u),(d.get(_(u))||0)+1);const m=t.trees||(t.trees=[]),v=m.length;for(const f of e){if(f.b||!f.p||f.p.length<2)continue;const u=pe(f),x=f.c==="motorway";if(!x&&(u.minor||u.sidewalk<2.5))continue;const h=x?13:9;for(let p=0;p<f.p.length-1;p++){const g=f.p[p],y=f.p[p+1],[w,b,A]=Dt(g,y),S=(d.get(_(g))||0)>1?12:0,k=(d.get(_(y))||0)>1?12:0;for(let M=S+l()*h;M<A-k;M+=h*(.8+.4*l()))for(const z of[-1,1]){const P=x?u.hw+7+l()*9:u.hw+1,R=+(g[0]+w*M-b*P*z).toFixed(1),T=+(g[1]+b*M+w*P*z).toFixed(1);x?(!f.o||z>0)&&i(R,T)&&m.push([R,T,"wood"]):m.push([R,T])}}}{for(const g of e)g.b&&g.c==="motorway"&&["1077,313","1122,341"].includes(_(g.p[0]))&&(g.keepDeck=!0);const f=e.find(g=>g.c==="motorway"&&_(g.p[0])==="1117,305"),u=f?.p.findIndex(([g,y])=>y<235);if(u>0&&u<f.p.length-1){const g=f.x||[],y=f.p[u-1],w=f.p[u];f.p[u]=[(y[0]+w[0])/2,(y[1]+w[1])/2],e.push({...f,sharedRamp:!0,p:[[...f.p[u]],...f.p.slice(u+1)],x:g.filter(b=>b>=u).map(b=>b-u)}),f.p=f.p.slice(0,u+1),f.x=g.filter(b=>b<=u)}const x=t.buildings?.find(g=>g.n==="Atlanta Streetcar Maintenance Facility");if(x?.p.length===4&&_(x.p[0])==="1103,590")for(const[g,y]of[[0,1],[3,2]]){const w=x.p[g],b=x.p[y];x.p[g]=[w[0]+(b[0]-w[0])/4,w[1]+(b[1]-w[1])/4]}const h=new Map([["1077,313",22.5],["1082,349",22.5],["1096,455",23.8],["1099,550",20.8],["1118,713",23.8],["1122,694",23.8]]);for(const g of e){if(g.c!=="motorway"||g.n!=="Downtown Connector")continue;const y=h.get(_(g.p[0]));y&&(g.w=y)}const p=e.find(g=>g.c==="motorway_link"&&_(g.p[0])==="1134,548");p&&(p.destination="Fort Street Northeast")}return console.info(`[atlanta] map: ${o} Connector gaps joined, ${m.length-v} tree points added`),(t.pads||=[]).push(rr()),t}const dr=ka.map(t=>{const e=t.el>=3&&t.el<=18;return{...t,cover:t.cover+(t.el<0?.075:.15),cirrus:t.cirrus*.6,cop:Math.min(1,t.cop*1.18),haze:t.haze*(e?2.93:1.68),mist:t.mist*(e?2.23:t.el<0?1.45:3.57),mie:t.mie*(e?1.32:1),turb:t.turb*(e?1.2:1),hemi:t.hemi*(t.el<0?1.12:1.5),env:t.env*(t.el<0?1:1.12)}});async function ur({camera:t,S:e,desk:a,lights:r,flag:n=()=>!1,params:o=new URLSearchParams}){const s=new Image;s.src=`${Y}trees/leaf-cards.webp`;const[,i]=await Promise.all([s.decode(),a&&!n("nodesign")?fetch(`${Y}map/designs.json`).then(l=>l.json()):null]),c=n("nodetails")?null:(await Ve(async()=>{const{streetDetails:l}=await import("./index-BjkIJ4ze.js");return{streetDetails:l}},__vite__mapDeps([0,1,2,3,4]))).streetDetails({desk:a,flag:n,lights:r});return{...c&&{plugins:[c],props:{reserve:c.reserve,looseCell:180}},vegetation:{species:"southeast",leaves:s,hero:e.atl.treeHero,max:e.atl.trees,undergrowth:a,leafTint:{willowOak:[.33,.41,.21,.48],waterOak:[.26,.37,.17,.55],magnolia:[.23,.32,.17,.6],loblolly:[.21,.32,.21,.59],crapeMyrtle:[.35,.4,.2,.37],dogwood:[.37,.46,.23,.38]},...!n("notreecull")&&{view:t},...!n("nolandmarks")&&{keep:(l,d)=>l<256||l>263||d<115||d>144}},atmosphere:{camera:t,shadows:e.shadows,looks:dr,cloudStyle:"cumulus",cloudMap:a?{}:{width:2048,height:384,steps:48,lights:4},lowSunEnv:{intensity:1.46,warm:.42,below:18},twilightKey:{soft:.7},maxCasterHeight:e.atl.casterHeight},spawn:{at:o.get("start")==="connector"?{x:942.1,z:18.15,heading:-2.5297}:{x:266.4,z:118.01,heading:3.1253}},buildings:{style:{...cr,designs:i,kitMix:eo,...c&&{storeDressing:c.storeDressing,dressedDeck:c.dressedDeck}}},terrain:n("noterrain")?!1:{paged:!0,lod:e.atl.ground},terrainUrl:`${Y}map/terrain.bin.gz`,pbrSize:e.atl.pbrSize,roads:{...lr,relief:!n("norelief"),viaduct:!0},roadside:{dressed:!0,interstate:!n("nobeds")},verge:!0,ground:{walk:"atlanta",lawn:!0,lots:!0,worn:!n("noworn"),litter:!n("nolitter")},streaming:{far:!0},...n("light")?{lightVolume:{regions:[`${Y}light/peachtree`,`${Y}light/connector`],tier:a?"desktop":"mobile"}}:{}}}const hr=Sa.map(t=>t.el>=0&&t.el<=25?{...t,wb:[t.wb[0]*1.01,t.wb[1],t.wb[2]],aeS:.66,aeMax:3,con:.17,sat:t.sat*.93,exp:t.exp*.98,vig:.27,aeK:t.aeK*.9,ao:.93,sh:[-.001,.003,.006],hi:[.028,.014,-.004],bT:t.bT*.92,bS:t.bS*.79}:t.el<0?{...t,wb:[1,1,1.02],sat:1.03,con:.16,bS:t.bS*.9,exp:t.exp*1.06,sh:[-.001,.003,.009],hi:[.018,.005,-.009]}:{...t,con:.218,sat:t.sat*.87,exp:t.exp*.88,ao:.9}),pr=()=>({grade:hr,ao:{radius:1.49,thickness:1.25,samples:8,maxPixels:51e4},look:{aoLit:.94}});function mr(t){const{world:e,S:a,postfx:r,metro:n}=t;e.atmo.setClouds({base:1280,deep:980,tile:11800});const o=(p,g)=>/^veg-/.test(g.name);Ma(e.group,{wrap:.29,translucency:.48,rim:.46,ambient:.19,tint:[1,.84,.53]},o);const s=new Set;e.group.traverse(p=>{if(!p.isMesh||!o(p.material,p)||!p.material.color||s.has(p.material))return;s.add(p.material),p.material.color.setRGB(.61,.54,.46);const g=p.material,y=g.onBeforeCompile,w=g.customProgramCacheKey.bind(g);g.onBeforeCompile=function(b,A){y.call(this,b,A),b.fragmentShader=b.fragmentShader.replace("diffuseColor *= texture2D( map, vMapUv );",`
        vec4 leaf=texture2D(map,vMapUv,-.72);
        vec3 bright=texture2D(map,vMapUv,1.35).rgb;
        vec3 detail=leaf.rgb+(leaf.rgb-bright)*.43;
        diffuseColor*=vec4(max(leaf.rgb*.46,detail),leaf.a);
      `)},g.customProgramCacheKey=()=>w()+"|atl-leaves",g.needsUpdate=!0}),a.atl.treeShadows||e.group.traverse(p=>{/^veg-/.test(p.name)&&(p.castShadow=!1)});const i=e.mat.ground,c=i.onBeforeCompile;i.onBeforeCompile=(p,g)=>{c.call(i,p,g),p.uniforms.uAtlPark={value:new _e(11391-e.offset.x,-2622-e.offset.z)},p.fragmentShader=p.fragmentShader.replace("#include <common>",`#include <common>
uniform vec2 uAtlPark;`).replace("diffuseColor.rgb = mix(nat, built, urban);",`
         float forest = 1.-smoothstep(615.,780.,length(p-uAtlPark));
         vec3 base=mix(vec3(.72,1.,.5),vec3(.5,.94,.57),forest);
         diffuseColor.rgb = mix(nat * base, built, urban);`).replace("gr = gLawn(gr, p, 0.0);",`
         // Swaths of clover and straw crossing the fine photo grain.
         // Hold the texture to the ground under the sparse grass cards.
         vec2 turf=mat2(.82,.57,-.57,.82)*p;
         float mown=lwNoise(turf*.13);
         vec3 other=texture2D(uVGrass,turf*(.623/uVSize.x)+.42).rgb;
         gr = gLawn(mix(gr,other,.18+.53*mown),p,1.);
         float mixed=lwNoise(turf*.72)*.34+lwNoise(turf/17.)*.38+.28*mown;
         gr *= mix(vec3(.73,.84,.82),vec3(1.08,1.01,.76),mixed);
         rg = mix(rg,gr*vec3(.85,.97,.80),.34+.32*forest);
         gr *= 1.-.23*forest;`)};const l=i.customProgramCacheKey;i.customProgramCacheKey=()=>`${l.call(i)}-atl-green`,i.needsUpdate=!0,e.mat.facadeSet&&za(e.mat.facadeSet,{dimRooms:.3,shades:.45,grime:1,variety:1,cast:1}),n?.residenceFinishes(e.mat.facadeSet),Vo(e.mat.facadeSet),n?.compactPlots(e);const d=jo(t),m=Do(t,d),v=no(t,m.uniforms.uAtlRain),f=mo(t,m,v.tracks),u=e.stats||{};let x=-1;function h(){if(!t.player?.root.visible&&(v.drops.count||v.tracks.active)&&v.reset(),d.update(),f.update(t.player),m.update(t.player),r?.uniforms?.uCA){const A=Math.max(0,Math.min(1,(e.atmo.sunDir.y+.014)*16)),S=A*A*(3-2*A);r.uniforms.uCA.value=.006*(1-S),r.taaPass&&(r.taaPass.sharpen=S*.31)}const p=r?.motionBlurPass;if(p?.enabled&&a.postfx.motionBlur?.strength){const A=Math.min(1,Math.max(0,(t.player.vc.speed-22)/10));p.strength=a.postfx.motionBlur.strength*(.07+.93*A*A*(3-2*A))}if(!r?.volumetric||!a.postfx.volumetric)return;const g=Math.max(0,Math.min(1,(.42-e.atmo.sunDir.y)/.33)),y=g*g*(3-2*g);if(Math.abs(x-y)<.002)return;x=y;const{g:w,density:b}=a.postfx.volumetric;r.set("volumetric.g",.55+(w-.55)*y),r.set("volumetric.density",1+(b-1)*y)}return{beforeRender:h,update:p=>v.update(p,t.player),surface:f,reflection:m,skyLight:d,spray:v,info:()=>`${u.trees??"?"} trees`}}function vr(t){const{world:e}=t,a=e.offset,r=(n,o,s,i,c,l)=>d=>{const m=e.getGroundHeight(n-a.x,o-a.z);d.position.set(n-a.x,m+s,o-a.z),d.up.set(0,1,0),d.lookAt(i-a.x,m+l,c-a.z),d.fov=62,d.updateProjectionMatrix(),t.hideCar()};return{poses:{downtown:r(273,-110,1.7,266,300,48),merge:r(1117,199,2.6,990,-20,4),skyline:r(965,-58,2.4,760,-185,30)},after(){t.hud.update(0,t),t.loose&&t.loose.render()}}}const At="#ffb35c",gr=`
.at-street{padding:8px 12px 7px}
.at-street .name{font-size:15px;font-weight:650;letter-spacing:.018em;color:#fff;white-space:nowrap}
.at-street .cross{margin-top:3px;font-size:11px;letter-spacing:.14em;color:#dde3e5;text-transform:uppercase;white-space:nowrap}
.at-street .row{display:flex;align-items:center;gap:8px;margin-top:5px;font-size:11px;letter-spacing:.16em;color:var(--ui-dim)}
.at-compass{display:inline-flex;width:20px;height:20px;border-radius:50%;border:1px solid rgba(255,255,255,.25);position:relative}
.at-compass i{position:absolute;left:50%;top:2px;width:2px;height:7px;margin-left:-1px;background:${At};border-radius:1px;transform-origin:50% 8px}
.at-credit{position:fixed;left:50%;bottom:max(5px,env(safe-area-inset-bottom));transform:translateX(-50%);font-size:10px;letter-spacing:.05em;color:#ffffffc9;text-shadow:0 1px 3px #000;pointer-events:none;white-space:nowrap}
/* A dial in the free corner of the desktop view. A touch device gets
   the same speed and gear in one line between the pedals and steering. */
.ui-panel.at-speed{box-sizing:border-box;color:#fff;isolation:isolate;text-shadow:0 2px 6px #000b;
   font-variant-numeric:tabular-nums;line-height:1}
.at-speed::before{content:"";position:absolute;inset:-60%;z-index:-1;
  background:radial-gradient(ellipse,#040b13c9,#08101965 48%,transparent 69%)}
body:not(.at-touch) .at-speed{width:224px;height:201px;padding:0}
body:not(.at-touch) .at-speed::before{inset:-28px -30px -56px;
  background:radial-gradient(circle,#070f18e6,#050e18b5 43%,#050e1859 54%,transparent 69%)}
body:not(.at-touch) .at-speed .ui-readout{position:absolute;top:83px;left:0;width:100%;text-align:center}
.at-speed .ui-rv{font-size:66px;font-weight:480;line-height:1;letter-spacing:-.058em}
.at-speed .at-tach{position:absolute;left:0;top:0;font:600 12px -apple-system,Arial,sans-serif;
   filter:drop-shadow(0 1px 2px #0007)}
.at-tach text{fill:#f4f6fa;font-variant-numeric:tabular-nums}
.at-tach text.at-tach-unit{font-size:10.5px;letter-spacing:.13em;fill:#ced6da}
.at-ratio .gear{color:${At};font-size:16px;font-weight:660;min-width:35px;text-align:center;
   line-height:23px;border:1px solid #ffbd7199;border-radius:6px;background:#24140896}
.at-ratio small{font-size:12px;line-height:16px;letter-spacing:.15em;text-transform:uppercase;font-weight:620}
body:not(.at-touch) .at-ratio{position:absolute;inset:0;display:flex;align-items:center;flex-direction:column;
  justify-content:space-between;padding:55px 0 36px}
body:not(.at-touch) .ui-panel.at-street{background:linear-gradient(120deg,#08131bd9,#08141b8c);
  border-color:#fff2;border-radius:11px;padding:12px 17px 13px 47px;min-width:119px;box-shadow:0 4px 18px #0002}
body:not(.at-touch) .at-street .name{font-size:18px;letter-spacing:.005em}
body:not(.at-touch) .at-street .row{position:absolute;left:11px;top:50%;margin:0;transform:translateY(-50%);display:grid;gap:3px;justify-items:center;font-size:10px;color:#fff}
body:not(.at-touch) .at-compass{height:23px;width:23px;border-color:#fff6}
body:not(.at-touch) .at-compass i{width:5px;height:11px;top:2px;left:9px;margin:0;transform-origin:50% 9.5px;
 background:${At};clip-path:polygon(50% 0,100% 100%,50% 76%,0 100%)}
body:not(.at-touch) .at-speed.at-shift .gear{border-color:#ff773d;color:#fff;background:#b32d12c2}
body:not(.at-touch) .cm-wrap canvas{filter:drop-shadow(0 4px 13px #0007)}
/* Arrival titles stay legible against the sun. On phones use the gap below the compass and
   inside the minimap edge. Keep the title width constant while it fades in and out. */
.ui-flash.at-arrival{width:max-content;max-width:80vw;box-sizing:border-box;text-align:center;text-wrap:balance;
  background:rgba(10,21,29,.76);border-radius:6px;padding:9px 18px 7px;font-size:clamp(16px,1.6vw,23px);
  line-height:1.25;font-weight:500;letter-spacing:.16em;color:#fff;text-shadow:0 1px 3px #08121a}
.ui-flash.at-arrival.show{animation-name:atArrival}
.ui-flash.at-arrival::after{margin-top:5px;width:46px}
@keyframes atArrival{0%,100%{opacity:0}12%,75%{opacity:1}}
/* Keep MAP beside the minimap. A long cross street can occupy the rest of the top edge up to Pause. */
body.at-touch{--at-map-factor:1;
  --at-map-left:calc(max(var(--ui-gutter),env(safe-area-inset-left,0px)) + var(--at-map-width) * var(--at-map-factor) + 12px);
  --at-street-right:calc(max(14px,env(safe-area-inset-right,0px)) + 72px)}
body.at-touch .cmap-btn{left:var(--at-map-left)}
body.at-touch .ui-flash.at-arrival{top:max(124px,26dvh);max-width:calc(100vw - 2 * var(--at-map-left));
  padding:6px 12px 4px;font-size:clamp(12px,1.95vw,18px);letter-spacing:.11em;white-space:normal}
body.at-touch .at-street{left:auto;right:var(--at-street-right);transform-origin:100% 0;transform:scale(calc(var(--ui-scale) * 1.25));
  max-width:calc((100vw - var(--at-map-left) - 44px - 12px - var(--at-street-right)) / (var(--ui-scale) * 1.25))}
body.at-touch .at-street :is(.name,.cross){white-space:normal;text-wrap:balance;overflow-wrap:anywhere}
@media(max-width:740px){body.at-touch .at-street .cross{letter-spacing:.06em}}
/* Short screens: leave space for the steering pad and use the compass in the map.
   RST ends 145px from the top and GAS starts 156px from the bottom. Keep a 34px gap. */
@media(max-height:356px){
  body.at-touch{--at-map-factor:.75}
  body.at-touch .cm-wrap{transform:scale(calc(var(--ui-scale) * var(--at-map-factor)))}
  body.at-touch .city-clock{font-size:14px}
  body.at-touch .at-street{padding:5px 9px}
  body.at-touch .at-street .row{display:none}
  body.at-touch .ui-flash.at-arrival{top:94px}
  body.at-touch .at-gas{translate:0 clamp(0px,calc(335px + env(safe-area-inset-top,0px) + env(safe-area-inset-bottom,0px) - 100dvh),56px)}
}
@media(max-height:312px){body.at-touch{--at-map-factor:.63}body.at-touch .city-clock{font-size:15px}}
body.at-touch .at-speed{right:auto;left:50%;transform-origin:50% 100%;transform:translateX(-50%) scale(var(--ui-scale));
  display:flex;justify-content:center;gap:9px;min-width:0;padding:0}
body.at-touch .at-speed .ui-rv{font-size:30px;letter-spacing:-.025em}
body.at-touch .at-ratio{display:flex;align-items:center;gap:12px;align-self:center}
body.at-touch .at-ratio .gear{font-size:15px;line-height:20px;min-width:30px;order:2}
body.at-touch .at-ratio small{font-size:13px}
body.at-touch .at-credit{display:none}
`,xr=["N","NE","E","SE","S","SW","W","NW"],Pe=t=>(t||"").replace(/ (Northeast|Northwest|Southeast|Southwest)$/,"");function yr(t){const{svgEl:o,polar:s,arcPath:i}=Oe,c=t.add(new _a({width:224,height:201,cx:112,cy:111,radius:92,ticks:40,majorEvery:5,sweep:246,thickness:3.5,glow:"none",tickColor:"#f3f5f7cc",trackColor:"#edf3ff44",color:"#f3f6f4",className:"at-tach"})),l=c.svg;l.setAttribute("aria-hidden","true");for(let u=0;u<=8;u++){const[x,h]=s(112,111,78,-123+246*u/8);o("text",{x,y:h+4,"text-anchor":"middle"},l).textContent=String(u)}o("text",{x:112,y:190,"text-anchor":"middle",class:"at-tach-unit"},l).textContent="RPM × 1,000";const d=o("path",{fill:"none",stroke:"#ff5d34","stroke-width":4},l),m=o("path",{d:"M108 2H116L112 27Z",fill:At},l);let v=0,f=-1;return u=>{v!==u.o.redline&&(v=u.o.redline,d.setAttribute("d",i(112,111,96,-123+246*v/8e3,123)));const x=Math.max(0,Math.min(8e3,Math.round(u.rpm/10)*10));x!==f&&(f=x,c.setValue(x/8e3),m.setAttribute("transform","rotate("+(-123+246*x/8e3)+" 112 111)"),t.el.classList.toggle("at-shift",x>.934*v))}}const wr=()=>Da({accent:At,ok:"#9be07b",warn:"#ffb057"});class br{constructor(e){const{world:a,input:r,flag:n,metro:o}=e,s=!!(r.touch&&r.touch.visible),{el:i}=Oe;ee("atlanta-hud",gr),document.body.classList.toggle("at-touch",s);const c=this.layer=new La({parent:document.body}),l=new me({parent:c,corner:"tl",className:"at-street"});this.name=i("div","name",l.el,"Fort Street"),this.cross=i("div","cross",l.el,"Downtown Atlanta");const d=i("div","row",l.el);this.needle=i("i","",i("span","at-compass",d)),this.dir=i("span","",d,"N"),n("profile")&&(this.fps=i("span","ui-num",d,""));const m=s?150:200,v=o?{paper:"#0c1b22",water:"#0c1b22",land:"#17313b",buildings:"#304852",outline:"#2b4a50",route:"#5ce0cc",parks:"#1f493c",roads:{motorway:"#ebb268",primary:"#c4d5d6"}}:void 0,f=o?a.getMinimapData({buildingRecords:!0}):void 0;this.minimap=Ca({layer:c,world:a,data:o?.recovery?o.recovery.minimap(f):f,palette:v,corner:s?"tl":"bl",size:m}),o&&(this.travel=o.travelControls(e,this.minimap)),s&&(c.onScale(h=>document.body.style.setProperty("--at-map-width",m*h+"px")),r.touch.get("gas")?.el.classList.add("at-gas"));const u=new me({parent:c,corner:"br",className:"at-speed",glass:!1});this.speed=u.add(new Pa({value:"0"}));const x=i("div","at-ratio",u.el);this.gear=i("span","gear ui-num",x,"D1"),i("small","",x,"km/h"),this.revs=s?null:yr(u),i("div","at-credit",c.el,"Map © OpenStreetMap contributors"),this.flash=new Ra({parent:c,className:"at-arrival"}),this._t=1,this._street=null,this._cross=null}update(e,{player:a,street:[r,n],engine:o}){const s=a.vc,i=Math.abs(s.forwardSpeed)*3.6,c=(-s.heading*180/Math.PI+360)%360;this.needle.style.transform=`rotate(${-c}deg)`,this.minimap.update(e,s.position.x,s.position.z,c,i),this.speed.set(String(Math.round(i)));const l=a.gearbox,d=l.gear<0?"R":"D"+l.gear;if(this.gear.textContent!==d&&(this.gear.textContent=d),this.revs?.(l),(this._t+=e)<.25)return;this._t=0,this.dir.textContent=xr[Math.round(c/45)%8];const m=Pe(r)||(this.travel?"Atlanta":"Downtown"),v=Pe(n),f=this.travel?.update()||(v&&v!==m?`Near ${v}`:this.travel?.region(m)||"Downtown Atlanta");r!==this._street&&(this._street=r,this.name.textContent=m),f!==this._cross&&(this._cross=f,this.cross.textContent=f),this.fps&&(this.fps.textContent=`${Math.round(o.profiler.frame.fps)} fps`)}}const Qe=`
.ui-loading.at-loading{--gold:#ffb366;--ui-accent:var(--gold);
  --inset:max(5.7vw,calc(18px + env(safe-area-inset-left,0px)));
  align-items:flex-start;color:#fffcf6;padding:0 var(--inset);font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;
  background:linear-gradient(90deg,#061017f7,#051019b8 24%,transparent 66%),
    linear-gradient(0deg,#030a11e8,transparent 19%),var(--sky) 60% center/cover no-repeat #071019}
.at-loading .at-skyline{color:var(--gold);height:clamp(22px,3.15vw,52px)}
.at-loading .bar.comp{height:3px;width:clamp(230px,28vw,490px);max-width:100%;background:#ffffff42;margin-top:clamp(16px,3.9vh,54px)}
.at-loading small{opacity:1;color:#f4f5f4;font-size:clamp(13px,1.08vw,19px);max-width:100%;overflow-wrap:anywhere}
.at-loading .ui-shell-snd{font-weight:450;color:#d6dee5}
.at-loading footer{position:absolute;left:var(--inset);right:max(4vw,env(safe-area-inset-right,0px));
  bottom:max(4vh,calc(10px + env(safe-area-inset-bottom,0px)));
  display:flex;justify-content:space-between;gap:4px;flex-wrap:wrap;align-items:baseline;
  font-size:clamp(12px,1vw,18px);font-weight:540;letter-spacing:.01em}
.at-loading footer span{font-size:clamp(11px,.77vw,14px);font-weight:400;color:#e5e8ea}
@media (orientation:portrait){
  .ui-loading.at-loading{background:linear-gradient(0deg,#030a11eb,transparent 81%),var(--sky) 67% center/cover no-repeat #071019}
}
body.at-title .at-instruments > :not(.at-credit){visibility:hidden}
body.at-title .at-instruments{z-index:65}
body.at-title .at-credit{color:#fff;display:block;left:auto;right:max(16px,env(safe-area-inset-right));bottom:max(10px,env(safe-area-inset-bottom));
  background:#03101a8c;padding:4px 7px;border-radius:5px;transform:none;font-size:11px}
body.at-title canvas.ui-shell-veil:not(.paused){filter:none;transform:none;transition:none}
body.at-title .ui-shell.open{padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);
  background:linear-gradient(90deg,#061017f7 0%,#051019db 22%,#050e1873 40%,transparent 66%),
  linear-gradient(0deg,#030a11a6,transparent 23%)}
.ui-shell .at-arrival-card:not(.show){display:none}
.ui-shell .ui-shell-card.at-arrival-card.show{--gold:#ffb366;--left:clamp(36px,5.7vw,130px);
  --width:clamp(360px,30vw,522px);position:relative;isolation:isolate;justify-self:start;text-align:left;
  width:calc(var(--width) + var(--left) + 12px);height:100%;overflow:auto;max-height:100%;overscroll-behavior:contain;
  padding:clamp(26px,5vh,66px) 12px clamp(32px,6vh,82px) var(--left);
  color:#f8f8f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;
  display:flex;flex-direction:column;align-items:stretch;justify-content:flex-start;
  background:transparent;box-shadow:none;backdrop-filter:none;-webkit-backdrop-filter:none;
  border:0;outline:0;border-radius:0;transition:none}
.at-arrival-card.show>*{flex-shrink:0}
.at-arrival-card .at-skyline{color:var(--gold);margin-top:auto;height:clamp(26px,3.15vw,52px)}
.at-skyline svg{height:100%;display:block}
.ui-loading.at-loading h2,.ui-shell .at-arrival-card h1{position:relative;display:flex;align-items:baseline;gap:.125em;
  font-size:clamp(74px,6.64vw,115px);font-weight:780;letter-spacing:-.049em;line-height:1.04;text-transform:none;color:#fffcf6;
  margin:4px 0 0 -.046em}
.at-loading h2 span,.at-arrival-card h1 span{font-size:.241em;letter-spacing:.13em;text-transform:uppercase;color:var(--gold);font-weight:670}
.ui-loading.at-loading h2{font-size:clamp(43px,min(10vw,15vh),115px)}
.at-arrival-card .ui-shell-sub{margin:13px 0 0;display:flex;align-items:center;gap:7px;
  font-size:clamp(16px,1.36vw,21px);font-weight:500;line-height:1.25;color:#f3f4f4;letter-spacing:.005em}
.at-arrival-card .ui-shell-sub svg{width:1.13em;height:1.13em;color:var(--gold);flex:none}
.ui-shell-card.at-arrival-card>.ui-shell-side{flex:0 0 auto;overflow:visible;padding:0;margin:clamp(30px,5vh,62px) 0 0}
.ui-shell .at-arrival-card .city-cars:has(>.city-car){display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;margin:0}
.at-arrival-card .city-car{min-height:74px;padding:10px 4px 9px;align-items:center;justify-content:center;
  cursor:pointer;gap:7px;border:1px solid #c3dbea42;border-radius:10px;
  background:linear-gradient(145deg,#24313fc4,#101a25d4);color:#c6d1da;transition:border-color .15s}
.at-arrival-card .city-car:hover{border-color:#d8e8f1aa}
.at-arrival-card .city-car[aria-checked=true]{border-color:var(--gold);background:linear-gradient(140deg,#754526ab,#251a14ed);color:#ffbf7f}
.at-arrival-card .city-car b{font-size:clamp(12px,.93vw,15px);letter-spacing:0;font-weight:600;color:inherit}
.at-arrival-card .city-car span{display:none}
.at-arrival-card .city-car svg{width:80%;max-width:79px}
.at-arrival-card .at-car-note{font-size:14px;line-height:1.4;color:#c8d1d7;margin:13px 0 0}
.at-arrival-card .ui-shell-side>.ui-shell-rows{margin:13px 0 0}
.at-arrival-card .ui-shell-row{border:none;padding:7px 0;font-size:15px;color:#ecf2f6;font-weight:510}
.at-arrival-card .ui-shell-row select{font-size:14px;min-height:44px;max-width:68%;color:#f9f9fa;
  cursor:pointer;background-color:#0c1822cd;padding:7px 13px;border-radius:9px;border-color:#bcd5e238;color-scheme:dark}
.at-arrival-card .at-go{display:flex;align-items:center;gap:6%;margin:18px 0 0}
.at-arrival-card .ui-shell-btn{width:54%;min-height:56px;display:flex;align-items:center;justify-content:space-between;
  margin:0;padding:14px 21px;color:#111c23;letter-spacing:-.02em;text-transform:none;font-size:19px;font-weight:675;
  background:var(--gold);border:none;border-radius:11px;box-shadow:0 6px 16px #0002}
.at-arrival-card .ui-shell-btn svg{width:21px}
.at-arrival-card .ui-shell-btn:hover{background:#ffca90}
.at-arrival-card .ui-shell-btn:focus-visible{outline:2px solid #fff9;outline-offset:4px}
.at-arrival-card .ui-shell-snd{margin:0;color:#c1ccd6;font-size:12px;font-weight:450}
.at-arrival-card .ui-shell-help{order:10;justify-content:flex-start;gap:7px 12px;margin:auto 0 0;padding-top:26px;
  color:#d1dce3;font-weight:450;font-size:12px;line-height:1.6}
.at-arrival-card .ui-shell-help kbd{background:#121e2b94;color:#fff}
@media (max-width:1080px) and (orientation:landscape){
  .ui-shell .ui-shell-card.at-arrival-card.show{--width:clamp(263px,39vw,367px);--left:max(7px,4vw - env(safe-area-inset-left,0px))}
  .ui-shell .at-arrival-card h1{font-size:clamp(58px,8vw,79px)}
  body.at-title .ui-shell.open{background:linear-gradient(90deg,#05101afc,#05111dcc 30%,#030b1524 59%,transparent 76%)}
  .at-arrival-card .city-car{min-height:60px;padding:6px 2px}
  .at-arrival-card .at-car-note{font-size:13px}
  .at-arrival-card .ui-shell-snd{font-size:11px}
}
@media (max-height:700px) and (orientation:landscape){
  .ui-shell .ui-shell-card.at-arrival-card.show{padding-block:14px 18px}
  .at-arrival-card .at-skyline{height:24px}
  .ui-shell .at-arrival-card h1{font-size:min(8vw,10.5vh)}
  .at-arrival-card .ui-shell-sub{font-size:15px;margin:7px 0 0}
  .ui-shell-card.at-arrival-card>.ui-shell-side{margin-top:clamp(13px,3vh,28px)}
  .at-arrival-card .ui-shell-side>.ui-shell-rows{margin-top:8px}
  .at-arrival-card .at-go{margin-top:10px}
  .at-arrival-card .ui-shell-help{padding-top:14px;line-height:1.4}
  .at-arrival-card .ui-shell-btn{min-height:47px;padding:10px 18px;font-size:17px}
}
@media (max-height:520px) and (orientation:landscape){
  .at-arrival-card .at-skyline,.at-arrival-card .at-car-note{display:none}
  .ui-shell .at-arrival-card h1{margin-top:auto;font-size:min(6.35vw,13.8vh)}
  .at-arrival-card .city-car{padding:5px 1px;min-height:48px;gap:3px}
  .at-arrival-card .city-car svg{width:54px}
  .at-arrival-card .city-car b{font-size:11px}
  .at-arrival-card .ui-shell-row{padding:0;font-size:14px}
  .at-arrival-card .ui-shell-row select{font-size:13px;padding:5px 8px}
  .at-arrival-card .ui-shell-help{font-size:11px;gap:4px 9px;padding-top:10px}
  .at-arrival-card .ui-shell-snd{font-size:11px;text-align:left;line-height:1.25}
}
@media (orientation:portrait){
  body.at-title .ui-shell.open{background:linear-gradient(0deg,#06101afc 1%,#06101af5 37%,transparent 62%),
    linear-gradient(180deg,#040c16aa,transparent 18%)}
  .ui-shell .ui-shell-card.at-arrival-card.show{width:min(100%,550px);padding:16px max(18px,6vw) max(32px,env(safe-area-inset-bottom));
    justify-self:center}
  .at-arrival-card .at-skyline{display:none}
  .ui-shell .at-arrival-card h1{font-size:clamp(40px,min(13vw,6.9vh),68px);margin-top:max(4px,env(safe-area-inset-top))}
  .at-arrival-card .ui-shell-sub{font-size:15px;margin:5px 0 0}
  .ui-shell-card.at-arrival-card>.ui-shell-side{margin-top:auto;padding-top:21px}
  .at-arrival-card .city-car{min-height:59px;padding:8px 2px}
  .at-arrival-card .city-car b{font-size:11.5px}
  .at-arrival-card .at-car-note{font-size:12px;margin-top:8px}
  .at-arrival-card .ui-shell-side>.ui-shell-rows{margin-top:10px}
  .at-arrival-card .at-go{margin-top:10px}
  .at-arrival-card .ui-shell-btn{min-height:50px;padding:11px 17px}
  .at-arrival-card .ui-shell-help{margin-top:0;padding-top:16px}
  .at-arrival-card .ui-shell-snd{font-size:11px}
}
@media (max-width:370px),(max-height:355px){
  .ui-shell .at-arrival-card .city-cars:has(>.city-car){gap:4px}
  .at-arrival-card .city-car b{font-size:10.5px}
  .at-arrival-card .ui-shell-help{font-size:10.5px}
  .at-arrival-card .at-car-note{display:none}
}
@media (orientation:landscape) and (max-height:345px){
  .ui-shell .ui-shell-card.at-arrival-card.show{padding-block:7px 10px}
  .at-arrival-card .ui-shell-help{padding-top:6px}
}
@media (orientation:portrait) and (max-width:360px) {
  .ui-shell .ui-shell-card.at-arrival-card.show{padding-inline:min(13px,3vw)}
  .ui-shell .at-arrival-card h1{font-size:min(36px,11vw)}
  .ui-shell .at-arrival-card .city-cars:has(>.city-car){grid-template-columns:repeat(2,minmax(0,1fr))}
  .at-arrival-card .city-car{min-height:44px;flex-direction:row;gap:4px;padding:4px}
  .at-arrival-card .city-car svg{width:29px}
  .at-arrival-card .ui-shell-row{gap:5px;font-size:12px}
  .at-arrival-card .ui-shell-row select{min-width:0;font-size:12px;padding:5px}
  .at-arrival-card .ui-shell-btn{padding:10px 12px}
  .at-arrival-card .ui-shell-sub{font-size:14px}
}
`,Ar=/^(motorway|trunk|primary|secondary|tertiary)(_link)?$|^(unclassified|residential|living_street|road)$/,kr={motorway:.6,trunk:.85,primary:1,secondary:1.08,tertiary:1.17,motorway_link:.98};function Re(t,e){if(e)return t.find(a=>(a.id||a.name.toLowerCase().replaceAll(" ","-"))===e)}class Jr{constructor(e){const a=new Map;this.segments=[];const r=n=>{const o=n.join(",");return a.has(o)||a.set(o,{p:n,arrivals:[],cost:1/0}),a.get(o)};for(const n of e){if(!Ar.test(n.c)||n.filler)continue;const o=kr[n.c]??1.4;for(let s=1;s<n.p.length;s++){const i=r(n.p[s-1]),c=r(n.p[s]),l=c.p[0]-i.p[0],d=c.p[1]-i.p[1],m=Math.hypot(l,d);if(m<.05)continue;const v={a:i,b:c,x:l/m,z:d/m,length:m,w:o,one:!!n.o,freeway:n.c.startsWith("motorway"),bridge:!!n.b,name:n.n};this.segments.push(v),c.arrivals.push(v),v.one||i.arrivals.push(v)}}this.nodes=[...a.values()]}_near(e,a,r,n){let o,s=1/0;const i=-Math.sin(r),c=-Math.cos(r);for(const l of this.segments){const d=e-l.a.p[0],m=a-l.a.p[1],v=Math.min(l.length,Math.max(0,d*l.x+m*l.z)),f=d-v*l.x,u=m-v*l.z;let x=f*f+u*u;if(x>=s)continue;const h=l.x*i+l.z*c;Number.isFinite(r)&&(x+=24*(1-(l.one?h:Math.abs(h)))),Number.isFinite(n)&&n>3!==l.bridge&&(x+=55),x<s&&(s=x,o={s:l,d:v,p:[e-f,a-u]})}return o}select(e,a=!1){if(this.place===e&&this.streets===a)return;this.place=e,this.streets=a;const r=new Ta,n=(i,c,l,d)=>{c>=i.cost||(i.cost=c,i.next=l,i.via=d,r.push(c,i))};for(const i of this.nodes)i.cost=1/0,i.next=i.via=null;const{s:o,d:s}=this.goal=this._near(e.p[0],e.p[1],e.h);for(n(o.a,s*o.w,null,o),o.one||n(o.b,(o.length-s)*o.w,null,o);r.size;){const i=r.pop();if(!(i.cost<r.lastKey))for(const c of i.arrivals){const l=a&&c.freeway?1e5+c.length:c.length*c.w;n(c.a===i?c.b:c.a,i.cost+l,i,c)}}}from(e,a,r,n){if(!this.goal)return null;const{s:o,d:s,p:i}=this._near(e,a,r,n),c=this.goal,l=[i],d=[];let m=0,v=0;const f=(u,x)=>{const h=l[l.length-1],p=Math.hypot(h[0]-u[0],h[1]-u[1]);p<.01||(l.push(u),x.name&&d.at(-1)!==x.name&&d.push(x.name),m+=p,x.freeway&&(v+=p))};if(o!==c.s||o.one&&s>c.d){let u=!o.one&&o.a.cost+s*o.w<o.b.cost+(o.length-s)*o.w?o.a:o.b;if(!Number.isFinite(u.cost))return null;for(f(u.p,o);u.next;)f(u.next.p,u.via),u=u.next}return f(c.p,c.s),{path:l,distance:m,names:d,freeway:v}}}const Sr=`<svg viewBox="0 0 145 36" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true">
  <path d="M1 34h10v-7h6v-4h7v11h4V18h4v-4h5v4h3v15h4V23h9v10h4V15h2l4-8 4 8h2v18h5V20h7v14h3V14l3-3V7l3-3 3 3v4l3 3v19h4v-9h8v9h4V17h9v17h3v-7h8v7h12M63 7V1M90 4V0"/>
  <path stroke="none" fill="currentColor" d="M46 20a18 18 0 0 1 12-13l-3 6h-1v7zm24-7-3-6a18 18 0 0 1 11 10h-7v-4z"/>
</svg>`,Mr={"pickup-crew":["M3 12h22V4l4-2h23l13 10 17 1 5 4v8H2z","M29 5h11v7H29zm14 0h8l10 7H43z"],crossover:["M4 13 7 5l14-2h26l14 8 19 3 6 5v6H3z","M11 7l11-1h8v6H9zm22-1h12l11 6H33z"],saloon:["M4 13l14-3 12-6h20l14 8 15 2 7 5v6H2z","M24 11l7-5h9v6H24zm19-5h6l11 6H43z"],"v8-coupe":["M3 14l12-2 17-6 17-.5 15 7L81 16l6 5v4H2z","M23 12l11-4h5v4zm19-4h7l10 5-17-.5z"]};function zr(t){const[e,a]=Mr[t];return`<svg viewBox="0 0 90 34" aria-hidden="true" fill="currentColor">
    <path fill-rule="evenodd" d="${e}${a}"/><path stroke="#151d23" opacity=".54" d="M6 16h60l14 2M30 23h29"/>
    ${[19,68].map(r=>`<circle cx="${r}" cy="24" r="8.5" fill="#10181e"/><circle cx="${r}" cy="24" r="5.7" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="${r}" cy="24" r="2.4"/>`).join("")}
  </svg>`}function Lr({shell:t,params:e,world:a,setHour:r}){const n=e.get("time")??e.get("t"),o=t.startCard.querySelector("#ui-shell-time-start"),s=t.pauseCard.querySelector("#ui-shell-time"),i=t.pauseCard.querySelector('label[for="ui-shell-time"]');for(const f of[o,s])f.querySelector('option[value="city"]').textContent="Atlanta evening";if(n===null)return;const c=Math.round(a.atmo.hours*60)%1440,l=(Math.floor(c/60)%12||12)+":"+String(c%60).padStart(2,"0")+(c>=720?" PM":" AM"),d=i.textContent;if([...o.options].find(f=>f.value===n))o.value=n;else{const f=new Option(l,"",!1,!0);f.hidden=!0,o.append(f)}s.value!==n&&(i.textContent="Saved time");function v(f){o.removeEventListener("change",v,!0),s.removeEventListener("change",v,!0),i.textContent=d,o.querySelector('option[value=""]')?.remove();const u=f.target.value;u===t.settings.get("time")&&(r(u),o.value=u)}o.addEventListener("change",v,!0),s.addEventListener("change",v,!0)}function Je(t){t.insertAdjacentHTML("beforebegin",'<div class="at-skyline">'+Sr+"</div>"),t.insertAdjacentHTML("beforeend","<span>Drive</span>")}function Cr({shell:t},e){const a=t.loading;!a?.titleEl||a.el.classList.contains("at-loading")||(ee("atlanta-arrival",Qe),a.el.style.setProperty("--sky",`url("${e}jackson.webp")`),a.el.classList.add("at-loading"),Je(a.titleEl),history.state?.atlantaDrive&&a.titleEl.setAttribute("aria-label","Atlanta Drive · Loading the next area"),a.el.insertAdjacentHTML("beforeend","<footer>Jackson Street Bridge <span>© OpenStreetMap contributors</span></footer>"))}function Pr({shell:t,hud:e,cars:a,params:r,world:n,street:o}){const s=t.startCard;ee("atlanta-arrival",Qe),document.body.classList.add("at-title"),s.classList.add("at-arrival-card"),e.layer.el.classList.add("at-instruments"),Je(s.querySelector("h1"));const i=s.querySelector(".ui-shell-sub"),c=Re(n.starts,r.get("start")),l=Re(n.starts,r.get("to")),d=c?.name||o[0]?.replace(/ (Northeast|Northwest|Southeast|Southwest)$/,"")||(r.get("start")==="northeast"?"Northeast Expressway":"Peachtree Street");i.textContent=l&&l!==c?d+" → "+l.name:d,i.insertAdjacentHTML("afterbegin",'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg>');const m=s.querySelector(".city-cars");for(const h of m.children)h.insertAdjacentHTML("afterbegin",zr(h.dataset.car)),h.title=h.querySelector("span").textContent,h.setAttribute("aria-label",h.querySelector("b").textContent);const v=document.createElement("p");v.className="at-car-note",v.setAttribute("aria-live","polite"),m.after(v);const f=t.settings.on("car",h=>{v.textContent=a.find(p=>p.id===h)?.blurb||""});t.onStart(f),m.addEventListener("keydown",h=>{const p=[...m.children],g=p.indexOf(h.target);if(g<0)return;const y={ArrowLeft:-1,ArrowRight:1,ArrowUp:-1,ArrowDown:1,Space:0,Enter:0,NumpadEnter:0}[h.code];if(y===void 0)return;h.preventDefault(),h.stopPropagation();const w=p[(g+y+p.length)%p.length];w.focus({preventScroll:!0}),w.click()});const u=t.startButton;u.insertAdjacentHTML("beforeend",'<svg viewBox="0 0 22 18" stroke="currentColor" stroke-width="2" fill="none" aria-hidden="true"><path d="M1 9h18m-7-7 7 7-7 7"/></svg>');const x=document.createElement("div");x.className="at-go",s.append(x),x.append(u,s.querySelector(".ui-shell-snd")),s.append(s.querySelector(".ui-shell-help")),u.focus({preventScroll:!0})}function Rr(t,e){const{shell:a,camera:r,dress:n,postfx:o}=t;if(a.state!=="title"||t.params.has("bench"))return;Lr(t),Pr(t);const s=new E,i=new Ea,c=new Fa(0,0,0,"YXZ");let l=0,d=!1,m=0,v;const f=n.update;o?.history?.reset(),a.onStart(()=>{document.body.classList.remove("at-title"),d=!0,e&&(n.update=f,o?.history?.reset())}),n.update=u=>{if(f(u),d){if(m+=u,m>=.68){n.update=f;return}}else l+=u;const{root:x,spec:h,vc:p}=t.player;v!==x&&(v=x,o?.history?.reset());const g=e?0:Math.sin(.17*l),y=r.aspect,w=y<1,b=p.heading-.41+.063*g,A=h.length*1.45+.71+.18*g,S=.58+h.height*.67,k=w?Math.min(1.12,.446/y):Math.max(.259,Math.min(.5,.655/y)),M=w?0:Math.atan(.376*k*y),z=-Math.atan2(S-h.height*.52,A)+Math.atan((w?-.441:.114)*k);s.set(Math.sin(b)*A,S,Math.cos(b)*A).add(x.position),i.setFromEuler(c.set(z,b+M,0));const P=m/.68,R=1-P*P*(3-2*P);r.position.lerp(s,R),r.quaternion.slerp(i,R),r.fov+=(2*Math.atan(k)*180/Math.PI-r.fov)*R,r.updateProjectionMatrix(),r.updateMatrixWorld()}}const Q=[.008,.009,.011,.62,.04,0,0,0],U=[.032,.037,.041,.34,.51,.15,0,0],pt=[.235,.255,.27,.26,.83,.35,0,0],kt=[.014,.017,.022,.25,.32,.74,0,0],Dr=[.12,.002,.002,.27,.24,.85,0,2.42],Tr=[.33,.003,.002,.19,.16,.91,0,2.06];function Er(t){const e=[],a=[],r=[],n=[],o=[],s=[],i=new E,c=new E,l=new E,d=(h,p,g=l.x,y=l.y,w=l.z)=>{e.push(...h),a.push(Math.round(g*127),Math.round(y*127),Math.round(w*127));for(let b=0;b<3;b++)r.push(Math.round(p[b]*65535));for(let b=3;b<7;b++)n.push(Math.round(p[b]*255));o.push(0,0,0,p[7])};function m(h,p,g,y,w){if(i.set(g[0]-p[0],g[1]-p[1],g[2]-p[2]),c.set(y[0]-p[0],y[1]-p[1],y[2]-p[2]),l.crossVectors(i,c),l.lengthSq()<1e-20)return;l.normalize();const b=e.length/3;d(p,h),d(g,h),d(y,h),s.push(b,b+1,b+2),w&&(d(w,h),s.push(b,b+2,b+3))}function v(h,p){const g=p.length-1,y=p[0].length;for(let A=1;A<p.length;A++){const S=p[A-1],k=p[A];for(let M=0;M<y;M++){const z=(M+1)%y;m(h,S[M],S[z],k[z],k[M])}}const w=p[0],b=p[g];for(let A=1;A<y-1;A++)m(h,w[0],w[A+1],w[A]),m(h,b[0],b[A],b[A+1])}function f(h,p,g,y,w,b,A,S=.003,k=0,M=0){const z=Math.min(S,b*.42,A*.42),P=b*.5,R=A*.5,T=[[-P,-R+z],[-P+z,-R],[P-z,-R],[P,-R+z],[P,R-z],[P-z,R],[-P+z,R],[-P,R-z]],I=Math.max(Math.abs(k),Math.abs(M)),L=I>.04?10:I>.01?6:I>0?4:1,D=[];for(let B=0;B<=L;B++){const H=2*B/L-1;D.push(T.map(([J,lt])=>[p+H*w*.5,g+J-k*H*H,y+lt-M*H*H]))}v(h,D)}function u(h,p,g,y,w){const A=(k,M,z)=>[h+y*k*Math.cos(z),p+w*k*Math.sin(z),g+M],S=[[.97,-.115],[1,-.009],[.992,-.003],[.96,0],[.881,0],[.848,-.004],[.82,-.014],[.77,-.048]];for(let k=1;k<S.length;k++){const[M,z]=S[k-1],[P,R]=S[k],T=k===1?U:k<=5?pt:Q,I=e.length/3;for(let L=0;L<=36;L++){const D=L*Math.PI*2/36;l.set((R-z)*Math.cos(D)/y,(R-z)*Math.sin(D)/w,M-P).normalize(),d(A(M,z,D),T),d(A(P,R,D),T);const B=I+L*2;L&&s.push(B-2,B,B+1,B-2,B+1,B-1)}}for(let k=0;k<36;k++)m(Q,[h,p,g-.062],A(.77,-.048,Math.PI*2*k/36),A(.77,-.048,Math.PI*2*(k+1)/36))}function x(){const h=t.attributes.position.count,p=h+e.length/3;if(!s.length)return;const g=p>65535?Uint32Array:Uint16Array,y=new g(t.index.count+s.length);y.set(t.index.array);for(let w=0;w<s.length;w++)y[t.index.count+w]=h+s[w];for(const[w,b]of Object.entries({position:e,normal:a,color:r,aSurf4:n,aUvT:o})){const A=t.attributes[w],S=new A.array.constructor(p*A.itemSize);S.set(A.array),S.set(b,A.array.length),t.setAttribute(w,new ve(S,A.itemSize,A.normalized))}t.setIndex(new ve(y,1)),t.userData.tris=y.length/3,t.computeBoundingBox(),t.computeBoundingSphere()}return{face:m,beam:f,sweep:v,ferrule:u,finish:x}}function Fr({beam:t,sweep:e,ferrule:a}){for(const n of[-1,1]){const o=n*.552;t(Q,o,1.092,2.252,.095,.026,.187,.009),e(U,[-.026,.026].map(s=>[[o+s,1.085,2.176],[o+s,1.168,2.237],[o+s,1.173,2.307],[o+s,1.081,2.335]])),t(pt,o,1.15,2.28,.064,.009,.108,.002)}const r=[];for(let n=-14;n<=14;n++){const o=n/14,s=o*o,i=1-.34*s*s,c=o*.819,l=1.187-.033*s-.021*s*s,d=2.281-.048*s-.065*s*s;r.push([[-.016,-.081],[.005,-.103],[.017,-.085],[.027,.061],[.025,.089],[.014,.098],[-.008,.094],[-.023,.025]].map(([m,v])=>[c,l+m*i,d+v*i]))}e(kt,r),t(Q,0,1.099,2.378,.46,.039,.049,.01,.004,.004),t(Dr,0,1.101,2.402,.414,.021,.009,.003,.004,.004);for(let n=-9;n<=9;n++)t(Tr,n*.0207,1.101-.003*(n/9)**2,2.407-.003*(n/9)**2,.017,.008,.003,.001);t(Q,0,.37,2.31,1.55,.178,.132,.029,-.041,.057),t(kt,0,.45,2.353,1.53,.023,.08,.008,-.031,.065),t(U,0,.451,2.392,.73,.009,.008,.002,.001,.015);for(let n=-2;n<=2;n++)t(U,n*.145,.343,2.355,.012,.144,.103,.004);for(let n=0;n<4;n++)t(U,0,.31+n*.032,2.381,.685,.011,.016,.003,.003,.017);for(const n of[-1,1]){e(Q,[-1,-.94,-.81,-.48,.48,.81,.94,1].map(o=>{const s=o*o*o*o,i=n*.49+o*.146;return[[i,.264+.052*s,2.294],[i,.445-.008*s,2.299],[i,.423-.018*s,2.363],[i,.392-.022*s,2.383],[i,.283+.043*s,2.381]]})),a(n*.47,.34,2.411,.094,.068);for(let o=0;o<3;o++)t(U,n*(.733+.008*o),.346+.036*o,2.316,.155,.014,.073,.005)}}function Br({beam:t}){for(const e of[-1,1]){const a=e*.884;t(Q,a,1.385,2.19,.073,.026,1.194,.008),t(pt,a,1.399,2.19,.03,.007,1.125,.002);for(const r of[1.85,2.49]){for(const n of[-1,1])t(U,a,1.414,r+n*.072,.041,.055,.031,.008);t(kt,a,1.438,r,.042,.032,.178,.009)}for(let r=0;r<9;r++)t(Q,e*(.298+r*.047),.747,2.857,.026,.012,.079,.003)}t(Q,0,1.382,2.779,1.667,.026,.093,.009),t(U,0,1.368,2.829,1.657,.018,.021,.006);for(let e=-9;e<=9;e++)t(U,e*.081,1.397,2.781,.049,.008,.063,.003)}function Nr({beam:t}){t(kt,0,1.067,2.285,1.401,.032,.101,.01,.017,.108),t(pt,0,1.081,2.319,1.373,.007,.016,.002,.016,.102),t(kt,0,.446,2.311,1.37,.044,.093,.014,.024,.071)}function Ir({beam:t}){t(U,0,.364,2.247,1.28,.056,.077,.019,-.01,.049),t(pt,0,.353,2.287,1.135,.016,.014,.006,-.006,.032);for(const e of[-1,1])t(U,e*.666,.412,2.253,.184,.047,.087,.016),t(pt,e*.666,.42,2.297,.153,.008,.008,.003)}const jr={"v8-coupe":Fr,"pickup-crew":Br,saloon:Nr,crossover:Ir};function _r(t){const e=t.visual?.body,a=jr[t.def.id];if(!e||!a||e.geometry.userData.atlTrim)return;const r=Er(e.geometry);a(r),r.finish(),e.computeBoundingSphere(),e.geometry.userData.atlTrim=!0}const wt=Ba("atlanta-drive"),Hr=new URLSearchParams(location.search).get("car"),De={sedan:"saloon",suv:"crossover",pickup:"pickup-crew",hatchback:"nori-hatch"},Te={slope:.78,inner:.605,outer:.675},Tt=window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;Na({name:"atlanta-drive",tag:"atlanta",car:wt.cars.find(t=>t.id===Hr)?.id,headlights:{spot:{...Te,intensity:260,decay:1.38},cluster:{...Te,rgb:[324,306,277],near:12},rear:{slope:.93,inner:.52,outer:1.31,running:.12,braking:.68,reach:3.9,setback:.055}},shell:{title:"Atlanta",subtitle:"From Peachtree Street to Stone Mountain.",loading:history.state?.atlantaDrive?"Loading the next area…":"Planting the city in a forest…",controls:[["W S","Drive, brake"],["A D","Steer"],["Space","Handbrake"],["R","Back on the street"]],touchHelp:"Steer on the left. Use GAS, BRK and HB on the right."},theme:wr,quality:{storageKey:"vibe.quality.atlanta",adjust(t){Oa(t,this.overrides,{userAgent:navigator.userAgent,maxTouchPoints:navigator.maxTouchPoints,coarse:matchMedia("(pointer: coarse)").matches,continuing:history.state?.atlantaDrive,phone:new URLSearchParams(location.search).has("phone")})},overrides:{desktop:{engine:{maxPixelRatio:1.5,adaptiveResolution:!0},shadows:{cascades:2,kernel:"fast",farInterval:4},postfx:{ssr:{scale:.48,maxPixels:52e4,steps:23,refine:4,maxDistance:112,thickness:.43,thicknessScale:.001,maxRoughness:.37,edgeFade:.135,jitter:!1,denoise:2.5},motionBlur:Tt?0:{strength:.61,shutter:1/36,maxBlur:24,samples:8},taa:{stillGamma:2.1,gamma:.82,blend:.905,motionBlend:.6,stableReflections:!0},jitterPattern:[[-7,-1],[1,-5],[5,3],[-3,7],[-5,-3],[3,-7],[7,1],[-1,5]].map(([t,e])=>[t/38,e/38]),volumetric:{scale:.25,maxPixels:15e4,steps:16,maxDistance:126,blend:.81,intensity:.84,g:.74,density:1.85}},lights:{clustered:!1},world:{streamRadius:900,streamSpawn:600,trafficHd:{count:10,radius:50,tris:45e4,midCount:32,midRadius:120,midTris:44e4,parked:De},occlusion:!1,farCull:{rails:1200,lenses:1200,decals:450}},atl:{textures:"textures",pbrSize:2048,treeShadows:!0,treeHero:!0,casterHeight:320,trees:16e3}},mobile:{engine:{maxPixelRatio:1.25,adaptiveResolution:!0},shadows:{cascades:1,kernel:"fast",singleMapSize:1024,single:100},lights:{clustered:!1},world:{streamRadius:450,streamSpawn:400,buildingTile:400,heightReach:4,windowShadows:!1,looseShadows:!1,buildingCell:350,farCull:{rails:800,structures:1500,edges:1e3,lenses:700,decals:260},trafficHd:{count:0,midCount:12,midRadius:45,parked:De}},atl:{textures:"textures-512",pbrSize:512,treeShadows:!1,treeHero:!0,casterHeight:160,ground:{reach:.7,far:2400,cutReach:450}}}}},engine:{far:3200,fov:62},textures:({S:t})=>({base:`/web-engine/nyc/${t.atl.textures}/`,manifestIds:!0}),map:{url:`${Y}map/city.json.gz`,prepare:fr},trimMemory:{dropPlacement:!0},clearLoad:!0,landmarks:`${Y}landmarks/`,signs:`${Y}signs/`,time:sr,clock:ir,world:async t=>{Cr(t,Y);const e=ur(t),{metroWorld:a}=await Ve(async()=>{const{metroWorld:n}=await import("./index-S8D6pnLe.js");return{metroWorld:n}},__vite__mapDeps([5,1,2,3,4]));return(await a(t))(await e)},models:({desk:t})=>t?wt.types:wt.cars.map(e=>e.type),traffic:()=>(to(),{mix:wt.mix(Ja)}),lightSlots:24,postfx:pr,dress:mr,cars:()=>wt.cars.map(t=>ja({...t,engine:Va(t),color:t.id==="pickup-crew"?2709365:t.color})),sound:t=>Ia(t,{surfaces:!0}),rig:{options:{thinKinds:[2,3,"vehicle"],relativeAim:!0,shakeScale:0,feel:Tt?{surge:0,sway:0,tilt:0,heave:0}:"road",traumaShake:Tt?{pitch:0,yaw:0,roll:0}:{pitch:.007,yaw:.007,roll:.008}},frameCar(t,e){_r(e);const{spec:a,game:r}=e,n=Math.max(0,Math.min(1,(a.height-1.38)/.58)),o=r.input.touch?.visible,s=a.length*.5+(o?3.93:3.35)+n*.52;Object.assign(t,{distMin:s,distMax:s+.57+.62*n,heightMin:1.96+.43*n,heightMax:2.29+.46*n,fovMin:o?51:45.5,fovMax:(o?56:51)+5*n,speedForMax:70})}},hud:t=>new br(t),roadWorks:"Fort Street Northeast",streets:{keep:(t,e)=>!t.b&&!e.minor,decks:!0},messages:{edge:"ROAD ENDS · R TO TURN BACK"},bench:vr,ready:t=>{t.metro?.recovery?.ready(),Rr(t,Tt),window.__atlanta={...t,...t.dress,atmo:t.world.atmo,quality:t.Q}}});export{Y as A,Jr as R,$r as S,W as T,Zo as a,F as b,or as c,Qo as d,K as e,qr as f,Re as g,it as h,Ze as i,Yr as j,Wr as k,_t as l,St as m,Zr as n,st as o,Qt as p,Oo as q,Xo as r,Z as s,at as t,Kr as u,Gr as v,Qr as w,Xr as x};
